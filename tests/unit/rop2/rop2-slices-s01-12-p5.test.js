// Consolidated unit suite (9 source files): tests/unit/rop2/rop2-slices-s01-12-p5.test.js
import { setActiveRoP2PatchPolicy as __p2StrictSet, STRICT_ORIGINAL_ROP2_POLICY as __p2StrictPol } from '../../../src/packs/rop2/core/patches/policy.js';
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { createRoP2Boot, rop2DialoguePageView } from '../../../src/packs/rop2/core/boot.js';
import { getRoP2FrameSliceMs, installRoP2DefaultFrameRate, installRoP2MenuFrameRate, installRoP2NetFrameRate, setRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs, setRoP2NetworkCadence, stageRoP2FrameRateIntent } from '../../../src/packs/rop2/core/cadence.js';
import { createRoP2Options, synchOptions } from '../../../src/packs/rop2/core/options.js';
import { getActiveRoP2PatchPolicy, setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/core/patches/policy.js';
import { decodeItemSave, decodeRunSave } from '../../../src/packs/rop2/core/saves.js';
import { extendRoP2State, setSwitchListUpChar } from '../../../src/packs/rop2/core/state.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { describeRoP2CollectionDraw } from '../../../src/packs/rop2/render/collection.js';
import { ROP2_DRAW_BACK, rop2DrawBackStep } from '../../../src/packs/rop2/render/menu.js';
import { describeRoP2NetManageDraw, describeRoP2OptMenuDraw, ROP2_OPTMENU, validateRoP2SecondaryAssets } from '../../../src/packs/rop2/render/secondary.js';
import { parseSpriteRecord } from '../../../src/packs/rop2/render/sprite.js';
import { drawRoP2Page, layoutRoP2Text, rop2GlyphInk, rop2TextBoxWrapWidth } from '../../../src/packs/rop2/render/text.js';
import { ROP2_CASH_OFFLINE, ROP2_MAIN_MENU_ROWS, ROP2_START_MENU } from '../../../src/packs/rop2/render/title.js';
import { loadRoP2Content } from '../../../src/packs/rop2/resources/catalogs.js';
import { createRoP2AudioAdapter } from '../../../src/packs/rop2/ui/host/audio.js';
import { paintRoP2HostBackdrop, paintRoP2HostCancel, paintRoP2HostSubTitle } from '../../../src/packs/rop2/ui/host/backdrop.js';
import { createRoP2CollectionHubAdapter } from '../../../src/packs/rop2/ui/host/collection-hub.js';
import { resolveRoP2InstalledElementOwner } from '../../../src/packs/rop2/ui/host/index.js';
import { createRoP2SavesAdapter, importRoP2RunRecord, projectRoP2RunRecord } from '../../../src/packs/rop2/ui/host/saves.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/ui/host/title.js';
import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/ui/key-latch.js';
import { createRoP2NetManage, netManageKey } from '../../../src/packs/rop2/ui/net-manage.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { decodePng } from '../../../tools/rop-audit/rop1-parity-evidence.mjs';
import { APP_SRC as __imp_0_APP_SRC, extractFunction } from '../../helpers/rop2-host-test-harness.js';
import { createLoaderHandoffRig as __imp_1_createLoaderHandoffRig, makeMemoryStorage as __imp_2_makeMemoryStorage } from '../../helpers/rop2-loader-handoff.js';
import { bootS08Host } from '../../helpers/rop2-s08-boot.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

function withStrictOriginalRoP2(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    const res = fn();
    if (res && typeof res.then === 'function') {
      return res.finally(() => setActiveRoP2PatchPolicy(null));
    }
    setActiveRoP2PatchPolicy(null);
    return res;
  } catch (err) {
    setActiveRoP2PatchPolicy(null);
    throw err;
  }
}

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop2-s07-r2-boot-title.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s07-r2-boot-title", async () => {
/** Pack-2 Surface S07 (Round 2): boot, loading, logos and title parity tests.
 *
 *  Each test pins a verified native rule from libroomofprey2.arm32 /
 *  libmidas_bridge.so against the real host and adapter production paths.
 */


const appSrc = fs.readFileSync(new URL('../src/packs/rop2/index.js', __TESTS_URL), 'utf8');

function sliceFunctionBody(src, name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of ast.body) walk(item);
  if (!found) throw new Error(`Missing function ${name} in src/app.js`);
  return src.slice(found.start, found.end);
}

function sliceVarDeclarator(src, name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'VariableDeclarator' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of ast.body) walk(item);
  if (!found) throw new Error(`Missing variable ${name} in src/app.js`);
  return `const ${src.slice(found.start, found.end)};`;
}

function makeCollectionContent() {
  const keywords = [0, 0, 1, 2, 3].map((category, id) => ({
    id, category, roomIdx: 0, subject: `k${id}`, dsc: `d${id}`,
  }));
  const content = {
    endings: Array.from({ length: 30 }, (_, id) => ({ id, title: `e${id}`, outline: `o${id}`, dsc: `b${id}` })),
    keywords,
    chars: Array.from({ length: 10 }, (_, id) => ({ id, name: `c${id}`, job: `j${id}` })),
    profiles: [{ id: 0, char: 0, subject: 'p0', dsc: 'pd0' }],
    textBanks: {},
  };
  content.keywordById = new Map(content.keywords.map((r) => [r.id, r]));
  content.charById = new Map(content.chars.map((r) => [r.id, r]));
  content.profileById = new Map(content.profiles.map((r) => [r.id, r]));
  content.itemById = new Map();
  content.roomTitleByMap = new Map([[0, { name: 'room0' }]]);
  return content;
}

function buildPreGamePumpHarness({ collectionMounted = false } = {}) {
  installRoP2MenuFrameRate();
  setRoP2NetworkCadence(false);
  ROP2_DRAW_BACK.frame = 0;
  ROP2_DRAW_BACK.lineFrm = 0;
  ROP2_DRAW_BACK.sweepY = 0;

  let clock = 0;
  const dataset = {};
  const session = {
    gameFrameCount: 0,
    wait: null,
    effects: [],
    funcQueue: [],
    snapshot: () => ({ wait: null, queue: [], error: null, mapId: 0 }),
    stepMainFrame() {
      this.gameFrameCount = (this.gameFrameCount + 1) % 1002;
      return this.gameFrameCount;
    },
  };
  const hostCtx = {
    publish: (k, v) => { dataset[k] = String(v); },
    gameplayCadence: () => getRoP2FrameSliceMs(),
    now: () => clock,
    assets: () => ({}),
    content: () => makeCollectionContent(),
    collectionMounted,
    session: {
      get gameFrameCount() { return session.gameFrameCount; },
      mainFrameCount: () => session.gameFrameCount,
      collectionMainFrame: () => session.gameFrameCount,
      resetMainFrame: () => { session.gameFrameCount = 0; },
      saveGameState: () => ({ itemSlots: [], collSwitch: 0 }),
      saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
    },
  };
  const title = createRoP2TitleAdapter(hostCtx);
  const collectionHub = createRoP2CollectionHubAdapter(hostCtx);
  if (collectionMounted) {
    collectionHub.mount();
  } else {
    title.mount({ splash: true });
  }

  const ownerSrc = sliceFunctionBody(appSrc, 'rop2FrameOwnerOnce');
  const sliceSrc = sliceFunctionBody(appSrc, 'rop2GameSlice');
  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    Date: { now: () => clock },
    Math,
    Number,
    Promise,
    Array,
    String,
    canvas: { dataset },
    rop2: {
      dialogueInputBlocked: () => false,
      session,
      isScenePaintPending: () => false,
    },
    rop2VmFn: (fnName) => session[fnName],
    rop2EventTouchFrameHead: () => {},
    rop2PreGameTouchFrameHead: () => {},
    rop2SessionTickedThisSlice: false,
    rop2GameStarted: false,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2Mini: null,
    rop2RouteBusy: false,
    rop2OptOverlay: null,
    ROP2_DRAW_BACK,
    rop2DrawBackStep: () => {},
    getRoP2FrameSliceMs,
    rop2Host: {
      title,
      select: { tick: () => {} },
      acquisition: { tick: () => {} },
      gameover: { stepFrame: () => {} },
      credits: { stepFrame: () => {} },
      audio: { handle: () => [] },
    },
    rop2CollectionHub: collectionHub,
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2PaintFrame: () => {},
    rop2RepaintChain: Promise.resolve(),
    rop2FrameDue: 50,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
  };
  const runOwner = new Function(
    'scope',
    `with (scope) {\n${sliceSrc}\n${ownerSrc}\nreturn (t) => { clock = t; return rop2FrameOwnerOnce(t); };\n}`,
  )(scope);
  return {
    title,
    collectionHub,
    session,
    stepAt: async (t) => {
      clock = t;
      return runOwner(t);
    },
  };
}

test('S07-02: early-admitted timerLoop callbacks (now+10 > deadline) never skip title splash or Collection backdrop frames', async () => {
  // Native citations:
  // - MIDASKernelManager::timerLoop @0x80a48 (@0x80a98..0x80aa4 / @0x80b7c..0x80b80):
  //   admits callbacks when unsigned now + 10 > deadline (41..50 ms for 50 ms period).
  // - timerCB @0x68c60 -> MainFrame_Process @0x68c80 + MainFrame_Render @0x68c84:
  //   every admitted callback increments MainFrame and runs the active Render.
  // - GameInfo_Render @0x381fc (@0x384cc cmp MainFrame, #70): finalizes on the
  //   71st Render so callback 72 enters EAFrame ('logo') at counter 0.
  // - GameMenu_drawBack @0x47fd4 (@0x48024 even-frame _iLineFrm, @0x480f0 per-frame
  //   _iSlowLineY): 72 admitted callbacks reach lineFrm 36 and sweepY -72.
  const boot = buildPreGamePumpHarness({ collectionMounted: false });
  let t = 50;
  assert.equal(await boot.stepAt(t), true, 'callback 1 admitted at 50 ms');
  for (let i = 2; i <= 71; i += 1) {
    t += 41; // 9 ms early: t + 10 = (t - 41 + 50) + 1 > deadline
    assert.equal(await boot.stepAt(t), true, `callback ${i} admitted 9 ms early`);
  }
  assert.equal(boot.session.gameFrameCount, 71);
  assert.equal(boot.title.status().phase, 'gameinfo', '71st callback renders final GameInfo frame');
  assert.equal(boot.title.status().splashFrame, 71);

  t += 41;
  assert.equal(await boot.stepAt(t), true, 'callback 72 admitted 9 ms early');
  assert.equal(boot.session.gameFrameCount, 72);
  assert.equal(boot.title.status().phase, 'logo', 'callback 72 enters EAFrame logo');
  assert.equal(boot.title.status().splashFrame, 72);

  // Direct adapter clock also honors the strict timerLoop +10 ms window without carry loss,
  // while rejecting 40 ms (40 + 10 == 50, not strictly greater than 50).
  const directTitle = createRoP2TitleAdapter({ assets: () => ({}) });
  directTitle.mount({ splash: true });
  assert.equal(directTitle.tick(40), 0, '40 ms (now+10 == deadline) is not admitted early');
  const directTitle2 = createRoP2TitleAdapter({ assets: () => ({}) });
  directTitle2.mount({ splash: true });
  directTitle2.tick(50);
  for (let i = 2; i <= 72; i += 1) directTitle2.tick(41);
  assert.equal(directTitle2.status().phase, 'logo');
  assert.equal(directTitle2.status().splashFrame, 72);

  // Collection hub over 72 admitted callbacks (50 ms then 71 x 41 ms):
  const coll = buildPreGamePumpHarness({ collectionMounted: true });
  let ct = 50;
  assert.equal(await coll.stepAt(ct), true);
  for (let i = 2; i <= 72; i += 1) {
    ct += 41;
    assert.equal(await coll.stepAt(ct), true);
  }
  assert.equal(coll.session.gameFrameCount, 72);
  assert.equal(ROP2_DRAW_BACK.lineFrm, 36, 'even MainFrame steps _iLineFrm 36 times across 72 callbacks');
  assert.equal(ROP2_DRAW_BACK.sweepY, -72, 'every admitted callback decrements _iSlowLineY by 1');
});

test('S07-03: Title_Render final exit cell releases title BGM in that same callback before LoadFrame(5)', () => {
  // Native citations:
  // - Title_Render @0x3863c (@0x386cc draws exit cell, @0x38718..0x3873c advances
  //   on even MainFrame, @0x38758..0x38778 detects exit overrun cell > 9,
  //   @0x389d8 calls SM_ReleaseBgSnd @0x714cc before LoadFrame_setLoadWhat(5) @0x389e0).
  const dataset = {};
  const players = [];
  const audio = createRoP2AudioAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    createPlayer: (src) => {
      const p = {
        src,
        loop: false,
        volume: 1,
        playCalls: 0,
        pauseCalls: 0,
        play() { this.playCalls += 1; },
        pause() { this.pauseCalls += 1; },
      };
      players.push(p);
      return p;
    },
  });
  audio.mount();

  const sessionObj = {
    gameFrameCount: 0,
    game: { itemSlots: [], collSwitch: 0 },
    exportProfile: () => ({ endings: [0, 0, 0, 0] }),
  };
  let title = null;
  const rop2Host = {
    audio,
    saves: {
      loadForMainMenu: () => {},
      removeRunRecord: () => {},
      loadRun: () => null,
      hasRunSave: () => false,
      peekRun: () => null,
      reloadTitleRun: () => {},
      loadItemRecord: () => {},
      saveItemRecord: () => true,
      saveRun: () => true,
      flushCollectionSave: () => true,
    },
    get title() { return title; },
  };
  const sessionDecl = sliceVarDeclarator(appSrc, 'rop2Session');
  const rop2Session = new Function(
    'scope',
    `with (scope) {\n${sessionDecl}\nreturn rop2Session;\n}`,
  )({
    canvas: { dataset },
    rop2Host,
    rop2: { session: sessionObj },
    rop2VmFn: () => () => {},
    rop2TakeTouchPoint: null,
    rop2KeyLatch: null,
    startRoP2Run: async () => {},
    openRoP2CollectionHub: () => {},
    openRoP2TitleOptions: async () => {},
    openRoP2SelectMenuOverSelect: async () => {},
    rop2PublishWaitState: () => {},
    projectRoP2RunRecord: () => ({}),
    insertCollectionItem: () => {},
    setCollSwitch: (v) => v,
    applyRoP2RunLanding: async () => {},
    applyRoP2GameOverLanding: async () => {},
    persistRoP2Profile: () => {},
    window: { close: () => {} },
    setTimeout: () => {},
    location: { pathname: '/', assign: () => {} },
    String,
    Number,
    Array,
  });

  title = createRoP2TitleAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    assets: () => ({}),
    session: rop2Session,
  });
  title.mount({ splash: true });

  // Advance 71 GameInfo + 42 EAFrame + 1 first Title callback = 114 callbacks.
  for (let i = 0; i < 114; i += 1) {
    sessionObj.gameFrameCount = (sessionObj.gameFrameCount + 1) % 1002;
    title.tick(50);
  }
  assert.equal(title.status().phase, 'title');
  assert.equal(dataset.rop2AudioBgm, 'bgm:0', 'Title_Render starts BGM 0 on first title callback');
  assert.equal(players.length, 1);

  // Tap 1: intro (mot 0) -> idle (mot 1); Tap 2: idle (mot 1) -> exit (mot 2, cell 0).
  title.handlePointer(120, 200);
  title.handlePointer(120, 200);
  assert.equal(title.status().mot, 'exit');
  assert.equal(dataset.rop2AudioBgm, 'bgm:0');

  // Step exit animation (10 cells 0..9, advancing on even MainFrame) until the final exit frame
  // presents cell 9 on an even MainFrame callback (where Title_Render @0x38758..0x38778 steps
  // 9 -> 10 > 9 and branches to @0x389d8 SM_ReleaseBgSnd + @0x389e0 LoadFrame_setLoadWhat(5)).
  let steps = 0;
  for (;;) {
    sessionObj.gameFrameCount = (sessionObj.gameFrameCount + 1) % 1002;
    title.tick(50);
    steps += 1;
    assert.ok(steps <= 25, 'exit animation finishes within 25 callbacks');
    const plan = title.plan();
    if (plan.kind === 'rop2-title' && plan.mot === 2 && plan.cell === 9 && (sessionObj.gameFrameCount & 1) === 0) {
      break;
    }
  }

  // On this final Title_Render callback (exit cell 9 drawn, LoadFrame(5) staged for next callback),
  // phase is still 'title' AND SM_ReleaseBgSnd @0x389d8 has already stopped BGM 0.
  assert.equal(title.status().phase, 'title', 'final exit frame still presents title before LoadFrame(5)');
  assert.equal(title.plan().kind, 'rop2-title');
  assert.equal(title.plan().cell, 9, 'final exit cell 9 presented on this callback');
  assert.equal(dataset.rop2AudioBgm, 'silent', 'SM_ReleaseBgSnd @0x389d8 stops title BGM on the final exit Render');
  assert.ok(players[0].pauseCalls >= 1, 'title BGM player was paused/released on the final exit Render');
});

test('S07-V01: first timer callback after title exit runs LoadFrame(5) and presents MenuFrame_Render immediately', () => {
  // Native citations:
  // - Title_Render @0x389d8..0x389e0: stages LoadFrame_setLoadWhat(5) after drawing exit cell 9.
  // - timerCB @0x68c60 -> MainFrame_Process @0x68c80 (LoadFrame_Process @0x5b6f8 ->
  //   LoadFrame_Finalize @0x5b6d8 -> MenuFrame_OnMsgOpen(1) @0x63bb0) then
  //   MainFrame_Render @0x68c84 -> MenuFrame_Render @0x63e24 on that SAME callback.
  const dataset = {};
  const noop = () => {};
  const ctx2d = {
    globalAlpha: 1,
    fillStyle: '#000',
    save: noop,
    restore: noop,
    fillRect: noop,
    fillText: noop,
    drawImage: noop,
  };
  let gameFrameCount = 0;
  const title = createRoP2TitleAdapter({
    ctx: ctx2d,
    publish: (k, v) => { dataset[k] = String(v); },
    assets: () => ({}),
    session: {
      get gameFrameCount() { return gameFrameCount; },
      mainFrameCount: () => gameFrameCount,
      resetMainFrame: () => { gameFrameCount = 0; },
    },
  });
  title.mount({ splash: true });

  // Callback 1..114 -> first Title_Render frame (MainFrame == 1).
  for (let i = 0; i < 114; i += 1) {
    gameFrameCount = (gameFrameCount + 1) % 1002;
    title.tick(50);
  }
  assert.equal(title.status().phase, 'title');

  // Enter exit motion (mot 2, cell 0) via two taps.
  title.handlePointer(120, 200);
  title.handlePointer(120, 200);

  // Advance 19 callbacks (callbacks 115..133, MainFrame 2..20) through exit cell 9 overrun.
  for (let i = 0; i < 19; i += 1) {
    gameFrameCount = (gameFrameCount + 1) % 1002;
    title.tick(50);
  }
  assert.equal(title.status().phase, 'title', 'callback 133 still presents final exit frame');
  assert.equal(title.plan().kind, 'rop2-title');
  assert.equal(title.plan().cell, 9);

  // Callback 134: LoadFrame_Process (lw5) installs MenuFrame, and MainFrame_Render
  // runs MenuFrame_Render in THIS same callback — never repeating the title snapshot.
  gameFrameCount = (gameFrameCount + 1) % 1002;
  title.tick(50);
  assert.equal(title.status().phase, 'menu');
  assert.equal(title.status().cursor, 0);
  const plan = title.plan();
  assert.equal(plan.kind, 'rop2-main-menu', 'MenuFrame_Render presents main menu on callback 134');
  const mainRows = plan.draws.filter((d) => d.sprite === 'MAIN');
  assert.equal(mainRows.length, 6);
  assert.equal(mainRows[0].action, 1, 'row 0 starts at selectedStatic action 1');
});

test('S07-V02: skipping title exit stages LoadFrame(5) with MainFrame_NullKey/NullPoint until next Process', () => {
  // Native citations:
  // - Title_KeyPressed @0x385e4 (@0x3860c..0x38618): when _iTitleMot == 2 (exit),
  //   calls SM_ReleaseBgSnd @0x714cc and LoadFrame_setLoadWhat(5) @0x5b598 instead
  //   of opening MenuFrame synchronously.
  // - LoadFrame_SetElementFunc @0x5b53c: installs MainFrame_NullKey and
  //   MainFrame_NullPoint until LoadFrame_Process @0x5b6f8 runs on the next callback.
  const phases = [];
  let gameFrameCount = 0;
  const title = createRoP2TitleAdapter({
    assets: () => ({}),
    session: {
      get gameFrameCount() { return gameFrameCount; },
      mainFrameCount: () => gameFrameCount,
      resetMainFrame: () => { gameFrameCount = 0; },
      titleOnPhase: (p) => phases.push(p),
    },
  });
  title.mount({ splash: true });
  for (let i = 0; i < 114; i += 1) {
    gameFrameCount = (gameFrameCount + 1) % 1002;
    title.tick(50);
  }
  assert.equal(title.status().phase, 'title');

  // 1st OK skips intro -> idle; 2nd OK enters exit; 3rd OK skips exit via LoadFrame(5):
  assert.equal(title.handleKey('OK'), 'title-idle');
  assert.equal(title.handleKey('OK'), 'title-exit');
  // Render one exit frame so paintTitle holds exit cell 0:
  gameFrameCount = (gameFrameCount + 1) % 1002;
  title.tick(50);
  assert.equal(title.plan().kind, 'rop2-title');
  assert.equal(title.plan().mot, 2);

  assert.equal(title.handleKey('OK'), 'title-to-menu');
  assert.equal(title.status().phase, 'title', 'MenuFrame is not installed before LoadFrame_Process(5)');
  assert.equal(title.plan().kind, 'rop2-title', 'rendered snapshot remains title until next callback');
  assert.equal(phases.at(-1), 'title-exit', 'SM_ReleaseBgSnd @0x3860c fires on the shortcut');

  // Any direction or tap during the LoadFrame(5) interval hits MainFrame_NullKey / MainFrame_NullPoint:
  assert.equal(title.handleKey('down'), 'none', 'MainFrame_NullKey ignores Down during LoadFrame(5)');
  assert.equal(title.handleKey('OK'), 'none', 'MainFrame_NullKey ignores OK during LoadFrame(5)');
  assert.equal(title.handlePointer(120, 200), 'swallow', 'MainFrame_NullPoint swallows touch during LoadFrame(5)');
  assert.equal(title.status().phase, 'title');

  // Next admitted callback executes LoadFrame_Process(5) -> MenuFrame_OnMsgOpen(1) and MenuFrame_Render:
  gameFrameCount = (gameFrameCount + 1) % 1002;
  title.tick(50);
  assert.equal(title.status().phase, 'menu');
  assert.equal(title.status().cursor, 0, 'first MenuFrame_Render still has cursor 0');
  assert.equal(title.plan().kind, 'rop2-main-menu');
});

test('S07-04: NewGame/Continue/Restart stage LoadFrame(3) with null input and defer LoadGame + enterScene to next Process', async () => {
  // Native citations:
  // - NewGame_OnMsgOpen @0x74f7c (@0x75030..0x7503c) / Continue_OnMsgOpen @0x74f48 /
  //   Restart_OnMsgOpen @0x74e5c / NewGame_KeyPressed @0x755e4 / ResReQ_KeyPressed @0x75358:
  //   only call LoadFrame_setLoadWhat(3) @0x5b598 (-> LoadFrame_SetElementFunc @0x5b53c,
  //   installing MainFrame_NullKey / MainFrame_NullPoint).
  // - LoadFrame_Process @0x5b6f8 (@0x5b77c..0x5b7f0 -> LoadFrame_Finalize @0x5b628 ->
  //   EventMgr_onMsgMapLoaded @0x3fe50): executes GameData_LoadGame, MenuFrame_ReleaseRes,
  //   GameFrame_PlaytimeStart, map load and first-scene entry on the NEXT timerCB @0x68c60.
  installRoP2MenuFrameRate();
  setRoP2NetworkCadence(false);

  const curAppSrc = fs.readFileSync(new URL('../src/packs/rop2/index.js', __TESTS_URL), 'utf8');
  const sessionDecl = sliceVarDeclarator(curAppSrc, 'rop2Session');
  const startSrc = sliceFunctionBody(curAppSrc, 'startRoP2Run');
  const openingSrc = sliceFunctionBody(curAppSrc, 'beginRoP2Opening');
  const landingSrc = sliceFunctionBody(curAppSrc, 'applyRoP2RunLanding');
  const sliceSrc = sliceFunctionBody(curAppSrc, 'rop2GameSlice');
  const ownerSrc = sliceFunctionBody(curAppSrc, 'rop2FrameOwnerOnce');
  const paintSrc = sliceFunctionBody(curAppSrc, 'rop2PaintFrame');
  const tapSrc = sliceFunctionBody(curAppSrc, 'routeRoP2LogicalTap');

  function makeRunHandoffHarness({ hasSave = false } = {}) {
    let clock = 1000;
    const log = [];
    const dataset = {};
    let latchedTouch = null;
    let titlePaintCalls = 0;
    const session = {
      profile: { options: [1, 1, 1, 3, 1, 1, 0, 0], endings: [0, 0, 0, 0] },
      game: { itemSlots: [], collSwitch: 0, doorSwitchBytes: [], npcBytes: new Array(251).fill(0) },
      gameFrameCount: 10,
      wait: null,
      effects: [],
      funcQueue: [],
      snapshot() { return { wait: this.wait, queue: [], error: null, mapId: this.mapId ?? 0 }; },
      stepMainFrame() { this.gameFrameCount = (this.gameFrameCount + 1) % 1002; return this.gameFrameCount; },
    };

    const scope = {
      get rop2PatchPolicy() { return getActiveRoP2PatchPolicy(); },
      gate: { isCurrent: () => true },
      token: 1,
      INSPECT: false,
      begin: null,
      Date: { now: () => clock },
      Math,
      Number,
      Promise,
      Array,
      String,
      document: { getElementById: () => null },
      window: { close: () => {} },
      setTimeout: () => {},
      location: { pathname: '/', assign: () => {} },
      canvas: { width: 240, height: 400, dataset },
      rop2: {
        pack2: { scenario: { firstSceneId: 0 } },
        session,
        dialogueInputBlocked: () => false,
        isScenePaintPending: () => false,
        enterScene(sceneId) {
          log.push(`enterScene:${sceneId}`);
          session.mapId = sceneId;
          session.wait = 'yield';
        },
      },
      rop2VmFn: (fnName) => session[fnName],
      rop2KeyLatch: {},
      rop2SetTouchPoint: (_l, x, y) => {
        if (latchedTouch) return false;
        latchedTouch = { x, y };
        return true;
      },
      rop2TakeTouchPoint: () => {
        const cur = latchedTouch;
        latchedTouch = null;
        return cur;
      },
      rop2Hud: { eventZones: {} },
      rop2EventTouchFrameHead: () => {},
      rop2PreGameTouchFrameHead: () => {},
      rop2SessionTickedThisSlice: false,
      rop2GameStarted: false,
      rop2StartInFlight: false,
      rop2SoftkeyStarted: false,
      rop2PrevWait: null,
      rop2Menu: { isOpen: () => false },
      rop2Qm: { open: false },
      rop2WorldSaveStep: 0,
      rop2CollSaveStep: 0,
      rop2Mini: null,
      rop2RouteBusy: false,
      rop2OptOverlay: null,
      ROP2_DRAW_BACK,
      rop2DrawBackStep: () => {},
      getRoP2FrameSliceMs,
      installRoP2DefaultFrameRate: () => { log.push('installDefaultRate'); },
      rop2ReleaseRunInterpreter: () => { log.push('releaseInterpreter'); },
      rop2RepaintAfterTap: () => {
        const p = Promise.resolve().then(() => {
          log.push('repaintAfterTap');
          return session.snapshot();
        });
        scope.rop2RepaintChain = p;
        return p;
      },
      rop2PublishWaitState: () => {},
      rop2ResetWorldNav: () => {},
      mountRoP2InspectHarness: () => {},
      reportError: (e) => { throw e; },
      importRoP2RunRecord: () => { log.push('importRunRecord'); },
      runDigest: () => ({}),
      rop2Status: () => {},
      openRoP2CollectionHub: () => {},
      openRoP2TitleOptions: async () => {},
      openRoP2SelectMenuOverSelect: async () => {},
      projectRoP2RunRecord: () => ({}),
      insertCollectionItem: () => {},
      setCollSwitch: (v) => v,
      applyRoP2GameOverLanding: async () => {},
      persistRoP2Profile: () => {},
      paintRoP2Overlays: () => { log.push('paintOverlays'); },
      drainRoP2Audio: () => { log.push('drainAudio'); },
      syncRoP2SurfaceTransitions: () => {},
      rop2FinishWorldDispatchJournal: () => {},
      rop2WorldSaveAdvance: () => {},
      rop2CollectionSaveAdvance: () => {},
      rop2SaveTouchFrameHead: () => {},
      rop2ConsumeMenuHandoff: () => false,
      rop2RepaintChain: Promise.resolve(),
      rop2FrameDue: 1050,
      rop2FrameLastSample: 1000,
      rop2FrameBusy: false,
      rop2Host: null,
      rop2CollectionHub: { status: () => ({ mounted: false }), tick: () => {}, paint: () => {} },
    };

    const api = new Function(
      'scope',
      `with (scope) {
        ${startSrc}
        ${openingSrc}
        ${landingSrc}
        ${paintSrc}
        ${sliceSrc}
        ${ownerSrc}
        ${tapSrc}
        ${sessionDecl}
        return { rop2Session, rop2FrameOwnerOnce, rop2PaintFrame, routeRoP2LogicalTap };
      }`,
    )(scope);

    let baseTitle = null;
    const saves = {
      hasRunSave: () => hasSave,
      peekRun: () => (hasSave ? { mapId: 3, miniMapIdx: 0, mapTitleIdx: 0, teamIdx: 0, playTimeMs: 1000 } : null),
      loadForMainMenu: () => { log.push('loadForMainMenu'); },
      removeRunRecord: () => { log.push('removeRunRecord'); },
      beginNewGame: () => { log.push('beginNewGame'); },
      loadRun: ({ full }) => {
        log.push(`loadRun:${full}`);
        const decoded = { run: { mapId: 3 } };
        api.rop2Session.installRunSave(decoded, { full });
        return decoded;
      },
      loadItemRecord: () => true,
      saveItemRecord: () => true,
      saveRun: () => true,
      flushCollectionSave: () => true,
    };
    scope.rop2Host = {
      saves,
      audio: { handle: () => [], noteGesture: () => {} },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
      select: { tick: () => {}, paint: () => {} },
      acquisition: { tick: () => {}, paint: () => {} },
      get title() { return baseTitle; },
    };
    const rawTitle = createRoP2TitleAdapter({
      publish: (k, v) => { dataset[k] = String(v); },
      assets: () => ({}),
      session: api.rop2Session,
    });
    baseTitle = {
      ...rawTitle,
      paint: (opts) => {
        titlePaintCalls += 1;
        return rawTitle.paint(opts);
      },
    };
    baseTitle.mount();
    baseTitle.handleKey('OK'); // intro -> idle
    baseTitle.handleKey('OK'); // idle -> exit
    baseTitle.handleKey('OK'); // exit -> LoadFrame(5)
    baseTitle.tick(50);        // MenuFrame
    baseTitle.handleKey('OK'); // StartMenu
    assert.equal(baseTitle.status().phase, 'start');

    return {
      scope,
      log,
      dataset,
      title: baseTitle,
      getLatchedTouch: () => latchedTouch,
      resetTitlePaintCalls: () => { titlePaintCalls = 0; },
      getTitlePaintCalls: () => titlePaintCalls,
      stepFrameAt: async (t) => {
        clock = t;
        return api.rop2FrameOwnerOnce(t);
      },
      paintFrame: () => api.rop2PaintFrame({ scheduled: false }),
      tap: (x, y) => api.routeRoP2LogicalTap(x, y),
    };
  }

  // 1. Fresh no-save New Game activation:
  const hNew = makeRunHandoffHarness({ hasSave: false });
  hNew.log.length = 0;
  hNew.resetTitlePaintCalls();
  assert.equal(hNew.title.handleKey('OK'), 'activate:new-game');
  await Promise.resolve();

  // Before next admitted timerCB: LoadFrame(3) is staged; zero LoadGame / enterScene / repaint!
  assert.deepEqual(hNew.log, [], 'no LoadGame, enterScene or repaint runs inside the input handler');
  assert.equal(hNew.scope.rop2GameStarted, false, 'run has not started before LoadFrame_Process(3)');
  assert.deepEqual(hNew.scope.rop2Host.pendingLoadWhat3, { mode: 'new' });
  assert.equal(hNew.dataset.rop2MenuLoadWhat, undefined, 'lw3 staging does not pollute rop2MenuLoadWhat');

  // LoadFrame_Render with _isFillBlack == 0 leaves the current presentation untouched,
  // and MainFrame_NullPoint drops touches during the loader interval:
  hNew.paintFrame();
  assert.equal(hNew.getTitlePaintCalls(), 0, 'LoadFrame_Render leaves existing presentation intact');
  await hNew.tap(120, 200);
  assert.equal(hNew.dataset.rop2SoftkeyTap, '120,200:consume-no-owner', 'MainFrame_NullPoint consumes tap');
  assert.equal(hNew.getLatchedTouch(), null, 'tap is not stored in touch latch during LoadFrame(3)');

  // Next admitted timerCB executes LoadFrame_Process(3) -> beginNewGame + enterScene(0) + paint:
  const frameBefore = hNew.scope.rop2.session.gameFrameCount;
  assert.equal(await hNew.stepFrameAt(1050), true);
  assert.equal(hNew.scope.rop2.session.gameFrameCount, frameBefore + 1, 'LoadFrame_Process counted 1 MainFrame');
  assert.equal(hNew.scope.rop2GameStarted, true);
  assert.ok(hNew.log.includes('beginNewGame'), 'GameData_LoadGame(1) ran in LoadFrame_Process');
  assert.ok(hNew.log.includes('enterScene:0'), 'first map entered in LoadFrame_Process');
  assert.ok(hNew.log.includes('repaintAfterTap'), 'destination scene painted on that callback');

  // 2. Continue over an existing save:
  const hCont = makeRunHandoffHarness({ hasSave: true });
  // hasSave === true seeds StartMenu cursor on row 1 (불러오기):
  assert.equal(hCont.title.status().startSel, 1);
  assert.equal(hCont.title.handleKey('OK'), 'confirm:continue');
  hCont.log.length = 0;
  assert.equal(hCont.title.handleKey('OK'), 'confirm-yes');
  await Promise.resolve();
  assert.deepEqual(hCont.log, [], 'Continue confirm YES only stages LoadFrame(3)');
  assert.equal(hCont.scope.rop2GameStarted, false);

  assert.equal(await hCont.stepFrameAt(1050), true);
  assert.equal(hCont.scope.rop2GameStarted, true);
  assert.ok(hCont.log.includes('loadRun:true'), 'Continue LoadGame ran on next timerCB');
  assert.ok(hCont.log.includes('enterScene:3'), 'saved map 3 entered on next timerCB');
});

test('S07-05: opening EventMgr inherits 50ms menu clock until GameFrame_SetElementFunc installs default speed', async () => {
  // Native citations:
  // - LoadFrame_Process @0x5b6f8 (lw3 @0x5b77c..0x5b7f0): runs TimerInit, LoadGame,
  //   ReleaseRes, PlaytimeStart and loadMapRes without calling any live MyTimer setter.
  // - MyTimer_changeDefaultFps @0x68b0c: stores selected default FPS at _mTimer+0x10
  //   without modifying live period at _mTimer+8.
  // - EventMgr_OnMsgEvent @0x39b9c: installs event callbacks without touching MyTimer,
  //   inheriting the 50 ms menu period through the map-0 opening event.
  // - EventMgr_onMsgMapLoaded @0x3fe50 (@0x3fe58..0x3fe68 -> GameFrame_SetElementFunc
  //   @0x432f4 -> MyTimer_setFrameRateDefault @0x43304 / @0x68b2c): installs the
  //   saved default speed only when no entry event owns the loaded room (or later
  //   when EventMgr_tickEvent exits to GameFrame_SetElementFunc).
  const curAppSrc = fs.readFileSync(new URL('../src/packs/rop2/index.js', __TESTS_URL), 'utf8');
  const startSrc = sliceFunctionBody(curAppSrc, 'startRoP2Run');
  const openingSrc = sliceFunctionBody(curAppSrc, 'beginRoP2Opening');
  const landingSrc = sliceFunctionBody(curAppSrc, 'applyRoP2RunLanding');
  const sliceSrc = sliceFunctionBody(curAppSrc, 'rop2GameSlice');

  function makeCadenceRunHarness({ continueEntryWait = null } = {}) {
    installRoP2MenuFrameRate(); // live = 50 ms
    setRoP2NetworkCadence(false);
    stageRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 7, periodMs: 142 }); // default = 142 ms
    assert.equal(getRoP2FrameSliceMs(), 50);

    const dataset = {};
    const session = {
      profile: { options: [1, 1, 1, 0, 1, 1, 0, 0], endings: [0, 0, 0, 0] },
      game: { itemSlots: [], collSwitch: 0 },
      gameFrameCount: 5,
      wait: null,
      effects: [],
      funcQueue: [],
      snapshot() { return { wait: this.wait, queue: [], error: null, mapId: this.mapId ?? 0 }; },
      stepMainFrame() { this.gameFrameCount = (this.gameFrameCount + 1) % 1002; return this.gameFrameCount; },
      tick() {
        this.gameFrameCount = (this.gameFrameCount + 1) % 1002;
        if (this.nextTickExitsEvent) this.wait = null;
      },
      accruePlayTime() {},
      accrueChapterTime() {},
    };
    const scope = {
      get rop2PatchPolicy() { return getActiveRoP2PatchPolicy(); },
      gate: { isCurrent: () => true },
      token: 1,
      INSPECT: false,
      begin: null,
      Date: { now: () => 1000 },
      Math,
      Number,
      Promise,
      Array,
      String,
      canvas: { dataset },
      rop2: {
        pack2: { scenario: { firstSceneId: 0 } },
        session,
        dialogueInputBlocked: () => false,
        isScenePaintPending: () => false,
        enterScene(sceneId) {
          session.mapId = sceneId;
          session.wait = sceneId === 0 ? 'yield' : continueEntryWait;
        },
        tickGameFrameSitu: () => false,
        advanceRoomTick: () => false,
        noteDialogueArt: () => {},
      },
      rop2VmFn: (fnName) => session[fnName],
      rop2KeyLatch: { code: 0 },
      rop2EventTouchFrameHead: () => {},
      rop2PreGameTouchFrameHead: () => {},
      rop2SessionTickedThisSlice: false,
      rop2FirstDrawPending: false,
      rop2ScenePaintInFlight: false,
      rop2GameStarted: false,
      rop2StartInFlight: false,
      rop2SoftkeyStarted: false,
      rop2PrevWait: null,
      rop2WorldNav: null,
      rop2WorldNavStale: () => false,
      rop2GameFrameKeyProcFrame: () => {},
      rop2ReplayLatchedWorldOk: () => {},
      rop2WorldOkDue: false,
      rop2RunWorldOkDone: () => {},
      rop2PollRoomTimerAfterInput: () => false,
      rop2Menu: { isOpen: () => false },
      rop2Qm: { open: false },
      rop2WorldSaveStep: 0,
      rop2CollSaveStep: 0,
      rop2Mini: null,
      rop2RouteBusy: false,
      rop2OptOverlay: null,
      ROP2_DRAW_BACK,
      rop2DrawBackStep: () => {},
      getRoP2FrameSliceMs,
      installRoP2DefaultFrameRate,
      rop2ReleaseRunInterpreter: () => {},
      rop2RepaintAfterTap: () => Promise.resolve(session.snapshot()),
      rop2PublishWaitState: () => {},
      rop2ResetWorldNav: () => {},
      mountRoP2InspectHarness: () => {},
      reportError: (e) => { throw e; },
      importRoP2RunRecord: () => {},
      runDigest: () => ({}),
      rop2Status: () => {},
      drainRoP2Audio: () => {},
      syncRoP2SurfaceTransitions: () => {},
      rop2FinishWorldDispatchJournal: () => {},
      rop2WorldSaveAdvance: () => {},
      rop2CollectionSaveAdvance: () => {},
      rop2SaveTouchFrameHead: () => {},
      rop2ConsumeMenuHandoff: () => false,
      rop2CollectionHub: { tick: () => {} },
      rop2Host: null,
    };

    const api = new Function(
      'scope',
      `with (scope) {
        ${startSrc}
        ${openingSrc}
        ${landingSrc}
        ${sliceSrc}
        return { startRoP2Run, rop2GameSlice, applyRoP2RunLanding };
      }`,
    )(scope);

    let landingPromise = Promise.resolve();
    scope.rop2Host = {
      saves: {
        beginNewGame: () => {},
        loadForMainMenu: () => {},
        loadRun: ({ full }) => {
          const decoded = { run: { mapId: 5 } };
          landingPromise = api.applyRoP2RunLanding(decoded, { full });
          return decoded;
        },
      },
      audio: { handle: () => [] },
      title: { unmount: () => {}, mount: () => {}, tick: () => {} },
      select: { tick: () => {} },
      acquisition: { tick: () => {} },
      gameover: { stepFrame: () => {} },
      credits: { stepFrame: () => {} },
    };

    return {
      session,
      startRun: async (mode) => {
        await api.startRoP2Run(mode);
        await landingPromise;
      },
      slice: () => api.rop2GameSlice(getRoP2FrameSliceMs()),
    };
  }

  try {
    // 1. New Game into scene 0 (EventMgr-owned opening, wait === 'yield'):
    const hOpen = makeCadenceRunHarness();
    await hOpen.startRun('new');
    assert.equal(hOpen.session.wait, 'yield');
    assert.equal(
      getRoP2FrameSliceMs(),
      50,
      'EventMgr_OnMsgEvent @0x39b9c keeps inherited 50 ms menu period during opening event',
    );

    // Tick 1 while EventMgr still owns the opening: stays at 50 ms.
    hOpen.slice();
    assert.equal(getRoP2FrameSliceMs(), 50);

    // Tick 2 exits EventMgr -> GameFrame_SetElementFunc @0x43304 installs 142 ms default:
    hOpen.session.nextTickExitsEvent = true;
    hOpen.slice();
    assert.equal(hOpen.session.wait, null);
    assert.equal(
      getRoP2FrameSliceMs(),
      142,
      'GameFrame_SetElementFunc @0x43304 -> MyTimer_setFrameRateDefault @0x68b2c installs 142 ms on idle handoff',
    );

    // 2. Continue into an EventMgr-owned room (entry event wait === 'dialogue') keeps 50 ms:
    const hContEvent = makeCadenceRunHarness({ continueEntryWait: 'dialogue' });
    await hContEvent.startRun('continue');
    assert.equal(getRoP2FrameSliceMs(), 50, 'Continue with entry event also keeps inherited 50 ms clock');

    // 3. Continue into an idle room (no entry event, wait === null) immediately installs 142 ms:
    const hContIdle = makeCadenceRunHarness({ continueEntryWait: null });
    await hContIdle.startRun('continue');
    assert.equal(
      getRoP2FrameSliceMs(),
      142,
      'EventMgr_onMsgMapLoaded @0x3fe58..0x3fe68 installs 142 ms when no entry event takes ownership',
    );
  } finally {
    setRoP2DefaultFrameSliceMs(50);
    installRoP2DefaultFrameRate();
    setRoP2NetworkCadence(false);
  }
});

// ---------------------------------------------------------------------------
// S07-06: GameMenu_drawBack @0x47fd4 reads global MainFrame[0] (@0x2e61c) for
// both even-frame _iLineFrm advance (@0x4801c..0x48028 -> @0x48384..0x483a8)
// and modulo-3 scanline flicker (@0x48104..0x48144). Opening title Options on
// MainFrame 6 must use global frame 6, never a private 1-based counter.
// ---------------------------------------------------------------------------
test('S07-06: title Options backdrop steps and paints with global MainFrame parity and modulo-3 phase', () => {
  const sliceSrc = sliceFunctionBody(appSrc, 'rop2GameSlice');
  const paintSrc = sliceFunctionBody(appSrc, 'paintRoP2TitleOptions');

  const savedBack = { ...ROP2_DRAW_BACK };
  Object.assign(ROP2_DRAW_BACK, { sweepY: 400, lineFrm: 0, frame: 0 });

  const bankCMENU = Array.from({ length: 25 }, (_, i) => (
    i === 23 || i === 24 ? { width: 5, height: 7 } : { width: 1, height: 1 }
  ));
  const dataset = {};
  const session = {
    gameFrameCount: 5, // 5 prior title/main-menu frames did not call GameMenu_drawBack
    stepMainFrame() { this.gameFrameCount += 1; },
    snapshot() { return { wait: null, queue: [], mapId: 0, effects: [] }; },
    getRoP2Options() { return null; },
  };
  const noopCtx = {
    globalAlpha: 1,
    fillStyle: '#000',
    save() {},
    restore() {},
    fillRect() {},
    clearRect() {},
    drawImage() {},
  };

  const scope = {
    Math,
    Number,
    JSON,
    Array,
    String,
    Date: { now: () => 1000 },
    canvas: { dataset, width: 240, height: 400 },
    renderer: { ctx: noopCtx },
    rop2: {
      content: { textBanks: { 't/T_SYS': { entries: Array.from({ length: 20 }, (_, i) => `sys-${i}`) } } },
      session,
      dialogueInputBlocked: () => false,
    },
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
    rop2OptOverlay: {
      sel: 0,
      renderedSel: 0,
      state: synchOptions(createRoP2Options(null)),
      netmanage: null,
    },
    ROP2_DRAW_BACK,
    rop2DrawBackStep,
    getRoP2FrameSliceMs: () => 50,
    rop2Host: {
      title: { tick: () => {}, paintMenuFrameBack: () => true },
      select: { tick: () => {} },
      acquisition: { tick: () => {} },
      gameover: { stepFrame: () => {} },
      credits: { stepFrame: () => {} },
      audio: { handle: () => [] },
    },
    rop2CollectionHub: { tick: () => {} },
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => false,
    describeRoP2OptMenuDraw,
    describeRoP2NetManageDraw,
    validateRoP2SecondaryAssets,
    rop2SecondaryDims: () => ({ banks: { CMENU: bankCMENU } }),
    rop2MenuArt: { banks: { CMENU: bankCMENU }, sprites: { M_SUB: null, CONN: null }, spriteImages: { M_SUB: [], CONN: [] }, font: null },
    paintRoP2HostBackdrop,
    paintRoP2HostSubTitle,
    paintRoP2HostCancel,
    paintRoP2SecondaryPlan: () => ({ kind: 'rop2-optmenu' }),
    paintRoP2TitlePlan: () => ({}),
    describeRoP2SmsConnectingDraw: () => ({}),
    rop2HostArt: {},
    netManageBodyPen: () => '#ffffff',
    ROP2_OPTMENU,
    ROP2_SUBTITLE_PHASE: { cell: 0 },
  };

  try {
    const api = new Function(
      'scope',
      `with (scope) {
        ${sliceSrc}
        ${paintSrc}
        return { rop2GameSlice, paintRoP2TitleOptions };
      }`,
    )(scope);

    // Admitted callback 6 runs MainFrame_Process (5 -> 6), steps OptMenu backdrop, and paints:
    api.rop2GameSlice(50);
    assert.equal(session.gameFrameCount, 6);
    api.paintRoP2TitleOptions({ scheduled: true });

    const painted = JSON.parse(dataset.rop2OptOverlayPaint);
    assert.equal(
      painted.backdrop.lineFrm,
      1,
      'GameMenu_drawBack @0x4801c..0x48028 -> @0x48384..0x483a8 increments _iLineFrm on even MainFrame 6',
    );
    assert.equal(painted.backdrop.sweepY, 399);
    assert.equal(
      painted.backdrop.audit.scanlines2.offset,
      0,
      'GameMenu_drawBack @0x48104..0x48144 uses MainFrame 6 % 3 === 0 -> scanline offset 0',
    );
    assert.deepEqual(
      painted.backdrop.audit.wave.ys,
      [131, 285, 287],
      'GameMenu_drawBack @0x48210..0x48374 paints wave lines at CY + _iWaveLineYn[1] = [131, 285, 287]',
    );
  } finally {
    Object.assign(ROP2_DRAW_BACK, savedBack);
  }
});

// ---------------------------------------------------------------------------
// S07-10: Network_Connect @0x69fcc selects 200ms (@0x6a000 MyTimer_setFrameRateNet)
// and queues requestMTX (@0x1b8680). NativeBridge_frame (@0x1a8870 -> @0x1aa910)
// runs timerLoop (@0x1aa978) and then dispatches pending MTX_Result_CB(0)
// (@0x1aa988..0x1aaa40 -> @0x696f8 -> NetMenu_buySuc @0x6ab28 -> Network_Close
// @0x693a4 -> MyTimer_setFrameRateMenu @0x693dc, 50ms) in the same host frame,
// preserving any already-armed timer deadline instead of counting two 50ms ticks.
// ---------------------------------------------------------------------------
test('S07-10: cash purchase selects 200ms and completes in the first host-frame bridge tail while preserving armed deadline', async () => {
  const sliceSrc = sliceFunctionBody(appSrc, 'rop2GameSlice');
  const ownerSrc = sliceFunctionBody(appSrc, 'rop2FrameOwnerOnce');
  const applyNetSrc = sliceFunctionBody(appSrc, 'rop2ApplyNetworkCadence');

  function makeCashBridgeHarness() {
    setRoP2NetworkCadence(false);
    installRoP2MenuFrameRate();

    let clock = 1000;
    const bag = new Set();
    const paintedPlans = [];
    const session = {
      gameFrameCount: 0,
      stepMainFrame() { this.gameFrameCount += 1; },
      snapshot() { return { wait: null, queue: [], mapId: 0, effects: [] }; },
      titleItemOwned(id) { return bag.has(id); },
      titlePurchaseItem(item) { bag.add(item === 1 ? 131 : 130); },
      titleLoadItemData() {},
      titleOnPhase() {},
    };
    const scope = {
      get rop2PatchPolicy() { return getActiveRoP2PatchPolicy(); },
      gate: { isCurrent: () => true },
      token: 1,
      Date: { now: () => clock },
      Math,
      Number,
      Promise,
      Array,
      String,
      canvas: { dataset: {} },
      rop2: {
        session,
        dialogueInputBlocked: () => false,
      },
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
      rop2PaintFrame: () => {
        const title = scope.rop2Host.title;
        // Mirror title.paint() plan consumption (stagedPlan ?? currentPlan):
        paintedPlans.push(title.plan().kind);
      },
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

    const noopCtx = {
      globalAlpha: 1,
      fillStyle: '#000',
      save() {},
      restore() {},
      fillRect() {},
      clearRect() {},
      drawImage() {},
      fillText() {},
    };
    const title = createRoP2TitleAdapter({
      ctx: noopCtx,
      assets: () => null, // paint() still consumes stagedPlan before checking assets!
      session,
      now: () => clock,
      networkCadence: (on) => api.rop2ApplyNetworkCadence(on),
    });
    // Record exact plan consumed by paint() (stagedPlan ?? currentPlan):
    scope.rop2PaintFrame = () => {
      const origAssets = title.paint;
      void origAssets;
      // Read staged-or-current via paint() with a minimal stub or inspect before/after:
      paintedPlans.push(title.status().cash.screen);
    };
    scope.rop2Host = {
      title,
      select: { tick: () => {} },
      acquisition: { tick: () => {} },
      gameover: { stepFrame: () => {} },
      credits: { stepFrame: () => {} },
      audio: { handle: () => [] },
    };

    title.mount();
    // Skip boot splash -> title -> menu -> open row 4 (cash shop):
    while (title.status().phase !== 'title') title.tick(50);
    while (title.status().phase !== 'menu') {
      title.handleKey('OK');
      title.tick(50);
    }
    while (title.status().cursor !== 4) title.handleKey('down');
    assert.equal(title.handleKey('OK'), 'activate-cash-shop');

    return {
      title,
      bag,
      paintedPlans,
      get due() { return scope.rop2FrameDue; },
      set due(v) { scope.rop2FrameDue = v; },
      hostFrame: async (t) => {
        clock = t;
        return api.rop2FrameOwnerOnce(t);
      },
    };
  }

  try {
    // 1. Keyboard Yes between frames (t=1016 while due=1050):
    // Network_Connect sets 200ms; non-eligible host frame at t=1016 still runs
    // MTX_Result_CB(0) in its tail, restoring 50ms while preserving due=1050.
    const hKeyEarly = makeCashBridgeHarness();
    hKeyEarly.due = 1050;
    hKeyEarly.title.handleKey('OK'); // detail
    hKeyEarly.title.handleKey('OK'); // confirmA
    hKeyEarly.title.handleKey('OK'); // confirmB (No)
    hKeyEarly.title.handleKey('left'); // Yes
    assert.equal(hKeyEarly.title.handleKey('OK'), 'cash-attempt');
    assert.equal(
      getRoP2FrameSliceMs(),
      200,
      'Network_Connect @0x6a000 selects MyTimer_setFrameRateNet (200 ms) on cash request',
    );
    assert.equal(hKeyEarly.title.status().cash.screen, 'pending');

    const admittedEarly = await hKeyEarly.hostFrame(1016);
    assert.equal(admittedEarly, false, 'timerLoop @0x80a48 does not admit at 1016 against deadline 1050');
    assert.equal(
      hKeyEarly.title.status().cash.screen,
      'success',
      'NativeBridge_frame @0x1aa988..0x1aaa40 delivers MTX_Result_CB(0) even when no timer was eligible',
    );
    assert.equal(hKeyEarly.bag.has(130), true);
    assert.equal(getRoP2FrameSliceMs(), 50, 'Network_Close @0x693dc restores 50 ms menu rate');
    assert.equal(hKeyEarly.due, 1050, 'already-armed 1050 ms deadline is preserved');

    // 2. Keyboard Yes right before an eligible timer frame (t=1050, due=1050):
    // Timer frame renders state-2 pending once, arms +200ms (1250), and in the
    // same host-frame tail MTX_Result_CB(0) completes purchase & restores 50ms
    // while keeping the armed 1250 deadline.
    const hKeyDue = makeCashBridgeHarness();
    hKeyDue.due = 1050;
    hKeyDue.title.handleKey('OK');
    hKeyDue.title.handleKey('OK');
    hKeyDue.title.handleKey('OK');
    hKeyDue.title.handleKey('left');
    assert.equal(hKeyDue.title.handleKey('OK'), 'cash-attempt');
    assert.equal(getRoP2FrameSliceMs(), 200);

    const admittedDue = await hKeyDue.hostFrame(1050);
    assert.equal(admittedDue, true);
    assert.deepEqual(hKeyDue.paintedPlans, ['pending'], 'scheduled Render before bridge tail saw state-2 pending');
    assert.equal(hKeyDue.title.status().cash.screen, 'success', 'bridge tail completed purchase in the same host frame');
    assert.equal(getRoP2FrameSliceMs(), 50, 'live period restored to 50 ms');
    assert.equal(hKeyDue.due, 1250, 'setTimerAfterPaint armed +200 ms before MTX_Result_CB restored 50 ms');

    // 3. Touch Yes at Render tail (t=1050, due=1050):
    // NetMenu_Render draws confirmB, dispatches touch -> Network_Connect (200ms),
    // setTimerAfterPaint arms +200ms (1250), and bridge tail completes purchase
    // in that SAME host frame before any connecting Render ever runs!
    const hTouch = makeCashBridgeHarness();
    hTouch.due = 1050;
    hTouch.title.handleKey('OK'); // detail
    hTouch.title.handleKey('OK'); // confirmA
    hTouch.title.handleKey('OK'); // confirmB (No)
    hTouch.title.handleKey('left'); // select Yes
    const yes = {
      x: ROP2_CASH_OFFLINE.zones.yes.x + 16,
      y: ROP2_CASH_OFFLINE.zones.yes.y + 8,
    };
    assert.equal(hTouch.title.handlePointer(yes.x, yes.y), 'latched');
    assert.equal(hTouch.title.status().cash.screen, 'confirmB');

    const admittedTouch = await hTouch.hostFrame(1050);
    assert.equal(admittedTouch, true);
    assert.equal(
      hTouch.title.status().cash.screen,
      'success',
      'touch request at NetMenu_Render tail completes in that same host-frame bridge tail',
    );
    assert.equal(hTouch.bag.has(130), true);
    assert.equal(getRoP2FrameSliceMs(), 50);
    assert.equal(hTouch.due, 1250, 'touch-triggered 200 ms period armed 1250 before bridge tail restored 50 ms');
  } finally {
    setRoP2NetworkCadence(false);
    installRoP2MenuFrameRate();
  }
});

// ---------------------------------------------------------------------------
// S07-11: MenuFrame_OnMsgOpen @0x63bb0 (@0x63bb8..0x63bd0) only loads BGM 0
// and clears the MainFrame+0x58 playback latch; MenuFrame_Render @0x63e24
// (@0x63e2c..0x63e40 -> @0x63fac..0x63fbc) calls SM_PlayBg(1) and sets +0x58=1
// on the next scheduled Render. Submenu dismissal (HelpMenu_KeyPressed @0x464d8
// ..@0x464f4, StartMenu, NetMenu, QuitApp) must stay silent until that Render.
// ---------------------------------------------------------------------------
test('S07-11: submenu dismissal loads BGM 0 silently in MenuFrame_OnMsgOpen and starts playback on MenuFrame_Render', () => {
  const curAppSrc = fs.readFileSync(new URL('../src/packs/rop2/index.js', __TESTS_URL), 'utf8');
  const sessionDecl = sliceVarDeclarator(curAppSrc, 'rop2Session');

  const dataset = {};
  const audioOps = [];
  const audio = createRoP2AudioAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    createPlayer: (src) => ({
      src,
      loop: false,
      volume: 1,
      play() {
        audioOps.push({ op: 'play', src, loop: this.loop });
        return Promise.resolve();
      },
      pause() {
        audioOps.push({ op: 'pause', src });
      },
    }),
  });
  audio.mount();
  audio.noteGesture();

  const scope = {
    canvas: { dataset },
    window: { close: () => {} },
    setTimeout: () => {},
    location: { pathname: '/', assign: () => {} },
    rop2KeyLatch: { code: 0 },
    rop2TakeTouchPoint: () => null,
    rop2: { session: { gameFrameCount: 0, wait: null, mapId: 0 } },
    rop2Host: {
      audio,
      saves: {
        hasRunSave: () => false,
        peekRun: () => null,
        reloadTitleRun: () => {},
        loadItemRecord: () => false,
        saveItemRecord: () => false,
      },
      title: { unmount: () => {} },
    },
    rop2StartInFlight: false,
    rop2GameStarted: false,
    openRoP2CollectionHub: () => {},
    openRoP2TitleOptions: async () => {},
    startRoP2Run: async () => {},
    projectRoP2RunRecord: () => ({}),
    insertCollectionItem: () => {},
    setCollSwitch: (v) => v,
  };

  const rop2Session = new Function(
    'scope',
    `with (scope) {\n${sessionDecl}\nreturn rop2Session;\n}`,
  )(scope);

  const title = createRoP2TitleAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    assets: () => ({}),
    session: rop2Session,
  });
  scope.rop2Host.title = title;

  // Boot through title -> LoadFrame(5) -> MenuFrame_Render:
  title.mount();
  while (title.status().phase !== 'title') title.tick(50);
  while (title.status().phase !== 'menu') {
    title.handleKey('OK');
    title.tick(50);
  }
  assert.equal(title.status().phase, 'menu');
  assert.equal(audio.status().policy.playingBgmIdx, 0, 'initial MenuFrame_Render plays BGM 0');

  // Exercise submenu entry + between-frame CLR/No dismissal for Help, Start, Net, and Quit:
  const cases = [
    { row: 2, enterPhase: 'help', dismissKey: 'CLR', label: 'HelpMenu CLR (@0x464d8..0x464f4)' },
    { row: 0, enterPhase: 'start', dismissKey: 'CLR', label: 'StartMenu CLR' },
    { row: 3, enterPhase: 'net', dismissKey: 'OK', label: 'NetMenu consent No' },
    { row: 5, enterPhase: 'quit', dismissKey: 'OK', label: 'QuitApp No' },
  ];

  for (const c of cases) {
    while (title.status().cursor !== c.row) title.handleKey('down');
    title.handleKey('OK');
    assert.equal(title.status().phase, c.enterPhase, `${c.label}: entered ${c.enterPhase}`);
    assert.equal(audio.status().policy.playingBgmIdx, null, `${c.label}: submenu freed BGM`);

    audioOps.length = 0;
    title.handleKey(c.dismissKey);
    assert.equal(title.status().phase, 'menu', `${c.label}: returned to MenuFrame`);
    assert.equal(
      audioOps.filter((e) => e.op === 'play').length,
      0,
      `${c.label}: MenuFrame_OnMsgOpen @0x63bb8..0x63bd0 emits zero plays before MenuFrame_Render`,
    );
    assert.equal(audio.status().policy.bgmClipLoaded, true, `${c.label}: clip 0 loaded on OnMsgOpen`);
    assert.equal(audio.status().policy.playingBgmIdx, null, `${c.label}: latch +0x58 keeps playback off until Render`);

    // Unscheduled host paint() must NOT trigger the scheduled Render audio latch:
    title.paint();
    assert.equal(audioOps.filter((e) => e.op === 'play').length, 0, `${c.label}: unscheduled paint stays silent`);

    // Next scheduled timer callback runs MenuFrame_Render @0x63fac..0x63fbc -> SM_PlayBg(1):
    title.tick(50);
    const plays = audioOps.filter((e) => e.op === 'play');
    assert.equal(plays.length, 1, `${c.label}: scheduled MenuFrame_Render plays BGM 0 once`);
    assert.equal(plays[0].loop, true, `${c.label}: BGM 0 loops`);
    assert.equal(audio.status().policy.playingBgmIdx, 0);

    // Subsequent MenuFrame_Render callbacks keep MainFrame+0x58 == 1 without re-playing:
    audioOps.length = 0;
    title.tick(50);
    assert.equal(audioOps.filter((e) => e.op === 'play').length, 0, `${c.label}: subsequent Render does not replay`);
  }
});

// ---------------------------------------------------------------------------
// S07-11 (visibility resume): MainFrame_HideNotify @0x5c0a8 tails to Stop @0x714f0
// (StopBgmSound @0x71484: MC_mdaStop @0x7a4c4, timeBgmInit @0x7123c _bBgmPlaying=0,
// _currentBgmClipIdx=0xff, clip stays loaded). On show, MainFrame_ShowNotify
// @0x5c048 runs the element callback (Title_ShowNotify @0x3808c clears MainFrame+0x58;
// MenuFrame_SetElementFunc @0x633c4 installs MainFrame_Null @0x5b884), MyTimer_setTimer
// @0x68c04 and ResumeSound @0x71268 — zero BGM plays inside ShowNotify. Replay occurs
// on the next scheduled frame (Title_Render @0x387dc for Title; CheckPlayBGM @0x68cb4
// -> CheckAndPlayBGM @0x7189c for MenuFrame).
// ---------------------------------------------------------------------------
test('S07-11: host visibility resume on Title and MenuFrame emits 0 plays at show and 1 fresh play on first scheduled frame', async () => {
  const curAppSrc = fs.readFileSync(new URL('../src/packs/rop2/index.js', __TESTS_URL), 'utf8');
  const sessionDecl = sliceVarDeclarator(curAppSrc, 'rop2Session');
  const ownerFnSrc = sliceFunctionBody(curAppSrc, 'rop2InstalledElementOwner');
  const hideSrc = sliceFunctionBody(curAppSrc, 'rop2OnAppHide');
  const showSrc = sliceFunctionBody(curAppSrc, 'rop2OnAppShow');
  const paintSrc = sliceFunctionBody(curAppSrc, 'rop2PaintFrame');
  const sliceSrc = sliceFunctionBody(curAppSrc, 'rop2GameSlice');
  const frameOwnerSrc = sliceFunctionBody(curAppSrc, 'rop2FrameOwnerOnce');

  function makePreGameVisibilityHarness() {
    let clock = 1000;
    const dataset = {};
    const players = [];
    const session = {
      gameFrameCount: 0,
      wait: null,
      mapId: 0,
      snapshot() { return { wait: null, queue: [], error: null, mapId: 0 }; },
      stepMainFrame() { this.gameFrameCount = (this.gameFrameCount + 1) % 1002; return this.gameFrameCount; },
    };

    const scope = {
      get rop2PatchPolicy() { return getActiveRoP2PatchPolicy(); },
      gate: { isCurrent: () => true },
      token: 1,
      Date: { now: () => clock },
      Math,
      Number,
      Promise,
      Array,
      String,
      canvas: { width: 240, height: 400, dataset },
      window: { close: () => {} },
      setTimeout: () => {},
      location: { pathname: '/', assign: () => {} },
      resolveRoP2InstalledElementOwner,
      ROP2_DRAW_BACK,
      rop2DrawBackStep: () => {},
      getRoP2FrameSliceMs,
      setRoP2FrameSliceMs,
      hostCtx: { gameTickMs: 50 },
      rop2AppHidden: false,
      rop2MiniHiddenAt: null,
      rop2EventHiddenAt: null,
      rop2HostBoundary: { flush: () => {} },
      rop2ApplyNetworkCadence: () => {},
      rop2AccrueInheritedMenuPlaytime: () => {},
      rop2: {
        session,
        dialogueInputBlocked: () => false,
        isScenePaintPending: () => false,
      },
      rop2VmFn: (fnName) => session[fnName],
      rop2KeyLatch: { code: 0 },
      rop2TakeTouchPoint: () => null,
      rop2EventTouchFrameHead: () => {},
      rop2PreGameTouchFrameHead: () => {},
      rop2SessionTickedThisSlice: false,
      rop2GameStarted: false,
      rop2StartInFlight: false,
      rop2PrevWait: null,
      rop2Menu: { isOpen: () => false, networkHide: () => {} },
      rop2Qm: { open: false },
      rop2WorldSaveStep: 0,
      rop2CollSaveStep: 0,
      rop2Mini: null,
      rop2RouteBusy: false,
      rop2OptOverlay: null,
      rop2FrameDue: 1050,
      rop2FrameLastSample: 1000,
      rop2FrameBusy: false,
      rop2RepaintChain: Promise.resolve(),
      rop2Host: null,
      rop2CollectionHub: { status: () => ({ mounted: false }), tick: () => {}, paint: () => {} },
      openRoP2CollectionHub: () => {},
      openRoP2TitleOptions: async () => {},
      startRoP2Run: async () => {},
      projectRoP2RunRecord: () => ({}),
      insertCollectionItem: () => {},
      setCollSwitch: (v) => v,
      drainRoP2Audio: () => {},
      syncRoP2SurfaceTransitions: () => {},
      rop2FinishWorldDispatchJournal: () => {},
      rop2WorldSaveAdvance: () => {},
      rop2CollectionSaveAdvance: () => {},
      rop2SaveTouchFrameHead: () => {},
      rop2ConsumeMenuHandoff: () => false,
      paintRoP2Overlays: () => {},
    };

    const api = new Function(
      'scope',
      `with (scope) {
        ${ownerFnSrc}
        ${hideSrc}
        ${showSrc}
        ${paintSrc}
        ${sliceSrc}
        ${frameOwnerSrc}
        ${sessionDecl}
        return {
          rop2InstalledElementOwner,
          rop2OnAppHide,
          rop2OnAppShow,
          rop2PaintFrame,
          rop2FrameOwnerOnce,
          rop2Session,
        };
      }`,
    )(scope);

    const audio = createRoP2AudioAdapter({
      publish: (k, v) => { dataset[k] = String(v); },
      inGame: () => scope.rop2GameStarted && api.rop2InstalledElementOwner() !== 'OptMenu',
      elementOwner: () => api.rop2InstalledElementOwner(),
      createPlayer: (src) => {
        const el = {
          src,
          loop: false,
          volume: 1,
          currentTime: 0,
          plays: 0,
          pauses: 0,
          onended: null,
          onerror: null,
          play() {
            this.plays += 1;
            return Promise.resolve();
          },
          pause() {
            this.pauses += 1;
          },
        };
        players.push(el);
        return el;
      },
    });
    audio.mount();
    audio.noteGesture();

    const title = createRoP2TitleAdapter({
      publish: (k, v) => { dataset[k] = String(v); },
      assets: () => ({}),
      session: api.rop2Session,
    });

    scope.rop2Host = {
      audio,
      title,
      saves: {
        hasRunSave: () => false,
        peekRun: () => null,
        reloadTitleRun: () => {},
        loadItemRecord: () => false,
        saveItemRecord: () => false,
      },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
      select: { tick: () => {}, paint: () => {} },
      acquisition: { tick: () => {}, paint: () => {} },
    };

    return {
      scope,
      dataset,
      players,
      audio,
      title,
      hideAt(t) {
        clock = t;
        api.rop2OnAppHide();
      },
      showAt(t) {
        clock = t;
        api.rop2OnAppShow();
      },
      paintUnscheduled() {
        api.rop2PaintFrame({ scheduled: false });
      },
      async pumpAt(t) {
        clock = t;
        if (scope.rop2FrameDue === 0) {
          scope.rop2FrameDue = t + getRoP2FrameSliceMs();
          scope.rop2FrameLastSample = t;
        }
        return api.rop2FrameOwnerOnce(t);
      },
    };
  }

  installRoP2MenuFrameRate();
  try {
    // 1. Title screen visibility hide -> show -> scheduled pump:
    const hTitle = makePreGameVisibilityHarness();
    hTitle.title.mount(); // splash: false -> enters 'title' and plays BGM 0
    assert.equal(hTitle.title.status().phase, 'title');
    assert.equal(hTitle.players.length, 1);
    assert.equal(hTitle.players[0].plays, 1);
    hTitle.players[0].currentTime = 14;

    hTitle.hideAt(2000);
    assert.equal(hTitle.dataset.rop2Hidden, '1');
    assert.equal(hTitle.players[0].pauses >= 1, true, 'MainFrame_HideNotify @0x5c0a8 stops title BGM');

    hTitle.showAt(3000);
    assert.equal(hTitle.dataset.rop2Hidden, '0');
    assert.equal(hTitle.players.length, 1, 'Title_ShowNotify @0x3808c creates 0 new players inside rop2OnAppShow');
    assert.equal(hTitle.players[0].plays, 1, 'stopped title player is not replayed inside rop2OnAppShow');

    hTitle.paintUnscheduled();
    assert.equal(await hTitle.pumpAt(3000), false, 'first post-resume rAF re-arms +50ms timer without running frame');
    assert.equal(hTitle.players.length, 1, 'no BGM replay before scheduled frame deadline');

    assert.equal(await hTitle.pumpAt(3050), true, 'scheduled pump 1 admitted at +50ms');
    assert.equal(hTitle.players.length, 2, 'Title_Render @0x387dc fresh-plays BGM 0 once on pump 1');
    assert.equal(hTitle.players[1].plays, 1);
    assert.equal(hTitle.players[1].currentTime, 0);
    assert.equal(hTitle.players[1].loop, true);

    assert.equal(await hTitle.pumpAt(3100), true, 'scheduled pump 2 admitted at +100ms');
    assert.equal(hTitle.players.length, 2, 'pump 2 emits 0 additional plays');
    assert.equal(hTitle.players[1].plays, 1);

    // 2. Main Menu (MenuFrame) visibility hide -> show -> scheduled pump:
    const hMenu = makePreGameVisibilityHarness();
    hMenu.title.mount();
    while (hMenu.title.status().phase !== 'menu') {
      hMenu.title.handleKey('OK');
      await hMenu.pumpAt(1050);
      hMenu.scope.rop2FrameDue = 1050;
    }
    assert.equal(hMenu.title.status().phase, 'menu');
    const menuInitialCount = hMenu.players.length;
    const menuActiveEl = hMenu.players[menuInitialCount - 1];
    assert.equal(menuActiveEl.plays, 1);
    menuActiveEl.currentTime = 29;

    hMenu.hideAt(4000);
    assert.equal(hMenu.dataset.rop2Hidden, '1');
    assert.equal(menuActiveEl.pauses >= 1, true, 'MainFrame_HideNotify @0x5c0a8 stops menu BGM');

    hMenu.showAt(5000);
    assert.equal(hMenu.dataset.rop2Hidden, '0');
    assert.equal(
      hMenu.players.length,
      menuInitialCount,
      'MenuFrame MainFrame_Null @0x5b884 creates 0 new players inside rop2OnAppShow',
    );
    assert.equal(menuActiveEl.plays, 1);

    hMenu.paintUnscheduled();
    assert.equal(await hMenu.pumpAt(5000), false, 'first post-resume rAF re-arms +50ms timer');
    assert.equal(hMenu.players.length, menuInitialCount, 'no BGM replay before scheduled frame deadline');

    assert.equal(await hMenu.pumpAt(5050), true, 'scheduled pump 1 admitted at +50ms');
    assert.equal(
      hMenu.players.length,
      menuInitialCount + 1,
      'CheckPlayBGM @0x68cb4 -> CheckAndPlayBGM @0x7189c fresh-plays BGM 0 once on pump 1',
    );
    const menuReplayedEl = hMenu.players[hMenu.players.length - 1];
    assert.equal(menuReplayedEl.plays, 1);
    assert.equal(menuReplayedEl.currentTime, 0);
    assert.equal(menuReplayedEl.loop, true);

    assert.equal(await hMenu.pumpAt(5100), true, 'scheduled pump 2 admitted at +100ms');
    assert.equal(hMenu.players.length, menuInitialCount + 1, 'pump 2 emits 0 additional plays');
    assert.equal(menuReplayedEl.plays, 1);
  } finally {
    installRoP2MenuFrameRate();
  }
});

// ---------------------------------------------------------------------------
// S07-13 (reproduce-original): CharMenu_OnMsgOpen @0x2fabc (@0x2faf4/@0x2fb08)
// installs ungated MainFrame_ShowNotifySM @0x5c014 -> SM_PlayBg(1) @0x71618.
// On the pre-game character roster (Start -> Collection -> Characters, even
// when empty), hiding and resuming arms the released title BGM 0 via PlayBgmSound
// @0x715d0..0x715f4; CheckAndPlayBGM @0x7189c reloads clip 0 on check 1
// (@0x71938..0x71948) and plays BGM 0 looping on check 2 (@0x718e8..0x71900).
// ---------------------------------------------------------------------------
test('S07-13: pre-game CharMenu visibility resume arms released title BGM 0 and plays on second CheckAndPlayBGM', (t) => {
  __p2StrictSet(__p2StrictPol);
  t.after(() => __p2StrictSet(null));
  const curAppSrc = fs.readFileSync(new URL('../src/packs/rop2/index.js', __TESTS_URL), 'utf8');
  const sessionDecl = sliceVarDeclarator(curAppSrc, 'rop2Session');
  const ownerFnSrc = sliceFunctionBody(curAppSrc, 'rop2InstalledElementOwner');
  const openHubSrc = sliceFunctionBody(curAppSrc, 'openRoP2CollectionHub');

  const dataset = {};
  const audioOps = [];

  const sessionObj = {
    gameFrameCount: 0,
    wait: null,
    mapId: 0,
    profile: { endings: [0, 0, 0, 0], options: [2, 1, 1, 1, 1, 1, 0, 0] },
    game: extendRoP2State({ collSwitch: 0, itemSlots: [], npcBytes: new Array(251).fill(0) }),
    snapshot() { return { wait: null, queue: [], mapId: 0, error: null }; },
  };

  const scope = {
    canvas: { dataset },
    window: { close: () => {} },
    setTimeout: () => {},
    location: { pathname: '/', assign: () => {} },
    resolveRoP2InstalledElementOwner,
    rop2KeyLatch: { code: 0 },
    rop2TakeTouchPoint: () => null,
    rop2GameStarted: false,
    rop2StartInFlight: false,
    rop2Menu: { isOpen: () => false },
    rop2OptOverlay: null,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2: { session: sessionObj },
    rop2CollectionHub: null,
    rop2Host: null,
    openRoP2TitleOptions: async () => {},
    startRoP2Run: async () => {},
    projectRoP2RunRecord: () => ({}),
    insertCollectionItem: () => {},
    setCollSwitch: (v) => v,
  };

  const wired = new Function(
    'scope',
    `with (scope) {
      ${ownerFnSrc}
      ${openHubSrc}
      ${sessionDecl}
      return { rop2InstalledElementOwner, openRoP2CollectionHub, rop2Session };
    }`,
  )(scope);

  const audio = createRoP2AudioAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    inGame: () => scope.rop2GameStarted && wired.rop2InstalledElementOwner() !== 'OptMenu',
    elementOwner: () => wired.rop2InstalledElementOwner(),
    createPlayer: (src) => ({
      src,
      loop: false,
      volume: 1,
      play() {
        audioOps.push({ op: 'play', src, loop: this.loop });
        return Promise.resolve();
      },
      pause() {
        audioOps.push({ op: 'pause', src });
      },
    }),
  });
  audio.mount();
  audio.noteGesture();

  const title = createRoP2TitleAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    assets: () => ({}),
    session: wired.rop2Session,
  });
  const hub = createRoP2CollectionHubAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    assets: () => ({}),
    content: () => makeCollectionContent(),
    session: wired.rop2Session,
  });
  scope.rop2CollectionHub = hub;
  scope.rop2Host = {
    audio,
    title,
    saves: {
      hasRunSave: () => false,
      peekRun: () => null,
      reloadTitleRun: () => {},
      loadItemRecord: () => false,
      saveItemRecord: () => false,
    },
  };

  // Fresh boot -> title -> main menu -> Start -> Collection:
  title.mount();
  while (title.status().phase !== 'title') title.tick(50);
  while (title.status().phase !== 'menu') {
    title.handleKey('OK');
    title.tick(50);
  }
  assert.equal(audio.status().policy.playingBgmIdx, 0);

  // Main menu row 0 -> StartMenu (releases BGM 0, preserving loadedBgmIdx = 0):
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');
  assert.equal(audio.status().policy.playingBgmIdx, null);
  assert.equal(audio.status().policy.bgmClipLoaded, false);
  assert.equal(audio.status().policy.loadedBgmIdx, 0, '_iBgIdx=0 preserved across submenu release');

  // StartMenu row 3 -> Collection hub:
  while (title.status().startSel !== 3) title.handleKey('down');
  title.handleKey('OK');
  assert.equal(hub.status().mounted, true);
  assert.equal(hub.status().view, 'main');

  // 1. Pre-game Collection main, endmenu, and keyword stay silent across hide/resume + 2 checks:
  assert.equal(wired.rop2InstalledElementOwner(), 'Collection');
  audioOps.length = 0;
  audio.suspend();
  audio.resume();
  audio.handle({ type: 'bgmCheck' });
  audio.handle({ type: 'bgmCheck' });
  assert.equal(audioOps.filter((e) => e.op === 'play').length, 0, 'Collection main stays silent');

  hub.handleKey('OK'); // row 0 -> endmenu
  assert.equal(hub.status().view, 'endmenu');
  assert.equal(wired.rop2InstalledElementOwner(), 'Collection');
  audio.suspend();
  audio.resume();
  audio.handle({ type: 'bgmCheck' });
  audio.handle({ type: 'bgmCheck' });
  assert.equal(audioOps.filter((e) => e.op === 'play').length, 0, 'EndMenu stays silent');
  hub.handleKey('CLR');

  hub.handleKey('down');
  hub.handleKey('down'); // row 2 -> keyword
  hub.handleKey('OK');
  assert.equal(hub.status().view, 'keyword');
  assert.equal(wired.rop2InstalledElementOwner(), 'Collection');
  audio.suspend();
  audio.resume();
  audio.handle({ type: 'bgmCheck' });
  audio.handle({ type: 'bgmCheck' });
  assert.equal(audioOps.filter((e) => e.op === 'play').length, 0, 'KeywordMenu stays silent');
  hub.handleKey('CLR');

  // 2. Empty pre-game CharMenu (row 1 -> Characters, 0 unlocked entries):
  hub.handleKey('up'); // cursor 2 -> 1 (Characters)
  hub.handleKey('OK');
  assert.equal(hub.status().view, 'char');
  assert.equal(hub.status().counts.profileOpen, 0, 'empty character roster requires no save or unlock');
  assert.equal(wired.rop2InstalledElementOwner(), 'CharMenu');

  audioOps.length = 0;
  assert.equal(audio.suspend(), true);
  assert.equal(audio.resume(), true);
  assert.equal(audioOps.filter((e) => e.op === 'play').length, 0, 'zero plays at ShowNotify');
  assert.equal(audio.status().policy.bgmPlaybackArmed, true, 'PlayBgmSound @0x715e0 arms null clip');
  assert.equal(audio.status().policy.currentBgmClipIdx, 0, 'PlayBgmSound @0x715ec stores _iBgIdx=0');
  assert.equal(audio.status().policy.currentEffClipIdx, 1, 'PlayBgmSound @0x715f4 stores loop=1');

  // First timer CheckAndPlayBGM (@0x71938..0x71948 -> res_loadBGMSound(0) -> timeBgmInit):
  audio.handle({ type: 'bgmCheck' });
  assert.equal(audioOps.filter((e) => e.op === 'play').length, 0, 'first check reloads clip 0 without playing');
  assert.equal(audio.status().policy.bgmClipLoaded, true);
  assert.equal(audio.status().policy.bgmPlaybackArmed, false);

  // Second timer CheckAndPlayBGM (@0x718e8..0x71900 -> PlayBgmSound(0, 1)):
  audio.handle({ type: 'bgmCheck' });
  const charPlays = audioOps.filter((e) => e.op === 'play');
  assert.equal(charPlays.length, 1, 'second check plays resurrected title BGM 0 once');
  assert.equal(charPlays[0].loop, true);
  assert.equal(audio.status().bgmId, 0);

  // Third timer check does not re-trigger playback:
  audioOps.length = 0;
  audio.handle({ type: 'bgmCheck' });
  assert.equal(audioOps.filter((e) => e.op === 'play').length, 0);

  // 3. CharInfoMenu child (profile view) uses gated MainFrame_GameShowNotifySM @0x5bfe8:
  audio.handle({ type: 'title', phase: 'exit' }); // release clip again to test null-clip owner gating
  setSwitchListUpChar(sessionObj.game, 0, 1);
  hub.handleKey('OK');
  assert.equal(hub.status().view, 'profile');
  assert.equal(wired.rop2InstalledElementOwner(), 'Collection', 'CharInfoMenu is gated out of game');
  audioOps.length = 0;
  audio.suspend();
  audio.resume();
  audio.handle({ type: 'bgmCheck' });
  audio.handle({ type: 'bgmCheck' });
  assert.equal(audioOps.filter((e) => e.op === 'play').length, 0, 'pre-game CharInfoMenu stays silent');
});

// ---------------------------------------------------------------------------
// S07-15: CharInfoMenu_Render @0x2f438 calls GameMenu_drawBack @0x2f43c,
// CharInfoMenu_drawBg @0x2f440 (which blits the character portrait via
// SP_drawSprite @0x2ef94), THEN GameMenu_drawSubMenuTitle @0x2f444 and
// GameMenu_drawCancel @0x2f448. Tall shipped portraits (CH_01/05/07/08 action 22)
// extend into y=112..121 and must be drawn underneath M_SUB, whereas non-profile
// collection views keep GameMenu_drawSubMenuTitle before leaf content.
// ---------------------------------------------------------------------------
test('S07-15: collection profile paints portrait before M_SUB subtitle while other views keep M_SUB before leaf', () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
  const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
  const rawSprites = spritesJson?.raw?.sprites ?? spritesJson?.sprites ?? [];
  const imageById = new Map(manifest.images.map((img) => [img.id, img]));
  const recordByName = new Map(manifest.records.map((rec) => [rec.name, rec]));

  let activeWideTag = 'prim565';
  const pngCache = new Map();
  function decodeAssetImage(img, tag, child) {
    let rawPx = pngCache.get(img.id);
    if (!rawPx) {
      const pngPath = new URL(`../public${img.src}`, __TESTS_URL);
      rawPx = decodePng(fs.readFileSync(pngPath)).rgba;
      pngCache.set(img.id, rawPx);
    }
    return {
      width: img.width,
      height: img.height,
      tag,
      child,
      get px() {
        activeWideTag = tag;
        return rawPx;
      },
    };
  }

  function loadBankSurfaces(recordName, tag) {
    const rec = recordByName.get(recordName);
    assert.ok(rec, `manifest record ${recordName} exists`);
    return (rec.imageIds ?? []).map((id, child) => {
      const img = imageById.get(id);
      return img ? decodeAssetImage(img, tag, child) : null;
    });
  }

  function loadSprite(defName, containerName, tag) {
    const entry = rawSprites.find((s) => s.name === defName && s.payloadHex);
    assert.ok(entry, `sprite payload ${defName} exists`);
    const bytes = Uint8Array.from(entry.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16));
    return {
      rec: parseSpriteRecord(bytes, entry.name),
      surfaces: loadBankSurfaces(containerName, tag),
    };
  }

  const mSub = loadSprite('s/SPR_M_SUB', 'i/IMG_M_SUB', 'M_SUB');
  const sprites = { M_SUB: mSub.rec };
  const spriteImages = { M_SUB: mSub.surfaces };
  for (const chId of [1, 5, 7, 8]) {
    const key = `CH_${String(chId).padStart(2, '0')}`;
    const sp = loadSprite(`s/SPR_${key}`, `i/IMG_${key}`, key);
    sprites[key] = sp.rec;
    spriteImages[key] = sp.surfaces;
  }

  const assets = {
    banks: {
      CMENU: loadBankSurfaces('i/IMG_CMENU', 'CMENU'),
      GMEM: loadBankSurfaces('i/IMG_GMENU', 'GMEM'),
    },
    sprites,
    spriteImages,
    font: null,
  };

  function parseHexRgb(style) {
    const s = String(style ?? '#000000').trim();
    if (/^#[0-9a-f]{6}$/i.test(s)) {
      return [
        Number.parseInt(s.slice(1, 3), 16),
        Number.parseInt(s.slice(3, 5), 16),
        Number.parseInt(s.slice(5, 7), 16),
      ];
    }
    if (/^#[0-9a-f]{3}$/i.test(s)) {
      return [
        Number.parseInt(s[1] + s[1], 16),
        Number.parseInt(s[2] + s[2], 16),
        Number.parseInt(s[3] + s[3], 16),
      ];
    }
    return [0, 0, 0];
  }

  function makeSoftwareCtx(captureAfterTag = null) {
    const fb = new Uint8ClampedArray(240 * 400 * 4);
    let tagSnapshot = null;
    const blits = [];
    let tx = 0;
    let ty = 0;
    let sx = 1;
    let sy = 1;
    const stack = [];
    const ctx2d = {
      canvas: { width: 240, height: 400 },
      globalAlpha: 1,
      fillStyle: '#000000',
      strokeStyle: '#000000',
      font: '12px sans-serif',
      textAlign: 'left',
      textBaseline: 'top',
      save() { stack.push({ tx, ty, sx, sy, globalAlpha: this.globalAlpha, fillStyle: this.fillStyle }); },
      restore() {
        const prev = stack.pop();
        if (prev) ({ tx, ty, sx, sy, globalAlpha: this.globalAlpha, fillStyle: this.fillStyle } = prev);
      },
      translate(dx, dy) { tx += dx * sx; ty += dy * sy; },
      scale(kx, ky) { sx *= kx; sy *= ky; },
      fillRect(rx, ry, rw, rh) {
        const x0 = Math.max(0, Math.round(rx));
        const y0 = Math.max(0, Math.round(ry));
        const x1 = Math.min(240, Math.round(rx + rw));
        const y1 = Math.min(400, Math.round(ry + rh));
        const [sr, sg, sb] = parseHexRgb(this.fillStyle);
        const a = Math.max(0, Math.min(1, this.globalAlpha));
        for (let py = y0; py < y1; py += 1) {
          for (let px = x0; px < x1; px += 1) {
            const di = (py * 240 + px) * 4;
            fb[di] = Math.round(sr * a + fb[di] * (1 - a));
            fb[di + 1] = Math.round(sg * a + fb[di + 1] * (1 - a));
            fb[di + 2] = Math.round(sb * a + fb[di + 2] * (1 - a));
            fb[di + 3] = 255;
          }
        }
        blits.push({ tag: 'rect', x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
      },
      strokeRect() {},
      clearRect() { fb.fill(0); },
      beginPath() {},
      rect() {},
      clip() {},
      fillText() {},
      measureText(str) { return { width: String(str).length * 6 }; },
      getImageData(rx, ry, rw, rh) {
        const data = new Uint8ClampedArray(rw * rh * 4);
        for (let dy = 0; dy < rh; dy += 1) {
          const py = ry + dy;
          if (py < 0 || py >= 400) continue;
          for (let dx = 0; dx < rw; dx += 1) {
            const px = rx + dx;
            if (px < 0 || px >= 240) continue;
            const si = (py * 240 + px) * 4;
            const di = (dy * rw + dx) * 4;
            data[di] = fb[si];
            data[di + 1] = fb[si + 1];
            data[di + 2] = fb[si + 2];
            data[di + 3] = fb[si + 3];
          }
        }
        const capturedTag = activeWideTag;
        activeWideTag = 'prim565';
        return { width: rw, height: rh, data, _tag: capturedTag };
      },
      putImageData(imgData, rx, ry) {
        const { width: rw, height: rh, data } = imgData;
        for (let dy = 0; dy < rh; dy += 1) {
          const py = ry + dy;
          if (py < 0 || py >= 400) continue;
          for (let dx = 0; dx < rw; dx += 1) {
            const px = rx + dx;
            if (px < 0 || px >= 240) continue;
            const si = (dy * rw + dx) * 4;
            const di = (py * 240 + px) * 4;
            fb[di] = data[si];
            fb[di + 1] = data[si + 1];
            fb[di + 2] = data[si + 2];
            fb[di + 3] = data[si + 3];
          }
        }
        const btag = imgData._tag ?? 'prim565';
        blits.push({ tag: btag, x: rx, y: ry, w: rw, h: rh });
        if (captureAfterTag && btag === captureAfterTag()) tagSnapshot = new Uint8ClampedArray(fb);
      },
      drawImage(surface, dx, dy, dw, dh) {
        if (!surface) return;
        const sw = surface.width | 0;
        const sh = surface.height | 0;
        const w = dw ?? sw;
        const h = dh ?? sh;
        const x0 = Math.round(Math.min(tx + dx * sx, tx + (dx + w) * sx));
        const y0 = Math.round(Math.min(ty + dy * sy, ty + (dy + h) * sy));
        const bw = Math.abs(Math.round(w * sx));
        const bh = Math.abs(Math.round(h * sy));
        const sp = surface.px;
        const a = Math.max(0, Math.min(1, this.globalAlpha));
        if (sp && bw > 0 && bh > 0) {
          for (let iy = 0; iy < bh; iy += 1) {
            const py = y0 + iy;
            if (py < 0 || py >= 400) continue;
            const syIdx = sy < 0 ? (sh - 1 - iy) : iy;
            if (syIdx < 0 || syIdx >= sh) continue;
            for (let ix = 0; ix < bw; ix += 1) {
              const px = x0 + ix;
              if (px < 0 || px >= 240) continue;
              const sxIdx = sx < 0 ? (sw - 1 - ix) : ix;
              if (sxIdx < 0 || sxIdx >= sw) continue;
              const si = (syIdx * sw + sxIdx) * 4;
              if (sp[si + 3] === 0) continue;
              const sa = (sp[si + 3] / 255) * a;
              const di = (py * 240 + px) * 4;
              fb[di] = Math.round(sp[si] * sa + fb[di] * (1 - sa));
              fb[di + 1] = Math.round(sp[si + 1] * sa + fb[di + 1] * (1 - sa));
              fb[di + 2] = Math.round(sp[si + 2] * sa + fb[di + 2] * (1 - sa));
              fb[di + 3] = 255;
            }
          }
        }
        const btag = surface.tag ?? 'other';
        blits.push({ tag: btag, x: x0, y: y0, w: bw, h: bh });
        if (captureAfterTag && btag === captureAfterTag()) tagSnapshot = new Uint8ClampedArray(fb);
      },
    };
    return {
      ctx2d,
      fb,
      blits,
      getTagSnapshot: () => tagSnapshot,
      clearTagSnapshot: () => { tagSnapshot = null; },
    };
  }

  let watchedPortraitTag = null;
  const { ctx2d, fb, blits, getTagSnapshot, clearTagSnapshot } = makeSoftwareCtx(() => watchedPortraitTag);
  const game = extendRoP2State({ collSwitch: 0, itemSlots: [], npcBytes: new Array(251).fill(0) });
  for (const chId of [1, 5, 7, 8]) setSwitchListUpChar(game, chId, 1);

  const subPhase = { cell: 0 };
  const hub = createRoP2CollectionHubAdapter({
    ctx: ctx2d,
    subTitlePhase: subPhase,
    assets: () => assets,
    content: () => makeCollectionContent(),
    session: {
      collectionMainFrame: () => 0,
      saveGameState: () => game,
      saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
    },
  });

  assert.equal(hub.mount(), true);

  // 1. Non-profile views (Collection main + CharMenu): M_SUB subtitle paints BEFORE leaf content:
  blits.length = 0;
  subPhase.cell = 0;
  hub.paint();
  const mainLastSubIdx = blits.findLastIndex((b) => b.tag === 'M_SUB');
  const mainLeafIdx = blits.findIndex((b, idx) => idx > mainLastSubIdx && (b.tag === 'rect' || b.tag === 'prim565') && b.y >= 120 && b.y < 300 && b.h < 200);
  assert.ok(mainLastSubIdx >= 0 && mainLeafIdx > mainLastSubIdx, 'Collection main paints M_SUB before leaf rows');

  hub.handleKey('down'); // Characters
  hub.handleKey('OK');   // view = 'char'
  assert.equal(hub.status().view, 'char');
  blits.length = 0;
  subPhase.cell = 0;
  hub.paint();
  const charLastSubIdx = blits.findLastIndex((b) => b.tag === 'M_SUB');
  const charLeafIdx = blits.findIndex((b, idx) => idx > charLastSubIdx && (b.tag === 'rect' || b.tag === 'prim565') && b.y >= 120 && b.y < 300 && b.h < 200);
  assert.ok(charLastSubIdx >= 0 && charLeafIdx > charLastSubIdx, 'CharMenu paints M_SUB before roster leaf rows');

  // 2. Profile views (CH_01, CH_05, CH_07, CH_08 at M_SUB cell 0):
  const expectedSubtitleOverPortrait = new Map([
    [1, { count: 7, sample: [141, 121] }],
    [5, { count: 24, sample: [152, 119] }],
    [7, { count: 27, sample: [155, 114] }],
    [8, { count: 105, sample: [148, 112] }],
  ]);

  for (const [rosterIdx, chId] of [[0, 1], [1, 5], [2, 7], [3, 8]]) {
    while (hub.status().sel !== rosterIdx) hub.handleKey('down');
    hub.handleKey('OK'); // view = 'profile'
    assert.equal(hub.status().view, 'profile');

    const chTag = `CH_${String(chId).padStart(2, '0')}`;
    watchedPortraitTag = chTag;
    clearTagSnapshot();
    ctx2d.clearRect();
    blits.length = 0;
    subPhase.cell = 0; // M_SUB cell 0
    const composed = hub.paint();
    assert.ok(composed?.subtitle?.painted, `${chTag}: M_SUB painted`);

    const lastPortraitIdx = blits.findLastIndex((b) => b.tag === chTag);
    const firstSubIdx = blits.findIndex((b) => b.tag === 'M_SUB');
    const lastSubIdx = blits.findLastIndex((b) => b.tag === 'M_SUB');
    const cancelIdx = blits.findLastIndex((b) => b.tag === 'CMENU');
    assert.ok(lastPortraitIdx >= 0, `${chTag}: portrait blitted`);
    assert.ok(firstSubIdx >= 0, `${chTag}: M_SUB blitted`);
    assert.ok(
      lastPortraitIdx < firstSubIdx,
      `${chTag}: CharInfoMenu_Render @0x2f440..@0x2f444 blits all portrait parts before M_SUB subtitle`,
    );
    assert.ok(lastSubIdx < cancelIdx, `${chTag}: GameMenu_drawCancel @0x2f448 blits after M_SUB`);

    const afterPortrait = getTagSnapshot();
    assert.ok(afterPortrait, `${chTag}: captured framebuffer snapshot after portrait`);
    const { sample: [sxSample, sySample] } = expectedSubtitleOverPortrait.get(chId);
    const sampleIdx = (sySample * 240 + sxSample) * 4;
    assert.notDeepEqual(
      [...fb.slice(sampleIdx, sampleIdx + 4)],
      [...afterPortrait.slice(sampleIdx, sampleIdx + 4)],
      `${chTag}: M_SUB cell 0 overwrites/blends over portrait pixel at (${sxSample},${sySample})`,
    );

    hub.handleKey('CLR'); // back to char list
    assert.equal(hub.status().view, 'char');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s07-r3-01-cold-boot-timer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s07-r3-01-cold-boot-timer", async () => {
/** Pack-2 S07-01 (Round 3): Cold boot arms the first rating-screen frame for
 *  10 ms (MyTimer_setTimer), then 50 ms for subsequent menu frames.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *  - onStartApp @0x2e68c: calls GameInfo_Initialize @0x2e6f4 (-> 0x38110),
 *    then tail-calls MyTimer_setTimer @0x2e700 (-> 0x68c04).
 *  - MyTimer_setTimer @0x68c04: defines timerCB (@0x68c2c CUSTOM_knlDefTimer),
 *    requests initial delay r2 = 10 ms (@0x68c34 mov r2,#0xa; @0x68c44
 *    CUSTOM_extSetTimer), and only afterwards tail-calls
 *    MyTimer_setFrameRateMenu @0x68c50 (-> 0x68b4c, 20 fps = 50 ms period).
 *  - MIDASKernelManager::timerLoop @0x80a48 (@0x80a98..0x80aa4): admits a
 *    scheduled callback when unsigned now + 10 > deadline.
 *  - timerCB @0x68c60 -> MyTimer_setTimerAfterPaint @0x68b64: re-arms each
 *    subsequent callback with max(10, period - (after - frameStart)).
 */


const appSrc = fs.readFileSync(new URL('../src/packs/rop2/index.js', __TESTS_URL), 'utf8');

function sliceColdBootHost(src) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const fns = new Map();
  let bootBlock = null;

  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name) {
      fns.set(node.id.name, src.slice(node.start, node.end));
    }
    if (node.type === 'BlockStatement' && Array.isArray(node.body)) {
      const hasPump = node.body.some(
        (s) => s.type === 'FunctionDeclaration' && s.id?.name === 'rop2Pump',
      );
      if (hasPump) bootBlock = node;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  walk(ast);

  for (const req of ['rop2GameSlice', 'rop2PaintFrame', 'rop2FrameOwnerOnce', 'rop2Pump']) {
    assert.ok(fns.has(req), `src/app.js must define ${req}`);
  }
  assert.ok(bootBlock, 'located pack-2 boot block in src/app.js');

  const startStmt = bootBlock.body.find(
    (s) => s.type === 'ExpressionStatement'
      && s.expression?.type === 'CallExpression'
      && s.expression.callee?.name === 'installRoP2MenuFrameRate',
  );
  const endStmt = bootBlock.body.find(
    (s) => s.type === 'ExpressionStatement'
      && (
        (s.expression?.type === 'CallExpression'
          && s.expression.callee?.name === 'requestAnimationFrame'
          && s.expression.arguments?.[0]?.name === 'rop2Pump')
        || (s.expression?.type === 'AssignmentExpression'
          && s.expression.left?.name === 'rop2PumpRaf')
      ),
  );
  assert.ok(startStmt && endStmt && endStmt.end > startStmt.start, 'located cold-boot startup sequence');

  return {
    functions: [
      fns.get('rop2GameSlice'),
      fns.get('rop2PaintFrame'),
      fns.get('rop2FrameOwnerOnce'),
      fns.get('rop2Pump'),
    ].join('\n\n'),
    coldMountCode: src.slice(startStmt.start, endStmt.end),
  };
}

const flushMicrotasks = async () => {
  for (let i = 0; i < 16; i += 1) await Promise.resolve();
};

function makeColdBootHarness({ runMountSequence = true } = {}) {
  setRoP2FrameSliceMs(52);
  setRoP2NetworkCadence(false);

  let clock = 1000;
  let rafScheduled = 0;
  let titlePaints = 0;
  const dataset = {};
  const session = {
    gameFrameCount: 0,
    wait: null,
    effects: [],
    funcQueue: [],
    snapshot: () => ({ wait: null, queue: [], error: null, mapId: 0 }),
    stepMainFrame() {
      this.gameFrameCount = (this.gameFrameCount + 1) % 1002;
      return this.gameFrameCount;
    },
  };

  const title = createRoP2TitleAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    gameplayCadence: () => getRoP2FrameSliceMs(),
    now: () => clock,
    assets: () => ({}),
    session: {
      get gameFrameCount() { return session.gameFrameCount; },
      mainFrameCount: () => session.gameFrameCount,
      resetMainFrame: () => { session.gameFrameCount = 0; },
    },
  });
  const origPaint = title.paint.bind(title);
  const wrappedTitle = {
    ...title,
    paint(opts) {
      if (opts?.scheduled === true) titlePaints += 1;
      return origPaint(opts);
    },
  };

  const { functions, coldMountCode } = sliceColdBootHost(appSrc);
  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    Date: { now: () => clock },
    Math,
    Number,
    Promise,
    Array,
    String,
    canvas: { dataset },
    requestAnimationFrame: () => { rafScheduled += 1; },
    ensureRoP2HostArt: () => Promise.resolve({}),
    bindPackHostInput: () => ({ flush() {} }),
    rop2Gesture: {},
    rop2InputLive: () => true,
    eventLogicalPoint: () => null,
    rop2HostBoundary: null,
    rop2AppHidden: false,
    rop2GameStarted: false,
    rop2Boot: { session },
    rop2: {
      session,
      dialogueInputBlocked: () => false,
      isScenePaintPending: () => false,
    },
    rop2VmFn: (name) => session[name],
    rop2EventTouchFrameHead: () => {},
    rop2PreGameTouchFrameHead: () => {},
    rop2SessionTickedThisSlice: false,
    rop2EventReturnFrame: false,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2Mini: null,
    rop2RouteBusy: false,
    rop2OptOverlay: null,
    ROP2_DRAW_BACK: { frame: 0, lineFrm: 0, sweepY: 0 },
    rop2DrawBackStep: () => {},
    installRoP2MenuFrameRate,
    getRoP2FrameSliceMs,
    rop2Host: {
      title: wrappedTitle,
      select: { tick: () => {}, paint: () => {} },
      acquisition: { tick: () => {}, paint: () => {} },
      gameover: { stepFrame: () => {}, status: () => ({ mounted: false, running: false }) },
      credits: { stepFrame: () => {}, status: () => ({ mounted: false, running: false }) },
      audio: { handle: () => [] },
    },
    rop2CollectionHub: { status: () => ({ mounted: false, artPending: false }), tick: () => {} },
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => false,
    paintRoP2Overlays: () => {},
    rop2RepaintChain: Promise.resolve(),
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
  };

  const api = new Function(
    'scope',
    `with (scope) {\n${functions}\nfunction runColdMount() {\n${coldMountCode}\n}\nreturn { runColdMount, rop2Pump };\n}`,
  )(scope);

  if (runMountSequence) {
    api.runColdMount();
  } else {
    installRoP2MenuFrameRate();
    wrappedTitle.mount({ splash: true });
  }

  return {
    scope,
    title: wrappedTitle,
    session,
    get rafScheduled() { return rafScheduled; },
    get titlePaints() { return titlePaints; },
    async pumpAt(t) {
      clock = t;
      api.rop2Pump();
      await flushMicrotasks();
    },
  };
}

test('S07-01: native ELF words pin onStartApp -> MyTimer_setTimer(10 ms) -> MyTimer_setFrameRateMenu(50 ms)', () => {
  const binUrl = new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', __TESTS_URL);
  if (!fs.existsSync(binUrl)) return;
  const bin = fs.readFileSync(binUrl);
  const u32 = (va) => bin.readUInt32LE(va);
  // onStartApp @0x2e6f4 bl GameInfo_Initialize (0x38110); @0x2e700 b MyTimer_setTimer (0x68c04)
  assert.equal(u32(0x2e6f4), 0xeb002685, 'onStartApp @0x2e6f4 calls GameInfo_Initialize');
  assert.equal(u32(0x2e700), 0xea00e93f, 'onStartApp @0x2e700 tail-calls MyTimer_setTimer');
  // MyTimer_setTimer @0x68c34 mov r2, #10; @0x68c44 bl CUSTOM_extSetTimer; @0x68c50 b MyTimer_setFrameRateMenu
  assert.equal(u32(0x68c34), 0xe3a0200a, 'MyTimer_setTimer @0x68c34 sets initial delay r2 = 10 ms');
  assert.equal(u32(0x68c44), 0xebfeeabe, 'MyTimer_setTimer @0x68c44 calls CUSTOM_extSetTimer');
  assert.equal(u32(0x68c50), 0xeaffffbd, 'MyTimer_setTimer @0x68c50 tail-calls MyTimer_setFrameRateMenu (20 fps = 50 ms)');
});

test('S07-01: cold-boot mount arms rop2FrameDue at +10 ms while retaining the 50 ms menu period for subsequent frames', async () => {
  const h = makeColdBootHarness({ runMountSequence: true });
  assert.equal(h.rafScheduled, 1, 'cold-boot mount schedules rop2Pump');
  assert.equal(getRoP2FrameSliceMs(), 50, 'MyTimer_setFrameRateMenu installs 50 ms period');
  assert.equal(h.title.status().phase, 'gameinfo', 'GameInfo_Initialize mounted splash phase');
  assert.equal(h.title.status().splashFrame, 0);
  assert.equal(h.scope.rop2FrameDue, 1010, 'onStartApp -> MyTimer_setTimer arms first deadline at coldBoot + 10 ms');

  // Strict timerLoop gate (now + 10 > deadline): at +0 ms (1000 + 10 == 1010), no frame fires.
  await h.pumpAt(1000);
  assert.equal(h.session.gameFrameCount, 0, 'now + 10 == deadline is not admitted');
  assert.equal(h.title.status().splashFrame, 0);

  // At +1 ms (1001 + 10 > 1010), the first rating-screen frame is admitted (well before +41 ms).
  await h.pumpAt(1001);
  assert.equal(h.session.gameFrameCount, 1, 'first GameInfo frame runs under the 10 ms initial timer');
  assert.equal(h.title.status().phase, 'gameinfo');
  assert.equal(h.title.status().splashFrame, 1);
  assert.equal(h.titlePaints, 1);

  // MyTimer_setTimerAfterPaint @0x68b64 re-arms the 2nd callback with the 50 ms menu period (1001 + 50 = 1051).
  assert.equal(h.scope.rop2FrameDue, 1051, 'subsequent rating-screen frame uses the 50 ms menu period');
  await h.pumpAt(1041); // 1041 + 10 == 1051 (strict >, rejected)
  assert.equal(h.session.gameFrameCount, 1, '40 ms after frame 1 is rejected by strict >');
  await h.pumpAt(1042); // 1042 + 10 == 1052 > 1051 (admitted)
  assert.equal(h.session.gameFrameCount, 2, 'second GameInfo frame admitted under 50 ms menu period');
  assert.equal(h.title.status().splashFrame, 2);
});

test('S07-01: first rop2Pump from an unset timer (rop2FrameDue === 0) also arms +10 ms, not +50 ms', async () => {
  const h = makeColdBootHarness({ runMountSequence: false });
  assert.equal(h.scope.rop2FrameDue, 0);

  await h.pumpAt(1000);
  assert.equal(h.scope.rop2FrameDue, 1010, 'unset timer arms +10 ms (MyTimer_setTimer), not +50 ms');
  assert.equal(h.session.gameFrameCount, 0);

  // Under the old +50 ms bug, t = 1040 (40 ms elapsed) produced zero frames; natively it is admitted.
  await h.pumpAt(1010);
  assert.equal(h.session.gameFrameCount, 1, 'first rating-screen frame runs at +10 ms');
  assert.equal(h.title.status().splashFrame, 1);
  assert.equal(h.scope.rop2FrameDue, 1060, 'second callback re-arms with 50 ms menu period');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s07-r3-02-newgame-clear.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s07-r3-02-newgame-clear", async () => {
/** Pack-2 S07-02 (Round 3, ORIGINAL_BUG): New Game retains the carried
 *  true-ending clear flag (_iClearCnt = 1) because GameData_LoadGame's initial
 *  auto-save sets _isFileExist = 1 before LoadFrame_Process checks it,
 *  skipping GameFrame_newGame.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *  - GameData_setSwitchEndOn @0x40c80: @0x40ca4 cmp r0,#25; @0x40cbc..0x40cc4
 *    tail-calls GameData_setClearCnt(1) (@0x40c44).
 *  - GameData_SaveEndSwitch @0x414d4: @0x41568..0x41578 stores live _iClearCnt
 *    at record+0xc, @0x4164c writes "at", @0x41674 sets _isMustRead = 1.
 *  - GameData_LoadGame @0x42298: missing-"at" New Game arm @0x426b4 calls
 *    GameData_initSwitch (@0x407bc) without clearing _iClearCnt, then @0x42698
 *    calls GameData_SaveGame (@0x41750), which unconditionally writes
 *    _isFileExist = 1 at @0x41a30..0x41a3c.
 *  - LoadFrame_Process @0x5b6f8: @0x5b7c0..0x5b7c8 reads _isFileExist and
 *    branches over GameFrame_newGame (@0x45954 -> setClearCnt(0) @0x4597c)
 *    when nonzero.
 *  - GameData_SaveGame @0x41750: @0x419b8..0x419c4 tests _iClearCnt == 1 and
 *    @0x41a50..0x41a5c copies _lPlayTime into _lRankTime on subsequent saves.
 */


function memStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

const hexBytes = (hex) => Uint8Array.from(hex.match(/../g), (p) => Number.parseInt(p, 16));

function makeProductionSavesHarness() {
  const storage = memStorage();
  const published = {};
  const session = new RoP2GameSession({
    maps: [],
    sprites: [],
    imageDimensions: new Map(),
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.importRoP2Profile({ options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] });

  const adapter = createRoP2SavesAdapter({
    policy: STRICT_ORIGINAL_ROP2_POLICY,
    storage,
    publish: (k, v) => { published[k] = v; },
    session: {
      saveGameState: () => session.game,
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveItemState: () => ({
        itemSlots: session.game.itemSlots ?? [],
        collSwitch: session.game.collSwitch ?? 0,
      }),
      saveProfileState: () => session.exportProfile(),
    },
  });
  adapter.mount();
  const keys = adapter.envelopeKeys;
  const readRun = () => {
    const env = JSON.parse(storage.map.get(keys.runKey));
    return {
      run: decodeRunSave(hexBytes(env.at)),
      item: decodeItemSave(hexBytes(env.ia)),
    };
  };
  return { session, adapter, storage, published, readRun };
}

test('S07-02: native ELF words pin LoadFrame_Process _isFileExist guard skipping GameFrame_newGame after LoadGame auto-save', () => {
  const binUrl = new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', __TESTS_URL);
  if (!fs.existsSync(binUrl)) return;
  const bin = fs.readFileSync(binUrl);
  const u32 = (va) => bin.readUInt32LE(va);
  const branchTarget = (va) => {
    let off = u32(va) & 0xffffff;
    if (off & 0x800000) off -= 0x1000000;
    return (va + 8 + off * 4) >>> 0;
  };

  assert.equal(u32(0x40ca4), 0xe3500019, 'GameData_setSwitchEndOn @0x40ca4 compares ending id with 25');
  assert.equal(branchTarget(0x40cc4), 0x40c44, 'GameData_setSwitchEndOn @0x40cc4 tail-calls GameData_setClearCnt(1)');
  assert.equal(branchTarget(0x42698), 0x41750, 'GameData_LoadGame @0x42698 calls GameData_SaveGame');
  assert.equal(u32(0x41a30), 0xe3a03001, 'GameData_SaveGame @0x41a30 mov r3,#1');
  assert.equal(u32(0x41a3c), 0xe5c13000, 'GameData_SaveGame @0x41a3c stores _isFileExist = 1');
  assert.equal(u32(0x5b7c0), 0xe5d33000, 'LoadFrame_Process @0x5b7c0 reads _isFileExist');
  assert.equal(u32(0x5b7c4), 0xe3530000, 'LoadFrame_Process @0x5b7c4 compares _isFileExist with 0');
  assert.equal(branchTarget(0x5b7c8), 0x5b7d4, 'LoadFrame_Process @0x5b7c8 branches over GameFrame_newGame when _isFileExist != 0');
  assert.equal(branchTarget(0x5b7d0), 0x45954, 'LoadFrame_Process @0x5b7d0 calls GameFrame_newGame only when _isFileExist == 0');
});

test('S07-02: true-ending collection save -> title reload -> New Game retains live clearCount=1 and copies new playtime into rankTimeMs on later saves', () => {
  const { session, adapter, readRun } = makeProductionSavesHarness();

  // Ordinary in-run save before reaching the true ending:
  session.mapId = 40;
  session.game.playTimeMs = 12000;
  assert.equal(adapter.saveRun(), true);

  // Shipped ms/SCR_M_125 chunk 0 true ending: opcode 70, ending 25 -> sets clearCount = 1:
  session.execute({ id: 0, pc: 0 }, { opcode: 70, operands: [25], offset: 0 });
  assert.equal(session.game.clearCount, 1, 'opcode 70 ending 25 sets live clearCount = 1');

  // Ordinary GameData_SaveEndSwitch (no extra normal save after ending):
  assert.equal(adapter.flushCollectionSave(), true);
  assert.equal(readRun().run.clearCount, 1, 'SaveEndSwitch patches record+0xc with clearCount = 1');

  // Return to title -> StartMenu_OnMsgOpen reloads "at" via GameData_LoadForMainMenu:
  session.game.clearCount = 0; // prove title reload restores 1 from storage
  assert.equal(adapter.reloadTitleRun(session), true);
  assert.equal(session.game.clearCount, 1, 'reloadTitleRun restores clearCount = 1 into RAM');

  // Choose 처음부터 -> 예 (NewGame_selectNewGame removes "at"), then acknowledge notice (beginNewGame):
  assert.equal(adapter.removeRunRecord(), true);
  assert.equal(adapter.beginNewGame(session.profile), true);

  // Initial loader auto-save wrote clearCount = 1, AND live clearCount remains 1 (GameFrame_newGame skipped):
  assert.equal(readRun().run.clearCount, 1, 'loader auto-save writes carried clearCount = 1');
  assert.equal(session.game.clearCount, 1, 'live clearCount stays 1 because _isFileExist == 1 skips GameFrame_newGame');

  // Subsequent normal save in the new run preserves clearCount = 1 and copies playTimeMs into rankTimeMs:
  session.game.playTimeMs = 5000;
  session.game.rankTimeMs = 0;
  assert.equal(adapter.saveRun(), true);
  const nextSave = readRun().run;
  assert.equal(nextSave.clearCount, 1, 'next normal save preserves clearCount = 1');
  assert.equal(nextSave.playTimeMs, 5000);
  assert.equal(nextSave.rankTimeMs, 5000, 'GameData_SaveGame @0x41a50 copies playtime into rankTimeMs while clearCount == 1');
});

test('S07-02 control: New Game without prior true ending keeps clearCount=0 and rankTimeMs=0 on subsequent saves', () => {
  const { session, adapter, readRun } = makeProductionSavesHarness();
  session.game.playTimeMs = 8000;
  assert.equal(adapter.saveRun(), true);
  session.execute({ id: 0, pc: 0 }, { opcode: 70, operands: [1], offset: 0 });
  assert.equal(adapter.flushCollectionSave(), true);
  assert.equal(adapter.reloadTitleRun(session), true);
  assert.equal(session.game.clearCount, 0);

  assert.equal(adapter.removeRunRecord(), true);
  assert.equal(adapter.beginNewGame(session.profile), true);
  assert.equal(session.game.clearCount, 0);

  session.game.playTimeMs = 5000;
  assert.equal(adapter.saveRun(), true);
  const nextSave = readRun().run;
  assert.equal(nextSave.clearCount, 0);
  assert.equal(nextSave.rankTimeMs, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s07-r3-v01-resreq-pen-post-quit.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s07-r3-v01-resreq-pen-post-quit", async () => {
/** Pack 2 S07-V01 review regression (round 3 follow-up): the earlier title-only
 *  HF pen cache went stale across gameplay. The production host now shares ONE
 *  pen object between the in-game menu painter and the title adapter
 *  (HF_SetColor @0x52c50 stores the single global pen word), so the
 *  quit-to-title handoff carries the pen QuitGame_Render actually left.
 *
 *  Native libroomofprey2.arm32:
 *   - QuitGame_Render @0x483fc: with _isQuitGame == 0 (아니오 selected,
 *     QuitGame_OnMsgOpen @0x45bd8 seeds it) @0x4851c `mvneq sl,#0xff000000`
 *     makes sl white, @0x48560 `mov r0,sl` and @0x48564 `bl HF_SetColor`
 *     (@0x52c50) leave the global pen 0xffffff for the final 아니오 label
 *     @0x485a0. With _isQuitGame != 0 the final pen is the 0x5c6050 literal
 *     @0x485d4 instead.
 *   - QuitGame_KeyPressed @0x462bc: Left/Right only toggle _isQuitGame; the
 *     예-OK arm releases the BGM (@0x46348) and tails
 *     LoadFrame_setLoadWhat(5) (@0x46354) without drawing or calling
 *     HF_SetColor.
 *   - MenuFrame_Render @0x63e24 (title main menu after the quit) paints the
 *     backdrop @0x63e60 and six sprite rows @0x63eec — no HF_SetColor.
 *   - ResReQ_Render @0x74a34 state 1 draws T_MAINM[36] via
 *     HF_DrawTextAnchorH2 @0x74cf8 BEFORE its white HF_SetColor
 *     (@0x74d28..@0x74d2c), so the first '저장했습니다.' body inherits the pen
 *     the last rendered frame left.
 *
 *  This file drives the real production host (?game=2) end to end: a cold
 *  boot, a real New Game with its map-0 auto-save, an idle room, the in-game
 *  Sys/Quit confirmation painted once with the native default 아니오, then the
 *  fast quit-to-title -> Start -> Restart -> 예 -> ResReQ 예 path before the
 *  next timer callback. It is a separate FILE because bootS08Host imports the
 *  app module once per process (a second boot in the same file reuses it). */


async function recordGlyphInks(ctx2d, bands, runFn) {
  const orig = ctx2d.fillRect;
  const recorded = bands.map(() => new Set());
  ctx2d.fillRect = function captureGlyphPixel(x, y, w, h) {
    if (w === 1 && h === 1) {
      bands.forEach(([yMin, yMax], idx) => {
        if (y >= yMin && y <= yMax) recorded[idx].add(String(this.fillStyle));
      });
    }
    return orig.call(this, x, y, w, h);
  };
  try {
    await runFn();
  } finally {
    ctx2d.fillRect = orig;
  }
  return recorded.map((s) => [...s]);
}

test('S07-V01 regression: ordinary New Game -> quit -> fast Restart at the title inherits the white QuitGame pen', { timeout: 120000 }, async () => {
  const host = await bootS08Host({ stepMs: 50 });
  const { dataset: d, key, pump } = host;

  // Cold boot -> New Game (its map-0 auto-save) -> skip the prologue to an idle room.
  await host.toTitleMenu();
  await host.openStartMenu();
  await pump(2);
  key('Enter');
  await pump(2);
  key('#');
  for (let i = 0; i < 1600 && d().rop2State !== 'idle'; i += 1) {
    if (['wait:dialogue', 'wait:select', 'wait:popup'].includes(d().rop2State)) key('Enter');
    await pump(2);
  }
  assert.equal(d().rop2State, 'idle', 'new game reaches an idle room');
  await pump(3);

  // In-game menu: Escape -> Sys tab -> Quit row -> quit confirmation painted
  // once with the native default 아니오 selected (QuitGame_OnMsgOpen @0x45bd8).
  key('Escape');
  await host.waitFor((x) => x.rop2Menu === 'open', 'in-game menu');
  for (let i = 0; i < 12 && d().rop2MenuTab !== '5'; i += 1) { key('ArrowLeft'); await pump(8); }
  key('Enter');
  await pump(6);
  for (let i = 0; i < 12 && d().rop2MenuSel !== '3'; i += 1) { key('ArrowDown'); await pump(8); }
  key('Enter');
  await pump(6);
  const quitPaint = JSON.parse(d().rop2MenuPaint ?? 'null');
  assert.equal(quitPaint?.meta?.quitConfirm?.v, 0, 'quit confirmation painted with 아니오 selected');

  // Fast Left (예), OK before any timer callback: native QuitGame_KeyPressed
  // releases the BGM and setLoadWhat(5) @0x46348/@0x46354 without drawing, so
  // the white pen left by the No-selected render is still current.
  key('ArrowLeft');
  key('Enter');
  await host.waitFor((x) => x.rop2State === 'title', 'quit to title');
  assert.notEqual(d().rop2TitlePhase, 'menu', 'loader retains ownership before scheduled Process');
  await pump(1); // Native LoadFrame_Process(5) -> MenuFrame_OnMsgOpen(1) mounts main menu
  assert.equal(d().rop2TitlePhase, 'menu', 'quit returns to the title main menu');

  // Start -> Restart -> 예 -> ResReQ 예 before the next timer callback.
  for (const k of ['Enter', 'ArrowDown', 'Enter', 'ArrowLeft', 'Enter', 'ArrowLeft', 'Enter']) key(k);
  assert.equal(d().rop2TitlePhase, 'resreq');
  assert.equal(d().rop2TitleEvent, 'resreq-saved');

  // First scheduled ResReQ state-1 Render: the body at y=205..217 inherits the
  // real native pen (white), not a stale title StartMenu colour.
  const [firstBodyInks] = await recordGlyphInks(host.canvas.context2d, [[205, 217]], () => pump(1));
  assert.equal(d().rop2TitleSel, 'resreq:1,1');
  assert.deepEqual(firstBodyInks, [rop2GlyphInk('#ffffff')],
    'post-quit fast Restart must inherit the white native QuitGame HF pen');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s07-r3-v01-resreq-pen.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s07-r3-v01-resreq-pen", async () => {
/** Pack 2 S07-V01 (round 3, reproduce-original): fast keyboard restart keeps
 *  the grey #4c4c4c HF pen inherited from a Yes-selected Restart confirmation
 *  on the first '저장했습니다.' (ResReQ state 1) notice frame, while keeping the
 *  first notice white when the last painted confirmation had No selected.
 *
 *  Native libroomofprey2.arm32:
 *   - NewGame_Render @0x75650: when _isFileDelete == 0 (@0x758b4), loads
 *     0x4c4c4c into sl (@0x758d0 -> literal @0x75acc); when _iSelNewGame == 0
 *     (예 selected, @0x75958), draws 예 in white (@0x75960..0x759a8) and then
 *     calls HF_SetColor(0x4c4c4c) (@0x759ac..0x759b0) to draw 아니오 (@0x759ec),
 *     leaving the global HF pen at 0x4c4c4c (RGB565 0x4a69 = 19049). When
 *     _iSelNewGame != 0 (아니오 selected), @0x75964 sets sl = 0xffffff so
 *     @0x759b0 leaves the global HF pen at 0xffffff.
 *   - NewGame_selectNewGame @0x753bc (_iNewMenuState == 2 @0x753f4) tails to
 *     ResReQ_OnMsgOpen @0x73000 (@0x75468), which zeroes _iResReQState and
 *     _isRestart (@0x7303c..0x73040) without calling HF_SetColor.
 *   - ResReQ_KeyPressed @0x752d4: Left (-3/'4' @0x75300..0x75308 -> @0x75384)
 *     flips _isRestart to 1, and OK (-5/'5' @0x752f4..0x752fc -> @0x7535c) runs
 *     GameData_LoadGame(0) (@0x75374) and stores _iResReQState = 1 (@0x7537c)
 *     without rendering or calling HF_SetColor.
 *   - ResReQ_Render @0x74a34: state-1 arm (@0x74c54) draws T_MAINM[36]
 *     ('저장했습니다.') via HF_DrawTextAnchorH2 (@0x74cf8) BEFORE setting white
 *     via HF_SetColor(0xffffff) (@0x74d28..0x74d2c) for the 'OK' label
 *     (@0x74d68).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const A2 = (f) => path.join(ROOT, 'public', 'assets2', f);

const content = loadRoP2Content(JSON.parse(fs.readFileSync(A2('content.json'), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(A2('manifest.json'), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(A2('sprites.json'), 'utf8'));
const glyphsJson = JSON.parse(fs.readFileSync(A2('font-glyphs.json'), 'utf8'));

function payloadRec(name) {
  const entry = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(entry.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}

function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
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
  },
  spriteImages: {
    M_SUB: bankStubs('i/IMG_M_SUB'),
    TITLE: bankStubs('i/IMG_TITLE'),
    MAIN: bankStubs('i/IMG_MAIN'),
  },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};

function makeSpyCtx() {
  const glyphPixels = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    fillStyle: '',
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    setTransform() {},
    beginPath() {},
    rect() {},
    fill() {},
    getImageData(_x, _y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    putImageData() {},
    fillRect(x, y, w, h) {
      if (w === 1 && h === 1) {
        glyphPixels.push({ x, y, ink: String(this.fillStyle) });
      }
    },
    drawImage() {},
    fillText() {},
    measureText() { return { width: 0 }; },
  };
  return {
    ctx,
    inksInBand(yMin, yMax) {
      return [...new Set(glyphPixels.filter((p) => p.y >= yMin && p.y <= yMax).map((p) => p.ink))];
    },
    clear() {
      glyphPixels.length = 0;
    },
  };
}

async function recordGlyphInks(ctx2d, bands, runFn) {
  const orig = ctx2d.fillRect;
  const recorded = bands.map(() => new Set());
  ctx2d.fillRect = function captureGlyphPixel(x, y, w, h) {
    if (w === 1 && h === 1) {
      bands.forEach(([yMin, yMax], idx) => {
        if (y >= yMin && y <= yMax) recorded[idx].add(String(this.fillStyle));
      });
    }
    return orig.call(this, x, y, w, h);
  };
  try {
    await runFn();
  } finally {
    ctx2d.fillRect = orig;
  }
  return recorded.map((s) => [...s]);
}

function branchTarget(buf, va) {
  const word = buf.readUInt32LE(va);
  let off = word & 0x00ffffff;
  if (off & 0x00800000) off -= 0x01000000;
  return (va + 8 + off * 4) >>> 0;
}

test('S07-V01 native words: NewGame_Render leaves #4c4c4c on Yes-selected confirm and ResReQ state 1 draws body before white reset', { skip: !fs.existsSync(BIN_PATH) }, () => {
  const bin = fs.readFileSync(BIN_PATH);
  // NewGame_Render @0x758d0 loads 0x4c4c4c from @0x75acc and calls HF_SetColor(sl) @0x759b0 for 아니오.
  assert.equal(bin.readUInt32LE(0x75acc), 0x004c4c4c, 'literal @0x75acc == 0x4c4c4c');
  assert.equal(bin.readUInt32LE(0x75964), 0x13e0a4ff, 'mvnne sl, #0xff000000 @0x75964 (No selected -> white)');
  assert.equal(branchTarget(bin, 0x759b0), 0x52c50, 'bl HF_SetColor @0x759b0');
  // NewGame_selectNewGame @0x75468 tails to ResReQ_OnMsgOpen @0x73000 (which never calls HF_SetColor).
  assert.equal(branchTarget(bin, 0x75468), 0x73000, 'b ResReQ_OnMsgOpen @0x75468');
  assert.equal(branchTarget(bin, 0x73058), 0x5b980, 'ResReQ_OnMsgOpen calls MainFrame_SetElementFunc @0x73058');
  assert.equal(branchTarget(bin, 0x73064), 0x5bec8, 'ResReQ_OnMsgOpen tails MainFrame_ElementPointXY @0x73064');
  // ResReQ_KeyPressed @0x75374 runs GameData_LoadGame(0) and @0x7537c stores state 1 without HF_SetColor.
  assert.equal(branchTarget(bin, 0x75374), 0x42298, 'bl GameData_LoadGame @0x75374');
  // ResReQ_Render state 1 draws T_MAINM[36] @0x74cf8 before HF_SetColor(0xffffff) @0x74d2c.
  assert.equal(branchTarget(bin, 0x74cf8), 0x55188, 'bl HF_DrawTextAnchorH2 @0x74cf8');
  assert.equal(bin.readUInt32LE(0x74d28), 0xe3e004ff, 'mvn r0, #0xff000000 @0x74d28');
  assert.equal(branchTarget(bin, 0x74d2c), 0x52c50, 'bl HF_SetColor @0x74d2c');
});

test('S07-V01 host key route: fast OK, Left, OK after Yes-selected Restart confirmation paints first saved notice in grey #4c4c4c', { timeout: 120000 }, () => withStrictOriginalRoP2(async () => {
  const host = await bootS08Host({ seedRunSave: true });
  const { dataset, key, pump } = host;

  await host.toTitleMenu();
  await host.openStartMenu();
  await host.subMenuTo('start', 2); // 다시하기 (Restart)
  key('Enter');
  await host.waitFor((d) => d.rop2TitlePhase === 'confirm', 'restart confirm');

  // Move cursor to 예 (confirm:0) and let NewGame_Render paint once (leaving 아니오's #4c4c4c pen).
  key('ArrowLeft');
  const [confirmNoInks] = await recordGlyphInks(host.canvas.context2d, [[278, 290]], () => pump(1));
  assert.equal(dataset().rop2TitleSel, 'confirm:0');
  assert.ok(confirmNoInks.includes(rop2GlyphInk('#4c4c4c')), 'confirm paint draws unselected 아니오 in quantized #4c4c4c');

  // Send OK, Left, OK inside one menu timer interval before any ResReQ state-0 Render runs.
  key('Enter');     // confirm Yes -> ResReQ_OnMsgOpen (resState=0, isRestart=0)
  key('ArrowLeft'); // ResReQ_KeyPressed Left -> isRestart=1
  key('Enter');     // ResReQ_KeyPressed OK -> GameData_LoadGame(0) + resState=1
  assert.equal(dataset().rop2TitleEvent, 'resreq-saved');

  // First scheduled ResReQ state-1 Render: body at y=205..217 inherits #4c4c4c, OK label at y=292..304 resets white.
  const [firstBodyInks, firstOkInks] = await recordGlyphInks(
    host.canvas.context2d,
    [[205, 217], [292, 304]],
    () => pump(1),
  );
  assert.equal(dataset().rop2TitlePhase, 'resreq');
  assert.equal(dataset().rop2TitleSel, 'resreq:1,1');
  assert.deepEqual(firstBodyInks, [rop2GlyphInk('#4c4c4c')],
    'first saved-notice body inherits quantized #4c4c4c (RGB565 0x4a69) from Yes-selected confirmation');
  assert.deepEqual(firstOkInks, [rop2GlyphInk('#ffffff')],
    'first saved-notice OK label resets HF pen to #ffffff (@0x74d28..0x74d2c)');

  // Second scheduled ResReQ state-1 Render: body now paints white.
  const [secondBodyInks] = await recordGlyphInks(host.canvas.context2d, [[205, 217]], () => pump(1));
  assert.deepEqual(secondBodyInks, [rop2GlyphInk('#ffffff')],
    'second saved-notice body draws in #ffffff after post-body white reset');
}));

test('S07-V01 control case: fast Left, OK, Left, OK after No-selected Restart confirmation keeps first saved notice white', () => {
  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: (k) => { mem.delete(k); },
  };
  const now = 1000;
  const game = { mapNum: 0, heroIdx: 1, playTimeMs: 0, rankTimeMs: 0, clearCount: 0, bag: [], collSwitch: new Uint8Array(64) };
  const saves = createRoP2SavesAdapter({
    storage,
    nowMs: () => now,
    session: {
      saveGameState: () => game,
      saveInstallRun: () => {},
    },
  });
  saves.beginNewGame();
  saves.reloadTitleRun();

  const spy = makeSpyCtx();
  const adapter = createRoP2TitleAdapter({
    ctx: spy.ctx,
    assets: () => hostAssets,
    publish: () => {},
    gameTickMs: 50,
    content: () => content,
    session: {
      titleHasSave: () => saves.hasRunSave(),
      titleConfirmInfo: () => saves.peekRun(),
      titleActivate: (target) => {
        if (target === 'confirm:restart:save') {
          saves.loadRun({ full: false, handoff: false });
          return true;
        }
        return true;
      },
      titleOnPhase: () => {},
    },
  });

  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  adapter.paint();

  const r0 = ROP2_MAIN_MENU_ROWS[0].origin;
  adapter.handlePointer(r0.x, r0.y);
  adapter.tick(50);
  adapter.paint();

  const row2Y = ROP2_START_MENU.y0 + ROP2_START_MENU.step * 2 + 8;
  adapter.handlePointer(120, row2Y);
  adapter.tick(50);
  adapter.paint();
  assert.equal(adapter.handlePointer(120, row2Y), 'confirm:restart');

  // Paint Restart confirmation with default cursor (confirmSel === 1, 아니오 selected -> final pen #ffffff).
  adapter.tick(50);
  spy.clear();
  adapter.paint();
  assert.equal(adapter.status().phase, 'confirm');

  // Fast Left, OK, Left, OK before next scheduled paint: no Yes-selected confirm or state-0 ResReQ frame paints.
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'resreq-open');
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'resreq-saved');
  assert.equal(adapter.status().resreq.resState, 1);

  adapter.tick(50);
  spy.clear();
  adapter.paint();
  assert.deepEqual(spy.inksInBand(205, 217), [rop2GlyphInk('#ffffff')],
    'No-selected confirmation left HF pen white, so fast restart keeps first saved notice white');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s07-r3-v02-loader-handoff.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s07-r3-v02-loader-handoff", async () => {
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


const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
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
    get rop2PatchPolicy() { return getActiveRoP2PatchPolicy(); },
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s07-v01-deleted-save-netmanage.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s07-v01-deleted-save-netmanage", async () => {
/** S07-V01 (round 4, reproduce-original): Data management treats an interrupted
 *  new-game deletion differently after relaunch.
 *
 *  Native libroomofprey2.arm32:
 *   - NewGame_selectNewGame @0x753bc: calls MX_sdRemove("at") @0x75400.
 *   - _midas_funcSdDeleteFile @0x23114: writes length 0 to the record header without deleting the name.
 *   - GameData_isExistKGData @0x40cd0: calls MX_sdGetSize("at") @0x40ce4, then
 *     0x40ce8 mvn r0, r0; 0x40cec lsr r0, r0, #0x1f (testing size >= 0). Zero-length
 *     named "at" header returns 0 >= 0 (true).
 *   - NetMenu_select @0x6ca30 state 4: calls GameData_isExistKGData; true opens
 *     state 5 (upload confirmation, T_SKT[1]), while false opens state 6 (no data notice, T_SKT[2]).
 *   - In contrast, Continue / LoadGame in StartMenu checks loadable run length (508 bytes),
 *     which remains unavailable (false).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');

function branchTarget(buf, va) {
  const word = buf.readUInt32LE(va);
  let off = word & 0x00ffffff;
  if (off & 0x00800000) off -= 0x01000000;
  return (va + 8 + off * 4) >>> 0;
}

test('S07-V01 native words: GameData_isExistKGData tests size >= 0 and NewGame calls MX_sdRemove', { skip: !fs.existsSync(BIN_PATH) }, () => {
  const bin = fs.readFileSync(BIN_PATH);
  // GameData_isExistKGData @0x40cd0: calls MX_sdGetSize("at") @0x40ce4, then mvn + lsr #31
  assert.equal(branchTarget(bin, 0x40ce4), 0x2b3b8, 'bl MX_sdGetSize @0x40ce4 in GameData_isExistKGData');
  assert.equal(bin.readUInt32LE(0x40ce8), 0xe1e00000, 'mvn r0, r0 @0x40ce8');
  assert.equal(bin.readUInt32LE(0x40cec), 0xe1a00fa0, 'lsr r0, r0, #0x1f @0x40cec');

  // NewGame_selectNewGame @0x75400: calls MX_sdRemove("at")
  assert.equal(branchTarget(bin, 0x75400), 0x2ba38, 'bl MX_sdRemove @0x75400 in NewGame_selectNewGame');
});

test('S07-V01 unit: removeRunRecord preserves tombstone for isExistKGData while hasRunSave is false', () => withStrictOriginalRoP2(() => {
  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: (k) => { mem.delete(k); },
  };

  const game = { mapNum: 0, heroIdx: 1, playTimeMs: 0, rankTimeMs: 0, clearCount: 0, bag: [], collSwitch: new Uint8Array(64) };
  const saves1 = createRoP2SavesAdapter({
    storage,
    session: {
      saveGameState: () => game,
      saveInstallRun: () => {},
    },
  });

  // Seed a valid run save
  saves1.beginNewGame();
  assert.equal(saves1.hasRunSave(), true, 'initial run save exists');
  assert.equal(typeof saves1.isExistKGData === 'function' ? saves1.isExistKGData() : false, true, 'isExistKGData true before deletion');

  // Perform NewGame deletion
  assert.equal(saves1.removeRunRecord(), true, 'removeRunRecord succeeds');

  // hasRunSave must be false (no loadable 508-byte run for Continue)
  assert.equal(saves1.hasRunSave(), false, 'hasRunSave is false after deletion');

  // isExistKGData must be true (native size >= 0 check sees zero-length named header)
  assert.equal(typeof saves1.isExistKGData === 'function' ? saves1.isExistKGData() : false, true,
    'isExistKGData is true after deletion due to zero-length header tombstone');

  // Simulate relaunch: create a fresh adapter with the same storage
  const saves2 = createRoP2SavesAdapter({
    storage,
    session: {
      saveGameState: () => game,
      saveInstallRun: () => {},
    },
  });

  assert.equal(saves2.hasRunSave(), false, 'relaunched hasRunSave is false (Continue not available)');
  assert.equal(typeof saves2.isExistKGData === 'function' ? saves2.isExistKGData() : false, true,
    'relaunched isExistKGData is true (persisted zero-length tombstone)');
}));

test('S07-V01 netmanage: interrupted new-game deletion opens state 5 (upload confirm), not state 6 (no data)', () => withStrictOriginalRoP2(() => {
  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: (k) => { mem.delete(k); },
  };

  const game = { mapNum: 0, heroIdx: 1, playTimeMs: 0, rankTimeMs: 0, clearCount: 0, bag: [], collSwitch: new Uint8Array(64) };
  const saves = createRoP2SavesAdapter({
    storage,
    session: {
      saveGameState: () => game,
      saveInstallRun: () => {},
    },
  });

  // Create save and delete it via New Game
  saves.beginNewGame();
  saves.removeRunRecord();

  // Fresh adapter after relaunch
  const relaunched = createRoP2SavesAdapter({
    storage,
    session: {
      saveGameState: () => game,
      saveInstallRun: () => {},
    },
  });

  // Title Options entry for NetManage state 4
  const nm = createRoP2NetManage({
    hasRunSave: relaunched.isExistKGData ? relaunched.isExistKGData() : relaunched.hasRunSave(),
    smsAgreeCount: relaunched.readSmsAgreeCount(),
  });

  assert.equal(nm.netState, 4, 'entered NetManage state 4');

  // Key OK in state 4
  const next = netManageKey(nm, 'OK');
  assert.equal(next.state.netState, 5, 'OK in state 4 advances to state 5 (upload confirmation), not state 6 (missing data)');
}));

test('S07-V01 reloadTitleRun: zero-length at tombstone routes to native missing-run reset and retained ia restore', () => withStrictOriginalRoP2(() => {
  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: (k) => { mem.delete(k); },
  };

  const seedGame = {
    mapNum: 0,
    heroIdx: 1,
    playTimeMs: 100000,
    rankTimeMs: 123456,
    clearCount: 1,
    itemSlots: [65, 130],
    collSwitch: 1,
    keywordBytes: [0xff],
    profileSwitchBytes: [0xff],
    timer2: { tickAlarmMinutes: 5, tickAlarmEventId: 10 },
  };
  const seedProfile = { endings: [1, 2, 4, 8], options: [1, 1, 1, 4, 0, 1, 0] };
  const seedSession = {
    game: seedGame,
    profile: seedProfile,
    saveGameState: () => seedGame,
    saveProfileState: () => seedProfile,
    saveInstallRun: () => {},
  };
  const seedSaves = createRoP2SavesAdapter({ storage, session: seedSession });
  assert.equal(seedSaves.saveProfile(seedProfile), true);
  assert.equal(seedSaves.saveRun(), true);

  // NewGame deletion leaves tombstone { at: '', ia: ... }
  assert.equal(seedSaves.removeRunRecord(), true);
  const rawEnv = JSON.parse(storage.getItem(seedSaves.status().keys.runKey));
  assert.equal(rawEnv.at, '', 'deletion envelope stores at: empty string tombstone');
  assert.equal(typeof rawEnv.ia, 'string', 'retained ia bag preserved');

  // Cold relaunch: fresh adapter and session with stale live state
  const published = new Map();
  const coldGame = {
    itemSlots: [],
    collSwitch: 0,
    clearCount: 5,
    rankTimeMs: 10000,
    keywordBytes: [0xaa],
    profileSwitchBytes: [0x55],
    timer2: { tickAlarmMinutes: 3, tickAlarmEventId: 7 },
  };
  const coldProfile = { endings: [1, 1, 1, 1] };
  const coldSession = {
    game: coldGame,
    profile: coldProfile,
    saveGameState: () => coldGame,
    saveProfileState: () => coldProfile,
    saveInstallRun: () => {},
  };
  const coldSaves = createRoP2SavesAdapter({
    storage,
    session: coldSession,
    publish: (k, v) => published.set(k, v),
  });

  coldSaves.mount();
  assert.equal(coldSaves.hasRunSave(), false, 'hasRunSave is false on empty-string tombstone');
  assert.equal(coldSaves.isExistKGData(), true, 'isExistKGData is true on empty-string tombstone');

  // reloadTitleRun executes native GameData_LoadForMainMenu @0x40e58:
  // _midas_funcSdLoadData @0x2b16c rejects length 0, branching to 0x41178 (initSwitch + ia restore)
  const ret = coldSaves.reloadTitleRun(coldSession);
  assert.equal(ret, false, 'reloadTitleRun returns false (no loadable run)');
  assert.equal(published.has('rop2SaveError'), false, 'no rop2SaveError emitted on zero-length tombstone');

  // Native missing-run state assertions
  assert.deepEqual(coldProfile.endings, [0, 0, 0, 0], 'initSwitch zeroes live endings');
  assert.deepEqual(coldGame.keywordBytes, [], 'initSwitch wipes keywords');
  assert.deepEqual(coldGame.profileSwitchBytes, [], 'initSwitch wipes profile switches');
  assert.equal(coldGame.clearCount, 5, '@0x41198 writes _isFileExist (GOT+0x1c8 = 0x97fa7), preserving _iClearCnt');
  assert.equal(coldGame.rankTimeMs, 359999000, 'rankTimeMs re-initialised to NATIVE_INIT_RANK_TIME_MS');
  assert.equal(coldGame.timer2.tickAlarmMinutes, 0, 'tickAlarmMinutes reset to 0');
  assert.equal(coldGame.timer2.tickAlarmEventId, 0, 'tickAlarmEventId reset to 0');
  assert.deepEqual(coldGame.itemSlots, [65, 130], 'LoadItemData @0x41134 restores retained ia bag');
  assert.equal(coldGame.collSwitch, 1, 'LoadItemData @0x41134 restores _switchColl');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s07-v02-profile-detail-pen.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s07-v02-profile-detail-pen", async () => {
/** S07-V02 (round 4, reproduce-original): A profile detail heading forces
 *  white instead of inheriting the process font pen.
 *
 *  Native libroomofprey2.arm32:
 *   - CharDscMenu_Render @0x2ebd8 -> CharDscMenu_drawText @0x2e90c calls
 *     KeywordMenu_drawTitle @0x2e960 BEFORE its first HF_SetColor(0xffffff) @0x2e968.
 *   - KeywordMenu_drawTitle @0x594e8 has no color setter and inherits the active pen.
 *   - If entering from Title without rendering CharInfo, Title_Render @0x38910
 *     leaves 0x333333 in the global HF pen; the profile heading inherits #333333
 *     and the body is painted white.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const A2 = (f) => path.join(ROOT, 'public', 'assets2', f);

const content = loadRoP2Content(JSON.parse(fs.readFileSync(A2('content.json'), 'utf8')));

function branchTarget(buf, va) {
  const word = buf.readUInt32LE(va);
  let off = word & 0x00ffffff;
  if (off & 0x00800000) off -= 0x01000000;
  return (va + 8 + off * 4) >>> 0;
}

test('S07-V02 native words: CharDscMenu_drawText calls KeywordMenu_drawTitle before HF_SetColor(0xffffff)', { skip: !fs.existsSync(BIN_PATH) }, () => {
  const bin = fs.readFileSync(BIN_PATH);
  // CharDscMenu_drawText @0x2e960 calls KeywordMenu_drawTitle @0x594e8
  assert.equal(branchTarget(bin, 0x2e960), 0x594e8, 'bl KeywordMenu_drawTitle @0x2e960 in CharDscMenu_drawText');
  // CharDscMenu_drawText @0x2e964 sets white (mvn r0, #0xff000000) and calls HF_SetColor @0x52c50
  assert.equal(bin.readUInt32LE(0x2e964), 0xe3e004ff, 'mvn r0, #0xff000000 @0x2e964');
  assert.equal(branchTarget(bin, 0x2e968), 0x52c50, 'bl HF_SetColor @0x2e968 after KeywordMenu_drawTitle');
});

test('S07-V02 unit: describeRoP2CollectionDraw inherits headingColor for profile detail while desc stays white', () => withStrictOriginalRoP2(() => {
  const plan = describeRoP2CollectionDraw({
    view: 'detail',
    dscKind: 'profile',
    detail: { number: 0, title: '휘말림', subject: '프로필 1', body: '평범한 대학생.', sw: 2 },
    headingColor: '#333333',
  });

  const numTitle = plan.draws.find((d) => d.kind === 'num-title');
  assert.ok(numTitle, 'found num-title op');
  assert.equal(numTitle.color, '#333333', 'profile detail num-title inherits headingColor #333333');

  const desc = plan.draws.find((d) => d.kind === 'desc');
  assert.ok(desc, 'found desc op');
  assert.equal(desc.color, '#ffffff', 'profile detail body remains white #ffffff');
}));

test('S07-V02 control: ending and keyword detail headings stay white even if headingColor provided', () => {
  const endPlan = describeRoP2CollectionDraw({
    view: 'detail',
    dscKind: 'end',
    detail: { number: 0, title: '엔딩 1', subject: '엔딩', body: '탈출 성공.', sw: 1 },
    headingColor: '#333333',
  });
  const endTitle = endPlan.draws.find((d) => d.kind === 'num-title');
  assert.equal(endTitle.color, '#ffffff', 'end detail num-title stays white #ffffff');

  const kwPlan = describeRoP2CollectionDraw({
    view: 'detail',
    dscKind: 'keyword',
    detail: { number: 0, title: '열쇠', subject: '아이템', body: '잠긴 문을 연다.', sw: 2 },
    headingColor: '#333333',
  });
  const kwTitle = kwPlan.draws.find((d) => d.kind === 'num-title');
  assert.equal(kwTitle.color, '#ffffff', 'keyword detail num-title stays white #ffffff');
});

test('S07-V02 host integration: unpainted profile detail entry inherits process pen #333333 and publishes white body pen', () => withStrictOriginalRoP2(() => {
  const sharedHfPen = { color: '#333333' }; // Seeded by Title_Render @0x38910
  const drawnTexts = [];
  const mockCtx = {
    canvas: { width: 240, height: 400 },
    fillStyle: '',
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    setTransform() {},
    beginPath() {},
    rect() {},
    fill() {},
    fillRect() {},
    drawImage() {},
    fillText(text, x, y) {
      drawnTexts.push({ text: String(text), x, y, style: this.fillStyle });
    },
    measureText() { return { width: 0 }; },
    getImageData(_x, _y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    putImageData() {},
  };

  // Seam with Ryu Tae-hyeon (char 0) unlocked and profile 0 unlocked
  const game = {
    mapNum: 0, heroIdx: 1, playTimeMs: 0, rankTimeMs: 0, clearCount: 0, bag: [],
    collSwitch: new Uint8Array(64),
  };
  game.collSwitch[0] = 2; // profile 0 unlocked (sw = 2)

  const hub = createRoP2CollectionHubAdapter({
    ctx: mockCtx,
    hfPen: sharedHfPen,
    content: () => content,
    session: {
      saveGameState: () => game,
    },
  });

  hub.mount();
  // Fast navigate to profile detail without painting CharInfo:
  hub.handleKey('down'); // row 1: 캐릭터 파일
  hub.handleKey('OK');   // view = 'char'
  hub.handleKey('OK');   // view = 'profile' (character 0)
  hub.handleKey('OK');   // view = 'detail' (profile 0)

  assert.equal(hub.status().view, 'detail', 'hub is in detail view');
  assert.equal(hub.status().detailKind, 'profile', 'detail kind is profile');

  // Paint the profile detail frame
  const painted = hub.paint({ scheduled: true });
  assert.ok(painted, 'profile detail painted');

  // Assert heading inherited #333333
  const headingPrefix = drawnTexts.find((t) => t.text === '01.');
  assert.ok(headingPrefix, 'found heading prefix 01.');
  assert.equal(headingPrefix.style, '#333333', 'heading prefix inherited process pen #333333');

  // The shared HF pen after painting the white body must be updated to #ffffff
  assert.equal(sharedHfPen.color, '#ffffff', 'shared HF pen updated to white (#ffffff) after body paint');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s07-v03-continue-banner-cadence.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s07-v03-continue-banner-cadence", async () => {
      const APP_SRC = __imp_0_APP_SRC;
      const createLoaderHandoffRig = __imp_1_createLoaderHandoffRig;
      const makeMemoryStorage = __imp_2_makeMemoryStorage;
/** S07-V03 (round 4, fix): Continue advances the room-title banner before
 *  painting and resumes one callback early.
 *
 *  Native libroomofprey2.arm32:
 *   - LoadFrame_Process @0x5b6f8: Continue runs GameData_LoadGame(1) @0x5b798,
 *     GameFrame_loadRes @0x5b7d4, and EventMgr_onMsgMapLoaded @0x3fe58,
 *     which runs SCR_M_0 function 1 up to opcode 48 (_iTitleBannerStep = 0).
 *   - GameFrame_drawTitle @0x43d44: reads banner byte at 0x43dd4. Step 0 paints
 *     20% black wash and skips card (@0x43e68). Tail @0x4405c..0x44060 increments
 *     the byte. At entry step 25, 0x43e14..0x43e28 frees the banner (strb -1 @0x43e24)
 *     without painting.
 *   - EventMgr_tickMovie @0x3dcf8: opcode-48 arm @0x3df70..0x3df80 tests bit 0x80.
 *     Callbacks 1..25 paint steps 0..24 (busy), callback 26 sees step 25 (busy) and
 *     frees banner to -1, and callback 27 sees step -1 and resumes the script.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');

function makeMockCtx() {
  const target = {
    canvas: { width: 240, height: 400 },
    fillStyle: '',
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    setTransform() {},
    beginPath() {},
    rect() {},
    fill() {},
    fillRect() {},
    drawImage() {},
    fillText() {},
    measureText() { return { width: 0 }; },
    getImageData(_x, _y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    putImageData() {},
    createImageData(w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
  };
  return new Proxy(target, {
    get(t, p) { return p in t ? t[p] : (() => {}); },
    set(t, p, v) { t[p] = v; return true; },
  });
}

function stubDocument(ctx) {
  globalThis.document = {
    createElement(tag) {
      if (tag !== 'canvas') throw new Error(`unexpected element ${tag}`);
      return { width: 0, height: 0, getContext: () => ctx };
    },
  };
}

function branchTarget(buf, va) {
  const word = buf.readUInt32LE(va);
  let off = word & 0x00ffffff;
  if (off & 0x00800000) off -= 0x01000000;
  return (va + 8 + off * 4) >>> 0;
}

test('S07-V03 native words: GameFrame_drawTitle reads banner byte, increments at tail, frees at 25, and tickMovie checks bit 0x80', { skip: !fs.existsSync(BIN_PATH) }, () => {
  const bin = fs.readFileSync(BIN_PATH);
  // GameFrame_drawTitle @0x43d4c reads banner step
  assert.equal(branchTarget(bin, 0x43d4c), 0x5d2c4, 'bl @0x43d4c in GameFrame_drawTitle reads banner step');
  // At step 25, GameFrame_drawTitle @0x43e1c calls GameFrame_freeTitle @0x43d0c and @0x43e24 stores -1
  assert.equal(branchTarget(bin, 0x43e1c), 0x43d0c, 'bl GameFrame_freeTitle @0x43e1c');
  assert.equal(bin.readUInt32LE(0x43e20), 0xe3e03000, 'mvn r3, #0 @0x43e20 (r3 = -1)');
  assert.equal(bin.readUInt32LE(0x43e24), 0xe5c63370, 'strb r3, [r6, #0x370] @0x43e24 (store -1)');

  // Step increment at tail: add r3, r3, #1 @0x4405c; strb r3, [r2, #0x370] @0x44060
  assert.equal(bin.readUInt32LE(0x4405c), 0xe2833001, 'add r3, r3, #1 @0x4405c');
  assert.equal(bin.readUInt32LE(0x44060), 0xe5c23370, 'strb r3, [r2, #0x370] @0x44060');

  // EventMgr_tickMovie opcode-48 arm: tst r3, #0x80 @0x3df78
  assert.equal(bin.readUInt32LE(0x3df78), 0xe3130080, 'tst r3, #0x80 @0x3df78 in EventMgr_tickMovie');
});

test('S07-V03 unit: VM opcode 48 title wait walks steps 0..24, step 25 frees to -1 while busy, and resumes on callback 27', async () => {
  const mockCtx = makeMockCtx();
  stubDocument(mockCtx);
  const renderer = {
    canvas: { width: 240, height: 400 },
    ctx: mockCtx,
    worldCtx: mockCtx,
    uiCtx: mockCtx,
    bgCtx: mockCtx,
    present: () => true,
    dirty: () => {},
    loadImage: async () => ({ width: 8, height: 8 }),
  };

  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (url) => {
      const p = path.join(ROOT, 'public', 'assets2', String(url).replace(/^\/+/, ''));
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    },
    href: 'http://localhost/?game=2',
    setStatus: () => {},
  });

  // Enter scene 52 (which executes opcode 48 via driveToTitle)
  boot.enterScene(52);
  const s = boot.session;

  // Drive up to opcode 48
  for (let i = 0; i < 50; i += 1) {
    if (s.wait === 'title') break;
    if (s.wait === 'dialogue') s.respondDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }

  assert.equal(s.wait, 'title', 'parked on opcode 48');
  assert.equal(s.game.titleBannerStep, 0, 'initial banner step is 0');

  // Callback 1 (loader callback): paints step 0 with no prior tick
  const r1 = await boot.renderRoom();
  assert.ok(r1.order.includes('title'), 'callback 1 paints banner step 0');
  assert.equal(r1.title.step, 0, 'rendered banner step is 0');

  // Callbacks 2..25: tick advances step to 1..24, then render paints that step
  for (let step = 1; step <= 24; step += 1) {
    s.tick(50);
    assert.equal(s.game.titleBannerStep, step, `callback ${step + 1} banner step is ${step}`);
    assert.equal(s.wait, 'title', `callback ${step + 1} wait remains title`);
    const r = await boot.renderRoom();
    assert.ok(r.order.includes('title'), `callback ${step + 1} paints banner step ${step}`);
    assert.equal(r.title.step, step, `rendered banner step is ${step}`);
  }

  // Callback 26: tick frees banner to -1 (strb -1 @0x43e24) while tickMovie remains busy
  s.tick(50);
  assert.equal(s.game.titleBannerStep, -1, 'callback 26 freed banner to -1');
  assert.equal(s.wait, 'title', 'callback 26 still busy (wait remains title)');
  const r26 = await boot.renderRoom();
  assert.ok(!r26.order.includes('title'), 'callback 26 does not paint banner');

  // Callback 27: tick sees -1 (bit 0x80 set @0x3df78), clears wait, and resumes script
  s.tick(50);
  assert.equal(s.wait, null, 'callback 27 clears wait and resumes script');
});

test('S07-V03 host: applyRoP2RunLanding skips premature tick(0) when landing on wait title', async () => {
  let tickCalls = 0;
  const session = {
    snapshot: () => ({ wait: 'title' }),
    tick: () => { tickCalls += 1; },
  };
  let enteredMap = null;
  const scope = {
    canvas: { dataset: {} },
    Date: { now: () => 1000 },
    Math,
    rop2FrameLastSample: 0,
    rop2GameStarted: false,
    installRoP2DefaultFrameRate: () => {},
    rop2Status: () => {},
    ensureRoP2TimerArt: async () => ({}),
    importRoP2RunRecord: () => {},
    rop2VmFn: (name) => session[name],
    rop2: {
      session,
      enterScene: (mapId) => { enteredMap = mapId; },
    },
  };
  const body = `${extractFunction(APP_SRC, 'applyRoP2RunLanding')}\nreturn applyRoP2RunLanding;`;
  const fn = new Function('scope', `with (scope) {\n${body}\n}`);
  await fn(scope)({ run: { mapId: 24, timerRemainingMs: 0 } }, {});
  assert.equal(enteredMap, 24, 'entered scene 24');
  assert.equal(tickCalls, 0, 'applyRoP2RunLanding does not execute tick(0) when landing wait is title');
});

test('S07-V03 host: Continue paints banner steps 0..24 on callbacks 1..25, frees while busy on 26, and resumes on 27', async () => {
  const storage = makeMemoryStorage();
  const seed = await createLoaderHandoffRig({ storage });
  seed.boot.enterScene(seed.boot.pack2.scenario.firstSceneId);
  const s = seed.session;
  for (let frames = 0; frames < 4000; frames += 1) {
    const snap = s.snapshot();
    if (snap.wait === null && !(snap.queue?.length) && !s.funcQueue?.length) break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') s.dismissPopup();
    s.tick(50);
  }
  assert.ok(seed.saves.saveRun(), 'saved opening run');

  const cont = await createLoaderHandoffRig({ storage });
  const painted = [];
  const orig = cont.boot.renderRoom;
  cont.boot.renderRoom = async (...args) => {
    const before = cont.session.game.titleBannerStep;
    const r = await orig(...args);
    painted.push({ before, paint: r.title?.step ?? null, post: cont.session.game.titleBannerStep });
    return r;
  };

  cont.advanceToStartMenu();
  cont.title.handleKey('OK'); // Select Continue
  cont.title.handleKey('OK'); // Confirm Yes

  const callbacks = [];
  for (let n = 1; n <= 28; n += 1) {
    const last = painted.length;
    await cont.stepCallback();
    callbacks.push({
      n,
      step: cont.session.game.titleBannerStep,
      wait: cont.session.wait,
      state: cont.scope.canvas.dataset.rop2State,
      painted: painted.slice(last),
    });
  }

  // Callback 1 (loader callback): paints step 0, wait is 'title'
  assert.equal(callbacks[0].painted.length, 1, 'callback 1 painted');
  assert.equal(callbacks[0].painted[0].paint, 0, 'callback 1 paints step 0');
  assert.equal(callbacks[0].step, 0, 'callback 1 post-render banner step is 0');
  assert.equal(callbacks[0].wait, 'title', 'callback 1 wait is title');

  // Callbacks 2..25: paint steps 1..24, wait is 'title'
  for (let i = 1; i < 25; i += 1) {
    const cb = callbacks[i];
    assert.equal(cb.painted.length, 1, `callback ${cb.n} painted`);
    assert.equal(cb.painted[0].paint, i, `callback ${cb.n} paints step ${i}`);
    assert.equal(cb.step, i, `callback ${cb.n} banner step is ${i}`);
    assert.equal(cb.wait, 'title', `callback ${cb.n} wait is title`);
  }

  // Callback 26: step frees to -1, paints nothing, still busy (wait: 'title')
  assert.equal(callbacks[25].step, -1, 'callback 26 freed banner to -1');
  assert.equal(callbacks[25].painted[0].paint, null, 'callback 26 does not paint banner');
  assert.equal(callbacks[25].wait, 'title', 'callback 26 remains busy on title wait');

  // Callback 27: tick sees -1 (high bit set), clears wait and resumes script to idle
  assert.equal(callbacks[26].wait, null, 'callback 27 clears wait');
  assert.equal(callbacks[26].state, 'idle', 'callback 27 resumes script to idle');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
