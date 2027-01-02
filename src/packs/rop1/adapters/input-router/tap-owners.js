// @ts-check
/**
 * Pack-1 (`검은방`) input-router lane — leaf tap owners: popup ack, choice, EventMgr zone, HUD band and idle room.
 *
 * Extracted from `../input-router.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { isLeftSoftkeyPoint, rop1PolicyOf } from '../state.js';
import { isRoomIdle } from '../../application/player-actions.js';
import { isChoiceSoftkeyPoint } from '../../domain/native-choice-state.js';
import { isWorldPointInDisplayedMap } from '../../application/vm.js';
import { hitTestHudBottom } from '../../../../platform/classic/native-hud.js';
import { screenToWorld } from '../../../../platform/classic/viewport.js';
import {
  stateOf,
  sessionOf,
  lastSnapOf,
  requestOf,
  pausedOf,
  haltedOf,
  mgOf,
  choiceOwnerOf,
  transferDraftOf,
  ownerOf,
  callApi,
  snapshotOf,
  preventDefaultEvent,
  inspectModeOn,
  patchEnabledFor,
  firePatchFor,
  NATIVE_LEFT_SOFTKEY_ZONE,
  NATIVE_CHOICE_SOFTKEY_ZONE,
  EVENT_ZONE_BLOCKED_WAITS,
} from './shared.js';

/**
 * Original session acquisition frames acknowledge any delivered touch.
 * @param {any} c
 * @param {any} logical
 * @returns {any}
 */
export function popupAckPointer(c, logical) {
  try {
    const lastSnap = lastSnapOf(c);
    const popupType = lastSnap?.wait === 'popup' ? lastSnap.popup?.type : null;
    if (haltedOf(c) || !sessionOf(c) || !logical) return false;
    if (!(popupType === 0 || popupType === 1 || popupType === 2)) return false;
    callApi(c, 'unlockAudio');
    callApi(c, 'dismissPopupOfType', popupType);
    return true;
  } catch {
    /* expected: fall through to ordinary dispatch */
    return false;
  }
}

/**
 * Native blocking choice owns canvas taps (phase-9 softkey before rows).
 * @param {any} c
 * @param {any} logical
 * @returns {any}
 */
export function choicePointerTried(c, logical) {
  try {
    return handleChoicePointer(c, logical) === true;
  } catch {
    /* expected: fall through to ordinary dispatch */
    return false;
  }
}

/**
 * Idle-room world tap: Pack-1 native point, else HUD/world interpretation.
 * @param {any} c
 * @param {any} logical
 * @returns {any}
 */
export function handleIdleTapPointer(c, logical) {
  const session = sessionOf(c);
  if (logical && session?.gamePack?.id === 1 && isRoomIdle(snapshotOf(session))) {
    // MainFrame_setTouchPoint 0x4df20: HUD and world contacts compete
    // for the same first-positive-X slot, interpreted only on Render.
    callApi(c, 'queueNativeWorldPoint', logical);
    return;
  }
  const lastGeometry = stateOf(c)?.screen?.lastGeometry ?? null;
  const lastSnap = lastSnapOf(c);
  const world = logical && lastGeometry ? screenToWorld(logical.x, logical.y, lastGeometry) : null;
  const idleSnap = world && lastSnap ? snapshotOf(session) : null;
  if (!world || !lastSnap || !isRoomIdle(idleSnap)) {
    // Zero-rect / unprojectable points (logical === null) never reach a
    // coordinate-free advanceInput: same guard as the margin clamp and
    // the pack-2 mapper (unreachable today, guard per the APK audit FACT 5).
    if (logical) callApi(c, 'advanceInput');
    return;
  }
  // Native tap window (Cursor_forTouchMoveX 0x31b6c..0x31b8c: accept
  // iff showX <= tap <= showX+showW, where Map_getShowW 0x4ece4 is the
  // FULL map width): in world coords the window is camera..camera+displayed
  // per axis (isWorldPointInDisplayedMap). A scrolled wide map keeps
  // the whole 240px viewport tappable; only HUD-band / small-map
  // letterbox taps are out — no cursor move, no confirm, no advance.
  if (!isWorldPointInDisplayedMap(idleSnap, world.x, world.y)) return;
  callApi(c, 'confirmAt', world);
}

/* ------------------------------------------------------------------ *
 * EventMgr owner (non-select waits)
 * ------------------------------------------------------------------ */

/**
 * True while another owner (menu/minimap/minigame/pause) holds input.
 * @param {any} c
 * @returns {any}
 */
export function eventZoneBlocked(c) {
  if (haltedOf(c) || !sessionOf(c) || pausedOf(c) || mgOf(c)) return true;
  if (ownerOf(c, 'nativeMenu')?.isOpen?.() === true) return true;
  if (ownerOf(c, 'minimapController')?.isOpen?.() === true) return true;
  return transferDraftOf(c) !== null;
}

/**
 * B92-gated native tap swallow for the bottom-left softkey zone.
 * @param {any} c
 * @param {any} point
 * @param {any} event
 * @returns {any}
 */
export function eventZoneLeftSwallow(c, point, event) {
  if (patchEnabledFor(c, 'ROP1-B92') || !point) return false;
  if (!leftSoftkeyNativeHit(c, point.x, point.y)) return false;
  preventDefaultEvent(event);
  return true;
}

/**
 * B145-gated left softkey bounds (strict upper bounds when patched).
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @returns {any}
 */
export function leftSoftkeyNativeHit(c, x, y) {
  const nativeHit = x >= NATIVE_LEFT_SOFTKEY_ZONE.x0 && x <= NATIVE_LEFT_SOFTKEY_ZONE.x1
    && y >= NATIVE_LEFT_SOFTKEY_ZONE.y0 && y <= NATIVE_LEFT_SOFTKEY_ZONE.y1;
  if (!patchEnabledFor(c, 'ROP1-B145')) return nativeHit;
  const hit = isLeftSoftkeyPoint(x, y);
  if (!hit && nativeHit) {
    firePatchFor(c, 'ROP1-B145', 'routeCanvasPointer.leftSoftkey.strictBounds', { x, y });
  }
  return hit;
}

/**
 * Emit B92 telemetry when a patched left-softkey tap reaches the OK path.
 * @param {any} c
 * @param {any} point
 * @returns {any}
 */
export function noteLeftSoftkeyPatch(c, point) {
  if (!point || !patchEnabledFor(c, 'ROP1-B92')) return;
  if (!isLeftSoftkeyPoint(point.x, point.y)) return;
  firePatchFor(c, 'ROP1-B92', 'routeCanvasPointer.eventZone.leftSoftkeyOk', {
    x: point.x, y: point.y,
  });
}

/**
 * EventMgr owner tap (EventMgr_checkTouchPoint 0x35788). Returns true when
 * this owner consumed the tap.
 * @param {any} c
 * @param {any} point
 * @param {any} event
 * @returns {boolean}
 */
export function handleEventZonePointer(c, point, event) {
  // Native EventMgr owner (EventMgr_checkTouchPoint 0x35788): while a
  // non-select event owns input the softkey zones route first — the
  // right SKIP zone (MainFrame_checkPointSoftKey2 0x4db78) dismisses a
  // popup or starts skip — and every other tap becomes OK (-5 at 0x357e4).
  // While _bSkipEvent holds every tap is consumed (EventMgr_KeyPressed
  // 0x37914..0x37920). Approved ROP1-B92 (S05-16): the left '*'
  // zone (MainFrame_checkPointSoftKey1 0x4dbcc, [0,40) x [383,398) under
  // Approved ROP1-B145) used to swallow the tap
  // because EventMgr_KeyPressed rejects 0x2a; it now falls through to the
  // ordinary OK path like every other tap. Runs BEFORE the
  // acquisition dismiss below. The
  // session skip call is optional-chained so the tree stays runnable
  // until the VM seam lands (PKG-A); PKG-B skips renderGame while
  // snapshot.skipping holds the frame.
  if (eventZoneBlocked(c)) return false;
  const session = sessionOf(c);
  let zoneLive = null;
  try {
    zoneLive = session.snapshot();
  } catch {
    /* expected: a halted session may reject snapshots */
    zoneLive = null;
  }
  if (point && session.gamePack?.id === 1 && zoneLive
    && !isRoomIdle(zoneLive) && zoneLive.wait !== 'select') {
    if (eventZoneLeftSwallow(c, point, event)) return true;
    noteLeftSoftkeyPatch(c, point);
    queuePack1EventPoint(c, point, zoneLive);
    return true;
  }
  // S06-01 follow-up: mirror the painter for the opcode-20 yield
  // frame (drawn only for the pending, non-retired kept textbox).
  const verdict = callApi(c, 'eventZoneTapDecision', point, zoneLive, session.gamePack?.id ?? 1, {
    yieldSkipDrawn: isYieldSkipDrawn(c, zoneLive),
  });
  return applyEventZoneVerdict(c, verdict, zoneLive, event);
}

/**
 * Queue the native EventMgr point (first positive-X, or X=0 when B20 is on).
 * @param {any} c
 * @param {any} point
 * @param {any} zoneLive
 * @returns {void}
 */
export function queuePack1EventPoint(c, point, zoneLive) {
  if (EVENT_ZONE_BLOCKED_WAITS.includes(zoneLive.wait)) return;
  const session = sessionOf(c);
  const request = requestOf(c);
  const pending = session.nativeEventPoint;
  // Approved ROP1-B20 (S06-07): the APK lets a later point replace pending X=0 before Render; the port rejects replacement for pending X >= 0.
  const minimum = patchEnabledFor(c, 'ROP1-B20') ? 0 : 1;
  if (!pending || pending.request !== request || pending.mapId !== zoneLive.mapId
    || pending.run !== session.game || !(pending.x >= minimum)) {
    session.nativeEventPoint = {
      request, mapId: zoneLive.mapId, run: session.game, x: point.x, y: point.y,
    };
    if (point.x === 0) {
      firePatchFor(c, 'ROP1-B20', 'routeCanvasPointer.queuePack1EventPoint.keepZero', null);
    }
  }
}

/**
 * Painter mirror for the opcode-20 yield frame's SKIP button.
 * @param {any} c
 * @param {any} zoneLive
 * @returns {any}
 */
export function isYieldSkipDrawn(c, zoneLive) {
  const session = sessionOf(c);
  const pendingYieldTextbox = session?.gamePack?.id === 1 && zoneLive != null && zoneLive.wait === 'yieldTo'
    && session.yieldTo?.op === 20 && zoneLive.dialogue != null;
  if (!pendingYieldTextbox) return false;
  const pagesCache = stateOf(c)?.screen?.pagesCache;
  return !(pagesCache != null
    && pagesCache.textbox === session.dialogue && pagesCache.nativeTextboxRetired === true);
}

/** @param {any} c @param {string | null} verdict @param {any} zoneLive @param {any} event */
export function applyEventZoneVerdict(c, verdict, zoneLive, event) {
  if (verdict === 'consume') {
    preventDefaultEvent(event);
    return true;
  }
  if (verdict === 'dismiss-popup') {
    callApi(c, 'unlockAudio');
    callApi(c, 'dismissPopupOfType', zoneLive?.popup?.type ?? 2);
    return true;
  }
  if (verdict === 'start-skip') {
    startSkipEvent(c);
    return true;
  }
  return false;
}

/**
 * Set the native `_bSkipEvent` latch through the session seam.
 * @param {any} c
 * @returns {any}
 */
export function startSkipEvent(c) {
  callApi(c, 'unlockAudio');
  const session = sessionOf(c);
  try {
    session?.setSkipEvent?.(true);
    const sessionState = stateOf(c)?.session;
    if (sessionState) sessionState.lastSnap = snapshotOf(session);
    if (inspectModeOn()) callApi(c, 'buildInspector');
  } catch {
    /* expected: best-effort skip start */
  }
}

/* ------------------------------------------------------------------ *
 * Blocking choice owner
 * ------------------------------------------------------------------ */

/**
 * Native blocking-choice canvas taps (phase-9 softkey, rows, taps).
 * @param {any} c
 * @param {any} point
 * @returns {any}
 */
export function handleChoicePointer(c, point) {
  // Native blocking choice owns canvas taps. Original EventMgr phase-9
  // touch order (EventMgr_checkTouchPoint 0x357f8): the right softkey
  // zone (Approved ROP1-B259 (S06-01): the drawn 57x15 MENU button plus the
  // APK's two extra rows, x183..239/y383..399 in Pack 1; the APK
  // x198..238/y383..398 zone in other packs)
  // enters the restricted
  // reference menu directly — before row hit testing. Other touches
  // continue to select-then-confirm; gaps inert; phases 8..1 ignore
  // input, while phase0 accepts '#' through the right SKIP softkey.
  // Never the broader GameFrame 190..239/380..399 hitbox.
  const session = sessionOf(c);
  const owner = choiceOwnerOf(c);
  if (haltedOf(c) || !session || !owner || pausedOf(c)) return false;
  if (!callApi(c, 'choiceOwnerLive')) return false;
  const live = snapshotOf(session);
  if (session.gamePack?.id === 1 && live?.wait === 'select' && live.select?.id === owner.id) {
    if (point) callApi(c, 'queueNativeChoicePoint', point.x, point.y);
    return true;
  }
  if (live?.wait !== 'select') return false;
  if (live.select?.id !== owner.id || live.select.confirmed === true) return true;
  const ctrl = owner.controller.snapshot();
  if (ctrl.phase === 9 && ctrl.detached !== true && ctrl.closed !== true) {
    handleChoicePhase9Tap(c, ctrl, point);
  }
  return true;
}

/**
 * Phase-9 tap: right softkey opens the restricted menu, a same-row tap
 * confirms, every other tap only selects.
 * @param {any} c
 * @param {any} ctrl
 * @param {any} point
 * @returns {any}
 */
export function handleChoicePhase9Tap(c, ctrl, point) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
  const session = sessionOf(c);
  const packId = session?.gamePack?.id ?? 1;
  // Approved ROP1-B259 (S06-01): Pack-1 choices use the grown drawn-button zone x183..239/y383..399; non-Pack-1 shared-host choices keep the APK x198..238/y383..398 zone.
  if (choiceSoftkeyOpen(c, point, packId)) {
    callApi(c, 'unlockAudio');
    callApi(c, 'openNativeMenu', 1, { choiceRef: true });
    return;
  }
  // Inclusive select-then-confirm (EventMgr_checkTouchSelect
  // @0x35670): a tap on the already-selected row confirms through
  // the SINGLE choiceConfirmRow path while the controller is
  // still phase 9 — exactly like the DOM and keyboard confirms.
  // handleTap below therefore only ever selects (or misses); it
  // must never pre-confirm, or the controller would reach phase 8
  // while choiceConfirmRow drops the VM half (beginSelectConfirm)
  // and the VM would softlock in wait:select with the controller
  // already closed.
  const tappedRow = choiceTapRowFor(c, ctrl, point.x, point.y);
  if (tappedRow !== null && tappedRow === ctrl.selection) {
    callApi(c, 'choiceConfirmRow', tappedRow, choiceOwnerOf(c)?.id);
    return;
  }
  const res = choiceOwnerOf(c).controller.handleTap(point.x, point.y);
  if (res.effect === 'select') applyChoiceSelection(c, session);
}

/**
 * True when no modal is open and the point is in the choice softkey zone.
 * @param {any} c
 * @param {any} point
 * @param {number} packId
 * @returns {any}
 */
export function choiceSoftkeyOpen(c, point, packId) {
  if (ownerOf(c, 'nativeMenu')?.isOpen?.() === true) return false;
  if (mgOf(c) || ownerOf(c, 'minimapController')?.isOpen?.() === true) return false;
  return choiceSoftkeyHitFor(c, point.x, point.y, packId);
}

/**
 * B259/B145-gated phase-9 MENU softkey hit test.
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @param {number} packId
 * @returns {any}
 */
export function choiceSoftkeyHitFor(c, x, y, packId) {
  if (packId !== 1) return isChoiceSoftkeyPoint(x, y, { skip: true, packId });
  const nativeHit = x >= NATIVE_CHOICE_SOFTKEY_ZONE.x0 && x <= NATIVE_CHOICE_SOFTKEY_ZONE.x1
    && y >= NATIVE_CHOICE_SOFTKEY_ZONE.y0 && y <= NATIVE_CHOICE_SOFTKEY_ZONE.y1;
  if (!patchEnabledFor(c, 'ROP1-B259')) return nativeHit;
  const hit = isChoiceSoftkeyPoint(x, y, { skip: false, packId: 1 });
  if (hit && !nativeHit) {
    firePatchFor(c, 'ROP1-B259', 'routeCanvasPointer.choiceSoftkey.grown', { x, y });
  }
  return hit;
}

/**
 * Row hit for the same-row confirm path (lane policy decides B28 bounds).
 * @param {any} c
 * @param {any} ctrl
 * @param {number} x
 * @param {number} y
 * @returns {any}
 */
export function choiceTapRowFor(c, ctrl, x, y) {
  return callApi(c, 'choiceTapRow', ctrl, x, y, rop1PolicyOf(c));
}

/**
 * Commit an accepted phase-9 selection back to the VM mirror.
 * @param {any} c
 * @param {any} session
 * @returns {any}
 */
export function applyChoiceSelection(c, session) {
  const owner = choiceOwnerOf(c);
  if (!owner) return;
  if (session?.select) session.select.selected = owner.controller.snapshot().selection;
  const sessionState = stateOf(c)?.session;
  if (sessionState) sessionState.lastSnap = snapshotOf(session);
  if (inspectModeOn()) callApi(c, 'buildInspector');
  if (stateOf(c)?.chrome) stateOf(c).chrome.lastPanelSig = null;
  callApi(c, 'syncChrome');
  if (session?.gamePack?.id !== 1 && !ownerOf(c, 'paintOwner')?.busy?.()) {
    callApi(c, 'renderGame', requestOf(c));
  }
}

/* ------------------------------------------------------------------ *
 * Bottom HUD band
 * ------------------------------------------------------------------ */

/**
 * Native bottom softkeys (GameFrame_checkTouchPoint 0x3c700): the bottom
 * band dispatches BEFORE the world cursor, ordinary room-idle owner only.
 * Pack 1 queues the native world point and lets the world owner interpret
 * the band; packs 2-6 dispatch the shared-host HUD action directly.
 * @param {any} c
 * @param {any} point
 * @returns {any}
 */
export function handleHudBottomPointer(c, point) {
  // Native bottom softkeys (GameFrame_checkTouchPoint 0x3c700): the
  // bottom band (y380..399 in Pack 1 per Approved ROP1-B145) dispatches
  // BEFORE the world cursor, ordinary
  // room-idle owner only. The logical point is mapped from the actual
  // canvas rect exactly once and reused for the world transform below.
  // In-band gaps are consumed here (no cursor move, no confirm, no
  // dialogue advance). Acquisition/notebook/transfer/minimap/mini and
  // halted/paused/busy owners keep their prior routing above/below.
  if (!point || haltedOf(c) || !sessionOf(c) || pausedOf(c) || !lastSnapOf(c)) return false;
  const session = sessionOf(c);
  const live = snapshotOf(session);
  if (!live || !isRoomIdle(live)) return false;
  const packId = session.gamePack?.id ?? 1;
  if (packId === 1) {
    // MainFrame_setTouchPoint 0x4df20: HUD and world contacts compete
    // for the same first-positive-X slot, interpreted only on Render.
    callApi(c, 'queueNativeWorldPoint', point);
    return true;
  }
  const hit = /** @type {any} */ (hitTestHudBottom(point.x, point.y, undefined, { packId }));
  if (!hit) return false;
  if (!hit.consumed) {
    if (packId === 1 && hit.action === 'minimap') callApi(c, 'queueNativeWorldPoint', point);
    else callApi(c, 'dispatchHudAction', hit.action);
  }
  return true;
}

/* ------------------------------------------------------------------ *
 * Lane installer
 * ------------------------------------------------------------------ */
