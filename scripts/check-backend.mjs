import { readFileSync } from 'node:fs';

const env = Object.fromEntries(readFileSync('.env', 'utf8').split(/\r?\n/).filter((line) => line && !line.startsWith('#')).map((line) => { const at = line.indexOf('='); return [line.slice(0, at), line.slice(at + 1).trim()]; }));
const base = env.EXPO_PUBLIC_SUPABASE_URL;
const key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!base || !key) throw new Error('Missing public Supabase config');
for (const path of ['/auth/v1/settings', '/rest/v1/delivery_requests?select=id&limit=1']) {
  const response = await fetch(`${base}${path}`, { headers: { apikey: key }, signal: AbortSignal.timeout(20000) });
  const data = await response.json();
  console.log(path, response.status, path.startsWith('/auth') ? { emailEnabled: data.external?.email, emailAutoConfirmed: data.mailer_autoconfirm } : { code: data.code, message: data.message, rows: Array.isArray(data) ? data.length : undefined });
}
