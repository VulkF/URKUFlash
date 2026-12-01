# Arquitectura de URKUFlash

URKUFlash es una aplicación Android con un único APK y dos experiencias según el rol autenticado. El restaurante solicita un reparto para un pedido que ya tiene; los repartidores se postulan y el restaurante decide a quién asignarlo.

## Componentes y responsabilidades

```mermaid
flowchart TB
    subgraph Android[APK Android autónomo]
        Router[Expo Router: rutas y protección de sesión]
        Auth[AuthProvider: sesión, perfil y recuperación]
        UI[Pantallas en español y componentes compartidos]
        Rules[Validaciones y reglas de presentación]
        Repo[Repositorios de datos]
        Client[Cliente supabase-js]
        Secure[Expo SecureStore / Android Keystore]
        Router --> UI
        Router --> Auth
        UI --> Rules
        UI --> Repo
        Auth --> Client
        Repo --> Client
        Client --> Secure
    end
    subgraph Supabase[Proyecto Supabase central]
        AuthAPI[Supabase Auth: correo y contraseña]
        REST[PostgREST: consultas con JWT]
        RPC[Funciones PostgreSQL transaccionales]
        DB[(PostgreSQL: tablas, RLS, restricciones e índices)]
        Mail[Proveedor de correo / SMTP]
        AuthAPI --> Mail
        REST --> DB
        RPC --> DB
    end
    Client -->|HTTPS| AuthAPI
    Client -->|HTTPS + clave pública + JWT| REST
    REST --> RPC
    Admin[Administración autorizada en Dashboard] --> DB
```

- **Navegación:** `src/app` define rutas públicas y el grupo protegido `(main)`. Un establecimiento pendiente puede consultar su perfil; el cliente bloquea la publicación y la base de datos vuelve a comprobar la aprobación.
- **Autenticación:** `src/context/AuthContext.tsx` mantiene la sesión y carga el perfil del usuario. El rol proviene de la base de datos. Los enlaces `urkuflash://auth/callback` y `urkuflash://auth/reset-password` regresan a Android desde el correo.
- **Presentación:** `src/screens`, `src/components` y `src/theme` comparten campos, botones, tarjetas, avisos, estados vacíos y la paleta Urban Tomato.
- **Dominio:** `src/domain` centraliza etiquetas de estado, transiciones visibles, validaciones y conversión exacta de tarifas a centavos enteros.
- **Acceso a datos:** `src/repositories` consulta tablas protegidas por RLS y ejecuta RPC para las escrituras. No decide permisos por sí mismo.
- **Vehículo y equipamiento:** `src/equipment` encapsula tipos, validación, repositorio, formulario propio y tarjetas contextuales. Su edición se monta dentro de Perfil únicamente para un courier autenticado y con capability `equipment`; no participa en registro ni en metadatos Auth.
- **Backend:** las migraciones en `supabase/migrations` crean restricciones, permisos y lógica transaccional. Los datos privados del destinatario están en una tabla separada.

El cliente contiene únicamente la URL y la clave pública de Supabase. La autorización depende del JWT del usuario y de RLS; una clave pública no concede administración. Las contraseñas las gestiona Supabase Auth. La sesión Android se conserva cifrada mediante SecureStore.

## Flujo principal

```mermaid
sequenceDiagram
    actor R as Restaurante aprobado
    participant A as APK restaurante
    participant DB as Supabase / PostgreSQL
    participant B as APK repartidor
    actor C as Repartidor disponible
    R->>A: Publicar solicitud y tarifa
    A->>DB: create_delivery_request
    DB->>DB: Validar propietario, correo y aprobación
    DB-->>B: Solicitud pública OPEN
    C->>B: Postularme
    B->>DB: apply_to_delivery
    DB->>DB: Validar disponibilidad y evitar duplicados
    DB-->>A: Postulantes PENDING
    R->>A: Revisar perfiles y confirmar selección
    A->>DB: select_courier
    DB->>DB: Bloquear filas, comprobar asignación única
    DB->>DB: ACCEPTED elegido; REJECTED otros pendientes
    DB-->>B: ASSIGNED y acceso temporal a dirección privada
    C->>B: Confirmar recogida
    B->>DB: advance_delivery PICKED_UP
    C->>B: Iniciar recorrido
    B->>DB: advance_delivery IN_TRANSIT
    C->>B: Confirmar entrega
    B->>DB: advance_delivery DELIVERED
    DB-->>A: Historial final
    DB-->>B: Historial final sin dirección privada activa
```

La asignación siempre requiere la selección del restaurante. La primera postulación no obtiene automáticamente la entrega.

## Máquina de estados

```mermaid
stateDiagram-v2
    [*] --> OPEN: restaurante aprobado publica
    OPEN --> ASSIGNED: propietario selecciona un postulante
    ASSIGNED --> PICKED_UP: repartidor seleccionado confirma recogida
    PICKED_UP --> IN_TRANSIT: repartidor inicia recorrido
    IN_TRANSIT --> DELIVERED: repartidor confirma entrega
    OPEN --> CANCELLED: propietario cancela
    ASSIGNED --> CANCELLED: propietario cancela antes de recogida
    DELIVERED --> [*]
    CANCELLED --> [*]
```

Los botones se muestran según el estado, pero la base de datos verifica cada transición. La asignación se ejecuta dentro de una transacción y el índice parcial impide que un repartidor tenga dos entregas activas.

## Actualización y fallos de red

El MVP usa consultas periódicas cada 15 segundos cuando la pantalla está enfocada y la aplicación está en primer plano. También permite deslizar para actualizar, refresca al volver a la aplicación y consulta nuevamente después de cada escritura. Las respuestas de lecturas anteriores no deben sobrescribir una lectura más reciente.

Las solicitudes mantienen polling15s. V1.3 incorpora Realtime para la bandeja con polling15s de respaldo; el esquema alojado ya está integrado, pero la presentación entre dispositivos sigue requiriendo prueba funcional. El funcionamiento depende de la base central e Internet. No hay cola offline de escrituras de negocio ni datos de demostración que sustituyan al backend.

## Límites de seguridad

El cliente nunca aprueba restaurantes, modifica roles ni escribe el historial directamente. Las direcciones y referencias privadas están disponibles para el propietario mientras la operación no sea terminal y para el seleccionado durante la entrega activa; ninguno conserva acceso tras entregar o cancelar. Los perfiles operativos de terceros se obtienen mediante un RPC que limita los campos y el acceso al teléfono. Los registros finales no tienen acción de eliminación en la aplicación.

Los diagramas describen la implementación; no constituyen evidencia de que se haya ejecutado el flujo en el proyecto remoto. Las comprobaciones reales y las pendientes se registran en `TESTING.md` y `PROGRESS.md`.

## Ampliación V1.3-beta

Las migraciones 003 y 004 ya se aplicaron al proyecto autorizado tras respaldo verificado: `APPLIED_003_004_VERIFIED`, con 65 controles de metadatos aprobados. Las huellas completas de `auth.users` y de las siete tablas V1 coinciden con el respaldo. Se conservaron las políticas RLS existentes y los ajustes Auth/SMTP; las tablas nuevas tienen RLS habilitada. Push continúa desactivado y pendiente de configuración externa.

El APK detecta `get_app_capabilities`; el proyecto integrado publica schema_version4, ubicación, bandeja y equipo. Como compatibilidad con un backendV1 distinto, conserva las operaciones originales y muestra las funciones no disponibles como pendientes de habilitación.

```mermaid
flowchart TB
  Auth[AuthProvider / SecureStore / PKCE] --> Caps[CapabilitiesProvider]
  Caps --> Geo[LocationProvider / expo-location]
  Caps --> Inbox[NotificationProvider / bandeja y badge]
  Geo --> Consent[Permiso Android / consentimiento]
  Consent --> Active[Una suscripción foreground / entrega activa]
  Active --> GeoRPC[RPC / expected user / última posición / TTL]
  GeoRPC --> DB[(Supabase / RLS)]
  Workflow[RPCV1 conservadas / creaciónV1.3 atómica] --> DB
  DB --> Events[Triggers válidos / claves únicas]
  Events --> Notifications[Bandeja persistente por usuario]
  Notifications --> Inbox
  Inbox --> Local[Avisos Android foreground opt-in]
  Events --> Queue[Outbox privado por dispositivo]
  Queue --> Edge[Edge Function / servidor / leases]
  Edge --> Expo[Expo Push Service]
  Expo --> FCM[FCM / configuración externa pendiente]
  Geo --> Nav[Navegación externa / sin SDK de mapas]
```

El seguimiento conserva solo la última posición y se detiene fuera de primer plano. Intervalo mínimo10s con reducción de escrituras sin movimiento, caducidad y revocación terminal en servidor. La distancia de candidatos es una proyección autorizada sin coordenadas; el destino sigue en la tabla privada.

Haversine representa línea recta; las URLs de navegación no requieren SDK, teselas ni facturación. Bandeja, avisos locales y push remoto son niveles distintos. Expo/FCM no sustituyen Supabase y las credenciales de envío pertenecen al servidor. Ver GEOLOCATION.md, NOTIFICATIONS.md, AUTH_V1_3.md y V1_3_TESTING.md para límites y evidencia.

## Vehículo y equipamiento opcionales — beta.2

El módulo `src/equipment` amplía el perfil existente mediante `EquipmentProfileForm`, `EquipmentPicker` y validaciones propias. `repository.ts` llama a `get_my_vehicle_equipment`, `save_my_vehicle_equipment` y `get_delivery_courier_equipment`. Cada RPC exige identidad esperada; guardar exige además el transporte persistido esperado. El cliente descarta respuestas de otra cuenta y pide guardar un cambio de transporte antes de completar el vehículo. La sección sigue siendo opcional: no condiciona login, postulación ni entrega, y no añade campos a signup.

La migración004 añade `courier_vehicle_details` y `courier_equipment`, ambas con RLS propia y sin escrituras directas del cliente. `get_app_capabilities` incorpora `equipment=true` y schema_version4 conservando las capacidades anteriores y el flag push. Con V1 o003, `equipment` ausente se interpreta comofalse: aparece el aviso de habilitación y el flujo anterior continúa. Las migraciones001/002/003 y las RPC V1 se conservan.

`RequestCourierEquipment` y `VehicleEquipmentCard` muestran al restaurante un resumen ligado a su solicitud real. Marca/modelo/color y tipos/capacidades pueden verse en postulantes; placa y notas libres solo llegan al propio courier o al propietario de **esa solicitud** cuando ese courier fue seleccionado y la entrega permanece activa. OPEN y terminal no heredan ese permiso de otra entrega de la misma pareja. El RPC general `get_operational_profile` mantiene sus campos V1 sin placa; tampoco se incluyen placas o notas en avisos, logs o Auth/JWT.

El cambio de transporte desde APK V1 invalida el vehículo anterior y el maletero incompatible mediante flags, sin borrar sus datos ni bloquear la RPC anterior. Los portables compatibles se conservan y no se inventa NONE. Estas declaraciones no son una verificación administrativa. Contratos, reglas y evidencia en [Modelo de vehículo y equipamiento](COURIER_VEHICLE_EQUIPMENT_DATA_MODEL.md).

La actualización física a beta.2/code14 mediante `adb install -r` conservó UID y primera instalación; el usuario confirmó que su cuenta y sesión continúan. Esto no demuestra un login nuevo ni la aceptación funcional de ubicación, equipo o avisos. El resultado de la prueba de GPS del establecimiento sigue pendiente; no se declara recepción push.
