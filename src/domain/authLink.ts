export type AuthLink =
  | { mode: 'code'; code: string; recovery: boolean }
  | { mode: 'tokens'; accessToken: string; refreshToken: string; recovery: boolean }
  | { mode: 'confirmation'; recovery: false };

/** Parse only the two registered Auth callbacks. Never log the returned secrets. */
export function parseAuthLink(value: string): AuthLink | null {
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'urkuflash:' || url.hostname !== 'auth' || !['/callback', '/reset-password'].includes(url.pathname)) return null;
  const query = url.searchParams;
  const fragment = new URLSearchParams(url.hash.replace(/^#/, ''));
  const get = (key: string) => query.get(key) ?? fragment.get(key);
  if (get('error') || get('error_code') || get('error_description')) {
    // Do not echo arbitrary error_description or callback URLs containing tokens.
    const code = get('error_code');
    if (code === 'otp_expired' || code === 'access_denied') throw new Error('El enlace venció o ya fue utilizado. Solicita uno nuevo desde este teléfono.');
    throw new Error('El enlace no pudo validarse. Solicita un nuevo correo desde la aplicación.');
  }
  const recovery = url.pathname === '/reset-password' || get('type') === 'recovery';
  const code = get('code');
  if (code) return { mode: 'code', code, recovery };
  const accessToken = get('access_token'); const refreshToken = get('refresh_token');
  if (accessToken && refreshToken) return { mode: 'tokens', accessToken, refreshToken, recovery };
  if (recovery || accessToken || refreshToken) throw new Error('El enlace está incompleto. Solicita uno nuevo desde este teléfono.');
  // A confirmation completed in another browser can return without a session;
  // the user can then sign in normally. This never manufactures a session.
  return { mode: 'confirmation', recovery: false };
}
