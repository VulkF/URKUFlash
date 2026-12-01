param(
    [string]$ConnectionFile = '',
    [string]$PgBinDirectory = '',
    [switch]$ProbeOnly
)
# No migration, DDL, role change, restore or server setting mutation is performed.
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
if (-not $ConnectionFile) { $ConnectionFile = Join-Path $projectRoot '.local/supabase-connection.json' }
if (-not $PgBinDirectory) {
    if ($ProbeOnly) { $PgBinDirectory = Join-Path $projectRoot '.local/tools/pgsql18/bin' }
    else { throw 'Indica -PgBinDirectory con clientes de la MISMA major que el servidor.' }
}
if ($ProbeOnly) {
    & (Join-Path $PSScriptRoot 'probe-supabase-version.ps1') -ConnectionFile $ConnectionFile -PgBinDirectory $PgBinDirectory
    return
}
. (Join-Path $PSScriptRoot 'supabase-native.ps1')
$connection = Get-UrkuConnection $ConnectionFile
$tools = @{}
$toolVersions = @{}
foreach ($name in @('psql','pg_dump','pg_dumpall','pg_restore')) {
    $path = Join-Path $PgBinDirectory ($name + '.exe')
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw ('Falta ' + $name + '.exe; no se conecta ni se genera respaldo.') }
    $tools[$name] = (Resolve-Path -LiteralPath $path).Path
    $result = Invoke-UrkuNative -Executable $tools[$name] -Arguments @('--version')
    Assert-UrkuNativeSuccess $result ('version local ' + $name)
    if ($result.Output.Trim() -notmatch '\(PostgreSQL\) ([0-9]+)\.[0-9]+') { throw 'Version local de PostgreSQL no reconocida.' }
    $toolVersions[$name] = [pscustomobject]@{ major=[int]$Matches[1]; version=$result.Output.Trim(); sha256=(Get-FileHash -LiteralPath $tools[$name] -Algorithm SHA256).Hash }
}

function Invoke-BackupQuery {
    param([string]$Sql)
    $response = Invoke-UrkuNative -Executable $tools['psql'] -Arguments ((Get-UrkuPsqlArguments $connection) + @('--command',$Sql)) -Password $securePassword
    Assert-UrkuNativeSuccess $response 'consulta read-only'
    return $response.Output.Trim()
}

function Read-BackupPreflight {
    $response = Invoke-UrkuNative -Executable $tools['psql'] -Arguments ((Get-UrkuPsqlArguments $connection) + @('--file',(Join-Path $PSScriptRoot 'v13-backup-preflight.sql'))) -Password $securePassword
    Assert-UrkuNativeSuccess $response 'preflight read-only'
    try { return $response.Output.Trim() | ConvertFrom-Json }
    catch { throw 'Preflight no devolvio JSON valido. No se declara respaldo completo.' }
}

function Get-BackupFileEvidence {
    param([string]$FilePath)
    $item = Get-Item -LiteralPath $FilePath
    if ($item.Length -le 0) { throw 'Un componente del respaldo esta vacio.' }
    return [pscustomobject]@{ name=$item.Name; bytes=$item.Length; sha256=(Get-FileHash -LiteralPath $FilePath -Algorithm SHA256).Hash }
}

$securePassword = Read-Host 'Password de Database (entrada privada local; no se guarda)' -AsSecureString
if ($securePassword.Length -eq 0) { $securePassword.Dispose(); throw 'La password no puede estar vacia. No se realiza conexion ni se usa pgpass.' }
$backupDirectory = $null
$manifest = $null
try {
    $versionOutput = Invoke-BackupQuery "begin read only; select current_setting('server_version_num') || '|' || current_setting('transaction_read_only'); commit;"
    if ($versionOutput -notmatch '^([0-9]{6})\|on$') { throw 'No se confirmo version/read-only del servidor.' }
    $serverVersionNumber = [int]$Matches[1]
    $serverMajor = [int][Math]::Floor($serverVersionNumber / 10000)
    Write-Host ('SERVER_MAJOR=' + $serverMajor + '; READ_ONLY=on')
    foreach ($name in $tools.Keys) {
        if ($toolVersions[$name].major -ne $serverMajor) {
            throw ('Major incompatible: servidor ' + $serverMajor + ', ' + $name + ' ' + $toolVersions[$name].major + '. No se genero volcado; usa clientes matching-major.')
        }
    }

    $preflight = Read-BackupPreflight
    foreach ($name in @('anon','authenticated','service_role')) {
        if ($preflight.roles.$name -ne $true) { throw ('Falta rol requerido: ' + $name + '. Detenerse sin modificar el servidor.') }
    }
    if ($preflight.read_only -cne 'on' -or $preflight.database -cne 'postgres' -or
        -not $preflight.auth_uid_present -or -not $preflight.auth_jwt_present -or
        -not $preflight.auth_session_columns_present -or -not $preflight.custom_auth_trigger_present -or
        -not $preflight.terminal_privacy_v2_present) { throw 'Preflight no confirma el esquema V1/002 requerido. Detenerse.' }
    if ($preflight.schema_003_present -or $preflight.schema_004_present) { throw 'Ya existen objetos 003/004. Revisar el estado; este respaldo preintegracion no aplica migraciones ni continua automaticamente.' }
    if ($preflight.realtime_publication_all_tables) { throw 'supabase_realtime publica todas las tablas. Revisar compatibilidad de 003 antes de continuar.' }

    $storageCounts = [pscustomobject]@{ buckets=0; objects=0 }
    if ($preflight.storage_buckets_present) {
        $storageCounts.buckets = [long](Invoke-BackupQuery 'begin read only; select count(*) from storage.buckets; commit;')
    }
    if ($preflight.storage_objects_present) {
        $storageCounts.objects = [long](Invoke-BackupQuery 'begin read only; select count(*) from storage.objects; commit;')
    }
    if ($storageCounts.objects -gt 0) { throw 'Storage contiene objetos externos. Hace falta respaldar los archivos ademas de sus metadatos; no se declara respaldo recuperable ni se continua.' }
    $largeObjectCount = [long](Invoke-BackupQuery 'begin read only; select count(*) from pg_largeobject_metadata; commit;')
    if ($largeObjectCount -gt 0) { throw 'Existen large objects fuera del alcance aprobado; revisar un respaldo ampliado antes de continuar.' }

    $scopes = @('auth','public','private')
    if ($storageCounts.buckets -gt 0) { $scopes += 'storage' }
    $backupRoot = Join-Path $projectRoot '.local/backups/supabase'
    $backupDirectory = Join-Path $backupRoot ([DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ') + '-' + [Guid]::NewGuid().ToString('N').Substring(0,8))
    New-Item -ItemType Directory -Path $backupDirectory -Force | Out-Null
    $acl = Get-Acl -LiteralPath $backupDirectory
    $acl.SetAccessRuleProtection($true,$false)
    $currentSid = [Security.Principal.WindowsIdentity]::GetCurrent().User
    foreach ($sid in @($currentSid,(New-Object Security.Principal.SecurityIdentifier('S-1-5-18')))) {
        $rule = New-Object Security.AccessControl.FileSystemAccessRule($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow')
        $acl.AddAccessRule($rule)
    }
    Set-Acl -LiteralPath $backupDirectory -AclObject $acl
    $manifest = [ordered]@{
        status='IN_PROGRESS'; createdAtUtc=[DateTime]::UtcNow.ToString('o'); projectRef=[string]$connection.projectRef;
        host=[string]$connection.host; port=5432; database='postgres'; user=[string]$connection.user;
        serverVersionNumber=$serverVersionNumber; serverMajor=$serverMajor; tools=$toolVersions;
        sslMode='require'; certificateIdentityVerified=$false; databaseReadOnly=$true; schemas=$scopes;
        preflight=$preflight; storage=$storageCounts; restoreTested=$false;
        recoveryRequires='Matching Supabase managed scaffold/extensions/roles and reviewed selective restore; no automatic restoration.';
        excluded=@('Role passwords','Supabase platform/Auth/SMTP configuration and API signing keys','Edge Function deployments/secrets/schedulers','External Storage file bytes','Schemas outside listed scope','Cluster/system files');
        files=@()
    }
    $manifestPath = Join-Path $backupDirectory 'manifest.json'
    $manifest | ConvertTo-Json -Depth 16 | Set-Content -LiteralPath $manifestPath -Encoding UTF8
    $preflight | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath (Join-Path $backupDirectory 'preflight.json') -Encoding UTF8

    $dumpPath = Join-Path $backupDirectory 'app-auth.dump.partial'
    $dumpArguments = @('--host',[string]$connection.host,'--port','5432','--username',[string]$connection.user,
        '--dbname','postgres','--no-password','--format=custom','--strict-names','--lock-wait-timeout=10s','--file',$dumpPath)
    foreach ($schema in $scopes) { $dumpArguments += @('--schema',$schema) }
    $result = Invoke-UrkuNative -Executable $tools['pg_dump'] -Arguments $dumpArguments -Password $securePassword -TimeoutSeconds 900
    Assert-UrkuNativeSuccess $result 'pg_dump custom auth/public/private'
    if ($result.ErrorText.Trim()) { throw 'pg_dump emitio advertencias; se requiere revision privada antes de declarar completo el respaldo.' }
    $rolesPath = Join-Path $backupDirectory 'roles-no-passwords.sql.partial'
    $result = Invoke-UrkuNative -Executable $tools['pg_dumpall'] -Arguments @('--host',[string]$connection.host,'--port','5432',
        '--username',[string]$connection.user,'--database','postgres','--no-password','--roles-only','--no-role-passwords','--file',$rolesPath) -Password $securePassword -TimeoutSeconds 180
    Assert-UrkuNativeSuccess $result 'pg_dumpall roles sin passwords'
    if ($result.ErrorText.Trim()) { throw 'pg_dumpall emitio advertencias; no se declara completo el respaldo.' }
    $roleSql = Get-Content -LiteralPath $rolesPath -Raw -Encoding UTF8
    if ($roleSql -match '(?im)\bPASSWORD\s+\x27') { throw 'El archivo roles contiene una clausula PASSWORD inesperada; no se declara completo.' }
    foreach ($roleName in @('anon','authenticated','service_role')) {
        if ($roleSql -notmatch ('(?im)^CREATE ROLE ' + [regex]::Escape($roleName) + ';')) { throw 'El respaldo de roles no contiene todos los roles requeridos.' }
    }
    $roleSql = $null

    # --list reads the LOCAL archive only; it does not restore or connect.
    $toc = Invoke-UrkuNative -Executable $tools['pg_restore'] -Arguments @('--list',$dumpPath)
    Assert-UrkuNativeSuccess $toc 'pg_restore --list local'
    $requiredTocPatterns = @('TABLE DATA auth users ','TABLE DATA auth identities ',
        'FUNCTION private handle_new_user\(\) ','FUNCTION private can_read_private_details\(uuid\) ',
        'TRIGGER auth users on_auth_user_created ',
        'INDEX public one_active_delivery_per_courier ','INDEX public one_accepted_application_per_delivery ')
    foreach ($table in @('profiles','restaurant_profiles','courier_profiles','delivery_requests','delivery_private_details','delivery_applications','delivery_status_history')) {
        $requiredTocPatterns += 'TABLE DATA public ' + $table + ' '
        $requiredTocPatterns += 'ACL public TABLE ' + $table + ' '
        $requiredTocPatterns += 'ROW SECURITY public ' + $table + ' '
        $requiredTocPatterns += 'POLICY public ' + $table + ' '
    }
    foreach ($pattern in $requiredTocPatterns) {
        if ($toc.Output -notmatch $pattern) { throw ('El archivo no contiene una entrada requerida de esquema/datos/seguridad (' + $pattern + '). Detenerse sin fallback parcial.') }
    }
    $toc.Output | Set-Content -LiteralPath (Join-Path $backupDirectory 'archive-toc.txt') -Encoding UTF8
    $postflight = Read-BackupPreflight
    foreach ($table in @('profiles','restaurant_profiles','courier_profiles','delivery_requests','delivery_private_details','delivery_applications','delivery_status_history')) {
        if ($preflight.legacy_tables.$table.fingerprint -cne $postflight.legacy_tables.$table.fingerprint -or
            $preflight.legacy_tables.$table.row_count -ne $postflight.legacy_tables.$table.row_count) {
            throw 'Hubo escrituras de negocio durante el respaldo. Conservar el parcial y repetir durante una pausa coordinada.'
        }
    }
    if ($preflight.auth_record_fingerprint -cne $postflight.auth_record_fingerprint -or
        $preflight.auth_identity_fingerprint -cne $postflight.auth_identity_fingerprint -or $preflight.auth_user_count -ne $postflight.auth_user_count) {
        throw 'Cambio el estado de usuarios durante el respaldo. No se declara completo; repetir durante una pausa coordinada.'
    }
    $postflight | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath (Join-Path $backupDirectory 'postflight.json') -Encoding UTF8
    $archiveFinal = Join-Path $backupDirectory 'app-auth.dump'
    $rolesFinal = Join-Path $backupDirectory 'roles-no-passwords.sql'
    Move-Item -LiteralPath $dumpPath -Destination $archiveFinal
    Move-Item -LiteralPath $rolesPath -Destination $rolesFinal
    $manifest.files = @('app-auth.dump','roles-no-passwords.sql','archive-toc.txt','preflight.json','postflight.json') |
        ForEach-Object { Get-BackupFileEvidence (Join-Path $backupDirectory $_) }
    $manifest.status = 'BACKUP_CREATED_NOT_RESTORE_TESTED'
    $manifest.completedAtUtc = [DateTime]::UtcNow.ToString('o')
    $manifest.postflight = $postflight
    $manifest | ConvertTo-Json -Depth 16 | Set-Content -LiteralPath $manifestPath -Encoding UTF8
    (Get-FileHash -LiteralPath $manifestPath -Algorithm SHA256).Hash | Set-Content -LiteralPath (Join-Path $backupDirectory 'manifest.sha256') -Encoding ASCII
    Write-Host ('BACKUP_CREATED_NOT_RESTORE_TESTED: ' + $backupDirectory)
    Write-Host 'Archivo, TOC y hashes verificados. Restauracion NO probada; no se aplico ninguna migracion.'
} catch {
    if ($manifest -and $backupDirectory) {
        $manifest.status = 'FAILED_INCOMPLETE'
        $manifest.failedAtUtc = [DateTime]::UtcNow.ToString('o')
        $manifest | ConvertTo-Json -Depth 16 | Set-Content -LiteralPath (Join-Path $backupDirectory 'manifest.json') -Encoding UTF8
    }
    throw
} finally { $securePassword.Dispose() }
