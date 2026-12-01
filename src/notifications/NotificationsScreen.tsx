import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BackHeader, Button, Card, commonStyles, EmptyState, Notice, Screen } from '../components/ui';
import { useCapabilities } from '../context/CapabilitiesContext';
import { formatDate } from '../domain/delivery';
import { getErrorMessage } from '../domain/errors';
import { colors } from '../theme/theme';
import { useNotifications } from './NotificationProvider';
import type { NotificationType } from './types';

const icons = { NEW_DELIVERY_REQUEST: 'bicycle-outline', NEW_APPLICATION: 'person-add-outline', COURIER_SELECTED: 'checkmark-circle-outline', APPLICATION_REJECTED: 'information-circle-outline', ORDER_PICKED_UP: 'bag-check-outline', ORDER_IN_TRANSIT: 'navigate-outline', ORDER_DELIVERED: 'checkmark-done-outline', ORDER_CANCELLED: 'close-circle-outline' } as const satisfies Record<NotificationType, string>;
export function NotificationsScreen() {
  const notices = useNotifications();
  const capabilities = useCapabilities();
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function refresh() { setRefreshing(true); setError(''); try { await capabilities.refresh(); await notices.refresh(); } finally { setRefreshing(false); } }
  async function markRead() { setBusy(true); setError(''); try { await notices.markAllRead(); } catch (cause) { setError(getErrorMessage(cause)); } finally { setBusy(false); } }
  return <Screen refreshing={refreshing} onRefresh={() => { void refresh(); }}>
    <BackHeader title="Notificaciones" onBack={() => router.back()} />
    <Text style={commonStyles.title}>Tu actividad, al día</Text>
    <Text style={commonStyles.subtitle}>Avisos de tus solicitudes y entregas. Cada aviso muestra la fecha en que ocurrió.</Text>
    {notices.error || error ? <Notice tone={notices.available ? 'danger' : 'warning'}>{error || notices.error}</Notice> : null}
    <Button title="Actualizar avisos" icon="refresh-outline" variant="secondary" loading={refreshing} onPress={() => { void refresh(); }} />
    {notices.available && notices.unreadCount > 0 ? <Button title="Marcar todos como leídos" icon="checkmark-done-outline" variant="ghost" loading={busy} onPress={() => { void markRead(); }} /> : null}
    {notices.loading ? <ActivityIndicator color={colors.primary} size="large" style={{ marginVertical: 24 }} /> : notices.available && notices.notifications.length ? notices.notifications.map((notification) => <Pressable key={notification.id} accessibilityRole="button" accessibilityLabel={`${notification.read_at ? 'Leída' : 'Sin leer'}. ${notification.title}. ${notification.body}`} onPress={() => { void notices.openNotification(notification.id).catch((cause) => Alert.alert('No se pudo abrir el aviso', getErrorMessage(cause))); }}>
      <Card style={{ ...styles.row, ...(!notification.read_at ? styles.unread : {}) }}>
        <View style={styles.icon}><Ionicons name={icons[notification.type] ?? 'notifications-outline'} size={23} color={colors.primary} /></View>
        <View style={{ flex: 1, gap: 6 }}><View style={commonStyles.between}><Text style={styles.title}>{notification.title}</Text>{!notification.read_at ? <View style={styles.dot} /> : null}</View><Text style={styles.body}>{notification.body}</Text><Text style={styles.date}>{formatDate(notification.created_at)}</Text></View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </Card>
    </Pressable>) : notices.available ? <EmptyState title="Tu bandeja está al día" description="Las novedades confirmadas de tus solicitudes y entregas aparecerán aquí." icon="notifications-outline" /> : <EmptyState title="Bandeja preparada para V1.3" description="Se activará al habilitar esta versión. Puedes continuar con tus entregas actuales." icon="mail-outline" />}
    {notices.available && notices.hasMore ? <Button title="Ver avisos anteriores" variant="ghost" onPress={notices.loadMore} /> : null}
    <Notice>{notices.remoteMessage}</Notice>
  </Screen>;
}
const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: 12, alignItems: 'center' }, unread: { borderColor: '#E7B4AB', backgroundColor: '#FFFCF9' }, icon: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paleRed }, title: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '800' }, body: { color: colors.muted, fontSize: 13, lineHeight: 20 }, date: { color: colors.muted, fontSize: 11 }, dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary, marginLeft: 8 } });
