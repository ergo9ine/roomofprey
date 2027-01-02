// @ts-check
/** Legacy imperative callback composition helpers. */
import { executeDrawList } from '../../render565/draw-list.js';
import { planSceneDrawList, planTitleBannerDrawList } from '../scene-plan.js';
import { paintAnchored, paintRunText, paintSpriteParts } from './image-paint.js';

/** Frozen draw-list envelope with the shared schema/owner shape. */
/**
 * @param {any} tag
 * @param {any} ops
 * @returns {any}
 */
export function freezeDrawList(tag, ops) {
  return Object.freeze({
    schema: 'rop1-draw-list/1',
    owner: 'rop1',
    tag,
    ops: Object.freeze([...ops]),
  });
}

/** Ops a legacy callback returned instead of painting imperatively. */
/**
 * @param {any} value
 * @returns {any}
 */
function callbackReturnedOps(value) {
  if (Array.isArray(value)) return [...value];
  if (value && Array.isArray(value.ops)) return [...value.ops];
  return [];
}

/**
 * Ops painted through `executeDrawListOn` while a legacy callback runs,
 * keyed by renderer. A callback that paints via `executeUiDrawList`
 * (which returns `'painted'`) has already executed its list once, so
 * `executeCallback` adopts those ops for the recorded draw list instead
 * of replaying a returned envelope/array a second time.
 */
const callbackPaintedOps = new WeakMap();

/** Record one `executeDrawListOn` paint against the running callback. */
/**
 * @param {any} renderer
 * @param {any} drawList
 * @returns {any}
 */
export function trackCallbackPaint(renderer, drawList) {
  const tracker = callbackPaintedOps.get(renderer);
  if (!tracker) return;
  tracker.ops.push(...callbackReturnedOps(drawList));
  tracker.lists.add(drawList);
}

/** Returned ops not already painted through `executeDrawListOn`. */
/**
 * @param {any} value
 * @param {any} returned
 * @param {any} tracker
 * @returns {any}
 */
function freshCallbackOps(value, returned, tracker) {
  if (!value || typeof value !== 'object' || tracker.lists.has(value)) return [];
  if (tracker.ops.length === 0) return returned;
  const remaining = new Map();
  for (const op of tracker.ops) remaining.set(op, (remaining.get(op) ?? 0) + 1);
  const fresh = [];
  for (const op of returned) {
    const count = remaining.get(op) ?? 0;
    if (count > 0) remaining.set(op, count - 1);
    else fresh.push(op);
  }
  return fresh;
}

/** Run one legacy callback against the renderer and replay any returned ops. */
/**
 * @param {any} renderer
 * @param {any} fn
 * @param {any} execOpts
 * @returns {any}
 */
function executeCallback(renderer, fn, execOpts) {
  const prior = callbackPaintedOps.get(renderer) ?? null;
  const tracker = { ops: [], lists: new Set() };
  callbackPaintedOps.set(renderer, tracker);
  let value;
  try {
    value = fn(renderer);
  } finally {
    if (prior) callbackPaintedOps.set(renderer, prior);
    else callbackPaintedOps.delete(renderer);
  }
  const fresh = freshCallbackOps(value, callbackReturnedOps(value), tracker);
  if (fresh.length > 0) executeDrawList(renderer.fb, fresh, execOpts);
  return [...tracker.ops, ...fresh];
}

/**
 * Paints the scene prefix (everything before the map title), runs the
 * imperative choice/acquire callbacks at their native Z-order slot, then
 * paints the title banner. Returns every executed op for the envelope.
 * @param {any} renderer
 * @param {any} view
 * @param {any} scenePolicy
 * @param {any} choice
 * @param {any} acquire
 * @returns {any}
 */
export function paintComposedWithCallbacks(renderer, view, scenePolicy, choice, acquire) {
  const execOpts = { font: renderer.font, policy: scenePolicy };
  const prefixView = { ...view, state: { ...view.state, title: null } };
  const prefixList = planSceneDrawList(prefixView, execOpts);
  executeDrawList(renderer.fb, prefixList, execOpts);
  const ops = [...prefixList.ops];
  if (typeof choice === 'function') ops.push(...executeCallback(renderer, choice, execOpts));
  if (typeof acquire === 'function') ops.push(...executeCallback(renderer, acquire, execOpts));
  if (view.state?.title) {
    const titleList = planTitleBannerDrawList(view.state.title, view.floorBadgeImage, scenePolicy, renderer.font);
    executeDrawList(renderer.fb, titleList, execOpts);
    ops.push(...titleList.ops);
  }
  return ops;
}

/**
 * Paint target handed to the choice closure inside a staged commit: the
 * private stage framebuffer/context, the live recovered font, and
 * anchored draws bound to the stage (never the visible framebuffer).
 * @param {any} renderer
 * @param {any} stageFb
 * @param {any} stageCtx
 * @returns {any}
 */
export function compositionTarget(renderer, stageFb, stageCtx) {
  return {
    ctx: stageCtx,
    fb: stageFb,
    font: renderer.font,
    createContextShim: (fb = stageFb) => renderer.createContextShim(fb),
    clear: () => stageFb.clear(0),
    drawAnchored: (/** @type {any} */ source, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ anchor, alpha = 1, nativeAlpha = false) =>
      paintAnchored(stageFb, source, x, y, anchor, { alpha, nativeAlpha }),
    drawSpriteParts: (/** @type {any} */ images, /** @type {any} */ parts, /** @type {any} */ originX, /** @type {any} */ originY, alpha = 1, /** @type {any[]} */ ...flags) =>
      paintSpriteParts(stageFb, images, parts, originX, originY, {
        alpha, nativeAlpha: flags[0] === true, nativeGbm: flags[1] === true,
      }),
    drawRunText: (/** @type {any} */ text, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ color, align = 'left') =>
      paintRunText({ fb: stageFb, ctx: stageCtx, font: renderer.font }, text, x, y, color, align),
    executeUiDrawList: (/** @type {any} */ drawList, /** @type {any} */ opts) => { renderer.executeDrawListOn(stageFb, drawList, opts); return 'painted'; },
  };
}

/* ------------------------------------------------------------------ renderer */
