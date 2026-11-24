# URKUFlash

Conectamos negocios. Movemos entregas.

MVP Android de conexión entre establecimientos de Urcuquí/Yachay y repartidores independientes. El restaurante publica un pedido ya existente y elige manualmente un postulante. Un solo APK sirve a ambos roles. No procesa pagos ni vende alimentos.

## Ejecutar

Requisitos comprobados: Node 24, npm 11, JDK 17, Android SDK. Expo SDK 58 / React Native 0.88.1.

```powershell
npm.cmd ci
Copy-Item .env.example .env
# Completar únicamente URL y clave pública Supabase en .env
npm.cmd run start
```

Para Android real y enlaces de correo utiliza una compilación propia, no Expo Go. Sigue [configuración Supabase](docs/SUPABASE_SETUP.md) y [compilación Android](docs/ANDROID_BUILD.md). Las claves públicas publishable y anon compatibles se colocan en EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Nunca uses service_role.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run test:backend
npm.cmd run build:android
```

El APK autónomo está en dist/URKUFlash-v1.0.apk, con firma interna y tres arquitecturas. La bienvenida pasó en teléfono y emulador. El registro/correo real sigue en diagnóstico; revisa [PROGRESS.md](PROGRESS.md) para la evidencia y aceptación pendiente.

## Seguridad y funcionamiento

- Supabase Auth con confirmación de correo habilitada. Restaurantes nuevos PENDING; un administrador debe aprobarlos en Dashboard.
- RLS en todas las tablas, escrituras por RPC, roles inmutables y selección transaccional con índices de exclusividad.
- Direcciones privadas separadas; solo el propietario y el seleccionado durante la entrega pueden leerlas.
- Secuencia OPEN → ASSIGNED → PICKED_UP → IN_TRANSIT → DELIVERED; cancelación del restaurante únicamente antes de recogida.
- Tarifas enteras en centavos, informativas; cobros fuera de la app. Ingresos del repartidor son estimaciones.
- Actualización automática en primer plano cada 15 segundos y actualización manual.

## Proyecto académico

Consulta [arquitectura](docs/ARCHITECTURE.md), [modelo de datos](docs/DATA_MODEL.md), [stack](docs/TECH_STACK.md), [pipeline](docs/DATA_PIPELINE.md), [negocio](docs/BUSINESS_MODEL_CANVAS.md), [pruebas](docs/TESTING.md), [validación con usuarios](docs/USER_TESTING.md) y [limitaciones](docs/KNOWN_LIMITATIONS.md). [La especificación original](docs/PROJECT_BRIEF.md) y [AGENTS.md](AGENTS.md) conservan el alcance para futuras sesiones.
