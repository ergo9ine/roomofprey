// Pack-1 room timer: pausing an armed clock at (or past) zero must not lose
// the room timeout, and the expiry seam must stay unreachable early.
//
// Native ground truth (libroomofprey1.arm32): GameFrame_TimerPause(1)
// @0x3d0cc accumulates elapsed into [G+0x18] (0x3d10c-0x3d128) and stores the
// pause byte at [G+0x20] (0x3d0f8); the PAUSED GameFrame_drawTimer path
// @0x3d268-0x3d278 reuses that stored elapsed, passes the loaded/limit gates
// @0x3d27c/@0x3d288, draws the digits, then runs the same unsigned-64
// elapsed>=limit compare (high words @0x3d60c/0x3d614/0x3d618, low words
// @0x3d6b8-0x3d6c4) whose tail @0x3d620 sets bit 110, runs TimerOff, and
// routes checkAndDoEvent(-1,11) / GameOver(0). GameFrame_Process @0x3dde4
// auto-unpauses via TimerPause(0) without touching accumulated elapsed, so
// the first running draw after a pause fires too.
//
// Real play that reaches the pause-at-zero defect: map 17 (F14 op22[10]
// arms the 10-minute gas clock at the wall-break; the ending-0/8 routes
// carry {minutes:10,running:true} with chunk-11 maps in the corpus) with
// the deadline passed but the zero receipt not yet consumed by a successful
// room paint, then a menu-notebook key, app-hide, or confirm-pause admitted
// in that window. The port used to snapshot remainingMs=0 and stop, hiding
// the strip and making resume/expiry impossible.
//
// What is real here: the extracted host functions (pauseTimer,
// buildSceneState, finishNativeRoomTimerPaint, stopTimer, timerRemainingMs),
// real GameSession VMs with a synthetic chunk-11 map, the real public-asset
// manifest (timer strip), and the real isRoomIdle predicate. Clock,
// menus, paint ownership, and audio/chrome syncs are explicit doubles. The
// full renderGame transaction cannot run on machines without the shared
// .analysis records, so the receipt-issuance half is pinned by a narrow
// source-shape assertion plus behavioral halves on both sides of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent } from '../src/game/state.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const host = extractHostFunctions(source, HOST_NAMES);
const modules = await loadDialogueChoiceModules(root);
const noop = () => {};

/** Minimal synthetic pack-1 map: chunk 11 enqueues F1, which sets bit 39. */
function synthMap({ id = 900 } = {}) {
  const conds = Object.assign(Array.from({ length: 12 }, () => ''), { 11: '02' });
  return {
    id,
    imageId: 0,
    doors: [],
    conditions: { chunks: conds.map((hex, i) => ({ id: i, hex })) },
    functions: { chunks: ['', '1605', '372701'].map((hex, i) => ({ id: i, hex })) },
  };
}

function synthSession(map) {
  const session = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  assert.equal(session.gamePack.id, 1, 'precondition: pack-1 session');
  session.loadMap(map.id);
  return session;
}

function driveToIdle(session, limit = 300000) {
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return v;
    if (n++ > limit) throw new Error(`drive stall wait=${v.wait} func=${v.funcId} pc=${v.pc}`);
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else session.tick();
  }
}

/** Arm the VM clock the honest way: opcode 22 through the real VM. */
function armVmTimer(session, minutes) {
  session.execute({ id: 0, pc: 0 }, { opcode: 22, offset: 0, operands: Uint8Array.of(minutes) });
  session.drainEffects();
  assert.deepEqual(session.snapshot().timer, { minutes, running: minutes !== 0 });
}

function tinyTimerCtx({ packId = 1, now = 1000 } = {}) {
  const state = { now };
  const c = {
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    timerExpired: false,
    pendingNativeQuickSave: null,
    pendingNativeMenuOpen: null,
    pendingRoomTimerResume: null,
    GAME_PACK: { id: packId },
    Date: { now: () => state.now },
  };
  vm.createContext(c);
  vm.runInContext(extractHostFunctions(source,
    ['startTimer', 'stopTimer', 'pauseTimer', 'timerRemainingMs']).source, c);
  return { c, clock: value => { state.now = value; } };
}

test('T1: pack-1 pause at zero keeps an expired-while-paused latch (was: silent loss)', () => {
  const h = tinyTimerCtx();
  h.c.startTimer(1, 1);
  h.clock(1000 + 60000); // deadline reached, zero receipt not yet consumed
  assert.equal(h.c.timerRemainingMs(), 0);
  h.c.pauseTimer(); // menu key / app-hide / confirm admitted in that window
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRun.remainingMs, 0);
  assert.equal(h.c.timerRun.minutes, 1, 'still armed: minutes is the configured limit');
  assert.equal(h.c.timerRun.expiredWhilePaused, true,
    'native TimerPause(1) keeps elapsed>=limit pending for the next room draw');
});

test('T1 guard: pause with remaining time latches nothing and preserves the remainder', () => {
  const h = tinyTimerCtx();
  h.c.startTimer(10, 1);
  h.clock(1000 + 4000);
  h.c.pauseTimer();
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRun.remainingMs, 600000 - 4000);
  assert.equal(h.c.timerRun.expiredWhilePaused ?? false, false);
});

test('T1 guard: other packs keep byte-identical legacy pause scalars (latch unread there)', () => {
  const h = tinyTimerCtx({ packId: 2 });
  h.c.startTimer(1, 1);
  h.clock(1000 + 60000);
  h.c.pauseTimer();
  // Spread out of the vm realm: strict deepEqual also compares prototypes.
  const { running, endsAt, remainingMs, minutes } = h.c.timerRun;
  assert.deepEqual({ running, endsAt, remainingMs, minutes },
    { running: false, endsAt: 61000, remainingMs: 0, minutes: 1 });
  // The latch may be recorded, but no pack-2..6 path reads it: the HUD,
  // receipt, and finish consumers are all pack-1-gated (see below).
});

function sceneFixture() {
  const h = makeDialogueChoiceHost(host, modules, { opcode: 37 });
  const c = h.ctx;
  const session = synthSession(synthMap());
  driveToIdle(session);
  armVmTimer(session, 1);
  const idle = session.snapshot();
  assert.equal(isRoomIdle(idle), true, 'precondition: idle room owns the frame');
  let now = 1000;
  Object.assign(c, {
    session,
    lastSnap: idle,
    GAME_PACK: { id: 1 },
    Date: { now: () => now },
  });
  vm.runInContext(extractHostFunctions(source, ['timerRemainingMs']).source, c);
  return { c, session, clock: value => { now = value; } };
}

test('T1: the returned room draws the zero strip while expiry is pending (was: hidden)', () => {
  const h = sceneFixture();
  // Host state exactly as pauseTimer leaves it after the T1 pause-at-zero.
  h.c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 1, expiredWhilePaused: true };
  const scene = h.c.buildSceneState(h.c.lastSnap);
  assert.deepEqual({ ...scene.timer }, { remainingMs: 0, paused: true },
    'native paused drawTimer draws zero digits before the tail fires');
  assert.ok(scene.timerStrip?.url, 'zero strip art resolves for the pending paint');
});

test('T1 guard: a disarmed stopped-zero clock stays hidden', () => {
  const h = sceneFixture();
  h.c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
  const scene = h.c.buildSceneState(h.c.lastSnap);
  assert.equal(scene.timer, null);
  assert.equal(scene.timerStrip, null);
});

test('T1 guard: other packs hide a stopped-zero clock even if the field is present', () => {
  const h = sceneFixture();
  h.c.GAME_PACK = { id: 3 };
  h.c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 1, expiredWhilePaused: true };
  const scene = h.c.buildSceneState(h.c.lastSnap);
  assert.equal(scene.timer, null);
  assert.equal(scene.timerStrip, null);
});

function finishFixture({ packId = 1 } = {}) {
  const session = synthSession(synthMap());
  driveToIdle(session);
  armVmTimer(session, 1);
  assert.equal(isRoomIdle(session.snapshot()), true, 'precondition: idle room owns the frame');
  if (packId !== 1) session.gamePack = { ...session.gamePack, id: packId };
  const c = {
    session,
    request: 1,
    gate: { isCurrent: token => token === 1 },
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 1, expiredWhilePaused: true },
    timerExpired: false,
    halt: false,
    paused: false,
    mg: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    isRoomIdle,
    pendingNativeQuickSave: null,
    pendingNativeMenuOpen: null,
    lastSnap: session.snapshot(),
    syncPlacedBank: noop,
    ensureTrack: noop,
    trackKeyFor: () => null,
    syncChrome: noop,
  };
  vm.createContext(c);
  vm.runInContext(extractHostFunctions(source,
    ['finishNativeRoomTimerPaint', 'stopTimer']).source, c);
  const receipt = {
    session, request: 1, timer: c.timerRun, mapId: 900, remainingMs: 0, consumed: false,
  };
  return { c, session, receipt };
}

test('T1: the first returned idle-room paint consumes the latch as a zero receipt', () => {
  const h = finishFixture();
  assert.equal(getSwitchEvent(h.session.game, 110), 0, 'E110 clear before the paint');
  // Receipt shaped exactly as renderGame issues it: same session/request/
  // timer identity, the painted map, and the drawn zero.
  const fired = h.c.finishNativeRoomTimerPaint(h.receipt);
  assert.equal(fired, true, 'latched zero consumes without requiring running');
  assert.equal(h.receipt.consumed, true);
  assert.equal(getSwitchEvent(h.session.game, 110), 1, 'native tail sets bit 110');
  assert.deepEqual({ ...h.c.timerRun }, { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    'native tail runs TimerOff');
  assert.ok(h.session.effects.some(e => e.type === 'timerExpiry'));
  const end = driveToIdle(h.session);
  assert.equal(((end.switches.events[4] ?? 0) & 0b10000000), 0b10000000,
    'chunk 11 ran (bit 39 set by F1)');
});

test('T1 guard: a re-armed clock invalidates the old latched receipt', () => {
  const h = finishFixture();
  h.c.timerRun = { running: true, endsAt: 61000, remainingMs: 60000, minutes: 1 };
  const fired = h.c.finishNativeRoomTimerPaint(h.receipt);
  assert.equal(fired, false);
  assert.equal(getSwitchEvent(h.session.game, 110), 0);
});

test('T3/F-01 contract pin: the host cannot fire early through its only pack-1 path', () => {
  // The native tail requires elapsed>=limit (@0x3d60c-0x3d6c8); the pack-1
  // VM is clockless by design, so the host enforces it with the zero
  // receipt. This pins that the seam stays unreachable early: a nonzero
  // (early) receipt never fires, before and after the T1 change.
  const h = finishFixture();
  h.c.timerRun = { running: true, endsAt: 61000, remainingMs: 60000, minutes: 1 };
  const early = {
    session: h.session, request: 1, timer: h.c.timerRun, mapId: 900,
    remainingMs: 60000, consumed: false,
  };
  const fired = h.c.finishNativeRoomTimerPaint(early);
  assert.equal(fired, false);
  assert.equal(early.consumed, false);
  assert.equal(getSwitchEvent(h.session.game, 110), 0, 'E110 stays clear on early receipt');
  assert.deepEqual(h.session.snapshot().timer, { minutes: 1, running: true }, 'clock still armed');
});

test('T1: renderGame issues the zero receipt for the latched clock, not only for running ones', () => {
  // Narrow source-shape pin: the full renderGame transaction needs the
  // shared .analysis records, so it cannot run on every machine. The
  // behavioral halves (latch set, zero drawn, latched receipt consumed)
  // are proven above against the real functions; this pins the remaining
  // issuance condition between them.
  const renderGame = extractHostFunctions(source, ['renderGame']).source;
  assert.match(renderGame, /timerRun\.running \|\| timerRun\.expiredWhilePaused === true/,
    'roomTimerPaint admits the expired-while-paused clock');
});
