/** Light family (slots 2, 3) — bulb XOR puzzle. Thin view over ./native.js:
 *  Light_KeyProc @0x7c9f4, pressSelect @0x7c960, CheckSucFail @0x7b3f4,
 *  Light_Render @0x79770. */
import { createNative, nativeArms, nativeFrame } from './native.js';

export function create(ctx) { return createNative(ctx.slot, ctx); }
/** MiniGame_Light_pressSelect @0x7c960 (mutates s). */
export function pressSelect(s) { nativeArms.keyProcLight(s, -5); return s; }
export function stepPlay(s, input) {
  if (input?.type === 'key') nativeArms.keyProcLight(s, input.key);
  return s;
}
export function render(s) { return nativeFrame({ ...s, bulbs: [...s.bulbs] }, s.nowMs); }
export function dispose() { /* Finalize @0x7d444 — calloc 26 */ }
