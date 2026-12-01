# Modelo de datos

PostgreSQL guarda UUID, timestamps con zona horaria y tarifas en centavos USD enteros (`fee_cents`, entre 1 y 10 000 000). Nunca se realizan cálculos de saldo ni pagos en URKUFlash.

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : autentica
  PROFILES ||--o| RESTAURANT_PROFILES : restaurante
  PROFILES ||--o| COURIER_PROFILES : repartidor
  RESTAURANT_PROFILES ||--o{ DELIVERY_REQUESTS : publica
  COURIER_PROFILES o|--o{ DELIVERY_REQUESTS : asignado
  DELIVERY_REQUESTS ||--|| DELIVERY_PRIVATE_DETAILS : protege
  DELIVERY_REQUESTS ||--o{ DELIVERY_APPLICATIONS : recibe
  COURIER_PROFILES ||--o{ DELIVERY_APPLICATIONS : postula
  DELIVERY_REQUESTS ||--|{ DELIVERY_STATUS_HISTORY : registra
  PROFILES ||--o{ DELIVERY_STATUS_HISTORY : actua
  PROFILES {
    uuid id PK,FK
    account_role role
    text full_name
    text phone
    timestamptz created_at
    timestamptz updated_at
  }
  RESTAURANT_PROFILES {
    uuid user_id PK,FK
    text business_name
    text address
    text ruc
    text description
    approval_status approval_status
  }
  COURIER_PROFILES {
    uuid user_id PK,FK
    transport_type transport
    text sector
    availability_status availability
  }
  DELIVERY_REQUESTS {
    uuid id PK
    uuid restaurant_id FK
    uuid assigned_courier_id FK
    text title
    text pickup_address
    text destination_sector
    text description
    integer fee_cents
    timestamptz pickup_at
    delivery_status status
    timestamptz created_at
    timestamptz updated_at
  }
  DELIVERY_PRIVATE_DETAILS {
    uuid request_id PK,FK
    text delivery_address
    text reference_notes
  }
  DELIVERY_APPLICATIONS {
    uuid id PK
    uuid request_id FK
    uuid courier_id FK
    application_status status
    timestamptz created_at
    timestamptz updated_at
  }
  DELIVERY_STATUS_HISTORY {
    uuid id PK
    uuid request_id FK
    delivery_status from_status
    delivery_status to_status
    uuid actor_id FK
    timestamptz created_at
  }
```

## Reglas e integridad

- El trigger de `auth.users` crea el perfil y exactamente un subtipo según los metadatos de registro validados; nunca usa metadatos para dar aprobación ni administración. Cambiar metadatos Auth posteriormente no cambia el rol operativo.
- Restaurantes nuevos: `PENDING`. Cambiar nombre comercial, dirección o RUC fuerza una nueva aprobación. Correo confirmado y aprobación comercial son requisitos separados.
- Postulaciones: `PENDING`, `ACCEPTED`, `REJECTED`, `WITHDRAWN`, `CANCELLED`. Restricción única `(request_id, courier_id)` impide duplicados, incluso después de retirar. Durante este MVP no se vuelve a postular a la misma solicitud retirada.
- Un índice único parcial impide dos entregas `ASSIGNED`/`PICKED_UP`/`IN_TRANSIT` del mismo repartidor. Otro impide más de una postulación `ACCEPTED` por solicitud.
- Las claves foráneas usan `ON DELETE RESTRICT`: no hay borrado permanente desde la aplicación ni cascadas sobre historial.
- Historial inmutable desde la API. Todas las transiciones se escriben dentro de la misma transacción RPC que cambia la solicitud.

```mermaid
stateDiagram-v2
  [*] --> OPEN: restaurante aprobado publica
  OPEN --> ASSIGNED: propietario selecciona postulante
  ASSIGNED --> PICKED_UP: seleccionado confirma recogida
  PICKED_UP --> IN_TRANSIT: seleccionado inicia recorrido
  IN_TRANSIT --> DELIVERED: seleccionado confirma entrega
  OPEN --> CANCELLED: propietario cancela
  ASSIGNED --> CANCELLED: propietario cancela antes de recogida
  DELIVERED --> [*]
  CANCELLED --> [*]
```

## Acceso y privacidad

| Datos | Lectura por cliente autenticado | Escritura |
|---|---|---|
| Perfiles completos y subtipos | Solo su propietario | Trigger Auth / `update_my_profile`, disponibilidad por `set_availability` |
| Solicitudes | Propietario; repartidor confirmado si OPEN, seleccionado o postulante histórico | RPC con identidad comprobada |
| Dirección exacta y referencias | Propietario solo en OPEN/ASSIGNED/PICKED_UP/IN_TRANSIT; seleccionado solo en ASSIGNED/PICKED_UP/IN_TRANSIT. Ninguno tras DELIVERED/CANCELLED | RPC de creación |
| Postulaciones | Autor y restaurante propietario | RPC de postular, retirar, seleccionar o cancelar |
| Historial | Propietario y seleccionado, también tras terminar | Solo RPC de transición |
| Perfil operativo ajeno | `get_operational_profile` comprueba relación u oportunidad abierta | No editable por terceros |

El perfil operativo devuelve `user_id`, `role`, nombre público del repartidor, `business_name`, `transport`, `sector` y `phone`. El teléfono solo se incluye para participantes de una asignación activa; después de entregar/cancelar se devuelve `null`. No incluye correo, RUC, dirección comercial del perfil ni dirección del destinatario. La dirección de recogida forma parte de la solicitud pública para que el repartidor pueda decidir si postular.

La migración incremental `202611240002_private_details_lifecycle.sql` limita también al propietario el acceso a dirección exacta y referencias cuando termina la operación. No elimina registros ni cambia el historial: ambos roles conservan referencia, fecha, tarifa y estado final. El helper RLS mantiene la comprobación de correo confirmado, usuario no bloqueado, `search_path` vacío y permisos de ejecución mínimos.

## Contrato RPC

| Función | Retorno | Precondición principal |
|---|---|---|
| `create_delivery_request(p_title,p_pickup_address,p_destination_sector,p_delivery_address,p_reference_notes,p_description,p_fee_cents,p_pickup_at)` | UUID solicitud | Correo confirmado, restaurante APPROVED; `p_pickup_at` opcional |
| `apply_to_delivery(p_request_id)` | UUID postulación | Correo confirmado, AVAILABLE, sin entrega activa, solicitud OPEN |
| `withdraw_application(p_application_id)` | UUID postulación | Autor, PENDING y solicitud OPEN |
| `select_courier(p_application_id)` | UUID solicitud | Propietario, OPEN, candidato PENDING/disponible/confirmado/sin entrega activa |
| `cancel_delivery(p_request_id)` | UUID solicitud | Propietario, OPEN o ASSIGNED |
| `advance_delivery(p_request_id,p_next_status)` | UUID solicitud | Seleccionado y transición siguiente válida |
| `set_availability(p_available)` | void | Repartidor confirmado |
| `update_my_profile(p_full_name,p_phone,p_business_name,p_address,p_ruc,p_description,p_transport,p_sector)` | void | Propietario confirmado; enviar todos los campos editables de su rol |
| `get_operational_profile(p_user_id)` | JSON | Cuenta propia o relación operativa autorizada |

Los cambios de flujo requieren correo confirmado consultado en `auth.users`, sin confiar en `user_metadata`. Las RPC `SECURITY DEFINER` fijan `search_path = ''`, usan referencias calificadas y excluyen ejecución por `PUBLIC`/`anon`. El esquema `private` no se expone en Data API. Los clientes tienen `SELECT`, sin permisos directos de INSERT/UPDATE/DELETE.

## Concurrencia

Publicar bloquea la fila de aprobación del restaurante. Postular y seleccionar bloquean primero la solicitud y después el perfil del repartidor. Retirar, cancelar y avanzar bloquean la solicitud antes de cambiar el estado. Así, dos selecciones de una misma solicitud se serializan, y selecciones de solicitudes distintas para el mismo repartidor se serializan por su fila. El índice parcial proporciona una segunda barrera a la doble asignación.

El runner local verifica reglas y restricciones secuenciales sobre PostgreSQL embebido. La prueba simultánea con varias conexiones al Supabase real permanece separada y debe registrarse con sus resultados reales.

## Ampliación V1.3 preparada localmente

`supabase/migrations/202612010003_location_notifications.sql` añade ubicación opcional, consentimientos, bandeja persistente, dispositivos y outbox privado sin cambiar las firmas RPC V1 ni las migraciones001/002. **No está aplicada al proyecto alojado**; su despliegue requiere la autorización posterior del usuario. El contrato, diagrama y límites están en [Modelo de ubicación y notificaciones V1.3](LOCATION_NOTIFICATIONS_DATA_MODEL.md).

La ampliación opcional de vehículo/equipamiento se prepara en `202612010004_courier_vehicle_equipment.sql`, también sin aplicación remota. Añade dos tablas propias, invalidación no destructiva ante cambios de transporte y proyección de placa limitada a la solicitud asignada activa. Contratos y evidencia en [Modelo de vehículo y equipamiento](COURIER_VEHICLE_EQUIPMENT_DATA_MODEL.md).
