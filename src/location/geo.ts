import type { Transport } from '../models/types';
import type { Coordinates, LocationFix, LocationInputValue } from './types';

export function isValidCoordinates(point: Coordinates | null | undefined): point is Coordinates {
  return !!point && Number.isFinite(point.latitude) && Number.isFinite(point.longitude) && Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180;
}
export function coordinatesFromNullable(latitude?: number | null, longitude?: number | null): Coordinates | null {
  const point = { latitude: latitude ?? NaN, longitude: longitude ?? NaN };
  return isValidCoordinates(point) ? point : null;
}
export function locationInputFromPoint(point: Coordinates | null, accuracy: number | null = null, capturedAt: string | null = null): LocationInputValue {
  return point ? { latitude: String(point.latitude), longitude: String(point.longitude), accuracy, capturedAt } : { latitude: '', longitude: '', accuracy: null, capturedAt: null };
}
export function readLocationInput(input: LocationInputValue, now = Date.now()): LocationFix | null {
  const latitude = input.latitude.trim().replace(',', '.'); const longitude = input.longitude.trim().replace(',', '.');
  if (!latitude && !longitude) return null;
  if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(latitude) || !/^-?(?:\d+\.?\d*|\.\d+)$/.test(longitude)) throw new Error('Completa ambas coordenadas con números decimales válidos.');
  const point = { latitude: Number(latitude), longitude: Number(longitude) };
  if (!isValidCoordinates(point)) throw new Error('La latitud debe estar entre −90 y 90; la longitud, entre −180 y 180.');
  return { ...point, accuracy: input.accuracy, capturedAt: input.capturedAt ?? new Date(now).toISOString() };
}
/** Spherical, straight-line approximation; never a road route or travel time. */
export function haversineKm(first: Coordinates | null | undefined, second: Coordinates | null | undefined): number | null {
  if (!isValidCoordinates(first) || !isValidCoordinates(second)) return null;
  const radians = (value: number) => value * Math.PI / 180;
  const dLatitude = radians(second.latitude - first.latitude); const dLongitude = radians(second.longitude - first.longitude);
  const value = Math.sin(dLatitude / 2) ** 2 + Math.cos(radians(first.latitude)) * Math.cos(radians(second.latitude)) * Math.sin(dLongitude / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, value))));
}
export function formatApproxDistance(distanceKm: number | null): string {
  if (distanceKm === null || !Number.isFinite(distanceKm) || distanceKm < 0) return 'Distancia no disponible';
  return distanceKm < 0.1 ? '≈ menos de 100 m en línea recta' : `≈ ${distanceKm.toFixed(1).replace('.', ',')} km en línea recta`;
}
export function isFreshFix(fix: LocationFix | null | undefined, now = Date.now(), maxAgeMs = 120000): fix is LocationFix {
  if (!fix || !isValidCoordinates(fix)) return false;
  const age = now - Date.parse(fix.capturedAt);
  return Number.isFinite(age) && age >= -30000 && age <= maxAgeMs;
}
export function locationAgeLabel(timestamp: string, now = Date.now()): string {
  const age = Math.max(0, now - Date.parse(timestamp));
  if (!Number.isFinite(age)) return 'Sin fecha de actualización';
  if (age < 60000) return 'Actualizada hace menos de un minuto';
  const minutes = Math.floor(age / 60000);
  return minutes < 60 ? `Actualizada hace ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}` : 'Ubicación antigua: actualiza antes de usarla';
}
export function buildDirectionsUrl(point: Coordinates | null, address: string, transport?: Transport): string {
  const destination = isValidCoordinates(point) ? `${point.latitude},${point.longitude}` : address.trim();
  if (!destination) throw new Error('No hay una dirección disponible para abrir la navegación.');
  const travelMode = transport === 'WALK' ? 'walking' : transport === 'BICYCLE' ? 'bicycling' : 'driving';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=${travelMode}`;
}
export function buildMapUrl(point: Coordinates): string {
  if (!isValidCoordinates(point)) throw new Error('La ubicación no es válida.');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${point.latitude},${point.longitude}`)}`;
}
