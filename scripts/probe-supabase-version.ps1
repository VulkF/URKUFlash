param(
    [string]$ConnectionFile = '',
    [string]$PgBinDirectory = ''
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
if (-not $ConnectionFile) { $ConnectionFile = Join-Path $projectRoot '.local/supabase-connection.json' }
if (-not $PgBinDirectory) { $PgBinDirectory = Join-Path $projectRoot '.local/tools/pgsql18/bin' }
. (Join-Path $PSScriptRoot 'supabase-native.ps1')
$connection = Get-UrkuConnection $ConnectionFile
$psqlPath = Join-Path $PgBinDirectory 'psql.exe'
if (-not (Test-Path -LiteralPath $psqlPath -PathType Leaf)) { throw 'Falta psql.exe en PgBinDirectory.' }
$probePath = Join-Path $projectRoot '.local/supabase-probe-result.json'
$probeResult = [ordered]@{
    status='STARTED'; checkedAtUtc=[DateTime]::UtcNow.ToString('o');
    projectRef=[string]$connection.projectRef; host=[string]$connection.host;
    serverVersionNumber=$null; serverMajor=$null; readOnly=$false; backupCreated=$false
}
$probeResult | ConvertTo-Json | Set-Content -LiteralPath $probePath -Encoding UTF8
$securePassword = $null
$failureCategory = 'probe_failed'
try {
    $securePassword = Read-Host 'Password de Database (entrada privada local; no se guarda)' -AsSecureString
    if ($securePassword.Length -eq 0) { $failureCategory='empty_password'; throw 'La password no puede estar vacia.' }
    $sql = "begin read only; select current_setting('server_version_num') || '|' || current_setting('transaction_read_only'); commit;"
    $result = Invoke-UrkuNative -Executable $psqlPath -Arguments ((Get-UrkuPsqlArguments $connection) + @('--command',$sql)) -Password $securePassword -TimeoutSeconds 45
    Assert-UrkuNativeSuccess $result 'probe read-only'
    if ($result.Output.Trim() -notmatch '^([0-9]{6})\|on$') { throw 'La respuesta no confirma version/read-only; detenerse.' }
    $serverVersionNumber = [int]$Matches[1]
    [pscustomobject]@{
        status='READ_ONLY_PROBE_OK'; checkedAtUtc=[DateTime]::UtcNow.ToString('o');
        projectRef=[string]$connection.projectRef; host=[string]$connection.host;
        serverVersionNumber=$serverVersionNumber; serverMajor=[int][Math]::Floor($serverVersionNumber / 10000);
        readOnly=$true; backupCreated=$false
    } | ConvertTo-Json | Set-Content -LiteralPath $probePath -Encoding UTF8
    Write-Host ('SERVER_MAJOR=' + [int][Math]::Floor($serverVersionNumber / 10000) + '; SERVER_VERSION_NUM=' + $serverVersionNumber + '; READ_ONLY=on')
    Write-Host 'Probe terminado. No se genero respaldo ni se aplicaron migraciones.'
} catch {
    if ($_.Exception.Message -match '\b(authentication_failed|insufficient_permissions|dns_failed|timeout|tls_failed|native_error)\b') {
        $failureCategory = $Matches[1]
    }
    $probeResult.status = 'FAILED'
    $probeResult.checkedAtUtc = [DateTime]::UtcNow.ToString('o')
    $probeResult.failureCategory = $failureCategory
    $probeResult | ConvertTo-Json | Set-Content -LiteralPath $probePath -Encoding UTF8
    throw ('Probe fallido: ' + $failureCategory + '. No se genero respaldo ni se aplicaron migraciones.')
} finally { if ($null -ne $securePassword) { $securePassword.Dispose() } }
