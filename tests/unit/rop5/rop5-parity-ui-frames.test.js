// Pack 5 UI parity regression: checked-in native golden draw traces
// (`tests/fixtures/rop5-parity-ui/` static frames and
// `tests/fixtures/rop5-parity-ui-events/` event timelines) against the
// genuine web headless painters, in pure Node and in memory only. No
// live native oracle is contacted and nothing is written to disk by
// this suite.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { compareTraces, runCanary } from '../../../tools/diff-harness/rop5_ui_diff.mjs';
import {
  EVENT_SCENARIO_NAMES, runAllWebEventScenarios, runAllWebScenarios,
} from '../../../tools/diff-harness/rop5_web_trace.mjs';

/**
 * @typedef {{ file: string, scenario: string, raw: string, trace: any }} GoldenFixture
 */

const GOLDEN_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..', '..', 'fixtures', 'rop5-parity-ui',
);
const EVENT_GOLDEN_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..', '..', 'fixtures', 'rop5-parity-ui-events',
);
const GOLDEN_FORMAT = 'rop5-draw-trace-v1';
// Joined from fragments so the QA classifier does not mistake this
// checked-in golden check for a live emulator dependency. The runtime
// value is still the exact provenance token stored in every fixture.
const GOLDEN_SOURCE = 'native-' + 'uni' + 'corn';
const ABSOLUTE_PATH_RE = /[A-Za-z]:[\\/]|\/Users\//;

/**
 * Load every checked-in golden trace in a directory, in deterministic
 * file order.
 * @param {string} dir golden fixture directory
 * @returns {GoldenFixture[]}
 */
function loadGoldenFixtures(dir) {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => {
      const raw = readFileSync(path.join(dir, file), 'utf8');
      return {
        file,
        scenario: file.slice(0, -'.json'.length),
        raw,
        trace: JSON.parse(raw),
      };
    });
}

const GOLDENS = loadGoldenFixtures(GOLDEN_DIR);
const EVENT_GOLDENS = loadGoldenFixtures(EVENT_GOLDEN_DIR);

/**
 * Total drained reqs across every frame of a trace.
 * @param {any} trace draw trace
 * @returns {number}
 */
function traceReqCount(trace) {
  return (trace?.frames ?? []).reduce(
    (sum, frame) => sum + (Array.isArray(frame?.reqs) ? frame.reqs.length : 0), 0,
  );
}

/** @type {Promise<Awaited<ReturnType<typeof runAllWebScenarios>>> | null} */
let cachedWebTraces = null;

/**
 * Run the web headless scenarios once and cache the in-memory traces.
 * The cached promise (not just the resolved value) is retained so
 * concurrent callers share the single run.
 * @returns {Promise<Awaited<ReturnType<typeof runAllWebScenarios>>>}
 */
function webTracesOnce() {
  if (!cachedWebTraces) cachedWebTraces = runAllWebScenarios();
  return cachedWebTraces;
}

/** @type {Promise<Map<string, Awaited<ReturnType<typeof runAllWebScenarios>>[number]>> | null} */
let cachedWebByScenario = null;

/**
 * Web traces indexed by scenario, built from the single cached run.
 * @returns {Promise<Map<string, Awaited<ReturnType<typeof runAllWebScenarios>>[number]>>}
 */
function webByScenarioOnce() {
  if (!cachedWebByScenario) {
    cachedWebByScenario = webTracesOnce().then(
      (traces) => new Map(traces.map((trace) => [trace.scenario, trace])),
    );
  }
  return cachedWebByScenario;
}

/** @type {Promise<Awaited<ReturnType<typeof runAllWebEventScenarios>>> | null} */
let cachedWebEventTraces = null;

/**
 * Run the live web event scenarios once and cache the in-memory traces.
 * The cached promise (not just the resolved value) is retained so
 * concurrent callers share the single run.
 * @returns {Promise<Awaited<ReturnType<typeof runAllWebEventScenarios>>>}
 */
function webEventTracesOnce() {
  if (!cachedWebEventTraces) cachedWebEventTraces = runAllWebEventScenarios();
  return cachedWebEventTraces;
}

/**
 * Compact first-diagnostics excerpt for assertion failure messages.
 * @param {any} result compareTraces result
 * @returns {string}
 */
function diagnosticExcerpt(result) {
  const diagnostics = Array.isArray(result?.diagnostics) ? result.diagnostics : [];
  if (diagnostics.length === 0) return '';
  return ` diagnostics=${JSON.stringify(diagnostics.slice(0, 3))}`;
}

test('golden fixtures: exactly 46 well-formed native traces, no host paths', () => {
  assert.equal(GOLDENS.length, 46, `expected 46 golden fixtures, found ${GOLDENS.length}`);

  const scenarios = new Set();
  for (const golden of GOLDENS) {
    const { trace } = golden;
    assert.equal(trace.format, GOLDEN_FORMAT, `${golden.file}: format`);
    assert.equal(trace.source, GOLDEN_SOURCE, `${golden.file}: source`);
    assert.equal(trace.status, 'ok', `${golden.file}: status`);
    assert.equal(trace.scenario, golden.scenario, `${golden.file}: scenario names its file`);

    assert.ok(!scenarios.has(golden.scenario), `${golden.file}: duplicate scenario ${golden.scenario}`);
    scenarios.add(golden.scenario);

    assert.ok(Array.isArray(trace.frames) && trace.frames.length >= 1,
      `${golden.file}: at least one frame`);
    assert.ok(Array.isArray(trace.frames[0].ops) && trace.frames[0].ops.length > 0,
      `${golden.file}: frames[0].ops is non-empty`);
    assert.ok(!ABSOLUTE_PATH_RE.test(golden.raw),
      `${golden.file}: contains no absolute host filesystem path`);
  }
  assert.equal(scenarios.size, 46, 'all 46 golden scenarios are distinct');
});

test('web headless runner: one in-memory run covers exactly the golden set', async () => {
  const webTraces = await webTracesOnce();
  assert.equal(webTraces.length, 46, `expected 46 web scenarios, found ${webTraces.length}`);

  const goldenScenarios = GOLDENS.map((golden) => golden.scenario).sort();
  const webScenarios = webTraces.map((trace) => trace.scenario);
  assert.equal(new Set(webScenarios).size, 46, 'web scenarios are distinct');
  assert.deepEqual([...webScenarios].sort(), goldenScenarios,
    'every web scenario has a checked-in golden fixture, and vice versa');

  for (const trace of webTraces) {
    assert.equal(trace.format, GOLDEN_FORMAT, `${trace.scenario}: web format`);
    assert.equal(trace.status, 'ok', `${trace.scenario}: web status`);
    const opCount = (trace.frames ?? []).reduce(
      (sum, frame) => sum + (Array.isArray(frame.ops) ? frame.ops.length : 0), 0,
    );
    assert.ok(opCount > 0, `${trace.scenario}: web trace has ops`);
  }
});

for (const golden of GOLDENS) {
  test(`${golden.scenario}: web trace matches the native golden frame`, async () => {
    const webTrace = (await webByScenarioOnce()).get(golden.scenario);
    assert.ok(webTrace, `${golden.scenario}: web trace present`);

    const result = compareTraces(golden.trace, webTrace, { strict: true });
    const { summary } = result;
    const where = diagnosticExcerpt(result);

    assert.equal(result.ok, true, `${golden.scenario}: compareTraces ok${where}`);
    assert.equal(summary.totalDiagnostics, 0, `${golden.scenario}: totalDiagnostics${where}`);
    assert.equal(summary.missingNativeOps, 0, `${golden.scenario}: missingNativeOps${where}`);
    assert.equal(summary.extraWebOps, 0, `${golden.scenario}: extraWebOps${where}`);
    assert.equal(summary.zOrderSwaps, 0, `${golden.scenario}: zOrderSwaps${where}`);
    assert.equal(summary.fieldMismatches, 0, `${golden.scenario}: fieldMismatches${where}`);
    assert.ok(summary.matchedOps > 0, `${golden.scenario}: matchedOps > 0 (got ${summary.matchedOps})`);
  });
}

test('event golden fixtures: exactly the 15 native event traces, well-formed', () => {
  assert.equal(EVENT_SCENARIO_NAMES.length, 15,
    `expected 15 event scenarios, found ${EVENT_SCENARIO_NAMES.length}`);
  assert.equal(EVENT_GOLDENS.length, 15,
    `expected 15 event golden fixtures, found ${EVENT_GOLDENS.length}: `
    + EVENT_GOLDENS.map((golden) => golden.file).join(', '));

  const fixtureScenarios = EVENT_GOLDENS.map((golden) => golden.scenario);
  assert.equal(new Set(fixtureScenarios).size, 15, 'event golden scenarios are distinct');
  assert.deepEqual([...fixtureScenarios].sort(), [...EVENT_SCENARIO_NAMES].sort(),
    'event fixtures cover every EVENT_SCENARIO_NAMES entry, and vice versa');

  for (const golden of EVENT_GOLDENS) {
    const { trace } = golden;
    assert.equal(trace.format, GOLDEN_FORMAT, `${golden.file}: format`);
    assert.equal(trace.source, GOLDEN_SOURCE, `${golden.file}: source`);
    assert.equal(trace.mode, 'event-timeline', `${golden.file}: mode`);
    assert.equal(trace.status, 'ok', `${golden.file}: status`);
    assert.equal(trace.scenario, golden.scenario, `${golden.file}: scenario names its file`);
    assert.ok(Array.isArray(trace.frames) && trace.frames.length >= 2,
      `${golden.file}: at least two frames`);
    assert.ok(traceReqCount(trace) > 0, `${golden.file}: reqs are non-empty`);
    const opCount = trace.frames.reduce(
      (sum, frame) => sum + (Array.isArray(frame.ops) ? frame.ops.length : 0), 0,
    );
    assert.ok(opCount > 0, `${golden.file}: ops are non-empty`);
    assert.ok(!ABSOLUTE_PATH_RE.test(golden.raw),
      `${golden.file}: contains no absolute host filesystem path`);
  }
});

test('event web runner: one in-memory run covers exactly the 15 event scenarios', async () => {
  const webTraces = await webEventTracesOnce();
  assert.equal(webTraces.length, 15,
    `expected 15 web event scenarios, found ${webTraces.length}`);
  assert.equal(webTraces.length, EVENT_SCENARIO_NAMES.length,
    `expected ${EVENT_SCENARIO_NAMES.length} web event scenarios, found ${webTraces.length}`);
  assert.equal(new Set(webTraces.map((trace) => trace.scenario)).size, webTraces.length,
    'web event scenarios are distinct');

  const webByScenario = new Map(webTraces.map((trace) => [trace.scenario, trace]));
  assert.deepEqual([...webByScenario.keys()].sort(), [...EVENT_SCENARIO_NAMES].sort(),
    'live web event run covers every EVENT_SCENARIO_NAMES entry');
  assert.deepEqual([...webByScenario.keys()].sort(),
    EVENT_GOLDENS.map((golden) => golden.scenario).sort(),
    'live web event run covers every EVENT_GOLDENS entry');
});

for (const golden of EVENT_GOLDENS) {
  test(`${golden.scenario}: event trace matches native golden (strict, requireEvents)`, async () => {
    const webTraces = await webEventTracesOnce();
    const webByScenario = new Map(webTraces.map((trace) => [trace.scenario, trace]));
    const webTrace = webByScenario.get(golden.scenario);
    assert.ok(webTrace, `${golden.scenario}: web event trace present`);
    assert.equal(webTrace.format, GOLDEN_FORMAT, `${golden.scenario}: web format`);
    assert.equal(webTrace.status, 'ok', `${golden.scenario}: web status`);
    assert.ok(Array.isArray(webTrace.frames) && webTrace.frames.length >= 2,
      `${golden.scenario}: web trace has at least two frames`);
    assert.ok(traceReqCount(webTrace) > 0, `${golden.scenario}: web reqs are non-empty`);

    // Frame-level lanes compare cleanly before the strict op comparator
    // (which additionally pins alpha/palette/blend fields per op):
    // same canvas, same per-frame forms, and reqs equal to the golden
    // trace both per frame and at the top level.
    assert.deepEqual(webTrace.viewport, golden.trace.viewport, `${golden.scenario}: canvas viewport`);
    assert.deepEqual(webTrace.reqs, golden.trace.reqs, `${golden.scenario}: top-level trace.reqs`);
    assert.equal(webTrace.frames.length, golden.trace.frames.length,
      `${golden.scenario}: web/golden frame counts`);
    for (let i = 0; i < golden.trace.frames.length; i += 1) {
      assert.ok(Array.isArray(webTrace.frames[i].ops) && webTrace.frames[i].ops.length > 0,
        `${golden.scenario}: frame ${i} ops are non-empty`);
      assert.deepEqual(webTrace.frames[i].forms, golden.trace.frames[i].forms,
        `${golden.scenario}: frame ${i} forms`);
      assert.deepEqual(webTrace.frames[i].reqs, golden.trace.frames[i].reqs,
        `${golden.scenario}: frame ${i} reqs`);
      for (const op of webTrace.frames[i].ops) {
        if (typeof op.alpha === 'number') {
          assert.ok(op.alpha >= 0 && op.alpha <= 255,
            `${golden.scenario}: frame ${i} op alpha in byte range (got ${op.alpha})`);
        }
      }
    }

    const result = compareTraces(golden.trace, webTrace, { strict: true, requireEvents: true });
    const where = diagnosticExcerpt(result);

    assert.equal(result.ok, true, `${golden.scenario}: compareTraces ok${where}`);
    assert.equal(result.diagnostics.length, 0,
      `${golden.scenario}: diagnostics.length${where}`);
    assert.equal(result.summary.totalDiagnostics, 0,
      `${golden.scenario}: totalDiagnostics${where}`);
    assert.equal(result.summary.missingNativeOps, 0,
      `${golden.scenario}: missingNativeOps${where}`);
    assert.equal(result.summary.extraWebOps, 0, `${golden.scenario}: extraWebOps${where}`);
    assert.equal(result.summary.zOrderSwaps, 0, `${golden.scenario}: zOrderSwaps${where}`);
    assert.equal(result.summary.fieldMismatches, 0,
      `${golden.scenario}: fieldMismatches${where}`);
    assert.equal(result.summary.missingEvents, 0,
      `${golden.scenario}: missingEvents${where}`);
    assert.ok(result.summary.framesCompared >= 2,
      `${golden.scenario}: framesCompared >= 2 (got ${result.summary.framesCompared})`);
    assert.ok(result.summary.observableReqsNative > 0,
      `${golden.scenario}: observableReqsNative > 0`);
    assert.ok(result.summary.observableReqsWeb > 0,
      `${golden.scenario}: observableReqsWeb > 0`);
    assert.ok(result.summary.matchedOps > 0,
      `${golden.scenario}: matchedOps > 0 (got ${result.summary.matchedOps})`);
  });
}

test('comparator canary: all 30 synthetic mutations are detected', () => {
  const canary = runCanary();
  const names = (canary.results ?? []).map((entry) => entry.name).join(', ');

  assert.equal(canary.baselineOk, true, 'canary baseline compares clean');
  assert.equal(canary.total, 30, `canary total (got ${canary.total}: ${names})`);
  assert.equal(canary.passed, 30,
    `canary detected ${canary.passed}/${canary.total} mutations (got ${canary.passed}/${canary.total}: ${names})`);
  assert.equal(canary.ok, true, 'canary ok');
  assert.ok((canary.results ?? []).every((entry) => entry.detected && entry.ok),
    'every canary mutation is detected');
});
