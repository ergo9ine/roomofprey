// @ts-check
/**
 * Pack-2 host input router — Surface/pre-game/terminal/event key verdicts plus keydown/keyup/blur/notebook-click owners.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { isEditableKeyTarget } from '../../../../runtime/shell.js';
import { ROP2_NOKEY, rop2KeyIntent, rop2NativeKeyForBrowserKey } from '../../presentation/ui/keys.js';
import { closeRoP2Notebook, openRoP2Notebook } from '../inspect-console.js';
import { shouldSkipKeyReleaseOnBlur } from '../state.js';
import { mapRop2DialogueTapVerdict } from './dialogue.js';
import {
  handleRop2KeyGateDeferrals,
  handleRop2SaveModalKey,
  handleRop2QuickMenuKey,
  handleRop2MinigameKey,
  handleRop2GameFrameKeydown,
  handleRop2WorldShortcutKeydown,
  handleRop2HashKey,
} from './key-routes.js';

/**
 * The non-GameFrame owner surfaces (title/menu/terminal/select/popup/dialogue).
 * @param {any} c
 * @param {any} snap
 * @param {string | null} mapped
 * @param {string | null} intent
 * @returns {string | null}
 */
export function readRop2SurfaceKeyVerdict(c, snap, mapped, intent) {
  if (!c.state.session.gameStarted) return readRop2PreGameKeyVerdict(c, mapped, intent);
  if (snap.wait === 'gameover') return readRop2GameOverKeyVerdict(c, mapped, intent);
  if (snap.wait === 'credits') return readRop2CreditsKeyVerdict(c, mapped, intent);
  if (snap.wait === 'select') return mapped ? c.state.session.host.select.handleKey(mapped) : null;
  if (snap.wait === 'popup') return readRop2PopupKeyVerdict(c, mapped);
  return readRop2EventKeyVerdict(c, snap, mapped);
}

/**
 * @param {any} c
 * @param {string | null} mapped
 * @param {string | null} intent
 * @returns {any}
 */
export function readRop2PreGameKeyVerdict(c, mapped, intent) {
  if (c.state.session.host?.pendingLoadWhat3 || c.state.session.host?.pendingLoadWhat5) {
    // S07-04 / S08-V02: LoadFrame_SetElementFunc @ 0x5b53c -> MainFrame_NullKey.
    return 'none';
  }
  // While the Collection hub is mounted it owns the pre-game keys (CLR closes
  // it); the title-side OptMenu owns them while IT is mounted; otherwise the
  // title adapter owns them — Title_KeyPressed @ 0x385e4 never reads the code.
  // NetMenu_KeyPressed state 4/6 accepts the literal ASCII '1' (0x31) as OK.
  const optionsKey = mapped ?? (c.state.menu.optOverlay?.netmanage ? intent : null);
  if (c.state.menu.optOverlay) return optionsKey ? c.rop2TitleOptionsKey(optionsKey) : null;
  if (c.state.session.collectionHub.status().mounted) {
    return (mapped || intent === '0') ? c.state.session.collectionHub.handleKey(mapped ?? intent) : null;
  }
  return c.state.session.host.title.handleKey(mapped ?? intent);
}

/**
 * @param {any} c
 * @param {string | null} mapped
 * @param {string | null} intent
 * @returns {any}
 */
export function readRop2GameOverKeyVerdict(c, mapped, intent) {
  // QuikSave_KeyPressed @ 0x45a8c takes ANY key.
  c.ensureRop2GameOverMount();
  return c.state.session.host.gameover.handleKey(mapped ?? intent);
}

/**
 * @param {any} c
 * @param {string | null} mapped
 * @param {string | null} intent
 * @returns {any}
 */
export function readRop2CreditsKeyVerdict(c, mapped, intent) {
  // EventMgr_keyStaff @ 0x395e8 takes ANY key.
  c.ensureRop2CreditsMount();
  return c.state.session.host.credits.handleKey(mapped ?? intent);
}

/**
 * EventMgr_KeyPressed over an acquisition popup: OK/'5' and '#' close it; CLR
 * and the arrows fall out of the table (@ 0x3d37c) — inert.
 * @param {any} c
 * @param {string | null} mapped
 * @returns {any}
 */
export function readRop2PopupKeyVerdict(c, mapped) {
  if (mapped === 'OK') return c.state.session.host.acquisition.handleKey(mapped);
  return 'consume-popup';
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {string | null} mapped
 * @returns {any}
 */
export function readRop2EventKeyVerdict(c, snap, mapped) {
  if (mapped === 'OK' && snap.skipping !== true && snap.wait === 'dialogue') {
    // EventMgr_KeyPressed @ 0x3d368/@ 0x3d3e0: OK on a talk state goes to
    // EventMgr_keyPressedInTextBox — the same arm the tap posts.
    const verdict = mapRop2DialogueTapVerdict(c.rop2AdvanceDialogueTap());
    void c.rop2RepaintAfterTap().catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
    return verdict;
  }
  if (mapped === 'OK' && snap.skipping !== true
    && snap.dialogue?.fromSelect === true && snap.dialogue?.closed !== true) {
    const verdict = mapRop2DialogueTapVerdict(c.rop2.keyRetainedSelectBox?.({ afterProcess: false }));
    void c.rop2RepaintAfterTap().catch(/** @param {any} error */ (error) => { c.canvas.dataset.rop2HostError = String(error?.message ?? error); });
    return verdict;
  }
  if (mapped !== 'OK' || snap.skipping === true || snap.wait !== 'delay') return null;
  c.rop2.session.cutDelay(); // EventMgr_KeyPressed @ 0x3d3f8-0x3d410
  return 'cut-delay';
}

/**
 * The main capture-phase keydown owner.
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {void}
 */
export function handleRop2Keydown(c, event) {
  // v6 lambda188 (@ 0x3cea8) drops key DOWN/UP while a pause is requested:
  // hidden keys never gesture, unlock, or dispatch.
  if (!c.rop2InputLive()) return;
  // keydown unlocks autoplay too (sweep-audio D-F).
  try { c.state.session.host.audio.noteGesture(); } catch { /* expected: autoplay retry is best-effort */ }
  if (c.state.menu.keyConsumed) {
    // F9c: the menu owner above already took this exact keypress into a
    // handoff (quit-yes -> loadWhat 5 -> title mount).
    c.state.menu.keyConsumed = false;
    return;
  }
  if (!c.gate.isCurrent(c.token)) return;
  if (c.state.menu.active.isOpen()) return; // the native game menu key owner above
  if (isEditableKeyTarget(event.target)) return;
  if (handleRop2KeyGateDeferrals(c, event)) return;
  if (handleRop2SaveModalKey(c, event)) return;
  if (handleRop2QuickMenuKey(c, event)) return;
  if (handleRop2MinigameKey(c, event)) return;
  const nativeKey = rop2NativeKeyForBrowserKey(event.key, { numpad: true });
  if (nativeKey === null) return;
  const intent = rop2KeyIntent(nativeKey);
  const mapped = intent === 'up' || intent === 'down' || intent === 'left' || intent === 'right'
    || intent === 'OK' || intent === 'CLR' ? intent : null;
  if (handleRop2GameFrameKeydown(c, event, nativeKey, mapped)) return;
  if (handleRop2WorldShortcutKeydown(c, event, event.key, mapped)) return;
  if (handleRop2HashKey(c, event, /** @type {any} */ (intent))) return;
  finishRop2SurfaceKeydown(c, event, mapped, intent);
}

/**
 * @param {any} c
 * @param {KeyboardEvent} event
 * @param {string | null} mapped
 * @param {string | null} intent
 * @returns {void}
 */
export function finishRop2SurfaceKeydown(c, event, mapped, intent) {
  let snap;
  try { snap = c.rop2.session.snapshot(); } catch { return; }
  if (snap.error) return;
  let verdict = null;
  try {
    verdict = readRop2SurfaceKeyVerdict(c, snap, mapped, intent);
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
    c.rop2Status?.(`검은방 2 — 키 입력 처리 실패: ${String(error?.message ?? error)}`);
    return;
  }
  if (verdict === null) return;
  event.preventDefault();
  event.stopPropagation();
  c.canvas.dataset.rop2SoftkeyTap = `key:${mapped}:${verdict}`;
}

/**
 * Phone-key RELEASE (MainActivity.dispatchKeyEvent ACTION_UP -> NativeBridge
 * .key(3, …) -> onHandleEvent @ 0x2e664 -> MainFrame_KeyReleased @ 0x5b85c).
 * @param {any} c
 * @param {KeyboardEvent} event
 * @returns {void}
 */
export function handleRop2Keyup(c, event) {
  if (!c.gate.isCurrent(c.token)) return;
  // v6 lambda188 (@ 0x3cea8): a hidden key UP is dropped, never delivered.
  // ORIGINAL-BUG P2-S21-V01: the latch is retained across the hide.
  if (!c.rop2InputLive()) return;
  if (isEditableKeyTarget(event.target)) return;
  if (rop2NativeKeyForBrowserKey(event.key) === null) return; // toWipiKey 0
  // S21-03: the release is queued on the SAME GL-thread FIFO as the press.
  if (c.rop2PendingLoadGate() !== null) {
    event.preventDefault();
    event.stopPropagation();
    c.rop2DeferInput({ kind: 'key', event });
    c.canvas.dataset.rop2KeyRelease = 'defer-loading';
    return;
  }
  c.rop2KeyReleaseRoute();
}

/**
 * v6 delivers no key event on window focus loss (mid 244 @ 0x3dacc) and
 * lambda188 drops key UPs while a pause is requested.
 * @param {any} c
 * @returns {void}
 */
export function handleRop2WindowBlur(c) {
  if (shouldSkipKeyReleaseOnBlur()) return;
  if (!c.gate.isCurrent(c.token) || c.state.input.keyLatch.code === ROP2_NOKEY) return;
  c.rop2KeyReleaseRoute();
}

/**
 * Notebook panel navigation (tab row + close) by real DOM controls.
 * @param {any} c
 * @param {MouseEvent} event
 * @returns {void}
 */
export function handleRop2NotebookClick(c, event) {
  const target = typeof Element !== 'undefined' && event.target instanceof Element ? event.target : null;
  const b = target?.closest?.('#rop2-notebook-panel [data-rop2-notebook-control]');
  if (!b) return;
  if (b.getAttribute('data-rop2-notebook-control') === 'close') closeRoP2Notebook(c.canvas);
  else openRoP2Notebook(c.rop2, c.canvas, { tab: /** @type {any} */ (b.getAttribute('data-tab')), inspect: c.INSPECT });
}
