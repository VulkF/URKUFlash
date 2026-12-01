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
- Primer commit local: fe937f0 (`feat: implement URKUFlash Android MVP with secured Supabase workflow`). .env/.local/artifacts/native/dist excluidos. No se ha publicado repositorio ni contratado servicios.
- Primera compilación release: falló después de 8m47s al compilar C++ por Ninja/Windows Filename longer than260; 302 tareas ejecutadas, herramientas NDK27.1/buildtools37/CMake3.22.1 instaladas. Log conservado artifacts/build/release-attempt-1-path-limit.log. Se corrige configuración CMake, sin declarar APK generado.
- Usuario dispone de Gmail y Outlook; SMTP aún sin configurar. Se dieron instrucciones exactas para Gmail con contraseña de aplicación únicamente en Dashboard, pendiente confirmación/recepción real.
- Runner opcional scripts/test-hosted-flow.mjs y docs/HOSTED_ACCEPTANCE.md listos y lint/sintaxis aprobados; NO ejecutado. Requiere tres cuentas reales existentes confirmadas y restaurante APPROVED; credenciales solo .local ignorado.
- SMTP Gmail: se abrió panel Authentication → Emails → SMTP Settings en Brave, se prepararon solo sender name/host/puerto; el usuario introdujo su credencial y guardó. Verificado en una pestaña nueva desde servidor: URKUFlash/smtp.gmail.com/587, Save changes deshabilitado. No se leyó ni guardó la contraseña en el proyecto. Falta comprobar recepción real.
- Intento2 CMake128 aplicado realmente (cache), pero falló porque el directorio base ya tenía174 caracteres y no podía hash a128. Log release-attempt-2-path-limit.log. Se ajustó250: configure/generate real aprobado sin warnings; 61 objetos, máximo248chars,0>=260; evidencia cmake-path-250-evidence.json. Plugin permanente corregido y argumento generado sincronizado. Intento3 release arm64 en ejecución.
- Intento3 release ARM64 APROBADO: Gradle BUILD SUCCESSFUL en3m46s (530tareas). Archivo dist/URKUFlash-v1.0.apk existe, 32.911.224bytes. Verificador estricto aprobado: ec.urkuflash.app1.0.0(1), minSdk24,target36, bundleHermes, no-debuggable, sin permisos prohibidos y firma release internaRSA3072/APKv2. SHA256 inicial AADA39C70401AF8282ABEEC4102F769508CFADD45EEDBA1EF19650A5FFA38CDA. Copia preservada artifacts/apk/URKUFlash-arm64-first-release.apk.
- Instalación física INTENTADA y BLOQUEADA por teléfono: INSTALL_FAILED_USER_RESTRICTED / Install canceled by user. Se solicitó activar Instalar porUSB/aceptar aviso o elegir instalación manual. Esto no es un fallo de compilación ni prueba de arranque aprobada.
- Compilación multiABI en curso (arm64-v8a,armeabi-v7a,x86_64) mientras se espera autorización del teléfono.
- MultiABI primer intento FALLÓ al compilar reanimated armeabi-v7a: Ninja mkdir ruta larga de CSS. Se extiende configuración CMake250 a todos módulos mediante propiedad oficial expo.android.cmakeObjectPathMax; no implica fallo de la ARM64 ya generada.
- Segundo intento adb install tras confirmación de InstalarporUSB: volvió a INSTALL_FAILED_USER_RESTRICTED. Se cambia a instalación manual; el APK inicial está copiado en Descargas como URKUFlash-v1.0-arm64.apk. No hay arranque aprobado todavía.
- Auditoría Auth encontró que RN sin WebCrypto global causaba fallback auth-js a Math.random y desafío PKCE plain. Se añadió expo-crypto58, puente WebCrypto mínimo (CSPRNG nativo + SHA256), import antes createClient y test contra helpers reales Supabase/vectorRFC7636. Test usa frontera nativa sustituida por NodeWebCrypto, NO demuestra Android. Se regenerará APK antes de registrar cuentas reales.
- Release ARM64 conCrypto APROBADA en5m37s; verificador estricto aprobado,33MB, SHA256 23E8CED1EF2179C9F4D21261577A7330253D2D1BF230973FECAE486FE8476D2A. Copia artifacts/apk/URKUFlash-arm64-secure-release.apk y teléfonoDownload/URKUFlash-v1.0.apk. Se pidió instalación manual, pendiente respuesta.
- Emulador existente Medium_Phone_API_37.0 arrancado headless sin wipe de datos. Instalación del APK ARM64 en emulador: Success; amstartStatusok, PERO proceso cerró antes deJS por SoLoader libreactnative.so/ABI x86_64. No se cuenta arranqueUIaprobado. Se probará con APK multiABI nativo x86_64 (no con traducciónARM).
- Check trasCrypto: TypeScript/lint aprobados;4testsNode aprobados (incluye RFC7636/S256) y64SQL al momento. Nueva migración002 de privacidad preparada y72SQL aprobados: ambos participantes sin direcciones privadas tras estados terminales. Aplicación remota002 pendiente. UIcanReadPrivate endurecida deigualmodo para APK final.
- Usuario confirmó explícitamente arranque real del APK ARM64 seguro en teléfono tras instalación manual. Se pidió registrar restaurante, recibir/abrir correo e ingresar para verificarPENDING. Proceso nativo del teléfono sigue vivo sin errores ReactNativeJS/AndroidRuntime observados. Una captura se bloqueó correctamente por comprobación de foco: dumpsyswindowwindows no incluía foco enAndroid16; se corrigió helper a dumpsyswindow completo, sin capturar otras apps.

## Fase 6 — APK multiABI verificado y diagnóstico de registro
- Release multiABI APROBADA en7m32s (554tareas). Archivo real dist/URKUFlash-v1.0.apk,72.512.416bytes; ARM64/armeabi-v7a/x86_64. Verificador estricto aprobó firmaRSA3072/APKv2, bundle, versión, permisos y no-debuggable. SHA256:7F15F1ACC6DB7E1EAADCA92EB691EC0F31E6BB0C58E553DF612ADA1B0F75F255.
- APK multiABI instalado en emulador con éxito; arranqueCOLDok y pantalla bienvenida renderizada (artifacts/device/emulator-welcome.png), sin errores propios de proceso. Corrige el falloSoLoader de probarARM64bajotraducciónx86. No se utiliza Metro ni ExpoGo.
- Último check completo: TypeScript/lint aprobados,4/4testsNode,72assertionsSQL yExpoDoctor20/20. No extrapolar a registro/correo reales.
- Usuario confirmó ejecución remota de002: Success.No rows returned. Conservación de historial y revocación de direcciones terminales aplicada según reporte del usuario.
- Registro real restaurante NO aprobado aún: primer intento mostrófetchcanceled; siguiente error de enviarcorreo. Usuario aportóEdgeLog POST/auth/v1/signup HTTP500 2026-11-24T07:06:38.490Z (02:06:38Bogotá); los checkpointsPostgres aportados son mensajesnormales, no error del trigger. Falta event_message/error del servicioAuth para distinguirSMTP/template/DB.
- Se revisa timeoutcliente: global20s puede cancelar una peticiónAuth antes del errorreal del servicio de correo. Corrección en curso: deadlineAuth60s, REST20s, sin reintentar signup automáticamente; mensajes españoles y diagnósticos sin datos sensibles.
- No se desactiva confirmación, RLS ni verificaciones para ocultar el falloSMTP. No se solicitan contraseñasGmail/Supabase/service_role.

## Corrección de red y diagnóstico Auth
- Integrado src/services/request.ts: Auth60s, REST20s; señales externas respetadas y timers/listeners limpiados. Auth JSON conserva su Response original y el plazo incluye su cuerpo; sin reintentos automáticos. Logs limitados a operación, duración, estado y UUID de petición, sin URL, datos de usuario ni secretos.
- src/domain/errors.ts distingue timeout, cancelación, red y fallos de correo/HTTP500 de Auth con mensajes españoles. Nueve pruebas de regresión de red aprobadas contra Request/Response y el manejo real de errores de auth-js instalado.
- Registro courier exige sector de mínimo2caracteres como SQL. Mínimos Unicode de sector/nombre comercial/dirección alineados con char_length de PostgreSQL; cuatro pruebas de dominio aprobadas. Este borde no explica el error del restaurante observado sin su detalle Auth.
- Preparados scripts/supabase-auth-diagnostics.sql (solo lectura, conteos/esquema/permisos sin datos personales) y docs/AUTH_SMTP_DIAGNOSTICS.md. Script validado en PostgreSQL embebido, NO ejecutado en producción; no se cambió SMTP ni esquema alojado.
- Nueva release multiABI con el ajuste de red APROBADA en1m23s (554tareas,49ejecutadas/505cacheadas). Verificador de firma/bundle/versión/ABIs/permisos aprobado. dist/URKUFlash-v1.0.apk:72.520.096bytes, SHA256:56CD7EDCE1F228D6F507B177F88E5A25F7851853265BE1F5774C8E7849B4AEFC.
- APK actualizado copiado al teléfono porUSB como Download/URKUFlash-v1.0-actualizado.apk; instalación manual pendiente del usuario. Emulador actualizado conSuccess; arranqueCOLDok y bienvenida observada en artifacts/device/emulator-auth-timeout-update.png, sinMetro.
- Check final completo aprobado: TypeScript, ESLint,14/14testsNode y72assertionsSQL. La prueba de red en Node y el arranque nativo no acreditan envío SMTP exitoso.
- Usuario aportó el Auth.error auténtico: `SMTP 535 5.7.8 Username and Password not accepted`, con `error_code=unexpected_failure`. Causa confirmada del fallo de envío: Gmail rechaza la autenticación con las credenciales SMTP configuradas.
- Todavía no se ha corregido la credencial SMTP ni demostrado envío, recepción o confirmación real. El propietario debe guardar la corrección directamente en Supabase sin compartir secretos. No se ha declarado solucionado SMTP ni completado el flujo del MVP.

## Registro informado y aprobación administrativa
- Posteriormente el usuario informa que ya puede crear el emprendimiento sin errores y que la app muestra «Aprobación pendiente». Se registra ese avance; no se ha observado por separado la recepción del correo, el enlace ni la aprobación del negocio.
- Nueva comprobación pública alojada: auth/settings200, emailEnabled=true, emailAutoConfirmed=false; SELECT anónimo delivery_requests401/42501 esperado. No se enviaron correos ni crearon cuentas desde herramientas.
- Aprobación manual: Table Editor → restaurant_profiles → fila del negocio → approval_status=APPROVED → guardar. Después Inicio en Android y deslizar hacia abajo para actualizar. No se aprobó ninguna fila desde herramientas.
- No existe aviso por correo al administrador para altas de restaurantes en esta versión; el Gmail SMTP es el remitente de los mensajes Auth. Confirmación de correo y aprobación comercial son pasos independientes.

## 2026-12-01 — V1.3, respaldo y aislamiento
- Usuario autoriza ampliar V1.0 con ubicación/notificaciones, conserva prueba manual paralela y prohíbe cambios remotos hasta integración autorizada. Requisitos y prioridades en docs/V1_3_REQUIREMENTS.md.
- Respaldo previo completado: commit a141d48, etiqueta backup/v1.0-20261201 y rama feature/v1.3-location-notifications. Bundle Git en artifacts/backups/v1.0-20261201/URKUFlash-source.bundle. Copia APK artifacts/backups/v1.0-20261201/URKUFlash-v1.0.apk verificada igual al original, SHA256 56CD7EDCE1F228D6F507B177F88E5A25F7851853265BE1F5774C8E7849B4AEFC.
- Firma original conservada y copia privada en .local/backups/v1.0-20261201/ ignorada. Ningún secreto en Git. dist/URKUFlash-v1.0.apk no se modifica.
- Inspección: Expo58.0.26/RN0.88.1, siete tablas y RPCV1, migraciones001/002,14pruebasNode+72assertionsSQL previas. Dos restaurantes y confirmaciones manuales reportados por usuario; el SMTP535 histórico no demuestra causa actual. Se prepara validación local nueva y diagnóstico Auth sin cambios remotos.

## V1.3 — implementación y aceptación local completadas
- Usuario confirma que no dispone deExpo/EAS/Firebase y reporta no500actuales. No se crearon cuentas externas, cambiaron ajustes Auth ni contactó/modificóSupabase remoto. Confirmación de correo real sigue pendiente de una prueba distinta de la validación manual.
- Dependencias nuevas únicamenteSDK58 compatibles: expo-location~58.0.23, expo-notifications~58.1.10, expo-device~58.0.5, expo-application~58.1.2. Aviso crítico nuevo cross-spawn Windows corregido a7.1.2; auditoríaonline resultante3moderate de toolingprevio, sin downgradeSDK.
- Ubicación cliente: permisosopcionales, camposGPS/manuales, Haversine/radios/ordenaprox, navegaciónexterna, consentimientos separados, una sesiónforeground10s/movimiento15m/latido30s. Stop/logout/background/revocación/terminal y descarte de callbacks tardíos; sin trayectoria permanente ni background.
- Notificaciones: bandejapersistente/badge/lectura/fecha/tapcanónico, Realtime+poll15s, canalAndroid/icono96/optinlocal. Pushcliente/Edgefunc/outbox preparados pero FCM/EAS no configurados: se identifica como beta, sin simular pushreal.
- Nueva003aditiva: coords+accuracy+fechas, consentimientos, última posiciónTTL120s, RLSsoloowner/proyeccionesautorizadas, destinoenprivadobajo002; triggerscanónicos8eventos, clavesúnicas, tokensporinstalación/sesión/binding, lease15min, flagprivadoOFF, workerrole-only. RPCV1 originales y001/002 intactos. Ninguna migración remota aplicada.
- Seguridad auditada entre agentes/root: se corrigieron cambios de cuenta durantePerfil/NuevaSolicitud/preferencias/lecturas/token medianteexpectedUIDobligatoria+nativosguards; bindingviejo no envía/revoca tokennuevo; refreshviejo no reactiva avisos traslogoutfallido. POSTambiguo no se reintenta, receipts nunca vuelven aSEND. Auth parser manejaquery+fragment ysolo callbacks exactos.
- Checks finales: TypeScript/lintPASS;40/40Node;175SQL(72V1+103V13);21upgrade con datospre003preservados y operacionesV1continuadas; Deno2.9.6checkEdge2filesPASS. Tests HTTP/nativos unitarios no acreditan correo/GPS/push físico ni concurrencia alojada.
- ExpoDoctor19/20: configuración dinámica corregida; único check restante recomiendaExpo58.1.0/Crypto58.0.9/Router58.0.33/Splash58.0.15. No se actualizó el SDKexistente ni se ocultó recomendación. Sin erroresdetipos/lint/compilación.
- ReleasefinalAPROBADA1m57,554tareas. dist/URKUFlash-v1.3.apk:73.449.820bytes, versión1.3.0-beta.1/code13, SHA2568DDBF918238708B5B3A03F08FB38D4B47BDE2CAD19BE5C93D8B9C4E65E7407CD; .sha256adjunto. CertificadoRSA3072/APKv2idénticoV1.0 e35fdf09fd4e9de99096c4b43b2b9d749fcedb12f95c82f8ac68fd86a0b6e5ac. ABIsarm64/armv7/x86_64, no-debug, bundleHermes, permisosforeground y notifs sinbackgroundGPS.
- Emuladorfinal: instalaciónSuccess, COLDstart2706ms, versión13comprobada, proceso3668vivo sinAndroidRuntime/ReactNativeJSerrors; bienvenida vista en artifacts/device/v13-beta-final-welcome.png. SystemUIANRprevio recuperado mediantecoldboot3GBsinborrardatos; no se cuenta como falloApp. No se instaló/aprobó V1.3 en teléfono físico.
- V1.0 mantieneSHA256original56CD7EDCE1F228D6F507B177F88E5A25F7851853265BE1F5774C8E7849B4AEFC. Scriptsbuild/verify impiden sobrescribirla y exigen mismacert/versión/ABIs antescopiarbeta. Bundle incluyeguardfinal y módulosGPS/avisos, excluyeEdgeFunction.
- Entregablesdocs: V1_3_REQUIREMENTS/TESTING, GEOLOCATION, NOTIFICATIONS, LOCATION_NOTIFICATIONS_DATA_MODEL, AUTH_V1_3 y arquitectura/pipeline/stack/límitesactualizados. Templatefuturo scripts/configure-push-scheduler.sql preparado NOejecutado, sinsecretos; necesitaautorización/configexterna.
- Pendiente antesintegración: resultadosmanualesV1 delusuario y autorizaciónexpresa. Después003ypruebasreales deLogin/entrega/GPS/permisos/navegación/bandejapersistente/correo. Push/mapaintegrado quedanP2externo; navegaciónexternafuncional preparada. No se declara completado el flujo real ni despliegue deV1.3.
