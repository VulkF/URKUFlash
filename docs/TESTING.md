# Evidencia de pruebas

Para el resultado de la actualización del2026-12-01, consultar [V1.3-beta](V1_3_TESTING.md). Lo siguiente conserva el registro históricoV1.0; sus pendientes no se convierten automáticamente en aprobados por los tests locales nuevos.

Fecha de sesión: 2026-11-24, zona del usuario America/Bogota. No hay resultados de usuarios reales inventados.

| Comprobación ejecutada | Resultado |
| --- | --- |
| npm run typecheck | Aprobada, exit0 tras correcciones |
| npm run lint | Aprobada, sin warnings |
| npm test | 14/14: dominio (incluye mínimos de registro), PKCE/S256 contra vectorRFC7636 y nueve pruebas de red/timeout/cancelación/HTTP500. Fronteras nativas en Node; no prueba correo Android |
| npm run test:backend | 72 assertions SQL/RLS aprobadas en PostgreSQL embebido, migraciones001→002 |
| Reaplicar initial accidentalmente | Rechazado atómicamente; esquema preservado |
| Rollback de fixtures locales | Confirmado, ninguna cuenta de prueba persistida |
| HTTP remoto auth/settings | 200, email habilitado y autoconfirm=false |
| SELECT remoto anónimo delivery_requests | 401/42501 esperado: acceso denegado |
| Migración remota001 y redirects | Usuario informó ejecución sin errores en SQL Editor; no se validó el esquema con una sesión administrativa de pruebas |
| Migración remota002 | Usuario informó Success. No rows returned; conserva datos y revoca direcciones para ambos tras estados terminales |
| Configuración SMTP Gmail | Rechazo535 identificado; posteriormente el usuario informa registro sin errores. Recepción y enlace de confirmación no se han observado por separado |
| Release ARM64 +Crypto | Build5m37s aprobado; bundle, firma propia, versión, no-debuggable y permisos verificados |
| Arranque teléfono Android16 | Usuario confirmó bienvenida funcionando tras instalación manual; correo/flujo aún en prueba |
| Release multiABI | Build7m32s aprobado y verificado; arm64-v8a/armeabi-v7a/x86_64 |
| ARM64 en emulador x86_64 | Falló antes de JS porSoLoader/ABI; corregido usando el APK multiABI nativo x86_64 |
| Arranque emulador con multiABI | COLD start y bienvenida renderizada sin Metro/ExpoGo; captura artifacts/device/emulator-welcome.png |
| Registro real y correo | Tras identificar Gmail535, el usuario informa creación del negocio sin errores y pantalla Aprobación pendiente. Recepción y apertura del enlace no se han confirmado por separado |
| Timeout de registro | Corregido de20s a60s para Auth, sin reintentos; REST conserva20s. Nueve pruebas aprobadas; APK compilado/verificado y copiado a Descargas; instalación manual física pendiente |
| APK actualizado de red | Build1m23s aprobado; emulador actualizado y bienvenida observada tras COLD start, sinMetro |
| Auditoría estática independiente SQL | Sin fallos críticos detectados; no sustituye ejecución concurrente |

## Aceptación del MVP

“Local SQL” significa regla verificada en PostgreSQL embebido con identidades de test aisladas. No significa registro o entrega real completados.

| # | Caso | Evidencia y pendiente |
| --- | --- | --- |
| 1 | Registro real restaurante | Usuario informa creación sin errores y Aprobación pendiente tras corregir configuración SMTP |
| 2 | Confirmación correo | Config remota activa; envío, recepción y apertura del enlace aún no demostrados tras el rechazo SMTP |
| 3 | PENDING no publica | Local SQL aprobado; usuario confirma pantalla Aprobación pendiente, bloqueo de publicación remoto aún sin probar |
| 4 | Aprobación admin | Permisos probados SQL; Dashboard real pendiente |
| 5 | Publicación aprobado | Local SQL aprobado; remoto pendiente |
| 6 | Otro usuario ve solicitud | RLS local aprobada; dos usuarios remotos pendiente |
| 7 | Dos repartidores se postulan | Local SQL aprobado; remoto pendiente |
| 8 | Un único seleccionado | Local SQL aprobado; simultaneidad real pendiente |
| 9 | Resto PENDING → REJECTED | Local SQL aprobado |
| 10 | Recogida | Local SQL aprobado |
| 11 | Inicio recorrido | Local SQL aprobado |
| 12 | Entrega | Local SQL aprobado |
| 13 | Historial ambos | RLS e historial SQL aprobados; UI remota pendiente |
| 14 | Cancelar antes de recoger | OPEN y ASSIGNED local SQL aprobados |
| 15 | Cancelada fuera oportunidades | RLS/regla SQL aprobada, filtro UI implementado |
| 16 | No cancelar después entrega | Local SQL aprobado |
| 17 | Privacidad | RLS local antes/activo/terminal aprobada |
| 18 | No duplicar postulación | Unique y RPC local SQL aprobados |
| 19 | Doble asignación simultánea | Índices/locks auditados, secuencial SQL aprobado; race real pendiente |
| 20 | Persistencia sesión | SecureStore implementado; reinicio Android pendiente |
| 21 | APK sin Metro | Build y bienvenida física/emulador aprobadas; flujo autenticado pendiente |
| 22 | Dos dispositivos centralizados | Arquitectura implementada; ejecución pendiente |

## Procedimiento con personas reales

1. Instalar el mismo APK en al menos dos teléfonos; disponer de un restaurante y dos correos de repartidores.
2. Registrar, confirmar cada correo e iniciar sesión. Restaurante PENDING debe ver el bloqueo al publicar.
3. Administrador cambia únicamente approval_status a APPROVED desde Dashboard; refrescar.
4. Publicar solicitud con tarifa USD positiva y dirección privada distinguible. Los dos couriers activan disponibilidad, ven sector sin dirección privada y se postulan.
5. Elegir uno desde restaurante. Solo este recibe dirección/contacto; el otro observa rechazo.
6. Seleccionado confirma recogida, recorrido y entrega. Ambos participantes ven historial; courier ya no recibe dirección privada ni teléfono ajeno.
7. Crear otra solicitud y cancelar OPEN y luego otra ASSIGNED antes de recogida. Confirmar desaparición de oportunidades y estados de postulaciones.
8. Cerrar y abrir app para persistencia; reiniciar teléfono y lanzar sin Metro. Probar recuperación/reenvío y enlace vencido.
9. Ejecutar escenarios reales de [concurrencia](../supabase/tests/concurrency.md) en solicitudes aisladas y conservar respuesta de ambas operaciones sin tokens.
10. Registrar evidencia, problemas y cambios en USER_TESTING.md. No publicar direcciones, teléfonos, tokens ni contraseñas en capturas o Git.
