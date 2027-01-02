// @ts-check
/**
 * Pack-4 structured draw-list IR (`400x240`): a mutable builder that
 * records draw ops as plain data, a validator/summarizer over frozen
 * lists, and a pure-JS RGB565 executor replaying a list onto a
 * framebuffer through the existing painters (`prim565.js`,
 * `rop4-draw.js`, `effect-sprites.js`, `showtitle.js`, `credits.js`,
 * `roomfx.js`). No host rendering calls: every op writes RGB565 words.
 */
import { fillRectAlpha4, fillRectBlend4, fillRectColor4, maskShape4 } from './prim565.js';
import {
  paintRop4DebugGeometry565,
  paintRop4DialogueStep565,
  paintRop4GameOverFrame565,
  paintRop4GfxOps565,
  paintRop4NativeMetricsRun565,
  paintRop4NativeText565,
  paintRop4Plate565,
  paintRop4QuickSave565,
  paintRop4TimerHud565,
} from './rop4-draw.js';
import { paintEvtSprUnit565 } from './effect-sprites.js';
import { paintShowTitleCard565 } from './show-title.js';
import { paintRoP4CreditsFrame565 } from './credits.js';
import { runEvtFxOps4 } from './room-fx.js';
import { createStructuredDrawList, isStructuredDrawList, summarizeStructuredDrawList, executeStructuredDrawList } from '../../../../platform/render565/draw-list.js';

export const ROP4_DRAW_LIST_FORMAT = 'rop4-draw-list-v1';
export const ROP4_DRAW_OP_KINDS = Object.freeze(new Set(['fillRect', 'fillRectAlpha', 'fillRectBlend', 'maskShape', 'gfxOps', 'effectSprite', 'dialogueStep', 'plate', 'nativeText', 'showTitle', 'evtFx', 'timerHud', 'gameoverFrame', 'creditsFrame', 'quickSave', 'debugGeometry', 'custom']));

/**
 * @param {any} builder
 * @returns {any}
 */
function attachConvenience(builder) {
  builder.fillRect = /** @param {any} x @param {any} y @param {any} w @param {any} h @param {any} argb @returns {any} */ (x, y, w, h, argb) => builder.push({ kind: 'fillRect', x, y, w, h, argb });
  builder.fillRectAlpha = /** @param {any} x @param {any} y @param {any} w @param {any} h @param {any} argb @returns {any} */ (x, y, w, h, argb) => builder.push({ kind: 'fillRectAlpha', x, y, w, h, argb });
  // Rest args keep every function at <= 5 params (pack complexity ceiling).
  builder.fillRectBlend = /** @param {any} a @returns {any} */ (...a) => builder.push({ kind: 'fillRectBlend', x: a[0], y: a[1], w: a[2], h: a[3], mode: a[4], argb: a[5] });
  builder.maskShape = /** @param {any} cx @param {any} cy @param {any} mode @param {any} radius @returns {any} */ (cx, cy, mode, radius) => builder.push({ kind: 'maskShape', cx, cy, mode, radius });
  builder.gfxOps = /** @param {any} ops @param {any} opts @returns {any} */ (ops, opts = null) => builder.push({ kind: 'gfxOps', ops, opts });
  builder.effectSprite = /** @param {any} ops @param {any} opts @returns {any} */ (ops, opts = null) => builder.push({ kind: 'effectSprite', ops, opts });
  builder.dialogueStep = /** @param {any} bytes @param {any} step @param {any} opts @returns {any} */ (bytes, step, opts = null) => builder.push({ kind: 'dialogueStep', bytes, step, opts });
  builder.plate = /** @param {any} bytes @param {any} opts @returns {any} */ (bytes, opts = null) => builder.push({ kind: 'plate', bytes, opts });
  builder.nativeText = /** @param {any} runs @param {any} opts @returns {any} */ (runs, opts = null) => builder.push({ kind: 'nativeText', runs, opts });
  builder.showTitle = /** @param {any} ops @param {any} opts @returns {any} */ (ops, opts = null) => builder.push({ kind: 'showTitle', ops, opts });
  builder.evtFx = /** @param {any} plan @param {any} opts @returns {any} */ (plan, opts = null) => builder.push({ kind: 'evtFx', plan, opts });
  builder.timerHud = /** @param {any} plan @param {any} assets @returns {any} */ (plan, assets = null) => builder.push({ kind: 'timerHud', plan, assets });
  builder.gameoverFrame = /** @param {any} resolved @param {any} children @returns {any} */ (resolved, children = null) => builder.push({ kind: 'gameoverFrame', resolved, children });
  builder.creditsFrame = /** @param {any} state @param {any} opts @returns {any} */ (state, opts = null) => builder.push({ kind: 'creditsFrame', state, opts });
  builder.quickSave = /** @param {any} machineState @param {any} opts @returns {any} */ (machineState, opts = null) => builder.push({ kind: 'quickSave', machineState, opts });
  builder.debugGeometry = /** @param {any} geometry @param {any} offsetX @param {any} offsetY @returns {any} */ (geometry, offsetX = 0, offsetY = 0) => builder.push({ kind: 'debugGeometry', geometry, offsetX, offsetY });
  builder.custom = /** @param {any} fn @param {any} label @returns {any} */ (fn, label = 'custom') => builder.push({ kind: 'custom', fn, label });
}

/**
 * Create a mutable Pack-4 draw-list builder (`400x240` by default).
 * `push(op)` validates `op.kind`, every convenience method records one
 * op and returns the builder for chaining; `freeze()` snapshots a
 * frozen list `{ format, width, height, meta, ops }`.
 */
/**
* @param {any} opts
* @returns {any}
*/
export function createRop4DrawList({ width = 400, height = 240, meta = null } = {}) {
  const builder = createStructuredDrawList({ format: ROP4_DRAW_LIST_FORMAT, width, height, meta, validKinds: ROP4_DRAW_OP_KINDS, label: 'rop4-draw-list' });
  attachConvenience(builder);
  return builder;
}

/** True when `value` is a structurally valid Pack-4 draw list. */
/**
* @param {any} value
* @returns {any}
*/
export function isRop4DrawList(value) {
  return isStructuredDrawList(value, ROP4_DRAW_LIST_FORMAT);
}

/** Count ops by kind. Throws `TypeError` on a non-draw-list input. */
/**
* @param {any} drawList
* @returns {any}
*/
export function summarizeRop4DrawList(drawList) {
  return summarizeStructuredDrawList(drawList, ROP4_DRAW_LIST_FORMAT, 'rop4-draw-list');
}

/**
 * @param {any} fb
 * @returns {any}
 */
function surfaceOf(fb) {
  if (typeof fb?.asSurface4 === 'function') return fb.asSurface4();
  if (fb?.px instanceof Uint16Array) return { w: fb.w ?? fb.width, h: fb.h ?? fb.height, px: fb.px };
  return { w: fb?.width ?? fb?.w, h: fb?.height ?? fb?.h, px: fb?.data ?? fb?.words ?? fb?.px };
}

/**
 * @param {any} fb
 * @returns {any}
 */
function uiFbOf(fb) {
  return typeof fb?.asUiFb565 === 'function' ? fb.asUiFb565() : fb;
}

/**
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function fontOf(op, env) {
  return op.opts?.font ?? env.font ?? null;
}

/**
 * @param {any} fb
 * @param {any} op
 * @returns {any}
 */
function execFillRect(fb, op) {
  fillRectColor4(surfaceOf(fb), op.x, op.y, op.w, op.h, op.argb);
}

/**
 * @param {any} fb
 * @param {any} op
 * @returns {any}
 */
function execFillRectAlpha(fb, op) {
  fillRectAlpha4(surfaceOf(fb), op.x, op.y, op.w, op.h, op.argb);
}

/**
 * @param {any} fb
 * @param {any} op
 * @returns {any}
 */
function execFillRectBlend(fb, op) {
  fillRectBlend4(surfaceOf(fb), op.x, op.y, op.w, op.h, op.mode, op.argb);
}

/**
 * @param {any} fb
 * @param {any} op
 * @returns {any}
 */
function execMaskShape(fb, op) {
  maskShape4(surfaceOf(fb), op.cx, op.cy, op.mode, op.radius);
}

/**
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function gfxOpts(op, env) {
  const o = op.opts ?? {};
  return {
    imageOf: o.imageOf ?? env.imageOf ?? null,
    font: o.font ?? env.font ?? null,
    pauseCount: o.pauseCount ?? 0,
    decodeRawHex: o.decodeRawHex ?? null,
    encodeWideOp: o.encodeWideOp ?? null,
  };
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function execGfxOps(fb, op, env) {
  paintRop4GfxOps565(fb, op.ops ?? [], gfxOpts(op, env));
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function execEffectSprite(fb, op, env) {
  const imageOf = op.opts?.imageOf ?? env.imageOf ?? null;
  paintEvtSprUnit565(surfaceOf(fb), op.ops ?? [], imageOf);
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function execDialogueStep(fb, op, env) {
  paintRop4DialogueStep565(fb, fontOf(op, env), op.bytes, op.step, op.opts ?? {});
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function execPlate(fb, op, env) {
  paintRop4Plate565(fb, fontOf(op, env), op.bytes, op.opts ?? {});
}

/**
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function nativeTextOpts(op, env) {
  const o = op.opts ?? {};
  return { ...o, font: o.font ?? env.font ?? null };
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function execNativeText(fb, op, env) {
  const opts = nativeTextOpts(op, env);
  if (typeof op.runs === 'string') paintRop4NativeText565(fb, op.runs, opts);
  else paintRop4NativeMetricsRun565(fb, op.runs, opts);
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function execShowTitle(fb, op, env) {
  const o = op.opts ?? {};
  paintShowTitleCard565(uiFbOf(fb), op.ops ?? [], {
    imageOf: o.imageOf ?? env.imageOf ?? null,
    font: o.font ?? env.font ?? null,
  });
}

/**
 * @param {any} op
 * @returns {any}
 */
function evtFxList(op) {
  if (Array.isArray(op.plan)) return op.plan;
  if (Array.isArray(op.plan?.ops)) return op.plan.ops;
  if (Array.isArray(op.ops)) return op.ops;
  return [];
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function execEvtFx(fb, op, env) {
  const rand = op.opts?.rand ?? env.rand ?? null;
  runEvtFxOps4(surfaceOf(fb), evtFxList(op), rand);
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function execTimerHud(fb, op, env) {
  paintRop4TimerHud565(fb, op.plan, op.assets ?? env.assets ?? null);
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function execGameoverFrame(fb, op, env) {
  paintRop4GameOverFrame565(fb, op.resolved, op.children ?? env.children ?? null);
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function execCreditsFrame(fb, op, env) {
  const o = op.opts ?? {};
  paintRoP4CreditsFrame565(surfaceOf(fb), op.state, {
    font: o.font ?? env.font ?? null,
    layout: o.layout ?? env.layout ?? null,
  });
}

/**
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function quickSaveOpts(op, env) {
  const o = op.opts ?? {};
  return { font: o.font ?? env.font ?? null, label: o.label ?? '', detail: o.detail ?? '' };
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function execQuickSave(fb, op, env) {
  paintRop4QuickSave565(fb, op.machineState, quickSaveOpts(op, env));
}

/**
 * @param {any} fb
 * @param {any} op
 * @returns {any}
 */
function execDebugGeometry(fb, op) {
  paintRop4DebugGeometry565(fb, op.geometry, op.offsetX ?? 0, op.offsetY ?? 0);
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function execCustom(fb, op, env) {
  if (typeof op.fn !== 'function') throw new TypeError('rop4-draw-list: custom op requires a fn');
  op.fn(fb, op, env);
}

const OP_EXECUTORS = Object.freeze({
  fillRect: execFillRect,
  fillRectAlpha: execFillRectAlpha,
  fillRectBlend: execFillRectBlend,
  maskShape: execMaskShape,
  gfxOps: execGfxOps,
  effectSprite: execEffectSprite,
  dialogueStep: execDialogueStep,
  plate: execPlate,
  nativeText: execNativeText,
  showTitle: execShowTitle,
  evtFx: execEvtFx,
  timerHud: execTimerHud,
  gameoverFrame: execGameoverFrame,
  creditsFrame: execCreditsFrame,
  quickSave: execQuickSave,
  debugGeometry: execDebugGeometry,
  custom: execCustom,
});

/**
 * Replay a draw list onto `fb` (a `Rop4Fb565`, a `ui565.js` `Fb565`, or
 * a plain `{ w, h, px }` surface) through the Pack-4 painters. `env`
 * supplies optional runtime resolvers `{ imageOf, font, rand, assets,
 * children, layout, decorate }`; per-op `opts` win over `env`.
 * `decorate(fb, op)`, when given, may return a replacement op object.
 * Calls `fb.markDirty?.()` once at the end when any op executed.
 * Returns `{ opsExecuted, byKind }`.
 */
/**
* @param {any} fb
* @param {any} drawList
* @param {any} env
* @returns {any}
*/
export function executeRop4DrawList(fb, drawList, env = {}) {
  return executeStructuredDrawList(fb, drawList, OP_EXECUTORS, env, { format: ROP4_DRAW_LIST_FORMAT, label: 'rop4-draw-list' });
}
