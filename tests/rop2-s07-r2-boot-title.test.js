/** Pack-2 Surface S07 (Round 2): boot, loading, logos and title parity tests.
 *
 *  Each test pins a verified native rule from libroomofprey2.arm32 /
 *  libmidas_bridge.so against the real host and adapter production paths.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { createRoP2AudioAdapter } from '../src/ui/rop2/host/audio.js';
import { resolveRoP2InstalledElementOwner } from '../src/ui/rop2/host/index.js';
import { paintRoP2HostBackdrop, paintRoP2HostCancel, paintRoP2HostSubTitle } from '../src/ui/rop2/host/backdrop.js';
import { ROP2_DRAW_BACK, rop2DrawBackStep } from '../src/render/rop2/menu.js';
import { ROP2_CASH_OFFLINE } from '../src/render/rop2/title.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { decodePng } from '../tools/rop-audit/rop1-parity-evidence.mjs';
import { createRoP2Options, synchOptions } from '../src/game/rop2/options.js';
import { extendRoP2State, setSwitchListUpChar } from '../src/game/rop2/state2.js';
import {
  ROP2_OPTMENU,
  describeRoP2NetManageDraw,
  describeRoP2OptMenuDraw,
  validateRoP2SecondaryAssets,
} from '../src/render/rop2/secondary.js';
import {
  getRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  installRoP2MenuFrameRate,
  installRoP2NetFrameRate,
  setRoP2DefaultFrameSliceMs,
  setRoP2FrameSliceMs,
  setRoP2NetworkCadence,
  stageRoP2FrameRateIntent,
} from '../src/game/rop2/cadence.js';

const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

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

  const curAppSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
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
  const curAppSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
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
  const curAppSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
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
  const curAppSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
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
test('S07-13: pre-game CharMenu visibility resume arms released title BGM 0 and plays on second CheckAndPlayBGM', () => {
  const curAppSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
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
  const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
  const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
  const rawSprites = spritesJson?.raw?.sprites ?? spritesJson?.sprites ?? [];
  const imageById = new Map(manifest.images.map((img) => [img.id, img]));
  const recordByName = new Map(manifest.records.map((rec) => [rec.name, rec]));

  let activeWideTag = 'prim565';
  const pngCache = new Map();
  function decodeAssetImage(img, tag, child) {
    let rawPx = pngCache.get(img.id);
    if (!rawPx) {
      const pngPath = new URL(`../public${img.src}`, import.meta.url);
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
