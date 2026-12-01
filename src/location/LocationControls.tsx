import { Switch, Text, View } from 'react-native';
import { Badge, Button, Card, commonStyles, Notice } from '../components/ui';
import { colors } from '../theme/theme';
import { locationAgeLabel } from './geo';
import { permissionMessage, useLocation } from './LocationProvider';
import { openLocationSettings } from './locationService';
import { useLocationClock } from './useLocationClock';

export function LocationControls({ compact = false }: { compact?: boolean }) {
  const location = useLocation();
  const now = useLocationClock();
  if (!location.enabled) return <Notice tone="muted">La ubicación está pendiente de habilitación. Puedes seguir usando las entregas y las direcciones escritas.</Notice>;
  return <Card><View style={commonStyles.between}><Text style={{ ...commonStyles.body, fontWeight: '700' }}>Tu ubicación</Text><Badge label={location.tracking ? 'Compartiendo entrega' : location.currentFix ? 'GPS disponible' : 'GPS opcional'} tone={location.tracking ? 'success' : 'muted'} /></View>
    <Text style={commonStyles.caption}>{location.currentFix ? locationAgeLabel(location.currentFix.capturedAt, now) : 'Activa el GPS para estimar distancias; negarlo no impide realizar entregas.'}</Text>
    <Button title="Actualizar mi ubicación" variant="secondary" icon="locate-outline" loading={location.busy} onPress={() => { void location.refreshCurrentLocation(); }} />
    {!compact ? <>
      <SharingRow title="Compartir distancia para postularme" description="Con tu consentimiento, los negocios ven solo una distancia aproximada. Se envía una ubicación puntual; no un seguimiento continuo." value={location.applicationSharing} disabled={location.busy} onChange={(enabled) => { void location.setSharing('applications', enabled); }} />
      <SharingRow title="Compartir durante mi entrega" description="Solo el negocio de tu entrega activa verá tu última ubicación. Se detiene al terminar, cancelar, cerrar sesión o salir de la aplicación." value={location.deliverySharing} disabled={location.busy} onChange={(enabled) => { void location.setSharing('delivery', enabled); }} />
      {location.deliverySharing && !location.activeRequestId ? <Text style={commonStyles.caption}>El seguimiento empezará únicamente cuando tengas una entrega activa asignada.</Text> : null}
      <Text style={commonStyles.caption}>El permiso del teléfono no activa la compartición por sí solo. Tras cerrar sesión debes volver a activarla.</Text>
    </> : null}
    {location.permission === 'denied' || location.permission === 'services_off' ? <Notice tone="warning">{permissionMessage(location.permission)}</Notice> : null}
    {location.permission === 'denied' ? <Button title="Abrir ajustes de permisos" variant="ghost" onPress={() => { void openLocationSettings().catch(() => {}); }} /> : null}
    {location.error ? <Notice tone="warning">{location.error}</Notice> : null}
  </Card>;
}
function SharingRow({ title, description, value, disabled, onChange }: { title: string; description: string; value: boolean; disabled: boolean; onChange: (value: boolean) => void }) {
  return <View style={{ ...commonStyles.row, paddingTop: 6 }}><View style={{ flex: 1, gap: 5 }}><Text style={{ ...commonStyles.body, fontSize: 14, fontWeight: '600' }}>{title}</Text><Text style={commonStyles.caption}>{description}</Text></View><Switch accessibilityLabel={title} value={value} disabled={disabled} onValueChange={onChange} trackColor={{ false: '#D9D1C8', true: colors.success }} thumbColor="white" /></View>;
}
