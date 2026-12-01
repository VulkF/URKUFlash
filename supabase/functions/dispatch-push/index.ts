import { processPushJobs, type PushCompletion, type PushJob } from './worker.ts';

type EdgeEnvironment = { get: (name: string) => string | undefined };
const edge = globalThis as unknown as { Deno: { env: EdgeEnvironment; serve: (handler: (request: Request) => Promise<Response>) => void } };
function json(status: number, payload: Record<string, unknown>): Response { return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }); }
async function secretMatches(received: string | null, expected: string): Promise<boolean> {
  if (!received || received.length > 1024) return false;
  const encoder = new TextEncoder();
  const [left, right] = await Promise.all([crypto.subtle.digest('SHA-256', encoder.encode(received)), crypto.subtle.digest('SHA-256', encoder.encode(expected))]);
  const a = new Uint8Array(left); const b = new Uint8Array(right);
  let difference = 0;
  for (let index = 0; index < a.length; index++) difference |= a[index] ^ b[index];
  return difference === 0;
}
async function fetchJson(url: string, headers: Record<string, string>, body: unknown): Promise<{ status: number; body: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal });
    // Never log an Expo error body: it may include a device push token.
    let parsed: unknown = null;
    try { parsed = await response.json(); } catch { /* Worker handles uncertain acknowledgements. */ }
    return { status: response.status, body: parsed };
  } finally { clearTimeout(timer); }
}

edge.Deno.serve(async (request) => {
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  const dispatchSecret = edge.Deno.env.get('PUSH_DISPATCH_SECRET');
  if (!dispatchSecret || dispatchSecret.length < 32) return json(503, { error: 'push_not_configured' });
  if (!(await secretMatches(request.headers.get('x-urkuflash-dispatch-secret'), dispatchSecret))) return json(401, { error: 'unauthorized' });
  // The function remains inert until the owner configures FCM/Expo and then
  // explicitly enables the server transport. No build or deployment enables it.
  if (edge.Deno.env.get('PUSH_DELIVERY_ENABLED') !== 'true') return json(503, { error: 'push_transport_disabled' });
  const supabaseUrl = edge.Deno.env.get('SUPABASE_URL');
  const serviceKey = edge.Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) return json(503, { error: 'push_not_configured' });
  let base: URL;
  try { base = new URL(supabaseUrl); if (base.protocol !== 'https:') throw new Error(); } catch { return json(503, { error: 'push_not_configured' }); }
  const workerId = crypto.randomUUID();
  const rpcHeaders = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
  const expoToken = edge.Deno.env.get('EXPO_ACCESS_TOKEN');
  const expoHeaders: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json', ...(expoToken ? { Authorization: `Bearer ${expoToken}` } : {}) };
  async function rpc<T>(name: string, params: Record<string, unknown>): Promise<T> {
    const response = await fetchJson(new URL(`/rest/v1/rpc/${name}`, base).toString(), rpcHeaders, params);
    if (response.status < 200 || response.status >= 300) throw new Error('rpc_failed');
    return response.body as T;
  }
  try {
    // Caller input is deliberately ignored: no custom recipient/event/payload.
    const jobs = await rpc<PushJob[]>('claim_push_batch', { p_worker_id: workerId, p_limit: 5, p_lease_seconds: 120 });
    const result = await processPushJobs(jobs, {
      now: Date.now,
      revalidate: (job) => rpc<boolean>('revalidate_push_target', { p_outbox_id: job.outbox_id, p_worker_id: workerId }),
      complete: (job: PushJob, completion: PushCompletion) => rpc<void>('complete_push_attempt', { p_outbox_id: job.outbox_id, p_worker_id: workerId, p_status: completion.status, p_ticket_id: completion.ticketId ?? null, p_error_code: completion.errorCode ?? null, p_retry_at: completion.retryAt ?? null }),
      postExpo: (endpoint, body) => fetchJson(`https://exp.host/--/api/v2/push/${endpoint}`, expoHeaders, body),
    });
    return json(200, { ...result, physicalDeliveryVerified: false });
  } catch { return json(503, { error: 'push_dispatch_unavailable' }); }
});
