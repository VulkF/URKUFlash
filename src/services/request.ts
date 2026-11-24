export type RequestDiagnostic = {
  service: 'auth' | 'rest' | 'other';
  operation: string;
  method: string;
  kind: 'http' | 'timeout' | 'cancelled' | 'network';
  durationMs: number;
  status?: number;
  requestId?: string;
};
type RequestOptions = {
  fetcher?: typeof fetch;
  authTimeoutMs?: number;
  dataTimeoutMs?: number;
  setTimer?: (callback: () => void, delayMs: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  now?: () => number;
  onDiagnostic?: (event: RequestDiagnostic) => void;
};
const authOperations = new Set(['signup', 'token', 'recover', 'resend', 'verify', 'user', 'logout', 'settings', 'health', 'authorize']);
const methods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

export class RequestTimeoutError extends Error {
  readonly code = 'request_timeout';
  constructor() {
    super('La conexión tardó demasiado. La operación puede haberse completado; comprueba su estado antes de repetirla.');
    this.name = 'TimeoutError';
  }
}
function describeRequest(input: string | Request | URL, init?: RequestInit) {
  let service: RequestDiagnostic['service'] = 'other';
  let operation = 'request';
  const rawUrl = typeof input === 'string' ? input : 'url' in input ? input.url : String(input);
  try {
    const path = new URL(rawUrl).pathname;
    if (path.startsWith('/auth/v1/')) {
      service = 'auth';
      const name = path.slice('/auth/v1/'.length).split('/')[0];
      operation = authOperations.has(name) ? name : 'other';
    } else if (path.startsWith('/rest/v1/')) {
      service = 'rest';
      operation = path.startsWith('/rest/v1/rpc/') ? 'rpc' : 'query';
    }
  } catch { /* Let fetch report invalid input; never log the raw URL. */ }
  const rawMethod = (init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase();
  return { service, operation, method: methods.has(rawMethod) ? rawMethod : 'OTHER' };
}
function safeRequestId(response: Response): string | undefined {
  const value = response.headers.get('sb-request-id') ?? response.headers.get('x-request-id');
  return value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : undefined;
}

/** No automatic retry: a timed-out registration may already exist on the server. */
export function createRequestWithTimeout(options: RequestOptions = {}): typeof fetch {
  const fetcher = options.fetcher ?? ((input, init) => fetch(input, init));
  const setTimer = options.setTimer ?? ((callback, delay) => setTimeout(callback, delay));
  const clearTimer = options.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const now = options.now ?? Date.now;
  const log = options.onDiagnostic ?? ((event) => console.warn('[URKUFlash request]', event));
  return async (input, init) => {
    const description = describeRequest(input, init);
    const startedAt = now();
    const controller = new AbortController();
    const inputSignal = typeof input === 'object' && 'signal' in input ? input.signal : undefined;
    // Explicit null opts out of a Request's signal, matching the Fetch API.
    const externalSignal = init?.signal === null ? undefined : init?.signal ?? inputSignal;
    let abortError: unknown;
    let abortKind: 'timeout' | 'cancelled' | undefined;
    let response: Response | undefined;
    let rejectAbort: (reason: unknown) => void = () => {};
    const aborted = new Promise<never>((_, reject) => { rejectAbort = reject; });
    const abort = (kind: 'timeout' | 'cancelled', reason: unknown) => {
      if (controller.signal.aborted) return;
      abortKind = kind; abortError = reason;
      controller.abort(reason); rejectAbort(reason);
    };
    const externalAbort = () => abort('cancelled', externalSignal?.reason ?? Object.assign(new Error('La solicitud fue cancelada.'), { name: 'AbortError' }));
    externalSignal?.addEventListener('abort', externalAbort, { once: true });
    if (externalSignal?.aborted) externalAbort();
    const timer = setTimer(() => abort('timeout', new RequestTimeoutError()), description.service === 'auth' ? options.authTimeoutMs ?? 60000 : options.dataTimeoutMs ?? 20000);
    const report = (kind: RequestDiagnostic['kind']) => {
      const event: RequestDiagnostic = { ...description, kind, durationMs: Math.max(0, Math.round(now() - startedAt)) };
      if (response) { event.status = response.status; const requestId = safeRequestId(response); if (requestId) event.requestId = requestId; }
      // Diagnostics are strictly allowlisted; never include URL, payload, error
      // message, email, password, Authorization or response body.
      try { log(event); } catch { /* Logging must not alter request results. */ }
    };
    try {
      const operation = async () => {
        if (controller.signal.aborted) throw abortError;
        response = await fetcher(input, { ...init, signal: controller.signal });
        const contentType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
        const isJson = contentType === 'application/json' || contentType?.endsWith('+json');
        if (description.service === 'auth' && description.operation !== 'other' && isJson && typeof response.clone === 'function') {
          // Expo SDK 58 FetchResponse.clone() tees the body and preserves the
          // original's metadata/bodyUsed. Read only the small Auth JSON copy,
          // so the deadline includes network body delivery without replacing
          // Response or consuming the body Supabase will parse. REST/files and
          // streaming/non-JSON Auth responses keep standard header deadlines.
          await response.clone().arrayBuffer();
        }
        return response;
      };
      const result = await Promise.race([operation(), aborted]);
      if (result.status >= 500) report('http');
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      report(abortKind ?? (/abort|cancelled|canceled/i.test(message) ? 'cancelled' : 'network'));
      throw abortKind ? abortError : error;
    } finally {
      clearTimer(timer);
      externalSignal?.removeEventListener('abort', externalAbort);
    }
  };
}

export const requestWithTimeout = createRequestWithTimeout();
