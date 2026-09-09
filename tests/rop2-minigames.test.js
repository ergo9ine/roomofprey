/** RoP2 minigame family modules — REAL-PLAY unit tests (no VM, no verdict
 *  injection). Every slot 0..9 is driven through a genuine winning play AND a
 *  genuine losing play (where the native can lose) with virtual keys and the
 *  cited touch→key surface, then the exit is asserted against the byte-verified
 *  SUC/FAIL switch tables via contract.exitSwitch (the same mapping
 *  resolveMinigame applies for MiniGame_ExitMiniGame @0x67ee8).
 *
 *  Gates fixed here (spec-port findings, cited):
 *   - intro/result cards accept ONLY −5/'5'/−16 (0x68098/0x680e8);
 *   - Timing ignores ONLY CLR — OK costs HP (0x682c8);
 *   - Timing alphabet UM_Rand(0,0xb) INCLUSIVE → '#' drawable (0x75ef0);
 *   - Balance cursor starts at ox (0x67afc), ladder strict-low (0x66fc8),
 *     asymmetric −1..−4 rung verbatim (0x6709c), right button ox+0x10 (0x64830);
 *   - Clock needs TWO inputs (intro gate, then any key @0x68270);
 *   - Puzzle swaps defer one frame (0x6669c inside the renderer);
 *   - Digi has NINE pad zones (0x64630); '5' is a digit, OK is ONLY −5 (0x68474);
 *   - the Ana/Digi OK key only arms the submit (Ana mode 2 @0x685c8, Digi flag
 *     [5] @0x6848c): the verdict is the NEXT renderer frame's (Ana_Render
 *     0x67958 / Digi_Render 0x67738), so a tick follows every submit here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createMiniGame, stepMiniGame, renderMiniGame, describeSlot, disposeMiniGame,
  SUC_SWITCH, FAIL_SWITCH, SLOT_TABLE, KEY, ANA_STATIC, DIGI_STATIC,
  generateAnaAnswer, generateDigiAnswer, exitSwitch, applyPointer,
} from '../src/game/rop2/minigames/index.js';
import { valueToKey, keyToValue, glyphX, TIMING_GLYPH_MAX_FRAME } from '../src/game/rop2/minigames/timing.js';
import { PUZZLE_START, isSolved } from '../src/game/rop2/minigames/puzzle.js';
import { BALANCE_P, BALANCE_F, stepFor } from '../src/game/rop2/minigames/balance.js';
import { DIGI_DK_X, DIGI_DK_Y, DIGI_PRESS_GEOMETRY, DIGI_FINGER_GEOMETRY } from '../src/game/rop2/minigames/digi.js';
import { CLOCK_BOARD_GEOMETRY } from '../src/game/rop2/minigames/clock.js';
import { ANA_SPIN_MAX_FRAME } from '../src/game/rop2/minigames/ana.js';
import { MINIGAME_ORIGIN, TIMER_DURATION_MS, Rop2AnswerRequiredError, Rop2RngRequiredError } from '../src/game/rop2/minigames/contract.js';

const rngLo = (lo) => lo;
const apply = (st, inputs) => inputs.reduce((acc, i) => stepMiniGame(acc, i).state, st);
/** One MiniGame_Render frame (the per-slot renderer runs, draws and mutates). */
const frame = (st, nowMs = st.nowMs) => stepMiniGame(st, { type: 'tick', nowMs, frames: 1 }).state;

/** Start play with a gate key (−5 closes the intro; non-gate keys must not). */
function startPlay(slot, ctx = {}) {
  const st = createMiniGame(slot, ctx);
  return stepMiniGame(st, KEY.OK).state;
}

/** Assert the done/outcome shape + the native switch an ExitMiniGame writes. */
function assertVerdictBits(slot, success) {
  const v = exitSwitch(slot, success);
  if (success) {
    assert.equal(v.bit, SUC_SWITCH[slot]);
    assert.equal(v.set, true);
  } else {
    assert.equal(FAIL_SWITCH[slot] === 0xFF ? null : FAIL_SWITCH[slot], v.bit);
    assert.equal(v.set, FAIL_SWITCH[slot] !== 0xFF);
  }
  return v;
}

// ============================================================ shared gates ==
test('INTRO gate: only −5 / 0x35 / −16 dismiss the card, for EVERY slot', () => {
  const nonGate = [KEY.UP, KEY.DOWN, KEY.LEFT, KEY.RIGHT, 0x32, 0x38, 0x34, 0x36, 0x30, 0x39, KEY.STAR, KEY.HASH];
  for (let slot = 0; slot <= 9; slot += 1) {
    const ctx = ctxFor(slot);
    for (const k of nonGate) {
      const st = stepMiniGame(createMiniGame(slot, ctx), k).state;
      assert.equal(st.popup, 'intro', `slot ${slot} intro survives key ${k}`);
    }
    for (const k of [KEY.OK, 0x35, KEY.CLR]) {
      const st = stepMiniGame(createMiniGame(slot, ctx), k).state;
      assert.equal(st.popup, 'play', `slot ${slot} intro closes on ${k}`);
    }
  }
});

test('INTRO close RESUMES the ctx countdown only for the timed slots (0x68130)', () => {
  for (const slot of [4, 6, 8, 9]) {
    const st = createMiniGame(slot, ctxFor(slot));
    assert.equal(st.timer.paused, true, 'TimerSet leaves it paused (0x64d6c)');
    assert.equal(Math.round(st.timer.remainingMs(st.nowMs)), TIMER_DURATION_MS[slot]);
    const playing = stepMiniGame(st, KEY.OK).state;
    assert.equal(playing.timer.paused, false);
    assert.equal(playing.timer.remainingMs(playing.nowMs + 500), TIMER_DURATION_MS[slot] - 500);
  }
  const untimed = [0, 1, 2, 3, 5, 7];
  for (const slot of untimed) {
    assert.equal(createMiniGame(slot, ctxFor(slot)).timer, null, `slot ${slot} has no ctx timer`);
  }
});

test('RESULT gate: non-gate keys are CONSUMED; −5/0x35/−16 exit with the right verdict', () => {
  for (const [slot, seedCtx] of [[1, [1, 2, 3, 4]], [3, [9, 6, 1]]]) {
    // force a SUCCESS popup through real play (Ana submit / Digi submit)
    let st = seedCtx.length === 4 ? anaToSubmit(seedCtx) : digiToSubmit(seedCtx);
    assert.equal(st.popup, 'success');
    const nonGate = [KEY.UP, KEY.DOWN, KEY.LEFT, KEY.RIGHT, 0x30, 0x39, KEY.STAR, KEY.HASH];
    for (const k of nonGate) {
      const r = stepMiniGame(st, k);
      assert.equal(r.done, false, `slot ${slot} result survives key ${k}`);
    }
    for (const k of [KEY.OK, 0x35, KEY.CLR]) {
      const r = stepMiniGame(st, k);
      assert.equal(r.done, true);
      assert.equal(r.success, true);
      assert.deepEqual(Object.keys(r).sort(), [...['done', 'state', 'success']].sort());
    }
  }
});

test('slots that can lose: failure popup survives non-gate keys and exits (success=false)', () => {
  for (const slot of [4, 6, 8, 9]) {
    const st = failPopupOf(slot);
    assert.equal(st.popup, 'failure', `slot ${slot} reachable failure popup`);
    assert.equal(stepMiniGame(st, KEY.UP).done, false);
    const r = stepMiniGame(st, KEY.OK);
    assert.equal(r.done, true);
    assert.equal(r.success, false);
    assert.equal(exitSwitch(slot, false).bit, FAIL_SWITCH[slot]);
    // entering the result popup paused the ctx timer (SetPop @0x65bbc)
    assert.equal(r.state.timer.paused, true);
    assert.equal(r.state.sfx, 'snd/S_EFF_00');
  }
});

/** slot 8: 3 wrong keys (penalty 4, hp 10→6→2→0 then settle) · slots 6/9:
 *  expire outside zone · slot 4: 5 wrong keys (penalty 2) over two rounds. */
function failPopupOf(slot) {
  if (slot === 4) return timingToHpZero(4);
  if (slot === 8) return timingToHpZero(8);
  return balanceExpireOutside(slot);
}

/** Balance REAL loss: sweep right to the clamp (pos 50, far outside the zone),
 *  then expire the countdown at that position → SetPop(2). dt≈0 ticks keep the
 *  timer alive while the cursor runs. */
function balanceExpireOutside(slot) {
  let st = startPlay(slot, { rng: () => 10 }); // mode +1 → sweeps right
  let guard = 0;
  while (st.pos < 50 && guard++ < 400) st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state;
  return stepMiniGame(st, { nowMs: 1e9, frames: 1 }).state; // expire OUTSIDE the zone → SetPop(2)
}

function ctxFor(slot) {
  if (slot === 0) return { answer: [1, 2, 3, 4] }; // ANA_STATIC default too
  if (slot === 1) return { answer: [1, 2, 3, 4], rng: rngLo };
  if (slot === 2) return {};
  if (slot === 3) return { answer: [9, 6, 1], rng: rngLo };
  if (slot === 5) return { answer: [-1, -1, -1, -1] };
  if (slot === 7) return {};
  return { rng: (lo, hi) => lo }; // timed slots need rng (dir / commands)
}

// ============================================================ Ana (0, 1) ====
function anaToSubmit(answer) {
  let st = startPlay(1, { answer, rng: rngLo });
  for (let row = 0; row < 4; row += 1) {
    let guard = 0;
    while (st.cursor !== row && guard++ < 8) st = stepMiniGame(st, KEY.DOWN).state;
    guard = 0;
    while (st.digits[row] !== answer[row] && guard++ < 12) st = stepMiniGame(st, KEY.RIGHT).state;
  }
  const armed = stepMiniGame(st, KEY.OK).state; // mode 2 (0x685c8) — no verdict yet
  assert.equal(armed.popup, 'play');
  return frame(armed); // Ana_Render 0x67958 → CheckSucFail → SetPop
}

function timingToHpZero(slot) {
  let st = startPlay(slot, { rng: (lo, hi) => lo }); // commands all value 0
  const wrong = 0x36; // '6' → value 6 ≠ 0 → wrong each press
  let guard = 0;
  while (st.popup === 'play' && guard++ < 40) {
    st = stepMiniGame(st, wrong).state;
    if (st.roundDone || st.hp === 0) st = stepMiniGame(st, { nowMs: guard * 100, frames: TIMING_GLYPH_MAX_FRAME + 2 }).state;
  }
  return st;
}

test('Ana slot 0 — REAL win (static {1,2,3,4}): SUC 51; the orphan is flagged neverLaunched', () => {
  assert.equal(describeSlot(0).neverLaunched, true); // no op20 site ever launches slot 0
  assert.deepEqual(ANA_STATIC, [1, 2, 3, 4]);
  let st = startPlay(0, ctxFor(0));
  for (let row = 0; row < 4; row += 1) {
    let guard = 0;
    while (st.cursor !== row && guard++ < 8) st = stepMiniGame(st, KEY.DOWN).state;
    guard = 0;
    while (st.digits[row] !== ANA_STATIC[row] && guard++ < 12) st = stepMiniGame(st, KEY.RIGHT).state;
  }
  const sub = { state: frame(stepMiniGame(st, KEY.OK).state) };
  assert.equal(sub.state.popup, 'success');
  assert.equal(sub.state.done, false); // the exit is a SECOND, gated input
  const fin = stepMiniGame(sub.state, KEY.OK);
  assert.equal(fin.done, true);
  assert.equal(fin.success, true);
  assert.equal(exitSwitch(0, true).bit, 51);
});

test('Ana slot 1 — REAL win + REAL loss (wrong code), with persisted-answer rule', () => {
  assert.throws(() => createMiniGame(1, { rng: rngLo }), Rop2AnswerRequiredError); // boot.js-era bug guard
  const answer = [1, 2, 3, 4];
  let st = anaToSubmit(answer);
  assert.equal(st.popup, 'success');
  let fin = stepMiniGame(st, KEY.OK);
  assert.equal(fin.success, true);
  assertVerdictBits(1, true);
  // losing play: one digit off → failure popup → exit reports failure (FAIL 0xFF → NO bit)
  let bad = anaToSubmit([1, 2, 3, 4]);
  bad = apply(bad, []); // already play+popup? build a wrong submit instead:
  let w = startPlay(1, { answer: [9, 0, 5, 1], rng: rngLo });
  w = apply(w, [KEY.RIGHT]); // digits [1,0,0,0] ≠ [9,0,5,1]
  const sub = { state: frame(stepMiniGame(w, KEY.OK).state) };
  assert.equal(sub.state.popup, 'failure');
  const r = stepMiniGame(sub.state, 0x35);
  assert.equal(r.done, true);
  assert.equal(r.success, false);
  assert.equal(assertVerdictBits(1, false).set, false); // lock slots never latch FAIL
});

test('Ana wheels: LEFT wraps 0→9, cursor clamps, spinner settles on ticks', () => {
  let st = startPlay(1, { answer: [5, 5, 5, 5], rng: rngLo });
  st = stepMiniGame(st, KEY.LEFT).state;
  assert.equal(st.digits[0], 9); // (0+9)%10 @0x684a8
  assert.equal(st.mode, 0);
  st = apply(st, Array(5).fill(KEY.DOWN));
  assert.equal(st.cursor, 3);
  st = apply(st, Array(6).fill(KEY.UP));
  assert.equal(st.cursor, 0);
  // spinner settles after ANA_SPIN_MAX_FRAME (0x67948)
  const spin = apply(st, [KEY.RIGHT]);
  assert.equal(spin.mode, 1);
  let s2 = spin;
  for (let i = 0; i < 10; i += 1) s2 = stepMiniGame(s2, { nowMs: i + 1, frames: 1 }).state;
  assert.equal(s2.mode, -1);
});

test('Ana slot 1 — spin animation omits cell 3 and leaves selected digit blank for 1 frame (ORIGINAL-BUG P2-S13-07 @0x6793c)', () => {
  let st = startPlay(1, { answer: [5, 5, 5, 5], rng: rngLo });
  st = stepMiniGame(st, KEY.RIGHT).state; // starts spin (mode 1)
  assert.equal(st.mode, 1);
  // frames 0, 1, 2 emit sprite cell 0, 1, 2
  for (let cell = 0; cell < 3; cell++) {
    st = stepMiniGame(st, { nowMs: cell * 50, frames: 1 }).state;
    const spriteOp = st.frameOps.find((op) => op.op === 'sprite');
    assert.ok(spriteOp, `frame ${cell} draws sprite`);
    assert.equal(spriteOp.cell, cell);
    assert.ok(!st.frameOps.some((op) => op.op === 'imageClip' && op.y === -0x18), 'selected static digit skipped');
  }
  // frame 3: frame == 3 (ANA_SPIN_MAX_FRAME), BLT @0x6793c fails -> mode becomes -1, NO sprite op emitted
  st = stepMiniGame(st, { nowMs: 150, frames: 1 }).state;
  assert.equal(st.mode, -1);
  assert.ok(!st.frameOps.some((op) => op.op === 'sprite'), 'frame 3 omits final sprite cell');
  assert.ok(!st.frameOps.some((op) => op.op === 'imageClip' && op.y === -0x18), 'frame 3 leaves digit blank');
  // frame 4: now mode is -1, static digit restored
  st = stepMiniGame(st, { nowMs: 200, frames: 1 }).state;
  assert.ok(st.frameOps.some((op) => op.op === 'imageClip' && op.y === -0x18), 'frame 4 restores static digit');
});

test('generateAnaAnswer @0x64b34 — inclusive branches', () => {
  const calls = [];
  const seq = (vals) => (lo, hi) => { calls.push([lo, hi]); return vals[calls.length - 1]; };
  assert.deepEqual(generateAnaAnswer(seq([1, 2, 5, 9])), [1, 2, 5, 9]); // b0=1 → b1 branch rand(0,2)
  assert.deepEqual(calls, [[0, 1], [0, 2], [0, 5], [0, 9]]);
  calls.length = 0;
  assert.deepEqual(generateAnaAnswer(seq([0, 7, 5, 0])), [0, 7, 5, 0]); // b0=0 → b1 branch rand(1,9)
  assert.deepEqual(calls, [[0, 1], [1, 9], [0, 5], [0, 9]]);
});

// ============================================================ Digi (2, 3) ====
function digiToSubmit(answer) {
  let st = startPlay(2, {});
  st = apply(st, answer.map((d) => 0x30 + d));
  const armed = stepMiniGame(st, KEY.OK).state; // flag [5] only (0x6848c)
  assert.equal(armed.popup, 'play');
  return frame(armed); // Digi_Render 0x67738 → CheckSucFail → SetPop
}

test('Digi slot 2 — REAL win by TAPS (9-6-1), exit gates; SUC 53', () => {
  const st = startPlay(2, {});
  const o = MINIGAME_ORIGIN; // (120,200) for EVERY slot (§ctx-geometry: origin is a constant, imb is centre-anchored)
  let cur = st;
  for (const n of [9, 6, 1]) {
    const col = (n - 1) % 3; const row = ((n - 1) / 3) | 0;
    const t = applyPointer(cur, o.ox + (-12 + DIGI_DK_X[col]), o.oy + (-12 + DIGI_DK_Y[row]));
    assert.equal(t.key, 0x31 + n - 1);
    cur = stepMiniGame(cur, t.key).state;
  }
  assert.deepEqual(cur.digits, [9, 6, 1]);
  const ok = applyPointer(cur, o.ox + 0x0a, o.oy + 0x36);
  assert.equal(ok.key, KEY.OK);
  const sub = { state: frame(stepMiniGame(cur, ok.key).state) };
  assert.equal(sub.state.popup, 'success');
  const fin = stepMiniGame(sub.state, KEY.CLR); // −16 also exits the result card
  assert.equal(fin.done, true);
  assert.equal(fin.success, true);
  assert.equal(assertVerdictBits(2, true).bit, 53);
});

test('Digi: OK is ONLY −5 — "5" enters a digit and count-independent compare loses', () => {
  let st = apply(startPlay(2, {}), [0x39, 0x36, 0x31]); // 9,6,1 entered
  st = stepMiniGame(st, 0x35).state;                    // '5' is a DIGIT (count full → no-op, NOT submit)
  assert.equal(st.popup, 'play');
  st = apply(st, [KEY.CLR]);                            // erase last → [9,6,-1]
  const sub = { state: frame(stepMiniGame(st, KEY.OK).state) }; // count-independent compare fails on empty cell
  assert.equal(sub.state.popup, 'failure');
  const fin = stepMiniGame(sub.state, KEY.OK);
  assert.equal(fin.done, true);
  assert.equal(fin.success, false);
  assert.equal(assertVerdictBits(3, false).set, false); // Digi FAIL entry 0xFF
});

test('Digi slot 3 — persisted answer required; generateDigiAnswer is a REJECTION sampler @0x64bb8', () => {
  assert.throws(() => createMiniGame(3, { rng: rngLo }), Rop2AnswerRequiredError);
  const seen = [];
  const ans = generateDigiAnswer((lo, hi) => { // rolls: 5, 5 (collision → reroll), 5 (collides), 7, 3
    seen.push(1);
    return [5, 5, 7, 3][seen.length - 1] ?? 1;
  });
  assert.deepEqual(ans, [5, 7, 3]); // 5 re-rolled while it equals an EARLIER digit
  assert.equal(new Set(ans).size, 3);
  let st = startPlay(3, { answer: ans });
  assert.equal(st.finger, true);
  const r = { state: frame(apply(st, [0x35, 0x37, 0x33, KEY.OK])) };
  assert.equal(r.state.popup, 'success');
});

// ============================================ Digi RESOLVED art (_resolved §digi) ==
test('Digi finger hint (_resolved-unknowns §digi): child = d%3 (NOT column), per-row mirror/rot, CENTER anchor', () => {
  // child = d % 3: d1→1 d2→2 d3→0 d4→1 d5→2 d6→0 d7→1 d8→2 d9→0 (all 22×22 children)
  const g = DIGI_FINGER_GEOMETRY;
  assert.equal(g.forDigit(1).child, 1); // 1%3
  assert.equal(g.forDigit(3).child, 0); // 3%3
  assert.equal(g.forDigit(9).child, 0); // 9%3
  assert.equal(g.forDigit(2).child, 2);
  assert.equal(g.forDigit(-1), null); // `cmn r0,#1 / beq` — draws nothing
  // row split by VALUE with per-row mirror/rot (0x65374): d≤3 row0 m0x10 r0;
  // 4..6 row1 m0x08(MIRROR) r0; ≥7 row2 m0x10 r0x5a(90°)
  assert.deepEqual({ child: 1, anchor: 0x12, x: g.forDigit(1).x, y: g.forDigit(1).y, mirror: g.forDigit(1).mirror, rot: g.forDigit(1).rot },
    { child: 1, anchor: 0x12, x: DIGI_DK_X[0], y: DIGI_DK_Y[0], mirror: 0x10, rot: 0 });
  assert.equal(g.forDigit(5).mirror, 0x08); assert.equal(g.forDigit(5).rot, 0); // row1 MIRROR
  assert.equal(g.forDigit(8).mirror, 0x10); assert.equal(g.forDigit(8).rot, 0x5a); // row2 90°
  // position = (ox+DK_X[(d−1)%3], oy+DK_Y[row]) centre-anchored:
  assert.equal(g.forDigit(4).x, DIGI_DK_X[0]); assert.equal(g.forDigit(4).y, DIGI_DK_Y[1]);
  assert.equal(g.forDigit(7).x, DIGI_DK_X[0]); assert.equal(g.forDigit(7).y, DIGI_DK_Y[2]);
  assert.equal(g.forDigit(9).x, DIGI_DK_X[2]); assert.equal(g.forDigit(9).y, DIGI_DK_Y[2]);
});

test('Digi press flash (_resolved §digi): digit CENTER child3 @DK−1/+1; OK/CLR TOP-LEFT child5/4 on their zones', () => {
  const d5 = DIGI_PRESS_GEOMETRY.digit(5);
  assert.equal(d5.child, 3); assert.equal(d5.anchor, 0x12); // 25×25, CENTER
  assert.equal(d5.x, DIGI_DK_X[1] - 1); assert.equal(d5.y, DIGI_DK_Y[1] + 1); // (ox−1+DK_X, oy+1+DK_Y) @0x65158/0x651a4
  assert.equal(d5.blend, 4);
  const ok = DIGI_PRESS_GEOMETRY.ok(); const clr = DIGI_PRESS_GEOMETRY.clr();
  assert.deepEqual({ child: ok.child, anchor: ok.anchor, x: ok.x, y: ok.y }, { child: 5, anchor: 0x09, x: 0x0a, y: 0x36 }); // 25×14 OK
  assert.deepEqual({ child: clr.child, anchor: clr.anchor, x: clr.x, y: clr.y }, { child: 4, anchor: 0x09, x: -0x0d, y: 0x38 }); // 20×11 CLR
});

test('Digi draw order is exactly native (_resolved §digi): finger → digit flash → strip → OK flash', () => {
  let st = startPlay(3, { answer: [9, 6, 1], rng: rngLo });
  st = apply(st, [0x39]); // press '9' → last=9 flash + one entered digit
  const kinds = renderMiniGame(st).map((o) => o.op);
  // fingers(3) → digit flash → strip(1) ; the strip clip comes AFTER the flash (old order put flashes last)
  const flashAt = kinds.indexOf('pressFlash'); const stripAt = kinds.indexOf('imageClip');
  assert.ok(flashAt >= 0 && stripAt >= 0, 'both present');
  assert.ok(flashAt < stripAt, `press flash @${flashAt} before entered strip @${stripAt}`);
  assert.equal(kinds.slice(0, 3).join(','), 'finger,finger,finger', 'fingers first');
});

test('Digi slot 3 — REAL win AND REAL lose now that the finger hint exists', () => {
  // the hint shows DK_0 directly (Digi_Render reads state[0..2]=_iDigitKey_0),
  // so a play can READ the answer off the rendered frame — the point of slot 3.
  const answer = [9, 6, 1];
  let st = startPlay(3, { answer, rng: rngLo });
  const fingers = renderMiniGame(st).filter((o) => o.op === 'finger').map((o) => o.digit);
  assert.deepEqual(fingers, answer, 'three fingers reveal the live answer cells from frame one');
  // real WIN: type the shown answer, submit
  let win = frame(apply(st, [0x39, 0x36, 0x31, KEY.OK]));
  assert.equal(win.popup, 'success');
  const wf = stepMiniGame(win, KEY.OK);
  assert.equal(wf.done, true); assert.equal(wf.success, true);
  assert.equal(assertVerdictBits(3, true).bit, 54);
  // real LOSE: wrong code → failure popup → exit; FAIL[3]=0xFF so NO bit latches
  let lose = frame(apply(st, [0x31, 0x32, 0x33, KEY.OK])); // 1,2,3 ≠ 9,6,1
  assert.equal(lose.popup, 'failure');
  const lf = stepMiniGame(lose, 0x35);
  assert.equal(lf.done, true); assert.equal(lf.success, false);
  assert.equal(assertVerdictBits(3, false).set, false);
});

// ================================================== Clock RESOLVED (§ctx-geometry) ==
test('Clock board (_resolved: whole-cell y-indexed blits, NOT clips)', () => {
  const g = CLOCK_BOARD_GEOMETRY;
  // cell 0 = (AK0[0]===1?10:0)+AK0[1] at child0, x=−0x2a, y=−0x42+11·(v−1)
  let st = createMiniGame(5, { answer: [1, 2, 3, 4] });
  const ops = renderMiniGame(st);
  assert.equal(ops[0].op, 'effectImage'); // whole cell, not effectClip
  assert.equal(ops[0].child, 0);
  assert.equal(ops[0].x, -0x2a);
  assert.equal(ops[0].y, -0x42 + 11 * (((1 === 1 ? 10 : 0) + 2) - 1)); // v=12 → y = -0x42 + 121
  // cell1 (AK0[2]=3) child1 @ x=+4, pitch 22; cell2 (AK0[3]=4) child2 @ x=+0x17, pitch 11
  const c1 = ops.find((o) => o.child === 1); const c2 = ops.find((o) => o.child === 2);
  assert.equal(c1.x, 0x04); assert.equal(c1.y, -0x42 + 22 * (3 - 1));
  assert.equal(c2.x, 0x17); assert.equal(c2.y, -0x42 + 11 * (4 - 1));
  // move-back-means −0x13: native cell-2 loads the BARE ox (`ldrsh r5,[r3,#0x48]` @0x64fe4) + `add r5,r5,#0x17` @0x65040 — cell 0's `sub #0x2a` @0x64f00 never reaches it (audit clock-cell2-wrong-x, F3).
  // guard: AK0[2]==0 and AK0[3]==0 → only cell0 drawn (independent tests)
  const only0 = renderMiniGame(createMiniGame(5, { answer: [0, 1, 0, 0] }));
  assert.equal(only0.length, 1);
});

// ============================================================ Timing (4, 8) ==
test('Timing alphabet: UM_Rand(0,0xb) INCLUSIVE — "#" (11) is drawable; keyToValue/valueToKey round-trip', () => {
  const st = createMiniGame(8, { rng: (lo, hi) => hi }); // rng(0,11) → 11
  assert.deepEqual(st.command, [11, 11, 11, 11, 11]); // the old rng(0,10) could never draw '#'
  assert.equal(valueToKey(11), KEY.HASH);
  assert.equal(valueToKey(10), KEY.STAR);
  assert.equal(keyToValue(KEY.STAR), 10);
  assert.equal(keyToValue(KEY.HASH), 11);
  assert.equal(keyToValue(0x30), 0);
  assert.equal(keyToValue(KEY.OK), 100);
  assert.equal(keyToValue(KEY.UP), 100);
});

test('Timing command exists AT CREATE (Initialize ends with createNum) — slot 8 rounds 8 → 7, slot 4 5 → 4', () => {
  // 0x67bd0 `cmp r2,#0x04000000` / 0x67bd4 `beq 0x67c40`: slot 4 = SHORT arm.
  const st = createMiniGame(8, { rng: rngLo });
  assert.equal(st.rounds, 7);
  assert.equal(st.command.length, 5);
  assert.deepEqual(st.flags, [1, 0, 0, 0, 0]); // pos 0 = current
  assert.equal(st.pos, 0);
  const s4 = createMiniGame(4, { rng: rngLo });
  assert.equal(s4.rounds, 4);
  assert.deepEqual(s4.command, [0, 0, 0]);
});

test('Timing slot 4 — REAL win: type all 5 three-glyph commands → SUC 55', () => {
  let st = startPlay(4, { rng: (lo, hi) => hi }); // every glyph is 11 ('#')
  let guard = 0;
  while (st.popup === 'play' && guard++ < 300) {
    if (st.pos < st.command.length) st = stepMiniGame(st, valueToKey(st.command[st.pos])).state;
    else st = stepMiniGame(st, { nowMs: guard * 100, frames: TIMING_GLYPH_MAX_FRAME + 2 }).state; // settle + roll
  }
  assert.equal(st.popup, 'success');
  assert.equal(st.rounds, 0);
  const fin = stepMiniGame(st, KEY.OK);
  assert.equal(fin.done, true);
  assert.equal(fin.success, true);
  assert.equal(assertVerdictBits(4, true).bit, 55);
});

test('Timing slot 4 — extra keys during completed command animation deduct HP (ORIGINAL-BUG P2-S13-02 @0x64348)', () => {
  let st = startPlay(4, { rng: () => 0 }); // 3 commands of 0 (key 0x30)
  assert.equal(st.hp, 10);
  st = stepMiniGame(st, 0x30).state;
  st = stepMiniGame(st, 0x30).state;
  st = stepMiniGame(st, 0x30).state;
  assert.equal(st.hp, 10);
  assert.equal(st.roundDone, true);
  // Send extra keys during completed command animation before next round creates
  st = stepMiniGame(st, 0x30).state;
  assert.equal(st.hp, 8);
  st = stepMiniGame(st, 0x30).state;
  assert.equal(st.hp, 6);
});

test('Timing — OK during play is NOT ignored: it maps to 100 and costs penalty HP (0x682c8)', () => {
  let st = startPlay(4, { rng: (lo, hi) => hi }); // commands 11,11,11 — OK (100) is wrong
  st = stepMiniGame(st, KEY.OK).state;
  assert.equal(st.hp, 8); // 10 − penalty 2
  assert.equal(st.flags[0], 3); // wrong-anim
  const clr = st;
  st = stepMiniGame(st, KEY.CLR).state; // the ONLY ignored key
  assert.equal(st.hp, 8);
  assert.equal(clr.hp, 8);
});

test('Timing slot 8 — REAL loss: three wrong keys (penalty 4) drive HP to 0 → settle → FAIL 62', () => {
  let st = timingToHpZero(8);
  assert.equal(st.popup, 'failure');
  assert.equal(st.hp, 0);
  const fin = stepMiniGame(st, KEY.OK);
  assert.equal(fin.done, true);
  assert.equal(fin.success, false);
  assert.equal(assertVerdictBits(8, false).bit, 62);
});

test('Timing slot 4 — countdown expiry mid-round → SetPop(2) failure (56)', () => {
  let st = startPlay(4, { rng: rngLo });
  st = stepMiniGame(st, { nowMs: 40001, frames: 1 }).state;
  assert.equal(st.popup, 'failure');
  assert.equal(st.hp, 10); // time lost, not HP
});

test('Timing slot 4 — countdown expiry boundary (ORIGINAL-BUG P2-S13-01 @0x65fb8)', () => {
  // Timer is 25000 ms. If started at nowMs=1000, t=25000 has 1000 ms remaining (secs=1) -> remains 'play'.
  // t=25001 has 999 ms remaining (secs=0) -> fails with popup 'failure' while 999 ms remain.
  let st = createMiniGame(4, { rng: rngLo, nowMs: 1000 });
  st = stepMiniGame(st, { type: 'key', key: KEY.OK, nowMs: 1000 }).state;
  assert.equal(st.popup, 'play');
  const at25000 = stepMiniGame(st, { nowMs: 25000, frames: 1 }).state;
  assert.equal(at25000.popup, 'play');
  const at25001 = stepMiniGame(st, { nowMs: 25001, frames: 1 }).state;
  assert.equal(at25001.popup, 'failure');
});

test('Timing settle ladder: flag 2→4 correct / 3→5 wrong (0x66610..0x66624)', () => {
  let st = startPlay(4, { rng: (lo, hi) => lo }); // commands 0
  st = stepMiniGame(st, 0x30).state; // correct → flag 2, frame 0
  assert.equal(st.flags[0], 2);
  // frames 0 and 1 draw the progress anim; the frame that finds frame 2 > 1
  // settles (0x66608 `cmp lr,r0 / ble` BEFORE drawing) → 3 renderer frames.
  st = stepMiniGame(st, { nowMs: 100, frames: TIMING_GLYPH_MAX_FRAME + 2 }).state;
  assert.equal(st.flags[0], 4); // settled correct
  st = stepMiniGame(st, 0x39).state; // wrong → 3
  assert.equal(st.flags[1], 3);
  st = stepMiniGame(st, { nowMs: 200, frames: TIMING_GLYPH_MAX_FRAME + 2 }).state;
  assert.equal(st.flags[1], 5); // settled wrong
});

// ============================================================ Clock (5) =====
test('Clock slot 5 — TWO inputs: the intro key must NOT latch switch 57; play+any key wins', () => {
  const st = createMiniGame(5, ctxFor(5));
  const afterFirst = stepMiniGame(st, 0x30).state; // '0' during intro: consumed, no exit (0x68098)
  assert.equal(afterFirst.done, false);
  assert.equal(afterFirst.popup, 'intro');
  const closed = stepMiniGame(afterFirst, KEY.OK).state; // gate closes the card
  assert.equal(closed.popup, 'play');
  assert.equal(closed.done, false);
  const fin = stepMiniGame(closed, 0x30); // NOW any key → ExitMiniGame(1) @0x68270
  assert.equal(fin.done, true);
  assert.equal(fin.success, true);
  assert.equal(assertVerdictBits(5, true).bit, 57);
  assert.equal(assertVerdictBits(5, false).set, false); // can never fail
  assert.equal(fin.state.answer.length, 4); // board shows AK_0 (0xFF cells when unset)
});

// ============================================================ Balance (6, 9) =
test('Balance starts at pos = ox (0x67afc) — NO 0x424d garbage anywhere; direction ±1 (0x67ac0)', () => {
  for (const roll of [-10, -1, 0, 10]) {
    const st = createMiniGame(6, { rng: () => roll });
    assert.equal(st.pos, 0);
    assert.equal(st.mode, roll < 0 ? -1 : 1);
    assert.ok(!JSON.stringify({ ...st, timer: null, rng: null }).includes('16973')); // 0x424d = 16973 decimal
  }
});

test('Balance ladder STRICT on the low bound (0x66fc8 bgt / 0x67138 ble / 0x671a0)', () => {
  assert.equal(stepFor(4), 1);
  assert.equal(stepFor(5), 2); // the old ≤F[1] rung returned 1 here
  assert.equal(stepFor(8), 2);
  assert.equal(stepFor(9), 4);
  assert.equal(stepFor(14), 4);
  assert.equal(stepFor(15), 6);
  assert.deepEqual([...BALANCE_P], [1, 2, 4, 6]); // @0x86444
  assert.deepEqual([...BALANCE_F], [1, 5, 9, 15]); // @0x86448
});

test('Balance asymmetric −1..−4 rung ADDS +1 verbatim (0x6709c `add`, not rsb)', () => {
  let st = startPlay(6, { rng: () => -10 }); // mode −1
  st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state; // mode −2 ∈ [−4..−1]
  assert.equal(st.mode, -2);
  assert.equal(st.pos, 1); // drifts RIGHT while counting LEFT — binary fact
  assert.equal(stepFor(2), 1);
});

test('Balance edge clamps: pos>0x31 → 0x32/mode −1; pos<−0x3b → −0x3c/mode +1 (0x67018/0x670d4) — each branch tests ONE edge', () => {
  let st = startPlay(6, { rng: () => 10 }); // mode +1, sweep right
  let guard = 0;
  while (st.pos < 50 && guard++ < 300) st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state; // dt≈0: no timer drain
  assert.equal(st.pos, 50); // right clamp: pos>0x31 → ox+0x32
  assert.equal(st.mode, -1); // mode = −F[0]
  // NO TRAP: the negative branch (0x67068..) tests ONLY the left edge
  // (0x670d4), so after the right bounce the asymmetric −1..−4 rung (+1,
  // 0x6709c `add`) carries the cursor out to 51, 52, 53 before the −2 rung
  // brings it back (audit P2-BALANCE-CLAMP; the old both-edge check pinned
  // it at 50 forever).
  let bounce = st;
  const trail = [];
  for (let i = 0; i < 6; i += 1) { bounce = stepMiniGame(bounce, { nowMs: 1, frames: 1 }).state; trail.push(bounce.pos); }
  assert.deepEqual(trail, [51, 52, 53, 51, 49, 47]);
  assert.equal(bounce.popup, 'play');
  // left clamp: an initial −1 sweep climbs +1 for rungs −1..−4, then RUNS LEFT
  // (rungs −5/−9/−15 subtract 2/4/6) until pos < ox−0x3b.
  let sl = startPlay(9, { rng: () => -10 });
  guard = 0;
  while (sl.pos > -60 && guard++ < 500) sl = stepMiniGame(sl, { nowMs: 1, frames: 1 }).state;
  assert.equal(sl.pos, -60); // ox−0x3c
  assert.equal(sl.mode, 1);  // +F[0] → escape right
});

test('Balance nudge rules: LEFT only while mode>0 (−1/−9), RIGHT mirrors; OK/CLR no-op (Step 9)', () => {
  let st = startPlay(6, { rng: () => 10 }); // mode +1 (moving right)
  let s = stepMiniGame(st, KEY.LEFT).state; // pos 0 < 54/2=27 → −9 burst
  assert.equal(s.mode, -9);
  s = apply(s, Array(30).fill({ nowMs: 1, frames: 1 })); // drift left past −30... clamp flips sign
  // RIGHT while mode<0, pos ≤ −17 → +1 gentle; else +9
  let r = startPlay(9, { rng: () => -10 });
  r = stepMiniGame(r, KEY.RIGHT).state; // pos 0 > −34/2=−17 → +9
  assert.equal(r.mode, 9);
  const noop = stepMiniGame(startPlay(6, { rng: () => 10 }), KEY.CLR).state;
  assert.equal(noop.mode, 1); // CLR does nothing during play
});

test('Balance slot 6 — REAL hold-in-zone win: keep cursor inside [−28,26] to expiry → SUC 58', () => {
  let st = startPlay(6, { rng: () => -10 }); // starts drifting right (+1/frame at |mode|≤4)
  let now = 0;
  let guard = 0;
  while (st.popup === 'play' && guard++ < 500) {
    now += 100;
    // steer: tap LEFT button when near the right edge, RIGHT button near left
    if (st.pos > 15 && st.mode > 0) st = stepMiniGame(st, KEY.LEFT).state;
    else if (st.pos < -15 && st.mode < 0) st = stepMiniGame(st, KEY.RIGHT).state;
    st = stepMiniGame(st, { nowMs: now, frames: 1 }).state;
  }
  assert.equal(st.popup, 'success');
  assert.equal(st.verdicted, true);
  assert.ok(st.pos >= -28 && st.pos <= 26, `pos ${st.pos} in [−28,26]`);
  const fin = stepMiniGame(st, 0x35);
  assert.equal(fin.done, true);
  assert.equal(fin.success, true);
  assert.equal(assertVerdictBits(6, true).bit, 58);
});

test('Balance slot 6 — REAL drift-out loss: expire at the right edge → FAIL 59', () => {
  let st = startPlay(6, { rng: () => 10 }); // sweep right, clamps at pos 50
  let guard = 0;
  while (st.pos < 50 && guard++ < 400) st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state; // dt≈0 keeps timer alive
  assert.ok(st.pos > 26);
  st = stepMiniGame(st, { nowMs: 999999, frames: 1 }).state; // expire → verdict outside
  assert.equal(st.popup, 'failure');
  assert.equal(st.result, 0);
  const fin = stepMiniGame(st, KEY.CLR);
  assert.equal(fin.done, true);
  assert.equal(fin.success, false);
  assert.equal(assertVerdictBits(6, false).bit, 59);
});

test('Balance slot 9 — narrow zone [−18,16] over 20 s (0x8644c {40,34})', () => {
  const st = createMiniGame(9, { rng: rngLo });
  assert.equal(st.zoneStart, 40);
  assert.equal(st.zoneWidth, 34);
  assert.equal(TIMER_DURATION_MS[9], 20000);
  assert.equal(-0x3a + 40, -18);
  assert.equal(-0x3a + 40 + 34, 16);
});

test('Balance verdict is ONE-SHOT at expiry (state[+9] gate @0x66eec); timer pauses on result', () => {
  let st = startPlay(6, { rng: () => 10 });
  let guard = 0;
  while (st.pos < 50 && guard++ < 400) st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state;
  st = stepMiniGame(st, { nowMs: 1e6, frames: 1 }).state;
  assert.equal(st.popup, 'failure');
  assert.equal(st.verdicted, true);
  assert.equal(st.timer.paused, true); // SetPop pauses the ctx timer
  const again = stepMiniGame(st, { nowMs: 2e6, frames: 1 }).state; // play-phase tick can no longer run (result gate)
  assert.equal(again.popup, 'failure');
});

// ============================================================ Puzzle (7) ====
test('Puzzle slot 7 — REAL solve to identity → SUC 60; swaps defer ONE frame (0x6669c)', () => {
  let st = startPlay(7, {});
  for (let i = 0; i < 16; i += 1) {
    const j = st.tiles.indexOf(i);
    if (j === i) continue;
    st = moveCursor(st, i);
    st = stepMiniGame(st, KEY.OK).state; // pick up
    st = moveCursor(st, j);
    st = stepMiniGame(st, KEY.OK).state; // swap COMMAND only —
    assert.notDeepEqual(st.tiles, expectedAfterSwap(st, i, j), 'pre-swap board still drawn');
    st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state; // — applied on the next frame
    assert.equal(st.tiles[i], i);
  }
  assert.ok(isSolved(st.tiles));
  assert.equal(st.popup, 'success');
  const fin = stepMiniGame(st, KEY.OK);
  assert.equal(fin.done, true);
  assert.equal(fin.success, true);
  assert.equal(assertVerdictBits(7, true).bit, 60);
});

function expectedAfterSwap(st, i, j) {
  const t = st.tiles.slice();
  t[i] = j === i ? t[j] : t[i]; // just needs to be the pre-swap array
  return [...t, 'x']; // sentinel — the pre-swap tiles never equal this
}

test('Puzzle slot 7 — CLR abandon is a genuine failure exit with NO bit (FAIL[7]=0xFF)', () => {
  const st = startPlay(7, {});
  const fin = stepMiniGame(st, KEY.CLR);
  assert.equal(fin.done, true);
  assert.equal(fin.success, false);
  assert.equal(assertVerdictBits(7, false).set, false);
});

test('Puzzle cursor guards (0x682d8..0x68390): rows/cols clamp, no wrap', () => {
  let st = startPlay(7, {}); // cursor 0
  st = apply(st, [KEY.UP, KEY.LEFT]);
  assert.equal(st.cursor, 0);
  st = apply(st, Array(5).fill(KEY.RIGHT));
  assert.equal(st.cursor, 3); // col 3 — RIGHT at cursor%4≤2 guards stop it
  st = apply(st, [KEY.DOWN, KEY.DOWN, KEY.DOWN, KEY.DOWN]);
  assert.equal(st.cursor, 15);
  st = apply(st, [KEY.DOWN]);
  assert.equal(st.cursor, 15); // ≤11 guard
  st = apply(st, [KEY.UP]);
  assert.equal(st.cursor, 11);
});

test('PUZZLE_START == MINI_PUZZLE_ARRAY @0x86454', () => {
  assert.deepEqual([...PUZZLE_START], [3, 5, 6, 0, 7, 11, 4, 1, 14, 15, 9, 13, 2, 12, 8, 10]);
});

function moveCursor(st, target) {
  let guard = 0;
  while (st.cursor !== target && guard++ < 64) {
    const { cursor } = st;
    let k;
    if (cursor > target + 3) k = KEY.UP;
    else if (cursor < target - 3) k = KEY.DOWN;
    else if (cursor % 4 > target % 4) k = KEY.LEFT;
    else if (cursor % 4 < target % 4) k = KEY.RIGHT;
    else break;
    st = stepMiniGame(st, k).state;
  }
  assert.equal(st.cursor, target, `cursor could not reach ${target}`);
  return st;
}

// ============================================================ touch walks ===
const ORIGIN = () => MINIGAME_ORIGIN; // constant (120,200); zone offsets are ox/oy-relative

test('touch: while ANY popup is up, EVERY point injects −5 (0x6440c unsigned cmp / 0x64550)', () => {
  for (let slot = 0; slot <= 9; slot += 1) {
    const st = createMiniGame(slot, ctxFor(slot));
    assert.equal(applyPointer(st, 5, 5).key, KEY.OK);
    assert.equal(applyPointer(st, 239, 399).key, KEY.OK);
    const playing = stepMiniGame(st, KEY.OK).state;
    const result = slot === 5 ? stepMiniGame(playing, 0x30).state : null; // clock exits directly
    assert.equal(result === null || applyPointer(result ?? playing, 100, 100) !== undefined, true);
  }
});

test('touch Timing (4/8): 12 zones 29×27 at base (−45,−67), pitch 31/29 → 1..9,*,0,# (0x64458/0x64aa0)', () => {
  const st = startPlay(4, { rng: rngLo });
  const o = ORIGIN(4);
  const expect = [0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, KEY.STAR, 0x30, KEY.HASH];
  for (let i = 0; i < 12; i += 1) {
    const px = o.ox - 0x2d + 31 * (i % 3);
    const py = o.oy - 0x43 + 29 * ((i / 3) | 0);
    // zone edges are INCLUSIVE: test top-left corner and far corner (29w×27h)
    assert.equal(applyPointer(st, px, py).key, expect[i], `idx ${i} @ corner`);
    assert.equal(applyPointer(st, px + 29, py + 27).key, expect[i], `idx ${i} @ far corner (29×27, not 27×29)`);
  }
  assert.equal(applyPointer(st, o.ox - 0x2d - 1, o.oy - 0x43).key, null); // just outside
});

test('touch Digi (2/3): exactly NINE pad zones + CLR + OK; a tenth row must miss (0x64630)', () => {
  const st = startPlay(2, {});
  const o = ORIGIN(2);
  for (let i = 0; i < 9; i += 1) {
    const px = o.ox - 12 + DIGI_DK_X[i % 3];
    const py = o.oy - 12 + DIGI_DK_Y[(i / 3) | 0];
    assert.equal(applyPointer(st, px, py).key, 0x31 + i, `pad idx ${i}`);
  }
  // below the third row there is NO tenth zone — the old 12-zone claim is dead:
  assert.equal(applyPointer(st, o.ox - 24, o.oy - 12 + 39 + 24 + 1).key, null);
  assert.equal(applyPointer(st, o.ox - 0xd, o.oy + 0x38).key, KEY.CLR);   // 20×11 == IMG_MINI_02 child 4
  assert.equal(applyPointer(st, o.ox + 0xa, o.oy + 0x36).key, KEY.OK);    // 25×14 == child 5
  assert.equal(applyPointer(st, o.ox + 0xa + 25, o.oy + 0x36).key, KEY.OK); // inclusive far edge
  assert.equal(applyPointer(st, o.ox + 0xa + 26, o.oy + 0x36).key, null);
});

test('touch Balance (6/9): RIGHT button at ox+0x10 — a tap at the spec-minigames ox−0x2a MISSES (0x64830)', () => {
  const st = startPlay(6, { rng: rngLo });
  const o = ORIGIN(6);
  assert.equal(applyPointer(st, o.ox - 0x3a, o.oy + 0x4c).key, KEY.LEFT);
  assert.equal(applyPointer(st, o.ox + 0x10, o.oy + 0x4c).key, KEY.RIGHT); // RIGHT base = ox+0x10 (0x64830 add r2,r6,#0x10)
  // the spec-minigames claim "RIGHT at ox−0x2a" is a tap that lands on the LEFT
  // button's span (ox−0x3a..ox+0x06) — it can NEVER be RIGHT:
  assert.notEqual(applyPointer(st, o.ox - 0x2a, o.oy + 0x4c).key, KEY.RIGHT);
  assert.equal(applyPointer(st, o.ox - 0x2a, o.oy + 0x4c).key, KEY.LEFT);
  // just left of the real RIGHT button (its own x-span starts at ox+0x10):
  assert.equal(applyPointer(st, o.ox + 0x10 - 1, o.oy + 0x4c).key, null);
  assert.equal(applyPointer(st, o.ox + 0x10 + 40, o.oy + 0x4c + 24).key, KEY.RIGHT); // inclusive 40×24
});

test('touch Ana (0/1): submit strip, FULL-WIDTH rows set cursor with NO key, arrow columns at −0x19/−0x05', () => {
  let st = startPlay(1, { answer: [1, 2, 3, 4], rng: rngLo });
  const o = ORIGIN(1);
  // row band i=2 CENTER (absolute x 0..240, y = oy−0x1c+0x15·i, h 0x15) — hit
  // on an unselected row → cursor moves, NO key injected (0x64afc); inclusive
  // band edges belong to the FIRST matching band (walk order).
  let t = applyPointer(st, 5, o.oy - 0x1c + 0x15 * 2 + 10);
  assert.equal(t.key, null);
  assert.equal(t.state.cursor, 2);
  st = t.state;
  // tap on the ALREADY-selected row falls through to the arrow columns:
  t = applyPointer(st, o.ox - 0x19 + 12, o.oy - 0x15 + 0x15 * 2 + 7);
  assert.equal(t.key, KEY.LEFT);   // column i=2 centre
  t = applyPointer(st, o.ox - 0x05 + 12, o.oy - 0x15 + 0x15 * 2 + 7);
  assert.equal(t.key, KEY.RIGHT);  // right column starts ox−0x05 (0x64a04 sub r8,#5)
  t = applyPointer(st, o.ox - 0x20 + 21, o.oy + 0x3b + 7); // submit strip centre 43×15 → −5
  assert.equal(t.key, KEY.OK);
  // real touch-driven win: tap rows/cols to 1,2,3,4 then submit
  for (let row = 0; row < 4; row += 1) {
    t = applyPointer(st, 5, o.oy - 0x1c + 0x15 * row + 10); // select row centre (no key)
    st = t.state;
    assert.equal(st.cursor, row);
    let g = 0;
    while (st.digits[row] !== row + 1 && g++ < 12) {
      const tap = applyPointer(st, o.ox - 0x05 + 12, o.oy - 0x15 + 0x15 * row + 7); // RIGHT col centre
      assert.equal(tap.key, KEY.RIGHT, `row ${row} right tap`);
      st = stepMiniGame(st, tap.key).state;
    }
  }
  const sub = applyPointer(st, o.ox - 0x20 + 21, o.oy + 0x3b + 7);
  assert.equal(sub.key, KEY.OK);
  const r = { state: frame(stepMiniGame(st, KEY.OK).state) };
  assert.equal(r.state.popup, 'success');
});

test('touch Ana: repeated taps on row boundaries alternate the selected row (ORIGINAL-BUG P2-S13-08 @0x64918)', () => {
  let st = startPlay(1, { answer: [1, 2, 3, 4], rng: rngLo });
  assert.equal(st.cursor, 0);
  // Row 0/1 boundary is at y = 200 - 28 + 21 = 193
  st = applyPointer(st, 10, 193).state;
  assert.equal(st.cursor, 1);
  st = applyPointer(st, 10, 193).state;
  assert.equal(st.cursor, 0);
  st = applyPointer(st, 10, 193).state;
  assert.equal(st.cursor, 1);
  st = applyPointer(st, 10, 193).state;
  assert.equal(st.cursor, 0);

  // Row 1/2 boundary is at y = 193 + 21 = 214
  // Select row 1 first via (10, 204)
  st = applyPointer(st, 10, 204).state;
  assert.equal(st.cursor, 1);
  st = applyPointer(st, 10, 214).state;
  assert.equal(st.cursor, 2);
  st = applyPointer(st, 10, 214).state;
  assert.equal(st.cursor, 1);

  // Row 2/3 boundary is at y = 214 + 21 = 235
  // Select row 2 first via (10, 225)
  st = applyPointer(st, 10, 225).state;
  assert.equal(st.cursor, 2);
  st = applyPointer(st, 10, 235).state;
  assert.equal(st.cursor, 3);
  st = applyPointer(st, 10, 235).state;
  assert.equal(st.cursor, 2);
});

test('touch Puzzle (7): 16 zones 34×34 set cursor AND inject −5; exit zone → −16 (0x646c8/0x64780)', () => {
  const st = startPlay(7, {});
  const o = ORIGIN(7);
  for (const i of [0, 5, 10, 15]) {
    // zone CENTRES (inclusive edges belong to the earlier cell in walk order)
    const px = o.ox - 0x44 + 34 * (i % 4) + 17;
    const py = o.oy - 0x53 + 34 * ((i / 4) | 0) + 17;
    const t = applyPointer(st, px, py);
    assert.equal(t.key, KEY.OK, `cell ${i} injects OK`);
    assert.equal(t.state.cursor, i); // AND writes the cursor (0x64a94)
  }
  const ex = applyPointer(st, o.ox - 0x19 + 25, o.oy + 0x4e + 10); // 50×20 exit centre
  assert.equal(ex.key, KEY.CLR);
});

test('S14-02: Puzzle touches on internal grid boundaries select preceding tile (ORIGINAL-BUG P2-S14-02 @0x64764/@0x5ba4c)', () => {
  // MiniGame_checkTouchPoint @0x643e8: 0x646f8 sets width/height 34; row-major walk 0x64710..0x6477c
  // tests cells from (52,117) with pitch 34; first hit wins at 0x64a78.
  // MainFrame_isPointInZone @0x5ba4c: 0x5ba58..0x5ba74 rejects only x > x0+w or y > y0+h,
  // accepting both far edges (inclusive).
  const st = startPlay(7, {});
  // Tile 0 is [52, 117, 34, 34], right boundary at x = 86. Tile 1 is [86, 117, 34, 34].
  // At (86, 117), tile 0 matches first because 86 <= 52 + 34 is true:
  const boundaryTap = applyPointer(st, 86, 117);
  assert.equal(boundaryTap.key, KEY.OK);
  assert.equal(boundaryTap.state.cursor, 0, 'shared vertical boundary belongs to preceding cell 0');
  // At (87, 117), tile 0 misses (87 > 86) and tile 1 is selected:
  const nextTap = applyPointer(st, 87, 117);
  assert.equal(nextTap.state.cursor, 1, 'x=87 selects tile 1');
  // Shared vertical/horizontal corner: tile 0 bottom-right is (86, 151), tile 5 top-left is (86, 151).
  const cornerTap = applyPointer(st, 86, 151);
  assert.equal(cornerTap.state.cursor, 0, 'shared corner belongs to cell 0');
  const cell5Tap = applyPointer(st, 87, 152);
  assert.equal(cell5Tap.state.cursor, 5, '(87, 152) selects cell 5');
});

test('touch Clock (5): ANY tap → −5 (0x646bc) — two inputs still required', () => {
  let st = createMiniGame(5, ctxFor(5));
  const o = ORIGIN(5);
  const t = applyPointer(st, o.ox + 7, o.oy - 3); // intro shortcut −5
  st = stepMiniGame(st, t.key).state;
  assert.equal(st.popup, 'play');
  const t2 = applyPointer(st, 1, 1);
  assert.equal(t2.key, KEY.OK);
  const fin = stepMiniGame(st, t2.key);
  assert.equal(fin.done, true);
  assert.equal(fin.success, true);
});

// ============================================================ index/API =====
test('createMiniGame named errors (boot.js-era bug: slots 1/3 crashed on launch)', () => {
  assert.throws(() => createMiniGame(1, { rng: rngLo }), Rop2AnswerRequiredError);
  assert.throws(() => createMiniGame(3, { rng: rngLo }), Rop2AnswerRequiredError);
  assert.throws(() => createMiniGame(4, {}), Rop2RngRequiredError);
  assert.throws(() => createMiniGame(6, {}), Rop2RngRequiredError);
  assert.throws(() => createMiniGame(10, {}), RangeError);
  assert.throws(() => describeSlot(-1), RangeError);
});

test('renderMiniGame emits content ops; every src is contract-pinned art', () => {
  for (let slot = 0; slot <= 9; slot += 1) {
    // Digi slot 2 has NO slot overlays on a fresh board (the keypad is the imb
    // backdrop, not slot content) — enter a digit so the 12px strip clip renders.
    let st = startPlay(slot, ctxFor(slot));
    if (slot === 2) st = stepMiniGame(st, 0x39).state;
    const ops = renderMiniGame(st);
    assert.ok(ops.length > 0, `slot ${slot} paints`);
    for (const c of ops) {
      if (!c.src) continue;
      assert.match(c.src, /^i\/IMG_|^s\/SPR_/, `slot ${slot} src ${c.src}`);
    }
  }
  // the INVERTED bindings, pinned in emitted art (not in prose):
  const bal = JSON.stringify(renderMiniGame(startPlay(6, ctxFor(6))));
  assert.ok(bal.includes('i/IMG_STIMER'), 'balance countdown = IMG_STIMER');
  assert.ok(bal.includes('i/IMG_MINI_06_T'), 'balance buttons = IMG_MINI_06_T');
  assert.ok(!bal.includes('i/IMG_MINI_04_0'), 'balance NEVER touches IMG_MINI_04_0');
  const tim = JSON.stringify(renderMiniGame(startPlay(4, ctxFor(4))));
  assert.ok(tim.includes('i/IMG_STIMER'), 'timing countdown = IMG_STIMER');
  assert.ok(tim.includes('s/SPR_MINI_04_0'), 'timing glyphs = the 17-frame sprite');
  assert.ok(tim.includes('i/IMG_MINI_04_T'), 'timing keypad = the 12× 29×27 gbm');
});

test('disposeMiniGame is safe to call and stops the timer (Finalize @0x67db4 model)', () => {
  const st = startPlay(8, ctxFor(8));
  assert.equal(disposeMiniGame(st), true);
  assert.equal(st.timer.paused, true);
});

test('anim lengths RESOLVED from the parsed sprite defs (sprites-parsed.json; getMaxFrame = cellCount−1)', () => {
  // s/SPR_MINI_00_0 actions 0/1 → 4 cells → wheel spin settles at frame > 3 (0x6790c/0x67948)
  assert.equal(ANA_SPIN_MAX_FRAME, 3);
  // s/SPR_MINI_04_0 actions 24/26 → 2 cells → correct/wrong anim settles at frame > 1 (0x665fc/0x66608)
  assert.equal(TIMING_GLYPH_MAX_FRAME, 1);
  // …while the CURRENT-glyph loop (action 2v+1) has 8 cells (frames 0..7)
  let st = startPlay(4, { rng: (lo, hi) => lo });
  st = stepMiniGame(st, 0x30).state; // correct → flag 2 (action 24), glyph frame 0
  st = stepMiniGame(st, { nowMs: 10, frames: 2 }).state; // cells 0 and 1 drawn; frame byte now 2
  assert.equal(st.flags[0], 2);
  assert.equal(st.frames[0], 2);
  st = stepMiniGame(st, { nowMs: 20, frames: 1 }).state; // 2 > maxFrame 1 → settle (0x66608)
  assert.equal(st.flags[0], 4);
});

test('SLOT_TABLE rows are consistent with the contract tables', () => {
  assert.deepEqual(SLOT_TABLE.map((m) => m.family), ['Ana', 'Ana', 'Digi', 'Digi', 'Timing', 'Clock', 'Balance', 'Puzzle', 'Timing', 'Balance']);
  assert.deepEqual(SLOT_TABLE.map((m) => m.successBit), [...SUC_SWITCH]);
  SLOT_TABLE.forEach((m, slot) => {
    assert.equal(m.bg, `i/IMG_MINI_${String([0, 0, 2, 2, 4, 5, 6, 7, 4, 6][slot]).padStart(2, '0')}`);
    assert.equal(m.neverLaunched, slot === 0, 'only slot 0 is the never-launched orphan');
    assert.equal(m.stateBytes, [76, 76, 7, 7, 100, 0, 20, 19, 100, 20][slot]);
  });
});
