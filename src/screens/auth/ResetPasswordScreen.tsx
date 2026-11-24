import { useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { Brand, Button, Field, Notice, Screen, commonStyles } from '../../components/ui';
import { supabase } from '../../services/supabase';
import { getErrorMessage } from '../../domain/errors';
import { useAuth } from '../../context/AuthContext';

export function ResetPasswordScreen() {
  const { session, finishRecovery, error: authError } = useAuth();
  const [password, setPassword] = useState(''); const [repeat, setRepeat] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null); const [success, setSuccess] = useState(false);
  const submit = async () => {
    if (password.length < 8) { setError('La contraseña debe tener al menos 8 caracteres.'); return; }
    if (password !== repeat) { setError('Las contraseñas no coinciden.'); return; }
    setBusy(true); setError(null);
    try { const { error: cause } = await supabase.auth.updateUser({ password }); if (cause) throw cause; finishRecovery(); setSuccess(true); }
    catch (cause) { setError(getErrorMessage(cause)); } finally { setBusy(false); }
  };
  return <Screen><Brand /><Text style={commonStyles.title}>Nueva contraseña.</Text>{authError || error ? <Notice tone="danger">{error || authError}</Notice> : null}{success ? <><Notice tone="success">Tu contraseña se actualizó correctamente.</Notice><Button title="Continuar" onPress={() => router.replace('/dashboard')} /></> : session ? <><Text style={commonStyles.subtitle}>Elige una contraseña segura para recuperar el acceso.</Text><Field label="Nueva contraseña" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" /><Field label="Repetir contraseña" value={repeat} onChangeText={setRepeat} secureTextEntry autoComplete="new-password" /><Button title="Guardar contraseña" loading={busy} onPress={() => { void submit(); }} /></> : <><Notice>Abre el enlace de recuperación en este teléfono. Si venció, solicita uno nuevo.</Notice><Button title="Solicitar nuevo enlace" onPress={() => router.replace('/forgot-password')} /><Button title="Iniciar sesión" variant="ghost" onPress={() => router.replace('/login')} /></>}</Screen>;
}
