# Comprobación del teléfono y prueba física V1.3

Estado actual (2026-12-01): después de verificarse003/004, ADB detectó el teléfono Android16/arm64. `adb -d install -r` terminó **Success** sobre V1.0. La versión pasó de1.0.0/code1 a1.3.0-beta.2/code14, manteniendo appId10370 y primera instalación2026-11-24 01:43:15. No se desinstaló ni borró datos. El arranque COLD terminó ok en3060ms, proceso vivo; el usuario confirmó que la cuenta anterior seguía abierta. Las comprobaciones iniciales sin dispositivo y el bloqueo del aislamiento fueron anteriores a esta conexión.

Logcat se restringió al PID propio. No se observaron errores ReactNativeJS/AndroidRuntime en la revisión; sí líneas de componentes nativos/vendor (Zygote, MIUI, ashmem, planificador y rendimiento), que no se equiparan a un cierre de la app. No se capturaron otras aplicaciones ni publicaron mensajes con datos privados. GPS/equipo/avisos y flujoV1.3 siguen en aceptación guiada; conservar sus resultados reales por separado.

Resultado posterior: el usuario confirmó GPS del restaurante físico guardado, equipo persistente en courier emulado, flujo hasta el final sin novedades y avisos conservados tras reabrir. Confirmó placa oculta en postulación y visible tras seleccionar. Al cierre se volvió a consultar Logcat del PID propio: proceso vivo y0líneas ReactNativeJS/AndroidRuntime de error. El GPS/seguimiento físico del courier no se probó.

## Instalar en otro Android para la presentación

Usar el mismo `dist/URKUFlash-v1.3.apk` verificado, versión1.3.0-beta.2/code14. Copiarlo al teléfono, abrirlo y elegir **Actualizar** si ya tiene URKUFlash; conservar la instalación anterior. No hace falta Expo Go, Metro ni conexión por cable durante su uso. Iniciar sesión con una cuenta existente, comprobar Perfil y bandeja y repetir una solicitud marcada PRUEBA con la otra cuenta. El GPS es opcional y el permiso se pide al usarlo. Si Android rechaza la firma, conservar el mensaje y revisar el archivo; no desinstalar para forzar la actualización.

## Condiciones previas a instalar

1. Conservar APKV1.0, respaldo beta anterior, firma privada y respaldo de la base alojada.
2. Obtener autorización del propietario para la integración, aplicar únicamente003y004 pendientes y verificar conservación de datos/esquema. Seguir [revisión de cambios remotos](REMOTE_CHANGE_REVIEW.md).
3. Esperar la confirmación de root de que esas migraciones están aplicadas/verificadas antes de ejecutar `adb install -r`. La autorización para enumerar dispositivos no autoriza por sí sola la instalación.

No usar `adb uninstall`, `pm clear`, restablecimiento de fábrica ni borrado de datos. No consultar SharedPreferences, archivos privados, tokens, correos, placas o datos de otras aplicaciones.

## Conectar e inspeccionar sin datos personales

Conectar un cable USB de datos, desbloquear el teléfono, activar depuración USB y aceptar la autorización RSA de esta computadora en el aviso del propio Android. Si no aparece, comprobar cable/puerto y modo USB. Después:

```powershell
adb devices -l
adb -d shell getprop ro.build.version.release
adb -d shell getprop ro.product.cpu.abilist
adb -d shell dumpsys package ec.urkuflash.app | Select-String 'versionName=|versionCode=|firstInstallTime=|lastUpdateTime=|userId=|appId='
```

`unauthorized` requiere aceptar el aviso en el teléfono; `offline` no es una conexión lista. `-d` selecciona un dispositivo físico y falla si hay varios: en ese caso elegir explícitamente el teléfono acordado. No publicar identificadores de serie.

Los metadatos anteriores no prueban la persistencia de Auth ni el contenido del perfil. UID y fecha de primera instalación pueden compararse antes/después como comprobación del contenedor Android; el usuario debe confirmar su sesión y datos desde la propia app sin copiarlos a logs.

## Instalación condicionada y conservación

**Solo después de las condiciones anteriores y la indicación de root:**

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\verify-apk.ps1 -ApkPath dist\URKUFlash-v1.3.apk
adb -d install -r dist\URKUFlash-v1.3.apk
```

El verificador compara el certificado con V1.0, además de package, versión, ABI, permisos y bundle autónomo. El package sigue siendo `ec.urkuflash.app`; beta2 usa `1.3.0-beta.2` y versionCode14. `-r` solicita actualizar conservando el contenedor existente; no acredita por sí mismo que Auth o cada dato permanezcan correctos. Si Android rechaza la actualización, conservar el error y detenerse, sin desinstalar para forzarla.

## Logcat limitado a URKUFlash y sin mensajes personales

Con URKUFlash abierto, obtener su PID y escuchar únicamente ese proceso. Este ejemplo muestra solo marcadores de error permitidos, descartando los mensajes completos:

```powershell
$urkuflashAppPid = ((adb -d shell pidof ec.urkuflash.app) -split '\s+')[0]
if ($urkuflashAppPid -notmatch '^\d+$') { throw 'URKUFlash no está ejecutándose; no iniciar captura global.' }
$urkuflashSafeMarkers = 'FATAL EXCEPTION|TypeError|ReferenceError|SoLoader|UnsatisfiedLinkError|Cannot find native module|Unable to load script|Network request failed|RequestTimeoutError'
adb -d logcat "--pid=$urkuflashAppPid" -v brief 'ReactNativeJS:E' 'AndroidRuntime:E' '*:S' | ForEach-Object {
    $urkuflashMatch = [regex]::Match($_, $urkuflashSafeMarkers)
    if ($urkuflashMatch.Success) { $urkuflashMatch.Value }
}
```

Detener con Ctrl+C; si el proceso reinicia, volver a obtener su PID. No usar capturas globales de logcat ni limpiar el log del sistema. La ausencia de marcadores no demuestra una prueba completa. Si se necesita un diagnóstico más detallado, revisar/redactar por separado y no publicar JWT, contraseñas, teléfonos, direcciones, placas ni ubicaciones. No capturar otras pantallas o avisos del sistema.

## Recorrido breve de aceptación física

1. Abrir sin Metro/ExpoGo y comprobar que el usuario mantiene su sesión y datos anteriores; cerrar/reabrir la app para confirmar persistencia. Registrar únicamente resultado, versión y evidencia anónima.
2. Courier: completar y editar identificación/equipamiento opcionales. Comprobar los cuatro transportes, NONE exclusivo, litros por equipo, maletero soloCAR y ausencia de vehículo enWALK. Negarse a completar la sección no bloquea entregas.
3. Restaurante y courier en dispositivos/cuentas distintos: repetir postular→seleccionar manualmente→recoger→recorrido→entregar. El restaurante no ve la placa del postulante; solo la obtiene después de seleccionarlo y durante esa entrega activa. El courier puede consultar su propia identificación. Después de terminar/cancelar, placa y notas desaparecen para el restaurante aunque el mismo par tenga otra entrega activa.
4. GPS: conceder/denegar permiso, obtener coordenadas reales, comprobar antigüedad/distancia aproximada y navegación externa; seguimiento solo con consentimiento, entrega activa y app en primer plano. Verificar parada en background/logout/terminal.
5. Avisos: crear eventos reales autorizados, comprobar bandeja, contador, lectura y tap; denegar y luego conceder permiso local. Distinguir un aviso local de un push. Expo/FCM siguen pendientes de configuración externa: no marcar push físico como aprobado.

Registrar aprobado/fallido/pendiente por caso en `TESTING.md`/`USER_TESTING.md`. Los tests SQL y el arranque del emulador no reemplazan estas pruebas físicas.
