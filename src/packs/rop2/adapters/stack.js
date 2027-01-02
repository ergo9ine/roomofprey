// @ts-check
/**
 * Pack-2 host stack installer.
 *
 * Installs the eleven host lanes on the shared host context `c` in their
 * production order and provides the idempotent teardown that mirrors the
 * original `src/packs/rop2/index.js` `_rop2Dispose` (lines 9789-9805).
 */

import { rop2GameFrameKeyReleased } from '../presentation/ui/key-latch.js';
import { cleanupRop2DomArtifacts, createRop2InspectConsoleHost } from './inspect-console.js';
import { createRop2SessionBridgeHost } from './session-bridge.js';
import { createRop2WorldInputHost } from './world-input.js';
import { createRop2RunLifecycleHost } from './run-lifecycle.js';
import { createRop2MinigamesHost } from './minigames.js';
import { createRop2QuickMenuHost } from './quick-menu.js';
import { createRop2FrameLoopHost } from './frame-loop.js';
import { createRop2MenusHost } from './menus.js';
import { createRop2OptionsHost } from './options.js';
import { createRop2SaveFlowsHost } from './save-flows.js';
import { createRop2InputRouterHost } from './input-router.js';
import { createRop2HostState } from './state.js';

/**
 * S05-14: GameFrame_drawTimer @ 0x457b4 invokes GameFrame_KeyReleased(-5)
 * immediately after dispatching the warning event, clearing any held direction
 * latch and resetting held cursor motion to standby.
 * @param {any} c
 * @returns {void}
 */
function installRop2TimerAlarmHook(c) {
  if (!c.rop2?.session) return;
  c.rop2.session.onTimerAlarm = () => {
    rop2GameFrameKeyReleased(c.state.input.keyLatch, /** @type {any} */ ({ policy: c.patchPolicy }));
    const vis = c.rop2.roomCursorVisual?.() ?? null;
    if (vis && (vis.motion === 2 || vis.savedMotion === 2) && c.state.world.nav) {
      c.rop2PublishRoomCursor(c.state.world.nav, 'release');
      try {
        void c.rop2RepaintAfterTap?.()?.catch?.(/** @param {any} error */ (error) => {
          if (c.canvas?.dataset) c.canvas.dataset.rop2HostError = String(error?.message ?? error);
        });
      } catch { /* expected: headless / non-canvas host */ }
    }
  };
}

/**
 * Install every Pack-2 host lane on `c`, then wire the VM timer-alarm seam.
 * @param {any} c
 * @returns {any} the same host context
 */
export function installRop2HostStack(c) {
  if (!c.state) c.state = createRop2HostState({ patchPolicy: c.patchPolicy });
  installRop2TimerAlarmHook(c);
  createRop2SessionBridgeHost(c);
  createRop2WorldInputHost(c);
  createRop2RunLifecycleHost(c);
  createRop2MinigamesHost(c);
  createRop2QuickMenuHost(c);
  createRop2FrameLoopHost(c);
  createRop2MenusHost(c);
  createRop2OptionsHost(c);
  createRop2SaveFlowsHost(c);
  createRop2InputRouterHost(c);
  createRop2InspectConsoleHost(c);
  return c;
}

/**
 * @param {any} c
 * @returns {void}
 */
function abortRop2Session(c) {
  try { c.sessionAbort?.abort?.(); } catch { /* expected: abort signal cleanup */ }
}

/**
 * @param {any} c
 * @returns {void}
 */
function cancelRop2HostPump(c) {
  const frame = c.state?.frame;
  if (!frame || !frame.pumpRaf) return;
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame.pumpRaf);
  frame.pumpRaf = 0;
}

/**
 * @param {any} c
 * @returns {void}
 */
function disposeRop2HostOwners(c) {
  try { c.state?.input?.hostBoundary?.flush?.(); } catch { /* expected: boundary teardown */ }
  try { c.state?.session?.host?.audio?.unmount?.(); } catch { /* expected: audio teardown */ }
  try { c.renderer?.presentation?.dispose?.(); } catch { /* expected: presentation teardown is best-effort */ }
  try { c.state?.session?.display?.dispose?.(); } catch { /* expected: display teardown is best-effort */ }
  try { c.rop2?.dispose?.(); } catch { /* expected: boot teardown is best-effort */ }
}

/**
 * @param {any} c
 * @returns {void}
 */
function clearRop2HostCaches(c) {
  cleanupRop2DomArtifacts(c.canvas);
  c.state?.art?.hubKwImages?.clear?.();
  c.state?.art?.spriteDefCache?.clear?.();
  try { c.renderer?.clearImageCache?.(); } catch { /* expected: image cache teardown */ }
}

/**
 * Idempotent teardown of every host lane plus the shared caches/timers.
 * @param {any} c
 * @returns {void}
 */
export function disposeRop2HostStack(c) {
  if (!c) return;
  c.restoreActivePolicy?.();
  abortRop2Session(c);
  if (typeof c.setMarginTapHandler === 'function') c.setMarginTapHandler(null);
  cancelRop2HostPump(c);
  disposeRop2HostOwners(c);
  clearRop2HostCaches(c);
}
