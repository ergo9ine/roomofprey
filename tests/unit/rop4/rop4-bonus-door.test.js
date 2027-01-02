/**
 * ROP4-B43 (S02-R4-07): room 297 bonus-dream doors C8/C9.
 *
 * System bank asset 469 (value-space room 297) ships F22/C8 and F24/C9 as
 * byte copies of F20/C7 for the op1 camera object, op89 cover kind and
 * op116 counter, while the E305-off twins F21/F23 carry each door's own
 * values. In patched mode the VM must restore door 8/9 (cover kind 0/3)
 * for those three commands only, keeping the op109 sound and the op80
 * transition to M296 intact and leaving the decoded bytes untouched.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { setSwitchEvent } from '../../../src/platform/classic/state.js';
import { createRoP4PatchPolicy } from '../../../src/packs/rop4/domain/patches/policy.js';
import { decodeRoP4Function } from '../../../src/packs/rop4/domain/scenario.js';
import { RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';

const ROOM_ID = 297; // value-space id (asset 469 - 172) staging a system bank
const DREAM_SWITCH = 305;

const scenarioUrl = new URL('../../../public/assets4/scenario.json', import.meta.url);
const bank469 = JSON.parse(readFileSync(scenarioUrl, 'utf8'))
  .systemBanks.find((bank) => bank.assetId === 469);

// Distinct door-cell starts below the cond-8 writeback threshold (9), so the
// queued function is decided by cursorType/E305 alone and each op116 +1 is
// attributable to exactly one cell.
const PARAM_START = [0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 0, 0, 0, 0, 0];

const DOORS = [
  { cond: 6, door: 6, coverKind: 2, offFunc: 17, onFunc: 18 },
  { cond: 7, door: 7, coverKind: 1, offFunc: 19, onFunc: 20 },
  { cond: 8, door: 8, coverKind: 0, offFunc: 21, onFunc: 22 },
  { cond: 9, door: 9, coverKind: 3, offFunc: 23, onFunc: 24 },
];

const FUNCTION_HEX = {
  17: '6d200101060259010202740601502601',
  18: '6d200101060259010202740601502801',
  19: '6d200101070259010102740701502601',
  20: '6d200101070259010102740701502801',
  21: '6d200101080259010002740801502601',
  22: '6d200101070259010102740701502801',
  23: '6d200101090259010302740901502601',
  24: '6d200101070259010102740701502801',
};

const CONDITION_HEX = {
  6: 'ff03030801fc011afb3101ffffffff1211',
  7: 'ff03030801fc011afb3101ffffffff1413',
  8: 'ff03030801fc011afb3101ffffffff1615',
  9: 'ff03030801fc011afb3101ffffffff1817',
};

// The shipped (raw) camera-object / counter cell and cover kind per
// function: F22/F24 carry F20's door 7 and kind 1, not their own door's.
const RAW_DOOR = { 17: 6, 18: 6, 19: 7, 20: 7, 21: 8, 22: 7, 23: 9, 24: 7 };
const RAW_COVER_KIND = { 17: 2, 18: 2, 19: 1, 20: 1, 21: 0, 22: 1, 23: 3, 24: 1 };
const RAW_TRANSITION = {
  17: [38, 1], 18: [40, 1], 19: [38, 1], 20: [40, 1],
  21: [38, 1], 22: [40, 1], 23: [38, 1], 24: [40, 1],
};

function rawInstructions(funcId) {
  return [
    [109, 0, [32]],
    [1, 2, [1, RAW_DOOR[funcId], 2]],
    [89, 6, [1, RAW_COVER_KIND[funcId], 2]],
    [116, 10, [RAW_DOOR[funcId], 1]],
    [80, 13, RAW_TRANSITION[funcId]],
  ];
}

function makePolicy(kind, fired) {
  const onPatchFired = (event) => fired.push(event);
  switch (kind) {
    case 'strict':
      return createRoP4PatchPolicy('strict-original', null, { onPatchFired });
    case 'patched':
      return createRoP4PatchPolicy('patched', null, { onPatchFired });
    case 'disabled':
      return createRoP4PatchPolicy('patched', { 'ROP4-B43': false }, { onPatchFired });
    case 'strict-enabled':
      return createRoP4PatchPolicy('strict-original', { 'ROP4-B43': true }, { onPatchFired });
    default:
      throw new RangeError(`unknown policy kind ${kind}`);
  }
}

function stageSession(policy) {
  const map = { ...bank469, id: ROOM_ID, imageId: 0, doors: [] };
  const session = new RoP4GameSession({
    maps: [map],
    sprites: [],
    imageDimensions: new Map([[0, { w: 400, h: 240 }]]),
    gamePack: { id: 4 },
    patchPolicy: policy,
  });
  session.mapId = ROOM_ID;
  session.rop4RoomId = ROOM_ID;
  session.game.cursorType = 0; // misses the C6..C9 arm-0 cursorTypeEq(1) branch
  session.game.paramBytes4 = [...PARAM_START];
  const positions = [];
  session.objectPos4 = (kind, evtId) => {
    positions.push([kind, evtId]);
    return { x: evtId * 10, y: evtId };
  };
  return { session, map, positions };
}

function queueDoor(session, map, spec, dreamOn) {
  setSwitchEvent(session.game, DREAM_SWITCH, dreamOn ? 1 : 0);
  const chunk = map.conditions.chunks.find((item) => item.id === spec.cond);
  assert.ok(chunk, `bank 469 condition C${spec.cond} present`);
  return session.evaluateAndQueue(map, chunk, spec.cond);
}

function runDoor(policyKind, spec, dreamOn) {
  const fired = [];
  const { session, map, positions } = stageSession(makePolicy(policyKind, fired));
  const queued = queueDoor(session, map, spec, dreamOn);
  const entry = queued[0];
  const effectBase = session.effects.length;
  for (const ins of entry.instructions) session.execute(entry, ins);
  return {
    session, entry, positions, fired,
    effects: session.effects.slice(effectBase),
  };
}

function assertRun(run, spec, dreamOn, expected) {
  const funcId = dreamOn ? spec.onFunc : spec.offFunc;
  const label = `${run.session.patchPolicy?.mode ?? ''} C${spec.cond}/F${funcId} E305=${dreamOn ? 1 : 0}`;
  assert.equal(run.entry.id, funcId, `${label}: condition queued the expected function`);
  assert.equal(run.session.snapshot().error, null, `${label}: no VM halt`);

  // op1 camera: the object the smooth-camera move resolved (host seam),
  // plus the movePos effect it emitted.
  assert.deepEqual(run.positions, [[1, expected.door]], `${label}: op1 camera object`);
  const movePos = run.effects.filter((e) => e.type === 'movePos');
  assert.equal(movePos.length, 1, `${label}: one movePos effect`);
  assert.deepEqual(
    [movePos[0].opcode, [...movePos[0].operands]],
    [1, [1, expected.door, 2]],
    `${label}: op1 operands`,
  );

  // op89 cover: effect shape plus the banked kind/count cells the wipe
  // stepper reads (token1 -> fx.kind, token2 -> fx.count).
  const covers = run.effects.filter((e) => e.type === 'screenEffect' && e.opcode === 89);
  assert.equal(covers.length, 1, `${label}: one op89 effect`);
  assert.deepEqual([covers[0].cover, covers[0].via], ['out', 'SetEffCoverOut'], `${label}: op89 arm`);
  assert.deepEqual([...covers[0].operands], [1, expected.coverKind, 2], `${label}: op89 operands`);
  const fx = run.session.game.cameraFx4;
  assert.deepEqual([fx.kind, fx.count, fx.state], [expected.coverKind, 2, 5], `${label}: op89 banked cells`);

  // op116 counter: effect fields and the actual paramBytes4 bank.
  const paramAdds = run.effects.filter((e) => e.type === 'paramAdd');
  assert.equal(paramAdds.length, 1, `${label}: one op116 effect`);
  assert.deepEqual(
    [paramAdds[0].opcode, paramAdds[0].id, paramAdds[0].delta, paramAdds[0].before, paramAdds[0].after],
    [116, expected.cell, 1, PARAM_START[expected.cell], PARAM_START[expected.cell] + 1],
    `${label}: op116 effect`,
  );
  const expectedParams = [...PARAM_START];
  expectedParams[expected.cell] += 1;
  assert.deepEqual(run.session.game.paramBytes4, expectedParams, `${label}: actual paramBytes4`);

  // Sound and transition stay exactly as shipped in every mode.
  const sounds = run.effects.filter((e) => e.type === 'sound');
  assert.equal(sounds.length, 1, `${label}: one op109 effect`);
  assert.deepEqual(
    [sounds[0].opcode, [...sounds[0].operands], sounds[0].soundId],
    [109, [32], 1650],
    `${label}: op109 sound intact`,
  );
  const transitions = run.effects.filter((e) => e.type === 'transition');
  assert.equal(transitions.length, 1, `${label}: one op80 effect`);
  assert.deepEqual(
    [transitions[0].targetMapId, run.session.pendingMapId],
    [expected.target, expected.target],
    `${label}: op80 transition intact`,
  );

  // The decoded instruction stream itself is never rewritten.
  assert.deepEqual(
    run.entry.instructions.map((ins) => [ins.opcode, ins.offset, [...ins.operands]]),
    rawInstructions(funcId),
    `${label}: decoded raw instructions unaltered`,
  );

  if (expected.patched) {
    assert.deepEqual(run.fired.map((e) => [e.id, e.site, e.detail]), [
      ['ROP4-B43', 'vm.bonusDreamDoor', { mapId: ROOM_ID, chunkId: funcId, door: spec.door, opcode: 1, offset: 2, from: 7, to: spec.door }],
      ['ROP4-B43', 'vm.bonusDreamDoor', { mapId: ROOM_ID, chunkId: funcId, door: spec.door, opcode: 89, offset: 6, from: 1, to: spec.coverKind }],
      ['ROP4-B43', 'vm.bonusDreamDoor', { mapId: ROOM_ID, chunkId: funcId, door: spec.door, opcode: 116, offset: 10, from: 7, to: spec.door }],
    ], `${label}: ROP4-B43 fired once per repaired command`);
  } else {
    assert.deepEqual(run.fired, [], `${label}: ROP4-B43 untouched`);
  }
}

test('ROP4-B43 fixture: bank 469 raw bytes pin the F22/F24 copy defect', () => {
  assert.ok(bank469, 'system bank asset 469 present in scenario.json');
  assert.deepEqual([bank469.id, bank469.assetId], [469, 469]);
  for (const spec of DOORS) {
    const cond = bank469.conditions.chunks.find((item) => item.id === spec.cond);
    assert.equal(cond.hex, CONDITION_HEX[spec.cond], `C${spec.cond} raw hex`);
    for (const funcId of [spec.offFunc, spec.onFunc]) {
      const chunk = bank469.functions.chunks.find((item) => item.id === funcId);
      assert.equal(chunk.hex, FUNCTION_HEX[funcId], `F${funcId} raw hex`);
      const decoded = decodeRoP4Function(chunk.hex, { mapId: 469, chunkId: funcId });
      assert.deepEqual(
        decoded.map((ins) => [ins.opcode, ins.offset, [...ins.operands]]),
        rawInstructions(funcId),
        `F${funcId} decoded stream`,
      );
    }
  }
  // The defect itself: with E305 on, F22 and F24 are byte-identical to F20,
  // while the E305-off twins F21/F23 carry door 8/9 and cover kinds 0/3.
  const hexOf = (funcId) => bank469.functions.chunks.find((item) => item.id === funcId).hex;
  assert.equal(hexOf(22), hexOf(20));
  assert.equal(hexOf(24), hexOf(20));
  assert.notEqual(hexOf(22), hexOf(21));
  assert.notEqual(hexOf(24), hexOf(23));
});

test('ROP4-B43 routing: E305 selects F17/19/21/23 off and F18/20/22/24 on, in both modes', () => {
  for (const policyKind of ['strict', 'patched']) {
    for (const spec of DOORS) {
      for (const dreamOn of [false, true]) {
        const fired = [];
        const { session, map } = stageSession(makePolicy(policyKind, fired));
        const queued = queueDoor(session, map, spec, dreamOn);
        assert.equal(
          queued[0].id,
          dreamOn ? spec.onFunc : spec.offFunc,
          `${policyKind} C${spec.cond} E305=${dreamOn ? 1 : 0} first queued function`,
        );
        assert.deepEqual(session.game.paramBytes4, PARAM_START, 'routing alone writes no counter');
        assert.equal(session.pendingMapId, null, 'routing alone arms no transition');
      }
    }
  }
});

test('ROP4-B43 strict-original: dream doors C8/C9 reuse door 7 exactly as shipped', () => {
  for (const spec of DOORS) {
    for (const dreamOn of [false, true]) {
      const defective = dreamOn && spec.door >= 8;
      const run = runDoor('strict', spec, dreamOn);
      assertRun(run, spec, dreamOn, {
        door: defective ? 7 : spec.door,
        coverKind: defective ? 1 : spec.coverKind,
        cell: defective ? 7 : spec.door,
        target: dreamOn ? 296 : 294,
        patched: false,
      });
    }
  }
});

test('ROP4-B43 patched: C8/C9 dream doors restored, ordinary doors and sound/transition untouched', () => {
  for (const spec of DOORS) {
    for (const dreamOn of [false, true]) {
      const run = runDoor('patched', spec, dreamOn);
      assertRun(run, spec, dreamOn, {
        door: spec.door,
        coverKind: spec.coverKind,
        cell: spec.door,
        target: dreamOn ? 296 : 294,
        patched: dreamOn && spec.door >= 8,
      });
    }
  }
});

test('ROP4-B43 overrides: disabled rule keeps the shipped copy, strict+enable restores the doors', () => {
  for (const spec of DOORS.filter((item) => item.door >= 8)) {
    const disabled = runDoor('disabled', spec, true);
    assertRun(disabled, spec, true, {
      door: 7, coverKind: 1, cell: 7, target: 296, patched: false,
    });
    const enabled = runDoor('strict-enabled', spec, true);
    assertRun(enabled, spec, true, {
      door: spec.door, coverKind: spec.coverKind, cell: spec.door, target: 296, patched: true,
    });
  }
});

test('ROP4-B43 patched runs leave the asset bytes on disk unaltered', () => {
  for (const spec of DOORS.filter((item) => item.door >= 8)) {
    runDoor('patched', spec, true);
  }
  const fresh = JSON.parse(readFileSync(scenarioUrl, 'utf8'))
    .systemBanks.find((bank) => bank.assetId === 469);
  for (const [funcId, hex] of Object.entries(FUNCTION_HEX)) {
    const chunk = fresh.functions.chunks.find((item) => item.id === Number(funcId));
    assert.equal(chunk.hex, hex, `F${funcId} hex still shipped bytes after patched runs`);
  }
  for (const [condId, hex] of Object.entries(CONDITION_HEX)) {
    const chunk = fresh.conditions.chunks.find((item) => item.id === Number(condId));
    assert.equal(chunk.hex, hex, `C${condId} hex still shipped bytes after patched runs`);
  }
});
