import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';

const key = name => ({ key: name, code: name === '*' ? 'NumpadMultiply' : name });

function solvedDryer() {
  const session = new MiniGameSession({ id: 1 });
  let time = 100000;
  const paints = [], effects = [], exits = [];
  const controller = createMiniGameController(session, {
    nativeDryerInput: true, autoStart: false, now: () => time,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
    onPaint: snapshot => paints.push(snapshot),
    onEffects: events => effects.push(...events), onExit: result => exits.push(result),
  });
  const frame = () => { time += 55; controller.step(); };
  controller.routeKeyEvent(key('Enter')); frame(); controller.routeKeyUp(key('Enter'));
  for (const index of [0, 1, 2, 5]) {
    controller.press(index);
    for (let i = 0; i < 29; i++) frame();
    if (session.popup !== 2) controller.release({ keyRelease: true });
  }
  assert.equal(session.popup, 2);
  assert.deepEqual([0, 1, 2, 5].map(i => session.stages[i]), [2, 2, 2, 2]);
  assert.equal(controller._pendingNativeKey, null);
  return { session, controller, frame, paints, effects, exits };
}

// MiniGame_Render 0x54dbc/0x54ddc runs KeyProc before Process. The winning
// stages test (MiniGame_Process 0x53ce8..0x53d38) precedes the popup guard;
// 0x53ea4..0x53eb8 clears _iKeyCode on EVERY winning result frame.
for (const ignored of ['ArrowUp', 'ArrowRight', '*']) {
  test(`S13-02: solved Dry clears ${ignored} each Render, admitting OK before key-up`, () => {
    const h = solvedDryer();
    const effects = h.effects.length;
    for (let i = 0; i < 3; i++) {
      h.controller.routeKeyEvent(key(ignored));
      assert.equal(h.controller._pendingNativeKey.key, ignored);
      h.frame();
      assert.equal(h.controller._pendingNativeKey, null);
      assert.equal(h.session.popup, 2);
      assert.equal(h.controller.finished, false);
    }
    // SetPop 0x53880..0x53884 returns for an unchanged popup: no repeated cue.
    assert.equal(h.effects.length, effects);
    const paints = h.paints.length;
    h.controller.routeKeyEvent(key('Enter'));
    h.frame();
    assert.equal(h.controller.finished, true);
    assert.equal(h.paints.length, paints, 'KeyProc ACK exits before Process/paint');
    assert.equal(h.exits.length, 1);
    assert.equal(h.exits[0].successFlag, 105);
    h.controller.destroy();
  });
}
