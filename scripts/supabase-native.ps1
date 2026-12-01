# Shared local helpers. Dot-sourcing defines functions only; no connection is made.
Set-StrictMode -Version Latest

function Get-UrkuConnection {
    param([string]$ConnectionFile)
    $expectedRef = 'owxzkppqhbruwljzztlt'
    $connection = Get-Content -LiteralPath $ConnectionFile -Raw -Encoding UTF8 | ConvertFrom-Json
    $allowedKeys = @('projectRef','host','port','database','user')
    foreach ($property in $connection.PSObject.Properties.Name) {
        if ($property -notin $allowedKeys) { throw 'El JSON de conexion contiene campos no admitidos. No guardes passwords ni URI.' }
    }
    if ([string]$connection.projectRef -cne $expectedRef) { throw 'El proyecto no coincide con el autorizado.' }
    $databaseHost = [string]$connection.host
    $databaseUser = [string]$connection.user
    $direct = $databaseHost -ceq ('db.' + $expectedRef + '.supabase.co') -and $databaseUser -ceq 'postgres'
    $pooler = $databaseHost -cmatch '^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$' -and $databaseUser -ceq ('postgres.' + $expectedRef)
    if (-not ($direct -or $pooler) -or [int]$connection.port -ne 5432 -or [string]$connection.database -cne 'postgres') {
        throw 'Usa el host directo del proyecto o Session pooler postgres.<ref>, puerto 5432 y database postgres.'
    }
    return $connection
}

function ConvertTo-UrkuNativeArgument {
    param([AllowEmptyString()][string]$Value)
    # CommandLineToArgvW-compatible quoting, including embedded quotes/trailing slashes.
    return '"' + [regex]::Replace([regex]::Replace($Value, '(\\*)"', '$1$1\"'), '(\\+)$', '$1$1') + '"'
}

function Invoke-UrkuNative {
    param(
        [string]$Executable,
        [string[]]$Arguments,
        [Security.SecureString]$Password,
        [int]$TimeoutSeconds = 120
    )
    $startInfo = New-Object Diagnostics.ProcessStartInfo
    $startInfo.FileName = $Executable
    $startInfo.Arguments = ($Arguments | ForEach-Object { ConvertTo-UrkuNativeArgument $_ }) -join ' '
    $startInfo.UseShellExecute = $false
    $startInfo.CreateNoWindow = $true
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true
    $startInfo.StandardOutputEncoding = New-Object Text.UTF8Encoding($false)
    $startInfo.StandardErrorEncoding = New-Object Text.UTF8Encoding($false)
    foreach ($name in @('PGPASSWORD','PGPASSFILE','PGSERVICE','PGSERVICEFILE','PGHOSTADDR','PGOPTIONS','PGSSLMODE','PGSSLROOTCERT','PGSSLCERT','PGSSLKEY')) {
        $startInfo.EnvironmentVariables.Remove($name)
    }
    $startInfo.EnvironmentVariables['PGSSLMODE'] = 'require'
    $startInfo.EnvironmentVariables['PGCONNECT_TIMEOUT'] = '15'
    $startInfo.EnvironmentVariables['PGCLIENTENCODING'] = 'UTF8'
    $startInfo.EnvironmentVariables['PGAPPNAME'] = 'URKUFlash-readonly-backup'
    $startInfo.EnvironmentVariables['PGOPTIONS'] = '-c default_transaction_read_only=on -c statement_timeout=120000 -c lock_timeout=10000'
    $process = New-Object Diagnostics.Process
    $process.StartInfo = $startInfo
    $passwordPointer = [IntPtr]::Zero
    try {
        if ($Password) {
            $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Password)
            $startInfo.EnvironmentVariables['PGPASSWORD'] = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
        }
        if (-not $process.Start()) { throw 'No se pudo iniciar el cliente PostgreSQL.' }
        $startInfo.EnvironmentVariables.Remove('PGPASSWORD')
        if ($passwordPointer -ne [IntPtr]::Zero) {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
            $passwordPointer = [IntPtr]::Zero
        }
        $stdoutTask = $process.StandardOutput.ReadToEndAsync()
        $stderrTask = $process.StandardError.ReadToEndAsync()
        if (-not $process.WaitForExit($TimeoutSeconds * 1000)) {
            $process.Kill()
            $process.WaitForExit()
            throw 'El cliente excedio el plazo. No se declara completado ningun respaldo.'
        }
        return [pscustomobject]@{ ExitCode=$process.ExitCode; Output=$stdoutTask.Result; ErrorText=$stderrTask.Result }
    } finally {
        $startInfo.EnvironmentVariables.Remove('PGPASSWORD')
        if ($passwordPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer) }
        $process.Dispose()
    }
}

function Assert-UrkuNativeSuccess {
    param($Result,[string]$Stage)
    if ($Result.ExitCode -eq 0) { return }
    $category = 'native_error'
    if ($Result.ErrorText -match 'password authentication failed|SASL authentication failed') { $category='authentication_failed' }
    elseif ($Result.ErrorText -match 'permission denied|must be (the )?owner|must be superuser') { $category='insufficient_permissions' }
    elseif ($Result.ErrorText -match 'could not translate host name|Name or service not known') { $category='dns_failed' }
    elseif ($Result.ErrorText -match 'timeout|timed out') { $category='timeout' }
    elseif ($Result.ErrorText -match 'SSL|certificate|TLS') { $category='tls_failed' }
    # Do not print raw stderr: it can include query context or private row values.
    throw ('Fallo en ' + $Stage + ': ' + $category + ' (exit ' + $Result.ExitCode + '). No se completo el respaldo.')
}

function Get-UrkuPsqlArguments {
    param($Connection)
    return @('--no-psqlrc','--no-password','--quiet','--tuples-only','--no-align','--set=ON_ERROR_STOP=1',
        '--host',[string]$Connection.host,'--port','5432','--username',[string]$Connection.user,'--dbname','postgres')
}
