/** Pack 5 remaining-forms review: synthetic rows plus real local web boots; no browser/native capture. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROP5_FORM_MAP } from '../../../src/packs/rop5/ui/form-map.js';
import { compareRemainingForm, selectRemainingForms, traceTicksFor, visualTicksFor } from '../../../tools/diff-harness/rop5_remaining_diff.mjs';
import { parseRemainingReviewArgs, prepareOutDir, selectLayoutTargets, validateNativeCapture } from '../../../tools/diff-harness/rop5_remaining_review.mjs';
import { describeRoP5Layout, probeRoP5Layout } from '../../../tools/diff-harness/rop5_layout_probe.mjs';
const TICKS = Array.from({ length: 46 }, (_, i) => i);
const ENTRY = ROP5_FORM_MAP.find((row) => row.formId === 5);
/** @param {any} value @returns {any} */
const clone = (value) => JSON.parse(JSON.stringify(value));
/** @param {number[]} unobserved @returns {any} exact-76 previous-review summary */
function previousSummary(unobserved) {
  const hidden = new Set(unobserved);
  const forms = ROP5_FORM_MAP.map((e) => ({ formId: e.formId, base: e.base, verdict: e.verdict,
    groups: hidden.has(e.formId) ? [] : ['probe-a'] }));
  const seen = ROP5_FORM_MAP.filter((e) => !hidden.has(e.formId)).map((e) => e.formId);
  return { format: 'rop5-review-v1', ok: true, playthrough: true, failures: [],
    formCoverage: { forms, seen, unobserved: [...hidden].sort((a, b) => a - b) } };
}
/** @param {Record<string, any>} [patch] @returns {any} */
function spriteOp(patch = {}) {
  return { kind: 'sprite', formId: ENTRY.formId, setNo: 7, dataIdx: 11, cutIdx: 3,
    imgNo: 2, srcRect: [0, 0, 80, 40], x: 110, y: 120, w: 80, h: 40,
    alpha: 255, blend: 'source-over', flip: false, clip: [0, 0, 960, 640],
    tint: null, rotation: 0, ...patch };
}
/** @param {Record<string, any>} [patch] @returns {any} */
function textOp(patch = {}) {
  return { kind: 'text', formId: ENTRY.formId, text: '20,1', box: [110, 120, 80, 40],
    color: '#ff0000', outlineColor: '#000000', fontSlot: 0, fontSize: 38,
    lineHeight: 50, baselineOffset: 40, wrappedLines: ['20,1'],
    alpha: 255, blend: 'source-over', align: 'left', clip: [0, 0, 960, 640], ...patch };
}
// Local parsed rect (10,20) vs runtime absolute layout rect (110,120).
/** @returns {any[]} */ const controlRows = () => [{ offset: 0, depth: 0, kind: 3, idWord: 12345, id16: 7, flags8: 1, x: 10, y: 20, w: 80, h: 40, regIndex: 0, childCount: 0 }];
/** @returns {any[]} */ const layoutRows = () => [{ depth: 0, kind: 3, idWord: 12345, x: 110, y: 120, w: 80, h: 40, regIndex: 0, childCount: 0 }];
/** @returns {any[]} */ const nativeHits = () => [{ x: 115, y: 125, target: 0 }, { x: 5, y: 5, target: -2 }];
/** @returns {any[]} */ const webHits = () => [{ x: 115, y: 125, target: 0 }, { x: 5, y: 5, target: -1 }];
/** @returns {any[]} settled layout rows with the hidden flag transitioned on */
function settledLayoutRows() {
  const row = layoutRows()[0];
  row.idWord ^= 0x80000;
  return [row];
}
/** @param {any[]} hits @returns {any} fresh tick-45 settled snapshot */
function settledSnapshot(hits) {
  return { tick: 45, layout: settledLayoutRows(), hits };
}
/** @returns {any} fresh synthetic triple for a driverless real map entry */
function validParts() {
  const frames = () => TICKS.map((tick) => ({ tick, ops: [spriteOp()] }));
  const header = { width: 960, height: 640 };
  return { entry: ENTRY, source: { formId: ENTRY.formId, header, controls: controlRows(), bytes: [] },
    native: { formId: ENTRY.formId, layout: layoutRows(), frames: frames(), driver: null, hits: nativeHits(), settled: settledSnapshot(nativeHits()) },
    web: { formId: ENTRY.formId, header: { ...header }, controls: controlRows(), layout: layoutRows(), frames: frames(), hits: webHits(), settled: settledSnapshot(webHits()) } };
}
/** @param {(parts: any) => void} [mutate] @returns {any} */
function mutatedCompare(mutate) {
  const parts = validParts();
  if (mutate) mutate(parts);
  return compareRemainingForm(parts.entry, parts.source, parts.native, parts.web);
}
/** @param {any} entry @param {Record<string, any>} [patch] @returns {any} */
function driverCapture(entry, patch = {}) {
  return { formId: entry.formId, driver: entry.driver, inspection: { layout: layoutRows() },
    settled: settledSnapshot(nativeHits()),
    frames: TICKS.map((tick) => ({ tick, ops: [] })), ...patch };
}
/** @param {any[]} entries @returns {any} */
function nativeDocument(entries) {
  return { format: 'rop5-remaining-native-v1',
    source: { format: 'rop5-form-source-v1', forms: ROP5_FORM_MAP.map((e) => ({ formId: e.formId })) },
    forms: entries.map((e) => ({ formId: e.formId, layout: [], hits: [], frames: [] })) };
}
test('selectRemainingForms selects exact scope incl. the form 24 debug exception', () => {
  assert.deepEqual(selectRemainingForms(previousSummary([24]), ROP5_FORM_MAP).map((r) => r.formId), [24]);
  const selected = selectRemainingForms(previousSummary([10, 24]), ROP5_FORM_MAP);
  assert.deepEqual(selected.map((r) => r.formId), [10, 24]);
  assert.equal(selected[1], ROP5_FORM_MAP[23]);
  assert.equal(selected[1].base, 'cBaseFormSpriteTest');
  assert.equal(selected[1].verdict, 'game-state');
});

test('selectRemainingForms rejects duplicate, gap, failed, and reclassified summaries', () => {
  const cases = [
    (s) => { s.formCoverage.forms.push({ ...s.formCoverage.forms[0] }); },
    (s) => { s.formCoverage.seen.push(s.formCoverage.seen[0]); },
    (s) => { s.formCoverage.forms.pop(); },
    (s) => { s.formCoverage.seen.splice(0, 1); },
    (s) => { s.ok = false; }, (s) => { s.failures = ['failed']; }, (s) => { s.playthrough = false; },
    (s) => { s.formCoverage.forms[0].verdict = 'dead'; }, (s) => { s.formCoverage.forms[0].base = 'cWrong'; },
  ];
  for (const mutate of cases) {
    const summary = previousSummary([24]); mutate(summary);
    assert.throws(() => selectRemainingForms(summary, ROP5_FORM_MAP));
  }
  assert.throws(() => selectRemainingForms(previousSummary([1]), ROP5_FORM_MAP));
});

test('traceTicksFor is dense 0..45 except form 30, while visual ticks stay sampled', () => {
  assert.deepEqual(traceTicksFor(5), TICKS);
  assert.deepEqual(traceTicksFor(30), [0]);
  assert.deepEqual(visualTicksFor(5), [0, 1, 15, 45]);
  assert.deepEqual(visualTicksFor(30), [0]);
  assert.equal(Object.isFrozen(traceTicksFor(5)), true);
  assert.equal(Object.isFrozen(visualTicksFor(5)), true);
});

test('compareRemainingForm accepts a registered control, absolute rect, and mapped hits', () => {
  const r = mutatedCompare();
  assert.equal(r.ok, true, r.failures.join('; '));
  assert.deepEqual({ controls: r.controls, registered: r.registered, hitSamples: r.hitSamples, controlHits: r.controlHits,
    formFallbacks: r.formFallbacks, frames: r.frames, drawOps: r.drawOps, webOps: r.webOps, matchedOps: r.matchedOps,
    driverFrames: r.driverFrames, driverOps: r.driverOps, driverChangedControls: r.driverChangedControls },
  { controls: 1, registered: 1, hitSamples: 2, controlHits: 1, formFallbacks: 1, frames: 46, drawOps: 46, webOps: 46,
    matchedOps: 46, driverFrames: 0, driverOps: 0, driverChangedControls: 0 });
  assert.deepEqual(r.settled, { tick: 45, controls: 1, hitSamples: 2, controlHits: 1, formFallbacks: 1, changedControls: 1 });
});

test('compareRemainingForm accepts an explicit empty layout with only the form fallback hit', () => {
  const r = mutatedCompare((p) => {
    p.source.controls = []; p.web.controls = []; p.native.layout = []; p.web.layout = [];
    p.native.hits = [{ x: 1, y: 1, target: -2 }]; p.web.hits = [{ x: 1, y: 1, target: -1 }];
    p.native.settled = { tick: 45, layout: [], hits: [{ x: 1, y: 1, target: -2 }] };
    p.web.settled = { tick: 45, layout: [], hits: [{ x: 1, y: 1, target: -1 }] };
    p.native.frames = p.native.frames.map((f) => ({ ...f, ops: [] }));
    p.web.frames = p.web.frames.map((f) => ({ ...f, ops: [] }));
  });
  assert.equal(r.ok, true, r.failures.join('; '));
  assert.deepEqual({ controls: r.controls, registered: r.registered, hitSamples: r.hitSamples, controlHits: r.controlHits,
    formFallbacks: r.formFallbacks, drawOps: r.drawOps, webOps: r.webOps, matchedOps: r.matchedOps },
  { controls: 0, registered: 0, hitSamples: 1, controlHits: 0, formFallbacks: 1, drawOps: 0, webOps: 0, matchedOps: 0 });
  assert.deepEqual(r.settled, { tick: 45, controls: 0, hitSamples: 1, controlHits: 0, formFallbacks: 1, changedControls: 0 });
});

test('compareRemainingForm reports real value mismatches without throwing', () => {
  const cases = [
    ['layout x', (p) => { p.web.layout[0].x += 1; }], ['layout kind', (p) => { p.web.layout[0].kind += 1; }],
    ['layout regIndex', (p) => { p.web.layout[0].regIndex = null; }],
    ['control x', (p) => { p.web.controls[0].x += 1; }],
    ['control target', (p) => { p.web.hits[0].target = -1; }],
    ['hit coordinate', (p) => { p.web.hits[0].x += 1; }], ['op x', (p) => { p.web.frames[0].ops[0].x += 1; }],
  ];
  for (const [name, mutate] of cases) {
    const r = mutatedCompare(mutate);
    assert.equal(r.ok, false, name); assert.ok(r.failures.length > 0, name);
  }
});

test('compareRemainingForm rejects a sprite part outside the smaller web clip', () => {
  const r = mutatedCompare((p) => {
    p.web.frames = TICKS.map((tick) => ({ tick, ops: [spriteOp({ clip: [100, 110, 50, 80] })] }));
  });
  assert.equal(r.ok, false); assert.equal(r.matchedOps, 0);
  assert.ok(r.diagnostics.some((d) => d.field === 'clip'));
});

test('compareRemainingForm catches a single bad op at off-sample tick 37', () => {
  const r = mutatedCompare((p) => { p.web.frames[37].ops[0].x += 1; });
  assert.equal(r.ok, false);
  assert.equal(r.frames, 46);
  assert.equal(r.matchedOps, 45);
});

test('compareRemainingForm strict sprite fields catch imgNo and srcRect drift at tick 37', () => {
  const imgNo = mutatedCompare((p) => { p.web.frames[37].ops[0].imgNo = 3; });
  assert.equal(imgNo.ok, false);
  assert.equal(imgNo.matchedOps, 45);
  assert.ok(imgNo.diagnostics.length > 0);
  const srcRect = mutatedCompare((p) => { p.web.frames[37].ops[0].srcRect = [1, 0, 80, 40]; });
  assert.equal(srcRect.ok, false);
  assert.equal(srcRect.matchedOps, 45);
  assert.ok(srcRect.diagnostics.length > 0);
  assert.throws(() => mutatedCompare((p) => { delete p.web.frames[37].ops[0].imgNo; }));
  assert.throws(() => mutatedCompare((p) => { delete p.web.frames[37].ops[0].srcRect; }));
});

test('compareRemainingForm strict text baseline drift fails at tick 37', () => {
  const r = mutatedCompare((p) => {
    p.native.frames = TICKS.map((tick) => ({ tick, ops: [textOp()] }));
    p.web.frames = TICKS.map((tick) => ({ tick, ops: [textOp()] }));
    p.web.frames[37].ops[0].baselineOffset = 39;
  });
  assert.equal(r.ok, false);
  assert.equal(r.frames, 46);
  assert.equal(r.matchedOps, 45);
});

test('compareRemainingForm strict anchored text matches center and left forms, catches tick-37 drift', () => {
  /** @param {() => any} nativeOp @param {() => any} webOp @param {(parts: any) => void} [mutate] @returns {any} */
  const compareAnchored = (nativeOp, webOp, mutate) => mutatedCompare((p) => {
    p.native.frames = TICKS.map((tick) => ({ tick, ops: [nativeOp()] }));
    p.web.frames = TICKS.map((tick) => ({ tick, ops: [webOp()] }));
    if (mutate) mutate(p);
  });
  const nativeCenterOp = () => textOp({ align: 10, box: [834, 566, 112, 50], clip: [778, 566, 112, 64] });
  const webCenterOp = () => textOp({ align: 'center', anchorX: 834, box: [778, 566, 112, 64], clip: [778, 566, 112, 64], flip: false });
  const centered = compareAnchored(nativeCenterOp, webCenterOp);
  assert.equal(centered.ok, true, centered.failures.join('; '));
  assert.equal(centered.matchedOps, 46);
  const nativeLeftOp = () => textOp({ align: 9, box: [778, 566, 112, 50], clip: [778, 566, 112, 64] });
  const webLeftOp = () => textOp({ align: 'left', anchorX: 778, box: [778, 566, 112, 64], clip: [778, 566, 112, 64], flip: false });
  const left = compareAnchored(nativeLeftOp, webLeftOp);
  assert.equal(left.ok, true, left.failures.join('; '));
  assert.equal(left.matchedOps, 46);
  const variants = [
    ['align', (/** @type {any} */ p) => { p.web.frames[37].ops[0].align = 'left'; }],
    ['anchorX', (/** @type {any} */ p) => { p.web.frames[37].ops[0].anchorX += 1; }],
    ['box width', (/** @type {any} */ p) => { p.web.frames[37].ops[0].box[2] += 2; }],
    ['box height', (/** @type {any} */ p) => { p.web.frames[37].ops[0].box[3] += 1; }],
    ['clip height', (/** @type {any} */ p) => { p.web.frames[37].ops[0].clip[3] += 1; }],
    ['flip', (/** @type {any} */ p) => { p.web.frames[37].ops[0].flip = true; }],
  ];
  for (const [name, mutate] of variants) {
    const result = compareAnchored(nativeCenterOp, webCenterOp, mutate);
    assert.equal(result.ok, false, name);
    assert.equal(result.matchedOps, 45, name);
  }
});

test('compareRemainingForm settled comparison catches tick-45-only drift and rejects stale or missing settled', () => {
  const drift = mutatedCompare((p) => { p.web.settled.layout[0].idWord ^= 0x80000; });
  assert.equal(drift.ok, false);
  assert.ok(drift.failures.length > 0);
  const hit = mutatedCompare((p) => { p.web.settled.hits[0].target = -1; });
  assert.equal(hit.ok, false);
  assert.ok(hit.failures.length > 0);
  assert.throws(() => mutatedCompare((p) => { p.web.settled.tick = 44; }));
  assert.throws(() => mutatedCompare((p) => { delete p.native.settled; }));
  assert.throws(() => mutatedCompare((p) => { delete p.web.settled; }));
  assert.throws(() => mutatedCompare((p) => { p.web.settled.hits = []; }));
});

test('compareRemainingForm throws on bad ticks and driver identity problems', () => {
  assert.throws(() => mutatedCompare((p) => { p.native.frames[3].tick = 46; }));
  assert.throws(() => mutatedCompare((p) => { p.web.frames[0].tick = 2; }));
  const withDriver = (p) => { p.entry = { ...p.entry, driver: 'SyntheticDriver' }; };
  const driverCases = [
    (p) => { withDriver(p); p.native.driver = null; },
    (p) => { withDriver(p); p.native.driver = driverCapture(p.entry, { formId: p.entry.formId + 1 }); },
    (p) => { withDriver(p); p.native.driver = driverCapture(p.entry, { driver: 'OtherDriver' }); },
  ];
  for (const mutate of driverCases) assert.throws(() => mutatedCompare(mutate));
  const ok = mutatedCompare((p) => { withDriver(p); p.native.driver = driverCapture(p.entry); });
  assert.equal(ok.ok, true, ok.failures.join('; '));
  assert.deepEqual({ driverFrames: ok.driverFrames, driverChangedControls: ok.driverChangedControls },
    { driverFrames: 46, driverChangedControls: 0 });
});

test('validateNativeCapture accepts exact 76 source ids and selected scope, rejects shape breaks', () => {
  const entries = [ROP5_FORM_MAP[9], ROP5_FORM_MAP[23]];
  const doc = nativeDocument(entries);
  assert.equal(validateNativeCapture(doc, entries), doc);
  assert.equal(doc.source.forms.length, 76);
  const cases = [
    (d) => { d.source.forms.pop(); }, (d) => { [d.source.forms[0], d.source.forms[1]] = [d.source.forms[1], d.source.forms[0]]; },
    (d) => { d.source.forms[1].formId = 1; }, (d) => { d.forms.reverse(); }, (d) => { delete d.forms[0].hits; },
  ];
  for (const mutate of cases) {
    const broken = clone(doc); mutate(broken);
    assert.throws(() => validateNativeCapture(broken, entries));
  }
});

test('prepareOutDir creates a fresh dir and rejects a stale dir without touching it', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rop5-remaining-review-'));
  try {
    const fresh = path.join(dir, 'fresh'); prepareOutDir(fresh);
    assert.deepEqual(fs.readdirSync(fresh), []);
    const stale = path.join(dir, 'stale'); fs.mkdirSync(stale);
    fs.writeFileSync(path.join(stale, 'sentinel.txt'), 'keep\n', 'utf8');
    assert.throws(() => prepareOutDir(stale));
    assert.equal(fs.readFileSync(path.join(stale, 'sentinel.txt'), 'utf8'), 'keep\n');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('describeRoP5Layout describes web runtime preorder with an unregistered child', () => {
  const pc = (patch = {}) => ({ offset: 0, kind: 3, idWord: 111, id16: 7, flags8: 1, x: 10, y: 20, w: 80, h: 40, children: [], ...patch });
  const rc = (patch = {}) => ({ kind: 3, idWord: 111, rect: { x: 110, y: 120, w: 80, h: 40 }, children: [], ...patch });
  const parsedChild = pc({ offset: 12, kind: 9, idWord: 333, id16: 9, flags8: 2, x: 8, y: 8, w: 20, h: 10 });
  const rootControl = pc({ children: [parsedChild] });
  const secondControl = pc({ offset: 40, kind: 4, idWord: 222, id16: 8, flags8: 0, x: 5, y: 6, w: 10, h: 11 });
  const parsed = { formId: ENTRY.formId, header: { width: 960, height: 640 }, children: [rootControl, secondControl], regOrder: [rootControl] };
  const runtimeChild = rc({ kind: 9, idWord: 333, rect: { x: 118, y: 128, w: 20, h: 10 } });
  const rootRuntime = rc({ children: [runtimeChild] });
  const secondRuntime = rc({ kind: 4, idWord: 222, rect: { x: 15, y: 26, w: 10, h: 11 } });
  const form = { formId: ENTRY.formId, roots: [rootRuntime, secondRuntime], regOrder: [rootRuntime] };
  const described = describeRoP5Layout(parsed, form);
  assert.equal(described.formId, ENTRY.formId);
  assert.deepEqual(described.header, { width: 960, height: 640 });
  assert.deepEqual(described.controls.map((c) => [c.offset, c.depth, c.regIndex, c.childCount]), [[0, 0, 0, 1], [12, 1, null, 0], [40, 0, null, 0]]);
  assert.deepEqual(described.layout.map((r) => [r.depth, r.kind, r.x, r.y, r.regIndex, r.childCount]),
    [[0, 3, 110, 120, 0, 1], [1, 9, 118, 128, null, 0], [0, 4, 15, 26, null, 0]]);
});

test('probeRoP5Layout forms 28 and 29 trace the zero-alpha sprite at tick 0', async () => {
  /** @param {any} op @returns {any} */
  const summarize = (op) => ({ kind: op.kind, setNo: op.setNo, dataIdx: op.dataIdx, imgNo: op.imgNo, cutIdx: op.cutIdx, alpha: op.alpha });
  for (const [formId, setNo] of [[28, 85], [29, 86]]) {
    const probed = await probeRoP5Layout(formId, [0, 1]);
    assert.equal(probed.formId, formId);
    assert.deepEqual(probed.frames.map((/** @type {any} */ frame) => frame.tick), [0, 1]);
    assert.deepEqual(summarize(probed.frames[0].ops[3]),
      { kind: 'sprite', setNo, dataIdx: 7, imgNo: 5, cutIdx: 0, alpha: 0 });
    assert.deepEqual(summarize(probed.frames[1].ops[3]),
      { kind: 'sprite', setNo, dataIdx: 7, imgNo: 5, cutIdx: 1, alpha: 26 });
  }
});

test('selectLayoutTargets defaults to unobserved, expands for all layouts, and leaves the registry untouched', () => {
  const previous = previousSummary([5, 24, 68]);
  const selected = selectLayoutTargets(previous);
  assert.deepEqual(selected.map((/** @type {any} */ entry) => entry.formId), [5, 24, 68]);
  assert.deepEqual(selected.map((/** @type {any} */ entry) => entry.driver), [null, 'cFormSpriteTest', 'cGameProvisionPopup']);
  const all = selectLayoutTargets(previous, true);
  assert.deepEqual(all.map((/** @type {any} */ entry) => entry.formId), Array.from({ length: 76 }, (_, i) => i + 1));
  assert.deepEqual(
    all.filter((/** @type {any} */ entry) => entry.driver).map((/** @type {any} */ entry) => [entry.formId, entry.driver]),
    [[24, 'cFormSpriteTest'], [68, 'cGameProvisionPopup']],
  );
  assert.equal(all.find((/** @type {any} */ entry) => entry.formId === 28)?.driver, null);
  assert.equal(ROP5_FORM_MAP.find((entry) => entry.formId === 28)?.driver, 'cFormItemPopup (+ cGachaInPopup)');
  const broken = previousSummary([5, 24, 68]);
  broken.ok = false;
  assert.throws(() => selectLayoutTargets(broken));
  assert.throws(() => selectLayoutTargets(broken, true));
  assert.equal(parseRemainingReviewArgs(['--summary', 'previous.json', '--out-dir', 'out']).allLayouts, false);
  assert.equal(parseRemainingReviewArgs(['--summary', 'previous.json', '--out-dir', 'out', '--all-layouts']).allLayouts, true);
});
