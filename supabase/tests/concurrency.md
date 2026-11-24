# Pruebas simultáneas en PostgreSQL alojado

Estas comprobaciones están **pendientes** hasta ejecutarlas contra conexiones independientes. El test PGlite no prueba simultaneidad. No introduzcas contraseñas administrativas en Android ni compartas secretos para realizarlas.

## Runner HTTP recomendado

`scripts/test-concurrency.mjs` hace dos llamadas RPC simultáneas contra el Supabase real y verifica el estado persistido. Requiere solicitudes y postulaciones reales de prueba, y un **access token de sesión** del restaurante propietario; no utiliza contraseña de base de datos ni `service_role`. El token es privado y temporal: mantenlo local, sin compartirlo ni guardarlo en Git.

En PowerShell, carga el token de forma oculta y establece los UUID públicos de las dos postulaciones:

```powershell
$env:URKU_TEST_RESTAURANT_TOKEN = Read-Host 'Access token temporal del restaurante de prueba' -MaskInput
$env:URKU_TEST_APPLICATION_A = 'UUID_POSTULACION_A'
$env:URKU_TEST_APPLICATION_B = 'UUID_POSTULACION_B'
$env:URKU_TEST_RACE_MODE = 'same-request'
node --env-file=.env scripts/test-concurrency.mjs
Remove-Item Env:URKU_TEST_RESTAURANT_TOKEN
```

`Read-Host -MaskInput` requiere PowerShell 7. En Windows PowerShell 5 usa una entrada segura equivalente o tu administrador local de secretos; no pegues el token en una línea que quede en el historial. Para la segunda prueba usa postulaciones nuevas de un mismo repartidor en dos solicitudes distintas y `URKU_TEST_RACE_MODE=same-courier`. El script modifica solicitudes de prueba reales: cancela la asignada desde la app antes de recoger. Solo un resultado PASS ejecutado realmente permite marcar la prueba aprobada.

## Alternativa con conexiones SQL

Preparación desde la app: restaurante aprobado, dos repartidores reales confirmados/disponibles y solicitudes/postulaciones nuevas. Copia únicamente sus UUID desde Table Editor. En dos pestañas de SQL Editor usa transacciones separadas; las sesiones simulan el rol API y la identidad de cada actor. Sustituye los UUID antes de ejecutar.

## A. Dos candidatos para una solicitud

Sesión A:

```sql
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'UUID_RESTAURANTE', true);
select public.select_courier('UUID_POSTULACION_CANDIDATO_A');
-- Deja la transacción abierta mientras lanzas la sesión B.
```

Sesión B:

```sql
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'UUID_RESTAURANTE', true);
select public.select_courier('UUID_POSTULACION_CANDIDATO_B');
-- Debe esperar el bloqueo de A. Después de COMMIT de A, debe fallar.
rollback;
```

Vuelve a A y ejecuta `commit;`. Comprueba una sola postulación ACCEPTED y la otra REJECTED, con una sola asignación/hito ASSIGNED. Conserva el error real de B en el registro de pruebas.

## B. Un candidato para dos solicitudes

Repite con dos solicitudes OPEN diferentes y dos postulaciones PENDING del mismo repartidor, sin entrega activa. A selecciona la postulación de la primera solicitud y mantiene la transacción abierta. B selecciona la de la segunda solicitud. B debe esperar el bloqueo del repartidor y fallar después del COMMIT de A. La segunda solicitud queda OPEN, sin asignación.

## C. Seleccionar frente a cancelar

A selecciona un candidato y mantiene la transacción abierta. B cancela la misma solicitud como propietario. Después del COMMIT de A, B puede cancelar porque ASSIGNED permite cancelar antes de la recogida. Debe quedar CANCELLED, postulación CANCELLED y dirección privada revocada para el repartidor. Si A confirma PICKED_UP antes de B, la cancelación debe fallar. Registra el orden real.

Los SQL Editor pueden ejecutar cada bloque con conexiones de un pool. Si tu sesión no conserva una transacción abierta entre ejecuciones, usa dos conexiones PostgreSQL de una herramienta de administración autorizada o dos llamadas RPC HTTP simultáneas desde cuentas de prueba reales. No interpretes dos ejecuciones secuenciales como una prueba de concurrencia.
