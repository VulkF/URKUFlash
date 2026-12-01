import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Transport } from '../models/types';
import { Card, commonStyles, Field } from '../components/ui';
import { colors } from '../theme/theme';
import { equipmentTypes, type EquipmentDraftItem } from './types';
import { equipmentLabels, toggleEquipment } from './validation';

export function EquipmentPicker({ transport, items, onChange, disabled }: { transport: Transport; items: EquipmentDraftItem[]; onChange: (items: EquipmentDraftItem[]) => void; disabled: boolean }) {
  function update(index: number, values: Partial<EquipmentDraftItem>) { onChange(items.map((item, itemIndex) => itemIndex === index ? { ...item, ...values } : item)); }
  return <View style={{ gap: 12 }}><Text style={{ ...commonStyles.body, fontWeight: '700' }}>Mi equipamiento</Text><Text style={commonStyles.caption}>Opcional. Selecciona los tipos que utilizas. Cada capacidad se declara por separado; no se suman como una capacidad garantizada.</Text>
    <View style={{ gap: 8 }}>{equipmentTypes.map((type) => {
      const selected = items.some((item) => item.type === type); const incompatible = type === 'CAR_TRUNK' && transport !== 'CAR';
      return <Pressable key={type} accessibilityRole="checkbox" accessibilityState={{ checked: selected, disabled: disabled || incompatible }} disabled={disabled || incompatible} onPress={() => onChange(toggleEquipment(items, type))} style={{ ...commonStyles.row, minHeight: 48, padding: 12, borderRadius: 13, borderWidth: 1, borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.paleRed : colors.surface, opacity: incompatible ? 0.5 : 1 }}><Ionicons name={selected ? 'checkbox' : 'square-outline'} size={22} color={selected ? colors.primary : colors.muted} /><Text style={{ ...commonStyles.body, flex: 1, fontSize: 14 }}>{equipmentLabels[type]}{incompatible ? ' · solo automóvil' : ''}</Text></Pressable>;
    })}</View>
    {items.map((item, index) => <Card key={item.type} style={{ backgroundColor: '#FFFBF7' }}><Text style={{ ...commonStyles.body, fontWeight: '600' }}>{equipmentLabels[item.type]}</Text>{item.type !== 'NONE' ? <Field label="Capacidad aproximada (litros, opcional)" placeholder="Ej. 35" keyboardType="decimal-pad" maxLength={8} editable={!disabled} value={item.capacityLiters} onChangeText={(value) => update(index, { capacityLiters: value })} /> : null}<Field label="Observaciones (opcional)" placeholder="Ej. Cierre impermeable" maxLength={500} multiline editable={!disabled} value={item.notes} onChangeText={(value) => update(index, { notes: value })} /></Card>)}
    <Text style={commonStyles.caption}>«Sin equipamiento especializado» excluye las demás opciones y no lleva litros. Dejar la lista vacía significa que todavía no has completado esta información.</Text>
  </View>;
}
