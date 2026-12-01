# V1.3 — cambios remotos propuestos para revisión

**Estado: preparados localmente, no aplicados.** Las pruebas manuales V1.0 fueron satisfactorias según reporte del usuario. Ese reporte no autoriza migraciones ni sustituye la aceptación de GPS/push/vehículo de V1.3. Se solicita aprobación del conjunto concreto una vez finalizadas sus pruebas y APK; no se cambian Auth, SMTP, contraseñas ni usuarios.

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
3. Aplicar exclusivamente las migraciones pendientes003y004 en orden, registrando el resultado. Mantener Confirmemail, redirects, aprobación comercial y políticas existentes.
4. Repetir conteos/metadatos para comprobar conservación. Instalar el APKbeta nuevo cuando proceda, con mismo package/certificado y versionCode superior.
5. Probar con cuentas autorizadas los cuatro transportes, vehículo/equipo, privacidadplaca antes/activo/terminal, cambio de transporte, entrega completa, GPS y avisos. Pruebas SQL locales no equivalen a ese flujo alojado.

No hay rollback destructivo automático. Ante un problema de integración, detener escrituras de prueba, conservar el error y preparar corrección incremental; los APK/código V1 y beta anterior están respaldados. La reversión de datos no se inventa ni se ejecuta borrando registros.

## Evidencia para revisar

El ensayo local aplica 003 y 004 sobre datos creados con V1. Las 45 comprobaciones de actualización conservan Auth y todos los campos de 14 tablas; también verifican ubicaciones, consentimientos, avisos y configuración push creados antes de 004. El flujo de entrega continúa mediante las RPC V1 sin completar la nueva sección.

Las 280 comprobaciones SQL incluyen 61 del módulo y 44 de auditoría independiente de privacidad. Comprueban cuatro transportes, equipos, capacidades, invalidación al cambiar transporte y placa restringida a esa asignación activa. Son fixtures locales; no constituyen aceptación en Supabase alojado ni en dos teléfonos. El APK sigue identificado como beta hasta completar integración y pruebas externas.
