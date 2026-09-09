/** GAME-PACK 4 (RoP4) gameplay-latched minigame commit through the real path.
 *
 * Owns: this file. Reads (never writes): src/game/rop4/vm-rop4.js (op34 +
 * resolveMinigame), tests/fixtures/rop4-minigame-ui/vectors.json (frozen
 * block-puzzle winning line). No render, no browser, no images.
 *
 * Native ground: `MiniGame::Result @0xafc1c` latches `[this+0xe]` exactly once
 * (`bxne lr` guard) during play — every family injector auto-fires it (block
 * `moveTile -> processTick`, DoorBlock submit, Synchro cap/miss drain, Lock
 * turn, KeyPad attempt) — and the script-side commit is the SEPARATE
 * `FinishMiniGame @0x89810` step (TimerPause(1) -> FreeMiniGame -> StopScript
 * -> `CheckAndDoEvent(ev,-1,N) @0x88eb8`, trigger 0xFF; bool-1 -> f5 <- d8
 * `@0x8986c` WIN, bool-0 -> f6 <- d9 `@0x89880` LOSE). The old
 * `resolveMinigame` conflated Result+Finish into one `session.resolve(win)`,
 * so a gameplay-latched (already-`_latched`) parked session hit the guard,
 * returned null, and the VM parked forever with no d8/d9 dispatch. The fix
 * performs Finish for latched sessions — sampling the latched TRANSITION —
 * without touching the host guard (`resolveCount` stays 1, never re-latches).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const vectors = JSON.parse(fs.readFileSync(
  path.join(__dirname, 'fixtures', 'rop4-minigame-ui', 'vectors.json'), 'utf8'));

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

// Chunk 0 runs op34; chunk 8 (d8) marks menuByte4=1 via op36, chunk 9 (d9)
// marks menuByte4=0. All other chunks are inert single-op yields.
function tripMap(mapId, op34Hex) {
  const chunks = [];
  for (let id = 0; id < 10; id += 1) chunks.push({ id, hex: '11' });
  chunks[0] = { id: 0, hex: op34Hex };
  chunks[8] = { id: 8, hex: '2401' };
  chunks[9] = { id: 9, hex: '2400' };
  return {
    id: mapId,
    imageId: 0,
    doors: [],
    functions: { count: 10, chunks },
    conditions: {
      count: 10,
      chunks: Array.from({ length: 10 }, (_, id) => ({ id, hex: id.toString(16).padStart(2, '0') })),
    },
    strings: { count: 1, entries: [{ id: 7, text: 'TWOTEN', hex: null }] },
  };
}

function withDealtRowZero(fn) {
  const realRandom = Math.random;
  Math.random = () => 0; // UM_Rand analogue: deal ROP4_BLOCK_PATTERNS[0]
  try {
    return fn();
  } finally {
    Math.random = realRandom;
  }
}

test('rop4 commit: block win played on the parked session commits d8 through the real path', () => {
  assert.deepEqual(vectors.blockWin.row, [2, 0, 5, 1, 6, 3, 4, 7, 8],
    'frozen winning line targets pattern row 0 (precondition for the stubbed deal)');
  const session = freshSession([tripMap(740, '2200070809')]);
  withDealtRowZero(() => session.loadMap(740));
  assert.equal(session.snapshot().wait, 'minigame', 'op34 parks the minigame wait');
  assert.equal(session.minigame.gameIdx, 0);

  // Play ON the parked session — no surface mirror. The winning press latches
  // Result gameplay-side (the transition is sampled synchronously with it).
  const parked = session.minigame;
  for (const { a, b } of vectors.blockWin.moves) {
    assert.equal(parked.moveTile(a, b), true, `press (${a},${b}) slides`);
  }
  assert.equal(parked.isSolved(), true);
  assert.deepEqual(parked.dispatches, [{ trigger: 0xff, event: 8, bool: true }],
    'gameplay latched the WIN transition (d8) on the parked session');
  assert.equal(parked.resolveCount, 1);
  assert.equal(session.snapshot().wait, 'minigame',
    'the gameplay latch does NOT release the script wait — only Finish does');

  // The host commits the sampled bool; Finish fires CheckAndDoEvent(0xFF, d8).
  session.resolveMinigame(true);
  const verdict = session.effects.find((e) => e.type === 'minigameVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [true, 8, 255]);
  assert.equal(verdict.gameIdx, 0);
  assert.equal(parked.resolveCount, 1, 'the guard never re-latched: exactly-once holds');
  assert.equal(session.minigame, null, 'FreeMiniGame clears the session (f4 = 2)');
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.game.menuByte4, 1, 'VM continued into the d8 win chunk');
  assert.throws(() => session.resolveMinigame(true), /not waiting for minigame/,
    'verdict is one-shot at the VM seam too');
});

test('rop4 commit: keypad loss played on the parked session commits d9 through the real path', () => {
  const session = freshSession([tripMap(741, '2208070809')]);
  session.loadMap(741);
  assert.equal(session.snapshot().wait, 'minigame');
  assert.equal(session.minigame.gameIdx, 8);
  assert.equal(session.minigame.answer, 'TWOTEN', 'KeyPad-8 answers the prompt verbatim');

  const parked = session.minigame;
  const latched = parked.attempt('WRONG');
  assert.deepEqual(latched, { trigger: 0xff, event: 9, bool: false },
    'gameplay latched the LOSE transition (d9) on the parked session');
  assert.equal(parked.resolveCount, 1);

  // Pre-arm the marker so the lose chunk's write is observable (not a default).
  session.game.menuByte4 = 1;
  session.resolveMinigame(false);
  const verdict = session.effects.find((e) => e.type === 'minigameVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [false, 9, 255]);
  assert.equal(parked.resolveCount, 1, 'the guard never re-latched: exactly-once holds');
  assert.equal(session.minigame, null);
  assert.equal(session.snapshot().wait, null);
  assert.equal(session.game.menuByte4, 0, 'VM continued into the d9 lose chunk');
});

// P4-C33 (F2): EventMgr::FinishMiniGame @0x89810 runs GameData::TimerPause(1) @0x91cd8 at @0x89840 (live arm) /
// @0x89894 (freed arm) BEFORE FreeMiniGame @0x84864 / StopScript @0x847e8 / CheckAndDoEvent. So every commit that
// resolveMinigame performs (latched WIN/LOSE and give-up) folds and pauses the CHAPTER clock first; both arms call
// only 0x91cd8, never InsTimerPause @0x91b28.

test('FinishMiniGame folds and pauses the chapter clock before the d9 give-up dispatch (TimerPause(1) @0x89840)', () => {
  const session = freshSession([tripMap(743, '2c3c0001' + '2202070809')]); // op44(60,0,1) arms 60 s; op34 idx 2 MicroScope
  session.loadMap(743);
  assert.equal(session.snapshot().wait, 'minigame');
  assert.equal(session.minigame.gameIdx, 2);
  const t = session.game.insTimer4;
  assert.deepEqual([t.accMs, t.paused, t.elapsedMs], [60000, 1, 0], 'TimerOn @0x92964 arms paused');
  session.tick(10000);
  assert.deepEqual([t.paused, t.baseMs, t.elapsedMs], [0, 10000, 0], 'the minigame launch resumes the clock (@0x89548 analogue)');
  session.tick(15000);
  assert.deepEqual([t.paused, t.baseMs, t.elapsedMs], [0, 10000, 0]);
  session.minigame.finish(false); // give-up: MiniGame::onReleasedComponent comp 0x13 @0xafc10
  session.resolveMinigame(false);
  assert.deepEqual([t.paused, t.elapsedMs, t.baseMs, t.accMs], [1, 5000, 10000, 60000], 'fold + pause at the commit frame');
  assert.equal(session.game.menuByte4, 0, 'the d9 lose chunk ran');
  assert.equal(session.snapshot().wait, null);
  session.tick(15020);
  assert.deepEqual([t.paused, t.baseMs, t.elapsedMs], [0, 15020, 5000], 'the next gate resumes (room idle)');
  assert.equal(session.timerRemain4(20000), 50020);
});

test('a WIN commit pauses too (MiniGame_Result @0xafc48 -> FinishMiniGame(true))', () => {
  const session = freshSession([tripMap(746, '2c3c0001' + '2208070809')]);
  session.loadMap(746);
  const t = session.game.insTimer4;
  session.tick(10000);
  session.tick(15000);
  session.minigame.attempt('TWOTEN');
  session.resolveMinigame(true);
  assert.deepEqual([t.paused, t.elapsedMs], [1, 5000]);
  assert.equal(session.game.menuByte4, 1);
});

test('no armed chapter clock: TimerPause(1) is a no-op (limit gate @0x91cec-0x91d84)', () => {
  const session = freshSession([tripMap(747, '2208070809')]); // no op44
  session.loadMap(747);
  const before = JSON.stringify(session.game.insTimer4);
  session.tick(10000);
  session.minigame.attempt('WRONG');
  session.resolveMinigame(false);
  assert.equal(JSON.stringify(session.game.insTimer4), before);
  assert.equal(session.game.menuByte4, 0);
});

test('a refused commit (contradicting bool) leaves the clock running', () => {
  const session = freshSession([tripMap(748, '2c3c0001' + '2208070809')]);
  session.loadMap(748);
  const t = session.game.insTimer4;
  session.tick(10000);
  session.tick(15000);
  session.minigame.attempt('TWOTEN');
  assert.throws(() => session.resolveMinigame(false), /contradicts/);
  assert.deepEqual([t.paused, t.elapsedMs, t.baseMs], [0, 0, 10000]);
});

test('rop4 commit: host bool contradicting the latched verdict halts fail-closed', () => {
  const session = freshSession([tripMap(742, '2208070809')]);
  session.loadMap(742);
  const parked = session.minigame;
  parked.attempt('TWOTEN'); // gameplay latches WIN (d8)
  assert.equal(parked.resolveCount, 1);

  // Finish takes no second bool in the native (@0x89810 samples the latch via
  // @0x8986c/@0x89880): a contradicting host bool is caller misuse, not a coin flip.
  assert.throws(() => session.resolveMinigame(false), /contradicts gameplay-latched verdict/,
    'mismatched commit halts naming the latch');
  assert.equal(session.snapshot().wait, 'minigame', 'failed commit keeps the park');
  assert.equal(session.minigame, parked, 'failed commit keeps the session');
  assert.equal(parked.resolveCount, 1, 'failed commit latches nothing');
  assert.equal(session.effects.find((e) => e.type === 'minigameVerdict'), undefined);

  // The park survives the halt: the sampled bool still commits after it.
  session.resolveMinigame(true);
  const verdict = session.effects.find((e) => e.type === 'minigameVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [true, 8, 255]);
  assert.equal(session.game.menuByte4, 1, 'VM continued into the d8 win chunk');
});

// P4-C05 (BD-04 / MB-05 / SYN-04): one native frame is SDKMIDlet::run @0x741c0 = GameImpl::update (@0x74230 -> GameFrame::Process
// -> EventMgr::Process @0x8acd8 -> MiniGame_Process @0xb0818, whose Result commits FinishMiniGame @0x89810 inside that Process)
// and only then SDKCanvas::paint (@0x74254 -> PostRender: the DrawTimer arms, EventMgr::PostRender sb = 1 @0x8a898 behind the
// [ev+0xf4] == 1 gate @0x8a640, GameFrame::PostRender state 3 @0x9653c). `tick(nowMs, { hostProcess })` runs the host's Process
// share after the frame-start gate and before the DrawTimer lanes. Expected values: the original GameData / EventMgr::FinishMiniGame
// / DrawTimer / AllTimerPause run under unicorn (B-S02 design §1.4, runs A-D).
const commitWinInProcess = (session) => () => {
  session.minigame.attempt('TWOTEN'); // MiniGame::Result(true) latches [this+0xe] @0xafc1c ...
  session.resolveMinigame(true); // ... and tail-calls FinishMiniGame (`b @0xafc48`) in the same Process
};

test('P4-C05: a Result in the expiry frame commits d8 before the DrawTimer zero arm (run A: d8, then TimerGameOver -> event 3)', () => {
  const session = freshSession([tripMap(749, '2c3c0000' + '2208070809')]); // op44(60 s, show 0) + op34 KeyPad-8
  session.loadMap(749);
  session.tick(10000); // the launch arm's TimerPause(0) @0x89548: the clock runs from 10000
  const t = session.game.insTimer4;
  let seen = null;
  const mark = session.effects.length;
  session.tick(70000, {
    hostProcess: () => {
      seen = [session.nowMs4, t.paused, session.wait]; // this frame's clock reaches the commit (B-S00 hand-off)
      commitWinInProcess(session)();
    },
  });
  assert.deepEqual(seen, [70000, 0, 'minigame']);
  const fx = session.effects.slice(mark).filter((e) => e.type === 'minigameVerdict' || e.type === 'timerExpiry');
  assert.deepEqual(fx.map((e) => [e.type, e.win ?? null, e.event, e.via ?? null]), [
    ['minigameVerdict', true, 8, null],
    ['timerExpiry', null, 3, 'drawTimerHandoff'],
  ], 'run A: CheckAndDoEvent(-1, 8) in Process, then DrawTimer(sb 0) -> TimerGameOver -> CheckAndDoEvent(-1, 3)');
  assert.equal(session.game.menuByte4, 1, 'the d8 chunk ran');
  assert.deepEqual([t.accMs, t.runFlag], [0, 0], 'TimerOff @0x92044 (run A: limit 0)');
  assert.deepEqual([session.wait, session.rop4PendingGoto], ['yield', 3], 'event 3 rides the deferred tail (port adaptation)');
});

test('P4-C05: without a Process commit the same frame is the sb = 1 DrawTimer arm (run B: FinishMiniGame(false) @0x928d4 -> d9)', () => {
  const session = freshSession([tripMap(750, '2c3c0000' + '2208070809')]);
  session.loadMap(750);
  session.tick(10000);
  session.tick(70000);
  const v = session.effects.filter((e) => e.type === 'minigameVerdict');
  assert.deepEqual(v.map((e) => [e.win, e.event, e.via]), [[false, 9, 'DrawTimerExpiry']]);
});

test('P4-C05: the DUR arm (op46 1 s, event 3): a Result at remaining 1000 ms commits d8, then event 3 fires and is consumed (run C)', () => {
  const session = freshSession([tripMap(751, '2c3c0000' + '2e010003' + '2208070809')]);
  session.loadMap(751);
  session.tick(10000);
  const mark = session.effects.length;
  session.tick(69000, { hostProcess: commitWinInProcess(session) });
  const fx = session.effects.slice(mark).filter((e) => e.type === 'minigameVerdict' || e.type === 'timerExpiry');
  assert.deepEqual(fx.map((e) => [e.type, e.win ?? null, e.event, e.via ?? null]), [
    ['minigameVerdict', true, 8, null],
    ['timerExpiry', null, 3, 'drawTimerDurThreshold'],
  ]);
  const t = session.game.insTimer4;
  assert.deepEqual([t.accMs, t.runFlag, t.paused, t.elapsedMs, t.durSs, t.expiryEvt], [60000, 1, 1, 59000, -1, 0xff],
    'run C: still armed, paused at elapsed 59000, dur / evt consumed to -1 (@0x92358-0x92370)');
});

test('P4-C05: the commit frame keeps TimerPause(1) @0x89840; the clock resumes in the next frame (run D: AllTimerPause(0) @0x96850)', () => {
  const session = freshSession([tripMap(752, '2c3c0000' + '2208070809')]);
  session.loadMap(752);
  session.tick(10000);
  session.tick(15000, { hostProcess: commitWinInProcess(session) });
  const t = session.game.insTimer4;
  assert.equal(session.wait, null, 'the d8 chunk ended: the room is idle inside the commit frame');
  assert.deepEqual([t.paused, t.elapsedMs, t.baseMs], [1, 5000, 10000], 'folded at 15000, not resumed by the closing gate');
  session.tick(15033);
  assert.deepEqual([t.paused, t.baseMs, t.elapsedMs], [0, 15033, 5000]);
  assert.equal(session.timerRemain4(15066), 54967, 'run D: GetCurRemainTime @0x91c44 = 54967 (a commit-frame resume gives 54934)');
});

test('P4-C05 (A-01): a gameplay-latched WIN on the parked session commits d8 before DrawTimer arms in VM-only tick without hostProcess', () => {
  const session = freshSession([tripMap(753, '2c3c0000' + '2208070809')]); // op44(60 s, show 0) + op34 KeyPad-8
  session.loadMap(753);
  session.tick(10000);
  const parked = session.minigame;
  const latched = parked.attempt('TWOTEN'); // gameplay API latches WIN/d8=8 on the parked session
  assert.deepEqual(latched, { trigger: 255, event: 8, bool: true });
  assert.equal(session.wait, 'minigame');
  const mark = session.effects.length;
  session.tick(70000); // VM-only interface; no hostProcess hook required
  const fx = session.effects.slice(mark).filter((e) => e.type === 'minigameVerdict' || e.type === 'timerExpiry');
  assert.deepEqual(fx.map((e) => [e.type, e.win ?? null, e.event, e.via ?? null]), [
    ['minigameVerdict', true, 8, null],
    ['timerExpiry', null, 3, 'drawTimerHandoff'],
  ], 'already-latched WIN commits d8 before timer handling; no synthetic d9 is fabricated');
  assert.equal(session.game.menuByte4, 1, 'the d8 win chunk ran');
  assert.deepEqual([session.wait, session.rop4PendingGoto], ['yield', 3]);
});

// P4-C06 (F1 / MS-007): the DrawTimer arms that meet a LIVE minigame (sb = 1: EventMgr::PostRender @0x8a898 behind
// [ev+0xf4] == 1 @0x8a640). Both arms open with FinishMiniGame(false) @0x89810 (TimerPause(1) @0x89840, FreeMiniGame,
// StopScript @0x89850, CheckAndDoEvent(-1, d9) @0x8986c: the d9 chunk runs to its first park), then Interpreter::stopScript
// @0x928dc / @0x9292c frees that chunk (the current token only, @0x9fbbc-0x9fbd8) while its park survives. The zero arm goes
// on into TimerGameOver @0x921d8 (TimerOff, StopScript, CheckAndDoEvent(-1, 3) @0x92208), the DUR arm into
// CheckAndDoEvent(-1, s8[gd+0x189c]) @0x92314 and the hit-only consume @0x92320-0x92370; both dispatches APPEND behind the
// surviving park (Interpreter::doEvent push @0x9fea0). Expected values: the original DrawTimer / FinishMiniGame / Interpreter /
// TickEvent on the shipped banks under unicorn (B-S03 design §1.5): scenes 154 (zero) and 83 (DUR) run d9's op109(34) and
// park on op16(10); after the frame the dead counter reads 9 and event 3's chunk starts at the 9th TickEvent. Every chunk
// below marks itself with a distinct op36 operand: d9 = op109(34) + op16(10) + op36(9), event 3 = op36(3).
const c06Map = (id, timerHex, d9Hex = '6d22' + '100a' + '2409', ev3Hex = '2403') => {
  const m = tripMap(id, timerHex + '2208070809'); // + op34 KeyPad-8 (d8 8, d9 9)
  m.functions.chunks[9] = { id: 9, hex: d9Hex };
  m.functions.chunks[3] = { id: 3, hex: ev3Hex };
  return m;
};
const c06Fx = (fx) => fx
  .filter((e) => ['timerExpiry', 'minigameVerdict', 'scriptStopped', 'sound', 'menuByte'].includes(e.type))
  .map((e) => [e.type, e.via ?? null, e.event ?? e.soundId ?? e.operands?.[0] ?? null]);

test('P4-C06: the zero arm over a live minigame runs d9 to its first park, kills it, turns the clock off and queues event 3 behind the dead op16 (unicorn scene 154)', () => {
  const session = freshSession([c06Map(760, '2c3c0000')]); // op44(60 s, show 0)
  session.loadMap(760);
  session.tick(10000); // the launch arm's TimerPause(0) @0x89548
  session.game.menuByte4 = 2; // sentinel
  const mark = session.effects.length;
  session.tick(70000); // remaining 0, the KeyPad live: DrawTimer(sb = 1) -> @0x928c4
  assert.deepEqual(c06Fx(session.effects.slice(mark)), [
    ['timerExpiry', 'drawTimerZeroHandoff', 9],
    ['minigameVerdict', 'DrawTimerExpiry', 9],
    ['scriptStopped', 'finishMiniGame', null], // StopScript @0x89850: the op34 chunk
    ['sound', 'PlaySound', 0x652 + 34], // the d9 prefix ran (op109(34))
    ['scriptStopped', 'drawTimerStopScript', null], // Interpreter::stopScript @0x928dc: d9, parked on op16(10)
    ['timerExpiry', 'drawTimerHandoff', 3], // TimerGameOver @0x921d8
  ]);
  const t = session.game.insTimer4;
  assert.deepEqual([t.accMs, t.runFlag, t.durSs, t.expiryEvt, session.timerShow4], [0, 0, -1, 0xff, 0], 'TimerOff @0x92044');
  assert.equal(session.game.menuByte4, 2, 'the d9 marker behind op16 never ran: the chunk was killed');
  assert.deepEqual([session.wait, session.delayTicks, session.latch4], ['delay', 9, 16],
    'the dead op16 park survives; the dispatch\'s own TickEvent counted 10 -> 9 (unicorn: [ev+0xc4] = 9)');
  assert.deepEqual(session.funcQueue.map((e) => [e.id, e.pc]), [[3, 0]], 'event 3 queued behind it (doEvent push @0x9fea0)');
  assert.equal(session.rop4PendingGoto, null, 'no deferred tail');
  for (let i = 1; i <= 8; i += 1) {
    session.tick(70000 + 33 * i);
    assert.deepEqual([session.wait, session.delayTicks], ['delay', 9 - i], `TickMovie case 16 @0x87104, frame +${i}`);
  }
  const mark9 = session.effects.length;
  session.tick(70000 + 33 * 9);
  assert.deepEqual(c06Fx(session.effects.slice(mark9)), [['menuByte', 'op36', 3]], 'unicorn: event 3 starts at the 9th TickEvent');
  assert.equal(session.wait, null);
});

test('P4-C06: the DUR arm over a live minigame kills d9 the same way; the programmed event queues behind the dead op16 and dur / evt are consumed on the hit (unicorn scene 83)', () => {
  const session = freshSession([c06Map(761, '2c3c0000' + '2e010003')]); // op44(60 s) + op46(1 s, event 3)
  session.loadMap(761);
  session.tick(10000);
  const mark = session.effects.length;
  session.tick(69500); // remaining 500 <= 1 * 1000 (@0x922b4 / @0x922c4)
  const fx = session.effects.slice(mark);
  assert.deepEqual(c06Fx(fx), [
    ['timerExpiry', 'drawTimerDurThreshold', 9],
    ['minigameVerdict', 'DrawTimerExpiry', 9],
    ['scriptStopped', 'finishMiniGame', null],
    ['sound', 'PlaySound', 0x652 + 34],
    ['scriptStopped', 'drawTimerStopScript', null], // @0x9292c
    ['timerExpiry', 'drawTimerDurThreshold', 3], // b @0x922e8 -> CheckAndDoEvent(-1, 3) @0x92314
  ]);
  const dur = fx.filter((e) => e.type === 'timerExpiry').pop();
  assert.deepEqual([dur.hit, dur.consumed, dur.remainingMs, dur.keepScript], [true, true, 500, false]);
  const t = session.game.insTimer4;
  assert.deepEqual([t.accMs, t.runFlag, t.paused, t.elapsedMs, t.durSs, t.expiryEvt], [60000, 1, 1, 59500, -1, 0xff],
    'unicorn: the limit is kept, paused at the frame (TimerPause(1) @0x922d8), dur / evt -1 (@0x9236c / @0x92370)');
  assert.deepEqual([session.wait, session.delayTicks], ['delay', 9]);
  assert.deepEqual(session.funcQueue.map((e) => e.id), [3]);
  for (let i = 1; i <= 8; i += 1) session.tick(69500 + 33 * i);
  const mark9 = session.effects.length;
  session.tick(69500 + 33 * 9);
  assert.deepEqual(c06Fx(session.effects.slice(mark9)), [['menuByte', 'op36', 3]]);
});

test('P4-C06: a d9 chunk that ends without parking leaves no park; TimerGameOver runs event 3 in the same frame', () => {
  const session = freshSession([c06Map(762, '2c3c0000', '2409')]); // d9 = op36(9) only
  session.loadMap(762);
  session.tick(10000);
  const mark = session.effects.length;
  session.tick(70000);
  assert.deepEqual(c06Fx(session.effects.slice(mark)), [
    ['timerExpiry', 'drawTimerZeroHandoff', 9],
    ['minigameVerdict', 'DrawTimerExpiry', 9],
    ['scriptStopped', 'finishMiniGame', null],
    ['menuByte', 'op36', 9],
    ['timerExpiry', 'drawTimerHandoff', 3],
    ['menuByte', 'op36', 3],
  ], 'the second stopScript finds no current token (@0x9fbcc); CheckAndDoEvent(-1, 3) runs event 3 at once');
  assert.deepEqual([session.wait, session.funcQueue.length, session.rop4PendingGoto], [null, 0, null]);
});

test('P4-C06: the DUR consume re-reads durSs after the dispatch: a chunk that programs a lower threshold keeps it (@0x92328-0x92350)', () => {
  // op46(5 s, event 3); d9 = op36(9) ends at once; event 3 = op46(2 s, event 3) + op36(3), run inside the dispatch
  const session = freshSession([c06Map(763, '2c3c0000' + '2e050003', '2409', '2e020003' + '2403')]);
  session.loadMap(763);
  session.tick(10000);
  const mark = session.effects.length;
  session.tick(65500); // remaining 4500 <= 5 * 1000
  const dur = session.effects.slice(mark).filter((e) => e.type === 'timerExpiry').pop();
  assert.deepEqual([dur.event, dur.hit, dur.consumed, dur.remainingMs], [3, true, false, 4500]);
  const t = session.game.insTimer4;
  assert.deepEqual([t.durSs, t.expiryEvt], [2, 3], 'remaining 4500 > the new 2 * 1000: the consume is skipped (bgt @0x92350)');
});

