/**
 * Original ARM logical-pointer history, direct map22/ID3 entry:
 * scratch/rop1-audit-results/slate-pointer-master-20261003-v1/native.json
 * SHA256 39a7011325b33ba86724268569fcbd2180ee0190d237c26be4d99735ec1c5254.
 * The 11 captures establish callback/Render timing, first pending press and
 * ignored move/release. These tests use literal state observations, not the
 * production point-mapping implementation. No original execution or pixel,
 * browser/Android, or fresh-story parity is claimed by this DOM regression.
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

const LIMITS = [{ x: 77, y: 103 }, { x: 69, y: 95 }, { x: 23, y: 49 }];
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url))));
const key = { key: 'Enter', code: 'Enter', repeat: false };
function clock() {
  let time = 100050, next = 0;
  const pending = new Map();
  return { now: () => time,
    scheduler: { requestFrame(fn) { pending.set(++next, fn); return next; },
      cancelFrame(id) { pending.delete(id); } },
    frame(dt = 55) { time += dt; const due = [...pending.values()]; pending.clear();
      for (const fn of due) fn(time); },
  };
}
function harness({ nativeKeyRender = true, id = 3 } = {}) {
  const time = clock(), session = new MiniGameSession({ id, slateLimits: LIMITS });
  const paints = [], exits = [], points = [];
  const controller = createMiniGameController(session, { nativeKeyRender,
    now: time.now, scheduler: time.scheduler,
    onNativeSlatePoint(point) { points.push({ ...point }); },
    onPaint(snapshot) { paints.push(snapshot); }, onExit(result) { exits.push(result); } });
  time.frame(0);
  return { time, session, controller, paints, exits, points };
}
function activate(h) {
  h.controller.routeKeyEvent(key); h.time.frame(); h.controller.routeKeyUp(key);
  assert.equal(h.session.snapshot().popup, -1);
}
function positions(session, first = LIMITS[0]) {
  assert.deepEqual(session.snapshot().positions, [first, LIMITS[1], LIMITS[2]]);
}

describe('Pack1 ID3 queued logical points', () => {
  it('a tap reaches its view callback and paint only on the next scheduled Render', () => {
    const h = harness();
    try {
      activate(h); const before = h.session.snapshot(), paints = h.paints.length;
      const point = { x: 120, y: 200 };
      h.controller.queueNativeSlatePoint(point);
      point.x = 160; point.y = 230;
      assert.deepEqual(h.session.snapshot(), before);
      assert.equal(h.paints.length, paints, 'pointer callback must not paint');
      assert.deepEqual(h.points, []);
      h.time.frame(); assert.deepEqual(h.points, [{ x: 120, y: 200 }]);
      assert.equal(h.paints.length, paints + 1);
      h.time.frame(); assert.deepEqual(h.points, [{ x: 120, y: 200 }]);
      assert.equal(h.exits.length, 0);
    } finally { h.controller.destroy(); }
  });

  it('the first of two presses before a Render wins, with the next Render accepting a new press', () => {
    const h = harness();
    try {
      activate(h);
      h.controller.queueNativeSlatePoint({ x: 120, y: 200 }); h.time.frame();
      h.controller.queueNativeSlatePoint({ x: 100, y: 180 });
      h.controller.queueNativeSlatePoint({ x: 160, y: 230 });
      assert.deepEqual(h.points, [{ x: 120, y: 200 }]);
      h.time.frame(); assert.deepEqual(h.points, [{ x: 120, y: 200 }, { x: 100, y: 180 }]);
      h.controller.queueNativeSlatePoint({ x: 120, y: 200 }); h.time.frame();
      assert.deepEqual(h.points, [{ x: 120, y: 200 }, { x: 100, y: 180 }, { x: 120, y: 200 }]);
    } finally { h.controller.destroy(); }
  });

  it('an intro press acknowledges at Render without moving the slate on that press', () => {
    const h = harness();
    try {
      const before = h.session.snapshot(), paints = h.paints.length;
      h.controller.queueNativeSlatePoint({ x: 120, y: 200 });
      assert.deepEqual(h.session.snapshot(), before); assert.equal(h.paints.length, paints);
      h.time.frame(); assert.equal(h.session.snapshot().popup, -1); positions(h.session);
      h.time.frame(); positions(h.session); assert.deepEqual(h.points, []);
    } finally { h.controller.destroy(); }
  });

  it('pause discards a pending press and resumed input starts a new gesture', () => {
    const h = harness();
    try {
      activate(h); h.controller.queueNativeSlatePoint({ x: 100, y: 180 });
      h.controller.pause(); h.time.frame(10000); positions(h.session);
      h.controller.resume(); h.time.frame(); assert.deepEqual(h.points, []);
      h.controller.queueNativeSlatePoint({ x: 120, y: 200 }); h.time.frame();
      assert.deepEqual(h.points, [{ x: 120, y: 200 }]);
    } finally { h.controller.destroy(); }
  });

  it('exit and destroy retire pending touches without a later mutation or extra exit', () => {
    for (const retire of ['exit', 'destroy']) {
      const h = harness();
      try {
        activate(h); h.controller.queueNativeSlatePoint({ x: 100, y: 180 });
        h.controller[retire](); const retired = h.session.snapshot(), paints = h.paints.length;
        h.time.frame(); h.controller.sync();
        assert.deepEqual(h.session.snapshot(), retired); positions(h.session);
        assert.deepEqual(h.points, []);
        assert.equal(h.paints.length, paints);
        assert.equal(h.exits.length, retire === 'exit' ? 1 : 0);
      } finally { h.controller.destroy(); }
    }
  });
});

async function mounted() {
  const env = createRasterMiniEnvironment(ROOT), time = clock(), session = new MiniGameSession({ id: 3, slateLimits: LIMITS });
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, { session, nativeKeyRender: true,
    assets: { groupChildren(name) { return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format })); } },
    now: time.now, scheduler: time.scheduler });
  const canvas = env.support.walk(parent, e => e.tagName === 'CANVAS'
    && e.className.split(' ').includes('mg-slate'))[0];
  assert.ok(canvas); await env.raster.settle(); time.frame(0);
  const artFailures = env.support.walk(parent, e => /원본 슬레이트 그림|그림 일부가 없어/.test(e.textContent ?? ''));
  assert.equal(artFailures.length, 0, 'the pointer geometry must use decoded slate art');
  return { env, time, session, controller: handle.controller, canvas,
    point(type, x, y) { canvas.dispatchEvent({ type, pointerId: 7, bubbles: true,
      clientX: x, clientY: y, preventDefault() {}, stopPropagation() {} }); },
    close() { handle.destroy(); env.restore(); } };
}

describe('mounted Pack1 ID3 pointer routing', () => {
  it('matches the original tap, two-tap, drag-move and release state history', async () => {
    const h = await mounted();
    try {
      activate(h);
      h.point('pointerdown', 120, 200); h.point('pointerup', 120, 200);
      positions(h.session); h.time.frame(); positions(h.session, { x: 39, y: 61 });
      h.point('pointerdown', 100, 180); h.point('pointerup', 100, 180);
      h.point('pointerdown', 160, 230); h.point('pointerup', 160, 230);
      positions(h.session, { x: 39, y: 61 });
      h.time.frame(); positions(h.session, { x: 19, y: 41 });
      h.point('pointerdown', 100, 180); positions(h.session, { x: 19, y: 41 });
      h.time.frame(); positions(h.session, { x: 19, y: 41 });
      h.point('pointermove', 160, 230); positions(h.session, { x: 19, y: 41 });
      h.time.frame(); positions(h.session, { x: 19, y: 41 });
      h.point('pointerup', 160, 230); positions(h.session, { x: 19, y: 41 });
      h.time.frame(); positions(h.session, { x: 19, y: 41 });
    } finally { h.close(); }
  });

  it('intro touch bubbles once; CSS-scaled coordinates reach the same logical point', async () => {
    const h = await mounted();
    try {
      h.canvas.getBoundingClientRect = () => ({ left: 10, top: 20, width: 480, height: 800 });
      h.point('pointerdown', 250, 420); h.point('pointerup', 250, 420);
      assert.equal(h.session.snapshot().popup, 0); positions(h.session);
      h.time.frame(); assert.equal(h.session.snapshot().popup, -1); positions(h.session);
      h.time.frame(); positions(h.session);
      h.point('pointerdown', 250, 420); h.point('pointerup', 250, 420);
      positions(h.session); h.time.frame(); positions(h.session, { x: 39, y: 61 });
    } finally { h.close(); }
  });

  it('Approved ROP1-B131 (S14-02): Pack1 slate pointer truncates inside strict cancel-zone edge', async () => {
    const h = await mounted();
    try {
      activate(h);
      // Approved ROP1-B131 (S14-02): cancel zone is 188..237 (strict upper bound x < 238); 237.5 truncates to 237
      h.point('pointerdown', 237.5, 380);
      h.time.frame(); h.time.frame();
      assert.equal(h.session.peekResult()?.outcome, 'return');
      assert.equal(h.controller.finished, true);
    } finally { h.close(); }
  });
});
