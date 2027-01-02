// @ts-check
/**
 * Pack-1 (`검은방`) world-input lane — dialogue advance, native confirm dispatch and inspect actions.
 *
 * Extracted from `../world-input.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import {
  eligibleRoomEdge,
  hitTest,
  inspectAt,
  isRoomIdle,
  tryRoomEdge,
  useTransferredItemOn,
} from '../../application/player-actions.js';
import { dialogueLayout } from '../../../../platform/classic/scene.js';
import { dialogueKeyOf, flatPageItems } from '../dialogue-reveal.js';
import {
  stateOf,
  screenOf,
  sessionOf,
  requestOf,
  menuOf,
  quicksaveOf,
  minigameOf,
  chromeOf,
  gateCurrent,
  tapUsesItem,
  callLane,
  notifyVia,
  nativeMenuIsOpen,
  paintBusy,
  quickSaveOwnsInput,
  terminalOwnsCanvas,
  hasTypedTerminalPending,
  syncChromeLane,
  renderGameLane,
  consumeEntryEffectsLane,
  syncPlacedBankLane,
  ensureTrackLane,
  queueRoomKeyWithPatch,
  WAIT_NOTICE_TEXT,
} from './shared.js';
import { shouldPauseTimerOnConfirm } from './pointer-projection.js';
import { currentNativeCursorOwner } from './native-cursor.js';
import {
  shouldHoldConfirmCompletion,
  finishPassiveReceipt,
  dispatchCursorConfirm,
  noteEventHandoff,
  resetFrameAfterDispatchedConfirm,
} from './cursor-paint.js';

/**
 * Only a current, successfully painted cursor can dispatch Cursor_doingOkKey.
 * @param {any} c
 * @param {any} receipt
 * @param {number} token
 * @param {{ deferMenuClose?: boolean, holdCompletion?: boolean }} [options]
 * @returns {boolean}
 */
export function finishNativeCursorPaint(c, receipt, token, options = {}) {
  const { deferMenuClose = false, holdCompletion = false } = options ?? {};
  if (!receipt || receipt.owner !== currentNativeCursorOwner(c) || !gateCurrent(c, token)
    || token !== requestOf(c)) return false;
  receipt.dispatched = false;
  receipt.held = false;
  if (receipt.movement) {
    finishPassiveReceipt(receipt);
    return false; // Movement paint never dispatches an OK event.
  }
  if (receipt.idle) {
    finishPassiveReceipt(receipt);
    return false; // Idle paint never dispatches an OK event.
  }
  if (shouldHoldConfirmCompletion(c, receipt, holdCompletion)) {
    receipt.held = true;
    return false;
  }
  if (!receipt.owner.input.painted(receipt.motion)) return false;
  const session = sessionOf(c);
  const live = session.snapshot();
  if (!isRoomIdle(live)) return false;
  const outcome = dispatchCursorConfirm(c, live, receipt);
  receipt.dispatched = outcome.result?.dispatched === true;
  noteEventHandoff(c, outcome.after);
  // S05-V02: GameFrame_checkTouchPoint 0x3c700 stores the HUD key during this
  // Render and Cursor_doingOkKey 0x309e4 -> GameFrame_TimerPause 0x3d0cc never
  // clears it, so the next GameFrame_Process 0x3d784 executes it. Keep the
  // admitted key's reservation through the confirm pause (pauseTimer re-points
  // it to the new timerRun) so it acts at the next idle Process.
  if (shouldPauseTimerOnConfirm(outcome.result, outcome.hit, { nativeRop1: true })) {
    callLane(c, 'pauseTimer', { preserveKeys: true });
  }
  // drawCursor can replace GMenuFrame's callbacks with EventMgr callbacks.
  // Continue only drawMap's effect/focus suffix and the existing HUD, with
  // no synthetic Process, EventMgr_Render, or MainFrame reset.
  if (!deferMenuClose && nativeMenuIsOpen(c) && !isRoomIdle(session.snapshot())) {
    callLane(c, 'closeNativeMenuSilent');
  }
  consumeEntryEffectsLane(c, token);
  const lastSnap = stateOf(c).session.lastSnap;
  stateOf(c).screen.lastDialogueKey = dialogueKeyOf(lastSnap);
  syncPlacedBankLane(c, lastSnap);
  ensureTrackLane(c, callLane(c, 'trackKeyFor', lastSnap), token);
  const chrome = chromeOf(c);
  if (chrome) chrome.lastPanelSig = null;
  syncChromeLane(c);
  resetFrameAfterDispatchedConfirm(c, receipt, live);
  return true;
}

// ------------------------------ room input -------------------------------

/**
 * Queue a deferred advance for an old textbox/request identity.
 * @param {any} c
 * @param {number} nativeKey
 * @returns {void}
 */
export function queueBusyAdvance(c, nativeKey) {
  const state = stateOf(c);
  const live = sessionOf(c);
  const inputSnap = live.snapshot();
  // Bind deferred Pack1 input before the latch exists too. A queued key
  // for an old request/textbox must never acknowledge a replacement with
  // the same authored text ID. Other packs retain their existing route.
  const owner = live.gamePack?.id === 1 ? {
    session: live,
    request: requestOf(c),
    mapId: inputSnap.mapId,
    wait: inputSnap.wait,
    dialogue: live.dialogue,
    popup: live.popup,
    queueHead: live.funcQueue?.[0],
  } : null;
  state.input.pendingActions.push({
    label: 'advance',
    thunk: () => {
      const session = sessionOf(c);
      if (!session) return;
      if (owner) {
        if (session !== owner.session || requestOf(c) !== owner.request || !gateCurrent(c, owner.request)) return;
        const next = session.snapshot();
        if (next.mapId !== owner.mapId || next.wait !== owner.wait
          || session.dialogue !== owner.dialogue || session.popup !== owner.popup
          || session.funcQueue?.[0] !== owner.queueHead) return;
      }
      advanceInput(c, nativeKey);
    },
  });
}

/**
 * Packs 2-6 page/reveal route inside the dialogue action.
 * @param {any} c
 * @param {any} liveSnap
 * @param {number} token
 * @returns {void}
 */
export function advancePackDialoguePage(c, liveSnap, token) {
  const liveLayout = dialogueLayout(liveSnap, liveSnap.effectSprite !== null);
  if (!liveLayout) return;
  const pages = callLane(c, 'pagesForDialogue', liveSnap, liveLayout);
  if (!Array.isArray(pages) || pages.length === 0) return;
  const state = stateOf(c);
  const page = pages[Math.min(state.screen.pageIndex, pages.length - 1)];
  const total = flatPageItems(page).length;
  if (state.screen.revealShown < total
    || (liveSnap.gamePack?.id === 1 && state.screen.pagesCache.nativeRawOffset < page.rawEnd)) {
    // Partial click reveals the whole page first; the next click turns it.
    state.screen.revealShown = total;
    state.screen.pagesCache.nativeRawOffset = page.rawEnd;
    state.screen.pagesCache.nativePagePending = false;
    const session = sessionOf(c);
    state.session.lastSnap = session.snapshot();
    syncChromeLane(c);
    if (gateCurrent(c, token) && !paintBusy(c)) renderGameLane(c, token);
    return;
  }
  if (state.screen.pageIndex < pages.length - 1) {
    state.screen.pageIndex += 1;
    state.screen.revealShown = 0;
    state.screen.pagesCache.nativePagePending = false;
    syncChromeLane(c);
    if (gateCurrent(c, token) && !paintBusy(c)) renderGameLane(c, token);
    return;
  }
  sessionOf(c).advanceDialogue();
  callLane(c, 'afterResume', token);
}

/**
 * Dialogue click route: reveal/advance pages, then the session.
 * @param {any} c
 * @param {any} live
 * @param {number} token
 * @returns {void}
 */
export function runDialogueAdvance(c, live, token) {
  const thunk = /** @param {any} actionToken */ (actionToken) => {
    const session = sessionOf(c);
    if (!session) return;
    const next = session.snapshot();
    if (next.wait !== 'dialogue') return;
    if (session.gamePack?.id === 1) {
      const inputSession = session;
      session.requestDialogueProceed?.(() => session === inputSession
        && requestOf(c) === actionToken && gateCurrent(c, actionToken), () => {
        const proceed = { textbox: inputSession.dialogue, result: 'pending' };
        callLane(c, 'tickDialogueReveal', inputSession.snapshot(), inputSession.dialogue, proceed);
        return proceed.result;
      });
      return;
    }
    advancePackDialoguePage(c, next, actionToken);
  };
  const run = c?.api?.runAction;
  if (typeof run === 'function') run.call(c.api, 'dialogue', thunk);
  else thunk(token);
}

/**
 * Native EventMgr_KeyPressed 0x379d0..0x379fc: OK/-2 zeroes _scriptDelay so
 * the opcode-14 wait completes on the next frame.
 * @param {any} live
 * @returns {void}
 */
export function cutDelayWait(live) {
  try {
    live.cutDelay?.();
  } catch {
    /* expected: best-effort; the next tick completes the wait */
  }
}

/**
 * Exclusive input owners that swallow a generic advance, including the
 * native loader's NullKey hold and a pending native wait acknowledgement.
 * @param {any} c
 * @param {any} live
 * @param {any} inputSnap
 * @returns {boolean}
 */
export function advanceInputBlocked(c, live, inputSnap) {
  if (quickSaveOwnsInput(c)) return true;
  if (nativeMenuIsOpen(c)) return true; // exclusive owner: menu keys only
  if (minigameOf(c)?.mg) return true; // the mounted minigame view owns all input
  if (live.gamePack?.id === 1 && live.hasPendingNativeWaitAck?.()) return true;
  // The native loader's NullKey owner drops input; do this before queuing
  // against async paint, so a loader-time key cannot leak into the next room.
  return live.gamePack?.id === 1 && inputSnap.wait === 'loader';
}

/**
 * Input: dismiss popups, reveal/advance pages, then the session; never
 * auto-advance. Input is serialized with async paint: while a paint owns the
 * flag the request is queued (never mutating the session mid-render, so a
 * later didRender can never ack a NEW sprite for an OLD paint).
 * @param {any} c
 * @param {number} [nativeKey]
 * @param {any} [keyEvent]
 * @returns {void}
 */
export function advanceInput(c, nativeKey = -5, keyEvent = null) {
  const state = stateOf(c);
  const live = sessionOf(c);
  if (!state || !live || screenOf(c)?.screen !== 'game' || state.session.halt || state.session.paused) return;
  const inputSnap = live.snapshot();
  if (advanceInputBlocked(c, live, inputSnap)) return;
  // GameFrame_KeyPressed stores OK even while camera movement blocks
  // KeyProcess. Keep it in the native slot, including during async paint.
  if (live.gamePack?.id === 1 && isRoomIdle(inputSnap)) {
    confirmAt(c, inputSnap.cursor, nativeKey, keyEvent);
    return;
  }
  if (paintBusy(c)) {
    queueBusyAdvance(c, nativeKey);
    return;
  }
  const token = requestOf(c);
  const snap = live.snapshot();
  if (snap.error || snap.wait === 'blocked') return;
  if (snap.wait === 'popup') {
    // Popup dismiss only — never advanceDialogue while a popup waits.
    callLane(c, 'dismissPopupOfType', snap.popup?.type ?? 2);
    return;
  }
  if (snap.wait === 'delay') {
    cutDelayWait(live);
    return;
  }
  if (WAIT_NOTICE_TEXT[snap.wait]) {
    // These waits own their panels; the generic 다음 button never answers
    // choices, fakes minigames, confirms game overs, or leaves credits.
    // S06-sweep: EventMgr_KeyPressed 0x378fc returns silently for these waits
    // (select 0x37940 ble to 0x37920); pack 1 writes no #status sentence,
    // packs 2-6 keep it.
    if (live.gamePack?.id !== 1) notifyVia(c, WAIT_NOTICE_TEXT[snap.wait]);
    return;
  }
  if (snap.wait !== 'dialogue') {
    // Room idle: confirm the hotspot under the session cursor.
    if (isRoomIdle(snap)) confirmAt(c, { x: snap.cursor.x, y: snap.cursor.y });
    return;
  }
  runDialogueAdvance(c, live, token);
}

/**
 * @param {any} c
 * @param {{ x: number, y: number }} world
 * @param {number} nativeKey
 * @param {any} keyIdentity
 * @returns {void}
 */
export function confirmPack1(c, world, nativeKey, keyIdentity) {
  const state = stateOf(c);
  const live = sessionOf(c);
  const snap = live.snapshot();
  if (state.session.paused || state.session.halt || minigameOf(c)?.mg || !isRoomIdle(snap)) return;
  const owner = currentNativeCursorOwner(c, true);
  if (!owner) return;
  // Approved ROP1-B88 (S05-01, round 8): the APK keeps the first stored key
  // (GameFrame_KeyPressed 0x3dc70..0x3dc80); this OK replaces it.
  if (!queueRoomKeyWithPatch(c, owner.input, { kind: 'ok', nativeKey, ...keyIdentity }, 'confirmAt.okKey')) return;
  const menu = menuOf(c);
  const quicksave = quicksaveOf(c);
  if (live.nativeCursorInput?.key?.kind !== 'menu' && menu) menu.pendingNativeMenuOpen = null;
  if (live.nativeCursorInput?.key?.kind !== 'quicksave' && quicksave) quicksave.pendingNativeQuickSave = null;
}

/**
 * @param {any} c
 * @param {{ x: number, y: number }} world
 * @param {number} token
 * @returns {void}
 */
export function inspectAtRoomPoint(c, world, token) {
  const state = stateOf(c);
  const live = sessionOf(c);
  const snap = live.snapshot();
  if (!isRoomIdle(snap)) return;
  const point = { x: world.x, y: world.y };
  // Native touch move before OK: the camera follows per the Cursor_moveX
  // deadzone rule; the session call is optional-chained so the tree stays
  // runnable until the VM seam lands (PKG-A).
  try {
    live.touchMoveTo?.(point.x, point.y);
  } catch {
    /* expected: clamped/busy points still use the same hit order */
  }
  // Re-read after the move (Cursor_doingOkKey order): edge/hotspot dispatch
  // sees the post-move cursor and camera.
  const map = state.assets.maps.get(live.snapshot().mapId);
  const after = live.snapshot();
  // Native Cursor_doingOkKey 0x309e8: an eligible edge wins over any
  // overlapping hotspot or armed-item target. One chosen dispatch, no
  // fallback; the armed tuple is consumed only by the item path below.
  // The edge branch (0x30a64) never pauses the gas timer.
  if (eligibleRoomEdge(after) !== 0) {
    tryRoomEdge(live, after);
    callLane(c, 'afterResume', token);
    callLane(c, 'focusCanvas');
    return;
  }
  /** @type {any} */
  let result;
  let hit;
  if (tapUsesItem(state.menu.armedUseSlot, state.menu.useCursorArmed)) {
    hit = hitTest(point, after, map, state.assets.sprites);
    if (hit === null) {
      notifyVia(c, '아무 반응이 없습니다.');
      return;
    }
    result = useTransferredItemOn(live, hit.eventId);
    state.menu.armedUseSlot = null;
    state.menu.useCursorArmed = false;
    notifyVia(c, '아이템을 사용했습니다.');
  } else {
    result = inspectAt(live, point, after, map, state.assets.sprites);
    hit = result.hit;
    if (hit === null) {
      notifyVia(c, '아무 반응이 없습니다.');
      return;
    }
  }
  if (result && result.dispatched === false && result.hit === null) return;
  // Native Cursor_doingOkKey 0x30a44 GameFrame_TimerPause(1): freeze the gas
  // clock once a hotspot/item-use tap actually dispatched. The existing
  // idle-only resume in gameStep is the GameFrame_Process TimerPause(0)
  // counterpart (covers op-25 loads + destination entry events); a mid-event
  // opcode 22 still restarts through processEffects 'timer' -> startTimer.
  if (shouldPauseTimerOnConfirm(result, hit)) callLane(c, 'pauseTimer');
  callLane(c, 'afterResume', token);
  callLane(c, 'focusCanvas');
}

/**
 * @param {any} c
 * @param {{ x: number, y: number }} world
 * @returns {void}
 */
export function runInspectAction(c, world) {
  const state = stateOf(c);
  if (!sessionOf(c) || screenOf(c)?.screen !== 'game' || state?.session?.halt || state?.session?.paused) return;
  const thunk = /** @param {any} token */ (token) => inspectAtRoomPoint(c, world, token);
  const run = c?.api?.runAction;
  if (typeof run === 'function') run.call(c.api, 'inspect', thunk);
  else thunk(requestOf(c));
}

/**
 * Confirm/investigate the hotspot at a world point (trigger type 1).
 * Native GameFrame_checkTouchPoint 0x3c840..0x3c874 runs the tap through
 * Cursor_forTouchMoveX/Y -> Cursor_moveDirectX/Y -> Cursor_moveX 0x31118 /
 * moveY 0x30e9c first (the camera follows by the deadzone-follow delta),
 * and only afterwards issues OK (-5 at 0x3c860..0x3c870, Cursor_doingOkKey
 * 0x309e4 order: eligible edge wins, then the hotspot/item-use dispatch).
 * An armed item is already fully selected, so the tap only enters item-use
 * cursor mode and inspects — it never reselects and never resets the actor.
 * @param {any} c
 * @param {{ x: number, y: number }} world
 * @param {number} [nativeKey]
 * @param {any} [keyEvent]
 * @returns {void}
 */
export function confirmAt(c, world, nativeKey = -5, keyEvent = null) {
  const keyIdentity = keyEvent && typeof keyEvent === 'object'
    ? { code: keyEvent.code, keyChar: keyEvent.key } : null;
  if (quickSaveOwnsInput(c)) return;
  if (nativeMenuIsOpen(c)) return; // exclusive owner: no room dispatch beneath it
  if (terminalOwnsCanvas(c) || hasTypedTerminalPending(c)) return; // terminal owns canvas
  if (sessionOf(c)?.gamePack?.id === 1) {
    confirmPack1(c, world, nativeKey, keyIdentity);
    return;
  }
  runInspectAction(c, world);
}

// ------------------------------- installer -------------------------------
