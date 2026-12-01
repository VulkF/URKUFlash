param(
    [string]$ConnectionFile = '',
    [string]$PgBinDirectory = ''
)
# Preparation only. The owner types the password in a private local console.
# Uses the existing immutable native helper and a FIXED read-only SQL file.
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
if (-not $ConnectionFile) { $ConnectionFile = Join-Path $projectRoot '.local/supabase-connection.json' }
if (-not $PgBinDirectory) { $PgBinDirectory = Join-Path $projectRoot '.local/tools/pgsql17/bin' }
. (Join-Path $PSScriptRoot 'supabase-native.ps1')
$connection = Get-UrkuConnection $ConnectionFile
$sqlPath = Join-Path $PSScriptRoot 'runtime-v13-readonly.sql'
$psqlPath = Join-Path $PgBinDirectory 'psql.exe'
if (-not (Test-Path -LiteralPath $psqlPath -PathType Leaf) -or -not (Test-Path -LiteralPath $sqlPath -PathType Leaf)) {
    throw 'Falta psql.exe o el archivo fijo de comprobacion de lectura.'
}
$psqlPath = (Resolve-Path -LiteralPath $psqlPath).Path
$outputPath = Join-Path $projectRoot '.local/supabase-runtime-result.json'
$result = [ordered]@{
    status='STARTED'; checkedAtUtc=[DateTime]::UtcNow.ToString('o');
    projectRef=[string]$connection.projectRef; host=[string]$connection.host;
    operation='RUNTIME_READ_ONLY_V13'; sqlSha256=(Get-FileHash -LiteralPath $sqlPath -Algorithm SHA256).Hash
}
$result | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $outputPath -Encoding UTF8
$securePassword = $null
$failureCategory = 'runtime_failed'
try {
    $securePassword = Read-Host 'Database password para SOLO LECTURA (entrada privada; no se guarda)' -AsSecureString
    if ($securePassword.Length -eq 0) { $failureCategory='empty_password'; throw 'La password no puede estar vacia.' }
    $native = Invoke-UrkuNative -Executable $psqlPath -Arguments ((Get-UrkuPsqlArguments $connection) + @('--file',$sqlPath)) -Password $securePassword -TimeoutSeconds 120
    Assert-UrkuNativeSuccess $native 'runtime solo lectura'
    $failureCategory = 'invalid_runtime_report'
    $report = $native.Output.Trim() | ConvertFrom-Json
    $allowedFields = @('read_only','ok','pass','skip','fail','checks','existing_role_actors_selected',
        'restaurant_actor_selected','courier_actor_selected','initial_role_restored','auth_login_tested',
        'signed_jwt_tested','physical_device_tested','write_rpcs_called')
    if ($null -eq $report -or $report -is [array]) { throw 'Formato inesperado.' }
    foreach ($name in $allowedFields) {
        if ($null -eq $report.PSObject.Properties[$name]) { throw 'Campo requerido ausente.' }
    }
    foreach ($name in $report.PSObject.Properties.Name) {
        if ($name -notin $allowedFields) { throw 'Campo no admitido.' }
    }
    if ($report.read_only -cne 'on') { throw 'No confirma transaccion de solo lectura.' }
    foreach ($name in @('ok','restaurant_actor_selected','courier_actor_selected','initial_role_restored',
        'auth_login_tested','signed_jwt_tested','physical_device_tested','write_rpcs_called')) {
        if ($report.$name -isnot [bool]) { throw 'Flag no booleano.' }
    }
    if (-not $report.initial_role_restored -or $report.auth_login_tested -or $report.signed_jwt_tested -or
        $report.physical_device_tested -or $report.write_rpcs_called) { throw 'Flags de alcance inesperados.' }
    foreach ($name in @('pass','skip','fail','existing_role_actors_selected')) {
        if (($report.$name -isnot [int] -and $report.$name -isnot [long]) -or $report.$name -lt 0 -or $report.$name -gt 500) {
            throw 'Contador invalido.'
        }
    }
    if ($report.existing_role_actors_selected -gt 2 -or
        $report.existing_role_actors_selected -ne ([int]$report.restaurant_actor_selected + [int]$report.courier_actor_selected)) {
        throw 'Conteo de roles inconsistente.'
    }
    $allowedNames = @('read_only_transaction','required_read_rpcs_present','anon_capabilities_denied','anon_equipment_denied',
        'anon_preferences_denied','anon_private_details_denied','authenticated_without_subject_denied',
        'restaurant_capabilities','courier_capabilities','courier_own_equipment_dto','courier_expected_identity_mismatch_denied',
        'courier_nonexistent_request_equipment_denied','courier_nonexistent_tracking_denied','courier_own_plate_readable',
        'restaurant_courier_only_dto_denied','restaurant_nonexistent_tracking_denied','restaurant_nonexistent_distances_denied',
        'restaurant_actor_reads','courier_actor_reads','foreign_request_equipment_denied','foreign_request_tracking_denied',
        'foreign_request_distances_denied','foreign_request_runtime','owner_plate_open','owner_plate_active','owner_plate_terminal',
        'owner_active_private_details','owner_terminal_private_details','courier_active_private_details','courier_terminal_private_details',
        'owner_current_consented_tracking_readable','runtime_harness')
    foreach ($roleName in @('restaurant','courier')) {
        $tables = @('profiles','notification_preferences','notifications','push_devices')
        if ($roleName -eq 'courier') { $tables += @('courier_location_preferences','courier_locations','courier_vehicle_details','courier_equipment') }
        foreach ($tableName in $tables) {
            $allowedNames += $roleName + '_own_' + $tableName
            $allowedNames += $roleName + '_foreign_' + $tableName + '_hidden'
        }
        if ($roleName -eq 'restaurant') {
            foreach ($tableName in @('courier_vehicle_details','courier_equipment','courier_locations')) {
                $allowedNames += 'restaurant_foreign_' + $tableName + '_hidden'
            }
        }
    }
    $allowedReasons = @('required_read_rpc_missing','own_rows_absent','foreign_rows_absent','current_plate_absent',
        'confirmed_restaurant_absent','confirmed_courier_absent','unrelated_confirmed_actor_absent','related_request_absent',
        'related_request_with_current_plate_absent','recipient_record_context_absent','active_consented_fresh_tracking_absent',
        'required_data_absent','read_rpc_absent','expected_denial_not_raised','read_assertion_false','unexpected_sqlstate','harness_sqlstate')
    $sanitizedChecks = @()
    $seenNames = @{}
    $counts = @{ PASS=0; SKIP=0; FAIL=0 }
    foreach ($check in @($report.checks)) {
        foreach ($name in $check.PSObject.Properties.Name) {
            if ($name -notin @('name','status','reason','sqlstate')) { throw 'Detalle no admitido.' }
        }
        if ($null -eq $check.PSObject.Properties['name'] -or $null -eq $check.PSObject.Properties['status'] -or
            $check.name -notin $allowedNames -or $check.status -cnotin @('PASS','SKIP','FAIL') -or $seenNames.ContainsKey($check.name)) {
            throw 'Nombre/estado de comprobacion invalido.'
        }
        $seenNames[$check.name] = $true
        $counts[$check.status]++
        $safeCheck = [ordered]@{ name=[string]$check.name; status=[string]$check.status }
        if ($null -ne $check.PSObject.Properties['reason']) {
            if ($check.reason -notin $allowedReasons) { throw 'Razon no admitida.' }
            $safeCheck.reason = [string]$check.reason
        }
        if ($null -ne $check.PSObject.Properties['sqlstate']) {
            if ($check.sqlstate -isnot [string] -or $check.sqlstate -cnotmatch '^[0-9A-Z]{5}$') { throw 'SQLSTATE no valido.' }
            $safeCheck.sqlstate = [string]$check.sqlstate
        }
        $sanitizedChecks += [pscustomobject]$safeCheck
    }
    if ($counts.PASS -ne $report.pass -or $counts.SKIP -ne $report.skip -or $counts.FAIL -ne $report.fail -or
        $report.ok -ne ($report.fail -eq 0) -or -not $seenNames.ContainsKey('required_read_rpcs_present')) {
        throw 'Resumen inconsistente.'
    }
    $safeReport = [ordered]@{}
    foreach ($name in $allowedFields) {
        if ($name -eq 'checks') { $safeReport[$name]=$sanitizedChecks }
        else { $safeReport[$name]=$report.$name }
    }
    $result.report = $safeReport
    if (-not $report.ok) { $failureCategory='runtime_checks_failed'; throw 'Una o mas comprobaciones fallaron.' }
    $result.status = 'COMPLETE'
    $result.checkedAtUtc = [DateTime]::UtcNow.ToString('o')
    $result | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $outputPath -Encoding UTF8
    Write-Host ('Runtime SOLO LECTURA: PASS ' + $report.pass + ', SKIP ' + $report.skip + ', FAIL ' + $report.fail)
    Write-Host 'No acredita login Auth, JWT firmado ni pruebas fisicas. No se aplicaron cambios.'
} catch {
    if ($_.Exception.Message -match '\b(authentication_failed|insufficient_permissions|dns_failed|timeout|tls_failed|native_error)\b') {
        $failureCategory = $Matches[1]
    }
    $result.status = 'FAILED'
    $result.checkedAtUtc = [DateTime]::UtcNow.ToString('o')
    $result.failureCategory = $failureCategory
    $result | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $outputPath -Encoding UTF8
    throw ('Comprobacion de lectura fallida: ' + $failureCategory + '. Revisa el resultado sanitizado local.')
} finally {
    if ($null -ne $securePassword) { $securePassword.Dispose() }
}
