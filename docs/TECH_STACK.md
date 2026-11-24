# Stack tecnológico

| Capa | Decisión y motivo |
| --- | --- |
| Cliente | React Native 0.88.1 + React 19.3.0 + TypeScript 6, una base propia Android |
| Runtime/tooling | Expo SDK 58.0.26, scaffold oficial y módulos compatibles vía expo install |
| Navegación | Expo Router, rutas src/app y guard de sesión |
| Datos | Supabase JS 2, PostgREST y RPC PostgreSQL; sin servidor adicional |
| Identidad | Supabase Auth, correo confirmado, PKCE, Android deep links |
| Criptografía PKCE | Expo Crypto nativo: CSPRNG y SHA-256; puente WebCrypto mínimo para S256 en Hermes, sin fallback a Math.random/plain |
| Sesión local | Expo SecureStore con Android Keystore; sin almacenamiento manual de contraseñas |
| Consistencia | Transacciones PostgreSQL, SELECT FOR UPDATE, unique índices parciales, RLS |
| Actualización | Polling 15s solo primer plano/foco + pull; alternativa explícita a Realtime |
| Diseño | Tema central Urban Tomato, Ionicons, safe areas y componentes reutilizables |
| Validación | TypeScript, ESLint Expo, Node test y PostgreSQL embebido PGlite |
| Distribución | Gradle release local firmado, bundle JS incrustado, APK interno |

El package-lock.json fija versiones exactas. No actualizar indiscriminadamente antes de la presentación; ejecutar expo install --check y expo-doctor después de cambiar dependencias.

El puente en src/services/crypto.ts implementa únicamente las operaciones usadas por PKCE. No es WebCrypto completo; una futura verificación JWT local con getClaims deberá usar un proveedor completo o un fallback explícito. La prueba Node verifica el vector RFC7636 y los helpers Supabase reales sustituyendo solo la frontera nativa; la prueba Android se registra por separado.

Fuentes de compatibilidad consultadas: [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/), [instalación Router](https://docs.expo.dev/router/installation/), [Supabase React Native Auth](https://supabase.com/docs/guides/auth/quickstarts/react-native), [deep links](https://supabase.com/docs/guides/auth/native-mobile-deep-linking), [SecureStore](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/).
