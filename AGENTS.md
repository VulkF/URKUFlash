# URKUFlash — instrucciones permanentes

La especificación autorizada completa está en docs/PROJECT_BRIEF.md. Consultar PROGRESS.md para continuar sin repetir trabajo.

Actualización autorizada V1.3 (2026-12-01): docs/V1_3_REQUIREMENTS.md. Trabajar solo en feature/v1.3-location-notifications. GPS foreground y notificaciones/FCM están ahora autorizados; Firebase solo transporte push. No modificar Supabase remoto ni Auth/RLS de producción hasta autorización posterior del usuario. Preservar dist/URKUFlash-v1.0.apk y usar nuevo dist/URKUFlash-v1.3.apk; si depende de configuración externa pendiente, versionar V1.3-beta. Las migraciones existentes son inmutables.

Ampliación del courier: docs/COURIER_EQUIPMENT_REQUIREMENTS.md. Vehículo/equipo declarados opcionales en perfil autenticado; placa solo self y propietario de esa asignación activa mediante proyección contextual, nunca RPC pública/general ni metadata de registro. Usuario reporta pruebas V1.0 satisfactorias; cambios remotos todavía requieren revisión y autorización expresa. Migración 004 nueva, 001/002/003 inmutables. Entregable local actual: V1.3-beta.2/code14; consultar docs/REMOTE_CHANGE_REVIEW.md antes de integrar 003/004. Pruebas físicas del módulo pendientes.

- Android real, Expo SDK 58, React Native, TypeScript y Supabase. Advanced Programming, Yachay Tech; mercado inicial Urcuquí y Yachay.
- Entrada real expo-router/entry, rutas en src/app; no App.tsx de plantilla. `npm.cmd run check` verifica tipos, lint, dominio y SQL local. El backend alojado está configurado; nunca reaplicar initial sobre un esquema existente: crear migraciones incrementales.
- Scripts Android: scripts/build-android.ps1 y verify-apk.ps1. Firma interna en .local/signing.json + .jks (ignorados); conservar backup privado. Gradle9.4.1/AGP9.2.1/JDK17; descargas de SDK/NDK pueden requerir escalación del root. Evitar dejar aprobaciones pendientes en subagentes.
- UI española; código en inglés. USD en centavos enteros. Urban Tomato: #BC332B, #E65B40, #E9AC45, #FFF8F1, #242321, #258760; iconos profesionales sin emojis.
- Un APK, roles inmutables RESTAURANT/COURIER. Sin administrador cliente. Restaurantes nuevos PENDING; confirmación de correo y aprobación independientes.
- Prioridad: publicar → postular → selección manual del restaurante → ASSIGNED → PICKED_UP → IN_TRANSIT → DELIVERED. Solo propietario cancela OPEN/ASSIGNED. Máximo una entrega activa por repartidor.
- Auth real con confirmación habilitada, sesión persistente, recuperación y esquema urkuflash://. Nunca sustituir funciones con simulaciones.
- RLS en todas las tablas; escrituras RPC transaccionales con bloqueos, índices, search_path seguro y permisos mínimos. Datos privados separados. Roles, aprobación e historial protegidos.
- Nunca service_role ni secretos en cliente o Git. Variables públicas EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (anon pública compatible).
- V1.3 autoriza GPS foreground, navegación externa y Firebase únicamente para transporte push; Supabase sigue como backend. Sin servidor Node extra, pagos, chat, IA, consumidores ni asignación automática. Sin mapas/teselas de pago ni background obligatorio.
- Arquitectura modular: Expo Router, pantallas, componentes, auth, repositorios, modelos, reglas, tema, migraciones, pruebas. Consultar docs oficiales de versión antes de usar APIs Expo. npx.cmd expo install para compatibilidad.
- Windows: npm.cmd/npx.cmd, JDK 17 compatible. Compilar temprano. Preservar archivos. No gastos ni operaciones destructivas sin autorización.
- Actualizar PROGRESS.md por fase con archivos, decisiones, comprobaciones reales y pendientes. Commits locales cuando corresponda. Ejecutar typecheck, lint y pruebas relevantes.
- APK nuevo dist/URKUFlash-v1.3.apk, beta si hay integración/configuración externa pendiente, con bundle JS autónomo. Preservar dist/URKUFlash-v1.0.apk. Nunca declarar APK o pruebas sin verificarlos; no declarar terminada la app sin flujo real.
- Pedir solo intervención indispensable: Supabase, valores públicos, acceso externo, sistema, dispositivo o gastos. Avanzar otras tareas mientras se espera.
- Documentar arquitectura, ER, estados, pipeline, negocio, configuración, pruebas y límites con Mermaid. Plantilla para cinco usuarios reales sin resultados inventados.
