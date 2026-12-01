param(
    [ValidateSet('Medium_Phone_API_37.0', 'URKUFlash_Restaurante')]
    [string]$AvdName = 'Medium_Phone_API_37.0'
)

$ErrorActionPreference = 'Stop'
$packageName = 'ec.urkuflash.app'
$projectRoot = Split-Path -Parent $PSScriptRoot

function Invoke-Adb {
    param([string[]]$AdbArgs)
    # All arguments are fixed commands or emulator serials; none contain spaces.
    $process = New-Object System.Diagnostics.Process
    $process.StartInfo.FileName = $script:adbPath
    $process.StartInfo.Arguments = $AdbArgs -join ' '
    $process.StartInfo.UseShellExecute = $false
    $process.StartInfo.CreateNoWindow = $true
    $process.StartInfo.RedirectStandardOutput = $true
    $process.StartInfo.RedirectStandardError = $true
    try {
        [void]$process.Start()
        $stdout = $process.StandardOutput.ReadToEndAsync()
        $stderr = $process.StandardError.ReadToEndAsync()
        if (-not $process.WaitForExit(8000)) {
            $process.Kill()
            throw 'ADB no respondio. Cierra este lanzador e intentalo nuevamente.'
        }
        [pscustomobject]@{ ExitCode = $process.ExitCode; Output = $stdout.Result; Error = $stderr.Result }
    }
    finally { $process.Dispose() }
}

function Find-Emulator {
    $devices = Invoke-Adb -AdbArgs @('devices')
    if ($devices.ExitCode -ne 0) { throw 'No se pudo consultar ADB.' }
    foreach ($line in ($devices.Output -split '[\r\n]+')) {
        if ($line -match '^(emulator-\d+)\s+') {
            $candidate = $Matches[1]
            $name = Invoke-Adb -AdbArgs @('-s', $candidate, 'emu', 'avd', 'name')
            $reportedNames = @(($name.Output -split '[\r\n]+') | ForEach-Object { $_.Trim() })
            if ($name.ExitCode -eq 0 -and $reportedNames -contains $AvdName) {
                return $candidate
            }
        }
    }
    return $null
}

try {
    $sdkRoot = $env:ANDROID_HOME
    if ([string]::IsNullOrWhiteSpace($sdkRoot)) {
        $sdkRoot = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
    }
    $script:adbPath = Join-Path $sdkRoot 'platform-tools\adb.exe'
    $emulatorPath = Join-Path $sdkRoot 'emulator\emulator.exe'
    if (-not (Test-Path -LiteralPath $script:adbPath) -or -not (Test-Path -LiteralPath $emulatorPath)) {
        throw 'No se encontro Android SDK. Revisa ANDROID_HOME o abre Android Studio.'
    }

    $serial = Find-Emulator
    if (-not $serial) {
        $availableAvds = @(& $emulatorPath -list-avds 2>$null | ForEach-Object { $_.Trim() })
        if ($LASTEXITCODE -ne 0 -or $availableAvds -notcontains $AvdName) {
            throw "No se encontro el emulador existente $AvdName. No se ha creado ni borrado ninguno."
        }
        $logDirectory = Join-Path $projectRoot 'artifacts\device'
        [void](New-Item -ItemType Directory -Path $logDirectory -Force)
        $logPrefix = Join-Path $logDirectory ('emulator-open-' + $AvdName + '-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
        $launchArgs = @('-avd', $AvdName, '-no-audio', '-no-boot-anim', '-no-snapshot-load',
            '-no-snapshot-save', '-gpu', 'swiftshader', '-memory', '3072', '-cores', '4')
        Write-Host 'Abriendo el emulador; se conservan sus datos y cuentas...'
        $emulatorProcess = Start-Process -FilePath $emulatorPath -ArgumentList $launchArgs -WindowStyle Normal `
            -RedirectStandardOutput ($logPrefix + '.stdout.log') `
            -RedirectStandardError ($logPrefix + '.stderr.log') -PassThru
    }
    else { Write-Host 'Usando el emulador que ya esta abierto...' }

    $deadline = (Get-Date).AddSeconds(180)
    $booted = $false
    do {
        if (-not $serial) { $serial = Find-Emulator }
        if ($serial) {
            $boot = Invoke-Adb -AdbArgs @('-s', $serial, 'shell', 'getprop', 'sys.boot_completed')
            $booted = $boot.ExitCode -eq 0 -and $boot.Output.Trim() -eq '1'
        }
        if ($booted) { break }
        if ($emulatorProcess -and $emulatorProcess.HasExited) {
            throw "El emulador se cerro antes de iniciar. Revisa los registros en $logDirectory."
        }
        Start-Sleep -Seconds 2
    } while ((Get-Date) -lt $deadline)
    if (-not $booted) { throw 'Android no termino de iniciar en 3 minutos. El emulador queda abierto para revisarlo.' }

    $app = Invoke-Adb -AdbArgs @('-s', $serial, 'shell', 'pm', 'path', $packageName)
    if ($app.ExitCode -ne 0 -or $app.Output -notmatch '(?m)^package:') {
        throw 'URKUFlash no esta instalada en este emulador. No se ha reinstalado ni borrado nada.'
    }
    $launch = Invoke-Adb -AdbArgs @('-s', $serial, 'shell', 'am', 'start', '-W', '-n', "$packageName/.MainActivity")
    if ($launch.ExitCode -ne 0 -or ($launch.Output + $launch.Error) -match '(?m)^Error') {
        throw 'No se pudo abrir URKUFlash. Revisa la pantalla del emulador.'
    }
    Write-Host 'URKUFlash abierta. Puedes compartir la ventana del emulador.'
}
catch {
    Write-Host ('No se pudo completar: ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
}
