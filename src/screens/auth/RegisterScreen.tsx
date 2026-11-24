import { useState } from 'react';
import { Text, View, Pressable } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { BackHeader, Button, Field, Notice, Screen, commonStyles } from '../../components/ui';
import { colors } from '../../theme/theme';
import { supabase, isSupabaseConfigured } from '../../services/supabase';
import { getErrorMessage } from '../../domain/errors';
import { validateRegistration } from '../../domain/validation';
import { transportLabels } from '../../domain/delivery';
import type { Role, Transport } from '../../models/types';
import { callbackUrl } from './constants';
import { styles } from './styles';

export function RegisterScreen() {
  const { role: rawRole } = useLocalSearchParams<{ role: string }>();
  const role: Role = rawRole === 'RESTAURANT' ? 'RESTAURANT' : 'COURIER';
  const [fullName, setFullName] = useState(''); const [phone, setPhone] = useState(''); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [repeat, setRepeat] = useState('');
  const [businessName, setBusinessName] = useState(''); const [address, setAddress] = useState(''); const [ruc, setRuc] = useState(''); const [description, setDescription] = useState(''); const [transport, setTransport] = useState<Transport>('MOTORCYCLE'); const [sector, setSector] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  if (rawRole !== 'RESTAURANT' && rawRole !== 'COURIER') return <Redirect href="/choose-role" />;
  const submit = async () => {
    const data = { role, full_name: fullName.trim(), phone: phone.trim(), email: email.trim().toLowerCase(), password, business_name: businessName.trim(), address: address.trim(), ruc: ruc.trim(), description: description.trim(), transport, sector: sector.trim() };
    const validationError = validateRegistration(data);
    if (validationError) { setError(validationError); return; }
    if (password !== repeat) { setError('Las contraseñas no coinciden.'); return; }
    if (!isSupabaseConfigured) { setError('Falta configurar la conexión a Supabase.'); return; }
    setError(null); setBusy(true);
    try {
      const { email: authEmail, password: authPassword, ...metadata } = data;
      const { data: result, error: cause } = await supabase.auth.signUp({ email: authEmail, password: authPassword, options: { emailRedirectTo: callbackUrl, data: metadata } });
      if (cause) throw cause;
      if (result.session) { await supabase.auth.signOut(); throw new Error('La confirmación de correo debe estar activada en Supabase antes de continuar.'); }
      router.replace({ pathname: '/confirm-email', params: { email: authEmail } });
    } catch (cause) { setError(getErrorMessage(cause)); }
    finally { setBusy(false); }
  };
  return <Screen><BackHeader title={role === 'RESTAURANT' ? 'Registro de negocio' : 'Registro de repartidor'} onBack={() => router.back()} /><Text style={commonStyles.title}>Tu próximo paso{role === 'RESTAURANT' ? ' como negocio.' : ' empieza aquí.'}</Text><Text style={commonStyles.subtitle}>Completa tus datos y confirma tu correo para comenzar.</Text>{error ? <Notice tone="danger">{error}</Notice> : null}{role === 'RESTAURANT' ? <Field label="Nombre comercial *" value={businessName} onChangeText={setBusinessName} maxLength={120} /> : null}<Field label={role === 'RESTAURANT' ? 'Nombre del responsable *' : 'Nombres y apellidos *'} value={fullName} onChangeText={setFullName} autoComplete="name" maxLength={120} /><Field label="Correo electrónico *" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" maxLength={254} /><Field label="Teléfono *" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" maxLength={20} /><Field label="Contraseña * (mínimo 8 caracteres)" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" /><Field label="Repetir contraseña *" value={repeat} onChangeText={setRepeat} secureTextEntry autoComplete="new-password" />{role === 'RESTAURANT' ? <><Field label="Dirección del establecimiento *" value={address} onChangeText={setAddress} maxLength={500} /><Field label="RUC (si corresponde)" value={ruc} onChangeText={setRuc} keyboardType="number-pad" maxLength={13} /><Field label="Descripción breve (opcional)" value={description} onChangeText={setDescription} multiline maxLength={1000} /><Notice>Confirmar tu correo es el primer paso. Tu negocio necesitará aprobación administrativa para publicar entregas.</Notice></> : <><Text style={commonStyles.label}>Tipo de transporte *</Text><View style={styles.options}>{(Object.keys(transportLabels) as Transport[]).map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: transport === value }} onPress={() => setTransport(value)} style={[styles.option, transport === value && styles.selectedOption]}><Text style={{ color: transport === value ? colors.primary : colors.text, fontWeight: '600' }}>{transportLabels[value]}</Text></Pressable>)}</View><Field label="Sector habitual de operación *" placeholder="Ej. Centro de Urcuquí, Yachay" value={sector} onChangeText={setSector} maxLength={120} /></>}<Text style={styles.footnote}>Las tarifas son informativas. Los pagos se acuerdan y realizan fuera de URKUFlash.</Text><Button title="Crear mi cuenta" loading={busy} onPress={() => { void submit(); }} /></Screen>;
}
