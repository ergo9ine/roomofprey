/**
 * S13-02: an OK hold whose key-down is queued behind a kept direction tap
 * (Approved ROP1-B224, same frame) must count heat from the key-down.
 * Native: MiniGame_KeyPressed 0x54020..0x5408c stamps _lMouseCTime
 * (MC_knlCurrentTime() - heat[cursor]) in the key-down callback itself;
 * MiniGame_KeyProc 0x543ac..0x54424 computes heat as render time minus
 * that stamp (0x54d18 gates at >400ms, caps at 4000ms). The port now
 * records the key-down clock in the queued entry and starts the promoted
 * hold from it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';

const key = (value, code = value) => ({ key: value, code });
const enter = key('Enter');

function harness() {
  const session = new MiniGameSession({ id: 1 });
  session.dispatch({ type: 'confirm' });
  let time = 100105;
  const controller = createMiniGameController(session, {
    nativeDryerInput: true,
    autoStart: false,
    now: () => time,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
  });
  return {
    session,
    controller,
    frame(ms = 55) { time += ms; controller.step(); },
  };
}

function stageOf(heat) {
  if (heat >= 1500) return 2;
  if (heat >= 1000) return 1;
  if (heat >= 500) return 0;
  return -1;
}

test('S13-02: queued OK hold counts from the key-down like a direct OK', () => {
  const direct = harness();
  const queued = harness();
  try {
    direct.controller.routeKeyEvent(enter);
    queued.controller.routeKeyEvent(key('ArrowRight'));
    queued.controller.routeKeyUp(key('ArrowRight'));
    queued.controller.routeKeyEvent(enter);
    assert.equal(queued.controller._queuedNativeKeys.length, 1, 'OK waits behind the kept tap');

    let directStage0 = null;
    let queuedStage0 = null;
    for (let i = 0; i < 40; i += 1) {
      direct.frame(55);
      queued.frame(55);
      const dHeat = direct.session.heat[direct.session.selected];
      const qHeat = queued.session.heat[queued.session.selected];
      assert.equal(qHeat, dHeat, `frame ${i + 1}: queued heat ${qHeat} must equal direct heat ${dHeat}`);
      if (directStage0 === null && stageOf(dHeat) >= 0) directStage0 = i + 1;
      if (queuedStage0 === null && stageOf(qHeat) >= 0) queuedStage0 = i + 1;
    }
    assert.ok(directStage0 !== null, 'direct hold reaches stage 0');
    assert.equal(queuedStage0, directStage0, 'queued hold reaches stage 0 on the same frame as direct');
    // Stage boundaries count from the key-down (55ms frames, 500/1000/1500).
    // Key-down at frame 0: stage 0 first at 10 frames (550ms), stage 2 at 28 frames.
    assert.equal(directStage0, 10, 'direct stage 0 at key-down + 550ms');
  } finally {
    direct.controller.destroy();
    queued.controller.destroy();
  }
});
