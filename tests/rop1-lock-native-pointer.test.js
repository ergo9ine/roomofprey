/**
 * Literal observations from actual original ARM direct component histories:
 * lock4-pointer-master-727782b/lock-touch/native.json (10 captures)
 *   c102f6eff3ec76aadf5e0e3d3dbaf135921efeb68360129146fc75dc5604bc18
 * lock456-hold-master-26dc1dd-20261003-v1/{case}/native.json:
 *   id4-hold-selected: 4be7e069857fbac9ecd99e079634b23a8a91ea495897bf30f8af4ce330494019
 *   id5-latch-downhold: 76715deaf53b8a9f4171abdf132be595c8eab4003c2f2e3ee3823f38b0369465
 *   id6-no-repeat: b0d5d9bbd145e8eee285b4a0aebdf7d38cd83e93a8969a4da4090c88f2cb4f86
 * This regression replays literal state/paint ordering, not native execution,
 * physical browser/Android input, fresh-story entry or pixel equivalence.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { groupChildren, loadManifest } from '../src/resources/assets.js';
import { createRasterMiniEnvironment } from '../tools/rop-audit/rop1-ui-cpu-audit.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url))));
const key = digit => ({ key: String(digit), code: `Digit${digit}`, repeat: false });
function clock() {
  let time = 100050, next = 0;
  const pending = new Map();
  return { now: () => time, wait(ms) { time += ms; },
    scheduler: { requestFrame(fn) { pending.set(++next, fn); return next; }, cancelFrame(id) { pending.delete(id); } },
    frame(dt = 55) { time += dt; const due = [...pending.values()]; pending.clear(); for (const fn of due) fn(time); },
  };
}
function pressKey(h, digit, ms = 55) {
  h.controller.routeKeyEvent(key(digit)); h.time.frame(ms); h.controller.routeKeyUp(key(digit));
}
function state(h, popup, selected, digits) {
  const s = h.session.snapshot(); assert.equal(s.popup, popup); assert.equal(s.selectedDigit, selected); assert.deepEqual(s.digits, digits);
}
async function mounted(id = 4, nativeKeyRender = true) {
  const env = createRasterMiniEnvironment(ROOT), time = clock(), session = new MiniGameSession({ id });
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, { session, nativeKeyRender,
    assets: { groupChildren(name) { return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format })); } },
    now: time.now, scheduler: time.scheduler });
  const canvas = env.support.walk(parent, e => e.tagName === 'CANVAS')[0];
  assert.ok(canvas); await env.raster.settle(); time.frame(0);
  return { env, parent, time, session, controller: handle.controller, canvas,
    point(type, x, y, target = canvas) { target.dispatchEvent({ type, pointerId: 7, bubbles: true,
      clientX: x, clientY: y, preventDefault() {}, stopPropagation() {} }); },
    tap(x, y, target = canvas) { this.point('pointerdown', x, y, target); this.point('pointerup', x, y, target); },
    button(label) { const b = env.support.walk(parent, e => e.tagName === 'BUTTON' && e.getAttribute?.('aria-label') === label)[0]; assert.ok(b); return b; },
    picture() { return canvas.toBuffer('image/png'); }, close() { handle.destroy(); env.restore(); } };
}

describe('mounted native lock touch and hold histories', () => {
  it('ID4 popup, arrow, digit and outside-first coordinates wait for Render', async () => {
    const h = await mounted();
    try {
      const intro = h.picture(); h.tap(10, 10); state(h, 0, 0, [0, 0, 0]); assert.deepEqual(h.picture(), intro);
      h.time.frame(); state(h, -1, 0, [0, 0, 0]);
      const active = h.picture(); h.tap(107, 171); state(h, -1, 0, [0, 0, 0]); assert.deepEqual(h.picture(), active);
      h.time.frame(); state(h, -1, 0, [1, 0, 0]);
      h.tap(137, 189); state(h, -1, 0, [1, 0, 0]); h.time.frame(); state(h, -1, 2, [1, 0, 0]);
      h.tap(10, 10); h.tap(122, 189); h.time.frame(); state(h, -1, 2, [1, 0, 0]);
      h.time.frame(); state(h, -1, 2, [1, 0, 0]);
    } finally { h.close(); }
  });

  it('ID4 raw callback clock repeats after drawing on the wheel whose arrow is held (ROP1-B158)', async () => {
    const h = await mounted();
    try {
      pressKey(h, 5); h.time.wait(17); h.point('pointerdown', 107, 171); state(h, -1, 0, [0, 0, 0]);
      h.time.frame(38); state(h, -1, 0, [1, 0, 0]);
      h.time.wait(962); h.time.frame(0); state(h, -1, 0, [1, 0, 0]); const one = h.picture();
      h.time.frame(1); state(h, -1, 0, [2, 0, 0]); assert.deepEqual(h.picture(), one, 'repeat state is newer than the completed picture');
      h.time.frame(1); state(h, -1, 0, [2, 0, 0]); assert.notDeepEqual(h.picture(), one);
      h.time.frame(1); h.time.frame(1); pressKey(h, 6, 1); state(h, -1, 1, [3, 0, 0]);
      const beforeRelease = h.picture(); h.point('pointerup', 107, 171); state(h, -1, 1, [3, 0, 0]); assert.deepEqual(h.picture(), beforeRelease);
      h.time.frame(1); state(h, -1, 1, [3, 0, 0]); assert.notDeepEqual(h.picture(), beforeRelease);
    } finally { h.close(); }
  });

  it('Approved ROP1-B131 (S14-02): Pack1 lock pointer truncates inside strict digit edge', async () => {
    const h = await mounted();
    try {
      h.tap(10, 10); h.time.frame();
      h.session.dispatch({ type: 'selectDigit', index: 1 });
      assert.equal(h.session.snapshot().selectedDigit, 1);
      // Approved ROP1-B131 (S14-02): digit 0 strict right edge is x < 100+12=112; 111.5 truncates to 111
      h.tap(111.5, 180.5); h.time.frame();
      assert.equal(h.session.snapshot().selectedDigit, 0,
        'truncating x=111.5 to the strict digit edge 111 must select digit 0');
    } finally { h.close(); }
  });

  it('Pack1 lock pointer clamps both frame bounds before queueing', async () => {
    const h = await mounted();
    try {
      const points = [];
      const queue = h.controller.queueNativeLockPoint.bind(h.controller);
      h.controller.queueNativeLockPoint = point => {
        points.push({ ...point });
        return queue(point);
      };
      h.point('pointerdown', 240.5, 400.5);
      h.point('pointerdown', -0.5, -0.5);
      assert.deepEqual(points, [{ x: 239, y: 399 }, { x: 0, y: 0 }]);
    } finally { h.close(); }
  });

  it('Approved ROP1-B130 (S14-01): ID5 preserves popup acknowledgement with latched key, release-before-Render point and down-hold timing', async () => {
    const h = await mounted(5);
    try {
      // Approved ROP1-B130 (S14-01): latched key never swallows popup touch acknowledgement
      h.controller.routeKeyEvent(key(6)); h.tap(10, 10); state(h, 0, 0, [0, 0, 0]);
      h.time.frame(); state(h, -1, 0, [0, 0, 0]); h.controller.routeKeyUp(key(6));
      h.tap(107, 208); state(h, -1, 0, [0, 0, 0]); h.time.frame(); state(h, -1, 0, [9, 0, 0]);
      h.time.wait(17); h.point('pointerdown', 107, 208); state(h, -1, 0, [9, 0, 0]);
      h.time.frame(38); state(h, -1, 0, [8, 0, 0]); h.time.wait(962); h.time.frame(0); state(h, -1, 0, [8, 0, 0]);
      const eight = h.picture(); h.time.frame(1); state(h, -1, 0, [7, 0, 0]); assert.deepEqual(h.picture(), eight);
      h.time.frame(1); state(h, -1, 0, [7, 0, 0]); assert.notDeepEqual(h.picture(), eight);
      h.point('pointerup', 107, 208); h.time.frame(1); state(h, -1, 0, [7, 0, 0]);
    } finally { h.close(); }
  });

  it('Approved ROP1-B48 (S14-08): ID6 repeats held arrow beyond 1000ms', async () => {
    const h = await mounted(6);
    try {
      pressKey(h, 5); h.time.wait(17); h.point('pointerdown', 107, 171); state(h, -1, 0, [0, 0, 0]);
      h.time.frame(38); state(h, -1, 0, [1, 0, 0]); const one = h.picture();
      h.time.wait(962); h.time.frame(0); state(h, -1, 0, [1, 0, 0]);
      h.time.frame(1); state(h, -1, 0, [2, 0, 0]); assert.deepEqual(h.picture(), one);
      h.time.frame(1); state(h, -1, 0, [2, 0, 0]); assert.notDeepEqual(h.picture(), one);
      h.point('pointerup', 107, 171); h.tap(107, 208); state(h, -1, 0, [2, 0, 0]);
      h.time.frame(); state(h, -1, 0, [1, 0, 0]); h.time.frame(); state(h, -1, 0, [1, 0, 0]);
    } finally { h.close(); }
  });

  it('native on-picture button pointers use raw coordinates, without a trailing click step', async () => {
    const h = await mounted();
    try {
      pressKey(h, 5); const up = h.button('자릿수 1 올리기');
      h.tap(107, 171, up); state(h, -1, 0, [0, 0, 0]); h.time.frame(); state(h, -1, 0, [1, 0, 0]);
      up.dispatchEvent({ type: 'click', detail: 1, preventDefault() {} }); state(h, -1, 0, [1, 0, 0]);
      const third = h.button('자릿수 3'); h.tap(137, 189, third); state(h, -1, 0, [1, 0, 0]);
      h.time.frame(); state(h, -1, 2, [1, 0, 0]);
      const confirm = h.button('확인'); h.tap(121, 249, confirm); state(h, -1, 2, [1, 0, 0]);
      h.time.frame(); state(h, 3, 2, [1, 0, 0]);
    } finally { h.close(); }
  });

  it('native cell long holds suppress one trailing physical click while preserving semantic activation', async t => {
    for (const id of [4, 6]) {
      const h = await mounted(id);
      try {
        t.mock.method(globalThis.performance, 'now', h.time.now);
        pressKey(h, 5); const up = h.button('자릿수 1 올리기');
        h.point('pointerdown', 107, 171, up); h.time.frame();
        h.time.wait(1001); h.time.frame(0);
        // Approved ROP1-B48 (S14-08): both ID4 and ID6 repeat held arrow beyond 1000ms
        const value = 2; state(h, -1, 0, [value, 0, 0]);
        h.point('pointerup', 107, 171, up);
        up.dispatchEvent({ type: 'click', detail: 1, preventDefault() {} });
        state(h, -1, 0, [value, 0, 0]);
        up.dispatchEvent({ type: 'click', detail: 0, preventDefault() {} });
        state(h, -1, 0, [value + 1, 0, 0]);
        // S14-V01: pointer-generated clicks (detail > 0) never activate native point cells
        up.dispatchEvent({ type: 'click', detail: 1, preventDefault() {} });
        state(h, -1, 0, [value + 1, 0, 0]);
        up.dispatchEvent({ type: 'click', detail: 0, preventDefault() {} });
        state(h, -1, 0, [value + 2, 0, 0]);
      } finally { t.mock.restoreAll(); h.close(); }
    }
  });

  it('legacy frame taps and coordinate-free semantic clicks keep the immediate contract', async () => {
    for (const native of [false, true]) {
      const h = await mounted(4, native);
      try {
        h.controller.confirm();
        if (!native) h.tap(107, 171);
        else h.button('자릿수 1 올리기').dispatchEvent({ type: 'click', preventDefault() {} });
        state(h, -1, 0, [1, 0, 0]);
      } finally { h.close(); }
    }
  });

  it('leaves fractional coordinates unchanged when the Pack1 native route is disabled', async () => {
    const h = await mounted(4, false);
    try {
      h.controller.confirm();
      h.session.dispatch({ type: 'selectDigit', index: 1 });
      h.point('pointerdown', 113.5, 180.5);
      assert.equal(h.session.snapshot().selectedDigit, 1,
        'legacy mounts must retain their existing fractional hit behavior');
    } finally { h.close(); }
  });
});

describe('native lock queue lifecycle and reviewed repeat-counter boundaries', () => {
  function harness(id = 4, nativeKeyRender = true) {
    const time = clock(), session = new MiniGameSession({ id }), points = [], paints = [], exits = [];
    let controller;
    controller = createMiniGameController(session, { nativeKeyRender, now: time.now, scheduler: time.scheduler,
      onNativeLockPoint(p) { points.push(p); return { kind: 'up' }; },
      onPaint(s, { advance }) { paints.push(s); if (advance) controller.repeatNativeLockAfterPaint(); },
      onExit(result, receipt) { exits.push({ result, receipt }); } });
    time.frame(0); return { time, session, controller, points, paints, exits };
  }
  it('copies raw points, rejects occupied positive slots and never clears them on release', () => {
    const h = harness();
    try {
      pressKey(h, 5); const p = { x: 10, y: 10 };
      assert.equal(h.controller.queueNativeLockPoint(p), true); p.x = 107;
      assert.equal(h.controller.queueNativeLockPoint(p), false); h.controller.releaseNativeLockPoint();
      // S24-01: the queued point carries its admitting pointer id. One
      // normalisation for press, lift and the gesture gate: a missing
      // pointerId is 1, so an event without pointerId still ends its own hold.
      h.time.frame(); assert.deepEqual(h.points, [{ x: 10, y: 10, pointerId: 1 }]);
      // Approved ROP1-B20 (S06-07): queueNativeLockPoint keeps pending X>=0.
      h.controller.queueNativeLockPoint({ x: 0, y: 10 }); assert.equal(h.controller.queueNativeLockPoint(p), false);
      h.time.frame(); assert.deepEqual(h.points.at(-1), { x: 0, y: 10, pointerId: 1 });
    } finally { h.controller.destroy(); }
    for (const [id, native] of [[4, false], [2, true], [3, true]]) {
      const other = harness(id, native);
      try { assert.equal(other.controller.queueNativeLockPoint({ x: 107, y: 171 }), false); }
      finally { other.controller.destroy(); }
    }
  });

  it('pause, destroy and ACK retire pending points and repeat state', () => {
    const h = harness();
    try {
      pressKey(h, 5); h.controller.queueNativeLockPoint({ x: 107, y: 171 });
      h.controller.pause(); h.time.frame(5000); h.controller.resume(); h.time.frame(); state(h, -1, 0, [0, 0, 0]);
      h.controller.queueNativeLockPoint({ x: 107, y: 171 }); h.time.frame(); state(h, -1, 0, [1, 0, 0]);
      h.controller.confirm(); assert.equal(h.session.snapshot().popup, 3); const paints = h.paints.length;
      h.controller.queueNativeLockPoint({ x: 10, y: 10 }); h.time.frame(); assert.equal(h.exits.length, 1);
      assert.equal(h.exits[0].receipt.boundary, 'scheduled-render'); assert.equal(h.paints.length, paints);
      assert.equal(h.controller._pendingNativeLockPoint, null); assert.equal(h.controller._nativeLockPressedAt, null);
      h.time.frame(); assert.equal(h.exits.length, 1);
    } finally { h.controller.destroy(); }
    const other = harness(); other.controller.queueNativeLockPoint({ x: 107, y: 171 });
    other.controller.destroy(); other.time.frame(5000); assert.deepEqual(other.points, []);
  });

  it('Approved ROP1-B46 (S14-06): signed counter cycles 99 to 0 for regular repeats', () => {
    // Approved ROP1-B46 (S14-06): port cycles 0..99 for even 4-frame repeats
    const h = harness();
    try {
      pressKey(h, 5); h.controller.queueNativeLockPoint({ x: 107, y: 171 }); h.time.frame(1);
      h.time.wait(1000); h.time.frame(0); assert.equal(h.controller._nativeLockCounter, 0);
      for (let i = 1; i <= 99; i += 1) h.time.frame(1);
      assert.equal(h.controller._nativeLockCounter, 99); state(h, -1, 0, [6, 0, 0]);
      h.time.frame(1); assert.equal(h.controller._nativeLockCounter, 0); state(h, -1, 0, [7, 0, 0]);
    } finally { h.controller.destroy(); }
  });
});
