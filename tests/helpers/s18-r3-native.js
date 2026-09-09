import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function nativeS18R3(name, ...args) {
  const env = { ...process.env, PYTHONIOENCODING: 'utf-8' };
  delete env.PYTHONPATH;
  const r = spawnSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s18-r3-native.py', name, ...args.map(String)], {
      cwd: fileURLToPath(new URL('../../', import.meta.url)), env,
      encoding: 'utf8', windowsHide: true, timeout: 30000,
    });
  assert.equal(r.status, 0, `${r.error ?? ''}\n${r.stderr}`);
  return JSON.parse(r.stdout);
}
