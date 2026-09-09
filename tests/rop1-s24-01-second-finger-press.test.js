/** S24-01 (Approved ROP1-B326): a second finger's press while a hold is latched fires as in the APK; B's press acts on the repeat, only the owning finger's lift ends the hold.
 * Steam APK: MiniGame_KeyPressed 0x54010..0x5401c returns while _iKeyCode is latched, so B's press inside the picture starts no hold and never takes ownership; MainFrame_setTouchReleaseTime 0x4e0c8 carries no finger, but the port ties the hold to the pointer that really started it. Session selection still updates (MiniGame_checkTouchPoint 0x533e8), KeyProc heats the selected cell.
 * Lock APK: MainFrame_setTouchPointTime 0x4e1ac..0x4e1d8 stores XY, sets _tPointPressTime=now, _tPointReleaseTime=-1 and calls MiniGame_Lock_set_LockFrm(-1) (0x52bf8, lock[4..5]=-1) for IDs 4/5 only, restarting the 1000 ms delay (Render 0x54fa4..0x54fbc / 0x557f8 cmp #0x3e8) and the 4-frame counter. MiniGame_checkTouchPoint 0x530f8..0x53828 runs on Render for the stored point and writes lock[6]: digit column -> -1 (0x5316c/0x5348c/0x5353c), up -> 0 + step (0x53628), down -> 1 + step (0x537a8), confirm -> -1 + nBASE_KeyPressed(-5) (0x53814..0x53824), other in-region -> -1 (0x53800), outside -> -1 (0x53434). MiniGame_Lock_ReleaseTouch 0x52b58 returns while lock[6]==-1, so a non-arrow B tap STOPS the repeat and an arrow B tap switches it after a fresh delay. LOCK_CONFIRM (baseX+46, baseY+116, 33x14, 0x537c4..0x53824) and digit columns (baseX+41+15i, baseY+51, 12x21) dispatch on that press.
 * Approved correction: B's press acts on the repeat as in the APK above; only B's lift is ignored, and the hold ends on the owner's lift or a whole-gesture cancel. One pointer-id normalisation: missing is 1. checkTouchPoint writes lock[6] for IDs 4/5/6 (jump table 0x530d4 entries 4,5,6 -> 0x530f8; outside path 0x53418..0x53434 IDs 4..6), and Approved ROP1-B48 arms ID6 on the same touch clock, so B's press for ID 6 restarts the press time/counter and switches or stops the repeat like IDs 4/5.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MiniGameSession } from '../src/minigames/session.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { groupChildren, loadManifest } from '../src/resources/assets.js';
import { createRasterMiniEnvironment } from '../tools/rop-audit/rop1-ui-cpu-audit.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8')));
const sprites = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8')).sprites;

function clock() {
  let time = 100050, next = 0;
  const pending = new Map();
  return {
    now: () => time,
    scheduler: { requestFrame(fn) { pending.set(++next, fn); return next; }, cancelFrame(id) { pending.delete(id); } },
    frame(dt = 55) { time += dt; const due = [...pending.values()]; pending.clear(); for (const fn of due) fn(time); },
  };
}

async function mounted(id = 4) {
  const env = createRasterMiniEnvironment(ROOT), time = clock(), session = new MiniGameSession({ id });
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, {
    session,
    nativeKeyRender: id !== 1,
    nativeDryerInput: id === 1,
    assets: {
      groupChildren(name) { return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format })); },
      sprite(name) { return sprites.find(s => s.name === name); },
    },
    now: time.now,
    scheduler: time.scheduler,
  });
  const canvas = env.support.walk(parent, e => e.tagName === 'CANVAS')[0];
  assert.ok(canvas, 'mounted canvas exists');
  await env.raster.settle();
  time.frame(0);
  return {
    env, parent, time, session, controller: handle.controller, canvas,
    ev(type, x, y, extra = {}, target = canvas) {
      target.dispatchEvent({
        type, bubbles: true, clientX: x, clientY: y,
        preventDefault() {}, stopPropagation() {},
        ...extra,
      });
    },
    close() { handle.destroy(); env.restore(); },
  };
}

describe('S24-01 second-finger press while a hold is latched (Approved ROP1-B326)', () => {
  it('steam same-cell: A holds cell 0, B same-cell press keeps owner 7, B lift keeps hold, A lift ends it', async () => {
    const h = await mounted(1);
    try {
      h.ev('pointerdown', 120, 200, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 120, 200, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      assert.equal(h.session.snapshot().popup, -1);
      h.ev('pointerdown', 90, 150, { pointerId: 7, isPrimary: true });
      assert.ok(h.session.snapshot().holding !== null && h.session.snapshot().holding.index === 0);
      assert.equal(h.controller._dryerHoldPointerId, 7);
      const startBefore = h.session.snapshot().holding.startMs;
      // B presses the same cell while latched (MiniGame_KeyPressed 0x54010..0x5401c returns).
      h.ev('pointerdown', 92, 152, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      assert.equal(h.session.snapshot().holding.index, 0, 'same-cell re-press keeps A cell');
      assert.equal(h.session.snapshot().holding.startMs, startBefore, 'same-cell re-press keeps start time');
      assert.equal(h.controller._dryerHoldPointerId, 7, 'B same-cell press must not take ownership');
      h.ev('pointerup', 92, 152, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      assert.ok(h.session.snapshot().holding !== null, 'B lift must not end A steam hold');
      assert.equal(h.controller._dryerHoldPointerId, 7);
      h.ev('pointerup', 90, 150, { pointerId: 7, isPrimary: true });
      assert.equal(h.session.snapshot().holding, null, 'owning finger lift ends the steam hold');
    } finally { h.close(); }
  });

  it('steam other-cell: A holds cell 0, B other-cell press while latched never takes ownership, B lift keeps hold, A lift ends it', async () => {
    const h = await mounted(1);
    try {
      h.ev('pointerdown', 120, 200, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 120, 200, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 90, 150, { pointerId: 7, isPrimary: true });
      assert.equal(h.controller._dryerHoldPointerId, 7);
      // B presses another cell: selection moves, but ownership stays with A (no new hold starts while latched).
      h.ev('pointerdown', 150, 150, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      assert.ok(h.session.snapshot().holding !== null, 'hold continues after B press');
      assert.equal(h.controller._dryerHoldPointerId, 7, 'B other-cell press must not take ownership while latched');
      h.ev('pointerup', 150, 150, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      assert.ok(h.session.snapshot().holding !== null, 'B other-cell lift must not end hold');
      assert.equal(h.controller._dryerHoldPointerId, 7);
      h.ev('pointerup', 90, 150, { pointerId: 7, isPrimary: true });
      assert.equal(h.session.snapshot().holding, null, 'owning finger lift ends the hold');
    } finally { h.close(); }
  });

  it('lock digit: A holds up arrow, B digit-select tap fires (selectedDigit becomes 1) and stops the repeat (lock[6]=-1)', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      assert.equal(h.session.snapshot().popup, -1);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._nativeLockReleased, false);
      assert.equal(h.controller._lockHoldPointerId, 7);
      assert.equal(h.controller._nativeLockDirection, 'up');
      assert.equal(h.session.snapshot().selectedDigit, 0);
      const beforeB = [...h.session.snapshot().digits];
      const pressedAtBeforeB = h.controller._nativeLockPressedAt;
      // B taps digit column 1 (lockDigitRect(1) 116,178 12x21) while A holds.
      // MainFrame_setTouchPointTime 0x4e1ac..0x4e1d8 restarts the 1000 ms
      // delay; checkTouchPoint writes lock[6]=-1 (0x5348c), so the repeat stops.
      h.ev('pointerdown', 122, 189, { pointerId: 9, isPrimary: false });
      assert.ok(h.controller._nativeLockPressedAt > pressedAtBeforeB,
        'B DOWN must restart the press time (set_LockFrm(-1), lock[4..5]=-1)');
      h.time.frame(55);
      assert.equal(h.session.snapshot().selectedDigit, 1, 'B digit-select must fire while A holds arrow');
      assert.equal(h.controller._nativeLockReleased, false, 'B digit press must not release the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      assert.equal(h.controller._nativeLockDirection, null, 'B digit tap must clear the repeat direction (lock[6]=-1)');
      assert.equal(h.controller._nativeLockIndex, null, 'B digit tap must clear the held wheel (lock[6]=-1)');
      h.ev('pointerup', 122, 189, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'B lift must not end the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      for (let i = 0; i < 20; i++) h.time.frame(55);
      const afterB = [...h.session.snapshot().digits];
      assert.deepEqual(afterB, beforeB, 'repeat must be stopped after B digit tap (digits stay where they were at B press)');
      h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
      const atALift = [...h.session.snapshot().digits];
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, atALift, 'nothing repeats once the owner lifts');
    } finally { h.close(); }
  });

  it('lock down arrow: A holds up, B taps down arrow (one step down), no repeat for 1000 ms after B, then repeats DOWN', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._nativeLockDirection, 'up');
      assert.equal(h.session.snapshot().selectedDigit, 0);
      const upDigits = [...h.session.snapshot().digits];
      const pressedAtBeforeB = h.controller._nativeLockPressedAt;
      // B taps the down arrow of wheel 0 (100,203 12x15) while A holds up.
      // lock[6]=1 (0x537a8): one step down now, fresh 1000 ms delay, then repeat DOWN.
      h.ev('pointerdown', 107, 208, { pointerId: 9, isPrimary: false });
      assert.ok(h.controller._nativeLockPressedAt > pressedAtBeforeB,
        'B DOWN must restart the press time (set_LockFrm(-1))');
      h.time.frame(55);
      const stepped = [...h.session.snapshot().digits];
      assert.equal(stepped[0], (upDigits[0] + 9) % 10, 'B down-arrow tap must step down once at its Render (lock[6]=1)');
      assert.equal(h.controller._nativeLockDirection, 'down', 'B down tap must switch the repeat to down');
      assert.equal(h.controller._nativeLockIndex, 0);
      assert.equal(h.controller._lockHoldPointerId, 7, 'B press must not take ownership');
      for (let i = 0; i < 10; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, stepped, 'digits must not change for 1000 ms after B press (fresh delay)');
      h.ev('pointerup', 107, 208, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'B lift must not end the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      // 20 frames to 1705 ms since B: elapsed crosses 1000 ms at frame 19
      // after B, so frames 19/23/27/31 each repeat DOWN (four repeats).
      for (let i = 0; i < 20; i++) h.time.frame(55);
      const repeated = [...h.session.snapshot().digits];
      assert.notDeepEqual(repeated, stepped, 'repeat must resume after the fresh 1000 ms delay');
      assert.equal(repeated[0], (stepped[0] + 6) % 10, 'repeat must step DOWN (four down repeats since B)');
      assert.equal(h.controller._nativeLockDirection, 'down', 'still repeating down');
      h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
      const atALift = [...h.session.snapshot().digits];
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, atALift, 'nothing repeats once the owner lifts');
    } finally { h.close(); }
  });

  it('lock empty spot: A holds up arrow, B taps outside the zones (repeat stops, lock[6]=-1)', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._nativeLockDirection, 'up');
      const beforeB = [...h.session.snapshot().digits];
      // B taps (10,10), outside every lock zone: lock[6]=-1 (0x53434), repeat stops.
      h.ev('pointerdown', 10, 10, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      assert.equal(h.controller._nativeLockDirection, null, 'empty-spot tap must clear the repeat direction (lock[6]=-1)');
      assert.equal(h.controller._nativeLockIndex, null);
      assert.equal(h.controller._nativeLockReleased, false, 'B press must not release the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      h.ev('pointerup', 10, 10, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'B lift must not end the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, beforeB, 'repeat must stop after B empty-spot tap');
      h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
      const atALift = [...h.session.snapshot().digits];
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, atALift, 'nothing repeats once the owner lifts');
    } finally { h.close(); }
  });

  it('lock confirm: A holds up arrow, B LOCK_CONFIRM tap fires (popup 3), B lift leaves the hold owned', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._lockHoldPointerId, 7);
      // B taps LOCK_CONFIRM (106,243 33x14) while A holds.
      h.ev('pointerdown', 120, 250, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      h.time.frame(55);
      assert.equal(h.session.snapshot().popup, 3, 'B CONFIRM tap must fire the APK confirm result (failure popup) while A holds');
      // lock[6]=-1 (0x53814..0x53824): the confirm tap clears the repeat direction.
      assert.equal(h.controller._nativeLockDirection, null, 'B confirm tap must clear the repeat direction (lock[6]=-1)');
      assert.equal(h.controller._nativeLockIndex, null);
      assert.equal(h.controller._lockHoldPointerId, 7, 'B confirm press must not take ownership');
      // Repeat gate is frozen behind the popup (ROP1-B04), but B lift must not end the owning hold gate.
      h.ev('pointerup', 120, 250, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._lockHoldPointerId, 7, 'B lift must not end the arrow hold');
      assert.equal(h.session.snapshot().popup, 3);
    } finally { h.close(); }
  });

  it('lock ID6 digit: A holds up arrow, B digit-select tap stops the repeat (lock[6]=-1) and restarts the press time', async () => {
    const h = await mounted(6);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._nativeLockReleased, false);
      assert.equal(h.controller._lockHoldPointerId, 7);
      assert.equal(h.controller._nativeLockDirection, 'up');
      assert.equal(h.session.snapshot().selectedDigit, 0);
      const beforeB = [...h.session.snapshot().digits];
      const pressedAtBeforeB = h.controller._nativeLockPressedAt;
      // B taps digit column 1 (lockDigitRect(1) 116,178 12x21) while A holds.
      // MiniGame_checkTouchPoint 0x530d4 entries 4,5,6 -> 0x530f8 writes
      // lock[6]=-1 (0x5348c) for ID 6 too; Approved ROP1-B48 arms ID6 on the
      // same touch clock, so B DOWN restarts the 1000 ms delay.
      h.ev('pointerdown', 122, 189, { pointerId: 9, isPrimary: false });
      assert.ok(h.controller._nativeLockPressedAt > pressedAtBeforeB,
        'ID6 B DOWN must restart the press time (B48 arms ID6 on the touch clock)');
      h.time.frame(55);
      assert.equal(h.session.snapshot().selectedDigit, 1, 'ID6 B digit-select must fire while A holds arrow');
      assert.equal(h.controller._nativeLockReleased, false, 'ID6 B digit press must not release the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      assert.equal(h.controller._nativeLockDirection, null, 'ID6 B digit tap must clear the repeat direction (lock[6]=-1)');
      assert.equal(h.controller._nativeLockIndex, null, 'ID6 B digit tap must clear the held wheel (lock[6]=-1)');
      h.ev('pointerup', 122, 189, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'ID6 B lift must not end the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual([...h.session.snapshot().digits], beforeB, 'ID6 repeat must be stopped after B digit tap');
      h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
      const atALift = [...h.session.snapshot().digits];
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, atALift, 'ID6 nothing repeats once the owner lifts');
    } finally { h.close(); }
  });

  it('lock ID6 down arrow: A holds up, B taps down arrow (one step down), no repeat for 1000 ms after B, then repeats DOWN', async () => {
    const h = await mounted(6);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._nativeLockDirection, 'up');
      assert.equal(h.session.snapshot().selectedDigit, 0);
      const upDigits = [...h.session.snapshot().digits];
      const pressedAtBeforeB = h.controller._nativeLockPressedAt;
      // B taps the down arrow of wheel 0 (100,203 12x15) while A holds up.
      // lock[6]=1 (0x537a8) covers ID 6 too: one step down now, fresh 1000 ms
      // delay via the B48 clock, then repeat DOWN.
      h.ev('pointerdown', 107, 208, { pointerId: 9, isPrimary: false });
      assert.ok(h.controller._nativeLockPressedAt > pressedAtBeforeB,
        'ID6 B DOWN must restart the press time (B48 arms ID6 on the touch clock)');
      h.time.frame(55);
      const stepped = [...h.session.snapshot().digits];
      assert.equal(stepped[0], (upDigits[0] + 9) % 10, 'ID6 B down-arrow tap must step down once at its Render (lock[6]=1)');
      assert.equal(h.controller._nativeLockDirection, 'down', 'ID6 B down tap must switch the repeat to down');
      assert.equal(h.controller._nativeLockIndex, 0);
      assert.equal(h.controller._lockHoldPointerId, 7, 'ID6 B press must not take ownership');
      for (let i = 0; i < 10; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, stepped, 'ID6 digits must not change for 1000 ms after B press (fresh delay)');
      h.ev('pointerup', 107, 208, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'ID6 B lift must not end the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      for (let i = 0; i < 20; i++) h.time.frame(55);
      const repeated = [...h.session.snapshot().digits];
      assert.notDeepEqual(repeated, stepped, 'ID6 repeat must resume after the fresh 1000 ms delay');
      assert.equal(repeated[0], (stepped[0] + 6) % 10, 'ID6 repeat must step DOWN (four down repeats since B)');
      assert.equal(h.controller._nativeLockDirection, 'down', 'ID6 still repeating down');
      h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
      const atALift = [...h.session.snapshot().digits];
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, atALift, 'ID6 nothing repeats once the owner lifts');
    } finally { h.close(); }
  });

  it('lock ID6 empty spot: A holds up arrow, B taps outside the zones (repeat stops, lock[6]=-1)', async () => {
    const h = await mounted(6);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._nativeLockDirection, 'up');
      const beforeB = [...h.session.snapshot().digits];
      // B taps (10,10), outside every lock zone: lock[6]=-1 (0x53434) for IDs 4..6.
      h.ev('pointerdown', 10, 10, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      assert.equal(h.controller._nativeLockDirection, null, 'ID6 empty-spot tap must clear the repeat direction (lock[6]=-1)');
      assert.equal(h.controller._nativeLockIndex, null);
      assert.equal(h.controller._nativeLockReleased, false, 'ID6 B press must not release the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      h.ev('pointerup', 10, 10, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'ID6 B lift must not end the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, beforeB, 'ID6 repeat must stop after B empty-spot tap');
      h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
      const atALift = [...h.session.snapshot().digits];
      for (let i = 0; i < 20; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, atALift, 'ID6 nothing repeats once the owner lifts');
    } finally { h.close(); }
  });

  it('lock ID6 confirm: A holds up arrow, B LOCK_CONFIRM tap fires (popup 3), B lift leaves the hold owned', async () => {
    const h = await mounted(6);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      assert.equal(h.controller._lockHoldPointerId, 7);
      // B taps LOCK_CONFIRM (106,243 33x14) while A holds.
      h.ev('pointerdown', 120, 250, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      h.time.frame(55);
      assert.equal(h.session.snapshot().popup, 3, 'ID6 B CONFIRM tap must fire the APK confirm result (failure popup) while A holds');
      // lock[6]=-1 (0x53814..0x53824) covers ID 6 too: the confirm tap clears the repeat direction.
      assert.equal(h.controller._nativeLockDirection, null, 'ID6 B confirm tap must clear the repeat direction (lock[6]=-1)');
      assert.equal(h.controller._nativeLockIndex, null);
      assert.equal(h.controller._lockHoldPointerId, 7, 'ID6 B confirm press must not take ownership');
      h.ev('pointerup', 120, 250, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._lockHoldPointerId, 7, 'ID6 B lift must not end the arrow hold');
      assert.equal(h.session.snapshot().popup, 3);
    } finally { h.close(); }
  });
});

