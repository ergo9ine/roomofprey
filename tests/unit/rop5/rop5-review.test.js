/**
 * `digitTotals` / `diffSummary` / `textMetricTotals` / CLI preflight in
 * `tools/diff-harness/rop5_review.mjs`: malformed or empty subprocess
 * reports must fail closed (never defaulted), while well-formed
 * genuine mismatches are preserved. Synthetic reports/traces only; the CLI
 * cases cover `--help` and the non-empty `--out-dir` rejection in an
 * isolated temp directory. No full review is run.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { digitTotals, diffSummary, parseReviewArgs, textMetricTotals } from '../../../tools/diff-harness/rop5_review.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CLI = path.join(ROOT, 'tools', 'diff-harness', 'rop5_review.mjs');

/** @param {Record<string, any>} patch @returns {Record<string, any>} */
function digitReportWith(patch) {
  return { totals: { scenarios: 7, frames: 23, expected: 240, actual: 240, mismatchCount: 0, ...patch } };
}

/** @param {Record<string, any>} patch @returns {Record<string, any>} */
function diffReportWith(patch) {
  return { summary: { scenariosTotal: 3, scenariosOk: 3, scenariosBlocked: 0, matchedOps: 42, ...patch } };
}

/** @param {Record<string, any>} [patch] @returns {Record<string, any>} */
function textMetricOp(patch = {}) {
  return { kind: 'text', formId: 68, fontSlot: 1, fontSize: 20,
    lineHeight: 24, baselineOffset: 19, wrappedLines: ['AB', 'CD'], ...patch };
}

/** @param {Record<string, any>} [patch] @returns {Record<string, any>} */
function nontextSpriteOp(patch = {}) {
  return { kind: 'sprite', formId: 68, x: 10, y: 20, ...patch };
}

/** @param {any[]} ops @returns {any} */
function textMetricTrace(ops) {
  return { frames: [{ tick: 0, ops }] };
}

test('digitTotals retains frames from a valid report', () => {
  /** @type {string[]} */
  const failures = [];
  assert.deepEqual(digitTotals(digitReportWith({}), 'event digit', failures),
    { scenarios: 7, frames: 23, expected: 240, actual: 240, mismatchCount: 0 });
  assert.deepEqual(failures, []);
});

test('digitTotals rejects invalid, non-integer, and missing-field reports', () => {
  const invalid = [null, {}, { totals: null }, digitReportWith({ frames: undefined }),
    digitReportWith({ frames: 2.5 }), digitReportWith({ actual: '240' }), digitReportWith({ expected: -1 })];
  for (const report of invalid) {
    /** @type {string[]} */
    const failures = [];
    assert.equal(digitTotals(report, 'event digit', failures), null);
    assert.ok(failures.some((message) => message.includes('invalid digit totals')));
  }
});

test('digitTotals preserves genuine mismatches and zeros but fails closed', () => {
  /** @type {string[]} */
  const failures = [];
  assert.deepEqual(digitTotals(digitReportWith({ actual: 239, mismatchCount: 2 }), 'event digit', failures),
    { scenarios: 7, frames: 23, expected: 240, actual: 239, mismatchCount: 2 });
  assert.ok(failures.length >= 2);
  /** @type {string[]} */
  const zeroFailures = [];
  assert.notEqual(digitTotals(digitReportWith({ scenarios: 0, frames: 0, expected: 0, actual: 0 }), 'static digit', zeroFailures), null);
  assert.ok(zeroFailures.some((message) => message.includes('zero scenarios/frames/expected')));
});

test('diffSummary accepts a valid summary for the expected scenario count', () => {
  /** @type {string[]} */
  const failures = [];
  assert.deepEqual(diffSummary(diffReportWith({}), 'ui diff static', 3, failures),
    { scenariosTotal: 3, scenariosOk: 3, scenariosBlocked: 0, matchedOps: 42 });
  assert.deepEqual(failures, []);
});

test('diffSummary rejects missing, null, and non-integer fields instead of defaulting to 0', () => {
  const invalid = [null, {}, { summary: null }, diffReportWith({ matchedOps: undefined }),
    diffReportWith({ matchedOps: null }), diffReportWith({ scenariosOk: 1.5 }), diffReportWith({ scenariosBlocked: '0' })];
  for (const report of invalid) {
    /** @type {string[]} */
    const failures = [];
    assert.equal(diffSummary(report, 'ui diff static', 3, failures), null);
    assert.ok(failures.some((message) => message.includes('invalid diff summary')));
  }
});

test('diffSummary preserves genuine mismatch summaries but records a failure', () => {
  /** @type {string[]} */
  const failures = [];
  assert.deepEqual(diffSummary(diffReportWith({ scenariosOk: 2, scenariosBlocked: 1 }), 'ui diff static', 3, failures),
    { scenariosTotal: 3, scenariosOk: 2, scenariosBlocked: 1, matchedOps: 42 });
  assert.ok(failures.some((message) => message.includes('diff summary mismatch')));
  /** @type {string[]} */
  const zeroFailures = [];
  assert.notEqual(diffSummary(diffReportWith({ matchedOps: 0 }), 'ui diff static', 3, zeroFailures), null);
  assert.ok(zeroFailures.some((message) => message.includes('diff summary mismatch')));
});

test('textMetricTotals matches an exact text op and ignores sprite ops', () => {
  /** @type {string[]} */
  const failures = [];
  assert.deepEqual(textMetricTotals(textMetricTrace([textMetricOp()]),
    textMetricTrace([textMetricOp()]), 'text metrics', failures),
    { expected: 1, actual: 1, matched: 1 });
  assert.deepEqual(failures, []);
  /** @type {string[]} */
  const spriteFailures = [];
  assert.deepEqual(textMetricTotals(
    textMetricTrace([nontextSpriteOp(), textMetricOp()]),
    textMetricTrace([nontextSpriteOp({ x: 99 }), textMetricOp(), nontextSpriteOp({ x: 100 })]),
    'text metrics', spriteFailures),
    { expected: 1, actual: 1, matched: 1 });
  assert.deepEqual(spriteFailures, []);
});

test('textMetricTotals records baseline, lineHeight, and wrappedLines drift', () => {
  const drifted = [
    textMetricOp({ baselineOffset: 18 }),
    textMetricOp({ lineHeight: 23 }),
    textMetricOp({ wrappedLines: ['AB', 'CE'] }),
  ];
  for (const webOp of drifted) {
    /** @type {string[]} */
    const failures = [];
    assert.deepEqual(textMetricTotals(textMetricTrace([textMetricOp()]),
      textMetricTrace([webOp]), 'text metrics', failures),
      { expected: 1, actual: 1, matched: 0 });
    assert.ok(failures.length > 0);
    assert.ok(failures.every((message) => typeof message === 'string' && message.length > 0));
  }
});

test('textMetricTotals records a missing op and a missing field without throwing', () => {
  /** @type {string[]} */
  const missingOpFailures = [];
  assert.deepEqual(textMetricTotals(textMetricTrace([textMetricOp()]),
    textMetricTrace([]), 'text metrics', missingOpFailures),
    { expected: 1, actual: 0, matched: 0 });
  assert.ok(missingOpFailures.length > 0);
  const webOp = textMetricOp();
  delete webOp.baselineOffset;
  /** @type {string[]} */
  const missingFieldFailures = [];
  const result = textMetricTotals(textMetricTrace([textMetricOp()]),
    textMetricTrace([webOp]), 'text metrics', missingFieldFailures);
  assert.equal(result.expected, 1);
  assert.equal(result.matched, 0);
  assert.ok(missingFieldFailures.length > 0);
});

test('textMetricTotals records bad traces without throwing', () => {
  const valid = () => textMetricTrace([textMetricOp()]);
  /** @type {string[]} */
  const emptyFailures = [];
  assert.deepEqual(textMetricTotals(null, null, 'text metrics', emptyFailures),
    { expected: 0, actual: 0, matched: 0 });
  assert.ok(emptyFailures.length > 0);
  const badCases = [
    [valid(), null],
    [null, valid()],
    [{}, valid()],
    [valid(), { frames: null }],
  ];
  for (const [nativeTrace, webTrace] of badCases) {
    /** @type {string[]} */
    const failures = [];
    const result = textMetricTotals(nativeTrace, webTrace, 'text metrics', failures);
    assert.equal(result.matched, 0);
    assert.ok(Number.isInteger(result.expected) && result.expected >= 0);
    assert.ok(Number.isInteger(result.actual) && result.actual >= 0);
    assert.ok(failures.length > 0);
  }
});

test('parseReviewArgs requires --out-dir and accepts --help', () => {
  assert.throws(() => parseReviewArgs([]), /--out-dir is required/);
  assert.equal(parseReviewArgs(['--help']).help, true);
  assert.deepEqual(parseReviewArgs(['--out-dir', 'out', '--playthrough']),
    { outDir: 'out', nativeDir: null, playthrough: true, help: false });
});

test('CLI --help documents the out and native-dir inputs', () => {
  const result = spawnSync(process.execPath, [CLI, '--help'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /--out-dir/);
  assert.match(result.stdout, /BOTH static & event/);
});

test('CLI rejects a nonempty --out-dir without touching its contents', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rop5-review-'));
  try {
    fs.writeFileSync(path.join(dir, 'sentinel.txt'), 'keep\n', 'utf8');
    const result = spawnSync(process.execPath, [CLI, '--out-dir', dir], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /must be new or empty/);
    assert.equal(fs.readFileSync(path.join(dir, 'sentinel.txt'), 'utf8'), 'keep\n');
    assert.equal(fs.existsSync(path.join(dir, 'summary.json')), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
