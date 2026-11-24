// Captures only when URKUFlash is the foreground app; no personal home screen.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const target = process.argv.includes('--emulator') ? ['-e'] : ['-d'];
const output = resolve(process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? 'artifacts/device/urkuflash.png');
const allowed = resolve('artifacts/device');
if (!output.startsWith(`${allowed}\\`) && !output.startsWith(`${allowed}/`)) throw new Error('Output must stay in artifacts/device.');
const state = spawnSync('adb', [...target, 'shell', 'dumpsys', 'activity', 'activities'], { encoding: 'utf8', timeout: 20000 });
if (state.status !== 0 || !state.stdout.split(/\r?\n/).some((line) => /mResumedActivity|topResumedActivity/.test(line) && line.includes('ec.urkuflash.app/'))) throw new Error('URKUFlash is not the foreground activity; no screenshot was captured.');
const focus = spawnSync('adb', [...target, 'shell', 'dumpsys', 'window'], { encoding: 'utf8', timeout: 20000 });
if (focus.status !== 0 || !focus.stdout.split(/\r?\n/).some((line) => line.includes('mCurrentFocus=') && line.includes('ec.urkuflash.app/'))) throw new Error('URKUFlash does not have input focus; unlock the phone and close system overlays first.');
const screenshot = spawnSync('adb', [...target, 'exec-out', 'screencap', '-p'], { timeout: 20000, maxBuffer: 20 * 1024 * 1024 });
if (screenshot.status !== 0 || !screenshot.stdout.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) throw new Error('ADB did not return a valid PNG.');
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, screenshot.stdout);
console.log(`Captured URKUFlash: ${output}`);
