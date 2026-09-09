/** Press family (slots 6, 7) — the mash gauge. Thin view over ./native.js:
 *  Press_KeyProc @0x7d6cc (from KeyPressed @0x7d720), gagePlus @0x7b684,
 *  Press_Render @0x7c19c → Press_drawTimer @0x7bc9c + Press_Release_draw @0x7b6d8. */
import { createNative, nativeKeyPressed, nativeFrame, timerRemaining } from './native.js';

export function create(ctx) { return createNative(ctx.slot, ctx); }
export function stepPlay(s, input) {
  if (input?.type === 'key') nativeKeyPressed(s, input.key);
  return s;
}
export function render(s) { return nativeFrame({ ...s, timer: s.timer && { ...s.timer } }, s.nowMs); }
export { timerRemaining };
export function dispose() { /* Finalize @0x7d444 — gbm + sprite release */ }
