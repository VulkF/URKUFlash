import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { buildDirectionsUrl, coordinatesFromNullable, formatApproxDistance, haversineKm, isFreshFix, readLocationInput } from '../src/location/geo.ts';
import type { LocationFix } from '../src/location/types.ts';
import type { TrackingSubscription } from '../src/location/trackingSession.ts';

// The application keeps Metro-compatible extensionless imports. Adapt only the
// Node test resolver; execute the actual application session manager unchanged.
const hook = registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier === './geo' && context.parentURL?.endsWith('/location/trackingSession.ts') ? './geo.ts' : specifier, context);
} });
const { startTrackingSession } = await import('../src/location/trackingSession.ts');
hook.deregister();
const turn = () => new Promise<void>((resolve) => setImmediate(resolve));

test('coordinates accept zero and decimal comma, reject partial/out-of-range/ambiguous input', () => {
  const base = { latitude: '0', longitude: '-78,2', accuracy: null, capturedAt: null };
  assert.deepEqual(readLocationInput(base, 0), { latitude: 0, longitude: -78.2, accuracy: null, capturedAt: '1970-01-01T00:00:00.000Z' });
  assert.equal(readLocationInput({ ...base, latitude: '', longitude: '' }), null);
  for (const input of [{ ...base, latitude: '' }, { ...base, latitude: '90.1' }, { ...base, longitude: '-180.1' }, { ...base, longitude: 'NaN' }, { ...base, latitude: '1e2' }]) assert.throws(() => readLocationInput(input));
  assert.equal(coordinatesFromNullable(null, 0), null); assert.deepEqual(coordinatesFromNullable(0, 0), { latitude: 0, longitude: 0 });
});
test('straight-line distances handle poles, antimeridian, symmetry and missing GPS without fake routes', () => {
  const origin = { latitude: 0, longitude: 0 }; const oneDegree = { latitude: 0, longitude: 1 };
  const distance = haversineKm(origin, oneDegree)!;
  assert.ok(distance > 111 && distance < 112);
  assert.equal(distance, haversineKm(oneDegree, origin)); assert.equal(haversineKm(origin, origin), 0);
  assert.ok(haversineKm({ latitude: 0, longitude: 179.9 }, { latitude: 0, longitude: -179.9 })! < 23);
  assert.ok(Number.isFinite(haversineKm({ latitude: 90, longitude: 0 }, { latitude: -90, longitude: 180 })));
  assert.equal(haversineKm(origin, null), null); assert.equal(haversineKm(origin, { latitude: Infinity, longitude: 0 }), null);
  assert.match(formatApproxDistance(distance), /≈.*línea recta/); assert.equal(formatApproxDistance(null), 'Distancia no disponible');
});
test('external navigation uses correct encoded destination and transport without API keys', () => {
  const coordinates = new URL(buildDirectionsUrl({ latitude: 0, longitude: -78.2 }, 'ignored', 'BICYCLE'));
  assert.equal(coordinates.origin, 'https://www.google.com'); assert.equal(coordinates.searchParams.get('destination'), '0,-78.2'); assert.equal(coordinates.searchParams.get('travelmode'), 'bicycling'); assert.equal(coordinates.searchParams.get('api'), '1');
  const manual = new URL(buildDirectionsUrl(null, 'Calle Bolívar #3 & Yachay', 'WALK'));
  assert.equal(manual.searchParams.get('destination'), 'Calle Bolívar #3 & Yachay'); assert.equal(manual.searchParams.get('travelmode'), 'walking'); assert.equal(manual.searchParams.has('key'), false);
});
test('old, future and invalid fixes are not treated as current GPS', () => {
  const now = Date.now(); const point = { latitude: 0, longitude: 0, accuracy: null };
  assert.equal(isFreshFix({ ...point, capturedAt: new Date(now).toISOString() }, now), true);
  assert.equal(isFreshFix({ ...point, capturedAt: new Date(now - 120001).toISOString() }, now), false);
  assert.equal(isFreshFix({ ...point, capturedAt: new Date(now + 30001).toISOString() }, now), false);
});
test('delivery tracking throttles movement and redundant writes, then disposes idempotently', async () => {
  let now = Date.now(); let receive!: (fix: LocationFix) => void; let removed = 0; const uploads: LocationFix[] = [];
  const session = startTrackingSession({ now: () => now, watch: async (callback) => { receive = callback; return { remove() { removed++; } }; }, publish: async (fix) => { uploads.push(fix); } });
  const send = (latitude: number) => receive({ latitude, longitude: 0, accuracy: 10, capturedAt: new Date(now).toISOString() });
  send(0); await turn(); assert.equal(uploads.length, 1);
  now += 1000; send(0.001); await turn(); assert.equal(uploads.length, 1);
  now += 9000; send(0); await turn(); assert.equal(uploads.length, 1);
  now += 20000; send(0); await turn(); assert.equal(uploads.length, 2);
  now += 10000; send(0.001); await turn(); assert.equal(uploads.length, 3);
  session.remove(); session.remove(); now += 10000; send(1); await turn(); assert.equal(uploads.length, 3); assert.equal(removed, 1);
});
test('a native watch resolving after stop is immediately removed and cannot publish', async () => {
  let resolveWatch!: (value: TrackingSubscription) => void; let receive!: (fix: LocationFix) => void; let removed = 0; let uploads = 0;
  const session = startTrackingSession({ watch: (callback) => { receive = callback; return new Promise((resolve) => { resolveWatch = resolve; }); }, publish: async () => { uploads++; } });
  session.remove(); resolveWatch({ remove() { removed++; } }); await turn();
  receive({ latitude: 0, longitude: 0, accuracy: null, capturedAt: new Date().toISOString() }); await turn();
  assert.equal(removed, 1); assert.equal(uploads, 0);
});
test('stop aborts in-flight location publication and suppresses late callbacks', async () => {
  let receive!: (fix: LocationFix) => void; let resolveUpload!: () => void; let signal!: AbortSignal; let published = 0; let failures = 0;
  const session = startTrackingSession({ watch: async (callback) => { receive = callback; return { remove() {} }; }, publish: async (fix, cancellation) => { signal = cancellation; await new Promise<void>((resolve) => { resolveUpload = resolve; }); }, onPublished: () => { published++; }, onError: () => { failures++; } });
  receive({ latitude: 0, longitude: 0, accuracy: 10, capturedAt: new Date().toISOString() }); await turn();
  session.remove(); assert.equal(signal.aborted, true); resolveUpload(); await turn(); assert.equal(published, 0); assert.equal(failures, 0);
});
