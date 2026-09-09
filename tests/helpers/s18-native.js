import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

export function nativeS18(name) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const env = { ...process.env, PYTHONIOENCODING: 'utf-8' };
  delete env.PYTHONPATH;
  const result = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/s18-native.py', name], {
    cwd: root, env, encoding: 'utf8', timeout: 30000, windowsHide: true,
  });
  assert.equal(result.status, 0, `${result.error ?? ''}\n${result.stderr}`);
  return JSON.parse(result.stdout);
}
