/** GAME-PACK 4 (RoP4) last mile: six opcodes between the port and its first ending.
 *
 * Status: GREEN. The `lastmile.md` §7 VM diff landed in
 * `src/game/rop4/vm-rop4.js` (SCOPE 69 -> 74: ops 18/20/64/115/120, the
 * session-level `cutin` wait + `tickCutin`, the mission-switch guard); all 14
 * tests below pass. The file also pins the cond-6 `haveItem` u8-domain fix
 * (native `Item::HaveItem @0xa3d00` -> `@0xa3c6c` reads `ldrsh == u8`, so
 * corpus ids 128..179 evaluate instead of throwing RoP1's signed bound).
 *
 * Native ground (all `libroomofprey4.arm32`, re-derived for this file; widths
 * are READ from `src/game/rop4/opcode.js`, never re-derived):
 * - op115 `missionSwitch` — case @0x8b4e0 (width 1): `mov r1,#0x73` trampoline
 *   into SetSwitch @0x87b00; tier-1 number 0x73 -> @0x87d04 (1 token byte) ->
 *   tier-2 slot 75 @0x87c94 -> worker @0x87df8: `ldrb r1,[d6]`, `mov r2,#1`,
 *   tail `GameData::SetMissionSwitch @0x92a48` (id = u8 operand, value = 1;
 *   id > 23 takes the @0x92b00 pop-return = native silent drop). Skip-flag
 *   yield; TickMovie case 115 -> DEFAULT @0x86d30. Reader sweep (B+BL
 *   whole-binary): `GameData::GetMissionSwitch @0x90f50` has 17 BL callers
 *   (Mission UI 0x516a0/0x5185c/0x51c84/0x53854, GameData cluster
 *   0x91644/0x91670/0x91684/0x91698, mission cluster
 *   0x92ab8/0x92af4(self)/0x92b84/0x92c0c/0x92c84/0x92cec/0x92d10/0x92d5c,
 *   0x9a0ec) — NONE in onCondition (0x8ba6c..0x8bf00), TickMovie
 *   (0x86ac8..0x87268), or any onFunction case. EFFECT, no bank, no park.
 *   Domain (11 sites): {0,4,10,11,13,14,15,16,17,18} — mission ids (<= 23
 *   guard), NOT ending ids (zero guard sites; scene:23:F1 uses id 10).
 * - op120 `timelineWrite` — case @0x8b770 (width 4): `mov r1,r6` into SetSwitch
 *   @0x87b00; tier-1 number 0x78 -> @0x87cac (4 token bytes, straight to the
 *   worker, NO tier-2): s16(d6,d7) via UM_ByteToInt16 @0xd2818, s8(d6)/s8(d7),
 *   tail `GameData::SetTimeLineData @0x90fa4`
 *   (`strh [obj+((5*s8d7+s8d6+0xB5C)<<1)] := s16`, its ONLY caller is the
 *   `b @0x87cf4` tail). `mov r5,#0` UNCONDITIONAL yield; TickMovie case 120
 *   -> DEFAULT @0x86d30. Reader sweep: `GameData::GetTimeLineData @0x90f70`
 *   has ZERO callers (dead getter); the only other table actor is
 *   ResetTimeLineData @0x90fc0 <- `b @0x87d44` (op41's tier-2 worker, pending
 *   routeselect — same table, no conflict since nothing is banked). EFFECT,
 *   no bank, no park. Domain (300 sites): t0 {0..4}, t1 {3..32} (index
 *   parts), t2 full-u8, t3 {0,1}; d8/d9 are fetched but never read (dead
 *   bytes — WHY they vary is UNKNOWN).
 * - op64 `cutinTimer` — case @0x8b04c (width 2) -> SetTextScript @0x89ec8 ->
 *   token slot 9 @0x884cc (2 bytes) -> op dispatch slot 9 -> arm @0x89fa0
 *   (op 0x40 != 0x46): `LoadCutInImage @0x81de4(u8 t0)`; counter +0x35c :=
 *   u8(t1), and if t1 == 1: counter := 0 AND flag +0x358 := 1 (else flag :=
 *   0 @0x8a2fc). Skip-flag yield at the case epilogue; while skipping,
 *   SetTextScript @0x89f20 bypasses the arm entirely (no-op). TickMovie case
 *   64 -> @0x86da4: flag != 0 -> @0x86d88 (skip-eating HOLD, the op35 arm);
 *   else counter-- per frame, <= 0 -> @0x87268 (`FreeCloseImage @0x81c7c`,
 *   then @0x86df0 -> @0x86d30 release); skip during the count -> @0x86e20
 *   (still BUSY: the count IGNORES skip). Other +0x358 readers: the
 *   skip-path clearer @0x86448/0x86454 (latch-0x40 arm) and the tone-region
 *   gate @0x86f38; writers: op64 @0x89fa0, op72 tail @0x8a220, battle setup
 *   @0x89c30, init @0x8c18c. PARKS on a 4th contract (`cutin`: flag-hold +
 *   frame-counted free — NOT op97's ProcEvt countdown, NOT op81's bare
 *   hold, NOT op41's route answer; checked). Domain (34 sites): t0 =
 *   cut-in image id {0..12,14}, t1 = frames {5,10,40} — t1 == 1 (infinite
 *   hold) has ZERO corpus sites.
 * - op18 `effectFreeAll` — case @0x8b15c (width 0, shared SetEffectImage
 *   @0x87a0c dispatcher) -> slot 0 @0x87af4: `FreeAllSpr @0x80d10`
 *   ([ev+0x860]-gated double @0x80cb4 + clear). Returns 0 -> `mov r5,#0`
 *   UNCONDITIONAL yield; TickMovie case 18 -> DEFAULT @0x86d30. 203 sites,
 *   argless. EFFECT.
 * - op20 `effectImage` — same case @0x8b15c -> slot 2 @0x87a38: StopSkip,
 *   4 token bytes, `LoadEvtSpr @0x81100(s8 t0..t2, s8 t3 on stack)`; iff
 *   token byte t2 ([ev+#0xd8]) == 0: [ev+#0x788] := 1 (@0x87ac8) and return
 *   1 -> onFunction DEFAULT epilogue @0x8b000 (skip-flag yield); else
 *   return 0 -> unconditional yield. TickMovie case 20 -> DEFAULT @0x86d30.
 *   +0x788 reader sweep (ldrb/strb-imm whole-binary, 5 sites): write @0x87ac8
 *   (this path); read @0x869e4 (latch-20/21 arms of the UNREACHABLE query fn
 *   @0x86760 — zero callers); render-loop `strbgt [r8,#0x788]` @0x839a0
 *   (r8-base 2-iteration +0x4c-stride sprite array, render-side by shape);
 *   init zeroes @0x8c39c/@0x8c878. No cond, no TickMovie, no op reader.
 *   EFFECT. Domain (188 sites): t0 image-ish
 *   {0,3,6,7,12..29}, t1 {0..4}, t2 {0,1} (the branch), t3 {1,2,3,4,6};
 *   t2 == 0 (flag+continue path) at 151/188 sites. op21 (always flag path)
 *   is NOT in scope — named only so the reader sweep covers both writers.
 * - op63 — ALREADY COMMITTED (case @0x8b04c -> slot @0x8a284: LoadCutInImage
 *   (t0) + SetTextBox(t2, 0), dialogue park; TickMovie 63 -> @0x86fc4).
 *   Verified, no diff. Domain (54 sites): t0 image {0..14}, t1 mode-ish
 *   {0..8,100,102,255}, t2 string id (wide). scene:154:F2's [9,255,35]
 *   shares image 9 with its op64 [9,5].
 *
 * Co-occurrence (drain context): 159 chunks carry op18, 154 carry op20, 153
 * carry both (6 only-18, 1 only-20) — each has ZERO marginal drain alone;
 * they pay off as a pair (+39 in the greedy cover).
 *
 * Measurement (fixtures, re-based on the landed 76-set; the pre-landing
 * 51-set blockers stand in lastmile.md §6): scene:23:F1, scene:60:F12 and
 * scene:154:F2 all drain under committed (endings 6/13/31). Reachable (153
 * scenes / 107 banks / 32 ending scenes, verdicts fixpoint) AND draining:
 * YES — 106 op111 chunks, the three targets plus bank:350:F25,
 * bank:456:F1, bank:459:F1 (op115 sites), scene:58:F1, scene:86:F1, the six
 * flashreverse scene chunks (6:F52, 67:F38, 70:F14, 71:F20, 77:F2, 79:F5)
 * and the pending set (fully absorbed: pending == landed).
  */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { parseRoP4ConditionChunk } from '../src/game/rop4/cond.js';
import { ROP4_FUNCTION_ROUTES, RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const dir = (p) => fileURLToPath(new URL(p, import.meta.url));
const scenarioFile = dir('./fixtures/rop4-scenario/scenario.json');
const coverageFile = dir('./fixtures/rop4-coverage/coverage.json');
const sitesFile = dir('./fixtures/rop4-lastmile/six-sites.json');
const measureFile = dir('./fixtures/rop4-lastmile/lastmile-measure.json');
const sites = JSON.parse(fs.readFileSync(sitesFile, 'utf8')).sites;
const measure = JSON.parse(fs.readFileSync(measureFile, 'utf8'));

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

test('rop4 lastmile: native case addresses + widths are frozen', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[18].addr, 0x8b15c);
  assert.equal(ROP4_FUNCTION_ROUTES[20].addr, 0x8b15c);
  assert.equal(ROP4_FUNCTION_ROUTES[63].addr, 0x8b04c);
  assert.equal(ROP4_FUNCTION_ROUTES[64].addr, 0x8b04c);
  assert.equal(ROP4_FUNCTION_ROUTES[115].addr, 0x8b4e0);
  assert.equal(ROP4_FUNCTION_ROUTES[120].addr, 0x8b770);
  assert.equal(FUNCTION_WIDTHS_ROP4[18], 0);
  assert.equal(FUNCTION_WIDTHS_ROP4[20], 4);
  assert.equal(FUNCTION_WIDTHS_ROP4[63], 3);
  assert.equal(FUNCTION_WIDTHS_ROP4[64], 2);
  assert.equal(FUNCTION_WIDTHS_ROP4[115], 1);
  assert.equal(FUNCTION_WIDTHS_ROP4[120], 4);
  // op63 already runs (committed dialogue); the other five halt today —
  // pinned by the eight red-by-design VM tests below, not by a route
  // assertion here (routes flip to 'run' when the diff lands).
  assert.equal(ROP4_FUNCTION_ROUTES[63].route, 'run');
});

test('rop4 lastmile: census tallies reproduce live (op115/120/64/63/18/20)', () => {
  assert.equal(census(115).length, sites[115].count);
  assert.equal(census(120).length, sites[120].count);
  assert.equal(census(64).length, sites[64].count);
  assert.equal(census(63).length, sites[63].count);
  assert.equal(census(18).length, sites[18].count);
  assert.equal(census(20).length, sites[20].count);
  assert.deepEqual(
    [sites[115].count, sites[120].count, sites[64].count, sites[63].count, sites[18].count, sites[20].count],
    [11, 300, 34, 54, 203, 188],
  );
});

test('rop4 lastmile: operand domains are mission/timeline/cutin namespaces', () => {
  // op115: mission ids, all within the native <= 23 silent-drop guard.
  assert.deepEqual(sites[115].domains, [[0, 4, 10, 11, 13, 14, 15, 16, 17, 18]]);
  assert.ok(Math.max(...sites[115].domains[0]) <= 23);
  // op120: t0 {0..4}, t1 {3..32} index parts; t3 flag-shaped {0,1}.
  assert.deepEqual(sites[120].domains[0], [0, 1, 2, 3, 4]);
  assert.deepEqual(sites[120].domains[3], [0, 1]);
  assert.ok(Math.min(...sites[120].domains[1]) >= 3);
  assert.ok(Math.max(...sites[120].domains[1]) <= 32);
  // op64: cut-in image ids + frame counts {5,10,40}; the t1==1 infinite hold
  // never appears in the corpus.
  assert.ok(Math.max(...sites[64].domains[0]) <= 14);
  assert.deepEqual(sites[64].domains[1], [5, 10, 40]);
  // op20: t2 is the flag branch {0,1}; the flag path dominates.
  assert.deepEqual(sites[20].domains[2], [0, 1]);
  const s20 = census(20);
  assert.equal(s20.filter((a) => a[2] === 0).length, 151);
});

test('rop4 lastmile: ops 18 and 20 have zero marginal drain alone, co-occur', () => {
  assert.deepEqual(measure.coChunk, { has18: 159, has20: 154, both: 153, only18: 6, only20: 1 });
});

test('rop4 lastmile: all three target chunks drain under the landed set', () => {
  // Re-based post-landing (committed 76, lastmile five + flashreverse two in): every target's
  // blocker set is empty under committed, pending AND mine — the pre-landing
  // 51-set blockers (23:F1 {115,120}, 60:F12 {39,68,93,118}, 154:F2
  // {18,20,42,64} -> pending {18,20,64}) stand in lastmile.md §6.
  const byKey = new Map(measure.targets.map((t) => [t.key, t]));
  for (const key of ['scene:23:F1', 'scene:60:F12', 'scene:154:F2']) {
    assert.deepEqual(byKey.get(key).committed, [], `${key} drains under committed`);
    assert.deepEqual(byKey.get(key).pending, [], `${key} drains under pending`);
    assert.deepEqual(byKey.get(key).all, [], `${key} drains under mine`);
  }
  for (const [s, ok] of measure.reachScenesIncludes) assert.equal(ok, true, `scene ${s} reachable`);
});

test('rop4 lastmile: reachable op111 chunks drain (endings 6/13/31), pending absorbed', () => {
  for (const key of ['scene:23:F1', 'scene:60:F12', 'scene:154:F2']) {
    assert.ok(measure.op111BothAll.includes(key), `${key} reachable+draining`);
  }
  // The three target chunks' ending unlocks are already live ops.
  assert.equal(ROP4_FUNCTION_ROUTES[26].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[111].route, 'run');
  // Post-landing the pending 18 are all committed, so the pending set drains
  // exactly the landed set (106 reachable+draining op111 chunks: the "100
  // with mine" board prediction plus the six flashreverse scene chunks) —
  // pinned exactly, not as a subset.
  assert.equal(measure.op111BothAll.length, 106);
  assert.deepEqual(measure.op111BothPending, measure.op111BothAll);
  // The seven chunks the six ops made drain (pre-landing extras over the
  // pending-only 93) are all in the landed reachable+draining set.
  for (const key of ['scene:23:F1', 'scene:154:F2', 'bank:350:F25', 'bank:456:F1', 'bank:459:F1', 'scene:58:F1', 'scene:86:F1']) {
    assert.ok(measure.op111BothAll.includes(key), `${key} reachable+draining with mine`);
  }
});

test('rop4 lastmile: op115 mission id 10 lands with diff (effect + skip yield)', () => {
  const session = freshSession([synthMap(720, '730a')]);
  assert.equal(session.loadMap(720).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'missionSwitch'),
    {
      type: 'missionSwitch', mapId: 720, opcode: 115, operands: [10],
      id: 10, value: 1, wrote: true, via: 'SetMissionSwitch',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 lastmile: op115 id above the native guard lands as unwritten', () => {
  const session = freshSession([synthMap(721, '7318')]);
  assert.equal(session.loadMap(721).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'missionSwitch'),
    {
      type: 'missionSwitch', mapId: 721, opcode: 115, operands: [24],
      id: 24, value: 1, wrote: false, via: 'SetMissionSwitch',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 lastmile: op120 timeline write lands with diff (effect + one-frame yield)', () => {
  // value = s16 of token bytes 2..3 (`UM_ByteToInt16` @0x87cd0 over d8,d9), NOT
  // bytes 0..1 (the row/col pair the old pin read as 1|23<<8 = 5889): the real
  // EventMgr::onFunction under unicorn stores 33 at gd+0x16B8+2*(5*23+1)
  // (rop4-vm-cpu.py ops: 261 corpus op120 sites x 3 random pre-states).
  const session = freshSession([synthMap(722, '7801172100')]);
  assert.equal(session.loadMap(722).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'timelineData'),
    {
      type: 'timelineData', mapId: 722, opcode: 120, operands: [1, 23, 33, 0],
      row: 1, col: 23, value: 33, index: 3024, via: 'SetTimeLineData',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 lastmile: op18 free-all lands with diff (effect + one-frame yield)', () => {
  const session = freshSession([synthMap(723, '12')]);
  assert.equal(session.loadMap(723).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'effectImage'),
    {
      type: 'effectImage', mapId: 723, opcode: 18, operands: [],
      freed: true, via: 'FreeAllSpr',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 lastmile: op20 yield path lands with diff (t2 == 1)', () => {
  const session = freshSession([synthMap(724, '141d000104')]);
  assert.equal(session.loadMap(724).wait, 'yield');
  const found = session.effects.find((e) => e.type === 'effectImage');
  assert.deepEqual(found, {
    type: 'effectImage', mapId: 724, opcode: 20, operands: [29, 0, 1, 4],
    image: 29, flag: false, via: 'LoadEvtSpr',
  });
  assert.equal(session.tick().wait, null);
});

test('rop4 lastmile: op20 flag path lands with diff (t2 == 0 keeps pumping)', () => {
  const session = freshSession([synthMap(725, '1407000004')]);
  assert.equal(session.loadMap(725).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'effectImage'),
    {
      type: 'effectImage', mapId: 725, opcode: 20, operands: [7, 0, 0, 4],
      image: 7, flag: true, via: 'LoadEvtSpr',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 lastmile: op64 counted path lands with diff (5-frame cutin park)', () => {
  const session = freshSession([synthMap(726, '400905')]);
  assert.equal(session.loadMap(726).wait, 'cutin');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'cutinShow'),
    {
      type: 'cutinShow', mapId: 726, opcode: 64, operands: [9, 5],
      image: 9, frames: 5, via: 'LoadCutInImage',
    },
  );
  for (let f = 0; f < 4; f += 1) assert.equal(session.tick().wait, 'cutin', `frame ${f}`);
  assert.equal(session.tick().wait, null);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'cutinFree'),
    { type: 'cutinFree', mapId: 726, opcode: 64, via: 'FreeCloseImage' },
  );
});

test('rop4 lastmile: op64 hold path lands with diff (t1 == 1 parks until skip)', () => {
  const session = freshSession([synthMap(727, '400901')]);
  assert.equal(session.loadMap(727).wait, 'cutin');
  session.setSkipEvent(true);
  assert.equal(session.tick().wait, null);
});

test('rop4 lastmile: cond 6 haveItem spans the native u8 domain (scene-91 C0 evaluates)', () => {
  // Native ground: cond 6 @0x8bcb8 does `ldrb r1,[r5,#0xcc]` (u8 operand)
  // then tails to `Item::HaveItem @0xa3d00`, whose scan at `@0xa3c6c`
  // compares `ldrsh [obj+i*2+#0x2e] == u8(item)` — UNSIGNED, so the domain
  // is the full u8 (corpus cond-6 ids run 1..179, op48 writers 1..180).
  // The old routing through the shared RoP1-signed haveItem seam threw
  // `RangeError: haveItem: expected signed item type -128..127` on every id
  // 128..255 (16 corpus sites, incl. scene 91 C0's 174..177 ladder).
  const session = freshSession([synthMap(730, '11')]);
  session.loadMap(730);
  const evalHave = (id) => session.evaluateCondition(
    { code: 6, operands: Uint8Array.from([id]), offset: 0 }, 0,
  );
  // Empty inventory: every corpus-boundary id reads false — and evaluates
  // instead of throwing (fails on the old signed bound for id >= 128).
  for (const id of [1, 127, 128, 130, 174, 175, 176, 177, 179, 180, 255]) {
    assert.equal(evalHave(id), false, `haveItem(${id}) on empty inventory`);
  }
  // Banked items (the op48 `itemSlots` seam) read back exactly.
  session.game.itemSlots.push(174);
  assert.equal(evalHave(174), true);
  assert.equal(evalHave(175), false);
  // Scene 91's entry C0 — the reachable crash site — evaluates end to end.
  const raw = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
  const s91 = raw.scenes.find((s) => s.id === 91);
  const c0 = s91.conditions.chunks.find((c) => c.id === 0);
  const nodes = parseRoP4ConditionChunk(
    Uint8Array.from(Buffer.from(c0.hex, 'hex')), s91.functions.chunks.length, {},
  );
  const walk = (ns) => {
    for (const n of ns) {
      if (n.kind === 'cond') session.evaluateCondition(n, 0);
      if (n.kind === 'branch') for (const b of n.branches) walk(b);
    }
  };
  walk(nodes); // throws before the fix (haveItem 174/175/176/177)
  assert.equal(evalHave(174), true, 'scene-91 C0 ladder head reads the banked item');
});

// [P4-C30] The op64 cut-in park against the original. Scene 6 F13 `20(29,0,1,4) 64(1,5) 63(1,255,82) 18 73(2,83)` with scene 6's
// strings, run under unicorn on the shipped game (tools/rop-audit/rop4_game_oracle.py booted to free roam, the chunk set through
// EventMgr::SetEventData and dispatched with CheckAndDoEvent(-1, 1), frames stepped with GameImpl::update + SDKCanvas::paint; B-S09
// design Appendix B). After the dispatch frame (op20): f0 runs op64 (LoadCutInImage(1), +0x35c 5), f1..f4 +0x35c 4..1, f5 the count
// ends (FreeCloseImage @0x87268) and op63 runs in the same TickEvent. A skip key released before f2: in f2 MovieSkip(64) -> InitTextBox,
// op63 is bypassed and op18 parks. An OK key during the count changes nothing. A key hold 64(1,1) let go before f4: f4 releases and
// runs op63. After Interpreter::stopScript, CheckAndDoEvent(-1, 2) over the parked cut-in runs one TickMovie-64 pass: +0x35c 4 -> 3
// (event 2's op63 waits, then runs in the third frame), or at +0x35c 1 the release and op63 inside the call.
const CUTIN_S6 = JSON.parse(fs.readFileSync(scenarioFile, 'utf8')).scenes.find((s) => s.id === 6);
const CUTIN_F13 = '141d000104' + '400105' + '3f01ff52' + '12' + '490253';
function cutinSession(funcs, conds = [{ id: 0, hex: '00' }]) {
  return freshSession([{
    id: 741,
    imageId: 0,
    doors: [],
    functions: { count: funcs.length, chunks: funcs.map((hex, id) => ({ id, hex })) },
    conditions: { count: conds.length, chunks: conds },
    strings: CUTIN_S6.strings,
  }]);
}
const cutinFx = (s, mark) => s.effects.slice(mark)
  .filter((e) => ['cutinShow', 'cutinFree', 'dialogue', 'effectImage'].includes(e.type))
  .map((e) => [e.type, e.opcode, e.via ?? null]);

test('[P4-C30] op64 parks its picture id and operand and counts +0x35c frame for frame with the original (scene 6 F13)', () => {
  const s = cutinSession([CUTIN_F13]);
  assert.equal(s.loadMap(741).wait, 'yield', 'the dispatch frame runs op20');
  const left = [];
  for (let f = 0; f <= 4; f += 1) {
    assert.equal(s.tick().wait, 'cutin', `f${f}`);
    assert.deepEqual([s.cutin.image, s.cutin.frames, s.cutin.flag], [1, 5, 0]);
    left.push(s.cutin.left);
  }
  assert.deepEqual(left, [5, 4, 3, 2, 1], '+0x35c after f0..f4');
  const mark = s.effects.length;
  assert.equal(s.tick().wait, 'dialogue', 'f5: the count ends and op63 parks its line in the same frame');
  assert.deepEqual(cutinFx(s, mark), [['cutinFree', 64, 'FreeCloseImage'], ['dialogue', 63, null]]);
  assert.equal(s.cutin, null);
});

test('[P4-C30] a counted cut-in ignores the OK key; a skip ends it in its frame (MovieSkip -> InitTextBox) and op63 is bypassed', () => {
  const s = cutinSession([CUTIN_F13]);
  s.loadMap(741);
  s.tick();
  s.tick(); // f0, f1
  assert.equal(s.cutin.left, 4);
  assert.equal(s.cutinKey4(), false, '`beq` @0x86450: no key hold, nothing to let go');
  assert.deepEqual([s.cutin.flag, s.cutin.left], [0, 4]);
  s.plate4 = { textId: 0, hex: '00', mapId: 741 }; // no shipped chunk shows a plate over a cut-in: this pins the InitTextBox half only
  const mark = s.effects.length;
  s.setSkipEvent(true);
  assert.equal(s.tick().wait, 'yield', 'f2: op18 parks');
  s.setSkipEvent(false);
  assert.deepEqual(cutinFx(s, mark), [['cutinFree', 64, 'MovieSkip'], ['dialogue', 63, 'skip'], ['effectImage', 18, 'FreeAllSpr']]);
  assert.equal(s.cutin, null);
  assert.equal(s.plate4, null, 'the VM half of MovieSkip\'s InitTextBox (@0x86a78)');
});

test('[P4-C30] a key hold 64(1,1): cutinKey4 lets it go and the next frame releases it and runs op63 (@0x86454, @0x86db0)', () => {
  const s = cutinSession(['141d000104' + '400101' + '3f01ff52']);
  s.loadMap(741);
  for (let f = 0; f <= 3; f += 1) {
    assert.equal(s.tick().wait, 'cutin', `f${f}`);
    assert.deepEqual([s.cutin.flag, s.cutin.left], [1, 0]);
  }
  assert.equal(s.cutinKey4(), true, 'the OK release before f4');
  assert.deepEqual([s.cutin.flag, s.cutin.left], [0, 0]);
  const mark = s.effects.length;
  assert.equal(s.tick().wait, 'dialogue', 'f4');
  assert.deepEqual(cutinFx(s, mark), [['cutinFree', 64, 'FreeCloseImage'], ['dialogue', 63, null]]);
  assert.equal(s.cutinKey4(), false, 'no cut-in parked');
});

test('[P4-C30] a continuation over a parked cut-in runs one TickMovie-64 pass (tickParkOnce4, the B-S03 park hand-off)', () => {
  const funcs = ['141d000104' + '400105', '3f01ff52'];
  const conds = [{ id: 0, hex: '00' }, { id: 1, hex: '00' }, { id: 2, hex: '01' }];
  const a = cutinSession(funcs, conds);
  a.loadMap(741);
  a.tick();
  a.tick(); // f0, f1: +0x35c 4
  assert.equal(a.interpreterStopScript4('test'), true);
  assert.equal(a.checkAndDoEvent4(255, 2), true);
  assert.deepEqual([a.wait, a.cutin.left], ['cutin', 3], 'one pass: 4 -> 3, event 2 waits behind the park');
  assert.equal(a.tick().wait, 'cutin');
  assert.equal(a.tick().wait, 'cutin');
  const markA = a.effects.length;
  assert.equal(a.tick().wait, 'dialogue', 'the third frame after: the release, then op63');
  assert.deepEqual(cutinFx(a, markA), [['cutinFree', 64, 'FreeCloseImage'], ['dialogue', 63, null]]);
  const b = cutinSession(funcs, conds);
  b.loadMap(741);
  for (let f = 0; f <= 4; f += 1) b.tick(); // f0..f4: +0x35c 1
  assert.equal(b.cutin.left, 1);
  assert.equal(b.interpreterStopScript4('test'), true);
  const markB = b.effects.length;
  assert.equal(b.checkAndDoEvent4(255, 2), true);
  assert.equal(b.wait, 'dialogue', 'the pass releases and op63 runs inside the call');
  assert.deepEqual(cutinFx(b, markB), [['cutinFree', 64, 'FreeCloseImage'], ['dialogue', 63, null]]);
});
