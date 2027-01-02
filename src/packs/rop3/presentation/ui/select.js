// @ts-check
/* RoP3 host ADAPTER — op87..90 SELECT popup (EventMgr owner).
 *
 *  Owns the `wait === 'select'` TAP branch (answering by touch through the VM's
 *  EXISTING verbs) and live painting via `paintRoP3SelectBar` (`render/selectbar.js`),
 *  while keeping `plan()` null as the pure-geometry test contract.
 *
 *  Native order (touch head @0x49878-0x4990c + row loop @0x41dc4):
 *   1. select-live gate (`bl isSelectPopup @0x41a30`) + answered guard;
 *   2. RIGHT-corner back zone FIRST (`bl @0x6dde8 @0x498c4`; hit posts key
 *      -16 `mvn r0,#0xf @0x498d0`); a miss falls to `bl @0x41dc4 @0x4990c`;
 *   3. row rects (boxX, y_i, 193, rowH), inclusive (`bl @0x6dd80 @0x41eec`):
 *      non-current row MOVES the cursor (`strhne @0x41f10`), current row
 *      posts key -5 (`mvn r0,#4 @0x41f24`) which commits by switch id
 *      (`sub #0x59 @0x48d00` -> `setSelectSwitch @0x4ee54`).
 *  The LEFT-corner zone (@0x6de58) is deliberately NOT consulted: on the
 *  select-live path the touch head never calls it (gate @0x6dec4 / combo
 *  @0x6df20 serve other paths, keys 35/42).
 *
 *  ctx.session SEAM (all optional, guarded via callSeam):
 *   selectState() -> null | { options:[{labelText}], selected, closePhase,
 *                               id, opcode }
 *   selectShift(delta)       move cursor by delta (VM moveSelectCursor —
 *                            the ONLY move verb the VM exposes; there is no
 *                            pickSelectRow. The verb wraps modulo the row
 *                            count (MenuFrame_shiftRow @0x7784c); a tap's
 *                            delta = row - cursor lands exactly because the
 *                            native strhne target @0x41f10 is in range, so
 *                            end state == native move).
 *   selectConfirm(row, id, via)   two-tap confirm (VM beginSelectConfirm; the id
 *                            is the occurrence guard, same as OK/timeout).
 *   selectBack()             back zone / key -16 (host-owned; app wires it
 *                            when the select surface mounts — src/app.js is
 *                            NOT this job's file).
 *
 *  LIVE-AT-TAP inputs (never baked — W/H are DEVICE-DERIVED halfwords):
 *   ctx.deviceSize()   -> { W, H } (REQUIRED, read fresh on EVERY tap AND
 *                         every geometry build; absent => 'no-device-size',
 *                         fail closed).
 *   ctx.selectM()      -> M halfword (REQUIRED for boxY arms B/C only —
 *                         op 89/90; the writer is unlocated so a missing M
 *                         fails closed instead of guessing; arm A ignores M).
 *   ctx.selectContentH() -> contentH px (REQUIRED for arms B/C only; the
 *                         closed form via bl @0x7745c is refused, so the
 *                         caller supplies it — e.g. a future VM seam — and
 *                         its absence fails closed).
 *   ctx.selectRowHs()  -> [rowH, ...] measured per-row heights in px
 *                         (REQUIRED; rowH = L*F+11+5*(L-1) needs the refused
 *                         factor byte F, so heights are supplied, never
 *                         synthesized. Absent => 'need-row-heights').
 *   ctx.selectFrameNo()  -> host 50 ms slice count, non-negative int
 *                         (PAINT ONLY; the MainFrame_Process twin feeding
 *                         the clock's 0x11 blink gate — units = frameNo
 *                         mod 10 <= 4 @0x420d0/@0x420d4. Absent => 0x11
 *                         fails closed by name, 0x12 still lands).
 *   Any of the above may also be a plain value instead of a function.
 *
  *  PAINT COMMITTED (words2 decode, .analysis/rop3/select-paint-build.md):
 *  drawPlan() builds the placed plan when the live screen inputs are on the
 *  ctx (see `deviceCenter` below): backdrop -> divider -> cursor-coloured
 *  row texts -> STimer clock, every position from live W/H/CX, nothing
 *  baked. paint() EXECUTES that plan onto ctx.ctx (via
 *  paintRoP3SelectBar) when a 2D context is present, publishes the
 *  row-rect audit JSON on `rop3SelectPaint` (the pack-2 pattern: touch
 *  cases derive tap points from painted rects, never from guessed
 *  coordinates) and returns null (pure-geometry adapter mirror uses drawPlan()).
 *  Without the live screen the plan degrades to row-rects-only (text
 *  placed:false) and nothing paints — an input refusal listed on the plan,
 *  never a baked default. Answered state (closePhase != 0) refuses a plan:
 *  the close fade table is unlocated, so no paint is described rather than
 *  a default. The clock digit cells ARE SERVED: sprite 0x11/0x12 = children
 *  17/18 (9x5/15x8) of `i/MGR_GUI` (manifest rec 82), the `_cGUIImage` Gbm
 *  bank ([GOT+0x5a4] @0xbcba8, Gbm_getGbm `bl @0x5a374` @0x420f0/@0x42184,
 *  loaded by Gbm_CreateGbmData @0x50e24 from the name literal @0x9ff50;
 *  NOT i/IMG_STIMER — that goes to STimer+0x458 via GM_LoadImage @0x42a64).
 *  The host supplies `paintAssets().clockBank` (the record's children in
 *  manifest order) or an explicit `clockSprites` pair; with neither the
 *  clock fails closed ON ITS OWN, by the record NAME.
 *
 *  Extra paint-time inputs (all live, never baked):
 *   ctx.deviceCenter()   -> { CX, CY } (the _lcdG +0x48/+0x4a halfwords).
 *                         CX PLACES the text/divider arms (@0x47520/
 *                         @0x47740 — DEVICE-DERIVED); absent => the plan
 *                         degrades unplaced (no pixels, no guesses). CY
 *                         feeds zero pinned paint words — carried for the
 *                         host, deliberately unused here.
 *   ctx.paintAssets()    -> { font?, clockBank?: [i/MGR_GUI children in
 *                         manifest order] , clockSprites?: { 0x11, 0x12 } }
 *                         for the canvas painter (absent font => plain-font
 *                         paint; absent BOTH clock seams => clock refused
 *                         by record name; clockSprites wins over clockBank).
 *  selectState() may additionally carry the STimer the VM already runs
 *  (rop3-timer-map-faithful): timerLimitMs/timerElapsedMs/timerShow/timerLoaded
 *  => the native EventMgr_drawSTimer list at (CX-0x3b, rows end) through
 *  rop3STimerDraw; without them the plan degrades to the old `['stimer',x,y]`
 *  placeholder, which the painter refuses. Untimed (totalSec <= 0) or absent
 *  => no clock op. The 0x11 blink gate runs on ctx.selectFrameNo (the
 *  MainFrame_Process twin), NOT on the countdown.
 *
 *  Dataset keys: rop3Select (open/closed), rop3SelectSel, rop3SelectOp,
 *  rop3SelectTap, rop3SelectError, rop3SelectPaint (row-rect audit JSON).
 */
import { selectBackZoneAt, ROP3_SELECT } from '../render/select.js';
import { makePublisher, callSeam as callSeamBase, clientPointer, jsonCap } from '../../../../platform/shell/surface-contract.js';
// [rop3-parity-select] the native popup words / drawSelectBar / checkTouchSelect
import {
  rop3SelectPopup, rop3SelectTouchRects, rop3SelectTouch, rop3SelectDrawPlan, paintRoP3SelectBar,
} from '../render/select-bar.js';
import { rop3STimerSeconds } from '../../domain/select-timer.js';
import {
  dmFillRectBlendingAlphaRGB3, dmFillRectAlphaRGB, rop3Css565, dmFillRectRGB, dmFillRectBlendingRGB3, rop3MenuFrameRoundLineRect,
} from '../render/prim565.js';
import { rop3Cells, rop3DrawWalk, rop3DrawGlyph } from '../render/textbox.js';

/** @type {any} */
const callSeam = callSeamBase;

/**
 * @param {any} source
 * @param {any} name
 * @returns {any}
 */
function liveValue(source, name) {
  if (typeof source === 'function') return source();
  return source ?? null;
}

/** @param {any} ctx */
function selStateOf(ctx) {
  const sel = callSeam(ctx.session, 'selectState');
  return sel && Array.isArray(sel.options) && sel.options.length >= 2 ? sel : null;
}

/** @param {any} ctx */
function selDeviceSize(ctx) {
  const v = liveValue(ctx.deviceSize, 'deviceSize');
  if (!v || !Number.isInteger(v.W) || !Number.isInteger(v.H)) return null;
  return { W: v.W, H: v.H };
}

/** @param {any} ctx */
function selDeviceCenter(ctx) {
  const v = liveValue(ctx.deviceCenter, 'deviceCenter');
  if (!v || !Number.isInteger(v.CX)) return null;
  return { CX: v.CX, CY: Number.isInteger(v.CY) ? v.CY : null };
}

/** @param {any} sel */
const selLabelsOf = (sel) => sel.options.map((/** @type {any} */ o) => String(o?.labelText ?? ''));

/** @param {any} sel */
const selCursorOf = (sel) => (Number.isInteger(sel.selected) ? sel.selected : sel.options.length);

/** @param {any} s @param {any} sel @returns {any} */
function selGeometryFor(s, sel) {
  const size = selDeviceSize(s.ctx);
  if (!size) {
    const failure = 'no-device-size';
    s.publish('rop3SelectError', `rop3 select: ${failure} (ctx.deviceSize() must supply live {W,H} at tap time)`);
    return { failure };
  }
  const M = liveValue(s.ctx.selectM, 'selectM');
  try {
    const labels = selLabelsOf(sel);
    const popup = rop3SelectPopup({ op: sel.opcode, labels, lcdW: size.W, lcdH: size.H, showY: Number.isInteger(M) ? M : null, policy: s.ctx.policy ?? null });
    const rows = rop3SelectTouchRects(popup, labels, s.ctx.policy ?? null);
    s.publish('rop3SelectError', '');
    return { geometry: { op: sel.opcode, boxX: popup.x, boxY: popup.y, popup, labels, rows } };
  } catch (error) {
    const failure = /showy/i.test(String(/** @type {any} */ (error)?.message)) ? 'need-m' : `geometry:${String(/** @type {any} */ (error)?.message ?? error)}`;
    s.publish('rop3SelectError', `rop3 select: ${failure}`);
    return { failure };
  }
}

/** @param {any} s @param {any} sel @param {any} advanceMs @param {any} drawNowMs @returns {any} */
function selDrawPlanFor(s, sel, advanceMs = 0, drawNowMs = null) {
  const built = selGeometryFor(s, sel);
  if (!built.geometry) return built;
  const center = selDeviceCenter(s.ctx);
  const size = selDeviceSize(s.ctx);
  const timed = Number.isInteger(sel.timerTotalSec) && sel.timerTotalSec > 0 && Number.isFinite(sel.timerLimitMs);
  let pending = 0;
  if (sel.timerPaused !== true) {
    const drawNow = Number.isFinite(drawNowMs) ? drawNowMs : liveValue(s.ctx.now, 'now');
    if (Number.isFinite(sel.timerPendingStartMs) && Number.isFinite(drawNow)) pending = drawNow - sel.timerPendingStartMs;
    else if (Number.isFinite(sel.timerLastSampleMs) && Number.isFinite(drawNow)) pending = drawNow - sel.timerLastSampleMs;
    else if (Number.isFinite(advanceMs) && advanceMs > 0) pending = advanceMs;
  }
  const elapsedMs = (sel.timerElapsedMs ?? 0) + pending;
  const timerSeconds = pending !== 0 ? rop3STimerSeconds(sel.timerLimitMs, elapsedMs)
    : (Number.isInteger(sel.displaySeconds) ? sel.displaySeconds : -1);
  const plan = rop3SelectDrawPlan(built.geometry.popup, built.geometry.labels, /** @type {any} */ ({
    cursor: selCursorOf(sel),
    phase: Number.isInteger(sel.closePhase) ? sel.closePhase : 0,
    timerSeconds,
    timer: timed ? { limitMs: sel.timerLimitMs, elapsedMs, totalSec: sel.timerTotalSec, show: sel.timerShow ?? 0, loaded: sel.timerLoaded !== false } : null,
    CX: center ? center.CX : ((size?.W ?? 0) >> 1),
    policy: s.ctx.policy ?? null,
  }));
  const advance = Number.isFinite(advanceMs) && advanceMs > 0;
  return { plan: { kind: 'rop3-select-bar', sel: selCursorOf(sel), boxX: built.geometry.boxX, boxY: built.geometry.boxY, advance, ...plan } };
}

/** @param {any} s @param {any} lx @param {any} ly */
function selHandlePointer(s, lx, ly) {
  if (!s.state.mounted || !Number.isFinite(lx) || !Number.isFinite(ly)) return null;
  const sel = selStateOf(s.ctx);
  if (!sel) return null;
  if (Number.isInteger(sel.closePhase) && sel.closePhase !== 0) {
    s.state.lastTap = 'answered';
    s.publish('rop3SelectTap', 'answered');
    return 'answered';
  }
  const size = selDeviceSize(s.ctx);
  if (!size) {
    s.state.lastTap = 'no-device-size';
    s.publish('rop3SelectTap', 'no-device-size');
    s.publish('rop3SelectError', 'rop3 select: no-device-size (ctx.deviceSize() must supply live {W,H} at tap time)');
    return 'no-device-size';
  }
  if (selectBackZoneAt(Math.trunc(lx), Math.trunc(ly), size.W, size.H) === 0) {
    s.state.lastTap = 'back';
    s.publish('rop3SelectTap', 'back');
    callSeam(s.ctx.session, 'selectBack');
    return 'back';
  }
  const built = selGeometryFor(s, sel);
  if (!built.geometry) {
    s.state.lastTap = built.failure;
    s.publish('rop3SelectTap', built.failure);
    return built.failure;
  }
  const current = selCursorOf(sel);
  const r = rop3SelectTouch(built.geometry.popup, built.geometry.labels, current, Math.trunc(lx), Math.trunc(ly), s.ctx.policy ?? null);
  const verdict = r.ok ? 'confirm' : (r.cursor !== current ? 'move' : 'none');
  s.state.lastTap = `${lx},${ly}:${verdict}`;
  s.publish('rop3SelectTap', s.state.lastTap);
  if (verdict === 'move') { callSeam(s.ctx.session, 'selectShift', r.cursor - current); return 'move'; }
  if (verdict === 'confirm') { callSeam(s.ctx.session, 'selectConfirm', current, sel.id, { touch: true }); return 'confirm'; }
  return 'none';
}

/** @param {any} s @param {any} key */
function selHandleKey(s, key) {
  if (!s.state.mounted) return null;
  const sel = selStateOf(s.ctx);
  if (!sel) return null;
  if (Number.isInteger(sel.closePhase) && sel.closePhase !== 0) {
    s.state.lastTap = 'answered';
    s.publish('rop3SelectTap', 'answered');
    return 'answered';
  }
  const current = selCursorOf(sel);
  const none = current >= sel.options.length;
  if (key === 'up' || key === 'down') {
    if (!(sel.closePhase > 0) && typeof s.ctx.selectCmEff === 'function') s.ctx.selectCmEff(8);
    if (none) {
      callSeam(s.ctx.session, 'selectShift', -current);
      const liveSel = selStateOf(s.ctx);
      if (liveSel) s.publish('rop3SelectSel', String(selCursorOf(liveSel)));
      const now = liveValue(s.ctx.now, 'now');
      if (Number.isFinite(now)) callSeam(s.ctx.session, 'selectTimerStart', now);
      return 'shift:first';
    }
    const d = key === 'up' ? -1 : 1;
    callSeam(s.ctx.session, 'selectShift', d);
    const liveSel = selStateOf(s.ctx);
    if (liveSel) s.publish('rop3SelectSel', String(selCursorOf(liveSel)));
    return `shift:${d}`;
  }
  if (key === 'OK' || key === 'Enter') {
    if (none) return 'ignored';
    callSeam(s.ctx.session, 'selectConfirm', current, sel.id);
    return 'confirm';
  }
  if (key === 'CLR' || key === 'Escape' || key === 'Backspace') {
    callSeam(s.ctx.session, 'selectBack');
    return 'back';
  }
  return null;
}

/** @param {any} s @param {any} advanceMs @param {any} drawNowMs */
function selPaint(s, advanceMs = 0, drawNowMs = null) {
  if (!s.state.mounted) return null;
  const sel = selStateOf(s.ctx);
  s.publish('rop3Select', sel ? 'open' : 'closed');
  if (!sel) { s.publish('rop3SelectSel', ''); return null; }
  if (sel.released === true) { s.publish('rop3SelectPaint', ''); return null; }
  s.publish('rop3SelectSel', String(selCursorOf(sel)));
  s.publish('rop3SelectOp', String(sel.opcode ?? ''));
  const drawn = selDrawPlanFor(s, sel, advanceMs, drawNowMs);
  if (!drawn.plan) { s.publish('rop3SelectPaint', ''); return null; }
  s.publish('rop3SelectPaint', jsonCap({
    kind: drawn.plan.kind, sel: drawn.plan.sel, boxX: drawn.plan.boxX, boxY: drawn.plan.boxY,
    rows: drawn.plan.rows.map((/** @type {any} */ r) => ({ i: r.i, x: r.x, y: r.y, w: r.w, h: r.h, selected: r.selected })),
  }, 2000));
  if (s.ctx.ctx && typeof s.ctx.ctx.fillRect === 'function') {
    try {
      const audit = paintRoP3SelectBar(s.ctx.ctx, drawn.plan, liveValue(s.ctx.paintAssets, 'paintAssets') ?? {}, {
        dmFillRectBlendingAlphaRGB3, dmFillRectAlphaRGB, drawGlyph: rop3DrawGlyph, cells: rop3Cells, walk: rop3DrawWalk, css: rop3Css565,
        dmFillRectRGB, dmFillRectBlendingRGB3, roundLineRect: rop3MenuFrameRoundLineRect,
      });
      s.publish('rop3SelectPaintAudit', jsonCap(audit, 600));
    } catch (error) {
      s.publish('rop3SelectError', `rop3 select: paint:${String(/** @type {any} */ (error)?.message ?? error)}`);
    }
  }
  return null;
}

/**
 * @param {any} ctx
 * @returns {any}
 */
export function createRoP3SelectAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  /** @type {any} */
  const state = { mounted: false, lastTap: null, geometry: null };
  const s = { ctx, state, publish };
  const onPointer = (/** @type {any} */ lx, /** @type {any} */ ly) => selHandlePointer(s, lx, ly);
  return Object.freeze({
    surface: 'select',
    mount() { state.mounted = true; publish('rop3Select', selStateOf(ctx) ? 'open' : 'closed'); return true; },
    tick() { return 0; },
    paint: (/** @type {any} */ advanceMs = 0, /** @type {any} */ drawNowMs = null) => selPaint(s, advanceMs, drawNowMs),
    handlePointer: onPointer,
    handleClientPointer: clientPointer(ctx, onPointer),
    handleKey: (/** @type {any} */ key) => selHandleKey(s, key),
    dismiss() {
      if (!state.mounted || !selStateOf(ctx)) return false;
      const sel = selStateOf(ctx);
      if (Number.isInteger(sel.closePhase) && sel.closePhase !== 0) {
        publish('rop3SelectTap', 'answered');
        return false;
      }
      callSeam(ctx.session, 'selectBack');
      publish('rop3SelectTap', 'dismiss');
      return true;
    },
    unmount() { state.mounted = false; publish('rop3Select', 'closed'); return true; },
    status() {
      const sel = selStateOf(ctx);
      return {
        mounted: state.mounted, open: !!sel, rows: sel ? sel.options.length : 0,
        selected: sel?.selected ?? null, opcode: sel?.opcode ?? null, lastTap: state.lastTap,
      };
    },
    geometry() { const sel = selStateOf(ctx); return sel ? selGeometryFor(s, sel) : null; },
    plan() { return null; },
    drawPlan: (/** @type {any} */ advanceMs = 0, /** @type {any} */ drawNowMs = null) => {
      const sel = selStateOf(ctx);
      return sel ? selDrawPlanFor(s, sel, advanceMs, drawNowMs) : null;
    },
  });
}

export { ROP3_SELECT };
