import { supabase } from '../services/supabase';
import type { Transport } from '../models/types';
import type { CourierEquipmentProfile, EquipmentPayload } from './types';

async function rpc(name: string, parameters: Record<string, unknown>): Promise<CourierEquipmentProfile> {
  const { data, error } = await supabase.rpc(name, parameters);
  if (error) throw error;
  if (!data || typeof data !== 'object' || typeof data.courier_id !== 'string' || !Array.isArray(data.equipment)) throw new Error('No pudimos cargar los datos de vehículo y equipamiento.');
  return data as CourierEquipmentProfile;
}
export const equipmentRepository = {
  getMine: (expectedUserId: string) => rpc('get_my_vehicle_equipment', { p_expected_user_id: expectedUserId }),
  save: (expectedUserId: string, transport: Transport, payload: EquipmentPayload) => rpc('save_my_vehicle_equipment', { p_expected_user_id: expectedUserId, p_expected_transport: transport, p_vehicle: payload.vehicle, p_equipment: payload.equipment }),
  getForRequest: (expectedUserId: string, requestId: string, courierId: string) => rpc('get_delivery_courier_equipment', { p_expected_user_id: expectedUserId, p_request_id: requestId, p_courier_id: courierId }),
};
