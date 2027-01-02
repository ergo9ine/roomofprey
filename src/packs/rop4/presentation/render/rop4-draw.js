// @ts-check
/**
 * Pack-4 RGB565 direct drawing leaves: pure-JS equivalents of the legacy
 * Pack-4 painters (op-painter, event presenter, minigame, dialogue paint,
 * native font runs, timer HUD, gameover roll, QuickSave popup, debug
 * geometry, RGBA overlay interop) over an RGB565 framebuffer. No host
 * rendering calls anywhere in this module: every leaf writes 565 words
 * through the shared Pack-4 primitives (`prim565.js`) and the `ui565.js`
 * blitter, so pixels match the legacy painters word for word.
 *
 * Targets: a `Rop4Fb565` (`asSurface4()` / `asUiFb565()` / `markDirty()`),
 * a `ui565.js` `Fb565` (`width` / `height` / `data`), or a plain
 * `{ w, h, px }` surface. All leaves are pure functions of their inputs
 * plus the target words; text leaves need an MX font (explicit or the
 * installed native one).
 */
import { Fb565 as UiFb565 } from './ui565.js';
import {
  pack565v4, fillRectAlpha4, fillRectColor4, fillRectBlend4, procPixelBlending4,
} from './prim565.js';
import { drawSDKString } from './e-font.js';
import { paintOps565, createCp949Encoder } from './mx-text.js';
import {
  ROP4_LCD, DIALOGUE_BAR_OPS, DIALOGUE_UI_COMP0, openDialogueBox,
} from './dialogue-painter.js';
import { talkPlacement } from '../../domain/textbox.js';
import { getNativeMxFont, rop4InkWord } from './native-font.js';
import { ROP4_DIALOGUE_BODY_PITCH } from './dialogue.js';
import { ROP4_TIMER_HUD } from './timer-hud.js';
import { rop4WideBox, rop4ScaledExtent } from './wide-anchor.js';
import { effectTransform } from './ui-gfx.js';
import { expandStagedChild } from './images.js';

const UP5 = new Uint8Array(32);
for (let i = 0; i < 32; i += 1) UP5[i] = (i << 3) | (i >> 2);
const UP6 = new Uint8Array(64);
for (let i = 0; i < 64; i += 1) UP6[i] = (i << 2) | (i >> 4);

const HEX_NIBBLE = new Int8Array(128).fill(-1);
for (let i = 0; i < 10; i += 1) HEX_NIBBLE[48 + i] = i;
for (let i = 0; i < 6; i += 1) { HEX_NIBBLE[65 + i] = 10 + i; HEX_NIBBLE[97 + i] = 10 + i; }

/**
 * @param {any} hex
 * @returns {any}
 */
function hexToBytes(hex) {
  const n = hex.length >> 1;
  const out = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i += 1, p += 2) {
    const hi = hex.charCodeAt(p);
    const lo = hex.charCodeAt(p + 1);
    out[i] = ((hi < 128 ? HEX_NIBBLE[hi] : 0) << 4) | (lo < 128 ? HEX_NIBBLE[lo] : 0);
  }
  return out;
}

/** The UTF-16LE stored bytes of a text-bank SDKString (flag byte 0: 16-bit characters) as a JS string. */
/**
 * @param {any} hex
 * @returns {any}
 */
function utf16le(hex) {
  let out = '';
  for (let i = 0; i + 3 < hex.length + 1; i += 4) {
    const b0 = (HEX_NIBBLE[hex.charCodeAt(i)] << 4) | HEX_NIBBLE[hex.charCodeAt(i + 1)];
    const b1 = (HEX_NIBBLE[hex.charCodeAt(i + 2)] << 4) | HEX_NIBBLE[hex.charCodeAt(i + 3)];
    out += String.fromCharCode(b0 | (b1 << 8));
  }
  return out;
}

const MAX_TEXT_CACHE = 512;
const rawHexCache = new Map();
const encoderCache = new WeakMap();
const wideCaches = new WeakMap();

/**
 * @param {any} hex
 * @returns {any}
 */
function cachedHexDecode(hex) {
  let bytes = rawHexCache.get(hex);
  if (!bytes) {
    bytes = hexToBytes(hex);
    if (rawHexCache.size >= MAX_TEXT_CACHE) rawHexCache.clear();
    rawHexCache.set(hex, bytes);
  }
  return bytes;
}

/**
 * @param {any} font
 * @returns {any}
 */
function encoderFor(font) {
  if (!font) throw new Error('rop4-draw: native MX font not installed (call setNativeMxFont or pass opts.font)');
  let enc = encoderCache.get(font);
  if (!enc) {
    enc = createCp949Encoder(font);
    encoderCache.set(font, enc);
  }
  return enc;
}

/**
 * @param {any} font
 * @returns {any}
 */
function wideCacheFor(font) {
  let cache = wideCaches.get(font);
  if (!cache) {
    cache = new Map();
    wideCaches.set(font, cache);
  }
  return cache;
}

/**
 * @param {any} font
 * @param {any} hex
 * @param {any} start
 * @param {any} end
 * @returns {any}
 */
function wideOpFor(font, hex, start, end) {
  const key = `${hex}|${start}|${end}`;
  const cache = wideCacheFor(font);
  let hit = cache.get(key);
  if (!hit) {
    const encode = encoderFor(font);
    const units = utf16le(hex);
    hit = {
      bytes: encode(units),
      start: encode(units.slice(0, start)).length,
      end: encode(units.slice(0, end)).length,
    };
    if (cache.size >= MAX_TEXT_CACHE) cache.clear();
    cache.set(key, hit);
  }
  return hit;
}

/**
 * @param {any} font
 * @returns {any}
 */
function builtinWideOp(font) {
  return /** @param {any} hex @param {any} start @param {any} end @returns {any} */ (hex, start, end) => wideOpFor(font, hex, start, end);
}

/* ------------------------- target normalization ------------------------- */

const noop = () => {};

/**
 * @param {any} src
 * @returns {any}
 */
function dirtyOf(src) {
  return typeof src?.markDirty === 'function' ? () => src.markDirty() : noop;
}

/**
 * @param {any} t
 * @returns {any}
 */
function finishTarget(t) {
  if (!Number.isInteger(t.w) || !Number.isInteger(t.h) || t.w <= 0 || t.h <= 0) {
    throw new RangeError(`rop4-draw: framebuffer dims ${t.w}x${t.h} are not live`);
  }
  if (!(t.px instanceof Uint16Array) || t.px.length < t.w * t.h) {
    throw new RangeError('rop4-draw: framebuffer words must be a Uint16Array of w*h');
  }
  if (typeof t.markDirty !== 'function') t.markDirty = noop;
  return t;
}

/**
 * @param {any} src
 * @returns {any}
 */
function targetFromRop4(src) {
  const surf = src.asSurface4();
  const w = surf?.w ?? src.width ?? src.w;
  const h = surf?.h ?? src.height ?? src.h;
  const px = surf?.px ?? src.px ?? src.words ?? src.data;
  const uiFb = typeof src.asUiFb565 === 'function' ? src.asUiFb565() : null;
  return finishTarget({ w, h, px, surf: surf ?? { w, h, px }, uiFb, markDirty: dirtyOf(src) });
}

/**
 * @param {any} src
 * @returns {any}
 */
function targetFromUi(src) {
  const w = src.width;
  const h = src.height;
  const px = src.data;
  return finishTarget({ w, h, px, surf: { w, h, px }, uiFb: src, markDirty: dirtyOf(src) });
}

/**
 * @param {any} src
 * @returns {any}
 */
function targetFromPlain(src) {
  const w = src.w;
  const h = src.h;
  const px = src.px ?? src.words ?? src.data;
  if (!(px instanceof Uint16Array)) {
    throw new RangeError('rop4-draw: plain target needs a Uint16Array px (or words/data)');
  }
  const uiFb = new UiFb565(w, h, px);
  return finishTarget({ w, h, px, surf: { w, h, px }, uiFb, markDirty: dirtyOf(src) });
}

/**
 * @param {any} fb
 * @returns {any}
 */
function normalizeTarget(fb) {
  if (!fb || typeof fb !== 'object') throw new TypeError('rop4-draw: framebuffer target required');
  if (typeof fb.asSurface4 === 'function') return targetFromRop4(fb);
  if (fb.data instanceof Uint16Array && Number.isInteger(fb.width)) return targetFromUi(fb);
  if (Number.isInteger(fb.w) || fb.px instanceof Uint16Array) return targetFromPlain(fb);
  throw new TypeError('rop4-draw: unsupported target (want Rop4Fb565, ui565 Fb565, or {w,h,px})');
}

/**
 * @param {any} raster
 * @param {any} what
 * @returns {any}
 */
function validateRgbaRaster(raster, what) {
  if (!raster || typeof raster !== 'object') throw new TypeError(`rop4-draw: ${what} raster {w,h,rgba} required`);
  if (!Number.isInteger(raster.w) || !Number.isInteger(raster.h) || raster.w <= 0 || raster.h <= 0) {
    throw new RangeError(`rop4-draw: ${what} raster bad dims ${raster.w}x${raster.h}`);
  }
  if (!(raster.rgba instanceof Uint8Array) && !(raster.rgba instanceof Uint8ClampedArray)) {
    throw new TypeError(`rop4-draw: ${what} rgba must be a Uint8ClampedArray or Uint8Array`);
  }
  if (raster.rgba.length < raster.w * raster.h * 4) {
    throw new RangeError(`rop4-draw: ${what} rgba holds ${raster.rgba.length} bytes, want >= ${raster.w * raster.h * 4}`);
  }
  return raster;
}

/**
 * @param {any} img
 * @param {any} what
 * @returns {any}
 */
function validateImage565(img, what) {
  if (!img || typeof img !== 'object') throw new TypeError(`rop4-draw: ${what} image {w,h,words,opaque} required`);
  if (!Number.isInteger(img.w) || !Number.isInteger(img.h) || img.w <= 0 || img.h <= 0) {
    throw new RangeError(`rop4-draw: ${what} image bad dims ${img.w}x${img.h}`);
  }
  if (!(img.words instanceof Uint16Array) || img.words.length < img.w * img.h) {
    throw new RangeError(`rop4-draw: ${what} words must hold w*h RGB565 words`);
  }
  if (!(img.opaque instanceof Uint8Array) && !(img.opaque instanceof Uint8ClampedArray)) {
    throw new RangeError(`rop4-draw: ${what} opaque must hold w*h flags`);
  }
  if (img.opaque.length < img.w * img.h) {
    throw new RangeError(`rop4-draw: ${what} opaque must hold w*h flags`);
  }
  return img;
}

/* ------------------------------ gfx ops ------------------------------ */

/**
 * @param {any} kind
 * @returns {any}
 */
function isRegionKind(kind) {
  return kind === 'region' || kind === 'region2' || kind === 'rot' || kind === 'rot2';
}

/**
 * @param {any} uiFb
 * @param {any} img
 * @param {any} op
 * @returns {any}
 */
function regionDispatch(uiFb, img, op) {
  if (op.op === 'region') {
    uiFb.drawRegion(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.anchor);
    return;
  }
  if (op.op === 'region2') {
    uiFb.drawRegionScaled(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.pctW, op.pctH, op.anchor);
    return;
  }
  if (op.op === 'rot') {
    uiFb.drawRegionRotate(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.anchor);
    return;
  }
  uiFb.drawRegionRotateScaled(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.pctW, op.pctH, op.anchor);
}

/**
 * @param {any} t
 * @param {any} op
 * @param {any} imageOf
 * @returns {any}
 */
function paintRegionOp(t, op, imageOf) {
  if (typeof imageOf !== 'function') {
    throw new TypeError('rop4-draw: opts.imageOf(rec, child) required for region ops');
  }
  const uiFb = t.uiFb;
  uiFb.alpha = op.alpha;
  uiFb.blendMode = op.mode;
  try {
    regionDispatch(uiFb, imageOf(op.rec, op.child), op);
  } finally {
    uiFb.alpha = 0xff;
    uiFb.blendMode = 0;
  }
}

/**
 * @param {any} t
 * @param {any} op
 * @returns {any}
 */
function execFillOp(t, op) {
  if (op.op === 'fill') {
    fillRectColor4(t.surf, op.x, op.y, op.w, op.h, (op.rgb | 0xff000000) >>> 0);
    return true;
  }
  if (op.op === 'fillA') {
    fillRectAlpha4(t.surf, op.x, op.y, op.w, op.h, op.argb);
    return true;
  }
  if (op.op === 'fillBlend') {
    fillRectBlend4(t.surf, op.x, op.y, op.w, op.h, op.mode, op.argb);
    return true;
  }
  return false;
}

/**
 * @param {any} op
 * @param {any} sb
 * @param {any} b3
 * @param {any} pauseCount
 * @returns {any}
 */
function activePauseFor(op, sb, b3, pauseCount) {
  return (pauseCount > 0 && op.alpha === undefined && sb === 0 && b3 === 1) ? pauseCount : 0;
}

/**
 * @param {any} op
 * @param {any} start
 * @param {any} end
 * @param {any} env
 * @returns {any}
 */
function textEncoding(op, start, end, env) {
  if (op.enc === 0) {
    const encoded = env.encodeWideOp(op.hex, start, end);
    return { bytes: encoded.bytes, start: encoded.start, end: encoded.end };
  }
  return { bytes: env.decodeRawHex(op.hex), start, end };
}

/**
 * @param {any} t
 * @param {any} op
 * @param {any} env
 * @param {any} enc
 * @param {any} f
 * @returns {any}
 */
function paintTextBytes(t, op, env, enc, f) {
  const pauseCount = activePauseFor(op, f.sb, f.b3, env.pauseCount);
  const d = drawSDKString(enc.bytes, {
    x: op.x, y: op.y, width: op.w, start: enc.start, end: enc.end, mode: f.mode,
    fcolor: f.fcolor, bcolor: f.bcolor, sb: f.sb, fp: f.fp, b3: f.b3,
    pauseCount, wide16: op.enc === 0, mx: { mode: 0, fore: f.fcolor, bold: f.bcolor },
  });
  return paintOps565(t.px, t.w, t.h, env.font, enc.bytes, d.ops, null, op.alpha ?? 0xff);
}

/**
 * @param {any} t
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function paintTextOp(t, op, env) {
  const [start0, , end0, mode, fcolor, bcolor, sb, fp, b3] = op.args;
  const enc = textEncoding(op, start0, end0, env);
  const fields = { mode, fcolor, bcolor, sb, fp, b3 };
  return paintTextBytes(t, op, env, enc, fields);
}

/**
 * @param {any} t
 * @param {any} op
 * @param {any} env
 * @returns {any}
 */
function execTextOp(t, op, env) {
  if (op.op !== 'text' || !env.font) return false;
  paintTextOp(t, op, env);
  return true;
}

/**
 * @param {any} t
 * @param {any} op
 * @param {any} env
 * @param {any} imageOf
 * @returns {any}
 */
function paintGfxOp(t, op, env, imageOf) {
  if (isRegionKind(op.op)) {
    paintRegionOp(t, op, imageOf);
    return 'region';
  }
  if (execFillOp(t, op)) return 'fill';
  if (execTextOp(t, op, env)) return 'text';
  return null;
}

/**
 * Paint a normalized Pack-4 gfx op list (`uigfx.js` records) into `fb`.
 * `opts`: `{ imageOf, font = null, pauseCount = 0, decodeRawHex = null, encodeWideOp = null }`;
 * omitted text encoders fall back to the cached built-ins mirroring
 * `op-painter.js`. Marks the target dirty once when `ops` is non-empty.
 */
/**
* @param {any} fb
* @param {any} ops
* @param {any} opts
* @returns {any}
*/
export function paintRop4GfxOps565(fb, ops, opts = {}) {
  if (!Array.isArray(ops)) throw new TypeError('rop4-draw: ops must be an array');
  const t = normalizeTarget(fb);
  const o = opts ?? {};
  const env = {
    font: o.font ?? null,
    pauseCount: o.pauseCount ?? 0,
    decodeRawHex: o.decodeRawHex ?? cachedHexDecode,
    encodeWideOp: o.encodeWideOp ?? builtinWideOp(o.font ?? null),
  };
  let opsExecuted = 0;
  let regionOps = 0;
  let fillOps = 0;
  let textOps = 0;
  for (const op of ops) {
    opsExecuted += 1;
    const kind = paintGfxOp(t, op, env, o.imageOf ?? null);
    if (kind === 'region') regionOps += 1;
    else if (kind === 'fill') fillOps += 1;
    else if (kind === 'text') textOps += 1;
  }
  if (ops.length > 0) t.markDirty();
  return { opsExecuted, regionOps, fillOps, textOps };
}

/* --------------------------- keyed blits --------------------------- */

/**
 * @param {any} t
 * @param {any} raster
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
function blitRgbaCore(t, raster, x, y) {
  const ox = Math.trunc(x);
  const oy = Math.trunc(y);
  const dstX0 = Math.max(0, ox);
  const dstY0 = Math.max(0, oy);
  const dstX1 = Math.min(t.w, ox + raster.w);
  const dstY1 = Math.min(t.h, oy + raster.h);
  let painted = 0;
  for (let dy = dstY0; dy < dstY1; dy += 1) {
    const sy = dy - oy;
    for (let dx = dstX0; dx < dstX1; dx += 1) {
      const s = (sy * raster.w + (dx - ox)) * 4;
      if (raster.rgba[s + 3] === 0) continue;
      t.px[dy * t.w + dx] = pack565v4(raster.rgba[s], raster.rgba[s + 1], raster.rgba[s + 2]);
      painted += 1;
    }
  }
  return painted;
}

/**
 * Blit an RGBA raster `{ w, h, rgba }` keyed on alpha 0 (black stays
 * opaque), clipped to the framebuffer. Returns the painted pixel count.
 */
/**
* @param {any} fb
* @param {any} raster
* @param {any} x
* @param {any} y
* @returns {any}
*/
export function blitRgbaKeyedTo565(fb, raster, x, y) {
  validateRgbaRaster(raster, 'rop4-draw blitRgba');
  const t = normalizeTarget(fb);
  const painted = blitRgbaCore(t, raster, x, y);
  if (painted > 0) t.markDirty();
  return painted;
}

/**
 * @param {any} t
 * @param {any} img
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
function blitImageCore(t, img, x, y) {
  const ox = Math.trunc(x);
  const oy = Math.trunc(y);
  const dstX0 = Math.max(0, ox);
  const dstY0 = Math.max(0, oy);
  const dstX1 = Math.min(t.w, ox + img.w);
  const dstY1 = Math.min(t.h, oy + img.h);
  let painted = 0;
  for (let dy = dstY0; dy < dstY1; dy += 1) {
    const sy = dy - oy;
    for (let dx = dstX0; dx < dstX1; dx += 1) {
      const si = sy * img.w + (dx - ox);
      if (img.opaque[si] === 0) continue;
      t.px[dy * t.w + dx] = img.words[si];
      painted += 1;
    }
  }
  return painted;
}

/**
 * Blit a prepared 565 image `{ w, h, words, opaque }` skipping
 * transparent pixels, clipped to the framebuffer. Returns the painted
 * pixel count.
 */
/**
* @param {any} fb
* @param {any} img
* @param {any} x
* @param {any} y
* @returns {any}
*/
export function blitImage565Keyed(fb, img, x, y) {
  validateImage565(img, 'rop4-draw blitImage');
  const t = normalizeTarget(fb);
  const painted = blitImageCore(t, img, x, y);
  if (painted > 0) t.markDirty();
  return painted;
}

/* ----------------------------- dialogue ----------------------------- */

/**
 * @param {any} bytes
 * @param {any} o
 * @param {any} st
 * @param {any} view
 * @returns {any}
 */
function dialogueBoxFor(bytes, o, st, view) {
  if (st && view) return { st, view };
  return openDialogueBox({ bytes, op: o.op, mode: o.mode, map: o.map, lcd: o.lcd ?? ROP4_LCD });
}

/**
 * @param {any} t
 * @param {any} o
 * @param {any} v
 * @returns {any}
 */
function paintDialogueBar(t, o, v) {
  if (!DIALOGUE_BAR_OPS.has(o.op)) return { bar: null, filled: false };
  const lcd = o.lcd ?? ROP4_LCD;
  const y0 = DIALOGUE_UI_COMP0.y + Math.trunc((DIALOGUE_UI_COMP0.hp * lcd.h) / 100);
  const bar = { x: 0, y: y0 + 0x2a, w: v.s6, h: v.s8 - 0x2a - y0 };
  const filled = bar.w > 0 && bar.h > 0;
  if (filled) fillRectColor4(t.surf, bar.x, bar.y, bar.w, bar.h, 0xff000000);
  return { bar, filled };
}

/**
 * @param {any} t
 * @param {any} font
 * @param {any} bytes
 * @param {any} step
 * @param {any} o
 * @returns {any}
 */
function dialogueStepCore(t, font, bytes, step, o) {
  const box = dialogueBoxFor(bytes, o, o.st ?? null, o.view ?? null);
  const v = box.view;
  const { bar, filled } = paintDialogueBar(t, o, v);
  const stt = box.st;
  stt.page = step.page;
  stt.start = step.start;
  const pl = talkPlacement(stt, v, (o.lcd ?? ROP4_LCD).w);
  if (!pl) return { rec: { bar, placement: null, ops: [], glyphs: 0 }, painted: filled };
  const d = drawSDKString(bytes, {
    x: pl.x, y: pl.y, width: pl.w, start: step.start, end: step.start + (o.cur ?? step.len),
    mode: pl.i4, fcolor: 0xffffff, bcolor: 0, sb: 0, fp: 0, b3: 1,
    pauseCount: step.pauseCount, mx: { mode: 0, fore: 0xffffff, bold: 0 },
  });
  const glyphs = paintOps565(t.px, t.w, t.h, font, bytes, d.ops);
  return {
    rec: { bar, placement: pl, ops: d.ops, glyphs, events: d.events, paused: d.paused },
    painted: filled || glyphs > 0,
  };
}

/**
 * Paint one dialogue tap step in the 565 domain: the black bar (when the
 * op owns one) and the page text at the native placement, mirroring
 * `dialoguepaint.js:paintDialogueStep`. `opts` matches that painter:
 * `{ op, mode, map, lcd = ROP4_LCD, view = null, st = null, cur = null }`.
 */
/**
* @param {any} fb
* @param {any} font
* @param {any} bytes
* @param {any} step
* @param {any} opts
* @returns {any}
*/
export function paintRop4DialogueStep565(fb, font, bytes, step, opts = {}) {
  const t = normalizeTarget(fb);
  const { rec, painted } = dialogueStepCore(t, font, bytes, step, opts ?? {});
  if (painted) t.markDirty();
  return rec;
}

/**
 * Paint the op77 caption plate (`dialoguepaint.js:paintPlate`): the whole
 * page at mode-2 placement, no bar. Returns `null` when op77 raised no
 * box, else `{ ...rec, st, view, start, end }`.
 */
/**
* @param {any} fb
* @param {any} font
* @param {any} bytes
* @param {any} opts
* @returns {any}
*/
export function paintRop4Plate565(fb, font, bytes, opts = {}) {
  const o = opts ?? {};
  const lcd = o.lcd ?? ROP4_LCD;
  const { st, view } = openDialogueBox({ bytes, op: 0x4d, mode: 2, map: o.map, lcd });
  if (st.id < 0) return null;
  const step = { index: 0, start: st.start, len: st.plen, page: st.page, pauseCount: st.pauseCount };
  const rec = paintRop4DialogueStep565(fb, font, bytes, step, {
    op: 0x4d, mode: 2, map: o.map, lcd, view, st, cur: st.cur,
  });
  return { ...rec, st, view, start: step.start, end: step.start + st.cur };
}

/* --------------------------- native text --------------------------- */

/**
 * @param {any} o
 * @returns {any}
 */
function resolveNativeFont(o) {
  const font = o?.font ?? getNativeMxFont();
  if (!font) {
    throw new Error('rop4-draw: native MX font not installed (call setNativeMxFont or pass opts.font)');
  }
  return font;
}

/**
 * @param {any} t
 * @param {any} font
 * @param {any} enc
 * @param {any} text
 * @param {any} o
 * @returns {any}
 */
function nativeCore(t, font, enc, text, o) {
  const b = o.bytes ?? enc(text);
  const d = drawSDKString(b, {
    x: o.x, y: o.y, width: o.width, start: o.start, end: o.end ?? b.length, mode: o.align,
    fcolor: o.color, bcolor: o.outColor, sb: o.outline ? 1 : 0, fp: o.bold ? 1 : 0, b3: 1,
    mx: { mode: 0, fore: o.color, bold: o.outColor },
  });
  const pixels = paintOps565(t.px, t.w, t.h, font, b, d.ops);
  return { d, pixels };
}

/**
 * Draw one string through `EFont::DrawSDKString` placement and the baked
 * MX glyphs into the 565 framebuffer (565 twin of
 * `nativefont.js:paintNativeText`). `opts` mirrors that painter plus an
 * optional `font` (default: the installed native font).
 */
/**
* @param {any} fb
* @param {any} text
* @param {any} opts
* @returns {any}
*/
export function paintRop4NativeText565(fb, text, opts = {}) {
  const o = opts ?? {};
  const t = normalizeTarget(fb);
  const font = resolveNativeFont(o);
  const enc = encoderFor(font);
  const { d, pixels } = nativeCore(t, font, enc, text, {
    x: o.x, y: o.y, width: o.width ?? 100000, color: o.color ?? 0xffffff,
    outColor: o.outColor ?? 0x000000, align: o.align ?? 0, outline: o.outline ?? false,
    bold: o.bold ?? false, start: o.start ?? 0, end: o.end ?? null, bytes: o.bytes ?? null,
  });
  if (pixels > 0) t.markDirty();
  return { ops: d.ops, glyphs: pixels, events: d.events };
}

/**
 * @param {any} runs
 * @param {any} color
 * @returns {any}
 */
function nativeRunList(runs, color) {
  if (typeof runs === 'string') return [{ text: runs, color }];
  if (Array.isArray(runs)) return runs;
  throw new RangeError('rop4 nativefont: paint runs must be a string or [{text,color}] array');
}

/**
 * @param {any} font
 * @param {any} bytes
 * @param {any} last
 * @returns {any}
 */
function advanceAfterRun(font, bytes, last) {
  if (last.n === 2) return 10;
  const code = bytes.at(-1);
  if (code === undefined) return 7;
  return font.advance?.[code.toString(16)] ?? 7;
}

/**
 * @param {any} t
 * @param {any} font
 * @param {any} enc
 * @param {any} runs
 * @param {any} o
 * @returns {any}
 */
function nativeRunCore(t, font, enc, runs, o) {
  const list = nativeRunList(runs, o.color);
  const yy = o.top ? o.y : o.y - 9;
  let pen = o.x;
  let glyphs = 0;
  let cells = 0;
  let pixels = 0;
  for (const run of list) {
    const text = typeof run?.text === 'string' ? run.text : '';
    const ink = rop4InkWord(run?.color, o.color);
    const b = enc(text);
    const r = nativeCore(t, font, enc, text, {
      x: pen, y: yy, width: 100000, color: ink, outColor: 0x000000, align: 0,
      outline: false, bold: false, start: 0, end: b.length, bytes: b,
    });
    pixels += r.pixels;
    glyphs += r.d.ops.length;
    cells += r.d.ops.length;
    const last = r.d.ops[r.d.ops.length - 1];
    if (last) pen = last.x + advanceAfterRun(font, b, last) + 1;
  }
  return { rec: { glyphs, cells, widthPx: pen - o.x }, pixels };
}

/**
 * Draw one text run with the native per-glyph advance walk (565 twin of
 * `nativefont.js:paintNativeMetricsRun` native arm): baseline `y` becomes
 * `y - 9` unless `top` is set, the pen advances past the last glyph plus
 * its 1 px gap. `opts`: `{ x, y, fontSize = 10, color = 0xffffff, top = false, font }`.
 */
/**
* @param {any} fb
* @param {any} runs
* @param {any} opts
* @returns {any}
*/
export function paintRop4NativeMetricsRun565(fb, runs, opts = {}) {
  const o = opts ?? {};
  const t = normalizeTarget(fb);
  const font = resolveNativeFont(o);
  const enc = encoderFor(font);
  const { rec, pixels } = nativeRunCore(t, font, enc, runs, {
    x: o.x, y: o.y, color: o.color ?? 0xffffff, top: o.top ?? false,
  });
  if (pixels > 0) t.markDirty();
  return rec;
}

/**
 * @param {any} receipts
 * @param {any} key
 * @returns {any}
 */
function sumReceipt(receipts, key) {
  let n = 0;
  for (const r of receipts) n += r[key];
  return n;
}

/**
 * Draw lines at the native pitch (565 twin of
 * `nativefont.js:paintNativeMetricsLines`). `opts`:
 * `{ x, y, pitch = ROP4_DIALOGUE_BODY_PITCH, fontSize = 10, color = 0xffffff, font }`.
 */
/**
* @param {any} fb
* @param {any} lines
* @param {any} opts
* @returns {any}
*/
export function paintRop4NativeMetricsLines565(fb, lines, opts = {}) {
  if (!Array.isArray(lines)) throw new TypeError('rop4-draw: lines must be an array');
  const o = opts ?? {};
  const pitch = o.pitch ?? ROP4_DIALOGUE_BODY_PITCH;
  const receipts = [];
  for (let i = 0; i < lines.length; i += 1) {
    receipts.push(paintRop4NativeMetricsRun565(fb, lines[i], {
      x: o.x, y: o.y + pitch * i, fontSize: o.fontSize ?? 10, color: o.color ?? 0xffffff, font: o.font,
    }));
  }
  return {
    lines: lines.length,
    glyphs: sumReceipt(receipts, 'glyphs'),
    cells: sumReceipt(receipts, 'cells'),
    pitch,
    receipts,
  };
}

/* ----------------------------- timer HUD ----------------------------- */

/**
 * @param {any} t
 * @param {any} strip
 * @param {any} g
 * @param {any} cellW
 * @param {any} stripH
 * @returns {any}
 */
function timerCellBlit(t, strip, g, cellW, stripH) {
  const srcX = g.column * cellW;
  if (srcX < 0 || srcX + cellW > strip.w) {
    throw new RangeError(`rop4 timer-hud: glyph column at x ${srcX} (${cellW}px) off the ${strip.w}px strip`);
  }
  let wrote = 0;
  for (let row = 0; row < stripH; row += 1) {
    const dy = g.y + row;
    if (dy < 0 || dy >= t.h) continue;
    for (let c = 0; c < cellW; c += 1) {
      const dx = g.x + c;
      if (dx < 0 || dx >= t.w) continue;
      const s = (row * strip.w + srcX + c) * 4;
      if (strip.rgba[s + 3] === 0) continue;
      t.px[dy * t.w + dx] = pack565v4(strip.rgba[s], strip.rgba[s + 1], strip.rgba[s + 2]);
      wrote += 1;
    }
  }
  return wrote;
}

/**
 * Paint the stopwatch HUD in the 565 domain (0-diff port of
 * `timerhud.js:paintRoP4TimerHud`): the frame sprite centred through
 * `rop4WideBox`, each digit column blitted straight from the strip.
 * A hidden plan paints nothing and returns the frozen 0 receipt.
 * `assets` = `{ frame: {w,h,rgba}, strip: {w,h,rgba} }`.
 */
/**
* @param {any} fb
* @param {any} plan
* @param {any} assets
* @returns {any}
*/
export function paintRop4TimerHud565(fb, plan, assets) {
  if (!plan || typeof plan !== 'object') throw new RangeError('rop4 timer-hud: plan required');
  if (plan.visible !== true) {
    return Object.freeze({ painted: 0, sprite: null, glyphs: Object.freeze([]), reason: plan.reason ?? 'hidden' });
  }
  const frame = assets?.frame ?? null;
  const strip = assets?.strip ?? null;
  if (!frame) throw new RangeError('rop4 timer-hud: assets.frame (the staged sprite child raster) required');
  if (!strip) throw new RangeError('rop4 timer-hud: assets.strip (the staged digit-strip child raster) required');
  validateRgbaRaster(frame, 'assets.frame');
  validateRgbaRaster(strip, 'assets.strip');
  if (strip.w !== plan.cellW * ROP4_TIMER_HUD.stripColumns) {
    throw new RangeError(`rop4 timer-hud: strip.w ${strip.w} != cellW*12 (${plan.cellW * ROP4_TIMER_HUD.stripColumns}) — strips must stay live`);
  }
  const t = normalizeTarget(fb);
  const frameBox = rop4WideBox(plan.sprite.x, plan.sprite.y, { w: frame.w, h: frame.h });
  let painted = blitRgbaCore(t, frame, frameBox.x, frameBox.y);
  const glyphs = [];
  for (const g of plan.glyphs) {
    const wrote = timerCellBlit(t, strip, g, plan.cellW, plan.stripH);
    painted += wrote;
    glyphs.push(Object.freeze({ glyph: g.glyph, column: g.column, x: g.x, y: g.y, wrote }));
  }
  if (painted > 0) t.markDirty();
  return Object.freeze({
    painted,
    sprite: Object.freeze({ x: plan.sprite.x, y: plan.sprite.y }),
    drawnBox: Object.freeze({ x: frameBox.x, y: frameBox.y }),
    glyphs: Object.freeze(glyphs),
  });
}

/* ----------------------------- gameover ----------------------------- */

/**
 * @param {any} mirror
 * @returns {any}
 */
function mirrorCode(mirror) {
  if (mirror === 0) return 0;
  if (mirror === 1) return 2;
  return 1;
}

/**
 * @param {any} sprite
 * @param {any} blit
 * @returns {any}
 */
function gameOverGeom(sprite, blit) {
  const mirror = (blit.mirror ?? ((blit.mode ?? 0) & 3)) & 3;
  const t = effectTransform(mirrorCode(mirror), blit.angle);
  return {
    sw: rop4ScaledExtent(sprite.w, blit.scaleW),
    sh: rop4ScaledExtent(sprite.h, blit.scaleH),
    transposed: blit.angle === 90 || blit.angle === 270,
    flipU: (t & 2) !== 0,
    flipV: (t & 1) !== 0,
    alpha: blit.alpha,
    blendMode: blit.blendMode ?? (((blit.mode ?? 0) & 0xff) >> 2),
  };
}

/**
 * @param {any} g
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
function gameOverUV(g, x, y) {
  if (g.transposed) return [g.flipU ? g.sw - 1 - y : y, g.flipV ? x : g.sh - 1 - x];
  return [g.flipU ? g.sw - 1 - x : x, g.flipV ? g.sh - 1 - y : y];
}

/**
 * @param {any} sprite
 * @param {any} g
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
function gameOverSourceIndex(sprite, g, x, y) {
  const [ux, uy] = gameOverUV(g, x, y);
  if (ux < 0 || uy < 0 || ux >= g.sw || uy >= g.sh) return -1;
  const sx = Math.min(sprite.w - 1, Math.floor((ux * sprite.w) / g.sw));
  const sy = Math.min(sprite.h - 1, Math.floor((uy * sprite.h) / g.sh));
  return (sy * sprite.w + sx) * 4;
}

/**
 * @param {any} t
 * @param {any} di
 * @param {any} rgba
 * @param {any} si
 * @param {any} g
 * @returns {any}
 */
function writeGameOverPixel(t, di, rgba, si, g) {
  const src = pack565v4(rgba[si], rgba[si + 1], rgba[si + 2]);
  if (g.alpha === 255 && g.blendMode === 0) {
    t.px[di] = src;
    return;
  }
  t.px[di] = procPixelBlending4(src, t.px[di], g.blendMode, g.alpha);
}

/**
 * @param {any} t
 * @param {any} sprite
 * @param {any} blit
 * @returns {any}
 */
function paintGameOverBlit(t, sprite, blit) {
  const g = gameOverGeom(sprite, blit);
  let painted = 0;
  for (let y = 0; y < blit.h; y += 1) {
    const dy = blit.y + y;
    if (dy < 0 || dy >= t.h) continue;
    for (let x = 0; x < blit.w; x += 1) {
      const dx = blit.x + x;
      if (dx < 0 || dx >= t.w) continue;
      const si = gameOverSourceIndex(sprite, g, x, y);
      if (si < 0 || sprite.rgba[si + 3] === 0) continue;
      writeGameOverPixel(t, dy * t.w + dx, sprite.rgba, si, g);
      painted += 1;
    }
  }
  return painted;
}

/**
 * @param {any} cache
 * @param {any} children
 * @param {any} sub
 * @returns {any}
 */
function getGameOverSprite(cache, children, sub) {
  let sprite = cache.get(sub);
  if (sprite) return sprite;
  const staged = children?.[sub];
  if (!staged) throw new RangeError(`rop4 gameover: staged child ${sub} required`);
  sprite = { w: staged.w, h: staged.h, rgba: expandStagedChild(staged) };
  cache.set(sub, sprite);
  return sprite;
}

/**
 * Paint a resolved gameover roll frame in the 565 domain (0-diff port of
 * `gameover.js:paintRoP4GameOverFrame`): each blit samples its staged
 * sprite with the same nearest-neighbour + transpose/mirror walk, plain
 * opaque pixels pack directly, blended pixels go through
 * `procPixelBlending4` over the packed source word.
 */
/**
* @param {any} fb
* @param {any} resolved
* @param {any} children
* @returns {any}
*/
export function paintRop4GameOverFrame565(fb, resolved, children) {
  if (!resolved || !Array.isArray(resolved.blits)) {
    throw new TypeError('rop4-draw: resolved frame with a blits array required');
  }
  const t = normalizeTarget(fb);
  const cache = new Map();
  let painted = 0;
  for (const blit of resolved.blits) {
    const sprite = getGameOverSprite(cache, children, blit.sub);
    painted += paintGameOverBlit(t, sprite, blit);
  }
  if (painted > 0) t.markDirty();
  return Object.freeze({ painted, blits: resolved.blits.length });
}

/* ----------------------------- QuickSave ----------------------------- */

/**
 * @param {any} t
 * @param {any} cx
 * @param {any} cy
 * @param {any} m
 * @returns {any}
 */
function paintQuickSaveSpinner565(t, cx, cy, m) {
  if (m?.state >= 3) {
    fillRectColor4(t.surf, cx - 2, cy - 2, 5, 5, 0xffffffff);
    return;
  }
  const anim = (m?.anim ?? 0) | 0;
  const active = ((anim % 8) + 8) % 8;
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4;
    const argb = i === active ? 0xffffffff : 0xff777777;
    fillRectColor4(t.surf, Math.round(cx + Math.cos(angle) * 9) - 1, Math.round(cy + Math.sin(angle) * 9) - 1, 3, 3, argb);
  }
}

/**
 * @param {any} t
 * @param {any} bx
 * @param {any} by
 * @param {any} boxW
 * @param {any} boxH
 * @returns {any}
 */
function paintQuickSaveBorder(t, bx, by, boxW, boxH) {
  fillRectColor4(t.surf, bx, by, boxW, 1, 0xffcbc4ba);
  fillRectColor4(t.surf, bx, by + boxH - 1, boxW, 1, 0xffcbc4ba);
  fillRectColor4(t.surf, bx, by, 1, boxH, 0xffcbc4ba);
  fillRectColor4(t.surf, bx + boxW - 1, by, 1, boxH, 0xffcbc4ba);
}

/**
 * Paint the QuickSave popup in the 565 domain (port of
 * `storage-bridge.js:paintQuickSaveCanvas`): a centred
 * `min(320,w) x min(84,h)` box, 0.88-alpha backdrop, 1 px `#cbc4ba`
 * border, spinner at `(bx+26, by+(boxH>>1))`, and optional `label` /
 * `detail` text through the native-metrics run when a font is present.
 * `m` is the machine snapshot (`{ anim, state }`). `opts`:
 * `{ font = null, label = '', detail = '' }`.
 */
/**
* @param {any} fb
* @param {any} m
* @param {any} opts
* @returns {any}
*/
export function paintRop4QuickSave565(fb, m, opts = {}) {
  const o = opts ?? {};
  const t = normalizeTarget(fb);
  const boxW = Math.min(320, t.w);
  const boxH = Math.min(84, t.h);
  const bx = Math.round((t.w - boxW) / 2);
  const by = Math.round((t.h - boxH) / 2);
  fillRectAlpha4(t.surf, bx, by, boxW, boxH, 0xe0080808);
  paintQuickSaveBorder(t, bx, by, boxW, boxH);
  paintQuickSaveSpinner565(t, bx + 26, by + (boxH >> 1), m);
  const font = o.font ?? getNativeMxFont();
  const label = o.label ?? '';
  const detail = o.detail ?? '';
  if (font && label) {
    paintRop4NativeMetricsRun565(fb, label, {
      x: bx + 48, y: by + (boxH >> 1) - 5, top: true, color: 0xffffff, font,
    });
  }
  if (font && detail) {
    const dy = label ? by + (boxH >> 1) - 5 + ROP4_DIALOGUE_BODY_PITCH : by + (boxH >> 1) - 5;
    paintRop4NativeMetricsRun565(fb, detail, {
      x: bx + 48, y: dy, top: true, color: 0xffffff, font,
    });
  }
  t.markDirty();
  return { bx, by, boxW, boxH };
}

/**
 * Paint the ending QuickSave confirmation in the 565 domain: a centred
 * `min(320,w) x min(120,h)` solid-black box with a 1 px white border and
 * up to three native-metrics lines (ending title, description, and the
 * save-confirmation prompt) when a font is present. `ending` is the
 * ending record (`{ id, copy: { title, dsc } }`). `opts`: `{ font }` —
 * omit for the installed native font, pass `null` to skip text painting.
 * Returns the box `{ x, y, w, h }`.
 */
/**
* @param {any} fb
* @param {any} ending
* @param {any} opts
* @returns {any}
*/
export function paintRop4EndingQuicksave565(fb, ending, opts = {}) {
  const t = normalizeTarget(fb);
  const bw = Math.min(320, t.w);
  const bh = Math.min(120, t.h);
  const bx = Math.round((t.w - bw) / 2);
  const by = Math.round((t.h - bh) / 2);
  fillRectColor4(t.surf, bx, by, bw, bh, 0xff000000);
  paintHollowRect(t, bx, by, bw, bh, 0xffffffff);
  const font = opts?.font === undefined ? getNativeMxFont() : opts.font;
  if (font) {
    const title = String(ending?.copy?.title ?? `ENDING ${ending?.id ?? ''}`).slice(0, 32);
    if (title) {
      paintRop4NativeMetricsRun565(fb, title, {
        x: bx + 8, y: by + 12, top: true, color: 0xffffff, font,
      });
    }
    const dsc = String(ending?.copy?.dsc ?? '').slice(0, 36);
    if (dsc) {
      paintRop4NativeMetricsRun565(fb, dsc, {
        x: bx + 8, y: by + 34, top: true, color: 0xffffff, font,
      });
    }
    paintRop4NativeMetricsRun565(fb, '저장 — 확인 터치 (QuickSave (2,0xd) @0x97bc8)', {
      x: bx + 8, y: by + 86, top: true, color: 0xffffff, font,
    });
  }
  t.markDirty();
  return { x: bx, y: by, w: bw, h: bh };
}

/* --------------------------- debug geometry --------------------------- */

/**
 * @param {any} t
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} argb
 * @returns {any}
 */
function paintHollowRect(t, x, y, w, h, argb) {
  fillRectColor4(t.surf, x, y, w, 1, argb);
  fillRectColor4(t.surf, x, y + h - 1, w, 1, argb);
  fillRectColor4(t.surf, x, y, 1, h, argb);
  fillRectColor4(t.surf, x + w - 1, y, 1, h, argb);
}

/**
 * @param {any} t
 * @param {any} r
 * @param {any} offsetX
 * @param {any} offsetY
 * @param {any} argb
 * @returns {any}
 */
function paintDebugRect(t, r, offsetX, offsetY, argb) {
  if (!r || !Number.isFinite(r.x + r.y + r.w + r.h)) return false;
  const x = Math.trunc(r.x + offsetX);
  const y = Math.trunc(r.y + offsetY);
  const w = Math.trunc(r.w);
  const h = Math.trunc(r.h);
  if (w <= 0 || h <= 0) return false;
  paintHollowRect(t, x, y, w, h, argb);
  return true;
}

/**
 * @param {any} t
 * @param {any} rects
 * @param {any} offsetX
 * @param {any} offsetY
 * @param {any} argb
 * @returns {any}
 */
function paintDebugRects(t, rects, offsetX, offsetY, argb) {
  if (!Array.isArray(rects)) return 0;
  let n = 0;
  for (const r of rects) {
    if (paintDebugRect(t, r, offsetX, offsetY, argb)) n += 1;
  }
  return n;
}

/**
 * Draw 1 px hollow rectangles for `geometry.doors` (white) and
 * `geometry.zones` (grey) shifted by `(offsetX, offsetY)` — the 565 twin
 * of `boot.js:paintDebugGeometryOverlay`. Returns the rectangle count.
 */
/**
* @param {any} fb
* @param {any} geometry
* @param {any} offsetX
* @param {any} offsetY
* @returns {any}
*/
export function paintRop4DebugGeometry565(fb, geometry, offsetX = 0, offsetY = 0) {
  const t = normalizeTarget(fb);
  let drawn = 0;
  drawn += paintDebugRects(t, geometry?.doors, offsetX, offsetY, 0xffffffff);
  drawn += paintDebugRects(t, geometry?.zones, offsetX, offsetY, 0xff888888);
  if (drawn > 0) t.markDirty();
  return drawn;
}

/* ---------------------------- RGBA overlay ---------------------------- */

/** @type {Map<number, Uint8ClampedArray>} */
const OVERLAY_SCRATCH_POOL = new Map();
const MAX_OVERLAY_SCRATCH_ENTRIES = 4;

/**
 * @param {number} len
 * @returns {Uint8ClampedArray}
 */
function overlayScratchFor(len) {
  let buf = OVERLAY_SCRATCH_POOL.get(len);
  if (!buf) {
    if (OVERLAY_SCRATCH_POOL.size >= MAX_OVERLAY_SCRATCH_ENTRIES) {
      const oldest = OVERLAY_SCRATCH_POOL.keys().next().value;
      if (oldest !== undefined) OVERLAY_SCRATCH_POOL.delete(oldest);
    }
    buf = new Uint8ClampedArray(len);
    OVERLAY_SCRATCH_POOL.set(len, buf);
  }
  return buf;
}

/**
 * @param {any} t
 * @param {any} rgba
 * @returns {any}
 */
function expand565ToRgba(t, rgba) {
  for (let i = 0, p = 0; i < t.px.length; i += 1, p += 4) {
    const v = t.px[i];
    rgba[p] = UP5[(v >> 11) & 31];
    rgba[p + 1] = UP6[(v >> 5) & 63];
    rgba[p + 2] = UP5[v & 31];
    rgba[p + 3] = 255;
  }
}

/**
 * @param {any} t
 * @param {any} rgba
 * @returns {any}
 */
function repackRgbaTo565(t, rgba) {
  let changed = false;
  for (let i = 0, p = 0; i < t.px.length; i += 1, p += 4) {
    const word = pack565v4(rgba[p], rgba[p + 1], rgba[p + 2]);
    if (word !== t.px[i]) {
      t.px[i] = word;
      changed = true;
    }
  }
  return changed;
}

/**
 * Round-trip an RGBA paint over the 565 surface: expand the words to a
 * cached scratch RGBA (bit replication), let `paintRgbaFn(rgba, w, h)`
 * draw, then repack — the interop seam the legacy presenters use.
 * Returns `{ changed }`.
 */
/**
* @param {any} fb
* @param {any} paintRgbaFn
* @returns {any}
*/
export function applyRgbaOverlay565(fb, paintRgbaFn) {
  if (typeof paintRgbaFn !== 'function') throw new TypeError('rop4-draw: paintRgbaFn(rgba, w, h) required');
  const t = normalizeTarget(fb);
  const rgba = overlayScratchFor(t.w * t.h * 4);
  expand565ToRgba(t, rgba);
  paintRgbaFn(rgba, t.w, t.h);
  const changed = repackRgbaTo565(t, rgba);
  if (changed) t.markDirty();
  return { changed };
}
