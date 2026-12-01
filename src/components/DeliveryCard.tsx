import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Card, commonStyles, Tone } from './ui';
import { DeliveryRequest, DeliveryStatus } from '../models/types';
import { formatDate, formatMoney, statusLabels } from '../domain/delivery';
import { colors } from '../theme/theme';

export const deliveryTone: Record<DeliveryStatus, Tone> = { OPEN: 'warning', ASSIGNED: 'primary', PICKED_UP: 'primary', IN_TRANSIT: 'primary', DELIVERED: 'success', CANCELLED: 'muted' };
export function DeliveryCard({ request, businessName, courierName, applicationLabel, applicantCount, distanceLabel, onPress }: { request: DeliveryRequest; businessName?: string; courierName?: string | null; applicationLabel?: string; applicantCount?: number; distanceLabel?: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`Ver solicitud ${request.title}`} onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.75 }}>
    <Card><View style={commonStyles.between}><Badge label={statusLabels[request.status]} tone={deliveryTone[request.status]} /><Text style={styles.price}>{formatMoney(request.fee_cents)}</Text></View>
      <View style={{ gap: 4 }}><Text style={styles.title}>{request.title}</Text>{businessName ? <Text style={styles.business}>{businessName}</Text> : null}</View>
      <View style={styles.route}><View style={styles.routeIcons}><View style={styles.dot} /><View style={styles.routeLine} /><Ionicons name="location" size={14} color={colors.primary} /></View><View style={{ flex: 1, gap: 10 }}><Text numberOfLines={2} style={styles.address}>{request.pickup_address}</Text><Text numberOfLines={2} style={styles.address}>{request.destination_sector}</Text></View><Ionicons name="arrow-forward" size={20} color={colors.primary} /></View>
      {distanceLabel ? <Text style={commonStyles.caption}>{distanceLabel}</Text> : null}
      <View style={styles.footer}><Text style={commonStyles.caption}>{courierName ? `Repartidor: ${courierName}` : formatDate(request.created_at)}</Text>{typeof applicantCount === 'number' ? <Text style={styles.application}>{applicantCount} {applicantCount === 1 ? 'postulante' : 'postulantes'}</Text> : applicationLabel ? <Text style={styles.application}>{applicationLabel}</Text> : null}</View>
    </Card>
  </Pressable>;
}
const styles = StyleSheet.create({
  title: { fontSize: 18, fontWeight: '700', color: colors.text }, business: { fontSize: 13, color: colors.muted }, price: { fontSize: 23, fontWeight: '800', color: colors.text, letterSpacing: -0.5 },
  route: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: '#FFFBF7', borderRadius: 12, padding: 12 }, routeIcons: { alignItems: 'center' }, dot: { width: 8, height: 8, borderWidth: 2, borderColor: colors.muted, borderRadius: 8 }, routeLine: { height: 20, width: 1, backgroundColor: colors.border, marginVertical: 3 }, address: { fontSize: 13, color: colors.text, lineHeight: 18 }, footer: { gap: 5 }, application: { color: colors.primary, fontWeight: '600', fontSize: 12 },
});
