# Autenticación y correo — revisión V1.3

## Estado y límite actual

El usuario informa dos restaurantes registrados y confirmación manual desde Supabase. El rechazo Gmail535 de V1.0 es un antecedente; **no identifica por sí solo el fallo de diciembre**. No se cambió Auth remoto, SMTP, plantillas, redirects ni usuarios durante este desarrollo. La prueba de correo con cuenta externa permanece pendiente. Se espera un evento Auth reciente suministrado por el propietario.

## Revisión local ejecutada

| Elemento | Implementación conservada / comprobación |
|---|---|
| Registro | signUp envía email/password y metadatos requeridos por private.handle_new_user; sin aprobación administrativa en metadata |
| Confirmación | Supabase debe tener Confirm email activo; una sesión inmediata inesperada en signUp se rechaza de forma explícita |
| Reenvío | auth.resend type signup, emailRedirectTo callback; UI impide repetición durante60s tras respuesta correcta |
| Recuperación | resetPasswordForEmail con redirectTo reset-password; updateUser tras sesión validada |
| Callbacks | urkuflash://auth/callback y urkuflash://auth/reset-password; ambos siguen registrados en Android y config.toml |
| PKCE | CSPRNG/SHA256 nativos expo-crypto; sesión SecureStore cifrada; pruebas RFC7636 existentes conservadas |
| Perfil | Trigger001 crea profiles y subtipo por rol; migraciones001/002 se conservan sin cambios |
| Red | Auth60s, datos20s; no reintento automático de altas ni secretos en diagnósticos |

Se corrigió un defecto local comprobable: reemplazar `#` por `?` perdía tokens de un fragmento si ya existía una query. src/domain/authLink.ts analiza ambos por separado, admite únicamente los dos callbacks exactos y no reproduce error_description arbitrarios con posibles secretos. El modo de recuperación solo se activa después de un intercambio/sesión válido. Un intercambio interrumpido deja reabrir el enlace en la misma ejecución en vez de bloquearlo por deduplicación prematura. Cinco pruebas específicas ejercitan PKCE, fragmentos con query, URLs ajenas, errores y enlaces incompletos.

Estas pruebas verifican lógica local, no recepción SMTP, enlaces emitidos por el servidor ni apertura en un teléfono real. No se ha afirmado que el defecto corregido sea la causa actual del correo perdido.

## Información mínima para el siguiente paso remoto

Sin modificar ajustes, abrir **Logs → Log Type: Auth** como categoría principal; última hora; quitar filtros heredados de API Gateway. Localizar el intento reciente de registro/reenvío y conservar solamente fecha/hora, error, msg/event_message, status/error_code y request_id. Ocultar correos, IP, tokens y enlaces. Si no hay error Auth, revisar Spam/Promociones y entrega en el proveedor de correo; una respuesta de aceptación no acredita llegada al buzón.

Después de autorización de integración, comprobar en Dashboard:

1. Authentication → Sign In / Providers → Email: proveedor activo y Confirm email activo. No modificar para ocultar el problema.
2. Authentication → Emails → SMTP Settings: host/puerto/remitente/usuario coherentes; credencial solo dentro de Supabase. Renovar contraseña de aplicación únicamente si el error reciente lo justifica.
3. Authentication → URL Configuration: ambos callbacks exactos autorizados.
4. Authentication → Emails → Templates: Confirm signup y Reset password conservan `{{ .ConfirmationURL }}`. El proveedor no debe reescribir o prefetchear enlaces de un solo uso de forma que los consuma antes del usuario.
5. Authentication → Users y Table Editor: verificar creación del usuario/perfil/subtipo sin editar contraseñas/tokens ni insertar usuarios por SQL. Confirmación de email y approval_status comercial son independientes.

## Prueba real pendiente

En una cuenta de prueba externa autorizada: registrar desde APK instalado; recibir correo; abrir enlace en el mismo Android; iniciar sesión; comprobar PENDING; reenviar una confirmación separada; recuperar contraseña desde ese mismo teléfono; comprobar enlace vencido y persistencia tras reinicio. Registrar evidencias sin datos personales. La confirmación manual administrativa no se cuenta como prueba del correo.

Referencias primarias: [Auth por contraseña](https://supabase.com/docs/guides/auth/passwords), [deep linking móvil](https://supabase.com/docs/guides/auth/native-mobile-deep-linking), [correo Auth no recibido](https://supabase.com/kb/troubleshooting/not-receiving-auth-emails-from-the-supabase-project-OFSNzw), [Logs del dashboard](https://supabase.com/docs/guides/observability/logs).
