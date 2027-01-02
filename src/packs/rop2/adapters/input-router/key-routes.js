// @ts-check
/**
 * Pack-2 host input router — Keydown sub-routes: gate deferrals, save/quick-menu/minigame/game-frame/world shortcuts and hash skip.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { rop2GameFrameKeyPressed, rop2MiniGameKeyPressed } from '../../presentation/ui/key-latch.js';
import { ROP2_NOKEY, rop2NativeKeyForBrowserKey } from '../../presentation/ui/keys.js';
import { readRop2WallMs, syncRop2ScenePaintRetry } from '../state.js';
import { hasActiveRop2ScenePaintRetry } from './logical-tap.js';

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {number | null}
 */
export function rop2MiniKeyForEvent(c, event) {
  const fam = c.state.mini.active?.state?.family;
  return rop2NativeKeyForBrowserKey(event.key, { numpad: fam === 'Ana' || fam === 'Puzzle' });
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean} true when a load gate consumed (and deferred) the key
 */
export function handleRop2KeyGateDeferrals(c, event) {
  const nativeKey = rop2NativeKeyForBrowserKey(event.key, { numpad: true });
  if (nativeKey !== null && hasActiveRop2ScenePaintRetry(c)) {
    // Mapped press aimed at the retry notice: inert, never queued/latched
    // (checked before the resume/dialogue deferrals so it cannot park ahead).
    event.preventDefault();
    event.stopPropagation();
    c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:consume-scene-retry`;
    return true;
  }
  if (c.state.frame.resumeFrameActive) return deferRop2Key(c, event, nativeKey, 'defer-resume-loading');
  if (c.state.session.gameStarted && c.rop2.dialogueInputBlocked?.() === true) {
    // S21-13 / S05-09: the close-up art load still owns the frame.
    return deferRop2Key(c, event, nativeKey, 'defer-dialogue-loading');
  }
  if (c.rop2.menuLoading) return deferRop2Key(c, event, nativeKey, 'defer-menu-loading');
  // S21-25: the freshly loaded scene's paint is still pending. A minigame
  // owns its own loading gates, so the room paint gate skips its frame.
  if (c.state.session.gameStarted
    && !(c.state.mini.active || c.rop2.session?.wait === 'minigame')
    && (c.rop2.isScenePaintPending?.() === true || syncRop2ScenePaintRetry(c))) {
    return deferRop2Key(c, event, nativeKey, 'defer-loading');
  }
  return false;
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {number | null} nativeKey
 * @param {string} reason
 * @returns {boolean}
 */
export function deferRop2Key(c, event, nativeKey, reason) {
  if (nativeKey === null) return true; // toWipiKey 0: never reaches the guest
  event.preventDefault();
  event.stopPropagation();
  c.rop2DeferInput({ kind: 'key', event });
  c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:${reason}`;
  return true;
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean} true when consumed
 */
export function handleRop2SaveModalKey(c, event) {
  // [p2-F1] p2c-world-quicksave-no-modal: the world QuikSave modal swallows
  // every key until the 완료 popup acks (QuikSave_KeyPressed @ 0x45a8c).
  if (c.state.save.worldSaveStep === 0 && c.state.save.collSaveStep === 0) return false;
  // S05-01: unmapped browser keys never reach the guest (toWipiKey returns 0)
  // and must not dismiss save-complete notices.
  if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return true;
  if (!c.rop2WorldSaveModalInput()) return false;
  event.preventDefault();
  event.stopPropagation();
  c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:quicksave-modal`;
  return true;
}

/**
 * [p2-F5] F1 deferred-1: while the QuickMenu element owns the frame,
 * QuickMenu_KeyPressed @ 0x70a84 eats the keypad.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean} true when consumed
 */
export function handleRop2QuickMenuKey(c, event) {
  if (!c.state.qm.active?.open) return false;
  event.preventDefault();
  event.stopPropagation();
  const nativeKey = c.rop2QmNativeKeyForEvent(event);
  if (nativeKey === null) {
    c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:quickmenu:consume`;
    return true;
  }
  c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:quickmenu:pending`;
  void c.rop2QmKey(nativeKey)
    .then(/** @param {any} v */ (v) => { c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:${v}`; })
    .catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
  return true;
}

/**
 * op20 -> LoadFrame_setLoadWhat: the LOAD element owns the frames until the
 * loadWhat-6 callback installs MiniGame_SetElementFunc @ 0x67d40.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean} true when consumed
 */
export function handleRop2MinigameKey(c, event) {
  if (c.state.mini.active) return handleRop2ActiveMinigameKey(c, event);
  if (!c.state.session.gameStarted) return false;
  const wait = c.rop2.session.wait;
  if (wait === 'minigame') return handleRop2MinigameLoadingKey(c, event);
  if (wait === 'loader' && c.rop2.session.pendingLoader?.reason === 'minigame-exit') {
    if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return true;
    event.preventDefault();
    event.stopPropagation();
    c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:loader:null-key`;
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean}
 */
export function handleRop2MinigameLoadingKey(c, event) {
  if (c.rop2.appHidden) return true;
  if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return true;
  event.preventDefault();
  event.stopPropagation();
  if (!c.rop2.miniMounting) {
    c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:minigame-load:null-key`;
    return true;
  }
  (c.rop2.miniLoadInputs ??= []).push({
    kind: 'keydown',
    key: String(event.key),
    codeNumpad: rop2NativeKeyForBrowserKey(event.key, { numpad: true }),
    codeDigit: rop2NativeKeyForBrowserKey(event.key, { numpad: false }),
  });
  c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:defer-minigame-loading`;
  return true;
}

/**
 * S13-R2-03 / S13-R3-02: the loader keeps the keypad until the scheduled
 * callback installs MiniGame_SetElementFunc AND draws the first intro frame.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean}
 */
export function handleRop2ActiveMinigameKey(c, event) {
  if (c.state.mini.active.slices === 0 && !c.state.mini.active.firstRenderDone && c.state.session.gameStarted) {
    if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return true;
    event.preventDefault();
    event.stopPropagation();
    c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:minigame-load:null-key`;
    return true;
  }
  const mgKey = rop2MiniKeyForEvent(c, event);
  if (mgKey === null) return false;
  event.preventDefault();
  event.stopPropagation();
  // MiniGame_KeyPressed @ 0x640d4: latch only while no key is pending; the
  // next frame's KeyProc consumes it.
  const latched = rop2MiniGameKeyPressed(c.state.input.keyLatch, mgKey);
  c.canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:minigame${latched ? '' : ':latch-busy'}`;
  return true;
}

/**
 * The GameFrame element (room idle): GameFrame_KeyPressed @ 0x43430 latches
 * `_iKeyCode` only while it is empty.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {number} nativeKey
 * @param {string | null} mapped
 * @returns {boolean} true when the frame owned the key
 */
export function handleRop2GameFrameKeydown(c, event, nativeKey, mapped) {
  if (!c.state.session.gameStarted || c.state.mini.active) return false;
  let gfSnap = null;
  try { gfSnap = c.rop2.session.snapshot(); } catch { gfSnap = null; }
  if (!c.rop2GameFrameOwnsKeys(gfSnap)) return false;
  if (c.state.input.keyLatch.code !== ROP2_NOKEY) {
    event.preventDefault();
    event.stopPropagation();
    c.canvas.dataset.rop2SoftkeyTap = `key:${mapped}:latch-busy`;
    return true;
  }
  rop2GameFrameKeyPressed(c.state.input.keyLatch, nativeKey, readRop2WallMs(c), readRop2WallMs(c));
  if (mapped === 'up' || mapped === 'down' || mapped === 'left' || mapped === 'right') {
    // Cursor_moveAndCheck runs from the pump's GameFrame_KeyProc on every
    // idle frame while the key is held (rop2GameFrameKeyProcFrame).
    event.preventDefault();
    event.stopPropagation();
    c.canvas.dataset.rop2SoftkeyTap = `key:${mapped}:world:latched`;
    return true;
  }
  // CLR / '0' / '1' / '3' / '*' / '7' / '9' / OK / '#': the KeyProc arm runs
  // on the NEXT GameFrame and waits there while the camera/banner gate is
  // shut (@ 0x44d84), until the gate opens or KeyReleased drops it.
  event.preventDefault();
  event.stopPropagation();
  c.canvas.dataset.rop2SoftkeyTap = `key:${mapped ?? event.key}:world:latched`;
  return true;
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {string} key
 * @param {string | null} mapped
 * @returns {boolean} true when consumed
 */
export function handleRop2WorldShortcutKeydown(c, event, key, mapped) {
  if (!c.state.session.gameStarted || c.state.mini.active) return false;
  if (key === '0') return handleRop2QuikSaveKey(c, event);
  if (key === '7' || key === '9') return handleRop2ShortMenuKey(c, event, key);
  if (key === '1' || key === '3' || key === '*') return handleRop2IdleCommandKey(c, event, key, mapped);
  return false;
}

/**
 * World QuikSave(0) by KEY: GameFrame_KeyProc table[0x40] @ 0x44e9c reaches
 * QuikSave_OnMsgOpen(0) @ 0x44f7c on a room-idle GameFrame only.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {boolean}
 */
export function handleRop2QuikSaveKey(c, event) {
  let idleSnap = null;
  try { idleSnap = c.rop2.session.snapshot(); } catch { idleSnap = null; }
  if (!idleSnap || idleSnap.error || idleSnap.wait !== null) return false;
  event.preventDefault();
  const qv = c.rop2WorldQuikSave();
  c.canvas.dataset.rop2SoftkeyTap = `key:0:${qv}`;
  return true;
}

/**
 * '7' / '9' short menus: GameFrame_KeyProc @ 0x44eb8/@ 0x44ec0 at a room-idle
 * frame, EventMgr_KeyPressed @ 0x3d310-0x3d348 over a select popup.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {string} key
 * @returns {boolean}
 */
export function handleRop2ShortMenuKey(c, event, key) {
  let shortSnap = null;
  try { shortSnap = c.rop2.session.snapshot(); } catch { shortSnap = null; }
  const idleOk = shortSnap && !shortSnap.error && shortSnap.wait === null && c.rop2WorldInputOpenAtIdle();
  const selectOk = shortSnap && !shortSnap.error && shortSnap.wait === 'select' && shortSnap.skipping !== true;
  if (!idleOk && !selectOk) return false;
  event.preventDefault();
  event.stopPropagation();
  c.canvas.dataset.rop2SoftkeyTap = `key:${key}:short-menu-pending`;
  void c.openRoP2ShortMenu(key)
    .then(/** @param {any} v */ (v) => { c.canvas.dataset.rop2SoftkeyTap = `key:${key}:${v}`; })
    .catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
  return true;
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {string} key
 * @param {string | null} mapped
 * @returns {boolean}
 */
export function handleRop2IdleCommandKey(c, event, key, mapped) {
  let idleSnap = null;
  try { idleSnap = c.rop2.session.snapshot(); } catch { idleSnap = null; }
  if (!idleSnap || idleSnap.error || idleSnap.wait !== null || !c.rop2WorldInputOpenAtIdle()) return false;
  if (key === '*') {
    // p2c-situ-zone-never-armed: the '*' key arm, same situOn gate as the
    // touch zone; runs checkAndDoEvent(-1, 11) when armed.
    event.preventDefault();
    event.stopPropagation();
    c.canvas.dataset.rop2SoftkeyTap = `key:*:${c.rop2SituOn() ? 'world:situ-pending' : 'consume-situ-off'}`;
    void c.rop2IdleSituEvent()
      .then(/** @param {any} v */ (v) => { c.canvas.dataset.rop2SoftkeyTap = `key:*:${v}`; })
      .catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
    return true;
  }
  const idleVerdict = readRop2IdleCommandVerdict(c, key);
  if (idleVerdict === null) return false;
  event.preventDefault();
  event.stopPropagation();
  c.canvas.dataset.rop2SoftkeyTap = `key:${mapped ?? key}:${idleVerdict}`;
  return true;
}

/**
 * @param {any} c
 * @param {string} key
 * @returns {any}
 */
export function readRop2IdleCommandVerdict(c, key) {
  try {
    if (key === '1') return c.rop2IdleCursorReset();
    return c.rop2OpenQuickMenu();
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
    return null;
  }
}

/**
 * EventMgr_KeyPressed '#' (@ 0x3d378): over an acquisition popup it closes it,
 * on any other event wait it raises the movie skip ([em+0x17] := 1 @ 0x3d398).
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {string} intent
 * @returns {boolean}
 */
export function handleRop2HashKey(c, event, intent) {
  if (intent !== '#' || !c.state.session.gameStarted || c.state.mini.active) return false;
  let hashSnap = null;
  try { hashSnap = c.rop2.session.snapshot(); } catch { hashSnap = null; }
  if (!hashSnap || hashSnap.error || hashSnap.skipping === true) return false;
  // EventMgr_closeEvtPopup @ 0x39780 retires the descriptor at key time, so a
  // second '#' before the next Process/Render finds isNtPopup false.
  const livePopup = hashSnap.wait === 'popup'
    && (hashSnap.popup != null || (c.rop2.session?.gamePack?.id ?? 0) !== 2);
  if (livePopup) {
    event.preventDefault();
    event.stopPropagation();
    c.canvas.dataset.rop2SoftkeyTap = `key:#:${c.state.session.host.acquisition.handleKey('#') ?? 'none'}`;
    return true;
  }
  if (!isRop2HashSkippable(c, hashSnap)) return false;
  event.preventDefault();
  event.stopPropagation();
  c.canvas.dataset.rop2SoftkeyTap = 'key:#:skip-pending';
  void c.rop2MovieSkipArm(hashSnap)
    .then(/** @param {any} v */ (v) => { c.canvas.dataset.rop2SoftkeyTap = `key:#:${v}`; })
    .catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
  return true;
}

/**
 * S17-R3-02: Game-over ids 3..9 are the exception — freeGameOver's rewind arm
 * installs MainFrame_NullKey @ 0x5b888, so '#' leaves the event skip clear.
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
export function isRop2HashSkippable(c, snap) {
  const eventOwns = snap.wait !== null || (snap.queue?.length ?? 0) > 0;
  if (!eventOwns) return false;
  const gameoverRetired = snap.wait === 'gameover' ? c.state.session.host?.gameover?.status?.() ?? null : null;
  const gameoverLoadFrame = Number.isInteger(gameoverRetired?.endingId)
    && gameoverRetired.endingId >= 3 && gameoverRetired.endingId <= 9;
  const terminalInputRetired = snap.wait === 'credits'
    ? c.state.session.host?.credits?.status?.()?.inputRetired === true
    : (gameoverRetired !== null ? gameoverRetired.inputRetired === true && !gameoverLoadFrame : false);
  const blocked = ['select', 'minigame', 'gameover', 'credits'].includes(snap.wait);
  return !blocked || terminalInputRetired;
}
