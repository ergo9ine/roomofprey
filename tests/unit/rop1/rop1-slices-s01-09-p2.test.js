// Consolidated unit suite (24 source files): tests/unit/rop1/rop1-slices-s01-09-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { buildMinimapModel, minimapAddress } from '../../../src/platform/classic/minimap.js';
import { getGamePack, setActiveGamePack } from '../../../src/game/registry.js';
import { isRoomIdle, pickUseSlot, resolveSceneLayout } from '../../../src/packs/rop1/application/player-actions.js';
import { insertItem } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { steamHitFromPoint } from '../../../src/packs/rop1/domain/minigames/steam.js';
import { mountMiniGame } from '../../../src/packs/rop1/presentation/minigames/view.js';
import { wallHitFromPoint } from '../../../src/packs/rop1/domain/minigames/wall.js';
import { describeCursor } from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { hitTestHudBottom, HUD_CHILD_DIMS, HUD_TOUCH_DIMS, planHudForSnapshot } from '../../../src/platform/classic/native-hud.js';
import { BACKDROP_DIM_ALPHA, backdropAlphaForCounter, mainMenuPlan, newGamePlan } from '../../../src/packs/rop1/presentation/render/native-title-menu.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { TITLE_FRAME_COUNT, titleDrawList, titleLayout } from '../../../src/packs/rop1/presentation/render/title.js';
import { bgmAudio, groupChildren, loadManifest, singleImage } from '../../../src/resources/assets.js';
import { loadMaps } from '../../../src/resources/maps.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { createBusyFrame } from '../../../src/packs/rop1/presentation/ui/busy-frame.js';
import { createNativeNetworkMenu, mountNativeNetworkMenu } from '../../../src/packs/rop1/presentation/ui/native-network-menu.js';
import { advanceOwner, createHelpMenu, createMenuOwner, createOptionsMenu, mountHelpMenu, optionRowZone, optionsKey, optionsTouch, restampState } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { createStartupSplash, splashTickDue } from '../../../src/packs/rop1/presentation/ui/native-startup-splash.js';
import { animDrawFrame, createNativeTitleMenu, describeControls, mountNativeTitleMenu } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { loadCatalogs } from '../../../src/resources/catalogs.js';
import { loadLinkedText } from '../../../src/resources/linked-text.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { createSoftwareCanvas } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { createRop1HostContext, disposeRop1HostContext, makeStubCanvas, makeStubCtx, readRop1HostSources, settle } from '../../helpers/rop1-host-test-harness.js';
import { makeS05Host } from '../../helpers/s05-input-host.js';
import { button, menuDocument, pointer } from '../../helpers/s07-dom.js';
import { expectHeldUntilPrepared, flush, secondaryHost, titleHost } from '../../helpers/s07-title-bgm-hold.js';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import path from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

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

// --- tests/rop1-s05-r22-b232-scripted-glide-camera.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-r22-b232-scripted-glide-camera", async () => {
// Approved ROP1-B232 (S05-V04): a camera pan armed by a scripted cursor glide.
//
// Native (libroomofprey1.arm32):
// - Cursor_moveX 0x31168..0x311a4 (right) / 0x311f8..0x31238 (left) arms
//   setSmoothCameraPixel 0x4ea68 when the glide crosses the 40px dead zone;
//   Cursor_procCursor 0x3149c calls Cursor_moveX for every glide step.
// - EventMgr_tickMovie 0x37e8c..0x37e98 services an opcode 6/7 wait with only
//   Cursor_isCursorMoving / Cursor_procCursor (procCamera 0x37e80 is gated by
//   Map_isEffOn 0x4ee30, false here), so the armed pan cannot run during the
//   event. EventMgr_endEvent 0x3800c / EventMgr_initTemp 0x37f64 never reset
//   it, so the APK scrolls the room by itself after the cutscene and
//   GameFrame_KeyProcess 0x3d7ac refuses keys while `_iCameraState == 1`.
// The port reproduces the APK today; Approved ROP1-B232 drops the reservation
// when the cursor is back inside the dead zone at the end of the glide, while
// keeping the follow toward a hotspot the cursor still stands outside of.

const read = path => JSON.parse(readFileSync(new URL(path, __TESTS_URL), 'utf8'));
const mapsJson = read('../public/assets/maps.json');
const spritesJson = read('../public/assets/sprites.json');
const manifest = read('../public/assets/manifest.json');
const images = new Map(manifest.images.map(image => [image.id, image]));
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record?.name?.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  const first = images.get(record.imageIds?.[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
const context = { mapsJson, spritesJson, imageDimensions };

function drain(session, { stopAtIdle = false, observe = null } = {}) {
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 1200) {
    if (observe) observe(session.snapshot());
    const snap = session.snapshot();
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'select') session.respondSelect(0);
    else session.tick();
    if (session.wait !== 'loader') session.didRender();
    if (stopAtIdle && isRoomIdle(session.snapshot())) return true;
  }
  return isRoomIdle(session.snapshot());
}

test('ROP1-B232 S05-V04: map 24 second-cycle arrival does not scroll the room or deaden the first idle keys', () => {
  const session = new GameSession({ ...context, clearCount: 1 });
  session.loadMap(24);
  const targets = [];
  const reached = drain(session, {
    observe: snap => {
      if (snap.cursorCameraTarget && targets.at(-1) !== snap.cursorCameraTarget.x) {
        targets.push(snap.cursorCameraTarget.x);
      }
    },
  });
  assert.equal(reached, true, 'the map 24 entry cutscene returns to the room');
  // The shipped entry function 6 glides really arm the pan during the cutscene.
  assert.ok(targets.includes(20), 'the scripted glides arm the 20px pan');
  const idle = session.snapshot();
  assert.deepEqual(idle.camera, { x: 10, y: 0 }, 'the camera stays where the script left it');
  assert.equal(idle.cursor.x, 113);
  assert.equal(idle.cursor.y, 105);
  assert.equal(session.cursorCameraTarget, null, 'the pan does not outlive the glide into the idle room');
  const before = { x: idle.cursor.x, y: idle.cursor.y };
  const move = session.movePlayer(0, -1, { nativeKeyStep: 5 });
  assert.notDeepEqual(move.snapshot.cursor, before, 'the first idle frame accepts a direction key');
  // The next idle ticks keep the camera still.
  for (let i = 0; i < 4; i += 1) { session.tick(); session.didRender(); }
  assert.equal(session.snapshot().camera.x, 10);
});

test('ROP1-B232 S05-V04 control: the first-cycle map 24 cutscene (function 7) still ends at camera 10 with live keys', () => {
  const session = new GameSession({ ...context, clearCount: 0 });
  session.loadMap(24);
  const reached = drain(session);
  assert.equal(reached, true);
  const idle = session.snapshot();
  assert.equal(idle.camera.x, 10);
  assert.equal(session.cursorCameraTarget, null);
  const before = { x: idle.cursor.x, y: idle.cursor.y };
  const move = session.movePlayer(0, -1, { nativeKeyStep: 5 });
  assert.notDeepEqual(move.snapshot.cursor, before);
});

test('ROP1-B232 S05-V04 keeps the useful follow: map 27 event 12 still pans after the event', () => {
  const session = new GameSession({ ...context, clearCount: 0 });
  session.loadMap(27);
  assert.equal(drain(session), true);
  assert.equal(session.inspect(12), true, 'shipped map 27 event 12 dispatches');
  assert.equal(drain(session, { stopAtIdle: true }), true);
  const atReturn = session.snapshot();
  assert.equal(atReturn.cursor.x, 251);
  assert.equal(atReturn.cursor.y, 138);
  assert.equal(atReturn.camera.x, 30);
  assert.deepEqual(session.cursorCameraTarget, { x: 61, y: 0 },
    'the cursor still stands outside the 200px right dead zone, so the follow survives');
  assert.ok(atReturn.cursor.x - atReturn.camera.x > 200);
  let pan = atReturn.camera.x;
  for (let i = 0; i < 8; i += 1) {
    session.tick();
    session.didRender();
    pan = session.snapshot().camera.x;
  }
  assert.ok(pan > 30, 'the room follows the hotspot after the event');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-r22-v02-stored-key-next-process.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-r22-v02-stored-key-next-process", async () => {
// S05-V02 (DEFECT) and the shared rule with S05-V03: a room key stored by the
// Render that completes the OK animation.
//
// Native (libroomofprey1.arm32):
// - GameFrame_Render 0x3dad8/0x3daec consumes the HUD touch through
//   GameFrame_checkTouchPoint 0x3c700 BEFORE 0x3daf0 drawMap, and the HUD arms
//   (0x3c8c0..0x3c960) call the installed KeyPressed slot with the literal key.
// - GameFrame_KeyPressed 0x3dc70..0x3dc8c stores it in _iKeyCode only while the
//   slot holds -9999.
// - drawMap 0x4fb38 -> Cursor_drawCursor 0x30a98 -> Cursor_doingOkKey 0x309e4
//   dispatches the hotspot and tail-calls GameFrame_TimerPause 0x3d0cc; neither
//   writes _iKeyCode (the only writers are GameFrame_InitValue/KeyPressed/
//   KeyProcess/KeyReleased/extern_init and five MiniGame_* routines).
// - The next GameFrame_Process 0x3dd60 -> GameFrame_KeyProcess 0x3d784 executes
//   the stored key: -16/'7'/'9' -> GMenuFrame_OnMsgGameMenu 0x3d8f4, '*' ->
//   MiniMap_OnMsgMiniMap 0x3da00, '0' -> QuikSave_OnMsgOpen 0x3da18, '1' ->
//   Cursor_changeCursor 0x3da40, '3' -> Cursor_changeItem 0x3da58.
//
// The port keeps the reservation through that Render for a hotspot that does
// not take the frame (S05-V02 fix). Approved ROP1-B231 (S05-V03) additionally
// drops every stored room key when an event takes the frame; that half lives in
// tests/rop1-s05-r22-b231-stored-key-drop.test.js.

const read = path => JSON.parse(readFileSync(new URL(path, __TESTS_URL), 'utf8'));
const mapsJson = read('../public/assets/maps.json');
const manifest = read('../public/assets/manifest.json');
const images = new Map(manifest.images.map(image => [image.id, image]));
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record?.name?.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  const first = images.get(record.imageIds?.[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

// Shipped map 2, sprite 1 event 4 at (160,135) is a cursor-contactable hotspot.
// Its shipped condition/function chunks either gate a real dialogue or load
// nothing observable; the fixture below replaces ONLY chunk 4 with the two
// idle-returning shapes the rule needs: an unmet condition (empty condition
// chunk) and a script that finishes inside the call (condition -> empty
// function). The door/zone/sprite geometry and the host path stay shipped.
function mapWithEvent4({ condition, functionHex }) {
  const map = JSON.parse(JSON.stringify(mapsJson.maps.find(entry => entry.id === 2)));
  map.conditions.chunks.find(chunk => chunk.id === 4).hex = condition;
  map.functions.chunks.find(chunk => chunk.id === 4).hex = functionHex;
  return map;
}

function driveToRoom(h, max = 900) {
  for (let i = 0; i < max; i += 1) {
    const snap = h.session.snapshot();
    if (isRoomIdle(snap) && h.session.nativeCursorNeedsCheck) return true;
    if (snap.wait === 'dialogue') h.session.advanceDialogue();
    else if (snap.wait === 'popup') h.session.dismissPopup();
    else if (snap.wait === 'select') h.session.respondSelect(0);
    else h.session.tick();
    if (h.session.wait !== 'loader') h.session.didRender();
  }
  return false;
}

function fixture(event) {
  const map = mapWithEvent4(event);
  const h = makeS05Host({ map, imageDimensions, realTimer: true, hud: true });
  h.c.timerRun = { running: true, minutes: 10, endsAt: 1000000, remainingMs: 999000 };
  assert.equal(driveToRoom(h), true, 'shipped room reached its first frame');
  h.session.tick(); // one-shot Cursor_CheckObject of the first room Process
  assert.equal(isRoomIdle(h.session.snapshot()), true);
  h.session.moveCursorImmediate(160, 135, 'test');
  const contact = h.session.nativeCursorInput.contact;
  assert.deepEqual(contact?.hit, { kind: 'sprite', index: 1, eventId: 4 });
  assert.equal(contact.mode, 'examine');
  return h;
}

// One production frame: Process (key admission + VM tick), then Render (the HUD
// touch dispatcher before the cursor paint), then the cursor paint owner.
function frame(h, { hud = null, key = null } = {}) {
  if (key) h.c.currentNativeCursorOwner(true).input.queueKey(key);
  h.c.processNativeCursorInput();
  h.session.tick();
  if (hud) h.c.dispatchHudAction(hud);
  const snap = h.session.snapshot();
  const plan = describeCursor(snap, {
    layout: resolveSceneLayout(h.session.mapsById.get(snap.mapId), snap), spriteDefs: h.c.sprites,
  });
  const sceneState = { map: { cursor: plan, covered: snap.covered === true,
    mapEffect: snap.mapEffect ?? null }, timer: null, face: null, placedAdvances: [] };
  const receipt = h.c.nativeCursorPaintReceipt(sceneState, true);
  const dispatched = receipt ? h.c.finishNativeCursorPaint(receipt, h.c.request) : false;
  h.session.didRender();
  return { plan: plan.mode, dispatched, wait: h.session.wait,
    key: h.session.nativeCursorInput.key ? { ...h.session.nativeCursorInput.key } : null,
    pendingMenu: h.c.pendingNativeMenuOpen, pendingQuickSave: h.c.pendingNativeQuickSave,
    idle: isRoomIdle(h.session.snapshot()) };
}

/** Start an examine OK confirm and paint `alreadyPainted` frames (cap 4). */
function startConfirm(h, alreadyPainted = 3) {
  const first = frame(h, { key: { kind: 'ok', nativeKey: -5 } });
  assert.equal(first.plan, 'examine');
  assert.ok(h.session.nativeCursorInput.confirmation);
  const rows = [first];
  for (let i = 1; i < alreadyPainted; i += 1) rows.push(frame(h));
  return rows;
}

const CASES = [
  { action: 'notebook', key: 'menu', check: h => h.menu.isOpen() && h.menu.snapshot().tab === 0 },
  { action: 'chars', key: 'menu', check: h => h.menu.isOpen() && h.menu.snapshot().tab === 1 },
  { action: 'keywords', key: 'menu', check: h => h.menu.isOpen() && h.menu.snapshot().tab === 2 },
  { action: 'minimap', key: 'menu', check: h => h.minimapOpen.value === true },
  { action: 'quicksave', key: 'quicksave', check: h => h.c.quickSaveState !== null },
  { action: 'cursor-reset', key: 'reset', check: h => h.session.game.cursorType === 0 },
  { action: 'cycle-item', key: 'cycle', check: h => h.session.game.useData[0] === 13 },
];

for (const variant of [
  { name: 'condition not met', condition: '', functionHex: '', dispatched: false },
  { name: 'script finishes inside the call', condition: '04', functionHex: '', dispatched: true },
]) {
  for (const item of CASES) {
    test(`S05-V02 ${variant.name}: HUD ${item.action} stored in the completing OK Render acts at the next Process`, () => {
      const h = fixture(variant);
      if (item.action === 'cursor-reset') {
        h.session.game.cursorType = 1;
        h.session.game.useCursorIdx = 0;
        h.session.game.useData = [13, 0, -1];
      }
      if (item.action === 'cycle-item') {
        h.session.game.itemSlots = [13, 14];
        h.session.game.useCursorIdx = -1;
      }
      startConfirm(h, 3); // bank frame 3 of the 4-frame examine confirm
      const last = frame(h, { hud: item.action });
      assert.equal(last.dispatched, true, 'the completing paint dispatches the hotspot');
      assert.equal(last.idle, true, 'this hotspot does not take the frame');
      assert.equal(h.session.nativeCursorInput?.key?.kind ?? null, item.key,
        'the Render-stored room key survives the confirm (GameFrame_KeyPressed 0x3dc8c)');
      if (item.key === 'menu') assert.ok(last.pendingMenu, 'the menu reservation survives the confirm pause');
      if (item.key === 'quicksave') assert.ok(last.pendingQuickSave, 'the quick-save reservation survives the confirm pause');
      h.step(); // GameFrame_Process 0x3dd60 -> GameFrame_KeyProcess 0x3d784
      assert.ok(item.check(h), `the stored ${item.action} key acts at the next Process`);
    });
  }
}

test('S05-V02 control: a HUD tap one frame earlier opens during the OK animation', () => {
  const h = fixture({ condition: '', functionHex: '' });
  frame(h, { key: { kind: 'ok', nativeKey: -5 } });
  frame(h); // paint 2
  frame(h, { hud: 'notebook' }); // stored in the Render before paint 3
  h.step(); // the next Process executes the stored key before the confirm finishes
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().tab, 0);
  assert.ok(h.session.nativeCursorInput.confirmation, 'the OK animation is still running');
});

test('S05-V02 control: a HUD tap after an event took the frame is not a room key', () => {
  const map = JSON.parse(JSON.stringify(mapsJson.maps.find(entry => entry.id === 34)));
  const h = makeS05Host({ map, imageDimensions, realTimer: true, hud: true });
  assert.equal(driveToRoom(h), true);
  frame(h, { key: { kind: 'ok', nativeKey: -5 } }); // first room-frame OK on door 1
  let last = null;
  for (let i = 0; i < 10 && !(last?.dispatched); i += 1) last = frame(h);
  assert.equal(last.dispatched, true);
  assert.equal(last.wait, 'fade', 'the shipped door event owns the frame');
  // GameFrame_Render only consumes a HUD touch for the room owner; EventMgr owns this frame.
  assert.equal(h.c.queueNativeWorldPoint({ x: 120, y: 390 }), false);
  h.step();
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.minimapOpen.value, false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-r25-b262-cycle-during-ok.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-r25-b262-cycle-during-ok", async () => {
// Approved ROP1-B262 (S05-01): key 3 (and the HUD '3' button) during the
// 4-frame examine OK motion no longer turns the pending examine into an item
// use. Native (libroomofprey1.arm32): GameFrame_KeyProcess 0x3d784 routes key
// 51 (0x3d8d8 -> 0x3da58) to Cursor_changeItem 0x30c84 with no test of the OK
// latch (cursor+0x4d) or the motion (cursor+0x2c); Cursor_changeItem sets the
// cursor type (+0x28) to 1 while motion 1 and the latch stay, and
// Cursor_drawCursor (0x30b1c..0x30b30 -> 0x30c0c..0x30c44) sees type 1 with
// motion 1 and calls Cursor_doingOkKey 0x309e4 on the first Render after the
// key, skipping the 4-frame examine wait (0x30be4..0x30bfc). The direction
// keys (Cursor_MoveAndCheck 0x31650..0x31664) and map taps
// (Cursor_forTouchMoveY 0x310b8..0x310c8) already stop at the latch; the
// approved correction extends that refusal to the item cycle.
//
// The gesture: shipped map 2 sprite 1 event 4 at (160,135) is a real
// cursor-contactable hotspot. OK starts the examine motion; key 3 / the HUD
// '3' button lands inside the motion; the hotspot must be examined at the
// 4th paint with cursor type 0, and key 3 arms items again after the motion.

const read = path => JSON.parse(readFileSync(new URL(path, __TESTS_URL), 'utf8'));
const mapsJson = read('../public/assets/maps.json');
const manifest = read('../public/assets/manifest.json');
const images = new Map(manifest.images.map(image => [image.id, image]));
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record?.name?.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  const first = images.get(record.imageIds?.[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
const shippedMap2 = JSON.parse(JSON.stringify(mapsJson.maps.find(entry => entry.id === 2)));

function drive(check) {
  for (let i = 0; i < 1000; i += 1) {
    if (check()) return true;
    const snap = this.session.snapshot();
    if (snap.wait === 'dialogue') this.session.advanceDialogue();
    else if (snap.wait === 'popup') this.session.dismissPopup();
    else if (snap.wait === 'select') this.session.respondSelect(0);
    else this.session.tick();
    if (this.session.wait !== 'loader') this.session.didRender();
  }
  return false;
}

function fixture() {
  const h = makeS05Host({ map: shippedMap2, imageDimensions, realTimer: true, hud: true });
  h.c.timerRun = { running: true, minutes: 10, endsAt: 1000000, remainingMs: 999000 };
  const roomReached = () => isRoomIdle(h.session.snapshot()) && h.session.nativeCursorNeedsCheck;
  assert.equal(drive.call(h, roomReached), true, 'shipped map 2 reached its first room frame');
  h.session.tick(); // one-shot Cursor_CheckObject
  h.session.moveCursorImmediate(160, 135, 'test');
  const contact = h.session.nativeCursorInput.contact;
  assert.deepEqual(contact?.hit, { kind: 'sprite', index: 1, eventId: 4 });
  h.session.game.itemSlots = [13, 14];
  h.session.game.useCursorIdx = -1;
  h.session.game.useData = [-1, 0, -1];
  return h;
}

function frame(h) {
  h.c.processNativeCursorInput();
  h.session.tick();
  const snap = h.session.snapshot();
  const plan = describeCursor(snap, {
    layout: resolveSceneLayout(h.session.mapsById.get(snap.mapId), snap), spriteDefs: h.c.sprites,
  });
  const sceneState = { map: { cursor: plan, covered: snap.covered === true,
    mapEffect: snap.mapEffect ?? null }, timer: null, face: null, placedAdvances: [] };
  const receipt = h.c.nativeCursorPaintReceipt(sceneState, true);
  const dispatched = receipt ? h.c.finishNativeCursorPaint(receipt, h.c.request) : false;
  h.session.didRender();
  return { dispatched, wait: h.session.wait };
}

function startConfirm(h) {
  h.c.currentNativeCursorOwner(true).input.queueKey({ kind: 'ok', nativeKey: -5 });
  const first = frame(h);
  assert.equal(first.dispatched, false);
  frame(h);
  frame(h);
  const confirmation = h.session.nativeCursorInput.confirmation;
  assert.equal(confirmation?.mode, 'examine');
  assert.equal(confirmation?.frameCount, 4);
  assert.equal(confirmation?.frame, 3, 'three examine paints leave one before the dispatch');
}

function assertExamineUntouched(h, label) {
  assert.equal(h.session.game.cursorType, 0, `${label}: the cursor is still the hand`);
  assert.equal(h.session.game.useData[0], -1, `${label}: no item was armed`);
  const confirmation = h.session.nativeCursorInput.confirmation;
  assert.equal(confirmation?.mode, 'examine', `${label}: the motion is still the examine`);
  assert.equal(confirmation?.frameCount, 4, `${label}: the examine duration is untouched`);
}

test('ROP1-B262 S05-01: key 3 during the examine OK motion is ignored and the hotspot is examined at the 4th paint', async () => {
  const h = fixture();
  startConfirm(h);
  h.c.cycleItemAction(); // key 3 queued while the OK motion runs
  h.c.processNativeCursorInput(); // the following Process consumes the cycle key
  assertExamineUntouched(h, 'key 3 during the motion');
  const last = frame(h); // 4th examine paint
  assert.equal(last.dispatched, true, 'the examine dispatches at frame 3, not at once');
  assert.notEqual(last.wait, null, 'the examine started the hotspot event');
  assert.equal(h.session.game.cursorType, 0, 'the hand cursor survives the dispatch');
});

test("ROP1-B262 S05-01: the HUD '3' button during the examine OK motion is ignored", async () => {
  const h = fixture();
  startConfirm(h);
  h.c.dispatchHudAction('cycle-item'); // HUD '3' button queued while the OK motion runs
  h.c.processNativeCursorInput();
  assertExamineUntouched(h, "HUD '3' during the motion");
  const last = frame(h);
  assert.equal(last.dispatched, true, 'the examine dispatches at frame 3, not at once');
  assert.notEqual(last.wait, null, 'the examine started the hotspot event');
  const idle = () => isRoomIdle(h.session.snapshot());
  assert.equal(drive.call(h, idle), true, 'the event returns to the same map idle');
  assert.equal(h.session.game.cursorType, 0, 'the cursor is still the hand afterwards');
});

test('ROP1-B262 S05-01: key 3 after the OK motion arms the item as before', async () => {
  const h = fixture();
  startConfirm(h);
  const last = frame(h);
  assert.equal(last.dispatched, true, 'the examine dispatched without any key 3');
  const idle = () => isRoomIdle(h.session.snapshot());
  assert.equal(drive.call(h, idle), true, 'the event returns to the same map idle');
  h.c.cycleItemAction();
  h.c.processNativeCursorInput();
  assert.equal(h.session.game.cursorType, 1, 'the cycle arms the item cursor once the motion is over');
  assert.notEqual(h.session.game.useData[0], -1, 'an item is selected');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-r26-margin-buttons.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-r26-margin-buttons", async () => {
/** S05-01 (round 26): a non-primary mouse-button press in the letterbox
 * margin is dropped exactly like on the picture, instead of becoming a
 * clamped edge tap.
 *
 * Native rule: MainActivity$GameSurface.onTouchEvent (classes.dex code
 * 0x3c878) maps DOWN/POINTER_DOWN to event 19 via getActionMasked and
 * projects every admitted pointer through FixedRenderGeometry.touchX /
 * touchY (0x3c4f8 / 0x3c548, min/max clamps into 0..239 x 0..399); no
 * MotionEvent button state is ever read, so the picture and the margin
 * share ONE rule: one press = one touch press clamped into the frame.
 * The port's FACT-4 rule (isPrimaryPointerButton) drops button 1/2 on the
 * picture; installMarginTouchClamp must apply the same rule in the
 * margin. Pack 1 only; packs 2-6 keep their margin routing.
 *
 * Drives the REAL document-level pointerdown handler installed by the
 * shipped src/app.js (stub-imported like tests/rop2-letterbox-clamp)
 * through the exported setRoP2MarginTapHandler seam, which intercepts
 * the margin routing before routeCanvasPointer. Fails at the base
 * (margin button 2/1 reaches the seam); passes with the fix.
 */

const docListeners = {};
const canvasListeners = {};
const currentRect = { left: 290, top: 150, width: 420, height: 700 };
const stub2dContext = (canvas) => ({
  canvas,
  fillStyle: '',
  strokeStyle: '',
  globalAlpha: 1,
  lineWidth: 1,
  textAlign: '',
  font: '',
  imageSmoothingEnabled: false,
  save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, translate() {},
  scale() {}, arc() {}, fill() {}, strokeRect() {}, fillRect() {}, drawImage() {},
  fillText() {}, putImageData() {}, clearRect() {}, roundRect() {},
  measureText: () => ({ width: 0 }),
  getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
});
const stubCanvas = () => {
  const canvas = {
    width: 240,
    height: 400,
    dataset: {},
    addEventListener: (type, fn) => { (canvasListeners[type] ??= []).push(fn); },
    getContext: () => ctx,
    getBoundingClientRect: () => ({ ...currentRect }),
  };
  const ctx = stub2dContext(canvas);
  return canvas;
};
const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {},
  addEventListener() {}, querySelector: () => null,
  dataset: {},
  getBoundingClientRect: () => ({ ...currentRect }),
});
const canvas = stubCanvas();
const doc = {
  getElementById: (id) => (id === 'game' ? canvas : stubElement()),
  querySelector: () => null,
  addEventListener: (type, fn) => { (docListeners[type] ??= []).push(fn); },
  removeEventListener: (type, fn) => {
    const list = docListeners[type] ?? [];
    const at = list.indexOf(fn);
    if (at >= 0) list.splice(at, 1);
  },
  createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
  exitFullscreen: () => Promise.resolve(),
  documentElement: { requestFullscreen: () => Promise.resolve(), setAttribute() {} },
  fullscreenElement: null,
  activeElement: null,
  hidden: false,
  visibilityState: 'visible',
};
// Genuine modular Pack-1 stack: the input-router lane installs the real
// document-level margin clamp via canvas.ownerDocument (legacy app import
// retired), so wire the stub canvas to the stub document first.
canvas.ownerDocument = doc;
const c = createRop1HostContext({ GAME_PACK: { id: 1 }, doc, dom: { canvas }, canvas, screen: 'game' });
c.installMarginTouchClamp();

const fireDocPointerdown = (event) => {
  for (const fn of docListeners.pointerdown ?? []) fn(event);
};
const bodyTarget = () => ({ tagName: 'BODY', closest: () => null });

test('S05-01 margin non-primary buttons are dropped; primary and touch keep the clamped edge tap', () => {
  const routed = [];
  c.setMarginTapHandler((clamped, event) => { routed.push({ clamped, event }); });
  try {
    // Geometry mirrors the defect locus: picture x290..710, left margin at
    // page x170, right margin at page x770, rect top=150 inside height 700.
    const leftMargin = { target: bodyTarget(), clientX: 170, clientY: 465 };
    const rightMargin = { target: bodyTarget(), clientX: 770, clientY: 465 };
    // Right (2) and middle (1) buttons never reach the game from either margin.
    fireDocPointerdown({ ...leftMargin, pointerType: 'mouse', button: 2 });
    fireDocPointerdown({ ...rightMargin, pointerType: 'mouse', button: 2 });
    fireDocPointerdown({ ...leftMargin, pointerType: 'mouse', button: 1 });
    fireDocPointerdown({ ...rightMargin, pointerType: 'mouse', button: 1 });
    assert.equal(routed.length, 0, 'non-primary margin presses must be dropped');
    // Primary mouse click still produces the clamped edge tap on both sides.
    fireDocPointerdown({ ...leftMargin, pointerType: 'mouse', button: 0 });
    assert.equal(routed.length, 1, 'primary left-margin press must route');
    assert.deepEqual(routed[0].clamped, { x: 0, y: 180 });
    fireDocPointerdown({ ...rightMargin, pointerType: 'mouse', button: 0 });
    assert.equal(routed.length, 2, 'primary right-margin press must route');
    assert.deepEqual(routed[1].clamped, { x: 239, y: 180 });
    // Touch (button 0) keeps the clamped behaviour too.
    fireDocPointerdown({ ...leftMargin, pointerType: 'touch', button: 0, isPrimary: true });
    assert.equal(routed.length, 3, 'touch margin press must route');
    assert.deepEqual(routed[2].clamped, { x: 0, y: 180 });
  } finally {
    c.setMarginTapHandler(null);
    disposeRop1HostContext(c);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-r28-b282-key1-during-walk.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-r28-b282-key1-during-walk", async () => {
// R28-S05-01: Approved ROP1-B282 key-1 toggle must not run during a cursor
// OK motion (the walk confirmation). Native (libroomofprey1.arm32):
// GameFrame_KeyProcess 0x3da40 routes key 49 (0x3d784 dispatch) to
// GameData_initOtherUser 0x3b5b4 (useData[2] = -1, GameData_setUseChar
// shape) then mov r0,#0 and bl Cursor_changeCursor 0x2fd94 with no test of
// the OK latch (cursor+0x4d) or the motion (cursor+0x2c);
// Cursor_changeCursor 0x2fdb8 ldr r2,[r4,#0x28]; 0x2fdbc cmp r2,#2;
// 0x2fdc0 beq 0x2fe0c (return) stores nothing for the walk cursor (type 2),
// so the running foot motion (Cursor_pressOkKey 0x2fe80: setGCurMotion
// -1,1,1 + +0x4d=1) finishes in Cursor_drawCursor 0x30a98 (foot bank
// 0x30b34..0x30b60, frame >= SS_getMaxFrame -> tail to Cursor_doingOkKey
// 0x30c08) and Cursor_doingOkKey 0x30a20 bl EventMgr_OnEventMsgOkKey
// 0x394e8 dispatches with cursor type 2. The HUD '1' icon follows the same
// key: GameFrame_checkTouchPoint 0x3c8a8 area builds r0=0x31 and the
// indirect nBASE_KeyPressed call (0x3c8c4 mov r0,#0x31) reaches the key 49
// case. Approved ROP1-B262 gates key 3 the same way (src/app.js
// cycleItemAction: confirmation.motion !== 0); this pins the same gate
// for key 1 / HUD '1' on the B282 open-door branch only.
//
// The gesture: shipped map 35 door 0 is open on entry (imageIndex -1,
// state 1, event 2). Item armed, walk cursor shown over the door, OK
// starts the 8-frame foot confirmation; key 1 / HUD '1' lands inside the
// motion; the walk must finish at the 8th paint (func 1) and key 1
// outside the motion still toggles as B282 says.

const read = path => JSON.parse(readFileSync(new URL(path, __TESTS_URL), 'utf8'));
const mapsJson = read('../public/assets/maps.json');
const manifest = read('../public/assets/manifest.json');
const images = new Map(manifest.images.map(image => [image.id, image]));
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record?.name?.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  const first = images.get(record.imageIds?.[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
const shippedMap35 = JSON.parse(JSON.stringify(mapsJson.maps.find(entry => entry.id === 35)));

function drive(check) {
  for (let i = 0; i < 1000; i += 1) {
    if (check()) return true;
    const snap = this.session.snapshot();
    if (snap.wait === 'dialogue') this.session.advanceDialogue();
    else if (snap.wait === 'popup') this.session.dismissPopup();
    else if (snap.wait === 'select') this.session.respondSelect(0);
    else this.session.tick();
    if (this.session.wait !== 'loader') this.session.didRender();
  }
  return false;
}

// Open-door walk cursor with an item selected underneath: after
// pickUseSlot the item cursor shows; a key-1 outside the motion toggles
// to the walk cursor (B282), leaving useCursorIdx armed (saved item
// type under the walk cursor, Cursor_ChangeFootCursor 0x2fd2c..0x2fd3c).
function fixture() {
  const h = makeS05Host({ map: shippedMap35, imageDimensions, realTimer: true, hud: true });
  h.c.timerRun = { running: true, minutes: 10, endsAt: 1000000, remainingMs: 999000 };
  const roomReached = () => isRoomIdle(h.session.snapshot()) && h.session.nativeCursorNeedsCheck;
  assert.equal(drive.call(h, roomReached), true, 'shipped map 35 reached its first room frame');
  h.session.tick(); // one-shot Cursor_CheckObject
  const door = h.session.game.doors[0];
  assert.equal(door.imageIndex, -1, 'door 0 is a no-image door');
  assert.notEqual(door.state, 0, 'door 0 is open on entry');
  h.session.moveCursorImmediate(door.x, door.y, 'test');
  assert.deepEqual(h.session.nativeCursorInput.contact?.hit, { kind: 'door', index: 0, eventId: 2 });
  assert.equal(h.session.nativeCursorInput.contact?.mode, 'foot', 'resting on the open door shows the walk cursor');
  insertItem(h.session.game, 42);
  pickUseSlot(h.session, h.session.game.itemSlots.indexOf(42));
  assert.equal(h.session.nativeCursorInput.contact?.mode, 'item', 'the item cursor shows after use');
  assert.equal(h.session.game.cursorType, 1, 'the item cursor type is armed');
  // Key-1 toggle outside any OK motion: item -> walk (B282 preserved).
  h.c.resetActorAction();
  h.c.processNativeCursorInput();
  assert.equal(h.session.nativeCursorInput.contact?.mode, 'foot', 'key 1 outside the motion gives the walk cursor');
  assert.equal(h.session.nativeCursorInput.visualMode, 'foot');
  assert.equal(h.session.game.cursorType, 0, 'the type toggles to 0');
  assert.equal(h.session.game.useCursorIdx, 42, 'the item stays selected under the walk cursor');
  return h;
}

function frame(h) {
  h.c.processNativeCursorInput();
  h.session.tick();
  const snap = h.session.snapshot();
  const plan = describeCursor(snap, {
    layout: resolveSceneLayout(h.session.mapsById.get(snap.mapId), snap), spriteDefs: h.c.sprites,
  });
  const sceneState = { map: { cursor: plan, covered: snap.covered === true,
    mapEffect: snap.mapEffect ?? null }, timer: null, face: null, placedAdvances: [] };
  const receipt = h.c.nativeCursorPaintReceipt(sceneState, true);
  const dispatched = receipt ? h.c.finishNativeCursorPaint(receipt, h.c.request) : false;
  h.session.didRender();
  return { dispatched, wait: h.session.wait };
}

function startConfirm(h) {
  h.c.currentNativeCursorOwner(true).input.queueKey({ kind: 'ok', nativeKey: -5 });
  const first = frame(h);
  assert.equal(first.dispatched, false);
  frame(h);
  frame(h);
  const confirmation = h.session.nativeCursorInput.confirmation;
  assert.equal(confirmation?.mode, 'foot', 'the walk motion runs');
  assert.equal(confirmation?.frameCount, 8, 'the foot duration is 8 frames');
  assert.equal(confirmation?.frame, 3, 'three foot paints leave five before the dispatch');
}

function assertWalkUntouched(h, label) {
  assert.equal(h.session.game.cursorType, 0, `${label}: the cursor is still the walk type`);
  assert.equal(h.session.nativeCursorInput.visualMode, 'foot', `${label}: the walk cursor still shows`);
  assert.equal(h.session.nativeCursorInput.contact?.mode, 'foot', `${label}: the contact is still foot`);
  const confirmation = h.session.nativeCursorInput.confirmation;
  assert.equal(confirmation?.mode, 'foot', `${label}: the motion is still the foot walk`);
  assert.equal(confirmation?.frameCount, 8, `${label}: the walk duration is untouched`);
  assert.equal(h.session.game.useCursorIdx, 42, `${label}: the item stays selected`);
  assert.equal(h.session.game.useData[2], -1, `${label}: the actor reset (GameData_initOtherUser) still runs`);
}

function finishWalk(h) {
  let dispatched = false;
  let last = null;
  for (let i = 0; i < 8 && !dispatched; i += 1) {
    last = frame(h);
    dispatched = last.dispatched;
  }
  assert.equal(dispatched, true, 'the walk dispatches at the 8th paint');
  assert.deepEqual(h.session.funcQueue.map(entry => entry.id), [1], 'the walk function runs, not the item wrong-item line');
  return last;
}

test('R28-S05-01: key 1 during the walk OK motion is ignored and the party walks (func 1)', () => {
  const h = fixture();
  startConfirm(h);
  // Prove GameData_initOtherUser still runs during the motion: stamp the
  // actor field, then key 1 must clear it while leaving the cursor alone.
  h.session.game.useData[2] = 7;
  h.c.resetActorAction(); // key 1 queued while the OK motion runs
  h.c.processNativeCursorInput(); // the following Process consumes the reset key
  assertWalkUntouched(h, 'key 1 during the walk motion');
  finishWalk(h);
});

test("R28-S05-01: the HUD '1' button during the walk OK motion is ignored and the party walks (func 1)", () => {
  const h = fixture();
  startConfirm(h);
  h.session.game.useData[2] = 7;
  h.c.dispatchHudAction('cursor-reset'); // HUD '1' button queued while the OK motion runs
  h.c.processNativeCursorInput();
  assertWalkUntouched(h, "HUD '1' during the walk motion");
  finishWalk(h);
});

test('R28-S05-01: key 1 outside the OK motion still toggles as Approved ROP1-B282 says', () => {
  const h = fixture();
  // fixture left the walk cursor shown with the item selected; key 1
  // outside the motion re-arms the item cursor at once.
  h.session.game.useData[2] = 7;
  h.c.resetActorAction();
  h.c.processNativeCursorInput();
  assert.equal(h.session.game.cursorType, 1, 'key 1 outside the motion re-arms the item type');
  assert.equal(h.session.nativeCursorInput.contact?.mode, 'item', 'the item cursor shows again');
  assert.equal(h.session.game.useData[2], -1, 'the actor reset still runs outside the motion');
  // And back to the walk cursor on the next key 1.
  h.c.resetActorAction();
  h.c.processNativeCursorInput();
  assert.equal(h.session.game.cursorType, 0, 'key 1 toggles back to the walk type');
  assert.equal(h.session.nativeCursorInput.contact?.mode, 'foot', 'the walk cursor shows again');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s06-02-minigame-key-compose.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s06-02-minigame-key-compose", async () => {
/**
 * S06-02 (round 15): Compose Approved ROP1-B45 and Approved ROP1-B130 in Pack-1 minigames.
 *
 * Native reference (libroomofprey1.arm32):
 *   - MiniGame_KeyPressed @ 0x53ff0: loads _iKeyCode (0x54010), compares -9999 (0x54014..0x54018),
 *     and stores the key only when _iKeyCode == -9999 (0x5402c); later key-downs are dropped.
 *   - MiniGame_KeyReleased @ 0x53f20: writes -9999 to _iKeyCode unconditionally for any key-up
 *     (0x53f54..0x53f60), losing taps released before the next MiniGame_Render (0x54d88).
 *   - MiniGame_KeyProc @ 0x542ac: popup 0 acknowledges on -5 (0x542f8), '5' / 0x35 (0x542fc) or
 *     -16 (0x54304) -> MiniGame_SetPop(-1) (0x54390) + _iKeyCode = -9999 (0x543a4), while any
 *     other key returns at 0x5430c leaving the popup open; popups 2/3 acknowledge at 0x54360..0x5438c
 *     -> MiniGame_ExitMiniGame(1/0).
 *
 * Composed port rule (Approved ROP1-B45 + Approved ROP1-B130):
 *   - A released, unconsumed acknowledgement or active action is kept for its Render (B45).
 *   - A replacement key admitted after release (B130) is handled on the following Render after
 *     that retained action, never overwriting it; popup acknowledgement remains single-action.
 */

const key = (value, code = /^\d$/.test(value) ? `Digit${value}` : value) => ({ key: value, code });

function createHarness(id, { popup = 0 } = {}) {
  let time = 2000;
  let seq = 0;
  const callbacks = new Map();
  const exits = [];
  const session = new MiniGameSession({ id });
  if (popup !== 0) {
    if (popup === -1) session.dispatch({ type: 'confirm' });
    else session.openPopup(popup);
  }
  const controller = createMiniGameController(session, {
    nativeKeyRender: [0, 2, 3, 4, 5, 6].includes(id),
    nativeDryerInput: id === 1,
    now: () => time,
    onNativeDryerPoint: (pt) => steamHitFromPoint(pt.x, pt.y),
    onNativeWallPoint: (pt) => wallHitFromPoint(pt.x, pt.y),
    onExit: (res) => exits.push(res),
    scheduler: {
      requestFrame(fn) {
        const token = ++seq;
        callbacks.set(token, fn);
        return token;
      },
      cancelFrame(token) {
        callbacks.delete(token);
      },
    },
  });
  return {
    session,
    controller,
    exits,
    frame(dt = 55) {
      time += dt;
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const fn of due) fn();
      return session.snapshot();
    },
  };
}

for (const id of [0, 1, 2, 3, 4, 5, 6]) {
  test(`S06-02: ID${id} intro OK tap then replacement key before Render dismisses popup first, then applies replacement`, () => {
    const h = createHarness(id);
    try {
      assert.equal(h.session.snapshot().popup, 0);
      const beforeBoard = id === 2 ? [...h.session.snapshot().board] : null;

      // Tap and release OK (Enter), then press a family-active replacement key before Render 1.
      h.controller.routeKeyEvent(key('Enter'));
      assert.equal(h.controller.routeKeyUp(key('Enter')), true);

      // S24-06: the cell-7 digit is 2 (bottom-middle).
      const replacement = id === 2 ? key('2') : id === 3 ? key('ArrowLeft') : key('ArrowRight');
      h.controller.routeKeyEvent(replacement);

      // Render 1 consumes the retained OK acknowledgement (popup 0 -> -1).
      const afterRender1 = h.frame();
      assert.equal(afterRender1.popup, -1, `ID${id}: retained OK must dismiss intro popup at Render 1`);
      if (id === 0 || id === 1) {
        assert.equal(afterRender1.selected, 0, `ID${id}: replacement move waits for Render 2`);
      } else if (id === 2) {
        assert.deepEqual(afterRender1.board, beforeBoard, 'ID2: replacement cell move waits for Render 2');
      } else if (id === 3) {
        assert.equal(afterRender1.positions[0].x, 77, 'ID3: replacement slate move waits for Render 2');
      } else {
        assert.equal(afterRender1.selectedDigit, 0, `ID${id}: replacement digit select waits for Render 2`);
      }

      // Render 2 consumes the replacement key admitted by B130.
      const afterRender2 = h.frame();
      assert.equal(afterRender2.popup, -1);
      if (id === 0 || id === 1) {
        assert.equal(afterRender2.selected, 1, `ID${id}: replacement ArrowRight moves selection at Render 2`);
      } else if (id === 2) {
        // Initial PUZ_INITIAL has blank (99) at index 8, so '2' (cell 7) slides right into index 8.
        assert.notDeepEqual(afterRender2.board, beforeBoard, 'ID2: replacement Digit2 slides adjacent tile at Render 2');
      } else if (id === 3) {
        assert.equal(afterRender2.positions[0].x, 76, 'ID3: replacement ArrowLeft moves slate at Render 2');
        // Because ArrowLeft is still physically held, ID3 continues moving on Render 3 until released.
        const afterRender3 = h.frame();
        assert.equal(afterRender3.positions[0].x, 75, 'ID3: held replacement ArrowLeft continues moving at Render 3');
        assert.equal(h.controller.routeKeyUp(replacement), true);
        const afterRender4 = h.frame();
        assert.equal(afterRender4.positions[0].x, 75, 'ID3: releasing replacement ArrowLeft stops movement');
      } else {
        assert.equal(afterRender2.selectedDigit, 1, `ID${id}: replacement ArrowRight selects digit 1 at Render 2`);
      }
    } finally {
      h.controller.destroy();
    }
  });
}

for (const id of [0, 1, 2, 3, 4, 5, 6]) {
  test(`S06-02: ID${id} result popups 2/3 still exit when OK tap is followed by another key before Render`, () => {
    for (const popup of [2, 3]) {
      const h = createHarness(id, { popup });
      try {
        h.controller.routeKeyEvent(key('Enter'));
        assert.equal(h.controller.routeKeyUp(key('Enter')), true);
        h.controller.routeKeyEvent(key('ArrowRight'));

        h.frame();
        assert.equal(h.controller.finished, true, `ID${id} popup ${popup}: retained OK exits at Render 1`);
        assert.equal(h.exits.length, 1);
        assert.equal(h.exits[0].outcome, popup === 2 ? 'success' : 'failure');
      } finally {
        h.controller.destroy();
      }
    }
  });
}

for (const id of [0, 1, 2, 3, 4, 5, 6]) {
  test(`S06-02: ID${id} popup acknowledgement stays a single action when a second ack arrives before Render`, () => {
    for (const secondAck of [key('Enter'), key('5'), key('Escape')]) {
      const h = createHarness(id);
      try {
        h.controller.routeKeyEvent(key('Enter'));
        assert.equal(h.controller.routeKeyUp(key('Enter')), true);
        h.controller.routeKeyEvent(secondAck);

        const r1 = h.frame();
        assert.equal(r1.popup, -1, `ID${id}: first Render dismisses intro popup`);
        assert.equal(h.controller.finished, false);

        const r2 = h.frame();
        assert.equal(r2.popup, -1, `ID${id}: second Render does not re-fire popup ack in active play`);
        assert.equal(h.controller.finished, false, `ID${id}: second ack (${secondAck.key}) must not exit or fail`);
        if (id === 0) {
          assert.deepEqual(r2.counters, [0, 0, 0, 0, 0, 0], 'ID0: second Enter/5 does not hit wall');
        }
      } finally {
        h.controller.destroy();
      }
    }
  });
}

test('S06-02: active-play released action composes in FIFO order with B130 replacement across families', () => {
  // ID0 Wall: ArrowRight tap then Enter before Render -> moves to cell 1 at Render 1, hits cell 1 at Render 2.
  const wall = createHarness(0, { popup: -1 });
  try {
    wall.controller.routeKeyEvent(key('ArrowRight'));
    wall.controller.routeKeyUp(key('ArrowRight'));
    wall.controller.routeKeyEvent(key('Enter'));

    const s1 = wall.frame();
    assert.equal(s1.selected, 1);
    assert.deepEqual(s1.counters, [0, 0, 0, 0, 0, 0]);

    const s2 = wall.frame();
    assert.equal(s2.selected, 1);
    assert.deepEqual(s2.counters, [0, 1, 0, 0, 0, 0]);
  } finally {
    wall.controller.destroy();
  }

  // ID4 Lock: ArrowUp tap then ArrowRight before Render -> increments digit 0 at Render 1, selects digit 1 at Render 2.
  const lock = createHarness(4, { popup: -1 });
  try {
    lock.controller.routeKeyEvent(key('ArrowUp'));
    lock.controller.routeKeyUp(key('ArrowUp'));
    lock.controller.routeKeyEvent(key('ArrowRight'));

    const s1 = lock.frame();
    assert.deepEqual(s1.digits, [1, 0, 0]);
    assert.equal(s1.selectedDigit, 0);

    const s2 = lock.frame();
    assert.deepEqual(s2.digits, [1, 0, 0]);
    assert.equal(s2.selectedDigit, 1);
  } finally {
    lock.controller.destroy();
  }

  // ID3 Slate: '#' (select layer 2) tap then held ArrowLeft before Render -> selects layer 2 then moves layer 2.
  const slate = createHarness(3, { popup: -1 });
  try {
    const startLayer0X = slate.session.snapshot().positions[0].x;
    const startLayer2X = slate.session.snapshot().positions[2].x;
    slate.controller.routeKeyEvent(key('#', 'NumpadSubtract'));
    slate.controller.routeKeyUp(key('#', 'NumpadSubtract'));
    slate.controller.routeKeyEvent(key('ArrowLeft'));
    // Unrelated key-up while replacement ArrowLeft is held leaves ArrowLeft held (B130).
    assert.equal(slate.controller.routeKeyUp(key('*', 'NumpadMultiply')), true);

    const s1 = slate.frame();
    assert.equal(s1.selectedLayer, 2);
    assert.equal(s1.positions[2].x, startLayer2X);

    const s2 = slate.frame();
    assert.equal(s2.positions[0].x, startLayer0X);
    assert.equal(s2.positions[2].x, startLayer2X - 1);

    const s3 = slate.frame();
    assert.equal(s3.positions[2].x, startLayer2X - 2);
  } finally {
    slate.controller.destroy();
  }
});

test('S06-02: mounted view document keydown/keyup capture preserves intro OK tap followed by ArrowRight (ID0 and ID1)', () => {
  class DomEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.nodeType = 1;
      this.className = '';
      this.textContent = '';
      this.style = {};
      this.children = [];
      this._parent = null;
      this._listeners = [];
      this._attrs = new Map();
      this.disabled = false;
      this.width = 240;
      this.height = 400;
    }

    get parentNode() { return this._parent; }
    set innerHTML(v) {
      this._html = String(v);
      for (const c of this.children) c._parent = null;
      this.children = [];
    }

    get innerHTML() { return this._html ?? ''; }
    append(...nodes) {
      for (const n of nodes) {
        n._parent = this;
        this.children.push(n);
      }
    }

    setAttribute(k, v) { this._attrs.set(k, String(v)); }
    getAttribute(k) { return this._attrs.get(k) ?? null; }
    getBoundingClientRect() { return { left: 0, top: 0, width: this.width, height: this.height }; }
    getContext(kind) {
      if (kind !== '2d') return null;
      return {
        drawImage() {},
        clearRect() {},
        fillRect() {},
        getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        putImageData() {},
      };
    }

    addEventListener(type, fn, opts = {}) {
      const rec = { type, fn };
      this._listeners.push(rec);
      const sig = opts?.signal;
      if (sig) {
        if (sig.aborted) this._listeners.splice(this._listeners.indexOf(rec), 1);
        else {
          sig.addEventListener('abort', () => {
            const idx = this._listeners.indexOf(rec);
            if (idx >= 0) this._listeners.splice(idx, 1);
          }, { once: true });
        }
      }
    }

    removeEventListener(type, fn) {
      this._listeners = this._listeners.filter((l) => !(l.type === type && l.fn === fn));
    }

    dispatchEvent(ev) {
      ev.target ??= this;
      ev.preventDefault ??= () => { ev.defaultPrevented = true; };
      ev.stopPropagation ??= () => { ev.stopped = true; };
      for (const l of [...this._listeners]) {
        if (l.type === ev.type) l.fn.call(this, ev);
      }
      return !ev.defaultPrevented;
    }
  }

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevImg = globalThis.Image;
  const doc = new DomEl('document');
  doc.hidden = false;
  doc.createElement = (tag) => new DomEl(tag);
  const win = new DomEl('window');
  class StubImage {
    set src(v) { this._src = v; }
    get src() { return this._src; }
  }
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.Image = StubImage;

  try {
    for (const id of [0, 1]) {
      let now = 5000;
      let seq = 0;
      const frames = new Map();
      const parent = doc.createElement('div');
      const session = new MiniGameSession({ id });
      const handle = mountMiniGame(parent, {
        session,
        nativeKeyRender: id === 0,
        nativeDryerInput: id === 1,
        now: () => now,
        scheduler: {
          requestFrame(fn) {
            const token = ++seq;
            frames.set(token, fn);
            return token;
          },
          cancelFrame(token) {
            frames.delete(token);
          },
        },
      });
      try {
        const stepFrame = (dt = 55) => {
          now += dt;
          const due = [...frames.values()];
          frames.clear();
          for (const fn of due) fn(now);
        };
        doc.dispatchEvent({ type: 'keydown', key: 'Enter', code: 'Enter', repeat: false });
        doc.dispatchEvent({ type: 'keyup', key: 'Enter', code: 'Enter' });
        doc.dispatchEvent({ type: 'keydown', key: 'ArrowRight', code: 'ArrowRight', repeat: false });

        stepFrame();
        assert.equal(session.snapshot().popup, -1, `mounted ID${id}: Render 1 dismisses intro popup`);
        assert.equal(session.snapshot().selected, 0);

        stepFrame();
        assert.equal(session.snapshot().selected, 1, `mounted ID${id}: Render 2 applies replacement ArrowRight`);
      } finally {
        handle.destroy();
      }
    }
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.Image = prevImg;
  }
});

test('S06-02: ID0 pointer wall OK after a released key takes the latch at the touched region', () => {
  // MiniGame_checkTouchPoint 0x532a4..0x5334c: the ID0 branch stores the
  // touched region (strb [obj+1], 0x53338) and then calls MiniGame_KeyPressed
  // with -5 (mvn 0x53340, blx 0x53348..0x5334c). MiniGame_KeyReleased
  // 0x53f54..0x53f60 has already cleared _iKeyCode on the arrow key-up, so
  // the APK latches the touch OK and KeyProc 0x542ac hits the touched region
  // in that same Render.
  const h = createHarness(0, { popup: -1 });
  try {
    assert.equal(wallHitFromPoint(60, 128), 0, 'fixture point belongs to wall region 0');
    h.controller.routeKeyEvent(key('ArrowDown'));
    assert.equal(h.controller.routeKeyUp(key('ArrowDown')), true);
    assert.equal(h.controller.queueNativeWallPoint({ x: 60, y: 128 }), true);

    const r1 = h.frame();
    assert.equal(r1.selected, 0, 'pointer OK must own the latch at the touched region');
    assert.deepEqual(r1.counters, [1, 0, 0, 0, 0, 0], 'touched region 0 is hit at Render 1');

    const r2 = h.frame();
    assert.equal(r2.selected, 0);
    assert.deepEqual(r2.counters, [1, 0, 0, 0, 0, 0], 'released ArrowDown is not replayed after the pointer OK');
  } finally {
    h.controller.destroy();
  }
});

test('S06-02: ID0 pointer wall OK is dropped while the newest queued key is still held', () => {
  // MiniGame_KeyPressed 0x53ff0 latches only while _iKeyCode == -9999
  // (ldr 0x54010, cmp 0x54014, beq 0x54018, str 0x5402c) and
  // MiniGame_KeyReleased 0x53f20 writes -9999 for any key-up
  // (0x53f54..0x53f60). The ArrowDown tap is cleared by its key-up, the held
  // ArrowRight owns the latch, so the ID0 checkTouchPoint 0x532a4..0x5334c
  // KeyPressed(-5) (mvn 0x53340) returns at 0x54018 and KeyProc 0x542ac runs
  // ArrowRight from the touched region: selected 0 -> 1, no hit.
  const h = createHarness(0, { popup: -1 });
  try {
    assert.equal(wallHitFromPoint(60, 128), 0, 'fixture point belongs to wall region 0');
    h.controller.routeKeyEvent(key('ArrowDown'));
    assert.equal(h.controller.routeKeyUp(key('ArrowDown')), true);
    h.controller.routeKeyEvent(key('ArrowRight')); // still held
    assert.equal(h.controller.queueNativeWallPoint({ x: 60, y: 128 }), true);

    const r1 = h.frame();
    assert.equal(r1.selected, 1, 'held ArrowRight owns the latch from the touched region');
    assert.deepEqual(r1.counters, [0, 0, 0, 0, 0, 0], 'touch OK is dropped, no hit at Render 1');

    const r2 = h.frame();
    assert.equal(r2.selected, 1);
    assert.deepEqual(r2.counters, [0, 0, 0, 0, 0, 0], 'no hit after the held key acted');
  } finally {
    h.controller.destroy();
  }
});

test('S06-UNREL: popup touch OK replaces a latched acknowledge key and bumps the ID1 press revision', () => {
  // MiniGame_checkTouchPoint popup branch 0x53078..0x53088 calls
  // MiniGame_KeyPressed(-5). The port's approved touch acknowledgement
  // (ROP1-B130) re-latches that OK even when an acknowledge key already owns
  // the slot, so the ID1 draw-counter reset revision is bumped again.
  const h = createHarness(1);
  try {
    h.controller.routeKeyEvent(key('Enter'));
    assert.equal(h.controller._nativeDryerPressRevision, 1);
    h.controller.routeKeyEvent({ key: 'Enter', code: 'Enter', touchAck: true });
    assert.equal(h.controller._nativeDryerPressRevision, 2,
      'touch OK replaces the latched Enter and admits a fresh confirm');
    assert.equal(h.controller._pendingNativeKey?.key, 'Enter');
    assert.equal(h.controller._pendingNativeKeyReleased, false);

    const r1 = h.frame();
    assert.equal(r1.popup, -1, 'single touch OK dismisses the intro popup');
  } finally {
    h.controller.destroy();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s06-camera-menu.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s06-camera-menu", async () => {
// GameFrame_KeyPressed 0x3dc70..0x3dc8c admits the first raw key even
// while getCameraState is nonzero. KeyProcess 0x3d7ac..0x3d7b4 returns
// before clearing it. Once stationary, 0x3d8f4..0x3d924 opens tab 0/1/2
// for raw -16/55/57 respectively.
for (const [tab, raw] of [[0, -16], [1, 55], [2, 57]]) {
  test(`S06-03 raw ${raw} survives camera motion and opens tab ${tab}`, () => {
    const h = makeS05Host();
    h.reserve();
    assert.ok(h.session.cursorCameraTarget);
    assert.equal(h.c.openNativeMenu(tab, { keyboard: true }), true);
    assert.equal(h.session.nativeCursorInput.key.nativeKey, raw);
    let ticks = 0;
    while (h.session.cursorCameraTarget !== null) {
      assert.ok(++ticks < 100, 'real VM camera converges');
      h.step();
      assert.equal(h.menu.isOpen(), false);
      assert.equal(h.session.nativeCursorInput.key.nativeKey, raw);
      assert.equal(h.c.pendingNativeMenuOpen.tab, tab);
    }
    h.step();
    assert.equal(h.session.nativeCursorInput.key, null);
    assert.equal(h.menu.isOpen(), true);
    assert.equal(h.menu.snapshot().tab, tab);
  });

  // S05-01: GameFrame_KeyReleased 0x3cfe4 stores -9999 on the key-up itself, so
  // a press released before the first camera-gated Process is already gone when
  // that Process (0x3d7ac..0x3d7b4) runs; the deferred menu never opens.
  test(`S05-01 releasing raw ${raw} during the pan drops the deferred menu`, () => {
    const h = makeS05Host(); h.reserve();
    h.c.openNativeMenu(tab, { keyboard: true });
    h.c.releaseNativeRoomKey(({ '-16': 'cancel', 55: 'chars', 57: 'keywords' })[raw]);
    assert.equal(h.session.nativeCursorInput.pendingRelease, true,
      'no Process has seen this press, so ROP1-B90 latches it');
    h.step();
    assert.equal(h.session.nativeCursorInput.key, null, 'the gate Process dropped the latch');
    assert.equal(h.c.pendingNativeMenuOpen, null);
    let ticks = 0;
    while (h.session.cursorCameraTarget !== null) {
      assert.ok(++ticks < 100);
      h.step();
      assert.equal(h.menu.isOpen(), false);
    }
    h.step();
    assert.equal(h.menu.isOpen(), false, 'nothing opens after the pan');
  });

  test(`S06-03 an unrelated raw UP keeps the deferred menu ${raw}`, () => {
    const h = makeS05Host(); h.reserve();
    h.c.openNativeMenu(tab, { keyboard: true });
    h.c.releaseNativeRoomKey('confirm');
    assert.equal(h.session.nativeCursorInput.key.nativeKey, raw,
      'a different key UP must not cancel the stored menu command');
    while (h.session.cursorCameraTarget !== null) h.step();
    h.step();
    assert.equal(h.menu.isOpen(), true);
    assert.equal(h.menu.snapshot().tab, tab);
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s06-v240-map-softkey-label.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s06-v240-map-softkey-label", async () => {
/**
 * Approved ROP1-B240 (S06-V01, round 22): Pack 1 does not paint the
 * bottom-left '*MAP' soft-key label while the current map has no minimap
 * floor.
 *
 * Native reference (libroomofprey1.arm32):
 * - GameFrame_drawGameLBack 0x3cbd8 paints p/_IMG_G_UI child 1 through
 *   MI_DrawImage (0x3ccd8) at (2,398) anchor 0xc unconditionally; it reads
 *   only _lcdG/_imgGameUi/_imgTouchUI, never the map id or _loadFloor.
 * - loadMiniMap 0x5bd34..0x5bd7c takes the getFloor path only for
 *   mapId < FLOOR_IDX[0] (0x6e460 = 34); for 34..99 it runs
 *   loadRoomFloor(0) and then `mvn r2,#0; strb r2,[_loadFloor]`
 *   (0x8bd75), so _loadFloor = -1.
 * - MiniMap_OnMsgMiniMap 0x56504..0x56564 compares _loadFloor with -1
 *   (`cmn r3,#1; beq`) and returns without MainFrame_ElementAt: the '*'
 *   key and the touch zone x0..40, y380..400 send key 42 (GameFrame_
 *   checkTouchPoint 0x3c700 -> nBASE_KeyPressed) but nothing opens.
 *
 * The APK therefore paints a control that does nothing on maps >= 34.
 * Owner decision 2026-11-13 (Approved ROP1-B240): hide the label there.
 * The bare soft-key strip background is what remains; maps 0..33 keep the
 * native label and the '*' key/touch stay without effect on >= 34 (no
 * notice, no other action). Packs 2-6 are untouched.
 */

const env = createSoftwareCanvas(process.cwd());
after(() => env.restore());

// p/_IMG_G_UI child 1 is the 36x9 '*MAP' raster: (2,398) anchor 0xc puts
// its top-left at (2,389).
const LABEL = { child: 1, x: 2, y: 389, w: 36, h: 9 };
const LABEL_PROBE = [10, 392];
// Same backing row, right of the label box but still inside the left
// rounded backing (x0..56 at y390..399): the bare strip background.
const STRIP_PROBE = [45, 392];
const RED = [255, 0, 0, 255];

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifestJson = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const imageDimensions = {};
for (const record of manifestJson.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const first = manifestJson.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: first.width, h: first.height };
}

const art = (() => {
  const ui = HUD_CHILD_DIMS.map((dims, index) => {
    const canvas = env.createCanvas(dims.w, dims.h);
    if (index === LABEL.child) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = `rgb(${RED[0]},${RED[1]},${RED[2]})`;
      ctx.fillRect(0, 0, dims.w, dims.h);
    }
    return canvas;
  });
  const touch = env.createCanvas(HUD_TOUCH_DIMS.w, HUD_TOUCH_DIMS.h);
  const background = env.createCanvas(100, 100);
  background.getContext('2d').fillStyle = 'rgb(0,0,0)';
  background.getContext('2d').fillRect(0, 0, 100, 100);
  return { ui, touch, background };
})();

function scene(mapId) {
  return {
    screen: 'scene',
    map: {
      background: { url: 'bg', format: 'png' }, mapW: 100, mapH: 100,
      camera: { x: 0, y: 0 }, sprites: [], markers: [], cursor: null, mapId,
    },
    overlay: null, effectSprite: null, effectImage: null, closeup: null,
    face: null, frame: null, name: null, text: null, popup: null, icons: null,
    hud: {
      outer: true, bottom: 'full', textRight: null, mapId,
      ui: [0, 1, 2, 3, 4, 5].map((index) => ({ url: `ui${index}`, format: 'png' })),
      touch: { url: 'touch', format: 'png' },
    },
  };
}

/** Real Renderer.render -> paintHudFullBottom with the scene's hud.mapId. */
async function renderRoomIdle(mapId) {
  const canvas = env.createCanvas(240, 400);
  const renderer = new Renderer(canvas);
  renderer.loadImage = async (url) => {
    if (url === 'bg') return art.background;
    if (url === 'touch') return art.touch;
    return art.ui[Number(url.slice(2))];
  };
  const anchored = [];
  const draw = renderer.drawAnchored.bind(renderer);
  renderer.drawAnchored = (source, x, y, anchor, ...rest) => {
    anchored.push({ source, x, y, anchor });
    return draw(source, x, y, anchor, ...rest);
  };
  const result = await renderer.render(scene(mapId));
  assert.equal(result.status, 'painted', `map ${mapId} painted`);
  const ctx = canvas.getContext('2d');
  const pixel = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data);
  return {
    canvas,
    rgba: ctx.getImageData(0, 0, 240, 400).data,
    pixel,
    labelDrawn: anchored.some((entry) => entry.source === art.ui[LABEL.child]
      && entry.x === 2 && entry.y === 398 && entry.anchor === 0x0c),
  };
}

function labelBoxPixels(shot) {
  const pixels = [];
  for (let y = LABEL.y; y < LABEL.y + LABEL.h; y += 1) {
    for (let x = LABEL.x; x < LABEL.x + LABEL.w; x += 1) pixels.push(shot.pixel(x, y));
  }
  return pixels;
}

test('map 34 and map 50 paint the bare soft-key strip, not the *MAP label', async () => {
  for (const mapId of [34, 50]) {
    assert.equal(minimapAddress(mapId), null, `map ${mapId} has no minimap floor`);
    const shot = await renderRoomIdle(mapId);
    assert.equal(shot.labelDrawn, false, `map ${mapId} does not draw child 1`);
    const strip = shot.pixel(...STRIP_PROBE);
    const box = labelBoxPixels(shot);
    assert.equal(box.length, LABEL.w * LABEL.h);
    for (const [index, pixel] of box.entries()) {
      assert.deepEqual(pixel, strip, `map ${mapId} label pixel ${index} is the strip background`);
    }
    assert.notDeepEqual(strip, RED);
    // The rest of the full bottom HUD is still painted: the left, center
    // and right backings and the five center touch-strip clips.
    assert.notDeepEqual(shot.pixel(120, 395), [255, 0, 0, 255]);
    assert.notDeepEqual(shot.pixel(220, 395), [255, 0, 0, 255]);
  }
});

test('map 0 and map 33 keep the native *MAP label, unchanged', async () => {
  const zero = await renderRoomIdle(0);
  const thirtyThree = await renderRoomIdle(33);
  for (const [mapId, shot] of [[0, zero], [33, thirtyThree]]) {
    assert.notEqual(minimapAddress(mapId), null, `map ${mapId} has a minimap floor`);
    assert.equal(shot.labelDrawn, true, `map ${mapId} draws child 1`);
    assert.deepEqual(shot.pixel(...LABEL_PROBE), RED, `map ${mapId} label pixel`);
    for (const pixel of labelBoxPixels(shot)) assert.deepEqual(pixel, RED);
  }
  assert.deepEqual(zero.rgba, thirtyThree.rgba, 'maps 0 and 33 are pixel-identical');
});

test('only the label box differs between a minimap floor and the basement', async () => {
  const above = await renderRoomIdle(33);
  const basement = await renderRoomIdle(34);
  for (let y = 0; y < 400; y += 1) {
    for (let x = 0; x < 240; x += 1) {
      const inLabel = x >= LABEL.x && x < LABEL.x + LABEL.w && y >= LABEL.y && y < LABEL.y + LABEL.h;
      if (inLabel) continue;
      const offset = (y * 240 + x) * 4;
      assert.deepEqual(
        Array.from(basement.rgba.slice(offset, offset + 4)),
        Array.from(above.rgba.slice(offset, offset + 4)),
        `pixel ${x},${y} outside the label box is unchanged`,
      );
    }
  }
});

test('entering map 34 from map 31 and returning to a floor toggles the label', async () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  const driveIdle = (want) => {
    for (let steps = 0; steps < 60000; steps += 1) {
      const snap = session.snapshot();
      if (snap.error) throw new Error(`map ${want} halted: ${snap.error.message}`);
      if (isRoomIdle(snap) && snap.mapId === want) return snap;
      if (snap.wait === 'dialogue') session.advanceDialogue();
      else if (snap.wait === 'popup') session.dismissPopup();
      else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
      else session.tick();
    }
    throw new Error(`map ${want} drive budget`);
  };
  driveIdle(0);
  session.loadMap(31);
  const at31 = driveIdle(31);
  assert.notEqual(minimapAddress(at31.mapId), null);
  assert.equal((await renderRoomIdle(at31.mapId)).labelDrawn, true);

  session.loadMap(34);
  const at34 = driveIdle(34);
  assert.equal(minimapAddress(at34.mapId), null);
  assert.equal((await renderRoomIdle(at34.mapId)).labelDrawn, false);

  session.loadMap(33);
  const back = driveIdle(33);
  assert.notEqual(minimapAddress(back.mapId), null);
  assert.equal((await renderRoomIdle(back.mapId)).labelDrawn, true);
});

test('* and the (20,390) tap keep their native mapping and stay without effect', async () => {
  // GameFrame_checkTouchPoint 0x3c700 still emits key 42 in the zone; the
  // gate is minimap availability, not input removal (Approved ROP1-B240).
  assert.deepEqual(hitTestHudBottom(20, 390), { key: '*', action: 'minimap' });
  assert.deepEqual(hitTestHudBottom(20, 390, undefined, { packId: 2 }), { key: '*', action: 'minimap' });
  // Room idle keeps the full bottom HUD owner (only the label child is
  // skipped); MiniMap_OnMsgMiniMap 0x56504 has no content for maps >= 34.
  assert.deepEqual(
    planHudForSnapshot({ error: null, wait: null, queue: [], mapId: 34, alpha: -1 }),
    { outer: true, bottom: 'full', textRight: null },
  );
  const maps = loadMaps(mapsJson);
  const sprites = loadSprites(spritesJson);
  const manifest = loadManifest(manifestJson, { base: 'http://127.0.0.1/' });
  const model = buildMinimapModel({
    mapId: 34, mapsById: maps, minimapBytes: [], spriteDefinitions: sprites, manifest,
  });
  assert.equal(model.available, false);
  assert.equal(model.floor, -1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-boot-timing.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-boot-timing", async () => {
function fixture(pack = 1) {
  setActiveGamePack(getGamePack(pack));
  let clock = 1000;
  const ticks = [];
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, request: 1, screen: 'loading', appHidden: false,
    gate: { issue: () => 1, current: () => 1, isCurrent: token => token === 1 },
    splash: null, splashArt: null, splashTitleReady: false, splashShownThisBoot: false,
    lastSplashTick: 0, titleFrame: 0, startBtn: {}, lastPanelSig: null,
    createStartupSplash, splashTickDue, SPLASH_CADENCE_MS: 50,
    // MIDASKernelManager::currentTime 0x690b8 reads ftime for timer samples.
    Date: { now: () => clock },
    performance: { now: () => clock },
    gameTouchClock: () => clock, requestAnimationFrame() {},
    renderer: { invalidate() {}, present() {}, ctx: makeStubCtx() }, syncChrome() {}, paintStartupLoader() {},
    splashOwnerTick() { ticks.push(clock); }, reportError(error) { throw error; },
    lastTick: 0, lastPlaytimeTick: 0, pauseTimerForAppHide() {}, resumeTimerAfterAppShow() {},
  });
  return { c, ticks, set(value) { clock = value; }, frame(value) { clock = value; c.frameLoop(value); } };
}

// onStartApp 0x569e4..0x569f0 installs loader2, then MyTimer_setTimer;
// MyTimer_setTimer 0x56848..0x56858 schedules 30ms before the 50ms menu period.
// S18-R32-01: the boot alarm is the same one-shot as the Show alarm
// (MainFrame_ShowNotify 0x4e264), so MIDASKernelManager::timerLoop 0x6913c
// admits it strictly at now+10>due: 1020 waits (equality), 1021 fires, then
// the steady 50ms grid runs from that callback (1071).
test('S07-01/B133/S18-R32-01: cached loader2 starts at 1021ms, then retains the 50ms menu cadence', () => {
  const h = fixture();
  h.c.enterStartupSplash(1);
  h.frame(1019); assert.deepEqual(h.ticks, []);
  h.frame(1020); assert.deepEqual(h.ticks, [], 'timerLoop 0x6913c strict +10: equality waits');
  h.frame(1021); assert.deepEqual(h.ticks, [1021]);
  h.frame(1070); assert.deepEqual(h.ticks, [1021]);
  h.frame(1071); assert.deepEqual(h.ticks, [1021, 1071]);
});

test('S07-01: other packs keep their startup anchor', () => {
  const h = fixture(2);
  h.c.enterStartupSplash(1);
  assert.equal(h.c.lastSplashTick, 0);
});

// MainFrame_HideNotify 0x4e294 unsets the timer; ShowNotify0x4e264 calls
// MyTimer_setTimer0x56848..0x56858, giving both loader and HandsOn 30ms.
// Approved ROP1-B133 (S21-V01): Show first callback (2021, strict now+10>due) stays; steady 50ms waits for 2071.
for (const presented of [false, true]) test(`S07-07/B133: splash resume rearms30ms (presented=${presented})`, () => {
  const h = fixture(); h.c.enterStartupSplash(1);
  if (presented) { h.c.splash.loadWhat = 0; h.c.splash.notePaintSuccess(0); }
  h.c.onAppHidden(); h.frame(1999); assert.deepEqual(h.ticks, []);
  h.set(2000); h.c.onAppVisible();
  h.frame(2000); h.frame(2020); assert.deepEqual(h.ticks, []);
  h.frame(2021); assert.deepEqual(h.ticks, [2021]);
  h.frame(2061); assert.deepEqual(h.ticks, [2021]);
  h.frame(2062); assert.deepEqual(h.ticks, [2021], 'B133: deadline-9 waits');
  h.frame(2071); assert.deepEqual(h.ticks, [2021, 2071]);
  h.set(2090); h.c.onAppVisible();
  h.frame(2130); assert.deepEqual(h.ticks, [2021, 2071, 2130], 'duplicate show never rearms');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-exit-owner.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-exit-owner", async () => {
const exitSprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')));
function host(packId = 1) {
  setActiveGamePack(getGamePack(packId));
  const menu = createNativeTitleMenu(); menu.skipTitleGate(); menu.pressKey('ok'); menu.pressKey('up');
  const players = [], events = [];
  const doc = menuDocument();
  doc.getElementById = () => null;
  const frameWrap = doc.createElement('div');
  const shippedManifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')), { base: '/' });
  const stubManifest = {
    ...shippedManifest,
    audioByName: new Map([
      ['snd/_S_BG_08.ogg', { src: 'bgm8.ogg' }],
      ['snd/_S_BG_02.ogg', { src: 'bgm8.ogg' }],
    ]),
  };
  const renderer = new Renderer(makeStubCanvas());
  renderer.ctx.canvas = renderer.canvas;
  renderer.loadImage = async () => makeStubCanvas();
  renderer.font = { drawGlyph() {}, advanceForChar: () => 8 };
  const c = createRop1HostContext({
    GAME_PACK: { id: packId }, screen: 'title', request: 7, titleMenu: menu,
    doc, dom: { frameWrap }, sprites: exitSprites, renderer,
    exitOverlay: null, rankingOverlay: null, lastPanelSig: null,
    gate: { issue: () => 7, current: () => 7, isCurrent: token => token === 7 }, closeRankingOverlay() {},
    syncChrome() {}, focusTitleSelection() {}, notify(error) { throw Error(error); },
    now: 1000, appHidden: false, lastTick: 1000, gameFrame: 12,
    TITLE_CADENCE_MS: 50, titleFrame: 0, TITLE_FRAME_COUNT: 41, titleMount: null,
    requestAnimationFrame() {}, processNativeTitleContinue: () => false, processNativeTitleDismiss() {},
    gameTouchClock: () => c.now, performance: { now: () => c.now },
    Date: { now: () => c.now },
    paintTitleMenuOverlay: async () => {
      if (c.exitOverlay) return 'suspended';
      events.push('render', 'present');
      // Mirror commitTitleRenderPaint's deferred-BGM resume (present first,
      // then finish the deferred intent and ensure the destination track).
      const intent = c.audioOwner?.snapshot?.()?.nativeRenderIntent;
      if (intent) c.audioOwner.finishBgmRender(intent);
      const key = c.desiredTrackKey?.();
      if (key) c.ensureTrack(key, c.request, { retry: true });
      return 'painted';
    }, reportError(error) { throw error; },
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    manifest: stubManifest,
  });
  c.audioOwner = c.createAudioOwner({ noticeSeqOf: () => 0, createPlayer(src) {
    const player = { src, currentTime: 0, paused: true,
      play() { this.paused = false; events.push('play'); return Promise.resolve(); },
      pause() { this.paused = true; events.push('pause'); }, removeAttribute() { this.src = ''; }, load() {} };
    players.push(player); return player;
  } });
  const frame = async now => { c.now = now; c.frameLoop(now); await settle(); };
  // Drive the genuine exit adapter's return button (its click listener
  // emits the return-main intent the lane consumes).
  const returnMain = () => {
    const layer = c.exitOverlay?.layer;
    const stage = layer?.children?.find(n => n.attrs?.['data-native-exit-adapter'] === 'stage');
    const btn = stage?.children?.find(n => n.attrs?.['data-control'] === 'exit-return');
    btn?.fire('click', {});
  };
  return { c, menu, players, events, frame, returnMain };
}

// MenuFrame_select0x51f80..0x51f88 -> MC_knlExit27. Bridge0x1b8770 sets
// the exit flag read by NativeBridge.frame0x1ab020; DEX0x3ce4c finishes the
// task, onDestroy0x3da50 -> AudioBridge.destroy0x3c26a releases the player.
// The web Return follows MainFrame_ShowNotify0x4e234: timer+30ms, Null Show,
// and timerCB0x568c4 flush followed by CheckPlayBGM0x568c8.
// Approved ROP1-B133 (S21-V01): Show first callback (2021) stays; steady 50ms waits for 2071, not 2062.
test('S07-V01/B133: exit releases title music and suspends Process until the resumed timer', async () => {
  const h = host(); h.c.ensureTrack('bgm:8', 7); await settle();
  h.players[0].currentTime = 12;
  assert.equal(h.c.openExitOverlay(), true);
  assert.equal(h.players[0].paused, true);
  assert.equal(h.players[0].src, '');
  assert.equal(h.c.playingBgmKey, 'stop');
  h.c.unlockAudio(); await h.frame(1041); await h.frame(2000);
  assert.equal(h.players.length, 1);
  assert.equal(h.c.gameFrame, 12, 'exit owns no guest Process/Render callback');
  assert.equal(h.events.includes('present'), false);
  h.returnMain(); await settle();
  assert.equal(h.menu.state.mainSelected, 4);
  assert.equal(h.players.length, 1, 'Null Show cannot play at Return');
  h.c.unlockAudio(); await settle(); assert.equal(h.players.length, 1);
  await h.frame(2020); assert.equal(h.c.gameFrame, 12, 'now+10 == deadline still waits');
  await h.frame(2021); assert.equal(h.c.gameFrame, 13);
  assert.equal(h.players.length, 2);
  assert.equal(h.players[1].currentTime, 0);
  assert.ok(h.events.indexOf('present') < h.events.lastIndexOf('play'));
  await h.frame(2061); assert.equal(h.c.gameFrame, 13);
  await h.frame(2062); assert.equal(h.c.gameFrame, 13, 'B133: deadline-9 waits');
  await h.frame(2071); assert.equal(h.c.gameFrame, 14);
  assert.equal(h.players.length, 2);
});

test('S07-V01: disabled BGM remains silent after Return and its first timer', async () => {
  const h = host(); h.c.bgmEnabled = false;
  h.c.openExitOverlay(); await h.frame(2000); h.returnMain(); await h.frame(2021);
  assert.equal(h.players.length, 0);
});

test('S07-V01: the exit panel freezes the title Process counter even without audio', async () => {
  const h = host(); h.c.openExitOverlay();
  await h.frame(1041); await h.frame(1091);
  assert.equal(h.c.gameFrame, 12);
  assert.deepEqual(h.events, []);
});

test('S07-V01: pack2 retains its existing exit audio and title-timer adapter', async () => {
  const h = host(2); h.c.ensureTrack('bgm:8', 7); await settle();
  h.c.openExitOverlay(); assert.equal(h.players[0].paused, false);
  await h.frame(1050); assert.equal(h.c.titleFrame, 1);
  h.returnMain(); await settle(); assert.equal(h.players.length, 1);
  assert.equal(h.players[0].paused, false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-focused-ok.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-focused-ok", async () => {
// NewGame_KeyPressed 0x5a300..0x5a360 immediately installs NewGameSub
// via NewGameSub_SetElementFunc 0x59554. No touch latch or Render is involved.
// onHandleEvent 0x5698c delivers every key DOWN, ignoring repeatCount.
for (const key of ['Enter', ' ', '5']) test(`S07-06: focused ${JSON.stringify(key)} installs confirmation and accepts another OK before Render`, () => {
  const doc = menuDocument(), c = createNativeTitleMenu({ deferNewMenuTouch: true });
  c.skipTitleGate(); c.pressKey('ok'); c.pressKey('ok');
  const intents = [], unlocks = [];
  const m = mountNativeTitleMenu(doc, doc.createElement('div'), c, {
    nativeOkKey: true, onNativeMainEnter: event => unlocks.push(event.key),
    onIntent: intent => intents.push(intent.type),
  });
  const fresh = button(m.element, 'new-0'); fresh.focus();
  const first = fresh.fire('keydown', { key });
  assert.equal(first.defaultPrevented, true);
  assert.equal(first.cancelBubble, true);
  assert.equal(c.state.view, 'confirm');
  const second = doc.activeElement.fire('keydown', { key, repeat: true });
  assert.equal(second.defaultPrevented, true);
  assert.deepEqual(intents, ['start-fresh']);
  assert.deepEqual(unlocks, [key, key]);
  m.unmount();
});

test('S07-06: focused OK uses the current native selection even when another control has focus', () => {
  const doc = menuDocument(), c = createNativeTitleMenu({ deferMainMenuTouch: true });
  c.skipTitleGate(); c.pressKey('ok');
  const m = mountNativeTitleMenu(doc, doc.createElement('div'), c, { nativeOkKey: true });
  const quit = button(m.element, 'main-4'); quit.focus();
  const key = quit.fire('keydown', { key: 'Enter' });
  assert.equal(key.defaultPrevented, true);
  assert.equal(c.state.mainSelected, 0);
  assert.equal(c.state.view, 'new');
  m.unmount();
});

test('S07-06: an armed delete notice accepts focused repeated OK as a key', () => {
  const doc = menuDocument(), c = createNativeTitleMenu();
  c.showDeleteNotice('삭제완료'); c.armDeleteNotice();
  const intents = [];
  const m = mountNativeTitleMenu(doc, doc.createElement('div'), c, { nativeOkKey: true,
    pack1DeleteNoticeAnyKey: true, onIntent: intent => intents.push(intent.type) });
  const target = m.element.children[0]; target.focus();
  assert.equal(target.fire('keydown', { key: ' ', repeat: true }).defaultPrevented, true);
  assert.deepEqual(intents, ['ack-fresh-delete']);
  m.unmount();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-new-cancel-music.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-new-cancel-music", async () => {
function host(packId = 1) {
  setActiveGamePack(getGamePack(packId));
  const menu = createNativeTitleMenu({ deferNewMenuTouch: packId === 1 });
  menu.skipTitleGate(); menu.pressKey('ok'); menu.pressKey('ok');
  const doc = menuDocument(), layer = doc.createElement('div'), players = [], events = [], plans = [];
  const shippedManifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')), { base: '/' });
  const shippedSprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')));
  const canvasStub = { getBoundingClientRect: () => layer.getBoundingClientRect(), ownerDocument: doc };
  const frameWrap = doc.createElement('div');
  const renderer = new Renderer(makeStubCanvas());
  renderer.ctx.canvas = renderer.canvas;
  renderer.loadImage = async () => makeStubCanvas();
  renderer.font = { drawGlyph() {}, advanceForChar: () => 8 };
  const realPresent = renderer.present.bind(renderer);
  renderer.present = () => { events.push('present'); return realPresent(); };
  const origCommitPaint = menu.commitPaint.bind(menu);
  menu.commitPaint = (plan) => { plans.push(plan.view); return origCommitPaint(plan); };
  const c = createRop1HostContext({
    GAME_PACK: { id: packId }, screen: 'title', request: 7, titleMenu: menu,
    doc,
    dom: { canvas: canvasStub, frameWrap },
    sprites: shippedSprites,
    exitOverlay: null, rankingOverlay: null, secondary: null,
    titlePaintBusy: false, titlePaintWanted: false, lastPanelSig: null,
    document: doc, ensureTitleLayer: () => layer, titleMount: null, titleMountSig: null, lastTitleSuspended: false,
    canvas: canvasStub,
    mountNativeTitleMenu, syncChrome() {}, handleTitleIntent() {},
    gate: { issue: () => 7, current: () => 7, isCurrent: token => token === 7 }, nativeTitleDismissOwnsInput: () => false,
    nativeTitleContinueOwnsInput: () => false, pack1InputLive: () => true,
    isOptionsAudioHeld: () => false, notify(error) { throw Error(error); },
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    manifest: { ...shippedManifest, audioByName: new Map([['snd/_S_BG_08.ogg', { src: 'bgm8.ogg' }]]) },
    renderer, resolveTitleArt() {},
  });
  c.audioOwner = c.createAudioOwner({ noticeSeqOf: () => 0, createPlayer(src) {
    const player = { src, currentTime: 0, paused: true,
      play() { this.paused = false; events.push('play'); return Promise.resolve(); },
      pause() { this.paused = true; }, removeAttribute() { this.src = ''; }, load() {} };
    players.push(player); return player;
  } });
  c.syncTitleLayer();
  return { c, menu, doc, players, events, plans };
}

// NewGame_checkTouchPoint0x59e9c invokes cancel (-16), whose NewGame_KeyPressed
// branch0x5a39c -> MenuFrame_SetElementFunc0x51ee4 reloads8 and SM_PlayBg(1)
// at0x51f24..0x51f30. NewGame_Render0x5a504 still finishes the entered rows,
// before timerCB0x568c4 flushes: both key and touch must order play/present.
for (const input of ['body-key', 'focused-key', 'canvas-point', 'mounted-press']) {
  test(`S07-N01: ${input} cancel restarts clip8 once at its native owner boundary`, async () => {
    const h = host(); h.c.ensureTrack('bgm:8', 7); await settle(); h.players[0].currentTime = 12;
    h.events.length = 0;
    if (input === 'body-key') h.c.dispatchTitleKey('back');
    if (input === 'focused-key') {
      const target = button(h.c.titleMount.element, 'new-0'); target.focus();
      assert.equal(target.fire('keydown', { key: 'Escape' }).defaultPrevented, true);
    }
    if (input === 'canvas-point' || input === 'mounted-press') {
      if (input === 'canvas-point') h.c.dispatchTitleTouch(213, 383);
      else h.c.titleMount.element.fire('pointerdown', pointer(213, 383));
      assert.equal(h.menu.state.view, 'new'); assert.equal(h.players.length, 1);
      await h.c.paintTitleMenuOverlay(7);
      assert.deepEqual(h.plans, ['new'], 'the consuming Render still presents NewGame rows');
    }
    await settle();
    if (input === 'body-key' || input === 'focused-key') await h.c.paintTitleMenuOverlay(7);
    // Approved ROP1-B94 (S16-01): MenuFrame_SetElementFunc 0x51f24 reloads clip 8;
    // a clip that is already playing keeps its position instead of restarting.
    assert.deepEqual(h.events, ['present'], 'a live BG08 is not restarted ahead of the entered frame');
    assert.equal(h.menu.state.view, 'main');
    assert.equal(h.players.length, 1);
    assert.equal(h.players[0].src, 'bgm8.ogg');
    assert.equal(h.players[0].currentTime, 12);
    await h.c.paintTitleMenuOverlay(7);
    assert.equal(h.players.length, 1, 'later main Renders coalesce without another restart');
    h.c.titleMount.unmount();
  });
}

test('S07-N01: pack2 keeps its existing focused cancel audio behavior', async () => {
  const h = host(2); h.c.ensureTrack('bgm:8', 7); await settle();
  const target = button(h.c.titleMount.element, 'new-0'); target.focus(); target.fire('keydown', { key: 'Escape' });
  await settle(); assert.equal(h.menu.state.view, 'main'); assert.equal(h.players.length, 1);
  h.c.titleMount.unmount();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-options-backdrop.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-options-backdrop", async () => {
const rcm=JSON.parse(readFileSync(new URL('../public/assets/sprites.json',__TESTS_URL),'utf8')).sprites.find(s=>s.name==='s/RCM');
const shippedManifest=loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json',__TESTS_URL),'utf8')),{base:'/'});
function fixture(pack=1){
  setActiveGamePack(getGamePack(pack));
  const menu=createNativeTitleMenu({endings:[]});menu.skipTitleGate();menu.pressKey('ok');
  for(let i=0;i<11;i++)menu.commitPaint({...menu.paintIdentity(),view:'main'});
  const bases=[];const repaints=[];
  const shippedSprites=loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json',__TESTS_URL),'utf8')));
  const renderer=new Renderer(makeStubCanvas());
  renderer.ctx.canvas=renderer.canvas;
  renderer.loadImage=async()=>makeStubCanvas();
  renderer.font={drawGlyph(){},advanceForChar:()=>8};
  // Record base paints and B289 correction repaints at the renderer draw
  // level: every menu paint starts with clear + backdrop drawAnchored;
  // a correction repaint is the alpha-1 backdrop redraw while the nogame
  // notebook leaf is open (base paints record titleFrame at draw time).
  let backdropArmed=false;
  const origClear=renderer.clear.bind(renderer);
  renderer.clear=(...args)=>{ backdropArmed=true; return origClear(...args); };
  const origDrawAnchored=renderer.drawAnchored.bind(renderer);
  renderer.drawAnchored=(image,x,y,anchor,alpha,nativeAlpha)=>{
    if(backdropArmed){
      backdropArmed=false;
      if(!c?.secondary || pack!==1) bases.push({alpha,frame:menu.state.anim});
      if(alpha===1 && c?.secondary && pack===1) repaints.push({alpha:1,frame:menu.lastPaintedPlan?.ops?.[2]?.frame??null});
    }
    return origDrawAnchored(image,x,y,anchor,alpha,nativeAlpha);
  };
  const c=createRop1HostContext({
    GAME_PACK:{id:pack},screen:'title',request:7,rankingOverlay:null,exitOverlay:null,
    titleMenu:menu,titlePaintBusy:false,titlePaintWanted:false,secondary:null,
    gate:{issue:()=>7,current:()=>7,isCurrent:()=>true},sprites:shippedSprites,mainMenuPlan,manifest:shippedManifest,
    renderer,
    paintSecondaryOverlay:async()=>({status:'painted',point:null}),
    commitSecondaryRenderPoint(){},refreshTitleMount(){},syncChrome(){},lastPanelSig:null,
    notify(error){throw Error(error);},handleTitleIntent(){},reportError(error){throw error;},
  });
  return {c,menu,bases,repaints};
}

// MenuFrame_drawBack0x52070..0x52080 draws alpha150 at counter11;
// MenuFrame_Render0x52170..0x52178 then stores12. OptionMenu_OnMsgOpen0x5a978
// changes owner without repaint; no-game OptionMenu_Render0x5af2c..0x5af40
// draws notebook/options/cancel only, leaving the last displayed base intact.
// Approved ROP1-B289 (S08-03): the correction repaints the retained counter-11
// frame at full alpha with the retained label frame 11 before the notebook.
// The stored counter (12 here) cannot identify the dim frame, so the host
// decides from the retained plan (titleMenu.lastPaintedPlan), never state.anim.
test('S07-V03: options repaint the retained counter11 frame at full alpha while stored counter is12',async()=>{
  const h=fixture();await h.c.paintTitleMenuOverlay(7);
  assert.equal(h.menu.state.anim,12);assert.deepEqual(h.bases,[{alpha:150/255,frame:11}]);
  assert.deepEqual(
    {alpha:h.menu.lastPaintedPlan.ops[1].alpha,frame:h.menu.lastPaintedPlan.ops[2].frame},
    {alpha:150/255,frame:11},'retained plan is the dim counter-11 frame');
  h.c.secondary={kind:'options',phase:'nogame'};
  await h.c.paintTitleMenuOverlay(7);await h.c.paintTitleMenuOverlay(7);
  assert.deepEqual(h.bases,[{alpha:150/255,frame:11}]);assert.equal(h.menu.state.anim,12);
  assert.deepEqual(h.repaints,[{alpha:1,frame:11},{alpha:1,frame:11}],
    'B289: retained counter-11 frame repainted once per leaf paint at full alpha, label frame kept');
  h.c.secondary=null;await h.c.paintTitleMenuOverlay(7);
  assert.deepEqual(h.bases.at(-1),{alpha:1,frame:12});assert.equal(h.menu.state.anim,13);
  assert.deepEqual(h.repaints.length,2,'main paints need no correction repaint');
});

test('S07-V03: Pack2 retains its existing options base repaint',async()=>{
  const h=fixture(2);await h.c.paintTitleMenuOverlay(7);
  h.c.secondary={kind:'options',phase:'nogame'};await h.c.paintTitleMenuOverlay(7);
  assert.deepEqual(h.bases,[{alpha:150/255,frame:11},{alpha:1,frame:12}]);
  assert.deepEqual(h.repaints,[],'B289 correction is pack 1 only');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-pointer-press.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-pointer-press", async () => {
// GameSurface.onTouchEvent DEX 0x3c8f8/0x3c920 queues DOWN as19;
// onHandleEvent 0x56994 -> MainFrame_PointPress. ElementPointXY 0x4df7c
// installs setTouchPoint for press and NullPoint for release. MenuFrame_Render
// 0x520bc/0x52198 consumes the press even before a release has arrived.
test('S07-10: a held main-row press is consumed once; lift/cancel/click are inert', () => {
  const doc = menuDocument(), c = createNativeTitleMenu({ deferMainMenuTouch: true });
  c.skipTitleGate(); c.pressKey('ok');
  let unlocks = 0;
  const m = mountNativeTitleMenu(doc, doc.createElement('div'), c, {
    nativePointerCoordinates: true, nativePointerPress: true,
    onNativePointerPress() { unlocks++; },
  });
  const target = button(m.element, 'main-1');
  target.fire('pointerdown', pointer(120, 150));
  assert.equal(c.state.mainSelected, 0);
  c.commitPaint({ ...c.paintIdentity(), view: 'main' });
  assert.equal(c.state.mainSelected, 1, 'selection happens while the pointer is held');
  assert.equal(unlocks, 1);
  for (const type of ['pointermove', 'pointercancel', 'pointerup']) target.fire(type, pointer(120, 150));
  target.fire('click', { ...pointer(120, 150), detail: 1 });
  c.commitPaint({ ...c.paintIdentity(), view: 'main' });
  assert.equal(c.consumePaintIntent(), null, 'no second activation from the compatibility click');
  m.element.fire('click', { ...pointer(120, 150), detail: 1 });
  c.commitPaint({ ...c.paintIdentity(), view: 'main' });
  assert.equal(c.consumePaintIntent(), null);
  button(m.element, 'main-1').fire('click', { detail: 0 });
  c.commitPaint({ ...c.paintIdentity(), view: 'main' });
  assert.equal(c.consumePaintIntent()?.type, 'open-options', 'assistive activation keeps the Render queue');
  m.unmount();
});

test('S07-10: title AnyPointOK acts on press and the release cannot dismiss main again', () => {
  const doc = menuDocument(), c = createNativeTitleMenu({ deferMainMenuTouch: true }); c.skipTitleGate();
  const m = mountNativeTitleMenu(doc, doc.createElement('div'), c, { nativePointerCoordinates: true, nativePointerPress: true });
  m.element.fire('pointerdown', pointer(120, 110));
  assert.equal(c.state.view, 'main');
  button(m.element, 'main-0').fire('click', { ...pointer(120, 110), detail: 1 });
  c.commitPaint({ ...c.paintIdentity(), view: 'main' });
  assert.equal(c.state.view, 'main');
  m.unmount();
});

test('S07-10: ranking and no-game help accept actual press coordinates once', () => {
  const doc = menuDocument(), c = createNativeNetworkMenu({ packId: 1, deferTouch: true });
  const m = mountNativeNetworkMenu(doc, doc.createElement('div'), c);
  m.element.fire('pointerdown', pointer(10, 10));
  c.commitPaint({ ...c.paintIdentity(), netState: c.paintState.netState });
  assert.equal(c.state.netState, 1);
  const beforeClick = c.state;
  m.element.fire('click', { ...pointer(10, 10), detail: 1 });
  assert.equal(c.state, beforeClick);
  m.unmount();
  const points = [], parent = doc.createElement('div');
  const help = mountHelpMenu(doc, parent, createHelpMenu({ phase: 'nogame', renderCached: true }), {
    nativePointerPress: true, onTouch: (x, y) => points.push([x, y]),
  });
  const stage = parent.children[0], close = button(stage, 'help-close');
  close.fire('pointerdown', pointer(188, 368));
  assert.deepEqual(points, [[188, 368]]);
  close.fire('click', { ...pointer(188, 368), detail: 1 });
  assert.equal(points.length, 1);
  help.unmount();
});

test('S07-10: default title and pack2 ranking keep their click activation', () => {
  const doc = menuDocument(), c = createNativeTitleMenu(); c.skipTitleGate();
  const m = mountNativeTitleMenu(doc, doc.createElement('div'), c);
  const target = button(m.element, 'title-any');
  target.fire('pointerdown', pointer(120, 200)); assert.equal(c.state.view, 'title');
  target.fire('click', { detail: 1 }); assert.equal(c.state.view, 'main'); m.unmount();
  const n = createNativeNetworkMenu({ packId: 2 });
  const mount = mountNativeNetworkMenu(doc, doc.createElement('div'), n);
  const row = mount.element.children[0];
  row.fire('pointerdown', pointer(120, 200)); assert.equal(n.state.netState, 0);
  row.fire('click', { detail: 1 }); assert.equal(n.state.netState, 1); mount.unmount();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-r8-title-help-options-bgm-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-r8-title-help-options-bgm-hold", async () => {
// Pack 1 title Help/Options keyboard returns must hold the next title Render
// until the replacement clip 8 has been prepared and started.
//
// Native: MainActivity$GameSurface.queueKey (classes.dex code_item 0x3d1d4)
// posts the key to the GL thread (lambda 0x3cea8 -> NativeBridge.key) ahead of
// onDrawFrame 0x3cf40, which runs NativeBridge.frame only after the queued
// runnable. HelpMenu_KeyPressed 0x4a1b0 (OK/CLR/'5' -> 0x4a13c -> 0x4a1b0)
// and OptionMenu_KeyPressed 0x5b348 (0x5b340/0x5b348) call
// MenuFrame_SetElementFunc 0x51ee4 inside that key callback; 0x51f24..0x51f30
// load clip 8 and SM_PlayBg(1) -> PlayBgmSound 0x5c6c4 -> MC_mdaPlay 0x62b5c
// -> AudioBridge.playMusic (classes.dex 0x3bbd4), whose new-clip branch runs
// MediaPlayer.prepare (pc0050) and start (pc0053) synchronously. The next
// menu Render therefore cannot precede the clip's preparation.

test('S07-R8-04: keyboard CLR from title Help holds the main-menu frame for clip8', async () => {
  const h = secondaryHost('help');
  assert.equal(h.c.secondary?.kind, 'help');
  h.setNow(100060);
  h.c.secondaryKey('cancel'); // HelpMenu_KeyPressed 0x4a1b0 -> 0x51ee4
  await flush();
  assert.equal(h.c.secondary, null);
  await expectHeldUntilPrepared(h);
});

test('S07-R8-04: keyboard CLR from title Options holds the main-menu frame for clip8', async () => {
  const h = secondaryHost('options');
  assert.equal(h.c.secondary?.kind, 'options');
  h.setNow(100060);
  h.c.secondaryKey('cancel'); // OptionMenu_KeyPressed 0x5b348 -> 0x51ee4
  await flush();
  assert.equal(h.c.secondary, null);
  await expectHeldUntilPrepared(h);
});

test('S07-R8-04: non-key host audio seams (toggleSoundMuted / unlockAudio) do not hold title frames', async () => {
  // Unmuting browser chrome (toggleSoundMuted -> unlockAudio -> ensureTrack,
  // src/app.js:863-885) has no APK callback counterpart and must not freeze the
  // 20 fps MenuFrame_Render cadence while a browser play() is still pending.
  const h = titleHost('main');
  assert.equal(h.c.toggleSoundMuted(), true, 'first toggle mutes');
  h.setNow(100060);
  assert.equal(h.c.toggleSoundMuted(), false, 'second toggle unmutes and retries clip 8');
  await flush();
  assert.equal(h.c.audioOwner.snapshot().pending, true, 'clip 8 play() is pending');
  const owner = h.c.nativeFrameLoadOwner();
  assert.equal(h.c.nativeFrameLoadBarrier(owner, h.c.request), null,
    'toggleSoundMuted / unlockAudio must not register a title frame load barrier');
  h.nextFrame(100130);
  await flush();
  assert.deepEqual(h.state.log, ['paint'], 'the next title frame paints while play() is pending');
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  assert.equal(h.c.pack1FrameDelivery.busy, false);
  h.release();
  await flush();

  // Direct gesture unlockAudio() on a fresh host also leaves title frames unheld.
  const g = titleHost('main');
  g.setNow(100060);
  g.c.unlockAudio();
  await flush();
  assert.equal(g.c.audioOwner.snapshot().pending, true);
  assert.equal(g.c.nativeFrameLoadBarrier(g.c.nativeFrameLoadOwner(), g.c.request), null,
    'gesture unlockAudio must not register a title frame load barrier');
  g.nextFrame(100130);
  await flush();
  assert.deepEqual(g.state.log, ['paint'], 'the next title frame paints immediately');
  assert.equal(g.c.frameLoop.nativeTimer.busy, false);
  assert.equal(g.c.pack1FrameDelivery.busy, false);
  g.release();
  await flush();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-r9-retained-bgm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-r9-retained-bgm", async () => {
// Round-9 S07 retained-music parity tests for Pack 1 (B94/B95/B96 owners).
//
// S07-01 native ground truth (libroomofprey1.arm32 + classes.dex):
// - OptionMenu_OnMsgOpen 0x5a908 (0x5a930 bl res_freeBGMSound removed by
//   Approved ROP1-B96) leaves _pBgmClip allocated when Options opens over a
//   live/loaded clip, while cold BGM-OFF launch (LoadBGMSound 0x5c924..0x5c92c)
//   leaves _pBgmClip == 0.
// - OptionMenu_KeyPressed 0x5b160 calls SM_StopSound 0x5c648 on UP/DOWN
//   (-2/-1/'2'/'8' -> 0x5b2b0) and on BGM OFF (row 1, _iOptionSel[1]==1 ->
//   0x5b358). StopBgmSound 0x5c5e4 calls MC_mdaStop(_pBgmClip) (0x5c600 ->
//   AudioBridge.stopMusic 0x3bf1c: stops and releases the MediaPlayer while
//   retaining the handle), clears _bBgmPlaying via timeBgmInit 0x5c608, and
//   sets _currentBgmClipIdx = 0xff at 0x5c618 without calling FreeBGMSound
//   0x5c568, so _pBgmClip survives.
// - timerCB 0x56874 runs MainFrame_Render 0x56898, CUSTOM_grpFlushLcd 0x568c4,
//   then CheckPlayBGM 0x568c8 -> CheckAndPlayBGM 0x5c9f0: when _bBgmPlaying==0
//   and _pBgmClip!=0 (0x5ca00..0x5ca54), PlayBgmSound 0x5c6c4 (gated by
//   _bOnOffBg) calls MC_mdaPlay -> AudioBridge.playMusic 0x3bbd4, building a
//   fresh MediaPlayer and starting from 0:00 after the frame flush.

// The genuine modular Pack-1 stack (installed by createRop1HostContext in
// the fixture below) provides every seam these suites drive; no extracted
// function bodies are needed.
const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });
const shippedSprites = loadSprites(JSON.parse(
  fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'),
));

function createOptionsFixture({
  pack = 1,
  phase = 'nogame',
  bgmEnabled = true,
  sfxEnabled = true,
  webAudio = false,
} = {}) {
  setActiveGamePack(getGamePack(pack));
  const players = [];
  const events = [];
  const ctxCalls = [];
  let now = 1000;
  let savedOptions = [5, bgmEnabled ? 0 : 1, sfxEnabled ? 0 : 1, 3, 0];
  const audioCtx = {
    state: 'running',
    destination: {},
    resume() {
      ctxCalls.push('resume');
      this.state = 'running';
      return Promise.resolve();
    },
    createGain() {
      return { gain: { value: 1 }, connect() {} };
    },
    createMediaElementSource() {
      return { connect() {} };
    },
  };
  const noop = () => {};
  const titleMenu = phase === 'nogame'
    ? createNativeTitleMenu({ createdAt: 0, now: () => now, endings: [0, 0, 0], deferTitleDismiss: pack === 1 })
    : null;
  if (titleMenu) {
    titleMenu.skipTitleGate();
    titleMenu.completeTitleDismiss();
    // Commit an initial main paint so paintState leaves the gate view;
    // the genuine paint path otherwise stays on the title-art branch.
    titleMenu.commitPaint({ ...titleMenu.paintIdentity(), view: titleMenu.state.view });
  }
  const session = phase === 'ingame'
    ? {
      gamePack: { id: pack },
      wait: null,
      snapshot: () => ({ wait: null, bgm: { id: 4, enabled: 1 }, switches: { char: [], keywords: [] } }),
    }
    : null;

  // Fake document installed before the stack boots so the genuine
  // chrome-frame visibility lifecycle registers on it (see
  // installVisibilityLifecycle below).
  const docListeners = new Map();
  const visDoc = {
    hidden: false,
    visibilityState: 'visible',
    activeElement: null,
    addEventListener(name, fn) {
      const list = docListeners.get(name) ?? [];
      list.push(fn);
      docListeners.set(name, list);
    },
    removeEventListener() {},
    querySelector: () => null,
    getElementById: () => null,
    createElement: () => ({ setAttribute() {}, style: {}, append() {} }),
    documentElement: { setAttribute() {} },
    exitFullscreen: () => Promise.resolve(),
  };
  const storageData = new Map();
  const memoryStorage = {
    getItem: (key) => storageData.get(key) ?? null,
    setItem: (key, value) => { storageData.set(key, String(value)); },
    removeItem: (key) => { storageData.delete(key); },
  };
  const canvasEl = makeStubCanvas();
  canvasEl.ownerDocument = visDoc;
  const renderer = new Renderer(makeStubCanvas());
  renderer.ctx.canvas = renderer.canvas;
  renderer.loadImage = async () => makeStubCanvas();
  renderer.font = { drawGlyph: noop, advanceForChar: () => 8 };
  const origPresent = renderer.present.bind(renderer);
  renderer.present = () => { events.push(['present']); return origPresent(); };

  const c = createRop1HostContext({
    doc: visDoc,
    dom: { canvas: canvasEl },
    canvas: canvasEl,
    storage: memoryStorage,
    profile: { options: [...savedOptions], endings: [0, 0, 0], didAgreeSmsCnt: 0 },
    GAME_PACK: { id: pack, audio: manifest.audio },
    LOGICAL_WIDTH: 240,
    LOGICAL_HEIGHT: 400,
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    SPLASH_CADENCE_MS: 50,
    TITLE_FRAME_COUNT: 41,
    screen: phase === 'nogame' ? 'title' : 'game',
    request: 1,
    session,
    lastSnap: session ? session.snapshot() : null,
    mg: null,
    paused: false,
    halt: false,
    appHidden: false,
    muted: false,
    bgmEnabled,
    sfxEnabled,
    textRevealMode: 'basic',
    gameTickMs: 55,
    playingBgmKey: null,
    bgmPlayOk: true,
    manifest,
    bgmAudio,
    titleMenu,
    titleMount: null,
    secondary: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastTitleSuspended: false,
    titlePaintBusy: false,
    titlePaintWanted: false,
    lastPanelSig: null,
    rankingOverlay: null,
    exitOverlay: null,
    pendingNativeTitleDismiss: null,
    pendingNativeTitleContinue: null,
    pendingOverviewMenuPoint: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 0,
    playtimeMs: 0,
    lastPlaytimeTick: 1000,
    lastTick: 1000,
    lastMenuTick: 1000,
    lastQuickRetry: 0,
    gameFrame: 12,
    titleFrame: 0,
    menuTickCount: 0,
    menuRepaintWanted: null,
    menuPaintIdentity: { seq: 0 },
    quickSaveState: null,
    catalogs: {},
    sprites: shippedSprites,
    gate: { issue: () => 1, current: () => 1, isCurrent: token => token === c.request },
    Date: { now: () => now },
    performance: { now: () => now },
    gameTouchClock: () => now,
    pack1FrameDelivery: pack === 1 ? createBusyFrame({ ready: () => true }) : null,
    nativeMenu: {
      isOpen: () => phase === 'ingame',
      snapshot: () => ({ epoch: 1, rev: 1, noticeKind: null, choiceRef: false }),
      close: noop,
    },
    minimapController: { isOpen: () => false, isPainting: () => false, forceClose: noop },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    renderer,
    createMenuOwner,
    advanceOwner,
    restampState,
    createOptionsMenu,
    createHelpMenu,
    optionsKey,
    optionsTouch,
    setGameFps: noop,
    ensureSecondaryLayer: () => null,
    focusSecondaryLeaf: noop,
    focusTitleSelection: noop,
    revalidateMenuOwnership: noop,
    refreshTitleMount: noop,
    syncChrome: noop,
    notify: message => { throw new Error(`unexpected notify: ${message}`); },
    reportError: error => { throw error; },
    requestAnimationFrame: noop,
    nativeTitleReturnOwnsInput: () => false,
    processNativeTitleContinue: () => false,
    processNativeTitleReturn: () => false,
    choiceTabAvailable: () => false,
    secondaryTabIconTo: noop,
    handleTitleIntent: noop,
    buildTitleMenuPlan: state => ({
      owner: state.owner, revision: state.revision, view: state.view, anim: state.anim, ops: [],
    }),
    prepareAndPaintMenu: async () => 'painted',
    resolveTitleArt: async () => ({}),
    nogameNotebookOps: () => [],
    paintMenuPlan: noop,
    paintSecondaryOverlay: async () => ({ status: 'painted', point: c.secondaryRenderPoint() }),
    renderGame: async () => {
      const point = c.secondaryRenderPoint();
      c.stageAcceptedOptionsTouch(point);
      c.renderer.present();
      c.commitSecondaryRenderPoint(point, false);
      c.menuPaintIdentity.seq += 1;
      return 'painted';
    },
  });

  // Every seam above (createAudioOwner/sfxEntry/playEffectSound/openSecondary/
  // secondaryKey/secondaryTouchAt/ensureTrack/frameLoop/...) is the genuine
  // lane implementation installed on the harness context.
  c.paintOwner = c.runtime.paintOwner;
  // The audio lane's sfxEntry helper is internal-only (no seam registered);
  // previewMenuSound resolves it via callLane, so publish the same lookup
  // the legacy extracted fixture provided as a free function.
  c.sfxEntry = (soundId) => manifest.audioByName.get(`snd/_S_EFF_${String(soundId).padStart(2, '0')}.ogg`) ?? null;
  if (c.api && typeof c.api === 'object') {
    c.api.sfxEntry = (soundId) => manifest.audioByName.get(`snd/_S_EFF_${String(soundId).padStart(2, '0')}.ogg`) ?? null;
  }
  const eff4Src = manifest.audioByName.get('snd/_S_EFF_04.ogg')?.src;
  c.audioOwner = c.createAudioOwner({
    nativeSoundPool: pack === 1,
    createAudioContext: webAudio ? () => audioCtx : undefined,
    noticeSeqOf: () => 0,
    createPlayer(src) {
      const isEff = src === eff4Src;
      const player = {
        src,
        originalSrc: src,
        isEff,
        readyState: 4,
        currentTime: 0,
        paused: true,
        removed: false,
        loop: false,
        volume: 1,
        play() {
          this.paused = false;
          events.push([isEff ? 'sfx-play' : 'bgm-play', src, this.currentTime]);
          return Promise.resolve();
        },
        pause() {
          this.paused = true;
          events.push([isEff ? 'sfx-pause' : 'bgm-pause', src]);
        },
        removeAttribute(attr) {
          if (attr === 'src') {
            this.removed = true;
            this.src = '';
            events.push([isEff ? 'sfx-release' : 'bgm-release', src]);
          }
        },
        load: noop,
      };
      players.push(player);
      return player;
    },
  });

  if (pack === 1) {
    c.frameLoop.nativeTimer = { period: 50, deadline: 1050, busy: false, epoch: 0 };
  }

  return {
    c,
    docListeners,
    players,
    events,
    ctxCalls,
    audioCtx,
    bgmPlayers: () => players.filter(p => !p.isEff),
    async stepFrame(deltaMs = 60) {
      now += deltaMs;
      c.frameLoop(now);
      await settle();
    },
  };
}

test('S08-V01: title Options UP/DOWN keeps the B96-kept BG08 playing at its position', async () => {
  const h = createOptionsFixture({ pack: 1, phase: 'nogame', bgmEnabled: true });
  h.c.ensureTrack('bgm:8', h.c.request);
  await settle();
  assert.equal(h.bgmPlayers().length, 1);
  const initialPlayer = h.bgmPlayers()[0];
  initialPlayer.currentTime = 14.5;

  assert.equal(h.c.openSecondary('options', { phase: 'nogame' }), true);
  assert.equal(h.c.isOptionsAudioHeld(), true);
  assert.equal(initialPlayer.paused, false, 'Approved B96 keeps BG08 playing on Options entry');

  h.events.length = 0;
  // OptionMenu_KeyPressed 0x5b2b0 -> SM_StopSound -> StopBgmSound 0x5c5e4.
  // S08-V01: with the B96-kept clip alive, the approved port does not stop
  // it on navigation, so there is no CheckPlayBGM 0:00 replay afterwards.
  h.c.secondaryKey('down');
  await settle();
  assert.equal(initialPlayer.paused, false);
  assert.equal(initialPlayer.removed, false);
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.equal(h.bgmPlayers().length, 1, 'navigation never replaces the kept clip');

  await h.stepFrame(60);
  await h.stepFrame(60);
  assert.equal(h.bgmPlayers().length, 1, 'CheckPlayBGM has nothing to replay');
  assert.equal(h.bgmPlayers()[0], initialPlayer);
  assert.equal(initialPlayer.paused, false);
  assert.equal(initialPlayer.currentTime, 14.5, 'playhead never resets inside Options');

  // A subsequent UP keeps the same clip and position as well.
  h.events.length = 0;
  h.c.secondaryKey('up');
  await settle();
  assert.equal(h.bgmPlayers().length, 1);
  assert.equal(h.bgmPlayers()[0], initialPlayer);
  assert.equal(initialPlayer.paused, false);
  assert.equal(initialPlayer.removed, false);
  assert.equal(initialPlayer.currentTime, 14.5);
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
});

test('S07-01 / S16-01: title Options BGM OFF->ON (key and touch) stays silent inside Options and replays BG08 from 0:00 on close', async () => {
  // 1. Keyboard route (even with SFX OFF + suspended WebAudio context).
  const keyHost = createOptionsFixture({
    pack: 1, phase: 'nogame', bgmEnabled: true, sfxEnabled: false, webAudio: true,
  });
  keyHost.c.ensureTrack('bgm:8', keyHost.c.request);
  await settle();
  assert.equal(keyHost.c.openSecondary('options', { phase: 'nogame' }), true);
  keyHost.c.secondaryKey('down'); // select BGM row (row 1)
  await keyHost.stepFrame(60);
  // S08-V01: navigation keeps the B96-kept clip, so the row-1 selection
  // never stops/replays it.
  assert.equal(keyHost.bgmPlayers().length, 1);
  keyHost.bgmPlayers()[0].currentTime = 9.5;

  // Toggle BGM OFF: S16-01 releases the kept clip inside OptionMenu (0x5a930 / 0x5c5e4).
  keyHost.events.length = 0;
  keyHost.c.secondaryKey('right');
  await settle();
  assert.equal(keyHost.c.bgmEnabled, false);
  assert.equal(keyHost.c.audioOwner.snapshot().bgmKey, 'stop');
  assert.equal(keyHost.c.audioOwner.snapshot().nativeRetainedKey, undefined);
  await keyHost.stepFrame(60);
  await keyHost.stepFrame(60);
  assert.equal(keyHost.bgmPlayers().length, 1, 'stays silent across timerCB ticks while BGM is OFF');

  // Toggle BGM ON: key callback resumes AudioContext without starting BGM;
  // S16-01 keeps Options silent across timerCB ticks until MenuFrame returns.
  keyHost.audioCtx.state = 'suspended';
  keyHost.ctxCalls.length = 0;
  keyHost.events.length = 0;
  keyHost.c.secondaryKey('right');
  await settle();
  assert.equal(keyHost.c.bgmEnabled, true);
  assert.deepEqual(keyHost.ctxCalls, ['resume']);
  assert.equal(keyHost.bgmPlayers().length, 1, 'ON key callback starts no BGM');

  await keyHost.stepFrame(60);
  await keyHost.stepFrame(60);
  assert.equal(keyHost.bgmPlayers().length, 1, 'timerCB CheckPlayBGM starts nothing while Options is open');

  keyHost.c.secondaryKey('confirm');
  await settle();
  assert.equal(keyHost.c.secondary, null);
  assert.equal(keyHost.bgmPlayers().length, 2);
  assert.equal(keyHost.bgmPlayers()[1].paused, false);
  assert.equal(keyHost.bgmPlayers()[1].currentTime, 0);

  // 2. Touch route: tap 1 selects row 1 (keeps BGM), tap 2 turns OFF, tap 3 turns ON (EFF04 only), cancel closes and plays BG08.
  const touchHost = createOptionsFixture({ pack: 1, phase: 'nogame', bgmEnabled: true, sfxEnabled: true });
  touchHost.c.ensureTrack('bgm:8', touchHost.c.request);
  await settle();
  touchHost.bgmPlayers()[0].currentTime = 11.2;
  assert.equal(touchHost.c.openSecondary('options', { phase: 'nogame' }), true);
  const bgmZone = optionRowZone('nogame', 1);
  const tapBgmRow = () => touchHost.c.secondaryTouchAt(bgmZone.x + 10, bgmZone.y + 4);

  // Tap 1: select BGM row -> live BG08 continues uninterrupted.
  tapBgmRow();
  await touchHost.stepFrame(60);
  assert.equal(touchHost.c.secondary.leaf.selectedRow, 1);
  assert.equal(touchHost.bgmPlayers().length, 1);
  assert.equal(touchHost.bgmPlayers()[0].paused, false);
  assert.equal(touchHost.bgmPlayers()[0].currentTime, 11.2);

  // Tap 2: BGM OFF -> stops inside OptionMenu_Render and stays silent.
  tapBgmRow();
  await touchHost.stepFrame(60);
  await touchHost.stepFrame(60);
  assert.equal(touchHost.c.bgmEnabled, false);
  assert.equal(touchHost.c.audioOwner.snapshot().bgmKey, 'stop');
  assert.equal(touchHost.bgmPlayers().length, 1);

  // Tap 3: BGM ON -> EFF04 preview runs in OptionMenu_Render before present;
  // S16-01 keeps BG08 silent until Options closes.
  touchHost.events.length = 0;
  tapBgmRow();
  await touchHost.stepFrame(60);
  assert.equal(touchHost.c.bgmEnabled, true);
  assert.equal(touchHost.bgmPlayers().length, 1);
  const sfxAt = touchHost.events.findIndex(e => e[0] === 'sfx-play');
  const flushAt = touchHost.events.findIndex(e => e[0] === 'present');
  assert.ok(sfxAt >= 0 && sfxAt < flushAt, 'EFF04 preview precedes LCD flush');
  assert.equal(touchHost.events.some(e => e[0] === 'bgm-play'), false);

  touchHost.events.length = 0;
  touchHost.c.secondaryTouchAt(230, 390);
  await touchHost.stepFrame(60);
  assert.equal(touchHost.c.secondary, null);
  assert.equal(touchHost.bgmPlayers().length, 2);
  assert.equal(touchHost.bgmPlayers()[1].paused, false);
  assert.equal(touchHost.bgmPlayers()[1].currentTime, 0);
});

test('S07-01: cold BGM-OFF Options has no retained _pBgmClip and waits for Options close', async () => {
  const h = createOptionsFixture({ pack: 1, phase: 'nogame', bgmEnabled: false });
  // LoadBGMSound 0x5c924..0x5c92c returns early when _bOnOffBg == 0, so _pBgmClip == 0.
  h.c.ensureTrack('bgm:8', h.c.request);
  await settle();
  assert.equal(h.bgmPlayers().length, 0);

  assert.equal(h.c.openSecondary('options', { phase: 'nogame' }), true);
  h.c.secondaryKey('down'); // row 1 (BGM)
  h.c.secondaryKey('right'); // OFF -> ON
  await h.stepFrame(60);
  await h.stepFrame(60);
  assert.equal(h.c.bgmEnabled, true);
  assert.equal(h.bgmPlayers().length, 0, 'without a loaded _pBgmClip, CheckPlayBGM plays nothing inside Options');

  // Closing Options installs MenuFrame (0x51f24..0x51f30), which loads and plays clip 8.
  // (Confirm commits the toggled values; the cancel key restores the saved
  // OFF options under Approved ROP1-B104 and would stay silent.)
  h.c.secondaryKey('confirm');
  await settle();
  assert.equal(h.c.secondary, null);
  assert.equal(h.bgmPlayers().length, 1);
  assert.equal(h.bgmPlayers()[0].paused, false);
});

test('S08-V01: in-game OptionMenu UP/DOWN keeps the B96-kept room BGM at its position', async () => {
  const h = createOptionsFixture({ pack: 1, phase: 'ingame', bgmEnabled: true });
  h.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:4' });
  h.c.ensureTrack('bgm:4', h.c.request, { nativeMapLoad: true });
  await settle();
  assert.equal(h.bgmPlayers().length, 1);
  h.bgmPlayers()[0].currentTime = 21;

  assert.equal(h.c.openSecondary('options', { phase: 'ingame' }), true);
  assert.equal(h.bgmPlayers()[0].paused, false);

  // S08-V01: UP/DOWN inside in-game Options leaves the kept room clip alone.
  h.events.length = 0;
  h.c.secondaryKey('down');
  await settle();
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:4');
  assert.equal(h.bgmPlayers().length, 1);
  assert.equal(h.bgmPlayers()[0].paused, false);
  assert.equal(h.bgmPlayers()[0].currentTime, 21);

  await h.stepFrame(60);
  assert.equal(h.bgmPlayers().length, 1, 'CheckPlayBGM has nothing to replay');
  assert.equal(h.bgmPlayers()[0].paused, false);
  assert.equal(h.bgmPlayers()[0].currentTime, 21);

  // S16-01: BGM OFF releases the kept clip; BGM ON stays silent across menu frames
  // while Options and the notebook remain open.
  h.c.secondaryKey('right'); // OFF
  await h.stepFrame(60);
  await h.stepFrame(60);
  assert.equal(h.c.bgmEnabled, false);
  assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'released');
  assert.equal(h.bgmPlayers().length, 1);

  h.c.secondaryKey('right'); // ON
  await settle();
  assert.equal(h.c.bgmEnabled, true);
  assert.equal(h.bgmPlayers().length, 1);
  await h.stepFrame(60);
  assert.equal(h.bgmPlayers().length, 1, 'stays silent while Options is open');
  h.c.secondaryKey('confirm');
  await settle();
  await h.stepFrame(60);
  assert.equal(h.bgmPlayers().length, 1, 'stays silent while notebook overview is open');
});

test('S07-01: Packs 2-6 keep non-Pack-1 Options stop behaviour unchanged', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = createOptionsFixture({ pack, phase: 'nogame', bgmEnabled: true });
    h.c.ensureTrack('bgm:8', h.c.request);
    await settle();
    assert.equal(h.bgmPlayers().length, 1);
    assert.equal(h.c.openSecondary('options', { phase: 'nogame' }), true);
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'stop');
    assert.equal(h.c.audioOwner.snapshot().nativeRetainedKey, undefined);
    await h.stepFrame(60);
    assert.equal(h.bgmPlayers().length, 1, `pack ${pack} does not auto-replay inside Options`);
  }
});

// S07-02 native ground truth (libroomofprey1.arm32 + classes.dex):
// - MainFrame_ShowNotify 0x4e234 invokes the leaf Show callback (0x4e25c),
//   re-arms MyTimer_setTimer (0x4e264), and unconditionally branches at
//   0x4e280 to ResumeSound 0x5c3c8 -> MC_mdaResume(_pBgmClip) 0x5c3e8 ->
//   AudioBridge.resumeMusic (classes.dex 0x3be9c: player != null &&
//   handle == playingMusicHandle -> MediaPlayer.start 0x3bec2, else -1).
// - With Approved ROP1-B95 hold-pausing the player on Hide and Approved
//   ROP1-B96 keeping _pBgmClip across OptionMenu, Show resumes a held clip
//   inside MainFrame_ShowNotify for every Pack-1 title owner (Options included)
//   and in-game OptionMenu, while keeping post-flush loading for a player that
//   was actually released before Show.
function installVisibilityLifecycle(h) {
  const { c } = h;
  Object.assign(c, {
    pack1MinigameTrackKey: () => null,
    shouldSkipVisibleBlurForFocusLoss: () => true,
  });
  // The genuine chrome-frame visibility lifecycle was installed on c.doc
  // (the fixture fake document) when the harness stack booted; dispatching
  // its captured visibilitychange listeners drives the production
  // onAppHidden/onAppVisible owners directly.
  return hidden => {
    c.appHidden = hidden;
    c.doc.hidden = hidden;
    if (c.document && c.document !== c.doc) c.document.hidden = hidden;
    for (const fn of h.docListeners.get('visibilitychange') ?? []) fn();
    if (!hidden) c.pack1FrameDelivery?.retry();
  };
}

test('S07-02: visibility Show immediately resumes held BG08 across every Pack-1 title owner (Options included)', async () => {
  const owners = [
    'title', 'main', 'new', 'confirm', 'delete-notice', 'endings', 'ending-detail', 'help', 'options',
  ];
  for (const ownerKind of owners) {
    const h = createOptionsFixture({ pack: 1, phase: 'nogame', bgmEnabled: true, webAudio: true });
    const setHidden = installVisibilityLifecycle(h);
    const menu = createNativeTitleMenu({ endings: [1], deferTitleDismiss: false });
    if (ownerKind !== 'title') {
      menu.skipTitleGate();
      menu.pressKey('ok'); // title -> main
    }
    if (['new', 'confirm', 'delete-notice'].includes(ownerKind)) menu.pressKey('ok');
    if (['confirm', 'delete-notice'].includes(ownerKind)) menu.pressKey('ok');
    if (ownerKind === 'delete-notice') menu.showDeleteNotice('삭제완료');
    if (['endings', 'ending-detail'].includes(ownerKind)) {
      menu.pressKey('up');
      menu.pressKey('ok');
    }
    if (ownerKind === 'ending-detail') {
      menu.pressKey('right');
      menu.pressKey('ok');
    }
    h.c.titleMenu = menu;

    h.c.ensureTrack('bgm:8', h.c.request);
    await settle();
    assert.equal(h.bgmPlayers().length, 1);
    const clip = h.bgmPlayers()[0];
    clip.currentTime = 18.75;

    if (ownerKind === 'options' || ownerKind === 'help') {
      assert.equal(h.c.openSecondary(ownerKind, { phase: 'nogame' }), true);
    }

    h.audioCtx.state = 'suspended';
    h.ctxCalls.length = 0;
    h.events.length = 0;

    setHidden(true);
    assert.equal(clip.paused, true, `${ownerKind}: Hide hold-pauses BG08`);
    assert.equal(h.c.audioOwner.snapshot().held, true);

    setHidden(false);
    await settle();
    assert.equal(h.bgmPlayers().length, 1, `${ownerKind}: same player resumed in Show`);
    assert.equal(clip.paused, false, `${ownerKind}: Show resumes held BG08 before next paint`);
    assert.equal(clip.currentTime, 18.75, `${ownerKind}: playhead preserved across Hide/Show`);
    assert.deepEqual(h.ctxCalls, ['resume'], `${ownerKind}: suspended AudioContext resumed in Show`);
    assert.equal(h.events.some(e => e[0] === 'present'), false, `${ownerKind}: resumed inside Show, not at next flush`);
  }
});

test('S07-02: visibility Show immediately resumes held room BGM inside in-game OptionMenu, while released players wait for flush', async () => {
  // 1. In-game OptionMenu with held room BGM resumes inside Show.
  const ingame = createOptionsFixture({ pack: 1, phase: 'ingame', bgmEnabled: true, webAudio: true });
  const setIngameHidden = installVisibilityLifecycle(ingame);
  ingame.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:4' });
  ingame.c.ensureTrack('bgm:4', ingame.c.request, { nativeMapLoad: true });
  await settle();
  const roomClip = ingame.bgmPlayers()[0];
  roomClip.currentTime = 33.4;
  assert.equal(ingame.c.openSecondary('options', { phase: 'ingame' }), true);

  ingame.audioCtx.state = 'suspended';
  ingame.ctxCalls.length = 0;
  ingame.events.length = 0;
  setIngameHidden(true);
  assert.equal(roomClip.paused, true);
  setIngameHidden(false);
  await settle();
  assert.equal(ingame.bgmPlayers().length, 1);
  assert.equal(roomClip.paused, false, 'in-game Options Show resumes held room BGM immediately');
  assert.equal(roomClip.currentTime, 33.4);
  assert.deepEqual(ingame.ctxCalls, ['resume']);
  assert.equal(ingame.events.some(e => e[0] === 'present'), false);

  // 2. Released player in title Options (stopped by BGM OFF) is NOT resumed
  // inside Show (ResumeSound -> -1) nor inside Options on timerCB; it replays
  // from 0:00 when Options closes back to MenuFrame (0x51f24..0x51f30).
  const released = createOptionsFixture({ pack: 1, phase: 'nogame', bgmEnabled: true });
  const setReleasedHidden = installVisibilityLifecycle(released);
  released.c.ensureTrack('bgm:8', released.c.request);
  await settle();
  assert.equal(released.c.openSecondary('options', { phase: 'nogame' }), true);
  released.c.secondaryKey('down'); // selects the BGM row; S08-V01 keeps the clip
  await settle();
  assert.equal(released.bgmPlayers().length, 1);
  assert.equal(released.bgmPlayers()[0].removed, false);
  released.c.secondaryKey('right'); // BGM OFF releases the kept clip
  await settle();
  assert.equal(released.c.bgmEnabled, false);
  assert.equal(released.bgmPlayers().length, 1);
  assert.equal(released.bgmPlayers()[0].removed, true);

  setReleasedHidden(true);
  setReleasedHidden(false);
  await settle();
  assert.equal(released.bgmPlayers().length, 1, 'Show does not recreate a released player inside Options');

  released.events.length = 0;
  released.c.secondaryKey('right'); // BGM ON, still inside Options
  await settle();
  assert.equal(released.c.bgmEnabled, true);
  await released.stepFrame(60);
  assert.equal(released.bgmPlayers().length, 1, 'timerCB CheckPlayBGM starts nothing inside Options');

  released.c.secondaryKey('confirm');
  await settle();
  assert.equal(released.c.secondary, null);
  assert.equal(released.bgmPlayers().length, 2, 'closing Options recreates and plays BG08 from 0:00');
  assert.equal(released.bgmPlayers()[1].paused, false);
  assert.equal(released.bgmPlayers()[1].currentTime, 0);
});

// Approved ROP1-B109 (S16-03, round 9) native ground truth (libroomofprey1.arm32):
// - TitleFrame_KeyPressed 0x5e1e8 admits input when frame counter > 9 (0x5e1f8),
//   calls SM_StopSound 0x5c648 at 0x5e208 (-> StopBgmSound 0x5c5e4), reserves
//   LoadFrame_setLoadWhat(4) at 0x5e228, and tail-calls TitleFrame_Finalize
//   0x5e1bc at 0x5e230 -> SM_ReleaseBgSnd 0x5c63c at 0x5e1dc (-> FreeBGMSound).
// - MenuFrame_SetElementFunc 0x51ee4 then calls SM_loadBgSoundClip(8) at 0x51f28
//   and SM_PlayBg(1) at 0x51f30, restarting the same BG08 from 0:00.
// - Approved ROP1-B109 extends ROP1-B94 to title dismissal: Pack 1 keeps a live
//   BG08 playing uninterrupted across TitleFrame -> loader4 -> MenuFrame while
//   preserving loader4's deferred MenuFrame installation and Packs 2-6 behaviour.
function createTitleScreenFixture({ pack = 1, bgmEnabled = true } = {}) {
  const h = createOptionsFixture({ pack, phase: 'nogame', bgmEnabled });
  const { c } = h;
  c.gameFrame = 11;
  c.pack1InputLive = () => !c.appHidden;
  c.titleMenu = createNativeTitleMenu({
    createdAt: 0,
    now: () => c.Date.now(),
    hasCheckpoint: false,
    endings: [0, 0, 0],
    deferTitleDismiss: pack === 1,
    getProcessFrame: pack === 1 ? () => c.gameFrame : undefined,
  });
  // dispatchTitleKey/dispatchTitleTouch/handleTitleIntent/
  // nativeTitleContinueOwnsInput are genuine title-front lane seams on c.
  return h;
}

test('ROP1-B109 (S16-03): Pack-1 title dismissal (key, phone wildcard, and touch) keeps live BG08 playing across loader4 without restarting from 0:00', async () => {
  for (const route of ['key-ok', 'key-wildcard', 'touch']) {
    const h = createTitleScreenFixture({ pack: 1, bgmEnabled: true });
    h.c.ensureTrack('bgm:8', h.c.request);
    await settle();
    assert.equal(h.bgmPlayers().length, 1);
    const clip = h.bgmPlayers()[0];
    clip.currentTime = 23.6;
    h.events.length = 0;

    if (route === 'key-ok') h.c.dispatchTitleKey('ok');
    else if (route === 'key-wildcard') h.c.dispatchTitleKey('any');
    else h.c.dispatchTitleTouch(120, 200);
    await settle();

    // Loader4 is reserved; TitleFrame stays visible until next due Process,
    // and live BG08 continues uninterrupted at 23.6s.
    assert.equal(clip.removed, false, `${route}: title BG08 element is not freed`);
    assert.equal(clip.paused, false, `${route}: title BG08 element is not paused`);
    assert.equal(clip.currentTime, 23.6, `${route}: playhead preserved during callback`);
    assert.equal(h.c.nativeTitleDismissOwnsInput(), true, `${route}: loader4 owns input`);
    assert.equal(h.c.titleMenu.state.view, 'title', `${route}: view remains title before Process`);
    assert.equal(h.c.desiredTrackKey(), 'bgm:8', `${route}: desiredTrackKey stays bgm:8`);
    assert.equal(h.bgmPlayers().length, 1, `${route}: no second player during callback`);
    assert.equal(h.events.some(e => e[0] === 'bgm-pause' || e[0] === 'bgm-release'), false);

    // Next due timerCB runs LoadFrame_Process case 4 -> MenuFrame_SetElementFunc + Render.
    await h.stepFrame(60);
    assert.equal(h.c.pendingNativeTitleDismiss, null, `${route}: loader4 consumed on Process`);
    assert.equal(h.c.titleMenu.state.view, 'main', `${route}: MenuFrame installed`);
    assert.equal(h.bgmPlayers().length, 1, `${route}: MenuFrame keeps existing BG08 handle`);
    assert.equal(clip.removed, false);
    assert.equal(clip.paused, false);
    assert.equal(clip.currentTime, 23.6, `${route}: BG08 never restarted from 0:00`);
    assert.equal(h.events.some(e => e[0] === 'bgm-pause' || e[0] === 'bgm-release' || e[0] === 'bgm-play'), false);
  }
});

test('ROP1-B109 (S16-03): autoplay-blocked title dismissal unlocks/starts BG08, BGM-OFF stays silent, and Packs 2-6 stay unchanged', async () => {
  // 1. Autoplay-blocked TitleFrame: gesture unlock after reserveNativeTitleDismiss
  //    (pointerup/click after pointerdown) and processNativeTitleDismiss both recover BG08.
  for (const viaUnlock of [true, false]) {
    const h = createTitleScreenFixture({ pack: 1, bgmEnabled: true });
    let blockAutoplay = true;
    const origCreate = h.c.audioOwner;
    assert.ok(origCreate);
    // Reject the initial TitleFrame autoplay attempt with NotAllowedError.
    h.c.audioOwner = h.c.createAudioOwner({
      nativeSoundPool: true,
      noticeSeqOf: () => 0,
      createPlayer(src) {
        const player = {
          src,
          originalSrc: src,
          isEff: false,
          readyState: 4,
          currentTime: 0,
          paused: true,
          removed: false,
          loop: false,
          volume: 1,
          play() {
            if (blockAutoplay) {
              const err = new Error('play() failed because the user did not interact');
              err.name = 'NotAllowedError';
              return Promise.reject(err);
            }
            this.paused = false;
            h.events.push(['bgm-play', src, this.currentTime]);
            return Promise.resolve();
          },
          pause() { this.paused = true; },
          removeAttribute(attr) { if (attr === 'src') { this.removed = true; this.src = ''; } },
          load() {},
        };
        h.players.push(player);
        return player;
      },
    });
    h.c.ensureTrack('bgm:8', h.c.request);
    await settle();
    assert.equal(h.c.audioOwner.snapshot().blocked, true);

    blockAutoplay = false;
    h.c.dispatchTitleTouch(120, 200);
    if (viaUnlock) h.c.unlockAudio();
    await settle();
    await h.stepFrame(60);
    assert.equal(h.c.titleMenu.state.view, 'main');
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
    assert.equal(h.c.audioOwner.snapshot().ok, true, `viaUnlock=${viaUnlock}: blocked BG08 recovers`);
    assert.equal(h.players.at(-1).paused, false);
  }

  // 2. BGM OFF stays silent across title dismissal and remembers bgm:8 for later enable (ROP1-B59).
  const off = createTitleScreenFixture({ pack: 1, bgmEnabled: false });
  off.c.ensureTrack('bgm:8', off.c.request);
  await settle();
  off.c.dispatchTitleKey('ok');
  await off.stepFrame(60);
  assert.equal(off.c.titleMenu.state.view, 'main');
  assert.equal(off.bgmPlayers().length, 0);
  assert.equal(off.c.audioOwner.snapshot().nativeRetainedKey, undefined);
  off.c.setBgmEnabled(true);
  await settle();
  assert.equal(off.bgmPlayers().length, 1);

  // 3. Packs 2-6 keep immediate title dismissal and restart behaviour unchanged.
  for (const pack of [2, 3, 4, 5, 6]) {
    const other = createTitleScreenFixture({ pack, bgmEnabled: true });
    other.c.ensureTrack('bgm:8', other.c.request);
    await settle();
    assert.equal(other.bgmPlayers().length, 1);
    other.bgmPlayers()[0].currentTime = 17.4;

    other.c.dispatchTitleKey('ok');
    await settle();
    assert.equal(other.c.titleMenu.state.view, 'main');
    assert.equal(other.bgmPlayers().length, 2, `pack ${pack}: non-Pack-1 restarts BG08 on title->main`);
    assert.equal(other.bgmPlayers()[1].currentTime, 0);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-ranking-entry.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-ranking-entry", async () => {
const rankingSprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')));
const rankingManifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')), { base: '/' });
function host(packId) {
  setActiveGamePack(getGamePack(packId));
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  const pages = [];
  const doc = menuDocument();
  doc.getElementById = () => null;
  const frameWrap = doc.createElement('div');
  const renderer = new Renderer(makeStubCanvas());
  renderer.ctx.canvas = renderer.canvas;
  renderer.loadImage = async () => makeStubCanvas();
  renderer.font = createBitmapFont(JSON.parse(readFileSync(new URL('../public/assets/font.json', __TESTS_URL), 'utf8')));
  const c = createRop1HostContext({
    GAME_PACK: { id: packId }, screen: 'title', titleMenu: { state: { view: 'main' } },
    doc, dom: { frameWrap }, sprites: rankingSprites, renderer, manifest: rankingManifest,
    rankingOverlay: null, exitOverlay: null, request: 7, appHidden: false,
    gate: { issue: () => 7, current: () => 7, isCurrent: () => true }, nativeRankReadPending: true,
    localStorage: {}, loadRank: () => null, createNativeNetworkMenu,
    storage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: doc,
    closeExitOverlay() {}, audioOwner: { stopBgm() {} }, playingBgmKey: null, bgmPlayOk: false,
    lastPanelSig: null, syncChrome() {}, notify(message) { throw Error(message); },
    lastTick: 1000, gameFrame: 12, TITLE_CADENCE_MS: 50, titleMount: null,
    requestAnimationFrame() {}, processNativeTitleContinue: () => false,
    processNativeTitleDismiss() {}, gameTouchClock: () => c.now,
    now: 1000, reportError(error) { throw error; },
    Date: { now: () => c.now },
    paintRankingOverlay() {
      const controller = c.rankingOverlay.controller;
      pages.push(controller.state.netState);
      controller.commitPaint({ ...controller.paintIdentity(), netState: controller.state.netState });
      return Promise.resolve('painted');
    },
  });
  return { c, pages };
}

// NetMenu_OnMsgOpen 0x586f8..0x58790 only installs state/callbacks/PointXY.
// NetMenu_Render 0x58bd4..0x58be4 -> 0x5935c calls Network_RankMenuEnter
// 0x573a8..0x573cc, changes state5 to0 and finishes the loading frame.
// Approved ROP1-B133 (S21-V01): period-50 title ranking waits for deadline (1050, then 1100), not deadline-9.
test('S07-04/B133: pack1 ranking keeps local loading for its first scheduled Render', async () => {
  const { c, pages } = host(1);
  c.openRankingOverlay();
  assert.deepEqual(pages, [], 'opening the owner is not a Render');
  assert.equal(c.rankingOverlay.controller.state.netState, 5);
  c.now = 1041; c.frameLoop(c.now); await settle();
  assert.deepEqual(pages, [], 'B133: deadline-9 waits');
  c.now = 1050; c.frameLoop(c.now); await settle();
  assert.deepEqual(pages, [5]);
  assert.equal(c.rankingOverlay.controller.state.netState, 0);
  c.now = 1100; c.frameLoop(c.now); await settle();
  assert.deepEqual(pages, [5, 0]);
});

test('S07-04: pack2 keeps its immediate ranking entry paint', () => {
  const { c } = host(2);
  c.openRankingOverlay();
  // The immediate entry paint runs the internal paint path directly (not
  // the paintRankingOverlay seam the fixture records scheduled paints
  // through), so the observable proof of the entry paint is the
  // loading→ready netState transition it commits.
  assert.equal(c.rankingOverlay.controller.state.netState, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-title-blink-approved.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-title-blink-approved", async () => {
/** Approved ROP1-B242 (S07-01): pack-1 title prompt blink.
 *
 * Native TitleFrame_Render 0x5de7c advances the sprite counter _titleSprite+0xc
 * (0x91004) at 0x5e014..0x5e030 and hides the prompt when the post-increment
 * value is 12 mod 13 (0x5e068..0x5e098, divide-by-13 magic 0x4ec4ec4f,
 * literal 0x5e1b0). SS_DrawSpriteFrame 0x5d24c wraps that same counter at 41
 * (0x5d26c..0x5d290), so the APK's hidden ticks are 12, 25, 38, 53, 66, ...
 * (one 15-tick gap per 41-frame cycle). The owner-approved correction keeps
 * the sprite animation at 41 frames but drives the prompt from a separate
 * non-wrapping paint tick, so it hides exactly at 12 + 13k.
 *
 * These tests drive the production drawTitle/titleOps path in src/app.js.
 */

const HIDDEN_200 = [];
for (let tick = 12; tick <= 200; tick += 13) HIDDEN_200.push(tick);

const blinkManifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')), { base: '/' });
const blinkSprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')));
const blinkCatalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const blinkLinkedText = loadLinkedText(JSON.parse(readFileSync(new URL('../public/assets/linked-text.json', __TESTS_URL), 'utf8')));

function fixture(pack = 1) {
  setActiveGamePack(getGamePack(pack));
  const renders = [];
  const spriteFrames = [];
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, screen: 'title', request: 7, appHidden: false,
    titleFrame: 0, titleBlinkTick: 0, TITLE_FRAME_COUNT, TITLE_CADENCE_MS: 50,
    titleDrawList, titleLayout,
    sprites: blinkSprites, manifest: blinkManifest, catalogs: blinkCatalogs, linkedText: blinkLinkedText, childItems: () => [],
    singleImage: () => ({ src: 'image', format: 'png' }),
    gate: { issue: () => 7, current: () => 7, isCurrent: token => token === 7 },
    renderer: {
      invalidate() {},
      present() {},
      ctx: makeStubCtx(),
      render(input) {
        renders.push(input);
        // Record the sprite frame this paint used (titleOps draws seq
        // 2/1/0 at the current titleFrame counter before commit advances it).
        const frame = c.state?.title?.titleFrame ?? c.titleFrame ?? 0;
        spriteFrames.push([2, frame], [1, frame], [0, frame]);
        return Promise.resolve('painted');
      },
    },
    ensureTrack() {}, notify() {}, buildTitleMenu() {}, syncChrome() {},
    paintStartupLoader() {}, gameTouchClock: () => 1000,
    splash: null, splashArt: null, splashTitleReady: false, splashShownThisBoot: false,
    lastSplashTick: 0, lastTick: 0, lastPanelSig: null, startBtn: {},
    createStartupSplash, SPLASH_COUNTER_LIMIT: 50, gameFrame: 0, INSPECT: false,
    splashLive: () => true,
  });
  return {
    c, renders, spriteFrames,
    hiddenTicks() {
      return renders
        .map((input, index) => (input.ops.some((op) => op.id === 'prompt') ? null : index + 1))
        .filter((tick) => tick !== null);
    },
    setSplash() {
      c.screen = 'splash';
      c.splash = {
        presented: true, counter: 51, token: 7, markFinished: () => true, retire() {},
      };
      c.splashTitleReady = true;
      c.splashArt = {};
    },
  };
}

test('ROP1-B242 (S07-01): 200 pack-1 title paints hide the prompt exactly on 12 + 13k', async () => {
  const h = fixture(1);
  for (let paint = 0; paint < 200; paint++) await h.c.drawTitle(7);
  assert.deepEqual(h.hiddenTicks(), HIDDEN_200,
    'the approved blink tick hides on 12, 25, 38, 51, 64, ... (never the APK 15-tick gap)');
  for (let i = 1; i < HIDDEN_200.length; i++) {
    assert.equal(HIDDEN_200[i] - HIDDEN_200[i - 1], 13, `interval before tick ${HIDDEN_200[i]}`);
  }
  // The sprite animation still runs 0..40 and wraps, independent of the blink.
  const drawn = [];
  for (let i = 0; i < h.spriteFrames.length; i += 3) drawn.push(h.spriteFrames[i][1]);
  assert.deepEqual(drawn, Array.from({ length: 200 }, (_, tick) => tick % TITLE_FRAME_COUNT));
  assert.equal(h.c.titleBlinkTick, 200);
});

test('ROP1-B242 (S07-01): packs 2-6 keep the APK frame-bound prompt rule', async () => {
  for (let frame = 0; frame < TITLE_FRAME_COUNT; frame++) {
    const ops = titleDrawList(frame);
    const hidden = (frame + 1) % 13 === 12;
    assert.equal(ops.some((op) => op.id === 'prompt'), !hidden, `frame ${frame}`);
  }
  const h = fixture(2);
  for (const [frame, hidden] of [[11, true], [24, true], [37, true], [38, false], [40, false]]) {
    h.renders.length = 0;
    h.c.titleFrame = frame;
    await h.c.drawTitle(7);
    assert.equal(!h.renders[0].ops.some((op) => op.id === 'prompt'), hidden, `pack2 frame ${frame}`);
  }
});

test('ROP1-B242 (S07-01): title entry restarts the sprite frame and the blink tick', async () => {
  const h = fixture(1);
  h.c.titleFrame = 17;
  h.c.titleBlinkTick = 41;
  h.setSplash();
  assert.equal(h.c.handoffSplashToTitle(7), true);
  assert.equal(h.c.titleFrame, 0, 'title entry still resets the 41-frame sprite counter');
  assert.equal(h.c.titleBlinkTick, 0, 'title entry restarts the prompt tick at the same point');

  h.c.titleFrame = 23;
  h.c.titleBlinkTick = 77;
  h.c.enterStartupSplash(7);
  assert.equal(h.c.titleFrame, 0, 'boot entry resets the sprite counter as before');
  assert.equal(h.c.titleBlinkTick, 0, 'boot entry resets the prompt tick as before');

  // After the restart the first hidden paint is again tick 12.
  const h2 = fixture(1);
  h2.c.titleFrame = 17;
  h2.c.titleBlinkTick = 41;
  h2.setSplash();
  h2.c.handoffSplashToTitle(7);
  for (let paint = 0; paint < 13; paint++) await h2.c.drawTitle(7);
  assert.deepEqual(h2.hiddenTicks(), [12]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-title-music.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-title-music", async () => {
const musicManifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8')), { base: '/' });
const musicSprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')));
const musicCatalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const musicLinkedText = loadLinkedText(JSON.parse(readFileSync(new URL('../public/assets/linked-text.json', __TESTS_URL), 'utf8')));
function fixture(pack = 1) {
  setActiveGamePack(getGamePack(pack));
  const requests = [];
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, screen: 'title', titleFrame: 0, TITLE_FRAME_COUNT: 41,
    titleMenu: createNativeTitleMenu({ endings: [] }), manifest: musicManifest, sprites: musicSprites, catalogs: musicCatalogs, linkedText: musicLinkedText,
    gate: { issue: () => 7, current: () => 7, isCurrent: token => token === 7 },
    singleImage: () => ({ src: 'image', format: 'png' }), childItems: () => [],
    titleLayout: { background: {} }, titleOps: frame => [{ frame }],
    renderer: { result: 'painted', render() { return Promise.resolve(this.result); }, present() {}, invalidate() {} },
    ensureTrack: (key, token) => requests.push([key, token]),
    splashLive:()=>true,splash:{presented:true,counter:51,token:7,markFinished:()=>true,retire(){}},
    splashTitleReady:true,splashArt:{},SPLASH_COUNTER_LIMIT:50,gameFrame:51,lastTick:1000,
    gameTouchClock:()=>1000,notify(){},buildTitleMenu(){},startBtn:{},syncChrome(){},INSPECT:false,lastPanelSig:null,
  });
  return { c, requests };
}

// TitleFrame_SetElementFunc 0x5dd90..0x5dd94 loads BGM8;
// TitleFrame_Render 0x5deb8 -> 0x5e124..0x5e130 calls SM_PlayBg(1) once.
test('S07-05: first accepted animated-title Render requests clip8 once even without a gesture', async () => {
  const h = fixture();
  await h.c.drawTitle(7); await h.c.drawTitle(7);
  assert.deepEqual(h.requests, [['bgm:8', 7]]);
  for (let i = 0; i < 45; i++) await h.c.drawTitle(7);
  assert.equal(h.requests.length, 1, 'animation wrap never requests another playback');
});

test('S07-05: failed/stale title paint cannot consume the first successful playback request', async () => {
  const h = fixture();
  h.c.renderer.result = 'stale'; await h.c.drawTitle(7);
  h.c.renderer.result = 'painted'; await h.c.drawTitle(6);
  assert.deepEqual(h.requests, []);
  await h.c.drawTitle(7); assert.deepEqual(h.requests, [['bgm:8', 7]]);
});

test('S07-05: other packs retain their existing title audio path', async () => {
  const h = fixture(2); await h.c.drawTitle(7);
  assert.deepEqual(h.requests, []);
});

// HandsOnFrame_Finalize0x4909c installs TitleFrame (load8 at0x5dd90).
// timerCB0x568c8 then services CheckPlayBGM0x5cabc before the next title
// Render, so the newly loaded clip already gets its first play request.
test('S07-05: final splash callback services the installed title clip before its first Render',async()=>{
  const h=fixture();h.c.screen='splash';
  assert.equal(h.c.handoffSplashToTitle(7),true);
  assert.deepEqual(h.requests,[['bgm:8',7]]);
  await h.c.drawTitle(7);await h.c.drawTitle(7);
  assert.deepEqual(h.requests,[['bgm:8',7],['bgm:8',7]],'first TitleFrame Render plays once more; audio owner coalesces the live clip');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-title-names.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-title-names", async () => {
/** S07-01: pack-1 title accessibility names carry only what the frame shows.
 * TitleFrame_Render 0x5de7c draws only "1.0.0" and the touch prompt
 * "계속 하시려면 화면을 터치해주세요!" (drawn prompt also in
 * src/render/title.js); MenuFrame_Render 0x5208c / NewGame_Render 0x5a3f0
 * draw sprites only; KeywordDscMenu_Render 0x4bf34 ending-detail mode draws
 * the grid, description and cancel icon. None of "타이틀 메뉴",
 * "타이틀: 계속하려면 활성화", "확인: 엔딩 목록으로" exists in the ELF.
 * Packs 2-6 keep the old sentences.
 */

function makeElement(tag) {
  const el = {
    tag,
    children: [],
    parent: null,
    parentNode: null,
    attrs: {},
    listeners: {},
    style: {},
    textContent: '',
    setAttribute(key, value) { el.attrs[key] = String(value); },
    getAttribute(key) { return el.attrs[key] ?? null; },
    removeAttribute(key) { delete el.attrs[key]; },
    addEventListener(kind, fn) { el.listeners[kind] = fn; },
    removeEventListener(kind, fn) { if (el.listeners[kind] === fn) delete el.listeners[kind]; },
    append(...nodes) {
      for (const node of nodes) {
        node.parent = el;
        el.children.push(node);
      }
    },
    appendChild(node) { el.append(node); return node; },
    removeChild(child) {
      const at = el.children.indexOf(child);
      if (at === -1) throw new Error('NotFoundError');
      el.children.splice(at, 1);
      child.parent = null;
      return child;
    },
    contains(node) { return node === el || el.children.includes(node); },
    get firstChild() { return el.children[0] ?? null; },
  };
  return el;
}

function fakeDocument() {
  const doc = {
    activeElement: null,
    createElement: (tag) => makeElement(tag),
    createTextNode: (text) => ({ text, children: [] }),
  };
  return doc;
}

function fakeContainer() {
  return makeElement('div');
}

function controller(packId) {
  return createNativeTitleMenu({
    hasCheckpoint: false,
    endings: [],
    packId,
    createdAt: 0,
    now: () => 60_000,
  });
}

test('S07-01: pack-1 title dismiss is named with the drawn prompt', () => {
  const controls = describeControls({ view: 'title', packId: 1 });
  assert.equal(controls.length, 1);
  assert.equal(controls[0].id, 'title-any');
  assert.equal(controls[0].label, '계속 하시려면 화면을 터치해주세요!');
});

test('S07-01: pack-1 ending-detail dismiss uses the sibling "닫기" convention', () => {
  const controls = describeControls({ view: 'ending-detail', packId: 1 });
  assert.equal(controls.length, 1);
  assert.equal(controls[0].id, 'ending-detail-ok');
  assert.equal(controls[0].label, '닫기');
});

test('S07-01: packs 2-6 keep the old sentences', () => {
  assert.equal(
    describeControls({ view: 'title', packId: 2 })[0].label,
    '타이틀: 계속하려면 활성화',
  );
  assert.equal(
    describeControls({ view: 'ending-detail', packId: 2 })[0].label,
    '확인: 엔딩 목록으로',
  );
});

test('S07-01: pack-1 stage exposes no menu role/label on any view', () => {
  const doc = fakeDocument();
  const container = fakeContainer();
  const ctrl = controller(1);
  const mounted = mountNativeTitleMenu(doc, container, ctrl);
  const stage = mounted.element;
  assert.equal(stage.attrs['data-native-title-menu'], 'stage');
  assert.equal(stage.getAttribute('role'), null);
  assert.equal(stage.getAttribute('aria-label'), null);
  mounted.unmount();
});

test('S07-01: pack-2 stage keeps role=menu aria-label "타이틀 메뉴"', () => {
  const doc = fakeDocument();
  const container = fakeContainer();
  const ctrl = controller(2);
  const mounted = mountNativeTitleMenu(doc, container, ctrl);
  const stage = mounted.element;
  assert.equal(stage.getAttribute('role'), 'menu');
  assert.equal(stage.getAttribute('aria-label'), '타이틀 메뉴');
  mounted.unmount();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-title-paint-timer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-title-paint-timer", async () => {
function fixture(view = 'title', pack = 1) {
  setActiveGamePack(getGamePack(pack));
  let clock = 1050;
  const paints = [];
  let finish;
  const paint = () => { paints.push(clock); return new Promise(resolve => { finish = resolve; }); };
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, screen: 'title', request: 7, appHidden: false,
    gameFrame: 12, titleFrame: 0, TITLE_FRAME_COUNT: 41, lastTick: 1000,
    TITLE_CADENCE_MS: 50, titleMenu: { state: { view } }, titleMount: null, rankingOverlay: null,
    gate: { issue: () => 7, current: () => 7, isCurrent: token => token === 7 }, Date: { now: () => clock }, gameTouchClock: () => clock,
    requestAnimationFrame() {}, processNativeTitleContinue() { return false; }, processNativeTitleDismiss() {},
    paintTitleMenuOverlay: paint, drawTitle: paint, reportError(error) { throw error; },
  });
  return { c, paints, frame(now) { clock = now; c.frameLoop(now); },
    async complete(now,status='painted') { clock = now; finish(status); await settle(); } };
}

// timerCB0x5687c..0x568d0 rearms AFTER Render/flush. MyTimer_setTimerAfterPaint
// 0x56798..0x567ec uses max(period-elapsed,30), hence finish1099 -> due1129.
// Approved ROP1-B266 (S18-01): period-50 true floors wait for the pace boundary (1129) without look-ahead, so 1120/1128 wait and 1129 admits (rest 30 ms).
for (const view of ['title', 'main']) test(`S07-15/B133: slow ${view} paint retains30ms after completion`, async () => {
  const h = fixture(view); h.frame(1050); await h.complete(1099);
  h.frame(1100); h.frame(1119); assert.deepEqual(h.paints, [1050]);
  h.frame(1120); assert.deepEqual(h.paints, [1050]);
  h.frame(1128); assert.deepEqual(h.paints, [1050]);
  h.frame(1129); assert.deepEqual(h.paints, [1050, 1129]); await h.complete(1129);
});

// MyTimer_setTimerAfterPaint 0x56778: completed1100 + 30ms floor = 1130.
// Approved ROP1-B266 (S18-01): the work-50 stalled floor arms pace 1130, so 1120/1121/1129 wait and the pace boundary admits at 1130 (rest 30 ms, no look-ahead).
test('S07-15/B133: an active Render prevents overlapping Process/Render callbacks', async () => {
  const h = fixture(); h.frame(1050); h.frame(1100);
  assert.deepEqual(h.paints, [1050]); assert.equal(h.c.gameFrame, 13);
  await h.complete(1100); h.frame(1121); assert.deepEqual(h.paints, [1050]);
  h.frame(1129); assert.deepEqual(h.paints, [1050]);
  h.frame(1130); assert.deepEqual(h.paints, [1050, 1130]); await h.complete(1130);
});

// MyTimer_setTimerAfterPaint 0x56778: completed1051, elapsed1, delay49, due1100.
// Approved ROP1-B133 (S21-V01): period-50 cheap paints wait for deadline 1100, steady 20 fps.
test('S07-15/B133: cheap paints preserve the50ms nominal cadence', async () => {
  const h = fixture(); h.frame(1050); await h.complete(1051);
  h.frame(1090); assert.deepEqual(h.paints, [1050]);
  h.frame(1091); assert.deepEqual(h.paints, [1050], 'B133: deadline-9 waits');
  h.frame(1100); assert.deepEqual(h.paints, [1050, 1100]); await h.complete(1100);
});

test('S07-15: other packs retain their previous title scheduling', async () => {
  const h = fixture('title', 2); h.frame(1050); await h.complete(1099);
  h.frame(1100); assert.deepEqual(h.paints, [1050, 1100]); await h.complete(1100);
});

test('S07-15: an accepted confirmation Render passes its completion floor to loader6',async()=>{
  const h=fixture('confirm');h.frame(1050);
  // NewGameSub_Render can install loader6 while consuming the stored point;
  // timerCB0x568d0 still rearms that same menu callback after its paint.
  h.c.screen='game';h.c.request=8;h.c.session={pendingLoader:{kind:6,reason:'new-game'}};
  await h.complete(1099);
  assert.equal(h.c.lastTick+50,1129,'the new loader inherits the completed callback deadline');
});

// Approved ROP1-B266 (GATE-T01): work 49 and work 50 differ only by the 1 ms of work, not by a 10 ms p50Stalled look-ahead discontinuity (79 ms vs 80 ms, not 70 ms vs 80 ms).
test('S07-15/B133/GATE-T01: work 49 vs 50 has no 10 ms discontinuity', async () => {
  const a = fixture(); a.frame(1050); await a.complete(1099);
  a.frame(1120); assert.deepEqual(a.paints, [1050]);
  a.frame(1129); assert.deepEqual(a.paints, [1050, 1129]); await a.complete(1129);
  const b = fixture(); b.frame(1050); b.frame(1100);
  await b.complete(1100); b.frame(1129); assert.deepEqual(b.paints, [1050]);
  b.frame(1130); assert.deepEqual(b.paints, [1050, 1130]); await b.complete(1130);
  assert.equal((1130 - 1050) - (1129 - 1050), 1, 'work 50 interval exceeds work 49 by 1 ms, not 10 ms');
});

test('S07-15: a stale title paint cannot rearm an unrelated replacement loader',async()=>{
  const h=fixture('confirm');h.frame(1050);
  h.c.screen='game';h.c.request=8;h.c.session={pendingLoader:{kind:6,reason:'new-game'}};
  await h.complete(1099,'stale');
  assert.equal(h.c.lastTick,1050);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-title-wrap.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-title-wrap", async () => {
// MainFrame_Process 0x4e408..0x4e424 compares the OLD counter to 1000;
// TitleFrame_KeyPressed 0x5e1f8..0x5e204 reads counter>9 on EVERY input.
// Approved ROP1-B21 (S07-02): the port latches titleGateOpen once frame > 9 so 1001 -> 0 wrap no longer locks input.
test('ROP1-B21 (S07-02): title input gate remains open after the 1001 -> 0 wrap', async () => {
  let wall = 1000;
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'title', request: 1, appHidden: false,
    gate: { issue: () => 1, current: () => 1, isCurrent: token => token === 1 },
    Date: { now: () => wall },
    // Approved ROP1-B66 (S18-02): the pack-1 frame pump samples gameTouchClock.
    gameTouchClock: () => wall,
    gameFrame: 1000, lastTick: 1000, TITLE_CADENCE_MS: 50,
    titleMenu: null, titleMount: null, rankingOverlay: null,
    requestAnimationFrame() {}, processNativeTitleContinue() { return false; },
    processNativeTitleDismiss() {}, drawTitle: async () => 'painted',
  });
  const menu = createNativeTitleMenu({ getProcessFrame: () => c.gameFrame, endings: [] });
  wall = 1050; c.frameLoop(wall); await settle();
  assert.equal(c.gameFrame, 1001); assert.equal(menu.isTitleInputOpen(), true);
  wall = 1100; c.frameLoop(wall); await settle();
  assert.equal(c.gameFrame, 0); assert.equal(menu.isTitleInputOpen(), true);
  assert.notEqual(menu.pressKey('ok').intent, null);
  for (let counter = 1; counter <= 10; counter++) {
    wall = 1100 + counter * 50; c.frameLoop(wall); await settle();
    assert.equal(c.gameFrame, counter);
    assert.equal(menu.isTitleInputOpen(), true);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-touch-anim-approved.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-touch-anim-approved", async () => {
/** Approved ROP1-B243 (S07-02): pack-1 touch row selection restarts the label animation.
 *
 * Native MenuFrame_KeyPressed 0x51fdc resets the shared label counter
 * _mainSprite+0xc to 0 after key_UpDown 0x515f0 (0x52014..0x5202c), and
 * NewGame_KeyPressed 0x5a29c does the same (0x5a2d4..0x5a2ec). A touch goes
 * through Menu_ProcessTouchMenuList 0x51c64 (0x51cf8..0x51d04, called from
 * MenuFrame_checkTouchPoint 0x51eb0 and NewGame_checkTouchPoint 0x59e70),
 * which stores the new row but leaves the counter alone, so the newly selected
 * row starts mid-cycle. The owner-approved correction makes a pack-1 touch
 * that moves the selection restart the counter exactly like the key path;
 * packs 2-6 keep the APK behaviour.
 *
 * The tests drive the production touch()/commitPaint() path of
 * src/ui/native-title-menu.js (pack 1 builds its owners with the deferred
 * main/new touch options, so the pending point is consumed by commitPaint).
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const rcm = loadSprites(JSON.parse(fs.readFileSync(
  path.join(here, '..', 'public', 'assets', 'sprites.json'), 'utf8'))).get('s/RCM');

function menu(options = {}) {
  return createNativeTitleMenu({
    hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000, ...options,
  });
}

function toMain(controller) {
  const result = controller.pressKey('ok');
  assert.equal(result.next.view, 'main');
}

function toNew(controller) {
  toMain(controller);
  assert.equal(controller.pressKey('ok').next.view, 'new');
}

function advance(controller, count) {
  const trace = [];
  for (let i = 0; i < count; i++) {
    controller.commitPaint(controller.state);
    trace.push([controller.state.anim, animDrawFrame(controller.state.anim),
      backdropAlphaForCounter(controller.state.anim)]);
  }
  return trace;
}

function assertDimTicks(trace) {
  trace.forEach(([counter, drawn, alpha], index) => {
    assert.equal(counter, index + 1 <= 13 ? index + 1 : 1, `counter after paint ${index + 1}`);
    assert.equal(drawn, counter > 12 ? 0 : counter, `drawn frame at counter ${counter}`);
    assert.equal(alpha, counter === 11 || counter === 13 ? BACKDROP_DIM_ALPHA : 1,
      `backdrop alpha at counter ${counter}`);
  });
  assert.deepEqual(trace.map(([counter], index) => (trace[index][2] === BACKDROP_DIM_ALPHA ? index : -1))
    .filter((index) => index >= 0), [10, 12], 'dim paints at counters 11 and 13');
}

test('ROP1-B243 (S07-02): pack-1 main touch row change restarts the label counter like a key', () => {
  const keyed = menu({ packId: 1, deferMainMenuTouch: true });
  toMain(keyed);
  advance(keyed, 8);
  const keyMove = keyed.pressKey('down');
  assert.equal(keyMove.next.mainSelected, 1);
  assert.equal(keyMove.next.anim, 0, 'key handler zeroes the shared counter');
  const keyTrace = advance(keyed, 14);

  const touched = menu({ packId: 1, deferMainMenuTouch: true });
  toMain(touched);
  advance(touched, 8);
  touched.touch(120, 136 + 18);
  touched.commitPaint(touched.state);
  assert.equal(touched.state.mainSelected, 1);
  const touchTrace = [[touched.state.anim, animDrawFrame(touched.state.anim),
    backdropAlphaForCounter(touched.state.anim)], ...advance(touched, 13)];
  assert.deepEqual(touchTrace, keyTrace,
    'the same committed-counter trace (post-paint counters) as the key move');
  assertDimTicks(keyTrace);

  const immediate = menu({ packId: 1 });
  toMain(immediate);
  advance(immediate, 8);
  const tap = immediate.touch(120, 136 + 18);
  assert.equal(tap.next.mainSelected, 1);
  assert.equal(tap.next.anim, 0, 'the touch handler itself restarts the counter');
});

test('ROP1-B243 (S07-02): pack-1 new-game touch row change restarts the label counter like a key', () => {
  const keyed = menu({ packId: 1, deferNewMenuTouch: true });
  toNew(keyed);
  advance(keyed, 8);
  keyed.pressKey('down');
  const keyMove = keyed.pressKey('down');
  assert.equal(keyMove.next.newSelected, 2);
  assert.equal(keyMove.next.anim, 0);
  const keyTrace = advance(keyed, 14);

  const touched = menu({ packId: 1, deferNewMenuTouch: true });
  toNew(touched);
  advance(touched, 8);
  touched.touch(120, 210 + 15);
  touched.commitPaint(touched.state);
  assert.equal(touched.state.newSelected, 2);
  const touchTrace = [[touched.state.anim, animDrawFrame(touched.state.anim),
    backdropAlphaForCounter(touched.state.anim)], ...advance(touched, 13)];
  assert.deepEqual(touchTrace, keyTrace);
  assertDimTicks(keyTrace);

  const immediate = menu({ packId: 1 });
  toNew(immediate);
  advance(immediate, 8);
  const tap = immediate.touch(120, 210 + 15);
  assert.equal(tap.next.newSelected, 2);
  assert.equal(tap.next.anim, 0, 'the touch handler itself restarts the counter');
});

test('ROP1-B243 (S07-02): selected-row, outside-row, key and packs 2-6 paths stay as before', () => {
  // A touch on the already selected row still confirms it and never touches the counter.
  const confirm = menu({ packId: 1 });
  toMain(confirm);
  advance(confirm, 8);
  const ok = confirm.touch(120, 99 + 15);
  assert.equal(ok.next.view, 'new', 'selected main row confirms');
  assert.equal(ok.next.anim, 8, 'confirming does not restart the counter');

  // A touch outside every row changes nothing.
  const outside = menu({ packId: 1 });
  toMain(outside);
  advance(outside, 8);
  const miss = outside.touch(120, 50);
  assert.equal(miss.next.mainSelected, 0);
  assert.equal(miss.next.anim, 8);
  assert.equal(miss.changed, false);

  // The key path already restarted the counter at the base; it must stay.
  const keyed = menu({ packId: 1 });
  toMain(keyed);
  advance(keyed, 8);
  assert.equal(keyed.pressKey('up').next.anim, 0);

  // Packs 2-6 keep the APK rule: a touch row change leaves the counter alone.
  for (const packId of [2, 3, 4, 5, 6]) {
    const pack = menu({ packId });
    toMain(pack);
    advance(pack, 8);
    const tap = pack.touch(120, 136 + 18);
    assert.equal(tap.next.mainSelected, 1);
    assert.equal(tap.next.anim, 8, `pack ${packId} keeps the APK mid-cycle start`);
    const fresh = menu({ packId });
    toNew(fresh);
    advance(fresh, 8);
    const tapNew = fresh.touch(120, 210 + 15);
    assert.equal(tapNew.next.newSelected, 2);
    assert.equal(tapNew.next.anim, 8, `pack ${packId} new list keeps the APK mid-cycle start`);
  }
});

// Paint through the production deferred path: the host builds the plan from
// paintState (src/app.js paintTitleMenuOverlay) and then commits it. Returns
// [drawn selected frame, backdrop alpha] per painted plan.
function planTrace(controller, planFn, paints, firstFromPaintState) {
  const trace = [];
  for (let i = 0; i < paints; i += 1) {
    const state = (i === 0 && firstFromPaintState) ? controller.paintState : controller.state;
    const plan = planFn(state, { rcm });
    const selected = plan.ops.find((op) => op.op === 'sprite' && op.direction === 1);
    trace.push([selected.frame, plan.ops[1].alpha]);
    controller.commitPaint(plan);
  }
  return trace;
}

test('ROP1-B243 (S07-02): the touch-consuming paint draws the new row at frame 0, like the key path', () => {
  // Native MenuFrame_Render 0x5208c / NewGame_Render 0x5a3f0 consume the pending
  // touch BEFORE drawing anything (0x520a8/0x5a40c MainFrame_isTouchState ->
  // 0x52198/0x5a510 MenuFrame/NewGame_checkTouchPoint -> 0x520c0/0x5a424
  // MenuFrame_drawBack, then the selected label SS_DrawSprite 0x52168/0x5a4dc
  // drawing frame [counter] and storing drawn+1 at 0x52170..0x52178 /
  // 0x5a4e4..0x5a4ec). With the approved reset the consuming render therefore
  // draws the new row at frame 0 over the alpha-255 backdrop, exactly like the
  // first render after an up/down key. Start counters 10/12 (glitch frames)
  // and 11/13 (dim backdrop, MenuFrame_drawBack 0x5206c..0x5207c) cover the
  // phases the old paintState projection leaked into the first touch paint.
  for (const start of [8, 10, 11, 12, 13]) {
    const keyed = menu({ packId: 1, deferMainMenuTouch: true });
    toMain(keyed);
    planTrace(keyed, mainMenuPlan, start, false);
    keyed.pressKey('down');
    const keyTrace = planTrace(keyed, mainMenuPlan, 14, false);

    const touched = menu({ packId: 1, deferMainMenuTouch: true });
    toMain(touched);
    planTrace(touched, mainMenuPlan, start, false);
    touched.touch(120, 136 + 18);
    const touchTrace = planTrace(touched, mainMenuPlan, 14, true);

    assert.deepEqual(touchTrace[0], [0, 1],
      `main start ${start}: the consuming paint draws the new row at frame 0 over alpha 255`);
    assert.deepEqual(touchTrace, keyTrace,
      `main start ${start}: the whole touch frame/alpha sequence equals the key path`);
    assert.deepEqual(
      keyTrace.map(([, alpha], index) => (alpha === BACKDROP_DIM_ALPHA ? index : -1))
        .filter((index) => index >= 0),
      [11, 13], `main start ${start}: dim paints at drawn counters 11 and 13`);

    const newKeyed = menu({ packId: 1, deferNewMenuTouch: true });
    toNew(newKeyed);
    planTrace(newKeyed, newGamePlan, start, false);
    newKeyed.pressKey('down');
    newKeyed.pressKey('down');
    const newKeyTrace = planTrace(newKeyed, newGamePlan, 14, false);

    const newTouched = menu({ packId: 1, deferNewMenuTouch: true });
    toNew(newTouched);
    planTrace(newTouched, newGamePlan, start, false);
    newTouched.touch(120, 210 + 15);
    const newTouchTrace = planTrace(newTouched, newGamePlan, 14, true);

    assert.deepEqual(newTouchTrace[0], [0, 1],
      `new start ${start}: the consuming paint draws the new row at frame 0 over alpha 255`);
    assert.deepEqual(newTouchTrace, newKeyTrace,
      `new start ${start}: the whole touch frame/alpha sequence equals the key path`);
    assert.deepEqual(
      newKeyTrace.map(([, alpha], index) => (alpha === BACKDROP_DIM_ALPHA ? index : -1))
        .filter((index) => index >= 0),
      [11, 13], `new start ${start}: dim paints at drawn counters 11 and 13`);
  }
});

test('ROP1-B243 (S07-02): deferred packs 2-6 still paint the pending touch at the old counter', () => {
  // The paintState anim-0 projection is pack 1 only; packs 2-6 keep the APK
  // mid-cycle first paint on the deferred path too.
  for (const packId of [2, 3, 4, 5, 6]) {
    const touched = menu({ packId, deferMainMenuTouch: true });
    toMain(touched);
    planTrace(touched, mainMenuPlan, 11, false);
    touched.touch(120, 136 + 18);
    assert.equal(touched.paintState.anim, 11, `pack ${packId} projects the old counter`);
    const first = planTrace(touched, mainMenuPlan, 1, true);
    assert.deepEqual(first, [[11, BACKDROP_DIM_ALPHA]],
      `pack ${packId} paints the new row at the old dim phase`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s07-v01-cursor-touch-preload.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-v01-cursor-touch-preload", async () => {
// S07-V01: loader-6 tick loads cursor banks + HUD touch before the first room paint.
// Native: LoadFrame_Process 0x4d6d4 state 2 0x4d808 calls loadCommon 0x5bf24 (GM_LoadImage 0x40ecc 'c/RPT_Touch');
//   state 6 0x4d774 calls Cursor_loadCursor 0x31bec (SS_LoadSpriteColl 0x5d8e4 for c/_SPR_C_0+c/_IMG_C_0 and c/_SPR_C_1+c/_IMG_C_1)
//   and loadGameEtc 0x5bebc (Gbm_CreateGbmData/MI_LoadImageAll for p/RMNI,p/RMNT,p/_IMG_G_UI) before onMsgLoadMap 0x50bfc.
// Port: preflightStartupCommon (c/RPT_Touch) and preflightNativeCursorLoad (c/_IMG_C_0/c/_IMG_C_1) resolve the same
//   cache keys/options as the consumers (Renderer.loadCursor renderer.js:574/580 and HUD strip renderer.js:1126) inside
//   the existing barriers, so the first room paint and the foot-cursor paint hit the cache with no fetch.

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });

function makeRenderer({ presentation = {} } = {}) {
  const cache = new Map();
  const fetches = [];
  const renderer = {
    cache,
    fetches,
    presentation,
    loadImage(url, format, options = {}) {
      const { discardGamma = false, nativeRgb565 = false } = options ?? {};
      const nativePng565 = format === 'png' && nativeRgb565;
      const key = `${url}${discardGamma ? '::native-png-gamma' : ''}${nativePng565 ? '::native-png-565' : ''}`;
      if (cache.has(key)) return Promise.resolve(cache.get(key));
      fetches.push({ url, format, options: { discardGamma, nativeRgb565 }, key });
      const canvas = { width: 1, height: 1, __key: key };
      cache.set(key, canvas);
      return Promise.resolve(canvas);
    },
  };
  return renderer;
}

function makeDelayedRenderer({ presentation = {}, touchSrc } = {}) {
  const cache = new Map();
  const fetches = [];
  let releaseTouch;
  const touchDelayed = new Promise((resolve) => { releaseTouch = resolve; });
  const renderer = {
    cache,
    fetches,
    presentation,
    releaseTouch,
    loadImage(url, format, options = {}) {
      const { discardGamma = false, nativeRgb565 = false } = options ?? {};
      const nativePng565 = format === 'png' && nativeRgb565;
      const key = `${url}${discardGamma ? '::native-png-gamma' : ''}${nativePng565 ? '::native-png-565' : ''}`;
      if (cache.has(key)) return cache.get(key);
      fetches.push({ url, format, options: { discardGamma, nativeRgb565 }, key });
      const p = (async () => {
        if (url === touchSrc) await touchDelayed;
        const canvas = { width: 1, height: 1, __key: key };
        return canvas;
      })();
      cache.set(key, p);
      return p;
    },
  };
  return renderer;
}

function expectedKeysForRecord(name, renderer) {
  const record = manifest.recordByName.get(name);
  assert.ok(record, `manifest record ${name} must exist`);
  return (record.imageIds ?? []).map((id) => {
    const img = manifest.imageById.get(id);
    assert.ok(img, `image ${id} for ${name} must exist`);
    // consumer keys: cursor uses {nativeRgb565: !presentation}, others use no options
    if (name === 'c/_IMG_C_0' || name === 'c/_IMG_C_1') {
      const nativeRgb565 = !!renderer.presentation ? false : true;
      const nativePng565 = img.format === 'png' && nativeRgb565;
      return `${img.src}${nativePng565 ? '::native-png-565' : ''}`;
    }
    return img.src;
  });
}

// preflightStartupCommon/preflightNativeCursorLoad are genuine lane seams
// on the harness context (title-front/room-paint lanes); no extraction.

test('S07-V01: pack1 startup common preloads c/RPT_Touch with HUD consumer key (loadCommon 0x5bf24)', async () => {
  const renderer = makeRenderer({ presentation: {} });
  const context = createRop1HostContext({
    GAME_PACK: { id: 1 },
    manifest,
    singleImage,
    groupChildren,
    renderer,
    gate: { issue: () => 1, current: () => 1, isCurrent: () => true },
    splashLive: () => true,
  });
  // production path: real host preflight
  await context.preflightStartupCommon('boot');
  const touchRec = singleImage(manifest, 'c/RPT_Touch');
  const expectedKey = touchRec.src; // no options => plain src
  assert.ok(renderer.cache.has(expectedKey), `cache must hold c/RPT_Touch key ${expectedKey} after startup common preflight`);
  // S19-01: loadCommon 0x5bf24 also decodes p/RMGC (8 children); boot now
  // preloads 1 touch strip + 8 page-end/notebook arrow children.
  // S07-01 round 2: loadCommon 0x5bf24 also decodes p/RMI (71 children, 66
  // unique srcs) via MI_LoadImageAll 0x52400 at 0x5bfe8, but the port runs
  // those loads as a fire-and-forget batch (preflightStartupRmiIcons) that
  // starts only after the title art preflight resolves, NOT inside this
  // Promise.all: a failed icon must not reject the boot preflight (whose
  // caller would raise the frame error over the title) and the 66 fetches
  // must not compete with the title art. So this barrier still fetches
  // exactly 9 here (1 touch strip + 8 p/RMGC children).
  assert.equal(renderer.fetches.length, 9, 'touch strip plus 8 p/RMGC children; p/RMI runs deferred after the title art');
  assert.equal(renderer.fetches[0].url, touchRec.src);
  assert.equal(renderer.fetches[0].format, touchRec.format);
  // first room HUD load hits cache (no new fetch)
  const before = renderer.fetches.length;
  await renderer.loadImage(touchRec.src, touchRec.format);
  assert.equal(renderer.fetches.length, before, 'HUD strip consumer must hit cache with no fetch');
});

test('S07-V01: pack1 loader-6 barrier preloads both cursor banks with exact loadCursor keys (Cursor_loadCursor 0x31bec)', async () => {
  const renderer = makeRenderer({ presentation: {} });
  const context = createRop1HostContext({
    GAME_PACK: { id: 1 },
    manifest,
    renderer,
    gate: { issue: () => 1, current: () => 1, isCurrent: () => true },
  });
  const result = context.preflightNativeCursorLoad();
  assert.ok(result && typeof result.then === 'function', 'pack1 cursor preload must return a promise');
  await result;
  const keys0 = expectedKeysForRecord('c/_IMG_C_0', renderer);
  const keys1 = expectedKeysForRecord('c/_IMG_C_1', renderer);
  assert.equal(keys0.length, 7, 'c/_IMG_C_0 has 7 children in shipped manifest');
  assert.equal(keys1.length, 6, 'c/_IMG_C_1 has 6 children in shipped manifest');
  for (const k of [...keys0, ...keys1]) {
    assert.ok(renderer.cache.has(k), `cache must hold cursor key ${k} after loader-6 barrier`);
  }
  // verify foot bank was preloaded (first foot paint would otherwise fetch)
  // simulate a foot-cursor loadCursor request: load same keys again => no new fetch
  const before = renderer.fetches.length;
  for (const k of keys1) {
    // find src for k (strip suffix if any)
    const src = k.split('::')[0];
    // consumer would pass nativeRgb565:false (presentation truthy) => no suffix
    await renderer.loadImage(src, 'png', { nativeRgb565: false });
  }
  assert.equal(renderer.fetches.length, before, 'foot-cursor consumer must hit cache with no fetch');
  // also verify examine bank hits
  for (const k of keys0) {
    const src = k.split('::')[0];
    await renderer.loadImage(src, 'png', { nativeRgb565: false });
  }
  assert.equal(renderer.fetches.length, before, 'examine-cursor consumer must hit cache with no fetch');
});

test('S07-V01: packs 2-6 are unchanged (no preload, same barrier is inert)', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const renderer = makeRenderer({ presentation: {} });
    const context = createRop1HostContext({
      GAME_PACK: { id: pack },
      manifest,
      singleImage,
      groupChildren,
      renderer,
      gate: { issue: () => 1, current: () => 1, isCurrent: () => true },
      splashLive: () => true,
    });
    const r1 = await context.preflightStartupCommon('boot');
    assert.equal(r1, null, `pack ${pack} startup common must be inert`);
    const r2 = context.preflightNativeCursorLoad();
    assert.equal(r2, null, `pack ${pack} cursor preload must be inert`);
    assert.equal(renderer.cache.size, 0, `pack ${pack} must not populate cache`);
    assert.equal(renderer.fetches.length, 0, `pack ${pack} must not fetch`);
  }
});

test('S07-V01: cursor preload uses the exact nativeRgb565 option of Renderer.loadCursor (png suffix matches)', async () => {
  // When presentation is truthy (production pack1), nativeRgb565 is false => no suffix.
  // The preload must compute !presentation, not a hardcoded true, or the room would re-fetch.
  const rendererTruthy = makeRenderer({ presentation: { present: () => true } });
  const ctxTruthy = createRop1HostContext({
    GAME_PACK: { id: 1 },
    manifest,
    renderer: rendererTruthy,
    gate: { issue: () => 1, current: () => 1, isCurrent: () => true },
  });
  await ctxTruthy.preflightNativeCursorLoad();
  // all cursor fetches with presentation truthy must have nativeRgb565 false
  const cursorFetches = rendererTruthy.fetches.filter(f => {
    const rec0 = manifest.recordByName.get('c/_IMG_C_0');
    const rec1 = manifest.recordByName.get('c/_IMG_C_1');
    const srcs = new Set([...rec0.imageIds, ...rec1.imageIds].map(id => manifest.imageById.get(id).src));
    return srcs.has(f.url);
  });
  assert.ok(cursorFetches.length > 0, 'cursor fetches must exist');
  for (const f of cursorFetches) {
    assert.equal(f.options.nativeRgb565, false, 'with presentation truthy the consumer key has no png-565 suffix');
    assert.ok(!f.key.includes('::native-png-565'), 'key must not carry suffix when presentation is truthy');
  }

  // When presentation is falsy (headless harness without native565), nativeRgb565 is true => suffix present,
  // and the consumer (Renderer.loadCursor with !presentation) would request the suffixed key.
  const rendererFalsy = makeRenderer({ presentation: null });
  const ctxFalsy = createRop1HostContext({
    GAME_PACK: { id: 1 },
    manifest,
    renderer: rendererFalsy,
    gate: { issue: () => 1, current: () => 1, isCurrent: () => true },
  });
  await ctxFalsy.preflightNativeCursorLoad();
  const cursorFetchesFalsy = rendererFalsy.fetches.filter(f => {
    const rec0 = manifest.recordByName.get('c/_IMG_C_0');
    const rec1 = manifest.recordByName.get('c/_IMG_C_1');
    const srcs = new Set([...rec0.imageIds, ...rec1.imageIds].map(id => manifest.imageById.get(id).src));
    return srcs.has(f.url);
  });
  assert.ok(cursorFetchesFalsy.length > 0, 'cursor fetches (falsy) must exist');
  for (const f of cursorFetchesFalsy) {
    assert.equal(f.options.nativeRgb565, true, 'with presentation falsy the consumer key carries png-565 suffix');
    assert.ok(f.key.includes('::native-png-565'), 'key must carry suffix when presentation is falsy');
  }
});

test('S07-V01: pack1 loader-6 barrier preloads loadGameEtc records with consumer keys (loadGameEtc 0x5bebc)', async () => {
  const renderer = makeRenderer({ presentation: {} });
  const context = createRop1HostContext({
    GAME_PACK: { id: 1 },
    manifest,
    renderer,
    gate: { issue: () => 1, current: () => 1, isCurrent: () => true },
  });
  await context.preflightNativeCursorLoad();
  // loadGameEtc 0x5bebc (literals 0x5bf08..0x5bf20 -> 0x6e840 p/RMNI, 0x6e848 p/RMNT, 0x6e850 p/_IMG_G_UI)
  // is drawn by the port from the same cache with no options (menu preflight src/app.js:12763,
  // HUD ui in the legacy Canvas2D renderer): every child key must already be resident.
  for (const name of ['p/RMNI', 'p/RMNT', 'p/_IMG_G_UI']) {
    const keys = expectedKeysForRecord(name, renderer);
    assert.ok(keys.length > 0, `${name} must have children in shipped manifest`);
    for (const k of keys) {
      assert.ok(renderer.cache.has(k), `cache must hold ${name} key ${k} after loader-6 barrier`);
    }
    const srcs = new Set(keys.map((k) => k.split('::')[0]));
    const rec = manifest.recordByName.get(name);
    const formats = new Set(rec.imageIds.map((id) => manifest.imageById.get(id).format));
    const before = renderer.fetches.length;
    for (const id of rec.imageIds) {
      const image = manifest.imageById.get(id);
      assert.ok(srcs.has(image.src), `consumer url ${image.src} for ${name} must be among preloaded keys`);
      await renderer.loadImage(image.src, image.format);
    }
    assert.equal(renderer.fetches.length, before, `${name} consumer must hit cache with no fetch`);
    assert.equal(formats.size >= 1, true);
  }
});

test('S07-V01: barriers wire the preloads beside (not inside) the title preflight', () => {
  const source = readRop1HostSources();
  // Boot wires the startup common preflight beside splash/title; processEffects
  // queues the cursor preflight into the same loader-6 barrier as the map load.
  assert.match(source, /callLane\(c, 'preflightStartupCommon', token\)/, 'boot must call preflightStartupCommon');
  assert.match(source, /queueNativeFrameLoadVia\(c, session, batch\.token, cursorLoad\)/, 'mapEnter barrier must queue preflightNativeCursorLoad');
  assert.match(source, /queueNativeFrameLoadVia\(c, session, batch\.token, mapLoad\)/, 'mapEnter barrier must keep preflightNativeMapLoad');
  // The title preflight body stays apart from the new preloads (r25-S20-fix owns its calls).
  const titleBody = source.slice(source.indexOf('async function preflightStartupTitleArt'));
  const titleEnd = titleBody.indexOf('return true;\n}\n');
  const titleFn = titleBody.slice(0, titleEnd);
  assert.ok(!titleFn.includes("'c/RPT_Touch'"), 'preflightStartupTitleArt must not load c/RPT_Touch');
  assert.ok(!titleFn.includes('_IMG_C_0') && !titleFn.includes('_IMG_C_1'), 'preflightStartupTitleArt must not load cursor banks');
  // S07-V01 fix2: boot no longer uses splashLive gate for the touch preflight; the join is via gate only.
  const bootTouch = source.slice(source.indexOf('loadCommon c/RPT_Touch preflight beside'));
  assert.ok(!bootTouch.includes("splashLive(token)) return;"), 'boot touch preflight must not use the dead splashLive .then gate');
  assert.match(source, /gateOf\(c\)\?\.isCurrent\(token\) !== true\) return null;/, 'preflightStartupCommon must gate on gate.isCurrent, not splashLive');
});

test('S07-V01: slow c/RPT_Touch completing after splash->title handoff does not surface a false fatal (handoffSplashToTitle 0x4d808 family)', async () => {
  // Production path: preflightStartupCommon with a faithful splashLive that mirrors src/app.js splashLive
  // (splash !== null && !splash.retired && screen === 'splash' && gate.isCurrent). handoff sets splash=null
  // and screen='title' without advancing the gate, so splashLive flips false while gate.isCurrent stays true.
  // The fixed preflight must resolve (not throw startup-splash superseded) and boot's reportError must stay silent,
  // leaving #frame-error.hidden true and the title functional.
  const touchRec = singleImage(manifest, 'c/RPT_Touch');
  const renderer = makeDelayedRenderer({ presentation: {}, touchSrc: touchRec.src });
  let splash = { retired: false };
  let screen = 'splash';
  const gate = { issue: () => 1, current: () => 1, isCurrent: (token) => token === 1 };
  const splashLive = (token) => splash !== null && !splash.retired && screen === 'splash' && gate.isCurrent(token);
  const context = createRop1HostContext({
    GAME_PACK: { id: 1 },
    manifest,
    singleImage,
    groupChildren,
    renderer,
    gate,
    splashLive,
  });
  const pre = context.preflightStartupCommon(1);
  // handoffSplashToTitle performs splash=null; screen='title' before the fetch resolves
  splash = null;
  screen = 'title';
  renderer.releaseTouch();
  // At the base this rejected with Error('startup-splash superseded') and boot's
  // gate.isCurrent-gated reportError surfaced #status="오류: startup-splash superseded" with
  // #frame-error.hidden=false on a healthy title. The fix resolves cleanly (true) or is silent.
  const value = await pre;
  assert.equal(value, true, 'preflight must resolve true when gate is still current after handoff (no superseded throw)');
  assert.ok(renderer.cache.has(touchRec.src), 'touch strip must be in cache after delayed resolve');
  // Simulate boot catch: reportError only on rejection gated by gate.isCurrent. No rejection => no #frame-error.
  let reported = null;
  try {
    await pre;
  } catch (error) {
    if (gate.isCurrent(1)) reported = error;
  }
  assert.equal(reported, null, 'boot must not report startup-splash superseded as fatal after healthy handoff');
});

test('S07-V01: gate-superseded touch preflight returns null silently instead of throwing (boot catch stays silent)', async () => {
  const touchRec = singleImage(manifest, 'c/RPT_Touch');
  const renderer = makeDelayedRenderer({ presentation: {}, touchSrc: touchRec.src });
  const gate = { issue: () => 1, current: () => 1, isCurrent: (token) => token === 1 };
  const splashLive = (token) => token === 1;
  const context = createRop1HostContext({
    GAME_PACK: { id: 1 },
    manifest,
    singleImage,
    groupChildren,
    renderer,
    gate,
    splashLive,
  });
  const pre = context.preflightStartupCommon(1);
  // Supersede the token while the fetch is pending (next boot/generation)
  renderer.releaseTouch();
  // Re-create with superseded gate: need a fresh token mismatch
  // Use a second call where gate.isCurrent is false for the token
  const gate2 = { issue: () => 1, current: () => 1, isCurrent: (token) => false };
  const ctx2 = createRop1HostContext({
    GAME_PACK: { id: 1 },
    manifest,
    singleImage,
    groupChildren,
    renderer,
    gate: gate2,
    splashLive,
  });
  // Direct call with superseded gate after load: should return null, not throw
  const renderer2 = makeDelayedRenderer({ presentation: {}, touchSrc: touchRec.src });
  const ctx3 = createRop1HostContext({
    GAME_PACK: { id: 1 },
    manifest,
    singleImage,
    groupChildren,
    renderer: renderer2,
    gate: gate2,
    splashLive,
  });
  const p = ctx3.preflightStartupCommon(1);
  renderer2.releaseTouch();
  const v = await p;
  assert.equal(v, null, 'gate-superseded preflight must return null silently');
});

test('S07-V01: slow c/RPT_Touch is joined by the loader-6 barrier via renderer.cache (no first-room stall, zero fetch on HUD/foot paint)', async () => {
  // Production path: preflightNativeCursorLoad inside the loader-6 barrier (processEffects mapEnter ->
  // queueNativeFrameLoad -> nativeFrameLoadBarrier). The barrier must await a still-in-flight boot
  // c/RPT_Touch load without re-fetching, and the first room HUD + foot-cursor paints must hit the cache.
  const touchRec = singleImage(manifest, 'c/RPT_Touch');
  const renderer = makeDelayedRenderer({ presentation: {}, touchSrc: touchRec.src });
  const context = createRop1HostContext({
    GAME_PACK: { id: 1 },
    manifest,
    renderer,
    gate: { issue: () => 1, current: () => 1, isCurrent: () => true },
  });
  // Boot has already started c/RPT_Touch (still pending)
  const bootTouch = renderer.loadImage(touchRec.src, touchRec.format);
  assert.equal(renderer.fetches.length, 1, 'boot must have started exactly one touch fetch');
  // Loader-6 barrier runs while touch is pending
  const barrier = context.preflightNativeCursorLoad();
  assert.ok(barrier && typeof barrier.then === 'function', 'loader-6 barrier must return a promise for pack 1');
  let barrierSettled = false;
  barrier.then(() => { barrierSettled = true; }, () => { barrierSettled = true; });
  // Give microtasks a chance: cursor/etc loads are immediate, touch is delayed.
  // At the base the barrier settled immediately (without joining touch); the fix keeps it pending.
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(barrierSettled, false, 'loader-6 barrier must not settle before the delayed c/RPT_Touch resolves (join via cache)');
  assert.equal(renderer.fetches.filter((f) => f.url === touchRec.src).length, 1, 'barrier must join the same cached promise without re-fetching');
  renderer.releaseTouch();
  await barrier;
  await bootTouch;
  assert.equal(barrierSettled, true, 'barrier must settle after touch resolves');
  // End-to-end mapEnter barrier + Renderer cache hit: first room HUD + foot-cursor paints are zero-fetch.
  const touchKeys = [touchRec.src];
  for (const k of touchKeys) assert.ok(renderer.cache.has(k), `cache must hold HUD key ${k} after barrier`);
  const before = renderer.fetches.length;
  await renderer.loadImage(touchRec.src, touchRec.format);
  assert.equal(renderer.fetches.length, before, 'first room HUD strip must hit cache with no fetch after barrier join');
  const keys1 = expectedKeysForRecord('c/_IMG_C_1', renderer);
  for (const k of keys1) {
    assert.ok(renderer.cache.has(k), `cache must hold cursor key ${k} after loader-6 barrier with join`);
    const src = k.split('::')[0];
    await renderer.loadImage(src, 'png', { nativeRgb565: false });
  }
  assert.equal(renderer.fetches.length, before, 'foot-cursor consumer must hit cache with no fetch after barrier join (nativeRgb565 false with presentation)');
});

test('S07-V01: preflightNativeCursorLoad guards renderer/manifest readiness (queueEntryRecordLoad sibling)', async () => {
  // Production path: preflightNativeCursorLoad must return null instead of throwing when renderer or manifest is not ready.
  // At the base it dereferenced renderer.presentation and manifest.recordByName without guards.
  const noRenderer = createRop1HostContext({ GAME_PACK: { id: 1 }, manifest });
  noRenderer.renderer = null;
  assert.equal(noRenderer.preflightNativeCursorLoad(), null, 'missing renderer must be inert (null), not throw');
  const badRenderer = createRop1HostContext({ GAME_PACK: { id: 1 }, manifest, renderer: {} });
  assert.equal(badRenderer.preflightNativeCursorLoad(), null, 'renderer without loadImage must be inert');
  const noManifest = createRop1HostContext({ GAME_PACK: { id: 1 }, manifest: {}, renderer: makeRenderer({ presentation: {} }) });
  assert.equal(noManifest.preflightNativeCursorLoad(), null, 'manifest without recordByName must be inert');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
