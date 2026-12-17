// RoP5 static form contract — the Python binary extractor as a unit test.
//
// Runs tools/rop-audit/rop5_static_contract.py with --json --check via
// scripts/run-python.mjs and pins its summary on stdout only: the child
// writes nothing to disk, and this suite reads nothing from disk either
// beyond spawning that one deterministic check. (--check makes the child
// exit 1 iff summary.errorCount > 0, so a clean status plus a zero
// errorCount are two reads of the same fact.)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');

// The extractor run is the expensive part; spawn it once and share the
// parsed report across the assertions below.
let cached = null;

function runStaticContract() {
  if (cached === null) {
    const result = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tools/rop-audit/rop5_static_contract.py', '--json', '--check'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    cached = { result, report: null };
  }
  return cached;
}

function contractReport() {
  const state = runStaticContract();
  if (state.report === null) {
    state.report = JSON.parse(state.result.stdout ?? '');
  }
  return state.report;
}

function errorFindingsIn(category) {
  return contractReport().findings.filter(
    (finding) => finding.severity === 'error' && finding.category === category,
  );
}

test('rop5 static contract exits 0 and emits valid JSON on stdout', () => {
  const { result } = runStaticContract();
  assert.ok(result.error == null, `spawn failed: ${result.error}`);
  assert.equal(result.status, 0, `expected exit 0, got ${result.status}: ${result.stderr ?? ''}`);
  assert.equal(typeof result.stdout, 'string');
  assert.ok(result.stdout.trim().length > 0, 'stdout must carry the JSON report');

  let report = null;
  assert.doesNotThrow(() => {
    report = JSON.parse(result.stdout);
  }, 'stdout must be valid JSON');
  assert.equal(report.format, 'rop5-static-contract-v1');
  assert.ok(report.summary && typeof report.summary === 'object', 'report.summary must be an object');
  assert.ok(report.summary.byCategory && typeof report.summary.byCategory === 'object',
    'report.summary.byCategory must be an object');
  assert.ok(Array.isArray(report.findings), 'report.findings must be an array');
});

test('rop5 static contract parses all 76 binary forms with zero errors', () => {
  const { summary } = contractReport();
  assert.equal(summary.formsParsed, 76, `expected 76 forms parsed, got ${summary.formsParsed}`);
  assert.equal(summary.errorCount, 0,
    `expected zero contract errors, got ${summary.errorCount}`);
  assert.equal(
    errorFindingsIn('oob_sprite').length
      + errorFindingsIn('oob_image').length
      + errorFindingsIn('form_tree_parity').length,
    0,
    'no error-severity findings expected in the pinned categories',
  );
});

test('rop5 static contract reports zero oob_sprite, oob_image and form_tree_parity errors', () => {
  const { summary } = contractReport();
  for (const category of ['oob_sprite', 'oob_image', 'form_tree_parity']) {
    assert.equal(summary.byCategory[category], 0,
      `expected byCategory.${category} === 0, got ${summary.byCategory[category]}`);
    assert.deepEqual(errorFindingsIn(category), [],
      `expected no error-severity ${category} findings`);
  }
});
