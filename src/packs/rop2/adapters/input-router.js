// @ts-check
/**
 * Pack-2 host input router (facade).
 *
 * Split from the original module; behaviour preserved verbatim.
 * Implementation lives under `./input-router/`; this facade re-exports
 * the original public names unchanged.
 */

export { rop2DialogueKey, syncRoP2DialoguePaging, rop2AdvanceDialogueTap } from './input-router/dialogue.js';
export { syncRoP2IdleNavCursor, rop2RepaintNow, rop2MovieSkipArm } from './input-router/repaint.js';
export {
  rop2EventOwnsTouch,
  rop2EventTouchFrame,
  rop2EventTouchFrameHead,
} from './input-router/event-touch.js';
export {
  rop2WorldTouchFrame,
  rop2WorldTouchFrameHead,
  rop2MenuRenderTailTouch,
  rop2MenuTouchFrame,
  rop2PreGameTouchFrameHead,
  rop2CollectionTouchRenderTail,
  rop2SaveTouchFrameHead,
} from './input-router/world-touch.js';
export { handleRoP2SoftkeyTap, routeRoP2LogicalTap, runRoP2SoftkeyTap } from './input-router/logical-tap.js';
export {
  rop2DeferInput,
  rop2PendingLoadGate,
  rop2FlushDeferredInputs,
} from './input-router/deferred-input.js';
export { rop2MiniKeyForEvent } from './input-router/key-routes.js';
export { handleRop2Keydown, handleRop2Keyup, handleRop2WindowBlur } from './input-router/key-verdicts.js';
export { createRop2InputRouterHost, installRop2InputListeners } from './input-router/host.js';
