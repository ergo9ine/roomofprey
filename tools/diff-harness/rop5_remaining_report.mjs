#!/usr/bin/env node
// @ts-check
/**
 * Pack 5 remaining-forms review gallery (`--review-dir` -> report.html).
 * Exit: 0 written, 2 bad args or bad/incomplete/stale inputs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { validateNativeCapture } from './rop5_remaining_review.mjs';
import { traceTicksFor, visualTicksFor } from './rop5_remaining_diff.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLACEHOLDER = '__ROP5_REPORT_DATA_JSON__';
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const STARTUP_COUNT_KEYS = ['frames', 'drawOps', 'matchedOps', 'hitSamples', 'controlHits', 'formFallbacks', 'controls'];
const HELP = 'Usage: node tools/diff-harness/rop5_remaining_report.mjs --review-dir <dir>\n' +
  'Writes <dir>/report.html only; exit 2 on bad args or bad/incomplete/stale inputs.';

/** @param {unknown} error @returns {string} */
const errMsg = (error) => (error instanceof Error ? error.message : String(error));
/** @param {string} message @returns {never} */
function fail(message) {
  throw new Error(`rop5_remaining_report: ${message}`);
}
const isRecord = (/** @type {any} */ value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isNonnegInt = (/** @type {any} */ value) => Number.isInteger(value) && value >= 0;
const isNonEmptyStr = (/** @type {any} */ value) => typeof value === 'string' && value.length > 0;
const frameKey = (/** @type {number} */ id, /** @type {number} */ tick) => `${id}:${tick}`;

/** Layout rows the overlay needs, plus exact frame ticks and ops arrays. */
function validateLayoutFrames(
  /** @type {any} */ layout, /** @type {any} */ frames, /** @type {number} */ formId, /** @type {string} */ label) {
  if (!Array.isArray(layout)) fail(`${label}.layout must be an array`);
  layout.forEach((/** @type {any} */ row, i) => {
    if (!isRecord(row)) fail(`${label}.layout[${i}] must be an object`);
    for (const key of ['kind', 'x', 'y', 'w', 'h']) {
      if (!Number.isInteger(row[key])) fail(`${label}.layout[${i}].${key} must be an integer`);
    }
    if (row.regIndex !== null && !Number.isInteger(row.regIndex)) fail(`${label}.layout[${i}].regIndex must be an integer or null`);
  });
  if (!Array.isArray(frames)) fail(`${label}.frames must be an array`);
  const expected = traceTicksFor(formId);
  const ticks = frames.map((/** @type {any} */ frame) => (isRecord(frame) ? frame.tick : undefined));
  if (ticks.length !== expected.length || ticks.some((tick, i) => tick !== expected[i])) {
    fail(`${label} frame ticks must be [${expected}], got [${ticks}]`);
  }
  frames.forEach((/** @type {any} */ frame, i) => {
    if (!isRecord(frame) || !Array.isArray(frame.ops)) fail(`${label}.frames[${i}] must be an object with an ops array`);
  });
}

function validateSummary(/** @type {any} */ summary) {
  if (!isRecord(summary)) fail('summary.json must be a JSON object');
  if (summary.format !== 'rop5-remaining-review-v1') fail('summary format must be "rop5-remaining-review-v1"');
  if (typeof summary.ok !== 'boolean') fail('summary.ok must be a boolean');
  if (!Array.isArray(summary.forms) || summary.forms.length === 0) fail('summary.forms must be a nonempty array');
  summary.forms.forEach((/** @type {any} */ form, i) => {
    const label = `summary forms[${i}]`;
    if (!isRecord(form)) fail(`${label} must be an object`);
    if (!Number.isInteger(form.formId) || form.formId < 1 || form.formId > 76) fail(`${label}.formId must be an integer in 1..76`);
    if (!isNonEmptyStr(form.base) || !isNonEmptyStr(form.verdict)) fail(`${label} base/verdict must be nonempty strings`);
    if (form.driver !== null && !isNonEmptyStr(form.driver)) fail(`${label}.driver must be null or a nonempty string`);
    for (const key of ['controls', 'registered', 'hitSamples']) {
      if (!isNonnegInt(form[key])) fail(`${label}.${key} must be a nonnegative integer`);
    }
    if (form.driver === null) {
      if (form.startup !== undefined && form.startup !== null) fail(`${label}.startup must be null when driver is null`);
    } else {
      if (!isRecord(form.startup)) fail(`${label}.startup must be an object when driver is present`);
      if (typeof form.startup.ok !== 'boolean') fail(`${label}.startup.ok must be a boolean`);
      for (const key of STARTUP_COUNT_KEYS) {
        if (!isNonnegInt(form.startup[key])) fail(`${label}.startup.${key} must be a nonnegative integer`);
      }
    }
  });
  return summary.forms;
}

/** Hits must land in the viewport and targets must address a layout row (or -1/-2). */
function validateHits(/** @type {any} */ hits, /** @type {any[]} */ layout, /** @type {string} */ label) {
  if (!Array.isArray(hits)) fail(`${label}.hits must be an array`);
  hits.forEach((/** @type {any} */ hit, i) => {
    if (!isRecord(hit)) fail(`${label}.hits[${i}] must be an object`);
    if (!Number.isInteger(hit.x) || !Number.isInteger(hit.y) || !Number.isInteger(hit.target)) {
      fail(`${label}.hits[${i}] x/y/target must be integers`);
    }
    if (hit.x < 0 || hit.x >= 960 || hit.y < 0 || hit.y >= 640) fail(`${label}.hits[${i}] (${hit.x},${hit.y}) outside 960x640 viewport`);
    const inRange = hit.target === -1 || hit.target === -2 || (hit.target >= 0 && hit.target < layout.length);
    if (!inRange) fail(`${label}.hits[${i}] target ${hit.target} out of range for layout length ${layout.length}`);
  });
}

/** Settled end-state snapshot: tick 45 required, or exactly null when not required (form 30 generic). */
function validateSettled(/** @type {any} */ settled, /** @type {string} */ label, /** @type {boolean} */ required) {
  if (!required) {
    if (settled !== null) fail(`${label}.settled must be null`);
    return;
  }
  if (!isRecord(settled)) fail(`${label}.settled must be an object with tick 45`);
  if (settled.tick !== 45) fail(`${label}.settled.tick must be 45`);
  if (!Array.isArray(settled.layout)) fail(`${label}.settled.layout must be an array`);
  validateHits(settled.hits, settled.layout, `${label}.settled`);
}

/** Checks beyond validateNativeCapture: layout/source match and the driver startup layer. */
function validateNativeForms(/** @type {any} */ native, /** @type {any[]} */ summaryForms) {
  summaryForms.forEach((/** @type {any} */ entry, i) => {
    const form = native.forms[i];
    const label = `native form ${entry.formId}`;
    validateLayoutFrames(form.layout, form.frames, entry.formId, label);
    validateHits(form.hits, form.layout, label);
    validateSettled(form.settled, label, entry.formId !== 30);
    const sourceControls = native.source.forms[entry.formId - 1].controls;
    if (!Array.isArray(sourceControls) || form.layout.length !== sourceControls.length) {
      fail(`${label} layout must match source controls (layout ${form.layout.length})`);
    }
    if (entry.driver === null) {
      if (form.driver !== null) fail(`${label}.driver must be null`);
    } else {
      if (!isRecord(form.driver) || form.driver.formId !== entry.formId || form.driver.driver !== entry.driver) fail(`${label}.driver identity mismatch`);
      if (!isRecord(form.driver.inspection)) fail(`${label}.driver.inspection must be an object`);
      validateLayoutFrames(form.driver.inspection.layout, form.driver.frames, entry.formId, `${label}.driver`);
      validateHits(form.driver.inspection.hits, form.driver.inspection.layout, `${label}.driver.inspection`);
      validateSettled(form.driver.settled, `${label}.driver`, true);
    }
  });
  return native.forms;
}

function indexVisualFrames(/** @type {any} */ entries, /** @type {string} */ label) {
  if (!Array.isArray(entries)) fail(`${label} must be an array`);
  const byKey = new Map();
  entries.forEach((/** @type {any} */ entry, i) => {
    const at = `${label}[${i}]`;
    if (!isRecord(entry)) fail(`${at} must be an object`);
    if (!Number.isInteger(entry.tick) || entry.tick < 0) fail(`${at}.tick must be a nonnegative integer`);
    if (!isNonnegInt(entry.ops)) fail(`${at}.ops must be a nonnegative integer`);
    for (const key of ['ssim', 'mismatchPct', 'maxChannelDelta']) {
      const value = entry[key];
      if (value !== undefined && value !== null && !Number.isFinite(value)) fail(`${at}.${key} must be null or a finite number`);
    }
    const key = frameKey(entry.formId, entry.tick);
    if (byKey.has(key)) fail(`${label} contains duplicate frame ${key}`);
    byKey.set(key, entry);
  });
  return byKey;
}

function assertFrameSet(
  /** @type {Map<string, any>} */ byKey, /** @type {string[]} */ expectedKeys, /** @type {string} */ label) {
  if (byKey.size !== expectedKeys.length) fail(`${label} must contain exactly ${expectedKeys.length} frames, got ${byKey.size}`);
  for (const key of expectedKeys) {
    if (!byKey.has(key)) fail(`${label} missing frame ${key} (incomplete)`);
  }
}

function validateVisual(
  /** @type {any} */ visual, /** @type {any[]} */ summaryForms, /** @type {any[]} */ nativeForms) {
  if (!isRecord(visual)) fail('visual/visual.json must be a JSON object');
  if (visual.format !== 'rop5-remaining-visual-v1') fail('visual format must be "rop5-remaining-visual-v1"');
  if (typeof visual.ok !== 'boolean') fail('visual.ok must be a boolean');
  const generic = indexVisualFrames(visual.frames, 'visual.frames');
  const startup = indexVisualFrames(visual.startupFrames === undefined ? [] : visual.startupFrames, 'visual.startupFrames');
  assertFrameSet(
    generic,
    summaryForms.flatMap((form) => visualTicksFor(form.formId).map((tick) => frameKey(form.formId, tick))),
    'visual.frames');
  assertFrameSet(
    startup,
    summaryForms.filter((form) => form.driver !== null).flatMap((form) => visualTicksFor(form.formId).map((tick) => frameKey(form.formId, tick))),
    'visual.startupFrames');
  summaryForms.forEach((/** @type {any} */ entry, i) => {
    const nativeForm = nativeForms[i];
    visualTicksFor(entry.formId).forEach((tick) => {
      const key = frameKey(entry.formId, tick);
      if (generic.get(key).ops !== nativeForm.frames[tick].ops.length) fail(`visual frame ${key} ops ${generic.get(key).ops} != native ops ${nativeForm.frames[tick].ops.length}`);
      if (entry.driver !== null && startup.get(key).ops !== nativeForm.driver.frames[tick].ops.length) fail(`visual startup frame ${key} ops ${startup.get(key).ops} != native driver ops ${nativeForm.driver.frames[tick].ops.length}`);
    });
  });
  return { generic, startup };
}

/** Reads every required PNG (3 per generic frame, 3 per startup frame) and dedups by base64. */
function loadImages(/** @type {string} */ reviewDir, /** @type {any[]} */ summaryForms) {
  const images = [];
  const indexByBase64 = new Map();
  const byKey = new Map();
  /** @param {string} rel @returns {number} deduped image index */
  const readPng = (rel) => {
    const file = path.join(reviewDir, rel);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) fail(`missing required image ${rel} in review dir`);
    const buffer = fs.readFileSync(file);
    if (buffer.length < PNG_SIGNATURE.length || !buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) fail(`malformed PNG image ${rel}`);
    const base64 = buffer.toString('base64');
    let index = indexByBase64.get(base64);
    if (index === undefined) {
      index = images.length;
      images.push(base64);
      indexByBase64.set(base64, index);
    }
    return index;
  };
  summaryForms.forEach((/** @type {any} */ entry) => {
    for (const tick of visualTicksFor(entry.formId)) {
      const key = frameKey(entry.formId, tick);
      const base = `${entry.formId}-${tick}`;
      for (const kind of ['ref', 'web', 'diff']) byKey.set(`${key}:${kind}`, readPng(`visual/${kind}-${base}.png`));
      if (entry.driver !== null) {
        for (const [kind, file] of [['driverRef', 'driver'], ['startupWeb', 'startup'], ['startupDiff', 'startup-diff']]) {
          byKey.set(`${key}:${kind}`, readPng(`visual/${file}-${base}.png`));
        }
      }
    }
  });
  return { images, byKey };
}

/** True only for a lone full-viewport translucent black rect (source-over). */
function isDimOnlyFrame(/** @type {any} */ frame) {
  if (!isRecord(frame) || !Array.isArray(frame.ops) || frame.ops.length !== 1) return false;
  const op = frame.ops[0];
  if (!isRecord(op)) return false;
  const full = (/** @type {any} */ box) => Array.isArray(box) && box.length === 4 && box[0] === 0 && box[1] === 0 && box[2] === 960 && box[3] === 640;
  return op.kind === 'rect' && op.color === '#000000' && Number.isFinite(op.alpha) && op.alpha > 0 && op.alpha < 255 && full(op.box) && full(op.clip) && op.blend === 'source-over';
}

/** @param {any} entry @param {any} nativeForm @param {{ generic: Map<string, any>, startup: Map<string, any> }} frames
 * @param {{ images: string[], byKey: Map<string, number> }} imageData @returns {any} */
function buildFormModel(entry, nativeForm, frames, imageData) {
  const id = entry.formId;
  /** @param {Map<string, any>} entries @param {any[]} nativeFrames @param {string} ref @param {string} web @param {string} diff @returns {any[]} */
  const toFrames = (entries, nativeFrames, ref, web, diff) => visualTicksFor(id).map((tick) => {
    const key = frameKey(id, tick);
    const visualEntry = entries.get(key);
    return {
      tick: visualEntry.tick, ops: visualEntry.ops, dimOnly: isDimOnlyFrame(nativeFrames[tick]), ssim: visualEntry.ssim ?? null,
      mismatchPct: visualEntry.mismatchPct ?? null,
      maxChannelDelta: visualEntry.maxChannelDelta ?? null, diffBbox: visualEntry.diffBbox ?? null,
      ref: imageData.byKey.get(`${key}:${ref}`) ?? null, web: imageData.byKey.get(`${key}:${web}`) ?? null, diff: imageData.byKey.get(`${key}:${diff}`) ?? null,
    };
  });
  /** @type {Record<string, any> | null} */
  let startup = null;
  if (isRecord(entry.startup)) {
    startup = { ok: entry.startup.ok };
    for (const key of STARTUP_COUNT_KEYS) startup[key] = entry.startup[key];
  }
  return {
    id, base: entry.base, verdict: entry.verdict, driver: entry.driver,
    controls: entry.controls, registered: entry.registered, hitSamples: entry.hitSamples,
    layout: nativeForm.layout,
    startupLayout: entry.driver === null ? null : nativeForm.driver.inspection.layout,
    hits: nativeForm.hits,
    startupHits: nativeForm.driver?.inspection.hits ?? null,
    settled: nativeForm.settled,
    startupSettled: nativeForm.driver?.settled ?? null,
    genericFrames: toFrames(frames.generic, nativeForm.frames, 'ref', 'web', 'diff'),
    startupFrames: entry.driver === null ? [] : toFrames(frames.startup, nativeForm.driver.frames, 'driverRef', 'startupWeb', 'startupDiff'),
    startup,
  };
}

/** JSON safe to embed in a script tag: '<' becomes a literal \\u003c escape. @param {any} value @returns {string} */
export function serializeInlineJson(value) {
  const text = JSON.stringify(value);
  if (text === undefined) fail('value is not JSON-serializable');
  return text.replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function loadJsonFile(/** @type {string} */ file, /** @type {string} */ label) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return fail(`cannot read/parse ${label} '${path.basename(file)}': ${errMsg(error)}`);
  }
}

/** Validate the review dir and write report.html into it. @param {string} reviewDir */
export function generateReport(reviewDir) {
  const dir = path.resolve(reviewDir);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) fail(`review dir missing or not a directory: ${reviewDir}`);
  const outPath = path.join(dir, 'report.html');
  if (fs.existsSync(outPath)) fail(`stale report already exists, refusing to overwrite: ${outPath}`);
  const summary = loadJsonFile(path.join(dir, 'summary.json'), 'summary.json');
  const summaryForms = validateSummary(summary);
  const native = loadJsonFile(path.join(dir, 'native.json'), 'native.json');
  validateNativeCapture(native, summaryForms);
  const nativeForms = validateNativeForms(native, summaryForms);
  const visual = loadJsonFile(path.join(dir, 'visual', 'visual.json'), 'visual/visual.json');
  const frames = validateVisual(visual, summaryForms, nativeForms);
  const imageData = loadImages(dir, summaryForms);
  const model = {
    format: 'rop5-remaining-report-v1',
    summaryOk: summary.ok,
    visualOk: visual.ok,
    failures: [
      ...(Array.isArray(summary.failures) ? summary.failures.filter((/** @type {any} */ v) => typeof v === 'string') : []),
      ...(Array.isArray(visual.failures) ? visual.failures.filter((/** @type {any} */ v) => typeof v === 'string') : []),
    ],
    startupTotals: isRecord(summary.startupTotals) ? summary.startupTotals : null,
    forms: summaryForms.map((/** @type {any} */ entry, /** @type {number} */ i) => buildFormModel(entry, nativeForms[i], frames, imageData)),
    images: imageData.images,
  };
  let template = '';
  try {
    template = fs.readFileSync(path.join(HERE, 'rop5_remaining_report.html'), 'utf8');
  } catch (error) {
    fail(`cannot read report template rop5_remaining_report.html: ${errMsg(error)}`);
  }
  const parts = template.split(PLACEHOLDER);
  if (parts.length !== 2) fail(`report template must contain exactly one ${PLACEHOLDER} placeholder`);
  const html = parts[0] + serializeInlineJson(model) + parts[1];
  /** @type {any} */
  const writeOptions = { encoding: 'utf8', flag: 'wx' };
  try {
    fs.writeFileSync(outPath, html, writeOptions);
  } catch (error) {
    fail(`cannot write report.html: ${errMsg(error)}`);
  }
  return { outPath, forms: summaryForms.length, images: imageData.images.length, failures: model.failures.length };
}

/** @param {string[]} argv @returns {number} */
export function main(argv) {
  let reviewDir = '';
  let help = false;
  try {
    const { values } = parseArgs({
      args: argv,
      allowPositionals: false,
      strict: true,
      options: { 'review-dir': { type: 'string' }, help: { type: 'boolean', short: 'h', default: false } },
    });
    reviewDir = values['review-dir'] ?? '';
    help = Boolean(values.help);
    if (!help && !reviewDir) throw new Error('--review-dir is required (see --help)');
  } catch (error) {
    process.stderr.write(`${errMsg(error)}\n\n${HELP}\n`);
    return 2;
  }
  if (help) {
    process.stdout.write(`${HELP}\n`);
    return 0;
  }
  try {
    const result = generateReport(reviewDir);
    process.stdout.write(`rop5_remaining_report: wrote forms=${result.forms} images=${result.images} failures=${result.failures} -> ${result.outPath}\n`);
    return 0;
  } catch (error) {
    process.stderr.write(`rop5_remaining_report: ${errMsg(error)}\n`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
