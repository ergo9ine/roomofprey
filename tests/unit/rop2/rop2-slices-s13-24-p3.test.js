// Consolidated unit suite (14 source files): tests/unit/rop2/rop2-slices-s13-24-p3.test.js
import { setActiveRoP2PatchPolicy as __p2StrictSet, STRICT_ORIGINAL_ROP2_POLICY as __p2StrictPol } from '../../../src/packs/rop2/core/patches/policy.js';
import { describe as __suiteDescribe } from 'node:test';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { getRoP2FrameSliceMs, installRoP2DefaultFrameRate, restoreRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs } from '../../../src/packs/rop2/core/cadence.js';
import { applyPointer, createMiniGame, miniKeyProcClearsLatch, POPUP as ROP2_MG_POPUP, stepMiniGame } from '../../../src/packs/rop2/core/minigames/index.js';
import { STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/core/patches/policy.js';
import { backgroundName, decodeRoP2FunctionBytes, loadRoP2Scenario } from '../../../src/packs/rop2/core/scenario.js';
import { rop2SkyIgnoresHash } from '../../../src/packs/rop2/core/sky.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { ROP2_DRAW_BACK, rop2DrawBackStep } from '../../../src/packs/rop2/render/menu.js';
import { ROP2_SAVE_POPUP } from '../../../src/packs/rop2/render/secondary.js';
import { drawSpriteCell, parseSpriteRecord } from '../../../src/packs/rop2/render/sprite.js';
import { drawRoP2Page, layoutRoP2Text, rop2HfGetWidth } from '../../../src/packs/rop2/render/text.js';
import { paintRoP2WorldSavePopup } from '../../../src/packs/rop2/render/world-save.js';
import { bgmSrc, sfxSrc } from '../../../src/packs/rop2/resources/audio-manifest.js';
import { loadRoP2Content } from '../../../src/packs/rop2/resources/catalogs.js';
import { createRoP2AudioAdapter, ROP2_SHOW_NOTIFY_DEFERRED_BGM_OWNERS, ROP2_SHOW_NOTIFY_NOOP_OWNERS } from '../../../src/packs/rop2/ui/host/audio.js';
import { createRoP2CollectionHubAdapter } from '../../../src/packs/rop2/ui/host/collection-hub.js';
import { createRoP2CreditsAdapter } from '../../../src/packs/rop2/ui/host/credits.js';
import { createRoP2GameOverAdapter } from '../../../src/packs/rop2/ui/host/gameover.js';
import { resolveRoP2InstalledElementOwner } from '../../../src/packs/rop2/ui/host/index.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/ui/host/title.js';
import { createRoP2KeyLatch, rop2MiniGameProcessFrame, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/ui/key-latch.js';
import { rop2KeyIntent, rop2NativeKeyForBrowserKey } from '../../../src/packs/rop2/ui/keys.js';
import { saveFlowGate, saveFlowSelect, saveFlowTick } from '../../../src/packs/rop2/ui/secondary.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { APP_SRC, buildHostHarness, extractFunction as __imp_0_extractFunction } from '../../helpers/rop2-host-test-harness.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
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

// --- tests/rop2-s16-r3-04-loader-resume-bgm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s16-r3-04-loader-resume-bgm", async () => {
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


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const BGM_SRCS = new Set(Array.from({ length: 16 }, (_, i) => bgmSrc(i)));

const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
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
      policy: STRICT_ORIGINAL_ROP2_POLICY,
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s16-r4-02-sound-off-orphan-bgm-gain.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s16-r4-02-sound-off-orphan-bgm-gain", async () => {
/** S16-R4-02: Sound row 0 OFF updates active SFX gains but leaves surviving
 *  orphan BGM volume unchanged.
 *
 *  Native (libroomofprey2.arm32 + classes.dex):
 *   - OptMenu_setValue @0x467cc (row 0): multiplies slider value by 20 and branches
 *     to SM_SetVolume @0x7137c -> SetEffectVolume @0x71338.
 *   - SetEffectVolume @0x71338: 0x71348..0x7136c loads _pEffectClip[0] and invokes
 *     MC_mdaClipSetVolume @0x7a3e0 on it only. It does not touch _pBgmClip or call
 *     SetBgmVolume @0x71380.
 *   - MC_mdaClipSetVolume @0x7a3e0 routes clip type 3 (effect) to AndroidService
 *     setSoundVolume (AudioBridge.setSoundVolume @0x3b7ec / applySoundVolume @0x3c1d4),
 *     which iterates SoundPool sound streams. The distinct setMusicVolume /
 *     applyMusicVolume (@0x3b842..0x3b866, @0x3c1a4) MediaPlayer path is NOT invoked.
 *   - SetBgmVolume @0x71380 is only invoked when PlayBgmSound @0x715a8 executes.
 *   - ORIGINAL-BUG P2-S16-R4-02: If a leaked or orphan BGM player is still playing,
 *     switching Sound row 0 to OFF updates SoundPool effect streams to 0 but leaves
 *     the surviving BGM player audibly looping at its previous gain (100).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);

test('S16-R4-02 native words: OptMenu_setValue @0x467dc -> SM_SetVolume @0x7137c -> SetEffectVolume @0x71338', () => {
  // OptMenu_setValue row 0: mov r0, #0x14; mul r1, r0, r1; ... b SM_SetVolume @0x7137c
  assert.equal(u32(0x467cc), 0xe3a00014, 'mov r0, #0x14 @0x467cc');
  assert.equal(u32(0x467d0), 0xe0010190, 'mul r1, r0, r1 @0x467d0');
  assert.equal(u32(0x467dc), 0xea00aae6, 'b SM_SetVolume @0x467dc');
  // SM_SetVolume: b SetEffectVolume @0x71338
  assert.equal(u32(0x7137c), 0xeaffffed, 'b SetEffectVolume @0x7137c');
  // SetEffectVolume sets effect clip 0 only (ldr r2, [r3, r2] where r2 is _pEffectClip) and calls MC_mdaClipSetVolume
  assert.equal(u32(0x7136c), 0xea00241b, 'b MC_mdaClipSetVolume @0x7136c');
});

test('S16-R4-02: Sound row 0 OFF updates active SFX gains but leaves surviving orphan BGM volume unchanged', (t) => {
  __p2StrictSet(__p2StrictPol);
  t.after(() => __p2StrictSet(null));
  const players = [];
  const adapter = createRoP2AudioAdapter({
    inGame: () => false,
    elementOwner: () => 'OptMenu',
    createPlayer: (src) => {
      const el = {
        src,
        initialSrc: src,
        loop: false,
        volume: 1.0,
        plays: 0,
        pauseCount: 0,
        play() { this.plays += 1; },
        pause() { this.pauseCount += 1; },
      };
      players.push(el);
      return el;
    },
  });
  adapter.mount();

  // 1. Start a BGM track (e.g. BGM 0) with initial volume 1.0 (gain 100)
  adapter.playIntent({ play: 'bgm', id: 0, loop: 1 });
  assert.equal(players.length, 1);
  const orphanBgm = players[0];
  assert.equal(orphanBgm.initialSrc, bgmSrc(0));
  assert.equal(orphanBgm.volume, 1.0);

  // 2. Play an SFX voice
  adapter.handle({ type: 'cue', cue: 'eventPopup' }); // SFX 0
  const sfxPlayer = players.find((p) => p.initialSrc === sfxSrc(0));
  assert.ok(sfxPlayer, 'SFX player created');
  assert.equal(sfxPlayer.volume, 1.0);

  // 3. User toggles Sound row 0 to OFF (value 0, level 0) in options menu
  // Native: OptMenu_setValue @0x467cc -> SetEffectVolume @0x71338 updates _pEffectClip[0]
  // and classes.dex AudioBridge.applySoundVolume updates SoundPool stream gains only.
  // Music gain is NOT touched by SetEffectVolume/applySoundVolume.
  adapter.handle({ type: 'options', row: 0, value: 0 });

  // SoundPool-equivalent SFX voice is muted to 0
  assert.equal(sfxPlayer.volume, 0, 'active SFX voice muted by Sound OFF');

  // ORIGINAL-BUG P2-S16-R4-02: Surviving orphan BGM player must retain its existing gain (1.0).
  // On the unpatched base, live.bgmEl was incorrectly volume-updated to 0.
  assert.equal(
    orphanBgm.volume,
    1.0,
    'surviving orphan BGM player must retain its previous volume when Sound row 0 becomes OFF',
  );

  // 4. Subsequent new BGM play applies the updated volumeLevel (0 mutes fresh play)
  adapter.handle({ type: 'title', phase: 'enter' });
  const freshBgm = players[players.length - 1];
  assert.equal(freshBgm.volume, 0, 'fresh BGM play applies the updated zero gain via applyVolume');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s16-v01-collection-char-bgm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s16-v01-collection-char-bgm", async () => {
/** S16-V01 — Out-of-game Collection character list (CharMenu): backgrounding and
 *  returning starts the main-menu BGM in the APK because CharMenu_OnMsgOpen installs
 *  the ungated MainFrame_ShowNotifySM callback; sibling Collection views stay silent.
 *
 *  Native ground (libroomofprey2.arm32):
 *  - CharMenu_OnMsgOpen @0x2fabc: loads GOT @0x8c388 -> MainFrame_ShowNotifySM
 *    (@0x5c014) and GOT @0x8c314 -> MainFrame_HideNotifySM (@0x5c044), pushing them
 *    at @0x2fb04/@0x2fb08 into MainFrame_ElementAt @0x2fb18.
 *  - MainFrame_ShowNotifySM @0x5c014: ungated `mov r0, #1; b SM_PlayBg` (@0x5c014..0x5c018),
 *    unlike MainFrame_GameShowNotifySM @0x5bfe8 which checks `_bInGame != 0` (@0x5bffc)
 *    and is used by KeywordMenu, KeywordDscMenu, CharInfoMenu, and CharDscMenu, or
 *    MainFrame_Null @0x5b884 used by Collection, EndMenu, and EndDscMenu.
 *  - MenuFrame_selectMainMenu @0x6389c: calls res_freeBGMSound @0x638ac, leaving
 *    _pBgmClip = NULL while _iBgIdx stays 0 (menu track).
 *  - On ShowNotify in CharMenu, SM_PlayBg(1) -> PlayBgmSound @0x71570 arms the NULL
 *    clip (_bBgmPlaying = 1, _currentBgmClipIdx = _iBgIdx = 0, loop = 1); the next
 *    two timerCB (@0x68c60 -> CheckPlayBGM @0x68cb4 -> CheckAndPlayBGM @0x7189c)
 *    callbacks reload S_BG_00 and start playback looped.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);

const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/manifest.json'), 'utf8'));
const imageDims = new Map(manifest.images.map((img) => [img.src, [img.width, img.height]]));

function dimsFor(src) {
  if (imageDims.has(src)) return imageDims.get(src);
  for (const [key, dim] of imageDims) {
    if (String(src).endsWith(key) || String(key).endsWith(String(src))) return dim;
  }
  return [8, 8];
}

test('S16-V01 native words: CharMenu_OnMsgOpen @0x2fb18, ungated ShowNotifySM @0x5c014 vs gated GameShowNotifySM @0x5bffc', () => {
  assert.equal(u32(0x2fb04), 0xe58de000, 'str lr, [sp] (MainFrame_HideNotifySM) @0x2fb04');
  assert.equal(u32(0x2fb08), 0xe58dc004, 'str ip, [sp, #4] (MainFrame_ShowNotifySM) @0x2fb08');
  assert.equal(u32(0x2fb18), 0xeb00af98, 'bl MainFrame_ElementAt @0x2fb18');
  assert.equal(u32(0x5c014), 0xe3a00001, 'mov r0, #1 @0x5c014');
  assert.equal(u32(0x5c018), 0xea00557e, 'b SM_PlayBg @0x5c018');
  assert.equal(u32(0x5bffc), 0xe3530000, 'cmp r3, #0 (_bInGame gate) @0x5bffc');
  assert.equal(u32(0x744b0), 0xebfeed81, 'bl CharMenu_OnMsgOpen @0x744b0');
  assert.equal(u32(0x638ac), 0xeb00370a, 'bl res_freeBGMSound @0x638ac');
});

test('S16-V01 adapter + owner resolution: out-of-game Collection view "char" arms BGM 0 on resume and plays after two bgmChecks; sibling views stay silent', () => {
  let hubView = 'main';
  const mockHub = { status: () => ({ mounted: true, view: hubView }) };
  const mockTitle = { status: () => ({ mounted: true, phase: 'start' }) };
  const players = [];

  const adapter = createRoP2AudioAdapter({
    policy: STRICT_ORIGINAL_ROP2_POLICY,
    inGame: () => false,
    elementOwner: () => resolveRoP2InstalledElementOwner({
      rop2GameStarted: false,
      rop2CollectionHub: mockHub,
      rop2Title: mockTitle,
    }),
    createPlayer: (src) => {
      const el = {
        src,
        initialSrc: src,
        loop: false,
        volume: 1,
        plays: 0,
        pauseCount: 0,
        onended: null,
        onerror: null,
        play() { this.plays += 1; },
        pause() { this.pauseCount += 1; },
      };
      players.push(el);
      return el;
    },
  });
  adapter.mount();
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' }); // BGM 0 load
  adapter.handle({ type: 'menu', menu: 'main', phase: 'render' }); // MenuFrame_Render @0x63fac plays BGM 0
  adapter.handle({ type: 'title', phase: 'exit' }); // StartMenu frees BGM clip, loadedBgmIdx = 0
  assert.equal(players.length, 1);
  assert.equal(adapter.status().bgmId, null);

  // Sibling Collection views stay silent across hide/show + two bgmCheck ticks
  for (const silentView of ['main', 'endmenu', 'keyword', 'profile', 'detail']) {
    hubView = silentView;
    assert.equal(adapter.suspend(), true);
    assert.equal(adapter.resume(), true);
    assert.equal(adapter.status().policy.bgmPlaybackArmed, false, `${silentView}: does not arm BGM out of game`);
    adapter.handle({ type: 'bgmCheck' });
    adapter.handle({ type: 'bgmCheck' });
    assert.equal(adapter.status().bgmId, null, `${silentView}: stays silent after two bgmChecks`);
    assert.equal(players.length, 1);
  }

  // CharMenu ('char') installs ungated MainFrame_ShowNotifySM @0x5c014
  hubView = 'char';
  assert.equal(
    resolveRoP2InstalledElementOwner({ rop2GameStarted: false, rop2CollectionHub: mockHub, rop2Title: mockTitle }),
    'CharMenu',
  );
  assert.equal(adapter.suspend(), true);
  assert.equal(adapter.resume(), true);
  assert.equal(adapter.status().policy.bgmPlaybackArmed, true, 'CharMenu ShowNotifySM arms NULL clip');
  assert.equal(adapter.status().policy.currentBgmClipIdx, 0);
  assert.equal(adapter.status().bgmId, null, 'still silent before timer ticks');

  // Tick 1 reloads S_BG_00; tick 2 plays it looped
  adapter.handle({ type: 'bgmCheck' });
  assert.equal(adapter.status().policy.bgmClipLoaded, true);
  assert.equal(adapter.status().bgmId, null);
  adapter.handle({ type: 'bgmCheck' });
  assert.equal(adapter.status().bgmId, 0, 'second bgmCheck starts BGM 0');
  assert.equal(players.length, 2);
  assert.equal(players[1].initialSrc, bgmSrc(0));
  assert.equal(players[1].loop, true);
  assert.equal(players[1].plays, 1);

  // Once loaded and playing, navigating to KeywordMenu keeps BGM 0 alive and
  // a later hide/show replays it on the first bgmCheck
  hubView = 'keyword';
  assert.equal(adapter.suspend(), true);
  assert.equal(adapter.resume(), true);
  assert.equal(players.length, 2, 'Collection/KeywordMenu ShowNotify defers replay to timerCB');
  adapter.handle({ type: 'bgmCheck' });
  assert.equal(players.length, 3, 'first bgmCheck replays retained BGM 0');
  assert.equal(adapter.status().bgmId, 0);

  adapter.unmount();
});

test('S16-V01 production app.js: out-of-game Collection KeywordMenu hide/show stays silent; CharMenu hide/show starts BGM 0 after two timer slices', { timeout: 120000 }, async () => {
  const elements = new Map();
  class FakeContext {
    constructor() {
      this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1; this.lineWidth = 1;
      this.textAlign = ''; this.font = ''; this.imageSmoothingEnabled = false;
    }
    save() {} restore() {} beginPath() {} rect() {} clip() {} translate() {} scale() {} arc() {}
    fill() {} strokeRect() {} fillRect() {} drawImage() {} fillText() {} putImageData() {}
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  }
  class FakeElement {
    constructor(id) {
      this.id = id; this.children = []; this.listeners = new Map(); this.hidden = false;
      this.disabled = false; this.textContent = ''; this.innerHTML = ''; this.parentNode = null; this.dataset = {};
    }
    setAttribute() {} getAttribute() { return null; }
    append(...nodes) { for (const n of nodes) { if (n == null) continue; n.parentNode = this; this.children.push(n); } }
    addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
    getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
  }
  class FakeCanvas extends FakeElement {
    constructor() { super('game'); this.width = 240; this.height = 400; this.context2d = new FakeContext(); this.context2d.canvas = this; }
    getContext() { return this.context2d; }
  }

  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const store = new Map();
  const rafCallbacks = [];
  const audioPlayers = [];
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) elements.set(id, new FakeElement(id));
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener: (kind, fn) => {
      if (!docListeners.has(kind)) docListeners.set(kind, []);
      docListeners.get(kind).push(fn);
    },
    hidden: false,
    querySelector: () => null,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
  };

  const origNow = Date.now;
  let wall = origNow();
  Date.now = () => wall;
  try {
    globalThis.location = { search: '?game=2&patchMode=strict-original', href: 'http://127.0.0.1/?game=2&patchMode=strict-original' };
    globalThis.document = doc;
    globalThis.window = { addEventListener: () => {} };
    globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    };
    globalThis.fetch = async (url) => {
      const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
      const local = path.join(ROOT, 'public', pathname.replace(/^\/+/, ''));
      if (pathname.endsWith('/content.json')) {
        return { ok: true, status: 200, json: async () => content };
      }
      let data;
      try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
      return {
        ok: true,
        status: 200,
        json: async () => JSON.parse(data.toString('utf8')),
        arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      };
    };
    globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
    globalThis.Image = class {
      constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
      set src(v) {
        const [w, h] = dimsFor(v);
        this.width = w; this.height = h;
        queueMicrotask(() => this.onload?.());
      }
    };
    globalThis.Audio = class {
      constructor(src) {
        this.src = src;
        this.initialSrc = src;
        this.loop = false;
        this.volume = 1;
        this.plays = 0;
        this.onended = null;
        this.onerror = null;
        audioPlayers.push(this);
      }
      pause() {}
      play() { this.plays += 1; return Promise.resolve(); }
    };

    const { bootPack2 } = await import("../../../src/packs/rop2/index.js?__m=2");
    void bootPack2();
    let now = 1000;
    const pump = async (n) => {
      for (let i = 0; i < n; i += 1) {
        const pending = rafCallbacks.splice(0, rafCallbacks.length);
        now += 60;
        wall += 60;
        for (const cb of pending) cb(now);
        await new Promise((done) => setTimeout(done, 0));
      }
    };
    const key = (k) => {
      const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
      for (const fn of docListeners.get('keydown') ?? []) fn(ev);
    };
    const fireVisibility = (hidden) => {
      doc.hidden = hidden;
      for (const fn of docListeners.get('visibilitychange') ?? []) fn();
    };
    const poll = async (cond, label) => {
      for (let i = 0; i < 200; i += 1) {
        if (cond()) return;
        await pump(2);
      }
      throw new Error(`timed out waiting for ${label} (phase=${canvas.dataset.rop2TitlePhase} sel=${canvas.dataset.rop2TitleSel} view=${canvas.dataset.rop2CollectionView} bgm=${canvas.dataset.rop2AudioBgm})`);
    };

    // Boot -> Title -> Main Menu -> 시작 -> 컬렉션 (StartMenu row 3)
    await pump(160);
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    await poll(() => canvas.dataset.rop2TitlePhase === 'menu', 'main menu');
    key('Enter');
    await poll(() => canvas.dataset.rop2TitlePhase === 'start', 'start menu');
    assert.equal(canvas.dataset.rop2AudioBgm, 'silent', 'entering StartMenu frees BGM');

    for (let i = 0; i < 8 && canvas.dataset.rop2TitleSel !== 'start:3'; i += 1) {
      key('ArrowDown');
      await pump(1);
    }
    assert.equal(canvas.dataset.rop2TitleSel, 'start:3');
    key('Enter');
    await poll(() => canvas.dataset.rop2CollectionView === 'main', 'collection hub main');

    // 1. KeywordMenu ('keyword', cursor 2): gated GameShowNotifySM stays silent out of game
    key('ArrowDown');
    await pump(1);
    key('ArrowDown');
    await pump(1);
    key('Enter');
    await poll(() => canvas.dataset.rop2CollectionView === 'keyword', 'collection keyword view');
    fireVisibility(true);
    fireVisibility(false);
    await pump(6);
    assert.equal(canvas.dataset.rop2AudioBgm, 'silent', 'KeywordMenu hide/show stays silent out of game');

    // 2. Return to Collection main, open 캐릭터 파일 ('char', cursor 1)
    key('Escape');
    await poll(() => canvas.dataset.rop2CollectionView === 'main', 'back to collection main');
    key('ArrowUp');
    await pump(1);
    key('Enter');
    await poll(() => canvas.dataset.rop2CollectionView === 'char', 'collection char view');
    assert.equal(canvas.dataset.rop2AudioBgm, 'silent');

    const bgm0Before = audioPlayers.filter((p) => p.initialSrc === bgmSrc(0)).length;
    fireVisibility(true);
    fireVisibility(false);
    assert.equal(canvas.dataset.rop2AudioBgm, 'silent', 'ShowNotifySM arms NULL clip without immediate play');

    // After two resumed timer slices, CheckAndPlayBGM reloads and plays S_BG_00 looped
    await poll(() => canvas.dataset.rop2AudioBgm === 'bgm:0', 'CharMenu hide/show starts BGM 0');
    const startedPlayers = audioPlayers.filter((p) => p.initialSrc === bgmSrc(0)).slice(bgm0Before);
    assert.equal(startedPlayers.length, 1);
    assert.equal(startedPlayers[0].loop, true);
    assert.equal(startedPlayers[0].plays, 1);

    // Navigating across hub screens keeps BGM 0 playing
    key('Escape');
    await poll(() => canvas.dataset.rop2CollectionView === 'main', 'collection main with BGM 0');
    assert.equal(canvas.dataset.rop2AudioBgm, 'bgm:0');
  } finally {
    Date.now = origNow;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s17-backdrop-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s17-backdrop-clock", async () => {
/** S17-17 — the Collection backdrop phase is the process MainFrame word, not
 *  a per-mount menu clock.
 *
 *  Native (libroomofprey2.arm32):
 *   - MainFrame_Process @0x5bf9c steps the one 0..1001 process word on EVERY
 *     frame, whoever owns the render (@0x5bfac-@0x5bfc8).
 *   - GameMenu_drawBack @0x47fd4 reads it: 0x4801c-0x48028 tests bit0 before
 *     stepping _iLineFrm (@0x48384-@0x483a8, 0..99), and 0x48104-0x48144 takes
 *     the same word modulo 3 for the alternating scanline offset.
 *   - Waiting on the title/main menu therefore shifts the phase used by the
 *     next Collection frame; a private per-mount counter cannot.
 *
 *  The adapter drives the real GameMenu_drawBack state through
 *  rop2DrawBackStep and publishes the painted audit. With the live word at
 *  100 (even) the first Collection frame must step _iLineFrm 0 -> 1 and the
 *  wave rows must be the native 131/285/287; the old private counter's first
 *  frame (1, odd) kept _iLineFrm 0 and drew 132/135/255. At 102 the modulo-3
 *  scanline offset is 0 (the private frame 1 gives 1).
 */


function makeContent() {
  return {
    endings: [{ id: 0, title: 'e0', outline: 'o0', dsc: 'b0' }],
    keywords: [{ id: 0, category: 0, roomIdx: 0, subject: 'k0', dsc: 'd0' }],
    chars: [{ id: 0, name: 'c0', job: 'j0' }],
    profiles: [],
    textBanks: {},
    keywordById: new Map(),
    charById: new Map(),
    profileById: new Map(),
    itemById: new Map(),
    roomTitleByMap: new Map(),
  };
}

function recordingCtx() {
  const noop = () => {};
  return {
    globalAlpha: 1, fillStyle: '#000000', fills: [], texts: [],
    save: noop, restore: noop, beginPath: noop, rect: noop, fill: noop,
    clip: noop, arc: noop, moveTo: noop, lineTo: noop, closePath: noop,
    setTransform: noop, translate: noop, scale: noop, clearRect: noop, stroke: noop,
    measureText: (t) => ({ width: String(t).length * 6 }),
    fillRect(x, y, w, h) { this.fills.push({ x, y, w, h, style: this.fillStyle }); },
    fillText(text, x, y) { this.texts.push({ text: String(text), x, y, style: this.fillStyle }); },
  };
}

function mountHub(mainFrame) {
  const published = {};
  const game = { itemSlots: [], collSwitch: 0 };
  const hub = createRoP2CollectionHubAdapter({
    ctx: recordingCtx(),
    publish: (k, v) => { published[k] = String(v); },
    content: () => makeContent(),
    assets: () => ({}),
    session: {
      saveGameState: () => game,
      saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
      collectionMainFrame: () => mainFrame.value,
    },
  });
  assert.equal(hub.mount(), true);
  return { hub, published };
}

function resetDrawBack() {
  ROP2_DRAW_BACK.lineFrm = 0;
  ROP2_DRAW_BACK.frame = 0;
  ROP2_DRAW_BACK.sweepY = 0;
}

test('S17-17 Collection backdrop reads the live MainFrame word (GameMenu_drawBack @0x4801c/@0x48104)', () => {
  resetDrawBack();
  const mainFrame = { value: 100 };
  const { hub } = mountHub(mainFrame);
  hub.tick(50);
  const composed = hub.paint();
  assert.ok(composed, 'paint succeeds');
  assert.equal(hub.status().mainFrame, 100, 'the adapter sees the process word, not its mount frame');
  assert.equal(composed.backdrop.lineFrm, 1,
    'move back means 0 (private first frame 1 is odd, so the native even test never steps _iLineFrm)');
  assert.deepEqual(composed.backdrop.audit.wave.ys, [131, 285, 287],
    'move back means [132,135,255] (_iLineFrm 0, the private-clock row)');
  assert.equal(composed.backdrop.audit.scanlines2.offset, 1, '100 % 3 !== 0 -> odd scanline row');

  resetDrawBack();
  const mainFrame102 = { value: 102 };
  const second = mountHub(mainFrame102);
  second.hub.tick(50);
  const painted = second.hub.paint();
  assert.equal(painted.backdrop.audit.scanlines2.offset, 0,
    'move back means 1 (the private frame 1); MainFrame 102 % 3 === 0');
  assert.equal(painted.backdrop.lineFrm, 1, '102 is even -> _iLineFrm 0 -> 1');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s17-collection-touch-latch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s17-collection-touch-latch", async () => {
/** S17-15 — one pending touch per rendered Collection frame.
 *
 *  Native (libroomofprey2.arm32):
 *   - EndMenu_OnMsgOpen @0x73568 installs MainFrame_ElementPointXY, whose
 *     PointPress is MainFrame_setTouchPoint @0x5be18: 0x5be28 loads the signed
 *     pending X and 0x5be2c-0x5be30 returns when it is > 0 — the second point
 *     is DISCARDED, not queued.
 *   - EndMenu_Render draws first and only then consumes the point
 *     (@0x73a4c-@0x73a68 → EndMenu_checkTouchPoint @0x73424); the owner clears
 *     it with MainFrame_initTouchPoint @0x5be94 at 0x73454.
 *   Two presses between two renders therefore move the cursor to cell 1 and
 *  leave the grid open (the second press is lost). The adapter must not open
 *  the detail from the discarded second contact.
 */


function makeContent() {
  return {
    endings: Array.from({ length: 30 }, (_, id) => ({ id, title: `e${id}`, outline: `o${id}`, dsc: `b${id}` })),
    keywords: [{ id: 0, category: 0, roomIdx: 0, subject: 'k0', dsc: 'd0' }],
    chars: [{ id: 0, name: 'c0', job: 'j0' }],
    profiles: [],
    textBanks: {},
    keywordById: new Map(),
    charById: new Map(),
    profileById: new Map(),
    itemById: new Map(),
    roomTitleByMap: new Map(),
  };
}

function mountHub() {
  const game = { itemSlots: [], collSwitch: 0 };
  const hub = createRoP2CollectionHubAdapter({
    publish: () => {},
    content: () => makeContent(),
    assets: () => ({}),
    session: {
      saveGameState: () => game,
      saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
    },
  });
  assert.equal(hub.mount(), true);
  return hub;
}

test('S17-15 second touch before the next render is dropped (MainFrame_setTouchPoint @0x5be18)', () => {
  const hub = mountHub();
  hub.handleKey('OK'); // main -> endmenu, cell 0 selected
  assert.equal(hub.status().view, 'endmenu');
  assert.equal(hub.status().sel, 0);
  // (60,175) is cell 1 (26 + 24, 167).
  assert.equal(hub.handlePointer(60, 175), 'move', 'first press moves the cursor');
  assert.equal(hub.status().sel, 1);
  assert.equal(hub.handlePointer(60, 175), 'none',
    'move back means detail:open (the discarded second contact opened the description)');
  assert.equal(hub.status().view, 'endmenu', 'the grid stays open');
  assert.equal(hub.status().sel, 1);
  // The render consumes/clears the pending point; the next press is admitted
  // and re-taps the already selected cell (OK synth).
  hub.tick(50);
  assert.equal(hub.handlePointer(60, 175), 'detail:open');
  assert.equal(hub.status().view, 'detail');
});

test('S17-15 an X=0 point is overwritten (signed pending X <= 0, @0x5be28-@0x5be30)', () => {
  const hub = mountHub();
  hub.handleKey('OK'); // main -> endmenu, cell 0 selected
  assert.equal(hub.status().view, 'endmenu');
  // X=0 is a normal left-edge contact: outside the 26.. grid, so it is not
  // a row hit, but MainFrame_setTouchPoint still stores (0,100).
  assert.equal(hub.handlePointer(0, 100), 'none');
  assert.deepEqual(hub.status().pendingTouch, { x: 0, y: 100 });
  // The native guard only rejects a pending X *greater than zero*, so the
  // next point overwrites the slot and its cell is the one processed.
  assert.equal(hub.handlePointer(60, 175), 'move', 'X=0 does not block the next point');
  assert.equal(hub.status().sel, 1);
  assert.deepEqual(hub.status().pendingTouch, { x: 60, y: 175 });
  // The rendered frame consumes the pending point (MainFrame_initTouchPoint).
  hub.tick(50);
  assert.equal(hub.status().pendingTouch, null);
  assert.equal(hub.status().touchPending, false);
});

test('S17-15 a pending point owns the only slot: a cancel-band press is dropped too', () => {
  const hub = mountHub();
  hub.handleKey('OK'); // endmenu
  assert.equal(hub.handlePointer(60, 175), 'move');
  assert.equal(hub.handlePointer(120, 395), 'none',
    'the second point never reaches MenuFrame_selectClear @0x61c28');
  assert.equal(hub.status().view, 'endmenu', 'move back means the cancel band dismissed the list');
  hub.tick(50);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s17-r2-collection-tail-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s17-r2-collection-tail-touch", async () => {
/** S17-04 — Collection hub (+ child menus) and StartMenu consume stored touches at Render tail.
 *
 *  Native ARM32 ELF (libroomofprey2.arm32):
 *   - StartMenu_Render @0x73f68 reads _startMenu[0] @0x73fa8, draws all four
 *     selection rects/labels (MenuFrame_drawMenuSelRect @0x73fec with widths
 *     144/132 @0x73fc4-@0x73fc8, HF_DrawTextAnchorH @0x7403c) and
 *     GameMenu_drawCancel @0x74058 BEFORE MainFrame_isTouchState @0x7405c ->
 *     StartMenu_checkTouchPoint @0x74078 / @0x73e54.
 *   - EndMenu_Render @0x73944 draws GameMenu_drawBack @0x73950,
 *     GameMenu_drawSubMenuTitle @0x73954, header, EndMenu_drawBg @0x73a44
 *     (with the OLD selection), and GameMenu_drawCancel @0x73a48 BEFORE
 *     MainFrame_isTouchState @0x73a4c -> EndMenu_checkTouchPoint @0x73a68 /
 *     @0x73424.
 *   - EndDscMenu_Render @0x733dc draws back/subtitle/bg/text/cancel BEFORE
 *     MainFrame_isTouchState @0x73404 -> EndDscMenu_checkTouchPoint @0x73418 /
 *     @0x73394.
 *   - Collection_Render @0x744c0 (@0x74710 -> Collection_checkTouchPoint
 *     @0x73ba4), CharMenu_Render @0x2fd0c (@0x2fd60), CharInfoMenu_Render
 *     @0x2f438 (@0x2f44c), CharDscMenu_Render @0x2ebd8 (@0x2ebf0),
 *     KeywordMenu_Render @0x5a830 (@0x5a894), and KeywordDscMenu_Render
 *     @0x5980c (@0x598c4/@0x5996c) likewise tail-call *_checkTouchPoint after
 *     drawing.
 *   - Counter-example: MenuFrame_Render @0x63e24 calls MainFrame_isTouchState
 *     @0x63e44 -> MenuFrame_checkTouchPoint @0x63fa4 BEFORE MenuFrame_drawBack
 *     @0x63e60 (head consume).
 *   - StartMenu_OnMsgOpen @0x7511c (@0x7312c), MenuFrame_OnMsgOpen @0x63bb0
 *     (@0x63410), NewGame_OnMsgOpen @0x74f7c / Continue_OnMsgOpen @0x74e90 /
 *     Restart_OnMsgOpen @0x74d98 (@0x730cc), Collection_OnMsgOpen @0x742b8
 *     (@0x72fe4), EndMenu_OnMsgOpen @0x734f4 (@0x73568), and
 *     EndDscMenu_OnMsgOpen @0x731f0 (@0x7323c) tail-call
 *     MainFrame_ElementPointXY @0x5bec8 -> MainFrame_initTouchPoint @0x5be94,
 *     clearing any pending touch on owner handoff.
 */


const ROOT = new URL('../', __TESTS_URL);
const appSrc = fs.readFileSync(new URL('src/packs/rop2/index.js', ROOT), 'utf8');
const appAst = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module' });
const content = loadRoP2Content(
  JSON.parse(fs.readFileSync(new URL('public/assets2/content.json', ROOT), 'utf8')),
);
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets2/manifest.json', ROOT), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets2/sprites.json', ROOT), 'utf8'));
const glyphsJson = JSON.parse(fs.readFileSync(new URL('public/assets2/font-glyphs.json', ROOT), 'utf8'));

function payloadRec(name) {
  const entry = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(
    Uint8Array.from(entry.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)),
    name,
  );
}

function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return {
      width: img.width,
      height: img.height,
      px: new Uint8ClampedArray(img.width * img.height * 4),
    };
  });
}

const hostAssets = {
  banks: {
    CMENU: bankStubs('i/IMG_CMENU'),
    PRESS: bankStubs('i/IMG_PRESS'),
    GRADE: bankStubs('i/IMG_GRADE_12'),
    I: bankStubs('i/IMG_I'),
  },
  sprites: {
    M_SUB: payloadRec('s/SPR_M_SUB'),
    TITLE: payloadRec('s/SPR_TITLE'),
    MAIN: payloadRec('s/SPR_MAIN'),
    CONN: payloadRec('s/SPR_CONN'),
  },
  spriteImages: {
    M_SUB: bankStubs('i/IMG_M_SUB'),
    TITLE: bankStubs('i/IMG_TITLE'),
    MAIN: bankStubs('i/IMG_MAIN'),
    CONN: bankStubs('i/IMG_CONN'),
  },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};

function extractFunction(src, ast, name) {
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
  walk(ast);
  assert.ok(found, `Function ${name} not found in app.js`);
  return src.slice(found.start, found.end);
}

function makeStub2DContext() {
  let alpha = 1;
  let fill = '#000000';
  return {
    canvas: { width: 240, height: 400 },
    get globalAlpha() { return alpha; },
    set globalAlpha(v) { alpha = v; },
    get fillStyle() { return fill; },
    set fillStyle(v) { fill = v; },
    strokeStyle: '#000000',
    font: '11px sans-serif',
    textBaseline: 'top',
    textAlign: 'left',
    save() {},
    restore() {},
    setTransform() {},
    beginPath() {},
    rect() {},
    roundRect() {},
    fill() {},
    stroke() {},
    clip() {},
    translate() {},
    scale() {},
    rotate() {},
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    fillText() {},
    drawImage() { return true; },
    getImageData(x, y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    putImageData() {},
    measureText(str) { return { width: String(str ?? '').length * 8 }; },
  };
}

function makePreGameHarness({ hasSave = false } = {}) {
  const dataset = {};
  const ctx2d = makeStub2DContext();
  const latch = createRoP2KeyLatch();
  let nowMs = 1000;
  let mainFrameCount = 0;
  let savePresent = Boolean(hasSave);
  const activateCalls = [];
  const game = { itemSlots: [], collSwitch: 0 };
  const endings = [0b00000111, 0, 0, 0]; // endings 0, 1, 2 open

  let title = null;
  let collectionHub = null;
  let rawSandbox = null;
  const subTitlePhase = { cell: 0 };

  const hostCtx = {
    ctx: ctx2d,
    publish(k, v) { dataset[k] = String(v); },
    gameTickMs: 50,
    gameplayCadence: () => 50,
    content: () => content,
    assets: () => hostAssets,
    globalFrame: () => mainFrameCount,
    subTitlePhase,
    keyLatch: latch,
    onClearTouchPoint: () => { rop2TakeTouchPoint(latch); },
    onMenuFrameRenderHead: () => { rawSandbox.rop2PreGameTouchFrameHead?.({ menuHead: true }); },
    session: {
      titleActivate(target, row) {
        activateCalls.push({ target, row });
        if (target === 'collection') {
          rawSandbox.openRoP2CollectionHub();
          return;
        }
        if (target === 'confirm:newGame:yes') {
          title.unmount();
          rawSandbox.rop2GameStarted = true;
        }
      },
      titleHasSave: () => savePresent,
      titleOnPhase(phase) {
        dataset.rop2TitlePhase = String(phase);
        rop2TakeTouchPoint(latch);
      },
      saveGameState: () => game,
      saveProfileState: () => ({ endings }),
      collectionMainFrame: () => mainFrameCount,
    },
  };

  title = createRoP2TitleAdapter(hostCtx);
  collectionHub = createRoP2CollectionHubAdapter(hostCtx);
  title.mount();

  const paintOrder = [];
  const origHubPaint = collectionHub.paint.bind(collectionHub);
  const wrappedHub = Object.freeze({
    ...collectionHub,
    paint(opts) {
      const selAtPaint = collectionHub.status().sel;
      const res = origHubPaint(opts);
      paintOrder.push({ owner: 'collection', view: res?.view ?? null, sel: selAtPaint });
      return res;
    },
  });
  const origTitlePaint = title.paint.bind(title);
  const wrappedTitle = Object.freeze({
    ...title,
    paint(opts) {
      const st = title.status();
      const planBefore = title.plan();
      const res = origTitlePaint(opts);
      const afterSt = title.status();
      const selRectWidths = Array.isArray(res?.audit)
        ? res.audit.filter((op) => op.kind === 'sel-rect').map((op) => op.w)
        : null;
      const mainOps = Array.isArray(res?.audit)
        ? res.audit.filter((op) => op.kind === 'sprite' && op.sprite === 'MAIN')
        : [];
      const planMainOps = Array.isArray(planBefore?.draws)
        ? planBefore.draws.filter((op) => op.kind === 'sprite' && op.sprite === 'MAIN')
        : [];
      const subOp = Array.isArray(res?.audit)
        ? (res.audit.find((op) => op.kind === 'sprite' && op.sprite === 'M_SUB') ?? null)
        : null;
      const planSubOp = Array.isArray(planBefore?.draws)
        ? (planBefore.draws.find((op) => op.kind === 'sprite' && op.sprite === 'M_SUB') ?? null)
        : null;
      paintOrder.push({
        owner: 'title',
        cursor: st.cursor,
        phase: st.phase,
        startSel: st.startSel,
        kind: res?.kind ?? null,
        selRectWidths,
        mainSprites: Array.isArray(res?.audit) ? mainOps.length : null,
        mainRowActions: mainOps.map((op) => op.action),
        mainRowCells: planMainOps.map((op) => op.cell),
        mainRow0Boxes: mainOps[0]?.boxes ?? null,
        subAction: subOp?.action ?? null,
        subDrawnCell: planSubOp?.cell ?? null,
        subParts: subOp?.parts ?? null,
        subBoxes: subOp?.boxes ?? null,
        subCellAfter: afterSt.subCell,
        backdrop: res?.backdrop
          ? { sweepY: res.backdrop.sweepY, lineFrm: res.backdrop.lineFrm }
          : null,
      });
      return res;
    },
  });

  rawSandbox = {
    Number,
    String,
    Math,
    Promise,
    Date: { now: () => nowMs },
    gate: { isCurrent: () => true },
    token: 1,
    canvas: { dataset, width: 240, height: 400 },
    document: { getElementById: () => null },
    rop2KeyLatch: latch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2GameStarted: false,
    rop2FrameBusy: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2RepaintChain: Promise.resolve(),
    rop2SessionTickedThisSlice: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldSaveModalInput: () => false,
    rop2WorldSaveAdvance() {},
    rop2CollectionSaveAdvance() {},
    rop2ConsumeMenuHandoff() {},
    rop2EventTouchFrameHead() {},
    rop2FinishWorldDispatchJournal() {},
    syncRoP2SurfaceTransitions() {},
    drainRoP2Audio() {},
    getRoP2FrameSliceMs: () => 50,
    ROP2_DRAW_BACK,
    rop2DrawBackStep,
    rop2OptOverlay: null,
    rop2TitleOptionsTap: () => 'none',
    paintRoP2TitleOptions() {},
    paintRoP2MiniFrame() {},
    paintRoP2Overlays() {},
    rop2Mini: null,
    rop2Qm: { open: false },
    rop2Menu: { isOpen: () => false },
    rop2Hud: { eventZonesOf: () => ({}) },
    rop2VmFn: (fn) => (fn === 'stepMainFrame'
      ? function stepMainFrame() { mainFrameCount = (mainFrameCount + 1) % 1002; }
      : function noop() {}),
    rop2: {
      dialogueInputBlocked: () => false,
      session: {
        get gameFrameCount() { return mainFrameCount; },
        snapshot: () => ({ wait: null, queue: [] }),
      },
    },
    rop2Host: {
      title: wrappedTitle,
      saves: { reloadTitleRun() {} },
      select: { tick() {} },
      acquisition: { tick() {} },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
      audio: { noteGesture() {}, handle() {} },
    },
    rop2CollectionHub: wrappedHub,
  };

  const fnNames = [
    'rop2GameSlice',
    'rop2PaintFrame',
    'rop2PreGameTouchFrameHead',
    'openRoP2CollectionHub',
    'routeRoP2LogicalTap',
    'rop2FrameOwnerOnce',
  ];
  if (appSrc.includes('function rop2CollectionTouchFrameTail')) {
    fnNames.push('rop2CollectionTouchFrameTail');
  }
  if (appSrc.includes('function rop2StartMenuTouchFrameTail')) {
    fnNames.push('rop2StartMenuTouchFrameTail');
  }
  const code = `${fnNames.map((n) => extractFunction(appSrc, appAst, n)).join('\n\n')}
this.openRoP2CollectionHub = openRoP2CollectionHub;
this.routeRoP2LogicalTap = routeRoP2LogicalTap;
this.rop2FrameOwnerOnce = rop2FrameOwnerOnce;
`;
  const context = vm.createContext(rawSandbox);
  vm.runInContext(code, context);

  return {
    dataset,
    latch,
    title: wrappedTitle,
    hub: wrappedHub,
    paintOrder,
    activateCalls,
    get gameStarted() { return rawSandbox.rop2GameStarted; },
    setHasSave(v) { savePresent = Boolean(v); },
    resetDrawBack() {
      ROP2_DRAW_BACK.sweepY = -109;
      ROP2_DRAW_BACK.lineFrm = 0;
      ROP2_DRAW_BACK.frame = 0;
    },
    enterMenuFrame() {
      wrappedTitle.handlePointer(120, 200); // intro -> idle
      wrappedTitle.handlePointer(120, 200); // idle -> exit
      wrappedTitle.handlePointer(120, 200); // exit -> MenuFrame (LoadFrame_setLoadWhat 5)
      wrappedTitle.tick(50); // S07-V02: LoadFrame_Process(5) opens MenuFrame
      assert.equal(wrappedTitle.status().phase, 'menu');
    },
    enterStartMenu() {
      wrappedTitle.handlePointer(120, 200); // intro -> idle
      wrappedTitle.handlePointer(120, 200); // idle -> exit
      wrappedTitle.tick(50 * 40);
      wrappedTitle.handleKey('OK'); // MenuFrame row 0 -> StartMenu
      assert.equal(wrappedTitle.status().phase, 'start');
    },
    async tap(x, y) {
      await rawSandbox.routeRoP2LogicalTap(x, y);
    },
    async probeRejectedFrame(offsetMs) {
      const before = paintOrder.length;
      const ran = await rawSandbox.rop2FrameOwnerOnce(nowMs + offsetMs);
      assert.equal(ran, false, `callback at +${offsetMs}ms must not be admitted`);
      assert.equal(paintOrder.length, before, 'rejected callback must not paint');
      return ran;
    },
    async stepAdmittedFrame(deltaMs = 50) {
      const before = paintOrder.length;
      nowMs += deltaMs;
      const ran = await rawSandbox.rop2FrameOwnerOnce(nowMs);
      assert.equal(ran, true, `scheduled frame at +${deltaMs}ms must be admitted`);
      assert.equal(paintOrder.length, before + 1, 'scheduled frame must paint exactly one owner');
      return paintOrder[paintOrder.length - 1];
    },
  };
}

test('S17-04: EndMenu_Render (@0x73944) and EndDscMenu_Render (@0x733dc) paint old state before consuming stored tap at Render tail', async () => {
  const h = makePreGameHarness();
  assert.equal(h.hub.mount(), true);
  h.hub.handleKey('OK'); // main -> endmenu (sel = 0)
  assert.equal(h.hub.status().view, 'endmenu');
  assert.equal(h.hub.status().sel, 0);

  const f0 = await h.stepAdmittedFrame();
  assert.deepEqual(f0, { owner: 'collection', view: 'endmenu', sel: 0 });

  // 1. Tap cell 1 (60, 175): parked at press time; Frame 1 paints OLD sel=0,
  //    then consumes at EndMenu_Render tail (@0x73a4c -> @0x73424); Frame 2 paints sel=1.
  await h.tap(60, 175);
  assert.equal(h.dataset.rop2SoftkeyTap, '60,175:title:touch-pending');
  assert.equal(h.hub.status().sel, 0, 'selection unchanged before frame');

  const f1 = await h.stepAdmittedFrame();
  assert.deepEqual(
    f1,
    { owner: 'collection', view: 'endmenu', sel: 0 },
    'EndMenu_drawBg @0x73a44 paints OLD selection 0 before EndMenu_checkTouchPoint @0x73424',
  );
  assert.equal(h.hub.status().sel, 1, 'EndMenu_Render tail moved selection to 1 after painting');
  assert.equal(h.dataset.rop2SoftkeyTap, '60,175:collection:move');

  const f2 = await h.stepAdmittedFrame();
  assert.deepEqual(
    f2,
    { owner: 'collection', view: 'endmenu', sel: 1 },
    'new selection 1 is first painted one frame later',
  );

  // 2. Tap same cell 1 (60, 175) to open EndDscMenu: Frame 3 still paints EndMenu,
  //    tail opens detail; Frame 4 paints EndDscMenu ('detail').
  await h.tap(60, 175);
  const f3 = await h.stepAdmittedFrame();
  assert.deepEqual(
    f3,
    { owner: 'collection', view: 'endmenu', sel: 1 },
    'EndMenu paints once more before EndMenu_checkTouchPoint opens EndDscMenu',
  );
  assert.equal(h.hub.status().view, 'detail');
  assert.equal(h.dataset.rop2SoftkeyTap, '60,175:collection:detail:open');

  const f4 = await h.stepAdmittedFrame();
  assert.equal(f4.owner, 'collection');
  assert.equal(f4.view, 'detail', 'EndDscMenu is first painted one frame later');

  // 3. Tap cancel strip (120, 395) on EndDscMenu: EndDscMenu_Render @0x733dc paints
  //    detail first, then @0x73404 -> EndDscMenu_checkTouchPoint @0x73394 returns to EndMenu.
  await h.tap(120, 395);
  const f5 = await h.stepAdmittedFrame();
  assert.equal(f5.view, 'detail', 'EndDscMenu_Render @0x733dc draws detail before consuming cancel tap');
  assert.equal(h.hub.status().view, 'endmenu');
  assert.equal(h.dataset.rop2SoftkeyTap, '120,395:collection:back');

  const f6 = await h.stepAdmittedFrame();
  assert.deepEqual(f6, { owner: 'collection', view: 'endmenu', sel: 1 });
});

test('S17-04: EndMenu cancel to Collection and Collection cancel to StartMenu paint current screen before closing at Render tail', async () => {
  const h = makePreGameHarness();
  // Advance title to start menu first so closing Collection returns to 'start'
  h.title.handlePointer(120, 200); // intro -> idle
  h.title.handlePointer(120, 200); // idle -> exit
  h.title.tick(50 * 40);
  h.title.handleKey('OK');
  assert.equal(h.title.status().phase, 'start');

  assert.equal(h.hub.mount(), true);
  h.hub.handleKey('OK'); // main -> endmenu
  await h.stepAdmittedFrame();

  // Cancel EndMenu -> Collection main
  await h.tap(120, 395);
  const fEndCancel = await h.stepAdmittedFrame();
  assert.equal(fEndCancel.view, 'endmenu', 'EndMenu paints before cancel returns to Collection main');
  assert.equal(h.hub.status().view, 'main');

  const fMain = await h.stepAdmittedFrame();
  assert.equal(fMain.view, 'main', 'Collection main paints on next frame');

  // Cancel Collection main -> StartMenu (Collection_Render @0x744c0 -> @0x74710 -> @0x73ba4)
  await h.tap(120, 395);
  const fCollCancel = await h.stepAdmittedFrame();
  assert.equal(fCollCancel.owner, 'collection');
  assert.equal(fCollCancel.view, 'main', 'Collection_Render paints main before closing to StartMenu');
  assert.equal(h.hub.status().mounted, false);

  const fStart = await h.stepAdmittedFrame();
  assert.equal(fStart.owner, 'title');
  assert.equal(fStart.phase, 'start', 'StartMenu paints on the frame after Collection closes');
});

test('S17-04: MenuFrame_Render (@0x63e24) counter-example still consumes stored tap at head before painting', async () => {
  const h = makePreGameHarness();
  h.title.handlePointer(120, 200); // intro -> idle
  h.title.handlePointer(120, 200); // idle -> exit
  h.title.tick(50 * 40);
  assert.equal(h.title.status().phase, 'menu');
  assert.equal(h.title.status().cursor, 0);

  await h.stepAdmittedFrame();
  await h.tap(105, 164); // row 1 on MenuFrame
  assert.equal(h.title.status().cursor, 0);

  const fMenu = await h.stepAdmittedFrame();
  assert.equal(h.title.status().cursor, 1);
  assert.equal(
    fMenu.cursor,
    1,
    'MenuFrame_Render @0x63e44 consumes before MenuFrame_drawBack @0x63e60, painting cursor 1 immediately',
  );
});

test('S17-04: EndDscMenu_OnMsgOpen (@0x731f0 -> MainFrame_ElementPointXY @0x5bec8) clears parked touch on key transition', async () => {
  const h = makePreGameHarness();
  assert.equal(h.hub.mount(), true);
  h.hub.handleKey('OK'); // main -> endmenu
  await h.stepAdmittedFrame();

  // Park cancel-strip tap on EndMenu, then press OK key before frame renders
  await h.tap(120, 395);
  assert.notEqual(h.latch.touch, null, 'cancel tap parked in latch');
  assert.equal(h.hub.handleKey('OK'), 'detail:open');
  assert.equal(h.latch.touch, null, 'EndDscMenu_OnMsgOpen clears parked touch via ElementPointXY');

  const fNext = await h.stepAdmittedFrame();
  assert.equal(fNext.view, 'detail');
  assert.equal(h.hub.status().view, 'detail', 'stale EndMenu cancel tap does not close EndDscMenu at Render tail');
});

test('S17-04: StartMenu_Render (@0x73f68) paints old selection and rect widths [144,132,132,132] before consuming stored tap at Render tail (@0x7405c -> @0x73e54)', async () => {
  const h = makePreGameHarness({ hasSave: false });
  h.enterStartMenu();
  assert.equal(h.title.status().startSel, 0);

  const f0 = await h.stepAdmittedFrame();
  assert.equal(f0.owner, 'title');
  assert.equal(f0.phase, 'start');
  assert.equal(f0.kind, 'rop2-start-menu');
  assert.equal(f0.startSel, 0);
  assert.deepEqual(f0.selRectWidths, [144, 132, 132, 132]);

  // Park tap on row 1 (120, 175); a second tap before Render is discarded
  // (MainFrame_setTouchPoint @0x5be18 while signed _tPointX > 0).
  await h.tap(120, 175);
  assert.equal(h.dataset.rop2SoftkeyTap, '120,175:title:touch-pending');
  await h.tap(120, 205);
  assert.equal(h.dataset.rop2SoftkeyTap, '120,205:title:touch-dropped');
  assert.equal(h.title.status().startSel, 0, 'selection unchanged before consuming frame');

  // Consuming frame: StartMenu_Render reads _startMenu[0] @0x73fa8 and draws
  // MenuFrame_drawMenuSelRect @0x73fec + HF_DrawTextAnchorH @0x7403c +
  // GameMenu_drawCancel @0x74058 BEFORE MainFrame_isTouchState @0x7405c ->
  // StartMenu_checkTouchPoint @0x74078/@0x73e54.
  const f1 = await h.stepAdmittedFrame();
  assert.equal(f1.phase, 'start');
  assert.equal(f1.kind, 'rop2-start-menu');
  assert.equal(f1.startSel, 0, 'consuming frame paints pre-touch startSel=0');
  assert.deepEqual(
    f1.selRectWidths,
    [144, 132, 132, 132],
    'StartMenu_Render @0x73fc4-@0x73fc8 paints [144,132,132,132] before selecting row 1',
  );
  assert.equal(h.title.status().startSel, 1, 'StartMenu_checkTouchPoint @0x73e54 updated startSel to 1 at Render tail');
  assert.equal(h.dataset.rop2SoftkeyTap, '120,175:title:move');
  assert.equal(h.latch.touch, null, 'StartMenu_checkTouchPoint tail @0x73f50 MainFrame_initTouchPoint cleared latch');
  assert.equal(h.title.getTouchPoint(), null, 'adapter pendingPoint remains clear after tail consume');

  const f2 = await h.stepAdmittedFrame();
  assert.equal(f2.phase, 'start');
  assert.equal(f2.startSel, 1, 'new startSel=1 is first painted on the next frame');
  assert.deepEqual(f2.selRectWidths, [132, 144, 132, 132]);
  assert.equal(h.dataset.rop2TitleSel, 'start:1');
});

test('S17-04: StartMenu_Render (@0x73f68) paints StartMenu before tail activation opens confirm popup, Collection hub, or direct new-game start', async () => {
  // 1) With save: StartMenu opens at row 1 (continue); tapping row 1 (120, 175)
  //    paints StartMenu first, then tail runs Continue_OnMsgOpen @0x74e90 -> NewGame_Render @0x75650.
  const h = makePreGameHarness({ hasSave: true });
  h.enterStartMenu();
  assert.equal(h.title.status().startSel, 1);

  const f0 = await h.stepAdmittedFrame();
  assert.equal(f0.kind, 'rop2-start-menu');
  assert.deepEqual(f0.selRectWidths, [132, 144, 132, 132]);

  await h.tap(120, 175);
  const fConfirmConsume = await h.stepAdmittedFrame();
  assert.equal(fConfirmConsume.phase, 'start', 'consuming frame still paints StartMenu before Continue_OnMsgOpen @0x74e90');
  assert.equal(fConfirmConsume.kind, 'rop2-start-menu');
  assert.deepEqual(fConfirmConsume.selRectWidths, [132, 144, 132, 132]);
  assert.equal(h.title.status().phase, 'confirm');
  assert.equal(h.title.status().confirmKind, 'continue');
  assert.equal(h.dataset.rop2SoftkeyTap, '120,175:title:confirm:continue');
  assert.equal(h.latch.touch, null);

  const fConfirmShown = await h.stepAdmittedFrame();
  assert.equal(fConfirmShown.phase, 'confirm');
  assert.equal(fConfirmShown.kind, 'rop2-confirm', 'NewGame_Render @0x75650 first paints one frame later');

  // 2) Return to StartMenu, select row 3 (collection) at (120, 232), then activate row 3:
  //    consuming frame paints StartMenu [132,132,132,144], tail mounts Collection (@0x742b8),
  //    and Collection_Render @0x744c0 first paints on the next frame.
  h.title.handleKey('CLR'); // confirm -> start
  assert.equal(h.title.status().phase, 'start');
  await h.stepAdmittedFrame();

  await h.tap(120, 232); // move to row 3
  const fMove3 = await h.stepAdmittedFrame();
  assert.equal(fMove3.startSel, 1);
  assert.equal(h.title.status().startSel, 3);
  const fSel3 = await h.stepAdmittedFrame();
  assert.equal(fSel3.startSel, 3);
  assert.deepEqual(fSel3.selRectWidths, [132, 132, 132, 144]);

  await h.tap(120, 232); // activate row 3 -> Collection_OnMsgOpen @0x742b8
  const fCollConsume = await h.stepAdmittedFrame();
  assert.equal(fCollConsume.owner, 'title');
  assert.equal(fCollConsume.phase, 'start', 'StartMenu paints before Collection_OnMsgOpen @0x742b8 mounts Collection');
  assert.equal(fCollConsume.kind, 'rop2-start-menu');
  assert.deepEqual(fCollConsume.selRectWidths, [132, 132, 132, 144]);
  assert.equal(h.hub.status().mounted, true);
  assert.equal(h.dataset.rop2SoftkeyTap, '120,232:title:activate:collection');
  assert.equal(h.latch.touch, null);
  assert.equal(h.title.getTouchPoint(), null);

  const fCollShown = await h.stepAdmittedFrame();
  assert.equal(fCollShown.owner, 'collection');
  assert.equal(fCollShown.view, 'main', 'Collection_Render @0x744c0 first paints on the next frame');

  // 3) Without save: tapping selected row 0 (120, 150) paints StartMenu before
  //    NewGame_OnMsgOpen @0x74fc4 -> @0x7503c LoadFrame_setLoadWhat(3) starts the run.
  const hNoSave = makePreGameHarness({ hasSave: false });
  hNoSave.enterStartMenu();
  await hNoSave.stepAdmittedFrame();

  await hNoSave.tap(120, 150);
  const fStartRun = await hNoSave.stepAdmittedFrame();
  assert.equal(fStartRun.phase, 'start', 'StartMenu paints once more before direct new-game start at Render tail');
  assert.equal(fStartRun.kind, 'rop2-start-menu');
  assert.deepEqual(fStartRun.selRectWidths, [144, 132, 132, 132]);
  assert.equal(hNoSave.gameStarted, true);
  assert.equal(hNoSave.dataset.rop2SoftkeyTap, '120,150:title:activate:new-game');
  assert.deepEqual(hNoSave.activateCalls, [{ target: 'confirm:newGame:yes', row: 0 }]);
});

test('S17-04: StartMenu cancel strip/corner (@0x73e5c MenuFrame_selectClear) consumes at Render tail while MenuFrame row 0 consumes at head (@0x63e44)', async () => {
  const h = makePreGameHarness({ hasSave: false });
  h.enterStartMenu();
  await h.stepAdmittedFrame();

  // 1) Cancel strip (120, 395) on StartMenu: paints StartMenu first, returns to MenuFrame at tail.
  await h.tap(120, 395);
  const fCancelStrip = await h.stepAdmittedFrame();
  assert.equal(fCancelStrip.phase, 'start', 'StartMenu_Render paints before MenuFrame_selectClear @0x73e5c closes to MenuFrame');
  assert.equal(fCancelStrip.kind, 'rop2-start-menu');
  assert.equal(h.title.status().phase, 'menu');
  assert.equal(h.dataset.rop2SoftkeyTap, '120,395:title:dismiss');
  assert.equal(h.latch.touch, null);

  const fMenuShown = await h.stepAdmittedFrame();
  assert.equal(fMenuShown.phase, 'menu');
  assert.equal(fMenuShown.kind, 'rop2-main-menu');

  // 2) Contrast: tapping selected row 0 (121, 143) on MenuFrame consumes at HEAD
  //    (MenuFrame_Render @0x63e44 -> MenuFrame_checkTouchPoint @0x63244). The
  //    hit falls through to @0x63e50, so the SAME MenuFrame_Render still draws
  //    MenuFrame_drawBack @0x63e60 and the six MAIN sprites @0x63eec; the
  //    StartMenu_SetElementFunc install (@0x75190 -> @0x730e4) only reaches
  //    MainFrame_Render's single dispatch @0x5b824 on the NEXT frame.
  await h.tap(121, 143);
  const fMenuHeadOpen = await h.stepAdmittedFrame();
  assert.equal(h.title.status().phase, 'start', 'the head touch activated row 0');
  assert.equal(h.dataset.rop2SoftkeyTap, '121,143:title:activate-start-menu');
  assert.equal(h.latch.touch, null, 'MenuFrame_checkTouchPoint @0x63fa4 consumed the stored point');
  assert.equal(
    fMenuHeadOpen.kind,
    'rop2-main-menu',
    'the consuming frame still paints the in-flight MenuFrame (@0x63e50 -> @0x63e60/@0x63eec)',
  );
  assert.equal(fMenuHeadOpen.mainSprites, 6, 'six MAIN sprites on the consuming frame (@0x63eec)');
  assert.deepEqual(fMenuHeadOpen.mainRowActions, [1, 7, 11, 15, 39, 19]);
  assert.deepEqual(fMenuHeadOpen.selRectWidths, [], 'no StartMenu selection rect on the consuming frame');
  assert.equal(fMenuHeadOpen.backdrop, null, 'MenuFrame_Render does not call GameMenu_drawBack @0x47fd4');
  assert.equal(fMenuHeadOpen.subCellAfter, 2, 'consuming MenuFrame does not step shared M_SUB cell @0x46ea8');
  assert.deepEqual(fMenuHeadOpen.mainRowCells, [0, 0, 0, 0, 0, 0]);

  const fMenuHeadNext = await h.stepAdmittedFrame();
  assert.equal(fMenuHeadNext.kind, 'rop2-start-menu', 'StartMenu paints on the next dispatch (@0x5b824)');
  assert.equal(fMenuHeadNext.mainSprites, 0, 'no MenuFrame sprite on the StartMenu frame');
  assert.equal(fMenuHeadNext.phase, 'start');
  assert.equal(fMenuHeadNext.subDrawnCell, 2, 'StartMenu_Render @0x73f78 draws unburned M_SUB cell 2 first');
  assert.equal(fMenuHeadNext.subCellAfter, 3, 'GameMenu_drawSubMenuTitle @0x46eac increments 2 -> 3 after drawing');
  assert.equal(fMenuHeadNext.subParts, 5);

  // 3) Cancel corner (215, 385) on StartMenu: paints StartMenu first, returns to MenuFrame at tail.
  await h.tap(215, 385);
  const fCancelCorner = await h.stepAdmittedFrame();
  assert.equal(fCancelCorner.phase, 'start', 'StartMenu_Render paints before cancel corner closes to MenuFrame');
  assert.equal(fCancelCorner.kind, 'rop2-start-menu');
  assert.equal(h.title.status().phase, 'menu');
  assert.equal(h.dataset.rop2SoftkeyTap, '215,385:title:dismiss');

  const fMenuAfterCorner = await h.stepAdmittedFrame();
  assert.equal(fMenuAfterCorner.phase, 'menu');
  assert.equal(fMenuAfterCorner.kind, 'rop2-main-menu');
});

test('S17-04: StartMenu owner transitions clear parked touch via MainFrame_ElementPointXY (@0x5bec8 -> @0x5be94)', async () => {
  const h = makePreGameHarness({ hasSave: true });
  h.enterStartMenu();
  await h.stepAdmittedFrame();

  // 1) StartMenu -> MenuFrame via CLR key (MenuFrame_OnMsgOpen(0) @0x63bb0 -> @0x63410 ElementPointXY):
  //    parked tap on row 1 (105, 164 — also MenuFrame row 1!) must NOT move MenuFrame cursor on next frame.
  await h.tap(105, 164);
  assert.notEqual(h.latch.touch, null);
  assert.equal(h.title.handleKey('CLR'), 'dismiss');
  assert.equal(h.title.status().phase, 'menu');
  assert.equal(h.latch.touch, null, 'MenuFrame_OnMsgOpen(0) cleared parked StartMenu touch');

  const fMenu = await h.stepAdmittedFrame();
  assert.equal(fMenu.phase, 'menu');
  assert.equal(fMenu.cursor, 0, 'stale StartMenu tap did not move MenuFrame cursor');

  // 2) MenuFrame -> StartMenu via OK key (StartMenu_OnMsgOpen(1) @0x7511c -> @0x7312c ElementPointXY):
  //    parked cancel-strip tap (120, 395) on MenuFrame must NOT dismiss StartMenu at its Render tail.
  await h.tap(120, 395);
  assert.notEqual(h.latch.touch, null);
  assert.equal(h.title.handleKey('OK'), 'activate-start-menu');
  assert.equal(h.title.status().phase, 'start');
  assert.equal(h.latch.touch, null, 'StartMenu_OnMsgOpen(1) cleared parked MenuFrame touch');

  const fStart = await h.stepAdmittedFrame();
  assert.equal(fStart.phase, 'start');
  assert.equal(h.title.status().phase, 'start', 'stale MenuFrame tap did not dismiss StartMenu at Render tail');

  // 3) StartMenu -> Confirm via OK key (Continue_OnMsgOpen @0x74e90 -> NewGame_SetElementFunc @0x730cc ElementPointXY):
  //    parked cancel-strip tap (120, 395) must NOT dismiss confirm popup on next frame.
  await h.tap(120, 395);
  assert.notEqual(h.latch.touch, null);
  assert.equal(h.title.handleKey('OK'), 'confirm:continue');
  assert.equal(h.title.status().phase, 'confirm');
  assert.equal(h.latch.touch, null, 'NewGame_SetElementFunc cleared parked StartMenu touch');

  const fConfirm = await h.stepAdmittedFrame();
  assert.equal(fConfirm.phase, 'confirm');
  assert.equal(h.title.status().phase, 'confirm', 'stale StartMenu cancel tap did not dismiss confirm popup');

  // 4) Confirm -> StartMenu via CLR, then StartMenu row 3 -> Collection via OK key
  //    (Collection_OnMsgOpen @0x742b8 -> Collection_SetElementFunc @0x72fe4 ElementPointXY):
  //    parked cancel-strip tap (120, 395) must NOT close Collection at its Render tail.
  assert.equal(h.title.handleKey('CLR'), 'dismiss');
  assert.equal(h.title.handleKey('down'), 'move'); // 1 -> 2
  assert.equal(h.title.handleKey('down'), 'move'); // 2 -> 3
  assert.equal(h.title.status().startSel, 3);

  await h.tap(120, 395);
  assert.notEqual(h.latch.touch, null);
  assert.equal(h.title.handleKey('OK'), 'activate:collection');
  assert.equal(h.hub.status().mounted, true);
  assert.equal(h.latch.touch, null, 'Collection_SetElementFunc cleared parked StartMenu touch');

  const fColl = await h.stepAdmittedFrame();
  assert.equal(fColl.owner, 'collection');
  assert.equal(fColl.view, 'main');
  assert.equal(h.hub.status().mounted, true, 'stale StartMenu cancel tap did not close Collection at Render tail');
});

test('S17-04: MenuFrame row-0 head activation after 29 idle frames stages post-Process pulse action 2/cell 0 (@0x611b4-@0x611e4) and defers StartMenu M_SUB [0,1,2,3] + GameMenu_drawBack (@0x47fd4/@0x46e28) to next callback', async () => {
  // Verify served s/SPR_MAIN payload distinguishes static action 1/cell 0 from
  // pulse action 2/cell 0 in children, offsets, and alpha255.
  const imgMainMeta = [{ children: hostAssets.spriteImages.MAIN }];
  const staticFrame = drawSpriteCell(hostAssets.sprites.MAIN, imgMainMeta, {
    action: 1, dir: 0, cell: 0, x: 121, y: 143, flags: 0x12,
  });
  const pulseCell0Frame = drawSpriteCell(hostAssets.sprites.MAIN, imgMainMeta, {
    action: 2, dir: 0, cell: 0, x: 121, y: 143, flags: 0x12,
  });
  assert.deepEqual(
    staticFrame.parts.map((p) => p.alpha255),
    [180, 180, 180, 180, 180, 180, 180, 180],
  );
  assert.deepEqual(
    pulseCell0Frame.parts.map((p) => p.alpha255),
    [200, 200, 200, 200, 180, 180, 180, 180],
  );
  const expectedStaticBoxes = staticFrame.parts.map((p) => ({
    child: p.child, left: p.left, top: p.top, w: p.width, h: p.height,
  }));
  const expectedPulse0Boxes = pulseCell0Frame.parts.map((p) => ({
    child: p.child, left: p.left, top: p.top, w: p.width, h: p.height,
  }));
  assert.deepEqual(expectedStaticBoxes.map((b) => b.child), [99, 100, 101, 102, 99, 100, 101, 102]);
  assert.deepEqual(expectedPulse0Boxes.map((b) => b.child), [95, 96, 97, 98, 99, 100, 101, 102]);

  for (const hasSave of [false, true]) {
    const h = makePreGameHarness({ hasSave });
    h.resetDrawBack();
    h.enterMenuFrame();
    assert.equal(h.title.status().cursor, 0);
    assert.equal(h.title.status().subCell, 0);

    // 29 idle MenuFrame callbacks: _iCurSelFrm advances 0 -> 29 (< 30), keeping
    // row 0 on selectedStatic action 1 / cell 0.
    let f29 = null;
    for (let i = 1; i <= 29; i += 1) {
      f29 = await h.stepAdmittedFrame();
    }
    assert.equal(f29.kind, 'rop2-main-menu');
    assert.deepEqual(f29.mainRowActions, [1, 7, 11, 15, 39, 19]);
    assert.deepEqual(f29.mainRowCells, [0, 0, 0, 0, 0, 0]);
    assert.deepEqual(f29.mainRow0Boxes, expectedStaticBoxes);
    assert.equal(f29.subCellAfter, 0);
    assert.equal(f29.backdrop, null);
    assert.equal(ROP2_DRAW_BACK.sweepY, -109);
    assert.equal(ROP2_DRAW_BACK.lineFrm, 0);

    // Tap selected row 0 (121, 143) before the 30th MenuFrame callback:
    //  - MainFrame_Process @0x5bf9c -> MenuFrame_Process @0x61198 (@0x611b4-@0x611e4)
    //    reaches 30 and calls MenuFrame_setMainSprMotion(0, 2) @0x610e8 (action 2, cell 0).
    //  - MenuFrame_Render @0x63e24 checks touch @0x63e44 -> MenuFrame_checkTouchPoint
    //    @0x63fa4 -> StartMenu_OnMsgOpen(1) @0x7511c -> StartMenu_SetElementFunc @0x730e4,
    //    then @0x63fa8 returns to @0x63e50 and @0x63eec draws the post-Process action 2/cell 0.
    //  - Neither GameMenu_drawBack @0x47fd4 nor GameMenu_drawSubMenuTitle @0x46e28 runs
    //    during this consuming MenuFrame callback.
    await h.tap(121, 143);
    const fConsume = await h.stepAdmittedFrame();
    assert.equal(h.title.status().phase, 'start');
    assert.equal(h.title.status().startSel, hasSave ? 1 : 0);
    assert.equal(fConsume.kind, 'rop2-main-menu');
    assert.equal(fConsume.mainSprites, 6);
    assert.deepEqual(
      fConsume.mainRowActions,
      [2, 7, 11, 15, 39, 19],
      `save=${hasSave}: 30th MenuFrame callback must paint post-Process pulse action 2 on row 0`,
    );
    assert.deepEqual(fConsume.mainRowCells, [0, 0, 0, 0, 0, 0]);
    assert.deepEqual(
      fConsume.mainRow0Boxes,
      expectedPulse0Boxes,
      `save=${hasSave}: row 0 must draw pulse action 2/cell 0 children [95..102] and offsets`,
    );
    assert.equal(fConsume.subDrawnCell, null);
    assert.equal(
      fConsume.subCellAfter,
      0,
      `save=${hasSave}: consuming MenuFrame must not advance M_SUB cell 0`,
    );
    assert.equal(fConsume.backdrop, null);
    assert.equal(
      ROP2_DRAW_BACK.sweepY,
      -109,
      `save=${hasSave}: consuming MenuFrame must not step GameMenu_drawBack sweepY`,
    );
    assert.equal(ROP2_DRAW_BACK.lineFrm, 0);

    // Next 5 admitted callbacks dispatch StartMenu_Render @0x73f68 (@0x73f74
    // GameMenu_drawBack, @0x73f78 GameMenu_drawSubMenuTitle @0x46ea8-@0x46eb0).
    // Displayed StartMenu frames 1..4 must present M_SUB cells [0, 1, 2, 3]
    // (all 5 parts [40, 12, 13, 14, 15] including 6x2 child 40); child 40 is
    // first absent on displayed frame 5 (cell 4 -> 4 parts [12, 13, 14, 15]).
    const startFrames = [];
    for (let k = 1; k <= 5; k += 1) {
      startFrames.push(await h.stepAdmittedFrame());
    }
    const expectedWidths = hasSave ? [132, 144, 132, 132] : [144, 132, 132, 132];
    for (const sf of startFrames) {
      assert.equal(sf.kind, 'rop2-start-menu');
      assert.equal(sf.subAction, 0);
      assert.deepEqual(sf.selRectWidths, expectedWidths);
    }
    assert.deepEqual(
      startFrames.map((sf) => sf.subDrawnCell),
      [0, 1, 2, 3, 4],
      `save=${hasSave}: first five displayed StartMenu frames must draw M_SUB cells [0,1,2,3,4]`,
    );
    assert.deepEqual(startFrames.map((sf) => sf.subCellAfter), [1, 2, 3, 4, 5]);
    assert.deepEqual(
      startFrames.map((sf) => sf.subParts),
      [5, 5, 5, 5, 4],
      `save=${hasSave}: 4th displayed StartMenu frame (cell 3) must retain 5 M_SUB parts`,
    );
    for (let k = 0; k < 4; k += 1) {
      assert.deepEqual(
        startFrames[k].subBoxes.map((b) => b.child),
        [40, 12, 13, 14, 15],
        `save=${hasSave}: displayed StartMenu frame ${k + 1} must retain child 40`,
      );
      assert.deepEqual(startFrames[k].subBoxes[0], {
        child: 40, left: 138, top: 121, w: 6, h: 2,
      });
    }
    assert.deepEqual(startFrames[4].subBoxes.map((b) => b.child), [12, 13, 14, 15]);
    assert.deepEqual(
      startFrames.map((sf) => sf.backdrop?.sweepY),
      [-110, 400, 399, 398, 397],
      `save=${hasSave}: GameMenu_drawBack sweep starts advancing on displayed StartMenu frame 1`,
    );
  }
});

test('S17-04: MenuFrame row-0 head activation across pre-pulse (28 idle), mid-pulse (31 idle -> cell 2), and pulse-tail (34 idle -> cell 5) countdowns stages exact row-0 cell and preserves M_SUB [0,1,2,3]', async () => {
  const cases = [
    {
      idleFrames: 28,
      expectedAction: 1,
      expectedCell: 0,
      expectedChildren: [99, 100, 101, 102, 99, 100, 101, 102],
    },
    {
      idleFrames: 31,
      expectedAction: 2,
      expectedCell: 2,
      expectedChildren: [99, 100, 101, 102, 99, 100, 101, 102],
    },
    {
      idleFrames: 34,
      expectedAction: 2,
      expectedCell: 5,
      expectedChildren: [95, 96, 97, 98, 99, 100, 101, 102],
    },
  ];

  for (const hasSave of [false, true]) {
    for (const c of cases) {
      const h = makePreGameHarness({ hasSave });
      h.resetDrawBack();
      h.enterMenuFrame();

      for (let i = 0; i < c.idleFrames; i += 1) {
        await h.stepAdmittedFrame();
      }
      await h.tap(121, 143);
      const fConsume = await h.stepAdmittedFrame();
      assert.equal(fConsume.kind, 'rop2-main-menu');
      assert.equal(
        fConsume.mainRowActions[0],
        c.expectedAction,
        `save=${hasSave} idle=${c.idleFrames}: row-0 action`,
      );
      assert.deepEqual(
        fConsume.mainRow0Boxes.map((b) => b.child),
        c.expectedChildren,
        `save=${hasSave} idle=${c.idleFrames}: row-0 children`,
      );
      assert.equal(
        fConsume.subCellAfter,
        0,
        `save=${hasSave} idle=${c.idleFrames}: consuming MenuFrame must not advance M_SUB cell 0`,
      );
      assert.equal(fConsume.backdrop, null);
      assert.equal(ROP2_DRAW_BACK.sweepY, -109);
      assert.equal(
        fConsume.mainRowCells[0],
        c.expectedCell,
        `save=${hasSave} idle=${c.idleFrames}: row-0 cell`,
      );

      const firstFour = [];
      for (let k = 0; k < 4; k += 1) {
        firstFour.push(await h.stepAdmittedFrame());
      }
      assert.deepEqual(firstFour.map((sf) => sf.subDrawnCell), [0, 1, 2, 3]);
      assert.deepEqual(firstFour.map((sf) => sf.subParts), [5, 5, 5, 5]);
    }
  }
});

test('S17-04: early-admitted MenuFrame callbacks (49, 45, 41 ms via timerLoop @0x80a98/@0x80b7c/@0x80b80 -> timerCB @0x68c80/@0x68c84) execute MenuFrame_Process (@0x611b4-@0x611e4) action 2/cell 0 and defer StartMenu M_SUB + GameMenu_drawBack', async () => {
  const imgMainMeta = [{ children: hostAssets.spriteImages.MAIN }];
  const pulseCell0Frame = drawSpriteCell(hostAssets.sprites.MAIN, imgMainMeta, {
    action: 2, dir: 0, cell: 0, x: 121, y: 143, flags: 0x12,
  });
  const expectedPulse0Boxes = pulseCell0Frame.parts.map((p) => ({
    child: p.child, left: p.left, top: p.top, w: p.width, h: p.height,
  }));

  // MIDASKernelManager::timerLoop @0x80a98-0x80aa4 / @0x80b7c-0x80b80 admits a
  // 50 ms menu timer when unsigned now + 10 > deadline (41..49 ms early), and
  // timerCB @0x68c60 runs MainFrame_Process @0x68c80 + MainFrame_Render @0x68c84
  // once per admitted callback with no accumulator gate.
  for (const hasSave of [false, true]) {
    for (const deltaMs of [49, 45, 41, 50]) {
      const h = makePreGameHarness({ hasSave });
      h.resetDrawBack();
      h.enterMenuFrame();

      for (let i = 1; i <= 29; i += 1) {
        await h.stepAdmittedFrame(50);
      }
      assert.equal(ROP2_DRAW_BACK.sweepY, -109);
      assert.equal(h.title.status().subCell, 0);

      await h.tap(121, 143);
      // Strict > boundary: +40 ms has now + 10 === rop2FrameDue and is rejected.
      await h.probeRejectedFrame(40);
      assert.notEqual(h.latch.touch, null, `save=${hasSave} dt=${deltaMs}: +40ms boundary keeps tap parked`);
      assert.equal(h.title.status().phase, 'menu');

      const fConsume = await h.stepAdmittedFrame(deltaMs);
      assert.equal(h.title.status().phase, 'start');
      assert.equal(h.title.status().startSel, hasSave ? 1 : 0);
      assert.equal(fConsume.kind, 'rop2-main-menu');
      assert.equal(fConsume.mainSprites, 6);
      assert.deepEqual(
        fConsume.mainRowActions,
        [2, 7, 11, 15, 39, 19],
        `save=${hasSave} dt=${deltaMs}ms: admitted callback 30 must paint post-Process pulse action 2 on row 0`,
      );
      assert.deepEqual(
        fConsume.mainRowCells,
        [0, 0, 0, 0, 0, 0],
        `save=${hasSave} dt=${deltaMs}ms: admitted callback 30 must paint cell 0 on all six rows`,
      );
      assert.deepEqual(
        fConsume.mainRow0Boxes,
        expectedPulse0Boxes,
        `save=${hasSave} dt=${deltaMs}ms: row 0 must draw pulse action 2/cell 0 children [95..102]`,
      );
      assert.equal(fConsume.subDrawnCell, null);
      assert.equal(
        fConsume.subCellAfter,
        0,
        `save=${hasSave} dt=${deltaMs}ms: consuming MenuFrame must not advance M_SUB cell 0`,
      );
      assert.equal(fConsume.backdrop, null);
      assert.equal(
        ROP2_DRAW_BACK.sweepY,
        -109,
        `save=${hasSave} dt=${deltaMs}ms: consuming MenuFrame must not step GameMenu_drawBack sweepY`,
      );
      assert.equal(ROP2_DRAW_BACK.lineFrm, 0);

      const startFrames = [];
      for (let k = 1; k <= 5; k += 1) {
        startFrames.push(await h.stepAdmittedFrame(50));
      }
      const expectedWidths = hasSave ? [132, 144, 132, 132] : [144, 132, 132, 132];
      for (const sf of startFrames) {
        assert.equal(sf.kind, 'rop2-start-menu');
        assert.deepEqual(sf.selRectWidths, expectedWidths);
      }
      assert.deepEqual(startFrames.map((sf) => sf.subDrawnCell), [0, 1, 2, 3, 4]);
      assert.deepEqual(startFrames.map((sf) => sf.subCellAfter), [1, 2, 3, 4, 5]);
      assert.deepEqual(startFrames.map((sf) => sf.subParts), [5, 5, 5, 5, 4]);
      assert.deepEqual(startFrames.map((sf) => sf.backdrop?.sweepY), [-110, 400, 399, 398, 397]);
    }
  }

  // Cancel/re-entry + unscheduled paint guard: stagedMenuTick is cleared only
  // after the consuming MenuFrame Process/render walk executes.
  const hReenter = makePreGameHarness({ hasSave: true });
  hReenter.resetDrawBack();
  hReenter.enterMenuFrame();
  await hReenter.tap(121, 143);
  await hReenter.stepAdmittedFrame(45); // open StartMenu at 45 ms
  await hReenter.stepAdmittedFrame(50); // StartMenu frame 1: M_SUB draws 0 -> 1
  await hReenter.tap(120, 395); // cancel strip on StartMenu
  const fCancel = await hReenter.stepAdmittedFrame(50); // StartMenu draws 1 -> 2, closes at tail
  assert.equal(fCancel.kind, 'rop2-start-menu');
  assert.equal(fCancel.subDrawnCell, 1);
  assert.equal(fCancel.subCellAfter, 2);
  assert.equal(hReenter.title.status().phase, 'menu');

  for (let i = 1; i <= 29; i += 1) {
    await hReenter.stepAdmittedFrame(50);
  }
  await hReenter.tap(121, 143);
  const fReopen = await hReenter.stepAdmittedFrame(41);
  assert.deepEqual(fReopen.mainRowActions, [2, 7, 11, 15, 39, 19]);
  assert.deepEqual(fReopen.mainRow0Boxes, expectedPulse0Boxes);
  assert.equal(fReopen.subCellAfter, 2, 're-entry consuming MenuFrame preserves M_SUB cell 2');

  const fAfterReopen = await hReenter.stepAdmittedFrame(50);
  assert.equal(fAfterReopen.kind, 'rop2-start-menu');
  assert.equal(fAfterReopen.subDrawnCell, 2);
  assert.equal(fAfterReopen.subCellAfter, 3);

  // Unscheduled paint before or after tick(41, { tick: true }) must not clear
  // the parked touch or staged consuming MenuFrame plan before scheduled paint.
  const hUnsched = makePreGameHarness({ hasSave: false });
  hUnsched.resetDrawBack();
  hUnsched.enterMenuFrame();
  for (let i = 1; i <= 29; i += 1) {
    await hUnsched.stepAdmittedFrame(50);
  }
  await hUnsched.tap(121, 143);
  hUnsched.title.paint({ scheduled: false });
  assert.equal(hUnsched.title.tick(41, { tick: true }), 1);
  hUnsched.title.paint({ scheduled: false });
  hUnsched.title.paint({ scheduled: true });
  const fAfterUnsched = hUnsched.paintOrder[hUnsched.paintOrder.length - 1];
  assert.deepEqual(fAfterUnsched.mainRowActions, [2, 7, 11, 15, 39, 19]);
  assert.deepEqual(fAfterUnsched.mainRow0Boxes, expectedPulse0Boxes);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s17-r2-gameover-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s17-r2-gameover-touch", async () => {
/** S17-02 (round 2) — Game-over modal latches taps until QuikSave_Render tail.
 *
 * Native (libroomofprey2.arm32):
 *  - QuikSave_OnMsgOpen @0x45b08 installs Render=QuikSave_Render,
 *    KeyPressed=QuikSave_KeyPressed (@0x45b90) and PointPress=MainFrame_setTouchPoint
 *    via MainFrame_ElementPointXY (@0x45b9c -> @0x5bec8 -> MainFrame_initTouchPoint @0x5becc).
 *  - MainFrame_setTouchPoint @0x5be18 stores (x, y) while signed _tPointX <= 0
 *    (@0x5be28-0x5be30) and never invokes QuikSave_KeyPressed at press time.
 *  - QuikSave_Render @0x465e4 runs SysMenu_ProcessSave @0x465f0, EventMgr_Render
 *    @0x4667c, MenuFrame_drawPopupFrame_XYWH @0x46648, MenuFrame_drawPopupOnlyMsg
 *    @0x46650, and only at its tail tests MainFrame_isTouchState @0x46654 ->
 *    QuikSave_checkTouchPoint @0x45a78 (MainFrame_KeyPressed(-5) @0x45a80 then
 *    MainFrame_initTouchPoint @0x45a88).
 *  - QuikSave_KeyPressed @0x45a8c accepts only when the NOW-CURRENT _saveStep == 1
 *    (cmp r2, #1 @0x45aa4) and writes em[0x45c] = 4 (@0x45aec).
 *
 * Consequences reproduced from the APK:
 *  1) A tap latched while the "콜렉션 저장중" frame is on screen (saveStep == 2)
 *     is consumed at the tail of render 59 AFTER ProcessSave advances 2 -> 1,
 *     GameData_SaveEndSwitch runs, and "콜렉션 저장완료" is painted once: render 59
 *     leaves state 4, render 60 paints solid black, render 61 resolves.
 *  2) A tap latched while "콜렉션 저장완료" is already on screen (saveStep == 1)
 *     still lets render 60 paint "콜렉션 저장완료" once more before its tail sets
 *     state 4 (black is render 61, resolve is render 62).
 *  3) A pre-modal tap (states 0..2) is cleared by QuikSave_OnMsgOpen(1)'s
 *     MainFrame_initTouchPoint at modal-open (frame 57).
 *  4) Keyboard presses (MainFrame_KeyPressed) stay immediate: inert at step 2,
 *     immediate state 4 at step 1 (render 60 paints black directly).
 */


const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
const contentJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8'));
const appSrc = fs.readFileSync(new URL('../src/packs/rop2/index.js', __TESTS_URL), 'utf8');

function spritePayload(name) {
  const entry = spritesJson.sprites.find((s) => s.name === name);
  assert.ok(entry?.payloadHex, `sprites.json payload ${name}`);
  return Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
}

function childSizes(name) {
  const rec = manifest.records.find((r) => r.name === name);
  assert.ok(rec, `manifest record ${name}`);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
}

const logoRec = parseSpriteRecord(spritePayload('s/SPR_GA_OV'), 's/SPR_GA_OV');
const glyphSizes = childSizes('i/IMG_GA_OV');

function makeHarness() {
  const published = {};
  const seam = { flushed: 0, resolved: 0, finished: [] };
  const keyLatch = createRoP2KeyLatch();
  const ctx2d = {
    globalAlpha: 1,
    fillStyle: '',
    canvas: { width: 240, height: 400 },
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
    putImageData() {},
  };
  const assets = {
    banks: { GOV: [{ width: 122, height: 162 }] },
    sprites: { GA_OV: logoRec },
    spriteImages: { GA_OV: glyphSizes.map((s) => ({ ...s, px: new Uint8ClampedArray(s.width * s.height * 4) })) },
    font: {
      font: { drawGlyph: () => 0 },
      layout: layoutRoP2Text,
      drawPage: () => 0,
    },
  };
  const adapter = createRoP2GameOverAdapter({
    ctx: ctx2d,
    gameTickMs: 50,
    keyLatch,
    publish: (k, v) => { published[k] = String(v); },
    content: () => contentJson,
    assets: () => assets,
    session: {
      gameoverId: () => 7,
      gameoverFlushEndings: () => { seam.flushed += 1; return true; },
      gameoverResolve: () => { seam.resolved += 1; },
      gameoverFinish: (id, dest) => seam.finished.push([id, dest.kind]),
    },
  });
  return { adapter, keyLatch, published, seam };
}

function advancePreModal(adapter) {
  for (let i = 0; i < 57; i += 1) {
    adapter.stepFrame(50, i & 1);
    adapter.paint();
  }
}

function functionBody(source, name) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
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
  return source.slice(found.start, found.end);
}

test('S17-02 saving-frame tap (saveStep 2) latches and acknowledges render 59 after painting 저장완료 once', () => {
  const { adapter, keyLatch, seam } = makeHarness();
  assert.equal(adapter.mount({ endingId: 7 }), true);
  advancePreModal(adapter);

  // Render 58: ProcessSave 3 -> 2 paints "콜렉션 저장중".
  adapter.stepFrame(50, 0);
  const render58 = adapter.paint();
  assert.equal(render58.phase, 'saving');
  assert.equal(adapter.status().saveStep, 2);

  // Tap arrives while "콜렉션 저장중" is on screen: latched, second tap with x>0 dropped.
  const firstVerdict = adapter.handlePointer(120, 200);
  const secondVerdict = adapter.handlePointer(40, 100);
  assert.equal(adapter.status().state, 3, 'press never mutates state before render');

  // Render 59: ProcessSave 2 -> 1 flushes ending, captures "saved" for draw,
  // and tail QuikSave_checkTouchPoint accepts against now-current saveStep 1 -> state 4.
  adapter.stepFrame(50, 1);
  assert.equal(seam.flushed, 1);
  assert.equal(adapter.status().state, 4, 'render 59 tail sets em[0x45c]=4 after ProcessSave 2->1');
  assert.equal(adapter.status().keyAccepted, true);
  assert.equal(keyLatch.touch, null, 'QuikSave_checkTouchPoint clears _tPoint');
  assert.equal(firstVerdict, 'touch-pending');
  assert.equal(secondVerdict, 'touch-dropped');
  const render59 = adapter.paint();
  assert.equal(render59.phase, 'saved', 'render 59 still draws 콜렉션 저장완료 before the tail ack');

  // Render 60: state 4 draws solid black and stages freeGameOver.
  adapter.stepFrame(50, 0);
  assert.equal(seam.resolved, 0);
  const render60 = adapter.paint();
  assert.equal(render60.phase, 'dismiss');

  // Render 61: commits teardown.
  adapter.stepFrame(50, 1);
  assert.equal(seam.resolved, 1);
  assert.deepEqual(seam.finished, [[7, 'rewind']]);
});

test('S17-02 completed-frame tap (saveStep 1) draws 콜렉션 저장완료 one more frame before black', () => {
  const { adapter, keyLatch, seam } = makeHarness();
  assert.equal(adapter.mount({ endingId: 7 }), true);
  advancePreModal(adapter);

  // Render 58 ("saving") and Render 59 ("saved") with no input.
  adapter.tick(50);
  assert.equal(adapter.paint().phase, 'saving');
  adapter.tick(50);
  assert.equal(adapter.paint().phase, 'saved');
  assert.equal(adapter.status().saveStep, 1);
  assert.equal(adapter.status().state, 3);

  // Tap while "saved" is on screen: latched only; state remains 3 until render 60 tail.
  const verdict = adapter.handlePointer(120, 200);
  assert.equal(adapter.status().state, 3, 'tap while saved is on screen does not advance to state 4 before render 60');

  // Render 60 still draws "saved" and only at its tail transitions to state 4.
  adapter.tick(50);
  const render60 = adapter.paint();
  assert.equal(render60.phase, 'saved', 'QuikSave_Render draws popup before checkTouchPoint');
  assert.equal(adapter.status().state, 4);
  assert.equal(verdict, 'touch-pending');

  // Render 61 draws solid black ("dismiss"); render 62 resolves.
  adapter.tick(50);
  assert.equal(adapter.paint().phase, 'dismiss');
  assert.equal(seam.resolved, 0);
  adapter.tick(50);
  assert.equal(seam.resolved, 1);
});

test('S17-02 pre-modal tap is wiped by QuikSave_OnMsgOpen(1) and keyboard stays immediate', () => {
  const { adapter, keyLatch, seam } = makeHarness();
  assert.equal(adapter.mount({ endingId: 7 }), true);

  for (let i = 0; i < 30; i += 1) {
    adapter.stepFrame(50, i & 1);
    adapter.paint();
  }
  assert.equal(adapter.handlePointer(120, 200), 'inert');
  assert.deepEqual(keyLatch.touch, { x: 120, y: 200 }, 'EventMgr_OnMsgEvent PointPress stores pre-modal tap');

  // Finish pre-modal frames through frame 57 (modal-open calls initTouchPoint).
  for (let i = 30; i < 57; i += 1) {
    adapter.stepFrame(50, i & 1);
    adapter.paint();
  }
  assert.equal(keyLatch.touch, null, 'QuikSave_OnMsgOpen(1) -> ElementPointXY clears _tPoint');

  // Render 58 ("saving"): keyboard OK is immediate and inert at step 2.
  adapter.stepFrame(50, 1);
  assert.equal(adapter.paint().phase, 'saving');
  assert.equal(adapter.handleKey('OK'), 'inert');

  // Render 59 ("saved"): modal remains at state 3 waiting for real input.
  adapter.stepFrame(50, 0);
  assert.equal(adapter.paint().phase, 'saved');
  assert.equal(adapter.status().state, 3);

  // Keyboard OK at step 1 is immediate (state 4 at once -> render 60 is black directly).
  assert.equal(adapter.handleKey('OK'), 'accepted');
  assert.equal(adapter.status().state, 4);
  adapter.stepFrame(50, 1);
  assert.equal(adapter.paint().phase, 'dismiss');
  adapter.stepFrame(50, 0);
  assert.equal(seam.resolved, 1);
});

test('S17-02 src/app.js routeRoP2LogicalTap routes game-over taps into shared rop2KeyLatch', async () => {
  const { adapter, keyLatch, seam } = makeHarness();
  const ensureBody = functionBody(appSrc, 'ensureRoP2GameOverMount');
  const routeBody = functionBody(appSrc, 'routeRoP2LogicalTap');
  const canvas = { width: 240, height: 400, dataset: { rop2State: 'gameover' } };

  const route = new Function(
    'rop2Host', 'rop2Session', 'rop2', 'rop2KeyLatch', 'rop2SetTouchPoint',
    'rop2WorldSaveStep', 'rop2CollSaveStep', 'rop2Qm', 'rop2Menu', 'rop2Hud',
    'rop2GameStarted', 'canvas', 'document',
    `let rop2SessionTickedThisSlice = false;\n${ensureBody}\n${routeBody}\nreturn routeRoP2LogicalTap;`,
  )(
    { gameover: adapter, audio: { noteGesture() {} } },
    { gameoverId: () => 7 },
    {
      dialogueInputBlocked: () => false,
      isScenePaintPending: () => false,
      session: { snapshot: () => ({ error: null, wait: 'gameover', queue: [] }) },
    },
    keyLatch,
    rop2SetTouchPoint,
    0,
    0,
    { open: false },
    { isOpen: () => false },
    { eventZones: {} },
    true,
    canvas,
    { getElementById: () => null },
  );

  assert.equal(adapter.mount({ endingId: 7 }), true);
  advancePreModal(adapter);
  adapter.stepFrame(50, 0);
  assert.equal(adapter.paint().phase, 'saving');

  await route(120, 200);
  assert.equal(canvas.dataset.rop2SoftkeyTap, '120,200:gameover:touch-pending');
  assert.deepEqual(keyLatch.touch, { x: 120, y: 200 });

  adapter.stepFrame(50, 1);
  assert.equal(seam.flushed, 1);
  assert.equal(adapter.status().state, 4);
  assert.equal(adapter.paint().phase, 'saved');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s17-r2-popup-width.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s17-r2-popup-width", async () => {
/** S17-01 (round 2) — Game-over QuikSave popup text centres with HF_GetWidth.
 *
 * Native (libroomofprey2.arm32):
 *  - QuikSave_Render @0x465e4 calls MenuFrame_drawPopupOnlyMsg @0x46650.
 *  - MenuFrame_drawPopupOnlyMsg @0x62f58 calls HF_DrawTextAnchorH @0x62fb8
 *    at (cx = _lcdG[0x48] = 120, y = _popMsg[0xc] + 4 = 194, mode = 1).
 *  - HF_DrawTextAnchorH @0x55f00 mode 1 (@0x55f14 -> @0x55f78) calls
 *    HF_GetWidth @0x524dc (@0x55f80), shifts signed 16-bit width >> 1
 *    (@0x55f84-0x55f88), and subtracts from cx (@0x55f4c rsb).
 *  - HF_GetWidth2 @0x523cc seeds its accumulator at 1 (mov sl,#1 @0x523fc)
 *    and adds (REAL_WIDTH + 1) per displayed glyph (@0x52464-0x5246c: 11 per
 *    Hangul, 6 per ASCII).
 *  - T_SYS[0x12] "콜렉션 저장중" (6 Hangul + 1 space) = 1 + 66 + 6 = 73 ->
 *    120 - (73 >> 1) = 84.
 *  - T_SYS[0x13] "콜렉션 저장완료" (7 Hangul + 1 space) = 1 + 77 + 6 = 84 ->
 *    120 - (84 >> 1) = 78 (not 79 from an unseeded 83-px sum).
 */


const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
const contentJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8'));

function spritePayload(name) {
  const entry = spritesJson.sprites.find((s) => s.name === name);
  assert.ok(entry?.payloadHex, `sprites.json payload ${name}`);
  return Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
}

function childSizes(name) {
  const rec = manifest.records.find((r) => r.name === name);
  assert.ok(rec, `manifest record ${name}`);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
}

const logoRec = parseSpriteRecord(spritePayload('s/SPR_GA_OV'), 's/SPR_GA_OV');
const glyphSizes = childSizes('i/IMG_GA_OV');

test('S17-01 game-over popup centres T_SYS[0x12]/T_SYS[0x13] with HF_GetWidth (x=84 saving, x=78 saved)', () => {
  const pageDraws = [];
  const ctx2d = {
    globalAlpha: 1,
    fillStyle: '',
    canvas: { width: 240, height: 400 },
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
    putImageData() {},
  };
  const assets = {
    banks: { GOV: [{ width: 122, height: 162 }] },
    sprites: { GA_OV: logoRec },
    spriteImages: { GA_OV: glyphSizes.map((s) => ({ ...s, px: new Uint8ClampedArray(s.width * s.height * 4) })) },
    font: {
      font: { drawGlyph: () => 0 },
      layout: layoutRoP2Text,
      drawPage: (_ctx, _font, page, drawX, drawY) => {
        pageDraws.push({ text: page.lines[0]?.items.map((it) => it.char).join('') ?? '', x: drawX, y: drawY });
      },
    },
  };

  const adapter = createRoP2GameOverAdapter({
    ctx: ctx2d,
    gameTickMs: 50,
    content: () => contentJson,
    assets: () => assets,
    session: {
      gameoverFlushEndings: () => true,
      gameoverResolve: () => {},
      gameoverFinish: () => {},
    },
  });

  assert.equal(adapter.mount({ endingId: 7 }), true);

  // Advance through the 57 pre-modal frames (draws 1..57).
  for (let i = 0; i < 57; i += 1) {
    adapter.tick(50);
    adapter.paint();
  }
  assert.equal(pageDraws.length, 0, 'pre-modal frames draw no popup text');

  // Render 58: SysMenu_ProcessSave 3 -> 2 paints T_SYS[0x12] "콜렉션 저장중".
  adapter.tick(50);
  const savingAudit = adapter.paint();
  const savingMsg = savingAudit.ops.find((o) => o.kind === 'popup-msg');
  assert.equal(rop2HfGetWidth('콜렉션 저장중'), 73);
  assert.deepEqual(savingMsg, { kind: 'popup-msg', x: 84, y: 194, text: '콜렉션 저장중' });
  assert.deepEqual(pageDraws.at(-1), { text: '콜렉션 저장중', x: 84, y: 194 });

  // Render 59: SysMenu_ProcessSave 2 -> 1 paints T_SYS[0x13] "콜렉션 저장완료".
  adapter.tick(50);
  const savedAudit = adapter.paint();
  const savedMsg = savedAudit.ops.find((o) => o.kind === 'popup-msg');
  assert.equal(rop2HfGetWidth('콜렉션 저장완료'), 84);
  assert.deepEqual(savedMsg, { kind: 'popup-msg', x: 78, y: 194, text: '콜렉션 저장완료' });
  assert.deepEqual(pageDraws.at(-1), { text: '콜렉션 저장완료', x: 78, y: 194 });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s17-r2-terminal-release-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s17-r2-terminal-release-clock", async () => {
/** S17-03 (round 2) — Staff-roll and game-over release frames charge play and chapter clocks.
 *
 * Native (libroomofprey2.arm32):
 *  - GameFrame_PlaytimePause @0x42f98 keeps pause flag GameFrame[0x38];
 *    arg 0 stamps start = MC_knlCurrentTime into [0x30] (@0x42fc8-0x42fcc),
 *    arg 1 folds _lPlayTime += now - start (@0x42fd4-0x42ff8).
 *  - EventMgr_Render @0x3fb08 resumes playtime when GameFrame[0x38] != 0
 *    (@0x3fb2c-0x3fb38 -> @0x3fccc-0x3fcd0).
 *  - Neither staff roll (EventMgr_loadStaff @0x3baa4, EventMgr_drawStaff
 *    @0x3b874, EventMgr_freeStaff @0x3b844) nor game-over release
 *    (GameFrame_drawGameOver @0x437c8, GameFrame_freeGameOver @0x43710) pauses
 *    playtime or the chapter timer, so the post-free resume frame
 *    (EventMgr_tickEvent / EventMgr_tickMovie @0x3df10 op26, @0x3dfd0 op15) is
 *    inside the running wall-clock span:
 *      * 681-frame staff roll + 682nd release/resume slice at 50 ms = 34,100 ms
 *        for both play time and chapter clock (not 34,050 ms).
 *      * 57 pre-modal + 2 modal + 1 dismiss + 61st release/resume slice at
 *        50 ms = 3,050 ms chapter clock (not 3,000 ms) and 3,000 ms play time
 *        (60 running slices, skipping only the modal-open PlaytimePause(1)
 *        resume edge at slice 58; SaveEndSwitch at slice 59 still writes 2,850 ms).
 */


const contentJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/maps.json', __TESTS_URL), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
const appSrc = fs.readFileSync(new URL('../src/packs/rop2/index.js', __TESTS_URL), 'utf8');

function spritePayload(name) {
  const entry = spritesJson.sprites.find((s) => s.name === name);
  assert.ok(entry?.payloadHex, `sprites.json payload ${name}`);
  return Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
}

function childSizes(name) {
  const rec = manifestJson.records.find((r) => r.name === name);
  assert.ok(rec, `manifest record ${name}`);
  return rec.imageIds.map((id) => {
    const img = manifestJson.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
}

const logoRec = parseSpriteRecord(spritePayload('s/SPR_GA_OV'), 's/SPR_GA_OV');
const glyphSizes = childSizes('i/IMG_GA_OV');

function makeCtx2d() {
  return {
    globalAlpha: 1,
    fillStyle: '',
    canvas: { width: 240, height: 400 },
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
    putImageData() {},
  };
}

function makeTerminalAssets() {
  return {
    banks: { GOV: [{ width: 122, height: 162 }] },
    sprites: { GA_OV: logoRec },
    spriteImages: { GA_OV: glyphSizes.map((s) => ({ ...s, px: new Uint8ClampedArray(s.width * s.height * 4) })) },
    font: {
      font: { drawGlyph: () => 0 },
      layout: layoutRoP2Text,
      drawPage: () => 0,
    },
  };
}

function extractBody(source, name) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  assert.ok(found, `${name} exists in src/app.js`);
  return source.slice(found.start, found.end);
}

test('S17-03 staff-roll 682nd release slice charges play-time and chapter clocks (34,100 ms at 50 ms)', () => {
  for (const driver of ['stepFrame', 'tick']) {
    let playMs = 0;
    let chapterMs = 0;
    let playAtFinish = null;
    let chapterAtFinish = null;
    const adapter = createRoP2CreditsAdapter({
      ctx: makeCtx2d(),
      gameTickMs: 50,
      content: () => contentJson,
      assets: () => makeTerminalAssets(),
      session: {
        creditsPlayFrame: (ms) => { playMs += ms; },
        creditsChapterFrame: (ms) => { chapterMs += ms; },
        creditsFinished: () => {
          playAtFinish = playMs;
          chapterAtFinish = chapterMs;
        },
      },
    });

    assert.equal(adapter.mount(), true);
    assert.equal(adapter.status().threshold, 681);

    let slices = 0;
    while (!adapter.status().free && slices < 800) {
      if (driver === 'stepFrame') adapter.stepFrame(50);
      else adapter.tick(50, 50);
      if (!adapter.status().free) adapter.paint();
      slices += 1;
    }

    assert.equal(slices, 682, `${driver}: 681 roll slices + 682nd release slice`);
    assert.equal(playMs, 34100, `${driver}: play clock includes 682nd release slice (34,100 ms)`);
    assert.equal(chapterMs, 34100, `${driver}: chapter clock includes 682nd release slice (34,100 ms)`);
    assert.equal(playAtFinish, 34100, `${driver}: creditsFinished sees release slice already accrued`);
    assert.equal(chapterAtFinish, 34100, `${driver}: creditsFinished sees chapter slice already accrued`);
  }
});

test('S17-03 game-over 61st release slice charges chapter (3,050 ms) and play (3,000 ms) clocks', () => {
  for (const [driver, periodMs] of [['stepFrame', 50], ['tick', 50], ['stepFrame', 142]]) {
    let playMs = 0;
    let chapterMs = 0;
    let savedPlayMs = null;
    let playAtResolve = null;
    let chapterAtResolve = null;
    const adapter = createRoP2GameOverAdapter({
      ctx: makeCtx2d(),
      gameTickMs: 50,
      gameplayCadence: () => periodMs,
      content: () => contentJson,
      assets: () => makeTerminalAssets(),
      session: {
        gameoverFlushEndings: () => { savedPlayMs = playMs; return true; },
        gameoverPlayFrame: (ms) => { playMs += ms; },
        gameoverChapterFrame: (ms) => { chapterMs += ms; },
        gameoverResolve: () => {
          playAtResolve = playMs;
          chapterAtResolve = chapterMs;
        },
        gameoverFinish: () => {},
      },
    });

    assert.equal(adapter.mount({ endingId: 11 }), true);

    // 57 pre-modal + 2 modal slices (58 saving, 59 saved).
    for (let i = 1; i <= 59; i += 1) {
      if (driver === 'stepFrame') adapter.stepFrame(periodMs, i & 1);
      else adapter.tick(periodMs, periodMs, i & 1);
      adapter.paint();
    }
    assert.equal(savedPlayMs, 57 * periodMs, 'SaveEndSwitch at slice 59 writes folded pre-modal playtime');
    assert.equal(adapter.dismiss(), true);

    // Slice 60: state 4 black frame staged + painted.
    if (driver === 'stepFrame') adapter.stepFrame(periodMs, 0);
    else adapter.tick(periodMs, periodMs, 0);
    assert.equal(adapter.paint().phase, 'dismiss');
    assert.equal(playAtResolve, null);

    // Slice 61: release/resume slice commits teardown and charges its interval.
    if (driver === 'stepFrame') adapter.stepFrame(periodMs, 1);
    else adapter.tick(periodMs, periodMs, 1);

    assert.equal(chapterMs, 61 * periodMs, `${driver}@${periodMs}ms: chapter accrues all 61 slices`);
    assert.equal(playMs, 60 * periodMs, `${driver}@${periodMs}ms: play accrues 60 running slices incl. release`);
    assert.equal(chapterAtResolve, 61 * periodMs, `${driver}@${periodMs}ms: gameoverResolve sees release chapter charge`);
    assert.equal(playAtResolve, 60 * periodMs, `${driver}@${periodMs}ms: gameoverResolve sees release play charge`);
  }
});

test('S17-03 real rop2GameSlice charges release slice on shipped credits (scene 120) and gameover (scene 5)', () => {
  const scenario = loadRoP2Scenario(mapsJson);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const imgDims = new Map(Array.from({ length: 150 }, (_, i) => [i, { w: 275, h: 206 }]));

  const ensureGoBody = extractBody(appSrc, 'ensureRoP2GameOverMount');
  const ensureCrBody = extractBody(appSrc, 'ensureRoP2CreditsMount');
  const sliceBody = extractBody(appSrc, 'rop2GameSlice');

  function makeSliceHarness(session) {
    let sliceMs = 50;
    const canvas = { dataset: {} };
    const rop2KeyLatch = createRoP2KeyLatch();
    const rop2Host = {
      title: { tick() {} },
      select: { tick() {} },
      acquisition: { tick() {} },
      gameover: null,
      credits: null,
      audio: { noteGesture() {}, handle() {} },
    };
    const rop2Session = {
      gameoverId: () => (session.wait === 'gameover' ? session.pendingRequest?.id ?? null : null),
      gameoverFlushEndings: () => true,
      gameoverPlayFrame: (ms) => session.accruePlayTime(ms),
      gameoverChapterFrame: (ms) => session.accrueChapterTime(ms),
      gameoverStepMainFrame: () => session.stepMainFrame(),
      gameoverFrameCount: () => session.gameFrameCount | 0,
      gameoverResolve: () => session.resolveGameOver(),
      gameoverFinish: () => { rop2Host.gameover.unmount(); },
      creditsPlayFrame: (ms) => session.accruePlayTime(ms),
      creditsChapterFrame: (ms) => session.accrueChapterTime(ms),
      creditsFinished: () => session.resolveCredits(),
    };
    rop2Host.gameover = createRoP2GameOverAdapter({
      ctx: makeCtx2d(),
      content: () => contentJson,
      assets: () => makeTerminalAssets(),
      gameplayCadence: () => sliceMs,
      session: rop2Session,
    });
    rop2Host.credits = createRoP2CreditsAdapter({
      ctx: makeCtx2d(),
      content: () => contentJson,
      assets: () => makeTerminalAssets(),
      gameplayCadence: () => sliceMs,
      session: rop2Session,
    });
    const runSlice = new Function(
      'rop2', 'rop2Session', 'rop2Host', 'rop2KeyLatch', 'canvas',
      'getRoP2FrameSliceMs', 'rop2NativeKeyForBrowserKey', 'rop2KeyIntent',
      `
      let rop2GameStarted = true;
      let rop2SessionTickedThisSlice = false;
      let rop2WorldSaveStep = 0;
      let rop2CollSaveStep = 0;
      let rop2Mini = null;
      let rop2RouteBusy = false;
      let rop2ScenePaintInFlight = false;
      let rop2FirstDrawPending = false;
      let rop2WorldNav = null;
      let rop2WorldNavPublished = '';
      let rop2WorldOkDue = false;
      let rop2OptOverlay = null;
      let rop2MenuAnimPending = false;
      const ROP2_DRAW_BACK = {};
      const rop2Menu = { isOpen: () => false };
      const rop2Qm = { open: false };
      const rop2CollectionHub = { tick() {} };
      function rop2EventTouchFrameHead() {}
      function rop2VmFn(name) { return rop2.session[name]; }
      function installRoP2DefaultFrameRate() {}
      function rop2WorldNavStale() { return false; }
      function rop2PollRoomTimerAfterInput() { return false; }
      function rop2DrawBackStep() {}
      function drainRoP2Audio() {}
      function syncRoP2SurfaceTransitions() {}
      function rop2FinishWorldDispatchJournal() {}
      function rop2WorldSaveAdvance() {}
      function rop2CollectionSaveAdvance() {}
      function rop2ConsumeMenuHandoff() { return false; }
      function rop2GameFrameKeyProcFrame() {}
      function rop2ReplayLatchedWorldOk() {}
      ${ensureGoBody}
      ${ensureCrBody}
      ${sliceBody}
      return (ms) => rop2GameSlice(ms);
      `,
    )(
      { session, advanceRoomTick: () => false },
      rop2Session,
      rop2Host,
      rop2KeyLatch,
      canvas,
      () => sliceMs,
      rop2NativeKeyForBrowserKey,
      rop2KeyIntent,
    );
    return {
      rop2Host,
      setSliceMs: (ms) => { sliceMs = ms; },
      stepAndPaint: (ms = sliceMs) => {
        runSlice(ms);
        const go = rop2Host.gameover.status();
        if (go.mounted && go.running) rop2Host.gameover.paint();
        const cr = rop2Host.credits.status();
        if (cr.mounted && cr.running) rop2Host.credits.paint();
      },
    };
  }

  // 1) Shipped scene 120 chunk 1: op26 -> op10(40) -> text -> op70(12) -> op24
  {
    const session = new RoP2GameSession({
      maps: vmMaps, sprites: [], imageDimensions: imgDims, gamePack: ROP2_PACK, clearCount: 0,
    });
    session.loadMap(120);
    const chunk1 = scenario.byScene.get(120).functions.chunks.find((c) => c.id === 1);
    const ins = decodeRoP2FunctionBytes(Uint8Array.from(Buffer.from(chunk1.hex, 'hex')));
    const op26Idx = ins.findIndex((op) => op.opcode === 26);
    assert.ok(op26Idx >= 0, 'scene 120 chunk 1 contains op26');
    session.wait = null;
    session.funcQueue = [{ id: 1, pc: op26Idx, instructions: ins }];
    session.game.playTimeMs = 0;
    session.game.timer2.loaded = true;
    session.game.timer2.limitMs = 600000;
    session.game.timer2.elapsedMs = 0;
    session.game.timer2.paused = false;

    const h = makeSliceHarness(session);
    let slices = 0;
    while (!h.rop2Host.credits.status().free && slices < 800) {
      h.stepAndPaint(50);
      slices += 1;
    }
    assert.equal(slices, 682);
    assert.equal(session.wait, 'delay', 'resumed scene 120 script entered op10(40) delay');
    assert.equal(session.game.playTimeMs, 34100, 'scene 120 credits release slice accrued into playTimeMs');
    assert.equal(session.game.timer2.elapsedMs, 34100, 'scene 120 credits release slice accrued into chapter timer');
  }

  // 2) Shipped scene 5 chunk 3: op15(11) -> op24
  {
    const session = new RoP2GameSession({
      maps: vmMaps, sprites: [], imageDimensions: imgDims, gamePack: ROP2_PACK, clearCount: 0,
    });
    session.loadMap(5);
    const chunk3 = scenario.byScene.get(5).functions.chunks.find((c) => c.id === 3);
    const ins = decodeRoP2FunctionBytes(Uint8Array.from(Buffer.from(chunk3.hex, 'hex')));
    session.wait = null;
    session.funcQueue = [{ id: 3, pc: 44, instructions: ins }];
    session.game.playTimeMs = 0;
    session.game.timer2.loaded = true;
    session.game.timer2.limitMs = 600000;
    session.game.timer2.elapsedMs = 0;
    session.game.timer2.paused = false;

    const h = makeSliceHarness(session);
    for (let i = 1; i <= 59; i += 1) h.stepAndPaint(50);
    assert.equal(h.rop2Host.gameover.dismiss(), true);
    h.stepAndPaint(50); // slice 60: black frame
    h.stepAndPaint(50); // slice 61: release/resume slice -> resolves gameover
    assert.equal(session.game.timer2.elapsedMs, 3050, 'scene 5 gameover release slice accrued into chapter timer (3,050 ms)');
    assert.equal(session.game.playTimeMs, 3000, 'scene 5 gameover release slice accrued into playTimeMs (3,000 ms)');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s17-r3-closed-popup-draw.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s17-r3-closed-popup-draw", async () => {
/** S17 round 3 — the closed collection-save wrapper draw.
 *
 * Native (libroomofprey2.arm32, re-derived from the APK):
 *  - QuikSave_Render @0x465e4 runs SysMenu_ProcessSave @0x465f0 FIRST (3->2,
 *    then 2->1 + the GameData_SaveEndSwitch write) and consumes a parked
 *    point at @0x46654 only after the wrappers at 0x46648/0x46650 painted.
 *  - A tap parked on the saving frame therefore reaches QuikSave_KeyPressed
 *    @0x45ae0 in the COMPLETION render, after ProcessSave 2->1. It first
 *    calls EventMgr_OnMsgEvent @0x39b9c, then MenuFrame_keyPressPopupMsg(-5)
 *    @0x45acc -> MenuFrame_closePopupList @0x6148c: stores bank = id = -1
 *    (@0x614a4/@0x614a8) and gate = 0 (@0x614a0) while the running wrapper
 *    (QuikSave_Render's own 0x46648/0x46650) still paints that frame.
 *  - MenuFrame_drawPopupOnlyMsg @0x62f58 calls Text_getText @0x75c48
 *    unguarded. With bank -1 the table lookup reads the word before
 *    _iIDTextArray and resolves guest 0x464c; the shipped word there is
 *    cb 03 00 00. HF_DrawTextAnchorH2 @0x5584c treats cb03 as a CP949 pair:
 *    index = 94*(0xcb-0xb0) + (0x03-0xa1) = 2380, address HIT + 4760 —
 *    60 bytes past the 4700-byte t/HIT bank. It lands in the retained
 *    _itemMenu+8 word (0 after ItemMenu_extern_init), so j = 0 and the
 *    composition selects HFK component cell 0, whose 22 rows are all zero:
 *    the wrapper paints its banner and ZERO glyph pixels.
 *  - A corrected original would keep a valid completion-word snapshot or
 *    drop the message after close.
 *
 * Port: the real save-flow closures extracted from src/app.js and the real
 * paintRoP2WorldSavePopup renderer with the committed RoP2 glyph payload.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const contentJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8'));
const glyphsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'font-glyphs.json'), 'utf8'));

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
  for (const name of names) if (!found.has(name)) throw new Error(`missing ${name} in src/app.js`);
  return found;
}

function makeSaveEnv() {
  const keyLatch = createRoP2KeyLatch();
  const scope = {
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    rop2WorldSaveStep: 0,
    rop2RunFxSeen: 0,
    rop2GameStarted: true,
    rop2Mini: null,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2KeyLatch: keyLatch,
    rop2TakeTouchPoint: (latch) => {
      if (!latch || !latch.touch) return null;
      const t = latch.touch;
      latch.touch = null;
      return t;
    },
    rop2Host: {
      saves: { flushCollectionSave: () => { scope.saved += 1; return true; } },
      audio: { handle: () => {} },
    },
    rop2: {
      session: { effects: [], snapshot: () => ({ wait: 'yield', error: null, queue: [] }) },
      content: contentJson,
      collSavePopup: null,
      collSaveBusy: false,
      preStepMainFrameForEventSlice: () => {},
    },
    canvas: { dataset: {} },
    saveFlowSelect,
    saveFlowTick,
    saveFlowGate,
    ROP2_SAVE_POPUP,
    installRoP2DefaultFrameRate: () => {},
    persistRoP2Profile: () => {},
    saved: 0,
    returned: 0,
    eventTouchCalls: 0,
    rop2EventOwnsTouch: () => true,
    rop2EventTouchFrame: async () => { scope.eventTouchCalls += 1; return 'consumed'; },
    rop2ReturnToMainMenu: () => {
      scope.returned += 1;
      scope.rop2CollSaveStep = 0;
      scope.rop2CollSaveJustSaved = false;
      scope.publishRoP2SavePopup({ closePopup: true });
    },
  };
  const decls = extractDeclarations(appSrc, [
    'publishRoP2SavePopup',
    'rop2CollectionQuikSaveOpen',
    'rop2CollectionSaveAdvance',
    'rop2ConsumeMenuHandoff',
    'rop2WorldSaveModalInput',
    'rop2SaveTouchFrameHead',
    'rop2EventTouchFrameHead',
  ]);
  const code = [...decls.values()].join('\n\n');
  const factory = new Function('scope', `with (scope) {
    ${code}
    return {
      publishRoP2SavePopup, rop2CollectionQuikSaveOpen, rop2CollectionSaveAdvance,
      rop2ConsumeMenuHandoff, rop2WorldSaveModalInput, rop2SaveTouchFrameHead,
      rop2EventTouchFrameHead,
    };
  }`);
  const fn = factory(scope);
  scope.publishRoP2SavePopup = fn.publishRoP2SavePopup;
  return { scope, fn, keyLatch };
}

/** Real renderer, counting the bitmap font's 1x1 glyph pixels only. */
function makePixelCtx() {
  const glyphPixels = [];
  const fills = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h });
      if (h === 1 && w >= 1 && w <= 16) {
        for (let dx = 0; dx < w; dx += 1) glyphPixels.push([x + dx, y]);
      }
    },
  };
  return { ctx, glyphPixels, fills };
}

function makeFontAssets() {
  return {
    font: {
      font: createBitmapFont(glyphsJson),
      layout: layoutRoP2Text,
      drawPage: drawRoP2Page,
    },
  };
}

test('S17-R3-04 the native invalid-bank lookup resolves to the zero-row glyph cell', () => {
  // HF_DrawTextAnchorH2 @0x5584c..0x5586c: `sub r0,r0,#0xb0`; `mov r1,#0x5e`;
  // `mul r1,r0,r1`; `sub r1,r1,#0xa1`; `add r2,r1,r2` — NO CP949 validation.
  const idx = (0xcb - 0xb0) * 94 + (0x03 - 0xa1);
  assert.equal(idx, 2380, 'cb 03 -> HIT index 2380');
  // The t/HIT bank is 4700 bytes; the fetch reads BE16(HIT[2*idx]) = HIT+4760.
  assert.equal(2380 * 2, 4760);
  assert.ok(4760 >= 4700, 'the native fetch is 60 bytes past the shipped t/HIT bank');
});

test('S17-R3-04 a saving-frame tap closes in ProcessSave order and keeps the closed wrapper draw', () => {
  const { scope, fn, keyLatch } = makeSaveEnv();
  scope.rop2.session.effects.push({ type: 'quicksavePrompt', mapId: 120 }, { type: 'mapLoad', loadWhat: 5, mapId: 0 });
  assert.equal(fn.rop2ConsumeMenuHandoff(), false, 'op70 opens the collection modal');
  assert.equal(scope.rop2CollSaveStep, 3, 'QuikSave_OnMsgOpen seeds saveStep 3');
  assert.equal(scope.canvas.dataset.rop2WorldSave, 'idle',
    'the op70 frame keeps the ordinary EventMgr background: no popup published/painted yet');

  fn.rop2CollectionSaveAdvance();
  assert.equal(scope.rop2CollSaveStep, 2, 'first QuikSave_Render: ProcessSave 3->2');
  const saving = JSON.parse(scope.canvas.dataset.rop2WorldSave);
  assert.equal(saving.id, ROP2_SAVE_POPUP.busyIds.collection,
    'the saving popup first appears on the frame after op70');
  assert.equal(saving.text, contentJson.textBanks['t/T_SYS'].entries[18]);

  // Tap while the saving frame is on screen: QuikSave_OnMsgOpen installed
  // ElementPointXY, so the point parks and the generic EventMgr head must
  // not steal it before ProcessSave advances 2 -> 1.
  assert.equal(rop2SetTouchPoint(keyLatch, 120, 200), true);
  fn.rop2EventTouchFrameHead();
  assert.ok(keyLatch.touch, 'the generic EventMgr touch head must not steal a collection-save point');
  assert.equal(scope.eventTouchCalls, 0);

  fn.rop2CollectionSaveAdvance();
  assert.equal(scope.rop2CollSaveStep, 1);
  assert.equal(scope.rop2CollSaveJustSaved, true);
  assert.equal(scope.saved, 1);
  fn.rop2SaveTouchFrameHead();
  assert.equal(keyLatch.touch, null, 'QuikSave_checkTouchPoint consumes the parked point');
  assert.equal(scope.rop2CollSaveStep, 0, 'QuikSave_KeyPressed acks the completed popup');
  const closed = JSON.parse(scope.canvas.dataset.rop2WorldSave);
  assert.equal(closed.id, -1, 'MenuFrame_closePopupList clears the message id to -1');
  assert.equal(closed.bank, 't/T_SYS');
  assert.equal(closed.text, '', 'Text_getText(-1,-1) resolves the invalid 0x464c word, not t/T_SYS19');
  assert.equal(closed.nativeBlank, true, 'the closed wrapper keeps the native invalid-bank draw state');
  assert.notEqual(closed.text, '\uBD09', 'the valid-syllable stand-in must not come back');
  assert.equal(scope.returned, 0, 'the wrapper still has its completion frame');
  assert.equal(fn.rop2ConsumeMenuHandoff(), false, 'the op24 loader handoff waits one frame');
  assert.equal(scope.returned, 0);
  assert.equal(fn.rop2ConsumeMenuHandoff(), true, 'the following loader callback returns to the menu');
  assert.equal(scope.returned, 1);
});

test('S17-R3-04 the closed wrapper paints the banner and zero glyph pixels', () => {
  const { scope, fn, keyLatch } = makeSaveEnv();
  scope.rop2.session.effects.push({ type: 'quicksavePrompt', mapId: 120 }, { type: 'mapLoad', loadWhat: 5, mapId: 0 });
  fn.rop2ConsumeMenuHandoff();
  fn.rop2CollectionSaveAdvance();
  rop2SetTouchPoint(keyLatch, 120, 200);
  fn.rop2EventTouchFrameHead();
  fn.rop2CollectionSaveAdvance();
  fn.rop2SaveTouchFrameHead();
  const closed = JSON.parse(scope.canvas.dataset.rop2WorldSave);
  assert.equal(closed.nativeBlank, true);

  const { ctx, glyphPixels, fills } = makePixelCtx();
  const assets = makeFontAssets();
  const painted = paintRoP2WorldSavePopup(ctx, { text: closed.text, id: closed.id, blankText: true }, assets, 240, 400);
  assert.equal(painted.skipped, null);
  assert.equal(painted.textWidth, 0);
  assert.deepEqual(painted.audit.audit, [{ kind: 'popup-frame', x: 0, y: 177, w: 240, h: 40 }],
    'QuikSave_Render 0x46618-0x46648 paints the CY-23 / 40-row banner frame');
  assert.equal(glyphPixels.length, 0,
    'the native invalid HIT read selects the all-zero component cell: no glyph pixels');

  // Control: the old U+BD09 stand-in really would paint through this same
  // renderer (CP949 ba c0 -> HIT 971 -> j 0xa5b7 -> 37 pixels), so the zero
  // above is the native invalid-bank result, not a dead painter.
  const control = makePixelCtx();
  paintRoP2WorldSavePopup(control.ctx, { text: '\uBD09', id: -1 }, assets, 240, 400);
  assert.equal(control.glyphPixels.length, 37);
  assert.ok(fills.length > 0, 'the frame bands are painted over the room');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s17-r3-terminal-lifecycle.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s17-r3-terminal-lifecycle", async () => {
/** S17 round 3 — terminal hide/show clock retention.
 *
 * Native (libroomofprey2.arm32, re-derived from the APK):
 *  - EventMgr_OnMsgEvent @0x39b9c installs MainFrame_GameHideNotifySM
 *    @0x5c01c for the event/gameover/credits owners. That callback only
 *    tail-calls SM_StopSound @0x714f4 (@0x5c038) and never calls
 *    GameFrame_PlaytimePause @0x42f98 or GameFrame_TimerPause @0x430c0.
 *  - MainFrame_GameShowNotifySM @0x5bfe8 only tail-calls SM_PlayBg(1)
 *    @0x71618 (@0x5c008), so the clock anchors survive any number of
 *    hide/show notifications.
 *  - GameFrame_PlaytimePause @0x42fd4..0x42ff8 folds (now - anchor) into
 *    _lPlayTime; GameFrame_getCurRemainTime @0x4308c..0x430b8 subtracts the
 *    current time from the chapter timer anchor. Both clocks therefore keep
 *    ALL wall time across a terminal hide/show, even when a second hide
 *    arrives before any resumed frame ran.
 *
 * Port: src/app.js rop2OnAppHide/rop2OnAppShow (the real production
 * closures, extracted from src/app.js and executed in a VM sandbox over a
 * real RoP2GameSession parked on the terminal wait). The S02 landing already
 * re-anchors the terminal clocks at showAt, so this pins the rule and the
 * repeated-notification edge the round-3 review named.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');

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
  for (const name of names) if (!found.has(name)) throw new Error(`missing ${name} in src/app.js`);
  return found;
}

function makeLifecycleHarness({ wait, gameoverPaused = false } = {}) {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = wait;
  session.pendingRequest = wait === 'credits'
    ? { type: 'credits' }
    : { type: 'gameover', id: 11 };
  session.game.playTimeMs = 0;
  session.game.timer2.loaded = true;
  session.game.timer2.limitMs = 600000;
  session.game.timer2.elapsedMs = 0;
  session.game.timer2.paused = false;
  assert.equal(session.snapshot().wait, wait);

  let now = 1000;
  const canvas = { width: 240, height: 400, dataset: {} };
  const rop2 = {
    session,
    content: null,
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 1000,
    collSaveBusy: false,
    collSavePopup: null,
    frameSampleAt: 0,
    selectClockSampleAt: 0,
    chapterClockSampleAt: 0,
  };
  const sandbox = {
    Date: { now: () => now },
    Math,
    Number,
    String,
    JSON,
    Promise,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2VmFn: (name) => session[name],
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2ResumeInputFrameDone: () => {},
    rop2FrameBusy: false,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 1000,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    rop2Menu: { isOpen: () => false, networkHide: () => {} },
    rop2Qm: { open: false },
    rop2OptOverlay: null,
    rop2Host: {
      audio: { suspend: () => {}, resume: () => {} },
      title: { hideNotify: () => {}, networkHide: () => {}, showNotify: () => {} },
      gameover: { status: () => ({ playtimePaused: gameoverPaused }) },
    },
    rop2HostBoundary: { flush: () => {} },
    setRoP2FrameSliceMs: () => {},
    rop2AccrueInheritedMenuPlaytime: () => {},
    rop2MenuInheritsPlaytime: () => false,
  };
  const decls = extractDeclarations(appSrc, ['rop2OnAppHide', 'rop2OnAppShow', 'rop2FrameOwnerOnce', 'rop2ResumeInputFrameDone']);
  vm.createContext(sandbox);
  vm.runInContext([...decls.values()].join('\n\n'), sandbox);
  return {
    session,
    rop2,
    sandbox,
    setNow: (ms) => { now = ms; },
    show: async (ms) => {
      now = ms;
      sandbox.rop2OnAppShow();
      await sandbox.rop2FrameOwnerOnce(ms);
    },
  };
}

test('S17-R3-01 terminal hide banks the visible tail and show charges only the hidden gap', async () => {
  for (const wait of ['credits', 'gameover']) {
    const h = makeLifecycleHarness({ wait });
    h.setNow(1040);
    h.sandbox.rop2OnAppHide();
    assert.equal(h.session.game.playTimeMs, 40,
      `${wait}: hide banks the 40 ms visible tail (EventMgr_OnMsgEvent installs the sound-only hide callback)`);
    assert.equal(h.session.game.timer2.elapsedMs, 40,
      `${wait}: hide banks the 40 ms chapter tail`);
    await h.show(2040);
    assert.equal(h.session.game.playTimeMs, 1040, `${wait}: show charges only the 1000 ms hidden gap`);
    assert.equal(h.session.game.timer2.elapsedMs, 1040, `${wait}: chapter charges only the hidden gap`);
  }
});

test('S17-R3-01 repeated terminal hide/show without an intervening callback retains the whole interval', async () => {
  for (const wait of ['credits', 'gameover']) {
    const h = makeLifecycleHarness({ wait });
    h.setNow(1040);
    h.sandbox.rop2OnAppHide();
    await h.show(2040);
    // The next hide arrives BEFORE any resumed terminal callback: the show
    // re-anchor must still carry the 2040..2045 visible span.
    h.setNow(2045);
    h.sandbox.rop2OnAppHide();
    assert.equal(h.session.game.playTimeMs, 1045, `${wait}: second hide banks the 2040..2045 tail`);
    assert.equal(h.session.game.timer2.elapsedMs, 1045, `${wait}: chapter banks the 2040..2045 tail`);
    await h.show(3045);
    assert.equal(h.session.game.playTimeMs, 2045, `${wait}: second show adds only the 1000 ms hidden gap`);
    assert.equal(h.session.game.timer2.elapsedMs, 2045);

    // A third notification pair keeps the same rule.
    h.setNow(3050);
    h.sandbox.rop2OnAppHide();
    assert.equal(h.session.game.playTimeMs, 2050);
    assert.equal(h.session.game.timer2.elapsedMs, 2050);
    await h.show(4050);
    assert.equal(h.session.game.playTimeMs, 3050);
    assert.equal(h.session.game.timer2.elapsedMs, 3050);
  }
});

test('S17-R3-01 gameover modal playtime pause leaves playtime frozen while the chapter runs', async () => {
  const h = makeLifecycleHarness({ wait: 'gameover', gameoverPaused: true });
  h.setNow(1040);
  h.sandbox.rop2OnAppHide();
  assert.equal(h.session.game.playTimeMs, 0, 'GameFrame_PlaytimePause(1) keeps the modal playtime frozen on hide');
  assert.equal(h.session.game.timer2.elapsedMs, 40, 'the chapter never pauses on the game-over path');
  await h.show(2040);
  assert.equal(h.session.game.playTimeMs, 0, 'the modal resume gap is not charged to playtime');
  assert.equal(h.session.game.timer2.elapsedMs, 1040, 'the chapter charges the hidden gap');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s17-r3-terminal-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s17-r3-terminal-touch", async () => {
/** S17 round 3 — retired terminal input ownership (touch).
 *
 * Native (libroomofprey2.arm32, re-derived from the APK):
 *  - EventMgr_freeStaff @0x3b844 clears staff-active at the END of the
 *    threshold drawStaff (0x3ba64) but leaves the EventMgr element installed
 *    (EventMgr_OnMsgEvent @0x39b9c owns the callbacks for the whole event).
 *  - GameFrame_freeGameOver @0x43710 writes GO-active=0xff at 0x43734 in the
 *    state-4 black draw. Only ids 3..9 take the rewind arm @0x43764..0x43788:
 *    LoadFrame_setLoadWhat @0x5b598 -> LoadFrame_SetElementFunc @0x5b53c
 *    installs MainFrame_Null for PointPress (0x5b568-0x5b578). Every other
 *    id keeps EventMgr.
 *  - EventMgr_Render @0x3fcb8..0x3fcc4 tests MainFrame_isTouchState @0x5bf60
 *    and calls EventMgr_checkTouchPoint @0x39b04 on the next callback. In the
 *    lower-right softkey zone MainFrame_checkPointSoftKey @0x5bb2c calls
 *    0x5bb80: EventMgr_KeyPressed(0x23), the same '#' arm that stores
 *    skip=1 at 0x3d398. Elsewhere it posts OK (-5 @0x39b74).
 *  - EventMgr_setTouchPoint is MainFrame_setTouchPoint @0x5be18: a press is
 *    only stored; the next EventMgr_Render consumes it, so the tap taken
 *    after the final terminal paint must not advance the VM by itself.
 *
 * Port: the real host route (routeRoP2LogicalTap), the real EventMgr frame
 * head (rop2EventTouchFrameHead -> rop2EventTouchFrame -> rop2MovieSkipArm)
 * and the real credits/gameover adapters, extracted from src/app.js.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const contentJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'sprites.json'), 'utf8'));

function makeCtx2d() {
  return {
    globalAlpha: 1,
    fillStyle: '',
    canvas: { width: 240, height: 400 },
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }),
    putImageData() {},
  };
}

const noopFont = { font: { drawGlyph: () => 0 }, layout: layoutRoP2Text, drawPage: () => 0 };

function spritePayload(name) {
  const entry = spritesJson.sprites.find((s) => s.name === name);
  assert.ok(entry?.payloadHex, `sprites.json payload ${name}`);
  return Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
}

function childSizes(name) {
  const rec = manifestJson.records.find((r) => r.name === name);
  assert.ok(rec, `manifest record ${name}`);
  return rec.imageIds.map((id) => {
    const img = manifestJson.images.find((i) => i.id === id);
    return { width: img.width, height: img.height };
  });
}

const gameoverAssets = {
  banks: { GOV: [{ width: 122, height: 162 }] },
  sprites: { GA_OV: parseSpriteRecord(spritePayload('s/SPR_GA_OV'), 's/SPR_GA_OV') },
  spriteImages: {
    GA_OV: childSizes('i/IMG_GA_OV').map((s) => ({ ...s, px: new Uint8ClampedArray(s.width * s.height * 4) })),
  },
  font: noopFont,
};

/** The shipped credits trigger: SCR_M_120 function1 = op53(1) op26 op10(40)
 *  op41(37,1) op70(12) op24. op26 parks the session on the staff roll; the
 *  following op10(40) is the delay the retired SKIP tap must cut. */
function shippedCreditsSession() {
  const scene = mapsJson.scenes.find((s) => s.id === 120);
  assert.ok(scene, 'scene 120 exists');
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = 120;
  session.map = scene;
  session.funcQueue.push({ id: 1, pc: 0, instructions: session.decodeFunction(scene, 1) });
  session.pump();
  assert.equal(session.wait, 'credits');
  const next = session.funcQueue[0].instructions[session.funcQueue[0].pc];
  assert.equal(next.opcode, 10, 'the next command is op10');
  assert.equal(next.operands[0], 40, 'the following script delay is 40 frames');
  return session;
}

function syntheticGameoverSession(id) {
  const instructions = [
    { opcode: 15, operands: Uint8Array.from([id]), offset: 0 },
    { opcode: 24, operands: new Uint8Array(), offset: 2 },
  ];
  const session = new RoP2GameSession({
    maps: [{
      id: 0,
      imageId: 0,
      functions: { count: 1, chunks: [{ id: 0, instructions }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
      sprites: [],
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(0);
  session.funcQueue = [{ id: 0, pc: 0, instructions }];
  session.pump();
  assert.equal(session.wait, 'gameover');
  assert.equal(session.pendingRequest.id, id);
  return session;
}

function makeHost({ session, credits = null, gameover = null }) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const latch = createRoP2KeyLatch();
  const rop2 = {
    session,
    content: contentJson,
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    lastSliceMs: 50,
    collSaveBusy: false,
    collSavePopup: null,
    frameSampleAt: 0,
    advanceRoomTick: () => false,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    tickGameFrameSitu: () => {},
  };
  const rop2Host = {
    title: { tick() {}, hideNotify() {}, showNotify() {}, networkHide() {}, status: () => ({ mounted: false }) },
    select: { tick() {}, handlePointer: () => null },
    acquisition: { tick() {}, handlePointer: () => null },
    gameover: gameover ?? {
      status: () => ({ mounted: false, inputRetired: false }),
      stepFrame() {}, paint() {}, handlePointer: () => null, handleKey: () => null,
    },
    credits: credits ?? {
      status: () => ({ mounted: false, inputRetired: false }),
      stepFrame() {}, paint() {}, handlePointer: () => null, handleKey: () => null,
    },
    audio: { noteGesture() {}, handle() {}, suspend() {}, resume() {} },
    saves: { flushCollectionSave: () => true },
  };
  const rop2Hud = {
    eventZones: {
      left: { x0: 0, x1: 40, y0: 383, y1: 398 },
      right: { x0: 198, x1: 238, y0: 383, y1: 398 },
    },
  };
  const factory = buildHostHarness();
  const host = factory(
    rop2, canvas, latch, rop2Host, rop2Hud,
    { isOpen: () => false }, { open: false }, 0, rop2SkyIgnoresHash, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent,
  );
  return { host, latch, canvas, rop2, rop2Host };
}

function makeCredits(session) {
  const adapter = createRoP2CreditsAdapter({
    ctx: makeCtx2d(),
    gameTickMs: 50,
    content: () => contentJson,
    assets: () => ({ font: noopFont }),
    session: {
      creditsPlayFrame: (ms) => session.accruePlayTime(ms),
      creditsChapterFrame: (ms) => session.accrueChapterTime(ms),
      creditsFinished: () => session.resolveCredits(),
    },
  });
  assert.equal(adapter.mount(), true);
  return adapter;
}

function driveCreditsToRetired(adapter) {
  let slices = 0;
  while (adapter.status().inputRetired !== true && slices < 800) {
    adapter.stepFrame(50);
    adapter.paint();
    slices += 1;
  }
  assert.equal(adapter.status().inputRetired, true);
  assert.equal(adapter.status().frame, 681);
}

function makeGameover(session, id) {
  const adapter = createRoP2GameOverAdapter({
    ctx: makeCtx2d(),
    gameTickMs: 50,
    gameplayCadence: () => 50,
    content: () => contentJson,
    assets: () => gameoverAssets,
    session: {
      gameoverId: () => (session.wait === 'gameover' ? session.pendingRequest?.id ?? id : null),
      gameoverFlushEndings: () => true,
      gameoverPlayFrame: (ms) => session.accruePlayTime(ms),
      gameoverChapterFrame: (ms) => session.accrueChapterTime(ms),
      gameoverResolve: () => session.resolveGameOver(),
      gameoverFinish: () => {},
    },
  });
  assert.equal(adapter.mount({ endingId: id }), true);
  for (let i = 1; i <= 59; i += 1) {
    adapter.stepFrame(50, i & 1);
    adapter.paint();
  }
  assert.equal(adapter.dismiss(), true);
  adapter.stepFrame(50, 0);
  assert.equal(adapter.status().inputRetired, false, 'state 4 owns input until its black draw runs');
  adapter.paint();
  assert.equal(adapter.status().inputRetired, true, 'freeGameOver ran at the end of the state-4 black draw');
  return adapter;
}

test('S17-R3-02 a retired credits SKIP tap parks in the EventMgr latch and cuts the following delay', async () => {
  const session = shippedCreditsSession();
  const credits = makeCredits(session);
  driveCreditsToRetired(credits);
  const { host, latch, canvas } = makeHost({ session, credits });
  const pcAtTap = session.funcQueue[0].pc;

  await host.routeRoP2LogicalTap(220, 390);
  assert.deepEqual(latch.touch, { x: 220, y: 390 },
    'MainFrame_setTouchPoint @0x5be18 stores the finishing-frame point');
  assert.equal(canvas.dataset.rop2SoftkeyTap, '220,390:credits:touch-pending');
  assert.equal(session.wait, 'credits', 'the tap never advances the VM at press time');
  assert.equal(session.skipping, false, 'the skip arm belongs to the next scheduled EventMgr callback');
  assert.equal(session.funcQueue[0].pc, pcAtTap, 'the op10(40) delay word is untouched at press time');

  // Next scheduled callback: EventMgr_Render @0x3fcb8 consumes the stored
  // point before tickEvent, so MainFrame_checkPointSoftKey @0x5bb80 posts
  // '#' (EventMgr_KeyPressed 0x23) and the delay is cleared in this frame.
  host.rop2EventTouchFrameHead();
  assert.equal(latch.touch, null, 'EventMgr_checkTouchPoint consumed the point');
  assert.equal(session.skipping, true, 'the lower-right softkey zone posts # like the phone key');
  assert.equal(session.wait, 'credits', 'consuming the point still does not step the terminal');

  host.rop2GameSlice();
  assert.equal(session.wait, 'yield', 'the op10(40) delay was cut and the script reached op41\'s yield');
  assert.equal(session.funcQueue[0].pc, 5);
  assert.equal(session.delayTicks, 0);
  assert.equal(session.skipping, false, 'the resumed script cleared skip at its own opcode');
});

test('S17-R3-02 the tap path ends exactly where the keyboard # path ends', async () => {
  const run = async (via) => {
    const session = shippedCreditsSession();
    const credits = makeCredits(session);
    driveCreditsToRetired(credits);
    const { host, latch } = makeHost({ session, credits });
    if (via === 'keyboard') {
      host.onKeydown({ key: '#', target: null, preventDefault() {}, stopPropagation() {} });
      assert.equal(session.skipping, true, 'the keyboard # stores skip=1 immediately');
    } else {
      await host.routeRoP2LogicalTap(220, 390);
      host.rop2EventTouchFrameHead();
      assert.equal(session.skipping, true, 'the lower-right tap reaches the same EventMgr key arm');
    }
    assert.equal(latch.touch ?? null, null);
    host.rop2GameSlice();
    return {
      wait: session.wait,
      pc: session.funcQueue[0]?.pc ?? null,
      delayTicks: session.delayTicks,
      skipping: session.skipping,
    };
  };
  const keyboard = await run('keyboard');
  const touch = await run('touch');
  assert.deepEqual(touch, keyboard, 'a finishing-frame SKIP tap is indistinguishable from the phone # key');
  assert.deepEqual(touch, { wait: 'yield', pc: 5, delayTicks: 0, skipping: false });
});

test('S17-R3-02 an ordinary gameover black/free frame parks the tap for EventMgr and arms skip', async () => {
  const session = syntheticGameoverSession(11);
  const gameover = makeGameover(session, 11);
  const { host, latch, canvas } = makeHost({ session, gameover });

  await host.routeRoP2LogicalTap(220, 390);
  assert.deepEqual(latch.touch, { x: 220, y: 390 },
    'freeGameOver @0x43710 keeps EventMgr: the point is stored, not handed to the freed adapter');
  assert.equal(canvas.dataset.rop2SoftkeyTap, '220,390:gameover:touch-pending');
  assert.equal(session.wait, 'gameover', 'the press does not resolve the terminal');
  assert.equal(session.skipping, false);

  host.rop2EventTouchFrameHead();
  assert.equal(latch.touch, null);
  assert.equal(session.skipping, true, 'EventMgr_KeyPressed(0x23) stores skip=1');
  host.rop2GameSlice();
  assert.equal(session.wait, 'yield', 'the staged teardown resumed the script tail (op24 yields)');
});

test('S17-R3-02 gameover ids 3..9 keep the LoadFrame null point', async () => {
  for (const id of [3, 7, 9]) {
    const session = syntheticGameoverSession(id);
    const gameover = makeGameover(session, id);
    const { host, latch, canvas } = makeHost({ session, gameover });
    await host.routeRoP2LogicalTap(220, 390);
    assert.equal(canvas.dataset.rop2SoftkeyTap, '220,390:gameover:null-input',
      `id ${id}: freeGameOver's rewind arm installs MainFrame_Null, so the tap is dropped`);
    assert.equal(latch.touch ?? null, null, `id ${id}: no EventMgr latch`);
    assert.equal(session.skipping, false);
    host.rop2EventTouchFrameHead();
    assert.equal(session.skipping, false, `id ${id}: no # reaches EventMgr`);
  }
});

/** SCR_M_16 function20 byte63 carries op15(3), the shipped rewind ending
 *  that GameFrame_freeGameOver sends through LoadFrame_setLoadWhat(4). */
function shippedEnding3Session() {
  const scene = mapsJson.scenes.find((s) => s.id === 16);
  assert.ok(scene, 'scene 16 exists');
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = 16;
  session.map = scene;
  const instructions = session.decodeFunction(scene, 20);
  const pc = instructions.findIndex((x) => x.opcode === 15 && x.operands[0] === 3);
  assert.ok(pc >= 0, 'SCR_M_16 function20 contains op15(3)');
  session.funcQueue.push({ id: 20, pc, instructions });
  session.pump();
  assert.equal(session.wait, 'gameover');
  assert.equal(session.pendingRequest.id, 3);
  return session;
}

test('S17-R3-02 gameover ids 3..9 keep the LoadFrame null key for #', () => {
  const cases = [[3, shippedEnding3Session()], [7, syntheticGameoverSession(7)], [9, syntheticGameoverSession(9)]];
  for (const [id, session] of cases) {
    const gameover = makeGameover(session, id);
    const { host } = makeHost({ session, gameover });
    host.onKeydown({ key: '#', target: null, preventDefault() {}, stopPropagation() {} });
    assert.equal(session.skipping, false,
      `id ${id}: LoadFrame_SetElementFunc @0x5b53c -> MainFrame_NullKey @0x5b888 leaves skip clear`);
    assert.equal(session.wait, 'gameover', `id ${id}: # does not resolve the terminal`);
    host.rop2EventTouchFrameHead();
    assert.equal(session.skipping, false, `id ${id}: no # reaches EventMgr on the next frame head`);
  }
});

test('S17-R3-02 an ordinary retired gameover keeps the EventMgr # arm', () => {
  const session = syntheticGameoverSession(11);
  const gameover = makeGameover(session, 11);
  const { host } = makeHost({ session, gameover });
  host.onKeydown({ key: '#', target: null, preventDefault() {}, stopPropagation() {} });
  assert.equal(session.skipping, true,
    'freeGameOver ids outside 3..9 keep EventMgr_KeyPressed and store skip=1 at 0x3d398');
});

test('S17-R3-02 a live credits frame still goes to the roll adapter', async () => {
  const session = shippedCreditsSession();
  const credits = makeCredits(session);
  for (let i = 0; i < 20; i += 1) { credits.stepFrame(50); credits.paint(); }
  assert.equal(credits.status().inputRetired, false);
  const { host, latch, canvas } = makeHost({ session, credits });
  await host.routeRoP2LogicalTap(220, 390);
  assert.equal(canvas.dataset.rop2SoftkeyTap, '220,390:credits:impulse',
    'before the threshold draw the staff roll owns the tap (keyStaff 0x395e8 impulse)');
  assert.equal(latch.touch ?? null, null, 'the roll adapter never parks the point');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s17-r4-01-gameover-ending-save-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s17-r4-01-gameover-ending-save-clock", async () => {
/**
 * S17-R4-01: Game-over and ending collection saves omit the call-time playtime remainder.
 *
 * Native references:
 * - GameFrame_drawGameOver @0x437c8:
 *   Last fade draw (0x43b50) precedes state transition to 3 and QuikSave_OnMsgOpen(1) @0x43c48.
 * - QuikSave_OnMsgOpen(1) @0x45b08:
 *   Calls GameFrame_PlaytimePause(1) @0x45b48; samples MC_knlCurrentTime @0x42fd4
 *   and banks _lPlayTime + now - anchor @0x42fe8..0x42ff8. SaveEndSwitch @0x415e0
 *   serializes that folded word.
 * - EventMgr_setSwitch @0x3a840:
 *   Opcode 70 arm at 0x3a964..0x3a97c calls QuikSave_OnMsgOpen(1), which samples
 *   PlaytimePause(1) at the call time.
 */



test('S17-R4-01 opcode 70 ending save: folds intra-frame playtime remainder before capturing _op70Clock', () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  // Playtime running, frame-head at 450 ms
  session.game.playTimeMs = 450;
  session._frameHeadAt = 450;
  session._lastCallClockAnchors.playtimeAt = 450;
  session.playTimePaused = false;

  // Wall clock at opcode 70 execution is 457 ms (7 ms into the frame)
  session.setWallClockNow(() => 457);

  // Execute opcode 70 with endingId 25
  session.execute({ id: 0 }, { opcode: 70, operands: [25], offset: 0 });

  assert.equal(
    session.game.playTimeMs,
    457,
    'opcode 70 folds the 7ms intra-frame tail into playTimeMs (450 + 7 = 457)',
  );
  assert.equal(
    session.game._op70Clock?.playTimeMs,
    457,
    '_op70Clock captures the folded 457ms playtime snapshot',
  );
});

test('S17-R4-01 gameover adapter: modal-open samples call-time playtime and folds within-frame remainder', () => {
  let playTimeMs = 0;
  let savedPlayTime = null;
  const seams = {
    gameoverId: () => 0,
    gameoverPlayFrame: (ms) => { playTimeMs += ms; return playTimeMs; },
    gameoverChapterFrame: () => {},
    gameoverFlushEndings: () => {
      savedPlayTime = playTimeMs;
      return true;
    },
  };

  let clockTime = 0;
  let modalSampled = false;
  const now = () => {
    // When frame 57 reaches modal-open after draw, wall time has advanced 7ms to 2857ms
    if (clockTime === 2850 && modalSampled) return 2857;
    return clockTime;
  };

  const adapter = createRoP2GameOverAdapter({
    session: seams,
    tickMs: 50,
    now: () => {
      if (clockTime === 2850) {
        // First read at frame head is 2850; subsequent read at modal-open is 2857
        if (modalSampled) return 2857;
        modalSampled = true;
        return 2850;
      }
      return clockTime;
    },
  });

  adapter.mount({ endingId: 0 });

  // Advance 56 frames of 50ms (0 to 2800ms)
  for (let f = 0; f < 56; f += 1) {
    clockTime = f * 50;
    adapter.stepFrame(50);
  }
  assert.equal(playTimeMs, 2800, '56 frames charged 2800ms playtime');

  // Frame 57: frame head at 2850ms, modal-open transition occurs after 7ms fade draw (2857ms)
  clockTime = 2850;
  adapter.stepFrame(50);

  // Modal frames step until ending-bank-persist (persistsEndingBankAtModalFrame = 2)
  clockTime = 2900;
  adapter.stepFrame(50); // modalFrame 1
  clockTime = 2950;
  adapter.stepFrame(50); // modalFrame 2 -> ending-bank-persist -> gameoverFlushEndings

  assert.equal(
    savedPlayTime,
    2857,
    'saved playtime includes the 7ms fade draw remainder (2850 + 7 = 2857)',
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s17-r4-03-ok-edge-pause-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s17-r4-03-ok-edge-pause-clock", async () => {
      const extractFunction = __imp_0_extractFunction;
/**
 * S17-R4-03: Chapter-timer pauses discard the time between the frame sample
 * and the pause call.
 *
 * Native references:
 * - GameFrame_TimerPause @0x430c0 (GameFrame.c):
 *   Guards positive limit and pause state (0x430cc..0x430ec).
 *   On pause (1): loads saved elapsed at 0x43100, calls MC_knlCurrentTime at
 *   0x43104, calculates elapsed + now - anchor at 0x4310c..0x43118, and stores
 *   at 0x4311c.
 *   On resume (0): stamps fresh anchor at 0x430f4..0x430f8.
 * - Cursor_doingOkKey @0x30dd4 (Cursor.c):
 *   Hotspot completion calls TimerPause(1) at 0x30e10 before EventMgr_OnEventMsgOkKey.
 *   Eligible edge completion calls TimerPause(1) at 0x30e7c before moveEdge.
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

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    const type = buf.readUInt32LE(off);
    if (type !== 1) continue;
    const pVaddr = buf.readUInt32LE(off + 0x08);
    const pMemsz = buf.readUInt32LE(off + 0x14);
    const pOffset = buf.readUInt32LE(off + 0x04);
    if (va >= pVaddr && va < pVaddr + pMemsz) {
      return pOffset + (va - pVaddr);
    }
  }
  return null;
}

test('S17-R4-03 native instructions: GameFrame_TimerPause @0x430c0 banks elapsed + now - anchor', () => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return;
  const buf = fs.readFileSync(elfPath);

  const tpOff = vaOff(buf, 0x43100);
  assert.notEqual(tpOff, null);
  const timerPauseBytes = buf.subarray(tpOff, tpOff + 0x20);
  // 0x4310c: subs r2, r6, r2
  // 0x43114: adds r2, r2, r0
  assert.equal(timerPauseBytes.readUInt32LE(0x0c), 0xe0562002, 'subs r2, r6, r2');
  assert.equal(timerPauseBytes.readUInt32LE(0x14), 0xe0922000, 'adds r2, r2, r0');
});

test('S17-R4-03 host production route: hotspot OK completion folds intra-frame wall tail into elapsedMs without synthetic clock', async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = 0;
  session.camFx = null;
  session.game.timer2.loaded = true;
  session.game.timer2.limitMs = 900000;
  session.game.timer2.elapsedMs = 450;
  session.game.timer2.paused = false;
  session._lastCallClockAnchors.chapterAt = 100450;

  // Frame head at 100450 ms; OK completion at 100457 ms (7 ms into the frame)
  const currentWall = 100457;
  const mockDate = { now: () => currentWall };
  const host = {
    session,
    gameplayResumeAt: 0,
    chapterClockSampleAt: 100450,
    lastClockSampleAt: 100450,
    menuLoading: false,
    roomCursorVisual: () => null,
  };
  const canvas = { dataset: {} };

  const pending = {
    okSeq: 1,
    mapId: 0,
    block: null,
    type: 'hotspot',
    trigger: ROP2_PACK.triggers.ok,
    eventId: 10,
  };

  const scope = {
    rop2WorldOkPending: pending,
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
    rop2: host,
    canvas,
    rop2DrainWorldDispatch: async () => {},
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
    String,
  };

  const fnSrc = extractFunction(APP_SRC, 'rop2RunWorldOkDone');
  const runDone = new Function(...Object.keys(scope), `${fnSrc}; return rop2RunWorldOkDone;`)(...Object.values(scope));

  // Run the production host completion path (no synthetic setWallClockNow)
  runDone();
  await new Promise((resolve) => { setTimeout(resolve, 20); });

  assert.equal(session.game.timer2.paused, true, 'hotspot OK completion pauses the chapter timer');
  assert.equal(
    session.game.timer2.elapsedMs,
    457,
    'host completion folds intra-frame 7ms tail into elapsedMs (450 + 7 = 457)',
  );
});

test('S17-R4-03 host production route: moveEdge completion folds intra-frame wall tail into elapsedMs without synthetic clock', async () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = 0;
  session.camFx = null;
  session.game.timer2.loaded = true;
  session.game.timer2.limitMs = 900000;
  session.game.timer2.elapsedMs = 450;
  session.game.timer2.paused = false;
  session._lastCallClockAnchors.chapterAt = 100450;
  session.game.edgeMap = [1, 2, 3, 4];

  // Frame head at 100450 ms; edge completion at 100457 ms (7 ms into the frame)
  const currentWall = 100457;
  const mockDate = { now: () => currentWall };
  const host = {
    session,
    gameplayResumeAt: 0,
    chapterClockSampleAt: 100450,
    lastClockSampleAt: 100450,
    menuLoading: false,
    roomCursorVisual: () => null,
  };
  const canvas = { dataset: {} };

  const pending = {
    okSeq: 2,
    mapId: 0,
    block: null,
    type: 'edge',
    edge: 1,
  };

  const scope = {
    rop2WorldOkPending: pending,
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
    rop2: host,
    canvas,
    rop2DrainWorldDispatch: async () => {},
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
    String,
  };

  const fnSrc = extractFunction(APP_SRC, 'rop2RunWorldOkDone');
  const runDone = new Function(...Object.keys(scope), `${fnSrc}; return rop2RunWorldOkDone;`)(...Object.values(scope));

  // Run the production host completion path (no synthetic setWallClockNow)
  runDone();
  await new Promise((resolve) => { setTimeout(resolve, 20); });

  assert.equal(session.game.timer2.paused, true, 'moveEdge completion pauses the chapter timer');
  assert.equal(
    session.game.timer2.elapsedMs,
    457,
    'host completion folds intra-frame 7ms tail into elapsedMs (450 + 7 = 457)',
  );
});

test('S17-R4-03 host production route: hotspot OK completion banks a signed backward wall delta (original bug)', async () => {
  // ORIGINAL-BUG P2-S17-R4-03: GameFrame_TimerPause @0x4310c-@0x4311c banks
  // elapsed + now - anchor with signed subs/adds and no clamp, and
  // MIDASKernelManager::currentTime @0x80a14 is ftime-based (@0x80a20), so a
  // 7 ms backward wall-clock correction at the OK completion (anchor
  // 100450, now 100443) reduces elapsed 450 -> 443. Cursor_doingOkKey
  // hotspot completion calls that TimerPause(1) at @0x30e10.
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = 0;
  session.camFx = null;
  session.game.timer2.loaded = true;
  session.game.timer2.limitMs = 900000;
  session.game.timer2.elapsedMs = 450;
  session.game.timer2.paused = false;
  session._lastCallClockAnchors.chapterAt = 100450;

  const mockDate = { now: () => 100443 };
  const host = {
    session,
    gameplayResumeAt: 0,
    chapterClockSampleAt: 100450,
    lastClockSampleAt: 100450,
    menuLoading: false,
    roomCursorVisual: () => null,
  };
  const canvas = { dataset: {} };
  const pending = {
    okSeq: 3,
    mapId: 0,
    block: null,
    type: 'hotspot',
    trigger: ROP2_PACK.triggers.ok,
    eventId: 10,
  };
  const scope = {
    rop2WorldOkPending: pending,
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
    rop2: host,
    canvas,
    rop2DrainWorldDispatch: async () => {},
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
    String,
  };

  const fnSrc = extractFunction(APP_SRC, 'rop2RunWorldOkDone');
  const runDone = new Function(...Object.keys(scope), `${fnSrc}; return rop2RunWorldOkDone;`)(...Object.values(scope));
  runDone();
  await new Promise((resolve) => { setTimeout(resolve, 20); });

  assert.equal(session.game.timer2.paused, true, 'hotspot OK completion pauses the chapter timer');
  assert.equal(
    session.game.timer2.elapsedMs,
    443,
    'signed rollback delta is banked (450 + 100443 - 100450 = 443), not clamped to zero',
  );
});

test('S17-R4-03 host production route: hotspot OK completion keeps a negative elapsed when rollback crosses zero (original bug)', async () => {
  // ORIGINAL-BUG P2-S17-R4-03: GameFrame_TimerPause @0x4310c-@0x4311c banks
  // elapsed + now - anchor with signed subs/sbc/adds/adc and strd, with no
  // lower bound, so a 500 ms backward wall-clock correction at the OK
  // completion (anchor 100450, now 99950) stores 450 - 500 = -50.
  // Cursor_doingOkKey hotspot completion calls that TimerPause(1) at @0x30e10.
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = 0;
  session.camFx = null;
  session.game.timer2.loaded = true;
  session.game.timer2.limitMs = 900000;
  session.game.timer2.elapsedMs = 450;
  session.game.timer2.paused = false;
  session._lastCallClockAnchors.chapterAt = 100450;

  const mockDate = { now: () => 99950 };
  const host = {
    session,
    gameplayResumeAt: 0,
    chapterClockSampleAt: 100450,
    lastClockSampleAt: 100450,
    menuLoading: false,
    roomCursorVisual: () => null,
  };
  const canvas = { dataset: {} };
  const pending = {
    okSeq: 4,
    mapId: 0,
    block: null,
    type: 'hotspot',
    trigger: ROP2_PACK.triggers.ok,
    eventId: 10,
  };
  const scope = {
    rop2WorldOkPending: pending,
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
    rop2: host,
    canvas,
    rop2DrainWorldDispatch: async () => {},
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
    String,
  };

  const fnSrc = extractFunction(APP_SRC, 'rop2RunWorldOkDone');
  const runDone = new Function(...Object.keys(scope), `${fnSrc}; return rop2RunWorldOkDone;`)(...Object.values(scope));
  runDone();
  await new Promise((resolve) => { setTimeout(resolve, 20); });

  assert.equal(session.game.timer2.paused, true, 'hotspot OK completion pauses the chapter timer');
  assert.equal(
    session.game.timer2.elapsedMs,
    -50,
    'signed rollback across zero is stored (450 + 99950 - 100450 = -50), not clamped to zero',
  );
});

test('S17-R4-03 host production route: moveEdge completion keeps a negative elapsed when rollback crosses zero (original bug)', async () => {
  // ORIGINAL-BUG P2-S17-R4-03: same signed TimerPause @0x4310c-@0x4311c
  // accumulator through the edge arm: Cursor_doingOkKey edge completion
  // calls TimerPause(1) at @0x30e7c, so anchor 100450 with now 99950 stores
  // 450 - 500 = -50.
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = 0;
  session.camFx = null;
  session.game.timer2.loaded = true;
  session.game.timer2.limitMs = 900000;
  session.game.timer2.elapsedMs = 450;
  session.game.timer2.paused = false;
  session._lastCallClockAnchors.chapterAt = 100450;
  session.game.edgeMap = [1, 2, 3, 4];

  const mockDate = { now: () => 99950 };
  const host = {
    session,
    gameplayResumeAt: 0,
    chapterClockSampleAt: 100450,
    lastClockSampleAt: 100450,
    menuLoading: false,
    roomCursorVisual: () => null,
  };
  const canvas = { dataset: {} };
  const pending = {
    okSeq: 5,
    mapId: 0,
    block: null,
    type: 'edge',
    edge: 1,
  };
  const scope = {
    rop2WorldOkPending: pending,
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
    rop2: host,
    canvas,
    rop2DrainWorldDispatch: async () => {},
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    Date: mockDate,
    Math,
    Number,
    Boolean,
    String,
  };

  const fnSrc = extractFunction(APP_SRC, 'rop2RunWorldOkDone');
  const runDone = new Function(...Object.keys(scope), `${fnSrc}; return rop2RunWorldOkDone;`)(...Object.values(scope));
  runDone();
  await new Promise((resolve) => { setTimeout(resolve, 20); });

  assert.equal(session.game.timer2.paused, true, 'moveEdge completion pauses the chapter timer');
  assert.equal(
    session.game.timer2.elapsedMs,
    -50,
    'signed rollback across zero is stored (450 + 99950 - 100450 = -50), not clamped to zero',
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
