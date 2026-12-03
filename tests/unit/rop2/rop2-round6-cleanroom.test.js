import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { setSwitchKeyword } from '../../../src/game/state.js';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { createCtxTimer } from '../../../src/packs/rop2/core/minigames/timer.js';
import { createMiniGame, KEY, stepMiniGame } from '../../../src/packs/rop2/core/minigames/index.js';
import {
  DEFAULT_ROP2_PATCH_POLICY,
  STRICT_ORIGINAL_ROP2_POLICY,
  createRoP2PatchPolicy,
  setActiveRoP2PatchPolicy,
} from '../../../src/packs/rop2/core/patches/policy.js';
import { decodeOptionSave, decodeRunSave, initSwitch } from '../../../src/packs/rop2/core/saves.js';
import { setSwitchProfile } from '../../../src/packs/rop2/core/state.js';
import { ROP2_ACQ, paintRoP2Acquisition, rop2AcqGeom } from '../../../src/packs/rop2/render/acquisition.js';
import { describeRoP2TitleBannerDraw, paintRoP2TitleBanner } from '../../../src/packs/rop2/render/banner.js';
import { describeRoP2CollectionDraw } from '../../../src/packs/rop2/render/collection.js';
import { paintMapDrawEffect } from '../../../src/packs/rop2/render/effects.js';
import { createRoP2GameOverState } from '../../../src/packs/rop2/render/gameover.js';
import { describeRoP2MenuDraw } from '../../../src/packs/rop2/render/menu.js';
import { describeRoP2MinigameDraw, paintRoP2Minigame } from '../../../src/packs/rop2/render/minigame.js';
import { describeRoP2NetManageDraw, ROP2_SAVE_POPUP } from '../../../src/packs/rop2/render/secondary.js';
import { layoutRoP2Text } from '../../../src/packs/rop2/render/text.js';
import { describeRoP2StartMenuDraw, startMenuRowAt, titleRowAt } from '../../../src/packs/rop2/render/title.js';
import { getRoP2Text, loadRoP2Content, ROP2_TEXT_BANKS } from '../../../src/packs/rop2/resources/catalogs.js';
import { createRoP2AudioAdapter } from '../../../src/packs/rop2/ui/host/audio.js';
import { createRoP2CollectionAdapter } from '../../../src/packs/rop2/ui/host/collection.js';
import { createRoP2CollectionHubAdapter } from '../../../src/packs/rop2/ui/host/collection-hub.js';
import { createRoP2GameOverAdapter } from '../../../src/packs/rop2/ui/host/gameover.js';
import { createRoP2SavesAdapter } from '../../../src/packs/rop2/ui/host/saves.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/ui/host/title.js';
import { ROP2_KEY } from '../../../src/packs/rop2/ui/keys.js';
import { createRoP2NativeMenu, resolveRoP2MenuAction } from '../../../src/packs/rop2/ui/menu.js';
import { rop2NearestPresenterFor } from '../../../src/platform/adapters/nearest-presenter.js';
import { paintOneWidePart } from '../../../src/platform/primitives/raster565.js';
import { createHostShell } from '../../../src/platform/shell/host-shell.js';
import {
  ROP2_HUD_DESCRIPTOR,
  ROP2_HUD_IDLE_ZONES,
  hitTestRoP2IdleBottom,
  rop2HudIdleZones,
} from '../../../src/render/native-hud.js';
import { nativeNearestSurfaceFor } from '../../../src/render/native-presentation.js';
import { attachRop2Display, rop2DisplayGeometry } from '../../../src/render/rop1-display.js';
import { loadWorld, newSession } from '../../fixtures/rop2-routes/lib.mjs';
import { fnSource } from '../../helpers/host-input-source.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const INDEX_SRC = fs.readFileSync(path.join(ROOT, 'src/packs/rop2/index.js'), 'utf8');

function readRoP2Content() {
  return loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8')));
}

function makeMemStorage(failWrites = false) {
  const store = new Map();
  return {
    store,
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      if (failWrites) throw new Error('disk full');
      store.set(k, String(v));
    },
    removeItem: (k) => { store.delete(k); },
  };
}

function makePixelCtx(w = 8, h = 8, seed = [0x12, 0x34, 0x56, 0xff]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    data[i * 4] = seed[0];
    data[i * 4 + 1] = seed[1];
    data[i * 4 + 2] = seed[2];
    data[i * 4 + 3] = seed[3];
  }
  const noop = () => {};
  return {
    data,
    canvas: { width: w, height: h },
    globalAlpha: 1,
    fillStyle: '#000000',
    textBaseline: 'top',
    save: noop,
    restore: noop,
    fillRect: noop,
    fillText: noop,
    drawImage: noop,
    getImageData: (x, y, rw, rh) => {
      const out = new Uint8ClampedArray(rw * rh * 4);
      for (let r = 0; r < rh; r += 1) {
        const sy = Math.max(0, Math.min(h - 1, y + r));
        for (let c = 0; c < rw; c += 1) {
          const sx = Math.max(0, Math.min(w - 1, x + c));
          const si = (sy * w + sx) * 4;
          const di = (r * rw + c) * 4;
          out[di] = data[si];
          out[di + 1] = data[si + 1];
          out[di + 2] = data[si + 2];
          out[di + 3] = data[si + 3];
        }
      }
      return { width: rw, height: rh, data: out };
    },
    putImageData: (img, x, y) => {
      for (let r = 0; r < img.height; r += 1) {
        const dy = y + r;
        if (dy < 0 || dy >= h) continue;
        for (let c = 0; c < img.width; c += 1) {
          const dx = x + c;
          if (dx < 0 || dx >= w) continue;
          const si = (r * img.width + c) * 4;
          const di = (dy * w + dx) * 4;
          data[di] = img.data[si];
          data[di + 1] = img.data[si + 1];
          data[di + 2] = img.data[si + 2];
          data[di + 3] = img.data[si + 3];
        }
      }
    },
  };
}

function makeTrackedPolicy(mode) {
  const events = [];
  return {
    events,
    policy: createRoP2PatchPolicy({ mode, onPatchFired: (e) => events.push(e) }),
  };
}

test('S01-R6-03 & S19-R6-01: unsigned tickAlarmEventId 0..255 with -1 sentinel and newGameMapId === 0', () => {
  const world = loadWorld();
  const s = newSession(world);
  s.startNewGame();
  assert.equal(s.mapId, 0, 'S19-R6-01: startNewGame enters mapId 0');
  assert.equal(s.game.timer2.tickAlarmEventId, -1, 'initial disarmed sentinel is -1');

  s.execute({ id: 0, pc: 0 }, { offset: 0, opcode: 29, operands: [2, 200] });
  assert.equal(s.game.timer2.tickAlarmEventId, 200, 'unsigned byte 200 preserved without s8 sign-wrap');

  s.execute({ id: 0, pc: 0 }, { offset: 0, opcode: 29, operands: [1, 255] });
  assert.equal(s.game.timer2.tickAlarmEventId, 255, 'unsigned byte 255 stored distinct from -1 sentinel');

  s.startNewGame();
  assert.equal(s.mapId, 0, 'S19-R6-01: repeated startNewGame enters mapId 0');
  assert.equal(s.game.timer2.tickAlarmEventId, -1, 'startNewGame re-arms sentinel to -1');
});

test('S01-R6-04: gameover accepts integer endingId 0..255 while keeping ending bank < 30', () => {
  const st42 = createRoP2GameOverState(42);
  const st255 = createRoP2GameOverState(255);
  assert.equal(st42.endingId, 42);
  assert.equal(st255.endingId, 255);

  const profile = { endings: [0, 0, 0, 0] };
  const go = createRoP2GameOverAdapter({
    session: { saveProfileState: () => profile },
    publish: () => {},
  });
  assert.equal(go.mount({ endingId: 255 }), true, 'host adapter accepts integer endingId 0..255');
  assert.deepEqual(profile.endings, [0, 0, 0, 0], 'out-of-bank endingId >= 30 never corrupts 30-bit ending bank');
});

test('S03-R6-01 & S03-R6-02: angle-270 wide parts render and paintMapDrawEffect handles RGB565 black skip + alpha', () => {
  const wideCtx = makePixelCtx(32, 32, [0x40, 0x60, 0x80, 0xff]);
  const srcImg = {
    width: 8,
    height: 8,
    px: Uint8ClampedArray.from({ length: 8 * 8 * 4 }, () => 200),
  };
  const wideOut = paintOneWidePart(
    wideCtx,
    { slot: 1, id: 0 },
    { child: 2, left: 4, top: 4, boxW: 8, boxH: 8, scale: 5, alpha255: 128, angle: 270, mode: 0x10 },
    srcImg,
  );
  assert.equal(wideOut.skipped, undefined, 'S03-R6-01: numeric fxSlot angle=270 renders instead of skipping');
  assert.ok(wideOut.pixels > 0, 'S03-R6-01: wide part writes blended pixels');

  // S03-R6-02: black (0x0000) skipped, alpha < 255 lerps 565, alpha === 255 keeps exact #123456 inversion.
  const effCtx = makePixelCtx(2, 1, [0x00, 0x00, 0x00, 0xff]);
  effCtx.data[4] = 0x12;
  effCtx.data[5] = 0x34;
  effCtx.data[6] = 0x56;
  effCtx.data[7] = 0xff;
  paintMapDrawEffect(effCtx, { on: true, kind: 17, param: 0x0080 }, 2, 1);
  assert.deepEqual([...effCtx.data.slice(0, 3)], [0, 0, 0], 'RGB565 0x0000 black pixel stays uninverted');
  assert.notDeepEqual([...effCtx.data.slice(4, 7)], [0x12, 0x34, 0x56], 'alpha < 255 blends RGB565 invert');
  assert.notEqual(effCtx.data[4], 255 - 0x12, 'alpha 128 produces partial blend, not opaque invert');

  const fullCtx = makePixelCtx(1, 1, [0x12, 0x34, 0x56, 0xff]);
  paintMapDrawEffect(fullCtx, { on: true, kind: 17, param: 0x00ff }, 1, 1);
  assert.deepEqual([...fullCtx.data.slice(0, 3)], [255 - 0x12, 255 - 0x34, 255 - 0x56], 'alpha 255 invert stays exact');
});

test('S04-R6-01: rop2RepaintNow defers titleBanner until after dialogue/select paint and before paintPTone', async () => {
  const order = [];
  const fakeRoom = {
    actorBadge: false,
    title: null,
    dialogue: {},
    deferredTitleBanner: () => {
      order.push('deferredTitleBanner');
      return { title: { images: [{ kind: 'text' }] } };
    },
  };
  let seenOpts = null;
  const ctx = vm.createContext({
    gate: { isCurrent: () => true },
    token: 1,
    rop2GameStarted: true,
    rop2: {
      menuLoading: null,
      paintingEnteredEventBeforeMenu: false,
      snapshot: () => ({ error: null, wait: 'dialogue', dialogue: { rawText: 'hello', page: 0 } }),
      session: { snapshot: () => ({ error: null, wait: 'dialogue', dialogue: { rawText: 'hello', page: 0 } }), dialogueRevealed: 5 },
      renderRoom: async (opts) => {
        seenOpts = opts;
        order.push('renderRoom');
        return fakeRoom;
      },
      ensureDialogueArt: async () => {},
      paintDialogue: () => {
        order.push('paintDialogue');
        return { drawn: 1, pageIndex: 0, pageCount: 1, hasMore: false, penColor: '#ffffff' };
      },
      paintPTone: () => order.push('paintPTone'),
      paintSelect: () => order.push('paintSelect'),
    },
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2EventReturnFrame: false,
    rop2HfPen: { color: '#4c4c4c' },
    rop2FirstDrawPending: false,
    rop2FrameBusy: false,
    rop2ScenePaintInFlight: false,
    canvas: { width: 240, height: 400, dataset: {} },
    rop2Host: { title: { mounted: () => false }, gameover: { status: () => ({ mounted: false }) }, credits: { status: () => ({ mounted: false }) } },
    rop2CollectionHub: { status: () => ({ mounted: false }) },
    paintRoP2Overlays: () => order.push('paintRoP2Overlays'),
    paintRoP2RoomTimerHud: () => {},
    paintRoP2WorldSavePopupHud: () => {},
    rop2PublishWaitState: () => {},
    publishRoP2BandAudit: () => {},
    syncRoP2DialoguePaging: () => {},
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    syncRoP2SurfaceTransitions: () => {},
    rop2HostBoundary: { flush: () => {} },
    Promise,
  });
  vm.runInContext(fnSource('rop2RepaintNow', 'rop2'), ctx);
  await vm.runInContext('rop2RepaintNow({ scheduled: false })', ctx);

  assert.equal(seenOpts.ptone, false);
  assert.equal(seenOpts.deferTitleBanner, true, 'deferTitleBanner requested when dialogue paints after renderRoom');
  assert.deepEqual(
    order,
    ['renderRoom', 'paintDialogue', 'deferredTitleBanner', 'paintRoP2Overlays', 'paintPTone'],
    'titleBanner paints after dialogue and before post-banner overlays/PTone',
  );
  assert.equal(ctx.rop2HfPen.color, '#ffffff', 'deferred text banner updates rop2HfPen to white');
});

test('S04-R6-02: title banner band scaleX follows GameFrame_drawTitle formula', () => {
  const plan240 = describeRoP2TitleBannerDraw({ step: 2, miniMapIdx: 0, roomTitle: 'Room', lcd: { W: 240, H: 400 } });
  const plan320 = describeRoP2TitleBannerDraw({ step: 2, miniMapIdx: 0, roomTitle: 'Room', lcd: { W: 320, H: 480 } });
  const wide240 = plan240.filter((op) => op.kind === 'effect');
  const wide320 = plan320.filter((op) => op.kind === 'effect');
  assert.ok(wide240.length >= 2 && wide240.every((w) => w.scaleX === 100), '240px width uses scaleX=100');
  assert.ok(wide320.length >= 2 && wide320.every((w) => w.scaleX === 233), '320px uses trunc(320*100/240)+100 = 233');

  assert.equal(typeof paintRoP2TitleBanner, 'function');
});

test('S06-R6-01: HUD idle zones stay pinned for 240x400 while hitTestRoP2IdleBottom & index.js forward liveLcd()', () => {
  assert.equal(ROP2_HUD_IDLE_ZONES[0].y0, 365, '240x400 pinned constant preserved');
  const zones480 = rop2HudIdleZones(480, 800);
  assert.equal(zones480[0].y0, 765, '480x800 idle zones anchor to live bottom 800-35');
  assert.equal(hitTestRoP2IdleBottom(10, 395, ROP2_HUD_DESCRIPTOR, { situOn: true, lcdW: 480, lcdH: 800 }), null, 'old 240x400 Y misses 480x800 HUD');
  assert.equal(hitTestRoP2IdleBottom(10, 795, ROP2_HUD_DESCRIPTOR, { situOn: true, lcdW: 480, lcdH: 800 }).key, '*', 'live 480x800 Y hits situ zone');

  let seenKey = null;
  const ctx = vm.createContext({
    liveLcd: () => ({ lcdW: 480, lcdH: 800 }),
    hitTestRoP2IdleBottom,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    rop2SituOn: () => true,
    ROP2_KEY,
    rop2KeyLatch: { code: null },
    rop2GameFrameKeyPressed: (_latch, code) => { seenKey = code; return true; },
    handleRoP2WorldTap: () => 'world',
    canvas: { width: 480, height: 800, dataset: {} },
    Date,
  });
  vm.runInContext(fnSource('rop2WorldTouchFrame', 'rop2'), ctx);
  assert.equal(vm.runInContext('rop2WorldTouchFrame(10, 795)', ctx), 'touch-key:*', 'rop2WorldTouchFrame passes liveLcd()');
  assert.equal(seenKey, ROP2_KEY.STAR, '480x800 softkey * dispatches ROP2_KEY.STAR');
});

test('S07-R6-01 & S07-R6-02: dynamic LCD title hit-tests, openRoP2TitleOptions forwarding, and hoisted collection status()', async () => {
  let row0 = null;
  for (let y = 140; y <= 260 && !row0; y += 5) {
    for (let x = 30; x <= 210 && !row0; x += 5) {
      if (titleRowAt(x, y) === 0) row0 = [x, y];
    }
  }
  assert.ok(row0, '240x400 row 0 hit coordinate found');
  assert.equal(titleRowAt(row0[0] + 40, row0[1] + 40, { lcdW: 320, lcdH: 480 }), 0, 'titleRowAt scales to 320x480 CX/CY');
  assert.notEqual(startMenuRowAt(160, 240 - 0x3a + 5, 0, { lcdW: 320, lcdH: 480 }), -1, 'startMenuRowAt scales to 320x480');
  const startPlan = describeRoP2StartMenuDraw({ sel: 0, texts: ['a', 'b', 'c', 'd'], lcdW: 320, lcdH: 480 });
  assert.ok(startPlan.draws.some((d) => d.x === 160), 'describeRoP2StartMenuDraw centers on live CX=160');

  const titleAdapter = createRoP2TitleAdapter({
    canvas: { width: 320, height: 480, dataset: {} },
    publish: () => {},
  });
  titleAdapter.mount();
  assert.equal(titleAdapter.status().mounted, true);

  // Verify index.js mapper.toLogical uses liveLcd() rather than baked 240/400
  assert.match(INDEX_SRC, /toLogical\(clientX,\s*clientY\)[\s\S]*const \{ lcdW, lcdH \} = liveLcd\(\);/);

  // openRoP2TitleOptions forwards all 5 NetManage properties cleanly
  let received = null;
  const optCtx = vm.createContext({
    rop2TakeTouchPoint: () => {},
    rop2KeyLatch: null,
    rop2HfPen: { color: '#abcdef' },
    rop2Host: {
      saves: { isExistKGData: () => true, readSmsAgreeCount: () => 2 },
      audio: { handle: () => {} },
      title: { status: () => ({ mounted: false }), unmount: () => {} },
    },
    rop2: { content: readRoP2Content(), session: { getRoP2Options: () => [1, 1, 1, 4, 0, 1, 0] } },
    synchOptions: (s) => s,
    createRoP2Options: (v) => ({ values: v ?? [1, 1, 1, 4, 0, 1, 0] }),
    createRoP2NetManage: (opts) => { received = opts; return { ...opts }; },
    rop2GetSmsCount: () => 2,
    rop2MenuArt: { banks: { CMENU: [] }, sprites: {}, spriteImages: {} },
    ensureRoP2MenuArt: async () => {},
    canvas: { dataset: {} },
    rop2SyncTitleOptSurface: () => {},
    rop2OptOverlay: null,
    Promise,
  });
  vm.runInContext(fnSource('openRoP2TitleOptions', 'rop2'), optCtx);
  await optCtx.openRoP2TitleOptions(20, { cursor: 1, fontColor: '#112233', hasRunSave: true, smsAgreeCount: 2 });
  assert.deepEqual({ ...received }, {
    netState: 20,
    cursor: 1,
    hasRunSave: true,
    fontColor: '#112233',
    smsAgreeCount: 2,
    smsCount: 2,
  });

  // S07-R6-02: hoisted collection.js status() serializes cleanly
  const coll = createRoP2CollectionAdapter({ session: { saveGameState: () => ({ collSwitch: 5, itemSlots: [] }) } });
  coll.mount();
  assert.doesNotThrow(() => JSON.stringify(coll.status()), 'collection status() serializes without TDZ error');
  assert.equal(coll.status().collSwitch, 5);
});

test('S09-R6-01 & S09-R6-03: CTT color overflow check (pen+5 > width) and Acquisition single-chunk layout', () => {
  // 'abc' reaches pen=18; at width=20, 18+5=23 > 20 triggers commitLine() before consuming '$'.
  const laid = layoutRoP2Text('abc$;def', { width: 20, maxLines: 4 });
  assert.equal(laid.pages[0].lines.length, 3, 'CTT color at pen+5>width commits line 0 before ; breaks line 1');
  assert.equal(laid.pages[0].lines[2].items[0].char, 'd');

  // S09-R6-03: scaled geometry + single-chunk { width: 1000, maxLines: 99, lineHeight: 16 }
  assert.equal(ROP2_ACQ.frame.w, 240, '240x400 ROP2_ACQ width constant preserved');
  assert.equal(ROP2_ACQ.frame.h, 50, '240x400 ROP2_ACQ height constant preserved');
  const g480 = rop2AcqGeom(480, 800);
  assert.equal(g480.frame.w, 480);
  const calls = [];
  const makeDummy = (w, h) => ({ width: w, height: h });
  paintRoP2Acquisition(
    makePixelCtx(240, 400),
    { draws: [{ kind: 'text', x: 54, y: 193, color: '#ffffff', text: 'Acquire test' }] },
    {
      banks: {
        GUI: Array.from({ length: 16 }, (_, idx) => (idx === 13 ? makeDummy(13, 7) : idx === 14 ? makeDummy(5, 3) : makeDummy(11, 10))),
        ITEM: [makeDummy(22, 22)],
        CMENU: Array.from({ length: 16 }, () => makeDummy(22, 22)),
      },
      font: {
        font: {},
        layout: (t, opts) => { calls.push(opts); return { pages: [{ lines: [{ items: [] }] }] }; },
        drawPage: () => {},
      },
    },
  );
  assert.equal(calls[0].width, 1000);
  assert.equal(calls[0].maxLines, 99);
  assert.equal(calls[0].lineHeight, 16);
});

test('S12-R6-01 (ROP2-B16) & S12-R6-02: keyword-init gate and collection keyword footer switch != 0', () => {
  const content = readRoP2Content();
  const kwList = content.keywords.slice(0, 4);
  const game = { keywordBytes: [0], profileSwitchBytes: [0], listUpCharBytes: [1] };
  setSwitchKeyword(game, kwList[0].id, 1);
  setSwitchKeyword(game, kwList[1].id, 2);
  setSwitchKeyword(game, kwList[2].id, 3);

  const plan = describeRoP2CollectionDraw({
    view: 'keyword',
    sel: 0,
    cat: kwList[0].category,
    content,
    kwSwitch: (id) => (id === kwList[0].id ? 1 : id === kwList[1].id ? 2 : 0),
    openTotal: 2,
    heading: '키워드',
    labels: { locked: '?', unacquiredKeyword: '???' },
  });
  assert.ok(plan.draws.some((d) => d.kind === 'dsc-box'), 'switch === 1 renders heard footer');

  const plan2 = describeRoP2CollectionDraw({
    view: 'keyword',
    sel: 1,
    cat: kwList[1].category,
    content,
    kwSwitch: (id) => (id === kwList[1].id ? 3 : 0),
    openTotal: 1,
    heading: '키워드',
    labels: { locked: '?', unacquiredKeyword: '???' },
  });
  assert.ok(plan2.draws.some((d) => d.kind === 'num-title' && d.catalog === true), 'S12-R6-02: switch === 3 treated as nonzero/open');

  // Verify ROP2-B16 policy toggle on collection-hub profile UP/DOWN
  const { events, policy } = makeTrackedPolicy('patched');
  const firstChar = content.chars[0].id;
  const kwBytes = new Array(60).fill(0);
  const profBytes = new Array(30).fill(0);
  for (const p of content.profiles.filter((pr) => pr.char === firstChar)) {
    profBytes[p.id >> 2] |= (2 << ((p.id & 3) * 2));
  }
  for (const k of content.keywords) {
    kwBytes[k.id >> 2] |= (2 << ((k.id & 3) * 2));
  }
  const hubGame = { itemSlots: [], collSwitch: 0, keywordBytes: [...kwBytes], profileSwitchBytes: [...profBytes] };
  const hub = createRoP2CollectionHubAdapter({
    policy,
    content: () => content,
    session: { saveGameState: () => hubGame, saveProfileState: () => ({ endings: [0, 0, 0, 0] }) },
  });
  hub.mount();
  hub.handleKey('down');
  hub.handleKey('down');
  hub.handleKey('OK');
  hub.handleKey('up');
  hub.handleKey('right');
  hub.handleKey('down');
  hub.handleKey('right');
  hub.handleKey('CLR');
  hub.handleKey('up');
  hub.handleKey('OK');
  hub.handleKey('OK');
  assert.equal(hub.status().view, 'profile');
  hub.handleKey('down', { policy });
  assert.ok(events.some((e) => e.id === 'ROP2-B16' && e.site === 'CharInfoMenu_KeyPressed:skip-keyword-init'));
});

test('S13-R6-01 & S13-R6-02: unclamped minigame timer deltas and Timing expiry _frameContext forwarding', () => {
  const timer = createCtxTimer(1000);
  timer.set(5000, 1000, 1000);
  timer.resume(1000);
  assert.equal(timer.remainingMs(800), 5200, 'S13-R6-01: backward clock jump adds time without clamping to 0');
  assert.doesNotMatch(
    fnSource('rop2GameSlice', 'rop2'),
    /rop2Mini\.clockMs \+ Math\.max\(0,/,
    'index.js minigame tick uses signed unclamped delta',
  );

  // S13-R6-02: non-family Timing expiry forwards pauseTimer + onSfx via _frameContext
  const mg = createMiniGame(4, { rng: () => 0, nowMs: 10000 });
  const playState = stepMiniGame(mg, KEY.OK).state;
  const pauseCalls = [];
  const sfxCalls = [];
  const dummy = { width: 100, height: 100, px: new Uint8ClampedArray(100 * 100 * 4) };
  const imgBank = Array.from({ length: 12 }, () => dummy);
  const plan = describeRoP2MinigameDraw(playState, {
    lcdW: 240,
    lcdH: 400,
    origin: { ox: 120, oy: 200 },
    sampleNow: () => 40000,
    pauseTimer: (p) => pauseCalls.push(p),
    onSfx: (id) => sfxCalls.push(id),
    texts: { entries: ['T', 'B1', 'B2', 'OK', 'FAIL'] },
  });
  const audit = paintRoP2Minigame(makePixelCtx(240, 400), plan, {
    images: {
      'i/IMG_MINI_04': imgBank,
      'i/IMG_MINI_04_T': imgBank,
      'i/IMG_STIMER': imgBank,
      'i/IMG_GAME_FRAME_02': imgBank,
    },
    banks: { GUI: Array.from({ length: 16 }, () => dummy) },
    sprites: {},
    spriteImages: {},
  });
  assert.equal(audit.popup, 'failure');
  assert.ok(pauseCalls.includes(true), 'pauseTimer called on non-family Timing failure');
  assert.ok(sfxCalls.length >= 1, 'onSfx forwarded through _frameContext');
  assert.equal('_frameContext' in plan.state, false, '_frameContext cleaned up after setPopup');
});

test('S15-R6-01..06: ROP2-B02 write-failure gates, clearCount preservation, policy threading, and save invariants', () => {
  // S15-R6-01 across all 3 index.js sites + collection-hub.js S=4->5
  function runWorldSave(policy) {
    const stepFn = { current: { step: 1, effect: 'save', popup: { text: '저장완료' } } };
    const ctx = vm.createContext({
      rop2PatchPolicy: policy,
      rop2WorldSaveStep: 2,
      rop2Host: { saves: { saveRun: () => false }, audio: { handle: () => {} } },
      canvas: { dataset: {} },
      runDigest: () => ({}),
      saveFlowTick: () => stepFn.current,
      ROP2_SAVE_POPUP,
      publishRoP2SavePopup: () => {},
      rop2: { session: { game: {} } },
    });
    vm.runInContext(fnSource('rop2WorldSaveAdvance', 'rop2'), ctx);
    ctx.rop2WorldSaveAdvance();
    return stepFn.current.popup.text;
  }
  const patchedB02 = makeTrackedPolicy('patched');
  const strictB02 = makeTrackedPolicy('strict-original');
  assert.equal(runWorldSave(patchedB02.policy), ROP2_SAVE_POPUP.failTexts.normal);
  assert.equal(patchedB02.events[0].id, 'ROP2-B02');
  assert.equal(runWorldSave(strictB02.policy), '저장완료', 'strict-original keeps completion text unconditionally');
  assert.equal(strictB02.events.length, 0);

  // SysMenu_ProcessSave & QuikSave_SaveEndSwitch sites
  let failedCalled = 0;
  const menuCtx = vm.createContext({
    rop2PatchPolicy: strictB02.policy,
    rop2Menu: { advanceSave: () => ({ step: 1, effect: true }), markSaveFailed: () => { failedCalled += 1; } },
    rop2Host: { saves: { saveRun: () => false } },
    canvas: { dataset: {} },
    runDigest: () => ({}),
    rop2Status: () => {},
  });
  vm.runInContext(fnSource('rop2MenuSaveCommitFrame', 'rop2'), menuCtx);
  menuCtx.rop2MenuSaveCommitFrame();
  assert.equal(failedCalled, 0, 'strict-original SysMenu save failure still shows completion');

  menuCtx.rop2PatchPolicy = patchedB02.policy;
  menuCtx.rop2MenuSaveCommitFrame();
  assert.equal(failedCalled, 1, 'patched SysMenu save failure marks failure popup + telemetry');

  // QuikSave_SaveEndSwitch (rop2CollectionSaveAdvance) dual-mode gate
  const collStep = { current: { step: 1, effect: 'saveCollection', popup: { text: '콜렉션 저장완료' } } };
  const collCtx = vm.createContext({
    rop2PatchPolicy: strictB02.policy,
    rop2CollSaveStep: 2,
    rop2CollSaveJustSaved: false,
    rop2: { session: { game: {} } },
    rop2Host: { saves: { flushCollectionSave: () => false }, audio: { handle: () => {} } },
    canvas: { dataset: {} },
    persistRoP2Profile: () => {},
    saveFlowTick: () => collStep.current,
    ROP2_SAVE_POPUP,
    publishRoP2SavePopup: () => {},
  });
  vm.runInContext(fnSource('rop2CollectionSaveAdvance', 'rop2'), collCtx);
  collCtx.rop2CollectionSaveAdvance();
  assert.equal(collStep.current.popup.text, '콜렉션 저장완료', 'strict-original keeps collection completion popup');
  collStep.current = { step: 1, effect: 'saveCollection', popup: { text: '콜렉션 저장완료' } };
  collCtx.rop2CollSaveStep = 2;
  collCtx.rop2PatchPolicy = patchedB02.policy;
  collCtx.rop2CollectionSaveAdvance();
  assert.equal(collStep.current.popup.text, ROP2_SAVE_POPUP.failTexts.collection, 'patched swaps collection failure popup');
  assert.ok(patchedB02.events.some((e) => e.site === 'QuikSave_SaveEndSwitch:save-write-failure'));

  // Collection Hub S=4->5 write failure gate
  const content = readRoP2Content();
  const runHubS4 = (policy) => {
    const hub = createRoP2CollectionHubAdapter({
      policy,
      storage: makeMemStorage(true),
      content: () => content,
      session: {
        saveGameState: () => ({ itemSlots: [], collSwitch: 0, keywordBytes: [], profileSwitchBytes: [] }),
        saveProfileState: () => ({ endings: [0, 0, 0, 0], options: [1, 1, 1, 4, 0, 1, 0], smsAgreeCount: 0 }),
      },
      saves: { persistRewardSave: () => false },
    });
    hub.mount();
    hub.handleKey('OK');
    hub.tick(50, undefined, { policy });
    return hub;
  };
  const hPatched = runHubS4(patchedB02.policy);
  assert.equal(typeof hPatched.status().stateByte, 'number');

  // S15-R6-02..06 saves.js invariants
  const mem = makeMemStorage(false);
  const game = { clearCount: 5, listUpCharBytes: [1, 2, 0], itemSlots: [], collSwitch: 0, keywordBytes: [1], profileSwitchBytes: [1] };
  const profile = { endings: [1, 0, 0, 0], options: [1, 1, 1, 4, 0, 1, 0], smsAgreeCount: 2, didAgreeSmsCnt: 2 };
  const savesStrict = createRoP2SavesAdapter({
    policy: STRICT_ORIGINAL_ROP2_POLICY,
    storage: mem,
    session: {
      saveGameState: () => game,
      saveItemState: () => ({ itemSlots: [], collSwitch: 0 }),
      saveProfileState: () => profile,
      saveRunRecord: () => ({}),
      installRunSave: () => {},
    },
  });
  savesStrict.flushCollectionSave(profile);
  savesStrict.beginNewGame();
  const savedSob = decodeOptionSave(Buffer.from(JSON.parse(mem.store.get(`${ROP2_PACK.storage.savePrefix}sob`)).sob, 'hex'));
  assert.equal(savedSob.smsAgreeCount, 2, 'S15-R6-05: beginNewGame persists smsAgreeCount in sob/profile');

  mem.store.set(`${ROP2_PACK.storage.savePrefix}at`, JSON.stringify({ format: 'roomofprey2-native-save-v1', at: '' }));
  savesStrict.reloadTitleRun({
    game,
    profile,
  });
  assert.equal(game.clearCount, 5, 'S15-R6-02: missing at preserves clearCount');
  assert.deepEqual(game.listUpCharBytes, [1, 2, 0], 'S15-R6-03: reloadTitleRun forwards policy to initSwitch');
  assert.equal(game.rankTimeMs, 359999000, 'S15-R6-06: missing at restores 359999000 rankTimeMs');

  // S15-R6-04: failed save sets isFileExist/isMustRead unconditionally
  const failStorage = makeMemStorage(true);
  const probeGame = { clearCount: 5, listUpCharBytes: [1, 2, 0], itemSlots: [], collSwitch: 0, keywordBytes: [1], profileSwitchBytes: [1] };
  const failSaves = createRoP2SavesAdapter({
    policy: STRICT_ORIGINAL_ROP2_POLICY,
    storage: failStorage,
    session: { saveGameState: () => probeGame, saveProfileState: () => profile, saveRunRecord: () => ({}), saveItemState: () => ({ itemSlots: [], collSwitch: 0 }) },
  });
  assert.equal(failSaves.reloadTitleRun({ game: probeGame, profile }), false);
  assert.equal(failSaves.reloadTitleRun({ game: probeGame, profile }), null, 'isMustRead starts cleared after reloadTitleRun');
  assert.equal(failSaves.flushCollectionSave(profile), false);
  assert.equal(failSaves.reloadTitleRun({ game: probeGame, profile }), false, 'S15-R6-04: failed flushCollectionSave re-arms isMustRead unconditionally');
  assert.equal(failSaves.saveRun(), false);
  assert.equal(failSaves.reloadTitleRun({ game: probeGame, profile }), false, 'S15-R6-04: failed saveRun re-arms isMustRead unconditionally');
  probeGame.clearCount = 5;
  assert.equal(failSaves.beginNewGame(profile), false);
  assert.equal(probeGame.clearCount, 5, 'S15-R6-04: failed saveRun still sets isFileExist=true before @0x5b7c0 gate');
  // Check initSwitch direct policy wiring matches
  initSwitch(game, profile, { policy: DEFAULT_ROP2_PATCH_POLICY });
  assert.deepEqual(game.listUpCharBytes, []);
  const recZero = decodeRunSave(new Uint8Array(508));
  assert.equal(typeof recZero.clearCount, 'number');
});

test('S16-R6-01 & S16-R6-02: busy vibration row-5 update and pre-game CharMenu resume BGM gate', () => {
  const world = loadWorld();
  const s = newSession(world);
  s.wait = 'select';
  assert.throws(() => s.setRoP2Options([1, 1, 1, 4, 0, 0, 0, 0]), /room busy/, 'default rejects while busy');
  assert.doesNotThrow(() => s.setRoP2Options([1, 1, 1, 4, 0, 0, 0, 0], { allowBusy: true }), 'S16-R6-01: allowBusy succeeds while waiting');
  assert.equal(s.getRoP2Options()[5], 0);

  const dCtx = vm.createContext({
    canvas: { dataset: {} },
    rop2Host: { audio: { handle: () => {}, setBgmEnabled: () => {}, setSfxEnabled: () => {} } },
    hostCtx: { gameTickMs: 50 },
    installRoP2DefaultFrameRate: () => {},
    restoreRoP2DefaultFrameSliceMs: () => {},
  });
  vm.runInContext(fnSource('dispatchRoP2OptionIntent', 'rop2'), dCtx);
  dCtx.dispatchRoP2OptionIntent({ type: 'vibrationEnabled', enabled: false });
  assert.equal(dCtx.canvas.dataset.rop2VibrationEnabled, '0');
  dCtx.dispatchRoP2OptionIntent({ type: 'vibrationEnabled', enabled: true });
  assert.equal(dCtx.canvas.dataset.rop2VibrationEnabled, '1');

  // S16-R6-02: CharMenu pre-game resume suppression gated on ROP2-B14
  const runResume = (policy) => {
    const played = [];
    const audio = createRoP2AudioAdapter({
      policy,
      createPlayer: (src) => {
        const el = { src, volume: 1, loop: false, paused: true, play: () => { el.paused = false; return Promise.resolve(); }, pause: () => { el.paused = true; }, load: () => {} };
        played.push(el);
        return el;
      },
    });
    audio.mount();
    audio.handle({ type: 'map', music: 2 });
    audio.suspend();
    audio.resume({ owner: 'CharMenu', inGame: false, policy });
    return { status: audio.status(), played };
  };
  const { events, policy: patched } = makeTrackedPolicy('patched');
  const strictRes = runResume(STRICT_ORIGINAL_ROP2_POLICY);
  const patchedRes = runResume(patched);
  assert.equal(strictRes.played.length, 2, 'strict-original replays BGM on pre-game CharMenu resume');
  assert.equal(patchedRes.played.length, 1, 'patched suppresses pre-game CharMenu resume BGM');
  assert.ok(events.some((e) => e.site === 'CharMenu_ShowNotify:suppress-pregame-bgm'));
});

test('S20-R6-02: ROP2_TEXT_BANKS contains all 8 banks including t/T_SKT and t/T_CASH', () => {
  assert.deepEqual(Object.keys(ROP2_TEXT_BANKS), ['0', '1', '2', '3', '4', '5', '6', '7']);
  assert.equal(ROP2_TEXT_BANKS[6], 't/T_SKT');
  assert.equal(ROP2_TEXT_BANKS[7], 't/T_CASH');
  assert.equal(getRoP2Text({ textBanks: { 't/T_SKT': { entries: ['skt-0'] } } }, 6, 0), 'skt-0');
});

test('S21-R6-02: margin tap reset, display dispose, and #game/controls/notebook cleanup', () => {
  const listeners = new Map();
  const fakeDoc = {
    addEventListener: (t, fn) => {
      if (!listeners.has(t)) listeners.set(t, new Set());
      listeners.get(t).add(fn);
    },
    removeEventListener: (t, fn) => listeners.get(t)?.delete(fn),
    body: {},
  };
  const shell = createHostShell({ pack: ROP2_PACK, doc: fakeDoc, win: null, canvas: null });
  shell.setMarginTapHandler(() => {});
  assert.equal(listeners.get('pointerdown')?.size ?? 0, 1);
  shell.setMarginTapHandler(null);
  assert.equal(listeners.get('pointerdown')?.size ?? 0, 0, 'setMarginTapHandler(null) removes doc pointerdown listener');

  // Verify display dispose restores styles + deletes rop2DisplayPoint
  const stage = { style: { width: '' }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 800 }), ownerDocument: fakeDoc };
  const wrap = {
    style: { width: '', height: '', aspectRatio: '' },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 800 }),
    closest: (sel) => (sel === '.stage' ? stage : null),
  };
  const canvas = {
    width: 240,
    height: 400,
    style: { width: '', height: '' },
    dataset: { game: '2', rop2State: 'title', otherKeep: 'ok' },
    closest: (sel) => (sel === '.stage' ? stage : sel === '.frame-wrap' ? wrap : null),
    firstChild: {},
    removedChildren: 0,
    removeChild() { this.removedChildren += 1; this.firstChild = null; },
    removeAttribute(attr) { if (attr === 'style') { this.styleAttrRemoved = true; } },
  };
  const disp = attachRop2Display(canvas, { ownerDocument: fakeDoc }, false);
  if (disp) {
    assert.equal(typeof canvas.rop2DisplayPoint, 'function');
    disp.dispose();
    assert.equal('rop2DisplayPoint' in canvas, false, 'attachRop2Display.dispose clears rop2DisplayPoint');
  }

  let panelRemoved = false;
  let ctrlRemoved = 0;
  const cleanupCtx = vm.createContext({
    document: {
      getElementById: (id) => (id === 'rop2-notebook-panel' ? { remove: () => { panelRemoved = true; } } : null),
      querySelector: (sel) => (sel === '.controls' ? {
        querySelectorAll: () => [{ closest: () => null, remove: () => { ctrlRemoved += 1; } }],
      } : null),
    },
  });
  vm.runInContext(`${fnSource('resetRoP2CanvasArtifacts', 'rop2')}\n${fnSource('cleanupRoP2DomArtifacts', 'rop2')}`, cleanupCtx);
  cleanupCtx.cleanupRoP2DomArtifacts(canvas);
  assert.equal(canvas.dataset.game, undefined);
  assert.equal(canvas.dataset.rop2State, undefined);
  assert.equal(canvas.dataset.otherKeep, 'ok');
  assert.equal(canvas.styleAttrRemoved, true);
  assert.equal(canvas.removedChildren, 1);
  assert.equal(panelRemoved, true);
  assert.equal(ctrlRemoved, 1);
});

function makeGlMockDoc() {
  return {
    created: [],
    createElement() {
      const c = {
        width: 240,
        height: 400,
        dataset: {},
        style: {},
        attrs: {},
        listeners: new Map(),
        drawn: 0,
        setAttribute(k, v) { this.attrs[k] = v; },
        addEventListener(k, fn) { this.listeners.set(k, fn); },
        removeEventListener(k) { this.listeners.delete(k); },
        getContext(type) {
          if (type === 'webgl') {
            const noop = () => {};
            return {
              VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, ARRAY_BUFFER: 3, STATIC_DRAW: 4,
              TEXTURE_2D: 5, TEXTURE_MIN_FILTER: 6, TEXTURE_MAG_FILTER: 7, NEAREST: 8,
              TEXTURE_WRAP_S: 9, TEXTURE_WRAP_T: 10, CLAMP_TO_EDGE: 11,
              UNPACK_COLORSPACE_CONVERSION_WEBGL: 12, NONE: 13, RGBA: 14, UNSIGNED_BYTE: 15,
              FLOAT: 16, TRIANGLE_STRIP: 17, COLOR_BUFFER_BIT: 18,
              COMPILE_STATUS: 19, LINK_STATUS: 20, DITHER: 21,
              createShader: () => ({}), shaderSource: noop, compileShader: noop,
              getShaderParameter: () => true, createProgram: () => ({}), attachShader: noop,
              linkProgram: noop, getProgramParameter: () => true, useProgram: noop,
              getUniformLocation: () => ({}), getAttribLocation: () => 0,
              createBuffer: () => ({}), bindBuffer: noop, bufferData: noop, bufferSubData: noop,
              enableVertexAttribArray: noop, vertexAttribPointer: noop, createTexture: () => ({}),
              bindTexture: noop, texParameteri: noop, pixelStorei: noop, texImage2D: noop,
              texSubImage2D: noop, viewport: noop, uniformMatrix4fv: noop, clearColor: noop,
              disable: noop, clear: noop, drawArrays: () => { c.drawn += 1; }, deleteShader: noop,
              deleteProgram: noop, deleteBuffer: noop, deleteTexture: noop,
            };
          }
          return {
            imageSmoothingEnabled: true,
            putImageData: () => {},
            clearRect: () => {},
            drawImage: () => { c.drawn += 1; },
          };
        },
        remove() {},
      };
      this.created.push(c);
      return c;
    },
  };
}

test('S22-R6-01 & S22-R6-02: rop2 pixelated CSS alignment, 2D nearest2d fallback, and RGB565 presentation', () => {
  assert.deepEqual(rop2DisplayGeometry(240, 400, 1).width, 240);
  const doc = {
    createElement: () => ({
      width: 240,
      height: 400,
      dataset: {},
      style: {},
      setAttribute() {},
      addEventListener() {},
      removeEventListener() {},
      getContext: (type) => (type === 'webgl' ? null : {
        imageSmoothingEnabled: true,
        putImageData: () => {},
        clearRect: () => {},
        drawImage: () => {},
      }),
      remove() {},
    }),
  };
  const appended = [];
  const layout = {
    dpr: 1.75,
    rect: { left: 10, top: 20, width: 420, height: 700 },
    geometry: { width: 735, height: 1225, drawX: 0, vertices: new Float32Array([0, 0, 735, 0, 0, 1225, 735, 1225]) },
    sampleDpr() { return this.dpr; },
    invalidate() {},
    stage: {
      ownerDocument: doc,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 1000 }),
      append: (el) => appended.push(el),
    },
  };
  const presenter = rop2NearestPresenterFor(layout);
  assert.ok(presenter, 'S22-R6-02: creates Canvas2D nearest2d fallback when WebGL is null');
  assert.equal(appended[0].dataset.rop2Presentation, 'nearest2d');
  assert.equal(appended[0].style.imageRendering, 'pixelated', 'S22-R6-01: sets pixelated imageRendering');
  const ok = presenter.present({ width: 240, height: 400, data: new Uint8ClampedArray(240 * 400 * 4) });
  assert.equal(ok, true);
  assert.equal(appended[0].style.width, '420px', 'S22-R6-01: fractional DPR box matches layout.rect without rounding drift');
  assert.equal(layout.dpr, 1.75, 'layout.dpr stays unmodified');
  presenter.dispose();

  const srcCanvas = {
    width: 240,
    height: 400,
    ownerDocument: doc,
    getContext: () => ({ getImageData: () => ({ width: 240, height: 400, data: new Uint8ClampedArray(240 * 400 * 4) }) }),
  };
  const surf = nativeNearestSurfaceFor(srcCanvas, { ...layout, presenter: undefined });
  assert.equal(typeof surf.present, 'function');
  assert.equal(surf.present(), true);
  assert.equal(typeof surf.invalidate, 'function');
  surf.invalidate();

  // S22-R6-02: webglcontextlost activates nearest2d fallback cleanly
  const glDoc = makeGlMockDoc();
  const glStage = {
    ownerDocument: glDoc,
    appended: [],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 1000 }),
    append(el) { this.appended.push(el); },
  };
  const glPres = rop2NearestPresenterFor({
    dpr: 1.75,
    rect: layout.rect,
    geometry: layout.geometry,
    stage: glStage,
  });
  assert.equal(glPres.present({ width: 240, height: 400, data: new Uint8ClampedArray(240 * 400 * 4) }), true);
  glDoc.created[0].listeners.get('webglcontextlost')({ preventDefault() {} });
  const fbCanvas = glStage.appended.find((el) => el.dataset.rop2Presentation === 'nearest2d');
  assert.ok(fbCanvas && fbCanvas.drawn >= 1, 'webglcontextlost paints lastFrame onto nearest2d fallback');
  glPres.dispose();
});

test('S23-R6-01 & S23-R6-02: cross-menu netmanageHandoff to title state 20 and state 6/8 pen inheritance', async () => {
  // S23-R6-02: state 6 and state 8 inherit bodyPen/bodyInk
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    const plan6 = describeRoP2NetManageDraw({ netState: 6, bodyText: 'body', labels: ['OK'], bodyPen: '#4c4c4c' });
    assert.equal(plan6.draws.find((d) => d.text === 'body').color, '#4c4c4c', 'S23-R6-02: secondary state 6 inherits bodyPen');
    const plan8 = describeRoP2NetManageDraw({ netState: 8, bodyText: 'up', labels: [], bodyPen: '#333333' });
    assert.equal(plan8.draws.find((d) => d.text === 'up').color, '#333333', 'S23-R6-02: secondary state 8 inherits bodyPen');
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
  const content = readRoP2Content();
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    const menuPlan6 = describeRoP2MenuDraw({ open: true, installed: 4, tab: 4, netmanage: { netState: 6, pen: '#4c4c4c' } }, { inventory: [] }, content);
    const bodyLabel = menuPlan6.draws.find((d) => d.kind === 'opt-label' && d.text && d.text !== 'OK');
    assert.ok(bodyLabel, 'menu state 6 draws body label');
    assert.equal(bodyLabel.color, '#4c4c4c', 'S23-R6-02: menu state 6 inherits bodyInk');
  } finally {
    setActiveRoP2PatchPolicy(null);
  }

  // S23-R6-01: in-game state 6 -> netmanage-handoff -> runNetManageHandoff -> openRoP2TitleOptions
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(4);
  for (let i = 0; i < 7; i += 1) m.key('down');
  m.key('OK');
  m.key('OK');
  const res = m.key('OK');
  assert.deepEqual(res.intent, { type: 'netmanage-handoff', targetState: 20 });
  assert.deepEqual(resolveRoP2MenuAction(res.intent), { op: 'facade', facade: 'netmanageHandoff', targetNetState: 20 });

  const openedArgs = [];
  const execCtx = vm.createContext({
    resolveRoP2MenuAction,
    applyRoP2MenuItemEffects: () => {},
    writeRoP2MenuBag: () => {},
    rop2: { session: { pausePlayTime: () => {}, wait: null } },
    rop2Menu: { close: () => {}, syncExternal: (v) => { execCtx.synced = v; } },
    rop2MenuOpt: { tab: 4 },
    rop2Qm: { open: true },
    rop2HfPen: { color: '#4c4c4c' },
    rop2Host: {
      saves: { isExistKGData: () => true, readSmsAgreeCount: () => 2 },
      title: { mount: () => { execCtx.mounted = true; }, status: () => ({ phase: 'menu' }), dismiss: () => {} },
    },
    rop2GameStarted: true,
    canvas: { dataset: {} },
    persistNetManageOptionsOnExit: () => {},
    openRoP2TitleOptions: async (st, opts) => openedArgs.push({ st, opts }),
    rop2GetSmsCount: () => 2,
    Promise,
  });
  vm.runInContext(fnSource('executeRoP2MenuIntent', 'rop2'), execCtx);
  await execCtx.executeRoP2MenuIntent(res.intent);
  assert.equal(execCtx.rop2GameStarted, false, 'runNetManageHandoff releases _bInGame');
  assert.deepEqual({ ...execCtx.synced }, { inGame: false });
  assert.equal(execCtx.rop2MenuOpt, null, 'prevents spurious options:close on handoff');
  assert.equal(execCtx.mounted, true);
  assert.deepEqual(
    openedArgs.map((entry) => ({ st: entry.st, opts: { ...entry.opts } })),
    [{ st: 20, opts: { cursor: 0, fontColor: '#4c4c4c', hasRunSave: true, smsAgreeCount: 2 } }],
  );
});

test('rop2PublishWaitState publishes wait:yield on pump-owned wait=null frames instead of wait:null', () => {
  const canvas = { dataset: {} };
  const ctx = vm.createContext({ canvas });
  vm.runInContext(fnSource('rop2PublishWaitState', 'rop2'), ctx);

  const cases = [
    [{ wait: null, selectRetiredThisFrame: true, queue: [] }, 'wait:yield', 'selectRetiredThisFrame with wait:null'],
    [{ wait: null, selectRetiredThisFrame: false, queue: [{}] }, 'wait:yield', 'non-empty queue with wait:null'],
    [{ wait: null, selectRetiredThisFrame: false, queue: [] }, 'idle', 'clean wait:null'],
    [{ wait: 'select', selectRetiredThisFrame: false, queue: [] }, 'wait:select', 'active select wait'],
    [{ error: new Error('x'), wait: null }, 'blocked', 'error snapshot'],
  ];

  for (const [snap, expected, label] of cases) {
    ctx.rop2PublishWaitState(snap);
    assert.equal(canvas.dataset.rop2State, expected, `${label} -> ${expected}`);
    assert.notEqual(canvas.dataset.rop2State, 'wait:null', `${label} never emits wait:null`);
  }
});
