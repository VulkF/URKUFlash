import { supabase } from '../services/supabase';
import type { NewDelivery } from '../models/types';
import type { ApplicantDistance, DeliveryTracking, LocationFix, LocationPreferences } from './types';

async function rpc<T>(name: string, parameters: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const query = supabase.rpc(name, parameters);
  const { data, error } = signal ? await query.abortSignal(signal) : await query;
  if (error) throw error;
  return data as T;
}
export const locationRepository = {
  async getPreferences(userId: string): Promise<LocationPreferences> {
    const { data, error } = await supabase.from('courier_location_preferences').select('share_for_applications,share_during_delivery').eq('courier_id', userId).maybeSingle();
    if (error) throw error;
    return data ?? { share_for_applications: false, share_during_delivery: false };
  },
  setPreferences: (userId: string, preferences: LocationPreferences) => rpc<void>('set_courier_location_preferences', { p_expected_user_id: userId, p_share_for_applications: preferences.share_for_applications, p_share_during_delivery: preferences.share_during_delivery }),
  setRestaurantLocation: (userId: string, fix: LocationFix | null) => rpc<void>('set_restaurant_location', { p_expected_user_id: userId, p_latitude: fix?.latitude ?? null, p_longitude: fix?.longitude ?? null, p_accuracy_m: fix?.accuracy ?? null }),
  publish: (userId: string, fix: LocationFix, requestId: string | null, signal?: AbortSignal) => rpc<void>('publish_courier_location', { p_expected_user_id: userId, p_latitude: fix.latitude, p_longitude: fix.longitude, p_accuracy_m: fix.accuracy, p_captured_at: fix.capturedAt, p_request_id: requestId }, signal),
  clear: (userId: string) => rpc<void>('clear_my_courier_location', { p_expected_user_id: userId }),
  getTracking: (requestId: string) => rpc<DeliveryTracking | null>('get_delivery_tracking', { p_request_id: requestId }),
  getApplicantDistances: (requestId: string) => rpc<ApplicantDistance[]>('get_applicant_distances', { p_request_id: requestId }),
  async getActiveRequestId(userId: string): Promise<string | null> {
    const { data, error } = await supabase.from('delivery_requests').select('id').eq('assigned_courier_id', userId).in('status', ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT']).maybeSingle();
    if (error) throw error;
    return data?.id ?? null;
  },
  createRequest: (userId: string, data: NewDelivery, pickup: LocationFix | null, destination: LocationFix | null) => rpc<string>('create_delivery_request_v13', { p_expected_user_id: userId, p_title: data.title.trim(), p_pickup_address: data.pickup_address.trim(), p_destination_sector: data.destination_sector.trim(), p_delivery_address: data.delivery_address.trim(), p_reference_notes: data.reference_notes.trim(), p_description: data.description.trim(), p_fee_cents: data.fee_cents, p_pickup_at: data.pickup_at, p_pickup_latitude: pickup?.latitude ?? null, p_pickup_longitude: pickup?.longitude ?? null, p_delivery_latitude: destination?.latitude ?? null, p_delivery_longitude: destination?.longitude ?? null, p_pickup_accuracy_m: pickup?.accuracy ?? null, p_delivery_accuracy_m: destination?.accuracy ?? null, p_pickup_captured_at: pickup?.capturedAt ?? null, p_delivery_captured_at: destination?.capturedAt ?? null }),
};
