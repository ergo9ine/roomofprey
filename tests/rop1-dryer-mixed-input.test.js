import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';

const enter = { key: 'Enter', code: 'Enter', repeat: false };
function fixture(nativeDryerInput = true) {
  const session = new MiniGameSession({ id: 1 });
  session.dispatch({ type: 'confirm' });
  let time = 100050, serial = 0;
  const paints = [];
  const ctl = createMiniGameController(session, { nativeDryerInput, autoStart: false,
    now: () => time, scheduler: { requestFrame: () => ++serial, cancelFrame() {} },
    onPaint: (snapshot, options) => paints.push({ snapshot, options }) });
  return { session, ctl, paints,
    at(t) { time = t; },
    frame(t) { time = t; ctl.step(); },
  };
}

test('Approved ROP1-B43 (S13-V01): native dryer key-held cell0 -> pointer cell5 releases old cell and heats cell5 independently', () => {
  const h = fixture(); h.at(100125); h.ctl.routeKeyEvent(enter);
  h.frame(100625);
  assert.deepEqual(h.session.heat, [500, 0, 0, 0, 0, 0]);
  assert.deepEqual(h.session.holding, { index: 0, startMs: 75 });
  const painted = h.paints.length;
  h.at(100650); h.ctl.press(5);
  assert.equal(h.session.selected, 5);
  // Approved ROP1-B43 (S13-V01): pointer press on new cell releases cell 0 and starts cell 5 at current time (600)
  assert.deepEqual(h.session.holding, { index: 5, startMs: 600 });
  assert.deepEqual(h.session.heat, [500, 0, 0, 0, 0, 0]);
  assert.equal(h.session.releasedAt[0], 600);
  assert.equal(h.session.decayDelay[0], 3000);
  assert.equal(h.paints.length, painted, 'input callback does not paint or service heat');
  h.frame(100700);
  // Approved ROP1-B43 (S13-V01): elapsed on cell 5 is 50ms (< 400ms hold gate), so heat remains 0
  assert.deepEqual(h.session.heat, [500, 0, 0, 0, 0, 0]);
  assert.deepEqual(h.session.stages, [0, -1, -1, -1, -1, -1]);
  h.at(100725); h.ctl.release();
  assert.equal(h.session.holding, null);
  assert.equal(h.session.releasedAt[5], 675);
  assert.equal(h.session.decayDelay[5], 3000);
  assert.equal(h.session.releasedAt[0], 600);
  h.frame(100775);
  h.at(100800); h.ctl.routeKeyUp(enter);
  // Approved ROP1-B42 (S13-R5-03): later OK release without active hold does not re-stamp
  assert.equal(h.session.releasedAt[5], 675, 'later OK release without active hold does not re-stamp');
  assert.deepEqual(h.session.heat, [500, 0, 0, 0, 0, 0]);
});

test('Approved ROP1-B42 (S13-R5-03): OK release without active hold does not stamp releasedAt or decayDelay', () => {
  // Native MiniGame_KeyReleased 0x53f20 unconditionally stamped the selected cell.
  // Approved ROP1-B42 only stamps releasedAt and decayDelay if holding was active.
  const h = fixture();
  h.at(100100);
  h.ctl.routeKeyUp(enter);
  assert.equal(h.session.releasedAt[0], null);
  assert.equal(h.session.decayDelay[0], 0);
});

test('native dryer repeated pointer press on the same cell neither resets nor backdates its hold', () => {
  const h = fixture(); h.at(100125); h.ctl.press(2);
  h.frame(100625);
  h.at(100650); h.ctl.press(2);
  assert.deepEqual(h.session.holding, { index: 2, startMs: 75 });
  h.frame(100700);
  assert.equal(h.session.heat[2], 575);
});

test('native dryer pointer hold -> OK key retains the pointer start time and release selection', () => {
  const h = fixture(); h.at(100125); h.ctl.press(4);
  h.frame(100625);
  h.at(100650); h.ctl.routeKeyEvent(enter);
  assert.deepEqual(h.session.holding, { index: 4, startMs: 75 });
  h.frame(100700);
  assert.equal(h.session.heat[4], 575);
  h.at(100725); h.ctl.routeKeyUp(enter);
  assert.equal(h.session.holding, null);
  assert.equal(h.session.releasedAt[4], 675);
  h.at(100750); h.ctl.release();
  assert.equal(h.session.releasedAt[4], 675, 'trailing pointer release has no remaining captured hold');
});

for (const index of [-1, 6, 1.5, NaN]) test(`native dryer invalid held selection ${index} leaves the owner unchanged`, () => {
  const h = fixture(); h.at(100125); h.ctl.press(1);
  const held = h.session.snapshot();
  h.at(100650);
  assert.throws(() => h.ctl.press(index));
  assert.deepEqual(h.session.snapshot(), held);
});

test('native dryer completed timeout cannot admit a held-selection press', () => {
  const h = fixture(); h.at(100125); h.ctl.press(1);
  h.session.dispatch({ type: 'timeout' });
  const stopped = h.session.snapshot();
  assert.throws(() => h.ctl.press(5), /session complete/);
  assert.deepEqual(h.session.snapshot(), stopped);
});

test('legacy dryer controller still ignores a second press while holding', () => {
  const h = fixture(false); h.frame(100050);
  h.ctl.press(0); h.frame(100250);
  const held = h.session.snapshot();
  h.ctl.press(5);
  assert.deepEqual(h.session.snapshot(), held);
});

test('legacy direct press without native preserveHold retains its existing reheat semantics', () => {
  const h = fixture();
  h.session.dispatch({ type: 'press', index: 0, atMs: 75 });
  h.session.tick(575);
  h.session.dispatch({ type: 'press', index: 5, atMs: 600 });
  assert.deepEqual(h.session.holding, { index: 5, startMs: 600 });
  h.session.tick(650);
  assert.deepEqual(h.session.heat, [500, 0, 0, 0, 0, 0]);
});
