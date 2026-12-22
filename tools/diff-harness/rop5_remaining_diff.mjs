// Strict comparison for previously unobserved RoP5 forms. Malformed input
// or identity/protocol violations throw Error (callers catch); genuine
// value differences return ok:false with failures/diagnostics. No I/O.
import { isDeepStrictEqual } from 'node:util';
import { OP_FIELDS, compareTraces } from './rop5_ui_diff.mjs';

/** Integer count fields of a compareRemainingForm result (summed into totals). */
export const COUNT_KEYS = Object.freeze([
  'controls', 'registered', 'hitSamples', 'controlHits', 'formFallbacks', 'frames',
  'drawOps', 'webOps', 'matchedOps', 'driverFrames', 'driverOps', 'driverChangedControls',
]);
/** Integer count fields of a tick-45 settled result (summed into settled totals). */
export const SETTLED_COUNT_KEYS = Object.freeze([
  'controls', 'hitSamples', 'controlHits', 'formFallbacks', 'changedControls',
]);
const SETTLED_TICK = 45;
const TRACE_TICKS = Object.freeze(Array.from({ length: 46 }, (_, i) => i));
const VISUAL_TICKS = Object.freeze([0, 1, 15, 45]);
/** Dense command/native trace ticks: 0..45, except form 30 which is [0].
 * @param {number} formId @returns {readonly number[]} */
export function traceTicksFor(formId) {
  if (!Number.isInteger(formId) || formId < 1 || formId > 76) fail(`traceTicksFor formId must be in 1..76, got ${fmt(formId)}`);
  return formId === 30 ? Object.freeze([0]) : TRACE_TICKS;
}
/** Sampled visual/PNG capture ticks: [0,1,15,45], except form 30 which is [0].
 * @param {number} formId @returns {readonly number[]} */
export function visualTicksFor(formId) {
  if (!Number.isInteger(formId) || formId < 1 || formId > 76) fail(`visualTicksFor formId must be in 1..76, got ${fmt(formId)}`);
  return formId === 30 ? Object.freeze([0]) : VISUAL_TICKS;
}
const CONTROL_FIELDS = ['offset', 'depth', 'kind', 'idWord', 'id16', 'flags8', 'x', 'y', 'w', 'h', 'regIndex', 'childCount'];
const LAYOUT_FIELDS = ['depth', 'kind', 'idWord', 'x', 'y', 'w', 'h', 'regIndex', 'childCount'];
const ALL_IDS = new Set(Array.from({ length: 76 }, (_, i) => i + 1));
function fail(message) {
  throw new Error(`rop5_remaining_diff: ${message}`);
}
const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyStr = (v) => typeof v === 'string' && v.length > 0;
const fmt = (v) => JSON.stringify(v) ?? String(v);
function fieldDiffs(left, right, leftName, rightName) {
  const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])].sort();
  return keys
    .filter((k) => !isDeepStrictEqual(left[k], right[k]))
    .map((k) => `${k} ${leftName}=${fmt(left[k])} ${rightName}=${fmt(right[k])}`);
}
function addFailure(state, category, message, details = {}) {
  state.failures.push(message);
  state.diagnostics.push({ category, message, ...details });
}
function validateRows(rows, fields, label) {
  if (!Array.isArray(rows)) fail(`${label} must be an array`);
  rows.forEach((row, i) => {
    if (!isRecord(row)) fail(`${label}[${i}] must be an object`);
    for (const field of fields) {
      const value = row[field];
      const ok = field === 'regIndex' ? value === null || Number.isInteger(value) : Number.isInteger(value);
      if (!ok) fail(`${label}[${i}].${field} must be ${field === 'regIndex' ? 'integer|null' : 'integer'}, got ${fmt(value)}`);
    }
  });
}
/** @param {any} op @param {number} formId @param {string} at @returns {void} */
function validateOp(op, formId, at) {
  if (!isRecord(op)) fail(`${at} must be an object`);
  if (!isNonEmptyStr(op.kind) || !Object.hasOwn(OP_FIELDS, op.kind)) fail(`${at}.kind must be a valid OP_FIELDS kind, got ${fmt(op.kind)}`);
  if (op.formId !== formId) fail(`${at}.formId must be ${formId}, got ${fmt(op.formId)}`);
  /** @param {string[]} fields @param {string[]} nonnegative @returns {void} */
  const ints = (fields, nonnegative) => {
    for (const field of fields) {
      if (!Number.isInteger(op[field])) fail(`${at}.${field} must be an integer for ${op.kind} ops, got ${fmt(op[field])}`);
      if (nonnegative.includes(field) && op[field] < 0) fail(`${at}.${field} must be >= 0 for ${op.kind} ops, got ${op[field]}`);
    }
  };
  if (op.kind === 'sprite') {
    ints(['setNo', 'dataIdx', 'cutIdx', 'imgNo', 'x', 'y', 'w', 'h'], ['setNo', 'dataIdx', 'cutIdx', 'imgNo', 'w', 'h']);
    if (!Array.isArray(op.srcRect) || op.srcRect.length !== 4 || !op.srcRect.every((v) => Number.isFinite(v)))
      fail(`${at}.srcRect must be [x,y,w,h] numbers for sprite ops, got ${fmt(op.srcRect)}`);
  }
  if (op.kind === 'image') ints(['setNo', 'imgNo', 'x', 'y', 'w', 'h'], ['setNo', 'imgNo', 'w', 'h']);
  if (op.kind === 'text' && typeof op.text !== 'string') fail(`${at}.text must be a string for text ops`);
  if (op.kind === 'text') {
    if (!Number.isFinite(op.lineHeight))
      fail(`${at}.lineHeight must be a finite number for text ops, got ${fmt(op.lineHeight)}`);
    if (!Number.isFinite(op.baselineOffset))
      fail(`${at}.baselineOffset must be a finite number for text ops, got ${fmt(op.baselineOffset)}`);
    if (!Array.isArray(op.wrappedLines) || !op.wrappedLines.every((v) => typeof v === 'string'))
      fail(`${at}.wrappedLines must be a string array for text ops, got ${fmt(op.wrappedLines)}`);
  }
  if (['text', 'rect', 'number'].includes(op.kind)
    && (!Array.isArray(op.box) || op.box.length !== 4 || !op.box.every((v) => Number.isFinite(v)))) {
    fail(`${at}.box must be [x,y,w,h] numbers for ${op.kind} ops, got ${fmt(op.box)}`);
  }
}
function validateFrames(frames, formId, label) {
  if (!Array.isArray(frames)) fail(`${label}.frames must be an array`);
  const expected = traceTicksFor(formId);
  const ticks = frames.map((f) => (isRecord(f) ? f.tick : undefined));
  if (ticks.length !== expected.length || ticks.some((t, i) => t !== expected[i]))
    fail(`${label} frame ticks must be [${expected}], got [${ticks}]`);
  frames.forEach((frame, fi) => {
    if (!isRecord(frame)) fail(`${label}.frames[${fi}] must be an object`);
    if (!Array.isArray(frame.ops)) fail(`${label}.frames[${fi}].ops must be an array`);
    frame.ops.forEach((op, oi) => validateOp(op, formId, `${label}.frames[${fi}].ops[${oi}]`));
  });
}
/** Exact normalized geometry for native text with numeric CFL align in this
 * narrow probe (top-aligned 1/9=left, 10=center; other numeric flags are
 * unsupported). Native box is [anchorX, top, width, lineHeight] and native
 * clip is the full sender box; web box must equal native clip and its anchor
 * (box.x plus half width when centered) must equal anchorX exactly, with no
 * tolerance. String/missing native align skips this helper entirely.
 * @param {any} nativeOp @param {any} webOp @returns {string[]} */
function strictTextGeometryProblems(nativeOp, webOp) {
  if (typeof nativeOp.align !== 'number') return [];
  if (nativeOp.align !== 1 && nativeOp.align !== 9 && nativeOp.align !== 10)
    return [`unsupported native align=${fmt(nativeOp.align)} (expected 1, 9 or 10)`];
  const expectedAlign = nativeOp.align === 10 ? 'center' : 'left';
  const problems = [];
  if (webOp.align !== expectedAlign)
    problems.push(`align native=${nativeOp.align} (${expectedAlign}) web=${fmt(webOp.align)}`);
  const [anchorX, top, width, lineHeight] = nativeOp.box;
  const [x, y, w] = webOp.box;
  const webAnchorX = x + (expectedAlign === 'center' ? w / 2 : 0);
  if (webOp.anchorX !== anchorX)
    problems.push(`anchorX webOp.anchorX=${fmt(webOp.anchorX)} expected=${anchorX}`);
  if (anchorX !== webAnchorX)
    problems.push(`anchorX native=${anchorX} web=${webAnchorX} (box.x=${x} box.w=${w})`);
  if (top !== y) problems.push(`box.y native=${top} web=${y}`);
  if (width !== w) problems.push(`box.w native=${width} web=${w}`);
  if (!isDeepStrictEqual(webOp.box, nativeOp.clip))
    problems.push(`web.box native.clip=${fmt(nativeOp.clip)} web=${fmt(webOp.box)}`);
  if (lineHeight !== webOp.lineHeight)
    problems.push(`box[3]/lineHeight native.box[3]=${lineHeight} web.lineHeight=${fmt(webOp.lineHeight)}`);
  if ((webOp.flip ?? false) !== false) problems.push(`flip web=${fmt(webOp.flip)} expected false`);
  return problems;
}
/** Strict remaining-only op fields the shared comparator omits or compares
 * only semantically: sprite imgNo/srcRect, text metrics and fontSlot/
 * fontSize, plus raw clip on sprite/rect/text. Pairwise by index on
 * equal-count frames with corresponding kinds only; one failure (and one
 * matchedOps decrement upstream) per mismatching op.
 * @param {any[]} nativeFrames @param {any[]} webFrames @param {any} state @returns {number} */
function compareStrictOpFields(nativeFrames, webFrames, state) {
  let mismatches = 0;
  nativeFrames.forEach((nativeFrame, fi) => {
    const webFrame = webFrames[fi];
    if (!webFrame || nativeFrame.ops.length !== webFrame.ops.length) return;
    nativeFrame.ops.forEach((nativeOp, oi) => {
      const webOp = webFrame.ops[oi];
      if (nativeOp.kind !== webOp.kind) return;
      const fields = nativeOp.kind === 'sprite' ? ['imgNo', 'srcRect', 'clip']
        : nativeOp.kind === 'text' ? ['lineHeight', 'baselineOffset', 'wrappedLines', 'fontSlot', 'fontSize', 'clip']
        : nativeOp.kind === 'rect' ? ['clip'] : null;
      if (!fields) return;
      const differing = fields.filter((f) => !isDeepStrictEqual(nativeOp[f], webOp[f]));
      const geometry = nativeOp.kind === 'text' ? strictTextGeometryProblems(nativeOp, webOp) : [];
      if (differing.length === 0 && geometry.length === 0) return;
      const subset = (/** @type {any} */ op) => Object.fromEntries(fields.map((f) => [f, op[f]]));
      const diffs = [...fieldDiffs(subset(nativeOp), subset(webOp), 'native', 'web'), ...geometry];
      const heading = differing.length > 0 ? differing.join('/')
        : geometry.some((p) => p.startsWith('unsupported')) ? 'align' : 'box';
      mismatches += 1;
      addFailure(state, 'field_mismatch',
        `tick ${nativeFrame.tick} ops[${oi}] ${nativeOp.kind} op ${heading} mismatch: ${diffs.join('; ')}`,
        { field: differing[0] ?? heading, path: differing[0] ?? heading, tick: nativeFrame.tick, opIndex: oi, kind: nativeOp.kind, diffs });
    });
  });
  return mismatches;
}
/** Strict tick/ops trace comparison shared by generic and startup layers.
 * @param {any} nativeFrames @param {any} webFrames @param {number} formId
 * @param {string} nativeLabel @param {string} webLabel @param {any} state @returns {any} */
function compareFrameTraces(nativeFrames, webFrames, formId, nativeLabel, webLabel, state) {
  validateFrames(nativeFrames, formId, nativeLabel);
  validateFrames(webFrames, formId, webLabel);
  const trace = compareTraces(
    { frames: nativeFrames.map((f) => ({ tick: f.tick, ops: f.ops })) },
    { frames: webFrames.map((f) => ({ tick: f.tick, ops: f.ops })) },
  );
  for (const d of trace.diagnostics) {
    state.diagnostics.push(d);
    state.failures.push(d.message);
  }
  if (!trace.ok && trace.diagnostics.length === 0)
    addFailure(state, 'trace_mismatch', 'compareTraces failed without diagnostics', { field: 'frames', path: 'frames' });
  if (trace.ok) {
    const mismatches = compareStrictOpFields(nativeFrames, webFrames, state);
    if (mismatches > 0) {
      trace.summary.matchedOps = Math.max(0, (trace.summary.matchedOps ?? 0) - mismatches);
      trace.ok = false;
    }
  }
  return trace;
}
function compareRowSets(label, leftName, rightName, leftRows, rightRows, state) {
  if (leftRows.length !== rightRows.length)
    addFailure(state, `${label}_length_mismatch`, `${label} length mismatch: ${leftName}=${leftRows.length} ${rightName}=${rightRows.length}`, { field: label, path: `${label}.length` });
  const paired = Math.min(leftRows.length, rightRows.length);
  for (let i = 0; i < paired; i += 1) {
    const diffs = fieldDiffs(leftRows[i], rightRows[i], leftName, rightName);
    if (diffs.length > 0)
      addFailure(state, `${label}_mismatch`, `${label}[${i}] mismatch: ${diffs.join('; ')}`, { field: label, path: `${label}[${i}]`, diffs });
  }
}
function validateHitSide(hits, label, layoutLength) {
  if (!Array.isArray(hits)) fail(`${label} hits must be an array`);
  if (hits.length === 0) fail(`${label} hits must be nonempty`);
  hits.forEach((hit, i) => {
    if (!isRecord(hit)) fail(`${label} hits[${i}] must be an object`);
    if (!Number.isInteger(hit.x) || !Number.isInteger(hit.y) || !Number.isInteger(hit.target))
      fail(`${label} hits[${i}] x/y/target must be integers`);
    if (hit.x < 0 || hit.x >= 960 || hit.y < 0 || hit.y >= 640)
      fail(`${label} hits[${i}] (${hit.x},${hit.y}) outside 960x640 viewport`);
    if (hit.target < -2 || (hit.target >= 0 && hit.target >= layoutLength))
      fail(`${label} hits[${i}] target ${hit.target} out of range`);
  });
}
function compareHits(nativeHits, webHits, nativeLength, webLength, state, nativeLabel = 'native', webLabel = 'web', hitLabel = 'hits') {
  validateHitSide(nativeHits, nativeLabel, nativeLength);
  validateHitSide(webHits, webLabel, webLength);
  const counts = { hitSamples: nativeHits.length, controlHits: 0, formFallbacks: 0 };
  if (nativeHits.length !== webHits.length)
    addFailure(state, 'hits_length_mismatch', `${hitLabel} length mismatch: native=${nativeHits.length} web=${webHits.length}`, { field: 'hits', path: 'hits.length' });
  const paired = Math.min(nativeHits.length, webHits.length);
  for (let i = 0; i < paired; i += 1) {
    const n = nativeHits[i];
    const w = webHits[i];
    const problems = [];
    if (n.x !== w.x || n.y !== w.y) problems.push(`coordinate native=(${n.x},${n.y}) web=(${w.x},${w.y})`);
    let kind = null;
    if (n.target >= 0 && w.target === n.target) kind = 'control';
    else if (n.target === -2 && w.target === -1) kind = 'fallback';
    else if (n.target === w.target) kind = 'exact';
    else problems.push(`target native=${n.target} web=${w.target}`);
    if (problems.length > 0)
      addFailure(state, 'hit_mismatch', `${hitLabel}[${i}] mismatch: ${problems.join('; ')}`, { field: 'hits', path: `hits[${i}]` });
    else if (kind === 'control') counts.controlHits += 1;
    else if (kind === 'fallback') counts.formFallbacks += 1;
  }
  return counts;
}
function countChangedControls(genericLayout, driverLayout) {
  let changed = 0;
  const paired = Math.max(genericLayout.length, driverLayout.length);
  for (let i = 0; i < paired; i += 1)
    if (i >= genericLayout.length || i >= driverLayout.length || !isDeepStrictEqual(genericLayout[i], driverLayout[i])) changed += 1;
  return changed;
}
/** Validate one settled snapshot: explicit {tick:45, layout, hits} shape and
 * layout length equal to that side's initial layout. Hits are validated by
 * compareHits (nonempty, integer coordinates/targets in settled range).
 * @param {any} settled @param {string} label @param {number} initialLength @returns {void} */
function validateSettledSide(settled, label, initialLength) {
  if (!isRecord(settled)) fail(`${label} settled must be an object {tick:${SETTLED_TICK}, layout, hits}, got ${fmt(settled)}`);
  if (settled.tick !== SETTLED_TICK) fail(`${label} settled.tick must be ${SETTLED_TICK}, got ${fmt(settled.tick)}`);
  validateRows(settled.layout, LAYOUT_FIELDS, `${label}.settled.layout`);
  if (settled.layout.length !== initialLength)
    fail(`${label} settled.layout length ${settled.layout.length} must equal initial layout length ${initialLength}`);
}
/**
 * Compare tick-45 settled layout/hits for one layer (generic or startup),
 * reusing the initial-phase row/hit helpers so idWord/target differences
 * land in state.failures. Form 30 (tick 0 only) requires null on both sides.
 * changedControls counts native rows differing between the initial snapshot
 * and the native settled snapshot (expected transitions, not parity diffs).
 * @param {any} nativeSettled @param {any} webSettled @param {any[]} nativeInitial @param {any[]} webInitial
 * @param {number} formId @param {any} state @param {string} nativeLabel @param {string} webLabel @returns {any}
 */
function compareSettled(nativeSettled, webSettled, nativeInitial, webInitial, formId, state, nativeLabel, webLabel) {
  if (formId === 30) {
    if (nativeSettled !== null || webSettled !== null)
      fail(`form 30 settled must be null on both sides, got native=${fmt(nativeSettled)} web=${fmt(webSettled)}`);
    return null;
  }
  if (nativeSettled === null || nativeSettled === undefined)
    fail(`${nativeLabel} settled must be explicit for form ${formId} (missing/null)`);
  if (webSettled === null || webSettled === undefined)
    fail(`${webLabel} settled must be explicit for form ${formId} (missing/null)`);
  validateSettledSide(nativeSettled, nativeLabel, nativeInitial.length);
  validateSettledSide(webSettled, webLabel, webInitial.length);
  compareRowSets('settled layout', nativeLabel, webLabel, nativeSettled.layout, webSettled.layout, state);
  const hits = compareHits(nativeSettled.hits, webSettled.hits,
    nativeSettled.layout.length, webSettled.layout.length, state,
    `${nativeLabel} settled`, `${webLabel} settled`, 'settled hits');
  return {
    tick: SETTLED_TICK,
    controls: nativeSettled.layout.length,
    hitSamples: hits.hitSamples,
    controlHits: hits.controlHits,
    formFallbacks: hits.formFallbacks,
    changedControls: countChangedControls(nativeInitial, nativeSettled.layout),
  };
}
function analyzeDriver(driver, entryDriver, formId, genericLayout) {
  if (driver === null || driver === undefined) {
    if (entryDriver !== null) fail(`missing driver capture for '${entryDriver}' (form ${formId})`);
    return { driverFrames: 0, driverOps: 0, driverChangedControls: 0 };
  }
  if (!isRecord(driver)) fail(`driver capture must be null or an object, got ${fmt(driver)}`);
  if (entryDriver === null) fail(`unexpected driver capture for form ${formId} (entry driver is null)`);
  if (driver.formId !== formId) fail(`driver.formId must be ${formId}, got ${fmt(driver.formId)}`);
  if (driver.driver !== entryDriver) fail(`driver.driver must be '${entryDriver}', got ${fmt(driver.driver)}`);
  validateFrames(driver.frames, formId, 'driver');
  if (!isRecord(driver.inspection) || !Array.isArray(driver.inspection.layout))
    fail('driver.inspection.layout must be an array');
  validateRows(driver.inspection.layout, LAYOUT_FIELDS, 'driver.inspection.layout');
  return {
    driverFrames: driver.frames.length,
    driverOps: driver.frames.reduce((sum, f) => sum + f.ops.length, 0),
    driverChangedControls: countChangedControls(genericLayout, driver.inspection.layout),
  };
}

function idSet(values, label) {
  if (!Array.isArray(values)) fail(`${label} must be an array`);
  const ids = new Set();
  values.forEach((value, i) => {
    if (!Number.isInteger(value) || value < 1 || value > 76) fail(`${label}[${i}] must be a form id in 1..76, got ${fmt(value)}`);
    if (ids.has(value)) fail(`${label} contains duplicate form id ${value}`);
    ids.add(value);
  });
  return ids;
}
function sameIds(actual, expected, label) {
  const missing = [...expected].filter((id) => !actual.has(id));
  const extra = [...actual].filter((id) => !expected.has(id));
  if (missing.length > 0 || extra.length > 0) fail(`${label} mismatch: missing [${missing}] extra [${extra}]`);
}
function rowId(row, label, seen) {
  if (!isRecord(row)) fail(`${label} row must be an object`);
  if (!Number.isInteger(row.formId) || row.formId < 1 || row.formId > 76) fail(`${label} row formId must be in 1..76, got ${fmt(row.formId)}`);
  if (seen.has(row.formId)) fail(`${label} contains duplicate formId ${row.formId}`);
  seen.add(row.formId);
  return row.formId;
}
function indexFormMap(formMap) {
  if (!Array.isArray(formMap)) fail('formMap must be the ROP5_FORM_MAP array');
  const byId = new Map();
  const seen = new Set();
  formMap.forEach((entry) => {
    const id = rowId(entry, 'formMap', seen);
    if (!isNonEmptyStr(entry.base) || !isNonEmptyStr(entry.verdict)) fail(`formMap form ${id} base/verdict must be nonempty strings`);
    if (entry.driver !== undefined && entry.driver !== null && !isNonEmptyStr(entry.driver)) fail(`formMap form ${id} driver must be a nonempty string or null`);
    byId.set(id, entry);
  });
  sameIds(seen, ALL_IDS, 'formMap');
  return byId;
}
function coverageById(summary, mapById) {
  const coverage = summary.formCoverage;
  if (!isRecord(coverage)) fail('previous summary formCoverage must be an object');
  if (!Array.isArray(coverage.forms)) fail('formCoverage.forms must be an array');
  const byId = new Map();
  const seen = new Set();
  coverage.forms.forEach((row) => {
    const id = rowId(row, 'formCoverage.forms', seen);
    if (!isNonEmptyStr(row.base) || !isNonEmptyStr(row.verdict)) fail(`formCoverage form ${id} base/verdict must be nonempty strings`);
    if (!Array.isArray(row.groups) || !row.groups.every(isNonEmptyStr)) fail(`formCoverage form ${id} groups must be an array of strings`);
    if ('probe' in row && row.probe !== row.groups.some((g) => !g.startsWith('playthrough-')))
      fail(`formCoverage form ${id} probe inconsistent with groups`);
    if ('playthrough' in row && row.playthrough !== row.groups.some((g) => g.startsWith('playthrough-')))
      fail(`formCoverage form ${id} playthrough inconsistent with groups`);
    const entry = mapById.get(id);
    if (row.base !== entry.base || row.verdict !== entry.verdict)
      fail(`formCoverage form ${id} classification mismatch: summary ${row.base}/${row.verdict} != formMap ${entry.base}/${entry.verdict}`);
    byId.set(id, row);
  });
  sameIds(seen, ALL_IDS, 'formCoverage.forms');
  return byId;
}

/**
 * Select form-map entries unobserved by a successful previous review.
 * @param {any} summary previous rop5-review-v1 summary
 * @param {any} formMap the actual ROP5_FORM_MAP array
 * @returns {any[]} unobserved entries in formId order
 */
export function selectRemainingForms(summary, formMap) {
  if (!isRecord(summary)) fail('previous summary must be an object');
  if (summary.format !== 'rop5-review-v1') fail(`previous summary format must be 'rop5-review-v1', got ${fmt(summary.format)}`);
  if (summary.ok !== true) fail('previous summary must have ok=true');
  if (summary.playthrough !== true) fail('previous summary must have playthrough=true');
  if (!Array.isArray(summary.failures) || summary.failures.length > 0) fail('previous summary failures must be []');
  const mapById = indexFormMap(formMap);
  const rowsById = coverageById(summary, mapById);
  const seen = idSet(summary.formCoverage.seen, 'formCoverage.seen');
  const unobserved = idSet(summary.formCoverage.unobserved, 'formCoverage.unobserved');
  const overlap = [...seen].filter((id) => unobserved.has(id));
  if (overlap.length > 0) fail(`formCoverage seen/unobserved overlap: [${overlap}]`);
  const expectedSeen = new Set([...rowsById].filter(([, row]) => row.groups.length > 0).map(([id]) => id));
  sameIds(seen, expectedSeen, 'formCoverage.seen');
  sameIds(unobserved, new Set([...ALL_IDS].filter((id) => !expectedSeen.has(id))), 'formCoverage.unobserved');
  const ids = [...unobserved].sort((a, b) => a - b);
  for (const id of ids) {
    const entry = mapById.get(id);
    const exact24 = id === 24 && entry.verdict === 'game-state' && entry.base === 'cBaseFormSpriteTest';
    if (!exact24 && !['data-only', 'dead', 'server-fed'].includes(entry.verdict))
      fail(`unobserved form ${id} verdict '${entry.verdict}' is not allowed`);
  }
  return ids.map((id) => mapById.get(id));
}

function validateIdentity(entry, sourceForm, nativeForm, webForm) {
  const inputs = [['entry', entry], ['sourceForm', sourceForm], ['nativeForm', nativeForm], ['webForm', webForm]];
  for (const [name, value] of inputs)
    if (!isRecord(value)) fail(`compareRemainingForm: ${name} must be an object`);
  const formId = entry.formId;
  if (!Number.isInteger(formId) || formId < 1 || formId > 76) fail(`entry.formId must be in 1..76, got ${fmt(formId)}`);
  if (!isNonEmptyStr(entry.base) || !isNonEmptyStr(entry.verdict)) fail(`entry form ${formId} base/verdict must be nonempty strings`);
  if (entry.driver !== undefined && entry.driver !== null && !isNonEmptyStr(entry.driver)) fail(`entry form ${formId} driver must be a nonempty string or null`);
  for (const [name, form] of inputs.slice(1))
    if (form.formId !== formId) fail(`${name}.formId must be ${formId}, got ${fmt(form.formId)}`);
  return { formId, entryDriver: isNonEmptyStr(entry.driver) ? entry.driver : null };
}

/**
 * Compare one remaining form (source/native/web). Malformed or identity-
 * invalid input throws Error; genuine differences return ok:false.
 * @param {any} entry form map entry {formId, base, verdict, driver}
 * @param {any} sourceForm {formId, header, controls, bytes}
 * @param {any} nativeForm {formId, layout, hits, frames, driver, settled}
 * @param {any} webForm {formId, header, controls, layout, hits, frames, settled}
 * @returns {any} result with COUNT_KEYS integer counts plus settled counts (or null for form 30), ok/failures/diagnostics/limits
 */
export function compareRemainingForm(entry, sourceForm, nativeForm, webForm) {
  const { formId, entryDriver } = validateIdentity(entry, sourceForm, nativeForm, webForm);
  if (!isRecord(sourceForm.header) || !isRecord(webForm.header)) fail('source and web header must be objects');
  validateRows(sourceForm.controls, CONTROL_FIELDS, 'source.controls');
  validateRows(webForm.controls, CONTROL_FIELDS, 'web.controls');
  validateRows(nativeForm.layout, LAYOUT_FIELDS, 'native.layout');
  validateRows(webForm.layout, LAYOUT_FIELDS, 'web.layout');
  if (nativeForm.layout.length !== sourceForm.controls.length)
    fail(`native.layout length ${nativeForm.layout.length} != source.controls length ${sourceForm.controls.length} (form ${formId})`);
  const state = { failures: [], diagnostics: [] };
  const headerDiffs = fieldDiffs(sourceForm.header, webForm.header, 'source', 'web');
  if (headerDiffs.length > 0)
    addFailure(state, 'header_mismatch', `header mismatch: ${headerDiffs.join('; ')}`, { field: 'header', path: 'header', diffs: headerDiffs });
  compareRowSets('controls', 'source', 'web', sourceForm.controls, webForm.controls, state);
  compareRowSets('layout', 'native', 'web', nativeForm.layout, webForm.layout, state);
  const hits = compareHits(nativeForm.hits, webForm.hits, nativeForm.layout.length, webForm.layout.length, state);
  const settled = compareSettled(nativeForm.settled, webForm.settled,
    nativeForm.layout, webForm.layout, formId, state, 'native', 'web');
  const trace = compareFrameTraces(nativeForm.frames, webForm.frames, formId, 'native', 'web', state);
  const driver = analyzeDriver(nativeForm.driver, entryDriver, formId, nativeForm.layout);
  const limits = [];
  if (formId === 30) limits.push('form 30: tick 0 only (NextCut)');
  if (nativeForm.driver === null || nativeForm.driver === undefined) limits.push('no driver capture: isolated offline generic probe only, no network data');
  if (entry.verdict === 'server-fed') limits.push('no online data (server-fed): isolated offline comparison, no network data');
  if (trace.summary.opsNative === 0 && trace.summary.opsWeb === 0) limits.push('no ops in generic frames');
  return {
    formId, base: entry.base, verdict: entry.verdict, driver: entryDriver,
    ok: state.failures.length === 0, failures: state.failures,
    controls: sourceForm.controls.length,
    registered: sourceForm.controls.filter((r) => r.regIndex !== null).length,
    hitSamples: hits.hitSamples, controlHits: hits.controlHits, formFallbacks: hits.formFallbacks,
    frames: nativeForm.frames.length, drawOps: trace.summary.opsNative,
    webOps: trace.summary.opsWeb, matchedOps: trace.summary.matchedOps,
    driverFrames: driver.driverFrames, driverOps: driver.driverOps,
    driverChangedControls: driver.driverChangedControls,
    settled,
    diagnostics: state.diagnostics, limits,
  };
}

/**
 * Compare one isolated offline ShowForm startup: genuine native driver
 * inspection layout/hits/frames against the fresh web startup probe.
 * Malformed input or driver-identity/tick/protocol violations throw Error;
 * genuine value differences return ok:false. Startup input is never used
 * as generic or source data.
 * @param {any} nativeDriver {formId, driver, inspection:{layout,hits}, frames, settled}
 * @param {any} webStartup {formId, layout, hits, frames, settled}
 * @returns {any} {ok, frames, drawOps, matchedOps, hitSamples, controlHits,
 *   formFallbacks, controls, settled (or null for form 30), failures, diagnostics}
 */
export function compareStartup(nativeDriver, webStartup) {
  if (!isRecord(nativeDriver)) fail('compareStartup: nativeDriver must be an object');
  if (!isRecord(webStartup)) fail('compareStartup: webStartup must be an object');
  const formId = nativeDriver.formId;
  if (!Number.isInteger(formId) || formId < 1 || formId > 76) fail(`nativeDriver.formId must be in 1..76, got ${fmt(formId)}`);
  if (!isNonEmptyStr(nativeDriver.driver)) fail(`nativeDriver.driver must be a nonempty string for form ${formId}, got ${fmt(nativeDriver.driver)}`);
  if (webStartup.formId !== formId) fail(`webStartup.formId must be ${formId}, got ${fmt(webStartup.formId)}`);
  if (!isRecord(nativeDriver.inspection)) fail(`driver inspection must be an object for form ${formId}`);
  validateRows(nativeDriver.inspection.layout, LAYOUT_FIELDS, 'driver.inspection.layout');
  validateRows(webStartup.layout, LAYOUT_FIELDS, 'startup.layout');
  const state = { failures: [], diagnostics: [] };
  compareRowSets('inspection layout', 'driver inspection', 'startup', nativeDriver.inspection.layout, webStartup.layout, state);
  const hits = compareHits(nativeDriver.inspection.hits, webStartup.hits,
    nativeDriver.inspection.layout.length, webStartup.layout.length, state, 'driver inspection', 'startup');
  const settled = compareSettled(nativeDriver.settled, webStartup.settled,
    nativeDriver.inspection.layout, webStartup.layout, formId, state, 'driver inspection', 'startup');
  const trace = compareFrameTraces(nativeDriver.frames, webStartup.frames, formId, 'driver', 'startup', state);
  return {
    ok: state.failures.length === 0,
    frames: nativeDriver.frames.length,
    drawOps: trace.summary.opsNative,
    matchedOps: trace.summary.matchedOps,
    hitSamples: hits.hitSamples, controlHits: hits.controlHits, formFallbacks: hits.formFallbacks,
    controls: nativeDriver.inspection.layout.length,
    settled,
    failures: state.failures, diagnostics: state.diagnostics,
  };
}
