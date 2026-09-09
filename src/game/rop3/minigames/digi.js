/** Digi family (slots 4, 5) — the echo lock. Thin view over ./native.js:
 *  Digi KeyProc arm @0x7d81c, StartNew @0x7a4ec, CreateRanNum @0x7a384,
 *  Digi_Render @0x7c1dc. */
import { createNative, nativeArms, nativeFrame } from './native.js';

/** MiniGame_CreateRanNum @0x7a384 (0..len, UM_Rand(0,11)): every digit is
 *  re-rolled until it differs from ALL earlier ones. */
export function createCommand(rng, len) {
  const s = { slot: 4, rng, cmd: new Array(Math.max(7, len)).fill(-1) };
  nativeArms.createRanNum(s, 0, len, 0, 11);
  return s.cmd.slice(0, len);
}
export function create(ctx) { return createNative(ctx.slot, ctx); }
export function onIntroClosed(s) { nativeArms.digiStartNew(s); return s; }
export function stepPlay(s, input) {
  if (input?.type === 'key') { if (nativeArms.keyProcDigi(s, input.key) === false) s.keyCode = -9999; }
  return s;
}
export function render(s) { return nativeFrame({ ...s, cmd: [...s.cmd], input: [...s.input] }, s.nowMs); }
export function dispose() { /* Finalize @0x7d444 — calloc 28 */ }
