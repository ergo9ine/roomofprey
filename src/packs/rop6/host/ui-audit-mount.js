// @ts-check
/**
 * Inspect only Pack 6 UI audit mount. The audit is exposed as `shell._rop6Audit` and nothing is mounted outside inspect mode. Pointer history keeps design coordinates plus the picked key and the screens before and after dispatch. Draw history keeps transformed destination geometry only. Tracking never consumes input and never alters canvas output.
 */
import { pickRoP6Ui, snapshotRoP6Ui } from './ui-audit.js';
import { mountRoP6AuditPanel } from './ui-audit-panel.js';

const MAX_INPUTS = 32;
const MAX_DRAWS = 200;
const CAPTURE_OPTS = Object.freeze({ capture: true, passive: true });
const DESIGN_W = 1280;
const DESIGN_H = 768;

/**
 * Fixed capacity FIFO ring overwriting the oldest entry in O(1).
 * @param {number} capacity
 * @returns {{ push: (item: any) => void, toArray: () => any[], clear: () => void }}
 */
function createRing(capacity) {
  const cap = Math.floor(Number(capacity));
  const sizeCap = Number.isFinite(cap) && cap > 0 ? cap : 0;
  /** @type {any[]} */ const buf = new Array(sizeCap);
  let head = 0;
  let size = 0;
  return {
    /** @param {any} item @returns {void} */
    push(item) {
      if (sizeCap === 0) return;
      if (size < sizeCap) {
        buf[(head + size) % sizeCap] = item;
        size += 1;
      } else {
        buf[head] = item;
        head = (head + 1) % sizeCap;
      }
    },
    /** @returns {any[]} */
    toArray() {
      /** @type {any[]} */ const out = new Array(size);
      for (let i = 0; i < size; i += 1) out[i] = buf[(head + i) % sizeCap];
      return out;
    },
    /** @returns {void} */
    clear() {
      size = 0;
      head = 0;
      buf.fill(undefined);
    },
  };
}

/** @param {any} v @returns {boolean} */
function isObj(v) { return Boolean(v) && typeof v === 'object'; }

/** @param {any} v @returns {boolean} */
function isFiniteNum(v) { return typeof v === 'number' && Number.isFinite(v); }

/** @param {any} v @param {number} max @returns {string | null} */
function shortString(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= max ? v : null; }

/** Detached finite box copy or null. @param {any} v @returns {{ x: number, y: number, w: number, h: number } | null} */
function boxOf(v) {
  if (Array.isArray(v)) return v.length === 4 && v.every(isFiniteNum) ? { x: v[0], y: v[1], w: v[2], h: v[3] } : null;
  if (!isObj(v)) return null;
  const { x, y, w, h } = v;
  return [x, y, w, h].every(isFiniteNum) ? { x, y, w, h } : null;
}

/** Whitelisted detached copy of one picked node. @param {any} node @returns {any | null} */
function sanitizeNode(node) {
  if (!isObj(node)) return null;
  const rect = boxOf(node.rect);
  if (!rect) return null;
  /** @type {any} */ const out = {};
  const key = shortString(node.key, 128);
  if (key) out.key = key;
  if (isFiniteNum(node.formId)) out.formId = node.formId;
  for (const field of ['offset', 'regIndex', 'kind']) {
    if (node[field] === null || isFiniteNum(node[field])) out[field] = node[field];
  }
  const name = shortString(node.name, 128);
  if (name) out.name = name;
  else if (node.name === null) out.name = null;
  out.rect = rect;
  out.clip = node.clip === null ? null : boxOf(node.clip);
  for (const field of ['visible', 'touchable']) {
    if (typeof node[field] === 'boolean' || node[field] === null) out[field] = node[field];
  }
  const source = shortString(node.source, 32);
  if (source) out.source = source;
  return out;
}

/** Design size from a snapshot surface or the session design value. @param {any} c @param {any} base @returns {{ width: number, height: number }} */
function surfaceOf(c, base) {
  for (const cand of [base?.surface, c?.designSurface, c?.design]) {
    const width = Number(cand?.width ?? cand?.w);
    const height = Number(cand?.height ?? cand?.h);
    if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) return { width, height };
  }
  return { width: DESIGN_W, height: DESIGN_H };
}

/** Session abort signal from a controller or a direct signal mock. @param {any} c @returns {any} */
function signalOf(c) {
  const sig = c?.sessionAbort?.signal;
  if (sig) return sig;
  const direct = c?.sessionAbort;
  return direct && typeof direct === 'object' ? direct : null;
}

/** Screen label from a base snapshot or null when unobserved. @param {any} snap @returns {string | null} */
function screenOf(snap) {
  if (!isObj(snap)) return null;
  if (typeof snap.screen === 'string' && snap.screen !== '') return snap.screen;
  const stack = Array.isArray(snap.stack) ? snap.stack : [];
  const top = stack.length > 0 ? stack[stack.length - 1]?.screen : null;
  return typeof top === 'string' && top !== '' ? top : null;
}

/**
 * Capture target ahead of the canvas when a parent can listen.
 * An earlier capture listener on the parent observes a genuine canvas tap
 * before a canvas consumer stops immediate propagation.
 * @param {any} canvas @returns {any}
 */
function captureTargetOf(canvas) {
  for (const cand of [canvas?.parentNode, canvas?.parentElement]) {
    if (isObj(cand) && typeof cand.addEventListener === 'function') return cand;
  }
  return canvas ?? null;
}

/**
 * Wire passive pointer capture into the audit recorder.
 * A parent capture target observes a canvas tap before canvas consumers run.
 * Cleanup removes exactly the callbacks registered here.
 * @param {any} canvas
 * @param {(type: string, event: any) => void} record
 * @returns {() => void}
 */
function wirePointerCapture(canvas, record) {
  const listenTarget = captureTargetOf(canvas);
  const onParent = listenTarget !== null && listenTarget !== canvas;
  /** @param {any} event @returns {void} */
  const onDown = (event) => {
    if (onParent && event?.target !== canvas) return;
    record('pointerdown', event);
  };
  /** @param {any} event @returns {void} */
  const onUp = (event) => {
    if (onParent && event?.target !== canvas) return;
    record('pointerup', event);
  };
  let listening = false;
  try {
    if (typeof listenTarget?.addEventListener === 'function') {
      listenTarget.addEventListener('pointerdown', onDown, CAPTURE_OPTS);
      listening = true;
      listenTarget.addEventListener('pointerup', onUp, CAPTURE_OPTS);
    }
  } catch { /* expected: a partial registration still removes the down handler */ }
  return () => {
    if (!listening) return;
    listening = false;
    try { listenTarget?.removeEventListener?.('pointerdown', onDown, CAPTURE_OPTS); } catch { /* expected: pointer cleanup stays best effort */ }
    try { listenTarget?.removeEventListener?.('pointerup', onUp, CAPTURE_OPTS); } catch { /* expected: pointer cleanup stays best effort */ }
  };
}

/** Inspect gate requiring the strict document marker and no explicit session opt out. @param {any} c @param {any} canvas @returns {boolean} */
function inspectGranted(c, canvas) {
  if (c?.INSPECT === false || c?.inspect === false) return false;
  try {
    const doc = canvas?.ownerDocument ?? c?.doc ?? (typeof document !== 'undefined' ? document : null);
    return doc?.documentElement?.dataset?.inspect === '1';
  } catch { return false; }
}

/** CSS point from the session helper when the event carries client coordinates. @param {any} c @param {any} event @returns {any} */
function canvasCssPoint(c, event) {
  const touch = event?.touches?.[0];
  const hasClient = isFiniteNum(event?.clientX) && isFiniteNum(event?.clientY);
  const hasTouch = isFiniteNum(touch?.clientX) && isFiniteNum(touch?.clientY);
  return hasClient || hasTouch ? c.canvasPoint(event) : null;
}

/** Scale a CSS point to design coordinates. @param {any} canvas @param {{ width: number, height: number }} surface @param {any} css @returns {{ x: number, y: number }} */
function scaledCssPoint(canvas, surface, css) {
  const cw = Number(canvas?.clientWidth);
  const ch = Number(canvas?.clientHeight);
  return cw > 0 && ch > 0
    ? { x: Math.floor((css.x * surface.width) / cw), y: Math.floor((css.y * surface.height) / ch) }
    : { x: Math.floor(css.x), y: Math.floor(css.y) };
}

/** Design point through the live session helpers when the event carries client coordinates. @param {any} c @param {any} canvas @param {{ width: number, height: number }} surface @param {any} event @returns {{ x: number, y: number } | null} */
function helperPoint(c, canvas, surface, event) {
  if (typeof c?.canvasPoint !== 'function') return null;
  try {
    const css = canvasCssPoint(c, event);
    if (!isFiniteNum(css?.x) || !isFiniteNum(css?.y)) return null;
    if (typeof c?.rop6ToDesign === 'function') {
      const p = c.rop6ToDesign(css);
      return isFiniteNum(p?.x) && isFiniteNum(p?.y) ? { x: Math.floor(p.x), y: Math.floor(p.y) } : null;
    }
    return scaledCssPoint(canvas, surface, css);
  } catch { return null; }
}

/** Canvas border widths or zero when unreported. @param {any} canvas @returns {{ x: number, y: number }} */
function borderOf(canvas) {
  return {
    x: Number.isFinite(Number(canvas?.clientLeft)) ? Number(canvas.clientLeft) : 0,
    y: Number.isFinite(Number(canvas?.clientTop)) ? Number(canvas.clientTop) : 0,
  };
}

/** CSS content size from the canvas with rect fallback. @param {any} canvas @param {any} rect @returns {{ width: number, height: number }} */
function cssSizeOf(canvas, rect) {
  return {
    width: Number(canvas?.clientWidth) > 0 ? Number(canvas.clientWidth) : Number(rect.width),
    height: Number(canvas?.clientHeight) > 0 ? Number(canvas.clientHeight) : Number(rect.height),
  };
}

/** Design point from bounding rect and content size with border adjustment. @param {any} canvas @param {{ width: number, height: number }} surface @param {any} event @returns {{ x: number, y: number } | null} */
function rectPoint(canvas, surface, event) {
  /** @type {any} */ let rect = null;
  try { rect = canvas?.getBoundingClientRect?.() ?? null; } catch { rect = null; }
  const touch = event.touches?.[0];
  const cx = isFiniteNum(event.clientX) ? event.clientX : touch?.clientX;
  const cy = isFiniteNum(event.clientY) ? event.clientY : touch?.clientY;
  if (!rect || !isFiniteNum(cx) || !isFiniteNum(cy)) return null;
  const size = cssSizeOf(canvas, rect);
  if (!(size.width > 0 && size.height > 0)) return null;
  const border = borderOf(canvas);
  return {
    x: Math.floor(((cx - Number(rect.left || 0) - border.x) * surface.width) / size.width),
    y: Math.floor(((cy - Number(rect.top || 0) - border.y) * surface.height) / size.height),
  };
}

/** Design point from offset coordinates. @param {any} canvas @param {{ width: number, height: number }} surface @param {any} event @returns {{ x: number, y: number } | null} */
function offsetPoint(canvas, surface, event) {
  const ox = Number(event.offsetX);
  const oy = Number(event.offsetY);
  if (!Number.isFinite(ox) || !Number.isFinite(oy)) return null;
  const cw = Number(canvas?.clientWidth);
  const ch = Number(canvas?.clientHeight);
  return cw > 0 && ch > 0
    ? { x: Math.floor((ox * surface.width) / cw), y: Math.floor((oy * surface.height) / ch) }
    : { x: Math.floor(ox), y: Math.floor(oy) };
}

/** Design point from client rect coordinates with offset fallback. @param {any} canvas @param {{ width: number, height: number }} surface @param {any} event @returns {{ x: number, y: number } | null} */
function manualPoint(canvas, surface, event) {
  if (!isObj(event)) return null;
  return rectPoint(canvas, surface, event) ?? offsetPoint(canvas, surface, event);
}

/** Mapped rect through the current transform and the backing to design scale. @param {any} ctx @param {any} canvas @param {{ width: number, height: number }} design @param {{ x: number, y: number, w: number, h: number }} rect @returns {{ x: number, y: number, w: number, h: number }} */
function transformedRect(ctx, canvas, design, rect) {
  const { x, y, w, h } = rect;
  let a = 1; let b = 0; let cc = 0; let d = 1; let e = 0; let f = 0;
  try {
    const t = typeof ctx?.getTransform === 'function' ? ctx.getTransform() : null;
    if (isObj(t)) {
      if (isFiniteNum(t.a)) a = t.a;
      if (isFiniteNum(t.b)) b = t.b;
      if (isFiniteNum(t.c)) cc = t.c;
      if (isFiniteNum(t.d)) d = t.d;
      if (isFiniteNum(t.e)) e = t.e;
      if (isFiniteNum(t.f)) f = t.f;
    }
  } catch { /* expected: transform absence keeps the identity mapping */ }
  const xs = [];
  const ys = [];
  for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
    xs.push(a * px + cc * py + e);
    ys.push(b * px + d * py + f);
  }
  const bwCand = canvas?.width ?? ctx?.canvas?.width;
  const bhCand = canvas?.height ?? ctx?.canvas?.height;
  const bw = Number(bwCand);
  const bh = Number(bhCand);
  const sx = Number.isFinite(bw) && bw > 0 ? design.width / bw : 1;
  const sy = Number.isFinite(bh) && bh > 0 ? design.height / bh : 1;
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return { x: minX * sx, y: minY * sy, w: (maxX - minX) * sx, h: (maxY - minY) * sy };
}

/** Intrinsic image size without retaining the image reference. @param {any} img @returns {{ w: number, h: number }} */
function intrinsicSize(img) {
  const wCand = [img?.naturalWidth, img?.videoWidth, img?.width].find(isFiniteNum);
  const hCand = [img?.naturalHeight, img?.videoHeight, img?.height].find(isFiniteNum);
  return { w: wCand ?? 0, h: hCand ?? 0 };
}

/** Destination geometry for a drawImage call or null for malformed arguments. @param {any} ctx @param {any} canvas @param {{ width: number, height: number }} design @param {any[]} args @returns {any} */
function imageDrawGeom(ctx, canvas, design, args) {
  let x; let y; let w; let h;
  if (args.length >= 9) { x = args[5]; y = args[6]; w = args[7]; h = args[8]; }
  else if (args.length === 5) { x = args[1]; y = args[2]; w = args[3]; h = args[4]; }
  else if (args.length === 3) { x = args[1]; y = args[2]; ({ w, h } = intrinsicSize(args[0])); }
  else return null;
  if (![x, y, w, h].every(isFiniteNum)) return null;
  return transformedRect(ctx, canvas, design, { x, y, w, h });
}

/** Geometry for a fillRect call or null for malformed arguments. @param {any} ctx @param {any} canvas @param {{ width: number, height: number }} design @param {any[]} args @returns {any} */
function rectDrawGeom(ctx, canvas, design, args) {
  if (args.length < 4) return null;
  const [x, y, w, h] = args;
  if (![x, y, w, h].every(isFiniteNum)) return null;
  return transformedRect(ctx, canvas, design, { x, y, w, h });
}

/** Install one reversible instance wrapper when assignment is possible. @param {any[]} wraps @param {any} ctx @param {string} key @param {(args: any[]) => any} geomFor @param {(entry: any) => void} record @returns {void} */
function wrapDrawMethod(wraps, ctx, key, geomFor, record) {
  /** @type {any} */ let original = null;
  try { original = ctx?.[key]; } catch { return; }
  if (typeof original !== 'function') return;
  /** @this {any} */
  const wrapper = function (/** @type {any[]} */ ...args) {
    let geom = null;
    try { geom = geomFor(args); } catch { geom = null; }
    const result = original.apply(this, args);
    if (geom && [geom.x, geom.y, geom.w, geom.h].every(isFiniteNum)) {
      record({ kind: key === 'drawImage' ? 'image' : 'rect', x: geom.x, y: geom.y, w: geom.w, h: geom.h });
    }
    return result;
  };
  let wasOwn = false;
  try { wasOwn = Object.prototype.hasOwnProperty.call(ctx, key); } catch { wasOwn = false; }
  try { ctx[key] = wrapper; } catch { return; }
  let installed = null;
  try { installed = ctx[key]; } catch { installed = null; }
  if (installed === wrapper) wraps.push({ key, original, wrapper, wasOwn });
}

/** Restore wrapped methods only where the installed wrapper is still current. @param {any[]} wraps @param {any} ctx @returns {void} */
function restoreWraps(wraps, ctx) {
  for (const wrap of wraps) {
    try {
      if (ctx?.[wrap.key] !== wrap.wrapper) continue;
      if (!wrap.wasOwn) {
        try { delete ctx[wrap.key]; } catch { /* expected: removal falls back to reassignment */ }
      }
      if (ctx[wrap.key] === wrap.wrapper) ctx[wrap.key] = wrap.original;
    } catch { /* expected: a replaced method stays untouched */ }
  }
  wraps.length = 0;
}

/**
 * Mount the inspect only UI audit on a live Pack 6 session context.
 * Returns a teardown function or null outside inspect mode.
 * @param {any} c Live session context with canvas and shell.
 * @returns {(() => void) | null}
 */
export function mountRoP6UiAudit(c) {
  if (!isObj(c)) return null;
  const canvas = c.canvas ?? null;
  const shell = c.shell ?? null;
  if (!inspectGranted(c, canvas)) return null;
  const signal = signalOf(c);
  if (signal?.aborted) return null;
  const ctx = c.ctx2d ?? c.ctx ?? null;
  const design = surfaceOf(c, null);
  let disposed = false;
  const inputs = createRing(MAX_INPUTS);
  const draws = createRing(MAX_DRAWS);
  /** @type {Set<any>} */ const timers = new Set();
  /** @type {any[]} */ const wraps = [];
  /** @type {(() => void) | null} */ let panelTeardown = null;
  /** @type {(() => void) | null} */ let unwirePointer = null;
  let abortListening = false;

  /** @returns {any | null} */
  const baseSnapshot = () => {
    try { const s = snapshotRoP6Ui(c); return isObj(s) ? s : null; } catch { return null; }
  };

  /** @param {string} type @param {any} event @returns {void} */
  const recordPointer = (type, event) => {
    if (disposed) return;
    try {
      const base = baseSnapshot();
      const point = helperPoint(c, canvas, surfaceOf(c, base), event) ?? manualPoint(canvas, surfaceOf(c, base), event);
      if (!point) return;
      let pickKey = null;
      if (base) {
        try { pickKey = shortString(pickRoP6Ui(base, point.x, point.y)?.key, 128); } catch { pickKey = null; }
      }
      /** @type {any} */ const entry = { type, x: point.x, y: point.y, pickKey, screenBefore: screenOf(base), screenAfter: null };
      inputs.push(entry);
      if (typeof setTimeout === 'function') {
        const timer = setTimeout(() => {
          timers.delete(timer);
          if (!disposed && entry.screenAfter === null) entry.screenAfter = screenOf(baseSnapshot());
        }, 0);
        timers.add(timer);
      }
    } catch { /* expected: audit tracking never breaks game input */ }
  };

  /** @param {any} entry @returns {void} */
  const recordDraw = (entry) => {
    if (disposed || !isObj(entry)) return;
    if (![entry.x, entry.y, entry.w, entry.h].every(isFiniteNum)) return;
    draws.push({ kind: entry.kind, x: entry.x, y: entry.y, w: entry.w, h: entry.h });
  };

  const audit = Object.freeze({
    /** Detached base snapshot plus detached input and draw history. @returns {any} */
    snapshot() {
      const history = {
        inputs: inputs.toArray().map((entry) => ({ ...entry })),
        draws: draws.toArray().map((entry) => ({ ...entry })),
      };
      const base = disposed ? null : baseSnapshot();
      if (!base) {
        return {
          format: 'rop6-ui-audit-v1',
          surface: { ...design },
          mode: null, screen: null, patchMode: null,
          stack: [], nodes: [], targets: [], issues: [],
          ...history,
        };
      }
      return { ...base, ...history };
    },
    /** Whitelisted topmost node at design coordinates or null. @param {number} x @param {number} y @returns {any | null} */
    pick(x, y) {
      if (disposed || !isFiniteNum(x) || !isFiniteNum(y)) return null;
      const base = baseSnapshot();
      if (!base) return null;
      try { return sanitizeNode(pickRoP6Ui(base, x, y)); } catch { return null; }
    },
  });

  /** @returns {void} */
  function onAbort() { teardown(); }

  /** @returns {void} */
  function teardown() {
    if (disposed) return;
    disposed = true;
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    inputs.clear();
    draws.clear();
    try { if (abortListening) signal?.removeEventListener?.('abort', onAbort); } catch { /* expected: abort listener cleanup stays best effort */ }
    abortListening = false;
    try { unwirePointer?.(); } catch { /* expected: listener cleanup stays best effort */ }
    unwirePointer = null;
    restoreWraps(wraps, ctx);
    try { panelTeardown?.(); } catch { /* expected: panel cleanup stays best effort */ }
    panelTeardown = null;
    try { if (shell && shell._rop6Audit === audit) delete shell._rop6Audit; } catch { /* expected: a frozen shell stays untouched */ }
  }

  unwirePointer = wirePointerCapture(canvas, recordPointer);


  wrapDrawMethod(wraps, ctx, 'drawImage', (args) => imageDrawGeom(ctx, canvas, design, args), recordDraw);
  wrapDrawMethod(wraps, ctx, 'fillRect', (args) => rectDrawGeom(ctx, canvas, design, args), recordDraw);

  try { if (shell && (typeof shell === 'object' || typeof shell === 'function')) shell._rop6Audit = audit; } catch { /* expected: a frozen shell keeps snapshot access unavailable */ }

  try {
    const panelDispose = mountRoP6AuditPanel({ canvas, shell, audit });
    if (typeof panelDispose === 'function') panelTeardown = panelDispose;
  } catch { panelTeardown = null; }

  try {
    if (signal && typeof signal.addEventListener === 'function') {
      signal.addEventListener('abort', onAbort, { once: true });
      abortListening = true;
    }
  } catch { abortListening = false; }
  if (signal?.aborted) teardown();

  return teardown;
}
