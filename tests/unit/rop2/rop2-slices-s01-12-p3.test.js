// Consolidated unit suite (14 source files): tests/unit/rop2/rop2-slices-s01-12-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { getSwitchEvent, setSwitchEvent } from '../../../src/game/state.js';
import { createRoP2Boot, rop2DialoguePageView, rop2SceneBackdropId } from '../../../src/packs/rop2/core/boot.js';
import { getRoP2FrameSliceMs, installRoP2DefaultFrameRate, restoreRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs } from '../../../src/packs/rop2/core/cadence.js';
import { cursorHandoffRescanRoP2, cursorInitRoP2, cursorRefreshRoP2, cursorStepRoP2, hitTestRoP2, resolveWorldTapRoP2, ROP2_DIR, ROP2_EDGE_NONE, ROP2_EVENT_NONE, ROP2_TRIGGER_ENTRY, ROP2_TRIGGER_OK, rop2MapViewRect } from '../../../src/packs/rop2/core/cursor.js';
import { applyPointer, createMiniGame, disposeMiniGame, FAIL_SWITCH as ROP2_MG_FAIL_SWITCH, miniKeyProcClearsLatch, POPUP as ROP2_MG_POPUP, SLOT_ART as ROP2_MG_SLOT_ART, stepMiniGame, SUC_SWITCH as ROP2_MG_SUC_SWITCH } from '../../../src/packs/rop2/core/minigames/index.js';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/core/patches/policy.js';
import { decodeRoP2Function, loadRoP2Scenario } from '../../../src/packs/rop2/core/scenario.js';
import { getEachMapSitu } from '../../../src/packs/rop2/core/state.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { describeRoP2MinigameDraw, paintRoP2Minigame as realPaintRoP2Minigame, validateRoP2MinigameArt } from '../../../src/packs/rop2/render/minigame.js';
import { planRoomSprites, spriteResourceNames } from '../../../src/packs/rop2/render/room.js';
import { parseSpriteRecord } from '../../../src/packs/rop2/render/sprite.js';
import { rop2TextBoxWrapWidth } from '../../../src/packs/rop2/render/text.js';
import { createRoP2KeyLatch, ROP2_GF_DEFERRED_KEYS, ROP2_NOKEY as __imp_0_ROP2_NOKEY, rop2CursorMoveStep, rop2GameFrameKeyGate, rop2GameFrameKeyPressed, rop2GameFrameKeyProcTail, rop2GameFrameKeyReleased, rop2MiniGameProcessFrame, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/ui/key-latch.js';
import { ROP2_KEY, ROP2_NOKEY as __imp_2_ROP2_NOKEY, rop2KeyIntent, rop2NativeKeyForBrowserKey } from '../../../src/packs/rop2/ui/keys.js';
import { saveFlowGate, saveFlowSelect } from '../../../src/packs/rop2/ui/secondary.js';
import { isPointInRoP2Zone, ROP2_HUD_DESCRIPTOR } from '../../../src/render/native-hud.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { APP_SRC as __imp_1_APP_SRC, extractFunction, extractRoP2KeydownListener } from '../../helpers/rop2-host-test-harness.js';
import { makeSoftwareCanvas, pixelAt } from '../../helpers/rop2-pixel-oracle.mjs';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

function withStrictOriginalRoP2(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    const res = fn();
    if (res && typeof res.then === 'function') {
      return res.finally(() => setActiveRoP2PatchPolicy(null));
    }
    setActiveRoP2PatchPolicy(null);
    return res;
  } catch (err) {
    setActiveRoP2PatchPolicy(null);
    throw err;
  }
}

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop2-s03-setmotion-slot.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s03-setmotion-slot", async () => {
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


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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

test('S03-01 host path: Scene 69 inspect(13) -> chunk 19 op33[3,0,2,0] starts SPR_NO_164 at cell 1, not 0 (Objects_setMotion @0x6d318-@0x6d384)', () => withStrictOriginalRoP2(async () => {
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
}));

test('S03-01 victim reset & Y-order: Objects_setMotion zeroes slot [index] before Y-sorted walk even when scripted object is hidden (Room 8 / Room 28)', () => withStrictOriginalRoP2(() => {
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
}));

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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s04-r5-01-minigame-hud-flash-handoff.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s04-r5-01-minigame-hud-flash-handoff", async () => {
/** S04-01 — Minigame entry after an accepted room interaction must not repeat
 *  the confirming GameFrame_Render's initial HUD-strip flash frame (alpha 95).
 *
 *  Native libroomofprey2.arm32:
 *   - Cursor_doingOkKey @0x30dd4: @0x30e1c calls EventMgr_OnEventMsgOkKey
 *     (@0x3f9e8), and on non-zero return @0x30e20-@0x30e34 writes _iSpaceFrm=4
 *     (@0xa1734). Cursor_drawCursor (@0x30eb8) calls Cursor_doingOkKey at
 *     @0x31124 / @0x31170 from Map_drawMap (@0x5f6e4).
 *   - GameFrame_Render @0x45850: @0x45858 calls Map_drawMap (@0x5f0a8) and
 *     immediately @0x4585c calls GameFrame_drawUI (@0x42b0c) on the SAME
 *     confirming frame even when the cursor installed the EventMgr owner.
 *   - GameFrame_drawUI @0x42b0c: @0x42ba0-@0x42bbc and @0x42c14-@0x42c2c compute
 *     alpha = (-40 * frm - 1) & 0xff for both IMG_SPACE strips, then
 *     @0x42c80-@0x42c90 decrements a positive signed frame byte (subgt/strbgt).
 *     The confirming room frame therefore paints alpha 95 (frm 4) and stores 3.
 *   - EventMgr_Render @0x3fb08 and LoadFrame_Render @0x5b5c4 never call
 *     GameFrame_drawUI or touch _iSpaceFrm.
 *   - MiniGame_Render @0x68620: @0x686f0 calls GameFrame_drawUI (@0x42b0c), so
 *     the first minigame frame reads _iSpaceFrm=3 (alpha 135) and stores 2, and
 *     the first four minigame frames paint 135, 175, 215, 255.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}
const ELF_PATH = locatePack2Elf(ROOT);
const requiresNative = { skip: !fs.existsSync(ELF_PATH) && 'original ELF not available' };
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const assetsDir = path.join(ROOT, 'public', 'assets2');
const mapsJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'maps.json'), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'manifest.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const manifest = loadManifest(manifestJson, 'http://127.0.0.1/');
const imageMetaBySrc = new Map();
for (const img of manifest.imageById.values()) {
  imageMetaBySrc.set(img.src, img);
  const relIdx = String(img.src).indexOf('assets2/');
  if (relIdx >= 0) imageMetaBySrc.set(String(img.src).slice(relIdx), img);
}
const spaceRec = manifestJson.records.find((r) => r.name === 'i/IMG_SPACE');
const spaceImgMeta = manifestJson.images.find((i) => i.id === spaceRec.imageIds[0]);

function readElfWord(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phent = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const o = phoff + i * phent;
    if (buf.readUInt32LE(o) !== 1) continue;
    const off = buf.readUInt32LE(o + 4);
    const segVa = buf.readUInt32LE(o + 8);
    const filesz = buf.readUInt32LE(o + 16);
    if (va >= segVa && va + 4 <= segVa + filesz) {
      return buf.readUInt32LE(off + (va - segVa));
    }
  }
  throw new Error(`VA 0x${va.toString(16)} not mapped in PT_LOAD`);
}

function branchTarget(buf, va) {
  const ins = readElfWord(buf, va);
  const off24 = ins & 0x00ffffff;
  const signed = (off24 & 0x00800000) ? (off24 | ~0x00ffffff) : off24;
  return (va + 8 + (signed << 2)) >>> 0;
}

function extractDeclarations(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) {
    if (!found.has(name)) throw new Error(`missing function ${name} in src/app.js`);
  }
  return found;
}

function parseCssRgb(c) {
  let m = /^#([0-9a-f]{6})$/i.exec(c);
  if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
  m = /^#([0-9a-f]{3})$/i.exec(c);
  if (m) return [...m[1]].map((d) => parseInt(d + d, 16));
  m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);
  if (m) return [Number(m[1]) & 0xff, Number(m[2]) & 0xff, Number(m[3]) & 0xff];
  return [0, 0, 0];
}

function makeSoftwareContext(canvas) {
  const w = canvas.width;
  const h = canvas.height;
  const fb = new Uint8ClampedArray(w * h * 4);
  const stack = [];
  let tx = 0;
  let ty = 0;
  let sy = 1;
  const ctx = {
    canvas,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    imageSmoothingEnabled: false,
    save() { stack.push({ fillStyle: ctx.fillStyle, globalAlpha: ctx.globalAlpha, tx, ty, sy }); },
    restore() {
      const s = stack.pop();
      if (!s) return;
      ctx.fillStyle = s.fillStyle;
      ctx.globalAlpha = s.globalAlpha;
      tx = s.tx;
      ty = s.ty;
      sy = s.sy;
    },
    beginPath() {},
    rect() {},
    clip() {},
    translate(dx, dy) { tx += dx; ty += dy; },
    scale(_sx, dsy) { sy *= dsy; },
    rotate() {},
    arc() {},
    roundRect() {},
    fill() {},
    stroke() {},
    strokeRect() {},
    fillText() {},
    fillRect(x, y, fw, fh) {
      const [r, g, b] = parseCssRgb(ctx.fillStyle);
      const x0 = Math.max(0, Math.round(tx + x));
      const y0 = Math.max(0, Math.round(ty + y));
      const x1 = Math.min(w, x0 + Math.round(fw));
      const y1 = Math.min(h, y0 + Math.round(fh));
      for (let yy = y0; yy < y1; yy += 1) {
        for (let xx = x0; xx < x1; xx += 1) {
          fb.set([r, g, b, 255], (yy * w + xx) * 4);
        }
      }
    },
    drawImage(img, dx = 0, dy = 0) {
      if (!img?.px || !img.width || !img.height) return;
      for (let sr = 0; sr < img.height; sr += 1) {
        const dstY = sy < 0 ? Math.round(ty - 1 - (dy + sr)) : Math.round(ty + dy + sr);
        if (dstY < 0 || dstY >= h) continue;
        for (let sc = 0; sc < img.width; sc += 1) {
          const dstX = Math.round(tx + dx + sc);
          if (dstX < 0 || dstX >= w) continue;
          const si = (sr * img.width + sc) * 4;
          const di = (dstY * w + dstX) * 4;
          fb[di] = img.px[si];
          fb[di + 1] = img.px[si + 1];
          fb[di + 2] = img.px[si + 2];
          fb[di + 3] = 255;
        }
      }
    },
    getImageData(x, y, cw, ch) {
      const width = Math.max(1, cw | 0);
      const height = Math.max(1, ch | 0);
      const out = new Uint8ClampedArray(width * height * 4);
      for (let yy = 0; yy < height; yy += 1) {
        const row = y + yy;
        if (row < 0 || row >= h) continue;
        const xStart = Math.max(0, x | 0);
        const xEnd = Math.min(w, (x | 0) + width);
        if (xEnd > xStart) {
          out.set(fb.subarray((row * w + xStart) * 4, (row * w + xEnd) * 4), (yy * width + (xStart - (x | 0))) * 4);
        }
      }
      return { width, height, data: out };
    },
    putImageData(img, x, y) {
      for (let yy = 0; yy < img.height; yy += 1) {
        const row = (y | 0) + yy;
        if (row < 0 || row >= h) continue;
        const xStart = Math.max(0, x | 0);
        const xEnd = Math.min(w, (x | 0) + img.width);
        if (xEnd > xStart) {
          const srcOff = (yy * img.width + (xStart - (x | 0))) * 4;
          fb.set(img.data.subarray(srcOff, srcOff + (xEnd - xStart) * 4), (row * w + xStart) * 4);
        }
      }
    },
    createImageData(cw, ch) {
      const width = Math.max(1, cw | 0);
      const height = Math.max(1, ch | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  };
  const readRgb = (x, y) => [...fb.subarray((y * w + x) * 4, (y * w + x) * 4 + 3)];
  return { ctx, readRgb };
}

function makeSpaceStripImage(src) {
  // Non-black RGB565 pixel [90, 89, 90] (0x5acb, within the shipped IMG_SPACE palette 0x2945..0x5acb)
  const px = new Uint8ClampedArray(240 * 24 * 4);
  for (let i = 0; i < 240 * 24; i += 1) {
    px.set([90, 89, 90, 255], i * 4);
  }
  return { __src: src, width: 240, height: 24, px };
}

const EXPECTED_STRIP_RGB = Object.freeze({
  95: [24, 28, 24],
  135: [41, 44, 41],
  175: [57, 56, 57],
  215: [66, 69, 66],
  255: [90, 89, 90],
});

const flushAsync = async () => {
  for (let i = 0; i < 6; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
};

async function createScene5HudHandoffHarness({ startClock = 50000 } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const { ctx, readRgb } = makeSoftwareContext(canvas);
  const cache = new Map();
  const stripImg = makeSpaceStripImage(spaceImgMeta.src);

  const resolveDims = (src) => {
    const key = String(src);
    const direct = imageMetaBySrc.get(key);
    if (direct) return { width: direct.width, height: direct.height };
    const idx = key.indexOf('assets2/');
    if (idx >= 0) {
      const hit = imageMetaBySrc.get(key.slice(idx));
      if (hit) return { width: hit.width, height: hit.height };
    }
    return { width: 16, height: 16 };
  };

  const renderer = {
    ctx,
    cache,
    loadImage: (src) => {
      const key = String(src);
      if (cache.has(key)) return cache.get(key);
      let img;
      if (key.endsWith(spaceImgMeta.src) || key.includes(spaceImgMeta.id)) {
        img = stripImg;
      } else {
        const { width, height } = resolveDims(key);
        img = { __src: key, width, height, px: new Uint8ClampedArray(width * height * 4) };
      }
      const p = Promise.resolve(img);
      cache.set(key, p);
      return p;
    },
  };

  const roomDrawUILog = [];
  const miniHudLog = [];

  const rop2 = await createRoP2Boot({
    renderer,
    href: 'http://127.0.0.1/?game=2',
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(assetsDir, rel), 'utf8')),
  });

  const realRenderRoom = rop2.renderRoom.bind(rop2);
  rop2.renderRoom = async (opts) => {
    const out = await realRenderRoom(opts);
    if (out?.drawUI && !out.drawUI.skipped) {
      roomDrawUILog.push({
        alpha255: out.drawUI.alpha255,
        spaceFrm: out.drawUI.spaceFrm,
        topPixel: readRgb(2, 34),
        bottomPixel: readRgb(2, 365),
      });
    }
    return out;
  };

  let clock = startClock;
  const keyLatch = createRoP2KeyLatch();

  const fnNames = [
    'rop2WorldCameraState',
    'rop2BindNavToVmBlocks',
    'rop2WorldNavStale',
    'rop2PublishRoomCursor',
    'rop2PublishRoomCamera',
    'rop2ResetWorldNav',
    'rop2WorldObjects',
    'rop2WorldData',
    'rop2PublishWorldGate',
    'rop2PublishNavCursor',
    'rop2IdlePressOk',
    'rop2RunWorldOkDone',
    'rop2DrainWorldDispatch',
    'rop2DialogueKey',
    'syncRoP2DialoguePaging',
    'rop2AdvanceDialogueTap',
    'rop2EventOwnsTouch',
    'rop2EventTouchFrame',
    'rop2EventTouchFrameHead',
    'rop2PollRoomTimerAfterInput',
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'ensureRoP2MiniArt',
    'rop2MiniStep',
    'resolveRoP2Minigame',
    'paintRoP2MiniFrame',
    'rop2RepaintAfterTap',
    'rop2RepaintScheduled',
    'rop2RepaintNow',
    'rop2GameSlice',
    'syncRoP2SurfaceTransitions',
    'rop2PaintFrame',
    'rop2FrameOwnerOnce',
    'rop2Pump',
  ];
  const decls = extractDeclarations(appSrc, fnNames);

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    JSON,
    Promise,
    Uint8Array,
    Error,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer,
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    isPointInRoP2Zone,
    ROP2_EDGE_NONE,
    ROP2_TRIGGER_OK,
    ROP2_TRIGGER_ENTRY,
    ROP2_EVENT_NONE,
    rop2SceneBackdropId,
    rop2MapViewRect,
    cursorInitRoP2,
    cursorRefreshRoP2,
    cursorHandoffRescanRoP2,
    hitTestRoP2,
    spriteResourceNames,
    rop2SpriteDefCache: new Map(),
    rop2WorldAni: null,
    rop2WorldCameraPainted: null,
    rop2WorldOkLatch: null,
    rop2WorldOkPending: null,
    rop2WorldPendingDispatch: null,
    rop2WorldOkSeq: 0,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
    ROP2_MG_POPUP,
    ROP2_MG_SUC_SWITCH,
    ROP2_MG_FAIL_SWITCH,
    ROP2_MG_SLOT_ART,
    ROP2_DRAW_BACK: {},
    parseSpriteRecord,
    getSwitchEvent,
    rop2DialoguePageView,
    rop2TextBoxWrapWidth,
    createMiniGame,
    stepMiniGame,
    disposeMiniGame,
    applyPointer,
    miniKeyProcClearsLatch,
    describeRoP2MinigameDraw,
    validateRoP2MinigameArt,
    paintRoP2Minigame: (paintCtx, plan, art) => {
      const audit = realPaintRoP2Minigame(paintCtx, plan, art);
      const hud = plan.draws.find((d) => d.op === 'hud');
      miniHudLog.push({
        slice: sandbox.rop2Mini?.slices ?? 0,
        iconsAlpha: hud && !hud.skipped ? hud.icons.map((i) => i.alpha255) : [],
        topPixel: readRgb(2, 34),
        bottomPixel: readRgb(2, 365),
      });
      return audit;
    },
    rop2KeyLatch: keyLatch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2MiniGameProcessFrame,
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    requestAnimationFrame: () => {},
    rop2Session: {
      minigameCreateCtx: (slot) => rop2.session.minigameCreateCtx(slot),
      minigameResolve: (pack) => rop2.session.resolveMinigame(pack),
      minigameAdvanceClock: (deltaMs, tailClock) => rop2.session.advanceGameClock(deltaMs, 1, tailClock),
    },
    rop2VmFn: (name) => rop2.session[name],
    rop2HostArt: { font: null },
    ensureRoP2HostArt: async () => ({ font: null }),
    rop2TimerArt: null,
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2Mini: null,
    rop2MiniMounting: false,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2PrevWait: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2PlaytimePaused: false,
    rop2GameplayResumeAt: 0,
    rop2FrameBusy: false,
    rop2MenuAnimPending: false,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2WorldOkDue: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2MenuLoading: null,
    rop2OptOverlay: null,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2RepaintChain: Promise.resolve(),
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2QmPublish: () => {},
    rop2CollectionHub: { status: () => ({ mounted: false }), tick: () => {} },
    rop2Host: {
      audio: { handle: () => {} },
      title: { tick: () => {}, paint: () => {}, paintMenuFrameBack: () => false },
      select: { tick: () => {}, paint: () => {}, invalidate: () => {}, handlePointer: () => 'none' },
      acquisition: {
        tick: () => {},
        paint: () => {},
        handlePointer: () => {
          rop2.session.dismissPopup();
          return 'dismiss';
        },
      },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
    paintRoP2Overlays: () => {},
    paintRoP2RoomTimerHud: () => {},
    publishRoP2BandAudit: () => {},
    rop2MovieSkipArm: async () => 'start-skip',
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    drainRoP2Audio: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    abortRoP2Minigame: () => false,
    rop2Status: () => {},
    rop2PublishWaitState: (snap) => {
      canvas.dataset.rop2State = snap?.wait ? `wait:${snap.wait}` : 'idle';
    },
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext(fnNames.map((n) => decls.get(n)).join('\n\n'), sandbox);

  return {
    rop2,
    sandbox,
    keyLatch,
    roomDrawUILog,
    miniHudLog,
    pumpAt: async (ms) => {
      clock = ms;
      sandbox.rop2Pump();
      await flushAsync();
      await sandbox.rop2RepaintChain;
      await flushAsync();
    },
  };
}

test('S04-01 ELF words: Cursor_doingOkKey @0x30dd4, GameFrame_Render @0x45850, GameFrame_drawUI @0x42b0c, MiniGame_Render @0x68620', requiresNative, () => {
  const BIN = fs.readFileSync(ELF_PATH);
  // Cursor_drawCursor @0x30eb8 calls Cursor_doingOkKey @0x30dd4 at 0x31124 and 0x31170
  assert.equal(branchTarget(BIN, 0x31124), 0x30dd4, '0x31124: bl Cursor_doingOkKey');
  assert.equal(branchTarget(BIN, 0x31170), 0x30dd4, '0x31170: bl Cursor_doingOkKey');
  // Cursor_doingOkKey @0x30dd4 writes _iSpaceFrm = 4 on accepted EventMgr_OnEventMsgOkKey (@0x3f9e8)
  assert.equal(branchTarget(BIN, 0x30e1c), 0x3f9e8, '0x30e1c: bl EventMgr_OnEventMsgOkKey');
  assert.equal(readElfWord(BIN, 0x30e20), 0xe3500000, '0x30e20: cmp r0, #0');
  assert.equal(readElfWord(BIN, 0x30e2c), 0xe3a02004, '0x30e2c: mov r2, #4');
  assert.equal(readElfWord(BIN, 0x30e34), 0xe5c32000, '0x30e34: strb r2, [r3] (_iSpaceFrm := 4)');
  // GameFrame_Render @0x45850 runs Map_drawMap @0x45858 immediately followed by GameFrame_drawUI @0x4585c
  assert.equal(branchTarget(BIN, 0x45858), 0x5f0a8, '0x45858: bl Map_drawMap');
  assert.equal(branchTarget(BIN, 0x4585c), 0x42b0c, '0x4585c: bl GameFrame_drawUI');
  // GameFrame_drawUI @0x42b0c computes (-40 * frm - 1) & 0xff and immediately decrements positive signed frm
  assert.equal(readElfWord(BIN, 0x42b84), 0xe3e02027, '0x42b84: mvn r2, #0x27 (-40)');
  assert.equal(readElfWord(BIN, 0x42ba0), 0xe5d93000, '0x42ba0: ldrb r3, [sb] (top strip read)');
  assert.equal(readElfWord(BIN, 0x42c14), 0xe5d93000, '0x42c14: ldrb r3, [sb] (bottom strip read)');
  assert.equal(readElfWord(BIN, 0x42c80), 0xe5d93000, '0x42c80: ldrb r3, [sb]');
  assert.equal(readElfWord(BIN, 0x42c8c), 0xc2433001, '0x42c8c: subgt r3, r3, #1');
  assert.equal(readElfWord(BIN, 0x42c90), 0xc5c93000, '0x42c90: strbgt r3, [sb]');
  // MiniGame_Render @0x68620 calls GameFrame_drawUI @0x42b0c at 0x686f0
  assert.equal(branchTarget(BIN, 0x686f0), 0x42b0c, '0x686f0: bl GameFrame_drawUI');
});

test('S04-01 shipped Scene 5 lock zone 8 -> keypad slot 2: room OK paints alpha 95 and minigame HUD strips run 135, 175, 215, 255', async (tCtx) => {
  tCtx.after(() => restoreRoP2DefaultFrameSliceMs());
  setRoP2FrameSliceMs(50);

  // Verify shipped Scene 5 data: zone 8 at (99,42) 14x14 -> fn 14 (pan + text 88 + op20 [2,1]), IMG_MB_01 174x206
  const scene5 = scenario.byScene.get(5);
  const chunk14 = scene5.functions.chunks.find((c) => c.id === 14);
  const fn14Ins = decodeRoP2Function(chunk14.hex, { mapId: 5, chunkId: 14 });
  assert.equal(fn14Ins[0].opcode, 2, 'fn 14 opens with camera pan');
  assert.deepEqual([...fn14Ins[0].operands], [0x67, 0x00, 0x30, 0x00, 0x02], 'pan to (103, 48) speed 2');
  assert.equal(fn14Ins[1].opcode, 43, 'fn 14 shows dialogue text 88');
  assert.equal(fn14Ins[2].opcode, 20, 'fn 14 byte 9 launches minigame');
  assert.deepEqual([...fn14Ins[2].operands], [2, 1], 'slot 2 (Digi keypad), IMG_MB_01');
  const imb01Rec = manifestJson.records.find((r) => r.name === 'imb/IMG_MB_01');
  const imb01Img = manifestJson.images.find((i) => i.id === imb01Rec.imageIds[0]);
  assert.deepEqual({ w: imb01Img.width, h: imb01Img.height }, { w: 174, h: 206 },
    'IMG_MB_01 at centre covers y 97..302 and leaves IMG_SPACE strips at y 26..49 and y 350..373 uncovered');

  const h = await createScene5HudHandoffHarness({ startClock: 50000 });
  let t = 50000;
  h.rop2.enterScene(5);
  await h.rop2.renderRoom({ gameFrame: true, ptone: false });
  h.sandbox.rop2PrevWait = h.rop2.session.wait;
  await h.pumpAt(t);

  // Drain Scene 5 opening event to idle GameFrame
  let guard = 0;
  while ((h.rop2.session.wait !== null || (h.rop2.session.funcQueue?.length ?? 0) > 0) && guard++ < 300) {
    if (h.rop2.session.wait === 'dialogue' || h.rop2.session.wait === 'popup') {
      rop2SetTouchPoint(h.keyLatch, 120, 200);
    }
    t += 50;
    await h.pumpAt(t);
  }
  assert.equal(h.rop2.session.wait, null, 'Scene 5 settled to idle');
  assert.equal(getSwitchEvent(h.rop2.session.game, 73), 0, 'switch 73 is unsolved');

  // Position ordinary inspect cursor (type 0) on lock zone 8 (99..112, 42..55) and press OK via real rop2IdlePressOk
  h.sandbox.rop2ResetWorldNav();
  h.rop2.session.setRoomCursor(105, 48);
  assert.equal(h.rop2.roomCursorVisual().type, 0, 'ordinary inspect cursor (type 0)');
  h.roomDrawUILog.length = 0;
  const pressVerdict = await h.sandbox.rop2IdlePressOk();
  assert.equal(pressVerdict, 'world:press:hotspot:key-ok:8', 'rop2IdlePressOk latches zone 8 hotspot OK');

  // Pump through cursor OK motion, confirming GameFrame_Render (rop2RunWorldOkDone), pan, dialogue 88, and op20 [2,1]
  guard = 0;
  while (h.rop2.session.wait !== 'minigame' && guard++ < 300) {
    if (h.rop2.session.wait === 'dialogue' || h.rop2.session.wait === 'popup') {
      rop2SetTouchPoint(h.keyLatch, 120, 200);
    }
    t += 50;
    await h.pumpAt(t);
  }
  assert.equal(h.rop2.session.wait, 'minigame', 'reached keypad minigame wait without returning to idle GameFrame');
  assert.equal(h.rop2.session.pendingRequest?.slot, 2);

  // Confirming room OK frame drew alpha 95 (and no EventMgr frame drew GameFrame_drawUI afterwards)
  const confirmingDraws = h.roomDrawUILog.filter((d) => d.alpha255 === 95);
  assert.ok(confirmingDraws.length >= 1, 'confirming GameFrame_Render painted IMG_SPACE at alpha 95');
  assert.deepEqual(confirmingDraws[0].topPixel, EXPECTED_STRIP_RGB[95], 'confirming room top strip RGB565 alpha 95');
  assert.deepEqual(confirmingDraws[0].bottomPixel, EXPECTED_STRIP_RGB[95], 'confirming room bottom strip RGB565 alpha 95');
  assert.equal(h.roomDrawUILog[h.roomDrawUILog.length - 1].alpha255, 95,
    'no intervening GameFrame_drawUI ran during EventMgr pan/dialogue');
  assert.equal(h.miniHudLog.length, 0, 'minigame has not rendered before loadWhat-6 callback');

  // First minigame callback (loadWhat-6): settles room-OK decrement (4->3), paints 135, steps (3->2)
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.miniHudLog.length, 1, 'first minigame frame painted');
  assert.deepEqual(h.miniHudLog[0].iconsAlpha, [135, 135], 'first minigame frame paints alpha 135, never repeating 95');
  assert.deepEqual(h.miniHudLog[0].topPixel, EXPECTED_STRIP_RGB[135], 'minigame frame 0 visible top strip RGB565 at alpha 135');
  assert.deepEqual(h.miniHudLog[0].bottomPixel, EXPECTED_STRIP_RGB[135], 'minigame frame 0 visible bottom strip RGB565 at alpha 135');
  assert.equal(h.rop2.spaceFlashFrames(), 2, 'first minigame frame stored _iSpaceFrm = 2 after painting 3');

  // Unscheduled browser rAF repaint on the same minigame slice retains 135 without consuming another step
  h.sandbox.paintRoP2MiniFrame();
  assert.equal(h.miniHudLog.length, 2);
  assert.deepEqual(h.miniHudLog[1].iconsAlpha, [135, 135], 'same-slice repaint retains alpha 135');
  assert.equal(h.rop2.spaceFlashFrames(), 2, 'same-slice repaint does not decrement _iSpaceFrm');

  // Next three minigame frames run 175, 215, 255
  const miniSliceAlphas = [h.miniHudLog[0].iconsAlpha[0]];
  for (let i = 0; i < 3; i += 1) {
    const before = h.miniHudLog.length;
    t += 50;
    await h.pumpAt(t);
    assert.ok(h.miniHudLog.length > before, `minigame frame ${i + 1} painted`);
    const entry = h.miniHudLog[h.miniHudLog.length - 1];
    assert.equal(entry.iconsAlpha[0], entry.iconsAlpha[1]);
    miniSliceAlphas.push(entry.iconsAlpha[0]);
    assert.deepEqual(entry.topPixel, EXPECTED_STRIP_RGB[entry.iconsAlpha[0]], `minigame frame ${i + 1} top strip RGB565`);
    assert.deepEqual(entry.bottomPixel, EXPECTED_STRIP_RGB[entry.iconsAlpha[0]], `minigame frame ${i + 1} bottom strip RGB565`);
  }
  assert.deepEqual(miniSliceAlphas, [135, 175, 215, 255], 'minigame strip sequence is 135, 175, 215, 255');
  assert.equal(h.rop2.spaceFlashFrames(), 0, '_iSpaceFrm reaches 0');
  assert.equal(h.sandbox.canvas.dataset.rop2HostError, undefined);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s05-r2-chapter-pause.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s05-r2-chapter-pause", async () => {
/** Pack 2 round-2 surface S05 — the world 0/3 arms pause the chapter clock.
 *
 * NATIVE GameFrame_KeyProc @0x44d3c:
 *   '0' arm @0x44f68: `mov r0,#1; bl GameFrame_TimerPause` (@0x430c0) then
 *       GameFrame_PlaytimePause(1) @0x44f74 and QuikSave_OnMsgOpen(0)
 *       @0x44f7c.
 *   '3' arm @0x44fbc: `mov r0,#1; bl GameFrame_TimerPause` @0x44fc0 then
 *       `mov r0,#1; bl QuickMenu_OnMsgOpen` @0x44fc8.
 * GameFrame_TimerPause @0x430c0 folds the running span into elapsed and sets
 * the paused byte (@0x43100-@0x4311c). QuickMenu_OnMsgOpen @0x7090c refuses a
 * hidden or foot (type 2) cursor at @0x7092c-@0x70940 and returns at
 * @0x7096c WITHOUT resuming. GameFrame_Process @0x458b4 only runs its
 * TimerPause(0) resume at @0x45948 on the next timer callback; that resume
 * just stamps a new start time, so the first returned frame charges ~0 ms.
 *
 * This is an original bug (a refused key still consumes one frame of the
 * chapter clock and can keep postponing the alarm/expiry poll), so the port
 * reproduces it. The test drives the production rop2GameFrameKeyArm from
 * src/app.js against a real pack-2 session whose shipped scene 126 armed the
 * three-minute chapter timer.
 */


const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

async function bootPack2() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP2Boot({ renderer, fetchJson: async (name) => readJson(path.join(ASSETS, name)), href: 'http://localhost/?game=2' });
}

function settle(session, limit = 6000) {
  for (let n = 0; n < limit && !(session.wait === null && session.funcQueue.length === 0); n += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

function hostFunction(name) {
  const ast = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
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
  assert.ok(found, `${name} parses`);
  return APP_SOURCE.slice(found.start, found.end);
}

function keyArmHarness(boot) {
  const seen = [];
  const scope = {
    rop2VmFn: (name) => {
      const fn = boot.session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    rop2: { session: boot.session },
    canvas: { dataset: {} },
    rop2WorldQuikSave: () => { seen.push(['quicksave', boot.session.game.timer2.paused]); return 'quicksave:saving'; },
    rop2OpenQuickMenu: () => { seen.push(['quickmenu', boot.session.game.timer2.paused]); return 'quickmenu:refused'; },
    rop2IdleCursorReset: () => 'world:cursor-reset',
    rop2IdleSituEvent: async () => 'world:situ',
    openRoP2NativeMenu: async () => false,
    openRoP2ShortMenu: async () => 'menu',
  };
  const body = hostFunction('rop2GameFrameKeyArm');
  const arm = new Function('scope', `with (scope) { ${body} return rop2GameFrameKeyArm; }`)(scope);
  return { arm, seen };
}

test('S05-04: the 0 and 3 arms pause the chapter clock before their modal, even when the quick menu refuses', async () => {
  const boot = await bootPack2();
  const session = boot.session;
  boot.enterScene(126); // shipped room 44: entry function arms op28 3 minutes
  settle(session);
  const timer = session.game.timer2;
  assert.equal(timer.limitMs, 180000, 'the shipped scene-126 entry armed the three-minute chapter');
  assert.equal(timer.paused, false, 'the idle room runs the clock');
  const { arm, seen } = keyArmHarness(boot);

  // '3' over an open door (the scene-126 entry opened doors 0 and 2): the
  // foot cursor makes QuickMenu_OnMsgOpen refuse at 0x70940. The pause lands
  // before the call and is not undone.
  assert.equal(arm(0x33), 'quickmenu:refused', 'the menu is refused');
  assert.deepEqual(seen.at(-1), ['quickmenu', true], 'TimerPause(1) ran before QuickMenu_OnMsgOpen');
  assert.equal(timer.paused, true, 'a refused 3 still leaves this frame paused');

  // The next idle GameFrame_Process resumes the chapter (@0x45948) and only
  // polls: the resume frame charges ~0 ms.
  const elapsedBeforeResume = timer.elapsedMs;
  session.tick(50);
  assert.equal(timer.paused, false, 'the next idle frame resumes the clock');
  assert.equal(timer.elapsedMs, elapsedBeforeResume, 'the resume frame charges ~0 ms, not a whole interval');

  // '0' (QuikSave) pauses before its modal too.
  assert.equal(arm(0x30), 'quicksave:saving', 'the world quicksave opens');
  assert.deepEqual(seen.at(-1), ['quicksave', true], 'TimerPause(1) ran before QuikSave_OnMsgOpen');
  assert.equal(timer.paused, true, 'the quicksave frame stays paused');
  assert.equal(session.tick(50).timer2.paused, false, 'the next idle frame resumes the clock again');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s05-r2-cursor-visual.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s05-r2-cursor-visual", async () => {
      const ROP2_NOKEY = __imp_0_ROP2_NOKEY;
/** Pack 2 round-2 surface S05 (world cursor and input) — cursor visuals.
 *
 * S05-01: Cursor_moveX/Y always tail-call Cursor_checkMapEdge @0x30c7c then
 * Cursor_checkObject @0x306fc (moveX @0x316f4/@0x316fc, moveY @0x313a8/
 * @0x313b0). With no eligible edge checkMapEdge stores 100 in cursor[+0x1e]
 * and tail-calls Cursor_setBeforeCursor @0x30424 (@0x30d04-@0x30d18), which
 * puts the saved examine cursor back. The door arm of Cursor_checkObject
 * (@0x30ba8 image==-1 → @0x30bfc state!=0 → @0x30c08) then calls
 * Cursor_changeFootCursor @0x30108 again, which saves the restored type
 * (@0x30140), runs Cursor_setCursorMot(2,0,0) (@0x3015c: bank-1 cell 0,
 * motion 0), zeroes _iPlayMotCnt (@0x30178) and clears _isFastMotionSet
 * (@0x3017c-@0x30180). Every move that ends on an open door therefore
 * restarts the foot cursor's cell/counter even when the cursor was already
 * showing the foot cursor.
 *
 * The assertions drive the production boot cursor setter (setRoomCursor with
 * the 'refresh' verb) over the shipped pack-2 assets, including the real
 * Cursor_drawCursor cell walk (advanceRoomTick).
 */


const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** Extract a top-level host function declaration from src/app.js. */
function hostFunction(name) {
  const ast = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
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
  assert.ok(found, `${name} parses`);
  return APP_SOURCE.slice(found.start, found.end);
}

/** Execute the production rop2IdleCursorReset (and its real
 *  rop2PublishRoomCursor → boot.setRoomCursor refresh path) against a real
 *  boot. */
function idleCursorReset(boot, nav, dataset, latch = null) {
  const scope = {
    rop2WorldNavStale: () => false,
    rop2WorldNav: nav,
    rop2: {
      session: boot.session,
      roomCursorVisual: boot.roomCursorVisual,
      toggleRoomCursorType: boot.toggleRoomCursorType,
      setRoomCursorType: boot.setRoomCursorType,
      setRoomCursor: boot.setRoomCursor,
    },
    rop2KeyLatch: latch,
    cursorRefreshRoP2,
    rop2WorldData: () => ({ doors: [], objects: [], zones: [], edgeMap: [] }),
    rop2PublishNavCursor: () => {},
    rop2RepaintAfterTap: async () => {},
    canvas: { dataset },
    ROP2_EDGE_NONE,
  };
  const publishBody = hostFunction('rop2PublishRoomCursor');
  const body = hostFunction('rop2IdleCursorReset');
  return new Function('scope', `with (scope) {
    ${publishBody}
    ${body}
    return rop2IdleCursorReset;
  }`)(scope)();
}

/** Build an executor for src/app.js's GameFrame_Process first-draw rescan block. */
function makeFirstDrawHost(boot, latch) {
  const firstDrawIdx = APP_SOURCE.indexOf('if (rop2FirstDrawPending && animSnap.wait === null');
  assert.ok(firstDrawIdx > 0, 'src/app.js contains the first-draw rescan block');
  let firstDrawDepth = 0;
  let firstDrawEnd = -1;
  for (let i = firstDrawIdx; i < APP_SOURCE.length; i += 1) {
    if (APP_SOURCE[i] === '{') firstDrawDepth += 1;
    else if (APP_SOURCE[i] === '}') {
      firstDrawDepth -= 1;
      if (firstDrawDepth === 0) { firstDrawEnd = i + 1; break; }
    }
  }
  const firstDrawSrc = APP_SOURCE.slice(firstDrawIdx, firstDrawEnd).trim();
  const pubSrc = hostFunction('rop2PublishRoomCursor');
  const objSrc = hostFunction('rop2WorldObjects');
  const dataSrc = hostFunction('rop2WorldData');
  return new Function(
    'rop2', 'rop2KeyLatch', 'cursorHandoffRescanRoP2', 'ROP2_EVENT_NONE', 'spriteResourceNames', 'parseSpriteRecord',
    `
    let rop2WorldAni = null;
    const rop2SpriteDefCache = new Map();
    ${pubSrc}
    ${objSrc}
    ${dataSrc}
    return function runFirstDraw(rop2WorldNav) {
      let rop2FirstDrawPending = true;
      const animSnap = { wait: rop2.session.wait, queue: rop2.session.funcQueue };
      const eventFrameDrained = false;
      ${firstDrawSrc}
      return { rop2FirstDrawPending, rop2WorldNav };
    };
    `,
  )(boot, latch, cursorHandoffRescanRoP2, ROP2_EVENT_NONE, spriteResourceNames, parseSpriteRecord);
}

/** Execute src/app.js's production rop2IdlePressOk and handleRoP2WorldTap against boot. */
function makeWorldInputHost(boot, nav, dataset, latch) {
  const pubSrc = hostFunction('rop2PublishRoomCursor');
  const objSrc = hostFunction('rop2WorldObjects');
  const dataSrc = hostFunction('rop2WorldData');
  const pressSrc = hostFunction('rop2IdlePressOk');
  const tapSrc = hostFunction('handleRoP2WorldTap');
  const scope = {
    rop2: boot,
    rop2KeyLatch: latch,
    rop2WorldNav: nav,
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2WorldOkLatch: null,
    rop2WorldOkSeq: 0,
    rop2WorldOkPending: null,
    rop2WorldAni: null,
    rop2SpriteDefCache: new Map(),
    rop2WorldCameraState: () => 0,
    rop2PublishWorldGate: () => {},
    rop2PublishRoomCamera: () => {},
    rop2PublishNavCursor: () => {},
    rop2RepaintAfterTap: async () => {},
    rop2GameFrameKeyPressed,
    resolveWorldTapRoP2,
    hitTestRoP2,
    spriteResourceNames,
    parseSpriteRecord,
    ROP2_EDGE_NONE,
    ROP2_EVENT_NONE,
    ROP2_TRIGGER_ENTRY,
    ROP2_TRIGGER_OK,
    ROP2_NOKEY,
    ROP2_KEY,
    canvas: { dataset },
    performance,
  };
  return new Function('scope', `with (scope) {
    ${pubSrc}
    ${objSrc}
    ${dataSrc}
    ${pressSrc}
    ${tapSrc}
    return {
      pressOk: () => rop2IdlePressOk(),
      tap: (lx, ly) => handleRoP2WorldTap(lx, ly),
      pendingOk: () => rop2WorldOkPending,
    };
  }`)(scope);
}

async function bootPack2() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP2Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    href: 'http://localhost/?game=2',
    policy: STRICT_ORIGINAL_ROP2_POLICY,
  });
}

function settle(session, limit = 6000) {
  for (let n = 0; n < limit && !(session.wait === null && session.funcQueue.length === 0); n += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

test('S05-01: a move that ends on an open door restores then re-applies the foot cursor', async () => {
  const boot = await bootPack2();
  const session = boot.session;
  boot.enterScene(1);
  settle(session);
  const sceneId = session.mapId;
  assert.equal(sceneId, 1, 'scene 1 is the room under test');
  const latch = createRoP2KeyLatch();
  const doors = [{ state: 1 }]; // open door: Cursor_checkObject @0x30bfc picks the foot art

  boot.setRoomCursor({ sceneId, x: 125, y: 200, verb: 'init' });
  const enter = boot.setRoomCursor({
    sceneId, x: 125, y: 200, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 0 } }, doors, keyLatch: latch,
  });
  assert.equal(enter.visual.type, 2, 'the open door shows the foot cursor');

  // Let Cursor_drawCursor walk the bank-1 cells (half rate @0x31098): after two
  // frames the foot cell is 1 and _iPlayMotCnt is 2.
  assert.equal(boot.roomCursorShown(), true, 'idle room: the cursor is drawn');
  boot.advanceRoomTick();
  boot.advanceRoomTick();
  const walking = boot.roomCursorVisual();
  assert.deepEqual([walking.cells[1], walking.halfToggle], [1, 2], 'the foot animation advanced');

  // One more move inside the same open door: the native checkMapEdge restore
  // (@0x30d18) + checkObject foot re-apply (@0x30c08) restarts the animation.
  latch.fastMotion = true; // leave the held-move latch armed
  const moved = boot.setRoomCursor({
    sceneId, x: 126, y: 200, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 0 } }, doors, keyLatch: latch,
  });
  assert.equal(moved.visual.type, 2, 'still the foot cursor');
  assert.equal(moved.visual.cells[1], 0, 'Cursor_setCursorMot(2,0,0) @0x3015c resets the bank-1 cell');
  assert.equal(moved.visual.halfToggle, 0, '_iPlayMotCnt @0x30178 := 0');
  assert.equal(moved.visual.motion, 0, '@0x3015c motion 0');
  assert.equal(latch.fastMotion, false, '_isFastMotionSet @0x3017c-@0x30180 cleared');

  // The animation restarts from cell 0 on the next drawn frame.
  boot.advanceRoomTick();
  const restarted = boot.roomCursorVisual();
  assert.equal(restarted.halfToggle, 1, 'the restarted animation counts from zero');
});

test('S05-01: GameFrame_Process first-draw rescan preserves door-0 foot state and OK motion, and restores past missed doors', async () => {
  // GameFrame_Process @0x458b4 -> @0x458f8 firstDraw -> @0x45910 bl Cursor_checkObject @0x306fc:
  // unlike Cursor_moveX/Y, the first-draw rescan runs Cursor_checkObject ALONE
  // (no Cursor_checkMapEdge @0x30c7c). Cursor_setBeforeCursor @0x30424 runs at
  // @0x308a8 only after each MISSED door in the door loop (@0x307ac-@0x308bc).
  // 1) Shipped scene 0, door 0 at (58,58,19,51) opened (SCR_M_00 fn 6 op34 [0,0]):
  //    door 0 hits with 0 prior misses -> cell, halfToggle, fastMotion and an
  //    in-flight foot OK motion all survive the first-draw rescan.
  const boot0 = await bootPack2();
  boot0.enterScene(0);
  settle(boot0.session);
  boot0.session.game.doors[0].state = 1;
  const latch0 = createRoP2KeyLatch();
  const runFirstDraw0 = makeFirstDrawHost(boot0, latch0);

  boot0.setRoomCursor({ sceneId: 0, x: 65, y: 75, verb: 'init' });
  boot0.setRoomCursor({
    sceneId: 0, x: 65, y: 75, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 0, latched: true, eventId: 4 } },
    doors: boot0.session.game.doors, keyLatch: latch0,
  });
  boot0.advanceRoomTick();
  boot0.advanceRoomTick();
  latch0.fastMotion = true;
  assert.deepEqual([boot0.roomCursorVisual().cells[1], boot0.roomCursorVisual().halfToggle], [1, 2]);

  const nav0 = {
    mapId: 0,
    cursor: { x: 65, y: 75, edgeDir: ROP2_EDGE_NONE, eventId: 4, lastDir: 0 },
    camera: { x: 0, y: 0 },
    hover: { kind: 'door', index: 0, latched: true, eventId: 4 },
  };
  assert.equal(runFirstDraw0(nav0).rop2FirstDrawPending, false, 'rescan ran');
  const afterWalkRescan = boot0.roomCursorVisual();
  assert.equal(afterWalkRescan.type, 2, 'door 0 stays foot cursor');
  assert.deepEqual([afterWalkRescan.cells[1], afterWalkRescan.halfToggle], [1, 2],
    'door 0 rescan keeps bank-1 cell and _iPlayMotCnt');
  assert.equal(latch0.fastMotion, true, 'door 0 rescan keeps _isFastMotionSet');

  // Start a foot OK press on door 0, then trigger a first-draw rescan mid-animation:
  // Cursor_doingOkKey must still fire when the foot OK animation finishes.
  boot0.setRoomCursor({ sceneId: 0, x: 65, y: 75, verb: 'press' });
  boot0.advanceRoomTick();
  assert.deepEqual([boot0.roomCursorVisual().motion, boot0.roomCursorVisual().okLatch], [1, 1]);
  runFirstDraw0(nav0);
  const afterOkRescan = boot0.roomCursorVisual();
  assert.deepEqual([afterOkRescan.motion, afterOkRescan.okLatch], [1, 1],
    'door 0 rescan preserves in-flight foot OK motion and +0x21 latch');
  let footOkDone = false;
  for (let frame = 0; frame < 30 && !footOkDone; frame += 1) {
    boot0.advanceRoomTick();
    footOkDone = boot0.takeRoomCursorOkDone();
  }
  assert.equal(footOkDone, true, 'foot OK animation still dispatches Cursor_doingOkKey');

  // 2) Shipped scene 126 opens doors 0 (108,74,21,31) and 2 (177,62,28,74) on entry:
  //    hovering open door 2 misses doors 0 and 1 first (@0x308a8 Cursor_setBeforeCursor),
  //    so the rescan restores then re-applies foot at @0x30c08.
  const boot126 = await bootPack2();
  boot126.enterScene(126);
  settle(boot126.session);
  const latch126 = createRoP2KeyLatch();
  const runFirstDraw126 = makeFirstDrawHost(boot126, latch126);

  boot126.setRoomCursor({ sceneId: 126, x: 185, y: 85, verb: 'init' });
  boot126.setRoomCursor({
    sceneId: 126, x: 185, y: 85, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 2, latched: true, eventId: 4 } },
    doors: boot126.session.game.doors, keyLatch: latch126,
  });
  boot126.advanceRoomTick();
  boot126.advanceRoomTick();
  latch126.fastMotion = true;
  assert.deepEqual([boot126.roomCursorVisual().cells[1], boot126.roomCursorVisual().halfToggle], [1, 2]);

  const nav126 = {
    mapId: 126,
    cursor: { x: 185, y: 85, edgeDir: ROP2_EDGE_NONE, eventId: 4, lastDir: 0 },
    camera: { x: 0, y: 0 },
    hover: { kind: 'door', index: 2, latched: true, eventId: 4 },
  };
  runFirstDraw126(nav126);
  const afterDoor2Rescan = boot126.roomCursorVisual();
  assert.equal(afterDoor2Rescan.type, 2, 'door 2 stays foot cursor');
  assert.deepEqual([afterDoor2Rescan.cells[1], afterDoor2Rescan.halfToggle], [0, 0],
    'missed doors 0..1 restore first, so door 2 re-applies foot from cell 0 / halfToggle 0');
  assert.equal(latch126.fastMotion, false, 'door 2 re-apply clears _isFastMotionSet');
});

test('S05-02: the 1 key with no equipped item leaves the examine animation and its OK latch running', async () => {
  const boot = await bootPack2();
  const session = boot.session;
  boot.enterScene(0);
  settle(session);
  const sceneId = session.mapId;
  const g = session.game;
  assert.equal(g.useData[0], -1, 'nothing equipped after the shipped scene-0 intro');

  // Cursor_pressOkKey @0x30c2c on an inspectable hotspot: motion 1 (the
  // 4-frame examine animation) and cursor[+0x21] := 1 (@0x30c60/@0x30c6c).
  const latch = createRoP2KeyLatch();
  boot.setRoomCursor({ sceneId, x: 120, y: 120, verb: 'init' });
  boot.setRoomCursor({
    sceneId, x: 120, y: 120, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'zone', index: 0, latched: true } }, doors: [], keyLatch: latch,
  });
  boot.setRoomCursor({ sceneId, x: 120, y: 120, verb: 'press' });
  const pressed = boot.roomCursorVisual();
  assert.deepEqual([pressed.motion, pressed.okLatch], [1, 1], 'the examine animation is running');

  // GameFrame_KeyProc '1' @0x44f50: GameData_initUseChar then
  // Cursor_changeCursor(0) @0x30198. item index -1 chooses divisor 1
  // (@0x301c8-@0x301d4), stores type 0 and returns at @0x301f4 without
  // Cursor_setCursorMot.
  const nav = {
    mapId: sceneId, block: session.camFx,
    view: { mapW: 240, mapH: 400, showX: 0, showY: 50, showW: 240, showH: 300, camX: 0, camY: 50, maxCamX: 0, maxCamY: 100, scrollX: 0, scrollY: 1 },
    cursor: { type: 0, x: 120, y: 120, edgeDir: ROP2_EDGE_NONE, lastDir: 0 },
    camera: { x: 0, y: 50 },
    hover: { kind: 'zone', index: 0, latched: true },
  };
  const dataset = {};
  assert.equal(idleCursorReset(boot, nav, dataset), 'world:cursor-reset:latch', 'the hover survives the toggle');
  const afterKey1 = boot.roomCursorVisual();
  assert.equal(afterKey1.type, 0, 'the type byte is still the examine cursor');
  assert.equal(afterKey1.motion, 1, 'Cursor_setCursorMot is skipped: the examine animation keeps running');
  assert.equal(afterKey1.okLatch, 1, 'cursor[+0x21] survives the no-item toggle');
  assert.equal(g.useData[0], -1, 'nothing became equipped');

  // The running animation reaches its last cell: Cursor_drawCursor calls
  // Cursor_doingOkKey (@0x31124), which clears the latch and returns to idle.
  let okDone = false;
  for (let frame = 0; frame < 6 && !okDone; frame += 1) {
    boot.advanceRoomTick();
    okDone = boot.takeRoomCursorOkDone();
  }
  assert.equal(okDone, true, 'the examine animation still dispatches on its last drawn frame');
  assert.equal(boot.roomCursorVisual().motion, 0, 'Cursor_doingOkKey returns the cursor to idle');
  assert.equal(boot.roomCursorVisual().okLatch, 0, 'and clears the OK latch');
});

test('S05-06: a retained-item 1-key toggle keeps the cancelled examine OK latch', async () => {
  const boot = await bootPack2();
  const session = boot.session;
  boot.enterScene(1);
  settle(session);
  const sceneId = session.mapId;
  const g = session.game;
  const latch = createRoP2KeyLatch();

  // Cursor_setItemCursor @0x30280 through the production setter: a retained
  // equipped item and the item cursor (type 1).
  boot.setRoomCursor({ sceneId, x: 120, y: 200, verb: 'init' });
  boot.setRoomCursorItem(5, 0);
  assert.equal(g.useData[0], 5, 'item 5 is equipped');
  assert.equal(boot.roomCursorVisual().type, 1, 'the item cursor is selected');

  const nav = {
    mapId: sceneId, block: session.camFx,
    view: { mapW: 240, mapH: 400, showX: 0, showY: 50, showW: 240, showH: 300, camX: 0, camY: 50, maxCamX: 0, maxCamY: 100, scrollX: 0, scrollY: 1 },
    cursor: { type: 1, x: 120, y: 200, edgeDir: ROP2_EDGE_NONE, lastDir: 0 },
    camera: { x: 0, y: 50 },
    hover: null,
  };
  const dataset = {};
  // First '1': Cursor_changeCursor @0x301f8-0x30208 runs
  // Cursor_setCursorMot(0,0,0), back to the hand cursor with the item kept.
  idleCursorReset(boot, nav, dataset, latch);
  nav.cursor = { ...boot.roomCursorVisual(), x: 120, y: 200, edgeDir: ROP2_EDGE_NONE };
  assert.equal(boot.roomCursorVisual().type, 0, 'hand cursor selected');
  assert.equal(g.useData[0], 5, 'the item stays equipped');

  // Start the 4-frame examine animation (Cursor_pressOkKey @0x30c2c).
  boot.setRoomCursor({ sceneId, x: 120, y: 200, verb: 'press' });
  assert.deepEqual([boot.roomCursorVisual().motion, boot.roomCursorVisual().okLatch], [1, 1]);

  // '1' during the animation: item != -1 reaches Cursor_setCursorMot(type,0,0)
  // (@0x301f8-@0x30208), which cancels the motion but never writes +0x21.
  idleCursorReset(boot, nav, dataset, latch);
  const afterKey1 = boot.roomCursorVisual();
  assert.equal(afterKey1.type, 1, 'the toggle switches to the item cursor');
  assert.equal(afterKey1.motion, 0, 'Cursor_setCursorMot cancels the examine animation');
  // ORIGINAL-BUG P2-S05-R2-06: the cancelled animation leaves +0x21 set.
  assert.equal(afterKey1.okLatch, 1, 'cursor[+0x21] survives (the original bug)');

  // Cursor_pressOkKey @0x30c44-@0x30c4c returns on any nonzero +0x21: the OK
  // key stays dead, and no Cursor_doingOkKey frame can dispatch.
  for (let frame = 0; frame < 8; frame += 1) {
    boot.advanceRoomTick();
    assert.equal(boot.takeRoomCursorOkDone(), false, 'no OK motion means no dispatch');
  }
  boot.setRoomCursor({ sceneId, x: 120, y: 200, verb: 'press' });
  assert.deepEqual([boot.roomCursorVisual().motion, boot.roomCursorVisual().okLatch], [0, 1],
    'the following OK is refused by the stale latch');

  // GameFrame_Process first-draw rescan (@0x458f8 -> @0x45910 bl Cursor_checkObject @0x306fc,
  // e.g. returning from menu / quicksave / event drain) never writes cursor[+0x21],
  // so the stale OK latch MUST survive the rescan and keep rop2IdlePressOk dead.
  const runFirstDraw = makeFirstDrawHost(boot, latch);
  const inputHost = makeWorldInputHost(boot, nav, dataset, latch);
  assert.equal(runFirstDraw(nav).rop2FirstDrawPending, false, 'first-draw rescan ran');
  assert.equal(boot.roomCursorVisual().okLatch, 1,
    'Cursor_checkObject @0x306fc first-draw rescan preserves the stale +0x21 OK latch');
  assert.equal(await inputHost.pressOk(), 'world:ok-latched',
    'Cursor_pressOkKey @0x30c44-@0x30c4c still refuses OK after the first-draw rescan');
  assert.equal(inputHost.pendingOk(), null, 'no pending OK action armed while +0x21 is set');
  assert.deepEqual([boot.roomCursorVisual().motion, boot.roomCursorVisual().okLatch], [0, 1]);

  // Cursor_forTouchMoveY @0x31618-@0x31634 clears a stale +0x21 BEFORE its Y-band
  // test (@0x31638), so even an outside-show-rect tap clears the stale latch.
  assert.equal(await inputHost.tap(120, 10), 'world:consume-outside-map');
  assert.equal(boot.roomCursorVisual().okLatch, 0,
    'Cursor_forTouchMoveY clears stale +0x21 even when Y misses showY');

  // Re-create the stale latch once more and verify a movement refresh clears it too
  // (Cursor_moveAndCheck @0x31cb8-@0x31cd4), re-enabling OK presses.
  idleCursorReset(boot, nav, dataset, latch); // back to type 0 with item 5 retained
  nav.cursor = { ...boot.roomCursorVisual(), x: 120, y: 200, edgeDir: ROP2_EDGE_NONE };
  boot.setRoomCursor({ sceneId, x: 120, y: 200, verb: 'press' });
  idleCursorReset(boot, nav, dataset, latch);
  assert.deepEqual([boot.roomCursorVisual().motion, boot.roomCursorVisual().okLatch], [0, 1]);
  boot.setRoomCursor({
    sceneId, x: 125, y: 200, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: null } }, doors: [], keyLatch: latch,
  });
  assert.equal(boot.roomCursorVisual().okLatch, 0, 'a movement refresh clears the stale latch');
  assert.notEqual(await inputHost.pressOk(), 'world:ok-latched', 'OK key works again once cleared');
  assert.deepEqual([boot.roomCursorVisual().motion, boot.roomCursorVisual().okLatch], [1, 1]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s05-r2-frame-owner.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s05-r2-frame-owner", async () => {
/** Pack 2 round-2 surface S05 — the timer callback's owner is fixed at the
 * frame head (S05-03).
 *
 * NATIVE timerCB @0x68c60 calls MainFrame_Process once (@0x68c80) and then
 * MainFrame_Render once (@0x68c84); the render cannot re-enter the process
 * callback after it installs a new owner. EventMgr_OnMsgEvent @0x39b9c
 * installs Process=MainFrame_Null (@0x39bbc) with Render=EventMgr_Render
 * (@0x39bcc). EventMgr_Render @0x3fb08 calls EventMgr_tickEvent @0x3fb5c; a
 * 0 return means "script exhausted" and EventMgr_tickEvent installs
 * GameFrame_SetElementFunc (@0x3fa84/@0x3fae0/@0x3faf4), after which
 * EventMgr_Render branches to its epilogue at 0x3fb64 and returns without
 * Map_drawMap (0x3fbb8) or any GameFrame_Process. GameFrame_Process/KeyProc
 * therefore first run on the NEXT timer callback.
 *
 * The test drives the production rop2GameSlice from src/app.js with a real
 * pack-2 boot session and observes the GameFrame-only seams (world touch
 * head, KeyProc, OK replay, first-draw rescan, room/cursor walk, timer poll).
 */


const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

async function bootPack2() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP2Boot({ renderer, fetchJson: async (name) => readJson(path.join(ASSETS, name)), href: 'http://localhost/?game=2' });
}

function settle(session, limit = 6000) {
  for (let n = 0; n < limit && !(session.wait === null && session.funcQueue.length === 0); n += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

/** Build the real rop2GameSlice over a real session; the GameFrame-only
 *  seams are spies so the owner of each slice is observable. */
function gameSliceHarness(boot) {
  const calls = {
    worldTouch: 0, keyProc: 0, replayOk: 0, advanceRoomTick: 0,
    timerPoll: 0, situ: 0, roomCursorRefresh: 0, okDone: 0,
  };
  const dataset = {};
  const nav = {
    mapId: boot.session.mapId,
    block: boot.session.camFx,
    view: { mapW: 240, mapH: 400, showX: 0, showY: 50, showW: 240, showH: 300, camX: 0, camY: 50, maxCamX: 0, maxCamY: 100, scrollX: 0, scrollY: 1 },
    cursor: { x: 120, y: 160, edgeDir: 100, type: 0, lastDir: 0 },
    camera: { x: 0, y: 50 },
    hover: null,
  };
  const scope = {
    rop2: {
      session: boot.session,
      isScenePaintPending: () => false,
      noteDialogueArt: () => {},
      primeFrameArt: () => {},
      advanceRoomTick: () => { calls.advanceRoomTick += 1; return false; },
      takeRoomCursorOkDone: () => false,
      roomCursorOkBusy: () => false,
      tickGameFrameSitu: () => { calls.situ += 1; return false; },
      dialogueInputBlocked: () => false,
    },
    canvas: { dataset },
    rop2GameStarted: true,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2Mini: null,
    rop2VmFn: (name) => {
      const fn = boot.session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    rop2EventTouchFrameHead: () => {},
    rop2PreGameTouchFrameHead: () => {},
    rop2Host: {
      audio: { handle: () => {} },
      title: { tick: () => {} },
      select: { tick: () => {} },
      acquisition: { tick: () => {} },
      gameover: { stepFrame: () => {}, status: () => ({ mounted: false }) },
      credits: { stepFrame: () => {}, status: () => ({ mounted: false }) },
    },
    rop2CollectionHub: { tick: () => {}, status: () => ({ mounted: false }) },
    drainRoP2Audio: () => {},
    getRoP2FrameSliceMs: () => 50,
    installRoP2DefaultFrameRate: () => {},
    rop2WorldNavStale: () => false,
    rop2WorldNav: nav,
    rop2WorldNavPublished: `${nav.mapId}:${nav.cursor.x}:${nav.cursor.y}:${nav.camera.x}:${nav.camera.y}`,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: (n, verb) => { if (verb === 'refresh') calls.roomCursorRefresh += 1; },
    cursorHandoffRescanRoP2: () => ({ cursor: nav.cursor, edgeDir: 100, hover: null }),
    rop2WorldData: () => ({ doors: [], objects: [], zones: [], edgeMap: [] }),
    rop2WorldTouchFrameHead: () => { calls.worldTouch += 1; },
    rop2GameFrameKeyProcFrame: () => { calls.keyProc += 1; },
    rop2ReplayLatchedWorldOk: () => { calls.replayOk += 1; },
    rop2RunWorldOkDone: () => { calls.okDone += 1; },
    rop2PollRoomTimerAfterInput: () => { calls.timerPoll += 1; return false; },
    rop2RepaintAfterTap: async () => boot.session.snapshot(),
    rop2OptOverlay: null,
    rop2DrawBackStep: () => {},
    rop2MenuAnimPending: false,
    rop2RepaintScheduled: async () => {},
    netManageFrame: () => ({ state: null }),
    rop2ApplyNetworkCadence: () => {},
    rop2PublishWaitState: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => {},
    rop2WorldOkDue: false,
    rop2RouteBusy: false,
    rop2CollSaveStep: 0,
    rop2FlushDeferredInputs: () => false,
  };
  const body = extractFunction(APP_SOURCE, 'rop2GameSlice');
  const make = new Function('scope', `with (scope) {
    let rop2FirstDrawPending = false;
    let rop2EventReturnFrame = false;
    ${body}
    return { run: rop2GameSlice, firstDraw: () => rop2FirstDrawPending };
  }`);
  const api = make(scope);
  return { slice: () => api.run(), firstDraw: () => api.firstDraw(), calls };
}

test('S05-03: the slice that drains an EventMgr script does not run GameFrame input or its first-draw rescan', async () => {
  const boot = await bootPack2();
  const session = boot.session;
  boot.enterScene(0);
  settle(session);
  assert.equal(session.wait, null, 'scene 0 is idle after its intro');

  // Shipped scene-0 event 5 is one dialogue line (textId 25). EventMgr owns
  // the frame until the OK acknowledgement is serviced by a render.
  assert.equal(session.dispatchEvent(1, 5), true, 'the inspect event starts');
  assert.equal(session.wait, 'dialogue', 'EventMgr owns the frame (Process=MainFrame_Null)');
  assert.equal(session.requestDialogueAdvance(() => true), true, 'the OK press is acknowledged');

  const host = gameSliceHarness(boot);
  host.slice();
  assert.equal(session.wait, null, 'this slice drained the script');
  assert.deepEqual(host.calls, {
    worldTouch: 0, keyProc: 0, replayOk: 0, advanceRoomTick: 0,
    timerPoll: 0, situ: 0, roomCursorRefresh: 0, okDone: 0,
  }, 'EventMgr installed GameFrame but the rest of this callback belongs to EventMgr_Render');
  assert.equal(host.firstDraw(), true, 'SetElementFunc armed the GameFrame first-draw rescan for the next frame');

  // timerCB's next callback has GameFrame as both Process and Render owner.
  host.slice();
  assert.equal(session.wait, null, 'the idle room stays idle');
  assert.equal(host.calls.worldTouch, 1, 'GameFrame_Process checkTouchPoint runs now');
  assert.equal(host.calls.keyProc, 1, 'GameFrame_KeyProc @0x44d3c runs now');
  assert.equal(host.calls.advanceRoomTick, 1, 'GameFrame_Render -> Map_drawMap walks the cells now');
  assert.equal(host.calls.timerPoll, 1, 'GameFrame_Render -> drawTimer polls now');
  assert.equal(host.firstDraw(), false, 'the first-draw rescan ran on this frame');
  assert.equal(host.calls.roomCursorRefresh, 1, 'the handoff rescan republished the stationary cursor');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s05-r2-key-slot.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s05-r2-key-slot", async () => {
      const ROP2_NOKEY = __imp_0_ROP2_NOKEY;
/** Pack 2 round-2 surface S05 — the shared _iKeyCode slot.
 *
 * S05-07: GameFrame_KeyPressed @0x43430 latches a phone key only while
 * _iKeyCode is the empty sentinel -9999 (@0x43454-@0x43468) and does nothing
 * else for a non-direction key (GameFrame_isDirectionKey @0x42a18 is false, so
 * only _iBKeyCode/_lBeforClickTime are stamped at @0x434b0-@0x434c4). The
 * '#' (35) row is GameFrame_KeyProc's default arm (table index 51 @0x44e68 →
 * 0x44ef8); it and its tail (`str NOKEY,[_iKeyCode]` @0x44f3c) run only on the
 * NEXT GameFrame_Process key step. Until then '#' occupies the slot and every
 * later press — a direction included — is refused by @0x43468.
 */


const ROOT = path.resolve(__TESTS_DIR, '..');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');

/** The production document keydown callback as a function expression. Works
 *  for the inline arrow form and for a named declaration the listener
 *  references. */
function keydownHandlerExpression() {
  const ast = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  const candidates = [];
  const decls = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown') {
      if (node.arguments[1]) candidates.push(node.arguments[1]);
    }
    if (node.type === 'FunctionDeclaration' && node.id?.name) decls.set(node.id.name, node);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  for (const arg of candidates) {
    if (arg.type === 'Identifier') {
      const decl = decls.get(arg.name);
      if (!decl) continue;
      const text = APP_SOURCE.slice(decl.start, decl.end);
      if (!text.includes('rop2GameFrameKeyPressed')) continue;
      return `(${text.replace(/^function\s+[A-Za-z0-9_$]+\s*/, 'function ')})`;
    }
    const text = APP_SOURCE.slice(arg.start, arg.end);
    if (text.includes('rop2GameFrameKeyPressed')) return `(${text})`;
  }
  throw new Error('the pack-2 keydown listener was not found');
}

/** Execute the production keydown handler with the real latch routines. */
function keydownHarness(latch) {
  const dataset = {};
  const scope = {
    gate: { isCurrent: () => true },
    token: 's05',
    rop2InputLive: () => true,
    rop2Host: { audio: { noteGesture() {}, handle() {} } },
    rop2MenuKeyConsumed: false,
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: true,
    rop2: {
      dialogueInputBlocked: () => false,
      isScenePaintPending: () => false,
      session: {
        wait: null,
        snapshot: () => ({ error: null, wait: null, queue: [], skipping: false }),
      },
    },
    rop2WorldSaveModalInput: () => false,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    rop2KeyLatch: latch,
    rop2GameFrameOwnsKeys: () => true,
    rop2GameFrameKeyPressed,
    rop2GameFrameKeyProcTail,
    ROP2_GF_DEFERRED_KEYS,
    ROP2_KEY,
    ROP2_NOKEY,
    rop2WorldInputOpenAtIdle: () => true,
    rop2KeyReleaseRoute: () => 'gameframe',
    rop2MovieSkipArm: async () => 'start-skip',
    rop2QuickMenuArtBlocked: () => false,
    rop2QmNativeKeyForEvent: () => null,
    rop2QmKey: async () => '',
    rop2IdleCursorReset: () => 'world:cursor-reset',
    rop2OpenQuickMenu: () => 'quickmenu:open',
    rop2IdleSituEvent: async () => 'world:situ',
    openRoP2NativeMenu: async () => false,
    openRoP2ShortMenu: async () => 'menu',
    rop2SituOn: () => false,
    rop2AdvanceDialogueTap: () => 'advance',
    rop2RepaintAfterTap: async () => {},
    canvas: { dataset },
  };
  const handler = new Function('scope', `with (scope) { return ${keydownHandlerExpression()}; }`)(scope);
  const press = (key) => {
    let prevented = 0;
    handler({ key, target: null, preventDefault: () => { prevented += 1; }, stopPropagation: () => {} });
    return { prevented, tap: dataset.rop2SoftkeyTap };
  };
  return { press, dataset };
}

test('S05-07: the # key keeps the shared key slot until the next GameFrame KeyProc', () => {
  const latch = createRoP2KeyLatch(); // steady empty slot
  const host = keydownHarness(latch);

  const hash = host.press('#');
  assert.equal(latch.code, 0x23, 'GameFrame_KeyPressed @0x43478 stores # and does not spend it');
  assert.equal(hash.tap, 'key:#:world:latched', 'the key is only latched');
  assert.equal(hash.prevented, 1, 'the phone key is consumed');

  // GameFrame_KeyPressed @0x43460-@0x43468 refuses every later press while
  // the slot is occupied — the direction does not even latch.
  const right = host.press('ArrowRight');
  assert.equal(right.tap, 'key:right:latch-busy', 'the direction press is refused');
  assert.equal(latch.code, 0x23, 'the slot still holds #');

  // The next GameFrame_KeyProc runs the default row and its tail
  // (@0x44ef8 → @0x44f3c `str NOKEY`).
  assert.equal(rop2GameFrameKeyProcTail(latch), 'cleared', 'the # row is spent by the frame');
  assert.equal(latch.code, ROP2_NOKEY, 'the slot is empty again after the frame');

  const again = host.press('ArrowRight');
  assert.equal(again.tap, 'key:right:world:latched', 'the next direction latches normally');
  assert.equal(latch.code, ROP2_KEY.RIGHT, 'the direction now occupies the slot');
});

test('S05-08: a fresh process latch starts with the APK occupied zero slot', () => {
  // GameFrame_extern_init @0x42938 is called once from AndroidInit_initGlobal
  // @0x2e5c8; @0x429c4/@0x429cc store 0 into _iKeyCode. 0 is not -9999, so
  // the first press is refused until the first GameFrame_KeyProc spends it.
  const latch = createRoP2KeyLatch({ processStart: true, policy: STRICT_ORIGINAL_ROP2_POLICY });
  assert.equal(latch.code, 0, 'the process slot starts at 0, not the -9999 sentinel');
  assert.match(APP_SOURCE, /createRoP2KeyLatch\(\{ processStart: true\b/, 'startRoP2 mounts the process-start latch');

  const host = keydownHarness(latch);
  const refused = host.press('ArrowRight');
  assert.equal(refused.tap, 'key:right:latch-busy', 'GameFrame_KeyPressed @0x43460 refuses while the slot holds 0');
  assert.equal(latch.code, 0, 'the refused press does not overwrite the slot');

  // The first GameFrame_KeyProc runs the zero through its default row: the
  // arm never matches a key, and the tail stores -9999 (@0x44f3c).
  assert.equal(rop2GameFrameKeyProcTail(latch), 'cleared', 'the default row is spent by the first process');
  assert.equal(latch.code, ROP2_NOKEY, 'the slot becomes the empty sentinel');

  const accepted = host.press('ArrowRight');
  assert.equal(accepted.tap, 'key:right:world:latched', 'later presses latch normally');
  assert.equal(latch.code, ROP2_KEY.RIGHT, 'the direction occupies the slot');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s05-r2-loading-input.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s05-r2-loading-input", async () => {
      const ROP2_NOKEY = __imp_0_ROP2_NOKEY;
/** Pack 2 round-2 surface S05 — input that arrives behind a loader frame
 * (S05-09).
 *
 * NATIVE: MainActivity$GameSurface.queueKey (classes.dex code_item 0x3d1d4)
 * and queueTouch (0x3d1f8) only wrap the input in GLSurfaceView.queueEvent;
 * the runnable cannot run until the current GL frame returns (onDrawFrame
 * calls NativeBridge.frame synchronously at 0x3cfb2), and the lambdas check
 * only started/failed/guestPaused — never a resource load. EventMgr's opcode
 * 38 (EventMgr_setTextScript @0x3e3fc) calls EventMgr_loadImage @0x3e4f8
 * (GM_LoadImage @0x3e3a8, synchronous) BEFORE installing the textbox at
 * 0x3e51c, so a key or touch that arrives during the load is delivered to the
 * owner installed after that frame — for a dialogue close-up, the normal
 * SKIP arm (EventMgr_checkTouchPoint @0x39b04 -> MainFrame_checkPointSoftKey
 * @0x5bb2c posts '#' -> EventMgr_KeyPressed @0x3d378-0x3d398 sets skip).
 *
 * The port's art load is asynchronous; this test drives the production
 * routeRoP2LogicalTap + rop2KeydownHandler and the pack-2 input queue
 * (rop2DeferInput / rop2FlushDeferredInputs) over the shipped scene-0
 * close-up with its PNG held pending.
 */


const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

function hostFunction(name) {
  const ast = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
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
  return APP_SOURCE.slice(found.start, found.end);
}

function settle(session, limit = 6000) {
  for (let n = 0; n < limit && !(session.wait === null && session.funcQueue.length === 0); n += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

async function bootToCloseUp() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const cuRecord = manifestJson.records.find((r) => r.name === 'ic/IMG_CU_01');
  const cuSrcs = new Set((cuRecord?.imageIds ?? []).map((id) => manifestJson.images.find((i) => i.id === id)?.src));
  const held = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      if (cuSrcs.has(src)) {
        const p = new Promise((resolve) => { held.push({ src, resolve }); });
        renderer.cache.set(src, p);
        return p;
      }
      const d = dims.get(src) ?? { width: 0, height: 0 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  const s = boot.session;
  boot.enterScene(0);
  settle(s);
  s.dispatchEvent(1, 13); // scene-0 vending machine: function 16 op38 ic/IMG_CU_01
  for (let n = 0; n < 200; n += 1) {
    if (s.wait === 'dialogue' && Number.isInteger(s.dialogue?.closeupId)) break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.ok(Number.isInteger(s.dialogue?.closeupId), 'event 13 reaches its opcode 38 close-up line');
  return { boot, s, held };
}

/** The production document keydown listener body as an arrow expression. */
function keydownListenerCode() {
  const ast = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  const handlers = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown') {
      handlers.push(APP_SOURCE.slice(node.arguments[1].start, node.arguments[1].end));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  const handler = handlers.find((code) => code.includes('rop2GameFrameKeyPressed'));
  assert.ok(handler, 'the pack-2 keydown listener exists');
  return handler;
}

/** The production input queue + router/keydown handlers in one scope. */
function inputHarness(boot, latch) {
  const rec = { skip: 0, touched: [], notes: 0 };
  const dataset = {};
  const scope = {
    gate: { isCurrent: () => true },
    token: 's05',
    rop2InputLive: () => true,
    rop2MenuKeyConsumed: false,
    rop2Host: { audio: { noteGesture: () => { rec.notes += 1; }, handle() {} }, acquisition: { handleKey: () => 'none' } },
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: true,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2MenuArt: null,
    rop2QuickMenuArtBlocked: () => false,
    rop2QuickMenuTap: () => false,
    rop2QmPublish: () => {},
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    rop2KeyLatch: latch,
    rop2SetTouchPoint,
    rop2KeyReleaseRoute: () => 'null-key',
    rop2WorldSaveModalInput: () => false,
    rop2QmNativeKeyForEvent: () => null,
    rop2QmKey: async () => '',
    rop2IdleCursorReset: () => 'world:cursor-reset',
    rop2OpenQuickMenu: () => 'quickmenu:open',
    rop2IdleSituEvent: async () => 'world:situ',
    openRoP2NativeMenu: async () => false,
    openRoP2ShortMenu: async () => 'menu',
    rop2SituOn: () => false,
    rop2AdvanceDialogueTap: () => 'advance',
    rop2RepaintAfterTap: async () => {},
    rop2MovieSkipArm: async () => { rec.skip += 1; return 'start-skip'; },
    rop2GameFrameOwnsKeys: () => false,
    rop2EventOwnsTouch: () => true,
    ROP2_NOKEY,
    ROP2_GF_DEFERRED_KEYS,
    rop2Hud: { eventZones: { left: { x0: 0, x1: 40, y0: 383, y1: 398 }, right: { x0: 198, x1: 238, y0: 383, y1: 398 } } },
    document: { getElementById: () => null, dispatchEvent: () => {} },
    KeyboardEvent: class KeyboardEvent {
      constructor(type, init = {}) { this.type = type; this.key = init.key; this.bubbles = init.bubbles; }
      preventDefault() {}
      stopPropagation() {}
    },
    canvas: { width: 240, height: 400, dataset },
    rop2: {
      session: boot.session,
      dialogueInputBlocked: boot.dialogueInputBlocked,
      isScenePaintPending: () => false,
    },
  };
  const body = [
    hostFunction('rop2DeferInput'),
    hostFunction('rop2PendingLoadGate'),
    hostFunction('rop2FlushDeferredInputs'),
    hostFunction('routeRoP2LogicalTap'),
  ].join('\n');
  const factory = new Function('scope', `with (scope) {
    let rop2DeferredInputs = [];
    let rop2InDeferredReplay = false;
    let rop2DeferredRedeferred = false;
    const rop2KeydownListener = ${keydownListenerCode()};
    ${body}
    return {
      flush: rop2FlushDeferredInputs,
      keydown: rop2KeydownListener,
      tap: routeRoP2LogicalTap,
      queued: () => rop2DeferredInputs.map((e) => e.kind),
      queuedEntries: () => rop2DeferredInputs.map((e) => ({ kind: e.kind, x: e.x, y: e.y })),
    };
  }`);
  const api = factory(scope);
  // The queued key re-enters the real listener through a fresh DOM event.
  scope.document.dispatchEvent = (event) => api.keydown(event);
  return { ...api, rec, dataset, latch };
}

test('S05-09: a key and a tap that arrive during the close-up load are delivered after it', async () => {
  const { boot, s, held } = await bootToCloseUp();
  boot.noteDialogueArt({ wait: s.wait, dialogue: s.dialogue });
  assert.equal(boot.dialogueInputBlocked(), true, 'the close-up PNG load owns the frame');
  assert.equal(held.length, 1, 'the production loader started the ic/IMG_CU_01 request');

  const latch = createRoP2KeyLatch();
  const host = inputHarness(boot, latch);

  // The lower-right SKIP softkey tap arrives while the load runs.
  await host.tap(220, 390);
  assert.deepEqual(host.queued(), ['tap'], 'the tap waits behind the load');
  assert.equal(latch.touch, null, 'nothing reached the owner yet');
  assert.equal(host.dataset.rop2SoftkeyTap, '220,390:defer-dialogue-loading');

  // Then the '#' phone key (the same SKIP arm).
  let prevented = 0;
  host.keydown({ key: '#', target: null, preventDefault: () => { prevented += 1; }, stopPropagation: () => {} });
  assert.equal(prevented, 1);
  assert.deepEqual(host.queued(), ['tap', 'key'], 'FIFO: the tap then the key');
  assert.equal(host.rec.skip, 0, 'skip is not armed during the load');
  assert.equal(host.dataset.rop2SoftkeyTap, 'key:#:defer-dialogue-loading');

  // The image resolves: the gate opens and the queued input is delivered.
  held[0].resolve({ __id: held[0].src, width: 113, height: 113, px: new Uint8ClampedArray(113 * 113 * 4) });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(boot.dialogueInputBlocked(), false, 'the gate opens once the image is resident');
  assert.equal(host.flush(), true, 'the queued input is replayed');
  assert.deepEqual(host.queued(), [], 'the queue is drained');
  assert.deepEqual(latch.touch, { x: 220, y: 390 }, 'the SKIP tap reached the event owner (stored point)');
  assert.equal(host.rec.skip, 1, 'the # press reached the event owner skip arm');
  // The real gate at the production entry stays closed: re-deferral is not a drop.
  assert.equal(host.flush(), false, 'nothing left to replay');
});

test('S22-V01: the loading FIFO keeps every accepted press (no sixteen-event eviction)', async () => {
  const { boot, s, held } = await bootToCloseUp();
  boot.noteDialogueArt({ wait: s.wait, dialogue: s.dialogue });
  assert.equal(boot.dialogueInputBlocked(), true, 'the close-up PNG load owns the frame');

  const latch = createRoP2KeyLatch();
  const host = inputHarness(boot, latch);
  // MainActivity$GameSurface.queueKey/queueTouch (DEX 0x3d1d4/0x3d1f8) post
  // one runnable per event with no capacity limit; every accepted press waits
  // in order behind the synchronous frame.
  for (let i = 0; i < 17; i += 1) await host.tap(50 + i, 200);
  assert.equal(host.queuedEntries().length, 17, 'all seventeen accepted taps stay queued');
  assert.deepEqual(host.queuedEntries()[0], { kind: 'tap', x: 50, y: 200 },
    'the oldest accepted press is not evicted');

  held[0].resolve({ __id: held[0].src, width: 113, height: 113, px: new Uint8ClampedArray(113 * 113 * 4) });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(host.flush(), true, 'the queued input is replayed');
  assert.deepEqual(host.queuedEntries(), [], 'the queue is drained');
  assert.deepEqual(latch.touch, { x: 50, y: 200 },
    'FIFO replay reaches the owner with the first accepted point');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s05-r3-first-draw-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s05-r3-first-draw-order", async () => {
      const ROP2_NOKEY = __imp_0_ROP2_NOKEY;
const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

async function bootPack2() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP2Boot({ renderer, fetchJson: async (name) => readJson(path.join(ASSETS, name)), href: 'http://localhost/?game=2' });
}

function settle(session, limit = 2000) {
  for (let i = 0; i < limit && !(session.wait === null && session.funcQueue.length === 0); i += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

function makeFirstDrawOrderHarness(boot, latch) {
  let clockMs = 1000;
  const dataset = {};
  const dispatches = [];
  const fnNames = [
    'rop2ResetWorldNav',
    'rop2BindNavToVmBlocks',
    'rop2WorldNavStale',
    'rop2PublishRoomCursor',
    'rop2PublishRoomCamera',
    'rop2PublishNavCursor',
    'rop2WorldObjects',
    'rop2WorldData',
    'rop2IdleCursorStep',
    'rop2GameFrameOwnsKeys',
    'rop2GameFrameKeyProcFrame',
    'rop2IdlePressOk',
    'rop2RunWorldOkDone',
    'rop2GameSlice',
  ];
  const fnBodies = fnNames.map((n) => extractFunction(APP_SOURCE, n)).join('\n');
  const scope = {
    rop2: boot,
    rop2SceneBackdropId,
    rop2KeyLatch: latch,
    canvas: { dataset },
    rop2GameStarted: true,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2QmPublish: () => {},
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2Mini: null,
    rop2VmFn: (name) => {
      const fn = boot.session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldCameraPainted: null,
    rop2WorldOkLatch: null,
    rop2WorldOkSeq: 0,
    rop2WorldOkPending: null,
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2PrevWait: null,
    rop2WorldAni: null,
    rop2SpriteDefCache: new Map(),
    rop2WorldCameraState: () => boot.session.camFx?.state ?? 0,
    rop2PublishWorldGate: () => {},
    dispatches,
    rop2DrainWorldDispatch: async (info) => { dispatches.push(info); },
    rop2EventTouchFrameHead: () => {},
    rop2PreGameTouchFrameHead: () => {},
    rop2WorldTouchFrameHead: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2PollRoomTimerAfterInput: () => false,
    rop2RepaintAfterTap: async () => boot.session.snapshot(),
    rop2RepaintScheduled: async () => {},
    rop2Host: {
      audio: { handle: () => {} },
      title: { tick: () => {} },
      select: { tick: () => {} },
      acquisition: { tick: () => {} },
      gameover: { stepFrame: () => {}, status: () => ({ mounted: false }) },
      credits: { stepFrame: () => {}, status: () => ({ mounted: false }) },
    },
    rop2CollectionHub: { tick: () => {}, status: () => ({ mounted: false }) },
    drainRoP2Audio: () => {},
    getRoP2FrameSliceMs: () => 50,
    installRoP2DefaultFrameRate: () => {},
    rop2OptOverlay: null,
    rop2DrawBackStep: () => {},
    rop2MenuAnimPending: false,
    netManageFrame: () => ({ state: null }),
    rop2ApplyNetworkCadence: () => {},
    rop2PublishWaitState: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => {},
    rop2FlushDeferredInputs: () => false,
    rop2GameFrameKeyArm: () => 'noop',
    rop2KeyIntent: () => 'OK',
    rop2MapViewRect,
    cursorInitRoP2,
    cursorRefreshRoP2,
    cursorHandoffRescanRoP2,
    cursorStepRoP2,
    hitTestRoP2,
    rop2CursorMoveStep,
    rop2GameFrameKeyGate,
    rop2GameFrameKeyProcTail,
    ROP2_GF_DEFERRED_KEYS,
    spriteResourceNames,
    parseSpriteRecord,
    ROP2_DIR,
    ROP2_EDGE_NONE,
    ROP2_EVENT_NONE,
    ROP2_TRIGGER_ENTRY,
    ROP2_TRIGGER_OK,
    ROP2_NOKEY,
    ROP2_KEY,
    Date: { now: () => clockMs },
  };
  return new Function('scope', `with (scope) {
    let rop2FirstDrawPending = false;
    let rop2EventReturnFrame = false;
    ${fnBodies}
    return {
      resetNav: () => rop2ResetWorldNav(),
      getNav: () => rop2WorldNav,
      step: (dir, nowMs) => { clockMs = nowMs; return rop2IdleCursorStep(dir, nowMs); },
      pressOk: () => rop2IdlePressOk(),
      setFirstDrawPending: (v) => { rop2FirstDrawPending = v; },
      getFirstDrawPending: () => rop2FirstDrawPending,
      slice: () => rop2GameSlice(),
      dispatches: () => dispatches,
      dataset: canvas.dataset,
    };
  }`)(scope);
}

// S05-03 (ORIGINAL-BUG P2-S05-R3-03):
// - GameMenu_Close @ 0x49940 -> GameFrame_SetElementFunc @ 0x432f4 -> GameFrame_SetFirstDraw
//   @ 0x43284 stores GameFrame+4 = 1 (@0x43290).
// - On the next GameFrame_Process @ 0x458b4, GameFrame_KeyProc runs FIRST (@0x458e4) and the
//   first-draw Cursor_checkObject rescan runs AFTER it (@0x45910).
// - Over SCR_M_64 unlocked door 1 at (108, 60), pressing OK on that first-draw frame first runs
//   Cursor_pressOkKey @ 0x30c2c (motion = 1, okLatch = 1), and then the first-draw Cursor_checkObject
//   @ 0x306fc misses door 0 (Cursor_setBeforeCursor @ 0x308a8) and re-enters unlocked door 1
//   (Cursor_changeFootCursor @ 0x30c08), resetting motion to 0 while leaving +0x21 okLatch = 1.
// - No confirm animation or door dispatch occurs, and further OK presses remain blocked until
//   a real cursor movement or tap clears the stale +0x21 latch.
test('S05-03: first-draw Cursor_checkObject runs after KeyProc in rop2GameSlice, cancelling door>=1 OK motion while keeping okLatch=1', () => withStrictOriginalRoP2(async () => {
  const boot = await bootPack2();
  boot.enterScene(64);
  const s = boot.session;
  settle(s);
  await boot.renderRoom();
  assert.equal(s.game.doors[1]?.state, 1, 'SCR_M_64 entry script opens door index 1');

  const latch = createRoP2KeyLatch();
  const host = makeFirstDrawOrderHarness(boot, latch);
  host.resetNav();

  // Move from start (140, 160) on room 23 (280x220) to (108, 60) over unlocked door 1.
  rop2GameFrameKeyPressed(latch, ROP2_KEY.LEFT, 1000, 1000);
  host.step(ROP2_DIR.LEFT, 1100);
  host.step(ROP2_DIR.LEFT, 1200);
  rop2GameFrameKeyReleased(latch);
  for (let i = 0; i < 4; i += 1) host.step(ROP2_DIR.LEFT, 1400 + i * 50);
  for (let i = 0; i < 20; i += 1) host.step(ROP2_DIR.UP, 2000 + i * 50);
  assert.deepEqual({ x: host.getNav().cursor.x, y: host.getNav().cursor.y }, { x: 108, y: 60 });
  assert.equal(host.getNav().hover?.kind, 'door');
  assert.equal(host.getNav().hover?.index, 1);

  // Simulate GameMenu_Close -> GameFrame_SetElementFunc -> SetFirstDraw(1), with OK pressed
  // before the next scheduled GameFrame_Process slice.
  host.setFirstDrawPending(true);
  rop2GameFrameKeyPressed(latch, ROP2_KEY.OK, 3500, 3500);

  await host.slice();
  await new Promise((resolve) => setTimeout(resolve, 0));

  assert.equal(host.getFirstDrawPending(), false, 'first-draw rescan executed and cleared firstDrawPending');
  const visAfterFirstDraw = boot.roomCursorVisual();
  assert.equal(visAfterFirstDraw.type, 2, 'cursor remains foot');
  assert.equal(visAfterFirstDraw.motion, 0, 'post-KeyProc first-draw Cursor_checkObject reset motion from 1 to 0');
  assert.equal(visAfterFirstDraw.okLatch, 1, 'stale +0x21 okLatch=1 survives Cursor_changeFootCursor');

  // 30 subsequent GameFrame slices dispatch nothing because motion is 0.
  for (let f = 0; f < 30; f += 1) {
    await host.slice();
  }
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(host.dispatches().length, 0, '30 frames dispatch no door event');
  assert.equal(s.mapId, 64);

  // A second OK press is swallowed by the stale +0x21 okLatch (@0x30c44-0x30c4c).
  const blockedOk = await host.pressOk();
  assert.equal(blockedOk, 'world:ok-latched', 'stale +0x21 latch blocks subsequent OK presses');

  // Stepping the cursor inside door 1 ((108, 60) -> (108, 65)) clears the stale okLatch (@0x31cd0),
  // after which an ordinary non-first-draw OK completes and dispatches door 1.
  rop2GameFrameKeyReleased(latch);
  host.step(ROP2_DIR.DOWN, 4000);
  assert.equal(boot.roomCursorVisual().okLatch, 0, 'cursor movement clears stale +0x21 okLatch');

  rop2GameFrameKeyPressed(latch, ROP2_KEY.OK, 4200, 4200);
  for (let f = 0; f < 12; f += 1) {
    await host.slice();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  assert.equal(host.dispatches().length, 1, 'subsequent non-first-draw OK dispatches door 1 after 11 frames');
  assert.equal(host.dispatches()[0].eventId, s.game.doors[1].eventId & 0xff);
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s05-r3-press-ok-rescan.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s05-r3-press-ok-rescan", async () => {
      const ROP2_NOKEY = __imp_0_ROP2_NOKEY;
const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const APP_AST = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function hostFunction(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) {
      found = node;
      return;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  APP_AST.body.forEach(walk);
  assert.ok(found, `src/app.js must define ${name}`);
  return APP_SOURCE.slice(found.start, found.end);
}

async function bootPack2() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP2Boot({ renderer, fetchJson: async (name) => readJson(path.join(ASSETS, name)), href: 'http://localhost/?game=2' });
}

function settle(session, limit = 2000) {
  for (let i = 0; i < limit && !(session.wait === null && session.funcQueue.length === 0); i += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

function makePressOkHost(boot, latch, dataset) {
  let clockMs = 1000;
  const fnNames = [
    'rop2ResetWorldNav',
    'rop2BindNavToVmBlocks',
    'rop2WorldNavStale',
    'rop2PublishRoomCursor',
    'rop2PublishRoomCamera',
    'rop2PublishNavCursor',
    'rop2WorldObjects',
    'rop2WorldData',
    'rop2IdleCursorStep',
    'rop2IdlePressOk',
  ];
  const fnBodies = fnNames.map((n) => hostFunction(n)).join('\n');
  const scope = {
    rop2: boot,
    rop2SceneBackdropId,
    rop2KeyLatch: latch,
    rop2Qm: { open: false },
    rop2QmPublish: () => {},
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldCameraPainted: null,
    rop2WorldOkLatch: null,
    rop2WorldOkSeq: 0,
    rop2WorldOkPending: null,
    rop2WorldAni: null,
    rop2SpriteDefCache: new Map(),
    rop2WorldCameraState: () => boot.session.camFx?.state ?? 0,
    rop2PublishWorldGate: () => {},
    rop2RepaintAfterTap: async () => {},
    rop2MapViewRect,
    cursorInitRoP2,
    cursorRefreshRoP2,
    cursorHandoffRescanRoP2,
    cursorStepRoP2,
    hitTestRoP2,
    rop2CursorMoveStep,
    spriteResourceNames,
    parseSpriteRecord,
    ROP2_EDGE_NONE,
    ROP2_EVENT_NONE,
    ROP2_TRIGGER_ENTRY,
    ROP2_TRIGGER_OK,
    ROP2_NOKEY,
    ROP2_KEY,
    canvas: { dataset },
    Date: { now: () => clockMs },
  };
  return new Function('scope', `with (scope) {
    ${fnBodies}
    return {
      resetNav: () => rop2ResetWorldNav(),
      getNav: () => rop2WorldNav,
      step: (dir, nowMs) => { clockMs = nowMs; return rop2IdleCursorStep(dir, nowMs); },
      pressOk: () => rop2IdlePressOk(),
      pendingOk: () => rop2WorldOkPending,
    };
  }`)(scope);
}

// S05-V01:
// - Cursor_pressOkKey @ 0x30c2c calls Cursor_checkObject @ 0x306fc (@0x30c50) BEFORE
//   Cursor_setCursorMot(100, 1, 0) (@0x30c60) and okLatch = 1 (@0x30c6c).
// - On SCR_M_64 (room 23), entry function 0 offset 14 executes op34(1, 0), opening door 1
//   at (103, 25, 10, 63) while door 0 is at (22, 48, 41, 69).
// - Confirming at world (108, 60) after 1 steady idle foot draw (halfToggle = 1) misses door 0
//   (Cursor_setBeforeCursor @ 0x308a8) and hits unlocked door 1 (Cursor_changeFootCursor @ 0x30c08),
//   clearing _iPlayMotCnt (@0x30178) and _isFastMotionSet (@0x30180) to 0 before OK motion 1 starts.
// - Cursor_drawCursor @ 0x30eb8 (@0x31098-0x31124) therefore draws [0,0,1,1,2,2,3,3,4,4,5]
//   and reaches terminal cell 5 on frame 11 (not frame 10).
test('S05-V01: keyboard OK on SCR_M_64 door 1 runs Cursor_checkObject before arming OK and completes on frame 11', () => withStrictOriginalRoP2(async () => {
  const boot = await bootPack2();
  boot.enterScene(64);
  const s = boot.session;
  settle(s);
  assert.equal(s.game.doors[1]?.state, 1, 'SCR_M_64 entry script opens door index 1');

  const latch = createRoP2KeyLatch();
  const dataset = {};
  const host = makePressOkHost(boot, latch, dataset);
  host.resetNav();

  // Move from start (140, 160) on room 23 (280x220, camX=20) to (108, 60):
  // two slow held steps left (-6 each -> 128), four unheld steps left (-5 each -> 108),
  // and twenty unheld steps up (-5 each -> 60).
  rop2GameFrameKeyPressed(latch, ROP2_KEY.LEFT, 1000, 1000);
  host.step(ROP2_DIR.LEFT, 1100);
  host.step(ROP2_DIR.LEFT, 1200);
  rop2GameFrameKeyReleased(latch);
  for (let i = 0; i < 4; i += 1) {
    host.step(ROP2_DIR.LEFT, 1400 + i * 50);
  }
  for (let i = 0; i < 20; i += 1) {
    host.step(ROP2_DIR.UP, 2000 + i * 50);
  }
  const nav = host.getNav();
  assert.deepEqual({ x: nav.cursor.x, y: nav.cursor.y }, { x: 108, y: 60 });
  assert.equal(nav.hover?.kind, 'door');
  assert.equal(nav.hover?.index, 1, 'cursor hovers unlocked door index 1 (door 0 missed)');
  assert.equal(boot.roomCursorVisual().type, 2, 'foot cursor is active over open door 1');
  assert.equal(boot.roomCursorVisual().halfToggle, 0);

  // Let one steady idle foot frame draw so _iPlayMotCnt (halfToggle) becomes odd (1),
  // and arm latch.fastMotion to verify Cursor_changeFootCursor @0x30180 clears it too.
  boot.advanceRoomTick();
  assert.equal(boot.roomCursorVisual().halfToggle, 1, 'one idle foot frame makes halfToggle odd');
  latch.fastMotion = true;

  const door1EventId = s.game.doors[1].eventId & 0xff;
  const pressResult = await host.pressOk();
  assert.equal(pressResult, `world:press:hotspot:key-ok:${door1EventId}`);

  const afterPressVis = boot.roomCursorVisual();
  assert.equal(afterPressVis.type, 2, 'remains foot cursor');
  assert.equal(afterPressVis.motion, 1, 'OK motion 1 is armed');
  assert.equal(afterPressVis.okLatch, 1, '+0x21 OK latch is set');
  assert.equal(afterPressVis.halfToggle, 0, 'Cursor_checkObject -> Cursor_changeFootCursor cleared halfToggle before OK motion');
  assert.equal(latch.fastMotion, false, 'Cursor_checkObject -> Cursor_changeFootCursor cleared fastMotion');

  const drawnCells = [];
  let doneFrame = -1;
  for (let frame = 1; frame <= 15; frame += 1) {
    drawnCells.push(boot.roomCursorVisual().cells[1]);
    boot.advanceRoomTick();
    if (boot.takeRoomCursorOkDone() === true) {
      doneFrame = frame;
      break;
    }
  }
  assert.equal(doneFrame, 11, 'OK animation completes on frame 11 (not 10)');
  assert.deepEqual(drawnCells, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5]);
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s05-r3-recenter-edge.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s05-r3-recenter-edge", async () => {
      const ROP2_NOKEY = __imp_0_ROP2_NOKEY;
const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

const APP_AST = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });

function hostFunction(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) {
      found = node;
      return;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  APP_AST.body.forEach(walk);
  assert.ok(found, `src/app.js must define ${name}`);
  return APP_SOURCE.slice(found.start, found.end);
}

async function bootPack2() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP2Boot({ renderer, fetchJson: async (name) => readJson(path.join(ASSETS, name)), href: 'http://localhost/?game=2' });
}

function makeRecenterHost(boot, latch, dataset) {
  let clockMs = 1000;
  const fnNames = [
    'rop2ResetWorldNav',
    'rop2BindNavToVmBlocks',
    'rop2WorldNavStale',
    'rop2PublishRoomCursor',
    'rop2PublishRoomCamera',
    'rop2PublishNavCursor',
    'rop2WorldObjects',
    'rop2WorldData',
    'rop2IdleCursorStep',
    'rop2IdlePressOk',
    'rop2RunWorldOkDone',
    'handleRoP2WorldTap',
  ];
  const fnBodies = fnNames.map((n) => hostFunction(n)).join('\n');
  const scope = {
    rop2: boot,
    rop2SceneBackdropId,
    rop2KeyLatch: latch,
    rop2Qm: { open: false },
    rop2QmPublish: () => {},
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldCameraPainted: null,
    rop2WorldOkLatch: null,
    rop2WorldOkSeq: 0,
    rop2WorldOkPending: null,
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
    rop2WorldAni: null,
    rop2SpriteDefCache: new Map(),
    rop2WorldCameraState: () => boot.session.camFx?.state ?? 0,
    rop2PublishWorldGate: () => {},
    rop2RepaintAfterTap: async () => {},
    rop2DrainWorldDispatch: async () => {},
    rop2MapViewRect,
    cursorInitRoP2,
    cursorRefreshRoP2,
    cursorHandoffRescanRoP2,
    cursorStepRoP2,
    hitTestRoP2,
    resolveWorldTapRoP2,
    rop2CursorMoveStep,
    rop2GameFrameKeyPressed,
    spriteResourceNames,
    parseSpriteRecord,
    ROP2_EDGE_NONE,
    ROP2_EVENT_NONE,
    ROP2_TRIGGER_ENTRY,
    ROP2_TRIGGER_OK,
    ROP2_NOKEY,
    ROP2_KEY,
    canvas: { dataset },
    Date: { now: () => clockMs },
    performance,
  };
  return new Function('scope', `with (scope) {
    ${fnBodies}
    return {
      resetNav: () => rop2ResetWorldNav(),
      getNav: () => rop2WorldNav,
      step: (dir, nowMs) => { clockMs = nowMs; return rop2IdleCursorStep(dir, nowMs); },
      pressOk: () => rop2IdlePressOk(),
      runOkDone: () => rop2RunWorldOkDone(),
      tap: (lx, ly) => handleRoP2WorldTap(lx, ly),
      isTapBusy: () => rop2SoftkeyTapBusy,
    };
  }`)(scope);
}

function drainSessionToIdle(session, limit = 2000) {
  for (let guard = 0; guard < limit; guard += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === null && session.funcQueue.length === 0 && (session.camFx?.state ?? 0) === 0) break;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'event script must finish');
  assert.equal(session.funcQueue.length, 0, 'function queue must drain');
  assert.equal(session.camFx.state, 0, 'camera state must return to 0');
}

function completeCursorOkAnimation(boot, host) {
  let frames = 0;
  let fired = false;
  while (frames < 30) {
    frames += 1;
    boot.advanceRoomTick();
    if (boot.takeRoomCursorOkDone() === true) {
      host.runOkDone();
      fired = true;
      break;
    }
  }
  assert.equal(fired, true, 'OK animation must complete and run Cursor_doingOkKey');
  return frames;
}

// S05-01 (ORIGINAL-BUG P2-S05-R3-01):
// - Cursor_moveCenter @ 0x311d0 stores recentered cursor+0xa/+0xc (@0x31224/@0x31254)
//   and tail-calls only Cursor_checkObject @ 0x306fc (@0x3125c), never Cursor_checkMapEdge.
// - Cursor_checkObject @ 0x306fc (@0x30734-0x30754) sees cursor[+0x1e] != 100, clears hover,
//   and returns early without clearing cursor[+0x1e] or switching out of the foot cursor.
// - Map_procCamera @ 0x60698 smooth-camera terminal (@0x60bc8-0x60be0) calls Cursor_moveCenter(1)
//   with no edge rescan, so Cursor_doingOkKey @ 0x30dd4 (@0x30dd8/@0x30e78) at the recentered
//   point re-dispatches the stale edge until an actual axis move/tap runs Cursor_checkMapEdge.
test('S05-01: smooth-camera recenter on SCR_M_51 preserves stale down edge and foot cursor until a real axis move', () => withStrictOriginalRoP2(async () => {
  const boot = await bootPack2();
  boot.enterScene(51);
  const s = boot.session;
  drainSessionToIdle(s);

  // Shipped SCR_M_51 intermediate puzzle state: function 25 offset 59 sets switch 234 = 1
  // while holding the metal plate, causing condition 1 on down-edge event 1 to select
  // function 6 (op2(175, 175, 5) + 3 blocked-retreat dialogue lines).
  setSwitchEvent(s.game, 234, 1);

  const latch = createRoP2KeyLatch();
  const dataset = {};
  const host = makeRecenterHost(boot, latch, dataset);
  host.resetNav();

  // Move cursor to (80, 210) on the down edge (cameraX = 0) via real keypad steps:
  // start is (120, 160); step left to x <= 84 and down to y >= 210.
  let t = 1000;
  while (host.getNav().cursor.x > 80) {
    rop2GameFrameKeyPressed(latch, ROP2_KEY.LEFT, t, t);
    host.step(ROP2_DIR.LEFT, t);
    rop2GameFrameKeyReleased(latch);
    t += 600;
  }
  while (host.getNav().cursor.y < 210) {
    rop2GameFrameKeyPressed(latch, ROP2_KEY.DOWN, t, t);
    host.step(ROP2_DIR.DOWN, t);
    rop2GameFrameKeyReleased(latch);
    t += 600;
  }
  const beforeOk = host.getNav();
  assert.equal(beforeOk.camera.x, 0);
  assert.equal(beforeOk.cursor.y >= 210, true, 'cursor reached the down-edge band');
  assert.equal(beforeOk.cursor.edgeDir, ROP2_DIR.DOWN, 'down edge (1) is latched');
  assert.equal(boot.roomCursorVisual().type, 2, 'foot cursor is active on the down edge');

  // Confirm the down edge -> runs SCR_M_51 function 6 -> op2(175, 175, 5) moves cameraX to 55
  // and Map_procCamera @ 0x60bd0 calls Cursor_moveCenter(1), recentering cursor to (175, 160).
  const firstPress = await host.pressOk();
  assert.equal(firstPress, 'world:press:edge:key-ok:1');
  completeCursorOkAnimation(boot, host);
  await new Promise((resolve) => setTimeout(resolve, 0));
  drainSessionToIdle(s);

  const navAfterRecenter = host.getNav();
  const curAfterRecenter = navAfterRecenter.cursor;
  assert.deepEqual(navAfterRecenter.camera, { x: 55, y: 0 }, 'op2(175,175,5) scrolled cameraX to 55');
  assert.deepEqual({ x: curAfterRecenter.x, y: curAfterRecenter.y }, { x: 175, y: 160 }, 'Cursor_moveCenter(1) recentered cursor to (175,160)');
  assert.equal(curAfterRecenter.edgeDir, ROP2_DIR.DOWN, 'Cursor_moveCenter preserves stale edgeDir=1 at recentered (175,160)');
  assert.equal(navAfterRecenter.hover?.latched, false, 'Cursor_checkObject @0x30734-0x30754 early-returns under retained edge without latching ani hotspot 8');
  assert.equal(boot.roomCursorVisual().type, 2, 'foot cursor survives camera recentering');

  // Pressing OK at recentered (175, 160) re-dispatches the retained down-edge retreat (trigger 255 / event 1),
  // NOT shipped ani hotspot 8 under (175, 160).
  const secondPress = await host.pressOk();
  assert.equal(secondPress, 'world:press:edge:key-ok:1', 'OK at recentered (175,160) dispatches retained edge event 1');
  completeCursorOkAnimation(boot, host);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(s.wait !== null || s.camFx.state !== 0, true, 'retained edge event 1 ran function 6 again');
  drainSessionToIdle(s);

  // Now perform a real axis movement (Cursor_moveX/Y tail runs Cursor_checkMapEdge + Cursor_checkObject):
  // stepping 6 px left from (175, 160) to (169, 160) clears the stale edge, restores examine cursor,
  // and stepping back right to (175, 160) selects shipped ani hotspot 8.
  t += 600;
  rop2GameFrameKeyPressed(latch, ROP2_KEY.LEFT, t, t);
  host.step(ROP2_DIR.LEFT, t);
  rop2GameFrameKeyReleased(latch);
  assert.equal(host.getNav().cursor.edgeDir, ROP2_EDGE_NONE, 'real axis step runs checkMapEdge and clears stale edgeDir to 100');
  assert.equal(boot.roomCursorVisual().type, 0, 'real axis step restores examine cursor');

  t += 600;
  rop2GameFrameKeyPressed(latch, ROP2_KEY.RIGHT, t, t);
  host.step(ROP2_DIR.RIGHT, t);
  rop2GameFrameKeyReleased(latch);
  assert.deepEqual({ x: host.getNav().cursor.x, y: host.getNav().cursor.y }, { x: 175, y: 160 });
  assert.equal(host.getNav().cursor.edgeDir, ROP2_EDGE_NONE);
  assert.equal(host.getNav().hover?.latched, true, 'after edge clears, (175,160) latches shipped ani hotspot 8');
  assert.equal(host.getNav().hover?.eventId, 8);
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s05-r3-touch-axis-visual.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s05-r3-touch-axis-visual", async () => {
      const ROP2_NOKEY = __imp_0_ROP2_NOKEY;
const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const APP_AST = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function hostFunction(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) {
      found = node;
      return;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  APP_AST.body.forEach(walk);
  assert.ok(found, `src/app.js must define ${name}`);
  return APP_SOURCE.slice(found.start, found.end);
}

async function bootPack2() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP2Boot({ renderer, fetchJson: async (name) => readJson(path.join(ASSETS, name)), href: 'http://localhost/?game=2' });
}

function settle(session, limit = 2000) {
  for (let i = 0; i < limit && !(session.wait === null && session.funcQueue.length === 0); i += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

function makeTouchHost(boot, latch, dataset) {
  let clockMs = 1000;
  const fnNames = [
    'rop2ResetWorldNav',
    'rop2BindNavToVmBlocks',
    'rop2WorldNavStale',
    'rop2PublishRoomCursor',
    'rop2PublishRoomCamera',
    'rop2PublishNavCursor',
    'rop2WorldObjects',
    'rop2WorldData',
    'rop2IdleCursorStep',
    'handleRoP2WorldTap',
  ];
  const fnBodies = fnNames.map((n) => hostFunction(n)).join('\n');
  const scope = {
    rop2: boot,
    rop2SceneBackdropId,
    rop2KeyLatch: latch,
    rop2Qm: { open: false },
    rop2QmPublish: () => {},
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldCameraPainted: null,
    rop2WorldOkLatch: null,
    rop2WorldOkSeq: 0,
    rop2WorldOkPending: null,
    rop2WorldAni: null,
    rop2SpriteDefCache: new Map(),
    rop2WorldCameraState: () => boot.session.camFx?.state ?? 0,
    rop2PublishWorldGate: () => {},
    rop2RepaintAfterTap: async () => {},
    rop2MapViewRect,
    cursorInitRoP2,
    cursorRefreshRoP2,
    cursorHandoffRescanRoP2,
    cursorStepRoP2,
    hitTestRoP2,
    resolveWorldTapRoP2,
    rop2CursorMoveStep,
    rop2GameFrameKeyPressed,
    spriteResourceNames,
    parseSpriteRecord,
    ROP2_EDGE_NONE,
    ROP2_EVENT_NONE,
    ROP2_TRIGGER_ENTRY,
    ROP2_TRIGGER_OK,
    ROP2_NOKEY,
    ROP2_KEY,
    canvas: { dataset },
    Date: { now: () => clockMs },
    performance,
  };
  return new Function('scope', `with (scope) {
    ${fnBodies}
    return {
      resetNav: () => rop2ResetWorldNav(),
      getNav: () => rop2WorldNav,
      step: (dir, nowMs) => { clockMs = nowMs; return rop2IdleCursorStep(dir, nowMs); },
      tap: (lx, ly) => handleRoP2WorldTap(lx, ly),
    };
  }`)(scope);
}

// S05-02:
// - GameFrame_checkTouchPoint @ 0x42e5c runs Cursor_forTouchMoveY @ 0x315fc (@0x42ef0)
//   to completion (Cursor_moveY @ 0x31364 tail: checkMapEdge @ 0x313a8 + checkObject @ 0x313b0)
//   before calling Cursor_forTouchMoveX @ 0x321a4 (@0x42f5c, Cursor_moveX @ 0x316b0 tail:
//   checkMapEdge @ 0x316f4 + checkObject @ 0x316fc).
// - When intermediate (oldX, newY) hits an unlocked door, Cursor_changeFootCursor @ 0x30108
//   (@0x30140-0x30180) saves motion 2/3, enters foot cursor, zeroes _iPlayMotCnt (halfToggle)
//   and clears _isFastMotionSet (keyLatch.fastMotion); the subsequent X move off the door runs
//   Cursor_setBeforeCursor @ 0x30424 (@0x304a4-0x304b0) -> Cursor_setCursorMot, restoring
//   the held motion and restarting examine cells[0] at 0.
test('S05-02: world tap applies intermediate Y-move foot transition before X-move restore on SCR_M_00', () => withStrictOriginalRoP2(async () => {
  const boot = await bootPack2();
  boot.enterScene(0);
  const s = boot.session;
  settle(s);

  // Unlock SCR_M_00 door 0 (58, 58, 19, 51) by executing shipped function 6 offset 40 op34(0, 0).
  const mapsJson = readJson(path.join(ASSETS, 'maps.json'));
  const sc0 = mapsJson.scenes.find((sc) => sc.id === 0);
  const rawFn6 = sc0.functions.chunks.find((c) => c.id === 6);
  const fn6Instructions = decodeRoP2Function(rawFn6.hex);
  const openDoorIns = fn6Instructions.find((ins) => ins.offset === 40 && ins.opcode === 34);
  assert.ok(openDoorIns, 'SCR_M_00 function 6 offset 40 is opcode 34(0, 0)');
  s.execute({ id: 6, pc: 0, instructions: [openDoorIns] }, openDoorIns);
  assert.equal(s.game.doors[0].state, 1, 'door 0 (58,58,19,51) is unlocked');

  const latch = createRoP2KeyLatch();
  const dataset = {};
  const host = makeTouchHost(boot, latch, dataset);
  host.resetNav();

  // SCR_M_00 entry script leaves the cursor at (160, 160). Two unheld steps (-5 each -> 150),
  // then hold LEFT for one slow step (-6 -> 144) and nine fast steps past 500 ms (-9 each -> 63),
  // landing at (63, 160) with motion = 2 and fastMotion = true while LEFT remains held in latch.
  host.step(ROP2_DIR.LEFT, 800);
  host.step(ROP2_DIR.LEFT, 900);
  rop2GameFrameKeyPressed(latch, ROP2_KEY.LEFT, 1000, 1000);
  host.step(ROP2_DIR.LEFT, 1100);
  for (let i = 0; i < 9; i += 1) {
    host.step(ROP2_DIR.LEFT, 1600 + i * 50);
    if (i >= 1 && i <= 2) boot.advanceRoomTick();
  }
  assert.deepEqual({ x: host.getNav().cursor.x, y: host.getNav().cursor.y }, { x: 63, y: 160 });
  assert.equal(latch.fastMotion, true, 'held direction entered fast-motion mode');
  const visBeforeTap = boot.roomCursorVisual();
  assert.equal(visBeforeTap.motion, 2, 'examine cursor is in held-move motion 2');
  assert.equal(visBeforeTap.cells[0], 1, 'examine cell advanced to 1 before tap');
  assert.equal(visBeforeTap.halfToggle & 1, 1, 'half-rate counter is odd before tap');

  // Tap logical (200, 170): showY=90 maps intermediate Y to (63, 80) inside unlocked door 0 (58,58,19,51),
  // then X moves to (200, 80) over shipped zone eventId 6 while the held key refuses the touch's -5.
  const tapResult = await host.tap(200, 170);
  assert.equal(tapResult, 'world:move:latch-busy');
  assert.deepEqual({ x: host.getNav().cursor.x, y: host.getNav().cursor.y }, { x: 200, y: 80 });
  assert.equal(host.getNav().hover?.kind, 'zone');
  assert.equal(host.getNav().hover?.eventId, 6);

  const visAfterTap = boot.roomCursorVisual();
  assert.equal(visAfterTap.type, 0, 'X move restored examine cursor after intermediate foot cursor');
  assert.equal(visAfterTap.motion, 2, 'X move restored saved held-move motion 2');
  assert.equal(visAfterTap.hover, 1, 'final position hovers zone 6');
  assert.equal(visAfterTap.cells[0], 0, 'intermediate foot -> setBeforeCursor restarted examine cell at 0');
  assert.equal(visAfterTap.halfToggle, 0, 'intermediate Cursor_changeFootCursor cleared half-rate phase to 0');
  assert.equal(latch.fastMotion, false, 'intermediate Cursor_changeFootCursor cleared fast-motion flag to false');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s05-r4-01-unmapped-save-notice-key.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s05-r4-01-unmapped-save-notice-key", async () => {
      const APP_SRC = __imp_1_APP_SRC;
/** S05-01: Unmapped keyboard keys dismiss quick-save and collection-save notices.
 *
 *  Native reference:
 *  - classes.dex MainActivity.toWipiKey (code_off 0x3d634) / dispatchKeyEvent (0x3d574):
 *    toWipiKey maps only Android keycodes 7..23, Back=4, and Enter=66; default returns 0.
 *    dispatchKeyEvent tests that result at 0x3d5b6 and goes to Activity.dispatchKeyEvent
 *    at 0x3d5ec without queueKey when 0. Shift=59, A=29 and Tab=61 never call the guest.
 *  - libroomofprey2.arm32 QuikSave_KeyPressed @0x45a8c:
 *    0x45aa4 checks _saveStep == 1 (cmp r2, #1; beq 0x45ab0; pop {r4, pc}).
 *    0x45ad8 calls GameFrame_SetElementFunc, then 0x45ad4 closes the popup via
 *    MenuFrame_keyPressPopupMsg(-5). An unmapped Android key never reaches this function.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

function branchTarget(buf, va) {
  const instr = buf.readUInt32LE(vaOff(buf, va));
  const op = instr & 0x0f000000;
  if (op === 0x0b000000 || op === 0x0a000000) {
    let imm = instr & 0x00ffffff;
    if (imm & 0x00800000) imm |= 0xff000000;
    return (va + 8 + (imm << 2)) >>> 0;
  }
  return null;
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.readFileSync(BIN_PATH);

test('S05-01 native words: QuikSave_KeyPressed @0x45a8c accepts callbacks only when _saveStep == 1', () => {
  // QuikSave_KeyPressed @0x45a8c
  // 0x45aa4: cmp r2, #1
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x45aa4)), 0xe3520001, 'cmp r2, #1 @0x45aa4');
  // 0x45aa8: beq #0x45ab0
  assert.equal(branchTarget(BIN, 0x45aa8), 0x45ab0, 'beq #0x45ab0 @0x45aa8');
  // 0x45aac: pop {r4, pc} (early return when step != 1)
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x45aac)), 0xe8bd8010, 'pop {r4, pc} @0x45aac');

  // ordinary save branch: 0x45ad8 calls GameFrame_SetElementFunc @0x432f4
  assert.equal(branchTarget(BIN, 0x45ad8), 0x432f4, 'bl GameFrame_SetElementFunc @0x45ad8');
  // 0x45ad4: b MenuFrame_keyPressPopupMsg @0x614b4 with r0 = -5 (mvn r0, #4 @0x45acc)
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x45acc)), 0xe3e00004, 'mvn r0, #4 @0x45acc');
  assert.equal(branchTarget(BIN, 0x45ad4), 0x614b4, 'b MenuFrame_keyPressPopupMsg @0x45ad4');
});

test('S05-01 host production route: unmapped keyboard keys do not dismiss quick-save completion notice', () => {
  let worldSaveStep = 1; // save completed notice (_saveStep == 1)
  let collSaveStep = 0;
  let popupsPublished = [];

  const scope = {
    rop2InputLive: () => true,
    rop2Host: { audio: { noteGesture() {}, handle() {} } },
    rop2MenuKeyConsumed: false,
    gate: { isCurrent: () => true },
    token: 1,
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: true,
    rop2: { dialogueInputBlocked: () => false, isScenePaintPending: () => false, session: { wait: null } },
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2KeyLatch: { code: 0 },
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    canvas: { dataset: {} },
    saveFlowGate,
    saveFlowSelect,
    publishRoP2SavePopup: (p) => { popupsPublished.push(p); },
    installRoP2DefaultFrameRate: () => {},
    get rop2WorldSaveStep() { return worldSaveStep; },
    set rop2WorldSaveStep(v) { worldSaveStep = v; },
    get rop2CollSaveStep() { return collSaveStep; },
    set rop2CollSaveStep(v) { collSaveStep = v; },
  };

  const modalInputSrc = extractFunction(APP_SRC, 'rop2WorldSaveModalInput');
  const keydownSrc = extractRoP2KeydownListener(APP_SRC);

  const runner = new Function('scope', `with (scope) {
    ${modalInputSrc}
    const listener = ${keydownSrc};
    return {
      fire: (key) => {
        let prevented = false;
        let stopped = false;
        listener({
          key,
          target: null,
          preventDefault: () => { prevented = true; },
          stopPropagation: () => { stopped = true; },
        });
        return { prevented, stopped };
      },
      touchAck: () => rop2WorldSaveModalInput(),
      getStep: () => rop2WorldSaveStep,
      getCollStep: () => rop2CollSaveStep,
    };
  }`)(scope);

  // 1. Shift key is unmapped in toWipiKey (classes.dex returns 0).
  assert.equal(rop2NativeKeyForBrowserKey('Shift', { numpad: true }), null);
  const shiftRes = runner.fire('Shift');
  assert.equal(runner.getStep(), 1, 'Shift must not dismiss the quick-save completion notice');
  assert.equal(shiftRes.prevented, false, 'unmapped key is not swallowed/prevented');

  // 2. Letter 'a' is unmapped in toWipiKey.
  assert.equal(rop2NativeKeyForBrowserKey('a', { numpad: true }), null);
  runner.fire('a');
  assert.equal(runner.getStep(), 1, 'letter "a" must not dismiss the quick-save completion notice');

  // 3. Tab key is unmapped in toWipiKey.
  assert.equal(rop2NativeKeyForBrowserKey('Tab', { numpad: true }), null);
  runner.fire('Tab');
  assert.equal(runner.getStep(), 1, 'Tab must not dismiss the quick-save completion notice');

  // 4. Mapped phone key (Enter) acknowledges and closes the notice.
  assert.notEqual(rop2NativeKeyForBrowserKey('Enter', { numpad: true }), null);
  const enterRes = runner.fire('Enter');
  assert.equal(runner.getStep(), 0, 'Enter acknowledges and closes the quick-save completion notice');
  assert.equal(enterRes.prevented, true, 'mapped key acknowledges and is consumed');

  // 5. Touch acknowledgement path (rop2SaveTouchFrameHead @0x45a78 -> rop2WorldSaveModalInput):
  worldSaveStep = 1;
  const touchAcked = runner.touchAck();
  assert.equal(touchAcked, true, 'touch acknowledges quick-save completion notice');
  assert.equal(runner.getStep(), 0, 'notice dismissed after touch acknowledgement');

  // 6. Test collection save notice (_saveStep == 1)
  worldSaveStep = 0;
  collSaveStep = 1;
  popupsPublished = [];

  runner.fire('Shift');
  assert.equal(runner.getCollStep(), 1, 'Shift must not dismiss collection save notice');

  runner.fire('Tab');
  assert.equal(runner.getCollStep(), 1, 'Tab must not dismiss collection save notice');

  runner.fire('Enter');
  assert.equal(runner.getCollStep(), 0, 'Enter acknowledges and closes collection save notice');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s05-r4-02-idle-show-clock-sample.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s05-r4-02-idle-show-clock-sample", async () => {
      const APP_SRC = __imp_1_APP_SRC;
/** S05-02: Idle-room Hide and Show collapse distinct clock samples.
 *
 *  Native reference:
 *  - GameFrame_ShowNotify @0x43138:
 *      0x43140 bl SM_PlayBg(1) @0x71618
 *      0x43144 mov r0, #0
 *      0x43148 bl GameFrame_PlaytimePause @0x42f98
 *      0x4314c mov r0, #0
 *      0x43154 b  GameFrame_TimerPause @0x430c0
 *  - GameFrame_PlaytimePause @0x42f98:
 *      0x42fc8 bl MC_knlCurrentTime @0x79b6c
 *      0x42fcc strd r0, r1, [r5, #0x30] (anchors playtime resume)
 *  - GameFrame_TimerPause @0x430c0:
 *      0x430f4 bl MC_knlCurrentTime @0x79b6c
 *      0x430f8 strd r0, r1, [r4, #0x18] (anchors chapter timer resume)
 *  - MC_knlCurrentTime @0x79b6c -> MIDASKernelManager::currentTime @0x80a14:
 *      0x80a20 bl ftime PLT @0x1d89c
 *    Fresh host time is sampled for each pause/resume edge.
 *  - GameFrame_getCurRemainTime @0x43058 running arm:
 *      0x4308c ldrd r6, r7, [r0, #0x10] (limit)
 *      0x43090 ldrd r8, sb, [r0, #0x18] (start anchor)
 *      0x43094 bl MC_knlCurrentTime @0x79b6c
 *      0x43098 ldrd r4, r5, [r4, #0x20] (accum bank)
 *      0x4309c adds r2, r8, r6 (start + limit)
 *      0x430a4 subs r2, r2, r4 (- accum)
 *      0x430ac subs r2, r2, r0 (- currentTime)
 *    Returns limit + start - accum - currentTime.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

function branchTarget(buf, va) {
  const instr = buf.readUInt32LE(vaOff(buf, va));
  const op = instr & 0x0f000000;
  if (op === 0x0b000000 || op === 0x0a000000) {
    let imm = instr & 0x00ffffff;
    if (imm & 0x00800000) imm |= 0xff000000;
    return (va + 8 + (imm << 2)) >>> 0;
  }
  return null;
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.readFileSync(BIN_PATH);

test('S05-02 native words: GameFrame_ShowNotify calls GameFrame_PlaytimePause then GameFrame_TimerPause, each sampling MC_knlCurrentTime', () => {
  // GameFrame_ShowNotify @0x43138
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x4313c)), 0xe3a00001, 'mov r0, #1 @0x4313c');
  assert.equal(branchTarget(BIN, 0x43140), 0x71618, 'bl SM_PlayBg @0x43140');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x43144)), 0xe3a00000, 'mov r0, #0 @0x43144');
  assert.equal(branchTarget(BIN, 0x43148), 0x42f98, 'bl GameFrame_PlaytimePause @0x43148');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x4314c)), 0xe3a00000, 'mov r0, #0 @0x4314c');
  assert.equal(branchTarget(BIN, 0x43154), 0x430c0, 'b GameFrame_TimerPause @0x43154');

  // GameFrame_PlaytimePause @0x42f98 resume arm (r0 == 0 @0x42fc8) calls MC_knlCurrentTime
  assert.equal(branchTarget(BIN, 0x42fc8), 0x79b6c, 'bl MC_knlCurrentTime @0x42fc8 in GameFrame_PlaytimePause resume');
  // strd r0, r1, [r5, #0x30] @0x42fcc
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x42fcc)), 0xe1c503f0, 'strd r0, r1, [r5, #0x30] @0x42fcc');

  // GameFrame_TimerPause @0x430c0 resume arm (r0 == 0 @0x430f4) calls MC_knlCurrentTime
  assert.equal(branchTarget(BIN, 0x430f4), 0x79b6c, 'bl MC_knlCurrentTime @0x430f4 in GameFrame_TimerPause resume');
  // strd r0, r1, [r4, #0x18] @0x430f8
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x430f8)), 0xe1c401f8, 'strd r0, r1, [r4, #0x18] @0x430f8');

  // GameFrame_getCurRemainTime @0x43058 running arm reads MC_knlCurrentTime and calculates limit + start - accum - now
  assert.equal(branchTarget(BIN, 0x43094), 0x79b6c, 'bl MC_knlCurrentTime @0x43094 in GameFrame_getCurRemainTime');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x4309c)), 0xe0982006, 'adds r2, r8, r6 @0x4309c (start + limit)');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x430a4)), 0xe0522004, 'subs r2, r2, r4 @0x430a4 ((start + limit) - accum)');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x430ac)), 0xe0522000, 'subs r2, r2, r0 @0x430ac (((start + limit) - accum) - now)');
});

test('S05-02 host production route: idle app-show samples playtime and chapter timer independently in native order', async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = null;
  session.game.playTimeMs = 500000;
  session.game.timer2 = {
    limitMs: 600000,
    elapsedMs: 500000,
    paused: true,
    loaded: true,
    tickAlarmMinutes: 8,
    tickAlarmEventId: 17,
  };

  const callLog = [];
  const samples = [
    1000003, // playtimeResumeNow (PlaytimePause(0) @0x42fc8)
    1000007, // timerResumeNow (TimerPause(0) @0x430f4)
    1000008, // MC_knlSetTimer arm @0x79bb4 (fresh read, due 1000018)
    1000000, // timerLoop gate @0x80a6c; 1000010 is not > 1000018
    1001000, // hideNow (PlaytimePause(1))
    1001004, // timerPauseNow (TimerPause(1))
    1001100, // extra / fallback
  ];
  let sampleIdx = 0;
  const mockDate = {
    now: () => {
      const val = samples[sampleIdx] ?? 1001100;
      sampleIdx += 1;
      return val;
    },
  };

  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2AppHidden: true,
    rop2HostBoundary: null,
    rop2ResumeInputHeld: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2FrameBusy: false,
    getRoP2FrameSliceMs: () => 50,
    rop2GameSlice: () => true,
    rop2AccrueInheritedMenuPlaytime: () => {},
    rop2MenuInheritsPlaytime: () => false,
    rop2ResumeInputFrameDone: () => {},
    rop2GameStarted: true,
    rop2Mini: null,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2OptOverlay: null,
    rop2EventHiddenAt: null,
    rop2MiniHiddenAt: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    renderer: { presentation: { invalidate() {} } },
    hostCtx: { gameTickMs: 50 },
    setRoP2FrameSliceMs: () => {},
    canvas: { dataset: {} },
    rop2Host: { title: { showNotify() {}, hideNotify() {} }, audio: { resume() {}, suspend() {} } },
    rop2: {
      session,
      gameplayResumeAt: 0,
      lastClockSampleAt: 0,
      selectClockSampleAt: 0,
      chapterClockSampleAt: 0,
      playtimePaused: true,
      appHidden: true,
      collSaveBusy: false,
    },
    rop2VmFn: (name) => {
      callLog.push(name);
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`rop2 world input MISSING: ${name}`);
      return fn;
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
  };

  const showSrc = extractFunction(APP_SRC, 'rop2OnAppShow');
  const hideSrc = extractFunction(APP_SRC, 'rop2OnAppHide');
  const frameSrc = extractFunction(APP_SRC, 'rop2FrameOwnerOnce');
  const runner = new Function('scope', `with (scope) {
    ${showSrc};
    ${hideSrc};
    ${frameSrc};
    return { show: rop2OnAppShow, hide: rop2OnAppHide, frame: rop2FrameOwnerOnce };
  }`)(scope);

  runner.show();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  await runner.frame(1000000);

  // Playtime resumed first at sample 1000003 (PlaytimePause(0))
  assert.equal(scope.rop2.gameplayResumeAt, 1000003, 'rop2.gameplayResumeAt receives separate playtime sample');
  assert.equal(scope.rop2.playtimePaused, false, 'playtime is unpaused');

  // Chapter timer resumed second at sample 1000007 (TimerPause(0))
  assert.equal(scope.rop2.chapterClockSampleAt, 1000007, 'rop2.chapterClockSampleAt receives separate chapter sample');
  assert.equal(session.game.timer2.paused, false, 'chapter timer is unpaused');

  // Now perform Hide:
  runner.hide();

  // Playtime accrued: 1001000 - 1000003 = 997 ms (500000 + 997 = 500997 ms)
  assert.equal(session.game.playTimeMs, 500997, 'playtime accrued using distinct playtime resume anchor');

  // Chapter timer accrued: 1001004 - 1000007 = 997 ms (500000 + 997 = 500997 ms)
  // If chapStart had fallen back to gameplayResumeAt (1000003), it would be 1001004 - 1000003 = 1001 ms.
  assert.equal(session.game.timer2.elapsedMs, 500997, 'chapter timer accrued using distinct chapter resume anchor');
});

function extractDeclarations(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) {
    if (!found.has(name)) throw new Error(`missing function ${name} in src/app.js`);
  }
  return found;
}

const HOST_FN_NAMES = [
  'rop2VmFn',
  'rop2PollRoomTimerAfterInput',
  'rop2MenuInheritsPlaytime',
  'rop2AccrueInheritedMenuPlaytime',
  'openRoP2NativeMenu',
  'rop2GameSlice',
  'rop2PaintFrame',
  'rop2FrameOwnerOnce',
  'rop2Pump',
  'rop2OnAppHide',
  'rop2OnAppShow',
];
const HOST_DECLS = extractDeclarations(APP_SRC, HOST_FN_NAMES);

const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));
const imgDims = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));

async function flushMicrotasks(turns = 12) {
  for (let i = 0; i < turns; i += 1) {
    await Promise.resolve();
  }
}

function createRoomPollHarness({ sceneId = 26, startClock = 1000 } = {}) {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(sceneId);

  let clock = startClock;
  const canvas = { dataset: {} };
  const keyLatch = createRoP2KeyLatch();

  const rop2 = {
    session,
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    frameSampleAt: 0,
    selectClockSampleAt: 0,
    chapterClockSampleAt: 0,
    lastSliceMs: 0,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    syncSceneFromVm: () => {},
    noteGameFrameSetElement: () => {},
    noteEventReturnFrame: () => {},
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
  };

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    Boolean,
    Promise,
    JSON,
    Error,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer: { present: () => {} },
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2Host: {
      pendingLoadWhat3: null,
      audio: { handle: () => {}, suspend: () => {}, resume: () => {} },
      title: {
        tick: () => {},
        status: () => ({ mounted: false }),
        hideNotify: () => {},
        showNotify: () => {},
        networkHide: () => {},
        flushHostFrameTail: () => {},
      },
      select: { tick: () => {} },
      acquisition: { tick: () => {} },
      gameover: { stepFrame: () => {}, status: () => ({ mounted: false, playtimePaused: false }) },
      credits: { stepFrame: () => {}, status: () => ({ mounted: false }) },
    },
    rop2CollectionHub: { tick: () => {}, status: () => ({ mounted: false, artPending: false }) },
    rop2Menu: {
      isOpen: () => false,
      open: () => {},
      close: () => {},
      snapshot: () => ({ overview: true, installed: null, tab: 0, selectPopup: false }),
      syncExternal: () => {},
      advanceNetManage: () => {},
      networkHide: () => {},
    },
    rop2Qm: { open: false },
    rop2QmTick: () => {},
    rop2QuickMenuArtBlocked: () => false,
    rop2KeyLatch: keyLatch,
    rop2TakeTouchPoint,
    rop2HostBoundary: { flush: () => {} },
    rop2AppHidden: false,
    rop2GameStarted: true,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2EventReturnFrame: false,
    rop2FirstDrawPending: false,
    rop2MenuClosedRepaintPending: false,
    rop2MenuAnimPending: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldOkDue: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2OptOverlay: null,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2FrameBusy: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2RepaintChain: Promise.resolve(),
    rop2MenuArt: {},
    globalFrame: 0,
    ROP2_DRAW_BACK: { closed: 400 },
    rop2DrawBackLineY: 400,
    rop2DrawBackOpen: () => {},
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2MenuRenderTailTouch: () => {},
    renderRoP2MenuFrame: async () => {},
    ensureRoP2MenuArt: async () => ({}),
    rop2KeywordAccessBytes: () => [0, 0, 0, 2],
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    setRoP2NetworkCadence: () => {},
    requestAnimationFrame: () => {},
    rop2RepaintAfterTap: () => Promise.resolve(session.snapshot()),
    rop2RepaintScheduled: () => Promise.resolve(session.snapshot()),
    paintRoP2Overlays: () => {},
    paintRoP2RoomTimerHud: () => {},
    rop2EventTouchFrameHead: () => {},
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (cursor) => ({ cursor, edgeDir: -1, hover: null }),
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone: () => {},
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext(HOST_FN_NAMES.map((n) => HOST_DECLS.get(n)).join('\n\n'), sandbox);

  return {
    session,
    sandbox,
    rop2,
    pumpAt: async (ms) => {
      clock = ms;
      sandbox.rop2Pump();
      await flushMicrotasks();
    },
    hideAt: (ms) => {
      clock = ms;
      sandbox.rop2OnAppHide();
    },
    showAt: (ms) => {
      clock = ms;
      sandbox.rop2OnAppShow();
    },
  };
}

test('S05-02 host production route: Show carries independently sampled anchors into first gameplay frame, preserving chapter remaining time until deadline expiry', async () => {
  const epoch = 1700000000000;
  const h = createRoomPollHarness({ sceneId: 26, startClock: epoch + 1000 });
  let t = epoch + 1000;
  for (let i = 0; i < 500; i += 1) {
    if (h.session.wait === 'dialogue') h.session.requestDialogueAdvance(() => true);
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else if (h.session.wait === 'select') h.session.respondSelect(0);
    await h.pumpAt(t);
    if (h.session.wait === null && !h.session.funcQueue.length && i > 0) break;
    t += 50;
  }
  assert.equal(h.session.wait, null, 'shipped scene 26 settles to idle');
  assert.equal(h.session.funcQueue.length, 0);

  Object.assign(h.session.game.timer2, {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 599900,
    paused: true,
    tickAlarmMinutes: 0,
    tickAlarmEventId: 0,
  });
  h.session.game.playTimeMs = 599900;
  h.session.playTimePaused = true;
  h.rop2.playtimePaused = true;
  h.sandbox.rop2AppHidden = true;
  h.rop2.appHidden = true;

  // PlaytimePause @0x42fc8, TimerPause @0x430f4, MC_knlSetTimer @0x79bb4 and
  // timerLoop @0x80a6c each read the clock. Arm and gate stay on the chapter
  // sample so this call rejects; the pump below is the first admitted frame.
  const showReads = [epoch + 1000000, epoch + 1000003, epoch + 1000003, epoch + 1000003];
  let now = epoch + 1000100;
  h.sandbox.Date = { now: () => (showReads.length ? showReads.shift() : now) };

  // Production Show:
  h.showAt(epoch + 1000000);
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  await h.sandbox.rop2FrameOwnerOnce(epoch + 1000000);
  assert.equal(h.rop2.gameplayResumeAt, epoch + 1000000, 'playtime resume anchor stamped at show');
  assert.equal(h.rop2.chapterClockSampleAt, epoch + 1000003, 'chapter resume anchor stamped at show');

  // First post-resume pump at now = epoch + 1000100 (100 ms after showAt, 97 ms after chapter anchor):
  await h.pumpAt(now);

  const remaining = h.session.game.timer2.limitMs - h.session.game.timer2.elapsedMs;
  // Native rule (GameFrame_getCurRemainTime @0x43058):
  // limit (600000) + chapterAnchor (1000003) - bank (599900) - now (1000100) = 3 ms.
  assert.equal(remaining, 3, 'first resumed frame must retain the native chapter anchor (3 ms remaining)');
  assert.equal(h.session.wait, null, 'world input remains active on first frame with 3 ms remaining');
  assert.equal(h.session.funcQueue.length, 0, 'no timeout sequence dispatched early');

  // Advance to next frame past expiry deadline (now = epoch + 1000150):
  now = epoch + 1000150;
  await h.pumpAt(now);
  const remainingAtExpiry = h.session.game.timer2.limitMs - h.session.game.timer2.elapsedMs;
  assert.ok(remainingAtExpiry <= 0, 'chapter timer reaches expiry at anchor + deadline');
  assert.equal(h.session.wait, 'screenFx', 'timer expiry dispatches scene 26 func 35 fade screenFx');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s05-r5-01-situ-key-pause-sample.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s05-r5-01-situ-key-pause-sample", async () => {
      const ROP2_NOKEY = __imp_2_ROP2_NOKEY;
/** S05-01 (round 5) — Situation-key (`*`) pause banks chapter time through a
 *  fresh pause sample before testing `_isSituOn`.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_KeyProc @0x44d3c:
 *     0x44e84 (index 0x2a + 0x10 = 0x3a): `b #0x44f94`
 *     0x44f94 `mov r0, #1`; 0x44f98 `bl GameFrame_TimerPause` (@0x430c0) BEFORE
 *     0x44fa4 `ldrb r3, [r3]` (`_isSituOn`) and 0x44fac `bne #0x45038`
 *     (0x45038..0x45040 `EventMgr_checkAndDoEvent(-1, 11)`).
 *   - GameFrame_TimerPause @0x430c0:
 *     For a positive 64-bit timer (`limitMs > 0`) transitioning `paused` 0 -> 1,
 *     0x430ec stores `paused = 1`, 0x43104 calls `MC_knlCurrentTime` (@0x79b6c),
 *     and 0x4310c..0x4311c banks `accumulated + now - anchor` into `[r4, #0x20]`.
 *   - GameData_setSwitchSitu @0x41b8c:
 *     Zero branch clears the global situation bit (0x41bb4..0x41bc0), calls
 *     `Map_getMapIndex` (0x41bc4 -> @0x5d204), and tails
 *     `GameData_setEachSituSwitch(currentRoom, 0)` (0x41bdc -> @0x41adc).
 *     Shipped `ms/SCR_M_23` function 21 executes `opcode 77(9, 0)` at +178 then
 *     `opcode 46(24)` at +183; `ms/SCR_M_24` (room 9) function 0 arms 10 minutes
 *     with `opcode 28(10)` at +121 and alarm `opcode 29(8, 18)` at +123 with no
 *     `opcode 77`, leaving `_isSituOn == 0` while `*` is accepted at idle.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));
const imgDims = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));

function vaOff(va) {
  const phoff = BIN.readUInt32LE(0x1c);
  const phentsize = BIN.readUInt16LE(0x2a);
  const phnum = BIN.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const p = phoff + i * phentsize;
    if (BIN.readUInt32LE(p) === 1) {
      const off = BIN.readUInt32LE(p + 4);
      const vaddr = BIN.readUInt32LE(p + 8);
      const filesz = BIN.readUInt32LE(p + 16);
      if (va >= vaddr && va < vaddr + filesz) return off + (va - vaddr);
    }
  }
  throw new Error(`unmapped VA 0x${va.toString(16)}`);
}

const u32 = (va) => BIN.readUInt32LE(vaOff(va));

function extractDeclarations(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) {
    if (!found.has(name)) throw new Error(`missing function ${name} in src/app.js`);
  }
  return found;
}

const HOST_FN_NAMES = [
  'rop2VmFn',
  'rop2GameFrameOwnsKeys',
  'rop2WorldCameraState',
  'rop2SituOn',
  'rop2IdleSituEvent',
  'rop2GameFrameKeyArm',
  'rop2GameFrameKeyProcFrame',
  'rop2PollRoomTimerAfterInput',
  'rop2GameSlice',
  'rop2PaintFrame',
  'rop2FrameOwnerOnce',
  'rop2Pump',
];
const HOST_DECLS = extractDeclarations(APP_SRC, HOST_FN_NAMES);

async function flushMicrotasks(turns = 12) {
  for (let i = 0; i < turns; i += 1) {
    await Promise.resolve();
  }
}

function enterScene24ViaShippedPredecessor(session) {
  // Shipped ms/SCR_M_23 (room 9) function 21 clears current room 9 situation
  // via opcode 77(9, 0) at +178, fades out with opcode 30(30) at +181, and
  // transitions into scene 24 via opcode 46(24) at +183.
  session.loadMap(23);
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 2000) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  session.execute({ id: 21, pc: 178 }, { opcode: 77, operands: [9, 0], offset: 178 });
  session.execute({ id: 21, pc: 183 }, { opcode: 46, operands: [24], offset: 183 });
}

function createSituPauseHarness({ startClock = 100000 } = {}) {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  enterScene24ViaShippedPredecessor(session);

  let clock = startClock;
  let preKeyProcMs = 0;
  let postKeyProcMs = 0;
  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();

  const rop2 = {
    session,
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    frameSampleAt: 0,
    selectClockSampleAt: 0,
    chapterClockSampleAt: 0,
    lastSliceMs: 0,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    syncSceneFromVm: () => {},
    noteGameFrameSetElement: () => {},
    noteEventReturnFrame: () => {},
    advanceRoomTick: () => {
      if (postKeyProcMs > 0) {
        clock += postKeyProcMs;
        postKeyProcMs = 0;
      }
      return false;
    },
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
  };

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    Boolean,
    String,
    Promise,
    JSON,
    Error,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer: { present: () => {} },
    hostCtx: { gameTickMs: 50 },
    rop2,
    getEachMapSitu,
    ROP2_NOKEY,
    ROP2_GF_DEFERRED_KEYS,
    ROP2_DIR: { UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3 },
    ROP2_TRIGGER_ENTRY: 255,
    rop2KeyIntent,
    rop2KeyLatch: keyLatch,
    rop2GameFrameKeyGate,
    rop2GameFrameKeyProcTail,
    rop2TakeTouchPoint,
    rop2DrainWorldDispatch: async () => {},
    rop2IdleCursorStep: () => 'step',
    rop2IdlePressOk: async () => 'ok',
    rop2IdleCursorReset: () => 'reset',
    rop2WorldQuikSave: () => 'quicksave',
    rop2OpenQuickMenu: () => 'quickmenu',
    openRoP2NativeMenu: async () => false,
    openRoP2ShortMenu: async () => 'menu',
    rop2Host: {
      pendingLoadWhat3: null,
      audio: { handle: () => {}, suspend: () => {}, resume: () => {} },
      title: {
        tick: () => {},
        status: () => ({ mounted: false }),
        hideNotify: () => {},
        showNotify: () => {},
        networkHide: () => {},
        flushHostFrameTail: () => {},
      },
      select: { tick: () => {} },
      acquisition: { tick: () => {} },
      gameover: { stepFrame: () => {}, status: () => ({ mounted: false, playtimePaused: false }) },
      credits: { stepFrame: () => {}, status: () => ({ mounted: false }) },
    },
    rop2CollectionHub: { tick: () => {}, status: () => ({ mounted: false, artPending: false }) },
    rop2Menu: {
      isOpen: () => false,
      snapshot: () => ({ overview: true, installed: null, tab: 0, selectPopup: false }),
      advanceNetManage: () => {},
      networkHide: () => {},
    },
    rop2Qm: { open: false },
    rop2QmTick: () => {},
    rop2QuickMenuArtBlocked: () => false,
    rop2HostBoundary: { flush: () => {} },
    rop2AppHidden: false,
    rop2GameStarted: true,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2EventReturnFrame: false,
    rop2FirstDrawPending: false,
    rop2MenuClosedRepaintPending: false,
    rop2MenuAnimPending: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldOkDue: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2RenderOwnedEventPending: false,
    rop2OptOverlay: null,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2FrameBusy: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2RepaintChain: Promise.resolve(),
    rop2MenuArt: {},
    globalFrame: 0,
    ROP2_DRAW_BACK: { closed: 400 },
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2MenuRenderTailTouch: () => {},
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    setRoP2NetworkCadence: () => {},
    requestAnimationFrame: () => {},
    rop2RepaintAfterTap: () => Promise.resolve(session.snapshot()),
    rop2RepaintScheduled: () => Promise.resolve(session.snapshot()),
    paintRoP2Overlays: () => {},
    paintRoP2RoomTimerHud: () => {},
    rop2EventTouchFrameHead: () => {},
    rop2WorldTouchFrameHead: () => {
      if (preKeyProcMs > 0) {
        clock += preKeyProcMs;
        preKeyProcMs = 0;
      }
    },
    rop2ReplayLatchedWorldOk: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (cursor) => ({ cursor, edgeDir: -1, hover: null }),
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone: () => {},
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => false,
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext(HOST_FN_NAMES.map((n) => HOST_DECLS.get(n)).join('\n\n'), sandbox);

  return {
    session,
    sandbox,
    rop2,
    keyLatch,
    setClock: (ms) => { clock = ms; },
    latchStarAt: (ms) => {
      clock = ms;
      return rop2GameFrameKeyPressed(keyLatch, ROP2_KEY.STAR, ms, ms);
    },
    pumpAt: async (ms, { keyProcOffsetMs = 0, renderOffsetMs = 0 } = {}) => {
      clock = ms;
      preKeyProcMs = keyProcOffsetMs;
      postKeyProcMs = renderOffsetMs;
      sandbox.rop2Pump();
      await flushMicrotasks();
    },
  };
}

test('S05-01 ELF words and shipped SCR_M_23 -> SCR_M_24 route: KeyProc * calls TimerPause(1) before _isSituOn', () => {
  // GameFrame_KeyProc @0x44d3c: '*' (0x2a) -> table index 0x3a at 0x44e84 -> 0x44f94
  assert.equal(u32(0x44e84), 0xea000042, '0x44e84: b #0x44f94 (* arm)');
  assert.equal(u32(0x44f94), 0xe3a00001, '0x44f94: mov r0, #1');
  assert.equal(u32(0x44f98), 0xebfff848, '0x44f98: bl GameFrame_TimerPause (@0x430c0)');
  assert.equal(u32(0x44fa4), 0xe5d33000, '0x44fa4: ldrb r3, [r3] (_isSituOn)');
  assert.equal(u32(0x44fac), 0x1a000021, '0x44fac: bne #0x45038 (enabled situation)');
  assert.equal(u32(0x45040), 0xebffea3c, '0x45040: bl EventMgr_checkAndDoEvent (-1, 11)');

  // GameFrame_TimerPause @0x430c0: running-to-paused arm samples MC_knlCurrentTime @0x43104
  assert.equal(u32(0x430ec), 0xe5c46028, '0x430ec: strb r6, [r4, #0x28] (paused := 1)');
  assert.equal(u32(0x43104), 0xeb00da98, '0x43104: bl MC_knlCurrentTime (@0x79b6c)');
  assert.equal(u32(0x4310c), 0xe0562002, '0x4310c: subs r2, r6, r2 (accum - anchor low)');
  assert.equal(u32(0x43114), 0xe0922000, '0x43114: adds r2, r2, r0 (+ now low)');
  assert.equal(u32(0x4311c), 0xe1c422f0, '0x4311c: strd r2, r3, [r4, #0x20] (store banked elapsed)');

  // GameData_setSwitchSitu @0x41b8c: zero branch clears current room icon via setEachSituSwitch(Map_getMapIndex(), 0)
  assert.equal(u32(0x41bc4), 0xeb006d8e, '0x41bc4: bl Map_getMapIndex (@0x5d204)');
  assert.equal(u32(0x41bdc), 0xeaffffbe, '0x41bdc: b GameData_setEachSituSwitch (@0x41adc)');

  // Shipped data witness: SCR_M_23 fn 21 +178 is 77(9,0), +183 is 46(24);
  // SCR_M_24 fn 0 +121 is 28(10), +123 is 29(8,18), with zero op77 instructions.
  const s23Fn21 = decodeRoP2Function(
    scenario.byScene.get(23).functions.chunks.find((c) => c.id === 21).hex,
    { mapId: 23, chunkId: 21 },
  );
  assert.deepEqual(Array.from(s23Fn21.find((i) => i.offset === 178)?.operands ?? []), [9, 0]);
  assert.deepEqual(Array.from(s23Fn21.find((i) => i.offset === 183)?.operands ?? []), [24]);

  const s24Fn0 = decodeRoP2Function(
    scenario.byScene.get(24).functions.chunks.find((c) => c.id === 0).hex,
    { mapId: 24, chunkId: 0 },
  );
  assert.equal(s24Fn0.filter((i) => i.opcode === 77).length, 0, 'SCR_M_24 fn 0 never enables situation');
  assert.deepEqual(Array.from(s24Fn0.find((i) => i.offset === 121)?.operands ?? []), [10]);
  assert.deepEqual(Array.from(s24Fn0.find((i) => i.offset === 123)?.operands ?? []), [8, 18]);
});

test('S05-01 production KeyProc * on shipped SCR_M_24: 600,000 ms timer anchored at 100,000 and paused at 100,037 retains 599,963 ms', async () => {
  const h = createSituPauseHarness({ startClock: 95000 });
  let guard = 0;
  while ((h.session.wait !== null || h.session.funcQueue.length > 0) && guard++ < 900) {
    if (h.session.wait === 'dialogue') h.session.advanceDialogue();
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else if (h.session.wait === 'select') h.session.respondSelect(0);
    else h.session.tick(50);
  }
  assert.equal(h.session.wait, null, 'SCR_M_24 entry settled to idle');
  assert.equal(h.sandbox.rop2SituOn(), false, 'room 9 situation icon remains disabled from SCR_M_23 fn 21');
  assert.equal(h.session.game.timer2.limitMs, 600000);

  // Anchor the running 10-minute timer at 100,000 with 0 ms elapsed (VM wall callback cleared as after tick()).
  h.session.game.timer2.elapsedMs = 0;
  h.session.game.timer2.paused = false;
  h.session.setWallClockNow(null);
  h.rop2.frameSampleAt = 100000;
  h.rop2.chapterClockSampleAt = 100000;
  h.rop2.lastClockSampleAt = 100000;

  assert.equal(h.latchStarAt(100010), true, 'star key latched into GameFrame _iKeyCode');
  h.setClock(100037);
  const verdict = h.sandbox.rop2GameFrameKeyProcFrame(h.session.snapshot());
  await flushMicrotasks();

  assert.equal(verdict, '*-pending');
  assert.equal(h.sandbox.canvas.dataset.rop2SoftkeyTap, 'key:*:consume-situ-off');
  assert.equal(h.session.game.timer2.paused, true, 'GameFrame_TimerPause(1) paused the chapter timer');
  assert.equal(h.session.game.timer2.elapsedMs, 37, 'TimerPause(1) banked 100,037 - 100,000 = 37 ms');
  assert.equal(
    h.session.game.timer2.limitMs - h.session.game.timer2.elapsedMs,
    599963,
    'remaining time is 599,963 ms, not frozen at 600,000 ms',
  );
  assert.equal(h.rop2.chapterClockSampleAt, 0, 'host chapter anchor cleared on pause');
});

test('S05-01 full rop2Pump slice: repeated disabled-* presses accumulate intra-frame pause tails without post-pause drift or resume double-charge', async () => {
  setRoP2FrameSliceMs(50);
  try {
    const h = createSituPauseHarness({ startClock: 1000 });
    let t = 1000;
    await h.pumpAt(t);
    let guard = 0;
    while ((h.session.wait !== null || h.session.funcQueue.length > 0) && guard++ < 400) {
      if (h.session.wait === 'dialogue') h.session.requestDialogueAdvance(() => true);
      else if (h.session.wait === 'popup') h.session.dismissPopup();
      else if (h.session.wait === 'select') h.session.respondSelect(0);
      t += 50;
      await h.pumpAt(t);
    }
    // First idle GameFrame callback anchors the 600,000 ms timer cleanly.
    t += 50;
    await h.pumpAt(t);
    assert.equal(h.session.wait, null);
    assert.equal(h.sandbox.rop2SituOn(), false);
    const baseElapsed = h.session.game.timer2.elapsedMs;

    // Press #1: latch '*', next frame head at t + 50 (+50 ms in tick), KeyProc runs +37 ms later,
    // and Render runs +11 ms after KeyProc (which must NOT accrue because TimerPause(1) already ran).
    assert.equal(h.latchStarAt(t + 10), true);
    t += 50;
    await h.pumpAt(t, { keyProcOffsetMs: 37, renderOffsetMs: 11 });
    assert.equal(h.session.game.timer2.paused, true);
    assert.equal(
      h.session.game.timer2.elapsedMs,
      baseElapsed + 50 + 37,
      'first * banks 50 ms frame slice + 37 ms KeyProc pause sample (ignoring 11 ms post-pause render work)',
    );

    // Next unpaused GameFrame at t + 100: GameFrame_Process TimerPause(0) resumes at t + 100 (0 ms fold),
    // and KeyProc presses '*' again +29 ms later in that resumed frame!
    assert.equal(h.latchStarAt(t + 60), true);
    t += 100;
    await h.pumpAt(t, { keyProcOffsetMs: 29, renderOffsetMs: 9 });
    assert.equal(h.session.game.timer2.paused, true);
    assert.equal(
      h.session.game.timer2.elapsedMs,
      baseElapsed + 50 + 37 + 29,
      'resumed frame banks exact 29 ms from TimerPause(0) anchor to second * pause',
    );
    assert.equal(h.sandbox.canvas.dataset.rop2HostError, undefined);
  } finally {
    restoreRoP2DefaultFrameSliceMs();
  }
});

test('S05-01 enabled situation (SCR_M_24 fn 35 -> cond 11 -> fn 39) and signed rollback also bank pause sample at 0x43104', () => withStrictOriginalRoP2(async () => {
  const h = createSituPauseHarness({ startClock: 95000 });
  let guard = 0;
  while ((h.session.wait !== null || h.session.funcQueue.length > 0) && guard++ < 900) {
    if (h.session.wait === 'dialogue') h.session.advanceDialogue();
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else if (h.session.wait === 'select') h.session.respondSelect(0);
    else h.session.tick(50);
  }

  // Signed rollback witness (ORIGINAL-BUG P2-S17-R4-03 / P2-S18-R4-04 parity):
  // TimerPause @0x4310c..0x4311c stores signed accumulated + now - anchor.
  h.session.game.timer2.elapsedMs = 100;
  h.session.game.timer2.paused = false;
  h.rop2.chapterClockSampleAt = 100000;
  h.setClock(99985);
  assert.equal(await h.sandbox.rop2IdleSituEvent(), 'consume-situ-off');
  assert.equal(h.session.game.timer2.paused, true);
  assert.equal(h.session.game.timer2.elapsedMs, 85, 'signed -15 ms delta banked on backward clock sample');

  // Enable situation 28 as shipped SCR_M_24 function 35 (+103 opcode 77(28, 1)) does,
  // settle its one-frame yield back to idle, unpause at 200,000, and press * at 200,042:
  // TimerPause(1) @0x44f98 banks +42 ms before EventMgr_checkAndDoEvent(-1, 11) @0x45040 starts function 39.
  h.session.execute({ id: 35, pc: 103 }, { opcode: 77, operands: [28, 1], offset: 103 });
  h.session.tick(0);
  assert.equal(h.session.wait, null);
  assert.equal(h.sandbox.rop2SituOn(), true, 'situation 28 enabled icon on current room 9');
  h.session.game.timer2.elapsedMs = 85;
  h.session.game.timer2.paused = false;
  h.rop2.chapterClockSampleAt = 200000;
  h.setClock(200042);
  const res = await h.sandbox.rop2IdleSituEvent();
  assert.equal(res, 'world:situ:dispatched');
  assert.equal(h.session.game.timer2.paused, true);
  assert.equal(h.session.game.timer2.elapsedMs, 85 + 42, 'enabled * banked +42 ms before dispatching condition 11');
  assert.notEqual(h.session.wait, null, 'condition 11 started function 39');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
