/** Native hit order/collision rect (R14) and item-cursor arming (R38). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { insertItem, setSwitchChar } from '../src/game/state.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import {
  cycleUseItem,
  hitTest,
  mapSpriteName,
  pickUseSlot,
  resolveSceneLayout,
  transferItemTo,
} from '../src/game/player-actions.js';

const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const spriteDefs = new Map(spritesJson.sprites.map((record) => [record.name, record]));

function synthMap({ id = 900, conds = [''], funcs = [''], imageId = 0 } = {}) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: [] },
  };
}
const idleSession = (maps) => {
  const s = new GameSession({
    mapsJson: { maps },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  s.loadMap(maps[0].id);
  return s;
};

/** Minimal snapshot carrying doors/zones for hit testing. */
function snapWith({ doors = [], zones = [] } = {}) {
  return {
    doors, zones, sprites: [], spriteMotions: {}, objPos: {}, objShow: {},
    cursor: { x: 0, y: 0, type: 0, visible: true },
    viewport: { dims: { w: 275, h: 206 } }, edgeMap: [-1, -1, -1, -1],
  };
}
const mapRecord = { sprites: [] };

// ---------- R14 ----------

test('door at (10,10,8,8) is hit for cursor x in 0..22 (14x14 rect)', () => {
  const snap = snapWith({
    doors: [{ x: 10, y: 10, w: 8, h: 8, eventId: 7, imageIndex: -1, state: 1 }],
  });
  for (const x of [0, 10, 22]) {
    const hit = hitTest({ x, y: 14 }, snap, mapRecord);
    assert.deepEqual(hit, { kind: 'door', eventId: 7, index: 0 }, `x=${x}`);
  }
  assert.equal(hitTest({ x: 23, y: 14 }, snap, mapRecord), null);
  assert.equal(hitTest({ x: -1, y: 14 }, snap, mapRecord), null);
});

test('overlapping zone and door picks the door (native order)', () => {
  const snap = snapWith({
    doors: [{ x: 10, y: 10, w: 8, h: 8, eventId: 7, imageIndex: -1, state: 0 }],
    zones: [{ x: 0, y: 0, w: 60, h: 60, eventId: 3, enabled: true }],
  });
  assert.deepEqual(hitTest({ x: 14, y: 14 }, snap, mapRecord), { kind: 'door', eventId: 7, index: 0 });
  assert.deepEqual(hitTest({ x: 40, y: 40 }, snap, mapRecord), { kind: 'zone', eventId: 3, index: 0 });
});

test('zero-size targets never hit; first door wins', () => {
  const snap = snapWith({
    doors: [
      { x: 10, y: 10, w: 0, h: 0, eventId: 7, imageIndex: -1, state: 1 },
      { x: 10, y: 10, w: 8, h: 8, eventId: 8, imageIndex: -1, state: 1 },
    ],
  });
  assert.deepEqual(hitTest({ x: 14, y: 14 }, snap, mapRecord), { kind: 'door', eventId: 8, index: 1 });
  const empty = snapWith({
    doors: [{ x: 10, y: 10, w: 0, h: 8, eventId: 7, imageIndex: -1, state: 1 }],
  });
  assert.equal(hitTest({ x: 14, y: 14 }, empty, mapRecord), null);
});

test('visible sprite beats a zone; hidden sprites are skipped', () => {
  const spriteMap = { sprites: [{ x: 100, y: 100, eventId: 9, resourceId: 0 }] };
  const snap = snapWith({
    zones: [{ x: 80, y: 80, w: 60, h: 60, eventId: 3, enabled: true }],
  });
  // No sprite defs: provisional radius target around (100,100).
  assert.deepEqual(hitTest({ x: 100, y: 100 }, snap, spriteMap), { kind: 'sprite', eventId: 9, index: 0 });
  assert.deepEqual(hitTest({ x: 130, y: 130 }, snap, spriteMap), { kind: 'zone', eventId: 3, index: 0 });
});

test('map-4 native resolution: sprite 6 at motion 1 steals zone 16; at motion 0 the zone wins', () => {
  // Real map-4 geometry (replay-ending-4 n=35): zone 16 is (112,135,12,17);
  // sprite 6 (os/_SPR_ANI_18) sits at (120,147) with a dir-0 collision
  // rect (-3,-7,7,6) -> (117,140,7,6) in motions 1+ (all other dirs 0x7f),
  // and an explicitly empty motion 0. Cursor_CheckObject 0x30510 scans
  // sprite kind 5 (0x30648..0x3072c) before zone kind 6 (0x30740..0x30808)
  // with the cursor collision rect via checkCollision 0x2ff8c, so the
  // (118,143.5) tap natively selects event 9 once n=34's script moves the
  // sprite to motion 1, and event 16 while it rests at motion 0.
  const sprites = Array.from({ length: 7 }, () => ({ x: 0, y: 0, eventId: null, resourceId: 0 }));
  sprites[6] = { x: 120, y: 147, eventId: 9, resourceId: 18 };
  const map4 = { sprites };
  const base = snapWith({
    zones: [{ x: 112, y: 135, w: 12, h: 17, eventId: 16, enabled: true }],
  });
  const armed1 = { ...base, spriteMotions: { 6: 1 } };
  assert.deepEqual(
    hitTest({ x: 118, y: 143.5 }, armed1, map4, spriteDefs),
    { kind: 'sprite', eventId: 9, index: 6 },
  );
  const armed0 = { ...base, spriteMotions: {} };
  assert.deepEqual(
    hitTest({ x: 118, y: 143.5 }, armed0, map4, spriteDefs),
    { kind: 'zone', eventId: 16, index: 0 },
  );
});

// ---------- R38 ----------

test('transfer arm sets cursor type 1 (setUseCursorIdx 0x2fecc)', () => {
  const s = idleSession([synthMap({})]);
  insertItem(s.game, 5);
  setSwitchChar(s.game, 0, 1);
  const snap = s.snapshot();
  transferItemTo(s, snap, catalogs, 0, 0);
  assert.equal(s.snapshot().cursor.type, 1);
  assert.ok(s.snapshot().useData[0] >= 0);
});

test('pickUseSlot and cycleUseItem arm the item cursor', () => {
  const s = idleSession([synthMap({})]);
  insertItem(s.game, 5);
  pickUseSlot(s, 0);
  assert.equal(s.snapshot().cursor.type, 1);
  insertItem(s.game, 6);
  cycleUseItem(s, s.snapshot());
  assert.equal(s.snapshot().cursor.type, 1);
});

// Approved ROP1-B129 (S11-02): a real room change resets _useData to [-1,-1,-1]
// (GameData_initUseData where the cursor falls back to examine mode) instead of
// retaining the armed tuple.
test('enterMap resets cursor type 0 and clears useData', () => {
  const s = idleSession([synthMap({ id: 900 }), synthMap({ id: 901 })]);
  insertItem(s.game, 5);
  pickUseSlot(s, 0);
  assert.equal(s.snapshot().cursor.type, 1);
  const tuple = [...s.snapshot().useData];
  assert.ok(tuple[0] >= 0);
  s.loadMap(901);
  assert.equal(s.snapshot().cursor.type, 0);
  assert.deepEqual([...s.snapshot().useData], [-1, -1, -1]);
});
