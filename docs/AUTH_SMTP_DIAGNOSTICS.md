# Diagnóstico de registro y correo Auth

Un `POST /auth/v1/signup` con HTTP 500 y un aviso de envío de correo no identifica por sí solo la causa. El texto auténtico del evento **Auth** es el siguiente dato necesario. Un evento de checkpoint normal de PostgreSQL no muestra el error del registro. Supabase recomienda revisar Auth primero y consultar Postgres si el mensaje señala la base de datos. [Guía oficial para errores al crear usuarios](https://supabase.com/kb/troubleshooting/database-error-saving-new-user-RU_EwB).

## Localizar el mensaje útil

1. Abre tu proyecto → **Logs → Auth**; también existe el acceso [Auth Logs](https://supabase.com/dashboard/project/_/logs/auth-logs). En la vista unificada actual selecciona **Log Type = Auth** expresamente: el listado predeterminado puede mostrar solo API Gateway y Postgres.
2. Selecciona el intervalo alrededor del intento, con la fecha correcta. Para el evento observado a **07:06:38 UTC**, usa aproximadamente **07:04–07:09 UTC** de ese mismo día. Si el visor usa hora de Ecuador continental/Colombia, corresponde a **02:06:38 UTC−5**.
3. Filtra `POST`, `/signup` y errores/500 si esos filtros están disponibles. Abre el detalle de la fila, no solo el resumen de API Gateway.
4. Conserva `timestamp`, `request_id` si existe, `msg`/`event_message`, `error` y cualquier código SMTP o SQLSTATE. Antes de compartir, oculta correos, IP, enlaces de confirmación y cualquier token; no compartas credenciales SMTP ni cabeceras Authorization.
5. Si aparece `Database error saving new user`, busca después el mismo intervalo en **Postgres** y el SQLSTATE/constraint original. Si aparece envío SMTP, comienza por la respuesta SMTP o el fallo de conexión/template. [Filtros y fuentes de Logs](https://supabase.com/docs/guides/observability/logs).

## Leer sin cambiar el proyecto

Si el mensaje Auth necesita corroboración de esquema, ejecuta **manualmente** `scripts/supabase-auth-diagnostics.sql` en **SQL Editor → New query** con el rol administrativo del Dashboard. El script abre una transacción **READ ONLY** y termina con COMMIT; no crea usuarios, modifica filas, llama SMTP, cambia permisos ni desactiva triggers/RLS.

Muestra existencia y tipos de columnas, triggers de `auth.users`, configuración segura y permisos efectivos del propietario de `private.handle_new_user`, nombres de constraints, totales y timestamps de los últimos 20 minutos. No selecciona correos, datos de contacto, metadatos de usuarios, contraseñas, hashes ni tokens. Si el intento es más antiguo, repite el diagnóstico cerca de un nuevo intento autorizado o ajusta conscientemente la ventana de lectura; no presentes una ventana vacía como prueba de un error anterior.

Un trigger ausente/deshabilitado, un objeto faltante o permisos insuficientes del **propietario de la función** justifican investigar esa configuración. Que `anon`/`authenticated` no tengan EXECUTE directo sobre el trigger es lo previsto; no se corrige concediéndolo. Los conteos no bastan para identificar por sí solos la causa.

## Interpretación de mensajes, sin adelantar conclusiones

| Mensaje auténtico | Área que conviene comprobar |
|---|---|
| `535` y credenciales rechazadas | Usuario SMTP completo y contraseña de aplicación de esa misma cuenta; no implica que esa sea la causa si el log no muestra 535. |
| `534` y contraseña específica requerida / acceso desde navegador | Requisitos de la cuenta Google, contraseña de aplicación y políticas de acceso. |
| `530` / STARTTLS requerido | Configuración de transporte TLS/STARTTLS y puerto. |
| `dial tcp`, DNS, `i/o timeout`, `connection refused` | Conexión desde el servicio Auth hacia el host/puerto; no es evidencia de contraseña incorrecta. |
| `TLS handshake`, certificado o protocolo TLS | Host, puerto y modo de transporte; conservar el mensaje concreto antes de cambiar ajustes. |
| `421`, `450` o `451` | Rechazo temporal o límite; interpretar también el código extendido y el texto. |
| `550` y política/remitente rechazado | Política del proveedor y remitente autorizado; no asumir un problema en React Native. |
| Error de plantilla, `template` o HTML | Plantilla de confirmación y sintaxis; conservar `{{ .ConfirmationURL }}`. |
| `23502` / `23514` / `22P02` y `handle_new_user` | Datos requeridos, constraint o enum del registro; consultar nombre de campo/constraint sin publicar sus valores. |
| `42501` / `42P01` y trigger | Permisos del definer u objeto ausente, respectivamente. |

La correspondencia de códigos Gmail se basa en la [referencia oficial SMTP de Google](https://knowledge.workspace.google.com/admin/support/troubleshooting/gmail-smtp-errors-and-codes). Los errores de red/TLS son pistas del mensaje de conexión, no un diagnóstico de este incidente. Los SQLSTATE se contrastan con el trigger del proyecto y el log PostgreSQL.

## Comprobación manual de Gmail cuando el log señale SMTP

En Supabase conserva **Confirm email = ON**. Verifica localmente que el host sea `smtp.gmail.com` sin `https://`, el puerto sea **587** para TLS, y el usuario SMTP sea la dirección completa de la cuenta que generó la contraseña de aplicación. No pegues su contraseña en el repositorio ni en una conversación. Google documenta esa combinación; 465 corresponde a SSL y no debe cambiarse a ciegas. [Configuración SMTP oficial de Google](https://knowledge.workspace.google.com/admin/gmail/send-email-from-a-printer-scanner-or-app).

La contraseña de aplicación requiere verificación en dos pasos y puede revocarse al cambiar la contraseña principal. Algunas cuentas administradas o con políticas especiales pueden no permitirla. Si hace falta renovar esa credencial, lo hace el propietario dentro de Google y la guarda directamente en Supabase. [Contraseñas de aplicación de Google](https://support.google.com/accounts/answer/185833).

Una respuesta de aceptación SMTP tampoco demuestra recepción en la bandeja: después se comprueba el correo real y el enlace en Android. Supabase distingue los problemas al entregar al proveedor de los problemas posteriores de entrega. [Correo Auth no recibido](https://supabase.com/kb/troubleshooting/not-receiving-auth-emails-from-the-supabase-project-OFSNzw).

## Por qué cero usuarios no descarta SMTP

En el [código oficial actual de Supabase Auth](https://github.com/supabase/auth/blob/master/internal/api/signup.go), la ruta de registro agrupa la inserción y el envío de confirmación dentro de una transacción. Por ello, **es posible** que un fallo posterior de envío revierta también usuario y perfil. Esta observación de código no confirma la versión alojada ni lo ocurrido en un intento concreto: el mensaje Auth decide qué investigar. Un fetch cancelado en el cliente tampoco demuestra por sí solo si el servidor confirmó o revirtió la operación.

No deshabilites confirmación, RLS ni el trigger para ocultar el fallo. No insertes manualmente usuarios en `auth.users` para saltarte el registro ni repitas cambios de SMTP sin conservar primero el error auténtico.
