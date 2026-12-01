import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { deliveryRepository } from '../repositories/deliveryRepository';
import { parseMoneyToCents } from '../domain/delivery';
import { getErrorMessage } from '../domain/errors';
import { BackHeader, Button, Card, commonStyles, Field, Notice, Screen, SectionHeading } from '../components/ui';
import { colors } from '../theme/theme';
import { useCapabilities } from '../context/CapabilitiesContext';
import { LocationField } from '../location/LocationField';
import { coordinatesFromNullable, locationInputFromPoint, readLocationInput } from '../location/geo';
import { locationRepository } from '../location/locationRepository';

function parsePickupDate(value: string): string | null {
  if (!value.trim()) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) throw new Error('Usa el formato AAAA-MM-DD HH:mm para la recogida programada.');
  const [, year, month, day, hour, minute] = match.map(Number);
  const date = new Date(year, month - 1, day, hour, minute);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day || date.getHours() !== hour || date.getMinutes() !== minute || date.getTime() < Date.now() - 60000) throw new Error('La hora programada debe ser una fecha válida y futura.');
  return date.toISOString();
}
export function NewDeliveryScreen() {
  const { account } = useAuth();
  const ownerId = account?.profile.id;
  const mounted = useRef(true);
  const currentOwner = useRef(ownerId);
  useLayoutEffect(() => { currentOwner.current = ownerId; }, [ownerId]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const capabilities = useCapabilities();
  const [pickupLocation, setPickupLocation] = useState(() => locationInputFromPoint(coordinatesFromNullable(account?.restaurant?.latitude, account?.restaurant?.longitude), account?.restaurant?.location_accuracy_m ?? null, account?.restaurant?.location_updated_at ?? null));
  const [destinationLocation, setDestinationLocation] = useState(() => locationInputFromPoint(null));
  const [title, setTitle] = useState('');
  const [pickupAddress, setPickupAddress] = useState(account?.restaurant?.address ?? '');
  const [destinationSector, setDestinationSector] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [referenceNotes, setReferenceNotes] = useState('');
  const [description, setDescription] = useState('');
  const [fee, setFee] = useState('');
  const [pickupAt, setPickupAt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const allowed = account?.profile.role === 'RESTAURANT' && account.restaurant?.approval_status === 'APPROVED';
  async function submit() {
    const expectedOwner = ownerId;
    const stillOwned = () => mounted.current && !!expectedOwner && currentOwner.current === expectedOwner;
    if (!stillOwned() || !expectedOwner) return;
    setError('');
    if (!allowed) { setError('Tu establecimiento debe estar aprobado para publicar solicitudes.'); return; }
    if (title.trim().length < 3 || pickupAddress.trim().length < 5 || destinationSector.trim().length < 2 || deliveryAddress.trim().length < 5) { setError('Completa la referencia del pedido, la recogida, el sector de destino y la dirección exacta de entrega.'); return; }
    try {
      const cents = parseMoneyToCents(fee);
      if (cents === null || !Number.isSafeInteger(cents) || cents <= 0) throw new Error('La tarifa debe ser un valor positivo con un máximo de dos decimales.');
      const pickupDate = parsePickupDate(pickupAt);
      const pickup = capabilities.location ? readLocationInput(pickupLocation) : null;
      const destination = capabilities.location ? readLocationInput(destinationLocation) : null;
      setBusy(true);
      const data = { title: title.trim(), pickup_address: pickupAddress.trim(), destination_sector: destinationSector.trim(), delivery_address: deliveryAddress.trim(), reference_notes: referenceNotes.trim(), description: description.trim(), fee_cents: cents, pickup_at: pickupDate };
      const id = capabilities.location ? await locationRepository.createRequest(expectedOwner, data, pickup, destination) : await deliveryRepository.createRequest(data);
      if (stillOwned()) router.replace({ pathname: '/delivery/[id]', params: { id } });
    } catch (err) { if (stillOwned()) setError(getErrorMessage(err)); }
    finally { if (stillOwned()) setBusy(false); }
  }
  return <Screen><BackHeader title="Nueva solicitud" onBack={() => router.back()} /><Text style={commonStyles.title}>Tu pedido, en camino.</Text><Text style={commonStyles.subtitle}>Comparte los detalles y elige al repartidor que mejor se adapte a tu entrega.</Text>
    {!allowed ? <Notice tone="warning">Solo los establecimientos aprobados pueden publicar. Consulta el estado de tu aprobación en Perfil.</Notice> : null}
    <SectionHeading title="El pedido" />
    <Field label="Título o referencia del pedido" placeholder="Ej. Pedido #024 · entrega al campus" value={title} onChangeText={setTitle} maxLength={160} />
    <Field label="Dirección de recogida" placeholder="Calle, número y establecimiento" value={pickupAddress} onChangeText={(value) => { setPickupAddress(value); setPickupLocation(locationInputFromPoint(null)); }} multiline maxLength={500} />
    {capabilities.location ? <LocationField title="Ubicación de recogida" value={pickupLocation} onChange={setPickupLocation} helper="Esta ubicación será visible junto con la solicitud. Si cambias la dirección, confirma nuevamente sus coordenadas." /> : <Notice tone="muted">La ubicación GPS está pendiente de habilitación. Puedes publicar con direcciones escritas.</Notice>}
    <Field label="Sector de destino" placeholder="Ej. Yachay Tech, Urcuquí centro" value={destinationSector} onChangeText={setDestinationSector} maxLength={120} />
    <SectionHeading title="Detalles de entrega" />
    <Card style={{ backgroundColor: colors.paleRed, borderColor: colors.paleRed }}><View style={commonStyles.row}><Ionicons name="lock-closed-outline" size={21} color={colors.primary} /><Text style={{ flex: 1, fontSize: 13, lineHeight: 20, color: colors.primary }}>La dirección exacta y las referencias solo serán visibles para el repartidor que selecciones durante la entrega.</Text></View></Card>
    <Field label="Dirección exacta de entrega" placeholder="Dirección completa del destinatario" value={deliveryAddress} onChangeText={(value) => { setDeliveryAddress(value); setDestinationLocation(locationInputFromPoint(null)); }} multiline maxLength={500} />
    {capabilities.location ? <LocationField title="Ubicación privada del destino" value={destinationLocation} onChange={setDestinationLocation} helper="Ingresa las coordenadas del destino. Usa el GPS de este teléfono solo si estás físicamente en el punto de entrega. Se comparte únicamente durante la entrega autorizada." /> : null}
    <Field label="Referencias adicionales (opcional)" placeholder="Edificio, ingreso, punto de encuentro…" value={referenceNotes} onChangeText={setReferenceNotes} multiline maxLength={1000} />
    <Field label="Descripción del pedido (opcional, visible a postulantes)" placeholder="Ej. Paquete pequeño; transportar con cuidado" value={description} onChangeText={setDescription} multiline maxLength={1000} />
    <Notice tone="muted">No incluyas nombres, teléfonos ni la dirección del destinatario en los campos públicos.</Notice>
    <SectionHeading title="Tarifa y recogida" />
    <Field label="Tarifa ofrecida (USD)" placeholder="Ej. 2.50" value={fee} onChangeText={setFee} keyboardType="decimal-pad" maxLength={10} />
    <Field label="Recogida programada (opcional)" placeholder="AAAA-MM-DD HH:mm" value={pickupAt} onChangeText={setPickupAt} maxLength={16} autoCapitalize="none" />
    <Text style={commonStyles.caption}>Usa la hora local de tu teléfono. Déjalo vacío si el pedido está listo para recoger.</Text>
    <Notice>La tarifa es informativa. El acuerdo y el pago se realizan directamente con el repartidor, fuera de URKUFlash.</Notice>
    {error ? <Notice tone="danger">{error}</Notice> : null}
    <Button title="Publicar solicitud" icon="paper-plane-outline" disabled={!allowed} loading={busy} onPress={() => void submit()} />
  </Screen>;
}
