// @ts-check
/**
 * Pack-2 host world input — Game-frame key ownership/proc/arm and key-release routing.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { ROP2_DIR } from '../../domain/cursor.js';
import {
  ROP2_GF_DEFERRED_KEYS,
  rop2GameFrameKeyGate,
  rop2GameFrameKeyProcTail,
  rop2GameFrameKeyReleased,
  rop2MiniGameKeyReleased,
} from '../../presentation/ui/key-latch.js';
import { ROP2_NOKEY, rop2KeyIntent } from '../../presentation/ui/keys.js';
import { readRop2WallMs } from '../state.js';
import { rop2IdleCursorReset, rop2IdleSituEvent, rop2IdlePressOk } from './idle-ok.js';
import {
  ROP2_FALLBACK_POLICY,
  applyRop2WorldPatchFlag,
  clampRop2WorldWallDelta,
  readRop2WorldClockAnchor,
} from './shared.js';
import { rop2WorldCameraState, rop2PublishRoomCursor, rop2IdleCursorStep } from './world-nav.js';

/**
 * The GameFrame element owns the keypad: a started run at a room-idle frame
 * with no menu / quick menu / QuikSave modal / minigame element
 * (GameFrame_SetElementFunc @ 0x43368 installs GameFrame_KeyPressed +
 * GameFrame_KeyReleased; every other element replaces both).
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
export function rop2GameFrameOwnsKeys(c, snap) {
  if (!c.state.session.gameStarted || c.state.mini.active || c.state.menu.active?.isOpen?.() || c.state.qm.active?.open) return false;
  if (c.rop2.menuLoading) return false;
  if (c.state.save.worldSaveStep !== 0 || c.state.save.collSaveStep !== 0) return false;
  if (!snap || snap.error || snap.wait !== null || (snap.queue?.length ?? 0) > 0) return false;
  return (c.rop2.session.funcQueue?.length ?? 0) === 0;
}

/**
 * GameFrame_KeyProc @ 0x44d3c drives the room-idle keypad through the SAME
 * world-cursor verbs the tap pipeline uses: '2'/'4'/'6'/'8' ->
 * Cursor_moveAndCheck @ 0x31c94 (dir codes DOWN 0 / LEFT 2 / RIGHT 3 /
 * UP 1 — browser digits follow the host PC-numpad convention: 2 = DOWN,
 * 8 = UP), '5' -> Cursor_pressOkKey @ 0x30c2c (edge wins over a latched
 * hotspot, @ 0x30dd4), and every verb sits behind the _eventManager+0x370
 * banner + camera acceptance gate (@ 0x44d78 tst #0x80 / @ 0x44d64) exactly
 * like the tap. The port previously returned on any unmapped idle key.
 * @param {any} c
 * @param {number} code
 * @returns {string}
 */
export function dispatchRop2GameFrameKey(c, code) {
  switch (code) {
    // table rows -1/'2' → moveAndCheck(0) … -4/'6' → moveAndCheck(3)
    case -1:
    case 0x32: return rop2IdleCursorStep(c, ROP2_DIR.UP);
    case -2:
    case 0x38: return rop2IdleCursorStep(c, ROP2_DIR.DOWN);
    case -3:
    case 0x34: return rop2IdleCursorStep(c, ROP2_DIR.LEFT);
    case -4:
    case 0x36: return rop2IdleCursorStep(c, ROP2_DIR.RIGHT);
    case -5:
    case 0x35:
      // Case 11 (-5 @ 0x44dc8, '5' @ 0x44eb0): Cursor_pressOkKey @ 0x45028 runs
      // at the CURRENT cursor; the shared tail below spends the key.
      void rop2IdlePressOk(c)
        .then((v) => { c.canvas.dataset.rop2SoftkeyTap = `key:OK:${v}`; })
        .catch((error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
      return 'ok-pending';
    default: return 'spent';
  }
}

/**
 * GameFrame_KeyProc @ 0x44d3c on one idle GameFrame (the pump's room slice):
 * the camera/banner gate keeps the key latched (@ 0x44d84), a direction key
 * runs Cursor_moveAndCheck (table @ 0x44dc8-@ 0x44dd8 and the '2'/'4'/'6'/'8'
 * rows @ 0x44ea0-0x44eb4), and the tail (@ 0x44ef8) keeps a HELD direction
 * latched for the next frame.
 * @param {any} c
 * @param {any} snap
 * @returns {string | null}
 */
export function rop2GameFrameKeyProcFrame(c, snap) {
  const latch = c.state.input.keyLatch;
  if (latch.code === ROP2_NOKEY || !rop2GameFrameOwnsKeys(c, snap)) return null;
  const g = c.rop2.session.game;
  if (!rop2GameFrameKeyGate(latch, { cameraState: rop2WorldCameraState(c), titleBannerStep: g.titleBannerStep ?? -1 })) {
    c.canvas.dataset.rop2GameFrameKey = 'gated';
    return 'gated';
  }
  const code = latch.code;
  let verdict = 'spent';
  try {
    if (ROP2_GF_DEFERRED_KEYS.has(code)) {
      // The element-changing arms spend the key first (@ 0x44ee8 / tail
      // @ 0x44f3c `str NOKEY`): the new element never sees it.
      const tail = rop2GameFrameKeyProcTail(latch);
      verdict = rop2GameFrameKeyArm(c, code);
      c.canvas.dataset.rop2GameFrameKey = `${verdict}:${tail}`;
      c.canvas.dataset.rop2SoftkeyTap = `key:${rop2KeyIntent(code)}:${verdict}`;
      return verdict;
    }
    verdict = dispatchRop2GameFrameKey(c, code);
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  }
  const tail = rop2GameFrameKeyProcTail(latch);
  c.canvas.dataset.rop2GameFrameKey = `${verdict}:${tail}`;
  return verdict;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function pauseRop2QuickSavePlayClock(c) {
  const playRunning = !c.rop2.playtimePaused && !c.rop2.session?.playTimePaused && !c.rop2.session?.entrySettle;
  if (playRunning) {
    const playStart = readRop2WorldClockAnchor(c);
    const playFracMs = playStart > 0 ? clampRop2WorldWallDelta(c, readRop2WallMs(c) - playStart, 'GameFrame_PlaytimePause:clamp-negative-delta') : 0;
    if (playFracMs !== 0) {
      try { c.rop2VmFn('accruePlayTime').call(c.rop2.session, playFracMs); } catch { /* expected: best effort */ }
    }
  }
  try { c.rop2?.session?.pausePlayTime?.(true); } catch { /* expected: best effort */ }
  c.rop2.playtimePaused = true;
}

/**
 * @param {any} c
 * @param {boolean} isQuickSave
 * @returns {boolean}
 */
export function prePauseRop2ArmClocks(c, isQuickSave) {
  const t2 = c.rop2.session?.game?.timer2;
  const chapterRunning = Boolean(t2 && t2.loaded && t2.limitMs > 0 && !t2.paused);
  if (chapterRunning) {
    const chapStart = readRop2WorldClockAnchor(c);
    const chapFracMs = chapStart > 0 ? clampRop2WorldWallDelta(c, readRop2WallMs(c) - chapStart, 'GameFrame_TimerPause:clamp-negative-chapter-delta') : 0;
    if (chapFracMs !== 0) {
      try { c.rop2VmFn('accrueChapterTime').call(c.rop2.session, chapFracMs); } catch { /* expected: best effort */ }
    }
    c.rop2.chapterClockSampleAt = 0;
  }
  try { c.rop2VmFn('pauseGameTimer').call(c.rop2.session, true); } catch { /* expected: session not ready */ }
  if (isQuickSave) pauseRop2QuickSavePlayClock(c);
  return chapterRunning;
}

/**
 * @param {any} c
 * @param {boolean} wasChapterRunning
 * @returns {string}
 */
export function openRop2QuickMenuWithArm(c, wasChapterRunning) {
  const verdict = c.rop2OpenQuickMenu();
  if ((verdict === 'quickmenu:refused' || !c.state.qm.active?.open) && wasChapterRunning
    && applyRop2WorldPatchFlag(c, 'ROP2-B17', 'GameFrame_KeyProc:refused-3-timer-unpause', { verdict })) {
    try { c.rop2VmFn('pauseGameTimer').call(c.rop2.session, false); } catch { /* expected: session not ready */ }
    c.rop2.chapterClockSampleAt = readRop2WallMs(c);
  }
  return verdict;
}

/**
 * GameFrame_KeyProc's non-direction, non-OK arms on the frame that processes
 * the latched key (table @ 0x44d9c, index code+0x10):
 *    -16  @ 0x44ec4 TimerPause(1)+PlaytimePause(1) → GameMenu_OnMsgOpen(-1)
 *    '7'/'9' @ 0x44eb8/@ 0x44ec0 → same pause → GameMenu_OpenShortMenu
 *    '0'  @ 0x44e9c → QuikSave_OnMsgOpen(0) @ 0x44f7c
 *    '1'  @ 0x44f50 GameData_initUseChar + Cursor_changeCursor(0)
 *    '3'  @ 0x44fbc TimerPause(1) + QuickMenu_OnMsgOpen(1,1)
 *    '*'  @ 0x44f94 the situation event (situOn gate).
 * @param {any} c
 * @param {number} code
 * @returns {string}
 */
export function rop2GameFrameKeyArm(c, code) {
  const fail = /** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); };
  const later = /** @param {any} label @param {any} promise */ (label, promise) => {
    void promise.then(/** @param {any} v */ (v) => { c.canvas.dataset.rop2SoftkeyTap = `key:${label}:${v}`; }).catch(fail);
    return `${label === 'CLR' ? 'menu' : label}-pending`;
  };
  let wasChapterRunning = false;
  // ORIGINAL-BUG P2-S05-R2-04: a refused '3' leaves this frame paused (its alarm/expiry poll is skipped); repeated refusals keep postponing it.
  if (code === 0x33 || code === 0x30) wasChapterRunning = prePauseRop2ArmClocks(c, code === 0x30);
  switch (code) {
    case -16: {
      const p = typeof c.openRoP2NativeMenu === 'function' ? c.openRoP2NativeMenu() : Promise.resolve(false);
      return later('CLR', p.then(/** @param {any} v */ (v) => (v ? 'menu-notebook' : 'consume-menu-locked')));
    }
    case 0x37:
    case 0x39: {
      const key = code === 0x37 ? '7' : '9';
      return later(key, Promise.resolve(c.openRoP2ShortMenu?.(key) ?? 'shortmenu-missing'));
    }
    case 0x30:
      return typeof c.rop2WorldQuikSave === 'function' ? c.rop2WorldQuikSave() : 'world:quiksave-missing';
    case 0x31: return rop2IdleCursorReset(c);
    case 0x33: return openRop2QuickMenuWithArm(c, wasChapterRunning);
    case 0x2a: return later('*', rop2IdleSituEvent(c));
    default: return 'spent';
  }
}

/**
 * A phone key went up: nBASE_KeyReleased of the element that owns the frame —
 * MiniGame_KeyReleased @ 0x64104 / GameFrame_KeyReleased @ 0x45068; every other
 * element installs MainFrame_NullKey @ 0x5b888 (a key held across an
 * event/menu handoff stays latched).
 * @param {any} c
 * @returns {string}
 */
export function rop2KeyReleaseRoute(c) {
  const d = c.canvas.dataset;
  const policy = c.patchPolicy ?? ROP2_FALLBACK_POLICY;
  if (c.state.mini.active) {
    // S13-R2-03 / S13-R3-02: LoadFrame_SetElementFunc @ 0x5b540..@ 0x5b578
    // installs MainFrame_NullKey until the loadWhat-6 timerCB (@ 0x68c80/
    // @ 0x68c84) installs MiniGame_SetElementFunc @ 0x67d40 and finishes its
    // first MiniGame_Render; once that visible intro render finishes,
    // MiniGame_KeyReleased @ 0x64104 owns releases.
    if (c.state.mini.active.slices === 0 && !c.state.mini.active.firstRenderDone) {
      d.rop2KeyRelease = 'minigame-load';
      return 'minigame-load';
    }
    rop2MiniGameKeyReleased(c.state.input.keyLatch, /** @type {any} */ ({ policy }));
    d.rop2KeyRelease = 'minigame';
    return 'minigame';
  }
  let snap = null;
  try { snap = c.rop2.session.snapshot(); } catch { snap = null; }
  if (c.state.session.gameStarted && (snap?.wait ?? c.rop2.session?.wait) === 'minigame') {
    if (c.rop2.miniMounting) {
      if (c.rop2.appHidden) return 'hidden';
      (c.rop2.miniLoadInputs ??= []).push({ kind: 'keyup' });
      d.rop2KeyRelease = 'defer-minigame-loading';
      return 'defer-minigame-loading';
    }
    d.rop2KeyRelease = 'minigame-load';
    return 'minigame-load';
  }
  if (!rop2GameFrameOwnsKeys(c, snap)) {
    d.rop2KeyRelease = 'null-key';
    return 'null-key';
  }
  rop2GameFrameKeyReleased(c.state.input.keyLatch, /** @type {any} */ ({ policy }));
  // Cursor_getCursorMot()==2 → setStandbyMot @ 0x450f0; getBCursorMot()
  // ==2 → defMotBefCursor @ 0x450d4.
  const vis = c.rop2.roomCursorVisual?.() ?? null;
  const nav = c.state.world.nav;
  if (vis && (vis.motion === 2 || vis.savedMotion === 2) && nav) {
    rop2PublishRoomCursor(c, nav, 'release');
    void Promise.resolve(c.rop2RepaintAfterTap?.()).catch((error) => { d.rop2HostError = String(error?.message ?? error); });
  }
  d.rop2KeyRelease = 'gameframe';
  return 'gameframe';
}
