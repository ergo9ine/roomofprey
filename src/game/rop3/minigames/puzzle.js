/** Puzzle family (slot 11) — the 8-puzzle. Thin view over ./native.js:
 *  KeyProc arm @0x7d8e4, Puzzle_MovCheck @0x7b588, Puzzle_change @0x7b558,
 *  CheckSucFail @0x7b358, Puzzle_Render @0x78ec8. */
import { createNative, nativeArms, nativeFrame } from './native.js';

export function create(ctx) { return createNative(11, ctx); }
/** MovCheck for cell idx (0..8): slides into an adjacent blank (99). */
export function move(s, idx) { nativeArms.puzzleMovCheck(s, idx); return s; }
export function isSolved(tiles) { for (let i = 0; i < 8; i += 1) if (tiles[i] >= tiles[i + 1]) return false; return true; }
export function stepPlay(s, input) {
  if (input?.type === 'key') nativeArms.keyProcPuzzle(s, input.key);
  return s;
}
export function render(s) { return nativeFrame({ ...s, tiles: [...s.tiles] }, s.nowMs); }
export function dispose() { /* Finalize @0x7d444 — calloc 10 */ }
