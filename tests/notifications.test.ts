import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNotificationSchemaMissing, notificationRoute, readNotificationTarget, unreadBadge } from '../src/notifications/domain.ts';
import type { UserNotification } from '../src/notifications/types.ts';

const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const notificationId = '33333333-3333-4333-8333-333333333333';
const requestId = '44444444-4444-4444-8444-444444444444';
const notification: UserNotification = { id: notificationId, user_id: owner, type: 'COURIER_SELECTED', title: 'Solicitud asignada', body: 'Consulta tu actividad.', request_id: requestId, event_key: 'canonical-event', created_at: '2026-12-01T12:00:00Z', read_at: null };

test('notification navigation accepts only a canonical record owned by the current account', () => {
  assert.equal(notificationRoute(notification, owner), `/delivery/${requestId}`);
  assert.equal(notificationRoute(notification, other), null);
  assert.equal(notificationRoute({ ...notification, request_id: 'https://malicious.example/private' }, owner), '/notifications');
  assert.equal(notificationRoute({ ...notification, request_id: '../../auth/callback' }, owner), '/notifications');
  assert.equal(notificationRoute({ ...notification, id: 'bad-id' }, owner), null);
});
test('push payload provides an identity and notification id, never a trusted URL or request id', () => {
  assert.deepEqual(readNotificationTarget({ user_id: owner, notification_id: notificationId, request_id: other, url: 'https://malicious.example' }), { userId: owner, notificationId });
  assert.equal(readNotificationTarget({ notification_id: notificationId }), null);
  assert.equal(readNotificationTarget({ user_id: owner, notification_id: 'javascript:alert(1)' }), null);
  assert.equal(readNotificationTarget(null), null);
});
test('only missing V1.3 schema codes enable the compatibility fallback', () => {
  for (const code of ['42P01', '42883', 'PGRST202', 'PGRST205']) assert.equal(isNotificationSchemaMissing({ code }), true);
  for (const code of ['42501', 'PGRST301', '23505', 'request_timeout']) assert.equal(isNotificationSchemaMissing({ code }), false);
  assert.equal(unreadBadge(100), '99+');
  assert.equal(unreadBadge(0), '0');
  assert.equal(unreadBadge(-1), '0');
});
