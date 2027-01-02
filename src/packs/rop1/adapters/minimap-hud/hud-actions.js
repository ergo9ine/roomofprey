// @ts-check
/**
 * Pack-1 (`검은방`) minimap-hud lane — escape/cancel arming, HUD dispatch, reset/cycle and cursor movement.
 *
 * Extracted from `../minimap-hud.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import {
  clearUse,
  cycleUseItem,
  inspectItem,
  isRoomIdle,
  movePlayerCursor,
  resetUseActor,
  resolveSceneLayout,
} from '../../application/player-actions.js';
import { describeCursor } from '../../presentation/render/native-cursor.js';
import { QUICK_SLOT } from '../../application/saves.js';
import { rop1FirePatch, rop1PatchEnabled } from '../state.js';
import {
  keyIdentityOf,
  queueKeyIdentityOf,
  laneState,
  laneSession,
  lanePackId,
  callLane,
  nativeMenuOpen,
  paintOwnerOf,
  minimapIsOpen,
  notifyLane,
  syncChromeLane,
  resetPanelSig,
  unlockAudioLane,
  directionClockProvider,
  quickSaveOwnsInputLane,
} from './shared.js';

/**
 * Retained VM use tuple: native [-1,-1,-1] means no selection.
 * @param {any} useData
 * @returns {boolean}
 */
export function hasRetainedUseTuple(useData) {
  if (!Array.isArray(useData) || useData.length !== 3) return false;
  return useData[0] !== -1 || useData[1] !== -1 || useData[2] !== -1;
}

/**
 * Escape availability from authoritative live state + legitimate host
 * draft (never stale lastSnap/host-only flags alone). Transfer draft
 * keeps nested-cancel priority; busy rooms refuse; otherwise any armed
 * host slot or any retained VM tuple may clear via the clearUse facade.
 * Pure over inputs for host regressions.
 * @param {any} [input]
 * @returns {string | null}
 */
export function escapeCancelDecision({
  transferOpen = false, idle = false, armedUseSlot: armedSlot = null,
  armedCombineSlot: armedCombine = null, useData = null,
} = {}) {
  if (transferOpen) return 'transfer-cancel';
  if (!idle) return null;
  if (armedSlot !== null || armedCombine !== null) return 'clear';
  if (hasRetainedUseTuple(useData)) return 'clear';
  return null;
}

/**
 * Escape path: host draft first, then the Pack-1 notebook, else the
 * retained VM tuple via legal clear when idle (packs 2..6 only).
 * @param {any} c
 * @param {any} [keyEvent]
 * @returns {void}
 */
export function escapeArming(c, keyEvent = null) {
  const menu = laneState(c)?.menu ?? {};
  if (menu.transferDraft) {
    callLane(c, 'cancelTransfer');
    return;
  }
  const live = laneSession(c);
  if (!live) return;
  const snap = live.snapshot();
  if (!isRoomIdle(snap)) return; // never bypass a busy VM wait
  if (lanePackId(c) === 1) {
    // Native GameFrame_KeyProcess case 0 (key -16/CLR) @0x3d7cc opens the
    // notebook tab 0 with no arming check: an armed use tuple survives.
    // Same queued menu path as the CLR softkey and the I key.
    unlockAudioLane(c);
    callLane(c, 'openNativeMenu', 0, { keyboard: true }, keyEvent);
    return;
  }
  const decision = escapeCancelDecision({
    transferOpen: false,
    idle: true,
    armedUseSlot: menu.armedUseSlot,
    armedCombineSlot: menu.armedCombineSlot,
    useData: snap.useData,
  });
  if (decision === null) return;
  const target = live;
  const draftAtQueue = menu.transferDraft;
  callLane(c, 'runAction', 'cancel', () => runEscapeClear(c, target, draftAtQueue));
}

/**
 * @param {any} c
 * @param {any} target
 * @param {any} draftAtQueue
 * @returns {void}
 */
export function runEscapeClear(c, target, draftAtQueue) {
  const state = laneState(c);
  if (!state || laneSession(c) !== target) return; // replaced session: never clear a new owner
  // A new/different transfer chooser opened after queueing owns input now;
  // never call its cancel handler from this stale ordinary-room request.
  if (state.menu.transferDraft !== draftAtQueue) return;
  if (state.minigame.mg || minimapIsOpen(c) || state.session.paused) return;
  const live = laneSession(c);
  if (!live) return;
  const now = live.snapshot();
  if (!isRoomIdle(now)) return;
  if (escapeCancelDecision({
    transferOpen: false,
    idle: true,
    armedUseSlot: state.menu.armedUseSlot,
    armedCombineSlot: state.menu.armedCombineSlot,
    useData: now.useData,
  }) === null) return;
  clearUse(live);
  state.menu.armedUseSlot = null;
  state.menu.armedCombineSlot = null;
  state.menu.useCursorArmed = false;
  notifyLane(c, '선택을 해제했습니다.');
  resetPanelSig(c);
  syncChromeLane(c);
}

// ---------------------------------------------------------------------------
// HUD dispatcher + numeric actor actions
// ---------------------------------------------------------------------------

/**
 * Native bottom softkey dispatcher (GameFrame_checkTouchPoint 0x3c700,
 * ordinary room-idle owner only). Semantic owned actions through the
 * existing minimap/notebook/character/keyword/reset/cycle/save entry
 * helpers, keeping their guards and owner state: no fabricated
 * KeyboardEvent, no direct core game events.
 * @param {any} c
 * @param {string} action
 * @returns {void}
 */
export function dispatchHudAction(c, action) {
  switch (action) {
    case 'minimap':
      callLane(c, 'toggleMinimap');
      return;
    case 'cursor-reset':
      resetActorAction(c);
      return;
    case 'cycle-item':
      cycleItemAction(c);
      return;
    case 'chars':
      unlockAudioLane(c);
      callLane(c, 'openReferenceShortcut', 'chars');
      return;
    case 'keywords':
      unlockAudioLane(c);
      callLane(c, 'openReferenceShortcut', 'keywords');
      return;
    case 'quicksave':
      callLane(c, 'saveToSlot', QUICK_SLOT);
      return;
    case 'notebook':
      unlockAudioLane(c);
      callLane(c, 'openNativeMenu', 0);
      return;
    default:
      break;
  }
}

/**
 * Queue one HUD room key with the B88 native/patched slot rule. Patched
 * replaces the stored key; strict-original keeps the first stored key.
 * @param {any} c
 * @param {any} input
 * @param {any} payload
 * @param {string} site
 * @returns {boolean}
 */
export function queueHudRoomKey(c, input, payload, site) {
  if (!input?.queueKey) return false;
  const patched = rop1PatchEnabled(c, 'ROP1-B88');
  const replaced = input.key !== null;
  if (!patched && replaced) return false;
  if (!input.queueKey(payload)) return false;
  if (patched && replaced) rop1FirePatch(c, 'ROP1-B88', site, { kind: payload.kind });
  return true;
}

/**
 * Numeric key 1 queue path (GameFrame_KeyPressed -> next Process).
 * @param {any} c
 * @param {any} keyEvent
 * @returns {boolean}
 */
export function queueResetKey(c, keyEvent) {
  const live = laneSession(c);
  const state = laneState(c);
  if (!live || !isRoomIdle(live.snapshot()) || state.session.paused || state.session.halt || nativeMenuOpen(c)) {
    return false;
  }
  // Approved ROP1-B88 (S05-01, round 8): the APK keeps the first stored key (GameFrame_KeyPressed 0x3dc70..0x3dc80); key 1 replaces it.
  if (!queueHudRoomKey(c, callLane(c, 'currentNativeCursorOwner', true)?.input, { kind: 'reset', ...keyIdentityOf(keyEvent) }, 'resetActorAction.nativeKey')) return false;
  const cursorKey = live.nativeCursorInput?.key?.kind;
  if (cursorKey !== 'menu') state.menu.pendingNativeMenuOpen = null;
  if (cursorKey !== 'quicksave') state.quicksave.pendingNativeQuickSave = null;
  return true;
}

/**
 * Numeric key 1 path: clear only the actor, keep the selected item memory.
 * Use mode disarms with it: the next hotspot tap is an ordinary inspect
 * honoring cursorType 0 (tapUsesItem), while slot/type stay selected for a
 * later key-3 re-arm. Never destroys the selection.
 * @param {any} c
 * @param {boolean} [fromProcess]
 * @param {any} [keyEvent]
 * @returns {void}
 */
export function resetActorAction(c, fromProcess = false, keyEvent = null) {
  const live = laneSession(c);
  const catalogs = laneState(c)?.assets?.catalogs;
  if (!live || !catalogs) return;
  if (lanePackId(c) === 1 && !fromProcess) {
    queueResetKey(c, keyEvent);
    return;
  }
  callLane(c, 'runAction', 'cursor-reset', () => resetActorCore(c, catalogs));
}

/**
 * @param {any} c
 * @param {any} before
 * @returns {boolean}
 */
export function resetFootMode(c, before) {
  if (lanePackId(c) !== 1) return false;
  const layout = resolveSceneLayout(laneState(c).assets.maps.get(before.mapId), before);
  const plan = describeCursor(before, /** @type {any} */ ({ layout, spriteDefs: laneState(c).assets.sprites }));
  return plan.mode === 'foot';
}

/**
 * @param {any} c
 * @param {any} live
 * @param {any} input
 * @param {any} before
 * @param {boolean} foot
 * @returns {any}
 */
export function resetActorOrdinary(c, live, input, before, foot) {
  const snap = resetUseActor(live);
  if (foot) {
    live.setCursorType(before.cursor.type);
    return live.snapshot();
  }
  const hasItem = (live.game.useCursorIdx ?? -1) !== -1;
  if (!input) return snap;
  if (before.cursor?.visible === false) return snap;
  if (!hasItem) return snap;
  // Cursor_changeCursor 0x2fdf8..0x2fe08 resets the selected bank to
  // motion0/direction1/frame0, retaining the last direction and OK latch.
  input.setMovement(0, 1, snap.cursor?.type === 1 ? 'item' : 'examine');
  if (!input.confirmation) return snap;
  // Approved ROP1-B18 (S05-R4-05): Key 1 cancels OK animation to motion0 in APK retaining latch; port clears confirmation latch.
  if (rop1PatchEnabled(c, 'ROP1-B18')) {
    input.confirmation = null;
    rop1FirePatch(c, 'ROP1-B18', 'resetActorAction.confirmation');
  }
  return snap;
}

/**
 * @param {any} c
 * @param {any} live
 * @param {any} snap
 * @param {any} catalogs
 * @returns {void}
 */
export function applyResetArmedState(c, live, snap, catalogs) {
  const menu = laneState(c)?.menu;
  if (!menu) return;
  const pack1 = lanePackId(c) === 1;
  menu.useCursorArmed = (pack1 ? snap?.cursor?.type : snap?.cursorType) === 1;
  if (menu.useCursorArmed && snap?.useData?.[0] >= 0) {
    // Pack1's native cursor index is the item type, not its inventory slot.
    const slot = pack1 ? snap.useData[1] : live.game?.useCursorIdx;
    const detail = inspectItem(live, slot, catalogs);
    // S06-R30-01/S10-02/S11-R30-01/S05-V01: GameFrame_KeyProcess 0x3da40
    // (GameData_initOtherUser 0x3b5b4 + Cursor_changeCursor 0x2fd94) is silent;
    // pack 1 writes no #status sentence, packs 2-6 keep it.
    if (!pack1) notifyLane(c, `${detail.name} 사용 선택: 조사 지점을 터치하세요.`);
    return;
  }
  if (!pack1) notifyLane(c, '커서를 되돌렸습니다.');
}

/**
 * @param {any} c
 * @param {any} catalogs
 * @returns {void}
 */
export function resetActorCore(c, catalogs) {
  const live = laneSession(c);
  const menu = laneState(c)?.menu;
  if (!live || !menu) return;
  const input = lanePackId(c) === 1 ? live.nativeCursorInput : null;
  const before = live.snapshot();
  const foot = resetFootMode(c, before);
  const doorSnap = resetOnPassableDoor(c, live, input);
  const snap = doorSnap ?? resetActorOrdinary(c, live, input, before, foot);
  applyResetArmedState(c, live, snap, catalogs);
  resetPanelSig(c);
  syncChromeLane(c);
}

/**
 * @param {any} live
 * @param {any} input
 * @returns {any | null}
 */
export function passableDoorContact(live, input) {
  const contact = input?.contact;
  if (!contact) return null;
  if (contact.hit?.kind !== 'door') return null;
  const doorIndex = contact.doorIndex ?? contact.hit?.index ?? null;
  const door = doorIndex === null ? null : live.game.doors?.[doorIndex];
  if ((door?.imageIndex ?? -1) !== -1) return null;
  if ((door?.state ?? 0) === 0) return null;
  if ((contact.edge ?? 0) !== 0) return null;
  return contact;
}

/**
 * @param {any} live
 * @param {any} input
 * @param {any} contact
 * @returns {void}
 */
export function applyPassableDoorCursor(live, input, contact) {
  const shownMode = contact?.mode ?? input?.visualMode;
  const target = shownMode === 'item' ? 0 : 1;
  live.setCursorType(target);
  if (Array.isArray(live.game.useData)) live.game.useData[2] = -1;
}

/**
 * @param {any} live
 * @returns {void}
 */
export function clearDoorUseData(live) {
  if (Array.isArray(live.game.useData)) live.game.useData[2] = -1;
}

/**
 * @param {any} c
 * @param {any} live
 * @param {any} input
 * @returns {any}
 */
export function resetOnPassableDoor(c, live, input) {
  // Approved ROP1-B282 (S02-07): on a passable (open) door key 1 toggles
  // the item cursor with the walk cursor, so the reset is not reverted
  // there; elsewhere the foot revert is kept. On the door the toggle
  // decides from the shown cursor, not from game.cursorType: the walk
  // cursor can cover an armed item type with the item type saved
  // underneath (Cursor_ChangeFootCursor 0x2fd2c..0x2fd3c), where the
  // Cursor_changeCursor type toggle (0x2fdb8..0x2fdc0 returns for type 2)
  // would store 0 under the walk cursor and disarm the item. With no
  // item selected key 1 keeps the APK no-op there (no foot re-entry).
  const doorContact = passableDoorContact(live, input);
  if (!doorContact) return null;
  if (!rop1PatchEnabled(c, 'ROP1-B282')) {
    // Strict original: the pre-patch path keeps the hand cursor on an open
    // door, so later owner returns break exactly like the APK.
    return null;
  }
  const hasItem = (live.game.useCursorIdx ?? -1) !== -1;
  // [audit-J1] Native Cursor_changeCursor @0x2fdd0 cycles cursorType backwards mod N
  // R28-S05-01: Cursor_changeCursor 0x2fdb8..0x2fdc0 returns for the walk type 2, so the running walk OK motion is kept; key 1 must not toggle B282 mid-motion (same gate as Approved ROP1-B262 for key 3).
  const okMotionRunning = Boolean(input?.confirmation && input.confirmation.motion !== 0);
  if (hasItem && !okMotionRunning) {
    applyPassableDoorCursor(live, input, doorContact);
  } else {
    // R28-S05-01: gated mid-motion key 1 still runs GameData_initOtherUser 0x3b5b4 (useData[2] = -1) while Cursor_changeCursor keeps the walk cursor.
    clearDoorUseData(live);
  }
  rop1FirePatch(c, 'ROP1-B282', 'resetActorAction.passableDoor', { hasItem, okMotionRunning });
  return live.snapshot();
}

/**
 * Numeric key 3 queue path (GameFrame_KeyPressed -> next Process).
 * @param {any} c
 * @param {any} keyEvent
 * @returns {boolean}
 */
export function queueCycleKey(c, keyEvent) {
  const live = laneSession(c);
  const state = laneState(c);
  if (!live || !isRoomIdle(live.snapshot()) || state.session.paused || state.session.halt || nativeMenuOpen(c)) {
    return false;
  }
  // Approved ROP1-B88 (S05-01, round 8): the APK keeps the first stored key (GameFrame_KeyPressed 0x3dc70..0x3dc80); key 3 replaces it.
  if (!queueHudRoomKey(c, callLane(c, 'currentNativeCursorOwner', true)?.input, { kind: 'cycle', ...keyIdentityOf(keyEvent) }, 'cycleItemAction.nativeKey')) return false;
  const cursorKey = live.nativeCursorInput?.key?.kind;
  if (cursorKey !== 'menu') state.menu.pendingNativeMenuOpen = null;
  if (cursorKey !== 'quicksave') state.quicksave.pendingNativeQuickSave = null;
  return true;
}

/**
 * Numeric key 3 path: cycle the item cursor with native wrap semantics.
 * @param {any} c
 * @param {boolean} [fromProcess]
 * @param {any} [keyEvent]
 * @returns {void}
 */
export function cycleItemAction(c, fromProcess = false, keyEvent = null) {
  const live = laneSession(c);
  const catalogs = laneState(c)?.assets?.catalogs;
  if (!live || !catalogs) return;
  if (lanePackId(c) === 1 && !fromProcess) {
    queueCycleKey(c, keyEvent);
    return;
  }
  callLane(c, 'runAction', 'cycle-item', () => cycleItemCore(c, catalogs));
}

/**
 * @param {any} c
 * @param {any} catalogs
 * @returns {void}
 */
export function cycleItemCore(c, catalogs) {
  const live = laneSession(c);
  const menu = laneState(c)?.menu;
  if (!live || !menu) return;
  const before = live.snapshot();
  if (lanePackId(c) === 1
    && describeCursor(before, /** @type {any} */ ({ layout: resolveSceneLayout(laneState(c).assets.maps.get(before.mapId), before), spriteDefs: laneState(c).assets.sprites })).mode === 'foot') return;
  // Approved ROP1-B262 (S05-01): the APK keeps the running OK motion but Cursor_drawCursor then dispatches it as an item use at once (Cursor_changeItem 0x30c84 sets type 1); the port ignores key 3 while the room OK motion runs, so the examine finishes as started.
  const nativeInput = lanePackId(c) === 1 ? live.nativeCursorInput : null;
  if (nativeInput?.confirmation && nativeInput.confirmation.motion !== 0 && rop1PatchEnabled(c, 'ROP1-B262')) {
    rop1FirePatch(c, 'ROP1-B262', 'cycleItemAction.okMotion');
    return;
  }
  // [audit-J1] Preserve armed item when cursorType is 0 (Cursor_changeItem @0x30c84)
  const moved = cycleUseItem(live);
  // Pack-1 empty bag: native return 0 changes nothing (INV-001), so the
  // null no-op returns before armedUseSlot/notify. Only Pack 1 yields null.
  if (moved === null) return;
  menu.armedUseSlot = moved.slot;
  menu.armedCombineSlot = null;
  menu.transferDraft = null;
  menu.useCursorArmed = true;
  const detail = inspectItem(live, moved.slot, catalogs);
  // S06-R30-01/S10-02/S11-R30-01/S05-V01: GameFrame_KeyProcess 0x3da58
  // (Cursor_changeItem 0x30c84 -> GameData_changeNextUseItem 0x3c2e0) is
  // silent; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (lanePackId(c) !== 1) notifyLane(c, `${detail.name} 사용 선택: 조사 지점을 터치하세요.`);
  resetPanelSig(c);
  syncChromeLane(c);
}

// ---------------------------------------------------------------------------
// Direction movement
// ---------------------------------------------------------------------------

/**
 * Player direction step through the session's native deadzone-follow
 * movement (Cursor_MoveAndCheck, ordinary option 0; speeds 5/9 from the
 * live cursor bank). Native Cursor_CheckMapEdge only selects the
 * eligible edge and advertises it with the foot cursor: directional
 * movement NEVER transitions rooms.
 * @param {any} c
 * @param {number} dirX
 * @param {number} dirY
 * @param {boolean} fast
 * @param {number | null} [nativeKey]
 * @param {any} [keyEvent]
 * @returns {void}
 */
export function moveSessionCursor(c, dirX, dirY, fast, nativeKey = null, keyEvent = null) {
  if (lanePackId(c) === 1) {
    queueDirectionKey(c, dirX, dirY, fast, nativeKey, keyEvent);
    return;
  }
  callLane(c, 'runAction', 'cursor', (/** @type {any} */ token) => moveLegacyCursor(c, dirX, dirY, fast, token));
}

/**
 * @param {any} c
 * @param {number} dirX
 * @param {number} dirY
 * @param {boolean} fast
 * @param {number | null} nativeKey
 * @param {any} keyEvent
 * @returns {void}
 */
export function queueDirectionKey(c, dirX, dirY, fast, nativeKey, keyEvent) {
  const live = laneSession(c);
  const state = laneState(c);
  if (!live || !state) return;
  const snap = live.snapshot();
  if (state.session.paused || state.session.halt || state.minigame.mg || nativeMenuOpen(c)
    || quickSaveOwnsInputLane(c) || !isRoomIdle(snap)) return;
  const owner = callLane(c, 'currentNativeCursorOwner', true);
  if (!owner?.input?.queueKey) return;
  // GameFrame_KeyPressed 0x3dc84 stamps _lMouseCTime from MC_knlCurrentTime
  // (wall clock); the 500ms hold check shares that domain.
  // Approved ROP1-B123 (S18-03): the APK's accepted DOWN stamps and double-tap gap read ftime (negative gaps qualify); the port stamps the monotonic clock and requires 0<=gap<=199.
  // Approved ROP1-B88 (S05-01, round 8): the APK keeps the first stored key (GameFrame_KeyPressed 0x3dc70..0x3dc80); a different direction replaces it.
  if (rop1PatchEnabled(c, 'ROP1-B123')) rop1FirePatch(c, 'ROP1-B123', 'moveSessionCursor.clock');
  const clock = directionClockProvider(c);
  // Derive the PC Shift+Arrow intent from the real key event this queue
  // already receives: a shift-held arrow (nativeKey null, unlike the
  // numeric phone keys) queues `pcShiftFast` so the short native queue
  // lifetime steps 9px instead of 6px. The legacy `fast` flag alone
  // never sets it, so existing native callers keep the native step.
  const shiftFast = nativeKey === null && keyEvent?.shiftKey === true;
  const queued = queueHudRoomKey(c, owner.input, {
    kind: 'direction',
    dx: dirX,
    dy: dirY,
    fast: fast === true,
    ...(shiftFast ? { pcShiftFast: true } : {}),
    ...(nativeKey !== null ? { nativeKey } : {}),
    ...queueKeyIdentityOf(keyEvent),
    clock,
  }, 'moveSessionCursor.nativeKey');
  if (!queued) return;
  const cursorKey = live.nativeCursorInput?.key?.kind;
  if (cursorKey !== 'menu') state.menu.pendingNativeMenuOpen = null;
  if (cursorKey !== 'quicksave') state.quicksave.pendingNativeQuickSave = null;
}

/**
 * @param {any} c
 * @param {number} dirX
 * @param {number} dirY
 * @param {boolean} fast
 * @param {number} token
 * @returns {void}
 */
export function moveLegacyCursor(c, dirX, dirY, fast, token) {
  const live = laneSession(c);
  if (!live) return;
  const { snapshot } = movePlayerCursor(live, live.snapshot(), dirX, dirY, { fast });
  laneState(c).session.lastSnap = snapshot;
  resetPanelSig(c);
  syncChromeLane(c);
  if (paintOwnerOf(c)?.busy?.() !== true) callLane(c, 'renderGame', token);
}

// ---------------------------------------------------------------------------
// HUD + toolbar buttons
// ---------------------------------------------------------------------------
