/** S21-06 — finishing a minigame stages LoadFrame(4) and retains the final
 *  minigame framebuffer until the next callback reloads its room.
 *
 *  Native libroomofprey2.arm32:
 *   - MiniGame_ExitMiniGame @0x67ee8 sets the SUC/FAIL switch, calls
 *     GameFrame_TimerPause(1) @0x430c0 (@0x67f28), copies _curMapNum into
 *     _mapToLoad (@0x67f40-0x67f44), calls LoadFrame_setLoadWhat(4) @0x5b598
 *     (@0x67f34/@0x67f48 -> LoadFrame_Initialize @0x5b45c + LoadFrame_SetElementFunc
 *     @0x5b53c), and tail-calls MiniGame_Finalize @0x67db4 (@0x67f50).
 *   - MiniGame_Render @0x68620 calls MiniGame_Process @0x68604 (@0x68654),
 *     tests [_miniGameInfo] == 0 (@0x68658-0x68660), and returns without
 *     drawing so the last minigame frame remains in _lcdG.
 *   - LoadFrame_SetElementFunc @0x5b53c installs MainFrame_NullKey @0x5b888
 *     and MainFrame_NullPoint; LoadFrame_Render @0x5b5d8 returns without
 *     drawing while _bShowBlack == 0 (loadWhat 4).
 *   - The following timerCB callback runs LoadFrame_Process @0x5b6f8 arm 4
 *     (@0x5b7dc-0x5b7e0 -> GameFrame_changeFreeRes @0x44c60 +
 *     GameFrame_changeLoadRes @0x44c2c) and LoadFrame_Finalize @0x5b6d0
 *     (EventMgr_onMsgMapLoaded @0x3fe50).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { loadRoP2Scenario, backgroundName } from '../src/game/rop2/scenario.js';
import { loadManifest } from '../src/resources/assets.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { getSwitchEvent } from '../src/game/state.js';
import {
  KEY,
  POPUP as ROP2_MG_POPUP,
  SUC_SWITCH as ROP2_MG_SUC_SWITCH,
  FAIL_SWITCH as ROP2_MG_FAIL_SWITCH,
  createMiniGame,
  stepMiniGame,
  disposeMiniGame,
  applyPointer,
  miniKeyProcClearsLatch,
} from '../src/game/rop2/minigames/index.js';
import { describeRoP2MinigameDraw } from '../src/render/rop2/minigame.js';
import {
  createRoP2HostAdapters,
  resolveRoP2InstalledElementOwner,
} from '../src/ui/rop2/host/index.js';
import {
  createRoP2KeyLatch,
  ROP2_NOKEY,
  ROP2_GF_DEFERRED_KEYS,
  rop2SetTouchPoint,
  rop2TakeTouchPoint,
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyProcTail,
  rop2MiniGameKeyPressed,
  rop2MiniGameProcessFrame,
} from '../src/ui/rop2/keylatch.js';
import {
  ROP2_KEY,
  rop2NativeKeyForBrowserKey,
  rop2KeyIntent,
  rop2BrowserKeyIntent,
} from '../src/ui/rop2/keys.js';
import { ROP2_HUD_DESCRIPTOR } from '../src/render/native-hud.js';
import {
  getRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  restoreRoP2DefaultFrameSliceMs,
} from '../src/game/rop2/cadence.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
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

function extractPack2KeydownHandler(src) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const handlers = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown') {
      handlers.push(src.slice(node.arguments[1].start, node.arguments[1].end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  const handler = handlers.find((code) => code.includes('rop2GameFrameKeyPressed'));
  if (!handler) throw new Error('missing pack-2 keydown handler in src/app.js');
  return handler;
}

function drainSessionToIdle(session, maxSteps = 500) {
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < maxSteps) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null);
  assert.equal(session.funcQueue?.length ?? 0, 0);
}

function createMinigameExitHarness(initialSceneId = 5) {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(initialSceneId);

  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const counters = {
    syncScene: 0,
    renderRoom: 0,
    resetWorldNav: 0,
    overlays: 0,
    miniPaint: 0,
    lastFramebufferOwner: 'boot',
  };
  let repaintChain = Promise.resolve();

  const fnNames = [
    'rop2InstalledElementOwner',
    'rop2GameFrameOwnsKeys',
    'rop2PollRoomTimerAfterInput',
    'rop2EventOwnsTouch',
    'rop2EventTouchFrameHead',
    'rop2WorldTouchFrameHead',
    'rop2MiniKeyForEvent',
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'rop2MiniStep',
    'resolveRoP2Minigame',
    'paintRoP2MiniFrame',
    'rop2GameSlice',
    'syncRoP2SurfaceTransitions',
    'rop2PaintFrame',
    'rop2RepaintNow',
    'routeRoP2LogicalTap',
  ];
  const decls = extractDeclarations(appSrc, fnNames);
  const keydownCode = extractPack2KeydownHandler(appSrc);

  const rop2 = {
    session,
    content: { items: [], keywords: [], chars: [], profiles: [], textBanks: {} },
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    syncSceneFromVm: () => {
      counters.syncScene += 1;
    },
    renderRoom: async () => {
      counters.renderRoom += 1;
      counters.lastFramebufferOwner = `room:${session.mapId}:gen${session.loaderGeneration}`;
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

  const scope = {
    Date,
    Math,
    Number,
    String,
    JSON,
    Promise,
    ROP2_NOKEY,
    ROP2_KEY,
    ROP2_GF_DEFERRED_KEYS,
    ROP2_MG_POPUP,
    ROP2_MG_SUC_SWITCH,
    ROP2_MG_FAIL_SWITCH,
    ROP2_DRAW_BACK: {},
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    getSwitchEvent,
    createMiniGame,
    stepMiniGame,
    disposeMiniGame,
    applyPointer,
    miniKeyProcClearsLatch,
    rop2MiniGameProcessFrame,
    describeRoP2MinigameDraw,
    validateRoP2MinigameArt: () => {},
    paintRoP2Minigame: (_ctx, plan) => {
      counters.miniPaint += 1;
      counters.lastFramebufferOwner = `minigame:${plan?.popup ?? 'unknown'}`;
      return { popup: plan?.popup ?? null };
    },
    resolveRoP2InstalledElementOwner,
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    rop2BrowserKeyIntent,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2GameFrameKeyPressed,
    rop2GameFrameKeyProcTail,
    rop2MiniGameKeyPressed,
    getRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    gate: { isCurrent: () => true },
    token: 's21-06',
    document: { getElementById: () => null },
    renderer: { ctx: {} },
    canvas,
    rop2,
    rop2Session: {
      minigameCreateCtx(slot) { return session.minigameCreateCtx(slot); },
      minigameResolve(pack) { return session.resolveMinigame(pack); },
      minigameAdvanceClock(deltaMs, clock) { return session.advanceGameClock(deltaMs, 1, clock); },
    },
    rop2VmFn: (name) => {
      const fn = rop2.session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing session method ${name}`);
      return fn;
    },
    rop2GameStarted: true,
    rop2Menu: { isOpen: () => false },
    rop2MenuLoading: null,
    rop2MenuKeyConsumed: false,
    rop2MenuAnimPending: false,
    rop2MenuTouchBusy: false,
    rop2OptOverlay: null,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2MiniMounting: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2WorldNav: { mapId: initialSceneId, view: { showY: 0 }, cursor: { x: 120, y: 100 }, camera: { x: 0, y: 0 } },
    rop2WorldNavPublished: '',
    rop2WorldOkDue: false,
    rop2PrevWait: null,
    rop2RepaintChain: Promise.resolve(),
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2KeyLatch: keyLatch,
    rop2InputLive: () => true,
    isEditableKeyTarget: () => false,
    rop2WorldInputOpenAtIdle: () => true,
    rop2WorldSaveModalInput: () => false,
    rop2QuickMenuArtBlocked: () => false,
    ensureRoP2MiniArt: async () => ({ images: {}, banks: {}, sprites: {}, spriteImages: {}, texts: {}, font: null }),
    rop2RepaintAfterTap: ({ scheduled = false } = {}) => {
      repaintChain = repaintChain.then(() => scope.rop2RepaintNow({ scheduled }));
      return repaintChain;
    },
    rop2RepaintScheduled: () => scope.rop2RepaintAfterTap({ scheduled: true }),
    paintRoP2Overlays: () => {
      counters.overlays += 1;
    },
    publishRoP2BandAudit: () => {},
    syncRoP2DialoguePaging: () => {},
    rop2MovieSkipArm: async () => {
      session.setSkipEvent(true);
      return 'start-skip';
    },
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {
      counters.resetWorldNav += 1;
      scope.rop2WorldNav = { mapId: session.mapId, view: { showY: 0 }, cursor: { x: 120, y: 100 }, camera: { x: 0, y: 0 } };
    },
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (c) => ({ cursor: c, hover: null, edgeDir: 100 }),
    rop2WorldData: () => ({}),
    rop2GameFrameKeyProcFrame: () => null,
    rop2ReplayLatchedWorldOk: () => {},
    rop2RunWorldOkDone: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    abortRoP2Minigame: () => false,
    rop2Status: () => {},
    rop2PublishWaitState: (snap) => {
      canvas.dataset.rop2State = snap.wait === null ? 'idle' : `wait:${snap.wait}`;
    },
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    drainRoP2Audio: () => {},
    rop2CollectionHub: {
      status: () => ({ mounted: false }),
      tick: () => {},
      handlePointer: () => 'none',
      handleKey: () => null,
    },
    rop2Host: null,
  };

  scope.rop2Host = createRoP2HostAdapters({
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
    inGame: () => true,
    elementOwner: () => scope.rop2InstalledElementOwner(),
    keyLatch,
    onClearTouchPoint: () => rop2TakeTouchPoint(keyLatch),
  });

  const factory = new Function('scope', `with (scope) {
    ${[...decls.values()].join('\n')}
    const keydown = ${keydownCode};
    return {
      rop2InstalledElementOwner,
      mountRoP2Minigame,
      resolveRoP2Minigame,
      rop2GameSlice,
      rop2PaintFrame,
      rop2RepaintNow,
      routeRoP2LogicalTap,
      keydown,
      getMini: () => rop2Mini,
      getWorldNav: () => rop2WorldNav,
    };
  }`);
  const fns = factory(scope);
  Object.assign(scope, fns);

  return {
    session,
    canvas,
    keyLatch,
    counters,
    scope,
    fns,
    flushRepaints: async () => {
      await Promise.resolve();
      await repaintChain;
      await scope.rop2RepaintChain;
    },
  };
}

test('S21-06: native MiniGame_ExitMiniGame stages LoadFrame(4) and MiniGame_Render skips paint when finalized', () => {
  const binPath = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  if (!fs.existsSync(binPath)) return;
  const buf = fs.readFileSync(binPath);
  // MiniGame_ExitMiniGame @0x67ee8:
  assert.equal(buf.readUInt32LE(0x67f28), 0xebff6c64, '0x67f28: bl GameFrame_TimerPause(1)');
  assert.equal(buf.readUInt32LE(0x67f34), 0xe3a00004, '0x67f34: mov r0, #4');
  assert.equal(buf.readUInt32LE(0x67f48), 0xebffcd92, '0x67f48: bl LoadFrame_setLoadWhat');
  assert.equal(buf.readUInt32LE(0x67f50), 0xeaffff97, '0x67f50: b MiniGame_Finalize');
  // MiniGame_Render @0x68620:
  assert.equal(buf.readUInt32LE(0x68654), 0xebffffea, '0x68654: bl MiniGame_Process');
  assert.equal(buf.readUInt32LE(0x6865c), 0xe3530000, '0x6865c: cmp r3, #0 (_miniGameInfo)');
  assert.equal(buf.readUInt32LE(0x68660), 0x0afffff7, '0x68660: beq #0x68644 (return without drawing)');
  // LoadFrame_Process @0x5b6f8 arm 4 @0x5b7dc:
  assert.equal(buf.readUInt32LE(0x5b7dc), 0xebffa51f, '0x5b7dc: bl GameFrame_changeFreeRes');
  assert.equal(buf.readUInt32LE(0x5b7e0), 0xebffa511, '0x5b7e0: bl GameFrame_changeLoadRes');
});

test('S21-06: shipped scene-5 slot-2 failure exit stages LoadFrame(4), retains final minigame frame, and reloads room on next callback', async () => {
  const h = createMinigameExitHarness(5);
  const { session, keyLatch, counters, fns } = h;
  drainSessionToIdle(session);
  assert.equal(session.mapId, 5);
  const genBeforeLaunch = session.loaderGeneration;
  assert.equal(genBeforeLaunch, 1);

  // Reach shipped SCR_M_05 function 14 offset 9 (op20[2,1]) through real inspect(8):
  assert.equal(session.inspect(8), true, 'room 5 lock hotspot event 8 dispatches');
  let guard = 0;
  while (session.wait !== 'minigame' && guard++ < 200) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, 'minigame');
  assert.equal(session.pendingRequest?.slot, 2);

  // Mount slot-2 Digi via the host loader slice:
  fns.rop2GameSlice(50);
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(fns.getMini(), 'slot-2 Digi mounted');
  fns.rop2PaintFrame({ scheduled: true });
  assert.equal(counters.lastFramebufferOwner, 'minigame:intro');

  // Dismiss intro, enter wrong 3-digit code "111", and confirm -> failure popup:
  for (const k of [KEY.OK, KEY.D1, KEY.D1, KEY.D1, KEY.OK]) {
    rop2MiniGameKeyPressed(keyLatch, k);
    fns.rop2GameSlice(50);
    fns.rop2PaintFrame({ scheduled: true });
  }
  assert.equal(fns.getMini()?.state?.popup, 'failure', 'ordinary wrong 111 answer reaches failure popup');
  assert.equal(counters.lastFramebufferOwner, 'minigame:failure');

  // Mutate world nav cursor before exit so we can verify reset is deferred to LoadFrame_Process:
  fns.getWorldNav().cursor = { x: 33, y: 44 };
  counters.syncScene = 0;
  counters.renderRoom = 0;
  counters.resetWorldNav = 0;
  counters.overlays = 0;

  // Callback N: acknowledge the failure popup (MiniGame_ExitMiniGame @0x67ee8):
  rop2MiniGameKeyPressed(keyLatch, KEY.OK);
  fns.rop2GameSlice(50);
  fns.rop2PaintFrame({ scheduled: true });
  await h.flushRepaints();

  assert.equal(fns.getMini(), null, 'MiniGame_Finalize disposed minigame on exit callback');
  assert.equal(session.wait, 'loader', 'exit callback stages LoadFrame instead of reloading room immediately');
  assert.deepEqual(session.pendingLoader, {
    kind: 4,
    targetMapId: 5,
    originMapId: 5,
    reason: 'minigame-exit',
  });
  assert.equal(session.loaderGeneration, genBeforeLaunch, 'loaderGeneration has not incremented on exit callback');
  assert.equal(counters.syncScene, 0, 'syncSceneFromVm did not run on exit callback');
  assert.equal(counters.resetWorldNav, 0, 'world nav cursor/camera reset deferred to LoadFrame_Process');
  assert.deepEqual(fns.getWorldNav().cursor, { x: 33, y: 44 }, 'stale room nav untouched until LoadFrame_Process');
  assert.equal(counters.renderRoom, 0, 'room was NOT painted on the minigame exit callback');
  assert.equal(counters.overlays, 0, 'room HUD overlays were NOT painted over the retained minigame frame');
  assert.equal(counters.lastFramebufferOwner, 'minigame:failure', 'final minigame framebuffer remains visible');
  assert.equal(session.pendingLoader?.reason, 'minigame-exit', 'minigame-exit loader gate owns the retiring boundary');

  // Input boundary while LoadFrame(4) stands: MainFrame_NullPoint and MainFrame_NullKey:
  await fns.routeRoP2LogicalTap(80, 120);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '80,120:loader:null-touch');
  assert.equal(keyLatch.touch, null, 'LoadFrame_SetElementFunc NullPoint drops touch without parking');

  let prevented = 0;
  fns.keydown({
    key: '#',
    target: null,
    preventDefault: () => { prevented += 1; },
    stopPropagation: () => {},
  });
  assert.equal(prevented, 1);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:#:loader:null-key');
  assert.equal(session.skipping, false, '# key during LoadFrame(4) must not arm EventMgr movie skip');
  assert.equal(keyLatch.code, ROP2_NOKEY);

  // Callback N+1: LoadFrame_Process @0x5b6f8 arm 4 reloads room 5 and starts its entry event:
  fns.rop2GameSlice(50);
  fns.rop2PaintFrame({ scheduled: true });
  await h.flushRepaints();

  assert.equal(session.pendingLoader, null, 'LoadFrame_Process consumed pendingLoader');
  assert.equal(session.loaderGeneration, genBeforeLaunch + 1, 'LoadFrame_Process incremented loaderGeneration once');
  assert.equal(session.mapId, 5, 'origin room 5 reloaded');
  assert.equal(session.wait, 'screenFx', 'room 5 entry condition 0 started entry screenFx on loader callback');
  assert.equal(counters.syncScene, 1, 'syncSceneFromVm ran on LoadFrame_Process callback');
  assert.equal(counters.resetWorldNav, 1, 'world nav reset ran on LoadFrame_Process callback');
  assert.deepEqual(fns.getWorldNav().cursor, { x: 120, y: 100 });
  assert.equal(counters.renderRoom, 1, 'reloaded room painted on Callback N+1');
  assert.equal(counters.lastFramebufferOwner, `room:5:gen${genBeforeLaunch + 1}`);
});
