# Comprobación de lectura con roles SQL V1.3

Ejecutado después de verificar003/004, desde una conexión administrativa nueva: **41 PASS,14 SKIP,0 FAIL**, READ ONLY y contexto restaurado. Resultado privado `.local/supabase-runtime-result.json`, con estado COMPLETE y fecha del intento actual. Los casos omitidos no cuentan como aprobados. El propietario introdujo su contraseña personalmente; no se conservó en el informe ni el chat.

Una transacción REPEATABLE READ READ ONLY selecciona internamente actores existentes, confirmados y no bloqueados. Cambia a anon/authenticated y establece los claims de petición localmente para comprobar permisos/RLS y RPC de lectura. No realiza login de Supabase Auth, firma ni valida un JWT, abre callbacks, genera eventos o prueba el teléfono. No sustituye las pruebas físicas ni las de concurrencia alojada.

El archivo no incluye fixtures, DDL, tablas temporales, inserciones ni RPC de escritura, tampoco para revertirlas después. Solo llama las lecturas get_app_capabilities, get_my_vehicle_equipment, get_delivery_courier_equipment, get_delivery_tracking y get_applicant_distances. Selecciona booleanos/conteos; los UUID de actores, contactos, direcciones, placas, notas, posiciones y tokens no aparecen en el resultado.

La salida es un JSON con pass, skip, fail y el detalle de cada comprobación. Un fallo recoge únicamente un código de razón y SQLSTATE, sin mensaje/contexto SQL crudo. ok=true significa que no falló ninguna comprobación ejecutada; los casos SKIP conservan su limitación y no cuentan como cobertura.

Comprueba acceso anónimo denegado, capabilities, lectura propia de equipamiento, expectedUID incorrecta, solicitud inexistente/ajena, preferencias propias y filas ajenas ocultas. Cuando existen los datos necesarios añade placa propia/antes de selección/durante entrega/terminal, direcciones de participantes en estados activos/terminales y tracking activo con consentimiento y posición vigente. No crea datos para cubrir un caso: una declaración/posición/asignación inexistente o ausencia de actor confirmado produce SKIP. Un guard global exige las cinco RPC de lectura de003/004: si falta una, registra FAIL aunque sus casos particulares queden SKIP.

También comprueba que el restaurante no puede enumerar directamente las tablas de vehículo, equipamiento y ubicación del courier, aunque sea un participante asignado. Estas tres lecturas cuentan solo si existen filas ajenas reales, y una posición vigente en el caso de ubicación; el acceso operativo autorizado sigue pasando por la RPC contextual.

Las transiciones de rol y los claims se limitan a la transacción. El script restablece el rol antes de publicar el JSON y termina con COMMIT; los GUC locales vuelven a sus valores previos. Ante un error SQL externo no capturado, el ejecutor debe detenerse y cerrar la conexión o hacer ROLLBACK. No reintentar automáticamente ni ejecutar contratos de fixtures en producción.

El helper preparado scripts/verify-runtime-v13.ps1 usa únicamente este archivo SQL fijo y el wrapper nativo de solo lectura ya existente. La ejecución posterior se inicia en una consola privada para que el propietario introduzca su password con SecureString; rechaza una entrada vacía y la descarta al terminar. No incluye password en argumentos, JSON, logs ni entorno persistente.

    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\verify-runtime-v13.ps1

Lee la configuración no secreta local y registra STARTED/FAILED/COMPLETE en .local/supabase-runtime-result.json, con fecha, proyecto, hash SQL y reporte sanitizado. Solo permite campos, nombres de checks, razones, estados y códigos SQLSTATE conocidos. Rechaza una salida con campos privados/inconsistentes y no conserva errores crudos. COMPLETE acredita la ejecución de las comprobaciones indicadas; los SKIP siguen pendientes.

## Validación local reproducible

    node scripts/test-runtime-readonly.mjs

Este archivo de pruebas sí utiliza fixtures exclusivamente en PostgreSQL embebido local y no dispone de conexión remota. Compara conteos y huellas de todos los campos de las tablas Auth/public/private antes/después de cada ejecución y verifica restauración de rol/claims/GUC y cierre de transacción. También verifica que el informe no contiene UUID ni marcadores privados.

Resultados locales observados:

| Escenario aislado | PASS | SKIP | FAIL |
|---|---:|---:|---:|
| Base vacía | 7 | 11 | 0 |
| Datos locales con placa y entrega activa/terminal | 52 | 3 | 0 |
| Claims previos de la sesión preservados | 52 | 3 | 0 |
| RLS desactivada deliberadamente solo en la base local | 50 | 3 | 2 detectados |
| RPC de tracking eliminada solo en la base local | 47 | 7 | 1 detectado |

Los cinco escenarios y ESLint pasaron. Los FAIL inyectados prueban que se detectan acceso indebido a preferencias ajenas y una RPC requerida ausente; no describen un fallo observado en producción. El helper PowerShell pasó AST y cuatro casos offline en una copia aislada: éxito, campo privado rechazado, reporte con FAIL y password vacía. No se ejecutó un cliente PostgreSQL ni conexión en esos cuatro casos. Posteriormente se efectuó la ejecución alojada descrita arriba; no se desplegó ni activó push.

## Resultado alojado observado

La ejecución confirmó acceso anónimo denegado, capabilities4, lectura propia y guardas de identidad/solicitud, ocultación de filas ajenas y de placas/notas en solicitudes terminadas. El restaurante no pudo enumerar las filas de vehículo/equipo del courier. Las direcciones terminales no fueron visibles para propietario ni courier. Nunca se imprimieron los valores privados.

Los14SKIP correspondieron a dispositivos push inexistentes, posiciones courier inexistentes/no frescas, filas ajenas de vehículo/equipo no presentes para el actor elegido y contextos OPEN/activos que ya no existían cuando el usuario terminó la prueba. La placa visible durante asignación y oculta antes de elegir fue confirmada por el usuario en las dos apps; esa observación se registra aparte de las consultas SQL. No se repitió ni alteró la entrega para producir cobertura artificial.
