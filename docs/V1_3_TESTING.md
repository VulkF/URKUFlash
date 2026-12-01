# Aceptación V1.3-beta — 2026-12-01

No cambios remotos. El usuario informó posteriormente pruebas manuales satisfactorias del flujoV1.0; se conserva como evidencia reportada. Ningún resultado real se infiere de fixtures, código o confirmación administrativa de usuarios; GPS/push/correo/equipamientoV1.3 requieren su propia aceptación.

Base comprobada: commitrespaldo a141d48, tag backup/v1.0-20261201, bundleGit y APKV1.0 igual al original SHA25656CD7EDCE1F228D6F507B177F88E5A25F7851853265BE1F5774C8E7849B4AEFC. Firma privada conservada fuera de Git. Check anterior: TypeScript/lint,14testsNode+72assertionsSQL aprobados. Cinco pruebas nuevas de callbacks y dos de capacidades aprobadas; no prueban correo real.

| # | Criterio | Estado y evidencia |
|---|---|---|
|1|V1.0 respaldada|APROBADO: commit/tag/bundle/APK igual y firma conservada|
|2|APK actualizado inicia|APROBADO beta.2 en emulador: instalación Success, COLD start 1366ms, bienvenida observada, proceso3775 sin errores propios|
|3|Login existentes|Prueba remota reservada al usuario|
|4|Flujo entrega|72reglasSQLbase aprobadas; usuario informa pruebas manualesV1.0 satisfactorias. Integración alojadaV1.3 todavía pendiente|
|5|PermisosGPS|Foreground implementado; físico pendiente|
|6|GPSdenegado|Operación manual conservada; físico pendiente|
|7|GPSreal|Pendiente teléfono; no confundir emulador con GPSreal|
|8|Coordenadas guardadas|APROBADO SQLlocal: rango, pares, precisión y fechas; remoto pendiente de autorización|
|9|Orden por distancia|APROBADO dominioHaversine/frescura, UI implementada; datosGPS físicos pendientes|
|10|Navegación externa|URLs por coordenadas; apertura física pendiente|
|11|Seguimiento activo|APROBADO dominio: throttle/cancelación/watchtardío; foreground físico pendiente|
|12|Parada terminal|APROBADO SQLrevocación y lifecycleunitario; físico pendiente|
|13|Privacidad ubicación|APROBADO SQLRLS/TTL/proyecciones/identidad; remoto pendiente|
|14|Eventos de aviso|APROBADO triggers/idempotencia SQLlocal; no desplegados|
|15|Bandeja tras reinicio|PersistenciaBD preparada; Android autenticado pendiente|
|16|Push físico|BLOQUEOEXTERNO: sinExpo/EAS/FCM; no se cuenta local como push|
|17|Sin duplicados|APROBADO clavesSQL/duplicadoslote/tickets/POSTambiguo; transporte físico pendiente, no se promete exactly-once del proveedor|
|18|Correo externo|Usuario informa no500actual; recepción y enlace pendientes|
|19|SinExpoGo/Metro|APROBADO bundleHermes verificado y bienvenida ejecutada como APKreleaseautónomo|

## Resultado local actual — beta.2 con vehículo/equipamiento

- `npm.cmd run check`: PASS (exit0), TypeScript y ESLint sin errores; **49/49 pruebas Node**, **280 comprobaciones SQL** y **45 de actualización**. Registro: `artifacts/test-v13-beta2-final.log`.
- SQL: 72 V1, 103 GPS/notificaciones, 61 vehículo/equipamiento y 44 de auditoría independiente. Fixtures revertidos. El ensayo preserva Auth y todos los campos de 14 tablas V1/V1.3 a través de 003/004, incluidos GPS, consentimientos, inbox, dispositivo/outbox y flag push previos a 004; las RPC V1 completan una entrega sin llenar campos nuevos.
- APK autónomo final `dist/URKUFlash-v1.3.apk`: **1.3.0-beta.2 / code14**, 73.480.432 bytes, SHA256 `A7D8DAFD0E61847EF5A031B7EB152B2DD88002F20E79F4650CC8C5B115F271B5`. Build release aprobado en 1m53s, 554 tareas (49 ejecutadas/505 reutilizadas). Firma, package, tres ABI, permisos y bundle Hermes aprobados por verificador; mismo certificado V1.0.
- Instalación sobre la beta previa en emulador: Success, COLD start 1366ms, versión14 comprobada. Captura observada: `artifacts/device/v13-beta2-final-welcome.png`; proceso3775 vivo sin errores AndroidRuntime/ReactNativeJS propios al consultar logs. Prueba de bienvenida, no del perfil autenticado nuevo. Sin actualización del teléfono físico.
- Source map del bundle final incluye los siete módulos de `src/equipment` y excluye código servidor de `supabase/functions`. No se cambió el registro/Auth para añadir vehículo.
- V1.0 conserva SHA256 `56CD7EDCE1F228D6F507B177F88E5A25F7851853265BE1F5774C8E7849B4AEFC`; beta.1 respaldada conserva `8DDBF918238708B5B3A03F08FB38D4B47BDE2CAD19BE5C93D8B9C4E65E7407CD`. 001/002/003 sin cambios. Ningún esquema alojado fue modificado.

| Criterio del módulo | Evidencia local | Aceptación real pendiente |
|---|---|---|
| Cuatro transportes | Fixtures SQL y validación de formularios: identificación opcional, bicicleta sin placa y WALK sin vehículo | Registro Auth con cada transporte; sección nueva en Perfil tras iniciar sesión |
| Edición y cambio de transporte | SQL atómico, snapshot y desactivación compatible; borradores locales diferenciados de datos guardados; revisión independiente de respuestas tardías | Formularios en pantalla pequeña y cambio desde APK anterior |
| Equipos múltiples/capacidad opcional | Dominio y SQL: por tipo, NONE exclusivo, maletero solo CAR, rangos y decimales | Edición con teclado Android |
| Usuarios anteriores | 45 comprobaciones de actualización y entrega por RPC V1 sin campos nuevos | Login de cuentas existentes con APKbeta.2 |
| Resumen para restaurante | Proyección tipada sin placa/notas; SQL autorizado por solicitud y disponibilidad actual | Postulantes visibles en teléfono |
| Protección de placa | RLS y contexto exacto: self/seleccionado activo; OPEN/terminal/otra solicitud no heredan acceso; 44 pruebas independientes | Dos cuentas/dispositivos, cambios de estado y reconexión |
| Entrega + GPS + avisos | 280 SQL y actualización preservan reglas, datos y eventos; flujo V1 reportado satisfactorio por usuario | Flujo V1.3 completo, GPS real, navegación, bandeja tras reinicio y push físico |

Las migraciones 003/004 están preparadas, sin aplicar. Mientras falten, el APK conserva la operación V1 y muestra la nueva sección pendiente de habilitación. La interfaz autenticada de equipamiento, correo externo y push no se declaran aprobados por esta prueba de arranque.

## Registro anterior — beta.1 conservada

- TypeScript y ESLint: PASS. npm test:40/40; backendSQL:175(72V1+103V1.3); ensayo deupgrade:21assertions con3usuarios, solicitudes, postulaciones e historial creados ANTES003 conservados y flujoV1continuado después. Fixtures aislados enPGlite, cero cambios alojados.
- Deno2.9.6 check de index.ts/worker.ts: PASS. El test del handler verifica401/405/503 y ninguna llamada a DB/proveedor si falta autenticación/configuración.
- ExpoDoctor19/20: un check recomienda Expo58.1.0 y tres parches core; versiones existentes preservadas conforme al alcance. Herencia appconfig corregida. No se ocultaron recomendaciones con exclusiones.
- APKfinal dist/URKUFlash-v1.3.apk:1.3.0-beta.1/code13,73.449.820bytes, SHA2568DDBF918238708B5B3A03F08FB38D4B47BDE2CAD19BE5C93D8B9C4E65E7407CD. ABIsarm64-v8a/armeabi-v7a/x86_64, release sin debug, bundleHermes, firmaAPK v2RSA3072idéntica aV1.0.
- PermisosGPSforeground yPOST_NOTIFICATIONS presentes; backgroundlocation/serviciolocalización/alarmasexactas/micrófono/almacenamiento/superposición/vibración prohibidos ausentes. Otras concesiones normales deFirebase/badges se enumeran enlogdeverificación.
- Bundle final incluyeLocationProvider/NotificationProvider/guardlogout, y excluye supabase/functions (credenciales de envío fuera delcliente). Primera compilación15m02; recache final1m57. Preflightsbeta anteriores conservados por script en artifacts/build.
- Captura observada: artifacts/device/v13-beta-final-welcome.png. Un SystemUIANR del emulador inicial impidió correctamente capturas; se recuperó con coldboot sin instantánea y3GB, conservando datos. No se atribuye ese ANR a URKUFlash.
- Logs locales: artifacts/test-v13-final.log (check con39tests antes de añadir testAuthEdge), artifacts/test-v13-node-final.log (40tests), artifacts/build/release.log. No hay usuarios de prueba remotos creados ni teléfono físico actualizado.

## Tras autorización de integración

No ejecutar migraciones ni runner alojado sin autorización. La prueba manual V1.0 terminó satisfactoriamente según el usuario, pero la integración todavía requiere revisión del [conjunto remoto propuesto](REMOTE_CHANGE_REVIEW.md). Después de autorizar: únicamente 003 y 004 pendientes, tras 001/002 ya aplicadas; cuentas TEST revisadas, restaurante APPROVED y dos couriers confirmados. Publicar→postular ambos→elegir uno→recoger→recorrido→entregar/historial; otra solicitud para cancelar antes de recogida. Comprobar privacidad y sesión tras reinicio. No borrar registros.

GPS: permitir/denegar/aproximada/GPSapagado; coordenadas manuales y GPS; orden con solicitudsincoords; navegaciónpickup/destinoasignado; consentimientos independientes, background, logout, revocación y cancelación desde segundo teléfono. Avisos: badge/lectura/fecha/tapcanónico; reinicio y persistencia; cuentas separadas para inbox/tokens; eventos sin duplicar. FCM requiere configuración externa y compilación con sus identificadores públicos.

Evidencia solo versión/hash, IDsTEST, timestamps y resultados. Nunca credenciales, coordenadas privadas, direcciones ajenas ni enlaces de correo en capturas públicas.
