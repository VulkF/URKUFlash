# Limitaciones conocidas — V1.3-beta

- El usuario informa pruebas satisfactorias del flujo V1.0. Las migraciones 003/004 ya se integraron tras respaldo verificado: `APPLIED_003_004_VERIFIED`, con 65 controles de metadatos (19 + 23 + 23) y huellas completas de `auth.users` y de las siete tablas V1 iguales al respaldo. Se conservaron las políticas RLS existentes y los ajustes Auth/SMTP; las nuevas tablas tienen RLS habilitada. Esto no acredita aceptación funcional de todas las funciones V1.3.
- APKV1.0 y beta.1 preservados. Beta.2/code14 se actualizó físicamente mediante `adb install -r`, con UID y primera instalación conservados; el usuario confirmó continuidad de cuenta y sesión. No se ha demostrado mediante esa actualización un nuevo login ni recuperación de contraseña/correo.
- Ubicación, bandeja y equipo ya tienen esquema alojado. La compatibilidad ante un backend anterior conserva el flujo V1 y deshabilita solo las funciones cuya capability falte; esa alternativa no describe el estado del proyecto actual.
- Vehículo y equipamiento usan capability `equipment` independiente. En otro backend V1/003, la sección permanece pendiente de habilitación y no bloquea el perfil habitual ni entregas. Se edita solo dentro de Perfil autenticado; no se solicitan estos datos en registro ni se guardan en Auth/JWT.
- Marca/modelo/color, capacidades y disponibilidad son declaraciones del courier sin inspección de vehículo ni verificación administrativa. El límite de10000litros y dos decimales es técnico; no garantiza capacidad física, compatibilidad con un pedido o conservación térmica.
- La placa y las notas libres no aparecen en candidaturas ni consultas terminales del restaurante. Solo las obtiene el propio courier o el propietario de esa solicitud con ese seleccionado activo; otra entrega activa de la misma pareja no amplía ese permiso. No se añaden al RPC operativo general, avisos o logs.
- Cambiar transporte desde V1 archiva mediante flags el vehículo anterior y el maletero incompatible. Volver al transporte anterior no los reactiva: requieren nueva declaración explícita. Las filas inactivas se conservan bajo acceso propio; no constituyen un historial certificado del vehículo usado en cada entrega.
- El usuario confirmó equipo guardado/persistente en el emulador y visible al restaurante del teléfono, con placa oculta antes de elegir y visible durante asignación. Es aceptación funcional reportada, no inspección de un vehículo ni prueba con dos teléfonos físicos.41lecturas SQL de permisos/RPC aprobaron;14casos quedaron sin contexto y se documentan como omitidos. Ver V1_3_TESTING.md.
- GPS solo foreground, opcional y sin background. Sin conexión no hay revocación instantánea de una posición aceptada; caduca a120s. Estados terminales revocan acceso en servidor. No historial de posiciones.
- Sin mapa integrado ni teselas: navegación externa por coordenadas y Haversine aproximado en línea recta, sin ETA ni rutas inventadas.
- El usuario confirmó GPS del establecimiento obtenido y guardado desde Android real. El seguimiento del courier no se validó físicamente: esa cuenta se utilizó en el emulador con compartición desactivada. Siguen pendientes movimiento real, denegación/revocación, navegación y parada de seguimiento entre dispositivos físicos.
- Push remoto continúa desactivado y pendiente de configuración externa Expo/EAS/FCM. Preparar Edge Function y tokens no demuestra entrega. Bandeja y avisos locales no equivalen a push con app cerrada; límites de lease/reintentos en NOTIFICATIONS.md.
- Usuario reporta no500actuales; el535histórico no diagnostica el estado actual. Confirmación manual no acredita recepción/apertura del correo. Pruebas V1.3 separadas en V1_3_TESTING.md.
- cross-spawn crítico detectado2026-12-01 y corregido únicamente a7.1.2. Auditoría online tras corrección mantiene3moderate previos de toolingExpo; resultados offline sin datos no sustituyen esa consulta.
- ExpoDoctor final19/20: configuración y dependencias nuevas válidas; queda una recomendación de actualizarExpo58.0.26→58.1.0 y parchesCrypto/Router/Splash. Se conserva el SDK existente y sus versiones probadas, conforme al alcance de no actualizar indiscriminadamente; no se ocultó el aviso mediante exclusiones. TypeScript/lint y compilación release pasan.

## Límites conservados y evidencia pendiente

- La sesión existente se conservó tras actualizar el teléfono; recepción/apertura de correo, recuperación, nuevo login y aceptación V1.3 con dos dispositivos son comprobaciones separadas. Ver TESTING.md y V1_3_TESTING.md para evidencia exacta.
- Correo Supabase predeterminado restringe destinatarios y tasas; SMTP externo puede ser indispensable. No se desactiva Confirm email.
- Las solicitudes usan polling15s; la bandeja V1.3 incorpora Realtime con polling de respaldo, cuya presentación funcional remota aún debe comprobarse. Push sigue apagado y no se promete recepción con la app cerrada.
- Sin pagos, comisiones activas, mapa integrado, chat, consumidores, catálogo, asignación automática, iOS ni Play Store. V1.3 añade GPS opcional foreground y navegación externa; no tracking de segundo plano.
- Selección manual del negocio. Un courier solo tiene una entrega activa. Una postulación retirada no puede volver a crearse para la misma solicitud en este MVP.
- Primera versión carga como máximo 500 solicitudes visibles; no hay paginación de historiales extensos ni agregados para volúmenes mayores. Estadísticas se calculan sobre esa ventana.
- Administración y resolución de rechazos solo por Supabase Dashboard; no soporte administrativo dentro de la app.
- No borrado de historial. FKs restringen eliminación de cuentas con registros; antes de un lanzamiento público hace falta definir retención y canal de solicitudes de privacidad.
- Aprobación administrativa inicial es manual. Cambiar nombre comercial, dirección o RUC devuelve a PENDING.
- Enlaces PKCE de recuperación deben abrirse en el dispositivo que los solicitó. La confirmación puede completarse externamente y luego iniciar sesión por contraseña.
- Pruebas PostgreSQL locales usan stubs de auth.users/auth.uid; verifican SQL real, pero no reemplazan Supabase Auth alojado ni pruebas multiconexión.
- npm audit reportó 3 moderate por una dependencia de tooling Expo (@expo/fingerprint → minimatch, GHSA-g3hv-75wg-m249). La corrección automática exige un downgrade incompatible a SDK52; queda pendiente parche upstream o actualización probada. Ningún high/critical reportado en esta revisión.

## Antecedentes de V1.0

V1.0 operaba con polling, sin GPS, bandeja V1.3 ni Realtime de notificaciones. Es una descripción histórica del APK preservado. La integración posterior003/004 y la continuidad de sesión en code14 se registran arriba; no convierten las pruebas locales en aceptación funcional de los módulos nuevos.
