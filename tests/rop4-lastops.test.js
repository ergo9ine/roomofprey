/** RoP4 op46 (ins-timer duration) + op40 (pass-char clear) — native reversal.
 *
 * - Jump-table check (by hand from the guest, `EventMgr::onFunction @0x8add8`:
 *   `cmp r6,#0x78 @0x8ae08` + `addls pc,pc,r6,lsl #2 @0x8ae0c`, live base
 *   PC+8 = 0x8ae14, out-of-range DEFAULT in the addls+4 slot @0x8ae10 ->
 *   0x8b000): slot op46 @0x8aecc holds the word targeting 0x8b0e0; slot
 *   op40 @0x8aeb4 holds the word targeting 0x8b770; op0 @0x8ae14 ->
 *   0x8b5d8 and op120 @0x8aff4 -> 0x8b770 bracket the table. Widths are
 *   read from opcode.js, not re-derived (op46 = 3, direct `mov r1,#3
 *   @0x8b0e8`; op40 = 0, argless SetSwitch tier-2 number).
 * - op46 = case @0x8b0e0: `durSs [gd+0x189a] := s16(token0..1)`
 *   (`UM_ByteToInt16 @0xd2818` + `strh @0x8b11c`), `expiryEvt [gd+0x189c]
 *   := u8(token2)` (`strb @0x8b124`), `mov r5,#1` CONTINUE. No skip read,
 *   no latch, no hold: TickMovie never consulted (the op44 precedent);
 *   TickMovie case 46 -> DEFAULT @0x86d30 anyway (table @0x86afc+46*4).
 *   No park on any of the four contracts. Read back by cond 12
 *   (`timerRemain @0x8bde0`, natively; the cond itself stays fail-closed,
 *   exactly like op44's landing) with the op44/op45 bank mates: STATE in
 *   insTimer4. Corpus 49 sites (47 reachable), s16
 *   {0:34, 1:7, 10, 15, 20, 30, 40, 45}, expiryEvt always 3. No branch is
 *   native-only: the store is unconditional (unlike op44 there is no `ble`
 *   stop arm, so the 34 value-0 sites are live stores of durSs := 0).
 * - op40 = case @0x8b770 (`mov r1,r6; bl SetSwitch @0x87b00`, number 0x28):
 *   tier-2 slot 0 @0x87d34 tails to @0x90fc0 (sole binary-wide caller),
 *   whose loop stores -1 across 165 halfwords (330 bytes, `cmp r2,#0x14a`)
 *   at gd+0x16B8, then `mov r5,#0` unconditional yield. TickMovie case 40
 *   -> DEFAULT @0x86d30 (table @0x86afc+40*4): exact one-frame yield, no
 *   park on any of the four contracts. READER SWEEP (base-derivation —
 *   direct imm cannot encode 0x16B8): all 14 `+#0x1680` users classified
 *   (8 FS_Save/Load, self, gd+0x167A getter, gd+0x16AE neighbour writer,
 *   DGame zero-fill init, 2 Draw reads). No cond, no TickMovie arm, no op
 *   reads the block back. Banked STATE anyway: save-persisted (DGame
 *   +0x140A, SlotEvent +VAR) with an exact bulk writer — the op113
 *   precedent. `passChar4`, 165 s16, default 0. Corpus: 3 sites, argless.
 * - op95 is NOT landed here: it landed separately in
 *   tests/rop4-op43-op95.test.js (native case @0x8b2fc, slot k=13 handler
 *   @0x88208 tailing `b @0x7e738 @0x8821c`: token0 == 0 clears the shared
 *   tone banks with a one-frame yield; token0 != 0 arms busy/mode 2 plus
 *   the `+0x776` gate and parks under TickMovie-95 `@0x86e4c`. The
 *   ProcEvt mode-2 block `@0x7e198` zeroes the gate on the first pump —
 *   entered with r2 = mode<<24 (`@0x7e0f0` at ProcEvt entry), so the
 *   `cmp r2,#0x2000000` gate is TAKEN for mode 2 always, refuting the
 *   caller-passed-latch reading that deferred this opcode: the park is
 *   the dispatch tick plus exactly one held tick, touching neither
 *   busy/mode nor the `+0x765` countdown).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import {
  ROP4_FUNCTION_ROUTES,
  RoP4GameSession,
} from '../src/game/rop4/vm-rop4.js';
import { ROP4_PASSCHAR_CELL_COUNT } from '../src/game/rop4/state4.js';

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

test('rop4 lastops: widths read from opcode.js, cases from the jump table', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[46], 3); // direct mov r1,#3 @0x8b0e8
  assert.equal(FUNCTION_WIDTHS_ROP4[40], 0); // argless SetSwitch number
  assert.equal(ROP4_FUNCTION_ROUTES[46].addr, 0x8b0e0);
  assert.equal(ROP4_FUNCTION_ROUTES[40].addr, 0x8b770);
  assert.equal(ROP4_FUNCTION_ROUTES[46].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[40].route, 'run');
  // Table geometry: 0x8ae14 + op*4 lands on the asserted case.
  assert.equal(0x8ae14 + 46 * 4, 0x8aecc);
  assert.equal(0x8ae14 + 40 * 4, 0x8aeb4);
});

test('rop4 op46: duration store programs the ins-timer bank and continues', () => {
  // Reachable corpus sites: `46(0,0,3)` x34, `46(1,0,3)` x7, plus
  // 10/15/20/30/40/45 singletons, expiryEvt always 3.
  for (const [hex, durSs] of [['2e000003', 0], ['2e010003', 1], ['2e1e0003', 30], ['2e280003', 40]]) {
    const session = freshSession([synthMap(930, hex)]);
    assert.equal(session.loadMap(930).wait, null); // mov r5,#1 CONTINUE
    const t = session.game.insTimer4;
    assert.equal(t.durSs, durSs); // unconditional store, even value 0
    assert.equal(t.expiryEvt, 3);
    assert.equal(t.accMs, 0); // the duration arm leaves acc alone
    assert.equal(t.runFlag, 0);
    assert.deepEqual(
      session.effects.find((e) => e.type === 'timerDuration'),
      {
        type: 'timerDuration', mapId: 930, opcode: 46,
        operands: [durSs & 0xff, (durSs >> 8) & 0xff, 3],
        durSs, expiryEvt: 3, via: 'op46duration',
      },
    );
    assert.equal(session.tick().wait, null);
  }
});

test('rop4 op46: re-programs durSs over op44 programming (sibling precedent)', () => {
  const session = freshSession([synthMap(931, '2e0f0003')]);
  session.game.insTimer4.accMs = 30000;
  session.game.insTimer4.runFlag = 1;
  session.game.insTimer4.durSs = -1; // op44's program pattern
  session.game.insTimer4.expiryEvt = 0;
  assert.equal(session.loadMap(931).wait, null);
  const t = session.game.insTimer4;
  assert.equal(t.durSs, 15);
  assert.equal(t.expiryEvt, 3);
  assert.equal(t.accMs, 30000); // untouched, like the stop arm
  assert.equal(t.runFlag, 1);
  assert.equal(session.tick().wait, null);
});

test('rop4 op40: bulk -1 clear of the pass-char block, one-frame yield', () => {
  assert.equal(ROP4_PASSCHAR_CELL_COUNT, 165); // 330 bytes @0x90fe0
  const session = freshSession([synthMap(932, '28')]);
  assert.deepEqual(session.game.passChar4, new Array(165).fill(0)); // DGame zero base
  assert.equal(session.loadMap(932).wait, 'yield'); // mov r5,#0 (TickMovie-40 DEFAULT)
  assert.deepEqual(session.game.passChar4, new Array(165).fill(-1));
  assert.deepEqual(
    session.effects.find((e) => e.type === 'passCharClear'),
    {
      type: 'passCharClear', mapId: 932, opcode: 40, operands: [],
      cells: 165, value: -1, via: 'SetSwitch28',
    },
  );
  assert.equal(session.tick().wait, null); // DEFAULT @0x86d30 releases next frame
});

test('rop4 lastops: checkpoint round-trips the pass-char lane wholesale', () => {
  const session = freshSession([synthMap(933, '11')]);
  assert.equal(session.loadMap(933).wait, null);
  const before = session.exportRoP4Checkpoint();
  assert.equal(before.passChar4.length, 165);
  assert.deepEqual(before.passChar4, new Array(165).fill(0));
  session.game.passChar4 = new Array(165).fill(-1);
  assert.deepEqual(session.exportRoP4Checkpoint().passChar4, new Array(165).fill(-1));
  session.importRoP4Checkpoint(before);
  assert.deepEqual(session.exportRoP4Checkpoint().passChar4, new Array(165).fill(0));
  assert.throws(
    () => session.importRoP4Checkpoint({ ...before, passChar4: new Array(164).fill(0) }),
    /passChar4 must hold exactly 165/,
  );
});
