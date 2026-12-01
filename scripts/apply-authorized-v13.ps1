param(
    [string]$BackupDirectory = '',
    [string]$PgBinDirectory = '',
    [string]$ConnectionFile = ''
)
# LOCAL PREPARATION ONLY. Running this entry point later applies exactly 003/004.
# Dot-sourcing defines functions only, allowing credential-free orchestration tests.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'supabase-native.ps1')

function Get-UrkuAuthorizedMigration {
    param([ValidateSet('003','004')][string]$Stage)
    $approved = @{
        '003' = @('202612010003_location_notifications.sql','0A594336ACA0F291C41791996FD825040E0093B3B4E14A14F8467541C44C481B')
        '004' = @('202612010004_courier_vehicle_equipment.sql','95534FD452E375FED0A831235439254F8944CFE94E3A7D884511D1944CEC646D')
    }
    $file = Join-Path (Split-Path -Parent $PSScriptRoot) ('supabase/migrations/' + $approved[$Stage][0])
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw ('Falta el archivo autorizado ' + $Stage + '.') }
    $resolved = (Resolve-Path -LiteralPath $file).Path
    if ((Get-FileHash -LiteralPath $resolved -Algorithm SHA256).Hash -cne $approved[$Stage][1]) {
        throw ('Hash no autorizado para ' + $Stage + '; detener sin ejecutar SQL.')
    }
    return [pscustomobject]@{ Stage=$Stage; Path=$resolved; Sha256=$approved[$Stage][1] }
}

function Assert-UrkuV13Baseline {
    param($Snapshot,[int]$ServerMajor)
    if ($Snapshot.read_only -cne 'on' -or $Snapshot.database -cne 'postgres' -or
        [int][Math]::Floor([int]$Snapshot.server_version_num / 10000) -ne $ServerMajor -or
        -not $Snapshot.auth_uid_present -or -not $Snapshot.auth_jwt_present -or
        -not $Snapshot.auth_session_columns_present -or -not $Snapshot.custom_auth_trigger_present -or
        -not $Snapshot.terminal_privacy_v2_present -or $Snapshot.realtime_publication_all_tables) {
        throw 'No se confirma el baseline V1/002 requerido en transaccion read-only.'
    }
    foreach ($role in @('anon','authenticated','service_role')) {
        if ($Snapshot.roles.$role -ne $true) { throw 'Falta un rol requerido del baseline.' }
    }
    if ($Snapshot.auth_user_count -lt 0 -or $Snapshot.auth_identity_fingerprint -cnotmatch '^[0-9a-f]{32}$' -or
        $Snapshot.auth_record_fingerprint -cnotmatch '^[0-9a-f]{32}$') { throw 'Huellas Auth incompletas.' }
    foreach ($table in @('profiles','restaurant_profiles','courier_profiles','delivery_requests','delivery_private_details','delivery_applications','delivery_status_history')) {
        $entry = $Snapshot.legacy_tables.$table
        if ($null -eq $entry -or $entry.row_count -lt 0 -or $entry.fingerprint -cnotmatch '^[0-9a-f]{32}$') {
            throw 'Huellas de las siete tablas V1 incompletas.'
        }
    }
}

function Assert-UrkuV13Unchanged {
    param($Expected,$Actual)
    if ($Expected.auth_user_count -ne $Actual.auth_user_count -or
        $Expected.auth_identity_fingerprint -cne $Actual.auth_identity_fingerprint -or
        $Expected.auth_record_fingerprint -cne $Actual.auth_record_fingerprint) {
        throw 'Cambio el estado Auth respecto al respaldo; detener para revisar escrituras concurrentes, sin reparar ni restaurar.'
    }
    foreach ($table in @('profiles','restaurant_profiles','courier_profiles','delivery_requests','delivery_private_details','delivery_applications','delivery_status_history')) {
        if ($Expected.legacy_tables.$table.row_count -ne $Actual.legacy_tables.$table.row_count -or
            $Expected.legacy_tables.$table.fingerprint -cne $Actual.legacy_tables.$table.fingerprint) {
            throw 'Cambian datos V1 respecto al respaldo; detener para revisar escrituras concurrentes, sin reparar ni restaurar.'
        }
    }
}

function Get-UrkuV13BackupEvidence {
    param([string]$Directory,$Connection)
    $resolved = (Resolve-Path -LiteralPath $Directory).Path
    $manifestPath = Join-Path $resolved 'manifest.json'
    $manifestHash = (Get-Content -LiteralPath (Join-Path $resolved 'manifest.sha256') -Raw -Encoding ASCII).Trim()
    if ($manifestHash -cnotmatch '^[A-F0-9]{64}$' -or
        (Get-FileHash -LiteralPath $manifestPath -Algorithm SHA256).Hash -cne $manifestHash) { throw 'Hash del manifiesto de respaldo invalido.' }
    $manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($manifest.status -cne 'BACKUP_CREATED_NOT_RESTORE_TESTED' -or
        $manifest.projectRef -cne $Connection.projectRef -or $manifest.database -cne 'postgres' -or
        $manifest.databaseReadOnly -ne $true -or $manifest.sslMode -cne 'require' -or
        [int]$manifest.serverMajor -lt 1 -or
        [int][Math]::Floor([int]$manifest.serverVersionNumber / 10000) -ne [int]$manifest.serverMajor) {
        throw 'Respaldo incompleto, de otro proyecto o sin evidencia requerida; no aplicar.'
    }
    foreach ($schema in @('auth','public','private')) {
        if ($schema -cnotin $manifest.schemas) { throw 'El respaldo no cubre auth/public/private.' }
    }
    foreach ($tool in @('psql','pg_dump','pg_dumpall','pg_restore')) {
        if ([int]$manifest.tools.$tool.major -ne [int]$manifest.serverMajor) { throw 'El respaldo no uso todos los clientes matching-major.' }
    }
    $names = @('app-auth.dump','roles-no-passwords.sql','archive-toc.txt','preflight.json','postflight.json')
    if (@($manifest.files).Count -ne $names.Count) { throw 'Inventario de respaldo inesperado.' }
    foreach ($name in $names) {
        $entries = @($manifest.files | Where-Object { $_.name -ceq $name })
        if ($entries.Count -ne 1) { throw 'Componente de respaldo ausente o duplicado.' }
        $item = Get-Item -LiteralPath (Join-Path $resolved $name)
        if ($item.Length -le 0 -or $item.Length -ne $entries[0].bytes -or
            (Get-FileHash -LiteralPath $item.FullName -Algorithm SHA256).Hash -cne $entries[0].sha256) {
            throw 'Un archivo del respaldo cambio o esta incompleto.'
        }
    }
    $toc = Get-Content -LiteralPath (Join-Path $resolved 'archive-toc.txt') -Raw -Encoding UTF8
    $patterns = @('TABLE DATA auth users ','TABLE DATA auth identities ','TABLE DATA auth sessions ',
        'FUNCTION private handle_new_user\(\) ','FUNCTION private can_read_private_details\(uuid\) ',
        'TRIGGER auth users on_auth_user_created ',
        'INDEX public one_active_delivery_per_courier ','INDEX public one_accepted_application_per_delivery ')
    foreach ($table in @('profiles','restaurant_profiles','courier_profiles','delivery_requests','delivery_private_details','delivery_applications','delivery_status_history')) {
        foreach ($prefix in @('TABLE DATA','ACL public TABLE','ROW SECURITY','POLICY')) {
            $patterns += if ($prefix -ceq 'ACL public TABLE') { $prefix + ' ' + $table + ' ' } else { $prefix + ' public ' + $table + ' ' }
        }
    }
    foreach ($pattern in $patterns) { if ($toc -notmatch $pattern) { throw 'El TOC no acredita la cobertura de datos/seguridad requerida.' } }
    $roles = Get-Content -LiteralPath (Join-Path $resolved 'roles-no-passwords.sql') -Raw -Encoding UTF8
    if ($roles -match '(?im)\bPASSWORD\s+\x27') { throw 'El archivo de roles contiene una clausula PASSWORD no permitida.' }
    foreach ($role in @('anon','authenticated','service_role')) {
        if ($roles -notmatch ('(?im)^CREATE ROLE ' + [regex]::Escape($role) + ';')) { throw 'El respaldo no contiene los roles requeridos.' }
    }
    $before = Get-Content -LiteralPath (Join-Path $resolved 'preflight.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    $after = Get-Content -LiteralPath (Join-Path $resolved 'postflight.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach ($snapshot in @($before,$after,$manifest.preflight,$manifest.postflight)) {
        Assert-UrkuV13Baseline $snapshot ([int]$manifest.serverMajor)
        if ($snapshot.schema_003_present -or $snapshot.schema_004_present) { throw 'El respaldo no corresponde a una base anterior a 003/004.' }
        Assert-UrkuV13Unchanged $before $snapshot
    }
    return [pscustomobject]@{ ManifestSha256=$manifestHash; ServerMajor=[int]$manifest.serverMajor; Baseline=$after; RestoreTested=$manifest.restoreTested }
}

function Get-UrkuV13FailureCategory {
    param([string]$ErrorText)
    if ($ErrorText -match 'password authentication failed|SASL authentication failed') { return 'authentication_failed' }
    if ($ErrorText -match 'permission denied|must be (the )?owner|must be superuser') { return 'insufficient_permissions' }
    if ($ErrorText -match 'timeout|timed out') { return 'timeout' }
    if ($ErrorText -match 'connection|server closed|SSL SYSCALL|EOF|broken pipe|could not translate host') { return 'connection_uncertain' }
    return 'sql_or_client_error'
}

function Assert-UrkuV13Password {
    param([Security.SecureString]$Password)
    if ($null -eq $Password -or $Password.Length -eq 0) { throw 'Password vacia: no se conecta ni se admite fallback a pgpass.' }
}

function Invoke-UrkuAuthorizedMigrationFile {
    param([ValidateSet('003','004')][string]$Stage,[string]$Psql,[string]$ConnectionFile,[Security.SecureString]$Password)
    # No SQL/arguments/file parameter is accepted. Recheck the exact approved file
    # and project immediately before starting this one writer child process.
    $migration = Get-UrkuAuthorizedMigration $Stage
    $connection = Get-UrkuConnection $ConnectionFile
    Assert-UrkuV13Password $Password
    if ([IO.Path]::GetFileName($Psql) -cne 'psql.exe' -or -not (Test-Path -LiteralPath $Psql -PathType Leaf)) {
        throw 'El writer solo admite el cliente psql.exe comprobado.'
    }
    $startInfo = New-Object Diagnostics.ProcessStartInfo
    $startInfo.FileName = $Psql
    $arguments = (Get-UrkuPsqlArguments $connection) + @('--file',$migration.Path)
    $startInfo.Arguments = ($arguments | ForEach-Object { ConvertTo-UrkuNativeArgument $_ }) -join ' '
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
    $startInfo.EnvironmentVariables['PGAPPNAME'] = 'URKUFlash-authorized-003-004'
    $startInfo.EnvironmentVariables['PGOPTIONS'] = '-c default_transaction_read_only=off -c statement_timeout=120000 -c lock_timeout=10000'
    $process = New-Object Diagnostics.Process
    $process.StartInfo = $startInfo
    $pointer = [IntPtr]::Zero
    $started = $false
    try {
        $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Password)
        $startInfo.EnvironmentVariables['PGPASSWORD'] = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
        if (-not $process.Start()) { throw 'No se pudo iniciar psql.' }
        $started = $true
        $startInfo.EnvironmentVariables.Remove('PGPASSWORD')
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        $pointer = [IntPtr]::Zero
        $stdoutTask = $process.StandardOutput.ReadToEndAsync()
        $stderrTask = $process.StandardError.ReadToEndAsync()
        if (-not $process.WaitForExit(180000)) {
            $process.Kill(); $process.WaitForExit()
            return [pscustomobject]@{ Outcome='UNKNOWN'; Category='timeout'; ExitCode=$null }
        }
        $null = $stdoutTask.Result
        $errorText = $stderrTask.Result
        if ($process.ExitCode -eq 0) { return [pscustomobject]@{ Outcome='APPLIED'; Category='none'; ExitCode=0 } }
        $category = Get-UrkuV13FailureCategory $errorText
        $outcome = if ($process.ExitCode -eq 2 -or $category -in @('timeout','connection_uncertain')) { 'UNKNOWN' } else { 'FAILED' }
        return [pscustomobject]@{ Outcome=$outcome; Category=$category; ExitCode=$process.ExitCode }
    } catch {
        # Failure after Start can hide a committed transaction. Never retry.
        if ($started) {
            try { if (-not $process.HasExited) { $process.Kill(); $null=$process.WaitForExit(5000) } } catch { }
        }
        return [pscustomobject]@{ Outcome='UNKNOWN'; Category='native_process_failure'; ExitCode=$null }
    } finally {
        $startInfo.EnvironmentVariables.Remove('PGPASSWORD')
        if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
        $process.Dispose()
    }
}

function Invoke-UrkuV13ReadFile {
    param($Context,[ValidateSet('preflight','stage','postintegration')][string]$Kind,[ValidateSet('002','003','004')][string]$Stage='003')
    $fileName = switch ($Kind) { 'preflight' { 'v13-backup-preflight.sql' } 'stage' { 'verify-v13-stage.sql' } 'postintegration' { 'postintegration-v13-schema.sql' } }
    $arguments = (Get-UrkuPsqlArguments (Get-UrkuConnection $Context.ConnectionFile))
    if ($Kind -ceq 'stage') { $arguments += @('--set',('stage=' + $Stage)) }
    $response = Invoke-UrkuNative -Executable $Context.Psql -Arguments ($arguments + @('--file',(Join-Path $PSScriptRoot $fileName))) -Password $Context.Password
    if ($response.ExitCode -ne 0) { throw ('Fallo read-only: ' + (Get-UrkuV13FailureCategory $response.ErrorText) + '. No continuar ni reparar.') }
    if ($Kind -ceq 'postintegration') {
        $sha = [Security.Cryptography.SHA256]::Create()
        try { return ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($response.Output)))).Replace('-','') }
        finally { $sha.Dispose() }
    }
    try { return $response.Output.Trim() | ConvertFrom-Json } catch { throw 'Comprobacion read-only no devolvio JSON valido.' }
}

function Assert-UrkuV13Stage {
    param($Result,[ValidateSet('002','003','004')][string]$Stage)
    if ($Result.read_only -cne 'on' -or $Result.stage -cne $Stage -or $Result.ok -ne $true -or
        @($Result.checks.PSObject.Properties).Count -eq 0) { throw ('Esquema ' + $Stage + ' no verificado; detener para revision.') }
    foreach ($check in $Result.checks.PSObject.Properties) {
        if ($check.Value -ne $true) { throw ('Control de esquema ' + $Stage + ' no aprobado; detener para revision.') }
    }
}

function Save-UrkuV13Report {
    param($Context,$Report)
    $Report.updatedAtUtc = [DateTime]::UtcNow.ToString('o')
    $Report | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath $Context.ReportPath -Encoding UTF8
}

function Get-UrkuV13AggregateSnapshot {
    param($Snapshot)
    $legacy = [ordered]@{}
    foreach ($table in @('profiles','restaurant_profiles','courier_profiles','delivery_requests','delivery_private_details','delivery_applications','delivery_status_history')) {
        $legacy[$table] = [ordered]@{row_count=$Snapshot.legacy_tables.$table.row_count;fingerprint=$Snapshot.legacy_tables.$table.fingerprint}
    }
    return [ordered]@{read_only=$Snapshot.read_only;database=$Snapshot.database;server_version_num=$Snapshot.server_version_num;
        auth_user_count=$Snapshot.auth_user_count;auth_identity_fingerprint=$Snapshot.auth_identity_fingerprint;
        auth_record_fingerprint=$Snapshot.auth_record_fingerprint;legacy_tables=$legacy;
        schema_003_present=$Snapshot.schema_003_present;schema_004_present=$Snapshot.schema_004_present}
}

function Invoke-UrkuV13Sequence {
    param($Context,$Evidence,$Report)
    try {
        $before = Invoke-UrkuV13ReadFile $Context 'preflight'
        Assert-UrkuV13Baseline $before $Evidence.ServerMajor
        if ($before.schema_003_present -or $before.schema_004_present) { throw 'Ya existen objetos003/004: inspeccionar, nunca reaplicar automaticamente.' }
        Assert-UrkuV13Unchanged $Evidence.Baseline $before
        $schemaBefore = Invoke-UrkuV13ReadFile $Context 'stage' '002'
        $Report.schemaChecks['002'] = $schemaBefore
        Assert-UrkuV13Stage $schemaBefore '002'
        $Report.baselineMatched = $true
        Save-UrkuV13Report $Context $Report
        foreach ($stage in @('003','004')) {
            $Report.status = ('APPLYING_' + $stage)
            Save-UrkuV13Report $Context $Report
            $result = Invoke-UrkuAuthorizedMigrationFile -Stage $stage -Psql $Context.Psql -ConnectionFile $Context.ConnectionFile -Password $Context.Password
            $Report.migrations[$stage] = $result
            if ($result.Outcome -cne 'APPLIED') {
                $Report.status = if ($result.Outcome -ceq 'UNKNOWN') { 'UNKNOWN_STOPPED' } elseif ($stage -ceq '004') { 'PARTIAL_003_APPLIED_004_FAILED' } else { 'FAILED_003_STOPPED' }
                $Report.failureStage = $stage
                Save-UrkuV13Report $Context $Report
                return $Report
            }
            $Report.status = ('VERIFYING_' + $stage)
            Save-UrkuV13Report $Context $Report
            $snapshot = Invoke-UrkuV13ReadFile $Context 'preflight'
            Assert-UrkuV13Baseline $snapshot $Evidence.ServerMajor
            Assert-UrkuV13Unchanged $Evidence.Baseline $snapshot
            $schema = Invoke-UrkuV13ReadFile $Context 'stage' $stage
            $Report.schemaChecks[$stage] = $schema
            Assert-UrkuV13Stage $schema $stage
            $Report.verifiedStages += $stage
            Save-UrkuV13Report $Context $Report
        }
        $Report.metadataSha256 = Invoke-UrkuV13ReadFile $Context 'postintegration'
        $final = Invoke-UrkuV13ReadFile $Context 'preflight'
        $Report.finalSnapshot = Get-UrkuV13AggregateSnapshot $final
        Assert-UrkuV13Unchanged $Evidence.Baseline $final
        $Report.status = 'APPLIED_003_004_VERIFIED'
        $Report.finalFingerprintsMatched = $true
    } catch {
        # No raw native stderr or row context is persisted. The caller may inspect
        # the fixed SQL files and the recorded stage; no automatic fix/restore.
        $Report.failureStage = $Report.status
        $hasUnknown = @($Report.migrations.Values | Where-Object { $_.Outcome -ceq 'UNKNOWN' }).Count -gt 0
        $Report.status = if ($hasUnknown -or $Report.status -like 'APPLYING_*') { 'UNKNOWN_STOPPED' }
            elseif ($Report.migrations.Contains('004') -and $Report.migrations['004'].Outcome -ceq 'APPLIED') { 'APPLIED_003_004_REVIEW_REQUIRED' }
            elseif ($Report.migrations.Contains('003') -and $Report.migrations['003'].Outcome -ceq 'APPLIED') { 'PARTIAL_003_APPLIED_REVIEW_REQUIRED' }
            else { 'PREFLIGHT_STOPPED' }
        $Report.failureCategory = 'read_only_or_integrity_check_failed'
    }
    Save-UrkuV13Report $Context $Report
    return $Report
}

function Start-UrkuAuthorizedV13Integration {
    param([string]$BackupDirectory,[string]$PgBinDirectory,[string]$ConnectionFile)
    if (-not $BackupDirectory -or -not $PgBinDirectory) { throw 'Indica -BackupDirectory y -PgBinDirectory matching-major. No se conecta sin ambos.' }
    $projectRoot = Split-Path -Parent $PSScriptRoot
    if (-not $ConnectionFile) { $ConnectionFile = Join-Path $projectRoot '.local/supabase-connection.json' }
    $connection = Get-UrkuConnection $ConnectionFile
    $evidence = Get-UrkuV13BackupEvidence $BackupDirectory $connection
    $migrationEvidence = @{}
    foreach ($stage in @('003','004')) { $migrationEvidence[$stage] = (Get-UrkuAuthorizedMigration $stage).Sha256 }
    foreach ($name in @('v13-backup-preflight.sql','verify-v13-stage.sql','postintegration-v13-schema.sql')) {
        if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot $name) -PathType Leaf)) { throw 'Falta un comprobador read-only; no continuar.' }
    }
    $psql = (Resolve-Path -LiteralPath (Join-Path $PgBinDirectory 'psql.exe')).Path
    $localVersion = Invoke-UrkuNative -Executable $psql -Arguments @('--version')
    if ($localVersion.ExitCode -ne 0 -or $localVersion.Output.Trim() -notmatch '\(PostgreSQL\) ([0-9]+)\.[0-9]+' -or [int]$Matches[1] -ne $evidence.ServerMajor) {
        throw 'psql no coincide con la major del respaldo. No se conecta.'
    }
    $reportDirectory = Join-Path $projectRoot ('.local/integrations/v13/' + [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ') + '-' + [Guid]::NewGuid().ToString('N').Substring(0,8))
    New-Item -ItemType Directory -Path $reportDirectory -Force | Out-Null
    $acl = Get-Acl -LiteralPath $reportDirectory
    $acl.SetAccessRuleProtection($true,$false)
    foreach ($sid in @([Security.Principal.WindowsIdentity]::GetCurrent().User,(New-Object Security.Principal.SecurityIdentifier('S-1-5-18')))) {
        $acl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow')))
    }
    Set-Acl -LiteralPath $reportDirectory -AclObject $acl
    $report = [ordered]@{ status='PREPARING'; createdAtUtc=[DateTime]::UtcNow.ToString('o'); updatedAtUtc=$null;
        projectRef=$connection.projectRef; serverMajor=$evidence.ServerMajor; backupManifestSha256=$evidence.ManifestSha256;
        backupStatus='BACKUP_CREATED_NOT_RESTORE_TESTED'; restoreTested=$evidence.RestoreTested; authorizedHashes=$migrationEvidence;
        baselineMatched=$false; finalFingerprintsMatched=$false; migrations=[ordered]@{}; verifiedStages=@();
        schemaChecks=[ordered]@{}; finalSnapshot=$null;
        failureStage=$null; failureCategory=$null; metadataSha256=$null; automaticRetry=$false; automaticRestore=$false }
    $password = Read-Host 'Password de Database (entrada privada local; no se guarda)' -AsSecureString
    try { Assert-UrkuV13Password $password } catch { $password.Dispose(); throw }
    $context = [pscustomobject]@{ Psql=$psql; ConnectionFile=$ConnectionFile; Password=$password; ReportPath=(Join-Path $reportDirectory 'report.json') }
    try {
        Save-UrkuV13Report $context $report
        $result = Invoke-UrkuV13Sequence $context $evidence $report
        Write-Host ($result.status + ': ' + $context.ReportPath)
        if ($result.status -cne 'APPLIED_003_004_VERIFIED') { throw 'Integracion detenida. Leer report.json; nunca reintentar ni restaurar automaticamente.' }
    } finally { $password.Dispose(); $context.Password=$null }
}

if ($MyInvocation.InvocationName -ne '.') {
    Start-UrkuAuthorizedV13Integration -BackupDirectory $BackupDirectory -PgBinDirectory $PgBinDirectory -ConnectionFile $ConnectionFile
}
