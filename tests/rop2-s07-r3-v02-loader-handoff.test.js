/**
 * S07-V02 — Run-entry loader (`loadWhat = 3`) executes both Process and the
 * newly installed `EventMgr_Render` in the same `timerCB`, and preserves the
 * pre-loader picture across an `op21` handoff instead of blacking that frame.
 *
 * Native rules in `libroomofprey2.arm32`:
 * - `LoadFrame_Initialize @0x5b4e4..0x5b4f4`: maps `loadWhat = 3` to `_iLoadWhat = 4`.
 * - `LoadFrame_Process @0x5b6f8` (case 3 at `0x5b77c..0x5b7d8` / restart at
 *   `0x5b7e8..0x5b7f0`): runs `GameFrame_TimerInit @0x431fc`,
 *   `GameData_LoadGame(1|0) @0x42298`, `MenuFrame_ReleaseRes @0x63a94`,
 *   `GameFrame_PlaytimeStart @0x43008`, and `GameFrame_loadRes @0x44cc8`
 *   (`Map_loadMap @0x60f60`), then jumps to `LoadFrame_Finalize @0x5b628`.
 *   With shipped map 0 (`ms/SCR_M_000`), `LoadFrame_Finalize` type 4 (`0x5b6d0`)
 *   calls `EventMgr_onMsgMapLoaded @0x3fe50` -> `EventMgr_checkAndDoEvent(-1, 0)
 *   @0x3f938`, whose Process-phase `EventMgr_tickEvent @0x3f96c` executes entry
 *   opcodes `[53, 21]` and installs `EventMgr` (`EventMgr_OnMsgEvent @0x3f980`).
 * - `timerCB @0x68c60`: calls `MainFrame_Process @0x68c80` (one `MainFrame[0]`
 *   increment) and immediately calls `MainFrame_Render @0x68c84` in the SAME
 *   callback.
 * - `EventMgr_Render @0x3fb08`: calls `EventMgr_tickEvent @0x3fb5c`. On map 0's
 *   `op21` handoff (`0x3fa30..0x3fa68`), `tickEvent` dispatches child chunk 19
 *   (executing child opcodes `[66, 53, 59]`, parking on `op59` PTone `screenFx`)
 *   and returns `0` at `0x3fa64`. `EventMgr_Render @0x3fb60..0x3fb64`
 *   (`cmp r0, #0; beq #0x3fc98`) returns before `DM_FillRect` / `Map_drawMap`
 *   (`0x3fbb4..0x3fbb8`), emitting zero draw operations so the last `StartMenu` /
 *   confirmation / `ResReQ` picture remains displayed. The following callback
 *   first clears black and steps the opening `screenFx`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'acorn';

import { createRoP2Boot, rop2DialoguePageView } from '../src/game/rop2/boot.js';
import {
  getRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  installRoP2MenuFrameRate,
  setRoP2DefaultFrameSliceMs,
  setRoP2NetworkCadence,
} from '../src/game/rop2/cadence.js';
import { ROP2_DRAW_BACK, rop2DrawBackStep } from '../src/render/rop2/menu.js';
import { rop2TextBoxWrapWidth } from '../src/render/rop2/text.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { createRoP2SavesAdapter, projectRoP2RunRecord, importRoP2RunRecord } from '../src/ui/rop2/host/saves.js';
import {
  createRoP2KeyLatch,
  rop2SetTouchPoint,
  rop2TakeTouchPoint,
} from '../src/ui/rop2/keylatch.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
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

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

function makeFakeTitleAssets() {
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

async function createLoaderHandoffRig({ storage = makeMemoryStorage() } = {}) {
  installRoP2MenuFrameRate();
  setRoP2NetworkCadence(false);

  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));

  let clock = 1000;
  const drawLog = [];
  let renderRoomCalls = 0;
  const presentLog = [];
  // Track top-left pixel tag so we can prove whether the pre-loader title picture survived:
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

function summarizeMap0EntryOps(effects) {
  const ops = [];
  for (const e of effects) {
    if (e.type === 'screenEffect' && Number.isInteger(e.opcode)) ops.push(e.opcode);
    else if (e.type === 'eventDispatch') ops.push(21);
    else if (e.type === 'param1' && Number.isInteger(e.opcode)) ops.push(e.opcode);
  }
  return ops;
}

test(
  'S07-V02: ELF pins LoadFrame_Process(3) -> Finalize -> EventMgr_onMsgMapLoaded and same-timerCB EventMgr_Render early exit',
  { skip: !BIN && 'guest binary not staged at .analysis/rop2/native/...' },
  () => {
    const u32 = (va) => BIN.readUInt32LE(va);
    const blTarget = (va) => {
      const insn = u32(va);
      assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
      const imm24 = (insn & 0x00ffffff) << 8 >> 6;
      return (va + 8 + imm24) >>> 0;
    };
    const beqTarget = (va) => {
      const insn = u32(va);
      assert.equal(insn >>> 24, 0x0a, `expected BEQ at 0x${va.toString(16)}`);
      const imm24 = (insn & 0x00ffffff) << 8 >> 6;
      return (va + 8 + imm24) >>> 0;
    };

    // LoadFrame_Initialize @0x5b4ec..0x5b4f0: loadWhat 3 stores _iLoadWhat = 4.
    assert.equal(u32(0x5b4ec), 0xe3a02004, '0x5b4ec: mov r2, #4');
    assert.equal(u32(0x5b4f0), 0xe5832000, '0x5b4f0: str r2, [r3]');

    // LoadFrame_Process @0x5b6f8 case 3 (@0x5b77c..0x5b7ec):
    assert.equal(blTarget(0x5b77c), 0x431fc, '0x5b77c: bl GameFrame_TimerInit');
    assert.equal(blTarget(0x5b798), 0x42298, '0x5b798: bl GameData_LoadGame(1)');
    assert.equal(blTarget(0x5b7ec), 0x42298, '0x5b7ec: bl GameData_LoadGame(0) (restart)');
    assert.equal(blTarget(0x5b79c), 0x63a94, '0x5b79c: bl MenuFrame_ReleaseRes');
    assert.equal(blTarget(0x5b7a0), 0x43008, '0x5b7a0: bl GameFrame_PlaytimeStart');
    assert.equal(blTarget(0x5b7d4), 0x44cc8, '0x5b7d4: bl GameFrame_loadRes');

    // LoadFrame_Finalize @0x5b6d0 (type 4): installs EventMgr via EventMgr_onMsgMapLoaded.
    assert.equal(blTarget(0x5b6d0), 0x3fe50, '0x5b6d0: bl EventMgr_onMsgMapLoaded');

    // timerCB @0x68c60: runs MainFrame_Process then MainFrame_Render in the SAME callback.
    assert.equal(blTarget(0x68c80), 0x5bf9c, '0x68c80: bl MainFrame_Process');
    assert.equal(blTarget(0x68c84), 0x5b80c, '0x68c84: bl MainFrame_Render');

    // EventMgr_Render @0x3fb08: calls EventMgr_tickEvent @0x3fb5c and returns before drawing when r0 == 0.
    assert.equal(blTarget(0x3fb5c), 0x3fa04, '0x3fb5c: bl EventMgr_tickEvent');
    assert.equal(u32(0x3fb60), 0xe3500000, '0x3fb60: cmp r0, #0');
    assert.equal(beqTarget(0x3fb64), 0x3fc98, '0x3fb64: beq 0x3fc98 (skip clear/Map_drawMap)');
  },
);

test(
  'S07-V02: New Game loadWhat3 callback runs Process [53,21] + Render [66,53,59] with zero draws, then paints black on next callback',
  { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' },
  async () => {
    try {
      const rig = await createLoaderHandoffRig();
      rig.advanceToStartMenu();
      rig.resetSpies();

      // StartMenu row 0 with no run save stages LoadFrame(3) without immediate load/paint:
      assert.equal(rig.title.handleKey('OK'), 'activate:new-game');
      assert.deepEqual(rig.scope.rop2Host.pendingLoadWhat3, { mode: 'new' });
      assert.equal(rig.scope.rop2GameStarted, false);
      assert.equal(rig.drawLog.length, 0);

      // Callback 1 (loadWhat3 Process + newly installed EventMgr_Render):
      assert.equal(await rig.stepCallback(), true);
      assert.equal(rig.scope.rop2GameStarted, true);
      assert.equal(rig.session.mapId, 0);
      assert.deepEqual(
        summarizeMap0EntryOps(rig.session.effects),
        [53, 21, 66, 53, 59],
        'Process [53,21] and Render op21 child [66,53,59] both execute in the loader callback',
      );
      assert.equal(rig.session.wait, 'screenFx', 'child op59 PTone wait is armed by end of loader callback');
      assert.equal(rig.session.op21HandoffFrame, true, 'EventMgr_tickEvent @0x3fa64 marks the op21 handoff frame');
      assert.equal(rig.session.ptone.on, 1);
      assert.equal(rig.session.ptone.level, 0);
      assert.equal(rig.session.game.playTimeMs, 0, 'PlaytimeStart @0x43008 anchors playtime with 0 ms elapsed on loader callback');
      assert.equal(rig.getRenderRoomCalls(), 0, 'EventMgr_Render @0x3fb64 skips Map_drawMap on op21 handoff');
      assert.equal(rig.drawLog.length, 0, 'loader callback emits zero canvas draw/clear ops');
      assert.equal(rig.getSurfaceTag(), 'title:start', 'last StartMenu picture remains displayed through present()');
      assert.equal(rig.presentLog.length, 1);
      assert.equal(rig.presentLog[0].drawOpsSinceReset, 0);
      assert.equal(rig.presentLog[0].op21HandoffFrame, true);

      // Callback 2 (next 50 ms frame): steps opening screenFx and first clears/fills black!
      rig.resetSpies();
      assert.equal(await rig.stepCallback(), true);
      assert.equal(rig.session.op21HandoffFrame, false);
      assert.equal(rig.session.ptone.level, 100, 'second callback steps PTone to 100');
      assert.equal(rig.session.game.playTimeMs, 50);
      assert.equal(rig.session.gameFrameCount, 1);
      assert.equal(rig.getRenderRoomCalls(), 1, 'second callback performs the first room/map-delete render');
      const fullBlackFills = rig.drawLog.filter(
        (d) => d.op === 'fillRect' && d.x === 0 && d.y === 0 && d.w === 240 && d.h === 400,
      );
      assert.ok(fullBlackFills.length >= 1, 'second callback clears/fills the full 240x400 LCD black');
    } finally {
      setRoP2DefaultFrameSliceMs(50);
      installRoP2DefaultFrameRate();
      setRoP2NetworkCadence(false);
    }
  },
);

test(
  'S07-V02: Continue and Restart from the real map-0 auto-save execute [53,21,66,53,59] with zero draws on the loader callback',
  { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' },
  async () => {
    try {
      const sharedStorage = makeMemoryStorage();

      // Seed the legitimate map-0 auto-save through an ordinary New Game loader callback:
      const seed = await createLoaderHandoffRig({ storage: sharedStorage });
      seed.advanceToStartMenu();
      assert.equal(seed.title.handleKey('OK'), 'activate:new-game');
      assert.equal(await seed.stepCallback(), true);
      assert.equal(seed.saves.hasRunSave(), true, 'New Game LoadGame(1) wrote the real map-0 auto-save');

      // 1. Continue from the map-0 auto-save:
      const cont = await createLoaderHandoffRig({ storage: sharedStorage });
      cont.advanceToStartMenu();
      assert.equal(cont.title.status().startSel, 1, 'StartMenu defaults to row 1 (불러오기) when save exists');
      assert.equal(cont.title.handleKey('OK'), 'confirm:continue');
      cont.title.paint({ scheduled: true });
      assert.equal(cont.getSurfaceTag(), 'title:confirm');
      cont.resetSpies();

      assert.equal(cont.title.handleKey('OK'), 'confirm-yes');
      assert.deepEqual(cont.scope.rop2Host.pendingLoadWhat3, { mode: 'continue' });
      assert.equal(cont.drawLog.length, 0);

      assert.equal(await cont.stepCallback(), true);
      assert.deepEqual(summarizeMap0EntryOps(cont.session.effects), [53, 21, 66, 53, 59]);
      assert.equal(cont.session.wait, 'screenFx');
      assert.equal(cont.session.op21HandoffFrame, true);
      assert.equal(cont.getRenderRoomCalls(), 0, 'Continue loader callback does not paint mapDelete over confirmation');
      assert.equal(cont.drawLog.length, 0);
      assert.equal(cont.getSurfaceTag(), 'title:confirm', 'Continue confirmation picture stays displayed on callback 1');

      cont.resetSpies();
      assert.equal(await cont.stepCallback(), true);
      assert.equal(cont.session.op21HandoffFrame, false);
      assert.equal(cont.session.ptone.level, 100);
      assert.equal(cont.getRenderRoomCalls(), 1, 'Continue callback 2 first paints black');

      // 2. Restart from the map-0 auto-save:
      const rest = await createLoaderHandoffRig({ storage: sharedStorage });
      rest.advanceToStartMenu();
      assert.equal(rest.title.handleKey('down'), 'move'); // row 1 -> row 2 (다시하기)
      assert.equal(rest.title.status().startSel, 2);
      assert.equal(rest.title.handleKey('OK'), 'confirm:restart');
      assert.equal(rest.title.handleKey('left'), 'move');      // No -> Yes on Restart confirmation
      assert.equal(rest.title.handleKey('OK'), 'resreq-open'); // Yes -> ResReQ state 0 (No selected)
      assert.equal(rest.title.handleKey('left'), 'move');      // Yes selected
      assert.equal(rest.title.handleKey('OK'), 'resreq-saved'); // state 1 ('저장했습니다.')
      rest.title.paint({ scheduled: true });
      assert.equal(rest.getSurfaceTag(), 'title:resreq');
      rest.resetSpies();

      assert.equal(rest.title.handleKey('OK'), 'confirm-yes');
      assert.deepEqual(rest.scope.rop2Host.pendingLoadWhat3, { mode: 'restart' });
      assert.equal(rest.drawLog.length, 0);

      assert.equal(await rest.stepCallback(), true);
      assert.deepEqual(summarizeMap0EntryOps(rest.session.effects), [53, 21, 66, 53, 59]);
      assert.equal(rest.session.wait, 'screenFx');
      assert.equal(rest.session.op21HandoffFrame, true);
      assert.equal(rest.getRenderRoomCalls(), 0, 'Restart loader callback does not paint mapDelete over ResReQ notice');
      assert.equal(rest.drawLog.length, 0);
      assert.equal(rest.getSurfaceTag(), 'title:resreq', 'ResReQ saved notice stays displayed on callback 1');

      rest.resetSpies();
      assert.equal(await rest.stepCallback(), true);
      assert.equal(rest.session.op21HandoffFrame, false);
      assert.equal(rest.session.ptone.level, 100);
      assert.equal(rest.getRenderRoomCalls(), 1, 'Restart callback 2 first paints black');
    } finally {
      setRoP2DefaultFrameSliceMs(50);
      installRoP2DefaultFrameRate();
      setRoP2NetworkCadence(false);
    }
  },
);

test(
  'S07-V02 control: Continue into a non-op21 room (scene 1) ticks EventMgr_Render once and paints on the loader callback',
  { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' },
  async () => {
    try {
      const sharedStorage = makeMemoryStorage();

      // Save a valid run on scene 1 (entry chunk has op54 map-fade without op21):
      const seed = await createLoaderHandoffRig({ storage: sharedStorage });
      seed.boot.enterScene(1);
      seed.session.endEventToIdle();
      assert.equal(seed.saves.saveRun(), true);

      const cont = await createLoaderHandoffRig({ storage: sharedStorage });
      cont.advanceToStartMenu();
      assert.equal(cont.title.handleKey('OK'), 'confirm:continue');
      assert.equal(cont.title.handleKey('OK'), 'confirm-yes');
      cont.resetSpies();

      assert.equal(await cont.stepCallback(), true);
      assert.equal(cont.session.mapId, 1);
      assert.equal(cont.session.op21HandoffFrame, false, 'scene 1 entry does not use op21');
      assert.equal(cont.session.mapFade.level, 21, 'same-callback EventMgr_Render stepped scene 1 op54 mapFade level 1 -> 21');
      assert.equal(cont.getRenderRoomCalls(), 1, 'non-op21 entry renders the destination room on the loader callback');
      assert.ok(cont.drawLog.length > 0, 'non-op21 loader callback draws the room');
    } finally {
      setRoP2DefaultFrameSliceMs(50);
      installRoP2DefaultFrameRate();
      setRoP2NetworkCadence(false);
    }
  },
);

test(
  'S07-V02: direct startRoP2Run("new") -> beginRoP2Opening -> rop2RepaintNow executes [53,21,66,53,59] and emits zero black fills',
  { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' },
  async () => {
    try {
      const rig = await createLoaderHandoffRig();
      rig.advanceToStartMenu();
      rig.resetSpies();

      await rig.api.startRoP2Run('new');
      await rig.scope.rop2RepaintChain;

      assert.deepEqual(summarizeMap0EntryOps(rig.session.effects), [53, 21, 66, 53, 59]);
      assert.equal(rig.session.wait, 'screenFx');
      assert.equal(rig.session.op21HandoffFrame, true);
      assert.equal(rig.getRenderRoomCalls(), 0);
      assert.equal(rig.drawLog.length, 0, 'beginRoP2Opening -> rop2RepaintNow emits zero full-LCD black fillRects');
      assert.equal(rig.getSurfaceTag(), 'title:start');
      assert.equal(rig.boot.isScenePaintPending(), false, 'loaded scene art gate is primed for the next callback');
    } finally {
      setRoP2DefaultFrameSliceMs(50);
      installRoP2DefaultFrameRate();
      setRoP2NetworkCadence(false);
    }
  },
);
