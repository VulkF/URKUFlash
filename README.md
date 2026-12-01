# URKUFlash — V1.3-beta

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

Para reabrir el simulador de la presentación, haz doble clic en **[Abrir-URKUFlash.cmd](Abrir-URKUFlash.cmd)**. Reutiliza el Android virtual existente, conserva sus cuentas/datos y abre la app instalada; no necesita Metro ni recompilar el APK. El inicio puede tardar unos segundos.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run test:backend
npm.cmd run build:android
```

V1.0 permanece en dist/URKUFlash-v1.0.apk y en artifacts/backups/v1.0-20261201/, con etiqueta Git backup/v1.0-20261201. El desarrollo nuevo ocurre exclusivamente en feature/v1.3-location-notifications. APK actualizado generado y verificado: dist/URKUFlash-v1.3.apk, versión **1.3.0-beta.2 / code14**, tres arquitecturas, misma firma y bienvenida ejecutada en emulador sin Metro. La beta.1 anterior también está respaldada con etiqueta backup/v1.3-beta.1-20261201. Consulta [PROGRESS.md](PROGRESS.md) y [pruebas V1.3](docs/V1_3_TESTING.md) para límites y aceptación real pendiente.

La ampliación incluye GPS opcional foreground, coordenadas manuales, Haversine aproximado, navegación externa, seguimiento consentido y bandeja persistente con avisos Android locales. Añade vehículo y Mi equipamiento opcionales al perfil del courier, con placa protegida por entrega activa. **003/004 ya están aplicadas y verificadas tras el respaldo privado**, con Auth y las siete tablas V1 conservadas. El APK beta.2 se actualizó por ADB en el teléfono manteniendo contenedor y sesión; la aceptación física de las funciones nuevas continúa. Push remoto depende de Expo/EAS/FCM, todavía sin configurar. No se cambiaron SMTP, confirmación de correo ni configuración Auth.

Consulta [requisitosV1.3](docs/V1_3_REQUIREMENTS.md), [ubicación](docs/GEOLOCATION.md), [notificaciones](docs/NOTIFICATIONS.md), [autenticación](docs/AUTH_V1_3.md) y [aceptaciónV1.3](docs/V1_3_TESTING.md). No se presenta una prueba SQL local como flujo alojado o GPS/push físico.

El [módulo de vehículo/equipamiento](docs/COURIER_EQUIPMENT.md) forma parte de V1.3. Consulta el [registro de cambios remotos](docs/REMOTE_CHANGE_REVIEW.md): 003 ubicación/avisos y004 identificación/equipamiento están integradas; no se deben repetir.

Configuración personal pendiente: [Expo y FCM](docs/PUSH_SETUP.md). Instalación y pruebas físicas, condicionadas a verificar las migraciones: [guía ADB](docs/ANDROID_DEVICE_TESTING.md).

Avance validado con restaurante en Android físico y courier en emulador: el usuario confirmó GPS del establecimiento guardado, vehículo/equipo persistentes, avisos por solicitud/postulación/selección, placa oculta antes de asignar y visible durante la entrega, flujo hasta el final y bandeja conservada al reabrir. Adicionalmente aprobaron65controles remotos de esquema y41lecturas de permisos/RPC, con14casos omitidos por contexto ausente y0fallos. El seguimiento del courier en Android real y pushExpo/FCM siguen pendientes; se presenta como **V1.3-beta.2**. Ver [registro de aceptación](docs/V1_3_TESTING.md).

## Seguridad y funcionamiento

- Supabase Auth con confirmación de correo habilitada. Restaurantes nuevos PENDING; un administrador debe aprobarlos en Dashboard.
- RLS en todas las tablas, escrituras por RPC, roles inmutables y selección transaccional con índices de exclusividad.
- Direcciones privadas separadas; solo el propietario y el seleccionado durante la entrega pueden leerlas.
- Secuencia OPEN → ASSIGNED → PICKED_UP → IN_TRANSIT → DELIVERED; cancelación del restaurante únicamente antes de recogida.
- Tarifas enteras en centavos, informativas; cobros fuera de la app. Ingresos del repartidor son estimaciones.
- Actualización automática en primer plano cada 15 segundos y actualización manual.

## Proyecto académico

Consulta [arquitectura](docs/ARCHITECTURE.md), [modelo de datos](docs/DATA_MODEL.md), [stack](docs/TECH_STACK.md), [pipeline](docs/DATA_PIPELINE.md), [negocio](docs/BUSINESS_MODEL_CANVAS.md), [pruebas](docs/TESTING.md), [validación con usuarios](docs/USER_TESTING.md) y [limitaciones](docs/KNOWN_LIMITATIONS.md). [La especificación original](docs/PROJECT_BRIEF.md) y [AGENTS.md](AGENTS.md) conservan el alcance para futuras sesiones.
