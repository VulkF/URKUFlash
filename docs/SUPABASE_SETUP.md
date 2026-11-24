# Configuración de Supabase

La app requiere un proyecto Supabase propio. No utiliza usuarios de demostración ni claves administrativas en Android.

## 1. Crear el esquema

1. Abre tu proyecto en [Supabase Dashboard](https://supabase.com/dashboard).
2. En **SQL Editor → New query**, pega **todo** el contenido de `supabase/migrations/202611240001_initial.sql` y pulsa **Run**.
3. Debe finalizar sin errores. La migración se ejecuta dentro de una transacción; si falla no queda aplicada parcialmente. Conserva el error exacto para corregir su causa. Ejecútala una sola vez en un proyecto nuevo; no desactives RLS ni borres tablas para repetirla.
4. Comprueba en **Table Editor** las siete tablas `profiles`, `restaurant_profiles`, `courier_profiles`, `delivery_requests`, `delivery_private_details`, `delivery_applications` y `delivery_status_history`.
5. Alternativa con CLI ya autenticada: `npx.cmd supabase link --project-ref TU_PROJECT_REF` y `npx.cmd supabase db push`. La CLI lleva el historial de migraciones y omite versiones ya aplicadas. No combines aplicación manual y CLI sin reconciliar primero su historial.

## 2. Valores públicos de la app

1. Copia la URL de **Project Settings → Data API** y la clave **publishable** de **Project Settings → API Keys** (la ubicación puede aparecer como **Connect → App Frameworks**).
2. Crea `.env` a partir de `.env.example` en la raíz:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://TU_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_TU_CLAVE_PUBLICA
```

Una clave `anon` JWT del panel **Legacy API Keys** también puede colocarse en `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Ambas son públicas y están protegidas por RLS. Nunca uses `service_role`, `sb_secret_…`, contraseña de base de datos ni credenciales SMTP en la app. Las variables `EXPO_PUBLIC_` se incorporan al bundle: recompila el APK después de cambiarlas.

## 3. Correo y enlaces Android

1. En **Authentication → Sign In / Providers → Email**, activa el proveedor Email y mantén **Confirm email** habilitado.
2. En **Authentication → URL Configuration**, usa **Site URL** `urkuflash://auth/callback`.
3. Añade exactamente estas **Redirect URLs**:
   - `urkuflash://auth/callback`
   - `urkuflash://auth/reset-password`
4. Conserva las plantillas predeterminadas de **Confirm signup** y **Reset password** con `{{ .ConfirmationURL }}`. No sustituyas el enlace por una URL directa al APK.
5. Instala el APK antes de abrir el correo en el mismo teléfono Android. El esquema `urkuflash` abre la aplicación; las pruebas en Expo Go no validan el enlace de una compilación autónoma.
6. Si el enlace se abrió en otro dispositivo y PKCE no puede intercambiar el código, confirma el correo e inicia sesión normalmente en el dispositivo de registro; para recuperar contraseña, solicita un nuevo enlace desde el Android donde lo abrirás. No desactives la confirmación.

Referencias oficiales: [Supabase Auth para React Native](https://supabase.com/docs/guides/auth/quickstarts/react-native) y [enlaces profundos móviles](https://supabase.com/docs/guides/auth/native-mobile-deep-linking).

## 4. SMTP para usuarios externos

El servicio de correo predeterminado de Supabase está limitado y puede rechazar destinatarios que no pertenecen al equipo del proyecto. Si aparece un error de destinatario no autorizado o no puedes probar con usuarios externos:

1. En **Project Settings → Authentication / Authentication → Email → SMTP Settings**, habilita **Custom SMTP**.
2. Configura remitente y dominio verificados, servidor, puerto y credenciales de un proveedor de correo propio.
3. Mantén usuario/contraseña SMTP únicamente en el dashboard, nunca en `.env` de Expo.
4. Revisa **Authentication → Rate Limits** y los logs del proveedor; reenvía la confirmación desde la app y verifica recepción real.
5. Si el proveedor requiere contratación, decide primero el plan sin autorizar gastos automáticamente.

Consulta [SMTP personalizado](https://supabase.com/docs/guides/auth/auth-smtp). No se considera probada la confirmación hasta recibir y abrir el correo real.

## 5. Aprobación administrativa

1. Registra el restaurante desde la app y confirma su correo real.
2. En **Table Editor → restaurant_profiles**, localiza su `user_id` y revisa `business_name`, `address` y `ruc` cuando corresponda.
3. Un administrador del proyecto cambia **solo** `approval_status` a `APPROVED` o `REJECTED` y guarda.
4. El usuario actualiza su perfil en la app. `PENDING`/`REJECTED` no pueden publicar aunque el correo ya esté confirmado.
5. Si cambia nombre comercial, dirección o RUC, un trigger restablece `PENDING`; revisa y aprueba de nuevo. No existe rol de administrador seleccionable en Android.

## 6. Realtime y comprobación

La migración añade solicitudes, postulaciones e historial a `supabase_realtime` si la publicación existe. Los destinatarios privados y teléfonos no se publican. Las políticas RLS siguen filtrando los eventos. La app debe conservar actualización manual/periódica como respaldo.

1. Usa un restaurante aprobado y dos cuentas reales de repartidor confirmadas, en al menos dos dispositivos.
2. Activa disponibilidad, publica una solicitud y postula ambos repartidores.
3. Selecciona uno desde el restaurante: únicamente él debe ver la dirección exacta y avanzar `ASSIGNED → PICKED_UP → IN_TRANSIT → DELIVERED`.
4. Comprueba rechazo del otro, historial y revocación de dirección/contacto al terminar.
5. Repite una solicitud con cancelación antes de recogida. Sigue la matriz de `docs/TESTING.md`; no extrapoles resultados del test SQL local a correo o Android reales.

## Pruebas SQL aisladas

`supabase/tests/backend_contract.sql` inserta datos sintéticos exclusivamente para pruebas y termina con `ROLLBACK`. Ejecútalo después de la migración en una base de pruebas aislada, nunca como sustituto del registro Auth real. El runner local `scripts/test-backend.mjs` inicializa PostgreSQL embebido con un esquema Auth mínimo: valida SQL/RLS y reglas, pero no el servicio Auth alojado, envío de correo, Realtime remoto ni concurrencia entre conexiones PostgreSQL independientes.
