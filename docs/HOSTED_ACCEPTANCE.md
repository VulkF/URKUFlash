# Aceptación real contra Supabase alojado

Estado inicial: **pendiente de ejecución**. Este documento describe un runner disponible; no prueba que las cuentas, el correo ni los dispositivos hayan sido validados.

`scripts/test-hosted-flow.mjs` inicia sesión mediante Supabase Auth con tres cuentas **existentes y confirmadas**, ejecuta las operaciones reales por la Data API y guarda evidencia local sin tokens, contraseñas ni correos. No crea usuarios, no confirma correo artificialmente, no usa claves administrativas y no modifica solicitudes preexistentes.

## Preparación

1. Aplica las migraciones **001 → 002** y registra desde la app un restaurante y dos repartidores distintos. Si 001 ya estaba aplicada, ejecuta solo `202611240002_private_details_lifecycle.sql` antes de este runner.
2. Confirma realmente sus correos. Un administrador debe aprobar el restaurante en Dashboard. Si aún no está `APPROVED`, el runner termina como `PENDING_APPROVAL` sin publicar ni aprobarlo.
3. Usa cuentas dedicadas a pruebas. Los repartidores deben estar sin entregas activas; el runner verifica esta condición antes de publicar.
4. La raíz `.env` debe contener `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` públicas.
5. Crea localmente `.local/acceptance-accounts.json` con este formato, reemplazando los valores por las tres cuentas reales:

```json
{
  "restaurant": { "email": "CORREO_REAL_RESTAURANTE", "password": "CONTRASEÑA_REAL" },
  "courier1": { "email": "CORREO_REAL_REPARTIDOR_1", "password": "CONTRASEÑA_REAL" },
  "courier2": { "email": "CORREO_REAL_REPARTIDOR_2", "password": "CONTRASEÑA_REAL" }
}
```

`.local/` está excluida de Git. Mantén el archivo privado y elimínalo cuando dejes de necesitarlo. No compartas su contenido ni pegues credenciales en comandos que queden en el historial. Nunca uses una contraseña de base de datos, una clave `service_role` ni `sb_secret_…`.

## Ejecución

Desde la raíz del proyecto:

```powershell
node --env-file=.env scripts/test-hosted-flow.mjs
```

El script publica solicitudes reales con un prefijo único **TEST URKU**, tarifa informativa de **USD 0,01**, puntos ficticios explícitos de prueba y sin direcciones personales. No hay productos ni entregas físicas. Los registros de pruebas se conservan en historial; no se borran.

Solo se mutan los UUID de solicitudes creados durante esa ejecución. El cierre automático comprueba propietario y título de la ejecución y cancela únicamente las solicitudes propias que sigan `OPEN` o `ASSIGNED`. Nunca cancela después de recoger. Si una prueba falla en `PICKED_UP`/`IN_TRANSIT`, el reporte solicita completar manualmente esa entrega TEST desde la app. Se restaura la disponibilidad original y se cierran únicamente las sesiones abiertas por el runner.

## Cobertura y evidencia

- Login real y verificación de correo confirmado/rol de tres cuentas independientes; aprobación administrativa como precondición.
- Disponibilidad; publicación; privacidad anterior y durante la operación; direcciones revocadas también para el propietario tras entregar o cancelar desde OPEN/ASSIGNED.
- Dos postulaciones, prevención de duplicado, selección exclusiva, rechazo del otro y retiro propio.
- Recogida, recorrido, entrega, bloqueo de saltos o actores no autorizados e historial de ambos roles.
- Cancelación `OPEN` y `ASSIGNED`, actualización de postulaciones, desaparición de oportunidades y bloqueo de cancelación tras recogida/entrega.
- Dos carreras reales con llamadas HTTP concurrentes: candidatos distintos para una solicitud y un repartidor para dos solicitudes distintas.
- Comprobación de permisos de UPDATE sobre rol y aprobación usando filtros contradictorios (`id = X AND id <> X`): no existe ninguna fila objetivo y no puede modificarse un perfil, incluso si el servidor estuviera mal configurado. Se exige error `42501`.

La evidencia queda en `.local/hosted-acceptance-FECHA-ID.json`, con nombres de checks, resultado y UUID/títulos de pedidos TEST. Código de salida `0`: API aprobada; `2`: pendiente de aprobación administrativa; `1`: fallo o cleanup pendiente. Un resultado `PASSED_WITH_CLEANUP_PENDING` requiere revisión y no equivale a aceptación completa.

El runner **no sustituye** las pruebas de confirmación/reenvío/recuperación por correo, persistencia y pantalla de sesión Android, enlaces profundos, Realtime recibido en UI, instalación del APK, funcionamiento sin Metro ni comunicación observada entre dispositivos físicos. Esas pruebas conservan sus estados independientes en `docs/TESTING.md`.
