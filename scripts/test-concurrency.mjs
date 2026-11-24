// Optional real Supabase concurrency test. Requires prepared real test accounts
// and an authenticated restaurant access token; never an administrative key.
import assert from 'node:assert/strict';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const token = process.env.URKU_TEST_RESTAURANT_TOKEN;
const firstId = process.env.URKU_TEST_APPLICATION_A;
const secondId = process.env.URKU_TEST_APPLICATION_B;
const mode = process.env.URKU_TEST_RACE_MODE ?? 'same-request';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
assert.ok(url?.startsWith('https://') && key && token, 'Set Supabase public URL/key and URKU_TEST_RESTAURANT_TOKEN.');
assert.ok(uuid.test(firstId ?? '') && uuid.test(secondId ?? '') && firstId !== secondId, 'Provide two distinct valid application UUIDs.');
assert.ok(['same-request', 'same-courier'].includes(mode), 'Race mode must be same-request or same-courier.');
assert.ok(!key.startsWith('sb_secret_'), 'Use a public publishable/anon key.');
if (key.split('.').length === 3) {
  const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8'));
  assert.equal(payload.role, 'anon', 'A legacy API key must have the public anon role.');
}

const headers = { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
async function api(path, body) {
  const response = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, {
    method: body === undefined ? 'GET' : 'POST', headers,
    signal: AbortSignal.timeout(30000),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json();
  return { ok: response.ok, status: response.status, data };
}

const applicationQuery = `delivery_applications?select=id,request_id,courier_id,status&id=in.(${firstId},${secondId})`;
const initial = await api(applicationQuery);
assert.ok(initial.ok && Array.isArray(initial.data) && initial.data.length === 2, 'Restaurant must be able to read both prepared applications.');
const [first, second] = [firstId, secondId].map((id) => initial.data.find((row) => row.id === id));
assert.ok(first.status === 'PENDING' && second.status === 'PENDING', 'Use new PENDING applications.');
if (mode === 'same-request') {
  assert.ok(first.request_id === second.request_id && first.courier_id !== second.courier_id, 'Same-request race needs two couriers on one request.');
} else {
  assert.ok(first.request_id !== second.request_id && first.courier_id === second.courier_id, 'Same-courier race needs one courier on two different requests.');
}
const requestIds = [...new Set([first.request_id, second.request_id])];
const requestQuery = `delivery_requests?select=id,status,assigned_courier_id&id=in.(${requestIds.join(',')})`;
const before = await api(requestQuery);
assert.ok(before.ok && before.data.length === requestIds.length && before.data.every((row) => row.status === 'OPEN'), 'All prepared requests must be OPEN.');

// Deliberately concurrent mutations: this is the race under test.
const results = await Promise.all([firstId, secondId].map((id) => api('rpc/select_courier', { p_application_id: id })));
assert.equal(results.filter((result) => result.ok).length, 1, 'Exactly one concurrent selection must succeed.');
const failure = results.find((result) => !result.ok);
assert.ok(['23514', '23505'].includes(failure.data?.code), 'Losing selection must be rejected by a state/unique guard.');
const [afterApplications, afterRequests] = await Promise.all([api(applicationQuery), api(requestQuery)]);
assert.ok(afterApplications.ok && afterRequests.ok, 'Post-race verification must succeed.');
assert.equal(afterApplications.data.filter((row) => row.status === 'ACCEPTED').length, 1);
assert.equal(afterRequests.data.filter((row) => row.status === 'ASSIGNED').length, 1);
if (mode === 'same-request') {
  assert.equal(afterApplications.data.filter((row) => row.status === 'REJECTED').length, 1);
} else {
  assert.equal(afterRequests.data.filter((row) => row.status === 'OPEN').length, 1);
}
console.log(`PASS: ${mode}: one selection succeeded and one was rejected (${failure.data.code}).`);
console.log('Real test requests were modified. Cancel the assigned test delivery from the restaurant app before pickup.');
