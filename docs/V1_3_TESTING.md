# Aceptación V1.3-beta — 2026-12-01

No cambios remotos: el usuario pruebaV1.0 en paralelo. Ningún resultado real se infiere de fixtures, código o confirmación administrativa de usuarios.

Base comprobada: commitrespaldo a141d48, tag backup/v1.0-20261201, bundleGit y APKV1.0 igual al original SHA25656CD7EDCE1F228D6F507B177F88E5A25F7851853265BE1F5774C8E7849B4AEFC. Firma privada conservada fuera de Git. Check anterior: TypeScript/lint,14testsNode+72assertionsSQL aprobados. Cinco pruebas nuevas de callbacks y dos de capacidades aprobadas; no prueban correo real.

| # | Criterio | Estado y evidencia |
|---|---|---|
|1|V1.0 respaldada|APROBADO: commit/tag/bundle/APK igual y firma conservada|
|2|APK actualizado inicia|APROBADO emulador: instalaciónSuccess, COLDstart2706ms, bienvenida observada, proceso3668 sin errores propios|
|3|Login existentes|Prueba remota reservada al usuario|
|4|Flujo entrega|72reglasSQLbase aprobadas; manualV1.0 en curso sin resultados comunicados|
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

## Resultado local final

- TypeScript y ESLint: PASS. npm test:40/40; backendSQL:175(72V1+103V1.3); ensayo deupgrade:21assertions con3usuarios, solicitudes, postulaciones e historial creados ANTES003 conservados y flujoV1continuado después. Fixtures aislados enPGlite, cero cambios alojados.
- Deno2.9.6 check de index.ts/worker.ts: PASS. El test del handler verifica401/405/503 y ninguna llamada a DB/proveedor si falta autenticación/configuración.
- ExpoDoctor19/20: un check recomienda Expo58.1.0 y tres parches core; versiones existentes preservadas conforme al alcance. Herencia appconfig corregida. No se ocultaron recomendaciones con exclusiones.
- APKfinal dist/URKUFlash-v1.3.apk:1.3.0-beta.1/code13,73.449.820bytes, SHA2568DDBF918238708B5B3A03F08FB38D4B47BDE2CAD19BE5C93D8B9C4E65E7407CD. ABIsarm64-v8a/armeabi-v7a/x86_64, release sin debug, bundleHermes, firmaAPK v2RSA3072idéntica aV1.0.
- PermisosGPSforeground yPOST_NOTIFICATIONS presentes; backgroundlocation/serviciolocalización/alarmasexactas/micrófono/almacenamiento/superposición/vibración prohibidos ausentes. Otras concesiones normales deFirebase/badges se enumeran enlogdeverificación.
- Bundle final incluyeLocationProvider/NotificationProvider/guardlogout, y excluye supabase/functions (credenciales de envío fuera delcliente). Primera compilación15m02; recache final1m57. Preflightsbeta anteriores conservados por script en artifacts/build.
- Captura observada: artifacts/device/v13-beta-final-welcome.png. Un SystemUIANR del emulador inicial impidió correctamente capturas; se recuperó con coldboot sin instantánea y3GB, conservando datos. No se atribuye ese ANR a URKUFlash.
- Logs locales: artifacts/test-v13-final.log (check con39tests antes de añadir testAuthEdge), artifacts/test-v13-node-final.log (40tests), artifacts/build/release.log. No hay usuarios de prueba remotos creados ni teléfono físico actualizado.

## Tras autorización de integración

No ejecutar migraciones ni runner alojado durante la pruebaV1.0 sin autorización. Después: únicamente003 tras001/002, cuentasTEST revisadas y restaurante APPROVED, dos couriers confirmados. Publicar→postularambos→elegiruno→recoger→recorrido→entregar/historial; otra solicitud para cancelar antes de recogida. Comprobar privacidad y sesión tras reinicio. No borrar registros.

GPS: permitir/denegar/aproximada/GPSapagado; coordenadas manuales y GPS; orden con solicitudsincoords; navegaciónpickup/destinoasignado; consentimientos independientes, background, logout, revocación y cancelación desde segundo teléfono. Avisos: badge/lectura/fecha/tapcanónico; reinicio y persistencia; cuentas separadas para inbox/tokens; eventos sin duplicar. FCM requiere configuración externa y compilación con sus identificadores públicos.

Evidencia solo versión/hash, IDsTEST, timestamps y resultados. Nunca credenciales, coordenadas privadas, direcciones ajenas ni enlaces de correo en capturas públicas.
