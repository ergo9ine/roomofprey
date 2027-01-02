// @ts-check
/**
 * Pack-1 (`검은방`) input-router lane — shared canvas/margin pointer routing and modal tap owners.
 *
 * Extracted from `../input-router.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import {
  isMinimapCancelPoint,
  isPrimaryPointerButton,
} from '../state.js';
import {
  isQuickSaveAckReady,
  quickSaveTouchDecision,
} from '../../presentation/ui/native-quick-save.js';
import {
  stateOf,
  screenOf,
  sessionOf,
  mgOf,
  secondaryOf,
  transferDraftOf,
  inputStateOf,
  packIdOf,
  ownerOf,
  callApi,
  addCleanupFn,
  docOf,
  winOf,
  domElementOf,
  preventDefaultEvent,
  patchEnabledFor,
  firePatchFor,
  NATIVE_MINIMAP_W,
  NATIVE_MINIMAP_X,
  NATIVE_MINIMAP_H,
  NATIVE_MINIMAP_Y,
} from './shared.js';
import { pack1InputLiveFor } from './key-mapping.js';
import {
  marginTapHandlerOf,
  marginTargetEligible,
  marginClampedPoint,
  noteGameTouchForGhostClick,
} from './margin-ghost.js';
import {
  popupAckPointer,
  choicePointerTried,
  handleIdleTapPointer,
  handleEventZonePointer,
  handleHudBottomPointer,
} from './tap-owners.js';

/**
 * Document-level margin routing (MainActivity$GameSurface.onTouchEvent
 * clamps every surface touch into 0..239/0..399 and queues it).
 * @param {any} c
 * @param {any} event
 * @returns {void}
 */
export function handleMarginPointerDown(c, event) {
  try {
    // S05-01: MainActivity$GameSurface.onTouchEvent (DEX 0x3c878) never
    // reads any mouse-button state, so one press is one touch press
    // clamped into the frame wherever it lands. A non-primary button in
    // the margin is dropped exactly like on the picture (FACT 4 canvas
    // listener below) instead of becoming a clamped edge tap. Pack 1
    // only; packs 2-6 keep their margin routing.
    if (packIdOf(c) === 1 && !isPrimaryPointerButton(event)) return;
    if (!marginTargetEligible(c, event)) return;
    const clamped = marginClampedPoint(c, event);
    if (!clamped) return;
    const miniView = packIdOf(c) === 1 ? mgOf(c)?.view ?? null : null;
    if (miniView) {
      // GameSurface clamps against the active frame even when the room
      // canvas is hidden; the view owns gesture admission and Render's queue.
      if (pack1InputLiveFor(c)) miniView.pointerDown(clamped, event);
      return;
    }
    // PACK-AWARE ROUTING: multi-pack hosts route through the installed
    // margin tap seam; Pack 1 keeps the screen-gated routeCanvasPointer path.
    const marginHandler = marginTapHandlerOf(c);
    if (marginHandler) {
      marginHandler(clamped, event);
      return;
    }
    const screenName = screenOf(c);
    if (screenName === 'title' || screenName === 'game') routeCanvasPointerFor(c, clamped, event);
  } catch {
    /* expected: margin routing is best-effort */
  }
}

/**
 * Install the document-level margin clamp exactly once per host.
 * @param {any} c
 * @returns {any}
 */
export function installMarginTouchClamp(c) {
  const input = inputStateOf(c);
  if (input?.marginTouchClampInstalled === true) return;
  if (input) input.marginTouchClampInstalled = true;
  const doc = docOf(c);
  if (!doc || typeof doc.addEventListener !== 'function') return;
  const onPointerDown = /** @param {any} event @returns {any} */ (event) => handleMarginPointerDown(c, event);
  // The AbortController signal tears this listener down on host cleanup;
  // removeEventListener stays as the fallback for signal-ignoring hosts.
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const signal = controller ? controller.signal : undefined;
  doc.addEventListener('pointerdown', onPointerDown, signal ? { signal } : undefined);
  addCleanupFn(c, () => {
    try { controller?.abort(); } catch { /* expected: listener teardown is best-effort */ }
    try {
      doc.removeEventListener('pointerdown', onPointerDown);
    } catch {
      /* expected: listener teardown is best-effort */
    }
  });
}

/* ------------------------------------------------------------------ *
 * Ghost compatibility-click filter
 * ------------------------------------------------------------------ */

/** @param {any} point @returns {any} */
export function normalizeLogicalPoint(point) {
  if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) return point;
  return null;
}

/**
 * Admit the Pack-1 gesture boundary for a routed pointer.
 * @param {any} c
 * @param {any} logicalPoint
 * @param {any} event
 * @returns {any}
 */
export function pack1GestureAdmit(c, logicalPoint, event) {
  const outcome = event?.rop1GestureOutcome;
  if (outcome) return Boolean(outcome.admitted);
  const gesture = ownerOf(c, 'pack1Gesture');
  if (!gesture || typeof gesture.pointerDown !== 'function') return true;
  const result = gesture.pointerDown(event, logicalPoint.x, logicalPoint.y) ?? {};
  const flushed = Array.isArray(result.flushed) ? result.flushed : [];
  for (const entry of flushed) mgOf(c)?.controller?.deliverTouchUp?.(entry.id);
  return Boolean(result.admitted);
}

/**
 * Re-push the BACK sentinel when the screen entered game/title.
 * @param {any} c
 * @returns {any}
 */
export function syncBackGestureSentinel(c) {
  try {
    const input = inputStateOf(c);
    if (!input || input.backGestureInstalled !== true) return;
    const screenName = screenOf(c);
    if (input.backGestureScreen === screenName) return;
    if (screenName !== 'game' && screenName !== 'title') return;
    const win = winOf(c);
    if (!win || !win.history || typeof win.history.pushState !== 'function') return;
    input.backGestureScreen = screenName;
    win.history.pushState({ roomBackClr: true }, '');
  } catch {
    /* expected: history unavailable: BACK stays a browser nav */
  }
}

/**
 * Shared canvas/margin pointer routing (GameFrame_checkTouchPoint 0x3c700
 * owner order): the canvas listener feeds the integer frame point, the
 * margin clamp feeds its clamped frame point; both share this body.
 * @param {any} c
 * @param {any} logicalPoint
 * @param {any} event
 * @returns {void}
 */
export function routeCanvasPointerFor(c, logicalPoint, event) {
  if (packIdOf(c) === 1) {
    if (!pack1InputLiveFor(c) || !logicalPoint) return;
    if (!pack1GestureAdmit(c, logicalPoint, event)) return;
  }
  if (callApi(c, 'nativeTitleReturnOwnsInput')) {
    preventDefaultEvent(event);
    return;
  }
  // Native single dispatch: arm the ghost compatibility-click filter for
  // this handled touch (see installGhostClickFilter, 0x56964 parity).
  noteGameTouchForGhostClick(c, event);
  const logical = normalizeLogicalPoint(logicalPoint);
  // BACK-gesture sentinel follows screen entries (game/title-menu): the
  // trap persists across title->game handoffs without a browser nav entry.
  syncBackGestureSentinel(c);
  // Exclusive splash owner: canvas touch/click is inert (no game start,
  // no menu, no skip) and never replays into the title after handoff.
  const screenName = screenOf(c);
  if (screenName === 'splash') {
    preventDefaultEvent(event);
    return;
  }
  if (screenName === 'title') {
    routeTitlePointer(c, logical, event);
    return;
  }
  if (screenName === 'game') routeGamePointer(c, logical, event);
}

/**
 * Title canvas/margin taps: overlays, secondary leaves, then NEW GAME.
 * @param {any} c
 * @param {any} logical
 * @param {any} event
 * @returns {any}
 */
export function routeTitlePointer(c, logical, event) {
  // S15-V01/S15-V02: a visible dismiss report owns the title frame; title canvas/margin taps beneath it stay inert.
  if (packIdOf(c) === 1 && callApi(c, 'isFrameErrorVisible') === true) {
    preventDefaultEvent(event);
    return;
  }
  callApi(c, 'unlockAudio');
  // Ranking/exit overlays own canvas touches: route to the current
  // owner only; underlying title rows stay inert. Stale touches drop.
  if (stateOf(c)?.terminal?.rankingOverlay) {
    handleRankingOverlayPointer(c, logical);
    return;
  }
  if (stateOf(c)?.terminal?.exitOverlay) return; // exit adapter is button-only; canvas stays inert
  // The original title menu owns title taps (splash dismiss,
  // select-then-confirm rows, ending cells); no-game secondary
  // leaves take taps first while open.
  const titleMenu = stateOf(c)?.title?.titleMenu ?? null;
  const secondary = secondaryOf(c);
  if (titleMenu || secondary) {
    if (logical) {
      if (secondary) callApi(c, 'secondaryTouchAt', logical.x, logical.y);
      else callApi(c, 'dispatchTitleTouch', logical.x, logical.y);
    }
    return;
  }
  callApi(c, 'enterGame', 0);
}

/**
 * Ranking overlay touch owner (return-main intent + repaint receipts).
 * @param {any} c
 * @param {any} point
 * @returns {any}
 */
export function handleRankingOverlayPointer(c, point) {
  if (!point) return;
  const overlay = stateOf(c)?.terminal?.rankingOverlay;
  if (!overlay) return;
  if (!rankingOverlayCurrent(c, overlay)) return;
  const result = rankingOverlayTouch(overlay, point);
  if (!result || stateOf(c)?.terminal?.rankingOverlay !== overlay) return;
  applyRankingOverlayIntent(c, overlay, result);
  if (result.changed) repaintRankingOverlay(c, overlay);
  clearPanelSigAndSync(c);
}

/**
 * Gate receipt for the live ranking overlay.
 * @param {any} c
 * @param {any} overlay
 * @returns {any}
 */
export function rankingOverlayCurrent(c, overlay) {
  const gate = c?.gate;
  if (!gate || typeof gate.isCurrent !== 'function') return true;
  return gate.isCurrent(overlay.token) === true;
}

/**
 * Best-effort overlay touch.
 * @param {any} overlay
 * @param {any} point
 * @returns {any}
 */
export function rankingOverlayTouch(overlay, point) {
  try {
    return overlay.controller.touch(point.x, point.y);
  } catch {
    /* expected: ranking overlay touch is best-effort */
    return null;
  }
}

/**
 * The offline-result intent needs no extra work (no canvas text, no toast).
 * @param {any} c
 * @param {any} overlay
 * @param {any} result
 * @returns {any}
 */
export function applyRankingOverlayIntent(c, overlay, result) {
  if (result.intent?.type !== 'return-main') return;
  if (result.intent.selection !== 3 || result.intent.restoreBgm !== 8) return;
  if (stateOf(c)?.terminal) stateOf(c).terminal.rankingOverlay = null;
  try {
    overlay.mount.unmount();
  } catch {
    /* expected: teardown */
  }
  try {
    overlay.layer.hidden = true;
  } catch {
    /* expected: teardown */
  }
  callApi(c, 'ensureTrack', 'bgm:8', overlay.token, { nativeGuestInput: true });
}

/**
 * Repaint the changed ranking overlay.
 * @param {any} c
 * @param {any} overlay
 * @returns {any}
 */
export function repaintRankingOverlay(c, overlay) {
  try {
    overlay.mount.refresh();
  } catch {
    /* expected: best-effort */
  }
  callApi(c, 'paintRankingOverlay', overlay.token);
}

/**
 * Clear the chrome panel signature and sync the DOM surface.
 * @param {any} c
 * @returns {any}
 */
export function clearPanelSigAndSync(c) {
  if (stateOf(c)?.chrome) stateOf(c).chrome.lastPanelSig = null;
  callApi(c, 'syncChrome');
}

/**
 * Game canvas/margin taps: modal/terminal owners before gameplay.
 * @param {any} c
 * @param {any} logical
 * @param {any} event
 * @returns {any}
 */
export function routeGamePointer(c, logical, event) {
  callApi(c, 'unlockAudio');
  // Native terminal owner: GO keys/touches are null (MainFrame_NullKey/
  // Null). Any-key/any-touch impulses reach ONLY the current credits
  // owner; GO touches are inert.
  if (callApi(c, 'terminalOwnsCanvas') === true) {
    routeTerminalCanvasTouch(c, logical, event);
    return;
  }
  if (callApi(c, 'quickSaveOwnsInput') === true) {
    routeQuickSaveTouch(c, logical);
    return;
  }
  // Visible recovery owns in-frame input: canvas taps beneath the error
  // panel must not investigate the room or drive the notebook layers.
  if (callApi(c, 'isFrameErrorVisible') === true) {
    preventDefaultEvent(event);
    return;
  }
  if (mgOf(c)) return; // minigame view owns pointer input
  const minimap = ownerOf(c, 'minimapController');
  if (minimap?.isOpen?.() === true) {
    routeMinimapTouch(c, logical);
    preventDefaultEvent(event);
    return; // modal owns input: no dispatch beneath it
  }
  const nativeMenu = ownerOf(c, 'nativeMenu');
  if (nativeMenu?.isOpen?.() === true) {
    // Exclusive modal owner: canvas taps route to notebook hit zones
    // and must not investigate the room, advance dialogue, or quicksave.
    routeNativeMenuTouch(c, logical);
    return;
  }
  if (transferDraftOf(c) !== null) {
    // 전달 chooser is modal: never investigate underneath it.
    callApi(c, 'notify', '전달할 인물을 먼저 고르세요.');
    callApi(c, 'focusPanelButton', domElementOf(c, 'panelTransfer', 'panel-transfer'));
    return;
  }
  routeGameTapOwner(c, logical, event);
}

/**
 * Credits/GO terminal canvas impulse (retained-failure hold).
 * @param {any} c
 * @param {any} logical
 * @param {any} event
 * @returns {any}
 */
export function routeTerminalCanvasTouch(c, logical, event) {
  try {
    // Retained-failure hold: while a failed credits plan is retained, consume
    // canvas impulses without dispatch so native touch cannot bump the retained
    // revision; the same plan retries after the fault clears.
    const terminalCredits = stateOf(c)?.terminal?.terminalCredits;
    const held = terminalCredits && (terminalCredits.failed || terminalCredits.retainedPlan);
    const session = sessionOf(c);
    if (logical && terminalCredits && terminalCredits.ready
      && terminalCredits.sessionRef === session && !held) {
      // Credits any-point impulse (center-only ack inside controller).
      terminalCredits.controller.touch(logical.x, logical.y);
    }
    // GO touch is inert by contract: no state change, no completion.
  } catch {
    /* expected: terminal touch is best-effort */
  }
  preventDefaultEvent(event);
}

/**
 * Quick-save modal touch rule (PointPressed stores input once).
 * @param {any} c
 * @param {any} logical
 * @returns {any}
 */
export function routeQuickSaveTouch(c, logical) {
  if (!logical) return;
  const decision = quickSaveTouchDecision(callApi(c, 'quickSavePhase'));
  if (decision !== 'ack-once') return;
  const quickSaveState = stateOf(c)?.quicksave?.quickSaveState ?? null;
  if (quickSaveState?.nativePack1) {
    // PointPressed stores input; QuikSave_Render consumes it once.
    // Never replay an input that arrived before DONE was presented.
    if (isQuickSaveAckReady(stateOf(c)?.quicksave?.quickSavePaint, quickSaveState)) {
      quickSaveState.pendingTouch = true;
    }
  } else {
    callApi(c, 'ackQuickSave');
  }
}

/**
 * Minimap modal close (native 50x30 cancel zone, policy-aware bounds).
 * @param {any} c
 * @param {any} logical
 * @returns {any}
 */
export function routeMinimapTouch(c, logical) {
  // Original minimap close (MiniMap_OnMsgMiniMap -> CURRENT
  // KeyPressed(-16) only inside the native 50x30 cancel zone, strict
  // upper bounds per Approved ROP1-B136 (S08-01)):
  // the in-frame cancel zone closes through the current owner (timer
  // restoration included); every other map tap is consumed without
  // moving the hidden world cursor. Never an any-touch close, a left
  // *MAP close hitbox, or a generic web close button.
  try {
    if (logical && minimapCancelHit(c, logical.x, logical.y)) {
      callApi(c, 'unlockAudio');
      ownerOf(c, 'minimapController')?.close?.();
    }
  } catch {
    /* expected: close is best-effort */
  }
}

/**
 * B136-gated minimap cancel hit (strict bounds; native stays inclusive).
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @returns {any}
 */
export function minimapCancelHit(c, x, y) {
  if (!patchEnabledFor(c, 'ROP1-B136')) return nativeMinimapCancelHit(x, y);
  const hit = isMinimapCancelPoint(x, y);
  if (!hit && nativeMinimapCancelHit(x, y)) {
    firePatchFor(c, 'ROP1-B136', 'routeCanvasPointer.minimapCancel.strictBounds', { x, y });
  }
  return hit;
}

/**
 * Native inclusive minimap cancel rectangle.
 * @param {number} x
 * @param {number} y
 * @returns {any}
 */
export function nativeMinimapCancelHit(x, y) {
  return x >= NATIVE_MINIMAP_X && x <= NATIVE_MINIMAP_X + NATIVE_MINIMAP_W
    && y >= NATIVE_MINIMAP_Y && y <= NATIVE_MINIMAP_Y + NATIVE_MINIMAP_H;
}

/**
 * Native notebook modal taps (first-positive-X queued points).
 * @param {any} c
 * @param {any} logical
 * @returns {any}
 */
export function routeNativeMenuTouch(c, logical) {
  if (!logical) return;
  if (callApi(c, 'queueOverviewMenuPoint', logical)) return;
  if (callApi(c, 'queueItemMenuPoint', logical)) return;
  if (callApi(c, 'queueCharSelPoint', logical)) return;
  callApi(c, 'handleNativeMenuPointer', logical);
}

/**
 * Ordinary game tap-owner order below the modal owners.
 * @param {any} c
 * @param {any} logical
 * @param {any} event
 * @returns {any}
 */
export function routeGameTapOwner(c, logical, event) {
  if (eventZoneTapHandled(c, logical, event)) return;
  if (popupAckPointer(c, logical)) return;
  if (choicePointerTried(c, logical)) return;
  // Native bottom softkeys (GameFrame_checkTouchPoint 0x3c700): the
  // bottom band (y380..399 in Pack 1 per Approved ROP1-B145) dispatches
  // BEFORE the world cursor, ordinary room-idle owner only.
  if (handleHudBottomPointer(c, logical)) return;
  handleIdleTapPointer(c, logical);
}

/**
 * EventMgr owner tap with fall-through on failure.
 * @param {any} c
 * @param {any} logical
 * @param {any} event
 * @returns {any}
 */
export function eventZoneTapHandled(c, logical, event) {
  try {
    return handleEventZonePointer(c, logical, event) === true;
  } catch {
    /* expected: fall through to ordinary dispatch */
    return false;
  }
}
