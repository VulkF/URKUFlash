import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState, Linking } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../services/supabase';
import { getErrorMessage } from '../domain/errors';
import type { Account } from '../models/types';
import { readAccount } from '../repositories/accountRepository';

interface AuthState {
  session: Session | null;
  account: Account | null;
  loading: boolean;
  error: string | null;
  isRecovery: boolean;
  refreshAccount: () => Promise<void>;
  signOut: () => Promise<void>;
  finishRecovery: () => void;
}
const AuthContext = createContext<AuthState | undefined>(undefined);
export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isRecovery, setRecovery] = useState(false);
  const userId = session?.user.id;
  const latestUserId = useRef(userId);
  const processedLinks = useRef(new Set<string>());

  const refreshAccount = useCallback((): Promise<void> => {
    if (!userId) return Promise.resolve();
    return readAccount(userId).then((loadedAccount) => {
      if (latestUserId.current !== userId) return;
      setError(null);
      setAccount(loadedAccount);
    }).catch((cause: unknown) => {
      if (latestUserId.current === userId) setError(getErrorMessage(cause));
    });
  }, [userId]);

  useEffect(() => {
    let mounted = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (latestUserId.current !== nextSession?.user.id) { setAccount(null); setError(null); }
      latestUserId.current = nextSession?.user.id;
      setSession(nextSession);
      setInitialized(true);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_OUT') { setAccount(null); setRecovery(false); setError(null); }
    });
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!mounted) return;
      if (sessionError) setError(getErrorMessage(sessionError));
      latestUserId.current = data.session?.user.id;
      setSession(data.session);
      setInitialized(true);
    }).catch((cause) => { if (mounted) { setError(getErrorMessage(cause)); setInitialized(true); } });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (userId) void refreshAccount();
  }, [userId, refreshAccount]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && userId) void refreshAccount();
    });
    return () => subscription.remove();
  }, [refreshAccount, userId]);

  useEffect(() => {
    const handleLink = async (url: string) => {
      if (processedLinks.current.has(url)) return;
      try {
        if (!url.startsWith('urkuflash://auth/')) return;
        processedLinks.current.add(url);
        const parsed = new URL(url.replace('#', '?'));
        const params = parsed.searchParams;
        if (params.get('error_description')) throw new Error(params.get('error_description')!);
        const recovery = parsed.pathname.includes('reset-password') || params.get('type') === 'recovery';
        const code = params.get('code');
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
          if (recovery) setRecovery(true);
        } else if (params.get('access_token') && params.get('refresh_token')) {
          const { error: tokenError } = await supabase.auth.setSession({ access_token: params.get('access_token')!, refresh_token: params.get('refresh_token')! });
          if (tokenError) throw tokenError;
          if (recovery) setRecovery(true);
        }
      } catch (cause) { setError(`No se pudo validar el enlace. ${getErrorMessage(cause)}`); }
    };
    void Linking.getInitialURL().then((url) => { if (url) void handleLink(url); }).catch((cause) => setError(getErrorMessage(cause)));
    const subscription = Linking.addEventListener('url', ({ url }) => { void handleLink(url); });
    return () => subscription.remove();
  }, []);

  const signOut = useCallback(async () => {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) throw signOutError;
    setAccount(null);
    setRecovery(false);
  }, []);

  return <AuthContext.Provider value={{ session, account, loading: !initialized || Boolean(userId && !account && !error), error, isRecovery, refreshAccount, signOut, finishRecovery: () => setRecovery(false) }}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider is required');
  return context;
}
