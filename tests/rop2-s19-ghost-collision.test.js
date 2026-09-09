/** S19-11 — a live kind-3 sprite action whose collision tuple survived a
 *  colX=-1 cell still blocks the cursor (the original's ghost box).
 *
 *  Native: Objects_getEvtObjCol kind3 @0x6d518 dispatches through the
 *  0x6d578 table to reads of SP_getColX/Y/W/H @0x719e0-0x71a1c, which are
 *  plain signed-halfword array reads with no sentinel test. Cursor_checkObject
 *  @0x309dc..0x30a24 then treats the returned rectangle as inclusive; the
 *  -999 loader id still clears the latch and STOPS the scan, so the NPC
 *  shadows a zone behind it.
 *
 *  The port builds the ani scan list in the real `rop2WorldObjects` host
 *  function (src/app.js). This test extracts that function body and runs the
 *  committed tap pipeline (`resolveWorldTapRoP2`) over the shipped scene-9
 *  data: sprite 4 (`sno/SPR_NO_10`, x111/y183) at action 3 has the runtime
 *  tuple (colX -1, colY -69, colW 24, colH 50), i.e. world (110,114,24,50).
 *  Cursor world (103,172) hits that box, so the vent zone event 4 must not be
 *  offered. The action is set through the real VM op33 [3,4,3,1] decoded from
 *  scene9 function 10 byte 61, not a hand-written motion write.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

import { loadRoP2Scenario, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { spriteResourceNames } from '../src/render/rop2/room.js';
import {
  rop2MapViewRect, cursorInitRoP2, resolveWorldTapRoP2, worldToScreenRoP2, ROP2_EVENT_NONE,
} from '../src/game/rop2/cursor2.js';

const readJson = (rel) => JSON.parse(fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'));
const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const mapsJson = readJson('public/assets2/maps.json');
const spritesJson = readJson('public/assets2/sprites.json');
const manifestJson = readJson('public/assets2/manifest.json');
const scenario = loadRoP2Scenario(mapsJson);

const maps = [...scenario.byScene.values()].map((scene) => ({
  ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings,
}));
const imageById = new Map(manifestJson.images.map((image) => [image.id, image]));
const imageDimensions = new Map();
for (const record of manifestJson.records) {
  const match = /^mt\/IMG_M_(\d+)/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && imageById.has(first)) {
    imageDimensions.set(Number(match[1]), { w: imageById.get(first).width, h: imageById.get(first).height });
  }
}

function functionBody(source, name) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  assert.ok(found, `${name} exists in src/app.js`);
  return source.slice(found.start, found.end);
}

/** The real host scan-list builder, bound to the session under test. */
function hostWorldObjects(session) {
  const body = functionBody(appSrc, 'rop2WorldObjects');
  const build = new Function(
    'rop2', 'spriteResourceNames', 'parseSpriteRecord', 'ROP2_EVENT_NONE', 'rop2SpriteDefCache',
    `let rop2WorldAni = null;\n${body}\nreturn rop2WorldObjects;`,
  );
  return build(
    {
      session: { mapId: session.mapId, effects: session.effects ?? [], game: session.game },
      pack2: { scenario, sprites: { raw: spritesJson } },
    },
    spriteResourceNames,
    parseSpriteRecord,
    ROP2_EVENT_NONE,
    new Map(),
  )();
}

function freshSession() {
  return new RoP2GameSession({
    maps, sprites: spritesJson.sprites, imageDimensions, gamePack: ROP2_PACK, clearCount: 0,
  });
}

function settle(session, limit = 6000) {
  for (let n = 0; n < limit && session.busy; n += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

test('S19-11: scene9 NPC4 action3 keeps its native ghost collision and hides the vent zone', () => {
  const session = freshSession();
  session.enterMap(9);
  settle(session);
  assert.equal(session.wait, null, 'scene 9 settles idle');
  assert.equal(session.game.spriteMotions?.[4], undefined, 'NPC4 starts at the loader action 0');

  // Scene9 F10 byte 61: `21 03 04 03 01` = op33 kind3 index4 action3 hold1.
  const decoded = decodeRoP2Function(scenario.byScene.get(9).functions.chunks[10].hex, { mapId: 9, chunkId: 10 });
  const setMotion = decoded.find((ins) => ins.byteOffset === 61);
  assert.ok(setMotion, 'F10 byte 61 instruction exists');
  assert.equal(setMotion.opcode, 33, 'op33 Objects_setMotion');
  assert.deepEqual([...setMotion.operands], [3, 4, 3, 1], 'kind3 index4 action3 hold1');
  session.funcQueue = [{
    id: 10,
    pc: 0,
    instructions: [
      setMotion,
      { opcode: 40, offset: 66, byteOffset: 66, operands: new Uint8Array(0) }, // releaseAllFaceData: pure continue
    ],
  }];
  session.tick(50);
  assert.equal(session.game.spriteMotions[4], 3, 'the real VM wrote action 3');

  const objects = hostWorldObjects(session);
  const npc = objects[4];
  assert.deepEqual(
    { x: npc.x, y: npc.y, eventId: npc.eventId, rect: npc.rect },
    { x: 111, y: 183, eventId: -999, rect: { x: -1, y: -69, w: 24, h: 50 } },
    'host keeps the loaded tuple verbatim (no colX=-1 discard)',
  );

  const scene = scenario.byScene.get(9);
  const dims = imageDimensions.get(scene.imageId) ?? { w: 275, h: 206 };
  const view = rop2MapViewRect(dims.w, dims.h);
  const logical = worldToScreenRoP2(103, 172, view);
  const verdict = resolveWorldTapRoP2({
    g: session.game,
    logicalX: logical.x, logicalY: logical.y,
    cursor: cursorInitRoP2(view, -1),
    camera: { x: view.camX, y: view.camY },
    view,
    world: {
      doors: session.game.doors ?? [],
      objects,
      zones: session.game.zones ?? [],
      edgeMap: session.game.edgeMap ?? [],
    },
    cameraState: 0,
  });
  assert.equal(verdict.cursor.x, 103, 'the tap moved the cursor onto the ghost box');
  assert.equal(verdict.cursor.y, 172);
  assert.equal(verdict.type, 'move', 'the -999 NPC absorbs the tap: no zone event');
  assert.equal(verdict.hover?.kind ?? null, null, 'nothing latched under the ghost box');
  assert.equal(verdict.eventId ?? ROP2_EVENT_NONE, ROP2_EVENT_NONE);
  // The zone behind it is reachable only once the NPC moves off action 3.
  const objectsOff = objects.map((o, i) => (i === 4 ? { ...o, rect: { x: 0, y: 0, w: 0, h: 0 } } : o));
  const open = resolveWorldTapRoP2({
    g: session.game,
    logicalX: logical.x, logicalY: logical.y,
    cursor: cursorInitRoP2(view, -1),
    camera: { x: view.camX, y: view.camY },
    view,
    world: {
      doors: session.game.doors ?? [], objects: objectsOff,
      zones: session.game.zones ?? [], edgeMap: session.game.edgeMap ?? [],
    },
    cameraState: 0,
  });
  assert.equal(open.type, 'hotspot', 'without the NPC box the vent zone is offered');
  assert.equal(open.eventId, 4, 'the vent zone is event 4');
});
