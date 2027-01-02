// @ts-check
/**
 * Pack-2 host input router — Logical tap router (saved/menu/pre-game/terminal/world) and softkey tap runner.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { rop2QuickMenuTap } from '../../presentation/ui/quick-menu.js';
import { syncRop2ScenePaintRetry } from '../state.js';
import { rop2EventOwnsTouch } from './event-touch.js';
import { readRop2InputPolicy, latchRop2TouchPoint } from './shared.js';
import { latchRop2QuikSaveTap } from './world-touch.js';

/**
 * @param {any} c
 * @param {PointerEvent} event
 * @returns {Promise<void>}
 */
export async function handleRoP2SoftkeyTap(c, event) {
  const p = c.eventLogicalPoint(event);
  if (!p) return;
  await routeRoP2LogicalTap(c, p.x, p.y);
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function hasRop2ScenePaintRetryAlternateOwner(c) {
  if (!c.state.session?.gameStarted || c.state.mini?.active || c.rop2?.miniMounting) return true;
  if (c.rop2?.menuLoading || c.state.menu?.active?.isOpen?.()) return true;
  return false;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function hasRop2ScenePaintRetryAlternateWait(c) {
  const wait = c.rop2?.session?.wait;
  if (wait === 'minigame' || wait === 'gameover' || wait === 'credits') return true;
  return wait === 'loader' && c.rop2?.session?.pendingLoader?.reason === 'minigame-exit';
}

/**
 * A matching scene-paint retry (the WEB 'cannot load' notice) owns failure
 * handling, unlike a merely pending healthy paint: only NEW gameplay taps /
 * keydowns aimed at it are inert and must not replay after the repaint.
 * Key-ups keep the S21-03 FIFO order behind already-accepted presses (see
 * handleRop2Keyup). Menu, minigame and pre-game owners keep their inputs;
 * stale retry scopes are discarded by syncRop2ScenePaintRetry.
 * @param {any} c
 * @returns {boolean}
 */
export function hasActiveRop2ScenePaintRetry(c) {
  if (!c.state.frame?.scenePaintRetry) return false; // fast path: no failure notice
  if (syncRop2ScenePaintRetry(c) === null) return false;
  if (hasRop2ScenePaintRetryAlternateOwner(c)) return false;
  return !hasRop2ScenePaintRetryAlternateWait(c);
}

/**
 * The shared logical tap router (canvas pointer, margin clamp and deferred
 * replay all land here). Returns after the first owner answers.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<void>}
 */
export async function routeRoP2LogicalTap(c, lx, ly) {
  try { c.state.session.host.audio.noteGesture(); } catch { /* expected: autoplay retry is best-effort */ }
  if (hasActiveRop2ScenePaintRetry(c)) {
    // Aimed at the retry notice: inert now and after the repaint, never queued
    // (checked before the resume/dialogue deferrals so it cannot park ahead).
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:consume-scene-retry`;
    return;
  }
  if (c.state.frame.resumeFrameActive) {
    // S23-R4-02: MainActivity$GameSurface.queueTouch queues on GLSurfaceView FIFO.
    c.rop2DeferInput({ kind: 'tap', x: lx, y: ly });
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-resume-frame`;
    return;
  }
  if (c.state.session.gameStarted && c.rop2.dialogueInputBlocked?.() === true) {
    // S21-13: the close-up art load still owns the frame; S05-09: park and
    // replay when the gate opens instead of dropping the press.
    c.rop2DeferInput({ kind: 'tap', x: lx, y: ly });
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-dialogue-loading`;
    return;
  }
  const panel = typeof document !== 'undefined' && typeof document.getElementById === 'function'
    ? document.getElementById('rop2-notebook-panel') : null;
  if (panel && !panel.hidden) return; // inspect harness mirror
  if (routeRop2SavedInputTap(c, lx, ly)) return;
  if (routeRop2MenuTap(c, lx, ly)) return;
  let snap;
  try { snap = c.rop2.session.snapshot(); } catch { return; }
  if (snap.error) return;
  if (!c.state.session.gameStarted) { routeRop2PreGameTap(c, snap, lx, ly); return; }
  if (routeRop2TerminalTap(c, snap, lx, ly)) return;
  routeRop2WorldTap(c, snap, lx, ly);
}

/**
 * QuikSave modal and QuickMenu element input.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {boolean} true when answered
 */
export function routeRop2SavedInputTap(c, lx, ly) {
  if (c.state.save.worldSaveStep !== 0 || c.state.save.collSaveStep !== 0) {
    const latched = latchRop2QuikSaveTap(c, lx, ly);
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${latched ? 'quicksave:touch-pending' : 'quicksave:touch-dropped'}`;
    return true;
  }
  if (!c.state.qm.active?.open) return false;
  const parked = rop2QuickMenuTap(c.state.qm.active, lx, ly, /** @type {any} */ ({ policy: readRop2InputPolicy(c) }));
  c.rop2QmPublish({ verdict: parked ? 'touch-parked' : 'touch-pending' });
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:quickmenu:${parked ? 'parked' : 'dropped'}`;
  return true;
}

/**
 * Notebook owners / cold menu loading.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {boolean} true when answered
 */
export function routeRop2MenuTap(c, lx, ly) {
  const tapPolicyOpt = readRop2InputPolicy(c);
  if (c.rop2?.menuLoading?.origin === 'room') {
    c.rop2DeferInput({ kind: 'tap', x: lx, y: ly });
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-menu-first-frame`;
    return true;
  }
  if (c.state.menu.active.isOpen()) {
    const verdict = latchRop2TouchPoint(c, lx, ly, { policy: tapPolicyOpt })
      ? 'menu:touch-pending' : 'menu:touch-dropped';
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
    c.canvas.dataset.rop2TapSeq = String((Number(c.canvas.dataset.rop2TapSeq) || 0) + 1);
    return true;
  }
  if (!c.rop2.menuLoading) return false;
  // S21-04 / S05-09: queue the remaining asynchronous menu-loading input
  // interval when GameMenu is not yet open.
  c.rop2DeferInput({ kind: 'tap', x: lx, y: ly });
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-menu-loading`;
  return true;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {void}
 */
export function routeRop2PreGameTap(c, snap, lx, ly) {
  if (c.state.session.host?.pendingLoadWhat3 || c.state.session.host?.pendingLoadWhat5) {
    // S07-04 / S08-V02: LoadFrame_SetElementFunc @ 0x5b53c -> MainFrame_NullPoint.
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:consume-no-owner`;
    return;
  }
  // S22-07: the MenuFrame owners install MainFrame_ElementPointXY, so the
  // press is only stored and their next frame consumes it.
  const hubMounted = c.state.session.collectionHub.status().mounted;
  const titleStatus = c.state.session.host.title.status();
  const immediate = !hubMounted && !c.state.menu.optOverlay
    && titleStatus.mounted && ['gameinfo', 'logo', 'title'].includes(titleStatus.phase);
  if (!immediate && (hubMounted || c.state.menu.optOverlay || titleStatus.mounted)) {
    const latched = latchRop2TouchPoint(c, lx, ly, { policy: readRop2InputPolicy(c) });
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${latched ? 'title:touch-pending' : 'title:touch-dropped'}`;
    c.canvas.dataset.rop2TapSeq = String((Number(c.canvas.dataset.rop2TapSeq) || 0) + 1);
    return;
  }
  if (hubMounted) {
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:collection:${c.state.session.collectionHub.handlePointer(lx, ly) ?? 'none'}`;
    return;
  }
  if (c.state.menu.optOverlay) {
    // The title-side OptMenu owns pre-game input while mounted
    // (OptMenu_checkTouchPoint @ 0x474cc zones).
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${c.rop2TitleOptionsTap(lx, ly)}`;
    return;
  }
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:title:${c.state.session.host.title.handlePointer(lx, ly) ?? 'none'}`;
  void snap;
}

/**
 * Terminal waits own their surfaces; each has its own press rule.
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {boolean} true when answered
 */
export function routeRop2TerminalTap(c, snap, lx, ly) {
  if (snap.wait === 'gameover' || c.canvas.dataset.rop2State === 'gameover') {
    routeRop2GameOverTap(c, lx, ly);
    return true;
  }
  if (snap.wait === 'credits') {
    routeRop2CreditsTap(c, lx, ly);
    return true;
  }
  if (snap.wait === 'minigame') {
    routeRop2MinigameTap(c, snap, lx, ly);
    return true;
  }
  if (snap.wait === 'loader'
    && (snap.pendingLoader?.reason ?? c.rop2.session?.pendingLoader?.reason) === 'minigame-exit') {
    // S21-06: LoadFrame_SetElementFunc @ 0x5b53c installs MainFrame_NullPoint.
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:loader:null-touch`;
    return true;
  }
  return false;
}

/**
 * Native GAMEOVER: QuikSave_OnMsgOpen @ 0x45b9c (and EventMgr_OnMsgEvent before
 * it) installs MainFrame_setTouchPoint @ 0x5be18.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {void}
 */
export function routeRop2GameOverTap(c, lx, ly) {
  c.ensureRop2GameOverMount();
  const goSt = c.state.session.host.gameover.status?.() ?? null;
  const goId = goSt?.endingId;
  const goLoadFrame = Number.isInteger(goId) && goId >= 3 && goId <= 9;
  let verdict;
  if (goSt?.inputRetired !== true) {
    verdict = `gameover:${c.state.session.host.gameover.handlePointer(lx, ly) ?? 'none'}`;
  } else if (goLoadFrame) {
    // S17-R3-02: the rewind arm of GameFrame_freeGameOver @ 0x43770 installs
    // MainFrame_Null for PointPress (@ 0x5b568-@ 0x5b578): the tap is dropped.
    verdict = 'gameover:null-input';
  } else {
    // S17-R3-02: every other id leaves the EventMgr element installed; the
    // press is stored and consumed by EventMgr_checkTouchPoint @ 0x39b04.
    verdict = latchRop2TouchPoint(c, lx, ly, { policy: readRop2InputPolicy(c) })
      ? 'gameover:touch-pending' : 'gameover:touch-dropped';
  }
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
}

/**
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {void}
 */
export function routeRop2CreditsTap(c, lx, ly) {
  c.ensureRop2CreditsMount();
  const retired = c.state.session.host.credits.status?.()?.inputRetired === true;
  const verdict = retired
    ? (latchRop2TouchPoint(c, lx, ly, { policy: readRop2InputPolicy(c) })
      ? 'credits:touch-pending' : 'credits:touch-dropped')
    : `credits:${c.state.session.host.credits.handlePointer(lx, ly) ?? 'none'}`;
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
}

/**
 * S14-01 / S13-R2-03: LoadFrame's touch callback owns input only until the
 * loadWhat-6 timerCB finishes its first MiniGame_Render.
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {void}
 */
export function routeRop2MinigameTap(c, snap, lx, ly) {
  if (!c.state.mini.active && c.rop2.miniMounting) {
    if (c.rop2.appHidden) return;
    // S14-01: GameSurface.queueTouch waits behind the synchronous frame and
    // executes after LoadFrame_Finalize installs MiniGame_SetElementFunc.
    (c.rop2.miniLoadInputs ??= []).push({ kind: 'tap', x: lx, y: ly });
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-minigame-loading`;
    return;
  }
  if (!c.state.mini.active || (c.state.mini.active.slices === 0 && !c.state.mini.active.firstRenderDone)) {
    // Pre-loading LoadFrame interval: MainFrame_NullPoint @ 0x5b88c drops touches.
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:minigame-load:null-touch`;
    return;
  }
  // MiniGame_SetElementFunc @ 0x67d94 -> MainFrame_ElementPointXY; the next
  // MiniGame_Process @ 0x68604 runs MiniGame_checkTouchPoint @ 0x643e8.
  const verdict = latchRop2TouchPoint(c, lx, ly, { policy: readRop2InputPolicy(c) })
    ? 'minigame:touch-pending' : 'minigame:touch-dropped';
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
  void snap;
}

/**
 * The idle world frame: P2HL-1 scene paint, EventMgr touch storage, or the
 * GameFrame world cursor's stored point.
 * @param {any} c
 * @param {any} snap
 * @param {number} lx
 * @param {number} ly
 * @returns {void}
 */
export function routeRop2WorldTap(c, snap, lx, ly) {
  if (c.rop2.isScenePaintPending?.() === true || syncRop2ScenePaintRetry(c, snap)) {
    // P2HL-1 loading state: park and replay after the paint instead of
    // consuming it inertly.
    c.rop2DeferInput({ kind: 'tap', x: lx, y: ly });
    c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-loading`;
    return;
  }
  const policy = readRop2InputPolicy(c);
  let verdict;
  if (rop2EventOwnsTouch(c, snap)) {
    // EventMgr owns the frame: the press is STORED and the next frame's
    // EventMgr_checkTouchPoint consumes it (rop2EventTouchFrameHead).
    verdict = latchRop2TouchPoint(c, lx, ly, { policy }) ? 'event:touch-pending' : 'event:touch-dropped';
  } else {
    // [S05-01] MainFrame_setTouchPoint @ 0x5be18: GameFrame_Process @ 0x458b4
    // consumes it on the next GameFrame.
    verdict = latchRop2TouchPoint(c, lx, ly, { policy }) ? 'room:touch-pending' : 'room:touch-dropped';
  }
  c.canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
  // Swallowed OKs repeat their verdict; the sequence tells an observer each
  // tap WAS taken (EventMgr_keyPressedInTextBox @ 0x3d214/@ 0x3d228).
  c.canvas.dataset.rop2TapSeq = String((Number(c.canvas.dataset.rop2TapSeq) || 0) + 1);
}

/**
 * Shared tap-run wrapper (single serialized dispatch): busy gate + primary
 * button filter + error surface.
 * @param {any} c
 * @param {PointerEvent} event
 * @returns {void}
 */
export function runRoP2SoftkeyTap(c, event) {
  if (!c.rop2InputLive()) return;
  if (typeof c.isPrimaryPointerButton === 'function' && !c.isPrimaryPointerButton(event)) return;
  const p = c.eventLogicalPoint(event);
  if (!p || !c.state.input.gesture.pointerDown(event, p.x, p.y).admitted) return;
  if (c.state.input.softkeyTapBusy) return;
  c.state.input.softkeyTapBusy = true;
  handleRoP2SoftkeyTap(c, event)
    .catch((error) => {
      c.canvas.dataset.rop2SoftkeyError = String(error?.message ?? error);
      c.rop2Status?.(`검은방 2 — 터치 입력 오류: ${String(error?.message ?? error)}`);
    })
    .finally(() => { c.state.input.softkeyTapBusy = false; });
}
