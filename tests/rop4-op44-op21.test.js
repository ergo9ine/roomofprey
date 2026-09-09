/** RoP4 op44 (ins-timer program) + op21 (double sprite load) — native reversal.
 *
 * - Jump-table check (by hand from the guest, `EventMgr::onFunction @0x8add8`:
 *   `cmp r6,#0x78 @0x8ae08` + `addls pc,pc,r6,lsl #2 @0x8ae0c`, live base
 *   PC+8 = 0x8ae14, out-of-range DEFAULT in the addls+4 slot @0x8ae10 ->
 *   0x8b000): slot op44 @0x8aec4 holds 0xea0001b2 -> 0x8b594; slot op21
 *   @0x8ae68 holds 0xea0000bb -> 0x8b15c; op0 @0x8ae14 -> 0x8b5d8 and
 *   op120 @0x8aff4 -> 0x8b770 bracket the table. Widths are read from
 *   opcode.js, not re-derived (op44 = 3 via SetParam1 0x2c arm @0x8872c;
 *   op21 = 8 via SetEffectImage slot 3 @0x87a84).
 * - op44 = `EventMgr::SetParam1 @0x88708` 0x2c arm @0x88768 (case @0x8b594):
 *   value = s16 LE token0..1, show = (u8(token2) == 1). value <= 0 tails the
 *   ins-timer stop `@0x92044` (durSs := -1, expiryEvt := 0xff); value > 0
 *   runs `@0x92964` (accMs := value*1000, runFlag := 1, durSs := -1,
 *   expiryEvt := 0, show byte stored). Case epilogue `mov r5,#1 @0x8b5a4`
 *   CONTINUE — no park on any of the four contracts. Read back by cond 12
 *   (timerRemain @0x8bde0, acc-hi): STATE in insTimer4. Corpus 93 sites.
 * - op21 = SetEffectImage @0x87a0c slot 3 @0x87a84 (case @0x8b15c): two
 *   `LoadEvtSpr @0x81100` calls + `[ev+#0x788] := 1`, return 1 -> DEFAULT
 *   @0x8b000 skip-flag yield. No StopSkip on the path; no park; no
 *   resemblance to RoP2's op21 park-and-dispatch (same number, unrelated
 *   opcode). The +0x788 write is op20's pinned sweep (sole VM-executed
 *   reader in the zero-caller @0x86760): EFFECT. Corpus 18 sites.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import {
  ROP4_FUNCTION_ROUTES,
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

test('rop4 op44/op21: widths read from opcode.js, cases from the jump table', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[44], 3); // SetParam1 0x2c arm mov r1,#3 @0x8872c
  assert.equal(FUNCTION_WIDTHS_ROP4[21], 8); // SetEffectImage slot 3 mov r1,#8 @0x87a84
  assert.equal(ROP4_FUNCTION_ROUTES[44].addr, 0x8b594);
  assert.equal(ROP4_FUNCTION_ROUTES[21].addr, 0x8b15c);
  assert.equal(ROP4_FUNCTION_ROUTES[44].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[21].route, 'run');
  // Table geometry: 0x8ae14 + op*4 lands on the asserted case.
  assert.equal(0x8ae14 + 44 * 4, 0x8aec4);
  assert.equal(0x8ae14 + 21 * 4, 0x8ae68);
});

test('rop4 op44: value > 0 programs the ins-timer bank and continues', () => {
  // Wall sites: scene 103 F0 `44(30,0,1)`, scene 33 F0 `44(60,0,1)`.
  for (const [hex, value, show] of [['2c1e0001', 30, true], ['2c3c0001', 60, true], ['2cb40000', 180, false]]) {
    const session = freshSession([synthMap(920, hex)]);
    assert.equal(session.loadMap(920).wait, null); // mov r5,#1 CONTINUE
    const t = session.game.insTimer4;
    assert.equal(t.accMs, value * 1000);
    assert.equal(t.runFlag, 1);
    assert.equal(t.durSs, -1); // @0x92044 init inside @0x92964; op46 re-programs
    // [rop4-parity-saves] TimerOff @0x92044 stores evt := 0xff (`mvn r2,#0; strb @0x9206c`) and
    // TimerOn @0x92964 never rewrites it: Unicorn vector 'arm-paused-then-run' records evt 255.
    assert.equal(t.expiryEvt, 0xff);
    assert.deepEqual(
      session.effects.find((e) => e.type === 'timerProgram'),
      {
        type: 'timerProgram', mapId: 920, opcode: 44, operands: [value & 0xff, (value >> 8) & 0xff, show ? 1 : 0],
        value, show, accMs: value * 1000, via: 'op44program',
      },
    );
    assert.equal(session.tick().wait, null);
  }
});

test('rop4 op44: value 0 takes the live stop arm and continues', () => {
  // 47 corpus sites run `44(0,0,*)` — the ble @0x8888c arm is live.
  const session = freshSession([synthMap(921, '2c000000')]);
  session.game.insTimer4.accMs = 60000;
  session.game.insTimer4.runFlag = 1;
  assert.equal(session.loadMap(921).wait, null);
  const t = session.game.insTimer4;
  assert.equal(t.durSs, -1); // @0x92044 stop pattern
  assert.equal(t.expiryEvt, 0xff);
  // [rop4-parity-saves] the stop arm is `b TimerOff @0x888a0`; TimerOff runs TimerInit @0x9147c
  // (`strd 0,0,[gd+0x18a0]` @0x91498) so the limit is ZEROED (the old pin "leaves acc alone" was non-native).
  assert.equal(t.accMs, 0);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'timerStop'),
    {
      type: 'timerStop', mapId: 921, opcode: 44, operands: [0, 0, 0],
      value: 0, via: 'op44stop',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 op21: double sprite load records the effect and yields one frame', () => {
  // System 456 F0 wall site `21(31,0,0,8,30,0,1,8)`.
  const session = freshSession([synthMap(922, '151f0000081e000108')]);
  assert.equal(session.loadMap(922).wait, 'yield'); // DEFAULT @0x8b000, not skipping
  assert.deepEqual(
    session.effects.find((e) => e.type === 'effectImage'),
    {
      type: 'effectImage', mapId: 922, opcode: 21,
      operands: [31, 0, 0, 8, 30, 0, 1, 8],
      slot: 31, a: 0, b: 0, slot2: 30, a2: 0, b2: 1,
      via: 'SetEffectImage21',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 op21: skipping collapses the DEFAULT to continue (no StopSkip on path)', () => {
  const map = synthMap(923, '11'); // F0: inert op17, drains idle on entry
  map.functions.chunks.push({ id: 1, hex: '151f0000081e000108' }); // F1: op21
  const session = freshSession([map]);
  assert.equal(session.loadMap(923).wait, null);
  session.setSkipEvent(true);
  session.funcQueue.push({ id: 1, pc: 0, instructions: session.decodeFunction(map, 1) });
  assert.equal(session.tick().wait, null); // DEFAULT @0x8b000 yields the skip flag
  assert.ok(session.effects.some((e) => e.type === 'effectImage' && e.opcode === 21));
});
