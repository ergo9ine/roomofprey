/** S12-01 (round 2) — Notebook and Collection owners consume stored touch at
 *  their exact native Render phase rather than at the host frame head.
 *
 *  Native ARM32 (libroomofprey2.arm32):
 *   - EndMenu_Render @0x73944: calls EndMenu_drawBg @0x73a44 with the prior
 *     cursor before testing MainFrame_isTouchState @0x73a4c and calling
 *     EndMenu_checkTouchPoint @0x73a68 (clearing via MainFrame_initTouchPoint
 *     @0x5be94 at @0x73454). A tap on cell 1 therefore paints cursor 0 on the
 *     tap-consumption frame and cursor 1 on the next frame.
 *   - KeywordMenu_Render @0x5a830: clears nonzero _keyWordTab at 0x5a84c-0x5a858
 *     before KeywordMenu_drawBg @0x5a87c, and only then tests/consumes touch at
 *     0x5a894-0x5a8b0 (KeywordMenu_checkTouchPoint @0x5a580). After UP on the
 *     first row sets _keyWordTab=1, a selected-cell tap parked before the next
 *     frame sees _keyWordTab=0 and opens KeywordDscMenu @0x59410.
 *   - MiniMap_Render @0x495a8: draws backdrop/header/pill/frame/title/floors and
 *     GameMenu_drawCancel @0x497ec before testing touch @0x497f0 -> @0x498e0
 *     (MiniMap_checkTouchPoint @0x47704). Returning to @0x497fc-0x49810 checks
 *     _cSprMiniMap[0] != 0 (zeroed on cancel/tab-away by MiniMap_FreeRes @0x46f18
 *     -> SP_releaseSpResS @0x72424 -> Gbm_ReleaseImage @0x4a3cc -> UM_knlFree
 *     @0x75f84) before drawing the room highlight @0x49894 and MAP sprite @0x498d8.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';

import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';
import { createRoP2NativeMenu, resolveRoP2MenuAction, roP2ProfilePortraitAction } from '../src/ui/rop2/menu.js';
import {
  ROP2_DRAW_BACK,
  ROP2_MENU_BOTTOM,
  ROP2_MENU_GEOMETRY,
  describeRoP2MenuDraw,
  validateRoP2MenuAssets,
  paintRoP2Menu,
  roP2MenuBandAudit,
  roP2MenuText,
  rop2DrawBackStep,
} from '../src/render/rop2/menu.js';
import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { keywordSwitchEnabled, loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import {
  createGameState,
  getSwitchChar,
  getSwitchKeyword,
  initUseData,
  setSwitchKeyword,
} from '../src/game/state.js';
import { markKeywordReadOpen, markProfileReadOpen } from '../src/game/rop2/collection.js';
import { createRoP2Options, ifChangeThenSave, synchOptions } from '../src/game/rop2/options.js';

const ROOT = new URL('../', import.meta.url);
const appSrc = fs.readFileSync(new URL('src/app.js', ROOT), 'utf8');
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('public/assets2/content.json', ROOT), 'utf8')));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets2/sprites.json', ROOT), 'utf8'));

function loadSprite(name) {
  const rec = spritesJson.sprites.find((s) => s.name === name);
  assert.ok(rec, `missing sprite ${name} in public/assets2/sprites.json`);
  return parseSpriteRecord(Buffer.from(rec.payloadHex, 'hex'), name);
}

const SPR_GM_T = loadSprite('s/SPR_GM_T');
const SPR_M_SUB = loadSprite('s/SPR_M_SUB');
const SPR_MAP_0 = loadSprite('s/SPR_MAP_0');

function extractFunctions(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name && wanted.has(node.id.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(ast);
  return names.map((n) => found.get(n)).filter(Boolean);
}

function makeImg(w, h) {
  return { width: w, height: h, px: new Uint8ClampedArray(w * h * 4) };
}

function buildMenuArt() {
  const CMENU = [];
  CMENU[0] = makeImg(123, 127);
  CMENU[1] = makeImg(125, 119);
  CMENU[2] = makeImg(19, 19);
  CMENU[3] = makeImg(21, 21);
  CMENU[4] = makeImg(6, 7);
  CMENU[6] = makeImg(18, 5);
  CMENU[7] = makeImg(5, 9);
  CMENU[8] = makeImg(5, 9);
  CMENU[9] = makeImg(17, 7);
  CMENU[10] = makeImg(17, 7);
  CMENU[11] = makeImg(9, 12);
  CMENU[12] = makeImg(18, 12);
  CMENU[13] = makeImg(18, 12);
  CMENU[14] = makeImg(12, 14);
  CMENU[15] = makeImg(13, 17);
  CMENU[16] = makeImg(9, 14);
  CMENU[17] = makeImg(9, 14);
  CMENU[18] = makeImg(14, 13);
  CMENU[19] = makeImg(16, 15);
  CMENU[20] = makeImg(9, 14);
  CMENU[21] = makeImg(8, 13);
  CMENU[22] = makeImg(8, 13);
  CMENU[23] = makeImg(5, 7);
  CMENU[24] = makeImg(5, 7);

  const GMEM = [];
  GMEM[0] = makeImg(5, 5);
  for (let i = 1; i <= 12; i += 1) GMEM[i] = makeImg(15, 13);
  GMEM[13] = makeImg(29, 5);
  GMEM[14] = makeImg(22, 5);
  GMEM[15] = makeImg(14, 5);
  GMEM[16] = makeImg(25, 5);
  GMEM[17] = makeImg(13, 5);
  GMEM[18] = makeImg(9, 11);
  GMEM[19] = makeImg(9, 11);

  return {
    banks: { CMENU, GMEM, I: [makeImg(16, 16)] },
    sprites: { GM_T: SPR_GM_T, M_SUB: SPR_M_SUB, MAP_0: SPR_MAP_0 },
    spriteImages: {
      GM_T: Array.from({ length: 64 }, () => makeImg(64, 32)),
      M_SUB: Array.from({ length: 64 }, () => makeImg(64, 20)),
      MAP_0: Array.from({ length: 64 }, () => makeImg(120, 120)),
    },
    font: {
      font: {},
      layout: (text) => ({ pages: [{ lines: [{ items: [{ char: String(text ?? '') }] }] }] }),
      drawPage: () => {},
    },
    makeTemp: (w, h) => {
      const ctx = makeDummyCtx(w, h);
      return { width: w, height: h, ctx, getContext: () => ctx };
    },
  };
}

function makeDummyCtx(w = 240, h = 400) {
  return {
    canvas: { width: w, height: h },
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect() {},
    strokeRect() {},
    drawImage() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arcTo() {},
    roundRect() {},
    closePath() {},
    fill() {},
    stroke() {},
    putImageData() {},
    getImageData: (_x, _y, gw = w, gh = h) => ({ width: gw, height: gh, data: new Uint8ClampedArray(gw * gh * 4) }),
  };
}

function buildHostHarness({ gameStarted = false, kwAccess = [0, 0, 0, 2], grantedKeywords = [] } = {}) {
  const dataset = {};
  const latch = createRoP2KeyLatch();
  const dummyCtx = makeDummyCtx();
  const art = buildMenuArt();
  const timeline = [];
  const collectionPaintedCursors = [];
  const menuPaintedSnaps = [];

  const game = Object.assign(createGameState(), {
    collSwitch: 0,
    showHero: 0x0101,
    keywordBytes: new Array(64).fill(0),
    charBytes: new Array(16).fill(0),
    listUpCharBytes: new Array(16).fill(0),
    profileBytes: new Array(32).fill(0),
    keywordAccess: [...kwAccess],
    useDataChar: 0,
    heroChar: 0,
  });
  for (const id of grantedKeywords) {
    setSwitchKeyword(game, id, 2);
  }

  let frameCounter = 10;
  const session = {
    mapId: 0,
    rop2RoomId: 0,
    wait: null,
    funcQueue: [],
    effects: [],
    game,
    get gameFrameCount() { return frameCounter; },
    snapshot: () => ({ mapId: 0, wait: null, queue: [], inventory: [], error: null }),
    tick: () => { frameCounter += 1; },
    stepMainFrame: () => { frameCounter += 1; },
    accruePlayTime: () => {},
    accrueChapterTime: () => {},
    getRoP2Options: () => [1, 1, 1, 4, 0, 1, 0, 0],
    saveGameState: () => game,
    saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
    collectionMainFrame: () => frameCounter,
  };

  const hostCtx = {
    ctx: dummyCtx,
    publish(k, v) {
      dataset[k] = String(v);
    },
    gameTickMs: 50,
    gameplayCadence: () => 50,
    content: () => content,
    assets: () => art,
    kwImage: () => null,
    globalFrame: () => frameCounter,
    session,
    keyLatch: latch,
    onClearTouchPoint: () => rop2TakeTouchPoint(latch),
  };
  const rawCollectionHub = createRoP2CollectionHubAdapter(hostCtx);
  const collectionHub = {
    ...rawCollectionHub,
    paint() {
      const composed = rawCollectionHub.paint();
      assert.ok(composed, `collectionHub.paint failed: ${dataset.rop2CollectionError ?? 'unknown'}`);
      const cur = Array.isArray(composed?.icons) ? composed.icons.find((ic) => ic.kind === 'kw-cursor') : null;
      collectionPaintedCursors.push(Number.isInteger(cur?.cell) ? cur.cell : -1);
      return composed;
    },
  };

  const menu = createRoP2NativeMenu({
    keyLatch: latch,
    onClearTouchPoint: () => rop2TakeTouchPoint(latch),
    getSnapshot: () => session.snapshot(),
    getCharRoster: () => [0],
    getContent: () => content,
    getKeywordSwitch: (id) => getSwitchKeyword(game, id),
    isKeywordEnabled: (id) => keywordSwitchEnabled(getSwitchKeyword(game, id)),
    getKeywordAccess: () => [...game.keywordAccess],
  });
  const origMenuTouch = menu.touch.bind(menu);
  menu.touch = (x, y) => {
    timeline.push(`touch:${x},${y}`);
    return origMenuTouch(x, y);
  };

  let repaintChain = Promise.resolve();
  const enqueueRepaint = (fn) => {
    repaintChain = repaintChain.then(fn, fn);
    return repaintChain;
  };

  let started = gameStarted;
  const sandbox = {
    Set, Map, Array, String, Number, Boolean, JSON, Math, Date, Promise, Error, Uint8Array,
    INSPECT: false,
    gate: { isCurrent: () => true },
    token: 1,
    canvas: {
      width: 240,
      height: 400,
      dataset: new Proxy(dataset, {
        set(target, prop, value) {
          target[prop] = String(value);
          if (prop === 'rop2MenuPaint' && value) {
            menuPaintedSnaps.push(JSON.parse(String(value)));
          }
          return true;
        },
      }),
    },
    document: { getElementById: () => null },
    renderer: { ctx: dummyCtx },
    get rop2GameStarted() { return started; },
    set rop2GameStarted(v) { started = v; },
    rop2KeyLatch: latch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2Menu: menu,
    rop2MenuOpt: null,
    rop2MenuSaveRunner: null,
    rop2MenuLastResolvedCell: null,
    rop2MenuAnimPending: false,
    rop2MenuTouchBusy: false,
    rop2MenuOpenLast: false,
    rop2MenuClosedRepaintPending: false,
    rop2FirstDrawPending: false,
    rop2PrevWait: null,
    rop2SessionTickedThisSlice: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2Mini: null,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldOkDue: false,
    rop2OptOverlay: null,
    rop2Qm: { open: false },
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2CollectionHub: collectionHub,
    rop2Session: session,
    rop2Hud: { eventZones: {}, eventZonesOf: () => ({}) },
    ROP2_DRAW_BACK: { ...ROP2_DRAW_BACK },
    ROP2_MENU_BOTTOM,
    ROP2_MENU_GEOMETRY,
    rop2DrawBackStep,
    describeRoP2MenuDraw,
    validateRoP2MenuAssets,
    paintRoP2Menu: (ctxArg, opsArg, assetsArg) => {
      for (const d of opsArg.draws) {
        if (d.kind === 'cancel-band' || d.kind === 'cancel-label' || d.kind === 'rect' || d.kind === 'sprite-anchor') {
          timeline.push(`draw:${d.kind}`);
        }
      }
      return paintRoP2Menu(ctxArg, opsArg, assetsArg);
    },
    roP2MenuBandAudit,
    roP2MenuText,
    roP2ProfilePortraitAction,
    resolveRoP2MenuAction,
    getSwitchKeyword,
    getSwitchChar,
    keywordSwitchEnabled,
    markKeywordReadOpen,
    markProfileReadOpen,
    initUseData,
    createRoP2Options,
    synchOptions,
    ifChangeThenSave,
    persistRoP2Profile: () => {},
    ensureRoP2MenuArt: async () => art,
    ensureRoP2KeywordImage: async () => null,
    getRoP2FrameSliceMs: () => 50,
    installRoP2DefaultFrameRate: () => {},
    rop2VmFn: (fnName) => session[fnName] ?? (() => {}),
    rop2EventTouchFrameHead: () => {},
    rop2AccrueInheritedMenuPlaytime: () => {},
    rop2QuickMenuArtBlocked: () => false,
    rop2WorldNavStale: () => false,
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2PollRoomTimerAfterInput: () => false,
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => {},
    rop2PublishWaitState: () => {},
    publishRoP2BandAudit: () => {},
    syncRoP2DialoguePaging: () => {},
    drainRoP2Audio: () => {},
    rop2MenuOptValues: () => [1, 1, 1, 4, 0, 1, 0, 0],
    rop2KeywordAccessBytes: () => [...game.keywordAccess],
    rop2ProfileSwitchOf: () => 0,
    rop2EventOwnsTouch: () => false,
    rop2QuickMenuTap: () => false,
    rop2QmPublish: () => {},
    paintRoP2Overlays: () => {},
    rop2RepaintAfterTap: () => enqueueRepaint(() => sandbox.rop2RepaintNow({ scheduled: false })),
    rop2RepaintScheduled: () => enqueueRepaint(() => sandbox.rop2RepaintNow({ scheduled: true })),
    rop2Host: {
      audio: { noteGesture() {}, handle() {} },
      title: {
        status: () => ({ mounted: true, phase: 'menu' }),
        tick() {},
        paint() {},
        paintMenuFrameBack() {},
        handlePointer: () => 'none',
      },
      select: { tick() {}, paint() {}, invalidate() {} },
      acquisition: { tick() {}, paint() {} },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
      saves: { markMustRead() {}, reloadTitleRun() {} },
    },
    rop2: {
      session,
      content,
      pack2: {
        manifest: {},
        scenario: {
          byScene: new Map([[0, { header: { b7: 5, scene: 0 } }]]),
        },
      },
      dialogueInputBlocked: () => false,
      isScenePaintPending: () => false,
      tickGameFrameSitu: () => false,
      advanceRoomTick: () => false,
      primeFrameArt: () => {},
      noteDialogueArt: () => {},
      takeRoomCursorOkDone: () => false,
      roomCursorOkBusy: () => false,
      renderRoom: async () => ({
        mapId: 0, spritesDrawn: 0, partsDrawn: 0, bgW: 240, bgH: 400,
        mapDeleted: false, mapFade: 0, camFx: null, fx: null, cellsAdvanced: 0,
      }),
      routeGameMenuCharRoster: () => [0],
      notebookModel: () => null,
    },
  };

  const fnNames = [
    'rop2MiniMapExtras',
    'syncRoP2MenuChrome',
    'rop2MenuScheduledStep',
    'applyRoP2MenuItemEffects',
    'executeRoP2MenuIntent',
    'renderRoP2MenuFrame',
    'rop2RepaintNow',
    'rop2MenuRenderTailTouch',
    'rop2MenuTouchFrame',
    'rop2PreGameTouchFrameHead',
    'rop2CollectionTouchRenderTail',
    'syncRoP2SurfaceTransitions',
    'rop2PaintFrame',
    'rop2GameSlice',
    'routeRoP2LogicalTap',
  ];
  const extracted = extractFunctions(appSrc, fnNames);
  vm.runInNewContext(
    `${extracted.join('\n\n')}
    this.routeRoP2LogicalTap = routeRoP2LogicalTap;
    this.rop2GameSlice = rop2GameSlice;
    this.rop2PaintFrame = rop2PaintFrame;
    this.rop2RepaintNow = rop2RepaintNow;
    this.renderRoP2MenuFrame = renderRoP2MenuFrame;`,
    sandbox,
  );

  return {
    sandbox,
    dataset,
    latch,
    game,
    menu,
    collectionHub,
    timeline,
    collectionPaintedCursors,
    menuPaintedSnaps,
    async tap(x, y) {
      await sandbox.routeRoP2LogicalTap(x, y);
    },
    async stepOwnerFrame() {
      sandbox.rop2GameSlice(50);
      sandbox.rop2PaintFrame({ scheduled: true });
      await repaintChain;
    },
  };
}

test('S12-01 Collection EndMenu_Render @0x73944 draws old cursor at @0x73a44 before consuming cell-1 tap at @0x73a4c-0x73a68', async () => {
  const h = buildHostHarness({ gameStarted: false });
  assert.equal(h.collectionHub.mount(), true);
  assert.equal(h.collectionHub.handleKey('OK'), 'endmenu:open');
  assert.equal(h.collectionHub.status().view, 'endmenu');
  assert.equal(h.collectionHub.status().sel, 0);

  // Store tap on cell 1 at (52, 174) while cell 0 is selected.
  await h.tap(52, 174);
  assert.equal(h.dataset.rop2SoftkeyTap, '52,174:title:touch-pending');
  assert.equal(h.collectionHub.status().sel, 0, 'selection stays 0 before the owner frame');

  // Frame 1 (tap-consumption frame): EndMenu_drawBg paints cursor 0 first, then EndMenu_checkTouchPoint moves sel -> 1.
  await h.stepOwnerFrame();
  assert.deepEqual(h.collectionPaintedCursors, [0], 'tap-consumption frame must paint prior cursor 0');
  assert.equal(h.collectionHub.status().sel, 1, 'EndMenu_checkTouchPoint updates cursor to 1 after painting');
  assert.equal(h.dataset.rop2SoftkeyTap, '52,174:collection:move');
  assert.equal(h.collectionHub.status().touchPending, false, 'MainFrame_initTouchPoint @0x5be94 clears latch after touch');

  // Frame 2: next scheduled render paints the updated cursor 1.
  await h.stepOwnerFrame();
  assert.deepEqual(h.collectionPaintedCursors, [0, 1], 'painted_cursors=[0, 1] across the tap frame and next frame');
});

test('S12-01 KeywordMenu_Render @0x5a830 resets _keyWordTab at @0x5a84c-0x5a858 before consuming equal-cell tap at @0x5a894-0x5a8b0', async () => {
  // Shipped SCR_M_00 F25 op73 grants tutorial keywords 0..6 (category 3) at switch 2.
  const h = buildHostHarness({
    gameStarted: true,
    kwAccess: [0, 0, 0, 2],
    grantedKeywords: [0, 1, 2, 3, 4, 5, 6],
  });
  h.menu.syncExternal({ inGame: true, kwAccess: [0, 0, 0, 2] });
  h.menu.open(2);
  // Enter accessible tutorial category 3 via the real category strip (0 -> left -> 3 -> OK).
  h.menu.key('up');
  h.menu.key('left');
  h.menu.key('OK');
  assert.equal(h.menu.snapshot().cat, 3);
  assert.equal(h.menu.snapshot().kwTab, 0);
  assert.equal(h.menu.snapshot().sel, 0);

  // UP on first row sets _keyWordTab = 1 (@0x5ae34).
  const upRes = h.menu.key('up');
  assert.equal(upRes.verdict, 'move');
  assert.equal(h.menu.snapshot().kwTab, 1);

  // Before the next owner frame, tap the selected cell 0 at (30, 174).
  await h.tap(30, 174);
  assert.equal(h.dataset.rop2SoftkeyTap, '30,174:menu:touch-pending');

  // Scheduled owner frame: KeywordMenu_Render clears kwTab=0 before drawing and before checkTouchPoint,
  // so the equal-cell tap opens KeywordDscMenu instead of merely clearing focus.
  await h.stepOwnerFrame();
  assert.equal(h.menuPaintedSnaps.length, 1);
  assert.equal(h.menuPaintedSnaps[0].tabKey, 'keyword', 'frame draws KeywordMenu before touch opens KeywordDscMenu');
  assert.equal(h.menuPaintedSnaps[0].meta.kwTab, 0, 'prologue cleared kwTab before KeywordMenu_drawBg');
  assert.equal(h.menu.snapshot().sub, 'keyword-dsc', 'post-prologue equal-cell tap opens KeywordDscMenu (@0x59410)');
  assert.equal(h.dataset.rop2SoftkeyTap, '30,174:menu-kw-cell');
  // In-game KeywordMenu orders switch-2 entries descending ([6, 5, 4, 3, 2, 1, 0]), so cell 0 is keyword 6.
  assert.equal(getSwitchKeyword(h.game, 6), 3, 'KeywordDscMenu_selectKeyword @0x58ebc marks cell-0 keyword 6 read');
});

test('S12-01 MiniMap_Render @0x495a8 draws cancel (@0x497ec) before touch (@0x497f0/0x498e0) and MAP overlay (@0x49894/@0x498d8) after touch', async () => {
  const h = buildHostHarness({ gameStarted: true });
  h.menu.open(3);
  assert.equal(h.menu.snapshot().overview, false);
  assert.equal(h.menu.snapshot().tab, 3);

  // 1) Non-leaving tap on MiniMap body (120, 220): cancel precedes touch; highlight rect + MAP sprite follow touch.
  h.timeline.length = 0;
  await h.tap(120, 220);
  await h.stepOwnerFrame();
  assert.deepEqual(
    h.timeline,
    ['draw:cancel-band', 'draw:cancel-label', 'touch:120,220', 'draw:rect', 'draw:sprite-anchor'],
    'MiniMap_Render @0x497ec..0x498d8: drawCancel -> checkTouchPoint -> highlight rect -> SP_drawSprite(MAP)',
  );
  assert.equal(h.menu.snapshot().overview, false);

  // 2) Cancel tap (120, 395): drawCancel precedes touch; MiniMap_KeyPressed(-16) @0x47a64 installs GameMenu
  //    and MiniMap_FreeRes @0x46f18 zeros _cSprMiniMap[0] (UM_knlFree @0x75f84), skipping post-touch MAP draw.
  h.timeline.length = 0;
  h.menuPaintedSnaps.length = 0;
  await h.tap(120, 395);
  await h.stepOwnerFrame();
  assert.deepEqual(
    h.timeline,
    ['draw:cancel-band', 'draw:cancel-label', 'touch:120,395'],
    'cancel tap runs after drawCancel and frees _cSprMiniMap (@0x497fc-0x49810 skips @0x49894/@0x498d8)',
  );
  assert.equal(h.menuPaintedSnaps[0].tabKey, 'map', 'cancel-consumption frame still painted MiniMap pre-touch body');
  assert.equal(h.menu.snapshot().overview, true, 'owner after MiniMap cancel touch is GameMenu overview');
});
