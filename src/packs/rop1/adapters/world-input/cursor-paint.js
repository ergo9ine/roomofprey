// @ts-check
/**
 * Pack-1 (`검은방`) world-input lane — cursor paint receipts and confirm-completion holds.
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
import { rop1FirePatch, rop1PatchEnabled } from '../state.js';
import {
  stateOf,
  sessionOf,
  menuOf,
  quicksaveOf,
  tapUsesItem,
  notifyVia,
  clearPendingReservations,
  ROOM_DROPPED_KEY_KINDS,
} from './shared.js';
import { currentNativeCursorOwner } from './native-cursor.js';

/**
 * @param {any} c
 * @param {any} owner
 * @returns {{ owner: any, movement: any, nativeKeepJump?: boolean } | null}
 */
export function movementReceiptFor(c, owner) {
  const movement = owner.input.movement;
  if (!movement) return null;
  const itemJump = movement.motion === 3 && movement.mode === 'item';
  const patched = rop1PatchEnabled(c, 'ROP1-B340');
  if (patched && itemJump) {
    rop1FirePatch(c, 'ROP1-B340', 'nativeCursorPaintReceipt.itemJump.retire', { sequence: movement.sequence });
  }
  /** @type {{ owner: any, movement: any, nativeKeepJump?: boolean }} */
  const receipt = { owner, movement: { ...movement } };
  // Approved ROP1-B340 (S05-01): the APK never retires the item cursor's motion-3 jump box; the port issues the same 4-paint retirement receipt as the hand so the item hit box stays the icon rect.
  // The strict-original branch re-arms the jump after the host's four-paint
  // retirement so the item hit box stays the native 18x14 box.
  if (!patched && itemJump) receipt.nativeKeepJump = true;
  return receipt;
}

/**
 * Confirmation-frame receipt: the visible bank decides the mode/frame, and
 * the item icon keeps a single frame.
 * @param {any} owner
 * @param {any} sceneState
 * @returns {any}
 */
export function confirmationPaintReceipt(owner, sceneState) {
  const isIcon = sceneState.map.cursor?.kind === 'icon';
  const mode = isIcon ? 'item' : (sceneState.map.cursor?.mode ?? owner.input.visualMode ?? owner.input.confirmation.mode);
  const frameCount = isIcon ? 1 : (mode === 'foot' ? 8 : 4);
  const rawFrame = !isIcon && owner.input.bankFrames && mode in owner.input.bankFrames
    ? owner.input.bankFrames[mode]
    : owner.input.confirmation.frame;
  const frame = isIcon ? 0 : ((rawFrame !== undefined && rawFrame >= 0 && rawFrame < frameCount) ? rawFrame : 0);
  return { owner, motion: { ...owner.input.confirmation, mode, frame, frameCount } };
}

/**
 * Foot/examine idle receipt; entering foot through a direct type write also
 * syncs the movement mode exactly once.
 * @param {any} owner
 * @param {any} sceneState
 * @returns {any}
 */
export function idlePaintReceipt(owner, sceneState) {
  if (owner.input.visualMode === 'foot' || sceneState.map.cursor.mode === 'foot') {
    if (owner.input.visualMode !== 'foot' && !owner.input.contact) {
      owner.input.syncMovementMode('foot');
    }
    return { owner, idle: { mode: 'foot', motion: 0, sequence: owner.input.sequence } };
  }
  if (owner.input.visualMode === 'examine' || sceneState.map.cursor.mode === 'examine') {
    return { owner, idle: { mode: 'examine', motion: 0, sequence: owner.input.sequence } };
  }
  return null;
}

/**
 * Cursor paint receipt for the scheduled frame.
 * @param {any} c
 * @param {any} sceneState
 * @param {boolean} scheduled
 * @returns {any}
 */
export function nativeCursorPaintReceipt(c, sceneState, scheduled) {
  if (!scheduled || !sceneState?.map?.cursor || sceneState.map.covered) return null;
  let owner = currentNativeCursorOwner(c);
  if (!owner && sessionOf(c)?.nativeCursorInput && sessionOf(c)?.gamePack?.id === 1) {
    owner = currentNativeCursorOwner(c, true);
  }
  if (!owner) return null;
  if (owner.input.confirmation && owner.input.confirmation.motion !== 0) {
    return confirmationPaintReceipt(owner, sceneState);
  }
  const movement = movementReceiptFor(c, owner);
  if (movement) return movement;
  return idlePaintReceipt(owner, sceneState);
}

/**
 * B137 hold probe: would the final confirm frame replace the current owner?
 * @param {any} motion
 * @param {any} input
 * @param {any} liveMode
 * @param {any} current
 * @returns {boolean}
 */
export function isFinalConfirmFrame(motion, input, liveMode, current) {
  if (motion.mode === 'item') return true;
  const cap = motion.frameCount ?? (liveMode === 'foot' ? 8 : liveMode === 'examine' ? 4 : 1);
  const rawBankFrame = input.bankFrames && liveMode in input.bankFrames
    ? input.bankFrames[liveMode] : current.frame;
  const renderedFrame = (rawBankFrame >= 0 && rawBankFrame < cap) ? rawBankFrame : 0;
  return motion.frame === renderedFrame && renderedFrame + 1 >= cap;
}

/**
 * @param {any} c
 * @param {any} input
 * @param {any} live
 * @returns {{ probeTrigger: number, probeEventId: number }}
 */
export function resolveHoldProbe(c, input, live) {
  const contact = input.contact;
  const edge = contact?.edge ?? eligibleRoomEdge(live);
  if (edge !== 0) {
    const session = sessionOf(c);
    const edgeMap = live.edgeMap ?? session?.game?.edgeMap;
    if (Array.isArray(edgeMap)) {
      const rawEdge = edgeMap[edge - 1] ?? -1;
      const signedEdge = rawEdge > 127 ? rawEdge - 256 : rawEdge;
      return { probeTrigger: 255, probeEventId: signedEdge > 0 ? rawEdge : -1 };
    }
    return { probeTrigger: 255, probeEventId: edge > 0 ? edge : -1 };
  }
  const state = stateOf(c);
  const probeHit = contact
    ? contact.hit
    : hitTest({ x: live.cursor.x, y: live.cursor.y }, live, state.assets.maps.get(live.mapId), state.assets.sprites);
  let probeEventId = probeHit !== null && probeHit !== undefined
    ? (contact ? probeHit.eventId & 0xff : probeHit.eventId)
    : -1;
  const session = sessionOf(c);
  if (tapUsesItem(state.menu.armedUseSlot, state.menu.useCursorArmed) && session?.game
    && (!Number.isInteger(session.game.useData?.[0]) || session.game.useData[0] < 0)) {
    probeEventId = -1;
  }
  return { probeTrigger: 1, probeEventId };
}

/**
 * @param {any} c
 * @param {number} probeTrigger
 * @param {number} probeEventId
 * @returns {boolean}
 */
export function probeWouldReplaceOwner(c, probeTrigger, probeEventId) {
  if (!Number.isInteger(probeEventId) || probeEventId < 0) return false;
  const session = sessionOf(c);
  if (typeof session?.eventWouldFire !== 'function' || !session.game) return true;
  if (session.error !== null || session.wait !== null
    || (Array.isArray(session.funcQueue) && session.funcQueue.length > 0)) return false;
  const savedGame = session.game;
  const savedEffectsLen = Array.isArray(session.effects) ? session.effects.length : 0;
  const savedError = session.error;
  const savedWait = session.wait;
  try {
    session.game = {
      ...savedGame,
      triggerType: probeTrigger,
      edgeMap: Array.isArray(savedGame.edgeMap) ? [...savedGame.edgeMap] : savedGame.edgeMap,
      doors: Array.isArray(savedGame.doors)
        ? savedGame.doors.map(/** @param {any} door */ (door) => (door ? { ...door } : door))
        : savedGame.doors,
      zones: Array.isArray(savedGame.zones)
        ? savedGame.zones.map(/** @param {any} zone */ (zone) => (zone ? { ...zone } : zone))
        : savedGame.zones,
    };
    return session.eventWouldFire(probeEventId);
  } finally {
    session.game = savedGame;
    if (Array.isArray(session.effects)) session.effects.length = savedEffectsLen;
    session.error = savedError;
    session.wait = savedWait;
  }
}

/**
 * True when the caller's completion-hold request is allowed by the save
 * policy. The options/save lane computes the flag from ROP1-B137/B273; this
 * guard keeps a detached strict-original host from holding on a stale flag.
 * @param {any} c
 * @param {boolean} holdCompletion
 * @returns {boolean}
 */
export function holdPolicyAllows(c, holdCompletion) {
  if (!holdCompletion) return false;
  return rop1PatchEnabled(c, 'ROP1-B137') || rop1PatchEnabled(c, 'ROP1-B273');
}

/**
 * Approved ROP1-B137 (S15-01): the APK lets an owner-replacing
 * Cursor_doingOkKey preempt QuikSave_Render step 3 -> 2 before
 * GameData_SaveGame runs; the port holds only completions whose dispatch will replace the save owner until the save write frame.
 * The caller passes the policy-gated hold flag (the options/save lane owns
 * the ROP1-B137/B273 decision); this seam executes the hold.
 * @param {any} c
 * @param {any} receipt
 * @param {boolean} holdCompletion
 * @returns {boolean}
 */
export function shouldHoldConfirmCompletion(c, receipt, holdCompletion) {
  if (!holdPolicyAllows(c, holdCompletion) || !receipt.motion) return false;
  const input = receipt.owner?.input;
  const current = input?.confirmation;
  const liveMode = input ? (input.visualMode ?? current?.mode) : null;
  if (!current || receipt.motion.sequence !== current.sequence || receipt.motion.mode !== liveMode) return false;
  if (!isFinalConfirmFrame(receipt.motion, input, liveMode, current)) return false;
  const live = sessionOf(c)?.snapshot();
  if (!isRoomIdle(live)) return false;
  const probe = resolveHoldProbe(c, input, live);
  return probeWouldReplaceOwner(c, probe.probeTrigger, probe.probeEventId);
}

/**
 * Complete one movement/idle paint receipt.
 * @param {any} receipt
 * @returns {void}
 */
export function finishPassiveReceipt(receipt) {
  const input = receipt.owner.input;
  if (receipt.movement) {
    input.movementPainted(receipt.movement);
    if (receipt.nativeKeepJump === true && !input.movement) {
      // Approved ROP1-B340 strict-original: the APK never clears the item
      // cursor's motion 3, so re-arm the jump after the four-paint retire.
      input.setMovement(3, receipt.movement.direction, 'item');
    }
    return;
  }
  if (typeof input.idlePainted === 'function') input.idlePainted(receipt.idle);
  else input.movementPainted(receipt.idle);
}

/**
 * Cursor_doingOkKey dispatch order: eligible edge first, then armed-item use,
 * then the ordinary hotspot inspect. One chosen dispatch, no fallback.
 * @param {any} c
 * @param {any} live
 * @param {any} receipt
 * @returns {{ result: any, hit: any, after: any }}
 */
export function dispatchCursorConfirm(c, live, receipt) {
  const state = stateOf(c);
  const session = sessionOf(c);
  const point = { x: live.cursor.x, y: live.cursor.y };
  const map = state.assets.maps.get(live.mapId);
  const contact = receipt.owner.input.contact;
  // Cursor_doingOkKey consumes the event selected by the last movement /
  // explicit CheckObject, not a narrower confirmation-frame hit test.
  const edge = contact?.edge ?? eligibleRoomEdge(live);
  let result = null;
  let hit = null;
  if (edge !== 0) {
    result = contact ? { edge, dispatched: session.moveEdge(edge) } : tryRoomEdge(session, live);
  } else if (tapUsesItem(state.menu.armedUseSlot, state.menu.useCursorArmed)) {
    hit = contact ? contact.hit : hitTest(point, live, map, state.assets.sprites);
    if (hit) {
      result = useTransferredItemOn(session, contact ? hit.eventId & 0xff : hit.eventId);
      state.menu.armedUseSlot = null;
      state.menu.useCursorArmed = false;
      // S06-V01/S11-R30-01/S05-V01: Cursor_doingOkKey 0x309e4 emits no text;
      // pack 1 writes no #status sentence, packs 2-6 keep it.
      if (session.gamePack?.id !== 1) notifyVia(c, '아이템을 사용했습니다.');
    }
  } else {
    result = contact ? {
      hit: contact.hit,
      dispatched: contact.hit !== null ? session.inspect(contact.hit.eventId & 0xff) : false,
    } : inspectAt(session, point, live, map, state.assets.sprites);
    hit = result.hit;
  }
  return { result, hit, after: session.snapshot() };
}

/**
 * Approved ROP1-B231 (S05-V03): the APK leaves the Render-stored room key in
 * _iKeyCode through the whole event (EventMgr_OnMsgEvent 0x377f0 never writes
 * it) and GameFrame_KeyProcess replays it when the room resumes; the port
 * drops every stored room key when this dispatch hands the frame to an event.
 * The same shared latch covers minigame entry (Approved ROP1-B256, S13-Y01):
 * mountMinigame builds a fresh minigame latch, so a stored room MENU/direction
 * key never reaches MiniGame_KeyProc and the instruction popup always paints.
 * @param {any} c
 * @param {any} after
 * @returns {void}
 */
export function noteEventHandoff(c, after) {
  const session = sessionOf(c);
  if (!isRoomIdle(after)) {
    if (after?.wait === 'minigame' && rop1PatchEnabled(c, 'ROP1-B256')) {
      rop1FirePatch(c, 'ROP1-B256', 'finishNativeCursorPaint.minigameEntry.freshLatch', { mapId: after.mapId ?? null });
    }
    if (!rop1PatchEnabled(c, 'ROP1-B231')) return;
    const menu = menuOf(c);
    const quicksave = quicksaveOf(c);
    const hadReservation = Boolean(menu?.pendingNativeMenuOpen || quicksave?.pendingNativeQuickSave);
    const stored = session?.nativeCursorInput?.key;
    let dropped = null;
    if (stored && ROOM_DROPPED_KEY_KINDS.has(stored.kind)) {
      session.nativeCursorInput.takeKey();
      dropped = stored.kind;
    }
    clearPendingReservations(c);
    if (dropped !== null || hadReservation) {
      rop1FirePatch(c, 'ROP1-B231', 'finishNativeCursorPaint.eventHandoff.dropRoomKeys', { wait: after?.wait ?? null, kind: dropped });
    }
  }
}

/**
 * S21-V02: Cursor_doingOkKey -> EventMgr_tickEvent ends a no-yield function in
 * the same Render; the retiredEvent reset never runs, so reset here.
 * @param {any} c
 * @param {any} receipt
 * @param {any} live
 * @returns {void}
 */
export function resetFrameAfterDispatchedConfirm(c, receipt, live) {
  const state = stateOf(c);
  const session = sessionOf(c);
  if (session?.gamePack?.id !== 1 || receipt.dispatched !== true || !isRoomIdle(session.snapshot())
    || session.snapshot().mapId !== live.mapId) return;
  state.screen.gameFrame = 0;
  if (typeof state.screen.flashlightPhase === 'number') state.screen.flashlightPhase = 0;
  state.screen.lastDialogueKey = null;
  const portraits = c.runtime?.portraits ?? c.ports?.portraits;
  if (portraits && typeof portraits.reset === 'function') portraits.reset();
}
