/** GAME-PACK 2 (RoP2) ACQUIRE-ONCE: a picked-up item hotspot dies with its sprite.
 *
 * Native ground (`libroomofprey2.arm32`): the pickup does NOT write an
 * acquired switch — `EventMgr_increaseItem @0x3afec` (the op31 arm) is
 * insert + stopSkip + popup + sfx, and `Item_insertItem @0x56eb4` /
 * `Item_getItem @0x56f04` are a plain store / load. The consume is the
 * `op33[3,idx,action,0]` inside the SAME function chunk:
 * `Objects_setMotion @0x6d2b4` kind-3 branch `@0x6d2d8` stores the action
 * byte to the object descriptor `[0x17]`, and the tap resolver
 * (`Cursor_checkObject @0x306fc` ani phase via `Objects_getEvtObjCol
 * @0x6d3f8` + `SP_getColX/Y/W/H @0x719e0`) hit-tests
 * `collision[action]` — the data authors leave the post-pickup action's
 * box empty (`colX -1`, e.g. room-0 `sno/SPR_NO_01` action 1), so the
 * second tap misses and `checkAndDoEvent` never runs again.
 *
 * The port dropped that write (op33 reduced to a bare `objScript` effect)
 * and pinned every placed sprite at `collision[0]`, so the hotspot stayed
 * live across separate deliberate taps and each re-tap re-ran the
 * unguarded condition chunk into another `op31` insert (bag `[0,0]`).
 * These tests pin the fix at both seams: the VM records the kind-3 action
 * in `game.spriteMotions` (RAM: cleared by `enterMap`, loader default 0),
 * and the host hit-test resolves `collision[liveAction]`.
 *
 * Real first-room data throughout (scene 0 sprite 1 -> item 0, sprite 2 ->
 * item 1); no `tests/headless` imports.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import {
  cursorInitRoP2,
  resolveWorldTapRoP2,
  rop2MapViewRect,
  worldToScreenRoP2,
} from '../src/game/rop2/cursor2.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { createRoP2AcquisitionAdapter } from '../src/ui/rop2/host/acquisition.js';
import { driveRoP2MovieSkip } from '../src/ui/rop2/host/skip.js';

const root = new URL('..', import.meta.url);
const firstExisting = (cands) => {
  for (const rel of cands) {
    const abs = fileURLToPath(new URL(rel, root));
    if (fs.existsSync(abs)) return abs;
  }
  throw new Error(`acquire-once: stage the pack first (missing ${cands.join(' / ')})`);
};
const MAPS_FILE = firstExisting(['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']);
const SPRITES_FILE = firstExisting(['public/assets2/sprites.json', '.analysis/rop2/assets/sprites.json']);
const MANIFEST_FILE = firstExisting(['public/assets2/manifest.json', '.analysis/rop2/assets/manifest.json']);
const APP_SRC = fs.readFileSync(fileURLToPath(new URL('src/app.js', root)), 'utf8');

const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(MAPS_FILE, 'utf8')));
const spritesJson = JSON.parse(fs.readFileSync(SPRITES_FILE, 'utf8'));
const spriteByName = new Map(spritesJson.sprites.map((s) => [s.name, s]));
const manifest = JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));

function buildImageDimensions() {
  const dims = new Map();
  const byId = new Map(manifest.images.map((im) => [im.id, im]));
  for (const r of manifest.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
  }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}
const IMAGE_DIMS = buildImageDimensions();

function buildSessionMaps() {
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({
      ...scene, id: scene.sceneId,
      conditions: scene.conditions, functions: scene.functions, strings: scene.strings,
    });
  }
  return maps;
}
const SESSION_MAPS = buildSessionMaps();

function freshSession() {
  const session = new RoP2GameSession({
    maps: SESSION_MAPS, sprites: [], imageDimensions: IMAGE_DIMS, gamePack: ROP2_PACK, clearCount: 0,
  });
  if (typeof session.newGame === 'function') session.newGame();
  else session.enterMap(0);
  return session;
}

function driveToIdle(session, limit = 5000) {
  let n = 0;
  while (session.busy) {
    if (n++ > limit) throw new Error(`acquire-once drive stall: wait=${session.wait} map=${session.mapId}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick();
  }
  return session.snapshot();
}

function driveUntil(session, waits, limit = 5000) {
  let n = 0;
  while (session.busy && !waits.includes(session.wait)) {
    if (n++ > limit) throw new Error(`acquire-once drive stall: wait=${session.wait} map=${session.mapId}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick();
  }
  return session.snapshot();
}

const acquireEffects = (session, from = 0) => session.effects.slice(from).filter((e) => e.type === 'acquire');

const spriteRecordOf = (resourceId) => {
  const name = `sno/SPR_NO_${String(resourceId).padStart(2, '0')}`;
  const entry = spriteByName.get(name);
  if (!entry?.payloadHex) return null;
  const bytes = Uint8Array.from(String(entry.payloadHex).match(/../g) ?? [], (h) => Number.parseInt(h, 16));
  return parseSpriteRecord(bytes, name);
};

/** The host object list (`rop2WorldObjects` in src/app.js): placed sprites
 *  with an event id, rect resolved through the record's collision table at
 *  the VM's LIVE kind-3 action (`game.spriteMotions[i]`, loader default 0)
 *  — the exact expression the host uses. A missing collision table keeps a
 *  zero-size rect; a loaded tuple is kept VERBATIM, including colX -1
 *  (Objects_getEvtObjCol kind3 @0x6d518 / SP_getColX @0x719e0 have no
 *  sentinel test, so the original's ghost box still blocks). */
function buildWorldObjects(session) {
  const scene = scenario.byScene.get(session.mapId);
  const room = scenario.byRoom.get(scene.roomId);
  const motions = session.game.spriteMotions ?? {};
  const list = [];
  for (const [i, placed] of (room.sprites ?? []).entries()) {
    if (!Number.isInteger(placed.eventId)) continue;
    const rec = spriteRecordOf(placed.resourceId);
    const act = Number.isInteger(motions[i]) ? motions[i] : 0;
    const col = rec?.collision?.[act] ?? null;
    list.push({
      x: placed.x, y: placed.y, eventId: placed.eventId, enabled: true,
      rect: col
        ? { x: col.colX, y: col.colY, w: col.colW, h: col.colH }
        : { x: 0, y: 0, w: 0, h: 0 },
    });
  }
  return list;
}

/** One host tap verdict at a world point, through the committed pure
 *  pipeline (`resolveWorldTapRoP2`): pinned camera (what the renderer
 *  paints), fresh cursor per tap, live VM doors/zones/edgeMap. */
function tapVerdictAt(session, worldX, worldY) {
  const scene = scenario.byScene.get(session.mapId);
  const dims = IMAGE_DIMS.get(scene.imageId) ?? { w: 275, h: 206 };
  const view = rop2MapViewRect(dims.w, dims.h);
  const logical = worldToScreenRoP2(worldX, worldY, view);
  return resolveWorldTapRoP2({
    g: session.game,
    logicalX: logical.x, logicalY: logical.y,
    cursor: cursorInitRoP2(view, session.game.titleBannerStep ?? -1),
    camera: { x: view.camX, y: view.camY },
    view,
    world: {
      doors: session.game.doors ?? [],
      objects: buildWorldObjects(session),
      zones: session.game.zones ?? [],
      edgeMap: session.game.edgeMap ?? [],
    },
    cameraState: 0,
  });
}

function popupAdapter(session) {
  const published = {};
  const adapter = createRoP2AcquisitionAdapter({
    publish: (key, value) => { published[key] = value; },
    session: {
      popupState: () => session.popup,
      popupDismiss: () => session.dismissPopup(),
    },
  });
  adapter.mount();
  return { adapter, published };
}

// The first-room pickup: scene 0 sprite 1 @122,117 -> cond 1 -> func 2
// (op33[3,1,1,0] consume + op31[0] give). Sprite 2 @202,151 -> item 1.
const SPRITE_1 = { x: 122, y: 117, eventId: 1, item: 0 };
const SPRITE_2 = { x: 202, y: 151, eventId: 2, item: 1 };

test('acquire-once: the hotspot dies with the pickup — same-point re-tap misses', () => {
  const session = freshSession();
  driveToIdle(session);
  assert.deepEqual(session.game.itemSlots, []);

  const first = tapVerdictAt(session, SPRITE_1.x, SPRITE_1.y);
  assert.equal(first.type, 'hotspot');
  assert.equal(first.eventId, SPRITE_1.eventId);
  assert.equal(first.trigger, 2);

  assert.equal(session.dispatchEvent(first.trigger, first.eventId), true);
  driveToIdle(session);
  assert.deepEqual(session.game.itemSlots, [SPRITE_1.item]);
  assert.equal(acquireEffects(session).length, 1);
  // The consume write landed: sprite 1 now rests at action 1 (empty box).
  assert.equal(session.game.spriteMotions[1], 1);

  const second = tapVerdictAt(session, SPRITE_1.x, SPRITE_1.y);
  assert.equal(second.type, 'move', `re-tap must miss the consumed hotspot, got ${second.type}`);
  assert.equal(session.game.itemSlots.length, 1);
});

test('acquire-once: two different items in one room still yield two', () => {
  const session = freshSession();
  driveToIdle(session);
  for (const spot of [SPRITE_1, SPRITE_2]) {
    const verdict = tapVerdictAt(session, spot.x, spot.y);
    assert.equal(verdict.type, 'hotspot');
    assert.equal(verdict.eventId, spot.eventId);
    assert.equal(session.dispatchEvent(verdict.trigger, verdict.eventId), true);
    driveToIdle(session);
  }
  assert.deepEqual(session.game.itemSlots, [SPRITE_1.item, SPRITE_2.item]);
  assert.equal(acquireEffects(session).length, 2);
  assert.equal(session.game.spriteMotions[1], 1);
  assert.equal(session.game.spriteMotions[2], 1);
  for (const spot of [SPRITE_1, SPRITE_2]) {
    assert.equal(tapVerdictAt(session, spot.x, spot.y).type, 'move');
  }
});

for (const [label, close] of [
  ['tap', (adapter) => adapter.handlePointer(120, 200)],
  ['key', (adapter) => adapter.handleKey('OK')],
  ['dismiss', (adapter) => adapter.dismiss()],
]) {
  test(`acquire-once: popup close via ${label} yields exactly one acquire`, () => {
    const session = freshSession();
    driveToIdle(session);
    assert.equal(session.dispatchEvent(2, SPRITE_1.eventId), true);
    // Chunk f2 parks three popups in sequence (item 0, then profile 20/30
    // via op74): every one must close through the path under test, each call
    // dismissing exactly one popup and inserting nothing.
    const { adapter } = popupAdapter(session);
    let closes = 0;
    for (;;) {
      driveUntil(session, ['popup']); // stops at the next popup or at idle
      if (session.wait !== 'popup') break;
      const bagBefore = session.game.itemSlots.length;
      const verdict = close(adapter);
      assert.ok(verdict === 'dismiss' || verdict === true, `close verdict, got ${String(verdict)}`);
      closes += 1;
      assert.equal(session.game.itemSlots.length, bagBefore, 'a close must not insert');
      if (closes > 10) throw new Error('acquire-once: popup storm');
    }
    assert.equal(closes, 3, 'chunk f2 parks item + 2 profile popups');
    driveToIdle(session);
    assert.deepEqual(session.game.itemSlots, [SPRITE_1.item]);
    assert.equal(acquireEffects(session).length, 1);
    // At idle every close path is inert.
    assert.equal(adapter.handlePointer(120, 200), null);
    assert.equal(adapter.dismiss(), false);
  });
}

test('acquire-once: skip-drive yields to op54 pace, then reaches the popup without duplicating the tail', () => {
  const session = freshSession();
  driveToIdle(session);
  assert.equal(session.dispatchEvent(2, SPRITE_1.eventId), true);
  const driven = driveRoP2MovieSkip(session);
  assert.equal(session.snapshot().wait, 'screenFx', 'op54 must cancel skip and keep its native fade pace');
  assert.equal(session.skipping, false);
  assert.ok(driven.steps >= 1);
  driveUntil(session, ['popup']);
  assert.equal(session.snapshot().wait, 'popup', 'the paced fade must resume into the acquisition popup');
  const { adapter } = popupAdapter(session);
  adapter.dismiss();
  driveToIdle(session);
  assert.deepEqual(session.game.itemSlots, [SPRITE_1.item]);
  assert.equal(acquireEffects(session).length, 1);
});

test('acquire-once: motion state is RAM — loader default 0, banked motion REPLAYS on re-entry', () => {
  const session = freshSession();
  driveToIdle(session);
  assert.equal(session.game.spriteMotions[1], undefined, 'untouched sprite rests at loader action 0');
  assert.equal(session.dispatchEvent(2, SPRITE_1.eventId), true);
  driveToIdle(session);
  assert.equal(session.game.spriteMotions[1], 1);
  session.enterMap(0);
  driveToIdle(session);
  /* Move-back-means: expecting `undefined` re-invents the pre-D1 story
   * ("RoP2 never writes npcSwitches"). The native op33 kind-3 site tails
   * `b GameData_setSwitchNpc @0x4046c` (@0x3afc8) into the _switchNPC bank
   * and the entry replays it (GameData_setNpcObjectIdx @0x41d30 ←
   * Map_loadMap @0x61050 — vm.js loader rebuild): the CONSUME persists
   * across re-entry, so the dead hotspot stays dead. */
  assert.equal(session.game.spriteMotions[1], 1, 'banked motion replays at entry (D1 @0x41d30); loader default 0 only for never-written rows');
});

test('acquire-once: a parked tap cannot double-dispatch; repaints are pure', () => {
  const session = freshSession();
  driveToIdle(session);
  assert.equal(session.dispatchEvent(2, SPRITE_1.eventId), true);
  // [vm-parity] EventMgr_checkAndDoEvent @0x3f938 → checkEvent @0x3f7d4
  // `ldr r2,[r4,#0x34]; cmp r2,#0; bne @0x3f800 (mov r0,#0)`: while a script
  // runs the second dispatch is REFUSED SILENTLY (returns 0) — never a throw,
  // never a second queue.
  const queued = session.funcQueue.length;
  const wait = session.wait;
  assert.equal(session.dispatchEvent(2, SPRITE_1.eventId), false, 'the parked tap is refused (checkEvent @0x3f7dc bne)');
  assert.equal(session.funcQueue.length, queued, 'nothing re-queued');
  assert.equal(session.wait, wait, 'the running park is untouched');
  driveUntil(session, ['popup']);
  const fxLen = session.effects.length;
  const bag = [...session.game.itemSlots];
  session.snapshot();
  session.snapshot();
  session.snapshot();
  assert.equal(session.effects.length, fxLen, 'snapshot() must not advance the tail');
  assert.deepEqual(session.game.itemSlots, bag);
  driveToIdle(session);
  assert.equal(acquireEffects(session).length, 1);
});

test('acquire-once: src/app.js resolves hotspot rects through the live action', () => {
  const start = APP_SRC.indexOf('function rop2WorldObjects');
  assert.ok(start !== -1, 'rop2WorldObjects exists in src/app.js');
  const end = APP_SRC.indexOf('function rop2WorldData', start);
  assert.ok(end !== -1 && end > start);
  const body = APP_SRC.slice(start, end);
  assert.ok(body.includes('spriteMotions'), 'the host must read the VM motion state');
  assert.ok(!body.includes('collision?.[0]'), 'the host must not pin collision action 0');
});
