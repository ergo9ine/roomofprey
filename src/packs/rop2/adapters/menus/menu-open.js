// @ts-check
/**
 * Pack-2 host menus — Menu open owners: clock pausing, load tokens/gates and native/short/select cold opens.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { rop2DrawBackOpen } from '../../presentation/render/menu.js';
import { readRop2WallMs } from '../state.js';
import { rop2TakeTouchPoint } from '../../presentation/ui/key-latch.js';
import { ensureRop2MenuArt } from './menu-art.js';
import { syncRop2MenuChrome } from './menu-chrome.js';
import { rop2KeywordAccessBytes } from './sms-profile.js';

/**
 * S21-04 / S22-V01: GameFrame_KeyProc @ 0x44ec4-0x4504c pauses both clocks and
 * synchronously calls GameMenu_OnMsgOpen @ 0x49ff4.
 * @param {any} c
 * @returns {void}
 */
export function pauseRop2ClocksForMenuOpen(c) {
  const rop2 = c.rop2;
  try { rop2.session?.clearHostClockPrecharges?.(); } catch { /* expected: best effort */ }
  pauseRop2ChapterForMenuOpen(c);
  pauseRop2PlaytimeForMenuOpen(c);
}

/**
 * @param {any} c
 * @returns {void}
 */
export function pauseRop2ChapterForMenuOpen(c) {
  const rop2 = c.rop2;
  const t2 = rop2.session?.game?.timer2;
  const chapterRunning = Boolean(t2 && t2.loaded && t2.limitMs > 0 && !t2.paused);
  const chapStart = readRop2MenuClockAnchor(rop2);
  const hasUnbankedChapter = Boolean(t2 && t2.loaded && t2.limitMs > 0 && rop2.chapterClockSampleAt > 0);
  if (!chapterRunning && !hasUnbankedChapter) {
    try { c.rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: best effort */ }
    return;
  }
  const chapterPauseNow = readRop2WallMs(c);
  const syncedChapStart = chapStart > 0 && !(chapStart > 1e11 && chapterPauseNow < 1e9);
  // ORIGINAL-BUG P2-S02-R5-02: signed elapsed + now - anchor, no zero floor.
  const chapFracMs = syncedChapStart ? Math.floor(chapterPauseNow - chapStart) : 0;
  if (Number.isFinite(chapFracMs) && chapFracMs !== 0) {
    const wasPaused = t2.paused;
    if (wasPaused) t2.paused = false;
    try { c.rop2VmFn('accrueChapterTime').call(rop2.session, chapFracMs); } catch { /* expected: best effort */ }
    if (wasPaused) t2.paused = true;
  }
  try { c.rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: best effort */ }
  rop2.chapterClockSampleAt = 0;
}

/**
 * @param {any} rop2
 * @returns {number}
 */
export function readRop2MenuClockAnchor(rop2) {
  if (rop2.chapterClockSampleAt > 0) return rop2.chapterClockSampleAt;
  if (rop2.gameplayResumeAt > 0) return rop2.gameplayResumeAt;
  return rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function pauseRop2PlaytimeForMenuOpen(c) {
  const rop2 = c.rop2;
  const playRunning = !rop2.playtimePaused && !rop2.session?.playTimePaused && !rop2.session?.entrySettle;
  const playStart = rop2.gameplayResumeAt > 0
    ? rop2.gameplayResumeAt
    : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0);
  if (playRunning) {
    const playtimePauseNow = readRop2WallMs(c);
    const syncedPlayStart = playStart > 0 && !(playStart > 1e11 && playtimePauseNow < 1e9);
    // ORIGINAL-BUG P2-S02-R5-02: signed playTime + now - anchor, no zero floor.
    const playFracMs = syncedPlayStart ? Math.floor(playtimePauseNow - playStart) : 0;
    if (Number.isFinite(playFracMs) && playFracMs !== 0) {
      try { c.rop2VmFn('accruePlayTime').call(rop2.session, playFracMs); } catch { /* expected: best effort */ }
    }
  }
  try { c.rop2?.session?.pausePlayTime?.(true); } catch { /* expected: best effort */ }
  rop2.playtimePaused = true;
}

/**
 * @param {any} c
 * @param {'room'|'select'} origin
 * @param {any} extra
 * @returns {any | null}
 */
export function createRop2MenuLoadToken(c, origin, extra = null) {
  const artReady = Boolean(c.state.art.menuArt);
  if (artReady) return null;
  const seq = (c.rop2.menuLoadSeq = (c.rop2.menuLoadSeq | 0) + 1);
  return {
    seq,
    origin,
    selectRef: extra?.selectRef ?? null,
    selectId: extra?.selectId ?? null,
    ...(extra?.touchOpening === true ? { touchOpening: true } : {}),
    session: c.rop2.session,
    loaderGen: c.rop2.session?.loaderGeneration ?? 0,
  };
}

/**
 * @param {any} c
 * @param {any} loadToken
 * @returns {boolean}
 */
export function abortRop2StaleMenuLoad(c, loadToken) {
  if (c.rop2.menuLoading === loadToken) c.rop2.menuLoading = null;
  if (c.state.menu.active.isOpen()) c.state.menu.active.close?.();
  c.rop2FlushDeferredInputs?.();
  return false;
}

/**
 * @param {any} c
 * @param {any} loadToken
 * @returns {boolean}
 */
export function isRop2MenuLoadTokenStale(c, loadToken) {
  if (c.rop2.menuLoading !== loadToken) return true;
  if (!c.gate.isCurrent(c.token)) return true;
  if (!c.state.session.gameStarted || c.rop2.session !== loadToken.session) return true;
  return (c.rop2.session?.loaderGeneration ?? 0) !== loadToken.loaderGen;
}

/**
 * The MENU key opens the overview: GameMenu_OnMsgOpen(-1) (both native callers
 * pass mvn r0,#0 @ 0x3d45c EventMgr / @ 0x45048 KeyProc); n>=0 goes straight
 * into the leaf (GameMenu_select(n) @ 0x4a058).
 * @param {any} c
 * @param {number} [tab]
 * @param {{ quick?: boolean }} [options]
 * @returns {Promise<boolean>}
 */
export async function openRop2NativeMenu(c, tab = -1, { quick = false } = {}) {
  const menu = c.state.menu.active;
  if (!readRop2RoomMenuOpenGate(c)) return false;
  if (c.state.input.keyLatch) rop2TakeTouchPoint(c.state.input.keyLatch);
  pauseRop2ClocksForMenuOpen(c);
  const loadToken = createRop2MenuLoadToken(c, 'room');
  if (loadToken) c.rop2.menuLoading = loadToken;
  // S07-01: GameMenu_OnMsgOpen calls no MyTimer setter — the live gameplay
  // rate persists under the notebook/QuickMenu.
  rop2DrawBackOpen(); // [tick-fix] GameMenu_OnMsgOpen @ 0x4a020 seeds the sweep
  menu.open(tab, { quick });
  c.rop2?.session?.pausePlayTime?.(true);
  c.state.menu.lastResolvedCell = null;
  // in-game leaf: keyword totals enabled only (init 0x5a4d8) + the access gate
  menu.syncExternal({ inGame: true, kwAccess: rop2KeywordAccessBytes(c) });
  if (!loadToken) return true;
  try {
    // Missing menu art fails closed (never a DOM fallback).
    await ensureRop2MenuArt(c);
    return await finishRop2ColdMenuOpen(c, loadToken);
  } catch (error) {
    abortRop2StaleMenuLoad(c, loadToken);
    throw error;
  } finally {
    if (c.rop2.menuLoading === loadToken) {
      c.rop2.menuLoading = null;
      c.rop2FlushDeferredInputs?.();
    }
  }
}

/**
 * The room must be idle: GameFrame_KeyProc @ 0x44ec8 only opens the notebook
 * when no event/select/popup/queue owns the frame.
 * @param {any} c
 * @returns {boolean}
 */
export function readRop2RoomMenuOpenGate(c) {
  if (c.state.menu.active.isOpen() || c.rop2.menuLoading) return false;
  let snap;
  try { snap = c.rop2.session.snapshot(); } catch { return false; }
  if (!snap || snap.error || snap.wait !== null) return false;
  if ((snap.queue?.length ?? 0) > 0) return false;
  return (c.rop2.session?.funcQueue?.length ?? 0) === 0;
}

/**
 * S22-V02: timerCB @ 0x68c60 paints the freshly installed GameMenu in the SAME
 * callback before the GL FIFO delivers the parked key.
 * @param {any} c
 * @param {any} loadToken
 * @returns {Promise<boolean>}
 */
export async function finishRop2ColdMenuOpen(c, loadToken) {
  const menu = c.state.menu.active;
  if (!menu.isOpen()) return true;
  if (isRop2MenuLoadTokenStale(c, loadToken)) return abortRop2StaleMenuLoad(c, loadToken);
  let afterSnap;
  try { afterSnap = c.rop2.session.snapshot(); } catch { return abortRop2StaleMenuLoad(c, loadToken); }
  if (!afterSnap || afterSnap.error || afterSnap.wait !== null
    || (afterSnap.queue?.length ?? 0) > 0 || (c.rop2.session?.funcQueue?.length ?? 0) > 0) {
    return abortRop2StaleMenuLoad(c, loadToken);
  }
  // Paint the first menu frame before replaying the input parked behind the
  // cold art fetch, then flush the composed frame to the LCD.
  await c.renderRoP2MenuFrame();
  try { c.renderer.present?.(); } catch { /* expected: best-effort LCD flush */ }
  c.rop2.menuLoading = null;
  c.rop2FlushDeferredInputs?.();
  return true;
}

/**
 * The '7' / '9' short menus (GameFrame_selectQuickMenu @ 0x42e1c/@ 0x42e34).
 * @param {any} c
 * @param {string} key
 * @returns {Promise<string>}
 */
export async function openRop2ShortMenu(c, key) {
  const tab = key === '7' ? 1 : key === '9' ? 2 : null;
  if (tab === null) return 'consume';
  if (c.state.menu.active?.isOpen() || c.rop2?.menuLoading) return 'consume-menu-locked';
  let snap;
  try { snap = c.rop2.session.snapshot(); } catch { return 'consume'; }
  if (snap?.error) return 'consume';
  if (snap.wait === 'select') return openRop2ShortMenuOverSelect(c, tab);
  return (await c.openRoP2NativeMenu(tab, { quick: true })) ? `short-menu-${tab}` : 'consume-menu-locked';
}

/**
 * @param {any} c
 * @param {number} tab
 * @returns {Promise<string>}
 */
export async function openRop2ShortMenuOverSelect(c, tab) {
  if ((c.rop2.session.select?.closePhase ?? 0) !== 0) return 'consume-answered';
  c.rop2FoldSelectTimerWall();
  try {
    c.rop2VmFn('setSelectTimerPaused').call(c.rop2.session, true);
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  }
  const opened = await (typeof c.openRoP2SelectMenuOverSelect === 'function' ? c.openRoP2SelectMenuOverSelect(tab, { quick: true }) : openRop2SelectMenuOverSelect(c, tab, { quick: true }));
  return opened === false ? 'consume-menu-locked' : `short-menu-${tab}`;
}

/**
 * The select adapter's back zone (MenuFrame_selectClear 0x61c28): the game
 * menu opens OVER a live select (countdown paused via the seam).
 * @param {any} c
 * @param {number} [tab]
 * @param {{ quick?: boolean, touchOrigin?: boolean }} [options]
 * @returns {Promise<boolean>}
 */
export async function openRop2SelectMenuOverSelect(c, tab = -1, { quick = false, touchOrigin = false } = {}) {
  const menu = c.state.menu.active;
  const refs = readRop2SelectMenuOpenRefs(c);
  if (!refs) return false;
  const { selectRef, selectId } = refs;
  if (c.state.input.keyLatch) rop2TakeTouchPoint(c.state.input.keyLatch);
  const loadToken = createRop2MenuLoadToken(c, 'select', { selectRef, selectId, touchOpening: touchOrigin });
  try {
    try { c.rop2VmFn('setSelectTimerPaused').call(c.rop2.session, true); } catch { /* expected: caller may have paused */ }
    c.rop2VmFn('pauseGameTimer').call(c.rop2.session, true);
    if (loadToken) c.rop2.menuLoading = loadToken;
    // EventMgr_KeyPressed @ 0x3d464/@ 0x3d348 installs GameMenu synchronously.
    rop2DrawBackOpen();
    // EventMgr_isSelectPopup holds: the root opens at elem[0] = 1.
    menu.open(tab, { quick, selectPopup: true });
    c.state.menu.lastResolvedCell = null;
    menu.syncExternal({ inGame: true, kwAccess: rop2KeywordAccessBytes(c) }); // over a live select: still the in-game leaf
    if (touchOrigin) applyTouchOriginSelectMenuFlag(c);
    if (!loadToken) return true;
    await ensureRop2MenuArt(c);
    return await finishRop2ColdSelectMenuOpen(c, loadToken, { selectRef, selectId });
  } catch (/** @type {any} */ error) {
    abortRop2StaleMenuLoad(c, loadToken);
    c.canvas.dataset.rop2MenuError = String(error?.message ?? error);
    return false;
  } finally {
    if (c.rop2.menuLoading === loadToken) {
      c.rop2.menuLoading = null;
      c.rop2FlushDeferredInputs?.();
    }
  }
}

/**
 * The select must still own the frame (MenuFrame_selectClear 0x61c28).
 * @param {any} c
 * @returns {{ selectRef: any, selectId: any } | null}
 */
export function readRop2SelectMenuOpenRefs(c) {
  if (c.state.menu.active?.isOpen() || c.rop2?.menuLoading) return null;
  let snap;
  try { snap = c.rop2.session.snapshot(); } catch { return null; }
  if (!snap || snap.error || snap.wait !== 'select') return null;
  if ((c.rop2.session.select?.closePhase ?? 0) !== 0) return null;
  return {
    selectRef: c.rop2.session.select ?? null,
    selectId: c.rop2.session.select?.occurrenceId ?? snap.select?.occurrenceId ?? null,
  };
}

/**
 * @param {any} c
 * @returns {void}
 */
export function applyTouchOriginSelectMenuFlag(c) {
  if (c.patchPolicy?.isEnabled('ROP2-B15')) {
    c.patchPolicy.patchFired({ id: 'ROP2-B15', site: 'EventMgr_Render:keep-stimer-paused-on-touch-notebook' });
  } else {
    c.rop2.enteredEventRenderBeforeMenu = true;
  }
  syncRop2MenuChrome(c);
}

/**
 * @param {any} c
 * @param {any} loadToken
 * @param {{ selectRef: any, selectId: any }} refs
 * @returns {Promise<boolean>}
 */
export async function finishRop2ColdSelectMenuOpen(c, loadToken, refs) {
  if (!c.state.menu.active.isOpen()) return true;
  if (isRop2MenuLoadTokenStale(c, loadToken)) return abortRop2StaleMenuLoad(c, loadToken);
  let afterSnap;
  try { afterSnap = c.rop2.session.snapshot(); } catch { return abortRop2StaleMenuLoad(c, loadToken); }
  if (!afterSnap || afterSnap.error || afterSnap.wait !== 'select') return abortRop2StaleMenuLoad(c, loadToken);
  if (refs.selectRef !== null && c.rop2.session.select !== refs.selectRef) return abortRop2StaleMenuLoad(c, loadToken);
  const liveSelectId = c.rop2.session.select?.occurrenceId ?? afterSnap.select?.occurrenceId ?? null;
  if (refs.selectId !== null && liveSelectId !== refs.selectId) return abortRop2StaleMenuLoad(c, loadToken);
  // S10-04-R1: only the touch-opening occurrence may enter its confirmed
  // phase under a pending art load; every other answer is stale.
  if ((c.rop2.session.select?.closePhase ?? 0) !== 0 && loadToken.touchOpening !== true) {
    return abortRop2StaleMenuLoad(c, loadToken);
  }
  c.rop2.menuLoading = null;
  c.rop2FlushDeferredInputs?.();
  return true;
}
