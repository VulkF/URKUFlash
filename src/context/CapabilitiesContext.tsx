import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { useAuth } from './AuthContext';
import { supabase } from '../services/supabase';
import { getErrorMessage } from '../domain/errors';
import { isMissingCapabilities, legacyCapabilities, parseCapabilities, type Capabilities } from '../domain/capabilities';

type State = Capabilities & { loading: boolean; error: string | null; refresh: () => Promise<void> };
const CapabilitiesContext = createContext<State | undefined>(undefined);
export function CapabilitiesProvider({ children }: PropsWithChildren) {
  const { session, account } = useAuth();
  const userId = session?.user.email_confirmed_at && account ? account.profile.id : undefined;
  const currentUser = useRef<string | undefined>(undefined);
  const requestSequence = useRef(0);
  const [result, setResult] = useState<{ userId?: string; value: Capabilities; error: string | null; loading: boolean }>({ value: legacyCapabilities, error: null, loading: false });
  useEffect(() => { currentUser.current = userId; requestSequence.current++; }, [userId]);
  const refresh = useCallback(async () => {
    if (!userId) return;
    const sequence = ++requestSequence.current;
    try {
      const { data, error } = await supabase.rpc('get_app_capabilities');
      if (sequence !== requestSequence.current || currentUser.current !== userId) return;
      if (error && !isMissingCapabilities(error)) throw error;
      setResult({ userId, value: error ? legacyCapabilities : parseCapabilities(data), loading: false, error: null });
    } catch (cause) {
      if (sequence === requestSequence.current && currentUser.current === userId) setResult({ userId, value: legacyCapabilities, loading: false, error: getErrorMessage(cause) });
    }
  }, [userId]);
  useEffect(() => {
    if (!userId) return;
    void Promise.resolve().then(refresh);
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refresh(); }, 60000);
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') void refresh(); });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [userId, refresh]);
  const scoped = result.userId === userId ? result : { value: legacyCapabilities, error: null, loading: Boolean(userId) };
  return <CapabilitiesContext.Provider value={{ ...scoped.value, loading: scoped.loading, error: scoped.error, refresh }}>{children}</CapabilitiesContext.Provider>;
}
export function useCapabilities() {
  const value = useContext(CapabilitiesContext);
  if (!value) throw new Error('CapabilitiesProvider is required');
  return value;
}
