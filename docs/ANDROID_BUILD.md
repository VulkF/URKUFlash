# Compilación Android

La versión en desarrollo actual es **1.3.0-beta.1 (versionCode13)**. El nuevo entregable es `dist/URKUFlash-v1.3.apk`; `dist/URKUFlash-v1.0.apk` permanece preservado. V1.3 sigue funcionando con el backendV1.0 y muestra las funciones nuevas como pendientes hasta la integración autorizada. Push remoto requiere configuración externa; consultar `NOTIFICATIONS.md`.

URKUFlash usa Expo SDK 58, React Native 0.88.1, React 19.3, Android Gradle Plugin 9.2.1 y Gradle Wrapper 9.4.1. La configuración nativa se genera desde `app.json` y `plugins/withReleaseSigning.js`; no se requiere mantener Android manualmente. Identificador de aplicación: `ec.urkuflash.app`. Enlaces de autenticación: `urkuflash://`.

## Requisitos

- Node.js compatible con SDK 58; entorno inspeccionado: 24.22.3 y npm 11.19.1.
- JDK 17 en `JAVA_HOME`; entorno inspeccionado: Microsoft OpenJDK 17.0.21.1. Es compatible con Gradle 9.4.1 y cumple el requisito de AGP 9.2; no se usa Java 26.
- Android SDK en `ANDROID_HOME`, plataforma Android 37 y licencias aceptadas. Gradle descarga componentes que falten cuando exista acceso a Internet y permiso de escritura en el SDK.
- Espacio suficiente para npm, Gradle y NDK. Inspección inicial: aproximadamente 67 GB libres.
- `.env` con URL y clave **pública** de Supabase; `.env.example` contiene los nombres. Nunca usar service_role.

## Generar APK autónomo

Desde la raíz del repositorio en PowerShell:

```powershell
npm.cmd ci
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\build-android.ps1
```

El script ejecuta prebuild Android sin borrar el directorio, configura `local.properties`, genera una firma interna local si aún no existe y ejecuta `app:assembleRelease`. Las arquitecturas predeterminadas son arm64-v8a, armeabi-v7a y x86_64. El APK incluye bundle JavaScript compilado con Hermes y no necesita Expo Go, Metro ni una computadora encendida. Sí necesita Internet para Supabase.

Salida actual esperada cuando la compilación termine correctamente: `dist/URKUFlash-v1.3.apk`. El script obtiene versión/code de `app.json`, verifica el APK generado **antes** de copiarlo, compara el certificado con V1.0 y comprueba las ABI solicitadas. Rechaza sobrescribir el APKV1.0 preservado y crear otra identidad de firma si falta el keystore anterior. Conserva copias de betas/logs anteriores y genera un archivo `.sha256`. La existencia del script no demuestra que el APK ya se haya generado: consultar `PROGRESS.md`.

Logs locales: `artifacts/build/release.log`. Caché Gradle: `.local/gradle/`. Ambos se excluyen de Git.

En Windows, el primer intento encontró una ruta de objeto C++ mayor de 260 caracteres en el codegen de gesture-handler. `plugins/withWindowsCmakePaths.js` configura `-DCMAKE_OBJECT_PATH_MAX=250` en CMake del módulo app y `expo.android.cmakeObjectPathMax=250` en `gradle.properties`. Expo propaga esta segunda propiedad a todos los módulos Android; así también se acortan las rutas de los procesos CMake independientes de reanimated/worklets. Sus subtargets autolinked heredan el límite y CMake acorta las rutas mediante hashes. El intento inicial con 128 no funcionó: el directorio fijo de un target ya medía 174 caracteres, y CMake conservaba la ruta completa al no poder satisfacer un límite tan pequeño. Una regeneración CMake con 250, sin compilar, produjo 61 rutas de objetos C++ con máximo 248 caracteres y la ruta problemática de gesture-handler pasó a 245. Esto verifica la configuración de rutas; el resultado final de compilación se registra por separado en `PROGRESS.md`.

Es una configuración reproducible de prebuild, no una edición de `node_modules`. No cambia el contenido funcional compilado. Si se necesita invalidar una caché CMake previa, conservar la carpeta específica `.cxx` en `artifacts/` en lugar de borrar cachés de usuario. El entorno inspeccionado ya tenía `LongPathsEnabled=1`; no se modifica el registro ni se requiere un reinicio para esta corrección.

Para comprobar la base nativa mientras se desarrolla JavaScript:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\build-android.ps1 -Configuration Debug -Architectures arm64-v8a
```

El APK Debug es solo una comprobación técnica; no es el entregable autónomo.

## Firma y continuidad de actualizaciones

La firma interna release es independiente de la clave debug de Android. Se genera con RSA de 3072 bits, alias `urkuflash-internal`. El keystore está en `.local/urkuflash-internal.jks` y la contraseña aleatoria en `.local/signing.json`, ambos ignorados por Git. El script pasa contraseñas a keytool y Gradle mediante variables de entorno, sin escribirlas en el código nativo ni mostrarlas en el log.

Respaldar **ambos archivos privados** en un lugar seguro: las actualizaciones del APK instalado deben usar la misma firma. No compartirlos con usuarios de la aplicación ni incluirlos en entregas públicas del repositorio. Esta es una distribución interna académica, no una publicación en Google Play.

El plugin de prebuild sustituye la configuración release que la plantilla vincula inicialmente a la firma debug. Sin variables de firma, la configuración release queda sin keystore y no puede producir silenciosamente una release firmada como debug.

## Verificar e instalar

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\verify-apk.ps1
adb devices -l
adb install -r dist\URKUFlash-v1.3.apk
```

La verificación comprueba `AndroidManifest.xml`, `assets/index.android.bundle`, bibliotecas React Native y arquitecturas, firma con `apksigner`, rechazo de Android Debug, ausencia de `debuggable`, package/versión correctos, certificado idéntico a V1.0, permisos mínimos y SHA-256. V1.3 permite ubicación foreground y notificaciones; prohíbe ubicación background, foreground service de ubicación, alarmas exactas, almacenamiento, superposición, vibración y micrófono. No equivale a una prueba funcional en teléfono. Para esta última se debe abrir el APK sin Metro y completar el flujo con cuentas reales y correo confirmado, más aprobación del restaurante.

Para verificar el APKV1.0 preservado con el script versionado, usar `-ApkPath dist\URKUFlash-v1.0.apk -ExpectedVersion 1.0.0 -ExpectedVersionCode 1`. Este modo es de lectura; no recompila ni modifica V1.0. El verificador acepta los formatos de certificado de apksigner antiguo y actual (`Signer #1` / `V2 Signer:`).

Durante la primera compilación de comprobación, previa a bloquear permisos de plantilla, se puede inspeccionar ese APK con `-AllowLegacyTemplatePermissions`; se advierte que es una versión de comprobación. El APK final debe pasar sin esa opción.

Se detectó un teléfono físico con Android 16 y ABI `arm64-v8a`. Se prioriza una primera release para esa arquitectura a fin de probarla en el dispositivo. El perfil predeterminado posterior incluye también `armeabi-v7a` y `x86_64` para facilitar instalaciones en otros equipos; registrar en `PROGRESS.md` las ABI que finalmente contenga el APK entregado.

Para recibir correos de confirmación o recuperación en el teléfono, autorizar `urkuflash://auth/callback` y `urkuflash://auth/reset-password` en Supabase, conforme a `SUPABASE_SETUP.md`. El esquema está registrado en el APK.

## Alternativa EAS

`eas.json` incluye perfil `preview` de distribución interna con `buildType: apk`. Usarlo requiere iniciar sesión en Expo, configurar las dos variables públicas de Supabase en el entorno preview y revisar sus condiciones o cuota. No se ha contratado ningún servicio. El flujo principal previsto es local. El plugin detecta `EAS_BUILD=true` y deja que EAS gestione su propia firma cuando no se proporcionan variables del keystore local. Para actualizar una instalación existente, importar a EAS la misma firma interna en lugar de generar otra.

Referencias oficiales: [configuración Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/config/app/), [compilación release local](https://docs.expo.dev/guides/local-app-production/), [plugins de configuración](https://docs.expo.dev/config-plugins/plugins/), [compatibilidad Gradle/JVM](https://docs.gradle.org/current/userguide/compatibility.html), [requisitos AGP 9.2](https://developer.android.com/build/releases/agp-9-2-0-release-notes), [variables de EAS](https://docs.expo.dev/eas/environment-variables/usage/), [límite de rutas CMake](https://cmake.org/cmake/help/latest/variable/CMAKE_OBJECT_PATH_MAX.html), [argumentos CMake desde Gradle](https://developer.android.com/studio/projects/gradle-external-native-builds).
