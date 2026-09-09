/** GAME-PACK 4 (RoP4) switch-bank tests: the bit-order audit + op110 + cond 1.
 *
 * What this proves, all re-derived from `libroomofprey4.arm32` for this port
 * (accessor bodies, never the shape):
 *  - the select job's flag does NOT hold: native `GetBitSwitch @0x8fefc`
 *    shifts `idx&7` (LSB-first, `rsb r3,r3,r2` with the non-negative bias 0)
 *    and `SetBitSwitch @0x8fea8`-sibling `@0x8ff2c` sets bit `idx&7` — the
 *    port's LSB `situBytes4` is already correct. The lock test below FAILS
 *    on an MSB packing and passes on LSB, so any future "fix" in the wrong
 *    direction breaks loudly here instead of silently flipping every situ
 *    read. The select bank stays 2-bit MSB-first (`@0x8fe70` shift
 *    `2*(3-(idx&3))`): a companion assertion pins that too.
 *  - op110 (SetSwitch number 0x6e -> `@0x87e30`, case `@0x8b3fc`): operands
 *    `[op0, op1, op2]` select char-switch id `s8(op1)` := `u8(op2)` in the
 *    gd+2 2-bit MSB bank (reader `@0x90244`, writer `@0x903c8` with the
 *    signed `<= 8` guard), mirrored to gd+0x50 (`@0x903ac`) iff the value is
 *    1 and the mirror is not already 1; already-equal reads skip the write
 *    (`beq @0x87d30`); op0 == 0 yields unconditionally (`mov r5,#0`) and
 *    TickMovie case 110 (`@0x870f0`) releases via DEFAULT `@0x86d30` — an
 *    exact one-frame `yield`. op0 != 0 (native DEFAULT `@0x8b000`, unaudited
 *    `+0x790` clear), ids above 8, and values above 3 halt fail-closed.
 *  - cond 1 (`charSwitchEq @0x8bc04`) reads op110's bank back (`@0x90244`,
 *    `u8(op1) == s8(field)`): the write->read round trip is proved over
 *    real op110 bytes. Zero corpus sites — synthetic only, said plainly.
 *  - DRIVEN OVER REAL SCENE-163 (HUB) DATA: the entry runs its
 *    op90/op108[stop]/op28[hero 1]/op110[0,1,1] head (char-switch 1 := 1
 *    latched + mirrored), yields one frame, releases into op16[5]'s
 *    5-frame delay, then halts naming op97 `@0x8b3fc`-sibling `@0x8b2fc`
 *    (SetScreenEffect family: slot 97 `@0x88070` sets the `+0x764` busy byte
 *    synchronously and TickMovie `@0x86f10` parks on it via the unaudited
 *    `@0x7e0e0` stepper — no stubbed release, the wall stands with its
 *    address named).
 *  - census (live from the fixture, tallies hard-coded): 168 op110 sites
 *    corpus-wide (scenes + system banks), operand domains op0 {0,1}, op1
 *    0..8, op2 0..2; the three op0 == 1 sites live in system bank 372.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { ROP4_FUNCTION_ROUTES, RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import {
  getSwitchSelect4,
  setSwitchSelect4,
  getSwitchSitu4,
  setSwitchSitu4,
  getSwitchChar4,
  setSwitchChar4,
  getSwitchCharMirror4,
  ROP4_CHAR_SWITCH_GUARD,
} from '../src/game/rop4/state4.js';

const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));
const proofFile = fileURLToPath(new URL('./fixtures/rop4-switch/switch-proof.json', import.meta.url));

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}

function sceneMap(record) {
  return {
    id: record.id,
    imageId: 0,
    doors: [],
    functions: record.functions,
    conditions: record.conditions,
    strings: record.strings,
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

test('rop4 switch routes: op110 runs from the SetSwitch case @0x8b3fc', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[110], 3);
  assert.equal(ROP4_FUNCTION_ROUTES[110].addr, 0x8b3fc);
  assert.equal(ROP4_FUNCTION_ROUTES[110].route, 'run');
  assert.equal(ROP4_CHAR_SWITCH_GUARD, 8);
});

test('rop4 situ packing: LSB-first lock (fails on MSB, passes on LSB)', () => {
  // Native `GetBitSwitch @0x8fefc`: byte `bank[idx>>3]`, shift `idx&7`
  // (for idx >= 0). An MSB packing would put id 0 at 0x80, id 1 at 0x40,
  // id 8 at byte 1's 0x80; LSB puts them at 0x01, 0x02, byte1 0x01.
  const session = freshSession([synthMap(700, '11')]);
  session.loadMap(700);
  const g = session.game;
  assert.deepEqual(g.situBytes4, []);
  setSwitchSitu4(g, 0, 1);
  assert.equal(g.situBytes4[0], 0x01);
  setSwitchSitu4(g, 1, 1);
  assert.equal(g.situBytes4[0], 0x03);
  setSwitchSitu4(g, 7, 1);
  assert.equal(g.situBytes4[0], 0x83);
  setSwitchSitu4(g, 8, 1);
  assert.equal(g.situBytes4[1], 0x01);
  assert.equal(g.situBytes4[0], 0x83);
  // Reads agree bit-exactly with the native byte/bit arithmetic.
  for (const id of [0, 1, 7, 8]) assert.equal(getSwitchSitu4(g, id), 1);
  for (const id of [2, 3, 4, 5, 6, 9]) assert.equal(getSwitchSitu4(g, id), 0);
  // Clearing restores the byte (writer `@0x8ff2c` bic path).
  setSwitchSitu4(g, 0, 0);
  assert.equal(g.situBytes4[0], 0x82);
  assert.equal(getSwitchSitu4(g, 0), 0);
  // Cond 11 reads the same bank (case @0x8bdb0 -> @0x90a88).
  const cond = (ops) => session.evaluateCondition(
    { code: 11, operands: Uint8Array.from(ops), offset: 0 }, 0,
  );
  assert.equal(cond([1]), true);
  assert.equal(cond([0]), false);
});

test('rop4 select packing: 2-bit MSB-first stays pinned', () => {
  // Native `Get2BitSwitch @0x8fe70`: byte `bank[idx>>2]`, shift
  // `2*(3-(idx&3))`. Guards the select fix against an LSB regression.
  const session = freshSession([synthMap(701, '11')]);
  session.loadMap(701);
  const g = session.game;
  setSwitchSelect4(g, 0, 1);
  assert.equal(g.selectBytes4[0], 0x40);
  setSwitchSelect4(g, 3, 1);
  assert.equal(g.selectBytes4[0], 0x41);
  setSwitchSelect4(g, 4, 2);
  assert.equal(g.selectBytes4[1], 0x80);
  assert.equal(getSwitchSelect4(g, 0), 1);
  assert.equal(getSwitchSelect4(g, 3), 1);
  assert.equal(getSwitchSelect4(g, 4), 2);
});

test('rop4 char bank: 2-bit MSB-first at gd+2 plus the gd+0x50 mirror', () => {
  // Same `Get2BitSwitch @0x8fe70` shape as select, via `@0x90244/@0x90260`.
  const session = freshSession([synthMap(702, '11')]);
  session.loadMap(702);
  const g = session.game;
  setSwitchChar4(g, 1, 1);
  assert.equal(g.charBytes4[0], 0x10);
  assert.equal(getSwitchChar4(g, 1), 1);
  assert.equal(getSwitchCharMirror4(g, 1), 0);
  assert.equal(ROP4_CHAR_SWITCH_GUARD, 8);
  assert.throws(() => setSwitchChar4(g, 9, 1), /above the native <= 8 writer guard/);
  assert.throws(() => setSwitchChar4(g, 1, 4), /outside 0..3/);
});

test('rop4 op110: [0,1,1] latches char-switch 1 := 1 with mirror, then yields', () => {
  const session = freshSession([synthMap(710, '6e000101')]);
  const snap = session.loadMap(710);
  assert.equal(snap.wait, 'yield');
  assert.equal(getSwitchChar4(session.game, 1), 1);
  assert.equal(getSwitchCharMirror4(session.game, 1), 1);
  const fx = session.effects.find((e) => e.type === 'charSwitch');
  assert.deepEqual(
    [fx.id, fx.value, fx.before, fx.wrote, fx.mirrored],
    [1, 1, 0, true, true],
  );
  assert.equal(fx.via, 'SetSwitch6e');
  // TickMovie case 110 (@0x870f0, op0 != 1) releases via DEFAULT @0x86d30.
  const idle = session.tick();
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
});

test('rop4 op110: already-equal reads skip the write (beq @0x87d30)', () => {
  const session = freshSession([synthMap(711, '6e000101')]);
  setSwitchChar4(session.game, 1, 1);
  session.loadMap(711);
  const fx = session.effects.find((e) => e.type === 'charSwitch');
  assert.deepEqual([fx.before, fx.wrote, fx.mirrored], [1, false, false]);
  assert.equal(session.snapshot().wait, 'yield');
  session.tick();
});

test('rop4 op110: mirror skipped when already 1, taken for other values', () => {
  // Value 2 writes the bank but never mirrors (mirror is value-1-only).
  const two = freshSession([synthMap(712, '6e000102')]);
  two.loadMap(712);
  assert.equal(getSwitchChar4(two.game, 1), 2);
  assert.equal(getSwitchCharMirror4(two.game, 1), 0);
  const fx2 = two.effects.find((e) => e.type === 'charSwitch');
  assert.deepEqual([fx2.wrote, fx2.mirrored], [true, false]);
  two.tick();
  // Value 0 clears a latched field, mirror untouched.
  const clear = freshSession([synthMap(713, '6e000100')]);
  setSwitchChar4(clear.game, 1, 1);
  clear.loadMap(713);
  assert.equal(getSwitchChar4(clear.game, 1), 0);
  assert.deepEqual(
    [clear.effects.find((e) => e.type === 'charSwitch').wrote,
      clear.effects.find((e) => e.type === 'charSwitch').mirrored],
    [true, false],
  );
  clear.tick();
});

test('rop4 op110 fail-closed: id guard and field width halt; flag 1 no longer halts (H1)', () => {
  // H1 `op110-flag1-halt` REFUTED the old DEFAULT-routing halt: the worker
  // @0x87e30 runs the SAME write for every token0; only the TAIL differs —
  // token0==1 && token2==1 -> StopSkip @0x87e84 + `b SetCollectPopup
  // @0x95d6c(r0=[g]+0xc0, r1=3, id)` @0x87e88 (the kind-3 card; the write
  // lands first), token0==1 && token2==0 releases with the write, and the
  // case epilogue @0x8b40c reads the flag (0 -> unconditional yield, !=0 ->
  // skip-flag read CONTINUE while skipping). The [evmgr+#0x790] clear at
  // @0x8aff8 belongs to op32's slot — unreachable from here. Proof of the
  // flag-1 arms (write + popup park) lives in tests/rop4-audit-H1-vm.test.js.
  // s8(op1) > 8 never reaches Set2BitSwitch (@0x903c8 `ble` guard) — even
  // under flag 1 the guard still halts before any popup.
  assert.throws(() => freshSession([synthMap(720, '6e010901')]).loadMap(720), /outside the audited 0..8/);
  // Values above 3 would corrupt the neighbouring field (@0x8fea8 orr).
  assert.throws(() => freshSession([synthMap(722, '6e000104')]).loadMap(722), /outside the 2-bit field/);
  assert.throws(() => freshSession([synthMap(723, '6e010104')]).loadMap(723), /outside the 2-bit field/);
});

test('rop4 cond 1: charSwitchEq reads op110 bank back (zero corpus sites)', () => {
  const session = freshSession([synthMap(730, '6e000101')]);
  session.loadMap(730);
  const cond = (ops) => session.evaluateCondition(
    { code: 1, operands: Uint8Array.from(ops), offset: 0 }, 0,
  );
  assert.equal(cond([1, 1]), true);
  assert.equal(cond([1, 0]), false);
  assert.equal(cond([2, 1]), false);
  session.tick();
  // Negative s8 ids floor-map natively: halt, never a neighbour read.
  assert.throws(() => cond([255, 1]), /cond 1 char id -1 is negative/);
});

test('rop4 hub entry: scene-163 F0 latches char-switch 1 and runs on past the delay', () => {
  const proof = JSON.parse(fs.readFileSync(proofFile, 'utf8'));
  const scenario = loadScenario();
  const f0 = scenario.byScene.get(163).functions.chunks[0].hex;
  assert.equal(f0.slice(0, 28), proof.hub163.f0HeadHex);
  assert.equal(f0.slice(28, 50), proof.hub163.f0NextHex);
  const head = decodeRoP4Function(proof.hub163.f0HeadHex, {});
  assert.deepEqual(head.map((i) => i.opcode), [90, 108, 28, 110]);
  assert.deepEqual([...head[3].operands], [0, 1, 1]);
  const session = freshSession([sceneMap(scenario.byScene.get(163))]);
  const snap = session.loadMap(163);
  // The head ran: screen effect, BGM stop, hero 1 (+cond-9 mirror cell),
  // then op110 latched char-switch 1 := 1 with the gd+0x50 mirror.
  assert.equal(snap.wait, 'yield');
  assert.equal(session.mapId, 163);
  assert.equal(session.pendingMapId, null);
  assert.deepEqual(session.effects.map((e) => e.type),
    // [tick-fix] audit H10 (V2-A4): SetSituDraw @0x93e1c runs at scene load (ObjectAutoSet @0xa7ba0 -> CheckSituSwOn @0x935d4) before the function head - situDraw leads the entry effects
    ['situDraw', 'mapEnter', 'screenEffect', 'bgm', 'heroChar', 'charSwitch']);
  assert.equal(session.game.heroChar, 1);
  assert.equal(session.game.contextByte, 1);
  assert.equal(getSwitchChar4(session.game, 1), 1);
  assert.equal(getSwitchCharMirror4(session.game, 1), 1);
  // The one-frame yield releases into op16[5]'s counted delay ...
  const delayed = session.tick();
  assert.equal(delayed.wait, 'delay');
  assert.equal(session.delayTicks, 5);
  assert.equal(session.game.frameDelay4, 5);
  // ... which drains without error. op97 used to wall the entry here at
  // offset 16; its release is now the reversed ProcEvt countdown (see
  // tests/rop4-wait.test.js for the contract and the full hub drive). This
  // test owns the SWITCH half: the latch must survive the whole run, and
  // the entry must never wander into another map on its own.
  for (let i = 0; i < 8; i += 1) session.tick();
  assert.equal(session.error, null);
  assert.equal(session.mapId, 163);
  assert.equal(session.pendingMapId, null);
  assert.equal(getSwitchChar4(session.game, 1), 1);
  assert.equal(getSwitchCharMirror4(session.game, 1), 1);
  // Nothing on the entry path touches a second char id.
  for (let id = 0; id <= 8; id += 1) {
    if (id !== 1) assert.equal(getSwitchChar4(session.game, id), 0, `char id ${id} moved`);
  }
});

test('rop4 op110 census: 168 sites, domains op0 {0,1} / op1 0..8 / op2 0..2', () => {
  const proof = JSON.parse(fs.readFileSync(proofFile, 'utf8'));
  const raw = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
  const sites = [];
  for (const s of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of s.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        const n = FUNCTION_WIDTHS_ROP4[op];
        const ops = [...b.subarray(i, i + n)];
        i += n;
        if (op === 110) sites.push({ bank: s.id, chunk: c.id, ops });
      }
    }
  }
  assert.equal(sites.length, proof.op110Census.sites);
  assert.deepEqual([...new Set(sites.map((s) => s.ops[0]))].sort(), proof.op110Census.op0Domain);
  assert.deepEqual([...new Set(sites.map((s) => s.ops[1]))].sort((a, b) => a - b), proof.op110Census.op1Domain);
  assert.deepEqual([...new Set(sites.map((s) => s.ops[2]))].sort(), proof.op110Census.op2Domain);
  const flagged = sites.filter((s) => s.ops[0] === 1);
  assert.equal(flagged.length, proof.op110Census.flag1Sites.length);
});
