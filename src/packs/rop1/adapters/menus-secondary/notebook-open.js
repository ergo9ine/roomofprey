// @ts-check
/**
 * Minimap toggle and notebook action/open ownership.
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  rop1WallNow,
} from '../state.js';
import {
  isUnconfirmedChoiceSnapshot,
  shortMenuLeafFor,
} from '../../domain/native-choice-state.js';
import {
  isRoomIdle,
} from '../../application/player-actions.js';
import {
  GameHaltError,
} from '../../application/vm.js';
import {
  menuQueueEntryValid,
} from '../../presentation/ui/native-menu.js';
import {
  stateOf,
  patchOn,
  firePatch,
  sessionOf,
  secondaryBucket,
  requestOf,
  menuBucket,
  timersBucket,
  nativeMenuOf,
  notifyLane,
  minimapOf,
  unlockAudioLane,
  screenOf,
  syncChromeLane,
  MENU_ACTION_ALLOW,
  nativeTitleReturnOwnsInputLane,
  packIdOf,
  paintOwnerOf,
  frameLoopOf,
  MENU_CADENCE_MS,
  requestMenuPaintLane,
  playtimeNow,
} from './shared.js';
import {
  minimapToggleDecision,
} from './pure-decisions.js';
import {
  resetOverviewPresentation,
  openSecondary,
} from './leaf-lifecycle.js';

// ---------------------------------------------------------------------------
// Minimap toggle
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @param {any} session
 * @returns {{ selecting: boolean, idle: boolean }}
 */
function minimapContext(c, session) {
  try {
    const snap = session && !stateOf(c)?.session?.halt ? session.snapshot() : null;
    return {
      selecting: Boolean(snap && !snap.error && snap.wait === 'select' && snap.select !== null),
      idle: Boolean(snap && snap.error == null && isRoomIdle(snap)),
    };
  } catch {
    /* expected: a halted session rejects snapshot reads */
    return { selecting: false, idle: false };
  }
}

/**
 * Queue one menu cursor key with the B88 native/patched slot rule.
 * Patched replaces the stored key; strict-original keeps the first key.
 * @param {any} c
 * @param {any} input
 * @param {any} key
 * @param {string} site
 * @param {number} nativeKey
 * @returns {boolean}
 */
function queueMenuCursorKey(c, input, key, site, nativeKey) {
  if (!input?.queueKey) return false;
  const patched = patchOn(c, 'ROP1-B88');
  const replaced = input.key !== null;
  if (!patched && replaced) return false;
  if (!input.queueKey(key)) return false;
  if (patched && replaced) firePatch(c, 'ROP1-B88', site, { nativeKey });
  return true;
}

/**
 * Queue the deferred Pack-1 MiniMap key at the room-idle boundary.
 * @param {any} c
 * @param {boolean} keyboard
 * @param {any} keyIdentity
 * @returns {boolean}
 */
function queueMinimapOpen(c, keyboard, keyIdentity) {
  const session = sessionOf(c);
  const snap = session.snapshot();
  if (stateOf(c).session.paused || stateOf(c).session.halt || secondaryBucket(c).secondary !== null
    || !c?.gate?.isCurrent(requestOf(c))) return false;
  // Approved ROP1-B88 (S05-01, round 8): the APK keeps the first stored key (GameFrame_KeyPressed 0x3dc70..0x3dc80); the port replaces it with '*'.
  // GameFrame_KeyPressed retains '*'; KeyProcess opens MiniMap only on
  // the next scheduled Process, after the global frame has advanced.
  const owner = c?.api?.currentNativeCursorOwner?.(true);
  if (!queueMenuCursorKey(c, owner?.input, { kind: 'menu', nativeKey: 42, startedAt: rop1WallNow(c), ...keyIdentity }, 'toggleMinimap.nativeKey', 42)) return false;
  stateOf(c).quicksave.pendingNativeQuickSave = null;
  menuBucket(c).pendingNativeMenuOpen = {
    session, request: requestOf(c), timer: timersBucket(c).timerRun, mapId: snap.mapId, kind: 'minimap', keyboard,
  };
  return true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function minimapEntryBlocked(c) {
  if (c?.api?.terminalOwnsCanvas?.() || c?.api?.quickSaveOwnsInput?.()) return true;
  // The notebook owns input exclusively; it never stacks under the minimap.
  if (nativeMenuOf(c)?.isOpen()) {
    notifyLane(c, '수첩 메뉴를 먼저 닫으세요.');
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function minimapDecisionFor(c) {
  // Current-session context, read-only: transferDraft plus a live selecting
  // snapshot plus room-idle (the GameFrame-only '*' owner).
  const context = minimapContext(c, sessionOf(c));
  return minimapToggleDecision({
    inGame: true,
    hasMg: false,
    minimapOpen: false,
    transferOpen: menuBucket(c).transferDraft !== null,
    selecting: context.selecting,
    idle: context.idle,
  }, c?.api?.keyContextAllows);
}

/** Toggle the minimap modal (legal gameplay context only).
 * @param {any} c
 * @param {{ keyboard?: boolean }} [options]
 * @param {any} [keyEvent]
 * @returns {void}
 */
export function toggleMinimap(c, { keyboard = false } = {}, keyEvent = null) {
  const keyIdentity = keyEvent && typeof keyEvent === 'object'
    ? { code: keyEvent.code, keyChar: keyEvent.key } : null;
  if (minimapEntryBlocked(c)) return;
  const minimap = minimapOf(c);
  // Close always allowed (same decision as the key path's minimapOpen gate).
  if (minimap?.isOpen()) {
    unlockAudioLane(c);
    minimap.toggle();
    return;
  }
  if (screenOf(c) !== 'game' || stateOf(c)?.minigame?.mg) return;
  if (!minimapDecisionFor(c)) return;
  unlockAudioLane(c);
  if (sessionOf(c)?.gamePack?.id === 1) {
    queueMinimapOpen(c, keyboard, keyIdentity);
    return;
  }
  minimap?.toggle();
}

// ---------------------------------------------------------------------------
// Notebook action runner and open/close ownership
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @param {any} error
 * @param {number} token
 * @param {string} [label]
 * @returns {void}
 */
export function handleActionError(c, error, token, label = '작업') {
  if (error?.isHaltBoundary === true || error instanceof GameHaltError) {
    c?.api?.pauseWithBoundary?.(error, token);
    return;
  }
  notifyLane(c, `${label} 실패: ${error.message}`);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
}

/**
 * @param {any} c
 * @param {string} label
 * @returns {boolean}
 */
function modalOwnerBlocksAction(c, label) {
  if (stateOf(c).minigame?.mg) {
    notifyLane(c, '미니게임 중에는 메뉴를 사용할 수 없습니다.');
    return true;
  }
  if (minimapOf(c)?.isOpen()) {
    notifyLane(c, '미니맵을 먼저 닫으세요.');
    return true;
  }
  if (nativeMenuOf(c)?.isOpen() && !MENU_ACTION_ALLOW.has(label)) {
    notifyLane(c, '수첩 메뉴를 먼저 닫으세요.');
    return true;
  }
  if (stateOf(c).session.paused) {
    notifyLane(c, '일시정지 중입니다.');
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @param {string} label
 * @returns {boolean}
 */
function runActionBlocked(c, label) {
  if (screenOf(c) !== 'game' || !sessionOf(c) || stateOf(c).session.halt) return true;
  if (nativeTitleReturnOwnsInputLane(c)) return true;
  // Terminal ingress (owner-held OR typed pending before preflight, OR a
  // retained paint retry) owns generic input: only the deferred typed
  // completions ('gameover'/'menu', validated by their drains after a real
  // final paint) may run. Global paint/input serialization below is kept.
  const terminalHeld = Boolean(c?.api?.terminalOwnsCanvas?.() || c?.api?.hasTypedTerminalPending?.());
  if (terminalHeld && label !== 'gameover' && label !== 'menu') return true;
  if (c?.api?.quickSaveOwnsInput?.()) return true;
  return modalOwnerBlocksAction(c, label);
}

/**
 * @param {any} c
 * @param {string} label
 * @param {(token: number) => void} thunk
 * @param {{ immediateMenu?: boolean, menuOwned?: boolean }} opts
 * @returns {void}
 */
function queueRunAction(c, label, thunk, opts) {
  const entry = /** @type {any} */ ({ label, thunk });
  if (opts.menuOwned === true) {
    const snap = nativeMenuOf(c).snapshot();
    entry.menuOwned = true;
    entry.session = sessionOf(c);
    entry.epoch = snap.epoch;
    entry.rev = snap.rev;
  }
  stateOf(c).input.pendingActions.push(entry);
}

/**
 * @param {any} c
 * @param {string} label
 * @param {(token: number) => void} thunk
 * @param {{ immediateMenu?: boolean, menuOwned?: boolean }} [opts]
 * @returns {void}
 */
export function runAction(c, label, thunk, opts = {}) {
  if (packIdOf(c) === 1 && c?.api?.pack1InputLive && c.api.pack1InputLive() !== true) return;
  if (runActionBlocked(c, label)) return;
  if (paintOwnerOf(c)?.busy?.() && opts.immediateMenu !== true) {
    queueRunAction(c, label, thunk, opts);
    return;
  }
  const token = requestOf(c);
  try {
    thunk(token);
  } catch (error) {
    handleActionError(c, error, token, label);
  }
}

/**
 * Queued-thunk ownership check for the paint-gate drain.
 * @param {any} c
 * @param {any} entry
 * @returns {any}
 */
export function takeOwnedAction(c, entry) {
  if (nativeTitleReturnOwnsInputLane(c)) return null;
  const snap = nativeMenuOf(c).snapshot();
  if (!menuQueueEntryValid(entry, sessionOf(c), snap.epoch, snap.rev)) return null;
  return entry;
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {{ ok: boolean, refMode: boolean, message?: string }}
 */
function notebookOpenMode(c, snap) {
  if (isRoomIdle(snap)) {
    // GameFrame_KeyPressed 0x3dc8c accepts during camera scrolling.
    // KeyProcess 0x3d7ac..0x3d7b4 defers the stored key until it ends.
    return { ok: true, refMode: false };
  }
  if (!isUnconfirmedChoiceSnapshot(snap)) return { ok: false, refMode: false, message: '지금은 수첩을 열 수 없습니다.' };
  // Narrow phase-9 extension: only the specific unconfirmed live select
  // owner may open the restricted reference notebook.
  const owner = c?.api?.syncChoiceOwner?.();
  if (!owner || owner.session !== sessionOf(c) || owner.id !== snap.select.id) {
    return { ok: false, refMode: false, message: '지금은 수첩을 열 수 없습니다.' };
  }
  return { ok: true, refMode: true };
}

/**
 * @param {any} c
 * @param {number} tab
 * @returns {number}
 */
function menuNativeKeyFor(c, tab) {
  // Approved ROP1-B88 (S05-01, round 8): the APK keeps the first stored key (GameFrame_KeyPressed 0x3dc70..0x3dc80); the port replaces it with this menu key.
  // GameFrame_KeyPressed @0x3dc8c only stores the key. The scheduled
  // GameFrame_Process resumes first, then KeyProcess @0x3d8f8 pauses
  // and opens the menu. Never charge/compensate a synthetic input delay.
  return tab === 1 ? 55 : tab === 2 ? 57 : -16;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {number} tab
 * @param {any} snap
 * @param {number} nativeKey
 * @returns {boolean}
 */
function pendingMenuOwnerMatches(c, owner, tab, snap, nativeKey) {
  if (owner?.session !== sessionOf(c) || owner.request !== requestOf(c)) return false;
  if (owner.timer !== timersBucket(c).timerRun || owner.mapId !== snap.mapId) return false;
  if (owner.tab !== tab || owner.kind != null) return false;
  const held = sessionOf(c).nativeCursorInput?.key;
  return held?.kind === 'menu' && held.nativeKey === nativeKey;
}

/**
 * Queue the deferred Pack-1 notebook key at the room-idle boundary.
 * @param {any} c
 * @param {number} tab
 * @param {boolean} keyboard
 * @param {any} keyIdentity
 * @param {any} snap
 * @returns {boolean}
 */
function queueNativeMenuOpen(c, tab, keyboard, keyIdentity, snap) {
  if (stateOf(c).session.paused || secondaryBucket(c).secondary !== null || !c?.gate?.isCurrent(requestOf(c))) return false;
  const nativeKey = menuNativeKeyFor(c, tab);
  if (pendingMenuOwnerMatches(c, menuBucket(c).pendingNativeMenuOpen, tab, snap, nativeKey)) return true;
  const cursor = c?.api?.currentNativeCursorOwner?.(true);
  if (!queueMenuCursorKey(c, cursor?.input, { kind: 'menu', nativeKey, startedAt: rop1WallNow(c), ...keyIdentity }, 'openNativeMenu.nativeKey', nativeKey)) return false;
  stateOf(c).quicksave.pendingNativeQuickSave = null;
  menuBucket(c).pendingNativeMenuOpen = {
    session: sessionOf(c), request: requestOf(c), timer: timersBucket(c).timerRun, mapId: snap.mapId, tab, keyboard,
  };
  return true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function notebookOpenBlocked(c) {
  if (screenOf(c) !== 'game' || !sessionOf(c) || stateOf(c).session.halt || stateOf(c).minigame?.mg) return true;
  if (c?.api?.quickSaveOwnsInput?.()) return true;
  if (!minimapOf(c)?.isOpen()) return false;
  // S06-sweep: no frame text for an ignored input while the minimap owns it; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (sessionOf(c)?.gamePack?.id !== 1) notifyLane(c, '미니맵을 먼저 닫으세요.');
  return true;
}

/**
 * Open the modal notebook (room-idle only; never over choice/popup/minigame).
 * @param {any} c
 * @param {number} [tab]
 * @param {{ keyboard?: boolean }} [options]
 * @param {any} [keyEvent]
 * @returns {boolean}
 */
export function openNativeMenu(c, tab = 0, { keyboard = false } = {}, keyEvent = null) {
  const keyIdentity = keyEvent && typeof keyEvent === 'object'
    ? { code: keyEvent.code, keyChar: keyEvent.key } : null;
  if (notebookOpenBlocked(c)) return false;
  if (nativeMenuOf(c)?.isOpen()) return true;
  let snap;
  try {
    snap = sessionOf(c).snapshot();
  } catch {
    /* expected: a halted session rejects snapshot reads */
    return false;
  }
  const mode = notebookOpenMode(c, snap);
  if (!mode.ok) {
    if (mode.message) notifyLane(c, mode.message);
    return false;
  }
  if (sessionOf(c)?.gamePack?.id === 1 && !mode.refMode) {
    return queueNativeMenuOpen(c, tab, keyboard, keyIdentity, snap);
  }
  return commitNativeMenuOpen(c, tab, mode.refMode);
}

/**
 * Commit an admitted input at its owner boundary (Process or live choice).
 * @param {any} c
 * @param {number} tab
 * @param {boolean} refMode
 * @param {boolean} [paint]
 * @returns {boolean}
 */
export function commitNativeMenuOpen(c, tab, refMode, paint = true) {
  const loop = frameLoopOf(c);
  if (sessionOf(c)?.gamePack?.id === 1 && loop?.nativeTimer) {
    loop.nativeTimer.period = MENU_CADENCE_MS; // GMenuFrame_Initialize 0x3b260
  }
  const menu = menuBucket(c);
  menu.pendingOverviewMenuPoint = null;
  menu.pendingItemMenuPoint = null;
  menu.pendingCharSelPoint = null;
  if (stateOf(c).choice?.choiceOwner) stateOf(c).choice.choiceOwner.pendingPoint = null;
  // ElementPointXY resets the raw touch slot; Cursor's OK latch survives.
  if (sessionOf(c)?.nativeCursorInput) sessionOf(c).nativeCursorInput.point = null;
  // Capture the running state BEFORE pausing: the paused timer/playtime
  // resume with the preserved remaining duration on ordinary return.
  const wasRunning = timersBucket(c).timerRun.running;
  c?.api?.pauseTimer?.();
  if (patchOn(c, 'ROP1-B233')) bankChoiceNotebookPlaytime(c, refMode);
  menu.menuRepaintWanted = null;
  // Original GMenuFrame_OnMsgGameMenu -> GMenuFrame_Initialize on every
  // notebook entry: Char_init(1,0), KW_init(0), Option_init, KW_initTemp.
  resetOverviewPresentation(c);
  nativeMenuOf(c).open(tab, { timerRunning: wasRunning, choiceRef: refMode });
  // The entry Process already owns the first menu paint. Start its 50ms
  // cadence here, not on the following RAF (which would lose that paint).
  if (sessionOf(c)?.gamePack?.id === 1) timersBucket(c).lastMenuTick = c?.api?.gameTouchClock?.() ?? rop1WallNow(c);
  nativeMenuOf(c).syncExternal({ mergeFirst: menu.armedCombineSlot, transferOpen: menu.transferDraft !== null });
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  if (paint) requestMenuPaintLane(c, requestOf(c));
  return true;
}

/**
 * Bank and pause playtime for a choice-reference notebook open (B233).
 * @param {any} c
 * @param {boolean} refMode
 * @returns {void}
 */
function bankChoiceNotebookPlaytime(c, refMode) {
  // Approved ROP1-B233 (S18-V02): a choice-reference notebook pauses the
  // play-time clock on open; this records that this menu owned the pause so a
  // pause inherited from elsewhere stays in force when the menu closes.
  // Approved ROP1-B233 (S18-V02): the APK EventMgr choice path opens the same
  // GMenuFrame from an unconfirmed choice without GameFrame_PlaytimePause(1)
  // (EventMgr_KeyPressed 0x37a04..0x37a34 -> GMenuFrame_OnMsgGameMenu 0x3b2b8
  // or GMenuFrame_OpenShortMenu 0x3b26c), while GameFrame_KeyProcess pauses at
  // 0x3d900 before the room notebook. The corrected port treats the choice
  // notebook and the 7 / 9 short menus like the room notebook: bank the
  // running span and pause the clock (closeNativeMenu restarts it on return).
  // A pause already in force at open stays in force afterwards.
  const timers = timersBucket(c);
  if (typeof timers.playtimeMs !== 'number') return;
  const wasPaused = timers.retainedNativePlaytimePaused === true;
  const wall = playtimeNow(c);
  if (!wasPaused && typeof timers.lastPlaytimeTick === 'number' && timers.lastPlaytimeTick) {
    timers.playtimeMs += Math.max(0, wall - timers.lastPlaytimeTick);
  }
  timers.lastPlaytimeTick = wall;
  if (!wasPaused) timers.retainedNativePlaytimePaused = true;
  // Only a pause this menu installed is restarted at its close; the room
  // notebook keeps the native GameFrame_Process resume path instead.
  timers.retainedNativeChoiceRefPlaytime = !wasPaused && refMode === true;
  firePatch(c, 'ROP1-B233', 'commitNativeMenuOpen.playtimePause', { refMode });
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function referenceShortcutBlocked(c) {
  if (screenOf(c) !== 'game' || !sessionOf(c) || stateOf(c).session.halt || stateOf(c).minigame?.mg) return true;
  if (c?.api?.quickSaveOwnsInput?.()) return true;
  if (minimapOf(c)?.isOpen() || nativeMenuOf(c)?.isOpen() || stateOf(c).session.paused) return true;
  return false;
}

/**
 * Reference shortcut entry, split by caller context (ordinary vs pending-choice).
 * @param {any} c
 * @param {string} action
 * @param {{ keyboard?: boolean }} [options]
 * @param {any} [keyEvent]
 * @returns {boolean}
 */
export function openReferenceShortcut(c, action, { keyboard = false } = {}, keyEvent = null) {
  const kind = shortMenuLeafFor(action);
  if (kind === null) return false;
  if (referenceShortcutBlocked(c)) return false;
  let snap;
  try {
    snap = sessionOf(c).snapshot();
  } catch {
    /* expected: a halted session rejects snapshot reads */
    return false;
  }
  const ref = isUnconfirmedChoiceSnapshot(snap);
  if (!isRoomIdle(snap) && !ref) return false;
  if (!ref) {
    // Ordinary idle: overview tab 1/2 only (no openSecondary).
    return openNativeMenu(c, kind === 'char' ? 1 : 2, { keyboard }, keyEvent);
  }
  if (!openNativeMenu(c, kind === 'char' ? 1 : 2)) return false;
  // Pending-choice shortcut (OpenShortMenu): the char entry has no count
  // guard, so a zero-character choice mounts the empty leaf. Pack 1 only
  // (openSecondary enforces the pack gate); other packs keep refusing.
  return openSecondary(c, kind, {
    phase: 'ingame',
    returnTo: { type: 'overview' },
    allowEmptyCharList: kind === 'char',
  });
}
