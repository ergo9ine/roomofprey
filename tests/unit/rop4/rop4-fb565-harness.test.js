// Pure-Node audit harness for the Pack 4 RGB565 renderer: exercises
// `tools/rop-audit/rop4-fb565-harness.mjs` over the real
// `public/assets4/` data with zero DOM globals and zero canvas
// implementations. Only the small summary objects returned by
// `runRop4Fb565Audit` / the CLI JSON report are asserted on (never
// `assert.deepEqual` on a TypedArray framebuffer, which can OOM the
// Node diff formatter).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runRop4Fb565Audit } from '../../../tools/rop-audit/rop4-fb565-harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** The harness must never install or touch DOM globals. */
function assertNoDomGlobals(label) {
  assert.equal(typeof document, 'undefined', `${label}: document`);
  assert.equal(typeof window, 'undefined', `${label}: window`);
  assert.equal(typeof HTMLCanvasElement, 'undefined', `${label}: HTMLCanvasElement`);
}

describe('runRop4Fb565Audit smoke', () => {
  it('passes over the real public/assets4 data with no vacuous cases', { timeout: 120000 }, async () => {
    assertNoDomGlobals('before runRop4Fb565Audit');
    const report = await runRop4Fb565Audit({ smoke: true });
    assert.equal(report.ok, true);
    assert.equal(report.totalDiffPixels, 0);
    assert.ok(report.caseCount >= 3, `caseCount ${report.caseCount}`);
    assert.ok(Array.isArray(report.cases), 'cases is an array');
    assert.equal(report.cases.length, report.caseCount);
    for (const testCase of report.cases) {
      assert.equal(testCase.ok, true, `${testCase.name}: ok`);
      assert.equal(testCase.diffPixels, 0, `${testCase.name}: diffPixels`);
      assert.ok(testCase.painted > 0, `${testCase.name}: painted ${testCase.painted}`);
    }
    assertNoDomGlobals('after runRop4Fb565Audit');
  });
});

describe('rop4-fb565-harness CLI smoke', () => {
  it('exits 0 and prints a passing JSON report', { timeout: 120000 }, () => {
    const result = spawnSync(
      process.execPath,
      ['tools/rop-audit/rop4-fb565-harness.mjs', '--smoke'],
      { cwd: ROOT, encoding: 'utf8', windowsHide: true },
    );
    assert.equal(result.error, undefined, `spawn error: ${result.error}`);
    assert.equal(result.status, 0, `exit status ${result.status}, stderr: ${result.stderr}`);
    let report;
    try {
      report = JSON.parse(result.stdout);
    } catch {
      assert.fail(`stdout is not valid JSON: ${result.stdout}`);
    }
    assert.equal(report.ok, true);
    assert.equal(report.totalDiffPixels, 0);
  });
});

describe('zero DOM globals', () => {
  it('leaves document, window, and HTMLCanvasElement undefined', () => {
    assertNoDomGlobals('harness module loaded');
  });
});
