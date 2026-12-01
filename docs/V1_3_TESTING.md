# Aceptación V1.3-beta — 2026-12-01

003/004 integradas bajo autorización, tras respaldo privado verificado. El APK beta.2 está actualizado en Android físico y se probó junto al emulador. Se separan resultados medidos por herramientas, pruebas locales y aceptación reportada por el usuario. Push y seguimiento del courier en un Android real continúan pendientes.

Base comprobada: commitrespaldo a141d48, tag backup/v1.0-20261201, bundleGit y APKV1.0 igual al original SHA25656CD7EDCE1F228D6F507B177F88E5A25F7851853265BE1F5774C8E7849B4AEFC. Firma privada conservada fuera de Git. Check anterior: TypeScript/lint,14testsNode+72assertionsSQL aprobados. Cinco pruebas nuevas de callbacks y dos de capacidades aprobadas; no prueban correo real.

| # | Criterio | Estado y evidencia |
|---|---|---|
|1|V1.0 respaldada|APROBADO: commit/tag/bundle/APK igual y firma conservada|
|2|APK actualizado inicia|APROBADO beta.2 emulador y teléfono: adb install-r Success, COLD físico3060ms, code14/proceso vivo; usuario confirma apertura|
|3|Login existentes|Restaurante conserva sesión en el teléfono; usuario inició la cuenta de courier en el emulador beta.2 y operó correctamente|
|4|Flujo entrega|Usuario reporta recorrido V1.3 hasta el final sin novedades entre restaurante físico y courier emulado; es prueba funcional, no traslado de productos|
|5|PermisosGPS|Obtención de ubicación desde restaurante físico confirmada por usuario; permiso denegado y variantes todavía pendientes|
|6|GPSdenegado|Operación manual conservada; físico pendiente|
|7|GPSreal|Usuario confirma obtención mediante «Usar ubicación de este teléfono» en Android físico; no se solicitaron coordenadas en chat|
|8|Coordenadas guardadas|Usuario confirma guardado desde restaurante y permanencia al volver a Perfil; esquema/constraints remotos verificados; corroboración SQL agregada adicional pendiente|
|9|Orden por distancia|APROBADO dominioHaversine/frescura, UI implementada; datosGPS físicos pendientes|
|10|Navegación externa|URLs por coordenadas; apertura física pendiente|
|11|Seguimiento activo|APROBADO dominio: throttle/cancelación/watchtardío; foreground físico pendiente|
|12|Parada terminal|APROBADO SQLrevocación y lifecycleunitario; físico pendiente|
|13|Privacidad ubicación/placa|41 lecturas reales de permisos/RPC aprobadas,14 casos omitidos por contexto ausente; placa oculta en postulación y visible solo tras selección confirmadas por usuario; GPScourier sin datos frescos no probado|
|14|Eventos de aviso|Solicitud publicada, postulación y selección generaron avisos confirmados por usuario; flujo posterior sin novedades. Cancelación/rechazo no verificados individualmente en esta sesión|
|15|Bandeja tras reinicio|APROBADO reportado: usuario cerró/reabrió el celular y confirmó conservación de los avisos|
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

Ese resultado local precedió a la integración posterior descrita abajo. El fallback conserva la operación V1 cuando falta el esquema, pero003/004 ya están aplicadas en el proyecto actual. La prueba de arranque por sí sola no acredita equipamiento, correo externo o push.

## Integración alojada y teléfono — posterior a los resultados locales

003/004 aplicadas de forma autorizada después de crear y verificar el respaldo privado. 19 controles de baseline002 y23 por cada etapa003/004 aprobaron en transacciones READ ONLY: tablas, RLS/permisos, contratos RPC, helpers, triggers, índices, constraints, publicación, backfill y pushOFF. No hubo fallos ni reintentos. Se compararon las siete tablas V1 y todos los campos de Auth antes/después: conteos y huellas iguales. El catálogo comprueba definiciones y privilegios; no sustituye la ejecución de RPC con cuentas/dispositivos.

Se conservaron5usuarios/perfiles,3restaurantes,2couriers,1solicitud,1postulación,1detalle privado y5eventos históricos. Backup e informe privado en las rutas de PROGRESS.md, sin secretos en Git. No se ensayó restauración completa. No se desplegó Edge/Cron/FCM ni se activó push.

APK físico: misma firma verificada; update-r Success, appId/fecha de instalación inicial conservados y code14 comprobado. Arranque COLD3060ms, proceso vivo; usuario confirma sesión anterior intacta. Logcat propio sin errores RN/AndroidRuntime observados, con mensajes nativos/vendor registrados por categoría. No es una prueba completa de todas las pantallas.

El usuario confirmó después obtención y guardado GPS desde su cuenta de restaurante; se le indicó salir/volver a Perfil para comprobar permanencia y respondió que quedó guardado. Se conserva como aceptación reportada desde Android físico, sin exponer coordenadas. Vehículo/equipamiento, eventos reales de notificación, persistencia de bandeja, navegación y entrega completa V1.3 deben anotarse solo cuando se ejecuten. La prueba V1.0 reportada satisfactoria no se extrapola a estas funciones nuevas.

### Aceptación guiada posterior

El usuario eligió restaurante en celular y courier en emulador. Confirmó equipo guardado y persistente, disponibilidad activada, publicación de una solicitud explícita de PRUEBA, aviso al courier, postulación y aviso al restaurante. Confirmó equipo visible y placa completa oculta antes de seleccionar; tras selección manual confirmó asignación y placa visible solo entonces. Después informó recorrido hasta el final sin novedades y confirmó que la bandeja conserva los avisos tras reabrir. Son resultados reportados durante la sesión, no un traslado físico de productos ni una inspección del vehículo.

Comprobación SQL alojada adicional: **41 PASS,14 SKIP,0 FAIL**, transacción READ ONLY, sin fixtures ni RPC de escritura y rol restaurado. Se ejercitaron lecturas y denegaciones sobre datos existentes: RPC5presentes, anonimato/identidad/solicitud ajena, filas propias/ajenas, placa propia y terminal y datos del destinatario terminales. Los14casos sin contexto no se contaron como aprobados: faltaban tokens push, posiciones courier frescas, determinadas filas ajenas y entregas OPEN/activas al momento de consulta. La prueba ya había avanzado a su final; no se crearon datos artificiales para llenar esos casos. Ver RUNTIME_READONLY_VALIDATION.md.

Pendientes relevantes: GPS/seguimiento del repartidor en Android real (el emulador mantuvo compartición desactivada), movimiento, revocación/denegación y navegación física, pushExpo/FCM, correo externo completo y casos de cancelación/rechazo no observados individualmente. El entregable conserva la etiqueta **V1.3-beta.2** con esos límites explícitos.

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
