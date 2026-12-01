# Comprobación del teléfono y prueba física V1.3

Estado de esta comprobación: el comando ADB dentro del aislamiento falló por permisos de `.android`. Root repitió `adb devices -l` con permisos adecuados: terminó con código0 y **sin dispositivos detectados**. Por eso siguen pendientes versión/firma instaladas, conservación de sesión y pruebas físicas de V1.3. No se instaló, desinstaló, reinició ni borró nada del teléfono.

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
