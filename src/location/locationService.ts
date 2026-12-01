import { AppState, Linking } from 'react-native';
import * as Location from 'expo-location';
import type { LocationFix, LocationPermissionState } from './types';
import type { TrackingSubscription } from './trackingSession';
import { isFreshFix } from './geo';

const signOutStops = new Set<() => void>();
const pendingStops = new Set<() => void>();
let signOutEpoch = 0;
export function registerLocationSignOutStop(stop: () => void): () => void { signOutStops.add(stop); return () => { signOutStops.delete(stop); }; }
/** Called synchronously before logout, even if network sign-out later fails. */
export function stopLocationSharingForSignOut(): void {
  signOutEpoch++;
  for (const stop of [...signOutStops]) stop();
  for (const stop of [...pendingStops]) stop();
}
export async function getLocationPermission(request = false): Promise<LocationPermissionState> {
  const permission = request ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync();
  if (!permission.granted) return permission.status === 'undetermined' ? 'undetermined' : 'denied';
  return await Location.hasServicesEnabledAsync() ? 'granted' : 'services_off';
}
export function permissionMessage(permission: LocationPermissionState): string {
  return permission === 'services_off' ? 'El GPS del teléfono está apagado. Actívalo para usar ubicación; puedes continuar con direcciones manuales.' : permission === 'denied' ? 'No diste permiso de ubicación. Puedes habilitarlo en los ajustes del teléfono o continuar sin GPS.' : 'La ubicación es opcional. Solo se solicita mientras usas la aplicación.';
}
const asFix = (value: Location.LocationObject): LocationFix => ({ latitude: value.coords.latitude, longitude: value.coords.longitude, accuracy: value.coords.accuracy, capturedAt: new Date(value.timestamp).toISOString() });
export async function watchForegroundLocation(receive: (fix: LocationFix) => void, fail: (error: unknown) => void): Promise<TrackingSubscription> {
  const permission = await getLocationPermission();
  if (permission !== 'granted') throw new Error(permissionMessage(permission));
  if (AppState.currentState !== 'active') throw new Error('Abre URKUFlash en primer plano para usar la ubicación.');
  return Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 10000, distanceInterval: 0, mayShowUserSettingsDialog: true }, (value) => receive(asFix(value)), (reason) => fail(new Error(reason)));
}
/** A removable one-shot watch avoids an uncancellable getCurrentPosition promise. */
export async function getCurrentLocation(signal?: AbortSignal): Promise<LocationFix> {
  const epoch = signOutEpoch;
  if (signal?.aborted) throw new Error('Se canceló la lectura de ubicación.');
  const permission = await getLocationPermission(true);
  if (permission !== 'granted') throw new Error(permissionMessage(permission));
  if (epoch !== signOutEpoch || signal?.aborted) throw new Error('Se canceló la lectura de ubicación.');
  return new Promise<LocationFix>((resolve, reject) => {
    let stopped = false; let subscription: TrackingSubscription | null = null;
    const finish = (fix?: LocationFix, error?: unknown) => {
      if (stopped) return;
      stopped = true; clearTimeout(timer); subscription?.remove(); pendingStops.delete(cancel); appState.remove(); signal?.removeEventListener('abort', cancel);
      if (fix) resolve(fix); else reject(error ?? new Error('Se canceló la lectura de ubicación.'));
    };
    const cancel = () => finish(undefined, new Error('Se canceló la lectura de ubicación.'));
    const appState = AppState.addEventListener('change', (state) => { if (state !== 'active') cancel(); });
    const timer = setTimeout(() => finish(undefined, new Error('El GPS tardó demasiado. Prueba en un espacio abierto o ingresa las coordenadas manualmente.')), 20000);
    pendingStops.add(cancel);
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) { cancel(); return; }
    void watchForegroundLocation((fix) => { if (isFreshFix(fix)) finish(fix); }, (error) => finish(undefined, error)).then((value) => { if (stopped) value.remove(); else subscription = value; }).catch((error) => finish(undefined, error));
  });
}
export async function openLocationSettings(): Promise<void> { await Linking.openSettings(); }
