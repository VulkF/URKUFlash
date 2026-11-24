import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createRequestWithTimeout, RequestTimeoutError, type RequestDiagnostic } from '../src/services/request.ts';
import { getErrorMessage } from '../src/domain/errors.ts';

function fakeTimers() {
  let next = 0;
  const pending = new Map<number, () => void>();
  const scheduled: number[] = [];
  let cleared = 0;
  return {
    scheduled, pending,
    get cleared() { return cleared; },
    setTimer(callback: () => void, delay: number) { const handle = ++next; scheduled.push(delay); pending.set(handle, callback); return handle; },
    clearTimer(handle: unknown) { cleared++; pending.delete(handle as number); },
    fire() { const callback = pending.values().next().value; assert.ok(callback, 'there must be a scheduled deadline'); callback(); },
  };
}
const turn = () => new Promise<void>((resolve) => setImmediate(resolve));

test('Auth gets 60s and preserves HTTP 500, original Response, body and safe diagnostics', async () => {
  const timers = fakeTimers(); const diagnostics: RequestDiagnostic[] = []; let calls = 0;
  const payload = { code: 'unexpected_failure', msg: 'Error sending confirmation email' };
  const response = new Response(JSON.stringify(payload), { status: 500, headers: { 'content-type': 'application/json', 'sb-request-id': '00000000-0000-4000-8000-000000000001' } });
  const request = createRequestWithTimeout({ ...timers, fetcher: async () => { calls++; return response; }, onDiagnostic: (event) => diagnostics.push(event) });
  const result = await request('https://example.test/auth/v1/signup?redirect_to=private-token', { method: 'POST', headers: { Authorization: 'Bearer private-token' }, body: JSON.stringify({ email: 'private@example.test', password: 'not-a-real-password' }) });
  assert.equal(result, response); assert.equal(result.status, 500); assert.equal(result.ok, false); assert.equal(result.bodyUsed, false);
  assert.deepEqual(await result.json(), payload); assert.equal(calls, 1);
  assert.deepEqual(timers.scheduled, [60000]); assert.equal(timers.pending.size, 0); assert.equal(timers.cleared, 1);
  assert.equal(diagnostics.length, 1);
  assert.equal(diagnostics[0].service, 'auth'); assert.equal(diagnostics[0].operation, 'signup'); assert.equal(diagnostics[0].method, 'POST'); assert.equal(diagnostics[0].kind, 'http'); assert.equal(diagnostics[0].status, 500); assert.equal(diagnostics[0].requestId, '00000000-0000-4000-8000-000000000001');
  const logged = JSON.stringify(diagnostics);
  for (const secret of ['private-token', 'private@example.test', 'not-a-real-password', 'confirmation', 'example.test']) assert.equal(logged.includes(secret), false);
});

test('REST GET keeps its method, headers and 20s header deadline without buffering body', async () => {
  const timers = fakeTimers(); let capturedInput: unknown; let capturedInit: RequestInit | undefined;
  const stream = new ReadableStream<Uint8Array>();
  const response = new Response(stream, { headers: { 'content-type': 'application/json' } });
  const request = createRequestWithTimeout({ ...timers, fetcher: async (input, init) => { capturedInput = input; capturedInit = init; return response; }, onDiagnostic: () => {} });
  const input = new Request('https://example.test/rest/v1/delivery_requests', { headers: { 'x-test': 'preserved' } });
  const result = await request(input);
  assert.equal(result, response); assert.equal(result.bodyUsed, false); assert.equal(capturedInput, input);
  assert.equal(capturedInit?.method, undefined); assert.equal(input.method, 'GET'); assert.equal(input.headers.get('x-test'), 'preserved');
  assert.deepEqual(timers.scheduled, [20000]); assert.equal(timers.pending.size, 0);
  await result.body?.cancel();
});

test('deadline before headers aborts once, clears timer and never retries', async () => {
  const timers = fakeTimers(); const diagnostics: RequestDiagnostic[] = []; let calls = 0; let sentSignal: AbortSignal | null | undefined;
  const request = createRequestWithTimeout({ ...timers, fetcher: async (input, init) => {
    calls++; sentSignal = init?.signal;
    return new Promise<Response>((resolve, reject) => { sentSignal?.addEventListener('abort', () => reject(sentSignal?.reason), { once: true }); });
  }, onDiagnostic: (event) => diagnostics.push(event) });
  const pending = request('https://example.test/auth/v1/signup', { method: 'POST', body: '{}' });
  const rejected = assert.rejects(pending, RequestTimeoutError);
  timers.fire(); await rejected;
  assert.equal(calls, 1); assert.equal(sentSignal?.aborted, true); assert.equal(timers.pending.size, 0); assert.equal(timers.cleared, 1); assert.equal(diagnostics[0].kind, 'timeout');
});

test('Auth JSON deadline remains active while headers arrived but body is delayed', async () => {
  const timers = fakeTimers(); const diagnostics: RequestDiagnostic[] = []; let body: ReadableStreamDefaultController<Uint8Array>; let sentSignal: AbortSignal | null | undefined;
  const stream = new ReadableStream<Uint8Array>({ start(controller) { body = controller; } });
  const response = new Response(stream, { headers: { 'content-type': 'application/json; charset=UTF-8' } });
  const request = createRequestWithTimeout({ ...timers, fetcher: async (input, init) => {
    sentSignal = init?.signal;
    sentSignal?.addEventListener('abort', () => body.error(sentSignal?.reason), { once: true });
    return response;
  }, onDiagnostic: (event) => diagnostics.push(event) });
  const pending = request('https://example.test/auth/v1/signup', { method: 'POST' });
  const rejected = assert.rejects(pending, RequestTimeoutError);
  await turn(); assert.equal(timers.pending.size, 1); assert.equal(response.bodyUsed, false);
  timers.fire(); await rejected;
  assert.equal(sentSignal?.aborted, true); assert.equal(timers.pending.size, 0); assert.equal(diagnostics[0].kind, 'timeout'); assert.equal(diagnostics[0].status, 200);
});

test('Auth JSON can finish before deadline and its original body remains readable', async () => {
  const timers = fakeTimers(); let body: ReadableStreamDefaultController<Uint8Array>;
  const response = new Response(new ReadableStream<Uint8Array>({ start(controller) { body = controller; } }), { headers: { 'content-type': 'application/json' } });
  const request = createRequestWithTimeout({ ...timers, fetcher: async () => response, onDiagnostic: () => {} });
  const pending = request('https://example.test/auth/v1/user');
  await turn(); assert.equal(timers.pending.size, 1);
  body!.enqueue(new TextEncoder().encode('{"ok":true}')); body!.close();
  const result = await pending;
  assert.equal(result, response); assert.equal(result.bodyUsed, false); assert.deepEqual(await result.json(), { ok: true }); assert.equal(timers.pending.size, 0);
});

test('external AbortSignal from Request is preserved and its listener is removed', async () => {
  const timers = fakeTimers(); const external = new AbortController(); const reason = new Error('cancel navigation'); let sentSignal: AbortSignal | null | undefined;
  const input = new Request('https://example.test/rest/v1/delivery_requests', { signal: external.signal });
  const signal = input.signal;
  const add = signal.addEventListener.bind(signal); const remove = signal.removeEventListener.bind(signal); let added = 0; let removed = 0;
  signal.addEventListener = (...args: Parameters<typeof add>) => { added++; return add(...args); };
  signal.removeEventListener = (...args: Parameters<typeof remove>) => { removed++; return remove(...args); };
  const request = createRequestWithTimeout({ ...timers, fetcher: async (url, init) => { sentSignal = init?.signal; return new Promise<Response>((resolve, reject) => { sentSignal?.addEventListener('abort', () => reject(sentSignal?.reason), { once: true }); }); }, onDiagnostic: () => {} });
  const pending = request(input); const rejected = assert.rejects(pending, (error) => error === reason);
  external.abort(reason); await rejected;
  assert.equal(sentSignal?.aborted, true); assert.equal(sentSignal?.reason, reason); assert.equal(added, 1); assert.equal(removed, 1); assert.equal(timers.pending.size, 0);
});

test('already aborted signals do not send requests, while explicit init signal/null override Request signal', async () => {
  const timers = fakeTimers(); const external = new AbortController(); const reason = new Error('cancelled'); external.abort(reason); let calls = 0; let sentSignal: AbortSignal | null | undefined;
  const request = createRequestWithTimeout({ ...timers, fetcher: async (url, init) => { calls++; sentSignal = init?.signal; return new Response('{}'); }, onDiagnostic: () => {} });
  const input = new Request('https://example.test/rest/v1/delivery_requests', { signal: external.signal });
  await assert.rejects(request(input), (error) => error === reason); assert.equal(calls, 0); assert.equal(timers.pending.size, 0);
  await request(input, { signal: new AbortController().signal }); assert.equal(calls, 1); assert.equal(sentSignal?.aborted, false);
  await request(input, { signal: null }); assert.equal(calls, 2); assert.equal(sentSignal?.aborted, false); assert.equal(timers.pending.size, 0);
});

test('non-JSON Auth streaming responses are not buffered or replaced', async () => {
  const timers = fakeTimers(); const response = new Response(new ReadableStream<Uint8Array>(), { headers: { 'content-type': 'text/event-stream' } });
  const request = createRequestWithTimeout({ ...timers, fetcher: async () => response, onDiagnostic: () => {} });
  const result = await request('https://example.test/auth/v1/user');
  assert.equal(result, response); assert.equal(result.bodyUsed, false); assert.equal(timers.pending.size, 0); await result.body?.cancel();
});

test('mail HTTP 500 survives installed auth-js handling and is shown separately from network errors', async () => {
  const require = createRequire(import.meta.url);
  const { handleError } = require('../node_modules/@supabase/auth-js/dist/main/lib/fetch.js');
  for (const category of ['confirmation', 'recovery', 'magic link', 'invite']) {
    const response = new Response(JSON.stringify({ code: 'unexpected_failure', msg: `Error sending ${category} email` }), { status: 500, headers: { 'content-type': 'application/json' } });
    await assert.rejects(handleError(response), (error: { status: number; code?: string; message: string }) => {
      assert.equal(error.status, 500); assert.equal(error.code, undefined);
      const message = getErrorMessage(error);
      assert.match(message, /servicio de correo/); assert.equal(/SMTP|Supabase|configur/i.test(message), false);
      return true;
    });
  }
  assert.match(getErrorMessage(Object.assign(new Error('fetch failed'), { name: 'TimeoutError' })), /tardó demasiado/);
  assert.match(getErrorMessage(new Error('Fetch request has been canceled')), /se interrumpió/);
  assert.match(getErrorMessage(new Error('Fetch request has been cancelled')), /se interrumpió/);
  assert.match(getErrorMessage(new Error('fetch failed')), /conectar/);
  assert.match(getErrorMessage({ code: 'email_not_confirmed', message: 'server text changed' }), /Confirma tu correo/);
  assert.match(getErrorMessage({ code: 'email_address_not_authorized', message: 'server text changed' }), /servicio de correo/);
});
