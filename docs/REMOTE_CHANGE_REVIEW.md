# V1.3 — cambios remotos propuestos para revisión

**Estado: 003 y004 aplicadas y verificadas el 2026-12-01 bajo autorización controlada.** El proyecto/esquema se comprobaron y se creó primero un respaldo privado Auth/public/private+roles con catálogo y hashes validados. La restauración completa no fue ensayada. La integración terminó `APPLIED_003_004_VERIFIED`: cada archivo conservó su transacción, exit0 y comprobación intermedia; 65 controles de catálogo/seguridad aprobados. Auth y las siete tablas V1 conservaron conteos y huellas completas. No se modificaron Auth/SMTP/confirmación de correo ni otras migraciones. No repetir los archivos ni restaurar automáticamente.

Las pruebas manuales V1.0 fueron satisfactorias según reporte del usuario. La autorización de esquema no acredita por sí misma aceptación real de GPS, avisos, equipamiento o push.

## Orden y alcance

| Archivo nuevo | Efectos propuestos |
|---|---|
| 202612010003_location_notifications.sql | Coordenadas opcionales de establecimiento/recogida/destino; consentimientos y última posición temporal; bandeja/lectura/preferencias; dispositivos por sesión y outbox privado. Triggers de eventos válidos; nuevas RPC, restricciones y RLS de las tablas nuevas. Push empieza desactivado. |
| 202612010004_courier_vehicle_equipment.sql | Identificación opcional del vehículo y equipamiento por tipo; RLS propietario y proyección operativa contextual. Placa solo propia y negocio seleccionado durante esa entrega activa. Añade capability equipment; conserva ubicaciones/avisos y sus indicadores. |

Archivos entregados en `supabase/migrations`, en orden 001→002→003→004. **001/002 ya informadas como aplicadas no se repiten**. Si 003 ya existiera por una acción externa del propietario, comprobar su estado antes de ejecutar: no forzar rerun ni reiniciar esquema. No modificar archivos de migración anteriores para solucionar un error; preparar otra incremental si hiciera falta.

Las migraciones nuevas son transaccionales y versionadas: un fallo revierte la operación, se conserva el error y se corrige su causa. Una aplicación duplicada se rechaza atómicamente. No hay DROP/TRUNCATE de tablas existentes, borrado de usuarios/solicitudes/historial ni nuevas obligaciones en el registro legacy. Las RPCV1 conservan sus firmas y las políticas RLS existentes se mantienen. La004 agrega invalidación de datos nuevos incompatibles cuando cambia el transporte, sin eliminar perfiles existentes.

## Protección de datos y compatibilidad

- Destino exacto sigue en la tabla privada con revocación terminal de002. Ubicacióncourier requiere consentimiento, identidad y entrega activa, conTTL120s y sin trayectoria histórica.
- Marca/modelo/color/equipamiento/capacidad/disponibilidad son datos declarados, sin verificación administrativa. Repartidores anteriores completan su sección desde Perfil; no crean otra cuenta.
- Placa no se agrega al RPCgeneral de perfilesV1, Authmetadata, JWT, notificaciones ni consultas públicas. Se autoriza por request_id exacto; otra entrega activa con el mismo courier no autoriza ver la placa desde un pedidoOPEN o terminal.
- WALK no utiliza vehículo; bicicleta sin placa; CAR_TRUNK solo automóvil y NONE exclusivo/sin capacidad. El equipamiento sigue siendo opcional.
- El APK anterior funciona después de actualizar el esquema. El APKnuevo detecta si falta003/004 y conserva operaciones legacy; las nuevas se muestran pendientes hasta habilitar su esquema.
- Expo/FCM y la EdgeFunction no se despliegan por ejecutar estas migraciones. Requieren configuración externa y activación administrativa posterior, fuera de esta autorización de esquema.

## Procedimiento propuesto tras autorización

1. Revisar código/migraciones/pruebas y preservar una copia o respaldo del estado alojado según las herramientas disponibles del propietario, sin contratar servicios.
2. Si se quiere corroborar el esquema, ejecutar manualmente `scripts/review-v13-schema.sql`: READONLY, solo nombres/RLS/conteos sin datos personales. El agente no lo ha ejecutado en producción.
3. Solo con el respaldo recuperable comprobado y el esquema esperado, aplicar exclusivamente las migraciones pendientes 003 y 004 en orden, registrando el resultado de cada transacción. Si falla 003, detenerse sin ejecutar 004. Mantener Confirm email, redirects, aprobación comercial y políticas existentes.
4. Repetir conteos/metadatos para comprobar conservación. Instalar el APKbeta nuevo cuando proceda, con mismo package/certificado y versionCode superior.
5. Probar con cuentas autorizadas los cuatro transportes, vehículo/equipo, privacidadplaca antes/activo/terminal, cambio de transporte, entrega completa, GPS y avisos. Pruebas SQL locales no equivalen a ese flujo alojado.

No hay rollback destructivo automático. Ante un problema de integración, detener escrituras de prueba, conservar el error y preparar corrección incremental; los APK/código V1 y beta anterior están respaldados. La reversión de datos no se inventa ni se ejecuta borrando registros.

## Evidencia para revisar

El ensayo local aplica 003 y 004 sobre datos creados con V1. Las 45 comprobaciones de actualización conservan Auth y todos los campos de 14 tablas; también verifican ubicaciones, consentimientos, avisos y configuración push creados antes de 004. El flujo de entrega continúa mediante las RPC V1 sin completar la nueva sección.

Las 280 comprobaciones SQL incluyen 61 del módulo y 44 de auditoría independiente de privacidad. Comprueban cuatro transportes, equipos, capacidades, invalidación al cambiar transporte y placa restringida a esa asignación activa. Son fixtures locales; no constituyen aceptación en Supabase alojado ni en dos teléfonos. El APK sigue identificado como beta hasta completar integración y pruebas externas.

Relectura completa de ambas migraciones tras la autorización: conservan BEGIN/COMMIT, las firmas V1 y sus políticas. 004 reemplaza únicamente la capability introducida por003 para añadir equipment. 003 añade preferencias a perfiles existentes y sus funciones eliminan únicamente posiciones efímeras nuevas cuando se revoca el consentimiento o termina una entrega; no ejecuta un borrado de usuarios, solicitudes ni historiales al desplegar. Hay que verificar los campos de Auth que consumen las RPC y evitar escrituras concurrentes durante la comparación de integridad.

Hashes SHA256 del contenido autorizado, sin modificar los archivos:

- 003: `0A594336ACA0F291C41791996FD825040E0093B3B4E14A14F8467541C44C481B`.
- 004: `95534FD452E375FED0A831235439254F8944CFE94E3A7D884511D1944CEC646D`.

El 2026-12-01 el endpoint público esperado respondió con proveedor Email habilitado y `emailAutoConfirmed=false`. No verifica acceso administrativo, tablas, migraciones ni recuperabilidad. El control de escritorio terminó por no poder verificar la URL del navegador con suficiente confianza; no se hicieron más entradas en la interfaz ni se ejecutó SQL remoto.

Posteriormente se utilizó la alternativa nativa psql, sin automatizar el navegador: el propietario introdujo su contraseña personalmente en una consola local, sin persistirla ni enviarla al chat. Tras autorizar aparte cambiar únicamente Database password, confirmó su guardado y la prueba READ ONLY autenticó correctamente en PostgreSQL17.12. El respaldo privado y el informe de aplicación permanecen en `.local`, fuera de Git. Las contraseñas de Auth de los usuarios no se cambiaron.

Referencia de evidencia: respaldo `.local/backups/supabase/20261201T082159Z-65fb01ee/`, manifiesto SHA256 `B7B3A1C2AD55DAE6F8646813E0B08A92FDC46C9A83790742F7111283D938D032`; informe `.local/integrations/v13/20261201T082733Z-7e5f09f9/report.json`. Conteos preservados:5usuarios/perfiles,3restaurantes,2couriers,1solicitud,1postulación,1detalle privado y5eventos de historial. PushOFF. El registro se basa en archivos/hash y objetos reales; no se insertaron entradas nuevas en un ledger CLI. No ejecutar `db push` sin conciliar previamente el estado con estos objetos ya aplicados.
