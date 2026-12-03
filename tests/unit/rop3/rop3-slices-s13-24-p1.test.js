// Consolidated unit suite (19 source files): tests/unit/rop3/rop3-slices-s13-24-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { createRoP3AudioAdapter } from '../../../src/packs/rop3/core/audio-policy.js';
import { classifyRoP3Effect, createRoP3Boot } from '../../../src/packs/rop3/core/boot.js';
import { FAIL_SWITCH, SUC_SWITCH } from '../../../src/packs/rop3/core/minigames/contract.js';
import * as M from '../../../src/packs/rop3/core/minigames/index.js';
import * as T from '../../../src/packs/rop3/core/minigames/touch.js';
import { decodeRoP3FunctionChunk } from '../../../src/packs/rop3/core/opcode.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/core/patches/policy.js';
import { createRoP3PlayClock, decodeRunSave, defaultProfileSave, foldPlaytimeForSaveRoP3, playtimeAdvanceRoP3, playtimePauseRoP3, playtimeStartRoP3, RUN_SAVE_BYTES } from '../../../src/packs/rop3/core/saves.js';
import { loadRoP3Scenario } from '../../../src/packs/rop3/core/scenario.js';
import { getSwitchEventRop3 } from '../../../src/packs/rop3/core/state.js';
import { RoP3GameSession } from '../../../src/packs/rop3/core/vm.js';
import { rop3BattleSelectOpen, rop3BattleSolo, rop3BattleStart } from '../../../src/packs/rop3/render/battle.js';
import { ROP3_GAMEOVER_STATE } from '../../../src/packs/rop3/render/gameover.js';
import { drawRoP3Page, layoutRoP3Text } from '../../../src/packs/rop3/render/text.js';
import { ACT_BASE, createRoP3Stu, loadTouchLayouts, TOUCH_PRESS } from '../../../src/packs/rop3/resources/touch-layout.js';
import { createRoP3GameOverAdapter } from '../../../src/packs/rop3/ui/index.js';
import { ROP3_POPUP_MSG } from '../../../src/packs/rop3/ui/popup.js';
import { SAVE_STEP } from '../../../src/packs/rop3/ui/quicksave.js';
import { createRoP3SavesAdapter } from '../../../src/packs/rop3/ui/saves.js';
import { createRoP3SelectAdapter } from '../../../src/packs/rop3/ui/select.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { createRoP3RepaintHost } from '../../helpers/rop3-s04-host-repaint.js';
import { functionSource, hostContext } from '../../helpers/rop3-s18-host.js';
import { parse as __imp_0_parse } from 'acorn';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path, { dirname, resolve } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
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

// --- tests/rop3-s13-02-exit-bgm-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s13-02-exit-bgm-boundary", async () => {
/**
 * Test for S13-02: Result acknowledgement resets room BGM before the pending native loader frame.
 *
 * Native references:
 * - MiniGame_ExitMiniGame @0x7d538: sets result switch (0x7d570), pauses timers (0x7d578/0x7d580),
 *   sets _mapToLoad (0x7d598/0x7d59c), calls LoadFrame_setLoadWhat(4) (0x7d5a0) and finalizes (0x7d5a8).
 *   Makes NO audio calls.
 * - MiniGame_Render @0x7dd98: context-null guard @0x7ddd0..0x7ddd8 after Process returns immediately
 *   when touch result acknowledgement freed the minigame context. No audio or draw calls.
 * - LoadFrame_setLoadWhat @0x6d750: stores kind 4; only initializes callbacks.
 * - LoadFrame_Process @0x6d8cc: kind 4 calls GameFrame_changeFreeRes (0x6d974) and changeLoadRes (0x6d978),
 *   which reloads origin map and header.
 * - LoadFrame_Finalize @0x6d7e0: invokes EventMgr_onMsgMapLoaded (0x6d894). EventMgr_onMsgMapEvent
 *   asserts music at 0x4c448/0x4c44c after the entry script first tick.
 * - Map_eventSceneInfo @0x722c0: stamps header[4] to scene/request music at 0x722f4/0x722f8.
 */


const here = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(here, '..');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const PRODUCTION = new Set([
  'sceneMusicByte', 'drainRoP3Audio', 'resolveRoP3Minigame', 'rop3MiniStep', 'rop3GameSlice', 'rop3RenderRoomWithBand',
]);
const slices = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && PRODUCTION.has(node.id?.name)) {
    slices.set(node.id.name, APP_SRC.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

function runSlice(names, ctx) {
  const code = [...names].filter((n) => slices.has(n)).map((n) => slices.get(n)).join('\n');
  const exposed = [...names].filter((n) => slices.has(n));
  vm.runInContext(`${code}\nglobalThis.__slice = { ${exposed.join(', ')} };`,
    vm.createContext(ctx), { timeout: 10000 });
  return ctx;
}

const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8')));
const REAL_MAPS = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
const DIMS = new Map([...Array(256).keys()].map((id) => [id, { w: 275, h: 206 }]));

function realSession() {
  return new RoP3GameSession({
    maps: REAL_MAPS, sprites: [], imageDimensions: DIMS, gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
}

function makeAdapter() {
  const log = [];
  const adapter = createRoP3AudioAdapter({
    createPlayer: (src) => {
      const name = path.basename(src);
      return {
        src, loop: false, volume: 1, playing: false, preload: '',
        play() { this.playing = true; log.push(['play', name]); return Promise.resolve(); },
        pause() { this.playing = false; log.push(['pause', name]); },
        load() { log.push(['load', name]); },
      };
    },
    publish: () => {},
  });
  adapter.mount();
  return { adapter, log };
}

function reachPress() {
  const s = realSession();
  s.enterMap(39);
  for (let i = 0; i < 1000 && s.wait !== 'minigame'; i += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'closeUp') s.releaseCloseUp();
    else s.tick(50);
  }
  assert.equal(s.wait, 'minigame');
  assert.equal(s.pendingRequest.slot, 7);
  return s;
}

function createProductionContext(session, miniState) {
  const audioCalls = [];
  const draws = [];
  const { adapter } = makeAdapter();
  const audio = {
    handle(e) {
      audioCalls.push({ wait: session.wait, ...e });
      return adapter.handle(e);
    },
    poll() { adapter.poll(); },
  };
  let wall = 1000;
  const ctx = {
    canvas: { dataset: {} },
    rop3Fx: { seen: 0, lastMap: 39 },
    rop3Mini: {
      slot: miniState.slot,
      state: miniState,
      loading: false,
      clockMs: 1000,
      wallPendingMs: 0,
    },
    rop3: {
      session,
      pack3: { scenario },
      classifyEffect: classifyRoP3Effect,
      syncSceneFromVm() { draws.push('sync'); },
      renderRoom: async () => { draws.push('room'); return { roomId: session.mapId }; },
    },
    rop3Session: {
      minigameResolve: (p) => session.resolveMinigame(p),
      minigameBankClock: (ms) => session.bankRoP3Timers(ms),
      minigameAdvanceClock: (ms) => session.bankRoP3Timers(ms),
    },
    rop3Host: { audio, saves: {} },
    rop3WallNow: () => wall,
    rop3PumpWallLastMs: 1000,
    rop3PlayWallPendingMs: 0,
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3MiniKeyPressed: M.miniKeyPressed,
    rop3MiniKeyReleased: M.miniKeyReleased,
    rop3MiniTouch: M.miniTouch,
    rop3MiniFrame: M.miniFrame,
    rop3MiniTextFn: () => '',
    ROP3_MG_POPUP: M.POPUP,
    ROP3_MG_SUC_SWITCH: SUC_SWITCH,
    ROP3_MG_FAIL_SWITCH: FAIL_SWITCH,
    getSwitchEventRop3,
    disposeRoP3MiniGame() {},
    publishRoP3MiniState() {},
    publishRoP3VmState() {},
    notify() {},
    requestRoP3QuickSave() {},
    rop3ResetWorldNav() { draws.push('nav'); },
    publishRoP3RoomStats() {},
    paintRoP3HudBandFromLoop: async () => { draws.push('hud'); },
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null, collection: null },
    rop3SelectFrameNo: 0,
    rop3DialoguePaging: { pageIndex: 0 },
    syncRoP3SelectMount() {},
    rop3PublishWorld3Dispatch() {},
    rop3FinishWorldDispatchJournal() {},
    rop3PaintWaitOverlays() {},
    syncRoP3DialoguePaging() {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3PaintRoomAndDialogue: async () => { draws.push('dialogue'); },
  };
  runSlice(['sceneMusicByte', 'drainRoP3Audio', 'resolveRoP3Minigame', 'rop3MiniStep', 'rop3GameSlice', 'rop3RenderRoomWithBand'], ctx);
  return {
    ctx, audioCalls, draws, adapter,
    setWall(ms) { wall = ms; },
  };
}

test('S13-02: scene 39 Press minigame result acknowledgement does not stop BGM6 before the loader frame', async () => {
  // In shipped scene 39, BGM 6 was started by op91[6] at f0@99.
  // op23[7,255] starts minigame 7 at f0@125.
  // Scene 39 header byte 4 is 255.
  // On failure: return func 1 starts with op91[5] at offset 0 (BGM becomes 5 on loader frame).
  // On success: return func 2 starts with op91[255] at offset 0 (BGM becomes null on loader frame).
  for (const success of [false, true]) {
    const s = realSession();
    s.enterMap(39);
    s.funcQueue.length = 0;
    s.wait = null;
    s.effects.length = 0;

    const { adapter, log } = makeAdapter();
    adapter.handle({ type: 'opcode', opcode: 91, operand: 6 });
    assert.equal(adapter.status().bgmId, 6, 'room BGM 6 playing before minigame');

    s.wait = 'minigame';
    s.pendingRequest = { type: 'minigame', slot: 7 };

    const ctx = {
      canvas: { dataset: {} },
      rop3Fx: { seen: 0, lastMap: 39 },
      rop3Mini: { slot: 7, state: { done: false, success } },
      rop3: { session: s, classifyEffect: classifyRoP3Effect, pack3: { scenario }, syncSceneFromVm() {} },
      rop3Session: { minigameResolve: (pack) => s.resolveMinigame(pack) },
      rop3RenderRoomWithBand: async () => {},
      rop3ResetWorldNav() {},
      disposeRoP3MiniGame() {},
      ROP3_MG_SUC_SWITCH: SUC_SWITCH,
      ROP3_MG_FAIL_SWITCH: FAIL_SWITCH,
      getSwitchEventRop3,
      rop3Host: { audio: adapter, saves: {} },
      requestRoP3QuickSave() {},
      publishRoP3VmState() {},
      notify() {},
      rop3SliceBusy: false,
      rop3GameStarted: true,
      rop3RoomWallPendingMs: 50,
      rop3RoomWallFracMs: 0,
      rop3Shell: { menu: null, leaf: null, collection: null },
      rop3SelectFrameNo: 0,
      rop3DialoguePaging: { pageIndex: 0 },
      syncRoP3SelectMount() {},
      rop3PublishWorld3Dispatch() {},
      rop3FinishWorldDispatchJournal() {},
      rop3PaintWaitOverlays() {},
      syncRoP3DialoguePaging() {},
      rop3ConsumeMainMenuHandoff: () => false,
      rop3PaintRoomAndDialogue: async () => {},
    };

    runSlice(['sceneMusicByte', 'drainRoP3Audio', 'resolveRoP3Minigame', 'rop3GameSlice'], ctx);
    log.length = 0;

    // Acknowledgement callback (ExitMiniGame @0x7d538):
    // APK behaviour: exit callback sets result bit, pauses timers, requests loader 4 and finalizes.
    // It makes NO audio calls. Inherited BGM 6 continues playing!
    await ctx.__slice.resolveRoP3Minigame(ctx.rop3Mini.state);

    assert.equal(s.wait, 'loader', 'VM is waiting for the loader frame');
    assert.equal(adapter.status().bgmId, 6, 'BGM 6 must continue playing during acknowledgement (no early stop)');
    assert.equal(adapter.status().policy.requestedBgmIdx, 6, 'requested BGM remains 6 during acknowledgement');

    // Next frame (LoadFrame_Process @0x6d8cc):
    // The kind-4 loader frame reloads map resources and executes the return entry script.
    await ctx.__slice.rop3GameSlice();
    if (success) {
      assert.equal(adapter.status().bgmId, null, 'success branch func 2 op91[255] stops BGM on the loader frame');
      assert.equal(adapter.status().policy.requestedBgmIdx, -1, 'header 255 and func 2 assert silence');
    } else {
      assert.equal(adapter.status().bgmId, 5, 'failure branch func 1 op91[5] starts BGM 5 on the loader frame');
      assert.equal(adapter.status().policy.requestedBgmIdx, 5, 'func 1 asserts BGM 5');
    }
  }
});

test('S13-02: production rop3MiniStep -> rop3GameSlice touch result acknowledgement retains BGM6 until loader frame', async () => {
  for (const input of ['keyboard', 'touch']) {
    const s = reachPress();
    const mini = M.createMiniGame(7, { nowMs: 1000, rng: () => 0 });
    const h = createProductionContext(s, mini);

    // Initial scene 39 music is BGM 6 (from op91[6] at f0@99)
    h.ctx.drainRoP3Audio();
    assert.equal(h.adapter.status().bgmId, 6, 'scene 39 starts with BGM 6');

    // Press OK to start timer countdown
    h.ctx.rop3MiniStep({ type: 'key', key: M.KEY.OK });
    assert.equal(h.ctx.rop3Mini.state.popup, 'play');

    // Run to 8000ms timeout
    h.ctx.rop3Mini.wallPendingMs = 8000;
    h.ctx.rop3RoomWallPendingMs = 8000;
    h.setWall(9000);
    h.ctx.rop3PumpWallLastMs = 9000;
    await h.ctx.rop3GameSlice();
    assert.equal(h.ctx.rop3Mini.state.popup, 'failure', 'failure popup displayed after 8s expiry');

    h.audioCalls.length = 0;
    h.draws.length = 0;

    // Acknowledge failure popup:
    // Native MiniGame_ExitMiniGame @0x7d538 and MiniGame_Render @0x7dd98:
    // result switch set, timers paused, origin staged, loadWhat 4 requested, finalize frees context.
    // Zero audio calls made, zero room draws. BGM 6 remains playing throughout acknowledgement!
    if (input === 'keyboard') {
      h.ctx.rop3MiniStep({ type: 'key', key: M.KEY.OK });
    } else {
      h.ctx.rop3MiniStep({ type: 'touch', act: -1 });
      h.ctx.rop3Mini.wallPendingMs = 50;
      h.ctx.rop3RoomWallPendingMs = 50;
      h.setWall(9050);
      h.ctx.rop3PumpWallLastMs = 9050;
      await h.ctx.rop3GameSlice();
    }

    assert.equal(s.wait, 'loader', 'session is waiting for loader');
    assert.equal(h.adapter.status().bgmId, 6, 'S13-02: touch result acknowledgement must retain BGM6 until the loader frame');
    assert.equal(h.adapter.status().policy.requestedBgmIdx, 6, 'requested BGM remains 6 during acknowledgement');
    assert.deepEqual(h.audioCalls, [], 'no acknowledgement audio calls during acknowledgement frame');
    assert.deepEqual(h.draws, [], 'no room draws during acknowledgement frame');

    // Next frame: LoadFrame_Process @0x6d8cc kind 4 / EventMgr_onMsgMapLoaded @0x6d894:
    // Swaps map resources and reloads header (scene 39 header music is 255).
    // EventMgr_onMsgMapEvent @0x4c41c executes failure entry script f1 (op91[5]),
    // and only then SM_checkAndPlayBgm @0x4c448 / SM_PlayBg @0x4c44c asserts BGM 5.
    h.audioCalls.length = 0;
    h.draws.length = 0;
    await h.ctx.rop3GameSlice();

    assert.equal(h.adapter.status().bgmId, 5, 'loader frame starts BGM 5 from failure entry f1');
    assert.equal(h.adapter.status().policy.requestedBgmIdx, 5, 'requested BGM is 5');
    assert.deepEqual(h.audioCalls, [
      { wait: 'screenFx', type: 'mapHeader', music: 255 },
      { wait: 'screenFx', type: 'opcode', opcode: 91, operand: 5 },
      { wait: 'screenFx', type: 'bgmReassert' },
    ], 'audio sequence on loader frame: mapHeader(255) -> opcode 91[5] -> bgmReassert');
    assert.deepEqual(h.draws, ['sync', 'nav', 'room', 'hud'], 'room and HUD drawn by post-loader frame');
  }
});

test('S13-02: shipped scene140 -> 141 -> 166 completes scene141 audio before its chained loader', async () => {
  // Shipped route: scene85 c5/f17 ends with op61(140); scene140 f0@95 ends
  // with op61(141); scene141 c0 routes hp0<1 to f1@6 (op61 166). Low hp0 is
  // normal data (scene82 c7/f32 subtracts 10 and continues the story).
  //
  // Native LoadFrame_Process @0x6d974/@0x6d978 swaps the map and
  // LoadFrame_Finalize @0x6d894 dispatches EventMgr_onMsgMapLoaded.
  // EventMgr_onMsgMapEvent @0x4c430 runs the destination entry and then
  // unconditionally asserts the signed _iBgmIdx at @0x4c448/@0x4c44c, after
  // Map_eventSceneInfo @0x722f4/@0x722f8 stamped scene141's header music 255.
  // The entry's request for the NEXT map (op61 166) does not cancel that
  // already-completed load's header/entry/reassert boundary.
  const scene140 = scenario.byScene.get(140);
  const scene141 = scenario.byScene.get(141);
  assert.equal(scene140.header.music, 255, 'scene140 header music byte 255');
  assert.equal(scene141.header.music, 255, 'scene141 header music byte 255');
  const entry140 = decodeRoP3FunctionChunk(scene140.functions.chunks.find((c) => c.id === 0).hex, { mapId: 140, chunkId: 0 });
  assert.deepEqual(entry140.filter((i) => i.opcode === 61).map((i) => [i.offset, ...i.operands]), [[95, 141]],
    'scene140 f0@95 requests scene141');
  const hp0Branch = decodeRoP3FunctionChunk(scene141.functions.chunks.find((c) => c.id === 1).hex, { mapId: 141, chunkId: 1 });
  assert.deepEqual(hp0Branch.filter((i) => i.opcode === 61).map((i) => [i.offset, ...i.operands]), [[6, 166]],
    'scene141 hp0<1 function1 requests scene166 at offset 6');

  const s = realSession();
  s.enterMap(140);
  assert.deepEqual([...s.game.charHp], [0, 0, 0, 0, 0], 'fresh run hp0 = 0 selects the shipped hp0<1 branch');
  const h = createProductionContext(s, M.createMiniGame(7, { nowMs: 1000, rng: () => 0 }));
  h.ctx.rop3Mini = null;
  h.ctx.rop3Fx.lastMap = undefined;
  h.ctx.drainRoP3Audio();
  // Walk scene140's shipped entry to its deferred op61(141) loader request.
  for (let i = 0; i < 3000 && s.wait !== 'loader'; i += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'closeUp') s.releaseCloseUp();
    else s.tick(50);
    h.ctx.drainRoP3Audio();
    h.ctx.rop3Host.audio.poll();
  }
  assert.equal(s.mapId, 140, 'the request frame still owns scene140');
  assert.equal(s.wait, 'loader');
  assert.equal(s._rop3Loader.targetMapId, 141);
  assert.equal(h.adapter.status().bgmId, 0, 'scene140 entry started BGM0');
  assert.equal(h.adapter.status().policy.requestedBgmIdx, 0);

  h.audioCalls.length = 0;
  h.draws.length = 0;
  // This is the scene141 LoadFrame_Process/Finalize frame: it swaps the map,
  // runs the hp0<1 entry (which requests scene166) and must still stamp and
  // reassert scene141's own header in this frame.
  await h.ctx.rop3GameSlice();

  assert.equal(s.mapId, 141, 'the loader frame swapped to scene141');
  assert.equal(s.wait, 'loader', 'scene141 entry already requested the next map');
  assert.equal(s._rop3Loader.targetMapId, 166);
  assert.equal(h.adapter.status().bgmId, null, 'scene141 header 255 stops BGM0 in its own loader frame');
  assert.equal(h.adapter.status().policy.requestedBgmIdx, -1, 'scene141 header stamps requested BGM -1');
  assert.deepEqual(h.audioCalls, [
    { wait: 'loader', type: 'mapHeader', music: 255 },
    { wait: 'loader', type: 'bgmReassert' },
  ], 'Map_eventSceneInfo stamp -> entry -> EventMgr_onMsgMapEvent reassert, even with loader166 pending');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s13-03-exit-render-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s13-03-exit-render-boundary", async () => {
/**
 * Test for S13-03: Dismissing a minigame paints the old room before the deferred loader runs.
 *
 * Native references:
 * - MiniGame_ExitMiniGame @0x7d538: arms LoadFrame kind 4 @0x7d5a0 and finalizes @0x7d5a8.
 *   Performs no drawing.
 * - MiniGame_Render @0x7dd98: context-null guard @0x7ddd0..0x7ddd8 after Process skips all
 *   drawing after Exit frees the context.
 * - LoadFrame_Render @0x6d77c: returns immediately for kind 4 (0x6d798) without drawing.
 * - The origin room is drawn for the first time by the post-loader frame (EventMgr_Render
 *   @0x4c294 or GameFrame_Render @0x5229c) after LoadFrame_Process @0x6d8cc has loaded it.
 */


const here = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(here, '..');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const PRODUCTION = new Set([
  'sceneMusicByte', 'drainRoP3Audio', 'resolveRoP3Minigame', 'rop3GameSlice', 'rop3RenderRoomWithBand',
]);
const slices = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && PRODUCTION.has(node.id?.name)) {
    slices.set(node.id.name, APP_SRC.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

function runSlice(names, ctx) {
  const code = [...names].filter((n) => slices.has(n)).map((n) => slices.get(n)).join('\n');
  const exposed = [...names].filter((n) => slices.has(n));
  vm.runInContext(`${code}\nglobalThis.__slice = { ${exposed.join(', ')} };`,
    vm.createContext(ctx), { timeout: 10000 });
  return ctx;
}

const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8')));
const REAL_MAPS = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
const DIMS = new Map([...Array(256).keys()].map((id) => [id, { w: 275, h: 206 }]));

function realSession() {
  return new RoP3GameSession({
    maps: REAL_MAPS, sprites: [], imageDimensions: DIMS, gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
}

test('S13-03: resolveRoP3Minigame does not paint the room during result acknowledgement (suppressed while wait=loader)', async () => {
  for (const success of [false, true]) {
    const s = realSession();
    s.enterMap(39);
    s.funcQueue.length = 0;
    s.wait = 'minigame';
    s.pendingRequest = { type: 'minigame', slot: 7 };

    let roomRenderCount = 0;
    let syncSceneCount = 0;
    let resetNavCount = 0;
    let dialogueRenderCount = 0;

    const adapter = createRoP3AudioAdapter({
      createPlayer: (src) => ({ src, loop: false, volume: 1, playing: false, preload: '', play() { return Promise.resolve(); }, pause() {}, load() {} }),
      publish: () => {},
    });
    adapter.mount();

    const ctx = {
      canvas: { dataset: {} },
      rop3Fx: { seen: 0, lastMap: 39 },
      rop3Mini: { slot: 7, state: { done: false, success } },
      rop3: {
        session: s,
        classifyEffect: classifyRoP3Effect,
        pack3: { scenario },
        syncSceneFromVm() { syncSceneCount += 1; },
        renderRoom: async () => { roomRenderCount += 1; return { roomId: 39 }; },
      },
      rop3Session: { minigameResolve: (pack) => s.resolveMinigame(pack) },
      publishRoP3RoomStats() {},
      paintRoP3HudBandFromLoop: async () => {},
      rop3ResetWorldNav() { resetNavCount += 1; },
      disposeRoP3MiniGame() {},
      ROP3_MG_SUC_SWITCH: SUC_SWITCH,
      ROP3_MG_FAIL_SWITCH: FAIL_SWITCH,
      getSwitchEventRop3,
      rop3Host: { audio: adapter, saves: {} },
      requestRoP3QuickSave() {},
      publishRoP3VmState() {},
      notify() {},
      rop3SliceBusy: false,
      rop3GameStarted: true,
      rop3RoomWallPendingMs: 50,
      rop3RoomWallFracMs: 0,
      rop3Shell: { menu: null, leaf: null, collection: null },
      rop3SelectFrameNo: 0,
      rop3DialoguePaging: { pageIndex: 0 },
      syncRoP3SelectMount() {},
      rop3PublishWorld3Dispatch() {},
      rop3FinishWorldDispatchJournal() {},
      rop3PaintWaitOverlays() {},
      syncRoP3DialoguePaging() {},
      rop3ConsumeMainMenuHandoff: () => false,
      rop3PaintRoomAndDialogue: async () => { dialogueRenderCount += 1; },
    };

    runSlice(['sceneMusicByte', 'drainRoP3Audio', 'resolveRoP3Minigame', 'rop3GameSlice', 'rop3RenderRoomWithBand'], ctx);

    // Result acknowledgement:
    // APK MiniGame_ExitMiniGame @0x7d538 and MiniGame_Render @0x7dd98 draw ZERO room frames.
    await ctx.__slice.resolveRoP3Minigame(ctx.rop3Mini.state);

    assert.equal(s.wait, 'loader', 'session is waiting for loader');
    assert.equal(roomRenderCount, 0, 'ZERO room renders during acknowledgement callback');
    assert.equal(syncSceneCount, 0, 'syncSceneFromVm deferred to completed loader frame');

    // Next frame (LoadFrame_Process @0x6d8cc):
    // Loader executes enterMap(39), reloading scene resources and condition chunk 0.
    // The newly installed frame owner draws for the first time.
    await ctx.__slice.rop3GameSlice();
    assert.equal(syncSceneCount, 1, 'scene synchronized on loader completion');
    assert.equal(resetNavCount, 1, 'world navigation reset on loader completion');
    assert.equal(roomRenderCount, 1, 'origin room drawn by post-loader frame owner');

    // Subsequent slices run through the screen transition to the parked dialogue
    let slices = 0;
    while (s.wait !== 'dialogue' && slices < 20) {
      await ctx.__slice.rop3GameSlice();
      slices += 1;
    }
    assert.equal(s.wait, 'dialogue', 're-entry parked on dialogue');
    assert.ok(dialogueRenderCount >= 1, 'dialogue painted when dialogue wait reached');
  }
});

test('S13-03: boot.renderRoom suppresses rendering when session.wait === "loader"', async () => {
  const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', p), 'utf8'));
  const boot = await createRoP3Boot({
    fetchJson,
    href: 'http://audit.invalid/?game=3',
  });
  boot.session.enterMap(39);
  boot.session.wait = 'loader';

  const result = await boot.renderRoom();
  assert.equal(result, null, 'renderRoom returns null while wait=loader');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s13-minigame-show-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s13-minigame-show-clock", async () => {
      const parse = __imp_0_parse;
/** S13-07: a hide/show during a minigame popup resumes the chapter/R room
 *  clocks like the APK.
 *
 * Native rule (re-derived from scratch/apk/assets/guest/libroomofprey3.arm32):
 *  - MiniGame_SetElementFunc @0x7d3d4 loads 0x50154 into the element's show
 *    callback slot (@0x7d3e8), i.e. a mounted minigame installs
 *    GameFrame_ShowNotify.
 *  - GameFrame_ShowNotify @0x50154: @0x50168/@0x5016c TimerPause(0) and
 *    @0x50170/@0x50174 RTimerPause(0) run unconditionally, BEFORE any element
 *    or popup check.
 *  - MiniGame_Render @0x7dfc8 (`ldrsb popup; cmn #1; bne @0x7dff8`) sends a
 *    popup frame straight to DrawPopUp and never reaches drawTimer(1)
 *    @0x7dfe8; it does not re-pause the room clocks either.
 *  So after a hide/show the chapter/R clocks run behind the visible intro or
 *  result card; the dwell is charged on the next bank/poll but no alarm or
 *  expiry fires during the popup.
 *
 * The port's rop3OnAppShow is the real host callback (visibilitychange /
 * pageshow / focus), extracted from src/app.js verbatim and run with a real
 * RoP3GameSession whose timers were armed by the production opcode handlers
 * (op31 chapter 300 s, op33 R 120 s) and paused by the real op23 minigame
 * launch. The matching popup-frame dwell branch of the real rop3GameSlice is
 * driven end-to-end by tests/rop3-sb03-boundaries.test.js (S13-07).
 */

const appSource = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module', range: true });

function fnSource(name) {
  const matches = [];
  (function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) matches.push(node);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  })(ast);
  assert.equal(matches.length, 1, `exactly one actual source function ${name}`);
  return appSource.slice(matches[0].start, matches[0].end);
}

function makeSession() {
  const mk = (id) => ({
    id, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    strings: { count: 0, entries: [] },
  });
  const s = new RoP3GameSession({
    maps: [mk(0), mk(1)], sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(1);
  // Production opcode handlers: chapter 300 s (44,1 = u16 LE 0x012c) style 1,
  // R timer 120 s. TimerOn arms paused; the room-idle tick resumes, exactly
  // like the native first GameFrame_Process.
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [44, 1, 1], offset: 0 });
  s.execute({ id: 0, pc: 0 }, { opcode: 33, operands: [120, 0], offset: 0 });
  s.tick(50);
  return s;
}

function launchMinigame(s) {
  // op23 preload + the deferred stage's MiniGame_LoadMiniGame pause trio
  // (TimerPause(1)/RTimerPause(1) @0x7d0xx -> eventmgr pause).
  s.execute({ id: 0, pc: 0 }, { opcode: 23, operands: [7, 0, 0], offset: 0 });
  s.tick(50);
  assert.equal(s.wait, 'minigame', 'op23 parks the VM on the minigame wait');
  assert.equal(s.game.timer2.limitMs, 300000, 'chapter clock armed');
  assert.equal(s.game.rTimer.limitMs, 120000, 'R clock armed');
  assert.equal(s.game.timer2.paused, true, 'stacked on the existing paused flag');
  assert.equal(s.game.rTimer.paused, true);
}

test('S13-07 host show resumes both room clocks while the minigame popup is up (GameFrame_ShowNotify @0x50168-@0x50174)', () => {
  const s = makeSession();
  launchMinigame(s);
  const sandbox = {
    calls: [],
    gate: { isCurrent: () => true },
    token: 7,
    rop3AppHidden: true,
    rop3PumpLastTs: 999,
    rop3FramePeriodMs: 40,
    rop3RoomWallPendingMs: undefined,
    rop3RoomWallFracMs: 0,
    rop3ShowRoomAnchorMs: null,
    performance: { now: () => 20000 },
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3Mini: { loading: false, state: { popup: 'intro' } },
    rop3PlayClock: {},
    rop3Host: { audio: { resume() { sandbox.calls.push('audio-resume'); } } },
    playtimePauseRoP3(clock, game, flag) { sandbox.calls.push(`playtime:${flag}`); },
    rop3: { session: s },
  };
  vm.createContext(sandbox);
  vm.runInContext(fnSource('rop3OnAppShow'), sandbox);
  vm.runInContext('rop3OnAppShow()', sandbox);
  assert.equal(sandbox.rop3AppHidden, false, 'the show callback ran');
  assert.equal(sandbox.rop3FramePeriodMs, 50, 'MyTimer_setTimer @0x6e5c4 menu rate');
  assert.equal(sandbox.calls[0], 'playtime:0', 'GameFrame_PlaytimePause(0) @0x50164');
  assert.equal(s.game.timer2.paused, false,
    'GameFrame_TimerPause(0) @0x50168/@0x5016c: the chapter clock runs behind the popup');
  assert.equal(s.game.rTimer.paused, false,
    'GameFrame_RTimerPause(0) @0x50170/@0x50174: the R clock runs too');
});

test('S13-07 the production pump slice charges a non-PLAY popup frame on the bank seam', () => {
  const call = appSource.indexOf('rop3Session.minigameAdvanceClock(sliceWallMs)');
  assert.ok(call > 0, 'the PLAY-frame clock call uses the slice room wall (show-anchored)');
  const branch = appSource.slice(call, call + 1400);
  assert.match(branch, /else if \(!miniStateAfter\.done\) \{[\s\S]{0,1400}?rop3\.session\.bankRoP3Timers\(sliceWallMs\);/,
    'the popup frame charges its room dwell on the bank seam (no drawTimer poll) instead of freezing the clock');
  assert.equal(/drawTimer|advanceGameClock|_pollRoP3Timer/.test(branch.split('rop3.session.bankRoP3Timers')[1] ?? ''),
    false, 'the popup branch never polls alarm/expiry');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s14-minigame-input.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s14-minigame-input", async () => {
/** S14-02: pack-3 Release minigame touch admission must follow MainFrame.
 *
 * MainFrame_setTouchPointTime @0x6e3b8 gates the Release (ids 8/9) press
 * callback on the signed _tPointX latch (0x6e3dc-0x6e3ec returns while > 0,
 * only the first admitted DOWN stores x/y and reaches the act==15000
 * MiniGame_KeyPressed(-5) at 0x6e42c-0x6e448). MainFrame_setTouchReleaseTime
 * @0x6e32c does the same for the first admitted UP (0x6e348-0x6e358) before
 * MiniGame_KeyReleased @0x78ce8. GameFrame_checkTouchPoint @0x4f808 clears
 * both latches through MainFrame_initTouchPoint @0x6e1d8 (0x6e218-0x6e224)
 * once per frame.
 *
 * The harness executes the ACTUAL host source extracted from src/app.js
 * (the same shape tests/app-rop3-minigame-host.test.js uses) and the real
 * minigame reducers, not a copy of their logic.
 */

const root = fileURLToPath(new URL('../', __TESTS_URL));
const APP = fs.readFileSync(path.join(root, 'src/packs/rop3/index.js'), 'utf8');
const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));

function cut(first, next) {
  const a = APP.indexOf(first);
  const b = APP.indexOf(next, a + first.length);
  assert.ok(a >= 0 && b > a, `extract ${first}`);
  return APP.slice(a, b);
}

function hostHarness(slot) {
  const mountSrc = cut('    function mountRoP3Minigame() {', '    function publishRoP3MiniState() {');
  const stepSrc = cut('    function rop3MiniStep(input) {', '    async function resolveRoP3Minigame(s) {');
  const upSrc = cut('    function rop3DeliverTouchUp(entry) {', '    function rop3ReleaseTrackedTouchHold(event = null) {');
  const route = APP.indexOf('    async function routeRoP3LogicalTap(');
  const ta = APP.indexOf('          const act = rop3Mini.stu ?', route);
  const tb = APP.indexOf('\n        }', ta);
  assert.ok(ta > route && tb > ta, 'the pack-3 minigame touch leg');
  const touchSrc = APP.slice(ta, tb);
  const fns = {
    canvas: { dataset: {} }, rop3: { session: { pendingRequest: { type: 'minigame', slot, backImgIdx: -1 } } },
    rop3Session: { minigameCreateCtx: () => ({ nowMs: 1000, touch: 1 }), minigameBankClock() {}, pauseRoP3Timers() {} },
    rop3WorldNav: null, rop3TouchLayouts: layouts, rop3MiniRoomEnv: () => ({}), rop3Host: { audio: { handle() {} } },
    ensureRoP3MiniArt: () => Promise.resolve({}), warmRoP3MinigameArt: () => {},
    createRoP3MiniGame: M.createMiniGame, createRoP3Stu, rop3MiniStuPages: T.stuPagesForSlot,
    rop3MiniPointTimeKey: T.pointTimePressKey, TOUCH_PRESS, ROP3_MG_KEY: M.KEY,
    rop3MiniKeyPressed: M.miniKeyPressed, rop3MiniKeyReleased: M.miniKeyReleased, rop3MiniFrame: M.miniFrame, rop3MiniTouch: M.miniTouch,
    rop3MiniTextFn: () => '', publishRoP3MiniState() {}, publishRoP3VmState() {}, resolveRoP3Minigame() {},
  };
  return new Function(...Object.keys(fns), `let rop3Mini = null;\n${mountSrc}\n${stepSrc}\n${upSrc}\nreturn {
    mount: mountRoP3Minigame, step: rop3MiniStep, get: () => rop3Mini, touchup: rop3DeliverTouchUp,
    touch: (lx, ly) => { let verdict; ${touchSrc}; return verdict; },
    tick: () => { if (!rop3Mini.loading) { rop3Mini.clockMs += 50; rop3MiniStep({ type: 'tick', nowMs: rop3Mini.clockMs, wallMs: 50 }); } },
  };`)(...Object.values(fns));
}

function outsidePoint(page) {
  for (let y = 1; y < 399; y += 11) {
    for (let x = 1; x < 239; x += 11) {
      const hit = page.zones.some((z) => x >= page.originX + z.x1 && x <= page.originX + z.x2
        && y >= page.originY + z.y1 && y <= page.originY + z.y2);
      if (!hit) return { x, y };
    }
  }
  throw new Error('no point outside the page-4 zones');
}

test('[S14-02] Release ids 8/9 admit only the first DOWN/UP per frame (_tPointX/_tReleaseX guards)', async () => {
  for (const slot of [8, 9]) {
    const host = hostHarness(slot);
    host.mount();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(host.get().loading, false, `slot ${slot} mounted`);
    // Close the INTRO with the native tap preamble.
    host.step({ type: 'key', key: -5 });
    host.tick();
    host.step({ type: 'keyup', key: -5 });
    assert.equal(host.get().state.popup, 'play');

    const page = host.get().stu.page(4);
    const zone = page.zones.find((z) => z.act === ACT_BASE && z.y1 > 0);
    assert.ok(zone, `slot ${slot}: the hold-button zone exists`);
    const lx = page.originX + (zone.x1 + zone.x2) / 2;
    const ly = page.originY + (zone.y1 + zone.y2) / 2;
    const outside = outsidePoint(page);

    // TWO admitted DOWNs before the next frame: the first (outside every
    // zone) stores x, so the second returns before KeyPressed(-5) and the
    // gauge stays 0 (ARM: key=-9999, mouse=0, gauge=0).
    assert.equal(host.touch(outside.x, outside.y), 'minigame:touch');
    assert.equal(host.touch(lx, ly), 'minigame:touch', `slot ${slot}: second DOWN is gated`);
    host.tick();
    assert.equal(host.get().state.mouseCTime, 0, `slot ${slot}: no _lMouseCTime stamp`);
    assert.equal(host.get().state.gauge, 0, `slot ${slot}: no gauge`);

    // UP -> keyboard OK -> second UP in one frame: the first UP stores
    // _tReleaseX, so the second returns; the keyboard -5 survives to the
    // frame and grants 3 (ARM: key=-5, mouse=1150, gauge=3).
    assert.equal(host.touch(lx, ly), 'minigame:touch:press');
    assert.equal(host.touchup({ id: 1, x: lx, y: ly }), true);
    host.step({ type: 'key', key: -5 });
    assert.equal(host.touchup({ id: 2, x: lx, y: ly }), true);
    host.tick();
    assert.notEqual(host.get().state.mouseCTime, 0, `slot ${slot}: the second UP did not clear the keyboard hold`);
    assert.equal(host.get().state.gauge, 3, `slot ${slot}: the keyboard hold was rendered`);
    host.step({ type: 'keyup', key: -5 });
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s14-r2-01-release-latch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s14-r2-01-release-latch", async () => {
/** S14-01: an idle Release frame keeps the touch-up latch.
 *
 * MiniGame_Process @0x7dd74 calls stuExistActCode then MainFrame_isTouchState
 * @0x6e198 (_tPointX >= 0 only, @0x6e1bc-0x6e1c4). checkTouchPoint @0x7d0f0,
 * which tails to MainFrame_initTouchPoint @0x7d1d4, runs only on that branch.
 * MainFrame_setTouchReleaseTime @0x6e350 returns while the previous signed
 * _tReleaseX is > 0, so a later short tap's UP never reaches MiniGame_KeyReleased
 * @0x78ce8. ORIGINAL-BUG P3-S14-R2-01: the hold then sticks after the finger lifts.
 *
 * The harness runs the real rop3MiniStep / rop3DeliverTouchUp extracted from
 * src/app.js and the real minigame reducers.
 */

const root = fileURLToPath(new URL('../', __TESTS_URL));
const APP = fs.readFileSync(path.join(root, 'src/packs/rop3/index.js'), 'utf8');
const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));

function cut(first, next) {
  const a = APP.indexOf(first);
  const b = APP.indexOf(next, a + first.length);
  assert.ok(a >= 0 && b > a, `extract ${first}`);
  return APP.slice(a, b);
}

function hostHarness(slot) {
  const mountSrc = cut('    function mountRoP3Minigame() {', '    function publishRoP3MiniState() {');
  const stepSrc = cut('    function rop3MiniStep(input) {', '    async function resolveRoP3Minigame(s) {');
  const upSrc = cut('    function rop3DeliverTouchUp(entry) {', '    function rop3ReleaseTrackedTouchHold(event = null) {');
  const route = APP.indexOf('    async function routeRoP3LogicalTap(');
  const ta = APP.indexOf('          const act = rop3Mini.stu ?', route);
  const tb = APP.indexOf('\n        }', ta);
  assert.ok(ta > route && tb > ta, 'the pack-3 minigame touch leg');
  const touchSrc = APP.slice(ta, tb);
  const fns = {
    canvas: { dataset: {} }, rop3: { session: { pendingRequest: { type: 'minigame', slot, backImgIdx: -1 } } },
    rop3Session: { minigameCreateCtx: () => ({ nowMs: 1000, touch: 1 }), minigameBankClock() {}, pauseRoP3Timers() {} },
    rop3WorldNav: null, rop3TouchLayouts: layouts, rop3MiniRoomEnv: () => ({}), rop3Host: { audio: { handle() {} } },
    ensureRoP3MiniArt: () => Promise.resolve({}), warmRoP3MinigameArt: () => {},
    createRoP3MiniGame: M.createMiniGame, createRoP3Stu, rop3MiniStuPages: T.stuPagesForSlot,
    rop3MiniPointTimeKey: T.pointTimePressKey, TOUCH_PRESS, ROP3_MG_KEY: M.KEY,
    rop3MiniKeyPressed: M.miniKeyPressed, rop3MiniKeyReleased: M.miniKeyReleased, rop3MiniFrame: M.miniFrame, rop3MiniTouch: M.miniTouch,
    rop3MiniTextFn: () => '', publishRoP3MiniState() {}, publishRoP3VmState() {}, resolveRoP3Minigame() {},
  };
  return new Function(...Object.keys(fns), `let rop3Mini = null;\n${mountSrc}\n${stepSrc}\n${upSrc}\nreturn {
    mount: mountRoP3Minigame, step: rop3MiniStep, get: () => rop3Mini, touchup: rop3DeliverTouchUp,
    touch: (lx, ly) => { let verdict; ${touchSrc}; return verdict; },
    tick: () => { if (!rop3Mini.loading) { rop3Mini.clockMs += 50; rop3MiniStep({ type: 'tick', nowMs: rop3Mini.clockMs, wallMs: 50 }); } },
  };`)(...Object.values(fns));
}

test('[S14-01] an idle frame keeps _tReleaseX, so the next short tap sticks the Release hold', async () => {
  const host = hostHarness(8);
  host.mount();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(host.get().loading, false);
  host.step({ type: 'key', key: -5 });
  host.tick();
  host.step({ type: 'keyup', key: -5 });
  assert.equal(host.get().state.popup, 'play');

  const page = host.get().stu.page(4);
  const zone = page.zones.find((z) => z.act === ACT_BASE && z.y1 > 0);
  assert.ok(zone, 'the hold-button zone exists');
  const lx = page.originX + Math.trunc((zone.x1 + zone.x2) / 2);
  const ly = page.originY + Math.trunc((zone.y1 + zone.y2) / 2);

  host.touch(lx, ly);
  host.tick();
  assert.equal(host.get().state.gauge, 3, 'the admitted DOWN frame starts the hold');
  assert.notEqual(host.get().state.mouseCTime, 0);
  assert.equal(host.touchup({ id: 1, x: lx, y: ly }), true);
  assert.equal(host.get().state.mouseCTime, 0, 'the UP after the consuming frame reaches KeyReleased');
  assert.ok((host.get().touchReleaseX | 0) > 0, 'that UP stores _tReleaseX');

  host.tick();
  assert.ok((host.get().touchReleaseX | 0) > 0, 'MiniGame_Process skips initTouchPoint on an idle frame');
  assert.equal(host.get().state.gauge, 3, 'the idle frame does not keep charging');
  assert.equal(host.get().state.mouseCTime, 0);

  host.touch(lx, ly);
  assert.equal(host.touchup({ id: 2, x: lx, y: ly }), true);
  assert.equal(host.get().state.keyCode, -5, 'the second UP is dropped while _tReleaseX stays positive');
  host.tick();
  assert.equal(host.get().state.mouseCTime, 1200, 'the following frame stamps the stuck OK');
  assert.equal(host.get().state.gauge, 6, 'the gauge keeps rising after the finger has lifted');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s14-r2-02-battle-close.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s14-r2-02-battle-close", async () => {
/** S14-02: the battle-choice closing frame still draws the faces.
 *
 * EventMgr_Render @0x4c174 tests +0x75 and branches to EventMgr_drawBattleSelect
 * @0x4c368. drawBattleSelect draws the listener (@0x49564), the speaker
 * (@0x495e0) and the gradient (@0x49618), then tails to EventMgr_drawSelect
 * @0x49624. Only that tail's phase-8 arm (@0x49450-@0x49468) clears +0x75.
 * The harness calls the real boot.paintBattleFrame.
 */

const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');

function stubRenderer() {
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {},
    roundRect() {}, strokeRect() {}, clearRect() {}, fillRect() {}, putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() {},
  };
  return { ctx, async loadImage(src) { return { __src: String(src), width: 16, height: 16 }; } };
}

test('[S14-02] phase 8 still draws the battle select, then clears +0x75', async () => {
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  const boot = await createRoP3Boot({ renderer: stubRenderer(), fetchJson, href: 'http://localhost/' });
  const s = boot.session;
  rop3BattleStart(s.faces3);
  const bt = s.faces3.bt;
  bt.e74 = 0;
  bt.e75 = 1;
  bt.e76 = 10;
  bt.mode = 10;
  s.faces3.slots[0] = 1;
  s.faces3.slots[1] = 4;
  s.faces3.slots[9] = -1;
  s.faces3.loaded[1] = false;
  s.faces3.cell[1] = 9;
  s.select = { closePhase: 8, id: 1 };

  const audit = boot.paintBattleFrame({});
  assert.equal(bt.e75, 0, 'drawSelect phase 8 clears +0x75 after the draws');
  assert.equal(s.faces3.cell[1], 1, 'the closing frame still steps the speaker cell');
  assert.ok(audit && (audit.missing.includes(1) || audit.drawn > 0), 'the speaker sprite call is emitted');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s14-r2-03-battle-skip.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s14-r2-03-battle-skip", async () => {
/** S14-03: '#' on a battle line draws the final face before the choice.
 *
 * EventMgr_KeyPressed @0x49760 tests +0x74 and @0x49864 calls
 * EventMgr_initBattleTextBox @0x48b10 before the skip store @0x49774.
 * initBattleTextBox @0x48b34 stores textId -1 and @0x48b54-@0x48b5c zeroes
 * MainFrame, and it leaves +0x9c alone. movieSkip opcodes 44/45 @0x49b6c
 * call EventMgr_drawText @0x48874 (not initTextBox @0x49b78). The next
 * MainFrame_Process is 1, so that draw is action 4 cell 1 and the choice
 * draw (EventMgr_drawBattleSelect @0x4949c) is action 5 cell 2, leaving
 * cell 3. The harness drives setSkipEvent, tick and paintBattleFrame.
 */

const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');
const PRIOR = 'AB';
const LINE = 'CD';
const PRIOR_PAINT = { mode: 0, opcode: 49, battleFace: false };
const BATTLE_PAINT = { mode: 10, opcode: 45, battleFace: true };

function stubRenderer() {
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {},
    roundRect() {}, strokeRect() {}, clearRect() {}, fillRect() {}, putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() {}, setTransform() {}, resetTransform() {}, clip() {}, moveTo() {}, lineTo() {},
    measureText: () => ({ width: 0 }),
  };
  return {
    ctx,
    async loadImage(src) {
      const width = 16;
      const height = 16;
      return { __src: String(src), width, height, px: new Uint8ClampedArray(width * height * 4) };
    },
  };
}

async function boot() {
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  return createRoP3Boot({ renderer: stubRenderer(), fetchJson, href: 'http://localhost/' });
}

test('[S14-03] fast-forward draws the battle face once, then the choice advances it', async () => {
  const b = await boot();
  const s = b.session;
  s.funcQueue = [];
  s.select = null;
  s.skipping = false;
  s.wait = 'dialogue';
  s.dialogue = { rawText: PRIOR, opcode: 49, mode: 0, battleFace: false, textId: 42 };
  b.paintDialogue(PRIOR, PRIOR_PAINT);
  b.paintDialogue(PRIOR, PRIOR_PAINT);
  await b.renderRoom({ animate: true });

  rop3BattleSolo(s.faces3, { a: 0, b: 1, c: 0, d: 4, e: 1, cx: 0 });
  assert.equal(s.faces3.loaded[1], true);
  assert.equal(s.faces3.cell[1], 0);
  assert.equal(s.faces3.slots[2], 4, 'talking action');
  assert.equal(s.faces3.slots[1], 5, 'resting action');

  const op87 = decodeRoP3FunctionChunk(Uint8Array.from([0x57, 0x14, 0x2c, 0x2d, 0x2e, 0x09]));
  s.funcQueue = [{ id: 5, pc: 0, instructions: op87 }];
  s.wait = 'dialogue';
  s.dialogue = { rawText: LINE, opcode: 45, mode: 10, battleFace: true, textId: 43 };
  s.skipping = false;
  b.paintDialogue(LINE, BATTLE_PAINT);
  assert.equal(s.faces3.cell[1], 1, 'the first painted battle frame leaves the speaker on cell 1');
  await b.renderRoom({ animate: true });
  assert.equal(s.faces3.cell[1], 1, 'the room paint between frames does not step the face');

  s.setSkipEvent(true);
  assert.equal(s.dialogue.textId, -1, 'initBattleTextBox @0x48b34 clears the text id at the key');
  assert.equal(s._mainFrameCount, 0, 'initBattleTextBox @0x48b5c zeroes MainFrame at the key');
  assert.equal(s.skipping, true);

  s.tick(50);
  assert.equal(s.wait, 'select', 'opcode 87 opens on this skip frame');
  assert.equal(s.faces3.bt.e75, 1);
  assert.equal(s.faces3.cell[1], 2, 'movieSkip drawText @0x49b6c draws action 4 cell 1 and leaves cell 2');
  assert.equal(s._mainFrameCount, 1, 'that draw sees MainFrame 1');

  await b.renderRoom({ animate: true });
  b.paintBattleFrame({});
  assert.equal(s.faces3.cell[1], 3, 'the choice draw at frame 1 uses action 5 cell 2 and leaves cell 3');
});

test('[S14-03] the scheduled skip slice paints the movieSkip draw and the opened choice', async () => {
  const writes = { n: 0 };
  const nop = () => {};
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save: nop, restore: nop, translate: nop, scale: nop, beginPath: nop, fill: nop, stroke: nop, rect: nop,
    roundRect: nop, strokeRect: nop,
    clearRect() { writes.n += 1; }, fillRect() { writes.n += 1; },
    putImageData() { writes.n += 1; }, drawImage() { writes.n += 1; },
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    setTransform: nop, resetTransform: nop, clip: nop, moveTo: nop, lineTo: nop, measureText: () => ({ width: 0 }),
  };
  const renderer = {
    ctx,
    async loadImage(src) { return { __src: String(src), width: 16, height: 16, px: new Uint8ClampedArray(16 * 16 * 4) }; },
  };
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  const b = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/' });
  const s = b.session;
  const host = createRoP3RepaintHost(b);
  const trace = [];
  for (const name of ['renderRoom', 'paintDialogue', 'paintBattleFrame']) {
    const orig = b[name].bind(b);
    b[name] = (...args) => { trace.push(name); return orig(...args); };
  }
  Object.assign(host.context, {
    rop3SliceBusy: false, rop3GameStarted: true, rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null }, rop3Mini: null, rop3PumpLastTs: 1000, rop3SelectFrameNo: 0,
    rop3Host: { saves: {}, audio: { poll: nop }, select: { paint() { trace.push('select.paint'); } } },
    syncRoP3SelectMount: nop, drainRoP3Audio: nop, rop3PublishWorld3Dispatch: nop,
    rop3ConsumeMainMenuHandoff: () => false, rop3FinishWorldDispatchJournal: nop, rop3Fx: {}, rop3PaintWaitOverlays: nop,
  });
  vm.runInContext(`${functionSource('rop3GameSlice')}\n${functionSource('rop3WaitKeySync')}\n${functionSource('rop3RenderRoomWithBand')}`,
    vm.createContext(host.context));

  const rawMaps = await fetchJson('maps.json');
  const scene = rawMaps.scenes.find((x) => x.id === 2);
  const ops = decodeRoP3FunctionChunk(Buffer.from(scene.functions.chunks[5].hex, 'hex'));
  assert.equal(ops.find((o) => o.offset === 94).opcode, 45, 'SCR_M_02 F5 text42 is the op45 battle line');
  assert.equal(ops.find((o) => o.offset === 101).opcode, 45, 'the next shipped line is text43');
  assert.equal(ops.find((o) => o.offset === 108).opcode, 87, 'op87 opens the battle choice right after it');
  assert.deepEqual(Array.from(ops.find((o) => o.offset === 108).operands), [20, 44, 45, 46, 9]);

  s.enterMap(2);
  s.funcQueue = [];
  s.select = null;
  s.dialogue = null;
  s.wait = null;
  s.skipping = false;
  for (const off of [66, 73, 80, 87, 94]) {
    s.execute({ id: 5, pc: 0 }, ops.find((o) => o.offset === off));
    for (let i = 0; i < 80 && s.wait === 'dialogue'; i += 1) {
      await host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
      if (i > 2 && b.completeDialogueReveal() === 'close') s.advanceDialogue();
    }
  }
  s.execute({ id: 5, pc: 0 }, ops.find((o) => o.offset === 101));
  s.funcQueue = [{ id: 5, pc: 0, instructions: ops.filter((o) => o.offset >= 108) }];
  await host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.dialogue.textId, 43);

  const skipPaints = [];
  const origSkipPaint = s.paintBattleMovieSkip;
  s.paintBattleMovieSkip = (...args) => {
    const audit = origSkipPaint?.(...args);
    skipPaints.push(audit);
    return audit;
  };
  s.setSkipEvent(true);
  assert.equal(s.skipping, true);
  trace.length = 0;
  writes.n = 0;
  s._hostFrameSeq = (s._hostFrameSeq ?? 0) + 1;
  await host.context.rop3GameSlice();

  assert.equal(host.canvas.dataset.rop3HostError, undefined);
  assert.equal(s.wait, 'select', 'op87 still opens on the skip frame');
  assert.equal(s.skipping, false);
  assert.ok(trace.includes('paintBattleFrame'), 'S14-03: the skip frame must paint the newly opened battle choice');
  assert.ok(writes.n > 0, 'the skip frame writes the canvas');
  assert.equal(s.faces3.cell[1], 3, 'movieSkip drawText @0x49b6c (cell 1) and drawBattleSelect @0x4c368 (cell 2) both run');
  assert.equal(s._mainFrameCount, 1, 'one clock advance: MainFrame_Process runs once before both draws');
  assert.equal(skipPaints.length, 1, 'the slice consumes the movieSkip draw at its native point');
  assert.ok(skipPaints[0]?.drawn > 0, 'the movieSkip drawText face reaches the canvas');
});

/** Production-slice harness for the shipped skip edge cases below: the real
 *  boot session plus the extracted rop3GameSlice, with canvas writes counted
 *  and the room/battle paint entry points traced. */
async function sliceHarness() {
  const writes = { n: 0 };
  const nop = () => {};
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save: nop, restore: nop, translate: nop, scale: nop, beginPath: nop, fill: nop, stroke: nop, rect: nop,
    roundRect: nop, strokeRect: nop,
    clearRect() { writes.n += 1; }, fillRect() { writes.n += 1; },
    putImageData() { writes.n += 1; }, drawImage() { writes.n += 1; },
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    setTransform: nop, resetTransform: nop, clip: nop, moveTo: nop, lineTo: nop, measureText: () => ({ width: 0 }),
  };
  const renderer = {
    ctx,
    async loadImage(src) { return { __src: String(src), width: 16, height: 16, px: new Uint8ClampedArray(16 * 16 * 4) }; },
  };
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  const b = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/' });
  const s = b.session;
  const host = createRoP3RepaintHost(b);
  const trace = [];
  for (const name of ['renderRoom', 'paintDialogue', 'paintBattleFrame', 'paintAcquisition']) {
    const orig = b[name].bind(b);
    b[name] = (...args) => { trace.push(name); return orig(...args); };
  }
  Object.assign(host.context, {
    rop3SliceBusy: false, rop3GameStarted: true, rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null }, rop3Mini: null, rop3PumpLastTs: 1000, rop3SelectFrameNo: 0,
    rop3Host: { saves: {}, audio: { poll: nop }, select: { paint() { trace.push('select.paint'); } } },
    syncRoP3SelectMount: nop, drainRoP3Audio: nop, rop3PublishWorld3Dispatch: nop,
    rop3ConsumeMainMenuHandoff: () => false, rop3FinishWorldDispatchJournal: nop, rop3Fx: {}, rop3PaintWaitOverlays: nop,
  });
  vm.runInContext(`${functionSource('rop3GameSlice')}\n${functionSource('rop3WaitKeySync')}\n${functionSource('rop3RenderRoomWithBand')}`,
    vm.createContext(host.context));
  return { b, s, host, trace, writes };
}

/** [S14-03] A battle skip immediately before battleEnd paints the
 *  still-loaded face.
 *
 *  Native: EventMgr_movieSkip opcodes 44/45 @0x49b6c bl EventMgr_drawText
 *  @0x48874 INSIDE tickEvent, before the pump continues; drawBattleFace
 *  @0x47b88 runs while the face is still loaded. The following op46
 *  battleEnd @0x48a78 releases the faces (@0x48a80) and frees the battle
 *  art (@0x48a90), then clears +0x75/+0x74. A deferred paint replays the
 *  recorded call list after that release and drops the face sprite.
 *  Shipped case: SCR_M_02 F51 text241 at +70, followed by op46 at +77. */
test('[S14-03] a battle skip before battleEnd paints the still-loaded face', async () => {
  const { s, host, writes } = await sliceHarness();
  const rawMaps = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/maps.json'), 'utf8'));
  const scene = rawMaps.scenes.find((x) => x.id === 2);
  const ops = decodeRoP3FunctionChunk(Buffer.from(scene.functions.chunks[51].hex, 'hex'));
  const target = ops.find((o) => o.offset === 70);
  assert.equal(target.opcode, 45, 'SCR_M_02 F51 text241 is the op45 battle line');
  assert.deepEqual(Array.from(target.operands), [0, 1, 0, 0, 1, 241]);
  assert.equal(ops.find((o) => o.offset === 77).opcode, 46, 'op46 battleEnd follows immediately');

  s.enterMap(2);
  s.funcQueue = [];
  s.select = null;
  s.dialogue = null;
  s.wait = null;
  s.skipping = false;
  for (const op of ops.filter((o) => o.offset < 70 && [44, 45, 47].includes(o.opcode))) {
    s.execute({ id: 51, pc: 0 }, op);
    if (s.wait === 'dialogue') await host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
  }
  s.execute({ id: 51, pc: 0 }, target);
  s.funcQueue = [{ id: 51, pc: 0, instructions: ops.filter((o) => o.offset > 70) }];
  await host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.faces3.loaded[1], true, 'the warmed battle line has its face loaded');

  const skipPaints = [];
  const origSkipPaint = s.paintBattleMovieSkip;
  s.paintBattleMovieSkip = (...args) => {
    const audit = origSkipPaint?.(...args);
    skipPaints.push(audit);
    return audit;
  };
  s.setSkipEvent(true);
  assert.equal(s.skipping, true);
  writes.n = 0;
  s._hostFrameSeq = (s._hostFrameSeq ?? 0) + 1;
  await host.context.rop3GameSlice();

  assert.equal(host.canvas.dataset.rop3HostError, undefined);
  assert.equal(s.wait, 'yield', 'the skip drain stops at a hard yield with skip still held');
  assert.equal(s.skipping, true, 'EventMgr_Render @0x4c034 holds the movieSkip frame');
  assert.equal(s.faces3.loaded[1], false, 'op46 battleEnd @0x48a80 released the face after the draw');
  assert.equal(skipPaints.length, 1, 'the slice consumes the movieSkip draw once');
  assert.ok(skipPaints[0]?.drawn > 0, 'S14-03: movieSkip must paint the loaded face before the following battleEnd releases it');
  assert.deepEqual(skipPaints[0]?.missing ?? null, [], 'no recorded face is dropped as unloaded');
  assert.ok(writes.n > 0, 'the skip frame writes the canvas');
});

/** [S14-03] A skip that exhausts the event draws nothing on that frame.
 *
 *  Native: the completed EventMgr_tick returns 0, so EventMgr_Render
 *  @0x4c024 sees cmp r0,#0 @0x4c028 and beq @0x4c02c returns before the
 *  clear, Map_drawMap, text and overlays — the framebuffer is kept for
 *  this timer frame. This completion gate is separate from the op24
 *  lastFrameNoDraw gate. Shipped case: SCR_M_01 F19 text109 at +3 (the
 *  last bed-reinspection line) ends the function. */
test('[S14-03] a skip that exhausts the event draws nothing on that frame', async () => {
  const { s, host, trace, writes } = await sliceHarness();
  const rawMaps = JSON.parse(readFileSync(resolve(ROOT, 'public/assets3/maps.json'), 'utf8'));
  const scene = rawMaps.scenes.find((x) => x.id === 1);
  const ops = decodeRoP3FunctionChunk(Buffer.from(scene.functions.chunks[19].hex, 'hex'));
  assert.equal(ops.length, 2, 'SCR_M_01 F19 is two op56 lines');
  const target = ops.find((o) => o.offset === 3);
  assert.equal(target.opcode, 56, 'the final bed-reinspection line');
  assert.deepEqual(Array.from(target.operands), [255, 109]);

  s.enterMap(1);
  s.funcQueue = [];
  s.select = null;
  s.dialogue = null;
  s.wait = null;
  s.skipping = false;
  s.execute({ id: 19, pc: 0 }, target);
  s.funcQueue = [{ id: 19, pc: 0, instructions: ops.filter((o) => o.offset > 3) }];
  await host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
  assert.equal(s.wait, 'dialogue');

  s.setSkipEvent(true);
  assert.equal(s.skipping, true);
  trace.length = 0;
  writes.n = 0;
  s._hostFrameSeq = (s._hostFrameSeq ?? 0) + 1;
  await host.context.rop3GameSlice();

  assert.equal(host.canvas.dataset.rop3HostError, undefined);
  assert.equal(s.wait, null, 'the skip drain ends the event');
  assert.equal(s.funcQueue.length, 0);
  assert.equal(s._frameWasEvent, true);
  assert.equal(s.lastFrameNoDraw, false, 'this is the completion gate, not the op24 gate');
  assert.equal(s._eventRendersFrame(), false);
  assert.deepEqual(trace, [], 'S14-03: the completed-event skip frame must preserve the framebuffer (no room repaint)');
  assert.equal(writes.n, 0, 'S14-03: the completed-event skip frame must preserve the framebuffer (no room repaint)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s14-r2-04-battle-close-dispatch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s14-r2-04-battle-close-dispatch", async () => {
/** S14-04: closing a battle line does not open the next choice inside the key.
 *
 * EventMgr_keyPressedInTextBox @0x48c0c: a fully read line with [em+0x74]
 * set takes @0x48c68-@0x48c70 to the initBattleTextBox tail @0x48cc8-@0x48ccc
 * (ordinary boxes tail-call initTextBox @0x48c84). Neither calls the
 * interpreter. EventMgr_tickEvent @0x4bf08 / @0x4bf6c on the next render
 * dispatches the following instruction. The harness drives the production
 * host OK (app.js rop3AdvanceDialogueTap) and the production key router
 * (rop3WaitKeySync), then the session tick that owns the dispatch.
 */

const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const LINE = 'CD';
const BATTLE_PAINT = { mode: 10, opcode: 45, battleFace: true };

function bankGet2(bank, id) {
  const byte = bank[id >> 2] ?? 0;
  return (byte >>> ((3 - (id & 3)) * 2)) & 3;
}

function stubRenderer() {
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {},
    roundRect() {}, strokeRect() {}, clearRect() {}, fillRect() {}, putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() {}, setTransform() {}, resetTransform() {}, clip() {}, moveTo() {}, lineTo() {},
    measureText: () => ({ width: 0 }),
  };
  return {
    ctx,
    async loadImage(src) {
      const width = 16;
      const height = 16;
      return { __src: String(src), width, height, px: new Uint8ClampedArray(width * height * 4) };
    },
  };
}

function productionFunction(name) {
  const source = readFileSync(resolve(ROOT, 'src/packs/rop3/index.js'), 'utf8');
  let body = null;
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) body = source.slice(...node.range);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  })(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  if (!body) throw new Error(`missing production function ${name}`);
  return body;
}

async function boot() {
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  return createRoP3Boot({ renderer: stubRenderer(), fetchJson, href: 'http://localhost/' });
}

test('[S14-04] the closing OK leaves the choice for the next tick', async () => {
  const b = await boot();
  const s = b.session;
  const host = createRoP3RepaintHost(b);
  const selectKeys = [];
  const waitKey = vm.runInNewContext(
    `${productionFunction('rop3WaitKeySync')}\n;rop3WaitKeySync`,
    {
      rop3AdvanceDialogueTap: () => host.rop3AdvanceDialogueTap(),
      rop3: b,
      canvas: host.canvas,
      syncRoP3DialoguePaging: host.syncRoP3DialoguePaging,
      rop3DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
      rop3PaintRoomAndDialogue: async () => {},
      publishRoP3VmState: () => {},
      rop3RepaintAfterTap: async () => {},
      syncRoP3SelectMount: () => {},
      rop3Host: { select: { handleKey: (key) => { selectKeys.push(key); return key; } } },
    },
    { filename: 'src/app.js#rop3WaitKeySync' },
  );

  rop3BattleSolo(s.faces3, { a: 0, b: 1, c: 0, d: 4, e: 1, cx: 0 });
  const op87 = decodeRoP3FunctionChunk(Uint8Array.from([0x57, 0x14, 0x2c, 0x2d, 0x2e, 0x09]));
  s.funcQueue = [{ id: 5, pc: 0, instructions: op87 }];
  s.select = null;
  s.skipping = false;
  s.wait = 'dialogue';
  s.dialogue = { rawText: LINE, opcode: 45, mode: 10, battleFace: true, textId: 43 };

  b.paintDialogue(LINE, BATTLE_PAINT);
  let step = null;
  for (let i = 0; i < 8 && step !== 'close'; i += 1) {
    b.paintDialogue(LINE, BATTLE_PAINT);
    step = host.rop3AdvanceDialogueTap();
  }
  assert.equal(step, 'close', 'the production OK closes a fully read battle line');
  assert.equal(s.wait, 'dialogue', 'the choice is not dispatched inside the key event');
  assert.equal(s.dialogue, null, 'initBattleTextBox @0x48b10 clears the text at the key');
  assert.equal(s.select, null);
  assert.equal(s.faces3.bt.e75, 0, 'drawBattleSelect stays off until the next tickEvent');
  assert.equal(bankGet2(s.game.swSelectBytes, 36), 0);
  assert.equal(s._mainFrameCount, 0, 'initBattleTextBox @0x48b5c zeroes MainFrame at the key');

  assert.equal(waitKey(s.snapshot(), 'down'), 'dialogue:swallow');
  assert.equal(host.rop3AdvanceDialogueTap(), 'none', 'a second OK sees textId -1 and does not interpret');
  assert.deepEqual(selectKeys, [], 'DOWN/OK before the next frame never reach the choice');
  assert.throws(() => s.beginSelectConfirm(0), /not waiting for selection/);
  assert.equal(s.select, null);
  assert.equal(bankGet2(s.game.swSelectBytes, 36), 0);

  s.tick(50);
  assert.equal(s.wait, 'select', 'EventMgr_tickEvent @0x4bf6c opens op87 on the next frame');
  assert.equal(s.select.closePhase, 0);
  assert.equal(s.select.confirmed, false);
  assert.equal(s.select.selected, s.select.options.length, 'the choice opens on the none cursor');
  assert.equal(s.faces3.bt.e75, 1);
  assert.equal(bankGet2(s.game.swSelectBytes, 36), 0, 'row 0 is not committed by the opening frame');
  assert.equal(s._mainFrameCount, 1, 'MainFrame_Process ran once before the dispatch');

  const appSrc = readFileSync(resolve(ROOT, 'src/packs/rop3/index.js'), 'utf8');
  const pending = appSrc.indexOf('dialogueClosePending()');
  const dial = appSrc.lastIndexOf("snap.wait === 'dialogue'", pending);
  const sel = appSrc.indexOf("snap.wait === 'select'", pending);
  assert.ok(pending > dial && dial > 0, 'the dialogue frame asks whether the close is still pending');
  assert.ok(sel > pending, 'that check is the dialogue arm, before the held-select arm');
  assert.ok(appSrc.slice(dial, sel).includes('rop3.session.tick(sliceWallMs, rop3PumpLastTs)'),
    'the next scheduled frame ticks the pending close');
});

test('[S14-04] the scheduled frame that resumes the script paints its acquisition popup', async () => {
  const writes = { n: 0 };
  const nop = () => {};
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save: nop, restore: nop, translate: nop, scale: nop, beginPath: nop, fill: nop, stroke: nop, rect: nop,
    roundRect: nop, strokeRect: nop,
    clearRect() { writes.n += 1; }, fillRect() { writes.n += 1; },
    putImageData() { writes.n += 1; }, drawImage() { writes.n += 1; },
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    setTransform: nop, resetTransform: nop, clip: nop, moveTo: nop, lineTo: nop, measureText: () => ({ width: 0 }),
  };
  const renderer = {
    ctx,
    async loadImage(src) { return { __src: String(src), width: 16, height: 16, px: new Uint8ClampedArray(16 * 16 * 4) }; },
  };
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  const b = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/' });
  const s = b.session;
  const host = createRoP3RepaintHost(b);
  const trace = [];
  for (const name of ['renderRoom', 'paintAcquisition']) {
    const orig = b[name].bind(b);
    b[name] = (...args) => { trace.push(name); return orig(...args); };
  }
  Object.assign(host.context, {
    rop3SliceBusy: false, rop3GameStarted: true, rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null }, rop3Mini: null, rop3PumpLastTs: 1000, rop3SelectFrameNo: 0,
    rop3Host: { saves: {}, audio: { poll: nop }, select: { paint() { trace.push('select.paint'); } } },
    syncRoP3SelectMount: nop, drainRoP3Audio: nop, rop3PublishWorld3Dispatch: nop,
    rop3ConsumeMainMenuHandoff: () => false, rop3FinishWorldDispatchJournal: nop, rop3Fx: {}, rop3PaintWaitOverlays: nop,
    rop3Content: {}, getRoP3ItemName: () => null, getKeywordSubect: () => null, getProfileSubect: () => null,
  });
  vm.runInContext(`${functionSource('rop3GameSlice')}\n${functionSource('rop3WaitKeySync')}\n${functionSource('rop3RenderRoomWithBand')}`,
    vm.createContext(host.context));

  const rawMaps = await fetchJson('maps.json');
  const scene1 = rawMaps.scenes.find((x) => x.id === 1);
  const bytes = Buffer.from(scene1.functions.chunks[18].hex, 'hex');
  const ops1 = decodeRoP3FunctionChunk(bytes);
  assert.equal(ops1.find((o) => o.offset === 48).opcode, 56, 'SCR_M_01 F18 op56 text107 at +48');
  assert.deepEqual(Array.from(ops1.find((o) => o.offset === 48).operands), [255, 107]);
  assert.equal(ops1.find((o) => o.offset === 51).opcode, 37, 'the shipped item1 acquisition follows it');
  assert.deepEqual(Array.from(ops1.find((o) => o.offset === 51).operands), [1]);

  s.enterMap(1);
  s.funcQueue = [];
  s.select = null;
  s.dialogue = null;
  s.wait = null;
  s.skipping = false;
  s.execute({ id: 18, pc: 0 }, ops1.find((o) => o.offset === 48));
  s.funcQueue = [{ id: 18, pc: 0, instructions: ops1.filter((o) => o.offset >= 51) }];
  let step = null;
  for (let i = 0; i < 80 && step !== 'close'; i += 1) {
    await host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
    if (i > 2) step = host.rop3AdvanceDialogueTap();
  }
  assert.equal(step, 'close');
  trace.length = 0;
  writes.n = 0;
  s._hostFrameSeq = (s._hostFrameSeq ?? 0) + 1;
  await host.context.rop3GameSlice();

  assert.equal(host.canvas.dataset.rop3HostError, undefined);
  assert.equal(s.wait, 'popup');
  assert.equal(s.popup.itemId, 1);
  assert.ok(trace.includes('paintAcquisition'), 'S14-04: first scheduled frame after dialogue close must paint its acquisition popup');
  assert.ok(trace.includes('renderRoom'), 'the popup is lowered onto the room in the same Render');
  assert.ok(writes.n > 0, 'the resumed notice reaches the canvas');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s14-r2-05-battle-unpause.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s14-r2-05-battle-unpause", async () => {
/** S14-05: resuming a paused battle line keeps the talking action.
 *
 * EventMgr_PauseText(0) @0x41adc increments pauseSkip and stores pauseState=2.
 * The copy of +0xc0 into +0xc1 at @0x41af8 is ldrbeq/strbeq, so it runs only
 * when battle flag +0x74 is 0 (@0x41ae0 cmp, @0x41ae8). The harness paints the
 * live box through boot.paintDialogue until the pause latches, then calls the
 * host OK arm boot.completeDialogueReveal (app.js rop3AdvanceDialogueTap).
 * That arm folds 'unpause' into 'reveal'; the face slots are the observable.
 *
 * "A`B" at speed 0: paint 0 is the fresh Render (no tick), paint 1 reveals
 * 'A', paint 2's tick walks the backtick and sets pauseState=1. The next OK
 * is PauseText(0).
 */

const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');
const RAW = 'A`B';
const PAINT = { mode: 10, opcode: 45, battleFace: true };

function stubRenderer() {
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {},
    roundRect() {}, strokeRect() {}, clearRect() {}, fillRect() {}, putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() {},
  };
  return { ctx, async loadImage(src) { return { __src: String(src), width: 16, height: 16 }; } };
}

async function boot() {
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  return createRoP3Boot({ renderer: stubRenderer(), fetchJson, href: 'http://localhost/' });
}

/** Three live paints, then one OK. Returns the host key verdict. */
function resumeAtPause(b) {
  const s = b.session;
  s.wait = 'dialogue';
  s.dialogue = { rawText: RAW, opcode: 45, mode: 10, battleFace: true, textId: 41 };
  const views = [];
  for (let i = 0; i < 3; i += 1) views.push(b.paintDialogue(RAW, PAINT));
  assert.equal(views[1].revealed, 1, 'the second paint reveals only A');
  assert.equal(views[2].revealed, 3, 'the third paint walks the pause');
  return b.completeDialogueReveal();
}

test('[S14-05] a battle-text unpause keeps the talking action', async () => {
  const b = await boot();
  const s = b.session;
  rop3BattleSolo(s.faces3, { a: 0, b: 1, c: 0, d: 4, e: 1, cx: 0 });
  assert.equal(s.faces3.bt.e74, 1);
  assert.equal(s.faces3.slots[1], 5, 'resting action +0xc0');
  assert.equal(s.faces3.slots[2], 4, 'talking action +0xc1');
  assert.equal(resumeAtPause(b), 'reveal');
  assert.equal(s.faces3.slots[2], 4, 'PauseText(0) does not copy +0xc0 while +0x74 is set');
  assert.equal(s.faces3.slots[1], 5);
});

test('[S14-05] an ordinary unpause still copies the resting action', async () => {
  const b = await boot();
  const s = b.session;
  s.faces3.bt = { e74: 0 };
  s.faces3.slots[1] = 5;
  s.faces3.slots[2] = 4;
  assert.equal(resumeAtPause(b), 'reveal');
  assert.equal(s.faces3.slots[2], 5, 'PauseText(0) copies +0xc0 to +0xc1 when +0x74 is clear');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s14-r2-06-input-repaint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s14-r2-06-input-repaint", async () => {
/** S14-06: an input-only battle repaint does not tick the typewriter.
 *
 * EventMgr_keyPressedInTextBox @0x48cbc-@0x48cc4 calls only PauseText(0)
 * @0x41a78. PauseText @0x41adc-@0x41af4 increments pauseSkip and stores
 * pauseState 2; cursor +0x98 is unchanged. tickTextBox runs on the next
 * tickMovie (@0x4bf08). The harness drives production rop3AdvanceDialogueTap
 * and rop3RepaintAfterTap (animate:false) over the live boot painter.
 */

const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');
const RAW = 'A`BCDE';
const PAINT = { mode: 10, opcode: 45, battleFace: true };

function stubRenderer() {
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {},
    roundRect() {}, strokeRect() {}, clearRect() {}, fillRect() {}, putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() {}, setTransform() {}, resetTransform() {}, clip() {}, moveTo() {}, lineTo() {},
    measureText: () => ({ width: 0 }),
  };
  return {
    ctx,
    async loadImage(src) {
      const width = 16;
      const height = 16;
      return { __src: String(src), width, height, px: new Uint8ClampedArray(width * height * 4) };
    },
  };
}

function revealedOf(canvas) {
  const raw = canvas.dataset.rop3DialogueReveal ?? '';
  const n = Number(raw.split(':')[0]);
  if (!Number.isInteger(n)) throw new Error(`no reveal cursor in ${raw}`);
  return n;
}

async function boot() {
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  return createRoP3Boot({ renderer: stubRenderer(), fetchJson, href: 'http://localhost/' });
}

test('[S14-06] the pause OK repaint keeps the typewriter cursor', async () => {
  const b = await boot();
  const s = b.session;
  const host = createRoP3RepaintHost(b);
  rop3BattleSolo(s.faces3, { a: 0, b: 1, c: 0, d: 4, e: 1, cx: 0 });
  s.funcQueue = [];
  s.select = null;
  s.skipping = false;
  s.wait = 'dialogue';
  s.dialogue = { rawText: RAW, opcode: 45, mode: 10, battleFace: true, textId: 41 };

  for (let i = 0; i < 3; i += 1) await host.rop3PaintRoomAndDialogue(RAW, PAINT);
  const paused = revealedOf(host.canvas);
  const cell = s.faces3.cell[1];
  assert.ok(paused > 0, 'the pause frame has revealed text');
  assert.equal(host.rop3AdvanceDialogueTap(), 'reveal', 'PauseText(0) @0x41adc consumes the OK');

  await host.rop3RepaintAfterTap();
  assert.equal(revealedOf(host.canvas), paused, 'the input repaint does not run tickTextBox');
  assert.equal(s.faces3.cell[1], cell, 'the input repaint does not step the battle face');
  assert.equal(s.wait, 'dialogue');

  await host.rop3PaintRoomAndDialogue(RAW, PAINT);
  assert.ok(revealedOf(host.canvas) > paused, 'the next scheduled frame owns the typewriter step');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s14-r2-07-choice-cursor.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s14-r2-07-choice-cursor", async () => {
/** S14-07: a battle-choice direction key does not erase the faces.
 *
 * EventMgr_KeyPressed @0x496c8-@0x49724 resets the cursor effect, moves the
 * row and resumes STimer. It does not draw. The next EventMgr_Render
 * @0x4c368 draws the faces and the choice together. The harness drives
 * production rop3WaitKeySync over the real room painter.
 */

const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

function stubRenderer() {
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {},
    roundRect() {}, strokeRect() {}, clearRect() {}, fillRect() {}, putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() {}, setTransform() {}, resetTransform() {}, clip() {}, moveTo() {}, lineTo() {},
    measureText: () => ({ width: 0 }),
  };
  return {
    ctx,
    async loadImage(src) {
      const width = 16;
      const height = 16;
      return { __src: String(src), width, height, px: new Uint8ClampedArray(width * height * 4) };
    },
  };
}

function productionFunction(name) {
  const source = readFileSync(resolve(ROOT, 'src/packs/rop3/index.js'), 'utf8');
  let body = null;
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) body = source.slice(...node.range);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  })(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  if (!body) throw new Error(`missing production function ${name}`);
  return body;
}

async function boot() {
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  return createRoP3Boot({ renderer: stubRenderer(), fetchJson, href: 'http://localhost/' });
}

test('[S14-07] DOWN on a battle choice does not redraw the room', async () => {
  const b = await boot();
  const s = b.session;
  const draws = [];
  const renderRoom = b.renderRoom.bind(b);
  const paintBattleFrame = b.paintBattleFrame.bind(b);
  b.renderRoom = async (...args) => { draws.push('room'); return renderRoom(...args); };
  b.paintBattleFrame = (opts) => { draws.push('battle'); return paintBattleFrame(opts); };

  rop3BattleSolo(s.faces3, { a: 0, b: 1, c: 0, d: 4, e: 1, cx: 0 });
  const op87 = decodeRoP3FunctionChunk(Uint8Array.from([0x57, 0x14, 0x2c, 0x2d, 0x2e, 0x09]));
  s.funcQueue = [{ id: 5, pc: 0, instructions: op87 }];
  s.wait = null;
  s.dialogue = null;
  s.select = null;
  s.skipping = false;
  s.tick(50);
  assert.equal(s.wait, 'select');
  assert.equal(s.select.selected, s.select.options.length, 'the choice opens on the none cursor');
  b.paintBattleFrame({});
  draws.length = 0;

  const select = createRoP3SelectAdapter({
    publish: () => {},
    session: {
      selectState: () => s.select,
      selectShift: (delta) => s.moveSelectCursor(delta),
      selectConfirm: (row, id, via) => s.beginSelectConfirm(row, id, via),
      selectBack: () => 'back',
      selectTimerStart: () => {},
    },
    now: () => 1000,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
  });
  select.mount();
  const waitKey = vm.runInNewContext(
    `${productionFunction('rop3WaitKeySync')}\n;rop3WaitKeySync`,
    {
      rop3: b,
      canvas: { dataset: {} },
      syncRoP3SelectMount: () => {},
      rop3Host: { select },
      rop3PaintRoomAndDialogue: async () => { draws.push('host-room'); },
      rop3RepaintAfterTap: async () => { draws.push('host-repaint'); },
      publishRoP3VmState: () => {},
      rop3AdvanceDialogueTap: () => 'none',
      syncRoP3DialoguePaging: () => null,
      rop3DialoguePaging: {},
    },
    { filename: 'src/app.js#rop3WaitKeySync' },
  );

  assert.equal(waitKey(s.snapshot(), 'down'), 'select:shift:first');
  await new Promise((resolvePromise) => { setImmediate(resolvePromise); });
  assert.equal(s.select.selected, 0, 'strh 0 @0x4984c');
  assert.deepEqual(draws, [], 'the key does not fill the room or repaint the battle layer');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s14-r2-08-unloaded-face.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s14-r2-08-unloaded-face", async () => {
/** S14-08: an unloaded solo listener draws no portrait fragments.
 *
 * EventMgr_setTextBox_BattleSolo @0x4a1a4 loads only the speaker.
 * @0x4a254 stores the listener id with no load. EventMgr_drawBattleSelect
 * @0x49564 still calls SP_drawSprite, which returns 0 at @0x8af9c when the
 * image manager is null (@0x8af60-@0x8af84). The harness drives the real
 * boot.prepareDialogueFaces and boot.paintBattleFrame. Face 0 is cached
 * first, then released by the solo restart, so a paint that ignores
 * faces3.loaded still blits the cached portrait.
 */

const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');

function stubRenderer() {
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {},
    roundRect() {}, strokeRect() {}, clearRect() {}, fillRect() {}, putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() {}, setTransform() {}, resetTransform() {}, clip() {}, moveTo() {}, lineTo() {},
    measureText: () => ({ width: 0 }),
  };
  return {
    ctx,
    async loadImage(src) {
      const width = 16;
      const height = 16;
      return { __src: String(src), width, height, px: new Uint8ClampedArray(width * height * 4) };
    },
  };
}

function shot(st) {
  return {
    slots: st.slots.slice(),
    cell: st.cell.slice(),
    loaded: st.loaded.slice(),
    bt: { ...st.bt },
  };
}

function restore(st, n) {
  st.slots.splice(0, st.slots.length, ...n.slots);
  st.cell.splice(0, st.cell.length, ...n.cell);
  st.loaded.splice(0, st.loaded.length, ...n.loaded);
  Object.assign(st.bt, n.bt);
}

test('[S14-08] an unloaded solo listener draws no cached portrait', async () => {
  const fetchJson = async (name) => JSON.parse(readFileSync(resolve(ROOT, 'public/assets3', name), 'utf8'));
  const boot = await createRoP3Boot({ renderer: stubRenderer(), fetchJson, href: 'http://localhost/' });
  const st = boot.session.faces3;
  rop3BattleSolo(st, { a: 0, b: 0, c: -1, d: 4, e: 1, cx: 0 });
  assert.equal(st.loaded[0], true, 'the first solo loads the speaker');
  await boot.prepareDialogueFaces();

  rop3BattleSolo(st, { a: 0, b: 1, c: 0, d: 4, e: 1, cx: 0 });
  rop3BattleSelectOpen(st, { cx: 120 });
  assert.equal(st.slots[9], 0, 'BattleSolo @0x4a254 stores listener 0');
  assert.equal(st.loaded[0], false, 'the restart released the listener');
  assert.equal(st.loaded[1], true, 'only the speaker is loaded');
  await boot.prepareDialogueFaces();

  const base = shot(st);
  base.slots[9] = -1;
  restore(st, base);
  const speakerOnly = boot.paintBattleFrame({});
  restore(st, base);
  st.slots[9] = 0;
  const withListener = boot.paintBattleFrame({});

  assert.ok(speakerOnly.drawn > 0, 'the loaded speaker still paints');
  assert.equal(withListener.drawn, speakerOnly.drawn, 'SP_drawSprite of the unloaded listener draws nothing');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s14-r2-v01-timed-resume.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s14-r2-v01-timed-resume", async () => {
/** S14-V01: resuming a timed battle choice does not commit before the next frame.
 *
 * MainFrame_GameShowNotifySM @0x6e534 only tails to SM_PlayBg. Expiry is
 * EventMgr_drawSTimer @0x48e88-@0x48ea4 on the next render. EventMgr_KeyPressed
 * @0x496d0 still moves the row while closePhase is 0. The harness drives
 * production rop3OnAppShow, then the production select handleKey.
 */

function bankGet2(bank, id) {
  const byte = bank[id >> 2] ?? 0;
  return (byte >>> ((3 - (id & 3)) * 2)) & 3;
}

function session() {
  const s = new RoP3GameSession({
    maps: [{
      id: 0, imageId: 0, doors: [],
      conditions: { count: 0, chunks: [] },
      functions: { count: 0, chunks: [] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
  });
  s.enterMap(0);
  const op = decodeRoP3FunctionChunk(Uint8Array.from([0x57, 0x14, 0x2c, 0x2d, 0x2e, 0x09]))[0];
  s.execute({ id: 5, pc: 0 }, op);
  return s;
}

function showHost(s) {
  const clock = createRoP3PlayClock();
  let nowMs = 10000;
  const globals = {
    gate: { isCurrent: () => true }, token: 1,
    rop3AppHidden: false, rop3GameStarted: true, rop3Mini: null,
    rop3PumpLastTs: 0, rop3PumpCarry: 0, rop3FramePeriodMs: 50,
    rop3PumpWallLastMs: 10000, rop3PumpPerfLastMs: 10000, rop3HiddenWallMs: 0,
    rop3RoomWallPendingMs: 0, rop3RoomWallFracMs: 0, rop3PlayWallPendingMs: 0,
    rop3WallNow: () => nowMs,
    rop3MonotonicNow: () => nowMs,
    rop3PlayClock: clock,
    playtimeAdvanceRoP3,
    playtimePauseRoP3,
    rop3: { session: s },
    rop3Host: { audio: { suspend() {}, resume() {} }, saves: {}, front: {} },
    rop3Shell: { menu: null, leaf: null },
    canvas: { dataset: {} },
    performance: { now: () => nowMs },
  };
  const context = hostContext(vm, globals, [
    functionSource('rop3OnAppHide'),
    functionSource('rop3OnAppShow'),
  ]);
  return {
    hide() { context.rop3OnAppHide(); },
    show() { context.rop3OnAppShow(); },
    at(ms) { nowMs = ms; },
  };
}

test('[S14-V01] show leaves an expired battle choice on phase 0 so DOWN+OK can change the row', () => {
  const s = session();
  assert.equal(s.wait, 'select');
  assert.equal(s.select.timerTotalSec, 20);
  assert.equal(s.select.switchBase, 9);
  s.moveSelectCursor(-s.select.selected);
  s.advanceGameTime(50);
  assert.equal(s.select.selected, 0, 'the player is on the first row');
  assert.equal(s.select.timerPaused, false);

  const host = showHost(s);
  host.at(10000);
  host.hide();
  host.at(31000);
  host.show();

  assert.equal(s.select.closePhase, 0, 'GameShowNotifySM @0x6e534 does not start the fade');
  assert.equal(s.select.confirmed, false, 'show does not call setSelectOkKey');
  assert.equal(bankGet2(s.game.swSelectBytes, 36), 0, 'row 0 is not committed at show');
  assert.equal(bankGet2(s.game.swSelectBytes, 37), 0);
  assert.ok(s.select.timerElapsedMs >= 20000, 'the hidden gap is still banked onto STimer');
  assert.equal(s.select.displaySeconds, 0, 'displayed seconds already read 0');

  const select = createRoP3SelectAdapter({
    publish: () => {},
    session: {
      selectState: () => s.select,
      selectShift: (delta) => s.moveSelectCursor(delta),
      selectConfirm: (row, id, via) => s.beginSelectConfirm(row, id, via),
      selectBack: () => 'back',
      selectTimerStart: () => {},
    },
    now: () => 31000,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
  });
  select.mount();
  assert.equal(select.handleKey('down'), 'shift:1', 'KeyPressed @0x496d0 still moves the row');
  assert.equal(s.select.selected, 1);
  assert.equal(select.handleKey('OK'), 'confirm');
  assert.equal(bankGet2(s.game.swSelectBytes, 37), 1, 'row 1 writes switch 37');
  assert.equal(bankGet2(s.game.swSelectBytes, 36), 0, 'switch 36 stays clear');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s14-select-cmeff.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s14-select-cmeff", async () => {
/** S14-05: the first keyboard-selected row must play check action 8.
 *
 * EventMgr_setSelect @0x430c8 initializes the cursor check sprite with
 * MenuFrame_changeCMCursorEff(0, 9) at 0x432d4-0x432e4; no check sprite is
 * drawn while the cursor is "none" (== rows). EventMgr_KeyPressed @0x4964c's
 * accepted UP/DOWN arm calls changeCMCursorEff(0, 8) at 0x496dc-0x496e4
 * BEFORE the none->row0 branch at 0x49848-0x4984c, so the first selected row
 * uses action 8. MenuFrame_changeCMCursorEff @0x77258 stores the action and
 * resets the cell byte; MenuFrame_drawCMEff @0x78a98 draws that pair and
 * advances the cell until SP_getMaxFrame.
 *
 * The test boots the real staged pack, opens two op87 choices through the VM
 * opcode path, drives the production select adapter (request action 8) and
 * the production boot drawSelectCMEff, and reads the returned action/cell.
 */

const root = fileURLToPath(new URL('../', __TESTS_URL));
const A3 = path.join(root, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function fakeRenderer(dimensions) {
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1,
    fillRect: (...a) => ops.push(['fillRect', ...a]),
    strokeRect: (...a) => ops.push(['strokeRect', ...a]),
    drawImage: (img, ...a) => ops.push(['drawImage', img?.__id ?? 'img', ...a]),
    beginPath() {}, rect() {}, roundRect() {}, fill() {}, save() {}, restore() {},
    translate() {}, scale() {}, clip() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  return {
    ctx,
    ops,
    async loadImage(src) {
      const d = dimensions.get(src) ?? { width: 8, height: 8 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
}

function selectSeam(session) {
  return {
    selectState() {
      const s = session.select;
      if (!s) return null;
      return {
        options: s.options.map((o) => ({ labelText: o.labelText })),
        selected: s.selected, closePhase: s.closePhase, id: s.id, opcode: s.opcode,
      };
    },
    selectShift: (delta) => session.moveSelectCursor(delta),
    selectTimerStart: (nowMs) => session.startSelectTimerAt(nowMs),
  };
}

test('[S14-05] first keyboard row selection plays action 8 from cell 0', async () => {
  const manifestJson = readJson(path.join(A3, 'manifest.json'));
  const dimensions = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const renderer = fakeRenderer(dimensions);
  const boot = await createRoP3Boot({
    renderer, fetchJson: async (name) => readJson(path.join(A3, name)), href: 'http://localhost/?game=3', setStatus() {},
  });
  const draw = () => boot.drawSelectCMEff(renderer.ctx, { x: 10, y: 10 });
  // The check sprite's container surfaces load asynchronously; draw until the
  // real painter has them (the pre-art call only starts the load).
  const drawReady = async () => {
    for (let i = 0; i < 60; i += 1) {
      const r = draw();
      if (r) return r;
      await new Promise((resolve) => setImmediate(resolve));
    }
    throw new Error('cmeff art never loaded');
  };
  const openChoice = () => boot.session._executeSelect(87, [20, 44, 45, 46, 9], {});
  const adapter = createRoP3SelectAdapter({
    publish: () => {}, session: selectSeam(boot.session), now: () => 0,
    selectCmEff: (action) => boot.selectCmEff(action),
    deviceSize: () => ({ W: 240, H: 400 }), deviceCenter: () => ({ CX: 120, CY: 200 }),
  });
  adapter.mount();

  // setSelect initializes action 9 (0x432e4); the none cursor draws no check.
  openChoice();
  const opened = await drawReady();
  assert.deepEqual(opened, { action: 9, cell: 0 }, 'setSelect action 9 @0x432e4');

  // First keyboard selection: the adapter requests action 8 (0x496dc) and
  // lands row 0; the drawer must keep that request for this new choice id.
  openChoice();
  assert.equal(adapter.handleKey('down'), 'shift:first');
  const first = await drawReady();
  assert.deepEqual(first, { action: 8, cell: 0 }, 'first selected row draws action 8 cell 0');
  const cells = [first.cell];
  for (let i = 0; i < 3; i += 1) cells.push(draw().cell);
  assert.deepEqual(cells, [0, 1, 2, 3], 'action 8 advances one cell per drawn frame @0x78ac8-@0x78b2c');
  assert.deepEqual(draw(), { action: 8, cell: 3 }, 'the final cell is held (no loop)');

  // A later choice that is drawn before any key still opens on action 9.
  openChoice();
  assert.deepEqual(await drawReady(), { action: 9, cell: 0 }, 'a new choice without a key request resets to action 9');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s14-select-key.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s14-select-key", async () => {
/** S14-04: the first keyboard row selection starts the STimer at the key event.
 *
 * EventMgr_KeyPressed @0x4964c: for UP/DOWN with the "none" cursor
 * (cursor == row count) 0x49710-0x49714 branches to 0x49848, stores row 0
 * (@0x4984c) and, while the STimer is paused, calls EventMgr_STimerPause(0)
 * immediately (@0x49850-0x49860). EventMgr_STimerPause @0x4288c stores
 * MC_knlCurrentTime as the 64-bit start (@0x428c8-0x428d0), so the first draw
 * after the key charges the key-to-frame interval. EventMgr_drawSTimer
 * @0x48d64 floors the remaining seconds and commits the cursor row at zero
 * (@0x48ea4 setSelectOkKey).
 *
 * Reproduced on the shipment's scene2/function5 shape: op87 with a 20 s
 * limit, DOWN at 1110 ms and 52 ms frames starting at 1156 ms. ARM expires on
 * the frame at 20136 ms (elapsed 19026 ms, floor remaining 0, switch 36 = 1);
 * the draw-time resume leaves 1020 ms and stays open.
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const appSrc = fs.readFileSync(path.join(here, '..', 'src', 'packs', 'rop3', 'index.js'), 'utf8');

const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const ast = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const selectMethodSnippets = [];
function walk(node) {
  if (!node?.type) return;
  if (node.type === 'VariableDeclarator' && node.id?.name === 'rop3Session') {
    for (const p of node.init.properties) {
      if (p.key?.name && p.key.name.startsWith('select')) {
        selectMethodSnippets.push(appSrc.slice(...p.range));
      }
    }
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
}
walk(ast);

function bankGet2(bank, id) {
  const byte = bank[id >> 2] ?? 0;
  return (byte >>> ((3 - (id & 3)) * 2)) & 3;
}

function openSelect(hex) {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 0, entries: [] },
  };
  const session = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0,
  });
  session.enterMap(0);
  assert.equal(session.wait, 'select');
  return session;
}

function extractProductionRop3Session(session) {
  const sandbox = {
    rop3: { session },
    canvas: { dataset: {} },
    rop3StimerImage: () => null,
    rop3Shell: { menu: null, leaf: null },
    rop3OpenGameMenu: () => 'menu',
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`globalThis.sessionSeam = { ${selectMethodSnippets.join(',\n')} };`, ctx);
  return ctx.sessionSeam;
}

function adapterFor(session, keyAtMs) {
  const sessionSeam = extractProductionRop3Session(session);
  const adapter = createRoP3SelectAdapter({
    publish: () => {}, session: sessionSeam, now: () => keyAtMs,
    deviceSize: () => ({ W: 240, H: 400 }), deviceCenter: () => ({ CX: 120, CY: 200 }),
  });
  adapter.mount();
  return { adapter, sessionSeam };
}

test('[S14-04] first UP/DOWN unpauses the choice clock at the key event', () => {
  // op87 [20 s, labels 44/45/46, switch base 9] = the shipped battle shape.
  const session = openSelect('57142c2d2e09');
  assert.equal(session.select.timerTotalSec, 20);
  assert.equal(session.select.selected, session.select.options.length, 'setSelect opens on the none cursor');
  assert.equal(session.select.timerPaused, true, 'the STimer is armed paused');

  const { adapter, sessionSeam } = adapterFor(session, 1110);
  assert.equal(typeof sessionSeam.selectTimerStart, 'function', 'selectTimerStart exposed on rop3Session');
  assert.equal(adapter.handleKey('down'), 'shift:first');
  assert.equal(session.select.selected, 0, 'strh 0 @0x4984c');
  assert.equal(session.select.timerPaused, false, 'STimerPause(0) ran at the key event');
  assert.equal(session.select.timerPendingStartMs, 1110, 'MC_knlCurrentTime start @0x428c8-0x428d0');

  // 52 ms frames, the first at 1156 ms (46 ms after the key).
  for (let t = 1156; t <= 20084; t += 52) {
    session.tick(52, t);
    if (t === 20084) {
      assert.equal(session.select.closePhase, 0, 'one second still remains at 20084 ms');
      assert.equal(session.select.displaySeconds, 1, 'floor((20000-18974)/1000)');
      assert.equal(session.select.timerElapsedMs, 18974, 'elapsed from the 1110 ms key start');
      assert.equal(bankGet2(session.game.swSelectBytes, 36), 0, 'switch 36 not committed yet');
    }
  }
  assert.equal(session.select.timerPendingStartMs, null, 'the key interval was consumed once');

  session.tick(52, 20136);
  assert.equal(session.select.timerElapsedMs, 19026, 'winning frame: 20136 - 1110');
  assert.equal(session.select.displaySeconds, 0, 'floor((20000-19026)/1000)');
  assert.equal(session.select.closePhase, 2, 'timeout commits the cursor row');
  assert.equal(session.select.confirmed, true, 'beginSelectConfirm ran');
  assert.equal(bankGet2(session.game.swSelectBytes, 36), 1, 'switch 36 = 1 (switchBase 9 * 4 + row 0)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s15-ending-quicksave.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s15-ending-quicksave", async () => {
/** S15-10 / S15-11 — a scripted ending's collection save keeps its notice and
 *  never blocks the return to the title.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - EventMgr_setSwitch opcode95 @0x44ee0 unlocks the ending and calls
 *     QuickSave_OnMsgOpen(1) at 0x450a0-0x450b8; QuickSave_Render @0x532c8
 *     renders the background EventMgr @0x53398 and then falls through to the
 *     band/unconditional @0x53300/@0x53338/@0x53364, even while the tail's
 *     opcode13 delay keeps tickMovie busy.
 *   - EventMgr_tickEvent @0x4bfa8 reads the op28 leave byte [em+0x502] and
 *     calls LoadFrame_setLoadWhat(5) @0x4bfb8 without testing saveStep or
 *     quickState, so the completed notice never requires an extra key.
 *  The port's rop3QuickSaveBandSlice returned for every non-null wait and
 *  rop3ConsumeMainMenuHandoff held the handoff while a popup existed. These
 *  tests execute those exact functions (espree-extracted production source)
 *  with the real control-flow shape.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');

function extract(name) {
  const require = createRequire(import.meta.resolve('eslint'));
  const { parse } = require('espree');
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const stack = [ast];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) { for (const child of node) stack.push(child); continue; }
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) return SOURCE.slice(...node.range);
    for (const value of Object.values(node)) if (value && typeof value === 'object') stack.push(value);
  }
  throw new assert.AssertionError({ message: `${name} not found in app.js` });
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('S15-10 the quick-save band paints over a scripted yield/delay frame', async () => {
  const bands = [];
  let renders = 0;
  const sandbox = vm.createContext({
    rop3Host: { saves: { quickSavePopup: { text: '컬렉션 저장완료' }, saveStep: 1 } },
    rop3GameStarted: true,
    rop3Mini: null,
    rop3Shell: { menu: null },
    rop3QuickSaveBusy: false,
    rop3QuickSaveShown: false,
    rop3: {
      session: { snapshot: () => ({ wait: 'yield' }) },
      paintQuickSaveBand: async (text) => { bands.push(text); },
      paintQuickSaveBandUnderTest: true,
    },
    rop3RenderRoomWithBand: async () => { renders += 1; },
    canvas: { dataset: {} },
  });
  vm.runInContext(`${extract('rop3QuickSaveBandSlice')}\nglobalThis.__slice = rop3QuickSaveBandSlice;`, sandbox);
  const slice = sandbox.__slice;
  slice();
  await tick();
  assert.deepEqual(bands, ['컬렉션 저장완료'], 'QuickSave_Render @0x53300 draws the band over the yielding ending frame');
  assert.equal(renders, 1, 'the EventMgr background frame is rendered first (@0x53398)');
  // delay (opcode13) is the same background-owner arm
  sandbox.rop3.session.snapshot = () => ({ wait: 'delay' });
  slice();
  await tick();
  assert.deepEqual(bands, ['컬렉션 저장완료', '컬렉션 저장완료'], 'a delaying ending tail keeps the notice');
});

test('S15-10 a dialogue/select owner still owns its own frame', async () => {
  const bands = [];
  const sandbox = vm.createContext({
    rop3Host: { saves: { quickSavePopup: { text: 'x' } } },
    rop3GameStarted: true, rop3Mini: null, rop3Shell: { menu: null },
    rop3QuickSaveBusy: false, rop3QuickSaveShown: false,
    rop3: { session: { snapshot: () => ({ wait: 'dialogue' }) }, paintQuickSaveBand: async () => { bands.push(1); } },
    rop3RenderRoomWithBand: async () => {},
    canvas: { dataset: {} },
  });
  vm.runInContext(`${extract('rop3QuickSaveBandSlice')}\nglobalThis.__slice = rop3QuickSaveBandSlice;`, sandbox);
  sandbox.__slice();
  await tick();
  assert.deepEqual(bands, [], 'the dialogue frame paints its own EventMgr_Render; the overlay tail owns the band there');
});

test('S15-11 the completed collection notice never holds the lw5 title hand-off', () => {
  let dismissed = 0;
  let returned = null;
  const sandbox = vm.createContext({
    rop3GameStarted: true,
    rop3LeaveFxSeen: 0,
      rop3PendingMainMenuHandoff: null,
    rop3Host: { saves: { quickSavePopup: { text: '컬렉션 저장완료' }, dismiss: () => { dismissed += 1; } } },
    rop3: { session: { effects: [{ type: 'quicksavePrompt' }, { type: 'sceneResources', loadWhat: 5 }] } },
    rop3ReturnToMainMenu: (via) => { returned = via; },
  });
  vm.runInContext(`${extract('rop3ConsumeMainMenuHandoff')}\nglobalThis.__handoff = rop3ConsumeMainMenuHandoff;`, sandbox);
  // S17-05: Requesting frame stages lw5; next Process phase executes cleanup and main-menu entry
  assert.equal(sandbox.__handoff(), true, 'EventMgr_tickEvent @0x4bfb8 always calls LoadFrame_setLoadWhat(5)');
  assert.equal(returned, null, 'requesting frame completes without opening main menu');
  assert.equal(dismissed, 0, 'requesting frame preserves the notice');
  assert.equal(sandbox.__handoff(), true, 'LoadFrame_Process @0x6d8cc executes hand-off in next Process phase');
  assert.equal(returned, 'lw5:op28');
  assert.equal(dismissed, 1, 'the frame switch drops the QuickSave element (no key write)');
});

test('S15-11 a loadWhat 4 map change is not a main-menu hand-off', () => {
  let returned = null;
  const sandbox = vm.createContext({
    rop3GameStarted: true,
    rop3LeaveFxSeen: 0,
      rop3PendingMainMenuHandoff: null,
    rop3Host: { saves: { quickSavePopup: null, dismiss: () => {} } },
    rop3: { session: { effects: [{ type: 'sceneResources', loadWhat: 4 }] } },
    rop3ReturnToMainMenu: (via) => { returned = via; },
  });
  vm.runInContext(`${extract('rop3ConsumeMainMenuHandoff')}\nglobalThis.__handoff = rop3ConsumeMainMenuHandoff;`, sandbox);
  assert.equal(sandbox.__handoff(), false);
  assert.equal(returned, null);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s15-gameover-save-band.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s15-gameover-save-band", async () => {
/** S15-04 / S15-05 — the game-over collection save is the native QuickSave band.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - EventMgr_drawGameOver @0x442a8 enters state 3, then 0x44528-0x4452c
 *     installs QuickSave_OnMsgOpen(1) @0x530cc. That render is still the
 *     game-over fade: QuickSave_Render is NOT drawn on the opening frame.
 *   - QuickSave_Render @0x532c8: SysMenu_ProcessSave @0x531e8 runs first
 *     (first following render 3 -> 2, second 2 -> 1 + the write), then the
 *     band DM_FillRectBlendingRGB(CX-0x70, CY-0x17, 0xe1, 0x28, mode 3,
 *     0x6e685c) @0x53338 + HF_DrawTextOutline(0xdbd6cf, outline 0x494949,
 *     y = CY-3-(HEIGHT_HAN>>1)=192) @0x53364 — the SAME band for the busy
 *     (0x12) and done (0x13) notices, independent of _popMsg.width.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const CONTENT = readJson(path.join(A3, 'content.json'));
const T_SYS = CONTENT.textBanks['t/T_SYS'].entries;
const BUSY_TEXT = T_SYS[ROP3_POPUP_MSG.COLLECTING];
const DONE_TEXT = T_SYS[ROP3_POPUP_MSG.COLLECTED];
const FONT = createBitmapFont(readJson(path.join(A3, 'font-glyphs.json')));

function fakeCanvas() {
  const W = 240; const H = 400;
  const ops = [];
  const ctx = {
    canvas: { width: W, height: H }, globalAlpha: 1, fillStyle: '', textBaseline: '', globalCompositeOperation: 'source-over',
    save() {}, restore() {}, translate() {}, scale() {},
    fillRect: (x, y, w, h) => ops.push({ op: 'fillRect', x, y, w, h }),
    drawImage: (img, x, y) => ops.push({ op: 'drawImage', x, y }),
    fillText: (t, x, y) => ops.push({ op: 'fillText', t, x, y }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push({ op: 'putImageData', x, y, w: data.width, h: data.height }),
  };
  return { ctx, ops };
}

function harness() {
  const { ctx, ops } = fakeCanvas();
  const published = new Map();
  let saves = 0;
  const adapter = createRoP3GameOverAdapter({
    ctx,
    content: () => CONTENT,
    assets: () => ({ font: { font: FONT, layout: layoutRoP3Text, drawPage: drawRoP3Page }, banks: {}, gbm: {}, sprites: {}, spriteImages: {} }),
    publish: (key, value) => published.set(key, value),
    session: {
      gameoverId: () => 5,
      gameoverWait: () => ({ release: () => true }),
      gameoverFlushEndings: () => {},
      gameoverResolve: () => {},
      gameoverCollectionSave: () => { saves += 1; return true; },
    },
  });
  adapter.mount({ endingId: 5 });
  return { adapter, ops, published, writes: () => saves };
}

function modalAudit(published) {
  const raw = published.get('rop3GameOverModalPaint');
  assert.ok(typeof raw === 'string' && raw.length > 0, 'gameover modal paint audit published');
  return JSON.parse(raw);
}

function tickUntil(adapter, predicate, budget = 8) {
  for (let i = 0; i < budget; i += 1) {
    if (predicate()) return;
    adapter.tick(50);
  }
  assert.ok(predicate(), 'gameover modal reached the expected step');
}

test('S15-04 both notices paint the native 225x40 mode-3 band at (8,177)', () => {
  const { adapter, ops, published } = harness();
  for (let f = 0; f < 81; f += 1) adapter.tick(50);
  assert.equal(adapter.status().state, ROP3_GAMEOVER_STATE.SAVE_WAIT);
  tickUntil(adapter, () => adapter.status().saveStep === 2); // first QuickSave_Render (busy)
  ops.length = 0;
  adapter.paint();
  const busy = modalAudit(published);
  const busyBand = busy.audit.find((a) => a.kind === 'fillBlend');
  assert.deepEqual({ x: busyBand.x, y: busyBand.y, w: busyBand.w, h: busyBand.h, mode: busyBand.mode },
    { x: 8, y: 177, w: 225, h: 40, mode: 3 }, 'DM_FillRectBlendingRGB @0x53338');
  const busyText = busy.audit.find((a) => a.kind === 'hftext');
  assert.deepEqual({ x: busyText.x, y: busyText.y, outline: busyText.outline }, { x: 120, y: 192, outline: 0x494949 }, 'MenuFrame_drawPopupOnlyMsgY @0x53364');
  assert.equal(published.get('rop3GameOverModal'), BUSY_TEXT);
  assert.ok(ops.some((o) => o.op === 'putImageData' && o.x === 8 && o.y === 177 && o.w === 225 && o.h === 40),
    'the busy notice blends exactly (8,177) 225x40');
  assert.ok(!ops.some((o) => o.op === 'fillRect' && o.x === 80 && o.y === 190 && o.w === 80 && o.h === 19),
    'no 80x19 black busy popup');

  tickUntil(adapter, () => adapter.status().saveDone === true); // second render: the write + done
  ops.length = 0;
  adapter.paint();
  const done = modalAudit(published);
  const doneBand = done.audit.find((a) => a.kind === 'fillBlend');
  assert.deepEqual({ x: doneBand.x, y: doneBand.y, w: doneBand.w, h: doneBand.h },
    { x: 8, y: 177, w: 225, h: 40 }, 'the done notice uses the same band');
  assert.equal(published.get('rop3GameOverModal'), DONE_TEXT);
  assert.ok(!ops.some((o) => o.op === 'fillRect' && o.x === 0 && o.y === 190 && o.w === 240 && o.h === 19),
    'no 240x19 black done popup');
});

test('S15-05 the opening render shows the fade; the next two renders step 3->2->1', () => {
  const { adapter, ops, published, writes } = harness();
  for (let f = 0; f < 81; f += 1) adapter.tick(50);
  assert.equal(adapter.status().saveStep, 3, 'opening tick: QuickSave_OnMsgOpen sets step 3');
  assert.equal(adapter.status().modalMsgId, ROP3_POPUP_MSG.COLLECTING);
  ops.length = 0;
  adapter.paint();
  assert.equal(published.has('rop3GameOverModalPaint'), false, 'opening frame: no QuickSave band yet');
  assert.ok(!ops.some((o) => o.op === 'putImageData' && o.x === 8 && o.y === 177), 'opening frame draws the final game-over fade only');
  assert.equal(writes(), 0);
  adapter.tick(50); // first following render
  assert.equal(adapter.status().saveStep, 2, 'first QuickSave_Render: SysMenu_ProcessSave 3 -> 2');
  adapter.tick(50); // second following render
  assert.equal(adapter.status().saveStep, 1, 'second QuickSave_Render: write + 2 -> 1');
  assert.equal(writes(), 1, 'exactly one collection write');
  assert.equal(adapter.status().modalMsgId, ROP3_POPUP_MSG.COLLECTED);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s15-manual-save-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s15-manual-save-touch", async () => {
/** S15-07 — a tap during the busy manual-save notice is retained until the
 *  render that completes it.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - SysMenu_Render @0x5700c calls SysMenu_ProcessSave @0x5703c BEFORE the
 *     pending-touch test at 0x57190-0x571b0.
 *   - MainFrame_setTouchPoint @0x6e0f4 (installed by stuSetPage through
 *     MainFrame_ElementPointXY) stores the first pending x/y at 0x6e124 /
 *     0x6e130.
 *   - SysMenu_checkTouchPoint @0x55cf8 accepts the full-screen touch only at
 *     step 1 (@0x55d20, rect @0x55dd0-0x55e10, key -5 @0x55e14); SysMenu_select
 *     then closes the step-1 notice (@0x56814-@0x56820). At steps 3/2 the
 *     pending touch is not consumed.
 *  The port routed the tap straight to saves.handleKey('OK'), which the busy
 *  machine swallowed; the machine now latches the manual-save tap and applies it
 *  in the same render tick that ProcessSave advances to step 1. The scripted
 *  QuickSave keeps its immediate QuickSave_checkTouchPoint @0x52444 behaviour.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const SHELL = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'content.json'), 'utf8'));
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');

/** The exact `else if (rop3Host.saves.quickSavePopup)` branch of
 *  routeRoP3LogicalTap (the real product tap route). */
function tapBranchSource() {
  const require = createRequire(import.meta.resolve('eslint'));
  const { parse } = require('espree');
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const nodes = [];
  const walk = (n) => {
    if (!n?.type) return;
    nodes.push(n);
    for (const v of Object.values(n)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v?.type) walk(v);
    }
  };
  walk(ast);
  const tapFn = nodes.find((n) => n.type === 'FunctionDeclaration' && n.id?.name === 'routeRoP3LogicalTap');
  assert.ok(tapFn, 'routeRoP3LogicalTap found in app.js');
  // The in-game tap branch is the one guarded by the SysMenu owner test
  // (manual state 0 outside System falls through to the active tab).
  const branch = nodes.find((n) => n.type === 'IfStatement' && n.range[0] > tapFn.range[0]
    && n.range[1] < tapFn.range[1] && SOURCE.slice(...n.test.range).startsWith('rop3Host.saves.quickSavePopup')
    && SOURCE.slice(...n.consequent.range).includes('sysSubLeafOwnsTap'));
  assert.ok(branch, 'quickSavePopup tap branch found in app.js');
  return SOURCE.slice(...branch.consequent.range);
}
const TAP_BRANCH = tapBranchSource();

function pumpAndMenuSource() {
  const require = createRequire(import.meta.resolve('eslint'));
  const { parse } = require('espree');
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const nodes = [];
  const walk = (n) => {
    if (!n?.type) return;
    nodes.push(n);
    for (const v of Object.values(n)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v?.type) walk(v);
    }
  };
  walk(ast);
  const pumpFn = nodes.find((n) => n.type === 'FunctionDeclaration' && n.id?.name === 'rop3Pump');
  assert.ok(pumpFn, 'rop3Pump found in app.js');
  const carryIf = nodes.find((n) => n.type === 'IfStatement'
    && n.range[0] > pumpFn.range[0] && n.range[1] < pumpFn.range[1]
    && (SOURCE.slice(...n.test.range) === 'rop3PumpCarry >= rop3FramePeriodMs'
      || SOURCE.slice(...n.test.range) === 'mainFrameDue'
      // timerCB @0x7ea48 delivers one Process while the previous callback is
      // still in flight, so the due test is mainFrameDue && !callbackPending.
      || SOURCE.slice(...n.test.range) === 'mainFrameDue && !callbackPending'));
  assert.ok(carryIf, 'rop3Pump carry branch found in app.js');

  const menuSliceFn = nodes.find((n) => n.type === 'FunctionDeclaration' && n.id?.name === 'rop3GameMenuSlice');
  assert.ok(menuSliceFn, 'rop3GameMenuSlice found in app.js');

  return {
    pumpSlice: SOURCE.slice(...carryIf.consequent.range),
    menuSlice: SOURCE.slice(...menuSliceFn.range),
  };
}

function harness() {
  const data = {};
  const storage = {
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
  const adapter = createRoP3SavesAdapter({
    storage,
    content: () => SHELL,
    publish: () => {},
    session: {
      isNoSave: () => false,
      pauseRoP3Timers() {},
      incSaveCnt() {},
      foldPlaytimeForSave() {},
      saveGameState: () => ({ game: {}, profile: {}, item: { itemSlots: [] } }),
      saveProfileState: () => ({}),
    },
  });
  return { adapter };
}

function runTapBranch(adapter) {
  let published = 0;
  const ctx = vm.createContext({
    rop3Host: { saves: adapter },
    publishRoP3VmState() { published += 1; },
    verdict: null,
    lx: 120,
    ly: 200,
    now: 1000,
    ts: 1000,
    frameStart: 1000,
    pumpState: { _hostPumpDeadline: 0 },
    rop3SyncElementFrameRate: () => {},
  });
  vm.runInContext(TAP_BRANCH, ctx);
  return { verdict: ctx.verdict, published };
}

test('S15-07 an early busy manual-save tap is cleared by the busy render and leaves the done notice open', () => {
  const { adapter } = harness();
  adapter.requestQuickSave({ mode: 0 });
  assert.equal(adapter.saveStep, SAVE_STEP.BUSY);
  const tap = runTapBranch(adapter);
  assert.equal(tap.verdict, 'quicksave:ok-defer', 'steps 3/2 defer the manual touch');
  assert.equal(adapter.quickSave.pendingTouch, true, 'MainFrame_setTouchPoint retained the point');
  assert.ok(adapter.quickSavePopup, 'the busy notice is still up');
  assert.equal(adapter.quickSave.writeCount, 0);
  // Render 1: SysMenu_ProcessSave 3 -> 2, then checkTouchPoint @0x55d94 -> MainFrame_initTouchPoint @0x6e1d8 clears coordinates.
  adapter.tick(50);
  assert.equal(adapter.saveStep, SAVE_STEP.PROCESS);
  assert.equal(adapter.quickSave.pendingTouch, false, 'MainFrame_initTouchPoint @0x6e1d8 cleared the early touch');
  assert.ok(adapter.quickSavePopup);
  // Render 2: ProcessSave writes + sets step 1; early touch was cleared so done notice stays open.
  adapter.tick(50);
  assert.equal(adapter.saveStep, SAVE_STEP.DONE);
  assert.ok(adapter.quickSavePopup, 'the completed notice stays open after an early step-3 tap');
  assert.equal(adapter.quickSave.writeCount, 1, 'exactly one write');
});

test('S15-07 a late manual-save tap during step 2 closes when reaching done', () => {
  const { adapter } = harness();
  adapter.requestQuickSave({ mode: 0 });
  adapter.tick(50); // 3 -> 2
  assert.equal(adapter.saveStep, SAVE_STEP.PROCESS);
  const tap = runTapBranch(adapter);
  assert.equal(tap.verdict, 'quicksave:ok-defer');
  assert.equal(adapter.quickSave.pendingTouch, true);
  adapter.tick(50); // 2 -> 1, then checkTouchPoint closes
  assert.equal(adapter.saveStep, SAVE_STEP.IDLE);
  assert.equal(adapter.quickSavePopup, null, 'late step-2 tap closed on the completing render');
  assert.equal(adapter.quickSave.writeCount, 1, 'exactly one write');
});

test('S15-07 / S08-V01 a tap on the completed manual notice queues touch and closes on render', () => {
  const { adapter } = harness();
  adapter.requestQuickSave({ mode: 0 });
  adapter.tick(50); adapter.tick(50);
  assert.equal(adapter.saveStep, SAVE_STEP.DONE);
  const tap = runTapBranch(adapter);
  assert.equal(tap.verdict, 'quicksave:ok-defer');
  assert.equal(adapter.saveStep, SAVE_STEP.DONE);
  assert.notEqual(adapter.quickSavePopup, null, 'manual save DONE notice stays open until Render consumes pending touch');
  adapter.tick(50);
  assert.equal(adapter.saveStep, SAVE_STEP.IDLE);
  assert.equal(adapter.quickSavePopup, null, 'Render consumes pending touch and closes the DONE notice');
});

test('S15-07 the scripted QuickSave keeps its immediate swallow (no deferred touch)', () => {
  const { adapter } = harness();
  adapter.requestQuickSave({ type: 'quicksavePrompt', msg: 0x12, arg: 0x50 });
  assert.equal(adapter.saveStep, SAVE_STEP.BUSY);
  const tap = runTapBranch(adapter);
  assert.equal(tap.verdict, 'quicksave:ok-hold:3', 'QuickSave_checkTouchPoint @0x52444 -> -5, swallowed at step 3');
  assert.equal(adapter.quickSave.pendingTouch, false, 'the scripted save never latches the touch');
  adapter.tick(50); adapter.tick(50);
  assert.equal(adapter.saveStep, SAVE_STEP.DONE);
  assert.equal(adapter.quickSave.writeCount, 1);
  assert.ok(adapter.quickSavePopup, 'the scripted done notice waits for its own key/tap');
  const close = runTapBranch(adapter);
  assert.equal(close.verdict, 'quicksave:ok-close');
});

test('S15-07 a key during the busy notice is still swallowed (no pending touch)', () => {
  const { adapter } = harness();
  adapter.requestQuickSave({ mode: 0 });
  const r = adapter.handleKey('OK');
  assert.deepEqual({ consumed: r.consumed, closed: r.closed, step: r.step }, { consumed: true, closed: false, step: SAVE_STEP.BUSY });
  assert.equal(adapter.quickSave.pendingTouch, false);
});

test('S15-07 host frame pump advances before system-menu paint and consumes touch after it', async () => {
  const { pumpSlice, menuSlice } = pumpAndMenuSource();
  const { adapter } = harness();
  const savingText = SHELL.textBanks['t/T_SYS'].entries[0x10];
  const savedText = SHELL.textBanks['t/T_SYS'].entries[0x11];
  const paintedLeaves = [];
  const sandbox = {
    rop3Host: { saves: adapter },
    canvas: { dataset: {}, width: 240, height: 400 },
    rop3Shell: {
      menu: { ui: {}, paper: {}, tab: { tabIndex: 1 }, snapshot: {} },
      leaf: { kind: 'sys', cursor: 0, cm: { action: 1, cell: 0 } },
    },
    rop3GameMenuBusy: false,
    rop3ShellText: (bank, id) => SHELL.textBanks[bank]?.entries?.[id] ?? `txt:${id}`,
    rop3: {
      paintGameMenuFrame: async (opts) => {
        paintedLeaves.push(opts.leaf ? JSON.parse(JSON.stringify(opts.leaf)) : null);
        return Promise.resolve();
      },
    },
    rop3PlaytimeSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
    rop3GameSlice: async () => {},
    rop3FramePeriodMs: 50,
    rop3PumpCarry: 50,
    rop3PlayWallPendingMs: 50,
    publishRoP3VmState: () => {},
    verdict: null,
    lx: 120,
    ly: 200,
    now: 1000,
    ts: 1000,
    frameStart: 1000,
    pumpState: { _hostPumpDeadline: 0 },
    rop3SyncElementFrameRate: () => {},
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(menuSlice, ctx);

  async function stepFrame() {
    sandbox.rop3PumpCarry = 50;
    sandbox.rop3GameMenuBusy = false;
    vm.runInContext(pumpSlice, ctx);
    await new Promise((r) => setTimeout(r, 0));
  }

  // 1. Start manual save: request mode 0 opens busy popup (step 3)
  adapter.requestQuickSave({ mode: 0 });
  assert.equal(adapter.saveStep, SAVE_STEP.BUSY);

  // Frame 1: advanceSave advances 3 -> 2 (saving); rop3GameMenuSlice paints saving text
  await stepFrame();
  assert.equal(adapter.saveStep, SAVE_STEP.PROCESS);
  assert.equal(paintedLeaves[paintedLeaves.length - 1]?.saving?.text, savingText);

  // Player taps late during step 2
  vm.runInContext(TAP_BRANCH, ctx);
  assert.equal(sandbox.verdict, 'quicksave:ok-defer');
  assert.equal(adapter.quickSave.pendingTouch, true);

  // Frame 2: SysMenu_Render @0x5700c rule:
  // SysMenu_ProcessSave advances 2 -> 1 ('저장완료'), THEN rop3GameMenuSlice draws '저장완료',
  // and ONLY THEN SysMenu_checkTouchPoint consumes pending touch to close the popup.
  await stepFrame();
  assert.equal(paintedLeaves[paintedLeaves.length - 1]?.saving?.text, savedText,
    'completing frame MUST paint 저장완료 before late touch closes it');
  assert.equal(adapter.saveStep, SAVE_STEP.IDLE, 'late touch closed the popup after paint');
  assert.equal(adapter.quickSavePopup, null);

  // Frame 3: popup is now closed, saving is null
  await stepFrame();
  assert.equal(paintedLeaves[paintedLeaves.length - 1]?.saving, null);
});

test('S15-07 without touch, completion message appears on the completing frame without delay', async () => {
  const { pumpSlice, menuSlice } = pumpAndMenuSource();
  const { adapter } = harness();
  const savingText = SHELL.textBanks['t/T_SYS'].entries[0x10];
  const savedText = SHELL.textBanks['t/T_SYS'].entries[0x11];
  const paintedLeaves = [];
  const sandbox = {
    rop3Host: { saves: adapter },
    canvas: { dataset: {}, width: 240, height: 400 },
    rop3Shell: {
      menu: { ui: {}, paper: {}, tab: { tabIndex: 1 }, snapshot: {} },
      leaf: { kind: 'sys', cursor: 0, cm: { action: 1, cell: 0 } },
    },
    rop3GameMenuBusy: false,
    rop3ShellText: (bank, id) => SHELL.textBanks[bank]?.entries?.[id] ?? `txt:${id}`,
    rop3: {
      paintGameMenuFrame: async (opts) => {
        paintedLeaves.push(opts.leaf ? JSON.parse(JSON.stringify(opts.leaf)) : null);
        return Promise.resolve();
      },
    },
    rop3PlaytimeSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
    rop3GameSlice: async () => {},
    rop3FramePeriodMs: 50,
    rop3PumpCarry: 50,
    rop3PlayWallPendingMs: 50,
    publishRoP3VmState: () => {},
    verdict: null,
    lx: 120,
    ly: 200,
    now: 1000,
    ts: 1000,
    frameStart: 1000,
    pumpState: { _hostPumpDeadline: 0 },
    rop3SyncElementFrameRate: () => {},
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(menuSlice, ctx);

  async function stepFrame() {
    sandbox.rop3PumpCarry = 50;
    sandbox.rop3GameMenuBusy = false;
    vm.runInContext(pumpSlice, ctx);
    await new Promise((r) => setTimeout(r, 0));
  }

  adapter.requestQuickSave({ mode: 0 });
  await stepFrame(); // Frame 1: 3 -> 2, paints saving text
  assert.equal(paintedLeaves[paintedLeaves.length - 1]?.saving?.text, savingText);

  // Frame 2 without tap: ProcessSave advances to DONE; paints 저장완료 immediately on this frame
  await stepFrame();
  assert.equal(adapter.saveStep, SAVE_STEP.DONE);
  assert.equal(paintedLeaves[paintedLeaves.length - 1]?.saving?.text, savedText,
    '저장완료 must appear on frame 2 when write finishes, not a frame late');
  assert.ok(adapter.quickSavePopup, 'popup stays open waiting for user');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s15-r2-fresh-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s15-r2-fresh-clock", async () => {
/** S15-R2-04 — the fresh-run K write must not pause the play clock.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - GameData_loadDataType modes 0/3 @0x4e980-@0x4e9b0: PlaytimeInit
 *     @0x4e98c clears only the 64-bit _lPlayTime bank (@0x4f7b4), then
 *     saveKGameData @0x4e9a8 runs directly. No PlaytimePause: frame+0x68 stays
 *     0 and the loader's PlaytimeStart @0x4fd30 later only writes the stamp.
 *  These tests run the real host seam source: the foldPlaytimeForSave /
 *  resetRun methods extracted from app.js, the real saves adapter
 *  writeFreshRun and the real rop3PlaytimeSlice.
 */


const APP = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');

function slice(startText, endText) {
  const start = APP.indexOf(startText);
  const end = APP.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText.slice(0, 40)} slice`);
  return APP.slice(start, end);
}

function memStorage() {
  const data = {};
  return {
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

/** The production host foldPlaytimeForSave() method source. */
function hostFold(clock, game, canvas) {
  const match = APP.match(/foldPlaytimeForSave\(\) \{[\s\S]*?\n {6}\},/);
  assert.ok(match, 'foldPlaytimeForSave definition found in src/app.js');
  const factory = new Function(
    'playtimePauseRoP3', 'foldPlaytimeForSaveRoP3', 'rop3PlayClock', 'rop3', 'canvas',
    `return ({${match[0]}}).foldPlaytimeForSave;`,
  );
  return factory(playtimePauseRoP3, foldPlaytimeForSaveRoP3, clock, { session: { game } }, canvas);
}

/** The real rop3PlaytimeSlice source. */
function playtimeSlice(ctx) {
  const code = `${slice('    function rop3PlaytimeSlice(dtMs) {', '    let rop3RoomWallPendingMs;')}\n({ rop3PlaytimeSlice });`;
  return vm.runInContext(code, ctx).rop3PlaytimeSlice;
}

function playContext(clock, game) {
  return vm.createContext({
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null },
    rop3Host: { saves: { quickSavePopup: null, status: () => ({ quickSaveState: 0 }), saveStep: 0 } },
    rop3PlayClock: clock,
    rop3: { session: { game } },
    canvas: { dataset: {} },
    playtimePauseRoP3,
    playtimeAdvanceRoP3,
  });
}

function freshAdapter(clock, game, canvas) {
  const session = {
    saveGameState: () => ({
      game: { ...decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)) },
      profile: {
        ...defaultProfileSave(),
        selectSwitchBytes: new Array(0x47).fill(0),
        keywordSwitchBytes: new Array(0x35).fill(0),
        showCharBytes: [0, 0, 0, 0],
        miniMapBytes: new Array(6).fill(0),
        padC9: 0,
      },
      item: { itemSlots: [] },
    }),
    foldPlaytimeForSave: hostFold(clock, game, canvas),
  };
  return createRoP3SavesAdapter({ storage: memStorage(), session, publish: () => {} });
}

test('a fresh K write keeps the play latch at 0, so the first active interval counts', () => {
  const clock = createRoP3PlayClock();
  const game = { playTimeMs: 0, swMissionBytes: [] };
  const canvas = { dataset: {} };
  const adapter = freshAdapter(clock, game, canvas);
  assert.equal(adapter.writeFreshRun({ withKg: true }), true);
  assert.equal(clock.paused, 0, 'loadDataType mode 0 never pauses (frame+0x68 stays 0)');
  // LoadFrame lw3 -> GameFrame_PlaytimeStart @0x4fd30.
  playtimeStartRoP3(clock);
  const stepSlice = playtimeSlice(playContext(clock, game));
  stepSlice(52);   // first active render interval
  stepSlice(1000); // 1000 ms of play
  playtimePauseRoP3(clock, game, 1);
  assert.equal(game.playTimeMs, 1052, '52 ms + 1000 ms is banked, not 1000');
});

test('the mode-0 reset keeps the pause latch instead of forcing it to 0', () => {
  const clock = createRoP3PlayClock();
  clock.paused = 1;
  const ctx = vm.createContext({
    rop3MissionPopDrain: () => {},
    rop3: { session: { resetRoP3Run: () => {}, profile: {} }, exportProfile: () => ({}) },
    rop3PlayClock: clock,
    rop3Fx: {},
    rop3LeaveFxSeen: 0,
    canvas: { dataset: {} },
    rop3Host: { saves: { saveProfile: () => {} } },
  });
  const code = `({ ${slice('      resetRun: ({ wipeMeta } = {}) => {', '      dgReinit: () => {')} })`;
  const run = vm.runInContext(code, ctx).resetRun;
  run({ wipeMeta: false });
  assert.equal(clock.paused, 1, 'PlaytimeInit @0x4f79c clears the bank, not +0x68');
  assert.equal(clock.runMs, 0, 'the 64-bit bank is cleared');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
