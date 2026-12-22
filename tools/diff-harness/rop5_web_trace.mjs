#!/usr/bin/env node
// @ts-check
/**
 * Pack 5 web draw-trace driver (`rop5-draw-trace-v1`), pure Node.
 *
 * All modes boot Pack 5 over runtime ports with deterministic time.
 * The default probes reproduce the native form setup, tick counts and
 * inputs using the mounted gameui forms. They capture the actual painter
 * and audio output. --playthrough instead follows normal game navigation
 * and saves, which generally reach different states at different times.
 *
 * Usage:
 *   node tools/diff-harness/rop5_web_trace.mjs --list-scenarios
 *   node tools/diff-harness/rop5_web_trace.mjs --scenario <name> [--out <path>] [--out-dir <dir>]
 *   node tools/diff-harness/rop5_web_trace.mjs --all --out-dir <dir>
 *   node tools/diff-harness/rop5_web_trace.mjs --list-events
 *   node tools/diff-harness/rop5_web_trace.mjs --event-scenario <name> [--out <path>] [--out-dir <dir>]
 *   node tools/diff-harness/rop5_web_trace.mjs --all-events --out-dir <dir>
 *   node tools/diff-harness/rop5_web_trace.mjs --all-sessions --out-dir <dir>
 *   node tools/diff-harness/rop5_web_trace.mjs --scenario <name> --snapshots-dir <dir> [--out-dir <dir>] [--playthrough]
 * `--snapshots-dir` (with `--all`/`--all-events`/`--all-sessions`/`--scenario`/`--event-scenario`, with or without `--playthrough` except sessions): distinct from `--out-dir`; one UI snapshot `<scenario>.json` per successful scenario after the driver, before disposal (`playthrough-end`/`form-probe-end`/`session-probe-end`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { runEventProbe } from './rop5_event_probe.mjs';
import { runFormProbe } from './rop5_form_probe.mjs';
import { runSessionProbe, SESSION_SCENARIO_NAMES } from './rop5_session_probe.mjs';
export { SESSION_SCENARIO_NAMES };
import { bootPack5 } from '../../src/packs/rop5/index.js';
import { createRuntimePorts } from '../../src/runtime/ports.js';
import { parseRoP5Tables, getRoP5SoundFileName } from '../../src/packs/rop5/core/tables.js';
import { ROP5_FONT_METRICS } from '../../src/packs/rop5/render/font-metrics.js';
import { installRoP5SaveFixture, ROP5_SCENARIO_SAVE_MAP } from '../../tests/fixtures/rop5-saves/index.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const VIEW_W = 960;
const VIEW_H = 640;
const FRAME_MS = 33;
const DEBUG = process.env.ROP5_WEB_TRACE_DEBUG === '1';
const dbg = (...args) => { if (DEBUG) process.stderr.write(`[web-trace] ${args.join(' ')}\n`); };

// ---------------------------------------------------------------------------
// Real FreeType 2 font metrics (`src/packs/rop5/render/font-metrics.js`).
// ---------------------------------------------------------------------------

const FONT_METRICS = ROP5_FONT_METRICS;

function isWideCodePoint(cp) {
  return (cp >= 0x1100 && cp <= 0x11ff) || (cp >= 0x2e80 && cp <= 0xa4cf)
    || (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff)
    || (cp >= 0xfe30 && cp <= 0xfe6f) || (cp >= 0xff00 && cp <= 0xff60)
    || (cp >= 0x20000 && cp <= 0x2fffd) || (cp >= 0x30000 && cp <= 0x3fffd);
}

/**
 * Resolve a Canvas2D font string (+ letterSpacing) to a metrics slot.
 * Canonical sizes map 1:1 (`38px RoP5Yba` -> slot0_big, `28px` ->
 * slot0_small, `20px RoP5NanumGothic` -> slot1); an unexpected size
 * scales the slot advances proportionally.
 */
function fontSpecFor(fontStr, letterSpacingStr) {
  const s = typeof fontStr === 'string' ? fontStr : '';
  const m = /(\d+(?:\.\d+)?)\s*px/.exec(s);
  const size = m ? Math.max(1, Number(m[1])) : 20;
  let slotKey = 'slot1';
  if (/RoP5Yba/i.test(s)) slotKey = size >= 34 ? 'slot0_big' : 'slot0_small';
  else if (/RoP5NanumGothic/i.test(s)) slotKey = 'slot1';
  else if (size >= 34) slotKey = 'slot0_big';
  else if (size >= 24) slotKey = 'slot0_small';
  const slot = FONT_METRICS.slots[slotKey];
  const scale = slot.size > 0 ? size / slot.size : 1;
  const ctxLs = Number.parseFloat(String(letterSpacingStr ?? ''));
  const letterSpace = Number.isFinite(ctxLs) && ctxLs > 0 ? ctxLs : slot.letterSpace * scale;
  return {
    slotKey, slot, size, scale,
    fontSlot: slot.fontSlot,
    lineHeight: Math.max(1, Math.round(slot.lineHeight * scale)),
    baselineOffset: Math.round(slot.baselineOffset * scale),
    letterSpace,
  };
}

/** Exact per-codepoint advance sum from the FreeType 2 metric tables. */
function measureAdvancePx(text, spec) {
  const str = String(text ?? '');
  const { slot } = spec;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < str.length; i += 1) {
    const cp = str.codePointAt(i);
    if (cp === undefined) break;
    if (cp > 0xffff) i += 1;
    const ch = String.fromCodePoint(cp);
    count += 1;
    let adv;
    if (cp >= 32 && cp < 127 && slot.ascii[cp - 32] != null) adv = slot.ascii[cp - 32];
    else if (slot.hangulOverrides?.[ch] != null) adv = slot.hangulOverrides[ch];
    else if (slot.extra?.[ch] != null) adv = slot.extra[ch];
    else if (isWideCodePoint(cp)) adv = slot.hangulDefault;
    else adv = slot.ascii[63 - 32];
    sum += adv;
  }
  const scaled = spec.scale === 1 ? sum : Math.round(sum * spec.scale);
  return scaled + (count > 1 ? Math.round(spec.letterSpace * (count - 1)) : 0);
}

// ---------------------------------------------------------------------------
// Colour / matrix helpers for the recording context.
// ---------------------------------------------------------------------------

const NAMED_COLORS = Object.freeze({
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000',
  blue: '#0000ff', yellow: '#ffff00', cyan: '#00ffff', magenta: '#ff00ff',
  gray: '#808080', grey: '#808080', silver: '#c0c0c0', maroon: '#800000',
  olive: '#808000', lime: '#00ff00', aqua: '#00ffff', teal: '#008080',
  navy: '#000080', fuchsia: '#ff00ff', purple: '#800080', orange: '#ffa500',
  brown: '#a52a2a', pink: '#ffc0cb', gold: '#ffd700',
});
const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
const hex2 = (v) => clamp255(v).toString(16).padStart(2, '0');

function normalizeColor(color) {
  if (color === null || color === undefined) return null;
  if (typeof color === 'number') {
    if (!Number.isFinite(color)) return null;
    const c = color >>> 0;
    return `#${hex2((c >>> 16) & 0xff)}${hex2((c >>> 8) & 0xff)}${hex2(c & 0xff)}`;
  }
  if (typeof color !== 'string') return null;
  const s = color.trim().toLowerCase();
  if (s === '' || s === 'transparent') return null;
  if (Object.hasOwn(NAMED_COLORS, s)) return NAMED_COLORS[s];
  const hex = /^#([0-9a-f]{3,8})$/.exec(s);
  if (hex) {
    const h = hex[1];
    if (h.length === 3 || h.length === 4) return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`;
    if (h.length >= 6) return `#${h.slice(0, 6)}`;
    return null;
  }
  const rgb = /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)/.exec(s);
  if (rgb) return `#${hex2(Number(rgb[1]))}${hex2(Number(rgb[2]))}${hex2(Number(rgb[3]))}`;
  return null;
}

function colorAlpha255(value) {
  if (typeof value !== 'string') return 255;
  const s = value.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,8})$/.exec(s);
  if (hex) {
    const h = hex[1];
    if (h.length === 8) return clamp255(Number.parseInt(h.slice(6, 8), 16));
    if (h.length === 4) return clamp255(Number.parseInt(h[3], 16) * 17);
    return 255;
  }
  const rgba = /^rgba?\(\s*([^)]*)\)$/.exec(s);
  if (rgba) {
    const parts = rgba[1].split(',').map((p) => p.trim());
    if (parts.length >= 4 && parts[3] !== '') {
      const raw = parts[3].endsWith('%') ? Number.parseFloat(parts[3]) / 100 * 255 : Number.parseFloat(parts[3]) * 255;
      return Number.isFinite(raw) ? clamp255(raw) : 255;
    }
  }
  return 255;
}

const IDENTITY = [1, 0, 0, 1, 0, 0];
function multiplyMatrix(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}
function applyMatrix(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
function transformBoxOf(m, x, y, w, h) {
  const corners = [applyMatrix(m, x, y), applyMatrix(m, x + w, y), applyMatrix(m, x, y + h), applyMatrix(m, x + w, y + h)];
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const [cx, cy] of corners) {
    if (cx < minX) minX = cx;
    if (cx > maxX) maxX = cx;
    if (cy < minY) minY = cy;
    if (cy > maxY) maxY = cy;
  }
  const det = m[0] * m[3] - m[1] * m[2];
  let flip = 0;
  if (m[0] < 0 || det < 0) flip |= 1;
  if (m[3] < 0) flip |= 2;
  return {
    x: Math.round(minX), y: Math.round(minY),
    w: Math.max(0, Math.round(maxX - minX)), h: Math.max(0, Math.round(maxY - minY)),
    flip,
  };
}
function intersectClip(a, b) {
  if (!a) return b ? [...b] : null;
  if (!b) return [...a];
  const x = Math.max(a[0], b[0]);
  const y = Math.max(a[1], b[1]);
  const r = Math.min(a[0] + a[2], b[0] + b[2]);
  const bot = Math.min(a[1] + a[3], b[1] + b[3]);
  return [x, y, Math.max(0, r - x), Math.max(0, bot - y)];
}
function sanitizeError(err) {
  let msg = err?.stack ? String(err.stack).split('\n').slice(0, 3).join(' | ') : String(err?.message ?? err);
  msg = msg.split(ROOT).join('.').split(ASSETS5).join('assets5').split(path.sep).join('/');
  return msg.slice(0, 600);
}

// ---------------------------------------------------------------------------
// RecordingCanvas2D: transform/clip/state-tracking 2D context that turns
// every live painter call into a `rop5-draw-trace-v1` op. Scratch canvases
// record into private buffers; blitting one onto the main context replays
// its ops through the blit mapping.
// ---------------------------------------------------------------------------

const STYLE_PROPS = [
  'globalAlpha', 'globalCompositeOperation', 'fillStyle', 'strokeStyle',
  'lineWidth', 'font', 'textAlign', 'textBaseline', 'shadowColor',
  'shadowBlur', 'shadowOffsetX', 'shadowOffsetY', 'lineJoin', 'lineCap',
  'miterLimit', 'letterSpacing', 'filter', 'imageSmoothingEnabled',
];

// ---------------------------------------------------------------------------
// Synchronous in-place cflUiDrawOp reconciliation (no double-counting, zero
// silent dropping of genuine non-cfl-ui world/stage Canvas2D ops).
// ---------------------------------------------------------------------------

/** @param {any} a @param {any} b @param {number} [tol] @returns {boolean} */
function boxNear(a, b, tol = 3) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length < 4 || b.length < 4) return false;
  return Math.abs(Number(a[0]) - Number(b[0])) <= tol
    && Math.abs(Number(a[1]) - Number(b[1])) <= tol
    && Math.abs(Number(a[2]) - Number(b[2])) <= tol
    && Math.abs(Number(a[3]) - Number(b[3])) <= tol;
}

/** @param {any} op @param {number} [sx] @param {number} [sy] @returns {number[] | null} */
function scaledRectOf(op, sx = 1, sy = 1) {
  if (Array.isArray(op?.box) && op.box.length >= 4) {
    return [op.box[0] * sx, op.box[1] * sy, op.box[2] * sx, op.box[3] * sy];
  }
  if (Number.isFinite(op?.x) && Number.isFinite(op?.y)) {
    return [op.x * sx, op.y * sy, (op.w ?? 0) * sx, (op.h ?? 0) * sy];
  }
  return null;
}

/** Canvas2D equivalent of OpenGL `glClear` at index 0 of a painted frame. */
function isLeadingGlClearRect(op, fromCflUi, canvasW, canvasH) {
  if (fromCflUi || op?.kind !== 'rect' || op.color !== '#000000') return false;
  if (op.alpha !== 255 || op.clip !== null || op.blend !== 'source-over') return false;
  const b = op.box;
  return Array.isArray(b) && b[0] === 0 && b[1] === 0 && b[2] >= canvasW && b[3] >= canvasH;
}

/** @param {any[]} ops @param {boolean[]} flags @param {any} cflOp @param {number} sx @param {number} sy */
function reconcileCflRect(ops, flags, cflOp, sx, sy) {
  const idx = ops.length - 1;
  if (idx >= 0 && !flags[idx] && ops[idx]?.kind === 'rect') {
    const rawBox = scaledRectOf(ops[idx], 1, 1);
    const wantBox = scaledRectOf(cflOp, sx, sy);
    if (boxNear(rawBox, wantBox, 3)) {
      ops[idx] = cflOp;
      flags[idx] = true;
      return;
    }
  }
  ops.push(cflOp);
  flags.push(true);
}

/** @param {any[]} ops @param {boolean[]} flags @param {any} cflOp @param {number} sx @param {number} sy */
function reconcileCflImageOrSprite(ops, flags, cflOp, sx, sy) {
  let start = ops.length;
  while (start > 0) {
    const prev = ops[start - 1];
    const isRun = prev && (prev.kind === 'image' || (prev.kind === 'sprite' && flags[start - 1]));
    if (!isRun) break;
    start -= 1;
  }
  // Transparent sprite parts have no drawImage call to replace. Preserve
  // their position in the part stream without stealing the next bitmap.
  if (cflOp.kind === 'sprite' && cflOp.alpha === 0) {
    while (start < ops.length && flags[start]) start += 1;
    ops.splice(start, 0, cflOp);
    flags.splice(start, 0, true);
    return;
  }
  const wantBox = scaledRectOf(cflOp, sx, sy);
  let fallbackIdx = -1;
  for (let i = start; i < ops.length; i += 1) {
    if (flags[i] || ops[i]?.kind !== 'image') continue;
    const imgMatch = !Number.isInteger(cflOp?.imgNo) || !Number.isInteger(ops[i]?.imgNo)
      || ops[i].imgNo === cflOp.imgNo;
    if (!imgMatch) continue;
    if (boxNear(scaledRectOf(ops[i], 1, 1), wantBox, 3)) {
      ops[i] = cflOp;
      flags[i] = true;
      return;
    }
    if (fallbackIdx < 0) fallbackIdx = i;
  }
  if (fallbackIdx >= 0) {
    ops[fallbackIdx] = cflOp;
    flags[fallbackIdx] = true;
    return;
  }
  ops.push(cflOp);
  flags.push(true);
}

/** @param {any[]} ops @param {boolean[]} flags @param {any} cflOp */
function reconcileCflNumber(ops, flags, cflOp) {
  let start = ops.length;
  while (start > 0 && !flags[start - 1] && ops[start - 1]?.kind === 'image') {
    if (Number.isInteger(cflOp?.setNo) && Number.isInteger(ops[start - 1]?.setNo)
      && ops[start - 1].setNo !== cflOp.setNo) break;
    start -= 1;
  }
  if (start < ops.length) {
    ops.splice(start, ops.length - start, cflOp);
    flags.splice(start, flags.length - start, true);
    return;
  }
  ops.push(cflOp);
  flags.push(true);
}

/** @param {any[]} ops @param {boolean[]} flags @param {any} cflOp */
function reconcileCflText(ops, flags, cflOp) {
  let start = ops.length;
  while (start > 0 && !flags[start - 1] && ops[start - 1]?.kind === 'text') {
    start -= 1;
  }
  if (start < ops.length) {
    ops.splice(start, ops.length - start, cflOp);
    flags.splice(start, flags.length - start, true);
    return;
  }
  ops.push(cflOp);
  flags.push(true);
}

/** @param {any[]} ops @param {boolean[]} flags @param {any} cflOp @param {number} sx @param {number} sy */
function reconcileCflUiOp(ops, flags, cflOp, sx, sy) {
  const kind = cflOp?.kind;
  if (kind === 'rect') reconcileCflRect(ops, flags, cflOp, sx, sy);
  else if (kind === 'sprite' || kind === 'image') reconcileCflImageOrSprite(ops, flags, cflOp, sx, sy);
  else if (kind === 'number') reconcileCflNumber(ops, flags, cflOp);
  else if (kind === 'text') reconcileCflText(ops, flags, cflOp);
  else {
    ops.push(cflOp);
    flags.push(true);
  }
}

function parseDrawImageArgs(args, drawableMetaOf) {
  const img = args[0];
  let srcRect = null;
  let dx = 0; let dy = 0; let dw = 0; let dh = 0;
  if (args.length >= 9) {
    srcRect = args.slice(1, 5).map((v) => Math.round(Number(v) || 0));
    [dx, dy, dw, dh] = args.slice(5, 9);
  } else if (args.length >= 5) {
    [dx, dy, dw, dh] = args.slice(1, 5);
  } else if (args.length >= 3) {
    [dx, dy] = args.slice(1, 3);
    const meta0 = drawableMetaOf(img);
    dw = meta0?.w ?? img?.w ?? img?.width ?? 0;
    dh = meta0?.h ?? img?.h ?? img?.height ?? 0;
  } else {
    return null;
  }
  return {
    img, srcRect,
    dx: Number(dx) || 0, dy: Number(dy) || 0,
    dw: Number(dw) || 0, dh: Number(dh) || 0,
  };
}

function resolveDrawableFields(meta, img, srcRect, dw, dh) {
  const naturalW = meta?.w ?? img?.w ?? img?.width ?? srcRect?.[2] ?? dw;
  const naturalH = meta?.h ?? img?.h ?? img?.height ?? srcRect?.[3] ?? dh;
  const setNo = meta?.setNo ?? img?.setNo ?? null;
  const imgNo = meta?.imgNo ?? img?.imgNo ?? img?.idx ?? img?.image ?? null;
  return {
    setNo,
    imgNo,
    srcRect: srcRect ?? [0, 0, Math.round(Number(naturalW) || 0), Math.round(Number(naturalH) || 0)],
  };
}

class RecordingCanvas2D {
  constructor(canvas, harness, { scratch = false, captureRawImages = false } = {}) {
    this.canvas = canvas;
    this._harness = harness;
    this._scratch = scratch;
    this._rawImages = (!scratch && captureRawImages) ? [] : null;
    this._rawImagesByDrained = this._rawImages ? new WeakMap() : null;
    this.ops = [];
    this._cflFlags = [];
    this._stack = [];
    this._pathBoxes = [];
    this._pathIsShape = false;
    this._pendingStrokes = [];
    this._state = RecordingCanvas2D.freshState();
    for (const prop of STYLE_PROPS) {
      Object.defineProperty(this, prop, {
        enumerable: true, configurable: true,
        get: () => this._state[prop],
        set: (v) => { this._state[prop] = v; },
      });
    }
  }

  _pushRaw(op) {
    if (this._rawImages && op?.kind === 'image') this._rawImages.push(op);
    this.ops.push(op);
    this._cflFlags.push(false);
  }

  static freshState() {
    return {
      transform: [...IDENTITY], flipFlags: 0, clip: null,
      globalAlpha: 1, globalCompositeOperation: 'source-over',
      fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1,
      font: '20px "RoP5NanumGothic", sans-serif', textAlign: 'left', textBaseline: 'alphabetic',
      shadowColor: 'rgba(0, 0, 0, 0)', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
      lineJoin: 'miter', lineCap: 'butt', miterLimit: 10,
      letterSpacing: '0px', filter: 'none', imageSmoothingEnabled: true,
    };
  }

  _alpha255() {
    const a = Number(this._state.globalAlpha);
    return Math.round((Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 1) * 255);
  }
  _effectiveAlpha(colorValue) { return Math.round((this._alpha255() * colorAlpha255(colorValue)) / 255); }
  _clip() { return this._state.clip ? [...this._state.clip] : null; }
  _formId() { return this._scratch ? 0 : this._harness.formIdForOp(); }
  _blend() {
    const b = this._state.globalCompositeOperation;
    return typeof b === 'string' && b.trim() !== '' ? b.trim().toLowerCase() : 'source-over';
  }
  _gradientOf(value) {
    if (value && typeof value === 'object' && value.__rop5Gradient === true) {
      return { kind: value.kind, coords: [...value.coords], stops: value.stops.map(([at, c]) => [at, c]) };
    }
    return null;
  }

  _flushStrokes() {
    if (this._pendingStrokes.length === 0) return;
    const pending = this._pendingStrokes;
    this._pendingStrokes = [];
    for (const entry of pending) this._emitTextOp(entry, null);
  }

  _snapshot() {
    return { ...this._state, transform: [...this._state.transform], clip: this._state.clip ? [...this._state.clip] : null };
  }

  save() { this._flushStrokes(); this._stack.push(this._snapshot()); }
  restore() {
    this._flushStrokes();
    const prev = this._stack.pop();
    if (prev) this._state = prev;
  }
  translate(x, y) {
    this._state.transform = multiplyMatrix(this._state.transform, [1, 0, 0, 1, Number(x) || 0, Number(y) || 0]);
  }
  scale(x, y) {
    const sx = Number(x) || 0;
    const sy = Number(y) || 0;
    if (sx < 0) this._state.flipFlags ^= 1;
    if (sy < 0) this._state.flipFlags ^= 2;
    this._state.transform = multiplyMatrix(this._state.transform, [sx, 0, 0, sy, 0, 0]);
  }
  rotate(angle) {
    const c = Math.cos(Number(angle) || 0);
    const s = Math.sin(Number(angle) || 0);
    this._state.transform = multiplyMatrix(this._state.transform, [c, s, -s, c, 0, 0]);
  }
  transform(a, b, c, d, e, f) {
    if (a && typeof a === 'object') {
      this._state.transform = multiplyMatrix(this._state.transform, [a.a ?? 1, a.b ?? 0, a.c ?? 0, a.d ?? 1, a.e ?? 0, a.f ?? 0]);
      return;
    }
    this._state.transform = multiplyMatrix(this._state.transform, [a, b, c, d, e, f].map((v) => Number(v) || 0));
  }
  setTransform(a, b, c, d, e, f) {
    if (a && typeof a === 'object') {
      this._state.transform = [a.a ?? 1, a.b ?? 0, a.c ?? 0, a.d ?? 1, a.e ?? 0, a.f ?? 0];
    } else {
      const dflt = IDENTITY;
      this._state.transform = [a, b, c, d, e, f].map((v, i) => (Number.isFinite(Number(v)) ? Number(v) : dflt[i]));
    }
    const m = this._state.transform;
    this._state.flipFlags = (m[0] * m[3] - m[1] * m[2]) < 0 ? 1 : 0;
  }
  resetTransform() { this._state.transform = [...IDENTITY]; this._state.flipFlags = 0; }
  getTransform() {
    const [a, b, c, d, e, f] = this._state.transform;
    return {
      a, b, c, d, e, f,
      toString() { return `matrix(${a}, ${b}, ${c}, ${d}, ${e}, ${f})`; },
    };
  }

  _pathPoint(x, y) {
    const [px, py] = applyMatrix(this._state.transform, Number(x) || 0, Number(y) || 0);
    this._pathBoxes.push([px, py, px, py]);
  }
  _pathUnion() {
    if (this._pathBoxes.length === 0) return null;
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    for (const [a, b, c, d] of this._pathBoxes) {
      if (a < minX) minX = a;
      if (c > maxX) maxX = c;
      if (b < minY) minY = b;
      if (d > maxY) maxY = d;
    }
    if (!Number.isFinite(minX)) return null;
    return [Math.round(minX), Math.round(minY), Math.round(maxX - minX), Math.round(maxY - minY)];
  }
  _pathBox(x, y, w, h, shape = false) {
    const box = transformBoxOf(this._state.transform, Number(x) || 0, Number(y) || 0, Number(w) || 0, Number(h) || 0);
    this._pathBoxes.push([box.x, box.y, box.x + box.w, box.y + box.h]);
    if (shape) this._pathIsShape = true;
  }
  beginPath() { this._pathBoxes = []; this._pathIsShape = false; }
  rect(x, y, w, h) { this._pathBox(x, y, w, h); }
  clip() { const box = this._pathUnion(); if (box) this._state.clip = intersectClip(this._state.clip, box); }
  moveTo(x, y) { this._pathPoint(x, y); this._pathIsShape = true; }
  lineTo(x, y) { this._pathPoint(x, y); this._pathIsShape = true; }
  closePath() {}
  arc(x, y, r) { const rr = Number(r) || 0; this._pathBox((Number(x) || 0) - rr, (Number(y) || 0) - rr, 2 * rr, 2 * rr, true); }
  ellipse(x, y, rx, ry) { this._pathBox((Number(x) || 0) - (Number(rx) || 0), (Number(y) || 0) - (Number(ry) || 0), 2 * (Number(rx) || 0), 2 * (Number(ry) || 0), true); }
  quadraticCurveTo(cx, cy, x, y) { this._pathPoint(cx, cy); this._pathPoint(x, y); this._pathIsShape = true; }
  bezierCurveTo(c1x, c1y, c2x, c2y, x, y) { this._pathPoint(c1x, c1y); this._pathPoint(c2x, c2y); this._pathPoint(x, y); this._pathIsShape = true; }
  roundRect(x, y, w, h) { this._pathBox(x, y, w, h, true); }
  fill() {
    this._flushStrokes();
    if (!this._pathIsShape) return;
    const box = this._pathUnion();
    if (!box) return;
    const op = {
      kind: 'rect', formId: this._formId(), box,
      color: normalizeColor(this._state.fillStyle), alpha: this._effectiveAlpha(this._state.fillStyle),
      blend: this._blend(), clip: this._clip(),
    };
    const gradient = this._gradientOf(this._state.fillStyle);
    if (gradient) op.gradient = gradient;
    this._pushRaw(op);
  }
  stroke() { this._flushStrokes(); }

  _recordRect(x, y, w, h, colorValue, kindHint = 'fill') {
    const box = transformBoxOf(this._state.transform, Number(x) || 0, Number(y) || 0, Number(w) || 0, Number(h) || 0);
    const op = {
      kind: 'rect', formId: this._formId(),
      box: [box.x, box.y, box.w, box.h],
      color: normalizeColor(colorValue), alpha: this._effectiveAlpha(colorValue),
      blend: this._blend(), clip: this._clip(),
    };
    const gradient = this._gradientOf(colorValue);
    if (gradient) op.gradient = gradient;
    if (kindHint === 'clear') op.clear = true;
    this._pushRaw(op);
  }
  fillRect(x, y, w, h) { this._flushStrokes(); this._recordRect(x, y, w, h, this._state.fillStyle); }
  _coversCanvas(box) {
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    if (cw <= 0 || ch <= 0) return false;
    return box.x <= 0 && box.y <= 0 && box.x + box.w >= cw && box.y + box.h >= ch;
  }
  _tryFullScratchClear(x, y, w, h) {
    if (this._state.clip) return false;
    const m = this._state.transform;
    if (m[1] !== 0 || m[2] !== 0) return false;
    const box = transformBoxOf(m, Number(x) || 0, Number(y) || 0, Number(w) || 0, Number(h) || 0);
    if (!this._coversCanvas(box)) return false;
    this._pendingStrokes = [];
    this.ops.length = 0;
    this._cflFlags.length = 0;
    return true;
  }
  clearRect(x, y, w, h) {
    if (this._scratch && this._tryFullScratchClear(x, y, w, h)) return;
    this._flushStrokes();
    this._recordRect(x, y, w, h, this._state.fillStyle, 'clear');
  }
  strokeRect(x, y, w, h) { this._flushStrokes(); this._recordRect(x, y, w, h, this._state.strokeStyle); }

  _textBoxFor(entry) {
    const spec = fontSpecFor(entry.font, entry.letterSpacing);
    const measured = measureAdvancePx(entry.text, spec);
    const m = entry.transform;
    const scaleX = Math.hypot(m[0], m[1]) || 1;
    const scaleY = Math.hypot(m[2], m[3]) || 1;
    const [ax, ay] = applyMatrix(m, entry.x, entry.y);
    const w = Math.round(measured * scaleX);
    const h = Math.round(spec.lineHeight * scaleY);
    let bx = Math.round(ax);
    if (entry.align === 'center' || entry.align === 'centre') bx = Math.round(ax - w / 2);
    else if (entry.align === 'right' || entry.align === 'end') bx = Math.round(ax - w);
    let by = Math.round(ay);
    if (entry.baseline === 'alphabetic' || entry.baseline === 'ideographic') by = Math.round(ay - spec.baselineOffset * scaleY);
    else if (entry.baseline === 'middle') by = Math.round(ay - h / 2);
    else if (entry.baseline === 'bottom') by = Math.round(ay - h);
    return { box: [bx, by, w, h], spec };
  }

  _emitTextOp(entry, outlineColor) {
    const { box, spec } = this._textBoxFor(entry);
    this._pushRaw({
      kind: 'text', formId: this._formId(),
      text: entry.text, box,
      align: entry.align || 'left',
      fontSlot: spec.fontSlot, fontSize: spec.size, font: entry.font,
      color: normalizeColor(entry.color),
      outlineColor: outlineColor === undefined || outlineColor === null ? null : outlineColor,
      alpha: entry.alpha, blend: entry.blend, clip: entry.clip,
    });
  }

  _strokeEntry(text, x, y) {
    return {
      text: String(text ?? ''), x: Number(x) || 0, y: Number(y) || 0,
      color: this._state.strokeStyle, font: this._state.font,
      align: this._state.textAlign, baseline: this._state.textBaseline,
      letterSpacing: this._state.letterSpacing, transform: [...this._state.transform],
      alpha: this._effectiveAlpha(this._state.strokeStyle), blend: this._blend(), clip: this._clip(),
    };
  }

  strokeText(text, x, y) { this._pendingStrokes.push(this._strokeEntry(text, x, y)); }

  fillText(text, x, y) {
    const str = String(text ?? '');
    const fx = Number(x) || 0;
    const fy = Number(y) || 0;
    const fillColor = normalizeColor(this._state.fillStyle);
    let outlineColor = null;
    for (let i = this._pendingStrokes.length - 1; i >= 0; i -= 1) {
      const p = this._pendingStrokes[i];
      if (p.text === str && Math.abs(p.x - fx) <= 3 && Math.abs(p.y - fy) <= 3) {
        outlineColor = normalizeColor(p.color);
        this._pendingStrokes = this._pendingStrokes.filter((q) => !(
          q.text === str && Math.abs(q.x - fx) <= 3 && Math.abs(q.y - fy) <= 3
        ));
        break;
      }
    }
    if (outlineColor === null) {
      // Offset outline fills: identical text at (nearly) the same anchor
      // painted in the outline colour immediately before the main fill.
      for (let i = this.ops.length - 1; i >= 0; i -= 1) {
        const prev = this.ops[i];
        if (!prev || prev.kind !== 'text') break;
        if (prev.text !== str) break;
        const pb = prev.box;
        if (Math.abs(pb[0] - fx) > 3 && Math.abs(pb[1] - fy) > 3) break;
        if (prev.color === fillColor) break;
        outlineColor = prev.color;
        this.ops.splice(i, 1);
        this._cflFlags.splice(i, 1);
        break;
      }
    }
    this._emitTextOp({
      text: str, x: fx, y: fy, color: this._state.fillStyle, font: this._state.font,
      align: this._state.textAlign, baseline: this._state.textBaseline,
      letterSpacing: this._state.letterSpacing, transform: [...this._state.transform],
      alpha: this._effectiveAlpha(this._state.fillStyle), blend: this._blend(), clip: this._clip(),
    }, outlineColor);
  }

  measureText(text) {
    const spec = fontSpecFor(this._state.font, this._state.letterSpacing);
    return {
      width: measureAdvancePx(String(text ?? ''), spec),
      actualBoundingBoxAscent: spec.baselineOffset,
      actualBoundingBoxDescent: Math.max(0, spec.lineHeight - spec.baselineOffset),
      fontBoundingBoxAscent: spec.baselineOffset,
      fontBoundingBoxDescent: Math.max(0, spec.lineHeight - spec.baselineOffset),
    };
  }

  _replayScratch(sctx, srcRect, dest) {
    sctx._flushStrokes();
    const [sx, sy, sw, sh] = srcRect;
    const [dx, dy, dw, dh] = dest;
    const kx = sw > 0 ? dw / sw : 1;
    const ky = sh > 0 ? dh / sh : 1;
    let painted = 0;
    for (const src of [...sctx.ops]) {
      if (src.clear === true) continue;
      if (src.kind === 'rect' && src.blend && src.blend !== 'source-over') continue;
      if (src.kind !== 'rect' && src.blend === 'destination-in') continue;
      const op = JSON.parse(JSON.stringify(src));
      op.formId = this._formId();
      op.alpha = clamp255(Math.round(((op.alpha ?? 255) / 255) * this._alpha255()));
      op.blend = src.blend === 'destination-in' ? 'source-over' : op.blend;
      let x; let y; let w; let h;
      if (Array.isArray(op.box)) [x, y, w, h] = op.box;
      else { x = op.x ?? 0; y = op.y ?? 0; w = op.w ?? 0; h = op.h ?? 0; }
      const mapped = transformBoxOf(this._state.transform,
        dx + (x - sx) * kx, dy + (y - sy) * ky, w * kx, h * ky);
      if (Array.isArray(op.box)) op.box = [mapped.x, mapped.y, mapped.w, mapped.h];
      else { op.x = mapped.x; op.y = mapped.y; op.w = mapped.w; op.h = mapped.h; }
      this._pushRaw(op);
      painted += 1;
    }
    return painted;
  }

  drawImage(...args) {
    this._flushStrokes();
    const parsed = parseDrawImageArgs(args, this._harness.drawableMetaOf);
    if (!parsed) return;
    const { img, srcRect, dx, dy, dw, dh } = parsed;
    const scratchCtx = this._harness.scratchCtxOf(img);
    if (scratchCtx) {
      const full = srcRect ?? [0, 0, img.width || dw, img.height || dh];
      this._replayScratch(scratchCtx, full, [dx, dy, dw, dh]);
      return;
    }
    const meta = this._harness.drawableMetaOf(img);
    const fields = resolveDrawableFields(meta, img, srcRect, dw, dh);
    const box = transformBoxOf(this._state.transform, dx, dy, dw, dh);
    const flip = box.flip !== 0 || this._state.flipFlags !== 0;
    this._pushRaw({
      kind: 'image', formId: this._formId(),
      setNo: fields.setNo, imgNo: fields.imgNo,
      x: box.x, y: box.y, w: box.w, h: box.h,
      srcRect: fields.srcRect,
      alpha: this._alpha255(), blend: this._blend(), flip,
      clip: this._clip(),
    });
  }

  _makeGradient(kind, coords) {
    const grad = {
      __rop5Gradient: true, kind,
      coords: coords.map((v) => Math.round((Number(v) || 0) * 1000) / 1000),
      stops: [],
      addColorStop(at, color) { grad.stops.push([Math.round((Number(at) || 0) * 1000) / 1000, normalizeColor(color) ?? String(color)]); },
    };
    return grad;
  }
  createLinearGradient(x0, y0, x1, y1) { return this._makeGradient('linear', [x0, y0, x1, y1]); }
  createRadialGradient(x0, y0, r0, x1, y1, r1) { return this._makeGradient('radial', [x0, y0, r0, x1, y1, r1]); }
  createPattern() { return { __rop5Pattern: true }; }
  setLineDash() {}
  getLineDash() { return []; }
  drawFocusIfNeeded() {}

  getImageData(x, y, width, height) {
    const w = Math.max(0, Math.round(Number(width) || 0));
    const h = Math.max(0, Math.round(Number(height) || 0));
    return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
  }
  createImageData(width, height) {
    const w = Math.max(0, Math.round(Number(width) || 0));
    const h = Math.max(0, Math.round(Number(height) || 0));
    return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
  }
  putImageData() {}

  _reset() {
    this.ops.length = 0;
    if (this._rawImages) this._rawImages = [];
    this._cflFlags.length = 0;
    this._pendingStrokes = [];
    this._stack = [];
    this._pathBoxes = [];
    this._pathIsShape = false;
    this._state = RecordingCanvas2D.freshState();
  }
  mergeCflUiOp(cflOp) {
    this._flushStrokes();
    const sx = this.canvas?.width > 0 ? this.canvas.width / VIEW_W : 1;
    const sy = this.canvas?.height > 0 ? this.canvas.height / VIEW_H : 1;
    reconcileCflUiOp(this.ops, this._cflFlags, cflOp, sx, sy);
  }
  /** @param {any} drainedOps @returns {any[] | undefined} */
  rawImagesFor(drainedOps) {
    return this._rawImagesByDrained?.get(drainedOps);
  }
  drainOps() {
    this._flushStrokes();
    const out = this.ops.slice();
    const flags = this._cflFlags.slice();
    this.ops.length = 0;
    this._cflFlags.length = 0;
    const drained = (out.length > 1 && isLeadingGlClearRect(out[0], flags[0], this.canvas?.width || VIEW_W, this.canvas?.height || VIEW_H))
      ? out.slice(1) : out;
    if (this._rawImages) {
      this._rawImagesByDrained?.set(drained, this._rawImages);
      this._rawImages = [];
    }
    return drained;
  }
}

/** Canvas stub whose 2d context is a RecordingCanvas2D (main or scratch). */
class RecordingCanvas {
  constructor(harness, { width = VIEW_W, height = VIEW_H, scratch = false, captureRawImages = false } = {}) {
    this._harness = harness;
    this._w = Math.max(0, Math.round(width) || 0);
    this._h = Math.max(0, Math.round(height) || 0);
    this._ctx = null;
    this._scratch = scratch;
    this._captureRawImages = captureRawImages;
    this.style = {};
    this.dataset = {};
    this.id = '';
    this.ownerDocument = harness.doc;
    this.clientWidth = scratch ? 0 : this._w;
    this.clientHeight = scratch ? 0 : this._h;
    this.tabIndex = -1;
    this._attrs = new Map();
    this._listeners = new Map();
  }
  get width() { return this._w; }
  set width(v) {
    this._w = Math.max(0, Math.round(v) || 0);
    if (this._ctx) this._ctx._reset();
  }
  get height() { return this._h; }
  set height(v) {
    this._h = Math.max(0, Math.round(v) || 0);
    if (this._ctx) this._ctx._reset();
  }
  getContext(type) {
    if (type !== '2d') return null;
    if (!this._ctx) {
      this._ctx = new RecordingCanvas2D(this, this._harness, { scratch: this._scratch, captureRawImages: this._captureRawImages });
      this._harness.registerScratch(this, this._ctx);
    }
    return this._ctx;
  }
  getBoundingClientRect() {
    return { x: 0, y: 0, left: 0, top: 0, width: this._w, height: this._h, right: this._w, bottom: this._h };
  }
  setAttribute(name, value) { this._attrs.set(String(name), String(value)); }
  getAttribute(name) { return this._attrs.has(String(name)) ? this._attrs.get(String(name)) : null; }
  removeAttribute(name) { this._attrs.delete(String(name)); }
  addEventListener(type, listener, options) {
    if (typeof listener !== 'function') return;
    const key = String(type);
    let set = this._listeners.get(key);
    if (!set) { set = new Set(); this._listeners.set(key, set); }
    set.add(listener);
    if (options && typeof options === 'object' && options.signal?.addEventListener) {
      options.signal.addEventListener('abort', () => set.delete(listener), { once: true });
    }
  }
  removeEventListener(type, listener) { this._listeners.get(String(type))?.delete(listener); }
  focus() {}
  setPointerCapture() {}
  removePointerCapture() {}
  contains() { return false; }
  remove() {}
  toDataURL() { return ''; }
}

// ---------------------------------------------------------------------------
// Element / document / window stubs (Node-safe, signal-aware).
// ---------------------------------------------------------------------------

function makeListenerRegistry() {
  const listeners = new Map();
  return {
    add(type, fn, options) {
      if (typeof fn !== 'function') return;
      const key = String(type);
      let set = listeners.get(key);
      if (!set) { set = new Set(); listeners.set(key, set); }
      set.add(fn);
      if (options && typeof options === 'object' && options.signal?.addEventListener) {
        options.signal.addEventListener('abort', () => set.delete(fn), { once: true });
      }
    },
    remove(type, fn) { listeners.get(String(type))?.delete(fn); },
    dispatch(type, event) {
      for (const fn of [...(listeners.get(String(type)) ?? [])]) fn(event);
    },
    listeners,
  };
}

function createElementStub(tagName, harness) {
  const reg = makeListenerRegistry();
  const attrs = new Map();
  const listeners = reg.listeners;
  const element = {
    tagName: String(tagName).toUpperCase(),
    id: '', hidden: false, textContent: '', dataset: {}, style: {},
    children: [], parentNode: null, ownerDocument: harness?.doc ?? null,
    clientWidth: 0, clientHeight: 0, isContentEditable: false,
    setAttribute(name, value) { attrs.set(String(name), String(value)); },
    getAttribute(name) { return attrs.has(String(name)) ? attrs.get(String(name)) : null; },
    removeAttribute(name) { attrs.delete(String(name)); },
    addEventListener: (t, f, o) => reg.add(t, f, o),
    removeEventListener: (t, f) => reg.remove(t, f),
    dispatch(type, event = {}) {
      const payload = { type: String(type), target: element, ...event };
      for (const fn of [...(listeners.get(String(type)) ?? [])]) fn(payload);
      return payload;
    },
    appendChild(child) {
      element.children.push(child);
      if (child && typeof child === 'object') child.parentNode = element;
      return child;
    },
    removeChild(child) {
      const i = element.children.indexOf(child);
      if (i >= 0) element.children.splice(i, 1);
      return child;
    },
    replaceChildren(...rows) {
      element.children.length = 0;
      for (const r of rows) element.appendChild(r);
    },
    remove() {
      const parent = element.parentNode;
      if (parent && Array.isArray(parent.children)) {
        const i = parent.children.indexOf(element);
        if (i >= 0) parent.children.splice(i, 1);
      }
      element.parentNode = null;
    },
    focus() {},
    click() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    getBoundingClientRect() { return { x: 0, y: 0, left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; },
    contains() { return false; },
  };
  return element;
}

function createAudioElementStub(doc, harness) {
  const el = createElementStub('audio', harness);
  el.preload = 'auto';
  el.muted = false;
  el.volume = 1;
  el.loop = false;
  el.paused = true;
  el.ended = false;
  el.currentTime = 0;
  el.src = '';
  el.onended = null;
  el.onerror = null;
  el.playCalls = 0;
  el.pauseCalls = 0;
  el.play = () => {
    el.playCalls += 1;
    el.paused = false;
    el.ended = false;
    harness?.onAudioPlay(el);
    return Promise.resolve();
  };
  el.pause = () => {
    el.pauseCalls += 1;
    harness?.onAudioPause(el);
    el.paused = true;
  };
  el.load = () => {};
  if (doc) el.ownerDocument = doc;
  return el;
}

function createDocStub(harness) {
  const reg = makeListenerRegistry();
  const elements = new Map();
  const body = createElementStub('body', harness);
  const frameWrap = createElementStub('div', harness);
  const doc = {
    hidden: false,
    visibilityState: 'visible',
    activeElement: null,
    fonts: null,
    defaultView: null,
    documentElement: createElementStub('html', harness),
    body,
    addEventListener: (t, f, o) => reg.add(t, f, o),
    removeEventListener: (t, f) => reg.remove(t, f),
    dispatch(type, event = {}) {
      const key = String(type);
      const payload = event && event.type === key ? event : { type: key, ...event };
      reg.dispatch(key, payload);
      return payload;
    },
    _reg: reg,
    createElement(tagName) {
      const tag = String(tagName).toLowerCase();
      if (tag === 'audio') return createAudioElementStub(doc, harness);
      if (tag === 'canvas') return new RecordingCanvas(harness, { width: 0, height: 0, scratch: true });
      return createElementStub(tag, harness);
    },
    createElementNS(ns, tagName) { return doc.createElement(tagName); },
    getElementById(id) {
      const key = String(id);
      if (elements.has(key)) return elements.get(key);
      const walk = (node) => {
        if (!node) return null;
        if (String(node.id ?? '') === key) return node;
        for (const child of node.children ?? []) {
          const hit = walk(child);
          if (hit) return hit;
        }
        return null;
      };
      return walk(body);
    },
    querySelector(selector) {
      if (selector === '.frame-wrap') return frameWrap;
      return null;
    },
    _register(id, el) { elements.set(String(id), el); },
  };
  body.ownerDocument = doc;
  return { doc, elements, frameWrap, body };
}

function createWinStub(harness, doc) {
  const reg = makeListenerRegistry();
  const win = {
    location: { href: 'https://mock.test/?game=5', search: '?game=5' },
    navigator: {
      userAgent: 'rop5-web-trace-node',
      vibrate(ms) { harness.onVibratePulse(ms); harness.recordReq(['vib_play', 1]); return true; },
    },
    devicePixelRatio: 1,
    matchMedia: () => ({
      matches: false, media: '', onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
    }),
    addEventListener: (t, f, o) => reg.add(t, f, o),
    removeEventListener: (t, f) => reg.remove(t, f),
    dispatch(type, event = {}) {
      const payload = { type: String(type), target: win, ...event };
      reg.dispatch(String(type), payload);
      return payload;
    },
    open: () => null,
    screen: { orientation: { lock: async () => true } },
    document: doc,
    performance: { now: () => harness.clockNow() },
    requestAnimationFrame: (cb) => harness.requestFrame(cb),
    cancelAnimationFrame: (id) => harness.cancelFrame(id),
  };
  doc.defaultView = win;
  return win;
}

// ---------------------------------------------------------------------------
// Sound file -> SOUND row id & SET_31 UI sound -> SOUND row id maps (lazy).
// ---------------------------------------------------------------------------

/** @type {{ fileToId: Map<string, number>, uiToRowId: Map<number, number> } | null} */
let soundMapsCache = null;
function loadSoundMaps() {
  if (soundMapsCache) return soundMapsCache;
  const fileToId = new Map();
  const uiToRowId = new Map();
  try {
    const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs', 'xlsx.png', 'container.bin')));
    const tables = parseRoP5Tables(bytes);
    const count = tables.sheets?.SET_01?.count ?? 4177;
    for (let i = 0; i < count; i += 1) {
      try {
        const file = getRoP5SoundFileName(tables, i);
        if (file && !fileToId.has(file)) fileToId.set(file, i);
      } catch { /* empty row */ }
    }
    const sh31 = tables.sheets?.SET_31;
    if (sh31 && sh31.stride === 8) {
      const dv = new DataView(sh31.rows.buffer, sh31.rows.byteOffset, sh31.rows.byteLength);
      for (let i = 0; i < sh31.count; i += 1) uiToRowId.set(i, dv.getInt16(i * 8, true));
    }
  } catch { /* maps stay empty: payloads fall back to basenames */ }
  soundMapsCache = { fileToId, uiToRowId };
  return soundMapsCache;
}
function soundFileToId() { return loadSoundMaps().fileToId; }
function uiSoundRowId(uiId) {
  const row = loadSoundMaps().uiToRowId.get(Number(uiId));
  return Number.isInteger(row) ? row : null;
}
function soundIdOfSrc(src) {
  const file = String(src ?? '').split('/').pop();
  if (!file) return null;
  const id = soundFileToId().get(file);
  return id === undefined ? file : id;
}

// ---------------------------------------------------------------------------
// Structured cfl-ui trace op cloning (session.js `cflUiDrawOp` events).
// ---------------------------------------------------------------------------

function sanitizeTraceString(value) {
  let s = value.split(ROOT).join('.').split(ASSETS5).join('assets5');
  if (/^[A-Za-z]:[\\/]/.test(s) || s.startsWith('/Users/') || s.startsWith('\\\\')) {
    s = s.split(/[\\/]/).pop() ?? s;
  }
  return s;
}

function sanitizeCflUiOpValue(value, seen) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') return sanitizeTraceString(value);
  if (value === null || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    if (seen.has(value)) return null;
    seen.add(value);
    const out = value.map((entry) => sanitizeCflUiOpValue(entry, seen) ?? null);
    seen.delete(value);
    return out;
  }
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return null;
    if (seen.has(value)) return null;
    seen.add(value);
    const out = {};
    for (const [key, entry] of Object.entries(value)) {
      const cloned = sanitizeCflUiOpValue(entry, seen);
      if (cloned !== undefined) out[key] = cloned;
    }
    seen.delete(value);
    return out;
  }
  return undefined;
}

function cloneSanitizedCflUiOp(op) {
  return sanitizeCflUiOpValue(op, new Set());
}

// ---------------------------------------------------------------------------
// Live boot harness: canonical 6 ports + fake clock + genuine input.
// ---------------------------------------------------------------------------

const SHARED_JSON_TEXT_CACHE = new Map();
const SHARED_BYTES_CACHE = new Map();

async function drainMicrotasks() {
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
}

function createHarnessMediaPort(harness, doc, elements) {
  return {
    acquireChannel(domId) {
      const id = String(domId);
      let el = harness._channels.get(id);
      if (!el) {
        el = createAudioElementStub(doc, harness);
        el.id = id;
        harness._channels.set(id, el);
        elements.set(id, el);
      }
      return el;
    },
    createElement(src) {
      const el = createAudioElementStub(doc, harness);
      if (src) el.src = String(src);
      return el;
    },
    unlock() { harness._unlocked = true; },
    suspend() { harness._suspended = true; },
    resume() { harness._suspended = false; },
    setMuted(next) { harness._muted = next === true; },
    isMuted: () => harness._muted,
    vibrate(ms) {
      const v = Number(ms) || 0;
      harness.recordReq(v > 0 ? ['vib_play', v] : ['vib_stop']);
    },
    snapshot: () => Object.freeze({
      muted: harness._muted, unlocked: harness._unlocked, suspended: harness._suspended,
      channels: Object.freeze([...harness._channels.keys()]),
    }),
    dispose() { harness._channels.clear(); },
  };
}

function createHarnessInputPort(harness, canvas) {
  return {
    projectClientPoint(event, logicalW = VIEW_W, logicalH = VIEW_H) {
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return null;
      return {
        x: Math.floor(((Number(event?.clientX) - box.left) * logicalW) / box.width),
        y: Math.floor(((Number(event?.clientY) - box.top) * logicalH) / box.height),
      };
    },
    bindGestureBoundary() { return { flush() {} }; },
    subscribe(listener) {
      if (typeof listener !== 'function') return () => {};
      harness._inputListeners.add(listener);
      return () => { harness._inputListeners.delete(listener); };
    },
    isEditableTarget(target) {
      const tag = String(target?.tagName ?? '').toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable === true;
    },
    isPlainEscape(event) { return Boolean(event && event.key === 'Escape' && !event.repeat); },
    isPrimaryButton(event) { return Boolean(event && event.button === 0); },
    dispose() { harness._inputListeners.clear(); },
  };
}

function createHarnessSurfacePort(harness, canvas, surfaceW, surfaceH) {
  let logicalW = surfaceW;
  let logicalH = surfaceH;
  const layoutCallbacks = new Set();
  return {
    canvas,
    getContext2d: () => harness.mainCtx,
    getLogicalSize: () => Object.freeze({ width: logicalW, height: logicalH }),
    setLogicalSize(w, h) {
      logicalW = Number(w) || logicalW;
      logicalH = Number(h) || logicalH;
    },
    syncBackingSize: () => Object.freeze({ width: canvas.width, height: canvas.height }),
    getBoundingRect: () => canvas.getBoundingClientRect(),
    createDrawable(spec = {}) {
      const drawable = {
        width: Number(spec.w) || 1, height: Number(spec.h) || 1,
        w: Number(spec.w) || 1, h: Number(spec.h) || 1,
        close() {},
      };
      const m = /^(\d+)\/(\d+)$/.exec(String(spec.key ?? ''));
      const setNo = m ? Number(m[1]) : null;
      const imgNo = m ? Number(m[2]) : null;
      harness._drawableMeta.set(drawable, Object.freeze({
        setNo, imgNo, w: drawable.width, h: drawable.height,
      }));
      return drawable;
    },
    createOffscreenSurface(w, h) {
      return new RecordingCanvas(harness, { width: Number(w) || 1, height: Number(h) || 1, scratch: true });
    },
    observeLayout(callback) {
      layoutCallbacks.add(callback);
      try { callback(); } catch { /* runtime resize sync is best-effort */ }
      return {
        sample: () => { try { callback(); } catch { /* ignore */ } },
        disconnect: () => { layoutCallbacks.delete(callback); },
      };
    },
    lockOrientation: async () => true,
    toggleFullscreen: async () => true,
    installFirstGestureImmersive: () => true,
    setDataset(key, value) { canvas.dataset[String(key)] = String(value); },
    deleteDataset(key) { delete canvas.dataset[String(key)]; },
    getDataset(key) { return canvas.dataset[String(key)]; },
    dispose() { layoutCallbacks.clear(); },
  };
}

function createHarnessStoragePort(harness) {
  return {
    ready: Promise.resolve({ mode: 'memory', ready: true }),
    get length() { return harness._storageMap.size; },
    getItem(key) {
      const v = harness._storageMap.get(String(key));
      return v === undefined ? null : v;
    },
    setItem(key, value) {
      const k = String(key);
      harness._storageMap.set(k, String(value));
      if (!harness._seedingStorage && (/save/i.test(k) || k.startsWith('dg.'))) {
        harness.recordReq(['save_write', k]);
      }
      return true;
    },
    removeItem(key) { harness._storageMap.delete(String(key)); },
    keys: () => [...harness._storageMap.keys()],
    key(index) {
      const all = [...harness._storageMap.keys()];
      const p = Number(index);
      return Number.isInteger(p) && p >= 0 && p < all.length ? all[p] : null;
    },
    async flush() {},
    close() {},
    status: () => ({ mode: 'memory', ready: true, error: null }),
    isQuotaError: (err) => Boolean(err && err.name === 'QuotaExceededError'),
  };
}

function createHarnessNetPort(harness) {
  return {
    dataBase: 'assets5/',
    resolveUrl(relPath) { return `assets5/${String(relPath).replace(/^\/+/, '')}`; },
    async fetchJson(relPath) {
      const rel = String(relPath);
      let text = SHARED_JSON_TEXT_CACHE.get(rel);
      if (text === undefined) {
        text = fs.readFileSync(path.join(ASSETS5, rel), 'utf8');
        SHARED_JSON_TEXT_CACHE.set(rel, text);
      }
      return JSON.parse(text);
    },
    async fetchBytes(relPath) {
      const rel = String(relPath);
      let cached = SHARED_BYTES_CACHE.get(rel);
      if (!cached) {
        const staged = path.join(ASSETS5, rel);
        if (!fs.existsSync(staged)) throw new Error(`rop5-web-trace: staged bytes missing '${rel}'`);
        cached = new Uint8Array(fs.readFileSync(staged));
        SHARED_BYTES_CACHE.set(rel, cached);
      }
      return new Uint8Array(cached);
    },
    async loadFonts(fonts, probe = null) {
      if (typeof probe === 'function') probe(true);
      return Array.isArray(fonts) ? fonts : [fonts];
    },
    openExternalUrl(url, kind = 'external') {
      harness.recordReq(['net_req', String(url)]);
      return { opened: { url: String(url) }, kind };
    },
    navigateToSelector() { return true; },
  };
}

function createHarnessDiagPort(harness) {
  return {
    inspect: false,
    setStatus(text) { harness.statuses.push(String(text)); },
    setLiveDialogue(text) { harness.liveDialogue = String(text); },
    showFrameError(title, detail = null) {
      harness.diagErrors.push({ title: String(title), detail });
      return true;
    },
    hideFrameError() { return true; },
    reportError(error, token) {
      harness.diagErrors.push({ error: sanitizeError(error), token: token ?? null });
    },
    mountStorageNotice(id, message) {
      const el = createElementStub('div', harness);
      el.id = String(id);
      el.textContent = String(message);
      return el;
    },
    clearStorageNotice() { return true; },
    mountInspectShell(id, attrName) {
      const el = createElementStub('div', harness);
      el.id = String(id);
      if (attrName) el.setAttribute(String(attrName), '1');
      el.dataset = {};
      el.style = {};
      return el;
    },
    publish() {},
    emitTrace(event) {
      if (event?.kind === 'cflUiDrawOp' && event.op && typeof event.op === 'object') {
        const cloned = cloneSanitizedCflUiOp(event.op);
        harness.cflUiDrawOps.push(cloned);
        harness.mainCtx.mergeCflUiOp(cloned);
      } else if (event?.kind === 'cflUiPointer') {
        harness.lastFormPointer = event;
      } else if (event?.kind === 'cflUiReq' && event.req !== undefined) {
        harness.recordCflUiReq(event.req);
      }
    },
  };
}

function visibleCflUiFormIds(harness) {
  try {
    const visible = harness.handle?.cflUi?.()?.visibleForms?.();
    if (!Array.isArray(visible) || visible.length === 0) return [];
    const ids = new Set();
    for (const form of visible) {
      if (Number.isInteger(form?.formId)) ids.add(form.formId);
    }
    return [...ids].sort((a, b) => a - b);
  } catch {
    return [];
  }
}

function observeMountedForms(harness, canvas) {
  const cflIds = visibleCflUiFormIds(harness);
  if (cflIds.length > 0) return cflIds;
  let stack = [];
  try { stack = harness.router()?.stackOf?.() ?? []; } catch { stack = []; }
  const forms = new Set();
  for (const frame of Array.isArray(stack) ? stack : []) {
    if (Number.isInteger(frame?.formId)) forms.add(frame.formId);
  }
  if (forms.size > 0) return [...forms].sort((a, b) => a - b);
  const f = Number(canvas.dataset.rop5Form);
  if (Number.isInteger(f)) return [f];
  return canvas.dataset.rop5State === 'play' ? [1] : [];
}

function attachHarnessAudioAndReqs(harness, canvas) {
  harness.recordReq = (req) => { harness.reqBuffer.push(req); };
  harness.recordCflUiReq = (req) => {
    harness.cflUiReqs.push(req);
    if (Array.isArray(req) && (req[0] === 'ui_sound' || req[0] === 'option_sound')) {
      const uiId = req[0] === 'option_sound' ? req[2] : req[1];
      const rowId = uiSoundRowId(uiId);
      const last = harness.reqBuffer[harness.reqBuffer.length - 1];
      if (rowId !== null && Array.isArray(last) && last[0] === 'evt_sound' && last[1] === rowId) {
        harness.reqBuffer[harness.reqBuffer.length - 1] = req;
        return;
      }
      if (rowId !== null) harness._pendingUiSoundRowIds.push(rowId);
    }
    harness.reqBuffer.push(req);
  };
  harness.onVibratePulse = () => {};
  harness.onAudioPlay = (el) => {
    const id = String(el.id ?? '');
    const soundId = soundIdOfSrc(el.src);
    if (id === 'rop5-bgm') {
      harness.recordReq(['bgm_play', soundId]);
      return;
    }
    if (id.startsWith('rop5-voice-')) {
      harness.recordReq(['voice_play', soundId]);
      return;
    }
    if (harness._pendingUiSoundRowIds.length > 0 && harness._pendingUiSoundRowIds[0] === soundId) {
      harness._pendingUiSoundRowIds.shift();
      return;
    }
    harness.recordReq(['evt_sound', soundId]);
  };
  harness.onAudioPause = (el) => {
    if (String(el.id ?? '') === 'rop5-bgm' && el.src) harness.recordReq(['bgm_stop', 0]);
  };
  harness.syncFormTransitions = () => {
    const forms = harness.formsNow();
    if (harness._prevForms) {
      for (const f of harness._prevForms) {
        if (!forms.includes(f)) harness.recordReq(['form_close', f]);
      }
      for (const f of forms) {
        if (!harness._prevForms.includes(f)) harness.recordReq(['form_open', f]);
      }
    }
    harness._prevForms = [...forms];
    return forms;
  };
  harness.applyDatasetSfxFallback = (reqs) => {
    const sfxDataset = canvas.dataset.rop5Sfx ?? null;
    if (sfxDataset && sfxDataset !== harness._lastSfxDataset && !sfxDataset.startsWith('refused:')) {
      const sep = sfxDataset.indexOf(':');
      const uiId = sep > 0 ? Number(sfxDataset.slice(0, sep)) : NaN;
      const file = sep > 0 ? sfxDataset.slice(sep + 1) : '';
      const already = reqs.some((r) => Array.isArray(r) && r[0] === 'ui_sound' && r[1] === uiId);
      if (Number.isInteger(uiId) && !already) {
        const rowId = soundFileToId().get(file);
        const idx = reqs.findIndex((r) => Array.isArray(r) && r[0] === 'evt_sound' && r[1] === rowId);
        if (idx >= 0) reqs[idx] = ['ui_sound', uiId];
        else reqs.push(['ui_sound', uiId]);
      }
    }
    harness._lastSfxDataset = sfxDataset;
  };
}

function attachHarnessObservation(harness, canvas) {
  harness.dataset = () => canvas.dataset;
  harness.datasetForm = () => canvas.dataset.rop5Form ?? null;
  harness.router = () => {
    try { return harness.handle?.router?.() ?? null; } catch { return null; }
  };
  harness.routerRows = (screen) => {
    try { return harness.router()?.rowsOf?.(screen) ?? null; } catch { return null; }
  };
  harness.playStatus = () => {
    try { return harness.handle?.playStatus?.() ?? null; } catch { return null; }
  };
  harness.formsNow = () => observeMountedForms(harness, canvas);
  harness.formIdForOp = () => {
    const forms = harness.formsNow();
    return forms.length > 0 ? forms[forms.length - 1] : harness.handle?.cflUi?.()?.topForm?.()?.formId ?? 0;
  };
  harness.signature = () => [
    canvas.dataset.rop5Form ?? '', canvas.dataset.rop5State ?? '',
    canvas.dataset.rop5RouterStack ?? '', canvas.dataset.rop5Popup ?? '',
    canvas.dataset.rop5FormState ?? '', harness.formsNow().join(','),
  ].join('|');
  harness.scenarioTick = () => harness.tick - harness._tickOrigin;
}

function attachHarnessClockAndInput(harness, canvas, doc) {
  harness.step = async (n = 1) => {
    for (let i = 0; i < n; i += 1) {
      harness._clockMs += FRAME_MS;
      harness.tick += 1;
      const batch = [...harness._frameCbs.entries()];
      harness._frameCbs.clear();
      for (const [, cb] of batch) cb(harness._clockMs);
      await drainMicrotasks();
      harness._stepOps = harness.mainCtx.drainOps();
      harness._stepCflUiDrawOps = harness.cflUiDrawOps.slice();
      harness.cflUiDrawOps.length = 0;
      harness.syncFormTransitions();
    }
  };
  harness.lastStepOps = () => harness._stepOps ?? [];
  harness.stepUntil = async (pred, maxSteps = 300) => {
    for (let i = 0; i < maxSteps; i += 1) {
      if (pred()) return true;
      await harness.step(1);
    }
    return pred();
  };
  harness.drainOps = () => {
    const ops = harness.mainCtx.drainOps();
    harness.cflUiDrawOps.length = 0;
    return ops;
  };
  harness.discardOps = () => {
    harness.mainCtx.drainOps();
    harness.cflUiDrawOps.length = 0;
  };
  harness.clearReqs = () => {
    harness.reqBuffer.length = 0;
    harness.cflUiReqs.length = 0;
    harness._pendingUiSoundRowIds.length = 0;
  };
  harness.beginScenario = (initialTick = 0) => {
    harness.discardOps();
    harness.clearReqs();
    harness._tickOrigin = harness.tick - initialTick;
    harness._prevForms = harness.formsNow();
    harness._lastSfxDataset = canvas.dataset.rop5Sfx ?? null;
    harness._prevFrameOpsSig = null;
  };
  harness.dispatchPointer = (type, x, y, extra = {}) => {
    const sx = canvas.width > 0 ? canvas.width / VIEW_W : 1;
    const sy = canvas.height > 0 ? canvas.height / VIEW_H : 1;
    const event = {
      type, target: canvas,
      clientX: Math.round(x * sx), clientY: Math.round(y * sy),
      button: 0, buttons: type === 'pointerdown' ? 1 : 0,
      pointerId: 1, pointerType: 'mouse', isPrimary: true, isTrusted: true,
      preventDefault() {}, stopPropagation() {},
      ...extra,
    };
    for (const fn of [...harness._inputListeners]) fn(event);
    canvas._listeners.get(type)?.forEach((fn) => fn(event));
    return event;
  };
  harness.dispatchKey = (type, keyName, keyCode) => {
    const event = {
      type, target: canvas,
      key: keyName, code: keyName, keyCode, repeat: false, isTrusted: true,
      preventDefault() {}, stopPropagation() {},
    };
    for (const fn of [...harness._inputListeners]) fn(event);
    doc._reg.dispatch(type, event);
    return event;
  };
  harness.tap = async (x, y) => {
    harness.dispatchPointer('pointerdown', x, y);
    harness.dispatchPointer('pointerup', x, y);
    harness.discardOps();
    await harness.step(1);
  };
  harness.tapPanelObserved = async (screen, match, fallbackXY) => {
    const rows = harness.routerRows(screen) ?? [];
    const row = rows.find(match);
    let xy = null;
    if (row?.rect) xy = [Math.round(row.rect.x + row.rect.w / 2), Math.round(row.rect.y + row.rect.h / 2)];
    else if (Array.isArray(fallbackXY)) xy = fallbackXY;
    if (!xy) throw new Error(`no observed row on screen '${screen}' and no fallback point`);
    dbg(`tapPanelObserved ${screen} -> (${xy[0]},${xy[1]}) row=${row?.panel ?? 'fallback'}`);
    await harness.tap(xy[0], xy[1]);
    return xy;
  };
  harness.drag = async (x1, y1, x2, y2, stepsCount = 6) => {
    harness.dispatchPointer('pointerdown', x1, y1);
    for (let i = 1; i <= stepsCount; i += 1) {
      const x = Math.round(x1 + ((x2 - x1) * i) / stepsCount);
      const y = Math.round(y1 + ((y2 - y1) * i) / stepsCount);
      harness.dispatchPointer('pointermove', x, y);
    }
    harness.dispatchPointer('pointerup', x2, y2);
    harness.discardOps();
    await harness.step(1);
  };
  harness.key = async (keyName, keyCode) => {
    harness.dispatchKey('keydown', keyName, keyCode);
    harness.discardOps();
    await harness.step(1);
  };
}

function attachHarnessCaptureAndBoot(harness, win, doc) {
  harness.captureFrame = () => {
    const ops = harness._stepOps ? harness._stepOps : harness.drainOps();
    harness._stepOps = null;
    harness._stepCflUiDrawOps = null;
    harness.cflUiDrawOps.length = 0;
    const forms = harness.syncFormTransitions();
    const reqs = harness.reqBuffer.slice();
    harness.reqBuffer.length = 0;
    harness.cflUiReqs.length = 0;
    harness.applyDatasetSfxFallback(reqs);
    const frame = { tick: harness.scenarioTick(), forms, ops, reqs };
    harness._lastFrameOpsSig = JSON.stringify(ops);
    return frame;
  };
  harness.pinNavigator = () => {
    try {
      const desc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
      harness._navigatorPin = { desc: desc ?? null, value: globalThis.navigator };
      const prev = globalThis.navigator;
      const stub = {
        userAgent: prev?.userAgent ?? 'rop5-web-trace-node',
        platform: prev?.platform ?? '',
        vibrate(pulse) {
          if (pulse === 0 || (Array.isArray(pulse) && pulse.every((v) => !Number(v)))) {
            harness.recordReq(['vib_stop']);
          } else {
            const first = Array.isArray(pulse) ? Number(pulse[0]) || 0 : Number(pulse) || 0;
            harness.recordReq(['vib_play', first]);
          }
          return true;
        },
      };
      Object.defineProperty(globalThis, 'navigator', { value: stub, configurable: true, writable: true });
    } catch { harness._navigatorPin = null; }
  };
  harness.unpinNavigator = () => {
    const pin = harness._navigatorPin;
    if (!pin) return;
    try {
      if (pin.desc) Object.defineProperty(globalThis, 'navigator', pin.desc);
      else Object.defineProperty(globalThis, 'navigator', { value: pin.value, configurable: true, writable: true });
    } catch { /* best-effort restore */ }
    harness._navigatorPin = null;
  };
  harness.seedStorageFixture = (fixtureName) => {
    if (!fixtureName) return;
    harness._seedingStorage = true;
    try {
      installRoP5SaveFixture(harness.ports.storage, fixtureName);
    } finally {
      harness._seedingStorage = false;
      harness.clearReqs();
    }
  };
  harness.boot = async () => {
    harness.pinNavigator();
    harness.handle = await bootPack5({
      ports: harness.ports,
      win,
      doc,
      now: harness.clockNow,
      requestFrame: harness.requestFrame,
      cancelFrame: harness.cancelFrame,
    });
    await drainMicrotasks();
    harness.discardOps();
    harness.clearReqs();
    harness._prevForms = harness.formsNow();
    return harness.handle;
  };
  harness.dispose = () => {
    if (harness.disposed) return;
    harness.disposed = true;
    try { harness.handle?.dispose?.(); } catch { /* teardown is best-effort */ }
    harness._frameCbs.clear();
    harness.unpinNavigator();
  };
}

/** @param {{ saveFixture?: string | null, surfaceWidth?: number, surfaceHeight?: number, captureRawImages?: boolean }} [opts] */
export function createLiveBootHarness(opts = {}) {
  const surfaceW = Number.isInteger(opts.surfaceWidth) && opts.surfaceWidth > 0 ? opts.surfaceWidth : VIEW_W;
  const surfaceH = Number.isInteger(opts.surfaceHeight) && opts.surfaceHeight > 0 ? opts.surfaceHeight : VIEW_H;
  const harness = {
    tick: 0,
    handle: null,
    disposed: false,
    inputs: [],
    diagErrors: [],
    statuses: [],
    reqBuffer: [],
    cflUiDrawOps: [],
    cflUiReqs: [],
    _stepOps: null,
    _stepCflUiDrawOps: null,
    _tickOrigin: 0,
    _clockMs: 0,
    _frameCbs: new Map(),
    _nextFrameId: 1,
    _inputListeners: new Set(),
    _drawableMeta: new WeakMap(),
    _scratchCtxs: new WeakMap(),
    _channels: new Map(),
    _storageMap: new Map(),
    _seedingStorage: false,
    _muted: false,
    _unlocked: false,
    _suspended: false,
    _lastSfxDataset: null,
    _pendingUiSoundRowIds: [],
    _prevForms: null,
    _lastFrameOpsSig: null,
    _prevFrameOpsSig: null,
    _navigatorPin: null,
  };
  harness.drawableMetaOf = (img) => (img && (typeof img === 'object' || typeof img === 'function') ? (harness._drawableMeta.get(img) ?? null) : null);
  harness.scratchCtxOf = (img) => (img && (typeof img === 'object' || typeof img === 'function') ? (harness._scratchCtxs.get(img) ?? null) : null);
  harness.registerScratch = (cv, ctx) => { harness._scratchCtxs.set(cv, ctx); };
  const { doc, elements } = createDocStub(harness);
  const win = createWinStub(harness, doc);
  const canvas = new RecordingCanvas(harness, { width: surfaceW, height: surfaceH, scratch: false, captureRawImages: opts.captureRawImages === true });
  canvas.id = 'game';
  canvas.ownerDocument = doc;
  harness.doc = doc;
  harness.win = win;
  harness.canvas = canvas;
  harness.mainCtx = canvas.getContext('2d');
  if (opts.captureRawImages === true) {
    harness.rawImagesFor = (/** @type {any} */ drainedOps) => harness.mainCtx.rawImagesFor(drainedOps);
  }
  elements.set('game', canvas);
  for (const id of ['status', 'dialogue-live', 'frame-error', 'frame-error-text', 'btn-sound', 'btn-start', 'btn-newcycle']) {
    const el = createElementStub(id === 'btn-sound' ? 'button' : 'div', harness);
    el.id = id;
    elements.set(id, el);
  }
  harness.clockNow = () => harness._clockMs;
  harness.requestFrame = (cb) => {
    const id = harness._nextFrameId;
    harness._nextFrameId += 1;
    harness._frameCbs.set(id, cb);
    return id;
  };
  harness.cancelFrame = (id) => { harness._frameCbs.delete(id); };
  attachHarnessObservation(harness, canvas);
  attachHarnessAudioAndReqs(harness, canvas);
  attachHarnessClockAndInput(harness, canvas, doc);
  attachHarnessCaptureAndBoot(harness, win, doc);
  harness.ports = createRuntimePorts({
    media: createHarnessMediaPort(harness, doc, elements),
    input: createHarnessInputPort(harness, canvas),
    surface: createHarnessSurfacePort(harness, canvas, surfaceW, surfaceH),
    storage: createHarnessStoragePort(harness),
    net: createHarnessNetPort(harness),
    diag: createHarnessDiagPort(harness),
  });
  if (opts.saveFixture) harness.seedStorageFixture(opts.saveFixture);
  return harness;
}

// ---------------------------------------------------------------------------
// Scenario drivers (genuine inputs only; observed dataset/rows for aiming).
// ---------------------------------------------------------------------------

export const SCENARIO_NAMES = Object.freeze([
  'title_b_idle',
  'routemap_hub_rest',
  'routemap_hub_keys99plus',
  'episode_intro_startup',
  'options_menu_default',
  'common_popup_variants',
  'collection_main_55',
  'collection_detail_56_1card',
  'collection_detail_56_2card',
  'collection_theater_57',
  'collection_character_58',
  'extra_main_48',
  'extra_ending_49',
  'extra_achievement_50',
  'extra_artwork_51',
  'extra_sound_52',
  'ingame_hud_dialogue',
  'ingame_staging_fx',
  'ingame_inquiry_31',
  'ingame_menus_popups',
  'ingame_minigames_qte',
  'ingame_talk_s_02',
  'ingame_talk_b_06',
  'ingame_talk_na_07',
  'ingame_backlog_09',
  'ingame_select2_18',
  'ingame_select3_19',
  'ingame_inven_03',
  'collection_detail_15',
  'ingame_insight_22',
  'ingame_subs_34',
  'ingame_worldmap_35',
  'ingame_banners_25_26_27',
  'ingame_item_info_popups_28_29',
  'ingame_smallpopup_59',
  'common_popup_yesno_08',
  'title_s_54',
  'ingame_staffroll_72',
  'minigame_jigsaw_37',
  'minigame_scratch_38',
  'minigame_montage_39',
  'minigame_keypad_40',
  'minigame_roll_41',
  'minigame_dial_42',
  'ingame_qte_draw',
  'ingame_slm_field_live',
]);

export const EVENT_SCENARIO_NAMES = Object.freeze([
  'event_title_to_intro_close',
  'event_options_interactions',
  'event_routemap_nav_and_sound',
  'event_gamemenu_to_save_popup',
  'event_inquiry_lifecycle',
  'event_staging_timeline_and_audio',
  'event_lockpick_play_and_sound',
  'event_extra_and_collection_nav',
  'event_inven_3_carousel_and_passchar',
  'event_collection_detail_15_nav',
  'event_choice_select_18_19_info',
  'event_worldmap_35_select',
  'event_insight_22_and_subs_34',
  'event_minigames_39_to_42_input',
  'event_extra_ending_49_replay',
]);

class BlockedError extends Error {}

const panelIs = (substr) => (r) => String(r.panel ?? '').includes(substr);
const routeNodeMatch = (r) => r.kind === 'route-node' && r.clickable === true && r.rect && r.rect.w > 0;
const EXTRA_BTN_RE = Object.freeze({
  ending: /ending/i,
  achievement: /achiev/i,
  artwork: /artwork|art/i,
  sound: /sound/i,
});
const MINIGAME_MAP27_TRIGGERS = Object.freeze({
  36: Object.freeze([744, 207]),
  37: Object.freeze([380, 223]),
  38: Object.freeze([726, 386]),
  39: Object.freeze([516, 130]),
  41: Object.freeze([342, 498]),
  42: Object.freeze([145, 370]),
});

async function bootToTitle(h, targetForm = 53) {
  await h.boot();
  await h.step(2);
  await h.tap(480, 320);
  const ok = await h.stepUntil(() => (
    h.datasetForm() === String(targetForm) || h.formsNow().includes(targetForm)
  ), 400);
  if (!ok) {
    throw new BlockedError(
      `bootPack5 did not reach Form ${targetForm} title via a genuine tap (observed form=${h.datasetForm()}, forms=[${h.formsNow().join(',')}], state=${h.canvas.dataset.rop5State})`,
    );
  }
  h.beginScenario(0);
}

async function toRoute(h) {
  await h.tap(463, 422);
  const ok = await h.stepUntil(() => h.formsNow().includes(43), 240);
  if (!ok) throw new BlockedError(`tap (463,422) on Form 53 did not open RouteMap Form 43 (observed forms=${h.formsNow().join(',')})`);
  if (DEBUG) dbg('route rows:', JSON.stringify(h.routerRows('route')));
  h.discardOps();
}

async function fromRoute(h, settle = 10) {
  await bootToTitle(h);
  await toRoute(h);
  if (settle > 0) await h.step(settle);
}

async function toIntro(h) {
  await h.tapPanelObserved('route', routeNodeMatch, [480, 320]);
  const ok = await h.stepUntil(() => h.datasetForm() === '44' || h.formsNow().includes(44), 240);
  if (!ok) throw new BlockedError(`episode tap on RouteMap did not open Intro Form 44 (observed forms=${h.formsNow().join(',')})`);
  h.discardOps();
}

async function enterPlayFromIntro(h, waitForAnyForm = true) {
  await h.tap(790, 585);
  const ok = await h.stepUntil(() => {
    const st = h.playStatus();
    const inPlay = h.canvas.dataset.rop5State === 'play'
      || (st && (st.phase === 'scene' || st.phase === 'done'));
    if (!inPlay) return false;
    return !waitForAnyForm || h.formsNow().length > 0 || (st?.waits?.length ?? 0) > 0;
  }, 400);
  if (!ok) {
    throw new BlockedError(`RightBottomBtn1 tap (790,585) on Intro Form 44 did not enter play (forms=${h.formsNow().join(',')}, state=${h.canvas.dataset.rop5State})`);
  }
  h.discardOps();
}

async function continueIntoPlay(h, waitForAnyForm = true) {
  await fromRoute(h, 10);
  await toIntro(h);
  await h.step(20);
  await enterPlayFromIntro(h, waitForAnyForm);
}

async function waitForFieldIdle(h) {
  const started = await h.stepUntil(() => h.playStatus()?.block !== null, 120);
  if (!started) {
    throw new BlockedError(`live SLM field block did not start (forms=[${h.formsNow().join(',')}], state=${h.canvas.dataset.rop5State})`);
  }
  const ok = await h.stepUntil(() => {
    const forms = h.formsNow();
    const waits = h.playStatus()?.waits ?? [];
    return forms.length === 1 && forms[0] === 1 && waits.length === 0;
  }, 360);
  if (!ok) throw new BlockedError(`live SLM field did not settle to Form 1 idle (forms=[${h.formsNow().join(',')}], waits=${JSON.stringify(h.playStatus()?.waits ?? [])})`);
  await h.step(5);
  h.discardOps();
}

async function advanceCutsceneToForm(h, targetForm, maxTaps = 60) {
  for (let i = 0; i < maxTaps; i += 1) {
    if (h.formsNow().includes(targetForm)) return true;
    await h.step(15);
    if (h.formsNow().includes(targetForm)) return true;
    await h.tap(480, 520);
  }
  return h.formsNow().includes(targetForm);
}

async function openInGameOptions(h) {
  await continueIntoPlay(h, true);
  await h.step(20);
  await h.key('Escape', 27);
  await h.stepUntil(() => h.formsNow().includes(4), 120);
  await h.step(10);
  await h.tapPanelObserved('gameMenu', panelIs('System'), [666, 300]);
  await h.stepUntil(() => h.formsNow().includes(13), 120);
  await h.step(10);
  await h.tapPanelObserved('menu', panelIs('Option'), [293, 334]);
  const ok = await h.stepUntil(() => h.formsNow().includes(14), 120);
  if (!ok) throw new BlockedError(`SystemMenu -> OptionBtn did not open Form 14 (forms=[${h.formsNow().join(',')}])`);
}

async function openMap27Minigame(h, formId) {
  const xy = MINIGAME_MAP27_TRIGGERS[formId];
  await continueIntoPlay(h, false);
  await h.stepUntil(() => h.playStatus()?.block !== null, 120);
  await h.step(10);
  await h.tap(xy[0], xy[1]);
  const ok = await h.stepUntil(() => h.formsNow().includes(formId), 120);
  if (!ok) throw new BlockedError(`Map 27 tap (${xy[0]},${xy[1]}) did not open Form ${formId} (forms=[${h.formsNow().join(',')}])`);
}

async function openKeypad40(h) {
  await continueIntoPlay(h, false);
  await h.stepUntil(() => h.playStatus()?.block !== null, 120);
  await h.step(15);
  await h.tap(264, 347);
  const ok = await h.stepUntil(() => h.formsNow().includes(40), 120);
  if (!ok) throw new BlockedError(`Map 81 tap (264,347) did not open Keypad Form 40 (forms=[${h.formsNow().join(',')}])`);
}

async function captureStatic(h, expectedForms, label, settleTicks = 45) {
  const mounted = h.formsNow();
  if (!expectedForms.some((f) => mounted.includes(f))) {
    throw new BlockedError(`${label}: expected form ${expectedForms.join('/')} but observed forms=[${mounted.join(',')}] (state=${h.canvas.dataset.rop5State}, popup=${h.canvas.dataset.rop5Popup ?? ''})`);
  }
  h.beginScenario(0);
  if (settleTicks > 0) await h.step(settleTicks);
  h.clearReqs();
  const frame = h.captureFrame();
  if (!frame.ops.length) {
    throw new BlockedError(`${label}: settled frame on forms [${frame.forms.join(',')}] produced 0 draw ops at the recording surface`);
  }
  return frame;
}

async function extraPage(h, kind, formId) {
  await fromRoute(h, 10);
  await h.tapPanelObserved('route', panelIs('Extra'), [65, 577]);
  await h.stepUntil(() => h.formsNow().includes(48), 80);
  await h.step(10);
  const hint = EXTRA_BTN_RE[kind];
  await h.tapPanelObserved('extra', (r) => hint.test(`${r.panel ?? ''} ${r.kind ?? ''}`) && r.rect, null);
  await h.stepUntil(() => h.formsNow().includes(formId), 80);
  return captureStatic(h, [formId], `extra_${kind}_${formId}`, 45);
}

async function openCollectionTab(h, tabIndex, targetForm) {
  await fromRoute(h, 10);
  await h.tapPanelObserved('route', panelIs('Collection'), [66, 474]);
  await h.stepUntil(() => h.formsNow().includes(55), 80);
  const fallbacks = { 0: [80, 288], 1: [80, 384], 2: [80, 480], 3: [80, 575] };
  await h.tapPanelObserved('collection', (r) => r.panel === `CategoryTab_${tabIndex}` && r.rect, fallbacks[tabIndex]);
  await h.stepUntil(() => h.formsNow().includes(targetForm), 80);
}

const STATIC_DRIVERS = {
  async title_b_idle(h) {
    await bootToTitle(h, 53);
    return captureStatic(h, [53], 'title_b_idle', 23);
  },
  async title_s_54(h) {
    await bootToTitle(h, 54);
    return captureStatic(h, [54], 'title_s_54', 23);
  },
  async routemap_hub_rest(h) {
    await bootToTitle(h, 53);
    await toRoute(h);
    return captureStatic(h, [43], 'routemap_hub_rest', 45);
  },
  async routemap_hub_keys99plus(h) {
    await bootToTitle(h, 53);
    await toRoute(h);
    return captureStatic(h, [43], 'routemap_hub_keys99plus', 45);
  },
  async episode_intro_startup(h) {
    await fromRoute(h, 10);
    await toIntro(h);
    return captureStatic(h, [44], 'episode_intro_startup', 145);
  },
  async options_menu_default(h) {
    await openInGameOptions(h);
    return captureStatic(h, [14], 'options_menu_default', 45);
  },
  async common_popup_variants(h) {
    await continueIntoPlay(h, true);
    await waitForFieldIdle(h);
    await h.key('Escape', 27);
    await h.stepUntil(() => h.formsNow().includes(4), 120);
    await h.step(10);
    await h.tap(666, 46);
    await h.stepUntil(() => h.formsNow().includes(8), 120);
    return captureStatic(h, [8], 'common_popup_variants', 45);
  },
  async common_popup_yesno_08(h) {
    await continueIntoPlay(h, true);
    await h.stepUntil(() => h.formsNow().includes(31), 160);
    await h.step(50);
    await h.tap(480, 410);
    await h.step(30);
    await h.tap(480, 410);
    await h.stepUntil(() => h.formsNow().includes(8), 120);
    return captureStatic(h, [8], 'common_popup_yesno_08', 45);
  },
  async ingame_smallpopup_59(h) {
    await fromRoute(h, 10);
    await toIntro(h);
    await h.step(20);
    await h.key('Escape', 27);
    await h.stepUntil(() => h.formsNow().includes(59), 120);
    return captureStatic(h, [59], 'ingame_smallpopup_59', 45);
  },
  async extra_main_48(h) {
    await fromRoute(h, 10);
    await h.tapPanelObserved('route', panelIs('Extra'), [65, 577]);
    await h.stepUntil(() => h.formsNow().includes(48), 80);
    return captureStatic(h, [48], 'extra_main_48', 45);
  },
  extra_ending_49: (h) => extraPage(h, 'ending', 49),
  extra_achievement_50: (h) => extraPage(h, 'achievement', 50),
  extra_artwork_51: (h) => extraPage(h, 'artwork', 51),
  extra_sound_52: (h) => extraPage(h, 'sound', 52),
  async collection_main_55(h) {
    await fromRoute(h, 10);
    await h.tapPanelObserved('route', panelIs('Collection'), [66, 474]);
    await h.stepUntil(() => h.formsNow().includes(55), 80);
    return captureStatic(h, [55], 'collection_main_55', 45);
  },
  async collection_detail_56_1card(h) {
    await openCollectionTab(h, 0, 56);
    return captureStatic(h, [56], 'collection_detail_56_1card', 45);
  },
  async collection_detail_56_2card(h) {
    await openCollectionTab(h, 0, 56);
    await h.tap(918, 596);
    return captureStatic(h, [56], 'collection_detail_56_2card', 45);
  },
  async collection_theater_57(h) {
    await openCollectionTab(h, 1, 57);
    return captureStatic(h, [57], 'collection_theater_57', 40);
  },
  async collection_character_58(h) {
    await fromRoute(h, 10);
    await h.tapPanelObserved('route', panelIs('Collection'), [66, 474]);
    await h.stepUntil(() => h.formsNow().includes(58), 80);
    return captureStatic(h, [58], 'collection_character_58', 45);
  },
  async collection_detail_15(h) {
    await openCollectionTab(h, 3, 57);
    await h.step(10);
    await h.tapPanelObserved('collection', (r) => r.kind === 'item' && r.unlocked === true && r.rect, [580, 173]);
    await h.stepUntil(() => h.formsNow().includes(15), 80);
    return captureStatic(h, [15], 'collection_detail_15', 45);
  },
  async ingame_hud_dialogue(h) {
    await continueIntoPlay(h, true);
    await advanceCutsceneToForm(h, 2, 35);
    return captureStatic(h, [1, 2], 'ingame_hud_dialogue', 45);
  },
  async ingame_staging_fx(h) {
    await continueIntoPlay(h, true);
    await h.stepUntil(() => h.formsNow().includes(6) || h.formsNow().includes(1), 160);
    return captureStatic(h, [1, 2, 6], 'ingame_staging_fx', 45);
  },
  async ingame_inquiry_31(h) {
    await continueIntoPlay(h, true);
    await h.stepUntil(() => h.formsNow().includes(31), 160);
    await h.step(50);
    await h.tap(480, 410);
    return captureStatic(h, [31], 'ingame_inquiry_31', 45);
  },
  async ingame_menus_popups(h) {
    await continueIntoPlay(h, true);
    await waitForFieldIdle(h);
    await h.key('Escape', 27);
    await h.stepUntil(() => h.formsNow().includes(4), 120);
    return captureStatic(h, [4], 'ingame_menus_popups', 45);
  },
  async ingame_minigames_qte(h) {
    await openMap27Minigame(h, 36);
    return captureStatic(h, [36], 'ingame_minigames_qte', 45);
  },
  async ingame_talk_s_02(h) {
    await continueIntoPlay(h, true);
    await advanceCutsceneToForm(h, 2, 35);
    return captureStatic(h, [2], 'ingame_talk_s_02', 45);
  },
  async ingame_talk_b_06(h) {
    await continueIntoPlay(h, true);
    await h.stepUntil(() => h.formsNow().includes(6), 160);
    return captureStatic(h, [6], 'ingame_talk_b_06', 45);
  },
  async ingame_talk_na_07(h) {
    await continueIntoPlay(h, true);
    await advanceCutsceneToForm(h, 7, 35);
    return captureStatic(h, [7], 'ingame_talk_na_07', 45);
  },
  async ingame_backlog_09(h) {
    await continueIntoPlay(h, true);
    await advanceCutsceneToForm(h, 2, 35);
    await h.step(20);
    await h.tap(713, 621);
    await h.stepUntil(() => h.formsNow().includes(9), 80);
    return captureStatic(h, [9], 'ingame_backlog_09', 45);
  },
  async ingame_select2_18(h) {
    await continueIntoPlay(h, true);
    await h.stepUntil(() => h.formsNow().includes(18), 160);
    return captureStatic(h, [18], 'ingame_select2_18', 45);
  },
  async ingame_select3_19(h) {
    await continueIntoPlay(h, true);
    await h.stepUntil(() => h.formsNow().includes(19), 160);
    return captureStatic(h, [19], 'ingame_select3_19', 45);
  },
  async ingame_inven_03(h) {
    await continueIntoPlay(h, true);
    await waitForFieldIdle(h);
    await h.tap(80, 40);
    await h.stepUntil(() => h.formsNow().includes(3), 80);
    return captureStatic(h, [3], 'ingame_inven_03', 45);
  },
  async ingame_insight_22(h) {
    await continueIntoPlay(h, true);
    await advanceCutsceneToForm(h, 22, 30);
    return captureStatic(h, [22], 'ingame_insight_22', 45);
  },
  async ingame_subs_34(h) {
    await continueIntoPlay(h, true);
    await advanceCutsceneToForm(h, 34, 60);
    return captureStatic(h, [34], 'ingame_subs_34', 45);
  },
  async ingame_worldmap_35(h) {
    await continueIntoPlay(h, true);
    await advanceCutsceneToForm(h, 35, 30);
    return captureStatic(h, [35], 'ingame_worldmap_35', 45);
  },
  async ingame_banners_25_26_27(h) {
    await continueIntoPlay(h, true);
    await h.stepUntil(() => h.formsNow().includes(26) || h.formsNow().includes(27), 160);
    return captureStatic(h, [25, 26, 27], 'ingame_banners_25_26_27', 15);
  },
  async ingame_item_info_popups_28_29(h) {
    await continueIntoPlay(h, true);
    await h.stepUntil(() => h.formsNow().includes(29) || h.formsNow().includes(28), 160);
    return captureStatic(h, [28, 29], 'ingame_item_info_popups_28_29', 45);
  },
  async ingame_staffroll_72(h) {
    await continueIntoPlay(h, false);
    const ok = await h.stepUntil(() => h.formsNow().includes(72), 6000);
    if (!ok) {
      throw new BlockedError(`checkpoint_staffroll_72 did not reach StaffRoll Form 72 (forms=[${h.formsNow().join(',')}], block=${h.playStatus()?.block ?? 'none'})`);
    }
    return captureStatic(h, [72], 'ingame_staffroll_72', 45);
  },
  async minigame_jigsaw_37(h) {
    await openMap27Minigame(h, 37);
    return captureStatic(h, [37], 'minigame_jigsaw_37', 45);
  },
  async minigame_scratch_38(h) {
    await openMap27Minigame(h, 38);
    return captureStatic(h, [38], 'minigame_scratch_38', 45);
  },
  async minigame_montage_39(h) {
    await openMap27Minigame(h, 39);
    return captureStatic(h, [39], 'minigame_montage_39', 45);
  },
  async minigame_keypad_40(h) {
    await openKeypad40(h);
    return captureStatic(h, [40], 'minigame_keypad_40', 45);
  },
  async minigame_roll_41(h) {
    await openMap27Minigame(h, 41);
    return captureStatic(h, [41], 'minigame_roll_41', 45);
  },
  async minigame_dial_42(h) {
    await openMap27Minigame(h, 42);
    return captureStatic(h, [42], 'minigame_dial_42', 45);
  },
  async ingame_qte_draw(h) {
    await continueIntoPlay(h, true);
    await h.stepUntil(() => (h.playStatus()?.waits ?? []).includes('qte'), 160);
    return captureStatic(h, [1], 'ingame_qte_draw', 20);
  },
  async ingame_slm_field_live(h) {
    await continueIntoPlay(h, true);
    await waitForFieldIdle(h);
    return captureStatic(h, [1], 'ingame_slm_field_live', 20);
  },
};

function blockedTrace(scenario, mode, error) {
  return {
    format: 'rop5-draw-trace-v1',
    scenario,
    mode,
    viewport: [VIEW_W, VIEW_H],
    source: 'web-bootPack5',
    fontMetrics: true,
    status: 'blocked',
    error: String(error).slice(0, 600),
    frames: [],
    reqs: [],
  };
}

function okTrace(scenario, mode, frames, inputs = null) {
  const reqs = frames.flatMap((f) => f.reqs.map((r) => (Array.isArray(r) ? [...r] : r)));
  const trace = {
    format: 'rop5-draw-trace-v1',
    scenario,
    mode,
    viewport: [VIEW_W, VIEW_H],
    source: 'web-bootPack5',
    fontMetrics: true,
    status: 'ok',
    seed: {},
    frames,
    reqs,
  };
  if (inputs) {
    trace.inputs = inputs;
    trace.seed = { inputs };
    trace.events = reqs.map((r) => (Array.isArray(r) ? [...r] : r));
  }
  return trace;
}

function harnessOptsForScenario(name) {
  const spec = ROP5_SCENARIO_SAVE_MAP[name];
  const saveFixture = name === 'ingame_item_info_popups_28_29'
    ? (spec?.secondaryFixture ?? spec?.fixture ?? null)
    : (spec?.fixture ?? null);
  if (name === 'title_s_54') return { saveFixture, surfaceWidth: 800, surfaceHeight: 480 };
  return { saveFixture };
}

/** @param {any} args @returns {void} */
function validateSnapshotsArgs(args) {
  if (!args.snapshotsDir) return;
  const modes = [args.all, args.allEvents, args.allSessions, args.scenario, args.eventScenario].filter(Boolean);
  const sessionPlaythrough = args.playthrough && (args.allSessions
    || (args.scenario && SESSION_SCENARIO_NAMES.includes(args.scenario)));
  if (modes.length !== 1 || sessionPlaythrough || args.list || args.listEvents || args.listSessions) {
    throw new Error('rop5-web-trace: --snapshots-dir requires exactly one of --all, --all-events, --all-sessions, --scenario or --event-scenario (no list mode; --playthrough not with sessions)');
  }
  const snapshotsDir = path.resolve(args.snapshotsDir);
  const outDir = args.outDir ?? ((args.all || args.allEvents || args.allSessions) ? '.' : null);
  const single = args.scenario || args.eventScenario;
  const conflicts = (outDir && path.resolve(outDir) === snapshotsDir)
    || (single && args.out && path.resolve(args.out) === path.join(snapshotsDir, `${single}.json`));
  if (conflicts) throw new Error('rop5-web-trace: --snapshots-dir must differ from the trace output directory');
  const st = fs.existsSync(snapshotsDir) ? fs.statSync(snapshotsDir) : null;
  if (st && !st.isDirectory()) throw new Error(`rop5-web-trace: --snapshots-dir '${args.snapshotsDir}' is not a directory`);
}

/** Read-only end-of-driver UI snapshot to `<snapshotsDir>/<scenario>.json`; any failure throws loudly.
 * @param {any} h @param {string} scenario @param {string} snapshotsDir @param {string} capture @returns {Promise<void>} */
async function captureUiSnapshot(h, scenario, snapshotsDir, capture) {
  try {
    const { snapshotRoP5Ui } = await import('../../src/packs/rop5/host/ui-audit.js');
    const cflUi = h.handle?.cflUi?.() ?? null;
    // No designSurface: snapshotRoP5Ui resolves cflUi.surface (960x640),
    // never the top form's 800-wide header.
    const snapshot = snapshotRoP5Ui({ cflUi, router: h.router?.() ?? null, canvas: h.canvas });
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) throw new Error('snapshotRoP5Ui returned no snapshot object');
    snapshot.runtime = { ...(snapshot.runtime ?? {}), scenario, capture };
    fs.mkdirSync(snapshotsDir, { recursive: true });
    fs.writeFileSync(path.join(snapshotsDir, `${scenario}.json`), `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  } catch (err) {
    throw new Error(`rop5-web-trace: UI snapshot capture failed for '${scenario}': ${sanitizeError(err)}`);
  }
}

/** @param {string} name @param {Record<string, any>} [opts] */
export async function runWebScenario(name, opts = {}) {
  if (SESSION_SCENARIO_NAMES.includes(name)) return runWebSessionScenario(name, opts);
  if (!SCENARIO_NAMES.includes(name)) {
    throw new Error(`rop5-web-trace: unknown scenario '${name}' (known: ${SCENARIO_NAMES.join(', ')})`);
  }
  if (!opts.playthrough) {
    const probe = createLiveBootHarness();
    try {
      let frames = null;
      try { frames = await runFormProbe(probe, name); } catch (error) {
        return blockedTrace(name, 'form-probe', sanitizeError(error));
      }
      if (opts.snapshotsDir) await captureUiSnapshot(probe, name, opts.snapshotsDir, 'form-probe-end');
      return okTrace(name, 'form-probe', frames);
    } finally {
      probe.dispose();
    }
  }
  const driver = STATIC_DRIVERS[name];
  if (!driver) return blockedTrace(name, 'static', 'no live bootPack5 driver configured for this scenario');
  const h = createLiveBootHarness(harnessOptsForScenario(name));
  try {
    let frame = null;
    let driverError = null;
    try { frame = await driver(h); } catch (err) { driverError = err; }
    if (driverError instanceof BlockedError) return blockedTrace(name, 'static', driverError.message);
    if (driverError) return blockedTrace(name, 'static', `live bootPack5 failed: ${sanitizeError(driverError)}`);
    if (opts.snapshotsDir) await captureUiSnapshot(h, name, opts.snapshotsDir, 'playthrough-end');
    return okTrace(name, 'static', [frame]);
  } finally {
    h.dispose();
  }
}

/** @param {Record<string, any>} [opts] */
export async function runAllWebScenarios(opts = {}) {
  return runSeries(SCENARIO_NAMES, runWebScenario, opts);
}

async function runSeries(names, run, opts) {
  const traces = [];
  for (const name of names) {
    const trace = await run(name, opts);
    traces.push(trace);
    if (opts.outDir) {
      fs.mkdirSync(opts.outDir, { recursive: true });
      fs.writeFileSync(path.join(opts.outDir, `${trace.scenario}.json`), serializeTrace(trace), 'utf8');
    }
  }
  return traces;
}

// ---------------------------------------------------------------------------
// Event-timeline drivers (scenario-relative tick-0 rebase + genuine inputs).
// ---------------------------------------------------------------------------

async function stepToScenarioTick(h, targetTick) {
  const delta = targetTick - h.scenarioTick();
  if (delta > 0) await h.step(delta);
}

async function evCaptureAt(h, targetTick) {
  await stepToScenarioTick(h, targetTick);
  const frame = h.captureFrame();
  h._prevFrameOpsSig = JSON.stringify(frame.ops);
  return frame;
}

async function evTapAt(h, x, y, captureTick) {
  const beforeSig = h.signature();
  const beforeForms = h.formsNow().join(',');
  await h.tap(x, y);
  await stepToScenarioTick(h, captureTick);
  const frame = h.captureFrame();
  const sigChanged = h.signature() !== beforeSig || h.formsNow().join(',') !== beforeForms;
  const opsChanged = JSON.stringify(frame.ops) !== h._prevFrameOpsSig;
  const hitTested = sigChanged || frame.reqs.length > 0 || opsChanged;
  h.inputs.push({ tick: frame.tick, x: Math.round(x), y: Math.round(y), hitTested });
  h._prevFrameOpsSig = JSON.stringify(frame.ops);
  return frame;
}

async function evDragAt(h, x1, y1, x2, y2, captureTick, stepsCount = 6) {
  const beforeSig = h.signature();
  const beforeForms = h.formsNow().join(',');
  await h.drag(x1, y1, x2, y2, stepsCount);
  await stepToScenarioTick(h, captureTick);
  const frame = h.captureFrame();
  const sigChanged = h.signature() !== beforeSig || h.formsNow().join(',') !== beforeForms;
  const opsChanged = JSON.stringify(frame.ops) !== h._prevFrameOpsSig;
  const hitTested = sigChanged || frame.reqs.length > 0 || opsChanged;
  h.inputs.push({ tick: frame.tick, x: Math.round(x1), y: Math.round(y1), hitTested });
  h._prevFrameOpsSig = JSON.stringify(frame.ops);
  return frame;
}

async function withSecondaryHarness(fixtureName, parentInputs, fn) {
  const h2 = createLiveBootHarness({ saveFixture: fixtureName });
  try {
    const subFrames = await fn(h2);
    for (const inp of h2.inputs) parentInputs.push(inp);
    return subFrames;
  } finally {
    h2.dispose();
  }
}

async function leaveExtraToCollection(h) {
  await h.key('Escape', 27);
  await h.stepUntil(() => h.formsNow().includes(48) || h.formsNow().includes(43), 40);
  if (h.formsNow().includes(48)) {
    await h.tapPanelObserved('extra', panelIs('ExtraCancel'), [895, 65]).catch(async () => { await h.tap(895, 65); });
    await h.stepUntil(() => h.formsNow().includes(43), 40);
  }
  await h.tapPanelObserved('route', panelIs('Collection'), [66, 474]);
  await h.stepUntil(() => h.formsNow().includes(55), 40);
}

const EVENT_DRIVERS = {
  async event_title_to_intro_close(h) {
    await bootToTitle(h, 53);
    h.beginScenario(0);
    const frames = [];
    frames.push(await evCaptureAt(h, 10));
    frames.push(await evCaptureAt(h, 72));
    await h.tap(463, 422);
    await h.stepUntil(() => h.formsNow().includes(43), 30);
    await h.tapPanelObserved('route', routeNodeMatch, [480, 320]);
    await h.stepUntil(() => h.formsNow().includes(44), 30);
    frames.push(await evCaptureAt(h, 117));
    frames.push(await evTapAt(h, 895, 65, 177));
    return frames;
  },
  async event_options_interactions(h) {
    await openInGameOptions(h);
    h.beginScenario(0);
    const frames = [];
    frames.push(await evCaptureAt(h, 10));
    frames.push(await evCaptureAt(h, 45));
    frames.push(await evTapAt(h, 755, 227, 55));
    frames.push(await evTapAt(h, 75, 579, 65));
    frames.push(await evTapAt(h, 755, 262, 75));
    frames.push(await evTapAt(h, 908, 49, 95));
    return frames;
  },
  async event_routemap_nav_and_sound(h) {
    await bootToTitle(h, 53);
    await toRoute(h);
    h.beginScenario(0);
    const frames = [];
    frames.push(await evCaptureAt(h, 10));
    frames.push(await evCaptureAt(h, 45));
    frames.push(await evTapAt(h, 894, 474, 75));
    return frames;
  },
  async event_gamemenu_to_save_popup(h) {
    await continueIntoPlay(h, true);
    await waitForFieldIdle(h);
    await h.key('Escape', 27);
    await h.stepUntil(() => h.formsNow().includes(4), 120);
    h.beginScenario(0);
    const frames = [];
    frames.push(await evCaptureAt(h, 10));
    frames.push(await evCaptureAt(h, 45));
    frames.push(await evTapAt(h, 666, 46, 80));
    frames.push(await evTapAt(h, 480, 320, 100));
    frames.push(await evTapAt(h, 890, 70, 130));
    return frames;
  },
  async event_inquiry_lifecycle(h) {
    await continueIntoPlay(h, true);
    await h.stepUntil(() => h.formsNow().includes(31), 160);
    await h.step(50);
    await h.tap(480, 410);
    h.beginScenario(0);
    const frames = [];
    frames.push(await evCaptureAt(h, 10));
    frames.push(await evCaptureAt(h, 45));
    frames.push(await evTapAt(h, 480, 410, 60));
    return frames;
  },
  async event_staging_timeline_and_audio(h) {
    await continueIntoPlay(h, true);
    await h.stepUntil(() => h.formsNow().length > 0, 160);
    h.beginScenario(0);
    const frames = [];
    frames.push(await evCaptureAt(h, 0));
    frames.push(await evCaptureAt(h, 15));
    frames.push(await evCaptureAt(h, 45));
    return frames;
  },
  async event_lockpick_play_and_sound(h) {
    await openMap27Minigame(h, 36);
    h.beginScenario(0);
    const frames = [];
    frames.push(await evCaptureAt(h, 0));
    frames.push(await evCaptureAt(h, 10));
    frames.push(await evDragAt(h, 127, 376, 600, 332, 25, 8));
    return frames;
  },
  async event_extra_and_collection_nav(h) {
    await fromRoute(h, 10);
    await h.tapPanelObserved('route', panelIs('Extra'), [65, 577]);
    await h.stepUntil(() => h.formsNow().includes(48), 80);
    h.beginScenario(0);
    const frames = [];
    frames.push(await evCaptureAt(h, 10));
    frames.push(await evCaptureAt(h, 45));
    frames.push(await evTapAt(h, 794, 295, 90));
    frames.push(await evTapAt(h, 687, 167, 110));
    await leaveExtraToCollection(h);
    frames.push(await evCaptureAt(h, 155));
    frames.push(await evTapAt(h, 75, 302, 200));
    frames.push(await evTapAt(h, 75, 398, 245));
    return frames;
  },
  async event_inven_3_carousel_and_passchar(h) {
    await continueIntoPlay(h, true);
    await waitForFieldIdle(h);
    await h.tap(80, 40);
    await h.stepUntil(() => h.formsNow().includes(3), 80);
    h.beginScenario(0);
    const frames = [];
    frames.push(await evCaptureAt(h, 10));
    frames.push(await evCaptureAt(h, 45));
    frames.push(await evTapAt(h, 905, 320, 55));
    frames.push(await evTapAt(h, 480, 117, 65));
    frames.push(await evTapAt(h, 480, 328, 95));
    return frames;
  },
  async event_collection_detail_15_nav(h) {
    await openCollectionTab(h, 3, 57);
    await h.step(10);
    await h.tapPanelObserved('collection', (r) => r.kind === 'item' && r.unlocked === true && r.rect, [580, 173]);
    await h.stepUntil(() => h.formsNow().includes(15), 80);
    // Wait 16 ticks so the 60-tick Form 15 opening scroll latch has cleared
    // by scenario tick 45 when pnlRightPageBtn / pnlLeftPageBtn are tapped.
    await h.step(16);
    h.beginScenario(0);
    const frames = [];
    frames.push(await evCaptureAt(h, 10));
    frames.push(await evCaptureAt(h, 45));
    frames.push(await evTapAt(h, 910, 370, 55));
    frames.push(await evTapAt(h, 50, 150, 65));
    frames.push(await evTapAt(h, 900, 40, 95));
    return frames;
  },
  async event_choice_select_18_19_info(h) {
    await continueIntoPlay(h, true);
    await h.stepUntil(() => h.formsNow().includes(18), 160);
    h.beginScenario(0);
    const frames = [];
    frames.push(await evCaptureAt(h, 10));
    frames.push(await evCaptureAt(h, 45));
    frames.push(await evTapAt(h, 480, 197, 55));
    frames.push(await evTapAt(h, 80, 40, 65));
    const sub = await withSecondaryHarness('checkpoint_select3', h.inputs, async (h2) => {
      await continueIntoPlay(h2, true);
      await h2.stepUntil(() => h2.formsNow().includes(19), 160);
      h2.beginScenario(90);
      const f4 = await evCaptureAt(h2, 100);
      const f5 = await evTapAt(h2, 66, 263, 115);
      return [f4, f5];
    });
    frames.push(...sub);
    return frames;
  },
  async event_worldmap_35_select(h) {
    await continueIntoPlay(h, true);
    await advanceCutsceneToForm(h, 35, 30);
    h.beginScenario(0);
    const frames = [];
    frames.push(await evCaptureAt(h, 10));
    frames.push(await evCaptureAt(h, 45));
    frames.push(await evDragAt(h, 400, 320, 560, 320, 60, 6));
    frames.push(await evCaptureAt(h, 115));
    frames.push(await evTapAt(h, 625, 320, 135));
    frames.push(await evTapAt(h, 625, 320, 155));
    return frames;
  },
  async event_insight_22_and_subs_34(h) {
    await continueIntoPlay(h, true);
    await advanceCutsceneToForm(h, 22, 30);
    h.beginScenario(0);
    const frames = [];
    frames.push(await evCaptureAt(h, 10));
    frames.push(await evCaptureAt(h, 45));
    frames.push(await evTapAt(h, 480, 320, 95));
    frames.push(await evTapAt(h, 479, 190, 115));
    const sub = await withSecondaryHarness('checkpoint_subs', h.inputs, async (h2) => {
      await continueIntoPlay(h2, true);
      await advanceCutsceneToForm(h2, 34, 60);
      h2.beginScenario(115);
      const f4 = await evCaptureAt(h2, 125);
      // This save already has five clues in the answer phase. Exercise the
      // first live panel and cancel the confirmation. Its authored position
      // is unshifted, and the native demo's three-clue row has a different span.
      const clue = h2.routerRows('subs')?.find((r) => r.panel === 'pnlClue_00' && r.revealed)?.rect;
      if (!clue) throw new BlockedError('Form 34: no revealed first clue');
      const f5 = await evTapAt(h2, clue.x + clue.w / 2, clue.y + clue.h / 2, 170);
      const cancel = h2.routerRows('popup')?.find((r) => r.panel === 'RightButton')?.rect;
      if (!f5.forms.includes(8) || !cancel || h2.router()?.vmViewOf?.('subs')?.selected !== 0) {
        throw new BlockedError('Form 34: first clue did not open its confirmation');
      }
      const f6 = await evTapAt(h2, cancel.x + cancel.w / 2, cancel.y + cancel.h / 2, 235);
      if (!f6.forms.includes(34) || f6.forms.includes(8)) {
        throw new BlockedError('Form 34: cancel did not return to the clues');
      }
      return [f4, f5, f6];
    });
    frames.push(...sub);
    return frames;
  },
  async event_minigames_39_to_42_input(h) {
    await openMap27Minigame(h, 39);
    h.beginScenario(0);
    const frames = [];
    frames.push(await evCaptureAt(h, 15));
    await h.tap(487, 475);
    frames.push(await evTapAt(h, 740, 178, 25));
    const k40 = await withSecondaryHarness('checkpoint_keypad_41', h.inputs, async (h2) => {
      await openKeypad40(h2);
      h2.beginScenario(25);
      return [await evCaptureAt(h2, 40), await evTapAt(h2, 403, 233, 50)];
    });
    const r41 = await withSecondaryHarness('checkpoint_map27_minigames', h.inputs, async (h2) => {
      await openMap27Minigame(h2, 41);
      h2.beginScenario(50);
      return [await evCaptureAt(h2, 65), await evDragAt(h2, 349, 320, 349, 200, 75, 6)];
    });
    const d42 = await withSecondaryHarness('checkpoint_map27_minigames', h.inputs, async (h2) => {
      await openMap27Minigame(h2, 42);
      h2.beginScenario(75);
      return [await evCaptureAt(h2, 90), await evDragAt(h2, 591, 351, 480, 260, 100, 6)];
    });
    frames.push(...k40, ...r41, ...d42);
    return frames;
  },
  async event_extra_ending_49_replay(h) {
    await fromRoute(h, 10);
    await h.tapPanelObserved('route', panelIs('Extra'), [65, 577]);
    await h.stepUntil(() => h.formsNow().includes(48), 80);
    await h.step(10);
    await h.tapPanelObserved('extra', (r) => EXTRA_BTN_RE.ending.test(`${r.panel ?? ''} ${r.kind ?? ''}`) && r.rect, null);
    await h.stepUntil(() => h.formsNow().includes(49), 80);
    h.beginScenario(0);
    const frames = [];
    frames.push(await evCaptureAt(h, 10));
    frames.push(await evCaptureAt(h, 45));
    frames.push(await evTapAt(h, 552, 167, 65));
    frames.push(await evTapAt(h, 552, 455, 85));
    return frames;
  },
};

/** @param {string} name @param {Record<string, any>} [opts] */
export async function runWebEventScenario(name, opts = {}) {
  if (!EVENT_SCENARIO_NAMES.includes(name)) {
    throw new Error(`rop5-web-trace: unknown event scenario '${name}' (known: ${EVENT_SCENARIO_NAMES.join(', ')})`);
  }
  const driver = opts.playthrough ? EVENT_DRIVERS[name] : (h) => runEventProbe(h, name);
  return runTimeline(name, 'event-timeline', driver, opts);
}

async function runTimeline(name, mode, driver, opts) {
  if (!driver) return blockedTrace(name, mode, 'no live driver configured for this timeline');
  const h = createLiveBootHarness(opts.playthrough ? harnessOptsForScenario(name) : {});
  try {
    let frames = null;
    let driverError = null;
    try { frames = await driver(h); } catch (err) { driverError = err; }
    if (driverError instanceof BlockedError) return blockedTrace(name, mode, driverError.message);
    if (driverError) return blockedTrace(name, mode, `live bootPack5 failed: ${sanitizeError(driverError)}`);
    if (!Array.isArray(frames) || frames.length < 2 || frames.some((f) => !Array.isArray(f?.ops))) {
      return blockedTrace(name, mode, 'timeline requires at least two valid frames');
    }
    if (!frames.some((f) => f.ops.length > 0)) {
      return blockedTrace(name, mode, 'timeline produced no draw ops');
    }
    if (opts.snapshotsDir) {
      let capture = 'form-probe-end';
      if (mode === 'session') capture = 'session-probe-end';
      else if (opts.playthrough) capture = 'playthrough-end';
      await captureUiSnapshot(h, name, opts.snapshotsDir, capture);
    }
    return okTrace(name, mode, frames, h.inputs);
  } finally {
    h.dispose();
  }
}

export async function runAllWebEventScenarios(opts = {}) {
  return runSeries(EVENT_SCENARIO_NAMES, runWebEventScenario, opts);
}

export async function runWebSessionScenario(name, opts = {}) {
  if (!SESSION_SCENARIO_NAMES.includes(name)) throw new Error('Unknown session: ' + name);
  if (opts.playthrough) throw new Error('Scripted sessions do not support --playthrough');
  return runTimeline(name, 'session', (h) => runSessionProbe(h, name), opts);
}

export async function runAllWebSessionScenarios(opts = {}) {
  return runSeries(SESSION_SCENARIO_NAMES, runWebSessionScenario, opts);
}

// ---------------------------------------------------------------------------
// CLI.
// ---------------------------------------------------------------------------

function serializeTrace(trace) {
  return `${JSON.stringify(trace, null, 2)}\n`;
}

function parseCli(argv) {
  const args = {
    list: false, all: false, scenario: null, out: null, outDir: null,
    listSessions: false, allSessions: false,
    listEvents: false, allEvents: false, eventScenario: null, help: false, playthrough: false, snapshotsDir: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--list-scenarios' || arg === '--list') args.list = true;
    else if (arg === '--playthrough') args.playthrough = true;
    else if (arg === '--all') args.all = true;
    else if (arg === '--scenario') args.scenario = argv[++i] ?? null;
    else if (arg === '--list-events') args.listEvents = true;
    else if (arg === '--list-sessions') args.listSessions = true;
    else if (arg === '--all-sessions') args.allSessions = true;
    else if (arg === '--all-events') args.allEvents = true;
    else if (arg === '--event-scenario') args.eventScenario = argv[++i] ?? null;
    else if (arg === '--out') args.out = argv[++i] ?? null;
    else if (arg === '--out-dir') args.outDir = argv[++i] ?? null;
    else if (arg === '--snapshots-dir') {
      args.snapshotsDir = argv[++i] ?? null;
      if (!args.snapshotsDir || args.snapshotsDir.startsWith('--')) throw new Error('rop5-web-trace: --snapshots-dir requires a directory path');
    }
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`rop5-web-trace: unknown argument '${arg}'`);
  }
  return args;
}

function writeTraceOut(trace, args) {
  const text = serializeTrace(trace);
  if (args.out) {
    fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
    fs.writeFileSync(args.out, text, 'utf8');
  } else if (args.outDir) {
    fs.mkdirSync(args.outDir, { recursive: true });
    fs.writeFileSync(path.join(args.outDir, `${trace.scenario}.json`), text, 'utf8');
  } else {
    process.stdout.write(text);
  }
}

function reportTraces(traces, withReqs = false) {
  for (const trace of traces) {
    const count = trace.frames.reduce((sum, f) => sum + f.ops.length, 0);
    const reqs = trace.frames.reduce((sum, f) => sum + (f.reqs?.length ?? 0), 0);
    const detail = withReqs
      ? `${count} ops, ${trace.frames.length} frames, ${reqs} reqs`
      : `${count} ops, ${trace.frames.length} frames`;
    process.stdout.write(`${trace.scenario}: ${trace.status} (${detail})\n`);
    if (trace.status !== 'ok' && trace.error) process.stderr.write(`  ${trace.scenario}: ${trace.error}\n`);
  }
}

async function main(argv) {
  const args = parseCli(argv);
  validateSnapshotsArgs(args);
  if (args.help) {
    process.stdout.write([
      'Usage:',
      '  node tools/diff-harness/rop5_web_trace.mjs --list-scenarios',
      '  node tools/diff-harness/rop5_web_trace.mjs --scenario <name> [--out <path>] [--out-dir <dir>]',
      '  node tools/diff-harness/rop5_web_trace.mjs --all --out-dir <dir>',
      '  node tools/diff-harness/rop5_web_trace.mjs --list-events',
      '  node tools/diff-harness/rop5_web_trace.mjs --event-scenario <name> [--out <path>] [--out-dir <dir>]',
      '  node tools/diff-harness/rop5_web_trace.mjs --all-events --out-dir <dir>',
      '  node tools/diff-harness/rop5_web_trace.mjs --list-sessions',
      '  node tools/diff-harness/rop5_web_trace.mjs --all-sessions --out-dir <dir>',
      '  --scenario also accepts a session name.',
      '  --playthrough follows ordinary game navigation for static and event scenarios.',
      '  --snapshots-dir <dir> with --all/--all-events/--all-sessions/--scenario/--event-scenario (with or without --playthrough, except sessions) writes one UI snapshot per successful scenario, distinct from --out-dir.',
      '',
    ].join('\n'));
    return 0;
  }
  if (args.list) {
    process.stdout.write(`${JSON.stringify([...SCENARIO_NAMES])}\n`);
    return 0;
  }
  if (args.listEvents) {
    process.stdout.write(`${JSON.stringify([...EVENT_SCENARIO_NAMES])}\n`);
    return 0;
  }
  if (args.listSessions) {
    process.stdout.write(JSON.stringify(SESSION_SCENARIO_NAMES) + '\n');
    return 0;
  }
  if (args.allSessions) {
    reportTraces(await runAllWebSessionScenarios({ ...args, outDir: args.outDir ?? '.' }), true);
    return 0;
  }
  if (args.eventScenario) {
    const trace = await runWebEventScenario(args.eventScenario, args);
    writeTraceOut(trace, args);
    return 0;
  }
  if (args.allEvents) {
    const traces = await runAllWebEventScenarios({ ...args, outDir: args.outDir ?? '.' });
    reportTraces(traces, true);
    return 0;
  }
  if (args.scenario) {
    const trace = await runWebScenario(args.scenario, args);
    writeTraceOut(trace, args);
    return 0;
  }
  if (args.all) {
    const traces = await runAllWebScenarios({ ...args, outDir: args.outDir ?? '.' });
    reportTraces(traces);
    return 0;
  }
  process.stderr.write(
    'rop5-web-trace: expected --list-scenarios, --scenario <name>, --all --out-dir <dir>, '
    + '--list-events, --event-scenario <name>, --all-events, --list-sessions or --all-sessions\n',
  );
  return 2;
}

const isMain = (() => {
  try {
    return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
  } catch {
    return false;
  }
})();

if (isMain) {
  main(process.argv.slice(2)).then(
    (code) => { process.exitCode = code; },
    (err) => {
      process.stderr.write(`${err?.message ?? err}\n`);
      process.exitCode = 2;
    },
  );
}
