# Vehículo y equipamiento — modelo de datos V1.3 beta.2

Estado al 2026-12-01: 003 y 004 aplicadas al proyecto autorizado tras respaldo verificado, con resultado `APPLIED_003_004_VERIFIED`. Los 65 controles de metadatos (19 + 23 + 23) pasaron; las huellas completas de `auth.users` y de las siete tablas V1 coinciden con el respaldo. Se conservaron las políticas RLS existentes y la configuración Auth/SMTP; la RLS de las tablas nuevas está habilitada. Push permanece desactivado. La aceptación funcional de vehículo/equipo y GPS/push físicos sigue pendiente.

## Compatibilidad y alcance

`202612010004_courier_vehicle_equipment.sql` se aplicó después de001→002→003. Las migraciones anteriores permanecen intactas. No añade campos obligatorios a usuarios/perfiles actuales, no modifica signup ni `get_operational_profile` V1 y no exige completar vehículo/equipo para iniciar sesión, postular o entregar. El registro de integración está en [Revisión remota](REMOTE_CHANGE_REVIEW.md).

La información se introduce opcionalmente desde el perfil autenticado. La app y las RPC no escriben estos datos en `user_metadata`, Auth/JWT, avisos ni logs. Los metadatos Auth tampoco se usan como fuente de identificación del vehículo. Todo es **declaración del courier**, sin verificación administrativa de placa, capacidad o estado del equipo.

## Modelo incremental

```mermaid
erDiagram
  COURIER_PROFILES ||--o| COURIER_VEHICLE_DETAILS : declara
  COURIER_PROFILES ||--o{ COURIER_EQUIPMENT : declara
  COURIER_VEHICLE_DETAILS {
    uuid courier_id PK,FK
    transport_type transport_snapshot
    text brand
    text model
    text color
    text plate
    text reference_notes
    boolean is_active
    timestamptz updated_at
  }
  COURIER_EQUIPMENT {
    uuid courier_id PK,FK
    courier_equipment_type type PK
    numeric capacity_liters
    text notes
    boolean is_active
    timestamptz updated_at
  }
```

Ambas tablas están en `public`, con RLS y SELECT exclusivamente del propio courier. Los clientes no tienen INSERT/UPDATE/DELETE directo. La consulta del restaurante usa únicamente una proyección RPC contextual; ni siquiera un restaurante con asignación activa puede enumerar la tabla de placas.

| Transporte guardado | Declaración de vehículo, si se completa |
|---|---|
| MOTORCYCLE / CAR | Marca, modelo, color y placa obligatorios; referencias opcionales |
| BICYCLE | Color obligatorio; marca/modelo/referencias opcionales; placa nula |
| WALK | Vehículo nulo |

`vehicle=null` permite mantener la sección incompleta o desactivarla, también para usuarios anteriores. Un objeto parcial de vehículo se valida según su transporte; no se guarda silenciosamente como identificación completa. Límites: marca/modelo80caracteres, color40, referencias500. La placa se normaliza a mayúsculas, admite3–20caracteres ASCII alfanuméricos/espacios/guiones con extremos alfanuméricos. Es una validación técnica de texto, no una comprobación legal del formato o titularidad.

Equipamiento enum: THERMAL_BACKPACK, RIGID_THERMAL_BOX, STANDARD_BACKPACK, DELIVERY_BOX, CAR_TRUNK, NONE. La clave `(courier_id,type)` impide tipos duplicados. Los cuatro primeros son portables y se admiten en cualquier transporte; CAR_TRUNK solo en CAR. NONE es exclusivo y no tiene capacidad. `[]` indica información no completada, distinta de NONE expresamente declarado.

Cada tipo tiene capacidad opcional independiente `numeric(10,2)`, positiva y≤10000litros con máximo dos decimales; el límite es técnico, sin afirmar capacidad física por vehículo. Observaciones opcionales hasta500caracteres. Se rechazan tipos/campos desconocidos, duplicados, capacidad no numérica/no finita/negativa/fuera de rango, exceso de decimales e incompatibilidades. El JSON se valida completamente antes de actualizar las declaraciones.

## RPC y DTO

Todas las funciones usan `SECURITY DEFINER`, `search_path=''`, referencias calificadas y EXECUTE solo para `authenticated`. Exigen correo confirmado y `p_expected_user_id` igual a la identidad de la petición; ningún campo del payload cambia rol, disponibilidad, aprobación o asignación.

```text
get_my_vehicle_equipment(p_expected_user_id UUID) →JSON
save_my_vehicle_equipment(p_expected_user_id UUID,
  p_expected_transport transport_type,p_vehicle JSONB=null,p_equipment JSONB=[]) →JSON
get_delivery_courier_equipment(p_expected_user_id UUID,
  p_request_id UUID,p_courier_id UUID) →JSON
```

`p_expected_transport` debe coincidir con el modo ya guardado en `courier_profiles`; la RPC de equipo no cambia ese modo. El cliente guarda primero un cambio de transporte en el perfil y después completa su identificación. La fila del courier se bloquea durante el guardado atómico para serializarlo con cambios desde APK V1.

DTO:

```json
{
  "courier_id": "UUID",
  "transport": "MOTORCYCLE",
  "availability": "AVAILABLE",
  "vehicle": {
    "brand": "Marca declarada",
    "model": "Modelo declarado",
    "color": "Color declarado",
    "plate": null,
    "reference_notes": null
  },
  "equipment": [
    { "type": "THERMAL_BACKPACK", "capacity_liters": 30, "notes": null }
  ],
  "updated_at": "ISO8601 o null",
  "declared_only": true
}
```

El vehículo puede sernull y la lista puede estar vacía. El resumen no incluye teléfono, correo, destinatario ni coordenadas. La distancia consentida existente se obtiene por su RPC separada, no se amplía su acceso.

## Placa y campos libres

| Actor/contexto | Marca/modelo/color y tipos/capacidades | Placa completa y notas libres |
|---|---|---|
| Courier propio, perfil autenticado | Sí | Sí, solo declaración activa compatible |
| Restaurante propietario, courier realmente postulante de esa solicitud OPEN | Sí | Nulos |
| Restaurante propietario, courier seleccionado para esa solicitud ASSIGNED/PICKED_UP/IN_TRANSIT | Sí | Sí |
| Restaurante propietario, postulante rechazado o solicitud terminal | Sí | Nulos |
| Otro restaurante/courier, sin relación autorizada, anónimo o no confirmado | Denegado | Denegado |

La autorización de placa se evalúa contra **ese `p_request_id`**, no mediante cualquier relación activa entre los usuarios. Aunque la misma pareja tenga otra entrega activa, una consulta OPEN/DELIVERED/CANCELLED continúa devolviendo placa y notas nulas. El courier solo puede usar la proyección contextual para su propia participación; su perfil propio conserva la lectura de sus datos. El `get_operational_profile` general de V1 permanece sin placa, incluso cuando permite contactos durante otra entrega activa.

`reference_notes` y `equipment[].notes` se minimizan igual que la placa para evitar que texto libre exponga identificación personal antes de selección o después de terminar. No se entrega una placa parcial en esos contextos: el campo esnull.

## Cambiar transporte sin romper V1

Un trigger nuevo responde al cambio real de `courier_profiles.transport`, también cuando lo realiza la RPC V1 `update_my_profile`:

- Invalida el vehículo completo en **todo cambio**, incluido CAR→MOTORCYCLE. Conserva los datos en su fila con `is_active=false` y snapshot del modo anterior.
- Desactiva CAR_TRUNK si el nuevo transporte no es CAR; conserva su fila/capacidad y los portables compatibles.
- No inventa NONE cuando la lista queda vacía. Volver al modo anterior tampoco reactiva datos viejos automáticamente.
- La proyección exige tanto `is_active` como snapshot compatible; no muestra el vehículo de un modo anterior.

No se borran usuarios, perfiles, solicitudes, postulaciones o historial. Desmarcar equipo o limpiar vehículo desactiva sus nuevas filas; una nueva declaración explícita puede reemplazar sus campos. No se crea un historial de vehículos ni se presenta esta información como la identificación histórica certificada de una entrega pasada.

`get_app_capabilities` en004 devuelve schema_version4 y equipment=true, conservando location/notifications y el flag privado push existente. En un backend con003 o V1, el cliente interpreta equipment ausente comofalse y mantiene el flujo operativo.

## Evidencia local y remota

- `node scripts/test-backend.mjs`: **280 assertions aprobadas** el2026-12-01:72V1,103GPS/notificaciones,61vehículo/equipamiento y44de auditoría independiente de privacidad. Incluye cuatro transportes, guardado/edición, capacidades por tipo, NONE, datos inválidos, atomicidad, inmutabilidad Auth, permisos, cambios legacy, placa contextual y regresión de entrega.
- `node scripts/test-upgrade.mjs`: **45 assertions aprobadas**, con usuarios y datos V1 previos a003, y GPS/consentimientos/inbox/dispositivo/outbox/flag existentes antes de004. Compara todos los campos de14tablas y Auth tras004; completa después una entrega mediante RPC V1 sin rellenar vehículo/equipamiento.
- Reaplicar004 se rechaza atómicamente sin reinicializar el esquema. Fixtures se aíslan en PostgreSQL embebido; no se crean cuentas Auth remotas. `scripts/review-v13-schema.sql` se ejecutó localmente como READ ONLY para comprobar sintaxis/metadatos; no cuenta como una prueba de negocio.

La comprobación remota conservó cinco usuarios/perfiles, tres restaurantes, dos couriers, una solicitud, una postulación, un registro privado y cinco eventos de historial, con sus huellas V1/Auth sin cambios respecto al respaldo. La actualización física del APK a code14 conservó UID y primera instalación; el usuario confirmó continuidad de cuenta y sesión. No se han inspeccionado vehículos reales ni verificado esta sección en dos dispositivos físicos. Las comprobaciones de esquema y preservación no acreditan registro/correo, un login nuevo, GPS o push físicos.
