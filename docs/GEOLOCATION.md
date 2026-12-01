# Ubicación V1.3 beta

La ubicación es opcional. La aplicación conserva las operaciones V1.0 cuando se niega el permiso, está apagado el GPS o la nueva migración no está habilitada. La capacidad `location` se consulta al backend; sin ella, se usan las RPC V1.0 y las direcciones escritas, sin intentar escribir coordenadas nuevas.

Estado al 2026-12-01: 003 y 004 ya están integradas en el proyecto autorizado tras respaldo verificado (`APPLIED_003_004_VERIFIED`). Pasaron 65 controles de metadatos y se conservaron las huellas completas de `auth.users` y de las siete tablas V1. No se cambiaron políticas RLS existentes ni configuración Auth/SMTP; las nuevas tablas tienen RLS habilitada. El fallback descrito arriba sigue siendo compatibilidad con backends anteriores, no el estado actual del proyecto. La integración de esquema no acredita todavía GPS físico.

## Datos y consentimiento

- El establecimiento puede guardar latitud, longitud y precisión opcional de su local. Las coordenadas de recogida se incluyen en la parte pública de una solicitud; las del destino permanecen en `delivery_private_details`.
- Cambiar una dirección en el formulario limpia sus coordenadas anteriores, para que no se publique una ubicación que corresponde a otra dirección. Las coordenadas manuales requieren ambos números y los rangos válidos de latitud/longitud.
- El teléfono puede obtener un punto GPS para ordenar oportunidades localmente. Ese permiso no autoriza por sí solo a compartir el punto con otros usuarios.
- «Compartir distancia para postularme» autoriza una publicación puntual mientras el repartidor está disponible y no tiene entrega activa. El restaurante obtiene exclusivamente la distancia aproximada calculada por `get_applicant_distances`, redondeada por el servidor; no recibe coordenadas de postulantes.
- «Compartir durante mi entrega» es un consentimiento independiente. Solo se inicia seguimiento con una entrega `ASSIGNED`, `PICKED_UP` o `IN_TRANSIT`, permiso válido y aplicación en primer plano. Tras cerrar sesión, ambos consentimientos efectivos deben activarse de nuevo en el teléfono, aunque la preferencia remota siga guardada.

Solo se guarda la última posición del repartidor. La RPC comprueba identidad esperada, asignación, consentimiento, frescura y rangos. No se envían coordenadas en logs ni avisos de pantalla bloqueada. El permiso de ubicación no acredita que una posición sea auténtica ni constituye una prueba de entrega.

## Ciclo de vida

`LocationProvider` contiene una única sesión de seguimiento. `trackingSession.ts` recibe muestras del GPS cada aproximadamente 10 segundos; limita publicaciones a una cada 10 segundos, evita escrituras por movimientos menores a 15 metros y permite un latido cada 30 segundos cuando el teléfono permanece quieto. Los tiempos dependen del sistema y de la conectividad; no son una garantía de tiempo real.

Al terminar/cancelar, cerrar sesión, salir del primer plano, desactivar la compartición o detectar permiso revocado/GPS apagado, se retira la suscripción y se aborta una publicación en curso. También se intenta borrar la última posición remota. Si no hay red para borrarla, el servidor aplica la expiración de 120 segundos y bloquea el acceso por estado/consentimiento; no se simula una eliminación remota exitosa.

Las suscripciones nativas que terminan de iniciarse después de la cancelación se eliminan inmediatamente. Los callbacks tardíos no publican ni cambian la interfaz de otra cuenta. El cierre de sesión invoca `stopLocationSharingForSignOut()` antes de la petición de Auth, incluso si esa petición luego falla. La verificación de `p_expected_user_id` en las RPC añade protección frente a acciones de una cuenta anterior.

La ubicación compartida se consulta mediante `get_delivery_tracking` exclusivamente por participantes de una entrega activa. La interfaz muestra antigüedad y precisión cuando existen; no presenta como actual una posición expirada. En estados terminales se ocultan el destino privado, la navegación a ese destino y la posición compartida.

## Distancias y navegación

Haversine usa una aproximación esférica de radio 6371 km. Se muestra siempre «≈ … en línea recta», sin rutas por carretera, tiempos de llegada ni tarifas calculadas. Sin un punto GPS reciente se muestran todas las oportunidades. Las solicitudes sin coordenadas se conservan al elegir «Todas»; el filtro por radio explica cuándo las deja fuera.

Se abren las [URLs oficiales de Google Maps](https://developers.google.com/maps/documentation/urls/get-started) para navegar o consultar una posición mediante una acción del usuario. No requieren clave API; si la aplicación de mapas no está instalada, el servicio puede abrirse en el navegador. No hay mapa integrado, consumo de teselas públicas ni SDK de mapas con facturación habilitada.

Los permisos y `watchPositionAsync` siguen la [documentación de Expo Location SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/location/). No se solicitan permisos de segundo plano, no se registra un servicio persistente y no se usa TaskManager. Una extensión futura con servicio de ubicación en primer plano de Android requeriría consentimiento, notificación persistente, permisos adicionales y pruebas de batería; no está activada en esta beta.

## Evidencia y pendientes

Las pruebas de `tests/geolocation.test.ts` ejecutan las funciones reales de coordenadas, Haversine, URLs, frescura y gestión de sesión con reloj y frontera GPS controlados. Comprueban límites, cancelación, callbacks tardíos y throttle. No prueban un GPS físico ni escrituras en producción.

El APK beta.2/code14 se actualizó en el teléfono mediante `adb install -r`, conservando UID y primera instalación. El usuario confirmó continuidad de cuenta y sesión, y después obtención/guardado GPS del establecimiento con permanencia al volver a Perfil. Se registra como prueba física reportada, sin solicitar coordenadas en chat. El courier operó desde el emulador con ubicación compartida desactivada; esa sesión no se presenta como sensor GPS real.

Quedan por registrar en dispositivo real: permiso denegado/GPS apagado, navegación externa, GPS del courier, consentimiento independiente, seguimiento activo, parada al fondo/logout/terminal y movimiento entre dos teléfonos. Los controles remotos de lectura/RLS pasaron41casos;14se omitieron por falta de contexto, entre ellos posiciones frescas. El APK V1.0 se conserva respaldado; push sigue desactivado y pendiente de configuración externa.
