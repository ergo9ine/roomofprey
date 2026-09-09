/**
 * RoP2 S03-01 (Round 2): Objects_setMotion @0x6d2b4 kind-3 slot confusion &
 * shared resource-table cell counter.
 *
 * Native rule (libroomofprey2.arm32):
 *  - Objects_loadObject @0x6dbb4: allocates _iIDAniSpr[0 .. map.s16[0xc]-1]
 *    (stride 0x48, s16 resourceId at +0 @0x6e01c, kind-3 cell counter at +0x44)
 *    and stores the placement index i at rec.s16[8] (@0x6e1b4) and the sprite
 *    resourceId at rec.s16[4] (@0x6e114).
 *  - Objects_drawObject @0x6d6b4 (kind 3 @0x6d6f4-@0x6d874): locates the
 *    resource record by value scan of s16[entry+0] == rec.s16[4] (@0x6d728-@0x6d794),
 *    draws and advances [entry+0x44] (@0x6d7cc, @0x6d7f4, @0x6d820-@0x6d830),
 *    and reads/freezes hold at rec.u8[0x19] (@0x6d814, @0x6d85c).
 *  - Objects_setMotion @0x6d2b4 (kind 3 @0x6d2d8-@0x6d328, @0x6d37c-@0x6d388):
 *    writes hold->[rec+0x19] (@0x6d308), action->[rec+0x17] (@0x6d30c),
 *    0->[rec+0x1a] (@0x6d310), then zeroes _iIDAniSpr[rec.s16[8]].+0x44
 *    when rec.s16[8] < map.s16[0xc] (@0x6d318-@0x6d324, @0x6d37c-@0x6d384) —
 *    zeroing resource-table slot [placement index] instead of the placement's
 *    own sprite resource slot (ORIGINAL-BUG P2-S03-R2-01).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { planRoomSprites } from '../src/render/rop2/room.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { makeSoftwareCanvas, pixelAt } from './rop2-pixel-oracle.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const P2BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const P2BIN = fs.existsSync(P2BIN_PATH) ? fs.readFileSync(P2BIN_PATH) : null;
const u32 = (va) => P2BIN.readUInt32LE(va);

const MAPS_JSON = JSON.parse(fs.readFileSync(path.join(ASSETS2, 'maps.json'), 'utf8'));
const SPRITES_JSON = JSON.parse(fs.readFileSync(path.join(ASSETS2, 'sprites.json'), 'utf8'));
const MANIFEST_JSON = JSON.parse(fs.readFileSync(path.join(ASSETS2, 'manifest.json'), 'utf8'));

function makePlannerDeps() {
  const payloads = new Map(SPRITES_JSON.sprites.map((e) => [e.name, e.payloadHex]));
  const records = new Map(MANIFEST_JSON.records.map((r) => [r.name, r]));
  const images = new Map(MANIFEST_JSON.images.map((im) => [im.id, im]));
  return {
    parseDefinition: (name) => {
      const hex = payloads.get(name);
      return hex ? Uint8Array.from(Buffer.from(hex, 'hex')) : null;
    },
    containerChildren: (name) => (records.get(name)?.imageIds || []).map((id) => {
      const im = images.get(id);
      return { width: im.width, height: im.height };
    }),
  };
}

function makeRoomSession() {
  const scenario = loadRoP2Scenario(MAPS_JSON);
  const imageById = new Map(MANIFEST_JSON.images.map((im) => [im.id, im]));
  const imageDimensions = new Map();
  for (const r of MANIFEST_JSON.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const im = imageById.get((r.imageIds || [])[0]);
    if (im) imageDimensions.set(Number(m[1]), { w: im.width, h: im.height });
  }
  const maps = [];
  for (const scene of scenario.byScene.values()) maps.push({ ...scene, id: scene.sceneId });
  return new RoP2GameSession({
    maps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
}

async function makeBootHarness() {
  const dims = new Map(MANIFEST_JSON.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const rec164 = MANIFEST_JSON.records.find((r) => r.name === 'ino/IMG_NO_164');
  const child3Src = MANIFEST_JSON.images.find((i) => i.id === rec164.imageIds[3])?.src;
  const child4Src = MANIFEST_JSON.images.find((i) => i.id === rec164.imageIds[4])?.src;
  const lcd = makeSoftwareCanvas(240, 400);
  const renderer = {
    ctx: lcd.ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      const px = new Uint8ClampedArray(d.width * d.height * 4);
      const rgb = src === child3Src ? [0xf8, 0x00, 0x00]
        : src === child4Src ? [0x00, 0xfc, 0x00]
          : [0x20, 0x60, 0xa0];
      for (let k = 0; k < px.length; k += 4) {
        px[k] = rgb[0];
        px[k + 1] = rgb[1];
        px[k + 2] = rgb[2];
        px[k + 3] = 255;
      }
      return { width: d.width, height: d.height, px };
    },
  };
  lcd.ctx.beginPath = () => {};
  lcd.ctx.rect = () => {};
  lcd.ctx.fill = () => {};
  lcd.ctx.roundRect = () => {};
  lcd.ctx.fillText = () => {};
  const rawFill = lcd.ctx.fillRect.bind(lcd.ctx);
  lcd.ctx.fillRect = (...args) => {
    const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(lcd.ctx.fillStyle);
    if (m) lcd.ctx.fillStyle = `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`;
    if (!/^#[0-9a-f]{6}$|^rgb\(/i.test(lcd.ctx.fillStyle)) return;
    rawFill(...args);
  };
  const files = {
    'maps.json': MAPS_JSON,
    'sprites.json': SPRITES_JSON,
    'manifest.json': MANIFEST_JSON,
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => {
      const base = path.posix.basename(String(name).split('?')[0]);
      if (files[base]) return files[base];
      return JSON.parse(fs.readFileSync(path.join(ASSETS2, base), 'utf8'));
    },
    href: 'http://localhost/?game=2',
  });
  return { boot, lcd };
}

test('native words: Objects_setMotion @0x6d2b4, Objects_loadObject @0x6dbb4 and Objects_drawObject @0x6d6b4', { skip: !P2BIN }, () => {
  // Objects_loadObject @0x6e114/@0x6e1b4: rec.s16[4] = resourceId, rec.s16[8] = placement index.
  assert.equal(u32(0x6e114), 0xe1c530b4, 'strh r3,[r5,#4] (resource id)');
  assert.equal(u32(0x6e1b4), 0xe1c3b0b8, 'strh fp,[r3,#8] (placement index)');
  // Objects_setMotion @0x6d2b4 kind-3 arm: writes hold/action, checks map.s16[0xc] > rec.s16[8], zeroes [table + 0x48*idx + 0x44].
  assert.equal(u32(0x6d308), 0xe5c13019, 'strb r3,[r1,#0x19] (hold)');
  assert.equal(u32(0x6d30c), 0xe5c12017, 'strb r2,[r1,#0x17] (action)');
  assert.equal(u32(0x6d318), 0xe1d130f8, 'ldrsh r3,[r1,#8] (rec.s16[8] = placement index)');
  assert.equal(u32(0x6d31c), 0xe1d220fc, 'ldrsh r2,[r2,#0xc] (map.s16[0xc] = spriteResources count)');
  assert.equal(u32(0x6d320), 0xe1520003, 'cmp r2,r3');
  assert.equal(u32(0x6d324), 0xca000014, 'bgt #0x6d37c');
  assert.equal(u32(0x6d37c), 0xe3a02048, 'mov r2,#0x48');
  assert.equal(u32(0x6d380), 0xe0200392, 'mla r0,r2,r3,r0');
  assert.equal(u32(0x6d384), 0xe5c0c044, 'strb ip,[r0,#0x44] (zero table[idx].cell)');
  // Objects_drawObject @0x6d6b4 kind-3 arm: value-scans s16[entry+0] == rec.s16[4], steps [entry+0x44].
  assert.equal(u32(0x6d748), 0xe1de30f0, 'ldrsh r3,[lr] (table[0].resourceId)');
  assert.equal(u32(0x6d764), 0xe0d214f8, 'ldrsh r1,[r2],#0x48 (scan stride 0x48)');
  assert.equal(u32(0x6d7cc), 0xe1d7c4d4, 'ldrsb ip,[r7,#0x44] (read resource cell)');
  assert.equal(u32(0x6d7f4), 0xe5c70044, 'strb r0,[r7,#0x44] (store drawnCell)');
  assert.equal(u32(0x6d830), 0xe5c76044, 'strb r6,[r7,#0x44] (incremented cell)');
});

test('S03-01 host path: Scene 69 inspect(13) -> chunk 19 op33[3,0,2,0] starts SPR_NO_164 at cell 1, not 0 (Objects_setMotion @0x6d318-@0x6d384)', async () => {
  // Room 28 spriteResources = [163, 164, 165, 166, 167, 174]; sprite 0 uses
  // resource 164 (ordinal 1). During chunk 19's op10[10] pre-delay, sprite 0
  // ticks at action 0 (1-cell loop), leaving ordinal 1's counter at 1. When
  // op33[3,0,2,0] fires, Objects_setMotion zeroes ordinal 0 (resource 163,
  // sprite 5) and leaves ordinal 1 at 1, so the 8-cell play-once action 2
  // draws cells 1..7 then freezes on 7 (never cell 0). In SPR_NO_164 action 2,
  // cells 0..3 draw child 3 (red in harness) and cells 4..7 draw child 4
  // (green in harness), so the 4th post-op33 frame paints child 4 (cell 4),
  // whereas resetting the own counter painted child 3 (cell 3).
  const { boot, lcd } = await makeBootHarness();
  const s = boot.session;
  boot.enterScene(69);
  for (let n = 0; n < 500 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
    boot.advanceRoomTick();
  }
  await boot.renderRoom();

  const deps = makePlannerDeps();
  const room28 = MAPS_JSON.maps.find((r) => r.id === 28);
  boot.setRoomCursor({ sceneId: 69, x: 28, y: 38 });
  assert.equal(s.inspect(13), true, 'inspecting sprite 0 (eventId 13) queues chunk 19');

  const postOp33Pixels = [];
  for (let step = 0; step < 30 && postOp33Pixels.length < 4; step += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else s.tick(50);
    boot.advanceRoomTick();
    const r = await boot.renderRoom();
    if (s.game.objMotion?.['3:0']?.action === 2) {
      const ox = r.showBox[0] - r.camera.x;
      const oy = r.showBox[1] - r.camera.y;
      // Sprite 0 sits at world (28, 38), box [ox+12..ox+44] x [oy+11..oy+36]; sample (ox+28, oy+24) inside the flashlight circle.
      const px = pixelAt(lcd.px, 240, ox + 28, oy + 24);
      postOp33Pixels.push(px.slice(0, 3));
    }
  }
  assert.equal(postOp33Pixels.length, 4, 'chunk 19 rendered 4 frames after op33[3,0,2,0]');
  assert.deepEqual(postOp33Pixels[0], [0xf8, 0x00, 0x00], 'post-op33 frame 0 paints cell 1 (child 3)');
  assert.deepEqual(postOp33Pixels[1], [0xf8, 0x00, 0x00], 'post-op33 frame 1 paints cell 2 (child 3)');
  assert.deepEqual(postOp33Pixels[2], [0xf8, 0x00, 0x00], 'post-op33 frame 2 paints cell 3 (child 3)');
  assert.deepEqual(
    postOp33Pixels[3],
    [0x00, 0xfc, 0x00],
    'post-op33 frame 3 paints cell 4 (child 4), proving action 2 started at cell 1 rather than 0',
  );

  // Replay the exact session op33 sequence against planRoomSprites + advance/live pairs
  // (the exact pair advanceRoomTick -> renderRoom executes on each frame).
  const session2 = makeRoomSession();
  session2.enterMap(69);
  while (!(session2.wait === null && session2.funcQueue.length === 0)) {
    if (session2.wait === 'dialogue') session2.advanceDialogue();
    else session2.tick(50);
  }
  const motionStates = new Map();
  const tickAndPaint = (frameNo) => {
    planRoomSprites(room28, {
      ...deps,
      motionStates,
      advance: true,
      frameCount: frameNo,
      spriteActions: session2.game.spriteMotions ?? null,
      objectMotion: (k, i) => session2.game.objMotion?.[`${k}:${i}`] ?? null,
    });
    return planRoomSprites(room28, {
      ...deps,
      motionStates,
      advance: false,
      frameCount: frameNo,
      spriteActions: session2.game.spriteMotions ?? null,
      objectMotion: (k, i) => session2.game.objMotion?.[`${k}:${i}`] ?? null,
    });
  };

  let frameNo = 0;
  // Idle frame before inspect: action 0 (maxFrame 0) draws cell 0 and increments ordinal 1 to 1.
  const idleLive = tickAndPaint(frameNo++);
  assert.equal(idleLive.find((p) => p.key === 'sp:0:164')?.drawnCell, 0);

  assert.equal(session2.inspect(13), true);
  const drawnAfterOp33 = [];
  for (let step = 0; step < 60 && drawnAfterOp33.length < 9; step += 1) {
    if (session2.wait === 'dialogue') session2.advanceDialogue();
    else session2.tick(50);
    const livePlans = tickAndPaint(frameNo++);
    if (session2.game.objMotion?.['3:0']?.action === 2) {
      drawnAfterOp33.push(livePlans.find((p) => p.key === 'sp:0:164')?.drawnCell);
    }
  }
  assert.deepEqual(
    drawnAfterOp33,
    [1, 2, 3, 4, 5, 6, 7, 7, 7],
    'SPR_NO_164 (ordinal 1) keeps counter 1 on op33[3,0,2,0] and plays 1..7 then freezes',
  );
  assert.equal(motionStates.get('sp:0:164')?.hold, 0xff, 'hold-0 freezes placement hold at 0xff (@0x6d858)');
});

test('S03-01 victim reset & Y-order: Objects_setMotion zeroes slot [index] before Y-sorted walk even when scripted object is hidden (Room 8 / Room 28)', () => {
  // Room 28: sprite 0 is SPR_NO_164 (y=38, resource ordinal 1); sprite 1 is
  // SPR_NO_165 (y=149, resource ordinal 2).
  // Scripting sprite 1 (index=1, y=149) zeroes resource ordinal 1 (SPR_NO_164,
  // drawn EARLIER at y=38!), even if sprite 1 is hidden by op36.
  const deps = makePlannerDeps();
  const room28 = MAPS_JSON.maps.find((r) => r.id === 28);
  const session = makeRoomSession();
  session.enterMap(69);
  while (!(session.wait === null && session.funcQueue.length === 0)) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else session.tick(50);
  }
  const motionStates = new Map();
  const stepFrame = (frameNo) => planRoomSprites(room28, {
    ...deps,
    motionStates,
    advance: true,
    frameCount: frameNo,
    spriteActions: session.game.spriteMotions ?? null,
    objectMotion: (k, i) => session.game.objMotion?.[`${k}:${i}`] ?? null,
    shown: session.objShow,
  });

  const runOp = (sess, opcode, bytes) => sess.execute({ id: 0, pc: 0 }, { opcode, offset: 0, operands: Uint8Array.from(bytes) });

  // Put sprite 0 (SPR_NO_164, ordinal 1) into 6-cell looping action 3 via real op33.
  runOp(session, 33, [3, 0, 3, 1]);
  const c0 = stepFrame(0).find((p) => p.key === 'sp:0:164')?.drawnCell;
  const c1 = stepFrame(1).find((p) => p.key === 'sp:0:164')?.drawnCell;
  const c2 = stepFrame(2).find((p) => p.key === 'sp:0:164')?.drawnCell;
  assert.deepEqual([c0, c1, c2], [0, 1, 2], 'SPR_NO_164 advances 0 -> 1 -> 2 (next would be 3)');

  // Hide sprite 1 via op36[3, 1, 0], then issue op33[3, 1, 0, 1] on sprite 1 (index=1, y=149 > 38).
  // Native Objects_setMotion runs at op33 time and zeroes _iIDAniSpr[1].+0x44 (SPR_NO_164's slot!).
  runOp(session, 36, [3, 1, 0]);
  runOp(session, 33, [3, 1, 0, 1]);
  const afterVictimReset = stepFrame(3).find((p) => p.key === 'sp:0:164')?.drawnCell;
  assert.equal(afterVictimReset, 0, 'op33 on index 1 zeroes ordinal 1 (SPR_NO_164) back to cell 0 before Y=38 draw');

  // Room 8 (Scene 20 chunk 13): sprite 4 is SPR_NO_57 (ordinal 5, action 2 has 4 cells 0..3).
  const room8 = MAPS_JSON.maps.find((r) => r.id === 8);
  const session20 = makeRoomSession();
  session20.enterMap(20);
  while (!(session20.wait === null && session20.funcQueue.length === 0)) {
    if (session20.wait === 'dialogue') session20.advanceDialogue();
    else session20.tick(50);
  }
  const states8 = new Map();
  const step8 = (f) => planRoomSprites(room8, {
    ...deps,
    motionStates: states8,
    advance: true,
    frameCount: f,
    spriteActions: session20.game.spriteMotions ?? null,
    objectMotion: (k, i) => session20.game.objMotion?.[`${k}:${i}`] ?? null,
  }).find((p) => p.key === 'sp:4:57')?.drawnCell;

  // 3 frames at action 0 (leaves ordinal 5 counter at 1), then Scene 20 chunk 13's op33[3,4,2,1].
  const seq20 = [];
  seq20.push(step8(0), step8(1), step8(2));
  runOp(session20, 33, [3, 4, 2, 1]);
  for (let f = 3; f < 10; f += 1) seq20.push(step8(f));
  assert.deepEqual(
    seq20,
    [0, 0, 0, 1, 2, 3, 0, 1, 2, 3],
    'Scene 20 chunk 13: op33[3,4,2,1] zeroes ordinal 4 (SPR_NO_56), leaving SPR_NO_57 (ordinal 5) at cell 1',
  );
});

test('S03-01 Room 35: duplicate resource placements share [entry+0x44] and idx >= spriteResources.length zeroes no slot (@0x6d320-@0x6d324)', () => {
  // Room 35 has 17 placements (indices 0..16) and 16 spriteResources (ordinals 0..15);
  // placements 2 and 14 both reference SPR_NO_198 (ordinal 2).
  const deps = makePlannerDeps();
  const room35 = MAPS_JSON.maps.find((r) => r.id === 35);
  assert.equal(room35.sprites.length, 17);
  assert.equal(room35.spriteResources.length, 16);
  assert.equal(room35.sprites[2].resourceId, 198);
  assert.equal(room35.sprites[14].resourceId, 198);

  // Swap SPR_NO_198's definition in this test harness to 8-cell SPR_NO_164 action 2
  // so multi-cell sharing across the two SPR_NO_198 placements is directly observable.
  const spr164Bytes = deps.parseDefinition('sno/SPR_NO_164');
  const sharedDeps = {
    ...deps,
    parseDefinition: (name) => (name === 'sno/SPR_NO_198' ? spr164Bytes : deps.parseDefinition(name)),
    containerChildren: (name) => (name === 'ino/IMG_NO_198' ? deps.containerChildren('ino/IMG_NO_164') : deps.containerChildren(name)),
  };

  const session = makeRoomSession();
  session.enterMap(102);
  while (!(session.wait === null && session.funcQueue.length === 0)) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else session.tick(50);
  }
  const runOp = (opcode, bytes) => session.execute({ id: 0, pc: 0 }, { opcode, offset: 0, operands: Uint8Array.from(bytes) });
  runOp(33, [3, 2, 2, 1]);
  runOp(33, [3, 14, 2, 1]);

  const motionStates = new Map();
  const f0 = planRoomSprites(room35, {
    ...sharedDeps,
    motionStates,
    advance: true,
    frameCount: 0,
    spriteActions: session.game.spriteMotions ?? null,
    objectMotion: (k, i) => session.game.objMotion?.[`${k}:${i}`] ?? null,
  });
  // Placement 2 (y=26) draws cell 0 and increments shared ordinal 2 to 1;
  // Placement 14 (y=75) draws cell 1 in the SAME frame and increments ordinal 2 to 2!
  assert.equal(f0.find((p) => p.key === 'sp:2:198')?.drawnCell, 0, 'first placement of SPR_NO_198 draws cell 0');
  assert.equal(f0.find((p) => p.key === 'sp:14:198')?.drawnCell, 1, 'second placement of SPR_NO_198 shares [entry+0x44] and draws cell 1');

  // Now execute Scene 102's boundary case: op33 on index 16 (idx == spriteResources.length == 16).
  // cmp r2,r3 (16 vs 16) -> bgt #0x6d37c NOT taken: ordinal 2 stays at cell 2, and NO slot is zeroed.
  runOp(33, [3, 16, 1, 0]);
  const f1 = planRoomSprites(room35, {
    ...sharedDeps,
    motionStates,
    advance: true,
    frameCount: 1,
    spriteActions: session.game.spriteMotions ?? null,
    objectMotion: (k, i) => session.game.objMotion?.[`${k}:${i}`] ?? null,
  });
  assert.equal(f1.find((p) => p.key === 'sp:2:198')?.drawnCell, 2, 'ordinal 2 continues at cell 2 (idx=16 did not reset any slot)');
  assert.equal(f1.find((p) => p.key === 'sp:14:198')?.drawnCell, 3, 'second placement draws cell 3');
  assert.equal(motionStates.get('sp:16:233')?.hold, 0xff, 'placement 16 still received hold=0 and froze on its 1-cell action 1');
});
