// Consolidated unit suite (1 source file): tests/unit/rop3/rop3-room-play-built.test.js
import { ROP3_PACK } from '../../../src/game/registry.js';
import { cursorInitRoP3, resolveRoP3WorldInput, rop3MapViewRect, spriteCollisionRectRoP3, worldToScreenRoP3 } from '../../../src/packs/rop3/domain/cursor.js';
import { loadRoP3Scenario, spriteName } from '../../../src/packs/rop3/domain/scenario.js';
import { RoP3GameSession, rop3ScreenEffectFrames } from '../../../src/packs/rop3/application/vm.js';
import { parseSpriteRecord3 } from '../../../src/packs/rop3/presentation/render/sprite.js';
import { vmHash, vmSourceFiles } from '../../fixtures/lib/vm-hash.mjs';
import { MANIFEST_FILE, MAPS_FILE } from '../../fixtures/rop3-routes/chain-paths.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** GAME-PACK 3 (RoP3) ROOM PLAY BUILT — the two pack-2 live bugs fixed.
 *
 *  Pack 3's room-tap loop (tests/rop3-room-play-faithful.test.js, commit
 *  10ba3fc) found two port defects shared with pack 2:
 *    D1 a picked-up item hotspot stays clickable: the VM dropped the op39
 *       kind-3 motion write and the host pinned every sprite at collision
 *       action 0.
 *    D2 a tap during a fade/delay hits a fake idle: screen effects yielded a
 *       single frame with no finishing-frame BUSY and the host admitted taps
 *       while a wait owned the frame.
 *
 *  This suite proves both builds at the pure seams the host uses. Real scene
 *  7 (감옥 통로) sprite 4 -> cond 13 -> func 19 (op39[3,4,1,0] consume +
 *  op37[31] acquire): collision action 0 is LIVE, action 1 is the empty box
 *  `colX 32767`, so the second tap through the SAME resolver must miss.
 *
 *  Native ground (`.analysis/rop3/native/guest3.arm32`): Objects_setMotion
 *  @0x83694 kind 3 `strb r2,[record,#0x17]` @0x836ec; Objects_getEvtObjCol
 *  @0x83800 kind 3 `ldrsb r1,[record,#0x17]` @0x839c0/0x839f8/0x83a38/0x83a80;
 *  tickMovie @0x49d7c classes (b) 0x49fc4 / (h) 0x4a008 (BUSY @0x4a01c).
 *  No `tests/headless` imports.
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const SPRITES_FILE = (() => {
  for (const rel of ['public/assets3/sprites.json', '.analysis/rop3/assets/sprites.json']) {
    const abs = path.join(ROOT, rel);
    if (fs.existsSync(abs)) return abs;
  }
  throw new Error('rop3-room-play-built: stage the pack first (missing public/assets3/sprites.json)');
})();

const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(MAPS_FILE, 'utf8')));
const manifest = JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(SPRITES_FILE, 'utf8'));

function buildImageDimensions() {
  const byId = new Map((manifest.images ?? []).map((im) => [im.id, im]));
  const dims = new Map();
  for (const r of manifest.records ?? []) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name ?? '');
    if (!m) continue;
    const first = (r.imageIds ?? [])[0];
    if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
  }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}
const IMAGE_DIMS = buildImageDimensions();

function buildMaps() {
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  return maps;
}
const MAPS = buildMaps();

function freshSession() {
  return new RoP3GameSession({
    maps: MAPS, sprites: [], imageDimensions: IMAGE_DIMS, gamePack: ROP3_PACK, clearCount: 0,
  });
}

function settle(session, limit = 8000) {
  let n = 0;
  for (;;) {
    if (n++ > limit) throw new Error(`rop3-room-play-built settle stall (wait=${session.wait}, map=${session.mapId})`);
    if (session.error) throw new Error(`rop3-room-play-built VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue' && !((session.dialogue?.dwell ?? 0) > 0)) { session.advanceDialogue(); continue; } // counted boxes self-close (keyPressedInTextBox @0x48c28)
    if (session.wait === 'closeUp') { session.releaseCloseUp(); session.tick(); continue; }
    if (session.wait === 'popup') {
      // The notice OK clears the descriptor; the next EventMgr frame retires
      // the wait and resumes the script.
      if (session.popup !== null) session.dismissPopup(); else session.tick(50);
      continue;
    }
    if (session.wait === 'select') { session.respondSelect(0); continue; }
    if (session.wait === 'gameover' || session.wait === 'minigame' || session.wait === 'credits') return;
    if (session.wait === null && session.funcQueue.length === 0) return;
    session.tick(50);
  }
}

/** Enter a real scene and settle to its first idle / player-owned wait. */
function enterScene(id) {
  const s = freshSession();
  s.enterMap(id);
  settle(s);
  return s;
}

const spriteRecordCache = new Map();
function spriteRecordOf(resourceId) {
  const name = spriteName(resourceId);
  if (spriteRecordCache.has(name)) return spriteRecordCache.get(name);
  const entry = (spritesJson.sprites ?? []).find((it) => it.name === name && it.payloadHex);
  let rec = null;
  if (entry) {
    rec = parseSpriteRecord3(
      Uint8Array.from(String(entry.payloadHex).match(/../g) ?? [], (h) => Number.parseInt(h, 16)), name);
  }
  spriteRecordCache.set(name, rec);
  return rec;
}

/** The host kind-3 object list — the EXACT expression the src/app.js DIFF
 *  (rop3WorldObjects @:17729) adopts: the sprite record's collision box at
 *  the LIVE action (`session.spriteMotion(i)`, the reader over the VM's
 *  kind-3 write), defaulting to loader action 0. */
function worldObjects(session, scene) {
  return (scene.sprites ?? []).map((placed, i) => {
    const rec = spriteRecordOf(placed.resourceId);
    const action = session.spriteMotion(i);
    return {
      x: placed.x, y: placed.y, eventId: Number.isInteger(placed.eventId) ? placed.eventId : null,
      enabled: true,
      rect: spriteCollisionRectRoP3(rec?.collision, action),
    };
  });
}

/** One logical tap at a world point through the committed session resolver
 *  (`resolveRoP3WorldInput`: GameFrame_checkTouchPoint + Cursor_checkObject +
 *  Cursor_doingOkKey). Returns the verdict. */
function tapWorld(session, scene, view, worldX, worldY) {
  const screen = worldToScreenRoP3(worldX, worldY, view);
  return resolveRoP3WorldInput({
    session, logicalX: screen.x, logicalY: screen.y, view,
    objects: worldObjects(session, scene),
    cursor: cursorInitRoP3(view, session.game.titleBannerStep ?? -1),
    camera: { x: view.camX, y: view.camY },
    cameraState: 0,
  });
}

const SCENE_ID = 7;         // 감옥 통로 (room core mt/IMG_M_00)
const SPRITE_INDEX = 4;     // res 22, event 13 -> cond 13 -> func 19 (op39[3,4,1,0] + op37[31])
const ITEM_ID = 31;

function deviceViews() {
  const scene = scenario.byScene.get(SCENE_ID);
  const dims = IMAGE_DIMS.get(scene.imageId);
  const lcd320 = { x: 0, y: (480 - 310) >> 1, w: 320, h: 280 }; // Map_initVar @0x71600 DPY
  return [
    { label: '240x400', view: rop3MapViewRect(dims.w, dims.h) },
    { label: '320x480', view: rop3MapViewRect(dims.w, dims.h, lcd320) },
  ];
}

/* ================= D1: the consume — one acquire, then a miss ================= */

for (const { label, view } of deviceViews()) {
  test(`consume-once @${label}: first tap acquires, second tap through the same resolver is a move`, () => {
    const session = enterScene(SCENE_ID);
    const scene = scenario.byScene.get(SCENE_ID);
    const sprite = scene.sprites[SPRITE_INDEX];
    assert.equal(session.game.itemSlots.length, 0);

    const first = tapWorld(session, scene, view, sprite.x, sprite.y);
    assert.equal(first.type, 'hotspot', `first tap must latch the sprite hotspot, got ${first.type}`);
    assert.equal(first.eventId, 13);
    assert.deepEqual(first.verb, { name: 'dispatchEvent', args: [2, 13] });

    assert.equal(session.dispatchEvent(first.verb.args[0], first.verb.args[1]), true);
    settle(session);
    assert.deepEqual(session.game.itemSlots, [ITEM_ID], 'exactly one bag entry');
    // The op39 kind-3 write landed: the sprite now rests at action 1 (empty box).
    assert.equal(session.game.spriteMotions[SPRITE_INDEX], 1);
    assert.equal(session.spriteMotion(SPRITE_INDEX), 1);

    const second = tapWorld(session, scene, view, sprite.x, sprite.y);
    assert.equal(second.type, 'move', `consumed hotspot must miss on re-tap, got ${second.type}`);
    assert.equal(second.verb, null);
    assert.equal(session.game.itemSlots.length, 1, 'the re-tap must not re-acquire');
  });
}

test('consume: collision[0] is live while collision[1] is the empty box (the reader, not a flag)', () => {
  const rec = spriteRecordOf(scenario.byScene.get(SCENE_ID).sprites[SPRITE_INDEX].resourceId);
  assert.ok(rec.collision[0].colX !== 32767 && rec.collision[0].colW > 0, 'action 0 must be live');
  assert.equal(rec.collision[1].colX, 32767, 'action 1 must be the declared-empty box');
  assert.deepEqual(spriteCollisionRectRoP3(rec.collision, 1), { x: 0, y: 0, w: 0, h: 0 });
  assert.deepEqual(spriteCollisionRectRoP3(rec.collision, 99), { x: 0, y: 0, w: 0, h: 0 }, 'out-of-range action fails closed');
});

test('consume: enterMap re-inits the object bank (the motion RAM is cleared)', () => {
  const session = enterScene(SCENE_ID);
  const scene = scenario.byScene.get(SCENE_ID);
  const sprite = scene.sprites[SPRITE_INDEX];
  const first = tapWorld(session, scene, view240(), sprite.x, sprite.y);
  assert.equal(session.dispatchEvent(2, first.eventId), true);
  settle(session);
  assert.equal(session.spriteMotion(SPRITE_INDEX), 1);
  // A scene change rebuilds the descriptors (Objects_loadObject): the consume
  // lives in the object record, NOT in a saved bank.
  session.enterMap(1);
  settle(session);
  assert.equal(session.spriteMotion(SPRITE_INDEX), 0, 'the consumed action must not survive a scene change');
});

function view240() {
  const dims = IMAGE_DIMS.get(scenario.byScene.get(SCENE_ID).imageId);
  return rop3MapViewRect(dims.w, dims.h);
}

/* ================= D2: the fake idle — screenFx duration + BUSY ============= */

test('fade: a native N-frame fade holds screenFx for N ticks; the finishing tick is not idle', () => {
  // Map_setFadeInOUt @0x71eec stores the operand[2] frame count at map+0x70;
  // tickMovie slot 72 @0x49fc4 busy-spins while Map_isEffOn and returns BUSY
  // unconditionally after the ramp frame.
  assert.equal(rop3ScreenEffectFrames(72, [1, 0, 5]), 5, 'fade N = operand[2]');
  assert.equal(rop3ScreenEffectFrames(68, [80, 100, 5]), 5, 'toneAlpha N = operand[2]');
  assert.equal(rop3ScreenEffectFrames(79, []), 66, 'pinLight fixed 66');
  assert.equal(rop3ScreenEffectFrames(37, []), 1, 'non-screen op defaults to one frame');

  // [rop3-parity-vm] NATIVE truth (tools/rop-audit/rop3-camera-cpu.py
  // `fade`, the real onFunctions arm @0x4af20 + tickMovie @0x49fc4 under
  // unicorn): op72 [1,0,5] stays BUSY on event frames 1..6 and the script
  // resumes on frame 7. Which port wait name holds the busy frames
  // ('screenFx' vs the old one-frame 'yield' park) is not native state — the
  // pinned contract is: never idle while busy, resume on the native frame.
  const s = freshSession();
  s.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 72, operands: [1, 0, 5], offset: 0 });
  assert.notEqual(s.wait, null);
  assert.equal(s.busy, true, 'the frame is NOT idle');
  for (let i = 1; i <= 6; i += 1) {
    s.tick();
    assert.notEqual(s.wait, null, `event frame ${i} is still busy natively`);
    assert.equal(s.busy, true);
  }
  s.tick();
  assert.equal(s.wait, null, 'frame 7 resumes (native resumeFrame 7)');
});

test('tap during a fade/delay is consumed, never a move or a dispatch', () => {
  const view = rop3MapViewRect(240, 400);
  for (const wait of ['screenFx', 'delay', 'dialogue', 'select', 'popup', 'title']) {
    const s = freshSession();
    if (wait === 'screenFx') {
      s.screenFx = { kind: 72, frames: 5 };
    }
    s.wait = wait;
    const verdict = resolveRoP3WorldInput({
      session: s, logicalX: 120, logicalY: 200, view,
      objects: [], camera: { x: 0, y: 0 }, cursor: cursorInitRoP3(view, -1), cameraState: 0,
    });
    assert.equal(verdict.type, 'consume-gated', `wait=${wait} must consume the tap`);
    assert.equal(verdict.reason, 'busy');
    assert.equal(verdict.verb, null);
  }
});

test('a screen-effect op with a multi-frame duration parks until the NATIVE resume frame (op72 real execute)', () => {
  // [rop3-parity-vm] every Unicorn fade vector (onFunctions @0x4af20 +
  // tickMovie): the script resumes exactly on `resumeFrame`.
  const vec = path.join(HERE, 'fixtures', 'rop3-parity-vm', 'camera-vectors.json');
  const fades = JSON.parse(fs.readFileSync(vec, 'utf8')).fade;
  assert.ok(fades.length >= 5);
  for (const f of fades) {
    const s = freshSession();
    const ret = s._executeScreenEffect(72, f.operands);
    assert.equal(ret, f.ret, 'onFunctions returns 0 (op72 clears skip first)');
    let n = 0;
    while (s.wait !== null && n < 400) { s.tick(); n += 1; }
    assert.equal(n, f.resumeFrame, `op72 ${JSON.stringify(f.operands)} resumes on native frame ${f.resumeFrame}`);
  }
  // op64 (tickMovie class none @0x49e64): the skip epilogue's one-frame yield.
  const t = freshSession();
  t._executeScreenEffect(64, [1]);
  t.tick();
  assert.equal(t.wait, null);
});

/* ================= the pack-3 route stamp (regen evidence) ================= */

test('pack-3 routes stamp is the CURRENT VM hash (regen left every other fixture byte-identical)', () => {
  const stampPath = path.join(HERE, 'fixtures', 'rop3-routes', 'vm-stamp.json');
  const stamp = JSON.parse(fs.readFileSync(stampPath, 'utf8'));
  assert.deepEqual(stamp.files, vmSourceFiles('rop3'), 'the VM source set is unchanged');
  assert.equal(stamp.hash, vmHash('rop3'),
    'run `npm run rop3:regen` after any src/game/rop3 change (only vm-stamp.json moves)');
});
