$ErrorActionPreference = 'Stop'
. (Join-Path (Split-Path -Parent $PSScriptRoot) 'scripts/apply-authorized-v13.ps1')

function Assert-Offline {
    param([bool]$Condition,[string]$Message)
    if (-not $Condition) { throw $Message }
}
$checks = New-Object 'Collections.Generic.List[string]'
$base = [pscustomobject]@{
    read_only='on'; database='postgres'; server_version_num=170006;
    auth_uid_present=$true; auth_jwt_present=$true; auth_session_columns_present=$true;
    custom_auth_trigger_present=$true; terminal_privacy_v2_present=$true; realtime_publication_all_tables=$false;
    roles=[pscustomobject]@{anon=$true;authenticated=$true;service_role=$true};
    auth_user_count=2; auth_identity_fingerprint=('a'*32); auth_record_fingerprint=('b'*32);
    schema_003_present=$false; schema_004_present=$false; legacy_tables=[pscustomobject]@{}
}
foreach ($table in @('profiles','restaurant_profiles','courier_profiles','delivery_requests','delivery_private_details','delivery_applications','delivery_status_history')) {
    $base.legacy_tables | Add-Member -NotePropertyName $table -NotePropertyValue ([pscustomobject]@{row_count=2;fingerprint=('c'*32)})
}
function Copy-OfflineSnapshot { return $base | ConvertTo-Json -Depth 10 | ConvertFrom-Json }

# Only the actual orchestration's IO boundaries are replaced. No PG process,
# SecureString prompt, network call, fixture RPC or migration is executed.
function Invoke-UrkuV13ReadFile {
    param($Context,$Kind,$Stage='003')
    $script:reads.Add($Kind + ':' + $Stage)
    if ($Kind -ceq 'postintegration') { return 'D'*64 }
    if ($Kind -ceq 'stage') {
        return [pscustomobject]@{read_only='on';stage=$Stage;ok=($script:scenario -cne ('gate' + $Stage));checks=[pscustomobject]@{catalogs=$true}}
    }
    $script:preflightCount++
    $snapshot = Copy-OfflineSnapshot
    if ($script:scenario -ceq 'existing') { $snapshot.schema_003_present=$true }
    if ($script:scenario -ceq 'baseline') { $snapshot.auth_record_fingerprint='d'*32 }
    if ($script:scenario -ceq 'concurrent' -and $script:preflightCount -gt 1) { $snapshot.legacy_tables.profiles.fingerprint='d'*32 }
    if ($script:preflightCount -gt 1) { $snapshot.schema_003_present=$true }
    if ($script:preflightCount -gt 2) { $snapshot.schema_004_present=$true }
    return $snapshot
}
function Invoke-UrkuAuthorizedMigrationFile {
    param($Stage,$Psql,$ConnectionFile,$Password)
    $script:writes.Add($Stage)
    $outcome = if ($script:scenario -ceq ('failed' + $Stage)) { 'FAILED' } elseif ($script:scenario -ceq ('unknown' + $Stage)) { 'UNKNOWN' } else { 'APPLIED' }
    return [pscustomobject]@{Outcome=$outcome;Category='offline_boundary';ExitCode=0}
}
function Save-UrkuV13Report { param($Context,$Report) $script:statuses.Add($Report.status) }

foreach ($case in @(
    @('success','003,004','APPLIED_003_004_VERIFIED'),
    @('failed003','003','FAILED_003_STOPPED'),
    @('unknown003','003','UNKNOWN_STOPPED'),
    @('failed004','003,004','PARTIAL_003_APPLIED_004_FAILED'),
    @('unknown004','003,004','UNKNOWN_STOPPED'),
    @('gate003','003','PARTIAL_003_APPLIED_REVIEW_REQUIRED'),
    @('concurrent','003','PARTIAL_003_APPLIED_REVIEW_REQUIRED'),
    @('gate002','','PREFLIGHT_STOPPED'),
    @('baseline','','PREFLIGHT_STOPPED'),
    @('existing','','PREFLIGHT_STOPPED')
)) {
    $script:scenario=$case[0]
    $script:writes=New-Object 'Collections.Generic.List[string]'
    $script:reads=New-Object 'Collections.Generic.List[string]'
    $script:statuses=New-Object 'Collections.Generic.List[string]'
    $script:preflightCount=0
    $report=[ordered]@{status='PREPARING';updatedAtUtc=$null;baselineMatched=$false;finalFingerprintsMatched=$false;migrations=[ordered]@{};verifiedStages=@();schemaChecks=[ordered]@{};finalSnapshot=$null;failureStage=$null;failureCategory=$null;metadataSha256=$null}
    $context=[pscustomobject]@{Psql='never-started';ConnectionFile='never-read';Password=$null}
    $evidence=[pscustomobject]@{ServerMajor=17;Baseline=(Copy-OfflineSnapshot)}
    $result=Invoke-UrkuV13Sequence $context $evidence $report
    Assert-Offline (($script:writes -join ',') -ceq $case[1]) ('Wrong writes: ' + $case[0])
    Assert-Offline ($result.status -ceq $case[2]) ('Wrong status: ' + $case[0] + ' => ' + $result.status)
    if ($case[0] -ceq 'success') {
        Assert-Offline ($result.finalFingerprintsMatched -and ($result.verifiedStages -join ',') -ceq '003,004') 'Success requires both stages and final fingerprints.'
        Assert-Offline ($result.schemaChecks.Count -eq 3 -and $result.schemaChecks['003'].ok -and $result.schemaChecks['004'].ok) 'Schema flags must be retained in report.'
        Assert-Offline ($result.finalSnapshot.legacy_tables.Count -eq 7 -and $result.finalSnapshot.auth_record_fingerprint -ceq $base.auth_record_fingerprint) 'Final aggregate evidence must be retained.'
        Assert-Offline (($script:reads -join ',') -ceq 'preflight:003,stage:002,preflight:003,stage:003,preflight:003,stage:004,postintegration:003,preflight:003') 'Read gates must run in order.'
    }
    if ($case[0] -ceq 'unknown004') { Assert-Offline ($result.migrations['003'].Outcome -ceq 'APPLIED') 'Uncertain004 must retain committed003 evidence.' }
    $checks.Add($case[0])
}

foreach ($stage in @('003','004')) {
    $approved=Get-UrkuAuthorizedMigration $stage
    Assert-Offline ($approved.Path.EndsWith('.sql') -and $approved.Sha256.Length -eq 64) 'Approved migration hash validation failed.'
}
$checks.Add('exact_authorized_hashes')
$rejected=$false
try { $null=Get-UrkuAuthorizedMigration '001' } catch { $rejected=$true }
Assert-Offline $rejected 'Unapproved migration must be rejected.'
$checks.Add('unapproved_migration_rejected')

$changed=Copy-OfflineSnapshot
$changed.auth_record_fingerprint='d'*32
$rejected=$false
try { Assert-UrkuV13Unchanged $base $changed } catch { $rejected=$true }
Assert-Offline $rejected 'Full Auth record change must stop integration.'
$checks.Add('auth_full_record_change_rejected')

$changed=Copy-OfflineSnapshot
$changed.legacy_tables.delivery_private_details.fingerprint='d'*32
$rejected=$false
try { Assert-UrkuV13Unchanged $base $changed } catch { $rejected=$true }
Assert-Offline $rejected 'Legacy private address/reference changes must stop integration.'
$checks.Add('legacy_private_change_rejected')

Assert-Offline ((Get-UrkuV13FailureCategory 'server closed the connection unexpectedly') -ceq 'connection_uncertain') 'Connection loss must be uncertain.'
Assert-Offline ((Get-UrkuV13FailureCategory 'canceling statement due to statement timeout') -ceq 'timeout') 'Timeout must be uncertain.'
$checks.Add('timeout_and_disconnect_classification')

$emptyPassword=New-Object Security.SecureString
try {
    $rejected=$false
    try { Assert-UrkuV13Password $emptyPassword } catch { $rejected=$true }
    Assert-Offline $rejected 'Empty SecureString must not permit pgpass fallback.'
    $checks.Add('empty_password_rejected')
} finally { $emptyPassword.Dispose() }

$temporaryRoot = [IO.Path]::GetFullPath((Join-Path ([IO.Path]::GetTempPath()) ('URKUFlash-v13-runner-tests-' + [Guid]::NewGuid().ToString('N'))))
New-Item -ItemType Directory -Path $temporaryRoot | Out-Null
try {
    $tocLines = @('TABLE DATA auth users postgres','TABLE DATA auth identities postgres','TABLE DATA auth sessions postgres',
        'FUNCTION private handle_new_user() postgres','FUNCTION private can_read_private_details(uuid) postgres',
        'TRIGGER auth users on_auth_user_created postgres',
        'INDEX public one_active_delivery_per_courier postgres','INDEX public one_accepted_application_per_delivery postgres')
    foreach ($table in @('profiles','restaurant_profiles','courier_profiles','delivery_requests','delivery_private_details','delivery_applications','delivery_status_history')) {
        $tocLines += @('TABLE DATA public ' + $table + ' postgres','ACL public TABLE ' + $table + ' postgres',
            'ROW SECURITY public ' + $table + ' postgres','POLICY public ' + $table + ' postgres')
    }
    $tocLines -join "`n" | Set-Content -LiteralPath (Join-Path $temporaryRoot 'archive-toc.txt') -Encoding UTF8
    'offline-placeholder-not-a-real-backup' | Set-Content -LiteralPath (Join-Path $temporaryRoot 'app-auth.dump') -Encoding ASCII
    "CREATE ROLE anon;`nCREATE ROLE authenticated;`nCREATE ROLE service_role;" | Set-Content -LiteralPath (Join-Path $temporaryRoot 'roles-no-passwords.sql') -Encoding ASCII
    foreach ($name in @('preflight.json','postflight.json')) {
        $base | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath (Join-Path $temporaryRoot $name) -Encoding UTF8
    }
    $manifest = [ordered]@{
        status='BACKUP_CREATED_NOT_RESTORE_TESTED';projectRef='owxzkppqhbruwljzztlt';database='postgres';
        databaseReadOnly=$true;sslMode='require';serverMajor=17;serverVersionNumber=170006;
        schemas=@('auth','public','private');restoreTested=$false;preflight=$base;postflight=$base;
        tools=[ordered]@{};files=@()
    }
    foreach ($tool in @('psql','pg_dump','pg_dumpall','pg_restore')) { $manifest.tools[$tool]=@{major=17} }
    foreach ($name in @('app-auth.dump','roles-no-passwords.sql','archive-toc.txt','preflight.json','postflight.json')) {
        $item=Get-Item -LiteralPath (Join-Path $temporaryRoot $name)
        $manifest.files += [pscustomobject]@{name=$name;bytes=$item.Length;sha256=(Get-FileHash -LiteralPath $item.FullName -Algorithm SHA256).Hash}
    }
    function Save-OfflineManifest {
        $manifest | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath (Join-Path $temporaryRoot 'manifest.json') -Encoding UTF8
        (Get-FileHash -LiteralPath (Join-Path $temporaryRoot 'manifest.json') -Algorithm SHA256).Hash | Set-Content -LiteralPath (Join-Path $temporaryRoot 'manifest.sha256') -Encoding ASCII
    }
    $connection=[pscustomobject]@{projectRef='owxzkppqhbruwljzztlt'}
    Save-OfflineManifest
    $evidence=Get-UrkuV13BackupEvidence $temporaryRoot $connection
    Assert-Offline ($evidence.ServerMajor -eq 17 -and -not $evidence.RestoreTested) 'A matching manifest should validate, without claiming restore testing.'
    $checks.Add('matching_backup_evidence')
    foreach ($invalidStatus in @('FAILED_INCOMPLETE','IN_PROGRESS')) {
        $manifest.status=$invalidStatus
        Save-OfflineManifest
        $rejected=$false
        try { $null=Get-UrkuV13BackupEvidence $temporaryRoot $connection } catch { $rejected=$true }
        Assert-Offline $rejected ('Invalid backup status accepted: ' + $invalidStatus)
    }
    $checks.Add('incomplete_backup_rejected')
    $manifest.status='BACKUP_CREATED_NOT_RESTORE_TESTED'
    $manifest.schemas=@('public','private')
    Save-OfflineManifest
    $rejected=$false
    try { $null=Get-UrkuV13BackupEvidence $temporaryRoot $connection } catch { $rejected=$true }
    Assert-Offline $rejected 'Missing Auth schema must be rejected.'
    $checks.Add('missing_auth_coverage_rejected')
    $manifest.schemas=@('auth','public','private')
    $manifest.projectRef='another-project'
    Save-OfflineManifest
    $rejected=$false
    try { $null=Get-UrkuV13BackupEvidence $temporaryRoot $connection } catch { $rejected=$true }
    Assert-Offline $rejected 'A different project backup must be rejected.'
    $checks.Add('other_project_backup_rejected')
    $manifest.projectRef='owxzkppqhbruwljzztlt'
    Save-OfflineManifest
    'changed-private-archive' | Set-Content -LiteralPath (Join-Path $temporaryRoot 'app-auth.dump') -Encoding ASCII
    $rejected=$false
    try { $null=Get-UrkuV13BackupEvidence $temporaryRoot $connection } catch { $rejected=$true }
    Assert-Offline $rejected 'A changed archive must be rejected even if manifest is unchanged.'
    $checks.Add('changed_backup_file_rejected')
} finally {
    $resolvedTemporaryRoot=[IO.Path]::GetFullPath($temporaryRoot)
    $allowedTemporaryPrefix=[IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\') + '\URKUFlash-v13-runner-tests-'
    if (-not $resolvedTemporaryRoot.StartsWith($allowedTemporaryPrefix,[StringComparison]::OrdinalIgnoreCase)) { throw 'Unsafe temporary cleanup target.' }
    Remove-Item -LiteralPath $resolvedTemporaryRoot -Recurse -Force
}

[pscustomobject]@{offline=$true;postgresProcessesStarted=0;checks=$checks.ToArray()} | ConvertTo-Json -Depth 4 -Compress
