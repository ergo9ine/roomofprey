// @ts-check
/**
 * Pack-3 (RoP3) declarative draw-list IR translator — pure plan -> frozen
 * op-list translation over the platform render565 draw-list constructors,
 * modelled on the Pack-2 draw-list translator. Envelopes here are
 * frozen { schema, ops, skipped } objects: the platform module exports
 * no generic envelope constructor (createDrawRecorder is hard-wired to
 * the Pack-1 schema). Colours cross through platform rgb565 (pack565 /
 * colorNumber / pctToAlphaByte); plan percent alphas become alpha255
 * bytes. Draws with no plain IR equivalent — table-blend fills/blits
 * (blend slot != 0), wide drawEffect sprite parts, host markers — land
 * in `skipped` (or `wideParts` for sprite frames) as frozen copies
 * instead of being approximated, so every emitted op is a platform op*
 * object that executeDrawList replays cleanly. Anchoring mirrors each
 * surface's own painter: title gm-images use RoP3's GM anchor table
 * (ui/frames.js gmAnchorTopLeft, where 0x21 right-aligns by twice the
 * half width), while the gbm surfaces use the platform DM anchor
 * (applyAnchor) their painters apply.
 */
import {
  opBlit, opFillAlphaRect, opFillRect565, opTextLine,
} from '../../../../platform/render565/draw-list.js';
import {
  colorNumber, pack565, pctToAlphaByte,
} from '../../../../platform/primitives/rgb565.js';
import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import { gmAnchorTopLeft } from '../ui/frames.js';
import { describeRoP3MissionPopDraw } from './mission-popup.js';
import { drawSpriteCell3 } from './sprite.js';
import { describeRoP3TitleUDGra } from './title.js';

/** Envelope schema of every plan translator below. */
export const ROP3_DRAW_LIST_SCHEMA = 'rop3-draw-list/1';

/* ------------------------------------------------------------ shared bits */

function drawsOf(/** @type {any} */ plan) {
  if (Array.isArray(plan)) return plan;
  if (plan && Array.isArray(plan.draws)) return plan.draws;
  if (plan && Array.isArray(plan.ops)) return plan.ops;
  return [];
}

function freezeCopy(/** @type {any} */ value) {
  if (Array.isArray(value)) return Object.freeze([...value]);
  if (value && typeof value === 'object') return Object.freeze({ ...value });
  return value;
}

function skipDraw(/** @type {any} */ skipped, /** @type {any} */ draw) {
  skipped.push(freezeCopy(draw));
}

function makeDrawList(/** @type {any} */ ops, /** @type {any} */ skipped) {
  return Object.freeze({
    schema: ROP3_DRAW_LIST_SCHEMA,
    ops: Object.freeze(ops),
    skipped: Object.freeze(skipped),
  });
}

function rectFinite(/** @type {any} */ d) {
  return Number.isFinite(d.x) && Number.isFinite(d.y)
    && Number.isFinite(d.w) && Number.isFinite(d.h);
}

function rgbChannels(/** @type {any} */ color) {
  try {
    const n = colorNumber(color);
    return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
  } catch {
    /* expected: unreviewed colours degrade to black instead of throwing */
    return [0, 0, 0];
  }
}

function wordOf(/** @type {any} */ color) {
  try {
    return pack565(colorNumber(color));
  } catch {
    /* expected: unreviewed colours degrade to black instead of throwing */
    return 0;
  }
}

function alphaByte(/** @type {any} */ value) {
  return Number.isFinite(value) ? Math.trunc(value) & 0xff : 255;
}

/** Opaque rect -> fillRect565 word; percent-alpha rect -> fillAlphaRect. */
function fillOp(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ w, /** @type {any} */ h, /** @type {any} */ color, /** @type {any} */ alphaPct) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  if (alphaPct === undefined || alphaPct === null) {
    return opFillRect565(rx, ry, rw, rh, wordOf(color));
  }
  return opFillAlphaRect(rx, ry, rw, rh, pctToAlphaByte(alphaPct), rgbChannels(color));
}

function pushRectFill(/** @type {any} */ ops, /** @type {any} */ skipped, /** @type {any} */ d) {
  if (!rectFinite(d)) {
    skipDraw(skipped, d);
    return;
  }
  const color = d.color ?? d.rgb ?? d.fill ?? '#000000';
  const pct = d.alphaPct ?? d.pct;
  if (pct !== undefined && pct !== null) {
    ops.push(fillOp(d.x, d.y, d.w, d.h, color, pct));
    return;
  }
  if (d.alpha !== undefined && d.alpha !== null) {
    ops.push(opFillAlphaRect(
      Math.round(d.x), Math.round(d.y), Math.round(d.w), Math.round(d.h),
      alphaByte(d.alpha), rgbChannels(color),
    ));
    return;
  }
  if (d.alpha255 !== undefined && d.alpha255 !== null && d.alpha255 !== 255) {
    ops.push(opFillAlphaRect(
      Math.round(d.x), Math.round(d.y), Math.round(d.w), Math.round(d.h),
      alphaByte(d.alpha255), rgbChannels(color),
    ));
    return;
  }
  ops.push(fillOp(d.x, d.y, d.w, d.h, color, null));
}

function pushLineDraw(/** @type {any} */ ops, /** @type {any} */ skipped, /** @type {any} */ d) {
  if (![d.x1, d.y1, d.x2, d.y2].every(Number.isFinite)) {
    skipDraw(skipped, d);
    return;
  }
  ops.push(opFillRect565(
    Math.round(Math.min(d.x1, d.x2)),
    Math.round(Math.min(d.y1, d.y2)),
    Math.round(Math.abs(d.x2 - d.x1)) + 1,
    Math.round(Math.abs(d.y2 - d.y1)) + 1,
    wordOf(d.color ?? '#000000'),
  ));
}

/* --------------------------------------------------------- image plumbing */

function imageDims(/** @type {any} */ img) {
  if (!img || typeof img !== 'object') return null;
  const w = img.width ?? img.w ?? img.naturalWidth;
  const h = img.height ?? img.h ?? img.naturalHeight;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 0 || h < 0) return null;
  return [Math.trunc(w), Math.trunc(h)];
}

function looksLikeImage(/** @type {any} */ value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Number.isFinite(value.width ?? value.w ?? value.naturalWidth)
    || 'id' in value || 'words' in value || 'px' in value || 'tagName' in value;
}

/** A drawable surface, as opposed to a bare {width,height} dims record. */
function hasSurfaceMark(/** @type {any} */ value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return looksLikeImage(value) && ('id' in value || 'words' in value || 'px' in value
    || 'tagName' in value || 'naturalWidth' in value || 'kind' in value
    || 'src' in value || typeof value.getContext === 'function');
}

function bankEntryImage(/** @type {any} */ entry, /** @type {any} */ child) {
  if (!entry || typeof entry !== 'object') return null;
  if (Array.isArray(entry)) {
    const img = entry[child ?? 0];
    return img && typeof img === 'object' ? img : null;
  }
  if (looksLikeImage(entry)) return entry;
  const byChild = entry[child ?? 0];
  return byChild && typeof byChild === 'object' && !Array.isArray(byChild) ? byChild : null;
}

/** Resolve one bank child through assets.banks / assets.gbm / the bare map. */
function bankImage(/** @type {any} */ assets, /** @type {any} */ names, /** @type {any} */ child) {
  if (!assets || typeof assets !== 'object') return null;
  const list = Array.isArray(names) ? names : [names];
  for (const name of list) {
    if (typeof name !== 'string' || name.length === 0) continue;
    const hit = bankEntryImage(assets.banks?.[name], child)
      ?? bankEntryImage(assets.gbm?.[name], child)
      ?? bankEntryImage(assets[name], child);
    if (hit) return hit;
  }
  return null;
}

function anchoredBlitOp(/** @type {any} */ img, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ spec = {}) {
  const dims = imageDims(img);
  if (!dims || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const anchor = spec.anchor ?? 9;
  if (!Number.isInteger(anchor)) return null;
  const place = spec.gm === true ? gmAnchorTopLeft : applyAnchor;
  let ax;
  let ay;
  try {
    [ax, ay] = place(Math.round(x), Math.round(y), dims[0], dims[1], anchor);
  } catch {
    /* expected: anchor helpers throw on non-integer input guarded above */
    return null;
  }
  return opBlit(img, Math.round(ax), Math.round(ay), {
    alpha: alphaByte(spec.alpha ?? 255),
    flipH: spec.flipH === true,
    flipV: spec.flipV === true,
  });
}

/**
 * GM flip word -> plain mirror flags: 0x10/0/undefined plain, 8 H, 4 V,
 * 0x0c both; angle 180 toggles both axes. Returns null for flip words
 * or angles with no plain equivalent. `mirror` / mode 8 force H.
 */
function flipOf(/** @type {any} */ d) {
  let flipH = d.mirror === true || d.mode === 8;
  let flipV = false;
  const flip = d.flip;
  if (flip === 8 || flip === 0x0c) flipH = true;
  if (flip === 4 || flip === 0x0c) flipV = true;
  const known = flip === undefined || flip === null || flip === 0
    || flip === 0x10 || flip === 4 || flip === 8 || flip === 0x0c;
  if (!known) return null;
  if (d.flipH === true) flipH = true;
  if (d.flipV === true) flipV = true;
  const angle = d.angle ?? 0;
  if (angle === 180) return { flipH: !flipH, flipV: !flipV };
  if (angle !== 0) return null;
  return { flipH, flipV };
}

function hasBlend(/** @type {any} */ d) {
  return d.blend !== undefined && d.blend !== null && d.blend !== 0;
}

function plainScale(/** @type {any} */ d) {
  if (Array.isArray(d.scale)) return d.scale[0] === 100 && d.scale[1] === 100;
  if (d.scale === undefined || d.scale === null) return true;
  return d.scale === 100;
}

function emitAnchored(/** @type {any} */ ops, /** @type {any} */ skipped, /** @type {any} */ d, /** @type {any} */ img, /** @type {any} */ spec) {
  const op = anchoredBlitOp(img, d.x, d.y, spec);
  if (op) ops.push(op);
  else skipDraw(skipped, d);
}

/** gbm / image / icon draws: platform DM anchor, optional alpha + mirror. */
function pushGbmBlit(/** @type {any} */ ops, /** @type {any} */ skipped, /** @type {any} */ d, /** @type {any} */ assets) {
  const flip = flipOf(d);
  if (hasBlend(d) || !flip || !Number.isFinite(d.x) || !Number.isFinite(d.y)) {
    skipDraw(skipped, d);
    return;
  }
  const child = d.child ?? 0;
  let img = d.image && typeof d.image === 'object' ? d.image : null;
  if (!img) img = bankImage(assets, d.record ?? d.bank, child);
  if (!img && Array.isArray(assets?.cm)) img = assets.cm[child] ?? null;
  emitAnchored(ops, skipped, d, img, {
    anchor: d.anchor ?? 9,
    alpha: d.alpha255 ?? d.alpha ?? 255,
    flipH: flip.flipH,
    flipV: flip.flipV,
  });
}

const TITLE_GRA_BANK = 'i/IMG_TITLE_GRA';

/** Title bank short names -> manifest record names (title.js painter map). */
function titleBankNames(/** @type {any} */ bank) {
  if (bank === 'EA') return ['EA', 'i/IMG_EA'];
  if (bank === 'GRADE') return ['GRADE', 'i/IMG_GRADE_12'];
  if (bank === 'GAME_GRADE' || bank === 'VIOLENCE') return [bank, 'i/IMG_GAME_GRADE'];
  if (typeof bank === 'string' && bank.length > 0) return [bank, TITLE_GRA_BANK];
  return [TITLE_GRA_BANK];
}

/** Title gm-image draws: GM anchor table; blend/grey/scaled art is skipped. */
function pushGmImage(/** @type {any} */ ops, /** @type {any} */ skipped, /** @type {any} */ d, /** @type {any} */ assets) {
  const flip = flipOf(d);
  if (hasBlend(d) || (d.gray ?? 0) !== 0 || !plainScale(d) || !flip
    || !Number.isFinite(d.x) || !Number.isFinite(d.y)) {
    skipDraw(skipped, d);
    return;
  }
  let img = d.image && typeof d.image === 'object' ? d.image : null;
  if (!img) img = bankImage(assets, titleBankNames(d.bank), d.child ?? 0);
  emitAnchored(ops, skipped, d, img, {
    anchor: d.anchor ?? 9,
    gm: true,
    alpha: d.alpha255 ?? d.alpha ?? 255,
    flipH: flip.flipH,
    flipV: flip.flipV,
  });
}

function alignOf(/** @type {any} */ d) {
  if (d.align === 'center' || d.align === 'right' || d.align === 'left') return d.align;
  if (d.mode === 'center' || d.anchor === 1) return 'center';
  if (d.anchor === 2) return 'right';
  return 'left';
}

function pushTextDraw(/** @type {any} */ ops, /** @type {any} */ skipped, /** @type {any} */ d, /** @type {any} */ align) {
  const text = d.text ?? d.string;
  if ((typeof text !== 'string' && typeof text !== 'number')
    || !Number.isFinite(d.x) || !Number.isFinite(d.y)) {
    skipDraw(skipped, d);
    return;
  }
  ops.push(opTextLine(String(text), Math.round(d.x), Math.round(d.y), {
    color: d.color ?? d.fill ?? '#ffffff',
    align,
  }));
}

/* ------------------------------------------------------------ sprite frame */

/**
 * @param {any} container
 * @param {any} idx
 * @returns {any}
 */
function surfaceKid(container, idx) {
  if (Array.isArray(container?.children)) {
    const kid = container.children[idx];
    return kid && typeof kid === 'object' ? kid : null;
  }
  if (Array.isArray(container)) {
    const kid = container[idx];
    return kid && typeof kid === 'object' ? kid : null;
  }
  return null;
}

function surfaceFromChildren(/** @type {any} */ children, /** @type {any} */ part) {
  if (!children || typeof children !== 'object') return null;
  if (!Array.isArray(children)) {
    const hit = children[part.child] ?? children[part.imageSlot ?? part.image];
    return hit && typeof hit === 'object' && !Array.isArray(hit) ? hit : null;
  }
  const direct = children[part.child];
  if (direct && typeof direct === 'object') {
    const kid = surfaceKid(direct, part.child);
    if (kid) return kid;
    if (!Array.isArray(direct.children) && !Array.isArray(direct)) return direct;
  }
  const slot = children[part.imageSlot ?? part.image];
  if (slot && typeof slot === 'object') {
    if (Array.isArray(slot.children)) return slot.children[part.child] ?? null;
    if (Array.isArray(slot)) return slot[part.child] ?? null;
  }
  return null;
}

function partSurface(/** @type {any} */ part, /** @type {any} */ children) {
  const direct = [part.surface, part.img, part.image, part.surfaceImage]
    .find((/** @type {any} */ v) => v && typeof v === 'object' && !Array.isArray(v));
  if (direct) return direct;
  const fromChildren = surfaceFromChildren(children, part);
  if (fromChildren) return fromChildren;
  const container = part.container;
  const kids = Array.isArray(container) ? container : container?.children;
  if (Array.isArray(kids) && hasSurfaceMark(kids[part.child])) return kids[part.child];
  if (hasSurfaceMark(part.childRecord)) return part.childRecord;
  return null;
}

function spritePartToBlit(/** @type {any} */ part, /** @type {any} */ children, /** @type {any} */ opts) {
  const x = part.left ?? part.x;
  const y = part.top ?? part.y;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const img = partSurface(part, children);
  if (!img) return null;
  const mirror = part.op === 'drawImageMirror' || part.mirror === true;
  const flipV = part.flipV === true || (mirror && part.mode === 4);
  const flipH = part.flipH === true || (mirror && part.mode !== 4);
  return opBlit(img, Math.round(x), Math.round(y), {
    flipH,
    flipV,
    alpha: alphaByte(part.alpha255 ?? part.alpha ?? opts?.alpha ?? 255),
  });
}

/**
 * One drawSpriteCell3 frame -> plain opBlit ops. drawImageMirror mode 4
 * is the vertical mirror (flipV), any other mirror mode is horizontal
 * (flipH), matching sprite.js NARROW_OPS; drawEffect parts need the
 * wide rasterizer and are reported in `wideParts` instead of ops.
 * `children` is the surface array indexed like the title painter's
 * spriteImages (part.child), or a container array indexed by slot.
 * Unresolved parts (no surface or position) emit nothing.
 */
export function spriteFrameToDrawList(/** @type {any} */ frame, /** @type {any} */ children, /** @type {any} */ opts = {}) {
  const surfaces = children ?? opts?.images ?? opts?.children ?? opts?.surfaces ?? null;
  const parts = Array.isArray(frame) ? frame : (Array.isArray(frame?.parts) ? frame.parts : []);
  const /** @type {any} */ ops = [];
  const /** @type {any} */ wideParts = [];
  for (const part of parts) {
    if (!part || typeof part !== 'object') continue;
    if (part.op === 'drawEffect' || part.wide === true) {
      wideParts.push(part);
      continue;
    }
    const op = spritePartToBlit(part, surfaces, opts);
    if (op) ops.push(op);
  }
  return Object.freeze({
    schema: ROP3_DRAW_LIST_SCHEMA,
    ops: Object.freeze(ops),
    wideParts: Object.freeze(wideParts),
  });
}

/* ------------------------------------------- shell draws (title / menu) */

function spriteAssetsFor(/** @type {any} */ assets, /** @type {any} */ key) {
  const rec = assets?.sprites?.[key] ?? assets?.sprites?.[`s/SPR_${key}`] ?? null;
  const images = assets?.spriteImages?.[key] ?? assets?.spriteImages?.[`s/SPR_${key}`]
    ?? assets?.spriteImage?.[key] ?? null;
  return { rec, images };
}

function pushSpriteDraw(/** @type {any} */ ops, /** @type {any} */ skipped, /** @type {any} */ d, /** @type {any} */ assets) {
  const { rec, images } = spriteAssetsFor(assets, d.sprite);
  if (!rec || !Array.isArray(images) || images.length === 0) {
    skipDraw(skipped, d);
    return;
  }
  let frame;
  try {
    const /** @type {any} */ containers = [{
      children: images.map((/** @type {any} */ c) => ({ width: c?.width ?? c?.w, height: c?.height ?? c?.h })),
    }];
    frame = drawSpriteCell3(rec, containers, {
      action: d.action ?? 0, dir: d.dir ?? 0, cell: d.cell ?? 0,
      x: d.x ?? 0, y: d.y ?? 0, flags: d.flags, firstFrame: false,
    });
  } catch {
    /* expected: malformed sprite records degrade to a skipped draw */
    skipDraw(skipped, d);
    return;
  }
  if (!frame || frame.skipped === true) {
    skipDraw(skipped, d);
    return;
  }
  const translated = spriteFrameToDrawList(frame, images);
  ops.push(...translated.ops);
  for (const wide of translated.wideParts) skipDraw(skipped, wide);
}

/** Draw kinds shared by the title and native main-menu plans. */
function pushShellDraw(/** @type {any} */ ops, /** @type {any} */ skipped, /** @type {any} */ d, /** @type {any} */ assets) {
  switch (d.kind) {
    case 'clear':
    case 'rect':
    case 'fill':
    case 'alpha-rect':
      pushRectFill(ops, skipped, d);
      return true;
    case 'sprite':
      pushSpriteDraw(ops, skipped, d, assets);
      return true;
    case 'gm-image':
      pushGmImage(ops, skipped, d, assets);
      return true;
    case 'gbm':
    case 'image':
    case 'icon':
      pushGbmBlit(ops, skipped, d, assets);
      return true;
    case 'text-outline':
      pushTextDraw(ops, skipped, d, d.mode === 1 ? 'center' : 'left');
      return true;
    case 'text':
      pushTextDraw(ops, skipped, d, alignOf(d));
      return true;
    case 'line':
      pushLineDraw(ops, skipped, d);
      return true;
    case 'udgra':
      for (const sub of describeRoP3TitleUDGra()) pushShellDraw(ops, skipped, sub, assets);
      return true;
    default:
      return false;
  }
}

/**
 * Frozen title plans (describeRoP3TitleDraw: clear / sprite /
 * text-outline / gm-image, plus the UDGra gm-image + bar expansion)
 * or a bare UDGra draw array -> draw-list.
 */
export function titlePlanToDrawList(/** @type {any} */ plan, /** @type {any} */ assets = {}) {
  const /** @type {any} */ ops = [];
  const /** @type {any} */ skipped = [];
  for (const d of drawsOf(plan)) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) {
      skipDraw(skipped, d);
      continue;
    }
    if (!pushShellDraw(ops, skipped, d, assets)) skipDraw(skipped, d);
  }
  return makeDrawList(ops, skipped);
}

/* ------------------------------------------------------------- main menu */

/** Legacy mm-row: row art is i/MGR_MM child order+4 at anchor 0x11. */
function pushMmRow(/** @type {any} */ ops, /** @type {any} */ skipped, /** @type {any} */ d, /** @type {any} */ assets) {
  const child = Number.isInteger(d.order) ? d.order + 4 : (d.child ?? 0);
  const img = bankImage(assets, [d.record, 'i/MGR_MM'], child);
  const anchorX = Number.isFinite(d.x) && Number.isFinite(d.w)
    ? d.x + (Math.trunc(d.w) >> 1)
    : d.x;
  const op = anchoredBlitOp(img, anchorX, d.y, {
    anchor: 0x11,
    alpha: Number.isFinite(d.alphaPct) ? pctToAlphaByte(d.alphaPct) : 255,
  });
  if (op) ops.push(op);
  else skipDraw(skipped, d);
}

/**
 * Native main-menu plans (describeRoP3MainMenuNative: clear / sprite /
 * udgra / gbm) and legacy plans (describeRoP3MainMenuDraw: menu-bg
 * host marker + mm-row rects) -> draw-list.
 */
export function mainMenuPlanToDrawList(/** @type {any} */ plan, /** @type {any} */ assets = {}) {
  const /** @type {any} */ ops = [];
  const /** @type {any} */ skipped = [];
  for (const d of drawsOf(plan)) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) {
      skipDraw(skipped, d);
      continue;
    }
    if (d.kind === 'mm-row') {
      pushMmRow(ops, skipped, d, assets);
      continue;
    }
    if (!pushShellDraw(ops, skipped, d, assets)) skipDraw(skipped, d);
  }
  return makeDrawList(ops, skipped);
}

/* -------------------------------------------------------------------- HUD */

/**
 * HUD band plans (describeHudBandDraw: suppressed flag, or ops of
 * gbm / gbmEffect / outlineText) -> draw-list. A suppressed plan
 * yields an empty list; gbmEffect mode 8 / mirror is the H-mirror
 * half of the 0x16 frame pair, anchored like the hud painter.
 */
export function hudBandToDrawList(/** @type {any} */ plan, /** @type {any} */ assets = {}) {
  const /** @type {any} */ ops = [];
  const /** @type {any} */ skipped = [];
  if (plan && typeof plan === 'object' && !Array.isArray(plan) && plan.suppressed === true) {
    return makeDrawList(ops, skipped);
  }
  for (const d of drawsOf(plan)) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) {
      skipDraw(skipped, d);
      continue;
    }
    switch (d.kind) {
      case 'gbm':
      case 'gbmEffect':
        pushGbmBlit(ops, skipped, d, assets);
        break;
      case 'outlineText':
        pushTextDraw(ops, skipped, d, 'left');
        break;
      case 'centerText':
        pushTextDraw(ops, skipped, d, 'center');
        break;
      case 'text':
        pushTextDraw(ops, skipped, d, alignOf(d));
        break;
      case 'gm-image':
        pushGmImage(ops, skipped, d, assets);
        break;
      default:
        skipDraw(skipped, d);
    }
  }
  return makeDrawList(ops, skipped);
}

/* -------------------------------------------------------------- timer HUD */

function firstImageField(/** @type {any} */ assets, /** @type {any} */ keys) {
  for (const key of keys) {
    const value = assets?.[key];
    if (value && typeof value === 'object') return value;
  }
  return null;
}

function timerBankList(/** @type {any} */ plan, /** @type {any} */ assets) {
  const record = plan.plate?.record ?? plan.glyphs?.[0]?.record ?? 'i/MGR_TIMER';
  let entry = null;
  for (const source of [assets?.banks, assets?.gbm, assets]) {
    if (source && source[record]) {
      entry = source[record];
      break;
    }
  }
  if (!entry && Array.isArray(assets)) entry = assets;
  return Array.isArray(entry) ? entry : (looksLikeImage(entry) ? [entry] : []);
}

function timerBankImages(/** @type {any} */ plan, /** @type {any} */ assets) {
  const list = timerBankList(plan, assets);
  const plateChild = plan.plate?.child ?? 0;
  const stripChild = plan.glyphs?.[0]?.child ?? 1;
  let strip = firstImageField(assets, ['stripImage', 'strip']) ?? list[stripChild] ?? null;
  if (!strip && list.length === 1) strip = list[0];
  if (!strip && looksLikeImage(assets)) strip = assets;
  return {
    plate: firstImageField(assets, ['plateImage', 'plate']) ?? list[plateChild] ?? null,
    strip,
  };
}

function pushTimerPlate(/** @type {any} */ ops, /** @type {any} */ skipped, /** @type {any} */ plan, /** @type {any} */ plateImg) {
  const plate = plan.plate;
  if (!plate || typeof plate !== 'object') return;
  if (!plateImg) {
    skipDraw(skipped, plate);
    return;
  }
  const passes = Array.isArray(plate.passes) && plate.passes.length > 0
    ? plate.passes
    : [{ mode: 0x10, code: plate.code ?? plate.anchor ?? 0x21 }];
  for (const pass of passes) {
    const isObj = pass && typeof pass === 'object';
    const mode = isObj && Number.isFinite(pass.mode) ? pass.mode : 0x10;
    const op = anchoredBlitOp(plateImg, plate.x, plate.y, {
      anchor: (isObj ? (pass.code ?? pass.anchor) : undefined) ?? 9,
      alpha: plate.alpha255 ?? 255,
      flipH: (mode & 8) !== 0,
    });
    if (op) ops.push(op);
    else skipDraw(skipped, plate);
  }
}

function pushTimerGlyphs(/** @type {any} */ ops, /** @type {any} */ skipped, /** @type {any} */ plan, /** @type {any} */ stripImg) {
  const glyphs = Array.isArray(plan.glyphs) ? plan.glyphs : [];
  for (const g of glyphs) {
    if (!g || typeof g !== 'object') continue;
    const sx = g.cropX ?? g.srcX ?? g.sx
      ?? (Number.isFinite(g.cell) && Number.isFinite(plan.cellWidth) ? g.cell * plan.cellWidth : NaN);
    if (!stripImg || !Number.isFinite(sx) || !Number.isFinite(g.x) || !Number.isFinite(g.y)
      || !Number.isFinite(g.w) || !Number.isFinite(g.h)) {
      skipDraw(skipped, g);
      continue;
    }
    ops.push(opBlit(stripImg, Math.round(g.x), Math.round(g.y), {
      sx: Math.round(sx),
      sy: Math.round(g.cropY ?? g.sy ?? 0),
      sw: Math.round(g.w),
      sh: Math.round(g.h),
      alpha: alphaByte(g.alpha255 ?? 255),
    }));
  }
}

/** Bare cell array ({srcX,x,y,w,h}) + a strip image in assets. */
function pushTimerCells(/** @type {any} */ ops, /** @type {any} */ skipped, /** @type {any} */ cells, /** @type {any} */ assets) {
  let strip = assets?.stripImage ?? assets?.strip ?? assets?.image ?? null;
  if (!strip && looksLikeImage(assets)) strip = assets;
  if (!strip) strip = bankImage(assets, ['i/MGR_TIMER', 'MGR_TIMER', 'TIMER'], 1);
  for (const cell of cells) {
    if (!cell || typeof cell !== 'object') continue;
    const sx = cell.srcX ?? cell.cropX ?? cell.sx ?? 0;
    if (!strip || !Number.isFinite(sx) || !Number.isFinite(cell.x) || !Number.isFinite(cell.y)
      || !Number.isFinite(cell.w) || !Number.isFinite(cell.h)) {
      skipDraw(skipped, cell);
      continue;
    }
    ops.push(opBlit(strip, Math.round(cell.x), Math.round(cell.y), {
      sx: Math.round(sx),
      sy: 0,
      sw: Math.round(cell.w),
      sh: Math.round(cell.h),
      alpha: alphaByte(cell.alpha255 ?? 255),
    }));
  }
}

/**
 * Timer HUD plans (planRoP3TimerHud: plate pass pair + 8 strip glyphs
 * cropped at cropX) -> draw-list. Invisible/suppressed plans yield an
 * empty list. A bare cell array also translates.
 */
export function timerHudToDrawList(/** @type {any} */ plan, /** @type {any} */ assets = {}) {
  const /** @type {any} */ ops = [];
  const /** @type {any} */ skipped = [];
  if (Array.isArray(plan)) {
    pushTimerCells(ops, skipped, plan, assets);
    return makeDrawList(ops, skipped);
  }
  if (plan && typeof plan === 'object' && plan.visible !== false && plan.suppressed !== true) {
    const hasCells = Boolean(plan.plate) || Array.isArray(plan.glyphs);
    if (hasCells) {
      const { plate, strip } = timerBankImages(plan, assets);
      pushTimerPlate(ops, skipped, plan, plate);
      pushTimerGlyphs(ops, skipped, plan, strip);
    }
  }
  return makeDrawList(ops, skipped);
}

/* ------------------------------------------------------------ mission pop */

function missionOpsOf(/** @type {any} */ input, /** @type {any} */ assets) {
  if (Array.isArray(input)) return input;
  if (input && typeof input === 'object') {
    if (Array.isArray(input.ops)) return input.ops;
    if (Array.isArray(input.draws)) return input.draws;
    if (!input.kind && Number.isFinite(input.x) && Number.isFinite(input.y) && 'alpha' in input) {
      return describeRoP3MissionPopDraw(input, { policy: assets?.policy ?? null });
    }
    if (input.kind) return [input];
  }
  return [];
}

function pushMissionText(/** @type {any} */ ops, /** @type {any} */ skipped, /** @type {any} */ d, /** @type {any} */ assets) {
  let text = typeof d.text === 'string' ? d.text : null;
  if (text === null && typeof assets?.text === 'function') {
    const resolved = assets.text(d);
    text = typeof resolved === 'string' ? resolved : null;
  }
  if (text === null || text.length === 0 || !Number.isFinite(d.x) || !Number.isFinite(d.y)) {
    skipDraw(skipped, d);
    return;
  }
  // Both mission-pop text roles are right-aligned natively (anchor 2);
  // the IR textLine carries no alpha, so alphaByte/alpha255 are dropped.
  ops.push(opTextLine(text, Math.round(d.x), Math.round(d.y), {
    color: d.color ?? '#ffffff',
    align: 'right',
  }));
}

function pushMissionFillAlpha(/** @type {any} */ ops, /** @type {any} */ skipped, /** @type {any} */ d) {
  if (!rectFinite(d)) {
    skipDraw(skipped, d);
    return;
  }
  const pct = d.pct ?? d.alphaPct ?? 100;
  ops.push(opFillAlphaRect(
    Math.round(d.x), Math.round(d.y), Math.round(d.w), Math.round(d.h),
    pctToAlphaByte(pct), rgbChannels(d.color ?? '#000000'),
  ));
}

/** Mode-3 multiply fills have no plain IR op; mode 0 degrades to alpha. */
function pushMissionBlendFill(/** @type {any} */ ops, /** @type {any} */ skipped, /** @type {any} */ d) {
  if ((d.mode ?? 0) !== 0 || !rectFinite(d)) {
    skipDraw(skipped, d);
    return;
  }
  ops.push(opFillAlphaRect(
    Math.round(d.x), Math.round(d.y), Math.round(d.w), Math.round(d.h),
    alphaByte(d.alpha ?? 255), rgbChannels(d.color ?? '#000000'),
  ));
}

/**
 * Mission-pop op lists (describeRoP3MissionPopDraw: gbm / fillAlpha /
 * fillBlendAlpha / text) -> draw-list. Text strings resolve through
 * assets.text(op) like the missionpop painter; unresolved text and
 * blend fills land in `skipped`.
 */
export function missionPopToDrawList(/** @type {any} */ ops, /** @type {any} */ assets = {}) {
  const /** @type {any} */ out = [];
  const /** @type {any} */ skipped = [];
  for (const d of missionOpsOf(ops, assets)) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) {
      skipDraw(skipped, d);
      continue;
    }
    switch (d.kind) {
      case 'gbm':
        pushGbmBlit(out, skipped, d, assets);
        break;
      case 'fillAlpha':
        pushMissionFillAlpha(out, skipped, d);
        break;
      case 'fillBlendAlpha':
      case 'fillBlend':
        pushMissionBlendFill(out, skipped, d);
        break;
      case 'text':
        pushMissionText(out, skipped, d, assets);
        break;
      case 'rect':
      case 'fill':
      case 'clear':
      case 'alpha-rect':
        pushRectFill(out, skipped, d);
        break;
      default:
        skipDraw(skipped, d);
    }
  }
  return makeDrawList(out, skipped);
}
