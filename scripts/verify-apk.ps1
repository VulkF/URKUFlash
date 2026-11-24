param(
    [string]$ApkPath,
    [switch]$AllowLegacyTemplatePermissions
)
$ErrorActionPreference = 'Stop'
if (-not $ApkPath) { $ApkPath = Join-Path (Split-Path -Parent $PSScriptRoot) 'dist/URKUFlash-v1.0.apk' }
if (-not (Test-Path -LiteralPath $ApkPath)) { throw ('No existe APK: ' + $ApkPath) }
$resolvedApk = (Resolve-Path -LiteralPath $ApkPath).Path
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::OpenRead($resolvedApk)
try {
    $entryNames = $archive.Entries.FullName
    if ('AndroidManifest.xml' -notin $entryNames) { throw 'El archivo no contiene un manifiesto Android.' }
    if ('assets/index.android.bundle' -notin $entryNames) { throw 'Falta el bundle JavaScript/Hermes autónomo.' }
    $nativeLibraries = @($entryNames | Where-Object { $_ -match '^lib/[^/]+/libreactnative.so$' })
    if ($nativeLibraries.Count -eq 0) { throw 'El APK no contiene las bibliotecas React Native esperadas.' }
    $architectures = @($nativeLibraries | ForEach-Object { $_.Split('/')[1] })
} finally { $archive.Dispose() }
$buildTools = Get-ChildItem -LiteralPath (Join-Path $env:ANDROID_HOME 'build-tools') -Directory | Sort-Object Name -Descending | Select-Object -First 1
if (-not $buildTools) { throw 'No hay Android build-tools para verificar la firma.' }
$nativePreference = $ErrorActionPreference
try {
    $ErrorActionPreference = 'Continue'
    $signatureResult = & (Join-Path $buildTools.FullName 'apksigner.bat') verify --verbose --print-certs $resolvedApk 2>&1
    $signatureExitCode = $LASTEXITCODE
    $badgingResult = & (Join-Path $buildTools.FullName 'aapt.exe') dump badging $resolvedApk 2>&1
    $badgingExitCode = $LASTEXITCODE
    $permissionsResult = & (Join-Path $buildTools.FullName 'aapt.exe') dump permissions $resolvedApk 2>&1
    $permissionsExitCode = $LASTEXITCODE
} finally { $ErrorActionPreference = $nativePreference }
$signatureText = $signatureResult -join "`n"
$badgingText = $badgingResult -join "`n"
$permissionsText = $permissionsResult -join "`n"
if ($signatureExitCode -ne 0) { throw ('La firma APK no es válida: ' + $signatureText) }
if ($signatureText -match 'CN=Android Debug') { throw 'El APK usa la firma debug de Android y no es una release interna válida.' }
if ($badgingExitCode -ne 0 -or $permissionsExitCode -ne 0) { throw 'No se pudo inspeccionar el manifiesto del APK.' }
if ($badgingText -notmatch "package: name='ec\.urkuflash\.app' versionCode='1' versionName='1\.0\.0'") { throw 'El identificador o la versión del APK no corresponde a URKUFlash 1.0.0 (1).' }
if ($badgingText -match 'application-debuggable') { throw 'El APK es depurable; se requiere release no debuggable.' }
if ($badgingText -notmatch "application-label:'URKUFlash'") { throw 'El nombre visible de la aplicación no corresponde a URKUFlash.' }
$forbiddenPermissions = @(
    'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE',
    'android.permission.SYSTEM_ALERT_WINDOW', 'android.permission.VIBRATE',
    'android.permission.RECORD_AUDIO', 'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.ACCESS_COARSE_LOCATION'
)
$presentForbiddenPermissions = @($forbiddenPermissions | Where-Object { $permissionsText.Contains($_) })
if ($presentForbiddenPermissions.Count -gt 0 -and -not $AllowLegacyTemplatePermissions) {
    throw ('El APK conserva permisos innecesarios; regenerar prebuild con app.json actualizado: ' + ($presentForbiddenPermissions -join ', '))
}
if ($permissionsText -notmatch 'android.permission.INTERNET') { throw 'El APK carece de permiso de Internet necesario para Supabase.' }
$signatureResult | Write-Output
$badgingResult | Select-String 'package:|application-label:|native-code:|sdkVersion:'
$permissionsResult | Write-Output
Write-Host ('Arquitecturas React Native: ' + ($architectures -join ', '))
if ($presentForbiddenPermissions.Count -gt 0) { Write-Warning 'APK de primera comprobación: aún conserva permisos de plantilla. No entregar este archivo como versión final.' }
Get-FileHash -LiteralPath $resolvedApk -Algorithm SHA256 | Format-List
Write-Host 'Verificados package/version, ABI, no-debuggable, permisos, estructura, bundle autónomo y firma. Esto no sustituye las pruebas funcionales en dispositivo.'
