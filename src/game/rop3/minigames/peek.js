/** Peek family (slots 1 calendar, 12 rule board). Thin view over ./native.js:
 *  KeyProc arms @0x7da50 (CLR → Exit(1)) / @0x7d8c8 (CLR → Exit(0)),
 *  Calendar_Render @0x791cc, Rule_Render @0x78dd4. */
import { createNative, nativeArms, nativeFrame } from './native.js';

export function create(ctx) { return createNative(ctx.slot, ctx); }
/** A CLR exits (slot 1 success, slot 12 failure); `s.exit` mirrors the verdict. */
export function stepPlay(s, input) {
  if (s.exit === undefined) s.exit = s.done ? { success: !!s.success } : null;
  if (input?.type === 'key' && input.key === -16) {
    nativeArms.exitMiniGame(s, s.slot === 1 ? 1 : 0);
    s.exit = { success: s.slot === 1 };
  }
  return s;
}
export function render(s) { return nativeFrame({ ...s }, s.nowMs); }
export function dispose() { /* no gState for slots 1/12 */ }
