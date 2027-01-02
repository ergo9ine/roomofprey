// @ts-check
/** Label mirrors, per-family sync and the shared update/build paint orchestration. */
import {
  paintWall,
  buildWall,
} from './wall-view.js';
import { publishNativeArtFrame } from './hit-points.js';
import {
  paintPuzzle,
  buildPuzzleCells,
} from './puzzle-view.js';
import {
  paintPopup,
  paintTimer,
} from './overlay-paint.js';
import {
  readFrameContext,
  presentCanvas,
} from './fb-paint.js';
import {
  popupLine,
  resolveViewPolicy,
  focusForPhase,
} from './shared.js';
import { buildSteamCells } from './steam-view.js';
import { buildSlateCells } from './slate-view.js';
import { buildLockCells } from './lock-view.js';

/**
 * @param {any} rt
 * @returns {any}
 */
export function clearCellsState(rt) {
  rt.lockHold = null;
  rt.slateDrag = null;
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
export function clearStaleLockHold(rt, snap) {
  if (rt.session.id >= 4 && rt.lockHold && (snap.popup !== -1 || snap.selectedDigit !== rt.lockHold.index)) {
    rt.lockHold = null;
  }
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
export function syncWallLabels(rt, snap) {
  snap.counters.forEach((/** @type {any} */ c, /** @type {any} */ i) => {
    rt.refs.btns[i].textContent = `벽 ${i + 1}: ${c}/15`;
    rt.refs.btns[i].setAttribute('aria-label', `벽 ${i + 1}: ${c}/15`);
    rt.refs.btns[i].setAttribute('aria-pressed', String(snap.selected === i));
  });
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
export function syncSteamLabels(rt, snap) {
  // Aria heat readout for route drivers + assistive tech (no visible
  // ms/stars leak: R03 keeps heat off-screen; attributes never render).
  snap.heat.forEach((/** @type {any} */ h, /** @type {any} */ i) => {
    const cell = rt.refs.cells[i];
    if (!cell) return;
    const ms = Math.round(h);
    try {
      cell.setAttribute('aria-valuenow', String(ms));
      cell.setAttribute('aria-valuetext', `${ms}ms${snap.stages[i] === 2 ? ' (발견)' : ''}`);
    } catch { /* expected: aria attributes are best-effort */ }
  });
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
export function syncPuzzleLabels(rt, snap) {
  snap.board.forEach((/** @type {any} */ v, /** @type {any} */ cell) => {
    rt.refs.tiles[cell].textContent = v === 99 ? '빈칸' : String(v);
    rt.refs.tiles[cell].disabled = v === 99;
  });
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
export function syncSlateLabels(rt, snap) {
  rt.compatLayerBtns.forEach((/** @type {any} */ b, /** @type {any} */ i) => {
    try { b.setAttribute('aria-pressed', String(snap.selectedLayer === i)); } catch { /* expected: aria attributes are best-effort */ }
  });
  // Position readout for route drivers (evaluate-readable; the aria
  // note never renders visibly). Only once art is proven on screen.
  if (rt.slate.loaded) {
    rt.note.textContent = snap.positions.map((/** @type {any} */ p, /** @type {any} */ i) => `L${i + 1}(${p.x},${p.y})`).join(' ');
  }
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
export function syncLockLabels(rt, snap) {
  snap.digits.forEach((/** @type {any} */ d, /** @type {any} */ i) => {
    rt.refs.cols[i].textContent = String(d);
  });
}

/** Per-family label mirrors + the family picture. True means ID0 returned. */
/**
 * @param {any} rt
 * @param {any} snap
 * @param {any} paintContext
 * @returns {any}
 */
export function syncFamilyState(rt, snap, paintContext) {
  const kind = rt.refs.kind;
  if (kind === 'wall') {
    syncWallLabels(rt, snap);
    // Host-paused frames never paint or advance visuals; labels above
    // stay consistent without touching game or visual state.
    // ID0 owns its persistent .mg-wall stage; paintWall performs the complete
    // picture, popup and timer tail. Never continue to the shared frame repaint.
    if (rt.ctl.active) {
      paintWall(rt, snap, paintContext);
      publishNativeArtFrame(rt);
    }
    return true;
  }
  if (kind === 'steam') {
    syncSteamLabels(rt, snap);
    if (rt.ctl.active) rt.steamView.paintSteam(snap, paintContext);
  } else if (kind === 'slide') {
    syncPuzzleLabels(rt, snap);
    if (rt.ctl.active) paintPuzzle(rt, snap);
  } else if (kind === 'slate') {
    syncSlateLabels(rt, snap);
    if (rt.ctl.active) rt.slateView.paintSlate(snap);
  } else if (kind === 'lock') {
    syncLockLabels(rt, snap);
    if (rt.ctl.active) rt.lockView.paintLock(snap, paintContext);
  }
  return false;
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
export function paintFrameTail(rt, snap) {
  try {
    paintPopup(rt, readFrameContext(rt), snap);
  } catch { /* expected: popup paint is best-effort */ }
  let presented = false;
  try {
    presented = paintTimer(rt, readFrameContext(rt), snap) === true;
  } catch (error) {
    // Host-tail failures are semantic ownership failures, not art
    // failures. Preserve their exception instead of silently retrying
    // or disguising a completed native paint as a fallback.
    if (rt.timerPaintConsumed) throw error;
  }
  if (!presented) presentCanvas(rt, rt.frame);
  publishNativeArtFrame(rt);
}

/**
 * @param {any} rt
 * @param {any} snap
 * @param {any} paintContext
 * @returns {any}
 */
export function update(rt, snap, paintContext = { advance: false }) {
  if (rt.signal.aborted || rt.ctl.destroyed || rt.nativeAckRetained) return;
  if (rt.exited && snap.result === null) return;
  rt.timerPaintConsumed = false;
  // Lock hold cleared when selection/popup/result moves on.
  clearStaleLockHold(rt, snap);
  const nextPhase = rt.session.id >= 4
    ? `${snap.popup}:${snap.selectedDigit ?? 0}`
    : `${snap.popup}`;
  if (nextPhase !== rt.phase) {
    rt.phase = nextPhase;
    build(rt, snap);
  }
  rt.text.textContent = popupLine(rt.session, resolveViewPolicy(rt.deps));
  if (!rt.refs) {
    // Popup phase with no hit layer (non-ID0 families): the picture
    // still renders beneath instructions/results (native), then the
    // popup box and timer paint on top (0x55000..0x55038).
    if (rt.ctl.active) paintFrameOnly(rt, snap, paintContext);
    return rt.timerPaintConsumed ? true : undefined;
  }
  if (syncFamilyState(rt, snap, paintContext)) return rt.timerPaintConsumed ? true : undefined;
  // ID0's family paint includes its own timer tail. A host may retire
  // this view there; never continue with the shared popup/timer repaint.
  if (rt.timerPaintConsumed || rt.signal.aborted || rt.ctl.destroyed) return true;
  if (rt.ctl.active) paintFrameTail(rt, snap);
  return rt.timerPaintConsumed ? true : undefined;
}

/** Popup-phase paint without a hit layer: family picture + popup + timer. */
/**
 * @param {any} rt
 * @param {any} snap
 * @param {any} paintContext
 * @returns {any}
 */
export function paintFrameOnly(rt, snap, paintContext = { advance: false }) {
  if (rt.signal.aborted || rt.exited || rt.ctl.destroyed) return;
  const ctx = readFrameContext(rt);
  if (!ctx) return;
  try {
    if (rt.session.id === 1) rt.steamView.paintSteam(snap, paintContext);
    else if (rt.session.id === 2) paintPuzzle(rt, snap);
    else if (rt.session.id === 3) rt.slateView.paintSlate(snap);
    else if (rt.session.id >= 4) rt.lockView.paintLock(snap, paintContext);
  } catch { /* expected: family paint is best-effort */ }
  if (rt.timerPaintConsumed || rt.signal.aborted || rt.exited || rt.ctl.destroyed || !rt.ctl.active) return;
  try {
    paintPopup(rt, ctx, snap);
  } catch { /* expected: popup paint is best-effort */ }
  let presented = false;
  try {
    presented = paintTimer(rt, ctx, snap) === true;
  } catch (error) {
    if (rt.timerPaintConsumed) throw error;
  }
  if (!presented) presentCanvas(rt, rt.frame);
  publishNativeArtFrame(rt);
}

/**
 * @param {any} rt
 * @param {any} snap
 * @returns {any}
 */
export function build(rt, snap) {
  // ID0 owns a persistent canvas stage: popup changes must never erase
  // the underlying picture, so it never goes through the clearing path.
  if (rt.session.id === 0) {
    buildWall(rt, snap);
    return;
  }
  rt.hit.innerHTML = '';
  rt.hit.className = 'mg-hit';
  clearCellsState(rt);
  rt.refs = null;
  if (snap.popup !== -1) {
    rt.confirmBtn.disabled = false;
    rt.exitBtn.disabled = true;
    // Entry/result focus is intentional here: land on the popup
    // confirm control once per phase build, never on every paint.
    focusForPhase(rt, snap);
    return;
  }
  rt.confirmBtn.disabled = false;
  // Native exit exists ONLY for ID3 (cancel zone/art): every other
  // family (incl. ID0) has no active cancel/return (R61: session.onExit
  // is a no-op boundary there and Escape is a no-op).
  rt.exitBtn.disabled = rt.session.id !== 3;
  if (rt.session.id === 1) rt.refs = buildSteamCells(rt);
  else if (rt.session.id === 2) rt.refs = buildPuzzleCells(rt, snap);
  else if (rt.session.id === 3) rt.refs = buildSlateCells(rt);
  else rt.refs = buildLockCells(rt, snap);
  focusForPhase(rt, snap);
}
