/** Original room-cursor display: APK-evidence expectations + plan/renderer seams.
 *
 * Independent expected data (NOT self-generated):
 * - foot hover (`c/_SPR_C_1` seq 0 / frame 0 / direction 1): two parts
 *   child 0 (10x10, `ad40e8…`) at (-5,0) + child 1 (7x11, `71f605…`) at
 *   (+2,-4); collision bytes `fcfc0d0d` = (x-4,y-4,14,14). Source:
 *   `.analysis/opencode/references/native-footcursor-assets.json`
 *   (foot image record 4 / sprite record 7) cross-checked against live
 *   `public/assets/sprites.json` + `public/assets/manifest.json` below.
 * - examine hover (`c/_SPR_C_0` seq 0 / frame 0 / direction 1): child 0
 *   (14x14, `57eb6a…`) at (-4,-4), same collision bytes.
 * - edge bands/priority/signed gates: 15px inclusive bands, priority
 *   3,4,1,2, signed gate > 0 (0/-1/128..255 disable, 127 enables) —
 *   `Cursor_CheckMapEdge` 0x3089c, reusing the stable `eligibleRoomEdge`.
 * - door predicate: edge wins without scanning; open sentinel-image
 *   doors (imageIndex -1, state != 0) hit with the current-cursor 14x14
 *   rect under inclusive overlap; closed doors stay non-foot.
 * - origin: exactly one world->screen transform of the world cursor.
 * - item-use: selected `useData[0]` icon (`p/RMI[type]`) at anchor 8;
 *   the tuple survives foot display and restores afterwards.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  CURSOR_IMAGES_EXAMINE,
  CURSOR_IMAGES_FOOT,
  CURSOR_ITEM_ICON_ANCHOR,
  CURSOR_ITEM_ICON_GROUP,
  CURSOR_SPRITE_EXAMINE,
  CURSOR_SPRITE_FOOT,
  cursorCollisionRect,
  cursorSpriteParts,
  describeCursor,
  rectsOverlapInclusive,
  resolveCursorMode,
} from '../src/render/native-cursor.js';
import { resolveSceneLayout } from '../src/game/player-actions.js';
import { viewportGeometry, worldToScreen } from '../src/render/viewport.js';
import { Renderer } from '../src/render/renderer.js';

const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const spriteDefs = new Map(spritesJson.sprites.map((record) => [record.name, record]));
const imageById = new Map(manifest.images.map((image) => [image.id, image]));
const recordByName = new Map(manifest.records.map((record) => [record.name, record]));

// ---- APK-identity: decoded two-part foot vs live extraction ----

test('foot hover identity: two parts, offsets, dims, collision (APK evidence)', () => {
  const def = spriteDefs.get(CURSOR_SPRITE_FOOT);
  assert.ok(def, 'live sprites.json carries c/_SPR_C_1');
  const dir = def.parsed.sequences[0].frames[0].directions[0];
  assert.deepEqual(
    dir.parts.map((p) => ({ image: p.image, x: p.x, y: p.y })),
    [{ image: 0, x: -5, y: 0 }, { image: 1, x: 2, y: -4 }],
  );
  const children = recordByName.get(CURSOR_IMAGES_FOOT).imageIds.map((id) => imageById.get(id));
  assert.equal(children[0].width, 10);
  assert.equal(children[0].height, 10);
  assert.ok(children[0].id.startsWith('ad40e8de37613d2c'));
  assert.equal(children[1].width, 7);
  assert.equal(children[1].height, 11);
  assert.ok(children[1].id.startsWith('71f605a6ac11422e'));
  assert.equal(dir.collisionA.hex, 'fcfc0d0d');
  assert.deepEqual(
    { x: dir.collisionA.x, y: dir.collisionA.y, width: dir.collisionA.width, height: dir.collisionA.height },
    { x: -4, y: -4, width: 14, height: 14 },
  );
  // Plan resolves the same original parts through the shared helper.
  assert.deepEqual(
    cursorSpriteParts('foot', spriteDefs).map((p) => ({ image: p.image, x: p.x, y: p.y })),
    [{ image: 0, x: -5, y: 0 }, { image: 1, x: 2, y: -4 }],
  );
});

test('examine hover identity: one 14x14 part at (-4,-4) (APK evidence)', () => {
  const def = spriteDefs.get(CURSOR_SPRITE_EXAMINE);
  assert.ok(def, 'live sprites.json carries c/_SPR_C_0');
  const dir = def.parsed.sequences[0].frames[0].directions[0];
  assert.deepEqual(
    dir.parts.map((p) => ({ image: p.image, x: p.x, y: p.y })),
    [{ image: 0, x: -4, y: -4 }],
  );
  const first = imageById.get(recordByName.get(CURSOR_IMAGES_EXAMINE).imageIds[0]);
  assert.equal(first.width, 14);
  assert.equal(first.height, 14);
  assert.ok(first.id.startsWith('57eb6a1d2934206a'));
  assert.deepEqual(
    cursorSpriteParts('examine', spriteDefs).map((p) => ({ image: p.image, x: p.x, y: p.y })),
    [{ image: 0, x: -4, y: -4 }],
  );
});

// ---- plan fixtures over the stable edge/root helpers ----

function synthSnap({
  cursor = { x: 100, y: 100, type: 0, visible: true },
  edgeMap = [-1, -1, -1, -1],
  dims = { w: 206, h: 206 },
  doors = [],
  useData = [-1, -1, -1],
} = {}) {
  return {
    error: null, wait: null, queue: [],
    cursor: cursor === null ? null : { ...cursor },
    viewport: { dims: { ...dims } },
    edgeMap: [...edgeMap],
    doors: doors.map((d) => ({ ...d })),
    useData: [...useData],
  };
}

function doorLayout(doors) {
  return {
    doors: doors.map((door, index) => ({
      index,
      x: door.x, y: door.y, w: door.w, h: door.h,
      state: door.state, eventId: door.eventId ?? 7,
    })),
    zones: [],
    sprites: [],
  };
}

const OPEN_DOOR = { x: 105, y: 105, w: 20, h: 20, state: 1, eventId: 7, imageIndex: -1 };

test('cursor collision rect is (x-4,y-4,14,14) with inclusive overlap', () => {
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }), { x: 96, y: 96, w: 14, h: 14 });
  const cursorRect = cursorCollisionRect({ x: 100, y: 100 });
  assert.equal(rectsOverlapInclusive(cursorRect, { x: 105, y: 105, w: 20, h: 20 }), true);
  // Touching the inclusive far corner (110) still overlaps; 111 does not.
  assert.equal(rectsOverlapInclusive(cursorRect, { x: 110, y: 96, w: 5, h: 5 }), true);
  assert.equal(rectsOverlapInclusive(cursorRect, { x: 111, y: 96, w: 5, h: 5 }), false);
  assert.equal(rectsOverlapInclusive(cursorRect, { x: 0, y: 0, w: 0, h: 5 }), false);
});

test('all signed edge bands select foot; one pixel outside restores examine', () => {
  const dims = { w: 206, h: 206 };
  const cases = [
    [{ x: 15, y: 100 }, [-1, -1, 13, -1], 3],
    [{ x: 191, y: 100 }, [-1, -1, -1, 14], 4],
    [{ x: 100, y: 15 }, [11, -1, -1, -1], 1],
    [{ x: 100, y: 191 }, [-1, 12, -1, -1], 2],
  ];
  for (const [cursor, edgeMap, edge] of cases) {
    const snap = synthSnap({ cursor: { ...cursor, type: 0, visible: true }, edgeMap, dims });
    assert.deepEqual(resolveCursorMode(snap, doorLayout([])), { mode: 'foot', edge, doorIndex: null });
  }
  const outside = [
    [{ x: 16, y: 100 }, [-1, -1, 13, -1]],
    [{ x: 190, y: 100 }, [-1, -1, -1, 14]],
    [{ x: 100, y: 16 }, [11, -1, -1, -1]],
    [{ x: 100, y: 190 }, [-1, 12, -1, -1]],
  ];
  for (const [cursor, edgeMap] of outside) {
    const snap = synthSnap({ cursor: { ...cursor, type: 0, visible: true }, edgeMap, dims });
    assert.deepEqual(resolveCursorMode(snap, doorLayout([])), { mode: 'examine', edge: 0, doorIndex: null });
  }
});

test('corner priority is horizontal-first (3,4,1,2); disabled gates never show foot', () => {
  const all = [11, 12, 13, 14];
  assert.deepEqual(
    resolveCursorMode(synthSnap({ cursor: { x: 15, y: 15, type: 0, visible: true }, edgeMap: all }), doorLayout([])),
    { mode: 'foot', edge: 3, doorIndex: null },
  );
  assert.deepEqual(
    resolveCursorMode(synthSnap({ cursor: { x: 191, y: 191, type: 0, visible: true }, edgeMap: all }), doorLayout([])),
    { mode: 'foot', edge: 4, doorIndex: null },
  );
  for (const raw of [0, -1, 128, 255]) {
    const snap = synthSnap({ cursor: { x: 15, y: 100, type: 0, visible: true }, edgeMap: [-1, -1, raw, -1] });
    assert.deepEqual(resolveCursorMode(snap, doorLayout([])).mode, 'examine', `raw ${raw}`);
  }
  const snap127 = synthSnap({ cursor: { x: 15, y: 100, type: 0, visible: true }, edgeMap: [-1, -1, 127, -1] });
  assert.equal(resolveCursorMode(snap127, doorLayout([])).mode, 'foot');
});

test('open sentinel door shows foot on inclusive overlap; closed/non-sentinel do not', () => {
  const center = { x: 100, y: 100, type: 0, visible: true };
  const layout = doorLayout([OPEN_DOOR]);
  const foot = synthSnap({ cursor: center, doors: [OPEN_DOOR] });
  assert.deepEqual(resolveCursorMode(foot, layout), { mode: 'foot', edge: 0, doorIndex: 0 });

  const closed = { ...OPEN_DOOR, state: 0 };
  assert.deepEqual(
    resolveCursorMode(synthSnap({ cursor: center, doors: [closed] }), doorLayout([closed])).mode,
    'examine',
  );
  const foreign = { ...OPEN_DOOR, imageIndex: 5 };
  assert.deepEqual(
    resolveCursorMode(synthSnap({ cursor: center, doors: [foreign] }), doorLayout([foreign])).mode,
    'examine',
  );
  const flat = { ...OPEN_DOOR, w: 0 };
  assert.deepEqual(
    resolveCursorMode(synthSnap({ cursor: center, doors: [flat] }), doorLayout([flat])).mode,
    'examine',
  );
  // Door-first order: the first overlapping slot wins.
  const second = { x: 0, y: 0, w: 5, h: 5, state: 1, eventId: 9, imageIndex: -1 };
  const two = synthSnap({ cursor: center, doors: [OPEN_DOOR, second] });
  assert.deepEqual(resolveCursorMode(two, doorLayout([OPEN_DOOR, second])).doorIndex, 0);
});

test('edge state takes priority over an overlapping open door', () => {
  const door = { x: 0, y: 95, w: 20, h: 20, state: 1, eventId: 7, imageIndex: -1 };
  const snap = synthSnap({
    cursor: { x: 10, y: 100, type: 0, visible: true },
    edgeMap: [-1, -1, 13, -1],
    doors: [door],
  });
  assert.deepEqual(resolveCursorMode(snap, doorLayout([door])), { mode: 'foot', edge: 3, doorIndex: null });
});

test('item-use derives the real selected icon; foot keeps the tuple, leaving restores it', () => {
  const armed = synthSnap({
    cursor: { x: 100, y: 100, type: 1, visible: true },
    useData: [21, 2, 0],
  });
  const plan = describeCursor(armed, { layout: doorLayout([]), spriteDefs });
  assert.equal(plan.mode, 'item');
  assert.equal(plan.iconGroup, CURSOR_ITEM_ICON_GROUP);
  assert.equal(plan.iconIndex, 21);
  assert.equal(plan.anchor, CURSOR_ITEM_ICON_ANCHOR);
  assert.deepEqual(armed.useData, [21, 2, 0], 'plan never touches the tuple');

  const atEdge = synthSnap({
    cursor: { x: 10, y: 100, type: 1, visible: true },
    edgeMap: [-1, -1, 13, -1],
    useData: [21, 2, 0],
  });
  assert.equal(describeCursor(atEdge, { layout: doorLayout([]), spriteDefs }).mode, 'foot');
  assert.deepEqual(atEdge.useData, [21, 2, 0]);
  const restored = describeCursor(armed, { layout: doorLayout([]), spriteDefs });
  assert.equal(restored.mode, 'item');
  assert.equal(restored.iconIndex, 21);
});

test('visible false (and absent cursor) draws nothing', () => {
  assert.deepEqual(
    resolveCursorMode(synthSnap({ cursor: { x: 10, y: 100, type: 0, visible: false }, edgeMap: [-1, -1, 13, -1] }), doorLayout([])).mode,
    'hidden',
  );
  assert.deepEqual(
    describeCursor(synthSnap({ cursor: null }), { layout: doorLayout([]), spriteDefs }),
    { mode: 'hidden', edge: 0, doorIndex: null },
  );
});

test('absent/empty hover frames are safe: mode stands, parts are null', () => {
  const snap = synthSnap({ cursor: { x: 10, y: 100, type: 0, visible: true }, edgeMap: [-1, -1, 13, -1] });
  assert.equal(describeCursor(snap, { layout: doorLayout([]), spriteDefs: new Map() }).parts, null);
  const emptyDef = {
    name: CURSOR_SPRITE_FOOT,
    parsed: { sequences: [{ frameCount: 0, frames: [] }] },
  };
  assert.equal(cursorSpriteParts('foot', new Map([[CURSOR_SPRITE_FOOT, emptyDef]])), null);
  assert.equal(cursorSpriteParts('examine', new Map()), null);
});

test('screen origin is exactly one world->screen transform (nonzero map/camera)', () => {
  const geometry = viewportGeometry(300, 300, 10, 20);
  const snap = synthSnap({
    cursor: { x: 100, y: 100, type: 0, visible: true },
    dims: { w: 300, h: 300 },
  });
  const plan = describeCursor(snap, { layout: doorLayout([]), spriteDefs, geometry });
  const at = worldToScreen(100, 100, geometry);
  assert.deepEqual([plan.screenX, plan.screenY], [at.x, at.y]);
  assert.deepEqual([at.x, at.y], [100 + geometry.originX, 100 + geometry.originY]);
});

test('layout helper feeds the door predicate (scene-local overrides apply)', () => {
  const mapRecord = { sprites: [], doors: [], zones: [] };
  const snap = synthSnap({
    cursor: { x: 100, y: 100, type: 0, visible: true },
    doors: [{ x: 500, y: 500, eventId: 7, imageIndex: -1, w: 20, h: 20, state: 1 }],
  });
  snap.objPos = { '4:0': { x: 100, y: 100 } };
  snap.objShow = {};
  snap.spriteMotions = {};
  snap.zones = [];
  const layout = resolveSceneLayout(mapRecord, snap);
  assert.equal(resolveCursorMode(snap, layout).mode, 'foot');
});

// ---- first-hit order: the first overlapping sentinel door terminates the
// scan (independent oracle from `.analysis/opencode/first-hit-review.md`:
// `Cursor_CheckObject` 0x3060c -> 0x3082c -> assignment/exit; closed
// state0 keeps the underlying visual without scanning later doors).

function sentinelPair(firstState, secondState) {
  const first = { x: 100, y: 100, w: 30, h: 30, state: firstState, eventId: 7, imageIndex: -1 };
  const second = { x: 100, y: 100, w: 30, h: 30, state: secondState, eventId: 9, imageIndex: -1 };
  return { doors: [first, second], layout: doorLayout([first, second]) };
}

test('first-hit: closed-first overlapping pair keeps examine, not foot', () => {
  const { doors, layout } = sentinelPair(0, 1);
  const snap = synthSnap({ cursor: { x: 110, y: 110, type: 0, visible: true }, doors });
  assert.deepEqual(resolveCursorMode(snap, layout), { mode: 'examine', edge: 0, doorIndex: null });
});

test('first-hit: closed-first overlapping pair keeps the selected-item visual', () => {
  const { doors, layout } = sentinelPair(0, 1);
  const snap = synthSnap({
    cursor: { x: 110, y: 110, type: 1, visible: true },
    doors,
    useData: [21, 2, 0],
  });
  const plan = describeCursor(snap, { layout, spriteDefs });
  assert.equal(plan.mode, 'item');
  assert.equal(plan.iconIndex, 21);
  assert.deepEqual(snap.useData, [21, 2, 0]);
});

test('first-hit: open-first overlapping pair selects foot', () => {
  const { doors, layout } = sentinelPair(1, 0);
  const snap = synthSnap({ cursor: { x: 110, y: 110, type: 0, visible: true }, doors });
  assert.deepEqual(resolveCursorMode(snap, layout), { mode: 'foot', edge: 0, doorIndex: 0 });
});

test('first-hit: missed closed-first still lets a later open hit select foot', () => {
  const closed = { x: 0, y: 0, w: 10, h: 10, state: 0, eventId: 7, imageIndex: -1 };
  const open = { x: 100, y: 100, w: 30, h: 30, state: 1, eventId: 9, imageIndex: -1 };
  const snap = synthSnap({ cursor: { x: 110, y: 110, type: 0, visible: true }, doors: [closed, open] });
  assert.deepEqual(
    resolveCursorMode(snap, doorLayout([closed, open])),
    { mode: 'foot', edge: 0, doorIndex: 1 },
  );
});

test('first-hit: edge eligibility keeps priority over a closed-first pair', () => {
  const { doors, layout } = sentinelPair(0, 1);
  const snap = synthSnap({
    cursor: { x: 110, y: 110, type: 0, visible: true },
    edgeMap: [11, 12, 13, 14],
    dims: { w: 120, h: 125 },
    doors,
  });
  assert.deepEqual(resolveCursorMode(snap, layout), { mode: 'foot', edge: 4, doorIndex: null });
});

// ---- renderer integration: canvas content, no phantom hotspot squares ----

function stubContext(log) {
  return {
    save() { log.saves += 1; },
    restore() { log.restores += 1; },
    beginPath() {},
    rect() {},
    clip() {},
    drawImage(source, x, y) { log.draws.push(source && source.tag); log.drawXY.push([x, y]); },
    fillRect() { log.fills += 1; },
    fillText() {},
    strokeRect() { log.strokes += 1; },
    arc() {},
    fill() {},
    translate() {},
    scale() {},
    getImageData() { throw new Error('no pixels in stub'); },
    putImageData() {},
  };
}

class StubRenderer extends Renderer {
  constructor(log) {
    super({ width: 0, height: 0, getContext: () => stubContext(log) });
  }

  async loadImage(url) {
    return { tag: url, width: 10, height: 10 };
  }
}

const ref = (url) => ({ url, format: 'png' });
const mapWith = (cursor) => ({
  screen: 'map',
  background: ref('bg'),
  mapW: 100,
  mapH: 100,
  sprites: [],
  markers: [],
  cursor,
});

test('renderer paints the two-part foot at the transformed origin, no marker squares', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, strokes: 0 };
  const renderer = new StubRenderer(log);
  const geometry = await renderer.render(mapWith({
    kind: 'sprite',
    images: [ref('foot0'), ref('foot1')],
    parts: [{ image: 0, x: -5, y: 0 }, { image: 1, x: 2, y: -4 }],
    x: 50,
    y: 60,
  }));
  // 100x100 map centers at origin (70,150): parts land at (115,210),(122,206).
  assert.deepEqual([geometry.originX, geometry.originY], [70, 150]);
  assert.ok(log.draws.includes('foot0'));
  assert.ok(log.draws.includes('foot1'));
  assert.ok(log.drawXY.some(([x, y]) => x === 115 && y === 210));
  assert.ok(log.drawXY.some(([x, y]) => x === 122 && y === 206));
  assert.equal(log.strokes, 0, 'no default phantom hotspot squares');
});

test('renderer paints the selected item icon at anchor 8 (top-left)', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, strokes: 0 };
  const renderer = new StubRenderer(log);
  await renderer.render(mapWith({
    kind: 'icon', image: ref('item21'), x: 50, y: 60, anchor: 8,
  }));
  assert.ok(log.draws.includes('item21'));
  assert.ok(log.drawXY.some(([x, y]) => x === 120 && y === 210));
  assert.equal(log.strokes, 0);
});

test('renderer with no cursor paints the room without cursor art or squares', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, strokes: 0 };
  const renderer = new StubRenderer(log);
  await renderer.render(mapWith(null));
  assert.deepEqual(log.draws, ['bg']);
  assert.equal(log.strokes, 0);
  assert.equal(log.saves, log.restores);
});
