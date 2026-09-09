import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext, settle } from './helpers/s07-host.js';
import { createBusyFrame } from '../src/ui/busy-frame.js';

function fixture(pack = 1) {
  let finish;
  const paint = new Promise(resolve => { finish = resolve; });
  const restored = { session: { gamePack: { id: pack } }, playtimeMs: 30, timerRemainingMs: 0 };
  const notices = [];
  const c = hostContext(['loadFromSlot'], {
    GAME_PACK: { id: pack }, screen: 'game', quickSaveOwnsInput: () => false,
    nativeMenu: { isOpen: () => false }, currentProfile: () => ({}),
    loadGame: () => restored, localStorage: {}, mapsJsonRaw: {}, spritesJsonRaw: {},
    imageDimensions: {}, characterData: {}, nativeUseDataForSession: () => [],
    fingerprint: null, request: 1, retainedNativePlaytimePaused: false,
    session: null, gate: { isCurrent: () => true },
    swapSession(next) { c.session = next; }, gameStep: () => paint,
    notify: s => notices.push(s), timerRun: {}, timerExpired: false,
    // Approved ROP1-B70 (S18-08): the pack-1 playtime anchor samples gameTouchClock.
    gameTouchClock: () => 1000,
    playtimeMs: 0, lastPlaytimeTick: 1000, retainedNativePlaytimeAnchor: 0,
  });
  return { c, paint, finish, notices };
}

// LoadFrame_Process 0x4d85c/0x4d73c/0x4d750 initializes the saved room;
// timerCB 0x56898..0x568d0 completes that Render before rearming MyTimer.
test('S21-01: Continue returns its whole first room Render transaction', async () => {
  const h = fixture();
  const pending = h.c.loadFromSlot(0, { deferLoader: true });
  assert.equal(pending, h.paint);
  // S15-V01 (round 28): LoadFrame_Process 0x4d774 loader 6 emits no message
  // on a successful Continue, so the status line is left unchanged.
  assert.equal(h.notices.length, 0, 'no status notice on Continue');
  let complete = false;
  pending.then(() => { complete = true; });
  await settle(); assert.equal(complete, false);
  h.finish('painted'); await settle(); assert.equal(complete, true);
});

test('packs2-6 retain their synchronous load return', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture(pack);
    assert.equal(h.c.loadFromSlot(0, { deferLoader: true }), undefined);
    assert.equal(h.notices.length, 1);
    h.finish();
  }
});

// MyTimer_setTimerAfterPaint 0x567dc..0x567ec clamps to 30ms;
// kernel timerLoop 0x6913c..0x69224 requires strictly now+10>deadline.
test('S21-01: frame delivery unlocks only after Render and the after-paint reservation', async () => {
  let wall = 1000, finish;
  const delivered = [];
  const busy = createBusyFrame();
  const c = hostContext(['frameLoop'], {
    GAME_PACK: { id: 1 }, screen: 'title', gameTickMs: 55,
    lastTick: 945, gameFrame: 10, titleFrame: 0, titleMount: null,
    request: 1, titleMenu: null, rankingOverlay: null, TITLE_CADENCE_MS: 55,
    appHidden: false, pack1FrameDelivery: busy,
    requestAnimationFrame() {}, gameTouchClock: () => wall,
    Date: { now: () => wall },
    processNativeTitleContinue: () => false, processNativeTitleDismiss() {},
    drawTitle: () => new Promise(resolve => { finish = resolve; }), reportError(error) { throw error; },
  });
  c.frameLoop.nativeTimer = { period: 55, deadline: 1000, busy: false, epoch: 0 };
  c.frameLoop(wall);
  busy.input('key', () => delivered.push([wall, c.frameLoop.nativeTimer.deadline]));
  assert.equal(busy.busy, true); assert.deepEqual(delivered, []);
  wall = 1080; finish('painted'); await settle();
  assert.equal(busy.busy, false); assert.equal(c.frameLoop.nativeTimer.busy, false);
  assert.deepEqual(delivered, [[1080, 1110]]);
});
