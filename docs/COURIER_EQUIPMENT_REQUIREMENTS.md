# Ampliación autorizada V1.3 — vehículo y equipamiento (2026-12-01)

El usuario informa pruebas manuales satisfactorias del flujo V1.0. Es evidencia reportada, no ejecución observada por el agente; no implica GPS/push/correo V1.3 comprobados. Continuar misma rama feature/v1.3-location-notifications, Supabase/GPS/avisos existentes e identidad Urban Tomato. Sin reconstrucción ni asignación automática. Preparar migraciones y presentar cambios remotos para revisión y autorización ANTES de aplicarlos; ningún despliegue, Auth/RLS remoto ni borrado autorizado todavía.

## Vehículo

- MOTORCYCLE y CAR: marca, modelo, color y placa completos cuando el courier decide completar identificación; referencias opcionales.
- BICYCLE: color; marca/modelo/referencias opcionales. No placa.
- WALK: ningún campo de vehículo.
- Formulario dinámico dentro del perfil existente, editable después sin nueva cuenta. Usuarios anteriores y APKV1 continúan funcionando, sin nuevos campos NOT NULL en su registro. Completar identificación es una sección opcional independiente: no bloquea login/postulación/entrega por carecer de datos. No documentación personal/licencias/fotos obligatorias.
- No poner placas en user_metadata/Auth/JWT, notificaciones o logs. Declaración propia no verificada administrativamente.

## Mi equipamiento

Tipos THERMAL_BACKPACK(Mochila térmica), RIGID_THERMAL_BOX(Caja térmica rígida), STANDARD_BACKPACK(Mochila convencional), DELIVERY_BOX(Caja o canasta de transporte), CAR_TRUNK(Maletero de automóvil), NONE(Sin equipamiento especializado).

Múltiples tipos compatibles, capacidadlitros positiva opcional por cada tipo y observaciones opcionales; no obligatorio. Decisiones rutinarias: CAR_TRUNK únicamente CAR; NONE exclusivo y sin capacidad; los otros cuatro son portables y se permiten con cualquier transporte, sin inventar límites físicos por vehículo. Lista vacía significa información aún no completada, distinta de NONE declarado. Validar duplicados, tipos desconocidos, longitud, capacidad finita/rango técnico documentado y coherencia en SQL/TypeScript.

Un cambio de transporte desde APKV1 no debe fallar por datos nuevos ni hacer visibles datos de un vehículo anterior. Conservar/invalidar datos incompatibles de forma segura, evitando borrado de usuarios, solicitudes, historial o perfiles existentes. Solo nuevas RPC autorizadas pueden escribir, con expectedUID para prevenir cambios de cuenta asíncronos.

## Restaurante / privacidad

En postulantes mostrar nombre, transporte, marca/modelo cuando existan, color, equipo/capacidad, distancia consentida existente y disponibilidad. Mantener selección manual y avisos de datos declarados/no verificados.

La placa completa solo la ve el propio courier y el restaurante que lo seleccionó para **esa entrega activa** ASSIGNED/PICKED_UP/IN_TRANSIT. Nunca otro candidato/courier/restaurante, consulta anónima, OPEN o terminal. No añadir placa a get_operational_profile generalV1, que autoriza también relaciones históricas. Usar nueva proyección RPC contextual por request_id, excluir teléfono y datos personales innecesarios; lectura canónica y limpieza de UI tras error/cancelación/terminal/cambio de cuenta. Sin consultas públicas a placas ni coordenadas privadas nuevas.

## Datos, versión y pruebas

Nueva migración004 aditiva tras001→002→003, transaccional, no editar las anteriores (aunque003 siga local). RLS tablas nuevas; datos opcionales para legacy. Capability equipment se agrega de forma independiente, false si falta004. Aprobar esquema local no autoriza aplicarlo remoto.

No nuevas dependencias. Compilar mismaV1.3 como1.3.0-beta.2/code14, package/firmaoriginal y dist/URKUFlash-v1.3.apk. APKbeta1 respaldado y tag backup/v1.3-beta.1-20261201; V1.0 intocable.

Pruebas: registros de4transportes con SQLAuthfixture claramente separado de registroAuthreal; guardar/editar vehículo; equipo multi/NONE/capacidadopcional/compatibilidad; usuarios y datos previos preservados; proyecciónrestaurante; matriz de placa anon/ajeno/candidato/seleccionadoactivo/terminal (incluida otra entrega activa con los mismos usuarios); cambios de transporte desde RPCV1; flujo completo con nueva migración sin regressión GPS/notificaciones. No inventar resultados físicos. Actualizar AGENTS/PROGRESS/docs y entregar plan remoto concreto para revisión final.
