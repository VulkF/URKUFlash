import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

test('authorized integration stops at failed/uncertain writes and integrity gates (offline PowerShell)', { skip: process.platform !== 'win32' }, () => {
  const script = fileURLToPath(new URL('./v13-integration.test.ps1', import.meta.url));
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], { encoding: 'utf8', timeout: 30_000, windowsHide: true });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stderr);
  const evidence = JSON.parse(result.stdout.trim()) as { offline: boolean; postgresProcessesStarted: number; checks: string[] };
  assert.equal(evidence.offline, true);
  assert.equal(evidence.postgresProcessesStarted, 0);
  assert.equal(evidence.checks.length, 21);
  assert.ok(evidence.checks.includes('unknown003'));
  assert.ok(evidence.checks.includes('failed004'));
  assert.ok(evidence.checks.includes('existing'));
  assert.ok(evidence.checks.includes('legacy_private_change_rejected'));
});
