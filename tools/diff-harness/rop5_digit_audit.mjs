#!/usr/bin/env node
// @ts-check
/**
 * Pack 5 digit-blit audit: native expanded number blits vs actual web
 * Canvas `drawImage` ops.
 *
 * The canonical Pack 5 fixtures (`tests/fixtures/rop5-parity-ui/*.json`)
 * record native `number` ops (summaries). The native oracle flag
 * `--number-blits` instead emits the real per-digit `image` blits behind
 * each summary, and the web harness captures the actual `drawImage` calls
 * before any trace normalization. This tool compares those two image-op
 * streams strictly (ordered `setNo`, `imgNo`, dest `x/y/w/h` and full
 * `srcRect`; alpha/clip are intentionally not compared), restricted to
 * the exact `(setNo, imgNo === baseImg)` strips of the canonical summary.
 *
 * Usage:
 *   node tools/diff-harness/rop5_digit_audit.mjs --native-dir <dir> --out <report.json> [--only <name,name>]
 *   node tools/diff-harness/rop5_digit_audit.mjs --events --native-dir <dir> --out <report.json> [--only <name,name>]
 *
 * `--native-dir` must contain expanded `<scenario>.json` oracle traces.
 * By default the static form-probe fixtures are audited; with `--events`
 * the event-timeline fixtures are audited instead. Both modes compare
 * frame by frame. Only scenarios containing a `number` op are processed;
 * `--only` restricts the run to a comma-separated subset.
 *
 * Exit code: 0 = no mismatches, 1 = mismatches (report written),
 * 2 = error (bad args, missing/unexpanded native trace, malformed input,
 * no native coverage for a strip, or a web capture failure).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createLiveBootHarness, SCENARIO_NAMES, EVENT_SCENARIO_NAMES } from './rop5_web_trace.mjs';
import { runFormProbe } from './rop5_form_probe.mjs';
import { runEventProbe } from './rop5_event_probe.mjs';

export const DIGIT_AUDIT_FORMAT = 'rop5-digit-audit-v1';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const DEFAULT_FIXTURE_DIR = path.join(ROOT, 'tests', 'fixtures', 'rop5-parity-ui');
const DEFAULT_EVENT_FIXTURE_DIR = path.join(ROOT, 'tests', 'fixtures', 'rop5-parity-ui-events');

export const DIGIT_AUDIT_USAGE = [
  'Pack 5 digit-blit audit (native --number-blits traces vs actual web drawImage ops)',
  'Usage:',
  '  node tools/diff-harness/rop5_digit_audit.mjs --native-dir <dir> --out <report.json> [--only <name,name>]',
  '  node tools/diff-harness/rop5_digit_audit.mjs --events --native-dir <dir> --out <report.json> [--only <name,name>]',
  'Options:',
  '  --events            Audit event timelines (rop5-parity-ui-events) instead of static form probes',
  '  --native-dir <dir>  Directory of expanded native <scenario>.json traces (--number-blits)',
  '  --out <json>        Write the audit report JSON to <json>',
  '  --only <names>      Comma-separated canonical digit scenarios to audit (default: all discovered)',
  '  --help, -h          Show this help',
].join('\n');

/**
 * @typedef {Record<string, unknown>} DigitOp
 * @typedef {{ setNo: number, baseImg: number }} DigitStrip
 * @typedef {{ setNo: number, imgNo: number, x: number, y: number, w: number, h: number, srcRect: number[] }} DigitBlit
 * @typedef {{ index: number, expected: DigitBlit | null, actual: DigitBlit | null }} DigitBlitDifference
 * @typedef {{ expected: number, actual: number, differences: DigitBlitDifference[] }} DigitBlitComparison
 * @typedef {{ tick: number, ops: DigitOp[] }} DigitFrame
 * @typedef {{ tick: number | null, ops: DigitOp[] }} DigitTraceFrame
 * @typedef {{ frame: number, tick: number, index: number, expected: DigitBlit | null, actual: DigitBlit | null }} DigitFrameDifference
 * @typedef {{ frames: number, expected: number, actual: number, differences: DigitFrameDifference[] }} DigitFramesComparison
 * @typedef {{ scenario: string, ops: DigitOp[], frames: DigitTraceFrame[] }} DigitScenarioEntry
 * @typedef {{ nativeDir: string | null, out: string | null, only: string[] | null, help: boolean, events: boolean }} DigitAuditArgs
 * @typedef {{ scenario: string, frames: number, expected: number, actual: number, mismatchCount: number, differences: DigitFrameDifference[] }} DigitSceneReport
 * @typedef {{ format: string, nativeDir: string, scenarios: DigitSceneReport[], totals: { scenarios: number, frames: number, expected: number, actual: number, mismatchCount: number } }} DigitAuditReport
 * @typedef {{ code: number, help: boolean, report: DigitAuditReport | null, out: string | null }} DigitAuditResult
 */

/** @param {string} message @returns {never} */
function fail(message) {
  throw new Error(`rop5_digit_audit: ${message}`);
}

/** @param {unknown} value @returns {boolean} */
function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Integer-valued view of a finite number field; anything else is null.
 * @param {unknown} value
 * @returns {number | null}
 */
function finiteIntValue(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
  return null;
}

/**
 * @param {unknown} value
 * @returns {number | null}
 */
function finiteNumberValue(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return null;
}

/**
 * @param {unknown} value
 * @param {string} label
 * @returns {DigitOp[]}
 */
function assertOpsArray(value, label) {
  if (!Array.isArray(value)) fail(`${label} must be an array of ops`);
  for (let i = 0; i < value.length; i += 1) {
    if (!isPlainObject(value[i])) fail(`${label}[${i}] must be an op object`);
  }
  return /** @type {DigitOp[]} */ (value);
}

/**
 * @param {DigitOp} op
 * @returns {boolean}
 */
function isNumberOp(op) {
  return op.kind === 'number';
}

/**
 * @param {DigitOp} op
 * @returns {boolean}
 */
function isImageOp(op) {
  return op.kind === 'image';
}

/**
 * Distinct `(setNo, baseImg)` strips declared by the summary ops.
 * @param {DigitOp[]} summaryOps
 * @returns {DigitStrip[]}
 */
function extractStrips(summaryOps) {
  /** @type {DigitStrip[]} */
  const strips = [];
  const seen = new Set();
  for (const op of summaryOps) {
    if (!isNumberOp(op)) continue;
    const setNo = finiteIntValue(op.setNo);
    const baseImg = finiteIntValue(op.baseImg);
    if (setNo === null || baseImg === null) {
      fail(`summary number op requires integer setNo and baseImg (got setNo=${String(op.setNo)}, baseImg=${String(op.baseImg)})`);
    }
    const key = `${setNo}:${baseImg}`;
    if (seen.has(key)) continue;
    seen.add(key);
    strips.push({ setNo, baseImg });
  }
  if (strips.length === 0) fail('summaryOps contains no number ops (no digit strips to audit)');
  return strips;
}

/**
 * Whether an image op draws a digit of one strip. Every Pack 5 digit is
 * drawn from the single strip image identified by the exact pair
 * (`setNo`, `imgNo === baseImg`), with the digit cell in `srcRect`;
 * adjacent `imgNo`s in the same set are unrelated decorations.
 * @param {DigitOp} op
 * @param {DigitStrip} strip
 * @returns {boolean}
 */
function belongsToStrip(op, strip) {
  if (!isImageOp(op)) return false;
  const setNo = finiteIntValue(op.setNo);
  const imgNo = finiteIntValue(op.imgNo);
  if (setNo === null || imgNo === null) return false;
  return setNo === strip.setNo && imgNo === strip.baseImg;
}

/**
 * @param {DigitOp} op
 * @param {DigitStrip[]} strips
 * @returns {boolean}
 */
function belongsToAnyStrip(op, strips) {
  return strips.some((strip) => belongsToStrip(op, strip));
}

/**
 * Every declared strip must have at least one native draw; an audit with
 * no expected draws for a strip is an error, never a pass.
 * @param {DigitStrip[]} strips
 * @param {DigitOp[]} nativeOps
 * @returns {void}
 */
function assertNativeStripCoverage(strips, nativeOps) {
  for (const strip of strips) {
    if (!nativeOps.some((op) => belongsToStrip(op, strip))) {
      fail(`nativeOps has no digit draws for strip setNo=${strip.setNo} baseImg=${strip.baseImg}`);
    }
  }
}

/**
 * Normalize one matched digit image op to its strictly compared fields.
 * @param {DigitOp} op
 * @param {string} label
 * @returns {DigitBlit}
 */
function normalizeBlit(op, label) {
  const setNo = finiteIntValue(op.setNo);
  const imgNo = finiteIntValue(op.imgNo);
  const x = finiteNumberValue(op.x);
  const y = finiteNumberValue(op.y);
  const w = finiteNumberValue(op.w);
  const h = finiteNumberValue(op.h);
  if (setNo === null || imgNo === null || x === null || y === null || w === null || h === null) {
    fail(`${label} digit image op is malformed (requires integer setNo/imgNo and finite x/y/w/h)`);
  }
  if (!Array.isArray(op.srcRect) || op.srcRect.length < 4) {
    fail(`${label} digit image op is malformed (requires a srcRect of at least 4 numbers)`);
  }
  const srcRect = op.srcRect.map((value) => {
    const n = finiteNumberValue(value);
    if (n === null) fail(`${label} digit image op has a non-numeric srcRect entry`);
    return n;
  });
  return { setNo, imgNo, x, y, w, h, srcRect };
}

/**
 * Digit blits of `ops`, in stream order, restricted to the given strips.
 * @param {DigitOp[]} ops
 * @param {DigitStrip[]} strips
 * @param {string} label
 * @returns {DigitBlit[]}
 */
function selectDigitBlits(ops, strips, label) {
  /** @type {DigitBlit[]} */
  const selected = [];
  for (let i = 0; i < ops.length; i += 1) {
    if (belongsToAnyStrip(ops[i], strips)) selected.push(normalizeBlit(ops[i], `${label}[${i}]`));
  }
  return selected;
}

/**
 * @param {DigitBlit} a
 * @param {DigitBlit} b
 * @returns {boolean}
 */
function blitsEqual(a, b) {
  return a.setNo === b.setNo && a.imgNo === b.imgNo
    && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
    && a.srcRect.length === b.srcRect.length
    && a.srcRect.every((value, i) => value === b.srcRect[i]);
}

/**
 * Compare expected (native expanded) and actual (web raw) digit blits.
 *
 * The strips to compare are derived from `summaryOps` only. Both other
 * streams are filtered to image ops belonging to those strips, in stream
 * order, and compared position by position on `setNo`, `imgNo`, dest
 * `x/y/w/h` and the full `srcRect` (no alpha/clip comparison).
 *
 * @param {DigitOp[]} summaryOps canonical `frames[0].ops` with `number` ops.
 * @param {DigitOp[]} nativeOps expanded native `frames[0].ops` (`--number-blits`).
 * @param {DigitOp[]} webOps actual web raw image ops captured before normalization.
 * @returns {DigitBlitComparison} counts plus one difference per mismatched
 *   index (`expected: null` for extras, `actual: null` for missing draws).
 */
export function compareDigitBlits(summaryOps, nativeOps, webOps) {
  const summary = assertOpsArray(summaryOps, 'summaryOps');
  const native = assertOpsArray(nativeOps, 'nativeOps');
  const web = assertOpsArray(webOps, 'webOps');
  if (native.some((op) => isNumberOp(op))) {
    fail('nativeOps is unexpanded (contains number ops); regenerate it with --number-blits');
  }
  const strips = extractStrips(summary);
  assertNativeStripCoverage(strips, native);
  const expected = selectDigitBlits(native, strips, 'nativeOps');
  const actual = selectDigitBlits(web, strips, 'webOps');
  /** @type {DigitBlitDifference[]} */
  const differences = [];
  const length = Math.max(expected.length, actual.length);
  for (let index = 0; index < length; index += 1) {
    const exp = index < expected.length ? expected[index] : null;
    const act = index < actual.length ? actual[index] : null;
    if (exp !== null && act !== null && blitsEqual(exp, act)) continue;
    differences.push({ index, expected: exp, actual: act });
  }
  return { expected: expected.length, actual: actual.length, differences };
}

/**
 * Validate one frames-array argument.
 * @param {unknown} value
 * @param {string} label
 * @returns {DigitFrame[]}
 */
function assertFramesArray(value, label) {
  if (!Array.isArray(value)) fail(`${label} must be an array of frames`);
  return value.map((frame, i) => {
    if (!isPlainObject(frame)) fail(`${label}[${i}] must be a frame object`);
    const record = /** @type {Record<string, unknown>} */ (frame);
    const tick = finiteNumberValue(record.tick);
    if (tick === null) fail(`${label}[${i}].tick must be a finite number`);
    return { tick, ops: assertOpsArray(record.ops, `${label}[${i}].ops`) };
  });
}

/**
 * Compare digit blits frame by frame across three aligned frame streams.
 *
 * All three arrays must have the same length and matching ticks. Every
 * summary frame carrying `number` ops is compared with
 * `compareDigitBlits`; differences keep stream order and are tagged with
 * their frame `index` position (`frame`) and `tick`.
 *
 * @param {DigitFrame[]} summaryFrames canonical frames with `number` ops.
 * @param {DigitFrame[]} nativeFrames expanded native frames (`--number-blits`).
 * @param {DigitFrame[]} webFrames actual web raw frames (ops already raw images).
 * @returns {DigitFramesComparison} numeric-frame count, totals, and tagged differences.
 */
export function compareDigitFrames(summaryFrames, nativeFrames, webFrames) {
  const summary = assertFramesArray(summaryFrames, 'summaryFrames');
  const native = assertFramesArray(nativeFrames, 'nativeFrames');
  const web = assertFramesArray(webFrames, 'webFrames');
  if (summary.length !== native.length || summary.length !== web.length) {
    fail(`frame count mismatch (lengths must be equal): summaryFrames=${summary.length},`
      + ` nativeFrames=${native.length}, webFrames=${web.length}`);
  }
  for (let i = 0; i < native.length; i += 1) {
    if (native[i].ops.some((op) => isNumberOp(op))) {
      fail(`nativeFrames[${i}] is unexpanded (contains number ops); regenerate it with --number-blits`);
    }
  }
  let frames = 0;
  let expected = 0;
  let actual = 0;
  /** @type {DigitFrameDifference[]} */
  const differences = [];
  for (let i = 0; i < summary.length; i += 1) {
    if (summary[i].tick !== native[i].tick || summary[i].tick !== web[i].tick) {
      fail(`tick mismatch at frame ${i}: summary tick=${summary[i].tick},`
        + ` native tick=${native[i].tick}, web tick=${web[i].tick}`);
    }
    if (!summary[i].ops.some((op) => isNumberOp(op))) continue;
    frames += 1;
    const comparison = compareDigitBlits(summary[i].ops, native[i].ops, web[i].ops);
    expected += comparison.expected;
    actual += comparison.actual;
    for (const difference of comparison.differences) {
      differences.push({ frame: i, tick: summary[i].tick, ...difference });
    }
  }
  if (frames === 0) fail('no numeric frames: summaryFrames contains no number ops in any frame');
  return { frames, expected, actual, differences };
}

/**
 * @param {string} filePath
 * @param {string} label
 * @returns {unknown}
 */
function readJsonChecked(filePath, label) {
  /** @type {string} */
  let text;
  try {
    text = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    fail(`cannot read ${label}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (text.trim().length === 0) fail(`${label} is empty`);
  try {
    return JSON.parse(text);
  } catch (error) {
    fail(`${label} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * All frames of a trace, keeping each frame's tick as-is (null when the
 * trace carries no finite tick; frame comparison validates ticks).
 * @param {unknown} data
 * @param {string} label
 * @returns {DigitTraceFrame[]}
 */
function framesOfTrace(data, label) {
  if (!isPlainObject(data)) fail(`${label} must be a JSON object trace`);
  const trace = /** @type {Record<string, unknown>} */ (data);
  if (!Array.isArray(trace.frames) || trace.frames.length === 0) {
    fail(`${label}.frames must be a non-empty array`);
  }
  return trace.frames.map((frame, i) => {
    if (!isPlainObject(frame)) fail(`${label}.frames[${i}] must be an object`);
    const record = /** @type {Record<string, unknown>} */ (frame);
    return {
      tick: finiteNumberValue(record.tick),
      ops: assertOpsArray(record.ops, `${label}.frames[${i}].ops`),
    };
  });
}

/**
 * Discover every recognized scenario in a canonical fixture directory
 * whose frames contain at least one `number` op.
 * @param {string} fixtureDir
 * @param {readonly string[]} recognizedNames
 * @param {string} kindLabel
 * @returns {DigitScenarioEntry[]}
 */
function discoverScenarios(fixtureDir, recognizedNames, kindLabel) {
  const absDir = path.resolve(fixtureDir);
  /** @type {fs.Stats} */
  let stat;
  try {
    stat = fs.statSync(absDir);
  } catch (error) {
    fail(`cannot read canonical fixture directory ${fixtureDir}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!stat.isDirectory()) fail(`canonical fixture path ${fixtureDir} is not a directory`);
  const files = fs.readdirSync(absDir)
    .filter((name) => name.endsWith('.json'))
    .sort();
  if (files.length === 0) fail(`canonical fixture directory ${fixtureDir} contains no *.json files`);
  /** @type {DigitScenarioEntry[]} */
  const found = [];
  for (const file of files) {
    const scenario = file.slice(0, -'.json'.length);
    if (!recognizedNames.includes(scenario)) {
      fail(`unrecognized canonical scenario '${scenario}' in ${file} (not a ${kindLabel} scenario)`);
    }
    const frames = framesOfTrace(readJsonChecked(path.join(absDir, file), file), file);
    if (frames.some((frame) => frame.ops.some((op) => isNumberOp(op)))) {
      found.push({ scenario, ops: frames[0].ops, frames });
    }
  }
  if (found.length === 0) fail(`no canonical fixtures with number ops found in ${fixtureDir}`);
  return found;
}

/**
 * Discover every canonical static form-probe scenario with a `number` op.
 * @param {string} [fixtureDir]
 * @returns {DigitScenarioEntry[]}
 */
export function discoverDigitScenarios(fixtureDir = DEFAULT_FIXTURE_DIR) {
  return discoverScenarios(fixtureDir, SCENARIO_NAMES, 'static form-probe');
}

/**
 * Discover every canonical event-timeline scenario with a `number` op.
 * @param {string} [fixtureDir]
 * @returns {DigitScenarioEntry[]}
 */
export function discoverDigitEventScenarios(fixtureDir = DEFAULT_EVENT_FIXTURE_DIR) {
  return discoverScenarios(fixtureDir, EVENT_SCENARIO_NAMES, 'event-timeline');
}

/**
 * Parse CLI arguments for the digit audit tool.
 * @param {string[]} argv arguments after the script name.
 * @returns {DigitAuditArgs}
 */
export function parseDigitAuditArgs(argv) {
  /** @type {DigitAuditArgs} */
  const opts = { nativeDir: null, out: null, only: null, help: false, events: false };
  const seen = new Set();
  /**
   * @param {string} flag
   * @param {string | undefined} inline
   * @param {number} i
   * @returns {string}
   */
  const takeValue = (flag, inline, i) => {
    if (seen.has(flag)) fail(`${flag} may only be given once`);
    seen.add(flag);
    const value = inline !== undefined ? inline : argv[i + 1];
    if (value === undefined || value.length === 0 || (inline === undefined && value.startsWith('--'))) {
      fail(`${flag} requires a non-empty value`);
    }
    return value;
  };
  /** @type {string | null} */
  let onlyRaw = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--events') {
      if (seen.has('--events')) fail('--events may only be given once');
      seen.add('--events');
      opts.events = true;
    } else if (arg === '--native-dir') {
      opts.nativeDir = takeValue('--native-dir', undefined, i);
      i += 1;
    } else if (arg.startsWith('--native-dir=')) {
      opts.nativeDir = takeValue('--native-dir', arg.slice('--native-dir='.length), i);
    } else if (arg === '--out') {
      opts.out = takeValue('--out', undefined, i);
      i += 1;
    } else if (arg.startsWith('--out=')) {
      opts.out = takeValue('--out', arg.slice('--out='.length), i);
    } else if (arg === '--only') {
      onlyRaw = takeValue('--only', undefined, i);
      i += 1;
    } else if (arg.startsWith('--only=')) {
      onlyRaw = takeValue('--only', arg.slice('--only='.length), i);
    } else {
      fail(`unknown argument: ${arg} (see --help)`);
    }
  }
  if (onlyRaw !== null) {
    const tokens = onlyRaw.split(',').map((token) => token.trim());
    if (tokens.some((token) => token.length === 0)) {
      fail('--only requires a comma-separated list of non-empty scenario names');
    }
    opts.only = tokens;
  }
  return opts;
}

/**
 * Resolve `--only` against the discovered digit scenarios.
 * @param {DigitScenarioEntry[]} discovered
 * @param {string[] | null} only
 * @returns {string[]}
 */
function selectScenarioNames(discovered, only) {
  if (only === null) return discovered.map((entry) => entry.scenario);
  const known = new Set(discovered.map((entry) => entry.scenario));
  /** @type {string[]} */
  const selected = [];
  const seen = new Set();
  for (const name of only) {
    if (seen.has(name)) continue;
    seen.add(name);
    if (!known.has(name)) {
      fail(`--only scenario '${name}' is not a recognized digit scenario (known: ${[...known].join(', ')})`);
    }
    selected.push(name);
  }
  if (selected.length === 0) fail('--only selects no scenarios');
  return selected;
}

/**
 * Load one expanded native trace, rejecting missing files, traces with
 * unexpected metadata, and unexpanded traces.
 * @param {string} nativeDir
 * @param {string} scenario
 * @param {boolean} eventsMode
 * @returns {DigitTraceFrame[]}
 */
function loadNativeFrames(nativeDir, scenario, eventsMode) {
  const file = path.join(nativeDir, `${scenario}.json`);
  if (!fs.existsSync(file)) fail(`missing expanded native trace for '${scenario}': ${file}`);
  const data = readJsonChecked(file, `native trace ${scenario}`);
  if (!isPlainObject(data)) fail(`native trace ${scenario} must be a JSON object trace`);
  const trace = /** @type {Record<string, unknown>} */ (data);
  const expectedMode = eventsMode ? 'event-timeline' : 'form-probe';
  if (trace.source !== 'native-unicorn' || trace.status !== 'ok'
    || trace.scenario !== scenario || trace.mode !== expectedMode) {
    fail(`native trace for '${scenario}' has unexpected metadata (expected source=native-unicorn,`
      + ` status=ok, scenario=${scenario}, mode=${expectedMode}; got source=${String(trace.source)},`
      + ` status=${String(trace.status)}, scenario=${String(trace.scenario)}, mode=${String(trace.mode)})`);
  }
  const frames = framesOfTrace(data, `native trace ${scenario}`);
  if (frames.some((frame) => frame.ops.some((op) => isNumberOp(op)))) {
    fail(`native trace for '${scenario}' is unexpanded (contains number ops); regenerate it with --number-blits`);
  }
  return frames;
}

/**
 * View trace frames as comparison frames (`compareDigitFrames` validates
 * the ticks, rejecting missing/non-finite ones).
 * @param {DigitTraceFrame[]} frames
 * @returns {DigitFrame[]}
 */
function toDigitFrames(frames) {
  return frames.map((frame) => ({ tick: /** @type {number} */ (frame.tick), ops: frame.ops }));
}

/**
 * Compare one scenario frame by frame (both modes). Frame-count and tick
 * drift between any of the three streams is rejected by
 * `compareDigitFrames`.
 * @param {DigitTraceFrame[]} summaryFrames
 * @param {DigitTraceFrame[]} nativeFrames
 * @param {DigitTraceFrame[]} webFrames
 * @returns {DigitFramesComparison}
 */
function compareSceneFrames(summaryFrames, nativeFrames, webFrames) {
  return compareDigitFrames(
    toDigitFrames(summaryFrames), toDigitFrames(nativeFrames), toDigitFrames(webFrames),
  );
}

/**
 * Capture the actual web `drawImage` ops of one probe scenario, before
 * trace normalization, on a fresh live-boot harness (disposed afterwards).
 * The harness is created with `captureRawImages: true` and associates
 * each driven frame's `ops` array with its raw images via
 * `harness.rawImagesFor(frame.ops)`; a missing association is an error.
 *
 * @param {string} scenario
 * @param {boolean} eventsMode
 * @returns {Promise<DigitTraceFrame[]>}
 */
async function captureWebProbeFrames(scenario, eventsMode) {
  const harness = /** @type {any} */ (createLiveBootHarness({ captureRawImages: true }));
  try {
    if (typeof harness.rawImagesFor !== 'function') {
      fail(`live harness for '${scenario}' does not provide rawImagesFor (captureRawImages: true)`);
    }
    const driven = eventsMode
      ? await runEventProbe(harness, scenario)
      : await runFormProbe(harness, scenario);
    if (!Array.isArray(driven) || driven.length === 0) {
      fail(`web probe for '${scenario}' returned no frames`);
    }
    return driven.map((frame, i) => {
      if (!isPlainObject(frame)) fail(`web probe frame ${i} for '${scenario}' must be an object`);
      const record = /** @type {Record<string, unknown>} */ (frame);
      const raw = harness.rawImagesFor(record.ops);
      if (raw === undefined) {
        fail(`web probe frame ${i} for '${scenario}' has no associated raw images`
          + ' (rawImagesFor returned undefined)');
      }
      return { tick: finiteNumberValue(record.tick), ops: raw };
    });
  } finally {
    harness.dispose();
  }
}

/**
 * Run the digit audit CLI.
 * @param {string[]} [argv] arguments after the script name.
 * @returns {Promise<DigitAuditResult>}
 */
export async function runDigitAudit(argv = process.argv.slice(2)) {
  const opts = parseDigitAuditArgs(argv);
  if (opts.help) {
    process.stdout.write(`${DIGIT_AUDIT_USAGE}\n`);
    return { code: 0, help: true, report: null, out: null };
  }
  if (opts.nativeDir === null) fail('--native-dir is required (see --help)');
  if (opts.out === null) fail('--out is required (see --help)');
  const nativeDir = path.resolve(opts.nativeDir);
  const discovered = opts.events ? discoverDigitEventScenarios() : discoverDigitScenarios();
  const selected = selectScenarioNames(discovered, opts.only);
  const framesByScenario = new Map(discovered.map((entry) => [entry.scenario, entry.frames]));
  /** @type {DigitSceneReport[]} */
  const scenes = [];
  let totalFrames = 0;
  let totalExpected = 0;
  let totalActual = 0;
  let totalMismatches = 0;
  for (const scenario of selected) {
    const summaryFrames = framesByScenario.get(scenario);
    if (!summaryFrames) fail(`internal error: no canonical frames for '${scenario}'`);
    const nativeFrames = loadNativeFrames(nativeDir, scenario, opts.events);
    const webFrames = await captureWebProbeFrames(scenario, opts.events);
    const comparison = compareSceneFrames(summaryFrames, nativeFrames, webFrames);
    scenes.push({
      scenario,
      frames: comparison.frames,
      expected: comparison.expected,
      actual: comparison.actual,
      mismatchCount: comparison.differences.length,
      differences: comparison.differences,
    });
    totalFrames += comparison.frames;
    totalExpected += comparison.expected;
    totalActual += comparison.actual;
    totalMismatches += comparison.differences.length;
  }
  /** @type {DigitAuditReport} */
  const report = {
    format: DIGIT_AUDIT_FORMAT,
    nativeDir,
    scenarios: scenes,
    totals: {
      scenarios: scenes.length,
      frames: totalFrames,
      expected: totalExpected,
      actual: totalActual,
      mismatchCount: totalMismatches,
    },
  };
  const outPath = path.resolve(opts.out);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  return { code: totalMismatches > 0 ? 1 : 0, help: false, report, out: outPath };
}

/**
 * CLI entry point: sets `process.exitCode` (1 on mismatches, 2 on error).
 * @param {string[]} [argv]
 * @returns {Promise<number>}
 */
export async function main(argv = process.argv.slice(2)) {
  try {
    const { code } = await runDigitAudit(argv);
    process.exitCode = code;
    return code;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 2;
    return 2;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  void main(process.argv.slice(2));
}
