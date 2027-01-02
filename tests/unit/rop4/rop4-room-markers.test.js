import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';
import { createRoP4PatchPolicy } from '../../../src/packs/rop4/domain/patches/policy.js';
import { getSwitchEvent, setSwitchEvent } from '../../../src/platform/classic/state.js';

const bank = JSON.parse(readFileSync(new URL('../../../public/assets4/scenario.json', import.meta.url), 'utf8')).scenes;

function fixture(id,mode) {
  const map = { ...bank[id], id, imageId: 0, doors: [] };
  const session = new RoP4GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 400, h: 240 }]]),
    gamePack: { id: 4 }, patchPolicy: createRoP4PatchPolicy(mode),
  });
  session.mapId = id;
  const queue = index => session.evaluateAndQueue(map, map.conditions.chunks[index], index);
  return { session, queue };
}

// Run the original marker instruction from the selected function, then ask
// the shipped condition which branch it would choose on the next visit.
function runMarker(session, entry) {
  entry.pc = entry.instructions.findIndex(ins => ins.opcode === 112);
  assert.ok(entry.pc >= 0);
  assert.equal(session.execute(entry, entry.instructions[entry.pc]), 1);
  return session.effects.at(-1);
}

for (const mode of ['strict-original', 'patched']) {
  test('ROP4-B37 ' + mode + ' corridor 69 and its source room 38 use separate visit markers', () => {
    for (const id of [69, 38]) {
      const { session, queue } = fixture(id, mode);
      const [setup, first] = queue(0);
      assert.deepEqual([setup.id, first.id], [11, 0]);
      const event = runMarker(session, first);
      assert.deepEqual(event.operands, [26, 2, 1]);
      const corrected = id === 69 && mode === 'patched';
      assert.equal(event.id, corrected ? 646 : 538);
      assert.equal(getSwitchEvent(session.game, 538), corrected ? 0 : 1);
      assert.equal(getSwitchEvent(session.game, 646), corrected ? 1 : 0);
      const revisit = id === 38 || corrected;
      assert.deepEqual(queue(0).map(e => e.id), [11, revisit ? 1 : 0]);
    }
  });

  test('ROP4-B38 ' + mode + ' door 98 and the door in room 24 keep distinct inspection flags', () => {
    for (const id of [98, 24]) {
      const { session, queue } = fixture(id, mode);
      const [first] = queue(12);
      assert.equal(first.id, id === 98 ? 11 : 16);
      const event = runMarker(session, first);
      const corrected = id === 98 && mode === 'patched';
      assert.deepEqual(event.operands, [92, 0, 1]);
      assert.equal(event.id, corrected ? 819 : 92);
      assert.equal(getSwitchEvent(session.game, 92), corrected ? 0 : 1);
      assert.equal(getSwitchEvent(session.game, 819), corrected ? 1 : 0);
      const expected = id === 24 ? 17 : corrected ? 12 : 11;
      assert.equal(queue(12)[0].id, expected);
    }
  });

  test('ROP4-B39 ' + mode + ' hole 103 uses its own return line until the rod is inserted', () => {
    const { session, queue } = fixture(103, mode);
    const [first] = queue(7);
    assert.equal(first.id, 4);
    assert.equal(runMarker(session, first).id, 847);
    assert.equal(queue(7)[0].id, mode === 'patched' ? 5 : 4);
    setSwitchEvent(session.game, 848, 1);
    assert.equal(queue(7)[0].id, 7);
    setSwitchEvent(session.game, 850, 1);
    assert.equal(queue(7)[0].id, 11);
  });

  for (const site of [
    { rule: 'ROP4-B40', room: 113, zone: 12, first: 13, repeat: 14, bit: 882, before: null, later: [] },
    { rule: 'ROP4-B41', room: 147, zone: 12, first: 11, repeat: 12, bit: 1061, before: null, later: [[1059, 13]] },
    { rule: 'ROP4-B42', room: 151, zone: 7, first: 10, repeat: 11, bit: 1067, before: 1079, later: [[1068, 14], [1069, 15]] },
  ]) {
    test(site.rule + ' ' + mode + ' second inspection in room ' + site.room + ' uses its original follow-up', () => {
      const { session, queue } = fixture(site.room, mode);
      const g = session.game;
      if (site.before !== null) setSwitchEvent(g, site.before, 1);
      const [first] = queue(site.zone);
      assert.equal(first.id, site.first);
      assert.equal(getSwitchEvent(g, site.bit), 0);
      const tail = first.instructions.at(-1);
      first.pc = first.instructions.length - 1;
      session.execute(first, tail);
      const effect = session.effects.at(-1);
      if (site.room === 147) {
        assert.equal(effect.type, 'timerTimePlus');
        assert.equal(effect.delta, -5);
      } else {
        assert.equal(effect.type, 'dialogue');
        assert.equal(effect.textId, tail.operands.at(-1));
      }
      const patched = mode === 'patched';
      assert.equal(getSwitchEvent(g, site.bit), patched ? 1 : 0);
      assert.equal(queue(site.zone)[0].id, patched ? site.repeat : site.first);
      for (const [bit, fn] of site.later) {
        setSwitchEvent(g, bit, 1);
        assert.equal(queue(site.zone)[0].id, fn);
      }
    });
  }
}
