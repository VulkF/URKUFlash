import type { ApplicationStatus, DeliveryStatus, Transport } from '../models/types';

export const statusLabels: Record<DeliveryStatus, string> = { OPEN: 'Buscando repartidor', ASSIGNED: 'Repartidor seleccionado', PICKED_UP: 'Pedido recogido', IN_TRANSIT: 'En camino', DELIVERED: 'Entregado', CANCELLED: 'Cancelado' };
export const applicationLabels: Record<ApplicationStatus, string> = { PENDING: 'Postulación pendiente', ACCEPTED: 'Seleccionado', REJECTED: 'No seleccionado', WITHDRAWN: 'Retirada', CANCELLED: 'Cancelada' };
export const transportLabels: Record<Transport, string> = { BICYCLE: 'Bicicleta', MOTORCYCLE: 'Motocicleta', CAR: 'Automóvil', WALK: 'A pie' };
export const isTerminal = (status: DeliveryStatus) => status === 'DELIVERED' || status === 'CANCELLED';
export const nextCourierStatus = (status: DeliveryStatus): DeliveryStatus | null => ({ ASSIGNED: 'PICKED_UP', PICKED_UP: 'IN_TRANSIT', IN_TRANSIT: 'DELIVERED' } as Partial<Record<DeliveryStatus, DeliveryStatus>>)[status] ?? null;
export const formatMoney = (cents: number) => new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(cents / 100);
export const formatDate = (iso: string) => new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guayaquil' }).format(new Date(iso));
export function parseMoneyToCents(input: string): number | null {
  const normalized = input.trim().replace(',', '.');
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 1000000 ? cents : null;
}
