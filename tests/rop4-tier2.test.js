/** GAME-PACK 4 (RoP4) tier-2 blockers: op68 / op103 / op36.
 *
 * Owns: this file + tests/fixtures/rop4-tier2/. Reads (never writes): src/,
 * tests/fixtures/rop4-{scenario,entry-edges,coverage,graph}/. No browser.
 *
 * Reverse summary (native cases cited; full audit in
 * .analysis/rop4/spec-scene/tier2.md):
 * - op68 (width 0, case @0x8b3b0): `mov r0,r4; bl @0x80bc8; mov r5,#1`.
 *   The callee stops the two live effect handles at evmgr+0x39A/+0x3B0
 *   (via @0x80b80 -> @0xca93c, id guard <= 0xb) and restores both slot
 *   templates (11-halfword copy @0x7e5ec). TickMovie case 68 -> DEFAULT
 *   @0x86d30 (immediate release); MovieSkip 68 -> @0x8697c (return 0).
 *   No cond / TickMovie / MovieSkip arm reads the written slots back
 *   (evmgr scratch; handles are written by display-op setup, read only by
 *   @0x80bc8 itself). EFFECT + CONTINUE, banks nothing.
 * - op103 (width 8, token slot k=21 @0x87fb8 `mov r1,#8`, body @0x880b4):
 *   flag=(u8t0==1), int32=UM_ByteToInt32(t1..t4) @0xd2778, s8t5/s8t6/s8t7
 *   into Camera effect @0xa76c8 (same arg shape as op97's SetPTone,
 *   including the s8t5>100 -> 2 idiom on a camera field). Case @0x8b2fc
 *   yields the skip flag; TickMovie case 103 -> @0x87194 Camera::IsEffOn
 *   poll-park (shared with op89/91/101/102); MovieSkip 103 -> @0x86950
 *   (shared camera skip case). Render-side: DISCLOSED COLLAPSE (op89/91
 *   precedent) — record + CONTINUE, banks nothing.
 * - op36 (width 1, case @0x8b7c0): gd+0x187B := (u8t0 != 0) (`subs/movne`
 *   normalize); `mov r5,#1` CONTINUE. TickMovie 36 -> DEFAULT @0x86d30;
 *   MovieSkip 36 -> @0x8697c. The cell IS read back: @0x971e4 (menu/UI
 *   gate ldrb/cmp/beq), @0xc59e4/@0xc5fdc/@0xc60e4 (flag checks), save
 *   round-trip @0x8dd98 (same boolean normalize), bulk-clear @0x8fbf8.
 *   STATE the VM must bank: u8 boolean gd+0x187B (default 0). No park —
 *   no countdown (unlike op97) and no hold cell (unlike op81's +0x18c).
 *
 * Drain measure (static, linear chunks, against closure.json 60-scene /
 * 95-bank set): baseline drains 1390/2607 reachable chunks; with all three
 * 1480 (+90). Per-op full-drain credit: op68 13/184, op103 77/151,
 * op36 0/145 (every op36 chunk is co-blocked downstream, top: op39x50,
 * op119x46, op27x45). Lead-blocker counts: 68:53, 103:117, 36:142.
 * No op80 target and no op111 id inside the 90 newly-draining chunks, so
 * no new scene or ending becomes reachable.
 *
 * RED-BY-DESIGN: the op68/op103/op36 dispatch tests below fail closed
 * until the VM diff lands (unsupported opcode halt naming the case
 * address); the census tests pass now and pin the contract.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import {
  ROP4_FUNCTION_ROUTES,
  RoP4GameSession,
} from '../src/game/rop4/vm-rop4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TIER2 = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-tier2', 'tier2-sites.json'), 'utf8'));
const closure = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'closure.json'), 'utf8'));

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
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

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function decodeOps(hex) {
  const W = [...FUNCTION_WIDTHS_ROP4];
  const b = Buffer.from(hex, 'hex');
  const ops = [];
  let i = 0;
  while (i < b.length) {
    const op = b[i++];
    ops.push({ op, operands: [...b.subarray(i, i + W[op])] });
    i += W[op];
  }
  return ops;
}

test('rop4 tier2: widths / cases / total sites match the frozen geometry', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[68], 0);
  assert.equal(FUNCTION_WIDTHS_ROP4[103], 8);
  assert.equal(FUNCTION_WIDTHS_ROP4[36], 1);
  assert.equal(ROP4_FUNCTION_ROUTES[68].addr, 0x8b3b0);
  assert.equal(ROP4_FUNCTION_ROUTES[103].addr, 0x8b2fc);
  assert.equal(ROP4_FUNCTION_ROUTES[36].addr, 0x8b7c0);
  assert.deepEqual([TIER2.ops[68].case, TIER2.ops[103].case, TIER2.ops[36].case],
    ['0x8b3b0', '0x8b2fc', '0x8b7c0']);
  // Live byte-scan reproduces the total site counts (no exemptions).
  const scenario = loadScenario();
  const live = { 68: 0, 103: 0, 36: 0 };
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      for (const { op } of decodeOps(c.hex)) {
        if (op in live) live[op] += 1;
      }
    }
  }
  assert.equal(live[68], 1367);
  assert.equal(live[103], 398);
  assert.equal(live[36], 148);
  assert.equal(TIER2.ops[68].sites, 1367);
  assert.equal(TIER2.ops[103].sites, 398);
  assert.equal(TIER2.ops[36].sites, 148);
});

test('rop4 tier2: operand-domain fingerprints (all sites)', () => {
  // op68 is width-0: no operand bytes anywhere (1367 sites).
  assert.equal(TIER2.ops[68].width, 0);
  assert.deepEqual(TIER2.ops[68].domains, []);
  // op36: single boolean byte, exactly {0,1} over 148 sites.
  assert.deepEqual(TIER2.ops[36].domains, [[0, 1]]);
  // op103: flag / int24+zero-top / target / args (398 sites).
  const d = TIER2.ops[103].domains;
  assert.equal(d.length, 8);
  assert.deepEqual(d[0], [0, 1]); // flag (u8t0 == 1)
  assert.deepEqual(d[4], [0]); // int32 top byte always 0 (24-bit payload)
  assert.deepEqual(d[5], [30, 50, 60, 70, 80, 90, 100]); // s8 target, never > 100
  assert.deepEqual(d[6], [0, 1, 3, 6]);
  assert.deepEqual(d[7], [1, 2, 5, 10]);
  // Byte 1..3 carry the wide int payload (11/11/14 distinct values).
  assert.deepEqual(d[1], [0, 6, 31, 51, 60, 133, 141, 151, 205, 227, 255]);
  assert.deepEqual(d[2], [0, 8, 50, 51, 52, 60, 88, 109, 141, 196, 255]);
  assert.deepEqual(d[3], [0, 51, 71, 115, 120, 130, 141, 156, 157, 187, 196, 200, 205, 255]);
});

test('rop4 tier2: reachable-chunk sets reproduce the blocking census', () => {
  assert.equal(TIER2.ops[68].reachChunks.length, 184);
  assert.equal(TIER2.ops[103].reachChunks.length, 151);
  assert.equal(TIER2.ops[36].reachChunks.length, 145);
  // Live re-check of the containing-chunk counts.
  const scenario = loadScenario();
  const reach = new Set([...closure.scenes.map((s) => `scene:${s}`), ...closure.banks.map((b) => `bank:${b}`)]);
  const liveCount = { 68: 0, 103: 0, 36: 0 };
  for (const [coll, prefix] of [[scenario.byScene, 'scene'], [scenario.bySystem, 'bank']]) {
    for (const [id, rec] of coll) {
      if (!reach.has(`${prefix}:${id}`)) continue;
      for (const c of rec.functions.chunks) {
        if (!c.hex) continue;
        const ops = new Set(decodeOps(c.hex).map((o) => o.op));
        for (const t of [68, 103, 36]) if (ops.has(t)) liveCount[t] += 1;
      }
    }
  }
  assert.equal(liveCount[68], 184);
  assert.equal(liveCount[103], 151);
  assert.equal(liveCount[36], 145);
});

test('rop4 tier2: drain measure — 90 newly-draining reachable chunks, no new scene/ending', () => {
  assert.equal(TIER2.drain.reachableChunks, 2607);
  assert.equal(TIER2.drain.baseline, 1390);
  assert.equal(TIER2.drain.withAll3, 1480);
  assert.equal(TIER2.drain.newly.length, 90);
  // Global drain with IMPL + one op (includes the 1390 baseline chunks).
  assert.equal(TIER2.drain.perOpOnly[68].length, 1403);
  assert.equal(TIER2.drain.perOpOnly[103].length, 1467);
  assert.equal(TIER2.drain.perOpOnly[36].length, 1390);
  // Marginal credit: newly-draining chunks that actually contain the op.
  const containing = (t) => new Set(TIER2.ops[t].reachChunks);
  const newlySet = new Set(TIER2.drain.newly);
  const credit = (t) => TIER2.drain.newly.filter((k) => containing(t).has(k));
  assert.equal(credit(68).length, 13);
  assert.equal(credit(103).length, 77);
  assert.equal(credit(36).length, 0);
  // Union credit: 13 + 77 + 0 = 90 (every newly chunk needs exactly one).
  const union = new Set([...credit(68), ...credit(103), ...credit(36)]);
  assert.equal(union.size, 90);
  assert.deepEqual([...union].sort(), [...newlySet].sort());
  // Union of the global per-op drain sets is exactly the with-all-3 set.
  const globalUnion = new Set([
    ...TIER2.drain.perOpOnly[68], ...TIER2.drain.perOpOnly[103], ...TIER2.drain.perOpOnly[36],
  ]);
  assert.equal(globalUnion.size, 1480);
  assert.equal(globalUnion.size, TIER2.drain.withAll3);
  // No transition and no ending unlock inside the newly-draining chunks.
  assert.deepEqual(TIER2.drain.op80TargetsInNewly, []);
  assert.deepEqual(TIER2.drain.op111IdsInNewly, []);
});

test('rop4 tier2 routes: op68/op103/op36 run after the diff (RED now)', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[68].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[103].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[36].route, 'run');
});

test('rop4 op68 (RED): release effect slots + continue', () => {
  // Case @0x8b3b0 `bl @0x80bc8; mov r5,#1`; TickMovie 68 -> DEFAULT @0x86d30.
  const session = freshSession([synthMap(700, '44')]);
  const snap = session.loadMap(700);
  assert.equal(snap.wait, null);
  assert.equal(snap.status, 'done');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'effectSlots'),
    { type: 'effectSlots', mapId: 700, opcode: 68, operands: [], via: 'op68' },
  );
});

test('rop4 op103: arms SetToneAlpha state 15 and parks on IsEffOn', () => {
  // Slot k=21 @0x87fb8 (width 8), body @0x880b4 -> Camera::SetToneAlpha
  // @0xa76c8; TickMovie 103 -> @0x87194 — H1 `camera-effect-ops-collapse`
  // MODELS the park: the tone @0xa76c8 arms [+0xd4]/[+0xc1] := 1, count
  // [+0xbc] := t7 (target<=100), step [+0xd8] := target/dur (+50 for
  // 50/1), state 15 (@0xa7734). The pump (case 15 + the shared countdown
  // @0xa8d7c/@0xa89d4) walks +0xd6 to the target in one step (50), the
  // next pump hits count<=0 -> exhaustion snap, effOff; release follows.
  const session = freshSession([synthMap(701, '670100000000320101')]);
  const snap = session.loadMap(701);
  assert.equal(snap.wait, 'camera');
  const fx = session.game.cameraFx4;
  assert.deepEqual([fx.state, fx.effOn, fx.toneActive, fx.toneTarget, fx.toneStep, fx.count],
    [15, 1, 1, 50, 50, 1]);
  let frames = 0;
  while (session.snapshot().wait === 'camera' && frames < 8) { session.tick(); frames += 1; }
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.snapshot().status, 'done');
  assert.deepEqual([fx.state, fx.effOn, fx.toneCur], [0, 0, 50], 'the exhaustion snap lands on the target');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'screenEffect'),
    {
      type: 'screenEffect', mapId: 701, opcode: 103,
      operands: [1, 0, 0, 0, 0, 50, 1, 1],
      flag: true, effectInt: 0, target: 50, arg6: 1, arg7: 1, via: 'op103fx',
    },
  );
});

test('rop4 op103 real: scene-113 F2 drains end to end through the tone park', () => {
  // Real bytes scene 113 F2: op90 + op7[1] + op103[1,0,0,0,0,50,1,1].
  const scenario = loadScenario();
  assert.equal(scenario.byScene.get(113).functions.chunks.find((c) => c.id === 2).hex,
    '5a01000000000701670100000000320101');
  const session = freshSession([synthMap(702, '5a01000000000701670100000000320101')]);
  const snap = session.loadMap(702);
  assert.equal(snap.wait, 'camera', 'the tone parks; op90/op7 ran before it (CONTINUE siblings)');
  let frames = 0;
  while (session.snapshot().wait === 'camera' && frames < 8) { session.tick(); frames += 1; }
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.snapshot().status, 'done');
  assert.deepEqual(session.effects.find((e) => e.type === 'flashLight').on, true);
  const fx = session.effects.find((e) => e.type === 'screenEffect' && e.opcode === 103);
  assert.deepEqual([fx.flag, fx.effectInt, fx.target, fx.arg6, fx.arg7], [true, 0, 50, 1, 1]);
});

test('rop4 op36 (RED): menu byte gd+0x187B banks + continue', () => {
  // Case @0x8b7c0: gd+0x187B := (u8t0 != 0); `mov r5,#1`; TickMovie 36 ->
  // DEFAULT @0x86d30. Read back by @0x971e4 / @0xc59e4 / @0xc5fdc /
  // @0xc60e4 and save-round-tripped @0x8dd98 — banked, like op33's triple.
  const one = freshSession([synthMap(703, '2401')]);
  assert.equal(one.loadMap(703).wait, null);
  assert.equal(one.game.menuByte4, 1);
  assert.deepEqual(
    one.effects.find((e) => e.type === 'menuByte'),
    { type: 'menuByte', mapId: 703, opcode: 36, operands: [1], value: 1, via: 'op36' },
  );
  assert.equal(one.snapshot().status, 'done');
  const zero = freshSession([synthMap(704, '2400')]);
  assert.equal(zero.loadMap(704).wait, null);
  assert.equal(zero.game.menuByte4, 0);
  // Native `subs/movne` normalizes ANY nonzero byte to 1 (mirror @0x8b7e0-4).
  const high = freshSession([synthMap(705, '2402')]);
  high.loadMap(705);
  assert.equal(high.game.menuByte4, 1);
});

test('rop4 op68 real: scene-130 F2 runs op68 mid-chunk between dialogues, past both cover ramps', () => {
  // Real bytes scene 130 F2: op89 + op73[string 114] + op89 + op68 + op66.
  // H1 `camera-effect-ops-collapse`: BOTH op89 covers arm state 5/6 and
  // park on IsEffOn (count [+0xbc] := t2 = 5 → terminus + the release
  // frame); past each release the chunk runs inline again, so the effect
  // ORDER stays exact across the dialogue sandwich.
  const scenario = loadScenario();
  const bank = scenario.byScene.get(130).strings;
  assert.equal(scenario.byScene.get(130).functions.chunks.find((c) => c.id === 2).hex,
    '59010105490772590001054442060673');
  const session = freshSession([{
    id: 706,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '59010105490772590001054442060673' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: bank,
  }]);
  const walkRamp = (s) => {
    let frames = 0;
    while (s.snapshot().wait === 'camera' && frames < 10) { s.tick(); frames += 1; }
    return s.snapshot();
  };
  session.loadMap(706);
  const parked = walkRamp(session); // op89(1,1,5) CoverOut ramp first (@0xa7e70-74)
  assert.equal(parked.wait, 'dialogue');
  assert.equal(session.dialogue.textId, 114);
  session.advanceDialogue(); // op89(0,1,5) CoverIn arms mid-run (@0xa7dc0-cc)
  const mid = walkRamp(session);
  assert.equal(mid.wait, 'dialogue');
  assert.equal(session.dialogue.textId, 115);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'effectSlots'),
    { type: 'effectSlots', mapId: 706, opcode: 68, operands: [], via: 'op68' },
    'op68 ran between the two dialogue parks, behind the second ramp',
  );
  const idle = session.advanceDialogue();
  assert.equal(idle.wait, null);
  assert.equal(idle.status, 'done');
});
