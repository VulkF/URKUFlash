import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expoMessage, processPushJobs, retryTimestamp, type PushCompletion, type PushJob, type PushWorkerDependencies } from '../supabase/functions/dispatch-push/worker.ts';

const job: PushJob = { outbox_id: 'outbox-1', notification_id: '33333333-3333-4333-8333-333333333333', user_id: '11111111-1111-4111-8111-111111111111', request_id: '44444444-4444-4444-8444-444444444444', expo_push_token: 'ExponentPushToken[abcdefgh12345678]', title: 'PRIVATE NAME', body: 'PRIVATE ADDRESS AND PHONE', attempts: 1, ticket_id: null, stage: 'SEND' };
const now = Date.parse('2026-12-01T12:00:00Z');
function harness(postExpo: PushWorkerDependencies['postExpo'], revalidate = true) {
  const completions: PushCompletion[] = [];
  const requests: Array<{ endpoint: string; body: unknown }> = [];
  const deps: PushWorkerDependencies = { now: () => now, revalidate: async () => revalidate, complete: async (_job, completion) => { completions.push(completion); }, postExpo: async (endpoint, body) => { requests.push({ endpoint, body }); return postExpo(endpoint, body); } };
  return { completions, requests, deps };
}
test('push transport uses generic lock-screen text and only canonical opaque identifiers', () => {
  const payload = expoMessage(job);
  assert.equal(payload.channelId, 'urkuflash-deliveries');
  assert.deepEqual(payload.data, { notification_id: job.notification_id, user_id: job.user_id });
  assert.equal(JSON.stringify(payload).includes('PRIVATE'), false);
  assert.equal(JSON.stringify(payload).includes(job.request_id!), false);
});
test('revoked or expired targets are not sent and duplicate batch rows cannot cause two POSTs', async () => {
  const revoked = harness(async () => { throw new Error('must not send'); }, false);
  assert.equal((await processPushJobs([job], revoked.deps)).skipped, 1);
  assert.equal(revoked.requests.length, 0);
  const allowed = harness(async () => ({ status: 200, body: { data: { status: 'ok', id: 'ticket-1' } } }));
  const result = await processPushJobs([job, job], allowed.deps);
  assert.equal(allowed.requests.length, 1);
  assert.equal(result.skipped, 1);
  assert.deepEqual(allowed.completions, [{ status: 'TICKETED', ticketId: 'ticket-1' }]);
  assert.equal(result.receiptsAcceptedByProvider, 0);
});
test('ambiguous POST timeouts and HTTP5xx are terminal instead of blindly retrying', async () => {
  for (const post of [async () => { throw new Error('timeout after provider accepted POST'); }, async () => ({ status: 503, body: null }), async () => ({ status: 200, body: {} })]) {
    const h = harness(post);
    const result = await processPushJobs([job], h.deps);
    assert.equal(h.requests.length, 1);
    assert.deepEqual(h.completions, [{ status: 'FAILED', errorCode: 'ambiguous_delivery' }]);
    assert.equal(result.retries, 0);
  }
});
test('explicit rate rejection retries with bounded backoff and terminal limit', async () => {
  const h = harness(async () => ({ status: 429, body: {} }));
  await processPushJobs([job, { ...job, outbox_id: 'outbox-2', attempts: 8 }], h.deps);
  assert.deepEqual(h.completions[0], { status: 'RETRY', errorCode: 'ProviderRateLimit', retryAt: '2026-12-01T12:00:30.000Z' });
  assert.deepEqual(h.completions[1], { status: 'FAILED', errorCode: 'ProviderRateLimit' });
  assert.equal(Date.parse(retryTimestamp(now, 99)) - now, 3600000);
});
test('a saved ticket can only be checked, never resent, even without a current device token', async () => {
  const h = harness(async (endpoint) => { assert.equal(endpoint, 'getReceipts'); return { status: 200, body: { data: { 'ticket-1': { status: 'ok' } } } }; });
  const receiptJob = { ...job, stage: 'RECEIPT' as const, ticket_id: 'ticket-1', expo_push_token: null };
  const result = await processPushJobs([receiptJob], h.deps);
  assert.deepEqual(h.completions, [{ status: 'DELIVERED', ticketId: 'ticket-1' }]);
  assert.equal(result.receiptsAcceptedByProvider, 1);
  assert.equal(result.ticketsAccepted, 0);
  const inconsistent = harness(async () => { throw new Error('must never resend'); });
  await processPushJobs([{ ...job, ticket_id: 'already-persisted-ticket' }], inconsistent.deps);
  assert.equal(inconsistent.requests.length, 0);
  assert.deepEqual(inconsistent.completions, [{ status: 'TICKETED', ticketId: 'already-persisted-ticket' }]);
});
test('receipt timeout keeps the ticket, and DeviceNotRegistered reaches the backend revocation contract', async () => {
  const waiting = harness(async () => { throw new Error('receipt query timeout'); });
  await processPushJobs([{ ...job, stage: 'RECEIPT', ticket_id: 'ticket-1' }], waiting.deps);
  assert.deepEqual(waiting.completions, [{ status: 'TICKETED', ticketId: 'ticket-1', errorCode: 'ReceiptPending' }]);
  const stale = harness(async () => ({ status: 200, body: { data: { 'ticket-1': { status: 'error', details: { error: 'DeviceNotRegistered' } } } } }));
  await processPushJobs([{ ...job, stage: 'RECEIPT', ticket_id: 'ticket-1' }], stale.deps);
  assert.deepEqual(stale.completions, [{ status: 'FAILED', errorCode: 'DeviceNotRegistered' }]);
});
test('failed persistence never triggers an immediate second external send', async () => {
  const h = harness(async () => ({ status: 200, body: { data: { status: 'ok', id: 'ticket-1' } } }));
  h.deps.complete = async () => { throw new Error('database acknowledgement lost'); };
  const result = await processPushJobs([job], h.deps);
  assert.equal(h.requests.length, 1);
  assert.equal(result.persistenceFailures, 1);
  assert.equal(result.retries, 0);
});
