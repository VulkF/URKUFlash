export type Capabilities = { location: boolean; notifications: boolean; equipment: boolean };
export const legacyCapabilities: Capabilities = { location: false, notifications: false, equipment: false };
export function parseCapabilities(value: unknown): Capabilities {
  if (!value || typeof value !== 'object') return legacyCapabilities;
  const data = value as Record<string, unknown>;
  if (typeof data.schema_version !== 'number' || data.schema_version < 3) return legacyCapabilities;
  return { location: data.location === true, notifications: data.notifications === true, equipment: data.schema_version >= 4 && data.equipment === true };
}
export function isMissingCapabilities(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const data = error as { code?: unknown; message?: unknown };
  // Only an absent RPC means V1.0. Network/auth/permission errors remain errors.
  return data.code === 'PGRST202' || (data.code === '42883' && typeof data.message === 'string' && data.message.includes('get_app_capabilities'));
}
