import { test } from 'node:test';
import assert from 'node:assert/strict';

test('Edge dispatcher authenticates before database access and stays inert until explicitly enabled', async () => {
  const host = globalThis as typeof globalThis & { Deno?: unknown };
  const previousDeno = host.Deno;
  const originalFetch = globalThis.fetch;
  const environment = new Map<string, string>();
  let handler: ((request: Request) => Promise<Response>) | undefined;
  let networkCalls = 0;
  host.Deno = { env: { get: (name: string) => environment.get(name) }, serve: (callback: typeof handler) => { handler = callback; } };
  globalThis.fetch = async () => { networkCalls++; throw new Error('Unexpected external access in dispatcher auth test'); };
  try {
    await import('../supabase/functions/dispatch-push/index.ts');
    assert.ok(handler);
    const invoke = (method = 'POST', secret?: string) => handler!(new Request('https://example.test/functions/v1/dispatch-push', { method, headers: secret ? { 'x-urkuflash-dispatch-secret': secret } : {} }));
    assert.equal((await invoke('GET')).status, 405);
    assert.equal((await invoke()).status, 503);
    const secret = 'test-only-dispatch-secret-0123456789abcdef';
    environment.set('PUSH_DISPATCH_SECRET', secret);
    assert.equal((await invoke()).status, 401);
    assert.equal((await invoke('POST', 'wrong-secret')).status, 401);
    assert.equal((await invoke('POST', 'x'.repeat(1025))).status, 401);
    const disabled = await invoke('POST', secret);
    assert.equal(disabled.status, 503);
    assert.deepEqual(await disabled.json(), { error: 'push_transport_disabled' });
    environment.set('PUSH_DELIVERY_ENABLED', 'true');
    const incomplete = await invoke('POST', secret);
    assert.equal(incomplete.status, 503);
    assert.deepEqual(await incomplete.json(), { error: 'push_not_configured' });
    assert.equal(networkCalls, 0, 'No Auth database, provider, event or token is contacted for unauthorized/unconfigured invocations');
  } finally {
    globalThis.fetch = originalFetch;
    if (previousDeno === undefined) delete host.Deno; else host.Deno = previousDeno;
  }
});
