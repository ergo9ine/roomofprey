// @ts-check
/** Portable Python launcher for npm scripts (Windows-safe, no global changes).
 *
 * `python` alone may resolve to the WindowsApps store stub, so probe in
 * order and use the first interpreter that reports a version:
 * ROOMOFPREY_PYTHON, `py -V:Astral/CPython3.11.15`, `py -3`,
 * `python3`, `python`. Usage:
 * `node scripts/run-python.mjs <script> [args...]`.
 */
import { spawnSync } from 'node:child_process';

const candidates = [];
if (process.env.ROOMOFPREY_PYTHON) candidates.push([process.env.ROOMOFPREY_PYTHON]);
candidates.push(
  ['py', '-V:Astral/CPython3.11.15'],
  ['py', '-3'],
  ['python3'],
  ['python'],
);

function probe(argv) {
  const result = spawnSync(argv[0], [...argv.slice(1), '-V'], { encoding: 'utf-8' });
  const output = `${result.stdout || ''}${result.stderr || ''}`;
  if (result.status === 0 && /^Python \d+\.\d+/.test(output.trim())) return argv;
  return null;
}

const target = process.argv[2];
if (!target) {
  console.error('run-python: missing script argument');
  process.exit(2);
}
for (const candidate of candidates) {
  const found = probe(candidate);
  if (found) {
    const result = spawnSync(found[0], [...found.slice(1), target, ...process.argv.slice(3)], { stdio: 'inherit' });
    process.exit(result.status ?? 1);
  }
}
console.error('run-python: no working Python interpreter found (set ROOMOFPREY_PYTHON)');
process.exit(1);
