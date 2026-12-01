export type Role = 'RESTAURANT' | 'COURIER';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type Transport = 'BICYCLE' | 'MOTORCYCLE' | 'CAR' | 'WALK';
export type DeliveryStatus = 'OPEN' | 'ASSIGNED' | 'PICKED_UP' | 'IN_TRANSIT' | 'DELIVERED' | 'CANCELLED';
export type ApplicationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN' | 'CANCELLED';
export interface Profile { id: string; role: Role; full_name: string; phone: string; created_at: string }
export interface RestaurantProfile { user_id: string; business_name: string; address: string; ruc: string | null; description: string | null; approval_status: ApprovalStatus; latitude?: number | null; longitude?: number | null; location_accuracy_m?: number | null; location_updated_at?: string | null }
export interface CourierProfile { user_id: string; transport: Transport; sector: string; availability: 'AVAILABLE' | 'UNAVAILABLE' }
export interface Account { profile: Profile; restaurant: RestaurantProfile | null; courier: CourierProfile | null }
export interface OperationalProfile { user_id: string; role: Role; full_name: string | null; business_name: string | null; transport: Transport | null; sector: string | null; phone: string | null }
export interface DeliveryRequest { id: string; restaurant_id: string; title: string; pickup_address: string; destination_sector: string; description: string | null; fee_cents: number; pickup_at: string | null; status: DeliveryStatus; assigned_courier_id: string | null; created_at: string; updated_at: string; pickup_latitude?: number | null; pickup_longitude?: number | null; pickup_accuracy_m?: number | null; pickup_location_updated_at?: string | null; pickup_captured_at?: string | null }
export interface DeliveryApplication { id: string; request_id: string; courier_id: string; status: ApplicationStatus; created_at: string }
export interface PrivateDetails { request_id: string; delivery_address: string; reference_notes: string | null; delivery_latitude?: number | null; delivery_longitude?: number | null; delivery_accuracy_m?: number | null; delivery_location_updated_at?: string | null; delivery_captured_at?: string | null }
export interface StatusHistory { id: string; request_id: string; from_status: DeliveryStatus | null; to_status: DeliveryStatus; actor_id: string; created_at: string }
export interface NewDelivery { title: string; pickup_address: string; destination_sector: string; delivery_address: string; reference_notes: string; description: string; fee_cents: number; pickup_at: string | null }
export interface Registration { role: Role; full_name: string; phone: string; email: string; password: string; business_name?: string; address?: string; ruc?: string; description?: string; transport?: Transport; sector?: string }
export interface ProfileUpdate { full_name: string; phone: string; business_name?: string; address?: string; ruc?: string; description?: string; transport?: Transport; sector?: string }
