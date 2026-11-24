import { useState } from 'react';
import { Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { BackHeader, Brand, Button, Field, Notice, Screen, commonStyles } from '../../components/ui';
import { supabase, isSupabaseConfigured } from '../../services/supabase';
import { getErrorMessage } from '../../domain/errors';
import { isValidEmail } from '../../domain/validation';
import { useAuth } from '../../context/AuthContext';
import { styles } from './styles';

export function LoginScreen() {
  const { session, isRecovery, error: authError } = useAuth();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  if (session) return <Redirect href={isRecovery ? '/auth/reset-password' : '/dashboard'} />;
  const submit = async () => {
    setError(null);
    if (!isSupabaseConfigured) { setError('Falta configurar la conexión a Supabase.'); return; }
    if (!isValidEmail(email) || !password) { setError('Ingresa tu correo y contraseña.'); return; }
    setBusy(true);
    try { const { error: cause } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password }); if (cause) throw cause; }
    catch (cause) { setError(getErrorMessage(cause)); }
    finally { setBusy(false); }
  };
  return <Screen><BackHeader title="Iniciar sesión" onBack={() => router.replace('/')} /><Brand /><Text style={commonStyles.title}>Qué bueno verte.</Text><Text style={commonStyles.subtitle}>Tus conexiones y entregas, en un solo lugar.</Text>{error || authError ? <Notice tone="danger">{error || authError}</Notice> : null}<Field label="Correo electrónico" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" maxLength={254} /><Field label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" /><Button title="Ingresar" loading={busy} onPress={() => { void submit(); }} /><Button title="Olvidé mi contraseña" variant="ghost" onPress={() => router.push('/forgot-password')} /><Button title="Reenviar confirmación de correo" variant="ghost" onPress={() => router.push({ pathname: '/confirm-email', params: { email } })} /><View style={styles.bottomPrompt}><Text style={commonStyles.subtitle}>¿Primera vez aquí?</Text><Button title="Crear una cuenta" variant="secondary" onPress={() => router.push('/choose-role')} /></View></Screen>;
}
