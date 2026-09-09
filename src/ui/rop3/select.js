/** RoP3 host ADAPTER — op87..90 SELECT popup (EventMgr owner).
 *
 *  Renders nothing yet (the draw row loop @0x4896c is NOT ported — layout
 *  only): this adapter owns the `wait === 'select'` TAP branch, answering by
 *  touch through the VM's EXISTING verbs only. No VM verb is added here.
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
 *  paintRoP3SelectPlan) when a 2D context is present, publishes the
 *  row-rect audit JSON on `rop3SelectPaint` (the pack-2 pattern: a future
 *  touch case derives tap points from painted rects, never from guessed
 *  coordinates) and STILL returns null — the frozen layout contract (the
 *  draw row-measure loop @0x4896c is not ported; plan() stays null).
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
import { selectBackZoneAt, ROP3_SELECT } from '../../render/rop3/select.js';
import { makePublisher, callSeam, clientPointer, jsonCap } from '../rop2/host/contract.js';
// [rop3-parity-select] the native popup words / drawSelectBar / checkTouchSelect
import {
  rop3SelectPopup, rop3SelectTouchRects, rop3SelectTouch, rop3SelectDrawPlan, paintRoP3SelectBar, rop3STimerSeconds,
} from '../../render/rop3/selectbar.js';
import {
  dmFillRectBlendingAlphaRGB3, dmFillRectAlphaRGB, rop3Css565, dmFillRectRGB, dmFillRectBlendingRGB3, rop3MenuFrameRoundLineRect,
} from '../../render/rop3/prim565.js';
import { rop3Cells, rop3DrawWalk, rop3DrawGlyph } from '../../render/rop3/textbox.js';

function liveValue(source, name) {
  if (typeof source === 'function') return source();
  return source ?? null;
}

export function createRoP3SelectAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const state = { mounted: false, lastTap: null, geometry: null };

  function select() {
    const sel = callSeam(ctx.session, 'selectState');
    return sel && Array.isArray(sel.options) && sel.options.length >= 2 ? sel : null;
  }

  function deviceSize() {
    const v = liveValue(ctx.deviceSize, 'deviceSize');
    if (!v || !Number.isInteger(v.W) || !Number.isInteger(v.H)) return null;
    return { W: v.W, H: v.H };
  }

  /** Live _lcdG centre halfwords (+0x48/+0x4a): the paint x-arms read CX as
   *  DEVICE-DERIVED (@0x47520 ldrh [r3,#0x48]) — never W>>1 arithmetic here,
   *  never baked. Absent => plans build UNPLACED (no pixels, no guesses). */
  function deviceCenter() {
    const v = liveValue(ctx.deviceCenter, 'deviceCenter');
    if (!v || !Number.isInteger(v.CX)) return null;
    return { CX: v.CX, CY: Number.isInteger(v.CY) ? v.CY : null };
  }

  /** The STimer the VM already runs (rop3-timer-map-faithful): only a live
   *  timed select produces a clock op; untimed/absent => none. The countdown
   *  gates WHETHER the op exists; the 0x11 blink gate runs on the live
   *  frameNo twin (a per-tick RUNTIME value — absent here, the plan lands
   *  0x12-only and refuses 0x11 by name, never guessing the blink phase). */
  function timerFor(sel) {
    if (!(Number.isInteger(sel.timerTotalSec) && sel.timerTotalSec > 0)) return null;
    return { displaySeconds: sel.displaySeconds ?? null, frameNo: liveValue(ctx.selectFrameNo, 'selectFrameNo') };
  }

  const labelsOf = (sel) => sel.options.map((o) => String(o?.labelText ?? ''));
  /** The native popup words (EventMgr_setSelect @0x430c8) over the live LCD;
   *  ops 89/90 centre on the live Map_getShowY (ctx.selectM) and fail closed
   *  without it. Returns { geometry } (popup + touch rects) or { failure }. */
  function geometryFor(sel) {
    const size = deviceSize();
    if (!size) {
      const failure = 'no-device-size';
      publish('rop3SelectError', `rop3 select: ${failure} (ctx.deviceSize() must supply live {W,H} at tap time)`);
      return { failure };
    }
    const M = liveValue(ctx.selectM, 'selectM');
    try {
      const labels = labelsOf(sel);
      const popup = rop3SelectPopup({ op: sel.opcode, labels, lcdW: size.W, lcdH: size.H, showY: Number.isInteger(M) ? M : null });
      const rows = rop3SelectTouchRects(popup, labels);
      publish('rop3SelectError', '');
      return { geometry: { op: sel.opcode, boxX: popup.x, boxY: popup.y, popup, labels, rows } };
    } catch (error) {
      const failure = /showy/i.test(String(error?.message)) ? 'need-m' : `geometry:${String(error?.message ?? error)}`;
      publish('rop3SelectError', `rop3 select: ${failure}`);
      return { failure };
    }
  }

  /** The cursor cell: the VM opens every select on "none" (= row count,
   *  setSelect @0x43298). */
  const cursorOf = (sel) => (Number.isInteger(sel.selected) ? sel.selected : sel.options.length);

  /** drawSelect @0x491e0 plan for the live frame (close phase = the VM's).
   *  EventMgr_drawSTimer @0x48ec0-@0x48ee8 reads the CURRENT wall clock
   *  BEFORE @0x48ff8 divides the remaining time into the strip, so the
   *  pending interval belongs to this draw (S21-18): drawNow - start on the
   *  first draw after the key resume, drawNow - lastSample after that
   *  (S10-01). `drawNowMs` is that draw timestamp (the host passes the same
   *  sample the VM tick banks); `advanceMs` is only the fallback when no
   *  wall sample or STimer anchor is known. drawSelect @0x493c4-@0x493d0
   *  resumes a paused clock first but does not advance it (@0x4288c
   *  STimerOn); a paused timer keeps the stored elapsed. The VM's own tick
   *  keeps the native post-draw phase progression (@0x493f8-@0x4941c)
   *  unchanged. */
  function drawPlanFor(sel, advanceMs = 0, drawNowMs = null) {
    const built = geometryFor(sel);
    if (!built.geometry) return built;
    const center = deviceCenter();
    const size = deviceSize();
    const timed = Number.isInteger(sel.timerTotalSec) && sel.timerTotalSec > 0 && Number.isFinite(sel.timerLimitMs);
    // S10-01: EventMgr_drawSTimer @0x48ec0-0x48f18 samples MC_knlCurrentTime
    // and accrues bank + now - start from the CURRENT draw, never the
    // pump-to-pump slice interval. The first draw after the key-event resume
    // charges the full key-to-draw tail; later draws charge the full signed
    // draw-to-draw interval. advanceMs survives only as the fallback when no
    // wall sample or STimer anchor is known.
    let pending = 0;
    if (sel.timerPaused !== true) {
      const drawNow = Number.isFinite(drawNowMs) ? drawNowMs : liveValue(ctx.now, 'now');
      if (Number.isFinite(sel.timerPendingStartMs) && Number.isFinite(drawNow)) {
        pending = drawNow - sel.timerPendingStartMs;
      } else if (Number.isFinite(sel.timerLastSampleMs) && Number.isFinite(drawNow)) {
        pending = drawNow - sel.timerLastSampleMs;
      } else if (Number.isFinite(advanceMs) && advanceMs > 0) {
        pending = advanceMs;
      }
    }
    const elapsedMs = (sel.timerElapsedMs ?? 0) + pending;
    const timerSeconds = pending !== 0 ? rop3STimerSeconds(sel.timerLimitMs, elapsedMs)
      : (Number.isInteger(sel.displaySeconds) ? sel.displaySeconds : -1);
    const plan = rop3SelectDrawPlan(built.geometry.popup, built.geometry.labels, {
      cursor: cursorOf(sel),
      phase: Number.isInteger(sel.closePhase) ? sel.closePhase : 0,
      timerSeconds,
      // [rop3-parity-select] the live STimer (EventMgr_drawSTimer @0x48d64)
      timer: timed
        ? { limitMs: sel.timerLimitMs, elapsedMs, totalSec: sel.timerTotalSec, show: sel.timerShow ?? 0, loaded: sel.timerLoaded !== false }
        : null,
      CX: center ? center.CX : (size.W >> 1),
    });
    const advance = Number.isFinite(advanceMs) && advanceMs > 0;
    return { plan: { kind: 'rop3-select-bar', sel: cursorOf(sel), boxX: built.geometry.boxX, boxY: built.geometry.boxY, advance, ...plan } };
  }

  function handlePointer(lx, ly) {
    if (!state.mounted) return null;
    if (!Number.isFinite(lx) || !Number.isFinite(ly)) return null;
    const sel = select();
    if (!sel) return null;
    if (Number.isInteger(sel.closePhase) && sel.closePhase !== 0) {
      state.lastTap = 'answered';
      publish('rop3SelectTap', 'answered');
      return 'answered';
    }
    const size = deviceSize();
    if (!size) {
      state.lastTap = 'no-device-size';
      publish('rop3SelectTap', 'no-device-size');
      publish('rop3SelectError', 'rop3 select: no-device-size (ctx.deviceSize() must supply live {W,H} at tap time)');
      return 'no-device-size';
    }
    // Back zone FIRST (@0x498c4 precedes the row loop @0x4990c).
    if (selectBackZoneAt(lx, ly, size.W, size.H) === 0) {
      state.lastTap = 'back';
      publish('rop3SelectTap', 'back');
      callSeam(ctx.session, 'selectBack');
      return 'back';
    }
    const built = geometryFor(sel);
    if (!built.geometry) {
      state.lastTap = built.failure;
      publish('rop3SelectTap', built.failure);
      return built.failure;
    }
    const current = cursorOf(sel);
    const r = rop3SelectTouch(built.geometry.popup, built.geometry.labels, current, Math.trunc(lx), Math.trunc(ly));
    let verdict = 'none';
    if (r.ok) verdict = 'confirm';
    else if (r.cursor !== current) verdict = 'move';
    state.lastTap = `${lx},${ly}:${verdict}`;
    publish('rop3SelectTap', state.lastTap);
    if (verdict === 'move') {
      // checkTouchSelect strhne @0x41f10: the cursor jumps to the tapped row
      // (from "none" too); the VM's single move verb lands it exactly.
      callSeam(ctx.session, 'selectShift', r.cursor - current);
      return 'move';
    }
    if (verdict === 'confirm') {
      callSeam(ctx.session, 'selectConfirm', current, sel.id, { touch: true }); // nBASE_KeyPressed(-5) -> setSelectOkKey @0x48cdc
      return 'confirm';
    }
    return 'none';
  }

  function handleKey(key) {
    if (!state.mounted) return null;
    const sel = select();
    if (!sel) return null;
    // EventMgr_KeyPressed @0x49804-@0x49814: while the answered close phase is
    // nonzero ([popup+0x1c] != 0) EVERY key returns before the CLR arm.
    if (Number.isInteger(sel.closePhase) && sel.closePhase !== 0) {
      state.lastTap = 'answered';
      publish('rop3SelectTap', 'answered');
      return 'answered';
    }
    const current = cursorOf(sel);
    const none = current >= sel.options.length;
    if (key === 'up' || key === 'down') {
      // EventMgr_KeyPressed @0x496dc-0x496e4: an up/down while the popup is
      // open (+0x1c == 0) restarts the check sprite: changeCMCursorEff(0, 8).
      if (!(sel.closePhase > 0) && typeof ctx.selectCmEff === 'function') ctx.selectCmEff(8);
      // EventMgr_KeyPressed @0x49710: from "none" any up/down lands on row 0
      // (strh 0 @0x4984c); else MenuFrame_keyUpDown.
      if (none) {
        callSeam(ctx.session, 'selectShift', -current);
        const liveSel = select();
        if (liveSel) publish('rop3SelectSel', String(cursorOf(liveSel)));
        // [S14-04] EventMgr_KeyPressed @0x49848-@0x49860: after storing row 0,
        // a paused EventMgr_STimer is resumed at the KEY EVENT
        // (EventMgr_STimerPause(0) @0x4288c stores MC_knlCurrentTime at
        // 0x428c8-0x428d0), so the next draw charges the key-to-frame interval.
        // A touch row move keeps the draw-time resume @0x493c0.
        const now = liveValue(ctx.now, 'now');
        if (Number.isFinite(now)) callSeam(ctx.session, 'selectTimerStart', now);
        return 'shift:first';
      }
      const d = key === 'up' ? -1 : 1;
      callSeam(ctx.session, 'selectShift', d);
      const liveSel = select();
      if (liveSel) publish('rop3SelectSel', String(cursorOf(liveSel)));
      return `shift:${d}`;
    }
    if (key === 'OK' || key === 'Enter') {
      if (none) return 'ignored'; // @0x497b4: OK on "none" does nothing
      callSeam(ctx.session, 'selectConfirm', current, sel.id);
      return 'confirm';
    }
    if (key === 'CLR' || key === 'Escape' || key === 'Backspace') {
      callSeam(ctx.session, 'selectBack');
      return 'back';
    }
    return null;
  }

  return Object.freeze({
    surface: 'select',
    mount() { state.mounted = true; publish('rop3Select', select() ? 'open' : 'closed'); return true; },
    tick() { return 0; }, // countdown + close phase are VM-owned; nothing to accumulate here
    paint(advanceMs = 0, drawNowMs = null) {
      if (!state.mounted) return null;
      const sel = select();
      publish('rop3Select', sel ? 'open' : 'closed');
      if (!sel) { publish('rop3SelectSel', ''); return null; }
      if (sel.released === true) {
        // EventMgr_drawSelect @0x491f8-0x49200: the phase-8 draw only runs
        // closeEvtPopup @0x419d8 and returns — no bar, no rows, no clock.
        publish('rop3SelectPaint', '');
        return null;
      }
      publish('rop3SelectSel', String(cursorOf(sel)));
      publish('rop3SelectOp', String(sel.opcode ?? ''));
      // Still publishes the row-rect audit so a future touch case can derive
      // tap points from painted rects (the pack-2 pattern), never guesses;
      // with the live screen present the SAME plan is executed onto ctx.ctx
      // (backdrop -> divider -> cursor-coloured text -> clock). The clock
      // fails closed by record name (i/MGR_GUI) only while the host supplies
      // no digit-cell seam.
      const drawn = drawPlanFor(sel, advanceMs, drawNowMs);
      if (drawn.plan) {
        publish('rop3SelectPaint', jsonCap({ kind: drawn.plan.kind, sel: drawn.plan.sel, boxX: drawn.plan.boxX, boxY: drawn.plan.boxY, rows: drawn.plan.rows.map((r) => ({ i: r.i, x: r.x, y: r.y, w: r.w, h: r.h, selected: r.selected })) }, 2000));
        if (ctx.ctx && typeof ctx.ctx.fillRect === 'function') {
          try {
            const audit = paintRoP3SelectBar(ctx.ctx, drawn.plan, liveValue(ctx.paintAssets, 'paintAssets') ?? {}, {
              dmFillRectBlendingAlphaRGB3, dmFillRectAlphaRGB, drawGlyph: rop3DrawGlyph, cells: rop3Cells, walk: rop3DrawWalk, css: rop3Css565,
              dmFillRectRGB, dmFillRectBlendingRGB3, roundLineRect: rop3MenuFrameRoundLineRect,
            });
            publish('rop3SelectPaintAudit', jsonCap(audit, 600));
          } catch (error) {
            publish('rop3SelectError', `rop3 select: paint:${String(error?.message ?? error)}`);
          }
        }
      } else {
        publish('rop3SelectPaint', '');
      }
      return null; // @0x4896c draw row-measure loop not ported: frozen layout contract
    },
    handlePointer,
    handleClientPointer: clientPointer(ctx, handlePointer),
    handleKey,
    dismiss() { // CLR semantics: the back zone / key -16 path
      if (!state.mounted || !select()) return false;
      const sel = select();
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
      const sel = select();
      return {
        mounted: state.mounted,
        open: !!sel,
        rows: sel ? sel.options.length : 0,
        selected: sel?.selected ?? null,
        opcode: sel?.opcode ?? null,
        lastTap: state.lastTap,
      };
    },
    // Pure-state mirrors for the headless harness (no ctx.ctx needed):
    geometry() { const sel = select(); return sel ? geometryFor(sel) : null; },
    plan() { return null; }, // the @0x4896c row-MEASURE loop is still not ported: paint rides drawPlan()
    drawPlan(advanceMs = 0, drawNowMs = null) { const sel = select(); return sel ? drawPlanFor(sel, advanceMs, drawNowMs) : null; },
  });
}

export { ROP3_SELECT };
