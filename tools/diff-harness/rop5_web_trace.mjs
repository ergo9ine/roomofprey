#!/usr/bin/env node
// @ts-check
/**
 * Pack 5 web draw-trace driver (`rop5-draw-trace-v1`), pure Node.
 *
 * Boots the REAL Pack 5 runtime through `bootPack5()` over the canonical
 * six frozen runtime ports and records every Canvas2D draw op the live
 * painters emit, with genuine pointer/key input through the input port
 * and a deterministic fake clock (33 ms deadline loop). No painter or UI
 * internal is imported or driven directly: observation happens only at
 * the port seams (surface recording context, media elements, storage,
 * dataset) the runtime already publishes.
 *
 * Usage:
 *   node tools/diff-harness/rop5_web_trace.mjs --list-scenarios
 *   node tools/diff-harness/rop5_web_trace.mjs --scenario <name> [--out <path>] [--out-dir <dir>]
 *   node tools/diff-harness/rop5_web_trace.mjs --all --out-dir <dir>
 *   node tools/diff-harness/rop5_web_trace.mjs --list-events
 *   node tools/diff-harness/rop5_web_trace.mjs --event-scenario <name> [--out <path>] [--out-dir <dir>]
 *   node tools/diff-harness/rop5_web_trace.mjs --all-events --out-dir <dir>
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { bootPack5 } from '../../src/packs/rop5/index.js';
import { createRuntimePorts } from '../../src/runtime/ports.js';
import { parseRoP5Tables, getRoP5SoundFileName } from '../../src/packs/rop5/core/tables.js';
import { ROP5_FONT_METRICS } from '../../src/packs/rop5/render/font-metrics.js';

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

class RecordingCanvas2D {
  constructor(canvas, harness, { scratch = false } = {}) {
    this.canvas = canvas;
    this._harness = harness;
    this._scratch = scratch;
    this.ops = [];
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
    this.ops.push(op);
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
    this.ops.push(op);
  }
  fillRect(x, y, w, h) { this._flushStrokes(); this._recordRect(x, y, w, h, this._state.fillStyle); }
  clearRect(x, y, w, h) { this._flushStrokes(); this._recordRect(x, y, w, h, this._state.fillStyle, 'clear'); }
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
    this.ops.push({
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
      this.ops.push(op);
      painted += 1;
    }
    return painted;
  }

  drawImage(...args) {
    this._flushStrokes();
    const img = args[0];
    let srcRect = null;
    let dx; let dy; let dw; let dh;
    if (args.length >= 9) {
      srcRect = args.slice(1, 5).map((v) => Math.round(Number(v) || 0));
      [dx, dy, dw, dh] = args.slice(5, 9);
    } else if (args.length >= 5) {
      [dx, dy, dw, dh] = args.slice(1, 5);
    } else if (args.length >= 3) {
      [dx, dy] = args.slice(1, 3);
      const meta0 = this._harness.drawableMetaOf(img);
      dw = meta0?.w ?? img?.w ?? img?.width ?? 0;
      dh = meta0?.h ?? img?.h ?? img?.height ?? 0;
    } else {
      return;
    }
    dx = Number(dx) || 0; dy = Number(dy) || 0; dw = Number(dw) || 0; dh = Number(dh) || 0;
    const scratchCtx = this._harness.scratchCtxOf(img);
    if (scratchCtx) {
      const full = srcRect ?? [0, 0, img.width || dw, img.height || dh];
      this._replayScratch(scratchCtx, full, [dx, dy, dw, dh]);
      return;
    }
    const meta = this._harness.drawableMetaOf(img);
    const naturalW = meta?.w ?? img?.w ?? img?.width ?? srcRect?.[2] ?? dw;
    const naturalH = meta?.h ?? img?.h ?? img?.height ?? srcRect?.[3] ?? dh;
    const box = transformBoxOf(this._state.transform, dx, dy, dw, dh);
    const flip = box.flip !== 0 || this._state.flipFlags !== 0;
    this.ops.push({
      kind: 'image', formId: this._formId(),
      setNo: meta?.setNo ?? img?.setNo ?? null,
      imgNo: meta?.imgNo ?? img?.imgNo ?? img?.idx ?? img?.image ?? null,
      x: box.x, y: box.y, w: box.w, h: box.h,
      srcRect: srcRect ?? [0, 0, Math.round(Number(naturalW) || 0), Math.round(Number(naturalH) || 0)],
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
    this._pendingStrokes = [];
    this._stack = [];
    this._pathBoxes = [];
    this._pathIsShape = false;
    this._state = RecordingCanvas2D.freshState();
  }
  drainOps() {
    this._flushStrokes();
    const out = this.ops.slice();
    this.ops.length = 0;
    return out;
  }
}

/** Canvas stub whose 2d context is a RecordingCanvas2D (main or scratch). */
class RecordingCanvas {
  constructor(harness, { width = VIEW_W, height = VIEW_H, scratch = false } = {}) {
    this._harness = harness;
    this._w = Math.max(0, Math.round(width) || 0);
    this._h = Math.max(0, Math.round(height) || 0);
    this._ctx = null;
    this._scratch = scratch;
    this.style = {};
    this.dataset = {};
    this.ownerDocument = harness.doc;
    this.clientWidth = scratch ? 0 : VIEW_W;
    this.clientHeight = scratch ? 0 : VIEW_H;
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
      this._ctx = new RecordingCanvas2D(this, this._harness, { scratch: this._scratch });
      this._harness.registerScratch(this, this._ctx);
    }
    return this._ctx;
  }
  getBoundingClientRect() {
    if (this._scratch) return { x: 0, y: 0, left: 0, top: 0, width: this._w, height: this._h, right: this._w, bottom: this._h };
    return { x: 0, y: 0, left: 0, top: 0, width: VIEW_W, height: VIEW_H, right: VIEW_W, bottom: VIEW_H };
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
// Sound file -> SOUND row id map (lazy, from the staged xlsx tables).
// ---------------------------------------------------------------------------

let soundFileToIdCache = null;
function soundFileToId() {
  if (soundFileToIdCache) return soundFileToIdCache;
  const map = new Map();
  try {
    const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs', 'xlsx.png', 'container.bin')));
    const tables = parseRoP5Tables(bytes);
    const count = tables.sheets?.SET_01?.count ?? 4177;
    for (let i = 0; i < count; i += 1) {
      try {
        const file = getRoP5SoundFileName(tables, i);
        if (file && !map.has(file)) map.set(file, i);
      } catch { /* empty row */ }
    }
  } catch { /* map stays empty: payloads fall back to basenames */ }
  soundFileToIdCache = map;
  return map;
}
function soundIdOfSrc(src) {
  const file = String(src ?? '').split('/').pop();
  if (!file) return null;
  const id = soundFileToId().get(file);
  return id === undefined ? file : id;
}

// ---------------------------------------------------------------------------
// Structured cfl-ui trace op cloning (session.js `cflUiDrawOp` events).
// Plain-data deep clone of the emitted op: finite numbers are kept and
// non-finite numbers become 0 (the canvas helpers' `Number(v) || 0`
// convention), host filesystem paths are stripped to a relative form or
// basename, and non-plain values (functions, class instances, cycles)
// are dropped/nulled so a captured op is always JSON-serializable.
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

export function createLiveBootHarness() {
  const harness = {
    tick: 0,
    handle: null,
    disposed: false,
    inputs: [],
    diagErrors: [],
    statuses: [],
    reqBuffer: [],
    // Structured cfl-ui trace events (session.js via diag.emitTrace):
    // live draw ops since the last step/drain boundary, the last
    // stepped frame's draw-op snapshot, and reqs since the last
    // capture/clearReqs (mirroring reqBuffer semantics).
    cflUiDrawOps: [],
    cflUiReqs: [],
    _stepCflUiDrawOps: null,
    _clockMs: 0,
    _frameCbs: new Map(),
    _nextFrameId: 1,
    _inputListeners: new Set(),
    _drawableMeta: new WeakMap(),
    _scratchCtxs: new WeakMap(),
    _channels: new Map(),
    _storageMap: new Map(),
    _muted: false,
    _unlocked: false,
    _suspended: false,
    _lastSfxDataset: null,
    _pendingUiSounds: [],
    _prevForms: null,
    _lastFrameOpsSig: null,
    _formSig: null,
    _formTopCache: 0,
    _navigatorPin: null,
  };

  harness.drawableMetaOf = (img) => {
    if (!img || (typeof img !== 'object' && typeof img !== 'function')) return null;
    return harness._drawableMeta.get(img) ?? null;
  };
  harness.scratchCtxOf = (img) => {
    if (!img || (typeof img !== 'object' && typeof img !== 'function')) return null;
    return harness._scratchCtxs.get(img) ?? null;
  };
  harness.registerScratch = (cv, ctx) => { harness._scratchCtxs.set(cv, ctx); };

  // Document/window/canvas first (ports close over them).
  const { doc, elements } = createDocStub(harness);
  harness.doc = doc;
  const win = createWinStub(harness, doc);
  harness.win = win;
  const canvas = new RecordingCanvas(harness, { width: VIEW_W, height: VIEW_H, scratch: false });
  canvas.id = 'game';
  canvas.ownerDocument = doc;
  harness.canvas = canvas;
  harness.mainCtx = canvas.getContext('2d');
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

  harness.recordReq = (req) => { harness.reqBuffer.push(req); };
  harness.onVibratePulse = () => {};
  harness.onAudioPlay = (el) => {
    const id = String(el.id ?? '');
    const soundId = soundIdOfSrc(el.src);
    if (id === 'rop5-bgm') harness.recordReq(['bgm_play', soundId]);
    else if (id.startsWith('rop5-voice-')) harness.recordReq(['voice_play', soundId]);
    else if (id.startsWith('rop5-sfx-') || id === '') harness.recordReq(['evt_sound', soundId]);
    else harness.recordReq(['evt_sound', soundId]);
  };
  harness.onAudioPause = (el) => {
    const id = String(el.id ?? '');
    if (id === 'rop5-bgm' && el.src) harness.recordReq(['bgm_stop', 0]);
  };

  // --- dataset observation helpers (read-only) ---
  harness.dataset = () => canvas.dataset;
  harness.datasetForm = () => canvas.dataset.rop5Form ?? null;
  harness.router = () => {
    try { return harness.handle?.router?.() ?? null; } catch { return null; }
  };
  harness.routerRows = (screen) => {
    try { return harness.router()?.rowsOf?.(screen) ?? null; } catch { return null; }
  };
  harness.formsNow = () => {
    const router = harness.router();
    let stack = [];
    try { stack = router?.stackOf?.() ?? []; } catch { stack = []; }
    const forms = new Set();
    if (Array.isArray(stack) && stack.length > 0) {
      if (canvas.dataset.rop5State === 'play') forms.add(1);
      for (const frame of stack) {
        if (frame.screen === 'collection') {
          const sub = Number.isInteger(frame.formId) ? frame.formId : 55;
          if (sub === 15) forms.add(15);
          else {
            let tab = null;
            try { tab = router.frameInfoOf?.('collection')?.tab ?? null; } catch { tab = null; }
            const tabForms = {
              intro: [12, 55, 58], character: [12, 56, 58], case: [12, 57, 58],
              location: [12, 57, 58], misc: [12, 58], common: [12, 58],
            }[tab];
            if (tabForms) for (const f of tabForms) forms.add(f);
            else { forms.add(12); forms.add(sub); if (sub !== 58) forms.add(58); }
          }
        } else if (frame.screen === 'extra') {
          let id = null;
          try { id = router.vmViewOf?.('extra')?.formId ?? null; } catch { id = null; }
          forms.add(Number.isInteger(id) ? id : (Number.isInteger(frame.formId) ? frame.formId : 48));
        } else if (Number.isInteger(frame.formId)) {
          forms.add(frame.formId);
        }
      }
    } else {
      const f = Number(canvas.dataset.rop5Form);
      if (Number.isInteger(f)) forms.add(f);
      else if (canvas.dataset.rop5State === 'play') forms.add(1);
    }
    return [...forms].sort((a, b) => a - b);
  };
  harness.formIdForOp = () => {
    const router = harness.router();
    let stack = [];
    try { stack = router?.stackOf?.() ?? []; } catch { stack = []; }
    const topFrame = Array.isArray(stack) && stack.length > 0 ? stack[stack.length - 1] : null;
    if (topFrame) {
      if (topFrame.screen === 'extra') {
        let id = null;
        try { id = router.vmViewOf?.('extra')?.formId ?? null; } catch { id = null; }
        return Number.isInteger(id) ? id : (Number.isInteger(topFrame.formId) ? topFrame.formId : 48);
      }
      if (topFrame.screen === 'collection') {
        let id = null;
        try { id = router.collectionViewOf?.()?.formId ?? null; } catch { id = null; }
        return Number.isInteger(id) ? id : (Number.isInteger(topFrame.formId) ? topFrame.formId : 55);
      }
    }
    const sig = `${canvas.dataset.rop5Form ?? ''}|${canvas.dataset.rop5RouterStack ?? ''}|${canvas.dataset.rop5State ?? ''}`;
    if (sig === harness._formSig) return harness._formTopCache;
    harness._formSig = sig;
    let top = topFrame && Number.isInteger(topFrame.formId) ? topFrame.formId : 0;
    if (!top) {
      const f = Number(canvas.dataset.rop5Form);
      top = Number.isInteger(f) ? f : 0;
    }
    harness._formTopCache = top;
    return top;
  };
  harness.signature = () => [
    canvas.dataset.rop5Form ?? '', canvas.dataset.rop5State ?? '',
    canvas.dataset.rop5RouterStack ?? '', canvas.dataset.rop5Popup ?? '',
    canvas.dataset.rop5FormState ?? '',
  ].join('|');

  // --- clock stepping ---
  const drainMicro = async () => {
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));
  };
  harness.step = async (n = 1) => {
    for (let i = 0; i < n; i += 1) {
      harness._clockMs += FRAME_MS;
      harness.tick += 1;
      const batch = [...harness._frameCbs.entries()];
      harness._frameCbs.clear();
      for (const [, cb] of batch) cb(harness._clockMs);
      await drainMicro();
      // One rAF step = one painted frame: keep only this step's ops so a
      // capture never accumulates intermediate paints.
      harness._stepOps = harness.mainCtx.drainOps();
      // Structured cfl-ui draw ops take the same per-step snapshot
      // (superseding the previous step's), never an accumulation
      // across steps.
      harness._stepCflUiDrawOps = harness.cflUiDrawOps.slice();
      harness.cflUiDrawOps.length = 0;
    }
  };
  harness.lastStepOps = () => harness._stepOps ?? [];
  harness.stepUntil = async (pred, maxSteps = 300) => {
    for (let i = 0; i < maxSteps; i += 1) {
      if (pred()) return true;
      await harness.step(1);
      harness.drainOps();
    }
    return pred();
  };
  harness.drainOps = () => {
    const ops = harness.mainCtx.drainOps();
    if (harness.cflUiDrawOps.length > 0) {
      // Live structured ops drained here join the pending step
      // snapshot so a following captureFrame (which reads canvas ops
      // through drainOps when no step snapshot exists) sees them
      // exactly once. An empty live buffer leaves the snapshot intact.
      harness._stepCflUiDrawOps = [
        ...(harness._stepCflUiDrawOps ?? []),
        ...harness.cflUiDrawOps.slice(),
      ];
      harness.cflUiDrawOps.length = 0;
    }
    return ops;
  };
  harness.discardOps = () => {
    harness.mainCtx.drainOps();
    // Discard only live structured ops (emitted since the last step
    // snapshot), mirroring the canvas drain above. The last step's
    // snapshot is retained until the next step/capture, and
    // cflUiReqs are retained like reqBuffer (drained by
    // captureFrame/clearReqs, not here).
    harness.cflUiDrawOps.length = 0;
  };
  harness.clearReqs = () => {
    harness.reqBuffer.length = 0;
    harness.cflUiReqs.length = 0;
  };

  // --- genuine input dispatch through the input port + canvas/doc ---
  harness.dispatchPointer = (type, x, y, extra = {}) => {
    const event = {
      type, target: canvas,
      clientX: Math.round(x), clientY: Math.round(y),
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

  // --- frame capture ---
  harness.captureFrame = () => {
    const canvasOps = harness._stepOps ? harness._stepOps : harness.drainOps();
    harness._stepOps = null;
    // Drain this frame's structured cfl-ui draw ops: the last step
    // snapshot plus any emitted since it (e.g. a manual emitTrace).
    // Both buffers are reset here so a later capture never repeats them.
    const cflUiDrawOps = [
      ...(harness._stepCflUiDrawOps ?? []),
      ...harness.cflUiDrawOps.slice(),
    ];
    harness._stepCflUiDrawOps = null;
    harness.cflUiDrawOps.length = 0;
    // Frame ops rule (exact):
    // - No structured ops: frame.ops is the recorded Canvas2D ops,
    //   untouched (legacy screens not yet on cfl-ui).
    // - Structured ops present: they replace, per integer formId, the
    //   anonymous Canvas2D ops recorded for the same formId (zero
    //   duplicates for that form), structured ops appended in emission
    //   order after the remaining Canvas2D ops (cfl-ui paints last in
    //   a frame). Canvas2D ops for other formIds are preserved. If no
    //   structured op carries an integer formId, the current top form
    //   (formIdForOp) is the replaced formId.
    let ops = canvasOps;
    if (cflUiDrawOps.length > 0) {
      const replaceFormIds = new Set();
      for (const cflOp of cflUiDrawOps) {
        if (Number.isInteger(cflOp?.formId)) replaceFormIds.add(cflOp.formId);
      }
      if (replaceFormIds.size === 0) replaceFormIds.add(harness.formIdForOp());
      ops = [
        ...canvasOps.filter((canvasOp) => !replaceFormIds.has(canvasOp?.formId)),
        ...cflUiDrawOps,
      ];
    }
    const forms = harness.formsNow();
    const reqs = [];
    // Audio reqs drained from the media elements during this frame window.
    reqs.push(...harness.reqBuffer);
    harness.reqBuffer.length = 0;
    // Title-verdict UI sounds are published on the canvas dataset; match
    // them against the drained sfx plays by file name so the canonical
    // `ui_sound <id>` payload lands instead of the raw evt_sound.
    const sfxDataset = canvas.dataset.rop5Sfx ?? null;
    if (sfxDataset && sfxDataset !== harness._lastSfxDataset && !sfxDataset.startsWith('refused:')) {
      const sep = sfxDataset.indexOf(':');
      const uiId = sep > 0 ? Number(sfxDataset.slice(0, sep)) : NaN;
      const file = sep > 0 ? sfxDataset.slice(sep + 1) : '';
      if (Number.isInteger(uiId)) {
        const rowId = soundFileToId().get(file);
        const idx = reqs.findIndex((r) => Array.isArray(r) && r[0] === 'evt_sound' && r[1] === rowId);
        if (idx >= 0) reqs[idx] = ['ui_sound', uiId];
        else reqs.push(['ui_sound', uiId]);
      }
    }
    harness._lastSfxDataset = sfxDataset;
    // Form transition reqs from the observed forms diff.
    if (harness._prevForms) {
      for (const f of harness._prevForms) if (!forms.includes(f)) reqs.push(['form_close', f]);
      for (const f of forms) if (!harness._prevForms.includes(f)) reqs.push(['form_open', f]);
    }
    harness._prevForms = [...forms];
    // Append drained structured cfl-ui reqs (accumulated since the last
    // capture/clearReqs, like reqBuffer) in emission order, then reset
    // so a later capture never repeats them.
    reqs.push(...harness.cflUiReqs.slice());
    harness.cflUiReqs.length = 0;
    const frame = { tick: harness.tick, forms, ops, reqs };
    harness._lastFrameOpsSig = JSON.stringify(ops);
    return frame;
  };

  // --- ports ---
  const mediaPort = {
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

  const inputPort = {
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

  let logicalW = VIEW_W;
  let logicalH = VIEW_H;
  const layoutCallbacks = new Set();
  const surfacePort = {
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
      let setNo = null;
      let imgNo = null;
      const m = /^(\d+)\/(\d+)$/.exec(String(spec.key ?? ''));
      if (m) { setNo = Number(m[1]); imgNo = Number(m[2]); }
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

  const storageImpl = {
    ready: Promise.resolve({ mode: 'memory', ready: true }),
    get length() { return harness._storageMap.size; },
    getItem(key) {
      const v = harness._storageMap.get(String(key));
      return v === undefined ? null : v;
    },
    setItem(key, value) {
      const k = String(key);
      harness._storageMap.set(k, String(value));
      if (/save/i.test(k) || k.startsWith('dg.')) {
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

  const jsonTextCache = new Map();
  const bytesCache = new Map();
  const netPort = {
    dataBase: 'assets5/',
    resolveUrl(relPath) { return `assets5/${String(relPath).replace(/^\/+/, '')}`; },
    async fetchJson(relPath) {
      const rel = String(relPath);
      let text = jsonTextCache.get(rel);
      if (text === undefined) {
        text = fs.readFileSync(path.join(ASSETS5, rel), 'utf8');
        jsonTextCache.set(rel, text);
      }
      return JSON.parse(text);
    },
    async fetchBytes(relPath) {
      const rel = String(relPath);
      let cached = bytesCache.get(rel);
      if (!cached) {
        const staged = path.join(ASSETS5, rel);
        if (!fs.existsSync(staged)) throw new Error(`rop5-web-trace: staged bytes missing '${rel}'`);
        cached = new Uint8Array(fs.readFileSync(staged));
        bytesCache.set(rel, cached);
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

  const diagPort = {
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
    // session.js structured cfl-ui events land here: draw ops are
    // cloned/sanitized into the live per-frame buffer, reqs are kept
    // as emitted until the next capture drains them.
    emitTrace(event) {
      if (event?.kind === 'cflUiDrawOp' && event.op && typeof event.op === 'object') {
        harness.cflUiDrawOps.push(cloneSanitizedCflUiOp(event.op));
      } else if (event?.kind === 'cflUiReq' && event.req !== undefined) {
        harness.cflUiReqs.push(event.req);
      }
    },
  };

  harness.ports = createRuntimePorts({
    media: mediaPort,
    input: inputPort,
    surface: surfacePort,
    storage: storageImpl,
    net: netPort,
    diag: diagPort,
  });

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
    await drainMicro();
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

async function bootToTitle(h) {
  await h.boot();
  await h.step(2);
  await h.tap(480, 320);
  const ok = await h.stepUntil(() => h.datasetForm() === '53', 400);
  if (!ok) {
    throw new BlockedError(
      `bootPack5 did not reach Form 53 title via a genuine release tap (observed form=${h.datasetForm()}, state=${h.canvas.dataset.rop5State}, paint=${h.canvas.dataset.rop5Paint})`,
    );
  }
  h.discardOps();
  h.clearReqs();
  h._prevForms = h.formsNow();
}

async function fromRoute(h) {
  await bootToTitle(h);
  await toRoute(h);
  await settleSteps(h, 20);
}

async function toRoute(h) {
  await h.tap(463, 422);
  const ok = await h.stepUntil(() => h.formsNow().includes(43), 240);
  if (!ok) throw new BlockedError(`tap (463,422) on Form 53 did not open RouteMap Form 43 (observed forms=${h.formsNow().join(',')})`);
  if (DEBUG) dbg('route rows:', JSON.stringify(h.routerRows('route')));
  h.discardOps();
}

async function toIntro(h) {
  await h.tapPanelObserved('route', (r) => (
    r.kind === 'route-node' && r.clickable === true && r.rect && r.rect.w > 0
  ), [578, 320]);
  const ok = await h.stepUntil(() => h.datasetForm() === '44' || h.formsNow().includes(44), 240);
  if (!ok) throw new BlockedError(`episode tap on RouteMap did not open Intro Form 44 (observed forms=${h.formsNow().join(',')})`);
  h.discardOps();
}

async function toPlay(h) {
  await h.tap(790, 585);
  const ok = await h.stepUntil(() => h.canvas.dataset.rop5State === 'play' || h.formsNow().includes(1), 400);
  if (!ok) {
    throw new BlockedError(`New Game tap (790,585) on Intro Form 44 did not enter play (observed forms=${h.formsNow().join(',')}, state=${h.canvas.dataset.rop5State}, play=${h.canvas.dataset.rop5Play ?? ''})`);
  }
  h.discardOps();
}

async function settleSteps(h, n) {
  for (let i = 0; i < n; i += 1) {
    await h.step(1);
    h.discardOps();
  }
}

async function captureStatic(h, expectedForms, label) {
  const forms = h.formsNow();
  const hit = expectedForms.some((f) => forms.includes(f));
  if (!hit) {
    throw new BlockedError(`${label}: expected form ${expectedForms.join('/')} but observed forms=[${forms.join(',')}] (state=${h.canvas.dataset.rop5State}, popup=${h.canvas.dataset.rop5Popup ?? ''})`);
  }
  h.discardOps();
  h.clearReqs();
  h._prevForms = forms;
  await h.step(1);
  const frame = h.captureFrame();
  if (!frame.ops.length) {
    throw new BlockedError(`${label}: settled frame on forms [${forms.join(',')}] produced 0 draw ops at the recording surface`);
  }
  return frame;
}

const panelIs = (substr) => (r) => String(r.panel ?? '').includes(substr);
const panelOrKind = (substr) => (r) => `${r.panel ?? ''} ${r.kind ?? ''}`.includes(substr);

const STATIC_DRIVERS = {
  async title_b_idle(h) {
    await bootToTitle(h);
    // Native Form 53 in `title_b_idle.json` is captured 22 ticks after
    // entering `TITLE_STATE_IDLE` (`777:0` cut 22, `776:3` cut 12 alpha 204,
    // Guest still hidden).
    await settleSteps(h, 22);
    return captureStatic(h, [53], 'title_b_idle');
  },
  async routemap_hub_rest(h) {
    await bootToTitle(h);
    await toRoute(h);
    await settleSteps(h, 50);
    return captureStatic(h, [43], 'routemap_hub_rest');
  },
  async episode_intro_startup(h) {
    await fromRoute(h);
    await toIntro(h);
    await settleSteps(h, 100);
    return captureStatic(h, [44], 'episode_intro_startup');
  },
  async options_menu_default(h) {
    await fromRoute(h);
    await h.tap(894, 474);
    await settleSteps(h, 50);
    return captureStatic(h, [14], 'options_menu_default');
  },
  async extra_main_48(h) {
    await fromRoute(h);
    await h.tapPanelObserved('route', panelIs('Extra'), [65, 577]);
    await settleSteps(h, 50);
    return captureStatic(h, [48], 'extra_main_48');
  },
  async extra_ending_49(h) {
    return extraPage(h, 'ending', 49);
  },
  async extra_achievement_50(h) {
    return extraPage(h, 'achievement', 50);
  },
  async extra_artwork_51(h) {
    return extraPage(h, 'artwork', 51);
  },
  async extra_sound_52(h) {
    return extraPage(h, 'sound', 52);
  },
  async collection_main_55(h) {
    await fromRoute(h);
    await h.tapPanelObserved('route', panelIs('Collection'), [66, 474]);
    await settleSteps(h, 50);
    return captureStatic(h, [55], 'collection_main_55');
  },
  async collection_detail_56_1card(h) {
    return collectionTab(h, 56, 'collection_detail_56_1card');
  },
  async collection_detail_56_2card(h) {
    return collectionTab(h, 56, 'collection_detail_56_2card');
  },
  async collection_theater_57(h) {
    return collectionTab(h, 57, 'collection_theater_57');
  },
  async collection_character_58(h) {
    return collectionTab(h, 58, 'collection_character_58');
  },
  async collection_detail_15(h) {
    await fromRoute(h);
    await h.tapPanelObserved('route', panelIs('Collection'), [66, 474]);
    await settleSteps(h, 50);
    const rows = h.routerRows('collection') ?? [];
    const introRow = rows.find((r) => r.kind === 'intro-item' && r.unlocked !== false && r.rect);
    if (!introRow) {
      throw new BlockedError('fresh profile collection has no unlocked intro item; the standalone Form 15 reader is unreachable without save-seeded unlocks');
    }
    await h.tap(introRow.rect.x + (introRow.rect.w >> 1), introRow.rect.y + (introRow.rect.h >> 1));
    await settleSteps(h, 50);
    return captureStatic(h, [15], 'collection_detail_15');
  },
  async ingame_hud_dialogue(h) {
    await fromRoute(h);
    await toIntro(h);
    await settleSteps(h, 30);
    await toPlay(h);
    // The opening script parks on delay waits before the first print
    // line; genuine centre taps advance it to visible dialogue. Peek
    // each settled frame and stop as soon as text is actually drawn.
    for (let i = 0; i < 14; i += 1) {
      await settleSteps(h, 15);
      await h.step(1);
      const peek = h.lastStepOps();
      if (peek.some((o) => o.kind === 'text' && o.text)) break;
      await h.tap(480, 520);
    }
    return captureStatic(h, [1], 'ingame_hud_dialogue');
  },
  async ingame_menus_popups(h) {
    await fromRoute(h);
    await toIntro(h);
    await settleSteps(h, 30);
    await toPlay(h);
    await settleSteps(h, 30);
    await h.key('Escape', 27);
    await settleSteps(h, 50);
    return captureStatic(h, [4], 'ingame_menus_popups');
  },
  async common_popup_yesno_08(h) {
    await fromRoute(h);
    await toIntro(h);
    await settleSteps(h, 30);
    await h.key('Escape', 27);
    await settleSteps(h, 50);
    const popup = h.canvas.dataset.rop5Popup ?? '';
    if (!/confirm|popup/.test(popup) && !h.formsNow().includes(8)) {
      throw new BlockedError(`Escape on Intro Form 44 did not open a confirm popup (popup=${popup}, forms=[${h.formsNow().join(',')}])`);
    }
    return captureStatic(h, [59, 8, 44], 'common_popup_yesno_08');
  },
};

async function extraPage(h, kind, formId) {
  await fromRoute(h);
  await h.tapPanelObserved('route', panelIs('Extra'), [65, 577]);
  await settleSteps(h, 40);
  const hints = {
    ending: /ending/i,
    achievement: /achiev/i,
    artwork: /artwork|art/i,
    sound: /sound/i,
  }[kind];
  await h.tapPanelObserved('extra', (r) => hints.test(`${r.panel ?? ''} ${r.kind ?? ''}`) && r.rect, null);
  await settleSteps(h, 50);
  return captureStatic(h, [formId], `extra_${kind}_${formId}`);
}

async function toCollection(h) {
  await fromRoute(h);
  await h.tapPanelObserved('route', panelIs('Collection'), [66, 474]);
  await settleSteps(h, 50);
}

async function collectionTab(h, formId, label) {
  await toCollection(h);
  const tabIndex = { 56: 0, 57: 1, 58: 3 }[formId];
  // Category tabs ride the observed collection rows (panel
  // CategoryTab_<n>); fall back to the golden rail coordinates.
  const rows = h.routerRows('collection') ?? [];
  const tabRow = rows.find((r) => r.panel === `CategoryTab_${tabIndex}` && r.rect);
  if (tabRow?.rect) {
    await h.tap(Math.round(tabRow.rect.x + tabRow.rect.w / 2), Math.round(tabRow.rect.y + tabRow.rect.h / 2));
  } else {
    const fallback = { 56: [80, 288], 57: [80, 384], 58: [80, 575] }[formId] ?? [80, 288];
    await h.tap(fallback[0], fallback[1]);
  }
  await settleSteps(h, 50);
  if (formId === 56 && label.endsWith('2card')) {
    const cards = (h.routerRows('collection') ?? []).filter((r) => r.kind === 'item' && r.unlocked === true).length;
    if (cards < 2) {
      throw new BlockedError(`collection shows ${cards} unlocked card(s) on a fresh profile; the 2card detail state needs save-seeded unlocks unreachable from a fresh bootPack5 session`);
    }
  }
  return captureStatic(h, [formId], label);
}

const STATIC_BLOCKED_REASONS = {
  routemap_hub_keys99plus: 'the 99+ key counter needs a save-seeded key count; a fresh bootPack5 session starts at 0 keys and no genuine input earns 99 keys',
  common_popup_variants: 'the multi-variant CommonPopup set is script/save-context driven; a fresh boot reaches only the exit-confirm popup, not every variant',
  ingame_staging_fx: 'ScreenFx staging (old-film/fire/vignette/negative) is driven by script events deep in EP.1; not reachable from a fresh boot without save seeding',
  ingame_inquiry_31: 'Form 31 inquiry opens only through a script StartInquiry event deep in gameplay; unreachable from a fresh bootPack5 session with genuine inputs',
  ingame_minigames_qte: 'minigame/QTE forms open through script minigame parks (op241-class) deep in gameplay; unreachable from a fresh boot',
  ingame_talk_s_02: 'Talk form 2 is a script-driven dialogue variant deep in EP.1; the fresh-boot opening scene mounts other talk chrome',
  ingame_talk_b_06: 'Talk form 6 is a script-driven dialogue variant deep in EP.1; unreachable from a fresh boot',
  ingame_talk_na_07: 'Talk form 7 is a script-driven dialogue variant deep in EP.1; unreachable from a fresh boot',
  ingame_backlog_09: 'the backlog (Form 9) opens from the in-game HUD after dialogue history exists; the fresh opening scene does not expose a genuine path within this drive',
  ingame_select2_18: 'Form 18 choice opens only at script choice events deep in EP.1; unreachable from a fresh boot',
  ingame_select3_19: 'Form 19 choice opens only at script choice events deep in EP.1; unreachable from a fresh boot',
  ingame_inven_03: 'the Form 3 inventory drawer needs live play item state (belt snapshot) from gameplay; the fresh opening scene does not mount it via genuine inputs',
  ingame_insight_22: 'Form 22 insight opens through script investigation events deep in gameplay; unreachable from a fresh boot',
  ingame_subs_34: 'Form 34 subs opens through script investigation events deep in gameplay; unreachable from a fresh boot',
  ingame_worldmap_35: 'Form 35 worldmap opens through script map events deep in gameplay; unreachable from a fresh boot',
  ingame_banners_25_26_27: 'banner forms 25/26/27 are script-timed overlays deep in EP.1; unreachable from a fresh boot',
  ingame_item_info_popups_28_29: 'item-info popups 28/29 need live inventory/item script context; unreachable from a fresh boot',
  ingame_smallpopup_59: 'the Form 59 small popup is script-driven deep in gameplay; unreachable from a fresh boot',
  title_s_54: 'Form 54 is the small-surface title (surface < 896x560); the canonical 960x640 viewport always mounts Form 53',
  ingame_staffroll_72: 'the staff roll (Form 72) plays only after the final chapter clears; unreachable from a fresh boot',
  minigame_jigsaw_37: 'jigsaw (Form 37) opens through a script minigame park deep in gameplay; unreachable from a fresh boot',
  minigame_scratch_38: 'scratch (Form 38) opens through a script minigame park deep in gameplay; unreachable from a fresh boot',
  minigame_montage_39: 'montage (Form 39) opens through a script minigame park deep in gameplay; unreachable from a fresh boot',
  minigame_keypad_40: 'keypad (Form 40) opens through a script minigame park deep in gameplay; unreachable from a fresh boot',
  minigame_roll_41: 'roll (Form 41) opens through a script minigame park deep in gameplay; unreachable from a fresh boot',
  minigame_dial_42: 'dial (Form 42) opens through a script minigame park deep in gameplay; unreachable from a fresh boot',
  ingame_qte_draw: 'the QTE draw lane needs a script QTE active in gameplay; unreachable from a fresh boot',
  ingame_slm_field_live: 'the live SLM field needs a loaded map/scene from gameplay progression; unreachable from a fresh boot',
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

/** @param {string} name @param {Record<string, any>} [opts] */
export async function runWebScenario(name, opts = {}) {
  if (!SCENARIO_NAMES.includes(name)) {
    throw new Error(`rop5-web-trace: unknown scenario '${name}' (known: ${SCENARIO_NAMES.join(', ')})`);
  }
  const blockedReason = STATIC_BLOCKED_REASONS[name];
  if (blockedReason) return blockedTrace(name, 'static', blockedReason);
  const driver = STATIC_DRIVERS[name];
  if (!driver) return blockedTrace(name, 'static', 'no live bootPack5 driver reaches this scenario from a fresh session');
  const h = createLiveBootHarness();
  try {
    const frame = await driver(h);
    return okTrace(name, 'static', [frame]);
  } catch (err) {
    if (err instanceof BlockedError) return blockedTrace(name, 'static', err.message);
    return blockedTrace(name, 'static', `live bootPack5 failed: ${sanitizeError(err)}`);
  } finally {
    h.dispose();
  }
}

/** @param {Record<string, any>} [opts] */
export async function runAllWebScenarios(opts = {}) {
  const traces = [];
  for (const name of SCENARIO_NAMES) {
    const trace = await runWebScenario(name, opts);
    traces.push(trace);
    if (opts.outDir) {
      fs.mkdirSync(opts.outDir, { recursive: true });
      fs.writeFileSync(path.join(opts.outDir, `${trace.scenario}.json`), serializeTrace(trace), 'utf8');
    }
  }
  return traces;
}

// ---------------------------------------------------------------------------
// Event-timeline drivers.
// ---------------------------------------------------------------------------

async function evTap(h, x, y, stepsAfter = 10) {
  const beforeSig = h.signature();
  const beforeForms = h.formsNow().join(',');
  await h.tap(x, y);
  await h.step(stepsAfter);
  const frame = h.captureFrame();
  const sigChanged = h.signature() !== beforeSig || h.formsNow().join(',') !== beforeForms;
  const opsChanged = JSON.stringify(frame.ops) !== h._prevFrameOpsSig;
  const hitTested = sigChanged || frame.reqs.length > 0 || opsChanged;
  h.inputs.push({ tick: frame.tick, x: Math.round(x), y: Math.round(y), hitTested });
  h._prevFrameOpsSig = JSON.stringify(frame.ops);
  return frame;
}

async function evCapture(h, steps = 0) {
  if (steps > 0) await h.step(steps);
  const frame = h.captureFrame();
  h._prevFrameOpsSig = JSON.stringify(frame.ops);
  return frame;
}

const EVENT_DRIVERS = {
  async event_title_to_intro_close(h) {
    await bootToTitle(h);
    const frames = [];
    frames.push(await evCapture(h, 10));
    frames.push(await evCapture(h, 62));
    // Genuine fresh-boot route: Form 53 -> reg 28 tap -> RouteMap 43 ->
    // episode node -> Intro 44 -> CancelBtn -> back to RouteMap 43.
    frames.push(await evTap(h, 463, 422, 40));
    await h.tapPanelObserved('route', (r) => (
      r.kind === 'route-node' && r.clickable === true && r.rect && r.rect.w > 0
    ), [578, 320]);
    await settleSteps(h, 50);
    frames.push(await evCapture(h, 5));
    frames.push(await evTap(h, 895, 65, 40));
    frames.push(await evCapture(h, 30));
    return frames;
  },
  async event_options_interactions(h) {
    await bootToTitle(h);
    await toRoute(h);
    const frames = [];
    frames.push(await evTap(h, 894, 474, 45));
    frames.push(await evCapture(h, 35));
    frames.push(await evTap(h, 755, 227, 10));
    frames.push(await evTap(h, 75, 579, 10));
    frames.push(await evTap(h, 755, 262, 10));
    frames.push(await evTap(h, 908, 49, 30));
    return frames;
  },
  async event_routemap_nav_and_sound(h) {
    await bootToTitle(h);
    await toRoute(h);
    const frames = [];
    frames.push(await evCapture(h, 10));
    frames.push(await evCapture(h, 35));
    frames.push(await evTap(h, 894, 474, 30));
    return frames;
  },
  async event_gamemenu_to_save_popup(h) {
    await fromRoute(h);
    await toIntro(h);
    await settleSteps(h, 30);
    await toPlay(h);
    await settleSteps(h, 30);
    const frames = [];
    await h.key('Escape', 27);
    await settleSteps(h, 40);
    frames.push(await evCapture(h, 5));
    frames.push(await evCapture(h, 35));
    frames.push(await evTap(h, 666, 46, 35));
    frames.push(await evTap(h, 480, 320, 20));
    frames.push(await evTap(h, 890, 70, 30));
    return frames;
  },
  async event_extra_and_collection_nav(h) {
    await bootToTitle(h);
    await toRoute(h);
    const frames = [];
    await h.tapPanelObserved('route', panelIs('Extra'), [894, 140]);
    await settleSteps(h, 40);
    frames.push(await evCapture(h, 5));
    frames.push(await evCapture(h, 35));
    frames.push(await evTap(h, 794, 295, 45));
    frames.push(await evTap(h, 687, 167, 20));
    // Leave Extra through genuine inputs: one Escape (page -> route;
    // a second Escape on the route would open the exit confirm), then
    // the hub Cancel row when still on the Extra hub.
    await h.key('Escape', 27);
    await settleSteps(h, 40);
    if (h.formsNow().includes(48)) {
      await h.tapPanelObserved('extra', panelIs('ExtraCancel'), [895, 65]).catch(async () => { await h.tap(895, 65); });
      await settleSteps(h, 40);
    }
    await h.tapPanelObserved('route', panelIs('Collection'), [66, 474]);
    await settleSteps(h, 40);
    frames.push(await evCapture(h, 5));
    frames.push(await evTap(h, 75, 302, 44));
    frames.push(await evTap(h, 75, 398, 44));
    return frames;
  },
  async event_collection_detail_15_nav(h) {
    await toCollection(h);
    const frames = [];
    frames.push(await evCapture(h, 10));
    const rows = h.routerRows('collection') ?? [];
    const row = rows.find((r) => r.kind === 'intro-item' && r.unlocked !== false && r.rect)
      ?? rows.find((r) => r.kind === 'item' && r.unlocked !== false && r.rect);
    if (!row) {
      throw new BlockedError('collection shows no unlocked intro/item row on a fresh profile; the Form 15 detail reader is unreachable without save-seeded unlocks');
    }
    frames.push(await evTap(h, row.rect.x + row.rect.w / 2, row.rect.y + row.rect.h / 2, 10));
    frames.push(await evCapture(h, 35));
    await h.tapPanelObserved('collection', panelIs('Cancel'), [908, 49]).catch(async () => { await h.key('Escape', 27); });
    await settleSteps(h, 30);
    frames.push(await evCapture(h, 5));
    return frames;
  },
  async event_extra_ending_49_replay(h) {
    await fromRoute(h);
    await h.tapPanelObserved('route', panelIs('Extra'), [894, 140]);
    await settleSteps(h, 40);
    const endingRow = (h.routerRows('extra') ?? []).find((r) => /ending/i.test(`${r.panel ?? ''} ${r.kind ?? ''}`) && r.rect);
    if (!endingRow) {
      throw new BlockedError('Extra shows no ending row on a fresh profile (no cleared chapter); the ending replay lane is unreachable without save seeding');
    }
    const frames = [];
    frames.push(await evTap(h, endingRow.rect.x + endingRow.rect.w / 2, endingRow.rect.y + endingRow.rect.h / 2, 45));
    // Ending card rows replay their ending movie through genuine taps.
    const card0 = (h.routerRows('extra') ?? []).find((r) => String(r.panel ?? '').includes('endingCardRow0') && r.rect);
    const xy0 = card0 ? [card0.rect.x + card0.rect.w / 2, card0.rect.y + card0.rect.h / 2] : [722, 167];
    frames.push(await evTap(h, xy0[0], xy0[1], 20));
    const card4 = (h.routerRows('extra') ?? []).find((r) => String(r.panel ?? '').includes('endingCardRow4') && r.rect);
    const xy4 = card4 ? [card4.rect.x + card4.rect.w / 2, card4.rect.y + card4.rect.h / 2] : [552, 455];
    frames.push(await evTap(h, xy4[0], xy4[1], 20));
    return frames;
  },
};

const EVENT_BLOCKED_REASONS = {
  event_inquiry_lifecycle: 'Form 31 inquiry lifecycle needs a script StartInquiry event (question/timer/faces) deep in gameplay; no genuine fresh-boot input opens it',
  event_staging_timeline_and_audio: 'the staging timeline is driven by script ScreenFx/sound events deep in EP.1 (EnableFrame/OldFilm/fire/vignette leaves); unreachable from a fresh boot without script seeding',
  event_lockpick_play_and_sound: 'the lockpick minigame opens through a script minigame park (op241-class) deep in gameplay; unreachable from a fresh boot',
  event_inven_3_carousel_and_passchar: 'the Form 3 inventory drawer timeline needs live play item state (belt snapshot) from gameplay; the fresh opening scene does not mount it via genuine inputs',
  event_choice_select_18_19_info: 'Forms 18/19/28/29 choice and info lanes open only at script choice/info events deep in EP.1; unreachable from a fresh boot',
  event_worldmap_35_select: 'Form 35 worldmap opens through script map events deep in gameplay; unreachable from a fresh boot',
  event_insight_22_and_subs_34: 'Forms 22/34 insight/subs open through script investigation events deep in gameplay; unreachable from a fresh boot',
  event_minigames_39_to_42_input: 'montage/keypad/roll/dial minigames (Forms 39-42) open through script minigame parks deep in gameplay; unreachable from a fresh boot',
};

/** @param {string} name @param {Record<string, any>} [opts] */
export async function runWebEventScenario(name, opts = {}) {
  if (!EVENT_SCENARIO_NAMES.includes(name)) {
    throw new Error(`rop5-web-trace: unknown event scenario '${name}' (known: ${EVENT_SCENARIO_NAMES.join(', ')})`);
  }
  const blockedReason = EVENT_BLOCKED_REASONS[name];
  if (blockedReason) return blockedTrace(name, 'event-timeline', blockedReason);
  const driver = EVENT_DRIVERS[name];
  if (!driver) return blockedTrace(name, 'event-timeline', 'no live bootPack5 driver reaches this timeline from a fresh session');
  const h = createLiveBootHarness();
  try {
    const frames = await driver(h);
    const useful = frames.filter((f) => f && Array.isArray(f.ops));
    if (useful.length < 2) {
      return blockedTrace(name, 'event-timeline', `live drive produced ${useful.length} frame(s); an event timeline needs at least 2 captured frames`);
    }
    if (!useful.some((f) => f.ops.length > 0)) {
      return blockedTrace(name, 'event-timeline', 'live drive produced frames with 0 draw ops at the recording surface');
    }
    return okTrace(name, 'event-timeline', useful, h.inputs);
  } catch (err) {
    if (err instanceof BlockedError) return blockedTrace(name, 'event-timeline', err.message);
    return blockedTrace(name, 'event-timeline', `live bootPack5 failed: ${sanitizeError(err)}`);
  } finally {
    h.dispose();
  }
}

/** @param {Record<string, any>} [opts] */
export async function runAllWebEventScenarios(opts = {}) {
  const traces = [];
  for (const name of EVENT_SCENARIO_NAMES) {
    const trace = await runWebEventScenario(name, opts);
    traces.push(trace);
    if (opts.outDir) {
      fs.mkdirSync(opts.outDir, { recursive: true });
      fs.writeFileSync(path.join(opts.outDir, `${trace.scenario}.json`), serializeTrace(trace), 'utf8');
    }
  }
  return traces;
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
    listEvents: false, allEvents: false, eventScenario: null, help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--list-scenarios' || arg === '--list') args.list = true;
    else if (arg === '--all') args.all = true;
    else if (arg === '--scenario') args.scenario = argv[++i] ?? null;
    else if (arg === '--list-events') args.listEvents = true;
    else if (arg === '--all-events') args.allEvents = true;
    else if (arg === '--event-scenario') args.eventScenario = argv[++i] ?? null;
    else if (arg === '--out') args.out = argv[++i] ?? null;
    else if (arg === '--out-dir') args.outDir = argv[++i] ?? null;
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
  if (args.help) {
    process.stdout.write([
      'Usage:',
      '  node tools/diff-harness/rop5_web_trace.mjs --list-scenarios',
      '  node tools/diff-harness/rop5_web_trace.mjs --scenario <name> [--out <path>] [--out-dir <dir>]',
      '  node tools/diff-harness/rop5_web_trace.mjs --all --out-dir <dir>',
      '  node tools/diff-harness/rop5_web_trace.mjs --list-events',
      '  node tools/diff-harness/rop5_web_trace.mjs --event-scenario <name> [--out <path>] [--out-dir <dir>]',
      '  node tools/diff-harness/rop5_web_trace.mjs --all-events --out-dir <dir>',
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
  if (args.eventScenario) {
    const trace = await runWebEventScenario(args.eventScenario);
    writeTraceOut(trace, args);
    return 0;
  }
  if (args.allEvents) {
    const traces = await runAllWebEventScenarios({ outDir: args.outDir ?? '.' });
    reportTraces(traces, true);
    return 0;
  }
  if (args.scenario) {
    const trace = await runWebScenario(args.scenario);
    writeTraceOut(trace, args);
    return 0;
  }
  if (args.all) {
    const traces = await runAllWebScenarios({ outDir: args.outDir ?? '.' });
    reportTraces(traces);
    return 0;
  }
  process.stderr.write(
    'rop5-web-trace: expected --list-scenarios, --scenario <name>, --all --out-dir <dir>, '
    + '--list-events, --event-scenario <name>, or --all-events --out-dir <dir>\n',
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
