/** RoP2 host title and menu frame cadence (MyTimer) tests.
 *
 * Native ground (libroomofprey2.arm32):
 * - MyTimer_setFrameRateMenu @0x68b4c: mov r0, #0x14 (20fps -> 50ms)
 * - MyTimer_setFrameRateNet @0x68b58: mov r0, #5 (5fps -> 200ms)
 * - MyTimer_setTimer @0x68c04 / @0x68c50: tail branches (`b #0x68b4c`) to menu rate (50ms)
 * - Network_Close @0x693dc: tail branches (`b #0x68b4c`) to menu rate (50ms)
 * - Network_Connect @0x6a000: calls MyTimer_setFrameRateNet @0x68b58 (200ms)
 * - LoadFrame loadWhat-5 @0x46354 / EventMgr_tickEvent @0x3fad0: returns to main menu
 *   under MenuFrame_OnMsgOpen which runs at menu rate (50ms).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

import {
  getRoP2FrameSliceMs, getRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs, setRoP2DefaultFrameSliceMs,
  stageRoP2FrameRateIntent, installRoP2DefaultFrameRate,
  installRoP2MenuFrameRate, installRoP2NetFrameRate, setRoP2NetworkCadence,
} from '../src/game/rop2/cadence.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { makeFrameClock } from '../src/ui/rop2/host/contract.js';
import { ROP2_NET_CONNECTING, ROP2_MAIN_MENU_ROWS } from '../src/render/rop2/title.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', import.meta.url));
const u32 = (va) => BIN.readUInt32LE(va);
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));

/* ---------------- 1. Native ARM disassembly anchors ---------------- */

test('S07-01 native words: MyTimer menu and net frame rate setters', () => {
  // MyTimer_setFrameRateMenu @0x68b4c: mov r0, #0x14 (20fps)
  assert.equal(u32(0x68b4c), 0xe3a00014, 'mov r0, #0x14 in MyTimer_setFrameRateMenu');
  // MyTimer_setFrameRateNet @0x68b58: mov r0, #5 (5fps)
  assert.equal(u32(0x68b58), 0xe3a00005, 'mov r0, #5 in MyTimer_setFrameRateNet');
  // MyTimer_setTimer @0x68c50: b #0x68b4c (tail call MyTimer_setFrameRateMenu)
  assert.equal(u32(0x68c50), 0xeaffffbd, 'b MyTimer_setFrameRateMenu in MyTimer_setTimer');
  // Network_Close @0x693dc: b #0x68b4c
  assert.equal(u32(0x693dc), 0xeafffdda, 'b MyTimer_setFrameRateMenu in Network_Close');
  // Network_Connect @0x6a000: bl #0x68b58
  assert.equal(u32(0x6a000), 0xebfffad4, 'bl MyTimer_setFrameRateNet in Network_Connect');
});

/* ---------------- 2. Cadence module transitions ---------------- */

test('S07-01 cadence module: installMenu and installNet switch live quantum', () => {
  try {
    assert.equal(installRoP2MenuFrameRate(), 50);
    assert.equal(getRoP2FrameSliceMs(), 50);

    assert.equal(installRoP2NetFrameRate(), 200);
    assert.equal(getRoP2FrameSliceMs(), 200);

    assert.equal(installRoP2MenuFrameRate(), 50);
    assert.equal(getRoP2FrameSliceMs(), 50);
  } finally {
    setRoP2DefaultFrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

/* ---------------- 3. Real app callbacks: persistence + Connect/Close windows ---------------- */

const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const appAst = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module' });

function sliceDeclaration(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if ((node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression') && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  appAst.body.forEach(walk);
  return found ? appSrc.slice(found.start, found.end) : null;
}

/** The `titleOnPhase(phase) { ... }` method of the rop2Session object. */
function sliceObjectMethod(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'Property' && node.key?.name === name && node.value?.type === 'FunctionExpression') found = node.value;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  appAst.body.forEach(walk);
  return found ? appSrc.slice(found.start, found.end) : null;
}

function makeTitleOnPhase() {
  const body = sliceObjectMethod('titleOnPhase');
  assert.ok(body, 'rop2Session.titleOnPhase parses');
  const audio = [];
  const scope = {
    canvas: { dataset: {} },
    rop2Host: {
      audio: { handle: (e) => audio.push(e) },
      saves: { reloadTitleRun: () => {} },
    },
    rop2: { session: {} },
  };
  const fn = new Function('scope', `with (scope) { return function ${body}; }`)(scope);
  return { fn, audio };
}

test('S07-01 title/menu phases install no rate: the live quantum persists (native census)', () => {
  const { fn } = makeTitleOnPhase();
  try {
    setRoP2FrameSliceMs(50);
    fn('title');
    assert.equal(getRoP2FrameSliceMs(), 50, 'boot title keeps the onStartApp 50 ms');
    fn('menu');
    assert.equal(getRoP2FrameSliceMs(), 50, 'MenuFrame_OnMsgOpen installs nothing');
    fn('net');
    assert.equal(getRoP2FrameSliceMs(), 50, 'NetMenu_OnMsgOpen installs no 200 ms rate');

    // After a run the title keeps the gameplay default (LoadFrame lw5 calls
    // no setter); the same is true for every title sub-menu.
    setRoP2FrameSliceMs(142);
    fn('title');
    fn('menu');
    fn('start');
    fn('help');
    fn('net');
    fn('cash');
    assert.equal(getRoP2FrameSliceMs(), 142, 'returning to title/menus preserves the gameplay 142 ms');
  } finally {
    setRoP2NetworkCadence(false);
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

test('S07-01 network Connect/Close windows: 200 ms only between state-2 entry and exit', () => {
  const apply = sliceDeclaration('rop2ApplyNetworkCadence');
  assert.ok(apply, 'rop2ApplyNetworkCadence parses');
  const run = new Function('scope', `with (scope) {
${apply}
return rop2ApplyNetworkCadence;
}`)({
    setRoP2NetworkCadence, installRoP2NetFrameRate, installRoP2MenuFrameRate,
  });
  try {
    installRoP2DefaultFrameRate();
    setRoP2FrameSliceMs(50);
    assert.equal(run(true), undefined);
    assert.equal(getRoP2FrameSliceMs(), 200, 'Network_Connect @0x6a000 -> setFrameRateNet (200 ms)');
    assert.equal(run(false), undefined);
    assert.equal(getRoP2FrameSliceMs(), 50, 'Network_Close @0x693dc -> setFrameRateMenu (50 ms)');

    // The retry popup / consent screens never hold 5 fps: only the attempt.
    setRoP2FrameSliceMs(142);
    assert.equal(run(false), undefined);
    assert.equal(getRoP2FrameSliceMs(), 50, 'a Close lands on the menu rate even after a run');
  } finally {
    setRoP2NetworkCadence(false);
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

test('P2L3-R04: a touch that closes the notebook restores the gameplay rate', async () => {
  const body = sliceDeclaration('rop2MenuTouchFrame');
  assert.ok(body, 'rop2MenuTouchFrame parses');
  const menu = {
    open: true,
    isOpen() { return this.open; },
    touch() { this.open = false; return { verdict: 'close', intent: null }; },
  };
  let installs = 0;
  const audio = [];
  const scope = {
    rop2Menu: menu,
    rop2MenuTouchBusy: false,
    executeRoP2MenuIntent: async () => {},
    rop2GameStarted: true,
    installRoP2DefaultFrameRate: () => { installs += 1; },
    rop2Host: { audio: { handle: (e) => audio.push(e) } },
    renderRoP2MenuFrame: async () => {},
    canvas: { dataset: {} },
  };
  const run = new Function('scope', `with (scope) {
${body}
return rop2MenuTouchFrame;
}`)(scope);
  await run(10, 10);
  assert.equal(menu.open, false, 'the touched close left the notebook');
  assert.equal(installs, 1, 'GameMenu_Close @0x4997c -> GameFrame_SetElementFunc @0x43304 -> setFrameRateDefault');
  assert.ok(audio.some((e) => e.type === 'gameFrameSetElement'), 'the element handoff also runs');
});

test('S07-01 a gameplay rate persists across notebook/QuickMenu/title returns', () => {
  try {
    stageRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 7, periodMs: 142 });
    installRoP2DefaultFrameRate();
    assert.equal(getRoP2FrameSliceMs(), 142, 'gameplay runs at 142ms');
    // These functions no longer install a menu rate (native call census:
    // only setTimer/Network_Close/setFrameRateDefault reach a setter).
    for (const name of ['rop2OpenQuickMenu', 'openRoP2NativeMenu', 'openRoP2SelectMenuOverSelect', 'rop2ReturnToMainMenu']) {
      const body = sliceDeclaration(name);
      assert.ok(body, `${name} parses`);
      assert.ok(!/installRoP2MenuFrameRate\(/.test(body), `${name} installs no menu rate`);
      assert.ok(!/installRoP2NetFrameRate\(/.test(body), `${name} installs no net rate`);
    }
    assert.equal(getRoP2FrameSliceMs(), 142, 'the live gameplay rate is untouched');
    assert.equal(getRoP2DefaultFrameSliceMs(), 142, 'staged gameplay default preserved');
  } finally {
    setRoP2DefaultFrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

/* ---------------- 5. Pump-level simulation of net cadence ---------------- */

test('S07-01 pump simulation: 1000ms under net cadence (200ms) runs exactly 5 slices', () => {
  try {
    installRoP2NetFrameRate();
    assert.equal(getRoP2FrameSliceMs(), 200);

    let slicesRun = 0;
    const connCells = [];
    let connCell = 0;

    // Simulate pump slice execution over 1000ms wall time
    const sliceMs = getRoP2FrameSliceMs();
    assert.equal(sliceMs, 200);

    let pumpCarry = 0;
    const totalWallMs = 1000;
    pumpCarry += totalWallMs;

    while (pumpCarry >= sliceMs) {
      pumpCarry -= sliceMs;
      slicesRun += 1;
      connCell = (connCell + 1) % ROP2_NET_CONNECTING.cells;
      connCells.push(connCell);
    }

    assert.equal(slicesRun, 5, 'exactly 5 slices run in 1000ms at 200ms cadence (5fps)');
    assert.deepEqual(connCells, [1, 2, 3, 0, 1], 'connCell advances 5 times matching native 200ms cadence');
  } finally {
    setRoP2DefaultFrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

/* ---------------- 6. AST check: only boot + Network_Close install a rate ---------------- */

test('S07-01 app.js wiring: boot installs menu; Network_Close restores it; no menu-entry installs', () => {
  const menuCalls = (appSrc.match(/installRoP2MenuFrameRate\(\)/g) || []).length;
  assert.equal(menuCalls, 2, 'boot (onStartApp setTimer) + Network_Close only');
  const netCalls = (appSrc.match(/installRoP2NetFrameRate\(\)/g) || []).length;
  assert.equal(netCalls, 1, 'Network_Connect only (inside rop2ApplyNetworkCadence)');
  const apply = sliceDeclaration('rop2ApplyNetworkCadence');
  assert.ok(apply && apply.includes('installRoP2NetFrameRate()') && apply.includes('installRoP2MenuFrameRate()'),
    'the network edge helper owns both installs');
});

/* ---------------- 7. Adapter-level Connect/Cancel/Close edges ---------------- */

test('P2L3:P2L3-INT-01 R06: netCancel restores menu cadence on CLR and touch cancel', () => {
  const apply = sliceDeclaration('rop2ApplyNetworkCadence');
  assert.ok(apply, 'rop2ApplyNetworkCadence parses');
  const applyFn = new Function('scope', `with (scope) {
${apply}
return rop2ApplyNetworkCadence;
}`)({ setRoP2NetworkCadence, installRoP2NetFrameRate, installRoP2MenuFrameRate });

  const ROW = (i) => ({ x: ROP2_MAIN_MENU_ROWS[i].origin.x, y: ROP2_MAIN_MENU_ROWS[i].origin.y });

  try {
    // 1. CLR cancel restores 50 ms and clears networkPeriod
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();

    const hostCtx = {
      networkCadence: (on) => applyFn(on),
      now: () => 1000,
      assets: () => ({}),
      content: () => content,
      session: {
        titleActivate: () => {}, titleHasSave: () => false, titleOnPhase: () => {},
        titleCashOwned: () => ({ keywordKey: false, profileKey: false }),
      },
    };
    const adapter = createRoP2TitleAdapter(hostCtx);
    adapter.mount();

    for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
    if (adapter.status().phase !== 'menu') adapter.tick(50);
    const { x, y } = ROW(3); // 'network' row
    adapter.handlePointer(x, y);
    adapter.tick(50);
    assert.equal(adapter.handlePointer(x, y), 'activate-net-menu');
    adapter.tick(50);
    assert.equal(adapter.status().phase, 'net');
    assert.equal(adapter.handleKey('right'), 'move'); // consent -> 예
    assert.equal(adapter.handleKey('OK'), 'net-attempt');
    assert.equal(adapter.status().net.netState, 2);
    assert.equal(getRoP2FrameSliceMs(), 200, 'connecting sets 200 ms cadence');

    // CLR cancel: Network_Close @0x693dc restores 50 ms menu cadence
    assert.equal(adapter.handleKey('CLR'), 'net-cancel');
    assert.equal(adapter.status().net.netState, 1, 'lands on retry popup');
    assert.equal(getRoP2FrameSliceMs(), 50, 'CLR cancel restores 50 ms menu cadence');

    const defaultRate = getRoP2DefaultFrameSliceMs();
    installRoP2DefaultFrameRate();
    assert.equal(getRoP2FrameSliceMs(), defaultRate, 'back to the default after installRoP2DefaultFrameRate()');

    // 2. Touch cancel control restores 50 ms and clears networkPeriod
    assert.equal(adapter.handleKey('OK'), 'net-retry');
    assert.equal(adapter.status().net.netState, 2);
    assert.equal(getRoP2FrameSliceMs(), 200, 'retry sets 200 ms cadence');

    // Tap the cancel button (zone in secondaryCancelZoneAt: 190..240, 370..400)
    assert.equal(adapter.handlePointer(200, 380), 'latched');
    adapter.tick(200); // NetMenu_Render dispatches pending point (5 fps connecting frame)
    assert.equal(adapter.status().net.netState, 1, 'touch cancel lands on retry popup');
    assert.equal(getRoP2FrameSliceMs(), 50, 'touch cancel restores 50 ms menu cadence');

    installRoP2DefaultFrameRate();
    assert.equal(getRoP2FrameSliceMs(), defaultRate, 'back to the default after installRoP2DefaultFrameRate()');
  } finally {
    setRoP2NetworkCadence(false);
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

test('P2L3e-INT-01 R1-01: title adapter with gameTickMs: 142 restores fixed 50 ms menu cadence on net exits (timeout/cancel/hide/dismiss)', () => {
  // Native: MyTimer_setFrameRateMenu @0x68b4c is a FIXED 20 fps (mov r0, #0x14) = 50 ms.
  // Network_Close @0x693dc (and Network_Error @0x693ec tail) only restores that fixed rate (0x68b4c).
  // The saved option speed (e.g. 142 ms / 7 fps) is applied only during gameplay
  // by GameFrame_SetElementFunc -> MyTimer_setFrameRateDefault @0x68b2c.
  // When ctx.gameTickMs is set to a gameplay period (e.g. 142), title adapter frame clock
  // must restore fixed 50 ms (ROP2_HOST_TICK_MS) on leaving the net connecting / retry screens.
  let currentTime = 1000;
  const makeAdapter = () => {
    currentTime = 1000;
    const hostCtx = {
      gameTickMs: 142,
      gameplayCadence: () => 50,
      now: () => currentTime,
      assets: () => ({}),
      content: () => content,
      session: {
        titleActivate: () => {},
        titleHasSave: () => false,
        titleOnPhase: () => {},
        titleCashOwned: () => ({ keywordKey: false, profileKey: false }),
      },
    };
    const adapter = createRoP2TitleAdapter(hostCtx);
    adapter.mount();
    for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
    if (adapter.status().phase !== 'menu') adapter.tick(50);
    // Enter network sub-surface from main menu (row 3 at 122, 204)
    adapter.handlePointer(122, 204);
    adapter.tick(50);
    adapter.handlePointer(122, 204);
    adapter.tick(50);
    assert.equal(adapter.status().phase, 'net');
    return adapter;
  };

  // 1. Cancel via CLR: Network_Close @0x693dc restores 50 ms menu cadence
  {
    const adapter = makeAdapter();
    adapter.handleKey('right'); // consent -> 예
    adapter.handleKey('OK'); // -> connecting (state 2)
    assert.equal(adapter.status().net.netState, 2);
    assert.equal(adapter.handleKey('CLR'), 'net-cancel');
    assert.equal(adapter.status().net.netState, 1, 'CLR cancel lands on retry popup');
    let frames = 0;
    for (let i = 0; i < 20; i += 1) frames += adapter.tick(50);
    assert.equal(frames, 20, '20x50ms ticks advance exactly 20 frames (50 ms cadence, not 142 ms)');
    assert.equal(adapter.tick(50), 1, 'subsequent 50 ms tick advances exactly 1 frame');
  }

  // 2. Offline timeout (> 60000 ms wall time, Network_CheckConnTime @0x6978c -> state 1)
  {
    const adapter = makeAdapter();
    adapter.handleKey('right');
    adapter.handleKey('OK');
    assert.equal(adapter.status().net.netState, 2);
    currentTime += 61000;
    adapter.tick(200); // offline timeout fires during tick
    assert.equal(adapter.status().net.netState, 1, 'timeout lands on retry popup');
    let frames = 0;
    for (let i = 0; i < 20; i += 1) frames += adapter.tick(50);
    assert.equal(frames, 20, '20x50ms ticks advance exactly 20 frames after timeout');
    assert.equal(adapter.tick(50), 1, 'subsequent 50 ms tick advances exactly 1 frame');
  }

  // 3. Hide notify / networkHide (NetMenu_HideNotify @0x6aae8 -> Network_Error -> state 1)
  {
    const adapter = makeAdapter();
    adapter.handleKey('right');
    adapter.handleKey('OK');
    assert.equal(adapter.status().net.netState, 2);
    assert.equal(adapter.networkHide(), true);
    assert.equal(adapter.status().net.netState, 1, 'hide lands on retry popup');
    let frames = 0;
    for (let i = 0; i < 20; i += 1) frames += adapter.tick(50);
    assert.equal(frames, 20, '20x50ms ticks advance exactly 20 frames after hide');
    assert.equal(adapter.tick(50), 1, 'subsequent 50 ms tick advances exactly 1 frame');
  }

  // 4. Dismiss via CLR from net consent popup to menu (dismiss -> backToMenu)
  {
    const adapter = makeAdapter();
    assert.equal(adapter.dismiss(), true);
    assert.equal(adapter.status().phase, 'menu');
    let frames = 0;
    for (let i = 0; i < 20; i += 1) frames += adapter.tick(50);
    assert.equal(frames, 20, '20x50ms ticks advance exactly 20 frames after dismiss to menu');
    assert.equal(adapter.tick(50), 1, 'subsequent 50 ms tick advances exactly 1 frame');
  }
});

test('S07-01 title and Collection hub advance exactly 1 frame per slice under custom speed', () => {
  try {
    for (const period of [52, 76, 100, 142, 200]) {
      setRoP2FrameSliceMs(period);
      const clock = makeFrameClock({ gameTickMs: 50 });
      const hostCtx = {
        gameTickMs: 50,
        gameplayCadence: () => getRoP2FrameSliceMs(),
        frameClock: clock,
        assets: () => ({}),
        content: () => content,
        session: null,
      };
      const title = createRoP2TitleAdapter(hostCtx);
      title.mount({ splash: true });
      for (let s = 0; s < 5; s++) {
        const start = title.status().splashFrame ?? 0;
        title.tick(period);
        assert.equal((title.status().splashFrame ?? 0) - start, 1, `title advances 1 frame per ${period}ms slice`);
      }

      const hub = createRoP2CollectionHubAdapter(hostCtx);
      hub.mount();
      for (let s = 0; s < 5; s++) {
        const priorFrames = clock.frames;
        hub.tick(period);
        assert.equal(clock.frames - priorFrames, 1, `hub advances 1 frame per ${period}ms slice`);
      }
    }
  } finally {
    setRoP2DefaultFrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

test('S07-01 notebook and options NetMenu wire to rop2ApplyNetworkCadence', () => {
  const freshAppSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.ok(!freshAppSrc.includes('networkCadence: (on) => setRoP2NetworkCadence(on)'),
    'in-game menu networkCadence uses rop2ApplyNetworkCadence');
  assert.ok(freshAppSrc.includes('networkCadence: (on) => rop2ApplyNetworkCadence(on)'),
    'in-game menu networkCadence wired to rop2ApplyNetworkCadence');
  assert.ok(!freshAppSrc.includes('if (r.state.netState !== 24) setRoP2NetworkCadence(false)'),
    'state-24 exit in gameSlice uses rop2ApplyNetworkCadence');
  assert.ok(freshAppSrc.includes('if (r.state.netState !== 24) rop2ApplyNetworkCadence(false)'),
    'state-24 exit wired to rop2ApplyNetworkCadence');
});

test('S07-01 closeRoP2TitleOptions: plain close preserves live cadence; state-24 close restores 50 ms', () => {
  const closeBody = sliceDeclaration('closeRoP2TitleOptions');
  assert.ok(closeBody, 'closeRoP2TitleOptions parses');
  const applyBody = sliceDeclaration('rop2ApplyNetworkCadence');
  assert.ok(applyBody, 'rop2ApplyNetworkCadence parses');

  const makeScope = (optOverlay) => {
    let optState = optOverlay;
    const canvas = { dataset: {} };
    const audio = [];
    const mounted = [];
    const scope = {
      get rop2OptOverlay() { return optState; },
      set rop2OptOverlay(v) { optState = v; },
      rop2ApplyNetworkCadence: null,
      setRoP2NetworkCadence,
      installRoP2NetFrameRate,
      installRoP2MenuFrameRate,
      ifChangeThenSave: () => ({ changed: false }),
      persistRoP2Profile: () => {},
      canvas,
      rop2Host: {
        audio: { handle: (e) => audio.push(e) },
        title: {
          mount: (opts) => mounted.push(opts),
          paint: () => {},
        },
      },
    };
    const applyFn = new Function('scope', `with (scope) {\n${applyBody}\nreturn rop2ApplyNetworkCadence;\n}`)(scope);
    scope.rop2ApplyNetworkCadence = applyFn;
    const closeFn = new Function('scope', `with (scope) {\n${closeBody}\nreturn closeRoP2TitleOptions;\n}`)(scope);
    return { closeFn, scope };
  };

  try {
    // 1. Plain options close: live period (persisted 142 ms after a run) must be preserved
    setRoP2FrameSliceMs(142);
    const plain = makeScope({ state: { speed: 0 } });
    plain.closeFn();
    assert.equal(getRoP2FrameSliceMs(), 142, 'plain title Options close preserves persisted 142 ms cadence');

    // 2. State-24 (SMS connecting) close: Network_Close @0x693dc restores 50 ms menu cadence
    setRoP2FrameSliceMs(200);
    const netConnecting = makeScope({ state: { speed: 0 }, netmanage: { netState: 24 } });
    netConnecting.closeFn();
    assert.equal(getRoP2FrameSliceMs(), 50, 'state-24 close restores 50 ms menu cadence via rop2ApplyNetworkCadence');
  } finally {
    setRoP2NetworkCadence(false);
    setRoP2FrameSliceMs(50);
    installRoP2DefaultFrameRate();
  }
});

