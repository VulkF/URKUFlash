export function getErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String(error.message) : String(error ?? '');
  const known: Record<string, string> = {
    'Invalid login credentials': 'El correo o la contraseña no son correctos.',
    'Email not confirmed': 'Confirma tu correo antes de iniciar sesión.',
    'User already registered': 'Este correo ya está registrado. Inicia sesión o recupera tu contraseña.',
    'Email rate limit exceeded': 'Se alcanzó el límite de correos. Espera unos minutos y vuelve a intentarlo.',
    'Failed to fetch': 'No pudimos conectar. Comprueba tu conexión e inténtalo de nuevo.',
    'Network request failed': 'No pudimos conectar. Comprueba tu conexión e inténtalo de nuevo.',
    'Invalid Refresh Token: Refresh Token Not Found': 'Tu sesión venció. Inicia sesión de nuevo.',
  };
  for (const [key, value] of Object.entries(known)) if (message.toLowerCase().includes(key.toLowerCase())) return value;
  if (/abort|timed? ?out|timeout/i.test(message)) return 'La conexión tardó demasiado. Comprueba tu Internet e inténtalo nuevamente.';
  if (/rate limit|too many requests|security purposes.*seconds/i.test(message)) return 'Hay demasiados intentos. Espera un minuto y vuelve a intentarlo.';
  if (/password.*(weak|characters|length)/i.test(message)) return 'Elige una contraseña más segura, con al menos 8 caracteres.';
  if (/violates check constraint|invalid input syntax/i.test(message)) return 'Revisa los datos ingresados: algún campo tiene un formato o longitud no permitidos.';
  if (/schema cache|relation .* does not exist|Could not find the function/i.test(message)) return 'El backend aún no está configurado. Es necesario aplicar la migración de Supabase.';
  if (/email.*invalid|invalid.*email/i.test(message)) return 'Ingresa un correo electrónico válido.';
  if (/only send.*email|email.*not authorized/i.test(message)) return 'El servicio de correo aún no permite esta dirección. Es necesario configurar SMTP en Supabase.';
  if (/JSON object requested|0 rows/i.test(message)) return 'No encontramos este registro o ya no tienes acceso.';
  return message || 'Ocurrió un error. Inténtalo nuevamente.';
}
