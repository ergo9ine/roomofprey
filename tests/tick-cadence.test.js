/** Tick cadence: owner ticks fire at the native period, not the next display frame.
 *
 * Native basis (`.analysis/claude/ref-opencode/native-gameover-cadence-timer-resolved.txt`,
 * disassembled from the APK guest binary):
 * - MyTimer_setFrameRate 0x566e8 stores 1000/fps as the tick period
 *   (default 18 fps -> 55 ms; option rows 6/10/14/18/22 via
 *   MyTimer_changeDefaultFps 0x56720; 20 fps/50 ms menu via
 *   MyTimer_setFrameRateMenu 0x56760).
 * - MyTimer_setTimerAfterPaint 0x56778 re-arms period-(now-tickStart) with
 *   a 30 ms floor (`cmp r6, #0x1e` at 0x567dc, floor at 0x567e4-0x567ec),
 *   so consecutive native tick starts are exactly one period apart.
 *
 * `src/app.js` boots on import (real DOM/fetch side effects), so it cannot
 * be imported here. Like `tests/native-quicksave-done-retry.test.js`, this
 * file extracts the ACTUAL production `nextTickAnchor` body from
 * `src/app.js` via AST (fail closed on missing/ambiguous binding) and
 * executes it: unit values, 60 Hz rAF-timestamp simulations at the real
 * game/menu/option periods, and the stall policy. Wiring (frameLoop + both
 * terminal owners call the helper at their due-tick anchors) is enforced by
 * fail-closed AST checks on the production source. No `.analysis` imports.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GAME_TICK_MS } from '../src/render/scene.js';
import { TITLE_CADENCE_MS } from '../src/render/title.js';
import { SPLASH_CADENCE_MS } from '../src/ui/native-startup-splash.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function unwrap(node) {
  return node?.type === 'ExportNamedDeclaration' ? node.declaration : node;
}
function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (node.type) fn(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, fn));
    else if (value && typeof value === 'object') walk(value, fn);
  }
}
function functionMap(source) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  const map = new Map();
  for (const item of ast.body) {
    const node = unwrap(item);
    if (node?.type === 'FunctionDeclaration' && node.id?.name) {
      if (map.has(node.id.name)) throw new Error(`ambiguous source function ${node.id.name}`);
      map.set(node.id.name, node);
    }
  }
  return { ast, map };
}

const { ast, map } = functionMap(appSource);
const helperNode = map.get('nextTickAnchor');
assert.ok(helperNode, 'missing actual source nextTickAnchor: fail closed, no guessed fallback');
assert.equal(helperNode.params.length, 3, 'nextTickAnchor(lastTick, now, period) shape');
const helperCode = appSource.slice(helperNode.start, helperNode.end);
assert.match(
  appSource.slice(Math.max(0, helperNode.start - 16), helperNode.start) + helperCode.slice(0, 32),
  /export\s+function\s+nextTickAnchor/,
  'helper is exported from src/app.js',
);

const context = vm.createContext({});
vm.runInContext(`${helperCode}`, context);
const anchor = (lastTick, now, period) => vm.runInContext(
  `nextTickAnchor(${JSON.stringify(lastTick)}, ${JSON.stringify(now)}, ${JSON.stringify(period)})`,
  context,
);

// Production periods are untouched by this package.
assert.equal(GAME_TICK_MS, 55, 'default game tick stays 55 ms (18 fps)');
assert.equal(TITLE_CADENCE_MS, 50, 'title cadence stays 50 ms');
assert.equal(SPLASH_CADENCE_MS, 50, 'splash cadence stays 50 ms');

test('phase is preserved: due tick advances one period, not to the rAF stamp', () => {
  // 60 Hz frame lands at 66.667 ms; the 55 ms tick must anchor at 55 ms.
  assert.equal(anchor(0, 66.66666666666667, 55), 55);
  assert.equal(anchor(55, 116.66666666666667, 55), 110);
  assert.equal(anchor(110, 166.66666666666669, 55), 165);
});

test('a stall advances at most one step: anchor clamps to now + 30 - period', () => {
  // 2 s hidden-tab stall: exactly one period of debt is preserved with 30ms floor.
  // move-back-means: native MyTimer_setTimerAfterPaint 0x567dc cmp r6,#0x1e; 0x567e4 mov r6,#0x1e
  assert.equal(anchor(0, 2000, 55), 1975);
  // move-back-means: native MyTimer_setTimerAfterPaint 0x567dc cmp r6,#0x1e; 0x567e4 mov r6,#0x1e
  assert.equal(anchor(100, 5000, 50), 4980);
});

test('invalid clocks and periods fail closed, uninitialised clock passes through', () => {
  assert.equal(anchor(0, 0, 55), 55, 'zero-distance anchor advances one period');
  assert.equal(anchor(NaN, 1234, 55), 1234, 'uninitialised clock passes the stamp through');
  // Thrown from the vm realm: assert on the error identity, not instanceof.
  assert.throws(() => anchor(0, 100, 0), /tick period must be positive/);
  assert.throws(() => anchor(0, 100, -5), /tick period must be positive/);
});

/** Drive the exact production gate+anchor pattern at 60 Hz rAF timestamps. */
function simulateRate(period, seconds = 10) {
  const step = 50 / 3; // 16.667 ms display quantum
  const frames = Math.round((seconds * 1000) / step);
  let last = 0;
  let ticks = 0;
  for (let k = 1; k <= frames; k += 1) {
    const now = k * step;
    if (now - last < period) continue; // production due gate
    last = anchor(last, now, period); // production re-anchor
    ticks += 1;
  }
  return ticks / seconds;
}

test('55 ms game tick yields ~18.2 ticks/s at 60 Hz (not 15.0)', () => {
  const rate = simulateRate(55);
  assert.ok(rate >= 17.5 && rate <= 19, `game rate ${rate}/s near native 18.2/s`);
});

test('50 ms menu/title/splash cadence yields 20 ticks/s at 60 Hz', () => {
  const rate = simulateRate(50);
  assert.ok(rate >= 19.5 && rate <= 20.5, `menu rate ${rate}/s near native 20/s`);
});

test('45 ms option row yields ~22.2 ticks/s at 60 Hz (not a 50 ms multiple)', () => {
  const rate = simulateRate(45);
  assert.ok(rate >= 21.5 && rate <= 23, `fast rate ${rate}/s near native 22.2/s`);
});

test('pre-fix policy reference: stamping the rAF timestamp rounds 55 ms up to 66.7 ms', () => {
  // Documents what the old `lastTick = now` re-anchor cost: 15.0/s.
  const step = 50 / 3;
  const frames = Math.round(10000 / step);
  let last = 0;
  let ticks = 0;
  for (let k = 1; k <= frames; k += 1) {
    const now = k * step;
    if (now - last < 55) continue;
    last = now; // pre-fix re-anchor (rounded up to the display frame)
    ticks += 1;
  }
  assert.ok(ticks / 10 < 16, `old policy gives ${ticks / 10}/s (must stay below the fixed ~18.2/s)`);
});

test('a 2 s stall yields exactly one tick on wake (no catch-up burst)', () => {
  const step = 50 / 3;
  let last = 0;
  let now = 0;
  // Steady state first.
  for (let k = 1; k <= 30; k += 1) {
    now = k * step;
    if (now - last < 55) continue;
    last = anchor(last, now, 55);
  }
  // Hidden-tab stall: clock jumps 2 s; the wake frame fires exactly one tick.
  now += 2000;
  let wakeTicks = 0;
  if (now - last >= 55) {
    last = anchor(last, now, 55);
    wakeTicks += 1;
  }
  // move-back-means: native MyTimer_setTimerAfterPaint 0x567dc cmp r6,#0x1e; 0x567e4 mov r6,#0x1e
  assert.equal(last, now + 30 - 55, 'stall debt is at most one period with 30ms floor');
});

function foregroundTitleFixture({ packId = 1, screen = 'title', gameTickMs = GAME_TICK_MS } = {}) {
  const calls = { paints: 0, pause: 0, resume: 0 };
  const c = vm.createContext({
    appHidden: false, screen, GAME_PACK: { id: packId }, clock: 103685,
    lastTick: 103630, lastPlaytimeTick: 103630, gameFrame: 14, titleFrame: 0,
    session: { gamePack: { id: packId }, snapshot: () => ({ wait: null }) }, mg: null, pendingAppTimerResume: null, gameTickMs,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    lastSnap: { wait: null },
    timerRun: { running: screen === 'game', remainingMs: 299395, endsAt: 403080, minutes: 5 },
    TITLE_CADENCE_MS, TITLE_FRAME_COUNT: 96, request: 1,
    Date: { now: () => c.clock }, gameTouchClock: () => c.clock,
    pauseTimer: () => {
      calls.pause += 1;
      if (c.timerRun.running) c.timerRun = { ...c.timerRun, running: false };
    },
    resumeTimer: () => { calls.resume += 1; c.timerRun = { ...c.timerRun, running: true }; },
    requestAnimationFrame: () => {}, processNativeTitleContinue: () => false,
    titleMount: { refreshGate() {} }, processNativeTitleDismiss: () => {},
    // MainFrame_ShowNotify 0x4e234 -> MyTimer_setTimer 0x56818 arms 30ms,
    // then MyTimer_setFrameRateMenu 0x56760 selects 20fps. Ranking is closed.
    titleMenu: { state: { view: 'main' } }, secondary: { kind: 'options' }, rankingOverlay: null,
    paintTitleMenuOverlay: async () => { calls.paints += 1; },
    drawTitle: async () => { calls.paints += 1; }, reportError: error => { throw error; },
  });
  for (const name of ['pauseTimerForAppHide', 'resumeTimerAfterAppShow', 'onAppHidden', 'onAppVisible', 'nextTickAnchor', 'frameLoop']) {
    const node = map.get(name);
    assert.ok(node, `missing actual source ${name}`);
    vm.runInContext(appSource.slice(node.start, node.end), c);
  }
  const frame = at => { c.clock = at; c.frameLoop(at); };
  return { c, calls, frame };
}

// timerCB0x56894..0x568d0 completes Render before another Process can run.
test('Pack1 title foreground keeps the native first 30 ms deadline and next 50 ms period', async () => {
  const { c, calls, frame } = foregroundTitleFixture();
  c.onAppHidden(); c.onAppVisible();
  assert.equal(c.lastTick + TITLE_CADENCE_MS, 103715);
  await frame(103705);
  assert.equal(c.gameFrame, 14, 'no Process before the first deadline');
  await frame(103706);
  assert.equal(c.gameFrame, 15, 'the first due RAF runs MainFrame_Process');
  // Approved ROP1-B133 (S21-V01): subsequent steady period-50 deadline is 103756; 103755 waits and 103756 admits.
  await frame(103755);
  assert.equal(c.gameFrame, 15);
  await frame(103756);
  assert.equal(c.gameFrame, 16, 'subsequent menu Process retains its 50 ms period');
  assert.equal(calls.paints, 2);
});

test('overlapping title Show callbacks preserve one deadline and a stall grants one Process', async () => {
  const { c, calls, frame } = foregroundTitleFixture();
  c.onAppHidden(); c.onAppHidden();
  c.onAppVisible();
  const anchor = c.lastTick;
  c.clock += 25;
  c.onAppVisible();
  assert.equal(c.lastTick, anchor, 'duplicate focus/visible cannot postpone the armed deadline');
  await frame(103740);
  assert.equal(c.gameFrame, 15, 'the actual Options packet +55 ms runs its first Process');
  await frame(105740);
  assert.equal(c.gameFrame, 16, 'a long stall grants only one further Process');
  await frame(105740);
  assert.equal(c.gameFrame, 16, 'no catch-up burst at the same stamp');
  assert.equal(calls.pause, 0, 'Title/Options Null Hide does not pause a room gas clock');
});

test('Pack1 room foreground first deadline is30ms for every native option period', () => {
  for (const gameTickMs of [166, 100, 71, 55, 45]) {
    const { c, calls } = foregroundTitleFixture({ screen: 'game', gameTickMs });
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.lastTick + gameTickMs, 103715, `period${gameTickMs} first due is30ms`);
    const anchor = c.lastTick;
    c.clock += 25; c.onAppVisible();
    assert.equal(c.lastTick, anchor, 'duplicate visible cannot defer the first Process');
    assert.equal(calls.resume, 1);
  }
});

// MainFrame_ShowNotify 0x4e234 -> MyTimer_setTimer 0x56818 -> MyTimer_setFrameRateMenu 0x56760
// forces 20fps (50ms) in APK. The port preserves the owner's selected cadence.
test('Approved ROP1-B19 (S06-06): room foreground preserves selected game period instead of reverting to 20fps', () => {
  for (const gameTickMs of [166, 100, 71, 55, 45]) {
    const { c } = foregroundTitleFixture({ screen: 'game', gameTickMs });
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.frameLoop.nativeTimer.period, gameTickMs,
      `expected period ${gameTickMs}ms to be preserved after app resume`);
  }
});

// GMenuFrame_Initialize 0x3b260 installs 50ms. MyTimer_setTimer 0x56864 would
// force that rate on the room too; the port keeps each owner's cadence.
test('Approved ROP1-B19 (S06-06): an open notebook keeps 50ms across hide/show', () => {
  for (const gameTickMs of [71, 55]) {
    const { c } = foregroundTitleFixture({ screen: 'game', gameTickMs });
    c.nativeMenu = { isOpen: () => true };
    c.onAppHidden();
    c.onAppVisible();
    assert.equal(c.frameLoop.nativeTimer.period, 50, `menu stays 50 at speed ${gameTickMs}`);
  }
});

// Taken when resumeTimerAfterAppShow returns before arming scheduledShowTick.
test('Approved ROP1-B19 (S06-06): a game-screen Show fallback keeps the live owner period', () => {
  const menu = foregroundTitleFixture({ screen: 'game', gameTickMs: 71 });
  menu.c.nativeMenu = { isOpen: () => true };
  menu.c.onAppHidden();
  menu.c.request = 99;
  menu.c.frameLoop.nativeTimer = { epoch: 0, busy: false, period: 50 };
  menu.c.onAppVisible();
  assert.equal(menu.c.frameLoop.nativeTimer.period, 50, 'notebook fallback stays 50ms');

  const room = foregroundTitleFixture({ screen: 'game', gameTickMs: 71 });
  room.c.onAppHidden();
  room.c.request = 99;
  room.c.frameLoop.nativeTimer = { epoch: 0, busy: false, period: 71 };
  room.c.onAppVisible();
  assert.equal(room.c.frameLoop.nativeTimer.period, 71, 'room fallback keeps the selected tick');
});

// Native MainFrame_ShowNotify 0x4e234 -> MyTimer_setTimer 0x56818 sets 50ms period in APK;
// approved ROP1-B76 (S19-09) preserves the returning room owner's selected period.
test('Approved ROP1-B76 (S19-09): app resume preserves selected game speed instead of forcing 50ms', () => {
  for (const gameTickMs of [166, 100, 71, 55, 45]) {
    const { c } = foregroundTitleFixture({ screen: 'game', gameTickMs });
    const now = c.clock;
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.frameLoop.nativeTimer.period, gameTickMs, `expected period ${gameTickMs}, not 50ms`);
    // MyTimer_setTimer 0x56848 stores the first callback at now+30.
    assert.equal(c.frameLoop.nativeTimer.deadline, now + 30);
  }
});

// MainFrame_ShowNotify 0x4e234 -> MyTimer_setTimer 0x56864 tail-calls the menu
// rate for every owner. Menu and the new-game loader stay at 50ms; room,
// minimap, minigame, dialogue and any other loader keep the selected period.
test('Approved ROP1-B76 (S19-09): resume period follows the visible owner', () => {
  const cases = [
    { name: 'room', expect: 166 },
    { name: 'minimap', expect: 166, minimap: true },
    { name: 'minigame', expect: 166, mg: { id: 1 } },
    { name: 'dialogue', expect: 166, wait: 'dialogue' },
    { name: 'loader', expect: 166, loader: { kind: 7, reason: 'room' } },
    { name: 'menu', expect: 50, menu: true },
    { name: 'new-game-loader', expect: 50, loader: { kind: 6, reason: 'new-game' } },
  ];
  for (const entry of cases) {
    const { c } = foregroundTitleFixture({ screen: 'game', gameTickMs: 166 });
    if (entry.menu) c.nativeMenu = { isOpen: () => true };
    if (entry.minimap) c.minimapController = { isOpen: () => true };
    if (entry.mg) c.mg = entry.mg;
    if (entry.wait) c.session = { gamePack: { id: 1 }, snapshot: () => ({ wait: entry.wait }), pendingLoader: null };
    if (entry.loader) c.session = { gamePack: { id: 1 }, snapshot: () => ({ wait: 'loader' }), pendingLoader: entry.loader };
    const now = c.clock;
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.frameLoop.nativeTimer.period, entry.expect, entry.name);
    assert.equal(c.frameLoop.nativeTimer.deadline, now + 30, entry.name);
  }
});

test('foreground retains other-pack re-anchor policies', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const { c, frame } = foregroundTitleFixture({ packId });
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.lastTick, 0, `Pack${packId} retains the zero re-anchor`);
    frame(103740);
    assert.equal(c.titleFrame, 0, 'the first RAF only establishes the legacy anchor');
    frame(103790);
    assert.equal(c.titleFrame, 1);
  }
});

test('production wiring: frameLoop, terminal owners and deferred title owners anchor via the helper', () => {
  const callSites = new Map();
  for (const [name, node] of map) {
    let count = 0;
    walk(node, (child) => {
      if (child.type === 'CallExpression' && child.callee?.type === 'Identifier'
        && child.callee.name === 'nextTickAnchor') count += 1;
    });
    if (count > 0) callSites.set(name, count);
  }
  assert.ok((callSites.get('frameLoop') ?? 0) >= 4,
    `frameLoop must anchor splash/title/menu/game via the helper (found ${callSites.get('frameLoop') ?? 0})`);
  assert.ok((callSites.get('stepGameOverOwner') ?? 0) >= 1, 'gameover owner must anchor via the helper');
  assert.ok((callSites.get('stepCreditsOwner') ?? 0) >= 1, 'credits owner must anchor via the helper');
  assert.equal(callSites.get('processNativeTitleContinue'), 1, 'deferred Continue anchors once');
  assert.equal(callSites.get('processNativeTitleReturn'), 1, 'deferred Quit-to-title anchors once');
  // No other function may have picked up a stray call (fail closed on drift).
  for (const name of callSites.keys()) {
    assert.ok(['frameLoop', 'stepGameOverOwner', 'stepCreditsOwner',
      'processNativeTitleContinue', 'processNativeTitleReturn'].includes(name),
      `unexpected nextTickAnchor call site: ${name}`);
  }
});


for (const id of [0, 1, 2]) test(`Pack1 ID${id} app notification preserves its actual gas deadline and mini identity`, () => {
  const { c, calls } = foregroundTitleFixture({ screen: 'game' });
  const miniSession = { id }, controller = { nativeAppTimer: true, nativeDryerInput: id === 1, active: true, destroyed: false,
    finished: false, session: miniSession };
  const mini = { controller }; c.mg = mini;
  const timer = c.timerRun;
  c.onAppHidden(); controller.active = false;
  assert.equal(c.timerRun, timer); assert.equal(c.timerRun.running, true); assert.equal(calls.pause, 0);
  c.clock += 3300; c.onAppHidden(); c.onAppVisible();
  assert.equal(c.timerRun, timer); assert.equal(c.timerRun.endsAt, 403080); assert.equal(calls.resume, 0);
  const anchor = c.lastTick; c.clock += 55; c.onAppVisible(); assert.equal(c.lastTick, anchor);
  controller.active = true; c.onAppHidden(); c.mg = { controller: { ...controller } };
  const before = c.lastTick; c.onAppVisible(); assert.equal(c.lastTick, before, 'retired mini receipt cannot rearm a successor');
});

test('mini owner inactivity does not turn its Null clock lifecycle into GameFrame pause/resume', () => {
  for (const controller of [{ nativeAppTimer: true, active: false }, { nativeAppTimer: false, active: true }]) {
    const { c, calls } = foregroundTitleFixture({ screen: 'game' }); c.mg = { controller };
    c.onAppHidden(); assert.equal(calls.pause, 0); assert.equal(c.timerRun.running, true);
    c.onAppVisible(); assert.equal(calls.resume, 0);
  }
});
