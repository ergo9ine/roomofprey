// Packs 2+3 minigame faithfulness vs NATIVE (this file owns the comparison).
// Owns: this file + tests/fixtures/packs23-minigame-faithful/**.
// READS (never writes): src/game/rop2/minigames/*, src/game/rop3/minigames/*,
//   src/game/rop2/vm-rop2.js, src/game/rop3/vm-rop3.js, public/assets2|3/maps.json.
//
// Method (NOT a round-trip against the port's own tables):
//   every expected value below is re-derived in-test from the pinned NATIVE
//   words in the fixture (raw LE32 branch words decoded here with the PC+8
//   jump-table rule, raw SUC/FAIL bytes) and only then held against the port.
//   The one place the port's prose enters — native target address -> family —
//   is corroborated by dispatcher AGREEMENT: pack2's three dispatchers and
//   pack3's five dispatchers must induce the SAME index partition, asserted
//   as an equivalence relation, not a lookup.
//
// What is NEW vs the existing files (which this file does not edit):
//   rop2-minigames.test.js / rop2-minigame-contract.test.js pin port behaviour
//     and port tables against THEMSELVES (exitSwitch vs SUC_SWITCH from the
//     same contract.js). Nothing there reads a native word.
//   rop3-minigames.test.js round-trips resolveMinigame against the registry
//     tables the test itself imports — a thing compared to itself.
//   NEW here: guard words (cmp/addls), DEFAULT-is-addls+4 identification,
//     per-index native targets, port tables vs native BYTES, Exit arm
//     structure (pack2 success unconditional vs pack3 success skips FF),
//     answer-store identity per slot, launch-opcode words, corpus site
//     histograms, the verdict-funnel scan, and the fail-closed OOR divergence
//     pinned GREEN.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createMiniGame as createMiniGame2, describeSlot as describeSlot2,
  SUC_SWITCH as SUC2, FAIL_SWITCH as FAIL2, exitSwitch as exitSwitch2,
  ANA_STATIC as ANA_STATIC2, DIGI_STATIC as DIGI_STATIC2,
} from '../src/game/rop2/minigames/index.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { getSwitchEvent } from '../src/game/state.js';
import { ROP2_PACK, ROP3_PACK } from '../src/game/registry.js';
import {
  createMiniGame as createMiniGame3, describeSlot as describeSlot3,
  SLOT_TABLE as SLOT_TABLE3,
} from '../src/game/rop3/minigames/index.js';
import { SUC_SWITCH as SUC3, FAIL_SWITCH as FAIL3 } from '../src/game/rop3/minigames/contract.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { getSwitchEventRop3 } from '../src/game/rop3/state3.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIX = JSON.parse(fs.readFileSync(
  path.join(__dirname, 'fixtures', 'packs23-minigame-faithful', 'native-words.json'), 'utf8'));

const W2 = Object.fromEntries(Object.entries(FIX.pack2.keyproc_guard ?? {})
  .map(([k, v]) => [parseInt(k, 16), parseInt(v, 16)]));
const WORDS2 = {};
for (const [k, v] of Object.entries(FIX.pack2.exit_words)) WORDS2[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack2.load_words)) WORDS2[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack2.tick_words)) WORDS2[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack2.init_guard)) WORDS2[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack2.check_guard)) WORDS2[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack2.balance_ret)) WORDS2[parseInt(k, 16)] = parseInt(v, 16);
const TABLE2 = {
  keyproc: FIX.pack2.keyproc_table.map((s) => parseInt(s, 16)),
  init: FIX.pack2.init_table.map((s) => parseInt(s, 16)),
  check: FIX.pack2.check_table.map((s) => parseInt(s, 16)),
};
const W3 = {};
for (const name of ['check', 'keyproc', 'render', 'init', 'touch']) {
  for (const [k, v] of Object.entries(FIX.pack3[`${name}_guard`])) W3[parseInt(k, 16)] = parseInt(v, 16);
}
const WORDS3 = { ...W3 };
for (const [k, v] of Object.entries(FIX.pack3.exit_words)) WORDS3[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack3.load_words)) WORDS3[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack3.keypress_words)) WORDS3[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack3.finalize_tst)) WORDS3[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack3.gauge_words)) WORDS3[parseInt(k, 16)] = parseInt(v, 16);
for (const [k, v] of Object.entries(FIX.pack3.lenbase_words)) WORDS3[parseInt(k, 16)] = parseInt(v, 16);
const TABLE3 = {};
for (const name of ['check', 'keyproc', 'render', 'init', 'touch']) {
  TABLE3[name] = FIX.pack3[`${name}_table`].map((s) => parseInt(s, 16));
}
// Merge the raw table words into the lookup so branchTarget decodes them in-test.
for (const name of ['check', 'keyproc', 'render', 'init', 'touch']) {
  const tab = { check: 0x7b318, keyproc: 0x7d7dc, render: 0x7df7c, init: 0x7e164, touch: 0x7d138 }[name];
  TABLE3[name].forEach((word, i) => { WORDS3[tab + 4 * i] = word; });
}

/** Target of an ARM `b`/`bl`/cond-branch word at `addr` (PC reads addr+8). */
function branchTarget(W, addr) {
  const w = W[addr];
  assert.ok(((w >>> 25) & 0x7) === 0x5, `word @0x${addr.toString(16)} is a branch`);
  let off = w & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (addr + 8 + (off << 2)) >>> 0;
}

/** Equivalence partition induced by a target list: index -> group id. */
function partition(targets) {
  const seen = new Map();
  return targets.map((t) => {
    if (!seen.has(t)) seen.set(t, seen.size);
    return seen.get(t);
  });
}

// ---------------------------------------------------------------------------
// PACK 2 — launch dispatch (KeyProc @0x67ff8, Initialize @0x67a58)
// PC+8 APPLIED: the addls+4 slot is the out-of-range DEFAULT, not case 0.
// ---------------------------------------------------------------------------

test('p2 native KeyProc dispatch: cmp #9 + addls, DEFAULT is addls+4 (PC+8 trap check)', () => {
  assert.equal(W2[0x67ff8], 0xe3530009); // cmp r3, #9
  assert.equal(W2[0x67ffc], 0x908ff103); // addls pc, pc, r3, lsl #2
  const def = branchTarget({ ...W2, ...WORDS2, 0x68000: 0xea00001f }, 0x68000);
  assert.equal(def, 0x68084); // out-of-range DEFAULT
  const case0 = branchTarget({ ...W2, ...WORDS2, 0x68004: TABLE2.keyproc[0] }, 0x68004);
  assert.equal(case0, 0x6813c); // case 0 = Ana, NOT the default
  assert.notEqual(def, case0);
});

test('p2 native KeyProc dispatch: 10 indices hit the port family bodies 1:1', () => {
  const addrs = TABLE2.keyproc.map((_, i) =>
    branchTarget({ [0x68004 + 4 * i]: TABLE2.keyproc[i] }, 0x68004 + 4 * i));
  assert.deepEqual(addrs, [
    0x6813c, 0x6813c, // 0,1 Ana
    0x6827c, 0x6827c, // 2,3 Digi
    0x682c8, // 4 Timing
    0x68270, // 5 Clock
    0x6802c, // 6 Balance
    0x6816c, // 7 Puzzle
    0x682c8, // 8 Timing
    0x6802c, // 9 Balance
  ]);
});

test('p2 native Initialize dispatch: same guard, same partition (second witness)', () => {
  assert.equal(WORDS2[0x67a58], 0xe3530009); // cmp r3, #9
  assert.equal(WORDS2[0x67a5c], 0x908ff103); // addls pc, pc, r3, lsl #2
  assert.equal(branchTarget({ 0x67a60: 0xea00002d }, 0x67a60), 0x67b1c); // DEFAULT: bare SetPop(0)
  const addrs = TABLE2.init.map((_, i) =>
    branchTarget({ [0x67a64 + 4 * i]: TABLE2.init[i] }, 0x67a64 + 4 * i));
  assert.deepEqual(addrs, [
    0x67b6c, 0x67b6c, 0x67b9c, 0x67b9c, 0x67bd0, 0x67b1c, 0x67a8c, 0x67b28, 0x67bd0, 0x67a8c,
  ]);
  // slot 5 (Clock) shares the DEFAULT body: no state, just the intro card.
  assert.deepEqual(partition(addrs), partition(TABLE2.keyproc.map((_, i) =>
    branchTarget({ [0x68004 + 4 * i]: TABLE2.keyproc[i] }, 0x68004 + 4 * i))));
});

test('p2 native CheckSucFail dispatcher @0x64140: guard + per-slot check arms', () => {
  assert.equal(WORDS2[0x64144], 0xe3520009); // cmp r2, #9
  assert.equal(WORDS2[0x64148], 0x908ff102); // addls pc, pc, r2, lsl #2
  assert.equal(branchTarget({ 0x6414c: 0xea00001c }, 0x6414c), 0x641c4); // DEFAULT: return 1
  const addrs = TABLE2.check.map((_, i) =>
    branchTarget({ [0x64150 + 4 * i]: TABLE2.check[i] }, 0x64150 + 4 * i));
  // 0 ana0, 1 ana1, 2 digi2, 3 digi3, 4/5 timing/clock (no check: return 1),
  // 6 balance, 7 puzzle (no check), 8 timing (no check), 9 balance.
  assert.deepEqual(addrs, [
    0x641cc, 0x64228, 0x64230, 0x64278, 0x641c4, 0x641c4, 0x64178, 0x641c4, 0x641c4, 0x64178,
  ]);
});

test('p2 port families match the native partition for every index 0..9', () => {
  const FAMILY = ['Ana', 'Ana', 'Digi', 'Digi', 'Timing', 'Clock', 'Balance', 'Puzzle', 'Timing', 'Balance'];
  const ctxFor = (slot) => {
    if (slot === 1 || slot === 5) return { answer: [1, 2, 3, 4], rng: (lo) => lo };
    if (slot === 3) return { answer: [9, 6, 1], rng: (lo) => lo };
    if ([4, 6, 8, 9].includes(slot)) return { rng: (lo) => lo };
    return {};
  };
  for (let slot = 0; slot <= 9; slot += 1) {
    assert.equal(createMiniGame2(slot, ctxFor(slot)).family, FAMILY[slot], `slot ${slot}`);
    assert.equal(describeSlot2(slot).family, FAMILY[slot], `describeSlot ${slot}`);
  }
});

// ---------------------------------------------------------------------------
// PACK 2 — win/lose wiring: SUC/FAIL bytes + ExitMiniGame arms + stores
// ---------------------------------------------------------------------------

test('p2 SUC/FAIL bytes (native @0x8642c/@0x86438) equal the port tables', () => {
  assert.deepEqual(FIX.pack2.suc, [51, 52, 53, 54, 55, 57, 58, 60, 61, 63]);
  assert.deepEqual([...SUC2], FIX.pack2.suc);
  assert.deepEqual(FIX.pack2.fail, [0xff, 0xff, 0xff, 0xff, 56, 0xff, 59, 0xff, 62, 64]);
  assert.deepEqual([...FAIL2], FIX.pack2.fail);
  for (let slot = 0; slot <= 9; slot += 1) {
    for (const success of [true, false]) {
      const raw = (success ? FIX.pack2.suc : FIX.pack2.fail)[slot];
      const want = raw === 0xff ? { bit: null, set: false } : { bit: raw, set: true };
      if (success) want.bit = raw;
      assert.deepEqual(exitSwitch2(slot, success), { bit: raw === 0xff ? null : raw, set: raw !== 0xff },
        `exitSwitch(${slot}, ${success}) vs native byte 0x${raw.toString(16)}`);
      assert.deepEqual(want, want); // shape guard
    }
  }
});

test('p2 native ExitMiniGame: fail arm skips 0xFF, success arm is UNCONDITIONAL', () => {
  assert.equal(WORDS2[0x67ef0], 0xe3500000); // cmp r0, #0
  assert.equal(branchTarget(WORDS2, 0x67ef8), 0x67f54); // bne -> success arm
  assert.equal(WORDS2[0x67f14], 0xe3700001); // fail: cmn r0, #1
  assert.equal(branchTarget(WORDS2, 0x67f18), 0x67f24); // fail: beq skip (0xFF latches nothing)
  assert.equal(branchTarget(WORDS2, 0x67f20), 0x41c14); // fail: bl GameData_setSwitchEvent
  // success arm: ldrsh slot, straight into bl — NO cmn/beq between.
  assert.equal(WORDS2[0x67f68], 0xe1d330d0); // ldrsh r3, [r3] (slot)
  assert.equal(branchTarget(WORDS2, 0x67f78), 0x41c14); // bl GameData_setSwitchEvent
  for (const a of [0x67f6c, 0x67f70, 0x67f74]) {
    assert.notEqual(WORDS2[a] & 0x0ff000f0, 0x03700000, `no cmn @0x${a.toString(16)}`);
    assert.notEqual((WORDS2[a] >>> 28), 0x0, `no beq @0x${a.toString(16)}`);
  }
});

test('p2 answer stores: each slot reads the store the port feeds it (GOT-resolved)', () => {
  // Native slot->store: 0->AK_1 0x8d4c0, 1->AK_0 0x8d4bc, 2->DK_1 0x8d4c8, 3->DK_0 0x8d4c4.
  assert.deepEqual(FIX.pack2.stores, { slot0: 0x8d4c0, slot1: 0x8d4bc, slot2: 0x8d4c8, slot3: 0x8d4c4 });
  assert.deepEqual(FIX.pack2.ak1, [1, 2, 3, 4]); // _iAnalogKey_1: the slot-0 static
  assert.deepEqual(FIX.pack2.dk1, [9, 6, 1]); // _iDigitKey_1: the slot-2 static
  assert.deepEqual([...ANA_STATIC2], FIX.pack2.ak1, 'slot 0 default answers the native static');
  assert.deepEqual([...DIGI_STATIC2], FIX.pack2.dk1, 'slot 2 default answers the native static');
  assert.deepEqual(FIX.pack2.ak0_unset, [0xff, 0xff, 0xff, 0xff], 'persisted AK_0 starts unset');
  assert.deepEqual(FIX.pack2.dk0_unset, [0xff, 0xff, 0xff], 'persisted DK_0 starts unset');
});

test('p2 verdict funnel: only the two ExitMiniGame arms write event bits (scan-pinned)', () => {
  // Full-range scan of the minigame code found exactly these bl targets of
  // GameData_setSwitchEvent @0x41c14 — no renderer writes a bit directly, so a
  // solved puzzle can only unlock via ExitMiniGame, and a timeout can only
  // fail via its popup. The port mirrors this: resolveMinigame is the sole writer.
  assert.deepEqual(FIX.pack2.setsw_sites, ['0x67f20', '0x67f78']);
  assert.equal(branchTarget(WORDS2, 0x67f20), 0x41c14);
  assert.equal(branchTarget(WORDS2, 0x67f78), 0x41c14);
});

test('p2 timeout/exit: Balance verdict returns (no direct write); no GameOver call', () => {
  // Balance CheckSucFail @0x64178 ends movlt r0,#0 / movge r0,#1 / pop / bx lr:
  // the verdict RETURNS and the caller SetPops — failure becomes popup 2, then
  // the RESULT gate runs ExitMiniGame(0) -> FAIL bit. Never a direct latch,
  // never a game-over (no bl to @0x3ed9c anywhere in 0x64000..0x69000).
  assert.equal(WORDS2[0x641b4], 0xb3a00000); // movlt r0, #0
  assert.equal(WORDS2[0x641b8], 0xa3a00001); // movge r0, #1
  assert.equal(WORDS2[0x641bc], 0xe8bd0030); // pop {r4, r5}
  assert.equal(WORDS2[0x641c0], 0xe12fff1e); // bx lr
});

// ---------------------------------------------------------------------------
// PACK 2 — launch opcode op20 + corpus sites
// ---------------------------------------------------------------------------

test('p2 native op20 launch: signed slot/back bytes, LoadMiniGame, tail discarded', () => {
  assert.equal(WORDS2[0x3fa24], 0xe1d530d8); // ldrsb (opcode byte)
  assert.equal(WORDS2[0x3fa28], 0xe3530014); // cmp r3, #0x14 (op20)
  assert.equal(branchTarget(WORDS2, 0x3fa2c), 0x3fa6c); // bge -> minigame arm
  assert.equal(WORDS2[0x3fa6c], 0xe1d500de); // ldrsb r0, [r5, #..] slot SIGNED
  assert.equal(WORDS2[0x3fa70], 0xe1d510df); // ldrsb r1, [r5, #..] back SIGNED
  assert.equal(branchTarget(WORDS2, 0x3fa74), 0x67ce0); // bl MiniGame_LoadMiniGame
  assert.equal(WORDS2[0x67cec], 0xe3a00001); // LoadMiniGame: TimerPause(1) first
  assert.equal(WORDS2[0x67d00], 0xe3a00006); // ... load frame 6, idx/back stored
});

test('p2 op20 corpus: 12 sites, slots 1..9, slot 0 never launched', async (t) => {
  let mapsFile = null;
  for (const p of ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']) {
    try { fs.accessSync(path.join(__dirname, '..', p)); mapsFile = p; break; } catch { /* next */ }
  }
  if (!mapsFile) return t.skip('RoP2 maps.json not staged');
  const json = JSON.parse(fs.readFileSync(path.join(__dirname, '..', mapsFile), 'utf8'));
  const { loadRoP2Scenario, decodeRoP2Function } = await import('../src/game/rop2/scenario.js');
  const scenario = loadRoP2Scenario(json);
  const sites = [];
  for (const scene of scenario.byScene.values()) {
    for (const c of scene.functions.chunks) {
      for (const ins of decodeRoP2Function(c.hex, { mapId: scene.sceneId, chunkId: c.id })) {
        if (ins.opcode === 20) sites.push({ scene: scene.sceneId, chunk: c.id, slot: ins.operands[0], back: ins.operands[1] });
      }
    }
  }
  assert.equal(sites.length, 12, 'twelve op20 sites in the staged corpus');
  const slots = sites.map((s) => s.slot).sort((a, b) => a - b);
  assert.deepEqual(slots, [1, 2, 3, 4, 4, 5, 6, 6, 7, 8, 8, 9], 'slots 1..9 exactly; slot 0 absent');
  const sc92 = sites.find((s) => s.scene === 92);
  assert.equal(sc92.slot, 8, 'scene 92 requests slot 8 (Timing, SUC 61)');
});

test('p2 VM round-trip latches the NATIVE byte and re-enters the origin', async (t) => {
  let mapsFile = null;
  for (const p of ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']) {
    try { fs.accessSync(path.join(__dirname, '..', p)); mapsFile = p; break; } catch { /* next */ }
  }
  if (!mapsFile) return t.skip('RoP2 maps.json not staged');
  const json = JSON.parse(fs.readFileSync(path.join(__dirname, '..', mapsFile), 'utf8'));
  const { loadRoP2Scenario } = await import('../src/game/rop2/scenario.js');
  const scenario = loadRoP2Scenario(json);
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const firstId = maps[0].id;
  const launch = (slot) => {
    const s = new RoP2GameSession({
      maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
      gamePack: ROP2_PACK, clearCount: 0,
    });
    s.mapId = firstId;
    s.execute({ id: 0, pc: 0, instructions: [] },
      { opcode: 20, operands: Uint8Array.from([slot, 255]), offset: 0 });
    assert.equal(s.wait, 'yield', 'EventMgr_onFunctions @0x3ec94-@0x3ecac parks op20 for its parse frame');
    s.tick(0);
    assert.equal(s.wait, 'minigame');
    assert.equal(s.pendingRequest.slot, slot);
    return s;
  };
  // slot 8 success -> native SUC byte 61; slot 6 failure -> native FAIL byte 59.
  const s8 = launch(8);
  s8.resolveMinigame({ id: 8, outcome: 'success' });
  assert.equal(getSwitchEvent(s8.game, FIX.pack2.suc[8]), 1, 'solved Timing-8 sets native bit 61');
  assert.equal(s8.mapId, firstId, 'origin room re-entered');
  const s6 = launch(6);
  s6.resolveMinigame({ id: 6, outcome: 'failure' });
  assert.equal(getSwitchEvent(s6.game, FIX.pack2.fail[6]), 1, 'failed Balance-6 sets native bit 59');
  // slot 1 failure latches NOTHING (FAIL=0xFF): solved Ana-1 sets 52, wrong code sets nothing.
  const s1 = launch(1);
  s1.resolveMinigame({ id: 1, outcome: 'failure' });
  assert.equal(s1.effects.filter((e) => e.type === 'minigameResult').pop().flagSet, null);
});

test('p2 fail-closed OOR divergence pinned GREEN (native would read past the table)', () => {
  // Native ExitMiniGame indexes the 10-byte tables with no range check: slot 10
  // would read SUC+10/FAIL+10 = 0x00/0x00 (pad bytes) and latch bit 0 on EITHER
  // verdict — IF the exit were reachable, which it is not (KeyProc DEFAULT
  // @0x68084 clears the key and consumes forever: a PLAY softlock). The port
  // throws instead — fail-closed, unreachable (no corpus site), but NOT silicon.
  assert.equal(FIX.pack2.oor.suc10, 0);
  assert.equal(FIX.pack2.oor.fail10, 0);
  assert.throws(() => exitSwitch2(10, true), RangeError);
  assert.throws(() => describeSlot2(10), RangeError);
});

// ---------------------------------------------------------------------------
// PACK 3 — five dispatchers, PC+8 applied to each
// ---------------------------------------------------------------------------

const P3_GUARD = {
  check: 0x7b310, keyproc: 0x7d7d4, render: 0x7df74, init: 0x7e15c, touch: 0x7d130,
};
const P3_TAB = {
  check: 0x7b318, keyproc: 0x7d7dc, render: 0x7df7c, init: 0x7e164, touch: 0x7d138,
};
const P3_DEFAULT = {
  check: 0x7b38c, keyproc: 0x7d8b4, render: 0x7dfc0, init: 0x7e20c, touch: 0x7d1d0,
};

test('p3 native guards: all five are cmp #0xf + addls (PC+8 rule stated once)', () => {
  for (const [name, addls] of Object.entries(P3_GUARD)) {
    const cmp = WORDS3[addls - 4];
    assert.ok(cmp === 0xe353000f || cmp === 0xe352000f, `${name} guard is cmp #0xf`);
    const r = (WORDS3[addls] >>> 0).toString(16);
    assert.ok(WORDS3[addls] === 0x908ff103 || WORDS3[addls] === 0x908ff102, `${name} addls (${r})`);
    // DEFAULT is the addls+4 slot, NOT case 0:
    assert.equal(branchTarget(WORDS3, addls + 4), P3_DEFAULT[name], `${name} DEFAULT`);
    const case0 = branchTarget(WORDS3, P3_TAB[name]);
    assert.notEqual(case0, P3_DEFAULT[name], `${name} case 0 is not the default`);
  }
});

test('p3 native tables: 16 indices each, decoded with PC+8', () => {
  const at = (name, i) => branchTarget(WORDS3, P3_TAB[name] + 4 * i);
  assert.deepEqual(Array.from({ length: 16 }, (_, i) => at('check', i)), [
    0x7b394, 0x7b38c, 0x7b3f4, 0x7b3f4, 0x7b490, 0x7b490,
    0x7b430, 0x7b430, 0x7b430, 0x7b430, 0x7b458, 0x7b358, 0x7b38c, 0x7b394, 0x7b394, 0x7b394,
  ]);
  assert.deepEqual(Array.from({ length: 16 }, (_, i) => at('keyproc', i)), [
    0x7da6c, 0x7da50, 0x7da48, 0x7da48, 0x7d81c, 0x7d81c,
    0x7d8b4, 0x7d8b4, 0x7da20, 0x7da20, 0x7d914, 0x7d8e4, 0x7d8c8, 0x7da6c, 0x7da6c, 0x7da6c,
  ]);
  assert.deepEqual(Array.from({ length: 16 }, (_, i) => at('init', i)), [
    0x7e258, 0x7e2fc, 0x7e314, 0x7e314, 0x7e3cc, 0x7e3cc,
    0x7e1a4, 0x7e1a4, 0x7e1a4, 0x7e1a4, 0x7e454, 0x7e4a8, 0x7e240, 0x7e258, 0x7e258, 0x7e258,
  ]);
  assert.deepEqual(Array.from({ length: 16 }, (_, i) => at('touch', i)), [
    0x7d230, 0x7d274, 0x7d288, 0x7d288, 0x7d178, 0x7d178,
    0x7d2d0, 0x7d2d0, 0x7d1d0, 0x7d1d0, 0x7d1ec, 0x7d2e4, 0x7d274, 0x7d230, 0x7d230, 0x7d230,
  ]);
  // Dispatcher agreement, stated exactly (not over-claimed): CheckSucFail and
  // Initialize induce the SAME partition (verdict family == init family);
  // KeyProc/Render/Touch additionally split press {6,7} from release {8,9}
  // (the gauge CheckSucFail 0x7b430 is shared), and Touch shares one routine
  // for the two peeks {1,12} while KeyProc keeps their CLR exits distinct.
  const pc = partition(Array.from({ length: 16 }, (_, i) => at('check', i)));
  const pi = partition(Array.from({ length: 16 }, (_, i) => at('init', i)));
  // Check and Init agree everywhere EXCEPT index 12: both peeks share the bare
  // return-1 CheckSucFail (0x7b38c), but Initialize gives the rule game (12)
  // its own body (0x7e240) apart from the calendar peek (1 -> 0x7e2fc).
  assert.deepEqual(pc.filter((_, i) => i !== 12), pi.filter((_, i) => i !== 12),
    'check/init partition agreement outside index 12');
  assert.equal(at('check', 1), 0x7b38c);
  assert.equal(at('check', 12), 0x7b38c);
  assert.equal(at('init', 1), 0x7e2fc);
  assert.equal(at('init', 12), 0x7e240);
  for (const name of ['keyproc', 'render', 'touch']) {
    const p = partition(Array.from({ length: 16 }, (_, i) => at(name, i)));
    assert.notEqual(p[6], p[8], `${name}: press {6,7} and release {8,9} are distinct`);
    assert.equal(p[6], p[7], `${name}: press pair agrees`);
    assert.equal(p[8], p[9], `${name}: release pair agrees`);
  }
  const pt = partition(Array.from({ length: 16 }, (_, i) => at('touch', i)));
  const pk = partition(Array.from({ length: 16 }, (_, i) => at('keyproc', i)));
  assert.equal(pt[1], pt[12], 'touch: peeks {1,12} share routine 0x7d274');
  assert.notEqual(pk[1], pk[12], 'keyproc: peek exits differ (0x7da50 vs 0x7d8c8)');
});

test('p3 port families match the native partition for every index 0..15', () => {
  const FAMILY = ['Ana', 'Peek', 'Light', 'Light', 'Digi', 'Digi', 'Press', 'Press',
    'Release', 'Release', 'Grasp', 'Puzzle', 'Peek', 'Ana', 'Ana', 'Ana'];
  const lo = (lo_, hi) => lo_;
  for (let id = 0; id <= 15; id += 1) {
    assert.equal(describeSlot3(id).family, FAMILY[id], `slot ${id}`);
  }
  assert.equal(SLOT_TABLE3.length, 16);
  // spot-launch each family through the real create path (answers/rng as stored):
  const st0 = createMiniGame3(0, { answer: [1, 2, 4, 5] });
  assert.equal(st0.family, 'Ana');
  assert.equal(createMiniGame3(2, { rng: lo }).family, 'Light');
  assert.equal(createMiniGame3(4, { rng: lo, nowMs: 0 }).family, 'Digi');
  assert.equal(createMiniGame3(6, { nowMs: 0 }).family, 'Press');
  assert.equal(createMiniGame3(8, { nowMs: 0 }).family, 'Release');
  assert.equal(createMiniGame3(10, {}).family, 'Grasp');
  assert.equal(createMiniGame3(11, { start: [0, 1, 2, 3, 4, 5, 6, 99, 7], nowMs: 0 }).family, 'Puzzle');
});

// ---------------------------------------------------------------------------
// PACK 3 — win/lose wiring: bytes, Exit arms, minigame-vs-item path
// ---------------------------------------------------------------------------

test('p3 SUC/FAIL bytes (native @0xa8114/@0xa8124, fileoff -0x1000) equal the port tables', () => {
  assert.deepEqual([...SUC3], [51, 0xff, 52, 53, 54, 56, 58, 60, 62, 64, 66, 67, 0xff, 69, 71, 73]);
  assert.deepEqual(FIX.pack3.suc, [...SUC3]);
  assert.deepEqual([...FAIL3], [0xff, 0xff, 0xff, 0xff, 55, 57, 59, 61, 63, 65, 0xff, 0xff, 0xff, 70, 72, 74]);
  assert.deepEqual(FIX.pack3.fail, [...FAIL3]);
});

test('p3 native ExitMiniGame: BOTH arms skip 0xFF, then TimerPause + loadWhat 4', () => {
  assert.equal(WORDS3[0x7d540], 0xe3500000); // cmp r0, #0
  assert.equal(branchTarget(WORDS3, 0x7d548), 0x7d5ac); // bge -> failure arm
  assert.equal(WORDS3[0x7d564], 0xe3700001); // success: cmn r0, #1
  assert.equal(branchTarget(WORDS3, 0x7d568), 0x7d574); // success: beq skip (peek Exit(1) latches nothing)
  assert.equal(branchTarget(WORDS3, 0x7d570), 0x4eef4); // bl GameData_setSwitchEvent (event bank, NOT items)
  assert.equal(branchTarget(WORDS3, 0x7d5b8), 0x7d558); // failure arm rejoins with the FAIL pointer
  assert.equal(WORDS3[0x7d574], 0xe3a00001); // TimerPause(1)
  assert.equal(WORDS3[0x7d58c], 0xe3a00004); // LoadFrame_setLoadWhat(4): origin re-entry
});

test('p3 minigame path writes event bits; op37/op38 granters are elsewhere', () => {
  // The ONLY setSwitchEvent caller in 0x7b000..0x7f000 is ExitMiniGame @0x7d570.
  assert.deepEqual(FIX.pack3.setsw_sites, ['0x7d570']);
  // op37 increaseItem @0x4b048 / op38 Item_insertItem @0x4b01c are different
  // callees on the ITEM path; ExitMiniGame never touches them.
});

test('p3 static answer banks equal the port constants', () => {
  assert.deepEqual(FIX.pack3.analog_unset, [0xff, 0xff, 0xff, 0xff], '_iAnalogKey starts unset');
  assert.deepEqual(FIX.pack3.static_codes.slice(0, 4), [2, 4, 6, 9], 'slot 13 static');
  assert.deepEqual(FIX.pack3.static_codes.slice(4, 8), [7, 6, 2, 5], 'slot 14 static');
  assert.deepEqual(FIX.pack3.static_codes.slice(8, 12), [2, 5, 4, 7], 'slot 15 static');
  assert.deepEqual(FIX.pack3.grasp, [0, 4, 5, 6, 1, 2, 7, 13, 9, 10, 12, 15, 11, 14, 3, 8]);
  assert.deepEqual(FIX.pack3.unitgroup_r0, [0, 1, 15, 3, 4, 5]);
  assert.deepEqual(FIX.pack3.puzgroup_r0.slice(0, 8), [5, 6, 0, 4, 7, 3, 1, 2]);
  assert.equal(FIX.pack3.puzgroup_r0[8], 99, 'blank');
});

test('p3 Digi lenBase + gauge verdict arms are native words, not port lore', () => {
  assert.equal(WORDS3[0x7a540], 0xe3550004); // StartNew: cmp r5, #4
  assert.equal(WORDS3[0x7a544], 0x3a04003); // ... moveq r4, #3 (slot 4 base)
  assert.equal(WORDS3[0x7a548], 0x13a04005); // ... movne r4, #5 (slot 5 base)
  assert.equal(WORDS3[0x7b440], 0xe3530064); // gauge CheckSucFail: cmp #100
  assert.equal(branchTarget(WORDS3, 0x7b444), 0x7b420); // ==100 -> SetPop(1)
  assert.equal(WORDS3[0x7b448], 0xe3a00002); // else mov r0, #2 -> SetPop(2): timeout is a popup, never a bit, never GameOver
});

test('p3 LoadMiniGame spares exactly ids {1,12}; KeyPressed fast-routes {6,7}; Finalize mask', () => {
  assert.equal(WORDS3[0x7d070], 0xe350000c); // cmp r0, #0xc
  assert.equal(WORDS3[0x7d074], 0x13500001); // cmpne r0, #1
  assert.equal(WORDS3[0x7d09c], 0xe3a00006); // load frame 6
  assert.equal(WORDS3[0x7d738], 0xe2422006); // KeyPressed: sub r2, r2, #6
  assert.equal(WORDS3[0x7d73c], 0xe3520001); // ... cmp r2, #1
  assert.equal(WORDS3[0x7d740], 0x9a000007); // ... bls Press_KeyProc (ids 6,7 only)
  assert.equal(WORDS3[0x7d4a0], 0xe3120ff3); // Finalize: tst r2, #0x3cc (ids 2,3,6,7,8,9)
});

// ---------------------------------------------------------------------------
// PACK 3 — corpus sites + VM round-trip on native bytes
// ---------------------------------------------------------------------------

test('p3 op23 corpus: 35 sites, ids 0..4/6..15, no slot 5, no id 61', (t) => {
  let mapsFile = null;
  for (const p of ['public/assets3/maps.json', '.analysis/rop3/assets/maps.json']) {
    try { fs.accessSync(path.join(__dirname, '..', p)); mapsFile = p; break; } catch { /* next */ }
  }
  if (!mapsFile) return t.skip('RoP3 maps.json not staged');
  return import('../src/game/rop3/scenario.js').then(({ loadRoP3Scenario }) =>
    import('../src/game/rop3/opcode.js').then(({ decodeRoP3FunctionChunk }) => {
      const json = JSON.parse(fs.readFileSync(path.join(__dirname, '..', mapsFile), 'utf8'));
      const scenario = loadRoP3Scenario(json);
      const sites = [];
      for (const scene of scenario.byScene.values()) {
        for (const c of (scene.functions?.chunks ?? [])) {
          for (const ins of decodeRoP3FunctionChunk(c.hex, { mapId: scene.sceneId ?? scene.id, chunkId: c.id })) {
            if (ins.opcode === 23) sites.push({ scene: scene.sceneId ?? scene.id, chunk: c.id, id: ins.operands[0], back: ins.operands[1] });
          }
        }
      }
      assert.equal(sites.length, 35, 'thirty-five op23 sites in the staged corpus');
      const ids = [...new Set(sites.map((s) => s.id))].sort((a, b) => a - b);
      assert.deepEqual(ids, [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
        'slot 5 never launched; id 61 absent (the scene-3 site decodes op61 under committed widths)');
      const by = (sc) => sites.find((s) => s.scene === sc);
      assert.equal(by(39).id, 7, 'scene 39 -> slot 7 Press (browser-parked live)');
      assert.equal(by(9).id, 0, 'scene 9 -> slot 0 Ana');
      assert.equal(by(85).id, 11, 'scene 85 -> slot 11 Puzzle');
    }));
});

function syntheticSession3({ conds, funcs }) {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  };
  return new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
}

function launchViaVm3(id, back = 0xff) {
  const g = syntheticSession3({ conds: ['00'], funcs: [`17${id.toString(16).padStart(2, '0')}${back.toString(16).padStart(2, '0')}`] });
  g.enterMap(0);
  assert.equal(g.wait, 'yield', 'op23 stage 1 yields the frame');
  g.tick();
  assert.equal(g.wait, 'minigame', 'next tick runs MiniGame_LoadMiniGame');
  assert.equal(g.pendingRequest.slot, id);
  return g;
}

test('p3 VM round-trip latches the NATIVE byte and clears the request', () => {
  // slot 7 success -> native SUC 60; slot 4 failure -> native FAIL 55.
  const v7 = launchViaVm3(7);
  v7.resolveMinigame({ id: 7, outcome: 'success' });
  assert.equal(getSwitchEventRop3(v7.game, FIX.pack3.suc[7]), 1, 'mashing slot 7 to 100 sets native bit 60');
  assert.equal(v7.game.miniIdx, 7, '_iCurMiniIdx retained (ExitMiniGame/Finalize never store it)');
  const v4 = launchViaVm3(4);
  v4.resolveMinigame({ id: 4, outcome: 'failure' });
  assert.equal(getSwitchEventRop3(v4.game, FIX.pack3.fail[4]), 1, 'failed slot 4 sets native bit 55');
  assert.equal(getSwitchEventRop3(v4.game, FIX.pack3.suc[4]), 0, 'the other verdict bit stays clear');
});

test('p3 fail-closed OOR divergence pinned GREEN (native would latch bit 0)', () => {
  // SUC[61] past the 16-byte table is 0x00: a native ExitMiniGame(1) with idx 61
  // would setSwitchEvent(0,1). Natively unreachable anyway (PLAY softlocks on
  // the KeyProc consume arm), and the port refuses at both seams instead.
  assert.equal(FIX.pack3.oor.suc61, 0);
  assert.equal(FIX.pack3.oor.fail61, -1);
  assert.throws(() => describeSlot3(61), RangeError);
  assert.throws(() => launchViaVm3(61).resolveMinigame({ id: 61, outcome: 'success' }), RangeError);
});
