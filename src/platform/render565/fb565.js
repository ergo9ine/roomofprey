// @ts-check
/**
 * Pure-JS 240x400 RGB565 software framebuffer (`Fb565`) plus a
 * Canvas2D-compatible context shim (`createFb565ContextShim`) backed
 * directly by the framebuffer words. No DOM / Node globals and no pack
 * imports: pack-specific policy is injected explicitly (`maskShape`
 * `opts.policy`, `workingExpansion` on construction / shim creation).
 *
 * Pixel parity targets (0-diff):
 * - `fillAlphaRect`   <-> DM_FillRectAlphaRGB 0x32b20 (`native-alpha.js`)
 * - native blit       <-> DM_DrawAlphaProc 0x33a64
 * - `blitScreenClip`  <-> GM_DrawImageBlendingClip565 mode 4 (`SCREEN5_LUT`)
 * - `maskShape`       <-> DM_MaskShape 0x346d4 (`native-mask.js`)
 * - font raster       <-> `src/platform/classic/font.js` bitmap font pipeline
 * - `toDisplayRgba`   <-> `native-presentation.js` UNORM display expansion
 * - working RGBA      <-> `workingExpansion`: `'truncate'` (Pack 1) or
 *   `'replicate'` bit-replication (Pack 2 working RGBA parity)
 */

import { SCREEN5_LUT } from '../classic/native-alpha.js';

export const FB565_WIDTH = 240;
export const FB565_HEIGHT = 400;

/**
 * Pack 8-bit channels into an RGB565 word.
 *
 * @param {number} r
 * @param {number} g
 * @param {number} b
 * @returns {number}
 */
export function pack565(r, g, b) {
  return (((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)) & 0xffff;
}

/** UNORM display expansion tables (`Math.round(i * 255 / 31|63)`). */
export const R5_DISPLAY = Uint8Array.from({ length: 32 }, (_, i) => Math.round((i * 255) / 31));
export const G6_DISPLAY = Uint8Array.from({ length: 64 }, (_, i) => Math.round((i * 255) / 63));

/** Bit-replication (`(i << 3) | (i >> 2)`) 5-bit working expansion table. */
export const UP5_REPLICATE = Uint8Array.from({ length: 32 }, (_, i) => (i << 3) | (i >> 2));
/** Bit-replication (`(i << 2) | (i >> 4)`) 6-bit working expansion table. */
export const UP6_REPLICATE = Uint8Array.from({ length: 64 }, (_, i) => (i << 2) | (i >> 4));

/**
 * @param {any} value
 */
function normalizeWorkingExpansion(value) {
  return value === 'replicate' ? 'replicate' : 'truncate';
}

const IS_LITTLE_ENDIAN = new Uint8Array(new Uint16Array([0x1234]).buffer)[0] === 0x34;

/**
 * @param {number} word
 */
function displayWordU32(word) {
  const r = R5_DISPLAY[word >>> 11];
  const g = G6_DISPLAY[(word >>> 5) & 0x3f];
  const b = R5_DISPLAY[word & 0x1f];
  if (IS_LITTLE_ENDIAN) return (255 << 24) | (b << 16) | (g << 8) | r;
  return (r << 24) | (g << 16) | (b << 8) | 255;
}

/** 65,536-entry RGBA32 display LUT; bytes are always `[R, G, B, 255]`. */
export const RGB565_DISPLAY_LUT = (() => {
  const lut = new Uint32Array(65536);
  for (let word = 0; word < 65536; word += 1) lut[word] = displayWordU32(word);
  return lut;
})();

/** Alias for the RGB565 display LUT. */
export const DISPLAY_RGBA_LUT = RGB565_DISPLAY_LUT;

const DISPLAY_RGBA_BYTES = new Uint8Array(RGB565_DISPLAY_LUT.buffer);

/* ------------------------------------------------------------- colours */

/**
 * @param {number} value
 */
function clamp255(value) {
  const v = Math.trunc(value);
  if (!Number.isFinite(v)) return 0;
  if (v < 0) return 0;
  return v > 255 ? 255 : v;
}

const NAMED_COLORS = new Map([
  ['black', [0, 0, 0, 255]],
  ['white', [255, 255, 255, 255]],
  ['red', [255, 0, 0, 255]],
  ['green', [0, 128, 0, 255]],
  ['blue', [0, 0, 255, 255]],
  ['gray', [128, 128, 128, 255]],
  ['grey', [128, 128, 128, 255]],
  ['yellow', [255, 255, 0, 255]],
  ['transparent', [0, 0, 0, 0]],
]);

/**
 * @param {any} value
 */
function colorTypeError(value) {
  return new TypeError(`fb565: unparseable color ${String(value)}`);
}

/**
 * @param {any} value
 */
function normalizeArrayColor(value) {
  if (value.length < 3) throw colorTypeError(value);
  const out = [0, 0, 0, 255];
  for (let i = 0; i < 4; i += 1) {
    if (i >= value.length) break;
    const channel = value[i];
    if (typeof channel !== 'number' || !Number.isFinite(channel)) throw colorTypeError(value);
    out[i] = clamp255(channel);
  }
  return out;
}

/**
 * @param {string} text
 */
function parseHexColor(text) {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(text);
  if (!match) return null;
  const digits = match[1];
  const short = digits.length === 3 || digits.length === 4;
  const values = [];
  for (let i = 0; i < digits.length; i += short ? 1 : 2) {
    const part = short ? digits[i] + digits[i] : digits.slice(i, i + 2);
    values.push(Number.parseInt(part, 16));
  }
  return [values[0], values[1], values[2], values.length > 3 ? values[3] : 255];
}

/**
 * @param {string} token
 */
function parseChannelToken(token) {
  const match = /^([+-]?\d+(?:\.\d+)?)(%?)$/.exec(token);
  if (!match) return null;
  const raw = Number.parseFloat(match[1]);
  if (match[2] === '%') return clamp255(Math.round((raw * 255) / 100));
  return clamp255(raw);
}

/**
 * @param {string} token
 */
function parseAlphaToken(token) {
  const match = /^([+-]?\d+(?:\.\d+)?)(%?)$/.exec(token);
  if (!match) return null;
  const raw = Number.parseFloat(match[1]);
  const unit = match[2] === '%' ? raw / 100 : raw;
  const clamped = unit < 0 ? 0 : unit > 1 ? 1 : unit;
  return Math.round(clamped * 255);
}

/**
 * @param {string} text
 */
function parseFunctionColor(text) {
  const match = /^(rgb|rgba)\((.*)\)$/i.exec(text);
  if (!match) return null;
  const parts = match[2].split(',').map((part) => part.trim());
  if (parts.length < 3 || parts.length > 4) return null;
  const out = [0, 0, 0, 255];
  for (let i = 0; i < 3; i += 1) {
    const channel = parseChannelToken(parts[i]);
    if (channel === null) return null;
    out[i] = channel;
  }
  if (parts.length === 4) {
    const alpha = parseAlphaToken(parts[3]);
    if (alpha === null) return null;
    out[3] = alpha;
  }
  return out;
}

/**
 * Parse a colour to `[r, g, b, a255]`: `#rgb`, `#rrggbb`, `#rrggbbaa`
 * (and `#rgba`), `rgb(...)` / `rgba(...)`, the named colours black,
 * white, red, green, blue, gray, grey, yellow, transparent, an array
 * `[r, g, b, a?]`, or a numeric `0xRRGGBB`. Throws TypeError otherwise.
 *
 * @param {any} value
 */
export function parseCssColor(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw colorTypeError(value);
    const v = Math.trunc(value) & 0xffffff;
    return [(v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff, 255];
  }
  if (Array.isArray(value) || ArrayBuffer.isView(value)) return normalizeArrayColor(value);
  if (typeof value !== 'string') throw colorTypeError(value);
  const text = value.trim();
  const named = NAMED_COLORS.get(text.toLowerCase());
  if (named) return [...named];
  const hex = parseHexColor(text);
  if (hex) return hex;
  const fn = parseFunctionColor(text);
  if (fn) return fn;
  throw colorTypeError(value);
}

/**
 * @param {any} color
 */
function parseColorInput(color) {
  if (Array.isArray(color) || ArrayBuffer.isView(color)) return normalizeArrayColor(color);
  return parseCssColor(color);
}

/* -------------------------------------------------------------- blends */

/** Native `/256` blend (DM_DrawAlphaProc), truncation working channels. */
/**
 * @param {number} dstWord
 * @param {number} sR
 * @param {number} sG
 * @param {number} sB
 * @param {number} a
 */
function blendNativeWord(dstWord, sR, sG, sB, a) {
  const inv = 255 - a;
  const dR = (dstWord >>> 11) << 3;
  const dG = ((dstWord >>> 5) & 0x3f) << 2;
  const dB = (dstWord & 0x1f) << 3;
  const r5 = (((sR >> 3) << 3) * a + dR * inv) >> 11;
  const g6 = (((sG >> 2) << 2) * a + dG * inv) >> 10;
  const b5 = (((sB >> 3) << 3) * a + dB * inv) >> 11;
  return ((r5 << 11) | (g6 << 5) | b5) & 0xffff;
}

/** Non-native Canvas-like `/255` source-over in RGB565. */
/**
 * @param {number} dstWord
 * @param {number} sR
 * @param {number} sG
 * @param {number} sB
 * @param {number} a
 */
function blendCanvasWord(dstWord, sR, sG, sB, a) {
  const inv = 255 - a;
  const dR = (dstWord >>> 11) << 3;
  const dG = ((dstWord >>> 5) & 0x3f) << 2;
  const dB = (dstWord & 0x1f) << 3;
  const r = Math.round((sR * a + dR * inv) / 255);
  const g = Math.round((sG * a + dG * inv) / 255);
  const b = Math.round((sB * a + dB * inv) / 255);
  return pack565(r, g, b);
}

/** Mode-4 screen blend via SCREEN5_LUT on all channels (green LSB drop). */
/**
 * @param {number} dstWord
 * @param {number} sR5
 * @param {number} sG6
 * @param {number} sB5
 */
function screenBlendWord(dstWord, sR5, sG6, sB5) {
  const dR5 = dstWord >>> 11;
  const dG6 = (dstWord >>> 5) & 0x3f;
  const dB5 = dstWord & 0x1f;
  const r8 = SCREEN5_LUT[(sR5 << 5) | dR5];
  const g8 = SCREEN5_LUT[((sG6 >> 1) << 5) | (dG6 >> 1)];
  const b8 = SCREEN5_LUT[(sB5 << 5) | dB5];
  return pack565(r8, g8, b8);
}

/* -------------------------------------------------------- source images */

/**
 * @param {any} fb
 */
function wordsSource(fb) {
  return { width: fb.width, height: fb.height, words: fb.words, alpha: null, data: null };
}

/** Rasterized pixels for immutable HTMLImageElement/ImageBitmap sources. */
const RASTERIZED_IMAGE_CACHE = new WeakMap();

/**
 * @param {any} value
 */
function isPositiveInteger(value) {
  return Number.isInteger(value) && value > 0;
}

/**
 * @param {any} img
 */
function rasterDataSource(img) {
  const width = img.width ?? img.w;
  const height = img.height ?? img.h;
  const data = img.data ?? img.rgba ?? img.px;
  if (Number.isInteger(width) && Number.isInteger(height) && width >= 0 && height >= 0 && (ArrayBuffer.isView(data) || Array.isArray(data))) {
    return { width, height, words: null, alpha: null, data };
  }
  return null;
}

/**
 * @param {any} img
 */
function canvasSource(img) {
  if (typeof img.getContext !== 'function') return null;
  if (!isPositiveInteger(img.width) || !isPositiveInteger(img.height)) return null;
  const sourceCtx = img.getContext('2d');
  if (!sourceCtx || typeof sourceCtx.getImageData !== 'function') return null;
  const imageData = sourceCtx.getImageData(0, 0, img.width, img.height);
  return { width: img.width, height: img.height, words: null, alpha: null, data: imageData.data };
}

/**
 * @param {any} img
 * @param {number} width
 * @param {number} height
 */
function rasterizeImageElement(img, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const sourceCtx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  sourceCtx.drawImage(img, 0, 0);
  const data = sourceCtx.getImageData(0, 0, width, height).data;
  return { width, height, words: null, alpha: null, data };
}

/**
 * @param {any} img
 */
function rasterizedImageSource(img) {
  if (typeof document === 'undefined') return null;
  if (img.complete === false) return null;
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  if (!isPositiveInteger(width) || !isPositiveInteger(height)) return null;
  const cached = RASTERIZED_IMAGE_CACHE.get(img);
  if (cached) return cached;
  const source = rasterizeImageElement(img, width, height);
  RASTERIZED_IMAGE_CACHE.set(img, source);
  return source;
}

const FB565_KINDS = new Set(['rop1-fb565', 'rop2-fb565', 'fb565']);
const IMAGE565_KINDS = new Set(['rop1-image565', 'image565']);

/**
 * @param {any} value
 */
function unwrapFramebuffer(value) {
  if (!value || typeof value !== 'object') return value;
  const wrapped = value.fb;
  if (wrapped && typeof wrapped === 'object' && FB565_KINDS.has(wrapped.kind)) return wrapped;
  return value;
}

/**
 * @param {any} img
 */
function resolveBlitSource(img) {
  if (!img || typeof img !== 'object') {
    throw new TypeError('fb565: blit source must be an image object');
  }
  const unwrapped = unwrapFramebuffer(img);
  if (unwrapped !== img) return wordsSource(unwrapped);
  if (FB565_KINDS.has(img.kind)) return wordsSource(img);
  if (IMAGE565_KINDS.has(img.kind)) {
    return { width: img.width, height: img.height, words: img.words, alpha: img.alpha ?? null, data: null };
  }
  const raster = rasterDataSource(img);
  if (raster) return raster;
  const fromCanvas = canvasSource(img);
  if (fromCanvas) return fromCanvas;
  const fromImage = rasterizedImageSource(img);
  if (fromImage) return fromImage;
  throw new TypeError('fb565: unsupported blit source');
}

/**
 * @param {any} src
 * @param {number} index
 * @param {any} scratch
 */
function readSourcePixel(src, index, scratch) {
  if (src.words) {
    const word = src.words[index] & 0xffff;
    scratch.word = word;
    scratch.r = (word >>> 11) << 3;
    scratch.g = ((word >>> 5) & 0x3f) << 2;
    scratch.b = (word & 0x1f) << 3;
    scratch.a = src.alpha ? src.alpha[index] : 255;
  } else {
    const o = index * 4;
    const d = src.data;
    scratch.r = d[o];
    scratch.g = d[o + 1];
    scratch.b = d[o + 2];
    scratch.a = d[o + 3] === undefined ? 255 : d[o + 3];
    scratch.word = pack565(scratch.r, scratch.g, scratch.b);
  }
  return scratch;
}

/**
 * @param {any} fb
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 */
function clippedRect(fb, x, y, w, h) {
  const left = Math.max(fb.clip.x, 0, Math.trunc(x));
  const top = Math.max(fb.clip.y, 0, Math.trunc(y));
  const right = Math.min(fb.clip.x + fb.clip.w, fb.width, Math.trunc(x + w));
  const bottom = Math.min(fb.clip.y + fb.clip.h, fb.height, Math.trunc(y + h));
  return [left, top, right, bottom];
}

/**
 * @param {any} fb
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {any} rgba
 */
function blendRectCanvas255(fb, x, y, w, h, rgba) {
  const [r, g, b, a] = rgba;
  const [left, top, right, bottom] = clippedRect(fb, x, y, w, h);
  if (left >= right || top >= bottom) return;
  for (let row = top; row < bottom; row += 1) {
    let p = row * fb.width + left;
    for (let col = left; col < right; col += 1, p += 1) {
      fb.words[p] = blendCanvasWord(fb.words[p], r, g, b, a);
    }
  }
}

/**
 * @param {any} fb
 * @param {number} px
 * @param {number} py
 * @param {any} rgba
 * @param {number} opaqueWord
 */
function plotBlendPixel(fb, px, py, rgba, opaqueWord) {
  const [r, g, b, a] = rgba;
  if (px < fb.clip.x || px >= fb.clip.x + fb.clip.w) return false;
  if (py < fb.clip.y || py >= fb.clip.y + fb.clip.h) return false;
  if (px < 0 || py < 0 || px >= fb.width || py >= fb.height) return false;
  const p = py * fb.width + px;
  fb.words[p] = a >= 255 ? opaqueWord : blendCanvasWord(fb.words[p], r, g, b, a);
  return true;
}

/* ----------------------------------------------------------------- mask */

/**
 * @param {number} distance2
 * @param {number} r
 */
function maskBandAlpha(distance2, r) {
  if (distance2 > (r - 2) ** 2) return 200;
  if (distance2 > (r - 5) ** 2) return 150;
  if (distance2 > (r - 8) ** 2) return 100;
  if (distance2 > (r - 12) ** 2) return 50;
  return 0;
}

/**
 * @param {number} px
 * @param {number} py
 * @param {number} x
 * @param {number} y
 * @param {number} r
 * @param {boolean} apply
 */
function isOutsideMaskSquare(px, py, x, y, r, apply) {
  const beyondX = apply ? px > x + r : px >= x + r;
  const beyondY = apply ? py > y + r : py >= y + r;
  return px < x - r || beyondX || py < y - r || beyondY;
}

/**
 * @param {number} px
 * @param {number} py
 * @param {number} x
 * @param {number} y
 * @param {number} r
 * @param {boolean} apply
 */
function maskAlphaAt(px, py, x, y, r, apply) {
  if (isOutsideMaskSquare(px, py, x, y, r, apply)) return 255;
  const distance2 = (px - x) ** 2 + (py - y) ** 2;
  if (distance2 > r * r) return 255;
  return maskBandAlpha(distance2, r);
}

/**
 * @param {any} clip
 * @param {number} width
 * @param {number} height
 */
function explicitClipBounds(clip, width, height) {
  const left = Math.max(0, Math.trunc(clip.x));
  const top = Math.max(0, Math.trunc(clip.y));
  const right = Math.min(width, Math.trunc(clip.x + clip.w));
  const bottom = Math.min(height, Math.trunc(clip.y + clip.h));
  return [left, top, right, bottom];
}

/**
 * @param {any} fb
 * @param {number} x
 * @param {number} y
 * @param {number} r
 * @param {number[]} bounds
 * @param {boolean} apply
 */
function paintMaskDisc(fb, x, y, r, bounds, apply) {
  const [left, top, right, bottom] = bounds;
  for (let py = top; py < bottom; py += 1) {
    let p = py * fb.width + left;
    for (let px = left; px < right; px += 1, p += 1) {
      // Approved ROP1-B285 (S04-01): DM_MaskShape 0x3473c keeps [cx-r,cx+r) x [cy-r,cy+r) (strips at 0x3476c/0x347ac, half-open loops 0x347dc/0x347ec) so (cx+r,cy) and (cx,cy+r) are black; pack 1 lights the closed disc d <= r*r over [cx-r,cx+r] x [cy-r,cy+r] so the disc is symmetric, other packs keep the native half-open square.
      const alpha = maskAlphaAt(px, py, x, y, r, apply);
      if (alpha === 0) continue;
      const factor = 255 - alpha;
      const d = fb.words[p];
      const r5 = (((d >>> 11) << 3) * factor) >> 11;
      const g6 = ((((d >>> 5) & 0x3f) << 2) * factor) >> 10;
      const b5 = (((d & 0x1f) << 3) * factor) >> 11;
      fb.words[p] = ((r5 << 11) | (g6 << 5) | b5) & 0xffff;
    }
  }
}

/* ----------------------------------------------------------------- font */

/**
 * @param {any} glyph
 */
function glyphAdvance(glyph) {
  if (!glyph) return 11;
  if (typeof glyph.advance === 'number' && Number.isFinite(glyph.advance)) return glyph.advance;
  return glyph.kind === 'ascii' ? 7 : 11;
}

/**
 * @param {any} fb
 * @param {any} bytes
 * @param {number} x
 * @param {number} y
 * @param {any} color
 */
function drawKoreanRuns(fb, bytes, x, y, color) {
  const data = bytes ?? [];
  for (let row = 0; row < 11; row += 1) {
    const word = ((data[2 * row] || 0) << 8) | (data[2 * row + 1] || 0);
    if (word === 0) continue;
    let col = 0;
    while (col < 16) {
      if ((word & (0x8000 >> col)) === 0) { col += 1; continue; }
      const start = col;
      col += 1;
      while (col < 16 && (word & (0x8000 >> col)) !== 0) col += 1;
      fb.fillRectRgb(x + start, y + row, col - start, 1, color);
    }
  }
}

/**
 * @param {any} fb
 * @param {any} rowBytes
 * @param {number} x
 * @param {number} y
 * @param {any} color
 */
function drawAsciiRuns(fb, rowBytes, x, y, color) {
  const data = rowBytes ?? [];
  for (let row = 0; row < 11; row += 1) {
    const byte = data[row] || 0;
    if (byte === 0) continue;
    let col = 0;
    while (col < 8) {
      if ((byte & (0x80 >> col)) === 0) { col += 1; continue; }
      const start = col;
      col += 1;
      while (col < 8 && (byte & (0x80 >> col)) !== 0) col += 1;
      fb.fillRectRgb(x + start, y + row, col - start, 1, color);
    }
  }
}

/**
 * @param {any} fb
 * @param {any} font
 * @param {any} item
 * @param {any} page
 */
function drawPageItem(fb, font, item, page) {
  if (!item || typeof item !== 'object') return null;
  const color = page.colorOverride ?? item.color ?? page.defaultColor;
  const px = page.x + (item.drawX ?? item.x ?? 0);
  const py = page.y + (item.y ?? page.lineIndex * page.lineHeight);
  if (item.kind === 'icon') {
    if (typeof page.drawIcon === 'function') {
      page.drawIcon(fb, item.iconIndex, px, py, color);
    } else {
      fb.drawFallbackBox(px, py, item.advance ?? 11, 11, color);
    }
    return 'icon';
  }
  fb.drawGlyph(font, item.char ?? item.ch, px, py, color);
  return 'glyph';
}

/**
 * @param {any} font
 */
function requireFont(font) {
  if (!font || typeof font.glyphForChar !== 'function') {
    throw new TypeError('fb565: font with glyphForChar required');
  }
}

/* ------------------------------------------------------------ framebuffer */

/**
 * @typedef {object} ClipRect
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 */

export class Fb565 {
  /**
   * @param {number} [width]
   * @param {number} [height]
   * @param {{ kind?: string, workingExpansion?: string, onMutate?: (() => void) | null }} [options]
   */
  constructor(width = FB565_WIDTH, height = FB565_HEIGHT, { kind = 'fb565', workingExpansion = 'truncate', onMutate = null } = {}) {
    const w = Math.trunc(width);
    const h = Math.trunc(height);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 0 || h < 0) {
      throw new RangeError(`fb565: invalid dimensions ${String(width)}x${String(height)}`);
    }
    this.kind = kind;
    this.workingExpansion = normalizeWorkingExpansion(workingExpansion);
    this.onMutate = typeof onMutate === 'function' ? onMutate : null;
    this.width = w;
    this.height = h;
    this.words = new Uint16Array(w * h);
    this.clip = { x: 0, y: 0, w, h };
    this._clipStack = /** @type {ClipRect[]} */ ([]);
  }

  markDirty() {
    if (typeof this.onMutate === 'function') this.onMutate();
  }

  saveClip() {
    this._clipStack.push({ ...this.clip });
  }

  restoreClip() {
    const previous = this._clipStack.pop();
    if (previous) this.clip = previous;
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   */
  setClip(x, y, w, h) {
    const left = Math.max(this.clip.x, Math.trunc(x));
    const top = Math.max(this.clip.y, Math.trunc(y));
    const right = Math.min(this.clip.x + this.clip.w, Math.trunc(x + w));
    const bottom = Math.min(this.clip.y + this.clip.h, Math.trunc(y + h));
    if (right <= left || bottom <= top) {
      this.clip = { x: left, y: top, w: 0, h: 0 };
      return;
    }
    this.clip = { x: left, y: top, w: right - left, h: bottom - top };
  }

  resetClip() {
    this.clip = { x: 0, y: 0, w: this.width, h: this.height };
  }

  /** Fill the entire framebuffer (ignores clip). */
  clear(word = 0) {
    this.words.fill(word & 0xffff);
    this.markDirty();
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {number} word
   */
  fillRect565(x, y, w, h, word) {
    const [left, top, right, bottom] = clippedRect(this, x, y, w, h);
    if (left >= right || top >= bottom) return;
    const value = word & 0xffff;
    for (let row = top; row < bottom; row += 1) {
      this.words.fill(value, row * this.width + left, row * this.width + right);
    }
    this.markDirty();
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {any} color
   */
  fillRectRgb(x, y, w, h, color) {
    const [r, g, b, a] = parseColorInput(color);
    if (a === 0) return;
    if (a === 255) {
      this.fillRect565(x, y, w, h, pack565(r, g, b));
      return;
    }
    const [left, top, right, bottom] = clippedRect(this, x, y, w, h);
    if (left >= right || top >= bottom) return;
    blendRectCanvas255(this, x, y, w, h, [r, g, b, a]);
    this.markDirty();
  }

  /**
   * DM_FillRectAlphaRGB 0x32b20: native `/256` alpha rect. Alpha 0 is a
   * fast no-op and must not quantize the destination.
   */
  /**
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {number} alpha255
   * @param {any} [rgb]
   */
  fillAlphaRect(x, y, w, h, alpha255, rgb = [0, 0, 0]) {
    const alpha = clamp255(Math.trunc(alpha255));
    if (alpha === 0) return;
    const rgbArr = typeof rgb === 'string' ? parseCssColor(rgb) : rgb;
    const [left, top, right, bottom] = clippedRect(this, x, y, w, h);
    if (left >= right || top >= bottom) return;
    const inv = 255 - alpha;
    const red = (rgbArr?.[0] ?? 0) * alpha;
    const green = (rgbArr?.[1] ?? 0) * alpha;
    const blue = (rgbArr?.[2] ?? 0) * alpha;
    for (let row = top; row < bottom; row += 1) {
      let p = row * this.width + left;
      for (let col = left; col < right; col += 1, p += 1) {
        const d = this.words[p];
        const r5 = (red + ((d >>> 11) << 3) * inv) >> 11;
        const g6 = (green + (((d >>> 5) & 0x3f) << 2) * inv) >> 10;
        const b5 = (blue + ((d & 0x1f) << 3) * inv) >> 11;
        this.words[p] = ((r5 << 11) | (g6 << 5) | b5) & 0xffff;
      }
    }
    this.markDirty();
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {any} color
   */
  strokeRect(x, y, w, h, color) {
    const xi = Math.trunc(x);
    const yi = Math.trunc(y);
    const wi = Math.trunc(w);
    const hi = Math.trunc(h);
    if (wi <= 0 || hi <= 0) return;
    this.fillRectRgb(xi, yi, wi, 1, color);
    if (hi > 1) this.fillRectRgb(xi, yi + hi - 1, wi, 1, color);
    if (hi > 2) {
      this.fillRectRgb(xi, yi + 1, 1, hi - 2, color);
      if (wi > 1) this.fillRectRgb(xi + wi - 1, yi + 1, 1, hi - 2, color);
    }
  }

  /**
   * @param {number} x0
   * @param {number} y0
   * @param {number} x1
   * @param {number} y1
   * @param {any} color
   */
  drawLine(x0, y0, x1, y1, color) {
    const [r, g, b, a] = parseColorInput(color);
    if (a === 0) return;
    const opaqueWord = pack565(r, g, b);
    let x = Math.trunc(x0);
    let y = Math.trunc(y0);
    const endX = Math.trunc(x1);
    const endY = Math.trunc(y1);
    const dx = Math.abs(endX - x);
    const dy = -Math.abs(endY - y);
    const stepX = x < endX ? 1 : -1;
    const stepY = y < endY ? 1 : -1;
    let err = dx + dy;
    let mutated = false;
    for (;;) {
      if (plotBlendPixel(this, x, y, [r, g, b, a], opaqueWord)) mutated = true;
      if (x === endX && y === endY) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += stepX; }
      if (e2 <= dx) { err += dx; y += stepY; }
    }
    if (mutated) this.markDirty();
  }

  /**
   * @param {any} img
   * @param {number} x
   * @param {number} y
   * @param {any} [opts]
   */
  blitImage(img, x, y, opts = {}) {
    const src = resolveBlitSource(img);
    const o = opts ?? {};
    const alpha = clamp255(o.alpha ?? 255);
    const nativeAlpha = o.nativeAlpha === true;
    if (nativeAlpha && alpha === 0) return;
    const geom = blitGeometry(src, o);
    if (!geom) return;
    const destX = Math.trunc(x);
    const destY = Math.trunc(y);
    const [left, top, right, bottom] = clippedRect(this, destX, destY, geom.dw, geom.dh);
    if (left >= right || top >= bottom) return;
    const scratch = { r: 0, g: 0, b: 0, a: 255, word: 0 };
    for (let row = top; row < bottom; row += 1) {
      const rowInfo = { destX, row, left, right, dyOff: row - destY };
      paintBlitRow(this, src, geom, scratch, rowInfo, { alpha, nativeAlpha });
    }
    this.markDirty();
  }

  /**
   * @param {any} img
   * @param {number} x
   * @param {number} y
   * @param {any} crop
   */
  blitScreenClip(img, x, y, crop) {
    const src = resolveBlitSource(img);
    if (!crop || typeof crop !== 'object') {
      throw new TypeError('fb565: blitScreenClip crop required');
    }
    const cropX = Math.trunc(crop.x ?? 0);
    const cropY = Math.trunc(crop.y ?? 0);
    const cropW = Math.trunc(crop.w ?? 0);
    const cropH = Math.trunc(crop.h ?? 0);
    if (cropW <= 0 || cropH <= 0) return;
    const destX = Math.trunc(x);
    const destY = Math.trunc(y);
    const [left, top, right, bottom] = clippedRect(this, destX, destY, cropW, cropH);
    if (left >= right || top >= bottom) return;
    const scratch = { r: 0, g: 0, b: 0, a: 255, word: 0 };
    for (let row = top; row < bottom; row += 1) {
      const rowInfo = { destX, row, left, right, cropX, srcY: cropY + (row - destY) };
      paintScreenRow(this, src, scratch, rowInfo);
    }
    this.markDirty();
  }

  /**
   * @param {number} cx
   * @param {number} cy
   * @param {number} radius
   * @param {any} [clip]
   * @param {any} [opts]
   */
  maskShape(cx, cy, radius, clip = null, opts = {}) {
    const x = Math.round(cx);
    const y = Math.round(cy);
    const r = Math.trunc(radius);
    if (r < 0 || r * r > this.width * this.width + this.height * this.height) return;
    const closedDisc = opts === true || opts?.closedDisc === true;
    const policy = opts && typeof opts === 'object' ? opts.policy : undefined;
    const hasUsablePolicy = policy != null && typeof policy.isEnabled === 'function';
    const apply = hasUsablePolicy ? closedDisc && policy.isEnabled('ROP1-B285') : closedDisc;
    const bounds = clip == null
      ? [this.clip.x, this.clip.y, this.clip.x + this.clip.w, this.clip.y + this.clip.h]
      : explicitClipBounds(clip, this.width, this.height);
    if (bounds[0] >= bounds[2] || bounds[1] >= bounds[3]) return;
    paintMaskDisc(this, x, y, r, bounds, apply);
    this.markDirty();
    if (apply && hasUsablePolicy && typeof policy.patchFired === 'function') {
      policy.patchFired({
        id: 'ROP1-B285',
        site: 'nativeMask.paintNativeMask.closedDisc',
        detail: { x: cx, y: cy, radius },
      });
    }
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {any} [color]
   */
  drawFallbackBox(x, y, w, h, color = '#ffffff') {
    const xi = Math.trunc(x);
    const yi = Math.trunc(y);
    const wi = Math.trunc(w);
    const hi = Math.trunc(h);
    for (let i = 0; i < wi; i += 1) {
      this.fillRectRgb(xi + i, yi, 1, 1, color);
      this.fillRectRgb(xi + i, yi + hi - 1, 1, 1, color);
    }
    for (let j = 0; j < hi; j += 1) {
      this.fillRectRgb(xi, yi + j, 1, 1, color);
      this.fillRectRgb(xi + wi - 1, yi + j, 1, 1, color);
    }
    if (wi > 2 && hi > 2) this.fillRectRgb(xi + (wi >> 1), yi + (hi >> 1), 1, 1, color);
  }

  /**
   * @param {any} font
   * @param {any} ch
   * @param {number} x
   * @param {number} y
   * @param {any} [color]
   */
  drawGlyph(font, ch, x, y, color = '#ffffff') {
    requireFont(font);
    const glyph = font.glyphForChar(ch);
    if (!glyph || glyph.kind === 'missing') {
      this.drawFallbackBox(x, y, 11, 11, color);
      return glyphAdvance(glyph);
    }
    const xi = Math.trunc(x);
    const yi = Math.trunc(y);
    if (glyph.kind === 'korean') {
      drawKoreanRuns(this, glyph.bytes ?? glyph.rowBytes, xi, yi, color);
      return glyphAdvance(glyph);
    }
    if (glyph.kind === 'ascii') {
      const shift = font.asciiBaselineShift ?? 2;
      drawAsciiRuns(this, glyph.rowBytes ?? glyph.bytes, xi, yi + shift, color);
      return glyphAdvance(glyph);
    }
    this.drawFallbackBox(x, y, 11, 11, color);
    return glyphAdvance(glyph);
  }

  /**
   * @param {any} font
   * @param {string} text
   * @param {number} x
   * @param {number} y
   * @param {any} [opts]
   */
  drawTextLine(font, text, x, y, opts = {}) {
    if (typeof text !== 'string') throw new TypeError('font: text must be a string');
    requireFont(font);
    if (!Number.isInteger(x) || !Number.isInteger(y)) {
      throw new TypeError('font: x/y must be integers');
    }
    const { color = '#ffffff', align = 'left', boxWidth = null } = opts ?? {};
    if (align !== 'left' && align !== 'center') {
      throw new RangeError("font: align must be 'left' or 'center'");
    }
    if (align === 'center' && (!Number.isInteger(boxWidth) || boxWidth < 0)) {
      throw new TypeError('font: boxWidth integer required for center');
    }
    let width = 0;
    for (const ch of text) width += glyphAdvance(font.glyphForChar(ch));
    const pen = align === 'center' ? x + ((boxWidth - width) >> 1) : x;
    let offset = 0;
    let drawn = 0;
    for (const ch of text) {
      this.drawGlyph(font, ch, pen + offset, y, color);
      offset += glyphAdvance(font.glyphForChar(ch));
      drawn += 1;
    }
    return Object.freeze({ width, drawn });
  }

  /**
   * @param {any} font
   * @param {any} pageOrLines
   * @param {number} x
   * @param {number} y
   * @param {any} [opts]
   */
  drawTextPage(font, pageOrLines, x, y, opts = {}) {
    requireFont(font);
    const lines = Array.isArray(pageOrLines) ? pageOrLines : pageOrLines?.lines;
    if (!Array.isArray(lines)) throw new TypeError('fb565: drawTextPage lines required');
    const {
      defaultColor = '#ffffff',
      colorOverride = null,
      lineHeight = 15,
      drawIcon = null,
    } = opts ?? {};
    const pageOpts = { x, y, lineIndex: 0, defaultColor, colorOverride, lineHeight, drawIcon };
    let drawn = 0;
    let icons = 0;
    for (let li = 0; li < lines.length; li += 1) {
      const line = lines[li];
      const items = line?.items ?? line;
      pageOpts.lineIndex = li;
      for (const item of items) {
        const kind = drawPageItem(this, font, item, pageOpts);
        if (kind === 'icon') icons += 1;
        if (kind === 'glyph') drawn += 1;
      }
    }
    return Object.freeze({ drawn, icons });
  }

  clone() {
    const copy = new (/** @type {any} */ (this.constructor))(this.width, this.height, {
      kind: this.kind,
      workingExpansion: this.workingExpansion,
    });
    copy.words.set(this.words);
    copy.clip = { ...this.clip };
    copy._clipStack = this._clipStack.map((entry) => ({ ...entry }));
    return copy;
  }

  /**
   * @param {any} other
   */
  copyFrom(other) {
    const src = unwrapFramebuffer(other);
    const valid = src && src.width === this.width && src.height === this.height
      && src.words && src.words.length === this.words.length;
    if (!valid) throw new TypeError('fb565: copyFrom expects a same-size framebuffer');
    this.words.set(src.words);
    this.markDirty();
  }

  /**
   * @param {any} [out]
   */
  toRgb565LeBytes(out) {
    const needed = this.width * this.height * 2;
    const bytes = outBytesOrNew(out, needed);
    for (let i = 0; i < this.words.length; i += 1) {
      const word = this.words[i];
      bytes[2 * i] = word & 0xff;
      bytes[2 * i + 1] = word >> 8;
    }
    return bytes;
  }

  /**
   * @param {any} [out]
   */
  toWorkingRgba(out) {
    const needed = this.width * this.height * 4;
    const bytes = outClampedOrNew(out, needed);
    const replicate = this.workingExpansion === 'replicate';
    let o = 0;
    for (let i = 0; i < this.words.length; i += 1, o += 4) {
      const word = this.words[i];
      if (replicate) {
        bytes[o] = UP5_REPLICATE[word >>> 11];
        bytes[o + 1] = UP6_REPLICATE[(word >>> 5) & 0x3f];
        bytes[o + 2] = UP5_REPLICATE[word & 0x1f];
      } else {
        bytes[o] = (word >>> 11) << 3;
        bytes[o + 1] = ((word >>> 5) & 0x3f) << 2;
        bytes[o + 2] = (word & 0x1f) << 3;
      }
      bytes[o + 3] = 255;
    }
    return bytes;
  }

  /**
   * @param {any} [out]
   */
  toDisplayRgba(out) {
    const needed = this.width * this.height * 4;
    const bytes = outClampedOrNew(out, needed);
    let o = 0;
    for (let i = 0; i < this.words.length; i += 1, o += 4) {
      const s = this.words[i] << 2;
      bytes[o] = DISPLAY_RGBA_BYTES[s];
      bytes[o + 1] = DISPLAY_RGBA_BYTES[s + 1];
      bytes[o + 2] = DISPLAY_RGBA_BYTES[s + 2];
      bytes[o + 3] = 255;
    }
    return bytes;
  }
}

/**
 * @param {any} out
 * @param {number} needed
 */
function outBytesOrNew(out, needed) {
  if (out === undefined || out === null) return new Uint8Array(needed);
  if (out.byteLength < needed) throw new RangeError('fb565: output buffer too small');
  if (out instanceof Uint8Array) return out;
  return new Uint8Array(out.buffer, out.byteOffset, needed);
}

/**
 * @param {any} out
 * @param {number} needed
 */
function outClampedOrNew(out, needed) {
  if (out === undefined || out === null) return new Uint8ClampedArray(needed);
  if (out.byteLength < needed) throw new RangeError('fb565: output buffer too small');
  if (out instanceof Uint8ClampedArray) return out;
  return new Uint8ClampedArray(out.buffer, out.byteOffset, needed);
}

/**
 * @param {any} src
 * @param {any} o
 */
function blitGeometry(src, o) {
  const sx = Math.max(0, Math.trunc(o.sx ?? 0));
  const sy = Math.max(0, Math.trunc(o.sy ?? 0));
  const sw = Math.min(Math.trunc(o.sw ?? (src.width - sx)), src.width - sx);
  const sh = Math.min(Math.trunc(o.sh ?? (src.height - sy)), src.height - sy);
  const dw = Math.trunc(o.dw ?? sw);
  const dh = Math.trunc(o.dh ?? sh);
  if (sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0) return null;
  return {
    sx, sy, sw, sh, dw, dh,
    flipH: o.flipH === true,
    flipV: o.flipV === true,
  };
}

/**
 * @param {any} fb
 * @param {any} src
 * @param {any} geom
 * @param {any} scratch
 * @param {any} rowInfo
 * @param {any} blend
 */
function paintBlitRow(fb, src, geom, scratch, rowInfo, blend) {
  let v = Math.floor((rowInfo.dyOff * geom.sh) / geom.dh);
  if (geom.flipV) v = geom.sh - 1 - v;
  const srcY = geom.sy + v;
  if (srcY < 0 || srcY >= src.height) return;
  let p = rowInfo.row * fb.width + rowInfo.left;
  for (let col = rowInfo.left; col < rowInfo.right; col += 1, p += 1) {
    let u = Math.floor(((col - rowInfo.destX) * geom.sw) / geom.dw);
    if (geom.flipH) u = geom.sw - 1 - u;
    const srcX = geom.sx + u;
    if (srcX < 0 || srcX >= src.width) continue;
    readSourcePixel(src, srcY * src.width + srcX, scratch);
    fb.words[p] = blendedBlitWord(fb.words[p], scratch, blend.alpha, blend.nativeAlpha);
  }
}

/**
 * @param {number} dstWord
 * @param {any} scratch
 * @param {number} alpha
 * @param {boolean} nativeAlpha
 */
function blendedBlitWord(dstWord, scratch, alpha, nativeAlpha) {
  if (scratch.a === 0) return dstWord;
  if (alpha >= 255 && scratch.a >= 255) return scratch.word;
  if (nativeAlpha) return blendNativeWord(dstWord, scratch.r, scratch.g, scratch.b, alpha);
  const effA = Math.round((scratch.a * alpha) / 255);
  if (effA <= 0) return dstWord;
  if (effA >= 255) return scratch.word;
  return blendCanvasWord(dstWord, scratch.r, scratch.g, scratch.b, effA);
}

/**
 * @param {any} fb
 * @param {any} src
 * @param {any} scratch
 * @param {any} rowInfo
 */
function paintScreenRow(fb, src, scratch, rowInfo) {
  if (rowInfo.srcY < 0 || rowInfo.srcY >= src.height) return;
  let p = rowInfo.row * fb.width + rowInfo.left;
  for (let col = rowInfo.left; col < rowInfo.right; col += 1, p += 1) {
    const srcX = rowInfo.cropX + (col - rowInfo.destX);
    if (srcX < 0 || srcX >= src.width) continue;
    readSourcePixel(src, rowInfo.srcY * src.width + srcX, scratch);
    if (scratch.a === 0) continue;
    fb.words[p] = screenBlendWord(fb.words[p], scratch.r >> 3, scratch.g >> 2, scratch.b >> 3);
  }
}

/* --------------------------------------------------------- context shim */

/**
 * @param {any} value
 */
function clampAlpha01(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  if (n < 0) return 0;
  return n > 1 ? 1 : n;
}

/**
 * @param {any} style
 * @param {any} globalAlpha
 */
function styleRgba(style, globalAlpha) {
  let rgba;
  try {
    rgba = parseCssColor(style);
  } catch {
    rgba = [0, 0, 0, 255];
  }
  const a = Math.round(rgba[3] * clampAlpha01(globalAlpha));
  return [rgba[0], rgba[1], rgba[2], clamp255(a)];
}

/**
 * @param {any} m
 * @param {number} x
 * @param {number} y
 */
function transformPoint(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/**
 * @param {any} m
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 */
function transformBounds(m, x, y, w, h) {
  const [x1, y1] = transformPoint(m, x, y);
  const [x2, y2] = transformPoint(m, x + w, y + h);
  return [
    Math.min(x1, x2),
    Math.min(y1, y2),
    Math.abs(x2 - x1),
    Math.abs(y2 - y1),
  ];
}

/**
 * @param {any} art
 */
function validatePatternArt(art) {
  if (art === null || art === undefined) {
    throw new TypeError('fb565: createPattern art required');
  }
  if (typeof art !== 'object' && typeof art !== 'function') {
    throw new TypeError('fb565: createPattern art must be an image');
  }
  if (art.broken === true) {
    throw new TypeError('fb565: createPattern art is broken');
  }
  const imageLike = typeof art.complete === 'boolean' || 'naturalWidth' in art;
  if (imageLike) {
    if (art.complete === true && art.naturalWidth > 0 && art.naturalHeight > 0) return;
    throw new TypeError('fb565: createPattern art is pending or empty');
  }
  if (art.width > 0 && art.height > 0) return;
  throw new TypeError('fb565: createPattern art has no size');
}

/**
 * @param {any} ctx
 * @param {any} st
 * @param {any} img
 * @param {any[]} args
 */
function shimDrawImage(ctx, st, img, args) {
  let sx = 0;
  let sy = 0;
  let sw = null;
  let sh = null;
  let dx = 0;
  let dy = 0;
  let dw = null;
  let dh = null;
  if (args.length === 2) {
    [dx, dy] = args;
  } else if (args.length === 4) {
    [dx, dy, dw, dh] = args;
  } else if (args.length === 8) {
    [sx, sy, sw, sh, dx, dy, dw, dh] = args;
  } else {
    throw new TypeError('fb565: drawImage expects (img,dx,dy[,dw,dh]) or the 9-arg form');
  }
  const src = resolveBlitSource(img);
  const effSw = sw ?? src.width;
  const effSh = sh ?? src.height;
  const effDw = dw ?? effSw;
  const effDh = dh ?? effSh;
  let flipH = st.transform[0] < 0;
  let flipV = st.transform[3] < 0;
  let srcSw = effSw;
  let srcSh = effSh;
  if (srcSw < 0) { srcSw = -srcSw; flipH = !flipH; }
  if (srcSh < 0) { srcSh = -srcSh; flipV = !flipV; }
  const [bx, by, bw, bh] = transformBounds(st.transform, dx, dy, effDw, effDh);
  const alpha = Math.round(clampAlpha01(ctx.globalAlpha) * 255);
  st.fb.blitImage(img, bx, by, {
    sx, sy, sw: srcSw, sh: srcSh, dw: bw, dh: bh, flipH, flipV, alpha, nativeAlpha: false,
  });
}

/**
 * @param {any} st
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 */
function shimGetImageData(st, x, y, w, h) {
  const xi = Math.trunc(x);
  const yi = Math.trunc(y);
  const wi = Math.trunc(w);
  const hi = Math.trunc(h);
  if (wi <= 0 || hi <= 0) throw new RangeError('fb565: getImageData dimensions must be positive');
  const data = new Uint8ClampedArray(wi * hi * 4);
  for (let row = 0; row < hi; row += 1) {
    paintGetRow(st.fb, data, { xi, fy: yi + row, wi, offset: row * wi * 4, workingExpansion: st.workingExpansion });
  }
  return { width: wi, height: hi, data };
}

/**
 * @param {any} fb
 * @param {any} data
 * @param {any} rowInfo
 */
function paintGetRow(fb, data, rowInfo) {
  const { xi, fy, wi, offset, workingExpansion } = rowInfo;
  const replicate = workingExpansion === 'replicate';
  let o = offset;
  for (let col = 0; col < wi; col += 1, o += 4) {
    const fx = xi + col;
    if (fx < 0 || fy < 0 || fx >= fb.width || fy >= fb.height) continue;
    const word = fb.words[fy * fb.width + fx];
    if (replicate) {
      data[o] = UP5_REPLICATE[word >>> 11];
      data[o + 1] = UP6_REPLICATE[(word >>> 5) & 0x3f];
      data[o + 2] = UP5_REPLICATE[word & 0x1f];
    } else {
      data[o] = (word >>> 11) << 3;
      data[o + 1] = ((word >>> 5) & 0x3f) << 2;
      data[o + 2] = (word & 0x1f) << 3;
    }
    data[o + 3] = 255;
  }
}

/**
 * @param {any} fb
 * @param {any} imageData
 * @param {number} x
 * @param {number} y
 */
function shimPutImageData(fb, imageData, x, y) {
  if (!imageData || typeof imageData !== 'object' || !imageData.data
    || !Number.isInteger(imageData.width) || !Number.isInteger(imageData.height)) {
    throw new TypeError('fb565: putImageData expects an ImageData-like object');
  }
  if (!fb.words) throw new TypeError('fb565: putImageData target has no words');
  const xi = Math.trunc(x);
  const yi = Math.trunc(y);
  const data = imageData.data;
  for (let row = 0; row < imageData.height; row += 1) {
    paintPutRow(fb, data, imageData.width, xi, yi + row, row * imageData.width * 4);
  }
  fb.markDirty?.();
}

/**
 * @param {any} fb
 * @param {any} data
 * @param {number} srcW
 * @param {number} xi
 * @param {number} fy
 * @param {number} offset
 */
function paintPutRow(fb, data, srcW, xi, fy, offset) {
  if (fy < 0 || fy >= fb.height) return;
  let o = offset;
  for (let col = 0; col < srcW; col += 1, o += 4) {
    const fx = xi + col;
    if (fx < 0 || fx >= fb.width) continue;
    fb.words[fy * fb.width + fx] = pack565(data[o], data[o + 1], data[o + 2]);
  }
}

/**
 * @param {any} ctx
 * @param {any} st
 */
function shimSave(ctx, st) {
  st.stack.push({
    fillStyle: ctx.fillStyle,
    strokeStyle: ctx.strokeStyle,
    globalAlpha: ctx.globalAlpha,
    lineWidth: ctx.lineWidth,
    imageSmoothingEnabled: ctx.imageSmoothingEnabled,
    font: ctx.font,
    textAlign: ctx.textAlign,
    globalCompositeOperation: ctx.globalCompositeOperation,
    transform: [...st.transform],
  });
  if (typeof st.fb.saveClip === 'function') st.fb.saveClip();
}

/**
 * @param {any} ctx
 * @param {any} st
 */
function shimRestore(ctx, st) {
  const state = st.stack.pop();
  if (!state) return;
  ctx.fillStyle = state.fillStyle;
  ctx.strokeStyle = state.strokeStyle;
  ctx.globalAlpha = state.globalAlpha;
  ctx.lineWidth = state.lineWidth;
  ctx.imageSmoothingEnabled = state.imageSmoothingEnabled;
  ctx.font = state.font;
  ctx.textAlign = state.textAlign;
  ctx.globalCompositeOperation = state.globalCompositeOperation;
  st.transform = [...state.transform];
  if (typeof st.fb.restoreClip === 'function') st.fb.restoreClip();
}

/**
 * @param {any} st
 */
function shimClosePath(st) {
  if (!st.currentPoint || !st.startPoint) return;
  st.segments.push({
    x1: st.currentPoint.x, y1: st.currentPoint.y,
    x2: st.startPoint.x, y2: st.startPoint.y,
  });
  st.currentPoint = { ...st.startPoint };
}

/**
 * @param {any} st
 */
function shimApplyClip(st) {
  for (const r of st.pendingRects) {
    const [bx, by, bw, bh] = transformBounds(st.transform, r.x, r.y, r.w, r.h);
    if (typeof st.fb.setClip === 'function') st.fb.setClip(bx, by, bw, bh);
  }
}

/**
 * @param {any} st
 * @param {number} dx
 * @param {number} dy
 */
function shimTranslate(st, dx, dy) {
  const m = st.transform;
  st.transform = [
    m[0], m[1], m[2], m[3],
    m[4] + m[0] * dx + m[2] * dy,
    m[5] + m[1] * dx + m[3] * dy,
  ];
}

/**
 * @param {any} st
 * @param {number} sx
 * @param {number} sy
 */
function shimScale(st, sx, sy) {
  const m = st.transform;
  st.transform = [m[0] * sx, m[1] * sx, m[2] * sy, m[3] * sy, m[4], m[5]];
}

/**
 * @param {any} ctx
 * @param {any} st
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 */
function shimFillRect(ctx, st, x, y, w, h) {
  const [bx, by, bw, bh] = transformBounds(st.transform, x, y, w, h);
  st.fb.fillRectRgb(bx, by, bw, bh, styleRgba(ctx.fillStyle, ctx.globalAlpha));
}

/**
 * @param {any} ctx
 * @param {any} st
 */
function shimFillPath(ctx, st) {
  const color = styleRgba(ctx.fillStyle, ctx.globalAlpha);
  for (const r of st.pendingRects) {
    const [bx, by, bw, bh] = transformBounds(st.transform, r.x, r.y, r.w, r.h);
    st.fb.fillRectRgb(bx, by, bw, bh, color);
  }
}

/**
 * Canvas2D `.5` crisp-stroke convention: fractional origins (legacy
 * painters call `strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)`) expand to
 * the inclusive integer bounds so right/bottom edges are not lost.
 */
/**
 * @param {number} bx
 * @param {number} by
 * @param {number} bw
 * @param {number} bh
 */
function crispStrokeBounds(bx, by, bw, bh) {
  if (Math.floor(bx) === bx && Math.floor(by) === by) return [bx, by, bw, bh];
  const x0 = Math.floor(bx);
  const y0 = Math.floor(by);
  if (bw <= 0 || bh <= 0) return [x0, y0, 0, 0];
  const w0 = Math.floor(bx + bw) - x0 + 1;
  const h0 = Math.floor(by + bh) - y0 + 1;
  return [x0, y0, w0, h0];
}

/**
 * @param {any} ctx
 * @param {any} st
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 */
function shimStrokeRect(ctx, st, x, y, w, h) {
  const [bx, by, bw, bh] = transformBounds(st.transform, x, y, w, h);
  const [x0, y0, w0, h0] = crispStrokeBounds(bx, by, bw, bh);
  const color = styleRgba(ctx.strokeStyle, ctx.globalAlpha);
  const lw = Math.max(1, Math.trunc(ctx.lineWidth) || 1);
  for (let i = 0; i < lw; i += 1) {
    st.fb.strokeRect(x0 + i, y0 + i, Math.max(0, w0 - 2 * i), Math.max(0, h0 - 2 * i), color);
  }
}

/**
 * @param {any} st
 * @param {number} x
 * @param {number} y
 */
function shimLineTo(st, x, y) {
  if (!st.currentPoint) {
    st.currentPoint = { x, y };
    st.startPoint = { x, y };
    return;
  }
  st.segments.push({ x1: st.currentPoint.x, y1: st.currentPoint.y, x2: x, y2: y });
  st.currentPoint = { x, y };
}

/**
 * @param {any} ctx
 * @param {any} st
 */
function shimStrokePath(ctx, st) {
  const color = styleRgba(ctx.strokeStyle, ctx.globalAlpha);
  for (const r of st.pendingRects) {
    const [bx, by, bw, bh] = transformBounds(st.transform, r.x, r.y, r.w, r.h);
    st.fb.strokeRect(bx, by, bw, bh, color);
  }
  for (const seg of st.segments) {
    const [x1, y1] = transformPoint(st.transform, seg.x1, seg.y1);
    const [x2, y2] = transformPoint(st.transform, seg.x2, seg.y2);
    st.fb.drawLine(x1, y1, x2, y2, color);
  }
}

/**
 * @param {number} w
 * @param {number} h
 */
function shimCreateImageData(w, h) {
  const wi = Math.trunc(w);
  const hi = Math.trunc(h);
  if (!(wi > 0) || !(hi > 0)) {
    throw new RangeError('fb565: createImageData dimensions must be positive');
  }
  return { width: wi, height: hi, data: new Uint8ClampedArray(wi * hi * 4) };
}

/**
 * Canvas2D-compatible synchronous shim backed directly by `fb`.
 * Drawing honours the current transform and `fb.clip`; `getImageData`
 * and `putImageData` ignore both, matching the Canvas2D spec.
 *
 * @param {any} fb
 * @param {{ workingExpansion?: string }} [options]
 */
export function createFb565ContextShim(fb, { workingExpansion } = {}) {
  if (!fb || typeof fb !== 'object' || !Number.isInteger(fb.width) || !Number.isInteger(fb.height)) {
    throw new TypeError('fb565: createFb565ContextShim expects a framebuffer');
  }
  /** @type {any} */ const st = {
    fb,
    workingExpansion: normalizeWorkingExpansion(workingExpansion ?? fb.workingExpansion),
    transform: [1, 0, 0, 1, 0, 0],
    stack: [],
    pendingRects: [],
    segments: [],
    currentPoint: null,
    startPoint: null,
  };
  /** @type {any} */ const canvas = { width: fb.width, height: fb.height, fb };
  const ctx = {
    canvas,
    fb,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    lineWidth: 1,
    imageSmoothingEnabled: false,
    font: '14px sans-serif',
    textAlign: 'left',
    globalCompositeOperation: 'source-over',

    save() { shimSave(ctx, st); },
    restore() { shimRestore(ctx, st); },

    beginPath() {
      st.pendingRects = [];
      st.segments = [];
      st.currentPoint = null;
      st.startPoint = null;
    },

    closePath() { shimClosePath(st); },
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     */
    rect(x, y, w, h) { st.pendingRects.push({ x, y, w, h }); },
    clip() { shimApplyClip(st); },
    /**
     * @param {number} dx
     * @param {number} dy
     */
    translate(dx, dy) { shimTranslate(st, dx, dy); },
    /**
     * @param {number} sx
     * @param {number} sy
     */
    scale(sx, sy) { shimScale(st, sx, sy); },

    /**
     * @param {number} a
     * @param {number} b
     * @param {number} c
     * @param {number} d
     * @param {number} e
     * @param {number} f
     */
    setTransform(a, b, c, d, e, f) {
      st.transform = [a ?? 1, b ?? 0, c ?? 0, d ?? 1, e ?? 0, f ?? 0];
    },

    getTransform() {
      const [a, b, c, d, e, f] = st.transform;
      return { a, b, c, d, e, f };
    },

    resetTransform() { st.transform = [1, 0, 0, 1, 0, 0]; },

    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     */
    clearRect(x, y, w, h) {
      const [bx, by, bw, bh] = transformBounds(st.transform, x, y, w, h);
      fb.fillRect565(bx, by, bw, bh, 0);
    },

    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     */
    fillRect(x, y, w, h) { shimFillRect(ctx, st, x, y, w, h); },
    fill() { shimFillPath(ctx, st); },
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     */
    strokeRect(x, y, w, h) { shimStrokeRect(ctx, st, x, y, w, h); },

    /**
     * @param {number} x
     * @param {number} y
     */
    moveTo(x, y) {
      st.currentPoint = { x, y };
      st.startPoint = { x, y };
    },

    /**
     * @param {number} x
     * @param {number} y
     */
    lineTo(x, y) { shimLineTo(st, x, y); },
    stroke() { shimStrokePath(ctx, st); },
    /**
     * @param {any} img
     * @param {...any} args
     */
    drawImage(img, ...args) { shimDrawImage(ctx, st, img, args); },
    /**
     * @param {number} w
     * @param {number} h
     */
    createImageData(w, h) { return shimCreateImageData(w, h); },
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     */
    getImageData(x, y, w, h) { return shimGetImageData(st, x, y, w, h); },
    /**
     * @param {any} imageData
     * @param {number} x
     * @param {number} y
     */
    putImageData(imageData, x, y) { shimPutImageData(fb, imageData, x, y); },
    fillText() {},
    strokeText() {},

    /**
     * @param {any} art
     * @param {any} repetition
     */
    createPattern(art, repetition) {
      validatePatternArt(art);
      return { kind: `${fb.kind ?? 'fb565'}-pattern`, source: art, repetition: repetition ?? 'repeat' };
    },
  };
  canvas.getContext = () => ctx;
  return ctx;
}
