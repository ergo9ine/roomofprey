/**
 * MiniGame_KeyReleased 0x53f20 stamps the selected dryer cell on an OK
 * release (GameFrame_IsOkKey 0x3c47c, store 0x53f94, delay 0x53fac/0x53fc4)
 * even after an earlier non-OK release cleared the latch at 0x53f5c.
 * Approved ROP1-B42 (S13-R5-03): a release with no hold does not stamp;
 * a hold abandoned by cancelPress still cools when OK itself is released.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';

const enter = { key: 'Enter', code: 'Enter' };
const right = { key: 'ArrowRight', code: 'ArrowRight' };

function harness() {
  let time = 1000;
  const callbacks = new Map();
  let next = 0;
  const session = new MiniGameSession({ id: 1 });
  const controller = createMiniGameController(session, {
    nativeDryerInput: true,
    now: () => time,
    scheduler: {
      requestFrame(fn) { callbacks.set(++next, fn); return next; },
      cancelFrame(token) { callbacks.delete(token); },
    },
  });
  return {
    session,
    controller,
    at(ms) { time = ms; },
    now() { return time; },
    frame() {
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const fn of due) fn();
    },
  };
}

function dismiss(h) {
  h.controller.routeKeyEvent(enter);
  h.frame();
  h.controller.routeKeyUp(enter);
  assert.equal(h.session.snapshot().popup, -1);
}

test('S13-R5-03 / ROP1-B97: non-OK release preserves the latched OK hold until OK itself releases and cools', () => {
  const h = harness();
  try {
    dismiss(h);
    assert.equal(h.session.snapshot().releasedAt[0], null, 'intro OK with no hold does not stamp');
    assert.equal(h.session.snapshot().decayDelay[0], 0);

    h.controller.routeKeyEvent(enter);
    for (let i = 1; i <= 12; i += 1) {
      h.at(1000 + i * 55);
      h.frame();
    }
    const heated = h.session.snapshot();
    assert.equal(heated.holding?.index, 0);
    assert.ok(heated.heat[0] > 400, `heat should pass the 400ms gate, got ${heated.heat[0]}`);

    // Approved ROP1-B97 (S13-02): APK MiniGame_KeyReleased 0x53f5c clears the
    // latch on any key-up; the port ignores a different key's release while OK
    // stays latched, keeping the hold alive without stamping grace early.
    h.controller.routeKeyEvent(right);
    assert.equal(h.controller.routeKeyUp(right), true);
    const preserved = h.session.snapshot();
    assert.deepEqual(preserved.holding, heated.holding);
    assert.equal(preserved.releasedAt[0], null, 'the non-OK release neither abandons nor stamps grace');
    assert.equal(preserved.heat[0], heated.heat[0]);

    h.controller.routeKeyUp(enter);
    const stamped = h.session.snapshot();
    assert.equal(stamped.holding, null);
    assert.equal(stamped.releasedAt[0], h.controller.nowMs);
    assert.equal(stamped.decayDelay[0], 3000);
    assert.equal(stamped.heat[0], heated.heat[0]);

    h.at(h.now() + 3000);
    h.frame();
    assert.equal(h.session.snapshot().heat[0], heated.heat[0], 'the grace boundary does not cool');
    assert.equal(h.session.snapshot().decayDelay[0], 0);
    h.at(h.now() + heated.heat[0] + 80);
    h.frame();
    assert.equal(h.session.snapshot().heat[0], 0);
    assert.equal(h.session.snapshot().releasedAt[0], null);
  } finally {
    h.controller.destroy();
  }
});

test('S13-R5-03: ordinary pause abandons the hold and the resumed OK release cools it', () => {
  const h = harness();
  try {
    dismiss(h);
    h.controller.routeKeyEvent(enter);
    for (let i = 1; i <= 12; i += 1) {
      h.at(1000 + i * 55);
      h.frame();
    }
    const heat = h.session.snapshot().heat[0];
    assert.ok(heat > 400);
    h.controller.pause();
    assert.equal(h.session.snapshot().holding, null);
    assert.equal(h.session.snapshot().releasedAt[0], null);
    h.controller.resume();
    h.controller.routeKeyUp(enter);
    const stamped = h.session.snapshot();
    assert.equal(stamped.releasedAt[0], h.controller.nowMs);
    assert.equal(stamped.decayDelay[0], 3000);
    assert.equal(stamped.heat[0], heat);
  } finally {
    h.controller.destroy();
  }
});
