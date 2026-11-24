import { useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { BackHeader, Button, Field, Notice, Screen, commonStyles } from '../../components/ui';
import { colors } from '../../theme/theme';
import { supabase } from '../../services/supabase';
import { getErrorMessage } from '../../domain/errors';
import { isValidEmail } from '../../domain/validation';
import { callbackUrl } from './constants';
import { styles } from './styles';

export function ConfirmEmailScreen() {
  const { email: initialEmail } = useLocalSearchParams<{ email: string }>();
  const [email, setEmail] = useState(initialEmail ?? ''); const [busy, setBusy] = useState(false); const [message, setMessage] = useState<string | null>(null); const [error, setError] = useState<string | null>(null); const [sentAt, setSentAt] = useState(0);
  const resend = async () => {
    if (!isValidEmail(email)) { setError('Ingresa tu correo electrónico.'); return; }
    if (Date.now() - sentAt < 60000) { setError('Espera un minuto antes de reenviar el correo.'); return; }
    setBusy(true); setError(null); setMessage(null);
    try { const { error: cause } = await supabase.auth.resend({ type: 'signup', email: email.trim().toLowerCase(), options: { emailRedirectTo: callbackUrl } }); if (cause) throw cause; setSentAt(Date.now()); setMessage('Si hay una cuenta pendiente con este correo, recibirás un nuevo enlace.'); }
    catch (cause) { setError(getErrorMessage(cause)); } finally { setBusy(false); }
  };
  return <Screen><BackHeader title="Confirma tu correo" onBack={() => router.replace('/login')} /><View style={styles.mailIcon}><Ionicons name="mail-open-outline" size={52} color={colors.primary} /></View><Text style={commonStyles.title}>Revisa tu bandeja.</Text><Text style={commonStyles.subtitle}>Si el registro se realizó, recibirás un enlace para confirmar tu correo. Revisa también la carpeta de spam y abre el enlace en el teléfono donde te registraste.</Text><Notice>Si abres el correo en otro dispositivo, puedes confirmar y luego iniciar sesión aquí con tu contraseña.</Notice>{message ? <Notice tone="success">{message}</Notice> : null}{error ? <Notice tone="danger">{error}</Notice> : null}<Field label="Correo electrónico" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" /><Button title="Ya confirmé: iniciar sesión" onPress={() => router.replace('/login')} /><Button title="Reenviar confirmación" variant="secondary" loading={busy} onPress={() => { void resend(); }} /></Screen>;
}
