import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');

test('Phase 4 Pack 6: the full Thumb-2 oracle passes --probe --verify (60/60 symbols, 174/174 checks)', () => {
  const out = execFileSync(
    process.execPath,
    [path.join(ROOT, 'scripts/run-python.mjs'), path.join(ROOT, 'tools/diff-harness/pack6_vm_oracle.py'), '--probe', '--verify'],
    { cwd: ROOT, encoding: 'utf8' },
  );
  const report = JSON.parse(out);
  assert.equal(report.probe.ok, true);
  assert.equal(report.probe.symbolCount, 60);
  assert.equal(report.verify.ok, true);
  assert.deepEqual(report.verify.mismatches, []);
  assert.ok(report.verify.passed >= 174, `expected >= 174 verified vectors, got ${report.verify.passed}`);
});
