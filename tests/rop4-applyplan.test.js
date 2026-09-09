/** RoP4 merge-plan contract: the shape AFTER all seven diffs (+endingops + battle86 + entryhalts + switch116117 + op44/op21 + lastops 46/40 + blind82/costume24/frame23 + creditstaff 43/screen95) land.
 *
 * RED-BY-DESIGN until the full corrected apply (see
 * `.analysis/rop4/APPLY-PLAN.md`). Reads `src/` only — asserts the merged
 * run-set (104 ops with lastmile + flashreverse + greedy2 + wall371922 + battle86 + entryhalts + switch116117 + op44/op21 + lastops 46/40 + blind82/costume24/frame23 + creditstaff/screen95 + tail65), the merged cond-set accessors, the two new wait slots, and the one cross-diff integration the audit corrected
 * (op119 writes the situ bank it always wrote: `@0x93620 =
 * GameData::SetSwitchSitu`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROP4_FUNCTION_ROUTES,
  ROP4_WAIT_SLOTS,
  RoP4GameSession,
} from '../src/game/rop4/vm-rop4.js';
import * as state4 from '../src/game/rop4/state4.js';

const MERGED_RUN = [
  0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12,
  13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49,
  50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 63, 64,
  65, 66, 67, 68, 69, 71, 72, 73, 74, 75, 76, 77,
  78, 79, 80, 81, 82, 88, 89, 90, 91, 92, 93, 94, 95, 97, 101, 102, 103,
  104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120,
];

function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 applyplan: merged run-set is the 106-op union (RED until full apply)', () => {
  const run = ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op);
  assert.deepEqual(run, MERGED_RUN);
  assert.equal(
    ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'fail-closed').length,
    121 - MERGED_RUN.length,
  );
});

test('rop4 applyplan: one new numeric wait slot, no timerLatch key (RED until apply)', () => {
  assert.deepEqual({ ...ROP4_WAIT_SLOTS }, {
    latch: 0xc8,
    skip: 0x7c5,
    frameCounter: 0xc4,
    gameOverBusy: 0x141,
    toneBusy: 0x764,
    toneCounter: 0x765,
    toneMode: 0x768,
    showTitleBusy: 0x18c,
    battleBusy: 0x320,
    staffBusy: 0x77c,
    screenGate: 0x776,
  });
});

test('rop4 applyplan: cond-7/8 bank accessors exist (RED until conds lands)', () => {
  assert.equal(typeof state4.getSwitchKeyword4, 'function');
  assert.equal(typeof state4.setSwitchKeyword4, 'function');
  assert.equal(typeof state4.getParamValue4, 'function');
  assert.equal(typeof state4.setParamValue4, 'function');
});

test('rop4 applyplan: op119 sets situ bit 46 (RED until corrected greedyhead lands)', () => {
  // `77 2e 01` = op119 id 46, set. Native `@0x8b12c -> @0x93620
  // (GameData::SetSwitchSitu)`: gd+0x36e bit 46 := 1, one-frame yield.
  const session = freshSession([synthMap(902, '772e01')]);
  session.enterMap(902);
  assert.equal(session.snapshot().wait, 'yield');
  assert.equal(state4.getSwitchSitu4(session.game, 46), 1);
});
