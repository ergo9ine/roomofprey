// @ts-check
/**
 * Pack-3 (`검은방 3` / Room of Prey 3) host stack installer.
 *
 * Installs the twelve extracted host lanes on the shared host context `c` in
 * their production order (the eleven helper lanes first, the session bridge
 * last because it composes their surfaces) and provides the idempotent
 * teardown that mirrors the original `src/packs/rop3/index.js`
 * `host._rop3Dispose` (lines 10362-10378).
 */

import { createRoP3TitleBannerCellState } from '../presentation/render/hud.js';
import { createRop3ArtSavesHost } from './art-saves.js';
import { createRop3CollectionFrontHost } from './collection-front.js';
import { createRop3FrameLoopHost } from './frame-loop.js';
import { createRop3InputRouterHost } from './input-router.js';
import { createRop3MenusShellHost } from './menus-shell.js';
import { createRop3MinigamesHost } from './minigames.js';
import { createRop3NotebookHost } from './notebook.js';
import { createRop3QuickMenuHost } from './quick-menu.js';
import { createRop3RoomPaintHost } from './room-paint.js';
import { createRop3RunLifecycleHost } from './run-lifecycle.js';
import { createRop3SessionBridgeHost } from './session-bridge.js';
import { createRop3HostState } from './state.js';
import { createRop3WorldInputHost } from './world-input.js';

/**
 * Install every Pack-3 host lane on `c` in canonical order.
 *
 * The session bridge runs after the eleven helper lanes so its adapters
 * resolve the installed shell/menu/touch seams at composition time.
 * @param {any} c
 * @returns {any} the same host context
 */
export function installRop3HostStack(c) {
  if (!c.state) {
    c.state = createRop3HostState({
      patchPolicy: c.patchPolicy,
      createTitleBannerState: createRoP3TitleBannerCellState,
    });
  }
  c._rop3StackDisposed = false;
  c.sessionSignal ??= c.sessionAbort?.signal ?? null;
  createRop3ArtSavesHost(c);
  createRop3MenusShellHost(c);
  createRop3QuickMenuHost(c);
  createRop3NotebookHost(c);
  createRop3CollectionFrontHost(c);
  createRop3RoomPaintHost(c);
  createRop3MinigamesHost(c);
  createRop3RunLifecycleHost(c);
  createRop3FrameLoopHost(c);
  createRop3WorldInputHost(c);
  createRop3InputRouterHost(c);
  createRop3SessionBridgeHost(c);
  return c;
}

/**
 * Cancel the pending rAF pump slot and zero it.
 * @param {any} c
 * @returns {void}
 */
function cancelRop3HostPump(c) {
  const frame = c.state?.frame;
  if (!frame || !frame.pumpRaf) return;
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame.pumpRaf);
  frame.pumpRaf = 0;
}

/**
 * Abort the session-scoped listeners and gestures.
 * @param {any} c
 * @returns {void}
 */
function abortRop3HostSession(c) {
  try { c.sessionAbort?.abort?.(); } catch { /* expected: abort signal cleanup */ }
}

/**
 * Detach the margin tap handler when the host installed one.
 * @param {any} c
 * @returns {void}
 */
function detachRop3MarginTapHandler(c) {
  if (typeof c.setMarginTapHandler !== 'function') return;
  try { c.setMarginTapHandler(null); } catch { /* expected: non-DOM host without margin taps */ }
}

/**
 * Dispose the gesture boundary and the mounted audio adapter.
 * @param {any} c
 * @returns {void}
 */
function disposeRop3HostInputAndAudio(c) {
  try { c.state?.input?.hostBoundary?.dispose?.(); } catch { /* expected: gesture boundary teardown */ }
  try { c.state?.session?.host?.audio?.unmount?.(); } catch { /* expected: audio adapter teardown */ }
}

/**
 * Drop the shared art caches and the staged host art references.
 * @param {any} c
 * @returns {void}
 */
function clearRop3HostArt(c) {
  try { c.state?.art?.spriteDefCache?.clear?.(); } catch { /* expected: asset cache teardown */ }
  const art = c.state?.art;
  if (!art) return;
  art.worldObjCache = null;
  art.hostArt = null;
  art.hostArtPromise = null;
  art.stimerArt = null;
}

/**
 * Dispose the boot controller and the display presentation.
 * @param {any} c
 * @returns {void}
 */
function disposeRop3BootAndDisplay(c) {
  try { c.rop3?.dispose?.(); } catch { /* expected: boot controller teardown */ }
  try { c.state?.session?.display?.dispose?.(); } catch { /* expected: display presentation teardown */ }
}

/**
 * Dispose the live owners the lanes hold in teardown order.
 * @param {any} c
 * @returns {void}
 */
function disposeRop3HostOwners(c) {
  disposeRop3HostInputAndAudio(c);
  clearRop3HostArt(c);
  disposeRop3BootAndDisplay(c);
}

/**
 * Clear the renderer image/cache banks.
 * @param {any} c
 * @returns {void}
 */
function clearRop3RendererCaches(c) {
  try { c.renderer?.clearCache?.(); } catch { /* expected: renderer cache teardown */ }
  try { c.renderer?.clearImageCache?.(); } catch { /* expected: renderer image cache teardown */ }
}

/**
 * Idempotent teardown of every host lane plus the shared caches/timers.
 * Mirrors the original `host._rop3Dispose` in `src/packs/rop3/index.js`.
 * @param {any} c
 * @returns {void}
 */
export function disposeRop3HostStack(c) {
  if (!c || c._rop3StackDisposed) return;
  c._rop3StackDisposed = true;
  c.restoreActivePolicy?.();
  cancelRop3HostPump(c);
  abortRop3HostSession(c);
  detachRop3MarginTapHandler(c);
  disposeRop3HostOwners(c);
  clearRop3RendererCaches(c);
}
