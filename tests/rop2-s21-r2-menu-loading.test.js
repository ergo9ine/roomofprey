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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { loadRoP2Scenario, backgroundName } from '../src/game/rop2/scenario.js';
import { initUseData } from '../src/game/state.js';
import { loadManifest } from '../src/resources/assets.js';
import { ROP2_PACK } from '../src/game/registry.js';
import {
  createRoP2HostAdapters,
  resolveRoP2InstalledElementOwner,
} from '../src/ui/rop2/host/index.js';
import {
  createRoP2NativeMenu,
  resolveRoP2MenuAction,
} from '../src/ui/rop2/menu.js';
import {
  createRoP2KeyLatch,
  ROP2_NOKEY,
  ROP2_GF_DEFERRED_KEYS,
  rop2SetTouchPoint,
  rop2TakeTouchPoint,
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyProcTail,
  rop2MiniGameKeyPressed,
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
  installRoP2MenuFrameRate,
  installRoP2NetFrameRate,
} from '../src/game/rop2/cadence.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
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

function extractPack2KeydownHandlers(src) {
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
  const menuHandler = handlers.find((code) => code.includes('rop2MenuTapQueue.push'));
  const mainHandler = handlers.find((code) => code.includes('rop2GameFrameKeyPressed'));
  if (!menuHandler || !mainHandler) throw new Error('missing pack-2 keydown handlers in src/app.js');
  return { menuHandler, mainHandler };
}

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
  let artDeferred = makeDeferred();
  let menuRenderCalls = 0;
  // S22-V02: the cold-open continuation must flush the composed menu frame
  // (timerCB @0x68cb0 CUSTOM_grpFlushLcd) before the parked CLR is delivered.
  // The real browser presentation is pinned by
  // tests/rop2-s22-v02-menu-presentation.test.js; this counter records the
  // host call order in the extracted-function harness.
  const presentCalls = [];

  const fnNames = [
    'rop2InstalledElementOwner',
    'rop2GameFrameOwnsKeys',
    'rop2PollRoomTimerAfterInput',
    'rop2EventTouchFrameHead',
    'rop2WorldTouchFrameHead',
    'rop2MenuInheritsPlaytime',
    'rop2AccrueInheritedMenuPlaytime',
    'syncRoP2MenuChrome',
    'drainRoP2MenuTapQueue',
    'applyRoP2MenuItemEffects',
    'executeRoP2MenuIntent',
    'openRoP2NativeMenu',
    'openRoP2ShortMenu',
    'openRoP2SelectMenuOverSelect',
    'rop2GameSlice',
    'syncRoP2SurfaceTransitions',
    'rop2MenuTouchFrame',
    'rop2MenuRenderTailTouch',
    'routeRoP2LogicalTap',
    'rop2DeferInput',
    'rop2PendingLoadGate',
    'rop2FlushDeferredInputs',
  ];
  const decls = extractDeclarations(appSrc, fnNames);
  const { menuHandler, mainHandler } = extractPack2KeydownHandlers(appSrc);

  let scope;
  const menu = createRoP2NativeMenu({
    getSnapshot: () => session.snapshot(),
    getRoster: () => [],
    getCharRoster: () => [],
    getContent: () => ({ items: [], keywords: [], chars: [], profiles: [] }),
    onOpen: () => scope?.syncRoP2MenuChrome?.(),
    onClose: () => {
      if (scope?.rop2?.menuLoading) {
        scope.rop2.menuLoading = null;
        scope.rop2FlushDeferredInputs?.();
      }
      scope?.syncRoP2MenuChrome?.();
    },
    onChange: () => scope?.syncRoP2MenuChrome?.(),
    keyLatch,
    onClearTouchPoint: () => rop2TakeTouchPoint(keyLatch),
  });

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
  };

  const hostSessionSeam = {
    selectState: () => (session.wait === 'select' && session.select ? { ...session.select } : null),
    selectMove: (row) => session.pickSelectRow(row),
    selectShift: (delta) => session.moveSelectCursor(delta),
    selectShowY: () => 0,
    selectConfirm: (row, id) => session.beginSelectConfirm(row, id),
    selectBack: () => {
      session.setSelectTimerPaused(true);
      void scope.openRoP2SelectMenuOverSelect();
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

  scope = {
    Date,
    Math,
    Number,
    String,
    JSON,
    Promise,
    Array,
    ROP2_NOKEY,
    ROP2_KEY,
    ROP2_GF_DEFERRED_KEYS,
    ROP2_DRAW_BACK: {},
    KW_ACCESS_NEW_RUN: [0, 0, 0, 2],
    INSPECT: false,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    resolveRoP2InstalledElementOwner,
    resolveRoP2MenuAction,
    initUseData,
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
    installRoP2MenuFrameRate,
    installRoP2NetFrameRate,
    gate: { isCurrent: () => true },
    token: 's21-04',
    document: {
      getElementById: () => null,
      dispatchEvent: (evt) => scope.keydown(evt),
    },
    canvas,
    rop2,
    rop2Status: () => {},
    rop2VmFn: (name) => {
      const fn = rop2.session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing session method ${name}`);
      return fn;
    },
    rop2GameStarted: true,
    rop2SoftkeyStarted: true,
    rop2Menu: menu,
    rop2MenuArt: null,
    rop2MenuLoading: null,
    rop2MenuLoadSeq: 0,
    rop2MenuLastResolvedCell: null,
    rop2MenuAnimPending: false,
    rop2MenuTouchBusy: false,
    rop2MenuKeyConsumed: false,
    rop2MenuTapQueue: [],
    rop2MenuTapDraining: false,
    rop2MenuOpenLast: false,
    rop2MenuClosedRepaintPending: false,
    rop2DeferredInputs: [],
    rop2InDeferredReplay: false,
    rop2DeferredRedeferred: false,
    rop2OptOverlay: null,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldOkDue: false,
    rop2PrevWait: null,
    rop2KeyLatch: keyLatch,
    rop2InputLive: () => true,
    isEditableKeyTarget: () => false,
    rop2WorldInputOpenAtIdle: () => true,
    rop2WorldSaveModalInput: () => false,
    rop2QuickMenuArtBlocked: () => false,
    rop2EventOwnsTouch: (snap) => Boolean(snap && (snap.wait !== null || (snap.queue?.length ?? 0) > 0)),
    rop2KeywordAccessBytes: () => [0, 0, 0, 2],
    rop2DrawBackOpen: () => {},
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    ensureRoP2MenuArt: async () => {
      const art = await artDeferred.promise;
      scope.rop2MenuArt = art;
      return art;
    },
    renderRoP2MenuFrame: async () => {
      if (!menu.isOpen()) return;
      menuRenderCalls += 1;
    },
    renderer: { present: () => { presentCalls.push({ menuOpen: menu.isOpen() }); } },
    rop2RepaintAfterTap: async () => session.snapshot(),
    rop2RepaintScheduled: async () => session.snapshot(),
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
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
    session: hostSessionSeam,
    inGame: () => true,
    elementOwner: () => scope.rop2InstalledElementOwner(),
    keyLatch,
    onClearTouchPoint: () => rop2TakeTouchPoint(keyLatch),
  });

  const factory = new Function('scope', `with (scope) {
    ${[...decls.values()].join('\n')}
    const menuKeydown = ${menuHandler};
    const mainKeydown = ${mainHandler};
    const keydown = (event) => {
      menuKeydown(event);
      mainKeydown(event);
    };
    return {
      rop2InstalledElementOwner,
      syncRoP2MenuChrome,
      drainRoP2MenuTapQueue,
      executeRoP2MenuIntent,
      openRoP2NativeMenu,
      openRoP2ShortMenu,
      openRoP2SelectMenuOverSelect,
      rop2GameSlice,
      syncRoP2SurfaceTransitions,
      rop2MenuRenderTailTouch,
      routeRoP2LogicalTap,
      rop2DeferInput,
      rop2PendingLoadGate,
      rop2FlushDeferredInputs,
      keydown,
    };
  }`);
  const fns = factory(scope);
  Object.assign(scope, fns);

  return {
    session,
    canvas,
    keyLatch,
    menu,
    scope,
    fns,
    getMenuRenderCalls: () => menuRenderCalls,
    getPresentCalls: () => presentCalls,
    getMenuLoading: () => scope.rop2.menuLoading ?? scope.rop2MenuLoading ?? null,
    resolveArt: (art = { ready: true }) => artDeferred.resolve(art),
    resetArtDeferred: () => {
      scope.rop2MenuArt = null;
      artDeferred = makeDeferred();
    },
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
