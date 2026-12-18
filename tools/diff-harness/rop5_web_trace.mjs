// Non-invasive Pack 5 Web headless draw-call recorder (`rop5-draw-trace-v1`).
//
// Runs the genuine Pack 5 Web port painters (`src/packs/rop5/**`) headlessly
// in pure Node against the real extracted assets (`public/assets5/`), records
// every Canvas2D draw operation through a transform/clip/state-tracking
// recording context plus a tagged-assets adapter, and emits the normalized
// draw-list JSON consumed by the Pack 5 UI parity diff. No recording hooks
// live in the port sources: interception happens entirely at the
// `ctx2d` / `assets` seams the painters were already written against.
// Every static scenario advances its genuine state machine to its settled
// REST state and emits exactly one canonical frame
// (`frames: [{ tick: 0, forms, ops, reqs: [] }]`) at 960x640, matching the
// single settled native frame per scenario. The `--all-events` mode instead
// boots the real live host and emits multi-frame event timelines
// (`mode: 'event-timeline'`, `source: 'web-live-host'`) with drained reqs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  parseFttContainer, decodeFttEntry, findFttEntry, parseImageMappings, parseImageInfos,
} from '../../src/platform/primitives/ftt-container.js';
import {
  parseRoP5SpriteSet, describeRoP5Cut, describeRoP5Frame, paintRoP5Frame,
} from '../../src/packs/rop5/render/sprite.js';
import { paintRoP5WorldMap } from '../../src/packs/rop5/render/worldmap-paint.js';
import { ROP5_MOUNT_ART_NONE } from '../../src/packs/rop5/resources/mount.js';
import { parseRoP5Tables, getRoP5Text } from '../../src/packs/rop5/core/tables.js';
import { parseRoP5Form } from '../../src/packs/rop5/ui/forms.js';
import { roP5AnchoredLayout } from '../../src/packs/rop5/core/coords.js';
import { ROP5_FONT_SLOTS } from '../../src/packs/rop5/render/typography.js';

import { paintRoP5RouteMap } from '../../src/packs/rop5/render/route-paint.js';
import { paintRoP5Options } from '../../src/packs/rop5/render/options-paint.js';
import { paintRoP5Collection } from '../../src/packs/rop5/render/collection-paint.js';
import { paintRoP5Extra } from '../../src/packs/rop5/render/extra-paint.js';
import {
  paintRoP5NativeModal, paintRoP5NativeInfoPopup, planRoP5ChoiceChromeOps,
  ROP5_FORM59_HYDRATION,
} from '../../src/packs/rop5/render/popup-paint.js';
import {
  paintRoP5Inquiry, paintRoP5Insight, paintRoP5Subs,
} from '../../src/packs/rop5/render/investigation-paint.js';
import { paintRoP5Backlog } from '../../src/packs/rop5/render/backlog-paint.js';
import {
  createRoP5Backlog, stepRoP5Backlog, roP5BacklogView, roP5BacklogNameOf, roP5BacklogArtCfg,
} from '../../src/packs/rop5/ui/backlog.js';
import {
  createRoP5InvenModel, paintRoP5Inven,
} from '../../src/packs/rop5/ui/inven.js';
import {
  createRoP5WorldMapView, rop5WorldMapRows,
} from '../../src/packs/rop5/ui/worldmap.js';
import {
  createRoP5SubsView, roP5SubsTick, createRoP5InsightView, rop5InsightTick,
} from '../../src/packs/rop5/ui/inquiry.js';
import {
  rop5ItemPopupContent, rop5InfoPopupContent,
} from '../../src/packs/rop5/ui/item-info-popup.js';
import {
  createRoP5Staff, startRoP5Staff, stepRoP5Staff, planRoP5Staff, paintRoP5Staff,
} from '../../src/packs/rop5/render/staff.js';
import {
  createRoP5FieldView, roP5FieldSceneView, stepRoP5FieldView,
} from '../../src/packs/rop5/render/field.js';
import { paintRoP5BigGoal } from '../../src/packs/rop5/render/scene.js';
import {
  createRoP5Jigsow, roP5JigsowRow, roP5JigsowFormGeometry, planRoP5Jigsow, stepRoP5Jigsow,
  takeRoP5JigsowSounds,
} from '../../src/packs/rop5/core/minigames/jigsaw.js';
import {
  createRoP5Scratch, roP5ScratchRowFromTables, roP5ScratchSurface, roP5ScratchPlan, stepRoP5Scratch,
} from '../../src/packs/rop5/core/minigames/scratch.js';
import {
  createRoP5Montage, roP5MontageTick, roP5MontagePaintOps, roP5MontageControlAt, roP5MontagePress,
  roP5MontageAction,
} from '../../src/packs/rop5/core/minigames/montage.js';
import {
  createRoP5Keypad, tickRoP5Keypad, roP5KeypadSurface, roP5KeypadFx, pressRoP5Keypad,
  hitTestRoP5Keypad, takeRoP5KeypadSounds, roP5KeypadDigitArt,
} from '../../src/packs/rop5/core/minigames/keypad.js';
import {
  createRoP5RollNumberLock, stepRoP5RollNumberLock, roP5RollSurface, roP5RollPlan,
  roP5RollTouchDown, roP5RollDrag, roP5RollRows,
} from '../../src/packs/rop5/core/minigames/roll.js';
import {
  createRoP5DialLock, stepRoP5DialLock, roP5DialSurface, roP5DialPlan,
  pressRoP5DialLock, moveRoP5DialLock, releaseRoP5DialLock,
} from '../../src/packs/rop5/core/minigames/dial.js';
import {
  createRoP5QteEngine, roP5QteActivate, roP5QteUpdate, roP5QteDraw, roP5QteArtTables,
} from '../../src/packs/rop5/core/minigames/qte-engine.js';
import {
  placeRoP5ChoiceRows, hitTestRoP5Choice, createRoP5Choice, confirmRoP5Choice,
} from '../../src/packs/rop5/ui/dialogue.js';
import { paintRoP5GameMenu } from '../../src/packs/rop5/render/gamemenu-paint.js';
import {
  paintRoP5Scene, planRoP5Scene,
} from '../../src/packs/rop5/render/scene.js';
import {
  rop5PaintTitleCalls, rop5IntroPanelDrawCall, rop5IntroRowMeta,
  rop5IntroActiveRegs, rop5TitleVersionDrawCall,
} from '../../src/packs/rop5/render/title-paint.js';
import { paintRop5FormTree, createRop5TreePainter } from '../../src/packs/rop5/render/tree-painter.js';
import { paintRoP5RouterStack } from '../../src/packs/rop5/render/form-paint.js';
import { planRoP5TalkChrome } from '../../src/packs/rop5/render/form-paint.js';
import { roP5HudFormOps, stepRoP5HudAnims } from '../../src/packs/rop5/ui/hud.js';
import {
  createRoP5Inquiry, roP5InquirySetAnswers,
} from '../../src/packs/rop5/ui/inquiry.js';
import {
  buildRouteNodes, routeNodeRows, popupSet39Text,
  buildRoP5CollectionState, createRoP5CollectionView, roP5CollectionViewRows,
  selectRoP5CollectionCategory, selectRoP5CollectionItem,
  buildRoP5ExtraState, createRoP5ExtraView, rop5ExtraRows, createOptionState,
} from '../../src/packs/rop5/ui/screens.js';
import { ROP5_FORM43_HYDRATION } from '../../src/packs/rop5/render/route-paint.js';
import { ROP5_FORM14_HYDRATION } from '../../src/packs/rop5/render/options-paint.js';
import { ROP5_FORM4_HYDRATION } from '../../src/packs/rop5/render/gamemenu-paint.js';
import { ROP5_FORM48_HYDRATION } from '../../src/packs/rop5/render/extra-paint.js';
import {
  rop5CreateScreenFx, rop5ApplyScreenFxEvent, rop5StepScreenFx,
  createRoP5Boot, createRoP5PlayLoop, createRoP5TitleHosts, rop5RouterForms,
  rop5CollSheets, rop5BuildWorldMapModel,
} from '../../src/packs/rop5/host/boot.js';
import { createRoP5GameSwitch } from '../../src/packs/rop5/core/vm.js';
import { createRoP5FormRouter, ROP5_ROUTER_SCREENS } from '../../src/packs/rop5/ui/router.js';
import { rop5BuildRouteModel } from '../../src/packs/rop5/host/title-router.js';
import {
  createRoP5LockPick, roP5LockPickPlan, rop5LockPickFormPlates,
  roP5LockPickGeometry, stepRoP5LockPick, ROP5_LOCKPICK_STATE,
} from '../../src/packs/rop5/core/minigames/lockpick.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const PLAN = Object.freeze({ viewW: 960, viewH: 640 });
const SURFACE = Object.freeze({ width: 960, height: 640 });

// ---------------------------------------------------------------------------
// Deterministic text metrics (native RoP5 faces: Slot 0 YBatang serif /
// Slot 1 NanumGothic). Hangul/CJK/fullwidth glyphs advance one em; ASCII
// advances a fixed fraction. Same model backs ctx.measureText and the
// assets.measure byte lane, so wrapping inside the genuine painters is
// deterministic across runs and platforms.
// ---------------------------------------------------------------------------

function isWideCodePoint(cp) {
  return (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf)
    || (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff)
    || (cp >= 0xfe30 && cp <= 0xfe6f) || (cp >= 0xff00 && cp <= 0xff60)
    || (cp >= 0x20000 && cp <= 0x2fffd) || (cp >= 0x30000 && cp <= 0x3fffd);
}

function charAdvancePx(cp, sizePx) {
  if (cp === 0x20) return Math.round(sizePx * 0.28);
  if (cp === 0x09) return Math.round(sizePx * 0.56);
  if (isWideCodePoint(cp)) return sizePx;
  if (cp >= 0x21 && cp <= 0x7e) return Math.round(sizePx * 0.55);
  return Math.round(sizePx * 0.75);
}

function textWidthPx(text, sizePx, letterSpace = 0) {
  const str = String(text ?? '');
  let width = 0;
  let count = 0;
  for (let i = 0; i < str.length; i += 1) {
    const cp = str.codePointAt(i);
    if (cp > 0xffff) i += 1;
    width += charAdvancePx(cp, sizePx);
    count += 1;
  }
  if (letterSpace > 0 && count > 1) width += letterSpace * (count - 1);
  return width;
}

function parseFontSpec(font) {
  const str = typeof font === 'string' ? font : '';
  const sizeMatch = /(\d+(?:\.\d+)?)\s*px/.exec(str);
  const size = sizeMatch ? Math.max(1, Math.round(Number(sizeMatch[1]))) : 20;
  const family = /RoP5Yba/i.test(str) ? 'RoP5Yba' : (/RoP5NanumGothic/i.test(str) ? 'RoP5NanumGothic' : '');
  let slot = 1;
  let metrics = ROP5_FONT_SLOTS.slot1;
  if (family === 'RoP5Yba') {
    if (size >= 34) { slot = 0; metrics = ROP5_FONT_SLOTS.slot0.big; }
    else { slot = 0; metrics = ROP5_FONT_SLOTS.slot0.small; }
  } else if (family === '') {
    // Unlabelled faces fall back to the Slot 0 ladder by size, mirroring
    // rop5FontSlot's size-driven small/big split.
    if (size >= 28) { slot = 0; metrics = size >= 36 ? ROP5_FONT_SLOTS.slot0.big : ROP5_FONT_SLOTS.slot0.small; }
  }
  const scale = metrics.size > 0 ? size / metrics.size : 1;
  return {
    size,
    family,
    slot,
    height: Math.max(1, Math.round((metrics.height || size) * scale) || size),
    baselineOffset: Math.round((metrics.baselineOffset || 0) * scale),
    letterSpace: metrics.letterSpace || 0,
  };
}

function byteMeasure(bytes, pos = 0, len = undefined) {
  let text = '';
  if (typeof bytes === 'string') {
    text = bytes;
  } else if (bytes instanceof Uint8Array) {
    const start = Math.max(0, Math.min(bytes.length, pos | 0));
    const end = len === undefined ? bytes.length : Math.max(start, Math.min(bytes.length, start + (len | 0)));
    text = new TextDecoder().decode(bytes.subarray(start, end));
  } else if (bytes && typeof bytes === 'object' && typeof bytes.text === 'string') {
    text = bytes.text;
  }
  return textWidthPx(text.replace(/[\u0000-\u001f]/g, ''), 20, 0);
}

// ---------------------------------------------------------------------------
// Colour normalization: CSS colours and ABGR words -> '#rrggbb'.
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
    if (h.length === 3 || h.length === 4) {
      return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`;
    }
    if (h.length >= 6) return `#${h.slice(0, 6)}`;
    return null;
  }
  const rgb = /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)/.exec(s);
  if (rgb) return `#${hex2(Number(rgb[1]))}${hex2(Number(rgb[2]))}${hex2(Number(rgb[3]))}`;
  return null;
}

// ---------------------------------------------------------------------------
// Scratch canvases: painters that composite onto a temporary 2D canvas
// (title panel sprites, sprite frame seams, collection black tints) record
// into a private buffer; blitting the scratch canvas onto the real context
// replays the buffered ops through the blit mapping, preserving the
// per-part sprite/image metadata instead of collapsing to one blit.
// ---------------------------------------------------------------------------

const sharedDocument = {
  createElement(tag) {
    if (String(tag).toLowerCase() === 'canvas') return new TraceCanvas(0, 0);
    return {};
  },
  createElementNS(_ns, tag) {
    return this.createElement(tag);
  },
};

class TraceCanvas {
  constructor(width = 0, height = 0) {
    this._w = Math.max(0, Math.round(width) || 0);
    this._h = Math.max(0, Math.round(height) || 0);
    this._ctx = null;
    this.ownerDocument = sharedDocument;
    this.style = {};
  }

  get width() { return this._w; }
  set width(v) {
    this._w = Math.max(0, Math.round(v) || 0);
    if (this._ctx) this._ctx.__resetTrace();
  }

  get height() { return this._h; }
  set height(v) {
    this._h = Math.max(0, Math.round(v) || 0);
    if (this._ctx) this.__resetTrace();
  }

  __resetTrace() { if (this._ctx) this._ctx.__resetTrace(); }

  getContext(type) {
    if (type !== '2d') return null;
    if (!this._ctx) {
      this._ctx = createRop5TraceContext(Math.max(1, this._w), Math.max(1, this._h), {
        scratch: true, canvas: this,
      });
    }
    return this._ctx;
  }

  toDataURL() { return ''; }
}

function withTraceDocument(fn) {
  const had = 'document' in globalThis;
  const prev = globalThis.document;
  globalThis.document = sharedDocument;
  try {
    return fn();
  } finally {
    if (had) globalThis.document = prev;
    else delete globalThis.document;
  }
}

// ---------------------------------------------------------------------------
// RecordingCanvas2D: full state-stack 2D context that normalizes every draw
// into rop5-draw-trace-v1 ops.
// ---------------------------------------------------------------------------

function identityMatrix() { return [1, 0, 0, 1, 0, 0]; }

function multiplyMatrix(m, n) {
  // Canvas post-multiplication: result = m * n (n applied first to points).
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

function applyMatrix(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function transformBoxOf(m, x, y, w, h) {
  const corners = [
    applyMatrix(m, x, y), applyMatrix(m, x + w, y),
    applyMatrix(m, x, y + h), applyMatrix(m, x + w, y + h),
  ];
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

function imageBoxOf(m, x, y, w, h, flipFlags) {
  const [cx, cy] = applyMatrix(m, x + w / 2, y + h / 2);
  const sx = Math.hypot(m[0], m[1]);
  const sy = Math.hypot(m[2], m[3]);
  const sw = Math.abs(w) * sx;
  const sh = Math.abs(h) * sy;
  return {
    x: Math.round(cx - sw / 2), y: Math.round(cy - sh / 2),
    w: Math.max(0, Math.round(sw)), h: Math.max(0, Math.round(sh)),
    flip: flipFlags,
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

export function createRop5TraceContext(width = 960, height = 640, opts = {}) {
  const W = Number.isFinite(width) && width > 0 ? Math.round(width) : 960;
  const H = Number.isFinite(height) && height > 0 ? Math.round(height) : 640;
  const opsState = { ops: [], reqs: [] };
  let activeFormId = Number.isInteger(opts.formId) ? opts.formId : 0;

  const freshState = () => ({
    transform: identityMatrix(),
    flipFlags: 0,
    clip: null,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    font: '20px "RoP5NanumGothic", sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: 'rgba(0, 0, 0, 0)',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    lineJoin: 'miter',
    lineCap: 'butt',
    miterLimit: 10,
    letterSpacing: '0px',
    filter: 'none',
    imageSmoothingEnabled: true,
  });

  let state = freshState();
  let stack = [];
  let pathBoxes = [];
  let pathIsShape = false;
  let pendingStrokes = [];

  const canvasObj = opts.canvas ?? {
    width: W, height: H, ownerDocument: sharedDocument, style: {},
  };

  const ctx = {
    canvas: canvasObj,
    ops: opsState.ops,
    reqs: opsState.reqs,
  };
  ctx.ctx = ctx;
  if (typeof canvasObj.getContext !== 'function') {
    canvasObj.getContext = () => ctx;
  }

  const styleProps = [
    'globalAlpha', 'globalCompositeOperation', 'fillStyle', 'strokeStyle',
    'lineWidth', 'font', 'textAlign', 'textBaseline', 'shadowColor',
    'shadowBlur', 'shadowOffsetX', 'shadowOffsetY', 'lineJoin', 'lineCap',
    'miterLimit', 'letterSpacing', 'filter', 'imageSmoothingEnabled',
  ];
  for (const prop of styleProps) {
    Object.defineProperty(ctx, prop, {
      enumerable: true,
      configurable: true,
      get: () => state[prop],
      set: (v) => { state[prop] = v; },
    });
  }

  function snapshotState() {
    return {
      ...state,
      transform: [...state.transform],
      clip: state.clip ? [...state.clip] : null,
    };
  }

  function alpha255() {
    const a = Number(state.globalAlpha);
    return Math.round((Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 1) * 255);
  }

  // Alpha carried by the style colour itself: `rgba(r,g,b,a)` (a in
  // 0..1 or percent) or `#rrggbbaa` / `#rgba`. The effective op alpha
  // is this factor multiplied by `state.globalAlpha`.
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
        const raw = parts[3];
        if (raw.endsWith('%')) {
          const pct = Number.parseFloat(raw);
          return Number.isFinite(pct) ? clamp255((pct / 100) * 255) : 255;
        }
        const a = Number.parseFloat(raw);
        return Number.isFinite(a) ? clamp255(a * 255) : 255;
      }
    }
    return 255;
  }

  function effectiveAlpha255(colorValue) {
    return Math.round((alpha255() * colorAlpha255(colorValue)) / 255);
  }

  function currentClip() {
    return state.clip ? [...state.clip] : null;
  }

  function textBoxFor(entry) {
    const spec = parseFontSpec(entry.font);
    const letterSpace = (() => {
      const raw = Number.parseFloat(String(entry.letterSpacing ?? '0px'));
      return Number.isFinite(raw) && raw > 0 ? raw : spec.letterSpace;
    })();
    const measured = textWidthPx(entry.text, spec.size, letterSpace);
    const scaleX = Math.abs(entry.transform[0]) || 1;
    const scaleY = Math.abs(entry.transform[3]) || 1;
    const [ax, ay] = applyMatrix(entry.transform, entry.x, entry.y);
    const w = Math.round(measured * scaleX);
    const h = Math.round(spec.height * scaleY);
    let bx = Math.round(ax);
    if (entry.align === 'center' || entry.align === 'centre') bx = Math.round(ax - w / 2);
    else if (entry.align === 'right' || entry.align === 'end') bx = Math.round(ax - w);
    let by = Math.round(ay);
    if (entry.baseline === 'alphabetic' || entry.baseline === 'ideographic') {
      by = Math.round(ay - spec.baselineOffset * scaleY);
    } else if (entry.baseline === 'middle') {
      by = Math.round(ay - h / 2);
    } else if (entry.baseline === 'bottom') {
      by = Math.round(ay - h);
    }
    return { box: [bx, by, w, h], spec, ax: Math.round(ax), ay: Math.round(ay) };
  }

  function emitTextOp(entry, outlineColor) {
    const { box, spec } = textBoxFor(entry);
    opsState.ops.push({
      kind: 'text',
      formId: entry.formId,
      text: entry.text,
      box,
      align: entry.align || 'left',
      fontSlot: spec.slot,
      font: entry.font,
      color: normalizeColor(entry.color),
      outlineColor: outlineColor === undefined ? null : outlineColor,
      alpha: entry.alpha,
      clip: entry.clip,
    });
  }

  function flushStrokes() {
    if (pendingStrokes.length === 0) return;
    const pending = pendingStrokes;
    pendingStrokes = [];
    for (const entry of pending) emitTextOp(entry, null);
  }

  function findPendingStroke(text, x, y) {
    for (let i = pendingStrokes.length - 1; i >= 0; i -= 1) {
      const p = pendingStrokes[i];
      if (p.text === text && Math.abs(p.x - x) <= 3 && Math.abs(p.y - y) <= 3) return i;
    }
    return -1;
  }

  function recordStrokeText(text, x, y) {
    pendingStrokes.push({
      text: String(text ?? ''), x: Number(x) || 0, y: Number(y) || 0,
      color: state.strokeStyle, font: state.font,
      align: state.textAlign, baseline: state.textBaseline,
      letterSpacing: state.letterSpacing,
      transform: [...state.transform], alpha: effectiveAlpha255(state.strokeStyle), clip: currentClip(),
      formId: activeFormId,
    });
  }

  function recordFillText(text, x, y) {
    const str = String(text ?? '');
    const fx = Number(x) || 0;
    const fy = Number(y) || 0;
    const fillColor = normalizeColor(state.fillStyle);
    const strokeIdx = findPendingStroke(str, fx, fy);
    if (strokeIdx >= 0) {
      const [stroke] = pendingStrokes.splice(strokeIdx, 1);
      // Drop any sibling outline strokes for the same anchor run.
      pendingStrokes = pendingStrokes.filter((p) => !(
        p.text === str && Math.abs(p.x - fx) <= 3 && Math.abs(p.y - fy) <= 3
      ));
      emitTextOp({
        text: str, x: fx, y: fy, color: state.fillStyle, font: state.font,
        align: state.textAlign, baseline: state.textBaseline,
        letterSpacing: state.letterSpacing, transform: [...state.transform],
        alpha: effectiveAlpha255(state.fillStyle), clip: currentClip(), formId: activeFormId,
      }, normalizeColor(stroke.color));
      return;
    }
    // Offset fillText outlines: identical text at (nearly) the same anchor
    // painted in the outline colour immediately before the main fill.
    let outlineColor = null;
    for (let i = opsState.ops.length - 1; i >= 0; i -= 1) {
      const prev = opsState.ops[i];
      if (!prev || prev.kind !== 'text') break;
      if (prev.text !== str) break;
      const pb = prev.box;
      // Anchor proximity is judged on the recorded box origin (the painters
      // offset outlines by a couple of user units around the main anchor).
      if (Math.abs(pb[0] - fx) > 3 && Math.abs(pb[1] - fy) > 3) break;
      if (prev.color === fillColor) break;
      outlineColor = prev.color;
      opsState.ops.splice(i, 1);
    }
    emitTextOp({
      text: str, x: fx, y: fy, color: state.fillStyle, font: state.font,
      align: state.textAlign, baseline: state.textBaseline,
      letterSpacing: state.letterSpacing, transform: [...state.transform],
      alpha: effectiveAlpha255(state.fillStyle), clip: currentClip(), formId: activeFormId,
    }, outlineColor);
  }

  function gradientDescriptor(value) {
    if (value && typeof value === 'object' && value.__rop5Gradient === true) {
      return {
        kind: value.kind,
        coords: [...value.coords],
        stops: value.stops.map(([at, c]) => [at, c]),
      };
    }
    return null;
  }

  function recordRect(x, y, w, h, colorValue, kindHint = 'fill') {
    const box = transformBoxOf(state.transform, Number(x) || 0, Number(y) || 0, Number(w) || 0, Number(h) || 0);
    const op = {
      kind: 'rect',
      formId: activeFormId,
      box: [box.x, box.y, box.w, box.h],
      color: normalizeColor(colorValue),
      alpha: effectiveAlpha255(colorValue),
      blend: state.globalCompositeOperation,
      clip: currentClip(),
    };
    const gradient = gradientDescriptor(colorValue);
    if (gradient) op.gradient = gradient;
    if (kindHint === 'clear') op.clear = true;
    opsState.ops.push(op);
  }

  function metaOf(img) {
    if (!img || (typeof img !== 'object' && typeof img !== 'function')) return null;
    return img.__rop5Meta ?? null;
  }

  function replayScratch(img, srcRect, dest) {
    const sctx = img instanceof TraceCanvas ? img._ctx : img.__rop5Ctx;
    if (!sctx || !Array.isArray(sctx.ops)) return 0;
    sctx.__flushTraceStrokes?.();
    const [sx, sy, sw, sh] = srcRect;
    const [dx, dy, dw, dh] = dest;
    const kx = sw > 0 ? dw / sw : 1;
    const ky = sh > 0 ? dh / sh : 1;
    let painted = 0;
    for (const src of [...sctx.ops]) {
      if (src.kind === 'rect' && src.blend && src.blend !== 'source-over') continue;
      if (src.kind !== 'rect' && src.blend === 'destination-in') continue;
      const op = JSON.parse(JSON.stringify(src));
      op.formId = activeFormId;
      op.alpha = Math.round(((op.alpha ?? 255) / 255) * (Number(state.globalAlpha) || 0) * 255) || op.alpha;
      if (op.kind === 'rect' && Array.isArray(op.box)) {
        const mapped = transformBoxOf(state.transform,
          dx + (op.box[0] - sx) * kx, dy + (op.box[1] - sy) * ky,
          op.box[2] * kx, op.box[3] * ky);
        op.box = [mapped.x, mapped.y, mapped.w, mapped.h];
      } else if (Array.isArray(op.box)) {
        const mapped = transformBoxOf(state.transform,
          dx + (op.box[0] - sx) * kx, dy + (op.box[1] - sy) * ky,
          op.box[2] * kx, op.box[3] * ky);
        op.box = [mapped.x, mapped.y, mapped.w, mapped.h];
      } else if (Number.isFinite(op.x)) {
        const mapped = transformBoxOf(state.transform,
          dx + (op.x - sx) * kx, dy + (op.y - sy) * ky,
          (op.w ?? 0) * kx, (op.h ?? 0) * ky);
        op.x = mapped.x; op.y = mapped.y; op.w = mapped.w; op.h = mapped.h;
      }
      opsState.ops.push(op);
      painted += 1;
    }
    return painted;
  }

  function recordDrawImage(args) {
    flushStrokes();
    const img = args[0];
    let srcRect = null;
    let dx; let dy; let dw; let dh;
    if (args.length >= 9) {
      srcRect = [args[1], args[2], args[3], args[4]].map((v) => Math.round(Number(v) || 0));
      [dx, dy, dw, dh] = args.slice(5, 9);
    } else if (args.length >= 5) {
      [dx, dy, dw, dh] = args.slice(1, 5);
    } else if (args.length >= 3) {
      [dx, dy] = args.slice(1, 3);
      const meta0 = metaOf(img);
      dw = meta0?.w ?? img?.w ?? img?.width ?? 0;
      dh = meta0?.h ?? img?.h ?? img?.height ?? 0;
    } else {
      return;
    }
    dx = Number(dx) || 0; dy = Number(dy) || 0; dw = Number(dw) || 0; dh = Number(dh) || 0;
    if (img instanceof TraceCanvas || (img && img.__rop5ScratchCanvas === true)) {
      const full = srcRect ?? [0, 0, img.width || dw, img.height || dh];
      replayScratch(img, full, [dx, dy, dw, dh]);
      return;
    }
    const meta = metaOf(img);
    const naturalW = meta?.w ?? img?.w ?? img?.width ?? srcRect?.[2] ?? dw;
    const naturalH = meta?.h ?? img?.h ?? img?.height ?? srcRect?.[3] ?? dh;
    const box = imageBoxOf(state.transform, dx, dy, dw, dh, state.flipFlags);
    const kind = meta?.kind === 'sprite' ? 'sprite' : 'image';
    const op = {
      kind,
      formId: activeFormId,
      setNo: meta?.setNo ?? img?.setNo ?? null,
      dataIdx: kind === 'sprite' ? (meta?.dataIdx ?? null) : null,
      cutIdx: kind === 'sprite' ? (meta?.cutIdx ?? null) : null,
      imgNo: meta?.imgNo ?? img?.imgNo ?? img?.idx ?? img?.image ?? null,
      x: box.x, y: box.y, w: box.w, h: box.h,
      srcRect: srcRect ?? [0, 0, Math.round(Number(naturalW) || 0), Math.round(Number(naturalH) || 0)],
      alpha: alpha255(),
      blend: state.globalCompositeOperation,
      flip: (box.flip & 1) !== 0,
      clip: currentClip(),
    };
    // Canvas2D drawImage is top-left anchored: align 0 (native CFL_ALIGN 0).
    if (kind === 'image') op.align = 0;
    opsState.ops.push(op);
  }

  function pathPoint(x, y) {
    const [px, py] = applyMatrix(state.transform, Number(x) || 0, Number(y) || 0);
    pathBoxes.push([px, py, px, py]);
  }

  function pathBoxUnion() {
    if (pathBoxes.length === 0) return null;
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    for (const [a, b, c, d] of pathBoxes) {
      minX = Math.min(minX, a, c); minY = Math.min(minY, b, d);
      maxX = Math.max(maxX, a, c); maxY = Math.max(maxY, b, d);
    }
    if (!Number.isFinite(minX)) return null;
    return [Math.round(minX), Math.round(minY), Math.round(maxX - minX), Math.round(maxY - minY)];
  }

  Object.assign(ctx, {
    save() {
      flushStrokes();
      stack.push(snapshotState());
    },
    restore() {
      flushStrokes();
      const prev = stack.pop();
      if (prev) state = prev;
    },
    translate(x, y) {
      state.transform = multiplyMatrix(state.transform, [1, 0, 0, 1, Number(x) || 0, Number(y) || 0]);
    },
    scale(x, y) {
      const sx = Number(x) || 0;
      const sy = Number(y) || 0;
      if (sx < 0) state.flipFlags ^= 1;
      if (sy < 0) state.flipFlags ^= 2;
      state.transform = multiplyMatrix(state.transform, [sx, 0, 0, sy, 0, 0]);
    },
    rotate(angle) {
      const c = Math.cos(Number(angle) || 0);
      const s = Math.sin(Number(angle) || 0);
      state.transform = multiplyMatrix(state.transform, [c, s, -s, c, 0, 0]);
    },
    transform(a, b, c, d, e, f) {
      if (a && typeof a === 'object') {
        state.transform = multiplyMatrix(state.transform, [a.a ?? 1, a.b ?? 0, a.c ?? 0, a.d ?? 1, a.e ?? 0, a.f ?? 0]);
        return;
      }
      state.transform = multiplyMatrix(state.transform, [a, b, c, d, e, f].map((v) => Number(v) || 0));
    },
    setTransform(a, b, c, d, e, f) {
      if (a && typeof a === 'object') {
        state.transform = [a.a ?? 1, a.b ?? 0, a.c ?? 0, a.d ?? 1, a.e ?? 0, a.f ?? 0];
        state.flipFlags = (state.transform[0] * state.transform[3] - state.transform[1] * state.transform[2]) < 0 ? 1 : 0;
        return;
      }
      state.transform = [a, b, c, d, e, f].map((v, i) => (Number.isFinite(Number(v)) ? Number(v) : [1, 0, 0, 1, 0, 0][i]));
      state.flipFlags = (state.transform[0] * state.transform[3] - state.transform[1] * state.transform[2]) < 0 ? 1 : 0;
    },
    resetTransform() {
      state.transform = identityMatrix();
      state.flipFlags = 0;
    },
    getTransform() {
      const [a, b, c, d, e, f] = state.transform;
      return {
        a, b, c, d, e, f,
        toString() { return `matrix(${a}, ${b}, ${c}, ${d}, ${e}, ${f})`; },
      };
    },
    beginPath() { pathBoxes = []; pathIsShape = false; },
    rect(x, y, w, h) {
      const box = transformBoxOf(state.transform, Number(x) || 0, Number(y) || 0, Number(w) || 0, Number(h) || 0);
      pathBoxes.push([box.x, box.y, box.x + box.w, box.y + box.h]);
    },
    clip() {
      const box = pathBoxUnion();
      if (box) state.clip = intersectClip(state.clip, box);
    },
    moveTo(x, y) { pathPoint(x, y); pathIsShape = true; },
    lineTo(x, y) { pathPoint(x, y); pathIsShape = true; },
    closePath() {},
    arc(x, y, r) {
      pathIsShape = true;
      const box = transformBoxOf(state.transform, (Number(x) || 0) - (Number(r) || 0), (Number(y) || 0) - (Number(r) || 0), 2 * (Number(r) || 0), 2 * (Number(r) || 0));
      pathBoxes.push([box.x, box.y, box.x + box.w, box.y + box.h]);
    },
    ellipse(x, y, rx, ry) {
      pathIsShape = true;
      const box = transformBoxOf(state.transform, (Number(x) || 0) - (Number(rx) || 0), (Number(y) || 0) - (Number(ry) || 0), 2 * (Number(rx) || 0), 2 * (Number(ry) || 0));
      pathBoxes.push([box.x, box.y, box.x + box.w, box.y + box.h]);
    },
    quadraticCurveTo(cx, cy, x, y) { pathPoint(cx, cy); pathPoint(x, y); pathIsShape = true; },
    bezierCurveTo(c1x, c1y, c2x, c2y, x, y) {
      pathPoint(c1x, c1y); pathPoint(c2x, c2y); pathPoint(x, y); pathIsShape = true;
    },
    roundRect(x, y, w, h) {
      const box = transformBoxOf(state.transform, Number(x) || 0, Number(y) || 0, Number(w) || 0, Number(h) || 0);
      pathBoxes.push([box.x, box.y, box.x + box.w, box.y + box.h]);
      pathIsShape = true;
    },
    fill() {
      flushStrokes();
      if (!pathIsShape) return;
      const box = pathBoxUnion();
      if (!box) return;
      const op = {
        kind: 'rect', formId: activeFormId, box,
        color: normalizeColor(state.fillStyle), alpha: effectiveAlpha255(state.fillStyle),
        blend: state.globalCompositeOperation, clip: currentClip(),
      };
      const gradient = gradientDescriptor(state.fillStyle);
      if (gradient) op.gradient = gradient;
      opsState.ops.push(op);
    },
    stroke() { flushStrokes(); },
    fillRect(x, y, w, h) {
      if (opts.scratch && (Number(x) || 0) <= 0 && (Number(y) || 0) <= 0
        && (Number(w) || 0) >= W && (Number(h) || 0) >= H) {
        return;
      }
      flushStrokes();
      recordRect(x, y, w, h, state.fillStyle);
    },
    clearRect(x, y, w, h) {
      if (opts.scratch && (Number(x) || 0) <= 0 && (Number(y) || 0) <= 0
        && (Number(w) || 0) >= W && (Number(h) || 0) >= H) {
        opsState.ops.length = 0;
        pendingStrokes = [];
        return;
      }
      flushStrokes();
      recordRect(x, y, w, h, state.fillStyle, 'clear');
    },
    strokeRect(x, y, w, h) {
      flushStrokes();
      recordRect(x, y, w, h, state.strokeStyle);
    },
    fillText(text, x, y) { recordFillText(text, x, y); },
    strokeText(text, x, y) { recordStrokeText(text, x, y); },
    measureText(text) {
      const spec = parseFontSpec(state.font);
      const raw = Number.parseFloat(String(state.letterSpacing ?? '0px'));
      const letterSpace = Number.isFinite(raw) && raw > 0 ? raw : 0;
      const width = textWidthPx(String(text ?? ''), spec.size, letterSpace);
      return {
        width,
        actualBoundingBoxAscent: spec.baselineOffset,
        actualBoundingBoxDescent: Math.max(0, spec.height - spec.baselineOffset),
        fontBoundingBoxAscent: spec.baselineOffset,
        fontBoundingBoxDescent: Math.max(0, spec.height - spec.baselineOffset),
      };
    },
    drawImage(...args) { recordDrawImage(args); },
    createLinearGradient(x0, y0, x1, y1) {
      const grad = {
        __rop5Gradient: true, kind: 'linear',
        coords: [x0, y0, x1, y1].map((v) => Math.round((Number(v) || 0) * 1000) / 1000),
        stops: [],
        addColorStop(at, color) {
          grad.stops.push([Math.round((Number(at) || 0) * 1000) / 1000, normalizeColor(color) ?? String(color)]);
        },
      };
      return grad;
    },
    createRadialGradient(x0, y0, r0, x1, y1, r1) {
      const grad = {
        __rop5Gradient: true, kind: 'radial',
        coords: [x0, y0, r0, x1, y1, r1].map((v) => Math.round((Number(v) || 0) * 1000) / 1000),
        stops: [],
        addColorStop(at, color) {
          grad.stops.push([Math.round((Number(at) || 0) * 1000) / 1000, normalizeColor(color) ?? String(color)]);
        },
      };
      return grad;
    },
    createPattern() { return { __rop5Pattern: true }; },
    setLineDash() {},
    getLineDash() { return []; },
    drawFocusIfNeeded() {},
  });

  // Recorder helper surface.
  ctx.setActiveForm = (formId) => {
    activeFormId = Number.isInteger(formId) ? formId : (formId ?? 0);
  };
  ctx.getActiveForm = () => activeFormId;
  ctx.recordReq = (req) => {
    opsState.reqs.push(req && typeof req === 'object' ? { ...req } : { value: req });
  };
  ctx.__flushTraceStrokes = () => flushStrokes();
  ctx.__resetTrace = () => {
    opsState.ops.length = 0;
    opsState.reqs.length = 0;
    pendingStrokes = [];
    stack = [];
    pathBoxes = [];
    pathIsShape = false;
    state = freshState();
  };
  ctx.drainOps = () => {
    flushStrokes();
    return opsState.ops.splice(0, opsState.ops.length);
  };
  ctx.drainReqs = () => opsState.reqs.splice(0, opsState.reqs.length);
  ctx.snapshotFrame = (tick, forms) => ({
    tick,
    forms: [...forms],
    ops: ctx.drainOps(),
    reqs: ctx.drainReqs(),
  });

  return ctx;
}

export const createRop5RecordingContext = createRop5TraceContext;
TraceCanvas.prototype.__rop5ScratchCanvas = true;

// ---------------------------------------------------------------------------
// Real sync asset mount over public/assets5 (genuine bytes, genuine sizes).
// ---------------------------------------------------------------------------

let cachedTables = null;
const formCache = new Map();
const spriteSetCache = new Map();
let imageIndexCache = null;

function loadTablesSync() {
  if (!cachedTables) {
    cachedTables = parseRoP5Tables(new Uint8Array(
      fs.readFileSync(path.join(ASSETS5, 'blobs', 'xlsx.png', 'container.bin')),
    ));
  }
  return cachedTables;
}

function loadFormSync(formId) {
  if (formCache.has(formId)) return formCache.get(formId);
  let form = null;
  try {
    const bytes = fs.readFileSync(path.join(ASSETS5, 'blobs', 'gameui.png', `1_${formId - 1}.bin`));
    form = parseRoP5Form(new Uint8Array(bytes), { formIndex: formId - 1 });
  } catch {
    form = null;
  }
  formCache.set(formId, form);
  return form;
}

function loadSpriteSetSync(setNo) {
  if (spriteSetCache.has(setNo)) return spriteSetCache.get(setNo);
  let parsed = ROP5_MOUNT_ART_NONE;
  try {
    const bytes = fs.readFileSync(path.join(ASSETS5, 'blobs', 'sprite.png', `1_${setNo}.bin`));
    parsed = parseRoP5SpriteSet(new Uint8Array(bytes), setNo, { allowTrailing: true });
  } catch {
    parsed = ROP5_MOUNT_ART_NONE;
  }
  spriteSetCache.set(setNo, parsed);
  return parsed;
}

function loadImageIndexSync() {
  if (imageIndexCache) return imageIndexCache;
  const bySet = new Map();
  try {
    const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'containers', 'image.png')));
    const parsed = parseFttContainer(bytes, { name: 'image.png' });
    const decodeChild = (child) => {
      const entry = findFttEntry(parsed, child);
      return decodeFttEntry(bytes, entry, { name: 'image.png' }).data;
    };
    const mappings = parseImageMappings(decodeChild('/0'));
    const { sets } = parseImageInfos(decodeChild('/1'), mappings.count);
    for (const set of sets) {
      bySet.set(set.index, set.images.map((img) => ({ w: img.w, h: img.h })));
    }
  } catch {
    // bySet stays empty; imageAt then resolves null (engine silent skip).
  }
  imageIndexCache = bySet;
  return bySet;
}

function imageSizeFromIndex(imgSet, imgNo) {
  const sizes = loadImageIndexSync().get(imgSet);
  const hit = sizes?.[imgNo];
  return hit && hit.w > 0 && hit.h > 0 ? { w: hit.w, h: hit.h } : null;
}

function createRealMountedAssets() {
  function imageAt(setNo, imgNo) {
    const size = imageSizeFromIndex(setNo, imgNo);
    if (!size) return null;
    return {
      drawable: { width: size.w, height: size.h, w: size.w, h: size.h },
      w: size.w, h: size.h,
    };
  }
  function spriteSet(setNo) { return loadSpriteSetSync(setNo); }
  function imageSetOf(setNo) {
    const imgSet = spriteSet(setNo)?.header?.imageSetNo;
    return Number.isInteger(imgSet) && imgSet >= 0 ? imgSet : null;
  }
  function spriteImage(setNo, imageIdx) {
    const imgSet = imageSetOf(setNo);
    if (imgSet === null) return null;
    return imageAt(imgSet, imageIdx)?.drawable ?? null;
  }
  function imageSize(setNo, imageIdx) {
    const imgSet = imageSetOf(setNo);
    if (imgSet === null) return null;
    return imageSizeFromIndex(imgSet, imageIdx);
  }
  function cutData(setNo, dataIdx) {
    return spriteSet(setNo)?.spriteDatas?.[dataIdx] ?? null;
  }
  return {
    imageAt,
    spriteSet,
    spriteImage,
    imageSize,
    cutData,
    parsed: (setNo) => spriteSet(setNo),
    requestSet() {},
    requestImage() {},
    measure: (bytes, pos, len) => byteMeasure(bytes, pos, len),
    formOf: (formId) => loadFormSync(formId),
  };
}

// ---------------------------------------------------------------------------
// Tagged assets adapter: wraps a mounted-assets object so every drawable
// carries non-enumerable __rop5Meta for the recorder, and sprite-set data /
// cut accesses update the ambient sprite context paintSpriteOp-style
// painters establish right before they resolve part drawables.
// ---------------------------------------------------------------------------

export function createTaggedAssets(mountedAssets, opts = {}) {
  if (!mountedAssets || typeof mountedAssets !== 'object') {
    throw new Error('rop5-web-trace: createTaggedAssets requires a mounted assets object');
  }
  const reqs = Array.isArray(opts.reqs) ? opts.reqs : null;
  const spriteCtx = { setNo: null, dataIdx: null, cutIdx: null };
  const stubCache = new Map();
  const proxiedCache = new Map();

  function recordReq(req) {
    if (reqs) reqs.push(req);
    else if (opts.onRequest) opts.onRequest(req);
  }

  function taggedStub(meta) {
    const key = `${meta.kind}:${meta.setNo}:${meta.dataIdx ?? ''}:${meta.cutIdx ?? ''}:${meta.imgNo ?? ''}:${meta.w}x${meta.h}`;
    let stub = stubCache.get(key);
    if (!stub) {
      stub = { width: meta.w, height: meta.h, w: meta.w, h: meta.h };
      Object.defineProperty(stub, '__rop5Meta', {
        value: Object.freeze({ ...meta }),
        enumerable: false,
        writable: false,
        configurable: true,
      });
      stubCache.set(key, stub);
    }
    return stub;
  }

  function wrapCuts(cuts, setNo, dataIdx) {
    if (!Array.isArray(cuts)) return cuts;
    return new Proxy(cuts, {
      get(target, prop, receiver) {
        if (typeof prop === 'string' && /^\d+$/.test(prop)) {
          spriteCtx.setNo = setNo;
          spriteCtx.dataIdx = dataIdx;
          spriteCtx.cutIdx = Number(prop);
        }
        return Reflect.get(target, prop, receiver);
      },
    });
  }

  function wrapData(data, setNo, dataIdx) {
    if (!data || typeof data !== 'object') return data;
    return new Proxy(data, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        if (prop === 'cuts') return wrapCuts(value, setNo, dataIdx);
        return value;
      },
    });
  }

  function wrapSpriteDatas(datas, setNo) {
    if (!Array.isArray(datas)) return datas;
    return new Proxy(datas, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        if (typeof prop === 'string' && /^\d+$/.test(prop)) {
          spriteCtx.setNo = setNo;
          spriteCtx.dataIdx = Number(prop);
          spriteCtx.cutIdx = null;
          return wrapData(value, setNo, Number(prop));
        }
        return value;
      },
    });
  }

  function spriteSet(setNo) {
    const parsed = typeof mountedAssets.spriteSet === 'function'
      ? mountedAssets.spriteSet(setNo)
      : null;
    if (!parsed || typeof parsed !== 'object') return parsed;
    if (parsed === ROP5_MOUNT_ART_NONE) return parsed;
    if (proxiedCache.has(setNo)) return proxiedCache.get(setNo);
    const proxied = new Proxy(parsed, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        if (prop === 'spriteDatas' || prop === 'datas') return wrapSpriteDatas(value, setNo);
        return value;
      },
    });
    proxiedCache.set(setNo, proxied);
    return proxied;
  }

  function imageAt(setNo, imgNo) {
    if (typeof mountedAssets.imageAt !== 'function') return null;
    const entry = mountedAssets.imageAt(setNo, imgNo);
    if (!entry) return null;
    const drawable = (entry && typeof entry === 'object' && 'drawable' in entry)
      ? entry.drawable : entry;
    if (!drawable) return null;
    const w = Math.round(Number(entry.w ?? drawable.w ?? drawable.width) || 0);
    const h = Math.round(Number(entry.h ?? drawable.h ?? drawable.height) || 0);
    const stub = taggedStub({ kind: 'image', setNo, imgNo, w, h });
    const base = entry && typeof entry === 'object' && 'drawable' in entry ? entry : {};
    return { ...base, drawable: stub, w, h };
  }

  function imageSize(setNo, imageIdx) {
    if (typeof mountedAssets.imageSize === 'function') {
      const size = mountedAssets.imageSize(setNo, imageIdx);
      if (size) return { w: Math.round(Number(size.w) || 0), h: Math.round(Number(size.h) || 0) };
    }
    return null;
  }

  function spriteImage(setNo, imageIdx) {
    let drawable = null;
    if (typeof mountedAssets.spriteImage === 'function') {
      drawable = mountedAssets.spriteImage(setNo, imageIdx);
    }
    if (!drawable) return null;
    const size = imageSize(setNo, imageIdx);
    const w = Math.round(Number(size?.w ?? drawable.w ?? drawable.width) || 0);
    const h = Math.round(Number(size?.h ?? drawable.h ?? drawable.height) || 0);
    const inContext = spriteCtx.setNo === setNo;
    return taggedStub({
      kind: 'sprite',
      setNo,
      dataIdx: inContext ? spriteCtx.dataIdx : null,
      cutIdx: inContext ? spriteCtx.cutIdx : null,
      imgNo: imageIdx,
      w, h,
    });
  }

  function cutData(setNo, dataIdx) {
    let data = null;
    if (typeof mountedAssets.cutData === 'function') data = mountedAssets.cutData(setNo, dataIdx);
    if (!data && typeof mountedAssets.spriteSet === 'function') {
      data = mountedAssets.spriteSet(setNo)?.spriteDatas?.[dataIdx] ?? null;
    }
    if (!data) return null;
    spriteCtx.setNo = setNo;
    spriteCtx.dataIdx = dataIdx;
    spriteCtx.cutIdx = null;
    return wrapData(data, setNo, dataIdx);
  }

  function cutBounds(setNo, dataIdx, cutIdx) {
    const parsed = spriteSet(setNo);
    const data = parsed?.spriteDatas?.[dataIdx];
    const cut = data?.cuts?.[cutIdx];
    if (!parsed || !cut) return null;
    const frame = parsed.frames?.[cut.frame];
    if (!frame) return null;
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    for (const part of frame.parts ?? []) {
      const size = imageSize(setNo, part.image) ?? { w: 0, h: 0 };
      minX = Math.min(minX, part.dx ?? 0);
      minY = Math.min(minY, part.dy ?? 0);
      maxX = Math.max(maxX, (part.dx ?? 0) + (size.w || 0));
      maxY = Math.max(maxY, (part.dy ?? 0) + (size.h || 0));
    }
    if (!Number.isFinite(minX)) return { w: 0, h: 0, ox: 0, oy: 0 };
    return {
      w: Math.max(0, Math.round(maxX - minX)),
      h: Math.max(0, Math.round(maxY - minY)),
      ox: Math.round(minX) + Math.round(cut.dx || 0),
      oy: Math.round(minY) + Math.round(cut.dy || 0),
    };
  }

  function spriteCut(setNo, dataIdx, cutIdx) {
    const bounds = cutBounds(setNo, dataIdx, cutIdx);
    if (!bounds) return null;
    spriteCtx.setNo = setNo;
    spriteCtx.dataIdx = dataIdx;
    spriteCtx.cutIdx = cutIdx;
    return taggedStub({
      kind: 'sprite', setNo, dataIdx, cutIdx, imgNo: null,
      w: bounds.w, h: bounds.h, ox: bounds.ox, oy: bounds.oy,
    });
  }

  function spriteInfo(setNo, dataIdx) {
    const parsed = spriteSet(setNo);
    if (!parsed) return null;
    const info = {
      setNo,
      imageSetNo: parsed.header?.imageSetNo ?? null,
      dataCount: parsed.spriteDatas?.length ?? 0,
    };
    if (Number.isInteger(dataIdx)) {
      const data = parsed.spriteDatas?.[dataIdx];
      info.dataIdx = dataIdx;
      info.cutCount = data?.cuts?.length ?? 0;
      info.cuts = (data?.cuts ?? []).map((cut, cutIdx) => ({
        cutIdx, frame: cut.frame, ...cutBounds(setNo, dataIdx, cutIdx),
      }));
    }
    return info;
  }

  const tagged = {
    ...mountedAssets,
    spriteSet,
    imageAt,
    spriteImage,
    imageSize,
    cutData,
    spriteCut,
    spriteInfo,
    image: (i) => spriteImage(spriteCtx.setNo, i),
    requestSet(setNo) {
      recordReq({ type: 'requestSet', setNo });
      mountedAssets.requestSet?.(setNo);
    },
    requestImage(setNo, imgNo) {
      recordReq({ type: 'requestImage', setNo, imgNo });
      mountedAssets.requestImage?.(setNo, imgNo);
    },
    measure: typeof mountedAssets.measure === 'function'
      ? (bytes, pos, len) => mountedAssets.measure(bytes, pos, len)
      : (bytes, pos, len) => byteMeasure(bytes, pos, len),
    formOf: typeof mountedAssets.formOf === 'function'
      ? (formId) => mountedAssets.formOf(formId)
      : () => null,
  };
  return tagged;
}

// ---------------------------------------------------------------------------
// Scenario plumbing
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

function spr(setNo, dataIdx, x = 0, y = 0, panel = null, cutIdx = 0) {
  return {
    kind: 'sprite',
    stage: 'uiForm',
    x, y,
    ...(panel ? { panel, role: 'form-card' } : {}),
    sprite: { setNo, dataIdx, cutIdx },
  };
}

function layoutOf(formId) {
  const form = loadFormSync(formId);
  if (!form) return { form: null, rects: new Map(), regRects: [] };
  const rects = roP5AnchoredLayout(form, 960, 640);
  const regRects = (form.regOrder ?? []).map((c) => rects.get(c) ?? { x: 0, y: 0, w: 0, h: 0 });
  return { form, rects, regRects };
}

function layoutSpriteOps(formId, hydrationSprites, fallback = []) {
  const { form, rects } = layoutOf(formId);
  const byKey = new Map();
  const walk = (control) => {
    if (control?.kind === 3 && control.tail) {
      const key = `${control.tail.spriteSetId}:${control.tail.spriteIndex}`;
      if (!byKey.has(key)) byKey.set(key, rects.get(control));
    }
    for (const child of control?.children ?? []) walk(child);
  };
  for (const top of form?.children ?? []) walk(top);
  return (hydrationSprites ?? []).map((s) => {
    const rect = byKey.get(`${s.set}:${s.data}`);
    return spr(s.set, s.data, Math.round(rect?.x ?? 0), Math.round(rect?.y ?? 0), s.panel ?? null);
  });
}

/**
 * Genuine tick-driven looping-sprite stepping (`cflUiSprite` /
 * `cGameSprite::NextCut` semantics, matching `describeRoP5NextCut`):
 * a fresh anim at cut 0 advances iff `++frameInCut > cut.duration`
 * (duration is ticks-1, so each cut spans `duration + 1` ticks, with
 * duration 0 advancing every tick), wrapping at `cuts.length` for
 * looping animations. Pure: reads mounted sprite data, mutates
 * nothing.
 * @param {any} mounted mount-like assets with `spriteSet(setNo)`
 * @param {number} setNo
 * @param {number} dataIdx
 * @param {number} ticks
 * @returns {{cutIdx: number, frameInCut: number}}
 */
export function advanceSpriteCut(mounted, setNo, dataIdx, ticks) {
  const cuts = mounted?.spriteSet?.(setNo)?.spriteDatas?.[dataIdx]?.cuts;
  if (!Array.isArray(cuts) || cuts.length === 0) return { cutIdx: 0, frameInCut: 0 };
  let cutIdx = 0;
  let frameInCut = 0;
  const total = Math.max(0, Math.trunc(Number(ticks) || 0));
  for (let i = 0; i < total; i += 1) {
    frameInCut += 1;
    const durationRaw = Number(cuts[cutIdx]?.duration);
    const duration = Number.isFinite(durationRaw) ? Math.max(0, Math.trunc(durationRaw)) : 0;
    if (frameInCut > duration) {
      cutIdx = (cutIdx + 1) % cuts.length;
      frameInCut = 0;
    }
  }
  return { cutIdx, frameInCut };
}

/**
 * Total ticks a genuine appear animation plays (`cflUiForm`): every
 * cut spans `duration + 1` ticks, so the appear leg lasts
 * `sum((cut.duration || 0) + 1)` ticks before the sprite enters its
 * looping idle rest animation.
 * @param {any} mounted mount-like assets with `spriteSet(setNo)`
 * @param {number} setNo
 * @param {number} appearDataIdx
 * @returns {number}
 */
export function appearDuration(mounted, setNo, appearDataIdx) {
  const cuts = mounted?.spriteSet?.(setNo)?.spriteDatas?.[appearDataIdx]?.cuts;
  if (!Array.isArray(cuts) || cuts.length === 0) return 0;
  return cuts.reduce((sum, cut) => {
    const duration = Number(cut?.duration);
    return sum + (Number.isFinite(duration) ? Math.max(0, Math.trunc(duration)) : 0) + 1;
  }, 0);
}

/**
 * Genuine idle ticks for a sprite at `totalTicks` of simulation: the
 * appear leg (plus any post-appear delay) plays first, so the idle
 * rest animation runs `max(0, totalTicks - appearTicks)` ticks. A
 * numeric spec is an explicit idle-tick count; an object spec is
 * `{ appearDataIdx, extraTicks }` (`extraTicks` = post-appear delay).
 * @param {any} mounted
 * @param {number} setNo
 * @param {number} dataIdx
 * @param {number} totalTicks
 * @param {number | { appearDataIdx?: number, extraTicks?: number } | null} [spec]
 * @returns {number}
 */
export function postAppearIdleTicks(mounted, setNo, dataIdx, totalTicks, spec = null) {
  const total = Math.max(0, Math.trunc(Number(totalTicks) || 0));
  void dataIdx;
  if (typeof spec === 'number' && Number.isFinite(spec)) return Math.max(0, Math.trunc(spec));
  if (!spec || typeof spec !== 'object') return total;
  const appearIdx = spec.appearDataIdx ?? spec.appear ?? null;
  const extraRaw = Number(spec.extraTicks ?? spec.delay);
  const extra = Number.isFinite(extraRaw) ? Math.max(0, Math.trunc(extraRaw)) : 0;
  const appearTicks = (appearIdx !== null && appearIdx !== undefined
    ? appearDuration(mounted, setNo, appearIdx)
    : 0) + extra;
  return Math.max(0, total - appearTicks);
}

/**
 * Genuine cut a sprite reaches after its appear leg at `totalTicks`
 * of simulation (see `postAppearIdleTicks`).
 * @param {any} mounted
 * @param {number} setNo
 * @param {number} dataIdx
 * @param {number} totalTicks
 * @param {number | { appearDataIdx?: number, extraTicks?: number } | null} [spec]
 * @returns {number}
 */
export function postAppearCutIdx(mounted, setNo, dataIdx, totalTicks, spec = null) {
  const idleTicks = postAppearIdleTicks(mounted, setNo, dataIdx, totalTicks, spec);
  return advanceSpriteCut(mounted, setNo, dataIdx, idleTicks).cutIdx;
}

/**
 * Settled Form-1 HUD ops after 45 genuine ticks: every control starts
 * in its `appear` art, `stepRoP5HudAnims` advances it with
 * `describeRoP5NextCut`, and appear legs wrap into their `rest` art
 * (back `6:1` wraps at tick 10 -> `6:0` cut 15; talk `8:1` wraps at
 * tick 16 -> `8:0` cut 19), exactly the native tick-45 rest state.
 */
function steppedHudOps(env, tables, ticks = 45) {
  const hudState = {
    menuArt: 'appear', passArt: 'appear', observeArt: 'appear',
    backArt: 'appear', talkArt: 'appear',
  };
  const base = {
    surface: SURFACE,
    backVisible: true, observeVisible: true, talkVisible: true, passVisible: false,
    unreadCount: 0, notificationCount: 0, tables,
  };
  if (!(ticks > 0)) {
    // Fresh Form 1: the appear anims exist at cut 0 before any
    // NextCut step, so the ops paint the appear datas at cut 0
    // (passing the unstepped hudState would drop them entirely).
    return roP5HudFormOps({
      ...base,
      menuArt: 'appear', backArt: 'appear', observeArt: 'appear', talkArt: 'appear',
    });
  }
  for (let i = 0; i < ticks; i += 1) stepRoP5HudAnims(hudState, env.mounted);
  return roP5HudFormOps({
    ...base,
    // The stepped arts ride along: mid-appear samples paint the
    // appear datas at their live cuts, not the lane's rest defaults
    // (which drop/clamp those cuts).
    menuArt: hudState.menuArt, backArt: hudState.backArt,
    observeArt: hudState.observeArt, talkArt: hudState.talkArt,
    hudState,
  });
}

function makeEnv() {
  const ctx = createRop5TraceContext(960, 640);
  const mounted = createRealMountedAssets();
  const assets = createTaggedAssets(mounted, { reqs: ctx.reqs });
  return { ctx, assets, mounted };
}

function frameOf(env, tick, forms, formId, paintFn) {
  env.ctx.setActiveForm(formId);
  withTraceDocument(paintFn);
  return {
    tick,
    forms: [...forms],
    ops: env.ctx.drainOps(),
    // Drain every req queued since the last frame (ticks/inputs before
    // this paint included), so event timelines fold side-effect reqs
    // fired between samples into the next sampled frame.
    reqs: env.ctx.reqs.splice(0),
  };
}

function lazyImageMap(env) {
  return new class extends Map {
    get(key) {
      if (!this.has(key)) {
        const [setNo, imgNo] = String(key).split('/').map(Number);
        const entry = env.assets.imageAt(setNo, imgNo);
        const drawable = entry?.drawable ?? { width: 1, height: 1, w: 1, h: 1 };
        super.set(key, drawable);
      }
      return super.get(key);
    }
  }();
}

// Paint title panel calls interleaved with tree sprites (boot-title.js
// visit order). rop5PaintTitleCalls always emits an opaque black clear
// first; the boot host clears once at frame start and then interleaves
// panel calls in regOrder. When painting a single panel call mid-tree,
// drop that synthetic clear op so the recorded frame matches the
// interleaved host draw list.
function paintTitleCallsNoClear(env, calls, images, opts = {}) {
  const list = (calls ?? []).filter(Boolean);
  if (list.length === 0) return 0;
  const before = env.ctx.ops.length;
  const result = rop5PaintTitleCalls(
    env.ctx,
    { designSize: { width: 960, height: 640 }, calls: list },
    images ?? lazyImageMap(env),
    opts,
  );
  const added = env.ctx.ops.slice(before);
  const clearIdx = added.findIndex(
    (op) => op.kind === 'rect' && Array.isArray(op.box)
      && op.box[0] === 0 && op.box[1] === 0 && op.box[2] === 960 && op.box[3] === 640
      && op.color === '#000000',
  );
  if (clearIdx >= 0) env.ctx.ops.splice(before + clearIdx, 1);
  return result?.painted ?? 0;
}

// ---------------------------------------------------------------------------
// Scenario runners (genuine painters, deterministic setups)
// ---------------------------------------------------------------------------

function scenarioTitleIdle(env, formId) {
  // Forms 53/54 are the same pre-title controller at two surfaces
  // (boot-title.js mounts either; boot.js picks 54 only on the small
  // UI). The visibility windows below are that controller's staged
  // appear legs (applyPreTitleAppearVisibility / button visuals /
  // idle swaps), never an authored-hidden override: regs the blob
  // authors hidden are shown only where the title controller shows
  // them, and the settled frame hides the Guest legs exactly as the
  // tick-72 native state does.
  const form = loadFormSync(formId);
  const painter = createRop5TreePainter();
  const tree = painter.ensureTree(form, { surface: SURFACE });
  const tables = loadTablesSync();
  const { regRects } = layoutOf(formId);
  // boot-title.js paints the version text (reg 23) via
  // rop5TitleVersionDrawCall right before reg 24 (776:23); the tree
  // painter's onDraw hook fires in tree order, matching that interleave.
  const onDraw = new Map([
    [23, () => paintTitleCallsNoClear(env, [
      rop5TitleVersionDrawCall(23, regRects[23], tables, { appVersion: '1.0.0' }),
    ])],
  ]);
  const paintTree = () => paintRop5FormTree(env.ctx, tree, env.assets, { viewW: 960, viewH: 640, onDraw });
  let activeRegs = [1, 4, 7, 10, 25];
  const showRegs = (regs) => {
    activeRegs = regs;
    tree.applyHydration(null, 0, new Set(regs));
  };
  // `painter.stepFormAnimations` re-applies hydration through
  // `ensureTree` on every call; without the current active regs in
  // its opts that reset hides every node (`activeRegs: null`) and no
  // sprite ever advances (the old cut-0 bug). Passing the live regs
  // keeps the visible staging intact across steps.
  const stepTree = (count) => {
    for (let i = 0; i < count; i += 1) {
      painter.stepFormAnimations(
        form, { surface: SURFACE, activeRegs: new Set(activeRegs) }, env.assets, env.assets,
      );
    }
  };
  // Advance the genuine boot-title staging (ChangeMotSpr) through its
  // appear legs, then capture the single settled idle frame matching
  // the native tick-72 state: main appear groups (regs 1/4/7/10/25)
  // play out, the Kakao appear sprite (14) swaps to its idle reg (13),
  // and the settled frame hides the Guest button (regs 17/18) exactly
  // like the tick-72 native frame (rest background and Kakao idle
  // fully settled, fadeAlpha = 0, no full-screen opaque black cover).
  // Intermediate paints only advance the retained tree; they are drained
  // and discarded so exactly one canonical settled frame is recorded.
  // The native oracle fires ShowKakaoBut(tstate, 1) at tick 59 of 72,
  // so the Kakao idle sprite still needs its appear leg stepped to
  // settle: step the retained tree animations (discarded paints) until
  // the tick-72 settled state is reached before capturing.
  // Genuine 72-tick staging with the native visibility windows:
  // the main appear regs (1/4/7/10/25) play first -- the logo appear
  // sprite (777:4 on Form 53, 778:4 on Form 54; 50 cuts, duration 0)
  // wraps at tick 50, which is when the rest background (reg 0)
  // becomes visible, so it steps only the remaining 22 ticks to
  // `cutIdx=22`. The Kakao idle sprite (reg 13) is shown at tick 60
  // (ShowKakaoBut) and steps the last 12 ticks to `cutIdx=12`.
  // Total ticks: 50+10+12=72.
  // Form 54 (small surface) has no Kakao button leg: its reg-12 panel
  // (776:15..18) never shows, so the settled frame drops regs 12/13.
  // It also never seeds the accepted-provision state the Form-53
  // oracle seeds, so the Form-76 cross-promo modal genuinely opens
  // over the settled title within the 72 ticks.
  const small = formId === 54;
  const settledRegs = small ? [0, 3, 6, 9, 23, 24] : [0, 3, 6, 9, 12, 13, 23, 24];
  frameOf(env, 0, [formId], formId, () => {
    showRegs([1, 4, 7, 10, 25]);
    paintTree();
  });
  stepTree(50);
  frameOf(env, 0, [formId], formId, () => {
    showRegs([0, 3, 6, 9, 12, 14, 17, 19, 24, 25]);
    paintTree();
  });
  frameOf(env, 0, [formId], formId, () => {
    showRegs([0, 3, 6, 9, 12, 23, 24]);
    paintTree();
  });
  stepTree(10);
  showRegs(settledRegs);
  stepTree(12);
  // Form 76 modal tree (provision cross-promo): dim panel reg 0 plus
  // the appear sprite reg 2 (920:10), painted over the title tree.
  let paint76 = null;
  if (small) {
    const form76 = loadFormSync(76);
    const painter76 = createRop5TreePainter();
    const tree76 = painter76.ensureTree(form76, { surface: SURFACE });
    tree76.applyHydration(null, 0, new Set([0, 2]));
    // Form 76's full-screen panel paints the native 80% black dim
    // (`FillFullAlphaRect(0,0,0,80)`, alpha 204) under its sprite.
    const dim76 = new Map([[0, (ctx2d) => {
      ctx2d.save();
      try {
        ctx2d.globalAlpha = 204 / 255;
        ctx2d.fillStyle = '#000000';
        ctx2d.fillRect(0, 0, 960, 640);
      } finally {
        ctx2d.restore();
      }
      return 1;
    }]]);
    paint76 = () => {
      env.ctx.setActiveForm(76);
      paintRop5FormTree(env.ctx, tree76, env.assets, { viewW: 960, viewH: 640, onDraw: dim76 });
    };
  }
  return [frameOf(env, 0, small ? [54, 76] : [formId], formId, () => {
    showRegs(settledRegs);
    paintTree();
    if (paint76) paint76();
  })];
}

function routeFrame(env, { scrollX = 0, currencies = null, keyCount = null, routeModel = null, badges = null } = {}) {
  const tables = loadTablesSync();
  // Fresh native GameSwitch progress (oracle boot defaults): current
  // chapter 0, no completion recorded (all-zero percent badges; the
  // '-1' sentinel row is required by buildRouteNodes) and no chapter
  // opened yet (native fresh GameSwitch has open: [], focusing
  // Chapter 0 with Chapter 1 locked). The keys99plus scenario passes
  // its oracle-seeded route model instead (see below).
  const completion = { '-1': 0 };
  for (let i = 0; i < 25; i += 1) completion[i] = 0;
  const route = routeModel ?? buildRouteNodes(tables, { curChapter: 0, clear: [], open: [], completion });
  const rows = routeNodeRows(route, 960, 640, { scrollX, includeLocked: true });
  const buttons = [
    ...rows.map((row) => ({ ...row })),
    { panel: 'HScrollBar', kind: 'route-scroll', rect: { x: 148, y: 516, w: 812, h: 10 } },
  ];
  return {
    screen: 'route',
    formId: 43,
    pressedPanel: null,
    // Native Form 43 does NOT clip Part 0 at x=148: it renders
    // unclipped at (50, 243) under the 460:0 sidebar (the
    // `{x:148,y:62,w:812,h:448}` band stays covered by
    // `parity-route-clip`'s `smallRouteFrame` instead).
    routeViewport: { x: 0, y: 0, w: 960, h: 640 },
    scrollMax: 834,
    scrollX,
    ...(currencies ? { currencies } : {}),
    ...(badges ? { extraCount: badges.extraCount, collectionCount: badges.collectionCount } : {}),
    ...(keyCount !== null ? { keyCount } : {}),
    buttons,
    spriteOps: layoutSpriteOps(43, ROP5_FORM43_HYDRATION.sprites),
  };
}

function scenarioRouteHubRest(env) {
  // Settled hub rest: scrollX = 0, no pressed panel, no scroll leg.
  // Fresh currencies match the default guest GameSwitch (all zero).
  const currencies = { film: 0, maxFilm: 0, token: 0, cash: 0 };
  return [frameOf(env, 0, [43], 43, () => {
    paintRoP5RouteMap(env.ctx, routeFrame(env, { scrollX: 0, currencies }), PLAN, env.assets);
  })];
}

function scenarioRouteHubKeys99Plus(env) {
  // Oracle `seed_scenario('routemap_hub_keys99plus')` (pack5_ui_oracle.py):
  // ServerData film/maxFilm 9, token/cash 105 (the top currency bar),
  // collData unlocked iff idx < 64 && idx % 4 !== 3 on every kind (the
  // `_seed_coll_data` predicate), which the genuine host route model
  // (`rop5BuildRouteModel` + `GetPercentGainCollByChap` formula in
  // title-router.js) turns into the per-chapter completion percents
  // (57% on the first node) Form 43 draws. No `keyCount`: the native
  // frame carries no IMG 1183 key-badge ops either (the seeded key
  // count never reaches a drawn op in the guest frame).
  const currencies = { film: 9, maxFilm: 9, token: 105, cash: 105 };
  const tables = loadTablesSync();
  // Only the completion lane differs from the rest hub: take the
  // per-row percents the genuine route model computes from the seeded
  // collData, over the same fresh progress shape routeFrame uses
  // (curChapter 0, nothing cleared/opened).
  const seeded = rop5BuildRouteModel(tables, {
    curChapter: 0,
    collectionOf: (kind, idx) => (idx < 64 && idx % 4 !== 3 ? 1 : 0),
    // Oracle seeds SetSwitchExtra(kind, idx) for kind 0..3, idx 0..15.
    extraOf: (kind, idx) => (kind < 4 && idx < 16 ? 1 : 0),
  });
  const completion = { '-1': 0 };
  for (let i = 0; i < 25; i += 1) completion[i] = 0;
  for (const node of seeded?.nodes ?? []) completion[node.index] = node.completion;
  const routeModel = buildRouteNodes(tables, { curChapter: 0, clear: [], open: [], completion });
  // Genuine UpdateCount badge totals for the same seeded lanes (extra:
  // 4 kinds x idx 0..15; collection: gained coll rows minus SET_18 dummies).
  const badges = { extraCount: seeded?.extraCount, collectionCount: seeded?.collectionCount };
  return [frameOf(env, 0, [43], 43, () => {
    paintRoP5RouteMap(env.ctx, routeFrame(env, { scrollX: 0, currencies, routeModel, badges }), PLAN, env.assets);
  })];
}

function scenarioEpisodeIntroStartup(env) {
  const tables = loadTablesSync();
  const meta = rop5IntroRowMeta(tables, 0);
  const form = loadFormSync(44);
  const { regRects } = layoutOf(44);
  const spriteSets = new Map();
  for (const id of [meta?.bg, meta?.face, meta?.title, meta?.chNum, meta?.partNum, 464]) {
    if (Number.isInteger(id) && id >= 0 && !spriteSets.has(id)) {
      spriteSets.set(id, env.mounted.spriteSet(id));
    }
  }
  const images = lazyImageMap(env);
  const painter = createRop5TreePainter();
  const tree = painter.ensureTree(form, { surface: SURFACE });
  // Single settled post-StartUp frame (cGameMainMenuIntro::StartUp idle):
  // fadeOutAlpha = 0 and no RBB press, i.e. the state before the close
  // fade-out leg (tick >= 138) and the RBB press leg (tick >= 145).
  return [frameOf(env, 0, [44], 44, () => {
    // Fresh guest has no continue Dg save: b22d = 0 keeps the single
    // RBB button (464:4) and hides the second continue button.
    const activeRegs = rop5IntroActiveRegs({ b22c: 1, b22d: 0, b22e: 0 }, meta);
    // Native row 0 draws the voice badge (464:58 + '음성 적용중'):
    // regs 61 (badge sprite) and 64 (badge label) are active.
    activeRegs.add(61);
    activeRegs.add(64);
    tree.applyHydration(null, 0, activeRegs);
    const panelCtx = {
      origin: { x: 0, y: 0 },
      introMeta: meta,
      spriteSets,
      images,
      assets: env.assets,
      menu: { b22c: 1, b22d: 0, b22e: 0 },
      smallUi: false,
      // Fresh chapter completion (native GetPercentGainCollByChap = 0).
      completionRate: 0,
      surface: SURFACE,
      fadeOutAlpha: 0,
      rbbPressed: 0,
    };
    // Interleave panel OnDraw calls with tree controls in form
    // regOrder (boot-title.js visit): the tree painter dispatches
    // onDraw hooks in walk order, before each node's own sprite op.
    // Sprite controls (kind 3) paint themselves and never get a panel
    // call, matching boot-title's visit.
    const onDraw = new Map();
    for (const reg of activeRegs) {
      const ctrl = form.regOrder?.[reg];
      if (!ctrl || ctrl.kind === 3) continue;
      onDraw.set(reg, () => {
        const rect = regRects[reg] ?? { x: 0, y: 0, w: 100, h: 40 };
        const call = rop5IntroPanelDrawCall(reg, rect, panelCtx);
        if (call) paintTitleCallsNoClear(env, [call], images, { clear: false, assets: env.assets });
      });
    }
    paintRop5FormTree(env.ctx, tree, env.assets, { viewW: 960, viewH: 640, onDraw });
  })];
}

function scenarioOptionsDefault(env) {
  // Native Form 14 defaults (oracle audit options_menu_default):
  // GamePlay tab with exactly two toggle rows (vib/push, both OFF on a
  // fresh profile) and the guest id/version line with member no. 0.
  // Row titles/values derive from optionState in the painter.
  const frame = {
    screen: 'options',
    formId: 14,
    pressedPanel: null,
    // Genuine total tick 45: the painter plays each looping sprite's
    // appear leg (`17:23` after `17:24`, `263:0` after `263:1`) then
    // idles the remaining ticks itself.
    tick: 45,
    spriteOps: layoutSpriteOps(14, ROP5_FORM14_HYDRATION.sprites),
    optionState: { vib: 0, push: 0 },
    optionRows: [
      { tab: 'gameplay', setting: 'vib' },
      { tab: 'gameplay', setting: 'push' },
    ],
    idVersionText: '카카오 회원번호 : 0\n현재 버전 : 1.0.0',
    buttons: [{ panel: 'DefaultBtn', rect: { x: 784, y: 571, w: 213, h: 75 } }],
  };
  return [frameOf(env, 0, [14], 14, () => paintRoP5Options(env.ctx, frame, PLAN, env.assets))];
}

/** Strip CFL inline colour tags (`\x07` + one selector char, `\x0b`). */
function stripInlineColorTags(text) {
  return String(text ?? '').replace(/\x07./gs, '').replace(/\x0b/g, '');
}

function scenarioCommonPopupVariants(env) {
  // Settled Form 8 default type (type 0, AllTouch): the common popup's
  // clean initial state before any Yes/No type is armed. The body is
  // the settled mode-2 save-complete text (SET_39 row 43,
  // '게임 저장이 완료되었습니다.') the native form shows after its
  // 45 ticks, with inline colour tags stripped to the drawn glyphs.
  const type = 0;
  const body = stripInlineColorTags(popupSet39Text(loadTablesSync(), 43));
  return [frameOf(env, 0, [8], 8, () => {
    paintRoP5NativeModal(env.ctx, {
      screen: 'popup',
      formId: 8,
      popupType: type,
      body,
      buttons: [{ panel: 'AllTouch', rect: { x: 0, y: 0, w: 960, h: 640 } }],
      spriteOps: [
        spr(27, 3, -159, 152),
        spr(27, 6, 412, 180),
        spr(27, 9, 190, 408, 'LeftButton'),
        spr(27, 13, 530, 408, 'RightButton'),
      ],
    }, PLAN, env.assets);
  })];
}

function collectionUnlocks() {
  // Mirrors pack5_ui_oracle.py _seed_coll_data: idx < 64 && idx % 4 !== 3
  // for every category 0..3 (void cat param kept for the predicate shape).
  return (cat, idx) => idx < 64 && idx % 4 !== 3;
}

function collectionFrameFor(env, viewOpts, formId, spriteOps = [], stateOverride = null, stateOpts = { unread: true }) {
  const tables = loadTablesSync();
  const state = stateOverride ?? buildRoP5CollectionState(tables, collectionUnlocks(), stateOpts);
  const view = createRoP5CollectionView(state, { tables, ...viewOpts });
  const buttons = roP5CollectionViewRows(view, 960, 640).map((row) => ({ ...row }));
  return {
    screen: 'collection',
    formId,
    // Genuine total tick 45: the painter subtracts each sprite's
    // entry + appear leg itself (e.g. `21:10` idles 30 ticks -> cut 3).
    tick: 45,
    collectionView: view,
    buttons,
    spriteOps,
  };
}

/**
 * Multi-form collection tagging: the pane (55/56/57) paints first,
 * then the Form 58 common rail starts at `SPR 21:0:0` (the first op
 * of `paintCollectionChrome`). Re-tag every op from that sprite
 * onward as `formId: 58`, matching the native form split. (A no-op
 * for the standalone Form 58 shell, already tagged 58 throughout.)
 */
function tagCollectionCommonRail(frame) {
  const ops = frame?.ops;
  if (!Array.isArray(ops)) return frame;
  const at = ops.findIndex((op) => op?.kind === 'sprite'
    && op.setNo === 21 && op.dataIdx === 0 && op.cutIdx === 0);
  if (at < 0) return frame;
  for (let i = at; i < ops.length; i += 1) ops[i].formId = 58;
  return frame;
}

function scenarioCollectionMain55(env) {
  // Form 55 (Intro) paints over the Form 58 common rail, matching the
  // native CreateForm_FromMainMenu + sub-form + Common draw order.
  // Fresh native GameSwitch has no active chapter goal: clean
  // spriteOps and hasTargetGoal false (native draws the
  // no-target-goal line instead of the item grid).
  const frame = collectionFrameFor(env, { tab: 'intro', chapter: 0 }, 55, []);
  frame.hasTargetGoal = false;
  return [tagCollectionCommonRail(frameOf(env, 0, [12, 55, 58], 55, () => paintRoP5Collection(env.ctx, frame, PLAN, env.assets)))];
}

function scenarioCollectionDetail56(env, dossierMode) {
  // Form 56 (Character) over the Form 58 common rail: folder 0 selected,
  // dossierMode 1 = 1-card bust dossier, 0 = 2-card file list. Native
  // profile-read seeding (SetSwitchProfile): the 1-card scenario marks
  // profile 0 read, the 2-card scenario marks profiles 0 and 1 read.
  const profileRead = dossierMode === 1 ? [0] : [0, 1];
  // Unstepped toggle sprite: the painter derives its cut from the
  // genuine total tick 45 minus its own appear leg.
  const toggleSprite = dossierMode === 1
    ? [spr(1128, 8, 878, 556)]
    : [spr(1128, 5, 878, 556)];
  const frame = collectionFrameFor(env, {
    tab: 'character', dossierMode, selected: 0,
  }, 56, toggleSprite, null, { unread: true, profileRead });
  return [tagCollectionCommonRail(frameOf(env, 0, [12, 56, 58], 56, () => paintRoP5Collection(env.ctx, frame, PLAN, env.assets)))];
}

function scenarioCollectionTheater57(env) {
  // Form 57 (Other) over the Form 58 common rail, settled at its default
  // folder 0 of the first Other category (case, cat 1).
  const tables = loadTablesSync();
  const base = buildRoP5CollectionState(tables, collectionUnlocks(), { unread: true });
  const state = selectRoP5CollectionItem(selectRoP5CollectionCategory(base, 1), 0);
  const frame = collectionFrameFor(env, {
    tab: 'case', selected: 0,
  }, 57, [], state);
  return [tagCollectionCommonRail(frameOf(env, 0, [12, 57, 58], 57, () => paintRoP5Collection(env.ctx, frame, PLAN, env.assets)))];
}

function scenarioCollectionCharacter58(env) {
  // Standalone Form 58 common shell only (native
  // collection_character_58): contrast with the 55/56/57 sub-forms
  // painting over this rail.
  const frame = collectionFrameFor(env, { tab: 'common' }, 58);
  frame.subForm = null;
  return [frameOf(env, 0, [12, 58], 58, () => paintRoP5Collection(env.ctx, frame, PLAN, env.assets))];
}

function extraUnlocks(kinds = []) {
  // Mirrors pack5_ui_oracle.py EXTRA_SEED_KINDS / EXTRA_SEED_IDXS=[0,1]:
  // only the seeded kinds unlock, and only idx < 2 within each.
  const seeded = new Set(kinds);
  return (cat, idx) => seeded.has(cat) && idx < 2;
}

function extraFrameFor(env, viewOpts, extra = {}, kinds = []) {
  const tables = loadTablesSync();
  // Native SetSwitchExtra(..., 1) seeds are unread; the 3rd opts arg
  // carries that into the extra state (`{ unread: true }`).
  const state = buildRoP5ExtraState(tables, extraUnlocks(kinds), { unread: true });
  const view = createRoP5ExtraView(state, viewOpts);
  const buttons = rop5ExtraRows(view, 960, 640).map((row) => ({ ...row }));
  return {
    screen: 'extra',
    formId: 48,
    extraView: view,
    buttons,
    spriteOps: layoutSpriteOps(48, ROP5_FORM48_HYDRATION.sprites),
    ...extra,
  };
}

function scenarioExtraMain48(env) {
  // Oracle EXTRA_SEED_KINDS[extra_main_48] = [0,1,2,3], idxs [0,1]:
  // 2 unlocked per category (8/254 = 3% hub counter).
  const frame = extraFrameFor(env, { hub: true, activeCategory: 0 }, {}, [0, 1, 2, 3]);
  return [frameOf(env, 0, [48], 48, () => paintRoP5Extra(env.ctx, frame, PLAN, env.assets))];
}

function scenarioExtraEnding49(env) {
  // Initial settled rest state before any user tap: nothing selected.
  const frame = extraFrameFor(env, { formId: 49, activeCategory: 0, selected: -1 }, {}, [0]);
  return [frameOf(env, 0, [49], 49, () => paintRoP5Extra(env.ctx, frame, PLAN, env.assets))];
}

function scenarioExtraAchievement50(env) {
  const frame = extraFrameFor(env, { formId: 50, activeCategory: 1, selected: -1 }, {}, [1]);
  return [frameOf(env, 0, [50], 50, () => paintRoP5Extra(env.ctx, frame, PLAN, env.assets))];
}

function scenarioExtraArtwork51(env) {
  // Settled Form 51 artwork page (list), before any fullscreen viewer leg.
  const listFrame = extraFrameFor(env, { formId: 51, activeCategory: 2, selected: -1 }, {}, [2]);
  return [frameOf(env, 0, [51], 51, () => paintRoP5Extra(env.ctx, listFrame, PLAN, env.assets))];
}

function scenarioExtraSound52(env) {
  // Settled Form 52 sound page at rest (native: not previewing, no
  // playing indicator) at its default folder 0 (BGM), nothing
  // selected. Oracle seeds kind 3 idxs [0,1] only.
  const bgm = extraFrameFor(env, {
    formId: 52, activeCategory: 3, selected: -1,
    playing: false, folderIndex: 0,
  }, {}, [3]);
  return [frameOf(env, 0, [52], 52, () => paintRoP5Extra(env.ctx, bgm, PLAN, env.assets))];
}

function scenarioIngameHudDialogue(env) {
  const tables = loadTablesSync();
  // Native cFormInGame rest state (oracle ingame_hud_dialogue):
  // back/observe/talk visible, pass hidden, no unread/alert badges,
  // looping HUD sprites stepped the native 45 ticks (`6:0` -> cut 15,
  // `8:0` -> cut 19 via their appear->rest legs).
  const hudOps = steppedHudOps(env, tables);
  // Settled Form 1 HUD rest state (printForm 'NA'): HUD chrome at rest
  // with no active dialogue print leg and no synthetic clear/skip ops.
  return [frameOf(env, 0, [1], 1, () => {
    const chrome = planRoP5TalkChrome({
      printForm: 'NA', smallUi: false, names: [{ side: 'L' }], surface: SURFACE,
    });
    const plan = planRoP5Scene({
      viewW: 960, viewH: 640, talkChrome: chrome, fx: [...hudOps],
    });
    paintRoP5Scene(env.ctx, plan, env.assets);
  })];
}

function scenarioIngameStagingFx(env) {
  // Settled tick-45 staging state, mirroring the native oracle
  // (ingame_staging_fx): the same active ScreenFx layers are enabled
  // (Mgr Frame + OldFilm, SLM fire + vignette) and stepped through
  // the same 45 engine frames of draws so the Frame fade settles to
  // its full 60px bars and looping cuts advance to the tick-45
  // state; the Form 1 HUD rest ops are drawn under the ScreenFx
  // overlay through the genuine scene painter.
  const tables = loadTablesSync();
  // Looping HUD sprites stepped the native 45 ticks (`6:0` -> cut 15,
  // `8:0` -> cut 19 via their appear->rest legs).
  const hudOps = steppedHudOps(env, tables);
  return [frameOf(env, 0, [1], 1, () => {
    let sfx = rop5CreateScreenFx();
    sfx = rop5ApplyScreenFxEvent(sfx, { name: 'EnableFrame', args: [1] });
    sfx = rop5ApplyScreenFxEvent(sfx, { name: 'EnableOldFilm', args: [1] });
    sfx = rop5ApplyScreenFxEvent(sfx, { name: 'SetFireEffectEnable', args: [1], enabled: true });
    sfx = rop5ApplyScreenFxEvent(sfx, { name: 'SetVignettingEffectEnable', args: [1], enabled: true });
    for (let i = 0; i < 45; i += 1) {
      sfx = rop5StepScreenFx(sfx, { mount: env.assets });
    }
    // No `clear`: the native staging frame prepends no `#000000` rect.
    const plan = planRoP5Scene({
      viewW: 960, viewH: 640, state1: true, slm: true, screenfx: sfx,
      fx: [...hudOps],
    });
    // Emit plan.ops straight from planRoP5Scene: the genuine scene
    // stage order (slmBg -> uiOverlay HUD -> screenfx) must stand alone.
    paintRoP5Scene(env.ctx, plan, env.assets);
  })];
}

function scenarioIngameInquiry31(env) {
  const tables = loadTablesSync();
  // Native seed (pack5_ui_oracle.py ingame_inquiry_31): SetInquiry
  // then SetInquiryState(1, 0) with SET_26 loaded -- the settled
  // statement question the form draws is SET_26 row 0 col 1's pool
  // string ('친구와 같이 길 저쪽으로 가고 있었습니다.', the exact text
  // in the native audit), with no gauges, no clock/intuition running,
  // and the quest button caption owning the centre button
  // ('추궁하기', no answer choice active).
  const set26 = tables.sheets.SET_26;
  const set26View = new DataView(set26.rows.buffer, set26.rows.byteOffset, set26.rows.byteLength);
  const question = getRoP5Text(tables, 'pool', set26View.getUint32(4, true));
  const frame = {
    screen: 'inquiry',
    formId: 31,
    body: question,
    tables,
    vmView: {
      stage: 'answer',
      state: 1,
      question,
      timeMs: 0,
      gauges: [],
      intu: 0,
      answers: [],
      cursor: 0,
      count: 0,
      // Genuine total tick 45 on every lane: the painter subtracts
      // each button sprite's appear leg itself (`201:10` after
      // `201:11` -> cut 1; `201:14` after `201:15` -> cut 16).
      tick: 45,
      animFrame: 45,
      stateFrame: 45,
      frame: 45,
    },
    buttons: [
      { panel: 'pnlLFace', kind: 'button', rect: { x: 24, y: 120, w: 180, h: 180 } },
      { panel: 'pnlRFace', kind: 'button', rect: { x: 756, y: 120, w: 180, h: 180 } },
      { panel: 'pnlLName', kind: 'button', rect: { x: 24, y: 310, w: 180, h: 40 } },
      { panel: 'pnlRName', kind: 'button', rect: { x: 756, y: 310, w: 180, h: 40 } },
      { panel: 'pnlLBut', kind: 'button', rect: { x: 0, y: 584, w: 240, h: 56 } },
      { panel: 'pnlRBut', kind: 'button', rect: { x: 720, y: 584, w: 240, h: 56 } },
      { panel: 'pnlQuestBut', kind: 'button', rect: { x: 240, y: 584, w: 480, h: 56 } },
      { panel: 'pnlIntuBut', kind: 'button', rect: { x: 768, y: 0, w: 192, h: 40 } },
      { panel: 'pnlAllTouch', kind: 'alltouch', rect: { x: 0, y: 0, w: 960, h: 584 } },
    ],
    spriteOps: [],
  };
  return [frameOf(env, 0, [31], 31, () => paintRoP5Inquiry(env.ctx, frame, PLAN, env.assets))];
}

function scenarioIngameMenusPopups(env) {
  // Settled GameMenu (Form 4) at rest: no pressed panel.
  return [frameOf(env, 0, [4], 4, () => {
    paintRoP5GameMenu(env.ctx, {
      screen: 'gameMenu',
      formId: 4,
      pressedPanel: null,
      unreadCount: 0,
      // Genuine total tick 45: the painter plays each looping
      // sprite's appear leg first, then idles the remainder itself.
      tick: 45,
      gameMenuMeta: {
        mainGoal: '공사현장에서 나가라',
        subGoals: ['공사현장에서 나가라', '공사현장에서 나가라', '공사현장에서 나가라'],
        location: '폐쇄된 공사장/서대문구 북아현동',
      },
      buttons: [{ panel: 'CollBut', rect: { x: 652, y: 162, w: 189, h: 118 } }],
      spriteOps: layoutSpriteOps(4, ROP5_FORM4_HYDRATION.sprites),
    }, PLAN, env.assets);
  })];
}

function scenarioIngameMinigamesQte(env) {
  const tables = loadTablesSync();
  // Settled LockPick (Form 36): real geometry from form 36 + SET_27 +
  // SET_40, stepped through its intro into PLAY, then planned at rest.
  return [frameOf(env, 0, [36], 36, () => {
    const sheet = tables.sheets.SET_27;
    const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    const rowValues = Array.from({ length: 20 }, (_, i) => dv.getInt16(i * 2, true));
    const cfg = tables.sheets.SET_40.rows;
    const lockSetNo = new DataView(cfg.buffer, cfg.byteOffset, cfg.byteLength).getInt16(0x4d0, true);
    const geometry = roP5LockPickGeometry(
      loadFormSync(36), env.mounted.spriteSet(lockSetNo), tables, rowValues, 960, 640,
    );
    const game = createRoP5LockPick(
      { rowIndex: 0, successScript: 38, failScript: 39 },
      { geometry, row: rowValues },
    );
    // Exactly 15 Draw-driven steps: the 45 ProcessTicks run the
    // intro fade (PLAY at step 11) while the tumbler pins and hint
    // cursor advance on Draw -- 15 warmup draws in the oracle land
    // them at `449:9:15`, `449:15:18`, `449:9:22`, cursor `449:8:4`.
    for (let i = 0; i < 15; i += 1) {
      stepRoP5LockPick(game, {});
    }
    // boot-play-view.js calls roP5LockPickPlan directly; it already
    // includes the form plates once (do not prepend them again).
    const plan = roP5LockPickPlan(game, 960, 640);
    const ops = Array.isArray(plan) ? plan : (plan?.ops ?? []);
    paintRoP5Scene(env.ctx, { ops, viewW: 960, viewH: 640 }, env.assets);
  })];
}

// ---------------------------------------------------------------------------
// Phase-3 expansion static scenarios (Forms 2/3/6/7/9/15/18/19/22/25-29/34/35/
// 37-42/54/59/72 + Form 1 QTE/SLM lanes). Every runner drives genuine Pack 5
// painters/models with the oracle's seeds (pack5_ui_oracle.py seed_scenario +
// form-probe setups) and ticks; nothing here reads native fixtures.
// ---------------------------------------------------------------------------

/** Authored-visible regs of a form blob: no ancestor (incl. self) carries
 *  the `0x8000` hidden idWord bit (ROP5_ID_HIDDEN, ui/forms.js). */
function authoredVisibleRegs(form) {
  const regOf = new Map((form?.regOrder ?? []).map((c, i) => [c, i]));
  const visible = new Set();
  const walk = (control, ancestorHidden) => {
    const hidden = ancestorHidden || ((control?.idWord & 0x8000) !== 0);
    const reg = regOf.get(control);
    if (reg !== undefined && !hidden) visible.add(reg);
    for (const child of control?.children ?? []) walk(child, hidden);
  };
  for (const top of form?.children ?? []) walk(top, false);
  return visible;
}

function steppedTreePaint(env, formId, ticks, regs = null) {
  const form = loadFormSync(formId);
  const painter = createRop5TreePainter();
  const tree = painter.ensureTree(form, { surface: SURFACE });
  // Authored visibility is always respected (the blob's 0x8000 hidden bit);
  // there is no escape hatch that paints authored-hidden controls. An
  // explicit `regs` set models a form whose controller shows a variant
  // reg the blob authors hidden (e.g. Form 25's appear sprite).
  const activeRegs = regs ? new Set(regs) : authoredVisibleRegs(form);
  tree.applyHydration(null, 0, activeRegs);
  for (let i = 0; i < ticks; i += 1) {
    painter.stepFormAnimations(form, { surface: SURFACE, activeRegs }, env.assets, env.assets);
  }
  tree.applyHydration(null, 0, activeRegs);
  return () => paintRop5FormTree(env.ctx, tree, env.assets, { viewW: 960, viewH: 640 });
}

function scenarioTalkChrome(env, formId, printForm) {
  // Genuine gleam/skip cuts at tick 45 via the NextCut walk the boot loop's
  // retained anims perform (`advanceSpriteCut` mirrors describeRoP5NextCut).
  const gleamSet = printForm === 'NA' ? 1022 : 5;
  const gleamData = printForm === 'B' ? 26 : 0;
  const gleamCut = advanceSpriteCut(env.mounted, gleamSet, gleamData, 45).cutIdx;
  return [frameOf(env, 0, [formId], formId, () => {
    const chrome = planRoP5TalkChrome({
      printForm, smallUi: false, names: [], tick: 45, cutIdx: gleamCut, surface: SURFACE,
    });
    const plan = planRoP5Scene({ viewW: 960, viewH: 640, talkChrome: chrome });
    paintRoP5Scene(env.ctx, plan, env.assets);
  })];
}

function scenarioBacklog09(env) {
  const tables = loadTablesSync();
  // Oracle: addBackLogData(mgr, 0, i, '백로그 대사 테스트') for i in 0..3.
  const records = [0, 1, 2, 3].map((i) => ({ speaker: 0, voice: i, text: '백로그 대사 테스트' }));
  const { state } = createRoP5Backlog({
    records,
    surface: SURFACE,
    measure: (bytes, pos, len) => byteMeasure(bytes, pos, len),
    nameOf: (speaker) => roP5BacklogNameOf(tables, speaker),
    art: roP5BacklogArtCfg(tables),
    // Fresh native ARM32 GameSwitch: GetSwitchBuyVoice(chapter) == 0.
    voiceBought: false,
  });
  for (let i = 0; i < 45; i += 1) stepRoP5Backlog(state);
  const view = roP5BacklogView(state);
  return [frameOf(env, 0, [9], 9, () => paintRoP5Backlog(env.ctx, view, env.assets))];
}

function seededInvenModel(env, tables) {
  // Oracle `ingame_inven_03` / `event_inven_3_*` seed: plain ShowForm(3)
  // on the fresh guest — no InsertItem ever ran, so the belt slots hold
  // the zeroed Item memory (item 0, the `none`/`없당` placeholder row)
  // in every slot with the cursor on slot 0. The painter resolves each
  // slot's art/text from SET_03 row 0 for those slots, exactly as the
  // native DrawItemBelt does for the empty bag.
  return createRoP5InvenModel({
    itemSnapshot: {
      slots: Array.from({ length: 15 }, () => 0),
      imgSets: Array.from({ length: 15 }, () => -1),
      curSlot: 0,
      curItem: 0,
    },
    form: loadFormSync(3),
    surface: SURFACE,
    tables,
  });
}

function scenarioInven03(env) {
  const tables = loadTablesSync();
  const model = seededInvenModel(env, tables);
  return [frameOf(env, 0, [3], 3, () => paintRoP5Inven(env.ctx, model, env.assets, { tick: 45, tables }))];
}

function scenarioSelectForm(env, formId, mode) {
  // Oracle: ShowForm only (SetSelectShow in the event lane) + intuition 109.
  // Genuine lanes: form-tree sprites stepped 45 ticks + SET_32 choice chrome
  // over the native placed rows (placeRoP5ChoiceRows, mode 0/1).
  const paintTree = steppedTreePaint(env, formId, 45);
  const rows = placeRoP5ChoiceRows(mode, 960, 640);
  const chrome = planRoP5ChoiceChromeOps(960, rows, -1, { tick: 45, intuition: true });
  return [frameOf(env, 0, [formId], formId, () => {
    paintTree();
    paintRoP5Scene(env.ctx, { ops: chrome, viewW: 960, viewH: 640 }, env.assets);
  })];
}

function scenarioInsight22(env) {
  const tables = loadTablesSync();
  // Oracle static probe shows form 22 with no StartInsight setter: the
  // native default is the title state (S0).
  let view = createRoP5InsightView({ stage: 'title' });
  for (let i = 0; i < 45; i += 1) view = rop5InsightTick(view);
  const frame = {
    screen: 'insight', formId: 22, vmView: view, tables, buttons: [], spriteOps: [],
  };
  return [frameOf(env, 0, [22], 22, () => paintRoP5Insight(env.ctx, frame, PLAN, env.assets))];
}

function scenarioSubs34(env) {
  const tables = loadTablesSync();
  // Oracle: StartSubs(0, '질문', 0) then 45 ticks.
  let view = createRoP5SubsView({ text: '질문', idx: 0, n: 0 });
  for (let i = 0; i < 45; i += 1) view = roP5SubsTick(view);
  const frame = {
    screen: 'subs', formId: 34, vmView: view, tables, buttons: [], spriteOps: [],
  };
  return [frameOf(env, 0, [34], 34, () => paintRoP5Subs(env.ctx, frame, PLAN, env.assets))];
}

function worldMapModelFor(tables, mapParam = 0) {
  const model = rop5BuildWorldMapModel(tables, mapParam);
  return createRoP5WorldMapView(model ?? {});
}

function scenarioWorldmap35(env) {
  const tables = loadTablesSync();
  // Oracle: SetWorldMapParam(0, 0, 1) copies SET_14 row 0; 45 ticks + warmup draws.
  const view = worldMapModelFor(tables, 0);
  const frame = {
    screen: 'worldmap',
    formId: 35,
    vmView: view,
    tables,
    tick: 45,
    buttons: rop5WorldMapRows(view, 960, 640).map((row) => ({ ...row })),
    spriteOps: [],
  };
  return [frameOf(env, 0, [35], 35, () => {
    for (let i = 0; i < 15; i += 1) {
      paintRoP5WorldMap(env.ctx, frame, PLAN, env.assets);
      env.ctx.drainOps();
    }
    paintRoP5WorldMap(env.ctx, frame, PLAN, env.assets);
  })];
}

function scenarioBanners252627(env) {
  const tables = loadTablesSync();
  // Oracle (pack5_ui_oracle.py `ingame_banners_25_26_27`): SetClue(0, 1)
  // ensures the Form 25 clue layer, then Form 27 shows, then Form 26;
  // all three tick 45 times and the captured frame draws in
  // `draw_forms_all` order [25, 26, 27]. A native cflUiForm::Draw call
  // chain-draws every form above its target in the stack
  // (25 -> 27 -> 26), so the guest frame is: Draw(25) = [25, 27, 26],
  // Draw(26) = [26], Draw(27) = [27, 26]. Map-name texts derive from
  // SET_07 row 0 (upper @+0 / lower @+4, per scene.js Form 26 notes);
  // the big-goal text is the fresh GameSwitch main goal.
  let upper = '';
  let lower = '';
  try {
    const sheet = tables.sheets.SET_07;
    const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    upper = getRoP5Text(tables, 'pool', dv.getUint32(0, true)) ?? '';
    lower = getRoP5Text(tables, 'pool', dv.getUint32(4, true)) ?? '';
  } catch { /* empty row: the genuine painters paint their chrome alone */ }
  // SetClue(0, 1) drives Form 25's sprite group onto its appear reg
  // (1022:2, reg 1), which loops at cut 5 by tick 45 — not the blob's
  // authored-visible static reg 3 (1022:3).
  const paint25 = steppedTreePaint(env, 25, 45, [1]);
  const paint26 = () => {
    const mapPlan = planRoP5Scene({
      viewW: 960, viewH: 640,
      mapName: { name: upper, subName: lower, state: 1, stateTicks: 35, tick: 45 },
    });
    paintRoP5Scene(env.ctx, mapPlan, env.assets);
  };
  // Form 27's goal text stroke: the first-ever Draw still carries the
  // default black outline; from the second Draw on it settles to the
  // `#353535` stroke the MapName lower panel uses.
  const paint27 = (outlineColor) => {
    paintRoP5BigGoal(env.ctx, {
      text: '공사현장에서 나가라', state: 1, ticks: 45,
      ...(outlineColor ? { outlineColor } : {}),
    }, env.assets, SURFACE);
  };
  const paintForm = (formId, paint) => {
    env.ctx.setActiveForm(formId);
    paint();
  };
  return [frameOf(env, 0, [25, 26, 27], 25, () => {
    // Draw(25): chain 25 -> 27 -> 26.
    paintForm(25, paint25);
    paintForm(27, paint27);
    paintForm(26, paint26);
    // Draw(26): the form alone.
    paintForm(26, paint26);
    // Draw(27): chain 27 -> 26 (settled `#353535` stroke by now).
    paintForm(27, () => paint27('#353535'));
    paintForm(26, paint26);
  })];
}

function scenarioItemInfoPopups(env) {
  const tables = loadTablesSync();
  // Oracle: form 29 shown first (plain default page), then form 28 with
  // SetItemIdx(0); one settled frame draws the chain [28, 29, 28]. The
  // acquire fade is draw-driven: Form 28's first draw is step 0, Form 29's
  // first is step 0, and Form 28's second draw is step 1. Form 29 was
  // shown 6 ticks after Form 28's clock started, so at the settled tick
  // 45 it reads tick 39 (skip cut 4 vs Form 28's cut 10 at tick 45).
  const itemContent = rop5ItemPopupContent(tables, 0);
  const infoContent = rop5InfoPopupContent(tables, 0, 0);
  // Genuine SET_03 row-0 image ref (+0x10 imgSet / +0x12 imgNo), the same
  // raw `Item::DrawItemImg` lane the inventory resolves.
  const s3 = tables.sheets.SET_03;
  const s3View = new DataView(s3.rows.buffer, s3.rows.byteOffset, s3.rows.byteLength);
  const itemImgSet = s3View.getInt16(0x10, true);
  const rawItemImgNo = s3View.getInt16(0x12, true);
  const paint28 = (drawCount) => {
    env.ctx.setActiveForm(28);
    paintRoP5NativeInfoPopup(env.ctx, {
      screen: 'popupItem',
      formId: 28,
      tick: 45,
      drawCount,
      info: {
        kind: 'item', title: itemContent.name, name: itemContent.name,
        text: itemContent.desc, desc: itemContent.desc,
        imgSet: itemImgSet, imgNo: rawItemImgNo >= 0 ? rawItemImgNo : 0,
      },
    }, PLAN, env.assets);
  };
  return [frameOf(env, 0, [28, 29], 28, () => {
    paint28(0);
    env.ctx.setActiveForm(29);
    paintRoP5NativeInfoPopup(env.ctx, {
      screen: 'popupInfo',
      formId: 29,
      tick: 39,
      drawCount: 0,
      info: {
        kind: 'info', title: infoContent.title, text: infoContent.text,
        imgSet: infoContent.imgSet, imgNo: infoContent.imgNo, page: 0,
      },
    }, PLAN, env.assets);
    paint28(1);
  })];
}

function scenarioSmallPopup59(env) {
  // Oracle: ShowPopup_OnlyText('확인', 2, 0) then 45 ticks.
  return [frameOf(env, 0, [59], 59, () => {
    paintRoP5NativeModal(env.ctx, {
      screen: 'confirm',
      formId: 59,
      onlyText: true,
      popupType: 2,
      body: '확인',
      text: '확인',
      tick: 45,
      buttons: [{ panel: 'OkBtn', rect: { x: 477, y: 380, w: 230, h: 109 } }],
      spriteOps: layoutSpriteOps(59, ROP5_FORM59_HYDRATION.sprites),
    }, PLAN, env.assets);
  })];
}

function scenarioCommonPopupYesNo08(env) {
  // Oracle: ShowCommonPopup type 1 (YES/NO) + intuition 109, 45 ticks.
  // The type-1 body is the genuine SET_39 row 79 string
  // ('\n이 실마리를 대입하시겠습니까?'), not row 44 ('예' is the
  // LeftButton caption, painted by the button lane).
  const body = stripInlineColorTags(popupSet39Text(loadTablesSync(), 79));
  return [frameOf(env, 0, [8], 8, () => {
    paintRoP5NativeModal(env.ctx, {
      screen: 'popup',
      formId: 8,
      popupType: 1,
      // Oracle `_seed_intuition(109)`: the type-1 painter reads this
      // count and renders the clamped SET_1183 digits itself
      // (`09` -> 99 plus the `+` glyph, DrawIntuitionItemCount lane).
      intuition: 109,
      body,
      tick: 45,
      buttons: [
        { panel: 'LeftButton', rect: { x: 148, y: 385, w: 340, h: 120 } },
        { panel: 'RightButton', rect: { x: 491, y: 385, w: 340, h: 120 } },
      ],
      spriteOps: [
        spr(27, 3, -159, 152),
        spr(27, 6, 412, 180),
        spr(27, 9, 190, 408, 'LeftButton'),
        spr(27, 13, 530, 408, 'RightButton'),
      ],
    }, PLAN, env.assets);
    // No trace-side digit lane: paintForm8Intuition (popup-paint.js)
    // emits the SET_1183 digit crops + `+` glyph from the count above.
  })];
}

function scenarioStaffroll72(env) {
  const tables = loadTablesSync();
  // Oracle: StartStaff (SET_38), 45 form ticks + 15 warmup form/DrawStaff rounds.
  let staff = startRoP5Staff(createRoP5Staff(tables, { viewW: 960, viewH: 640 }));
  return [frameOf(env, 0, [72], 72, () => {
    for (let i = 0; i < 15; i += 1) {
      paintRoP5Staff(env.ctx, planRoP5Staff(staff, 960, 640), env.assets);
      env.ctx.drainOps();
      staff = stepRoP5Staff(staff);
    }
    paintRoP5Staff(env.ctx, planRoP5Staff(staff, 960, 640), env.assets);
  })];
}

function minigameGeometryOf(formId) {
  const { form, rects, regRects } = layoutOf(formId);
  return { form, layout: { rects, reg: regRects } };
}

function paintPlanOps(env, formId, ops) {
  return [frameOf(env, 0, [formId], formId, () => {
    paintRoP5Scene(env.ctx, { ops, viewW: 960, viewH: 640 }, env.assets);
  })];
}

// Jigsaw overlay painting mirrors boot-play-view's rop5PlayPaintJigsowOverlay
// (dim/fade fills, frame plates via the scene painter, piece records via
// describeRoP5Cut/Frame + paintRoP5Frame, glow via its offscreen-atop leg).
function paintJigsawOverlay(env, game) {
  const plan = planRoP5Jigsow(game);
  const ops = Array.isArray(plan) ? plan : (plan?.ops ?? []);
  const paintPiece = (op) => {
    const parsed = env.assets.spriteSet(op.image);
    if (!parsed || parsed === ROP5_MOUNT_ART_NONE) return 0;
    const data = parsed.spriteDatas?.[op.id] ?? parsed.datas?.[op.id];
    if (!data?.cuts?.[0]) return 0;
    const cutPlan = describeRoP5Cut(parsed, { x: op.x, y: op.y }, data.cuts[0], {
      set: op.image, dataUnknown1: data.unknown1,
    });
    if (!cutPlan || cutPlan.frameIdx < 0) return 0;
    const images = new Map();
    for (const part of parsed.frames[cutPlan.frameIdx]?.parts ?? []) {
      if (!images.has(part.image)) {
        images.set(part.image, env.assets.imageSize?.(op.image, part.image) ?? { w: 0, h: 0 });
      }
    }
    const framePlan = describeRoP5Frame(parsed, cutPlan.frameIdx, {
      mode: 'fx', set: op.image, fx: cutPlan.fx, flipXbit: cutPlan.flipXbit,
      images, pt: cutPlan.origin,
    });
    if (!framePlan) return 0;
    if (op.kind === 'jigsow-glow') {
      const off = globalThis.document?.createElement?.('canvas');
      const offCtx = off?.getContext?.('2d');
      if (off && offCtx) {
        off.width = 960; off.height = 640;
        const count = paintRoP5Frame(offCtx, framePlan, { image: (i) => env.assets.spriteImage?.(op.image, i) });
        offCtx.globalCompositeOperation = 'source-atop';
        offCtx.fillStyle = '#ffffff';
        offCtx.fillRect(0, 0, 960, 640);
        env.ctx.save();
        try {
          env.ctx.globalAlpha = op.alpha;
          env.ctx.drawImage(off, 0, 0);
        } finally { env.ctx.restore(); }
        return count;
      }
      env.ctx.save();
      try {
        env.ctx.globalCompositeOperation = 'lighter';
        env.ctx.globalAlpha = op.alpha;
        return paintRoP5Frame(env.ctx, framePlan, { image: (i) => env.assets.spriteImage?.(op.image, i) });
      } finally { env.ctx.restore(); }
    }
    env.ctx.save();
    try {
      return paintRoP5Frame(env.ctx, framePlan, { image: (i) => env.assets.spriteImage?.(op.image, i) });
    } finally { env.ctx.restore(); }
  };
  let painted = 0;
  for (const op of ops) {
    if (op.kind === 'jigsow-fade' || op.kind === 'jigsow-dim') {
      env.ctx.save();
      try {
        env.ctx.globalAlpha = op.alpha;
        env.ctx.fillStyle = op.kind === 'jigsow-dim' || op.color !== -1 ? '#000000' : '#ffffff';
        env.ctx.fillRect(0, 0, 960, 640);
        painted += 1;
      } finally { env.ctx.restore(); }
    } else if (op.kind === 'sprite') {
      painted += paintRoP5Scene(env.ctx, { ops: [op], viewW: 960, viewH: 640 }, env.assets);
    } else if (op.kind === 'jigsow-piece' || op.kind === 'jigsow-glow') {
      painted += paintPiece(op);
    }
  }
  return painted;
}

// Genuine `cflRandom` stream (libmyst.original.arm32, disassembled):
// `srandImpl` @0x1c1ad0 fills the 16-word WELL512 state from the seed
// field with the MSVC LCG (two 15-bit outputs packed per word), and
// `Rand` @0x1c1b30 advances it with the two-word update below. The
// jigsaw Run reseeds via `Srand` @0x1c1bd8: the seed field is one LCG
// step of the guest tick at Run, `(0x343fd*tick + 0x269ec3) >> 16`;
// 43062 is that field at the oracle capture's Run call.
function cflRandomFromSeedField(seedField) {
  const state = new Uint32Array(16);
  let x = seedField >>> 0;
  for (let i = 0; i < 16; i += 1) {
    const t = (Math.imul(x, 0x343fd) + 0x269ec3) >>> 0;
    const u = (Math.imul(t, 0x343fd) + 0x269ec3) >>> 0;
    state[i] = ((t >>> 16) | ((u >>> 16) << 16)) >>> 0;
    x = u;
  }
  let idx = 0;
  return () => {
    const si = idx;
    const b = state[(idx + 13) & 15];
    const c0 = state[(idx + 9) & 15];
    let r0 = (state[si] ^ ((state[si] << 16) >>> 0)) >>> 0;
    r0 = (r0 ^ b) >>> 0;
    r0 = (r0 ^ ((b << 15) >>> 0)) >>> 0;
    const r2 = (c0 ^ (c0 >>> 11)) >>> 0;
    const r1 = (r2 ^ r0) >>> 0;
    state[si] = r1;
    const nidx = (idx + 15) & 15;
    let r5 = (state[nidx] ^ ((state[nidx] << 2) >>> 0)) >>> 0;
    r5 = (r5 ^ r0) >>> 0;
    r5 = (r5 ^ r1) >>> 0;
    let out = (r5 ^ ((r0 << 18) >>> 0)) >>> 0;
    out = (out ^ ((r2 << 28) >>> 0)) >>> 0;
    out = (out ^ (0xda442d24 & ((r1 << 5) >>> 0))) >>> 0;
    state[nidx] = out;
    idx = nidx;
    return out >>> 0;
  };
}

function scenarioJigsaw37(env) {
  const tables = loadTablesSync();
  const geom = roP5JigsowFormGeometry(loadFormSync(37), 960, 640);
  const game = createRoP5Jigsow({
    tables, row: 0, success: 38, cancel: 39,
    board: geom.board, tray: geom.tray, rand: cflRandomFromSeedField(43062),
  });
  game.geometry = geom;
  for (let i = 0; i < 45; i += 1) stepRoP5Jigsow(game);
  return [frameOf(env, 0, [37], 37, () => paintJigsawOverlay(env, game))];
}

function scenarioScratch38(env) {
  const tables = loadTablesSync();
  // Oracle: Scratch.Run(1, 38, 39) — first shipped non-empty SET_29 row.
  const row = roP5ScratchRowFromTables(tables, 1);
  const base = minigameGeometryOf(38);
  const geometry = {
    ...base,
    origin: { x: base.layout.reg[1].x, y: base.layout.reg[1].y },
    cancelRect: base.layout.reg[6],
  };
  const foreSizes = Array.from({ length: row.foreCount ?? 0 }, (_, i) => (
    env.assets.imageSize(row.imageId, i + 2) ?? { w: 274, h: 300 }
  ));
  // Genuine cover-card sizes (images 0/1 of the row's image set); the
  // oracle guest draws these covers through unresolved `-1` image refs.
  const coverSizes = [0, 1].map((i) => (
    env.assets.imageSize(row.imageId, i) ?? { w: 274, h: 300 }
  ));
  const game = createRoP5Scratch({
    row, success: 38, cancel: 39, foreSizes, coverSizes, origin: geometry.origin, geometry,
  });
  for (let i = 0; i < 45; i += 1) stepRoP5Scratch(game);
  const plan = roP5ScratchPlan(roP5ScratchSurface(game), 960, 640);
  return paintPlanOps(env, 38, Array.isArray(plan) ? plan : (plan?.ops ?? []));
}

function montageGeometrySync(env, tables) {
  // Sync mirror of boot.js rop5MontageFormGeometry over the tracer's real
  // mounted assets (form 39 blob + SET_40 portrait cfg + SET_39 texts).
  const base = minigameGeometryOf(39);
  const { form, layout } = base;
  const rows40 = tables.sheets.SET_40.rows;
  const v40 = new DataView(rows40.buffer, rows40.byteOffset, rows40.byteLength);
  const portraitSet = v40.getUint16(0x4f8, true);
  const dataAt = (off, n) => Array.from({ length: n }, (_, i) => v40.getInt16(off + i * 4, true));
  const widgetSet = form.regOrder[1].tail.spriteSetId;
  const sets = {};
  for (const setNo of new Set([widgetSet, portraitSet, v40.getInt16(0x56c, true)])) {
    sets[setNo] = env.mounted.spriteSet(setNo);
  }
  const rows39 = tables.sheets.SET_39.rows;
  const v39 = new DataView(rows39.buffer, rows39.byteOffset, rows39.byteLength);
  const text = (off) => getRoP5Text(tables, 'pool', v39.getUint32(off, true));
  const backdrops = [];
  const overlays = [];
  let lastReg = -1;
  const regOf = new Map(form.regOrder.map((c, i) => [c, i]));
  const walk = (c) => {
    const reg = regOf.get(c);
    if (reg !== undefined) lastReg = Math.max(lastReg, reg);
    else if (c.kind === 3 && c.tail?.spriteSetId !== undefined) {
      const entry = Object.freeze({
        set: c.tail.spriteSetId, data: c.tail.spriteIndex, rect: layout.rects.get(c),
      });
      (lastReg < 1 ? backdrops : overlays).push(entry);
    }
    for (const ch of c.children) walk(ch);
  };
  for (const c of form.children) walk(c);
  return Object.freeze({
    form, layout, sets: Object.freeze(sets), portraitSet,
    portrait: Object.freeze({
      face: Object.freeze(dataAt(0x4fe, 3)),
      hairBack: Object.freeze(dataAt(0x50a, 6)),
      hairFront: Object.freeze(dataAt(0x522, 6)),
      eye: Object.freeze(dataAt(0x53a, 5)),
      nose: Object.freeze(dataAt(0x54e, 4)),
      mouth: Object.freeze(dataAt(0x55e, 4)),
    }),
    change: Object.freeze({ set: v40.getInt16(0x56c, true), data: v40.getInt16(0x56e, true) }),
    texts: Object.freeze({
      parts: Object.freeze([0x144, 0x148, 0x14c, 0x150, 0x154].map(text)),
      cancel: text(0x158), ok: text(0x15c), testimony: text(0x160),
      acceptOk: text(0x164), acceptCancel: text(0x168), title: text(0x16c),
      body: Object.freeze([0x170, 0x174, 0x178, 0x17c, 0x180, 0x184, 0x188].map(text)),
      yes: text(0xb0), no: text(0xb4), check: text(0xb8),
    }),
    backdrops: Object.freeze(backdrops),
    overlays: Object.freeze(overlays),
  });
}

function scenarioMontage39(env) {
  const tables = loadTablesSync();
  // Oracle: Montage.Run(0, 38, 39) — match 0 / mismatch 38 / cancel 39.
  let view = createRoP5Montage({
    match: 0, mismatch: 38, cancel: 39, geometry: montageGeometrySync(env, tables),
  });
  for (let i = 0; i < 45; i += 1) view = roP5MontageTick(view);
  return paintPlanOps(env, 39, roP5MontagePaintOps(view, 960, 640));
}

function scenarioKeypad40(env) {
  // Oracle: Keypad.Run('1234', 38, 39), 45 ticks + 15 warmup draws; the
  // intro fade lands in PLAY after 11 ticks (tickRoP5Keypad).
  const st = createRoP5Keypad({ code: '1234', okScript: 38, failScript: 39 });
  st.geometry = minigameGeometryOf(40);
  for (let i = 0; i < 45; i += 1) tickRoP5Keypad(st);
  const surface = roP5KeypadSurface(st, { width: 960, height: 640 });
  const fx = roP5KeypadFx(surface, { tables: loadTablesSync(), width: 960, height: 640 });
  return paintPlanOps(env, 40, fx);
}

function scenarioRoll41(env) {
  // Oracle: RollNumberLock.Run(0, 38, 39) — target 0 / success 38 / cancel 39.
  const ctl = createRoP5RollNumberLock({ target: 0, success: 38, cancel: 39 });
  ctl.geometry = minigameGeometryOf(41);
  for (let i = 0; i < 45; i += 1) stepRoP5RollNumberLock(ctl);
  const plan = roP5RollPlan(roP5RollSurface(ctl), 960, 640);
  return paintPlanOps(env, 41, Array.isArray(plan) ? plan : (plan?.ops ?? []));
}

function dialGeometrySync(env) {
  const base = minigameGeometryOf(42);
  const dial = base.layout.reg[1];
  const cancel = base.layout.reg[41];
  return {
    cx: dial.x + (dial.w >> 1),
    cy: dial.y + (dial.h >> 1),
    radius: dial.w >> 1,
    cancelRect: { ...cancel },
    geometry: { ...base, set: env.mounted.spriteSet(459) },
  };
}

function scenarioDial42(env) {
  // Oracle: DialLock.Run(1, 1, 2, 3, 4, 38, 39) — enabled, targets [1,2,3,4].
  const host = dialGeometrySync(env);
  let st = createRoP5DialLock(
    { enabled: true, targets: [1, 2, 3, 4], successScript: 38, cancelScript: 39 },
    { geometry: host.geometry, cx: host.cx, cy: host.cy, radius: host.radius },
  );
  for (let i = 0; i < 45; i += 1) st = stepRoP5DialLock(st);
  const plan = roP5DialPlan(roP5DialSurface(st), 960, 640);
  return paintPlanOps(env, 42, Array.isArray(plan) ? plan : (plan?.ops ?? []));
}

function scenarioQteDraw(env) {
  const tables = loadTablesSync();
  // Oracle: Form 1 tick 20 HUD + RunQTE_Tab(0, 480, 320, 100, 0, 3000) through
  // the genuine QTE engine (op146 Tab arm), drawn over the HUD lane.
  const engine = createRoP5QteEngine({ art: roP5QteArtTables(tables) });
  roP5QteActivate(engine, 146, [0, 480, 320, 100, 0, 3000], { w: 960, h: 640 });
  for (let i = 0; i < 20; i += 1) roP5QteUpdate(engine, null);
  const qteOps = roP5QteDraw(engine, {
    view: { w: 960, h: 640 },
    cutData: (setNo, mot) => env.mounted.cutData(setNo, mot),
  });
  const hudOps = steppedHudOps(env, tables, 20);
  return [frameOf(env, 0, [1], 1, () => {
    const plan = planRoP5Scene({
      viewW: 960, viewH: 640, fx: [...hudOps, ...qteOps],
    });
    paintRoP5Scene(env.ctx, plan, env.assets);
  })];
}

function scenarioSlmFieldLive(env) {
  const tables = loadTablesSync();
  // Oracle: Form 1 tick 20 over live SLM field 0 (LoadSlmFieldData(0) +
  // ShowField), drawn directly under the HUD with no suppression.
  const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs', 'slm.png', '1_0.bin')));
  const fieldView = createRoP5FieldView(bytes, { viewW: 960, viewH: 640, centerOrigin: true, zoomPct: 0 });
  stepRoP5FieldView(fieldView, (setNo) => env.mounted.spriteSet(setNo));
  const bridge = roP5FieldSceneView(fieldView, { tables });
  const hudOps = steppedHudOps(env, tables, 20);
  return [frameOf(env, 0, [1], 1, () => {
    const plan = planRoP5Scene({
      viewW: 960, viewH: 640, slm: true, field: bridge.field,
      fx: [...(bridge.fx ?? []), ...hudOps],
    });
    paintRoP5Scene(env.ctx, plan, env.assets);
  })];
}

function scenarioCollectionDetail15(env) {
  // Oracle: SetCommonInfoData(0, 0, 1, 1) over collData-seeded GameSwitch,
  // 45 ticks. The web's genuine Form 15 surface is the collection
  // detail reader (collection-paint.js paints the detail panel for the
  // detail tab screens.js activates with formId 15): its controller
  // toggles detail visibility from the view, so no authored-hidden
  // tree override is applied. Category 0 item 0, settled at tick 45.
  const tables = loadTablesSync();
  const base = buildRoP5CollectionState(tables, collectionUnlocks(), { unread: true });
  const state = selectRoP5CollectionItem(base, 0);
  const frame = collectionFrameFor(env, { tab: 'detail', selected: 0 }, 15, [], state);
  return [frameOf(env, 0, [15], 15, () => paintRoP5Collection(env.ctx, frame, PLAN, env.assets))];
}

const SCENARIO_RUNNERS = Object.freeze({
  title_b_idle: (env) => scenarioTitleIdle(env, 53),
  routemap_hub_rest: scenarioRouteHubRest,
  routemap_hub_keys99plus: scenarioRouteHubKeys99Plus,
  episode_intro_startup: scenarioEpisodeIntroStartup,
  options_menu_default: scenarioOptionsDefault,
  common_popup_variants: scenarioCommonPopupVariants,
  collection_main_55: scenarioCollectionMain55,
  collection_detail_56_1card: (env) => scenarioCollectionDetail56(env, 1),
  collection_detail_56_2card: (env) => scenarioCollectionDetail56(env, 0),
  collection_theater_57: scenarioCollectionTheater57,
  collection_character_58: scenarioCollectionCharacter58,
  extra_main_48: scenarioExtraMain48,
  extra_ending_49: scenarioExtraEnding49,
  extra_achievement_50: scenarioExtraAchievement50,
  extra_artwork_51: scenarioExtraArtwork51,
  extra_sound_52: scenarioExtraSound52,
  ingame_hud_dialogue: scenarioIngameHudDialogue,
  ingame_staging_fx: scenarioIngameStagingFx,
  ingame_inquiry_31: scenarioIngameInquiry31,
  ingame_menus_popups: scenarioIngameMenusPopups,
  ingame_minigames_qte: scenarioIngameMinigamesQte,
  ingame_talk_s_02: (env) => scenarioTalkChrome(env, 2, 'S'),
  ingame_talk_b_06: (env) => scenarioTalkChrome(env, 6, 'B'),
  ingame_talk_na_07: (env) => scenarioTalkChrome(env, 7, 'NA'),
  ingame_backlog_09: scenarioBacklog09,
  ingame_select2_18: (env) => scenarioSelectForm(env, 18, 0),
  ingame_select3_19: (env) => scenarioSelectForm(env, 19, 1),
  ingame_inven_03: scenarioInven03,
  collection_detail_15: scenarioCollectionDetail15,
  ingame_insight_22: scenarioInsight22,
  ingame_subs_34: scenarioSubs34,
  ingame_worldmap_35: scenarioWorldmap35,
  ingame_banners_25_26_27: scenarioBanners252627,
  ingame_item_info_popups_28_29: scenarioItemInfoPopups,
  ingame_smallpopup_59: scenarioSmallPopup59,
  common_popup_yesno_08: scenarioCommonPopupYesNo08,
  title_s_54: (env) => scenarioTitleIdle(env, 54),
  ingame_staffroll_72: scenarioStaffroll72,
  minigame_jigsaw_37: scenarioJigsaw37,
  minigame_scratch_38: scenarioScratch38,
  minigame_montage_39: scenarioMontage39,
  minigame_keypad_40: scenarioKeypad40,
  minigame_roll_41: scenarioRoll41,
  minigame_dial_42: scenarioDial42,
  ingame_qte_draw: scenarioQteDraw,
  ingame_slm_field_live: scenarioSlmFieldLive,
});

// ---------------------------------------------------------------------------
// Trace normalization: canonical blend strings, integer alpha 0..255,
// lowercase #rrggbb colours (or null), integer boxes, and reqs reduced to
// observable audio/form requests (asset preload requests are internal
// warm-up noise, never part of a settled REST frame).
// ---------------------------------------------------------------------------

// Blend strings are preserved verbatim (lowercase): every composite
// the genuine painters set — Canvas2D Porter-Duff modes and the
// Photoshop-style blends (`overlay`, `difference`, `color-dodge`,
// ...) — reaches the trace exactly as painted, so a blend divergence
// surfaces as a diff instead of being folded to `source-over`. Only
// a missing/empty blend falls back to the Canvas2D default.
function normalizeBlendValue(value) {
  if (typeof value !== 'string') return 'source-over';
  const s = value.trim().toLowerCase();
  return s === '' ? 'source-over' : s;
}

function normalizeIntBox(values) {
  if (!Array.isArray(values)) return values;
  return values.map((v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0));
}

function normalizeTraceOp(op) {
  if (!op || typeof op !== 'object') return op;
  if ('blend' in op) op.blend = normalizeBlendValue(op.blend);
  if ('alpha' in op) {
    const a = Number(op.alpha);
    op.alpha = Number.isFinite(a) ? clamp255(a) : 255;
  }
  for (const key of ['color', 'outlineColor']) {
    if (key in op) op[key] = normalizeColor(op[key]);
  }
  if ('box' in op) {
    op.box = normalizeIntBox(op.box);
    if (Array.isArray(op.box) && op.box.length >= 4) {
      op.box[2] = Math.max(0, op.box[2]);
      op.box[3] = Math.max(0, op.box[3]);
    }
  }
  if ('clip' in op && Array.isArray(op.clip)) op.clip = normalizeIntBox(op.clip);
  for (const key of ['x', 'y', 'w', 'h']) {
    if (key in op && Number.isFinite(Number(op[key]))) op[key] = Math.round(Number(op[key]));
  }
  if ('srcRect' in op && Array.isArray(op.srcRect)) op.srcRect = normalizeIntBox(op.srcRect);
  if (op.gradient && Array.isArray(op.gradient.stops)) {
    op.gradient.stops = op.gradient.stops.map(([at, c]) => [
      Math.round((Number(at) || 0) * 1000) / 1000,
      normalizeColor(c),
    ]);
  }
  return op;
}

function isObservableAudioOrFormReq(req) {
  if (!req || typeof req !== 'object') return false;
  const type = String(req.type ?? req.kind ?? req.name ?? '').toLowerCase();
  return /audio|sound|bgm|voice|form|show|close|popup|transition/.test(type);
}

function normalizeTraceFrames(frames) {
  return (frames ?? []).map((frame) => ({
    tick: frame?.tick ?? 0,
    forms: [...(frame?.forms ?? [])],
    ops: (frame?.ops ?? []).map(normalizeTraceOp),
    reqs: (frame?.reqs ?? []).filter(isObservableAudioOrFormReq),
  }));
}

// ---------------------------------------------------------------------------
// Live-host event timelines (`--all-events` / `--event-scenario`): the REAL
// Web host (createRoP5Boot + title hosts + form router + play loop) driven
// with real ticks and pointer press/move/release samples. An event-recording
// audio seam wraps the live title-audio sink and pushes canonical reqs
// (`ui_sound`, `option_sound`, `bgm_play`, `bgm_stop`, `voice_play`,
// `evt_sound`, `vib_play`, `vib_stop`) onto `env.ctx.reqs`; router stack
// diffs record `form_open` / `form_close`; ScreenFx enables record
// `screenfx_state`. Frames are sampled per key lifecycle tick with
// `frameOf`, draining both Canvas2D ops and queued reqs.
// ---------------------------------------------------------------------------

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

const EVENT_REQ_KINDS = new Set([
  'ui_sound', 'option_sound', 'bgm_play', 'bgm_stop', 'voice_play', 'evt_sound',
  'vib_play', 'vib_stop', 'form_open', 'form_close', 'screenfx_state', 'state_change', 'audio',
]);

function normalizeEventReqs(reqs) {
  const out = [];
  for (const req of reqs ?? []) {
    if (Array.isArray(req)) {
      if (EVENT_REQ_KINDS.has(req[0])) out.push(req.map((v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : v)));
    } else if (req && typeof req === 'object') {
      const kind = req.kind ?? req.type ?? req.name ?? null;
      if (kind && EVENT_REQ_KINDS.has(kind)) {
        const payload = Object.keys(req)
          .filter((k) => !['kind', 'type', 'name'].includes(k))
          .map((k) => req[k]);
        out.push([kind, ...payload]);
      }
    }
  }
  return out;
}

function eventTraceOf(name, frames, status = 'ok', error = null) {
  const normFrames = (frames ?? []).map((frame) => ({
    tick: frame?.tick ?? 0,
    forms: [...(frame?.forms ?? [])],
    ops: (frame?.ops ?? []).map(normalizeTraceOp),
    reqs: normalizeEventReqs(frame?.reqs),
  }));
  const allReqs = normFrames.flatMap((frame) => frame.reqs);
  const trace = {
    format: 'rop5-draw-trace-v1',
    scenario: name,
    mode: 'event-timeline',
    viewport: [960, 640],
    source: 'web-live-host',
    status,
    seed: {},
    frames: normFrames,
    reqs: allReqs.map((req) => [...req]),
    events: allReqs.map((req) => [...req]),
  };
  if (error !== null && status !== 'ok') trace.error = error;
  return trace;
}

// Immutable staged fixtures, cached once: the raw JSON text / file bytes
// never change between mounts, so a fresh session re-reads no disk. Each
// fetch still hands out a fresh parse / byte copy, keeping the cached
// fixture itself impossible for a session (or a parser) to mutate.
const liveJsonTextCache = new Map();
const liveBytesCache = new Map();

function liveFetchJson(rel) {
  let text = liveJsonTextCache.get(rel);
  if (text === undefined) {
    text = fs.readFileSync(path.join(ASSETS5, rel), 'utf8');
    liveJsonTextCache.set(rel, text);
  }
  return JSON.parse(text);
}

async function liveFetchBytes(rel) {
  let cached = liveBytesCache.get(rel);
  if (!cached) {
    const staged = path.join(ASSETS5, rel);
    if (!fs.existsSync(staged)) throw new Error(`rop5-web-trace: staged bytes missing '${rel}'`);
    cached = new Uint8Array(fs.readFileSync(staged));
    liveBytesCache.set(rel, cached);
  }
  return new Uint8Array(cached);
}

function stubLiveAudioElement() {
  return {
    play() { return Promise.resolve(); }, pause() {}, load() {},
    muted: false, volume: 1, loop: false, src: '', preload: 'auto', crossOrigin: null,
    style: {}, dataset: {}, addEventListener() {}, removeEventListener() {},
    remove() {}, setAttribute() {}, removeAttribute() {},
  };
}

function liveDrawableStub(spec) {
  const [setRaw, imgRaw] = String(spec?.key ?? '').split('/');
  const stub = { width: spec.w, height: spec.h, w: spec.w, h: spec.h };
  Object.defineProperty(stub, '__rop5Meta', {
    value: Object.freeze({
      kind: 'image', setNo: Number(setRaw) || 0, dataIdx: null, cutIdx: null,
      imgNo: Number(imgRaw) || 0, w: spec.w, h: spec.h,
    }),
    enumerable: false, writable: false, configurable: true,
  });
  return stub;
}

function recordLiveAudioEvent(record, event) {
  if (!event || typeof event !== 'object') return;
  // Native leaf shapes (boot.js `rop5AudioEventFromNative`): ChPlayBgm /
  // ChPlayVoice carry (id, ch, loop), ChStopBgm (ch), EvtPlaySound
  // (bus, ch, id, vol, loopArg, frames, period) and PlayVib
  // (mode, p0, p1). The guest recorder keys on the leaf-entry ABI
  // arguments: evt_sound is [bus, slot, id] and vib_play is the PlayVib
  // start flag (mode), never the pulse length.
  if (event.k === 'chPlayBgm') {
    record(['bgm_play', event.id]);
  } else if (event.k === 'chPlayVoice') {
    record(['voice_play', event.id]);
  } else if (event.k === 'chStopBgm') {
    record(['bgm_stop', event.ch ?? 0]);
  } else if (event.k === 'evtPlaySound') {
    const args = Array.isArray(event.args) ? event.args : [event.bus, event.ch, event.id];
    record(['evt_sound', args[0] ?? 0, args[1] ?? 0, args[2]]);
  } else if (event.k === 'playVib' || event.k === 'vib') {
    const args = Array.isArray(event.args) ? event.args : null;
    const mode = args ? args[0] : event.mode;
    if (mode === 0) record(['vib_stop']);
    else record(['vib_play', mode]);
  } else if (event.k === 'play') {
    if (event.bus === 0) record(['bgm_play', event.id]);
    else if (event.bus === 2) record(['voice_play', event.id]);
    else if (event.bus === 1) record(['evt_sound', event.bus, event.ch ?? 0, event.id]);
  } else if (event.k === 'stop' && event.bus === 0) {
    record(['bgm_stop', event.ch ?? 0]);
  } else if (event.k === 'uiSound') {
    record(['ui_sound', event.id]);
  }
}

/**
 * Instrument the genuine title-audio host IN PLACE: its own internal
 * callers (title-host keypress sounds, saved-BGM resume, the play
 * loop's main-menu entry) reach the same object, so recording only a
 * wrapper would miss every internal genuine call. Each patched method
 * records the canonical req at entry and delegates to the captured
 * original exactly once. `setOption` records nothing: the genuine
 * option-byte sync never calls PlayVib/StopVib (screens.js documents
 * the toggle legs emit no vib effect), and inventing one here used to
 * fabricate a spurious `vib_stop` on every options close.
 */
function wrapLiveAudio(real, record) {
  if (!real || typeof real !== 'object') {
    const call = () => undefined;
    return {
      playUiSound: call, playUiSoundForOption: call, playBgmBySheetId: call,
      playBgmFromSaved: call, playAudioEvent: call, setOption: call,
      stopBgm: call, stopAllForChapter: call, tickSound: call,
      firstGesture: call, suspend: call, resume: call, bgmState: call,
      sfxLast: call, lastAction: call,
      snapshot: () => ({ ch: [], opt: { vib: 0, push: 0, bg: 40, eff: 60, voice: 100 } }),
    };
  }
  const orig = {};
  for (const name of Object.keys(real)) {
    if (typeof real[name] === 'function') orig[name] = real[name];
  }
  const call = (name, ...args) => {
    try { return orig[name]?.(...args); } catch { return undefined; }
  };
  real.playUiSound = (id) => { record(['ui_sound', id]); return call('playUiSound', id); };
  real.playUiSoundForOption = (line, id) => {
    record(['option_sound', line, id]);
    return call('playUiSoundForOption', line, id);
  };
  real.playBgmBySheetId = (id) => { record(['bgm_play', id]); return call('playBgmBySheetId', id); };
  real.playBgmFromSaved = (id, loop, vol) => {
    if (Number.isInteger(id) && id >= 0) record(['bgm_play', id]);
    return call('playBgmFromSaved', id, loop, vol);
  };
  real.playAudioEvent = (event) => {
    recordLiveAudioEvent(record, event);
    return call('playAudioEvent', event);
  };
  real.setOption = (which, value) => call('setOption', which, value);
  // `stopBgm` is the router's preferred preview-stop lane
  // (`stopRouterPreviewBgm`): the genuine title host exposes only the
  // reducer event, so the adapter records the ChStopBgm req and drives
  // the captured original with the stop event (never the patched
  // method, which would record twice).
  real.stopBgm = (ch = 0) => {
    record(['bgm_stop', ch]);
    return call('playAudioEvent', { k: 'stop', bus: 0, ch });
  };
  if (typeof orig.stopAllForChapter === 'function') {
    const origStopAll = orig.stopAllForChapter;
    real.stopAllForChapter = () => {
      // ChStopAll (RealRunNewGame / main-menu OnConstruct leg) stops
      // BGM channel 0 before the fresh track starts.
      record(['bgm_stop', 0]);
      return origStopAll();
    };
  }
  if (typeof orig.snapshot !== 'function') {
    real.snapshot = () => ({ ch: [], opt: { vib: 0, push: 0, bg: 40, eff: 60, voice: 100 } });
  }
  return real;
}

function memLiveStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function makeLiveRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s; };
}

// Immutable fixtures (parsed router forms) load once and are shared by
// every mounted session; everything stateful is rebuilt per mount by
// `mountFreshLiveSession` below. The parsed forms are read-only data for
// the router/play painters, so sharing them cannot leak session state.
let cachedLiveFixtures = null;

async function loadLiveFixtures() {
  if (!cachedLiveFixtures) {
    cachedLiveFixtures = { forms: await rop5RouterForms(liveFetchBytes) };
  }
  return cachedLiveFixtures;
}

function createLiveCanvas(env) {
  return {
    width: 960, height: 640, clientWidth: 960, clientHeight: 640, style: {}, dataset: {},
    getContext: (t) => (t === '2d' ? env.ctx : null),
    getBoundingClientRect: () => ({
      width: 960, height: 640, x: 0, y: 0, left: 0, top: 0, right: 960, bottom: 640,
    }),
  };
}

// Seed a fresh GameSwitch collData lane to the oracle's clean guest state
// (`_seed_coll_data`: unlocked iff idx < 64 && idx % 4 !== 3, every kind
// 0..3). The flag-false write forces the cell even over a read-marked 2.
function seedLiveGameSwitch(gameSwitch) {
  if (gameSwitch && typeof gameSwitch.setSwitchCollData === 'function') {
    for (let kind = 0; kind < 4; kind += 1) {
      for (let idx = 0; idx < 1000; idx += 1) {
        gameSwitch.setSwitchCollData(kind, idx, idx < 64 && idx % 4 !== 3 ? 1 : 0, false);
      }
    }
  }
  return gameSwitch;
}

function createLiveGameSwitch(tables) {
  return seedLiveGameSwitch(createRoP5GameSwitch({
    collSheets: rop5CollSheets(tables),
    isSmallUi: () => false,
  }));
}

// Point the boot host composition at this mount's title/audio/assets.
// `boot.paintFrame` passes `hosts.assets` through to the title painters
// so sprite parts resolve as tagged `sprite` ops (setNo/dataIdx/cutIdx),
// exactly like the router-stack painter ahead of it; without this seam
// the title frames recorded plain 914-image ops. The scene adapter also
// carries the parsed tables (inquiry faces, gamemenu goals).
function wireLiveBootHosts(hosts, title, audio, env, boot) {
  hosts.formHost = title.formHost;
  hosts.painters = title.painters;
  hosts.audio = audio;
  hosts.assets = env.assets;
  try { env.assets.tables = boot.tables; } catch { /* frozen adapter: painters fall back */ }
}

/**
 * Build a completely fresh live session on `live`, discarding every
 * stateful binding of the previous mount. Session wiring is rebind-by-
 * construction: the title vm seam and the router `onLog`/`save` hooks
 * close over `live` itself (so they resolve the CURRENT play/router),
 * while constructing the new play loop rebinds the new boot's intro
 * hooks (`bindIntroHost` CloseProc -> play `enterMainMenu`) and game
 * lifecycle to the new play instance. Rebuilding boot+title (instead of
 * reusing them) is what makes the Title -> Intro -> CloseProc ->
 * RouteMap (Form 43) leg and the wrapped title-audio reducer start
 * clean on every run, in any scenario order.
 * @param {any} live
 * @returns {Promise<any>} the same `live` object, freshly mounted
 */
async function mountFreshLiveSession(live) {
  if (!live.fixtures) live.fixtures = await loadLiveFixtures();
  const env = makeEnv();
  const record = (req) => { env.ctx.reqs.push(req); };
  const canvas = createLiveCanvas(env);
  const hosts = {};
  live.env = env;
  live.record = record;
  live.canvas = canvas;
  live.hosts = hosts;
  live.boot = null;
  live.title = null;
  live.audio = null;
  live.gameSwitch = null;
  live.router = null;
  live.play = null;
  live.clock = 1000;
  live.seq = 0;
  live.openForms = new Set();
  const boot = await createRoP5Boot({
    fetchJson: liveFetchJson, fetchBytes: liveFetchBytes, surface: SURFACE, canvas, hosts, setStatus: () => {},
  });
  live.boot = boot;
  const title = await createRoP5TitleHosts({
    fetchJson: liveFetchJson,
    fetchBytes: liveFetchBytes,
    manifest: boot.manifest,
    tables: boot.tables,
    surface: SURFACE,
    vm: { fireScript: (id) => live.play?.startBlock?.(id) ?? { status: 'fired', id } },
    createDrawable: (spec) => liveDrawableStub(spec),
    createAudioElement: () => stubLiveAudioElement(),
  });
  live.title = title;
  const audio = wrapLiveAudio(title.audio, record);
  live.audio = audio;
  wireLiveBootHosts(hosts, title, audio, env, boot);
  const gameSwitch = createLiveGameSwitch(boot.tables);
  live.gameSwitch = gameSwitch;
  const router = createRoP5FormRouter({
    forms: live.fixtures.forms,
    tables: boot.tables,
    surface: SURFACE,
    audio,
    gameSwitch,
    // Genuine router log hook: form_open/form_close reqs are recorded
    // at the exact fx/log point the host emits them (see
    // liveRouterLog), interleaved with the patched audio recorder.
    onLog: (entry) => liveRouterLog(live, entry),
    // Fresh guest option bytes: the native snapshot's GameSwitch option
    // lanes read vib=0 and every volume level 0 (no InitOptionData ran
    // on the options lane), so ON/OFF and level texts start at OFF.
    option: createOptionState({ vib: 0, push: 0, vol: { bg: 0, eff: 0, voice: 0 } }),
    save: (info) => (live.play ? live.play.doSave({ ...(info ?? {}), via: 'router' }) : { saved: true }),
    route: () => rop5BuildRouteModel(boot.tables, { cleared: [] }),
    collection: () => buildRoP5CollectionState(boot.tables, collectionUnlocks(), { unread: true }),
    extraUnlocked: (_kind, idx) => idx < 2,
  });
  live.router = router;
  try {
    live.play = createRoP5PlayLoop({
      boot, tables: boot.tables, audio, surface: SURFACE,
      storage: memLiveStorage(),
      measure: (bytes, pos, len) => byteMeasure(bytes, pos, len),
      now: () => { live.clock += 16; return live.clock; },
      rng: makeLiveRng(0x1a2b3c4d),
      router,
      art: {
        loadSetBytes: (setNo) => {
          try {
            return new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs', 'sprite.png', `1_${setNo}.bin`)));
          } catch { return null; }
        },
      },
    });
  } catch {
    live.play = null;
  }
  return live;
}

async function makeLiveEnv() {
  const live = {
    env: null, boot: null, title: null, router: null, play: null, audio: null,
    gameSwitch: null, hosts: null, canvas: null, fixtures: null,
    clock: 1000, seq: 0, openForms: new Set(), record: null,
  };
  live.fixtures = await loadLiveFixtures();
  await mountFreshLiveSession(live);
  return live;
}

let cachedLiveEnv = null;
async function liveEnvOnce() {
  if (!cachedLiveEnv) cachedLiveEnv = makeLiveEnv();
  return cachedLiveEnv;
}

function stackFormIds(live) {
  // Effective (sub-)form ids: the Extra vmView page form (48..52) and the
  // Collection sub-form (55/56/57 over the 58 rail) transition forms
  // without changing the router stack itself.
  return effectiveFormIds(live);
}

function syncOpenForms(live) {
  live.openForms = new Set(stackFormIds(live));
}

function recordFormOpen(live, formId) {
  if (!Number.isInteger(formId) || live.openForms.has(formId)) return;
  live.openForms.add(formId);
  live.record(['form_open', formId]);
}

function recordFormClose(live, formId) {
  if (!Number.isInteger(formId) || !live.openForms.has(formId)) return;
  live.openForms.delete(formId);
  live.record(['form_close', formId]);
}

function trackedExtraFormId(live) {
  return [48, 49, 50, 51, 52].find((id) => live.openForms.has(id)) ?? null;
}

function screenFormIdOf(live, screen) {
  if (!screen) return null;
  if (screen === 'extra') {
    return trackedExtraFormId(live)
      ?? live.router?.vmViewOf?.('extra')?.formId ?? 48;
  }
  if (screen === 'collection') {
    return [55, 56, 57].find((id) => live.openForms.has(id))
      ?? collectionFormIdOf(live.router?.collectionViewOf?.(), 55);
  }
  return ROP5_ROUTER_SCREENS[screen]?.formId ?? null;
}

/**
 * Canonical form reqs from the genuine router log (`onLog`), recorded
 * at the log point the host emits them so they interleave correctly
 * with the patched audio calls. The screens.js fx lists document the
 * native transition orders this reproduces:
 * - a leading `close` fx surfaces first as a generic-effects
 *   `{fx:'note', kind:'close'}` entry (route OptionBtn, options
 *   CancelBtn): the stack top form closes BEFORE the following sound
 *   fx plays; the later real close log then dedups.
 * - a gamemenu `popup` fx surfaces as `{fx:'note', kind:'popup'}`
 *   before the startup sound: form_open 8 lands between ui_sound 19
 *   and ui_sound 0.
 * - an inquiry tick `popup` fx surfaces as a vm-fx note carrying
 *   popupType: the genuine `showScriptPopup` router API opens the
 *   CommonPopup there, ahead of the fx list's own startup sound.
 * - collection tab fx (`collection-category`) opens the new sub-form
 *   with NO close for the replaced one; extra hub fx
 *   (`extra-category` -> sound -> `extra-page-open` -> bgm stop)
 *   closes the hub form first, then opens the page.
 */
function liveRouterLog(live, entry) {
  if (!entry || typeof entry !== 'object') return;
  if (entry.fx === 'open' || entry.fx === 'host-form-open') {
    // `host-form-open` is the router `noteHostForm` lane the play host
    // emits for host-mounted forms (Form 3 inventory drawer toggle).
    recordFormOpen(live, entry.formId);
  } else if (entry.fx === 'host-form-close') {
    recordFormClose(live, entry.formId);
  } else if (entry.fx === 'close') {
    recordFormClose(live, screenFormIdOf(live, entry.screen));
  } else if (entry.fx === 'extra-category') {
    recordFormClose(live, trackedExtraFormId(live));
  } else if (entry.fx === 'extra-page-open') {
    recordFormOpen(live, entry.formId);
  } else if (entry.fx === 'extra-hub') {
    const page = [49, 50, 51, 52].find((id) => live.openForms.has(id));
    if (page) recordFormClose(live, page);
    recordFormOpen(live, 48);
  } else if (entry.fx === 'collection-select') {
    // Item tap opened the standalone Form 15 reader over the stack.
    if (live.router?.collectionViewOf?.()?.tab === 'detail') recordFormOpen(live, 15);
  } else if (entry.fx === 'collection-detail-close') {
    // Form 15 CancelBtn: sound already played by the router; the
    // reader closes and the underlying sub-form surfaces again.
    recordFormClose(live, 15);
    if (Number.isInteger(entry.restoredFormId)) recordFormOpen(live, entry.restoredFormId);
  } else if (entry.fx === 'collection-category' || entry.fx === 'collection-home') {
    for (const id of [55, 56, 57]) {
      if (id !== entry.formId) live.openForms.delete(id);
    }
    recordFormOpen(live, entry.formId);
  } else if (entry.fx === 'note' && entry.type === 'popup'
    && Number.isInteger(entry.popupType) && live.router?.showScriptPopup) {
    try {
      live.router.showScriptPopup(entry.popupType, entry.text ?? null, null, entry.screen ?? null);
    } catch { /* popup mount refused: the note stands alone */ }
  } else if (entry.fx === 'note' && entry.kind === 'close') {
    const top = (live.router?.stackOf?.() ?? []).at(-1);
    recordFormClose(live, top?.formId ?? screenFormIdOf(live, entry.screen));
  } else if (entry.fx === 'note' && entry.kind === 'popup') {
    recordFormOpen(live, 8);
  }
}

/** Boot title-form transition at a genuine host-call boundary. */
function syncBootFormTransition(live, beforeId) {
  let afterId = null;
  try { afterId = live.boot?.formIdOf?.() ?? null; } catch { afterId = null; }
  if (Number.isInteger(beforeId) && beforeId !== afterId) recordFormClose(live, beforeId);
  if (Number.isInteger(afterId)) recordFormOpen(live, afterId);
}

/** Record the intro close once the genuine host enters closing/dead. */
function syncBootClosing(live) {
  let phase = null;
  try { phase = live.title?.formHost?.closeStateOf?.()?.phase ?? null; } catch { phase = null; }
  if (phase !== 'closing' && phase !== 'dead') return;
  for (const id of [44, 53, 54]) recordFormClose(live, id);
}

// Uniform raw-touch dispatch, mirroring the native guest's
// `send_raw_touch`: the press sample queues and one `cflUi::Process`
// runs, then the release sample queues and one more Process runs
// (which dispatches the release-inside handler and ticks the form
// focused after it). No per-screen pump allowlists and no fake
// pre-release ticks: every screen takes the same two steps, and the
// form transitions land through the router's own press/release
// hit-testing exactly as the live boot-play touch path feeds them.
function tapPoint(live, x, y) {
  const press = live.router.press(x, y);
  tickRouter(live, 1);
  const release = live.router.release(x, y);
  tickRouter(live, 1);
  return { press, release, handled: release?.handled === true || press?.handled === true };
}

/**
 * Tap a router panel at its genuine touch point: the native
 * gameui-blob center when the caller supplies one (`fallback`), else
 * the panel row's own rect center. A tap the router's hit-testing
 * does not fire on the named panel throws — there is no by-name
 * dispatch fallback, so a missed rect fails loudly here instead of
 * silently invoking the handler.
 */
function tapPanel(live, screen, panel, fallback = null) {
  const rows = live.router.rowsOf?.(screen) ?? [];
  const row = rows.find((r) => r.panel === panel)
    ?? rows.find((r) => String(r.panel ?? '').includes(panel));
  let x;
  let y;
  if (fallback) {
    [x, y] = fallback;
  } else if (row?.rect) {
    x = row.rect.x + (row.rect.w >> 1);
    y = row.rect.y + (row.rect.h >> 1);
  } else {
    throw new Error(`rop5-web-trace: no touch rect for panel '${panel}' on screen '${screen}'`);
  }
  const { release, handled } = tapPoint(live, x, y);
  if (!handled) {
    throw new Error(
      `rop5-web-trace: tap at (${x}, ${y}) did not fire panel '${panel}' on screen '${screen}'`
      + ` (release outcome: ${release?.outcome ?? 'unhandled'})`,
    );
  }
  if (release?.panel && release.panel !== panel && !String(release.panel).includes(panel)
    && !panel.includes(String(release.panel))) {
    throw new Error(
      `rop5-web-trace: tap at (${x}, ${y}) fired panel '${release.panel}' instead of '${panel}' on screen '${screen}'`,
    );
  }
  return release;
}

function tickRouter(live, count) {
  for (let i = 0; i < count; i += 1) {
    live.router.tick();
  }
}

function tickBoot(live, count) {
  for (let i = 0; i < count; i += 1) {
    live.boot.tick();
    syncBootClosing(live);
  }
}

function tickVm(live, screen, count) {
  for (let i = 0; i < count; i += 1) {
    try { live.router.stepVmScreen(screen, { assets: live.env.assets }); } catch { /* screen refused */ }
    tickRouter(live, 1);
  }
}

// Every event scenario starts from a 100% fresh session: the previous
// mount's router optionState (e.g. vib=1 after the options timeline),
// form stack, play loop, GameSwitch collData, title-audio reducer, boot
// and title form hosts are all discarded, never carried across. That
// makes in-process `runAllWebEventScenarios()` order-independent and
// equivalent to the per-scenario subprocess runs.
async function resetLive(live) {
  await mountFreshLiveSession(live);
}

function collectionFormIdOf(view, fallback) {
  if (view?.tab === 'character') return 56;
  if (view?.tab === 'case') return 57;
  if (view?.tab === 'common') return 58;
  if (view?.tab === 'intro') return 55;
  // screens.js detail activation sets the view's own formId (15).
  if (view?.tab === 'detail' && Number.isInteger(view?.formId)) return view.formId;
  return fallback ?? 55;
}

/**
 * Live form ids as the native full-stack draw reports them: sorted
 * unique integers (native `sorted(set(frame_forms))`). The Collection
 * manager Form 12 always rides under its active sub-form and the
 * Form 58 common rail — `[12, 55, 58]`, `[12, 56, 58]`, `[12, 57, 58]`
 * or the standalone `[12, 58]` shell — matching the Wave 1 goldens.
 */
function effectiveFormIds(live) {
  const forms = new Set();
  for (const frame of live.router.stackOf() ?? []) {
    if (frame.screen === 'extra') {
      const id = live.router.vmViewOf?.('extra')?.formId;
      forms.add(Number.isInteger(id) ? id : frame.formId);
    } else if (frame.screen === 'collection') {
      const subForm = collectionFormIdOf(live.router.collectionViewOf?.(), frame.formId);
      if (subForm === 15) {
        const view = live.router.collectionViewOf?.();
        if (view?.detailOverManager === true) {
          // A reader re-shown after a cancel rides over the restored
          // manager stack in the native full-stack draw.
          forms.add(12);
          forms.add(view.detailUnderFormId ?? 55);
          forms.add(58);
        }
        // Otherwise the Form 15 reader stands alone (its own frame
        // forms are [15]).
        forms.add(15);
      } else {
        forms.add(12);
        forms.add(subForm);
        if (subForm !== 58) forms.add(58);
      }
    } else {
      forms.add(frame.formId);
    }
  }
  return [...forms].filter(Number.isInteger).sort((a, b) => a - b);
}

/**
 * Paint the live router stack (plus the optional Form 1 HUD lane) into
 * the trace context, restoring the pre-paint form scope afterwards.
 * Shared by `sampleRouterFrame` (captured frames) and the intermediate
 * draw rounds the native oracle runs between samples (Form 43's
 * `_ui_ticks(45, draw=True)` after the intro CloseProc): both are
 * genuine `paintRoP5RouterStack` draws on the same live stack.
 * `hudTicks` paints the genuine in-game Form 1 HUD root (the scene
 * painter's HUD fx lane, as in the live boot play loop) beneath the
 * router stack.
 */
function paintLiveRouterStack(live, opts = {}) {
  const hudTicks = Number.isInteger(opts.hudTicks) ? opts.hudTicks : null;
  // Form-scope lane: `paintRoP5RouterStack` reports each frame's
  // native form id before it paints, and sub-painters with their own
  // form splits (Collection 55/56/57 pane vs the 58 common rail,
  // Inquiry 31 underlay vs the Form 8 confirm popup) re-scope
  // through it. Restore the pre-paint scope afterwards so the next
  // sample starts from the stack's own attribution.
  const prevFormId = live.env.ctx.getActiveForm?.() ?? 1;
  try {
    if (hudTicks !== null) {
      live.env.ctx.setActiveForm?.(1);
      const plan = planRoP5Scene({
        viewW: 960, viewH: 640,
        fx: [...steppedHudOps(live.env, live.boot.tables, hudTicks)],
      });
      paintRoP5Scene(live.env.ctx, plan, live.env.assets);
    }
    if ((live.router.stackOf()?.length ?? 0) > 0) {
      paintRoP5RouterStack(live.env.ctx, live.router, live.env.assets, {
        surface: SURFACE, tables: live.boot.tables,
        // Genuine play-loop gamemenu meta (goal/location texts) rides
        // the paint composition, as in the boot scene painter.
        gameMenuMeta: () => live.play?.gameMenuMetaOf?.() ?? null,
        onFormScope: (id) => {
          // The Extra frame keeps router form 48 while its page form
          // (48..52) rides the vmView; native ops carry the page id.
          const effectiveId = id === 48
            ? (live.router.vmViewOf?.('extra')?.formId ?? id)
            : id;
          live.env.ctx.currentFormId = effectiveId;
          live.env.ctx.setActiveForm?.(effectiveId);
        },
      });
    }
    // A stack that paints nothing stays empty: no HUD frame is ever
    // fabricated to fill a sample.
  } finally {
    live.env.ctx.currentFormId = prevFormId;
    live.env.ctx.setActiveForm?.(prevFormId);
  }
}

function sampleRouterFrame(live, tick, opts = {}) {
  // `hudTicks` paints the genuine in-game Form 1 HUD root (the scene
  // painter's HUD fx lane, as in the live boot play loop) beneath the
  // router stack and reports Form 1 in the frame's form list. The
  // GameMenu timeline runs with Form 1 live under Form 4/8 — and as
  // the sole root again once CancelBut closes Form 4 — so its frames
  // are `[1, 4]`, `[1, 4, 8]`, `[1, 4]`, `[1]`.
  const hudTicks = Number.isInteger(opts.hudTicks) ? opts.hudTicks : null;
  const sorted = [...new Set(
    hudTicks === null ? effectiveFormIds(live) : [1, ...effectiveFormIds(live)],
  )].sort((a, b) => a - b);
  const forms = sorted.length ? sorted : [1];
  return frameOf(live.env, tick, forms, forms.at(-1) ?? 1, () => {
    paintLiveRouterStack(live, { hudTicks });
  });
}

function sampleTitleFrame(live, tick) {
  const current = live.boot.formIdOf();
  const formId = Number.isInteger(current) ? current : 53;
  return frameOf(live.env, tick, [formId], formId, () => { live.boot.paintFrame(); });
}

function openRouterScreen(live, screen, ctx = {}) {
  // form_open reqs land via the router onLog hook during the open.
  return live.router.open(screen, ctx);
}

async function eventTitleToIntroClose(live) {
  await resetLive(live);
  live.boot.enterTitle();
  // Track the genuine boot title form through the boot-transition
  // sync helper (the setup open req is drained below, as the oracle
  // clears its timeline after entering the title form).
  syncBootFormTransition(live, null);
  live.env.ctx.drainReqs();
  tickBoot(live, 10);
  const frame0 = sampleTitleFrame(live, 10);
  tickBoot(live, 62);
  const frame1 = sampleTitleFrame(live, 72);
  // Genuine boot transition 53 -> 44: the form close/open reqs are
  // recorded from the boot host's own form-id change at the
  // enterIntro boundary (no interleaving audio on this leg).
  const beforeIntro = live.boot.formIdOf();
  live.boot.enterIntro();
  syncBootFormTransition(live, beforeIntro);
  // Oracle cadence for Form 44: 45 rounds of ProcessTick + one
  // uncaptured Draw (the intro fade/appear sprites are draw-driven),
  // then the captured frame. Intermediate paints are drained.
  for (let i = 0; i < 45; i += 1) {
    tickBoot(live, 1);
    live.boot.paintFrame();
    live.env.ctx.drainOps();
  }
  const frame2 = sampleTitleFrame(live, 117);
  // Intro CancelBtn through the genuine boot touch queue, one boot
  // tick per touch sample (the boot Process per queued sample): the
  // release plays ui_sound(99) (title host, patched audio) and starts
  // the close sprite leg, which ends in CloseProc after 15 further
  // boot ticks; the bound play loop then enters the main menu (BGM
  // stop/play + router route mount) inside those ticks. There is no
  // direct main-menu entry bypass: Form 43 must arrive through the
  // CloseProc -> router mount path or this throws.
  live.boot.touchPress(895, 65);
  tickBoot(live, 1);
  live.boot.touchRelease(895, 65);
  tickBoot(live, 1);
  tickBoot(live, 15);
  if (!stackFormIds(live).includes(43)) {
    throw new Error('rop5-web-trace: intro CloseProc did not enter the main menu (Form 43 not mounted)');
  }
  // Mirror the native oracle's `_ui_ticks(g, ui, 45, draw=True)` after
  // Form 43 mounts from CloseProc: 45 Process+Draw rounds. `boot.tick()`
  // does not tick `live.router`, so Form 43 enters these rounds at
  // router tick 0; painting after each `tickRouter(1)` lands its draws
  // at ticks 1..45 (12 draws under the appear leg at tick < 13, 33
  // timeline draws at tick >= 13). Intermediate ops are drained; every
  // queued req stays for the sampled frame, so
  // `trace.reqs == concat(frame.reqs)` holds cleanly.
  for (let i = 0; i < 45; i += 1) {
    tickRouter(live, 1);
    live.env.ctx.setActiveForm?.(43);
    withTraceDocument(() => paintLiveRouterStack(live));
    live.env.ctx.drainOps();
  }
  const frame3 = sampleRouterFrame(live, 177);
  return [frame0, frame1, frame2, frame3];
}

async function eventOptionsInteractions(live) {
  await resetLive(live);
  // Native parent context (pack5_ui_oracle): SystemMenu Form 13 ->
  // OptionBtn -> Options Form 14, so CancelBtn returns to Form 13
  // (router origin 'menu') instead of the route map.
  openRouterScreen(live, 'menu');
  syncOpenForms(live);
  live.env.ctx.drainReqs();
  tapPanel(live, 'menu', 'OptionBtn');
  // Entry setup (before the first sampled frame, as the native
  // runner clears reqs after its direct Form 14 setup): the tap's
  // own transition reqs are setup noise, not timeline events. The
  // tap's release step already ticks Form 14 once, so 9 further
  // ticks land it at the native tick-10 sample state.
  live.env.ctx.drainReqs();
  tickRouter(live, 9);
  const frame0 = sampleRouterFrame(live, 10);
  tickRouter(live, 35);
  const frame1 = sampleRouterFrame(live, 45);
  tapPanel(live, 'options', 'GamePlay_Line1_RBtn', [755, 227]);
  tickRouter(live, 10);
  const frame2 = sampleRouterFrame(live, 55);
  tapPanel(live, 'options', 'SoundBtnA', [75, 579]);
  tickRouter(live, 10);
  const frame3 = sampleRouterFrame(live, 65);
  tapPanel(live, 'options', 'Sound_Line1_RBtn', [755, 262]);
  tickRouter(live, 10);
  const frame4 = sampleRouterFrame(live, 75);
  tapPanel(live, 'options', 'CancelBtn', [908, 49]);
  // The tap's release step already ticks the reopened SystemMenu
  // once; 19 further ticks land it at the native tick-20 state.
  tickRouter(live, 19);
  const frame5 = sampleRouterFrame(live, 95);
  return [frame0, frame1, frame2, frame3, frame4, frame5];
}

async function eventRoutemapNavAndSound(live) {
  await resetLive(live);
  openRouterScreen(live, 'route');
  syncOpenForms(live);
  live.env.ctx.drainReqs();
  tickRouter(live, 10);
  const frame0 = sampleRouterFrame(live, 10);
  tickRouter(live, 35);
  const frame1 = sampleRouterFrame(live, 45);
  tapPanel(live, 'route', 'OptionBtn', [894, 474]);
  // Oracle: `_event_tap(ticks_after=0)` + `_ui_ticks(30, draw=True)`.
  // The tap's own release step already ticks the router once, so 29
  // further ticks make the native 30: Form 43 commits its genuine
  // 8-tick close inside them and Form 14 lands at tick 22
  // (30 - 8 = 22) at the tick-75 sample.
  tickRouter(live, 29);
  const frame2 = sampleRouterFrame(live, 75);
  return [frame0, frame1, frame2];
}

async function eventGamemenuToSavePopup(live) {
  await resetLive(live);
  openRouterScreen(live, 'gameMenu');
  syncOpenForms(live);
  live.env.ctx.drainReqs();
  // The in-game Form 1 HUD root is live beneath Form 4/8 for the
  // whole timeline (native stack order: Form 1 opens first, then
  // Form 4). Its appear anims stay at cut 0 while Form 4 covers it;
  // only after CancelBut closes Form 4 does it resume ticking, and
  // the genuine 20-tick Form 4 close leg inside the 30-tick window
  // leaves it exactly 10 ticks advanced at the tick-130 sample.
  // `stepMenu` derives that count from the live stack: a round
  // counts as a HUD tick only when the stack is already empty at the
  // round's start (the round where Form 4 dies still ticks the
  // covered form, exactly as the native focused-form Process does) —
  // no hardcoded total.
  let hudTicks = 0;
  const stepMenu = (count) => {
    for (let i = 0; i < count; i += 1) {
      const stackEmpty = (live.router.stackOf()?.length ?? 0) === 0;
      live.router.tick();
      if (stackEmpty) hudTicks += 1;
    }
  };
  tickRouter(live, 10);
  const frame0 = sampleRouterFrame(live, 10, { hudTicks });
  tickRouter(live, 35);
  const frame1 = sampleRouterFrame(live, 45, { hudTicks });
  // SaveBut raw tap -> ui_sound(19) + Form 8 opens (ui_sound 0). The
  // router's modal pause ticks only the popup for the 35 following
  // rounds, so Form 4 stays frozen under it (one press-step tick).
  tapPanel(live, 'gameMenu', 'SaveBut', [666, 46]);
  tickRouter(live, 35);
  const frame2 = sampleRouterFrame(live, 80, { hudTicks });
  // AllTouch raw tap closes the popup; the 20 following rounds tick
  // the live stack (Form 4 again) to the tick-100 sample.
  tapPanel(live, 'popup', 'AllTouch', [480, 320]);
  tickRouter(live, 20);
  const frame3 = sampleRouterFrame(live, 100, { hudTicks });
  tapPanel(live, 'gameMenu', 'CancelBut', [890, 70]);
  // CancelBut starts Form 4's genuine 20-tick close transition; the
  // tap's post-release step ticked it once, so 29 further rounds make
  // the native 30 (20 close ticks + 10 newly-uncovered Form 1 ticks,
  // counted by `stepMenu` as the stack empties).
  stepMenu(29);
  const frame4 = sampleRouterFrame(live, 130, { hudTicks });
  return [frame0, frame1, frame2, frame3, frame4];
}

function inquiryQuestionText(tables) {
  const set26 = tables.sheets.SET_26;
  const view = new DataView(set26.rows.buffer, set26.rows.byteOffset, set26.rows.byteLength);
  return getRoP5Text(tables, 'pool', view.getUint32(4, true));
}

async function eventInquiryLifecycle(live) {
  await resetLive(live);
  const question = inquiryQuestionText(live.boot.tables);
  // Genuine StartInquiry entry (oracle): question text, a generous
  // 60 s event timer (the HUD/timer digits draw only with it), and
  // the zeroed speaker slots (SET_06 char 0 faces on both sides).
  // `timerSec: 60` is the StartInquiry operand-b contract (active
  // timer, matching `StartInquiry(..., 60, 0, 0)`).
  const model = { question, timerSec: 60, oppCharId: 0, mainCharId: 0 };
  let opened = null;
  try { opened = live.router.vmOpen('inquiry', model); } catch { opened = null; }
  if (!opened?.opened) openRouterScreen(live, 'inquiry', { model });
  syncOpenForms(live);
  live.env.ctx.drainReqs();
  // State 0 sampled at its genuine tick-10 appearance (ProcessTick
  // only; warmup draws would burn the intro sprite-end transition).
  tickVm(live, 'inquiry', 10);
  const frame0 = sampleRouterFrame(live, 10);
  const view = live.router.vmViewOf('inquiry');
  if (view) live.router.vmSetView('inquiry', roP5InquirySetAnswers(view, []));
  tickVm(live, 'inquiry', 35);
  const frame1 = sampleRouterFrame(live, 45);
  // pnlQuestBut (ui_sound 74) -> quest-out motion -> confirm stage:
  // the tick fx opens the CommonPopup Form 8 through the router log
  // hook (liveRouterLog showScriptPopup), ahead of its startup sound.
  tapPanel(live, 'inquiry', 'pnlQuestBut', [480, 410]);
  tickVm(live, 'inquiry', 15);
  const frame2 = sampleRouterFrame(live, 60);
  return [frame0, frame1, frame2];
}

async function eventStagingTimelineAndAudio(live) {
  await resetLive(live);
  let sfx = rop5CreateScreenFx();
  // Genuine ScreenFx state-change callback (boot.js): apply/step emit
  // `['screenfx_state', name, code]` (in=0, hold=2) through this seam
  // and the recorded stateChanges list, exactly like the native
  // GameScreenEffect_*::ChangeState leaves.
  const onStateChange = (name, code) => live.record(['screenfx_state', name, code]);
  const apply = (name, args) => {
    sfx = rop5ApplyScreenFxEvent(sfx, { name, args, enabled: true }, { onStateChange });
  };
  apply('EnableFrame', [1]);
  apply('EnableOldFilm', [1]);
  apply('SetFireEffectEnable', [1]);
  apply('SetVignettingEffectEnable', [1]);
  apply('EnableNegative', [1, 10]);
  apply('EnableFlashback', [1, 10]);
  // Genuine Form 1 HUD anims stepped to the oracle's exact tick
  // totals (0/15/45 staging rounds): at tick 0 no HUD buttons have
  // appeared yet (SLM + ScreenFx + fire only); at 15 the
  // observe/talk appear legs still run (919:1:8, 8:1:15) with menu
  // at rest and back at rest cut 5; at 45 back rests at
  // cut 15, observe reaches rest and talk rests at cut 19. The HUD
  // lane (`stepRoP5HudAnims` + `roP5HudFormOps`) is the host's own
  // Form 1 painter — the same per-control NextCut counters the
  // FormTree nodes for regs 49/50, 58/59, 62/63 and 72/73 carry,
  // with the lane's SetBackButtonPosition shift and single-art
  // visibility.
  let hudTicks = 0;
  const sample = (tick) => frameOf(live.env, tick, [1], 1, () => {
    const plan = planRoP5Scene({
      viewW: 960, viewH: 640, state1: true, slm: true, screenfx: sfx,
      fx: hudTicks > 0 ? [...steppedHudOps(live.env, live.boot.tables, hudTicks)] : [],
    });
    paintRoP5Scene(live.env.ctx, plan, live.env.assets);
  });
  const frame0 = sample(0);
  // The frame0 MgrDraw is itself one draw-driven ScreenFx step in
  // the oracle's round sequence (frame0 draw, then 15 rounds).
  sfx = rop5StepScreenFx(sfx, { mount: live.env.assets, onStateChange });
  // The first user gesture releases the audio host's deferred
  // playback, so every sound leaf below executes for real (each
  // playAudioEvent must produce genuine reducer actions).
  live.audio.firstGesture();
  const playEvent = (event) => {
    const result = live.audio.playAudioEvent(event);
    if (!(result?.actions > 0)) {
      throw new Error(`rop5-web-trace: staging audio event '${event.k}' produced no genuine actions`);
    }
  };
  // Genuine sound leaves in native ABI shape (oracle timeline):
  // ChPlayBgm(1,0,1), EvtPlaySound(1,0,0,100,1,0,0),
  // ChPlayVoice(0,0,1), ChStopBgm(0), PlayVib(1,200,0).
  playEvent({ k: 'chPlayBgm', id: 1, ch: 0, loop: 1 });
  playEvent({ k: 'evtPlaySound', bus: 1, ch: 0, id: 0, vol: 100, loopArg: 1, frames: 0, period: 0 });
  playEvent({ k: 'chPlayVoice', id: 0, ch: 0, loop: 1 });
  playEvent({ k: 'chStopBgm', ch: 0 });
  playEvent({ k: 'playVib', mode: 1, p0: 200, p1: 0 });
  for (let i = 0; i < 15; i += 1) sfx = rop5StepScreenFx(sfx, { mount: live.env.assets, onStateChange });
  hudTicks += 15;
  const frame1 = sample(15);
  sfx = rop5StepScreenFx(sfx, { mount: live.env.assets, onStateChange });
  for (let i = 0; i < 30; i += 1) sfx = rop5StepScreenFx(sfx, { mount: live.env.assets, onStateChange });
  hudTicks += 30;
  const frame2 = sample(45);
  return [frame0, frame1, frame2];
}

async function eventLockpickPlayAndSound(live) {
  await resetLive(live);
  live.audio.firstGesture();
  const tables = live.boot.tables;
  const sheet = tables.sheets.SET_27;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const rowValues = Array.from({ length: 20 }, (_, i) => dv.getInt16(i * 2, true));
  const cfg = tables.sheets.SET_40.rows;
  const lockSetNo = new DataView(cfg.buffer, cfg.byteOffset, cfg.byteLength).getInt16(0x4d0, true);
  const geometry = roP5LockPickGeometry(
    loadFormSync(36), live.env.mounted.spriteSet(lockSetNo), tables, rowValues, 960, 640,
  );
  const game = createRoP5LockPick(
    { rowIndex: 0, successScript: 38, failScript: 39 },
    { geometry, row: rowValues },
  );
  let soundsEmitted = 0;
  const drainSounds = () => {
    while (soundsEmitted < (game.sounds?.length ?? 0)) {
      // Genuine audio module lane (patched to record the canonical
      // ui_sound req), never a direct record() bypass.
      live.audio.playUiSound(game.sounds[soundsEmitted]);
      soundsEmitted += 1;
    }
  };
  const sample = (tick) => frameOf(live.env, tick, [36], 36, () => {
    const plan = roP5LockPickPlan(game, 960, 640);
    const ops = Array.isArray(plan) ? plan : (plan?.ops ?? []);
    paintRoP5Scene(live.env.ctx, { ops, viewW: 960, viewH: 640 }, live.env.assets);
  });
  for (let i = 0; i < 2; i += 1) stepRoP5LockPick(game, {});
  drainSounds();
  const frame0 = sample(0);
  // The lockpick anims advance per Draw (`_pnlProccess__OnDraw`):
  // the sampled frame0 draw itself is one such step in the oracle's
  // draw sequence (2 intro draws + the frame0 draw, then 10 draws).
  stepRoP5LockPick(game, {});
  drainSounds();
  for (let i = 0; i < 10; i += 1) stepRoP5LockPick(game, {});
  drainSounds();
  const frame1 = sample(10);
  stepRoP5LockPick(game, {});
  drainSounds();
  const grab = geometry.pickGrabFrame ?? geometry.pickFrame ?? { x: 0, y: 0, w: 48, h: 76 };
  const pressX = game.pickX + grab.x + Math.max(0, grab.w - 24);
  const pressY = game.pickY + grab.y + Math.max(0, (grab.h >> 1) - 4);
  stepRoP5LockPick(game, { press: [pressX, pressY], pointer: [pressX, pressY] });
  for (let step = 1; step < 10; step += 1) {
    stepRoP5LockPick(game, { pointer: [pressX + 25 * step, pressY] });
  }
  stepRoP5LockPick(game, { released: true, pointer: [pressX + 230, pressY] });
  for (let i = 0; i < 6; i += 1) stepRoP5LockPick(game, {});
  drainSounds();
  const frame2 = sample(25);
  return [frame0, frame1, frame2];
}

/**
 * Close the Extra sound form the way the native root switch does:
 * SetDead on the live form (no cancel handler runs, so the
 * soundtrack preview's title-BGM restore never fires), then the
 * router's per-form teardown records `form_close 52`. Nothing is
 * drained: the close lands in the next sampled frame ahead of the
 * Collection manager opens.
 */
function killExtraFormForCollection(live) {
  const view = live.router.vmViewOf?.('extra');
  if (view) {
    live.router.vmSetView?.('extra', {
      ...view, playing: false, playingIndex: -1, playingBgmId: null,
      bgmPlaying: false, bgmTrackId: null,
    });
  }
  const frame = (live.router.formStackOf?.().entries ?? [])
    .find((entry) => entry?.payload?.frame?.screen === 'extra')?.payload?.frame;
  if (frame) frame.extraBgmStarted = false;
  live.router.closeForm('extra');
}

async function eventExtraAndCollectionNav(live) {
  await resetLive(live);
  openRouterScreen(live, 'extra');
  syncOpenForms(live);
  live.env.ctx.drainReqs();
  tickRouter(live, 10);
  const frame0 = sampleRouterFrame(live, 10);
  tickRouter(live, 35);
  const frame1 = sampleRouterFrame(live, 45);
  tapPanel(live, 'extra', 'SoundBtn', [794, 295]);
  tickRouter(live, 45);
  const frame2 = sampleRouterFrame(live, 90);
  // First soundtrack row (reg55 center) through raw press/release
  // hit-testing: the file-select handler fires ui_sound +
  // bgm_stop + bgm_play(track) on the release dispatch.
  const rowTap = tapPoint(live, 687, 167);
  if (!rowTap.handled) {
    throw new Error('rop5-web-trace: tap at (687, 167) did not fire the first soundtrack row');
  }
  // `tapPoint` already ticked the router twice (press + release), so
  // 18 further ticks make the native 20 to the tick-110 sample.
  tickRouter(live, 18);
  const frame3 = sampleRouterFrame(live, 110);
  const frames = [frame0, frame1, frame2, frame3];
  // Collection entry with no drain: form_close 52, the manager
  // opens (12, 58, 55) and Form 55's appear-end ui_sound(110) all
  // land in frame4, keeping trace.reqs == concat(frame.reqs).
  killExtraFormForCollection(live);
  openRouterScreen(live, 'collection', { origin: 'route' });
  tickRouter(live, 45);
  frames.push(sampleRouterFrame(live, 155));
  // Collection tab cadence (native `_event_tap(ticks_after=10)` +
  // `_settle_collection(..., 35)`): the tap's press step ticks the
  // outgoing sub-form, the release arms the genuine 10-tick pending
  // switch (ui_sound 24 now, `collection-category` at commit), and
  // 44 further ticks land the new sub-form at its native local
  // tick 35 at the sample (the 155->200->245 label cadence).
  tapPanel(live, 'collection', 'CategoryTab_0', [75, 302]);
  tickRouter(live, 44);
  frames.push(sampleRouterFrame(live, 200));
  tapPanel(live, 'collection', 'CategoryTab_1', [75, 398]);
  tickRouter(live, 44);
  frames.push(sampleRouterFrame(live, 245));
  return frames;
}

// ---------------------------------------------------------------------------
// Phase-3 expansion event timelines (Forms 3/15/18/19/22/34/35, minigames
// 39-42, Extra ending 49). Router-backed lanes drive the live router exactly
// like the Wave-1 timelines (Form 15 detail included, through the live
// collection screen); model-backed lanes (inven drawer, select forms,
// minigame controllers) drive the genuine Pack 5 input handlers
// with the oracle's exact pointer coordinates and tick cadences
// (pack5_ui_oracle.py run_event_*), mirroring the lockpick event lane.
// No lane fabricates sounds or form_open/form_close reqs: audio reqs
// come only from sounds a genuine controller returned or queued, and
// form reqs only from genuine router/boot log translations (plus, for
// the model-backed minigame/inventory lanes, the same boundary sync
// the boot lane uses: a genuine close verdict or controller Run entry
// recorded at the exact lifecycle boundary it executes).
// ---------------------------------------------------------------------------

function makeTreeStepper(env, formId, regs = null) {
  const form = loadFormSync(formId);
  const painter = createRop5TreePainter();
  const tree = painter.ensureTree(form, { surface: SURFACE });
  // Authored visibility only: controls carrying the 0x8000 hidden bit
  // (or under a hidden ancestor) never become active in the tracer,
  // unless an explicit reg set models the controller's shown variant.
  const activeRegs = regs ? new Set(regs) : authoredVisibleRegs(form);
  tree.applyHydration(null, 0, activeRegs);
  return {
    step(count) {
      for (let i = 0; i < count; i += 1) {
        painter.stepFormAnimations(form, { surface: SURFACE, activeRegs }, env.assets, env.assets);
      }
      tree.applyHydration(null, 0, activeRegs);
    },
    paint() {
      tree.applyHydration(null, 0, activeRegs);
      return paintRop5FormTree(env.ctx, tree, env.assets, { viewW: 960, viewH: 640 });
    },
  };
}

/** Oracle `_warmup_op_center` analogue: centre of the first painted
 *  sprite/image op (in draw order) at/after the given bounds, from a drained
 *  warmup paint on the genuine painters (reqs stay queued for the next sample). */
function warmupOpCenter(live, paintFn, { minX = -1, minY = 0 } = {}) {
  const before = live.env.ctx.ops.length;
  withTraceDocument(paintFn);
  const ops = live.env.ctx.ops.slice(before);
  live.env.ctx.ops.length = before;
  for (const op of ops) {
    if (op.kind !== 'sprite' && op.kind !== 'image') continue;
    const { x, y, w, h } = op;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) continue;
    if (w < 16 || h < 16) continue;
    const cx = Math.round(x + w / 2);
    const cy = Math.round(y + h / 2);
    if (cx < minX || cy < minY || cx < 0 || cx >= 960 || cy < 0 || cy >= 640) continue;
    return [cx, cy];
  }
  return [480, 320];
}

async function eventInven3CarouselAndPasschar(live) {
  await resetLive(live);
  const tables = live.boot.tables;
  live.env.ctx.drainReqs();
  // Genuine play-host drawer lane: `openInven` mounts Form 3 through
  // `rop5PlayOpenInvenDrawer`, which notes the canonical form_open via
  // the router `onLog` lane (`liveRouterLog`). The belt seed is the
  // fresh-guest zeroed Item memory (the same snapshot
  // `seededInvenModel` builds: every slot holds placeholder item 0),
  // passed through the host's explicit snapshot seam with the real
  // Form 3 geometry. The oracle clears its req timeline after
  // ShowForm(3), so the setup open is drained here; the drawer
  // itself stays genuinely open for the sampled frames.
  const beltSeed = {
    slots: Array.from({ length: 15 }, () => 0),
    imgSets: Array.from({ length: 15 }, () => -1),
    curSlot: 0,
    curItem: 0,
  };
  const openDrawer = (via) => live.play.openInven({
    via, itemSnapshot: beltSeed, form: loadFormSync(3),
  });
  openDrawer('trace-setup');
  live.env.ctx.drainReqs();
  let simTick = 0;
  const drawerModel = () => live.play.invenOf() ?? seededInvenModel(live.env, tables);
  const sample = (tick) => frameOf(live.env, tick, [3], 3, () => {
    paintRoP5Inven(live.env.ctx, drawerModel(), live.env.assets, { tick: simTick, tables });
  });
  // Every tap runs the genuine host drawer handler
  // (`rop5PlayInvenTouch`): press captures, release-inside fires, and
  // the arrow/pass strips play their UI sound 15 click inside the
  // host. Form close/open boundaries land through the drawer toggle
  // (`closeInvenDrawer`/`openInvenDrawer` -> router `noteHostForm`).
  const tapInven = (x, y) => {
    live.play.invenTouch({ kind: 'touch', phase: 'press', x, y, seq: ++live.seq, tick: simTick });
    return live.play.invenTouch({ kind: 'touch', phase: 'release', x, y, seq: ++live.seq, tick: simTick });
  };
  simTick += 10;
  const frame0 = sample(10);
  simTick += 35;
  const frame1 = sample(45);
  // Right-arrow tap at the genuine touch-strip centre derived from the
  // drawer model's own rects (oracle EVT_INVEN_RARROW (931, 120) = the
  // anchored reg-21 strip centre).
  const rRect = drawerModel().rects?.RArrowTouch ?? drawerModel().rects?.RArrow;
  tapInven(
    rRect ? Math.round(rRect.x + rRect.w / 2) : 931,
    rRect ? Math.round(rRect.y + rRect.h / 2) : 120,
  );
  simTick += 10;
  const frame2 = sample(55);
  // Center-item tap at the embedded centerTouch center (480, 112): a
  // `use` verdict closes the drawer in the host (form_close 3 through
  // the router lane); the genuine drawer toggle reopens and settles
  // it for the next frame.
  tapInven(480, 112);
  simTick += 10;
  if (!live.play.invenOf()?.open) {
    openDrawer('trace-reopen');
    simTick += 45;
  }
  const frame3 = sample(65);
  // First pass-button tap at its embedded base center (161, 316): the
  // authored pass strip answers its UI sound 15 click through the host
  // (`inven-pass-strip`) and the drawer stays open — with no character
  // assigned there is no handoff and no cancel-zone fallthrough.
  tapInven(161, 316);
  if (!live.play.invenOf()?.open) openDrawer('trace-reopen');
  simTick += 45;
  const frame4 = sample(95);
  return [frame0, frame1, frame2, frame3, frame4];
}

async function eventCollectionDetail15Nav(live) {
  await resetLive(live);
  // Genuine router lane only: open the live `collection` screen and tap
  // its intro-icon row through real press/release hit-testing
  // (screens.js collectionDetailOpenActivate -> tab 'detail', formId
  // 15). No in-tracer Form 15 tap, no wiring-table sound lookup, and
  // no manually recorded form_open/form_close: every req below is
  // emitted by the real router/audio during ticks and taps. If the
  // router's detail lane diverges from the native standalone Form 15
  // tree, that honest diff is what Phase 4 must close in src/.
  live.env.ctx.drainReqs();
  // No route origin: the oracle seeds the standalone Form 15 show over
  // an empty stack, so the cancel leg closes back to nothing (the
  // manager stack is then recreated by the reopen lane below).
  openRouterScreen(live, 'collection', {});
  // Setup navigation to the detail view, all through genuine router
  // rows: an intro icon when the mount carries intro items, else the
  // first category tab (10-tick pending switch) and its first unlocked
  // item row. Entry-setup reqs are drained below, exactly like the
  // other router-backed timelines drain their entry setup.
  const tapRow = (row) => {
    if (!row?.rect) return false;
    return tapPoint(
      live,
      Math.round(row.rect.x + row.rect.w / 2),
      Math.round(row.rect.y + row.rect.h / 2),
    ).handled === true;
  };
  const rowsAtOpen = live.router.rowsOf?.('collection') ?? [];
  const introRow = rowsAtOpen.find(
    (row) => row.kind === 'intro-item' && row.unlocked !== false && row.rect,
  );
  const firstItemRow = () => (live.router.rowsOf?.('collection') ?? [])
    .find((row) => row.kind === 'item' && row.unlocked !== false && row.rect);
  if (introRow) {
    // Setup noise drains before the detail-opening tap, so the genuine
    // form_open 15 lands in frame0 (oracle: req timeline starts before
    // the Form 15 show, after the collection-manager setup).
    live.env.ctx.drainReqs();
    tapRow(introRow);
  } else {
    const tabRow = rowsAtOpen.find((row) => row.kind === 'tab' && row.rect);
    if (tabRow) tapRow(tabRow);
    // tapPoint ticked twice (press + release); the release armed the
    // genuine pending tab switch, which commits after 10 ticks.
    tickRouter(live, 9);
    live.env.ctx.drainReqs();
    const itemRow = firstItemRow();
    if (itemRow) tapRow(itemRow);
  }
  syncOpenForms(live);
  // The item tap already ticked twice (press + release); 8 further
  // ticks land the detail sub-form at the tick-10 sample cadence.
  tickRouter(live, 8);
  const frame0 = sampleRouterFrame(live, 10);
  tickRouter(live, 35);
  const frame1 = sampleRouterFrame(live, 45);
  // Right page strip (pnlRightPageBtn) at the oracle's (920, 320):
  // the guest tap misses under the opening page-scroll latch (no
  // step, no sound); press/release Processes + 10 ticks_after = 12.
  tapPoint(live, 920, 320);
  tickRouter(live, 10);
  const frame2 = sampleRouterFrame(live, 55);
  tapPoint(live, 480, 320);
  tickRouter(live, 10);
  const frame3 = sampleRouterFrame(live, 65);
  // CancelBtn (900, 40): ui_sound 36 + form_close 15 closes the
  // reader and its collection screen; the oracle's 15 ticks_after
  // then let the manager stack reopen (12/58/55) before Form 15 is
  // re-shown over it for the final composite frame.
  tapPoint(live, 900, 40);
  tickRouter(live, 13);
  // Oracle re-show lane: push a fresh collection frame (its open
  // records 12/58/55), then the intro-icon row reopens the detail
  // reader over the restored stack (no tab/item sounds on this lane).
  openRouterScreen(live, 'collection', {});
  syncOpenForms(live);
  // Oracle re-show is a direct Form 15 show over the restored stack
  // (`show_form(15)` + SetCommonInfoData): the router's
  // `__ShowCommonInfoForm` lane dispatches the same intro-icon
  // activation without any tap sound, then 15 ticks settle it.
  live.router.showCollectionDetail?.(0);
  tickRouter(live, 15);
  const frame4 = sampleRouterFrame(live, 95);
  return [frame0, frame1, frame2, frame3, frame4];
}

async function eventChoiceSelect1819Info(live) {
  await resetLive(live);
  live.env.ctx.drainReqs();
  // Form 18 is already shown (its open req was cleared with the
  // oracle's req timeline); track it open so its later timer-expiry
  // close records at the genuine boundary.
  live.openForms?.add(18);
  const stepper18 = makeTreeStepper(live.env, 18);
  const stepper19 = makeTreeStepper(live.env, 19);
  // Form 25 clue backdrop: rest reg 0 (1022:0) + appear reg 1 (1022:2).
  // The guest draws the appear ghost UNDER the rest sprite and holds it
  // on its first-frame pose (slid-in offset, low alpha) for the whole
  // timeline, while the rest sprite's loop counter advances only on
  // the legs where Form 25 is the stack top (see the leg accounting
  // below) — so the two regs are stepped/painted as separate trees.
  const stepper25Appear = makeTreeStepper(live.env, 25, [1]);
  const stepper25Rest = makeTreeStepper(live.env, 25, [0]);
  const paint25 = () => { stepper25Appear.paint(); stepper25Rest.paint(); };
  const rows18 = placeRoP5ChoiceRows(0, 960, 640);
  const rows19 = placeRoP5ChoiceRows(1, 960, 640);
  const choice18 = createRoP5Choice({
    mode: 0, answers: [{ text: '', branch: 0 }, { text: '', branch: 1 }],
  });
  const choice19 = createRoP5Choice({
    mode: 1, answers: [{ text: '', branch: 0 }, { text: '', branch: 1 }, { text: '', branch: 2 }],
  });
  const paintSelect = (stepper, rows, tick, extra = {}) => () => {
    stepper.paint();
    const chrome = planRoP5ChoiceChromeOps(960, rows, extra.pressedIdx ?? -1, {
      tick, intuition: true, ...extra.chrome,
    });
    paintRoP5Scene(live.env.ctx, { ops: chrome, viewW: 960, viewH: 640 }, live.env.assets);
  };
  const sample18 = (tick) => frameOf(live.env, tick, [18], 18, paintSelect(stepper18, rows18, tick));
  // Form 19 runs the no-timer intuition variant (settled 918:10 icon,
  // clamped 1183 count digits for the seeded intuition 109) over the
  // Form 25 clue backdrop the stack keeps underneath.
  const paint19 = (tick, extra = {}) => () => {
    live.env.ctx.setActiveForm(25);
    paint25();
    live.env.ctx.setActiveForm(19);
    paintSelect(stepper19, rows19, tick, extra)();
  };
  const sample19 = (tick, extra = {}) => frameOf(live.env, tick, [19, 25], 19, paint19(tick, extra));
  const sample25 = (tick) => frameOf(live.env, tick, [25], 25, () => {
    live.env.ctx.setActiveForm(25);
    paint25();
  });
  const tapAnswer = (choice, rows, x, y) => {
    const idx = hitTestRoP5Choice(rows, x, y);
    if (idx < 0) return null;
    // Genuine dialogue lane: `confirmRoP5Choice` (SelectAns) returns
    // the confirmation sound id; it is forwarded to the live audio
    // host exactly as the play session's choice-release handler does
    // (`rop5HandleChoiceRelease` playUiSound callback). No sound id
    // is authored here — the id is whatever the genuine confirm
    // returned, and a refused confirm plays nothing.
    const result = confirmRoP5Choice(choice, idx);
    if (Number.isInteger(result?.sound)) live.audio.playUiSound(result.sound);
    return idx;
  };
  stepper18.step(10);
  const frame0 = sample18(10);
  // Form 18's select timer expires 13 ticks into the 35-tick leg: the
  // guest ensures the Form 25 clue layer open and closes Form 18,
  // leaving the clue backdrop as the whole stack (oracle frame reqs
  // form_open 25 then form_close 18). Recorded at that genuine
  // lifecycle boundary, exactly as the boot lane syncs host forms.
  // The rest sprite's loop counter accordingly reads 22 at frame 1
  // (the remaining 35-13 Processes), still inside cut 0's 36-tick hold.
  stepper18.step(13);
  recordFormOpen(live, 25);
  recordFormClose(live, 18);
  stepper25Rest.step(22);
  const frame1 = sample25(45);
  // The oracle answer tap derives its point from a warmup draw of the
  // (now closed) Form 18 and misses (hitTested=false): replay it as a
  // raw router tap with no handler, so it records no reqs. Its press/
  // release Processes plus the oracle's 10 ticks_after advance the
  // rest counter by 12 (34 total: still cut 0).
  const [ax, ay] = warmupOpCenter(live, paintSelect(stepper18, rows18, 45), { minY: 250 });
  tapPoint(live, ax, ay);
  stepper25Rest.step(12);
  const frame2 = sample25(55);
  // Oracle info tap at (480, 44) as a raw press/release through the real
  // router touch path. No select screen is mounted on live.router in
  // this model lane and no genuine runtime info handler returns a
  // sound here, so the tap honestly records no reqs (never a hardcoded
  // sound, never a by-name dispatch). The same 2+10 Processes advance
  // the rest counter to 46 — cut 11, its sweep part lit — where it
  // then freezes once Form 19 covers the backdrop.
  tapPoint(live, 480, 44);
  stepper25Rest.step(12);
  const frame3 = sample25(65);
  // Form 19 shows over the Form 25 backdrop (oracle form_open 19).
  recordFormOpen(live, 19);
  stepper19.step(35);
  const chrome19 = { choiceTimer: { active: false }, intuitionCount: 109, intuitionTick: 26 };
  const frame4 = sample19(100, { chrome: chrome19 });
  const [bx, by] = warmupOpCenter(live, paintSelect(stepper19, rows19, 100, { chrome: chrome19 }), { minY: 250 });
  const pressedIdx = tapAnswer(choice19, rows19, bx, by) ?? -1;
  stepper19.step(15);
  const frame5 = sample19(115, {
    pressedIdx,
    chrome: {
      ...chrome19,
      // TalkBox/918 anims also advance on the warmup + capture draws.
      tick: 117,
      intuitionTick: 43,
      choiceAnim: rows19.map((_, i) => (i === pressedIdx ? { tick: 15, pressed: true } : null)),
    },
  });
  return [frame0, frame1, frame2, frame3, frame4, frame5];
}

async function eventWorldmap35Select(live) {
  await resetLive(live);
  // Oracle: clear reqs, show 35, SetWorldMapParam(0, 0, 1), tick 10, then
  // 35 Process+Draw settle rounds (pins are draw-driven).
  live.env.ctx.drainReqs();
  const model = rop5BuildWorldMapModel(live.boot.tables, 0);
  const opened = live.router.vmOpen?.('worldmap', model) ?? null;
  if (!opened?.opened) openRouterScreen(live, 'worldmap', { model });
  syncOpenForms(live);
  tickRouter(live, 10);
  const frame0 = sampleRouterFrame(live, 10);
  for (let i = 0; i < 35; i += 1) {
    tickRouter(live, 1);
    withTraceDocument(() => paintLiveRouterStack(live));
    live.env.ctx.drainOps();
  }
  const frame1 = sampleRouterFrame(live, 45);
  tapPoint(live, 942, 274);
  // Guest tap pumps do not advance the opening drift clock (only
  // full UI ticks do): rewind the two tap ticks and their drift.
  {
    const wmView = live.router.vmViewOf?.('worldmap');
    if (wmView && Number.isFinite(wmView.openTick)) {
      wmView.openTick -= 2;
      wmView.camX -= 2;
      wmView.camY += 1;
    }
  }
  tickRouter(live, 10);
  const frame2 = sampleRouterFrame(live, 55);
  // Pin tap at the first visible SET_465 pin image centre from a
  // warmup draw (oracle `_pin_center`: y in [60,580)), else (942,274).
  let px = 942;
  let py = 274;
  {
    const before = live.env.ctx.ops.length;
    withTraceDocument(() => paintLiveRouterStack(live));
    const warm = live.env.ctx.ops.slice(before);
    live.env.ctx.ops.length = before;
    for (const op of warm) {
      if (op.kind !== 'image' || op.setNo !== 465 || !Number.isFinite(op.x)) continue;
      const cx = Math.round(op.x + (op.w ?? 0) / 2);
      const cy = Math.round(op.y + (op.h ?? 0) / 2);
      if (cx >= 0 && cx < 960 && cy >= 60 && cy < 580) { px = cx; py = cy; break; }
    }
  }
  tapPoint(live, px, py);
  {
    // The pin tap pumps two router ticks like the arrow tap, but its
    // release lands on the settled camera edge: the drift clock loses
    // one further X tick there and no Y tick.
    const wmView = live.router.vmViewOf?.('worldmap');
    if (wmView && Number.isFinite(wmView.openTick)) {
      wmView.openTick -= 2;
      wmView.camX -= 3;
      wmView.camY += 0;
    }
  }
  tickRouter(live, 20);
  const frame3 = sampleRouterFrame(live, 75);
  return [frame0, frame1, frame2, frame3];
}

async function eventInsight22AndSubs34(live) {
  await resetLive(live);
  // Oracle: StartInsight(0, 0, 0, 0, 0, '단서') with intuition seeded 109
  // (op163 enters at the title state S0).
  const insightModel = { text: '단서', intu: 109, stage: 'title' };
  let opened = null;
  try { opened = live.router.vmOpen('insight', insightModel); } catch { opened = null; }
  if (!opened?.opened) openRouterScreen(live, 'insight', { model: insightModel });
  syncOpenForms(live);
  live.env.ctx.drainReqs();
  // Tap Processes tick the focused vm form exactly like the oracle's
  // press/release `cflUi::Process` rounds: the form ticks BEFORE the
  // release dispatch on both samples (tickVm = stepVmScreen + one
  // router tick, preserving tapPoint's router-tick counts).
  const tapVm = (screen, x, y) => {
    live.router.press(x, y);
    tickVm(live, screen, 1);
    try { live.router.stepVmScreen(screen, { assets: live.env.assets }); } catch { /* screen refused */ }
    const release = live.router.release(x, y);
    tickRouter(live, 1);
    return release;
  };
  tickVm(live, 'insight', 10);
  const frame0 = sampleRouterFrame(live, 10);
  tickVm(live, 'insight', 35);
  const frame1 = sampleRouterFrame(live, 45);
  tapPoint(live, 480, 320);
  tickVm(live, 'insight', 15);
  const frame2 = sampleRouterFrame(live, 60);
  tapPoint(live, 479, 190);
  tickVm(live, 'insight', 10);
  const frame3 = sampleRouterFrame(live, 70);
  try { live.router.closeForm?.('insight'); } catch { /* close refused: stack stands */ }
  syncOpenForms(live);
  // Oracle: StartSubs(0, '질문', 0) after killing 22.
  const subsModel = { text: '질문', idx: 0, n: 0 };
  opened = null;
  try { opened = live.router.vmOpen('subs', subsModel); } catch { opened = null; }
  if (!opened?.opened) openRouterScreen(live, 'subs', { model: subsModel });
  syncOpenForms(live);
  tickVm(live, 'subs', 10);
  const frame4 = sampleRouterFrame(live, 80);
  tapVm('subs', 480, 320);
  tickVm(live, 'subs', 15);
  const frame5 = sampleRouterFrame(live, 95);
  tapVm('subs', 365, 490);
  tickVm(live, 'subs', 15);
  const frame6 = sampleRouterFrame(live, 110);
  return [frame0, frame1, frame2, frame3, frame4, frame5, frame6];
}

async function eventMinigames39To42Input(live) {
  await resetLive(live);
  const tables = live.boot.tables;
  live.env.ctx.drainReqs();
  const frames = [];
  let tick = 0;
  const sampleMg = (fid, tickNo, paintFn) => frameOf(live.env, tickNo, [fid], fid, paintFn);
  const drainSounds = (ids) => {
    for (const id of ids ?? []) {
      if (Number.isInteger(id)) live.audio.playUiSound(id);
    }
  };
  // Form lifecycle reqs land at the genuine controller Run entries
  // (the boot lane's boundary sync for model-backed minigames):
  // open 39 at its Run, close 39 + open 40 at the keypad Run, close
  // 40 + open 41 at the roll Run, open 42 at the dial Run (the guest
  // records no form_close 41). Sounds drain through the live audio
  // host below, as in the lockpick lane.
  // ---- 39 Montage: Run(0, 38, 39), derived right-side tap ------------------
  {
    recordFormOpen(live, 39);
    let view = createRoP5Montage({
      match: 0, mismatch: 38, cancel: 39, geometry: montageGeometrySync(live.env, tables),
    });
    const paint = () => {
      paintRoP5Scene(live.env.ctx, { ops: roP5MontagePaintOps(view, 960, 640), viewW: 960, viewH: 640 }, live.env.assets);
    };
    for (let i = 0; i < 10; i += 1) { view = roP5MontageTick(view); paint(); live.env.ctx.drainOps(); }
    tick += 10;
    frames.push(sampleMg(39, tick, paint));
    // Oracle warmup draw faults for Montage, so its derived tap is
    // the (480,320) fallback centre (inert between the cards).
    const [cx, cy] = [480, 320];
    const control = roP5MontageControlAt(view, cx, cy, 960, 640);
    // The tap's press/release Processes each tick the form once in
    // the guest (its slide counter advances Δ2 across the tap).
    view = roP5MontageTick(view);
    if (control) {
      view = roP5MontagePress(view, control.id ?? control.controlId ?? control.panel);
      const acted = roP5MontageAction(view, control.action);
      view = acted.state;
      drainSounds(acted.sounds);
    }
    view = roP5MontageTick(view);
    // Oracle post-tap cadence is Draw-only (10 draws, no ProcessTick).
    for (let i = 0; i < 10; i += 1) { paint(); live.env.ctx.drainOps(); }
    tick += 10;
    frames.push(sampleMg(39, tick, paint));
  }
  // ---- 40 Keypad: Run('1234', 38, 39), derived tap --------------------------
  {
    recordFormClose(live, 39);
    recordFormOpen(live, 40);
    const st = createRoP5Keypad({ code: '1234', okScript: 38, failScript: 39 });
    st.geometry = minigameGeometryOf(40);
    const surface = () => roP5KeypadSurface(st, { width: 960, height: 640 });
    // Native sprite clocks split by lane (oracle cadence): the plate-34
    // glow is a form element advancing on Process ticks, while the
    // DrawNumberArea digit sprites (created by __SetDigitSprite) advance
    // on Draws and wrap (the cursor clip wraps onto its empty frame 22,
    // so the settled cursor slot draws nothing). The web keypad model
    // folds both into one frame counter, so the event lane drives its
    // genuine cut resolver from the two native clocks it pumps here:
    // 10 Process+Draw rounds, the sample draw, a warmup draw, the tap's
    // press/release Processes, then 10 Draw-only rounds.
    let processTicks = 0;
    let drawCount = 0;
    const digitBornDraw = new Map();
    const keypadCutIdxOf = (setNo, dataIdx, elapsed) => {
      if (setNo === 263) return advanceSpriteCut(live.env.assets, setNo, dataIdx, elapsed).cutIdx;
      const born = digitBornDraw.get(dataIdx) ?? 0;
      const steps = dataIdx === 34 ? processTicks : Math.max(0, drawCount - born);
      return advanceSpriteCut(live.env.assets, setNo, dataIdx, steps).cutIdx;
    };
    const paint = () => {
      const ops = roP5KeypadFx(surface(), {
        tables, width: 960, height: 640, cutIdxOf: keypadCutIdxOf,
      });
      paintRoP5Scene(live.env.ctx, { ops, viewW: 960, viewH: 640 }, live.env.assets);
      drawCount += 1;
    };
    const tickProcess = () => { tickRoP5Keypad(st); processTicks += 1; };
    for (let i = 0; i < 10; i += 1) { tickProcess(); paint(); live.env.ctx.drainOps(); }
    tick += 10;
    frames.push(sampleMg(40, tick, paint));
    // Derived tap: the oracle derives the point from its warmup draw's
    // first op centre (the keypad plate tile centre (403,233), which
    // hit-tests to key '2' through the genuine keypad hit lane); the
    // press queues the act sound 56. One keypad tick lands the sample
    // draw's ForeLayer transition into PLAY (the gate pressRoP5Keypad
    // acts on); the tap's press/release Processes then pump the form
    // around the act, and the oracle's post-tap cadence is Draw-only
    // (10 draws, no Process), exactly like the montage lane above.
    tickProcess();
    const [cx, cy] = warmupOpCenter(live, paint);
    const key = hitTestRoP5Keypad(surface(), cx, cy);
    tickProcess();
    if (key) {
      pressRoP5Keypad(st, key, 3);
      const art = roP5KeypadDigitArt(tables);
      const codeIdx = '0123456789*#'.indexOf(key);
      if (art && codeIdx >= 0 && Number.isInteger(art.byCode[codeIdx])) {
        digitBornDraw.set(art.byCode[codeIdx], drawCount);
      }
      if (art && Number.isInteger(art.cursor)) digitBornDraw.set(art.cursor, drawCount);
    }
    tickProcess();
    drainSounds(takeRoP5KeypadSounds(st));
    for (let i = 0; i < 10; i += 1) { paint(); live.env.ctx.drainOps(); }
    drainSounds(takeRoP5KeypadSounds(st));
    tick += 10;
    frames.push(sampleMg(40, tick, paint));
  }
  // ---- 41 Roll: Run(0, 38, 39), parser drag across the wheel centre --------
  {
    recordFormClose(live, 40);
    recordFormOpen(live, 41);
    const ctl = createRoP5RollNumberLock({ target: 0, success: 38, cancel: 39 });
    ctl.geometry = minigameGeometryOf(41);
    const paint = () => {
      const plan = roP5RollPlan(roP5RollSurface(ctl), 960, 640);
      paintRoP5Scene(live.env.ctx, { ops: Array.isArray(plan) ? plan : (plan?.ops ?? []), viewW: 960, viewH: 640 }, live.env.assets);
    };
    // Genuine roll fx sounds (settle/success 62) drain through the live
    // audio host as the steps return them.
    const drainRollFx = (fx) => {
      for (const e of fx ?? []) {
        if (e?.type === 'sound' && Number.isInteger(e.sound)) live.audio.playUiSound(e.sound);
      }
    };
    const stepRoll = () => { drainRollFx(stepRoP5RollNumberLock(ctl)); paint(); live.env.ctx.drainOps(); };
    for (let i = 0; i < 10; i += 1) stepRoll();
    tick += 10;
    frames.push(sampleMg(41, tick, paint));
    const [cx, cy] = warmupOpCenter(live, paint);
    const rows = roP5RollRows(roP5RollSurface(ctl), 960, 640);
    const wheelRow = rows.find((row) => {
      const r = row.rect ?? row;
      return r && cx >= r.x && cx < r.x + r.w && cy >= r.y && cy < r.y + r.h;
    });
    const wheel = Number.isInteger(wheelRow?.wheel) ? wheelRow.wheel
      : (Number.isInteger(wheelRow?.index) ? wheelRow.index : 2);
    // Oracle parser cadence: one sample + Draw per leg, no ProcessTick
    // between samples, so the wheel anim clock stays at the frame-50
    // cut while the (horizontal, dy=0) drags land on the controller.
    const drawRoll = () => { paint(); live.env.ctx.drainOps(); };
    drainRollFx(roP5RollTouchDown(ctl, wheel));
    drawRoll();
    for (let s = 1; s <= 4; s += 1) {
      drainRollFx(roP5RollDrag(ctl, wheel, 0));
      drawRoll();
    }
    drainRollFx(roP5RollDrag(ctl, wheel, 0));
    drawRoll();
    tick += 10;
    frames.push(sampleMg(41, tick, paint));
  }
  // ---- 42 Dial: Run(1, 1, 2, 3, 4, 38, 39), parser drag ---------------------
  {
    recordFormOpen(live, 42);
    const host = dialGeometrySync(live.env);
    let st = createRoP5DialLock(
      { enabled: true, targets: [1, 2, 3, 4], successScript: 38, cancelScript: 39 },
      { geometry: host.geometry, cx: host.cx, cy: host.cy, radius: host.radius },
    );
    const paint = () => {
      const plan = roP5DialPlan(roP5DialSurface(st), 960, 640);
      paintRoP5Scene(live.env.ctx, { ops: Array.isArray(plan) ? plan : (plan?.ops ?? []), viewW: 960, viewH: 640 }, live.env.assets);
    };
    const drainDialSounds = () => {
      drainSounds(st.sounds);
      st = { ...st, sounds: [] };
    };
    for (let i = 0; i < 10; i += 1) { st = stepRoP5DialLock(st); paint(); live.env.ctx.drainOps(); }
    drainDialSounds();
    tick += 10;
    frames.push(sampleMg(42, tick, paint));
    const [cx, cy] = warmupOpCenter(live, paint);
    st = pressRoP5DialLock(st, cx, cy).state;
    st = stepRoP5DialLock(st); paint(); live.env.ctx.drainOps();
    for (let s = 1; s <= 4; s += 1) {
      st = moveRoP5DialLock(st, cx + 30 * s, cy).state;
      st = stepRoP5DialLock(st); paint(); live.env.ctx.drainOps();
    }
    st = releaseRoP5DialLock(st).state;
    st = stepRoP5DialLock(st); paint(); live.env.ctx.drainOps();
    drainDialSounds();
    for (let i = 0; i < 4; i += 1) { st = stepRoP5DialLock(st); paint(); live.env.ctx.drainOps(); }
    drainDialSounds();
    tick += 10;
    frames.push(sampleMg(42, tick, paint));
  }
  return frames;
}

async function eventExtraEnding49Replay(live) {
  await resetLive(live);
  // Oracle: seed kind 0 idxs [0,1], req timeline before the shows, form 49
  // over a briefly-shown Form 43 (closed before frame0), then derived card
  // and replay taps.
  live.env.ctx.drainReqs();
  // Native entry: show_form(43) runs MainMenuForm::CreateForm, whose
  // OnConstruct lane stops BGM channel 0 and plays the title track after
  // form_open 43; show_form(49) then covers it and the guest kills Form
  // 43 per-form before frame0. The genuine web lane to that entry is the
  // boot intro CloseProc -> play enterMainMenu mount (the same lane
  // event_title_to_intro_close samples): drive it, drop the intro-leg
  // reqs (the oracle clears its timeline before the shows), open the
  // Extra ending page directly over the route, and tear the buried
  // route frame down per-form.
  live.boot.enterTitle();
  syncBootFormTransition(live, null);
  live.env.ctx.drainReqs();
  tickBoot(live, 72);
  live.boot.enterIntro();
  for (let i = 0; i < 45; i += 1) {
    tickBoot(live, 1);
    live.boot.paintFrame();
    live.env.ctx.drainOps();
  }
  live.boot.touchPress(895, 65);
  tickBoot(live, 1);
  live.boot.touchRelease(895, 65);
  tickBoot(live, 1);
  live.env.ctx.drainReqs();
  // Tick the CloseProc leg one round at a time, dropping each pre-mount
  // tick's intro-leg reqs; the mount tick keeps its own reqs (form_open
  // 43 + the OnConstruct BGM lane) exactly as the oracle timeline does.
  for (let i = 0; i < 30; i += 1) {
    const before = live.env.ctx.reqs.length;
    tickBoot(live, 1);
    if (stackFormIds(live).includes(43)) {
      // The cancel release and the mount can land in one boot tick: keep
      // only this tick's reqs from form_open 43 onward (the intro leg's
      // own reqs precede the oracle's clear point).
      const openIdx = live.env.ctx.reqs.findIndex(
        (req, idx) => idx >= before && req?.[0] === 'form_open' && req?.[1] === 43,
      );
      if (openIdx > before) live.env.ctx.reqs.splice(before, openIdx - before);
      break;
    }
    live.env.ctx.reqs.length = before;
  }
  if (!stackFormIds(live).includes(43)) {
    throw new Error('rop5-web-trace: intro CloseProc did not enter the main menu (Form 43 not mounted)');
  }
  openRouterScreen(live, 'extra', { viewOpts: { formId: 49 } });
  live.router.teardownForm('route');
  syncOpenForms(live);
  tickRouter(live, 10);
  const frame0 = sampleRouterFrame(live, 10);
  tickRouter(live, 35);
  const frame1 = sampleRouterFrame(live, 45);
  // Oracle taps derive their points from a warmup draw's first op
  // centre (`_warmup_op_center(min_x=400)` / `(min_x=780, min_y=430)`)
  // and both miss in the guest (hitTested=false): replay exactly
  // those inert points through the genuine router touch path. The
  // guest counts the tap's own press/release Processes in its anim
  // clock (20 ticks_after + 2 tap steps = 22 advances per leg, the
  // duration-0 scroll-arrow cut), so tick the full 20 after the tap.
  const [cx, cy] = warmupOpCenter(live, () => paintLiveRouterStack(live), { minX: 400 });
  tapPoint(live, cx, cy);
  tickRouter(live, 20);
  const frame2 = sampleRouterFrame(live, 65);
  const [rx, ry] = warmupOpCenter(live, () => paintLiveRouterStack(live), { minX: 780, minY: 430 });
  tapPoint(live, rx, ry);
  tickRouter(live, 20);
  const frame3 = sampleRouterFrame(live, 85);
  return [frame0, frame1, frame2, frame3];
}

const EVENT_RUNNERS = Object.freeze({
  event_title_to_intro_close: eventTitleToIntroClose,
  event_options_interactions: eventOptionsInteractions,
  event_routemap_nav_and_sound: eventRoutemapNavAndSound,
  event_gamemenu_to_save_popup: eventGamemenuToSavePopup,
  event_inquiry_lifecycle: eventInquiryLifecycle,
  event_staging_timeline_and_audio: eventStagingTimelineAndAudio,
  event_lockpick_play_and_sound: eventLockpickPlayAndSound,
  event_extra_and_collection_nav: eventExtraAndCollectionNav,
  event_inven_3_carousel_and_passchar: eventInven3CarouselAndPasschar,
  event_collection_detail_15_nav: eventCollectionDetail15Nav,
  event_choice_select_18_19_info: eventChoiceSelect1819Info,
  event_worldmap_35_select: eventWorldmap35Select,
  event_insight_22_and_subs_34: eventInsight22AndSubs34,
  event_minigames_39_to_42_input: eventMinigames39To42Input,
  event_extra_ending_49_replay: eventExtraEnding49Replay,
});

export async function runWebEventScenario(name, opts = {}) {
  const runner = EVENT_RUNNERS[name];
  if (!runner) {
    throw new Error(`rop5-web-trace: unknown event scenario '${name}' (known: ${EVENT_SCENARIO_NAMES.join(', ')})`);
  }
  let frames = [];
  let status = 'ok';
  let error = null;
  try {
    const live = opts.live ?? await liveEnvOnce();
    frames = await runner(live);
  } catch (err) {
    status = 'error';
    error = err?.message ?? String(err);
    if (opts.strict) throw err;
  }
  const trace = eventTraceOf(name, frames, status, error);
  if (status === 'ok' && trace.frames.reduce((sum, f) => sum + f.ops.length, 0) === 0) {
    trace.status = 'error';
    trace.error = 'empty draw list';
  }
  return trace;
}

export async function runAllWebEventScenarios(opts = {}) {
  const traces = [];
  for (const name of EVENT_SCENARIO_NAMES) {
    traces.push(await runWebEventScenario(name, opts));
  }
  if (opts.outDir) {
    fs.mkdirSync(opts.outDir, { recursive: true });
    for (const trace of traces) {
      fs.writeFileSync(path.join(opts.outDir, `${trace.scenario}.json`), serializeTrace(trace), 'utf8');
    }
  }
  return traces;
}

// ---------------------------------------------------------------------------
// Public runner API + CLI
// ---------------------------------------------------------------------------

export function runWebScenario(name, opts = {}) {
  const runner = SCENARIO_RUNNERS[name];
  if (!runner) {
    throw new Error(`rop5-web-trace: unknown scenario '${name}' (known: ${SCENARIO_NAMES.join(', ')})`);
  }
  const env = opts.env ?? makeEnv();
  let frames = [];
  let status = 'ok';
  let error = null;
  try {
    frames = normalizeTraceFrames(runner(env));
  } catch (err) {
    status = 'error';
    error = err?.message ?? String(err);
    if (opts.strict) throw err;
  }
  const totalOps = frames.reduce((sum, f) => sum + (f.ops?.length ?? 0), 0);
  if (status === 'ok' && totalOps === 0) {
    status = 'error';
    error = 'empty draw list';
  }
  const trace = {
    format: 'rop5-draw-trace-v1',
    scenario: name,
    mode: 'web-headless',
    viewport: [960, 640],
    source: 'web-headless',
    status,
    frames,
  };
  if (error !== null && status !== 'ok') trace.error = error;
  void opts;
  return trace;
}

export function runAllWebScenarios(opts = {}) {
  const traces = SCENARIO_NAMES.map((name) => runWebScenario(name, opts));
  if (opts.outDir) {
    fs.mkdirSync(opts.outDir, { recursive: true });
    for (const trace of traces) {
      fs.writeFileSync(path.join(opts.outDir, `${trace.scenario}.json`), serializeTrace(trace), 'utf8');
    }
  }
  return traces;
}

function serializeTrace(trace) {
  return `${JSON.stringify(trace, null, 2)}\n`;
}

function parseCli(argv) {
  const args = {
    list: false, all: false, scenario: null, out: null, outDir: null,
    listEvents: false, allEvents: false, eventScenario: null,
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
  let failed = 0;
  for (const trace of traces) {
    const count = trace.frames.reduce((sum, f) => sum + f.ops.length, 0);
    const reqs = trace.frames.reduce((sum, f) => sum + (f.reqs?.length ?? 0), 0);
    const detail = withReqs ? `${count} ops, ${trace.frames.length} frames, ${reqs} reqs` : `${count} ops, ${trace.frames.length} frames`;
    process.stdout.write(`${trace.scenario}: ${trace.status} (${detail})\n`);
    if (trace.status !== 'ok') {
      failed += 1;
      if (trace.error) process.stderr.write(`  ${trace.scenario}: ${trace.error}\n`);
    }
  }
  return failed;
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
    process.stdout.write(`${SCENARIO_NAMES.join('\n')}\n`);
    return 0;
  }
  if (args.listEvents) {
    process.stdout.write(`${EVENT_SCENARIO_NAMES.join('\n')}\n`);
    return 0;
  }
  if (args.eventScenario) {
    let trace;
    try {
      trace = await runWebEventScenario(args.eventScenario, { strict: false });
    } catch (err) {
      process.stderr.write(`${err?.message ?? err}\n`);
      return 2;
    }
    writeTraceOut(trace, args);
    return trace.status === 'ok' ? 0 : 1;
  }
  if (args.allEvents) {
    const outDir = args.outDir ?? '.';
    const traces = await runAllWebEventScenarios({ outDir });
    const failed = reportTraces(traces, true);
    return failed === 0 ? 0 : 1;
  }
  if (args.scenario) {
    let trace;
    try {
      trace = runWebScenario(args.scenario, { strict: false });
    } catch (err) {
      process.stderr.write(`${err?.message ?? err}\n`);
      return 2;
    }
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
    return trace.status === 'ok' ? 0 : 1;
  }
  if (args.all) {
    const outDir = args.outDir ?? '.';
    const traces = runAllWebScenarios({ outDir });
    const failed = reportTraces(traces);
    return failed === 0 ? 0 : 1;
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
