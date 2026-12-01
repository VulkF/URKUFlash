import React, { ComponentProps, useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { deliveryRepository } from '../repositories/deliveryRepository';
import { DeliveryApplication, DeliveryRequest, OperationalProfile } from '../models/types';
import { applicationLabels, formatMoney, isTerminal } from '../domain/delivery';
import { getErrorMessage } from '../domain/errors';
import { Badge, Brand, Button, Card, commonStyles, EmptyState, Notice, Screen, SectionHeading } from '../components/ui';
import { DeliveryCard } from '../components/DeliveryCard';
import { useForegroundRefresh } from '../components/useForegroundRefresh';
import { colors } from '../theme/theme';
import { ProfileScreen } from './ProfileScreen';
import { useCapabilities } from '../context/CapabilitiesContext';
import { useLocation } from '../location/LocationProvider';
import { LocationControls } from '../location/LocationControls';
import { coordinatesFromNullable, formatApproxDistance, haversineKm, isFreshFix } from '../location/geo';
import { NotificationBell } from '../notifications/components';
import { useLocationClock } from '../location/useLocationClock';

type Tab = 'home' | 'activity' | 'history' | 'profile';
type IconName = ComponentProps<typeof Ionicons>['name'];
export function DashboardScreen() {
  const { account, refreshAccount } = useAuth();
  const capabilities = useCapabilities();
  const location = useLocation();
  const locationClock = useLocationClock();
  const [distanceOrder, setDistanceOrder] = useState(false);
  const [radiusKm, setRadiusKm] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>('home');
  const [requests, setRequests] = useState<DeliveryRequest[]>([]);
  const [applications, setApplications] = useState<DeliveryApplication[]>([]);
  const [profiles, setProfiles] = useState<Record<string, OperationalProfile>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const loadSequence = useRef(0);
  const userId = account?.profile.id;
  const isRestaurant = account?.profile.role === 'RESTAURANT';
  const load = useCallback(async () => {
    const sequence = ++loadSequence.current;
    try {
      const [requestData, applicationData] = await Promise.all([deliveryRepository.listRequests(), deliveryRepository.listApplications(), refreshAccount()]);
      if (sequence !== loadSequence.current) return;
      setRequests(requestData); setApplications(applicationData); setError('');
      const ids = [...new Set(requestData.flatMap((request) => [request.restaurant_id, request.assigned_courier_id]).filter((id): id is string => !!id && id !== userId))];
      const resolved = await Promise.allSettled(ids.map((id) => deliveryRepository.getOperationalProfile(id)));
      const next: Record<string, OperationalProfile> = {};
      resolved.forEach((result) => { if (result.status === 'fulfilled' && result.value) next[result.value.user_id] = result.value; });
      if (sequence === loadSequence.current) setProfiles(next);
    } catch (err) { if (sequence === loadSequence.current) setError(getErrorMessage(err)); }
    finally { if (sequence === loadSequence.current) { setLoading(false); setRefreshing(false); } }
  }, [refreshAccount, userId]);
  const refresh = useForegroundRefresh(load);
  const onRefresh = () => { setRefreshing(true); void refresh().finally(() => setRefreshing(false)); };
  const ownApplications = useMemo(() => new Map(applications.filter((application) => application.courier_id === userId).map((application) => [application.request_id, application])), [applications, userId]);
  const active = requests.filter((request) => !isTerminal(request.status) && (isRestaurant || request.assigned_courier_id === userId));
  const completed = requests.filter((request) => request.status === 'DELIVERED' && (isRestaurant || request.assigned_courier_id === userId));
  const history = requests.filter((request) => isTerminal(request.status) && (isRestaurant || request.assigned_courier_id === userId));
  const opportunities = requests.filter((request) => request.status === 'OPEN');
  const canEstimateDistance = location.enabled && isFreshFix(location.currentFix, locationClock);
  const distanceTo = (request: DeliveryRequest) => canEstimateDistance ? haversineKm(location.currentFix, coordinatesFromNullable(request.pickup_latitude, request.pickup_longitude)) : null;
  const opportunitiesWithDistance = opportunities.map((request) => ({ request, distance: distanceTo(request) }));
  const unknownDistanceCount = opportunitiesWithDistance.filter((item) => item.distance === null).length;
  const nearbyOpportunities = opportunitiesWithDistance.filter((item) => !canEstimateDistance || radiusKm === null || (item.distance !== null && item.distance <= radiusKm)).sort((first, second) => distanceOrder && canEstimateDistance ? (first.distance ?? Infinity) - (second.distance ?? Infinity) : 0).map((item) => item.request);
  const activity = isRestaurant ? active : requests.filter((request) => (!isTerminal(request.status) && request.assigned_courier_id === userId) || ownApplications.has(request.id));
  const approved = account?.restaurant?.approval_status === 'APPROVED';
  const available = account?.courier?.availability === 'AVAILABLE';
  async function toggleAvailability(value: boolean) {
    setAvailabilityBusy(true);
    try { await deliveryRepository.setAvailability(value); await refreshAccount(); }
    catch (err) { Alert.alert('No se pudo cambiar la disponibilidad', getErrorMessage(err)); }
    finally { setAvailabilityBusy(false); }
  }
  const tabs: { key: Tab; title: string; icon: IconName; activeIcon: IconName }[] = [
    { key: 'home', title: 'Inicio', icon: 'home-outline', activeIcon: 'home' },
    { key: 'activity', title: isRestaurant ? 'Solicitudes' : 'Actividad', icon: 'layers-outline', activeIcon: 'layers' },
    { key: 'history', title: 'Historial', icon: 'time-outline', activeIcon: 'time' },
    { key: 'profile', title: 'Perfil', icon: 'person-outline', activeIcon: 'person' },
  ];
  const renderRequest = (request: DeliveryRequest) => <DeliveryCard key={request.id} request={request} businessName={profiles[request.restaurant_id]?.business_name ?? undefined} courierName={request.assigned_courier_id ? profiles[request.assigned_courier_id]?.full_name : undefined} applicantCount={isRestaurant && request.status === 'OPEN' ? applications.filter((application) => application.request_id === request.id && application.status === 'PENDING').length : undefined} applicationLabel={ownApplications.has(request.id) ? applicationLabels[ownApplications.get(request.id)!.status] : undefined} distanceLabel={!isRestaurant && location.enabled && request.status === 'OPEN' ? canEstimateDistance ? formatApproxDistance(distanceTo(request)) : 'Actualiza tu GPS para estimar distancia de recogida.' : undefined} onPress={() => router.push({ pathname: '/delivery/[id]', params: { id: request.id } })} />;
  return <Screen scroll={false}>
    <View style={styles.topBar}><Brand compact /><View style={commonStyles.row}><View style={styles.location}><Ionicons name="location-outline" size={13} color={colors.muted} /><Text style={styles.locationText}>Urcuquí</Text></View><NotificationBell /></View></View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />} keyboardShouldPersistTaps="handled">
      {tab === 'profile' ? <ProfileScreen embedded /> : <>
        {!capabilities.loading && !capabilities.location && !capabilities.notifications ? <Notice tone="muted">Ubicación y avisos pendientes de habilitación. Puedes seguir usando el flujo de entregas actual.</Notice> : null}
        {tab === 'home' ? <>
          <View style={styles.greeting}><Text style={commonStyles.subtitle}>Hola, {account?.profile.full_name.split(' ')[0] ?? ''}</Text><Text style={styles.headline}>{isRestaurant ? 'Cada entrega\nempieza contigo.' : 'Tu próximo recorrido\nempieza aquí.'}</Text><Text style={commonStyles.subtitle}>{isRestaurant ? account?.restaurant?.business_name : 'Conecta con negocios de tu comunidad.'}</Text></View>
          {isRestaurant ? <>
            <Badge label={approved ? 'Establecimiento aprobado' : account?.restaurant?.approval_status === 'REJECTED' ? 'Aprobación rechazada' : 'Aprobación pendiente'} tone={approved ? 'success' : account?.restaurant?.approval_status === 'REJECTED' ? 'danger' : 'warning'} />
            {!approved ? <Notice tone={account?.restaurant?.approval_status === 'REJECTED' ? 'danger' : 'warning'}>{account?.restaurant?.approval_status === 'REJECTED' ? 'Tu establecimiento no fue aprobado. Revisa tus datos en Perfil y contacta con URKUFlash para solicitar una revisión.' : 'Estamos revisando tu establecimiento. Podrás solicitar repartidores cuando la administración lo apruebe.'}</Notice> : null}
            <View style={styles.stats}><Card style={styles.stat}><Text style={styles.statNumber}>{loading ? '—' : active.length}</Text><Text style={commonStyles.label}>Solicitudes activas</Text></Card><Card style={styles.stat}><Text style={[styles.statNumber, { color: colors.success }]}>{loading ? '—' : completed.length}</Text><Text style={commonStyles.label}>Entregas completadas</Text></Card></View>
            <Button title="Solicitar delivery" icon="add-circle-outline" disabled={!approved} onPress={() => router.push('/new-delivery')} />
            <SectionHeading title="Solicitudes recientes" subtitle="Elige al repartidor adecuado para cada entrega." />
          </> : <>
            <Card style={styles.availability}><View style={{ flex: 1, gap: 5 }}><View style={commonStyles.row}><View style={[styles.statusDot, { backgroundColor: available ? colors.success : colors.muted }]} /><Text style={styles.cardTitle}>{available ? 'Estás disponible' : 'Estás desconectado'}</Text></View><Text style={commonStyles.caption}>{available ? 'Puedes postularte a nuevas solicitudes.' : 'Activa tu disponibilidad para postularte.'}</Text></View>{availabilityBusy ? <ActivityIndicator color={colors.primary} /> : <Switch accessibilityLabel="Disponibilidad para nuevas entregas" value={available} onValueChange={(value) => void toggleAvailability(value)} trackColor={{ false: '#D9D1C8', true: colors.success }} thumbColor="white" />}</Card>
            {active.length > 0 ? <><SectionHeading title="Tu entrega activa" />{active.map(renderRequest)}</> : null}
            <SectionHeading title="Oportunidades cerca de ti" subtitle="Revisa la tarifa y postúlate. El negocio elige al repartidor." />
            <LocationControls compact />
            {location.enabled ? <><Button title="Configurar cómo comparto mi ubicación" variant="ghost" onPress={() => setTab('profile')} /><View style={{ gap: 10 }}><View style={commonStyles.between}><Text style={commonStyles.label}>Ordenar por cercanía aproximada</Text><Switch accessibilityLabel="Ordenar oportunidades por distancia aproximada" value={distanceOrder && canEstimateDistance} disabled={!canEstimateDistance} onValueChange={setDistanceOrder} trackColor={{ false: '#D9D1C8', true: colors.primary }} thumbColor="white" /></View><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[null, 2, 5, 10].map((radius) => <Pressable key={radius ?? 'all'} accessibilityRole="radio" accessibilityState={{ checked: radiusKm === radius, disabled: !canEstimateDistance && radius !== null }} disabled={!canEstimateDistance && radius !== null} onPress={() => setRadiusKm(radius)} style={{ padding: 10, borderRadius: 12, borderWidth: 1, borderColor: radiusKm === radius ? colors.primary : colors.border, backgroundColor: radiusKm === radius ? colors.paleRed : colors.surface }}><Text style={{ color: radiusKm === radius ? colors.primary : colors.muted, fontSize: 12 }}>{radius === null ? 'Todas' : `Hasta ≈ ${radius} km`}</Text></Pressable>)}</View><Text style={commonStyles.caption}>Distancias en línea recta hasta la recogida. No son rutas, tiempos ni costos de viaje.</Text>{canEstimateDistance && radiusKm !== null && unknownDistanceCount > 0 ? <Notice tone="muted">{unknownDistanceCount} solicitudes sin ubicación no entran en este filtro. Elige «Todas» para verlas.</Notice> : null}{!canEstimateDistance ? <Text style={commonStyles.caption}>Sin una ubicación reciente se muestran todas las oportunidades, sin filtro de distancia.</Text> : null}</View></> : null}
          </>}
        </> : tab === 'activity' ? <><Text style={commonStyles.title}>{isRestaurant ? 'Tus solicitudes' : 'Tu actividad'}</Text><Text style={commonStyles.subtitle}>{isRestaurant ? 'Gestiona postulantes y sigue tus entregas.' : 'Consulta tus postulaciones y entregas asignadas.'}</Text>{isRestaurant && approved ? <Button title="Nueva solicitud" icon="add" onPress={() => router.push('/new-delivery')} /> : null}</> : <><Text style={commonStyles.title}>Historial de entregas</Text><Text style={commonStyles.subtitle}>Tus recorridos y solicitudes, siempre a mano.</Text>{!isRestaurant ? <Card style={{ backgroundColor: colors.charcoal, borderColor: colors.charcoal }}><Text style={{ color: '#D9D0C9', fontSize: 13 }}>Estimación de ingresos acumulados</Text><Text style={{ color: 'white', fontSize: 34, fontWeight: '800' }}>{formatMoney(completed.reduce((total, request) => total + request.fee_cents, 0))}</Text><Text style={{ color: '#D9D0C9', fontSize: 12, lineHeight: 18 }}>Suma de tarifas de entregas completadas. No representa saldo disponible ni pagos confirmados.</Text></Card> : null}</>}
        {error ? <><Notice tone="danger">{error}</Notice><Button title="Volver a intentar" variant="secondary" icon="refresh-outline" onPress={onRefresh} /></> : null}
        {loading ? <ActivityIndicator color={colors.primary} size="large" style={{ marginVertical: 36 }} /> : (() => {
          const shown = tab === 'history' ? history : tab === 'activity' ? activity : isRestaurant ? active.slice(0, 5) : nearbyOpportunities;
          return shown.length ? shown.map(renderRequest) : <EmptyState title={tab === 'history' ? 'Tu historia está por empezar' : tab === 'activity' ? isRestaurant ? 'No tienes solicitudes activas' : 'Aún no tienes actividad' : isRestaurant ? 'Todo listo para tu primera entrega' : 'Pronto habrá nuevos recorridos'} description={tab === 'history' ? 'Las entregas completadas y canceladas aparecerán aquí.' : isRestaurant ? approved ? 'Publica una solicitud y conecta con repartidores de tu zona.' : 'Consulta el estado de aprobación de tu establecimiento en tu perfil.' : 'Desliza hacia abajo para actualizar las solicitudes disponibles.'} icon={tab === 'history' ? 'time-outline' : 'bicycle-outline'} />;
        })()}
        <Text style={styles.refreshHint}>Actualización automática cada 15 segundos. Desliza para actualizar.</Text>
      </>}
    </ScrollView>
    <View style={styles.tabBar}>{tabs.map((item) => <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{ selected: tab === item.key }} accessibilityLabel={item.title} onPress={() => setTab(item.key)} style={styles.tab}><View style={[styles.tabIcon, tab === item.key && { backgroundColor: colors.paleRed }]}><Ionicons name={tab === item.key ? item.activeIcon : item.icon} size={22} color={tab === item.key ? colors.primary : colors.muted} /></View><Text style={[styles.tabTitle, tab === item.key && { color: colors.primary, fontWeight: '700' }]}>{item.title}</Text></Pressable>)}</View>
  </Screen>;
}
const styles = StyleSheet.create({
  topBar: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, location: { flexDirection: 'row', alignItems: 'center', gap: 3 }, locationText: { fontSize: 12, color: colors.muted }, content: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 24, gap: 16 }, greeting: { gap: 8, marginBottom: 6 }, headline: { fontSize: 31, lineHeight: 37, fontWeight: '900', letterSpacing: -0.9, color: colors.text }, stats: { flexDirection: 'row', gap: 12 }, stat: { flex: 1, gap: 9, padding: 16 }, statNumber: { fontSize: 30, fontWeight: '800', color: colors.primary }, availability: { flexDirection: 'row', alignItems: 'center', padding: 16 }, cardTitle: { fontSize: 15, color: colors.text, fontWeight: '700' }, statusDot: { width: 8, height: 8, borderRadius: 4 },
  tabBar: { flexDirection: 'row', paddingHorizontal: 10, paddingTop: 10, paddingBottom: 6, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }, tab: { flex: 1, alignItems: 'center', gap: 3, minHeight: 57 }, tabIcon: { borderRadius: 14, paddingHorizontal: 18, paddingVertical: 6 }, tabTitle: { fontSize: 11, color: colors.muted }, refreshHint: { textAlign: 'center', color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 4 },
});
