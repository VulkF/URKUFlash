# Validación con cinco usuarios reales

**Estado:** plantilla sin ejecutar. Los identificadores U01–U05 reservan filas; no representan personas registradas, entrevistas ni resultados realizados.

Solicitar consentimiento para probar el prototipo y registrar observaciones anónimas. No copiar contraseñas, correos completos, teléfonos ni direcciones privadas en esta documentación. Para las entregas de prueba, usar datos acordados y no información de destinatarios ajenos al piloto.

## Preparación

- Instalar el APK autónomo en los teléfonos disponibles y registrar su versión.
- Confirmar que todos usan el mismo proyecto Supabase.
- Mantener activa la confirmación de correo y comprobar la configuración de SMTP.
- Aprobar manualmente solo los establecimientos revisados por la administración.
- Contar con al menos un establecimiento y dos repartidores para comprobar la selección exclusiva. La distribución de roles de las cinco personas se registra cuando participen.
- Hacer una entrega de prueba controlada y una cancelación separada antes de la recogida.

## Registro por participante

| Identificador reservado | Fecha y duración | Tipo de usuario real | Dispositivo / Android | Tareas realizadas | Dificultades encontradas | Retroalimentación literal autorizada | Cambios derivados / referencia |
| --- | --- | --- | --- | --- | --- | --- | --- |
| U01 | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente |
| U02 | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente |
| U03 | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente |
| U04 | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente |
| U05 | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente |

## Guion de tareas

| Rol | Tarea observable | Criterio de finalización | Resultado real / evidencia |
| --- | --- | --- | --- |
| Ambos | Explicar con sus palabras qué hace URKUFlash | Distingue solicitar un repartidor de comprar comida | Pendiente |
| Ambos | Registrar una cuenta y confirmar el correo | Accede al rol elegido desde el APK | Pendiente |
| Establecimiento pendiente | Intentar publicar antes de la aprobación | Recibe una explicación comprensible y el backend bloquea la publicación | Pendiente |
| Establecimiento aprobado | Publicar una solicitud con tarifa | La solicitud aparece en un segundo dispositivo | Pendiente |
| Dos repartidores | Activar disponibilidad y postularse a la misma solicitud | Aparecen dos postulaciones distintas y no hay duplicados por usuario | Pendiente |
| Establecimiento | Revisar perfiles y confirmar una selección | Queda un ACCEPTED y los demás pendientes pasan a REJECTED | Pendiente |
| Repartidor seleccionado | Consultar detalles y completar recogida, recorrido y entrega | Avanza por los tres pasos en orden y obtiene DELIVERED | Pendiente |
| Repartidor no seleccionado | Intentar consultar la dirección privada o avanzar la entrega | No obtiene acceso ni modifica el estado | Pendiente |
| Ambos participantes | Consultar historial y volver a abrir la aplicación | Ven el registro final y se conserva la sesión | Pendiente |
| Establecimiento | Cancelar otra solicitud antes de recogerla | Desaparece de oportunidades y actualiza las postulaciones | Pendiente |
| Establecimiento | Intentar cancelar una entrega completada | No existe acción válida y el backend rechaza el intento | Pendiente |

Las pruebas de concurrencia y permisos requieren además comprobaciones técnicas: una observación de interfaz no prueba por sí sola una política RLS. Registrar esos resultados por separado en `TESTING.md`.

## Preguntas breves al finalizar

1. ¿Qué parte te permitió entender qué hacer a continuación?
2. ¿En qué paso dudaste o necesitaste ayuda?
3. ¿Qué dato te faltó para publicar, postularte o elegir a un repartidor?
4. ¿Qué significa para ti la estimación de ingresos que aparece en el historial?
5. ¿Usarías este proceso en una entrega real? ¿Qué tendría que cambiar antes?

## Registro de mejoras

| Observación comprobada | Participantes afectados | Prioridad y motivo | Cambio implementado | Comprobación posterior |
| --- | --- | --- | --- | --- |
| Pendiente de pruebas reales | Pendiente | Pendiente | Pendiente | Pendiente |

Separar en la presentación universitaria los hallazgos observados de las hipótesis. No convertir filas pendientes en porcentajes de éxito, testimonios ni métricas de adopción.
