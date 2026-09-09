/** Pack-2 S16-04 (round 3): Resuming during a room/minigame loader must not
 *  restart the old BGM synchronously inside ShowNotify.
 *
 * Native ARM32 ELF (libroomofprey2.arm32) + DEX AudioBridge:
 *  - LoadFrame_SetElementFunc @0x5b53c (@0x5b568-@0x5b578) loads MainFrame_Null
 *    (@0x5b884) once and stores it in BOTH stack callback slots ([sp, #4] and
 *    [sp]) before bl MainFrame_ElementAt (@0x5b980).
 *  - EventMgr_tickEvent @0x3fa04 installs LoadFrame loadWhat 4 (@0x3fab4-@0x3fab8)
 *    after op46 drains (or loadWhat 5 @0x3facc-@0x3fad0 after op24);
 *    MiniGame_LoadMiniGame @0x67ce0 installs LoadFrame loadWhat 6 (@0x67d00-@0x67d18)
 *    before LoadFrame_Process arm 6 (@0x5b760) calls MiniGame_LoadRes ->
 *    MiniGame_SetElementFunc (@0x67d40); MiniGame_ExitMiniGame @0x67ee8 installs
 *    LoadFrame loadWhat 4 (@0x67f34-@0x67f48).
 *  - MainFrame_HideNotify @0x5c0a8 invokes the installed hide callback (@0x5c0d4,
 *    MainFrame_Null), stops the timer (@0x5c0d8), and tail-branches to Stop
 *    (@0x5c0f4 -> StopBgmSound @0x71484 -> MC_mdaStop -> DEX stopMusic @0x3bf48,
 *    which stops and releases musicPlayer while SoundMgr retains _pBgmClip and
 *    _iBgIdx with _bBgmPlaying = 0).
 *  - MainFrame_ShowNotify @0x5c048 invokes the installed show callback (@0x5c074,
 *    MainFrame_Null — NOT SM_PlayBg(1)), arms the first resumed callback via
 *    MyTimer_setTimer (@0x5c078), and tail-branches to ResumeSound (@0x5c094 ->
 *    DEX resumeMusic @0x3beac, a no-op on the null musicPlayer). So ShowNotify
 *    starts NO music; playback waits for the destination loader and/or the first
 *    resumed timerCB CheckPlayBGM (@0x68cb4 -> CheckAndPlayBGM @0x7189c).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { loadRoP2Scenario, backgroundName } from '../src/game/rop2/scenario.js';
import { loadManifest } from '../src/resources/assets.js';
import { ROP2_PACK } from '../src/game/registry.js';
import {
  POPUP as ROP2_MG_POPUP,
  createMiniGame,
  stepMiniGame,
  applyPointer,
  miniKeyProcClearsLatch,
} from '../src/game/rop2/minigames/index.js';
import {
  createRoP2AudioAdapter,
  ROP2_SHOW_NOTIFY_DEFERRED_BGM_OWNERS,
  ROP2_SHOW_NOTIFY_NOOP_OWNERS,
} from '../src/ui/rop2/host/audio.js';
import { resolveRoP2InstalledElementOwner } from '../src/ui/rop2/host/index.js';
import {
  createRoP2KeyLatch,
  rop2TakeTouchPoint,
  rop2MiniGameProcessFrame,
} from '../src/ui/rop2/keylatch.js';
import { ROP2_DRAW_BACK, rop2DrawBackStep } from '../src/render/rop2/menu.js';
import {
  getRoP2FrameSliceMs,
  setRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  restoreRoP2DefaultFrameSliceMs,
} from '../src/game/rop2/cadence.js';
import { bgmSrc } from '../src/resources/rop2/audio-manifest.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const BGM_SRCS = new Set(Array.from({ length: 16 }, (_, i) => bgmSrc(i)));

const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const appAst = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module' });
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

function extractFunction(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) {
      found = node;
      return;
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(appAst);
  assert.ok(found, `Function ${name} not found in src/app.js`);
  return appSrc.slice(found.start, found.end);
}

function makeLoaderResumeHarness() {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });

  const dataset = {};
  const keyLatch = createRoP2KeyLatch();
  const players = [];
  let nowMs = 10_000;
  let sandbox = null;

  const hostCtx = {
    gameTickMs: 50,
    publish(k, v) { dataset[k] = String(v); },
    inGame: () => sandbox.rop2GameStarted && sandbox.rop2InstalledElementOwner() !== 'OptMenu',
    elementOwner: () => sandbox.rop2InstalledElementOwner(),
    createPlayer(src) {
      const p = {
        src,
        initialSrc: src,
        loop: false,
        volume: 1,
        paused: true,
        playCalls: 0,
        pauseCalls: 0,
        onended: null,
        onerror: null,
        play() {
          this.paused = false;
          this.playCalls += 1;
          return undefined;
        },
        pause() {
          this.paused = true;
          this.pauseCalls += 1;
        },
      };
      players.push(p);
      return p;
    },
  };

  const audio = createRoP2AudioAdapter(hostCtx);
  audio.mount();

  const rop2 = {
    session,
    pack2: { scenario },
    content: { textBanks: { 't/T_MINI': { entries: [] } } },
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: nowMs,
    lastSliceMs: 50,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
    advanceRoomTick: () => false,
    syncSceneFromVm() {},
    noteDialogueArt() {},
    primeFrameArt() {},
    isScenePaintPending: () => false,
    tickGameFrameSitu() {},
    noteGameFrameSetElement() {},
    noteEventReturnFrame() {},
  };

  const rop2Session = {
    sessionMapId: () => session.mapId,
    minigameCreateCtx: (slot) => session.minigameCreateCtx(slot),
    minigameResolve: (pack) => session.resolveMinigame(pack),
    minigameAdvanceClock: (deltaMs, clock) => {
      try { session.advanceGameClock(deltaMs, 1, clock); } catch { /* idle */ }
    },
  };

  sandbox = {
    Number,
    String,
    Boolean,
    Math,
    JSON,
    Promise,
    Array,
    Date: { now: () => nowMs },
    gate: { isCurrent: () => true },
    token: 1,
    canvas: { width: 240, height: 400, dataset },
    renderer: { present() {} },
    hostCtx,
    rop2,
    rop2Session,
    rop2VmFn: (name) => session[name],
    resolveRoP2InstalledElementOwner,
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    ROP2_DRAW_BACK,
    rop2DrawBackStep,
    ROP2_MG_POPUP,
    createMiniGame,
    stepMiniGame,
    applyPointer,
    miniKeyProcClearsLatch,
    rop2KeyLatch: keyLatch,
    rop2TakeTouchPoint,
    rop2MiniGameProcessFrame,
    ensureRoP2MiniArt: async () => ({}),
    rop2MiniStep: (ev) => {
      if (sandbox.rop2Mini) sandbox.rop2Mini.state = stepMiniGame(sandbox.rop2Mini.state, ev);
    },
    abortRoP2Minigame: () => { sandbox.rop2Mini = null; },
    rop2HostBoundary: { flush() {} },
    rop2Fx: { seen: 0, lastMap: undefined },
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2FrameBusy: false,
    rop2FrameDue: nowMs,
    rop2FrameLastSample: nowMs,
    rop2RepaintChain: Promise.resolve(),
    rop2MenuTailPending: Promise.resolve(),
    rop2SessionTickedThisSlice: false,
    rop2EventReturnFrame: false,
    rop2FirstDrawPending: false,
    rop2PrevWait: null,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2MenuAnimPending: false,
    rop2MenuClosedRepaintPending: false,
    rop2MiniMounting: false,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2OptOverlay: null,
    rop2WorldNav: null,
    rop2WorldNavPublished: null,
    rop2WorldOkDue: false,
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav() {},
    rop2PublishNavCursor() {},
    rop2PublishRoomCursor() {},
    rop2GameFrameKeyProcFrame() {},
    rop2ReplayLatchedWorldOk() {},
    rop2RunWorldOkDone() {},
    rop2PollRoomTimerAfterInput: () => false,
    publishRoP2MiniState() {},
    rop2PublishWaitState(snap) { dataset.rop2Wait = String(snap?.wait ?? 'idle'); },
    rop2PaintFrame() {},
    rop2RepaintScheduled: () => Promise.resolve(),
    rop2RepaintAfterTap: () => Promise.resolve(session.snapshot()),
    rop2MenuRenderTailTouch() {},
    rop2MenuScheduledStep() {},
    rop2AccrueInheritedMenuPlaytime: () => false,
    rop2WorldSaveModalInput: () => false,
    rop2WorldSaveAdvance() {},
    rop2CollectionSaveAdvance() {},
    rop2ConsumeMenuHandoff: () => false,
    rop2EventTouchFrameHead() {},
    rop2FinishWorldDispatchJournal() {},
    syncRoP2SurfaceTransitions() {},
    ensureRoP2GameOverMount() {},
    ensureRoP2CreditsMount() {},
    rop2CollectionHub: { status: () => ({ mounted: false, view: null }), tick() {} },
    rop2Menu: {
      isOpen: () => false,
      snapshot: () => ({ overview: true, tab: 0, installed: 0 }),
      networkHide() {},
    },
    rop2Qm: { open: false },
    rop2Host: {
      pendingLoadWhat3: null,
      audio,
      title: {
        status: () => ({ mounted: false, phase: 'menu' }),
        tick() {},
        hideNotify() {},
        showNotify() {},
        networkHide() {},
        flushHostFrameTail() {},
      },
      select: { tick() {}, invalidate() {} },
      acquisition: { tick() {} },
      gameover: { stepFrame() {}, status: () => ({ playtimePaused: false }) },
      credits: { stepFrame() {} },
    },
  };

  const fns = [
    'rop2InstalledElementOwner',
    'sceneMusicByte',
    'drainRoP2Audio',
    'mountRoP2Minigame',
    'rop2GameSlice',
    'rop2FrameOwnerOnce',
    'rop2OnAppHide',
    'rop2OnAppShow',
  ].map(extractFunction).join('\n\n');

  vm.createContext(sandbox);
  vm.runInContext(fns, sandbox);

  async function stepFrame(advanceMs = 50) {
    nowMs += advanceMs;
    sandbox.rop2FrameDue = nowMs;
    const ran = await sandbox.rop2FrameOwnerOnce(nowMs);
    if (rop2.miniMountInFlight) {
      await rop2.miniMountInFlight;
      rop2.miniMountInFlight = null;
    }
    return ran;
  }

  return {
    session,
    audio,
    players,
    bgmPlayers: () => players.filter((p) => BGM_SRCS.has(p.initialSrc)),
    dataset,
    sandbox,
    rop2,
    advanceClock(ms) { nowMs += ms; return nowMs; },
    now: () => nowMs,
    stepFrame,
  };
}

async function drainEntryToIdle(h) {
  let guard = 0;
  while ((h.session.wait !== null || h.session.funcQueue.length > 0) && guard < 600) {
    guard += 1;
    if (h.session.wait === 'dialogue') h.session.advanceDialogue();
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else if (h.session.wait === 'select') h.session.respondSelect(0);
    await h.stepFrame(50);
  }
  assert.equal(h.session.wait, null, 'entry event drained to idle GameFrame');
}

async function drainEventToWait(h, targetWait) {
  let guard = 0;
  while (h.session.wait !== targetWait && guard < 600) {
    guard += 1;
    if (h.session.wait === 'dialogue') h.session.advanceDialogue();
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else if (h.session.wait === 'select') h.session.respondSelect(0);
    await h.stepFrame(50);
  }
  assert.equal(h.session.wait, targetWait, `drained to expected wait=${targetWait}`);
}

test('S16-04 native words: LoadFrame_SetElementFunc stores MainFrame_Null in both callback slots; ShowNotify runs callback + ResumeSound', (t) => {
  if (!BIN) return t.skip('RoP2 native binary not staged');
  // LoadFrame_SetElementFunc @0x5b53c: loads MainFrame_Null (@0x5b884) into lr (@0x5b568)
  // and stores lr into BOTH stack callback slots ([sp, #4] @0x5b570 and [sp] @0x5b574)
  // before bl MainFrame_ElementAt (@0x5b578 -> 0x5b980).
  assert.equal(BIN.readUInt32LE(0x5b568), 0xe79ce003, '0x5b568: ldr lr, [ip, r3] (MainFrame_Null)');
  assert.equal(BIN.readUInt32LE(0x5b570), 0xe58de004, '0x5b570: str lr, [sp, #4] (show slot)');
  assert.equal(BIN.readUInt32LE(0x5b574), 0xe58de000, '0x5b574: str lr, [sp] (hide slot)');
  assert.equal(BIN.readUInt32LE(0x5b578), 0xeb000100, '0x5b578: bl MainFrame_ElementAt (0x5b980)');

  // MainFrame_HideNotify @0x5c0a8 and MainFrame_ShowNotify @0x5c048:
  assert.equal(BIN.readUInt32LE(0x5c0d4), 0xe593f000, '0x5c0d4: ldr pc, [r3] (hide callback)');
  assert.equal(BIN.readUInt32LE(0x5c0f4), 0xea0054fd, '0x5c0f4: b Stop (0x714f0)');
  assert.equal(BIN.readUInt32LE(0x5c074), 0xe593f000, '0x5c074: ldr pc, [r3] (show callback)');
  assert.equal(BIN.readUInt32LE(0x5c078), 0xeb0032e1, '0x5c078: bl MyTimer_setTimer (0x68c04)');
  assert.equal(BIN.readUInt32LE(0x5c094), 0xea005473, '0x5c094: b ResumeSound (0x71268)');

  // EventMgr_tickEvent @0x3fab4-@0x3fab8 (loadWhat 4) / @0x3facc-@0x3fad0 (loadWhat 5),
  // and MiniGame_LoadMiniGame @0x67d00-@0x67d18 (loadWhat 6):
  assert.equal(BIN.readUInt32LE(0x3fab4), 0xe3a00004, '0x3fab4: mov r0, #4');
  assert.equal(BIN.readUInt32LE(0x3fab8), 0xeb006eb6, '0x3fab8: bl LoadFrame_setLoadWhat (0x5b598)');
  assert.equal(BIN.readUInt32LE(0x3facc), 0xe3a00005, '0x3facc: mov r0, #5');
  assert.equal(BIN.readUInt32LE(0x3fad0), 0xeb006eb0, '0x3fad0: bl LoadFrame_setLoadWhat (0x5b598)');
  assert.equal(BIN.readUInt32LE(0x67d00), 0xe3a00006, '0x67d00: mov r0, #6');
  assert.equal(BIN.readUInt32LE(0x67d18), 0xebffce1e, '0x67d18: bl LoadFrame_setLoadWhat (0x5b598)');
});

test('S16-04 shipped SCR_M_16 -> SCR_M_17 same-BGM loader: ShowNotify starts 0 players; first resumed callback starts BGM 5', async () => {
  try {
    const h = makeLoaderResumeHarness();
    // Arm the shipped 10-minute chapter clock via SCR_M_24 entry op28(10), then
    // advance 5 minutes so remaining time is in [3, 8) minutes for SCR_M_16 root branch 1:
    h.session.enterMap(24);
    let timerGuard = 0;
    while (!h.session.game.timer2.loaded && timerGuard < 300) {
      timerGuard += 1;
      if (h.session.wait === 'dialogue') h.session.advanceDialogue();
      else if (h.session.wait === 'popup') h.session.dismissPopup();
      else if (h.session.wait === 'select') h.session.respondSelect(0);
      await h.stepFrame(50);
    }
    assert.equal(h.session.game.timer2.loaded, true, 'SCR_M_24 op28(10) armed chapter timer');
    h.session.endEventToIdle();
    h.session.accrueChapterTime(5 * 60_000);

    // Enter SCR_M_16 (header music 5): root branch 1 queues function 1 (bytes 2e 11 -> op46 17)
    // and postDrain stages LoadFrame(4) (wait === 'loader', targetMapId === 17).
    h.session.enterMap(16);
    await drainEventToWait(h, 'loader');
    assert.deepEqual(h.session.pendingLoader, {
      kind: 4,
      targetMapId: 17,
      originMapId: 16,
    });
    const bgmAtLoader = h.bgmPlayers();
    assert.equal(bgmAtLoader.length, 1, 'BGM 5 active at SCR_M_16 -> SCR_M_17 loader');
    const room16Player = bgmAtLoader[0];
    assert.equal(room16Player.initialSrc, bgmSrc(5));
    assert.equal(room16Player.playCalls, 1);

    // Background + foreground while LoadFrame(4) owns the screen:
    h.advanceClock(20);
    h.sandbox.rop2OnAppHide();
    assert.equal(room16Player.pauseCalls, 1, 'MainFrame_HideNotify @0x5c0f4 stops live BGM player');

    h.advanceClock(400);
    h.sandbox.rop2OnAppShow();
    assert.equal(
      h.bgmPlayers().length,
      1,
      'MainFrame_ShowNotify @0x5c048 with LoadFrame MainFrame_Null @0x5b884 must emit 0 plays before resumed timerCB',
    );
    assert.equal(room16Player.playCalls, 1);
    assert.equal(
      h.sandbox.rop2InstalledElementOwner(),
      'LoadFrame',
      'installed op46 room loader resolves LoadFrame rather than EventMgr',
    );
    assert.equal(ROP2_SHOW_NOTIFY_DEFERRED_BGM_OWNERS.has('LoadFrame'), true);
    assert.equal(ROP2_SHOW_NOTIFY_NOOP_OWNERS.has('LoadFrame'), false);

    // First resumed host frame executes ShowNotify and arms MyTimer (P2L9-NAT-01, classes.dex @0x3cfac):
    assert.equal(await h.sandbox.rop2FrameOwnerOnce(h.now()), false);

    // First resumed callback (armed at showAt + 10 ms by MyTimer_setTimer @0x5c078):
    // LoadFrame_Process arm 4 loads SCR_M_17 (header music 5, coalesced by SM_CheckReloadBg)
    // and timerCB @0x68cb4 CheckPlayBGM -> CheckAndPlayBGM @0x7189c starts fresh BGM 5.
    h.advanceClock(10);
    const ran = await h.sandbox.rop2FrameOwnerOnce(h.now());
    assert.equal(ran, true, 'resumed 10 ms callback admitted');
    assert.equal(h.session.mapId, 17, 'LoadFrame_Process loaded destination SCR_M_17');
    const bgmAfterCallback = h.bgmPlayers();
    assert.equal(bgmAfterCallback.length, bgmAtLoader.length + 1, 'first resumed callback creates and starts fresh BGM 5 player');
    const room17Player = bgmAfterCallback[bgmAfterCallback.length - 1];
    assert.equal(room17Player.src, bgmSrc(5));
    assert.equal(room17Player.playCalls, 1);
    assert.equal(room17Player.loop, true);
  } finally {
    restoreRoP2DefaultFrameSliceMs();
  }
});

test('S16-04 shipped SCR_M_05 -> SCR_M_06 loader to silent room: ShowNotify does not flash old BGM 2 before SCR_M_06 releases it', async () => {
  try {
    const h = makeLoaderResumeHarness();
    h.session.enterMap(5);
    await drainEntryToIdle(h);
    assert.equal(h.bgmPlayers().length, 1, 'SCR_M_05 started BGM 2');
    assert.equal(h.bgmPlayers()[0].src, bgmSrc(2));

    // Invoke ordinary shipped door/event 2 (SCR_M_05 function 6 tail 2e 06 -> op46 6):
    assert.equal(h.session.inspect(2), true, 'SCR_M_05 door event 2 dispatches');
    await drainEventToWait(h, 'loader');
    assert.deepEqual(h.session.pendingLoader, {
      kind: 4,
      targetMapId: 6,
      originMapId: 5,
    });

    // Hide + Show during LoadFrame(4) interval before SCR_M_06 (header music 255) loads:
    h.advanceClock(25);
    h.sandbox.rop2OnAppHide();
    assert.equal(h.bgmPlayers()[0].pauseCalls, 1);

    h.advanceClock(300);
    h.sandbox.rop2OnAppShow();
    assert.equal(
      h.bgmPlayers().length,
      1,
      'ShowNotify during SCR_M_05 -> SCR_M_06 loader must NOT restart old BGM 2',
    );
    assert.equal(h.sandbox.rop2InstalledElementOwner(), 'LoadFrame');

    // First resumed host frame executes ShowNotify and arms MyTimer (P2L9-NAT-01, classes.dex @0x3cfac):
    assert.equal(await h.sandbox.rop2FrameOwnerOnce(h.now()), false);

    // Resumed callback runs LoadFrame_Process -> SCR_M_06 header 255 (SM_ReleaseBgSnd),
    // cancelling the retained BGM 2 without ever creating a second player:
    h.advanceClock(10);
    assert.equal(await h.sandbox.rop2FrameOwnerOnce(h.now()), true);
    assert.equal(h.session.mapId, 6, 'destination SCR_M_06 loaded');
    assert.equal(h.bgmPlayers().length, 1, 'old BGM 2 is never replayed when destination header is 255');
    assert.equal(h.audio.status().bgmId, null, 'destination header 255 leaves audio silent');
  } finally {
    restoreRoP2DefaultFrameSliceMs();
  }
});

test('S16-04 shipped op20 minigame loader (LoadFrame 6) defers resume until callback, while mounted MiniGame and ungated CharMenu keep immediate ShowNotify replay', async () => {
  try {
    const h = makeLoaderResumeHarness();
    h.session.enterMap(5);
    await drainEntryToIdle(h);
    assert.equal(h.bgmPlayers().length, 1);
    assert.equal(h.bgmPlayers()[0].src, bgmSrc(2));

    // Shipped SCR_M_05 lock hotspot event 8 -> op20[2,1] -> MiniGame_LoadMiniGame @0x67d18 (LoadFrame 6):
    assert.equal(h.session.inspect(8), true, 'SCR_M_05 lock hotspot event 8 dispatches');
    let guard = 0;
    while (h.session.wait !== 'minigame' && guard < 200) {
      guard += 1;
      if (h.session.wait === 'dialogue') h.session.advanceDialogue();
      else if (h.session.wait === 'popup') h.session.dismissPopup();
      else await h.stepFrame(50);
    }
    assert.equal(h.session.wait, 'minigame');
    assert.equal(h.sandbox.rop2Mini, null, 'LoadFrame(6) precedes LoadFrame_Process mountRoP2Minigame');

    // Hide + Show during LoadFrame(6) before minigame mounts:
    h.advanceClock(20);
    h.sandbox.rop2OnAppHide();
    h.advanceClock(250);
    h.sandbox.rop2OnAppShow();
    assert.equal(
      h.bgmPlayers().length,
      1,
      'LoadFrame(6) MainFrame_Null @0x5b884 emits 0 plays inside ShowNotify',
    );
    assert.equal(
      h.sandbox.rop2InstalledElementOwner(),
      'LoadFrame',
      'MiniGame_LoadMiniGame @0x67d18 installs LoadFrame(6) until MiniGame_SetElementFunc @0x67d40',
    );

    // First resumed host frame executes ShowNotify and arms MyTimer (P2L9-NAT-01, classes.dex @0x3cfac):
    assert.equal(await h.sandbox.rop2FrameOwnerOnce(h.now()), false);

    // First resumed callback runs LoadFrame_Process(6) -> mounts MiniGame + CheckPlayBGM:
    h.advanceClock(10);
    assert.equal(await h.sandbox.rop2FrameOwnerOnce(h.now()), true);
    if (h.rop2.miniMountInFlight) {
      await h.rop2.miniMountInFlight;
      h.rop2.miniMountInFlight = null;
    }
    assert.ok(h.sandbox.rop2Mini, 'LoadFrame_Process(6) mounted slot-2 minigame');
    assert.equal(h.sandbox.rop2InstalledElementOwner(), 'MiniGame');
    assert.equal(h.bgmPlayers().length, 2, 'resumed callback replayed BGM 2 via CheckPlayBGM');
    assert.equal(h.bgmPlayers()[1].src, bgmSrc(2));

    // Once MiniGame_SetElementFunc @0x67d40 is installed (GameFrame_ShowNotify @0x43138),
    // S16-R4-01: stopped BGM remains silent inside rop2OnAppShow until the first resumed host frame:
    h.advanceClock(20);
    h.sandbox.rop2OnAppHide();
    h.advanceClock(200);
    h.sandbox.rop2OnAppShow();
    assert.equal(
      h.bgmPlayers().length,
      2,
      'S16-R4-01: mounted MiniGame stopped BGM remains silent inside rop2OnAppShow before the resumed frame boundary',
    );
    // P2L9-NAT-01: first resumed host frame executes ShowNotify and restarts BGM 2:
    assert.equal(await h.sandbox.rop2FrameOwnerOnce(h.now()), false);
    assert.equal(
      h.bgmPlayers().length,
      3,
      'first resumed host frame restarts BGM 2 for mounted MiniGame',
    );
    h.advanceClock(10);
    assert.equal(await h.sandbox.rop2FrameOwnerOnce(h.now()), true);
    assert.equal(
      h.bgmPlayers().length,
      3,
      'first resumed host frame restarts BGM 2 for mounted MiniGame',
    );

    // Preserve pre-game ungated CharMenu ShowNotifySM (@0x2fabc -> @0x5c014):
    const charPlayers = [];
    const charAdapter = createRoP2AudioAdapter({
      inGame: () => false,
      elementOwner: () => resolveRoP2InstalledElementOwner({
        rop2GameStarted: false,
        rop2CollectionHub: { status: () => ({ mounted: true, view: 'char' }) },
      }),
      createPlayer(src) {
        const p = { src, loop: false, playCalls: 0, play() { this.playCalls += 1; }, pause() {} };
        charPlayers.push(p);
        return p;
      },
    });
    charAdapter.mount();
    charAdapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
    charAdapter.handle({ type: 'menu', menu: 'main', phase: 'render' });
    assert.equal(charPlayers.length, 1);
    charAdapter.suspend();
    charAdapter.resume();
    assert.equal(charPlayers.length, 2, 'ungated CharMenu still restarts BGM 0 synchronously in resume()');
  } finally {
    restoreRoP2DefaultFrameSliceMs();
  }
});
