# Modelo de ubicación y notificaciones V1.3

Estado al 2026-12-01: migraciones incrementales 003 y 004 aplicadas al proyecto autorizado tras respaldo verificado. Resultado `APPLIED_003_004_VERIFIED`, con 65 controles de metadatos aprobados y huellas completas de `auth.users` y de las siete tablas V1 iguales al respaldo. Se conservaron las políticas RLS existentes, las RPC V1 y la configuración Auth/SMTP; las nuevas tablas tienen RLS habilitada. Push sigue desactivado y pendiente de configuración externa. Esto verifica integración y preservación, no GPS, equipamiento o notificaciones funcionales en dos teléfonos.

## Migración y compatibilidad

Archivo incremental: `supabase/migrations/202612010003_location_notifications.sql`. Se aplicó después de001/002 dentro de su propia transacción y antes de004. Es una migración versionada que se ejecuta una vez: repetirla produce un error atómico de columna existente; no se borra ni reinicializa el esquema para repetirla.

Las RPC V1 (`create_delivery_request`, `apply_to_delivery`, selección, cancelación, avances y perfiles) mantienen firma y funcionamiento. Los nuevos eventos se generan mediante triggers después de sus operaciones válidas, dentro de la misma transacción. No se crean notificaciones retroactivas de entregas anteriores.

`get_app_capabilities()` requiere usuario confirmado. Tras003 su contrato es:

```json
{ "schema_version": 3, "location": true, "notifications": true, "push": false }
```

El proyecto actual también tiene004: la versión de esquema es4 y se añade `equipment:true`, conservando `location:true`, `notifications:true` y `push:false`. Ver [Modelo de equipo](COURIER_VEHICLE_EQUIPMENT_DATA_MODEL.md).

`push` lee la fila privada `private.push_configuration`, que continúa enfalse. El propietario solo debe activarla después de configurar y verificar el transporte externo; no existe control administrativo desde Android. El registro de dispositivos y SEND respetan ese indicador. Por compatibilidad con otros backends, la app conserva el flujo V1 ante ausencia de esta RPC/esquema, deshabilitando las funciones nuevas con un mensaje; un fallo de red se distingue de un backend V1.

## Tablas y columnas

```mermaid
erDiagram
  PROFILES ||--|| NOTIFICATION_PREFERENCES : configura
  PROFILES ||--o{ NOTIFICATIONS : recibe
  PROFILES ||--o{ PUSH_DEVICES : registra
  COURIER_PROFILES ||--|| COURIER_LOCATION_PREFERENCES : consiente
  COURIER_PROFILES ||--o| COURIER_LOCATIONS : ultimo_punto
  DELIVERY_REQUESTS o|--o{ COURIER_LOCATIONS : entrega_activa
  DELIVERY_REQUESTS ||--o{ NOTIFICATIONS : evento
  DELIVERY_APPLICATIONS o|--o{ NOTIFICATIONS : resultado
  NOTIFICATIONS ||--o{ PUSH_OUTBOX : transporte
  PUSH_DEVICES ||--o{ PUSH_OUTBOX : dispositivo
  AUTH_SESSIONS ||--o{ PUSH_DEVICES : vigencia
  COURIER_LOCATION_PREFERENCES {
    uuid courier_id PK,FK
    boolean share_for_applications
    boolean share_during_delivery
    timestamptz updated_at
  }
  COURIER_LOCATIONS {
    uuid courier_id PK,FK
    uuid request_id FK
    double latitude
    double longitude
    double accuracy_m
    timestamptz captured_at
    timestamptz updated_at
    timestamptz expires_at
  }
  NOTIFICATION_PREFERENCES {
    uuid user_id PK,FK
    boolean in_app_enabled
    boolean push_enabled
    timestamptz updated_at
  }
  NOTIFICATIONS {
    uuid id PK
    uuid user_id FK
    text type
    text title
    text body
    uuid request_id FK
    uuid application_id FK
    text event_key
    timestamptz created_at
    timestamptz read_at
  }
  PUSH_DEVICES {
    uuid id PK
    uuid user_id FK
    uuid installation_id UK
    text expo_push_token UK
    uuid session_id
    uuid binding_id
    boolean enabled
    timestamptz expires_at
    timestamptz last_seen_at
  }
  PUSH_OUTBOX {
    uuid id PK
    uuid notification_id FK
    uuid device_id FK
    text status
    timestamptz available_at
    integer attempts
    text ticket_id
    uuid lease_owner
    timestamptz lease_until
    uuid target_binding_id
    text error_code
  }
```

`push_outbox` y `push_configuration` están en el esquema **private**, con RLS y sin acceso de clientes. Los otros cinco objetos nuevos están en `public`, todos con RLS y SELECT exclusivamente del propietario. No hay permisos directos de escritura de clientes. `session_id` se valida contra `auth.sessions`, sin exponer esa tabla a la aplicación.

| Objeto existente | Campos opcionales añadidos | Acceso |
|---|---|---|
| restaurant_profiles | latitude, longitude, location_accuracy_m, location_updated_at | Solo propietario |
| delivery_requests | pickup_latitude, pickup_longitude, pickup_accuracy_m, pickup_location_updated_at, pickup_captured_at | Misma RLS pública operativa de la solicitud |
| delivery_private_details | delivery_latitude, delivery_longitude, delivery_accuracy_m, delivery_location_updated_at, delivery_captured_at | Propietario operativo y seleccionado activo; ninguno tras terminar/cancelar |

Latitud admite[-90,90], longitud[-180,180], precisión opcional[0,10000]m. Se rechazan pares incompletos, NaN e infinitos. `*_location_updated_at` es hora del servidor; `*_captured_at` conserva la captura GPS cuando se proporciona, o la hora de guardado para coordenadas manuales. Sin GPS los campos permanecen nulos y se permite el flujo habitual. Cambiar la dirección del establecimiento borra sus coordenadas anteriores y mantiene la regla de nueva aprobación comercial existente.

## Contrato de ubicación

| RPC | Parámetros / retorno | Autorización |
|---|---|---|
| set_restaurant_location | p_expected_user_id,p_latitude,p_longitude,p_accuracy_m=null →void | Restaurante confirmado propio; identidad esperada obligatoria; ambos coords null permiten limpiar |
| create_delivery_request_v13 | p_expected_user_id obligatorio; mismos ocho parámetros V1; después p_pickup_latitude,p_pickup_longitude,p_delivery_latitude,p_delivery_longitude,p_pickup_accuracy_m,p_delivery_accuracy_m,p_pickup_captured_at,p_delivery_captured_at, todos opcionales →UUID | Identidad esperada y misma comprobación V1 de restaurante aprobado; pedido y coordenadas atómicos |
| set_courier_location_preferences | p_expected_user_id,p_share_for_applications,p_share_during_delivery →void | Repartidor confirmado; identidad esperada debe coincidir con sesión |
| publish_courier_location | p_expected_user_id,p_latitude,p_longitude,p_accuracy_m=null,p_captured_at=null,p_request_id=null →void | Identidad esperada, consentimiento y ámbito válido; no acepta petición ajena o terminal |
| clear_my_courier_location | p_expected_user_id →void | Solo limpia la propia muestra; identidad esperada obligatoria |
| get_applicant_distances | p_request_id →filas application_id,courier_id,distance_m,location_age_seconds | Solo propietario de solicitud OPEN; postulantes PENDING |
| get_delivery_tracking | p_request_id →JSON o null | Solo propietario/seleccionado de la entrega; datos exactos solo durante estados activos |

Los dos consentimientos empiezan desactivados y son independientes:

- **Distancia de postulación:** muestra puntual mientras el repartidor está AVAILABLE, sin entrega activa, `p_request_id=null`. El restaurante recibe distancia Haversine redondeada a100m y antigüedad redondeada a10s, nunca coordenadas. Sin consentimiento, muestra fresca o pickup GPS, la distancia es null. El orden cercano del courier puede calcularse localmente con su propio GPS y los pickups autorizados sin subir su ubicación.
- **Seguimiento de entrega:** `p_request_id` obligatorio y asignado al courier en ASSIGNED/PICKED_UP/IN_TRANSIT. Solo se mantiene una última muestra, con captura no mayor a120s, caducidad máxima120s y descarte de muestras que llegan fuera de orden. El cliente publica únicamente en primer plano, con consentimiento; el servidor verifica identidad, asignación y estado, pero no puede certificar el estado del sistema operativo ni la autenticidad física del GPS.

Al revocar un consentimiento se elimina la muestra de ese ámbito. UNAVAILABLE elimina la muestra puntual; no interrumpe por sí sola una entrega activa consentida. Terminar/cancelar borra la ubicación activa en la misma transacción. Logout/background/permisos revocados solicitan limpieza; sin conexión la lectura caduca a más tardar en120s. Una fila vencida puede permanecer físicamente hasta la siguiente actualización o limpieza, pero no vuelve a exponerse y no se almacena un historial de movimientos.

La respuesta de seguimiento incluye request_id,courier_id,latitude,longitude,accuracy_m,captured_at,updated_at,expires_at,age_seconds. La consulta de una entrega terminal devuelve null. Una cuenta ajena recibe42501. No se publican ubicaciones de couriers en Realtime ni en notificaciones.

## Eventos persistentes

| Tipo canónico | Destinatario |
|---|---|
| NEW_DELIVERY_REQUEST | Couriers confirmados AVAILABLE sin entrega activa |
| NEW_APPLICATION | Restaurante propietario |
| COURIER_SELECTED | Courier elegido |
| APPLICATION_REJECTED | Otros postulantes que pasan de PENDING a REJECTED |
| ORDER_PICKED_UP | Restaurante propietario |
| ORDER_IN_TRANSIT | Restaurante propietario |
| ORDER_DELIVERED | Restaurante propietario |
| ORDER_CANCELLED | Couriers cuyas postulaciones pasan a CANCELLED |

Las notificaciones tienen texto genérico fijo en el backend: sin nombres personales/comerciales, direcciones, referencias, teléfonos ni coordenadas. `request_id` permite navegación autorizada posterior; no concede lectura del pedido. La restricción única `(user_id,event_key)` impide duplicar un evento canónico aunque se intente emitir otra vez. Las escrituras de historial y postulaciones siguen protegidas por V1; los nuevos triggers comprueban transición, actor y estado real antes de emitir.

La bandeja conserva los registros independientemente de la presentación local. `in_app_enabled` controla presentación/badge y `push_enabled` controla envío; desactivar preferencias no borra historial. Solo el propietario lee/marca su bandeja y edita sus preferencias. RPC cliente:

```text
mark_notifications_read(p_expected_user_id UUID,p_ids UUID[] = null) →void
update_notification_preferences(p_expected_user_id UUID,p_in_app_enabled BOOLEAN,p_push_enabled BOOLEAN) →void
register_push_device(p_expected_user_id UUID,p_installation_id UUID,p_expo_push_token TEXT) →UUID
unregister_push_device(p_expected_user_id UUID,p_installation_id UUID) →void
```

`p_expected_user_id` debe coincidir con el usuario confirmado de la petición: una acción asíncrona iniciada en una cuenta no puede modificar otra tras cambiar sesión. `p_ids=null` marca todas las notificaciones propias. El registro push necesita opt-in, activación administrativa, cuenta confirmada y sesión Auth vigente derivada de JWT; no admite session_id declarado por el cliente. Cada instalación/token tiene un único propietario. Reasignar la instalación mueve atómicamente su identidad y hace inválida la cola de la cuenta anterior. Al deshabilitar push o desvincular logout se borran token y sesión de esa fila.

## Outbox y envío futuro

Únicamente el servicio backend puede ejecutar:

```text
claim_push_batch(p_worker_id UUID,p_limit INTEGER=25,p_lease_seconds INTEGER=120)
  →outbox_id,notification_id,user_id,request_id,expo_push_token,title,body,attempts,ticket_id,stage
revalidate_push_target(p_outbox_id UUID,p_worker_id UUID) →BOOLEAN
complete_push_attempt(p_outbox_id UUID,p_worker_id UUID,p_status TEXT,
  p_ticket_id TEXT=null,p_error_code TEXT=null,p_retry_at TIMESTAMPTZ=null) →void
```

Grants limitados a `service_role` y verificación explícita del rol JWT; todas las funciones definer fijan `search_path=''`. Ninguna clave de servicio está en la app. El proveedor/Edge y su invocación segura se configuran por separado y permanecen pendientes; `push:false` evita presentarlos como disponibles. Después de verificar FCM/Expo, configuración nativa y secretos del servidor, el responsable podrá activar el flag privado y habilitar el envío en la Edge Function según [PUSH_SETUP.md](PUSH_SETUP.md). Las reglas previenen que un cliente se habilite a sí mismo; desactivarlo vuelve a impedir SEND sin borrar bandejas. La integración SQL ya terminada no activó ese transporte.

- `SEND`: reclama con SKIP LOCKED y lease; valida usuario, preferencias, sesión, dispositivo, vigencia y evento operativo inmediatamente antes de enviar. El registro de dispositivo vence a15min y el cliente puede renovarlo cada5min en primer plano. Esto limita la ventana de logout sin red, a cambio de que un periodo largo en background detenga nuevos envíos si no se renueva.
- **Resultado ambiguo de un POST o lease SEND vencido:** FAILED/ambiguous_delivery, sin reenvío automático. Puede perderse una push si el worker murió antes de enviarla; la notificación persistente se conserva. El proveedor puede tener su propia incertidumbre; no se afirma entrega exactamente una vez.
- `RETRY`: solo para un rechazo conocido como rate limit; mantiene espera exponencial acotada y límite de intentos. No se reintenta una POST cuyo resultado se desconoce.
- `TICKETED`: ticket de aceptación, consulta de recibo a15min. `RECEIPT` reutiliza ese ticket; no envía al dispositivo, puede consultarse aunque haya expirado/revocado el registro y devuelve expo_push_token=null. Un lease de receipt vencido puede recuperarse sin duplicar envíos.
- `DELIVERED` del outbox significa recibo aceptado por el proveedor, **no** confirmación de que el teléfono mostró el aviso. DeviceNotRegistered revoca únicamente el binding al que se envió: un recibo antiguo nunca invalida el token de otra cuenta/sesión que reutilizó la instalación.

## Historial de verificación local y estado remoto

`node scripts/test-backend.mjs` ejecuta las migraciones ordenadas, las72 assertions V1 y103 assertions V1.3: **175 aprobadas el2026-12-01**. Se probó rollback de fixtures y rechazo atómico de repetir003. La suite nueva cubre consentimientos, identidad esperada en cada nueva mutación de cliente, límites GPS, privacidad destino/última ubicación, caducidad/revocación, distancias sin coordenadas, ocho eventos y deduplicación, lectura propia, tokens y vinculación, sesión/registro expirados, leases, recibos, rotación de token durante SEND, activación administrativa protegida y SEND ambiguo sin reenvío.

`node scripts/test-upgrade.mjs`: **21 assertions aprobadas** en otra base aislada. Se crean antes de003 tres cuentas/perfiles V1, tres solicitudes OPEN/PICKED_UP/CANCELLED, dos postulaciones y seis hitos; se compara cada campo original y Auth después de la migración, se comprueban backfills sin consentimiento implícito y sin eventos retroactivos, y se termina/asigna/cancela/publica mediante las RPC V1 originales después del upgrade. No se usa una base vacía como única evidencia de compatibilidad.

Esos resultados corresponden a la etapa local de003; las suites ampliadas de004 se registran en [Modelo de equipo](COURIER_VEHICLE_EQUIPMENT_DATA_MODEL.md). PGlite usa PostgreSQL real embebido con un esquema Auth mínimo de pruebas; no es prueba del servicio Auth alojado, sensores GPS, FCM/Expo, concurrencia de conexiones independientes, Realtime remoto ni dos dispositivos.

La integración remota posterior aprobó los controles002/003/004 (19 + 23 + 23) y conservó los agregados y huellas del respaldo: cinco usuarios/perfiles, tres restaurantes, dos couriers, una solicitud, una postulación, un registro privado y cinco eventos de historial. El APK code14 se actualizó sin reinstalación destructiva y el usuario confirmó continuidad de su sesión. GPS de establecimiento está pendiente de resultado de la prueba del usuario; no se ha acreditado el flujo funcional nuevo ni recepción push.
