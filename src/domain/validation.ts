import type { Registration } from '../models/types';

export const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
export const isValidPhone = (value: string) => /^\+?[\d\s()-]{7,20}$/.test(value.trim()) && /^\d{7,15}$/.test(value.replace(/\D/g, ''));
export function validateRegistration(data: Registration): string | null {
  if (!isValidEmail(data.email)) return 'Ingresa un correo electrónico válido.';
  if (data.password.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  if (data.full_name.trim().length < 3) return 'Ingresa el nombre completo del responsable.';
  if (!isValidPhone(data.phone)) return 'Ingresa un teléfono válido.';
  if (data.role === 'RESTAURANT') {
    if (Array.from(data.business_name?.trim() ?? '').length < 2 || Array.from(data.address?.trim() ?? '').length < 5) return 'Completa el nombre comercial y una dirección de al menos 5 caracteres.';
    if (data.ruc && !/^\d{13}$/.test(data.ruc)) return 'El RUC debe tener 13 dígitos o quedar vacío si no corresponde.';
  } else {
    if (!data.transport) return 'Selecciona tu tipo de transporte.';
    if (Array.from(data.sector?.trim() ?? '').length < 2) return 'Ingresa un sector habitual de al menos 2 caracteres.';
  }
  return null;
}
