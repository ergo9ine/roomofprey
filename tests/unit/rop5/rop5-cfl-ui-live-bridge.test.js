// @ts-check
/**
 * Room of Prey 5 — live `cfl-ui` bridge unit tests (Wave 3C-2b).
 *
 * Loads real shipped `gameui.png` blobs (Form 53 `1_52.bin`, Form 14
 * `1_13.bin`), real `sprite.png` sets, real `containers/image.png` dims,
 * and `ROP5_FONT_METRICS` to pin `createRoP5CflUiBridge` mount/sync/tick/
 * paint/unmount/dispose behavior and canonical `cflUiDrawOp` trace emission.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { afterEach } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  decodeFttEntry,
  findFttEntry,
  parseFttContainer,
  parseImageInfos,
  parseImageMappings,
} from '../../../src/platform/primitives/ftt-container.js';
import { roP5SubsHit, roP5SubsRows } from '../../../src/packs/rop5/ui/inquiry.js';
import { createRoP5CflUiBridge, loadRoP5TitleForms } from '../../../src/packs/rop5/host/cfl-ui-bridge.js';
import {
  rop5PlayBacklogClose,
  rop5PlayBacklogOpen,
  rop5PlayBacklogPaint,
  rop5PlayBacklogStep,
  rop5PlayCloseInvenDrawer,
  rop5PlayOpenInvenDrawer,
} from '../../../src/packs/rop5/host/boot-play-input.js';
import {
  rop5PlayPaintRoP5GoalBanner,
  rop5PlayPaintRoP5InvenDrawer,
  rop5PlayPaintJigsowOverlay,
  rop5PlayPaintJigsowPieceOp,
  rop5PlaySceneView,
} from '../../../src/packs/rop5/host/boot-play-view.js';
import { paintRoP5RouterStack } from '../../../src/packs/rop5/render/form-paint.js';
import { paintRoP5Scene, planRoP5Scene } from '../../../src/packs/rop5/render/scene.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { ROP5_FONT_METRICS } from '../../../src/packs/rop5/render/font-metrics.js';
import { setRop5FontMetrics } from '../../../src/packs/rop5/render/typography.js';
import { createRoP5Typewriter } from '../../../src/packs/rop5/ui/dialogue.js';
import { createCflUiManager } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import {
  createCflUiCollectionForm,
  createCflUiExtraForm,
  createCflUiGameMenuForm,
  createCflUiIntroForm,
  createCflUiOptionsForm,
  createCflUiPopupForm,
  createCflUiRouteMapForm,
  createCflUiTitleForm,
} from '../../../src/packs/rop5/ui/cfl-ui/forms/index.js';
import { rop5IntroRequiredSets } from '../../../src/packs/rop5/ui/cfl-ui/forms/intro-form.js';
import {
  ROP5_ROUTE_BITMAP_IMAGES,
  rop5RouteRequiredSets,
} from '../../../src/packs/rop5/ui/cfl-ui/forms/routemap-form.js';
import {
  createCflUiBackLogForm,
  createCflUiBannerForm,
  createCflUiHudForm,
  createCflUiInquiryForm,
  createCflUiInsightForm,
  createCflUiInvenForm,
  createCflUiItemInfoPopupForm,
  createCflUiSelectForm,
  createCflUiStaffRollForm,
  createCflUiSubsForm,
  createCflUiSystemMenuForm,
  createCflUiTalkForm,
  createCflUiWorldMapForm,
} from '../../../src/packs/rop5/ui/cfl-ui/ingame/index.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const CANONICAL_OP_KINDS = new Set(['sprite', 'image', 'text', 'rect', 'number']);

afterEach(() => {
  setRop5FontMetrics(null);
});

/** Run `fn` with real FreeType metrics installed, always cleared in finally. */
function withFontMetrics(fn) {
  try {
    setRop5FontMetrics(ROP5_FONT_METRICS);
    return fn();
  } finally {
    setRop5FontMetrics(null);
  }
}

/** Load and parse one real shipped `gameui.png` form blob (`1_<id-1>.bin`). */
function realParsedForm(formId) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(
    ASSETS5, 'blobs', 'gameui.png', `1_${formId - 1}.bin`,
  )));
  return parseRoP5Form(bytes, { formIndex: formId - 1 });
}

/** Load all shipped image dimensions (`setIndex -> [{ w, h }, ...]`) from `containers/image.png`. */
function loadRealImageSets() {
  const containerBytes = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'containers', 'image.png')));
  const parsed = parseFttContainer(containerBytes, { name: 'image.png' });
  const mapEntry = findFttEntry(parsed, '/0');
  const infoEntry = findFttEntry(parsed, '/1');
  if (!mapEntry || !infoEntry) {
    throw new Error('image.png container missing /0 mapping or /1 info blob');
  }
  const mapBlob = decodeFttEntry(containerBytes, mapEntry, { name: 'image.png' }).data;
  const infoBlob = decodeFttEntry(containerBytes, infoEntry, { name: 'image.png' }).data;
  const mappings = parseImageMappings(mapBlob);
  const { sets } = parseImageInfos(infoBlob, mappings.count);
  const bySet = new Map();
  for (const setInfo of sets) bySet.set(setInfo.index, setInfo.images);
  return bySet;
}

/** Create a read-only asset adapter backed by real `sprite.png` blobs and `image.png` dims. */
function createRealAssets() {
  const imageSets = loadRealImageSets();
  const spriteCache = new Map();
  const spriteDir = path.join(ASSETS5, 'blobs', 'sprite.png');
  /** @type {number[]} */
  const requestedSets = [];
  /** @type {Array<[number, number]>} */
  const requestedImages = [];

  const spriteSet = (setNo) => {
    if (!Number.isInteger(setNo) || setNo < 0) return null;
    if (!spriteCache.has(setNo)) {
      const filePath = path.join(spriteDir, `1_${setNo}.bin`);
      if (!fs.existsSync(filePath)) {
        spriteCache.set(setNo, null);
      } else {
        const bytes = new Uint8Array(fs.readFileSync(filePath));
        spriteCache.set(setNo, parseRoP5SpriteSet(bytes, setNo, { allowTrailing: true }));
      }
    }
    return spriteCache.get(setNo);
  };

  const imageDims = (imgSetNo, imgNo) => {
    const images = imageSets.get(imgSetNo);
    const info = images?.[imgNo];
    if (!info || !Number.isFinite(info.w) || !Number.isFinite(info.h)) return null;
    return { width: info.w, height: info.h };
  };

  return {
    requestedSets,
    requestedImages,
    requestSet(setNo) {
      requestedSets.push(setNo);
      return spriteSet(setNo);
    },
    requestImage(setNo, imgNo) {
      requestedImages.push([setNo, imgNo]);
      return imageDims(setNo, imgNo);
    },
    spriteSet,
    spriteImage(setNo, imgNo) {
      const imgSetNo = spriteSet(setNo)?.header?.imageSetNo;
      if (!Number.isInteger(imgSetNo)) return null;
      return imageDims(imgSetNo, imgNo);
    },
    imageAt(setNo, imgNo) {
      const dims = imageDims(setNo, imgNo);
      return dims ? { drawable: dims, w: dims.width, h: dims.height } : null;
    },
  };
}

/** Minimal non-DOM recording 2D context tracking `fillRect` clears. */
function recordingCtx() {
  /** @type {Array<[number, number, number, number, string]>} */
  const fillRects = [];
  return {
    fillRects,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    font: '',
    textBaseline: '',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
    drawImage() {},
    fillRect(x, y, w, h) { fillRects.push([x, y, w, h, this.fillStyle]); },
    fillText() {},
    strokeText() {},
    measureText(text) { return { width: Array.from(String(text)).length * 10 }; },
    beginPath() {},
    rect() {},
    clip() {},
  };
}

/** Assert a value is a 4-element integer array `[x, y, w, h]`. */
function assertIntRect(value, label) {
  assert.ok(Array.isArray(value) && value.length === 4, `${label} must be a 4-element array`);
  for (let i = 0; i < 4; i += 1) {
    assert.ok(Number.isInteger(value[i]), `${label}[${i}] must be integer, got ${String(value[i])}`);
  }
}

/** Assert every trace event is a canonical `cflUiDrawOp` carrying a valid v1 op. */
function assertCanonicalTraceEvents(events, label) {
  assert.ok(events.length > 0, `${label} must emit at least one cflUiDrawOp event`);
  for (let i = 0; i < events.length; i += 1) {
    const evt = events[i];
    const where = `${label} events[${i}]`;
    assert.equal(evt.kind, 'cflUiDrawOp', `${where} kind must be 'cflUiDrawOp'`);
    const op = evt.op;
    assert.ok(op && typeof op === 'object', `${where}.op must be an object`);
    assert.ok(CANONICAL_OP_KINDS.has(op.kind), `${where}.op non-canonical kind '${String(op.kind)}'`);
    assert.ok(
      Number.isInteger(op.alpha) && op.alpha >= 0 && op.alpha <= 255,
      `${where}.op alpha must be integer 0..255, got ${String(op.alpha)}`,
    );
    assert.ok(
      typeof op.blend === 'string' && op.blend.length > 0,
      `${where}.op blend must be non-empty string, got ${String(op.blend)}`,
    );
    assertIntRect(op.clip, `${where}.op.clip`);
    if (op.kind === 'text' || op.kind === 'rect' || op.kind === 'number') {
      assertIntRect(op.box, `${where}.op.box`);
    }
    if (op.kind === 'sprite' || op.kind === 'image') {
      assert.equal(typeof op.flip, 'boolean', `${where}.op flip must be boolean`);
      assertIntRect(op.srcRect, `${where}.op.srcRect`);
    }
  }
}

/** Build a fresh bridge backed by real Form blobs and an isolated manager. */
function createHarness(opts = {}) {
  const cflUi = createCflUiManager({ surface: SURFACE });
  const assets = createRealAssets();
  /** @type {number[]} */
  const warmed = [];
  /** @type {Array<[number, number]>} */
  const warmedImages = [];
  const artMount = {
    requestSet: (setNo) => { warmed.push(setNo); },
    requestImage: (setNo, imgNo) => { warmedImages.push([setNo, imgNo]); },
  };
  /** @type {any[]} */
  const events = [];
  const forms = new Map([
    [1, realParsedForm(1)],
    [2, realParsedForm(2)],
    [3, realParsedForm(3)],
    [4, realParsedForm(4)],
    [6, realParsedForm(6)],
    [7, realParsedForm(7)],
    [8, realParsedForm(8)],
    [9, realParsedForm(9)],
    [12, realParsedForm(12)],
    [13, realParsedForm(13)],
    [14, realParsedForm(14)],
    [15, realParsedForm(15)],
    [18, realParsedForm(18)],
    [19, realParsedForm(19)],
    [22, realParsedForm(22)],
    [25, realParsedForm(25)],
    [26, realParsedForm(26)],
    [27, realParsedForm(27)],
    [28, realParsedForm(28)],
    [29, realParsedForm(29)],
    [31, realParsedForm(31)],
    [34, realParsedForm(34)],
    [35, realParsedForm(35)],
    [36, realParsedForm(36)],
    [37, realParsedForm(37)],
    [38, realParsedForm(38)],
    [39, realParsedForm(39)],
    [40, realParsedForm(40)],
    [41, realParsedForm(41)],
    [42, realParsedForm(42)],
    [43, realParsedForm(43)],
    [44, realParsedForm(44)],
    [48, realParsedForm(48)],
    [49, realParsedForm(49)],
    [50, realParsedForm(50)],
    [51, realParsedForm(51)],
    [52, realParsedForm(52)],
    [53, realParsedForm(53)],
    [55, realParsedForm(55)],
    [56, realParsedForm(56)],
    [57, realParsedForm(57)],
    [58, realParsedForm(58)],
    [59, realParsedForm(59)],
    [72, realParsedForm(72)],
  ]);
  const bridge = createRoP5CflUiBridge({
    cflUi,
    factories: {
      title: (parsed, initOpts) => createCflUiTitleForm(parsed, initOpts),
      intro: (parsed, initOpts) => createCflUiIntroForm(parsed, initOpts),
      routeMap: (parsed, initOpts) => createCflUiRouteMapForm(parsed, initOpts),
      options: (parsed, initOpts) => createCflUiOptionsForm(parsed, initOpts),
      gameMenu: (parsed, initOpts) => createCflUiGameMenuForm(parsed, initOpts),
      popup: (parsed, initOpts) => createCflUiPopupForm(parsed, initOpts),
      extra: (parsed, initOpts) => createCflUiExtraForm(parsed, initOpts),
      collection: (parsed, initOpts) => createCflUiCollectionForm(parsed, initOpts),
      ...(opts.factories ?? {}),
    },
    ingameFactories: opts.ingameFactories ?? {
      hud: (parsed, initOpts) => createCflUiHudForm(parsed, initOpts),
      talk: (parsed, initOpts) => createCflUiTalkForm(parsed, initOpts),
      select: (parsed, initOpts) => createCflUiSelectForm(parsed, initOpts),
      inven: (parsed, initOpts) => createCflUiInvenForm(parsed, initOpts),
      backLog: (parsed, initOpts) => createCflUiBackLogForm(parsed, initOpts),
      systemMenu: (parsed, initOpts) => createCflUiSystemMenuForm(parsed, initOpts),
      worldMap: (parsed, initOpts) => createCflUiWorldMapForm(parsed, initOpts),
      inquiry: (parsed, initOpts) => createCflUiInquiryForm(parsed, initOpts),
      insight: (parsed, initOpts) => createCflUiInsightForm(parsed, initOpts),
      subs: (parsed, initOpts) => createCflUiSubsForm(parsed, initOpts),
      itemInfoPopup: (parsed, initOpts) => createCflUiItemInfoPopupForm(parsed, initOpts),
      banner: (parsed, initOpts) => createCflUiBannerForm(parsed, initOpts),
      staffRoll: (parsed, initOpts) => createCflUiStaffRollForm(parsed, initOpts),
    },
    minigameFactories: opts.minigameFactories,
    designSurface: SURFACE,
    artMount,
    emitTrace: (event) => { events.push(event); },
    parseForm: opts.parseForm ?? ((formId) => forms.get(formId) ?? null),
  });
  return { cflUi, assets, warmed, warmedImages, events, bridge, forms };
}

test('live bridge: Title Form 53 mounts, ticks, paints canonical cflUiDrawOp events, and unmounts on active=false', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge, forms } = createHarness();
    const ctx = recordingCtx();

    assert.equal(bridge.syncTitle({
      active: true,
      formId: 53,
      parsedForm: forms.get(53),
      versionText: '1.0.0',
    }), true);
    const titleForm = cflUi.getForm(53);
    assert.ok(titleForm, 'Form 53 mounted in cflUi');
    assert.equal(bridge.ownsForm(titleForm), true);
    assert.deepEqual(warmed, [777, 776], 'Title warms sets 777 and 776');

    assert.equal(bridge.tick(assets.spriteSet), true, 'tick advances Form 53 animations');
    assert.equal(bridge.paintTitle(ctx, assets), true);
    assert.deepEqual(ctx.fillRects[0], [0, 0, 960, 640, '#000000'], 'paintTitle clears design canvas black');
    assertCanonicalTraceEvents(events, 'title-1.0.0');

    const ops = events.map((evt) => evt.op);
    assert.ok(ops.every((op) => op.formId === 53), 'all Title ops carry formId 53');
    const versionOp = ops.find((op) => op.kind === 'text' && op.panel === 'VersionText');
    assert.ok(versionOp, 'Title emits VersionText op');
    assert.equal(versionOp.text, '1.0.0');
    assert.equal(versionOp.fontSlot, 1);
    assert.equal(versionOp.fontSize, 20);

    // Syncing a version change reuses the mounted form instance without remounting.
    events.length = 0;
    assert.equal(bridge.syncTitle({
      active: true,
      formId: 53,
      versionText: '2.3.4',
    }), true);
    assert.equal(cflUi.getForm(53), titleForm, 'version sync preserves mounted Form 53 instance');
    assert.equal(bridge.paintTitle(ctx, assets), true);
    assertCanonicalTraceEvents(events, 'title-2.3.4');
    assert.equal(
      events.map((evt) => evt.op).find((op) => op.kind === 'text' && op.panel === 'VersionText')?.text,
      '2.3.4',
    );

    // Deactivating Title unmounts cleanly and stops painting/emitting.
    events.length = 0;
    assert.equal(bridge.syncTitle({ active: false, formId: 53 }), false);
    assert.equal(cflUi.getForm(53), null, 'Form 53 removed from cflUi');
    assert.equal(cflUi.visibleForms().length, 0, 'no visible forms remain');
    assert.equal(bridge.ownsForm(titleForm), false);
    assert.equal(bridge.paintTitle(ctx, assets), false);
    assert.equal(events.length, 0, 'inactive Title emits zero trace events');
  });
});

test('live bridge: Options Form 14 handles both origins, tab switching, value scaling, and router-stack unmount', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();

    // In-game origin (fromMainMenu: false), gameplay tab, vol scaling off defaults.
    const inGameCount = bridge.paintRouterFrame(ctx, {
      screen: 'options',
      fromMainMenu: false,
      tab: 'gameplay',
      optionState: {
        vib: true,
        push: false,
        vol: { bg: 70, eff: 0, voice: 100 },
        memberNo: '42',
        version: '1.2.3',
      },
    }, assets);
    assert.equal(inGameCount, events.length);
    assert.ok(inGameCount > 0, 'in-game Options emits trace ops');
    assertCanonicalTraceEvents(events, 'options-ingame-gameplay');
    assert.deepEqual(warmed, [21, 17, 28, 263, 72, 470], 'Options warms required sprite sets');

    const inGameForm = cflUi.getForm(14);
    assert.ok(inGameForm, 'Form 14 mounted in cflUi');
    assert.equal(bridge.ownsForm(inGameForm), true);
    assert.equal(bridge.tick(assets.spriteSet), true, 'tick advances Form 14 animations');

    const inGameOps = events.map((evt) => evt.op);
    assert.ok(inGameOps.every((op) => op.formId === 14));
    assert.ok(
      inGameOps.some((op) => op.kind === 'sprite' && op.role === 'backdrop' && op.setNo === 21 && op.dataIdx === 23),
      'in-game Options paints SET_21:23 backdrop',
    );
    assert.ok(
      inGameOps.some((op) => op.kind === 'sprite' && op.setNo === 17 && op.dataIdx === 24),
      'in-game Options includes scrolling grid appear leg 17:24',
    );
    assert.equal(inGameOps.find((op) => op.kind === 'text' && op.role === 'vibValue')?.text, 'ON');
    assert.equal(inGameOps.find((op) => op.kind === 'text' && op.role === 'pushValue')?.text, 'OFF');
    assert.equal(
      inGameOps.find((op) => op.kind === 'text' && op.role === 'footer')?.text,
      '카카오 회원번호 : 42\n현재 버전 : 1.2.3',
    );

    // Tab switch gameplay -> sound with vol (0..100 -> 0..10) scaling.
    events.length = 0;
    const soundCount = bridge.paintRouterFrame(ctx, {
      screen: 'options',
      fromMainMenu: false,
      tab: 'sound',
      optionState: {
        vib: true,
        push: false,
        vol: { bg: 70, eff: 0, voice: 100 },
        memberNo: '42',
        version: '1.2.3',
      },
    }, assets);
    assert.equal(soundCount, events.length);
    assertCanonicalTraceEvents(events, 'options-sound-vol');
    assert.equal(cflUi.getForm(14), inGameForm, 'tab switch keeps the mounted Form 14 instance');
    const soundOps = events.map((evt) => evt.op);
    assert.equal(soundOps.find((op) => op.kind === 'text' && op.role === 'bgValue')?.text, '7');
    assert.equal(soundOps.find((op) => op.kind === 'text' && op.role === 'effValue')?.text, 'OFF');
    assert.equal(soundOps.find((op) => op.kind === 'text' && op.role === 'voiceValue')?.text, '10');

    // Direct level override + clamping to 0..10.
    events.length = 0;
    bridge.paintRouterFrame(ctx, {
      screen: 'options',
      fromMainMenu: false,
      tab: 'sound',
      optionState: { level: { bg: 2, eff: -4, voice: 14 } },
    }, assets);
    assertCanonicalTraceEvents(events, 'options-sound-clamped');
    const clampedOps = events.map((evt) => evt.op);
    assert.equal(clampedOps.find((op) => op.kind === 'text' && op.role === 'bgValue')?.text, '2');
    assert.equal(clampedOps.find((op) => op.kind === 'text' && op.role === 'effValue')?.text, 'OFF');
    assert.equal(clampedOps.find((op) => op.kind === 'text' && op.role === 'voiceValue')?.text, '10');

    // Tab switch sound -> gameplay and origin switch to fromMainMenu: true (remounts Form 14).
    events.length = 0;
    const menuCount = bridge.paintRouterFrame(ctx, {
      screen: 'options',
      fromMainMenu: true,
      tab: 'gameplay',
      optionState: { vib: false, push: true, vol: { bg: 50, eff: 50, voice: 50 } },
    }, assets);
    assert.equal(menuCount, events.length);
    assertCanonicalTraceEvents(events, 'options-mainmenu-gameplay');
    const mainMenuForm = cflUi.getForm(14);
    assert.ok(mainMenuForm && mainMenuForm !== inGameForm, 'fromMainMenu change remounts Form 14');
    assert.equal(bridge.ownsForm(inGameForm), false, 'previous Form 14 instance released');
    assert.equal(bridge.ownsForm(mainMenuForm), true);
    const menuOps = events.map((evt) => evt.op);
    assert.ok(
      menuOps.some((op) => op.kind === 'sprite' && op.role === 'backdrop' && op.setNo === 72 && op.dataIdx === 0),
      'main-menu Options paints SET_72:0 backdrop',
    );
    assert.ok(
      menuOps.some((op) => op.kind === 'sprite' && op.role === 'backdrop' && op.setNo === 470 && op.dataIdx === 0),
      'main-menu Options paints SET_470:0 backdrop',
    );
    assert.equal(menuOps.find((op) => op.kind === 'text' && op.role === 'vibValue')?.text, 'OFF');
    assert.equal(menuOps.find((op) => op.kind === 'text' && op.role === 'pushValue')?.text, 'ON');

    // Leaving the router stack unmounts Options cleanly.
    const routerWithoutOptions = {
      stackOf: () => [],
      frameInfoOf: () => null,
      optionStateOf: () => null,
    };
    assert.equal(bridge.syncRouter(routerWithoutOptions), false);
    assert.equal(cflUi.getForm(14), null, 'Form 14 removed when options leaves router stack');
    assert.equal(cflUi.visibleForms().length, 0);
    assert.equal(bridge.ownsForm(mainMenuForm), false);
  });
});

test('live bridge: GameMenu Form 4 mounts, syncs meta/pressed state without remounting, and unmounts', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();

    const firstCount = bridge.paintRouterFrame(ctx, {
      screen: 'gameMenu',
      formId: 4,
      unreadCount: 0,
      gameMenuMeta: {
        mainGoal: '공사현장에서 나가라',
        subGoals: [{ text: '단서 확인', done: false }],
        location: ['폐쇄된 공사장', '서대문구 북아현동'],
      },
    }, assets);
    assert.equal(firstCount, events.length);
    assertCanonicalTraceEvents(events, 'gamemenu-initial');
    assert.deepEqual(warmed, [4, 10, 30, 263, 32], 'GameMenu warms required sprite sets');

    const menuForm = cflUi.getForm(4);
    assert.ok(menuForm, 'Form 4 mounted in cflUi');
    assert.equal(bridge.ownsForm(menuForm), true);
    assert.equal(bridge.tick(assets.spriteSet), true, 'tick advances Form 4 appear animations');
    for (let i = 0; i < 45; i += 1) bridge.tick(assets.spriteSet);

    events.length = 0;
    bridge.paintRouterFrame(ctx, {
      screen: 'gameMenu',
      formId: 4,
      unreadCount: 12,
      pressedPanel: 'CollBut',
      gameMenuMeta: {
        mainGoal: '탈출구를 찾아라',
        subGoals: ['열쇠 획득'],
        location: '지하 통로',
      },
    }, assets);
    assert.equal(cflUi.getForm(4), menuForm, 'meta/pressed update preserves mounted Form 4 instance');
    assertCanonicalTraceEvents(events, 'gamemenu-updated');
    const ops = events.map((evt) => evt.op);
    assert.ok(ops.every((op) => op.formId === 4));
    assert.equal(ops.find((op) => op.kind === 'text' && op.panel === 'MainGoalText')?.text, '탈출구를 찾아라');
    assert.equal(ops.find((op) => op.kind === 'text' && op.panel === 'LocationText')?.text, '지하 통로');
    assert.equal(ops.find((op) => op.kind === 'text' && op.role === 'unread-badge')?.text, '12');

    // Leaving the router stack unmounts GameMenu cleanly.
    const emptyRouter = { stackOf: () => [] };
    assert.equal(bridge.syncRouter(emptyRouter), false);
    assert.equal(cflUi.getForm(4), null);
    assert.equal(bridge.ownsForm(menuForm), false);
  });
});

test('live bridge: Modal Popups Forms 8 and 59 mount, update, remount across formId, and skip info/offline/gameover', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();

    // Non-owned modal paths return -1 untouched.
    assert.equal(bridge.paintRouterFrame(ctx, { screen: 'popupInfo', formId: 99, modal: true, info: { title: 'x' } }, assets), -1);
    assert.equal(bridge.paintRouterFrame(ctx, { screen: 'popupItem', formId: 28, modal: true, info: true, offline: true }, assets), -1);
    assert.equal(bridge.paintRouterFrame(ctx, { screen: 'popup', formId: 59, modal: true, offline: true }, assets), -1);
    assert.equal(bridge.paintRouterFrame(ctx, { screen: 'popup', formId: 8, modal: true, underModal: true }, assets), -1);
    assert.equal(bridge.paintRouterFrame(ctx, { screen: 'gameover', formId: 59, modal: true }, assets), -1);
    assert.equal(bridge.paintRouterFrame(ctx, { screen: 'timeup', formId: 59, modal: true }, assets), -1);
    assert.equal(events.length, 0);

    // Form 8 yes/no with intuition counter and colour tags stripped.
    const count8 = bridge.paintRouterFrame(ctx, {
      screen: 'popup',
      formId: 8,
      modal: true,
      popupType: 1,
      intuitionCount: 109,
      body: '\x071\n이 실마리를 대입하시겠습니까?\x0b',
      buttons: [
        { panel: 'LeftButton', label: '예' },
        { panel: 'RightButton', label: '아니오' },
      ],
    }, assets);
    assert.equal(count8, events.length);
    assertCanonicalTraceEvents(events, 'popup-form8-yesno');
    assert.deepEqual(warmed, [27, 906, 1183], 'Popup warms sets 27, 906, 1183');
    const form8 = cflUi.getForm(8);
    assert.ok(form8);
    assert.equal(bridge.ownsForm(form8), true);
    const ops8 = events.map((evt) => evt.op);
    assert.equal(ops8.find((op) => op.kind === 'text' && op.role === 'body')?.text, '\n이 실마리를 대입하시겠습니까?');
    assert.ok(ops8.some((op) => op.kind === 'image' && op.role === 'intuition-plus'));
    assert.equal(ops8.find((op) => op.kind === 'number' && op.role === 'intuition-count')?.displayText, '99+');

    // In-place update of body & intuition count keeps Form 8 instance.
    events.length = 0;
    bridge.paintRouterFrame(ctx, {
      screen: 'popup',
      formId: 8,
      modal: true,
      popupType: 1,
      intuitionCount: 5,
      body: '다시 시도하시겠습니까?',
      buttons: [
        { panel: 'LeftButton', label: '예' },
        { panel: 'RightButton', label: '아니오' },
      ],
    }, assets);
    assert.equal(cflUi.getForm(8), form8);
    assert.equal(events.map((evt) => evt.op).find((op) => op.kind === 'text' && op.role === 'body')?.text, '다시 시도하시겠습니까?');
    assert.equal(events.map((evt) => evt.op).find((op) => op.kind === 'number' && op.role === 'intuition-count')?.displayText, '5');

    // Switching to Form 59 remounts cleanly.
    events.length = 0;
    const count59 = bridge.paintRouterFrame(ctx, {
      screen: 'confirm',
      formId: 59,
      modal: true,
      popupType: 0,
      onlyText: true,
      body: '메인 화면으로 돌아갑니다.',
      buttons: [{ panel: 'OkBtn', label: '확인' }],
    }, assets);
    assert.equal(count59, events.length);
    assertCanonicalTraceEvents(events, 'popup-form59-ok');
    assert.equal(cflUi.getForm(8), null, 'Form 8 unmounted when replaced by Form 59');
    const form59 = cflUi.getForm(59);
    assert.ok(form59);
    assert.equal(bridge.ownsForm(form59), true);
    assert.equal(events.map((evt) => evt.op).find((op) => op.kind === 'text' && op.role === 'body')?.text, '메인 화면으로 돌아갑니다.');
    assert.equal(events.map((evt) => evt.op).find((op) => op.kind === 'text' && op.role === 'ok')?.text, '확인');

    // Form 59 two-button confirm.
    events.length = 0;
    bridge.paintRouterFrame(ctx, {
      screen: 'confirm',
      formId: 59,
      modal: true,
      popupType: 2,
      body: '종료하시겠습니까?',
      buttons: [
        { panel: 'pnlTouch_LeftBtn', label: '예' },
        { panel: 'pnlTouch_RightBtn', label: '아니오' },
      ],
    }, assets);
    assertCanonicalTraceEvents(events, 'popup-form59-yesno');
    assert.equal(events.map((evt) => evt.op).find((op) => op.kind === 'text' && op.role === 'yes')?.text, '예');
    assert.equal(events.map((evt) => evt.op).find((op) => op.kind === 'text' && op.role === 'no')?.text, '아니오');

    // Unmount via syncRouter.
    assert.equal(bridge.syncRouter({ stackOf: () => [] }), false);
    assert.equal(cflUi.getForm(59), null);
    assert.equal(bridge.ownsForm(form59), false);
  });
});

test('live bridge: Extra hub Form 48 mounts, syncs counts, skips offline/unknown forms, and unmounts', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();

    // Offline and non-Extra formIds return -1 untouched.
    assert.equal(bridge.paintRouterFrame(ctx, { screen: 'extra', formId: 48, offline: true }, assets), -1);
    assert.equal(bridge.paintRouterFrame(ctx, { screen: 'extra', formId: 49, offline: true }, assets), -1);
    assert.equal(bridge.paintRouterFrame(ctx, { screen: 'extra', formId: 99 }, assets), -1);
    assert.equal(events.length, 0);

    const extraCount = bridge.paintRouterFrame(ctx, {
      screen: 'extra',
      formId: 48,
      extraView: {
        hub: true,
        categories: [
          { unlocked: 2, total: 55, unread: 1 },
          { unlocked: 2, total: 47, unread: 0 },
          { unlocked: 2, total: 113, unread: 2 },
          { unlocked: 2, total: 39, unread: 0 },
        ],
      },
    }, assets);
    assert.equal(extraCount, events.length);
    assertCanonicalTraceEvents(events, 'extra-main-48');
    assert.deepEqual(warmed, [465, 507, 263, 30, 32], 'Extra Form 48 warms required sprite sets');
    const extraForm = cflUi.getForm(48);
    assert.ok(extraForm);
    assert.equal(bridge.ownsForm(extraForm), true);
    assert.equal(
      events.map((evt) => evt.op).find((op) => op.kind === 'text' && op.role === 'footerRate')?.text,
      '3% (8/254)',
    );

    // State update keeps the mounted Form 48 instance.
    events.length = 0;
    bridge.paintRouterFrame(ctx, {
      screen: 'extra',
      formId: 48,
      vmView: {
        hub: true,
        categories: [
          { unlocked: 10, total: 55, unread: 0 },
          { unlocked: 10, total: 47, unread: 0 },
          { unlocked: 10, total: 113, unread: 0 },
          { unlocked: 10, total: 39, unread: 0 },
        ],
      },
    }, assets);
    assert.equal(cflUi.getForm(48), extraForm);
    assert.equal(
      events.map((evt) => evt.op).find((op) => op.kind === 'text' && op.role === 'footerRate')?.text,
      '15% (40/254)',
    );

    assert.equal(bridge.syncRouter({ stackOf: () => [] }), false);
    assert.equal(cflUi.getForm(48), null);
    assert.equal(bridge.ownsForm(extraForm), false);
  });
});

test('live bridge: Collection intro mounts Forms 12, 55, and 58, scopes in order, handles missing Form 12, and unmounts', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();
    /** @type {number[]} */
    const scopes = [];

    // Offline and unknown formIds return -1 untouched.
    assert.equal(bridge.paintRouterFrame(ctx, { screen: 'collection', formId: 12, offline: true, collectionView: { tab: 'intro' } }, assets), -1);
    assert.equal(bridge.paintRouterFrame(ctx, { screen: 'collection', formId: 99 }, assets), -1);
    assert.equal(events.length, 0);

    const collCount = bridge.paintRouterFrame(ctx, {
      screen: 'collection',
      formId: 12,
      onFormScope: (id) => { scopes.push(id); },
      collectionView: {
        tab: 'intro',
        tabCounts: [48, 48, 48, 42],
        state: {
          counts: { unlocked: 173, total: 544 },
        },
      },
    }, assets);
    assert.equal(collCount, events.length);
    assert.deepEqual(scopes, [12, 55, 58], 'Collection intro scopes Form 12, Form 55, then Form 58');
    assertCanonicalTraceEvents(events, 'collection-intro-55-58');
    assert.deepEqual(warmed, [17, 19, 21, 30, 32, 263, 1127, 1128, 1130], 'Collection intro warms required sprite sets');

    const form12 = cflUi.getForm(12);
    const form55 = cflUi.getForm(55);
    const form58 = cflUi.getForm(58);
    assert.ok(form12 && form55 && form58, 'Forms 12, 55, and 58 mounted in cflUi');
    assert.equal(bridge.ownsForm(form12), true);
    assert.equal(bridge.ownsForm(form55), true);
    assert.equal(bridge.ownsForm(form58), true);
    const ops = events.map((evt) => evt.op);
    assert.equal(ops.find((op) => op.kind === 'text' && op.role === 'totalPercent')?.text, '31% (173/544)');
    assert.equal(ops.find((op) => op.kind === 'text' && op.role === 'emptyGoalStatus')?.text, '현재 목표와 관련된 정보가 없습니다.');
    assert.deepEqual(
      ops.filter((op) => op.kind === 'number' && op.role === 'tabCount').map((op) => op.value),
      [48, 48, 48, 42],
    );

    // Updating unlocked/hasTargetGoal/tabCounts preserves mounted instances.
    events.length = 0;
    bridge.paintRouterFrame(ctx, {
      screen: 'collection',
      formId: 12,
      collectionView: {
        tab: 'intro',
        hasTargetGoal: true,
        targetGoals: [{ title: '목표 단서' }],
        tabCounts: [5, 0, 12, 100],
        state: {
          counts: { unlocked: 272, total: 544 },
        },
      },
    }, assets);
    assert.equal(cflUi.getForm(12), form12);
    assert.equal(cflUi.getForm(55), form55);
    assert.equal(cflUi.getForm(58), form58);
    const updatedOps = events.map((evt) => evt.op);
    assert.equal(updatedOps.find((op) => op.kind === 'text' && op.role === 'totalPercent')?.text, '50% (272/544)');
    assert.equal(updatedOps.some((op) => op.kind === 'text' && op.role === 'emptyGoalStatus'), false);
    assert.deepEqual(
      updatedOps.filter((op) => op.kind === 'number' && op.role === 'tabCount').map((op) => op.value),
      [5, 12, 100],
    );

    // Leaving collection unmounts Forms 12, 55, and 58.
    assert.equal(bridge.syncRouter({ stackOf: () => [] }), false);
    assert.equal(cflUi.getForm(12), null);
    assert.equal(cflUi.getForm(55), null);
    assert.equal(cflUi.getForm(58), null);
    assert.equal(bridge.ownsForm(form12), false);
    assert.equal(bridge.ownsForm(form55), false);
    assert.equal(bridge.ownsForm(form58), false);

    // Missing Form 12 blob degrades gracefully to Forms 55 + 58 without failing.
    const no12Forms = new Map([[55, realParsedForm(55)], [58, realParsedForm(58)]]);
    const no12 = createHarness({ parseForm: (id) => no12Forms.get(id) ?? null });
    /** @type {number[]} */
    const no12Scopes = [];
    assert.ok(no12.bridge.paintRouterFrame(ctx, {
      screen: 'collection',
      formId: 12,
      onFormScope: (id) => { no12Scopes.push(id); },
      collectionView: { tab: 'intro', tabCounts: [1, 0, 0, 0], state: { counts: { unlocked: 10, total: 544 } } },
    }, no12.assets) > 0);
    assert.deepEqual(no12Scopes, [55, 58], 'without Form 12 blob, intro scopes [55, 58]');
    assert.equal(no12.cflUi.getForm(12), null);
    assert.ok(no12.cflUi.getForm(55) && no12.cflUi.getForm(58));
  });
});

test('live bridge: unowned router screens return -1 untouched', () => {
  withFontMetrics(() => {
    const { cflUi, assets, events, bridge } = createHarness();
    const ctx = recordingCtx();

    assert.equal(bridge.paintRouterFrame(ctx, { screen: 'unknown', formId: 99 }, assets), -1);
    assert.equal(bridge.paintRouterFrame(ctx, { screen: 'extra', formId: 48, offline: true }, assets), -1);
    assert.equal(events.length, 0, 'unowned screens emit zero trace events');
    assert.equal(cflUi.visibleForms().length, 0, 'unowned screens mount zero forms');
    assert.equal(ctx.fillRects.length, 0, 'unowned screens leave ctx untouched');
  });
});

test('live bridge: dispose cleans up all mounted forms with zero leaks', () => {
  withFontMetrics(() => {
    const { cflUi, assets, events, bridge, forms } = createHarness();
    const ctx = recordingCtx();

    assert.equal(bridge.syncTitle({ active: true, formId: 53, parsedForm: forms.get(53) }), true);
    assert.ok(bridge.paintRouterFrame(ctx, { screen: 'options', fromMainMenu: false }, assets) > 0);
    assert.ok(bridge.paintRouterFrame(ctx, { screen: 'gameMenu', formId: 4 }, assets) > 0);
    assert.ok(bridge.paintRouterFrame(ctx, { screen: 'popup', formId: 8, modal: true, body: 'hi' }, assets) > 0);
    assert.ok(bridge.paintRouterFrame(ctx, { screen: 'extra', formId: 48 }, assets) > 0);
    assert.ok(bridge.paintRouterFrame(ctx, { screen: 'collection', formId: 12, collectionView: { tab: 'intro' } }, assets) > 0);
    assert.equal(bridge.syncInven({
      active: true,
      model: { open: true, curSelSlot: 0, items: [{ slot: 0, itemIdx: 1, imgSet: 981, imgNo: 0, name: '열쇠', desc: '낡은 열쇠' }] },
    }), true);
    assert.equal(bridge.syncBackLog({
      active: true,
      view: { entries: [{ speaker: 0, speakerName: '화자', voice: -1, text: '기록' }] },
    }), true);
    assert.equal(bridge.syncStaffRoll({
      active: true,
      scrollY: 100,
      lines: ['제작진'],
    }), true);
    const ids = [53, 14, 4, 8, 48, 12, 55, 58, 3, 9, 72];
    const mounted = ids.map((id) => cflUi.getForm(id));
    assert.ok(mounted.every(Boolean), 'all 11 live forms mounted before dispose');
    assert.equal(cflUi.visibleForms().length, 11);
    assert.ok(mounted.every((form) => bridge.ownsForm(form)));

    events.length = 0;
    bridge.dispose();
    assert.equal(cflUi.visibleForms().length, 0, 'dispose leaves zero visible forms');
    assert.equal(cflUi.stack.entries().length, 0, 'dispose leaves empty form stack');
    for (const id of ids) {
      assert.equal(cflUi.getForm(id), null);
    }
    assert.ok(mounted.every((form) => !bridge.ownsForm(form)));
    assert.equal(bridge.tick(assets.spriteSet), false);
    assert.equal(bridge.paintTitle(ctx, assets), false);
    assert.equal(events.length, 0);

    // Second dispose is a safe no-op.
    bridge.dispose();
    assert.equal(cflUi.visibleForms().length, 0);
  });
});

test('live bridge: Inven Form 3 mounts, updates without resetting appear anim, warms assets, unmounts, and falls back', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();
    const model = {
      open: true,
      curSelSlot: 0,
      items: [
        { slot: 0, itemIdx: 1, imgSet: 981, imgNo: 0, name: '열쇠', desc: '잠긴 문을 여는 열쇠' },
        { slot: 2, itemIdx: 2, imgSet: 981, imgNo: 0, name: '메모', desc: '젖은 쪽지' },
      ],
      passChars: [{ charId: 1, charSetNo: 100 }],
    };

    const count = bridge.paintInven(ctx, model, assets, { pressedId: null, slideFrames: 0 });
    assert.equal(count, events.length);
    assertCanonicalTraceEvents(events, 'inven-initial');
    const invenForm = cflUi.getForm(3);
    assert.ok(invenForm, 'Form 3 mounted in cflUi');
    assert.equal(bridge.ownsForm(invenForm), true);
    assert.deepEqual(warmed, [230], 'Inven sync warms SET_230 on artMount');
    assert.ok(assets.requestedSets.includes(230), 'paintInven warms SET_230 on assets');
    assert.ok(assets.requestedSets.includes(100), 'paintInven warms passChar sprite set');
    assert.ok(
      assets.requestedImages.some(([setNo, imgNo]) => setNo === 981 && imgNo === 0),
      'paintInven warms item image ref via requestImage',
    );
    const initialOps = events.map((evt) => evt.op);
    assert.ok(initialOps.every((op) => op.formId === 3), 'all Inven ops carry formId 3');
    assert.equal(initialOps.find((op) => op.kind === 'text' && op.panel === 'DescText')?.text, '잠긴 문을 여는 열쇠');

    // Advance appear legs (BG 230:14 -> 230:13, strip 230:17 -> 230:16, etc.) via SPRITE_END.
    assert.equal(bridge.tick(assets.spriteSet), true, 'tick advances Form 3 appear animations');
    for (let i = 0; i < 40; i += 1) bridge.tick(assets.spriteSet);
    const bgAppear = invenForm.controlByReg(1);
    const bgRest = invenForm.controlByReg(0);
    assert.equal((bgAppear.idWord & 0x8000) !== 0, true, 'BG appear hidden after SPRITE_END');
    assert.equal((bgRest.idWord & 0x8000) === 0, true, 'BG rest visible after SPRITE_END');

    // State update (curSelSlot, pressedId, slideFrames) reuses mounted instance without resetting appear.
    events.length = 0;
    const updatedCount = bridge.paintInven(
      ctx,
      { ...model, curSelSlot: 2 },
      assets,
      { pressedId: 'cancel', slideFrames: 2 },
    );
    assert.equal(updatedCount, events.length);
    assert.equal(cflUi.getForm(3), invenForm, 'state update preserves Form 3 instance');
    assert.equal((bgAppear.idWord & 0x8000) !== 0, true, 'state update does not restart BG appear');
    assert.equal((bgRest.idWord & 0x8000) === 0, true, 'BG rest remains visible');
    assert.equal((invenForm.controlByReg(5).idWord & 0x8000) === 0, true, 'pressedId=cancel reveals pressed sprite');
    const updatedOps = events.map((evt) => evt.op);
    assert.equal(updatedOps.find((op) => op.kind === 'text' && op.panel === 'DescText')?.text, '젖은 쪽지');

    // Closing via open:false or active:false unmounts cleanly.
    events.length = 0;
    assert.equal(bridge.paintInven(ctx, { open: false }, assets), 0);
    assert.equal(cflUi.getForm(3), null);
    assert.equal(bridge.ownsForm(invenForm), false);
    assert.equal(bridge.syncInven({ active: false, model }), false);
    assert.equal(events.length, 0);

    // Fallback: factory fallback via `factories.inven` works, and missing factory/form returns -1.
    const fb = createHarness({
      ingameFactories: null,
      factories: { inven: (parsed, initOpts) => createCflUiInvenForm(parsed, initOpts) },
    });
    assert.ok(fb.bridge.paintInven(ctx, model, fb.assets) > 0, 'falls back to factories.inven');
    const noFactory = createHarness({ ingameFactories: {}, factories: {} });
    assert.equal(noFactory.bridge.paintInven(ctx, model, noFactory.assets), -1);
    const noForm = createHarness({ parseForm: () => null });
    assert.equal(noForm.bridge.paintInven(ctx, model, noForm.assets), -1);
  });
});

test('live bridge: BackLog Form 9 mounts, advances SPRITE_END without reset on scroll/entry updates, unmounts, and falls back', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();
    const longEntries = Array.from({ length: 16 }, (_, idx) => ({
      speaker: idx % 2,
      speakerName: idx % 2 === 0 ? '강현우' : '서연',
      voice: idx === 15 ? 42 : -1,
      text: `대사 기록 ${idx + 1}번째 줄입니다.`,
    }));

    const initialCount = bridge.paintBackLog(ctx, { entries: longEntries, voiceBought: true }, assets);
    assert.equal(initialCount, events.length);
    assertCanonicalTraceEvents(events, 'backlog-initial');
    const backLogForm = cflUi.getForm(9);
    assert.ok(backLogForm, 'Form 9 mounted in cflUi');
    assert.equal(bridge.ownsForm(backLogForm), true);
    assert.deepEqual(warmed, [15, 16, 17], 'BackLog sync warms SET_15/16/17 on artMount');
    assert.deepEqual(assets.requestedSets.slice(0, 3), [15, 16, 17], 'paintBackLog warms SET_15/16/17 on assets');
    assert.ok(events.every((evt) => evt.op.formId === 9), 'all BackLog ops carry formId 9');

    // Before title appear ends, log area (reg 25) stays hidden.
    assert.equal((backLogForm.controlByReg(25).idWord & 0x8000) !== 0, true, 'area hidden during appear');
    assert.equal(bridge.tick(assets.spriteSet), true, 'tick advances Form 9 appear animations');
    for (let i = 0; i < 40; i += 1) bridge.tick(assets.spriteSet);
    assert.equal((backLogForm.controlByReg(14).idWord & 0x8000) !== 0, true, 'title appear hidden after SPRITE_END');
    assert.equal((backLogForm.controlByReg(25).idWord & 0x8000) === 0, true, 'area revealed after SPRITE_END');

    // Scrolling and updating entries reuse Form 9 instance without restarting appear animations.
    events.length = 0;
    const scrolledCount = bridge.paintBackLog(
      ctx,
      { entries: longEntries, scrollOffset: 0, pressedPanel: 'up', voiceBought: true },
      assets,
    );
    assert.equal(scrolledCount, events.length);
    assert.equal(cflUi.getForm(9), backLogForm, 'scroll/pressed update preserves Form 9 instance');
    assert.equal((backLogForm.controlByReg(14).idWord & 0x8000) !== 0, true, 'title appear not restarted on scroll');
    assert.equal((backLogForm.controlByReg(25).idWord & 0x8000) === 0, true, 'area remains revealed');
    assert.equal((backLogForm.controlByReg(20).idWord & 0x8000) === 0, true, 'pressedPanel=up shows pressed up sprite');
    const scrolledOps = events.map((evt) => evt.op);
    assert.ok(scrolledOps.some((op) => op.kind === 'text' && op.text.includes('1번째')), 'top entry visible after scroll');

    const appended = [...longEntries, { speaker: 0, speakerName: '강현우', voice: -1, text: '새로 추가된 대사' }];
    events.length = 0;
    bridge.paintBackLog(ctx, { entries: appended, voiceBought: false }, assets);
    assert.equal(cflUi.getForm(9), backLogForm, 'entry update preserves Form 9 instance');
    assert.equal((backLogForm.controlByReg(14).idWord & 0x8000) !== 0, true, 'title appear not restarted on entry update');
    assert.ok(events.map((evt) => evt.op).some((op) => op.kind === 'text' && op.text === '새로 추가된 대사'));

    // Close via active:false or null view unmounts cleanly.
    events.length = 0;
    assert.equal(bridge.paintBackLog(ctx, null, assets), 0);
    assert.equal(cflUi.getForm(9), null);
    assert.equal(bridge.ownsForm(backLogForm), false);
    assert.equal(bridge.syncBackLog({ active: false, view: { entries: appended } }), false);
    assert.equal(events.length, 0);

    // Missing factory / missing form returns -1 cleanly.
    const noFactory = createHarness({ ingameFactories: {}, factories: {} });
    assert.equal(noFactory.bridge.paintBackLog(ctx, { entries: longEntries }, noFactory.assets), -1);
    const noForm = createHarness({ parseForm: () => null });
    assert.equal(noForm.bridge.paintBackLog(ctx, { entries: longEntries }, noForm.assets), -1);
  });
});

test('loadRoP5TitleForms preloads all 22 live InGame/Title/Minigame forms and degrades cleanly on partial stubs', async () => {
  const realFetch = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS5, rel)));
  const expectedIds = [1, 2, 3, 6, 7, 9, 18, 19, 25, 26, 27, 36, 37, 38, 39, 40, 41, 42, 44, 53, 54, 72];
  const loaded = await loadRoP5TitleForms(realFetch);
  assert.deepEqual(Object.keys(loaded).map(Number).sort((a, b) => a - b), expectedIds);
  for (const id of expectedIds) assert.equal(loaded[id].formId, id);

  const partial = await loadRoP5TitleForms(async (rel) => {
    if (rel.endsWith('1_52.bin') || rel.endsWith('1_8.bin')) return realFetch(rel);
    throw new Error(`missing:${rel}`);
  });
  assert.deepEqual(Object.keys(partial).map(Number).sort((a, b) => a - b), [9, 53]);
  assert.deepEqual(await loadRoP5TitleForms(/** @type {any} */ (null)), {});
});

test('boot-play-input and boot-play-view wire syncInven/paintInven and syncBackLog/paintBackLog', () => {
  withFontMetrics(() => {
    const { cflUi, assets, events, bridge } = createHarness();
    const ctx = recordingCtx();
    const slot0 = { size: 38, height: 50, measure: () => 20 };
    /** @type {any} */
    const rt = {
      surface: SURFACE,
      tables: null,
      invenDrawer: null,
      invenCapture: null,
      invenPressedId: null,
      invenSlideFrames: 0,
      invenTick: 0,
      invenForm: null,
      hudState: { passArt: 'rest' },
      item: { snapshot: () => ({ slots: [1, -1], imgSets: [981, -1], imgNos: [0, 0], curSlot: 0 }) },
      mount: { requestSet() {}, requestImage() {} },
      router: { noteHostForm() {} },
      eventLog: [],
      audioLog: [],
      audio: {},
      backlog: null,
      backlogMeasure: { session: null, cache: null },
      session: { vmPrintState: () => ({ backlog: [{ speaker: -1, voice: -1, text: '테스트 기록' }] }) },
      slotFonts: { slot0 },
      measureBytes: () => 20,
      playPatchPolicy: null,
      choiceOpen: false,
      now: () => 0,
      classifyRoP5Flick: () => null,
      frozenPlay: (v) => Object.freeze(v),
      backlogAudio: () => {},
      backlogTouch: (rec) => {
        if (rec.phase === 'release') rt.backlog = null;
      },
      cflUiBridge: bridge,
    };

    const opened = rop5PlayOpenInvenDrawer(rt, 'itembut');
    assert.equal(opened.status, 'drawer-open');
    assert.ok(cflUi.getForm(3), 'openInvenDrawer mounts Form 3 via bridge');
    assert.ok(rop5PlayPaintRoP5InvenDrawer(rt, ctx, assets) > 0);
    assert.ok(events.some((evt) => evt.op.formId === 3));
    assert.equal(rop5PlayCloseInvenDrawer(rt, 'cancel'), true);
    assert.equal(cflUi.getForm(3), null, 'closeInvenDrawer unmounts Form 3 via bridge');

    events.length = 0;
    assert.equal(rop5PlayBacklogOpen(rt, 'talk'), true);
    assert.ok(cflUi.getForm(9), 'backlogOpen mounts Form 9 via bridge');
    rop5PlayBacklogStep(rt);
    assert.ok(rop5PlayBacklogPaint(rt, ctx, assets) > 0);
    assert.ok(events.some((evt) => evt.op.formId === 9));
    assert.equal(rop5PlayBacklogClose(rt, 'escape'), true);
    assert.equal(cflUi.getForm(9), null, 'backlogClose unmounts Form 9 via bridge');
  });
});

test('live bridge: SystemMenu Form 13 mounts, maps pressed panels, ticks without reset, unmounts, and falls back', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();

    assert.ok(bridge.paintRouterFrame(ctx, { screen: 'menu', formId: 13 }, assets) > 0);
    assertCanonicalTraceEvents(events, 'systemmenu-rest');
    assert.deepEqual(warmed, [18, 21, 263], 'SystemMenu warms SET_18, SET_21, SET_263');
    const menuForm = cflUi.getForm(13);
    assert.ok(menuForm, 'Form 13 mounted in cflUi');
    assert.equal(bridge.ownsForm(menuForm), true);
    assert.ok(events.every((evt) => evt.op.formId === 13), 'all SystemMenu ops carry formId 13');

    assert.equal(bridge.tick(assets.spriteSet), true, 'tick advances Form 13 animations');
    for (let i = 0; i < 20; i += 1) bridge.tick(assets.spriteSet);
    const noneAppearHiddenBefore = (menuForm.controlByReg(46).idWord & 0x8000) !== 0;
    assert.equal(noneAppearHiddenBefore, true, 'NoneAppear cover hidden after ticks');

    /** @type {Array<[string, number]>} */
    const pressMap = [
      ['OptionBtn', 6],
      ['HelpBtn', 16],
      ['MainMenuBtn', 26],
      ['CancelBtn', 49],
    ];
    for (const [panel, pressedSpriteReg] of pressMap) {
      events.length = 0;
      bridge.paintRouterFrame(ctx, { screen: 'menu', formId: 13, pressedPanel: panel }, assets);
      assert.equal(cflUi.getForm(13), menuForm, `pressedPanel=${panel} keeps Form 13 instance`);
      assert.equal((menuForm.controlByReg(pressedSpriteReg).idWord & 0x8000) === 0, true, `${panel} shows reg ${pressedSpriteReg}`);
      assert.equal((menuForm.controlByReg(46).idWord & 0x8000) !== 0, true, `${panel} does not reset NoneAppear`);
    }

    assert.equal(bridge.syncRouter({ stackOf: () => [] }), false);
    assert.equal(cflUi.getForm(13), null);
    assert.equal(bridge.ownsForm(menuForm), false);

    const noFactory = createHarness({ ingameFactories: {}, factories: {} });
    assert.equal(noFactory.bridge.paintRouterFrame(ctx, { screen: 'menu', formId: 13 }, noFactory.assets), -1);
  });
});

test('live bridge: WorldMap Form 35 mounts, updates selected pin without remount, warms sets, unmounts, and falls back', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();
    const entries = [
      { index: 0, loc: 0, mapNo: 0, label: '서대문 경찰서', x: 520, y: 420, iconType: 0, current: true },
      { index: 1, loc: 1, mapNo: 1, label: '폐공사장', x: 860, y: 510, iconType: 1, goal: true },
    ];

    assert.ok(bridge.paintRouterFrame(ctx, {
      screen: 'worldmap',
      formId: 35,
      worldmapView: { entries, cursor: 0, selected: -1, camX: 0, camY: 0, closeEnabled: true },
    }, assets) > 0);
    assertCanonicalTraceEvents(events, 'worldmap-initial');
    assert.deepEqual(warmed, [422, 423, 263], 'WorldMap warms SET_422, SET_423, SET_263');
    const wmForm = cflUi.getForm(35);
    assert.ok(wmForm);
    assert.equal(bridge.ownsForm(wmForm), true);
    assert.ok(events.every((evt) => evt.op.formId === 35), 'all WorldMap ops carry formId 35');

    events.length = 0;
    bridge.paintRouterFrame(ctx, {
      screen: 'worldmap',
      formId: 35,
      worldmapView: { entries, cursor: 0, selected: 1, camX: 120, camY: 80, closeEnabled: false },
    }, assets);
    assert.equal(cflUi.getForm(35), wmForm, 'WorldMap state update preserves mounted instance');
    assertCanonicalTraceEvents(events, 'worldmap-updated');
    assert.equal((wmForm.controlByReg(18).idWord & 0x8000) !== 0, true, 'closeEnabled=false hides reg 18');

    // Selecting only a different pin routes through setSelectedPin without remount.
    events.length = 0;
    bridge.paintRouterFrame(ctx, {
      screen: 'worldmap',
      formId: 35,
      worldmapView: { entries, cursor: 0, selected: 0, camX: 120, camY: 80, closeEnabled: false },
    }, assets);
    assert.equal(cflUi.getForm(35), wmForm);
    assertCanonicalTraceEvents(events, 'worldmap-reselect');

    assert.equal(bridge.syncRouter({ stackOf: () => [] }), false);
    assert.equal(cflUi.getForm(35), null);
    assert.equal(bridge.ownsForm(wmForm), false);

    const noFactory = createHarness({ ingameFactories: {}, factories: {} });
    assert.equal(noFactory.bridge.paintRouterFrame(ctx, { screen: 'worldmap', formId: 35 }, noFactory.assets), -1);
  });
});

test('audit #06: changing the inquiry cursor updates the answer independently from the action', () => {
  withFontMetrics(() => {
    const { assets, events, bridge } = createHarness();
    const answerTexts = ['첫 번째 진술입니다.', '두 번째 진술입니다.'];
    for (const cursor of [0, 1, 0]) {
      events.length = 0;
      bridge.paintRouterFrame(recordingCtx(), {
        screen: 'inquiry', formId: 31,
        inquiryView: { stage: 'answer', statement: '누구입니까?', answerLabel: '추궁하기', answerTexts, cursor },
      }, assets);
      assertCanonicalTraceEvents(events, 'inquiry cursor');
      const copy = (role) => events.find((e) => e.op.role === role)?.op.text;
      assert.equal(copy('inquiry-answer'), answerTexts[cursor]);
      assert.equal(copy('inquiry-statement'), '누구입니까?');
      assert.equal(copy('inquiry-answer-label'), '추궁하기');
    }
  });
});

test('audit #10: Subs draws the active question, revealed cards and labels at their hit areas', () => {
  withFontMetrics(() => {
    const { assets, events, bridge } = createHarness();
    const clueTexts = ['쇠파이프: 피 묻은 쇠파이프', '발자국: 신발', '문의 혈흔: 흔적', '단서 4', '단서 5'];
    for (const [shown, clueImgSet] of [[3, 299], [4, 1327], [5, 1329]]) {
      const subsView = {
        stage: 'answer', phase: 'mot', question: { text: '유상일이 든 무기는?' },
        clueTexts, clueImgSet, shown, selected: 0,
      };
      events.length = 0;
      bridge.paintRouterFrame(recordingCtx(), { screen: 'subs', formId: 34, subsView }, assets);
      assertCanonicalTraceEvents(events, 'subs cards');
      const byRole = (role) => events.map((e) => e.op).filter((op) => op.role === role);
      assert.equal(byRole('subs-prompt')[0].text, subsView.question.text);
      assert.deepEqual(byRole('subs-clue-label').map((op) => op.text), clueTexts.slice(0, shown).map((s) => s.split(':')[0]));
      const rows = roP5SubsRows(subsView, 960, 640);
      const cards = byRole('subs-clue');
      assert.equal(cards.length, shown * 2);
      assert.equal(rows.filter((r) => r.kind === 'clue').length, shown);
      for (let i = 0; i < shown; i++) {
        const pair = cards.slice(i * 2, i * 2 + 2);
        assert.deepEqual(pair.map((op) => op.imgNo), [2 * i + 1, 2 * i]);
        assert.ok(pair.every((op) => op.setNo === clueImgSet));
        const { x, y, w, h } = rows.find((r) => r.kind === 'clue' && r.index === i).rect;
        assert.deepEqual(pair[1].box, [x, y, w, h]);
        assert.equal(roP5SubsHit(rows, x + w / 2, y + h / 2)?.index, i);
      }
    }
  });
});

test('audit #14: Insight keeps both multiline clues on screen through confirmation', () => {
  withFontMetrics(() => {
    const { assets, events, bridge } = createHarness();
    const left = '서랍 안의\n미용도구들';
    const right = '미용실 원장은\n오미정일 것이다';
    for (const stage of ['select', 'confirm']) {
      events.length = 0;
      bridge.paintRouterFrame(recordingCtx(), {
        screen: 'insight', formId: 22,
        insightView: { stage, phase: 'mot', clues: { left: [left], right: [right] }, selectedLeft: 0, selectedRight: 0 },
      }, assets);
      assertCanonicalTraceEvents(events, 'insight ' + stage);
      const clues = events.map((e) => e.op).filter((op) => op.role?.startsWith('insight-clue-'));
      assert.deepEqual(clues.map((op) => op.text), [left, right]);
      assert.ok(clues.every((op) => op.box[3] >= 2 * op.lineHeight));
      assert.equal(events.some((e) => e.op.role === 'insight-action' && e.op.text === '통찰'), stage === 'select');
    }
  });
});

test('live bridge: Inquiry Form 31 mounts, diffs state without remount, warms sets, unmounts, and falls back', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();

    assert.ok(bridge.paintRouterFrame(ctx, {
      screen: 'inquiry',
      formId: 31,
      inquiryView: {
        phase: 'answer',
        statement: '그날 밤 아무도 못 봤습니다.',
        answerLabel: '반박하기',
        gauges: [8, 6],
        timerSec: 30,
        intuitionCount: 3,
      },
    }, assets) > 0);
    assertCanonicalTraceEvents(events, 'inquiry-initial');
    assert.deepEqual(warmed, [67, 201, 289, 564, 918], 'Inquiry warms required sprite sets');
    const inqForm = cflUi.getForm(31);
    assert.ok(inqForm);
    assert.equal(bridge.ownsForm(inqForm), true);
    const ops0 = events.map((evt) => evt.op);
    assert.ok(ops0.every((op) => op.formId === 31));
    assert.equal(ops0.find((op) => op.kind === 'text' && op.role === 'inquiry-statement')?.text, '그날 밤 아무도 못 봤습니다.');
    assert.equal(ops0.find((op) => op.kind === 'text' && op.role === 'inquiry-answer-label')?.text, '반박하기');

    events.length = 0;
    bridge.paintRouterFrame(ctx, {
      screen: 'inquiry',
      formId: 31,
      inquiryView: {
        phase: 'answer',
        statement: '사실은 현장에 있었습니다.',
        answerLabel: '추궁하기',
        gauges: [7, 5],
        timerSec: 25,
        intuitionCount: 2,
        pressedPanel: 'pnlQuestBut',
      },
    }, assets);
    assert.equal(cflUi.getForm(31), inqForm, 'Inquiry update preserves mounted instance');
    assertCanonicalTraceEvents(events, 'inquiry-updated');
    const ops1 = events.map((evt) => evt.op);
    assert.equal(ops1.find((op) => op.kind === 'text' && op.role === 'inquiry-statement')?.text, '사실은 현장에 있었습니다.');
    assert.equal((inqForm.controlByReg(57).idWord & 0x8000) === 0, true, 'pressedPanel reveals quest pressed sprite');

    assert.equal(bridge.syncRouter({ stackOf: () => [] }), false);
    assert.equal(cflUi.getForm(31), null);
    assert.equal(bridge.ownsForm(inqForm), false);

    const noFactory = createHarness({ ingameFactories: {}, factories: {} });
    assert.equal(noFactory.bridge.paintRouterFrame(ctx, { screen: 'inquiry', formId: 31 }, noFactory.assets), -1);
  });
});

test('live bridge: Insight Form 22 mounts, diffs state without remount, warms sets, unmounts, and falls back', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();

    assert.ok(bridge.paintRouterFrame(ctx, {
      screen: 'insight',
      formId: 22,
      insightView: { phase: 'intro', prompt: '단서를 조합하십시오' },
    }, assets) > 0);
    assertCanonicalTraceEvents(events, 'insight-intro');
    assert.deepEqual(warmed, [31, 37, 67, 564], 'Insight warms required sprite sets');
    const insForm = cflUi.getForm(22);
    assert.ok(insForm);
    assert.equal(bridge.ownsForm(insForm), true);
    assert.ok(events.every((evt) => evt.op.formId === 22));
    assert.equal(events.map((evt) => evt.op).find((op) => op.kind === 'text' && op.role === 'insight-prompt')?.text, '단서를 조합하십시오');

    events.length = 0;
    bridge.paintRouterFrame(ctx, {
      screen: 'insight',
      formId: 22,
      insightView: {
        phase: 'select',
        clues: { left: ['열쇠', '쪽지'], right: ['시계', '영수증'] },
        selectedLeft: 1,
        selectedRight: 0,
        pressedPanel: 'pnlPlusBut',
      },
    }, assets);
    assert.equal(cflUi.getForm(22), insForm, 'Insight update preserves mounted instance');
    assertCanonicalTraceEvents(events, 'insight-select');
    const ops1 = events.map((evt) => evt.op);
    assert.equal(ops1.find((op) => op.kind === 'text' && op.role === 'insight-clue-left')?.text, '쪽지');
    assert.equal(ops1.find((op) => op.kind === 'text' && op.role === 'insight-clue-right')?.text, '시계');
    assert.equal((insForm.controlByReg(60).idWord & 0x8000) === 0, true, 'pressedPanel reveals plus pressed sprite');

    events.length = 0;
    bridge.paintRouterFrame(ctx, {
      screen: 'insight', formId: 22,
      insightView: { stage: 'confirm', confirmText: '이 조합으로 통찰하시겠습니까?', intu: 3 },
    }, assets);
    assert.equal(cflUi.getForm(22), insForm);
    assert.equal(events.find(({ op }) => op?.role === 'insight-confirm')?.op.text,
      '이 조합으로 통찰하시겠습니까?', 'the live confirmation uses the VM label');

    assert.equal(bridge.syncRouter({ stackOf: () => [] }), false);
    assert.equal(cflUi.getForm(22), null);
    assert.equal(bridge.ownsForm(insForm), false);

    const noFactory = createHarness({ ingameFactories: {}, factories: {} });
    assert.equal(noFactory.bridge.paintRouterFrame(ctx, { screen: 'insight', formId: 22 }, noFactory.assets), -1);
  });
});

test('live bridge: Subs Form 34 mounts, diffs state without remount, warms sets, unmounts, and falls back', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();

    assert.ok(bridge.paintRouterFrame(ctx, {
      screen: 'subs',
      formId: 34,
      subsView: { phase: 'title', title: '질문' },
    }, assets) > 0);
    assertCanonicalTraceEvents(events, 'subs-title');
    assert.deepEqual(warmed, [67, 297, 299, 300, 564], 'Subs warms required sprite sets');
    const subsForm = cflUi.getForm(34);
    assert.ok(subsForm);
    assert.equal(bridge.ownsForm(subsForm), true);
    assert.ok(events.every((evt) => evt.op.formId === 34));
    assert.equal(events.map((evt) => evt.op).find((op) => op.kind === 'text' && op.role === 'subs-title')?.text, '질문');

    events.length = 0;
    bridge.paintRouterFrame(ctx, {
      screen: 'subs',
      formId: 34,
      subsView: {
        phase: 'answer',
        questions: ['첫 번째 의문', '두 번째 의문'],
        selectedIdx: 1,
        timerSec: 12,
        pressedPanel: 'pnlInfoBut',
      },
    }, assets);
    assert.equal(cflUi.getForm(34), subsForm, 'Subs update preserves mounted instance');
    assertCanonicalTraceEvents(events, 'subs-answer');
    const ops1 = events.map((evt) => evt.op);
    assert.equal(ops1.find((op) => op.kind === 'text' && op.role === 'subs-question')?.text, '두 번째 의문');
    assert.equal((subsForm.controlByReg(16).idWord & 0x8000) === 0, true, 'pressedPanel reveals info pressed sprite');

    assert.equal(bridge.syncRouter({ stackOf: () => [] }), false);
    assert.equal(cflUi.getForm(34), null);
    assert.equal(bridge.ownsForm(subsForm), false);

    const noFactory = createHarness({ ingameFactories: {}, factories: {} });
    assert.equal(noFactory.bridge.paintRouterFrame(ctx, { screen: 'subs', formId: 34 }, noFactory.assets), -1);
  });
});

test('live bridge: ItemInfoPopup Forms 28/29 mount, remount on switch, keep offline/unknown -1, and unmount', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();

    assert.equal(bridge.paintRouterFrame(ctx, { screen: 'popupItem', formId: 28, info: true, offline: true }, assets), -1);
    assert.equal(bridge.paintRouterFrame(ctx, { screen: 'popupInfo', formId: 99, info: true }, assets), -1);
    assert.equal(events.length, 0);

    // Mount Form 28 with `info: true` + `body`/`name`/`imgSet`.
    assert.ok(bridge.paintRouterFrame(ctx, {
      screen: 'popupItem',
      formId: 28,
      info: true,
      name: '낡은 열쇠',
      body: '창고 문을 여는 열쇠',
      imgSet: 981,
      imgNo: 0,
      showSkip: true,
    }, assets) > 0);
    assertCanonicalTraceEvents(events, 'iteminfo-28-appear');
    assert.deepEqual(warmed, [85, 86, 1022], 'ItemInfoPopup warms SET_85, SET_86, SET_1022');
    assert.ok(
      assets.requestedImages.some(([setNo, imgNo]) => setNo === 981 && imgNo === 0),
      'ItemInfoPopup warms icon image via requestImage',
    );
    const form28 = cflUi.getForm(28);
    assert.ok(form28);
    assert.equal(bridge.ownsForm(form28), true);
    assert.ok(events.every((evt) => evt.op.formId === 28));

    // Advance appear -> idle, then repaint identical state: phase must NOT restart.
    for (let i = 0; i < 40; i += 1) bridge.tick(assets.spriteSet);
    assert.equal((form28.controlByReg(1).idWord & 0x8000) === 0, true, 'band rest visible after SPRITE_END');
    events.length = 0;
    bridge.paintRouterFrame(ctx, {
      screen: 'popupItem',
      formId: 28,
      info: true,
      name: '낡은 열쇠',
      body: '창고 문을 여는 열쇠',
      imgSet: 981,
      imgNo: 0,
      showSkip: true,
    }, assets);
    assert.equal(cflUi.getForm(28), form28);
    assert.equal((form28.controlByReg(1).idWord & 0x8000) === 0, true, 'identical repaint keeps idle band');
    assert.equal(events.map((evt) => evt.op).find((op) => op.kind === 'text' && op.role === 'popup-title')?.text, '낡은 열쇠');

    // Switching from Form 28 to Form 29 remounts cleanly.
    events.length = 0;
    assert.ok(bridge.paintRouterFrame(ctx, {
      screen: 'popupInfo',
      formId: 29,
      info: { title: '비밀 메모', text: '자정에 뒷문으로 와라', page: 1, showSkip: true },
    }, assets) > 0);
    assertCanonicalTraceEvents(events, 'iteminfo-29-switch');
    assert.equal(cflUi.getForm(28), null, 'Form 28 unmounted when replaced by Form 29');
    const form29 = cflUi.getForm(29);
    assert.ok(form29);
    assert.equal(bridge.ownsForm(form29), true);
    assert.ok(events.every((evt) => evt.op.formId === 29));

    assert.equal(bridge.syncRouter({ stackOf: () => [] }), false);
    assert.equal(cflUi.getForm(29), null);
    assert.equal(bridge.ownsForm(form29), false);

    const noFactory = createHarness({ ingameFactories: {}, factories: {} });
    assert.equal(noFactory.bridge.paintRouterFrame(ctx, { screen: 'popupItem', formId: 28, info: true }, noFactory.assets), -1);
  });
});

test('live bridge: BigGoal Banner Form 27 mounts, paints via rop5PlayPaintRoP5GoalBanner, unmounts on clear, and falls back', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();
    /** @type {any} */
    const rt = {
      surface: SURFACE,
      tables: null,
      goalBanner: { text: '단서를 모두 찾아라', achieved: false, showSkip: false },
      cflUiBridge: bridge,
    };

    assert.ok(rop5PlayPaintRoP5GoalBanner(rt, ctx, assets) > 0);
    assertCanonicalTraceEvents(events, 'biggoal-27-initial');
    assert.deepEqual(warmed, [70], 'BigGoal warms SET_70');
    const bannerForm = cflUi.getForm(27);
    assert.ok(bannerForm);
    assert.equal(bridge.ownsForm(bannerForm), true);
    const ops0 = events.map((evt) => evt.op);
    assert.ok(ops0.every((op) => op.formId === 27));
    assert.equal(ops0.find((op) => op.kind === 'text' && op.role === 'biggoal-text')?.text, '단서를 모두 찾아라');

    // Updating text/achieved reuses the mounted Form 27 instance.
    events.length = 0;
    rt.goalBanner = { text: '목표 달성', achieved: true, showSkip: true };
    assert.ok(rop5PlayPaintRoP5GoalBanner(rt, ctx, assets) > 0);
    assert.equal(cflUi.getForm(27), bannerForm);
    assert.equal(events.map((evt) => evt.op).find((op) => op.kind === 'text' && op.role === 'biggoal-text')?.text, '목표 달성');

    // Clearing rt.goalBanner unmounts Form 27 cleanly.
    events.length = 0;
    rt.goalBanner = null;
    assert.equal(rop5PlayPaintRoP5GoalBanner(rt, ctx, assets), 0);
    assert.equal(cflUi.getForm(27), null);
    assert.equal(bridge.ownsForm(bannerForm), false);
    assert.equal(events.length, 0);

    // Missing factory or form returns -1 on direct paintGoalBanner.
    const noFactory = createHarness({ ingameFactories: {}, factories: {} });
    assert.equal(noFactory.bridge.paintGoalBanner(ctx, { text: 'x' }, noFactory.assets), -1);
    const noForm = createHarness({ parseForm: () => null });
    assert.equal(noForm.bridge.paintGoalBanner(ctx, { text: 'x' }, noForm.assets), -1);
  });
});

test('form-paint: paintRoP5RouterStack routes Wave 4C+5 screens and info popups through cflUiBridge', () => {
  withFontMetrics(() => {
    const { assets, events, bridge, forms } = createHarness();
    const ctx = recordingCtx();
    const screens = [
      { screen: 'menu', formId: 13 },
      { screen: 'worldmap', formId: 35, vmView: { entries: [{ index: 0, loc: 0, label: '경찰서', x: 400, y: 300 }] } },
      { screen: 'inquiry', formId: 31, vmView: { phase: 'answer', statement: '진술' } },
      { screen: 'insight', formId: 22, vmView: { phase: 'intro', prompt: '통찰' } },
      { screen: 'subs', formId: 34, vmView: { phase: 'title', title: '질문' } },
      { screen: 'popupItem', formId: 28, vmView: { name: '메모', desc: '단서 메모' } },
    ];
    for (const spec of screens) {
      events.length = 0;
      const router = {
        stackOf: () => [{ screen: spec.screen, formId: spec.formId }],
        formOf: (id) => forms.get(id) ?? null,
        vmViewOf: (s) => (s === spec.screen ? (spec.vmView ?? null) : null),
        frameInfoOf: () => null,
        rowsOf: () => [],
      };
      const count = paintRoP5RouterStack(ctx, router, assets, { cflUiBridge: bridge, surface: SURFACE });
      assert.ok(count > 0, `${spec.screen} painted via bridge`);
      assert.ok(events.length > 0 && events.every((evt) => evt.op.formId === spec.formId), `${spec.screen} emitted formId ${spec.formId}`);
    }
    bridge.dispose();
  });
});

test('live bridge: Extra subforms 49-52 mount, warm per-form sets, remount on switch, diff without remount, and unmount', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();
    const expectedSets = {
      49: [466, 22, 23, 263, 507],
      50: [467, 22, 23, 263, 507],
      51: [469, 22, 23, 263, 507, 508, 929],
      52: [468, 22, 23, 263, 507, 509],
    };
    const baseView = {
      categories: [
        { unlocked: 1, total: 2, items: [{ id: 0, title: '엔딩 하나', description: '첫 엔딩', unlocked: true }, { id: 1, unlocked: false }] },
        { unlocked: 1, total: 2, items: [{ id: 0, title: '도전 하나', description: '첫 도전', unlocked: true }, { id: 1, unlocked: false }] },
        { unlocked: 1, total: 2, items: [{ id: 0, title: '일러스트 하나', folder: '스토리', unlocked: true }, { id: 1, folder: '보너스', unlocked: false }] },
        { unlocked: 1, total: 2, items: [{ id: 0, title: '메인 테마', folder: 'BGM', unlocked: true }, { id: 1, folder: '보너스', unlocked: false }] },
      ],
    };

    // Start on Form 48 hub, switch 48 -> 49 -> 50 -> 51 -> 52 -> 48.
    assert.ok(bridge.paintRouterFrame(ctx, { screen: 'extra', formId: 48, extraView: { ...baseView, hub: true } }, assets) > 0);
    assert.ok(cflUi.getForm(48));

    let prevId = 48;
    for (const formId of [49, 50, 51, 52]) {
      warmed.length = 0;
      events.length = 0;
      const count = bridge.paintRouterFrame(ctx, {
        screen: 'extra',
        formId: 48,
        extraView: {
          ...baseView,
          hub: false,
          formId,
          activeCategory: formId - 49,
          selectedIndex: 0,
          scrollIndex: 0,
          folderIndex: 0,
          playingIndex: formId === 52 ? 0 : -1,
        },
      }, assets);
      assert.ok(count > 0, `Extra Form ${formId} paints`);
      assertCanonicalTraceEvents(events, `extra-subform-${formId}`);
      assert.deepEqual(warmed, expectedSets[formId], `Extra Form ${formId} warms required sets`);
      assert.equal(cflUi.getForm(prevId), null, `previous Extra Form ${prevId} unmounted`);
      const active = cflUi.getForm(formId);
      assert.ok(active, `Extra Form ${formId} mounted`);
      assert.equal(bridge.ownsForm(active), true);
      assert.ok(events.every((evt) => evt.op.formId === formId), `all ops carry formId ${formId}`);

      // State diff on the same formId keeps the mounted instance.
      events.length = 0;
      bridge.paintRouterFrame(ctx, {
        screen: 'extra',
        formId: 48,
        extraView: {
          ...baseView,
          hub: false,
          formId,
          activeCategory: formId - 49,
          selectedIndex: -1,
          scrollIndex: 0,
          folderIndex: formId >= 51 ? 1 : 0,
          playingIndex: formId === 52 ? 1 : -1,
        },
      }, assets);
      assert.equal(cflUi.getForm(formId), active, `Extra Form ${formId} state diff preserves instance`);
      assertCanonicalTraceEvents(events, `extra-subform-${formId}-updated`);
      prevId = formId;
    }

    // Switch back 52 -> 48 hub.
    events.length = 0;
    assert.ok(bridge.paintRouterFrame(ctx, { screen: 'extra', formId: 48, extraView: { ...baseView, hub: true } }, assets) > 0);
    assert.equal(cflUi.getForm(52), null, 'Form 52 unmounted on return to hub');
    assert.ok(cflUi.getForm(48), 'Form 48 remounted');
    assertCanonicalTraceEvents(events, 'extra-return-48');

    // Unmount cleanly when leaving extra.
    assert.equal(bridge.syncRouter({ stackOf: () => [] }), false);
    assert.equal(cflUi.getForm(48), null);
  });
});

test('live bridge: Collection switches 12+55+58 <-> 12+56+58 <-> 12+57+58 with native scoping', () => {
  withFontMetrics(() => {
    const { cflUi, assets, events, bridge } = createHarness();
    const ctx = recordingCtx();
    /** @type {number[]} */
    const scopes = [];
    const onFormScope = (id) => { scopes.push(id); };
    const charState = {
      items: {
        0: [{
          name: '양태일', gender: '남', age: 34, job: '형사', unlocked: true,
          notes: [{ index: 0, text: '첫 번째 메모', unlocked: true, unread: true }],
        }],
        1: [{ id: 0, title: '살인 사건', tag: '1장', unlocked: true, unread: true }],
        2: [{ id: 0, title: '경찰서', area: '서대문구', unlocked: true }],
        3: [{ id: 0, title: '용어 하나', categoryName: '기초', unlocked: true }],
      },
      counts: { unlocked: 4, total: 544 },
    };

    assert.ok(bridge.paintRouterFrame(ctx, {
      screen: 'collection', formId: 12, onFormScope,
      collectionView: { tab: 'intro', tabCounts: [1, 1, 0, 0], state: charState },
    }, assets) > 0);
    assert.deepEqual(scopes, [12, 55, 58]);
    assertCanonicalTraceEvents(events, 'collection-55');
    const rail58 = cflUi.getForm(58);
    const base12 = cflUi.getForm(12);
    assert.ok(base12 && cflUi.getForm(55) && rail58);

    scopes.length = 0;
    events.length = 0;
    assert.ok(bridge.paintRouterFrame(ctx, {
      screen: 'collection', formId: 12, onFormScope,
      collectionView: { tab: 'character', viewMode: '1card', selected: 0, tabCounts: [1, 1, 0, 0], state: charState },
    }, assets) > 0);
    assert.deepEqual(scopes, [12, 56, 58]);
    assertCanonicalTraceEvents(events, 'collection-56-1card');
    assert.equal(cflUi.getForm(55), null, 'Form 55 unmounted when switching to Form 56');
    const form56 = cflUi.getForm(56);
    assert.ok(form56);
    assert.equal(cflUi.getForm(12), base12, 'Form 12 kept across subform switch');
    assert.equal(cflUi.getForm(58), rail58, 'Form 58 rail kept across subform switch');
    assert.ok(events.map((e) => e.op).some((op) => op.kind === 'text' && op.text === '형사'));

    events.length = 0;
    bridge.paintRouterFrame(ctx, {
      screen: 'collection', formId: 12, onFormScope,
      collectionView: { tab: 'character', viewMode: '2card', selected: 0, tabCounts: [1, 1, 0, 0], state: charState },
    }, assets);
    assert.equal(cflUi.getForm(56), form56, 'viewMode update reuses Form 56');
    assertCanonicalTraceEvents(events, 'collection-56-2card');
    assert.ok(events.map((e) => e.op).some((op) => op.kind === 'text' && op.text === '첫 번째 메모'));

    scopes.length = 0;
    events.length = 0;
    assert.ok(bridge.paintRouterFrame(ctx, {
      screen: 'collection', formId: 12, onFormScope,
      collectionView: { tab: 'case', tabCounts: [1, 1, 0, 0], state: charState },
    }, assets) > 0);
    assert.deepEqual(scopes, [12, 57, 58]);
    assertCanonicalTraceEvents(events, 'collection-57-case');
    assert.equal(cflUi.getForm(56), null, 'Form 56 unmounted when switching to Form 57');
    const form57Case = cflUi.getForm(57);
    assert.ok(form57Case);
    assert.ok(events.map((e) => e.op).some((op) => op.kind === 'text' && op.text === '살인 사건'));

    events.length = 0;
    scopes.length = 0;
    assert.ok(bridge.paintRouterFrame(ctx, {
      screen: 'collection', formId: 12, onFormScope,
      collectionView: { tab: 'location', tabCounts: [1, 1, 0, 0], state: charState },
    }, assets) > 0);
    assert.deepEqual(scopes, [12, 57, 58]);
    const form57Loc = cflUi.getForm(57);
    assert.ok(form57Loc && form57Loc !== form57Case, 'tab switch case -> location remounts Form 57');
    assert.ok(events.map((e) => e.op).some((op) => op.kind === 'text' && op.text === '경찰서'));

    assert.equal(bridge.syncRouter({ stackOf: () => [] }), false);
    for (const id of [12, 55, 56, 57, 58]) assert.equal(cflUi.getForm(id), null);
  });
});

test('live bridge: Collection detail popup Form 15 replaces 12+57+58, scopes [15], and restores intro', () => {
  withFontMetrics(() => {
    const { cflUi, assets, events, bridge } = createHarness();
    const ctx = recordingCtx();
    /** @type {number[]} */
    const scopes = [];
    const onFormScope = (id) => { scopes.push(id); };
    const charState = {
      items: { 1: [{ id: 0, title: '살인 사건', tag: '1장', unlocked: true, unread: true }] },
      counts: { unlocked: 1, total: 544 },
    };

    assert.ok(bridge.paintRouterFrame(ctx, {
      screen: 'collection', formId: 12, onFormScope,
      collectionView: { tab: 'case', tabCounts: [0, 1, 0, 0], state: charState },
    }, assets) > 0);
    assert.deepEqual(scopes, [12, 57, 58]);

    scopes.length = 0;
    events.length = 0;
    assert.ok(bridge.paintRouterFrame(ctx, {
      screen: 'collection', formId: 12, onFormScope,
      collectionView: {
        tab: 'case',
        detailOpen: true,
        detailItem: { title: '살인 사건', categoryLabel: '사건', description: '사건 상세 설명', itemIndex: 1, itemTotal: 10 },
        state: charState,
      },
    }, assets) > 0);
    assert.deepEqual(scopes, [15]);
    assertCanonicalTraceEvents(events, 'collection-15-detail');
    assert.equal(cflUi.getForm(12), null);
    assert.equal(cflUi.getForm(57), null);
    assert.equal(cflUi.getForm(58), null);
    const form15 = cflUi.getForm(15);
    assert.ok(form15 && bridge.ownsForm(form15));
    assert.equal(events.map((e) => e.op).find((op) => op.kind === 'text' && op.role === 'detailTitle')?.text, '살인 사건');
    assert.equal(events.map((e) => e.op).find((op) => op.kind === 'text' && op.role === 'detailBody')?.text, '사건 상세 설명');

    scopes.length = 0;
    assert.ok(bridge.paintRouterFrame(ctx, {
      screen: 'collection', formId: 12, onFormScope,
      collectionView: { tab: 'intro', tabCounts: [0, 0, 0, 0], state: charState },
    }, assets) > 0);
    assert.deepEqual(scopes, [12, 55, 58]);
    assert.equal(cflUi.getForm(15), null);
    assert.ok(cflUi.getForm(12) && cflUi.getForm(55) && cflUi.getForm(58));

    assert.equal(bridge.syncRouter({ stackOf: () => [] }), false);
    for (const id of [12, 15, 55, 56, 57, 58]) assert.equal(cflUi.getForm(id), null);
  });
});

test('live bridge: StaffRoll Form 72 mounts, scrolls without remount, emits cflUiDrawOp, and unmounts/falls back', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();
    const lines = ['디렉터 홍길동', '프로그래머 김철수'];

    assert.equal(bridge.syncStaffRoll({ active: true, scrollY: 120, lines, fastForward: false, skipPressed: false }), true);
    assert.deepEqual(warmed, [1022], 'StaffRoll warms SET_1022');
    const staffForm = cflUi.getForm(72);
    assert.ok(staffForm, 'Form 72 mounted in cflUi');
    assert.equal(bridge.ownsForm(staffForm), true);

    events.length = 0;
    assert.ok(bridge.paintStaffRoll(ctx, { scrollY: 200, lines, fastForward: true, skipPressed: false }, assets) > 0);
    assert.equal(cflUi.getForm(72), staffForm, 'scroll/fastForward update reuses Form 72');
    assertCanonicalTraceEvents(events, 'staffroll-72-scroll');
    const ops = events.map((evt) => evt.op);
    assert.ok(ops.every((op) => op.formId === 72), 'all StaffRoll ops carry formId 72');
    assert.ok(ops.some((op) => op.kind === 'text' && op.text === '디렉터 홍길동'), 'visible credit row emitted');

    // Scroll-only update without remount.
    const y0 = ops.find((op) => op.kind === 'text' && op.text === '디렉터 홍길동')?.box[1];
    events.length = 0;
    assert.ok(bridge.paintStaffRoll(ctx, { scrollY: 250, lines, fastForward: true, skipPressed: false }, assets) > 0);
    assert.equal(cflUi.getForm(72), staffForm);
    const y1 = events.map((evt) => evt.op).find((op) => op.kind === 'text' && op.text === '디렉터 홍길동')?.box[1];
    assert.equal(y1, y0 - 50, 'scrollY delta moves row upward by 50px');

    // Deactivate unmounts cleanly.
    events.length = 0;
    assert.equal(bridge.syncStaffRoll({ active: false }), false);
    assert.equal(cflUi.getForm(72), null);
    assert.equal(bridge.ownsForm(staffForm), false);
    assert.equal(bridge.paintStaffRoll(ctx, { active: false }, assets), 0);
    assert.equal(events.length, 0);

    // Missing factory / missing form returns -1.
    const noFactory = createHarness({ ingameFactories: {}, factories: {} });
    assert.equal(noFactory.bridge.paintStaffRoll(ctx, { scrollY: 0, lines }, noFactory.assets), -1);
    const noForm = createHarness({ parseForm: () => null });
    assert.equal(noForm.bridge.paintStaffRoll(ctx, { scrollY: 0, lines }, noForm.assets), -1);
  });
});

test('form-paint: paintRoP5RouterStack routes Extra 49-52 and Collection 12/15/55-58 through cflUiBridge', () => {
  withFontMetrics(() => {
    const { assets, events, bridge, forms } = createHarness();
    const ctx = recordingCtx();
    for (const extraFormId of [49, 50, 51, 52]) {
      events.length = 0;
      const router = {
        stackOf: () => [{ screen: 'extra', formId: extraFormId }],
        formOf: (id) => forms.get(id) ?? null,
        vmViewOf: (s) => (s === 'extra' ? { hub: false, formId: extraFormId, activeCategory: extraFormId - 49, categories: [] } : null),
        frameInfoOf: () => null,
        rowsOf: () => [],
      };
      const count = paintRoP5RouterStack(ctx, router, assets, { cflUiBridge: bridge, surface: SURFACE });
      assert.ok(count > 0, `Extra Form ${extraFormId} painted via bridge`);
      assert.ok(events.length > 0 && events.every((evt) => evt.op.formId === extraFormId));
    }
    /** @type {number[]} */
    const scopes = [];
    events.length = 0;
    const collRouter = {
      stackOf: () => [{ screen: 'collection', formId: 12 }],
      formOf: (id) => forms.get(id) ?? null,
      collectionViewOf: () => ({ tab: 'character', viewMode: '1card', selected: 0, state: { items: { 0: [{ name: '양태일', job: '형사', unlocked: true }] } } }),
      frameInfoOf: () => null,
      rowsOf: () => [],
    };
    const count = paintRoP5RouterStack(ctx, collRouter, assets, {
      cflUiBridge: bridge,
      surface: SURFACE,
      onFormScope: (id) => { scopes.push(id); },
    });
    assert.ok(count > 0);
    assert.deepEqual(scopes, [12, 56, 58], 'form-paint emits exact native scope order without duplicate pre-scope');
    bridge.dispose();
  });
});

test('live bridge: Intro Form 44 mounts with animatePanels:true, warms sets, ticks to opaque rest, switches SubEP, closes, and unmounts', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge, forms } = createHarness();
    const ctx = recordingCtx();
    const ep1Meta = {
      index: 0, kind: 1, bg: 72, face: 472, title: 545, partNum: 976, chNum: 512,
      summary: '폐쇄된 공사장에서 깨어난 양시백',
    };

    assert.equal(bridge.syncIntro({
      active: true,
      parsedForm: forms.get(44),
      introMeta: ep1Meta,
      menu: { b22c: 1, b22d: 0, b22e: 0 },
      completionRate: 25,
    }), true);
    const introForm = cflUi.getForm(44);
    assert.ok(introForm, 'Form 44 mounted in cflUi');
    assert.equal(bridge.ownsForm(introForm), true);
    assert.deepEqual(warmed, rop5IntroRequiredSets(ep1Meta), 'Intro warms rop5IntroRequiredSets(meta)');

    // Repeated identical sync preserves ongoing appear animations; 45 ticks settle opaque rest.
    for (let i = 0; i < 45; i += 1) {
      assert.equal(bridge.syncIntro({
        active: true,
        introMeta: ep1Meta,
        menu: { b22c: 1, b22d: 0, b22e: 0 },
        completionRate: 25,
      }), true);
      bridge.tick(assets.spriteSet);
    }
    assert.equal(cflUi.getForm(44), introForm, 'repeated sync reuses mounted Form 44 instance');

    events.length = 0;
    assert.equal(bridge.paintIntro(ctx, assets), true);
    assertCanonicalTraceEvents(events, 'intro-44-settled-rest');
    const ops = events.map((evt) => evt.op);
    assert.ok(ops.every((op) => op.formId === 44), 'all Intro ops carry formId 44');
    assert.ok(ops.some((op) => op.kind === 'sprite' && op.panel === 'pnlCharcterFace' && op.setNo === 472 && op.dataIdx === 0),
      'face settled on opaque rest 472:0');
    assert.ok(ops.some((op) => op.kind === 'sprite' && op.panel === 'pnlChapterTitle' && op.setNo === 545 && op.dataIdx === 1),
      'title settled on opaque white rest 545:1');
    assert.ok(ops.some((op) => op.kind === 'sprite' && op.panel === 'RightBottomBtn1' && op.setNo === 464 && op.dataIdx === 3),
      'RBB1 settled on rest 464:3');
    assert.equal(ops.find((op) => op.kind === 'text' && op.panel === 'pnlSummaryText_MainEP')?.text, '폐쇄된 공사장에서 깨어난 양시백');
    assert.equal(ops.find((op) => op.kind === 'text' && op.panel === 'pnlComlateRateText')?.text, '25%');

    // Switch to SubEP row (negative -1 portrait/part/chNum skipped cleanly, reg 13 SubEP summary bound).
    const subMeta = {
      index: 16, kind: 2, bg: 72, face: -1, title: 1139, partNum: -1, chNum: -1,
      summary: '외전 요약 테스트',
    };
    events.length = 0;
    assert.equal(bridge.syncIntro({
      active: true,
      introMeta: subMeta,
      menu: { b22c: 2, b22d: 1, b22e: 1 },
      rbbPressed: 1,
      cancelPressed: true,
    }), true);
    assert.equal(bridge.paintIntro(ctx, assets), true);
    assertCanonicalTraceEvents(events, 'intro-44-subep');
    const subOps = events.map((evt) => evt.op);
    assert.equal(subOps.find((op) => op.kind === 'text' && op.panel === 'pnlSummaryText_SubEP')?.text, '외전 요약 테스트');
    assert.equal(subOps.some((op) => op.kind === 'sprite' && op.panel === 'pnlCharcterFace'), false, 'negative -1 face skipped');
    assert.ok(subOps.some((op) => op.kind === 'sprite' && op.panel === 'RightBottomBtn1' && op.dataIdx === 14),
      'pressed RBB1 with continue uses 464:14');

    // Closing transitions to disappear + fadeOutAlpha.
    events.length = 0;
    assert.equal(bridge.syncIntro({ active: true, introMeta: subMeta, closing: true }), true);
    bridge.tick(assets.spriteSet);
    bridge.paintIntro(ctx, assets);
    assert.ok(events.some((evt) => evt.op.kind === 'rect' && evt.op.panel === 'pnlFadeOut'),
      'closing drives pnlFadeOut overlay');

    // Deactivate unmounts Form 44 cleanly.
    events.length = 0;
    assert.equal(bridge.syncIntro({ active: false }), false);
    assert.equal(cflUi.getForm(44), null);
    assert.equal(bridge.ownsForm(introForm), false);
    assert.equal(bridge.paintIntro(ctx, assets), false);
    assert.equal(events.length, 0);
  });
});

test('live bridge: RouteMap Form 43 mounts with playAppear:true, warms sets/bitmaps, ticks without reset, and routes via form-paint', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, warmedImages, events, bridge, forms } = createHarness();
    const ctx = recordingCtx();

    const routeFrame = {
      screen: 'route',
      formId: 43,
      scrollX: 0,
      scrollMax: 323,
      scrollAlpha: 80,
      keyCount: 109,
      extraCount: 12,
      collectionCount: 5,
      pressedPanel: 'FriendBtn',
      currencies: { film: 5, maxFilm: 5, token: 105, cash: 40 },
    };
    const count = bridge.paintRouterFrame(ctx, routeFrame, assets);
    assert.equal(count, events.length);
    assertCanonicalTraceEvents(events, 'routemap-43-appear');
    const routeForm = cflUi.getForm(43);
    assert.ok(routeForm, 'Form 43 mounted in cflUi');
    assert.equal(bridge.ownsForm(routeForm), true);
    for (const setNo of rop5RouteRequiredSets(routeFrame)) {
      assert.ok(warmed.includes(setNo), `RouteMap warms required set ${setNo}`);
    }
    for (const [setNo, imgNo] of ROP5_ROUTE_BITMAP_IMAGES) {
      assert.ok(
        warmedImages.some(([s, i]) => s === setNo && i === imgNo),
        `RouteMap warms bitmap ${setNo}:${imgNo}`,
      );
    }

    // Tick past appear leg while syncing router state — must NOT reset animations.
    const routeRouter = {
      stackOf: () => [{ screen: 'route', formId: 43 }],
      formOf: (id) => forms.get(id) ?? null,
      rowsOf: () => [],
      routeStateOf: () => ({
        scrollX: 0, maxScroll: 323, scrollAlpha: 80, dragging: false,
        currencies: { film: 5, maxFilm: 5, token: 105, cash: 40 },
        extraCount: 12, collectionCount: 5,
      }),
      frameInfoOf: () => null,
    };
    for (let i = 0; i < 10; i += 1) {
      assert.equal(bridge.syncRouter(routeRouter), true);
      bridge.tick(assets.spriteSet);
    }
    events.length = 0;
    bridge.paintRouterFrame(ctx, routeFrame, assets);
    assert.ok(events.some((evt) => evt.op.kind === 'sprite' && evt.op.setNo === 460 && evt.op.dataIdx === 1 && evt.op.cutIdx === 10),
      'tick 10 advances rail appear 460:1 without reset across syncRouter');
    for (let i = 0; i < 25; i += 1) {
      assert.equal(bridge.syncRouter(routeRouter), true);
      bridge.tick(assets.spriteSet);
    }
    assert.equal(cflUi.getForm(43), routeForm, 'syncRouter reuses mounted Form 43 instance');

    events.length = 0;
    const settledCount = bridge.paintRouterFrame(ctx, { ...routeFrame, pressedPanel: null }, assets);
    assert.equal(settledCount, events.length);
    assertCanonicalTraceEvents(events, 'routemap-43-settled');
    const ops = events.map((evt) => evt.op);
    assert.ok(ops.every((op) => op.formId === 43), 'all RouteMap ops carry formId 43');
    assert.ok(ops.some((op) => op.kind === 'sprite' && op.setNo === 460 && op.dataIdx === 0), 'left rail settled to 460:0');
    assert.ok(ops.some((op) => op.kind === 'sprite' && op.setNo === 512 && op.dataIdx === 0), 'numeral settled to 512:0');
    assert.ok(ops.some((op) => op.kind === 'sprite' && op.setNo === 463 && op.dataIdx === 34), 'focus settled to 463:34');
    assert.ok(ops.some((op) => op.kind === 'number' && op.role === 'key-hud' && op.displayText === '99+'), 'keyCount 109 renders 99+');
    assert.ok(ops.some((op) => op.kind === 'image' && op.setNo === 1407 && op.imgNo === 0), '1407:0 scrollbar thumb rendered');

    // paintRoP5RouterStack delegates Form 43 directly through cflUiBridge.
    events.length = 0;
    const viaStack = paintRoP5RouterStack(ctx, routeRouter, assets, { cflUiBridge: bridge, surface: SURFACE });
    assert.ok(viaStack > 0 && events.length > 0 && events.every((evt) => evt.op.formId === 43),
      'paintRoP5RouterStack delegates Form 43 through cflUiBridge');

    // Leaving router stack unmounts Form 43 cleanly.
    assert.equal(bridge.syncRouter({ stackOf: () => [] }), false);
    assert.equal(cflUi.getForm(43), null);
    assert.equal(bridge.ownsForm(routeForm), false);
    bridge.dispose();
  });
});

test('live bridge (Wave 2b): HUD Form 1 syncs live Wave 2a state, warms sets/bitmaps, updates in place, and unmounts cleanly', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, warmedImages, events, bridge } = createHarness();
    const ctx = recordingCtx();
    const hudPayload = {
      active: true,
      hudVisible: true,
      menuVisible: true,
      itemVisible: true,
      backVisible: true,
      talkVisible: true,
      observeVisible: true,
      observeActive: false,
      observeCount: 12,
      guestFlag: 0,
      tutorialActive: false,
      itemActive: true,
      equippedItem: { imgSet: 981, imgNo: 0, itemIdx: 1 },
      passCharSetNo: 62,
      passToggleVisible: true,
      passOpen: false,
      smallUi: false,
      unreadCount: 7,
      pressedPanel: null,
    };

    const count = bridge.paintHud(ctx, hudPayload, assets);
    assert.ok(count > 0);
    assert.equal(count, events.length);
    assertCanonicalTraceEvents(events, 'hud-form-1');
    const hudForm = cflUi.getForm(1);
    assert.ok(hudForm, 'Form 1 mounted in cflUi');
    assert.equal(bridge.ownsForm(hudForm), true);
    for (const setNo of [3, 6, 8, 30, 231, 919, 62]) {
      assert.ok(warmed.includes(setNo), `HUD warms sprite set ${setNo}`);
    }
    for (const [setNo, imgNo] of [[32, 1], [1184, 3], [1184, 24], [981, 0]]) {
      assert.ok(warmedImages.some(([s, i]) => s === setNo && i === imgNo), `HUD warms image ${setNo}:${imgNo}`);
    }
    assert.ok(events.every((evt) => evt.op.formId === 1), 'all HUD ops carry formId 1');
    assert.ok(events.some((evt) => evt.op.kind === 'number' && evt.op.role === 'unreadBadge' && evt.op.value === 7), 'unread badge 7 emitted');
    assert.ok(events.some((evt) => evt.op.kind === 'number' && evt.op.role === 'observeCount' && evt.op.value === 12), 'observe count 12 emitted');
    assert.ok(events.some((evt) => evt.op.kind === 'image' && evt.op.setNo === 981), 'equipped item image emitted');

    // In-place diff update preserves Form 1 instance.
    events.length = 0;
    bridge.paintHud(ctx, { ...hudPayload, observeActive: true, unreadCount: 105, pressedPanel: 'menuBut' }, assets);
    assert.equal(cflUi.getForm(1), hudForm, 'HUD state diff preserves Form 1 instance');
    assert.ok(events.some((evt) => evt.op.kind === 'number' && evt.op.role === 'unreadBadge' && evt.op.value === 105), 'unread badge updates to 105');

    // Unmount on active:false.
    events.length = 0;
    assert.equal(bridge.paintHud(ctx, { active: false }, assets), 0);
    assert.equal(cflUi.getForm(1), null);
    assert.equal(bridge.ownsForm(hudForm), false);

    // Missing factory / missing form returns -1 cleanly.
    const noFactory = createHarness({ ingameFactories: {}, factories: {} });
    assert.equal(noFactory.bridge.paintHud(ctx, hudPayload, noFactory.assets), -1);
    const noForm = createHarness({ parseForm: () => null });
    assert.equal(noForm.bridge.paintHud(ctx, hudPayload, noForm.assets), -1);
  });
});

test('live bridge (Wave 2b): Talk Forms 2/6/7/25 sync tw clips, mono 2-slot fade, AutoMark/VoiceMark, and form switches', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();
    const tw = createRoP5Typewriter({ widths: [120, 80], xs: [0, 0], max: 3 });
    tw.current = 0;
    tw.revealed = 60;

    // Form 2 (TalkS) with progressive tw, speaker, AutoMark, VoiceMark.
    const talkS = {
      active: true,
      printForm: 'S',
      text: '어디선가 발소리가 들린다.',
      speaker: '양시백',
      speakerId: 1,
      side: 'L',
      mainCharId: 1,
      tw,
      typingEnd: false,
      auto: true,
      showAutoMark: true,
      showVoiceMark: true,
      voicePlaying: true,
      voicePressed: false,
      smallUi: false,
    };
    const countS = bridge.paintTalk(ctx, talkS, assets);
    assert.ok(countS > 0);
    assertCanonicalTraceEvents(events, 'talk-form-2');
    const form2 = cflUi.getForm(2);
    assert.ok(form2, 'Form 2 mounted');
    assert.ok(warmed.includes(5) && warmed.includes(12), 'TalkS warms sets 5 and 12');
    assert.ok(events.some((evt) => evt.op.kind === 'text' && evt.op.text.includes('발소리')));
    assert.ok(events.some((evt) => evt.op.kind === 'text' && evt.op.text === '양시백'));

    // Updating tw in place preserves Form 2 instance.
    tw.current = 1;
    tw.revealed = 80;
    events.length = 0;
    bridge.paintTalk(ctx, { ...talkS, tw, typingEnd: true }, assets);
    assert.equal(cflUi.getForm(2), form2, 'TalkS tw update reuses Form 2 instance');

    // Switching to Form 6 (TalkB) unmounts Form 2 and mounts Form 6.
    events.length = 0;
    const countB = bridge.paintTalk(ctx, { active: true, printForm: 'B', text: '전면 대사 테스트', typingEnd: true }, assets);
    assert.ok(countB > 0);
    assert.equal(cflUi.getForm(2), null, 'Form 2 unmounted on switch to Form 6');
    assert.ok(cflUi.getForm(6), 'Form 6 mounted');
    assertCanonicalTraceEvents(events, 'talk-form-6');

    // Switching to Form 7 (TalkN) with 2-slot mono + Form 25 common overlay.
    events.length = 0;
    const countNa = bridge.paintTalk(ctx, {
      active: true,
      formId: 7,
      printForm: 'NA',
      mono: {
        active: true,
        mode: 1,
        slots: [
          { text: '첫 번째 독백', alphaPct: 100 },
          { text: '두 번째 독백', alphaPct: 60 },
        ],
      },
      showSkip: true,
      common: { active: true, showSkip: true },
    }, assets);
    assert.ok(countNa > 0);
    assert.equal(cflUi.getForm(6), null);
    assert.ok(cflUi.getForm(7), 'Form 7 mounted');
    assert.ok(cflUi.getForm(25), 'Form 25 common mounted alongside Form 7');
    assert.ok(warmed.includes(1022), 'TalkN/Common warms set 1022');
    assertCanonicalTraceEvents(events, 'talk-form-7-25');
    const naTexts = events.filter((evt) => evt.op.kind === 'text').map((evt) => evt.op.text);
    assert.ok(naTexts.some((t) => t.includes('첫 번째 독백')));
    assert.ok(naTexts.some((t) => t.includes('두 번째 독백')));

    // Unmount clears both Form 7 and Form 25.
    assert.equal(bridge.syncTalk({ active: false }), false);
    assert.equal(cflUi.getForm(7), null);
    assert.equal(cflUi.getForm(25), null);
  });
});

test('live bridge (Wave 2b): Select Forms 18/19, MapName Form 26, and ItemInfoPopups 28/29 sync and warm cleanly', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, warmedImages, events, bridge } = createHarness();
    const ctx = recordingCtx();

    // Select Form 18 (2 choices) -> Form 19 (3 choices).
    const sel2 = {
      active: true,
      formId: 18,
      question: '어느 문으로 갈까?',
      choices: [
        { text: '왼쪽 문', visible: true, firstAns: true },
        { text: '오른쪽 문', visible: true, firstAns: false },
      ],
      pressedIndex: 0,
      timerActive: true,
      timerMs: 12340,
      intuitionCount: 3,
    };
    const count18 = bridge.paintSelect(ctx, sel2, assets);
    assert.ok(count18 > 0);
    assertCanonicalTraceEvents(events, 'select-form-18');
    const form18 = cflUi.getForm(18);
    assert.ok(form18, 'Form 18 mounted');
    for (const setNo of [5, 11, 32, 564, 918]) assert.ok(warmed.includes(setNo), `Select warms set ${setNo}`);
    for (const [s, i] of [[656, 0], [656, 1], [1183, 9], [1183, 10]]) {
      assert.ok(warmedImages.some(([a, b]) => a === s && b === i), `Select warms bitmap ${s}:${i}`);
    }

    // In-place update preserves Form 18; switching to 3 choices swaps to Form 19.
    bridge.paintSelect(ctx, { ...sel2, pressedIndex: 1, timerMs: 9000 }, assets);
    assert.equal(cflUi.getForm(18), form18, 'Select update preserves Form 18');
    events.length = 0;
    bridge.paintSelect(ctx, {
      ...sel2,
      formId: 19,
      choices: [...sel2.choices, { text: '가운데 문', visible: true, firstAns: false }],
    }, assets);
    assert.equal(cflUi.getForm(18), null);
    assert.ok(cflUi.getForm(19), 'Form 19 mounted for 3 choices');
    assertCanonicalTraceEvents(events, 'select-form-19');
    assert.equal(bridge.syncSelect({ active: false }), false);
    assert.equal(cflUi.getForm(19), null);

    // MapName Form 26.
    events.length = 0;
    const count26 = bridge.paintMapName(ctx, {
      active: true,
      name: '폐쇄된 공사장',
      subName: '서대문구 북아현동',
      phase: 'idle',
      alphaPct: 100,
      fadeStep: 10,
    }, assets);
    assert.ok(count26 > 0);
    assertCanonicalTraceEvents(events, 'mapname-form-26');
    const form26 = cflUi.getForm(26);
    assert.ok(form26, 'Form 26 mounted');
    assert.ok(warmed.includes(70), 'MapName warms set 70');
    assert.ok(events.some((evt) => evt.op.kind === 'text' && evt.op.text === '폐쇄된 공사장'));
    bridge.paintMapName(ctx, { active: true, name: '폐쇄된 공사장', subName: '지하 1층', phase: 'close', alphaPct: 50 }, assets);
    assert.equal(cflUi.getForm(26), form26, 'MapName diff preserves Form 26');
    assert.equal(bridge.syncMapName({ active: false }), false);
    assert.equal(cflUi.getForm(26), null);

    // ItemInfoPopups Form 29 & 28 direct bridge with Wave 2a fade fields.
    events.length = 0;
    const count29 = bridge.paintItemInfoPopup(ctx, {
      active: true,
      formId: 29,
      title: '낡은 열쇠',
      desc: '창고 문을 열 수 있는 열쇠다.',
      imgSet: 981,
      imgNo: 0,
      alphaPct: 80,
      fadeCounter: 2,
      skipAppear: true,
      phase: 'idle',
    }, assets);
    assert.ok(count29 > 0);
    assertCanonicalTraceEvents(events, 'item-popup-29');
    assert.ok(cflUi.getForm(29), 'Form 29 mounted');
    events.length = 0;
    const count28 = bridge.paintItemInfoPopup(ctx, {
      active: true,
      formId: 28,
      title: '새 단서 획득',
      desc: '현장에서 쪽지를 발견했다.',
      alphaPct: 100,
      phase: 'idle',
    }, assets);
    assert.ok(count28 > 0);
    assertCanonicalTraceEvents(events, 'info-popup-28');
    assert.equal(cflUi.getForm(29), null);
    assert.ok(cflUi.getForm(28), 'Form 28 mounted');
    assert.equal(bridge.syncItemInfoPopup({ active: false }), false);
    assert.equal(cflUi.getForm(28), null);
  });
});

test('live bridge (Wave 2b): QTE Form 1 replaces legacy QTE painter, hands off Form 1 from HUD cleanly, and supports all 7 Minigames (36-42)', () => {
  withFontMetrics(() => {
    const { cflUi, assets, warmed, events, bridge } = createHarness();
    const ctx = recordingCtx();

    // Mount HUD Form 1 first, then activate QTE Form 1 -> HUD yields Form 1 cleanly.
    assert.equal(bridge.syncHud({ active: true, menuVisible: true }), true);
    const hudForm = cflUi.getForm(1);
    assert.ok(hudForm);

    const qteEngine = {
      state: 0,
      elements: [{ state: 1, dir: 2, gauge: 144, cx: 480, cy: 320 }],
    };
    events.length = 0;
    const qteCount = bridge.paintQte(ctx, { active: true, qteEngine }, assets);
    assert.ok(qteCount > 0);
    assertCanonicalTraceEvents(events, 'qte-form-1');
    const qteForm = cflUi.getForm(1);
    assert.ok(qteForm && qteForm !== hudForm, 'QTE replaces HUD in Form 1 slot without collision');
    assert.equal(bridge.ownsForm(hudForm), false);
    assert.equal(bridge.ownsForm(qteForm), true);
    assert.equal(bridge.syncHud({ active: true }), false, 'HUD stays yielded while QTE owns Form 1');
    for (const setNo of [68, 71, 84, 215]) assert.ok(warmed.includes(setNo), `QTE warms set ${setNo}`);

    // Gauge update reuses QTE Form 1 instance.
    qteEngine.elements[0].gauge = 200;
    bridge.paintQte(ctx, { active: true, qteEngine }, assets);
    assert.equal(cflUi.getForm(1), qteForm, 'QTE update preserves Form 1 instance');

    // QTE exit (state === -1) releases Form 1 so HUD can remount cleanly.
    qteEngine.state = -1;
    assert.equal(bridge.syncQte({ active: true, qteEngine }), false);
    assert.equal(cflUi.getForm(1), null);
    assert.equal(bridge.syncHud({ active: true }), true);
    assert.ok(cflUi.getForm(1), 'HUD reclaims Form 1 after QTE finishes');
    bridge.syncHud({ active: false });

    // All 7 Minigames (Forms 36..42) using default minigameFactories.
    const mgCases = [
      { formId: 36, state: { phase: 'play', activePin: 1, pickX: 300, pickY: 250, tension: 0.4 } },
      { formId: 37, state: { phase: 'play', pieceSetNo: 997, placedCount: 1, pieces: [{ id: 0, x: 100, y: 120, placed: true }] } },
      { formId: 38, state: { state: 1, imgSet: 959, avgRevealedPct: 25 } },
      { formId: 39, state: { state: 1, activeTab: 0, selections: [0, 1, 0, 0, 0], portraitSet: 741 } },
      { formId: 40, state: { state: 1, digits: '12', maxDigits: 4 } },
      { formId: 41, state: { state: 0, digits: [1, 2, 3, 4], wheelCount: 4 } },
      { formId: 42, state: { phase: 'play', angle: 90, slotCount: 3, stepIndex: 1 } },
    ];
    for (const mg of mgCases) {
      events.length = 0;
      const n = bridge.paintMinigame(ctx, { active: true, formId: mg.formId, state: mg.state }, assets);
      assert.ok(n > 0, `Minigame Form ${mg.formId} paints ops`);
      assertCanonicalTraceEvents(events, `minigame-${mg.formId}`);
      const mounted = cflUi.getForm(mg.formId);
      assert.ok(mounted, `Minigame Form ${mg.formId} mounted`);
      assert.ok(events.every((evt) => evt.op.formId === mg.formId), `Form ${mg.formId} ops carry formId`);
      // Re-sync with identical state preserves instance.
      bridge.paintMinigame(ctx, { active: true, formId: mg.formId, state: mg.state }, assets);
      assert.equal(cflUi.getForm(mg.formId), mounted, `Minigame Form ${mg.formId} reuses instance`);
    }
    assert.equal(bridge.syncMinigame({ active: false }), false);
    for (const mg of mgCases) assert.equal(cflUi.getForm(mg.formId), null);

    // Explicit empty minigameFactories cleanly returns -1.
    const noMg = createHarness({ minigameFactories: {}, ingameFactories: {}, factories: {} });
    assert.equal(noMg.bridge.paintQte(ctx, { active: true, mode: 'tap' }, noMg.assets), -1);
    assert.equal(noMg.bridge.paintMinigame(ctx, { active: true, formId: 36, state: {} }, noMg.assets), -1);
  });
});

test('live bridge (Wave 2b): boot-play-view + scene.js suppress legacy overlays when cflUiBridge handles them and dispose cleanly', () => {
  withFontMetrics(() => {
    const { cflUi, assets, events, bridge } = createHarness();
    const ctx = recordingCtx();
    const slot0 = { size: 38, height: 50, measure: () => 20 };
    const text = '라이브 브릿지 통합 대사';
    const bytes = new TextEncoder().encode(text);
    const tw = createRoP5Typewriter({ widths: [180], xs: [0], max: 3 });
    tw.current = 0;
    tw.revealed = 180;
    /** @type {any} */
    const rt = {
      surface: SURFACE,
      world: 'ingame',
      phase: 'done',
      mapLoad: false,
      frames: 10,
      tables: null,
      session: {
        vmRunnerState: () => ({ fight: null, dead: null, qte: null, roll: null, inqDamage: null }),
        vmInGameState: () => ({ mode: 0, formSerial: 1 }),
        vmFadeState: () => ({ layer0: null, layer1: null }),
        vmCharSlots: () => [],
        vmTimerState: () => null,
        waits: () => [],
        getMainCharacter: () => 1,
      },
      dPass: { gs28: -1, initRgb: [0, 0, 0] },
      gameSwitch: { getSwitchMapBackScpIdx: () => -1, getSwitchGoalIdx: () => -1, availableTouchForTuto: () => true },
      item: { snapshot: () => ({ useMode: 0, curItem: -1, slots: [-1] }) },
      hostProfile: { data: { watch: 5 } },
      guestFlag: () => 0,
      rop5UnreadCount: () => 2,
      rop5InitPlayHudState: () => ({}),
      hudFormSerial: 1,
      hudState: { observeActive: false, passOpen: false },
      hudSync: () => {},
      hudMenuButLive: () => true,
      hudTutoAvailable: () => true,
      hudFx: () => { throw new Error('legacy hudFx must be suppressed when HUD Form 1 is bridged'); },
      autoMarkFx: () => [{ kind: 'sprite', stage: 'autoMark', role: 'auto-mark', x: 0, y: 0, sprite: { setNo: 12, dataIdx: 0, cutIdx: 0 } }],
      voiceMarkFx: () => [{ kind: 'sprite', stage: 'voiceMark', role: 'voice-mark', x: 0, y: 0, sprite: { setNo: 5, dataIdx: 35, cutIdx: 0 } }],
      rop5ResolveTalkChars: () => [],
      rop5EffViewSprites: () => [],
      rop5ChapterClearFx: () => [],
      effState: { slots: [] },
      slotFonts: { slot0 },
      measureBytes: () => 20,
      ROP5_PLAY_PRINT_STYLE: { fill: 0xffffffff, outline: 0xff000000 },
      printFormOf: () => 'S',
      talkButtonsHidden: () => false,
      nameEntries: () => [{ bytes: new TextEncoder().encode('양시백'), side: 'L' }],
      choiceRowColorsOf: () => ({}),
      backlogExists: () => false,
      talkPressTracker: { pressed: null },
      autoMode: true,
      autoSprMotion: 0,
      printWindow: 1,
      print: { bytes, text, speaker: 1, voice: 10, layout: { lines: [] }, box: { x: 0, y: 0, w: 640, h: 150 }, maxLines: 3, align: 0, tw },
      mapNameState: { active: true, name: '폐쇄된 공사장', subName: '지하 1층', phase: 'idle' },
      qteEngine: { state: -1, elements: [] },
      lastQteOps: [],
      lastCluePaint: null,
      lastRenderPaint: { dead: [], fight: [], staff: null },
      ctx2d: ctx,
      cflUiBridge: bridge,
    };

    const view = rop5PlaySceneView(rt);
    assert.equal(view.print, null, 'legacy print suppressed when Talk Form 2 bridged');
    assert.deepEqual(view.names, [], 'legacy names suppressed');
    assert.deepEqual(view.talkChrome, [], 'legacy talkChrome suppressed');
    assert.equal(view.marker, null, 'legacy marker suppressed');
    assert.equal(view.mapNameBridged, true, 'legacy MapName suppressed');

    const plan = planRoP5Scene(view);
    assert.ok(!plan.ops.some((op) => op.kind === 'print' || op.kind === 'mapname' || op.role === 'auto-mark' || op.role === 'voice-mark'),
      'no legacy print/mapname/autoMark/voiceMark ops leak into plan');
    const bridgeRoles = plan.ops.filter((op) => op.kind === 'cfl-ui-overlay').map((op) => op.role);
    assert.deepEqual(bridgeRoles, ['hud-cfl-ui', 'talk-cfl-ui', 'mapname-cfl-ui']);

    events.length = 0;
    const painted = paintRoP5Scene(ctx, plan, assets);
    assert.ok(painted > 0 && events.length > 0);
    assertCanonicalTraceEvents(events, 'boot-play-view-live');
    const formIds = new Set(events.map((evt) => evt.op.formId));
    assert.ok(formIds.has(1) && formIds.has(2) && formIds.has(26), 'HUD(1), TalkS(2), and MapName(26) all painted via cfl-ui');

    // Jigsaw Form 37 sets jigsowBridged=true so legacy paintJigsowOverlay skips cleanly.
    rt.jigsow = { state: 0, image: 997, pieces: [{ id: 0, x: 100, y: 120, state: 1 }], order: [0], board: { x: 0, y: 0, w: 640, h: 480 } };
    rt.session.waits = () => ['minigame-jigsow'];
    const viewMg = rop5PlaySceneView(rt);
    assert.equal(rt.jigsowBridged, true, 'Jigsaw Form 37 marks jigsowBridged=true');
    assert.equal(rop5PlayPaintJigsowOverlay(rt, assets), 0, 'legacy paintJigsowOverlay skips when Form 37 is bridged');
    const planMg = planRoP5Scene(viewMg);
    assert.ok(planMg.ops.some((op) => op.kind === 'cfl-ui-overlay' && op.role === 'minigame-cfl-ui'));
    assert.ok(!planMg.ops.some((op) => op.role === 'jigsow-piece'), 'legacy jigsow-piece ops suppressed');

    // Dispose unmounts every mounted form cleanly.
    bridge.dispose();
    assert.equal(cflUi.visibleForms().length, 0, 'dispose leaves zero visible forms');
  });
});

test('live bridge: jigsow-glow pools the 960x640 offscreen across frames, invalidates on factory swap, and releases when inactive', () => {
  const previousOffscreenCanvas = globalThis.OffscreenCanvas;
  const makeCountingCanvasClass = (counter) => class CountingOffscreenCanvas {
    constructor(width, height) {
      counter.count += 1;
      counter.instances.push(this);
      this.width = width;
      this.height = height;
      const events = [];
      this.events = events;
      this._ctx = {
        canvas: this,
        fillStyle: '',
        globalAlpha: 1,
        get globalCompositeOperation() { return this._gco ?? 'source-over'; },
        set globalCompositeOperation(value) { this._gco = value; events.push(['globalCompositeOperation', value]); },
        setTransform(...args) { events.push(['setTransform', ...args]); },
        clearRect(...args) { events.push(['clearRect', ...args]); },
        fillRect(...args) { events.push(['fillRect', ...args]); },
        drawImage(...args) { events.push(['drawImage', ...args]); },
        save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
      };
    }
    getContext(kind) { return kind === '2d' ? this._ctx : null; }
  };

  const drawImageCalls = [];
  const ctx2d = {
    fillStyle: '',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    setTransform() {}, clearRect() {}, fillRect() {},
    drawImage(...args) { drawImageCalls.push(args); },
  };
  const rt = { surface: { width: 960, height: 640 }, ctx2d, ART_NONE: Symbol('none') };
  const parsed = {
    spriteDatas: [{ unknown1: 0, cuts: [{ frame: 0, dx: 0, dy: 0, link: 0 }] }],
    frames: [{ linkIdx: 0, parts: [{ image: 0, dx: 0, dy: 0, flip: 0, link: 0 }] }],
    links: [{ flags: 0 }],
  };
  const assets = {
    spriteSet: () => parsed,
    imageSize: () => ({ w: 0, h: 0 }),
    spriteImage: () => ({ width: 4, height: 4 }),
  };
  const op = { kind: 'jigsow-glow', id: 0, image: 7, x: 0, y: 0, alpha: 128 };

  const first = { count: 0, instances: [] };
  globalThis.OffscreenCanvas = makeCountingCanvasClass(first);
  try {
    const frameEvents = [];
    const frameBlits = [];
    const frameReturns = [];
    for (let frame = 0; frame < 3; frame += 1) {
      const eventMark = first.instances.length > 0 ? first.instances[0].events.length : 0;
      const blitMark = drawImageCalls.length;
      frameReturns.push(rop5PlayPaintJigsowPieceOp(rt, op, assets));
      frameEvents.push(first.instances[0].events.slice(eventMark));
      frameBlits.push(drawImageCalls.slice(blitMark));
    }
    assert.deepEqual(frameReturns, [1, 1, 1], 'each glow frame paints its single part');
    assert.equal(first.count, 1, 'exactly one OffscreenCanvas constructed across 3 glow frames');
    assert.equal(first.instances.length, 1, 'pooled offscreen instance is reused');
    const off = first.instances[0];
    for (let frame = 0; frame < 3; frame += 1) {
      const events = frameEvents[frame];
      const atopIdx = events.findIndex((e) => e[0] === 'globalCompositeOperation' && e[1] === 'source-atop');
      assert.ok(atopIdx >= 0, `frame ${frame} sets source-atop`);
      assert.ok(
        events.some((e) => e[0] === 'fillRect' && e[1] === 0 && e[2] === 0 && e[3] === 960 && e[4] === 640),
        `frame ${frame} fills 960x640`,
      );
      assert.equal(frameBlits[frame].length, 1, `frame ${frame} blits once onto rt.ctx2d`);
      assert.equal(frameBlits[frame][0][0], off, `frame ${frame} blits the pooled offscreen`);
      assert.equal(frameBlits[frame][0][1], 0, `frame ${frame} blit x`);
      assert.equal(frameBlits[frame][0][2], 0, `frame ${frame} blit y`);
      if (frame > 0) {
        const clearIdx = events.findIndex((e) => e[0] === 'clearRect' && e[1] === 0 && e[2] === 0 && e[3] === 960 && e[4] === 640);
        const resetIdx = events.findIndex((e) => e[0] === 'globalCompositeOperation' && e[1] === 'source-over');
        assert.ok(clearIdx >= 0, `frame ${frame} resets with clearRect(0, 0, 960, 640)`);
        assert.ok(resetIdx >= 0 && resetIdx < atopIdx, `frame ${frame} resets composite to source-over before source-atop`);
        assert.ok(clearIdx < atopIdx, `frame ${frame} clears before source-atop paint`);
      } else {
        assert.ok(!events.some((e) => e[0] === 'clearRect'), 'fresh first frame needs no pooled clear');
      }
    }

    const second = { count: 0, instances: [] };
    const SecondCanvas = makeCountingCanvasClass(second);
    globalThis.OffscreenCanvas = SecondCanvas;
    const blitMark = drawImageCalls.length;
    assert.equal(rop5PlayPaintJigsowPieceOp(rt, op, assets), 1, 'glow paints after factory swap');
    assert.equal(second.count, 1, 'factory swap constructs a fresh offscreen instance');
    assert.equal(first.count, 1, 'first factory untouched after swap');
    assert.equal(rt._jigsowGlowOff?.source, SecondCanvas, 'pool rebinds to the new factory');
    const swapBlits = drawImageCalls.slice(blitMark);
    assert.equal(swapBlits.length, 1, 'swapped frame blits once');
    assert.equal(swapBlits[0][0], second.instances[0], 'swapped frame blits the fresh offscreen');

    rt.jigsow = null;
    assert.equal(rop5PlayPaintJigsowOverlay(rt, assets), 0, 'inactive overlay paints nothing');
    assert.equal(rt._jigsowGlowOff, null, 'inactive overlay releases the pooled glow buffer');
  } finally {
    if (previousOffscreenCanvas === undefined) delete globalThis.OffscreenCanvas;
    else globalThis.OffscreenCanvas = previousOffscreenCanvas;
  }
});
