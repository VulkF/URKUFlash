# Vehículo y Mi equipamiento — V1.3-beta.2

Módulo opcional dentro del perfil del repartidor existente. No requiere nueva cuenta, documentos personales, licencia ni fotografías. La información es declarada por el repartidor y **no verificada administrativamente**; no certifica capacidad física ni decide la asignación.

## Uso

En Perfil, selecciona tu transporte. Si cambió, guarda primero los datos generales con «Guardar cambios». Puedes preparar los campos dinámicos mientras tanto; el guardado de vehículo/equipo se habilita cuando coincide con el transporte registrado. Después pulsa «Guardar vehículo y equipamiento», que guarda esa sección de forma independiente. No completar la sección no bloquea postulación ni entregas.

| Transporte | Identificación al activar la sección |
|---|---|
| Motocicleta | Marca, modelo, color y placa; referencias opcionales |
| Automóvil | Marca, modelo, color y placa; referencias opcionales |
| Bicicleta | Color; marca/modelo/referencias opcionales; sin placa |
| A pie | No se muestran ni guardan datos de vehículo |

## Mi equipamiento

Se pueden declarar varios tipos: mochila térmica, caja térmica rígida, mochila convencional, caja/canasta y maletero de automóvil. El maletero solo corresponde al automóvil; los cuatro tipos portátiles pueden utilizarse con cualquier transporte. «Sin equipamiento especializado» es exclusivo, sin litros. Una lista vacía significa «sin completar», no una declaración de NONE.

Cada tipo tiene su capacidad opcional en litros y observaciones opcionales. No se suman capacidades como una carga garantizada. Validación técnica: número positivo finito, hasta dos decimales y máximo10000L; ese máximo no implica que un vehículo admita tal carga. Observaciones/referencias hasta500caracteres, marca/modelo80, color40 y placa3–20caracteres ASCIIalfanuméricos/espacios/guiones. No se comprueba validez gubernamental de placas.

Cambiar el transporte desde APKV1 oV1.3 deja inactivos el vehículo y el maletero incompatible. No borra perfiles ni historial y no reactiva automáticamente datos antiguos al volver al transporte anterior. Se requiere un guardado explícito para volver a declararlos.

## Qué ve el restaurante

Los postulantes conservan nombre, transporte y distancia aproximada consentida. Se añaden marca/modelo/color disponibles, equipamiento/capacidad y disponibilidad declarada. La selección sigue siendo manual.

| Contexto | Resumen operativo | Placa, referencias y observaciones |
|---|---|---|
| Propio repartidor | Sí | Sí, sus datos propios |
| Restaurante propietario, postulante de su solicitud | Sí | No |
| Restaurante propietario, courier seleccionado en esa entrega activa | Sí | Sí |
| Pedido terminado/cancelado o abierto, aunque exista otra entrega activa con el mismo courier | Resumen autorizado por relación | No |
| Anónimo, otro repartidor o negocio ajeno | No acceso | No acceso |

La nueva RPC valida request_id, courier_id e identidad esperada. La placa no se añade a get_operational_profile generalV1 ni a Authmetadata/JWT/notificaciones/logs. Las tablas relacionadas tienen RLSself y sin permisos directos de escritura para clientes. Los datos libres se omiten de resúmenes de postulantes porque podrían contener información privada.

Una posición o placa ya vista no puede retirarse de la memoria del destinatario. La interfaz deja de mostrar la placa cuando conoce el estado terminal, falla la validación de contexto o sale del primer plano; una operación entre dispositivos requiere refresco/conexión para comunicar cambios. La política del servidor se aplica en cada lectura.

## Estado de integración y aceptación

003 y 004 se aplicaron, en ese orden, al proyecto autorizado después del respaldo verificado. El resultado fue `APPLIED_003_004_VERIFIED`: 65 controles de metadatos aprobados y huellas completas de `auth.users` y de las siete tablas V1 iguales al respaldo. Las migraciones anteriores, las políticas RLS existentes y la configuración Auth/SMTP no se modificaron; las nuevas tablas tienen RLS habilitada. Push continúa desactivado y pendiente de configuración externa.

El APK beta.2/code14 se actualizó en el teléfono mediante `adb install -r`, conservando UID y fecha de primera instalación. El usuario confirmó que su cuenta y sesión continúan. Esto no acredita una nueva autenticación ni la edición y selección de equipo en cuentas reales. El historial de integración está en [REMOTE_CHANGE_REVIEW.md](REMOTE_CHANGE_REVIEW.md).

Como compatibilidad con otros backends anteriores, `equipment=false` mantiene operativo el perfil V1 y muestra la sección pendiente de habilitación; no describe el estado actual del proyecto integrado.

Las pruebas locales cubren validación de transportes/equipo, RLS, privacidad contextual y continuidad legacy. Su resultado final se registra en PROGRESS.md; la presentación del formulario y la aceptación sobre cuentas reales tras integración son pruebas separadas.
