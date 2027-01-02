// @ts-check
/**
 * Minigame entry key latch and presentation commit/focus.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { presentMini } from '../../presentation/minigames/present.js';
import { attachRop1Display } from '../../../../platform/classic/rop1-display.js';
import { rop1FirePatch, rop1PatchEnabled } from '../state.js';
import { docOf } from './shared.js';
import { consumeMiniTimerPaint } from './exit.js';

/**
 * Map a persisted room latch onto the native minigame key vocabulary so the
 * strict-original entry can replay what `_iKeyCode` still held.
 * @param {any} latched
 * @returns {{ key: string, code: string } | null}
 */
function rop1RoomKeyToMiniEvent(latched) {
  const byNativeKey = {
    '-5': { key: 'Enter', code: 'Enter' },
    '-16': { key: 'Escape', code: 'Escape' },
    '-1': { key: 'ArrowUp', code: 'ArrowUp' },
    '-2': { key: 'ArrowDown', code: 'ArrowDown' },
    '-3': { key: 'ArrowLeft', code: 'ArrowLeft' },
    '-4': { key: 'ArrowRight', code: 'ArrowRight' },
    35: { key: '#', code: 'NumpadSubtract' },
    42: { key: '*', code: 'NumpadMultiply' },
    48: { key: '0', code: 'Digit0' },
    49: { key: '1', code: 'Digit1' },
    51: { key: '3', code: 'Digit3' },
  };
  const mapped = (/** @type {Record<string, any>} */ (byNativeKey))[String(latched?.nativeKey)];
  if (mapped) return mapped;
  if (typeof latched?.key === 'string' && latched.key.length > 0) {
    return { key: latched.key, code: typeof latched.code === 'string' ? latched.code : '' };
  }
  return null;
}

/**
 * Approved ROP1-B256 (S13-Y01): the native entry chain
 * (EventMgr_tickEvent 0x395e4 -> MiniGame_LoadMiniGame 0x538d4 ->
 * LoadRes 0x561d0 -> Initialize 0x55864) never writes _iKeyCode 0x8bdf0,
 * so an APK room MENU tap/held direction survives into MiniGame_KeyProc.
 * The port mounts a fresh minigame session/controller with an empty key
 * latch; the room latch stays in the room and popup 0 is always painted.
 * @param {any} c
 * @returns {boolean}
 */
export function rop1NoteMinigameEntryLatch(c) {
  if (!rop1PatchEnabled(c, 'ROP1-B256')) return false;
  rop1FirePatch(c, 'ROP1-B256', 'minigames.mount.freshKeyLatch', { fresh: true });
  return true;
}

/**
 * Strict-original entry replay: the surviving room key reaches
 * MiniGame_KeyProc on the Process after the first composed frame.
 * @param {any} c
 * @param {any} controller
 * @returns {boolean}
 */
export function rop1ReplayRoomLatchIfNative(c, controller) {
  if (rop1PatchEnabled(c, 'ROP1-B256')) return false;
  if (!controller || typeof controller.routeKeyEvent !== 'function') return false;
  const session = c.state.session.session;
  if (session?.gamePack?.id !== 1) return false;
  const latched = session.nativeCursorInput?.key;
  if (!latched) return false;
  const event = rop1RoomKeyToMiniEvent(latched);
  if (!event) return false;
  return controller.routeKeyEvent(event)?.handled === true;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} mounted
 * @param {any} owner
 * @returns {void}
 */
export function commitMinigamePresentation(c, token, mounted, owner) {
  const mini = c.state.minigame.mg;
  if (token !== c.state.session.request || !mini || mini.view !== mounted) return;
  const panelMinigame = c.state.dom.panelMinigame;
  if (panelMinigame) panelMinigame.hidden = false;
  // Every active minigame owns the primary in-frame surface while mounted
  // (panel moves into .frame-wrap, frozen room canvas hides; the original
  // canvas element is never removed). Restore runs exactly once in
  // destroyMinigame, the single teardown choke point (exit/return/session
  // replacement all funnel there). Controllers, logical coordinates,
  // buttons, keyboard/hold/release, genuine results and event writeback
  // are untouched.
  if (mini && panelMinigame) {
    mini.presentation = presentMini({
      frameWrap: c.state.dom.frameWrap,
      gameCanvas: c.state.dom.canvas,
      panels: c.state.dom.panels,
      miniPanel: panelMinigame,
    });
    const miniCanvas = mini.view?.currentCanvas?.();
    if (miniCanvas) attachRop1Display(miniCanvas);
    // mountMiniGame may paint synchronously before returning its handle.
    // Publish that real surface before consuming the buffered expiry.
    owner.presented = true;
    rop1ReplayRoomLatchIfNative(c, mini.controller);
    if (consumeMiniTimerPaint(c, owner)) return;
    if (typeof panelMinigame.scrollIntoView === 'function') {
      try {
        panelMinigame.scrollIntoView({ block: 'start' });
      } catch {
        /* expected: host scrolling is best-effort; placement itself is structural */
      }
    }
  }
  c.state.chrome.lastPanelSig = null;
  c.api?.syncChrome?.();
  rop1FocusMinigamePanel(c, panelMinigame);
}

/**
 * Focus handoff for native keyboard: the view transfers focus on phase build,
 * but the panel was hidden until now, so land keyboard focus on its first
 * control after unhide. Best-effort.
 * @param {any} c
 * @param {any} panelMinigame
 * @returns {void}
 */
function rop1FocusMinigamePanel(c, panelMinigame) {
  try {
    const doc = docOf(c);
    if (!doc) return;
    const target = panelMinigame?.querySelector?.('button');
    if (target && typeof target.focus === 'function'
      && (!doc.activeElement || !panelMinigame.contains(doc.activeElement))) {
      target.focus({ preventScroll: true });
    }
  } catch {
    /* expected: host focus is best-effort */
  }
}
