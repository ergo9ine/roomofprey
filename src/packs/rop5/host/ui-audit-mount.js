// @ts-check
/** Inspect-only Pack 5 UI audit mount (`shell._rop5Audit`). Only `documentElement.dataset.inspect === '1'` qualifies. Draws/picks are whitelisted to numeric geometry before storage (no text/values/nested fields), pointer history keeps only the pick key, returned histories are detached, and nothing consumes input or ticks play. */
import { pickRoP5Ui, snapshotRoP5Ui } from './ui-audit.js';
import { mountRoP5AuditPanel } from './ui-audit-panel.js';
const MAX_INPUTS = 32;
const MAX_DRAWS = 200;
const CAPTURE_OPTS = Object.freeze({ capture: true, passive: true });
const DRAW_KINDS = new Set(['image', 'number', 'rect', 'sprite', 'text']);
const NUM_KEYS = Object.freeze(['alpha', 'baseImg', 'cutIdx', 'dataIdx', 'formId', 'h', 'imgNo', 'regIndex', 'setNo', 'w', 'x', 'y']);
const BOX_KEYS = Object.freeze(['box', 'clip', 'srcRect']);
/** Fixed-capacity O(1) FIFO ring buffer. @param {number} capacity */
function createRing(capacity) {
  /** @type {any[]} */ const buf = new Array(capacity);
  let head = 0; let size = 0;
  return {
    /** @param {any} item @returns {void} */
    push(item) {
      if (size < capacity) { buf[(head + size) % capacity] = item; size += 1; return; }
      buf[head] = item; head = (head + 1) % capacity;
    },
    /** Oldest-to-newest array copy. @returns {any[]} */
    toArray() {
      /** @type {any[]} */ const out = new Array(size);
      for (let i = 0; i < size; i += 1) out[i] = buf[(head + i) % capacity];
      return out;
    },
  };
}
/** @param {any} v @returns {boolean} */
function isObj(v) { return Boolean(v) && typeof v === 'object'; }
/** @param {any} v @returns {boolean} */
function isFiniteNum(v) { return typeof v === 'number' && Number.isFinite(v); }
/** @param {any} v @param {number} max @returns {string | null} */
function shortString(v, max) { return typeof v === 'string' && v.length > 0 && v.length <= max ? v : null; }
/** Detached 4-number box/clip/srcRect copy (array or `{x,y,w,h}`), else null. @param {any} v @returns {any} */
function boxOf(v) {
  if (Array.isArray(v)) return v.length === 4 && v.every(isFiniteNum) ? [...v] : null;
  if (!isObj(v)) return null;
  const { x, y, w, h } = v;
  return [x, y, w, h].every(isFiniteNum) ? { x, y, w, h } : null;
}
/** Whitelist a draw op: known short kind, numeric ids/geometry, 4-number box/clip/srcRect; text/values/nested/arbitrary fields dropped, result detached. @param {any} op @returns {any | null} */
export function sanitizeRoP5DrawOp(op) {
  if (!isObj(op) || Array.isArray(op)) return null;
  /** @type {any} */ const out = {};
  if (DRAW_KINDS.has(op.kind)) out.kind = op.kind;
  for (const key of NUM_KEYS) if (isFiniteNum(op[key])) out[key] = op[key];
  for (const key of BOX_KEYS) { const box = boxOf(op[key]); if (box) out[key] = box; }
  return Object.keys(out).length > 0 ? out : null;
}
/** Whitelist a picked node: identity strings, geometry, flags, and numeric ids only. @param {any} node @returns {any | null} */
function sanitizeNode(node) {
  if (!isObj(node)) return null;
  /** @type {any} */ const out = {};
  /** @param {any} v @returns {any} */
  const rect = (v) => { const b = boxOf(v); return !b ? null : Array.isArray(b) ? { x: b[0], y: b[1], w: b[2], h: b[3] } : b; };
  for (const key of ['key', 'name', 'screen', 'source']) { const s = shortString(node[key], 80); if (s) out[key] = s; }
  for (const key of [...NUM_KEYS, 'kind', 'z']) if (isFiniteNum(node[key])) out[key] = node[key];
  if (node.regIndex === null) out.regIndex = null;
  for (const key of ['effectiveClip', 'hitRect', 'rect']) { const r = rect(node[key]); if (r) out[key] = r; }
  if (node.clip === null) out.clip = null; else { const c = rect(node.clip); if (c) out.clip = c; }
  for (const key of ['touchable', 'visible']) if (typeof node[key] === 'boolean') out[key] = node[key];
  return Object.keys(out).length > 0 ? out : null;
}
/** @param {any} state @param {any} base @returns {{ width: number, height: number }} */
function surfaceOf(state, base) {
  for (const cand of [base?.surface, state?.designSurface]) {
    const width = Number(cand?.width); const height = Number(cand?.height);
    if (width > 0 && height > 0) return { width, height };
  }
  return { width: 960, height: 640 };
}
/** @param {any} snap @returns {string | null} top-of-stack screen, or null when unobserved. */
function screenOf(snap) {
  if (!isObj(snap)) return null;
  if (typeof snap.screen === 'string' && snap.screen !== '') return snap.screen;
  const stack = Array.isArray(snap.stack) ? snap.stack : [];
  const top = stack.length > 0 ? stack[stack.length - 1]?.screen : null;
  return typeof top === 'string' && top !== '' ? top : null;
}
/** Project to integer design coords; the rect includes borders, so clientLeft/clientTop are subtracted and content-box size scales to the surface. @param {any} canvas @param {{ width: number, height: number }} surface @param {any} event @returns {{ x: number, y: number } | null} */
function projectPoint(canvas, surface, event) {
  if (!isObj(event)) return null;
  const cx = Number(event.clientX); const cy = Number(event.clientY);
  /** @type {any} */ let rect = null;
  try { rect = canvas?.getBoundingClientRect?.() ?? null; } catch { rect = null; }
  if (Number.isFinite(cx) && Number.isFinite(cy) && rect) {
    const width = Number(canvas.clientWidth) > 0 ? Number(canvas.clientWidth) : Number(rect.width);
    const height = Number(canvas.clientHeight) > 0 ? Number(canvas.clientHeight) : Number(rect.height);
    if (width > 0 && height > 0) {
      const bx = Number.isFinite(Number(canvas.clientLeft)) ? Number(canvas.clientLeft) : 0;
      const by = Number.isFinite(Number(canvas.clientTop)) ? Number(canvas.clientTop) : 0;
      return { x: Math.floor(((cx - Number(rect.left || 0) - bx) * surface.width) / width), y: Math.floor(((cy - Number(rect.top || 0) - by) * surface.height) / height) };
    }
  }
  const ox = Number(event.offsetX); const oy = Number(event.offsetY);
  if (!Number.isFinite(ox) || !Number.isFinite(oy)) return null;
  const cw = Number(canvas?.clientWidth); const ch = Number(canvas?.clientHeight);
  return cw > 0 && ch > 0 ? { x: Math.floor((ox * surface.width) / cw), y: Math.floor((oy * surface.height) / ch) } : { x: Math.floor(ox), y: Math.floor(oy) };
}
/** @param {any} state @param {any} canvas @returns {boolean} only dataset.inspect === '1' qualifies. */
function inspectGranted(state, canvas) {
  const doc = canvas?.ownerDocument ?? state?.doc ?? state?.canvas?.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
  return doc?.documentElement?.dataset?.inspect === '1';
}
/** Mount the inspect UI audit on a shell; null outside inspect mode. @param {{ state?: any, canvas?: any, shell?: any }} [args] @returns {{ dispose: () => void, recordDraw: (op: any) => void } | null} */
export function mountRoP5UiAudit(args = {}) {
  const { state = null, canvas = null, shell = null } = isObj(args) ? args : {};
  if (!inspectGranted(state, canvas)) return null;
  let disposed = false; let seq = 0;
  const inputs = createRing(MAX_INPUTS);
  const draws = createRing(MAX_DRAWS);
  /** @type {Set<any>} */ const timers = new Set();
  /** @returns {any | null} */
  const baseSnapshot = () => { try { const s = snapshotRoP5Ui(state); return isObj(s) ? s : null; } catch { return null; } };
  /** @param {any} op @returns {void} */
  const recordDraw = (op) => {
    if (disposed) return;
    const clean = sanitizeRoP5DrawOp(op);
    if (!clean) return;
    draws.push(clean);
  };
  /** Capture-phase tracking on canvas only: screen-before pre-dispatch, screen-after via a 0 ms timer released on dispose, pick key only. @param {string} type @param {any} event @returns {void} */
  const recordPointer = (type, event) => {
    if (disposed) return;
    try {
      const base = baseSnapshot();
      const point = projectPoint(canvas, surfaceOf(state, base), event);
      if (!point) return;
      let picked = null;
      try { picked = base ? pickRoP5Ui(base, point.x, point.y) : null; } catch { picked = null; }
      const ts = Number(event?.timeStamp);
      /** @type {any} */
      const entry = { seq: seq + 1, type, x: point.x, y: point.y, pickKey: shortString(picked?.key, 80), screenBefore: screenOf(base), screenAfter: null, t: Number.isFinite(ts) ? ts : Date.now() };
      seq += 1; inputs.push(entry);
      const timer = setTimeout(() => { timers.delete(timer); if (!disposed && entry.screenAfter === null) entry.screenAfter = screenOf(baseSnapshot()); }, 0);
      timers.add(timer);
    } catch { /* expected: audit tracking must never break game input */ }
  };
  const audit = Object.freeze({
    /** Detached snapshot: base geometry plus detached sanitized history. @returns {any} */
    snapshot() {
      const base = baseSnapshot();
      const history = { inputs: inputs.toArray().map((e) => ({ ...e })), draws: draws.toArray().map((d) => sanitizeRoP5DrawOp(d)) };
      if (!base) return { version: 1, surface: surfaceOf(state, null), screen: null, stack: [], runtime: {}, nodes: [], targets: [], issues: [], ...history };
      return { ...base, ...history };
    },
    /** Topmost whitelisted node at design coordinates, or null. @param {number} x @param {number} y @returns {any | null} */
    pick(x, y) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      const base = baseSnapshot();
      if (!base) return null;
      try { return sanitizeNode(pickRoP5Ui(base, x, y)); } catch { return null; }
    },
  });
  const onDown = (/** @type {any} */ event) => recordPointer('pointerdown', event);
  const onUp = (/** @type {any} */ event) => recordPointer('pointerup', event);
  let listening = false;
  try {
    if (canvas && typeof canvas.addEventListener === 'function') {
      canvas.addEventListener('pointerdown', onDown, CAPTURE_OPTS);
      canvas.addEventListener('pointerup', onUp, CAPTURE_OPTS);
      listening = true;
    }
  } catch { listening = false; } // expected: a non-DOM canvas keeps snapshot/pick only
  try { if (shell) shell._rop5Audit = audit; } catch { /* expected: a frozen shell mock */ }
  /** @type {(() => void) | null} */ let panelDispose = null;
  try { const d = mountRoP5AuditPanel({ canvas, shell, audit }); if (typeof d === 'function') panelDispose = d; }
  catch { panelDispose = null; } // expected: panel mount is best-effort; audit stays exposed
  /** @returns {void} */
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    if (listening) { try { canvas?.removeEventListener?.('pointerdown', onDown, CAPTURE_OPTS); canvas?.removeEventListener?.('pointerup', onUp, CAPTURE_OPTS); } catch { /* expected: listener teardown */ } }
    try { panelDispose?.(); } catch { /* expected: panel teardown is best-effort */ }
    try { if (shell && shell._rop5Audit === audit) delete shell._rop5Audit; } catch { /* expected: a frozen shell mock */ }
  };
  return Object.freeze({ dispose, recordDraw });
}
