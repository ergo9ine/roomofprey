// @ts-check
// Wave 0 anti-hack parity lock for Pack 6 (`rop6`):
// - Verifies `rop6_ui_diff.mjs` strict-by-default locks, explicit opt-outs,
//   fail-closed CLI exit codes, 1px coord / 1-byte alpha / missed-input
//   rejection, text anchor rounding slack, and all 30/30 fault canaries.
// - Ratchets `src/packs/rop6/render/**` weak-map baseline allowlist, zero
//   draw-mutation counters, and zero `alpha: 0.01` ghost-part hacks.
// - Locks `tools/diff-harness/rop6_web_trace.mjs` golden isolation.
// - Verifies all 34 static + 8 event golden fixtures are intact
//   `rop6-draw-trace-v1` traces with zero host paths and zero missed inputs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CANONICAL_SCENARIOS,
  EVENT_SCENARIO_NAMES,
  TRACE_FORMAT,
  collectMissedInputs,
  compareTraces,
  parseCliArgs,
  runCanary,
  runCli,
} from '../../../tools/diff-harness/rop6_ui_diff.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const HOST_PATH_RE = /[A-Za-z]:[\\/]|\/Users\//;
const WEAK_MAP_RE = new RegExp('\\bnew\\s+Weak' + 'Map\\b');
const DRAW_MUTATION_RE = /(?:\.draws\s*(?:\+=|\+\+)|drawCount\s*(?:\+=|\+\+)|\.timelineDrawCount\s*(?:\+=|\+\+))/;
const GHOST_ALPHA_RE = /alpha:\s*0\.01\b/;
const GOLDEN_DIR_RE = /rop6-parity-ui(?:-events)?/;

/** @param {string} dir @returns {string[]} */
function collectJsFiles(dir) {
  /** @type {string[]} */
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectJsFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out.sort();
}

/** @param {string} baseDir @param {RegExp} pattern @returns {string[]} */
function matchedRelativeJsFiles(baseDir, pattern) {
  return collectJsFiles(baseDir)
    .filter((file) => pattern.test(fs.readFileSync(file, 'utf8')))
    .map((file) => path.relative(baseDir, file).split(path.sep).join('/'))
    .sort();
}

/** @param {Record<string, unknown>} [opPatch] @param {Record<string, unknown>} [tracePatch] */
function makeSpriteTrace(opPatch = {}, tracePatch = {}) {
  return {
    format: TRACE_FORMAT,
    scenario: 'title_idle',
    status: 'ok',
    viewport: [1280, 768],
    ...tracePatch,
    frames: [{
      tick: 0,
      forms: [1],
      ops: [{
        kind: 'sprite',
        formId: 1,
        setNo: 777,
        dataIdx: 0,
        cutIdx: 0,
        x: 10,
        y: 20,
        w: 100,
        h: 50,
        alpha: 255,
        blend: 'source-over',
        flip: false,
        clip: null,
        ...opPatch,
      }],
      reqs: [],
    }],
  };
}

/** @param {number[]} box @param {number | string} align */
function makeTextTrace(box, align) {
  return {
    format: TRACE_FORMAT,
    scenario: 'title_idle',
    status: 'ok',
    viewport: [1280, 768],
    frames: [{
      tick: 0,
      forms: [1],
      ops: [{
        kind: 'text',
        formId: 1,
        text: '회색도시',
        box,
        align,
        fontSlot: 1,
        color: '#ffffff',
        outlineColor: '#000000',
        alpha: 255,
        blend: 'source-over',
        clip: null,
      }],
      reqs: [],
    }],
  };
}

/**
 * Run `runCli` against a temporary native/web trace pair while suppressing
 * stdout noise and cleaning up temp files.
 * @param {Record<string, unknown>} nativeTrace
 * @param {Record<string, unknown>} webTrace
 * @param {string[]} [extraArgs]
 */
async function runTempCli(nativeTrace, webTrace, extraArgs = []) {
  const tmpRoot = fs.mkdtempSync(path.join(tmpdir(), 'rop6-anti-hack-'));
  const originalLog = console.log;
  try {
    const nativeDir = path.join(tmpRoot, 'native');
    const webDir = path.join(tmpRoot, 'web');
    fs.mkdirSync(nativeDir, { recursive: true });
    fs.mkdirSync(webDir, { recursive: true });
    fs.writeFileSync(path.join(nativeDir, 'title_idle.json'), JSON.stringify(nativeTrace));
    fs.writeFileSync(path.join(webDir, 'title_idle.json'), JSON.stringify(webTrace));
    console.log = () => {};
    return await runCli([
      '--scenario', 'title_idle',
      '--native-dir', nativeDir,
      '--web-dir', webDir,
      '--out', path.join(tmpRoot, 'report.json'),
      ...extraArgs,
    ]);
  } finally {
    console.log = originalLog;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

/**
 * Verify one golden fixture file against the Wave 0 integrity contract.
 * @param {string} relDir @param {string} file @param {number} minFrames
 */
function assertGoldenFixtureIntact(relDir, file, minFrames) {
  const stem = file.slice(0, -5);
  const raw = fs.readFileSync(path.join(ROOT, relDir, file), 'utf8');
  assert.equal(HOST_PATH_RE.test(raw), false,
    `${relDir}/${file} must contain zero absolute host paths`);
  const trace = JSON.parse(raw);
  assert.equal(trace.format, TRACE_FORMAT,
    `${relDir}/${file} format must be '${TRACE_FORMAT}' (got ${String(trace.format)})`);
  assert.equal(trace.status, 'ok',
    `${relDir}/${file} status must be 'ok' (got ${String(trace.status)})`);
  assert.equal(trace.scenario, stem,
    `${relDir}/${file} scenario must match filename stem '${stem}' (got ${String(trace.scenario)})`);
  assert.ok(Array.isArray(trace.frames) && trace.frames.length >= minFrames,
    `${relDir}/${file} must have >= ${minFrames} frame(s) (got ${Array.isArray(trace.frames) ? trace.frames.length : 'non-array'})`);
  const missed = collectMissedInputs(trace);
  assert.equal(missed.length, 0,
    `${relDir}/${file} must have zero missed inputs (got ${missed.length})`);
}

/* ---------------- comparator strict-by-default locks ---------------- */

test('anti-hack (rop6 wave0): parseCliArgs strict defaults and explicit opt-outs', () => {
  for (const args of [['--all'], ['--all-events'], ['--scenario', 'title_idle']]) {
    const parsed = parseCliArgs(args);
    assert.equal(parsed.strict, true, `${args.join(' ')}: strict default must be true`);
    assert.equal(parsed.alphaTol, 0, `${args.join(' ')}: alphaTol default must be 0`);
    assert.equal(parsed.coordTol, 0, `${args.join(' ')}: coordTol default must be 0`);
    assert.equal(parsed.rejectMissedInputs, true, `${args.join(' ')}: rejectMissedInputs default must be true`);
    assert.equal(parsed.reportOnly, false, `${args.join(' ')}: reportOnly default must be false`);
  }
  assert.equal(parseCliArgs(['--all', '--report-only']).reportOnly, true);
  assert.equal(parseCliArgs(['--all', '--allow-missed-inputs']).rejectMissedInputs, false);
  assert.equal(parseCliArgs(['--all', '--no-strict']).strict, false);
  assert.equal(parseCliArgs(['--all', '--strict', '--reject-missed-inputs']).strict, true);
});

test('anti-hack (rop6 wave0): compareTraces defaults reject 1px coord and 1-byte alpha diffs', () => {
  const base = makeSpriteTrace();
  for (const opts of [undefined, {}]) {
    const clean = opts === undefined ? compareTraces(base, makeSpriteTrace()) : compareTraces(base, makeSpriteTrace(), opts);
    assert.equal(clean.ok, true);
    assert.equal(clean.summary.strict, true);
    assert.equal(clean.summary.alphaTol, 0);
    assert.equal(clean.summary.coordTol, 0);
    assert.equal(clean.summary.rejectMissedInputs, true);
    assert.equal(clean.summary.reportOnly, false);
  }

  const coord1px = compareTraces(base, makeSpriteTrace({ x: 11 }));
  assert.equal(coord1px.ok, false, '1px coord shift must fail under default strict');
  assert.ok(coord1px.diagnostics.some((d) => d.category === 'field_mismatch' && d.field === 'x'));

  const alpha1 = compareTraces(base, makeSpriteTrace({ alpha: 254 }));
  assert.equal(alpha1.ok, false, '1-byte alpha diff must fail under default strict');
  assert.ok(alpha1.diagnostics.some((d) => d.category === 'field_mismatch' && d.field === 'alpha'));

  const nonStrictAlpha = compareTraces(base, makeSpriteTrace({ alpha: 254 }), { strict: false });
  assert.equal(nonStrictAlpha.summary.alphaTol, 2);
  assert.equal(nonStrictAlpha.ok, true);
});

test('anti-hack (rop6 wave0): collectMissedInputs and missed-input default rejection', () => {
  assert.equal(collectMissedInputs({ missedInputs: [{ tick: 1, x: 10, y: 20 }] }).length, 1);
  assert.equal(collectMissedInputs({ missedInputs: 2 }).length, 2);
  assert.equal(collectMissedInputs({ frames: [{ tick: 5, missedInputs: [{ x: 1, y: 2 }] }] })[0].tick, 5);
  assert.equal(collectMissedInputs({ frames: [{ tick: 7, missedTaps: [{ x: 3, y: 4 }] }] })[0].tick, 7);
  const seedMissed = collectMissedInputs({
    seed: { taps: [{ tick: 2, x: 10, y: 20, hitTested: false }, { tick: 3, x: 30, y: 40, hitTested: true }] },
  });
  assert.equal(seedMissed.length, 1);
  assert.equal(seedMissed[0].scope, 'seed');

  const nativeMissed = makeSpriteTrace({}, { seed: { taps: [{ tick: 1, x: 10, y: 20, hitTested: false }] } });
  const webMissed = makeSpriteTrace({}, { missedInputs: [{ tick: 2, x: 30, y: 40 }] });
  const rejected = compareTraces(nativeMissed, webMissed);
  assert.equal(rejected.ok, false, 'missed inputs must fail by default');
  assert.equal(rejected.summary.missedInputsNative, 1);
  assert.equal(rejected.summary.missedInputsWeb, 1);
  assert.equal(rejected.summary.missedInputs, 2);
  assert.ok(rejected.diagnostics.every((d) => d.category === 'missed_input' && d.field === 'hitTested'));

  const optOut = compareTraces(nativeMissed, webMissed, { rejectMissedInputs: false });
  assert.equal(optOut.ok, true, 'explicit rejectMissedInputs:false opt-out passes');
  assert.equal(optOut.summary.missedInputsNative, 1);
  assert.equal(optOut.summary.missedInputsWeb, 1);
  assert.equal(optOut.summary.missedInputs, 0);
});

test('anti-hack (rop6 wave0): strict text anchor uses exact CFL integer >> 1 inverse at 0px tolerance', () => {
  // Odd width (155) and odd height (33): alignCflX/Y subtract (size >> 1).
  // Exact inverse: 403 + (155 >> 1) = 480, 84 + (33 >> 1) = 100 (0px error).
  const centredNative = makeTextTrace([480, 100, 155, 24], 18); // HCENTRE | VCENTRE
  const centredExact = makeTextTrace([403, 84, 155, 33], 'left');
  assert.equal(compareTraces(centredNative, centredExact).ok, true,
    'exact CFL integer >> 1 inverse on odd width/height passes at 0px strict');

  const centredShiftX1 = makeTextTrace([404, 84, 155, 33], 'left');
  assert.equal(compareTraces(centredNative, centredShiftX1).ok, false,
    '1px centred X shift fails strict (zero 1px slack)');
  const centredShiftY1 = makeTextTrace([403, 85, 155, 33], 'left');
  assert.equal(compareTraces(centredNative, centredShiftY1).ok, false,
    '1px VCENTRE Y shift fails strict (zero 1px slack)');

  // Multiline VCENTRE with odd blockH (65 = 100 + 33 - 68): 68 + (65 >> 1) = 100.
  const multiNative = {
    format: TRACE_FORMAT,
    scenario: 'title_idle',
    status: 'ok',
    viewport: [1280, 768],
    frames: [{
      tick: 0,
      forms: [1],
      ops: [{
        kind: 'text', formId: 1, text: '첫째 줄\n둘째 줄', box: [480, 100, 200, 24], align: 18,
        fontSlot: 1, color: '#ffffff', outlineColor: '#000000', alpha: 255, blend: 'source-over', clip: null,
      }],
      reqs: [],
    }],
  };
  const multiWebExact = {
    ...multiNative,
    frames: [{
      tick: 0,
      forms: [1],
      ops: [
        {
          kind: 'text', formId: 1, text: '첫째 줄', box: [403, 68, 155, 33], align: 'left',
          fontSlot: 1, color: '#ffffff', outlineColor: '#000000', alpha: 255, blend: 'source-over', clip: null,
        },
        {
          kind: 'text', formId: 1, text: '둘째 줄', box: [403, 100, 155, 33], align: 'left',
          fontSlot: 1, color: '#ffffff', outlineColor: '#000000', alpha: 255, blend: 'source-over', clip: null,
        },
      ],
      reqs: [],
    }],
  };
  assert.equal(compareTraces(multiNative, multiWebExact).ok, true,
    'multiline VCENTRE odd blockH passes at 0px strict via CFL >> 1 inverse');
  const multiWebShift1 = structuredClone(multiWebExact);
  multiWebShift1.frames[0].ops[0].box[1] += 1;
  multiWebShift1.frames[0].ops[1].box[1] += 1;
  assert.equal(compareTraces(multiNative, multiWebShift1).ok, false,
    'multiline VCENTRE 1px shift fails strict');

  const leftNative = makeTextTrace([100, 200, 300, 28], 0);
  assert.equal(compareTraces(leftNative, makeTextTrace([101, 200, 300, 28], 'left')).ok, false,
    '1px left-anchor shift fails strict');
  assert.equal(compareTraces(leftNative, makeTextTrace([100, 201, 300, 28], 'left')).ok, false,
    '1px top-anchor shift fails strict');
});

test('anti-hack (rop6 wave0): runCli exits non-zero on strict mismatch unless --report-only', async () => {
  const base = makeSpriteTrace();
  assert.equal((await runTempCli(base, makeSpriteTrace())).code, 0, 'clean match exits 0');
  assert.equal((await runTempCli(base, makeSpriteTrace({ x: 11 }))).code, 1, '1px coord mismatch exits 1');
  assert.equal((await runTempCli(base, makeSpriteTrace({ alpha: 254 }))).code, 1, '1-byte alpha mismatch exits 1');
  assert.equal((await runTempCli(base, makeSpriteTrace({ alpha: 254 }), ['--report-only'])).code, 0,
    '--report-only exits 0 even on mismatch');

  const missedNative = makeSpriteTrace({}, { seed: { taps: [{ tick: 1, x: 10, y: 20, hitTested: false }] } });
  assert.equal((await runTempCli(missedNative, makeSpriteTrace())).code, 1, 'missed input exits 1');
  assert.equal((await runTempCli(missedNative, makeSpriteTrace(), ['--allow-missed-inputs'])).code, 0,
    '--allow-missed-inputs exits 0 on missed-input-only trace');
});

test('anti-hack (rop6 wave0): all 30/30 synthetic fault canaries pass under strict defaults', () => {
  const canary = runCanary();
  assert.equal(canary.baselineOk, true, 'canary baseline must pass');
  assert.equal(canary.total, 30, `expected 30 canaries (got ${canary.total})`);
  assert.equal(canary.passed, 30, `expected 30/30 canaries passed (got ${canary.passed}/${canary.total})`);
  assert.equal(canary.ok, true, 'runCanary().ok must be true');

  const requiredWave0 = [
    'coord_shift_1px',
    'alpha_off_by_one',
    'missed_input_rejected',
    'blend_mode_mismatch',
    'strict_clip_1px',
    'text_align_mismatch',
  ];
  const byName = new Map(canary.results.map((r) => [r.name, r]));
  for (const name of requiredWave0) {
    const entry = byName.get(name);
    assert.ok(entry, `required Wave 0 canary '${name}' must exist`);
    assert.equal(entry.ok, true, `required Wave 0 canary '${name}' must pass`);
  }
});

/* ---------------- static architectural anti-hack ratchets ---------------- */

test('anti-hack (rop6 wave0): render/** weak-map baseline and zero draw-mutation / ghost-alpha hacks', () => {
  const renderDir = path.join(ROOT, 'src', 'packs', 'rop6', 'render');
  const rop6Dir = path.join(ROOT, 'src', 'packs', 'rop6');

  const weakMapFiles = matchedRelativeJsFiles(renderDir, WEAK_MAP_RE);
  assert.deepEqual(weakMapFiles, ['paint.js', 'theater-paint.js', 'tree-painter.js', 'ui-art-host.js'],
    `render/** weak-map baseline drifted: got ${JSON.stringify(weakMapFiles)}`);

  const drawMutFiles = matchedRelativeJsFiles(renderDir, DRAW_MUTATION_RE);
  assert.deepEqual(drawMutFiles, [],
    `render/** draw-mutation counters must be zero: got ${JSON.stringify(drawMutFiles)}`);

  const ghostAlphaFiles = matchedRelativeJsFiles(rop6Dir, GHOST_ALPHA_RE);
  assert.deepEqual(ghostAlphaFiles, [],
    `src/packs/rop6/** alpha: 0.01 ghost-part hacks must be zero: got ${JSON.stringify(ghostAlphaFiles)}`);
});

test('anti-hack (rop6 wave0): rop6_web_trace.mjs never reads golden parity fixtures', () => {
  const tracePath = path.join(ROOT, 'tools', 'diff-harness', 'rop6_web_trace.mjs');
  const source = fs.readFileSync(tracePath, 'utf8');
  assert.equal(GOLDEN_DIR_RE.test(source), false,
    'rop6_web_trace.mjs must never reference rop6-parity-ui or rop6-parity-ui-events golden fixtures');
});

/* ---------------- golden fixture integrity lock (34 + 8 = 42) ---------------- */

test('anti-hack (rop6 wave0): all 34 static + 8 event golden fixtures are intact with zero missed inputs', () => {
  const dirs = [
    { rel: 'tests/fixtures/rop6-parity-ui', expectedNames: [...CANONICAL_SCENARIOS].sort(), minFrames: 1 },
    { rel: 'tests/fixtures/rop6-parity-ui-events', expectedNames: [...EVENT_SCENARIO_NAMES].sort(), minFrames: 2 },
  ];
  let total = 0;
  for (const { rel, expectedNames, minFrames } of dirs) {
    const files = fs.readdirSync(path.join(ROOT, rel))
      .filter((name) => name.endsWith('.json'))
      .sort();
    assert.deepEqual(files.map((f) => f.slice(0, -5)), expectedNames,
      `${rel} fixture set mismatch (found ${files.length}, expected ${expectedNames.length})`);
    for (const file of files) {
      total += 1;
      assertGoldenFixtureIntact(rel, file, minFrames);
    }
  }
  assert.equal(total, 42, `expected 42 golden fixtures (34 static + 8 event), found ${total}`);
});
