import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, commonStyles } from '../components/ui';
import { transportLabels } from '../domain/delivery';
import { colors } from '../theme/theme';
import type { PublicEquipmentProfile } from './types';
import { equipmentLabels } from './validation';

/** Public projection only: this component has no plate or notes property. */
export function VehicleEquipmentCard({ profile }: { profile: PublicEquipmentProfile | null }) {
  return <View style={{ gap: 9 }}>
    {profile ? <>
      <View style={{ ...commonStyles.between, flexWrap: 'wrap' }}><Text style={{ ...commonStyles.body, fontWeight: '600' }}>{transportLabels[profile.transport]}</Text><Badge label={profile.availability === 'AVAILABLE' ? 'Disponibilidad activada' : 'No disponible'} tone={profile.availability === 'AVAILABLE' ? 'success' : 'muted'} /></View>
      {profile.transport !== 'WALK' ? profile.vehicle ? <Text style={commonStyles.body}>{[profile.vehicle.brand, profile.vehicle.model].filter(Boolean).join(' · ') || 'Vehículo'}{profile.vehicle.color ? ` · Color: ${profile.vehicle.color}` : ''}</Text> : <Text style={commonStyles.caption}>Identificación del vehículo sin completar.</Text> : null}
      <Text style={commonStyles.label}>Equipamiento declarado</Text>
      {profile.equipment.length ? profile.equipment.map((item) => <View key={item.type} style={{ ...commonStyles.row, alignItems: 'flex-start' }}><Ionicons name={item.type === 'NONE' ? 'remove-circle-outline' : 'bag-handle-outline'} size={17} color={colors.primary} /><Text style={{ ...commonStyles.body, flex: 1, fontSize: 13 }}>{equipmentLabels[item.type]}{item.capacity_liters !== null ? ` · ${new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 }).format(item.capacity_liters)} L declarados` : item.type === 'NONE' ? '' : ' · capacidad no indicada'}</Text></View>) : <Text style={commonStyles.caption}>Equipamiento sin completar.</Text>}
    </> : <Text style={commonStyles.caption}>No hay información de vehículo y equipamiento disponible para esta solicitud.</Text>}
    <Text style={{ ...commonStyles.caption, color: colors.muted }}>Datos declarados por el repartidor; no verificados administrativamente.</Text>
  </View>;
}
