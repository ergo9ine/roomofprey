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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { createRoP3AudioAdapter } from '../src/ui/rop3/audio.js';
import { classifyRoP3Effect } from '../src/game/rop3/boot.js';
import { loadRoP3Scenario } from '../src/game/rop3/scenario.js';
import { decodeRoP3FunctionChunk } from '../src/game/rop3/opcode.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import * as M from '../src/game/rop3/minigames/index.js';
import { SUC_SWITCH, FAIL_SWITCH } from '../src/game/rop3/minigames/contract.js';
import { getSwitchEventRop3 } from '../src/game/rop3/state3.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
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
