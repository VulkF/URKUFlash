import { useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';

/** Poll only while this route is focused and Android is in the foreground. */
export function useForegroundRefresh(refresh: () => Promise<void>, intervalMs = 15000) {
  const inFlight = useRef(false);
  const guardedRefresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try { await refresh(); } finally { inFlight.current = false; }
  }, [refresh]);
  useFocusEffect(useCallback(() => {
    void guardedRefresh();
    const interval = setInterval(() => { if (AppState.currentState === 'active') void guardedRefresh(); }, intervalMs);
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') void guardedRefresh(); });
    return () => { clearInterval(interval); listener.remove(); };
  }, [guardedRefresh, intervalMs]));
  return guardedRefresh;
}
