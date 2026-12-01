import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Switch, Text, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useCapabilities } from '../context/CapabilitiesContext';
import { Button, Card, commonStyles, Field, Notice, SectionHeading } from '../components/ui';
import { getErrorMessage } from '../domain/errors';
import { transportLabels } from '../domain/delivery';
import type { Transport } from '../models/types';
import { colors } from '../theme/theme';
import { equipmentRepository } from './repository';
import { draftFromProfile, makeEquipmentPayload } from './validation';
import type { CourierEquipmentProfile, EquipmentDraft } from './types';
import { EquipmentPicker } from './EquipmentPicker';

export function EquipmentProfileForm({ transport, persistedTransport }: { transport: Transport; persistedTransport: Transport }) {
  const { account } = useAuth(); const capabilities = useCapabilities(); const ownerId = account?.profile.id;
  if (!capabilities.equipment) return <Notice tone="muted">Vehículo y equipamiento pendientes de habilitación. Puedes continuar con tus entregas y guardar tu perfil habitual.</Notice>;
  if (!ownerId || account?.profile.role !== 'COURIER') return null;
  return <OwnEquipmentForm key={ownerId} ownerId={ownerId} transport={transport} persistedTransport={persistedTransport} />;
}
function OwnEquipmentForm({ ownerId, transport, persistedTransport }: { ownerId: string; transport: Transport; persistedTransport: Transport }) {
  const { account } = useAuth();
  const mounted = useRef(true); const currentOwner = useRef(account?.profile.id); const requestSequence = useRef(0);
  useLayoutEffect(() => { currentOwner.current = account?.profile.id; }, [account?.profile.id]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [profile, setProfile] = useState<CourierEquipmentProfile | null>(null);
  // Entries exist only for locally edited (dirty) modes, never for cached
  // canonical/saved vehicle data that legacy transport changes can invalidate.
  const [dirtyDrafts, setDirtyDrafts] = useState<Partial<Record<Transport, EquipmentDraft>>>({});
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  const changedTransport = transport !== persistedTransport;
  const draft = dirtyDrafts[transport] ?? draftFromProfile(profile, transport);
  const load = useCallback(async () => {
    if (!mounted.current || currentOwner.current !== ownerId) return;
    const sequence = ++requestSequence.current;
    const owned = () => mounted.current && currentOwner.current === ownerId && sequence === requestSequence.current;
    setLoading(true); setBusy(false); setError(''); setSuccess(''); setProfile(null);
    try {
      const result = await equipmentRepository.getMine(ownerId);
      if (!owned() || result.courier_id !== ownerId) return;
      if (result.transport !== persistedTransport) throw new Error('El transporte guardado cambió. Actualiza tu perfil antes de editar esta sección.');
      setProfile(result);
    } catch (cause) { if (owned()) setError(getErrorMessage(cause)); }
    finally { if (owned()) setLoading(false); }
  }, [ownerId, persistedTransport]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  function update(values: Partial<EquipmentDraft>) { setDirtyDrafts((previous) => ({ ...previous, [transport]: { ...(previous[transport] ?? draftFromProfile(profile, transport)), ...values } })); setError(''); setSuccess(''); }
  async function save() {
    if (changedTransport || busy || loading || !mounted.current || currentOwner.current !== ownerId) return;
    const expectedTransport = persistedTransport; const sequence = ++requestSequence.current;
    const owned = () => mounted.current && currentOwner.current === ownerId && sequence === requestSequence.current;
    setError(''); setSuccess('');
    try {
      const payload = makeEquipmentPayload(expectedTransport, draft);
      setBusy(true);
      const result = await equipmentRepository.save(ownerId, expectedTransport, payload);
      if (!owned() || result.courier_id !== ownerId || result.transport !== expectedTransport) return;
      setProfile(result); setDirtyDrafts((previous) => { const next = { ...previous }; delete next[expectedTransport]; return next; }); setSuccess('Vehículo y equipamiento guardados.');
    } catch (cause) { if (owned()) setError(getErrorMessage(cause)); }
    finally { if (owned()) setBusy(false); }
  }
  return <View style={{ gap: 14 }}><SectionHeading title="Vehículo y equipamiento" subtitle="Sección opcional independiente de tus datos de contacto." />
    <Notice tone="muted">Completar esta información no es un requisito para postularte o entregar. Los datos son declarados por ti y no están verificados administrativamente.</Notice>
    {changedTransport ? <Notice>Estás preparando datos para {transportLabels[transport].toLowerCase()}. Primero pulsa «Guardar cambios» en tu perfil para guardar ese transporte; después podrás guardar esta sección. Lo que escribas aquí se conserva en este teléfono mientras permanezcas en el perfil.</Notice> : null}
    {dirtyDrafts[transport] ? <Text style={commonStyles.caption}>Borrador local sin guardar. Revisa estos datos antes de confirmarlos; pueden diferir de tu identificación guardada.</Text> : null}
    {loading ? <ActivityIndicator color={colors.primary} /> : error && !profile ? <><Notice tone="warning">{error}</Notice><Button title="Volver a cargar equipamiento" variant="secondary" onPress={() => { void load(); }} /></> : <>
      {transport === 'WALK' ? <Text style={commonStyles.caption}>A pie no se registran datos de vehículo. Puedes declarar equipamiento portátil si lo utilizas.</Text> : <Card><View style={commonStyles.row}><View style={{ flex: 1, gap: 4 }}><Text style={{ ...commonStyles.body, fontWeight: '700' }}>Completar identificación del vehículo</Text><Text style={commonStyles.caption}>Transporte: {transportLabels[transport]}</Text></View><Switch accessibilityLabel="Completar identificación del vehículo" value={draft.includeVehicle} disabled={busy} onValueChange={(enabled) => update({ includeVehicle: enabled })} trackColor={{ false: '#D9D1C8', true: colors.primary }} thumbColor="white" /></View>
        {draft.includeVehicle ? <>
          <Field label={`Marca${transport === 'BICYCLE' ? ' (opcional)' : ''}`} value={draft.brand} onChangeText={(value) => update({ brand: value })} editable={!busy} maxLength={80} />
          <Field label={`Modelo${transport === 'BICYCLE' ? ' (opcional)' : ''}`} value={draft.model} onChangeText={(value) => update({ model: value })} editable={!busy} maxLength={80} />
          <Field label="Color" value={draft.color} onChangeText={(value) => update({ color: value })} editable={!busy} maxLength={40} />
          {transport === 'CAR' || transport === 'MOTORCYCLE' ? <><Field label="Placa" value={draft.plate} onChangeText={(value) => update({ plate: value.toUpperCase() })} editable={!busy} maxLength={20} autoCapitalize="characters" autoCorrect={false} /><Text style={commonStyles.caption}>La placa solo se comparte con el negocio que te seleccione durante esa entrega activa. No aparece en postulaciones ni en el historial.</Text></> : null}
          <Field label="Referencias del vehículo (opcional)" placeholder="Ej. Parrilla trasera" value={draft.referenceNotes} onChangeText={(value) => update({ referenceNotes: value })} multiline editable={!busy} maxLength={500} />
        </> : <Text style={commonStyles.caption}>Puedes dejar la identificación sin completar. Al guardar esta sección con el control desactivado se retira la identificación anterior.</Text>}
      </Card>}
      <EquipmentPicker transport={transport} items={draft.equipment} disabled={busy} onChange={(items) => update({ equipment: items })} />
      <Text style={commonStyles.caption}>No incluyas tu placa, teléfono ni documentos en los campos públicos de marca, modelo o color. Las referencias y observaciones se reservan para tu perfil y la entrega seleccionada activa.</Text>
      {error ? <Notice tone="warning">{error}</Notice> : null}{success && !changedTransport ? <Notice tone="success">{success}</Notice> : null}
      <Button title="Guardar vehículo y equipamiento" icon="checkmark-outline" disabled={changedTransport || loading} loading={busy} onPress={() => { void save(); }} />
    </>}
  </View>;
}
