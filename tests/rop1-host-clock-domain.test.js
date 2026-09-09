// Two-clock host regression: RAF/performance time is deliberately unrelated
// to the wall-clock epoch. Actual entry/ACK/RAF/gameStep functions execute;
// rendering, audio and chrome are observation-only boundaries. This is not
// an APK replay, a native timing certificate, or a full-graphics assertion.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { trackNativeNotebookColor } from '../src/game/native-notebook-color.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import * as quick from '../src/ui/native-quicksave.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRoomHost } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadRoomModules(root);
const noop = () => {};
const WALL_EPOCH = 1_791_000_000_000;

function fixture(wallOffset = WALL_EPOCH) {
  const { ctx: c } = makeRoomHost(extractRoomHost(source), modules, 240, 206);
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } } });
  session.loadMap(105); session.drainEffects();
  const menu = createNativeMenu(), logs = { paints: [], ticks: [], titleReturns: [] };
  let now = 100000;
  Object.assign(c, quick, { GAME_PACK: { id: 1 }, trackNativeNotebookColor, session, maps: session.mapsById,
    request: 1, screen: 'game', lastSnap: session.snapshot(), lastMapId: 105,
    nativeMenu: menu, minimapController: { isOpen: () => false },
    paused: false, halt: false, appHidden: false, mg: null, secondary: null,
    quickSaveGen: 0, quickSaveState: null, quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    pendingActions: [], pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null, pendingRoomTimerResume: null, miniLoaderOwner: null,
    menuRepaintWanted: null, menuTickCount: 0, MENU_CADENCE_MS: 50,
    // Approved ROP1-B66 (S18-02) / ROP1-B122 (S18-02, round 11): pack-1
    // frame/playtime anchors and the gas deadline are monotonic samples
    // (performance.now), never the wall-clock epoch used by Date.now.
    gameFrame: 7, gameTickMs: 55, lastTick: 100000, lastPlaytimeTick: 100000,
    lastMenuTick: 0, lastQuickRetry: 0, playtimeMs: 355,
    timerRun: { running: true, minutes: 10, endsAt: now + 600000, remainingMs: 600000 }, timerExpired: false,
    Date: { now: () => wallOffset + now }, performance: { now: () => now },
    gate: { isCurrent: token => token === c.request, issue: () => c.request + 1 },
    paintOwner: { busy: () => false, reset: noop },
    frameErrorOwnsGameplay: () => false, requestAnimationFrame: noop,
    renderer: { invalidate: noop }, canvas: { setAttribute: noop, focus: noop },
    resetOverviewPresentation: noop, syncChrome: noop, revalidateMenuOwnership: noop,
    hideFrameError: noop, notify: noop, focusCanvas: noop, clearMenuDrafts: noop,
    mapsJsonRaw: { maps: [map] }, spritesJsonRaw: { sprites: [] }, characterData: null,
    currentProfile: () => session.getProfile(), nativeUseDataForSession: () => session.game.useData,
    localStorage: {}, fingerprint: 'clock-fixture', canSaveAt: () => ({ ok: true }),
    nativeCursorOwner: null, destroyMinigame: noop, closeNativeMenuSilent: noop, closeTitleMenuSilent: noop,
    audioOwner: c.audioOwner, placedSprites: { reset: noop },
    loadGame: () => ({ session, timerRemainingMs: 600000, playtimeMs: 500, mapTitle: null }),
    closeSecondary: () => { c.secondary = null; },
    renderGame: async (_token, _receipt, scheduled) => logs.paints.push({ now, scheduled,
      menu: menu.isOpen(), frame: c.gameFrame, playtime: c.playtimeMs }),
    backToTitle: options => { logs.titleReturns.push(options); c.screen = 'title'; },
    paintTitleMenuOverlay: async () => {},
    pauseWithBoundary: error => { throw error; }, reportError: error => { throw error; },
  });
  vm.runInContext(extractHostFunctions(source, [
    'openNativeMenu', 'commitNativeMenuOpen', 'requestMenuPaint', 'closeNativeMenu',
    'ackQuickSave', 'quickSaveOwnsInput', 'quickSavePhase', 'pendingQuickSaveIsCurrent',
    'requestQuickSave', 'processQuickSaveOpen', 'stampQuickSavePaint', 'currentNativeCursorOwner',
    'pauseTimer', 'timerRemainingMs', 'shouldResumeTimer', 'resumeTimer', 'tickTimer',
    'frameLoop', 'nextTickAnchor', 'gameTouchClock',
    'secondaryQuitAction', 'nativeTitleReturnOwnsInput', 'processNativeTitleReturn',
    'loadFromSlot', 'swapSession',
  ]).source, c);
  c.minimapController.forceClose = noop;
  const tick = session.tick.bind(session);
  session.tick = () => { logs.ticks.push({ now, playtime: c.playtimeMs }); return tick(); };
  return { c, session, menu, logs, setTime: value => { now = value; },
    async frame(value) { now = value; c.frameLoop(value); for (let i = 0; i < 8; i += 1) await Promise.resolve(); } };
}

async function openThroughProcess(h) {
  assert.equal(h.c.openNativeMenu(4), true);
  assert.equal(h.menu.isOpen(), false);
  await h.frame(100055);
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.logs.paints.length, 1, 'opening Process has a first menu paint');
}

function completedSave(h, remaining = 600000) {
  h.c.timerRun = { running: false, endsAt: 0, minutes: 10, remainingMs: remaining };
  h.c.quickSaveGen = 4;
  h.c.retainedNativePlaytimePaused = true;
  // Explicit post-write DONE receipt: this fixture isolates clock handoff,
  // not the independent storage/notice presentation protocol.
  h.c.quickSaveState = { gen: 4, nativePack1: true, phase: quick.QUICKSAVE_PHASE_DONE,
    session: h.session, token: 1, timer: h.c.timerRun, mapId: 105 };
  h.c.quickSavePaint = { gen: 4, seq: 2, phase: quick.QUICKSAVE_PHASE_DONE };
  h.setTime(100010); assert.equal(h.c.ackQuickSave(), true);
}

test('Pack1 menu entry and subsequent 50 ms scheduled paints share the monotonic frame clock', async () => {
  const h = fixture(); await openThroughProcess(h);
  const firstFrame = h.c.gameFrame;
  // Approved ROP1-B133 (S21-V01): deadline is 100105; waits through 100104 and admits at 100105.
  await h.frame(100104); assert.equal(h.logs.paints.length, 1);
  await h.frame(100105);
  assert.equal(h.logs.paints.length, 2, 'menu cadence must not wait for an epoch-valued timestamp');
  assert.equal(h.c.gameFrame, firstFrame + 1);
  assert.equal(h.c.lastMenuTick, 100105);
  assert.equal(h.logs.ticks.length, 1, 'menu paint must not tick the room VM');
});

test('Pack1 Quit loader5 consumes the menu-derived anchor on the next scheduled Process', async () => {
  const h = fixture(); await openThroughProcess(h);
  h.c.secondary = { kind: 'quit' }; h.c.secondaryQuitAction(3);
  assert.equal(h.c.nativeTitleReturnOwnsInput(), true);
  assert.equal(h.c.screen, 'game');
  // Approved ROP1-B133 (S21-V01): deadline is 100105; waits through 100104 and admits at 100105.
  await h.frame(100104); assert.equal(h.logs.titleReturns.length, 0);
  await h.frame(100105);
  assert.equal(h.logs.titleReturns.length, 1, 'wall time must not indefinitely hold the loader5 owner');
  assert.equal(h.c.pendingNativeTitleReturn, null);
  assert.equal(h.c.screen, 'title');
});

for (const remaining of [600000, 0]) {
  test(`Pack1 save ACK resumes playtime without losing the next RAF interval (gas ${remaining})`, async () => {
    const h = fixture(); completedSave(h, remaining);
    // Approved ROP1-B111 (S18-02): 55 ms gameplay period waits until deadline (100055).
    await h.frame(100054);
    assert.equal(h.c.playtimeMs, 355);
    await h.frame(100055);
    assert.equal(h.c.pendingRoomTimerResume, null);
    assert.equal(h.c.playtimeMs, 355, 'resume Process excludes the modal dwell');
    assert.equal(h.c.timerRemainingMs(), remaining);
    await h.frame(100110);
    assert.equal(h.c.playtimeMs, 410, 'the following 55 ms must accrue in the same clock domain');
    assert.equal(h.c.timerRemainingMs(), Math.max(0, remaining - 55));
  });
}

test('pack-1 playtime and the gas deadline share the monotonic clock', async () => {
  const h = fixture(); completedSave(h);
  for (const time of [100055, 100110, 100165]) await h.frame(time);
  assert.ok(h.c.playtimeMs >= 355 && h.c.playtimeMs <= 465,
    'elapsed playtime uses monotonic samples on both sides, independent of the wall epoch');
  assert.equal(h.c.lastPlaytimeTick, 100165, 'ROP1-B70 / ROP1-B83 playtime retains its monotonic anchor');
  // Approved ROP1-B122 (S18-02, round 11): the APK gas deadline reads ftime and
  // charges a system-clock correction; the port uses the same monotonic domain
  // as the frame/playtime clocks.
  assert.equal(h.c.timerRemainingMs(), 599890, 'gas deadline uses performance.now on both sides');
});

for (const remaining of [600000, 0]) test(`menu close holds playtime until GameFrame Process, including gas ${remaining}`, async () => {
  const h = fixture();
  if (remaining === 0) h.c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
  await openThroughProcess(h); await h.frame(100105); h.setTime(100110);
  const before = h.c.playtimeMs, frozenGas = h.c.timerRemainingMs();
  assert.equal(h.c.closeNativeMenu(), true);
  // Native cancel only reinstalls GameFrame. Its next Process calls
  // PlaytimePause(0) at 0x3dddc; 0x3d708 records the new resume timestamp.
  await h.frame(100115); assert.equal(h.c.playtimeMs, before);
  await h.frame(100131); assert.equal(h.c.playtimeMs, before, 'input-to-Process dwell cannot accrue');
  await h.frame(100160);
  assert.equal(h.c.playtimeMs, before);
  assert.equal(h.c.timerRemainingMs(), frozenGas);
  assert.equal(h.c.pendingRoomTimerResume, null);
  await h.frame(100215);
  assert.equal(h.c.playtimeMs, before + 55);
  assert.equal(h.c.timerRemainingMs(), Math.max(0, frozenGas - 55));
});

test('quicksave opening wall timestamp cannot leak accrual through its exclusive RAF owner', async () => {
  const h = fixture(); await h.c.requestQuickSave(); await h.frame(100055);
  assert.equal(h.c.quickSaveState.nativePack1, true);
  assert.equal(h.c.playtimeMs, 410);
  await h.frame(100110);
  assert.equal(h.c.lastPlaytimeTick, 100110);
  assert.equal(h.c.playtimeMs, 410, 'quicksave frame rewrites its anchor before any playtime subtraction');
  assert.equal(h.c.timerRemainingMs(), 599945);
});

test('checkpoint load playtime is independent of an arbitrary wall-clock epoch offset', async () => {
  const sameClock = fixture(0), browserClocks = fixture();
  for (const h of [sameClock, browserClocks]) {
    h.setTime(100010); h.c.loadFromSlot('manual:0');
    assert.equal(h.c.playtimeMs, 500);
    await h.frame(100015);
  }
  assert.equal(browserClocks.c.playtimeMs, sameClock.c.playtimeMs,
    'wall-clock epoch offset cannot change the elapsed result of the same load/RAF interval');
});

test('Pack2 keeps its legacy immediate menu-close resume and wall-clock anchor', () => {
  const h = fixture(); h.c.GAME_PACK = { id: 2 };
  h.session.gamePack = { ...h.session.gamePack, id: 2 };
  // Pack2 keeps the legacy wall-clock gas domain; seed its deadline there.
  h.c.timerRun = { ...h.c.timerRun, endsAt: h.c.Date.now() + 600000 };
  assert.equal(h.c.openNativeMenu(0), true);
  assert.equal(h.menu.isOpen(), true, 'legacy Pack2 menu opening is immediate');
  h.setTime(100010);
  const paints = h.logs.paints.length;
  assert.equal(h.c.closeNativeMenu(), true);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRun.endsAt, h.c.Date.now() + 600000);
  assert.equal(h.c.lastPlaytimeTick, h.c.Date.now(), 'Pack1 clock correction must not rewrite legacy Pack2');
  assert.equal(h.logs.paints.length, paints + 1);
});

test('Pack2 checkpoint load retains its legacy wall-clock anchor', () => {
  const h = fixture(); h.c.GAME_PACK = { id: 2 };
  h.session.gamePack = { ...h.session.gamePack, id: 2 };
  h.setTime(100010); h.c.loadFromSlot('manual:0');
  assert.equal(h.c.playtimeMs, 500);
  assert.equal(h.c.lastPlaytimeTick, h.c.Date.now());
});

for (const [name, replace] of [
  ['request', h => { h.c.request += 1; }],
  ['timer', h => { h.c.timerRun = { ...h.c.timerRun }; }],
  ['session', h => {
    const session = new GameSession({ mapsJson: h.c.mapsJsonRaw, spritesJson: h.c.spritesJsonRaw,
      imageDimensions: { 0: { w: 240, h: 206 } } });
    session.loadMap(105); session.drainEffects(); h.c.session = session; h.c.lastSnap = session.snapshot();
  }],
]) for (const remaining of [600000, 0]) test(`Pack1 stale menu playtime receipt rejects ${name} replacement with gas ${remaining}`, async () => {
  const h = fixture();
  if (remaining === 0) h.c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
  await openThroughProcess(h); await h.frame(100105); h.setTime(100110);
  assert.equal(h.c.closeNativeMenu(), true);
  const receipt = h.c.pendingRoomTimerResume, before = h.c.playtimeMs;
  assert.equal(receipt.playtime, true);
  replace(h); await h.frame(100160);
  assert.equal(h.c.pendingRoomTimerResume, null, 'new Process rejects the old request/session/timer identity');
  assert.equal(h.c.playtimeMs, before);
  await h.frame(100215);
  assert.equal(h.c.playtimeMs, before + 55, 'stale playtime hold cannot freeze the replacement owner');
});

for (const remaining of [600000, 0]) test(`Pack1 blocked secondary retains both clock-resume ownerships with gas ${remaining}`, async () => {
  const h = fixture();
  if (remaining === 0) h.c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
  await openThroughProcess(h); await h.frame(100105); h.setTime(100110);
  assert.equal(h.c.closeNativeMenu(), true);
  const receipt = h.c.pendingRoomTimerResume, before = h.c.playtimeMs, gas = h.c.timerRemainingMs();
  h.c.secondary = { kind: 'char' };
  for (const now of [100160, 100176, 100215]) {
    await h.frame(now);
    assert.equal(h.c.pendingRoomTimerResume, receipt, 'blocked Process must not consume playtime ownership');
    assert.equal(h.c.playtimeMs, before);
    assert.equal(h.c.timerRun.running, false);
    assert.equal(h.c.timerRemainingMs(), gas);
  }
  h.c.secondary = null;
  // Approved ROP1-B111 (S18-02): phase-preserving 55 ms re-arms at 100265 (100155 + 2*55) and waits until deadline.
  await h.frame(100264); assert.equal(h.c.pendingRoomTimerResume, receipt);
  await h.frame(100265);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.playtimeMs, before);
  assert.equal(h.c.timerRun.running, remaining > 0);
  assert.equal(h.c.timerRemainingMs(), gas);
  await h.frame(100320);
  assert.equal(h.c.playtimeMs, before + 55);
  assert.equal(h.c.timerRemainingMs(), Math.max(0, gas - 55));
});
