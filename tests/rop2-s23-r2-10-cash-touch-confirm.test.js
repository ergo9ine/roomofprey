/** S23-10: Touch-confirmed purchase skips the state-2 connecting screen and
 *  renders state 37/38 (with item granted and saved) one 5 FPS period (200 ms)
 *  after the confirming frame; keyboard-confirmed purchase keeps its single
 *  connecting frame.
 *
 *  Native ground truth (libmidas_bridge.so + libroomofprey2.arm32):
 *   - Java_io_github_kimd0_modernroomofprey_NativeBridge_frame (@0x1a8870 ->
 *     runtime frame @0x1aa910): runs the guest loop callback (@0x1aa978), then
 *     checks the queued MTX flag [runtime+0xb60] (@0x1aa988), clears it
 *     (@0x1aa9c8), and calls nativeResultMTX(..., 0, 0) (@0x1aaa24..@0x1aaa40)
 *     in the SAME host frame.
 *   - NetMenu_checkTouchPoint @0x6a368 (states 31-35 arm @0x6a574, -5 posted at
 *     @0x6a640/@0x6a654) runs at the tail of NetMenu_Render (@0x6bca0) INSIDE
 *     the guest loop call: Network_Cash_Use @0x6a2a4 -> Network_Connect(1,item)
 *     @0x69fcc calls MyTimer_setFrameRateNet @0x6a000 (200 ms) and MX_mtxRequest
 *     @0x6a11c/@0x6a14c before timerCB @0x68c60..@0x68cc4 tail-calls
 *     MyTimer_setTimerAfterPaint @0x68b64..@0x68bd8, arming the next guest
 *     render 200 ms later.
 *   - MTX_Result_CB @0x696f8 (result 0) -> NetMenu_buySuc @0x6ab28 (inserts
 *     0x82/0x83, sets _switchColl, calls GameData_SaveItemData @0x40cfc,
 *     ChangeNetState 0x25/0x26) -> Network_Close @0x693dc runs immediately
 *     after the guest loop returns, so state 2 is never drawn on touch confirm.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

import { ROP2_CASH_OFFLINE, ROP2_CASH_SHOP } from '../src/render/rop2/title.js';
import { ROP2_DRAW_BACK } from '../src/render/rop2/menu.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import {
  getRoP2FrameSliceMs,
  installRoP2MenuFrameRate,
  installRoP2NetFrameRate,
  setRoP2NetworkCadence,
} from '../src/game/rop2/cadence.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP2Text, drawRoP2Page } from '../src/render/rop2/text.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const root = new URL('..', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');
const appSrc = read('src/app.js');
const content = loadRoP2Content(JSON.parse(read('public/assets2/content.json')));
const manifest = JSON.parse(read('public/assets2/manifest.json'));
const spritesJson = JSON.parse(read('public/assets2/sprites.json'));
const glyphsJson = JSON.parse(read('public/assets2/font-glyphs.json'));

function sliceFunctionBody(source, fnName) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  (function walk(node) {
    if (!node || found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === fnName) {
      found = node;
      return;
    }
    for (const k of Object.keys(node)) {
      const v = node[k];
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v.type === 'string') walk(v);
    }
  })(ast);
  assert.ok(found, `missing function ${fnName} in src/app.js`);
  return source.slice(found.start, found.end);
}

const sliceSrc = sliceFunctionBody(appSrc, 'rop2GameSlice');
const ownerSrc = sliceFunctionBody(appSrc, 'rop2FrameOwnerOnce');
const applyNetSrc = sliceFunctionBody(appSrc, 'rop2ApplyNetworkCadence');

function payloadRec(name) {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}
function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
}
const hostAssets = {
  banks: { CMENU: bankStubs('i/IMG_CMENU'), PRESS: bankStubs('i/IMG_PRESS'), GRADE: bankStubs('i/IMG_GRADE_12'), I: bankStubs('i/IMG_I') },
  sprites: { M_SUB: payloadRec('s/SPR_M_SUB'), TITLE: payloadRec('s/SPR_TITLE'), MAIN: payloadRec('s/SPR_MAIN'), CONN: payloadRec('s/SPR_CONN') },
  spriteImages: { M_SUB: bankStubs('i/IMG_M_SUB'), TITLE: bankStubs('i/IMG_TITLE'), MAIN: bankStubs('i/IMG_MAIN'), CONN: bankStubs('i/IMG_CONN') },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};

function makeCtxDraw() {
  return {
    calls: [],
    canvas: { width: 240, height: 400 },
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() { this.calls.push(['putImageData']); },
    fillRect(x, y, w, h) { this.calls.push(['fillRect', x, y, w, h]); },
    drawImage() { this.calls.push(['drawImage']); },
    fillText() { this.calls.push(['fillText']); },
    measureText() { return { width: 0 }; },
  };
}

function makeHarness() {
  setRoP2NetworkCadence(false);
  installRoP2MenuFrameRate();

  const ownedSlots = [];
  let collSwitch = 0;
  let clock = 1000;
  const cadenceLog = [];
  const purchases = [];
  const paintedFrames = [];
  const session = {
    gameFrameCount: 0,
    stepMainFrame() { this.gameFrameCount += 1; },
    snapshot() { return { wait: null, queue: [], mapId: 0, effects: [] }; },
    titleActivate() {},
    titleHasSave: () => false,
    titleOnPhase() {},
    titleLoadItemData: () => true,
    saveItemState: () => ({ itemSlots: [...ownedSlots], collSwitch }),
    titlePurchaseItem: (item) => {
      const id = item === 0 ? 130 : 131;
      if (!ownedSlots.includes(id)) ownedSlots.push(id);
      collSwitch |= 1 << item;
      purchases.push({ item, itemSlots: [...ownedSlots], collSwitch });
      return true;
    },
  };
  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    Date: { now: () => clock },
    Math,
    Number,
    Promise,
    Array,
    String,
    canvas: { dataset: {} },
    rop2: { session, dialogueInputBlocked: () => false },
    rop2VmFn: (fnName) => session[fnName],
    rop2KeyLatch: { code: 0 },
    rop2EventTouchFrameHead: () => {},
    rop2PreGameTouchFrameHead: () => {},
    rop2SessionTickedThisSlice: false,
    rop2GameStarted: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2Mini: null,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2OptOverlay: null,
    ROP2_DRAW_BACK,
    rop2DrawBackStep: () => {},
    getRoP2FrameSliceMs,
    setRoP2NetworkCadence,
    installRoP2NetFrameRate,
    installRoP2MenuFrameRate,
    rop2FrameDue: 1000,
    rop2FrameLastSample: 950,
    rop2FrameBusy: false,
    rop2RepaintChain: Promise.resolve(),
    rop2PaintFrame: () => {},
    rop2CollectionHub: { tick: () => {} },
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2Host: null,
  };

  const api = new Function(
    'scope',
    `with (scope) {
      ${applyNetSrc}
      ${sliceSrc}
      ${ownerSrc}
      return { rop2ApplyNetworkCadence, rop2FrameOwnerOnce };
    }`,
  )(scope);

  const adapter = createRoP2TitleAdapter({
    ctx: makeCtxDraw(),
    assets: () => hostAssets,
    content: () => content,
    publish: () => {},
    now: () => clock,
    gameplayCadence: () => getRoP2FrameSliceMs(),
    networkCadence: (on) => {
      api.rop2ApplyNetworkCadence(on);
      cadenceLog.push(getRoP2FrameSliceMs());
    },
    session,
  });
  scope.rop2PaintFrame = () => {
    const painted = adapter.paint({ scheduled: true });
    paintedFrames.push(painted);
  };
  scope.rop2Host = {
    title: adapter,
    select: { tick: () => {} },
    acquisition: { tick: () => {} },
    gameover: { stepFrame: () => {} },
    credits: { stepFrame: () => {} },
    audio: { handle: () => [] },
  };
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  for (let i = 0; i < 4; i += 1) adapter.handleKey('down');
  adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'cash');
  assert.equal(adapter.status().cash.screen, 'shop');
  scope.rop2FrameDue = clock;
  return {
    adapter,
    purchases,
    cadenceLog,
    paintedFrames,
    getHostSliceMs: () => getRoP2FrameSliceMs(),
    getDue: () => scope.rop2FrameDue,
    stepHostFrame: async (dtMs) => {
      clock += dtMs;
      const beforeLen = paintedFrames.length;
      const admitted = await api.rop2FrameOwnerOnce(clock);
      return {
        admitted,
        painted: paintedFrames.length > beforeLen ? paintedFrames[paintedFrames.length - 1] : null,
      };
    },
  };
}

const YES_PT = { x: ROP2_CASH_OFFLINE.zones.yes.x + 32, y: ROP2_CASH_OFFLINE.zones.yes.y + 8 };

async function openConfirmBByTouch(h, rowIndex) {
  const { adapter } = h;
  const rowY = ROP2_CASH_SHOP.rows.y + ROP2_CASH_SHOP.rows.step * rowIndex + 11;
  if (adapter.status().cash.shopSel !== rowIndex) {
    assert.equal(adapter.handlePointer(120, rowY), 'latched');
    await h.stepHostFrame(50);
    assert.equal(adapter.status().cash.shopSel, rowIndex);
  }
  // Open detail (31/32, cashBuy=1)
  assert.equal(adapter.handlePointer(120, rowY), 'latched');
  assert.equal((await h.stepHostFrame(50)).painted.kind, 'rop2-cash-shop');
  assert.equal(adapter.status().cash.screen, 'detail');

  // Detail 예 -> confirmA (33, cashBuy=1)
  assert.equal(adapter.handlePointer(YES_PT.x, YES_PT.y), 'latched');
  assert.equal((await h.stepHostFrame(50)).painted.kind, 'rop2-cash-detail');
  assert.equal(adapter.status().cash.screen, 'confirmA');

  // ConfirmA 확인 -> confirmB (34, cashBuy=0)
  assert.equal(adapter.handlePointer(YES_PT.x, YES_PT.y), 'latched');
  assert.equal((await h.stepHostFrame(50)).painted.kind, 'rop2-cash-confirm');
  assert.equal(adapter.status().cash.screen, 'confirmB');
  assert.equal(adapter.status().cash.cashBuy, 0);

  // First tap on *확인 moves cursor to 1 (예)
  assert.equal(adapter.handlePointer(YES_PT.x, YES_PT.y), 'latched');
  assert.equal((await h.stepHostFrame(50)).painted.kind, 'rop2-cash-confirm');
  assert.equal(adapter.status().cash.cashBuy, 1);
}

test('S23-10: touch-confirmed purchase skips state-2 connecting paint and renders state 37/38 after 200 ms', async () => {
  try {
    for (const [item, expectedId, expectedColl] of [[0, 130, 1], [1, 131, 2]]) {
      // Path A: 50 ms step probes verify nothing renders before 200 ms and state 2 never appears
      {
        const h = makeHarness();
        const { adapter, purchases, cadenceLog, getHostSliceMs } = h;
        await openConfirmBByTouch(h, item);

        // Second tap on *확인 confirms purchase inside NetMenu_Render tail (@0x6bca0 -> @0x6a574):
        // MyTimer_setTimerAfterPaint @0x68b64 arms +200 ms, and NativeBridge_frame
        // @0x1aa988..0x1aaa40 delivers MTX_Result_CB(0) -> NetMenu_buySuc @0x6ab28
        // -> Network_Close @0x693dc in that same host-frame bridge tail.
        assert.equal(adapter.handlePointer(YES_PT.x, YES_PT.y), 'latched');
        const confirmStep = await h.stepHostFrame(50);
        assert.equal(confirmStep.admitted, true);
        assert.equal(confirmStep.painted.kind, 'rop2-cash-confirm', 'confirming frame paints state 34');
        assert.notEqual(adapter.status().cash.screen, 'pending', 'touch confirm never lingers on state-2 pending screen');
        assert.equal(adapter.status().cash.screen, 'success', 'MTX_Result_CB(0) completes in the confirming host frame tail');
        assert.deepEqual(purchases, [{ item, itemSlots: [expectedId], collSwitch: expectedColl }]);
        assert.deepEqual(cadenceLog, [200, 50], 'Network_Connect @0x6a000 installs 200 ms before Network_Close @0x693dc restores 50 ms');
        assert.equal(getHostSliceMs(), 50);

        // +50, +100, +150 ms: timer armed by MyTimer_setTimerAfterPaint @0x68b64 has not fired yet
        for (const elapsed of [50, 100, 150]) {
          const probe = await h.stepHostFrame(50);
          assert.equal(probe.admitted, false, `no guest render at +${elapsed} ms (< 200 ms)`);
          assert.equal(probe.painted, null);
        }

        // +200 ms: first due render after the confirming frame paints state 37/38 directly
        const successStep = await h.stepHostFrame(50);
        assert.equal(successStep.admitted, true, 'guest render fires at +200 ms');
        assert.equal(successStep.painted.kind, 'rop2-cash-success', 'next rendered frame is state 37/38 directly');
        assert.equal(successStep.painted.cancel, null, 'states 37/38 omit GameMenu_drawCancel');
        assert.ok(
          !h.paintedFrames.some((f) => f?.kind === 'rop2-net-connecting'),
          'state-2 connecting screen was never painted on touch confirm',
        );
      }

      // Path B: host pump single 200 ms slice (rop2FrameOwnerOnce arms rop2FrameDue +200 ms)
      {
        const h = makeHarness();
        const { adapter, purchases, getHostSliceMs } = h;
        await openConfirmBByTouch(h, item);

        assert.equal(adapter.handlePointer(YES_PT.x, YES_PT.y), 'latched');
        const confirmStep = await h.stepHostFrame(50);
        assert.equal(confirmStep.admitted, true);
        assert.equal(confirmStep.painted.kind, 'rop2-cash-confirm');

        // Host pump fires 200 ms later:
        const nextStep = await h.stepHostFrame(200);
        assert.equal(nextStep.admitted, true);
        assert.equal(nextStep.painted.kind, 'rop2-cash-success');
        assert.equal(getHostSliceMs(), 50);
        assert.deepEqual(purchases, [{ item, itemSlots: [expectedId], collSwitch: expectedColl }]);
      }
    }
  } finally {
    setRoP2NetworkCadence(false);
    installRoP2MenuFrameRate();
  }
});

test('S23-10: keyboard-confirmed purchase keeps its single state-2 connecting frame when timer is due', async () => {
  try {
    const h = makeHarness();
    const { adapter, purchases } = h;
    assert.equal(adapter.handleKey('OK'), 'cash-detail');
    assert.equal(adapter.handleKey('OK'), 'cash-confirm-a');
    assert.equal(adapter.handleKey('OK'), 'cash-confirm-b');
    assert.equal(adapter.handleKey('left'), 'move');
    assert.equal(adapter.handleKey('OK'), 'cash-attempt');

    assert.equal(adapter.status().cash.screen, 'pending');
    const dueStep = await h.stepHostFrame(50);
    assert.equal(dueStep.admitted, true);
    assert.equal(dueStep.painted.kind, 'rop2-net-connecting', 'key path paints one connecting frame before bridge tail');
    assert.equal(adapter.status().cash.screen, 'success', 'bridge tail delivers MTX_Result_CB(0) in the same host frame');
    assert.deepEqual(purchases, [{ item: 0, itemSlots: [130], collSwitch: 1 }]);

    const nextStep = await h.stepHostFrame(200);
    assert.equal(nextStep.admitted, true);
    assert.equal(nextStep.painted.kind, 'rop2-cash-success', 'key path paints success on the following armed 200 ms frame');
  } finally {
    setRoP2NetworkCadence(false);
    installRoP2MenuFrameRate();
  }
});
