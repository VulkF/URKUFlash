# Notificaciones V1.3

La beta conserva Supabase como backend. Las migraciones 003 y 004 ya se aplicaron tras respaldo verificado al proyecto autorizado, con resultado `APPLIED_003_004_VERIFIED`. Pasaron 65 controles de metadatos (19 + 23 + 23); las huellas completas de `auth.users` y de las siete tablas V1 coinciden con el respaldo. Las políticas RLS existentes y los ajustes Auth/SMTP se conservaron; las nuevas tablas tienen RLS habilitada.

Expo Push Service y FCM se preparan únicamente como transporte Android. **Push sigue desactivado y pendiente de configuración externa; no se ha acreditado recepción remota en el teléfono.** La integración SQL no desplegó ni habilitó ese transporte. Los pasos personales están en [PUSH_SETUP.md](PUSH_SETUP.md).

## Tres niveles independientes

| Nivel | Implementación | Requisitos y estado |
|---|---|---|
| Bandeja | `notifications` por usuario, RLS, fecha, lectura, contador y apertura de solicitud | Esquema integrado y controles de metadatos aprobados; aceptación funcional con cuentas/dispositivos pendiente. Compatibilidad con backendV1: se deshabilita con mensaje claro si falta el nuevo esquema. |
| Aviso local Android | `expo-notifications`, canal `urkuflash-deliveries`, permiso explícito y elección por usuario/teléfono | Se presenta para eventos nuevos mientras se usa la app. No funciona como transporte con la app cerrada. Validación física pendiente. |
| Push remoto | Dispositivo/sesión, outbox SQL, Edge Function y Expo→FCM | **No disponible en esta beta sin configuración externa**. Token no se solicita si faltan Project ID público, `google-services.json`, dispositivo físico o activación explícita del servidor. |

No confundir un aviso local, un ticket de Expo, un receipt de FCM ni una fila SQL con la recepción observada en el teléfono. El campo privado de outbox `DELIVERED` significa receipt aceptado por el proveedor, no entrega física comprobada.

```mermaid
flowchart LR
  RPC[Operación autorizada] --> TX[Transacción PostgreSQL]
  TX --> EV[Trigger canónico e idempotente]
  EV --> IN[Bandeja privada del usuario]
  IN --> UI[Realtime + refresco de 15 s]
  UI --> LOCAL[Aviso local si hay permiso y opt-in]
  EV --> OB[Outbox privada por aviso y dispositivo]
  OB --> CLAIM[Lease y revalidación de identidad]
  CLAIM --> EDGE[Edge Function privada]
  EDGE --> EXPO[Expo Push Service]
  EXPO --> FCM[FCM transporte Android]
  EXPO --> TICKET[Ticket aceptado]
  TICKET --> RECEIPT[Consultar receipt después de 15 min]
```

## Eventos canónicos

Los ocho eventos son `NEW_DELIVERY_REQUEST`, `NEW_APPLICATION`, `COURIER_SELECTED`, `APPLICATION_REJECTED`, `ORDER_PICKED_UP`, `ORDER_IN_TRANSIT`, `ORDER_DELIVERED` y `ORDER_CANCELLED`. Se generan con los cambios reales de solicitudes/postulaciones en la misma transacción. El cliente no declara eventos ni elige destinatarios. La clave `(user_id,event_key)` evita avisos duplicados y `(notification_id,device_id)` evita filas de transporte duplicadas.

Las nuevas solicitudes se dirigen a repartidores elegibles y disponibles; las demás notificaciones siguen la participación real documentada en `V1_3_REQUIREMENTS.md`. Las preferencias no borran la bandeja: `in_app_enabled` controla contador/presentación y `push_enabled` controla el transporte remoto. Los cuerpos push son siempre genéricos: no incluyen nombres, direcciones, teléfonos, posiciones ni referencias de entrega.

## Cliente y privacidad

- `src/notifications/NotificationProvider.tsx` mantiene lecturas por cuenta, Realtime con alternativa de foco/pull/polling, lectura y preferencias. Su estado se remonta al cambiar la identidad; respuestas tardías de otra sesión se descartan.
- Campana y ajustes están en `components.tsx`; la ruta autenticada `/notifications` muestra la bandeja. Las páginas antiguas cargadas no se reproducen como avisos nuevos.
- Las respuestas de notificación solo aportan UUID de aviso e identidad. Se recupera la fila canónica con RLS antes de navegar. No se acepta una URL ni un request_id arbitrario del payload.
- Los avisos iniciales históricos no se presentan como nuevos. Avisos locales y ecos de push se deduplican por UUID durante la ejecución. La bandeja es la fuente canónica incluso si el SO no muestra un aviso.
- Las cuatro RPC de escritura reciben `p_expected_user_id` obligatorio. SQL lo compara con la identidad confirmada antes de mutar; una operación asíncrona antigua no puede usar el JWT de una cuenta nueva para cambiar sus preferencias, lecturas o token. También se comprueban identidad/generación tras obtener la instalación y antes del registro nativo. Los marcadores locales de dispositivo/revocación están separados por cuenta.
- El permiso Android se pide al activar la opción, nunca al abrir la app. Negarlo conserva login, entregas, GPS opcional y bandeja. El icono Android es blanco/transparente de96px, sin vibración ni alarmas exactas.
- `register_push_device` vincula token a instalación, cuenta y `auth.sessions`; transferir una instalación/token revoca su vinculación anterior. Los tokens no se imprimen, no se guardan en AsyncStorage y no se incluyen en mensajes de error.

## Logout y límite de la beta

`prepareNotificationSignOut(userId)` se llama antes de cerrar Auth. Desactiva la presentación, revoca el opt-in local, limpia bandeja del SO/badge y trata de desvincular el dispositivo con un límite de3s. Si no hay red, **no impide intentar cerrar sesión**: guarda solo la identidad de la revocación pendiente en SecureStore y la reintenta cuando esa identidad vuelva a autenticarse. No guarda un token ni credenciales en esa cola. Supabase Auth todavía puede fallar por falta de red y conservar la sesión: se muestra el error y se debe reintentar; GPS y avisos locales ya quedaron detenidos. La prueba unitaria del helper no demuestra un logout Auth offline completo.

El intento de logout suspende además la presentación, el badge y la autorrenovación de push de esa identidad: una consulta anterior que termine tarde no puede reactivarlos. Se reanudan con una nueva sesión real del provider o con un nuevo opt-in explícito de la opción correspondiente; no por un refresco automático.

El backend registra dispositivos con lease de15min y el cliente lo renueva cada5min mientras está en primer plano, con permiso, opt-in y configuración verificada. Cada nuevo SEND verifica propietario, sesión Auth existente, permisos/preferencias actuales, vigencia del evento, binding del token y lease. Por tanto, **la beta deja de enviar push tras15min sin renovación**: no ofrece entrega indefinida con la app cerrada. Tampoco sigue la ubicación al renovar notificaciones.

Una revocación offline no puede ser instantánea en un servidor remoto. Hasta vencer el lease o invalidarse la sesión, puede quedar una ventana residual de hasta15min para un aviso genérico. Después de logout online se invalida la sesión; una petición que el proveedor ya aceptó puede seguir en tránsito y no se puede retirar. La apertura sigue exigiendo autenticación y RLS. Esta limitación debe permanecer visible antes de activar push en una distribución posterior.

## Edge Function y entrega incierta

`supabase/functions/dispatch-push/index.ts` acepta solo POST y un header privado `x-urkuflash-dispatch-secret`. Compara hashes con tiempo constante y no permite payloads/destinatarios del llamante. `verify_jwt=false` se aplica **solo a este worker entre servidores**: el handler hace su propia autenticación antes de consultar SQL. No cambia Auth de usuarios ni RLS. El worker no tiene CORS de navegador y queda inactivo mientras `PUSH_DELIVERY_ENABLED` no sea `true`.

Las RPC de claim/revalidate/complete se conceden solo a `service_role`, con comprobación explícita del rol en SQL. El worker reclama5 filas con lease de120s, vuelve a validar antes del HTTP y consulta receipts por ticket después de15min. No se expone la outbox privada al cliente.

- Un rechazo inequívoco429 o `MessageRateExceeded` permite backoff30s,60s… con límite. No se reintenta un ticket ya aceptado.
- Un timeout/red, respuesta exitosa indescifrable o HTTP5xx al POST se considera `ambiguous_delivery` y termina sin reenviar. La bandeja persiste aunque ese push se pierda.
- Un lease SEND que expire sin confirmación también termina ambiguo: el worker anterior pudo haber llegado a Expo antes de fallar. No se reclama de nuevo como SEND.
- Una consulta de receipt se puede repetir sin enviar otro mensaje. Después de un receipt fallido no se cambia a SEND.
- `DeviceNotRegistered` desactiva solo el binding correspondiente; un receipt viejo no revoca un token que ya cambió de cuenta/sesión.

Esta política reduce duplicados producidos por nuestros reintentos, a costa de perder avisos inciertos. Expo/FCM tampoco prometen exactamente una entrega; no se garantiza que nunca exista un duplicado del proveedor o del SO. La bandeja y el estado operativo siguen siendo canónicos.

## Configuración externa futura — no ejecutada

La integración autorizada 003/004 ya terminó y mantuvo el flag privado push desactivado. Crear proyectos personales Expo/Firebase y preparar archivos cliente no activa push. Seguir la configuración externa documentada antes de desplegar el worker, ejecutar la plantilla Cron o modificar flags/secretos. No cambiar Auth, SMTP, confirmación de correo ni políticas existentes.

1. Crear/iniciar sesión en Expo/EAS, asociar un proyecto y obtener su UUID público. Guardarlo como `EXPO_PUBLIC_EAS_PROJECT_ID` en `.env`; no es una clave privada. Revisar condiciones/cuotas sin activar servicios de pago sin autorización.
2. Crear un proyecto Firebase exclusivamente para FCM y registrar Android con `ec.urkuflash.app`. Descargar el **archivo cliente público** `google-services.json` a `.local/firebase/google-services.json`. No colocar allí un JSON privado de service account. `app.config.js` incluye el archivo opcional solo cuando existe.
3. En Firebase/Google, generar la credencial privada de servicio FCMV1 conforme a la documentación oficial y subirla **directamente a las credenciales de Expo**. Nunca pegarla en chat, `.env` público, Git ni APK. La autenticación y base de datos continúan en Supabase.
4. Crear, si se habilita seguridad mejorada de push en Expo, un access token y guardarlo exclusivamente como secreto servidor `EXPO_ACCESS_TOKEN` en Supabase. Configurar también `PUSH_DISPATCH_SECRET` aleatorio de al menos32 caracteres. El entorno Edge proporciona `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`; nunca copiarlos al cliente. No registrar headers ni cuerpos de errores que puedan contener tokens.
5. Con 003/004 ya integradas, preparar el despliegue de `dispatch-push`, SupabaseCron/pg_net y Vault. La plantilla local `scripts/configure-push-scheduler.sql` define los dos nombres de Vault, validaciones y job por minuto sin secretos; **no está ejecutada ni probada en el servicio alojado**. Aplicarla solo después de la activación administrativa del siguiente paso. No acepta la clave publishable; usa header privado y cuerpo vacío. Restringir lectura de Vault y de las colas administrativas de pg_net; sus administradores siguen siendo personal de confianza.
6. Tras verificar FCM, credenciales, función y scheduler, activar mediante una operación administrativa autorizada `private.push_configuration.enabled=true` (fila `singleton=true`) y secreto Edge `PUSH_DELIVERY_ENABLED=true`. Ambos comienzan desactivados. No existe una opción cliente para administrar estos valores.
7. Generar APK nuevo con el mismo package/certificado y versionCode superior. Hacer una prueba física con dos identidades reales: permiso concedido/denegado, foreground/background/cerrada, lectura/tap, logout/cambio de cuenta, TTL, cancelación y receipt. Registrar evidencia; los tests locales no demuestran push remoto.

## Verificaciones de este cambio

Tests Node ejecutan funciones reales de dominio/worker y sustituyen únicamente fronteras nativas/HTTP en pruebas unitarias. Cubren navegación autorizada/allowlist, fallback solo por esquema ausente, gating sin FCM, logout offline, payload genérico, revalidación, duplicados de lote, ambigüedad, límites de retry, tickets, receipts y persistencia fallida. SQL local verifica eventos, RLS, propietarios, sesiones, bindings, leases y exclusividad. Estos resultados locales son distintos de los 65 controles remotos de integración ya aprobados; ninguno acredita correo o push físico.

El APK code14 se actualizó físicamente sin perder UID ni primera instalación y el usuario confirmó continuidad de su sesión. No equivale a un login nuevo ni a la comprobación funcional de bandeja/avisos entre cuentas. Consultar `PROGRESS.md`, `TESTING.md` y `V1_3_TESTING.md` para evidencias y pendientes.

Fuentes oficiales consultadas: [Expo SDK58 Notifications](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/), [configurar push](https://docs.expo.dev/push-notifications/push-notifications-setup/), [FCMV1](https://docs.expo.dev/push-notifications/fcm-credentials/), [tickets/receipts y garantías](https://docs.expo.dev/push-notifications/sending-notifications/), [seguridad Edge](https://supabase.com/docs/guides/functions/auth), [scheduler Supabase](https://supabase.com/docs/guides/functions/schedule-functions).
