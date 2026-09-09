import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext, settle } from './helpers/s07-host.js';

function fixture(view = 'title', pack = 1) {
  let clock = 1050;
  const paints = [];
  let finish;
  const paint = () => { paints.push(clock); return new Promise(resolve => { finish = resolve; }); };
  const c = hostContext(['frameLoop', 'nextTickAnchor'], {
    GAME_PACK: { id: pack }, screen: 'title', request: 7, appHidden: false,
    gameFrame: 12, titleFrame: 0, TITLE_FRAME_COUNT: 41, lastTick: 1000,
    TITLE_CADENCE_MS: 50, titleMenu: { state: { view } }, titleMount: null, rankingOverlay: null,
    gate: { isCurrent: token => token === 7 }, Date: { now: () => clock }, gameTouchClock: () => clock,
    requestAnimationFrame() {}, processNativeTitleContinue() { return false; }, processNativeTitleDismiss() {},
    paintTitleMenuOverlay: paint, drawTitle: paint, reportError(error) { throw error; },
  });
  return { c, paints, frame(now) { clock = now; c.frameLoop(now); },
    async complete(now,status='painted') { clock = now; finish(status); await settle(); } };
}

// timerCB0x5687c..0x568d0 rearms AFTER Render/flush. MyTimer_setTimerAfterPaint
// 0x56798..0x567ec uses max(period-elapsed,30), hence finish1099 -> due1129.
// Approved ROP1-B266 (S18-01): period-50 true floors wait for the pace boundary (1129) without look-ahead, so 1120/1128 wait and 1129 admits (rest 30 ms).
for (const view of ['title', 'main']) test(`S07-15/B133: slow ${view} paint retains30ms after completion`, async () => {
  const h = fixture(view); h.frame(1050); await h.complete(1099);
  h.frame(1100); h.frame(1119); assert.deepEqual(h.paints, [1050]);
  h.frame(1120); assert.deepEqual(h.paints, [1050]);
  h.frame(1128); assert.deepEqual(h.paints, [1050]);
  h.frame(1129); assert.deepEqual(h.paints, [1050, 1129]); await h.complete(1129);
});

// MyTimer_setTimerAfterPaint 0x56778: completed1100 + 30ms floor = 1130.
// Approved ROP1-B266 (S18-01): the work-50 stalled floor arms pace 1130, so 1120/1121/1129 wait and the pace boundary admits at 1130 (rest 30 ms, no look-ahead).
test('S07-15/B133: an active Render prevents overlapping Process/Render callbacks', async () => {
  const h = fixture(); h.frame(1050); h.frame(1100);
  assert.deepEqual(h.paints, [1050]); assert.equal(h.c.gameFrame, 13);
  await h.complete(1100); h.frame(1121); assert.deepEqual(h.paints, [1050]);
  h.frame(1129); assert.deepEqual(h.paints, [1050]);
  h.frame(1130); assert.deepEqual(h.paints, [1050, 1130]); await h.complete(1130);
});

// MyTimer_setTimerAfterPaint 0x56778: completed1051, elapsed1, delay49, due1100.
// Approved ROP1-B133 (S21-V01): period-50 cheap paints wait for deadline 1100, steady 20 fps.
test('S07-15/B133: cheap paints preserve the50ms nominal cadence', async () => {
  const h = fixture(); h.frame(1050); await h.complete(1051);
  h.frame(1090); assert.deepEqual(h.paints, [1050]);
  h.frame(1091); assert.deepEqual(h.paints, [1050], 'B133: deadline-9 waits');
  h.frame(1100); assert.deepEqual(h.paints, [1050, 1100]); await h.complete(1100);
});

test('S07-15: other packs retain their previous title scheduling', async () => {
  const h = fixture('title', 2); h.frame(1050); await h.complete(1099);
  h.frame(1100); assert.deepEqual(h.paints, [1050, 1100]); await h.complete(1100);
});

test('S07-15: an accepted confirmation Render passes its completion floor to loader6',async()=>{
  const h=fixture('confirm');h.frame(1050);
  // NewGameSub_Render can install loader6 while consuming the stored point;
  // timerCB0x568d0 still rearms that same menu callback after its paint.
  h.c.screen='game';h.c.request=8;h.c.session={pendingLoader:{kind:6,reason:'new-game'}};
  await h.complete(1099);
  assert.equal(h.c.lastTick+50,1129,'the new loader inherits the completed callback deadline');
});

// Approved ROP1-B266 (GATE-T01): work 49 and work 50 differ only by the 1 ms of work, not by a 10 ms p50Stalled look-ahead discontinuity (79 ms vs 80 ms, not 70 ms vs 80 ms).
test('S07-15/B133/GATE-T01: work 49 vs 50 has no 10 ms discontinuity', async () => {
  const a = fixture(); a.frame(1050); await a.complete(1099);
  a.frame(1120); assert.deepEqual(a.paints, [1050]);
  a.frame(1129); assert.deepEqual(a.paints, [1050, 1129]); await a.complete(1129);
  const b = fixture(); b.frame(1050); b.frame(1100);
  await b.complete(1100); b.frame(1129); assert.deepEqual(b.paints, [1050]);
  b.frame(1130); assert.deepEqual(b.paints, [1050, 1130]); await b.complete(1130);
  assert.equal((1130 - 1050) - (1129 - 1050), 1, 'work 50 interval exceeds work 49 by 1 ms, not 10 ms');
});

test('S07-15: a stale title paint cannot rearm an unrelated replacement loader',async()=>{
  const h=fixture('confirm');h.frame(1050);
  h.c.screen='game';h.c.request=8;h.c.session={pendingLoader:{kind:6,reason:'new-game'}};
  await h.complete(1099,'stale');
  assert.equal(h.c.lastTick,1050);
});
