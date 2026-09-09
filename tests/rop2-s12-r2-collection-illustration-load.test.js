/**
 * Surface S12 Round 2 — S12-03:
 *   - KeywordDscMenu_KeyPressed @0x5af10: calls KeywordDscMenu_loadKeywordImg
 *     @0x593b8 synchronously at 0x5afec; only after GM_LoadImage("ic/IMG_CU_%02d")
 *     @0x593f4 returns do 0x5aff0-0x5aff4 set _isKeyImgShow = 1.
 *   - KeywordDscMenu_Render @0x5980c: the shown-image arm 0x59984-0x59af4 draws
 *     the P80 black wash, centered loaded image at (64, 144), four #262e21
 *     119x3 / 3x119 border strips, and the open hint CMENU[13] together on the
 *     very first shown frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';

import { loadManifest } from '../src/resources/assets.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';
import { rop2KeyIntent, rop2NativeKeyForBrowserKey } from '../src/ui/rop2/keys.js';
import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { createGameState, setSwitchKeyword } from '../src/game/state.js';
import { ROP2_DRAW_BACK, rop2DrawBackStep } from '../src/render/rop2/menu.js';

const ROOT = new URL('../', import.meta.url);
const APP_SRC = fs.readFileSync(new URL('src/app.js', ROOT), 'utf8');
const APP_AST = parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module' });

const manifest = loadManifest(JSON.parse(fs.readFileSync(new URL('public/assets2/manifest.json', ROOT), 'utf8')));
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('public/assets2/content.json', ROOT), 'utf8')));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets2/sprites.json', ROOT), 'utf8'));

function loadSprite(name) {
  const rec = spritesJson.sprites.find((s) => s.name === name);
  assert.ok(rec, `missing sprite ${name} in public/assets2/sprites.json`);
  return parseSpriteRecord(Buffer.from(rec.payloadHex, 'hex'), name);
}

const SPR_GM_T = loadSprite('s/SPR_GM_T');
const SPR_M_SUB = loadSprite('s/SPR_M_SUB');

function extractFunctions(names) {
  const wanted = new Set(names);
  const found = new Map();
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name && wanted.has(node.id.name) && !found.has(node.id.name)) {
      found.set(node.id.name, APP_SRC.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  }
  walk(APP_AST);
  for (const name of names) {
    assert.ok(found.has(name), `missing function ${name} in src/app.js`);
  }
  return names.map((n) => found.get(n)).join('\n\n');
}

function makeImg(w, h, tag = '') {
  return { width: w, height: h, tag, px: new Uint8ClampedArray(w * h * 4) };
}

function buildCollectionArt() {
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
  CMENU[11] = makeImg(9, 12, 'CMENU_11');
  CMENU[12] = makeImg(18, 12, 'CMENU_12_CLOSED');
  CMENU[13] = makeImg(18, 12, 'CMENU_13_OPEN');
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
    sprites: { GM_T: SPR_GM_T, M_SUB: SPR_M_SUB },
    spriteImages: {
      GM_T: Array.from({ length: 64 }, () => makeImg(64, 32)),
      M_SUB: Array.from({ length: 64 }, () => makeImg(64, 20)),
    },
    font: {
      font: {},
      layout: (text) => ({ pages: [{ lines: [{ items: [{ char: String(text ?? '') }] }] }] }),
      drawPage: () => {},
    },
    makeTemp: (w, h) => {
      const ctx = makeRecordingCtx(w, h);
      return { width: w, height: h, ctx, getContext: () => ctx };
    },
  };
}

function makeRecordingCtx(w = 240, h = 400) {
  const ops = [];
  const ctx = {
    canvas: { width: w, height: h },
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    ops,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect(x, y, rw, rh) {
      ops.push({ type: 'fillRect', x, y, w: rw, h: rh, fillStyle: String(ctx.fillStyle), alpha: ctx.globalAlpha });
    },
    strokeRect() {},
    drawImage(img, x, y) {
      ops.push({ type: 'drawImage', tag: img?.tag ?? '', w: img?.width ?? 0, h: img?.height ?? 0, x, y });
    },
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
  return ctx;
}

function openKeyword9Detail(hub, kw9) {
  assert.equal(hub.mount(), true);
  // Collection main rows: 0=endings, 1=chars, 2=keywords -> open keywords.
  hub.handleKey('down');
  hub.handleKey('down');
  hub.handleKey('OK');
  // Switch to keyword9's category if needed, then step to keyword9 and open detail.
  const catIds = content.keywords.filter((k) => k.category === kw9.category).map((k) => k.id);
  const idxInCat = catIds.indexOf(9);
  assert.ok(idxInCat >= 0, 'keyword 9 present in its category');
  if (kw9.category !== 0) {
    hub.handleKey('up'); // tab strip
    for (let c = 0; c < kw9.category; c += 1) hub.handleKey('right');
    hub.handleKey('OK');
  }
  for (let i = 0; i < idxInCat; i += 1) hub.handleKey('right');
  assert.equal(hub.handleKey('OK'), 'detail:open');
}

test('S12-03 Collection keyword9 illustration waits for cached loadImage Promise before setting shown flag or drawing wash (KeywordDscMenu_KeyPressed @0x5af10 & KeywordDscMenu_Render @0x5980c)', async () => {
  const kw9 = content.keywordById.get(9);
  assert.ok(kw9, 'shipped keyword 9 exists');
  assert.equal(kw9.imgIdx, 1, 'keyword 9 uses ic/IMG_CU_01');
  const cu01Rec = manifest.recordByName.get('ic/IMG_CU_01');
  assert.ok(cu01Rec, 'manifest contains ic/IMG_CU_01');
  const cu01Meta = manifest.imageById.get(cu01Rec.imageIds[0]);
  assert.equal(cu01Meta.width, 113);
  assert.equal(cu01Meta.height, 113);

  let loadCalls = 0;
  const loadedPic = makeImg(cu01Meta.width, cu01Meta.height, 'IMG_CU_01');
  const loaderSandbox = {
    Map, Promise, String,
    rop2HubKwImages: new Map(),
    rop2: { pack2: { manifest } },
    renderer: {
      loadImage: (src, format) => {
        loadCalls += 1;
        assert.ok(src, `expected image src, got ${String(src)} (${String(format)})`);
        return Promise.resolve(loadedPic);
      },
    },
  };
  vm.createContext(loaderSandbox);
  vm.runInContext(extractFunctions(['rop2HubKwImage']), loaderSandbox);

  const game = createGameState();
  setSwitchKeyword(game, 9, 2); // acquired via SCR_M_00 F16/F18 op72[9, 2]
  const recCtx = makeRecordingCtx();
  const art = buildCollectionArt();
  const dataset = {};
  const latch = createRoP2KeyLatch();

  const hub = createRoP2CollectionHubAdapter({
    ctx: recCtx,
    publish(k, v) { dataset[k] = String(v); },
    content: () => content,
    assets: () => art,
    kwImage: (idx) => loaderSandbox.rop2HubKwImage(idx),
    globalFrame: () => 20,
    session: {
      saveGameState: () => game,
      saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
      collectionMainFrame: () => 20,
    },
    keyLatch: latch,
    onClearTouchPoint: () => rop2TakeTouchPoint(latch),
  });

  openKeyword9Detail(hub, kw9);

  // Tap the illustration corner (10, 393) -> KeywordDscMenu_KeyPressed('0') @0x5af10.
  assert.equal(hub.handlePointer(10, 393), 'kw-img:open');
  hub.clearTouchLatch?.();
  assert.equal(loadCalls, 1, 'KeywordDscMenu_loadKeywordImg @0x593b8 loads ic/IMG_CU_01 once');

  // Synchronously BEFORE the Promise microtask settles: _isKeyImgShow must still be 0!
  recCtx.ops.length = 0;
  hub.paint();
  const preResolvePicDraws = recCtx.ops.filter((op) => op.type === 'drawImage' && op.tag === 'IMG_CU_01');
  const preResolveOpenHints = recCtx.ops.filter((op) => op.type === 'drawImage' && op.tag === 'CMENU_13_OPEN');
  assert.equal(preResolvePicDraws.length, 0);
  assert.equal(preResolveOpenHints.length, 0, 'synchronous pre-resolve paint must not show open-illustration hint without picture');
  assert.equal(hub.status().kwImg, null, '_isKeyImgShow stays unset while loadKeywordImg is in flight (@0x5afec)');
  assert.equal(hub.status().artPending, true, 'artPending reports in-flight illustration load');
  // The closing CLR arrives while GM_LoadImage is still in flight. Native
  // queues it on the GL thread; it runs only after 0x5aff4 sets show=1.
  assert.equal(hub.handleKey('CLR'), 'kw-img:queued', 'the closing CLR waits behind the load');
  assert.equal(hub.status().view, 'detail', 'the queued CLR has not been applied yet');
  assert.equal(hub.status().kwImg, null);

  // Let the already-resolved loadImage Promise microtasks settle -> 0x5aff0-0x5aff4 sets _isKeyImgShow = 1,
  // then the GL FIFO delivers the queued CLR through the shown-image arm @0x5af48: show=0 + leave detail.
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(hub.status().artPending, false);
  assert.equal(hub.status().kwImg, null, 'the queued CLR closed the illustration after it was shown (@0x5af48/0x5af54)');
  assert.equal(hub.status().view, 'detail', 'the shown-image arm releases only the image, not the detail');

  // Re-open the cached illustration for the first-shown-frame paint checks.
  assert.equal(hub.handleKey('0'), 'kw-img:open');
  assert.equal(loadCalls, 1, 'cached ic/IMG_CU_01 is not reloaded');

  // First shown frame: P80 wash + centered 113x113 picture at (64, 144) + four #262e21 border strips + CMENU[13].
  recCtx.ops.length = 0;
  hub.paint();
  const firstShownPics = recCtx.ops.filter((op) => op.type === 'drawImage' && op.tag === 'IMG_CU_01');
  assert.equal(firstShownPics.length, 1, 'very first shown frame draws ic/IMG_CU_01');
  assert.equal(firstShownPics[0].x, 64, 'centered X = 120 - (113 >> 1) = 64 (@0x59a74)');
  assert.equal(firstShownPics[0].y, 144, 'centered Y = 200 - (113 >> 1) = 144 (@0x59a74)');
  const borders = recCtx.ops.filter(
    (op) => op.type === 'fillRect' && ((op.w === 119 && op.h === 3) || (op.w === 3 && op.h === 119)),
  );
  assert.deepEqual(
    borders.map(({ x, y, w, h }) => [x, y, w, h]),
    [
      [61, 141, 119, 3],
      [61, 141, 3, 119],
      [177, 141, 3, 119],
      [61, 257, 119, 3],
    ],
    'four 119x3 / 3x119 #262e21 frame strips drawn with the picture (@0x59a78-0x59af4)',
  );
  assert.equal(
    recCtx.ops.some((op) => op.type === 'drawImage' && op.tag === 'CMENU_13_OPEN'),
    true,
    'open hint CMENU[13] appears with the picture',
  );

  // Subsequent close + re-open uses the populated rop2HubKwImages cache synchronously with zero extra loads.
  assert.equal(hub.handleKey('CLR'), 'kw-img:close');
  assert.equal(hub.handleKey('0'), 'kw-img:open');
  assert.equal(loadCalls, 1, 'cached ic/IMG_CU_01 is not reloaded');
  assert.equal(hub.status().kwImg, 1, 'cached re-open sets kwImg synchronously');
});

test('S12-03 Host frame owner holds previous complete Collection frame while illustration load is pending', async () => {
  const kw9 = content.keywordById.get(9);
  const cu01Rec = manifest.recordByName.get('ic/IMG_CU_01');
  const cu01Meta = manifest.imageById.get(cu01Rec.imageIds[0]);

  let resolveLoad = null;
  let loadCalls = 0;
  const dataset = {};
  const latch = createRoP2KeyLatch();
  const recCtx = makeRecordingCtx();
  const art = buildCollectionArt();
  const game = createGameState();
  setSwitchKeyword(game, 9, 2);

  let frameCounter = 30;
  const session = {
    mapId: 0,
    rop2RoomId: 0,
    wait: null,
    funcQueue: [],
    effects: [],
    game,
    get gameFrameCount() { return frameCounter; },
    snapshot: () => ({ mapId: 0, wait: null, queue: [], inventory: [], error: null }),
    stepMainFrame: () => { frameCounter += 1; },
    saveGameState: () => game,
    saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
    collectionMainFrame: () => frameCounter,
  };

  const sandbox = {
    Map, Set, Array, String, Number, Boolean, JSON, Math, Date, Promise, Error, Uint8Array,
    gate: { isCurrent: () => true },
    token: 1,
    rop2HubKwImages: new Map(),
    rop2GameStarted: false,
    rop2KeyLatch: latch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2OptOverlay: null,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2SessionTickedThisSlice: false,
    ROP2_DRAW_BACK: { ...ROP2_DRAW_BACK },
    rop2DrawBackStep,
    getRoP2FrameSliceMs: () => 50,
    rop2VmFn: (fnName) => session[fnName] ?? (() => {}),
    rop2EventTouchFrameHead: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => {},
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    paintRoP2Overlays: () => {},
    rop2Hud: { eventZones: {}, eventZonesOf: () => ({}) },
    document: { getElementById: () => null },
    canvas: { width: 240, height: 400, dataset },
    renderer: {
      ctx: recCtx,
      loadImage: () => {
        loadCalls += 1;
        return new Promise((res) => { resolveLoad = res; });
      },
    },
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
    },
    rop2: {
      session,
      content,
      pack2: { manifest },
      dialogueInputBlocked: () => false,
    },
  };
  vm.createContext(sandbox);
  const hostFnNames = [
    'rop2HubKwImage',
    'rop2PreGameTouchFrameHead',
    'rop2CollectionTouchRenderTail',
    'rop2PaintFrame',
    'rop2GameSlice',
    'routeRoP2LogicalTap',
  ].filter((name) => APP_SRC.includes(`function ${name}`));
  vm.runInContext(extractFunctions(hostFnNames), sandbox);

  let hubPaints = 0;
  const rawHub = createRoP2CollectionHubAdapter({
    ctx: recCtx,
    publish(k, v) { dataset[k] = String(v); },
    content: () => content,
    assets: () => art,
    kwImage: (idx) => sandbox.rop2HubKwImage(idx),
    globalFrame: () => frameCounter,
    session,
    keyLatch: latch,
    onClearTouchPoint: () => rop2TakeTouchPoint(latch),
  });
  sandbox.rop2CollectionHub = {
    ...rawHub,
    paint() {
      hubPaints += 1;
      return rawHub.paint();
    },
  };

  openKeyword9Detail(rawHub, kw9);

  // Store tap on illustration corner (10, 393), then step Owner Frame 1:
  // Frame 1 paints normal KeywordDsc detail first, then render-tail touch starts ic/IMG_CU_01 load.
  await sandbox.routeRoP2LogicalTap(10, 393);
  sandbox.rop2GameSlice(50);
  sandbox.rop2PaintFrame({ scheduled: true });
  assert.equal(hubPaints, 1, 'Frame 1 painted complete prior detail frame before starting load');
  assert.equal(loadCalls, 1);
  assert.equal(rawHub.status().artPending, true);
  assert.equal(rawHub.status().kwImg, null);

  // Owner Frame 2 arrives while loadImage is still pending: the previous
  // complete frame stands, and the press is stored in the MainFrame latch for
  // the first menu frame that can paint (native GL FIFO: delivered after the
  // synchronous KeywordDscMenu_loadKeywordImg @0x593b8 returns).
  await sandbox.routeRoP2LogicalTap(120, 200);
  assert.equal(dataset.rop2SoftkeyTap, '120,200:title:touch-pending');
  assert.deepEqual(latch.touch, { x: 120, y: 200 }, 'the tap waits in the latch, not dropped');
  sandbox.rop2GameSlice(50);
  sandbox.rop2PaintFrame({ scheduled: true });
  assert.equal(hubPaints, 1, 'no partial/wash-only Collection repaint while illustration load is pending');

  // Resolve loadImage -> next scheduled frame paints picture + border + wash
  // together, then its render tail delivers the stored tap to the shown image
  // (@0x5af28..0x5af58) and closes it.
  resolveLoad(makeImg(cu01Meta.width, cu01Meta.height, 'IMG_CU_01'));
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(rawHub.status().artPending, false);
  assert.equal(rawHub.status().kwImg, 1);

  recCtx.ops.length = 0;
  sandbox.rop2GameSlice(50);
  sandbox.rop2PaintFrame({ scheduled: true });
  assert.equal(hubPaints, 2);
  const shownPics = recCtx.ops.filter((op) => op.type === 'drawImage' && op.tag === 'IMG_CU_01');
  assert.equal(shownPics.length, 1, 'first shown owner frame draws ic/IMG_CU_01');
  assert.equal(shownPics[0].x, 64);
  assert.equal(shownPics[0].y, 144);
  assert.equal(latch.touch, null, 'the frame-tail consumed the stored tap');
  assert.equal(rawHub.status().kwImg, null, 'the stored tap closed the shown illustration');
  assert.equal(rawHub.status().view, 'detail', 'the shown-image arm keeps the detail open');
});

/** The production pack-2 keydown listener that owns the Collection hub. */
function collectionKeydownListenerCode() {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown') {
      const code = APP_SRC.slice(node.arguments[1].start, node.arguments[1].end);
      if (code.includes('rop2CollectionHub.handleKey')) found = code;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  APP_AST.body.forEach(walk);
  assert.ok(found, 'the pack-2 keydown listener with the Collection owner exists');
  return found;
}

test('S22-03 app.js keydown forwards the closing key while the illustration Promise is pending', () => {
  const calls = [];
  const dataset = {};
  const hub = {
    status: () => ({ mounted: true, artPending: true, kwImg: null }),
    handleKey: (key) => { calls.push(key); return 'kw-img:queued'; },
    handlePointer: () => 'none',
  };
  const scope = {
    rop2InputLive: () => true,
    gate: { isCurrent: () => true },
    token: 1,
    rop2Host: {
      audio: { noteGesture() {}, handle() {} },
      title: { handleKey: () => 'title:none' },
      acquisition: { handleKey: () => 'none' },
      select: { handleKey: () => 'none' },
      gameover: { handleKey: () => 'none' },
      credits: { handleKey: () => 'none' },
    },
    rop2MenuKeyConsumed: false,
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: false,
    rop2: { session: { snapshot: () => ({ error: null, wait: null, queue: [] }) } },
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    rop2DeferInput: () => {},
    rop2WorldSaveModalInput: () => false,
    rop2Qm: { open: false },
    rop2Mini: null,
    ROP2_GF_DEFERRED_KEYS: new Set(),
    ROP2_KEY: {},
    rop2KeyLatch: createRoP2KeyLatch(),
    rop2GameFrameOwnsKeys: () => false,
    rop2GameFrameKeyPressed: () => false,
    rop2WorldQuikSave: () => 'none',
    rop2WorldInputOpenAtIdle: () => false,
    rop2IdleCursorReset: () => 'none',
    rop2OpenQuickMenu: () => 'none',
    rop2SituOn: () => false,
    rop2IdleSituEvent: async () => 'none',
    rop2MovieSkipArm: async () => 'none',
    rop2CollectionHub: hub,
    rop2OptOverlay: null,
    rop2Hud: { eventZonesOf: () => ({}) },
    rop2SetTouchPoint: () => false,
    rop2EventOwnsTouch: () => false,
    rop2RepaintAfterTap: async () => {},
    rop2Status: () => {},
    canvas: { width: 240, height: 400, dataset },
  };
  const listener = new Function('scope', `with (scope) { return (${collectionKeydownListenerCode()}); }`)(scope);
  let prevented = 0;
  listener({ key: '0', target: null, preventDefault: () => { prevented += 1; }, stopPropagation: () => {} });
  assert.deepEqual(calls, ['0'], 'the closing key reaches the Collection adapter during art loading');
  assert.equal(prevented, 1, 'the key is consumed by the pack-2 owner');
  assert.equal(dataset.rop2SoftkeyTap, 'key:null:kw-img:queued');
});
