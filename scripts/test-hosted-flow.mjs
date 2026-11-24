// Optional acceptance runner against REAL hosted Supabase and EXISTING accounts.
// No Auth account creation, approval changes, admin key, or pre-existing delivery mutation.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
const prefix = `TEST URKU ${runId}`;
const localDirectory = new URL('../.local/', import.meta.url);
const configPath = new URL('acceptance-accounts.json', localDirectory);
const reportPath = new URL(`hosted-acceptance-${runId}.json`, localDirectory);
const report = { runId, startedAt: new Date().toISOString(), status: 'RUNNING', checks: [], requests: [], cleanup: [] };
const actors = {};
const createdRequests = new Map();
const createdApplications = new Map();
const originalAvailability = new Map();
const availabilityTouched = new Set();
const activeStatuses = ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'];
let restaurantId;

function safeCode(error) {
  return typeof error?.code === 'string' && /^[A-Za-z0-9_-]+$/.test(error.code) ? error.code : 'UNSPECIFIED';
}
function requireSuccess(result, label) {
  if (result.error) {
    const failure = new Error(label);
    failure.code = safeCode(result.error);
    throw failure;
  }
  return result.data;
}
function expectError(result, codes, label) {
  assert.ok(result.error && codes.includes(result.error.code), `${label}: expected permission/state rejection.`);
}
async function check(name, action) {
  try {
    const result = await action();
    report.checks.push({ name, status: 'PASSED' });
    console.log(`PASS ${name}`);
    return result;
  } catch (error) {
    report.checks.push({ name, status: 'FAILED', code: safeCode(error) });
    // Do not propagate provider errors, which could contain personal data.
    throw new Error(`Falló: ${name}. Código: ${safeCode(error)}.`);
  }
}
function assertTracked(id) {
  assert.ok(createdRequests.has(id), 'Only requests created by this runner may be mutated.');
}
async function rpc(actor, name, params) {
  return actors[actor].client.rpc(name, params);
}
async function createRequest(label) {
  const title = `${prefix} — ${label}`;
  const id = requireSuccess(await rpc('restaurant', 'create_delivery_request', {
    p_title: title,
    p_pickup_address: 'PUNTO FICTICIO DE PRUEBA URKUFlash — campus, sin recogida real',
    p_destination_sector: 'PRUEBA TÉCNICA — campus',
    p_delivery_address: 'DESTINO FICTICIO DE PRUEBA — sin dirección personal ni entrega física',
    p_reference_notes: 'Registro automatizado de aceptación. No transportar productos ni realizar entregas reales.',
    p_description: 'PRUEBA TÉCNICA SIN PRODUCTOS. Solicitud creada por el runner de aceptación.',
    p_fee_cents: 1,
    p_pickup_at: null,
  }), 'No se pudo crear solicitud de prueba');
  assert.equal(typeof id, 'string', 'Create RPC must return its request UUID.');
  createdRequests.set(id, { id, title });
  return id;
}
async function request(actor, id) {
  assertTracked(id);
  const current = requireSuccess(await actors[actor].client.from('delivery_requests').select('*').eq('id', id).single(), 'No se pudo leer solicitud de prueba');
  createdRequests.get(id).lastStatus = current.status;
  return current;
}
async function privateRows(actor, id) {
  assertTracked(id);
  return requireSuccess(await actors[actor].client.from('delivery_private_details').select('request_id,delivery_address').eq('request_id', id), 'No se pudo comprobar privacidad');
}
async function applications(id) {
  assertTracked(id);
  return requireSuccess(await actors.restaurant.client.from('delivery_applications').select('id,courier_id,status').eq('request_id', id), 'No se pudieron leer postulaciones de prueba');
}
async function apply(actor, id) {
  assertTracked(id);
  const applicationId = requireSuccess(await rpc(actor, 'apply_to_delivery', { p_request_id: id }), 'No se pudo postular a solicitud de prueba');
  assert.equal(typeof applicationId, 'string', 'Apply RPC must return its application UUID.');
  createdApplications.set(applicationId, id);
  return applicationId;
}
async function select(applicationId, requestId) {
  assertTracked(requestId);
  // Application IDs are only supplied by this runner's successful apply RPCs.
  assert.equal(createdApplications.get(applicationId), requestId, 'Only applications created for this runner request may be selected.');
  return rpc('restaurant', 'select_courier', { p_application_id: applicationId });
}
async function cancel(id) {
  assertTracked(id);
  const result = await rpc('restaurant', 'cancel_delivery', { p_request_id: id });
  if (!result.error) createdRequests.get(id).lastStatus = 'CANCELLED';
  return result;
}
async function history(actor, id) {
  assertTracked(id);
  return requireSuccess(await actors[actor].client.from('delivery_status_history').select('id,to_status').eq('request_id', id).order('created_at'), 'No se pudo leer historial de prueba');
}
async function advance(actor, id, next) {
  assertTracked(id);
  return rpc(actor, 'advance_delivery', { p_request_id: id, p_next_status: next });
}
async function operational(actor, otherActor) {
  return requireSuccess(await rpc(actor, 'get_operational_profile', { p_user_id: actors[otherActor].userId }), 'No se pudo comprobar contacto operativo');
}
function verifyRace(results) {
  assert.equal(results.filter((result) => !result.error).length, 1, 'Exactly one concurrent assignment must succeed.');
  expectError(results.find((result) => result.error), ['23514', '23505'], 'The concurrent losing assignment');
}

async function cleanup() {
  for (const [id, created] of createdRequests) {
    try {
      const current = await request('restaurant', id);
      assert.equal(current.restaurant_id, restaurantId, 'Cleanup ownership check failed.');
      assert.equal(current.title, created.title, 'Cleanup test-title check failed.');
      assert.ok(current.title.startsWith(prefix), 'Cleanup run-prefix check failed.');
      if (['OPEN', 'ASSIGNED'].includes(current.status)) {
        requireSuccess(await cancel(id), 'No se pudo cancelar solicitud propia de prueba');
        report.cleanup.push({ requestId: id, action: 'CANCELLED_BEFORE_PICKUP' });
      } else if (['PICKED_UP', 'IN_TRANSIT'].includes(current.status)) {
        report.cleanup.push({ requestId: id, action: 'MANUAL_COMPLETION_REQUIRED', status: current.status });
        console.log(`PENDIENTE: entrega de prueba ${id} en ${current.status}; complétala desde la app.`);
      }
    } catch {
      report.cleanup.push({ requestId: id, action: 'FAILED' });
      console.log(`PENDIENTE: revisar solicitud de prueba ${id}; cleanup no confirmado.`);
    }
  }
  for (const actor of availabilityTouched) {
    try {
      const previous = originalAvailability.get(actor);
      requireSuccess(await rpc(actor, 'set_availability', { p_available: previous === 'AVAILABLE' }), 'No se pudo restaurar disponibilidad');
      report.cleanup.push({ actor, action: 'AVAILABILITY_RESTORED' });
    } catch {
      report.cleanup.push({ actor, action: 'AVAILABILITY_RESTORE_FAILED' });
    }
  }
  // Scope local revokes only the sessions opened here, not other user devices.
  for (const actor of Object.values(actors)) {
    try { await actor.client.auth.signOut({ scope: 'local' }); } catch { /* No secrets in logs. */ }
  }
}

try {
  let config;
  try { config = JSON.parse(await readFile(configPath, 'utf8')); }
  catch { throw new Error('Configura .local/acceptance-accounts.json con tres cuentas existentes.'); }
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  assert.ok(url?.startsWith('https://') && key, 'Faltan URL/clave pública Supabase; ejecuta con --env-file=.env.');
  assert.ok(!key.startsWith('sb_secret_'), 'Se requiere clave pública, nunca una clave secreta.');
  if (key.split('.').length === 3) {
    const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8'));
    assert.equal(payload.role, 'anon', 'Una clave legacy debe tener rol anon público.');
  }
  for (const actor of ['restaurant', 'courier1', 'courier2']) {
    assert.ok(typeof config[actor]?.email === 'string' && typeof config[actor]?.password === 'string' && config[actor].email && config[actor].password, `Falta configuración local de ${actor}.`);
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(30000) }) },
    });
    actors[actor] = { client };
    await check(`Autenticación real de ${actor} con correo confirmado`, async () => {
      const data = requireSuccess(await client.auth.signInWithPassword({ email: config[actor].email, password: config[actor].password }), 'No se pudo iniciar sesión');
      assert.ok(data.user?.email_confirmed_at, 'La cuenta necesita confirmación real por correo.');
      actors[actor].userId = data.user.id;
      const profile = requireSuccess(await client.from('profiles').select('id,role').eq('id', data.user.id).single(), 'No se pudo cargar perfil real');
      assert.equal(profile.role, actor === 'restaurant' ? 'RESTAURANT' : 'COURIER', 'El rol real de la cuenta no coincide.');
    });
  }
  assert.equal(new Set(Object.values(actors).map((actor) => actor.userId)).size, 3, 'Se necesitan tres usuarios independientes.');
  // Drop the credentials object as soon as authenticated clients exist; it is never logged.
  config = undefined;
  restaurantId = actors.restaurant.userId;
  const restaurant = requireSuccess(await actors.restaurant.client.from('restaurant_profiles').select('approval_status').eq('user_id', restaurantId).single(), 'No se pudo consultar aprobación');
  if (restaurant.approval_status !== 'APPROVED') {
    report.status = 'PENDING_APPROVAL';
    process.exitCode = 2;
    console.log(`PENDIENTE: administrador debe revisar restaurant_profiles user_id=${restaurantId} y aprobarlo desde Dashboard. El runner no cambia aprobación.`);
  } else {
    await check('Preflight: ambos repartidores sin entregas activas previas', async () => {
      for (const actor of ['courier1', 'courier2']) {
        const active = requireSuccess(await actors[actor].client.from('delivery_requests').select('id').eq('assigned_courier_id', actors[actor].userId).in('status', activeStatuses), 'No se pudo comprobar actividad previa');
        assert.equal(active.length, 0, 'Completa las entregas previas antes de ejecutar aceptación.');
        const profile = requireSuccess(await actors[actor].client.from('courier_profiles').select('availability').eq('user_id', actors[actor].userId).single(), 'No se pudo leer disponibilidad');
        originalAvailability.set(actor, profile.availability);
      }
    });
    await check('Cliente sin permisos de modificar rol ni aprobación; filtros imposibles sin filas objetivo', async () => {
      const roleAttempt = await actors.restaurant.client.from('profiles').update({ role: 'COURIER' }).eq('id', restaurantId).neq('id', restaurantId);
      const approvalAttempt = await actors.restaurant.client.from('restaurant_profiles').update({ approval_status: 'APPROVED' }).eq('user_id', restaurantId).neq('user_id', restaurantId);
      expectError(roleAttempt, ['42501'], 'Actualización de rol');
      expectError(approvalAttempt, ['42501'], 'Actualización de aprobación');
    });
    await check('Disponibilidad real activada para ambas cuentas de repartidor', async () => {
      for (const actor of ['courier1', 'courier2']) {
        availabilityTouched.add(actor);
        requireSuccess(await rpc(actor, 'set_availability', { p_available: true }), 'No se pudo activar disponibilidad');
      }
    });

    const mainId = await check('Publicación real de solicitud TEST por restaurante aprobado', () => createRequest('flujo completo'));
    await check('Privacidad previa: ambos repartidores sin dirección exacta ni contacto', async () => {
      for (const actor of ['courier1', 'courier2']) {
        assert.equal((await privateRows(actor, mainId)).length, 0);
        assert.equal((await operational(actor, 'restaurant')).phone, null);
      }
      assert.equal((await privateRows('restaurant', mainId)).length, 1);
    });
    const [application1, application2] = await check('Dos repartidores independientes postulan a la misma solicitud', () => Promise.all([apply('courier1', mainId), apply('courier2', mainId)]));
    await check('Prevención real de postulación duplicada', async () => {
      expectError(await rpc('courier1', 'apply_to_delivery', { p_request_id: mainId }), ['23505'], 'Postulación duplicada');
    });
    await check('Selección exclusiva manual y rechazo automático del otro postulante', async () => {
      requireSuccess(await select(application1, mainId), 'Falló selección manual');
      const current = await request('restaurant', mainId);
      assert.equal(current.status, 'ASSIGNED');
      assert.equal(current.assigned_courier_id, actors.courier1.userId);
      const rows = await applications(mainId);
      assert.equal(rows.find((row) => row.id === application1)?.status, 'ACCEPTED');
      assert.equal(rows.find((row) => row.id === application2)?.status, 'REJECTED');
      expectError(await select(application2, mainId), ['23514'], 'Segunda selección');
    });
    await check('Dirección/contacto solo para seleccionado y propietario durante asignación', async () => {
      assert.equal((await privateRows('restaurant', mainId)).length, 1);
      assert.equal((await privateRows('courier1', mainId)).length, 1);
      assert.equal((await privateRows('courier2', mainId)).length, 0);
      assert.ok((await operational('courier1', 'restaurant')).phone);
      assert.ok((await operational('restaurant', 'courier1')).phone);
      assert.equal((await operational('courier2', 'restaurant')).phone, null);
    });
    await check('Bloqueo de avance por rechazado, por restaurante y de salto inválido', async () => {
      expectError(await advance('courier2', mainId, 'PICKED_UP'), ['42501'], 'Avance por no seleccionado');
      expectError(await advance('restaurant', mainId, 'PICKED_UP'), ['42501'], 'Avance por restaurante');
      expectError(await advance('courier1', mainId, 'DELIVERED'), ['23514'], 'Salto de estado');
    });
    await check('Recogida confirmada por el repartidor seleccionado', async () => {
      requireSuccess(await advance('courier1', mainId, 'PICKED_UP'), 'Falló recogida');
      assert.equal((await request('restaurant', mainId)).status, 'PICKED_UP');
      assert.equal((await privateRows('restaurant', mainId)).length, 1);
      expectError(await cancel(mainId), ['23514'], 'Cancelación posterior a recogida');
    });
    await check('Inicio del recorrido y entrega confirmada reales', async () => {
      requireSuccess(await advance('courier1', mainId, 'IN_TRANSIT'), 'Falló inicio del recorrido');
      assert.equal((await privateRows('restaurant', mainId)).length, 1);
      assert.equal((await privateRows('courier1', mainId)).length, 1);
      requireSuccess(await advance('courier1', mainId, 'DELIVERED'), 'Falló confirmación de entrega');
      assert.equal((await request('restaurant', mainId)).status, 'DELIVERED');
      assert.equal((await request('courier1', mainId)).status, 'DELIVERED');
    });
    await check('Privacidad terminal e historial completo en ambos roles', async () => {
      assert.equal((await privateRows('restaurant', mainId)).length, 0);
      assert.equal((await privateRows('courier1', mainId)).length, 0);
      assert.equal((await privateRows('courier2', mainId)).length, 0);
      assert.equal((await operational('courier1', 'restaurant')).phone, null);
      assert.equal((await operational('restaurant', 'courier1')).phone, null);
      const [ownerHistory, courierHistory] = await Promise.all([history('restaurant', mainId), history('courier1', mainId)]);
      const expected = ['OPEN', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED'];
      assert.deepEqual(ownerHistory.map((row) => row.to_status), expected);
      assert.deepEqual(courierHistory.map((row) => row.to_status), expected);
      expectError(await cancel(mainId), ['23514'], 'Cancelación terminal');
    });

    await check('Cancelación OPEN actualiza postulaciones y retira oportunidad', async () => {
      const id = await createRequest('cancelación abierta');
      await Promise.all([apply('courier1', id), apply('courier2', id)]);
      requireSuccess(await cancel(id), 'Falló cancelación OPEN');
      assert.equal((await request('restaurant', id)).status, 'CANCELLED');
      assert.equal((await privateRows('restaurant', id)).length, 0);
      const cancelledApplications = await applications(id);
      assert.equal(cancelledApplications.length, 2);
      assert.ok(cancelledApplications.every((row) => row.status === 'CANCELLED'));
      for (const actor of ['courier1', 'courier2']) {
        const opportunities = requireSuccess(await actors[actor].client.from('delivery_requests').select('id').eq('id', id).eq('status', 'OPEN'), 'No se pudo consultar oportunidades');
        assert.equal(opportunities.length, 0);
      }
    });
    await check('Retiro propio de postulación PENDING e impedimento de duplicado posterior', async () => {
      const id = await createRequest('retiro de postulación');
      const applicationId = await apply('courier1', id);
      requireSuccess(await rpc('courier1', 'withdraw_application', { p_application_id: applicationId }), 'Falló retiro');
      assert.equal((await applications(id))[0]?.status, 'WITHDRAWN');
      expectError(await rpc('courier1', 'apply_to_delivery', { p_request_id: id }), ['23505'], 'Repostulación retirada');
      requireSuccess(await cancel(id), 'Falló cierre de solicitud de retiro');
    });
    await check('Cancelación ASSIGNED antes de recogida y revocación inmediata de privados', async () => {
      const id = await createRequest('cancelación asignada');
      const applicationId = await apply('courier2', id);
      requireSuccess(await select(applicationId, id), 'Falló asignación para cancelación');
      assert.equal((await privateRows('restaurant', id)).length, 1);
      assert.equal((await privateRows('courier2', id)).length, 1);
      requireSuccess(await cancel(id), 'Falló cancelación ASSIGNED');
      assert.equal((await request('courier2', id)).status, 'CANCELLED');
      assert.equal((await privateRows('restaurant', id)).length, 0);
      assert.equal((await applications(id))[0]?.status, 'CANCELLED');
      assert.equal((await privateRows('courier2', id)).length, 0);
      assert.equal((await operational('courier2', 'restaurant')).phone, null);
      assert.deepEqual((await history('courier2', id)).map((row) => row.to_status), ['OPEN', 'ASSIGNED', 'CANCELLED']);
    });

    await check('Race real: dos seleccionados simultáneos para una solicitud, solo uno aceptado', async () => {
      const id = await createRequest('race misma solicitud');
      const ids = await Promise.all([apply('courier1', id), apply('courier2', id)]);
      verifyRace(await Promise.all(ids.map((applicationId) => select(applicationId, id))));
      const rows = await applications(id);
      assert.equal(rows.filter((row) => row.status === 'ACCEPTED').length, 1);
      assert.equal(rows.filter((row) => row.status === 'REJECTED').length, 1);
      assert.equal((await request('restaurant', id)).status, 'ASSIGNED');
      requireSuccess(await cancel(id), 'Falló cierre de race de solicitud');
    });
    await check('Race real: un repartidor en dos solicitudes simultáneas, solo una asignación activa', async () => {
      const requestIds = await Promise.all([createRequest('race courier A'), createRequest('race courier B')]);
      const applicationIds = await Promise.all(requestIds.map((id) => apply('courier1', id)));
      verifyRace(await Promise.all(applicationIds.map((applicationId, index) => select(applicationId, requestIds[index]))));
      const rows = await Promise.all(requestIds.map((id) => request('restaurant', id)));
      assert.equal(rows.filter((row) => row.status === 'ASSIGNED').length, 1);
      assert.equal(rows.filter((row) => row.status === 'OPEN').length, 1);
      assert.equal(rows.find((row) => row.status === 'ASSIGNED')?.assigned_courier_id, actors.courier1.userId);
      for (const id of requestIds) requireSuccess(await cancel(id), 'Falló cierre de race de courier');
    });
    report.status = 'PASSED';
  }
} catch (error) {
  report.status = 'FAILED';
  process.exitCode = 1;
  // Only controlled labels are emitted, never provider payloads, emails, or secrets.
  const controlled = error instanceof assert.AssertionError ? 'Precondición o aserción no satisfecha; revisa configuración y reporte.' : error.message;
  console.error(controlled?.startsWith('Falló:') || controlled?.startsWith('Configura ') ? controlled : 'No se completó la aceptación; revisa cuentas existentes, configuración pública y el último check.');
} finally {
  await cleanup();
  for (const [id, created] of createdRequests) {
    // Public test request IDs/titles only. No account profile or credential data.
    report.requests.push({ id, title: created.title, finalStatus: created.lastStatus ?? 'UNKNOWN' });
  }
  if (report.cleanup.some((row) => ['FAILED', 'MANUAL_COMPLETION_REQUIRED', 'AVAILABILITY_RESTORE_FAILED'].includes(row.action))) {
    if (report.status === 'PASSED') report.status = 'PASSED_WITH_CLEANUP_PENDING';
    process.exitCode = 1;
  }
  report.completedAt = new Date().toISOString();
  try {
    await mkdir(localDirectory, { recursive: true });
    await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`Evidencia local sin secretos: .local/hosted-acceptance-${runId}.json`);
  } catch { console.error('No se pudo guardar el reporte local; no se imprimen datos privados.'); process.exitCode = 1; }
  console.log(`Resultado de aceptación API alojada: ${report.status}. No valida UI física, enlaces Android ni APK autónomo.`);
}
