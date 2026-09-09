/** Ana family (slots 0, 13, 14, 15) — the 10-cell dial doorlock. Thin view
 *  over the native-parity engine (./native.js): KeyProc arm @0x7da6c..0x7dd50,
 *  CheckSucFail arm @0x7b394, Ana_Render @0x79e3c. */
import { createNative, nativeArms, nativeFrame } from './native.js';

/** CheckSucFail @0x7b394: every code digit d needs cell (d+9)%10 == 1. */
export function checkDial(code, cells) {
  return nativeArms.checkSucFail({ slot: 0, code, cells }) === 1;
}
export function create(ctx) { return createNative(ctx.slot, ctx); }
/** One key through the Ana KeyProc arm (mutates s; non-key inputs ignored). */
export function stepPlay(s, input) {
  if (input?.type === 'key') nativeArms.keyProcAna(s, input.key);
  return s;
}
export function render(s) { return nativeFrame({ ...s, cells: [...s.cells] }, s.nowMs); }
export function dispose() { /* Finalize @0x7d444 — calloc 13 */ }
