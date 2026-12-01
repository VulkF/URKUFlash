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

Las solicitudes mantienen polling15s. V1.3 prepara Realtime para la bandeja con polling15s de respaldo; el funcionamiento entre dispositivos depende de la base central e Internet. No hay cola offline de escrituras de negocio ni datos de demostración que sustituyan al backend.

## Límites de seguridad

El cliente nunca aprueba restaurantes, modifica roles ni escribe el historial directamente. Las direcciones y referencias privadas las consulta el propietario y, durante la entrega, el repartidor seleccionado. Los perfiles operativos de terceros se obtienen mediante un RPC que limita los campos y el acceso al teléfono. Los registros finales no tienen acción de eliminación en la aplicación.

Los diagramas describen la implementación; no constituyen evidencia de que se haya ejecutado el flujo en el proyecto remoto. Las comprobaciones reales y las pendientes se registran en `TESTING.md` y `PROGRESS.md`.

## Ampliación V1.3-beta

La migración003 se prepara localmente y requiere autorización posterior de despliegue. El APK detecta get_app_capabilities; frente a backendV1 conserva las operaciones originales y muestra las nuevas como pendientes de habilitación.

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
