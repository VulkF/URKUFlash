import type { Transport } from '../models/types';

export const equipmentTypes = ['THERMAL_BACKPACK', 'RIGID_THERMAL_BOX', 'STANDARD_BACKPACK', 'DELIVERY_BOX', 'CAR_TRUNK', 'NONE'] as const;
export type EquipmentType = typeof equipmentTypes[number];
export interface VehicleDetails { brand: string | null; model: string | null; color: string | null; plate: string | null; reference_notes: string | null }
export interface EquipmentItem { type: EquipmentType; capacity_liters: number | null; notes: string | null }
export interface CourierEquipmentProfile { courier_id: string; transport: Transport; availability: 'AVAILABLE' | 'UNAVAILABLE'; vehicle: VehicleDetails | null; equipment: EquipmentItem[]; updated_at: string | null; declared_only: true }
// Applicant cards cannot receive a plate or free-form private notes by type.
export interface PublicEquipmentProfile { courier_id: string; transport: Transport; availability: 'AVAILABLE' | 'UNAVAILABLE'; vehicle: Pick<VehicleDetails, 'brand' | 'model' | 'color'> | null; equipment: Pick<EquipmentItem, 'type' | 'capacity_liters'>[]; declared_only: true }
export interface EquipmentDraftItem { type: EquipmentType; capacityLiters: string; notes: string }
export interface EquipmentDraft { includeVehicle: boolean; brand: string; model: string; color: string; plate: string; referenceNotes: string; equipment: EquipmentDraftItem[] }
export interface EquipmentPayload { vehicle: VehicleDetails | null; equipment: EquipmentItem[] }
