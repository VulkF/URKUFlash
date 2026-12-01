# Activar push Android con Expo y Firebase

Guía operativa revisada el 1 de diciembre de 2026. La integración remota de 003/004 fue autorizada por el usuario, con respaldo previo; su ejecución y verificación corresponden al responsable de integración. Esta guía no acredita que se hayan creado cuentas, desplegado funciones o recibido avisos en un teléfono.

Expo Push Service no cobra por enviar notificaciones. Firebase Cloud Messaging está incluido sin cargo en Spark, que no requiere datos de pago. Mantener Spark y las cuotas gratuitas existentes de Supabase; no vincular facturación ni activar Blaze. [Expo: coste y límites](https://docs.expo.dev/push-notifications/faq/), [Firebase: planes y FCM](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans).

## Pasos personales del propietario

1. Crear o iniciar sesión en [Expo](https://expo.dev/signup) con una cuenta propia. Crear/vincular el proyecto URKUFlash mediante `eas init`, asistido por el responsable desde este repositorio, y confirmar la cuenta propietaria. El UUID resultante es el Project ID público; guardarlo localmente como `EXPO_PUBLIC_EAS_PROJECT_ID` en `.env`. No inventar un UUID. El responsable revisará los cambios de configuración que proponga EAS. No es necesario encargar una compilación cloud ni cambiar el keystore de Android. [Vinculación oficial](https://docs.expo.dev/tutorial/eas/configure-development-build/).

2. Abrir [Firebase Console](https://console.firebase.google.com/) con la cuenta Google propia. Crear un proyecto en Spark y registrar una aplicación Android con el nombre de paquete exacto `ec.urkuflash.app`. Analytics es opcional para este transporte. Descargar el archivo cliente `google-services.json` y dejarlo en `.local/firebase/google-services.json`, sin sufijos como `(1)`. Contiene identificadores de configuración, no una clave privada de cuenta de servicio. `app.config.js` ya reconoce esa ruta. [Registro Android y archivo cliente](https://firebase.google.com/docs/android/setup).

3. En el mismo proyecto Firebase, comprobar **Project settings → Cloud Messaging → Firebase Cloud Messaging API (V1)**. Si está deshabilitada, seguir su enlace de administración para habilitar la API. Usar HTTP v1, no una clave heredada de servidor. [Habilitar la API FCM](https://firebase.google.com/docs/cloud-messaging/send/admin-sdk#enable_the_fcm_http_v1_api).

4. En Firebase, abrir **Project settings → Service accounts → Generate new private key**. Guardar el JSON descargado en una ubicación privada, fuera del código. En Expo, abrir el proyecto y **Project settings → Credentials → Android**, elegir/añadir el identificador `ec.urkuflash.app` y, en **Service credentials → FCM V1 service account key**, subir el JSON mediante **Add a service account key → Upload new key → Save**. Debe pertenecer al mismo proyecto Firebase del archivo cliente. No generar ni reemplazar la firma Android existente. [Ruta oficial de credenciales FCM](https://docs.expo.dev/push-notifications/fcm-credentials/).

| Dato o archivo | Destino |
|---|---|
| UUID público del proyecto Expo | `.env`: `EXPO_PUBLIC_EAS_PROJECT_ID` |
| `google-services.json` **cliente** | `.local/firebase/google-services.json`; sus valores de cliente forman parte del APK |
| JSON **privado** con `private_key` / `type: service_account` | Credenciales FCM V1 de **Expo**, cargado directamente por el propietario; nunca chat, Git, variables `EXPO_PUBLIC_*` ni APK |
| Token de acceso Expo, si se activa seguridad mejorada | Solo secreto servidor `EXPO_ACCESS_TOKEN` en Supabase |

La aplicación y sus usuarios siguen usando Supabase Auth. No se necesita habilitar Firebase Auth, Firestore o Cloud Functions para este flujo.

## Trabajo del responsable después de las cuentas

Lo siguiente es preparación para una activación posterior. La autorización actual permite aplicar únicamente 003/004 tras su respaldo; no se ejecutará la plantilla del scheduler, cambiarán flags ni crearán secretos/servicios push bajo esa autorización de esquema. Presentar la configuración concreta para autorización antes de activarla. Las cuentas y credenciales personales se configuran directamente por su propietario.

- Integrar solamente las migraciones incrementales 003/004 después del respaldo y preflight; no reaplicar 001/002. La bandeja necesita 003, pero la integración SQL por sí sola no habilita push.
- Desplegar `supabase/functions/dispatch-push` con su configuración existente. Crear en **Supabase → Edge Functions → Secrets** `PUSH_DISPATCH_SECRET` aleatorio de al menos 32 caracteres. Mantener `PUSH_DELIVERY_ENABLED` desactivado durante la preparación. Supabase proporciona las variables reservadas de su entorno; ninguna clave de servidor se copia al cliente. Si se habilita seguridad mejorada de push en Expo, crear el token en la cuenta Expo y guardarlo únicamente como `EXPO_ACCESS_TOKEN` en los secretos Edge. [Secretos Edge](https://supabase.com/docs/guides/functions/secrets), [seguridad de Expo Push](https://docs.expo.dev/push-notifications/sending-notifications/#additional-security).
- Preparar Cron, `pg_net` y Vault. Los nombres esperados son `urkuflash_push_function_url` y `urkuflash_push_dispatch_secret`; este último debe coincidir privadamente con `PUSH_DISPATCH_SECRET`. La plantilla `scripts/configure-push-scheduler.sql` no contiene valores secretos y programa una llamada por minuto. Revisar cuotas antes de activarla. [Scheduler oficial Supabase](https://supabase.com/docs/guides/functions/schedule-functions).
- Con las credenciales y función comprobadas, activar administrativamente `private.push_configuration.enabled=true` y `PUSH_DELIVERY_ENABLED=true`; entonces ejecutar la plantilla del scheduler, que exige el flag de base activado. No usar la clave publishable para autenticar el worker ni modificar Auth de usuarios.
- Generar otra release con el script local, **sin `-SkipPrebuild`** la primera vez que se agregue Firebase. Conservar paquete y certificado. `expo-notifications ~58.1.10` ya coincide con SDK 58; el plugin instalado añade configuración Google Services y la biblioteca nativa ya incluye FCM. La primera compilación con este archivo aún debe verificarse. [SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/).

Expo permite compilar localmente sin EAS Build. El camino previsto sigue siendo Gradle/JDK 17 en Windows; EAS se usa para la identidad del proyecto y las credenciales push. Si se elige cloud más adelante, `.local` está ignorado y no se enviará: deberá configurarse expresamente el archivo cliente en ese entorno, sin subir todos los archivos privados de `.local`. [Build local y requisitos push](https://docs.expo.dev/push-notifications/push-notifications-setup/).

## Comprobación final y límites

Instalar el APK nuevo en un **Android físico con Google Play services**: esta app restringe el registro push a dispositivos físicos aunque Expo también soporte emuladores compatibles. Expo Go no admite push remoto Android desde SDK 53. Desde Perfil, conceder permiso y activar los avisos de ese teléfono. Probar un evento real con dos cuentas autorizadas, foreground, segundo plano, cierre normal, apertura del aviso, logout y cambio de cuenta. Un cierre normal no equivale a **Forzar detención**, que requiere volver a abrir la aplicación. Registrar recepción observada y revisar tickets/receipts por separado. [Estados y comportamiento Android](https://docs.expo.dev/push-notifications/what-you-need-to-know/).

En esta beta, el dispositivo tiene un lease servidor de **15 minutos**, renovado cada 5 minutos en primer plano. Tras 15 minutos sin renovar no habrá nuevos envíos hasta reabrir la app. La bandeja sigue disponible y no depende del transporte push. Las credenciales no eliminan ese límite; los detalles y la revocación offline están en [NOTIFICATIONS.md](NOTIFICATIONS.md).

Si no se obtiene token, revisar primero paquete/proyecto Firebase y configuración nativa del APK. Si la API key cliente tiene restricciones, deben permitir **FCM Registration API** y **Firebase Installations API**; una restricción Android debe corresponder al certificado que firma realmente este APK. No copiar una huella de Play si la app se distribuye directamente con otra firma. Un ticket o receipt exitoso confirma una etapa del transporte, no la recepción física.
