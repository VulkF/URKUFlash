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

No se registra información privada en logs de diagnóstico. No hay pipelines de pagos, geolocalización, aprendizaje automático ni datos de consumidores. La estimación de ingresos suma fee_cents de entregas DELIVERED asignadas al usuario.
