// @ts-check
/**
 * Pack-2 host input router — Host installation and DOM/window listeners bound through the session AbortSignal.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { rop2DeferInput, rop2PendingLoadGate, rop2FlushDeferredInputs } from './deferred-input.js';
import { rop2DialogueKey, syncRoP2DialoguePaging, rop2AdvanceDialogueTap } from './dialogue.js';
import { rop2EventOwnsTouch, rop2EventTouchFrame, rop2EventTouchFrameHead } from './event-touch.js';
import { rop2MiniKeyForEvent } from './key-routes.js';
import {
  handleRop2Keydown,
  handleRop2Keyup,
  handleRop2WindowBlur,
  handleRop2NotebookClick,
} from './key-verdicts.js';
import { handleRoP2SoftkeyTap, routeRoP2LogicalTap, runRoP2SoftkeyTap } from './logical-tap.js';
import { syncRoP2IdleNavCursor, rop2RepaintNow, rop2MovieSkipArm } from './repaint.js';
import {
  rop2WorldTouchFrame,
  rop2WorldTouchFrameHead,
  rop2MenuRenderTailTouch,
  rop2MenuTouchFrame,
  rop2PreGameTouchFrameHead,
  rop2CollectionTouchRenderTail,
  rop2SaveTouchFrameHead,
} from './world-touch.js';

/**
 * Install the input lane listeners on the shared host context.
 * @param {any} c
 * @returns {any}
 */
export function createRop2InputRouterHost(c) {
  const api = {
    rop2DialogueKey,
    syncRoP2DialoguePaging: /** @param {any} snap */ (snap) => syncRoP2DialoguePaging(c, snap),
    rop2AdvanceDialogueTap: () => rop2AdvanceDialogueTap(c),
    syncRoP2IdleNavCursor: () => syncRoP2IdleNavCursor(c),
    rop2RepaintNow: /** @param {any} opts */ (opts) => rop2RepaintNow(c, opts),
    rop2MovieSkipArm: /** @param {any} snap */ (snap) => rop2MovieSkipArm(c, snap),
    handleRop2SoftkeyTap: /** @param {any} event */ (event) => handleRoP2SoftkeyTap(c, event),
    rop2EventOwnsTouch: /** @param {any} snap */ (snap) => rop2EventOwnsTouch(c, snap),
    rop2EventTouchFrame: /** @param {any} lx @param {any} ly */ (lx, ly) => rop2EventTouchFrame(c, lx, ly),
    rop2EventTouchFrameHead: () => rop2EventTouchFrameHead(c),
    rop2WorldTouchFrame: /** @param {any} lx @param {any} ly */ (lx, ly) => rop2WorldTouchFrame(c, lx, ly),
    rop2WorldTouchFrameHead: () => rop2WorldTouchFrameHead(c),
    rop2MenuRenderTailTouch: () => rop2MenuRenderTailTouch(c),
    rop2MenuTouchFrame: /** @param {any} lx @param {any} ly */ (lx, ly) => rop2MenuTouchFrame(c, lx, ly),
    rop2PreGameTouchFrameHead: /** @param {any} opts */ (opts) => rop2PreGameTouchFrameHead(c, opts),
    rop2CollectionTouchRenderTail: () => rop2CollectionTouchRenderTail(c),
    rop2SaveTouchFrameHead: () => rop2SaveTouchFrameHead(c),
    routeRoP2LogicalTap: /** @param {any} lx @param {any} ly */ (lx, ly) => routeRoP2LogicalTap(c, lx, ly),
    runRoP2SoftkeyTap: /** @param {any} event */ (event) => runRoP2SoftkeyTap(c, event),
    rop2MiniKeyForEvent: /** @param {any} event */ (event) => rop2MiniKeyForEvent(c, event),
    rop2DeferInput: /** @param {any} entry */ (entry) => rop2DeferInput(c, entry),
    rop2PendingLoadGate: () => rop2PendingLoadGate(c),
    rop2FlushDeferredInputs: () => rop2FlushDeferredInputs(c),
    installRop2InputListeners: () => installRop2InputListeners(c),
    handleRop2Keydown: /** @param {any} event */ (event) => handleRop2Keydown(c, event),
    handleRop2Keyup: /** @param {any} event */ (event) => handleRop2Keyup(c, event),
  };
  Object.assign(c, api);
  return api;
}

/**
 * @param {any} target
 * @param {string} type
 * @param {(event: any) => void} handler
 * @param {any} options
 * @returns {void}
 */
export function bindRop2Listener(target, type, handler, options) {
  try {
    target.addEventListener(type, handler, options);
  } catch {
    /* expected: non-browser host */
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
export function installRop2InputListeners(c) {
  const signal = c.sessionSignal ?? new AbortController().signal;
  if (c.canvas && typeof c.canvas.addEventListener === 'function') {
    bindRop2Listener(c.canvas, 'pointerdown', (event) => runRoP2SoftkeyTap(c, event), { signal });
  }
  // FACT 3 (RoP2 letterbox clamp): the pack branch never calls boot(), so the
  // margin clamp gets the SAME wrapper (the event carries the out-of-frame
  // point; handleRoP2SoftkeyTap folds it onto the native frame edge).
  if (typeof c.setMarginTapHandler === 'function') {
    try {
      c.setMarginTapHandler(/** @param {any} clamped @param {any} event */ (clamped, event) => {
        if (!clamped) return;
        runRoP2SoftkeyTap(c, event);
      });
    } catch {
      /* expected: non-browser host */
    }
  }
  const doc = typeof document !== 'undefined' && typeof document.addEventListener === 'function' ? document : null;
  if (doc) {
    bindRop2Listener(doc, 'keydown', (event) => handleRop2Keydown(c, event), { capture: true, signal });
    bindRop2Listener(doc, 'keyup', (event) => handleRop2Keyup(c, event), { capture: true, signal });
    bindRop2Listener(doc, 'click', (event) => handleRop2NotebookClick(c, event), { signal });
  }
  const win = typeof window !== 'undefined' && typeof window.addEventListener === 'function' ? window : null;
  if (win) bindRop2Listener(win, 'blur', () => handleRop2WindowBlur(c), { signal });
}
