import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { deliveryRepository } from '../repositories/deliveryRepository';
import { getErrorMessage } from '../domain/errors';
import { isValidPhone } from '../domain/validation';
import { transportLabels } from '../domain/delivery';
import { ProfileUpdate, Transport } from '../models/types';
import { BackHeader, Badge, Button, Card, commonStyles, Field, Notice, Screen, SectionHeading } from '../components/ui';
import { colors } from '../theme/theme';
import Constants from 'expo-constants';
import { useCapabilities } from '../context/CapabilitiesContext';
import { LocationField } from '../location/LocationField';
import { LocationControls } from '../location/LocationControls';
import { coordinatesFromNullable, locationInputFromPoint, readLocationInput } from '../location/geo';
import { locationRepository } from '../location/locationRepository';
import { NotificationPreferencesCard } from '../notifications/components';
import { EquipmentProfileForm } from '../equipment/EquipmentProfileForm';

export function ProfileScreen({ embedded = false }: { embedded?: boolean }) {
  const { account, session, refreshAccount, signOut } = useAuth();
  const ownerId = account?.profile.id;
  const mounted = useRef(true);
  const currentOwner = useRef(ownerId);
  useLayoutEffect(() => { currentOwner.current = ownerId; }, [ownerId]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const capabilities = useCapabilities();
  const [businessLocation, setBusinessLocation] = useState(() => locationInputFromPoint(coordinatesFromNullable(account?.restaurant?.latitude, account?.restaurant?.longitude), account?.restaurant?.location_accuracy_m ?? null, account?.restaurant?.location_updated_at ?? null));
  const [fullName, setFullName] = useState(account?.profile.full_name ?? '');
  const [phone, setPhone] = useState(account?.profile.phone ?? '');
  const [businessName, setBusinessName] = useState(account?.restaurant?.business_name ?? '');
  const [address, setAddress] = useState(account?.restaurant?.address ?? '');
  const [ruc, setRuc] = useState(account?.restaurant?.ruc ?? '');
  const [description, setDescription] = useState(account?.restaurant?.description ?? '');
  const [transport, setTransport] = useState<Transport>(account?.courier?.transport ?? 'MOTORCYCLE');
  const [sector, setSector] = useState(account?.courier?.sector ?? '');
  const [busy, setBusy] = useState(false);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const isRestaurant = account?.profile.role === 'RESTAURANT';
  const approval = account?.restaurant?.approval_status;
  async function save() {
    const expectedOwner = ownerId;
    const stillOwned = () => mounted.current && !!expectedOwner && currentOwner.current === expectedOwner;
    if (!stillOwned() || !expectedOwner) return;
    setError(''); setSuccess('');
    if (fullName.trim().length < 3) { setError('Escribe nombres y apellidos completos.'); return; }
    if (!isValidPhone(phone)) { setError('Escribe un teléfono válido de 7 a 15 dígitos.'); return; }
    if (isRestaurant && (businessName.trim().length < 2 || address.trim().length < 5)) { setError('Completa el nombre comercial y la dirección del establecimiento.'); return; }
    if (isRestaurant && ruc.trim() && !/^\d{13}$/.test(ruc.trim())) { setError('El RUC, cuando corresponda, debe tener 13 dígitos.'); return; }
    if (!isRestaurant && sector.trim().length < 2) { setError('Indica tu sector habitual de operación.'); return; }
    const update: ProfileUpdate = { full_name: fullName.trim(), phone: phone.trim(), ...(isRestaurant ? { business_name: businessName.trim(), address: address.trim(), ruc: ruc.trim(), description: description.trim() } : { transport, sector: sector.trim() }) };
    setBusy(true);
    try {
      const fix = isRestaurant && capabilities.location ? readLocationInput(businessLocation) : null;
      await deliveryRepository.updateProfile(update);
      if (!stillOwned()) return;
      if (isRestaurant && capabilities.location) {
        try { await locationRepository.setRestaurantLocation(expectedOwner, fix); }
        catch (cause) { if (!stillOwned()) return; await refreshAccount(); if (!stillOwned()) return; throw new Error(`Los datos del perfil se guardaron, pero no pudimos guardar la ubicación. ${getErrorMessage(cause)}`); }
      }
      if (!stillOwned()) return;
      await refreshAccount(); if (stillOwned()) setSuccess('Tus datos se guardaron correctamente.');
    }
    catch (err) { if (stillOwned()) setError(getErrorMessage(err)); }
    finally { if (stillOwned()) setBusy(false); }
  }
  async function updateAvailability(value: boolean) {
    setAvailabilityBusy(true); setError('');
    try { await deliveryRepository.setAvailability(value); await refreshAccount(); }
    catch (err) { setError(getErrorMessage(err)); }
    finally { setAvailabilityBusy(false); }
  }
  function confirmSignOut() { Alert.alert('Cerrar sesión', 'Tendrás que iniciar sesión de nuevo para consultar tus entregas.', [{ text: 'Volver', style: 'cancel' }, { text: 'Cerrar sesión', style: 'destructive', onPress: () => { void signOut().catch((err) => setError(getErrorMessage(err))); } }]); }
  const content = <View style={{ gap: 18 }}>
    {!embedded ? <BackHeader title="Mi perfil" onBack={() => router.back()} /> : null}
    <Text style={commonStyles.title}>Tu perfil</Text><Text style={commonStyles.subtitle}>Mantén tus datos al día para conectar mejor.</Text>
    <Card><View style={commonStyles.row}><View style={styles.avatar}><Ionicons name={isRestaurant ? 'storefront-outline' : 'bicycle-outline'} size={30} color={colors.primary} /></View><View style={{ flex: 1, gap: 5 }}><Text style={styles.name}>{isRestaurant ? account?.restaurant?.business_name : account?.profile.full_name}</Text><Text style={commonStyles.caption}>{session?.user.email}</Text><Badge label={isRestaurant ? 'Cuenta de establecimiento' : 'Cuenta de repartidor'} tone="primary" /></View></View>
      {isRestaurant ? <Badge label={approval === 'APPROVED' ? 'Establecimiento aprobado' : approval === 'REJECTED' ? 'Aprobación rechazada' : 'Aprobación pendiente'} tone={approval === 'APPROVED' ? 'success' : approval === 'REJECTED' ? 'danger' : 'warning'} /> : <View style={commonStyles.between}><View style={{ flex: 1, gap: 5 }}><Text style={commonStyles.body}>Disponibilidad</Text><Text style={commonStyles.caption}>{account?.courier?.availability === 'AVAILABLE' ? 'Disponible para nuevas solicitudes' : 'No disponible para nuevas solicitudes'}</Text></View>{availabilityBusy ? <ActivityIndicator color={colors.primary} /> : <Switch accessibilityLabel="Disponibilidad" value={account?.courier?.availability === 'AVAILABLE'} onValueChange={(value) => void updateAvailability(value)} trackColor={{ false: '#D9D1C8', true: colors.success }} thumbColor="white" />}</View>}
    </Card>
    {isRestaurant && approval !== 'APPROVED' ? <Notice tone={approval === 'REJECTED' ? 'danger' : 'warning'}>{approval === 'REJECTED' ? 'La administración rechazó la solicitud de aprobación. Actualiza tus datos y solicita una revisión al equipo de URKUFlash.' : 'Tu correo y la aprobación comercial son verificaciones independientes. La administración debe revisar tu establecimiento antes de que puedas publicar.'}</Notice> : null}
    <SectionHeading title={isRestaurant ? 'Datos del responsable' : 'Datos de contacto'} />
    <Field label="Nombres y apellidos" value={fullName} onChangeText={setFullName} autoComplete="name" maxLength={120} />
    <Field label="Teléfono" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" maxLength={20} />
    {isRestaurant ? <>
      <SectionHeading title="Datos del establecimiento" />
      <Field label="Nombre comercial" value={businessName} onChangeText={setBusinessName} maxLength={120} />
      <Field label="Dirección del establecimiento" value={address} onChangeText={(value) => { setAddress(value); setBusinessLocation(locationInputFromPoint(null)); }} multiline maxLength={500} />
      {capabilities.location ? <LocationField title="GPS del establecimiento" value={businessLocation} onChange={setBusinessLocation} helper="Guarda las coordenadas de tu establecimiento para facilitar la recogida. También puedes ingresarlas manualmente; si cambias la dirección, vuelve a confirmarlas." /> : <Notice tone="muted">La ubicación GPS está pendiente de habilitación. Tu perfil y las direcciones escritas siguen disponibles.</Notice>}
      <Field label="RUC (opcional)" value={ruc} onChangeText={setRuc} keyboardType="number-pad" maxLength={13} />
      <Field label="Descripción breve (opcional)" value={description} onChangeText={setDescription} multiline maxLength={1000} />
      <Notice>Los cambios de identificación comercial, como nombre, dirección o RUC, requieren una nueva revisión administrativa antes de publicar solicitudes.</Notice>
    </> : <>
      <SectionHeading title="Tu forma de moverte" />
      <View style={styles.transportGrid}>{(Object.keys(transportLabels) as Transport[]).map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: transport === value }} onPress={() => setTransport(value)} style={[styles.transport, transport === value && styles.transportSelected]}><Text style={[styles.transportLabel, transport === value && { color: colors.primary }]}>{transportLabels[value]}</Text>{transport === value ? <Ionicons name="checkmark-circle" size={18} color={colors.primary} /> : null}</Pressable>)}</View>
      <Field label="Sector habitual de operación" value={sector} onChangeText={setSector} placeholder="Ej. Urcuquí centro, Yachay" maxLength={120} />
      <LocationControls />
    </>}
    {error ? <Notice tone="danger">{error}</Notice> : null}{success ? <Notice tone="success">{success}</Notice> : null}
    <Button title="Guardar cambios" icon="checkmark-outline" loading={busy} onPress={() => void save()} />
    {!isRestaurant && account?.courier ? <EquipmentProfileForm transport={transport} persistedTransport={account.courier.transport} /> : null}
    <NotificationPreferencesCard />
    <Button title="Cerrar sesión" icon="log-out-outline" variant="ghost" onPress={confirmSignOut} />
    <Badge label="Versión beta" tone="warning" /><Text style={[commonStyles.caption, { textAlign: 'center' }]}>URKUFlash · {Constants.expoConfig?.version ?? '1.3-beta'}{ '\n' }Conectamos negocios. Movemos entregas.{ '\n' }Ubicación y avisos sujetos a habilitación. Seguimiento solo en primer plano.</Text>
  </View>;
  return embedded ? content : <Screen>{content}</Screen>;
}
const styles = StyleSheet.create({ avatar: { width: 62, height: 62, backgroundColor: colors.paleRed, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, name: { fontSize: 17, fontWeight: '800', color: colors.text }, transportGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, transport: { width: '47%', flexGrow: 1, minHeight: 50, padding: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }, transportSelected: { borderColor: colors.primary, backgroundColor: colors.paleRed }, transportLabel: { color: colors.text, fontSize: 14, fontWeight: '600' } });
