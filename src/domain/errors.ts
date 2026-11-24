export function getErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String(error.message) : String(error ?? '');
  const detail = typeof error === 'object' && error ? error as { code?: unknown; name?: unknown; status?: unknown } : {};
  const timeoutMessage = 'La conexión tardó demasiado. La operación puede haberse completado; comprueba su estado antes de repetirla.';
  if (detail.code === 'request_timeout' || detail.name === 'TimeoutError') return timeoutMessage;
  // Auth's HTTP 500 path currently retains the message/status but drops the
  // structured server code. Keep mail failures distinct from network failures.
  if (/error sending\s+(?:(?:confirmation|recovery|magic\s*link|invite|invitation)\s+)?(?:email|link)|(?:could not|unable to|failed to) send.*(?:email|confirmation|recovery|magic|invite)|no se pudo enviar.*correo/i.test(message)) return 'El servicio de correo no pudo enviar el mensaje. Inténtalo más tarde o contacta con URKUFlash.';
  const codes: Record<string, string> = {
    invalid_credentials: 'El correo o la contraseña no son correctos.',
    email_not_confirmed: 'Confirma tu correo antes de iniciar sesión.',
    email_exists: 'Este correo ya está registrado. Inicia sesión o recupera tu contraseña.',
    user_already_exists: 'Este correo ya está registrado. Inicia sesión o recupera tu contraseña.',
    email_address_invalid: 'Ingresa un correo electrónico válido.',
    email_address_not_authorized: 'El servicio de correo todavía no puede enviar a esta dirección. Contacta con URKUFlash para completar tu registro.',
    over_email_send_rate_limit: 'Se alcanzó el límite de correos. Espera unos minutos y vuelve a intentarlo.',
    over_request_rate_limit: 'Hay demasiados intentos. Espera unos minutos y vuelve a intentarlo.',
    weak_password: 'Elige una contraseña más segura, con al menos 8 caracteres.',
    same_password: 'Elige una contraseña distinta a la que usabas antes.',
    otp_expired: 'El enlace venció o ya fue utilizado. Solicita un nuevo correo desde la aplicación.',
    flow_state_expired: 'El enlace venció. Solicita uno nuevo en este teléfono.',
    flow_state_not_found: 'Este enlace ya no está disponible. Solicita uno nuevo en este teléfono.',
    bad_code_verifier: 'No pudimos validar el enlace. Solicita uno nuevo y ábrelo en este mismo teléfono.',
    session_not_found: 'Tu sesión venció. Inicia sesión de nuevo.',
    session_expired: 'Tu sesión venció. Inicia sesión de nuevo.',
    refresh_token_not_found: 'Tu sesión venció. Inicia sesión de nuevo.',
    refresh_token_already_used: 'Tu sesión venció. Inicia sesión de nuevo.',
    signup_disabled: 'El registro no está disponible por el momento. Contacta con URKUFlash.',
    email_provider_disabled: 'El acceso por correo no está disponible por el momento. Contacta con URKUFlash.',
    user_banned: 'Tu cuenta está suspendida. Contacta con URKUFlash.',
  };
  if (typeof detail.code === 'string' && codes[detail.code]) return codes[detail.code];
  const known: Record<string, string> = {
    'Invalid login credentials': 'El correo o la contraseña no son correctos.',
    'Email not confirmed': 'Confirma tu correo antes de iniciar sesión.',
    'User already registered': 'Este correo ya está registrado. Inicia sesión o recupera tu contraseña.',
    'Database error saving new user': 'No pudimos crear tu perfil. Revisa tus datos e inténtalo más tarde. Si continúa, contacta con URKUFlash.',
    'Token has expired or is invalid': 'El enlace venció o ya fue utilizado. Solicita un nuevo correo desde la aplicación.',
    'Auth session missing': 'Tu sesión no está disponible. Inicia sesión nuevamente.',
    'permission denied': 'Tu cuenta no tiene permiso para realizar esta acción.',
    'Email rate limit exceeded': 'Se alcanzó el límite de correos. Espera unos minutos y vuelve a intentarlo.',
    'Failed to fetch': 'No pudimos conectar. Comprueba tu conexión e inténtalo de nuevo.',
    'Network request failed': 'No pudimos conectar. Comprueba tu conexión e inténtalo de nuevo.',
    'Invalid Refresh Token: Refresh Token Not Found': 'Tu sesión venció. Inicia sesión de nuevo.',
  };
  if (/timeout|timed? ?out|tardó demasiado/i.test(message)) return timeoutMessage;
  if (/abort|cancelled|canceled/i.test(message)) return 'La conexión se interrumpió. Comprueba el estado de la operación antes de intentarlo de nuevo.';
  if (/fetch failed|failed to fetch|network request failed/i.test(message)) return 'No pudimos conectar. Comprueba tu conexión e inténtalo de nuevo.';
  for (const [key, value] of Object.entries(known)) if (message.toLowerCase().includes(key.toLowerCase())) return value;
  if (/rate limit|too many requests|security purposes.*seconds/i.test(message)) return 'Hay demasiados intentos. Espera un minuto y vuelve a intentarlo.';
  if (/password.*(weak|characters|length)/i.test(message)) return 'Elige una contraseña más segura, con al menos 8 caracteres.';
  if (/violates check constraint|invalid input syntax/i.test(message)) return 'Revisa los datos ingresados: algún campo tiene un formato o longitud no permitidos.';
  if (/violates unique constraint|duplicate key/i.test(message)) return 'Este registro ya existe. Actualiza la pantalla para consultar su estado.';
  if (/schema cache|relation .* does not exist|Could not find the function/i.test(message)) return 'El servicio todavía no está listo para esta operación. Contacta con URKUFlash.';
  if (/email.*invalid|invalid.*email/i.test(message)) return 'Ingresa un correo electrónico válido.';
  if (/only send.*email|email.*not authorized/i.test(message)) return 'El servicio de correo todavía no puede enviar a esta dirección. Contacta con URKUFlash para completar tu registro.';
  if (/JSON object requested|0 rows/i.test(message)) return 'No encontramos este registro o ya no tienes acceso.';
  if (typeof detail.status === 'number' && detail.status >= 500) return 'El servicio no pudo completar la solicitud. Inténtalo más tarde o contacta con URKUFlash.';
  return message || 'Ocurrió un error. Inténtalo nuevamente.';
}
