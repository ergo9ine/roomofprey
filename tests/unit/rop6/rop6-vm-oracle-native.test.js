import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');

test('Phase 4 Pack 6: narrow Thumb-2 cflScriptBase/QTE sub-oracle passes --probe --verify (10/10 symbols, 104/104 checks)', () => {
  const out = execFileSync(
    process.execPath,
    [path.join(ROOT, 'scripts/run-python.mjs'), path.join(ROOT, 'tools/diff-harness/pack6_vm_oracle.py'), '--probe', '--verify'],
    { cwd: ROOT, encoding: 'utf8' },
  );
  const report = JSON.parse(out);
  assert.equal(report.probe.ok, true);
  assert.equal(report.probe.symbolCount, 10);
  assert.equal(report.verify.ok, true);
  assert.deepEqual(report.verify.mismatches, []);
  assert.ok(report.verify.passed >= 104, `expected >= 104 verified vectors, got ${report.verify.passed}`);
});
