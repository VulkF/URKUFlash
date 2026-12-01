import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Text, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useCapabilities } from '../context/CapabilitiesContext';
import { Card, Button, commonStyles, Notice, SectionHeading } from '../components/ui';
import { useForegroundRefresh } from '../components/useForegroundRefresh';
import { getErrorMessage } from '../domain/errors';
import { deliveryRepository } from '../repositories/deliveryRepository';
import type { DeliveryRequest } from '../models/types';
import { colors } from '../theme/theme';
import { useFocusEffect } from 'expo-router';
import { equipmentRepository } from './repository';
import { canReadSelectedIdentification, publicEquipmentProfile, equipmentLabels } from './validation';
import type { CourierEquipmentProfile, PublicEquipmentProfile } from './types';
import { VehicleEquipmentCard } from './VehicleEquipmentCard';

interface RequestProps { request: DeliveryRequest; blocked?: boolean }
export function ApplicantVehicleEquipment({ request, courierId, blocked = false }: RequestProps & { courierId: string }) {
  const { account } = useAuth(); const { equipment } = useCapabilities(); const ownerId = account?.profile.id;
  if (!equipment || !ownerId || account?.profile.role !== 'RESTAURANT' || request.restaurant_id !== ownerId || request.status !== 'OPEN') return null;
  if (blocked) return <Text style={commonStyles.caption}>Actualiza la solicitud para consultar vehículo y equipamiento. Datos declarados, no verificados.</Text>;
  return <ApplicantSummary key={`${ownerId}:${request.id}:${courierId}:${request.status}`} ownerId={ownerId} request={request} courierId={courierId} />;
}
export function SelectedVehicleEquipment({ request, blocked = false }: RequestProps) {
  const { account } = useAuth(); const { equipment } = useCapabilities(); const ownerId = account?.profile.id; const courierId = request.assigned_courier_id;
  if (!equipment || !ownerId || !courierId || account?.profile.role !== 'RESTAURANT' || !canReadSelectedIdentification(request, request.id, ownerId, courierId)) return null;
  // Switching to this different child on errors/refresh unmounts and discards
  // identification. Returning to a healthy request starts with an empty cache.
  if (blocked) return <Notice tone="muted">Actualiza la solicitud para volver a validar la identificación del vehículo. Datos declarados, no verificados.</Notice>;
  return <SelectedIdentification key={`${ownerId}:${request.id}:${courierId}:${request.status}`} ownerId={ownerId} request={request} courierId={courierId} />;
}
function ApplicantSummary({ ownerId, request, courierId }: { ownerId: string; request: DeliveryRequest; courierId: string }) {
  const data = useRequestEquipment(ownerId, request, courierId, false);
  return <View style={{ gap: 9 }}>{data.loading ? <><ActivityIndicator color={colors.primary} /><Text style={commonStyles.caption}>Datos declarados por el repartidor; no verificados administrativamente.</Text></> : <VehicleEquipmentCard profile={data.publicProfile} />}{data.error ? <Text style={commonStyles.caption}>No se pudo cargar esta información. La selección y las entregas siguen disponibles.</Text> : null}</View>;
}
function SelectedIdentification({ ownerId, request, courierId }: { ownerId: string; request: DeliveryRequest; courierId: string }) {
  const data = useRequestEquipment(ownerId, request, courierId, true);
  const profile = data.privateProfile;
  return <Card><SectionHeading title="Vehículo y equipamiento del asignado" />
    {data.loading ? <><ActivityIndicator color={colors.primary} /><Text style={commonStyles.caption}>Datos declarados por el repartidor; no verificados administrativamente.</Text></> : <><VehicleEquipmentCard profile={data.publicProfile} />{profile ? <>
      {profile.transport === 'CAR' || profile.transport === 'MOTORCYCLE' ? <View style={{ gap: 4 }}><Text style={commonStyles.label}>Placa · solo durante esta entrega activa</Text><Text selectable style={{ ...commonStyles.body, fontSize: 20, fontWeight: '700' }}>{profile.vehicle?.plate ?? 'Identificación sin completar'}</Text></View> : null}
      {profile.vehicle?.reference_notes ? <View style={{ gap: 4 }}><Text style={commonStyles.label}>Referencias del vehículo</Text><Text style={commonStyles.body}>{profile.vehicle.reference_notes}</Text></View> : null}
      {profile.equipment.filter((item) => item.notes).map((item) => <View key={item.type} style={{ gap: 4 }}><Text style={commonStyles.label}>{equipmentLabels[item.type]} · observaciones</Text><Text style={commonStyles.body}>{item.notes}</Text></View>)}
    </> : <Notice tone="muted">La identificación privada no está disponible. Puede haber cambiado el estado de la entrega.</Notice>}</>}
    {data.error ? <><Notice tone="warning">{data.error}</Notice><Button title="Validar identificación de nuevo" variant="secondary" onPress={() => { void data.refresh(); }} /></> : null}
  </Card>;
}
function useRequestEquipment(ownerId: string, request: DeliveryRequest, courierId: string, sensitive: boolean) {
  const mounted = useRef(true); const sequence = useRef(0);
  const focused = useRef(false);
  const scope = `${ownerId}:${request.id}:${courierId}:${request.status}:${sensitive}`;
  const currentScope = useRef(scope);
  useLayoutEffect(() => { currentScope.current = scope; }, [scope]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [publicProfile, setPublicProfile] = useState<PublicEquipmentProfile | null>(null);
  const [privateProfile, setPrivateProfile] = useState<CourierEquipmentProfile | null>(null);
  const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useFocusEffect(useCallback(() => { focused.current = true; return () => { focused.current = false; sequence.current++; setPrivateProfile(null); setPublicProfile(null); setLoading(true); }; }, []));
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => { if (state !== 'active') { sequence.current++; setPrivateProfile(null); setPublicProfile(null); setLoading(false); } });
    return () => listener.remove();
  }, []);
  const load = useCallback(async () => {
    await Promise.resolve();
    if (!mounted.current || !focused.current || AppState.currentState !== 'active') return;
    const attempt = ++sequence.current;
    const owned = () => mounted.current && focused.current && currentScope.current === scope && sequence.current === attempt && AppState.currentState === 'active';
    setPrivateProfile(null); setPublicProfile(null); setLoading(true); setError('');
    try {
      if (sensitive) {
        const canonical = await deliveryRepository.getRequest(request.id);
        if (!owned() || !canReadSelectedIdentification(canonical, request.id, ownerId, courierId)) return;
      }
      const result = await equipmentRepository.getForRequest(ownerId, request.id, courierId);
      if (!owned() || result.courier_id !== courierId) return;
      const publicResult = publicEquipmentProfile(result);
      if (sensitive) {
        // Re-read the request after the contextual RPC. An OPEN or terminal
        // request never gains a plate from a different active delivery between
        // the same users, nor from an earlier successful refresh.
        const canonical = await deliveryRepository.getRequest(request.id);
        if (!owned() || !canReadSelectedIdentification(canonical, request.id, ownerId, courierId)) return;
        setPrivateProfile(result);
      }
      if (owned()) setPublicProfile(publicResult);
    } catch (cause) { if (owned()) { setPrivateProfile(null); setPublicProfile(null); setError(getErrorMessage(cause)); } }
    finally { if (owned()) setLoading(false); }
  }, [ownerId, request.id, courierId, sensitive, scope]);
  const refresh = useForegroundRefresh(load);
  return { publicProfile, privateProfile, loading, error, refresh };
}
