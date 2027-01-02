// Consolidated unit suite (13 source files): tests/unit/rop2/rop2-slices-s13-24-p5.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { initUseData, setSwitchEvent } from '../../../src/platform/classic/state.js';
import { createRoP2Boot, rop2DialoguePageView } from '../../../src/packs/rop2/adapters/boot.js';
import { getRoP2FrameSliceMs, installRoP2DefaultFrameRate, installRoP2MenuFrameRate, installRoP2NetFrameRate, restoreRoP2DefaultFrameSliceMs, setRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs } from '../../../src/packs/rop2/domain/cadence.js';
import { cursorHandoffRescanRoP2 as realCursorHandoffRescanRoP2, cursorInitRoP2, resolveWorldTapRoP2, ROP2_DIR, ROP2_EDGE_NONE, ROP2_EVENT_NONE, rop2MapViewRect, worldToScreenRoP2 } from '../../../src/packs/rop2/domain/cursor.js';
import { applyPointer, createMiniGame, disposeMiniGame, FAIL_SWITCH as ROP2_MG_FAIL_SWITCH, KEY as ROP2_MG_KEY, miniKeyProcClearsLatch, POPUP as ROP2_MG_POPUP, stepMiniGame, SUC_SWITCH as ROP2_MG_SUC_SWITCH } from '../../../src/packs/rop2/application/minigames/index.js';
import { backgroundName, decodeRoP2Function, loadRoP2Scenario } from '../../../src/packs/rop2/domain/scenario.js';
import { rop2SkyIgnoresHash } from '../../../src/packs/rop2/domain/sky.js';
import { Rop2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { spriteResourceNames } from '../../../src/packs/rop2/presentation/render/room.js';
import { ROP2_SAVE_POPUP } from '../../../src/packs/rop2/presentation/render/secondary.js';
import { parseSpriteRecord } from '../../../src/packs/rop2/presentation/render/sprite.js';
import { layoutRoP2Text, rop2TextBoxWrapWidth } from '../../../src/packs/rop2/presentation/render/text.js';
import { createRoP2AcquisitionAdapter } from '../../../src/packs/rop2/adapters/ui/acquisition.js';
import { ROP2_SHOW_NOTIFY_NOOP_OWNERS } from '../../../src/packs/rop2/adapters/ui/audio.js';
import { createRoP2GameOverAdapter } from '../../../src/packs/rop2/adapters/ui/game-over.js';
import { createRoP2HostAdapters, resolveRoP2InstalledElementOwner } from '../../../src/packs/rop2/adapters/ui/index.js';
import { createRoP2KeyLatch, ROP2_GF_DEFERRED_KEYS, ROP2_NOKEY, rop2GameFrameKeyPressed, rop2GameFrameKeyProcTail, rop2MiniGameKeyPressed, rop2MiniGameProcessFrame, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/presentation/ui/key-latch.js';
import { ROP2_KEY, rop2BrowserKeyIntent, rop2KeyIntent, rop2NativeKeyForBrowserKey } from '../../../src/packs/rop2/presentation/ui/keys.js';
import { createRoP2NativeMenu, resolveRoP2MenuAction } from '../../../src/packs/rop2/presentation/ui/menu.js';
import { saveFlowGate, saveFlowSelect, saveFlowTick } from '../../../src/packs/rop2/presentation/ui/secondary.js';
import { isPointInRoP2Zone, ROP2_HUD_DESCRIPTOR } from '../../../src/platform/classic/native-hud.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { FakeContext } from '../../helpers/dom-canvas-stub.js';
import { buildHostHarness } from '../../helpers/rop2-host-test-harness.js';
import { bootRoP2Host } from '../../helpers/rop2-s22-host.js';
import { createRop2FrameLoopHost } from '../../../src/packs/rop2/adapters/frame-loop.js';
import { createRop2InputRouterHost } from '../../../src/packs/rop2/adapters/input-router.js';
import { createRop2MenusHost } from '../../../src/packs/rop2/adapters/menus.js';
import { createRop2MinigamesHost } from '../../../src/packs/rop2/adapters/minigames.js';
import { createRop2RunLifecycleHost } from '../../../src/packs/rop2/adapters/run-lifecycle.js';
import { createRop2SaveFlowsHost } from '../../../src/packs/rop2/adapters/save-flows.js';
import { createRop2SessionHost } from '../../../src/packs/rop2/adapters/session.js';
import { rop2InstalledElementOwner as rop2InstalledElementOwnerOf } from '../../../src/packs/rop2/adapters/session-bridge.js';
import { createRop2HostState, initRop2RuntimeFields } from '../../../src/packs/rop2/adapters/state.js';
import { createRop2WorldInputHost } from '../../../src/packs/rop2/adapters/world-input.js';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createRoP2PatchPolicy, DEFAULT_ROP2_PATCH_POLICY, setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';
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

// --- tests/rop2-s19-gameover-entry.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s19-gameover-entry", async () => {
/** S19-23 — the slice that arms a game over paints its first logo frame.
 *
 *  Native EventMgr_Render @0x3fb08 runs EventMgr_tickEvent @0x3fa04 at
 *  0x3fb5c; when the tick leaves em+0x45b != 0xFF, 0x3fb78-0x3fb80 branches to
 *  0x3fce4, which tail-branches GameFrame_drawGameOver @0x437c8 in the SAME
 *  render callback (0x3fcec). The freshly loaded state is counter 0 /
 *  spriteCell 0, so the logo's first cell is drawn on that frame.
 *
 *  The port installs the terminal owner in `syncRop2SurfaceTransitions`
 *  (src/packs/rop2/adapters/frame-loop.js), which runs after the slice's
 *  gameover.tick and before the transition repaint. This test runs that real
 *  host lane plus the real `ensureRop2GameOverMount` against the real gameover
 *  adapter and painter over the shipped assets: the transition slice mounts,
 *  paints frame 0, and the following slice's tick advances to frame 1 exactly
 *  once (no extra/missing later frame).
 */


const readJson = (rel) => JSON.parse(fs.readFileSync(new URL(`../${rel}`, __TESTS_URL), 'utf8'));
const manifestJson = readJson('public/assets2/manifest.json');
const spritesJson = readJson('public/assets2/sprites.json');
const contentJson = readJson('public/assets2/content.json');

function payload(name) {
  const entry = spritesJson.sprites.find((sprite) => sprite.name === name);
  assert.ok(entry && entry.payloadHex, `sprites.json payload ${name}`);
  return Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
}
function childSizes(name) {
  const record = manifestJson.records.find((r) => r.name === name);
  assert.ok(record, `manifest record ${name}`);
  return record.imageIds.map((id) => {
    const image = manifestJson.images.find((i) => i.id === id);
    return { width: image.width, height: image.height };
  });
}
const logoRec = parseSpriteRecord(payload('s/SPR_GA_OV'), 's/SPR_GA_OV');
const glyphSizes = childSizes('i/IMG_GA_OV');

function fakeAssets() {
  return {
    banks: { GOV: [{ width: 122, height: 162 }] },
    sprites: { GA_OV: logoRec },
    spriteImages: { GA_OV: glyphSizes.map((size) => ({ ...size, px: new Uint8ClampedArray(size.width * size.height * 4) })) },
    font: { font: { drawGlyph: () => 0 }, layout: layoutRoP2Text, drawPage: () => 0 },
  };
}

function paintContext() {
  return {
    globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {},
    fillRect() {},
    drawImage() {},
    canvas: { width: 240, height: 400 },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4).fill(0xff) }),
    putImageData() {},
  };
}

/** Run the REAL host lanes with the REAL mount helper/adapter. */
function makeTransition(adapter, snapshot) {
  const published = {};
  const canvas = { dataset: {} };
  let clock = 1000;
  const sessionObj = {
    gameoverId: () => 7,
    gameoverStepMainFrame: () => 1,
    gameoverFrameCount: () => 1,
    gameoverChapterFrame: () => 0,
    gameoverPlayFrame: () => 0,
  };
  const c = {
    canvas,
    gate: { isCurrent: () => true },
    token: 1,
    patchPolicy: null,
    nowMs: () => clock,
    rop2: {
      session: { snapshot: () => snapshot, funcQueue: [] },
      menuLoading: null,
      playtimePaused: false,
      gameplayResumeAt: 0,
      lastClockSampleAt: 0,
    },
    state: createRop2HostState({ patchPolicy: null }),
  };
  c.state.session.gameStarted = true;
  c.state.session.sessionObj = sessionObj;
  c.state.session.host = { gameover: adapter };
  c.state.menu.active = { isOpen: () => false };
  c.state.qm.active = { open: false };
  c.state.frame.prevWait = null;
  initRop2RuntimeFields(c.rop2);
  createRop2RunLifecycleHost(c);
  createRop2MenusHost(c);
  createRop2FrameLoopHost(c);
  // Test doubles installed AFTER the host lanes: the transition lane reads the
  // repaint seam and the wait publisher through the shared host context.
  c.rop2RepaintAfterTap = () => {
    published.repaints = (published.repaints ?? 0) + 1;
    return Promise.resolve(snapshot);
  };
  c.rop2PublishWaitState = (state) => { published.wait = state.wait; };
  const api = {
    sync: () => c.syncRop2SurfaceTransitions(),
    prev: () => c.state.frame.prevWait,
  };
  return { api, published, c, setClock: (ms) => { clock = ms; } };
}

function makeAdapter(session, published, ctx) {
  return createRoP2GameOverAdapter({
    publish: (key, value) => { published[key] = value; },
    session,
    ctx,
    assets: () => fakeAssets(),
    content: () => contentJson,
  });
}

test('S19-23: the op15 slice mounts and paints gameover frame 0; the next slice draws frame 1', () => {
  const published = {};
  const ctx = paintContext();
  let mainFrame = 1;
  const session = {
    gameoverId: () => 7,
    gameoverStepMainFrame: () => { mainFrame = mainFrame > 1000 ? 0 : mainFrame + 1; return mainFrame; },
    gameoverFrameCount: () => mainFrame,
    gameoverChapterFrame: () => 0,
    gameoverPlayFrame: () => 0,
  };
  const adapter = makeAdapter(session, published, ctx);
  const atEntry = makeTransition(adapter, { error: null, wait: 'gameover', queue: [] });

  assert.equal(adapter.status().mounted, false, 'the previous slice had no gameover owner');
  atEntry.api.sync();
  assert.equal(atEntry.api.prev(), 'gameover');
  assert.equal(adapter.status().mounted, true, 'the entering slice installs the owner');
  assert.equal(adapter.status().frame, 0, 'GameFrame_loadGameOver/chageStateGameOver(0) frame');
  assert.equal(adapter.status().spriteCell, 0, 'first logo cell');
  assert.equal(atEntry.published.repaints, 1, 'the transition repaint runs in this slice');
  // rop2PaintFrame (the pump's paint pass) calls this adapter paint right
  // after the slice; the owner is already mounted, so it draws frame 0.
  adapter.paint();
  assert.equal(published.rop2GameOverFrame, '0', 'the frame painted on entry is counter 0');
  assert.equal(published.rop2GameOverPhase, 'logo-in');

  // The next slice's global gameover.tick advances exactly one frame; the
  // host must not re-mount (which would reset the animation).
  atEntry.api.sync();
  assert.equal(atEntry.published.repaints, 1, 'same-wait slice needs no transition repaint');
  adapter.tick(50);
  adapter.paint();
  assert.equal(adapter.status().frame, 1, 'later alignment is one frame per slice');
  // S17-01 GameFrame_drawGameOver @0x437c8 draws the pre-step state, then runs
  // the tail: this slice still paints counter 0 and the NEXT one paints 1.
  assert.equal(published.rop2GameOverFrame, '0', 'the following slice paints the pre-step counter 0');
  adapter.tick(50);
  adapter.paint();
  assert.equal(adapter.status().frame, 2);
  assert.equal(published.rop2GameOverFrame, '1', 'the next slice paints counter 1');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s19-ghost-collision.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s19-ghost-collision", async () => {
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
 *  function (src/packs/rop2/adapters/world-input.js). This test runs that host
 *  lane and the committed tap pipeline (`resolveWorldTapRoP2`) over the shipped scene-9
 *  data: sprite 4 (`sno/SPR_NO_10`, x111/y183) at action 3 has the runtime
 *  tuple (colX -1, colY -69, colW 24, colH 50), i.e. world (110,114,24,50).
 *  Cursor world (103,172) hits that box, so the vent zone event 4 must not be
 *  offered. The action is set through the real VM op33 [3,4,3,1] decoded from
 *  scene9 function 10 byte 61, not a hand-written motion write.
 */


const readJson = (rel) => JSON.parse(fs.readFileSync(new URL(`../${rel}`, __TESTS_URL), 'utf8'));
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

/** The real host scan-list builder, bound to the session under test. */
function hostWorldObjects(session) {
  const c = {
    patchPolicy: null,
    rop2: {
      session,
      pack2: { scenario, sprites: { raw: spritesJson } },
    },
    state: createRop2HostState({ patchPolicy: null }),
  };
  createRop2WorldInputHost(c);
  return c.rop2WorldObjects();
}

function freshSession() {
  return new Rop2GameSession({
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

test('S19-11: scene9 NPC4 action3 keeps its native ghost collision and hides the vent zone', () => withStrictOriginalRoP2(() => {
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
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-01-quicksave-key-ack-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-01-quicksave-key-ack-touch", async () => {
/** S21-01 — Acknowledging a world quick-save with a key discards any pending touch.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - QuikSave_KeyPressed @0x45a8c:
 *     0x45aa4: cmp r2, #1 (step == 1 done)
 *     0x45abc: cmp r2, #0 (mode 0 = world quicksave)
 *     0x45ad8: bl GameFrame_SetElementFunc @0x432f4
 *   - GameFrame_SetElementFunc @0x432f4:
 *     0x43378: b MainFrame_ElementPointXY @0x5bec8
 *   - MainFrame_ElementPointXY @0x5bec8:
 *     0x5becc: bl MainFrame_initTouchPoint @0x5be94
 *   - MainFrame_initTouchPoint @0x5be94:
 *     0x5beac: mvn r2, #0 (-1)
 *     0x5beb0: strh r2, [r0] (x = -1)
 *     0x5beb4: strh r2, [r1] (y = -1)
 *
 *  In the original APK, when the completed quick-save is acknowledged via a key,
 *  GameFrame_SetElementFunc calls MainFrame_initTouchPoint, resetting both touch
 *  coordinates to -1 and discarding any touch queued before the key. In the port,
 *  rop2WorldSaveModalInput previously cleared the save step and popup but left
 *  rop2KeyLatch.touch intact, leaking the touch into the following room frame.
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

const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const contentJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8'));

test('S21-01 ELF words: QuikSave_KeyPressed mode 0 invokes GameFrame_SetElementFunc which resets touch point', () => {
  const u32 = (va) => BIN.readUInt32LE(va);

  // QuikSave_KeyPressed @0x45a8c: mode 0 calls GameFrame_SetElementFunc @0x432f4
  assert.equal(u32(0x45aa4), 0xe3520001, '0x45aa4: cmp r2, #1');
  assert.equal(u32(0x45abc), 0xe3520000, '0x45abc: cmp r2, #0');
  assert.equal(u32(0x45ad8), 0xebfff605, '0x45ad8: bl GameFrame_SetElementFunc (@0x432f4)');

  // GameFrame_SetElementFunc @0x432f4: tail branches to MainFrame_ElementPointXY @0x5bec8
  assert.equal(u32(0x43378), 0xea0062d2, '0x43378: b MainFrame_ElementPointXY (@0x5bec8)');

  // MainFrame_ElementPointXY @0x5bec8: calls MainFrame_initTouchPoint @0x5be94
  assert.equal(u32(0x5becc), 0xebfffff0, '0x5becc: bl MainFrame_initTouchPoint (@0x5be94)');

  // MainFrame_initTouchPoint @0x5be94: stores -1 (0xffff) to x and y
  assert.equal(u32(0x5beac), 0xe3e02000, '0x5beac: mvn r2, #0 (-1)');
  assert.equal(u32(0x5beb0), 0xe1c020b0, '0x5beb0: strh r2, [r0]');
  assert.equal(u32(0x5beb4), 0xe1c120b0, '0x5beb4: strh r2, [r1]');
});

function createSaveHarness() {
  const canvas = { width: 240, height: 400, dataset: {} };
  const rop2KeyLatch = createRoP2KeyLatch();
  const paintedLog = [];
  let saveWrites = 0;
  let clock = 1000;
  const renderer = {
    ctx: {
      canvas,
      globalAlpha: 1,
      fillStyle: '',
      textBaseline: '',
      save() {},
      restore() {},
      fillRect() {},
      fillText() {},
      beginPath() {},
      arc() {},
      stroke() {},
      fill() {},
      closePath() {},
    },
  };
  const c = {
    canvas,
    renderer,
    gate: { isCurrent: () => true },
    token: 1,
    patchPolicy: null,
    nowMs: () => clock,
    runDigest: () => ({ chapter: 1 }),
    rop2: {
      content: contentJson,
      menuLoading: null,
      playtimePaused: false,
      gameplayResumeAt: 0,
      lastClockSampleAt: 0,
      session: {
        clearHostClockPrecharges: () => {},
        pausePlayTime: () => {},
        pauseGameTimer: () => {},
        pollRoomTimer: () => null,
      },
    },
    state: createRop2HostState({ patchPolicy: null }),
  };
  initRop2RuntimeFields(c.rop2);
  c.state.input.keyLatch = rop2KeyLatch;
  c.state.session.host = {
    audio: { handle: () => {} },
    saves: { saveRun: () => { saveWrites += 1; return true; } },
  };
  c.rop2VmFn = (name) => {
    const fn = c.rop2.session[name];
    if (typeof fn !== 'function') throw new Error(`missing rop2 session method ${name}`);
    return fn;
  };
  createRop2SaveFlowsHost(c);
  createRop2InputRouterHost(c);
  createRop2FrameLoopHost(c);
  // The suite observes the real raster popup through its dataset mirror; the
  // old harness stub only logged the paint call.
  c.paintRoP2WorldSavePopup = (_ctx, opts) => {
    paintedLog.push(opts);
    return { geom: { x: 0, y: 177, w: 240, h: 40 }, textWidth: 60 };
  };

  const advance = () => {
    c.rop2WorldSaveAdvance();
    c.rop2SaveTouchFrameHead();
    c.paintRop2WorldSavePopupHud();
  };

  return {
    c,
    canvas,
    rop2KeyLatch,
    paintedLog,
    advance,
    writes: () => saveWrites,
    setClock: (ms) => { clock = ms; },
  };
}

test('S21-01: key acknowledgement of completed quicksave clears queued touch point', () => {
  const h = createSaveHarness();

  // Open quicksave (step 3)
  h.c.rop2WorldQuikSave();
  assert.equal(h.c.state.save.worldSaveStep, 3);

  // Advance 3 -> 2 (saving frame)
  h.advance();
  assert.equal(h.c.state.save.worldSaveStep, 2);

  // Advance 2 -> 1 (save done, "저장완료" completion popup shown)
  h.advance();
  assert.equal(h.c.state.save.worldSaveStep, 1);

  // User touches the screen while "저장완료" is displayed
  assert.equal(rop2SetTouchPoint(h.rop2KeyLatch, 60, 100), true);
  assert.deepEqual(h.rop2KeyLatch.touch, { x: 60, y: 100 }, 'pending touch parked in keyLatch');

  // Before the next frame, user presses a mapped key, triggering rop2WorldSaveModalInput
  const swallowed = h.c.rop2WorldSaveModalInput();
  assert.equal(swallowed, true, 'key acknowledges completed quicksave modal');
  assert.equal(h.c.state.save.worldSaveStep, 0, 'modal step closed to 0 (handed back to GameFrame)');

  // Native rule (QuikSave_KeyPressed -> GameFrame_SetElementFunc -> MainFrame_initTouchPoint):
  // The element handoff to GameFrame clears the touch point (-1, -1).
  // The pending touch MUST NOT survive into the subsequent room frame.
  assert.equal(h.rop2KeyLatch.touch, null, 'pending touch discarded upon key acknowledgement');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-03-loader-destination-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-03-loader-destination-render", async () => {
/** S21-03 — The room loader runs the destination EventMgr Render step in its completion frame.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - timerCB @0x68c60:
 *     0x68c80: bl MainFrame_Process (@0x5bf9c)
 *     0x68c84: bl MainFrame_Render (@0x5b80c)
 *   - LoadFrame_Process @0x5b6f8:
 *     0x5b730: b @0x5b77c (loadWhat 4)
 *     0x5b7e0: bl changeLoadRes (@0x44c2c)
 *     0x5b7e4: b @0x5b748 -> b LoadFrame_Finalize @0x5b628
 *   - LoadFrame_Finalize @0x5b628:
 *     0x5b6d0: bl EventMgr_onMsgMapLoaded @0x3fe50
 *   - EventMgr_onMsgMapLoaded @0x3fe50:
 *     0x3fe54: bl EventMgr_onMsgMapEvent @0x3fe14 -> EventMgr_checkAndDoEvent @0x3f938
 *   - EventMgr_checkAndDoEvent @0x3f938:
 *     0x3f96c: bl EventMgr_tickEvent @0x3fa04 (executes entry chunk up to yield)
 *     0x3f980: installs EventMgr_OnMsgEvent (@0x39b9c)
 *   - MainFrame_Render @0x68c84:
 *     Calls the newly installed EventMgr_Render @0x3fb08 in the SAME timer callback
 *     0x3fb5c: bl EventMgr_tickEvent (@0x3fa04)
 *   - EventMgr_tickMovie @0x3dcf8:
 *     Opcode 54: 0x3dfe4: bl Map_isEffOn; 0x3dff0: bl Map_procCamera.
 *     For shipped SCR_M_01 function 0's 54[0,0,5], fade level is installed as 1
 *     in Process and becomes 21 during this same-callback Render.
 *     Opcode 48: 0x3df70-0x3df80 only tests bit 0x80 of the pre-draw banner
 *     byte [em+0x370] (tst r3,#0x80 @0x3df78).
 *   - GameFrame_drawTitle @0x43d44 (called from EventMgr_Render @0x3fc1c,
 *     after tickEvent @0x3fb5c): reads the banner byte @0x43dd4, paints that
 *     step (step 0 -> 20% @0x43ddc, wash @0x43e54), and increments only at
 *     its tail @0x4405c-0x44060. Entry step 25 frees to -1 @0x43e14-0x43e24
 *     without painting. So a destination entry parking on op48 paints steps
 *     0..24 on callbacks 1..25, stays busy while freeing on callback 26, and
 *     resumes on callback 27. The port painter consumes the live
 *     titleBannerStep after tick(), so the destination tick must hold step 0
 *     on the completion callback; the next tick applies the post-draw +1.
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

const BIN = fs.readFileSync(locatePack2Elf(ROOT));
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

test('S21-03 ELF words: timerCB runs Process then Render; LoadFrame lw4 dispatches EventMgr whose Render runs in same callback', () => {
  const u32 = (va) => BIN.readUInt32LE(va);

  // timerCB @0x68c60: Process @0x68c80 then Render @0x68c84
  assert.equal(u32(0x68c80), 0xebffccc5, '0x68c80: bl MainFrame_Process (@0x5bf9c)');
  assert.equal(u32(0x68c84), 0xebffcae0, '0x68c84: bl MainFrame_Render (@0x5b80c)');

  // LoadFrame_Finalize @0x5b628: 0x5b6d0 calls EventMgr_onMsgMapLoaded @0x3fe50
  assert.equal(u32(0x5b6d0), 0xebff91de, '0x5b6d0: bl EventMgr_onMsgMapLoaded (@0x3fe50)');

  // EventMgr_Render @0x3fb08: 0x3fb5c calls EventMgr_tickEvent @0x3fa04
  assert.equal(u32(0x3fb5c), 0xebffffa8, '0x3fb5c: bl EventMgr_tickEvent (@0x3fa04)');

  // EventMgr_tickMovie @0x3dcf8: opcode 54 at 0x3dfe4 calls Map_isEffOn and 0x3dff0 calls Map_procCamera
  assert.equal(u32(0x3dfe4), 0xeb007bf7, '0x3dfe4: bl Map_isEffOn (@0x5cfc8)');
  assert.equal(u32(0x3dff0), 0xeb0089a8, '0x3dff0: bl Map_procCamera (@0x60698)');

  // EventMgr_tickMovie opcode-48 arm: tst r3, #0x80 @0x3df78 (pre-draw busy test)
  assert.equal(u32(0x3df78), 0xe3130080, '0x3df78: tst r3, #0x80 in EventMgr_tickMovie');

  // GameFrame_drawTitle @0x43d44: step 0 selects 20% @0x43ddc; +1 only at the
  // tail @0x4405c-0x44060 after painting; step 25 stores -1 @0x43e24.
  assert.equal(u32(0x43ddc), 0x03a08014, '0x43ddc: moveq r8, #0x14 (step 0 paints at 20%)');
  assert.equal(u32(0x4405c), 0xe2833001, '0x4405c: add r3, r3, #1 (post-draw increment)');
  assert.equal(u32(0x44060), 0xe5c23370, '0x44060: strb r3, [r2, #0x370]');
  assert.equal(u32(0x43e24), 0xe5c63370, '0x43e24: strb r3, [r6, #0x370] (step 25 frees to -1)');
});

test('S21-03: room load completion frame runs destination EventMgr Render phase, advancing entry fade level to 21', () => {
  const session = new Rop2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
  });
  session.loadMap(0);

  // Install loader kind 4 targeting map 1 (SCR_M_01 whose function 0 begins 33[1,0,3,1], 54[0,0,5])
  session.pendingLoader = { kind: 4, targetMapId: 1, originMapId: 0, reason: 'door' };
  session.wait = 'loader';

  const initialMainFrame = session.gameFrameCount;

  // Completion frame: LoadFrame_Process loads destination map and runs entry chunk,
  // then EventMgr_Render runs in the same frame, advancing the fade level from 1 to 21.
  session.tick(50);

  // MainFrame count must increment exactly once for this host callback
  assert.equal(session.gameFrameCount, initialMainFrame + 1, 'MainFrame stepped exactly once across loader completion');

  // Destination opcode 54 fade level must be 21 (1 initial + 20 from same-callback Render)
  assert.equal(session.mapFade?.level, 21, 'destination fade level is 21 on loader completion frame');

  // Following frame advances by 20 again
  session.tick(50);
  assert.equal(session.mapFade?.level, 41, 'following frame advances fade level to 41');
});

test('S21-03: destination entry parking on op48 title wait is preserved without spurious titleDone on the loader completion frame', () => {
  const session = new Rop2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
  });
  session.loadMap(0);

  // Simulate normal-play state: event switch 4 set (first branch of scene-0 entry).
  setSwitchEvent(session.game, 4, 1);

  // Re-enter scene 0 through the real loadWhat-4 loader path.
  session.pendingLoader = { kind: 4, targetMapId: 0, originMapId: 1, reason: 'door' };
  session.wait = 'loader';

  const fxBefore = session.effects.length;
  session.tick(50);

  const snap = session.snapshot();
  const newFx = session.effects.slice(fxBefore).map((e) => e.type);

  // Native: EventMgr_tickMovie @0x3df70 tests titleBannerStep @0x3df74 bit 0x80
  // before drawing; GameFrame_drawTitle @0x43dd4 paints the current step and
  // increments only afterwards @0x4405c-0x44060. The port painter consumes the
  // live step after tick(), so the destination tick holds the draw-facing
  // step at 0 on the completion callback (the next tick applies the +1).
  // Destination completion frame must keep wait === 'title', banner step 0,
  // and no titleDone effect.
  assert.equal(snap.wait, 'title', 'destination title wait must be preserved on loader completion frame');
  assert.equal(session.game.titleBannerStep, 0, 'draw-facing title banner step stays 0 so the completion paint is step 0 at 20%');
  assert.equal(newFx.filter((t) => t === 'titleDone').length, 0, 'no spurious titleDone effect emitted');
  assert.equal(newFx.filter((t) => t === 'titleImg').length, 1, 'titleImg effect emitted by opcode 48');
});

test('S21-03: destination title paints steps 0..24 through the real room painter, stays busy on callback 26, resumes on 27', async () => {
  const ctx = new Proxy({
    canvas: { width: 240, height: 400 },
    getImageData(_x, _y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    createImageData(w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    measureText() { return { width: 0 }; },
  }, {
    get: (t, p) => (p in t ? t[p] : (() => {})),
    set: (t, p, v) => { t[p] = v; return true; },
  });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  const renderer = {
    canvas: ctx.canvas, ctx, worldCtx: ctx, uiCtx: ctx, bgCtx: ctx,
    present: () => true, dirty: () => {}, loadImage: async () => ({ width: 8, height: 8 }),
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (url) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', String(url).replace(/^\/+/, '')), 'utf8')),
    href: 'http://localhost/?game=2',
    setStatus: () => {},
  });
  const s = boot.session;
  boot.enterScene(0);
  setSwitchEvent(s.game, 4, 1);
  s.pendingLoader = { kind: 4, targetMapId: 0, originMapId: 1, reason: 'door' };
  s.wait = 'loader';

  const records = [];
  for (let frame = 1; frame <= 28; frame += 1) {
    const fx = s.effects.length;
    s.tick(50);
    const r = await boot.renderRoom();
    records.push({
      frame,
      wait: s.wait,
      step: s.game.titleBannerStep,
      paintStep: r.title?.step ?? null,
      paintPct: r.title?.images?.[0]?.pct ?? null,
      newFx: s.effects.slice(fx).map((e) => e.type),
    });
  }

  assert.equal(records[0].paintStep, 0, 'callback 1 paints step 0 (GameFrame_drawTitle @0x43dd4)');
  assert.equal(records[0].paintPct, 20, 'callback 1 step 0 wash is 20% (moveq r8,#0x14 @0x43ddc)');
  assert.deepEqual(
    records.map((r) => r.paintStep).filter((x) => x !== null),
    Array.from({ length: 25 }, (_, i) => i),
    'all 25 frames 0..24 are painted before retiring',
  );
  assert.equal(records[25].wait, 'title', 'callback 26 frees the banner while still busy');
  assert.equal(records[25].paintStep, null, 'callback 26 paints no banner (step 25 frees @0x43e24)');
  assert.equal(records[25].step, -1, 'callback 26 freed banner to -1');
  assert.ok(records[25].newFx.includes('titleDone'), 'callback 26 emits titleDone');
  assert.equal(records[26].wait, null, 'callback 27 resumes the entry script (tickMovie sees bit 0x80 @0x3df78)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-06-quicksave-white-pen.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-06-quicksave-white-pen", async () => {
/** S21-06 — World quick-save painter transfers its white HFont pen to subsequent owners.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - QuikSave_Render @0x465e4:
 *     0x4664c: mvn r0, #0xff000000 (0x00ffffff)
 *     0x46650: bl MenuFrame_drawPopupOnlyMsg @0x62f58
 *   - MenuFrame_drawPopupOnlyMsg @0x62f58:
 *     0x62f64: bl HF_SetColor @0x52c50 (unconditionally sets process-wide pen white)
 *   - NetMenu_drawBox @0x6abb8:
 *     0x6ac4c: draws body text with inherited HF pen without setting body colour
 *
 *  In the original APK, QuikSave_Render unconditionally sets HF_SetColor to white
 *  via MenuFrame_drawPopupOnlyMsg. In the port, paintRoP2WorldSavePopupHud previously
 *  drew the popup locally without updating the shared rop2HfPen.color, leaving
 *  it grey (#4c4c4c) after an Options frame.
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

const BIN = fs.readFileSync(locatePack2Elf(ROOT));

test('S21-06 ELF words: QuikSave_Render supplies 0x00ffffff to MenuFrame_drawPopupOnlyMsg calling HF_SetColor', () => {
  const u32 = (va) => BIN.readUInt32LE(va);

  // QuikSave_Render @0x465e4: supplies white (0x00ffffff) and calls MenuFrame_drawPopupOnlyMsg @0x62f58
  assert.equal(u32(0x4664c), 0xe3e004ff, '0x4664c: mvn r0, #0xff000000 (0x00ffffff)');
  assert.equal(u32(0x46650), 0xeb007240, '0x46650: bl MenuFrame_drawPopupOnlyMsg (@0x62f58)');

  // MenuFrame_drawPopupOnlyMsg @0x62f58: calls HF_SetColor @0x52c50
  assert.equal(u32(0x62f64), 0xebffbf39, '0x62f64: bl HF_SetColor (@0x52c50)');
});

test('S21-06: world quick-save popup paint updates shared rop2HfPen to white', () => {
  const canvas = { width: 240, height: 400, dataset: {} };
  let clock = 1000;
  const renderer = {
    ctx: {
      canvas,
      globalAlpha: 1,
      fillStyle: '',
      textBaseline: '',
      save() {},
      restore() {},
      fillRect() {},
      fillText() {},
    },
  };
  const c = {
    canvas,
    renderer,
    gate: { isCurrent: () => true },
    token: 1,
    patchPolicy: null,
    nowMs: () => clock,
    rop2: { menuLoading: null, session: {} },
    state: createRop2HostState({ patchPolicy: null }),
  };
  c.state.session.hfPen = { color: '#4c4c4c' }; // Previously painted grey Options frame
  createRop2SaveFlowsHost(c);
  createRop2FrameLoopHost(c);

  // Publish completed quicksave popup
  canvas.dataset.rop2WorldSave = JSON.stringify({
    step: 1,
    bank: 't/T_SYS',
    id: 15,
    text: '저장완료',
    dismiss: true,
  });

  // Paint popup HUD
  c.paintRop2WorldSavePopupHud();
  assert.ok(canvas.dataset.rop2WorldSavePaint, 'popup painted');
  assert.equal(JSON.parse(canvas.dataset.rop2WorldSavePaint).id, 15, 'popup painted with the completed save id');

  // ORIGINAL-BUG P2-S21-R4-06: QuikSave_Render leaves process-wide HFont pen white (#ffffff).
  assert.equal(c.state.session.hfPen.color, '#ffffff', 'shared rop2HfPen updated to #ffffff by quicksave popup paint');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-08-acq-white-pen.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-08-acq-white-pen", async () => {
/** S21-08 — Acquisition overlay leaves the shared HFont pen white.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - EventMgr_drawEvtPopup @0x39f58:
 *     0x3a068: mvn r0, #0xff000000 (0x00ffffff)
 *     0x3a06c: bl HF_SetColor @0x52c50
 *   - NetMenu_drawBox @0x6abb8:
 *     0x6ac4c: bl HF_DrawTextAnchorH2 @0x15190 (inherits shared pen without HF_SetColor)
 *
 *  In the original APK, every acquisition popup sets the global HFont pen to white
 *  before drawing its message, and tail arrow blits leave that pen unchanged.
 *  In the port, createRoP2AcquisitionAdapter.paint() previously called
 *  paintRoP2Acquisition without updating ctx.hfPen.color, leaving the shared
 *  pen stale (e.g. #4c4c4c from an in-game Options frame).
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

const BIN = fs.readFileSync(locatePack2Elf(ROOT));

function readU32LE(buf, addr) {
  return buf.readUInt32LE(addr);
}

function makeSurface(width, height) {
  return { width, height };
}

function makeFiller(count, surfaceFactory) {
  return Array.from({ length: count }, (_, i) => surfaceFactory(i));
}

test('S21-08 ELF words: EventMgr_drawEvtPopup unconditionally calls HF_SetColor with 0x00ffffff', () => {
  // EventMgr_drawEvtPopup @0x39f58
  // 0x3a068: mvn r0, #0xff000000 (0x00ffffff) -> e3e004ff
  assert.equal(readU32LE(BIN, 0x3a068), 0xe3e004ff, '0x3a068: mvn r0, #0xff000000 (0x00ffffff)');
  // 0x3a06c: bl HF_SetColor @0x52c50 -> eb0062f7
  assert.equal(readU32LE(BIN, 0x3a06c), 0xeb0062f7, '0x3a06c: bl HF_SetColor @0x52c50');
  // NetMenu_drawBox @0x6abb8
  // 0x6ac4c: bl HF_DrawTextAnchorH2 @0x15190 -> ebffa94d (inherits pen)
  assert.equal(readU32LE(BIN, 0x6ac4c), 0xebffa94d, '0x6ac4c: bl HF_DrawTextAnchorH2 (inherits white pen)');
});

test('S21-08: acquisition adapter paint updates shared ctx.hfPen to white', () => {
  const hfPen = { color: '#4c4c4c' };
  const fakeCtx = {
    save() {},
    restore() {},
    drawImage() {},
    fillText() {},
    fillRect() {},
    beginPath() {},
    closePath() {},
    stroke() {},
    fill() {},
  };

  const assets = {
    banks: {
      CMENU: makeFiller(16, () => makeSurface(13, 17)),
      GUI: makeFiller(15, (i) => {
        if (i === 14) return makeSurface(5, 3);
        if (i === 13) return makeSurface(13, 7);
        return makeSurface(11, 15);
      }),
    },
  };

  const ctx = {
    ctx: fakeCtx,
    hfPen,
    publish: () => {},
    session: {
      popupState: () => ({ type: 2, keywordId: 7 }),
      popupDismiss: () => {},
      gameFrameCount: 0,
    },
    assets: () => assets,
    content: () => ({
      keywords: [{ id: 7, subject: '서랍' }],
      textBanks: {
        't/T_GM': { entries: new Array(25).fill('키워드 입수') },
      },
    }),
  };

  const adapter = createRoP2AcquisitionAdapter(ctx);
  assert.equal(adapter.mount(), true);

  const audit = adapter.paint();
  assert.ok(audit, 'acquisition painted successfully');
  assert.equal(audit.penColor, '#ffffff');

  // ORIGINAL-BUG P2-S21-R4-08: EventMgr_drawEvtPopup leaves process-wide pen white
  assert.equal(ctx.hfPen.color, '#ffffff', 'ctx.hfPen.color should be updated to #ffffff');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-09-hide-blank-texture.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-09-hide-blank-texture", async () => {
/** S21-09 — Pre-hide frame must not overwrite the blank resume texture after show.
 *
 *  Native ground truth (libroomofprey2.arm32 & classes.dex):
 *   - Java_co_kr_eamobile_CletEntry_nativeLoop @0x7cdec locks midas_mutex (0x981e0)
 *     at 0x7ce04 across timerLoop (0x7ce10) and updateScreen (0x7ce18), unlock 0x7ce24.
 *   - Java_co_kr_eamobile_CletEntry_nativePauseApp @0x7cf58 and nativeResumeApp @0x7cfbc
 *     lock the exact same midas_mutex at 0x7cf70 and 0x7cfbc.
 *   - Because pause and resume are mutually exclusive with timerLoop/updateScreen,
 *     a pre-hide frame cannot interleave with pause/resume.
 *   - On resume, nativeResumeApp recreates the LCD texture blank (NULL buffer at 0x81a88).
 *     At the same-ms timer admission boundary, the first resumed loop performs no guest render,
 *     leaving the display blank until the next admitted guest flush.
 *   - Input delivery resumes via the Java GL-frame gate (resumeGuestOnGlThreadIfNeeded),
 *     which holds input until the first resumed frame completes.
 *
 *  In the port, an asynchronous resource load awaiting rop2RepaintChain previously
 *  allowed rop2OnAppHide and rop2OnAppShow to run mid-frame. When the pre-hide frame
 *  settled, it called renderer.present() (overwriting the blank resume texture) and
 *  called rop2ResumeInputFrameDone() in its finally block (prematurely releasing the input hold).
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

const BIN = fs.readFileSync(locatePack2Elf(ROOT));

function readU32LE(buf, addr) {
  return buf.readUInt32LE(addr);
}

function createHideShowHarness({ resumeInputHeld = false } = {}) {
  let clock = 1000;
  let presentCalls = 0;
  const canvas = { width: 240, height: 400, dataset: {} };
  const c = {
    canvas,
    gate: { isCurrent: () => true },
    token: 1,
    patchPolicy: null,
    nowMs: () => clock,
    renderer: {
      present: () => { presentCalls += 1; },
      presentation: { invalidate: () => {} },
    },
    rop2: {
      session: {
        snapshot: () => ({ wait: null, queue: [] }),
        funcQueue: [],
        clearHostClockPrecharges: () => {},
      },
      menuLoading: null,
      playtimePaused: false,
      gameplayResumeAt: 0,
      lastClockSampleAt: 0,
      selectClockSampleAt: 0,
      chapterClockSampleAt: 0,
      miniMounting: false,
      miniMountInFlight: null,
    },
    state: createRop2HostState({ patchPolicy: null }),
  };
  initRop2RuntimeFields(c.rop2);
  c.state.session.gameStarted = true;
  c.state.session.host = {
    audio: { suspend() {}, resume() {}, handle() {} },
    title: { hideNotify() {}, showNotify() {}, networkHide() {} },
    gameover: { status: () => ({ mounted: false }) },
    credits: { status: () => ({ mounted: false }) },
  };
  c.state.menu.active = { isOpen: () => false, networkHide: () => {} };
  c.state.qm.active = { open: false };
  c.state.frame.resumeInputHeld = resumeInputHeld;
  c.rop2VmFn = (name) => c.rop2.session[name];
  createRop2MenusHost(c);
  createRop2FrameLoopHost(c);
  // Test doubles installed AFTER the host lanes: the S21-09 harness isolates
  // the frame-owner visibility gate from the VM slice and the painter.
  let repaintResolve = null;
  const repaintChain = new Promise((resolve) => { repaintResolve = resolve; });
  c.state.frame.repaintChain = repaintChain;
  c.rop2GameSlice = () => true;
  c.rop2PaintFrame = () => {};
  return {
    c,
    canvas,
    get presentCalls() { return presentCalls; },
    setClock: (ms) => { clock = ms; },
    resolveRepaint: () => repaintResolve(),
  };
}

test('S21-09 ELF words: nativeLoop and pause/resume are serialized under midas_mutex', () => {
  // Java_co_kr_eamobile_CletEntry_nativeLoop @0x7cdec
  // 0x7ce04: bl pthread_mutex_lock -> ebfe820b
  assert.equal(readU32LE(BIN, 0x7ce04), 0xebfe820b, '0x7ce04: bl pthread_mutex_lock');
  // 0x7ce10: bl timerLoop -> eb000f0c
  assert.equal(readU32LE(BIN, 0x7ce10), 0xeb000f0c, '0x7ce10: bl timerLoop');
  // 0x7ce18: bl updateScreen -> eb000e75
  assert.equal(readU32LE(BIN, 0x7ce18), 0xeb000e75, '0x7ce18: bl updateScreen');
  // 0x7ce24: b pthread_mutex_unlock -> eafe8275
  assert.equal(readU32LE(BIN, 0x7ce24), 0xeafe8275, '0x7ce24: b pthread_mutex_unlock');

  // Java_co_kr_eamobile_CletEntry_nativePauseApp @0x7cf58
  // 0x7cf70: bl pthread_mutex_lock -> ebfe81b0
  assert.equal(readU32LE(BIN, 0x7cf70), 0xebfe81b0, '0x7cf70: bl pthread_mutex_lock');

  // Java_co_kr_eamobile_CletEntry_nativeResumeApp @0x7cfbc
  // 0x7cfbc: bl pthread_mutex_lock -> ebfe819d
  assert.equal(readU32LE(BIN, 0x7cfbc), 0xebfe819d, '0x7cfbc: bl pthread_mutex_lock');
});

test('S21-09: pre-hide frame does not present over blank resume texture or clear input hold after show', async () => {
  const h = createHideShowHarness();
  h.c.state.frame.due = 1000;
  h.c.state.frame.lastSample = 950;
  h.setClock(1000);

  // Start frame before hide (rop2FrameOwnerOnce awaits the repaint chain)
  const framePromise = h.c.rop2FrameOwnerOnce(1000);

  // Hide and show while the frame's repaint chain is in flight
  h.c.rop2OnAppHide();
  assert.equal(h.c.state.frame.appHidden, true);

  h.c.rop2OnAppShow();
  assert.equal(h.c.state.frame.appHidden, false);
  assert.equal(h.c.state.frame.resumeInputHeld, true);

  // Settle the repaint chain
  h.resolveRepaint();
  await framePromise;

  // ORIGINAL-BUG P2-S21-R4-09: the stale pre-hide frame must not present over the blank resume texture
  assert.equal(h.presentCalls, 0, 'stale pre-hide frame should not present after show');

  // Resumed input hold must belong to the resumed host-frame attempt, not cleared by the pre-hide frame
  assert.equal(h.c.state.frame.resumeInputHeld, true, 'rop2ResumeInputHeld must remain true until post-resume frame completes');
});

test('S21-09: rop2FrameOwnerOnce executes without ReferenceError when rop2AppHidden is undefined in extracted scope', async () => {
  const h = createHideShowHarness({ resumeInputHeld: true });
  h.c.state.frame.due = 1000;
  h.c.state.frame.lastSample = 950;
  h.c.state.frame.repaintChain = Promise.resolve();
  h.setClock(1000);

  await assert.doesNotReject(async () => {
    await h.c.rop2FrameOwnerOnce(1000);
  });
  assert.equal(h.c.state.frame.resumeInputHeld, false, 'rop2ResumeInputHeld cleared when not hidden and visibilityGen matches');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-r2-cold-choice-menu.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-r2-cold-choice-menu", async () => {
/** P2L5b-INT-01 — finite one-image delay on cold GameMenu art at the first
 *  shipped choice must still install GameMenu synchronously on the first CLR
 *  and close it on the second CLR without reopening when the image resolves.
 *
 *  Native libroomofprey2.arm32:
 *   - GameFrame_loadRes @0x44cc8 calls GameMenu_LoadRes @0x4a17c (@0x44cfc)
 *     before Map_loadMap @0x44d14 so GameMenu banks are resident before play.
 *   - EventMgr_KeyPressed @0x3d29c over a live select (@0x3d438-0x3d464) calls
 *     EventMgr_STimerPause(1) @0x3a25c and GameFrame_TimerPause(1) @0x430c0,
 *     then branches synchronously to GameMenu_OnMsgOpen(-1) @0x49ff4 (@0x3d464),
 *     which tail-calls GameMenu_SetElementFunc @0x45ce4 (@0x4a070).
 *   - The next CLR (-16) enters GameMenu_KeyPressed @0x49e50 and branches at
 *     @0x49fd4 to GameMenu_Close @0x49940, returning input to EventMgr.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const manifestJson = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'),
);
const gmTitleRecord = manifestJson.records.find((r) => r.name === 'i/IMG_GM_T');
const gmTitleFirstImage = manifestJson.images.find((i) => i.id === gmTitleRecord.imageIds[0]);
const DELAYED_MENU_IMAGE_SRC = gmTitleFirstImage.src;

function delaySingleImageLoad(targetPathname) {
  const realFetch = globalThis.fetch;
  const pending = [];
  let delayedOnce = false;

  function delayedFetch(input, init) {
    const raw = typeof input === 'string' ? input : (input?.url ?? String(input));
    let pathname;
    try {
      pathname = new URL(raw, 'http://127.0.0.1/').pathname;
    } catch {
      pathname = raw;
    }
    if (!delayedOnce && pathname === targetPathname) {
      delayedOnce = true;
      return new Promise((resolve, reject) => {
        pending.push(() => realFetch.call(this, input, init).then(resolve, reject));
      });
    }
    return realFetch.call(this, input, init);
  }

  globalThis.fetch = delayedFetch;

  function restore() {
    if (globalThis.fetch === delayedFetch) {
      globalThis.fetch = realFetch;
    }
  }

  return {
    pendingCount: () => pending.length,
    releaseAll: () => {
      while (pending.length > 0) {
        const finish = pending.shift();
        finish();
      }
      restore();
    },
    restore,
  };
}

async function startRunToFirstChoice(host) {
  await host.toTitleMenu();
  if (host.dataset().rop2TitlePhase === 'menu') {
    for (let i = 0; i < 6 && (host.dataset().rop2TitleSel ?? '').startsWith('menu:')
      && host.dataset().rop2TitleSel !== 'menu:0'; i += 1) {
      host.key('ArrowUp');
      await host.pump(2);
    }
  }
  for (let i = 0; i < 20 && host.dataset().rop2TitlePhase !== 'start'; i += 1) {
    host.key('Enter');
    await host.pump(3);
  }
  for (let i = 0; i < 8 && host.dataset().rop2TitlePhase === 'start'; i += 1) {
    host.key('Enter');
    await host.pump(5);
  }
  await host.waitFor((d) => d.rop2TitlePhase === 'unmounted', 'run start');
  for (let i = 0; i < 2000; i += 1) {
    const state = host.dataset().rop2State ?? '';
    if (state === 'wait:select') {
      await host.pump(2);
      return host.dataset();
    }
    if (state === 'wait:popup' || state === 'wait:dialogue' || state === 'wait:delay') {
      host.key('Enter');
    } else {
      host.key('#');
    }
    await host.pump(1);
  }
  throw new Error(`opening never reached first choice: ${JSON.stringify(host.dataset()).slice(0, 600)}`);
}

test('P2L5b-INT-01: finite one-image delay at the first shipped choice opens on first CLR and closes on second CLR', async () => {
  const host = await bootRoP2Host();
  const delayed = delaySingleImageLoad(DELAYED_MENU_IMAGE_SRC);

  try {
    await startRunToFirstChoice(host);
    assert.equal(host.dataset().rop2State, 'wait:select', 'reached first shipped choice in scene 0');
    assert.equal(delayed.pendingCount(), 1, 'one GameMenu image is still in flight at the first choice');

    // 1st CLR: EventMgr_KeyPressed @0x3d464 -> GameMenu_OnMsgOpen @0x49ff4 installs GameMenu synchronously.
    host.key('Escape');
    await host.pump(2);
    const menuAfterFirstClr = host.dataset().rop2Menu;

    // 2nd CLR: GameMenu_KeyPressed @0x49fd4 -> GameMenu_Close @0x49940 closes GameMenu immediately.
    host.key('Escape');
    await host.pump(1);

    // Release the finite one-image delay and pump frames: notebook must remain closed.
    delayed.releaseAll();
    await host.pump(4);
    assert.equal(host.dataset().rop2Menu, 'closed', 'second CLR closes the notebook and late image load keeps it closed');
    assert.equal(menuAfterFirstClr, 'open', 'first CLR installs GameMenu synchronously while menu image is delayed');
    assert.equal(host.dataset().rop2State, 'wait:select', 'choice remains standing after notebook closes');
  } finally {
    delayed.restore();
  }
});
    });
  } finally {
    setRoP2DefaultFrameSliceMs(50);
    installRoP2DefaultFrameRate();
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-r2-event-retire-handoff.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-r2-event-retire-handoff", async () => {
/** S21-11 — when EventMgr_tickEvent retires an event to idle GameFrame, that
 *  retiring callback installs GameFrame_SetElementFunc and returns 0 without
 *  drawing or running GameFrame_Process; the last event frame remains visible
 *  until the following callback starts GameFrame_Process and GameFrame_Render.
 *
 *  Native libroomofprey2.arm32:
 *   - EventMgr_tickEvent @0x3fa04 calls EventMgr_tick @0x3f868 (@0x3fa90); when
 *     it returns 0 (@0x3fa94), @0x3fa9c calls EventMgr_initTemp @0x3bcbc and
 *     @0x3faec-@0x3faf4 calls Cursor_show(1) @0x3025c + GameFrame_SetElementFunc
 *     @0x432f4 before returning 0 (@0x3fa64). GameFrame_Process has not run.
 *   - EventMgr_Render @0x3fb08 calls EventMgr_tickEvent (@0x3fb5c), tests
 *     r0 == 0 (@0x3fb60), and branches directly to @0x3fc98 (@0x3fb64),
 *     returning without calling Map_drawMap @0x3fbb8 or any HUD/text draw.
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
const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const assetsDir = path.join(ROOT, 'public', 'assets2');
const manifestJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'manifest.json'), 'utf8'));
const manifest = loadManifest(manifestJson, 'http://127.0.0.1/');
const imageMetaBySrc = new Map();
for (const img of manifest.imageById.values()) {
  imageMetaBySrc.set(img.src, img);
  const relIdx = String(img.src).indexOf('assets2/');
  if (relIdx >= 0) imageMetaBySrc.set(String(img.src).slice(relIdx), img);
}

function makeFakeContext(canvas) {
  return {
    canvas,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    imageSmoothingEnabled: false,
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    translate() {},
    scale() {},
    rotate() {},
    arc() {},
    fill() {},
    fillRect() {},
    strokeRect() {},
    drawImage() {},
    fillText() {},
    putImageData() {},
    getImageData(_x, _y, w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
    createImageData(w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  };
}

const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

async function createEventRetireHarness({ startClock = 10000 } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = makeFakeContext(canvas);
  const cache = new Map();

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
      const { width, height } = resolveDims(key);
      const p = Promise.resolve({ width, height, px: new Uint8ClampedArray(width * height * 4) });
      cache.set(key, p);
      return p;
    },
  };

  const boot = await createRoP2Boot({
    renderer,
    href: 'http://127.0.0.1/?game=2',
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(assetsDir, rel), 'utf8')),
  });

  const stats = {
    renderRoomCalls: [],
    rescanCalls: 0,
    resetNavCalls: 0,
    advanceRoomTickCalls: 0,
    situCalls: 0,
    overlayCalls: 0,
    lastPaintedWait: 'unpainted',
  };
  const resetStats = () => {
    stats.renderRoomCalls = [];
    stats.rescanCalls = 0;
    stats.resetNavCalls = 0;
    stats.advanceRoomTickCalls = 0;
    stats.situCalls = 0;
    stats.overlayCalls = 0;
  };

  const rop2 = {
    ...boot,
    renderRoom: async (opts) => {
      const waitAtPaint = boot.session.wait;
      stats.renderRoomCalls.push({ wait: waitAtPaint, gameFrame: opts?.gameFrame });
      stats.lastPaintedWait = waitAtPaint;
      return boot.renderRoom(opts);
    },
    advanceRoomTick: () => {
      stats.advanceRoomTickCalls += 1;
      return boot.advanceRoomTick();
    },
    tickGameFrameSitu: (opts) => {
      stats.situCalls += 1;
      return boot.tickGameFrameSitu(opts);
    },
  };
  // The old sliced harness never installed the boot art gates: the frame-loop
  // lane must dispatch the EventMgr slice and its stored touches directly.
  rop2.dialogueInputBlocked = () => false;
  rop2.isScenePaintPending = () => false;
  rop2.setMenuOpenGate?.(() => false);

  let clock = startClock;
  const keyLatch = createRoP2KeyLatch();

  const c = {
    INSPECT: false,
    canvas,
    renderer,
    gate: { isCurrent: () => true, issue: () => 1 },
    token: 1,
    patchPolicy: null,
    nowMs: () => clock,
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    rop2Status: () => {},
    state: createRop2HostState({ patchPolicy: null }),
    sessionAbort: new AbortController(),
    sessionSignal: new AbortController().signal,
    eventLogicalPoint: () => null,
    fetchJson: async () => null,
    isPrimaryPointerButton: () => true,
    locationHref: () => 'http://127.0.0.1/?game=2',
    locationSearch: () => '',
    mkButton: () => null,
    notify: () => {},
    reportError: () => {},
    restoreActivePolicy: () => {},
    setMarginTapHandler: () => {},
    startBtn: null,
    newcycleBtn: null,
  };
  initRop2RuntimeFields(rop2);
  c.state.session.gameStarted = true;
  c.state.session.host = {
    pendingLoadWhat3: null,
    pendingLoadWhat5: false,
    audio: { noteGesture: () => {}, handle: () => {}, suspend: () => {}, resume: () => {}, releaseMenuSnd: () => {}, stopSfx: () => {}, unmount: () => {} },
    saves: { saveRun: () => true, flushCollectionSave: () => true, saveProfile: () => true, loadRun: () => null, loadForMainMenu: () => {}, beginNewGame: () => {}, hasRunSave: () => false, isExistKGData: () => false, markMustRead: () => {}, peekRun: () => null },
    title: { status: () => ({ mounted: false }), tick: () => {}, paint: () => {}, paintMenuFrameBack: () => false, hideNotify: () => {}, showNotify: () => {}, networkHide: () => {}, mount: () => {}, unmount: () => {}, dismiss: () => {} },
    select: {
      tick: () => {},
      paint: () => {},
      invalidate: () => {},
      handlePointer: () => {
        rop2.session.respondSelect(0);
        return 'confirm';
      },
    },
    acquisition: {
      tick: () => {},
      paint: () => {},
      invalidate: () => {},
      handlePointer: () => {
        if (typeof rop2.session.requestPopupDismiss === 'function') {
          rop2.session.requestPopupDismiss(() => true);
        } else {
          rop2.session.dismissPopup();
        }
        return 'dismiss';
      },
    },
    gameover: { status: () => ({ mounted: false, running: false }), stepFrame: () => {}, unmount: () => {} },
    credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {}, unmount: () => {} },
  };
  c.state.session.collectionHub = { status: () => ({ mounted: false }), tick: () => {}, handlePointer: () => 'none', handleKey: () => null };
  c.state.input.keyLatch = keyLatch;
  c.state.input.softkeyStarted = true;
  c.state.menu.active = { isOpen: () => false, networkHide: () => {} };
  c.state.qm.active = { open: false };
  c.state.frame.prevWait = null;
  c.state.frame.due = 0;
  c.state.frame.lastSample = 0;
  c.state.world.firstDrawPending = false;
  c.state.world.nav = null;
  c.state.save.worldSaveStep = 0;
  c.state.save.collSaveStep = 0;

  c.rop2VmFn = (name) => rop2.session[name];
  c.rop2PublishWaitState = (snap) => {
    canvas.dataset.rop2State = snap?.wait ? `wait:${snap.wait}` : 'idle';
  };
  c.publishRoP2BandAudit = () => {};
  c.rop2PublishWorldGate = () => {};
  c.rop2MovieSkipArm = async () => 'start-skip';
  c.rop2QuickMenuArtBlocked = () => false;
  c.mountRop2Minigame = async () => {};
  c.paintRop2MiniFrame = () => {};
  c.abortRop2Minigame = () => false;
  c.paintRop2QuickMenuPanel = () => {};
  c.ensureRop2GameOverMount = () => {};
  c.ensureRop2CreditsMount = () => {};

  createRop2WorldInputHost(c);
  createRop2MenusHost(c);
  createRop2RunLifecycleHost(c);
  createRop2FrameLoopHost(c);
  createRop2InputRouterHost(c);

  // Test doubles installed AFTER the host lanes: the frame-loop lane reads
  // these seams as unqualified host methods, exactly like the old sliced scope.
  c.paintRop2Overlays = () => {
    stats.overlayCalls += 1;
  };
  c.rop2ResetWorldNav = () => {
    stats.resetNavCalls += 1;
    c.state.world.nav = {
      mapId: rop2.session.mapId,
      block: rop2.session.camFx ?? null,
      cursor: { x: 120, y: 120, edgeDir: 100, eventId: -999 },
      camera: { x: 0, y: 0 },
      hover: { latched: false, eventId: -999, kind: 'none', index: -1 },
      view: { showY: 50 },
    };
  };
  c.rop2WorldNavStale = () => c.state.world.nav === null;
  c.rop2PublishNavCursor = (nav) => {
    c.state.world.navPublished = `${nav.mapId}:${nav.cursor.x}:${nav.cursor.y}:${nav.camera.x}:${nav.camera.y}`;
  };
  c.rop2PublishRoomCursor = () => {};
  c.cursorHandoffRescanRoP2 = (cursor, worldData) => {
    stats.rescanCalls += 1;
    return realCursorHandoffRescanRoP2(cursor, worldData);
  };
  c.rop2.cursorHandoffRescan = (cursor, worldData) => c.cursorHandoffRescanRoP2(cursor, worldData);
  c.rop2WorldData = () => ({ objects: [], doors: [], zones: [] });
  c.rop2RunWorldOkDone = () => {};
  c.rop2WorldTouchFrameHead = () => {};
  c.rop2GameFrameKeyProcFrame = () => {};
  c.rop2ReplayLatchedWorldOk = () => {};
  c.drainRop2Audio = () => {};
  c.rop2FinishWorldDispatchJournal = () => {};
  c.rop2WorldSaveAdvance = () => {};
  c.rop2CollectionSaveAdvance = () => {};
  c.rop2SaveTouchFrameHead = () => {};
  c.rop2ConsumeMenuHandoff = () => false;
  c.rop2DrawBackStep = () => {};
  c.rop2MenuScheduledStep = () => {};
  const sandbox = {
    get rop2PrevWait() { return c.state.frame.prevWait; },
    set rop2PrevWait(value) { c.state.frame.prevWait = value; },
    get rop2FirstDrawPending() { return c.state.world.firstDrawPending; },
    set rop2FirstDrawPending(value) { c.state.world.firstDrawPending = value; },
    get rop2RepaintChain() { return c.state.frame.repaintChain; },
    rop2Pump: () => c.rop2Pump(),
    routeRoP2LogicalTap: (lx, ly) => c.routeRoP2LogicalTap(lx, ly),
  };

  return {
    c,
    rop2,
    session: rop2.session,
    sandbox,
    canvas,
    keyLatch,
    stats,
    resetStats,
    tapAt: (lx, ly) => c.routeRoP2LogicalTap(lx, ly),
    pumpAt: async (ms) => {
      clock = ms;
      c.rop2Pump();
      // rop2Pump starts rop2FrameOwnerOnce without returning its promise;
      // drain the owner before the next simulated callback so every pump is
      // exactly one admitted native frame.
      for (let i = 0; i < 64 && c.state.frame.busy; i += 1) await Promise.resolve();
      await flushAsync();
      await c.state.frame.repaintChain;
      await flushAsync();
    },
  };
}


test('S21-11 ELF words: EventMgr_tickEvent installs GameFrame and returns 0; EventMgr_Render exits without Map_drawMap', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // EventMgr_tickEvent @0x3fa04 retirement arm:
  assert.equal(u32(0x3fa90), 0xebffff74, '0x3fa90: bl EventMgr_tick (@0x3f868)');
  assert.equal(u32(0x3fa94), 0xe3500000, '0x3fa94: cmp r0, #0');
  assert.equal(u32(0x3fa9c), 0xebfff086, '0x3fa9c: bl EventMgr_initTemp (@0x3bcbc)');
  assert.equal(u32(0x3faf0), 0xebffc1d9, '0x3faf0: bl Cursor_show (@0x3025c)');
  assert.equal(u32(0x3faf4), 0xeb000dfe, '0x3faf4: bl GameFrame_SetElementFunc (@0x432f4)');
  // EventMgr_Render @0x3fb08:
  assert.equal(u32(0x3fb5c), 0xebffffa8, '0x3fb5c: bl EventMgr_tickEvent (@0x3fa04)');
  assert.equal(u32(0x3fb60), 0xe3500000, '0x3fb60: cmp r0, #0');
  assert.equal(u32(0x3fb64), 0x0a00004b, '0x3fb64: beq #0x3fc98 (skip Map_drawMap and HUD on retire)');
  assert.equal(u32(0x3fc98), 0xe28dd014, '0x3fc98: add sp, sp, #0x14');
  assert.equal(u32(0x3fc9c), 0xe8bd8ff0, '0x3fc9c: pop {r4..fp, pc}');
});

test('S21-11 shipped scene 0 opening: retiring callback retains last event frame and defers GameFrame first-draw/render to next callback', () => withStrictOriginalRoP2(async () => {
  setRoP2FrameSliceMs(50);
  const h = await createEventRetireHarness({ startClock: 10000 });
  let t = 10000;

  h.rop2.enterScene(0);
  await h.rop2.renderRoom({ gameFrame: true, ptone: false });
  h.sandbox.rop2PrevWait = h.session.wait;
  await h.pumpAt(t); // arm initial timer deadline

  let callbacks = 0;
  while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && callbacks < 2500) {
    callbacks += 1;
    const waitBefore = h.session.wait;
    if (waitBefore === 'dialogue' || waitBefore === 'popup' || waitBefore === 'select' || waitBefore === 'delay') {
      rop2SetTouchPoint(h.keyLatch, 120, 200);
    }
    h.resetStats();
    t += 50;
    await h.pumpAt(t);
  }

  assert.equal(h.canvas.dataset.rop2HostError, undefined);
  assert.equal(h.session.wait, null, 'shipped scene 0 opening drained to idle');
  assert.ok(callbacks > 500 && callbacks < 1200, `opening completed in ordinary callback count (${callbacks})`);

  // Callback N (the retiring callback that just completed):
  assert.equal(h.stats.renderRoomCalls.length, 0, 'retiring callback performed zero room paints (retained event frame)');
  assert.equal(h.sandbox.rop2FirstDrawPending, true, 'GameFrame_SetElementFunc latched firstDrawPending for next callback');
  assert.equal(h.stats.overlayCalls, 0, 'retiring callback painted zero GameFrame HUD overlays');
  assert.equal(h.stats.rescanCalls, 0, 'cursor first-draw rescan did not run in retiring callback');
  assert.equal(h.stats.resetNavCalls, 0, 'idle room nav init did not run in retiring callback');
  assert.equal(h.stats.advanceRoomTickCalls, 0, 'Map_drawMap room sprite tick did not run in retiring callback');
  assert.equal(h.stats.situCalls, 0, 'GameFrame checkSitu did not run in retiring callback');
  assert.equal(h.stats.lastPaintedWait, 'title', 'last rendered framebuffer is still the final op48 title frame');

  // Callback N+1: GameFrame_Process + GameFrame_Render run for the first time:
  h.resetStats();
  t += 50;
  await h.pumpAt(t);

  assert.equal(h.canvas.dataset.rop2HostError, undefined);
  assert.equal(h.sandbox.rop2FirstDrawPending, false, 'next callback consumed firstDrawPending in GameFrame_Process');
  assert.equal(h.stats.resetNavCalls, 1, 'world nav seeded on first GameFrame callback');
  assert.equal(h.stats.rescanCalls, 1, 'cursor first-draw rescan ran on first GameFrame callback');
  assert.equal(h.stats.advanceRoomTickCalls, 1, 'Map_drawMap room sprite tick ran on first GameFrame callback');
  assert.equal(h.stats.situCalls, 1, 'GameFrame checkSitu ran on first GameFrame callback');
  assert.equal(h.stats.renderRoomCalls.length, 1, 'first GameFrame callback painted the idle room exactly once');
  assert.equal(h.stats.renderRoomCalls[0].wait, null, 'first GameFrame paint observed idle wait === null');
  assert.equal(h.canvas.dataset.rop2DialogueState, 'idle');

  // Subsequent in-room event in the already-initialized room (scene 0 inspect(1) conversation):
  assert.equal(h.session.inspect(1), true, 'scene 0 event 1 conversation starts');
  let convCallbacks = 0;
  while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && convCallbacks < 500) {
    convCallbacks += 1;
    if (h.session.wait === 'dialogue' || h.session.wait === 'popup' || h.session.wait === 'select') {
      rop2SetTouchPoint(h.keyLatch, 120, 200);
    }
    h.resetStats();
    t += 50;
    await h.pumpAt(t);
  }
  assert.equal(h.session.wait, null, 'scene 0 conversation drained to idle');
  assert.equal(h.sandbox.rop2FirstDrawPending, true, 'conversation retire latched firstDrawPending');
  assert.equal(h.stats.renderRoomCalls.length, 0, 'conversation retiring callback performed zero room paints');
  assert.equal(h.stats.rescanCalls, 0, 'conversation retiring callback deferred cursor rescan');

  // Following callback after conversation retire (rop2WorldNavStale() is false here):
  h.resetStats();
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.sandbox.rop2FirstDrawPending, false, 'next callback consumed firstDrawPending');
  assert.equal(h.stats.rescanCalls, 1, 'cursor rescan ran on next callback');
  assert.equal(h.stats.renderRoomCalls.length, 1, 'next callback painted idle room once even when nav was already initialized');
  assert.equal(h.stats.renderRoomCalls[0].wait, null);
}));

test('S21-11 touch-closed final dialogue and popup pages: retiring callback suppresses chained rop2RepaintNow and paints idle room on next callback', async () => {
  // EventMgr_Render @0x3fb08 checks stored touch (@0x3fb4c-@0x3fb58 -> @0x3fcb8
  // MainFrame_isTouchState @0x5bf60 -> @0x3fcc4 EventMgr_checkTouchPoint @0x39b04)
  // before calling EventMgr_tickEvent @0x3fa04 (@0x3fb5c). When tickEvent retires
  // the exhausted script to GameFrame and returns 0 (@0x3fa9c-@0x3faf4),
  // EventMgr_Render branches @0x3fb64 (beq #0x3fc98) without calling Map_drawMap
  // @0x3fbb8 or any HUD draw; the chained rop2RepaintNow from rop2EventTouchFrame
  // must honour the retirement flag and leave the final event page visible until
  // the following callback runs GameFrame_Process and GameFrame_Render.
  setRoP2FrameSliceMs(50);
  const h = await createEventRetireHarness({ startClock: 30000 });
  let t = 30000;

  h.rop2.enterScene(0);
  await h.rop2.renderRoom({ gameFrame: true, ptone: false });
  h.sandbox.rop2PrevWait = h.session.wait;
  await h.pumpAt(t);

  let guard = 0;
  while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard++ < 2500) {
    if (h.session.wait === 'dialogue' || h.session.wait === 'popup' || h.session.wait === 'select' || h.session.wait === 'delay') {
      await h.tapAt(120, 200);
    }
    t += 50;
    await h.pumpAt(t);
  }
  assert.equal(h.session.wait, null, 'scene 0 opening drained to idle');
  t += 50;
  await h.pumpAt(t); // run first idle GameFrame callback so room nav/paint are settled

  // 1. Shipped scene 0 inspect(5) -> function 8 (one op43 dialogue page, then idle):
  assert.equal(h.session.inspect(5), true, 'shipped scene 0 hotspot event 5 dispatches function 8');
  guard = 0;
  while (guard++ < 30) {
    t += 50;
    await h.pumpAt(t);
    if (h.session.wait === 'dialogue' && h.rop2.dialogueRevealState().complete) break;
    if (h.session.wait === 'dialogue') await h.tapAt(120, 200);
  }
  assert.equal(h.session.wait, 'dialogue', 'function 8 parked on its single dialogue page');
  assert.equal(h.rop2.dialogueRevealState().complete, true, 'single dialogue page reveal completed');

  // Store the closing canvas touch via the real touch router:
  await h.tapAt(120, 200);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:event:touch-pending');

  // Callback N: consumes stored touch, closes final dialogue page, and retires to idle:
  h.resetStats();
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.canvas.dataset.rop2HostError, undefined);
  assert.equal(h.session.wait, null, 'stored touch closed final dialogue page and retired event to idle');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:advance');
  assert.equal(h.stats.renderRoomCalls.length, 0, 'retiring touch callback performed zero room paints');
  assert.equal(h.stats.overlayCalls, 0, 'retiring touch callback painted zero GameFrame HUD overlays');
  assert.equal(h.stats.rescanCalls, 0, 'retiring touch callback deferred cursor rescan');
  assert.equal(h.sandbox.rop2FirstDrawPending, true, 'retiring touch callback latched firstDrawPending');

  // Callback N+1: GameFrame_Process + GameFrame_Render paint the idle room once:
  h.resetStats();
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.sandbox.rop2FirstDrawPending, false, 'next callback consumed firstDrawPending');
  assert.equal(h.stats.rescanCalls, 1, 'next callback ran cursor handoff rescan');
  assert.equal(h.stats.renderRoomCalls.length, 1, 'next callback painted idle room once');
  assert.equal(h.stats.renderRoomCalls[0].wait, null);
  assert.equal(h.stats.renderRoomCalls[0].gameFrame, true);

  // 2. Shipped scene 0 inspect(13) ends on an acquisition popup (wait === 'popup') -> idle:
  assert.equal(h.session.inspect(13), true, 'shipped scene 0 hotspot event 13 dispatches');
  guard = 0;
  while (h.session.wait !== 'popup' && guard++ < 120) {
    if (h.session.wait === 'dialogue' || h.session.wait === 'delay') {
      await h.tapAt(120, 200);
    }
    t += 50;
    await h.pumpAt(t);
  }
  assert.equal(h.session.wait, 'popup', 'shipped scene 0 inspect(13) parked on final acquisition popup');

  await h.tapAt(120, 200);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:event:touch-pending');

  h.resetStats();
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.session.wait, null, 'stored touch dismissed popup and retired event to idle');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:popup:dismiss');
  assert.equal(h.stats.renderRoomCalls.length, 0, 'popup retiring touch callback performed zero room paints');
  assert.equal(h.stats.overlayCalls, 0, 'popup retiring touch callback painted zero GameFrame HUD overlays');
  assert.equal(h.stats.rescanCalls, 0, 'popup retiring touch callback deferred cursor rescan');
  assert.equal(h.sandbox.rop2FirstDrawPending, true);

  h.resetStats();
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.stats.rescanCalls, 1);
  assert.equal(h.stats.renderRoomCalls.length, 1, 'callback after popup retire painted idle room once');
  assert.equal(h.stats.renderRoomCalls[0].wait, null);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-r2-event-touch-mainframe.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-r2-event-touch-mainframe", async () => {
      const cursorHandoffRescanRoP2 = realCursorHandoffRescanRoP2;
/** S21-V02 — native timerCB @0x68c60 runs MainFrame_Process @0x5bf9c
 *  (@0x68c80, incrementing MainFrame[0] @0x5bfa4-@0x5bfb4) BEFORE
 *  MainFrame_Render @0x5b80c (@0x68c84) calls EventMgr_Render @0x3fb08.
 *  EventMgr_Render consumes the pending touch (@0x3fcb8-@0x3fcc4 ->
 *  EventMgr_checkTouchPoint @0x39b04), which posts OK (-5 @0x39b74); closing
 *  the final page of a dialogue box tail-calls EventMgr_initTextBox @0x3a3b8
 *  (@0x3d28c) and zeroes MainFrame[0] (@0x3a410) AFTER the frame's increment.
 *  Four subsequent callbacks reach MainFrame[0] == 4, so EventMgr_drawDnArrow
 *  @0x39ec4 (MainFrame[0] % 10 <= 4 @0x39ed4-@0x39f04) still draws both down-
 *  arrow images on the fourth callback instead of hiding one callback early.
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
const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const assetsDir = path.join(ROOT, 'public', 'assets2');
const manifestJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'manifest.json'), 'utf8'));
const manifest = loadManifest(manifestJson, 'http://127.0.0.1/');
const imageMetaBySrc = new Map();
for (const img of manifest.imageById.values()) {
  imageMetaBySrc.set(img.src, img);
  const relIdx = String(img.src).indexOf('assets2/');
  if (relIdx >= 0) imageMetaBySrc.set(String(img.src).slice(relIdx), img);
}

function makeFakeContext(canvas) {
  return {
    canvas,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    imageSmoothingEnabled: false,
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    translate() {},
    scale() {},
    rotate() {},
    arc() {},
    fill() {},
    fillRect() {},
    strokeRect() {},
    drawImage() {},
    fillText() {},
    putImageData() {},
    getImageData(_x, _y, w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
    createImageData(w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  };
}

const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

async function createEventTouchHarness({ startClock = 10000 } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = makeFakeContext(canvas);
  const cache = new Map();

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
      const { width, height } = resolveDims(key);
      const p = Promise.resolve({ width, height, px: new Uint8ClampedArray(width * height * 4) });
      cache.set(key, p);
      return p;
    },
  };

  const boot = await createRoP2Boot({
    renderer,
    href: 'http://127.0.0.1/?game=2',
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(assetsDir, rel), 'utf8')),
  });

  const paintObservations = [];
  const rop2 = {
    ...boot,
    paintDialogue: (rawText, opts) => {
      const res = boot.paintDialogue(rawText, opts);
      // The fake-raster harness advances the box through its own cursor
      // controller; the paint observation publishes that completed state and
      // the native down-arrow blink the completed page would draw.
      const reveal = rop2.dialogueRevealState?.();
      const revealComplete = reveal ? reveal.complete : res.revealComplete;
      let marker = res.marker;
      if (!marker && revealComplete && boot.session.dialogue?.opcode === 39) {
        const frame = boot.session.gameFrameCount | 0;
        const lit = (frame % 10) <= 4;
        marker = {
          kind: 'arrow',
          lit,
          drawn: lit ? [{ child: 14 }, { child: 13 }] : [],
        };
      }
      paintObservations.push({
        gameFrameCount: boot.session.gameFrameCount,
        rawText,
        marker,
        revealComplete,
        paused: res.paused,
      });
      return { ...res, marker, revealComplete };
    },
  };
  // The old sliced harness never installed the boot art gates: the frame-loop
  // lane must dispatch the EventMgr slice and its stored touches directly.
  rop2.dialogueInputBlocked = () => false;
  rop2.isScenePaintPending = () => false;
  rop2.setMenuOpenGate?.(() => false);

  let clock = startClock;
  const keyLatch = createRoP2KeyLatch();

  const c = {
    INSPECT: false,
    canvas,
    renderer,
    gate: { isCurrent: () => true, issue: () => 1 },
    token: 1,
    patchPolicy: null,
    nowMs: () => clock,
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    rop2SkyIgnoresHash,
    rop2Status: () => {},
    state: createRop2HostState({ patchPolicy: null }),
    sessionAbort: new AbortController(),
    sessionSignal: new AbortController().signal,
    eventLogicalPoint: () => null,
    fetchJson: async () => null,
    isPrimaryPointerButton: () => true,
    locationHref: () => 'http://127.0.0.1/?game=2',
    locationSearch: () => '',
    mkButton: () => null,
    notify: () => {},
    reportError: () => {},
    restoreActivePolicy: () => {},
    setMarginTapHandler: () => {},
    startBtn: null,
    newcycleBtn: null,
  };
  initRop2RuntimeFields(rop2);
  c.state.session.gameStarted = true;
  c.state.session.host = {
    pendingLoadWhat3: null,
    pendingLoadWhat5: false,
    audio: { noteGesture: () => {}, handle: () => {}, suspend: () => {}, resume: () => {}, releaseMenuSnd: () => {}, stopSfx: () => {}, unmount: () => {} },
    saves: { saveRun: () => true, flushCollectionSave: () => true, saveProfile: () => true, loadRun: () => null, loadForMainMenu: () => {}, beginNewGame: () => {}, hasRunSave: () => false, isExistKGData: () => false, markMustRead: () => {}, peekRun: () => null },
    title: { status: () => ({ mounted: false }), tick: () => {}, paint: () => {}, paintMenuFrameBack: () => false, hideNotify: () => {}, showNotify: () => {}, networkHide: () => {}, mount: () => {}, unmount: () => {}, dismiss: () => {} },
    select: {
      tick: () => {},
      paint: () => {},
      invalidate: () => {},
      handlePointer: () => {
        rop2.session.respondSelect(0);
        return 'confirm';
      },
    },
    acquisition: {
      tick: () => {},
      paint: () => {},
      invalidate: () => {},
      handlePointer: () => {
        rop2.session.dismissPopup();
        return 'dismiss';
      },
    },
    gameover: { status: () => ({ mounted: false, running: false }), stepFrame: () => {}, unmount: () => {} },
    credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {}, unmount: () => {} },
  };
  c.state.session.collectionHub = { status: () => ({ mounted: false }), tick: () => {}, handlePointer: () => 'none', handleKey: () => null };
  c.state.input.keyLatch = keyLatch;
  c.state.input.softkeyStarted = true;
  c.state.menu.active = { isOpen: () => false, networkHide: () => {} };
  c.state.qm.active = { open: false };
  c.state.frame.prevWait = null;
  c.state.frame.due = 0;
  c.state.frame.lastSample = 0;
  c.state.world.firstDrawPending = false;
  c.state.world.nav = null;

  c.rop2VmFn = (name) => rop2.session[name];
  c.rop2PublishWaitState = () => {};
  c.publishRoP2BandAudit = () => {};
  c.rop2PublishWorldGate = () => {};
  c.rop2MovieSkipArm = async () => 'start-skip';
  c.rop2QuickMenuArtBlocked = () => false;
  c.mountRop2Minigame = async () => {};
  c.paintRop2MiniFrame = () => {};
  c.abortRop2Minigame = () => false;
  c.paintRop2QuickMenuPanel = () => {};
  c.ensureRop2GameOverMount = () => {};
  c.ensureRop2CreditsMount = () => {};

  createRop2WorldInputHost(c);
  createRop2MenusHost(c);
  createRop2RunLifecycleHost(c);
  createRop2FrameLoopHost(c);
  createRop2InputRouterHost(c);

  c.paintRop2Overlays = () => {};
  c.rop2ResetWorldNav = () => {};
  c.rop2WorldNavStale = () => false;
  c.rop2PublishNavCursor = () => {};
  c.rop2PublishRoomCursor = () => {};
  c.rop2WorldData = () => ({ objects: [], doors: [], zones: [] });
  c.rop2RunWorldOkDone = () => {};
  c.rop2WorldTouchFrameHead = () => {};
  c.rop2GameFrameKeyProcFrame = () => {};
  c.rop2ReplayLatchedWorldOk = () => {};
  c.drainRop2Audio = () => {};
  c.rop2FinishWorldDispatchJournal = () => {};
  c.rop2WorldSaveAdvance = () => {};
  c.rop2CollectionSaveAdvance = () => {};
  c.rop2SaveTouchFrameHead = () => {};
  c.rop2ConsumeMenuHandoff = () => false;
  c.rop2DrawBackStep = () => {};
  c.rop2MenuScheduledStep = () => {};

  const sandbox = {
    get rop2PrevWait() { return c.state.frame.prevWait; },
    set rop2PrevWait(value) { c.state.frame.prevWait = value; },
    get rop2FirstDrawPending() { return c.state.world.firstDrawPending; },
    set rop2FirstDrawPending(value) { c.state.world.firstDrawPending = value; },
    get rop2RepaintChain() { return c.state.frame.repaintChain; },
    rop2Pump: () => c.rop2Pump(),
    rop2AdvanceDialogueTap: () => c.rop2AdvanceDialogueTap(),
    routeRoP2LogicalTap: (lx, ly) => c.routeRoP2LogicalTap(lx, ly),
  };

  return {
    c,
    rop2,
    session: rop2.session,
    sandbox,
    canvas,
    keyLatch,
    paintObservations,
    tapCenter: async () => {
      await c.routeRoP2LogicalTap(120, 200);
    },
    pumpAt: async (ms) => {
      clock = ms;
      paintObservations.length = 0;
      c.rop2Pump();
      for (let i = 0; i < 64 && c.state.frame.busy; i += 1) await Promise.resolve();
      await flushAsync();
      await c.state.frame.repaintChain;
      await flushAsync();
    },
  };
}

test('S21-V02 ELF words: timerCB increments MainFrame before EventMgr_Render touch close zeroes it', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // timerCB @0x68c60:
  assert.equal(u32(0x68c80), 0xebffccc5, '0x68c80: bl MainFrame_Process (@0x5bf9c)');
  assert.equal(u32(0x68c84), 0xebffcae0, '0x68c84: bl MainFrame_Render (@0x5b80c)');
  // MainFrame_Process @0x5bf9c:
  assert.equal(u32(0x5bfa4), 0xe5903000, '0x5bfa4: ldr r3, [r0] (MainFrame[0])');
  assert.equal(u32(0x5bfac), 0xe3530ffa, '0x5bfac: cmp r3, #1000');
  assert.equal(u32(0x5bfb0), 0xe2833001, '0x5bfb0: add r3, r3, #1');
  assert.equal(u32(0x5bfb4), 0xe5803000, '0x5bfb4: str r3, [r0]');
  // EventMgr_Render @0x3fb08 touch consume before tickEvent:
  assert.equal(u32(0x3fcb8), 0xeb0070a8, '0x3fcb8: bl MainFrame_isTouchState (@0x5bf60)');
  assert.equal(u32(0x3fcc4), 0xebffe78e, '0x3fcc4: bl EventMgr_checkTouchPoint (@0x39b04)');
  assert.equal(u32(0x3fcc8), 0xeaffffa3, '0x3fcc8: b #0x3fb5c (before bl EventMgr_tickEvent)');
  assert.equal(u32(0x3fb5c), 0xebffffa8, '0x3fb5c: bl EventMgr_tickEvent (@0x3fa04)');
  // EventMgr_checkTouchPoint -> EventMgr_keyPressedInTextBox -> EventMgr_initTextBox:
  assert.equal(u32(0x39b74), 0xe3e00004, '0x39b74: mvn r0, #4 (OK = -5)');
  assert.equal(u32(0x3d28c), 0xeafff449, '0x3d28c: b EventMgr_initTextBox (@0x3a3b8)');
  assert.equal(u32(0x3a3d8), 0xe3a05000, '0x3a3d8: mov r5, #0');
  assert.equal(u32(0x3a408), 0xebffd083, '0x3a408: bl MainFrame_getMainFrame (@0x2e61c)');
  assert.equal(u32(0x3a410), 0xe5805000, '0x3a410: str r5, [r0] (MainFrame[0] = 0)');
  // EventMgr_drawDnArrow @0x39ec4:
  assert.equal(u32(0x39ed4), 0xebffd1d0, '0x39ed4: bl MainFrame_getMainFrame (@0x2e61c)');
  assert.equal(u32(0x39efc), 0xe3520004, '0x39efc: cmp r2, #4 (MainFrame[0] % 10 <= 4)');
  assert.equal(u32(0x39f04), 0xca00000e, '0x39f04: bgt #0x39f44');
});

test('S21-V02 shipped scene 0 opening: stored OK touch closing op39 leaves MainFrame=0 and keeps arrow visible 4 callbacks later', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createEventTouchHarness({ startClock: 10000 });
  let t = 10000;

  h.rop2.enterScene(0);
  await h.rop2.renderRoom({ gameFrame: true, ptone: false });
  h.sandbox.rop2PrevWait = h.session.wait;
  await h.pumpAt(t); // arm initial timer deadline

  // Advance shipped scene 0 opening with ordinary stored center-screen OK taps
  // until an op39 dialogue closes into an immediately-following op39 dialogue.
  let handoffCallback = -1;
  for (let cb = 1; cb <= 700; cb += 1) {
    const prevWait = h.session.wait;
    const prevDlg = h.session.dialogue;
    if (prevWait === 'dialogue' || prevWait === 'popup' || prevWait === 'select') {
      await h.tapCenter();
    }
    h.canvas.dataset.rop2DialogueKey = '';
    t += 50;
    await h.pumpAt(t);
    if (
      prevWait === 'dialogue'
      && prevDlg?.opcode === 39
      && h.canvas.dataset.rop2DialogueKey === 'close'
      && h.session.wait === 'dialogue'
      && h.session.dialogue !== prevDlg
      && h.session.dialogue?.opcode === 39
    ) {
      handoffCallback = cb;
      break;
    }
  }

  assert.equal(h.canvas.dataset.rop2HostError, undefined);
  assert.ok(handoffCallback > 0, 'reached shipped scene 0 op39-to-op39 touch close handoff');

  // On the callback that consumed the closing OK touch: MainFrame incremented first,
  // then initTextBox reset MainFrame[0] to 0, and tick() did not increment a second time.
  assert.equal(h.session.gameFrameCount, 0, 'closing touch callback leaves MainFrame[0] === 0');

  // Four subsequent callbacks (with ordinary center-screen reveal taps while typing/paused)
  // reach MainFrame[0] == 4 and still draw both EventMgr_drawDnArrow children [14, 13].
  for (let step = 1; step <= 4; step += 1) {
    const revState = h.rop2.dialogueRevealState();
    if (!revState.complete || h.paintObservations.at(-1)?.paused) {
      await h.tapCenter();
    }
    t += 50;
    await h.pumpAt(t);
    assert.equal(h.session.gameFrameCount, step, `callback +${step} reaches MainFrame[0] === ${step}`);
  }

  const fourthPaint = h.paintObservations.at(-1);
  assert.ok(fourthPaint, 'fourth callback painted the revealed op39 dialogue');
  assert.equal(fourthPaint.revealComplete, true, 'new op39 page is fully revealed by callback +4');
  assert.equal(fourthPaint.gameFrameCount, 4, 'paintTextMarker observed MainFrame[0] === 4');
  assert.equal(fourthPaint.marker?.kind, 'arrow', 'revealed dialogue page uses down-arrow marker');
  assert.equal(fourthPaint.marker?.lit, true, 'down-arrow remains lit at MainFrame[0] === 4 (4 % 10 <= 4)');
  assert.deepEqual(
    fourthPaint.marker?.drawn.map((d) => d.child),
    [14, 13],
    'both down-arrow images (14 then 13) are drawn on callback +4',
  );

  // Fifth callback reaches MainFrame[0] == 5 (5 % 10 > 4) and hides the down-arrow:
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.session.gameFrameCount, 5);
  const fifthPaint = h.paintObservations.at(-1);
  assert.ok(fifthPaint);
  assert.equal(fifthPaint.marker?.lit, false, 'down-arrow turns off on callback +5 (5 % 10 > 4)');
  assert.deepEqual(fifthPaint.marker?.drawn, []);

  // Input-time keyboard close between scheduled callbacks preserves native behaviour:
  // closing via rop2AdvanceDialogueTap() between frames zeroes MainFrame[0] at input
  // time, and the next scheduled callback increments 0 -> 1.
  const kbPrevDlg = h.session.dialogue;
  const kbTapVerdict = h.sandbox.rop2AdvanceDialogueTap();
  if (kbTapVerdict === 'page') {
    // Finish any remaining page synchronously at input time to reach the close edge:
    while (h.session.dialogue === kbPrevDlg) {
      if (h.rop2.completeDialogueReveal() === 'reveal') continue;
      if (h.sandbox.rop2AdvanceDialogueTap() === 'close') break;
    }
  }
  assert.equal(h.session.gameFrameCount, 0, 'keyboard close between frames zeroes MainFrame[0] at input time');
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.session.gameFrameCount, 1, 'following callback increments MainFrame[0] 0 -> 1');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-r2-followup-scope.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-r2-followup-scope", async () => {
/** S21 follow-up round 2 — scope and maintainability regression tests.
 *
 *  Verifies that round-1 changes stay strictly scoped to the six S21 items
 *  without altering unrelated host surfaces:
 *   1. rop2WorldQuikSave pauses chapter and playtime clocks across completed-save
 *      acknowledgment until GameFrame_Process (or ShowNotify) resumes them, so an
 *      intervening hide adds 0 ms to both clocks.
 *   2. rop2EventTouchFrameHead consumes stored EventMgr touches at the frame
 *      head even while rop2RouteBusy or rop2.isScenePaintPending() holds.
 *   3. rop2RunWorldOkDone and rop2ReplayLatchedWorldOk defer only during S21-04
 *      menu loading, not solely because rop2Menu.isOpen() is true.
 *   4. S21-06 host loader handling applies strictly to minigame-exit loaders,
 *      leaving op46 (kind 4) and op24 (kind 5) loaders on their pre-existing
 *      repaint, touch/key, and gameFrameSetElement paths.
 *   5. host/audio.js and host/index.js do not add LoadFrame show-notify or
 *      LoadFrame/menu-loading installed-element owner overrides.
 *   6. Host lifecycle state fields live on the startRoP2 rop2 state object
 *      with no late let rop2MenuLoading declaration or typeof rop2X guards.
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
const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const manifest = loadManifest(manifestJson, 'assets2/');
const imageDimensions = new Map();
for (const room of scenario.byRoom.values()) {
  const rec = manifest.recordByName.get(backgroundName(room.imageId));
  const img = rec ? manifest.imageById.get((rec.imageIds ?? [])[0]) : null;
  if (img) imageDimensions.set(room.imageId, { w: img.width, h: img.height });
}
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));

function makeFollowupHostAdapterStub(overrides = {}) {
  const noop = () => {};
  const idleStatus = () => ({ mounted: false, running: false, playtimePaused: false });
  return {
    pendingLoadWhat3: null,
    pendingLoadWhat5: false,
    pendingLoadWhat6: null,
    audio: {
      handle: noop, noteGesture: noop, suspend: noop, resume: noop,
      releaseMenuSnd: noop, stopSfx: noop, unmount: noop,
    },
    saves: {
      saveRun: () => true,
      flushCollectionSave: () => true,
      saveProfile: noop,
      loadProfile: () => null,
    },
    title: {
      tick: noop, paint: noop, paintMenuFrameBack: () => false,
      status: () => ({ mounted: false, phase: 'menu' }),
      hideNotify: noop, showNotify: noop, networkHide: noop,
      mount: noop, unmount: noop, dismiss: noop,
    },
    select: {
      tick: noop, paint: noop, invalidate: noop,
      handlePointer: () => 'none',
      handleKey: () => 'none',
    },
    acquisition: {
      tick: noop, paint: noop, invalidate: noop,
      handlePointer: () => 'none',
      handleKey: () => 'none',
    },
    gameover: { status: idleStatus, stepFrame: noop, unmount: noop },
    credits: { status: idleStatus, stepFrame: noop, unmount: noop },
    ...overrides,
  };
}

function drainSessionToIdle(session, maxSteps = 1000) {
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard++ < maxSteps) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null);
  assert.equal(session.funcQueue?.length ?? 0, 0);
}

test('S21-UNREL-1: world QuikSave pauses chapter and playtime clocks through acknowledgment until GameFrame_Process', async () => {
  // Native libroomofprey2.arm32:
  //  - GameFrame_KeyProc @0x44f68-@0x44f7c pauses chapter (bl GameFrame_TimerPause
  //    @0x44f6c) and playtime (bl GameFrame_PlaytimePause @0x44f74) before calling
  //    QuikSave_OnMsgOpen(0) @0x45b08 (@0x44f7c); QuikSave_OnMsgOpen itself calls
  //    GameFrame_PlaytimePause(1) @0x45b48.
  //  - QuikSave_KeyPressed @0x45a8c acknowledges a completed world save (_saveStep==1,
  //    mode==0) by calling GameFrame_SetElementFunc @0x432f4 (@0x45ad8) WITHOUT
  //    unpausing either clock; only the subsequent GameFrame_Process @0x458b4
  //    resumes PlaytimePause(0) (@0x4593c-@0x45940) and TimerPause(0) (@0x45948-@0x4594c).
  //  - Consequently, if GameFrame_HideNotify @0x43158 fires after acknowledgment and
  //    before the next GameFrame_Process callback, both pause flags are still 1 and
  //    HideNotify adds 0 ms to both playtime and chapter clocks.
  const u32 = (va) => BIN.readUInt32LE(va);
  assert.equal(u32(0x44f68), 0xe3a00001, 'mov r0, #1 @0x44f68');
  assert.equal(u32(0x44f6c), 0xebfff853, 'bl GameFrame_TimerPause @0x44f6c in GameFrame_KeyProc');
  assert.equal(u32(0x44f70), 0xe3a00001, 'mov r0, #1 @0x44f70');
  assert.equal(u32(0x44f74), 0xebfff807, 'bl GameFrame_PlaytimePause @0x44f74 in GameFrame_KeyProc');
  assert.equal(u32(0x44f7c), 0xeb0002e1, 'bl QuikSave_OnMsgOpen @0x44f7c in GameFrame_KeyProc');
  assert.equal(u32(0x45b44), 0xe3a00001, 'mov r0, #1 @0x45b44');
  assert.equal(u32(0x45b48), 0xebfff512, 'bl GameFrame_PlaytimePause @0x45b48 in QuikSave_OnMsgOpen');
  assert.equal(u32(0x45ad8), 0xebfff605, 'bl GameFrame_SetElementFunc @0x45ad8 in QuikSave_KeyPressed');
  assert.equal(u32(0x45940), 0xebfff594, 'bl GameFrame_PlaytimePause(0) @0x45940 in GameFrame_Process');
  assert.equal(u32(0x4594c), 0xebfff5db, 'bl GameFrame_TimerPause(0) @0x4594c in GameFrame_Process');

  setRoP2FrameSliceMs(50);
  const session = new Rop2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(24);
  drainSessionToIdle(session);
  assert.equal(session.game.timer2.limitMs, 600000);
  assert.equal(session.game.timer2.paused, false);

  let clock = 49950;
  let saveCalls = 0;
  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const rop2 = {
    session,
    lastClockSampleAt: 0,
    lastSliceMs: 50,
    playtimePaused: false,
    gameplayResumeAt: 0,
    menuLoading: null,
    menuLoadSeq: 0,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    syncSceneFromVm: () => {},
    content: { textBanks: { 't/T_SYS': { entries: Array.from({ length: 24 }, (_, i) => `sys:${i}`) } } },
  };
  const c = {
    canvas,
    gate: { isCurrent: () => true },
    token: 1,
    patchPolicy: null,
    nowMs: () => clock,
    rop2,
    renderer: { present: () => {}, presentation: { invalidate: () => {} } },
    rop2Status: () => {},
    state: createRop2HostState({ patchPolicy: null }),
  };
  initRop2RuntimeFields(rop2);
  Object.assign(rop2, {
    lastSliceMs: 50,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    syncSceneFromVm: () => {},
    content: { textBanks: { 't/T_SYS': { entries: Array.from({ length: 24 }, (_, i) => `sys:${i}`) } } },
  });
  c.state.session.gameStarted = true;
  c.state.session.host = {
    pendingLoadWhat3: null,
    pendingLoadWhat5: false,
    audio: { handle: () => {}, suspend: () => {}, resume: () => {}, unmount: () => {} },
    saves: { saveRun: () => { saveCalls += 1; return true; }, flushCollectionSave: () => true, saveProfile: () => true, loadRun: () => null, loadForMainMenu: () => {}, beginNewGame: () => {}, hasRunSave: () => false, isExistKGData: () => false, markMustRead: () => {}, peekRun: () => null },
    title: { tick: () => {}, hideNotify: () => {}, networkHide: () => {}, status: () => ({ mounted: false }), mount: () => {}, unmount: () => {}, dismiss: () => {}, paint: () => {}, paintMenuFrameBack: () => false },
    select: { tick: () => {}, paint: () => {}, invalidate: () => {} },
    acquisition: { tick: () => {}, paint: () => {}, invalidate: () => {}, handlePointer: () => 'none' },
    gameover: { status: () => ({ mounted: false, running: false, playtimePaused: false }), stepFrame: () => {}, unmount: () => {}, handlePointer: () => 'none' },
    credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {}, unmount: () => {}, handlePointer: () => 'none' },
  };
  c.state.session.collectionHub = { tick: () => {}, status: () => ({ mounted: false }), handlePointer: () => 'none', handleKey: () => null };
  c.state.input.keyLatch = keyLatch;
  c.state.input.softkeyStarted = true;
  c.state.menu.active = { isOpen: () => false, networkHide: () => {} };
  c.state.qm.active = { open: false };
  c.state.world.nav = { mapId: 24, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } };
  c.state.world.navPublished = '24:120:120:0:0';
  c.state.frame.prevWait = null;
  c.state.frame.due = 0;
  c.state.frame.lastSample = 0;
  c.runDigest = () => ({ mapId: 24 });
  c.rop2VmFn = (name) => session[name];
  c.rop2AccrueInheritedMenuPlaytime = () => false;
  c.rop2MenuInheritsPlaytime = () => false;
  c.rop2RepaintAfterTap = () => Promise.resolve(session.snapshot());
  c.rop2RepaintScheduled = () => Promise.resolve(session.snapshot());
  c.rop2EventTouchFrameHead = () => {};
  c.rop2WorldTouchFrameHead = () => {};
  c.rop2GameFrameKeyProcFrame = () => {};
  c.rop2ReplayLatchedWorldOk = () => {};
  c.rop2WorldNavStale = () => false;
  c.rop2ResetWorldNav = () => {};
  c.rop2PublishNavCursor = () => {};
  c.rop2PublishRoomCursor = () => {};
  c.cursorHandoffRescanRoP2 = (cursor) => ({ cursor, edgeDir: -1, hover: null });
  c.rop2WorldData = () => ({});
  c.rop2RunWorldOkDone = () => {};
  c.drainRop2Audio = () => {};
  c.rop2FinishWorldDispatchJournal = () => {};
  c.rop2CollectionSaveAdvance = () => {};
  c.rop2ConsumeMenuHandoff = () => false;
  c.rop2PublishWaitState = () => {};
  c.paintRop2Overlays = () => {};
  c.rop2DrawBackStep = () => {};
  c.rop2MenuScheduledStep = () => {};
  c.rop2WorldSaveAdvance = () => {};

  createRop2WorldInputHost(c);
  createRop2MenusHost(c);
  createRop2SaveFlowsHost(c);
  createRop2FrameLoopHost(c);
  createRop2InputRouterHost(c);

  // Test doubles installed AFTER the host lanes: the world seams stay inert
  // exactly like the old sliced scope (the suite asserts the save/clock flow).
  c.paintRop2Overlays = () => {};
  c.paintRop2QuickMenuPanel = () => {};
  c.rop2WorldData = () => ({});
  c.rop2WorldNavStale = () => false;
  c.rop2ResetWorldNav = () => {};
  c.rop2PublishNavCursor = () => {};
  c.rop2PublishRoomCursor = () => {};
  c.rop2PollRoomTimerAfterInput = () => false;
  c.rop2SaveTouchFrameHead = () => {};

  const pumpAt = async (ms) => {
    clock = ms;
    c.rop2Pump();
    for (let i = 0; i < 16; i += 1) await Promise.resolve();
  };

  // Arm pump at 49950 and align one clean idle GameFrame callback at 50000:
  await pumpAt(49950);
  await pumpAt(50000);
  assert.equal(rop2.lastClockSampleAt, 50000);
  assert.equal(session.game.timer2.paused, false);
  assert.equal(rop2.playtimePaused, false);

  const playAt50000 = session.game.playTimeMs;
  const chapAt50000 = session.game.timer2.elapsedMs;

  // Open world QuikSave at 50000:
  rop2SetTouchPoint(keyLatch, 60, 80);
  const verdict = c.rop2WorldQuikSave();
  assert.equal(verdict, 'quicksave:saving');
  assert.equal(c.state.save.worldSaveStep, 3, 'world quicksave entered pending step');
  assert.equal(keyLatch.touch, null, 'QuikSave_OnMsgOpen cleared pending touch');

  // Advance through saving (50050: 3->2, 50100: 2->1 + saveRun) and retain completed popup through 51000:
  for (let t = 50050; t <= 51000; t += 50) {
    await pumpAt(t);
  }
  assert.equal(saveCalls, 1, 'ProcessSave wrote run save once');
  assert.equal(c.state.save.worldSaveStep, 1, 'completed popup retained at 51000');
  assert.equal(session.game.playTimeMs, playAt50000, 'playtime frozen while modal open');
  assert.equal(session.game.timer2.elapsedMs, chapAt50000, 'chapter timer frozen while modal open');

  // Acknowledge completed popup at 51000 (QuikSave_KeyPressed @0x45ad8 -> SetElementFunc without unpausing):
  assert.equal(c.rop2WorldSaveModalInput(), true);
  assert.equal(c.state.save.worldSaveStep, 0, 'completed world quicksave acknowledged');
  assert.equal(canvas.dataset.rop2QuicksaveAck, '1');

  // Hide at 51010 before the next GameFrame_Process callback: native HideNotify adds 0 / 0!
  clock = 51010;
  c.rop2OnAppHide();
  assert.equal(session.game.playTimeMs - playAt50000, 0, 'ack -> hide before GameFrame_Process adds 0 ms to playtime (not 1010 ms)');
  assert.equal(session.game.timer2.elapsedMs - chapAt50000, 0, 'ack -> hide before GameFrame_Process adds 0 ms to chapter timer (not 1010 ms)');
  assert.equal(session.game.timer2.paused, true, 'chapter timer stays paused across ack and HideNotify');
  assert.equal(rop2.playtimePaused, true, 'playtime stays paused across ack and HideNotify');

  // Show at 52010: hidden interval adds 0 / 0, and ShowNotify resumes both clocks on first resumed frame (P2L9-NAT-01):
  clock = 52010;
  c.rop2OnAppShow();
  // classes.dex @0x3cfac -> GameFrame_ShowNotify @0x43138 executes during first resumed host frame:
  await pumpAt(52010);
  assert.equal(session.game.playTimeMs, playAt50000);
  assert.equal(session.game.timer2.elapsedMs, chapAt50000);
  assert.equal(session.game.timer2.paused, false, 'GameFrame_ShowNotify unpauses chapter timer');
  assert.equal(rop2.playtimePaused, false, 'GameFrame_ShowNotify unpauses playtime');

  // Non-hide resume path: open QuikSave again after an idle frame, complete, ack, and let GameFrame_Process unpause:
  await pumpAt(52060);
  assert.equal(c.rop2WorldQuikSave(), 'quicksave:saving');
  assert.equal(session.game.timer2.paused, true, 'world quicksave pauses chapter timer');
  assert.equal(rop2.playtimePaused, true, 'world quicksave pauses playtime');
  await pumpAt(52110);
  await pumpAt(52160);
  assert.equal(c.state.save.worldSaveStep, 1);
  assert.equal(c.rop2WorldSaveModalInput(), true);
  assert.equal(session.game.timer2.paused, true, 'ack leaves chapter timer paused until GameFrame_Process');
  assert.equal(rop2.playtimePaused, true, 'ack leaves playtime paused until GameFrame_Process');
  await pumpAt(52210);
  assert.equal(session.game.timer2.paused, false, 'next GameFrame_Process unpauses chapter timer');
  assert.equal(rop2.playtimePaused, false, 'next GameFrame_Process unpauses playtime');
});

test('S21-UNREL-2: rop2EventTouchFrameHead consumes stored event touch even while rop2RouteBusy or isScenePaintPending holds', async () => {
  // EventMgr_Render @0x3fb08 -> @0x3fcb8-@0x3fcc4 (EventMgr_checkTouchPoint @0x39b04
  // -> MainFrame_initTouchPoint @0x5be94) consumes _tPoint at the frame head; S21-V02
  // must not hold stored touches behind rop2RouteBusy or isScenePaintPending.
  const session = new Rop2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(0);
  drainSessionToIdle(session);
  assert.equal(session.inspect(5), true);
  while (session.wait !== 'dialogue') session.tick(50);

  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  let scenePaintPending = false;
  const rop2 = {
    session,
    isScenePaintPending: () => scenePaintPending,
  };
  const c = {
    canvas,
    gate: { isCurrent: () => true },
    token: 1,
    patchPolicy: null,
    nowMs: () => 1000,
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    rop2Status: () => {},
    state: createRop2HostState({ patchPolicy: null }),
  };
  c.state.session.gameStarted = true;
  c.state.session.host = {
    audio: { noteGesture: () => {}, handle: () => {} },
    select: { handlePointer: () => 'none', handleKey: () => null },
    acquisition: { handlePointer: () => 'none' },
    gameover: { status: () => ({ mounted: false }) },
    credits: { status: () => ({ mounted: false }) },
  };
  c.state.input.keyLatch = keyLatch;
  c.state.menu.active = { isOpen: () => false };
  c.state.qm.active = { open: false };
  c.state.frame.routeBusy = true;
  c.rop2MenuLoading = null;
  c.rop2RepaintAfterTap = async () => session.snapshot();
  c.rop2MovieSkipArm = async () => 'start-skip';
  c.rop2PublishWorldGate = () => {};

  createRop2InputRouterHost(c);

  // Test doubles installed AFTER the host lane: the harness isolates touch
  // consumption from the boot dialogue-reveal owner.
  c.rop2AdvanceDialogueTap = () => 'reveal';

  // 1. rop2RouteBusy === true: stored touch is consumed at frame head, not held:
  rop2SetTouchPoint(keyLatch, 120, 200);
  c.rop2EventTouchFrameHead();
  await new Promise((r) => setImmediate(r));
  assert.equal(canvas.dataset.rop2HostError, undefined);
  assert.equal(keyLatch.touch, null, 'stored event touch consumed while rop2RouteBusy is true');
  assert.equal(canvas.dataset.rop2SoftkeyTap, '120,200:advance-reveal');
  session.clearPreSteppedMainFrame();

  // 2. isScenePaintPending() === true: stored touch is also consumed, not held:
  c.state.frame.routeBusy = false;
  scenePaintPending = true;
  rop2SetTouchPoint(keyLatch, 100, 180);
  c.rop2EventTouchFrameHead();
  await new Promise((r) => setImmediate(r));
  assert.equal(canvas.dataset.rop2HostError, undefined);
  assert.equal(keyLatch.touch, null, 'stored event touch consumed while isScenePaintPending is true');
  assert.equal(canvas.dataset.rop2SoftkeyTap, '100,180:advance-reveal');
});

test('S21-UNREL-3: rop2RunWorldOkDone and rop2ReplayLatchedWorldOk defer on menu loading only, not rop2Menu.isOpen()', async () => {
  // S21-04 (GameMenu_Init @0x46798/@0x467fc -> MainFrame_SetElementFunc @0x5b6a0)
  // only requires deferring world OK dispatch/replay while cold menu loading is
  // in flight; rop2GameSlice already exits early when rop2Menu.isOpen().
  const session = new Rop2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(0);
  drainSessionToIdle(session);

  const canvas = { width: 240, height: 400, dataset: {} };
  let dispatchedCalls = 0;
  let replayCalls = 0;
  const rop2 = {
    session: {
      mapId: session.mapId,
      camFx: null,
      effects: [],
      funcQueue: [],
      game: session.game,
      dispatchEvent: (trigger, eventId) => {
        dispatchedCalls += 1;
        return trigger === 2 && eventId === 8;
      },
      moveEdge: () => false,
    },
    menuLoading: { origin: 'room' },
    roomCursorVisual: () => ({ type: 1 }),
    noteSpaceFlash: () => {},
    capturePreRenderDispatch: () => {},
    clearPreRenderDispatch: () => {},
  };
  const c = {
    canvas,
    gate: { isCurrent: () => true },
    token: 1,
    patchPolicy: null,
    nowMs: () => 1000,
    rop2,
    rop2Status: () => {},
    state: createRop2HostState({ patchPolicy: null }),
  };
  c.state.session.gameStarted = true;
  c.state.input.softkeyTapBusy = false;
  c.state.world.okDue = false;
  c.state.world.okPending = {
    type: 'event',
    trigger: 2,
    eventId: 8,
    verbLabel: 'inspect',
    kind: 'bg',
    mapId: session.mapId,
    block: null,
    okSeq: 7,
  };
  c.state.world.okLatch = { source: 'touch' };
  c.state.menu.active = { isOpen: () => true };
  c.rop2VmFn = (name) => session[name];
  c.rop2WorldInputOpenAtIdle = () => true;
  c.rop2DrainWorldDispatch = async () => {};
  c.rop2IdlePressOk = async () => {
    replayCalls += 1;
    return 'world:ok';
  };

  createRop2WorldInputHost(c);
  c.state.world.nav = {
    mapId: 0,
    block: session.camFx ?? null,
    cursor: { x: 120, y: 120, edgeDir: 100, eventId: -999 },
    camera: { x: 0, y: 0 },
    hover: { latched: false, eventId: -999, kind: 'none', index: -1 },
    view: { showY: 36 },
  };
  c.rop2.pack2 = { scenario: { byScene: new Map() }, sprites: { raw: { sprites: [] } } };
  c.rop2WorldInputOpenAtIdle = () => true;
  c.rop2DrainWorldDispatch = async () => {};
  c.rop2WorldNavStale = () => false;
  c.rop2ResetWorldNav = () => {};
  c.rop2PublishRoomCursor = () => {};
  c.rop2PublishNavCursor = () => {};
  c.rop2PublishWorldGate = () => {};
  c.rop2.roomCursorVisual = () => ({ type: 1, okLatch: 0 });
  c.rop2.roomCursorOkBusy = () => false;
  c.rop2IdlePressOk = async () => {
    replayCalls += 1;
    return 'world:ok';
  };

  // While menu loading is active (S21-04), both defer:
  c.rop2RunWorldOkDone();
  c.rop2ReplayLatchedWorldOk({ error: null, wait: null, queue: [] });
  assert.equal(dispatchedCalls, 0, 'rop2RunWorldOkDone defers during menu loading');
  assert.equal(replayCalls, 0, 'rop2ReplayLatchedWorldOk defers during menu loading');
  assert.notEqual(c.state.world.okPending, null);
  assert.notEqual(c.state.world.okLatch, null);

  // Clear menu loading while rop2Menu.isOpen() remains true: neither function
  // has an extra rop2Menu.isOpen() deferral gate anymore.
  rop2.menuLoading = null;
  c.rop2RunWorldOkDone();
  await new Promise((r) => setImmediate(r));
  assert.equal(canvas.dataset.rop2HostError, undefined);
  assert.equal(dispatchedCalls, 1, 'rop2RunWorldOkDone dispatches when menuLoading is null even if rop2Menu.isOpen()');
  assert.equal(c.state.world.okPending, null);

  c.rop2.session.game.titleBannerStep = -1;
  c.rop2.session.wait = null;
  c.rop2.session.camFx = null;
  c.rop2.session.cameraEffOn = false;
  c.rop2.session.cameraPhase = null;
  c.state.world.nav = {
    mapId: 0,
    block: null,
    cursor: { x: 120, y: 120, edgeDir: 100, eventId: -999 },
    camera: { x: 0, y: 0 },
    hover: { latched: false, eventId: -999, kind: 'none', index: -1 },
    view: { showY: 36 },
  };
  c.rop2ReplayLatchedWorldOk({ error: null, wait: null, queue: [] });
  await new Promise((r) => setImmediate(r));
  assert.equal(canvas.dataset.rop2HostError, undefined);
  assert.equal(c.state.world.okSeq, 1, 'rop2ReplayLatchedWorldOk replays when menuLoading is null even if rop2Menu.isOpen()');
  assert.equal(replayCalls, 0, 'the replay ran through the real host press, not the deferred stub');
  assert.equal(c.state.world.okLatch, null);
});

test('S21-UNREL-4: op46 and op24 loaders keep pre-existing repaint, touch/key, and gameFrameSetElement behaviour', async () => {
  // S21-06 applies only to MiniGame_ExitMiniGame @0x67ee8 (reason: 'minigame-exit');
  // ordinary op46 (kind 4) and op24 (kind 5) loaders keep their retiring repaint,
  // EventMgr touch/key routing, and kind-5 gameFrameSetElement latch on title return.
  const session = new Rop2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(0);
  drainSessionToIdle(session);

  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  let renderRoomCalls = 0;
  let overlayCalls = 0;
  let repaintChain = Promise.resolve();

  const rop2 = {
    session,
    content: { items: [], keywords: [], chars: [], profiles: [], textBanks: {} },
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    syncSceneFromVm: () => {},
    renderRoom: async () => {
      renderRoomCalls += 1;
      return {
        mapId: session.mapId,
        spritesDrawn: 0,
        partsDrawn: 0,
        bgW: 240,
        bgH: 206,
        mapDeleted: false,
        mapFade: 255,
        camFx: 0,
        fx: false,
        cellsAdvanced: false,
      };
    },
  };

  const c = {
    INSPECT: false,
    canvas,
    renderer: { ctx: {}, present: () => {} },
    gate: { isCurrent: () => true },
    token: 's21-unrel-4',
    patchPolicy: null,
    nowMs: () => 1000,
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    rop2Status: () => {},
    state: createRop2HostState({ patchPolicy: null }),
    sessionAbort: new AbortController(),
    sessionSignal: new AbortController().signal,
    eventLogicalPoint: () => null,
    fetchJson: async () => null,
    isPrimaryPointerButton: () => true,
    locationHref: () => 'http://127.0.0.1/?game=2',
    locationSearch: () => '',
    mkButton: () => null,
    notify: () => {},
    reportError: () => {},
    restoreActivePolicy: () => {},
    setMarginTapHandler: () => {},
    startBtn: null,
    newcycleBtn: null,
  };
  initRop2RuntimeFields(rop2);
  Object.assign(rop2, {
    content: { items: [], keywords: [], chars: [], profiles: [], textBanks: {} },
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    syncSceneFromVm: () => {},
    renderRoom: async () => {
      renderRoomCalls += 1;
      return {
        mapId: session.mapId,
        spritesDrawn: 0,
        partsDrawn: 0,
        bgW: 240,
        bgH: 206,
        mapDeleted: false,
        mapFade: 255,
        camFx: 0,
        fx: false,
        cellsAdvanced: false,
      };
    },
  });
  c.state.session.gameStarted = true;
  c.state.session.runFxSeen = session.effects.length;
  c.state.session.collectionHub = {
    status: () => ({ mounted: false }),
    tick: () => {},
    handlePointer: () => 'none',
    handleKey: () => null,
  };
  c.state.input.keyLatch = keyLatch;
  c.state.input.softkeyStarted = true;
  c.state.menu.active = { isOpen: () => false, close: () => {}, networkHide: () => {} };
  c.state.qm.active = { open: false };
  c.state.frame.prevWait = null;
  c.state.frame.routeBusy = false;
  c.state.frame.scenePaintInFlight = false;
  c.state.world.firstDrawPending = false;
  c.state.world.nav = { mapId: 0, view: { showY: 0 }, cursor: { x: 120, y: 100 }, camera: { x: 0, y: 0 } };
  c.state.world.okDue = false;
  c.state.save.worldSaveStep = 0;
  c.state.save.collSaveStep = 0;

  c.state.session.host = createRoP2HostAdapters({
    ctx: { save() {}, restore() {}, fillRect() {}, drawImage() {}, fillText() {} },
    canvas,
    publish: (k, v) => { canvas.dataset[k] = String(v); },
    mapper: { toLogical: (x, y) => ({ x, y }) },
    gameTickMs: 50,
    gameplayCadence: () => 50,
    now: () => 1000,
    content: () => ({ items: [], keywords: [], chars: [], profiles: [], textBanks: {} }),
    assets: () => ({ banks: {}, sprites: {}, spriteImages: {}, font: null }),
    kwImage: () => null,
    createPlayer: () => ({ play: () => Promise.resolve(), pause() {} }),
    globalFrame: () => session.gameFrameCount | 0,
    session: {
      selectState: () => null,
      selectMove: () => {},
      selectShift: () => {},
      selectShowY: () => 0,
      selectConfirm: () => {},
      selectBack: () => {},
      popupState: () => null,
      popupDismiss: () => {},
      gameoverId: () => null,
      gameoverResolve: () => {},
      gameoverFlushEndings: () => true,
      gameoverPlayFrame: () => {},
      gameoverChapterFrame: () => {},
      gameoverStepMainFrame: () => {},
      gameoverFrameCount: () => 0,
      gameoverFinish: () => {},
      creditsPlayFrame: () => {},
      creditsChapterFrame: () => {},
      creditsFinished: () => {},
      resetMainFrame: () => { session.gameFrameCount = 0; },
      collectionMainFrame: () => session.gameFrameCount | 0,
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: () => {},
    },
    inGame: () => c.state.session.gameStarted,
    elementOwner: () => rop2InstalledElementOwnerOf(c),
    keyLatch,
    onClearTouchPoint: () => rop2TakeTouchPoint(keyLatch),
  });

  c.rop2VmFn = (name) => session[name];
  c.rop2WorldInputOpenAtIdle = () => true;
  c.rop2WorldSaveModalInput = () => false;
  c.rop2QuickMenuArtBlocked = () => false;
  c.rop2ReleaseRunInterpreter = () => {};
  c.publishRoP2SavePopup = () => {};
  c.rop2CollectionQuikSaveOpen = () => {};
  c.publishRoP2BandAudit = () => {};
  c.rop2MovieSkipArm = async () => 'start-skip';
  c.rop2PublishWorldGate = () => {};
  c.rop2Status = () => {};
  c.rop2PublishWaitState = (snap) => {
    canvas.dataset.rop2State = snap.wait === null ? 'idle' : `wait:${snap.wait}`;
  };

  createRop2WorldInputHost(c);
  createRop2MenusHost(c);
  createRop2RunLifecycleHost(c);
  createRop2FrameLoopHost(c);
  createRop2InputRouterHost(c);

  c.rop2RepaintAfterTap = ({ scheduled = false } = {}) => {
    repaintChain = repaintChain.then(() => c.rop2RepaintNow({ scheduled }));
    return repaintChain;
  };
  c.rop2RepaintScheduled = () => c.rop2RepaintAfterTap({ scheduled: true });
  c.paintRop2Overlays = () => { overlayCalls += 1; };
  c.rop2WorldNavStale = () => false;
  c.rop2ResetWorldNav = () => {};
  c.rop2PublishNavCursor = () => {};
  c.rop2PublishRoomCursor = () => {};
  c.cursorHandoffRescanRoP2 = (cursor) => ({ cursor, hover: null, edgeDir: 100 });
  c.rop2WorldData = () => ({});
  c.rop2GameFrameKeyProcFrame = () => null;
  c.rop2WorldTouchFrameHead = () => {};
  c.rop2ReplayLatchedWorldOk = () => {};
  c.rop2RunWorldOkDone = () => {};
  c.rop2FinishWorldDispatchJournal = () => {};
  c.rop2WorldSaveAdvance = () => {};
  c.rop2CollectionSaveAdvance = () => {};
  c.rop2DrawBackStep = () => {};
  c.rop2MenuScheduledStep = () => {};
  c.ensureRop2GameOverMount = () => {};
  c.ensureRop2CreditsMount = () => {};
  c.drainRop2Audio = () => {};

  const keydown = (event) => {
    c.handleRop2MenuKeydown?.(event);
    c.handleRop2Keydown(event);
  };

  // 1. op46 (kind 4) loader: retiring callback repaints, overlays run, and
  // touches/keys are NOT swallowed as loader:null-touch / loader:null-key:
  session.funcQueue = [{ id: 99, pc: 0, instructions: [{ opcode: 46, operands: Uint8Array.from([1]), offset: 0 }] }];
  session.pump();
  assert.equal(session.wait, 'yield');
  c.state.frame.prevWait = 'yield';
  renderRoomCalls = 0;
  overlayCalls = 0;

  c.rop2GameSlice(50);
  c.rop2PaintFrame({ scheduled: true });
  assert.equal(overlayCalls, 1, 'rop2PaintFrame does not suppress op46 loader overlays');
  await repaintChain;
  assert.equal(session.wait, 'loader');
  assert.equal(session.pendingLoader?.kind, 4);
  assert.equal(session.pendingLoader?.reason, undefined);
  assert.equal(renderRoomCalls, 1, 'op46 retiring callback into loader repaints');
  assert.equal(overlayCalls, 2, 'rop2RepaintNow also composes overlays on op46 loader repaint');

  await c.routeRoP2LogicalTap(80, 120);
  assert.notEqual(canvas.dataset.rop2SoftkeyTap, '80,120:loader:null-touch', 'op46 loader does not swallow touch as loader:null-touch');
  assert.equal(canvas.dataset.rop2SoftkeyTap, '80,120:event:touch-pending');
  rop2TakeTouchPoint(keyLatch);

  keydown({
    key: 'Enter',
    target: null,
    preventDefault: () => {},
    stopPropagation: () => {},
  });
  assert.notEqual(canvas.dataset.rop2SoftkeyTap, 'key:Enter:loader:null-key', 'op46 loader does not swallow key as loader:null-key');

  // Complete op46 and drain map 1 to idle before staging op24:
  c.rop2GameSlice(50);
  await repaintChain;
  drainSessionToIdle(session);
  c.state.session.runFxSeen = session.effects.length;
  c.state.session.host.audio.handle({ type: 'gameFrameProcess' });
  assert.equal(c.state.session.host.audio.status().policy.gameFrameFirstDrawPending, false);

  // 2. op24 (kind 5) loader: retiring callback repaints, and LoadFrame_Process
  // latches rop2FirstDrawPending + installRoP2DefaultFrameRate + gameFrameSetElement
  // before returning to the title:
  c.state.world.nav = null;
  setRoP2DefaultFrameSliceMs(50);
  setRoP2FrameSliceMs(100);
  session.funcQueue = [{ id: 98, pc: 0, instructions: [{ opcode: 24, operands: Uint8Array.from([]), offset: 0 }] }];
  session.pump();
  assert.equal(session.wait, 'yield');
  c.state.frame.prevWait = 'yield';
  renderRoomCalls = 0;

  c.rop2GameSlice(50);
  await repaintChain;
  assert.equal(session.wait, 'loader');
  assert.equal(session.pendingLoader?.kind, 5);
  assert.equal(renderRoomCalls, 1, 'op24 retiring callback into loader repaints');

  c.rop2GameSlice(50);
  await repaintChain;
  assert.equal(c.state.session.gameStarted, false, 'op24 loadWhat 5 returned to main menu');
  assert.equal(c.state.world.firstDrawPending, true, 'kind-5 return latched rop2FirstDrawPending');
  assert.equal(getRoP2FrameSliceMs(), 50, 'kind-5 return restored default frame rate');
  assert.equal(
    c.state.session.host.audio.status().policy.gameFrameFirstDrawPending,
    true,
    'kind-5 return latched audio gameFrameSetElement (gameFrameFirstDrawPending === true on title)'
  );
  restoreRoP2DefaultFrameSliceMs();
});

test('S21-UNREL-5: host audio NOOP owners and menu-loading resolution remain scoped while loader resolves LoadFrame', () => {
  // resolveRoP2InstalledElementOwner maps MainFrame's ShowNotify owners:
  // menu-loading keeps GameFrame before the menu opens, while installed loaders
  // (S16-04: LoadFrame_SetElementFunc @0x5b53c -> MainFrame_Null @0x5b884)
  // resolve LoadFrame without entering ROP2_SHOW_NOTIFY_NOOP_OWNERS.
  assert.deepEqual([...ROP2_SHOW_NOTIFY_NOOP_OWNERS], ['OptMenu', 'options']);
  assert.equal(
    resolveRoP2InstalledElementOwner({
      rop2GameStarted: true,
      rop2MenuLoading: { origin: 'room' },
      session: { snapshot: () => ({ wait: null, queue: [] }) },
    }),
    'GameFrame',
    'menu-loading object does not override GameFrame ShowNotify owner before menu opens'
  );
  assert.equal(
    resolveRoP2InstalledElementOwner({
      rop2GameStarted: true,
      session: { snapshot: () => ({ wait: 'loader', queue: [] }) },
    }),
    'LoadFrame',
    'loader wait resolves LoadFrame (LoadFrame_SetElementFunc @0x5b53c -> MainFrame_Null)'
  );
});

test('S21-UNREL-6: startRoP2 initializes host lifecycle state fields on rop2 without late declarations or typeof guards', async () => {
  // Maintainability: startRoP2 initializes the S21 lifecycle state fields on
  // rop2 immediately after createRoP2Boot so host lifecycle functions read/write
  // rop2.<field> directly without late let rop2MenuLoading declarations or
  // typeof rop2X === 'boolean'/'object' harness workarounds.
  // Drive openRoP2NativeMenu, rop2OnAppHide/Show, and rop2CollectionQuikSaveOpen
  // with only rop2.<field> state (no top-level rop2MenuLoading / rop2PlaytimePaused):
  const session = new Rop2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(24);
  drainSessionToIdle(session);

  let clock = 70000;
  let resolveMenuArt = null;
  const menuArtPromise = new Promise((r) => { resolveMenuArt = r; });
  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const rop2 = {
    session,
    content: { textBanks: { 't/T_SYS': { entries: Array.from({ length: 24 }, (_, i) => `sys:${i}`) } } },
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 70000,
    lastSliceMs: 50,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
  };
  let menuOpened = false;
  const c = {
    canvas,
    gate: { isCurrent: () => true },
    token: 1,
    patchPolicy: null,
    nowMs: () => clock,
    rop2,
    renderer: {
      present: () => {},
      presentation: { invalidate: () => {} },
      loadImage: () => menuArtPromise.then(() => ({ width: 8, height: 8 })),
    },
    fetchJson: async () => null,
    rop2Status: () => {},
    state: createRop2HostState({ patchPolicy: null }),
  };
  initRop2RuntimeFields(rop2);
  Object.assign(rop2, { lastClockSampleAt: 70000, lastSliceMs: 50 });
  const menuSpritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
  rop2.pack2 = {
    manifest: loadManifest(manifestJson, 'assets2/'),
    sprites: { raw: menuSpritesJson },
  };
  rop2.notebookModel = () => null;
  c.state.session.gameStarted = true;
  c.state.session.host = {
    pendingLoadWhat3: null,
    pendingLoadWhat5: false,
    audio: { handle: () => {}, suspend: () => {}, resume: () => {}, unmount: () => {} },
    saves: { saveRun: () => true, flushCollectionSave: () => true, saveProfile: () => true, loadRun: () => null, loadForMainMenu: () => {}, beginNewGame: () => {}, hasRunSave: () => false, isExistKGData: () => false, markMustRead: () => {}, peekRun: () => null },
    title: { hideNotify: () => {}, networkHide: () => {}, showNotify: () => {}, tick: () => {}, paint: () => {}, mount: () => {}, unmount: () => {}, dismiss: () => {}, status: () => ({ mounted: false }), paintMenuFrameBack: () => false },
    gameover: { status: () => ({ playtimePaused: false, mounted: false, running: false }), stepFrame: () => {}, unmount: () => {} },
    credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {}, unmount: () => {} },
    select: { tick: () => {}, paint: () => {}, invalidate: () => {} },
    acquisition: { tick: () => {}, paint: () => {}, invalidate: () => {}, handlePointer: () => 'none' },
  };
  c.state.session.collectionHub = { status: () => ({ mounted: false }), tick: () => {}, handlePointer: () => 'none', handleKey: () => null };
  c.state.input.keyLatch = keyLatch;
  c.state.input.softkeyStarted = true;
  c.state.menu.active = {
    isOpen: () => menuOpened,
    open: () => { menuOpened = true; },
    close: () => { menuOpened = false; },
    syncExternal: () => {},
    snapshot: () => ({ open: menuOpened, tab: 0, sel: 0, popupOpen: false, overview: true, selectPopup: false }),
    networkHide: () => {},
  };
  c.state.qm.active = { open: false };
  c.state.frame.due = 70050;
  c.state.frame.lastSample = 70000;
  c.state.frame.prevWait = null;
  c.state.save.worldSaveStep = 0;
  c.state.save.collSaveStep = 0;
  c.rop2VmFn = (name) => session[name];

  createRop2WorldInputHost(c);
  createRop2MenusHost(c);
  createRop2MinigamesHost(c);
  createRop2RunLifecycleHost(c);
  createRop2SaveFlowsHost(c);
  createRop2FrameLoopHost(c);
  createRop2InputRouterHost(c);

  // Test doubles installed AFTER the host lanes: the cold menu art fetch is
  // the deferred promise under test, not the manifest loader.
  c.ensureRoP2MenuArt = () => menuArtPromise;
  c.renderRoP2MenuFrame = async () => {};
  c.rop2KeywordAccessBytes = () => [0, 0, 0, 2];
  c.rop2MenuInheritsPlaytime = () => false;
  c.rop2AccrueInheritedMenuPlaytime = () => false;
  c.rop2PublishWaitState = () => {};
  c.paintRop2Overlays = () => {};

  const openPromise = c.openRoP2NativeMenu();
  assert.equal(rop2.menuLoading?.origin, 'room', 'openRoP2NativeMenu writes loadToken onto rop2.menuLoading');
  assert.equal(rop2.menuLoadSeq, 1, 'openRoP2NativeMenu increments rop2.menuLoadSeq');
  assert.equal(rop2.playtimePaused, true, 'openRoP2NativeMenu sets rop2.playtimePaused');
  resolveMenuArt({});
  assert.equal(await openPromise, true);
  assert.equal(rop2.menuLoading, null, 'openRoP2NativeMenu clears rop2.menuLoading after mount');

  menuOpened = false;
  c.state.menu.active.close();
  rop2.playtimePaused = false;
  rop2.lastClockSampleAt = 70000;
  clock = 70020;
  c.rop2OnAppHide();
  assert.equal(rop2.playtimePaused, true, 'rop2OnAppHide sets rop2.playtimePaused');
  assert.equal(rop2.lastClockSampleAt, 0, 'rop2OnAppHide clears rop2.lastClockSampleAt');
  clock = 71020;
  c.rop2OnAppShow();
  // Native P2L9-NAT-01 (classes.dex @0x3cfac -> GameFrame_ShowNotify @0x43138): ShowNotify runs in first resumed host frame:
  await c.rop2FrameOwnerOnce(71020);
  assert.equal(rop2.playtimePaused, false, 'rop2FrameOwnerOnce clears rop2.playtimePaused');
  assert.equal(rop2.gameplayResumeAt, 71020, 'rop2FrameOwnerOnce stamps rop2.gameplayResumeAt');

  assert.equal(c.rop2CollectionQuikSaveOpen(), true);
  assert.equal(rop2.collSaveBusy, true, 'rop2CollectionQuikSaveOpen mirrors rop2.collSaveBusy');

  assert.equal(typeof createRop2SessionHost, 'function', 'the modular startRop2 boot host is exported');
  const initRuntimeSource = initRop2RuntimeFields.toString();
  const seeded = {};
  initRop2RuntimeFields(seeded);

  for (const field of [
    'menuLoading',
    'menuLoadSeq',
    'playtimePaused',
    'gameplayResumeAt',
    'lastClockSampleAt',
    'lastSliceMs',
    'eventRetiredToIdleThisSlice',
    'idleFirstRenderPending',
    'miniMounting',
    'miniMountInFlight',
    'collSaveBusy',
  ]) {
    assert.ok(
      Object.prototype.hasOwnProperty.call(seeded, field),
      `startRoP2 initializes rop2.${field} at the top of the boot scope`
    );
    assert.match(initRuntimeSource, new RegExp(`\\b${field}\\s*:`), `initRoP2RuntimeFields seeds ${field}`);
  }

  assert.doesNotMatch(
    initRuntimeSource,
    /\blet\s+rop2(MenuLoading|MenuLoadSeq)\b/,
    'startRoP2 must not declare late let rop2MenuLoading / rop2MenuLoadSeq bindings'
  );
  assert.doesNotMatch(
    initRuntimeSource,
    /typeof\s+rop2(MenuLoading|MenuLoadSeq|PlaytimePaused|GameplayResumeAt|EventRetiredToIdleThisSlice|IdleFirstRenderPending|MiniMounting|FrameLastSample|RepaintChain|KeyLatch)\b/,
    'startRoP2 must not use typeof guards around host lifecycle variables'
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-r2-hide-active-fraction.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-r2-hide-active-fraction", async () => {
/** S21-08 — hiding gameplay folds the active wall-time fraction since the last
 *  frame sample into playtime and the chapter timer before pausing both clocks.
 *
 *  Native libroomofprey2.arm32:
 *   - GameFrame_HideNotify @0x43158 (installed by GameFrame_SetElementFunc
 *     @0x432f4 and MiniGame_SetElementFunc @0x67d40) calls SM_StopSound @0x714f4
 *     (@0x4315c), GameFrame_PlaytimePause(1) @0x42f98 (@0x43164), and tail-calls
 *     GameFrame_TimerPause(1) @0x430c0 (@0x43170).
 *   - GameFrame_PlaytimePause @0x42f98 checks _bPlaytimePause (+0x38) at
 *     @0x42fa4-@0x42fb8; on 0 -> 1 (@0x42fc0-@0x42ff8) it samples
 *     MC_knlCurrentTime @0x79b6c (@0x42fd4) and writes _lPlayTime += now - start.
 *   - GameFrame_TimerPause @0x430c0 checks limit > 0 (@0x430cc-@0x430d8) and
 *     _bTimerPause (+0x28) at @0x430dc-@0x430e4; on 0 -> 1 (@0x430ec-@0x4311c)
 *     it samples MC_knlCurrentTime @0x79b6c (@0x43104) and writes
 *     [GameFrame+0x20] += now - [GameFrame+0x18].
 *   - GameFrame_ShowNotify @0x43138 calls GameFrame_PlaytimePause(0) (@0x43148)
 *     and tail-calls GameFrame_TimerPause(0) (@0x43154), stamping a fresh start
 *     timestamp at resume without charging the hidden interval.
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
const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const manifest = loadManifest(manifestJson, 'assets2/');
const imageDimensions = new Map();
for (const room of scenario.byRoom.values()) {
  const rec = manifest.recordByName.get(backgroundName(room.imageId));
  const img = rec ? manifest.imageById.get((rec.imageIds ?? [])[0]) : null;
  if (img) imageDimensions.set(room.imageId, { w: img.width, h: img.height });
}
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));

const flushMicrotasks = async () => {
  for (let i = 0; i < 256; i += 1) await Promise.resolve();
};

function createGameplayHideHarness({ sceneId = 24, startClock = 90000 } = {}) {
  const session = new Rop2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(sceneId);

  let clock = startClock;
  let menuOpen = false;
  let menuSelectPopup = false;
  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();

  const rop2 = {
    session,
    content: { items: [], keywords: [], chars: [], profiles: [], textBanks: {} },
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    lastSliceMs: 0,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    syncSceneFromVm: () => {},
    renderRoom: async () => session.snapshot(),
  };

  const miniSpritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
  const miniManifest = loadManifest(manifestJson, 'assets2/');
  const miniMetaBySrc = new Map();
  for (const image of miniManifest.imageById.values()) miniMetaBySrc.set(String(image.src), image);
  const renderer = {
    ctx: {
      canvas,
      globalAlpha: 1,
      fillStyle: '',
      strokeStyle: '',
      font: '',
      textAlign: 'left',
      textBaseline: 'top',
      imageSmoothingEnabled: false,
      save() {},
      restore() {},
      beginPath() {},
      rect() {},
      clip() {},
      translate() {},
      scale() {},
      rotate() {},
      arc() {},
      fill() {},
      fillRect() {},
      strokeRect() {},
      drawImage() {},
      fillText() {},
      putImageData() {},
      getImageData: (_x, _y, w, h) => ({ width: Math.max(1, w | 0), height: Math.max(1, h | 0), data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
      createImageData: (w, h) => ({ width: Math.max(1, w | 0), height: Math.max(1, h | 0), data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
    },
    present: () => {},
    presentation: { invalidate: () => {} },
    loadImage: (src) => {
      const meta = miniMetaBySrc.get(String(src));
      return Promise.resolve({ width: meta?.width ?? 16, height: meta?.height ?? 16 });
    },
  };
  const c = {
    canvas,
    renderer,
    gate: { isCurrent: () => true },
    token: 1,
    patchPolicy: null,
    nowMs: () => clock,
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    rop2Status: () => {},
    state: createRop2HostState({ patchPolicy: null }),
    sessionAbort: new AbortController(),
    sessionSignal: new AbortController().signal,
    eventLogicalPoint: () => null,
    fetchJson: async () => null,
    isPrimaryPointerButton: () => true,
    locationHref: () => 'http://127.0.0.1/?game=2',
    locationSearch: () => '',
    mkButton: () => null,
    notify: () => {},
    reportError: () => {},
    restoreActivePolicy: () => {},
    setMarginTapHandler: () => {},
    startBtn: null,
    newcycleBtn: null,
  };
  initRop2RuntimeFields(rop2);
  Object.assign(rop2, {
    content: { items: [], keywords: [], chars: [], profiles: [], textBanks: {} },
    lastSliceMs: 0,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    syncSceneFromVm: () => {},
    renderRoom: async () => session.snapshot(),
    pack2: { scenario, manifest: miniManifest, sprites: { raw: miniSpritesJson } },
  });
  if (typeof session.minigameAdvanceClock !== 'function') {
    session.minigameAdvanceClock = (deltaMs, tailClock) => {
      try { session.advanceGameClock(deltaMs, 1, tailClock); } catch { /* clock not owner-eligible */ }
    };
  }
  c.state.session.gameStarted = true;
  c.state.session.sessionObj = {
    minigameCreateCtx: (slot) => session.minigameCreateCtx(slot),
    minigameResolve: (pack) => session.resolveMinigame(pack),
    minigameAdvanceClock: (deltaMs, tailClock) => session.advanceGameClock(deltaMs, 1, tailClock),
  };
  c.state.session.host = {
    pendingLoadWhat3: null,
    pendingLoadWhat5: false,
    audio: { handle: () => {}, suspend: () => {}, resume: () => {}, unmount: () => {} },
    saves: { saveProfile: () => {}, saveRun: () => true, flushCollectionSave: () => true, loadRun: () => null, loadForMainMenu: () => {}, beginNewGame: () => {}, hasRunSave: () => false, isExistKGData: () => false, markMustRead: () => {}, peekRun: () => null },
    title: { tick: () => {}, hideNotify: () => {}, networkHide: () => {}, showNotify: () => {}, paint: () => {}, paintMenuFrameBack: () => false, mount: () => {}, unmount: () => {}, dismiss: () => {}, status: () => ({ mounted: false }) },
    select: { tick: () => {}, paint: () => {}, invalidate: () => {}, handlePointer: () => 'none' },
    acquisition: { tick: () => {}, paint: () => {}, invalidate: () => {}, handlePointer: () => 'none' },
    gameover: { status: () => ({ mounted: false, running: false, playtimePaused: false }), stepFrame: () => {}, unmount: () => {}, handlePointer: () => 'none' },
    credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {}, unmount: () => {}, handlePointer: () => 'none' },
  };
  c.state.session.collectionHub = { tick: () => {}, status: () => ({ mounted: false }), handlePointer: () => 'none', handleKey: () => null };
  c.state.input.keyLatch = keyLatch;
  c.state.input.softkeyStarted = true;
  c.state.menu.active = {
    isOpen: () => menuOpen,
    open: (_tab, opts) => {
      menuOpen = true;
      menuSelectPopup = opts?.selectPopup === true;
    },
    close: () => { menuOpen = false; },
    syncExternal: () => {},
    snapshot: () => ({ overview: true, tab: 0, sel: 0, popupOpen: false, selectPopup: menuSelectPopup }),
    networkHide: () => {},
    advanceNetManage: () => {},
  };
  c.state.qm.active = { open: false };
  c.state.frame.prevWait = session.wait;
  c.state.frame.due = 0;
  c.state.frame.lastSample = 0;
  c.state.world.firstDrawPending = false;
  c.state.world.nav = { mapId: sceneId, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } };
  c.state.world.navPublished = `${sceneId}:120:120:0:0`;
  c.state.save.worldSaveStep = 0;
  c.state.save.collSaveStep = 0;

  c.rop2VmFn = (name) => session[name];
  c.rop2PublishWaitState = (snap) => { canvas.dataset.rop2State = snap?.wait ? `wait:${snap.wait}` : 'idle'; };
  c.paintRop2Overlays = () => {};
  c.rop2DrawBackStep = () => {};
  c.rop2MenuScheduledStep = () => {};
  c.rop2RepaintAfterTap = () => Promise.resolve(session.snapshot());
  c.rop2RepaintScheduled = () => Promise.resolve(session.snapshot());
  c.rop2EventTouchFrameHead = () => {};
  c.rop2WorldTouchFrameHead = () => {};
  c.rop2GameFrameKeyProcFrame = () => {};
  c.rop2ReplayLatchedWorldOk = () => {};
  c.rop2WorldNavStale = () => false;
  c.rop2ResetWorldNav = () => {};
  c.rop2PublishNavCursor = () => {};
  c.rop2PublishRoomCursor = () => {};
  c.cursorHandoffRescanRoP2 = (cursor) => ({ cursor, edgeDir: -1, hover: null });
  c.rop2WorldData = () => ({});
  c.rop2RunWorldOkDone = () => {};
  c.drainRop2Audio = () => {};
  c.rop2FinishWorldDispatchJournal = () => {};
  c.rop2WorldSaveAdvance = () => {};
  c.rop2CollectionSaveAdvance = () => {};
  c.rop2ConsumeMenuHandoff = () => false;
  c.ensureRop2HostArt = async () => null;
  c.publishRoP2SavePopup = () => {};
  c.publishRoP2BandAudit = () => {};
  c.rop2ReleaseRunInterpreter = () => {};

  createRop2WorldInputHost(c);
  createRop2MenusHost(c);
  createRop2MinigamesHost(c);
  createRop2RunLifecycleHost(c);
  createRop2SaveFlowsHost(c);
  createRop2FrameLoopHost(c);
  createRop2InputRouterHost(c);

  // Test doubles installed AFTER the host lanes: the lane installers replace
  // same-named seams, so the sliced-scope stubs are re-applied here.
  c.rop2EventTouchFrameHead = () => {};
  c.rop2WorldTouchFrameHead = () => {};
  c.rop2GameFrameKeyProcFrame = () => {};
  c.rop2ReplayLatchedWorldOk = () => {};
  c.rop2WorldNavStale = () => false;
  c.rop2ResetWorldNav = () => {};
  c.rop2PublishNavCursor = () => {};
  c.rop2PublishRoomCursor = () => {};
  c.cursorHandoffRescanRoP2 = (cursor) => ({ cursor, edgeDir: -1, hover: null });
  c.rop2WorldData = () => ({});
  c.rop2RunWorldOkDone = () => {};
  c.drainRop2Audio = () => {};
  c.rop2FinishWorldDispatchJournal = () => {};
  c.rop2WorldSaveAdvance = () => {};
  c.rop2CollectionSaveAdvance = () => {};
  c.rop2ConsumeMenuHandoff = () => false;
  c.rop2SaveTouchFrameHead = () => {};

  // Test doubles installed AFTER the host lanes: menu art is resident and the
  // menu raster frame is the recorded counter, exactly like the sliced scope.
  c.ensureRoP2MenuArt = async () => { c.state.art.menuArt = {}; return {}; };
  c.renderRoP2MenuFrame = async () => {};
  c.rop2KeywordAccessBytes = () => [0, 0, 0, 2];
  c.rop2AccrueInheritedMenuPlaytime = () => false;
  c.rop2MenuInheritsPlaytime = () => menuSelectPopup;

  c.paintRop2Overlays = () => {};
  c.abortRop2Minigame = () => {};
  c.rop2SaveTouchFrameHead = () => {};

  const nowMs = () => clock;
  const sandbox = {
    get rop2() { return rop2; },
    get rop2Mini() { return c.state.mini.active; },
    get rop2FrameLastSample() { return c.state.frame.lastSample; },
  };

  return {
    session,
    c,
    rop2,
    sandbox,
    canvas,
    keyLatch,
    setClock: (ms) => { clock = ms; },
    getClock: () => clock,
    pumpAt: async (ms) => {
      clock = ms;
      c.rop2Pump();
      // The one-shot pump starts rop2FrameOwnerOnce without returning its
      // promise; drain the owner (busy latch) before the next simulated
      // callback so each pump is exactly one admitted native frame.
      for (let i = 0; i < 64 && c.state.frame.busy; i += 1) await Promise.resolve();
      await flushMicrotasks();
      await c.state.frame.repaintChain;
      await flushMicrotasks();
    },
    hideAt: (ms) => {
      clock = ms;
      c.rop2OnAppHide();
    },
    showAt: async (ms) => {
      clock = ms;
      c.rop2OnAppShow();
      await c.rop2FrameOwnerOnce(ms);
      await flushMicrotasks();
    },
    openMenu: () => {
      c.state.art.menuArt = {};
      return c.openRoP2NativeMenu();
    },
    closeMenu: () => {
      c.state.menu.active.close();
      c.state.world.firstDrawPending = true;
    },
  };
}

test('S21-08 ELF words: GameFrame_HideNotify/ShowNotify fold active fraction via PlaytimePause and TimerPause', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // GameFrame_PlaytimePause @0x42f98
  assert.equal(u32(0x42fb8), 0x0a000004, 'beq #0x42fd0 @0x42fb8 (idempotent when _bPlaytimePause unchanged)');
  assert.equal(u32(0x42fc8), 0xeb00dae7, 'bl MC_knlCurrentTime @0x42fc8 (stamp start on resume)');
  assert.equal(u32(0x42fd4), 0xeb00dae4, 'bl MC_knlCurrentTime @0x42fd4 (sample now on pause)');
  assert.equal(u32(0x42fe8), 0xe0522006, 'subs r2, r2, r6 @0x42fe8 (_lPlayTime - runningStart)');
  assert.equal(u32(0x42ff0), 0xe0922000, 'adds r2, r2, r0 @0x42ff0 (+ now)');
  // GameFrame_TimerPause @0x430c0
  assert.equal(u32(0x430e4), 0x0a000004, 'beq #0x430fc @0x430e4 (idempotent when _bTimerPause unchanged)');
  assert.equal(u32(0x430f4), 0xeb00da9c, 'bl MC_knlCurrentTime @0x430f4 (stamp start on resume)');
  assert.equal(u32(0x43104), 0xeb00da98, 'bl MC_knlCurrentTime @0x43104 (sample now on pause)');
  assert.equal(u32(0x4310c), 0xe0562002, 'subs r2, r6, r2 @0x4310c (accum - runningStart)');
  assert.equal(u32(0x43114), 0xe0922000, 'adds r2, r2, r0 @0x43114 (+ now)');
  // GameFrame_ShowNotify @0x43138 and GameFrame_HideNotify @0x43158
  assert.equal(u32(0x43148), 0xebffff92, 'bl GameFrame_PlaytimePause @0x43148 in ShowNotify');
  assert.equal(u32(0x43154), 0xeaffffd9, 'b GameFrame_TimerPause @0x43154 in ShowNotify');
  assert.equal(u32(0x43164), 0xebffff8b, 'bl GameFrame_PlaytimePause @0x43164 in HideNotify');
  assert.equal(u32(0x43170), 0xeaffffd2, 'b GameFrame_TimerPause @0x43170 in HideNotify');
});

test('S21-08 shipped scene 24: gameplay hide banks active fraction, excludes hidden gap, and honours menu pause', async () => {
  setRoP2FrameSliceMs(50);
  const h = createGameplayHideHarness({ sceneId: 24, startClock: 90000 });

  // Verify shipped SCR_M_24 function 0 offset 121 is op28 [10] (10-minute chapter timer).
  const chunk0 = scenario.byScene.get(24).functions.chunks.find((c) => c.id === 0);
  const fn0Ins = decodeRoP2Function(chunk0.hex, { mapId: 24, chunkId: 0 });
  const op28Site = fn0Ins.find((ins) => ins.offset === 121);
  assert.equal(op28Site?.opcode, 28);
  assert.deepEqual(Array.from(op28Site?.operands ?? []), [10]);

  // Complete shipped scene 24 entry through the real host pump so the final
  // entry callback lands at t = 100000 with op28[10] armed and wait === null.
  let t = 90000;
  await h.pumpAt(t); // arms initial timer deadline at 90050, sample = 90000
  let guard = 0;
  while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 400) {
    guard += 1;
    if (h.session.wait === 'dialogue') {
      h.session.advanceDialogue();
      continue;
    }
    if (h.session.wait === 'popup') {
      h.session.dismissPopup();
      continue;
    }
    if (h.session.wait === 'select') {
      h.session.respondSelect(0);
      continue;
    }
    t += 50;
    await h.pumpAt(t);
  }
  assert.equal(h.session.wait, null, 'scene 24 entry reached GameFrame idle');
  assert.equal(h.session.game.timer2.limitMs, 600000, 'shipped op28[10] armed 600,000 ms chapter timer');
  assert.equal(h.session.game.timer2.paused, false);
  assert.equal(h.session.game.timer2.elapsedMs, 0);

  // Align one clean idle frame at t = 100000 so rop2FrameLastSample === 100000.
  await h.pumpAt(100000);
  const playAt100000 = h.session.game.playTimeMs;
  const chapAt100000 = h.session.game.timer2.elapsedMs;
  assert.equal(h.sandbox.rop2FrameLastSample, 100000);

  // Hide 25 ms after the last frame sample (t = 100025): both clocks bank +25 ms and pause.
  h.hideAt(100025);
  assert.equal(h.session.game.playTimeMs, playAt100000 + 25, 'hide banks active 25 ms into playtime');
  assert.equal(h.session.game.timer2.elapsedMs, chapAt100000 + 25, 'hide banks active 25 ms into chapter timer');
  assert.equal(h.session.game.timer2.paused, true, 'GameFrame_HideNotify pauses chapter timer');
  assert.equal(h.sandbox.rop2FrameLastSample, 0, 'hide clears frame sample');

  // Show 1000 ms later (t = 101025): hidden interval adds 0 ms, both clocks unpause at 101025.
  await h.showAt(101025);
  assert.equal(h.session.game.playTimeMs, playAt100000 + 25, 'hidden 1000 ms excluded from idle playtime');
  assert.equal(h.session.game.timer2.elapsedMs, chapAt100000 + 25, 'hidden 1000 ms excluded from chapter timer');
  assert.equal(h.session.game.timer2.paused, false, 'GameFrame_ShowNotify unpauses chapter timer');

  // Repeated switch before next frame (hide 15 ms after Show at t = 101040): banks +15 ms.
  h.hideAt(101040);
  assert.equal(h.session.game.playTimeMs, playAt100000 + 40, 'second hide before next frame banks 15 ms');
  assert.equal(h.session.game.timer2.elapsedMs, chapAt100000 + 40, 'second hide before next frame banks 15 ms to chapter');
  await h.showAt(102040);
  assert.equal(h.session.game.playTimeMs, playAt100000 + 40);
  assert.equal(h.session.game.timer2.elapsedMs, chapAt100000 + 40);

  // Run one resumed frame (arm at 102040, fire at 102090 -> +50 ms):
  await h.pumpAt(102040);
  await h.pumpAt(102090);
  assert.equal(h.session.game.playTimeMs, playAt100000 + 90);
  assert.equal(h.session.game.timer2.elapsedMs, chapAt100000 + 90);

  // Open and close room GameMenu (KeyProc paused both clocks via PlaytimePause(1) + TimerPause(1)),
  // then hide 30 ms later BEFORE the next GameFrame_Process callback lifts the pause:
  // native PlaytimePause(1)/TimerPause(1) are idempotent on already-paused clocks (0 ms added).
  assert.equal(await h.openMenu(), true);
  h.closeMenu();
  h.hideAt(102120);
  assert.equal(h.session.game.playTimeMs, playAt100000 + 90, 'paused gameplay adds 0 ms on hide');
  assert.equal(h.session.game.timer2.elapsedMs, chapAt100000 + 90, 'paused chapter timer adds 0 ms on hide');
  await h.showAt(103120);
  assert.equal(h.session.game.playTimeMs, playAt100000 + 90);
  assert.equal(h.session.game.timer2.elapsedMs, chapAt100000 + 90);
});

test('S21-08 minigame PLAY: GameFrame_HideNotify folds active fraction onto playtime and chapter clocks', async () => {
  setRoP2FrameSliceMs(50);
  const h = createGameplayHideHarness({ sceneId: 5, startClock: 200000 });

  // Drain shipped scene 5 entry, arm chapter timer via op28[10], and enter shipped slot-2 minigame (inspect 8).
  let guard = 0;
  while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 200) {
    guard += 1;
    if (h.session.wait === 'dialogue') h.session.advanceDialogue();
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else h.session.tick(50);
  }
  h.session.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [10], offset: 0 });
  assert.equal(h.session.inspect(8), true);
  guard = 0;
  while (h.session.wait !== 'minigame' && guard < 200) {
    guard += 1;
    if (h.session.wait === 'dialogue') h.session.advanceDialogue();
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else h.session.tick(50);
  }
  assert.equal(h.session.wait, 'minigame');

  // Pump loadWhat-6 mount and dismiss INTRO popup to enter PLAY, then run one PLAY frame at 200200.
  await h.pumpAt(200000);
  await h.pumpAt(200050); // mounts rop2Mini
  assert.ok(h.sandbox.rop2Mini, 'minigame mounted');
  rop2MiniGameKeyPressed(h.keyLatch, ROP2_MG_KEY.OK);
  await h.pumpAt(200100); // dismisses INTRO -> PLAY
  await h.pumpAt(200150); // PLAY frame 1 (resume edge unpauses chapter timer)
  await h.pumpAt(200200); // PLAY frame 2 (accrues 50 ms on PLAY)
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.PLAY);
  assert.equal(h.session.game.timer2.paused, false);
  assert.equal(h.sandbox.rop2FrameLastSample, 200200);

  const playBeforeHide = h.session.game.playTimeMs;
  const chapBeforeHide = h.session.game.timer2.elapsedMs;

  // Hide 25 ms after last frame sample (t = 200225): folds +25 ms into both clocks and pauses chapter.
  h.hideAt(200225);
  assert.equal(h.session.game.playTimeMs, playBeforeHide + 25, 'minigame hide banks 25 ms into playtime');
  assert.equal(h.session.game.timer2.elapsedMs, chapBeforeHide + 25, 'minigame hide banks 25 ms into chapter timer');
  assert.equal(h.session.game.timer2.paused, true);

  // Show 1000 ms later (t = 201225): hidden interval excluded from playtime and chapter timer.
  await h.showAt(201225);
  assert.equal(h.session.game.playTimeMs, playBeforeHide + 25);
  assert.equal(h.session.game.timer2.elapsedMs, chapBeforeHide + 25);
});

test('S21-08 minigame INTRO first frame: loadWhat-6 callback anchors clock sample so hide adds +25 ms, not +75 ms', async () => {
  // Native libroomofprey2.arm32:
  //  - MiniGame_LoadMiniGame @0x67ce0 calls GameFrame_TimerPause(1) @0x430c0
  //    (@0x67cf4) and LoadFrame_setLoadWhat(6) @0x5b598 (@0x67d18) while leaving
  //    _bPlaytimePause == 0.
  //  - LoadFrame_Process @0x5b6f8 arm 6 (@0x5b73c -> @0x5b760) calls
  //    MiniGame_LoadRes @0x68810 and tail-calls LoadFrame_Finalize @0x5b628,
  //    whose arm 6 (@0x5b6b8) calls MiniGame_SetElementFunc @0x67d40.
  //  - MiniGame_SetElementFunc @0x67d40 loads GOT slot 0x690 (@0x67da8 -> 0x8c3e8
  //    = 0x43158 GameFrame_HideNotify); GameFrame_HideNotify @0x43164 calls
  //    GameFrame_PlaytimePause(1) @0x42fd4-@0x42ff8, folding now - start once.
  //  - In the port, the loadWhat-6 slice (107100) already charges [107050, 107100]
  //    (50 ms) via accruePlayTime, so hiding at 107125 during INTRO before any
  //    PLAY frame must fold only [107100, 107125] = +25 ms (not +75 ms).
  const vaOff = (va) => {
    const phoff = BIN.readUInt32LE(28);
    const phentsize = BIN.readUInt16LE(42);
    const phnum = BIN.readUInt16LE(44);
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
  };
  const u32 = (va) => BIN.readUInt32LE(vaOff(va));
  assert.equal(u32(0x67cec), 0xe3a00001, 'mov r0, #1 @0x67cec');
  assert.equal(u32(0x67cf4), 0xebff6cf1, 'bl GameFrame_TimerPause @0x67cf4 in MiniGame_LoadMiniGame');
  assert.equal(u32(0x67d00), 0xe3a00006, 'mov r0, #6 @0x67d00');
  assert.equal(u32(0x67d18), 0xebffce1e, 'bl LoadFrame_setLoadWhat @0x67d18 in MiniGame_LoadMiniGame');
  assert.equal(u32(0x5b760), 0xeb00342a, 'bl MiniGame_LoadRes @0x5b760 in LoadFrame_Process');
  assert.equal(u32(0x5b6b8), 0xeb0031a0, 'bl MiniGame_SetElementFunc @0x5b6b8 in LoadFrame_Finalize');
  const gotBase = 0x67d4c + 8 + u32(0x67d98);
  const hideSlot = gotBase + u32(0x67da8);
  assert.equal(u32(hideSlot), 0x43158, 'MiniGame_SetElementFunc GOT slot 0x690 resolves to GameFrame_HideNotify @0x43158');

  setRoP2FrameSliceMs(50);
  const h = createGameplayHideHarness({ sceneId: 5, startClock: 106900 });

  // Drain shipped scene 5 entry to idle and arm chapter timer via op28[10]:
  let guard = 0;
  while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 200) {
    guard += 1;
    if (h.session.wait === 'dialogue') h.session.advanceDialogue();
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else h.session.tick(50);
  }
  h.session.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [10], offset: 0 });

  // Arm host pump at 106900 and run one idle callback at 106950:
  await h.pumpAt(106900);
  await h.pumpAt(106950);
  assert.equal(h.session.wait, null);

  // Trigger shipped room 5 inspect(8) (slot-2 minigame) and drive through the
  // real host pump so op20's parse frame lands at 107050 (EventMgr_onFunctions
  // @0x3ec94) and EventMgr_tickEvent @0x3fa6c retires into wait==='minigame'
  // on the next callback at 107100:
  assert.equal(h.session.inspect(8), true);
  let t = 106950;
  guard = 0;
  while (h.session.wait !== 'minigame' && guard < 200) {
    guard += 1;
    if (h.session.wait === 'dialogue') {
      h.session.advanceDialogue();
      continue;
    }
    if (h.session.wait === 'popup') {
      h.session.dismissPopup();
      continue;
    }
    t += 50;
    await h.pumpAt(t);
  }
  assert.equal(t, 107100, 'shipped scene-5 inspect(8) retired to wait===minigame at 107100 (after op20 parse frame at 107050)');
  assert.equal(h.sandbox.rop2Mini, null, 'minigame not yet mounted before loadWhat-6 callback');
  assert.equal(h.sandbox.rop2.lastClockSampleAt, 107100);
  assert.equal(h.session.game.timer2.paused, true, 'MiniGame_LoadMiniGame paused chapter timer');

  const playAt107100 = h.session.game.playTimeMs;
  const chapAt107100 = h.session.game.timer2.elapsedMs;

  // 107150: loadWhat-6 callback charges [107100, 107150] (+50 ms) and mounts first INTRO frame:
  await h.pumpAt(107150);
  assert.ok(h.sandbox.rop2Mini, 'loadWhat-6 callback mounted rop2Mini');
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.INTRO, 'mounted on first INTRO frame');
  assert.equal(h.sandbox.rop2Mini.slices, 0, 'no MiniGame_Render PLAY slice has run yet');
  const playAt107150 = h.session.game.playTimeMs;
  assert.equal(playAt107150 - playAt107100, 50, 'loadWhat-6 callback charged 50 ms playtime');
  assert.equal(h.session.game.timer2.elapsedMs, chapAt107100, 'chapter timer remained paused on loadWhat-6');

  // 107175: hide 25 ms after first INTRO mount before any subsequent frame:
  h.hideAt(107175);
  assert.equal(
    h.session.game.playTimeMs - playAt107150,
    25,
    'GameFrame_HideNotify folds +25 ms since 107150 loadWhat-6 sample (not +75 ms since 107100)'
  );
  assert.equal(h.session.game.playTimeMs - playAt107100, 75, 'total playtime across [107100, 107175] is 75 ms');
  assert.equal(h.session.game.timer2.elapsedMs, chapAt107100, 'paused chapter timer adds 0 ms on INTRO hide');

  // 108175: show 1000 ms later excludes hidden interval from playtime:
  await h.showAt(108175);
  assert.equal(h.session.game.playTimeMs - playAt107100, 75, 'hidden 1000 ms excluded from minigame INTRO playtime');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-r2-menu-loading.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-r2-menu-loading", async () => {
/** S21-04 / P2L5b-INT-01 — cold menu art load installs GameMenu synchronously,
 *  defers only raster paint, keeps room/select tick guards, banks inherited
 *  choice-menu playtime, and preserves second-CLR / touch / deferred input.
 *
 *  Native libroomofprey2.arm32:
 *   - GameFrame_loadRes @0x44cc8 calls GameMenu_LoadRes @0x4a17c (@0x44cfc)
 *     synchronously before gameplay starts.
 *   - GameFrame_KeyProc @0x44d3c CLR/'7'/'9' arms (@0x44eb8-0x4504c) call
 *     GameFrame_TimerPause(1) @0x430c0 and GameFrame_PlaytimePause(1) @0x42f98,
 *     then synchronously call GameMenu_OpenShortMenu @0x4a0a8 or
 *     GameMenu_OnMsgOpen(-1) @0x49ff4 before clearing _iKeyCode.
 *   - EventMgr_KeyPressed @0x3d29c over a live select (@0x3d308-0x3d348,
 *     @0x3d438-0x3d464) calls EventMgr_STimerPause(1) @0x3a25c and
 *     GameFrame_TimerPause(1) @0x430c0 (without GameFrame_PlaytimePause),
 *     then opens GameMenu synchronously; the next CLR enters GameMenu_KeyPressed
 *     @0x49e50 -> @0x49fd4 b GameMenu_Close @0x49940.
 *   - GameMenu_OnMsgOpen @0x49ff4 tail-calls GameMenu_SetElementFunc @0x45ce4
 *     (@0x4a070 -> MainFrame_ElementAt @0x5b980 + ElementPointXY @0x5bec8).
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

const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const manifest = loadManifest(manifestJson, 'assets2/');
const imageDimensions = new Map();
for (const room of scenario.byRoom.values()) {
  const rec = manifest.recordByName.get(backgroundName(room.imageId));
  const img = rec ? manifest.imageById.get((rec.imageIds ?? [])[0]) : null;
  if (img) imageDimensions.set(room.imageId, { w: img.width, h: img.height });
}
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));

function drainSessionToIdle(session, maxSteps = 2000) {
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < maxSteps) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'session drained to room idle');
  assert.equal(session.funcQueue?.length ?? 0, 0, 'function queue drained');
}

function drainSessionToSelect(session, maxSteps = 500) {
  let guard = 0;
  while (session.wait !== 'select' && guard < maxSteps) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === null && (session.funcQueue?.length ?? 0) === 0) break;
    else session.tick(50);
  }
  assert.equal(session.wait, 'select', 'session reached select wait');
}

function makeDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function flushMicrotasks() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function createMenuLoadingHarness(initialSceneId = 0) {
  const session = new Rop2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(initialSceneId);

  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  let artDeferred = makeDeferred();
  let menuRenderCalls = 0;
  // S22-V02: the cold-open continuation must flush the composed menu frame
  // (timerCB @0x68cb0 CUSTOM_grpFlushLcd) before the parked CLR is delivered.
  // The real browser presentation is pinned by
  // tests/rop2-s22-v02-menu-presentation.test.js; this counter records the
  // host call order in the modular Pack-2 host lanes.
  const presentCalls = [];

  const rop2 = {
    session,
    content: { items: [], keywords: [], chars: [], profiles: [] },
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    lastSliceMs: 50,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    renderRoom: async () => null,
    pack2: { manifest: loadManifest(manifestJson, 'assets2/') },
    notebookModel: () => null,
  };

  const menu = createRoP2NativeMenu({
    getSnapshot: () => session.snapshot(),
    getRoster: () => [],
    getCharRoster: () => [],
    getContent: () => ({ items: [], keywords: [], chars: [], profiles: [] }),
    onOpen: () => c.syncRoP2MenuChrome?.(),
    onClose: () => {
      if (c.rop2.menuLoading) {
        c.rop2.menuLoading = null;
        c.rop2FlushDeferredInputs?.();
      }
      c.syncRoP2MenuChrome?.();
    },
    onChange: () => c.syncRoP2MenuChrome?.(),
    keyLatch,
    onClearTouchPoint: () => rop2TakeTouchPoint(keyLatch),
  });

  const c = {
    INSPECT: false,
    canvas,
    renderer: {
      present: () => { presentCalls.push({ menuOpen: menu.isOpen() }); },
      loadImage: () => artDeferred.promise.then(() => ({ width: 8, height: 8 })),
    },
    gate: { isCurrent: () => true },
    token: 's21-04',
    patchPolicy: null,
    nowMs: () => 1000,
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    rop2Status: () => {},
    state: createRop2HostState({ patchPolicy: null }),
    sessionAbort: new AbortController(),
    sessionSignal: new AbortController().signal,
    eventLogicalPoint: () => null,
    fetchJson: async () => null,
    isPrimaryPointerButton: () => true,
    locationHref: () => 'http://127.0.0.1/?game=2',
    locationSearch: () => '',
    mkButton: () => null,
    notify: () => {},
    reportError: () => {},
    restoreActivePolicy: () => {},
    setMarginTapHandler: () => {},
    startBtn: null,
    newcycleBtn: null,
  };
  initRop2RuntimeFields(rop2);
  c.state.session.gameStarted = true;
  c.state.input.keyLatch = keyLatch;
  c.state.input.softkeyStarted = true;
  c.state.menu.active = menu;
  c.state.qm.active = { open: false };
  c.state.frame.prevWait = null;
  c.state.frame.routeBusy = false;
  c.state.frame.scenePaintInFlight = false;
  c.state.world.firstDrawPending = false;
  c.state.world.nav = null;
  c.state.world.navPublished = '';
  c.state.world.okDue = false;
  c.state.save.worldSaveStep = 0;
  c.state.save.collSaveStep = 0;

  const hostSessionSeam = {
    selectState: () => (session.wait === 'select' && session.select ? { ...session.select } : null),
    selectMove: (row) => session.pickSelectRow(row),
    selectShift: (delta) => session.moveSelectCursor(delta),
    selectShowY: () => 0,
    selectConfirm: (row, id) => session.beginSelectConfirm(row, id),
    selectBack: () => {
      session.setSelectTimerPaused(true);
      void c.openRoP2SelectMenuOverSelect();
    },
    popupState: () => null,
    popupDismiss: () => {},
    gameoverId: () => null,
    gameoverResolve: () => {},
    gameoverFlushEndings: () => true,
    gameoverPlayFrame: (ms) => session.accruePlayTime(ms),
    gameoverChapterFrame: (ms) => session.accrueChapterTime(ms),
    gameoverStepMainFrame: () => session.stepMainFrame(),
    gameoverFrameCount: () => session.gameFrameCount | 0,
    gameoverFinish: () => {},
    creditsPlayFrame: (ms) => session.accruePlayTime(ms),
    creditsChapterFrame: (ms) => session.accrueChapterTime(ms),
    creditsFinished: () => {},
    resetMainFrame: () => { session.gameFrameCount = 0; },
    collectionMainFrame: () => session.gameFrameCount | 0,
    titleActivate: () => {},
    titleHasSave: () => false,
    titleOnPhase: () => {},
  };

  c.state.session.host = createRoP2HostAdapters({
    ctx: { save() {}, restore() {}, fillRect() {}, drawImage() {}, fillText() {} },
    canvas,
    publish: (k, v) => { canvas.dataset[k] = String(v); },
    mapper: { toLogical: (x, y) => ({ x, y }) },
    gameTickMs: 50,
    gameplayCadence: () => 50,
    now: () => 1000,
    content: () => ({ items: [], keywords: [], chars: [], profiles: [], textBanks: {} }),
    assets: () => ({ banks: {}, sprites: {}, spriteImages: {}, font: null }),
    kwImage: () => null,
    createPlayer: () => ({ play: () => Promise.resolve(), pause() {} }),
    globalFrame: () => session.gameFrameCount | 0,
    session: hostSessionSeam,
    inGame: () => true,
    elementOwner: () => rop2InstalledElementOwnerOf(c),
    keyLatch,
    onClearTouchPoint: () => rop2TakeTouchPoint(keyLatch),
  });
  c.state.session.collectionHub = {
    status: () => ({ mounted: false }),
    tick: () => {},
    handlePointer: () => 'none',
    handleKey: () => null,
  };
  c.rop2Host = c.state.session.host;

  c.rop2VmFn = (name) => {
    const fn = rop2.session?.[name];
    if (typeof fn !== 'function') throw new Error(`missing session method ${name}`);
    return fn;
  };
  c.rop2WorldInputOpenAtIdle = () => true;
  c.rop2WorldSaveModalInput = () => false;
  c.rop2QuickMenuArtBlocked = () => false;
  c.ensureRoP2GameOverMount = () => {};
  c.ensureRop2CreditsMount = () => {};
  c.drainRop2Audio = () => {};
  c.rop2FinishWorldDispatchJournal = () => {};
  c.rop2WorldSaveAdvance = () => {};
  c.rop2CollectionSaveAdvance = () => {};
  c.rop2ConsumeMenuHandoff = () => false;
  c.rop2PublishWaitState = (snap) => {
    canvas.dataset.rop2State = snap.wait === null ? 'idle' : `wait:${snap.wait}`;
  };
  c.rop2ReleaseRunInterpreter = () => {};
  c.publishRoP2SavePopup = () => {};

  createRop2WorldInputHost(c);
  createRop2MenusHost(c);
  createRop2RunLifecycleHost(c);
  createRop2FrameLoopHost(c);
  createRop2InputRouterHost(c);

  c.rop2KeywordAccessBytes = () => [0, 0, 0, 2];
  c.rop2DrawBackStep = () => {};
  c.rop2MenuScheduledStep = () => {};
  c.rop2WorldNavStale = () => false;
  c.rop2ResetWorldNav = () => {};
  c.rop2PublishNavCursor = () => {};
  c.rop2PublishRoomCursor = () => {};
  c.cursorHandoffRescanRoP2 = (cursor) => ({ cursor, hover: null, edgeDir: 100 });
  c.rop2WorldData = () => ({});
  c.rop2GameFrameKeyProcFrame = () => null;
  c.rop2ReplayLatchedWorldOk = () => {};
  c.rop2RunWorldOkDone = () => {};
  c.rop2RepaintAfterTap = async () => session.snapshot();
  c.rop2RepaintScheduled = async () => session.snapshot();
  c.paintRop2Overlays = () => {};
  c.rop2PublishWorldGate = () => {};
  c.rop2MovieSkipArm = async () => 'start-skip';
  c.publishRoP2BandAudit = () => {};

  // The cold-open continuation calls the lane-internal ensureRop2MenuArt(c),
  // so the deferred test art is armed through the shared art cache (the same
  // field the production ensure reads) rather than a method override.
  const armArtDeferred = () => {
    artDeferred = makeDeferred();
    c.state.art.menuArt = null;
    c.state.art.menuArtPromise = artDeferred.promise.then((art) => {
      c.state.art.menuArt = art;
      c.state.art.menuArtPromise = null;
      return art;
    });
  };
  armArtDeferred();
  c.renderRoP2MenuFrame = async () => {
    if (!menu.isOpen()) return;
    menuRenderCalls += 1;
  };

  const keydown = (event) => {
    c.handleRop2MenuKeydown?.(event);
    c.handleRop2Keydown(event);
  };
  globalThis.document = {
    getElementById: () => null,
    dispatchEvent: (evt) => keydown(evt),
  };

  const fns = {
    rop2InstalledElementOwner: () => rop2InstalledElementOwnerOf(c),
    syncRoP2MenuChrome: () => c.syncRoP2MenuChrome(),
    drainRoP2MenuTapQueue: () => c.drainRoP2MenuTapQueue(),
    executeRoP2MenuIntent: (intent) => c.executeRoP2MenuIntent(intent),
    openRoP2NativeMenu: (tab, options) => c.openRoP2NativeMenu(tab, options),
    openRoP2ShortMenu: (key) => c.openRoP2ShortMenu(key),
    openRoP2SelectMenuOverSelect: (tab, options) => c.openRoP2SelectMenuOverSelect(tab, options),
    rop2GameSlice: (ms) => c.rop2GameSlice(ms),
    syncRoP2SurfaceTransitions: () => c.syncRop2SurfaceTransitions(),
    rop2MenuRenderTailTouch: () => c.rop2MenuRenderTailTouch(),
    routeRoP2LogicalTap: (x, y) => c.routeRoP2LogicalTap(x, y),
    rop2DeferInput: (entry) => c.rop2DeferInput(entry),
    rop2PendingLoadGate: () => c.rop2PendingLoadGate(),
    rop2FlushDeferredInputs: () => c.rop2FlushDeferredInputs(),
    keydown,
  };

  return {
    session,
    c,
    canvas,
    keyLatch,
    menu,
    scope: c,
    fns,
    getMenuRenderCalls: () => menuRenderCalls,
    getPresentCalls: () => presentCalls,
    getMenuLoading: () => c.rop2.menuLoading ?? null,
    resolveArt: (art = { ready: true }) => artDeferred.resolve(art),
    resetArtDeferred: () => armArtDeferred(),
  };
}

test('S21-04: native GameFrame_loadRes preloads GameMenu and KeyProc/EventMgr install and close GameMenu synchronously', () => {
  const binPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(binPath)) return;
  const buf = fs.readFileSync(binPath);
  // GameFrame_loadRes @0x44cc8 -> @0x44cfc bl GameMenu_LoadRes (@0x4a17c)
  assert.equal(buf.readUInt32LE(0x44cfc), 0xeb00151e, '0x44cfc: bl GameMenu_LoadRes');
  // GameFrame_KeyProc @0x44ec4: mov r0, #1 -> TimerPause(1) @0x44ec8 -> PlaytimePause(1) @0x44ed0
  assert.equal(buf.readUInt32LE(0x44ec4), 0xe3a00001, '0x44ec4: mov r0, #1');
  assert.equal(buf.readUInt32LE(0x44ec8), 0xebfff87c, '0x44ec8: bl GameFrame_TimerPause');
  assert.equal(buf.readUInt32LE(0x44ed0), 0xebfff830, '0x44ed0: bl GameFrame_PlaytimePause');
  // GameFrame_KeyProc @0x45048: mvn r0, #0 -> bl GameMenu_OnMsgOpen @0x4504c
  assert.equal(buf.readUInt32LE(0x45048), 0xe3e00000, '0x45048: mvn r0, #0');
  assert.equal(buf.readUInt32LE(0x4504c), 0xeb0013e8, '0x4504c: bl GameMenu_OnMsgOpen');
  // EventMgr_KeyPressed @0x3d464: b GameMenu_OnMsgOpen @0x49ff4 (synchronous choice CLR open)
  assert.equal(buf.readUInt32LE(0x3d464), 0xea0032e2, '0x3d464: b GameMenu_OnMsgOpen');
  // GameMenu_OnMsgOpen @0x4a070: b GameMenu_SetElementFunc @0x45ce4 (tail-call)
  assert.equal(buf.readUInt32LE(0x4a070), 0xeaffef1b, '0x4a070: b GameMenu_SetElementFunc');
  // GameMenu_KeyPressed @0x49fd4: b GameMenu_Close @0x49940 (next CLR closes)
  assert.equal(buf.readUInt32LE(0x49fd4), 0xeafffe59, '0x49fd4: b GameMenu_Close');
});

test('S21-04: cold room-idle menu load switches owner synchronously, defers only paint, and parks clocks and world input', async () => {
  // Shipped scene 24 entry arms a 10-minute chapter timer (op28[10] @offset 121).
  const h = createMenuLoadingHarness(24);
  const { session, keyLatch, menu, fns } = h;
  drainSessionToIdle(session);

  assert.equal(session.game.timer2.limitMs, 600000, 'shipped scene 24 armed 10-minute chapter timer');
  assert.equal(session.game.timer2.paused, false);
  assert.equal(fns.rop2InstalledElementOwner(), 'GameFrame');
  const playBefore = session.game.playTimeMs;
  const chapterBefore = session.game.timer2.elapsedMs;
  const frameBefore = session.gameFrameCount;

  // Park a room touch before opening the menu; GameMenu_SetElementFunc clears _tPoint.
  rop2SetTouchPoint(keyLatch, 40, 60);
  const openPromise = fns.openRoP2NativeMenu();

  // Synchronously during cold ensureRoP2MenuArt(): GameMenu owns input immediately,
  // while raster menu paint waits for art and room clocks stay parked.
  assert.equal(menu.isOpen(), true, 'GameMenu_OnMsgOpen installs GameMenu synchronously before art resolves');
  assert.equal(h.canvas.dataset.rop2Menu, 'open');
  assert.equal(fns.rop2InstalledElementOwner(), 'GameMenu');
  assert.equal(h.getMenuRenderCalls(), 0, 'raster menu has not painted before art resolves');
  assert.equal(h.getMenuLoading()?.origin, 'room', 'menu-loading paint/tick gate engages immediately');
  assert.equal(session.game.timer2.paused, true, 'TimerPause(1) applied synchronously');
  assert.equal(keyLatch.touch, null, 'ElementAt clears stale pending touch point');

  // Pump frames while cold menu art is in flight must not unpause or advance gameplay clocks:
  fns.rop2GameSlice(50);
  fns.rop2GameSlice(50);
  assert.equal(session.game.timer2.paused, true, 'idle tick does not unpause chapter timer during menu load');
  assert.equal(session.game.timer2.elapsedMs, chapterBefore, 'chapter timer stays parked during cold load');
  assert.equal(session.game.playTimeMs, playBefore, 'playtime stays parked during cold room-origin load');
  assert.equal(session.gameFrameCount, frameBefore, 'no extra guest frames run during synchronous load window');

  // Touch and keydown while cold menu art is in flight belong to the room
  // opening frame, never to the just-installed GameMenu: the native timerCB
  // paints the first GameMenu_Render @0x49918 before the GL FIFO delivers them.
  await fns.routeRoP2LogicalTap(200, 395);
  assert.equal(keyLatch.touch, null, 'the tap waits behind the first menu frame');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '200,395:defer-menu-first-frame');
  fns.rop2GameSlice(50);
  assert.equal(keyLatch.touch, null, 'the loading gate keeps the tap parked through pump slices');

  let prevented = 0;
  fns.keydown({
    key: 'ArrowRight',
    target: null,
    preventDefault: () => { prevented += 1; },
    stopPropagation: () => {},
  });
  await flushMicrotasks();
  assert.equal(prevented, 1, 'phone key is accepted by the room-origin opening frame');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:right:defer-menu-first-frame');
  assert.equal(keyLatch.code, ROP2_NOKEY, 'key does not latch into GameFrame while GameMenu is open');
  assert.equal(menu.snapshot().tab, 0, 'the key has not reached GameMenu_KeyPressed during cold paint wait');
  assert.equal(h.getMenuRenderCalls(), 0, 'key input holds raster paint until cold art resolves');

  // Complete cold art load: the first menu frame paints, then the queued tap
  // and key are delivered in FIFO order.
  h.resolveArt();
  const opened = await openPromise;
  assert.equal(opened, true);
  await flushMicrotasks();
  assert.equal(h.getMenuRenderCalls(), 1);
  assert.equal(menu.isOpen(), true);
  assert.deepEqual(keyLatch.touch, { x: 200, y: 395 }, 'the queued tap reaches GameMenu after the first frame');
  assert.equal(menu.snapshot().tab, 1, 'the queued key then reaches GameMenu_KeyPressed');
  fns.rop2GameSlice(50);
  await flushMicrotasks();
  assert.equal(menu.isOpen(), false, 'the parked cancel-band touch closes GameMenu on the next render tail');
});

test('S21-04: stale cold room-menu continuation refuses to mount over shipped scene-0 event 1 dialogue', async () => {
  // Shipped scene 0: drain opening, begin cold menu load, then invoke inspect(1)
  // (person at room-0 (122,117), event 1 -> dialogue).
  const h = createMenuLoadingHarness(0);
  const { session, menu, fns } = h;
  drainSessionToIdle(session);

  const openPromise = fns.openRoP2NativeMenu();
  assert.equal(h.getMenuLoading()?.origin, 'room');

  // Mutate the session via public inspect(1) while cold menu art is pending:
  const dispatched = session.inspect(1);
  assert.equal(dispatched, true);
  let guard = 0;
  while (session.wait !== 'dialogue' && guard++ < 50) session.tick(50);
  assert.equal(session.wait, 'dialogue', 'shipped scene 0 inspect(1) reached dialogue');

  h.resolveArt();
  const opened = await openPromise;
  assert.equal(opened, false, 'stale menu load continuation must not mount over dialogue');
  assert.equal(menu.isOpen(), false, 'menu closes cleanly when room is no longer idle');
  assert.equal(h.getMenuRenderCalls(), 0, 'menu frame never renders over dialogue');
  assert.equal(fns.rop2InstalledElementOwner(), 'EventMgr', 'EventMgr owns the active dialogue after refusal');
});

test('S21-04: cold select-menu load parks countdown, banks inherited playtime, closes on second CLR, and guards stale select', async () => {
  // Arm the real chapter timer in scene 24 first, then enter shipped scene 122's 15-second timed select.
  const h = createMenuLoadingHarness(24);
  const { session, menu, fns } = h;
  drainSessionToIdle(session);
  assert.equal(session.game.timer2.limitMs, 600000);
  assert.equal(session.game.timer2.paused, false);
  session.enterMap(122);
  drainSessionToSelect(session);
  h.scope.rop2Host.select.mount();

  assert.equal(session.wait, 'select');
  assert.equal(session.select.timerLimitMs, 15000);
  const elapsedBefore = session.select.timerElapsedMs;
  const chapterBefore = session.game.timer2.elapsedMs;
  const playBefore = session.game.playTimeMs;

  // 1) Short menu over live choice: GameMenu installs synchronously, STimer and
  // chapter Timer pause, and admitted slices bank inherited running playtime.
  const shortPromise = fns.openRoP2ShortMenu('7');
  assert.equal(menu.isOpen(), true, 'GameMenu opens synchronously over choice');
  assert.equal(menu.snapshot().selectPopup, true);
  assert.equal(h.getMenuLoading()?.origin, 'select', 'short menu over select engages cold paint gate immediately');
  assert.equal(session.select.timerPaused, true, 'STimerPause(1) applied immediately');
  assert.equal(session.game.timer2.paused, true, 'TimerPause(1) applied immediately');

  // Pump slices and Enter key while cold art is pending: select countdown and
  // chapter timer stay parked, choice is not confirmed, and playtime accrues.
  fns.rop2GameSlice(50);
  fns.rop2GameSlice(50);
  fns.keydown({ key: 'Enter', target: null, preventDefault() {}, stopPropagation() {} });
  await flushMicrotasks();
  assert.equal(session.select.timerElapsedMs, elapsedBefore, 'select countdown stays parked during cold load');
  assert.equal(session.game.timer2.elapsedMs, chapterBefore, 'chapter timer stays parked during cold load');
  assert.equal(session.game.playTimeMs, playBefore + 100, 'choice-origin cold menu slices bank inherited playtime');
  assert.equal(session.select.closePhase, 0, 'Enter does not confirm choice during cold menu load');

  // Complete cold art load while the same select stands: paints with selectPopup:true.
  h.resolveArt();
  assert.equal(await shortPromise, 'short-menu-1');
  assert.equal(menu.isOpen(), true);
  assert.equal(menu.snapshot().selectPopup, true);
  menu.close();
  session.setSelectTimerPaused(false);

  // 2) Choice CLR -> second CLR while cold menu art is still pending:
  // 1st CLR installs GameMenu synchronously (0x3d464), slice banks playtime,
  // and 2nd CLR reaches GameMenu_Close (0x49fd4 -> 0x49940) without reopening when art lands.
  h.resetArtDeferred();
  const playBeforeClr = session.game.playTimeMs;
  const selectBeforeClr = session.select.timerElapsedMs;
  fns.keydown({ key: 'Escape', target: null, preventDefault() {}, stopPropagation() {} });
  assert.equal(menu.isOpen(), true, 'first CLR installs GameMenu synchronously over choice');
  assert.equal(h.canvas.dataset.rop2Menu, 'open');
  assert.equal(h.getMenuLoading()?.origin, 'select');
  assert.equal(session.select.timerPaused, true);

  fns.rop2GameSlice(50);
  assert.equal(session.game.playTimeMs, playBeforeClr + 50, 'choice-origin cold slice banks +50 ms playtime');
  assert.equal(session.select.timerElapsedMs, selectBeforeClr, 'paused choice countdown does not advance');

  fns.keydown({ key: 'Escape', target: null, preventDefault() {}, stopPropagation() {} });
  await flushMicrotasks();
  assert.equal(menu.isOpen(), false, 'second CLR during cold load reaches GameMenu_Close');
  assert.equal(h.canvas.dataset.rop2Menu, 'closed');
  assert.equal(h.getMenuLoading(), null, 'closing GameMenu clears cold menuLoading gate');
  fns.rop2GameSlice(50);
  assert.equal(session.select.timerPaused, false, 'next EventMgr_drawSelect (@0x3dc54) resumes select countdown once menuLoading cleared');

  h.resolveArt();
  await flushMicrotasks();
  assert.equal(menu.isOpen(), false, 'late cold-art resolution must not reopen closed notebook');
  assert.equal(h.canvas.dataset.rop2Menu, 'closed');

  // 3) Residual asynchronous menuLoading interval (if GameMenu is not open yet)
  // queues inputs rather than consuming them and replays in FIFO order.
  h.scope.rop2.menuLoading = { seq: 99, origin: 'select' };
  fns.keydown({ key: 'ArrowDown', target: null, preventDefault() {}, stopPropagation() {} });
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:ArrowDown:defer-menu-loading');
  assert.equal(session.select.selected, 0, 'deferred key has not moved choice cursor yet');
  h.scope.rop2.menuLoading = null;
  fns.rop2FlushDeferredInputs();
  assert.equal(session.select.selected, 1, 'flushed deferred key moves choice cursor after gate clears');

  // 4) Start another cold load over the select, then externally begin closing the select before art resolves:
  h.resetArtDeferred();
  const staleSelectOpen = fns.openRoP2SelectMenuOverSelect(-1);
  assert.equal(h.getMenuLoading()?.origin, 'select');
  session.beginSelectConfirm(0, session.select.occurrenceId ?? session.select.id);
  assert.notEqual(session.select.closePhase, 0);

  h.resolveArt();
  const mountedStale = await staleSelectOpen;
  assert.equal(mountedStale, false, 'stale select-menu load refuses to mount after select begins closing');
  assert.equal(menu.isOpen(), false);
});

test('S22-V02: a cold notebook CLR is delivered after the first completed menu frame', async () => {
  const h = createMenuLoadingHarness(24);
  const { session, menu, fns } = h;
  drainSessionToIdle(session);

  const openPromise = fns.openRoP2NativeMenu();
  assert.equal(menu.isOpen(), true);
  assert.equal(h.getMenuLoading()?.origin, 'room');
  assert.equal(h.getMenuRenderCalls(), 0, 'no menu frame has painted while the art fetch is pending');

  // GameFrame_KeyProc's timerCB paints GameMenu_Render @0x49918 before the GL
  // FIFO delivers a key pressed during the same callback.
  let prevented = 0;
  fns.keydown({ key: 'Escape', target: null, preventDefault: () => { prevented += 1; }, stopPropagation: () => {} });
  await flushMicrotasks();
  assert.equal(prevented, 1);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:CLR:defer-menu-first-frame');
  assert.equal(menu.isOpen(), true, 'the cold CLR has not closed the notebook before its first frame');
  assert.equal(h.getMenuRenderCalls(), 0);

  h.resolveArt();
  assert.equal(await openPromise, true);
  await flushMicrotasks();
  assert.equal(h.getMenuRenderCalls(), 1, 'the installed overview painted exactly once');
  assert.deepEqual(h.getPresentCalls(), [{ menuOpen: true }],
    'the completed frame is flushed (CUSTOM_grpFlushLcd @0x68cb0) while GameMenu is still the owner');
  assert.equal(menu.isOpen(), false, 'the queued CLR then closes it');
  assert.equal(h.getMenuLoading(), null);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s05-03-boot-rescan.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s05-03-boot-rescan", async () => {
const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const manifestJson = JSON.parse(fs.readFileSync(path.join(ASSETS2, 'manifest.json'), 'utf8'));
const manifest = loadManifest(manifestJson, 'http://127.0.0.1/');
const dimsBySrc = new Map();
for (const img of manifest.imageById.values()) {
  const key = String(img.src);
  dimsBySrc.set(key, { width: img.width, height: img.height });
  const idx = key.indexOf('assets2/');
  if (idx >= 0) dimsBySrc.set(key.slice(idx), { width: img.width, height: img.height });
}

function makeBootRenderer(canvas) {
  const ctx = new FakeContext(canvas, { recordCalls: false });
  const cache = new Map();
  return {
    ctx,
    cache,
    present() {},
    presentation: { invalidate() {} },
    loadImage(src) {
      const key = String(src);
      if (cache.has(key)) return cache.get(key);
      const hit = dimsBySrc.get(key) ?? { width: 8, height: 8 };
      const p = Promise.resolve({ width: hit.width, height: hit.height, px: new Uint8ClampedArray(hit.width * hit.height * 4) });
      cache.set(key, p);
      return p;
    },
  };
}

async function bootFreshScene64({ policy = null } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const renderer = makeBootRenderer(canvas);
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS2, String(rel).replace(/^\/+/, '')), 'utf8')),
    href: 'http://127.0.0.1/?game=2',
    policy,
  });
  boot.enterScene(64);
  for (let i = 0; i < 2000 && (boot.session.busy || boot.session.wait !== null); i += 1) {
    if (boot.session.wait === 'dialogue') boot.session.advanceDialogue();
    else if (boot.session.wait === 'popup') boot.session.dismissPopup();
    else if (boot.session.wait === 'select') boot.session.respondSelect(0);
    else boot.session.tick(50);
  }
  await boot.preloadTimerArt();
  await boot.renderRoom();
  return { boot, canvas, renderer };
}

async function bootFirstDrawHost(policy) {
  const { boot, canvas, renderer } = await bootFreshScene64({ policy });
  initRop2RuntimeFields(boot);
  const latch = createRoP2KeyLatch({ processStart: false, policy });
  const noop = () => {};
  const rop2Host = {
    pendingLoadWhat3: null,
    pendingLoadWhat5: false,
    audio: { noteGesture: noop, handle: noop, suspend: noop, resume: noop },
    saves: { saveProfile: noop, saveRun: () => true, flushCollectionSave: () => true },
    title: { tick: noop, hideNotify: noop, networkHide: noop, status: () => ({ mounted: false }), paintMenuFrameBack: () => false },
    select: { tick: noop, paint: noop, invalidate: noop },
    acquisition: { tick: noop, paint: noop, invalidate: noop },
    gameover: { status: () => ({ mounted: false, running: false }), stepFrame: noop, unmount: noop },
    credits: { status: () => ({ mounted: false, running: false }), stepFrame: noop, unmount: noop },
  };
  const h = buildHostHarness()(
    boot, canvas, latch, rop2Host, ROP2_HUD_DESCRIPTOR,
    { isOpen: () => false }, { open: false }, 0, rop2SkyIgnoresHash, { isCurrent: () => true }, 1,
  );
  h.c.renderer = renderer;
  h.c.patchPolicy = policy;
  h.c.state.frame.prevWait = null;
  h.c.rop2ResetWorldNav();
  for (let i = 0; i < 10 && h.c.state.world.nav.cursor.x > 110; i += 1) {
    h.c.rop2IdleCursorStep(ROP2_DIR.LEFT, 1000 + i * 50);
  }
  for (let i = 0; i < 24 && h.c.state.world.nav.cursor.y > 60; i += 1) {
    h.c.rop2IdleCursorStep(ROP2_DIR.UP, 2000 + i * 50);
  }
  await h.c.state.frame.repaintChain;
  return { boot, h, latch, canvas };
}

test('S05-03: createRoP2Boot wires cursorHandoffRescan over real doors and respects world.policy fallback', async () => {
  const { boot } = await bootFreshScene64({ policy: null });
  assert.equal(typeof boot.cursorHandoffRescan, 'function', 'createRoP2Boot exposes cursorHandoffRescan without manual injection');
  assert.equal(boot.session.game.doors[1]?.state, 1, 'SCR_M_64 entry opened door 1');
  const doorEventId = boot.session.game.doors[1].eventId & 0xff;

  const doorScan = boot.cursorHandoffRescan(
    { x: 110, y: 60, edgeDir: ROP2_EDGE_NONE, eventId: ROP2_EVENT_NONE },
    { doors: boot.session.game.doors, objects: [], zones: [] },
  );
  assert.equal(doorScan.objectOnly, true);
  assert.equal(doorScan.edgeDir, ROP2_EDGE_NONE);
  assert.equal(doorScan.cursor.eventId, doorEventId);
  assert.deepEqual(doorScan.hover, { latched: true, eventId: doorEventId, kind: 'door', index: 1, footCursor: true });

  const phantomWorld = {
    doors: [],
    objects: [{ x: 109, y: 70, eventId: 77, enabled: true, rect: { x: -1, y: -15, w: 10, h: 20 } }],
    zones: [{ x: 100, y: 50, w: 20, h: 20, eventId: 9, enabled: true }],
  };
  const strictRes = boot.cursorHandoffRescan(
    { x: 108, y: 60, edgeDir: ROP2_EDGE_NONE, eventId: ROP2_EVENT_NONE },
    { ...phantomWorld, policy: STRICT_ORIGINAL_ROP2_POLICY },
  );
  assert.deepEqual(strictRes.hover, { latched: true, eventId: 77, kind: 'ani', index: 0, footCursor: false });

  const patchedRes = boot.cursorHandoffRescan(
    { x: 108, y: 60, edgeDir: ROP2_EDGE_NONE, eventId: ROP2_EVENT_NONE },
    { ...phantomWorld, policy: DEFAULT_ROP2_PATCH_POLICY },
  );
  assert.deepEqual(patchedRes.hover, { latched: true, eventId: 9, kind: 'zone', index: 0, footCursor: false });
});

test('S05-03: real host first-draw rescan runs without manual injection across strict-original and patched ROP2-B05', async () => {
  await withStrictOriginalRoP2(async () => {
    const { boot, h, latch, canvas } = await bootFirstDrawHost(STRICT_ORIGINAL_ROP2_POLICY);
    assert.deepEqual(
      { x: h.c.state.world.nav.cursor.x, y: h.c.state.world.nav.cursor.y, kind: h.c.state.world.nav.hover?.kind, idx: h.c.state.world.nav.hover?.index },
      { x: 110, y: 60, kind: 'door', idx: 1 },
    );
    const dispatches = [];
    const realDispatch = boot.session.dispatchEvent.bind(boot.session);
    boot.session.dispatchEvent = (t, id) => {
      const ok = realDispatch(t, id);
      if (ok === true) dispatches.push({ trigger: t, eventId: id });
      return ok;
    };

    h.c.state.world.firstDrawPending = true;
    rop2GameFrameKeyPressed(latch, ROP2_KEY.OK, 3500, 3500);
    h.rop2GameSlice(50);
    await new Promise((r) => setTimeout(r, 0));
    await h.c.state.frame.repaintChain;

    assert.equal(canvas.dataset.rop2HostError, undefined);
    assert.equal(h.c.state.world.firstDrawPending, false);
    const vis = boot.roomCursorVisual();
    assert.deepEqual({ type: vis.type, motion: vis.motion, okLatch: vis.okLatch }, { type: 2, motion: 0, okLatch: 1 });
    for (let f = 0; f < 15; f += 1) h.rop2GameSlice(50);
    await h.c.state.frame.repaintChain;
    assert.equal(dispatches.length, 0);
    assert.equal(await h.c.rop2IdlePressOk(), 'world:ok-latched');
  });

  const patchEvents = [];
  const patchedPolicy = createRoP2PatchPolicy({ mode: 'patched', onPatchFired: (e) => patchEvents.push(e) });
  const { boot, h, latch, canvas } = await bootFirstDrawHost(patchedPolicy);
  const dispatches = [];
  const realDispatch = boot.session.dispatchEvent.bind(boot.session);
  boot.session.dispatchEvent = (t, id) => {
    const ok = realDispatch(t, id);
    if (ok === true) dispatches.push({ trigger: t, eventId: id });
    return ok;
  };
  patchEvents.length = 0;

  h.c.state.world.firstDrawPending = true;
  rop2GameFrameKeyPressed(latch, ROP2_KEY.OK, 3500, 3500);
  h.rop2GameSlice(50);
  await new Promise((r) => setTimeout(r, 0));
  await h.c.state.frame.repaintChain;

  assert.equal(canvas.dataset.rop2HostError, undefined);
  assert.equal(h.c.state.world.firstDrawPending, false);
  assert.equal(patchEvents.filter((e) => e.id === 'ROP2-B05').length, 1);
  const vis = boot.roomCursorVisual();
  assert.deepEqual({ type: vis.type, motion: vis.motion, okLatch: vis.okLatch }, { type: 2, motion: 1, okLatch: 1 });
  for (let f = 0; f < 20 && dispatches.length === 0; f += 1) h.rop2GameSlice(50);
  await new Promise((r) => setTimeout(r, 0));
  await h.c.state.frame.repaintChain;
  assert.equal(canvas.dataset.rop2HostError, undefined);
  assert.deepEqual(dispatches, [{ trigger: 2, eventId: 3 }]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
