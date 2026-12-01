import { useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card, commonStyles, Notice, Button } from '../components/ui';
import { getErrorMessage } from '../domain/errors';
import { colors } from '../theme/theme';
import { unreadBadge } from './domain';
import { useNotifications } from './NotificationProvider';

export function NotificationBell() {
  const { unreadCount } = useNotifications();
  return <Pressable accessibilityRole="button" accessibilityLabel={unreadCount ? `Notificaciones, ${unreadCount} sin leer` : 'Notificaciones'} onPress={() => router.push('/notifications')} style={styles.bell}>
    <Ionicons name="notifications-outline" color={colors.primary} size={24} />
    {unreadCount > 0 ? <View style={styles.counter}><Text style={styles.counterText}>{unreadBadge(unreadCount)}</Text></View> : null}
  </Pressable>;
}
export function NotificationPreferencesCard() {
  const notices = useNotifications();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  async function run(name: string, action: () => Promise<void>) {
    setBusy(name); setError('');
    try { await action(); } catch (cause) { setError(getErrorMessage(cause)); } finally { setBusy(''); }
  }
  function toggle(name: string, title: string, description: string, value: boolean, onChange: (value: boolean) => Promise<void>, disabled = false) {
    return <View style={styles.option}>
      <View style={{ flex: 1, gap: 4 }}><Text style={styles.optionTitle}>{title}</Text><Text style={commonStyles.caption}>{description}</Text></View>
      {busy === name ? <ActivityIndicator color={colors.primary} /> : <Switch accessibilityLabel={title} value={value} disabled={Boolean(busy) || disabled || !notices.available} onValueChange={(next) => { void run(name, () => onChange(next)); }} trackColor={{ false: '#D9D1C8', true: colors.success }} thumbColor="white" />}
    </View>;
  }
  return <Card>
    <View style={commonStyles.row}><Ionicons name="notifications-outline" size={22} color={colors.primary} /><Text style={styles.heading}>Avisos y notificaciones</Text></View>
    {!notices.available ? <Notice>{notices.error ?? 'Comprobando la disponibilidad de notificaciones…'}</Notice> : <>
      {toggle('in-app', 'Indicadores de actividad', 'Muestra el contador de avisos sin leer. La bandeja conserva tus avisos aunque lo desactives.', notices.preferences?.in_app_enabled ?? true, notices.setInAppEnabled)}
      {toggle('local', 'Avisos locales en este teléfono', 'Se muestran al recibir novedades mientras usas URKUFlash. Requieren tu permiso de Android.', notices.localAlertsEnabled && notices.permissionGranted, notices.setLocalEnabled, Platform.OS !== 'android')}
      {Platform.OS === 'android' && !notices.permissionGranted ? <Button title="Abrir ajustes de notificaciones" icon="settings-outline" variant="ghost" onPress={() => { void Linking.openSettings().catch(() => setError('No se pudieron abrir los ajustes de Android.')); }} /> : null}
      {toggle('push', 'Avisos con la app cerrada', 'Recibe novedades de tus entregas cuando no estés usando URKUFlash.', notices.preferences?.push_enabled ?? false, notices.setPushEnabled, !notices.remoteAvailable && !notices.preferences?.push_enabled)}
      <Notice>{notices.remoteMessage}</Notice>
    </>}
    {error ? <Notice tone="danger">{error}</Notice> : null}
    <Button title="Abrir bandeja de avisos" icon="mail-unread-outline" variant="secondary" onPress={() => router.push('/notifications')} />
  </Card>;
}
const styles = StyleSheet.create({
  bell: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  counter: { position: 'absolute', right: -5, top: -5, minWidth: 21, height: 21, paddingHorizontal: 4, borderRadius: 11, backgroundColor: colors.primary, borderWidth: 2, borderColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  counterText: { color: colors.surface, fontSize: 10, fontWeight: '800' }, heading: { fontSize: 17, fontWeight: '800', color: colors.text },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }, optionTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
});
