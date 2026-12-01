import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { isNotificationUuid, readNotificationTarget } from './domain';
import { notificationRepository } from './repository';
import type { UserNotification } from './types';

export const notificationChannelId = 'urkuflash-deliveries';
const installationKey = 'urkuflash.push.installation';
const ownerKey = (userId: string) => `urkuflash.push.owner.${userId}`;
const pendingRevocationKey = (userId: string) => `urkuflash.push.pending-revocation.${userId}`;
const optInKey = (userId: string) => `urkuflash.notifications.local.${userId}`;
let installationPromise: Promise<string> | null = null;
let runtime = { userId: null as string | null, alertsEnabled: false };
let runtimeGeneration = 0;
const presented = new Set<string>();
const queued = new Set<string>();
const suspendedLocalUsers = new Set<string>();
const suspendedPushUsers = new Set<string>();

if (Platform.OS === 'android') {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const target = readNotificationTarget(notification.request.content.data);
      const allowed = Boolean(runtime.alertsEnabled && runtime.userId && target?.userId === runtime.userId && AppState.currentState === 'active' && !presented.has(target.notificationId));
      if (allowed && target) {
        presented.add(target.notificationId);
        if (presented.size > 500) presented.delete(presented.values().next().value!);
      }
      return { shouldShowBanner: allowed, shouldShowList: allowed, shouldPlaySound: false, shouldSetBadge: false };
    },
  });
}

export function setNotificationRuntime(userId: string | null, alertsEnabled = false): void {
  if (runtime.userId !== userId) { runtimeGeneration++; presented.clear(); queued.clear(); }
  runtime = { userId, alertsEnabled: alertsEnabled && Boolean(userId && !suspendedLocalUsers.has(userId)) };
}
/** Only the identity-keyed provider lifecycle begins a new authenticated
 * notification scope. A late refresh from the old scope cannot resume logout. */
export function beginNotificationSession(userId: string): void {
  suspendedLocalUsers.delete(userId); suspendedPushUsers.delete(userId);
  setNotificationRuntime(userId, false);
}
export function allowRemotePushRegistration(userId: string): void {
  if (runtime.userId !== userId) throw new Error('La sesión cambió. Vuelve a activar los avisos.');
  suspendedPushUsers.delete(userId);
}
export function hasRemotePushProject(): boolean {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  return Platform.OS === 'android' && Device.isDevice && isNotificationUuid(projectId) && Constants.expoConfig?.extra?.push?.firebaseConfigured === true;
}
export async function ensureNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(notificationChannelId, { name: 'Actividad de entregas', importance: AndroidImportance.DEFAULT, enableVibrate: false, sound: null, showBadge: true, lockscreenVisibility: AndroidNotificationVisibility.PRIVATE });
}
export async function notificationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  return (await Notifications.getPermissionsAsync()).granted;
}
export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  await ensureNotificationChannel();
  const permission = await Notifications.getPermissionsAsync();
  return permission.granted || (permission.canAskAgain && (await Notifications.requestPermissionsAsync()).granted);
}
export async function localAlertsOptedIn(userId: string): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  return (await SecureStore.getItemAsync(optInKey(userId))) === 'true';
}
export async function setLocalAlertsOptIn(userId: string, enabled: boolean): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const generation = runtimeGeneration;
  let granted = false;
  if (enabled) {
    granted = await requestNotificationPermission();
  }
  await SecureStore.setItemAsync(optInKey(userId), String(enabled && granted));
  if (enabled && granted && runtime.userId === userId && generation === runtimeGeneration) suspendedLocalUsers.delete(userId);
  if (!enabled && runtime.userId === userId && generation === runtimeGeneration) { setNotificationRuntime(userId, false); await clearPresentedNotifications(); }
  return enabled && granted;
}
export async function updateAppBadge(count: number): Promise<void> {
  const safeCount = runtime.userId && !suspendedLocalUsers.has(runtime.userId) ? Math.max(0, Math.trunc(count)) : 0;
  if (Platform.OS === 'android') await Notifications.setBadgeCountAsync(safeCount).catch(() => false);
}
export async function clearPresentedNotifications(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Promise.allSettled([Notifications.dismissAllNotificationsAsync(), Notifications.cancelAllScheduledNotificationsAsync(), Notifications.setBadgeCountAsync(0)]);
}
export async function presentForegroundNotification(notification: UserNotification): Promise<void> {
  if (Platform.OS !== 'android' || runtime.userId !== notification.user_id || !runtime.alertsEnabled || AppState.currentState !== 'active' || notification.read_at || presented.has(notification.id) || queued.has(notification.id)) return;
  queued.add(notification.id);
  try {
    await Notifications.scheduleNotificationAsync({ identifier: `urkuflash-${notification.id}`, content: { title: notification.title, body: notification.body, data: { notification_id: notification.id, user_id: notification.user_id }, sound: false, autoDismiss: true }, trigger: { channelId: notificationChannelId } });
  } finally { queued.delete(notification.id); }
}
async function installationId(): Promise<string> {
  if (!installationPromise) installationPromise = (async () => {
    const saved = await SecureStore.getItemAsync(installationKey);
    if (isNotificationUuid(saved)) return saved;
    const id = Crypto.randomUUID();
    await SecureStore.setItemAsync(installationKey, id);
    return id;
  })().catch((error) => { installationPromise = null; throw error; });
  return installationPromise;
}
export async function registerRemotePush(userId: string): Promise<void> {
  if (suspendedPushUsers.has(userId)) throw new Error('Vuelve a activar los avisos de este teléfono para recibir novedades.');
  if (!hasRemotePushProject()) throw new Error('Los avisos con la app cerrada aún no están disponibles. Puedes usar tu bandeja de notificaciones.');
  if (runtime.userId !== userId) throw new Error('La sesión cambió. Vuelve a activar los avisos.');
  const generation = runtimeGeneration;
  await ensureNotificationChannel();
  if (!(await notificationPermission())) throw new Error('Permite las notificaciones de URKUFlash en los ajustes de Android.');
  if (runtime.userId !== userId || generation !== runtimeGeneration) throw new Error('La sesión cambió. Vuelve a activar los avisos.');
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  if (runtime.userId !== userId || generation !== runtimeGeneration) throw new Error('La sesión cambió. Vuelve a activar los avisos.');
  const id = await installationId();
  if (runtime.userId !== userId || generation !== runtimeGeneration) throw new Error('La sesión cambió. Vuelve a activar los avisos.');
  await notificationRepository.registerDevice(userId, id, token);
  if (runtime.userId === userId && generation === runtimeGeneration) {
    await SecureStore.setItemAsync(ownerKey(userId), userId);
    await SecureStore.deleteItemAsync(pendingRevocationKey(userId));
  }
}
export async function unregisterRemotePush(userId: string, signal?: AbortSignal): Promise<void> {
  if (Platform.OS !== 'android' || (await SecureStore.getItemAsync(ownerKey(userId))) !== userId) return;
  const id = await installationId();
  await notificationRepository.unregisterDevice(userId, id, signal);
  await SecureStore.deleteItemAsync(ownerKey(userId));
  await SecureStore.deleteItemAsync(pendingRevocationKey(userId));
}
/** Called before Auth logout. Network failure never blocks the Auth attempt;
 * Auth itself may still fail offline and keep the session. A server
 * lease (15 minutes) and Auth session checks bound offline revocation delay. */
export async function prepareNotificationSignOut(userId: string): Promise<{ revocationPending: boolean }> {
  suspendedLocalUsers.add(userId); suspendedPushUsers.add(userId);
  setNotificationRuntime(null, false);
  let revocationPending = false;
  if (Platform.OS === 'android') {
    await SecureStore.setItemAsync(optInKey(userId), 'false').catch(() => undefined);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try { await unregisterRemotePush(userId, controller.signal); }
    catch {
      revocationPending = true;
      // Store only the identity, never a token or an Auth credential.
      await SecureStore.setItemAsync(pendingRevocationKey(userId), userId).catch(() => undefined);
    } finally { clearTimeout(timer); }
  }
  await clearPresentedNotifications();
  if (Platform.OS === 'android') await Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
  return { revocationPending };
}
/** A failed offline revocation is retried only with that same authenticated
 * identity. Another identity will atomically take ownership when registering. */
export async function retryPendingPushRevocation(userId: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  if ((await SecureStore.getItemAsync(pendingRevocationKey(userId))) === userId) await unregisterRemotePush(userId);
}

export const notificationNative = { addResponseListener: Notifications.addNotificationResponseReceivedListener, addReceivedListener: Notifications.addNotificationReceivedListener, addTokenListener: Notifications.addPushTokenListener, getLastResponse: Notifications.getLastNotificationResponseAsync, clearLastResponse: Notifications.clearLastNotificationResponseAsync };
