// @ts-check
/** RoP5 `cfl-ui` container drawing: pure read-only rendering.
 *
 * Mirrors `cflUiContainer::DrawContainerImpl 0x19c014`: hidden / skip-draw
 * controls prune, stage-0 DRAW handlers may intercept, single-active-child
 * containers draw one child, leaves paint through the sprite/text plans.
 * This module never advances animations or mutates control/form state;
 * `processTick` (control.js) is the only animation path.
 * @module ui/rop5/cfl-ui/draw-container
 */

import {
  ROP5_ID_HIDDEN,
  ROP5_ID_SINGLE_CHILD,
  ROP5_ID_SKIP_DRAW,
} from '../forms.js';
import { describeRoP5Cut, describeRoP5Frame, paintRoP5Frame } from '../../render/sprite.js';
import { ROP5_FONT_SLOTS, paintRop5TextBlock, wrapRop5TextLines } from '../../render/typography.js';
import { CFL_UI_EVENT } from './control.js';

/**
 * Clamp a 0..1 alpha to an integer byte 0..255.
 * Non-finite values default to 255 (opaque).
 * @param {any} alpha01 @returns {number}
 */
export function cflUiAlphaByte(alpha01) {
  if (!Number.isFinite(alpha01)) return 255;
  return Math.round(Math.min(1, Math.max(0, alpha01)) * 255);
}

const BLEND_BY_CODE = /** @type {Readonly<Record<string, string>>} */ (Object.freeze(Object.assign(Object.create(null), {
  0: 'source-over',
  256: 'source-over',
  512: 'source-over',
  16: 'multiply',
  144: 'multiply',
})));

const BLEND_FLAG_MASKS = /** @type {ReadonlyArray<readonly [number, string]>} */ (Object.freeze([
  Object.freeze([0x400000, 'hard-light']),
  Object.freeze([0x20000, 'color-dodge']),
  Object.freeze([0x1000, 'screen']),
  Object.freeze([0x400, 'lighter']),
  Object.freeze([0x10, 'multiply']),
]));

const BLEND_BY_ALIAS = /** @type {Readonly<Record<string, string>>} */ (Object.freeze(Object.assign(Object.create(null), {
  'source-over': 'source-over',
  sourceover: 'source-over',
  'src-over': 'source-over',
  normal: 'source-over',
  none: 'source-over',
  add: 'lighter',
  addition: 'lighter',
  additive: 'lighter',
})));

const BLEND_OBJECT_KEYS = Object.freeze([
  'mode',
  'name',
  'blend',
  'value',
  'globalCompositeOperation',
]);

/** @param {number} blend @returns {string} */
function blendModeFromNumber(blend) {
  if (!Number.isFinite(blend)) return 'source-over';
  const int = Math.trunc(blend);
  const exact = BLEND_BY_CODE[int];
  if (exact) return exact;
  const u = (int & ~0x8000) >>> 0;
  if (u === 0) return 'source-over';
  for (const [mask, mode] of BLEND_FLAG_MASKS) {
    if ((u & mask) !== 0) return mode;
  }
  return `numeric:${int}`;
}

/** @param {string} blend @returns {string} */
function blendModeFromString(blend) {
  const s = blend.trim().toLowerCase();
  if (s === '') return 'source-over';
  if (/^-?\d+(?:\.\d+)?$/.test(s)) return blendModeFromNumber(Number(s));
  const key = s.replace(/_/g, '-').replace(/\s+/g, '-');
  return BLEND_BY_ALIAS[key] ?? key;
}

/** @param {Record<string, any>} blend @returns {string} */
function blendModeFromObject(blend) {
  for (const prop of BLEND_OBJECT_KEYS) {
    const candidate = blend[prop];
    if (candidate !== undefined && candidate !== null) return cflUiBlendMode(candidate);
  }
  return 'source-over';
}

/**
 * Normalize a blend value to a canonical composite string.
 * Missing/empty values default to `source-over` (never null/undefined/empty).
 * @param {any} blend @returns {string}
 */
export function cflUiBlendMode(blend) {
  if (typeof blend === 'number') return blendModeFromNumber(blend);
  if (typeof blend === 'string') return blendModeFromString(blend);
  if (blend && typeof blend === 'object') return blendModeFromObject(blend);
  return 'source-over';
}

/** @param {any} value @returns {number} truncated int (fallback when non-finite). */
function truncInt(value, fallback = 0) {
  return Number.isFinite(value) ? Math.trunc(value) : fallback;
}

/**
 * Finite integer `[x, y, w, h]` tuple from a rect object or 4-tuple, else null.
 * @param {any} value @returns {number[] | null}
 */
function rectTupleOf(value) {
  if (Array.isArray(value)) {
    if (value.length < 4) return null;
    const nums = value.slice(0, 4);
    if (!nums.every((n) => Number.isFinite(n))) return null;
    return nums.map((n) => Math.trunc(n));
  }
  if (value && typeof value === 'object') {
    const { x, y, w, h } = value;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) return null;
    return [Math.trunc(x), Math.trunc(y), Math.trunc(w), Math.trunc(h)];
  }
  return null;
}

/** @param {any} ctrl @returns {number[]} `[x, y, w, h]` integer box of `ctrl.rect`. */
function rectBoxOf(ctrl) {
  return rectTupleOf(ctrl?.rect) ?? [0, 0, 0, 0];
}

/**
 * Canonical clip as a 4-element integer array `[x, y, w, h]`.
 * Accepts a control (reading `.clip`), a `{ x, y, w, h }` rect, or a
 * 4-element `[x, y, w, h]` tuple; defaults to the full form surface
 * (960x640 fallback when `form.surface` is absent or non-positive).
 * @param {any} ctrlOrRect @param {any} form @returns {number[]}
 */
export function cflUiClipRect(ctrlOrRect, form) {
  const direct = rectTupleOf(ctrlOrRect);
  if (direct) return direct;
  if (ctrlOrRect && typeof ctrlOrRect === 'object' && 'clip' in ctrlOrRect) {
    const fromClip = rectTupleOf(ctrlOrRect.clip);
    if (fromClip) return fromClip;
  }
  const surfW = form?.surface?.width ?? form?.surface?.w ?? form?.width ?? form?.w;
  const surfH = form?.surface?.height ?? form?.surface?.h ?? form?.height ?? form?.h;
  return [
    0, 0,
    Number.isFinite(surfW) && surfW > 0 ? Math.trunc(surfW) : 960,
    Number.isFinite(surfH) && surfH > 0 ? Math.trunc(surfH) : 640,
  ];
}

/** @param {any} ctx @returns {boolean} whether Canvas2D clipping is safe. */
function canClipCtx(ctx) {
  return Boolean(ctx)
    && typeof ctx.save === 'function'
    && typeof ctx.restore === 'function'
    && typeof ctx.beginPath === 'function'
    && typeof ctx.rect === 'function'
    && typeof ctx.clip === 'function';
}

/**
 * Intersect two 4-element integer `[x, y, w, h]` clip tuples (or rect objects).
 * Non-overlapping intersections clamp width/height to 0.
 * @param {any} a @param {any} b @returns {number[]}
 */
export function cflUiIntersectClip(a, b) {
  const ta = rectTupleOf(a);
  const tb = rectTupleOf(b);
  if (!ta) return tb ? [...tb] : [0, 0, 0, 0];
  if (!tb) return [...ta];
  const ix = Math.max(ta[0], tb[0]);
  const iy = Math.max(ta[1], tb[1]);
  const r = Math.min(ta[0] + ta[2], tb[0] + tb[2]);
  const bot = Math.min(ta[1] + ta[3], tb[1] + tb[3]);
  return [ix, iy, Math.max(0, r - ix), Math.max(0, bot - iy)];
}

/**
 * Convert an anchored `[anchorX, anchorY, w, h]` box to a top-left `[x, y, w, h]` box.
 * For `valign === 'middle'`, `top = Math.round(anchorY - h / 2)` so `top + h / 2 === anchorY`.
 * @param {readonly number[]} anchorBox
 * @param {string} [align]
 * @param {string} [valign]
 * @returns {number[]}
 */
export function cflUiAnchoredBox(anchorBox, align = 'left', valign = 'top') {
  const [rawX = 0, rawY = 0, rawW = 0, rawH = 0] = Array.isArray(anchorBox) ? anchorBox : [];
  const anchorX = Number.isFinite(rawX) ? rawX : 0;
  const anchorY = Number.isFinite(rawY) ? rawY : 0;
  const w = Number.isFinite(rawW) ? rawW : 0;
  const h = Number.isFinite(rawH) ? rawH : 0;
  const left = align === 'center' ? Math.round(anchorX - w / 2) : align === 'right' ? anchorX - w : anchorX;
  const top = valign === 'middle' ? Math.round(anchorY - h / 2) : valign === 'bottom' ? anchorY - h : anchorY;
  return [Math.trunc(left) || 0, Math.trunc(top) || 0, Math.trunc(w) || 0, Math.trunc(h) || 0];
}

/** @param {any} ctrl @returns {number[] | null} positive-size clip tuple or null. */
function controlClipTuple(ctrl) {
  const tuple = rectTupleOf(ctrl?.clip);
  if (!tuple || !(tuple[2] > 0) || !(tuple[3] > 0)) return null;
  return tuple;
}

/** @param {any} ctrl @returns {number[] | null} positive-size rounded rect tuple or null. */
function controlRectTuple(ctrl) {
  const r = ctrl?.rect;
  if (!r || typeof r !== 'object') return null;
  const { x, y, w, h } = r;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) return null;
  if (!(w > 0) || !(h > 0)) return null;
  return [Math.round(x) || 0, Math.round(y) || 0, Math.round(w) || 0, Math.round(h) || 0];
}

/** Compute the inherited active clip tuple for `ctrl` (explicit clip takes precedence over rect). */
function resolveActiveClip(ctrl, baseClip) {
  const explicitClip = controlClipTuple(ctrl);
  if (explicitClip) return { activeClip: cflUiIntersectClip(baseClip, explicitClip), explicitClip };
  const rectClip = controlRectTuple(ctrl);
  if (rectClip) return { activeClip: cflUiIntersectClip(baseClip, rectClip), explicitClip: null };
  return { activeClip: [...baseClip], explicitClip: null };
}

/** @param {any} a @param {any} b @returns {boolean} whether two clip tuples are identical. */
function sameClipTuple(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === 4 && b.length === 4
    && a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
}

/**
 * Whether one painted part could cross `clip`: plain parts are tested by
 * their `x/y/imgW/imgH` box, any transform is conservatively treated as
 * crossing, and zero-alpha parts (which never paint) are ignored.
 * @param {any} part @param {number[]} clip @returns {boolean}
 */
function partCrossesClip(part, clip) {
  if (part?.fx && part.fx.alpha <= 0) return false;
  if (Array.isArray(part?.fx?.transforms) && part.fx.transforms.length > 0) return true;
  const { x, y, imgW, imgH } = part ?? {};
  if (![x, y, imgW, imgH].every(Number.isFinite)) return true;
  return x < clip[0] || y < clip[1] || x + imgW > clip[0] + clip[2] || y + imgH > clip[1] + clip[3];
}

/**
 * Inherited canvas clip to scope around a kind-3 sprite's default paint
 * (`null` to skip). Skipped when no part could cross the inherited clip,
 * when an explicit parent/leaf clip already scopes the canvas exactly once
 * (`appliedClip` is that deepest explicit active clip), or when the
 * inherited clip is the full surface.
 * @param {any[]} parts @param {number[]} clip @param {number[] | null} appliedClip @param {any} form
 * @returns {number[] | null}
 */
function spritePaintClipOf(parts, clip, appliedClip, form) {
  if (appliedClip && sameClipTuple(appliedClip, clip)) return null;
  if (sameClipTuple(clip, cflUiClipRect(null, form))) return null;
  return parts.some((part) => partCrossesClip(part, clip)) ? clip : null;
}

/** @param {any} form @returns {any} */
function formIdOf(form) {
  return form?.formId ?? null;
}

/** @param {any} opts @param {any} op */
function emitTrace(opts, op) {
  if (typeof opts?.traceSink === 'function') opts.traceSink(op);
}

/** @param {any} ctrl @returns {boolean} */
function isHiddenCtrl(ctrl) {
  return typeof ctrl?.isHidden === 'function'
    ? ctrl.isHidden()
    : (ctrl?.idWord & ROP5_ID_HIDDEN) !== 0;
}

/** @param {any} ctrl @returns {boolean} */
function isSkipDrawCtrl(ctrl) {
  return typeof ctrl?.isSkipDraw === 'function'
    ? ctrl.isSkipDraw()
    : (ctrl?.idWord & ROP5_ID_SKIP_DRAW) !== 0;
}

/** @param {any} ctrl @returns {boolean} */
function isSingleChildCtrl(ctrl) {
  return typeof ctrl?.isSingleActiveChild === 'function'
    ? ctrl.isSingleActiveChild()
    : (ctrl?.idWord & ROP5_ID_SINGLE_CHILD) !== 0;
}

/** Fire one DRAW stage handler; truthy means the handler took over. */
function fireDrawStage(ctrl, form, ctx, assets, opts, stage, activeClip) {
  const handler = ctrl?.handlers instanceof Map ? ctrl.handlers.get(CFL_UI_EVENT.DRAW) : null;
  if (typeof handler !== 'function') return false;
  return Boolean(handler({
    sender: ctrl,
    form,
    eventId: CFL_UI_EVENT.DRAW,
    stage,
    ctx,
    assets,
    traceSink: opts?.traceSink,
    clip: [...activeClip],
  }));
}

/** @param {any} result @returns {any} drawable (unwraps `{drawable,w,h}`). */
function unwrapDrawable(result) {
  if (!result) return null;
  if (typeof result === 'object' && 'drawable' in result) return result.drawable ?? null;
  return result;
}

/**
 * Resolve an image drawable from common asset adapters.
 * @param {any} assets @param {any} setNo @param {any} imgNo @param {boolean} preferSprite
 * @returns {any}
 */
function resolveAssetImage(assets, setNo, imgNo, preferSprite) {
  if (!assets) return null;
  const thunks = [];
  if (typeof assets === 'function') thunks.push(() => assets(setNo, imgNo));
  if (preferSprite) {
    thunks.push(() => assets.spriteImage?.(setNo, imgNo));
    thunks.push(() => assets.imageAt?.(setNo, imgNo));
  } else {
    thunks.push(() => assets.imageAt?.(setNo, imgNo));
    thunks.push(() => assets.spriteImage?.(setNo, imgNo));
  }
  thunks.push(() => assets.image?.(imgNo));
  thunks.push(() => assets.image?.(setNo, imgNo));
  for (const thunk of thunks) {
    let raw;
    try { raw = thunk(); } catch { continue; }
    const drawable = unwrapDrawable(raw);
    if (drawable) return drawable;
  }
  return null;
}

/** @param {any} assets @param {any} setNo @returns {any} parsed sprite set. */
function resolveSpriteSet(assets, setNo) {
  if (!assets || setNo === null || setNo === undefined) return null;
  if (typeof assets === 'function') return assets(setNo) ?? null;
  if (typeof assets.spriteSet === 'function') {
    const set = assets.spriteSet(setNo);
    if (set) return set;
  }
  if (typeof assets.get === 'function') {
    const set = assets.get(setNo);
    if (set) return set;
  }
  return typeof assets === 'object' ? (assets[setNo] ?? null) : null;
}

/** @param {any} drawable @returns {{ w: number, h: number }} */
function drawableSize(drawable) {
  const w = drawable?.width ?? drawable?.w;
  const h = drawable?.height ?? drawable?.h;
  return {
    w: Number.isFinite(w) && w > 0 ? Math.trunc(w) : 0,
    h: Number.isFinite(h) && h > 0 ? Math.trunc(h) : 0,
  };
}

/** Build the per-part image map + drawable map for one frame. */
function buildPartImages(set, frameIdx, assets, setNo) {
  const images = new Map();
  const drawables = new Map();
  const frame = set?.frames?.[frameIdx];
  if (!frame) return { images, drawables };
  for (const part of frame.parts ?? []) {
    const drawable = resolveAssetImage(assets, setNo, part.image, true);
    drawables.set(part.image, drawable);
    images.set(part.image, drawable ? drawableSize(drawable) : null);
  }
  return { images, drawables };
}

/** @param {any} ctx @returns {boolean} whether frame painting is safe. */
function canPaintFrame(ctx) {
  return Boolean(ctx)
    && typeof ctx.drawImage === 'function'
    && typeof ctx.save === 'function'
    && typeof ctx.restore === 'function';
}

/** Blit one drawable at a rect under an alpha (save/restore tolerant). */
function blitDrawable(ctx, drawable, x, y, w, h, alpha) {
  if (!drawable || typeof ctx?.drawImage !== 'function') return;
  const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
  if (canSave) ctx.save();
  try {
    ctx.globalAlpha = alpha;
    ctx.drawImage(drawable, x, y, w, h);
  } finally {
    if (canSave) ctx.restore();
  }
}

/** Normalize a control/part alpha pair to 0..1. */
function partAlpha(ctrl, part) {
  const base = Number.isFinite(ctrl.alpha) ? ctrl.alpha : 1;
  const fxAlpha = Number.isFinite(part?.fx?.alpha) ? part.fx.alpha : 100;
  return Math.min(1, Math.max(0, base * (fxAlpha / 100)));
}

/** @param {any} t @returns {boolean} whether `t` is an active positive link scale transform. */
function isActiveScaleTransform(t) {
  if (t?.kind !== 'scale') return false;
  if (t.tag !== 0x100 && t.tag !== 0x101) return false;
  const sx = Number(t.sx);
  const sy = Number(t.sy);
  return Number.isFinite(sx) && Number.isFinite(sy)
    && sx > 0 && sx <= 0x7fff && sy > 0 && sy <= 0x7fff
    && (sx !== 100 || sy !== 100);
}

/**
 * Project one planned part rect through its link scale transforms
 * (`0x100` center pivot, `0x101` top-left pivot), matching native ARM32
 * `oes2DoSpriteTransform`.
 * @param {any} part @returns {{ x: number, y: number, w: number, h: number }}
 */
function projectPartScaleRect(part) {
  let x = part.x;
  let y = part.y;
  let w = part.imgW;
  let h = part.imgH;
  const transforms = part?.fx?.transforms;
  if (!Array.isArray(transforms) || transforms.length === 0) return { x, y, w, h };
  for (const t of transforms) {
    if (!isActiveScaleTransform(t)) continue;
    const sx = Number(t.sx);
    const sy = Number(t.sy);
    const px = t.tag === 0x100 ? x + w / 2 : x;
    const py = t.tag === 0x100 ? y + h / 2 : y;
    x = Math.floor(px + ((x - px) * sx) / 100 + 0.5);
    y = Math.floor(py + ((y - py) * sy) / 100 + 0.5);
    w = Math.floor((w * sx) / 100 + 0.5);
    h = Math.floor((h * sy) / 100 + 0.5);
  }
  return { x, y, w, h };
}

/**
 * Shared per-form render state, allocated once by `drawCflUiForm` and
 * passed unchanged to every descendant draw.
 * @typedef {Object} CflUiRenderCtx
 * @property {any} ctx canvas 2d context (or a duck-typed recording mock)
 * @property {any} form output of `createCflUiForm`
 * @property {any} assets sprite/image adapter
 * @property {any} opts draw options (for example `traceSink`)
 */

/**
 * Sprite / Button(mode 2) leaf: plan, paint, then trace per visible part.
 * Only kind-3 default paint may scope the inherited clip.
 * @param {CflUiRenderCtx} render shared render state from `drawCflUiForm`
 * @param {any} ctrl
 * @param {number[]} activeClip leaf trace clip
 * @param {number[] | null} [appliedClip]
 */
function drawSpriteLeaf(render, ctrl, activeClip, appliedClip = null) {
  const { ctx, form, assets, opts } = render;
  const setNo = ctrl.spriteSetId;
  const dataIdx = ctrl.spriteIndex;
  if (setNo === null || setNo === undefined || dataIdx === null || dataIdx === undefined) return;
  const set = resolveSpriteSet(assets, setNo);
  if (!set) return;
  const data = set.spriteDatas?.[dataIdx] ?? set.datas?.[dataIdx]
    ?? (Array.isArray(set.cuts) ? set : null);
  if (!data || !Array.isArray(data.cuts) || data.cuts.length === 0) return;
  const planned = planSpriteWithAssets(set, ctrl, setNo, data, assets);
  if (!planned) return;
  const { cutIdx, framePlan, drawables } = planned;
  if (canPaintFrame(ctx)) {
    const paintClip = ctrl.kind === 3
      ? spritePaintClipOf(framePlan.parts, activeClip, appliedClip, form)
      : null;
    withCtxClip(ctx, paintClip, () => {
      paintRoP5Frame(ctx, framePlan, { image: (i) => drawables.get(i) ?? null });
    });
  }
  for (const part of framePlan.parts) {
    if (part.fx && part.fx.alpha <= 0 && !ctrl.traceTransparentParts) continue;
    const rect = projectPartScaleRect(part);
    emitTrace(opts, {
      kind: 'sprite',
      formId: formIdOf(form),
      setNo,
      dataIdx,
      cutIdx,
      imgNo: part.image,
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      srcRect: [0, 0, truncInt(part.imgW), truncInt(part.imgH)],
      alpha: cflUiAlphaByte(partAlpha(ctrl, part)),
      blend: cflUiBlendMode(part.fx?.blend),
      flip: Boolean(part.flip),
      clip: [...activeClip],
    });
  }
}

/** Full sprite plan for one explicit cut/origin (pure; null on soft misses). */
function planSpriteCut(set, setNo, data, cutIdx, pt, assets) {
  if (!set || !data || !Array.isArray(data.cuts) || !Array.isArray(set.frames)) return null;
  const cut = data.cuts[cutIdx];
  if (!cut) return null;
  const cutPlan = /** @type {any} */ (describeRoP5Cut(set, pt, cut, { set: setNo, dataUnknown1: data.unknown1 ?? 0 }));
  if (!cutPlan) return null;
  const built = buildPartImages(set, cutPlan.frameIdx, assets, setNo);
  const framePlan = describeRoP5Frame(set, cutPlan.frameIdx, {
    mode: 'fx',
    set: setNo,
    fx: cutPlan.fx,
    flipXbit: cutPlan.flipXbit,
    pt,
    extra: cutPlan.cutExtra,
    images: built.images,
  });
  if (!framePlan) return null;
  return { cutIdx, framePlan, drawables: built.drawables };
}

/** Full sprite plan (cut + frame) with an explicit assets adapter. */
function planSpriteWithAssets(set, ctrl, setNo, data, assets) {
  const cutIdx = Number.isInteger(ctrl.anim?.cutIdx) ? ctrl.anim.cutIdx : 0;
  const pt = {
    x: ctrl.rect.x + (ctrl.originOffsetX ?? 0),
    y: ctrl.rect.y + (ctrl.originOffsetY ?? 0),
  };
  return planSpriteCut(set, setNo, data, cutIdx, pt, assets);
}

/** Resolve sprite data entry by index, falling back to a single-data set. */
function resolveSpriteData(set, dataIdx) {
  return set.spriteDatas?.[dataIdx] ?? set.datas?.[dataIdx]
    ?? (Array.isArray(set.cuts) ? set : null);
}

/** Finite `{ x, y }` origin from an object or 2-tuple, else null. */
function normalizeOriginPoint(pt) {
  const point = Array.isArray(pt) ? { x: pt[0], y: pt[1] } : pt;
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  return { x: point.x, y: point.y };
}

/** Extract a clip tuple from a rect/tuple or an object wrapping `.clip`. */
function resolveClipTuple(clip) {
  return rectTupleOf(clip) ?? rectTupleOf(clip?.clip ?? null);
}

/** Run `fn` inside a Canvas2D clip region when `clipRect` and `ctx` support clipping. */
function withCtxClip(ctx, clipRect, fn) {
  const applyClip = clipRect !== null && canClipCtx(ctx);
  if (applyClip) ctx.save();
  try {
    if (applyClip && clipRect) {
      ctx.beginPath();
      ctx.rect(clipRect[0], clipRect[1], clipRect[2], clipRect[3]);
      ctx.clip();
    }
    fn();
  } finally {
    if (applyClip) ctx.restore();
  }
}

/** Public alias: run a paint callback clipped to a `[x, y, w, h]` rect. */
export { withCtxClip as withCflUiCanvasClip };

/** Snapshot trace metadata fields from `paintCflUiSprite` options and indices. */
function buildSpriteTraceMeta(opts, setNo, dataIdx, cutIdx) {
  return {
    formId: opts.formId ?? opts.form?.formId ?? null,
    role: opts.role,
    panel: opts.panel,
    projectScale: opts.projectScale === true,
    setNo,
    dataIdx,
    cutIdx,
    alpha: opts.alpha ?? 1,
    clip: opts.clip ?? null,
    form: opts.form ?? null,
  };
}

/** Build a canonical `rop5-draw-trace-v1` sprite op for one visible part. */
function buildSpriteTraceOp(meta, part, alpha, clip) {
  // Some custom draw hooks supply their own scale projection in the sink.
  const rect = meta.projectScale ? projectPartScaleRect(part)
    : { x: part.x, y: part.y, w: part.imgW, h: part.imgH };
  return {
    kind: 'sprite',
    formId: meta.formId,
    ...(meta.role ? { role: meta.role } : {}),
    ...(meta.panel ? { panel: meta.panel } : {}),
    setNo: meta.setNo,
    dataIdx: meta.dataIdx,
    cutIdx: meta.cutIdx,
    imgNo: part.image,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    srcRect: [0, 0, truncInt(part.imgW), truncInt(part.imgH)],
    alpha: cflUiAlphaByte(partAlpha({ alpha }, part)),
    blend: cflUiBlendMode(part.fx?.blend),
    flip: Boolean(part.flip),
    clip,
  };
}

/**
 * Paint one sprite cut and emit canonical `rop5-draw-trace-v1` sprite ops.
 * Pure: never mutates any animation, control, or form state.
 * @param {any} ctx canvas 2d context (or a duck-typed recording mock)
 * @param {any} assets sprite/image adapter (`spriteSet`, `imageAt`, ...)
 * @param {any} setNo sprite set number
 * @param {any} dataIdx sprite data index
 * @param {any} cutIdx cut index within the data
 * @param {any} pt draw origin `{ x, y }` (or `[x, y]`)
 * @param {any} [opts] `{ alpha, clip, form, formId, panel, role, traceSink }`
 * @returns {number} count of emitted visible parts (0 on soft misses)
 */
export function paintCflUiSprite(ctx, assets, setNo, dataIdx, cutIdx, pt, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const set = resolveSpriteSet(assets, setNo);
  const data = set ? resolveSpriteData(set, dataIdx) : null;
  if (!data) return 0;
  const point = normalizeOriginPoint(pt);
  if (!point) return 0;
  const planned = planSpriteCut(set, setNo, data, cutIdx, point, assets);
  if (!planned) return 0;
  const { framePlan, drawables } = planned;
  withCtxClip(ctx, resolveClipTuple(o.clip), () => {
    if (canPaintFrame(ctx)) {
      paintRoP5Frame(ctx, framePlan, { image: (i) => drawables.get(i) ?? null });
    }
  });
  return traceCflUiSpriteFrame({ setNo, dataIdx, cutIdx }, framePlan, o);
}

/** Emit the exact parts of an already painted frame, including link transforms. */
export function traceCflUiSpriteFrame({ setNo, dataIdx, cutIdx }, framePlan, o) {
  const meta = buildSpriteTraceMeta(o, setNo, dataIdx, cutIdx);
  let emitted = 0;
  for (const part of framePlan.parts) {
    if (part.fx && part.fx.alpha <= 0) continue;
    emitTrace(o, buildSpriteTraceOp(meta, part, meta.alpha, cflUiClipRect(meta.clip, meta.form)));
    emitted += 1;
  }
  return emitted;
}

/** Image / DEImage leaf. */
function drawImageLeaf(ctx, ctrl, form, assets, opts, activeClip) {
  const drawable = resolveAssetImage(assets, ctrl.imageSetId, ctrl.imageIndex, false);
  blitDrawable(ctx, drawable, ctrl.rect.x, ctrl.rect.y, ctrl.rect.w, ctrl.rect.h, ctrl.alpha);
  emitTrace(opts, {
    kind: 'image',
    formId: formIdOf(form),
    setNo: ctrl.imageSetId,
    imgNo: ctrl.imageIndex,
    x: ctrl.rect.x,
    y: ctrl.rect.y,
    w: ctrl.rect.w,
    h: ctrl.rect.h,
    srcRect: [0, 0, truncInt(ctrl.rect.w), truncInt(ctrl.rect.h)],
    alpha: cflUiAlphaByte(ctrl.alpha),
    blend: cflUiBlendMode(null),
    flip: false,
    clip: [...activeClip],
  });
}

/** @param {any} ctrl @returns {string} digit string (abs value, zero pad). */
function digitTextOf(ctrl) {
  const value = Number.isFinite(ctrl.numberValue) ? Math.trunc(ctrl.numberValue) : 0;
  const digits = String(Math.abs(value));
  return ctrl.leadingZero ? digits.padStart(Math.max(2, digits.length), '0') : digits;
}

/** LabelNum / DockLabelNum leaf: digit tiles + one number trace op. */
function drawNumberLeaf(ctx, ctrl, form, assets, opts, activeClip) {
  const digits = digitTextOf(ctrl);
  const spacing = Number.isFinite(ctrl.digitSpacing) ? ctrl.digitSpacing : 0;
  const fallbackW = digits.length > 0 ? ctrl.rect.w / digits.length : 0;
  let cursorX = ctrl.rect.x;
  for (const ch of digits) {
    const imgNo = (ctrl.baseImg ?? 0) + Number(ch);
    const drawable = resolveAssetImage(assets, ctrl.imageSetId, imgNo, false);
    const size = drawableSize(drawable);
    const w = size.w > 0 ? size.w : fallbackW;
    const h = size.h > 0 ? size.h : ctrl.rect.h;
    blitDrawable(ctx, drawable, cursorX, ctrl.rect.y, w, h, ctrl.alpha);
    cursorX += w + spacing;
  }
  emitTrace(opts, {
    kind: 'number',
    formId: formIdOf(form),
    setNo: ctrl.imageSetId,
    baseImg: ctrl.baseImg,
    value: ctrl.numberValue,
    box: rectBoxOf(ctrl),
    align: ctrl.alignFlags ?? 0,
    alpha: cflUiAlphaByte(ctrl.alpha),
    blend: cflUiBlendMode(null),
    clip: [...activeClip],
  });
}

/** Strip `\x07<digit>` color runs and `\x0b` pops; newlines become spaces. */
function stripTextTags(text) {
  const str = String(text ?? '');
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (ch === '\u0007') {
      const next = str[i + 1];
      if (next >= '0' && next <= '9') i += 1;
      continue;
    }
    if (ch === '\u000b') continue;
    out += ch === '\n' ? ' ' : ch;
  }
  return out;
}

/** Native font spec for a label (`slot1`, else slot0 small/big by size). */
function fontSpecOf(ctrl) {
  if (ctrl.fontSlot === 1) return ROP5_FONT_SLOTS.slot1;
  return ctrl.fontSize <= 28 ? ROP5_FONT_SLOTS.slot0.small : ROP5_FONT_SLOTS.slot0.big;
}

/** LabelStr / DockLabelStr leaf. */
function drawTextLeaf(ctx, ctrl, form, assets, opts, activeClip) {
  const text = ctrl.text ?? '';
  if (text === '') return;
  const fontSpec = fontSpecOf(ctrl);
  const wrappedLines = ctrl.multiline
    ? wrapRop5TextLines(ctx, text, ctrl.rect.w, fontSpec)
    : [stripTextTags(text)];
  const color = ctrl.textColorHex || '#ffffff';
  if (ctx && typeof ctx.fillText === 'function') {
    paintRop5TextBlock(ctx, {
      text,
      font: fontSpec,
      x: ctrl.rect.x,
      y: ctrl.rect.y,
      w: ctrl.rect.w,
      h: ctrl.rect.h,
      fill: color,
      alpha: ctrl.alpha,
      wrap: Boolean(ctrl.multiline),
      align: ctrl.textAlign ?? 'left',
      valign: 'top',
    });
  }
  emitTrace(opts, {
    kind: 'text',
    formId: formIdOf(form),
    text,
    box: rectBoxOf(ctrl),
    fontSlot: ctrl.fontSlot,
    fontSize: ctrl.fontSize,
    lineHeight: fontSpec.height,
    baselineOffset: fontSpec.baselineOffset,
    color,
    outlineColor: '#000000',
    alpha: cflUiAlphaByte(ctrl.alpha),
    blend: cflUiBlendMode(null),
    clip: [...activeClip],
    wrappedLines: [...wrappedLines],
  });
}

/** @param {number} rgb @returns {string} `#rrggbb`. */
function hexColorOf(rgb) {
  const value = Number.isFinite(rgb) ? Math.trunc(rgb) & 0xffffff : 0;
  return `#${value.toString(16).padStart(6, '0')}`;
}

/** DERect leaf. */
function drawRectLeaf(ctx, ctrl, form, assets, opts, activeClip) {
  const color = hexColorOf(ctrl.colorRgb ?? 0);
  if (ctx && typeof ctx.fillRect === 'function') {
    const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
    if (canSave) ctx.save();
    try {
      ctx.globalAlpha = ctrl.alpha;
      ctx.fillStyle = color;
      ctx.fillRect(ctrl.rect.x, ctrl.rect.y, ctrl.rect.w, ctrl.rect.h);
    } finally {
      if (canSave) ctx.restore();
    }
  }
  emitTrace(opts, {
    kind: 'rect',
    formId: formIdOf(form),
    box: rectBoxOf(ctrl),
    color,
    alpha: cflUiAlphaByte(ctrl.alpha),
    blend: cflUiBlendMode(null),
    clip: [...activeClip],
  });
}

/**
 * Leaf dispatch by kind (sequential guards keep nesting shallow).
 * `leafClip` is the inherited parent clip for kind-3 leaves, otherwise
 * the control's own active clip.
 * @param {CflUiRenderCtx} render shared render state from `drawCflUiForm`
 * @param {any} ctrl
 * @param {number[]} leafClip
 * @param {number[] | null} [appliedClip]
 */
function drawLeaf(render, ctrl, leafClip, appliedClip = null) {
  const { ctx, form, assets, opts } = render;
  if (ctrl.kind === 3) { drawSpriteLeaf(render, ctrl, leafClip, appliedClip); return; }
  if (ctrl.kind === 4 && ctrl.buttonMode === 2) { drawSpriteLeaf(render, ctrl, leafClip); return; }
  if (ctrl.kind === 0 || ctrl.kind === 12) { drawImageLeaf(ctx, ctrl, form, assets, opts, leafClip); return; }
  if (ctrl.kind === 1 || ctrl.kind === 15) { drawNumberLeaf(ctx, ctrl, form, assets, opts, leafClip); return; }
  if (ctrl.kind === 2 || ctrl.kind === 16) { drawTextLeaf(ctx, ctrl, form, assets, opts, leafClip); return; }
  if (ctrl.kind === 11) { drawRectLeaf(ctx, ctrl, form, assets, opts, leafClip); }
}

/**
 * Draw container children respecting single-active-child containers.
 * @param {CflUiRenderCtx} render shared render state from `drawCflUiForm`
 * @param {any} ctrl
 * @param {any[]} children
 * @param {number[]} activeClip
 * @param {number[] | null} [appliedClip]
 */
function drawControlChildren(render, ctrl, children, activeClip, appliedClip = null) {
  if (isSingleChildCtrl(ctrl)) {
    const active = children[ctrl.activeChildIndex ?? 0];
    if (active) drawHostControl(render, active, activeClip, appliedClip);
    return;
  }
  for (const child of children) drawHostControl(render, child, activeClip, appliedClip);
}

/**
 * Recursive container draw (DrawContainerImpl 0x19c014).
 * @param {CflUiRenderCtx} render shared render state from `drawCflUiForm`
 * @param {any} ctrl
 * @param {number[]} [parentClip]
 * @param {number[] | null} [appliedClip]
 */
function drawHostControl(render, ctrl, parentClip, appliedClip = null) {
  if (!ctrl || isHiddenCtrl(ctrl) || isSkipDrawCtrl(ctrl)) return;
  const { ctx, form, assets, opts } = render;
  const baseClip = parentClip ?? cflUiClipRect(null, form);
  const { activeClip, explicitClip } = resolveActiveClip(ctrl, baseClip);
  // Deepest explicit clip already scoped on the canvas by an ancestor (or
  // this control, below). `activeClip` already intersects every parent, so
  // no cumulative intersection is needed to track it.
  const scopedClip = explicitClip ? activeClip : appliedClip;
  withCtxClip(ctx, explicitClip ? activeClip : null, () => {
    if (fireDrawStage(ctrl, form, ctx, assets, opts, 0, activeClip)) return;
    const children = Array.isArray(ctrl.children) ? ctrl.children : [];
    if (children.length > 0) {
      drawControlChildren(render, ctrl, children, activeClip, scopedClip);
    } else {
      // `cflUiContainer::Draw @0x19d074` clips children to its rect ∩ parent;
      // `cflUiSprite::Draw @0x19c1b6` draws at its local position and never
      // clips to its own rect — kind-3 leaves inherit the parent clip for
      // the default paint/trace, while onDraw hooks keep `activeClip`.
      const leafClip = ctrl.kind === 3 && !explicitClip ? baseClip : activeClip;
      drawLeaf(render, ctrl, leafClip, scopedClip);
    }
    fireDrawStage(ctrl, form, ctx, assets, opts, 1, activeClip);
  });
}

/**
 * Draw one form (pure: reads control state, never advances it).
 * @param {any} ctx2d canvas 2d context (or a duck-typed recording mock)
 * @param {any} form output of `createCflUiForm`
 * @param {any} assets sprite/image adapter (`spriteSet`, `imageAt`, ...)
 * @param {{ traceSink?: ((op: any) => void) | null }} [opts]
 */
export function drawCflUiForm(ctx2d, form, assets, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  if (!form || !Array.isArray(form.roots)) return;
  const surfaceClip = cflUiClipRect(null, form);
  const render = { ctx: ctx2d, form, assets, opts: o };
  for (const root of form.roots) drawHostControl(render, root, surfaceClip);
}

/**
 * Draw a manager's visible forms bottom-to-top.
 * @param {any} ctx2d canvas 2d context (or a duck-typed recording mock)
 * @param {any} manager output of `createCflUiManager`
 * @param {any} assets sprite/image adapter
 * @param {{ traceSink?: ((op: any) => void) | null }} [opts]
 * @returns {number} forms drawn
 */
export function drawCflUiManager(ctx2d, manager, assets, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const forms = typeof manager?.visibleForms === 'function'
    ? manager.visibleForms()
    : (typeof manager?.topForm === 'function' && manager.topForm() ? [manager.topForm()] : []);
  for (const form of forms) drawCflUiForm(ctx2d, form, assets, o);
  return forms.length;
}
