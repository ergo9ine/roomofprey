/** GAME-PACK 4 (RoP4) battle-tier tests: ops 60/59/25 + the scene-86 entry drive.
 *
 * Reverses the three ops that unblock scene 86 past op60 from
 * `libroomofprey4.arm32` (never ported from RoP1/2/3):
 * - op60/BattleStart (case @0x8b3c0, width 5): `GetFuncByteToken(5)`,
 *   five s8 bytes to `@0x83320`, skip-flag yield. Banks param cell 0
 *   (byte 4, the ONLY script-op writer — zero cond-8 sites read cell 0),
 *   battleId4 (byte 0, op25's compare source) and battleBusy4 := 0 (the
 *   TickMovie-60 @0x86e2c HOLD value); parks the fifth wait contract
 *   `battle` (a raised skip flag releases only the intro states, MovieSkip case 60 @0x86a64; the event frame's DrawBattle
 *   timers / the host resolveBattle verdict end it).
 * - op59/BattleEnd (case @0x8b028, width 1): `@0x898ac` always stores the
 *   result + latches 59; the teardown (`+0x320 := 4`, the parked-60
 *   release) runs only off-skip; its own {4,5} TickMovie-59 window is
 *   engine-teardown pacing with unaudited timing — disclosed collapse,
 *   records and continues.
 * - op25/battle-id check (case @0x8b214, width 1): `@0x80fbc` no-ops past
 *   s8 operand 8 and while skipping, else latches `+0xf7` and stores the
 *   compare to `+0x140` — a cell no cond, no TickMovie arm and no script
 *   op reads back (single presentation reader `@0x81a08`) whose hold
 *   clears Draw-side only — disclosed collapse, records and continues.
 * DRIVEN OVER REAL SCENE-86 DATA: entry runs F0 (153 ops) to the battle
 * park at pc 149 with the corpus battleStart effect, and the host verdict
 * releases it into the op105 entry select at pc 152 — the select the
 * `rop4-choice-86-entry` browser case answers (that case needs a
 * resolveBattle step added by its owner: it currently ends parked).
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
import { extendRoP4State, setParamValue4 } from '../src/game/rop4/state4.js';

const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));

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

/** Synthetic single-chunk map for isolated op units. */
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

test('rop4 battle banks: extendRoP4State defaults: busy byte 0, battle id -1 (the EventMgr::EventMgr / ReleaseAllFaceData template left in +0x3b0)', () => {
  // [rop4-parity-battle] the scene-start EventMgr (constructor + InitValue @0x87350 under Unicorn, tools/rop-audit/rop4_battle_guest.py boot_em)
  // holds s16 +0x3b0 = -1 (the cell op25 @0x80fbc compares with its operand: `ldrsh r3,[r4,#0x3b0]` @0x81018), not 0.
  const g = extendRoP4State({});
  assert.equal(g.battleBusy4, 0);
  assert.equal(g.battleId4, -1);
});

test('rop4 op25: the compare cell is -1 before any battle (ReleaseAllFaceData @0x80bc8 / the constructor template)', () => {
  const session = freshSession([synthMap(900, '19002401')]);
  assert.equal(session.loadMap(900).wait, 'battleCheck');
  const before = session.effects.find((e) => e.type === 'battleCheck');
  assert.deepEqual([before.battleId, before.match], [-1, 0], 'nothing was started: +0x3b0 == -1 never equals operand 0');
});

test('rop4 op60 unit: banks byte0/byte4/busy, parks battle, skips do not release', () => {
  // `3c 0806000805` = op60[8,6,0,8,5] (the scene-86 F0 site verbatim).
  const session = freshSession([synthMap(900, '3c0806000805')]);
  assert.equal(ROP4_FUNCTION_ROUTES[60].addr, 0x8b3c0);
  assert.equal(ROP4_FUNCTION_ROUTES[60].route, 'run');
  assert.equal(session.loadMap(900).wait, 'battle');
  assert.equal(session.game.battleId4, 8);
  assert.equal(session.game.battleBusy4, 0);
  assert.equal(session.game.paramBytes4[0], 5);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'battleStart'),
    {
      type: 'battleStart', mapId: 900, opcode: 60, operands: [8, 6, 0, 8, 5],
      battleId: 8, stage: 5, via: 'BattleStart',
    },
  );
  // Ticks stay parked (TickMovie-60 @0x86e2c HOLDs while +0x320 <= 1)...
  assert.equal(session.tick().wait, 'battle');
  assert.equal(session.tick().wait, 'battle');
  // (A raised skip flag releases the intro states: MovieSkip case 60 is @0x86a64, not the @0x8697c stay arm - see the
  // jump table @0x86778 + 4 * 60 pinned in tests/rop4-parity-battle.test.js and the next test.)
  // Verdict 1 stays parked (native release comparison is strictly > 1)...
  session.resolveBattle(1);
  assert.equal(session.snapshot().wait, 'battle');
  assert.equal(session.game.battleBusy4, 1);
  // ...verdict 2 releases into the drained queue (single-op chunk -> idle).
  const idle = session.resolveBattle(2);
  assert.equal(idle.wait, null);
  assert.equal(session.game.battleBusy4, 2);
  assert.deepEqual(
    session.effects.filter((e) => e.type === 'battleEnd').at(-1),
    { type: 'battleEnd', mapId: 900, outcome: 2, via: 'resolveBattle' },
  );
});

test('rop4 op60 unit: a raised skip flag releases the parked intro (MovieSkip case 60 @0x86a64: +0x320 <= 1 -> release)', () => {
  const session = freshSession([synthMap(900, '3c0806000805')]);
  assert.equal(session.loadMap(900).wait, 'battle');
  session.setSkipEvent(true);
  const out = session.tick();
  assert.equal(out.wait, null, 'the intro (busy <= 1) is skipped');
  session.setSkipEvent(false);
  assert.ok(session.effects.some((e) => e.type === 'battleSkip' && e.via === 'MovieSkip@0x86a64'));
  // past the intro (busy > 1) the hold is not a skip target any more: the arm answers 0 and TickMovie keeps its own state
  const again = freshSession([synthMap(900, '3c0806000805')]);
  again.loadMap(900);
  again.game.battleBusy4 = 3;
  again.setSkipEvent(true);
  assert.equal(again.tick().wait, 'battle');
});

test('rop4 op60 unit: skipping mid-chunk banks and keeps pumping', () => {
  // No skip early-out anywhere in @0x83320: the banks move and the yield
  // value 1 keeps pumping (mirrored as continue, no park). Skip cannot
  // cross a map load (enterMap clears it natively), so the flag is set
  // mid-chunk: F0 parks a delay, skip goes on, the skip-tick pumps op60
  // under the flag.
  const session = freshSession([synthMap(901, '10053c0806000805')]);
  assert.equal(session.loadMap(901).wait, 'delay');
  session.setSkipEvent(true);
  assert.equal(session.tick().wait, null);
  assert.equal(session.game.battleId4, 8);
  assert.equal(session.game.battleBusy4, 0);
  assert.equal(session.game.paramBytes4[0], 5);
  assert.equal(session.skipping, false, 'event end clears the flag');
});

test('rop4 op60 verdict guards: wrong wait and non-u8 outcomes throw', () => {
  const session = freshSession([synthMap(902, '3c0806000805')]);
  session.loadMap(902);
  assert.throws(() => session.resolveBattle(256), RangeError);
  assert.throws(() => session.resolveBattle(-1), RangeError);
  session.resolveBattle(3);
  assert.throws(() => session.resolveBattle(3), /not waiting for battle/);
  const idle = freshSession([synthMap(903, '11')]);
  idle.loadMap(903);
  assert.throws(() => idle.resolveBattle(2), /not waiting for battle/);
});

test('rop4 op59 unit: result banks, teardown off-skip, records and continues', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[59].addr, 0x8b028);
  assert.equal(ROP4_FUNCTION_ROUTES[59].route, 'run');
  // `3b 05` = op59[5] (a scene-86 F12-site value verbatim).
  const session = freshSession([synthMap(904, '3b05')]);
  // The case epilogue returns the skip flag (`ldrb r5,[evmgr+#0x7c5] @0x8b044`,
  // `b @0x8b004`): with the flag clear op59 YIELDS one frame (real
  // EventMgr::onFunction under unicorn: ret 0 non-skip / 1 skip for all six
  // corpus operands, tests/fixtures/rop4-parity-vm ops vectors) — it is no
  // longer the old "record and continue" collapse; TickMovie-59 @0x86fa0
  // releases on the next frame (`+0x320` is 0xff after ReleaseBattle).
  assert.equal(session.loadMap(904).wait, 'yield');
  assert.equal(session.tick().wait, null, 'TickMovie-59 releases on the next frame');
  // [p4-vm] BattleEnd @0x898ac stores 4 (@0x898fc) and then tails into
  // ReleaseBattle @0x80c88, whose `strb 0xff,[+0x320] @0x80ca0` ends the
  // {4,5} teardown window before BattleEnd returns: the cell reads 0xff.
  assert.equal(session.game.battleBusy4, 0xff);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'battleTeardown'),
    {
      type: 'battleTeardown', mapId: 904, opcode: 59, operands: [5],
      result: 5, applied: true, via: 'BattleEnd',
    },
  );
  // While skipping the teardown stores are skipped (`bne @0x89900`) but
  // the result/latch stores and the verdict tail still run: the effect
  // records applied:false and the busy byte keeps its value. Same
  // mid-chunk drive as op60 (skip cannot cross a map load).
  const skip = freshSession([synthMap(905, '10053b05')]);
  assert.equal(skip.loadMap(905).wait, 'delay');
  skip.setSkipEvent(true);
  assert.equal(skip.tick().wait, null);
  assert.equal(skip.game.battleBusy4, 0xff, 'ReleaseBattle @0x80ca0 runs in the skip arm too');
  assert.deepEqual(
    skip.effects.find((e) => e.type === 'battleTeardown'),
    {
      type: 'battleTeardown', mapId: 905, opcode: 59, operands: [5],
      result: 5, applied: false, via: 'BattleEnd',
    },
  );
});

test('rop4 op25 unit: match/mismatch read the bank op60 wrote', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[25].addr, 0x8b214);
  assert.equal(ROP4_FUNCTION_ROUTES[25].route, 'run');
  // Chain: op60[8,*,*,*,*] banks battleId 8, then op25 compares.
  const hit = freshSession([synthMap(906, '3c08060008051908')]);
  assert.equal(hit.loadMap(906).wait, 'battle');
  hit.resolveBattle(2);
  const checks = hit.effects.filter((e) => e.type === 'battleCheck');
  assert.deepEqual(checks, [{
    type: 'battleCheck', mapId: 906, opcode: 25, operands: [8],
    applied: true, battleId: 8, match: 1, via: 'op25',
  }]);
  const miss = freshSession([synthMap(907, '3c08060008051900')]);
  miss.loadMap(907);
  miss.resolveBattle(2);
  assert.deepEqual(
    miss.effects.filter((e) => e.type === 'battleCheck'),
    [{
      type: 'battleCheck', mapId: 907, opcode: 25, operands: [0],
      applied: true, battleId: 8, match: 0, via: 'op25',
    }],
  );
  // Operand past 8 takes the native no-op arm (`cmp r1,#8; bgt`), and
  // skipping skips the compare: both record applied:false and continue.
  const guard = freshSession([synthMap(908, '1909')]);
  assert.equal(guard.loadMap(908).wait, null);
  assert.deepEqual(
    guard.effects.filter((e) => e.type === 'battleCheck'),
    [{
      type: 'battleCheck', mapId: 908, opcode: 25, operands: [9],
      applied: false, reason: 'operand-guard', via: 'op25',
    }],
  );
  const skipped = freshSession([synthMap(909, '10051900')]);
  assert.equal(skipped.loadMap(909).wait, 'delay');
  skipped.setSkipEvent(true);
  assert.equal(skipped.tick().wait, null);
  assert.deepEqual(
    skipped.effects.filter((e) => e.type === 'battleCheck'),
    [{
      type: 'battleCheck', mapId: 909, opcode: 25, operands: [0],
      applied: false, reason: 'skip', via: 'op25',
    }],
  );
});

test('rop4 scene-86 entry: F0 drains to the battle park, verdict reaches the op105 select', () => {
  // F0's only blocker was op60: under the merged 89-op run set its
  // blocker set is empty (drain, not a run proof — the drive below runs it).
  const scenario = loadScenario();
  const RUN = new Set(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op));
  const W = [...FUNCTION_WIDTHS_ROP4];
  const f0 = scenario.byScene.get(86).functions.chunks.find((c) => c.id === 0);
  const bytes = Buffer.from(f0.hex, 'hex');
  const ops = [];
  let i = 0;
  while (i < bytes.length) {
    const op = bytes[i++];
    ops.push(op);
    i += W[op];
  }
  assert.equal(ops.length, 153);
  assert.deepEqual([...new Set(ops.filter((o) => !RUN.has(o)))], []);
  assert.ok(ops.indexOf(60) < ops.indexOf(105), 'battle starts before the entry select');
  // The drive: entry runs F0 pump-for-pump (dialogue/showTitle advances,
  // self-drain ticks — the browser case's loop verbatim) and parks on
  // `battle` at pc 149 with the corpus battleStart effect...
  const session = freshSession([sceneMap(scenario.byScene.get(86))]);
  session.loadMap(86);
  let steps = 0;
  const drive = () => {
    while (steps < 5000) {
      steps += 1;
      const wait = session.wait;
      if (wait === 'dialogue') { session.advanceDialogue(); continue; }
      if (wait === 'showTitle') { session.advanceShowTitle(); continue; }
      if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
        session.tick(); continue;
      }
      break;
    }
  };
  drive();
  assert.equal(session.wait, 'battle');
  assert.deepEqual(session.snapshot().queue, [{ id: 0, pc: 149, length: 153 }]);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'battleStart'),
    {
      type: 'battleStart', mapId: 86, opcode: 60, operands: [8, 6, 0, 8, 5],
      battleId: 8, stage: 5, via: 'BattleStart',
    },
  );
  assert.equal(session.game.paramBytes4[0], 5);
  // ...and the host verdict releases it into the parked entry select
  // (op105, two options, 10s timer — never auto-answered).
  session.resolveBattle(2);
  drive();
  assert.equal(session.wait, 'select');
  assert.deepEqual(session.snapshot().queue, [{ id: 0, pc: 152, length: 153 }]);
  assert.equal(session.select.opcode, 105);
  assert.equal(session.select.chunkId, 0);
  assert.equal(session.select.options.length, 2);
});

test('rop4 battle tier: the five op60 sites carry param values {4,5,8}', () => {
  // Corpus shape (widths committed in opcode.js, read not re-derived):
  // scene:26:F42 [0,8,1,1,4], scene:86:F0 [8,6,0,8,5],
  // scene:157:F1/F2 [8,6,0,8,8], scene:157:F3 [8,4,0,8,8].
  const scenario = loadScenario();
  const W = [...FUNCTION_WIDTHS_ROP4];
  const hits = [];
  for (const unit of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const chunk of unit.functions.chunks) {
      if (!chunk.hex) continue;
      const bytes = Buffer.from(chunk.hex, 'hex');
      let k = 0;
      while (k < bytes.length) {
        const op = bytes[k++];
        const operands = [...bytes.subarray(k, k + W[op])];
        k += W[op];
        if (op === 60) hits.push({ map: unit.id ?? unit.assetId, chunk: chunk.id, operands });
      }
    }
  }
  assert.equal(hits.length, 5);
  assert.deepEqual(hits.map((h) => h.operands[4]).sort((a, b) => a - b), [4, 5, 8, 8, 8]);
  // Param cell 0 is save-backed: the write survives a param round-trip.
  const g = extendRoP4State({});
  setParamValue4(g, 0, 5);
  assert.equal(g.paramBytes4[0], 5);
});

test('rop4 op59: BattleEnd releases the battle (+0x320 := 0xff) and the compare cell +0x3b0 goes back to -1 (ReleaseBattle -> ReleaseAllFaceData)', () => {
  const session = freshSession([synthMap(900, '3c00080101053b012401')]);
  assert.equal(session.loadMap(900).wait, 'battle');
  assert.equal(session.game.battleId4, 0);
  session.resolveBattle(2);
  assert.equal(session.game.battleBusy4, 0xff, 'BattleEnd @0x898ac always ends in ReleaseBattle @0x80c88 (the 4 / 5 teardown states never survive)');
  assert.equal(session.game.battleId4, -1);
});

test('rop4 op58: a nonzero token 0 shakes the room (Camera::SetEffShake(camera, 4) @0xa81f8 from BattleTwo @0x89d14-0x89d60), token 0 == 0 does not', () => {
  const withString = (id, hex) => ({ ...synthMap(id, hex), strings: { count: 1, entries: [{ id: 7, text: 'x', hex: '4100' }] } });
  const shaken = freshSession([withString(901, '3a01080200000702')]);
  assert.equal(shaken.loadMap(901).wait, 'dialogue');
  const fx = shaken.game.cameraFx4;
  assert.deepEqual([fx.state, fx.effOn, fx.count], [4, 1, 4]);
  const still = freshSession([withString(902, '3a00080200000702')]);
  still.loadMap(902);
  assert.equal(still.game.cameraFx4.state === 4 && still.game.cameraFx4.effOn === 1, false);
});
