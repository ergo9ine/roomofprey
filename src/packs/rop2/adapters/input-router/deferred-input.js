// @ts-check
/**
 * Pack-2 host input router — Deferred load-gate input FIFO and replay onto the logical tap / DOM key events.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { syncRop2ScenePaintRetry } from '../state.js';
import { routeRoP2LogicalTap } from './logical-tap.js';

/**
 * MainActivity$GameSurface.queueKey/queueTouch only wrap the input in
 * GLSurfaceView.queueEvent; the runnable cannot run until the current GL
 * frame returns, so accepted inputs wait here (FIFO) and replay in order.
 * @param {any} c
 * @param {any} entry
 * @returns {void}
 */
export function rop2DeferInput(c, entry) {
  if (c.state.input.inDeferredReplay) { c.state.input.deferredRedeferred = true; return; }
  c.state.input.deferredInputs.push(entry);
}

/**
 * @param {any} c
 * @returns {string | null}
 */
export function rop2PendingLoadGate(c) {
  if (c.state.frame.resumeFrameActive) return 'resume';
  if (!c.state.session.gameStarted) return null;
  if (c.rop2.dialogueInputBlocked?.() === true) return 'dialogue';
  // A cold room-origin menu open holds every accepted input until its first
  // Render/flush (GameFrame_KeyProc's timerCB paints GameMenu_Render @ 0x49918).
  if (c.rop2.menuLoading) return 'menu';
  // A minigame owns its own loading/input gates (miniMounting /
  // firstRenderDone): skip the room scene-paint gate while it owns the
  // frame, or its keys deadlock behind a room that was never painted.
  const minigameOwnsFrame = c.state.mini.active || c.rop2.session?.wait === 'minigame';
  if (!minigameOwnsFrame && (c.rop2.isScenePaintPending?.() === true || syncRop2ScenePaintRetry(c))) return 'scene';
  return null;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function rop2FlushDeferredInputs(c) {
  if (c.state.input.deferredInputs.length === 0 || rop2PendingLoadGate(c) !== null) return false;
  let delivered = false;
  while (c.state.input.deferredInputs.length > 0) {
    const entry = c.state.input.deferredInputs.shift();
    c.state.input.inDeferredReplay = true;
    c.state.input.deferredRedeferred = false;
    try {
      replayRop2DeferredEntry(c, entry);
    } finally {
      c.state.input.inDeferredReplay = false;
    }
    if (c.state.input.deferredRedeferred) { c.state.input.deferredInputs.unshift(entry); break; }
    delivered = true;
  }
  return delivered;
}

/**
 * @param {any} c
 * @param {any} entry
 * @returns {void}
 */
export function replayRop2DeferredEntry(c, entry) {
  if (entry.kind === 'key') {
    // S21-03: re-enter the real listener as a fresh DOM event of the SAME
    // type — a queued UP must stay an UP.
    replayRop2DeferredKey(c, entry);
    return;
  }
  if (entry.kind !== 'tap') return;
  void routeRoP2LogicalTap(c, entry.x, entry.y).catch((error) => {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  });
}

/**
 * @param {any} c
 * @param {any} entry
 * @returns {void}
 */
export function replayRop2DeferredKey(c, entry) {
  const type = entry.event?.type === 'keyup' ? 'keyup' : 'keydown';
  if (typeof document?.dispatchEvent !== 'function') return;
  const evt = typeof KeyboardEvent === 'function'
    ? new KeyboardEvent(type, { key: entry.event.key, bubbles: true, cancelable: true })
    : { type, key: entry.event.key, target: null, preventDefault() {}, stopPropagation() {} };
  document.dispatchEvent(/** @type {any} */ (evt));
}
