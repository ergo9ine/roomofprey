/**
 * S02-V02 (round 37 review ruling): side-effect resume without PC migration.
 *
 * The B383/B384/B385 corrections are APPROVED_SIDE_EFFECTS after shipped
 * anchors (src/game/vm.js); decoded instruction lists and queue PCs stay
 * exactly shipped, so serialize()/deserialize() needs no version stamp and
 * no migration. A version-1 snapshot saved before the anchor resumes at
 * the anchor, runs it and then the effect; a snapshot saved after it
 * already carries the effect's state and resumes at the same instruction.
 * Fixtures are real serialize() captures of the shipped instruction
 * stream at the review waits: Map 7 F0/F1 dialogue, Map 15 F3/F4 title,
 * Map 47 F1 fade, locked and unlocked (generated with the shipped
 * decoder; each resumes at the same shipped instruction at the base and
 * ends in the corrected door / zone state).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeFunctionChunk } from '../src/game/script.js';
import { GameSession } from '../src/game/vm.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}
const opts = { mapsJson, spritesJson, imageDimensions };
const snapshots = JSON.parse(readFileSync(new URL('tests/fixtures/rop1-s02-v02-side-effect-resume-snapshots.json', root), 'utf8'));

function step(session) {
  if (session.wait === 'dialogue') session.advanceDialogue();
  else if (session.wait === 'popup') session.dismissPopup();
  else if (session.wait === 'select') session.respondSelect(0);
  else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
  else session.tick();
}

/** The [fn, byte offset, opcode] of the first instruction a restored session runs, or null when it drains. */
function nextExecuted(session) {
  let first = null;
  const execute = session.execute.bind(session);
  session.execute = (entry, instruction) => {
    first ??= [entry.id, instruction.offset, instruction.opcode];
    return execute(entry, instruction);
  };
  for (let i = 0; i < 5000 && session.busy && first === null; i++) step(session);
  return first;
}

function drain(session) {
  for (let i = 0; i < 5000 && session.busy; i++) step(session);
}

function shippedNext(row) {
  const map = mapsJson.maps.find((entry) => entry.id === row.map);
  const chunk = map.functions.chunks.find((entry) => entry.id === row.payload.funcQueue[0].id);
  const instructions = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: row.map, chunkId: chunk.id });
  const pc = row.payload.funcQueue[0].pc;
  const ins = instructions[pc];
  return ins ? [chunk.id, ins.offset, ins.opcode] : null;
}

test('S02-V02 side effects: review snapshots resume at the shipped instruction and end corrected', () => {
  assert.equal(snapshots.length, 8, 'eight real review captures: Map 7 F0/F1, Map 15 F3/F4, Map 47 F1');
  for (const row of snapshots) {
    const payload = JSON.parse(JSON.stringify(row.payload));
    const restored = GameSession.deserialize(JSON.parse(JSON.stringify(payload)), opts);
    assert.equal(restored.wait, payload.wait, `map ${row.map} clear ${row.clearCount} unlocked ${row.unlocked}: the saved wait is preserved`);
    assert.equal(restored.funcQueue[0].pc, payload.funcQueue[0].pc, `map ${row.map}: the saved PC is used unchanged (no migration)`);
    assert.deepEqual(restored.dialogue, payload.dialogue, `map ${row.map}: the saved dialogue is preserved`);
    assert.deepEqual(nextExecuted(restored), shippedNext(row), `map ${row.map} clear ${row.clearCount} unlocked ${row.unlocked}: resumes at the shipped instruction`);
    // Re-serialize before the wait clears and restore again: no out-of-range migration.
    const fresh = GameSession.deserialize(JSON.parse(JSON.stringify(payload)), opts);
    const again = GameSession.deserialize(JSON.parse(JSON.stringify(fresh.serialize())), opts);
    assert.equal(again.funcQueue[0].pc, fresh.funcQueue[0].pc, `map ${row.map}: the second round trip keeps the PC`);
    const resumed = GameSession.deserialize(JSON.parse(JSON.stringify(payload)), opts);
    drain(resumed);
    if (row.map === 7) {
      assert.equal(resumed.game.doors[5].state, row.unlocked ? 1 : 0,
        `map 7 clear ${row.clearCount} unlocked ${row.unlocked}: the restored door ends ${row.unlocked ? 'open' : 'closed'}`);
    } else if (row.map === 15) {
      assert.equal(resumed.game.objShow['6:7'], false, `map 15 clear ${row.clearCount}: the restored zone ends hidden`);
    } else if (row.map === 47) {
      assert.equal(resumed.game.doors[0].state, row.unlocked ? 1 : 0,
        `map 47 unlocked ${row.unlocked}: the restored door ends ${row.unlocked ? 'open' : 'closed'}`);
    }
  }
});

test('S02-V02 side effects: a snapshot saved before the anchor runs the anchor and then the effect', () => {
  // Map 7 F0 locked dialogue snapshot rewound to the op 41(5) anchor with the
  // shipped open door: resuming must execute the anchor and close door 5.
  const row7 = snapshots.find((entry) => entry.map === 7 && entry.clearCount === 1 && entry.unlocked === 0);
  assert.ok(row7, 'the Map 7 F0 locked dialogue snapshot is in the fixture');
  {
    const rewound = JSON.parse(JSON.stringify(row7.payload));
    rewound.funcQueue[0].pc = 0;
    rewound.game.doors[5].state = 1;
    const restored = GameSession.deserialize(rewound, opts);
    assert.deepEqual(nextExecuted(restored), [0, 0, 41], 'the rewound Map 7 queue resumes at the op 41(5) anchor');
    const resumed = GameSession.deserialize(JSON.parse(JSON.stringify(rewound)), opts);
    drain(resumed);
    assert.equal(resumed.game.doors[5].state, 0, 'resuming before the anchor closes door 5');
  }
  // Map 15 F3 title snapshot rewound to the op 33(6,6,0) anchor with zone 7 live: resuming must hide it.
  const row15 = snapshots.find((entry) => entry.map === 15 && entry.clearCount === 1);
  assert.ok(row15, 'the Map 15 F3 title snapshot is in the fixture');
  {
    const rewound = JSON.parse(JSON.stringify(row15.payload));
    rewound.funcQueue[0].pc = 34;
    rewound.game.objShow['6:7'] = true;
    const restored = GameSession.deserialize(rewound, opts);
    assert.deepEqual(nextExecuted(restored), [3, 99, 33], 'the rewound Map 15 queue resumes at the op 33(6,6,0) anchor');
    const resumed = GameSession.deserialize(JSON.parse(JSON.stringify(rewound)), opts);
    drain(resumed);
    assert.equal(resumed.game.objShow['6:7'], false, 'resuming before the anchor hides zone 7');
  }
  // Map 47 F1 locked fade snapshot rewound to the op 30(0,1) anchor with the shipped open door: resuming must close door 0.
  const row47 = snapshots.find((entry) => entry.map === 47 && entry.unlocked === 0);
  assert.ok(row47, 'the Map 47 F1 locked fade snapshot is in the fixture');
  {
    const rewound = JSON.parse(JSON.stringify(row47.payload));
    rewound.funcQueue[0].pc = 0;
    rewound.game.doors[0].state = 1;
    const restored = GameSession.deserialize(rewound, opts);
    assert.deepEqual(nextExecuted(restored), [1, 0, 30], 'the rewound Map 47 queue resumes at the op 30(0,1) anchor');
    const resumed = GameSession.deserialize(JSON.parse(JSON.stringify(rewound)), opts);
    drain(resumed);
    assert.equal(resumed.game.doors[0].state, 0, 'resuming before the anchor closes door 0');
  }
});

test('S02-V02 side effects: a legal opcode matching the former insertion keeps its PC', () => {
  const variantMaps = structuredClone(mapsJson);
  const variant = variantMaps.maps.find((map) => map.id === 47).functions.chunks.find((fn) => fn.id === 1);
  variant.hex = `206425ff00${variant.hex}`;
  const session = new GameSession({ mapsJson: variantMaps, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(47);
  for (let i = 0; i < 5000 && session.busy && session.wait !== 'dialogue'; i++) step(session);
  assert.equal(session.wait, 'dialogue', 'the authored Map 47 variant reaches its dialogue');
  const payload = session.serialize();
  assert.equal(payload.funcQueue[0].layout, undefined, 'serialize stamps no correction layout on non-APK bytes');
  const restored = GameSession.deserialize(JSON.parse(JSON.stringify(payload)), { mapsJson: variantMaps, spritesJson, imageDimensions });
  assert.equal(restored.funcQueue[0].pc, payload.funcQueue[0].pc, 'the authored PC is used unchanged (no migration)');
  assert.deepEqual(nextExecuted(restored), [1, 5, 30], 'the authored motion setup at offset 5 runs next');
});
