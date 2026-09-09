/** RoP4 greedy-2: ops 113/114/38/47/34/15/27 — reverse + VM landing.
 *
 * Owns: this file (no new fixtures: corpus numbers replayed live from
 * tests/fixtures/rop4-scenario/scenario.json). Reads (never writes):
 * src/game/rop4/* (opcode widths, VM routes, minigame host). No browser.
 * No src/ writes. Skip qa-static.
 *
 * Native ground (all `libroomofprey4.arm32`, Capstone 5.0.7 re-decode;
 * widths READ from `src/game/rop4/opcode.js`, never re-derived):
 * - op113 `saveFlag` @0x8b494 (w1): `gd+0x187E := u8(t0)`, `mov r5,#0`,
 *   TickMovie-113 -> DEFAULT @0x86d30 (one-frame yield). No cond/TickMovie/
 *   op reader (all 83 `mov *,#0x1840` sites classified) — banked STATE
 *   anyway (persistent gd byte, exact FS_LoadDGameData round-trip).
 * - op114 `keywordWrite` @0x8b3fc (w3, op110's trampoline): SetSwitch
 *   number 0x72 -> tier-1 @0x87cf8 -> tier-2 slot 74 @0x87c90 -> worker
 *   @0x87d7c (cur>0/equal skip; `SetSwitchKeyword @0x90494` guard id>199;
 *   [1,*,1] tail = StopSkip + @0x95d6c popup). Reader: cond 7
 *   `keywordSwitchEq @0x8bcdc` — STATE. Flag-1+popup parks `itemPopup`
 *   (TickMovie-114 @0x871ec polls @0x7e904; MovieSkip-114 @0x86970-86a30
 *   releases); otherwise one-frame yield.
 * - op38 `qteInit` @0x8b6e4 (w6): StopSkip, QTE object at ev+0xbc,
 *   `[ev+#0xba] := 1`, `QTE::init @0xc55cc`, skip-flag yield;
 *   TickMovie-38 @0x8715c holds while +0xba != 0 (the `qte` park; skip
 *   releases via MovieSkip-38 @0x8697c). Verdict `getProcEvtNum @0xc49d0`:
 *   WIN -> da (operand 4), LOSE -> db (operand 5).
 * - op47 `itemRemove` @0x8b09c (w1): SetItemScript 0x2f arm -> @0xa3c84
 *   compacts out every slot holding the item (cond-6 bank: STATE) +
 *   @0x9371c use-item clear, `mov r5,#1` CONTINUE.
 * - op34 `minigameLaunch` @0x8b814 (w4): StopSkip, f4 := 0, f5 <- d8 (WIN),
 *   f6 <- d9 (LOSE), `mov r5,#0`; TickMovie-34 @0x8716c holds while
 *   f4 <= 1 (the `minigame` park; skip does NOT release — MovieSkip
 *   forwards into the minigame @0xafbb8). Verdicts write NO bank.
 * - op15 `cursorType` @0x8b540 (w2): SetCursorType @0x888ac, `mov r5,#1`
 *   CONTINUE. (0,0) deselect clears use-item (cond-14 cell); (1,X) with a
 *   slot holding X selects (use-item := X, cursor := 1 — cond-14/cond-2
 *   cells: STATE); (1,X) with no such slot writes nothing.
 * - op27 `soundFlag` @0x8b1dc (w0): `[ev+#0xb9] := 1`, StopSound tail,
 *   `mov r5,#0` (TickMovie-27 DEFAULT: one-frame yield). +0xb9 read only
 *   by the TickEvent pump reroute (@0x8948c -> ChangeFrame(3,6)): effect.
 *
 * Label discipline: d8 is WIN and d9 is LOSE for op34 (FinishMiniGame
 * bool-1 -> f5 <- d8 @0x8986c), da is WIN and db is LOSE for op38
 * (ldrbne +0x5b @0xc49d8) — both opposite the recon labels.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import {
  ROP4_FUNCTION_ROUTES,
  ROP4_BLOCK_PATTERNS,
  RoP4GameSession,
} from '../src/game/rop4/vm-rop4.js';
import { getSwitchKeyword4 } from '../src/game/rop4/state4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const W = [...FUNCTION_WIDTHS_ROP4];

function synthMap(id, funcHex, strings = { count: 0, entries: [] }) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings,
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

function runChunk(session, id) {
  session.enterMap(id);
  return session.snapshot();
}

function decodeCorpusSites(op) {
  const scenario = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const out = [];
  const recs = scenario.scenes.map((r) => [r.id, r.functions.chunks])
    .concat(scenario.systemBanks.map((r) => [`bank:${r.assetId}`, r.functions.chunks]));
  for (const [rid, chunks] of recs) {
    for (const c of chunks) {
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const o = b[i++];
        const ops = [...b.subarray(i, i + W[o])];
        i += W[o];
        if (o === op) out.push({ id: rid, chunk: c.id, ops });
      }
    }
  }
  return out;
}

// ---------- green: geometry + fingerprints ----------

test('rop4 greedy2: native case addresses + widths for 15/27/34/38/47/113/114', () => {
  const at = (op) => ROP4_FUNCTION_ROUTES[op].addr;
  assert.equal(at(15), 0x8b540);
  assert.equal(at(27), 0x8b1dc);
  assert.equal(at(34), 0x8b814);
  assert.equal(at(38), 0x8b6e4);
  assert.equal(at(47), 0x8b09c);
  assert.equal(at(113), 0x8b494);
  assert.equal(at(114), 0x8b3fc);
  assert.deepEqual(
    [W[15], W[27], W[34], W[38], W[47], W[113], W[114]],
    [2, 0, 4, 6, 1, 1, 3],
  );
  for (const op of [15, 27, 34, 38, 47, 113, 114]) {
    assert.equal(ROP4_FUNCTION_ROUTES[op].route, 'run', `op ${op} runs`);
  }
});

test('rop4 greedy2: corpus fingerprints reproduce live', () => {
  assert.equal(decodeCorpusSites(113).length, 295);
  assert.equal(decodeCorpusSites(114).length, 267);
  assert.equal(decodeCorpusSites(47).length, 246);
  assert.equal(decodeCorpusSites(38).length, 125);
  assert.equal(decodeCorpusSites(15).length, 99);
  assert.equal(decodeCorpusSites(27).length, 51);
  assert.equal(decodeCorpusSites(34).length, 31);
  // op114: byte2 is ALWAYS 1; byte0 == 1 on 232/267 (all [1,*,1] popup sites).
  const s114 = decodeCorpusSites(114);
  assert.ok(s114.every((s) => s.ops[2] === 1), 'op114 value byte always 1');
  assert.equal(s114.filter((s) => s.ops[0] === 1).length, 232);
  assert.ok(Math.max(...s114.map((s) => s.ops[1])) <= 199, 'op114 ids pass the <= 199 guard');
  // op15: (0,0) x96 + three (1,X) selects.
  assert.deepEqual(
    decodeCorpusSites(15).filter((s) => s.ops[0] !== 0).map((s) => s.ops).sort((a, b) => a[1] - b[1]),
    [[1, 12], [1, 112], [1, 146]],
  );
  // op34 covers all 11 minigame slots; op38 all 8 QTE kinds.
  assert.deepEqual(
    [...new Set(decodeCorpusSites(34).map((s) => s.ops[0]))].sort((a, b) => a - b),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  );
  assert.deepEqual(
    [...new Set(decodeCorpusSites(38).map((s) => s.ops[2]))].sort((a, b) => a - b),
    [0, 1, 2, 3, 4, 5, 6, 7],
  );
  // The embedded block-pattern table matches the minigames fixture exactly.
  const pat = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-minigames', 'blockpuzzle-patterns.json'), 'utf8'));
  assert.deepEqual(ROP4_BLOCK_PATTERNS.map((r) => [...r]), pat.rows);
});

// ---------- green: VM behaviour ----------

test('rop4 greedy2 VM: op113 banks the save byte and yields one frame', () => {
  const session = freshSession([synthMap(900, '7105')]);
  runChunk(session, 900);
  assert.equal(session.game.saveByte4, 5);
  assert.equal(session.snapshot().wait, 'yield');
  const fx = session.effects.find((e) => e.opcode === 113);
  assert.deepEqual([fx.type, fx.value], ['saveByte', 5]);
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickMovie-113 DEFAULT releases');
  // Checkpoint carries the lane (native FS_LoadDGameData round-trip): use
  // an op-free chunk so the import entry cannot rewrite the restored byte.
  const idle = freshSession([synthMap(915, '11')]);
  idle.enterMap(915);
  assert.equal(idle.snapshot().wait, null);
  idle.game.saveByte4 = 9;
  const cp = idle.exportRoP4Checkpoint();
  assert.equal(cp.saveByte4, 9);
  idle.game.saveByte4 = 0;
  idle.importRoP4Checkpoint(cp);
  assert.equal(idle.game.saveByte4, 9);
});

test('rop4 greedy2 VM: op47 removes every matching slot and continues', () => {
  const session = freshSession([synthMap(901, '2f07')]);
  session.game.itemSlots.push(7, 9, 7);
  runChunk(session, 901);
  assert.equal(session.snapshot().wait, null, 'op47 CONTINUES (mov r5,#1)');
  assert.deepEqual(session.game.itemSlots, [9], 'all occurrences compacted out');
  assert.equal(session.game.useData[0], -1, '@0x9371c clears the use-item cell');
  const fx = session.effects.find((e) => e.opcode === 47);
  assert.deepEqual([fx.type, fx.item, fx.removed], ['itemRemove', 7, 2]);
  // READER check: cond 6 haveItem(7) now reads false, haveItem(9) true.
  assert.equal(session.evaluateCondition({ code: 6, operands: [7], offset: 0 }, 0), false);
  assert.equal(session.evaluateCondition({ code: 6, operands: [9], offset: 0 }, 0), true);
});

test('rop4 greedy2 VM: op15 deselect clears use-item; select needs the slot', () => {
  const session = freshSession([synthMap(902, '0f0000')]);
  session.game.useData[0] = 12;
  session.game.cursorType = 1;
  runChunk(session, 902);
  assert.equal(session.snapshot().wait, null, 'op15 CONTINUES');
  assert.equal(session.game.useData[0], -1, 'deselect clears +0x1852');
  // The deselect tail is `GameData::InitUseData @0x9371c` + `Cursor::
  // DefTypeBefCursor` + `Cursor::ChangeHandCursor @0x889b4-0x889c0`, whose
  // `SetCursorMot(0,0,0) @0x5e250` stores `[cursor+0x14] := 0` (`strb r1,
  // [r0,#0x14] @0x5e258`): the hand cursor, for EVERY prior type (real op15
  // under unicorn: types 0..3 -> 0, with or without an armed item). The old pin
  // ("cursor-type untouched") was the pre-H8 reading of the call chain.
  assert.equal(session.game.cursorType, 0, 'deselect = ChangeHandCursor: cursor type := 0');
  // Select with no slot holding the item: total no-op.
  const sel = freshSession([synthMap(903, '0f010c')]);
  runChunk(sel, 903);
  assert.equal(sel.game.useData[0], -1);
  assert.equal(sel.game.cursorType, 0);
  // Select with the slot present: both cond cells latch.
  sel.game.itemSlots.push(12);
  sel.enterMap(903);
  assert.equal(sel.game.useData[0], 12, '+0x1852 := item (cond-14 cell)');
  assert.equal(sel.game.cursorType, 1, '+0x14 := 1 (cond-2 cell)');
  assert.equal(sel.evaluateCondition({ code: 14, operands: [12], offset: 0 }, 0), true);
  assert.equal(sel.evaluateCondition({ code: 2, operands: [1], offset: 0 }, 0), true);
});

test('rop4 greedy2 VM: op27 stops sound and yields one frame', () => {
  const session = freshSession([synthMap(905, '1b')]);
  runChunk(session, 905);
  assert.equal(session.snapshot().wait, 'yield');
  const fx = session.effects.find((e) => e.opcode === 27);
  assert.deepEqual([fx.type, fx.flagByte, fx.via], ['soundStop', 0xb9, 'StopSound']);
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickMovie-27 DEFAULT releases');
});

test('rop4 greedy2 VM: op114 flag-0 writes the keyword bank and yields', () => {
  const session = freshSession([synthMap(906, '72000501')]);
  runChunk(session, 906);
  assert.equal(getSwitchKeyword4(session.game, 5), 1, 'gd+0x10b field latched');
  assert.equal(session.snapshot().wait, 'yield');
  // READER check: cond 7 keywordSwitchEq(5,1) reads the latched field back.
  assert.equal(session.evaluateCondition({ code: 7, operands: [5, 1], offset: 0 }, 0), true);
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickMovie-114 flag-0 releases via DEFAULT');
  // Equal write is a native no-op (beq @0x87d30): effect records wrote:false.
  const session2 = freshSession([synthMap(907, '72000501')]);
  session2.game.keywordBytes4 = [...session.game.keywordBytes4];
  session2.enterMap(907);
  const fx2 = session2.effects.find((e) => e.opcode === 114);
  assert.equal(fx2.wrote, false);
  assert.equal(fx2.popupFired, false);
});

test('rop4 greedy2 VM: op114 flag-1 fires the popup: the card is queued and the op yields one frame (no park)', () => {
  // [rop4-parity-ui] was "parks itemPopup / skip releases": non-native. SetSwitch(114) tails SetCollectPopup(2, id) @0x87df4 (queue, free-running
  // card) after StopSkip; TickMovie-114 @0x871ec polls EvtPopup::IsEvtPopup @0x7e904 (kind 0 only) and releases on its first tick.
  const session = freshSession([synthMap(908, '72010501')]);
  runChunk(session, 908);
  assert.equal(getSwitchKeyword4(session.game, 5), 1);
  assert.equal(session.snapshot().wait, 'yield', 'one yielded frame');
  const fx = session.effects.find((e) => e.opcode === 114);
  assert.equal(fx.popupFired, true);
  assert.deepEqual(session.collectPopups4, [{ kind: 2, id: 5 }], 'SetCollectPopup(2, 5) queued');
  assert.equal(session.tick().wait, null);
  // Skipping does not change it: StopSkip @0x87e84-class clears the skip byte the op then returns.
  const session2 = freshSession([synthMap(909, '72010601')]);
  session2.enterMap(909);
  assert.equal(session2.snapshot().wait, 'yield');
  assert.deepEqual(session2.collectPopups4, [{ kind: 2, id: 6 }]);
});

test('rop4 greedy2 VM: op34 launches the minigame and parks; verdict dispatches', () => {
  const strings = { count: 1, entries: [{ id: 49, hex: '41', text: 'ABC' }] };
  const session = freshSession([synthMap(910, '2205310c0d', strings)]);
  runChunk(session, 910);
  assert.equal(session.snapshot().wait, 'minigame', 'TickMovie-34 @0x8716c parks');
  assert.equal(session.skipping, false, 'op34 StopSkips');
  const fx = session.effects.find((e) => e.opcode === 34);
  // d8 is WIN and d9 is LOSE (opposite the recon labels).
  assert.deepEqual([fx.gameIdx, fx.textId, fx.winEvt, fx.loseEvt], [5, 49, 12, 13]);
  assert.equal(session.minigame.gameIdx, 5);
  assert.equal(session.minigame.winEvt, 12);
  assert.equal(session.minigame.loseEvt, 13);
  // Ticks stay parked, even while skipping (MovieSkip forwards into the game).
  session.tick();
  assert.equal(session.snapshot().wait, 'minigame');
  session.skipping = true;
  session.tick();
  assert.equal(session.snapshot().wait, 'minigame');
  session.skipping = false;
  // Wrong-wait guards fail closed like the select seams.
  assert.throws(() => session.resolveQte(true), /resolveQte: not waiting for QTE verdict/);
  // WIN resolves to d8 through the shared dynamic helper (miss = silent).
  session.resolveMinigame(true);
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.minigame, null, 'FreeMiniGame clears the session (f4 = 2)');
  const verdict = session.effects.find((e) => e.type === 'minigameVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [true, 12, 255]);
});

test('rop4 greedy2 VM: op34 MicroScope parks display-only (no verdict)', () => {
  const strings = { count: 1, entries: [{ id: 20, hex: '41', text: 'SCOPE' }] };
  const session = freshSession([synthMap(911, '2202140a0b', strings)]);
  runChunk(session, 911);
  assert.equal(session.snapshot().wait, 'minigame');
  assert.equal(session.minigame.gameIdx, 2);
  assert.throws(() => session.resolveMinigame(true), /no verdict/);
  assert.equal(session.snapshot().wait, 'minigame', 'failed resolve keeps the park');
});

test('rop4 greedy2 VM: op38 launches the QTE and parks; verdict dispatches', () => {
  const session = freshSession([synthMap(912, '261e3203021011')]);
  runChunk(session, 912);
  assert.equal(session.snapshot().wait, 'qte', 'TickMovie-38 @0x8715c parks');
  assert.equal(session.skipping, false, 'op38 StopSkips');
  const fx = session.effects.find((e) => e.opcode === 38);
  // da is WIN and db is LOSE (opposite the recon evtFail/evtSucc labels).
  assert.deepEqual(
    [fx.xPct, fx.yPct, fx.kind, fx.aux, fx.winEvt, fx.loseEvt],
    [30, 50, 3, 2, 16, 17],
  );
  assert.equal(session.qte.winEvt, 16);
  assert.equal(session.qte.loseEvt, 17);
  session.tick();
  assert.equal(session.snapshot().wait, 'qte');
  assert.throws(() => session.resolveMinigame(true), /resolveMinigame: not waiting/);
  // LOSE resolves to db through the shared dynamic helper (miss = silent).
  session.resolveQte(false);
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.qte, null, 'FreeQTE clears the session');
  const verdict = session.effects.find((e) => e.type === 'qteVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [false, 17, 255]);
  // WIN takes the in-window tap path to da.
  const session2 = freshSession([synthMap(913, '261e3203021011')]);
  session2.enterMap(913);
  session2.resolveQte(true);
  const verdict2 = session2.effects.find((e) => e.type === 'qteVerdict');
  assert.deepEqual([verdict2.win, verdict2.event], [true, 16]);
});

test('rop4 greedy2 VM: skipping does NOT release the QTE park (MovieSkip-38 = default slot)', () => {
  // `MovieSkip @0x86758` slot 38 is the DEFAULT arm @0x8697c (`mov r0,#0`, not
  // handled): TickMovie @0x86d54-0x86d5c falls through to the normal class
  // @0x8715c, which holds while `[evmgr+#0xba] != 0` (the QTE is live). The real
  // TickMovie under unicorn keeps returning 1 for all 25 corpus op38 sites with
  // the skip flag set; only QTE::proc / resolveQte ends it. (The old pin claimed
  // a release path at @0x8697c — that address is the refusal.)
  const session = freshSession([synthMap(914, '261e3203021011')]);
  session.enterMap(914);
  assert.equal(session.snapshot().wait, 'qte');
  session.skipping = true;
  session.tick();
  assert.equal(session.snapshot().wait, 'qte');
  assert.notEqual(session.qte, null, 'the QTE session survives the skip pulse');
});

test('rop4 greedy2: hub F28 keyword writes land (cond-7 wall falls)', () => {
  // Scene-163 F28's four op114 [0,id,1] sites used to halt at 0x8b3fc; now
  // they latch keyword ids 0..3 and the chunk runs to its trailing op81.
  // Drive the real scene entry (F0 ends at the op35[24] tail-dispatch, the
  // next tick takes C24's else arm to F28 since keyword 0 starts unset).
  const scenario = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const rec = scenario.scenes.find((r) => r.id === 163);
  const session = freshSession([{
    id: rec.id,
    imageId: 0,
    doors: [],
    functions: rec.functions,
    conditions: rec.conditions,
    strings: rec.strings,
  }]);
  session.enterMap(163);
  let guard = 0;
  while (guard++ < 1000 && session.error === null) {
    const w = session.snapshot().wait;
    if (w === null) break;
    if (w === 'dialogue') session.advanceDialogue();
    else if (w === 'itemPopup') session.dismissItemPopup();
    else if (w === 'showTitle') break;
    else session.tick();
  }
  assert.equal(session.error, null, 'entry + F28 no longer halt');
  for (const id of [0, 1, 2, 3]) {
    assert.equal(getSwitchKeyword4(session.game, id), 1, `keyword ${id} latched`);
  }
  assert.equal(session.evaluateCondition({ code: 7, operands: [0, 1], offset: 0 }, 28), true);
  assert.equal(session.snapshot().wait, 'showTitle', 'F28 reaches its trailing op81');
});
