/**
 * Focused native minimap tests: pure model + renderer overlay.
 *
 * SEEDED-FIXTURE NOTICE: these tests build plans from the extracted
 * `public/assets/*.json` fixtures with hand-seeded visitation bytes.
 * They prove model math, exact draw vectors, and overlay paint order —
 * they are NOT legal-browser-route proof and do NOT stand in for an
 * actual clean-start playthrough (that route belongs to the app owner).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildMinimapModel,
  minimapAddress,
  readMinimapBit,
  MINIMAP_ORIGIN,
  MINIMAP_DIMMER_ALPHA,
  FLOOR_SEQUENCE_COUNTS,
} from '../src/game/minimap.js';
import { loadMaps } from '../src/resources/maps.js';
import { loadSprites } from '../src/resources/sprites.js';
import { loadManifest } from '../src/resources/assets.js';
import { Renderer, LOGICAL_WIDTH, LOGICAL_HEIGHT } from '../src/render/renderer.js';

const root = new URL('../', import.meta.url);
const readJson = (path) => JSON.parse(fs.readFileSync(new URL(path, root), 'utf8'));

const mapsById = loadMaps(readJson('public/assets/maps.json'));
const spriteDefinitions = loadSprites(readJson('public/assets/sprites.json'));
const manifest = loadManifest(readJson('public/assets/manifest.json'), { base: '/' });

const model = (mapId, minimapBytes) => buildMinimapModel({
  mapId, mapsById, minimapBytes, spriteDefinitions, manifest,
});

/** Bytes with exactly the given minimap bits set (LSB-first). */
function bytesWith(...bits) {
  const bytes = [];
  for (const bit of bits) {
    const index = bit >> 3;
    while (bytes.length <= index) bytes.push(0);
    bytes[index] |= (1 << (bit & 7)) & 0xff;
  }
  return bytes;
}

// ---- address boundaries ----

test('floor boundaries map to the exact native ranges', () => {
  assert.deepEqual(minimapAddress(0), { floor: 5, room: 0, bit: 50 });
  assert.deepEqual(minimapAddress(6), { floor: 5, room: 6, bit: 56 });
  assert.deepEqual(minimapAddress(7), { floor: 4, room: 0, bit: 40 });
  assert.deepEqual(minimapAddress(14), { floor: 4, room: 7, bit: 47 });
  assert.deepEqual(minimapAddress(15), { floor: 3, room: 0, bit: 30 });
  assert.deepEqual(minimapAddress(23), { floor: 3, room: 8, bit: 38 });
  assert.deepEqual(minimapAddress(24), { floor: 2, room: 0, bit: 20 });
  assert.deepEqual(minimapAddress(28), { floor: 2, room: 4, bit: 24 });
  assert.deepEqual(minimapAddress(29), { floor: 1, room: 0, bit: 10 });
  assert.deepEqual(minimapAddress(33), { floor: 1, room: 4, bit: 14 });
});

test('maps 34 and 105 (and negatives) are unavailable, never invented', () => {
  assert.equal(minimapAddress(34), null);
  assert.equal(minimapAddress(105), null);
  assert.equal(minimapAddress(106), null);
  assert.equal(minimapAddress(-1), null);
  assert.equal(minimapAddress(1.5), null);
  for (const mapId of [34, 105]) {
    const plan = model(mapId, bytesWith());
    assert.equal(plan.available, false);
    assert.equal(plan.floor, -1);
    assert.equal(plan.room, null);
    assert.equal(plan.bit, null);
    assert.deepEqual([...plan.visitedSequenceIds], []);
    assert.deepEqual([...plan.drawList], []);
    assert.equal(plan.currentRoomDraw, null);
    assert.equal(plan.note, null);
  }
});

test('floor sequence counts match the sprite definitions', () => {
  assert.deepEqual(FLOOR_SEQUENCE_COUNTS, { 1: 5, 2: 6, 3: 10, 4: 9, 5: 7 });
});

// ---- new-game concealment ----

test('new-game bit 50 only reveals room 0, never room 1', () => {
  const plan = model(0, bytesWith(50));
  assert.equal(plan.available, true);
  assert.deepEqual({ floor: plan.floor, room: plan.room, bit: plan.bit }, { floor: 5, room: 0, bit: 50 });
  assert.deepEqual([...plan.visitedSequenceIds], [0]);
  assert.equal(plan.drawList.length, 1);
  assert.equal(plan.drawList[0].sequence, 0);
  assert.equal(plan.drawList[0].direction, 1);
  assert.equal(plan.drawList[0].frame, 0);
  assert.deepEqual(plan.title, { floorText: '5층', roomText: '시작의 관' });
});

// ---- exact pixel vectors ----

test('map 0 room shape lands at the original pixel parts', () => {
  const plan = model(0, bytesWith(50));
  const entry = plan.drawList[0];
  assert.equal(entry.resource, 's/RCF5');
  assert.equal(entry.imageGroup, 's/RMF5');
  assert.deepEqual(entry.parts.map((p) => ({ image: p.image, x: p.x, y: p.y })), [
    { image: 0, x: 31, y: 10 },
  ]);
  assert.deepEqual([MINIMAP_ORIGIN.x + 31, MINIMAP_ORIGIN.y + 10], [151, 210]);
  const marker = plan.currentRoomDraw.parts.find((p) => p.image === 7);
  assert.deepEqual([MINIMAP_ORIGIN.x + marker.x, MINIMAP_ORIGIN.y + marker.y], [161, 228]);
  assert.equal(plan.currentRoomDraw.direction, 2);
  assert.equal(plan.currentRoomDraw.sequence, 0);
});

test('map 1 appears only after lawful entry, marker included', () => {
  const before = model(1, bytesWith(50));
  assert.ok(!before.visitedSequenceIds.includes(1));
  assert.ok(!before.drawList.some((e) => e.sequence === 1));
  const after = model(1, bytesWith(50, 51));
  assert.deepEqual([...after.visitedSequenceIds], [0, 1]);
  const room1 = after.drawList.find((e) => e.sequence === 1);
  assert.deepEqual(room1.parts.map((p) => ({ image: p.image, x: p.x, y: p.y })), [
    { image: 1, x: 19, y: -43 },
  ]);
  assert.deepEqual([MINIMAP_ORIGIN.x + 19, MINIMAP_ORIGIN.y - 43], [139, 157]);
  const marker = after.currentRoomDraw.parts.find((p) => p.image === 7);
  assert.deepEqual([MINIMAP_ORIGIN.x + marker.x, MINIMAP_ORIGIN.y + marker.y], [159, 171]);
  // Map 0 stays revealed alongside map 1.
  assert.ok(after.drawList.some((e) => e.sequence === 0));
});

test('note skin uses the extracted 73 parts at the minimap origin', () => {
  const plan = model(0, bytesWith(50));
  assert.equal(plan.note.resource, 's/RCNO');
  assert.equal(plan.note.imageGroup, 's/RMNO');
  assert.equal(plan.note.sequence, 1);
  assert.equal(plan.note.frame, 0);
  assert.equal(plan.note.direction, 1);
  assert.deepEqual([plan.note.x, plan.note.y], [120, 200]);
  assert.equal(plan.note.parts.length, 73);
});

// ---- connector bits and opcode-57-style reveal/hide ----

test('connector sequence bit reveals beyond the ordinary room count', () => {
  // Floor 3 holds 9 ordinary rooms (maps 15..23) but 10 sequences.
  const hidden = model(15, bytesWith(30));
  assert.ok(!hidden.visitedSequenceIds.includes(9));
  const revealed = model(15, bytesWith(30, 39));
  assert.ok(revealed.visitedSequenceIds.includes(9));
  const connector = revealed.drawList.find((e) => e.sequence === 9);
  assert.equal(connector.direction, 1);
  assert.equal(connector.frame, 0);
  // Clearing the bit hides it again (explicit opcode-57 off path).
  const cleared = model(15, bytesWith(30));
  assert.ok(!cleared.drawList.some((e) => e.sequence === 9));
});

test('visited rooms persist across floor changes', () => {
  const floor5 = model(0, bytesWith(50, 40));
  const floor4 = model(7, bytesWith(50, 40));
  assert.deepEqual([...floor5.visitedSequenceIds], [0]);
  assert.deepEqual([...floor4.visitedSequenceIds], [0]);
});

test('visited rooms draw dir 1 while the current room draws dir 2', () => {
  const plan = model(1, bytesWith(50, 51));
  assert.ok(plan.drawList.length > 0);
  for (const entry of plan.drawList) assert.equal(entry.direction, 1);
  assert.equal(plan.currentRoomDraw.direction, 2);
  assert.equal(plan.currentRoomDraw.sequence, 1);
});

// ---- purity / isolation ----

test('model never writes visitation bits and ignores inversion state', () => {
  const bytes = bytesWith(50);
  const snapshot = [...bytes];
  const plan = model(0, bytes);
  assert.deepEqual(bytes, snapshot);
  assert.ok(!('invertCount' in plan));
  assert.ok(!('mapInverted' in plan));
  assert.ok(!('background' in plan));
  assert.equal(readMinimapBit(bytes, 50), 1);
  assert.equal(readMinimapBit(bytes, 51), 0);
});

test('model inputs stay structurally untouched', () => {
  const bytes = bytesWith(50, 51);
  const before = JSON.stringify(bytes);
  model(1, bytes);
  assert.equal(JSON.stringify(bytes), before);
  assert.throws(() => buildMinimapModel({
    mapId: 0, mapsById, minimapBytes: bytesWith(50), spriteDefinitions, manifest: null,
  }), /manifest/);
});

// ---- renderer overlay (seeded, not route proof) ----

function stubContext(log) {
  return {
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    drawImage(source, x, y) { log.draws.push({ tag: source && source.tag, x, y }); },
    fillRect(x, y, w, h) {
      log.fills.push({ style: this.fillStyle, alpha: this.globalAlpha, rect: [x, y, w, h] });
    },
    fillText() {},
    strokeRect() {},
    fillStyle: '#000',
    globalAlpha: 1,
  };
}

function stubFont(log) {
  return {
    measureLine(text) { return { width: text.length * 7, items: [] }; },
    drawLine(ctx, text, x, y, options) { log.texts.push({ text, x, y, color: options && options.color }); },
  };
}

class StubRenderer extends Renderer {
  constructor(log) {
    super({ width: 0, height: 0, getContext: () => stubContext(log) });
    this.log = log;
  }

  loadImage(url, format) {
    this.log.loads.push(url);
    return Promise.resolve({ tag: url, width: 10, height: 10, format });
  }
}

test('overlay paints dimmer, then note, rooms, current room, then titles', async () => {
  const log = { draws: [], fills: [], texts: [], loads: [] };
  const renderer = new StubRenderer(log);
  renderer.setFont(stubFont(log));
  const plan = model(1, bytesWith(50, 51));
  const status = await renderer.renderMinimapOverlay(plan);
  assert.equal(status, 'painted');
  assert.deepEqual(log.fills[0], {
    style: '#000',
    alpha: MINIMAP_DIMMER_ALPHA,
    rect: [0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT],
  });
  assert.equal(MINIMAP_DIMMER_ALPHA, 200 / 255);
  // Note (73 parts) paints before room shapes; the current-room dir-2
  // marker lands last among sprite draws.
  const noteDraws = 73;
  assert.equal(log.draws.length, noteDraws + 1 + 1 + 2);
  assert.deepEqual([log.draws[0].x, log.draws[0].y], [120 - 45, 200 - 99]);
  assert.deepEqual([log.draws[noteDraws].x, log.draws[noteDraws].y], [151, 210]);
  assert.deepEqual(log.draws.at(-1), { tag: log.draws.at(-1).tag, x: 159, y: 171 });
  // Re-baselined for the native anchored width 1+Σ (HF_GetWidth2 0x470f4):
  // these titles are anchor-2 right (x-width), so the stub-font pens land
  // 1px left of the old from-zero measure.
  assert.deepEqual(log.texts, [
    { text: '5층', x: 120 - ('5층'.length * 7 + 1), y: 124, color: '#000' },
    { text: '사무실', x: 190 - ('사무실'.length * 7 + 1), y: 124, color: '#000' },
  ]);
});

test('titles are exact: floor ends at (120,124), room at (190,124), anchor 2 right', () => {
  const plan = model(0, bytesWith(50));
  assert.deepEqual(plan.titles, [
    { slot: 0, x: 120, y: 124, anchor: 2, color: '#000', align: 'right', text: '5층' },
    { slot: 1, x: 190, y: 124, anchor: 2, color: '#000', align: 'right', text: '시작의 관' },
  ]);
});

test('overlay for unavailable maps paints nothing', async () => {
  const log = { draws: [], fills: [], texts: [], loads: [] };
  const renderer = new StubRenderer(log);
  renderer.setFont(stubFont(log));
  const status = await renderer.renderMinimapOverlay(model(105, bytesWith()));
  assert.equal(status, 'unavailable');
  assert.deepEqual(log.fills, []);
  assert.deepEqual(log.draws, []);
  assert.deepEqual(log.loads, []);
});

test('overlay never marks visited bits or touches inversion state', async () => {
  const log = { draws: [], fills: [], texts: [], loads: [] };
  const renderer = new StubRenderer(log);
  renderer.setFont(stubFont(log));
  const bytes = bytesWith(50);
  const before = [...bytes];
  await renderer.renderMinimapOverlay(model(0, bytes));
  assert.deepEqual(bytes, before);
  assert.equal(renderer.bgDerived.size, 0);
});

test('stale overlay aborts before touching shared context', async () => {
  const log = { draws: [], fills: [], texts: [], loads: [] };
  let release;
  const gate = new Promise((done) => { release = done; });
  class GatedRenderer extends StubRenderer {
    loadImage(url, format) {
      this.log.loads.push(url);
      // Gate only the very first asset fetch: the first overlay stalls,
      // the second overlay resolves everything immediately and paints,
      // the first then resumes stale.
      if (this.log.loads.length === 1) return gate.then(() => ({ tag: url, width: 1, height: 1, format }));
      return Promise.resolve({ tag: url, width: 10, height: 10, format });
    }
  }
  const renderer = new GatedRenderer(log);
  renderer.setFont(stubFont(log));
  const first = model(0, bytesWith(50));
  const second = model(0, bytesWith(50));
  const pending = renderer.renderMinimapOverlay(first);
  const secondTask = renderer.renderMinimapOverlay(second);
  release();
  assert.equal(await pending, 'stale');
  assert.equal(await secondTask, 'painted');
  assert.equal(log.fills.length, 1);
});
