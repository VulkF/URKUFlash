import { useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { BackHeader, Button, Field, Notice, Screen, commonStyles } from '../../components/ui';
import { supabase } from '../../services/supabase';
import { getErrorMessage } from '../../domain/errors';
import { isValidEmail } from '../../domain/validation';
import { resetUrl } from './constants';

export function ForgotPasswordScreen() {
  const [email, setEmail] = useState(''); const [busy, setBusy] = useState(false); const [message, setMessage] = useState<string | null>(null); const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (!isValidEmail(email)) { setError('Ingresa un correo electrónico válido.'); return; }
    setBusy(true); setError(null);
    try { const { error: cause } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: resetUrl }); if (cause) throw cause; setMessage('Si existe una cuenta con ese correo, recibirás un enlace. Ábrelo en este teléfono para cambiar tu contraseña.'); }
    catch (cause) { setError(getErrorMessage(cause)); } finally { setBusy(false); }
  };
  return <Screen><BackHeader title="Recuperar acceso" onBack={() => router.replace('/login')} /><Text style={commonStyles.title}>Volvamos a conectar.</Text><Text style={commonStyles.subtitle}>Te enviaremos un enlace seguro para crear una nueva contraseña.</Text>{message ? <Notice tone="success">{message}</Notice> : null}{error ? <Notice tone="danger">{error}</Notice> : null}<Field label="Correo electrónico" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" /><Button title="Enviar enlace" loading={busy} onPress={() => { void submit(); }} /></Screen>;
}
