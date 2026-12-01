# Pipeline de datos

```mermaid
flowchart TD
    Form[Formulario español] --> Validation[Validaciones TypeScript / tarifa a centavos]
    Validation --> Auth[Sesión Supabase Auth confirmada]
    Auth --> API[PostgREST con JWT público de usuario]
    API --> RPC[RPC: identidad + rol + aprobación + estado]
    RPC --> Lock[Locks de solicitud y repartidor]
    Lock --> Constraints[Restricciones y transacción PostgreSQL]
    Constraints --> Public[Solicitud y postulaciones]
    Constraints --> Private[Dirección privada separada]
    Constraints --> History[Historial append-only por funciones]
    Public --> RLS[SELECT protegido por RLS]
    Private --> RLS
    History --> RLS
    RLS --> Refresh[Primer plano / foco / pull / polling15s]
    Refresh --> UI[Tarjetas, actividad e historial]
```

Las contraseñas van directamente a Supabase Auth por HTTPS y nunca a tablas públicas ni archivos del proyecto. El registro añade metadata de onboarding validada por trigger; el rol pasa a la tabla profiles y ya no se modifica. La aprobación administrativa no se toma de metadata.

Las escrituras de negocio se validan otra vez en el servidor; la UI solo anticipa errores para ayudar al usuario. Crear una entrega inserta datos públicos, privados e historial en una sola transacción. Seleccionar un repartidor bloquea las filas relevantes y actualiza todas las postulaciones de forma atómica. La UI recarga los datos canónicos después de cada mutación.

No se registra información privada en logs de diagnóstico. No hay pipelines de pagos, aprendizaje automático ni datos de consumidores. La estimación de ingresos suma fee_cents de entregas DELIVERED asignadas al usuario.

## Extensión V1.3 (preparada localmente)

```mermaid
flowchart LR
  GPS[Permiso foreground y consentimiento] --> Fix[GPS reciente / precisión / fecha]
  Fix --> Throttle[Una sesión / mínimo10s / movimiento o latido]
  Throttle --> RPC[RPC valida identidad y entrega activa]
  RPC --> Last[(Última posición / TTL120s)]
  Last --> Project[RPC autorizado / última posición o distancia aproximada]
  Project --> UI[Edad / línea recta / navegación externa]
  State[Transición canónica válida] --> Trigger[Trigger transaccional]
  Trigger --> Inbox[(Aviso por usuario / clave única)]
  Inbox --> Poll[Realtime y polling15s]
  Poll --> Badge[Badge / bandeja / local opt-in]
  Inbox --> Outbox[(Outbox privado por dispositivo)]
  Outbox --> Worker[Worker seguro / lease / revalidar token y sesión]
  Worker --> Expo[Expo/FCM pendiente externo]
```

No se guarda una trayectoria completa. Los estados terminales revocan la lectura y eliminan la posición operativa efímera, sin borrar usuarios, solicitudes ni historial de entregas. La coordenada de destino usa la tabla privada existente y no forma parte de avisos. Un POST push ambiguo no se reenvía automáticamente: se conserva la bandeja canónica aunque no pueda confirmarse el transporte. Ver límites en NOTIFICATIONS.md.
