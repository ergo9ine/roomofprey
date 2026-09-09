/** GAME-PACK 4 (RoP4) cond 0 — native single-bit rule vs the port's per-operand split.
 *
 * RED-BY-DESIGN (fails against today's `src/`; DO NOT run in a shared lane
 * while red — a pack-1 chain is mid-run and any red lane output poisons it).
 * Run only in isolation AFTER the freeze lifts, or not at all until the
 * integrator lands the patch pinned in `.analysis/rop4/spec-vm/cond0.md`.
 *
 * Native rule, re-derived from `libroomofprey4.arm32` (not trusted prose):
 * - `EventMgr::onCondition @0x8ba6c`, `cmp r1,#0x12 @0x8ba84`,
 *   `addls pc,pc,r1,lsl#2 @0x8ba88`, table @0x8ba90; out-of-range DEFAULT in
 *   the SEPARATE addls+4 slot @0x8ba8c -> @0x8bb00. Case-0 slot @0x8ba90 ->
 *   @0x8bbc4. Case 0 is NOT the default.
 * - Handler @0x8bbc4: `mov r1,#1 @0x8bbc4` (GetCondByteToken WIDTH, not a slot),
 *   `bl @0x88d0c`, `ldrb r2,[r5,#0xcc] @0x8bbcc` (u8 operand), `cmp r2,#0`,
 *   `beq @0x8bb00` (operand 0 -> hard-false epilogue `mov r0,#0`), then
 *   `sub r2,r2,#1 @0x8bbdc` and `mov r1,#2 @0x8bbe0` (bytes `02 10 a0 e3`):
 *   r1 = 2 is GetBuyItem's FIRST argument (the bank id), r2 = operand-1 is its
 *   SECOND argument (the s16 bit index) — r2 is untouched between @0x8bbdc and
 *   `bl GetBuyItem @0x8bbec`. (An earlier revision of this file called the
 *   `sub` dead; the unicorn run of the real onCondition shows operands 1 and 2
 *   test different bits — rop4-vm-cpu.py condfuzz.)
 * - `GameData::GetBuyItem @0x91404` serves three 1-bit banks via
 *   `GetBitSwitch @0x8fefc` (bit `idx&7` of byte `idx>>3`, LSB first): id 0 ->
 *   gd+0x1845 (@0x91434), id 1 -> gd+0x1846 (@0x91464), id 2 -> gd+0x1847
 *   (@0x9144c); anything else returns -1.
 * Net: operand 0 -> false; operand n >= 1 -> bit (n-1) of gd+0x1847 == 1.
 * Port `buyItems[0]/[1]` = bits 0/1 of that byte (corpus domain {1,2}).
 *
 * Corpus: 6 cond-0 sites, domain {1,2}, scenes {0,48} only (see buygate.md).
 * Scene-0 C0 `ff03030301fe0201fe010100` decodes to `c0[2] F1 / c0[1] F1 / F0`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { parseRoP4ConditionChunk } from '../src/game/rop4/cond.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const fixtureFile = fileURLToPath(new URL('./fixtures/rop4-cond0/cond0.json', import.meta.url));
const fixture = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));

const H = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));

function synthMap(id) {
  return {
    id, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(id = 730) {
  const session = new RoP4GameSession({
    maps: [synthMap(id)], sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 }, clearCount: 0,
  });
  session.loadMap(id);
  return session;
}

const cond = (session, code, ops) => session.evaluateCondition(
  { code, operands: Uint8Array.from(ops), offset: 0 }, 0,
);

// ---- Green anchor: what the red tests act on (passes both ways) ----

test('rop4 cond0 anchor: scene-0 C0 is c0(2)->F1, c0(1)->F1, default F0', () => {
  const nodes = parseRoP4ConditionChunk(H('ff03030301fe0201fe010100'), 2, {});
  const fmt = (ns) => ns.map((n) => (n.kind === 'cond'
    ? `c${n.code}[${Array.from(n.operands)}]` : `F${n.id}`)).join(' ');
  assert.deepEqual(nodes[0].branches.map(fmt), fixture.scene0Arms);
});

// ---- Green controls: operand 0 is false under both rules ----

test('rop4 cond0 control: operand 0 is false in every flag state', () => {
  for (const state of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const session = freshSession(731);
    session.game.buyItems = [...state];
    assert.equal(cond(session, 0, [0]), false, `operand 0 with ${state}`);
  }
});

// ---- operand n reads bit n-1 of gd+0x1847 (unicorn-verified) ----

test('rop4 cond0 NATIVE: cond0(1) with buyItems [1,0] is TRUE, cond0(2) FALSE (bit 0 set)', () => {
  const session = freshSession(732);
  session.game.buyItems = [1, 0];
  assert.equal(cond(session, 0, [1]), true);
  assert.equal(cond(session, 0, [2]), false);
});

test('rop4 cond0 NATIVE: cond0(1) with buyItems [0,1] is FALSE, cond0(2) TRUE (bit 1 set)', () => {
  const session = freshSession(733);
  session.game.buyItems = [0, 1];
  assert.equal(cond(session, 0, [1]), false);
  assert.equal(cond(session, 0, [2]), true);
});

// ---- each operand follows its OWN bit; bits past the modelled two read 0 ----

test('rop4 cond0 NATIVE: operands 1 and 2 follow their own bits (GetBitSwitch(gd+0x1847, op-1))', () => {
  for (const [state, want1, want2] of [[[1, 0], true, false], [[0, 1], false, true], [[1, 1], true, true], [[0, 0], false, false]]) {
    const session = freshSession(734);
    session.game.buyItems = [...state];
    assert.equal(cond(session, 0, [1]), want1, `operand 1 with buyItems ${state}`);
    assert.equal(cond(session, 0, [2]), want2, `operand 2 with buyItems ${state}`);
    assert.equal(cond(session, 0, [3]), false, `operand 3 (bit 2) has no in-port writer: ${state}`);
  }
});
