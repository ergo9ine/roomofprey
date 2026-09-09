/**
 * Surface S12 Round 2 — S12-02 (reproduce-original):
 *   - KeywordMenu_Render @0x5a830: 0x5a84c-0x5a858 unconditionally clears
 *     nonzero _keyWordTab before KeywordMenu_drawBg @0x5a87c on every render.
 *   - MainFrame_KeyPressed @0x5b834: dispatches nBASE_KeyPressed @0x5b84c and
 *     returns @0x5b850 without calling Render.
 *
 * Therefore pressing UP on row 0 of KeywordMenu sets _keyWordTab = 1 in the
 * between-frame window, performs no immediate key-triggered paint, and the
 * next scheduled owner frame resets _keyWordTab = 0 before drawing — never
 * exposing kw-tab-cursor or the category-focused footer on screen.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';

import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';
import { createRoP2NativeMenu, resolveRoP2MenuAction, roP2ProfilePortraitAction } from '../src/ui/rop2/menu.js';
import { rop2BrowserKeyIntent } from '../src/ui/rop2/keys.js';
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
const APP_SRC = fs.readFileSync(new URL('src/app.js', ROOT), 'utf8');
const APP_AST = parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module' });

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

function extractFunctions(names) {
  const wanted = new Set(names);
  const found = new Map();
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id && wanted.has(node.id.name) && !found.has(node.id.name)) {
      found.set(node.id.name, APP_SRC.slice(node.start, node.end));
    }
    for (const key of Object.keys(node)) {
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) walk(item);
      } else if (child && typeof child.type === 'string') {
        walk(child);
      }
    }
  }
  walk(APP_AST);
  for (const name of names) {
    assert.ok(found.has(name), `missing function ${name} in src/app.js`);
  }
  return names.map((n) => found.get(n)).join('\n\n');
}

function extractMenuKeyListenerSource() {
  let listenerSrc = null;
  function walk(node) {
    if (!node || typeof node !== 'object' || listenerSrc) return;
    if (
      node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown'
    ) {
      const raw = APP_SRC.slice(node.arguments[1].start, node.arguments[1].end);
      if (raw.includes('rop2MenuTapQueue.push')) {
        listenerSrc = raw;
        return;
      }
    }
    for (const key of Object.keys(node)) {
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) walk(item);
      } else if (child && typeof child.type === 'string') {
        walk(child);
      }
    }
  }
  walk(APP_AST);
  assert.ok(listenerSrc, 'missing menu keydown listener in src/app.js');
  return listenerSrc;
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

function buildMenuKeyHarness() {
  const dataset = {};
  const latch = createRoP2KeyLatch();
  const dummyCtx = makeDummyCtx();
  const art = buildMenuArt();
  const capturedOps = [];
  const menuPaintedSnaps = [];

  // Shipped SCR_M_00 F25 op73 grants tutorial keywords 0..6 (category 3) at switch 2.
  const game = Object.assign(createGameState(), {
    collSwitch: 0,
    showHero: 0x0101,
    keywordAccess: [0, 0, 0, 2],
    useDataChar: 0,
    heroChar: 0,
  });
  for (const id of [0, 1, 2, 3, 4, 5, 6]) {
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

  let repaintChain = Promise.resolve();
  const enqueueRepaint = (fn) => {
    repaintChain = repaintChain.then(fn, fn);
    return repaintChain;
  };

  const rop2MenuTapQueue = [];
  let tapQueueDraining = false;
  let tapQueueIdle = Promise.resolve();
  function drainRoP2MenuTapQueue() {
    if (tapQueueDraining) return;
    tapQueueDraining = true;
    tapQueueIdle = (async () => {
      try {
        while (rop2MenuTapQueue.length > 0) {
          const step = rop2MenuTapQueue.shift();
          await step();
        }
      } finally {
        tapQueueDraining = false;
      }
    })();
  }

  const sandbox = {
    Set, Map, Array, String, Number, Boolean, JSON, Math, Date, Promise, Error, Uint8Array,
    INSPECT: false,
    gate: { isCurrent: () => true },
    token: 1,
    rop2InputLive: () => true,
    rop2SoftkeyStarted: true,
    rop2MenuKeyConsumed: false,
    rop2BrowserKeyIntent,
    rop2MenuTapQueue,
    drainRoP2MenuTapQueue,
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
    rop2GameStarted: true,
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
    rop2CollectionHub: { status: () => ({ mounted: false, artPending: false }), tick() {} },
    rop2Session: session,
    rop2Hud: { eventZones: {}, eventZonesOf: () => ({}) },
    ROP2_DRAW_BACK: { ...ROP2_DRAW_BACK },
    ROP2_MENU_BOTTOM,
    ROP2_MENU_GEOMETRY,
    rop2DrawBackStep,
    describeRoP2MenuDraw: (...args) => {
      const ops = describeRoP2MenuDraw(...args);
      capturedOps.push(ops);
      return ops;
    },
    validateRoP2MenuAssets,
    paintRoP2Menu,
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
      title: { status: () => ({ mounted: false, phase: 'menu' }), tick() {}, paint() {}, paintMenuFrameBack() {} },
      select: { tick() {}, paint() {}, invalidate() {} },
      acquisition: { tick() {}, paint() {} },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
      saves: { markMustRead() {}, reloadTitleRun() {} },
    },
    rop2: {
      session,
      content,
      pack2: { manifest: {}, scenario: { byScene: new Map([[0, { header: { b7: 5, scene: 0 } }]]) } },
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
    'rop2SyncMenuOptLeaf',
    'applyRoP2MenuItemEffects',
    'writeRoP2MenuBag',
    'executeRoP2MenuIntent',
    'renderRoP2MenuFrame',
    'rop2MenuRenderTailTouch',
    'rop2MenuTouchFrame',
    'rop2PreGameTouchFrameHead',
    'rop2CollectionTouchRenderTail',
    'syncRoP2SurfaceTransitions',
    'rop2PaintFrame',
    'rop2RepaintNow',
    'rop2GameSlice',
  ].filter((name) => APP_SRC.includes(`function ${name}`));
  vm.createContext(sandbox);
  vm.runInContext(extractFunctions(fnNames), sandbox);
  const keyListener = vm.runInContext(`(${extractMenuKeyListenerSource()})`, sandbox);

  async function pressKey(key) {
    keyListener({ key, preventDefault() {} });
    await tapQueueIdle;
    await repaintChain;
  }

  async function stepOwnerFrame(dtMs = 50) {
    sandbox.rop2GameSlice(dtMs);
    await repaintChain;
  }

  return {
    sandbox,
    dataset,
    menu,
    capturedOps,
    menuPaintedSnaps,
    pressKey,
    stepOwnerFrame,
  };
}

test('S12-02 UP on first KeywordMenu row never triggers a key-only paint exposing kw-tab-cursor (MainFrame_KeyPressed @0x5b834 & KeywordMenu_Render @0x5a830)', async () => {
  const h = buildMenuKeyHarness();
  h.menu.syncExternal({ inGame: true, kwAccess: [0, 0, 0, 2] });
  h.menu.open(2);

  // Move to accessible tutorial category 3 via between-frame UP + LEFT, then scheduled frame.
  await h.pressKey('ArrowUp');
  await h.pressKey('ArrowLeft');
  assert.equal(h.menu.snapshot().cat, 3);
  await h.stepOwnerFrame();
  assert.equal(h.menu.snapshot().kwTab, 0);
  assert.equal(h.menu.snapshot().sel, 0);

  h.capturedOps.length = 0;
  h.menuPaintedSnaps.length = 0;

  // Press UP on row 0 of tutorial category 3: KeywordMenu_KeyPressed @0x5ae34 sets _keyWordTab = 1,
  // while MainFrame_KeyPressed @0x5b834 performs no render.
  await h.pressKey('ArrowUp');
  assert.equal(h.dataset.rop2SoftkeyTap, 'key:up:move');
  assert.equal(h.menu.snapshot().kwTab, 1, 'UP sets internal _keyWordTab = 1 before the next owner frame');
  assert.equal(h.capturedOps.length, 0, 'MainFrame_KeyPressed @0x5b834 must not trigger an immediate menu render');
  assert.equal(h.menuPaintedSnaps.length, 0, 'no unscheduled rop2MenuPaint emitted on keydown');

  // Next scheduled menu frame: KeywordMenu_Render @0x5a84c-0x5a858 resets _keyWordTab = 0 before KeywordMenu_drawBg @0x5a87c.
  await h.stepOwnerFrame();
  assert.equal(h.capturedOps.length, 1, 'next scheduled menu frame renders once');
  const ops = h.capturedOps[0];
  assert.equal(h.menuPaintedSnaps[0].meta.kwTab, 0, 'rendered KeywordMenu frame has kwTab === 0');
  assert.equal(
    ops.draws.some((d) => d.kind === 'kw-tab-cursor'),
    false,
    'KeywordMenu_drawBg @0x5a87c never draws kw-tab-cursor after UP',
  );
  // Selected keyword 6 subject stands in the footer instead of the category-focused caption.
  const kw6Subject = content.keywords.find((k) => k.id === 6)?.subject;
  assert.ok(kw6Subject, 'shipped tutorial keyword 6 has a subject');
  assert.equal(
    ops.draws.some((d) => d.kind === 'num-title' && d.text === kw6Subject),
    true,
    'ordinary selected-keyword footer stands instead of category-focus footer',
  );
});

test('S12-02 beginRender unconditionally clears _keyWordTab even on unscheduled render calls (KeywordMenu_Render @0x5a84c-0x5a858)', async () => {
  const h = buildMenuKeyHarness();
  h.menu.syncExternal({ inGame: true, kwAccess: [0, 0, 0, 2] });
  h.menu.open(2);
  h.menu.key('up');
  h.menu.key('left');
  h.menu.key('OK');
  assert.equal(h.menu.snapshot().cat, 3);

  h.menu.key('up');
  assert.equal(h.menu.snapshot().kwTab, 1);

  h.capturedOps.length = 0;
  await h.sandbox.renderRoP2MenuFrame({ scheduled: false });
  assert.equal(h.menu.snapshot().kwTab, 0, 'KeywordMenu_Render @0x5a84c-0x5a858 clears kwTab unconditionally');
  assert.equal(h.capturedOps.length, 1);
  assert.equal(
    h.capturedOps[0].draws.some((d) => d.kind === 'kw-tab-cursor'),
    false,
    'even an unscheduled renderRoP2MenuFrame never draws kw-tab-cursor',
  );
});
