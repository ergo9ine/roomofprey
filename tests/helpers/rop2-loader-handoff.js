import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { createRoP2Boot, rop2DialoguePageView } from '../../src/packs/rop2/core/boot.js';
import {
  getRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  installRoP2MenuFrameRate,
  setRoP2DefaultFrameSliceMs,
  setRoP2NetworkCadence,
} from '../../src/packs/rop2/core/cadence.js';
import {
  applyRoP2Patch,
  getActiveRoP2PatchPolicy,
  resolveRoP2PatchPolicy,
} from '../../src/packs/rop2/core/patches/policy.js';
import { ROP2_DRAW_BACK, rop2DrawBackStep } from '../../src/packs/rop2/render/menu.js';
import { rop2TextBoxWrapWidth } from '../../src/packs/rop2/render/text.js';
import { createRoP2TitleAdapter } from '../../src/packs/rop2/ui/host/title.js';
import { createRoP2SavesAdapter, projectRoP2RunRecord, importRoP2RunRecord } from '../../src/packs/rop2/ui/host/saves.js';
import {
  createRoP2KeyLatch,
  rop2SetTouchPoint,
  rop2TakeTouchPoint,
} from '../../src/packs/rop2/ui/key-latch.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const APP_AST = parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module' });

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function sliceFunctionBody(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of APP_AST.body) walk(item);
  if (!found) throw new Error(`Missing function ${name} in src/app.js`);
  return APP_SRC.slice(found.start, found.end);
}

function sliceVarDeclarator(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'VariableDeclarator' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of APP_AST.body) walk(item);
  if (!found) throw new Error(`Missing variable ${name} in src/app.js`);
  return `const ${APP_SRC.slice(found.start, found.end)};`;
}

export function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

export function makeFakeTitleAssets() {
  const img = (w = 24, h = 24) => ({ width: w, height: h, px: new Uint8ClampedArray(w * h * 4) });
  const spriteAction = () => ({
    frames: [{ parts: [{ bank: 0, sx: 0, sy: 0, sw: 8, sh: 8, dx: 0, dy: 0, flags: 0 }], hold: 1 }],
  });
  const sprite = (count = 8) => ({ actions: Array.from({ length: count }, spriteAction) });
  return {
    banks: {
      0: [img()], 1: [img()], 2: [img()], 3: [img()],
      PRESS: [img()], GRADE: [img()], GRAC: [img()], LOGO_EA: [img()], LOGO_GR: [img()],
      POPUP_BG: [img(200, 120)], POPUP_BTN: [img(48, 20), img(48, 20)],
    },
    sprites: {
      TITLE: sprite(4),
      MAIN: sprite(8),
      M_SUB: sprite(8),
      LOADING: sprite(4),
    },
    spriteImages: {
      TITLE: [img()],
      MAIN: [img()],
      M_SUB: [img()],
      LOADING: [img()],
    },
    font: {
      ready: true,
      measure: (s) => String(s ?? '').length * 10,
      drawText: (ctx, text, x, y) => { ctx.fillRect(x, y, Math.max(1, String(text ?? '').length * 6), 10); },
      drawGlyph: (ctx, _ch, x, y) => { ctx.fillRect(x, y, 6, 10); },
    },
    texts: {
      MAINM: Array.from({ length: 48 }, (_, i) => `MAINM_${i}`),
      SYS: Array.from({ length: 32 }, (_, i) => `SYS_${i}`),
    },
  };
}

export async function createLoaderHandoffRig({ storage = makeMemoryStorage() } = {}) {
  installRoP2MenuFrameRate();
  setRoP2NetworkCadence(false);

  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));

  let clock = 1000;
  const drawLog = [];
  let renderRoomCalls = 0;
  const presentLog = [];
  let surfaceTag = 'cold';

  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '#000000',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    clip() {},
    fill() { drawLog.push({ op: 'fill', fillStyle: String(this.fillStyle), alpha: this.globalAlpha }); },
    roundRect() {},
    clearRect(x, y, w, h) {
      drawLog.push({ op: 'clearRect', x, y, w, h });
      if (x <= 0 && y <= 0 && w >= 240 && h >= 400) surfaceTag = 'cleared';
    },
    fillText(text, x, y) { drawLog.push({ op: 'fillText', text: String(text), x, y }); },
    fillRect(x, y, w, h) {
      const style = String(this.fillStyle);
      drawLog.push({ op: 'fillRect', x, y, w, h, fillStyle: style, alpha: this.globalAlpha });
      if (x <= 0 && y <= 0 && w >= 240 && h >= 400) {
        surfaceTag = `fill:${style}@${this.globalAlpha}`;
      }
    },
    drawImage(_img, ...rest) {
      drawLog.push({ op: 'drawImage', args: rest });
    },
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() { drawLog.push({ op: 'putImageData' }); },
  };

  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      const d = dims.get(src) ?? { width: 24, height: 24 };
      const p = Promise.resolve({
        __id: src,
        width: d.width,
        height: d.height,
        canvas: { width: d.width, height: d.height },
        px: new Uint8ClampedArray(Math.max(1, d.width) * Math.max(1, d.height) * 4),
      });
      renderer.cache.set(src, p);
      return p;
    },
    present() {
      presentLog.push({
        at: clock,
        drawOpsSinceReset: drawLog.length,
        renderRoomCalls,
        surfaceTag,
        wait: boot.session.wait,
        op21HandoffFrame: boot.session.op21HandoffFrame,
        mapId: boot.session.mapId,
      });
    },
  };

  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    href: 'http://localhost/?game=2',
  });

  const realRenderRoom = boot.renderRoom.bind(boot);
  boot.renderRoom = async (...args) => {
    renderRoomCalls += 1;
    return realRenderRoom(...args);
  };

  const titleAssets = makeFakeTitleAssets();
  const audioEvents = [];
  const scope = {
    gate: { isCurrent: () => true },
    token: 's07-v02',
    INSPECT: false,
    begin: null,
    Date: { now: () => clock },
    Math,
    Number,
    Boolean,
    Promise,
    Array,
    String,
    Object,
    JSON,
    Error,
    TypeError,
    RangeError,
    Set,
    Map,
    Uint8Array,
    navigator: {},
    document: { getElementById: () => null },
    window: { close: () => {} },
    setTimeout: () => {},
    location: { pathname: '/', assign: () => {} },
    canvas,
    renderer,
    rop2: boot,
    rop2KeyLatch: createRoP2KeyLatch({ processStart: true }),
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2DialoguePageView,
    rop2TextBoxWrapWidth,
    projectRoP2RunRecord,
    importRoP2RunRecord,
    insertCollectionItem: () => {},
    setCollSwitch: (v) => v,
    ROP2_DRAW_BACK,
    ROP2_SUBTITLE_PHASE: { cell: 0 },
    rop2DrawBackStep,
    getRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    installRoP2MenuFrameRate,
    setRoP2NetworkCadence,
    applyRoP2Patch,
    resolveRoP2PatchPolicy,
    get rop2PatchPolicy() { return getActiveRoP2PatchPolicy(); },
    rop2Fx: { seen: 0, lastMap: undefined },
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2GameStarted: false,
    rop2StartInFlight: false,
    rop2SoftkeyStarted: false,
    rop2SessionTickedThisSlice: false,
    rop2EventReturnFrame: false,
    rop2FirstDrawPending: false,
    rop2ScenePaintInFlight: false,
    rop2RenderOwnedEventPending: false,
    rop2MenuClosedRepaintPending: false,
    rop2RouteBusy: false,
    rop2WorldOkDue: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2PrevWait: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
    rop2MenuAnimPending: false,
    rop2RepaintChain: Promise.resolve(),
    rop2OptOverlay: null,
    rop2Mini: null,
    rop2Qm: { open: false },
    rop2Menu: { isOpen: () => false, resetAnim: () => {} },
    rop2CollectionHub: { status: () => ({ mounted: false }), tick: () => {}, paint: () => {} },
    rop2Host: null,
    rop2EventTouchFrameHead: () => {},
    rop2PreGameTouchFrameHead: () => {},
    rop2WorldTouchFrameHead: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2RunWorldOkDone: () => {},
    rop2PollRoomTimerAfterInput: () => false,
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => false,
    publishRoP2BandAudit: () => {},
    paintRoP2RoomTimerHud: () => {},
    paintRoP2WorldSavePopupHud: () => {},
    paintRoP2QuickMenuPanel: () => {},
    renderRoP2MenuFrame: async () => {},
    openRoP2CollectionHub: () => {},
    openRoP2TitleOptions: async () => {},
    openRoP2SelectMenuOverSelect: async () => {},
    applyRoP2GameOverLanding: async () => {},
    mountRoP2InspectHarness: () => {},
    rop2Status: () => {},
    reportError: (e) => { throw e; },
  };

  const fnNames = [
    'clampRoP2NegativeWallDelta',
    'activateRoP2TitleConfirm',
    'rop2VmFn',
    'rop2PublishWaitState',
    'runDigest',
    'rop2DialogueKey',
    'syncRoP2DialoguePaging',
    'sceneMusicByte',
    'drainRoP2Audio',
    'rop2ReleaseRunInterpreter',
    'rop2ResetMenuResourcePhases',
    'startRoP2Run',
    'beginRoP2Opening',
    'applyRoP2RunLanding',
    'ensureRoP2GameOverMount',
    'ensureRoP2CreditsMount',
    'rop2RepaintAfterTap',
    'rop2RepaintScheduled',
    'rop2RepaintNow',
    'paintRoP2Overlays',
    'rop2PaintFrame',
    'syncRoP2SurfaceTransitions',
    'rop2GameSlice',
    'rop2FrameOwnerOnce',
  ];

  const api = new Function(
    'scope',
    `with (scope) {
      ${fnNames.map(sliceFunctionBody).join('\n')}
      ${sliceVarDeclarator('rop2Session')}
      return {
        rop2Session,
        startRoP2Run,
        beginRoP2Opening,
        applyRoP2RunLanding,
        rop2RepaintNow,
        rop2PaintFrame,
        rop2GameSlice,
        rop2FrameOwnerOnce,
      };
    }`,
  )(scope);

  const publish = (k, v) => { canvas.dataset[k] = String(v); };
  const saves = createRoP2SavesAdapter({
    publish,
    session: api.rop2Session,
    storage,
  });
  const rawTitle = createRoP2TitleAdapter({
    canvas,
    ctx,
    publish,
    assets: () => titleAssets,
    content: () => boot.content,
    session: api.rop2Session,
  });
  const wrappedTitle = {
    ...rawTitle,
    paint(opts) {
      const out = rawTitle.paint(opts);
      surfaceTag = `title:${rawTitle.status().phase}`;
      return out;
    },
  };

  scope.rop2Host = {
    saves,
    title: wrappedTitle,
    audio: {
      noteGesture() {},
      handle(ev) {
        audioEvents.push(ev);
        return [];
      },
    },
    select: { tick() {}, paint() {}, invalidate() {} },
    acquisition: { tick() {}, paint() {} },
    gameover: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {}, unmount() {} },
    credits: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
  };

  saves.mount();
  wrappedTitle.mount();

  function advanceToStartMenu() {
    wrappedTitle.handleKey('OK'); // intro -> idle
    wrappedTitle.handleKey('OK'); // idle -> exit
    wrappedTitle.handleKey('OK'); // exit -> LoadFrame(5)
    wrappedTitle.tick(50);        // MenuFrame
    wrappedTitle.handleKey('OK'); // StartMenu
    assert.equal(wrappedTitle.status().phase, 'start');
    wrappedTitle.paint({ scheduled: true });
    assert.equal(surfaceTag, 'title:start');
  }

  function resetSpies() {
    drawLog.length = 0;
    renderRoomCalls = 0;
    presentLog.length = 0;
  }

  async function stepCallback() {
    clock += 50;
    scope.rop2FrameDue = clock;
    const ran = await api.rop2FrameOwnerOnce(clock);
    await scope.rop2RepaintChain;
    return ran;
  }

  return {
    boot,
    session: boot.session,
    saves,
    title: wrappedTitle,
    scope,
    api,
    storage,
    drawLog,
    presentLog,
    audioEvents,
    getSurfaceTag: () => surfaceTag,
    getRenderRoomCalls: () => renderRoomCalls,
    advanceToStartMenu,
    resetSpies,
    stepCallback,
  };
}
