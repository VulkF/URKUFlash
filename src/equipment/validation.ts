import type { DeliveryRequest, Transport } from '../models/types';
import { equipmentTypes, type CourierEquipmentProfile, type EquipmentDraft, type EquipmentDraftItem, type EquipmentPayload, type EquipmentType, type PublicEquipmentProfile } from './types';

export const equipmentLabels: Record<EquipmentType, string> = { THERMAL_BACKPACK: 'Mochila térmica', RIGID_THERMAL_BOX: 'Caja térmica rígida', STANDARD_BACKPACK: 'Mochila convencional', DELIVERY_BOX: 'Caja o canasta de transporte', CAR_TRUNK: 'Maletero de automóvil', NONE: 'Sin equipamiento especializado' };
export const equipmentLimits = { brand: 80, model: 80, color: 40, plate: 20, referenceNotes: 500, notes: 500, capacityLiters: 10000 } as const;
const text = (value: string, label: string, max: number, required = false): string | null => {
  const clean = value.trim();
  if (required && !clean) throw new Error(`Completa ${label.toLowerCase()}.`);
  if ([...clean].length > max) throw new Error(`${label} admite hasta ${max} caracteres.`);
  return clean || null;
};
export function readCapacityLiters(value: string): number | null {
  const clean = value.trim().replace(',', '.');
  if (!clean) return null;
  if (!/^\d{1,5}(?:\.\d{1,2})?$/.test(clean)) throw new Error('La capacidad debe ser un número positivo con hasta dos decimales.');
  const capacity = Number(clean);
  if (!Number.isFinite(capacity) || capacity <= 0 || capacity > equipmentLimits.capacityLiters) throw new Error('La capacidad debe ser mayor que cero y no superar 10 000 litros.');
  return capacity;
}
export function makeEquipmentPayload(transport: Transport, draft: EquipmentDraft): EquipmentPayload {
  let vehicle: EquipmentPayload['vehicle'] = null;
  if (transport !== 'WALK' && draft.includeVehicle) {
    const motorVehicle = transport === 'CAR' || transport === 'MOTORCYCLE';
    const brand = text(draft.brand, 'Marca', equipmentLimits.brand, motorVehicle);
    const model = text(draft.model, 'Modelo', equipmentLimits.model, motorVehicle);
    const color = text(draft.color, 'Color', equipmentLimits.color, true);
    let plate: string | null = null;
    if (motorVehicle) {
      plate = text(draft.plate.replace(/\s+/g, ' ').toUpperCase(), 'Placa', equipmentLimits.plate, true);
      if (!plate || plate.length < 3 || !/^[A-Z0-9][A-Z0-9 -]*[A-Z0-9]$/.test(plate)) throw new Error('La placa debe tener de 3 a 20 caracteres, empezar y terminar con una letra o número; puede incluir espacios y guiones.');
    }
    vehicle = { brand, model, color, plate, reference_notes: text(draft.referenceNotes, 'Referencias del vehículo', equipmentLimits.referenceNotes) };
  }
  const selected = new Set<string>();
  const equipment = draft.equipment.map((item) => {
    if (!(equipmentTypes as readonly string[]).includes(item.type)) throw new Error('Selecciona un tipo de equipamiento válido.');
    if (selected.has(item.type)) throw new Error('No repitas el mismo tipo de equipamiento.');
    selected.add(item.type);
    if (item.type === 'CAR_TRUNK' && transport !== 'CAR') throw new Error('El maletero solo corresponde al transporte en automóvil.');
    if (item.type === 'NONE' && item.capacityLiters.trim()) throw new Error('«Sin equipamiento especializado» no lleva capacidad en litros.');
    return { type: item.type, capacity_liters: item.type === 'NONE' ? null : readCapacityLiters(item.capacityLiters), notes: text(item.notes, 'Observaciones del equipamiento', equipmentLimits.notes) };
  });
  if (selected.has('NONE') && equipment.length !== 1) throw new Error('«Sin equipamiento especializado» no se combina con otros tipos.');
  return { vehicle, equipment };
}
export function toggleEquipment(items: EquipmentDraftItem[], type: EquipmentType): EquipmentDraftItem[] {
  if (items.some((item) => item.type === type)) return items.filter((item) => item.type !== type);
  const next: EquipmentDraftItem = { type, capacityLiters: '', notes: '' };
  return type === 'NONE' ? [next] : [...items.filter((item) => item.type !== 'NONE'), next];
}
export function draftFromProfile(profile: CourierEquipmentProfile | null, transport: Transport): EquipmentDraft {
  const vehicle = profile?.transport === transport && transport !== 'WALK' ? profile.vehicle : null;
  return { includeVehicle: !!vehicle, brand: vehicle?.brand ?? '', model: vehicle?.model ?? '', color: vehicle?.color ?? '', plate: vehicle?.plate ?? '', referenceNotes: vehicle?.reference_notes ?? '', equipment: (profile?.equipment ?? []).filter((item) => item.type !== 'CAR_TRUNK' || transport === 'CAR').map((item) => ({ type: item.type, capacityLiters: item.capacity_liters === null ? '' : String(item.capacity_liters), notes: item.notes ?? '' })) };
}
export function publicEquipmentProfile(profile: CourierEquipmentProfile): PublicEquipmentProfile {
  const vehicle = profile.transport === 'WALK' ? null : profile.vehicle;
  return { courier_id: profile.courier_id, transport: profile.transport, availability: profile.availability, vehicle: vehicle ? { brand: vehicle.brand, model: vehicle.model, color: vehicle.color } : null, equipment: profile.equipment.map((item) => ({ type: item.type, capacity_liters: item.capacity_liters })), declared_only: true };
}
export function canReadSelectedIdentification(request: Pick<DeliveryRequest, 'id' | 'restaurant_id' | 'assigned_courier_id' | 'status'>, expectedRequestId: string, ownerId: string, courierId: string): boolean {
  return request.id === expectedRequestId && request.restaurant_id === ownerId && request.assigned_courier_id === courierId && ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'].includes(request.status);
}
