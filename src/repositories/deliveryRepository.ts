import { supabase } from '../services/supabase';
import type { DeliveryRequest, DeliveryApplication, PrivateDetails, StatusHistory, OperationalProfile, NewDelivery, DeliveryStatus, ProfileUpdate } from '../models/types';

async function rpc<T = string>(name: string, params: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw error;
  return data as T;
}
export const deliveryRepository = {
  async listRequests(): Promise<DeliveryRequest[]> {
    const { data, error } = await supabase.from('delivery_requests').select('*').order('created_at', { ascending: false }).limit(500);
    if (error) throw error;
    return data ?? [];
  },
  async getRequest(id: string): Promise<DeliveryRequest> {
    const { data, error } = await supabase.from('delivery_requests').select('*').eq('id', id).single();
    if (error) throw error;
    return data;
  },
  async listApplications(requestId?: string): Promise<DeliveryApplication[]> {
    let query = supabase.from('delivery_applications').select('*').order('created_at', { ascending: false });
    if (requestId) query = query.eq('request_id', requestId);
    const { data, error } = await query;
    if (error) throw error;
    return data ?? [];
  },
  async getPrivateDetails(id: string): Promise<PrivateDetails | null> {
    const { data, error } = await supabase.from('delivery_private_details').select('*').eq('request_id', id).maybeSingle();
    if (error) throw error;
    return data;
  },
  async getHistory(id: string): Promise<StatusHistory[]> {
    const { data, error } = await supabase.from('delivery_status_history').select('*').eq('request_id', id).order('created_at', { ascending: true });
    if (error) throw error;
    return data ?? [];
  },
  getOperationalProfile: (userId: string) => rpc<OperationalProfile | null>('get_operational_profile', { p_user_id: userId }),
  createRequest: (data: NewDelivery) => rpc('create_delivery_request', { p_title: data.title.trim(), p_pickup_address: data.pickup_address.trim(), p_destination_sector: data.destination_sector.trim(), p_delivery_address: data.delivery_address.trim(), p_reference_notes: data.reference_notes.trim(), p_description: data.description.trim(), p_fee_cents: data.fee_cents, p_pickup_at: data.pickup_at }),
  apply: (requestId: string) => rpc('apply_to_delivery', { p_request_id: requestId }),
  withdraw: (applicationId: string) => rpc('withdraw_application', { p_application_id: applicationId }),
  selectCourier: (applicationId: string) => rpc('select_courier', { p_application_id: applicationId }),
  cancel: (requestId: string) => rpc('cancel_delivery', { p_request_id: requestId }),
  advance: (requestId: string, nextStatus: DeliveryStatus) => rpc('advance_delivery', { p_request_id: requestId, p_next_status: nextStatus }),
  updateProfile: (data: ProfileUpdate) => rpc<void>('update_my_profile', { p_full_name: data.full_name.trim(), p_phone: data.phone.trim(), p_business_name: data.business_name, p_address: data.address, p_ruc: data.ruc, p_description: data.description, p_transport: data.transport, p_sector: data.sector }),
  setAvailability: (available: boolean) => rpc<void>('set_availability', { p_available: available }),
};
