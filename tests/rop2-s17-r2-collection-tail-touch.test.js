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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';

import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';
import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { ROP2_DRAW_BACK, rop2DrawBackStep } from '../src/render/rop2/menu.js';
import { parseSpriteRecord, drawSpriteCell } from '../src/render/rop2/sprite.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP2Text, drawRoP2Page } from '../src/render/rop2/text.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const ROOT = new URL('../', import.meta.url);
const appSrc = fs.readFileSync(new URL('src/app.js', ROOT), 'utf8');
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
