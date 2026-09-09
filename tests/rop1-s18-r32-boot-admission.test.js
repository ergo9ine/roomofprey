// S18-R32-01: cold-start one-shot 30 ms timer admission window.
//
// Native evidence (libroomofprey1.arm32):
// - onStartApp 0x569ac: 0x569e4 mov r0,#2 installs loader 2 (bl 0x4d548),
//   then tail-calls MyTimer_setTimer 0x56818 (b 0x56818 at 0x569f0).
// - MyTimer_setTimer 0x56818: 0x56848 mov r2,#0x1e (30) then bl 0x620cc
//   (MC_knlSetTimer(node, 30): due = now + 30), then tails into
//   setFrameRateMenu 0x56760 (50 ms steady period).
// - MainFrame_ShowNotify 0x4e234: 0x4e264 bl MyTimer_setTimer 0x56818 —
//   the Show alarm is the identical one-shot.
// - MIDASKernelManager::timerLoop 0x690ec: r6 = 10 at 0x69100; the timer
//   fires when now > due or now + 10 > due (0x69130..0x69224, strict).
//
// The port must admit the boot reservation with that strict +10 window, the
// same rule the Show alarm uses, instead of the recurring-period lattice
// rule: first admission after the boot arm is 90 Hz 22 / 120 Hz 25 /
// 165 Hz 24 ms as on the APK, with 60 / 144 Hz unchanged (33 / 27 ms).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import {
  SPLASH_CADENCE_MS, SPLASH_COUNTER_LIMIT, createStartupSplash,
  splashTickDue, splashReceiptCurrent,
} from '../src/ui/native-startup-splash.js';
import { TITLE_CADENCE_MS, TITLE_FRAME_COUNT, titleLayout } from '../src/render/title.js';

const APP_SRC = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const NAMES = [
  'enterStartupSplash', 'splashLive', 'paintStartupLoader', 'commitSplashPaint',
  'splashOwnerTick', 'handoffSplashToTitle', 'drawTitle', 'frameLoop',
  'nextTickAnchor', 'gameTouchClock', 'nativeTitleDismissOwnsInput',
  'processNativeTitleDismiss', 'nativeTitleContinueOwnsInput',
  'processNativeTitleContinue', 'onAppHidden', 'onAppVisible',
];

function extractHostFunctions(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const byName = new Map();
  for (const node of ast.body) {
    if (node.type === 'FunctionDeclaration' && node.id) byName.set(node.id.name, node);
    else if (node.type === 'ExportNamedDeclaration' && node.declaration
      && node.declaration.type === 'FunctionDeclaration' && node.declaration.id) {
      byName.set(node.declaration.id.name, node.declaration);
    }
  }
  const missing = names.filter((n) => !byName.has(n));
  if (missing.length) throw new Error('missing functions: ' + missing.join(','));
  return names.map((n) => src.slice(byName.get(n).start, byName.get(n).end)).join('\n');
}

const hostSource = extractHostFunctions(APP_SRC, NAMES);
const T0 = 100000;

function makeFixture() {
  let now = T0;
  const control = { titlePaints: [], surface: null };
  const c = vm.createContext({
    GAME_PACK: { id: 1 }, request: 1, screen: 'loading', splash: null,
    splashArt: null, splashTitleReady: false, lastSplashTick: 0,
    lastTick: 0, lastPlaytimeTick: 0, appHidden: false,
    SPLASH_CADENCE_MS, SPLASH_COUNTER_LIMIT, splashTickDue, splashReceiptCurrent,
    createStartupSplash, gameFrame: 0, titleFrame: 0, titleMenu: null,
    titleMount: null, rankingOverlay: null, pendingNativeTitleDismiss: null,
    pendingNativeTitleContinue: null, TITLE_CADENCE_MS, TITLE_FRAME_COUNT,
    gate: { isCurrent: (t) => t === 1 }, manifest: {}, singleImage: () => ({ src: 'title', format: 'png' }),
    childItems: () => [], titleLayout, titleOps: (phase) => [{ phase }],
    paintTitleMenuOverlay: async () => {}, paintRankingOverlay: async () => {},
    startBtn: { disabled: true }, INSPECT: false, lastPanelSig: null,
    notify() {}, syncChrome() {}, buildTitleMenu() {},
    pauseTimerForAppHide() {}, resumeTimerAfterAppShow() {},
    performance: { now: () => now }, Date: { now: () => now }, document: {},
    canvas: { width: 240, height: 400 }, requestAnimationFrame: () => 1,
    composeStartupSplashFrame: () => ({}),
    renderer: {
      invalidate() {}, present() {},
      async render(state) {
        control.titlePaints.push(state.ops[0].phase);
        return 'painted';
      },
      ctx: {
        save() {}, restore() {}, fillRect() { control.surface = 'loader-black'; },
        drawImage() { control.surface = 'splash'; },
      },
    },
    reportError: (e) => { throw e; },
  });
  vm.runInContext(hostSource, c);
  return { c, control, set: (t) => { now = t; } };
}

// First-admission poll offsets for the product display rate, exactly as
// MIDASKernelManager::timerLoop polls nativeLoop once per display refresh.
const EXPECTED = [
  [60, 33], [90, 22], [120, 25], [144, 27], [165, 24],
];

for (const [hz, expectedOff] of EXPECTED) {
  test(`S18-R32-01: boot alarm first admission at ${hz} Hz is ${expectedOff} ms (APK value)`, () => {
    const { c, set } = makeFixture();
    set(T0);
    c.enterStartupSplash(1);
    assert.equal(c.splash.loadWhat, 2, 'onStartApp installs loader 2');
    // Warm cache: splash data ready before the first eligible poll.
    c.splashArt = { ea: {}, mobile: {} };
    const interval = 1000 / hz;
    let firstOff = null;
    for (let k = 0; k < 20 && firstOff === null; k += 1) {
      const off = Math.trunc(k * interval);
      const t = T0 + off;
      // The monotonic clock is what the host polls with.
      set(t);
      const beforeLoad = c.splash?.loadWhat;
      c.frameLoop(t);
      if (beforeLoad === 2 && c.splash?.loadWhat === 3) firstOff = off;
    }
    assert.equal(firstOff, expectedOff,
      `first loader-2 admission at ${hz} Hz must be ${expectedOff} ms, got ${firstOff}`);
  });
}

test('S18-R32-01: boot reservation is armed as the native one-shot (deadline +30 ms, +10 window)', () => {
  const { c, set } = makeFixture();
  set(T0);
  c.enterStartupSplash(1);
  const timer = c.frameLoop.nativeTimer;
  assert.ok(timer, 'boot creates the native timer reservation');
  assert.equal(timer.deadline, T0 + 30, 'MyTimer_setTimer due = arm + 30 (0x56848/0x56858)');
  assert.equal(timer.showAdmission, true, 'boot alarm uses the Show +10 admission (MainFrame_ShowNotify 0x4e264)');
});

function firstAdmissionAfterShow(fixture, hz, mode) {
  const { c, set } = fixture;
  const interval = 1000 / hz;
  const S = T0 + 5000;
  if (mode === 'hidden-before-boot') {
    set(T0 - 200);
    c.onAppHidden();
    set(T0);
    c.enterStartupSplash(1);
  } else if (mode === 'hidden-after-boot') {
    set(T0);
    c.enterStartupSplash(1);
    set(T0 + 5);
    c.onAppHidden();
  } else {
    set(S);
    c.enterStartupSplash(1);
  }
  c.splashArt = { ea: {}, mobile: {} };
  if (mode !== 'visible') {
    set(S);
    c.onAppVisible();
  }
  let first = null;
  for (let k = 0; k < 40 && first === null; k += 1) {
    const off = Math.trunc(k * interval);
    const t = S + off;
    set(t);
    const before = c.splash?.loadWhat;
    c.frameLoop(t);
    if (before === 2 && c.splash?.loadWhat === 3) first = off;
  }
  return first;
}

for (const [hz, expectedOff] of EXPECTED) {
  test(`S18-R32-01: hidden-after-boot first loader-2 admission at ${hz} Hz is ${expectedOff} ms`, () => {
    const fx = makeFixture();
    const firstOff = firstAdmissionAfterShow(fx, hz, 'hidden-after-boot');
    assert.equal(firstOff, expectedOff, `hidden-after-boot ${hz} Hz must stay ${expectedOff} ms, got ${firstOff}`);
  });
}

for (const [hz, expectedOff] of EXPECTED) {
  test(`S18-R32-01: hidden-before-boot first loader-2 admission at ${hz} Hz is ${expectedOff} ms`, () => {
    const fx = makeFixture();
    const firstOff = firstAdmissionAfterShow(fx, hz, 'hidden-before-boot');
    assert.equal(firstOff, expectedOff, `hidden-before-boot ${hz} Hz must be ${expectedOff} ms, got ${firstOff}`);
  });
}

test('S18-R32-01: visible, hidden-after-boot and hidden-before-boot agree', () => {
  for (const [hz, expectedOff] of EXPECTED) {
    const visible = firstAdmissionAfterShow(makeFixture(), hz, 'visible');
    const after = firstAdmissionAfterShow(makeFixture(), hz, 'hidden-after-boot');
    const before = firstAdmissionAfterShow(makeFixture(), hz, 'hidden-before-boot');
    assert.equal(after, expectedOff, `${hz} Hz hidden-after-boot must be ${expectedOff} ms, got ${after}`);
    assert.equal(before, expectedOff, `${hz} Hz hidden-before-boot must be ${expectedOff} ms, got ${before}`);
    assert.equal(visible, expectedOff, `${hz} Hz visible must be ${expectedOff} ms, got ${visible}`);
  }
});
