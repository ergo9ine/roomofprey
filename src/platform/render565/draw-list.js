// @ts-check
// Pure declarative draw-list IR for Pack 1 fb565 rendering.
//
// Ops are frozen plain objects built by the op* constructors below.
// executeDrawList replays them against any duck-typed framebuffer with
// the Rop1Fb565 method surface. This module has no imports and touches
// no platform globals, so it stays usable in tests and workers alike.

export const ROP1_DRAW_LIST_SCHEMA = 'rop1-draw-list/1';

const MAX_DIFFS = 50;

/**
 * @param {any} value
 */
function freezeArrayCopy(value) {
  return Array.isArray(value) ? Object.freeze([...value]) : value;
}

/**
 * @param {any} color
 */
function freezeRgbCopy(color) {
  if (!Array.isArray(color)) return color;
  return Object.freeze([color[0], color[1], color[2]]);
}

/**
 * @param {{ x: number, y: number, w: number, h: number }} rect
 */
function freezeRectCopy(rect) {
  return Object.freeze({ x: rect.x, y: rect.y, w: rect.w, h: rect.h });
}

/**
 * @param {any} items
 */
function freezeGlyphItems(items) {
  const list = Array.isArray(items) ? items : [];
  return Object.freeze(list.map((item) => Object.freeze({ ...item })));
}

export function opClear(word = 0) {
  return Object.freeze({ op: 'clear', word: word & 0xffff });
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} word
 */
export function opFillRect565(x, y, w, h, word) {
  return Object.freeze({ op: 'fillRect565', x, y, w, h, word: word & 0xffff });
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {any} color
 */
export function opFillRect(x, y, w, h, color) {
  return Object.freeze({ op: 'fillRect', x, y, w, h, color: freezeArrayCopy(color) });
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} alpha
 * @param {any} [color]
 */
export function opFillAlphaRect(x, y, w, h, alpha, color = [0, 0, 0]) {
  return Object.freeze({ op: 'fillAlphaRect', x, y, w, h, alpha, color: freezeRgbCopy(color) });
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {any} color
 */
export function opStrokeRect(x, y, w, h, color) {
  return Object.freeze({ op: 'strokeRect', x, y, w, h, color });
}

/**
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {any} color
 */
export function opDrawLine(x0, y0, x1, y1, color) {
  return Object.freeze({ op: 'drawLine', x0, y0, x1, y1, color });
}

/**
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @param {{ sx?: number, sy?: number, sw?: number | null, sh?: number | null, dw?: number | null, dh?: number | null, flipH?: boolean, flipV?: boolean, alpha?: number, nativeAlpha?: boolean }} [opts]
 */
export function opBlit(image, x, y, opts = {}) {
  return Object.freeze({
    op: 'blit',
    image,
    x,
    y,
    sx: opts.sx ?? 0,
    sy: opts.sy ?? 0,
    sw: opts.sw ?? null,
    sh: opts.sh ?? null,
    dw: opts.dw ?? null,
    dh: opts.dh ?? null,
    flipH: opts.flipH === true,
    flipV: opts.flipV === true,
    alpha: opts.alpha ?? 255,
    nativeAlpha: opts.nativeAlpha === true,
  });
}

/**
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @param {{ x: number, y: number, w: number, h: number }} crop
 */
export function opBlitScreenClip(image, x, y, crop) {
  return Object.freeze({ op: 'blitScreenClip', image, x, y, crop: freezeRectCopy(crop) });
}

/**
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius
 * @param {{ x: number, y: number, w: number, h: number } | null} [clip]
 * @param {any} [opts]
 */
export function opMaskShape(cx, cy, radius, clip = null, opts = {}) {
  return Object.freeze({
    op: 'maskShape',
    cx,
    cy,
    radius,
    clip: clip ? freezeRectCopy(clip) : null,
    closedDisc: opts === true || opts?.closedDisc === true,
  });
}

/**
 * @param {any} items
 * @param {number} x
 * @param {number} y
 * @param {{ color?: string }} [opts]
 */
export function opGlyphs(items, x, y, opts = {}) {
  return Object.freeze({
    op: 'glyphs',
    items: freezeGlyphItems(items),
    x,
    y,
    color: opts.color ?? '#ffffff',
  });
}

/**
 * @param {any} text
 * @param {number} x
 * @param {number} y
 * @param {{ color?: string, align?: string, boxWidth?: number | null }} [opts]
 */
export function opTextLine(text, x, y, opts = {}) {
  return Object.freeze({
    op: 'textLine',
    text: String(text),
    x,
    y,
    color: opts.color ?? '#ffffff',
    align: opts.align ?? 'left',
    boxWidth: opts.boxWidth ?? null,
  });
}

/**
 * @param {any} page
 * @param {number} x
 * @param {number} y
 * @param {{ defaultColor?: string, colorOverride?: any, lineHeight?: number, icons?: any }} [opts]
 */
export function opTextPage(page, x, y, opts = {}) {
  return Object.freeze({
    op: 'textPage',
    page,
    x,
    y,
    defaultColor: opts.defaultColor ?? '#ffffff',
    colorOverride: opts.colorOverride ?? null,
    lineHeight: opts.lineHeight ?? 15,
    icons: opts.icons ?? null,
  });
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 */
export function opClipPush(x, y, w, h) {
  return Object.freeze({ op: 'clipPush', x, y, w, h });
}

export function opClipPop() {
  return Object.freeze({ op: 'clipPop' });
}

export function createDrawRecorder({ owner = 'rop1', tag = '' } = {}) {
  /** @type {any[]} */ let ops = [];
  return {
    /**
     * @param {any} op
     * @returns {any}
     */
    push(op) {
      if (!op || typeof op.op !== 'string') {
        throw new TypeError('draw-list: push(op) requires an op object with a string op');
      }
      ops.push(op);
      return op;
    },
    clear() {
      ops = [];
    },
    get length() {
      return ops.length;
    },
    snapshot() {
      return Object.freeze({
        schema: ROP1_DRAW_LIST_SCHEMA,
        owner,
        tag,
        ops: Object.freeze([...ops]),
      });
    },
  };
}

/**
 * @param {any} list
 * @returns {any[]}
 */
function opsOf(list) {
  if (Array.isArray(list)) return list;
  if (list && typeof list === 'object' && Array.isArray(list.ops)) return list.ops;
  return [];
}

/**
 * @param {any} list
 * @returns {any[]}
 */
function requireOps(list) {
  if (Array.isArray(list)) return list;
  if (list && Array.isArray(list.ops)) return list.ops;
  throw new TypeError('draw-list: expected an ops array or a { ops } envelope');
}

/**
 * @param {any} ctx
 * @param {string} opName
 */
function requireFont(ctx, opName) {
  if (!ctx.font) throw new Error(`draw-list: ${opName} requires a font`);
}

/**
 * @param {any} fb
 * @param {any} op
 */
function handleBlit(fb, op) {
  /** @type {any} */ const opts = {
    sx: op.sx,
    sy: op.sy,
    flipH: op.flipH,
    flipV: op.flipV,
    alpha: op.alpha,
    nativeAlpha: op.nativeAlpha,
  };
  if (op.sw != null) opts.sw = op.sw;
  if (op.sh != null) opts.sh = op.sh;
  if (op.dw != null) opts.dw = op.dw;
  if (op.dh != null) opts.dh = op.dh;
  fb.blitImage(op.image, op.x, op.y, opts);
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} ctx
 */
function handleGlyphs(fb, op, ctx) {
  const items = Array.isArray(op.items) ? op.items : [];
  for (const item of items) {
    // Icon items are skipped: glyph drawing has no image fallback here.
    if (!item || item.kind === 'icon') continue;
    fb.drawGlyph(
      ctx.font,
      item.char ?? item.ch,
      op.x + (item.dx ?? item.x ?? 0),
      op.y + (item.dy ?? item.y ?? 0),
      item.color ?? op.color,
    );
  }
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} ctx
 */
function handleTextLine(fb, op, ctx) {
  requireFont(ctx, 'textLine');
  const needsNativeLeft = (op.align === 'center' || op.align === 'right') && op.boxWidth == null;
  if (needsNativeLeft && typeof ctx.font.measureLine === 'function') {
    const width = ctx.font.measureLine(op.text).width;
    const nativeWidth = width === 0 ? 0 : width + 1;
    const left = op.align === 'center' ? op.x - (nativeWidth >> 1) : op.x - nativeWidth;
    fb.drawTextLine(ctx.font, op.text, Math.trunc(left), Math.trunc(op.y), {
      color: op.color,
      align: 'left',
      boxWidth: null,
    });
    return;
  }
  fb.drawTextLine(ctx.font, op.text, Math.trunc(op.x), Math.trunc(op.y), {
    color: op.color,
    align: op.align,
    boxWidth: op.boxWidth,
  });
}

/**
 * @param {any} fallbackFb
 * @param {any} icons
 * @returns {(first: any, second: any, third: any, fourth: any) => void}
 */
function makeDrawIcon(fallbackFb, icons) {
  // fb565 may call back as (targetFb, index, x, y) or (index, x, y).
  return (first, second, third, fourth) => {
    const hasTarget = Boolean(first) && typeof first === 'object' && typeof first.blitImage === 'function';
    const targetFb = hasTarget ? first : fallbackFb;
    const index = hasTarget ? second : first;
    const px = hasTarget ? third : second;
    const py = hasTarget ? fourth : third;
    targetFb.blitImage(icons[index], Math.round(px), Math.round(py));
  };
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} ctx
 */
function handleTextPage(fb, op, ctx) {
  requireFont(ctx, 'textPage');
  const drawIcon = Array.isArray(op.icons) ? makeDrawIcon(fb, op.icons) : undefined;
  fb.drawTextPage(ctx.font, op.page, op.x, op.y, {
    defaultColor: op.defaultColor,
    colorOverride: op.colorOverride,
    lineHeight: op.lineHeight,
    drawIcon,
  });
}

/**
 * @param {any} fb
 * @param {any} op
 * @param {any} ctx
 */
function handleMaskShape(fb, op, ctx) {
  fb.maskShape(op.cx, op.cy, op.radius, op.clip, { closedDisc: op.closedDisc, policy: ctx.policy });
}

/** @type {Record<string, (fb: any, op: any, ctx: any) => any>} */
const OP_HANDLERS = Object.freeze({
  clear: (fb, op) => fb.clear(op.word),
  fillRect565: (fb, op) => fb.fillRect565(op.x, op.y, op.w, op.h, op.word),
  fillRect: (fb, op) => fb.fillRectRgb(op.x, op.y, op.w, op.h, op.color),
  fillAlphaRect: (fb, op) => fb.fillAlphaRect(op.x, op.y, op.w, op.h, op.alpha, op.color),
  strokeRect: (fb, op) => fb.strokeRect(op.x, op.y, op.w, op.h, op.color),
  drawLine: (fb, op) => fb.drawLine(op.x0, op.y0, op.x1, op.y1, op.color),
  blit: handleBlit,
  blitScreenClip: (fb, op) => fb.blitScreenClip(op.image, op.x, op.y, op.crop),
  maskShape: handleMaskShape,
  glyphs: handleGlyphs,
  textLine: handleTextLine,
  textPage: handleTextPage,
  clipPush: (fb, op) => {
    fb.saveClip();
    fb.setClip(op.x, op.y, op.w, op.h);
  },
  clipPop: (fb) => fb.restoreClip(),
});

/**
 * @param {any} fb
 * @param {any} drawListOrOps
 * @param {{ font?: any, policy?: any }} [options]
 */
export function executeDrawList(fb, drawListOrOps, { font = null, policy = null } = {}) {
  if (!fb || typeof fb !== 'object') {
    throw new TypeError('draw-list: fb must be a non-null object');
  }
  const ops = requireOps(drawListOrOps);
  const ctx = { font, policy };
  for (const op of ops) {
    const handler = op && Object.hasOwn(OP_HANDLERS, op.op) ? OP_HANDLERS[op.op] : undefined;
    if (!handler) throw new Error(`draw-list: unknown op ${String(op?.op)}`);
    handler(fb, op, ctx);
  }
  return { executed: ops.length };
}

/**
 * @param {any} value
 */
function isPlainObject(value) {
  if (!value || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * @param {any} value
 */
function hasStringId(value) {
  return Boolean(value) && typeof value === 'object' && typeof value.id === 'string';
}

/**
 * @param {any} a
 * @param {any} b
 */
function unionKeys(a, b) {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])];
}

/**
 * @param {any} expected
 * @param {any} actual
 */
function arraysEqual(expected, actual) {
  if (!Array.isArray(expected) || !Array.isArray(actual)) return false;
  if (expected.length !== actual.length) return false;
  for (let index = 0; index < expected.length; index += 1) {
    if (!valuesEqual(expected[index], actual[index])) return false;
  }
  return true;
}

/**
 * @param {any} expected
 * @param {any} actual
 */
function plainObjectsEqual(expected, actual) {
  for (const key of unionKeys(expected, actual)) {
    if (!valuesEqual(expected[key], actual[key])) return false;
  }
  return true;
}

/**
 * @param {any} expected
 * @param {any} actual
 */
function valuesEqual(expected, actual) {
  if (Object.is(expected, actual)) return true;
  if (hasStringId(expected) && hasStringId(actual)) return expected.id === actual.id;
  if (Array.isArray(expected) || Array.isArray(actual)) return arraysEqual(expected, actual);
  if (!isPlainObject(expected) || !isPlainObject(actual)) return false;
  return plainObjectsEqual(expected, actual);
}

/**
 * @param {any} expected
 * @param {any} actual
 */
function imagesEqual(expected, actual) {
  if (Object.is(expected, actual)) return true;
  return hasStringId(expected) && hasStringId(actual) && expected.id === actual.id;
}

/**
 * @param {string} field
 * @param {any} expected
 * @param {any} actual
 */
function fieldValuesEqual(field, expected, actual) {
  return field === 'image' ? imagesEqual(expected, actual) : valuesEqual(expected, actual);
}

/**
 * @param {any} expected
 * @param {any} actual
 * @param {number} index
 * @param {(entry: any) => void} record
 */
function diffOp(expected, actual, index, record) {
  if (!isPlainObject(expected) || !isPlainObject(actual)) {
    if (!valuesEqual(expected, actual)) record({ index, kind: 'op', expected, actual });
    return;
  }
  if (expected.op !== actual.op) {
    record({ index, kind: 'op', field: 'op', expected: expected.op, actual: actual.op });
    return;
  }
  for (const field of unionKeys(expected, actual)) {
    if (!fieldValuesEqual(field, expected[field], actual[field])) {
      record({ index, kind: 'field', field, expected: expected[field], actual: actual[field] });
    }
  }
}

/**
 * @param {any} expected
 * @param {any} actual
 */
export function diffDrawLists(expected, actual) {
  const expectedOps = opsOf(expected);
  const actualOps = opsOf(actual);
  /** @type {any[]} */ const diffs = [];
  /** @type {any} */ let firstDiff = null;
  let equal = true;
  /** @type {(entry: any) => void} */
  const record = (entry) => {
    equal = false;
    if (!firstDiff) firstDiff = entry;
    if (diffs.length < MAX_DIFFS) diffs.push(entry);
  };
  const common = Math.min(expectedOps.length, actualOps.length);
  for (let index = 0; index < common; index += 1) {
    diffOp(expectedOps[index], actualOps[index], index, record);
  }
  if (expectedOps.length !== actualOps.length) {
    record({ index: common, kind: 'length', field: 'length', expected: expectedOps.length, actual: actualOps.length });
  }
  return { equal, expectedCount: expectedOps.length, actualCount: actualOps.length, firstDiff, diffs };
}

/* ------------------------------------------------- structured draw lists
 * Pack-neutral envelope for `{ kind, ... }` ops: callers supply the format
 * tag and the valid-kind set. No pack constants, no platform globals. */

/**
 * @param {{ format: string, width: number, height: number, meta?: any, validKinds: Set<string>, label?: string }} options
 */
export function createStructuredDrawList({ format, width, height, meta = null, validKinds, label = 'draw-list' }) {
  /** @type {{ format: string, width: number, height: number, meta: any, ops: any[], push: (op: any) => any, clear: () => any, freeze: () => any }} */ const builder = {
    format,
    width,
    height,
    meta,
    ops: [],
    push(op) {
      if (!validKinds || typeof validKinds.has !== 'function' || !validKinds.has(op?.kind)) {
        throw new TypeError(`${label}: unknown op kind ${String(op?.kind)}`);
      }
      builder.ops.push(op);
      return builder;
    },
    clear() {
      builder.ops.length = 0;
      return builder;
    },
    freeze() {
      return Object.freeze({
        format: builder.format,
        width: builder.width,
        height: builder.height,
        meta: builder.meta,
        ops: Object.freeze(builder.ops.map((o) => Object.freeze({ ...o }))),
      });
    },
  };
  return builder;
}

/**
 * @param {any} value
 * @param {any} format
 */
export function isStructuredDrawList(value, format) {
  return Boolean(value) && value.format === format && Number.isInteger(value.width) && value.width > 0 && Number.isInteger(value.height) && value.height > 0 && Array.isArray(value.ops);
}

/**
 * @param {any} drawList
 * @param {string} format
 * @param {string} [label]
 */
export function summarizeStructuredDrawList(drawList, format, label = 'draw-list') {
  if (!isStructuredDrawList(drawList, format)) {
    throw new TypeError(`${label}: drawList required`);
  }
  /** @type {Record<string, number>} */ const byKind = {};
  for (const op of drawList.ops) {
    byKind[op.kind] = (byKind[op.kind] ?? 0) + 1;
  }
  return {
    format: drawList.format,
    width: drawList.width,
    height: drawList.height,
    total: drawList.ops.length,
    byKind,
  };
}

/**
 * @param {any} fb
 * @param {any} drawList
 * @param {any} executors
 * @param {any} [env]
 * @param {{ format?: string, label?: string }} [options]
 */
export function executeStructuredDrawList(fb, drawList, executors, env = {}, { format, label = 'draw-list' } = {}) {
  if (!isStructuredDrawList(drawList, format)) {
    throw new TypeError(`${label}: drawList required`);
  }
  if (!fb) {
    throw new TypeError(`${label}: framebuffer required`);
  }
  const e = env ?? {};
  /** @type {Record<string, number>} */ const byKind = {};
  let opsExecuted = 0;
  for (const raw of drawList.ops) {
    let op = raw;
    if (typeof e.decorate === 'function') {
      const out = e.decorate(fb, raw);
      if (out && typeof out === 'object' && typeof out.kind === 'string') {
        op = out;
      }
    }
    const exec = executors && Object.hasOwn(executors, op?.kind) ? executors[op.kind] : undefined;
    if (typeof exec !== 'function') {
      throw new TypeError(`${label}: unknown op kind ${String(op?.kind)}`);
    }
    exec(fb, op, e);
    byKind[op.kind] = (byKind[op.kind] ?? 0) + 1;
    opsExecuted += 1;
  }
  if (opsExecuted > 0) {
    fb.markDirty?.();
  }
  return { opsExecuted, byKind };
}
