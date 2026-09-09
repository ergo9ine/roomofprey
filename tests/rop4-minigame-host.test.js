// RoP4 minigame host — standalone driver tests (no VM, no rendering).
// Owns: this file + tests/fixtures/rop4-minigame-host/**.
// READS (never writes): src/game/rop4/minigame-host.js,
//   tests/fixtures/rop4-minigames/blockpuzzle-patterns.json,
//   .analysis/rop4/spec-minigames/*.md. No images anywhere: boards are arrays,
//   tests assert on ids/counts/offsets/sequences/verdicts only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  VERDICT_TRIGGER,
  BLOCK_BUDGETS,
  DOOR_FIXED_PAIRS,
  MICROSCOPE_VARIANTS,
  KEYPAD_SWITCH_ANSWERS,
  KEYPAD_UNKNOWNS,
  SYNCHRO_ROUND_CAPS,
  launchMinigame,
  blockPuzzleSolved,
  bandMapY,
  bandMapX,
  parseLockPassword,
  BlockPuzzleSession,
  DoorBlockSession,
  LockSession,
  SynchroSession,
  MicroScopeSession,
  KeyPadSession,
  QteSession,
} from '../src/game/rop4/minigame-host.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const readJSON = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const patterns = readJSON(path.join(__dirname, 'fixtures', 'rop4-minigames', 'blockpuzzle-patterns.json'));
const vectors = readJSON(path.join(__dirname, 'fixtures', 'rop4-minigame-host', 'vectors.json'));

// BFS over REAL session edges: clone state into a scratch session (transposed
// init is the module's own doing, so drive board states via direct set) and
// try every press through the real moveTile. Throws if unsolvable in budget.
function solveBlock(row, gameIdx, budget) {
  const keyOf = (b) => b.join(',');
  const probe = new BlockPuzzleSession({ gameIdx, winEvt: 1, loseEvt: 2, row });
  const start = [...probe.board];
  const queue = [{ board: start, path: [] }];
  const seen = new Set([keyOf(start)]);
  while (queue.length > 0) {
    const cur = queue.shift();
    if (blockPuzzleSolved(cur.board)) return cur.path;
    if (cur.path.length >= budget) continue;
    for (let a = 0; a < 3; a += 1) {
      for (let b = 0; b < 3; b += 1) {
        const s = new BlockPuzzleSession({ gameIdx, winEvt: 1, loseEvt: 2, row });
        s.board = [...cur.board];
        s.moves = 999;
        s.fsm = 1;
        s._latched = false;
        if (!s.moveTile(a, b)) continue;
        const k = keyOf(s.board);
        if (seen.has(k)) continue;
        seen.add(k);
        queue.push({ board: [...s.board], path: [...cur.path, { a, b }] });
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// 0. Factory + contract constants.
// ---------------------------------------------------------------------------
test('rop4 host: launchMinigame routes 0..10, rejects the rest', () => {
  const expected = [
    BlockPuzzleSession, BlockPuzzleSession,
    MicroScopeSession, MicroScopeSession,
    DoorBlockSession, SynchroSession, SynchroSession,
    KeyPadSession, KeyPadSession, KeyPadSession,
    LockSession,
  ];
  expected.forEach((Cls, gameIdx) => {
    const args = { gameIdx, prompt: null, winEvt: 21, loseEvt: 22, data: {} };
    if (gameIdx <= 1) args.data = { row: patterns.rows[0] };
    if (gameIdx === 10) args.data = { password: 'R14L33R22' };
    if (gameIdx === 4) args.data = {};
    const s = launchMinigame(args);
    assert.ok(s instanceof Cls, `gameIdx ${gameIdx} -> ${Cls.name}`);
  });
  assert.throws(() => launchMinigame({ gameIdx: 11, winEvt: 1, loseEvt: 2 }), RangeError);
  assert.equal(VERDICT_TRIGGER, 0xff, 'dispatch trigger is 0xFF');
  assert.deepEqual(BLOCK_BUDGETS, vectors.blockBudgets);
});

test('rop4 host: win predicate ignores offset 8 (reads <=8 cells)', () => {
  assert.equal(blockPuzzleSolved([1, 4, 7, 2, 5, 8, 3, 6, 0]), true);
  assert.equal(blockPuzzleSolved([1, 4, 7, 2, 5, 8, 3, 6, 5]), true, '9th cell never read');
  let reads = 0;
  const probe = new Proxy([1, 4, 7, 2, 5, 8, 3, 6, 0], {
    get(t, k) { if (k !== 'length') reads += 1; return t[k]; },
  });
  blockPuzzleSolved(probe);
  assert.ok(reads <= 8, `predicate touches <=8 cells, saw ${reads}`);
});

test('rop4 host: init performs the transposed copy (board[ip+3k]=row[3ip+k])', () => {
  const row = patterns.rows[0];
  const s = new BlockPuzzleSession({ gameIdx: 0, winEvt: 21, loseEvt: 22, row });
  for (let ip = 0; ip < 3; ip += 1) {
    for (let k = 0; k < 3; k += 1) {
      assert.equal(s.board[ip + 3 * k], row[3 * ip + k], `cell ip=${ip} k=${k}`);
    }
  }
  const g = s.board.indexOf(0);
  assert.equal(s.gapA(), Math.floor(g / 3), '+0xf2 convention');
  assert.equal(s.gapB(), g % 3, '+0xf3 convention');
  assert.equal(s.moves, 20, 'idx0 budget');
  const s1 = new BlockPuzzleSession({ gameIdx: 1, winEvt: 1, loseEvt: 2, row });
  assert.equal(s1.moves, 10, 'idx1 budget');
});

// ---------------------------------------------------------------------------
// 1. Block puzzle driven to a WIN through the real module (idx0 + idx1).
// ---------------------------------------------------------------------------
test('rop4 host: block puzzle idx0 wins from real pattern row, resolve once -> d8', () => {
  const row = patterns.rows[0];
  const path = solveBlock(row, 0, 20);
  assert.ok(path, 'row 0 solvable within the 20-move budget');
  assert.ok(path.length <= 20, `path length ${path.length} fits budget`);
  const s = new BlockPuzzleSession({ gameIdx: 0, prompt: null, winEvt: 21, loseEvt: 22, row });
  for (const { a, b } of path) {
    assert.equal(s.resolveCount, 0, 'no early verdict mid-solve');
    assert.ok(s.moveTile(a, b), `press (${a},${b}) slides`);
  }
  assert.equal(s.isSolved(), true, 'board solved');
  assert.equal(s.fsm, 2, 'FSM2 won');
  assert.equal(s.resolveCount, 1, 'resolve fired exactly once');
  assert.deepEqual(s.dispatches, [{ trigger: 0xff, event: 21, bool: true }], 'WIN -> d8');
  assert.ok(!('bank' in s), 'verdict wrote no bank (no bank exists)');
  assert.equal(s.resolve(true), null, 'post-verdict resolve is a silent no-op');
  assert.equal(s.moveTile(0, 0), false, 'post-verdict input rejected');
});

test('rop4 host: block puzzle idx1 wins from real pattern row within 10 moves', () => {
  const row = patterns.rows[1];
  const path = solveBlock(row, 1, 10);
  assert.ok(path, 'row 1 solvable within the 10-move budget');
  const s = new BlockPuzzleSession({ gameIdx: 1, prompt: null, winEvt: 12, loseEvt: 13, row });
  for (const { a, b } of path) s.moveTile(a, b);
  assert.equal(s.isSolved(), true);
  assert.equal(s.resolveCount, 1);
  assert.deepEqual(s.dispatches, [{ trigger: 0xff, event: 12, bool: true }]);
});

test('rop4 host: block puzzle loses on move exhaustion, resolve once -> d9', () => {
  const s = new BlockPuzzleSession({ gameIdx: 0, prompt: null, winEvt: 21, loseEvt: 22, row: patterns.rows[0] });
  assert.equal(s.isSolved(), false, 'shipped scramble starts unsolved');
  // Oscillate the gap between two cells: 20 legal adjacent slides, never solving.
  let prev = null;
  for (let i = 0; i < 20; i += 1) {
    const ga = s.gapA();
    const gb = s.gapB();
    const target = prev ?? { a: ga === 0 ? 1 : ga - 1, b: gb };
    assert.ok(s.moveTile(target.a, target.b), `burn move ${i}`);
    prev = { a: ga, b: gb };
  }
  assert.equal(s.moves, 0, 'budget exhausted');
  assert.equal(s.isSolved(), false, 'oscillation never solves');
  assert.equal(s.fsm, 3, 'FSM3 lost');
  assert.equal(s.resolveCount, 1, 'resolve fired exactly once');
  assert.deepEqual(s.dispatches, [{ trigger: 0xff, event: 22, bool: false }], 'LOSE -> d9');
  assert.equal(s.resolve(false), null, 'no second verdict');
});

test('rop4 host: block touch bands port the binary immediates exactly', () => {
  const oy = 100;
  const ox = 50;
  assert.equal(bandMapY(oy + 0x21, oy), 2);
  assert.equal(bandMapY(oy + 0x20, oy), 1, 'edge is exclusive (>)');
  assert.equal(bandMapY(oy - 0x1e, oy), 1);
  assert.equal(bandMapY(oy - 0x1f, oy), 0, 'edge is exclusive (>)');
  assert.equal(bandMapY(oy - 0x5e, oy), 0, 'degenerate low edge');
  assert.equal(bandMapX(ox + 0x14, ox), 2);
  assert.equal(bandMapX(ox + 0x13, ox), 1);
  assert.equal(bandMapX(ox - 0x2b, ox), 1);
  assert.equal(bandMapX(ox - 0x2c, ox), 0);
  // No rounding rule baked in: centres-on-boundaries are left to the device pass.
  const s = new BlockPuzzleSession({ gameIdx: 0, winEvt: 1, loseEvt: 2, row: patterns.rows[0] });
  assert.equal(typeof s.injectTouch, 'function', 'injector exposed so tests drive past the fit');
});

// ---------------------------------------------------------------------------
// 2. DoorBlock: win path live, lose arm dead.
// ---------------------------------------------------------------------------
test('rop4 host: doorblock wins in order, resolve once -> d8; reject recovers', () => {
  const s = new DoorBlockSession({
    gameIdx: 4, winEvt: 21, loseEvt: 22,
    window: [
      { type: 0, orient: 1 },
      { type: 1, orient: 0 },
      { type: 2, orient: 1 },
    ],
  });
  assert.deepEqual(DOOR_FIXED_PAIRS, vectors.doorFixedPairs);
  // Wrong submit first: mismatch -> FSM4 reject -> back to FSM1, no verdict.
  s.injectCursorNext(); // cursor 1, needs (0,1) at progress 0: type 1 != 0
  s.injectSubmit();
  assert.equal(s.fsm, 1, 'reject returns to play');
  assert.equal(s.resolveCount, 0, 'reject fires no verdict');
  assert.equal(s.rejectPhase, 1);
  // Now consume all three pairs in order.
  s.injectCursorPrev(); // cursor 0: (0,1) matches
  s.injectSubmit();
  assert.equal(s.progress, 1);
  s.injectCursorNext(); // cursor 1: (1,0) matches
  s.injectSubmit();
  assert.equal(s.progress, 2);
  s.injectCursorNext(); // cursor 2: (2,1) matches
  s.injectSubmit();
  assert.equal(s.fsm, 5, 'FSM5 WIN');
  assert.equal(s.resolveCount, 1);
  assert.deepEqual(s.dispatches, [{ trigger: 0xff, event: 21, bool: true }], 'WIN -> d8');
});

test('rop4 host: doorblock lose arm is dead code, not a loss path', () => {
  const s = new DoorBlockSession({ gameIdx: 4, winEvt: 21, loseEvt: 22 });
  assert.throws(() => s.tryEnterFsm6(), /dead code/, 'FSM6 entry throws');
  assert.equal(s.resolveCount, 0, 'dead arm fires no verdict');
  assert.deepEqual(s.dispatches, [], 'nothing dispatched');
});

// ---------------------------------------------------------------------------
// 3. Lock: win path live, lose arm dead, decoy unwinnable.
// ---------------------------------------------------------------------------
test('rop4 host: lock parses groups stride-3 and wins R14L33R22 -> d8', () => {
  assert.deepEqual(parseLockPassword('R14L33R22').map((g) => [g.dir, g.d1, g.d2]),
    [['R', 1, 4], ['L', 3, 3], ['R', 2, 2]]);
  const s = new LockSession({ gameIdx: 10, winEvt: 23, loseEvt: 24, password: 'R14L33R22' });
  assert.equal(s.groupCount, 3, 'strlen/3 groups');
  const play = (dir, tens, ones) => {
    s.setAccTens(tens);
    while (s.wheelDigit !== ones) s.injectDigitUp();
    if (dir === 'L') s.injectTurnL(); else s.injectTurnR();
  };
  play('R', 1, 4);
  assert.equal(s.groupIdx, 1);
  assert.equal(s.resolveCount, 0);
  play('L', 3, 3);
  assert.equal(s.groupIdx, 2);
  play('R', 2, 2);
  assert.equal(s.groupIdx, 3);
  assert.equal(s.fsm, 2, 'FSM2 WIN');
  assert.equal(s.resolveCount, 1);
  assert.deepEqual(s.dispatches, [{ trigger: 0xff, event: 23, bool: true }], 'WIN -> d8');
});

test('rop4 host: lock lose arm dead; decoy lowercase never matches', () => {
  const s = new LockSession({ gameIdx: 10, winEvt: 23, loseEvt: 24, password: 'R14L33R22' });
  assert.throws(() => s.tryEnterFsm3(), /dead code/, 'FSM3 entry throws');
  const decoy = new LockSession({ gameIdx: 10, winEvt: 25, loseEvt: 25, password: 'r99l99r99' });
  assert.ok(decoy.groups.every((g) => g.dir === null), 'lowercase matches neither 0x4c nor 0x52');
  decoy.setAccTens(9);
  for (let i = 0; i < 9; i += 1) decoy.injectDigitUp();
  decoy.injectTurnR();
  decoy.injectTurnL();
  assert.equal(decoy.groupIdx, 0, 'decoy never advances');
  assert.equal(decoy.resolveCount, 0, 'decoy never verdicts (routes 25/25 host-side)');
});

// ---------------------------------------------------------------------------
// 4. Synchro: live win + miss lose; record save stays separate.
// ---------------------------------------------------------------------------
test('rop4 host: synchro idx5 wins at 3 rounds, save never auto-called', () => {
  assert.deepEqual(SYNCHRO_ROUND_CAPS, { 5: 3, 6: 5 });
  const answer = [3, 1, 4, 1, 5, 9, 2, 6];
  const s = new SynchroSession({ gameIdx: 5, winEvt: 12, loseEvt: 13, answer });
  assert.equal(s.lives, 5);
  assert.equal(s.gauge, -10001);
  const playRound = () => {
    for (let i = 0; i < s.len && s.resolveCount === 0; i += 1) s.injectDigit(answer[i]);
  };
  playRound(); // len 3 -> rounds 1, len 4
  assert.equal(s.roundsCompleted, 1);
  playRound(); // len 4 -> rounds 2, len 5
  assert.equal(s.roundsCompleted, 2);
  playRound(); // len 5 -> rounds 3 = cap -> WIN
  assert.equal(s.roundsCompleted, 3);
  assert.equal(s.resolveCount, 1);
  assert.deepEqual(s.dispatches, [{ trigger: 0xff, event: 12, bool: true }], 'WIN -> d8');
  assert.equal(s.saveCalled, false, 'resolve never calls the record save');
  assert.equal(s.savedRecord, null);
  assert.equal(s.resolve(true), null, 'no second verdict');
});

test('rop4 host: synchro loses on wrong prefix and on lives-out', () => {
  const s = new SynchroSession({ gameIdx: 5, winEvt: 12, loseEvt: 13, answer: [3, 1, 4, 1, 5] });
  s.injectDigit(9); // wrong first digit
  assert.equal(s.lives, 4, 'miss decrements lives');
  assert.equal(s.resolveCount, 0, 'single miss is not a verdict');
  for (let i = 0; i < 4; i += 1) s.injectDigit(9);
  assert.equal(s.lives, 0);
  assert.equal(s.fsm, 4, 'lives-out forces FSM4');
  assert.equal(s.resolveCount, 1);
  assert.deepEqual(s.dispatches, [{ trigger: 0xff, event: 13, bool: false }], 'LOSE -> d9');
});

test('rop4 host: synchro saveRecord is explicit and separate from resolve', () => {
  const s = new SynchroSession({ gameIdx: 6, winEvt: 21, loseEvt: 22, answer: [1] });
  const rec = s.saveRecord();
  assert.equal(s.saveCalled, true);
  assert.deepEqual(rec.popupIds, [0x55, 0x56, 0x57]);
  assert.equal(s.resolveCount, 0, 'saving is not a verdict');
});

// ---------------------------------------------------------------------------
// 5. MicroScope: no verdict by construction.
// ---------------------------------------------------------------------------
test('rop4 host: microscope advances wrap at the per-idx limit; no in-game resolve; clock finish arms d9', () => {
  const s = new MicroScopeSession({ gameIdx: 2, winEvt: 24, loseEvt: 25, variant: 1 });
  assert.deepEqual(s.pattern, MICROSCOPE_VARIANTS[1].bytes);
  assert.deepEqual(MICROSCOPE_VARIANTS.map((v) => v.bytes),
    vectors.microscopeVariants.map((v) => v.bytes));
  assert.equal(s.cellCode, 6, 'cell code = 5 + variant');
  assert.equal(s.focusLimit, 2, 'idx 2 limit is 2 (@0xacfdc: cmp r3,#2 beq keeps r3=2 — the census "limit 3 for idx 2/3" was wrong for idx 2)');
  assert.throws(() => s.resolve(), /no verdict/, 'resolve refuses: no in-game Result caller');
  assert.ok(s.injectAdvance() && s.injectAdvance(), 'two advances reach the idx-2 limit');
  assert.equal(s.focus, 2);
  assert.ok(s.injectPanRight() && s.injectPanLeft(), 'pans work in states 2/3');
  assert.ok(s.sfxLog.some((c) => c.soundId === 0x68c), 'pan sfx 0x68c (1676 @0xad050)');
  assert.ok(s.injectAdvance(), 'the next advance at the limit RESETS the viewer (@0xacff4-@0xacffc) — no dead end');
  assert.deepEqual([s.focus, s.state, s.patternIdx], [0, 0, 0], 'reset zeroes state/focus/pattern index');
  assert.equal(s.injectPanRight(), false, 'pans refuse outside states 2/3');
  const s3 = new MicroScopeSession({ gameIdx: 3, winEvt: 24, loseEvt: 25, variant: 0 });
  assert.equal(s3.focusLimit, 3, 'idx 3 limit is 3');
  assert.ok(s3.injectAdvance() && s3.injectAdvance() && s3.injectAdvance());
  assert.ok(s3.injectAdvance(), 'idx 3 wraps too');
  assert.equal(s3.focus, 0, 'the wrap lands at focus 0');
  assert.ok(s3.injectAdvance(), 'and the card cycles on');
  assert.equal(s3.focus, 1);
  // Clock contract (P4-D `clock-expiry-forces-minigame-lose`): the native
  // end is GameData::DrawTimer -> FinishMiniGame(false) (@0x928d4/@0x92924)
  // -> the d9 (LOSE) dispatch. finish(false) is the H1/timer4-side arm.
  const lose = s3.finish(false);
  assert.deepEqual(lose, { trigger: 0xff, event: 25, bool: false }, 'finish(false) dispatches d9 (no Result needed)');
  const out = s.closeWithoutVerdict();
  assert.deepEqual(out, { verdict: null, dispatched: null }, 'the port close (no native counterpart) still closes without dispatch');
  assert.deepEqual(s.dispatches, [], 'no in-game dispatch for the closed session');
  assert.equal(s.closeWithoutVerdict(), null, 'second close is a no-op');
});

// ---------------------------------------------------------------------------
// 6. KeyPad: stub that fails closed.
// ---------------------------------------------------------------------------
test('rop4 host: keypad stub fails closed; internals stay UNKNOWN', () => {
  assert.deepEqual(KEYPAD_SWITCH_ANSWERS, vectors.keypadSwitchAnswers);
  assert.ok(KEYPAD_UNKNOWNS.length > 0, 'unknowns listed, not guessed');
  const s = new KeyPadSession({ gameIdx: 8, winEvt: 29, loseEvt: 30, answer: '8363' });
  assert.throws(() => s.injectPad(), /UNKNOWN/);
  assert.throws(() => s.injectWheel(), /UNKNOWN/);
  assert.throws(() => s.injectTouch(), /UNKNOWN/);
  const closed = new KeyPadSession({ gameIdx: 8, winEvt: 29, loseEvt: 30, answer: '8363' });
  const d = closed.attempt('0000');
  assert.deepEqual(d, { trigger: 0xff, event: 30, bool: false }, 'wrong code loses (fails closed)');
  const open = new KeyPadSession({ gameIdx: 8, winEvt: 29, loseEvt: 30, answer: '8363' });
  assert.deepEqual(open.attempt('8363'), { trigger: 0xff, event: 29, bool: true });
  assert.equal(open.attempt('8363'), null, 'verdict still exactly once');
});

// ---------------------------------------------------------------------------
// 7. QTE: separate channel, same sink, win->da lose->db.
// ---------------------------------------------------------------------------
test('rop4 host: qte win->da, lose->db, polled before minigame, once only', () => {
  const win = new QteSession();
  win.start({ xPct: 0, yPct: 8, kind: 1, aux: 0, winEvt: 3, loseEvt: 2 });
  assert.equal(win.flag, false, '[+0x6e] cleared at init');
  win.tapInWindow();
  assert.deepEqual(win.finish(), { trigger: 0xff, event: 3, bool: true }, 'WIN -> da (+0x5b)');
  assert.equal(win.finish(), null, 'exactly once');
  const mash = new QteSession();
  mash.start({ xPct: 0, yPct: 8, kind: 4, aux: 0, winEvt: 5, loseEvt: 2 });
  mash.saturateGauge();
  assert.deepEqual(mash.finish(), { trigger: 0xff, event: 5, bool: true });
  const lose = new QteSession();
  lose.start({ xPct: 0, yPct: 8, kind: 1, aux: 0, winEvt: 3, loseEvt: 2 });
  assert.deepEqual(lose.finish(), { trigger: 0xff, event: 2, bool: false }, 'timeout -> db (+0x5c)');
});
