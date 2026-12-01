# Respaldo privado y comprobación de 003/004

La autorización de integración exige primero verificar el proyecto `owxzkppqhbruwljzztlt`, su esquema V1/002 y un respaldo recuperable. Los archivos de esta guía están preparados localmente. Su existencia no demuestra que se haya generado un respaldo ni restaurado una base. No ejecutan las migraciones. El propietario introduce su contraseña exclusivamente en una consola local; nunca en chat, Git, JSON o una URI.

## Probe de versión, sin volcado

Desde la carpeta del proyecto:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\probe-supabase-version.ps1
```

Usa `.local/supabase-connection.json`, con solo `projectRef`, `host`, `port`, `database` y `user`. Se admite el host directo de ese proyecto con usuario `postgres`, o Session pooler con usuario `postgres.owxzkppqhbruwljzztlt`; puerto 5432 y base `postgres`. No usar Transaction pooler/6543 ni cadenas completas. `psql18` puede consultar la versión de un servidor anterior; este probe no vuelca ni cambia datos.

El resultado no secreto se escribe en `.local/supabase-probe-result.json`: primero `STARTED`, después éxito con versión y `readOnly=true`, o `FAILED` con categoría limitada sin error crudo. Exigir salida0, estado `READ_ONLY_PROBE_OK` y fecha de la ejecución actual. Una contraseña vacía se rechaza antes de conectar. Un archivo antiguo no acredita una conexión reciente. El helper de respaldo también permite `-ProbeOnly`.

## Crear el archivo de respaldo

Después de conocer la major, escoger clientes de esa misma major. Por ejemplo, **solo si el probe confirma17**:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\backup-supabase.ps1 -PgBinDirectory .\.local\tools\pgsql17\bin
```

La política local exige que `psql`, `pg_dump`, `pg_dumpall` y `pg_restore` coincidan con la major del servidor. PostgreSQL permite ciertos cruces de versión, pero ello no acredita recuperar un archivo nuevo sobre un servidor anterior. El volcado custom usa una instantánea consistente; se conservan también roles por separado, porque `pg_dump` no los incluye. [PostgreSQL: pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html), [pg_dumpall](https://www.postgresql.org/docs/17/app-pg-dumpall.html).

El helper realiza únicamente consultas y exportación:

1. Confirma servidor, roles, funciones de Auth, columnas de sesión, trigger original y helper de privacidad002. Si encuentra003/004 o una publicación Realtime de todas las tablas, se detiene para revisión.
2. Obtiene conteos y huellas agregadas de campos V1 fijos, además de una huella del conjunto completo de registros Auth. No devuelve filas, nombres, teléfonos, correos, coordenadas, placas ni hashes individuales de contraseñas. Las huellas detectan cambios; no sustituyen al respaldo ni equivalen a un registro de migraciones.
3. Exporta `auth`, `public` y `private` en un archivo custom, conservando propietarios, ACL, funciones, políticas, restricciones y el trigger personalizado `auth.users → private.handle_new_user`. No usa `--no-owner`, `--no-privileges` ni exportación filtrada por RLS. Un fallo de permisos detiene la operación; no existe fallback a CSV o tablas parciales.
4. Exporta roles con `--roles-only --no-role-passwords`. No conserva contraseñas de roles PostgreSQL. El archivo Auth sí puede contener hashes de usuarios, sesiones y otros datos sensibles: es privado y nunca se adjunta a chat ni Git.
5. Si hay buckets, incorpora su esquema Storage. Si hay objetos externos o large objects, se detiene: los bytes de Storage requieren un respaldo separado; sus metadatos SQL no bastan.
6. Lee el índice local con `pg_restore --list`, exige datos de las siete tablas V1/Auth, el trigger, la función y entradas de seguridad; compara conteos/huellas antes y después, y genera SHA256/manifiesto. Nunca restaura.

Conviene coordinar una pausa breve de registros y operaciones mientras se compara integridad. El archivo custom tiene su propia instantánea consistente; los conteos anteriores/posteriores proceden de otras transacciones. Una diferencia obliga a repetir la exportación durante una pausa y no implica por sí misma corrupción.

Los archivos se crean en `.local/backups/supabase/<fecha-id>/`, ignorada por Git, con ACL de Windows limitada al usuario actual y SYSTEM. Incluyen `app-auth.dump`, `roles-no-passwords.sql`, `archive-toc.txt`, `preflight.json`, `postflight.json`, `manifest.json` y sus hashes. Un intento fallido conserva parciales y estado `FAILED_INCOMPLETE`; no se elimina nada ni se declara respaldo completo. Guardar una segunda copia privada en un medio controlado por el propietario y comprobar sus hashes antes de considerarla preservada.

La contraseña vive temporalmente en memoria y en el entorno de los procesos hijos; no se incorpora a argumentos, al entorno persistente, al manifiesto ni a logs. `PGOPTIONS` establece transacciones de solo lectura. Se exige TLS con `sslmode=require`; al no disponer de una CA configurada, no se afirma verificación de identidad equivalente a `verify-full`. [PostgreSQL: verificación TLS](https://www.postgresql.org/docs/17/libpq-ssl.html).

## Recuperación y límites del respaldo

El estado final es **`BACKUP_CREATED_NOT_RESTORE_TESTED`**. `pg_restore --list` y los hashes prueban que el archivo puede inspeccionarse y conservarse; no ejecutan ni prueban una restauración completa. Revisar su completitud, cobertura y procedimiento de recuperación; un ensayo aislado compatible aportaría una comprobación adicional y todavía no se ha realizado. Una carencia concreta de datos o dependencias necesarias debe resolverse antes de integrar. No hay restauración automática, conexión a un destino ni comandos destructivos en estos helpers.

Este respaldo lógico es de la aplicación y Auth, no una imagen del cluster Supabase. Requiere una instalación compatible con sus roles y objetos gestionados, extensiones y versiones. No incluye configuración del servicio Auth/SMTP, claves API/JWT de plataforma, despliegues/secrets de Edge, configuración de cron, archivos externos Storage ni esquemas fuera del alcance del manifiesto.

La guía oficial de Supabase separa roles, esquema y datos para su flujo CLI, que requiere Docker. Sus filtros gestionados deben revisarse: las modificaciones personalizadas en `auth`/`storage`, incluido nuestro trigger hacia `private`, necesitan conservación explícita. También separa los archivos Storage y la configuración de servicios. Esta alternativa nativa los captura en el archivo del alcance indicado; no se debe aplicar ciegamente el DDL de Auth gestionado a otro proyecto. [Supabase: respaldo y restauración con CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).

El ensayo futuro se realiza en un destino aislado sin conexión al proyecto original: revisar roles sin recrear indebidamente roles gestionados; preparar el scaffold Supabase y extensiones compatibles; revisar el TOC para decidir DDL gestionado frente a objetos personalizados; restaurar datos en orden compatible con FK y triggers; comprobar propietarios/ACL/RLS, conteos y campos V1, y probar Auth y el flujo con cuentas de ensayo. Evitar que un trigger de alta ya instalado duplique perfiles durante la carga. Documentar las decisiones y los resultados. No se ha realizado este ensayo y no se autoriza restaurar producción con esta guía.

## Comprobación antes y después de integrar

`scripts/v13-backup-preflight.sql` se puede ejecutar con el rol administrativo de SQL Editor. Usa una transacción `REPEATABLE READ READ ONLY` y devuelve un JSON con metadatos/conteos/huellas. Sus campos V1 están enumerados expresamente: las nuevas columnas GPS nulas no cambian la huella por sí mismas. Comparar Auth y las siete tablas existentes antes/después con una pausa coordinada. No presupone un ledger de migraciones; comprueba objetos reales.

Después de aplicar exclusivamente003 y luego004, con los requisitos anteriores ya satisfechos, `scripts/postintegration-v13-schema.sql` inspecciona:

- dieciséis tablas, RLS, propietarios y ausencia de DML directo del cliente;
- firmas RPC V1/nuevas, permisos, `SECURITY DEFINER` y `search_path`;
- helpers internos, once triggers, restricciones, índices parciales, políticas y tipos;
- columnas GPS, enum de equipos y publicación Realtime;
- conteos, backfill de preferencias, incompatibilidades activas y capability4;
- flag push privado, que debe seguir desactivado en esta integración.

Es exclusivamente lectura de catálogos y agregados. No llama RPC operativas, no cambia roles, no instala fixtures de Auth, no publica solicitudes ni activa push. Si faltan objetos o aparece un resultado inesperado, detener la integración y conservar el diagnóstico. Nunca ejecutar los contratos `supabase/tests` en producción.

Para el runner local preparado existe además `scripts/verify-v13-stage.sql`, diseñado para `psql --set=stage=002|003|004` y metacomandos condicionales de psql, no para pegar completo en Dashboard. Devuelve un JSON con `read_only`, `stage`, `ok` y comprobaciones booleanas. La etapa002 exige V1/002 y ausencia de objetos nuevos conocidos, incluidas columnas/RPC parciales; la003 exige su inventario y ausencia de004; la004 comprueba el conjunto final. También verifica RLS/permisos, triggers, deduplicación, preferencias, privacidad y push apagado. Un error SQL o cualquier comprobación falsa debe detener el runner antes de la siguiente migración. El archivo comprueba estados; no autoriza ni aplica cambios.

Validación local realizada: ambos SQL se ejecutaron en PostgreSQL embebido; el preflight V1/002 confirmó solo lectura y privacidad002; tras003/004, veinte resultados y 245 filas de metadatos incluyeron las tablas/RPC/triggers esperadas sin DML directo ni ejecución anónima. Una comprobación adicional aislada verifica que la huella completa de Auth detecta cambios ajenos a identidad/confirmación. El checker por etapas pasó ocho casos locales, con diecinueve comprobaciones en002 y veintitrés en003/004, incluidos rechazos de estados parciales/permisos alterados/push encendido. Los helpers PowerShell pasaron análisis sintáctico; la auditoría independiente verificó offline argumentos de Windows y aislamiento de contraseña/entorno. Esto no acredita conexión remota, exportación ni restauración.
