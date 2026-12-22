/** Pack 5 offline startup: synthetic controls only; no browser/fixtures. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CFL_UI_EVENT } from '../../../src/packs/rop5/ui/cfl-ui/control.js';
import { configureStartupPreview } from '../../../tools/diff-harness/rop5_offline_startup.mjs';
import { compareStartup } from '../../../tools/diff-harness/rop5_remaining_diff.mjs';
import { ROP5_FONT_METRICS } from '../../../src/packs/rop5/render/font-metrics.js';
import { getRop5FontMetrics, setRop5FontMetrics } from '../../../src/packs/rop5/render/typography.js';
const TICKS = Array.from({ length: 46 }, (_, i) => i);
const STARTUP_FORM_ID = 61;
const FORM75_REGS = [0, 1, 2, 4, 5, 8, 9, 11, 12, 15, 16, 18, 19, 22, 23, 25, 26, 27];
const FORM75_SPRITES = [2, 5, 9, 12, 16, 19, 23];
const FORM75_PANELS = [25, 26, 27];
/** @returns {any} minimal fake control recording visibility calls and handlers */
function fakeControl() {
  /** @type {any} */
  const ctrl = { visible: true, visibleCalls: [], handlers: new Map() };
  ctrl.setVisible = (/** @type {boolean} */ visible) => {
    ctrl.visible = visible;
    ctrl.visibleCalls.push(visible);
    return ctrl;
  };
  ctrl.setEventHandler = (/** @type {number} */ eventId, /** @type {any} */ handler) => {
    ctrl.handlers.set(eventId, handler);
    return ctrl;
  };
  return ctrl;
}
/** @param {number} formId @param {number[]} regs @param {{noHandlerRegs?: number[]}} [opts] @returns {any} */
function fakeForm(formId, regs, opts = {}) {
  const controls = new Map(regs.map((reg) => [reg, fakeControl()]));
  for (const reg of opts.noHandlerRegs ?? []) controls.get(reg).setEventHandler = undefined;
  return { formId, controls, controlByReg(/** @type {number} */ reg) { return controls.get(reg) ?? null; } };
}
/** @param {any} form @param {number} reg @returns {any} */
function controlAt(form, reg) {
  return form.controls.get(reg);
}
/** @param {any} form @returns {boolean} true when no fake control was mutated */
function untouched(form) {
  return [...form.controls.values()].every((ctrl) => ctrl.visibleCalls.length === 0 && ctrl.handlers.size === 0);
}
/** @param {any} form @param {number} reg @param {number} eventId @param {any} [arg] @returns {any} */
function fire(form, reg, eventId, arg = {}) {
  const handler = controlAt(form, reg).handlers.get(eventId);
  assert.equal(typeof handler, 'function', `reg ${reg} event ${eventId} handler`);
  return handler(arg);
}
/** @returns {any} form 75 fixture with its after-reg-2 panels initially hidden */
function form75Fixture() {
  const form = fakeForm(75, FORM75_REGS);
  for (const reg of FORM75_PANELS) controlAt(form, reg).visible = false;
  return form;
}
/** @returns {any[]} */
const layoutRows = () => [{ depth: 0, kind: 3, idWord: 12345, x: 110, y: 120, w: 80, h: 40, regIndex: 0, childCount: 0 }];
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
/** @param {Record<string, any>} [patch] @returns {any} */
function spriteOp(patch = {}) {
  return { kind: 'sprite', formId: STARTUP_FORM_ID, setNo: 7, dataIdx: 11, cutIdx: 3,
    imgNo: 2, srcRect: [0, 0, 80, 40], x: 110, y: 120, w: 80, h: 40,
    alpha: 255, blend: 'source-over', flip: false, clip: [0, 0, 960, 640], tint: null, rotation: 0, ...patch };
}
/** @returns {any[]} */
const frames = () => TICKS.map((tick) => ({ tick, ops: [spriteOp()] }));
/** @returns {any} fresh synthetic native-driver/web-startup pair */
function validStartup() {
  return {
    nativeDriver: { formId: STARTUP_FORM_ID, driver: 'SyntheticStartupDriver',
      inspection: { layout: layoutRows(), hits: nativeHits() }, settled: settledSnapshot(nativeHits()), frames: frames() },
    webStartup: { formId: STARTUP_FORM_ID, layout: layoutRows(),
      hits: webHits(), settled: settledSnapshot(webHits()), frames: frames() },
  };
}
/** @param {(parts: any) => void} [mutate] @returns {any} */
function startupCompare(mutate) {
  const parts = validStartup();
  if (mutate) mutate(parts);
  return compareStartup(parts.nativeDriver, parts.webStartup);
}

test('configureStartupPreview form 61 hides reg 229 and emits only stage-0 scrim at alpha 204', () => {
  const form = fakeForm(61, [1, 229]);
  /** @type {number[][]} */
  const fills = [];
  const ctx = { globalAlpha: 1, fillStyle: '', fillRect(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) { fills.push([x, y, w, h]); } };
  /** @type {any[]} */
  const ops = [];
  assert.equal(configureStartupPreview(form), form);
  assert.deepEqual(controlAt(form, 229).visibleCalls, [false]);
  assert.equal(controlAt(form, 229).visible, false);
  assert.deepEqual(controlAt(form, 1).visibleCalls, []);
  /** @param {number} stage @returns {boolean} */
  const drawAt = (stage) => fire(form, 1, CFL_UI_EVENT.DRAW,
    { stage, form, sender: { rect: [10, 20, 300, 200] }, ctx, traceSink: (/** @type {any} */ op) => { ops.push(op); } });
  assert.equal(drawAt(1), false);
  assert.deepEqual(ops, []);
  assert.deepEqual(fills, []);
  assert.equal(drawAt(0), false);
  assert.deepEqual(fills, [[10, 20, 300, 200]]);
  assert.equal(ctx.globalAlpha, 1);
  assert.equal(ctx.fillStyle, '#000000');
  assert.equal(ops.length, 1);
  assert.deepEqual({ kind: ops[0].kind, role: ops[0].role, alpha: ops[0].alpha, box: ops[0].box, clip: ops[0].clip, color: ops[0].color },
    { kind: 'rect', role: 'scrim', alpha: 204, box: [10, 20, 300, 200], clip: [10, 20, 300, 200], color: '#000000' });
  assert.throws(() => fire(form, 1, CFL_UI_EVENT.DRAW, { stage: 0, form }), /DRAW sender rect required/);
});

test('configureStartupPreview form 62 hides regs 139, 140, and 141', () => {
  const form = fakeForm(62, [139, 140, 141]);
  assert.equal(configureStartupPreview(form), form);
  for (const reg of [139, 140, 141]) {
    assert.equal(controlAt(form, reg).visible, false, `reg ${reg} visible`);
    assert.deepEqual(controlAt(form, reg).visibleCalls, [false], `reg ${reg} calls`);
    assert.equal(controlAt(form, reg).handlers.size, 0, `reg ${reg} handlers`);
  }
});

test('configureStartupPreview form 75 reg 2 end reveals panels, other sprite ends do not', () => {
  const form = form75Fixture();
  assert.equal(configureStartupPreview(form), form);
  for (const reg of FORM75_SPRITES) assert.equal(controlAt(form, reg).visible, true, `sprite reg ${reg}`);
  for (const reg of FORM75_PANELS) {
    assert.equal(controlAt(form, reg).visible, false, `panel reg ${reg} before end`);
    assert.deepEqual(controlAt(form, reg).visibleCalls, [], `panel reg ${reg} calls before end`);
  }
  assert.equal(fire(form, 2, CFL_UI_EVENT.SPRITE_END), true);
  assert.equal(controlAt(form, 2).visible, false);
  assert.deepEqual(controlAt(form, 2).visibleCalls, [true, false]);
  assert.deepEqual(controlAt(form, 1).visibleCalls, [true]);
  for (const reg of FORM75_PANELS) {
    assert.equal(controlAt(form, reg).visible, true, `panel reg ${reg} after reg 2 end`);
    assert.deepEqual(controlAt(form, reg).visibleCalls, [true], `panel reg ${reg} calls after end`);
  }
  const other = form75Fixture();
  configureStartupPreview(other);
  assert.equal(fire(other, 5, CFL_UI_EVENT.SPRITE_END), true);
  assert.equal(controlAt(other, 5).visible, false);
  assert.deepEqual(controlAt(other, 4).visibleCalls, [true]);
  for (const reg of FORM75_PANELS) {
    assert.equal(controlAt(other, reg).visible, false, `panel reg ${reg} after reg 5 end`);
    assert.deepEqual(controlAt(other, reg).visibleCalls, [], `panel reg ${reg} calls after reg 5 end`);
  }
});

test('configureStartupPreview fails before mutation on missing or duplicate controls', () => {
  const missingHide = fakeForm(61, [1]);
  assert.throws(() => configureStartupPreview(missingHide), /form 61 reg 229: missing required control/);
  assert.equal(untouched(missingHide), true);
  const missingHandler = fakeForm(61, [1, 229], { noHandlerRegs: [1] });
  assert.throws(() => configureStartupPreview(missingHandler), /form 61 reg 1: missing required control/);
  assert.equal(untouched(missingHandler), true);
  assert.equal(controlAt(missingHandler, 229).visible, true);
  const missingPanel = fakeForm(75, FORM75_REGS.filter((reg) => reg !== 27));
  assert.throws(() => configureStartupPreview(missingPanel), /form 75 reg 27: missing required control/);
  assert.equal(untouched(missingPanel), true);
  const duplicate = fakeForm(62, [139, 140, 141]);
  duplicate.controls.set(140, controlAt(duplicate, 139));
  assert.throws(() => configureStartupPreview(duplicate), /duplicate control for regs 139 and 140/);
  assert.equal(untouched(duplicate), true);
});

test('configureStartupPreview no-ops listed forms and rejects unsupported or invalid forms', () => {
  for (const formId of [60, 71]) {
    const form = { formId };
    assert.equal(configureStartupPreview(form), form);
  }
  const unsupported = fakeForm(10, [0, 1, 2]);
  assert.throws(() => configureStartupPreview(unsupported), /unsupported startup form 10/);
  assert.equal(untouched(unsupported), true);
  assert.throws(() => configureStartupPreview(null), /integer formId required/);
  assert.throws(() => configureStartupPreview({ formId: 61.5 }), /integer formId required/);
  assert.throws(() => configureStartupPreview({ formId: 61 }), /controlByReg\(i\) required/);
});

test('compareStartup accepts exact ticks and native -2 to web -1 hit equivalence', () => {
  const result = startupCompare();
  assert.equal(result.ok, true, result.failures.join('; '));
  assert.deepEqual({ frames: result.frames, drawOps: result.drawOps, matchedOps: result.matchedOps,
    hitSamples: result.hitSamples, controlHits: result.controlHits, formFallbacks: result.formFallbacks, controls: result.controls },
  { frames: 46, drawOps: 46, matchedOps: 46, hitSamples: 2, controlHits: 1, formFallbacks: 1, controls: 1 });
  assert.deepEqual(result.settled, { tick: 45, controls: 1, hitSamples: 2, controlHits: 1, formFallbacks: 1, changedControls: 1 });
});

test('compareStartup rejects missing inspection and invalid frame ticks', () => {
  assert.throws(() => startupCompare((parts) => { delete parts.nativeDriver.inspection; }), /inspection must be an object/);
  assert.throws(() => startupCompare((parts) => { parts.nativeDriver.inspection = null; }), /inspection must be an object/);
  assert.throws(() => startupCompare((parts) => { parts.webStartup.frames[1].tick = 2; }), /frame ticks must be/);
  assert.throws(() => startupCompare((parts) => { parts.nativeDriver.frames[3].tick = 46; }), /frame ticks must be/);
  assert.throws(() => startupCompare((parts) => { parts.webStartup.frames.splice(37, 1); }), /frame ticks must be/);
});

test('compareStartup independently fails wrong layout, hit target, or sprite clip', () => {
  const layout = startupCompare((parts) => { parts.webStartup.layout[0].x += 1; });
  assert.equal(layout.ok, false);
  assert.equal(layout.matchedOps, 46);
  assert.ok(layout.diagnostics.some((/** @type {any} */ d) => d.category === 'inspection layout_mismatch'));
  const target = startupCompare((parts) => { parts.webStartup.hits[0].target = -1; });
  assert.equal(target.ok, false);
  assert.ok(target.diagnostics.some((/** @type {any} */ d) => d.category === 'hit_mismatch'));
  const clip = startupCompare((parts) => {
    parts.webStartup.frames = TICKS.map((tick) => ({ tick, ops: [spriteOp({ clip: [100, 110, 50, 80] })] }));
  });
  assert.equal(clip.ok, false);
  assert.equal(clip.matchedOps, 0);
  assert.ok(clip.diagnostics.some((/** @type {any} */ d) => d.field === 'clip'));
});

test('compareStartup settled comparison catches tick-45-only drift and rejects stale or missing settled', () => {
  const drift = startupCompare((parts) => { parts.webStartup.settled.layout[0].idWord ^= 0x80000; });
  assert.equal(drift.ok, false);
  assert.ok(drift.failures.length > 0);
  const hit = startupCompare((parts) => { parts.webStartup.settled.hits[0].target = -1; });
  assert.equal(hit.ok, false);
  assert.ok(hit.failures.length > 0);
  assert.throws(() => startupCompare((parts) => { parts.webStartup.settled.tick = 44; }));
  assert.throws(() => startupCompare((parts) => { delete parts.nativeDriver.settled; }));
  assert.throws(() => startupCompare((parts) => { parts.webStartup.settled.hits = []; }));
});

test('configureStartupPreview form 24 reg 8 paints 20,1 centered at stage 1 with real advances', () => {
  const previousMetrics = getRop5FontMetrics();
  /** @type {any[]} */
  const fills = [];
  const ctx = {
    fillText(/** @type {string} */ text, /** @type {number} */ x, /** @type {number} */ y) {
      fills.push({ text, x, y });
    },
  };
  /** @type {any[]} */
  const ops = [];
  const form = fakeForm(24, [7, 8]);
  try {
    setRop5FontMetrics(ROP5_FONT_METRICS);
    assert.equal(configureStartupPreview(form), form);
    const drawn = fire(form, 8, CFL_UI_EVENT.DRAW, {
      stage: 1,
      form,
      sender: { rect: [778, 566, 112, 64] },
      ctx,
      traceSink: (/** @type {any} */ op) => { ops.push(op); },
    });
    assert.equal(drawn, false);
    assert.equal(fills.map((fill) => fill.text).join(''), '20,1');
    assert.deepEqual(fills.map((fill) => fill.y), [606, 606, 606, 606]);
    assert.deepEqual(fills.slice(1).map((fill, i) => fill.x - fills[i].x), [24, 25, 12]);
    // Total advance including 1px letter spacing per glyph is 79px.
    assert.ok(Math.abs(fills[0].x + 79 / 2 - (778 + 112 / 2)) <= 1);
    assert.equal(ops.length, 1);
    assert.equal(ops[0].text, '20,1');
    assert.deepEqual(ops[0].wrappedLines, ['20,1']);
    assert.deepEqual(ops[0].box, [778, 566, 112, 64]);
    assert.equal(ops[0].anchorX, 834);
  } finally {
    setRop5FontMetrics(previousMetrics);
  }
});
