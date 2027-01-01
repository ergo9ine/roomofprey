// @ts-check
/** Portable Python launcher for npm scripts (Windows-safe, no global changes).
 *
 * `python` alone may resolve to the WindowsApps store stub, so probe in
 * order and use the first interpreter that reports a version:
 * ROOMOFPREY_PYTHON, repo-local `.venv` / `.venv-audit`, `python3`,
 * `python`, `py`, `py -3`, `py -V:Astral/CPython3.11.15`. The first pass
 * requires a working `ctypes` import (the Astral 3.11.15 build lacks
 * `_ctypes` on Windows, which breaks the native VM oracle); the second
 * pass falls back to a plain `-V` version report. Usage:
 * `node scripts/run-python.mjs <script> [args...]`.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');

const venvCandidates = [
  join(ROOT, '.venv', 'bin', 'python'),
  join(ROOT, '.venv', 'Scripts', 'python.exe'),
  join(ROOT, '.venv-audit', 'bin', 'python'),
  join(ROOT, '.venv-audit', 'Scripts', 'python.exe'),
]
  .filter((p) => existsSync(p))
  .map((p) => [p]);

const candidates = [
  ...(process.env.ROOMOFPREY_PYTHON ? [[process.env.ROOMOFPREY_PYTHON]] : []),
  ...venvCandidates,
  ['python3'],
  ['python'],
  ['py'],
  ['py', '-3'],
  ['py', '-V:Astral/CPython3.11.15'],
];

function probe(argv, checkCtypes) {
  const args = checkCtypes
    ? ['-c', 'import sys, ctypes; print(f"Python {sys.version_info[0]}.{sys.version_info[1]}.{sys.version_info[2]}")']
    : ['-V'];
  const result = spawnSync(argv[0], [...argv.slice(1), ...args], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 5000, windowsHide: true });
  if (checkCtypes) {
    return result.status === 0 && /^Python \d+\.\d+/.test((result.stdout || '').trim()) ? argv : null;
  }
  const output = `${result.stdout || ''}${result.stderr || ''}`;
  return result.status === 0 && /^Python \d+\.\d+/.test(output.trim()) ? argv : null;
}

const target = process.argv[2];
if (!target) {
  console.error('run-python: missing script argument');
  process.exit(2);
}
function runWith(found) {
  const result = spawnSync(found[0], [...found.slice(1), target, ...process.argv.slice(3)], { stdio: 'inherit' });
  process.exit(result.status ?? 1);
}
for (const candidate of candidates) {
  const found = probe(candidate, true);
  if (found) runWith(found);
}
for (const candidate of candidates) {
  const found = probe(candidate, false);
  if (found) runWith(found);
}
console.error('run-python: no working Python interpreter found (set ROOMOFPREY_PYTHON)');
process.exit(1);
