/** Grasp family (slot 10) — the 4×4 letter anagram. Thin view over
 *  ./native.js: KeyProc arm @0x7d914, Grasp_Render @0x7cb90 (render-time swap
 *  stage 2→1→0), Grasp_change @0x7cb44, CheckSucFail @0x7b458. */
import { createNative, nativeArms, nativeFrame, GRASP_ARRAY } from './native.js';

export const isSolved = (tiles) => tiles.every((v, i) => v === GRASP_ARRAY[i]);
export function create(ctx) { return createNative(10, ctx); }
export function stepPlay(s, input) {
  if (input?.type === 'key') nativeArms.keyProcGrasp(s, input.key);
  return s;
}
export function render(s) { return nativeFrame({ ...s, tiles: [...s.tiles] }, s.nowMs); }
export function dispose() { /* Finalize @0x7d444 — calloc 19 */ }
