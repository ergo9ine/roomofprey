/**
 * Surface S12 Round 3 — S12-02:
 *   Notebook navigation and menu entry over a choice must not render between
 *   timer frames, while ordinary room opening preserves its single-callback
 *   KeyProc -> Render turn.
 *
 * Native ARM32 (libroomofprey2.arm32):
 *   - onHandleEvent @0x2e644: event type 2 (@0x2e654 -> @0x2e670) tail-calls
 *     MainFrame_KeyPressed @0x5b834 and never invokes Render.
 *   - MainFrame_KeyPressed @0x5b834: dispatches nBASE_KeyPressed @0x5b84c and
 *     returns @0x5b850; timerCB @0x68c60 separately calls MainFrame_Process
 *     @0x68c80 and MainFrame_Render @0x68c84.
 *   - CharMenu_KeyPressed @0x2fbf0 (@0x2fc40 b MenuFrame_keyUpDown @0x616e0),
 *     GameMenu_KeyPressed @0x49e50 (@0x49f9c..0x49fb8 choice toggle, @0x49fe8 b
 *     MenuFrame_keyLeftRight @0x612f4), and MiniMap_KeyPressed @0x47a64
 *     (@0x47a84 bl GameMenu_SetElementFunc @0x45ce4, @0x47a8c b MiniMap_FreeRes
 *     @0x46f18) mutate selection/owner only without rendering.
 *   - Over an unanswered choice, EventMgr_KeyPressed @0x3d29c ('7'/'9' @0x3d348
 *     b GameMenu_OpenShortMenu @0x4a0a8; CLR @0x3d464 b GameMenu_OnMsgOpen
 *     @0x49ff4) and MenuFrame_selectClear @0x61c28 install GameMenu / CharMenu /
 *     KeywordMenu without calling Render until the next timerCB.
 *   - Ordinary room opening: GameFrame_KeyPressed @0x43430 latches MENU/'7'/'9';
 *     the next timerCB runs GameFrame_Process @0x458b4 -> GameFrame_KeyProc
 *     @0x44d3c (@0x458e4), which installs the menu (@0x44ec4..0x4504c) so
 *     MainFrame_Render @0x68c84 renders that menu in the SAME timer callback.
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
import { getSwitchChar, getSwitchKeyword, initUseData } from '../src/game/state.js';
import { getSwitchProfile } from '../src/game/rop2/state2.js';
import { loadManifest } from '../src/resources/assets.js';
import { keywordSwitchEnabled, loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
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
  rop2GameFrameKeyGate,
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyProcTail,
  rop2MiniGameKeyPressed,
} from '../src/ui/rop2/keylatch.js';
import { ROP2_DIR } from '../src/game/rop2/cursor2.js';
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

const branchTarget = (buf, va) => {
  let off = buf.readUInt32LE(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));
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

function flushMicrotasks() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function createPhaseHarness({ warmArt = true } = {}) {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(0);

  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const menuPaints = [];
  const roomPaints = [];

  const fnNames = [
    'rop2InstalledElementOwner',
    'rop2GameFrameOwnsKeys',
    'rop2PollRoomTimerAfterInput',
    'rop2GameFrameKeyProcFrame',
    'rop2GameFrameKeyArm',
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
    'rop2RepaintNow',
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
    getRoster: () => session.charMenuRoster(),
    getCharRoster: (inGame = true) => session.gameMenuCharRoster({ inGame }),
    getContent: () => content,
    getKeywordSwitch: (id) => getSwitchKeyword(session.game, id),
    isKeywordEnabled: (id) => keywordSwitchEnabled(getSwitchKeyword(session.game, id)),
    getKeywordAccess: () => [...(session.game?.keywordAccessStatus ?? [0, 0, 0, 2])],
    getCharSwitch: (id) => getSwitchChar(session.game, id),
    getProfileSwitch: (id) => getSwitchProfile(session.game, id),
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
    content,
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
    renderRoom: async () => {
      roomPaints.push(1);
      return {
        mapId: session.mapId,
        spritesDrawn: 0,
        partsDrawn: 0,
        bgW: 240,
        bgH: 400,
        mapDeleted: false,
        mapFade: null,
        camFx: null,
        fx: null,
        cellsAdvanced: false,
      };
    },
    ensureDialogueArt: async () => {},
    paintDialogue: () => ({ drawn: true, flag: 0, pageIndex: 0, pageCount: 1, hasMore: false }),
    paintPTone: () => {},
  };

  let repaintChain = Promise.resolve();
  const enqueueRepaint = (fn) => {
    repaintChain = repaintChain.then(fn, fn);
    return repaintChain;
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
    Boolean,
    JSON,
    Promise,
    Array,
    ROP2_NOKEY,
    ROP2_DIR,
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
    rop2GameFrameKeyGate,
    rop2GameFrameKeyPressed,
    rop2GameFrameKeyProcTail,
    rop2MiniGameKeyPressed,
    getRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    installRoP2MenuFrameRate,
    installRoP2NetFrameRate,
    gate: { isCurrent: () => true },
    token: 's12-02',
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
    rop2MenuArt: warmArt ? { ready: true } : null,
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
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2KeyLatch: keyLatch,
    rop2InputLive: () => true,
    isEditableKeyTarget: () => false,
    rop2WorldInputOpenAtIdle: () => true,
    rop2WorldSaveModalInput: () => false,
    rop2WorldCameraState: () => 0,
    rop2QuickMenuArtBlocked: () => false,
    rop2EventOwnsTouch: (snap) => Boolean(snap && (snap.wait !== null || (snap.queue?.length ?? 0) > 0)),
    rop2KeywordAccessBytes: () => [...(session.game?.keywordAccessStatus ?? [0, 0, 0, 2])],
    rop2DrawBackOpen: () => {},
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    ensureRoP2MenuArt: async () => {
      if (!scope.rop2MenuArt) scope.rop2MenuArt = { ready: true };
      return scope.rop2MenuArt;
    },
    renderRoP2MenuFrame: async ({ scheduled = false } = {}) => {
      if (!menu.isOpen()) return;
      menu.beginRender({ scheduled });
      const snap = menu.snapshot();
      menuPaints.push({
        scheduled: Boolean(scheduled),
        overview: snap.overview,
        tab: snap.tab,
        installed: snap.installed ?? snap.tab,
        sel: snap.sel,
        sub: snap.sub ?? null,
        selectPopup: snap.selectPopup === true,
      });
    },
    rop2RepaintAfterTap: () => enqueueRepaint(() => scope.rop2RepaintNow({ scheduled: false })),
    rop2RepaintScheduled: () => enqueueRepaint(() => scope.rop2RepaintNow({ scheduled: true })),
    publishRoP2BandAudit: () => {},
    syncRoP2DialoguePaging: () => {},
    paintRoP2Overlays: () => {},
    paintRoP2RoomTimerHud: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (c) => ({ cursor: c, hover: null, edgeDir: 100 }),
    rop2WorldData: () => ({}),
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
    content: () => content,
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
      openRoP2NativeMenu,
      openRoP2ShortMenu,
      openRoP2SelectMenuOverSelect,
      rop2RepaintNow,
      rop2GameSlice,
      keydown,
    };
  }`);
  const fns = factory(scope);
  Object.assign(scope, fns);

  const pressKey = async (key) => {
    fns.keydown({
      key,
      target: null,
      preventDefault() {},
      stopPropagation() {},
    });
    await flushMicrotasks();
    await repaintChain;
  };

  const stepTimerTick = async (ms = 50) => {
    fns.rop2GameSlice(ms);
    await flushMicrotasks();
    await repaintChain;
  };

  return {
    session,
    menu,
    scope,
    fns,
    menuPaints,
    roomPaints,
    pressKey,
    stepTimerTick,
    hostSessionSeam,
  };
}

test('S12-02 native ELF words: KeyPressed and choice-menu openers never render; room KeyProc renders on the same timerCB', (t) => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return t.skip('Pack-2 ELF not available');
  const buf = fs.readFileSync(elfPath);

  // onHandleEvent @0x2e644 -> @0x2e670 tail-calls MainFrame_KeyPressed @0x5b834
  assert.equal(branchTarget(buf, 0x2e670), 0x5b834, '0x2e670: b MainFrame_KeyPressed');
  // MainFrame_KeyPressed @0x5b834 calls nBASE_KeyPressed @0x5b84c and pops {r4, pc} @0x5b850
  assert.equal(buf.readUInt32LE(0x5b850), 0xe8bd8010, '0x5b850: pop {r4, pc} without MainFrame_Render');
  // timerCB @0x68c60 -> MainFrame_Process @0x68c80 + MainFrame_Render @0x68c84
  assert.equal(branchTarget(buf, 0x68c80), 0x5bf9c, '0x68c80: bl MainFrame_Process');
  assert.equal(branchTarget(buf, 0x68c84), 0x5b80c, '0x68c84: bl MainFrame_Render');
  // CharMenu_KeyPressed @0x2fbf0 -> @0x2fc40 b MenuFrame_keyUpDown @0x616e0
  assert.equal(branchTarget(buf, 0x2fc40), 0x616e0, '0x2fc40: b MenuFrame_keyUpDown');
  // GameMenu_KeyPressed @0x49e50 -> @0x49fb8 pop {r4,r5,r6,pc} (select toggle) & @0x49fe8 b MenuFrame_keyLeftRight @0x612f4
  assert.equal(buf.readUInt32LE(0x49fb8), 0xe8bd8070, '0x49fb8: pop {r4, r5, r6, pc}');
  assert.equal(branchTarget(buf, 0x49fe8), 0x612f4, '0x49fe8: b MenuFrame_keyLeftRight');
  // MiniMap_KeyPressed @0x47a64 -> @0x47a84 bl GameMenu_SetElementFunc @0x45ce4 + @0x47a8c b MiniMap_FreeRes @0x46f18
  assert.equal(branchTarget(buf, 0x47a84), 0x45ce4, '0x47a84: bl GameMenu_SetElementFunc');
  assert.equal(branchTarget(buf, 0x47a8c), 0x46f18, '0x47a8c: b MiniMap_FreeRes');
  // EventMgr_KeyPressed over choice: '7'/'9' @0x3d348 -> GameMenu_OpenShortMenu @0x4a0a8; CLR @0x3d464 -> GameMenu_OnMsgOpen @0x49ff4
  assert.equal(branchTarget(buf, 0x3d348), 0x4a0a8, '0x3d348: b GameMenu_OpenShortMenu');
  assert.equal(branchTarget(buf, 0x3d464), 0x49ff4, '0x3d464: b GameMenu_OnMsgOpen');
  // GameFrame_Process @0x458b4 -> @0x458e4 bl GameFrame_KeyProc @0x44d3c
  assert.equal(branchTarget(buf, 0x458e4), 0x44d3c, '0x458e4: bl GameFrame_KeyProc');
});

test('S12-02: notebook keyboard navigation (root, CharMenu, CharInfo, CharDsc, KeywordDsc, MiniMap CLR) defers painting until timerCB', async () => {
  const h = createPhaseHarness({ warmArt: true });
  drainSessionToIdle(h.session);

  // Shipped scene 0 functions 25/26 list characters 0 and 1 and unlock tutorial keywords 0..6.
  assert.deepEqual(
    h.session.gameMenuCharRoster({ inGame: true }),
    [0, 1],
    'shipped scene 0 unlocks characters 0 and 1',
  );

  // Ordinary room MENU key: latches on keydown (0 paints), opens and renders on the first timer callback.
  await h.pressKey('Escape');
  assert.equal(h.menu.isOpen(), false, 'GameFrame_KeyPressed @0x43430 only latches MENU');
  assert.equal(h.menuPaints.length, 0);

  await h.stepTimerTick();
  assert.equal(h.menu.isOpen(), true, 'GameFrame_Process -> GameFrame_KeyProc installs GameMenu');
  assert.equal(h.menuPaints.length, 1, 'same-callback MainFrame_Render draws the opened menu exactly once');

  // 1) Root strip RIGHT (GameMenu_KeyPressed @0x49fe8 -> MenuFrame_keyLeftRight)
  h.menuPaints.length = 0;
  await h.pressKey('ArrowRight');
  assert.equal(h.menu.snapshot().tab, 1, 'root cursor moved to CHARACTER');
  assert.equal(h.menuPaints.length, 0, 'root keydown must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1, 'next timerCB renders updated root cursor once');
  assert.equal(h.menuPaints[0].scheduled, true);
  assert.equal(h.menuPaints[0].overview, true);
  assert.equal(h.menuPaints[0].tab, 1);

  // 2) Root OK -> CharMenu, then DOWN (CharMenu_KeyPressed @0x2fbf0 -> @0x2fc40)
  h.menuPaints.length = 0;
  await h.pressKey('Enter');
  assert.equal(h.menu.snapshot().overview, false);
  assert.equal(h.menuPaints.length, 0, 'entering CharMenu via OK must not paint before timerCB');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);
  assert.equal(h.menuPaints[0].sel, 0);

  h.menuPaints.length = 0;
  await h.pressKey('ArrowDown');
  assert.equal(h.menu.snapshot().sel, 1, 'CharMenu_KeyPressed updates _charMenu[0] immediately');
  assert.equal(h.menuPaints.length, 0, 'CharMenu DOWN must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);
  assert.equal(h.menuPaints[0].sel, 1);

  // 3) CharInfo and CharDsc navigation (CharInfoMenu_KeyPressed @0x2fb48, CharDscMenu_KeyPressed @0x2ecec)
  await h.pressKey('ArrowUp');
  await h.stepTimerTick();
  h.menuPaints.length = 0;
  await h.pressKey('Enter'); // open CharInfo for character 0 (profile 0 unlocked in scene 0)
  assert.equal(h.menu.snapshot().sub, 'char-info');
  assert.equal(h.menuPaints.length, 0, 'opening CharInfo must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);
  assert.equal(h.menuPaints[0].sub, 'char-info');

  h.menuPaints.length = 0;
  await h.pressKey('Enter'); // open CharDsc for unlocked profile slot 0
  assert.equal(h.menu.snapshot().sub, 'char-dsc');
  assert.equal(h.menuPaints.length, 0, 'opening CharDsc must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);
  assert.equal(h.menuPaints[0].sub, 'char-dsc');

  h.menuPaints.length = 0;
  await h.pressKey('Escape'); // CLR back to CharInfo
  assert.equal(h.menu.snapshot().sub, 'char-info');
  assert.equal(h.menuPaints.length, 0, 'CharDsc CLR must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);
  assert.equal(h.menuPaints[0].sub, 'char-info');

  // Return to root and enter KeywordMenu -> KeywordDsc
  await h.pressKey('Escape'); // CharInfo -> CharMenu
  await h.pressKey('3');      // CharMenu '3' -> KeywordMenu
  await h.stepTimerTick();
  assert.equal(h.menu.snapshot().installed ?? h.menu.snapshot().tab, 2);

  await h.pressKey('ArrowUp');
  await h.pressKey('ArrowLeft');
  await h.stepTimerTick(); // category 3 selected, kwTab cleared by KeywordMenu_Render prologue
  assert.equal(h.menu.snapshot().cat, 3);

  h.menuPaints.length = 0;
  await h.pressKey('Enter'); // open KeywordDsc
  assert.equal(h.menu.snapshot().sub, 'keyword-dsc');
  assert.equal(h.menuPaints.length, 0, 'opening KeywordDsc must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);
  assert.equal(h.menuPaints[0].sub, 'keyword-dsc');

  h.menuPaints.length = 0;
  await h.pressKey('Escape'); // KeywordDsc CLR -> KeywordMenu
  assert.equal(h.menu.snapshot().sub, null);
  assert.equal(h.menuPaints.length, 0, 'KeywordDsc CLR must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);

  // 4) Switch to MiniMap ('3') and press CLR (MiniMap_KeyPressed @0x47a64 -> GameMenu_SetElementFunc @0x45ce4)
  h.menuPaints.length = 0;
  await h.pressKey('3');
  assert.equal(h.menu.snapshot().installed ?? h.menu.snapshot().tab, 3);
  assert.equal(h.menuPaints.length, 0, 'tab switch into MiniMap must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);

  h.menuPaints.length = 0;
  await h.pressKey('Escape');
  assert.equal(h.menu.snapshot().overview, true, 'MiniMap CLR installs GameMenu root immediately');
  assert.equal(h.menuPaints.length, 0, 'MiniMap CLR must not paint between timer frames');
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1);
  assert.equal(h.menuPaints[0].overview, true);
});

test('S12-02: warm and cold notebook entry over a live unanswered choice (CLR, 7, 9, touch back) defers painting until timerCB', async () => {
  const h = createPhaseHarness({ warmArt: true });
  drainSessionToIdle(h.session);

  // Trigger shipped scene-0 event 1 (person at room 0) and advance to its unanswered select choice.
  assert.equal(h.session.inspect(1), true);
  drainSessionToSelect(h.session);
  h.scope.rop2Host.select.mount();
  assert.equal(h.session.wait, 'select');

  // 1) Warm CLR over choice (EventMgr_KeyPressed @0x3d464 -> GameMenu_OnMsgOpen(-1) @0x49ff4)
  h.menuPaints.length = 0;
  await h.pressKey('Escape');
  assert.equal(h.menu.isOpen(), true, 'CLR over choice installs GameMenu synchronously');
  assert.equal(h.menu.snapshot().selectPopup, true);
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.menuPaints.length, 0, 'warm CLR over choice must not render before timerCB');

  // Root horizontal toggle over choice (GameMenu_KeyPressed @0x49f9c..0x49fb8) also stays unrendered until timerCB
  await h.pressKey('ArrowRight');
  assert.equal(h.menu.snapshot().tab, 2);
  assert.equal(h.menuPaints.length, 0, 'choice-root toggle must not render before timerCB');

  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 1, 'next timerCB renders choice-root notebook once');
  assert.equal(h.menuPaints[0].scheduled, true);
  assert.equal(h.menuPaints[0].selectPopup, true);
  assert.equal(h.menuPaints[0].tab, 2);

  // Close back to live choice
  await h.pressKey('Escape');
  assert.equal(h.menu.isOpen(), false);
  await h.stepTimerTick();

  // 2) Warm '7' and '9' shortcuts over choice (EventMgr_KeyPressed @0x3d348 -> GameMenu_OpenShortMenu @0x4a0a8)
  for (const [key, expectedTab] of [['7', 1], ['9', 2]]) {
    h.menuPaints.length = 0;
    await h.pressKey(key);
    assert.equal(h.menu.isOpen(), true, `shortcut ${key} over choice installs leaf synchronously`);
    assert.equal(h.menu.snapshot().overview, false);
    assert.equal(h.menu.snapshot().tab, expectedTab);
    assert.equal(h.menuPaints.length, 0, `warm shortcut '${key}' over choice must not render before timerCB`);

    await h.stepTimerTick();
    assert.equal(h.menuPaints.length, 1, `timerCB renders shortcut '${key}' leaf once`);
    assert.equal(h.menuPaints[0].scheduled, true);
    assert.equal(h.menuPaints[0].tab, expectedTab);

    await h.pressKey('Escape'); // close short menu back to choice
    assert.equal(h.menu.isOpen(), false);
    await h.stepTimerTick();
  }

  // 3) Touch selectBack seam (MenuFrame_selectClear @0x61c28) and cold-art completion over choice
  for (const warm of [true, false]) {
    h.scope.rop2MenuArt = warm ? { ready: true } : null;
    h.menuPaints.length = 0;
    h.hostSessionSeam.selectBack();
    await flushMicrotasks();
    assert.equal(h.menu.isOpen(), true);
    assert.equal(h.menuPaints.length, 0, `${warm ? 'warm' : 'cold'} selectBack must not render before timerCB`);

    await h.stepTimerTick();
    assert.equal(h.menuPaints.length, 1, `${warm ? 'warm' : 'cold'} selectBack renders on next timerCB`);
    assert.equal(h.menuPaints[0].scheduled, true);

    await h.pressKey('Escape');
    assert.equal(h.menu.isOpen(), false);
    await h.stepTimerTick();
  }
});

test('S12-02: ordinary room 7 / 9 shortcuts still open and render in the single KeyProc timerCB', async () => {
  const h = createPhaseHarness({ warmArt: true });
  drainSessionToIdle(h.session);

  for (const [key, expectedTab] of [['7', 1], ['9', 2]]) {
    h.menuPaints.length = 0;
    await h.pressKey(key);
    assert.equal(h.menu.isOpen(), false, `room '${key}' is latched only in GameFrame_KeyPressed`);
    assert.equal(h.menuPaints.length, 0);

    await h.stepTimerTick();
    assert.equal(h.menu.isOpen(), true, `single timerCB opens short menu '${key}' via GameFrame_KeyProc`);
    assert.equal(h.menu.snapshot().overview, false);
    assert.equal(h.menu.snapshot().tab, expectedTab);
    assert.equal(h.menuPaints.length, 1, `single timerCB renders short menu '${key}' in the same callback`);

    await h.pressKey('Escape');
    assert.equal(h.menu.isOpen(), false);
    await h.stepTimerTick();
  }
});

test('S12-02: closing the room notebook paints nothing in the key callback and one room frame on the next timerCB', async () => {
  const h = createPhaseHarness({ warmArt: true });
  drainSessionToIdle(h.session);

  // Ordinary room MENU: GameFrame_KeyPressed @0x43430 only latches the key;
  // the first admitted timerCB runs GameFrame_Process @0x458b4 -> KeyProc
  // @0x44d3c (@0x44ec4 GameMenu_OnMsgOpen) and its MainFrame_Render @0x68c84
  // draws the opened notebook once.
  await h.pressKey('Escape');
  assert.equal(h.menu.isOpen(), false, 'the room MENU key is latched only');
  await h.stepTimerTick();
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menuPaints.length, 1, 'the first admitted timerCB renders the opened menu once');
  h.menuPaints.length = 0;
  h.roomPaints.length = 0;

  // CLR on the GameMenu root: GameMenu_KeyPressed @0x49fd4 -> GameMenu_Close
  // @0x49940 -> GameFrame_SetElementFunc @0x432f4 (0x4997c) installs the room
  // owner. onHandleEvent @0x2e644 -> MainFrame_KeyPressed @0x5b834 returns at
  // 0x5b850 without rendering, so the last notebook framebuffer stands.
  await h.pressKey('Escape');
  assert.equal(h.menu.isOpen(), false, 'the root CLR closes the notebook');
  assert.equal(h.menuPaints.length, 0, 'the close key does not paint a menu frame');
  assert.equal(h.roomPaints.length, 0, 'the close key does not paint the room either');

  // The next timerCB's MainFrame_Render @0x68c84 is the first room frame.
  await h.stepTimerTick();
  assert.equal(h.menuPaints.length, 0, 'the timer does not paint a closed menu');
  assert.equal(h.roomPaints.length, 1, 'the next timerCB paints the room exactly once');
});
