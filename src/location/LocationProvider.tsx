import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useCapabilities } from '../context/CapabilitiesContext';
import { getErrorMessage } from '../domain/errors';
import { locationRepository } from './locationRepository';
import { getCurrentLocation, getLocationPermission, permissionMessage, registerLocationSignOutStop, watchForegroundLocation } from './locationService';
import { startTrackingSession, type TrackingSubscription } from './trackingSession';
import type { LocationFix, LocationPermissionState, LocationPreferences } from './types';

interface LocationState {
  enabled: boolean;
  currentFix: LocationFix | null;
  permission: LocationPermissionState;
  preferences: LocationPreferences;
  applicationSharing: boolean;
  deliverySharing: boolean;
  tracking: boolean;
  activeRequestId: string | null;
  busy: boolean;
  error: string | null;
  refreshCurrentLocation: () => Promise<void>;
  setSharing: (kind: 'applications' | 'delivery', enabled: boolean) => Promise<void>;
  refreshCandidateLocationIfAllowed: () => Promise<void>;
  stopForTerminalRequest: (requestId: string) => void;
}
const LocationContext = createContext<LocationState | null>(null);
const noPreferences: LocationPreferences = { share_for_applications: false, share_during_delivery: false };
export function LocationProvider({ children }: PropsWithChildren) {
  const { account } = useAuth();
  const capabilities = useCapabilities();
  const userId = account?.profile.id;
  const courier = account?.profile.role === 'COURIER';
  const available = account?.courier?.availability === 'AVAILABLE';
  const [currentFix, setCurrentFix] = useState<LocationFix | null>(null);
  const [permission, setPermission] = useState<LocationPermissionState>('undetermined');
  const [preferences, setPreferences] = useState<LocationPreferences>(noPreferences);
  const [applicationConsent, setApplicationConsent] = useState(false);
  const [deliveryConsent, setDeliveryConsent] = useState(false);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [tracking, setTracking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scopeUserId, setScopeUserId] = useState(userId);
  const session = useRef<TrackingSubscription | null>(null);
  const identity = useRef(userId);
  useLayoutEffect(() => { identity.current = userId; }, [userId]);
  const actionEpoch = useRef(0);
  const removeSession = useCallback(() => { session.current?.remove(); session.current = null; }, []);
  const stopSession = useCallback(() => { removeSession(); setTracking(false); }, [removeSession]);
  const clearOwnLocation = useCallback(() => { if (userId && courier && capabilities.location) void locationRepository.clear(userId).catch(() => {}); }, [userId, courier, capabilities.location]);
  const stopAllConsent = useCallback(() => {
    actionEpoch.current++; stopSession(); setApplicationConsent(false); setDeliveryConsent(false); setCurrentFix(null); setBusy(false); clearOwnLocation();
  }, [stopSession, clearOwnLocation]);
  useEffect(() => registerLocationSignOutStop(stopAllConsent), [stopAllConsent]);
  useEffect(() => {
    removeSession(); actionEpoch.current++; clearOwnLocation();
    let cancelled = false;
    void Promise.resolve().then(async () => {
      if (cancelled) return;
      setApplicationConsent(false); setDeliveryConsent(false); setCurrentFix(null); setBusy(false); setTracking(false); setPreferences(noPreferences); setActiveRequestId(null); setError(null); setScopeUserId(userId);
      if (userId && courier && capabilities.location) {
        try { const value = await locationRepository.getPreferences(userId); if (!cancelled && identity.current === userId) setPreferences(value); }
        catch (cause) { if (!cancelled && identity.current === userId) setError(getErrorMessage(cause)); }
      }
    });
    return () => { cancelled = true; removeSession(); };
  }, [userId, courier, capabilities.location, removeSession, clearOwnLocation]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => { if (state !== 'active') { stopSession(); clearOwnLocation(); } setForeground(state === 'active'); });
    return () => listener.remove();
  }, [stopSession, clearOwnLocation]);
  useEffect(() => {
    if (!userId || !courier || !capabilities.location || !foreground) return;
    let cancelled = false; let running = false;
    const refresh = async () => {
      if (running) return; running = true;
      try {
        const [requestId, permissionState] = await Promise.all([locationRepository.getActiveRequestId(userId), getLocationPermission()]);
        if (!cancelled && identity.current === userId) { setActiveRequestId(requestId); setPermission(permissionState); if (permissionState !== 'granted') { stopSession(); setCurrentFix(null); clearOwnLocation(); } }
      } catch (cause) { if (!cancelled && identity.current === userId) { stopSession(); setActiveRequestId(null); setError(getErrorMessage(cause)); } }
      finally { running = false; }
    };
    void refresh(); const timer = setInterval(() => { void refresh(); }, 15000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [userId, courier, capabilities.location, foreground, stopSession, clearOwnLocation]);
  useEffect(() => {
    removeSession();
    if (!userId || scopeUserId !== userId || !courier || !capabilities.location || !foreground || !activeRequestId || !deliveryConsent || !preferences.share_during_delivery || permission !== 'granted') return;
    const expectedUser = userId;
    const value = startTrackingSession({
      watch: watchForegroundLocation,
      publish: (fix, signal) => locationRepository.publish(expectedUser, fix, activeRequestId, signal),
      onFix: (fix) => { if (identity.current === expectedUser) setCurrentFix(fix); },
      onPublished: () => { if (identity.current === expectedUser) { setError(null); setTracking(true); } },
      onError: (cause) => {
        if (identity.current !== expectedUser) return;
        setError(getErrorMessage(cause)); setTracking(false);
        const code = typeof cause === 'object' && cause && 'code' in cause ? cause.code : null;
        if (code === '42501' || code === '23514') { stopSession(); setDeliveryConsent(false); }
        void getLocationPermission().then((state) => { if (identity.current === expectedUser) { setPermission(state); if (state !== 'granted') { stopSession(); setCurrentFix(null); clearOwnLocation(); } } }).catch(() => {});
      },
    });
    session.current = value;
    return () => { value.remove(); if (session.current === value) session.current = null; };
  }, [userId, scopeUserId, courier, capabilities.location, foreground, activeRequestId, deliveryConsent, preferences.share_during_delivery, permission, stopSession, removeSession, clearOwnLocation]);
  const refreshCurrentLocation = useCallback(async () => {
    if (!capabilities.location || !userId) return;
    const epoch = actionEpoch.current; setBusy(true); setError(null);
    try {
      const fix = await getCurrentLocation();
      if (identity.current !== userId || actionEpoch.current !== epoch) return;
      setPermission('granted'); setCurrentFix(fix);
      if (courier && available && !activeRequestId && applicationConsent && preferences.share_for_applications) await locationRepository.publish(userId, fix, null);
    } catch (cause) { if (identity.current === userId && actionEpoch.current === epoch) { setError(getErrorMessage(cause)); const state = await getLocationPermission().catch(() => 'denied' as const); if (identity.current === userId && actionEpoch.current === epoch) setPermission(state); } }
    finally { if (identity.current === userId && actionEpoch.current === epoch) setBusy(false); }
  }, [capabilities.location, userId, courier, available, activeRequestId, applicationConsent, preferences.share_for_applications]);
  const setSharing = useCallback(async (kind: 'applications' | 'delivery', enabled: boolean) => {
    if (!capabilities.location || !userId || !courier) return;
    const epoch = ++actionEpoch.current; setBusy(true); setError(null);
    if (!enabled) { if (kind === 'delivery') { stopSession(); setDeliveryConsent(false); } else setApplicationConsent(false); if (kind === 'delivery' || !preferences.share_during_delivery) clearOwnLocation(); }
    try {
      let fix: LocationFix | null = null;
      if (enabled) { fix = await getCurrentLocation(); if (identity.current !== userId || actionEpoch.current !== epoch) return; setPermission('granted'); setCurrentFix(fix); }
      const next = { ...preferences, [kind === 'delivery' ? 'share_during_delivery' : 'share_for_applications']: enabled };
      await locationRepository.setPreferences(userId, next);
      if (identity.current !== userId || actionEpoch.current !== epoch) return;
      setPreferences(next);
      if (kind === 'delivery') setDeliveryConsent(enabled); else setApplicationConsent(enabled);
      if (enabled && kind === 'applications' && available && !activeRequestId && fix) await locationRepository.publish(userId, fix, null);
      if (!enabled && (kind === 'delivery' || !next.share_during_delivery)) await locationRepository.clear(userId);
    } catch (cause) { if (identity.current === userId && actionEpoch.current === epoch) setError(getErrorMessage(cause)); }
    finally { if (identity.current === userId && actionEpoch.current === epoch) setBusy(false); }
  }, [capabilities.location, userId, courier, preferences, available, activeRequestId, stopSession, clearOwnLocation]);
  const refreshCandidateLocationIfAllowed = useCallback(async () => {
    if (applicationConsent && preferences.share_for_applications && available && !activeRequestId) await refreshCurrentLocation();
  }, [applicationConsent, preferences.share_for_applications, available, activeRequestId, refreshCurrentLocation]);
  const stopForTerminalRequest = useCallback((requestId: string) => { if (activeRequestId === requestId) { stopSession(); setActiveRequestId(null); setDeliveryConsent(false); if (userId) void locationRepository.clear(userId).catch(() => {}); } }, [activeRequestId, stopSession, userId]);
  const scoped = scopeUserId === userId;
  return <LocationContext.Provider value={{ enabled: capabilities.location, currentFix: scoped ? currentFix : null, permission, preferences: scoped ? preferences : noPreferences, applicationSharing: scoped && applicationConsent && preferences.share_for_applications, deliverySharing: scoped && deliveryConsent && preferences.share_during_delivery, tracking: scoped && tracking && foreground && deliveryConsent && !!activeRequestId && permission === 'granted', activeRequestId: scoped ? activeRequestId : null, busy: scoped && busy, error: scoped ? error : null, refreshCurrentLocation, setSharing, refreshCandidateLocationIfAllowed, stopForTerminalRequest }}>{children}</LocationContext.Provider>;
}
export function useLocation() {
  const value = useContext(LocationContext);
  if (!value) throw new Error('LocationProvider is required');
  return value;
}
export { permissionMessage };
