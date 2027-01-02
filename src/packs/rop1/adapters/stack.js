// @ts-check
/**
 * Pack-1 (`검은방`) host stack installer (Wave 4 Option A, Stage 4B-2b).
 *
 * Installs the sixteen extracted Pack-1 host lanes on the shared host context
 * `c` in their production dependency order and provides the idempotent
 * teardown that replaces the former `src/app.js` page-lifetime owners.
 *
 * Order matters:
 * - dialogue/audio/chrome/options/choice/session-actions publish the shared
 *   state seams the later lanes call through `c.api`,
 * - menus/secondary, title/front, minigames, room paint and the frame loop
 *   compose those seams,
 * - world input and the input router publish the pointer/keyboard routes,
 * - minimap/HUD binds the remaining document adapters,
 * - boot last: it captures the DOM bank and starts the rAF pump.
 */

import { installRop1AudioLane } from './audio.js';
import { installRop1BootLane } from './boot.js';
import { installRop1ChoiceTerminalLane } from './choice-terminal.js';
import { installRop1ChromeFrameLane } from './chrome-frame.js';
import { installRop1DialogueRevealLane } from './dialogue-reveal.js';
import { installRop1FrameLoopLane } from './frame-loop.js';
import { installRop1InputRouterLane } from './input-router.js';
import { installRop1KeyboardRouterLane } from './keyboard-router.js';
import { installRop1MenusSecondaryLane } from './menus-secondary.js';
import { installRop1MinigamesLane } from './minigames.js';
import { installRop1MinimapHudLane } from './minimap-hud.js';
import { installRop1OptionsSavesLane } from './options-saves.js';
import { installRop1RoomPaintLane } from './room-paint.js';
import { installRop1SessionActionsLane } from './session-actions.js';
import { createRop1HostState } from './state.js';
import { installRop1TitleFrontLane } from './title-front.js';
import { installRop1WorldInputLane } from './world-input.js';

/**
 * Install every Pack-1 host lane on `c` in canonical dependency order.
 * @param {any} c
 * @returns {any} the same host context (null when no context was supplied)
 */
export function installRop1HostStack(c) {
  if (!c || typeof c !== 'object') return null;
  c.state = c.state ?? createRop1HostState({ dom: c.dom, patchPolicy: c.patchPolicy });
  c._rop1StackDisposed = false;
  installRop1DialogueRevealLane(c);
  installRop1AudioLane(c);
  installRop1ChromeFrameLane(c);
  installRop1OptionsSavesLane(c);
  installRop1ChoiceTerminalLane(c);
  installRop1SessionActionsLane(c);
  installRop1MenusSecondaryLane(c);
  installRop1TitleFrontLane(c);
  installRop1MinigamesLane(c);
  installRop1RoomPaintLane(c);
  installRop1FrameLoopLane(c);
  installRop1WorldInputLane(c);
  installRop1InputRouterLane(c);
  installRop1MinimapHudLane(c);
  installRop1KeyboardRouterLane(c);
  installRop1BootLane(c);
  return c;
}

/**
 * Run one lane cleanup without letting a failure block the remaining teardown.
 * @param {any} cleanup
 * @returns {boolean}
 */
function runRop1Cleanup(cleanup) {
  if (typeof cleanup !== 'function') return false;
  try {
    cleanup();
    return true;
  } catch {
    /* expected: one lane cleanup never blocks the remaining teardown */
    return false;
  }
}

/**
 * Run the context cleanups in reverse install order, or delegate to a host
 * supplied `c.dispose()` when present.
 * @param {any} c
 * @returns {void}
 */
function runRop1StackCleanups(c) {
  if (typeof c.dispose === 'function') {
    try {
      c.dispose();
    } catch {
      /* expected: host teardown is best-effort */
    }
    return;
  }
  const pending = Array.isArray(c.cleanups) ? c.cleanups.splice(0) : [];
  for (let index = pending.length - 1; index >= 0; index -= 1) {
    runRop1Cleanup(pending[index]);
  }
}

/**
 * Destroy the live minigame mount.
 * @param {any} c
 * @returns {void}
 */
function destroyRop1Minigame(c) {
  try {
    c.api?.destroyMinigame?.();
  } catch {
    /* expected: minigame teardown is best-effort */
  }
}

/**
 * Stop the bounded audio owner's BGM.
 * @param {any} c
 * @returns {void}
 */
function stopRop1Audio(c) {
  try {
    c.api?.getAudioOwner?.()?.stopBgm?.();
  } catch {
    /* expected: audio owner teardown is best-effort */
  }
}

/**
 * Stop the gas timer owner.
 * @param {any} c
 * @returns {void}
 */
function stopRop1Timer(c) {
  try {
    c.api?.stopTimer?.();
  } catch {
    /* expected: gas timer teardown is best-effort */
  }
}

/**
 * Dispose the host gesture boundary installed by the frame-loop lane.
 * @param {any} c
 * @returns {void}
 */
function disposeRop1Boundary(c) {
  try {
    c.state?.input?.pack1HostBoundary?.dispose?.();
  } catch {
    /* expected: gesture boundary teardown is best-effort */
  }
}

/**
 * Close the secondary (notebook) and native menu layers.
 * @param {any} c
 * @returns {void}
 */
function closeRop1Menus(c) {
  try {
    c.api?.closeSecondary?.();
  } catch {
    /* expected: secondary menu teardown is best-effort */
  }
  try {
    c.api?.closeNativeMenuSilent?.();
  } catch {
    /* expected: native menu teardown is best-effort */
  }
}

/**
 * Drop the live VM session reference without touching a frozen bucket.
 * @param {any} c
 * @returns {void}
 */
function clearRop1Session(c) {
  try {
    if (c.state?.session) c.state.session.session = null;
  } catch {
    /* expected: a frozen session bucket keeps its mirror */
  }
}

/**
 * Idempotent teardown of every Pack-1 host lane plus the owners the lanes
 * hold: minigame, audio, gas timer, gesture boundary and open menus.
 * @param {any} c
 * @returns {void}
 */
export function disposeRop1HostStack(c) {
  if (!c || c._rop1StackDisposed) return;
  c._rop1StackDisposed = true;
  runRop1StackCleanups(c);
  destroyRop1Minigame(c);
  stopRop1Audio(c);
  stopRop1Timer(c);
  disposeRop1Boundary(c);
  closeRop1Menus(c);
  clearRop1Session(c);
}
