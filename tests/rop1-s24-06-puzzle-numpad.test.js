/** S24-06: puzzle digit keys address the board by PC-numpad position.
 * Native: MiniGame_KeyProc 0x548b0..0x548d0 maps '1'..'9' to cells 0..8
 * (MiniGame_Puz_MovCheck 0x52f38); MiniGame_Render 0x55284..0x55358 draws
 * cell i at row i/3, col i%3 (PUZ_X 0x6e660), so on the phone keypad
 * 1 2 3 / 4 5 6 / 7 8 9 every key sits at the tile it moves. The port
 * follows the owner rule 2026-09-20 (browser digits by PC-numpad
 * position, like every other pack-1 digit key): 7/8/9 top row,
 * 4/5/6 middle, 1/2/3 bottom.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { puzzleKeyAction } from '../src/minigames/input.js';
import { runFastAudit } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

const ev = (digit, prefix) => ({ key: digit, code: `${prefix}${digit}` });

describe('S24-06 puzzle numpad layout', () => {
  it('Numpad8 is the top-middle cell and Numpad2 the bottom-middle', () => {
    assert.equal(puzzleKeyAction(ev('8', 'Numpad')).cell, 1);
    assert.equal(puzzleKeyAction(ev('2', 'Numpad')).cell, 7);
  });

  it('7/8/9 top row, 4/5/6 middle, 1/2/3 bottom (both digit rows)', () => {
    const expected = { 7: 0, 8: 1, 9: 2, 4: 3, 5: 4, 6: 5, 1: 6, 2: 7, 3: 8 };
    for (const [digit, cell] of Object.entries(expected)) {
      assert.equal(puzzleKeyAction(ev(digit, 'Numpad')).cell, cell, `Numpad${digit}`);
      assert.equal(puzzleKeyAction(ev(digit, 'Digit')).cell, cell, `Digit${digit}`);
    }
  });

  it('Escape and Enter keep their kinds', () => {
    assert.equal(puzzleKeyAction({ key: 'Escape', code: 'Escape' }).kind, 'cancel');
    assert.equal(puzzleKeyAction({ key: 'Enter', code: 'Enter' }).kind, 'confirm');
  });

  it('the fast-audit puzzle-number-keys row declares the S24-06 host mapping (0 mismatches)', async () => {
    // S24-06: the audit check must translate the certified native digit
    // to the host digit of the same cell, as in rop1-native-cycle-review.
    const report = await runFastAudit(process.cwd(), { measureSource: false });
    const row = report.checks.find((r) => r.id === 'puzzle-number-keys');
    assert.ok(row, 'puzzle-number-keys check present');
    assert.equal(row.cases, 9, 'nine digits checked');
    assert.equal(row.mismatches, 0, 'no mismatches after declaring the host mapping');
  });
});
