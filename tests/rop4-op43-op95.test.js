/** RoP4 op43 (credits roll) + op95 (screen-effect tail) — native reversal.
 *
 * Jump-table check (by hand from the guest, `EventMgr::onFunction @0x8add8`:
 * `cmp r6,#0x78 @0x8ae08` + `addls pc,pc,r6,lsl #2 @0x8ae0c`, live base
 * PC+8 = 0x8ae14, out-of-range DEFAULT in the addls+4 slot @0x8ae10 ->
 * 0x8b000): slot op43 @0x8aec0 holds the word targeting 0x8b65c; slot
 * op95 @0x8af90 holds the word targeting 0x8b2fc (the shared
 * SetScreenEffect case); op0 @0x8ae14 -> 0x8b5d8 and op120 @0x8aff4 ->
 * 0x8b770 bracket the table. Widths are read from opcode.js, not
 * re-derived (op43 = 0, argless; op95 = 2, direct `mov r1,#2 @0x87fc0`
 * via token slot k=13 @0x87f94 -> @0x87fc0, then handler @0x88208 via
 * effect slot k=13 @0x8804c -> @0x88208).
 *
 * - op43 = case @0x8b65c: `StopSkip @0x7e72c`, `LoadStaff @0x83630`
 *   (arms `[evmgr+#0x77c] := 1 @0x83650`), yield the skip flag. TickMovie
 *   case 43 @0x870b0 (table @0x86afc+43*4) holds while `+0x77c != 0`.
 *   The clearer is Draw-side `FreeStaff @0x7ff90` (`+0x77c := 0 @0x7ffbc`,
 *   the DrawStaff @0x81e2c completion tail `b @0x7ff90 @0x82068`) —
 *   modelled by the host `resolveCredits()`. Skipping releases WITHOUT
 *   clearing (MovieSkip slot 43 @0x86824 -> @0x86968 `mov r0,#1`, the same
 *   instant-release word as slot 35 — a skip-release, NOT the @0x8697c
 *   stay arm battle/minigame/qte take). So the `[0x77c]` clearer question
 *   is settled: the park is skip-released AND host-completed — op81's
 *   bare-hold contract, on a new cell. RoP2's slot-26
 *   (`EventMgr_freeStaff @0x3b844`) and RoP3's slot-30 (`@0x46120`)
 *   credits contracts do NOT apply (pack 4 keys waits by opcode; neither
 *   offset is `+0x77c`) and are not ported.
 * - op95 = slot k=13 handler @0x88208 (`ldrb r1,[ev+#0xd6]`,
 *   `ldrb r2,[ev+#0xd7]`) tailing `b @0x7e738 @0x8821c`, dispatching on
 *   u8(token0): 0 clears the shared tone banks (`+0x768/+0x774/+0x764 :=
 *   0 @0x7e768`, then a one-frame yield — no park); nonzero arms
 *   `+0x774 := rate` (0 for t0 == 1, 0x64 below), `+0x776 := u8(token1)`
 *   (`@0x7e790`, the TickMovie-95 gate), mode `+0x768 := 2` and busy
 *   `+0x764 := 2`, then the `screen` park (TickMovie-95 `@0x86e4c` holds
 *   while `+0x764 != 0 AND s8(+0x776) > 0`). The ProcEvt mode-2 block
 *   `@0x7e198` zeroes the gate (`@0x7e1b4`) on the first pump — entered
 *   with r2 = mode<<24 (`@0x7e0f0`), so the `cmp r2,#0x2000000` gate is
 *   TAKEN for mode 2 always (the caller-passed-latch reading that once
 *   deferred this opcode is refuted) — touching neither busy/mode nor
 *   `+0x765`. So the park is always the dispatch tick plus exactly one
 *   held tick; MovieSkip-95 `@0x869f4` pumps once then releases.
 * - READER SWEEP (whole-binary LDRB/STRB-imm scan): op43's `+0x77c` is
 *   read back by TickMovie-43 only (plus the skip-key latch poll
 *   `@0x862a4` and the TickEvent pre-dispatch poll `@0x8a9b8`, both
 *   engine-side, no script branch) — STATE (staffBusy4). Op95's `+0x776`
 *   is read back by TickMovie-95 (`@0x86e58`) — STATE (screenGate4). The
 *   sibling ramp cells (`+0x774/+0x775`) have no cond body, no TickMovie
 *   arm and no mode-2-spine reader (spine `@0x7e2b0` -> `@0x7e42c` ->
 *   `@0x7e2c4` clear / decrement; no spine branch targets `@0x7e3d4`) —
 *   effects, recorded not banked (the op108 precedent would need NO
 *   reader at all; here the gate/busy cells DO have TickMovie readers,
 *   so the writes that matter are banked and only the ramp bytes ride
 *   the effect).
 * - [rop4-parity-room] CORRECTION of the op95 bullet above (re-derived from the binary, verified against the
 *   ARM code by tests/rop4-parity-room-evtfx.test.js): `SetMosaic @0x7e738` stores busy `+0x764 := 1`
 *   (`mov r3,#1 @0x7e7bc` / `strb @0x7e7c4`, not 2), the block size `+0x774 := 0x1e` for token0 == 1 (0x64
 *   otherwise, `moveq #0x1e / movne #0x64 @0x7e784-88`), the step `+0x775 := +-max(1, 70/gate)`; ProcEvt's
 *   mosaic arm zeroes the gate ONLY while skipping (`ldrb r3,[+0x7c5] @0x7e1a8; strbne r3,[+0x776]
 *   @0x7e1b4`) and otherwise decrements it per pump (`sub r3,r3,#1; strb @0x7e1cc-d0`), so the screen park
 *   lasts exactly `gate` held pumps; the TickMovie hold tail eats the skip byte before the pump
 *   (`strbne @0x86e78`). The sibling ramp cells are now the lane (src/game/rop4/evtfx4.js) and the mosaic is
 *   drawn (PostRender @0x8a5e4).
 * - Confinement: op43 has exactly 2 corpus sites (`bank:455:F0` paired
 *   in-chunk with ending-35 unlock `[..., 43, ..., 72, 111(35), 39]`;
 *   `bank:456:F0` mid-slideshow with unlock `111(36)` in F1). The roll
 *   fires only where the script puts op43 — `resolveCredits` throws
 *   unless the `credits` wait is live, and no ending auto-fires it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import {
  ROP4_FUNCTION_ROUTES,
  ROP4_WAIT_SLOTS,
  RoP4GameSession,
} from '../src/game/rop4/vm-rop4.js';

/** Synthetic single-chunk map for isolated op units. */
function synthMap(id, funcHex, condHex = '00') {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: condHex }] },
    strings: { count: 0, entries: [] },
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

test('rop4 op43/op95: widths read from opcode.js, cases from the jump table', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[43], 0); // argless credits
  assert.equal(FUNCTION_WIDTHS_ROP4[95], 2); // direct mov r1,#2 @0x87fc0
  assert.equal(ROP4_FUNCTION_ROUTES[43].addr, 0x8b65c);
  assert.equal(ROP4_FUNCTION_ROUTES[95].addr, 0x8b2fc); // shared SetScreenEffect case
  assert.equal(ROP4_FUNCTION_ROUTES[43].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[95].route, 'run');
  // Table geometry: 0x8ae14 + op*4 lands on the asserted case.
  assert.equal(0x8ae14 + 43 * 4, 0x8aec0);
  assert.equal(0x8ae14 + 95 * 4, 0x8af90);
  // Out-of-range DEFAULT lives in the addls+4 slot, not case 0.
  assert.equal(0x8ae14 - 4, 0x8ae10);
  // Wait-slot offsets pinned (pack 4 keys waits by opcode; neither RoP2's
  // slot-26 nor RoP3's slot-30 cell appears here).
  assert.equal(ROP4_WAIT_SLOTS.staffBusy, 0x77c);
  assert.equal(ROP4_WAIT_SLOTS.screenGate, 0x776);
});

test('rop4 op43: StopSkip + LoadStaff arm parks the credits wait (op81 bare-hold contract)', () => {
  const session = freshSession([synthMap(940, '2b')]);
  session.setSkipEvent(true); // the case StopSkips first (@0x8b660)
  assert.equal(session.loadMap(940).wait, 'credits');
  assert.equal(session.snapshot().skipping, false);
  assert.equal(session.game.staffBusy4, 1); // LoadStaff @0x83630 arms +0x77c
  assert.deepEqual(
    session.effects.find((e) => e.type === 'credits'),
    { type: 'credits', mapId: 940, opcode: 43, operands: [], via: 'LoadStaff' },
  );
  // TickMovie-43 @0x870b0 holds while +0x77c != 0: never self-releases.
  for (let i = 0; i < 5; i += 1) {
    assert.equal(session.tick().wait, 'credits', `tick ${i + 1} stays parked`);
    assert.equal(session.game.staffBusy4, 1);
  }
});

test('rop4 op43: skip releases without clearing (MovieSkip slot 43 @0x86968)', () => {
  const session = freshSession([synthMap(941, '2b')]);
  assert.equal(session.loadMap(941).wait, 'credits');
  session.setSkipEvent(true);
  const idle = session.tick();
  assert.equal(idle.wait, null); // slot 43 returns release, like slot 35
  assert.equal(session.game.staffBusy4, 1); // native stores nothing on this path
  assert.equal(idle.status, 'done');
});

test('rop4 op43: resolveCredits models FreeStaff then resumes the same chunk', () => {
  // bank:455:F0 shape in miniature: roll, then the ending-35 unlock tail.
  const session = freshSession([synthMap(942, '2b6f23')]);
  assert.equal(session.loadMap(942).wait, 'credits');
  assert.throws(() => session.resolveBattle(2), /not waiting for battle/);
  const idle = session.resolveCredits();
  assert.equal(session.game.staffBusy4, 0); // FreeStaff @0x7ff90 clears +0x77c
  assert.deepEqual(
    session.effects.find((e) => e.type === 'creditsFree'),
    { type: 'creditsFree', mapId: 942, opcode: 43, via: 'FreeStaff' },
  );
  // The same chunk resumes: op111(35) unlocks ending 35 live (then its own
  // one-frame yield — TickMovie 111 -> DEFAULT @0x86d30).
  const ending = session.effects.find((e) => e.type === 'ending');
  assert.equal(ending?.endingId, 35);
  assert.equal(idle.wait, 'yield');
  assert.equal(session.tick().wait, null);
});

test('rop4 op43: credits stay confined — no roll without a live op43', () => {
  const session = freshSession([synthMap(943, '11')]);
  assert.equal(session.loadMap(943).wait, null);
  assert.throws(() => session.resolveCredits(), /not waiting for credits/);
  assert.equal(session.effects.some((e) => e.type === 'credits'), false);
});

test('rop4 op95: token0 == 0 clears the shared tone cells, one-frame yield', () => {
  // Corpus pairs: (0,5) x2, (0,1) x2 — each ahead of an op97 re-arm.
  for (const [hex, gate] of [['5f0005', 5], ['5f0001', 1]]) {
    const session = freshSession([synthMap(944, hex)]);
    session.game.toneBusy4 = 1; // a stale arm clears exactly like native
    session.game.toneMode4 = 1;
    assert.equal(session.loadMap(944).wait, 'yield'); // TickMovie-95 frees on busy 0
    assert.equal(session.game.toneBusy4, 0); // @0x7e768 clears +0x764
    assert.equal(session.game.toneMode4, 0); // @0x7e768 clears +0x768
    const fx = session.effects.find((e) => e.type === 'screenTone');
    assert.deepEqual([fx.mode, fx.gate, fx.cleared], [0, gate, true]);
    assert.equal(session.tick().wait, null); // DEFAULT @0x86d30 releases next frame
  }
});

test('rop4 op95: token0 == 1 arms busy 1 + gate, parks `gate` held pumps (corpus shape)', () => {
  // Corpus: (1,10) x3, (1,5) x1.
  for (const [hex, gate] of [['5f010a', 10], ['5f0105', 5]]) {
    const session = freshSession([synthMap(945, hex)]);
    assert.equal(session.loadMap(945).wait, 'screen');
    assert.equal(session.game.toneBusy4, 1); // +0x764 := 1 (`strb r3,[r4,#0x764]` @0x7e7c4)
    assert.equal(session.game.toneMode4, 2); // +0x768 := 2
    assert.equal(session.game.screenGate4, gate); // +0x776 := s8(token1)
    assert.equal(session.game.toneLeft4, 0); // +0x765 untouched by this tail
    assert.equal(session.game.evtFx4.r8(0x774), 0x1e); // block 30 for t0 == 1 (@0x7e784)
    const fx = session.effects.find((e) => e.type === 'screenTone');
    assert.deepEqual(
      [fx.mode, fx.gate, fx.rate, fx.busy, fx.toneMode, fx.via],
      [1, gate, 0x1e, 1, 2, 'op95arm'],
    );
    // every held frame pumps ProcEvt once (@0x86e7c): the gate walks down by one (@0x7e1cc) and the
    // block grows by the step; busy / state are untouched until the gate is spent.
    for (let g = gate - 1; g >= 0; g -= 1) {
      assert.equal(session.tick().wait, 'screen');
      assert.equal(session.game.screenGate4, g);
      assert.equal(session.game.toneBusy4, 1);
      assert.equal(session.game.toneMode4, 2);
    }
    // gate s8 <= 0 releases on the next tick (@0x86e5c-64 ble @0x86d30)
    assert.equal(session.tick().wait, null);
  }
});

test('rop4 op95: the stale op97 countdown is never touched by the mosaic pump', () => {
  // A skipped op97 arms a stale +0x765 countdown without parking; the mosaic arm (state 2, @0x7e1a8)
  // never reads it.
  const session = freshSession([synthMap(946, '5f010a')]);
  assert.equal(session.loadMap(946).wait, 'screen');
  session.game.toneLeft4 = 2; // stale skipped-op97 countdown
  assert.equal(session.tick().wait, 'screen');
  assert.equal(session.game.toneLeft4, 2); // untouched
  assert.equal(session.game.screenGate4, 9); // the gate walked down by one (@0x7e1cc)
  assert.equal(session.game.toneBusy4, 1);
});

test('rop4 op95: mid-park skip pumps once then releases (MovieSkip slot 95 @0x869f4)', () => {
  const session = freshSession([synthMap(947, '5f010a')]);
  assert.equal(session.loadMap(947).wait, 'screen');
  session.game.toneLeft4 = 7;
  session.setSkipEvent(true);
  const idle = session.tick();
  assert.equal(idle.wait, null); // release even mid-park
  assert.equal(session.game.toneLeft4, 7); // the mosaic arm never decrements the counter
  assert.equal(session.game.screenGate4, 0); // the skip pump zeroes the gate (`strbne @0x7e1b4`)
  assert.equal(idle.status, 'done');
});

test('rop4 op95: skip at dispatch takes the rate-only path, never parks', () => {
  const skipMap = {
    id: 948,
    imageId: 0,
    doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '5f010a' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: { count: 0, entries: [] },
  };
  const session = freshSession([skipMap]);
  assert.equal(session.loadMap(948).wait, null);
  session.setSkipEvent(true);
  assert.equal(session.dispatchEvent(255, 1), true);
  assert.equal(session.snapshot().wait, null); // continue, like the tone skip arm
  assert.equal(session.game.toneBusy4, 0); // no busy arm while skipping
  assert.equal(session.effects.find((e) => e.type === 'screenTone').via, 'skip');
  // Skip-time t0 == 0 still clears (@0x7e768 runs on both paths).
  const clearMap = {
    id: 949,
    imageId: 0,
    doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '5f0005' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: { count: 0, entries: [] },
  };
  const clearing = freshSession([clearMap]);
  assert.equal(clearing.loadMap(949).wait, null);
  clearing.game.toneBusy4 = 1;
  clearing.setSkipEvent(true);
  assert.equal(clearing.dispatchEvent(255, 1), true);
  assert.equal(clearing.game.toneBusy4, 0);
});

test('rop4 op95: token0 == 2 is the zero-site arm (block 100, shrinking)', () => {
  // Zero corpus sites (domain is exactly {0,1}): `moveq r3,#0x1e / movne r3,#0x64 @0x7e784-88` run the
  // out arm (block 100, negated step) for every token0 other than 1.
  const session = freshSession([synthMap(950, '5f0203')]);
  assert.equal(session.loadMap(950).wait, 'screen');
  assert.equal(session.game.toneBusy4, 1);
  assert.equal(session.game.toneMode4, 2);
  assert.equal(session.game.screenGate4, 3);
  assert.equal(session.effects.find((e) => e.type === 'screenTone').rate, 0x64);
  assert.equal(session.tick().wait, 'screen');
  assert.equal(session.tick().wait, 'screen');
  assert.equal(session.tick().wait, 'screen');
  assert.equal(session.tick().wait, null);
});

test('rop4 op95: gate closed (t1 == 0) arms then yields one frame, never parks', () => {
  // Zero corpus sites (t1 is {1,5,10}): TickMovie-95 frees on s8(+0x776)
  // <= 0 the next tick, which is exactly a one-frame yield in-port.
  const session = freshSession([synthMap(951, '5f0100')]);
  assert.equal(session.loadMap(951).wait, 'yield');
  assert.equal(session.game.toneBusy4, 1); // the arm still ran (+0x764 := 1 @0x7e7c4)
  assert.equal(session.tick().wait, null);
});

test('rop4 op43/op95: corpus replay — scene-19 pair and bank-455 roll shape', () => {
  // Scene 19 F0 carries `95(1,10) 97(1,0,0,0,0,100,0,5) 95(0,5)
  // 97(0,0,0,0,0,100,0,1)`: the screen park hands off to the tone park.
  const pair = freshSession([synthMap(952, '5f010a6101000000006400055f0005')]);
  assert.equal(pair.loadMap(952).wait, 'screen');
  // the mosaic park: ten held pumps (gate 10 -> 0, the block grows 30 -> 100 by 7 per pump), see the header
  for (let i = 0; i < 10; i += 1) assert.equal(pair.tick().wait, 'screen');
  assert.equal(pair.game.evtFx4.r8(0x774), 100);
  assert.equal(pair.tick().wait, 'tone'); // the gate is spent: release, and the op97 re-arm parks the tone wait
  assert.equal(pair.game.toneLeft4, 5);
  const alphas = [];
  for (let i = 0; i < 5; i += 1) { assert.equal(pair.tick().wait, 'tone'); alphas.push(pair.game.evtFx4.r16(0x75e)); }
  assert.deepEqual(alphas, [20, 40, 60, 80, 100]); // the pTone ramp +0x75e (step 100/5 per ProcEvt pump)
  assert.equal(pair.tick().wait, 'tone'); // clear transition
  assert.equal(pair.tick().wait, 'yield'); // release, then op95(0,5) clears: one frame
  assert.equal(pair.tick().wait, null);
  // bank:455:F0 shape: roll, then the ending-35 unlock tail.
  const roll = freshSession([synthMap(953, '2b6f23')]);
  assert.equal(roll.loadMap(953).wait, 'credits');
  assert.equal(roll.tick().wait, 'credits');
  assert.equal(roll.resolveCredits().wait, 'yield'); // op111's own one-frame yield
  assert.equal(roll.tick().wait, null);
  const ending = roll.effects.find((e) => e.type === 'ending');
  assert.equal(ending?.endingId, 35);
});
