// @ts-check
/**
 * Pack-1 (`검은방`) keyboard-router lane — choice owner, room action dispatch and document key handlers.
 *
 * Extracted from `../keyboard-router.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { isRoomIdle } from '../../application/player-actions.js';
import { QUICK_SLOT } from '../../application/saves.js';
import {
  rop1FirePatch,
  rop1PatchEnabled,
  rop1WallNow,
} from '../state.js';
import {
  laneState,
  laneSession,
  laneScreen,
  lanePackId,
  laneApi,
  callLane,
  nativeMenuOf,
  nativeMenuOpen,
  minimapIsOpen,
  minigameOf,
  lastSnapOf,
  choiceOwnerOf,
  transferDraftOf,
  cursorHoldOf,
  trackPcShiftModifier,
  domOf,
  unlockAudioLane,
  inspectModeOf,
  pack1InputLive,
  keyActionOf,
  isDirectionAction,
  OK_NATIVE_KEY,
  OK_NUMERIC_NATIVE_KEY,
  CURSOR_HOLD_GAP_MS,
  SKIP_NATIVE_KEY,
  DIRECTION_NATIVE_KEYS,
  CURSOR_HOLD_MS,
} from './shared.js';
import { resolveMappedKey } from './confirm-gates.js';
import {
  handlePreOwnerKey,
  handleTerminalOwnerKey,
} from './title-keys.js';
import {
  handleQuickSaveOwnerKey,
  handleGameFrameErrorKey,
  handleOrdinaryPopupKey,
} from './quicksave-keys.js';
import {
  handleRepeatKey,
  handleMinimapOwnerKey,
  handleSkipWaitKey,
  handleWaitPadKey,
  handleTitleOwnerKey,
} from './repeat-title-keys.js';
import { handleNativeMenuOwnerKey } from './native-menu-keys.js';

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function handleUnmappedKey(c, event) {
  trackPcShiftModifier(c, event, true);
  // Raw native '#' ingress for the armed combine instruction: ASCII35
  // is a delivered native keypad key (state2 wrapper 0x4b228..4b2a8
  // closes the instruction, then the merge selector ignores it), but
  // keyActionFor deliberately leaves '#' unmapped. Route it here BEFORE
  // the mapping null-return so BODY/canvas-focus and focused-notice '#'
  // are never lost. Narrowly gated: genuine open combine-instruction
  // only, acquisition queue (OK-only) and minimap keep priority, and
  // the helper keeps the editable/modifier/IME/chrome guards.
  const menu = nativeMenuOf(c);
  if (laneScreen(c) !== 'game' || !menu || menu.isOpen() !== true) return false;
  const queue = laneState(c)?.acquire?.menuAcquireQueue ?? [];
  const route = callLane(c, 'combineInstructionHashKeyRoute', event, {
    noticeKind: menu.snapshot?.().noticeKind,
    acquireQueued: queue.length > 0,
    minimapOpen: minimapIsOpen(c),
    allowRepeat: lanePackId(c) === 1,
  });
  if (route !== 'ack') return false;
  event.preventDefault();
  callLane(c, 'handleMenuEffect', typeof menu.confirm === 'function' ? menu.confirm() : null);
  return true;
}

/**
 * @param {any} c
 * @param {any} session
 * @param {any} snap
 * @returns {any}
 */
export function choiceInputStateOf(c, session, snap) {
  const owner = choiceOwnerOf(c);
  if (session?.gamePack?.id !== 1 || snap?.wait !== 'select' || owner?.session !== session) return null;
  try {
    return owner.controller.snapshot();
  } catch {
    /* expected: a detached choice owner may reject a snapshot */
    return null;
  }
}

/**
 * @param {any} choiceInputState
 * @param {any} snap
 * @returns {boolean}
 */
export function choiceAtZeroOf(choiceInputState, snap) {
  return choiceInputState?.id === snap?.select?.id
    && choiceInputState?.phase === 0 && choiceInputState.closed === false
    && choiceInputState.detached === false;
}

/**
 * Browser chrome is host-only: MainActivity.toWipiKey (classes.dex
 * code@0x3d634) returns 0 for KEYCODE_M(41)/KEYCODE_F(34), and
 * dispatchKeyEvent (code@0x3d574) queues only a nonzero result, so the
 * guest never sees M/F. Keep sound/fullscreen live through the whole
 * choice display (active phase 9 and confirmed 8..1) exactly like the
 * title/notebook owners, without touching selection, phase or quest.
 * Pack 1 only: packs 2-6 keep their existing swallowed behaviour.
 * @param {any} c
 * @param {any} mapped
 * @returns {boolean}
 */
export function handleChoiceChromeKey(c, mapped) {
  if (lanePackId(c) === 1 && mapped.action === 'sound') {
    callLane(c, 'toggleSoundMuted');
    return true;
  }
  if (lanePackId(c) === 1 && mapped.action === 'fullscreen') {
    callLane(c, 'toggleFullscreen');
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @param {any} choiceInputState
 * @returns {boolean}
 */
export function choiceConfirmedOf(c, choiceInputState) {
  let liveSelect = null;
  try {
    liveSelect = laneSession(c)?.snapshot?.()?.select ?? null;
  } catch {
    /* expected: a replaced session may reject a snapshot */
    liveSelect = null;
  }
  if (liveSelect?.confirmed === true) return true;
  const choice = choiceInputState;
  return choice !== null && choice.id === liveSelect?.id
    && (choice.phase !== 9 || choice.closed === true || choice.detached === true);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {void}
 */
export function dispatchChoiceActionKey(c, event, mapped) {
  if (mapped.action === 'up' || mapped.action === 'down' || mapped.action === 'confirm') {
    event.preventDefault();
    unlockAudioLane(c);
    callLane(c, 'handleChoiceKey', mapped.action);
    return;
  }
  if (mapped.action === 'cancel') {
    event.preventDefault();
    unlockAudioLane(c);
    callLane(c, 'openNativeMenu', 1, { choiceRef: true }, event);
    return;
  }
  // Pending-choice shortcuts enter the secondary leaf directly (never
  // the overview alone): 7 — character, 9 — keyword. Ordinary room 7/9
  // stop at the overview instead (separate branch below).
  if (mapped.action === 'chars' || mapped.action === 'keywords') {
    event.preventDefault();
    unlockAudioLane(c);
    callLane(c, 'openReferenceShortcut', mapped.action, {}, event);
  }
}

/**
 * Native blocking-choice owner wins over legacy focus + context filter:
 * up/down/OK drive the choice (never filtered by keyContextAllows).
 * Original EventMgr phase-9 routing: CLR opens overview tab 1, 7 opens
 * the character leaf (tab 1 beneath), 9 opens the keyword leaf (tab 2
 * beneath) — all in the restricted reference mode (bag0/options3/quit4
 * unreachable). Confirmed phases 8..1 ignore all choice input; body
 * stays owned by the choice.
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} context
 * @returns {boolean}
 */
export function handleChoiceOwnerKey(c, event, mapped, context) {
  if (laneScreen(c) !== 'game' || !context.selecting || context.mg) return false;
  if (nativeMenuOpen(c) || minimapIsOpen(c)) return false;
  if (handleChoiceChromeKey(c, mapped)) return true;
  if (choiceConfirmedOf(c, context.choiceInputState)) return true;
  // Inventory/bag and every other action stay inert during the choice.
  dispatchChoiceActionKey(c, event, mapped);
  return true;
}

/**
 * @param {any} c
 * @returns {() => number}
 */
export function directionClockProvider(c) {
  if (rop1PatchEnabled(c, 'ROP1-B123')) {
    return () => {
      const clock = callLane(c, 'gameTouchClock');
      return Math.trunc(typeof clock === 'number' && Number.isFinite(clock) ? clock : rop1WallNow(c));
    };
  }
  return () => rop1WallNow(c);
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {void}
 */
export function handleNativeIdleSkip(c, event) {
  event.preventDefault();
  unlockAudioLane(c);
  // Approved ROP1-B91 (S05-13, round 8): the only idle '#' effect in the
  // APK is GameFrame_KeyProcess 0x3d9f0 -> Map_changeDrawCollision 0x4ee80,
  // which toggles the debug byte _bDrawCollision 0x8f5ac that nothing
  // reads, while the key occupies the single slot until the next Process.
  // The port removes the dead toggle, so the key reserves nothing.
  // GameFrame_KeyPressed 0x3dc44 (0x3dcbc..0x3dcd8) still writes '#' (35)
  // to _iBKeyCode/_lBeforClickTime, breaking a 199ms direction double-tap.
  // Approved ROP1-B123 (S18-03): this history stamp shares the monotonic room direction clock, not ftime.
  const state = laneState(c);
  if (state?.session?.paused || state?.session?.halt) return;
  if (callLane(c, 'quickSaveOwnsInput') === true) return;
  if (laneApi(c, 'currentNativeCursorOwner') === null) return;
  const owner = callLane(c, 'currentNativeCursorOwner', true);
  if (rop1PatchEnabled(c, 'ROP1-B123')) rop1FirePatch(c, 'ROP1-B123', 'keydown.skip.history');
  owner?.input?.directionKeys?.recordHistory?.(SKIP_NATIVE_KEY, directionClockProvider(c));
  if (rop1PatchEnabled(c, 'ROP1-B91')) {
    rop1FirePatch(c, 'ROP1-B91', 'keydown.skip');
    return;
  }
  // Strict original: the key still occupies GameFrame's single slot until
  // the next Process (the dead collision toggle itself has no port read).
  owner?.input?.queueKey?.({ kind: 'menu', nativeKey: SKIP_NATIVE_KEY });
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} choiceInputState
 * @returns {void}
 */
export function handleLegacySkip(c, event, choiceInputState) {
  const session = laneSession(c);
  let skipLive = null;
  try {
    skipLive = session && !laneState(c)?.session?.halt ? session.snapshot() : null;
  } catch {
    /* expected: a replaced session may reject a snapshot */
    skipLive = null;
  }
  if (callLane(c, 'skipEntryAllows', skipLive, choiceInputState) !== true) return;
  event.preventDefault();
  unlockAudioLane(c);
  try {
    session.setSkipEvent?.(true);
    if (session) laneState(c).session.lastSnap = session.snapshot();
    if (inspectModeOf(c)) callLane(c, 'buildInspector');
  } catch {
    /* expected: skip is best-effort on a replaced session */
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} context
 * @returns {void}
 */
export function handleSkipAction(c, event, context) {
  if (laneScreen(c) !== 'game' || context.mg || nativeMenuOpen(c) || minimapIsOpen(c)) return;
  if (lanePackId(c) === 1 && context.idle) {
    handleNativeIdleSkip(c, event);
    return;
  }
  handleLegacySkip(c, event, context.choiceInputState);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} context
 * @returns {void}
 */
export function handleDirectionAction(c, event, mapped, context) {
  if (!context.idle) return;
  event.preventDefault();
  // [audit-J1] Cursor hold acceleration: after 500ms continuous hold,
  // accelerate step size (native Cursor_MoveAndCheck @0x3162c _lMouseCTime threshold).
  const hold = cursorHoldOf(c);
  const now = rop1WallNow(c);
  if (!hold.dir || hold.dir !== mapped.action || now - hold.lastTime > CURSOR_HOLD_GAP_MS) {
    hold.dir = mapped.action;
    hold.startTime = now;
  }
  hold.lastTime = now;
  const fast = event.shiftKey === true || (now - hold.startTime >= CURSOR_HOLD_MS);
  const numeric = /^(?:Digit|Numpad)[2468]$/.test(event.code ?? '') || /^[2468]$/.test(event.key ?? '');
  // Keep arrow versus numeric identity distinct for double taps, while
  // retaining the approved PC 2-down/8-up directional convention.
  const nativeKey = numeric ? DIRECTION_NATIVE_KEYS[mapped.action] : null;
  let dirX = 0;
  let dirY = 0;
  if (mapped.action === 'left') dirX = -1;
  else if (mapped.action === 'right') dirX = 1;
  else if (mapped.action === 'up') dirY = -1;
  else dirY = 1;
  callLane(c, 'moveSessionCursor', dirX, dirY, fast, nativeKey, event);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} context
 * @returns {void}
 */
export function handleTransferAction(c, event, context) {
  if (laneScreen(c) !== 'game' || context.mg) return;
  if (context.transferOpen) {
    callLane(c, 'focusPanelButton', domOf(c)?.panelTransfer ?? null);
    return;
  }
  if (!context.idle) return;
  // First-slice path: open the notebook bag; slot -> popup -> 전달
  // chooser runs inside the exclusive owner.
  unlockAudioLane(c);
  callLane(c, 'openNativeMenu', 0, { keyboard: true }, event);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} context
 * @returns {void}
 */
export function handleRoomMenuAction(c, event, mapped, context) {
  if (mapped.action === 'confirm') {
    event.preventDefault();
    if (laneScreen(c) === 'title') {
      unlockAudioLane(c);
      callLane(c, 'enterGame', 0);
    } else if (laneScreen(c) === 'game' && !context.mg) {
      unlockAudioLane(c);
      const numericOk = event.key === '5' || event.code === 'Digit5' || event.code === 'Numpad5';
      callLane(c, 'advanceInput', numericOk ? OK_NUMERIC_NATIVE_KEY : OK_NATIVE_KEY, event);
    }
    return;
  }
  if (mapped.action === 'inventory') {
    // Native owner: room-idle opens the notebook bag; a pending choice
    // is owned by the branch above (never a legacy reference focus).
    if (laneScreen(c) === 'game' && context.idle && !context.selecting) {
      unlockAudioLane(c);
      callLane(c, 'openNativeMenu', 0, { keyboard: true }, event);
    }
    return;
  }
  if (mapped.action === 'transfer') {
    handleTransferAction(c, event, context);
    return;
  }
  // Ordinary room shortcut (GameFrame_KeyProcess -> OnMsgGameMenu):
  // notebook overview tab 1/2, never the secondary leaf directly. The
  // leaf opens only through real confirmation; choice-phase 7/9 keeps
  // the direct leaf (branch above).
  if (mapped.action === 'chars' || mapped.action === 'keywords') {
    if (laneScreen(c) === 'game' && context.idle && !context.selecting) {
      unlockAudioLane(c);
      callLane(c, 'openReferenceShortcut', mapped.action, { keyboard: true }, event);
    }
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} context
 * @returns {void}
 */
export function handleSystemAction(c, event, context) {
  const action = context.action;
  if (action === 'cancel') {
    if (laneScreen(c) === 'game' && !context.mg) callLane(c, 'escapeArming', event);
    return;
  }
  if (action === 'minimap') {
    // Native '*' lives only in the GameFrame_KeyProcess table 0x3d8b4 ->
    // 0x3da00 (ordinary room-idle owner): opening needs room idle like
    // quicksave/cursor-reset; close stays always allowed
    // (MiniMap_KeyPressed 0x566d4, handled by the modal branch above).
    if (laneScreen(c) === 'game' && !context.mg && (minimapIsOpen(c) || context.idle)) {
      callLane(c, 'toggleMinimap', { keyboard: true }, event);
    }
    return;
  }
  if (action === 'quicksave') {
    if (context.idle) callLane(c, 'saveToSlot', QUICK_SLOT, { keyboard: true }, event);
    return;
  }
  if (action === 'cursor-reset') {
    if (context.idle) callLane(c, 'resetActorAction', false, event);
    return;
  }
  if (action === 'cycle-item') {
    if (context.idle) callLane(c, 'cycleItemAction', false, event);
    return;
  }
  if (action === 'skip') handleSkipAction(c, event, context);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} context
 * @returns {void}
 */
export function dispatchGameplayAction(c, event, mapped, context) {
  if (mapped.action === 'sound') {
    callLane(c, 'toggleSoundMuted');
    return;
  }
  if (mapped.action === 'fullscreen') {
    callLane(c, 'toggleFullscreen');
    return;
  }
  if (isDirectionAction(mapped.action)) {
    handleDirectionAction(c, event, mapped, context);
    return;
  }
  if (mapped.action === 'confirm' || mapped.action === 'inventory' || mapped.action === 'transfer'
    || mapped.action === 'chars' || mapped.action === 'keywords') {
    handleRoomMenuAction(c, event, mapped, context);
    return;
  }
  handleSystemAction(c, event, { ...context, action: mapped.action });
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {void}
 */
export function handleGameplayKeyDown(c, event, mapped) {
  const state = laneState(c);
  const session = laneSession(c);
  const halt = state?.session?.halt ?? null;
  const mg = minigameOf(c);
  let snap = null;
  if (laneScreen(c) === 'game' && session && !halt && !mg) {
    try {
      snap = session.snapshot();
    } catch {
      /* expected: a replaced session may reject a snapshot */
      snap = null;
    }
  }
  const idle = Boolean(snap && lastSnapOf(c) && !snap.error && isRoomIdle(snap));
  const choiceInputState = choiceInputStateOf(c, session, snap);
  const choiceAtZero = choiceAtZeroOf(choiceInputState, snap);
  // EventMgr_KeyPressed uses type3 AND phase>0 for exclusive choice input.
  // The final phase0 frame keeps its paint owner but accepts event keys.
  const selecting = Boolean(snap && !snap.error && snap.wait === 'select' && snap.select !== null) && !choiceAtZero;
  if (handleSkipWaitKey(c, event, mapped, snap)) return;
  if (handleWaitPadKey(c, event, mapped, snap)) return;
  if (handleTitleOwnerKey(c, event, mapped)) return;
  if (handleNativeMenuOwnerKey(c, event, mapped)) return;
  const context = { session, halt, mg, snap, idle, selecting, choiceInputState, transferOpen: transferDraftOf(c) !== null };
  if (handleChoiceOwnerKey(c, event, mapped, context)) return;
  // S10-01: at choice phase 0 isSelectPopup is 0, so OK/5 return silently at 0x37920; keep '#' skip routing below.
  if (choiceAtZero && mapped.action === 'confirm') return;
  if (callLane(c, 'keyContextAllows', mapped.action, {
    transferOpen: context.transferOpen,
    selecting,
  }) !== true) return;
  dispatchGameplayAction(c, event, mapped, context);
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {void}
 */
export function handleDocumentKeyDown(c, event) {
  if (!c || !event || typeof event !== 'object') return;
  if (handlePreOwnerKey(c, event)) return;
  const mapped = resolveMappedKey(c, event);
  if (handleTerminalOwnerKey(c, event, mapped)) return;
  if (handleQuickSaveOwnerKey(c, event, mapped)) return;
  if (handleGameFrameErrorKey(c, event, mapped)) return;
  if (handleOrdinaryPopupKey(c, event)) return;
  if (!mapped) {
    handleUnmappedKey(c, event);
    return;
  }
  // ItemMenu_KeyPressed 0x4b228 and QuikSave_KeyPressed 0x5b724 have
  // no first-key latch: each delivered repeat reaches its notice rule.
  // onHandleEvent 0x5698c also delivers repeats to title/secondary owners;
  // OptionMenu_KeyPressed 0x5b31c saves/returns on every OK or CLR.
  // EventMgr_KeyPressed 0x37a2c and GMenuFrame_KeyPressed 0x3b1e4
  // alternate a pending choice and its reference notebook on held CLR.
  if (handleRepeatKey(c, event, mapped)) return;
  if (handleMinimapOwnerKey(c, event, mapped)) return;
  handleGameplayKeyDown(c, event, mapped);
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {void}
 */
export function handleDocumentKeyUp(c, event) {
  if (!c || !event || typeof event !== 'object') return;
  // Approved ROP1-B81 (S21-04): APK drops hidden key-up and retains direction; Hide now clears a held direction.
  // Hardware guard (ROP1-B81): Page Visibility does not guarantee keyup
  // delivery while hidden; chrome-frame.js owns the strict-original
  // visibilitychange synthetic clear.
  // Keep DEX 0x3cec8..0x3ced8's paused delivery gate; new movement requires a fresh visible key-down.
  if (lanePackId(c) === 1 && !pack1InputLive(c)) {
    if (rop1PatchEnabled(c, 'ROP1-B81')) rop1FirePatch(c, 'ROP1-B81', 'keyup.hiddenDeliveryGate');
    return;
  }
  trackPcShiftModifier(c, event, false);
  // MainActivity.dispatchKeyEvent (DEX 0x3d574 pc0x11..0x19 = 0x3d5a6..
  // 0x3d5b4) maps UP with toWipiKey only, with no modifier/focus test, and
  // queues event 3 (pc0x20..0x2f = 0x3d5c4..0x3d5e2). GameFrame_KeyReleased
  // (0x3cfe4) then clears the shared key slot unconditionally in the APK.
  // Approved ROP1-B69 (S18-05): retain the released raw identity so the port clears only a matching held key.
  // Unmapped letters/modifiers still have toWipiKey 0 and never reach the
  // guest; chrome keys have no key hold. DOWN-only admission guards must not
  // swallow an already-accepted release.
  const action = keyActionOf(c, event, { release: true })?.action;
  if (action === 'sound' || action === 'fullscreen') return;
  const pack1 = lanePackId(c) === 1;
  const patched = !pack1 || rop1PatchEnabled(c, 'ROP1-B69');
  if (!action && patched) {
    // S05-V01: a room key-down records the physical code; its key-up releases
    // the held key even when the modifier state changes the character so
    // keyActionFor maps it to nothing (German Shift+BracketRight: '*' on DOWN,
    // '+' on UP, both code BracketRight). Never release a different held key.
    const stored = laneSession(c)?.nativeCursorInput?.key ?? null;
    if (typeof event.code !== 'string' || event.code === ''
      || stored?.code !== event.code) return;
    if (pack1) rop1FirePatch(c, 'ROP1-B69', 'keyup.physicalCodeRelease');
  }
  // GameFrame_KeyReleased @0x3d048/0x3d064 clears the stored key even
  // before its next Process. Semantic click/BACK actions have no key hold.
  // Approved ROP1-B69 (S18-05) / ROP1-B88 (S05-01, round 8): the APK clears _iKeyCode on any key-up; the port clears only when this key-up is the held key.
  callLane(c, 'releaseNativeRoomKey', action, event);
  if (pack1 && rop1PatchEnabled(c, 'ROP1-B88')) {
    rop1FirePatch(c, 'ROP1-B88', 'keyup.releaseHeldKey', { action: action ?? null });
  }
}
