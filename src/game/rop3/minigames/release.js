/** Release family (slots 8, 9) — the hold gauge. Thin view over ./native.js:
 *  KeyProc arm @0x7da20 (OK stamps _lMouseCTime), KeyReleased @0x78ce8,
 *  Release_Render @0x7c120. */
import { createNative, nativeArms, nativeKeyReleased, nativeFrame } from './native.js';

export function create(ctx) { return createNative(ctx.slot, ctx); }
export function stepPlay(s, input) {
  if (input?.type === 'key') { s.keyCode = input.key; nativeArms.keyProc(s); }
  else if (input?.type === 'keyup') nativeKeyReleased(s);
  return s;
}
export function render(s) { return nativeFrame({ ...s, timer: s.timer && { ...s.timer } }, s.nowMs); }
export function dispose() { /* Finalize @0x7d444 — gbm + sprite release */ }
