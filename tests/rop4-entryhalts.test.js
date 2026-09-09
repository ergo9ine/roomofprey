/** GAME-PACK 4 (RoP4) entry halts: ops 49/94/102 open scenes 63/151/155.
 *
 * Owns: this file + tests/fixtures/rop4-entryhalts/. Reads (never writes):
 * src/game/rop4/*, tests/fixtures/rop4-scenario/. No browser. No src/ writes.
 *
 * The census split the game into 111 idle / 35 opcode walls / 3 entry halts /
 * 24 host-gated parks. An entry halt is worse than a wall: the scene fails
 * before anything is drawn. The three entry halts were op102 at scene 63,
 * op49 at scene 151 and op94 at scene 155 — all three fail-closed halts
 * naming their native case address. This job reverses the three cases from
 * `libroomofprey4.arm32` (widths READ from `src/game/rop4/opcode.js`, never
 * re-derived) and proves each room opens.
 *
 * Native ground (Capstone re-decode, an address per semantic):
 * - op49 `InsertItem direct` — case @0x8b0b4 (width 1): `GetFuncByteToken(1)
 *   @0x874a4`, `ldrb r1,[evmgr+#0xd6]` (u8 item), `mov r5,#1` preset
 *   (@0x8b0cc), load `[0xb8obj]` and tail `bl Item::Store @0xa3b74`
 *   (@0x8b0d8), return via @0x8b004 with r5 = 1 = CONTINUE. The store is the
 *   SAME @0xa3b74 op48's caller @0x835f4 uses (first-free of the 16 +0x2e
 *   halfword slots; FindBlankSlot miss @0xa3b68 returns 0 = drop, `movmi
 *   r0,#0 @0xa3b9c`), and the return is discarded here too (r0 ignored —
 *   the @0x8361c `mov r0,r4` shape on op48's path). What op49 does NOT share
 *   is op48's wrapper: NO StopSkip (@0x7e72c) and NO popup tail
 *   (`b @0x95d6c @0x886fc` lives in SetItemScript 0x30 @0x886d0, which op49
 *   never enters — @0x95d6c callers binary-wide are
 *   @0x87df4/@0x87e98/@0x87f40/@0x886fc/@0x92b14). So a full bag drops AND
 *   continues (no park, no popup); TickMovie case 49 -> DEFAULT @0x86d30
 *   (release) is never even consulted. FULL-BAG DISCLOSURE: the brief's
 *   "full bag parks" sentence describes op48's settled wrapper path
 *   (@0x8361c discard + unconditional @0x886fc tail); op49's own case has no
 *   popup call and presets CONTINUE, so the port stores nothing and raises
 *   nothing on a full bag — the store edge matches, the park does not exist
 *   natively. Read back by cond 6 haveItem (@0x8bcb8 -> @0xa3d00 -> @0xa3c6c
 *   over the same slots): banked STATE through the committed model
 *   (`gainItem4` in `./inventory4.js`, the one owner of the held set).
 *   Corpus: 22 sites, item domain {8,9,15,48,57,63,101,111,134,135,142,154,
 *   161,170}; swap pairs with op47 (scene 151 F4 `47(111) 49(170)` / F34
 *   `47(170) 49(111)`).
 * - op94 screen effect — SetScreenEffect slot k=12 @0x88220 (op 94 = 82+12,
 *   width 1; case @0x8b2fc yields the skip flag, no StopSkip): `ldrb
 *   r1,[ev+#0xd6]`, subs/movne normalize to (u8t0 != 0), tail `b @0x803b4`,
 *   which loads the camera-side object and tails to @0xaace8(flag) — fanning
 *   to @0xa9778/@0xa972c/@0xaac78 (object+0x94 UI arms) and @0xbcb50
 *   (object+0xa4). Sole-call chain binary-wide. TickMovie case 94 ->
 *   DEFAULT @0x86d30 (pinned table entry @0x86c74): exact one-frame `yield`.
 *   READER SWEEP (whole-binary B/BL scan): the written object bytes are
 *   UI/render-side (tails to the @0x9ce6c/@0x9c6b8 UI dispatch, no evmgr
 *   latch/skip/counter cell and no gamedata bank immediate in any of the
 *   four callees); no cond body, no TickMovie arm besides its own DEFAULT,
 *   no switch bank reads the flag back. An effect, banked no pixel (the
 *   op93-free/op119 one-frame-yield precedent). Corpus: 20 sites, {0,1}.
 * - op102 camera effect — SetScreenEffect slot k=20 @0x880fc (op 102 = 82+20,
 *   width 2; case @0x8b2fc yields the skip flag, no StopSkip): u8(t0)/u8(t1)
 *   on the camera object `[ev+#0x98]`, tail `b @0xa75a8` (the slot's SOLE
 *   caller binary-wide). The callee no-ops while skipping (`bne @0xa75fc`),
 *   else stores `[cam+#0xbe] := 0, [cam+#0xc1] := 1, [cam+#0xed] := u8(t0),
 *   [cam+#0xbc] := 6*u8(t1)`. TickMovie case 102 -> @0x87194 (pinned table
 *   entry @0x86c94), the Camera::IsEffOn @0xa79c4 poll-park shared with
 *   op89/91/92/101/103 — whose only callers are the engine-internal
 *   TickMovie/MovieSkip arms (no cond, no bank reads the envelope back).
 *   Same DISCLOSED COLLAPSE as those five: record and CONTINUE. Corpus: 18
 *   sites, t0 {0,1}, t1 always 2.
 *
 * Park contracts (checked, not assumed): none of the three parks. op49
 * CONTINUES (r5 = 1); op94 takes the exact one-frame yield (TickMovie-94 is
 * DEFAULT, not op97's ProcEvt countdown / op81's bare hold / op41's route
 * park / op60's battle hold / op22's camera-busy); op102 collapses the
 * IsEffOn pacing exactly like its five siblings.
 *
 * Entry proof (driven over real scene data, drain loop advances
 * dialogue/showTitle and ticks the yield family; any other wait parks
 * honestly, any halt throws loudly):
 * - scene 63: entry completes and idles (op102 records and continues).
 * - scene 151: entry runs past op49 (item 161 banked, cond-6 readable) and
 *   through op117[1,66] to the shared host-dismissed `itemPopup` park (the
 *   op48/op114/op117 contract). History: at the 92-set the entry ended at
 *   the op117 wall (@0x8b3fc, chunk 0 offset 199); the greedy-head sibling
 *   has since landed op117, so the room opens one dismissal further.
 * - scene 155: entry completes past op94 and takes the op80 transition to
 *   scene 156, whose entry parks on the host-dismissed itemPopup (op114
 *   keyword 132 — the op48/op114 shared wait, skip releases).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import {
  ROP4_FUNCTION_ROUTES,
  RoP4GameSession,
} from '../src/game/rop4/vm-rop4.js';

const dir = (p) => fileURLToPath(new URL(p, import.meta.url));
const scenarioFile = dir('./fixtures/rop4-scenario/scenario.json');
const fixFile = dir('./fixtures/rop4-entryhalts/entryhalts.json');
const FIX = JSON.parse(fs.readFileSync(fixFile, 'utf8'));

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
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

/** Byte-walk the whole corpus (scenes + system banks) for one op's operands. */
function census(op) {
  const raw = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
  const out = [];
  for (const s of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of s.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const o = b[i++];
        const n = FUNCTION_WIDTHS_ROP4[o];
        const args = [...b.subarray(i, i + n)];
        i += n;
        if (o === op) out.push(args);
      }
    }
  }
  return out;
}

/**
 * Drive a loaded room the way the browser drain does (dialogue/showTitle
 * advances, yield-family ticks). Returns `{ end, session }` where end is
 * `idle`, `park:<wait>`, or throws the VM halt. Never auto-answers selects,
 * routes, popups, battles or gameovers: those park honestly.
 */
function drive(session, limit = 5000, until = null) {
  let steps = 0;
  while (steps < limit) {
    steps += 1;
    if (until && until(session)) return { end: 'until', steps };
    const snap = session.snapshot();
    if (snap.error) {
      const err = new Error(String(snap.error.message ?? snap.error));
      err.cause = snap.error;
      throw err;
    }
    const wait = session.wait;
    if (wait === null || wait === undefined) {
      if (session.funcQueue.length === 0 && session.pendingMapId == null) {
        return { end: 'idle', steps };
      }
      session.tick();
      continue;
    }
    if (wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (wait === 'showTitle') { session.advanceShowTitle(); continue; }
    // `camera` is TIME-held, not player-held (H1 `camera-effect-ops-
    // collapse`): TickMovie @0x87194 pumps ProcCamera while IsEffOn reads
    // 1 — the drain's tick loop stands in for the frame pump exactly like
    // the yield family (the boot.js runToIdle arm H1 asked H3 for).
    if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
      session.tick();
      continue;
    }
    return { end: `park:${wait}`, steps };
  }
  throw new Error(`drive: step limit ${limit} hit at map ${session.mapId} wait ${session.wait}`);
}

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}

test('rop4 entryhalts: native case addresses + widths, all three run', () => {
  const at = (op) => ROP4_FUNCTION_ROUTES[op].addr;
  assert.equal(at(49), 0x8b0b4); // InsertItem direct (Item::Store + CONTINUE)
  assert.equal(at(94), 0x8b2fc); // SetScreenEffect k=12 (one-frame yield)
  assert.equal(at(102), 0x8b2fc); // SetScreenEffect k=20 (IsEffOn collapse)
  assert.deepEqual(
    [FUNCTION_WIDTHS_ROP4[49], FUNCTION_WIDTHS_ROP4[94], FUNCTION_WIDTHS_ROP4[102]],
    [FIX.ops[49].width, FIX.ops[94].width, FIX.ops[102].width],
  );
  assert.deepEqual(
    [at(49).toString(16), at(94).toString(16), at(102).toString(16)].map((a) => `0x${a}`),
    [FIX.ops[49].case, FIX.ops[94].case, FIX.ops[102].case],
  );
  for (const op of [49, 94, 102]) {
    assert.equal(ROP4_FUNCTION_ROUTES[op].route, 'run', `op ${op} runs after the diff lands`);
  }
});

test('rop4 entryhalts: corpus census reproduces live (22/20/18 sites + domains)', () => {
  for (const op of [49, 94, 102]) {
    const live = census(op);
    assert.equal(live.length, FIX.ops[op].sites, `op ${op} site count`);
    assert.ok(live.every((a) => a.length === FIX.ops[op].width), `op ${op} width`);
    const liveDom = [...new Set(live.map((a) => a.join(',')))].sort((x, y) => Number(x.split(',')[0]) - Number(y.split(',')[0]) || (x < y ? -1 : x > y ? 1 : 0)).map((k) => k.split(',').map(Number));
    assert.deepEqual(liveDom, FIX.ops[op].domains, `op ${op} operand domain`);
  }
});

test('rop4 entryhalts: op49 banks the item (cond-6 readable) and continues', () => {
  // `31 a1` = op49 item 161 (the scene-151 F0 site). Native @0x8b0b4 stores
  // via Item::Store @0xa3b74 and returns r5 = 1 (CONTINUE): no popup, no
  // StopSkip, no park — the op48 wrapper tail is not on this path.
  const session = freshSession([synthMap(900, '31a1')]);
  session.enterMap(900);
  assert.equal(session.snapshot().wait, null, 'op49 continues (no wait)');
  assert.equal(session.snapshot().error ?? null, null);
  const fx = session.effects.find((e) => e.opcode === 49);
  assert.deepEqual([fx.type, fx.item, fx.slot, fx.banked, fx.via],
    ['itemGet', 161, 0, true, 'InsertItemDirect']);
  // READER check: cond 6 haveItem(161) reads the banked cell back.
  assert.equal(session.evaluateCondition({ code: 6, operands: [161], offset: 0 }, 0), true);
  assert.equal(session.evaluateCondition({ code: 6, operands: [162], offset: 0 }, 0), false);
});

test('rop4 entryhalts: op49 on a full bag drops the write and still continues', () => {
  // The store return is discarded (the @0x8361c shape on op48's path, r0
  // ignored here): FindBlankSlot miss stores nothing. No popup tail exists
  // on op49's case, so the port raises nothing — full-bag stores nothing
  // and continues (disclosed against the brief's op48-wrapper sentence).
  const session = freshSession([synthMap(901, '31a1')]);
  for (let id = 1; id <= 16; id += 1) session.game.itemSlots.push(id);
  session.enterMap(901);
  assert.equal(session.snapshot().wait, null, 'full-bag op49 continues (no park)');
  assert.equal(session.game.itemSlots.length, 16, 'full bag stores nothing');
  const fx = session.effects.find((e) => e.opcode === 49);
  assert.deepEqual([fx.item, fx.slot, fx.banked], [161, -1, false]);
  assert.equal(session.evaluateCondition({ code: 6, operands: [161], offset: 0 }, 0), false);
});

test('rop4 entryhalts: op94 records the flag and yields exactly one frame', () => {
  // `5e 01` = op94 flag 1 (the scene-155 F0 site). Native case @0x8b2fc
  // yields the skip flag; TickMovie-94 is DEFAULT @0x86d30 (release).
  const session = freshSession([synthMap(902, '5e01')]);
  session.enterMap(902);
  assert.equal(session.snapshot().wait, 'yield', 'op94 yields one frame');
  const fx = session.effects.find((e) => e.opcode === 94);
  assert.deepEqual([fx.type, fx.flag, fx.via], ['screenEffect', true, 'op94fx']);
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickMovie DEFAULT releases op94');
});

test('rop4 entryhalts: op94 flag-0 arm records false; skipping keeps pumping', () => {
  const off = freshSession([synthMap(903, '5e00')]);
  off.enterMap(903);
  assert.equal(off.snapshot().wait, 'yield');
  assert.equal(off.effects.find((e) => e.opcode === 94).flag, false);
  off.tick();
  assert.equal(off.snapshot().wait, null);
  // No StopSkip on the slot: while skipping the case yields r5 = 1, and the
  // TickMovie-entry bypass releases — the port keeps pumping (op93-free
  // precedent). The @0xaace8 effect itself has no skip guard, so it applies.
  // (Skipping is staged mid-run: enterMap clears it, so F0 is inert and F1
  // carries the op, dispatched after the host starts skipping.)
  const skipMap = {
    id: 904, imageId: 0, doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '5e01' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
  const skip = freshSession([skipMap]);
  skip.enterMap(904);
  skip.skipping = true;
  skip.funcQueue.push({ id: 1, pc: 0, instructions: skip.decodeFunction(skip.mapsById.get(904), 1) });
  skip.pump();
  assert.equal(skip.snapshot().wait, null, 'skipping op94 keeps pumping');
});

test('rop4 entryhalts: op102 arms the shake-move ramp and parks on IsEffOn', () => {
  // `66 00 02` = op102(0,2) (the scene-63 F0 site). Native case @0x8b2fc
  // yields the skip flag; TickMovie-102 -> @0x87194 — H1 models the park:
  // SetEffShakeMove @0xa75a8 (non-skip ONLY) arms state 17 with
  // [+0xbc] := 6*2 = 12 (@0xa75e0-0xe4), axis [+0xed] := t0; the pump
  // (@0xa8714) lands the @0xe6c68 pattern byte per frame and the shared
  // countdown @0xa8770 terminates (offsets snap to 0 + effOff).
  const session = freshSession([synthMap(905, '660002')]);
  session.enterMap(905);
  assert.equal(session.snapshot().wait, 'camera', 'op102 parks on IsEffOn (the collapse is gone)');
  assert.deepEqual(
    [session.game.cameraFx4.state, session.game.cameraFx4.count, session.game.cameraFx4.axis, session.game.cameraFx4.effOn],
    [17, 12, 0, 1], 'state 0x11, 6*t1 frames, axis t0');
  let frames = 0;
  while (session.snapshot().wait === 'camera' && frames < 20) { session.tick(); frames += 1; }
  assert.equal(session.snapshot().wait, null, `the ramp drains (${frames} frames)`);
  assert.deepEqual([session.game.cameraFx4.shakeX, session.game.cameraFx4.shakeY], [0, 0], 'terminus snaps both offsets @0xa8788-9c');
  const fx = session.effects.find((e) => e.opcode === 102);
  assert.deepEqual([fx.type, fx.a, fx.b, fx.applied, fx.via],
    ['screenEffect', 0, 2, true, 'op102fx']);
});

test('rop4 entryhalts: op102 second arm records; skipping skips the write', () => {
  const second = freshSession([synthMap(906, '660102')]);
  second.enterMap(906);
  assert.deepEqual(
    [second.effects.find((e) => e.opcode === 102).a, second.snapshot().wait],
    [1, 'camera'], 'axis t0=1 arms the X-axis walk and parks the same');
  // The @0xa75a8 envelope no-ops while skipping (`bne @0xa75fc`): record the
  // order, mark unapplied, keep pumping. (Staged mid-run like op94 above:
  // enterMap clears skipping, so F0 is inert and F1 carries the op.)
  const skipMap = {
    id: 907, imageId: 0, doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '660002' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
  const skip = freshSession([skipMap]);
  skip.enterMap(907);
  skip.skipping = true;
  skip.funcQueue.push({ id: 1, pc: 0, instructions: skip.decodeFunction(skip.mapsById.get(907), 1) });
  skip.pump();
  assert.equal(skip.snapshot().wait, null);
  assert.equal(skip.effects.find((e) => e.opcode === 102).applied, false);
});

test('rop4 entryhalts: scene 63 entry completes and idles', () => {
  const scenario = loadScenario();
  const session = freshSession([sceneMap(scenario.byScene.get(63))]);
  session.loadMap(63);
  const { end } = drive(session);
  assert.equal(end, 'idle', 'scene-63 entry completes (no halt, no park)');
  assert.equal(session.mapId, 63);
  assert.equal(session.snapshot().error ?? null, null);
  const fx = session.effects.find((e) => e.opcode === 102);
  assert.deepEqual([fx.a, fx.b, fx.applied, fx.via], [0, 2, true, 'op102fx']);
});

test('rop4 entryhalts: scene 151 entry runs past op49 and through the op117 / op114 card ops to idle', () => {
  // Entry history: with only op49 landed the entry ran to the op117 wall (@0x8b3fc, chunk 0 offset 199); the greedy-head sibling then
  // landed op116/op117 and the entry parked on a host-dismissed `itemPopup` wait. [rop4-parity-ui] That park was non-native: the card
  // ops (SetSwitch tails SetCollectPopup @0x87df4 / @0x87f40) queue a free-running GameFrame card and yield one frame - TickMovie
  // @0x871ec polls EvtPopup::IsEvtPopup @0x7e904, which no switch op satisfies (tests/popup-acquisition-faithful.test.js). The entry
  // now runs to the end and idles with four cards queued. This test owns the op49 half (item banked, cond-6 readable).
  const scenario = loadScenario();
  const session = freshSession([sceneMap(scenario.byScene.get(151))]);
  session.loadMap(151);
  const { end } = drive(session);
  assert.equal(end, 'idle', 'scene-151 entry runs to idle');
  assert.equal(session.mapId, 151);
  // The entry halt is gone PAST op49: item 161 banked at slot 0, cond-6 readable.
  const fx = session.effects.find((e) => e.opcode === 49);
  assert.deepEqual([fx.item, fx.slot, fx.banked, fx.via],
    [161, 0, true, 'InsertItemDirect']);
  assert.equal(session.evaluateCondition({ code: 6, operands: [161], offset: 0 }, 0), true);
  // …and past op117: its effect ran on this entry (bank shape owned elsewhere) and queued its card.
  const fx117 = session.effects.find((e) => e.opcode === 117);
  assert.ok(fx117, 'op117 ran on the scene-151 entry');
  assert.deepEqual(session.collectPopups4, FIX.entries[151].cards, 'the op117 / op114 cards the entry queued (kind, id)');
  assert.equal(end, FIX.entries[151].result, 'fixture carries the live end');
});
test('rop4 entryhalts: scene 155 entry completes past op94 into scene 156', () => {
  const scenario = loadScenario();
  const session = freshSession([
    sceneMap(scenario.byScene.get(155)),
    sceneMap(scenario.byScene.get(156)),
  ]);
  session.loadMap(155);
  // 155's own entry completes (op80 transition armed + consumed); 156's entry raises op114 keyword 132's card ([rop4-parity-ui]: queued,
  // never a park - see the 151 test) and goes on to its own next transition (157, not part of this two-map session): stop at the card.
  const { end } = drive(session, 5000, (s) => s.effects.some((e) => e.mapId === 156 && e.opcode === 114));
  assert.equal(end, 'until');
  assert.equal(session.mapId, 156, 'scene-155 entry transits to 156');
  assert.equal(session.pendingMapId ?? null, null);
  const fx94 = session.effects.find((e) => e.opcode === 94);
  assert.deepEqual([fx94.flag, fx94.via], [true, 'op94fx']);
  const fx114 = session.effects.find((e) => e.mapId === 156 && e.opcode === 114);
  assert.deepEqual([fx114.id, fx114.popupFired, fx114.via], [132, true, 'SetSwitch72']);
  assert.deepEqual(session.collectPopups4.at(-1), { kind: 2, id: 132 }, 'the keyword card is queued (SetCollectPopup(2, 132))');
});
