export interface Coordinates { latitude: number; longitude: number }
export interface LocationFix extends Coordinates { accuracy: number | null; capturedAt: string }
export interface LocationInputValue { latitude: string; longitude: string; accuracy: number | null; capturedAt: string | null }
export type LocationPermissionState = 'undetermined' | 'granted' | 'denied' | 'services_off';
export interface LocationPreferences { share_for_applications: boolean; share_during_delivery: boolean }
export interface ApplicantDistance { application_id: string; courier_id: string; distance_m: number | null; location_age_seconds: number | null }
export interface DeliveryTracking extends Coordinates { request_id: string; courier_id: string; accuracy_m: number | null; captured_at: string; updated_at: string; expires_at: string; age_seconds: number }
export const emptyLocationInput = (): LocationInputValue => ({ latitude: '', longitude: '', accuracy: null, capturedAt: null });
