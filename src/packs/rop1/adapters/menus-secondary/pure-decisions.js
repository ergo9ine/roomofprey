// @ts-check
/**
 * Pure standalone decisions (key codes, return stack, bounded loader).
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  MENU_IMAGE_LOAD_CONCURRENCY,
} from '../state.js';

// ---------------------------------------------------------------------------
// Pure decisions (exported standalone; no host state)
// ---------------------------------------------------------------------------

/**
 * Native key-code mapping for the single current owner.
 * @param {string} action
 * @returns {number | null}
 */
export function secondaryKeyCode(action) {
  if (action === 'up') return 2;
  if (action === 'down') return 8;
  if (action === 'left') return 4;
  if (action === 'right') return 6;
  if (action === 'confirm') return 5;
  if (action === 'cancel') return -16;
  return null;
}

/**
 * Pure return-stack decision for a secondary close reason + return target.
 * @param {any} returnTo
 * @param {string} reason
 * @returns {{ action: string, sel?: number }}
 */
export function resolveSecondaryReturn(returnTo, reason) {
  const ret = returnTo ?? { type: 'overview' };
  if (reason === 'quit-menu' || ret.type === 'quit') {
    return {
      action: 'reopen-quit',
      sel: ret.type === 'quit' && Number.isInteger(ret.sel) ? ret.sel : 0,
    };
  }
  if (reason === 'title-main' || ret.type === 'title-main') return { action: 'close-title' };
  return { action: 'close-overview' };
}

/**
 * Bounded parallel image-group loader for cold-network menu paths.
 * Starts at most `limit` loads at once, retains exact input order, maps
 * per-child failures to null, and passes missing groups through as null.
 * @param {any} items
 * @param {(item: any, index: number) => Promise<any>} loadOne
 * @param {number} [limit]
 * @param {AbortSignal | null} [signal] when aborted, workers stop taking
 *   new items and unstarted slots resolve to null (in-flight loads settle).
 * @returns {Promise<Array<any> | null>}
 */
export async function loadMenuImagesBounded(items, loadOne, limit = MENU_IMAGE_LOAD_CONCURRENCY, signal = null) {
  if (!items) return null;
  const list = Array.isArray(items) ? items : [...items];
  const out = new Array(list.length);
  if (list.length === 0) return out;
  const cap = Number.isInteger(limit) && limit > 0 ? limit : MENU_IMAGE_LOAD_CONCURRENCY;
  const workers = Math.max(1, Math.min(cap, list.length));
  let next = 0;
  /**
   * @returns {Promise<void>}
   */
  async function run() {
    while (true) {
      if (signal?.aborted) return;
      const index = next;
      next += 1;
      if (index >= list.length) return;
      try {
        out[index] = await loadOne(list[index], index);
      } catch {
        out[index] = null;
      }
    }
  }
  const pending = [];
  for (let w = 0; w < workers; w += 1) pending.push(run());
  await Promise.all(pending);
  for (let i = 0; i < out.length; i += 1) {
    if (!Object.hasOwn(out, i)) out[i] = null;
  }
  return out;
}

/**
 * Shared minimap toggle decision (button + key paths). An open modal may
 * always close; opening additionally requires in-game without a mounted
 * minigame, the ordinary room-idle owner, and the `minimap` key context.
 * @param {{ inGame?: boolean, hasMg?: boolean, minimapOpen?: boolean, transferOpen?: boolean, selecting?: boolean, idle?: boolean }} [input]
 * @param {((action: string, context: any) => boolean) | null} [keyContext]
 * @returns {boolean}
 */
export function minimapToggleDecision(
  { inGame = false, hasMg = false, minimapOpen = false, transferOpen = false, selecting = false, idle = false } = {},
  keyContext = null,
) {
  if (minimapOpen) return true; // close always allowed
  if (!inGame || hasMg) return false;
  if (!idle) return false; // GameFrame (room-idle) owner only
  if (typeof keyContext === 'function') return keyContext('minimap', { transferOpen, selecting });
  return !transferOpen && !selecting;
}

/**
 * Hotspot-tap mode decision: an item tap enters item-use mode only while
 * use mode is armed.
 * @param {any} armedSlot
 * @param {any} useArmed
 * @returns {boolean}
 */
export function tapUsesItem(armedSlot, useArmed) {
  return armedSlot !== null && armedSlot !== undefined && useArmed === true;
}

/**
 * Pure composition coordinator: preflight (may pend; never touches visible
 * pixels), then the room base, then the synchronous commit.
 * @param {{ preflight?: () => Promise<any>, renderRoom?: (prepared: any) => Promise<any>, commit?: (prepared: any) => any }} [ports]
 * @returns {Promise<string>}
 */
export async function composeMenuFrame({ preflight, renderRoom, commit } = {}) {
  if (typeof preflight !== 'function' || typeof renderRoom !== 'function' || typeof commit !== 'function') {
    throw new TypeError('composeMenuFrame: preflight/renderRoom/commit required');
  }
  const pre = await preflight();
  if (!pre || pre.status !== 'ready') return pre && pre.status ? pre.status : 'stale';
  const room = await renderRoom(pre.prepared);
  if (room === true) return commit(pre.prepared);
  if (room === 'halt') return 'halt';
  return 'stale';
}
