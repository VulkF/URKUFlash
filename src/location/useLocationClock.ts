import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';

/** Refresh freshness labels while visible, without extra database requests. */
export function useLocationClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(useCallback(() => {
    let mounted = true;
    const tick = () => { if (mounted && AppState.currentState === 'active') setNow(Date.now()); };
    void Promise.resolve().then(tick);
    const timer = setInterval(tick, 10000);
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') tick(); });
    return () => { mounted = false; clearInterval(timer); listener.remove(); };
  }, []));
  return now;
}
