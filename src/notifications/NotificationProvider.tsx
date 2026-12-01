import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState, Platform } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { useCapabilities } from '../context/CapabilitiesContext';
import { getErrorMessage } from '../domain/errors';
import { supabase } from '../services/supabase';
import { isNotificationSchemaMissing, notificationRoute, notificationSchemaMessage, readNotificationTarget } from './domain';
import { allowRemotePushRegistration, beginNotificationSession, clearPresentedNotifications, ensureNotificationChannel, hasRemotePushProject, localAlertsOptedIn, notificationNative, notificationPermission, presentForegroundNotification, registerRemotePush, requestNotificationPermission, retryPendingPushRevocation, setLocalAlertsOptIn, setNotificationRuntime, unregisterRemotePush, updateAppBadge } from './native';
import { notificationRepository } from './repository';
import type { NotificationPreferences, NotificationTarget, UserNotification } from './types';

interface NotificationState {
  notifications: UserNotification[];
  unreadCount: number;
  preferences: NotificationPreferences | null;
  loading: boolean;
  available: boolean;
  error: string | null;
  localAlertsEnabled: boolean;
  permissionGranted: boolean;
  remoteAvailable: boolean;
  remoteMessage: string;
  hasMore: boolean;
  refresh: () => Promise<void>;
  loadMore: () => void;
  markAllRead: () => Promise<void>;
  openNotification: (id: string) => Promise<void>;
  setInAppEnabled: (enabled: boolean) => Promise<void>;
  setLocalEnabled: (enabled: boolean) => Promise<void>;
  setPushEnabled: (enabled: boolean) => Promise<void>;
}
const NotificationContext = createContext<NotificationState | undefined>(undefined);
export function NotificationProvider({ children }: PropsWithChildren) {
  const { account } = useAuth();
  // Remount account-owned state on an identity change. Previous account rows
  // can never render while an effect is still waiting to clear its state.
  return <NotificationStateProvider key={account?.profile.id ?? 'signed-out'}>{children}</NotificationStateProvider>;
}
function NotificationStateProvider({ children }: PropsWithChildren) {
  const { account, session } = useAuth();
  const capabilities = useCapabilities();
  const userId = account?.profile.id;
  const enabled = Boolean(userId && session && capabilities.notifications);
  const currentUser = useRef(userId);
  const currentEnabled = useRef(enabled);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [schemaAvailable, setSchemaAvailable] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [localAlertsEnabled, setLocalAlertsEnabled] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [pushBackendReady, setPushBackendReady] = useState(false);
  const [limit, setLimit] = useState(50);
  const [remoteError, setRemoteError] = useState('');
  const sequence = useRef(0);
  const received = useRef<Set<string> | null>(null);
  const newestEventTime = useRef(Number.NEGATIVE_INFINITY);
  const pendingTarget = useRef<NotificationTarget | null>(null);
  const tokenRenewal = useRef({ at: 0, busy: false });

  const refresh = useCallback(async () => {
    if (!enabled || !userId) return;
    const request = ++sequence.current;
    try {
      const [rows, count, prefs, pushReady] = await Promise.all([notificationRepository.list(userId, limit), notificationRepository.unreadCount(userId), notificationRepository.preferences(userId), notificationRepository.pushCapability().catch(() => false)]);
      if (currentUser.current !== userId || !currentEnabled.current || sequence.current !== request) return;
      const [optIn, permitted] = await Promise.all([localAlertsOptedIn(userId).catch(() => false), notificationPermission().catch(() => false)]);
      if (currentUser.current !== userId || !currentEnabled.current || sequence.current !== request) return;
      const newRows = received.current ? rows.filter((item) => !received.current!.has(item.id) && !item.read_at && Date.parse(item.created_at) >= newestEventTime.current) : [];
      if (!received.current) received.current = new Set();
      // Loading an older page is not a new event and must never replay an OS alert.
      newestEventTime.current = Math.max(newestEventTime.current, ...rows.map((item) => Date.parse(item.created_at)).filter(Number.isFinite));
      rows.forEach((item) => received.current!.add(item.id));
      while (received.current.size > 1000) received.current.delete(received.current.values().next().value!);
      setNotifications(rows); setUnreadCount(count); setPreferences(prefs); setSchemaAvailable(true); setError(null);
      setLocalAlertsEnabled(optIn); setPermissionGranted(permitted); setPushBackendReady(pushReady);
      setNotificationRuntime(userId, prefs.in_app_enabled && optIn && permitted);
      void updateAppBadge(prefs.in_app_enabled ? count : 0);
      if (prefs.in_app_enabled && optIn && permitted) {
        // Initial hydration never presents historical alerts. Subsequent events
        // are deduplicated by canonical notification id, including push echoes.
        void ensureNotificationChannel().then(async () => {
          for (const item of newRows.slice(0, 3).reverse()) await presentForegroundNotification(item);
        }).catch(() => undefined);
      }
      if (prefs.push_enabled && pushReady && hasRemotePushProject() && permitted && AppState.currentState === 'active' && !tokenRenewal.current.busy && Date.now() - tokenRenewal.current.at > 300000) {
        tokenRenewal.current.busy = true;
        void registerRemotePush(userId).then(() => { if (currentUser.current === userId) { tokenRenewal.current.at = Date.now(); setRemoteError(''); } }).catch(() => { if (currentUser.current === userId) setRemoteError('No se pudieron renovar los avisos de este teléfono. La bandeja sigue disponible.'); }).finally(() => { tokenRenewal.current.busy = false; });
      }
    } catch (cause) {
      if (currentUser.current !== userId || sequence.current !== request) return;
      if (isNotificationSchemaMissing(cause)) { setSchemaAvailable(false); setError(notificationSchemaMessage); setNotificationRuntime(userId, false); }
      else setError(getErrorMessage(cause));
    } finally { if (currentUser.current === userId && sequence.current === request) setLoading(false); }
  }, [enabled, limit, userId]);

  useEffect(() => {
    currentUser.current = userId;
    if (userId) beginNotificationSession(userId);
    else setNotificationRuntime(null, false);
    void clearPresentedNotifications();
    if (userId) void retryPendingPushRevocation(userId).catch(() => undefined);
    return () => { currentUser.current = undefined; setNotificationRuntime(null, false); };
  }, [userId]);
  useEffect(() => { currentEnabled.current = enabled; if (!enabled) { setNotificationRuntime(userId ?? null, false); void updateAppBadge(0); } }, [enabled, userId]);
  useEffect(() => {
    if (!enabled || !userId) return;
    // Start the external read after commit rather than cascading state updates
    // synchronously from an effect. Poll/realtime/focus use the same read.
    const initialRead = setTimeout(() => { void refresh(); }, 0);
    const timer = setInterval(() => { if (AppState.currentState === 'active' && schemaAvailable) void refresh(); }, 15000);
    const stateListener = AppState.addEventListener('change', (state) => { if (state === 'active') void refresh(); });
    const channel = supabase.channel(`notifications:${userId}`).on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, () => { if (AppState.currentState === 'active') void refresh(); }).subscribe();
    return () => { clearTimeout(initialRead); clearInterval(timer); stateListener.remove(); void supabase.removeChannel(channel); };
  }, [enabled, userId, refresh, schemaAvailable]);

  const openNotification = useCallback(async (id: string) => {
    if (!userId || !enabled) return;
    const row = notifications.find((item) => item.id === id) ?? await notificationRepository.get(id, userId);
    if (currentUser.current !== userId || !row) return;
    const route = notificationRoute(row, userId);
    if (!route) return;
    try { await notificationRepository.markRead(userId, [row.id]); }
    catch (cause) { if (currentUser.current === userId) setError(getErrorMessage(cause)); }
    if (currentUser.current === userId) { router.push(route); void refresh(); }
  }, [enabled, notifications, refresh, userId]);
  const refreshRef = useRef(refresh);
  const openRef = useRef(openNotification);
  const enabledRef = useRef(enabled);
  useEffect(() => { refreshRef.current = refresh; openRef.current = openNotification; enabledRef.current = enabled; }, [enabled, openNotification, refresh]);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const onResponse = (data: unknown) => {
      const target = readNotificationTarget(data);
      pendingTarget.current = target;
      if (enabledRef.current && target && target.userId === currentUser.current) { pendingTarget.current = null; void openRef.current(target.notificationId).catch(() => undefined); }
      void notificationNative.clearLastResponse().catch(() => undefined);
    };
    void notificationNative.getLastResponse().then((response) => { if (response) onResponse(response.notification.request.content.data); }).catch(() => undefined);
    const responseSubscription = notificationNative.addResponseListener((response) => { onResponse(response.notification.request.content.data); });
    const receivedSubscription = notificationNative.addReceivedListener(() => { if (AppState.currentState === 'active') void refreshRef.current(); });
    const tokenSubscription = notificationNative.addTokenListener(() => { tokenRenewal.current.at = 0; void refreshRef.current(); });
    return () => { responseSubscription.remove(); receivedSubscription.remove(); tokenSubscription.remove(); };
  }, []);
  useEffect(() => {
    if (!enabled || !userId || !pendingTarget.current) return;
    const target = pendingTarget.current;
    pendingTarget.current = null;
    if (target.userId === userId) void openNotification(target.notificationId).catch(() => setError('No se pudo abrir el aviso. Actualiza la bandeja e inténtalo de nuevo.'));
  }, [enabled, openNotification, userId]);

  async function updatePreferences(next: Pick<NotificationPreferences, 'in_app_enabled' | 'push_enabled'>) {
    if (!userId || !enabled || !schemaAvailable) throw new Error(notificationSchemaMessage);
    if (currentUser.current !== userId || !currentEnabled.current) throw new Error('La sesión cambió. Vuelve a intentarlo.');
    await notificationRepository.updatePreferences(userId, next);
    if (currentUser.current === userId) await refresh();
  }
  async function setInAppEnabled(value: boolean) {
    await updatePreferences({ in_app_enabled: value, push_enabled: preferences?.push_enabled ?? false });
    if (currentUser.current !== userId) return;
    if (!value) { setNotificationRuntime(userId ?? null, false); await clearPresentedNotifications(); }
  }
  async function setLocalEnabled(value: boolean) {
    if (!userId || !enabled) throw new Error(notificationSchemaMessage);
    const optedIn = await setLocalAlertsOptIn(userId, value);
    if (currentUser.current !== userId) return;
    setLocalAlertsEnabled(optedIn); setPermissionGranted(await notificationPermission());
    setNotificationRuntime(userId, optedIn && (preferences?.in_app_enabled ?? true));
    if (value && !optedIn) throw new Error('Android no concedió el permiso. Puedes habilitar las notificaciones en los ajustes del teléfono; la bandeja sigue funcionando.');
  }
  async function setPushEnabled(value: boolean) {
    if (!userId || !enabled) throw new Error(notificationSchemaMessage);
    if (value && !(pushBackendReady && hasRemotePushProject())) throw new Error('Los avisos con la app cerrada aún no están disponibles en esta beta. Puedes seguir usando la bandeja.');
    if (value) {
      if (!(await notificationPermission())) {
        const granted = await requestNotificationPermission();
        if (currentUser.current === userId) setPermissionGranted(granted);
        if (!granted) throw new Error('Android no concedió el permiso para mostrar avisos. La bandeja sigue disponible.');
      }
      await updatePreferences({ in_app_enabled: preferences?.in_app_enabled ?? true, push_enabled: true });
      if (currentUser.current !== userId) return;
      allowRemotePushRegistration(userId);
      try { await registerRemotePush(userId); tokenRenewal.current.at = Date.now(); setRemoteError(''); }
      catch { await updatePreferences({ in_app_enabled: preferences?.in_app_enabled ?? true, push_enabled: false }).catch(() => undefined); throw new Error('No se pudieron activar los avisos en este teléfono. Vuelve a intentarlo más tarde.'); }
    } else {
      await updatePreferences({ in_app_enabled: preferences?.in_app_enabled ?? true, push_enabled: false });
      if (currentUser.current !== userId) return;
      await unregisterRemotePush(userId);
      if (currentUser.current === userId) await clearPresentedNotifications();
    }
  }
  async function markAllRead() { if (enabled && userId && currentUser.current === userId) { await notificationRepository.markRead(userId); await refresh(); } }
  const available = enabled && schemaAvailable;
  const remoteAvailable = available && pushBackendReady && hasRemotePushProject();
  const remoteMessage = remoteError || (remoteAvailable ? 'En esta beta, los avisos con la app cerrada permanecen activos hasta 15 minutos. Vuelve a abrir URKUFlash para reactivarlos.' : 'Los avisos con la app cerrada no están disponibles en esta beta. La bandeja y los avisos mientras usas la app son independientes.');
  return <NotificationContext.Provider value={{ notifications: enabled ? notifications : [], unreadCount: enabled && preferences?.in_app_enabled ? unreadCount : 0, preferences: enabled ? preferences : null, loading: enabled && loading, available, error: error ?? (!capabilities.loading && userId && !capabilities.notifications ? notificationSchemaMessage : null), localAlertsEnabled, permissionGranted, remoteAvailable, remoteMessage, hasMore: notifications.length >= limit && limit < 500, refresh, loadMore: () => setLimit((value) => Math.min(500, value + 50)), markAllRead, openNotification, setInAppEnabled, setLocalEnabled, setPushEnabled }}>{children}</NotificationContext.Provider>;
}
export function useNotifications(): NotificationState {
  const value = useContext(NotificationContext);
  if (!value) throw new Error('NotificationProvider is required');
  return value;
}
