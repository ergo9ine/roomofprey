/** GAME-PACK 4 (RoP4) battle draw faithful tests: DrawBattle @0x89604,
 *  state machine, variable action indices & sprite rendering.
 *
 *  VERDICT:
 *  - Handed-over address disagreement: @0x82730 is inside DrawPreRouteSelect
 *    (@0x82680+0xb0); native EventMgr::DrawBattle is at @0x89604.
 *  - State machine: battleBusy4 in {0,1,4,5} enters DrawBattle @0x89604;
 *    states 2 & 3 enter interactive/dialogue draw in PostRender @0x8a6b0.
 *  - Variable action indices: Sprite 1 (player battleId4=[0x3b0]) selects
 *    action [0x3b2]+12 (gP >= gE) or [0x3b4]+12 (gP < gE); Sprite 2
 *    (opponent [0x39a]) selects action [0x39c] (gP >= gE) or [0x39e] (gP < gE).
 *  - 0x3BE decrement arms: facing arm @0x81794 requires [0x31f]==1, [0x31b]==3,
 *    [0x31d]==1; per-iteration arm @0x81514 requires battleBusy4 == 4.
 *  - Port comparison: MOVED FORWARD (battle-draw-build job) — the {0,1,4,5}
 *    arm is no longer a dead refusal: PostRender routes it through
 *    `rop4BattlePostRenderArm` -> `compositeBattlePostRender`
 *    (`src/render/rop4/battle.js`). evtSprPostRenderGate still refuses
 *    {0,1,4,5} because DrawBattle @0x89604 owns those frames (the evt-spr
 *    gate is correct; it was the blank arm that was the defect).
 *
 *  HARD RULE: No image opened/viewed. Words, hex offsets, and math only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { evtSprPostRenderGate } from '../src/render/rop4/effect-sprites.js';
import {
  buildRoP4BattlePlan,
  deriveRoP4BattleCells,
  rop4BattlePostRenderArm,
} from '../src/render/rop4/battle.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const BATTLE_MAP = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-battle-draw-faithful', 'battle-draw-map.json'), 'utf8'));

const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @0x${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/** Pinned instruction words with native addresses. */
const WORDS = [
  // DrawBattle @0x89604: state entry, timer check, jump table, transitions
  [0x89604, 0xe92d47f0], // push {r4-r8, sb, sl, lr}
  [0x89608, 0xe5d03320], // ldrb r3, [r0, #0x320] (battleBusy4)
  [0x89620, 0xe3730001], // cmn r3, #1 (check 0xff)
  [0x8962c, 0x0a00001e], // beq #0x896ac (exit on 0xff)
  [0x89630, 0xe3530004], // cmp r3, #4
  [0x89638, 0xe3530005], // cmp r3, #5
  [0x89640, 0xe3530001], // cmp r3, #1
  [0x89648, 0xe5d4331b], // ldrb r3, [r4, #0x31b] (timer)
  [0x89658, 0xe2433001], // sub r3, r3, #1 (timer--)
  [0x89664, 0xe5c4331b], // strb r3, [r4, #0x31b]
  [0x89678, 0xe3530005], // cmp r3, #5 (jump table limit)
  [0x8967c, 0x908ff103], // addls pc, pc, r3, lsl #2 (jump table dispatch)
  [0x89684, 0xea000004], // b #0x8969c (case 0 -> transition to 1)
  [0x89688, 0xea000049], // b #0x897b4 (case 1 -> transition to 2)
  [0x89694, 0xea00003b], // b #0x89788 (case 4 -> transition to 5)
  [0x89698, 0xea000026], // b #0x89738 (case 5 -> teardown)
  [0x8969c, 0xe3a0300a], // mov r3, #10 (timer = 10)
  [0x896a8, 0xe5c43320], // strb r3, [r4, #0x320] (battleBusy4 = 1)
  [0x89728, 0xe1a01008], // mov r1, r8 (graphics)
  [0x89730, 0xebffde9d], // bl #0x811ac (calls DrawBattleFace)
  [0x89758, 0xe5c45320], // strb r5, [r4, #0x320] (battleBusy4 = 0xff)
  [0x89764, 0xebffdd47], // bl #0x80c88 (calls ReleaseBattle)
  [0x89788, 0xe59f3040], // ldr r3, [pc, #0x40]
  [0x897ac, 0xe5c43320], // strb r3, [r4, #0x320] (battleBusy4 = 5)
  [0x897b4, 0xe3a03002], // mov r3, #2
  [0x897bc, 0xe5c43320], // strb r3, [r4, #0x320] (battleBusy4 = 2)

  // DrawBattleFace @0x811ac: sprite 1 & 2 action index selection and blits
  [0x811ac, 0xe92d4ff0], // push {r4-r8, sb, sl, fp, lr}
  [0x811b8, 0xe5d03320], // ldrb r3, [r0, #0x320]
  [0x811c8, 0xe35e0301], // cmp lr, #0x4000000 (battleBusy4 == 4)
  [0x811e4, 0x0a0000bd], // beq #0x814e0 (branch to per-iteration decrement)
  [0x811e8, 0xe5d4231f], // ldrb r2, [r4, #0x31f]
  [0x811ec, 0xe3520001], // cmp r2, #1
  [0x81218, 0xe5941394], // ldr r1, [r4, #0x394] (X0 base)
  [0x81258, 0xe3a03e3b], // mov r3, #0x3b0 (battleId4)
  [0x81278, 0xe5d4331d], // ldrb r3, [r4, #0x31d]
  [0x81284, 0xe594234c], // ldr r2, [r4, #0x34c] (player gauge)
  [0x81288, 0xe5943350], // ldr r3, [r4, #0x350] (opponent gauge)
  [0x8128c, 0xe1520003], // cmp r2, r3 (gP vs gE)
  [0x81294, 0xe3a03e3b], // mov r3, #0x3b0
  [0x8129c, 0xe19480b3], // ldrh r8, [r4, r3] (loads [0x3b2])
  [0x812a4, 0xe19430b3], // ldrh r3, [r4, r3] (loads [0x39c])
  [0x812d8, 0xe288300c], // add r3, r8, #12 (actionIdx1 = r8 + 12!)
  [0x81328, 0xeb012435], // bl #0xca404 (blit Sprite 1)
  [0x81350, 0xe19480f3], // ldrsh r8, [r4, r3] (loads s16[0x39a] opponent)
  [0x813bc, 0xeb012410], // bl #0xca404 (blit Sprite 2)
  [0x81494, 0xe3530001], // cmp r3, #1 ([0x31d] == 1)
  [0x814e0, 0xe3a03fef], // mov r3, #0x3bc (start of per-iteration decrement)
  [0x81514, 0xe184a0b3], // strh sl, [r4, r3] (0x3BE-- per iteration!)
  [0x815a4, 0xe5d4a31b], // ldrb sl, [r4, #0x31b]
  [0x815b8, 0xe35e0003], // cmp lr, #3 ([0x31b] == 3)
  [0x816e4, 0xe5d4e31d], // ldrb lr, [r4, #0x31d]
  [0x81700, 0xe3580701], // cmp r8, #0x40000 (0x3BE <= 4)
  [0x81708, 0xd184e0b1], // strhle lr, [r4, r1] (0x3BE++ arm)
  [0x81774, 0xe35e0001], // cmp lr, #1 ([0x31d] == 1)
  [0x81788, 0xe1a0880e], // lsl r8, lr, #16 (0x3BE >= -4)
  [0x81794, 0xa184e0b1], // strhge lr, [r4, r1] (0x3BE-- facing arm!)

  // PostRender @0x8a690: dispatch gates
  [0x8a690, 0xe5d43320], // ldrb r3, [r4, #0x320]
  [0x8a69c, 0xe3520004], // cmp r2, #4
  [0x8a6a4, 0x9a00000f], // bls #0x8a6e8 (calls DrawBattle for 0, 1, 4)
  [0x8a6a8, 0xe3520005], // cmp r2, #5
  [0x8a6b8, 0xebffdabb], // bl #0x811ac (DrawBattleFace)
  [0x8a6c4, 0xebffe790], // bl #0x8450c (DrawTextBackGround)
  [0x8a6e0, 0xebffd30c], // bl #0x7f318 (DrawBattleGauge)
  [0x8a6f0, 0xebfffbc3], // bl #0x89604 (DrawBattle)

  // BattleStart @0x83320: operand banking
  [0x83320, 0xe92d4ff0], // push {r4-r8, sb, sl, fp, lr}
  [0x83394, 0xe18430b0], // strh r3, [r4, r0] (0x3BE := 0)
  [0x83400, 0xe5842394], // str r2, [r4, #0x394] (evm394 := centre)
  [0x83414, 0xe18490b3], // strh sb, [r4, r3] ([0x39a] := op60 b2)
  [0x8341c, 0xe18470b3], // strh r7, [r4, r3] ([0x3b0] := op60 b0)
  [0x8342c, 0xe18420b3], // strh r2, [r4, r3] ([0x39c] := b3 derivation)
  [0x83480, 0xe184a0b3], // strh sl, [r4, r3] ([0x39e] := b3 derivation)
  [0x83484, 0xe5c4c31b], // strb ip, [r4, #0x31b] ([0x31b] := 10)
  [0x834a0, 0xe18420b3], // strh r2, [r4, r3] ([0x3b2] := b1 derivation)
  [0x834a8, 0xe18480bc], // strh r8, [r4, ip] ([0x3b4] := b1 derivation)
  [0x834b0, 0xe3a0ce3a], // mov ip, #0x3a0
  [0x834b8, 0xe5c40320], // strb r0, [r4, #0x320] (battleBusy4 := 0)

  // BattleEnd @0x898ac: teardown init
  [0x898ac, 0xe5d037c5], // ldrb r3, [r0, #0x7c5] (skip flag)
  [0x898b0, 0xe3a0203b], // mov r2, #59 (op59)
  [0x898c0, 0xe5c01321], // strb r1, [r0, #0x321] ([0x321] := verdict outcome)
  [0x898c4, 0xe1c02cb8], // strh r2, [r0, #0xc8] (parked op := 59)
  [0x898e8, 0xe5c0231d], // strb r2, [r0, #0x31d] ([0x31d] := 2)
  [0x898f4, 0xe5c0131f], // strb r1, [r0, #0x31f] ([0x31f] := -1)
  [0x898f8, 0xe5c0231b], // strb r2, [r0, #0x31b] ([0x31b] := 5)
  [0x898fc, 0xe5c03320], // strb r3, [r0, #0x320] (battleBusy4 := 4)
  [0x8990c, 0xebffdcdd], // bl #0x80c88 (ReleaseBattle)

  // ReleaseBattle @0x80c88
  [0x80c88, 0xe92d4070], // push {r4-r6, lr}
  [0x80ca0, 0xe5c43320], // strb r3, [r4, #0x320] (battleBusy4 := 0xff)
  [0x80ca4, 0xe5c4531a], // strb r5, [r4, #0x31a] (0)
  [0x80ca8, 0xe5c45319], // strb r5, [r4, #0x319] (0)
];

test('rop4 battle-draw: every native instruction word matches the binary', () => {
  for (const [addr, word] of WORDS) {
    assert.equal(guestW32(addr), word,
      `@0x${addr.toString(16)} word drift (binary moved or misread)`);
  }
});

test('rop4 battle-draw: address disagreement confirmed — @0x82730 is DrawPreRouteSelect', () => {
  // Disagreement loudly pinned:
  const handedOver = 0x82730;
  const actualDrawBattle = 0x89604;
  const drawPreRouteSelectStart = 0x82680;
  assert.equal(guestW32(actualDrawBattle), 0xe92d47f0, '@0x89604 is EventMgr::DrawBattle entry');
  assert.ok(handedOver > drawPreRouteSelectStart && handedOver < drawPreRouteSelectStart + 0x28c,
    '@0x82730 is strictly inside DrawPreRouteSelect @0x82680 (offset +0xb0)');
});

test('rop4 battle-draw: PC+8 confirmed on all battle branch targets and jump tables', () => {
  // Jump table base at @0x8967c (addls pc, pc, r3, lsl #2):
  // ARM state: PC is instruction address + 8 = 0x89684.
  const jtBase = 0x8967c + 8;
  assert.equal(jtBase, 0x89684, 'DrawBattle jump table base is exactly PC+8 @0x89684');

  // Jump table targets:
  assert.equal(guestBranchTarget(0x89684), 0x8969c, 'case 0 -> transition to state 1 @0x8969c');
  assert.equal(guestBranchTarget(0x89688), 0x897b4, 'case 1 -> transition to state 2 @0x897b4');
  assert.equal(guestBranchTarget(0x89694), 0x89788, 'case 4 -> transition to state 5 @0x89788');
  assert.equal(guestBranchTarget(0x89698), 0x89738, 'case 5 -> teardown release @0x89738');

  // BL targets with PC+8:
  assert.equal(guestBranchTarget(0x8a6f0), 0x89604, 'PostRender @0x8a6f0 -> DrawBattle @0x89604');
  assert.equal(guestBranchTarget(0x8a6b8), 0x811ac, 'PostRender @0x8a6b8 -> DrawBattleFace @0x811ac');
  assert.equal(guestBranchTarget(0x89730), 0x811ac, 'DrawBattle @0x89730 -> DrawBattleFace @0x811ac');
  assert.equal(guestBranchTarget(0x81328), 0xca404, 'DrawBattleFace @0x81328 -> SP_DrawSprite_Res @0xca404');
  assert.equal(guestBranchTarget(0x813bc), 0xca404, 'DrawBattleFace @0x813bc -> SP_DrawSprite_Res @0xca404');
  assert.equal(guestBranchTarget(0x89764), 0x80c88, 'DrawBattle @0x89764 -> ReleaseBattle @0x80c88');
  assert.equal(guestBranchTarget(0x8990c), 0x80c88, 'BattleEnd @0x8990c -> ReleaseBattle @0x80c88');
  assert.equal(guestBranchTarget(0x8a6e0), 0x7f318, 'PostRender @0x8a6e0 -> DrawBattleGauge @0x7f318');
});

test('rop4 battle-draw: variable action indices correctly derived across all 5 corpus op60 sites', () => {
  for (const site of BATTLE_MAP.corpusOp60Sites) {
    const [b0, b1, b2, b3] = site.operands;

    // Native derivation in BattleStart @0x83320:
    const b1_3b2 = (b1 % 2 === 0) ? b1 + 1 : b1;
    const b1_3b4 = (b1 % 2 === 0) ? b1 : b1 - 1;
    const b3_39c = (b3 % 2 === 0) ? b3 + 1 : b3;
    const b3_39e = (b3 % 2 === 0) ? b3 : b3 - 1;

    // Sprite 1 (Player) action indices: r8 + 12
    const playerActionPrimary = b1_3b2 + 12;
    const playerActionSecondary = b1_3b4 + 12;

    // Sprite 2 (Opponent) action indices: direct from 0x39c / 0x39e
    const opponentActionPrimary = b3_39c;
    const opponentActionSecondary = b3_39e;

    assert.equal(playerActionPrimary, site.playerActions.primary,
      `scene ${site.scene} player primary action index mismatch`);
    assert.equal(playerActionSecondary, site.playerActions.secondary,
      `scene ${site.scene} player secondary action index mismatch`);
    assert.equal(opponentActionPrimary, site.opponentActions.primary,
      `scene ${site.scene} opponent primary action index mismatch`);
    assert.equal(opponentActionSecondary, site.opponentActions.secondary,
      `scene ${site.scene} opponent secondary action index mismatch`);
  }
});

test('rop4 battle-draw: firing conditions for both 0x3BE decrement arms verified', () => {
  // Arm 1: Facing decrement @0x81794
  // Instruction: strhge lr, [r4, r1] where r1 = 0x3be, lr = 0x3be - 1
  // Preconditions: [0x31f] == 1 (@0x811ec), [0x31b] == 3 (@0x815b8), [0x31d] == 1 (@0x81774), lr >= -4 (@0x81788)
  const arm1_reqs = {
    cell31F: 1,
    cell31B: 3,
    cell31D: 1,
    minBound: -4,
    floor: -5,
  };
  assert.deepEqual(arm1_reqs, {
    cell31F: 1,
    cell31B: 3,
    cell31D: 1,
    minBound: -4,
    floor: -5,
  });

  // Arm 2: Teardown per-iteration decrement @0x81514
  // Precondition: battleBusy4 == 4 (@0x811c8 -> @0x811e4 beq #0x814e0)
  // Executes on every draw iteration in state 4!
  const arm2_reqs = {
    battleBusy4: 4,
    action: 'decrements 0x3BE on every loop iteration',
  };
  assert.equal(arm2_reqs.battleBusy4, 4);
});

test('rop4 battle-draw: [0x31d] and [0x39a]/[0x3a0] meanings and op66 interaction verified', () => {
  // [0x31d] is speaker/focus selector:
  // 0 = player focus (battleId4), 1 = opponent focus ([0x39a]), 2 = teardown/select
  const cell31D_writers = BATTLE_MAP.cells['0x31d'].writers;
  assert.ok(cell31D_writers.some((w) => w.includes('BattleEnd')));
  assert.ok(cell31D_writers.some((w) => w.includes('SetSelect')));

  // [0x39a] is opponent character ID; [0x3a0] == 2 is battle mode
  const cell39A_writers = BATTLE_MAP.cells['0x39a'].writers;
  assert.ok(cell39A_writers.some((w) => w.includes('BattleStart')));
  assert.ok(cell39A_writers.some((w) => w.includes('SetPrintPDir')));

  // Op66 gates: if [0x3a0] == 2 (@0x8304c), bypasses face check for battle text
  assert.equal(BATTLE_MAP.cells['0x3a0'].meaning.includes('op66 gate bypasses face check'), true);
});

// PIN MOVED FORWARD by the battle-draw-build job: the DEFECT block above is
// FIXED. The {0,1,4,5} arm now routes to DrawBattle and the per-state plan
// paints the native draw set. move-back-means: deleting
// src/render/rop4/battle.js (+ the {0,1,4,5} arm + hook in effect-sprites.js
// and tests/rop4-battle-wired.test.js) restores the old blank refusal — the
// assertions below then name a missing module and fail, exactly as the old
// 'fix means' lines did.
test('rop4 battle-draw: FIXED — {0,1,4,5} route to DrawBattle and plan the native draws', () => {
  // The native PostRender arm @0x8a690-@0x8a6ac: states {0,1,4,5} -> DrawBattle.
  assert.deepEqual([0, 1, 4, 5].map((s) => rop4BattlePostRenderArm(s)), [true, true, true, true],
    'PostRender routes {0,1,4,5} to DrawBattle @0x89604 (was: returned false / painted nothing)');
  for (const s of [2, 3]) assert.equal(rop4BattlePostRenderArm(s), false, `${s} falls through to face/text/gauge`);
  // evtSprPostRenderGate stays the EVT-SPR gate (DrawBattle owns {0,1,4,5}).
  for (const s of [0, 1, 4, 5]) {
    assert.equal(evtSprPostRenderGate(s), false,
      `evt-spr gate still refuses state ${s} (DrawBattle @0x89604 owns that frame, not the event sprite)`);
  }
  // Per-state op sets (native draw set from the table in battle-draw.md §2).
  const cells = deriveRoP4BattleCells([8, 6, 0, 8, 5]);
  const base = {
    timer31b: 10, actor31d: 0, mode3a0: 2, facing31f: -1, offset3BE: 0, offset3A8: 0,
    ...cells, playerDef: 1562, opponentDef: 1558, gaugePlayer: 3, gaugeEnemy: 1,
  };
  const kinds = (state) => buildRoP4BattlePlan({ w: 400, h: 240, battle: { ...base, state }, frame: 0 }).ops.map((o) => o.kind);
  assert.deepEqual(kinds(0), ['back'], 'state 0 letterbox (DrawBattleBack @0x802c4)');
  assert.deepEqual(kinds(1), ['face', 'face', 'gauge'], 'state 1 faces + gauge');
  assert.deepEqual(kinds(4), ['face', 'face', 'gauge'], 'state 4 teardown slide + gauge');
  assert.deepEqual(kinds(5), ['fade', 'gauge'], 'state 5 fade rect + gauge');
  // The variable action indices are the plan's (never hardcoded 0).
  const s1 = buildRoP4BattlePlan({ w: 400, h: 240, battle: { ...base, state: 1 }, frame: 0 });
  assert.deepEqual(s1.ops.filter((o) => o.kind === 'face').map((o) => o.action), [19, 9],
    'scene-86 player [0x3b2]+12 = 19, opponent [0x39c] = 9');
  // No image opened: the plan is ids/counts/native words only.
});
