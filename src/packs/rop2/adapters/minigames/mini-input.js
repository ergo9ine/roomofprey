// @ts-check
/**
 * Pack-2 host minigame lane — Queued minigame input draining and guest resume.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import {
  rop2MiniGameKeyPressed,
  rop2MiniGameKeyReleased,
  rop2SetTouchPoint,
} from '../../presentation/ui/key-latch.js';
import { readRop2MiniPolicy } from './mini-state.js';

/**
 * @param {any} c
 * @param {any} item
 * @param {{ guestPaused: boolean, useNumpad: boolean }} ctx
 * @returns {void}
 */
export function drainRop2MiniInputItem(c, item, ctx) {
  if (!c.state.input.keyLatch) return;
  const d = c.canvas.dataset;
  if (item.kind === 'keydown') {
    // classes.dex lambda$queueKey$2 @ 0x3cec8..0x3ced4 checks !guestPaused && !activityPauseRequested
    if (ctx.guestPaused || c.rop2.appHidden) return;
    const mgKey = ctx.useNumpad ? item.codeNumpad : item.codeDigit;
    if (mgKey === null || mgKey === undefined) return;
    const ok = rop2MiniGameKeyPressed(c.state.input.keyLatch, mgKey);
    d.rop2SoftkeyTap = `key:${item.key}:minigame${ok ? '' : ':latch-busy'}`;
    return;
  }
  if (item.kind === 'keyup') {
    if (ctx.guestPaused || c.rop2.appHidden) return;
    rop2MiniGameKeyReleased(c.state.input.keyLatch, /** @type {any} */ ({ policy: readRop2MiniPolicy(c) }));
    d.rop2KeyRelease = 'minigame';
    return;
  }
  if (item.kind === 'tap') {
    // classes.dex lambda$queueTouch$3 @ 0x3cf18 checks !guestPaused
    if (ctx.guestPaused) return;
    const ok = rop2SetTouchPoint(c.state.input.keyLatch, item.x, item.y, /** @type {any} */ ({ policy: readRop2MiniPolicy(c) }));
    d.rop2SoftkeyTap = `${item.x},${item.y}:${ok ? 'minigame:touch-pending' : 'minigame:touch-dropped'}`;
  }
}

/**
 * The loading frame's tail still runs queued hide/input (pause lambda @ 0x3ce54
 * behind NativeBridge.frame). resumeGuestForActivity @ 0x3d224 only requestRender;
 * the queued show parks MainFrame_ShowNotify for the next onDrawFrame
 * (@ 0x3cfac resumeGuestOnGlThreadIfNeeded, then @ 0x3cfb2 frame).
 * @param {any} c
 * @param {any} pendingShow
 * @returns {void}
 */
export function resumeRop2MiniGuest(c, pendingShow) {
  const activityPaused = Boolean(c.state.frame.appHidden || c.rop2?.appHidden);
  if (pendingShow && typeof pendingShow.exec === 'function' && !activityPaused) pendingShow.exec();
}

/**
 * @param {any} c
 * @param {any[]} items
 * @param {any} fallbackState
 * @returns {void}
 */
export function drainRop2MiniInputs(c, items, fallbackState) {
  if (!items || items.length === 0) return;
  const fam = c.state.mini.active?.state?.family ?? fallbackState.family;
  const useNumpad = fam === 'Ana' || fam === 'Puzzle';
  let guestPaused = false;
  let pendingShow = null;
  for (const item of items) {
    if (item.kind === 'hide') {
      if (!guestPaused) {
        guestPaused = true;
        if (typeof item.exec === 'function') item.exec();
      }
    } else if (item.kind === 'show') {
      pendingShow = item;
    } else {
      drainRop2MiniInputItem(c, item, { guestPaused, useNumpad });
    }
  }
  resumeRop2MiniGuest(c, pendingShow);
}

/**
 * @param {any} c
 * @param {any} state
 * @returns {void}
 */
export function drainRop2MiniQueuedInputs(c, state) {
  const queued = Array.isArray(c.rop2.miniLoadInputs) ? c.rop2.miniLoadInputs.splice(0) : [];
  if (c.state.frame.busy) c.rop2.miniPendingDrain = () => drainRop2MiniInputs(c, queued, state);
  else drainRop2MiniInputs(c, queued, state);
}
