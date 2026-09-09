import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext } from './helpers/s07-host.js';
import {
  QUICKSAVE_PHASE_SAVING_OPEN,
  QUICKSAVE_PHASE_SAVING_WRITE,
  QUICKSAVE_PHASE_DONE,
  QUICKSAVE_DONE_TEXT_ID,
} from '../src/ui/native-quicksave.js';

function makeFixture(wall = 1000, timerRun = null) {
  const notices = [];
  const frameErrors = [];
  const writes = [];
  const session = { gamePack: { id: 1 }, snapshot: () => ({ mapId: 17, wait: null, cursorCameraTarget: null }) };
  const defaultTimerRun = timerRun ?? { running: true, minutes: 5, endsAt: 1000 + 300000, remainingMs: 300000, bankedElapsedMs: 0 };
  const c = hostContext([
    'processQuickSaveOpen', 'processQuickSaveRender', 'pauseTimer', 'timerRemainingMs',
    'pendingQuickSaveIsCurrent', 'quickSaveIsCurrent', 'failQuickSave', 'ackQuickSave',
    'quickSaveOwnsInput', 'quickSavePhase', 'stampQuickSavePaint', 'resumeTimer', 'shouldResumeTimer',
  ], {
    GAME_PACK: { id: 1 }, screen: 'game', session, request: 1,
    Date: { now: () => wall },
    gameTouchClock: () => wall,
    gate: { isCurrent: token => token === 1 },
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    frameErrorOwnsGameplay: () => false,
    canSaveAt: () => ({ ok: true }),
    timerRun: defaultTimerRun, timerExpired: false,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    quickSaveGen: 0, quickSaveState: null, quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    QUICKSAVE_PHASE_SAVING_OPEN, QUICKSAVE_PHASE_SAVING_WRITE, QUICKSAVE_PHASE_DONE, QUICKSAVE_DONE_TEXT_ID,
    paused: false, halt: null, mg: null, secondary: null, choiceOwner: null,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: wall, lastPlaytimeTick: wall, playtimeMs: 0,
    lastPanelSig: null, pendingNativeTitleReturn: null,
    canvas: { setAttribute() {} },
    hideFrameError() {}, syncChrome() {}, stampQuickSavePaint: () => {},
    notify: t => notices.push(String(t)),
    showFrameError: (t, o) => frameErrors.push({ text: String(t), opts: o }),
    fingerprint: 'test', QUICK_SLOT: 'quick', localStorage: {},
    saveGame: (_s, slot, sess, opts) => { writes.push({ slot, opts }); return { saved: true }; },
    mapTitleText: () => null, menuUiText: (_id, fb) => fb,
    titlePreviewCacheDirty: false, titlePreviewCache: null,
    isRoomIdle: () => true,
  });
  // Keep wall mutable via getter
  let curWall = wall;
  // Replace Date.now/gameTouchClock to use captured variable
  const origNow = c.Date.now;
  c.Date = { now: () => curWall };
  c.gameTouchClock = () => curWall;
  return { c, notices, frameErrors, writes, setWall: v => { curWall = v; c.Date = { now: () => curWall }; c.gameTouchClock = () => curWall; }, baseWall: wall, session };
}

function makeOpenOwner(c) {
  return { session: c.session, token: c.request, timer: c.timerRun, mapId: 17, gen: c.quickSaveGen, keyboard: true };
}

// GameFrame_getTimerLimit 0x3d094: limit-elapsed signed i64 (0 at expiry, negative when overdue)
// GameFrame_loadTimer 0x3d190: TimerOn not called for remaining ≤0 (timer disabled on Continue)
// QuikSave_Render 0x5b934 order ProcessSave→GameFrame_Render prevents post-expiry zero write in APK.
test('S15-V01 open: armed gas timer at 0 ms refuses quick save with in-frame dismiss (no checkpoint)', () => {
  const h = makeFixture(1000, { running: true, minutes: 5, endsAt: 1000, remainingMs: 0, bankedElapsedMs: 0 });
  const c = h.c;
  // At wall 1000, endsAt is 1000 so remaining 0
  assert.ok(c.timerRemainingMs(true) <= 0, `timerRemainingMs ${c.timerRemainingMs(true)} must be ≤0`);
  const owner = makeOpenOwner(c);
  const result = c.processQuickSaveOpen(1, owner);
  assert.equal(result, false, 'processQuickSaveOpen must refuse expired quick save');
  assert.equal(c.quickSaveState, null, 'no quickSaveState may be created on refusal');
  assert.equal(c.pendingNativeQuickSave, null, 'pending owner cleared');
  assert.equal(h.writes.length, 0, 'no storage write');
  assert.ok(h.notices.some(n => n.includes('만료')), `notify must mention expiry, got ${JSON.stringify(h.notices)}`);
  assert.equal(h.frameErrors.length, 1, 'in-frame refusal must be shown');
  assert.match(h.frameErrors[0].text, /제한 시간이 만료되었습니다/);
  assert.equal(h.frameErrors[0].opts.retryAction, 'dismiss', 'refusal uses dismiss (no resave retry)');
  assert.equal(h.frameErrors[0].opts.showContinue, true);
});

test('S15-V01 open: armed timer with 1 ms remaining still opens (no refusal)', () => {
  const wall = 1000;
  const endsAt = wall + 1; // 1 ms left
  const h = makeFixture(wall, { running: true, minutes: 1, endsAt, remainingMs: 1, bankedElapsedMs: 0 });
  const c = h.c;
  assert.ok(c.timerRemainingMs(true) > 0, `remaining ${c.timerRemainingMs(true)} must be >0`);
  const owner = makeOpenOwner(c);
  const result = c.processQuickSaveOpen(1, owner);
  // At exactly wall, remaining is 1, so open should succeed but then pause will bank 1
  // Our timerRemainingMs(true) is endsAt - wall =1, so guard passes
  // However after pauseTimer, remainingMs will be 1 (since max(0,1)=1)
  // Note: gameTouchClock is fixed, so pause banks same.
  assert.equal(result, true, `open with 1 ms must succeed, got false; timers ${c.timerRemainingMs(true)}`);
  assert.ok(c.quickSaveState, 'state created');
  assert.equal(c.quickSaveState.remainingMs, 1, 'banked 1 ms');
  assert.equal(h.frameErrors.length, 0, 'no frame error on live save');
});

test('S15-V01 open: unarmed room (minutes 0) still allows zero-remaining save', () => {
  const h = makeFixture(1000, { running: false, endsAt: 0, remainingMs: 0, minutes: 0 });
  const c = h.c;
  assert.ok(c.timerRemainingMs(true) <= 0);
  const owner = makeOpenOwner(c);
  const result = c.processQuickSaveOpen(1, owner);
  assert.equal(result, true, 'minutes 0 must not be refused');
  assert.ok(c.quickSaveState);
  assert.equal(c.quickSaveState.remainingMs, 0);
});

test('S15-V01 render: SAVING_WRITE with banked 0 refuses and writes nothing (B137 hold frame)', () => {
  const h = makeFixture(2000, { running: false, minutes: 5, endsAt: 0, remainingMs: 0, paintRemainingMs: -10 });
  const c = h.c;
  // Manually stage a quickSaveState as if open had banked 0 (simulates B137 collision)
  const owner = {
    nativePack1: true, gen: ++c.quickSaveGen, session: c.session, token: c.request,
    timer: c.timerRun, mapId: 17, remainingMs: 0, playtimeMs: 100, openedAt: Date.now(),
    startSeq: c.quickSavePaint.seq, phase: QUICKSAVE_PHASE_SAVING_WRITE,
  };
  c.quickSaveState = owner;
  c.quickSavePaint = { gen: owner.gen, seq: owner.startSeq + 1, phase: QUICKSAVE_PHASE_SAVING_WRITE };
  // Need isCurrent to pass: ensure quickSaveState, gen, timer etc consistent
  // timerRun is already the owner.timer object
  const result = c.processQuickSaveRender(1);
  assert.equal(result, false, 'render must refuse expired save');
  assert.equal(h.writes.length, 0, 'must not write timerRemainingMs 0 checkpoint');
  assert.equal(c.quickSaveState, null, 'state cleared on refusal');
  assert.ok(h.notices.some(n => n.includes('만료')), 'refusal notified');
  assert.equal(h.frameErrors.length, 1, 'in-frame dismiss shown');
  assert.equal(h.frameErrors[0].opts.retryAction, 'dismiss');
});

test('S15-V01 render: SAVING_WRITE with banked 1 ms writes (control)', () => {
  const h = makeFixture(2000, { running: false, minutes: 5, endsAt: 0, remainingMs: 1 });
  const c = h.c;
  const owner = {
    nativePack1: true, gen: ++c.quickSaveGen, session: c.session, token: c.request,
    timer: c.timerRun, mapId: 17, remainingMs: 1, playtimeMs: 100, openedAt: Date.now(),
    startSeq: c.quickSavePaint.seq, phase: QUICKSAVE_PHASE_SAVING_WRITE,
  };
  c.quickSaveState = owner;
  c.quickSavePaint = { gen: owner.gen, seq: owner.startSeq + 1, phase: QUICKSAVE_PHASE_SAVING_WRITE };
  const result = c.processQuickSaveRender(1);
  assert.equal(result, true, 'live timer must write');
  assert.equal(h.writes.length, 1, 'one write');
  assert.equal(h.writes[0].opts.timerRemainingMs, 1);
  assert.equal(c.quickSaveState.phase, QUICKSAVE_PHASE_DONE, 'advances to DONE');
  assert.equal(h.frameErrors.length, 0, 'no error on success');
});

test('S15-V01 render: SAVING_WRITE with no armed timer (minutes 0) still writes zero', () => {
  const h = makeFixture(2000, { running: false, minutes: 0, endsAt: 0, remainingMs: 0 });
  const c = h.c;
  const owner = {
    nativePack1: true, gen: ++c.quickSaveGen, session: c.session, token: c.request,
    timer: c.timerRun, mapId: 17, remainingMs: 0, playtimeMs: 100, openedAt: Date.now(),
    startSeq: c.quickSavePaint.seq, phase: QUICKSAVE_PHASE_SAVING_WRITE,
  };
  c.quickSaveState = owner;
  c.quickSavePaint = { gen: owner.gen, seq: owner.startSeq + 1, phase: QUICKSAVE_PHASE_SAVING_WRITE };
  const result = c.processQuickSaveRender(1);
  assert.equal(result, true, 'unarmed zero must write (no timer to disable)');
  assert.equal(h.writes.length, 1);
  assert.equal(h.writes[0].opts.timerRemainingMs, 0);
});

// S15-V01 extraction fallback: processQuickSaveOpen must not require timerRemainingMs
// to be present in the extracted host slice (tests/helpers/s05-input-host.js,
// tests/rop1-s05-r24-*, tests/rop1-world-touch-paint.test.js slice the function
// without it). Native rule is GameFrame_getTimerLimit 0x3d094 /
// GameFrame_loadTimer 0x3d190 as above, derived from timerRun when the helper
// is absent. At base this ReferenceErrors; after the typeof guard it refuses via
// the timerRun fallback and opens when time remains.
function makeFixtureWithoutTimer(wall = 1000, timerRun = null) {
  const notices = [];
  const frameErrors = [];
  const writes = [];
  const session = { gamePack: { id: 1 }, snapshot: () => ({ mapId: 17, wait: null, cursorCameraTarget: null }) };
  const defaultTimerRun = timerRun ?? { running: true, minutes: 5, endsAt: wall + 300000, remainingMs: 300000, bankedElapsedMs: 0 };
  const c = hostContext([
    'processQuickSaveOpen', 'processQuickSaveRender', 'pauseTimer',
    'pendingQuickSaveIsCurrent', 'quickSaveIsCurrent', 'failQuickSave', 'ackQuickSave',
    'quickSaveOwnsInput', 'quickSavePhase', 'stampQuickSavePaint', 'resumeTimer', 'shouldResumeTimer',
  ], {
    GAME_PACK: { id: 1 }, screen: 'game', session, request: 1,
    Date: { now: () => wall },
    gameTouchClock: () => wall,
    gate: { isCurrent: token => token === 1 },
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    frameErrorOwnsGameplay: () => false,
    canSaveAt: () => ({ ok: true }),
    timerRun: defaultTimerRun, timerExpired: false,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    quickSaveGen: 0, quickSaveState: null, quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    QUICKSAVE_PHASE_SAVING_OPEN, QUICKSAVE_PHASE_SAVING_WRITE, QUICKSAVE_PHASE_DONE, QUICKSAVE_DONE_TEXT_ID,
    paused: false, halt: null, mg: null, secondary: null, choiceOwner: null,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: wall, lastPlaytimeTick: wall, playtimeMs: 0,
    lastPanelSig: null, pendingNativeTitleReturn: null,
    canvas: { setAttribute() {} },
    hideFrameError() {}, syncChrome() {}, stampQuickSavePaint: () => {},
    notify: t => notices.push(String(t)),
    showFrameError: (t, o) => frameErrors.push({ text: String(t), opts: o }),
    fingerprint: 'test', QUICK_SLOT: 'quick', localStorage: {},
    saveGame: (_s, slot, sess, opts) => { writes.push({ slot, opts }); return { saved: true }; },
    mapTitleText: () => null, menuUiText: (_id, fb) => fb,
    titlePreviewCacheDirty: false, titlePreviewCache: null,
    isRoomIdle: () => true,
  });
  let curWall = wall;
  c.Date = { now: () => curWall };
  c.gameTouchClock = () => curWall;
  return { c, notices, frameErrors, writes, setWall: v => { curWall = v; c.Date = { now: () => curWall }; c.gameTouchClock = () => curWall; }, session };
}

test('S15-V01 extraction without timerRemainingMs: expired endsAt still refuses (fallback)', () => {
  const h = makeFixtureWithoutTimer(1000, { running: true, minutes: 5, endsAt: 1000, remainingMs: 1000, bankedElapsedMs: 0 });
  const c = h.c;
  assert.equal(typeof c.timerRemainingMs, 'undefined', 'slice omits the helper');
  const owner = makeOpenOwner(c);
  const result = c.processQuickSaveOpen(1, owner);
  assert.equal(result, false, 'expired must refuse even without timerRemainingMs');
  assert.equal(c.quickSaveState, null);
  assert.equal(h.frameErrors.length, 1);
  assert.match(h.frameErrors[0].text, /제한 시간이 만료되었습니다/);
});

test('S15-V01 extraction without timerRemainingMs: live endsAt still opens (fallback)', () => {
  const h = makeFixtureWithoutTimer(1000, { running: true, minutes: 5, endsAt: 301000, remainingMs: 300000, bankedElapsedMs: 0 });
  const c = h.c;
  assert.equal(typeof c.timerRemainingMs, 'undefined');
  const owner = makeOpenOwner(c);
  // wall 1000, endsAt 301000 => 300000 ms remain; pause banks it
  const result = c.processQuickSaveOpen(1, owner);
  assert.equal(result, true, 'live timer must open without the helper');
  assert.ok(c.quickSaveState);
  assert.equal(c.quickSaveState.remainingMs, 300000);
});

test('S15-V01 extraction without timerRemainingMs: paused expired paintRemainingMs refuses', () => {
  const h = makeFixtureWithoutTimer(2000, { running: false, minutes: 5, endsAt: 0, remainingMs: 100, paintRemainingMs: -10 });
  const c = h.c;
  assert.equal(typeof c.timerRemainingMs, 'undefined');
  const owner = makeOpenOwner(c);
  const result = c.processQuickSaveOpen(1, owner);
  assert.equal(result, false, 'paused expired paint remainder must refuse without the helper');
  assert.equal(c.quickSaveState, null);
});
