# URKUFlash — progreso

## 2026-11-24 — Fase 0: entorno y proyecto
- Directorio confirmado: C:\Users\Syong\URKUFlash. Vacío al inicio; sin trabajo previo que preservar.
- Detectados: Node 24.22.3, npm 11.19.1, Git 2.56.0.windows.4, Microsoft OpenJDK 17.0.21.1, Android SDK y adb.
- `rg` no está en PATH; se usarán herramientas nativas como alternativa.
- Creados AGENTS.md y PROGRESS.md; solicitado URL y clave pública Supabase sin secretos administrativos.
- Expo SDK 58.0.26, RN 0.88.1, React 19.3.0, TypeScript 6.0.3. Android SDK plataforma 37.0/build-tools 36; unos 67 GiB libres. ADB responde sin dispositivos conectados.
- Scaffold oficial conservado en .bootstrap/ (ignorado); app usa Expo Router, src/, dependencias bloqueadas en package-lock.json.
- Configuración Android, assets vectoriales y firma interna en preparación por tarea android_build. No APK verificado todavía.

## Fase 1: backend implementado; despliegue informado por usuario
- Archivos: supabase/migrations/202611240001_initial.sql, config.toml, tests/backend_contract.sql, tests/concurrency.md, scripts/test-backend.mjs, scripts/test-concurrency.mjs, docs/DATA_MODEL.md y SUPABASE_SETUP.md.
- Siete tablas, tipos, FKs, índices parciales de exclusividad, RLS y permisos mínimos; trigger Auth ignora aprobación cliente e inmoviliza rol. RPC transaccionales con locks y search_path vacío.
- Direcciones privadas y teléfonos ajenos se entregan solo a participantes autorizados mientras la entrega está activa.
- Usuario proporcionó valores públicos en .env ignorado y confirmó aplicación SQL/redirects/Confirm email sin errores.
- Ejecutado check HTTP real: /auth/v1/settings 200 con emailEnabled=true y emailAutoConfirmed=false; SELECT anónimo delivery_requests 401 permission denied (esperado). Esto no verifica flujo autenticado.
- PostgreSQL embebido PGlite: migración aplicada, repetición accidental rechazada atómicamente, 64 assertions aprobadas, fixtures revertidos. NO equivale a Auth/correo remoto o carreras multiconexión.
- Auditoría estática independiente de RLS, RPC, privacidad, locks, aprobación y estados: sin fallos críticos encontrados.

## Fases 2–4: autenticación e interfaces implementadas
- Auth real Supabase, sesión cifrada SecureStore/Android Keystore, PKCE, confirmación/reenvío, recuperación y esquema urkuflash://.
- Contexto auth, repositorios y modelos separados; recuperación valida intercambio y deduplica enlaces. Guards por sesión/rol/correo.
- Pantallas españolas Urban Tomato; dashboard con cuatro secciones, disponibilidad, perfiles editables, aprobación visible, solicitudes en centavos, postulantes y selección confirmada, retirada/cancelación, recogida/recorrido/entrega e historial.
- Fuentes: src/{app,components,context,domain,models,repositories,screens,services,theme}.
- Comprobados typecheck y lint completos (exit 0). Tres pruebas de dominio aprobadas. Los formularios y flujo Android todavía requieren prueba ejecutable en dispositivo/emulador.

## Fase 5: integración implementada; aceptación real pendiente
- Repositorios consumen REST/RPC centrales. Actualización por foco, primer plano, pull y polling cada 15s; no se depende de Realtime para estabilidad.
- Protección contra respuestas obsoletas en polling de UI.
- Falta registrar restaurante + dos repartidores reales, confirmar correos, aprobación Dashboard y completar flujo en dos dispositivos. No se han inventado cuentas ni resultados.

## Fase 6: en curso
- TypeScript y ESLint aprobados; tests de dominio 3/3 y backend 64 assertions aprobados.
- Compilación Android y verificación del APK en curso. Pendientes prueba de sesión persistente, deep links reales, standalone en dispositivo y concurrencia multiconexión.
- Resoluciones: npm tenía conflicto transitorio react-dom19.3.1 vs React19.3.0; se fijó react-dom compatible mediante expo install, sin --force. Tres advertencias moderate del árbol Expo se evaluarán antes de cerrar.
- Expo Doctor final 20/20 aprobado tras añadir peer expo-font. Export Android producción aprobado: 1282 módulos, bundle Hermes de 3.6MB en artifacts/export.
- Dispositivo real conectado/ADB autorizado: Android16, ABI arm64-v8a. Compilación release arm64 iniciada por root con firma interna, Gradle9.4.1 descargado. Una llamada inicial de subagente quedó pendiente de aprobación y fue cancelada al recuperar control; prebuild local posterior pasó en 4.9s. No se atribuye un build a aquella llamada.
- app.json bloquea permisos innecesarios plantilla; requiere siguiente prebuild antes del APK final. Primera build de diagnóstico conserva permisos plantilla y no se entregará como final sin regenerar.
- npm audit consultado: 3 moderate derivados de minimatch en @expo/fingerprint/Expo (amplificación glob, herramienta de desarrollo). La reparación automática propone downgrade incompatible a SDK52; no se ejecutó --force. No hay avisos high/critical reportados. Se documenta el pendiente de actualización upstream.
