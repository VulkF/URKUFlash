import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { deliveryRepository } from '../repositories/deliveryRepository';
import { DeliveryApplication, DeliveryRequest, DeliveryStatus, OperationalProfile, PrivateDetails, StatusHistory } from '../models/types';
import { applicationLabels, formatDate, formatMoney, isTerminal, nextCourierStatus, statusLabels, transportLabels } from '../domain/delivery';
import { getErrorMessage } from '../domain/errors';
import { BackHeader, Badge, Button, Card, commonStyles, EmptyState, Notice, Screen, SectionHeading } from '../components/ui';
import { deliveryTone } from '../components/DeliveryCard';
import { useForegroundRefresh } from '../components/useForegroundRefresh';
import { colors } from '../theme/theme';
import { useCapabilities } from '../context/CapabilitiesContext';
import { useLocation } from '../location/LocationProvider';
import { LocationControls } from '../location/LocationControls';
import { locationRepository } from '../location/locationRepository';
import { buildDirectionsUrl, buildMapUrl, coordinatesFromNullable, formatApproxDistance, haversineKm, isFreshFix, locationAgeLabel } from '../location/geo';
import type { ApplicantDistance, DeliveryTracking } from '../location/types';
import { useLocationClock } from '../location/useLocationClock';
import { ApplicantVehicleEquipment, SelectedVehicleEquipment } from '../equipment/RequestCourierEquipment';

const stepStatuses: DeliveryStatus[] = ['OPEN', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED'];
const actionLabels: Partial<Record<DeliveryStatus, string>> = { PICKED_UP: 'Confirmar recogida', IN_TRANSIT: 'Iniciar recorrido', DELIVERED: 'Confirmar entrega' };
export function DeliveryDetailScreen() {
  const { id: routeId } = useLocalSearchParams<{ id: string | string[] }>();
  const id = Array.isArray(routeId) ? routeId[0] : routeId;
  const { account, refreshAccount } = useAuth();
  const capabilities = useCapabilities();
  const location = useLocation();
  const locationClock = useLocationClock();
  const stopForTerminalRequest = location.stopForTerminalRequest;
  const [applicantDistances, setApplicantDistances] = useState<ApplicantDistance[]>([]);
  const [deliveryTracking, setDeliveryTracking] = useState<DeliveryTracking | null>(null);
  const [locationError, setLocationError] = useState('');
  const [request, setRequest] = useState<DeliveryRequest | null>(null);
  const [applications, setApplications] = useState<DeliveryApplication[]>([]);
  const [privateDetails, setPrivateDetails] = useState<PrivateDetails | null>(null);
  const [history, setHistory] = useState<StatusHistory[]>([]);
  const [profiles, setProfiles] = useState<Record<string, OperationalProfile>>({});
  const [otherActive, setOtherActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const loadSequence = useRef(0);
  const userId = account?.profile.id;
  const load = useCallback(async () => {
    const sequence = ++loadSequence.current;
    if (!id) { setLoading(false); setError('No se encontró la solicitud.'); return; }
    try {
      const currentRequest = await deliveryRepository.getRequest(id);
      const [applicationData, details, events, allRequests] = await Promise.all([deliveryRepository.listApplications(id), deliveryRepository.getPrivateDetails(id), deliveryRepository.getHistory(id), deliveryRepository.listRequests()]);
      if (isTerminal(currentRequest.status)) stopForTerminalRequest(currentRequest.id);
      const isOwner = currentRequest.restaurant_id === userId;
      let distances: ApplicantDistance[] = []; let tracking: DeliveryTracking | null = null; let geoError = '';
      if (capabilities.location && isOwner && !isTerminal(currentRequest.status)) {
        try {
          if (currentRequest.status === 'OPEN') distances = await locationRepository.getApplicantDistances(id);
          else tracking = await locationRepository.getTracking(id);
        } catch (cause) { geoError = getErrorMessage(cause); }
      }
      const profileIds = [...new Set([currentRequest.restaurant_id, currentRequest.assigned_courier_id, ...applicationData.map((application) => application.courier_id)].filter((value): value is string => !!value))];
      const resolved = await Promise.allSettled(profileIds.map((profileId) => deliveryRepository.getOperationalProfile(profileId)));
      const nextProfiles: Record<string, OperationalProfile> = {};
      resolved.forEach((result) => { if (result.status === 'fulfilled' && result.value) nextProfiles[result.value.user_id] = result.value; });
      if (sequence !== loadSequence.current) return;
      setProfiles(nextProfiles); setRequest(currentRequest); setApplications(applicationData); setPrivateDetails(details); setHistory(events); setError('');
      setApplicantDistances(distances); setDeliveryTracking(tracking); setLocationError(geoError);
      setOtherActive(allRequests.some((item) => item.id !== id && item.assigned_courier_id === userId && !isTerminal(item.status)));
    } catch (err) { if (sequence === loadSequence.current) setError(getErrorMessage(err)); }
    finally { if (sequence === loadSequence.current) { setLoading(false); setRefreshing(false); } }
  }, [id, userId, capabilities.location, stopForTerminalRequest]);
  const refresh = useForegroundRefresh(load);
  const onRefresh = () => { setRefreshing(true); void refresh().finally(() => setRefreshing(false)); };
  const owner = request?.restaurant_id === userId && account?.profile.role === 'RESTAURANT';
  const selected = request?.assigned_courier_id === userId && account?.profile.role === 'COURIER';
  const ownApplication = applications.find((application) => application.courier_id === userId);
  const nextStatus = request && selected ? nextCourierStatus(request.status) : null;
  const canReadPrivate = (owner || selected) && request && !isTerminal(request.status);
  async function perform(key: string, action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(key); setError('');
    try { await action(); await Promise.all([load(), refreshAccount()]); }
    catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(''); }
  }
  function select(application: DeliveryApplication) {
    const courierName = profiles[application.courier_id]?.full_name ?? 'este repartidor';
    Alert.alert('Seleccionar repartidor', `¿Asignar esta entrega a ${courierName}? Los demás postulantes pendientes quedarán descartados.`, [{ text: 'Volver', style: 'cancel' }, { text: 'Seleccionar', onPress: () => { void perform(application.id, () => deliveryRepository.selectCourier(application.id)); } }]);
  }
  function cancel() { Alert.alert('Cancelar solicitud', 'La solicitud dejará de estar disponible y se cancelarán sus postulaciones. Esta acción es definitiva.', [{ text: 'Volver', style: 'cancel' }, { text: 'Cancelar solicitud', style: 'destructive', onPress: () => { void perform('cancel', () => deliveryRepository.cancel(id)); } }]); }
  function advance(status: DeliveryStatus) {
    Alert.alert(actionLabels[status] ?? 'Actualizar entrega', status === 'DELIVERED' ? 'Confirma únicamente cuando el pedido haya llegado al destinatario. La entrega quedará finalizada.' : status === 'PICKED_UP' ? 'Confirma que ya recibiste el pedido del establecimiento.' : 'Confirma que estás iniciando el recorrido hacia el destino.', [{ text: 'Volver', style: 'cancel' }, { text: 'Confirmar', onPress: () => { void perform('advance', async () => { const result = await deliveryRepository.advance(id, status); if (status === 'DELIVERED') stopForTerminalRequest(id); return result; }); } }]);
  }
  const restaurant = request ? profiles[request.restaurant_id] : null;
  const courier = request?.assigned_courier_id ? profiles[request.assigned_courier_id] : null;
  const pickupPoint = coordinatesFromNullable(request?.pickup_latitude, request?.pickup_longitude);
  const destinationPoint = coordinatesFromNullable(privateDetails?.delivery_latitude, privateDetails?.delivery_longitude);
  const freshTracking = deliveryTracking && Date.parse(deliveryTracking.expires_at) > locationClock ? deliveryTracking : null;
  const applicantDistanceLabel = (applicationId: string) => {
    const value = applicantDistances.find((distance) => distance.application_id === applicationId);
    return value?.distance_m !== null && value?.distance_m !== undefined ? `${formatApproxDistance(value.distance_m / 1000)} · ubicación consentida reciente` : 'Distancia no compartida o sin ubicación reciente';
  };
  const navigate = (destination: 'pickup' | 'delivery') => {
    if (!request || (destination === 'delivery' && (!selected || !canReadPrivate || !privateDetails))) return;
    const url = buildDirectionsUrl(destination === 'pickup' ? pickupPoint : destinationPoint, destination === 'pickup' ? request.pickup_address : privateDetails!.delivery_address, account?.courier?.transport);
    void Linking.openURL(url).catch(() => setLocationError('No se pudo abrir la aplicación de mapas. Puedes usar la dirección escrita.'));
  };
  return <Screen refreshing={refreshing} onRefresh={onRefresh}><BackHeader title="Detalle de solicitud" onBack={() => router.canGoBack() ? router.back() : router.replace('/dashboard')} />
    {loading ? <ActivityIndicator color={colors.primary} size="large" style={{ marginVertical: 50 }} /> : null}
    {error ? <><Notice tone="danger">{error}</Notice><Button title="Actualizar solicitud" variant="secondary" icon="refresh-outline" onPress={onRefresh} /></> : null}
    {request ? <>
      <View style={commonStyles.between}><Badge label={statusLabels[request.status]} tone={deliveryTone[request.status]} /><Text style={styles.price}>{formatMoney(request.fee_cents)}</Text></View>
      <Text style={commonStyles.title}>{request.title}</Text><View style={commonStyles.row}><Ionicons name="storefront-outline" size={18} color={colors.primary} /><Text style={styles.business}>{restaurant?.business_name ?? account?.restaurant?.business_name ?? 'Establecimiento solicitante'}</Text></View>
      <Text style={commonStyles.caption}>Publicada el {formatDate(request.created_at)}</Text>
      {request.status !== 'CANCELLED' ? <Card><Text style={styles.cardTitle}>Seguimiento de la entrega</Text><View style={styles.progress}>{stepStatuses.map((status, index) => { const reached = index <= stepStatuses.indexOf(request.status); return <View key={status} style={styles.progressItem}><View style={[styles.progressDot, { backgroundColor: reached ? colors.primary : '#F0E7DF' }]}>{reached ? <Ionicons name="checkmark" size={13} color="white" /> : <Text style={{ fontSize: 10, color: colors.muted }}>{index + 1}</Text>}</View><Text style={[styles.progressLabel, reached && { color: colors.primary }]}>{['Publicada', 'Asignada', 'Recogida', 'En camino', 'Entregada'][index]}</Text></View>; })}</View></Card> : <Notice tone="muted">Esta solicitud fue cancelada. Ya no admite postulaciones ni cambios de estado.</Notice>}
      <Card><LocationRow icon="radio-button-on-outline" label="Recogida" value={request.pickup_address} /><View style={commonStyles.divider} /><LocationRow icon="location-outline" label="Sector de destino" value={request.destination_sector} />{request.pickup_at ? <><View style={commonStyles.divider} /><LocationRow icon="time-outline" label="Recogida programada" value={formatDate(request.pickup_at)} /></> : null}{request.description ? <><View style={commonStyles.divider} /><Text style={commonStyles.label}>Descripción</Text><Text style={commonStyles.body}>{request.description}</Text></> : null}</Card>
      {capabilities.location && account?.profile.role === 'COURIER' ? <><Text style={commonStyles.caption}>{isFreshFix(location.currentFix, locationClock) ? formatApproxDistance(haversineKm(location.currentFix, pickupPoint)) : 'Actualiza tu GPS para estimar la distancia de recogida.'}</Text><Button title="Abrir navegación a recogida" icon="navigate-outline" variant="secondary" onPress={() => navigate('pickup')} /></> : null}
      {canReadPrivate && privateDetails ? <Card style={{ borderColor: '#D6E8DC', backgroundColor: '#F7FCF8' }}><View style={commonStyles.row}><Ionicons name="lock-closed-outline" size={18} color={colors.success} /><Text style={[styles.cardTitle, { color: colors.success }]}>Información de la entrega</Text></View><LocationRow icon="navigate-outline" label="Dirección exacta" value={privateDetails.delivery_address} />{privateDetails.reference_notes ? <LocationRow icon="information-circle-outline" label="Referencias" value={privateDetails.reference_notes} /> : null}</Card> : account?.profile.role === 'COURIER' && request.status === 'OPEN' ? <Notice tone="muted">La dirección exacta y las referencias se compartirán únicamente con el repartidor seleccionado.</Notice> : null}
      {capabilities.location && selected && canReadPrivate && privateDetails ? <><Button title="Abrir navegación al destino" icon="navigate-outline" variant="secondary" onPress={() => navigate('delivery')} /><LocationControls /></> : null}
      {capabilities.location && owner && request.status !== 'OPEN' && !isTerminal(request.status) ? <Card><SectionHeading title="Última ubicación del repartidor" />{freshTracking ? <><Text style={commonStyles.body}>{locationAgeLabel(freshTracking.captured_at, locationClock)}</Text>{freshTracking.accuracy_m !== null ? <Text style={commonStyles.caption}>Precisión indicada: ±{Math.round(freshTracking.accuracy_m)} m.</Text> : null}<Text style={commonStyles.caption}>Es la última posición recibida; no una ubicación garantizada en tiempo real.</Text><Button title="Ver última ubicación en mapas" variant="secondary" icon="map-outline" onPress={() => { if (Date.parse(freshTracking.expires_at) <= Date.now()) { setLocationError('La ubicación expiró. Actualiza la solicitud antes de abrir mapas.'); return; } void Linking.openURL(buildMapUrl(freshTracking)).catch(() => setLocationError('No se pudo abrir la aplicación de mapas.')); }} /></> : <Notice tone="muted">Sin ubicación reciente compartida. El repartidor debe dar su consentimiento y mantener URKUFlash abierta; la entrega puede continuar sin GPS.</Notice>}</Card> : null}
      {locationError ? <Notice tone="warning">{locationError}</Notice> : null}
      {courier ? <Card><View style={commonStyles.row}><View style={styles.profileIcon}><Ionicons name="bicycle-outline" size={25} color={colors.primary} /></View><View style={{ flex: 1, gap: 5 }}><Text style={commonStyles.label}>Repartidor seleccionado</Text><Text style={styles.cardTitle}>{courier.full_name}</Text>{courier.transport ? <Text style={commonStyles.caption}>{transportLabels[courier.transport]}{courier.sector ? ` · ${courier.sector}` : ''}</Text> : null}</View></View>{owner && courier.phone ? <Button title={`Llamar: ${courier.phone}`} icon="call-outline" variant="secondary" onPress={() => { void Linking.openURL(`tel:${courier.phone}`).catch(() => setError('No se pudo abrir el teléfono.')); }} /> : null}</Card> : null}
      <SelectedVehicleEquipment request={request} blocked={!!error || loading || refreshing} />
      {selected && restaurant?.phone && !isTerminal(request.status) ? <Button title={`Llamar al establecimiento: ${restaurant.phone}`} variant="secondary" icon="call-outline" onPress={() => { void Linking.openURL(`tel:${restaurant.phone}`).catch(() => setError('No se pudo abrir el teléfono.')); }} /> : null}
      {owner && request.status === 'OPEN' ? <><SectionHeading title="Postulantes" subtitle="Revisa sus perfiles operativos y elige a una sola persona." />{applications.length ? applications.map((application) => <Card key={application.id}><View style={commonStyles.between}><View style={{ flex: 1, gap: 5 }}><Text style={styles.cardTitle}>{profiles[application.courier_id]?.full_name ?? 'Repartidor'}</Text><Text style={commonStyles.caption}>{profiles[application.courier_id]?.transport ? transportLabels[profiles[application.courier_id].transport!] : 'Transporte sin información'}{profiles[application.courier_id]?.sector ? ` · ${profiles[application.courier_id].sector}` : ''}</Text></View><Badge label={applicationLabels[application.status]} tone={application.status === 'PENDING' ? 'warning' : 'muted'} /></View>{capabilities.location ? <Text style={commonStyles.caption}>{applicantDistanceLabel(application.id)}</Text> : null}<ApplicantVehicleEquipment request={request} courierId={application.courier_id} blocked={!!error || loading || refreshing} />{application.status === 'PENDING' ? <Button title="Seleccionar repartidor" icon="checkmark-circle-outline" loading={busy === application.id} disabled={!!busy} onPress={() => select(application)} /> : null}</Card>) : <EmptyState title="Buscando a tu próximo repartidor" description="Los repartidores interesados aparecerán aquí cuando se postulen." icon="people-outline" />}</> : null}
      {account?.profile.role === 'COURIER' && !selected ? <>
        {ownApplication ? <Card><Text style={styles.cardTitle}>Tu postulación</Text><Badge label={applicationLabels[ownApplication.status]} tone={ownApplication.status === 'PENDING' ? 'warning' : ownApplication.status === 'ACCEPTED' ? 'success' : 'muted'} />{ownApplication.status === 'PENDING' && request.status === 'OPEN' ? <><Text style={commonStyles.caption}>El establecimiento está revisando los postulantes. La asignación requiere su selección.</Text><Button title="Retirar postulación" variant="secondary" disabled={!!busy} loading={busy === 'withdraw'} onPress={() => Alert.alert('Retirar postulación', '¿Quieres retirar tu postulación a esta solicitud?', [{ text: 'Volver', style: 'cancel' }, { text: 'Retirar', onPress: () => { void perform('withdraw', () => deliveryRepository.withdraw(ownApplication.id)); } }])} /></> : null}</Card> : request.status === 'OPEN' ? <><Button title="Postularme" icon="hand-left-outline" loading={busy === 'apply'} disabled={!!busy || account.courier?.availability !== 'AVAILABLE' || otherActive} onPress={() => { void perform('apply', async () => { const result = await deliveryRepository.apply(id); void location.refreshCandidateLocationIfAllowed(); return result; }); }} />{account.courier?.availability !== 'AVAILABLE' ? <Notice>Activa tu disponibilidad en Inicio o Perfil para postularte.</Notice> : otherActive ? <Notice>Completa tu entrega activa antes de postularte a otra solicitud.</Notice> : null}</> : null}
      </> : null}
      {selected && nextStatus ? <Button title={actionLabels[nextStatus] ?? 'Actualizar estado'} icon={nextStatus === 'DELIVERED' ? 'checkmark-circle-outline' : nextStatus === 'IN_TRANSIT' ? 'navigate-outline' : 'bag-check-outline'} loading={busy === 'advance'} disabled={!!busy} onPress={() => advance(nextStatus)} /> : null}
      {request.status === 'DELIVERED' ? <Notice tone="success">Entrega completada. El registro ya está disponible en el historial de ambos participantes.</Notice> : null}
      {owner && ['OPEN', 'ASSIGNED'].includes(request.status) ? <Button title="Cancelar solicitud" variant="ghost" icon="close-circle-outline" loading={busy === 'cancel'} disabled={!!busy} onPress={cancel} /> : null}
      <SectionHeading title="Historial de estados" />
      <Card>{history.length ? history.map((event, index) => <View key={event.id} style={styles.event}><View style={styles.timeline}><View style={[styles.timelineDot, index === history.length - 1 && { backgroundColor: colors.primary }]} />{index < history.length - 1 ? <View style={styles.timelineLine} /> : null}</View><View style={{ flex: 1, gap: 3, paddingBottom: index < history.length - 1 ? 14 : 0 }}><Text style={{ color: colors.text, fontWeight: '600', fontSize: 14 }}>{statusLabels[event.to_status]}</Text><Text style={commonStyles.caption}>{formatDate(event.created_at)}</Text></View></View>) : <Text style={commonStyles.caption}>Aún no hay cambios de estado visibles para tu cuenta.</Text>}</Card>
      <Text style={[commonStyles.caption, { textAlign: 'center' }]}>La tarifa se acuerda y se paga fuera de URKUFlash.{ '\n' }Actualización automática cada 15 segundos.</Text>
    </> : !loading && !error ? <EmptyState title="Solicitud no disponible" description="Puede que la solicitud haya cambiado o que no tengas acceso a ella." /> : null}
  </Screen>;
}
function LocationRow({ icon, label, value }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; value: string }) { return <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}><Ionicons name={icon} size={20} color={colors.primary} style={{ marginTop: 2 }} /><View style={{ flex: 1, gap: 4 }}><Text style={commonStyles.label}>{label}</Text><Text style={commonStyles.body}>{value}</Text></View></View>; }
const styles = StyleSheet.create({ price: { fontSize: 28, fontWeight: '800', color: colors.text, letterSpacing: -0.5 }, business: { color: colors.primary, fontSize: 15, fontWeight: '600', flex: 1 }, cardTitle: { fontSize: 15, color: colors.text, fontWeight: '700' }, profileIcon: { backgroundColor: colors.paleRed, borderRadius: 16, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }, progress: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 4, gap: 2 }, progressItem: { flex: 1, alignItems: 'center', gap: 7 }, progressDot: { width: 25, height: 25, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }, progressLabel: { fontSize: 9, fontWeight: '600', color: colors.muted, textAlign: 'center' }, event: { flexDirection: 'row', gap: 12 }, timeline: { width: 12, alignItems: 'center', paddingTop: 4 }, timelineDot: { width: 9, height: 9, backgroundColor: '#D6C9BD', borderRadius: 9 }, timelineLine: { width: 1, flex: 1, backgroundColor: colors.border, marginTop: 5 } });
