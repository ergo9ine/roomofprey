/** S16 audio/vibration pack-3 parity pins (round 1).
 *
 *  Every expectation is re-derived from the APK's guest libroomofprey3.arm32
 *  (see the per-test address comments) and driven through the production
 *  modules: src/ui/rop3/audio.js, plus exact AST slices of src/app.js's host
 *  closures (drainRoP3Audio / applyRoP3RunLanding / resolveRoP3Minigame /
 *  rop3GameSlice / rop3OnAppShow) with a real RoP3GameSession where the
 *  finding names the host. No scratch/ file is read.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import {
  createRoP3AudioAdapter,
  bgmSrc,
  sfxSrc,
  SFX_ID_MAX,
} from '../src/ui/rop3/audio.js';
import { createRoP3TitleAdapter } from '../src/ui/rop3/index.js';
import { classifyRoP3Effect } from '../src/game/rop3/boot.js';
import { loadRoP3Scenario } from '../src/game/rop3/scenario.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { SUC_SWITCH, FAIL_SWITCH } from '../src/game/rop3/minigames/contract.js';
import { setSwitchEventRop3, getSwitchEventRop3 } from '../src/game/rop3/state3.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..');

/* ----------------------------------------------------- production slices -- */

const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const PRODUCTION = new Set([
  'sceneMusicByte', 'drainRoP3Audio', 'applyRoP3RunLanding',
  'resolveRoP3Minigame', 'rop3GameSlice', 'rop3OnAppShow', 'rop3OnAppHide',
  'rop3TitleLeafSlice', 'rop3FrontSlice', 'rop3CollectionSlice',
]);
const slices = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && PRODUCTION.has(node.id?.name)) {
    // sceneMusicByte exists for pack 2 and pack 3; the pack-3 host closure is
    // the later declaration, so keep the last occurrence.
    slices.set(node.id.name, APP_SRC.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
for (const name of ['sceneMusicByte', 'drainRoP3Audio', 'applyRoP3RunLanding', 'resolveRoP3Minigame', 'rop3GameSlice', 'rop3OnAppShow', 'rop3OnAppHide', 'rop3TitleLeafSlice', 'rop3FrontSlice', 'rop3CollectionSlice']) {
  assert.ok(slices.has(name), `missing production function ${name}`);
}

function runSlice(names, ctx) {
  const code = [...names].filter((n) => slices.has(n)).map((n) => slices.get(n)).join('\n');
  const exposed = [...names].filter((n) => slices.has(n));
  vm.runInContext(`${code}\nglobalThis.__slice = { ${exposed.join(', ')} };`,
    vm.createContext(ctx), { timeout: 10000 });
  return ctx;
}

/* ------------------------------------------------------------ fixtures -- */

const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8')));
const REAL_MAPS = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
const DIMS = new Map([...Array(256).keys()].map((id) => [id, { w: 275, h: 206 }]));

function realSession() {
  return new RoP3GameSession({
    maps: REAL_MAPS, sprites: [], imageDimensions: DIMS, gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
}

function syntheticSession({ conds = ['00'], funcs = [''], header = null, id = 0 } = {}) {
  const map = {
    id, imageId: 0, doors: [],
    ...(header ? { header } : {}),
    conditions: { count: conds.length, chunks: conds.map((hex, i) => ({ id: i, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, i) => ({ id: i, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  };
  return new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
}

/** Recorder players: create/play/pause/load are observable and no media runs. */
function recorder() {
  const log = [];
  const made = [];
  const createPlayer = (src) => {
    const name = path.basename(src);
    const el = {
      src, loop: false, volume: 1, playing: false, preload: '',
      play() { this.playing = true; log.push(['play', name]); return Promise.resolve(); },
      pause() { this.playing = false; log.push(['pause', name]); },
      load() { log.push(['load', name]); },
    };
    made.push(el);
    log.push(['create', name]);
    return el;
  };
  return { log, made, createPlayer };
}

function makeAdapter(rec = recorder()) {
  const adapter = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  adapter.mount();
  rec.log.length = 0;
  rec.made.length = 0; // drop the startup S_EFF bank from the per-test element list
  return { adapter, rec };
}

/* -------------------------------------------------- S16-02 landing BGM -- */

test('S16-02: a save landing stamps the scene header, runs the entry tick, then asserts BG02', async () => {
  // Map_eventSceneInfo @0x722c0 stamps SCR[4] into _iSceneBgmIdx/@0x722f4 and
  // _iBgmIdx/@0x722f8 without playback; EventMgr_onMsgMapEvent @0x4c41c runs
  // the initial entry tick at @0x4c430 and only then calls EventMgr_setPlayBg
  // at @0x4c448-@0x4c44c. Scene 10's VFS header byte 4 is 2 and its regular
  // entry f0 is a single op62 (title banner), so the final assertion plays BG02.
  const s = realSession();
  const { adapter, rec } = makeAdapter();
  const ctx = {
    canvas: { dataset: {} }, rop3Fx: { seen: 0, lastMap: undefined },
    rop3: { session: s, enterScene: (id) => s.loadMap(id), classifyEffect: classifyRoP3Effect, pack3: { scenario } },
    rop3RenderRoomWithBand: async () => ({}), rop3ResetWorldNav() {},
    importRoP3RunRecord() {}, rop3Host: { audio: adapter, saves: { saveProfile() {} } },
    requestRoP3QuickSave() {}, publishRoP3VmState() {}, notify() {},
  };
  runSlice(['sceneMusicByte', 'drainRoP3Audio', 'applyRoP3RunLanding'], ctx);
  await ctx.__slice.applyRoP3RunLanding({ run: { mapId: 10 } }, {});
  assert.equal(ctx.canvas.dataset.rop3SaveError, undefined, 'the landing must not fail');
  assert.equal(ctx.canvas.dataset.rop3AudioDrainError, undefined, 'the drain must not fail');
  assert.equal(s.mapId, 10);
  assert.equal(adapter.status().policy.requestedBgmIdx, 2, 'the landed header stamps request 2');
  assert.equal(adapter.status().policy.sceneBgmIdx, 2);
  assert.equal(adapter.status().bgmId, 2, 'the native final assertion starts BG02');
  assert.deepEqual(rec.log.filter(([op]) => op === 'play').map(([, name]) => name),
    [path.basename(bgmSrc(2))]);
});

/* ------------------------------------------- S16-17 map-entry ordering -- */

test('S16-17: an entry op91 override is applied before the map assertion, preserving the same BGM', async () => {
  // Map_eventSceneInfo only stamps. EventMgr_onMsgMapEvent @0x4c430 executes
  // the entry tick before asserting @0x4c448-@0x4c44c; scene 9's header byte 4
  // is 255 but its post-intro entry f1 begins op91(2) (@0x45c10), so the
  // existing BG02 (scene 10 header 2) is reasserted at the same position.
  const s = realSession();
  const { adapter, rec } = makeAdapter();
  const ctx = {
    canvas: { dataset: {} }, rop3Fx: { seen: 0, lastMap: undefined },
    rop3: { session: s, enterScene: (id) => s.loadMap(id), classifyEffect: classifyRoP3Effect, pack3: { scenario } },
    rop3RenderRoomWithBand: async () => ({}), rop3ResetWorldNav() {},
    importRoP3RunRecord() {}, rop3Host: { audio: adapter, saves: { saveProfile() {} } },
    requestRoP3QuickSave() {}, publishRoP3VmState() {}, notify() {},
  };
  runSlice(['sceneMusicByte', 'drainRoP3Audio', 'applyRoP3RunLanding'], ctx);
  await ctx.__slice.applyRoP3RunLanding({ run: { mapId: 10 } }, {});
  for (let i = 0; i < 40 && s.wait !== null; i += 1) s.tick(50);
  assert.equal(s.wait, null, 'scene 10 reaches room idle');
  assert.equal(adapter.status().bgmId, 2);
  rec.log.length = 0;
  // scene 9's own introductory f0 writes event92 at byte 328 (op96(92,0,1));
  // the normal room-door return then takes the f1 entry (op91(2) at byte 0).
  setSwitchEventRop3(s.game, 92, 1);
  s.loadMap(9);
  ctx.__slice.drainRoP3Audio();
  assert.equal(s.mapId, 9);
  assert.deepEqual(rec.log, [], 'header 255 -> entry 91(2) -> assert 2 never stops or restarts BG02');
  assert.equal(adapter.status().bgmId, 2);
  assert.equal(adapter.status().policy.requestedBgmIdx, 2);
});

/* --------------------------------------- S16-03 minigame return audio -- */

test('S16-03: real scene 61 minigame 7 return scripts (success and failure) stay silent through the first dialogue', async () => {
  // MiniGame_ExitMiniGame @0x7d538 arms _mapToLoad(origin) @0x7d598/@0x7d59c
  // and LoadFrame_setLoadWhat(4) @0x7d5a0 -> Map_loadMap -> Map_eventSceneInfo
  // @0x722c0. Scene 61's VFS header byte 4 is 255 (silence). Native
  // EventMgr_OnMsgEvent @0x4c41c installs EventMgr_Proc @0x49924 and
  // EventMgr_Render @0x4c024, not GameFrame_Process @0x51ef8. Shipped return
  // scripts f25 (success) and f24 (failure) do not request op91(4) until byte 27/11,
  // after dialogues 75/72. Gating firstDraw on true room idle keeps both dialogues silent.
  for (const success of [true, false]) {
    const s = realSession();
    s.loadMap(61);
    while (s.wait !== null || s.funcQueue.length > 0) {
      if (s.wait === 'dialogue') s.advanceDialogue();
      s.tick(50);
    }
    s.effects.length = 0; // drain initial map-entry effects

    const { adapter, rec } = makeAdapter();
    adapter.handle({ type: 'opcode', opcode: 91, operand: 4 }); // room BGM before minigame
    assert.equal(adapter.status().bgmId, 4);

    s.wait = 'minigame';
    s.pendingRequest = { type: 'minigame', slot: 7 };

    const ctx = {
      canvas: { dataset: {} }, rop3Fx: { seen: 0, lastMap: 61 },
      rop3Mini: { slot: 7, state: { done: false, success } },
      rop3: { session: s, classifyEffect: classifyRoP3Effect, pack3: { scenario }, syncSceneFromVm() {} },
      rop3Session: { minigameResolve: (pack) => s.resolveMinigame(pack) },
      rop3RenderRoomWithBand: async () => {}, rop3ResetWorldNav() {},
      disposeRoP3MiniGame() {}, ROP3_MG_SUC_SWITCH: SUC_SWITCH, ROP3_MG_FAIL_SWITCH: FAIL_SWITCH,
      getSwitchEventRop3, rop3Host: { audio: adapter, saves: {} },
      requestRoP3QuickSave() {}, publishRoP3VmState() {}, notify() {},
      rop3SliceBusy: false, rop3GameStarted: true,
      rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
      rop3Shell: { menu: null, leaf: null, collection: null },
      rop3SelectFrameNo: 0, rop3DialoguePaging: { pageIndex: 0 },
      syncRoP3SelectMount() {}, rop3PublishWorld3Dispatch() {}, rop3FinishWorldDispatchJournal() {},
      rop3PaintWaitOverlays() {}, syncRoP3DialoguePaging() {}, rop3ConsumeMainMenuHandoff: () => false,
      rop3PaintRoomAndDialogue: async () => {},
    };
    runSlice(['sceneMusicByte', 'drainRoP3Audio', 'resolveRoP3Minigame', 'rop3GameSlice'], ctx);
    rec.log.length = 0;
    await ctx.__slice.resolveRoP3Minigame(ctx.rop3Mini.state);
    assert.equal(s.mapId, 61);
    assert.equal(adapter.status().bgmId, 4, 'BG04 continues playing on resolve before loader frame (S13-02)');
    assert.equal(adapter.status().policy.requestedBgmIdx, 4, 'requested BGM remains 4 during acknowledgement');

    let sliceCount = 0;
    while (s.wait !== 'dialogue' && sliceCount < 20) {
      await ctx.__slice.rop3GameSlice();
      sliceCount += 1;
    }
    assert.equal(s.wait, 'dialogue', 'reached return dialogue');
    assert.equal(s.dialogue?.rawText, success ? '}문을 양 옆으로 열어젖혔다.&' : '}문을 열어젖히기엔 힘이 부족했다.&');
    assert.equal(adapter.status().bgmId, null, `${success ? 'success' : 'failure'} dialogue must be silent`);
    assert.equal(adapter.status().policy.requestedBgmIdx, -1);
  }
});

/* ------------------------------------------- S16-08 + S16-18 volume -- */

test('S16-08/S16-18: volume OFF mutes only the retained latest stream of each sample', () => {
  // SM_SetVolume @0x8a27c stores the cell then live-applies (@0x8a2a4-
  // @0x8a2b0) through AndroidService::setSoundVolume -> AudioBridge.call
  // (applySoundVolume code_off 0x3c1d4 pc27-41), which walks each sample's ONE
  // retained streamId. playSound code_off 0x3c480 pc24 overwrites that id, so
  // older overlapping instances keep their old gain (the S16-18 original bug).
  const { adapter, rec } = makeAdapter();
  adapter.handle({ type: 'options', row: 0, value: 5 }); // ping 1 (full)
  adapter.handle({ type: 'options', row: 1, value: 0 }); // BGM off: no ping
  adapter.handle({ type: 'options', row: 1, value: 1 }); // ping 2 (full)
  adapter.handle({ type: 'options', row: 2, value: 0 }); // EFFECT off: no ping
  adapter.handle({ type: 'options', row: 2, value: 1 }); // ping 3 (full)
  const pings = rec.made.filter((el) => el.src === sfxSrc(0));
  assert.equal(pings.length, 3, 'three option feedback pings (S_EFF_00)');
  assert.deepEqual(pings.map((el) => el.volume), [1, 1, 1]);
  adapter.handle({ type: 'options', row: 0, value: 0 }); // the volume OFF tap
  const after = rec.made.filter((el) => el.src === sfxSrc(0));
  assert.equal(after.length, 4, 'the OFF tap itself issues its own feedback ping');
  assert.deepEqual(after.slice(0, 3).map((el) => el.volume), [1, 1, 0],
    'S16-08: the retained latest ping is muted; S16-18: the two older tails stay audible');
  assert.equal(after[3].volume, 0, 'the new feedback ping is created at the OFF level');
});

/* --------------------------------------------------- S16-09 hide SFX -- */

test('S16-09: hiding stops the BGM but leaves ordinary one-shot effects running', () => {
  // MainFrame_HideNotify @0x6e5f4 invokes the installed GameFrame_HideNotify
  // @0x50180 / MainFrame_GameHideNotifySM @0x6e584 and tails SM_StopSound
  // @0x8a438 -> StopBgmSound @0x8a3c8, which touches only _pBgmClip. No
  // SoundPool clip is paused/freed; ResumeSound @0x8a1ac only considers
  // effect ids 126/127 (absent from the shipped scripts).
  const { adapter, rec } = makeAdapter();
  adapter.handle({ type: 'mapHeader', music: 4 });
  adapter.handle({ type: 'bgmReassert' });
  adapter.handle({ type: 'opcode', opcode: 92, operand: 31 });
  const sfxEl = rec.made.find((el) => el.src === sfxSrc(31));
  assert.equal(sfxEl.playing, true);
  rec.log.length = 0;
  adapter.suspend();
  assert.equal(sfxEl.playing, true, 'the one-shot is not paused on hide');
  assert.equal(adapter.status().sfxLive, 1);
  assert.equal(rec.log.some(([op, name]) => op === 'pause' && name === path.basename(sfxSrc(31))), false);
  rec.log.length = 0;
  adapter.resume({ inGame: true });
  assert.equal(sfxEl.playing, true, 'returning does not discard the one-shot tail');
  assert.equal(adapter.status().sfxLive, 1);
});

/* ------------------------------------- S16-10 in-game stale-latch show -- */

test('S16-10: an in-game foreground after a scripted release re-arms the loaded latch and the polls restore it', () => {
  // MainFrame_GameShowNotifySM @0x6e534 tails SM_PlayBg(1) only when
  // _bInGame != 0; PlayBgmSound @0x8a4bc with a null clip arms
  // _bBgmPlaying/_currentBgmClipIdx @0x8a51c-@0x8a540. CheckAndPlayBGM
  // @0x8a7e8 then reloads on one poll (res_loadBGMSound @0x8a7cc) and plays on
  // the next, although _iBgmIdx stays -1.
  const { adapter } = makeAdapter();
  adapter.handle({ type: 'opcode', opcode: 91, operand: 1 }); // BG01, scene 0 f1 @47
  adapter.handle({ type: 'opcode', opcode: 91, operand: 255 }); // release @121
  assert.equal(adapter.status().bgmId, null);
  adapter.suspend(); // the preceding hide (MainFrame_HideNotify -> SM_StopSound)
  const ctx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: true, rop3PumpLastTs: 100,
    rop3FramePeriodMs: 50, canvas: { dataset: {} }, rop3GameStarted: true,
    playtimePauseRoP3() {}, rop3PlayClock: {}, rop3: { session: { game: {} } },
    rop3Host: { audio: adapter },
  };
  runSlice(['rop3OnAppShow'], ctx);
  ctx.rop3OnAppShow();
  assert.equal(adapter.status().bgmId, null, 'ShowNotify arms the stale latch without a host play');
  assert.equal(adapter.status().policy.bgmArmed, true);
  assert.equal(adapter.status().policy.requestedBgmIdx, -1, '_iBgmIdx stays -1');
  adapter.poll();
  assert.equal(adapter.status().bgmId, null, 'poll 1 only reloads (res_loadBGMSound)');
  assert.equal(adapter.status().policy.clipLoaded, true);
  adapter.poll();
  assert.equal(adapter.status().bgmId, 1, 'poll 2 starts the loaded clip');
});

/* -------------------------------------- S16-12 universal post-flush poll -- */

test('S16-12: timerCB Process->Render->Flush->Poll boundary (title paint before play; help/options foreground restores BG00)', async () => {
  // timerCB 0x7ea68/0x7ea6c/0x7ea98/0x7ea9c is Process -> Render -> Flush -> Poll.
  // 1) Main menu paint must finish before the universal post-flush poll starts BG00:
  //    playIndex > paintIndex is true through the production slice and title adapter.
  // 2) Help/Options main opens retain the clip; the universal post-flush poll
  //    after title leaf paint restarts BG00 (bgmId becomes 0, not null).
  const order = [];
  const titleNative = {
    paintMenu: () => new Promise((resolve) => {
      setTimeout(() => { order.push('paint:title'); resolve({ kind: 'painted' }); }, 10);
    }),
    paintStart: () => Promise.resolve({}),
    paint: () => Promise.resolve('menu'),
    key: () => 'menu',
    resetMenu() {},
  };
  const title = createRoP3TitleAdapter({
    titleNative,
    publish: () => {},
    assets: () => null,
    session: { titleActivate() {}, titleHasSave: () => false, titleOnPhase() {} },
  });
  title.mount();
  title.openMainMenu();

  const { adapter: mainAdapter } = makeAdapter();
  mainAdapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
  assert.equal(mainAdapter.status().bgmId, 0);
  mainAdapter.suspend();
  assert.equal(mainAdapter.status().bgmId, null);
  mainAdapter.resume({ inGame: false });

  const wrappedMain = {
    ...mainAdapter,
    poll() {
      const before = mainAdapter.status().bgmId;
      mainAdapter.poll();
      if (before === null && mainAdapter.status().bgmId !== null) {
        order.push('play:bgm');
      }
    },
  };
  const mainCtx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: false, rop3PumpLastTs: 100,
    rop3FramePeriodMs: 50, canvas: { dataset: {} }, rop3GameStarted: false,
    playtimePauseRoP3() {}, rop3PlayClock: {}, rop3: { session: { game: {} } },
    rop3Host: { audio: wrappedMain, title },
    rop3Shell: { front: null, collection: null, titleLeaf: null },
    rop3SliceBusy: false,
  };
  runSlice(['rop3GameSlice'], mainCtx);
  await mainCtx.__slice.rop3GameSlice();
  const paintIndex = order.indexOf('paint:title');
  const playIndex = order.indexOf('play:bgm');
  assert.ok(paintIndex >= 0, 'title paint occurred');
  assert.ok(playIndex >= 0, 'bgm play occurred');
  assert.ok(playIndex > paintIndex, 'paint completes before post-flush poll starts play');

  // Help / Options leaf:
  const leafOrder = [];
  const { adapter: leafAdapter } = makeAdapter();
  leafAdapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
  assert.equal(leafAdapter.status().bgmId, 0);
  leafAdapter.suspend();
  assert.equal(leafAdapter.status().bgmId, null);

  const leafCtx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: true, rop3PumpLastTs: 100,
    rop3FramePeriodMs: 50, canvas: { dataset: {} }, rop3GameStarted: false,
    playtimePauseRoP3() {}, rop3PlayClock: {}, rop3: { session: { game: {} } },
    rop3Host: { audio: leafAdapter },
    rop3Shell: { front: null, collection: null, titleLeaf: { kind: 'opt', paper: { changePaperState() {} }, st: { sel: [] }, mainSel: 0 } },
    rop3SliceBusy: false,
    rop3TitleLeafSlice: async () => { leafOrder.push('paint:leaf'); },
  };
  runSlice(['rop3OnAppShow', 'rop3GameSlice'], leafCtx);
  leafCtx.__slice.rop3OnAppShow();
  assert.equal(leafAdapter.status().bgmId, null, 'foreground notification itself issues no play');
  await leafCtx.__slice.rop3GameSlice();
  assert.deepEqual(leafOrder, ['paint:leaf'], 'leaf painted');
  assert.equal(leafAdapter.status().bgmId, 0, 'post-flush poll after title leaf paint restarts BG00');
});

const NON_GAME_OWNERS = ['front', 'collection', 'titleLeaf', 'title', 'start', 'menu'];
const GAME_OWNERS = ['room-idle', 'gameover', 'credits'];

function setupNonGameOwner(ownerName) {
  let finishPaint = null;
  let paintsStarted = 0;
  const { adapter } = makeAdapter();
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
  adapter.suspend();
  adapter.resume({ inGame: false });
  const order = [];
  let pollCount = 0;
  const wrappedAudio = {
    ...adapter,
    poll() {
      pollCount += 1;
      const before = adapter.status().bgmId;
      adapter.poll();
      if (before === null && adapter.status().bgmId !== null) order.push('play:bgm');
    },
  };

  const frontObj = { from: null };
  const collObj = { view: 'ending', end: {}, coll: { cnt: { end: 0 } } };
  const leafObj = { kind: 'opt', paper: { changePaperState() {} }, st: { sel: [] }, mainSel: 0 };

  const paintHandler = () => {
    paintsStarted += 1;
    order.push('paint-start');
    return new Promise((resolve) => {
      finishPaint = (val) => {
        order.push('paint-end');
        resolve(val ?? { paperMot: 1, calls: [] });
      };
    });
  };

  let titleAdapter = null;
  if (['title', 'start', 'menu'].includes(ownerName)) {
    const titleNative = {
      paint: ownerName === 'title' ? paintHandler : () => Promise.resolve(),
      paintStart: ownerName === 'start' ? paintHandler : () => Promise.resolve(),
      paintMenu: ownerName === 'menu' ? paintHandler : () => Promise.resolve(),
      openStart: () => {},
      key: () => 'title',
      startReady: () => true,
      resetMenu() {},
    };
    titleAdapter = createRoP3TitleAdapter({
      titleNative,
      publish: () => {},
      session: { titleActivate() {}, titleHasSave: () => false, titleOnPhase() {} },
    });
    titleAdapter.mount();
    if (ownerName === 'menu') {
      titleAdapter.openMainMenu();
    } else if (ownerName === 'start') {
      titleAdapter.openMainMenu();
      titleAdapter.handleKey('OK');
    }
  }

  let tokenValid = true;
  const ctx = {
    gate: { isCurrent: () => tokenValid }, token: 1, rop3AppHidden: false, rop3GameStarted: false,
    rop3SliceBusy: false,
    rop3Shell: {
      front: ownerName === 'front' ? frontObj : null,
      collection: ownerName === 'collection' ? collObj : null,
      titleLeaf: ownerName === 'titleLeaf' ? leafObj : null,
    },
    rop3Host: {
      audio: wrappedAudio,
      front: { frame: () => ({ describe: 'test', mode: 'test', surface: 'rank' }) },
      title: titleAdapter ?? { status: () => ({ menuSel: 0 }) },
      vibe: { cancel() {} },
    },
    rop3FrontPending: null,
    rop3CollPending: null,
    rop3TitleLeafPending: null,
    rop3NotebookTextOf: () => '', rop3Catalogs: {}, canvas: { dataset: {} },
    rop3CatNs: {}, rop3SafeSwitch: () => 0, rop3CollEndOn: () => 0, getEndSection: () => 0,
    rop3NbTextWidth: () => 0, describeRoP3EndingNative: () => ({}),
    rop3NbKwCtx: () => ({ getSwitchKeyword: () => 0 }),
    rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0, 1],
    rop3HelpLines: () => 6,
    rop3HelpPageScroll: (lines, { step }) => Math.max(0, Math.ceil(lines / (step || 6)) - 1),
    rop3ShellText: () => '',
    rop3: {
      session: { game: {} },
      paintFrontFrame: paintHandler,
      paintCollectionFrame: paintHandler,
      paintTitleLeafFrame: paintHandler,
    },
  };

  runSlice(['rop3FrontSlice', 'rop3CollectionSlice', 'rop3TitleLeafSlice', 'rop3OnAppHide', 'rop3GameSlice'], ctx);

  return {
    ctx, adapter, order,
    getPollCount: () => pollCount,
    getPaintsStarted: () => paintsStarted,
    finishPaint: () => finishPaint && finishPaint(),
    invalidateToken: () => { tokenValid = false; },
  };
}

function setupGameOwner(ownerName, { armedUnloaded = false } = {}) {
  let finishPaint = null;
  let pollCount = 0;
  const { adapter } = makeAdapter();
  if (armedUnloaded) {
    adapter.handle({ type: 'opcode', opcode: 91, operand: 3 });
    adapter.handle({ type: 'opcode', opcode: 28 });
    adapter.handle({ type: 'opcode', opcode: 91, operand: 3 });
  } else {
    adapter.handle({ type: 'opcode', opcode: 91, operand: 3 });
    adapter.suspend();
    adapter.resume({ inGame: true });
  }
  const wrappedAudio = {
    ...adapter,
    poll() {
      pollCount += 1;
      adapter.poll();
    },
  };

  let tokenValid = true;
  const snap = {
    wait: ownerName === 'room-idle' ? null : ownerName,
    error: false,
    dialogue: null,
  };

  const session = {
    mapId: 1,
    wait: snap.wait,
    funcQueue: [],
    snapshot: () => snap,
    tick() {},
    game: {},
  };

  const ctx = {
    gate: { isCurrent: () => tokenValid }, token: 1, rop3AppHidden: false, rop3GameStarted: true,
    rop3SliceBusy: false, rop3Shell: { menu: null, leaf: null, front: null, collection: null, titleLeaf: null },
    rop3Host: {
      audio: wrappedAudio,
      gameover: {
        tick() {},
        status: () => ({ freed: false }),
        paint: () => {},
      },
      credits: {
        tick() {},
        status: () => ({ done: false }),
        paint: () => {},
      },
      saves: {},
      vibe: { cancel() {} },
    },
    rop3Mini: null,
    rop3Fx: {},
    rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
    rop3SelectFrameNo: 0,
    rop3DialoguePaging: { pageIndex: 0 },
    syncRoP3SelectMount() {}, rop3PublishWorld3Dispatch() {}, rop3FinishWorldDispatchJournal() {},
    publishRoP3VmState() {}, rop3PaintWaitOverlays() {}, rop3ResetWorldNav() {},
    syncRoP3DialoguePaging() {}, rop3ConsumeMainMenuHandoff: () => false,
    ensureRoP3GameOverMount() {},
    ensureRoP3CreditsMount() {},
    rop3RenderRoomWithBand: () => new Promise((resolve) => {
      finishPaint = resolve;
    }),
    rop3PaintRoomAndDialogue: () => Promise.resolve(),
    canvas: { dataset: {} },
    rop3: { session },
  };

  runSlice(['drainRoP3Audio', 'rop3OnAppHide', 'rop3GameSlice'], ctx);

  return {
    ctx, adapter,
    getPollCount: () => pollCount,
    finishPaint: () => finishPaint && finishPaint(),
    invalidateToken: () => { tokenValid = false; },
  };
}

test('S16-12 regression: overlapping frame delivery during pending paint serializes through in-flight paint (every non-game owner)', async () => {
  // timerCB 0x7ea68 (Process), 0x7ea6c (Render), 0x7ea98 (Flush), 0x7ea9c (CheckPlayBGM), 0x7eaac (schedule next timer).
  // When a second frame arrives while paint is pending for any non-game owner (titleLeaf, front, collection,
  // or title adapter phases title/start/menu), the owner serializes through its in-flight paint promise.
  // Audio play must never occur before paint completes, and only one paint must be initiated.
  for (const owner of NON_GAME_OWNERS) {
    const h = setupNonGameOwner(owner);
    const p1 = h.ctx.__slice.rop3GameSlice();
    const p2 = h.ctx.__slice.rop3GameSlice();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(h.getPaintsStarted(), 1, `${owner} overlap: exactly one paint started`);
    assert.equal(h.adapter.status().bgmId, null, `${owner} overlap: bgm null while paint in flight`);
    assert.deepEqual(h.order, ['paint-start'], `${owner} overlap: only paint-start before release`);
    h.finishPaint();
    await Promise.all([p1, p2]);
    assert.deepEqual(h.order, ['paint-start', 'paint-end', 'play:bgm'], `${owner} overlap: play strictly follows paint-end`);
    assert.equal(h.adapter.status().bgmId, 0, `${owner} overlap: bgm played after paint`);
  }

  // Game-started room-idle: rop3SliceBusy stops a second delivery from running a second slice while room paint is held.
  const hGame = setupGameOwner('room-idle');
  let roomPaintCalls = 0;
  const origPaint = hGame.ctx.rop3RenderRoomWithBand;
  hGame.ctx.rop3RenderRoomWithBand = () => {
    roomPaintCalls += 1;
    return origPaint();
  };
  const p1Game = hGame.ctx.__slice.rop3GameSlice();
  const p2Game = hGame.ctx.__slice.rop3GameSlice();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(hGame.getPollCount(), 1, 'room-idle overlap: exactly one pre-poll while paint is held');
  assert.equal(roomPaintCalls, 1, 'room-idle overlap: rop3SliceBusy prevented concurrent room paint');
  hGame.finishPaint();
  await Promise.all([p1Game, p2Game]);
  assert.equal(hGame.getPollCount(), 2, 'room-idle overlap: exactly two polls after completion');
});

test('S16-12 regression: hide during in-flight paint suppresses post-flush poll (every non-game owner stays silent)', async () => {
  // Native MainFrame_HideNotify 0x6e624 unsets the timer and 0x6e640 stops sound (SM_StopSound).
  // When rop3OnAppHide pauses BG00 during an in-flight paint for any non-game owner, completion of the
  // awaited paint must recheck rop3AppHidden and never poll audio, keeping the port silent.
  for (const owner of NON_GAME_OWNERS) {
    const h = setupNonGameOwner(owner);
    const p1 = h.ctx.__slice.rop3GameSlice();
    await new Promise((r) => setTimeout(r, 10));
    h.ctx.__slice.rop3OnAppHide();
    assert.equal(h.ctx.rop3AppHidden, true);
    assert.equal(h.adapter.status().bgmId, null);
    h.finishPaint();
    await p1;
    assert.equal(h.adapter.status().bgmId, null, `${owner} hide: bgm stays null after release when hidden`);
  }
});

test('S16-12 regression: stale gate token and owner change during paint suppress post-flush poll (every non-game owner)', async () => {
  // Native timerCB 0x7ea48-0x7eaac is straight-line and polls unconditionally; hide is native
  // (MainFrame_HideNotify 0x6e624 unsets the timer, 0x6e640 stops the BGM via StopBgmSound 0x8a3c8).
  // The stale-token and owner-change guards are web port adaptations of asynchronous paint promises:
  // if gate.isCurrent(token) returns false or the active owner changes during an awaited paint,
  // rop3GameSlice returns early without calling audio.poll().
  for (const owner of NON_GAME_OWNERS) {
    // Stale gate token:
    const hToken = setupNonGameOwner(owner);
    const p1Token = hToken.ctx.__slice.rop3GameSlice();
    await new Promise((r) => setTimeout(r, 10));
    hToken.invalidateToken();
    hToken.finishPaint();
    await p1Token;
    assert.equal(hToken.getPollCount(), 0, `${owner} stale token: no audio poll`);
    assert.equal(hToken.adapter.status().bgmId, null);

    // Active owner change:
    if (['title', 'start', 'menu'].includes(owner)) {
      const takeovers = [
        { desc: 'front', apply: (ctx) => { ctx.rop3Shell.front = { from: null }; } },
        { desc: 'collection', apply: (ctx) => { ctx.rop3Shell.collection = { from: null }; } },
        { desc: 'titleLeaf', apply: (ctx) => { ctx.rop3Shell.titleLeaf = { kind: 'help' }; } },
        { desc: 'rop3GameStarted', apply: (ctx) => { ctx.rop3GameStarted = true; } },
      ];
      for (const t of takeovers) {
        const hTakeover = setupNonGameOwner(owner);
        const pTakeover = hTakeover.ctx.__slice.rop3GameSlice();
        await new Promise((r) => setTimeout(r, 10));
        t.apply(hTakeover.ctx);
        hTakeover.finishPaint();
        await pTakeover;
        assert.equal(hTakeover.getPollCount(), 0, `${owner} owner takeover by ${t.desc}: no audio poll`);
        assert.equal(hTakeover.adapter.status().bgmId, null);
      }
    } else {
      const hOwner = setupNonGameOwner(owner);
      const p1Owner = hOwner.ctx.__slice.rop3GameSlice();
      await new Promise((r) => setTimeout(r, 10));
      if (owner === 'front') hOwner.ctx.rop3Shell.front = null;
      else if (owner === 'collection') hOwner.ctx.rop3Shell.collection = null;
      else if (owner === 'titleLeaf') hOwner.ctx.rop3Shell.titleLeaf = null;
      hOwner.finishPaint();
      await p1Owner;
      assert.equal(hOwner.getPollCount(), 0, `${owner} owner change: no audio poll`);
      assert.equal(hOwner.adapter.status().bgmId, null);
    }
  }
});

test('S16-12 regression: game-started owners (room-idle, gameover, credits) suppress post-flush poll when hidden or on stale token', async () => {
  // Game-started frames:
  // - room-idle: GameFrame_Process entry poll @0x51eb8/@0x51ee0 + timerCB post-flush poll @0x7ea9c = 2 polls.
  // - credits: EventMgr_Render entry poll @0x4c27c (em+0x503 stays 0xff) + timerCB post-flush poll @0x7ea9c = 2 polls.
  // - gameover: EventMgr_Render @0x4bffc-0x4c004 skips entry poll when em+0x503 !== 0xff -> only timerCB post-flush poll @0x7ea9c = 1 poll.
  // MainFrame_HideNotify unsets the timer; if hidden or gate token is stale, post-flush poll is suppressed.
  for (const owner of GAME_OWNERS) {
    // Check 1: Normal completion
    const hNorm = setupGameOwner(owner);
    const pNorm = hNorm.ctx.__slice.rop3GameSlice();
    if (owner === 'room-idle') {
      await new Promise((r) => setTimeout(r, 10));
      hNorm.finishPaint();
    }
    await pNorm;
    const expectedNormal = { 'room-idle': 2, credits: 2, gameover: 1 }[owner];
    assert.equal(hNorm.getPollCount(), expectedNormal, `${owner} normal: exactly ${expectedNormal} audio poll(s) occurred (GameFrame_Process / EventMgr_Render entry and post-flush)`);

    // Check 2: Hidden during paint / frame
    const hHide = setupGameOwner(owner);
    if (owner === 'room-idle') {
      const pHide = hHide.ctx.__slice.rop3GameSlice();
      await new Promise((r) => setTimeout(r, 10));
      const beforePolls = hHide.getPollCount();
      hHide.ctx.__slice.rop3OnAppHide();
      hHide.finishPaint();
      await pHide;
      assert.equal(hHide.getPollCount(), beforePolls, `${owner} hidden during paint: no post-flush poll`);
    } else {
      hHide.ctx.rop3AppHidden = true;
      await hHide.ctx.__slice.rop3GameSlice();
      const expectedHidden = owner === 'gameover' ? 0 : 1;
      assert.equal(hHide.getPollCount(), expectedHidden, `${owner} hidden: only entry poll occurred for credits, 0 for gameover, post-await poll suppressed`);
    }

    // Check 3: Stale token
    const hStale = setupGameOwner(owner);
    if (owner === 'room-idle') {
      const pStale = hStale.ctx.__slice.rop3GameSlice();
      await new Promise((r) => setTimeout(r, 10));
      const beforePolls = hStale.getPollCount();
      hStale.invalidateToken();
      hStale.finishPaint();
      await pStale;
      assert.equal(hStale.getPollCount(), beforePolls, `${owner} stale token: no post-flush poll`);
    } else {
      hStale.invalidateToken();
      await hStale.ctx.__slice.rop3GameSlice();
      const expectedStale = owner === 'gameover' ? 0 : 1;
      assert.equal(hStale.getPollCount(), expectedStale, `${owner} stale token: only entry poll occurred for credits, 0 for gameover, post-await poll suppressed`);
    }
  }

  // Check 4: Armed unloaded BGM in gameover (1 poll per frame: frame 1 reloads clip, frame 2 starts clip)
  const hArmed = setupGameOwner('gameover', { armedUnloaded: true });
  assert.equal(hArmed.adapter.status().bgmId, null);
  await hArmed.ctx.__slice.rop3GameSlice();
  assert.equal(hArmed.getPollCount(), 1, 'gameover armed BGM frame 1: exactly 1 post-flush poll occurred');
  assert.equal(hArmed.adapter.status().bgmId, null, 'gameover armed BGM frame 1: clip reloaded but BGM not started yet');
  await hArmed.ctx.__slice.rop3GameSlice();
  assert.equal(hArmed.getPollCount(), 2, 'gameover armed BGM frame 2: second post-flush poll occurred');
  assert.equal(hArmed.adapter.status().bgmId, 3, 'gameover armed BGM frame 2: BGM 3 starts playing');
});

/* ---------------------------------- S16-11 effect dispatch ordering -- */

test('S16-11: an op92 request is issued during the tick, before the awaited room paint', async () => {
  // EventMgr_setParam1 @0x45b18 op92 arm 0x45c34-0x45c40 immediately tails
  // SM_PlayEff; EventMgr_Render @0x4c024 ticks the script before drawing and
  // timerCB @0x7ea6c renders then flushes. The host therefore must dispatch the
  // effect before awaiting rop3RenderRoomWithBand.
  const s = syntheticSession({ funcs: ['5c15'] }); // op92(21)
  s.loadMap(0);
  assert.equal(s.wait, null);
  const order = [];
  const { adapter, rec } = makeAdapter();
  const recPlayer = rec.createPlayer;
  const ctx = makeSliceCtx(s, adapter, order, recPlayer);
  await ctx.__slice.rop3GameSlice();
  const play = order.findIndex((x) => x === `play:${path.basename(sfxSrc(21))}`);
  const paint = order.indexOf('paint:start');
  assert.ok(play >= 0, `effect 21 was requested (${order.join(',')})`);
  assert.ok(paint >= 0, 'the room painted');
  assert.ok(play < paint, `the effect request precedes the room paint (${order.join(',')})`);
  assert.equal(ctx.canvas.dataset.rop3HostError, undefined);
});

/* -------------------------------- S16-13 first-draw resurrection -- */

test('S16-13: returning to room idle re-arms the loaded latch and two polls play it', async () => {
  // EventMgr_tickEvent @0x4bfd0 -> GameFrame_SetElementFunc -> SetFirstDraw
  // @0x50338/@0x50344 (frame+4 = 1); the first GameFrame_Process polls
  // @0x51eb8/@0x51ee0 then unconditionally calls SM_PlayBg(1) @0x51ef8. With a
  // released clip that only arms the stale ID; timerCB's post-flush poll
  // reloads it and the next room Process poll plays it.
  const s = syntheticSession({ funcs: ['5b03'] }); // op91(3)
  s.loadMap(0);
  assert.equal(s.wait, null);
  assert.equal(s._parFirstDraw, true, 'SetElementFunc armed the first draw');
  const order = [];
  const { adapter, rec } = makeAdapter();
  const ctx = makeSliceCtx(s, adapter, order, rec.createPlayer);
  // Establish BG03 through the production slice, then release it exactly as a
  // script op91(255) does (scene 131 f13/19 release at byte 76) and requeue the
  // native first draw of the next GameFrame entry.
  await ctx.__slice.rop3GameSlice();
  assert.equal(adapter.status().bgmId, 3);
  adapter.handle({ type: 'opcode', opcode: 91, operand: 255 });
  assert.equal(adapter.status().bgmId, null);
  s.situReenter(); // EventMgr_tickEvent @0x4bfd0 -> GameFrame_SetElementFunc -> SetFirstDraw
  assert.equal(s._parFirstDraw, true);
  order.length = 0;
  await ctx.__slice.rop3GameSlice(); // first room frame: firstDraw PlayBg + post-flush poll
  assert.equal(adapter.status().bgmId, null, 'the first-draw frame does not start the clip');
  assert.equal(adapter.status().policy.bgmArmed, false);
  assert.equal(adapter.status().policy.clipLoaded, true, 'the post-flush poll reloaded the latch');
  await ctx.__slice.rop3GameSlice(); // next room Process: entry poll
  assert.equal(adapter.status().bgmId, 3, 'the next room poll plays the stale loaded track');
  assert.equal(adapter.status().policy.requestedBgmIdx, -1, 'the requested cell was never re-set');
});

test('S16-13: active events with _parFirstDraw do not resurrect until true room idle', async () => {
  // EventMgr_Proc @0x49924 has no PlayBg and EventMgr_Render only polls the
  // cleared sound state. Only the true GameFrame room-idle owner (snap.wait === null
  // && funcQueue.length === 0) calls firstDraw (GameFrame_Process @0x51ef8).
  const s = syntheticSession({ funcs: ['5b03'] }); // op91(3)
  s.loadMap(0);
  const order = [];
  const { adapter, rec } = makeAdapter();
  const ctx = makeSliceCtx(s, adapter, order, rec.createPlayer);
  await ctx.__slice.rop3GameSlice();
  assert.equal(adapter.status().bgmId, 3);
  adapter.handle({ type: 'opcode', opcode: 91, operand: 255 }); // silence
  assert.equal(adapter.status().bgmId, null);

  s.situReenter(); // arms s._parFirstDraw = true
  assert.equal(s._parFirstDraw, true);

  // Active event frame with non-null wait: must NOT trigger firstDraw
  s.wait = 'yield';
  await ctx.__slice.rop3GameSlice();
  assert.equal(adapter.status().policy.clipLoaded, false, 'active event wait suppresses firstDraw reload');
  assert.equal(adapter.status().bgmId, null, 'active event wait keeps silence');

  // Active event frame with queued function: must NOT trigger firstDraw
  s.wait = null;
  s.funcQueue.push(24);
  await ctx.__slice.rop3GameSlice();
  assert.equal(adapter.status().policy.clipLoaded, false, 'active event queue suppresses firstDraw reload');
  assert.equal(adapter.status().bgmId, null, 'active event queue keeps silence');

  // Return to true room idle: firstDraw triggers and post-flush poll reloads
  s.funcQueue.length = 0;
  await ctx.__slice.rop3GameSlice();
  assert.equal(adapter.status().policy.clipLoaded, true, 'room idle triggers firstDraw and reloads latch');
  assert.equal(adapter.status().bgmId, null, 'first-draw frame does not yet play');

  // Next room frame plays the resurrected latch
  await ctx.__slice.rop3GameSlice();
  assert.equal(adapter.status().bgmId, 3, 'resurrected latch plays at room idle');
  assert.equal(adapter.status().policy.requestedBgmIdx, -1, 'the requested cell remains -1');
});

/* ------------------------------------------ S16-14 eight-stream pool -- */

test('S16-14: more than eight concurrent effect streams keep only the eight newest', () => {
  // AudioBridge.init code_off 0x3c308 pc56-58: SoundPool.Builder.setMaxStreams(8);
  // playSound code_off 0x3c480 pc18-24 issues a fresh SoundPool.play per request.
  const { adapter, rec } = makeAdapter();
  for (let i = 0; i < 9; i += 1) adapter.handle({ type: 'opcode', opcode: 92, operand: 0 });
  assert.equal(adapter.status().sfxLive, 8, 'the pool never holds nine streams');
  assert.equal(rec.log.filter(([op]) => op === 'create').length, 9, 'the ninth request still creates a stream');
  assert.equal(rec.log.filter(([op]) => op === 'pause').length, 1, 'the oldest live stream is evicted');
});

/* ------------------------------------------------ S16-15 effect bank -- */

test('S16-15: mount preloads the whole S_EFF_00..32 bank before any cue', () => {
  // MainFrame_Initialize @0x6e6f0 -> SM_soundMgrInit -> LoadEffectSound
  // @0x8a588 creates/loads S_EFF_00..32 into SOUNDPOOL clips during startup
  // (loop bound `cmp r8,#0x21` @0x8a634) before the splash/title/menu input.
  const rec = recorder();
  const adapter = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  adapter.mount();
  assert.equal(adapter.status().sfxBank, SFX_ID_MAX + 1, 'all 33 served effects are in the startup bank');
  for (let id = 0; id <= SFX_ID_MAX; id += 1) {
    assert.ok(rec.log.some(([op, name]) => op === 'create' && name === path.basename(sfxSrc(id))), `preloaded S_EFF_${id}`);
    assert.ok(rec.log.some(([op, name]) => op === 'load' && name === path.basename(sfxSrc(id))), `load() issued for S_EFF_${id}`);
  }
  assert.equal(rec.log.filter(([op]) => op === 'play').length, 0, 'preload never starts playback');
});

/* ---------------------- S16-05 original bug already reproduced -------- */

test('S16-05 (original bug): closing Sound options restores a track the script released', () => {
  // StopBgmSound @0x8a3c8 clears _currentBgmClipIdx/@0x8a3fc and
  // _bBgmPlaying (@0x8a180) but not _iBgIdx; OptSndMenu_KeyPressed close
  // @0x59c00 reads SM_getPlayBgIdx (@0x8a0dc) and reloads/plays that latch.
  const { adapter } = makeAdapter();
  adapter.handle({ type: 'opcode', opcode: 91, operand: 4 });
  adapter.handle({ type: 'opcode', opcode: 91, operand: 255 });
  assert.equal(adapter.status().requestedBgmIdx ?? adapter.status().policy.requestedBgmIdx, -1);
  assert.equal(adapter.status().bgmId, null);
  adapter.handle({ type: 'menu', menu: 'options', phase: 'open' });
  adapter.handle({ type: 'menu', menu: 'options', phase: 'close' });
  assert.equal(adapter.status().bgmId, 4, 'the stale loaded latch resurrects BG04');
  assert.equal(adapter.status().policy.requestedBgmIdx, -1, '_iBgmIdx is untouched by the restore');
});

/* -------------------------------------------------------- slice ctx ---- */

function makeSliceCtx(session, adapter, order, createPlayer) {
  const wrapped = {
    ...adapter,
    handle(event) {
      const intents = adapter.handle(event);
      for (const intent of intents) {
        if (intent.play === 'sfx') order.push(`play:${path.basename(sfxSrc(intent.id))}`);
        if (intent.play === 'bgm') order.push(`play:${path.basename(bgmSrc(intent.id))}`);
      }
      return intents;
    },
    poll() {
      adapter.poll();
      return [];
    },
  };
  const ctx = {
    rop3: { session, syncSceneFromVm() {}, classifyEffect: classifyRoP3Effect, pack3: { scenario } },
    canvas: { dataset: {} },
    rop3SliceBusy: false, rop3GameStarted: true,
    rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null, collection: null },
    rop3Host: { saves: {}, audio: wrapped },
    rop3Mini: null, rop3Fx: { seen: 0, lastMap: undefined },
    rop3SelectFrameNo: 0, rop3DialoguePaging: { pageIndex: 0 },
    syncRoP3SelectMount() {}, rop3PublishWorld3Dispatch() {}, rop3FinishWorldDispatchJournal() {},
    publishRoP3VmState() {}, rop3PaintWaitOverlays() {}, rop3ResetWorldNav() {},
    syncRoP3DialoguePaging() {}, rop3ConsumeMainMenuHandoff: () => false,
    requestRoP3QuickSave() {},
    rop3RenderRoomWithBand: async () => { order.push('paint:start'); await Promise.resolve(); order.push('paint:end'); },
    rop3PaintRoomAndDialogue: async () => { order.push('paint:start'); await Promise.resolve(); order.push('paint:end'); },
  };
  ctx.createPlayer = createPlayer; // not read; keeps the ctx inspectable
  return runSlice(['sceneMusicByte', 'drainRoP3Audio', 'rop3GameSlice'], ctx);
}
