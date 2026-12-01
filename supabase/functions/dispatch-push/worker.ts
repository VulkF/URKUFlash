export interface PushJob {
  outbox_id: string;
  notification_id: string;
  user_id: string;
  request_id: string | null;
  expo_push_token: string | null;
  title: string;
  body: string;
  attempts: number;
  ticket_id: string | null;
  stage: 'SEND' | 'RECEIPT';
}
export type PushStatus = 'RETRY' | 'TICKETED' | 'DELIVERED' | 'FAILED';
export interface PushCompletion { status: PushStatus; ticketId?: string; errorCode?: string; retryAt?: string }
export interface PushWorkerDependencies {
  revalidate: (job: PushJob) => Promise<boolean>;
  complete: (job: PushJob, completion: PushCompletion) => Promise<void>;
  postExpo: (endpoint: 'send' | 'getReceipts', body: unknown) => Promise<{ status: number; body: unknown }>;
  now: () => number;
}
export interface PushWorkerResult { claimed: number; ticketsAccepted: number; receiptsAcceptedByProvider: number; retries: number; failed: number; skipped: number; persistenceFailures: number }

const expoTokenPattern = /^(?:ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{8,256}\]$/;
const transientErrors = new Set(['MessageRateExceeded']);
const providerErrors = new Set(['DeviceNotRegistered', 'MessageTooBig', 'MessageRateExceeded', 'MismatchSenderId', 'InvalidCredentials', 'UNAUTHORIZED']);
function object(value: unknown): Record<string, unknown> | null { return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null; }
function knownError(value: unknown): string { return typeof value === 'string' && providerErrors.has(value) ? value : 'ProviderRejected'; }
export function retryTimestamp(now: number, attempts: number): string { return new Date(now + Math.min(3600000, 30000 * 2 ** Math.min(7, Math.max(0, attempts - 1)))).toISOString(); }
function errorCompletion(code: string, job: PushJob, now: number): PushCompletion {
  return transientErrors.has(code) && job.attempts < 8 ? { status: 'RETRY', errorCode: code, retryAt: retryTimestamp(now, job.attempts) } : { status: 'FAILED', errorCode: code };
}
/** No recipient, title, body or URL comes from the function caller. Transport
 * content is deliberately generic even if canonical inbox wording evolves. */
export function expoMessage(job: PushJob): Record<string, unknown> {
  return { to: job.expo_push_token, title: 'URKUFlash', body: 'Tienes novedades en tu actividad. Abre la app para consultarlas.', data: { notification_id: job.notification_id, user_id: job.user_id }, channelId: 'urkuflash-deliveries', ttl: 300, priority: 'default' };
}
export async function processPushJobs(jobs: PushJob[], deps: PushWorkerDependencies): Promise<PushWorkerResult> {
  const result: PushWorkerResult = { claimed: jobs.length, ticketsAccepted: 0, receiptsAcceptedByProvider: 0, retries: 0, failed: 0, skipped: 0, persistenceFailures: 0 };
  const processed = new Set<string>();
  for (const job of jobs) {
    if (processed.has(job.outbox_id)) { result.skipped++; continue; }
    processed.add(job.outbox_id);
    try {
      if (!(await deps.revalidate(job))) { result.skipped++; continue; }
      let completion: PushCompletion;
      if (job.stage === 'SEND') {
        if (job.ticket_id) {
          // A persisted ticket is never sent again, even with inconsistent stage.
          completion = { status: 'TICKETED', ticketId: job.ticket_id };
        } else if (!job.expo_push_token || !expoTokenPattern.test(job.expo_push_token)) {
          completion = { status: 'FAILED', errorCode: 'InvalidPushToken' };
        } else {
          try {
            const response = await deps.postExpo('send', expoMessage(job));
            const envelope = object(response.body);
            const ticket = object(envelope?.data);
            if (response.status === 429) completion = job.attempts < 8 ? { status: 'RETRY', errorCode: 'ProviderRateLimit', retryAt: retryTimestamp(deps.now(), job.attempts) } : { status: 'FAILED', errorCode: 'ProviderRateLimit' };
            else if (response.status >= 500 || (response.status >= 200 && response.status < 300 && !ticket)) completion = { status: 'FAILED', errorCode: 'ambiguous_delivery' };
            else if (response.status < 200 || response.status >= 300) completion = { status: 'FAILED', errorCode: response.status === 401 || response.status === 403 ? 'InvalidCredentials' : 'ProviderRequestRejected' };
            else if (ticket?.status === 'ok' && typeof ticket.id === 'string' && ticket.id.length > 0 && ticket.id.length <= 200) completion = { status: 'TICKETED', ticketId: ticket.id };
            else if (ticket?.status === 'error') completion = errorCompletion(knownError(object(ticket.details)?.error), job, deps.now());
            else completion = { status: 'FAILED', errorCode: 'ambiguous_delivery' };
          } catch {
            // A timeout/network error cannot tell whether Expo already queued
            // the POST. Prefer a missed push over retrying an uncertain send.
            completion = { status: 'FAILED', errorCode: 'ambiguous_delivery' };
          }
        }
      } else if (!job.ticket_id) {
        completion = { status: 'FAILED', errorCode: 'MissingTicket' };
      } else {
        try {
          const response = await deps.postExpo('getReceipts', { ids: [job.ticket_id] });
          const receipt = object(object(object(response.body)?.data)?.[job.ticket_id]);
          if (response.status === 429 || response.status >= 500 || (response.status >= 200 && response.status < 300 && !receipt)) completion = job.attempts < 8 ? { status: 'TICKETED', ticketId: job.ticket_id, errorCode: 'ReceiptPending' } : { status: 'FAILED', errorCode: 'ReceiptUnavailable' };
          else if (response.status < 200 || response.status >= 300) completion = { status: 'FAILED', errorCode: 'ReceiptRequestRejected' };
          else if (receipt?.status === 'ok') completion = { status: 'DELIVERED', ticketId: job.ticket_id };
          else if (receipt?.status === 'error') completion = errorCompletion(knownError(object(receipt.details)?.error), job, deps.now());
          else completion = { status: 'TICKETED', ticketId: job.ticket_id, errorCode: 'ReceiptPending' };
        } catch {
          // Repeating a receipt query is safe: it does not send a new push.
          completion = job.attempts < 8 ? { status: 'TICKETED', ticketId: job.ticket_id, errorCode: 'ReceiptPending' } : { status: 'FAILED', errorCode: 'ReceiptUnavailable' };
        }
        // A provider receipt error is terminal for this message; do not turn a
        // ticketed message back into SEND and risk duplicate transport.
        if (completion.status === 'RETRY') completion = { status: 'FAILED', ticketId: job.ticket_id, errorCode: completion.errorCode };
      }
      await deps.complete(job, completion);
      if (completion.status === 'TICKETED') result.ticketsAccepted++;
      else if (completion.status === 'DELIVERED') result.receiptsAcceptedByProvider++;
      else if (completion.status === 'RETRY') result.retries++;
      else result.failed++;
    } catch {
      // A missing persistence acknowledgement must not cause an immediate
      // second external POST. Expired SEND leases are closed as ambiguous by SQL.
      result.persistenceFailures++;
    }
  }
  return result;
}
