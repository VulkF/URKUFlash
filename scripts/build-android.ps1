param(
    [ValidateSet('Debug','Release')][string]$Configuration = 'Release',
    [switch]$SkipPrebuild,
    [string]$Architectures = 'arm64-v8a,armeabi-v7a,x86_64'
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Instala Node.js compatible con Expo SDK 58.' }
if (-not $env:JAVA_HOME -or -not (Test-Path (Join-Path $env:JAVA_HOME 'bin\javac.exe'))) { throw 'Configura JAVA_HOME con un JDK compatible; este proyecto usa JDK 17.' }
if (-not $env:ANDROID_HOME -or -not (Test-Path $env:ANDROID_HOME)) { throw 'Configura ANDROID_HOME con el Android SDK.' }
New-Item -ItemType Directory -Force '.local','artifacts/build' | Out-Null
$env:GRADLE_USER_HOME = Join-Path $projectRoot '.local/gradle'
$env:NODE_ENV = 'production'
$env:CI = '1'
$signingFile = Join-Path $projectRoot '.local/signing.json'
if ($Configuration -eq 'Release') {
    if (-not (Test-Path '.env')) { throw 'Crea .env a partir de .env.example con URL y clave pública de Supabase antes de generar el APK.' }
    if (-not (Test-Path $signingFile)) {
        $passwordBytes = New-Object byte[] 32
        $random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
        $random.GetBytes($passwordBytes)
        $random.Dispose()
        $password = [BitConverter]::ToString($passwordBytes).Replace('-','')
        @{ alias = 'urkuflash-internal'; password = $password; keystore = 'urkuflash-internal.jks' } | ConvertTo-Json | Set-Content -LiteralPath $signingFile -Encoding UTF8
    }
    $signing = Get-Content -LiteralPath $signingFile -Raw | ConvertFrom-Json
    $env:URKUFLASH_KEYSTORE_PATH = Join-Path $projectRoot ('.local/' + $signing.keystore)
    $env:URKUFLASH_KEY_ALIAS = $signing.alias
    $env:URKUFLASH_STORE_PASSWORD = $signing.password
    $env:URKUFLASH_KEY_PASSWORD = $signing.password
    if (-not (Test-Path $env:URKUFLASH_KEYSTORE_PATH)) {
        $nativePreference = $ErrorActionPreference
        try {
            $ErrorActionPreference = 'Continue'
            & (Join-Path $env:JAVA_HOME 'bin/keytool.exe') -genkeypair -noprompt -keystore $env:URKUFLASH_KEYSTORE_PATH -storetype PKCS12 -alias $env:URKUFLASH_KEY_ALIAS -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=URKUFlash Internal, OU=Advanced Programming, O=URKUFlash, L=Urcuqui, ST=Imbabura, C=EC' -storepass:env URKUFLASH_STORE_PASSWORD -keypass:env URKUFLASH_KEY_PASSWORD
            $keytoolExitCode = $LASTEXITCODE
        } finally { $ErrorActionPreference = $nativePreference }
        if ($keytoolExitCode -ne 0) { throw 'No se pudo generar la clave local de firma.' }
    }
}
try {
    if (-not $SkipPrebuild) {
        & npx.cmd expo prebuild --platform android --no-install
        if ($LASTEXITCODE -ne 0) { throw 'Expo prebuild falló.' }
    }
    $sdkPath = $env:ANDROID_HOME.Replace('\','/')
    ('sdk.dir=' + $sdkPath) | Set-Content -LiteralPath 'android/local.properties' -Encoding ASCII
    Push-Location -LiteralPath (Join-Path $projectRoot 'android')
    try {
        $task = if ($Configuration -eq 'Release') { 'app:assembleRelease' } else { 'app:assembleDebug' }
        $logPath = Join-Path $projectRoot ('artifacts/build/' + $Configuration.ToLower() + '.log')
        $nativePreference = $ErrorActionPreference
        try {
            # Windows PowerShell 5 treats native stderr as ErrorRecord objects.
            # A Java warning must not stop a successful native process.
            $ErrorActionPreference = 'Continue'
            & .\gradlew.bat $task --no-daemon --console=plain --stacktrace '-Dorg.gradle.workers.max=4' ('-PreactNativeArchitectures=' + $Architectures) 2>&1 | Tee-Object -FilePath $logPath
            $gradleExitCode = $LASTEXITCODE
        } finally { $ErrorActionPreference = $nativePreference }
        if ($gradleExitCode -ne 0) { throw ('La compilación Android falló. Consulta ' + $logPath) }
    } finally { Pop-Location }
    if ($Configuration -eq 'Release') {
        $builtApk = Join-Path $projectRoot 'android/app/build/outputs/apk/release/app-release.apk'
        if (-not (Test-Path $builtApk)) { throw 'Gradle terminó sin producir app-release.apk.' }
        New-Item -ItemType Directory -Force dist | Out-Null
        $deliveryPath = Join-Path $projectRoot 'dist/URKUFlash-v1.0.apk'
        Copy-Item -LiteralPath $builtApk -Destination $deliveryPath -Force
        & (Join-Path $PSScriptRoot 'verify-apk.ps1') -ApkPath $deliveryPath
        Write-Host ('APK autónomo: ' + $deliveryPath)
    }
} finally {
    Remove-Item Env:URKUFLASH_STORE_PASSWORD,Env:URKUFLASH_KEY_PASSWORD -ErrorAction SilentlyContinue
}
