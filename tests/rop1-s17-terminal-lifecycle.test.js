import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createNativeGameOver } from '../src/ui/native-gameover.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const unwrap = node => node.type === 'ExportNamedDeclaration' ? node.declaration : node;
const functions = new Map(ast.body.map(unwrap).filter(node => node?.type === 'FunctionDeclaration').map(node => [node.id.name, node]));
const initializers = new Map();
function visit(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'VariableDeclarator' && ['onAppHidden', 'onAppVisible'].includes(node.id?.name)) {
    assert.equal(initializers.has(node.id.name), false);
    initializers.set(node.id.name, node.init);
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') visit(value);
  }
}
visit(ast);
// Reuse only the IO fixture declaration; every product callback and frameLoop
// still executes verbatim from current app.js. No prior parity claims are inputs.
const fixtureText = readFileSync(new URL('./rop1-gameover-loader-preflight.test.js', import.meta.url), 'utf8');
const fixtureNode = parse(fixtureText, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .find(node => node.type === 'FunctionDeclaration' && node.id.name === 'fixture');
const existingFixture = new Function('assert', 'vm', 'createNativeGameOver', 'source', 'ast',
  `${fixtureText.slice(fixtureNode.start, fixtureNode.end)}\nreturn fixture;`)
  (assert, vm, createNativeGameOver, source, ast);

async function fixture({ pack = 1, kind = 0, inheritedPaused = false } = {}) {
  const h = existingFixture({ pack, kind }), c = h.c;
  let now = 1000;
  Object.assign(c, {
    Date: { now: () => now }, performance: { now: () => now },
    retainedNativePlaytimeAnchor: 1000, retainedNativePlaytimePaused: inheritedPaused,
    lastPlaytimeTick: 1000, playtimeMs: 0, lastTick: 1000,
    timerRun: { minutes: 10, running: true, endsAt: 601000, remainingMs: 600000 },
    pendingAppTimerResume: null, pendingNativeQuickSave: null, pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null, secondary: null, mg: null,
    minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    pack1HostBoundary: { flush() {} }, bgmHiddenLive: false,
    audioOwner: { snapshot: () => ({ ok: false, pending: false }), pauseBgm() {} },
    PACK1_NATIVE_MAX_RANK_SECONDS: 359999, localStorage: {}, recordHappyEndClear() {},
  });
  const heldResume = { session: c.session, request: c.request };
  c.pendingCheckpointPlaytimeResume = heldResume;
  for (const name of ['gameTouchClock', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
    'pauseTimerForAppHide', 'resumeTimerAfterAppShow', 'onAppHidden', 'onAppVisible',
    'isNewCycleGameoverResolve', 'handleGameoverResolveClock']) {
    const node = functions.get(name); assert.ok(node, name);
    vm.runInContext(source.slice(node.start, node.end), c);
  }
  for (const [name, property] of [['onAppHidden', 'installedHide'], ['onAppVisible', 'installedShow']]) {
    const node = initializers.get(name); assert.ok(node, name);
    c[property] = vm.runInContext(`(${source.slice(node.start, node.end)})`, c);
  }
  const owner = c.ensureGameOverOwner();
  h.resolveAssets(); assert.equal(await owner.preflight, 'ready');
  return { ...h, heldResume,
    frame(time) { now = time; c.frameLoop(time); assert.deepEqual(h.errors, []); },
    hide(time) { now = time; c.installedHide(); c.onAppHidden(); },
    show(time) { now = time; c.installedShow(); c.onAppVisible(); },
    at(time) { now = time; },
  };
}

// GameOver_SetElementFunc 0x3e5c8/cc installs MainFrame_Null for both lifecycle
// callbacks via MainFrame_ElementAt0x4da70. MainFrame_HideNotify0x4e2bc and
// ShowNotify0x4e25c invoke them without PlaytimePause. A subsequent real
// GameFrame_PlaytimePause0x3d714..738 adds wallNow-anchor, including suspension.
// Approved ROP1-B80 (S21-03): the port pauses playtime on every owner's hide
// and resumes only an owner that was running before the hide.
for (const kind of [0, 1, 3]) for (const inheritedPaused of [false, true]) {
  test(`ROP1-B65: GO${kind} hide/show pauses and resumes inherited pause${Number(inheritedPaused)}`, async () => {
    const h = await fixture({ kind, inheritedPaused }), c = h.c;
    h.frame(3000);
    assert.equal(c.playtimeMs, inheritedPaused ? 0 : 2000);
    h.hide(3000); h.hide(4000);
    const phase = c.gameFrame, paints = h.paints.length;
    h.frame(5000); h.frame(7000);
    assert.equal(c.gameFrame, phase, 'hidden RAFs do not advance native presentation');
    assert.equal(h.paints.length, paints);
    // Approved ROP1-B65 / ROP1-B77 / ROP1-B80 (S17-01): terminal Hide pauses running playtime and Show resumes only when this Hide paused it; an existing pause (MainFrame_Null 0x4d974 / GameFrame_PlaytimePause 0x3d6d8) stays paused.
    assert.equal(c.retainedNativePlaytimePaused, true);
    assert.equal(c.retainedNativePlaytimeAnchor, 1000);
    h.show(8000); h.show(8000);
    assert.equal(c.retainedNativePlaytimePaused, inheritedPaused);
    assert.equal(c.retainedNativePlaytimeAnchor, inheritedPaused ? 1000 : 8000);
    assert.equal(c.pendingCheckpointPlaytimeResume, inheritedPaused ? h.heldResume : null,
      inheritedPaused ? 'Null terminal Show preserves an inherited pause receipt' : 'visible terminal clock resumes from its fresh anchor');
    h.frame(9000);
    assert.equal(c.playtimeMs, inheritedPaused ? 0 : 3000);
    // Independent countdown canary: preserve the existing pause/resume policy.
    assert.equal(c.timerRun.running, true);
    assert.equal(c.timerRun.endsAt, 601000, 'Null lifecycle leaves the armed gas anchor unchanged');
    if (kind === 1) {
      h.at(10000);
      c.handleGameoverResolveClock({ type: 'gameoverResolve', kind: 1, route: 1, mapId: null });
      assert.equal(c.playtimeMs, 0, 'ROP1-B63 starts a fresh next-cycle clock');
      assert.equal(c.retainedNativePlaytimeAnchor, 10000);
    }
  });
}

// S17-01: Network_AfterHappyEnd 0x573d8 -> GameFrame_PlaytimePause(1) 0x573e8
// sets frame[0x30]=1 (0x3d6e4..0x3d6f8 equality guard), and GameOver_SetElementFunc
// 0x3e57c installs MainFrame_Null 0x4d974 for GO2 sky (0x3e5b0..0x3e5d0) and
// credits (0x3e5f0..0x3e614) Hide/Show; MainFrame_ShowNotify 0x4e234 never clears it.
for (const credits of [false, true]) {
  test(`S17-01 / ROP1-B65: normally paused happy-end ${credits ? 'credits' : 'GO2'} stays paused across Hide/Show`, async () => {
    const h = await fixture({ kind: 2, inheritedPaused: false }), c = h.c;
    assert.equal(c.retainedNativePlaytimePaused, true, 'Network_AfterHappyEnd 0x573e8 paused playtime on GO2 load');
    if (credits) {
      c.lastSnap.wait = 'credits'; c.lastSnap.pendingRequest = { type: 'credits' };
      c.paintOwner.busy = () => true;
    }
    h.frame(3000); h.hide(3000); h.frame(7000); h.show(8000); h.frame(9000);
    assert.equal(c.retainedNativePlaytimePaused, true);
    assert.equal(c.retainedNativePlaytimeAnchor, 1000);
    assert.equal(c.playtimeMs, 0);
  });
}

for (const credits of [false, true]) for (const nextRun of ['new-game', 'continue', 'new-cycle']) {
  test(`S17-01: Hide/Show during happy-end ${credits ? 'credits' : 'GO2'} ${nextRun === 'new-game' ? 'clears pause on ROP1-B120 new-game start' : nextRun === 'continue' ? 'clears pause on ROP1-B124 continue start' : `keeps next-run ${nextRun} opening playtime paused`}`, async () => {
    const h = await fixture({ kind: 2, inheritedPaused: false }), c = h.c;
    for (const name of ['processEffects', 'loadFromSlot']) {
      const node = functions.get(name); assert.ok(node, name);
      vm.runInContext(source.slice(node.start, node.end), c);
    }
    Object.assign(c, {
      pageIndex: 0, revealShown: 0, lastDialogueKey: null, portraits: { reset() {} },
      quickSaveState: null, lastQuickRetry: 0, frameErrorOwnsGameplay: () => false,
      tickTimer() {}, ensureCreditsOwner: () => null, nativeFramePrepareAtStart: null,
      terminalBlocksSessionReplacement: () => false, currentProfile: () => ({}),
      nativeUseDataForSession: () => [], mapsJsonRaw: {}, spritesJsonRaw: {},
      imageDimensions: {}, characterData: {}, fingerprint: 's17-01',
      titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {},
      timerExpired: false, mgTimerStripTask: null, gameStep: () => undefined,
      swapSession(next) { c.session = next; c.request += 1; },
      loadGame: () => ({
        session: { gamePack: { id: 1 }, hasPendingNativeWaitAck: () => false, snapshot: () => c.lastSnap },
        timerRemainingMs: 0, playtimeMs: 7890,
      }),
    });
    c.session.snapshot = () => c.lastSnap;
    c.pendingCheckpointPlaytimeResume = null;
    if (credits) {
      c.lastSnap.wait = 'credits'; c.lastSnap.pendingRequest = { type: 'credits' };
      c.paintOwner.busy = () => true;
    }
    // Hide + Show during GO2 sky or credits must preserve AfterHappyEnd's pause (0x573e8).
    h.frame(3000); h.hide(3000); h.frame(5000); h.show(8000); h.frame(9000);
    assert.equal(c.retainedNativePlaytimePaused, true);

    // Start the next run in the same page session at t=10000 and run 10s of opening events.
    h.at(10000);
    c.lastSnap = { mapId: 105, wait: 'dialogue', pendingRequest: null };
    c.paintOwner.busy = () => true; // prevent GameOver stepping while frameLoop samples playtime
    if (nextRun === 'new-game') {
      c.processEffects([{ type: 'frameBoundary', owner: 'loader', kind: 6, phase: 'initialized', reason: 'new-game' }], c.request);
      assert.equal(c.playtimeMs, 0);
      // Approved ROP1-B120 (S19-01, round 10): loader6 new-game clears inherited pause so opening time counts.
      assert.equal(c.retainedNativePlaytimePaused, false);
      assert.equal(c.pendingCheckpointPlaytimeResume, null);
      h.frame(15000);
      h.frame(20000);
      assert.equal(c.playtimeMs, 10000,
        'Approved ROP1-B120: 10s of new-game opening cutscene events accrue 10000ms');
      return;
    } else if (nextRun === 'continue') {
      c.loadFromSlot('manual:0', { deferLoader: true });
      // S15-V01 (round 28): LoadFrame_Process 0x4d774 loader 6 emits no
      // message on a successful Continue, so this load commits no notice.
      assert.deepEqual(h.errors.splice(0), []);
      assert.equal(c.playtimeMs, 7890);
      // Approved ROP1-B124 (S15-V01, round 14): Continue clears inherited pause so opening time counts.
      assert.equal(c.retainedNativePlaytimePaused, false);
      assert.equal(c.pendingCheckpointPlaytimeResume, null);
      h.frame(15000);
      h.frame(20000);
      assert.equal(c.playtimeMs, 7890 + 10000,
        'Approved ROP1-B124: 10s of continue opening cutscene events accrue 10000ms');
      return;
    } else {
      c.handleGameoverResolveClock({ type: 'gameoverResolve', kind: 1, route: 1, mapId: null });
      assert.equal(c.playtimeMs, 0);
    }
    assert.equal(c.retainedNativePlaytimePaused, true);
    assert.equal(c.pendingCheckpointPlaytimeResume?.session, c.session,
      'GO1 next-cycle preserves AfterHappyEnd pause byte into C0 events');
    assert.equal(c.pendingCheckpointPlaytimeResume?.request, c.request);
    h.frame(15000);
    h.frame(20000);
    assert.equal(c.playtimeMs, 0,
      '10s of opening cutscene events must accrue 0ms while inherited AfterHappyEnd pause holds');
  });
}

// INT-07: GameOver_SetElementFunc 0x3e5c8/cc leaves playtime untouched;
// GameFrame_TimerPause 0x3d10c..128 still banks its independent running span,
// and TimerOn 0x3d144 preserves that bank after the S24/S17 integration.
test('ROP1-B65: terminal hide/show preserves the S24 rearm bank and excludes hidden playtime', async () => {
  const h = await fixture(), c = h.c;
  c.timerRun = { minutes: 5, running: true, endsAt: 241000,
    remainingMs: 240000, bankedElapsedMs: 60000 };
  h.frame(3000); h.hide(3000); h.show(8000); h.frame(9000);
  // Approved ROP1-B65 / ROP1-B77 (S19-10) / ROP1-B80: hide banks 2000ms and show resumes at 8000, so frame 9000 totals 3000.
  assert.equal(c.playtimeMs, 3000);
  assert.equal(c.retainedNativePlaytimeAnchor, 8000);
  assert.equal(c.timerRun.bankedElapsedMs, 60000);
  assert.equal(c.timerRun.running, true);
  assert.equal(c.timerRun.endsAt, 241000);
  const start = functions.get('startTimer');
  vm.runInContext(source.slice(start.start, start.end), c);
  h.at(10000); c.startTimer(5, c.request);
  assert.equal(c.timerRun.bankedElapsedMs, 60000);
  assert.equal(c.timerRun.remainingMs, 240000);
  assert.equal(c.timerRun.endsAt, 250000);
});

test('S17-V02: ordinary Pack1 room Hide/Show still pauses/resumes playtime and countdown', async () => {
  const h = await fixture(), c = h.c;
  c.lastSnap.wait = null; c.lastSnap.pendingRequest = null;
  h.hide(3000);
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.timerRun.running, false);
  h.show(8000);
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.retainedNativePlaytimeAnchor, 8000);
  assert.equal(c.lastPlaytimeTick, 8000);
  assert.equal(c.timerRun.running, true);
  assert.equal(c.timerRun.endsAt, 606000);
});

for (const pack of [2, 3, 4, 5, 6]) {
  test(`S17-V02: Pack${pack} terminal lifecycle keeps its existing clock policy`, async () => {
    const h = await fixture({ pack }), c = h.c;
    h.frame(3000); h.hide(3000); h.show(8000); h.frame(9000);
    assert.equal(c.retainedNativePlaytimePaused, false);
    assert.equal(c.retainedNativePlaytimeAnchor, 1000);
    assert.equal(c.playtimeMs, 0);
  });
}

// GameOver_SetElementFunc0x3e5c8/0x3e5cc and credits0x3e608/0x3e60c
// install MainFrame_Null0x4d974 (GOT0x767f8) for Hide/Show. The APK never
// invokes GameFrame_PlaytimePause0x3d6d8 here; ROP1-B65 uses the room clock.
for (const exportedOnly of [false, true]) {
  test(`ROP1-B65 hidden terminal RAFs cannot bank suspension time (exportedOnly=${exportedOnly})`, async () => {
    const h = await fixture(), c = h.c;
    h.frame(2000);
    h.at(2500);
    if (exportedOnly) c.onAppHidden(); else h.hide(2500);
    assert.equal(c.retainedNativePlaytimePaused, true, 'terminal Hide must freeze playtime');
    assert.equal(c.playtimeMs, 1500, 'bank only the visible interval before Hide');
    h.frame(5000); h.frame(7000);
    assert.equal(c.playtimeMs, 1500, 'hidden RAF samples cannot add time');
    h.at(8000);
    if (exportedOnly) c.onAppVisible(); else h.show(8000);
    assert.equal(c.retainedNativePlaytimeAnchor, 8000);
    h.frame(9000);
    assert.equal(c.playtimeMs, 2500, 'only the visible one-second interval resumes');
    assert.equal(c.timerRun.endsAt, 601000, 'terminal gas clock policy is unchanged');
  });
}
