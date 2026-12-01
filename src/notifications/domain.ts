import type { NotificationTarget, UserNotification } from './types';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function isNotificationUuid(value: unknown): value is string { return typeof value === 'string' && uuidPattern.test(value); }

/** A push payload is only an identifier. Read the canonical record under RLS
 * before navigating; never open a URL or trust a request id from the payload. */
export function readNotificationTarget(data: unknown): NotificationTarget | null {
  if (!data || typeof data !== 'object') return null;
  const payload = data as Record<string, unknown>;
  return isNotificationUuid(payload.notification_id) && isNotificationUuid(payload.user_id)
    ? { notificationId: payload.notification_id, userId: payload.user_id } : null;
}
export function notificationRoute(notification: UserNotification, userId: string): `/delivery/${string}` | '/notifications' | null {
  if (notification.user_id !== userId || !isNotificationUuid(notification.id)) return null;
  return isNotificationUuid(notification.request_id) ? `/delivery/${notification.request_id}` : '/notifications';
}
export function isNotificationSchemaMissing(error: unknown): boolean {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  return code === '42P01' || code === '42883' || code === 'PGRST202' || code === 'PGRST205';
}
export const notificationSchemaMessage = 'Los avisos de V1.3 aún no están habilitados. Puedes seguir gestionando tus entregas.';
export function unreadBadge(count: number): string { return count > 99 ? '99+' : String(Math.max(0, Math.trunc(count))); }
