/** S24-01 (Approved ROP1-B326): steam/lock holds end only on the lifting
 * finger. APK: MainFrame_setTouchReleaseTime 0x4e0c8 carries no pointer
 * (onHandleEvent 0x569a0 forwards (x,y) only), so any UP sent
 * MiniGame_KeyReleased(-5) / _tPointReleaseTime and ended the hold.
 * Approved correction: a hold ends only when the pointer that started it
 * lifts; another pointer's lift leaves it alone. While a hold is owned by
 * a pointer still down, another pointer's press acts on the repeat as in
 * the APK (IDs 4/5: fresh 1000 ms delay + lock[6] switch/stop); only B's
 * lift is ignored. The owner is decided at press admission (queueNativeLockPoint)
 * and the owner's UP always closes the gate even before its point is
 * consumed; a keyboard-started hold has no pointer and ignores finger
 * lifts. Whole-gesture cancel/flush still ends it. Only an actual arrow
 * hold (direction installed) or an unconsumed point owns the repeat gate;
 * a resting non-arrow finger (popup ACK / bezel / digit select) owns
 * nothing. One pointer-id normalisation: missing/nullish is 1 across
 * press, lift and the gesture gate, so an event without pointerId still
 * ends its own hold.
 *
 * Native: onHandleEvent 0x56964 (0x569a0..0x569a8) forwards only (x,y) to
 * MainFrame_PointRelease 0x4d9a8 -> MainFrame_setTouchReleaseTime 0x4e0c8;
 * _iCurMiniIdx==1 -> 0x4e120 bl MiniGame_checkTouchPoint (0x53040),
 * 0x4e124 mvn r0,#4, 0x4e12c b MiniGame_KeyReleased (0x53f20); idx 4/5
 * (0x4e0fc..0x4e104) -> 0x4e10c MC_knlCurrentTime, 0x4e118 strd
 * _tPointReleaseTime, stopping MiniGame_Render 0x54f8c..0x54ffc ->
 * MiniGame_Lock_ReleaseTouch 0x52b38; lock MiniGame_checkTouchPoint
 * 0x537f4..0x53814 writes lock[6]=-1 for non-arrow touches.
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
    wait(ms) { time += ms; },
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
    button(pred) {
      return env.support.walk(parent, e => e.tagName === 'BUTTON' && pred(e));
    },
    close() { handle.destroy(); env.restore(); },
  };
}

describe('S24-01 multi-touch holds (Approved ROP1-B326)', () => {
  it('lock (a): two quick taps on an arrow with distinct pointer ids — nothing repeats with no finger down', async () => {
    for (const id of [4, 5, 6]) {
      const h = await mounted(id);
      try {
        assert.equal(h.session.snapshot().popup, 0);
        h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
        h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
        h.time.frame(55);
        assert.equal(h.session.snapshot().popup, -1, `ID${id} popup dismissed`);
        const arrowBtn = h.button(b => (b.getAttribute?.('aria-label') || '').includes('올림') || (b.getAttribute?.('aria-label') || '').includes('증가'))[0] ?? h.canvas;
        h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true }, arrowBtn);
        h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true }, arrowBtn);
        h.time.frame(55);
        h.ev('pointerdown', 107, 171, { pointerId: 8, isPrimary: true }, arrowBtn);
        h.ev('pointerup', 107, 171, { pointerId: 8, isPrimary: true }, arrowBtn);
        h.time.frame(55);
        const afterTaps = [...h.session.snapshot().digits];
        assert.deepEqual(afterTaps, [2, 0, 0], `ID${id}: two taps each dispatched once`);
        assert.equal(h.controller._nativeLockReleased, true);
        assert.equal(h.controller._lockHoldPointerId, null);
        for (let i = 0; i < 40; i++) h.time.frame(55);
        assert.deepEqual(h.session.snapshot().digits, afterTaps, `ID${id}: no repeat with no finger down`);
      } finally { h.close(); }
    }
  });

  it('lock (b): A holds, B taps outside the arrows — repeat stops (lock[6]=-1), A lift ends it', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      for (let i = 0; i < 25; i++) h.time.frame(55);
      const beforeB = [...h.session.snapshot().digits];
      // (10,10) is outside every lock zone: lock[6]=-1 (0x53434). The DOWN
      // restarts the 1000 ms delay (set_LockFrm(-1)) and the Render stops
      // the repeat; B's lift is ignored.
      h.ev('pointerdown', 10, 10, { pointerId: 9, isPrimary: false });
      h.time.frame(55);
      assert.equal(h.controller._nativeLockDirection, null, 'outside tap must clear the repeat direction');
      h.ev('pointerup', 10, 10, { pointerId: 9, isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'B lift must not end the arrow hold');
      assert.equal(h.controller._lockHoldPointerId, 7);
      for (let i = 0; i < 20; i++) h.time.frame(55);
      const afterB = [...h.session.snapshot().digits];
      assert.deepEqual(afterB, beforeB, 'repeat must be stopped after B outside tap');
      h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
      const atALift = [...h.session.snapshot().digits];
      for (let i = 0; i < 30; i++) h.time.frame(55);
      assert.deepEqual(h.session.snapshot().digits, atALift, 'nothing repeats once A has lifted');
    } finally { h.close(); }
  });

  it('lock (c): A holds up, B taps down arrow and lifts before/after Render — repeat switches to DOWN after a fresh delay', async () => {
    for (const beforeRender of [true, false]) {
      const h = await mounted(4);
      try {
        h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
        h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
        h.time.frame(55);
        h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
        for (let i = 0; i < 25; i++) h.time.frame(55);
        const beforeB = [...h.session.snapshot().digits];
        // B taps the down arrow (107,208): lock[6]=1 (0x537a8) + one step
        // down. The DOWN restarts the 1000 ms delay (set_LockFrm(-1)), so
        // the repeat continues only after 1000 ms, repeating DOWN. B's lift
        // is ignored either way.
        h.ev('pointerdown', 107, 208, { pointerId: 9, isPrimary: false });
        if (beforeRender) h.ev('pointerup', 107, 208, { pointerId: 9, isPrimary: false });
        h.time.frame(55);
        if (!beforeRender) h.ev('pointerup', 107, 208, { pointerId: 9, isPrimary: false });
        assert.equal(h.controller._nativeLockDirection, 'down', `repeat switches to down (liftBeforeRender=${beforeRender})`);
        assert.equal(h.controller._nativeLockReleased, false, `B lift must not end the arrow hold (liftBeforeRender=${beforeRender})`);
        assert.equal(h.controller._lockHoldPointerId, 7);
        const stepped = [...h.session.snapshot().digits];
        assert.equal(stepped[0], (beforeB[0] + 9) % 10, `one step down at B Render (liftBeforeRender=${beforeRender})`);
        for (let i = 0; i < 10; i++) h.time.frame(55);
        assert.deepEqual(h.session.snapshot().digits, stepped, `no repeat for 1000 ms after B press (liftBeforeRender=${beforeRender})`);
        for (let i = 0; i < 20; i++) h.time.frame(55);
        const afterB = [...h.session.snapshot().digits];
        assert.equal(afterB[0], (stepped[0] + 6) % 10, `repeat resumes DOWN after fresh delay (liftBeforeRender=${beforeRender})`);
        h.ev('pointerup', 107, 171, { pointerId: 7, isPrimary: true });
        const atALift = [...h.session.snapshot().digits];
        for (let i = 0; i < 30; i++) h.time.frame(55);
        assert.deepEqual(h.session.snapshot().digits, atALift, `nothing repeats once all fingers are up (liftBeforeRender=${beforeRender})`);
      } finally { h.close(); }
    }
  });

  it('steam: second finger lift keeps the hold, first finger lift ends it', async () => {
    const h = await mounted(1);
    try {
      h.ev('pointerdown', 120, 200, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 120, 200, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      assert.equal(h.session.snapshot().popup, -1);
      h.ev('pointerdown', 90, 150, { pointerId: 7, isPrimary: true });
      const holdingA = h.session.snapshot().holding;
      assert.ok(holdingA !== null && holdingA.index === 0, 'Finger A holds cell 0');
      h.ev('pointerdown', 5, 5, { pointerId: 9, isPrimary: false });
      h.ev('pointerup', 5, 5, { pointerId: 9, isPrimary: false });
      assert.ok(h.session.snapshot().holding !== null, 'the second finger lift must not end the steam hold');
      h.ev('pointerup', 90, 150, { pointerId: 7, isPrimary: true });
      assert.equal(h.session.snapshot().holding, null, 'the holding finger lift ends the steam hold');
    } finally { h.close(); }
  });

  it('steam: an event without pointerId still ends its own hold', async () => {
    const h = await mounted(1);
    try {
      h.ev('pointerdown', 120, 200, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 120, 200, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      assert.equal(h.session.snapshot().popup, -1);
      h.ev('pointerdown', 90, 150, { isPrimary: true });
      const holding = h.session.snapshot().holding;
      assert.ok(holding !== null && holding.index === 0, 'missing-pointerId press starts the hold');
      assert.equal(h.controller._dryerHoldPointerId, 1, 'missing pointerId normalises to 1');
      h.ev('pointerup', 90, 150, { isPrimary: true });
      assert.equal(h.session.snapshot().holding, null, 'missing-pointerId lift ends its own hold');
    } finally { h.close(); }
  });

  it('lock: a secondary event without pointerId does not end the arrow hold', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 107, 171, { pointerId: 7, isPrimary: true });
      h.time.frame(55);
      assert.equal(h.controller._nativeLockReleased, false);
      assert.equal(h.controller._lockHoldPointerId, 7);
      h.ev('pointerdown', 10, 10, { isPrimary: false });
      h.ev('pointerup', 10, 10, { isPrimary: false });
      assert.equal(h.controller._nativeLockReleased, false, 'a lift without pointerId (id 1) must not kill Finger 7');
      assert.equal(h.controller._lockHoldPointerId, 7);
    } finally { h.close(); }
  });

  it('lock: a resting popup-ACK finger owns nothing; the next finger arrow tap lands', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 7, isPrimary: true });
      h.time.frame(55);
      assert.equal(h.session.snapshot().popup, -1, 'popup acknowledged by Finger 7');
      assert.equal(h.controller._nativeLockReleased, true, 'a popup ACK is not an arrow hold');
      assert.equal(h.controller._lockHoldPointerId, null);
      assert.equal(h.controller._nativeLockDirection, null);
      h.ev('pointerdown', 107, 171, { pointerId: 8, isPrimary: false });
      h.time.frame(55);
      h.ev('pointerup', 107, 171, { pointerId: 8, isPrimary: false });
      assert.deepEqual([...h.session.snapshot().digits], [1, 0, 0], 'Finger 8 arrow tap is accepted while Finger 7 rests');
    } finally { h.close(); }
  });

  it('lock: a resting digit-select finger owns nothing; the next finger arrow tap lands', async () => {
    const h = await mounted(4);
    try {
      h.ev('pointerdown', 10, 10, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 10, 10, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 122, 189, { pointerId: 7, isPrimary: true });
      h.time.frame(55);
      assert.equal(h.session.snapshot().selectedDigit, 1);
      assert.equal(h.controller._nativeLockReleased, true, 'a digit select is not an arrow hold');
      assert.equal(h.controller._lockHoldPointerId, null);
      assert.equal(h.controller._nativeLockDirection, null);
      h.ev('pointerdown', 122, 171, { pointerId: 8, isPrimary: false });
      h.time.frame(55);
      h.ev('pointerup', 122, 171, { pointerId: 8, isPrimary: false });
      assert.deepEqual([...h.session.snapshot().digits], [0, 1, 0], 'Finger 8 wheel-1 arrow tap is accepted while Finger 7 rests');
    } finally { h.close(); }
  });

  it('steam: a whole-gesture cancel still ends the hold', async () => {
    const h = await mounted(1);
    try {
      h.ev('pointerdown', 120, 200, { pointerId: 1, isPrimary: true });
      h.ev('pointerup', 120, 200, { pointerId: 1, isPrimary: true });
      h.time.frame(55);
      h.ev('pointerdown', 90, 150, { pointerId: 7, isPrimary: true });
      assert.ok(h.session.snapshot().holding !== null);
      h.controller.pointerCancel();
      assert.equal(h.session.snapshot().holding, null, 'cancelActiveTouches must still release the steam hold');
    } finally { h.close(); }
  });
});
