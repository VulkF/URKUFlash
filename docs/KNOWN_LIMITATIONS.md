# Limitaciones conocidas — V1.3-beta

- El usuario informa pruebas satisfactorias del flujo V1.0. La ampliación V1.3 continúa sin despliegue remoto autorizado: no se cambian migraciones, RLS ni ajustes Auth alojados. APKV1.0 preservado; beta.1/code13 se respalda antes de preparar beta.2/code14 con la misma firma.
- Ubicación y bandeja nuevas requieren migración003, todavía local. El cliente mantiene el flujoV1 frente al esquema anterior; no equivale a integración alojada validada.
- Vehículo y equipamiento requieren004 y capability `equipment` independiente. En V1/003, la sección permanece pendiente de habilitación y no bloquea el perfil habitual ni entregas. Se edita solo dentro de Perfil autenticado; no se solicitan estos datos en registro ni se guardan en Auth/JWT.
- Marca/modelo/color, capacidades y disponibilidad son declaraciones del courier sin inspección de vehículo ni verificación administrativa. El límite de10000litros y dos decimales es técnico; no garantiza capacidad física, compatibilidad con un pedido o conservación térmica.
- La placa y las notas libres no aparecen en candidaturas ni consultas terminales del restaurante. Solo las obtiene el propio courier o el propietario de esa solicitud con ese seleccionado activo; otra entrega activa de la misma pareja no amplía ese permiso. No se añaden al RPC operativo general, avisos o logs.
- Cambiar transporte desde V1 archiva mediante flags el vehículo anterior y el maletero incompatible. Volver al transporte anterior no los reactiva: requieren nueva declaración explícita. Las filas inactivas se conservan bajo acceso propio; no constituyen un historial certificado del vehículo usado en cada entrega.
- Pruebas locales de004 y upgrade no acreditan aplicación remota, datos de vehículos reales ni edición/selección observadas en dos dispositivos. Esas comprobaciones siguen pendientes de autorización e integración; el reporte satisfactorio de V1 se conserva por separado. Ver COURIER_VEHICLE_EQUIPMENT_DATA_MODEL.md y REMOTE_CHANGE_REVIEW.md.
- GPS solo foreground, opcional y sin background. Sin conexión no hay revocación instantánea de una posición aceptada; caduca a120s. Estados terminales revocan acceso en servidor. No historial de posiciones.
- Sin mapa integrado ni teselas: navegación externa por coordenadas y Haversine aproximado en línea recta, sin ETA ni rutas inventadas.
- Push remoto pendiente: usuario sin cuentas/proyectosExpo/EAS/FCM. Preparar Edge Function y tokens no demuestra entrega. Bandeja y avisos locales no equivalen a push con app cerrada; límites de lease/reintentos en NOTIFICATIONS.md.
- Usuario reporta no500actuales; el535histórico no diagnostica el estado actual. Confirmación manual no acredita recepción/apertura del correo. Pruebas V1.3 separadas en V1_3_TESTING.md.
- cross-spawn crítico detectado2026-12-01 y corregido únicamente a7.1.2. Auditoría online tras corrección mantiene3moderate previos de toolingExpo; resultados offline sin datos no sustituyen esa consulta.
- ExpoDoctor final19/20: configuración y dependencias nuevas válidas; queda una recomendación de actualizarExpo58.0.26→58.1.0 y parchesCrypto/Router/Splash. Se conserva el SDK existente y sus versiones probadas, conforme al alcance de no actualizar indiscriminadamente; no se ocultó el aviso mediante exclusiones. TypeScript/lint y compilación release pasan.

## Límites conservados y registro histórico V1.0

- Aceptación con correos reales, recuperación en teléfono, persistencia y dos dispositivos todavía pendiente. Ver TESTING.md para evidencia exacta.
- Correo Supabase predeterminado restringe destinatarios y tasas; SMTP externo puede ser indispensable. No se desactiva Confirm email.
- Actualización mediante polling15s, no notificaciones push ni Realtime remoto. La app debe estar abierta para observar cambios.
- Sin pagos, comisiones activas, GPS, mapas, chat, consumidores, catálogo, asignación automática, iOS ni Play Store.
- Selección manual del negocio. Un courier solo tiene una entrega activa. Una postulación retirada no puede volver a crearse para la misma solicitud en este MVP.
- Primera versión carga como máximo 500 solicitudes visibles; no hay paginación de historiales extensos ni agregados para volúmenes mayores. Estadísticas se calculan sobre esa ventana.
- Administración y resolución de rechazos solo por Supabase Dashboard; no soporte administrativo dentro de la app.
- No borrado de historial. FKs restringen eliminación de cuentas con registros; antes de un lanzamiento público hace falta definir retención y canal de solicitudes de privacidad.
- Aprobación administrativa inicial es manual. Cambiar nombre comercial, dirección o RUC devuelve a PENDING.
- Enlaces PKCE de recuperación deben abrirse en el dispositivo que los solicitó. La confirmación puede completarse externamente y luego iniciar sesión por contraseña.
- Pruebas PostgreSQL locales usan stubs de auth.users/auth.uid; verifican SQL real, pero no reemplazan Supabase Auth alojado ni pruebas multiconexión.
- npm audit reportó 3 moderate por una dependencia de tooling Expo (@expo/fingerprint → minimatch, GHSA-g3hv-75wg-m249). La corrección automática exige un downgrade incompatible a SDK52; queda pendiente parche upstream o actualización probada. Ningún high/critical reportado en esta revisión.
