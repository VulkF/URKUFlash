# URKUFlash V1.3 — requisitos autorizados, 2026-12-01

Esta actualización amplía V1.0; no reconstruye la aplicación. Conserva Expo SDK58, React Native, TypeScript, Supabase, identidad Urban Tomato, package ec.urkuflash.app, firma interna y usuarios/datos actuales. El usuario informa dos restaurantes registrados e interfaces estables; el flujo completo sigue pendiente de validación real y la confirmación de correo se realiza manualmente por problemas aún no diagnosticados actualmente.

## Límite de ejecución vigente

El usuario probará el flujo operativo con V1.0 en su teléfono en paralelo. Hasta que comunique resultados y autorice integración: **ninguna migración remota, cambio RLS de producción, cambio de Auth remoto, borrado de datos ni sobrescritura del APK V1.0**. Todo el desarrollo ocurre en feature/v1.3-location-notifications. Se permite preparar y probar localmente todas las funciones y nuevas migraciones incrementales. No contratar servicios de pago. Los bloqueos externos se documentan mientras se continúa con trabajo independiente.

## Respaldo previo obligatorio

Leer AGENTS/PROGRESS/README/docs, código, dependencias, configuración y esquema. Conservar APK V1.0, commit del estado actual sin secretos, etiqueta de respaldo y rama V1.3. Preservar firma privada ignorada. No modificar migraciones001/002, reiniciar BD, eliminar usuarios/solicitudes o invalidar instalaciones actuales. La instrucción V1.3 autoriza expresamente GPS, mapas/navegación y Firebase exclusivamente como transporte de notificaciones; sustituye esas exclusiones del alcance V1.0 en AGENTS.

## P0: regresión y Auth

Verificar mediante pruebas reales autorizadas y SQL local, distinguiendo evidencia: login restaurante/courier, publicar, oportunidades, postular dos couriers, seleccionar uno, recoger, recorrido, entregar, historial ambos, cancelar, privacidad, sesión persistente. Corregir errores críticos preexistentes antes de funciones nuevas; si falta intervención física en dos dispositivos, registrar pendiente y continuar tareas locales. No inventar resultados ni usar mocks como sustituto de Auth real.

Auditar signUp, confirmación/reenvío/recuperación, redirectTo, deep links Android, esquema urkuflash://, SecureStore, triggerauth.users y creación de perfiles. El SMTP535/HTTP500 anterior es antecedente, no diagnóstico del fallo actual. Separar credenciales SMTP, límites, plantillas, redirects, deep links y DB/perfiles mediante registros recientes. No pedir secretos en chat ni desactivar permanentemente confirmación/RLS. Aprobación comercial y confirmación de correo son independientes. Configuración remota solo después de autorización de integración.

## P1: ubicación

Usar expo-location compatible con SDK58, sin actualización masiva de dependencias. Restaurante obtiene/guarda GPS del establecimiento y recogida, ingresa/selecciona destino. Courier solicita permiso, obtiene ubicación actual, ve solicitudes cercanas y orden por Haversine, consulta recogida y destino autorizado, abre navegación externa. Campos GPS opcionales: negar permiso no bloquea operaciones existentes. Sin rutas/ETA inventadas; etiquetar línea recta como distancia aproximada.

Guardar lat/lon con restricciones [-90,90]/[-180,180], timestamp y precisión opcional. Pickup visible según visibilidad de solicitud; destino exacto solo propietario operativo y seleccionado tras asignación, nunca a postulantes. Courier solo escribe propia ubicación autorizada. Restaurante solo ve última ubicación del asignado durante entrega activa y su antigüedad. No leer posiciones indiscriminadamente, guardar historial completo innecesario ni publicar ubicaciones privadas en logs/push. Distancia postulantes solo con consentimiento explícito y RPC que no expone coordenadas.

## P2: seguimiento y mapas

Priorizar primer plano: intervalos razonables5–15s y distancia significativa; evitar escrituras redundantes. Compartir solo entrega activa con consentimiento; detener al terminar/cancelar, cerrar sesión, revocar permisos o salir del primer plano. No seguimiento permanente ni background obligatorio. Documentar extensión opcional de foreground service Android y requisitos sin activarlo como requisito.

Evaluar mapa integrado estable/gratuito; react-native-maps con Google SDK puede requerir clave/billing y debe informarse antes de activar gastos. No abusar teselas públicas. Navegación externa por coordenadas es alternativa funcional que no bloquea APK ni GPS. No añadir mapa integrado si requisitos externos comprometen estabilidad/entrega.

## Notificaciones por etapas

Nivel1: bandeja persistente por usuario, badge no leídas, fecha/hora, lectura y navegación a solicitud; Realtime o refresco fiable. Nivel2: expo-notifications compatible, permisosAndroid, canal, icono, manejo foreground y tap; opt-in y app funcional sin permiso. Nivel3: evaluar/implementar Expo Push Service+FCM únicamente como infraestructura de transporteAndroid; backend sigueSupabase. Preparar instrucciones EAS/Firebase si requiere externo. Tokens ligados a identidad autenticada, acceso exclusivo propietario y desvinculación al logout. Envío backend seguro preferiblemente Supabase Edge Functions, nunca secretos Firebase/service_role en APK.

Eventos canónicos confirmados por backend, idempotentes, sin confiar en eventos declarados por cliente y sin direcciones/teléfonos en lockscreen:

| Evento | Destinatarios |
|---|---|
| NEW_DELIVERY_REQUEST | Couriers disponibles/elegibles según preferencias |
| NEW_APPLICATION | Restaurante propietario |
| COURIER_SELECTED | Courier elegido |
| APPLICATION_REJECTED | Otros postulantes actualizados |
| ORDER_PICKED_UP | Restaurante propietario |
| ORDER_IN_TRANSIT | Restaurante propietario |
| ORDER_DELIVERED | Restaurante propietario |
| ORDER_CANCELLED | Couriers afectados según participación |

Notificaciones internas o locales **no** se presentan como push remotas. Evitar duplicados con claves únicas, reconocer ventana de incertidumbre de reintentos del proveedor y documentar limitaciones. Las lecturas y tokens requieren RLS.

## UI y entrega

Conservar paleta #BC332B/#E65B40/#E9AC45/#FFF8F1/#FFFFFF/#242321/#258760. Añadir campana/badge/lista, indicadoresGPS, distancias aproximadas, seguimiento/timestamp, navegación externa y mensajes permisos denegados/GPSapagado/redsinconexión. No rediseñar pantallas existentes innecesariamente. V1.3 debe funcionar con backend V1.0 hasta autorizar migración: ausencia de nuevo esquema deshabilita funciones nuevas con mensaje claro, nunca rompe flujo operativo anterior.

Incrementar version y android.versionCode; conservar package y la misma firma. Objetivo dist/URKUFlash-v1.3.apk, **nunca** sobrescribir dist/URKUFlash-v1.0.apk. Si falta función principal o configuración externa, identificar build **V1.3-beta** y documentar límites.

## Aceptación y entregables

Comprobar y registrar por separado: backupV1; arranqueAPK/sinMetro; loginexistentes; flujoentrega; permisosGPS/denegación; GPSreal; coordenadasguardadas; ordenaprox; navegacióncorrecta; trackingactivo/paradaterminal; privacidadubicación; eventosnotificación; bandejapersistente; pushfísicosiimplementado; sin duplicados; registroyconfirmacióncorreoexternoreales. Pruebas pendientes/fallidas explícitas, nunca extrapolar pruebas locales a dispositivo/producción.

Entregar APKnuevo, migracionesnuevas no destructivas, documentacióngeo/notificaciones/arquitectura/PROGRESS/pruebas/límites/configexternapendiente. P0/P1 tienen prioridad frente a mapas/push/SMTP dependientes de terceros. Trabajar autónomamente sobre decisiones menores, agrupar acciones manuales indispensables.
