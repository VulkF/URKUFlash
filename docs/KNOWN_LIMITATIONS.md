# Limitaciones conocidas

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
