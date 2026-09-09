/**
 * Direct map20/ID2 ARM evidence, five independent cold original histories:
 * scratch/rop1-audit-results/mini2-pointer-next-master-20261003-v1/
 * popup-dismiss/native.json: d02ed91c68bf73e694669e56d77689fcb241066800c12b1ab6c233e99ab6838c
 * center5/native.json: 66bdd47e3404129c74ba129daf0bb29d08bda756f346332c889c5cd1f428480b
 * two-points-one-frame/native.json: dcddd287346f9aa23899777d22757080e7eb5afb0ae37b5c65088267fcbead7d
 * confirm-zone/native.json: 4caf29cf128e5de64372d78ccfdc1f67c1b2780a45822a9948b007cd2c9cfaa9
 * popup-key6-point/native.json: e315de81112d90ef3ef3a15eeb3bbc9fb1ddd7750b54aa4f5e1dde77e9a9ce92
 * Literal board/popup observations below establish logical callback/Render
 * ordering. This DOM regression is not an original execution, pixel proof,
 * physical button hit test, or fresh-story/Android proof.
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
const INITIAL = [6, 0, 5, 1, 4, 2, 3, 7, 99];
const AFTER6 = [6, 0, 5, 1, 4, 99, 3, 7, 2];
const AFTER5 = [6, 0, 5, 1, 99, 4, 3, 7, 2];
const key = digit => ({ key: String(digit), code: `Digit${digit}`, repeat: false });
function clock() {
  let time = 100050, next = 0;
  const pending = new Map();
  return { now: () => time,
    scheduler: { requestFrame(fn) { pending.set(++next, fn); return next; }, cancelFrame(id) { pending.delete(id); } },
    frame(dt = 55) { time += dt; const due = [...pending.values()]; pending.clear(); for (const fn of due) fn(time); },
  };
}
function pressKey(h, digit) {
  h.controller.routeKeyEvent(key(digit)); h.time.frame(); h.controller.routeKeyUp(key(digit));
}
function board(h, expected) { assert.deepEqual(h.session.snapshot().board, expected); }
async function mounted({ nativeKeyRender = true } = {}) {
  const env = createRasterMiniEnvironment(ROOT), time = clock(), session = new MiniGameSession({ id: 2 });
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, { session, nativeKeyRender,
    assets: { groupChildren(name) { return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format })); } },
    now: time.now, scheduler: time.scheduler });
  const canvas = env.support.walk(parent, e => e.tagName === 'CANVAS')[0];
  assert.ok(canvas); await env.raster.settle(); time.frame(0);
  return { env, parent, time, session, controller: handle.controller, canvas,
    point(type, x, y) { canvas.dispatchEvent({ type, pointerId: 7, bubbles: true,
      clientX: x, clientY: y, preventDefault() {}, stopPropagation() {} }); },
    tap(x, y) { this.point('pointerdown', x, y); this.point('pointerup', x, y); },
    close() { handle.destroy(); env.restore(); } };
}

describe('mounted Pack1 ID2 original logical pointer histories', () => {
  it('popup dismiss waits for Render, with no callback repaint or board move', async () => {
    const h = await mounted();
    try {
      const picture = h.canvas.toBuffer('image/png');
      h.tap(121, 187); assert.equal(h.session.snapshot().popup, 0); board(h, INITIAL);
      assert.deepEqual(h.canvas.toBuffer('image/png'), picture);
      h.time.frame(); assert.equal(h.session.snapshot().popup, -1); board(h, INITIAL);
      h.time.frame(); board(h, INITIAL);
    } finally { h.close(); }
  });

  it('Approved ROP1-B130 (S14-01): latched key does not swallow popup-touch OK', async () => {
    const h = await mounted();
    try {
      const picture = h.canvas.toBuffer('image/png');
      h.controller.routeKeyEvent(key(6)); h.tap(121, 187);
      assert.equal(h.session.snapshot().popup, 0); board(h, INITIAL);
      assert.deepEqual(h.canvas.toBuffer('image/png'), picture);
      h.time.frame(); assert.equal(h.session.snapshot().popup, -1); board(h, INITIAL);
    } finally { h.close(); }
  });

  it('center5 after the actual key6 move waits for Render', async () => {
    const h = await mounted();
    try {
      pressKey(h, 5); pressKey(h, 6); board(h, AFTER6);
      const picture = h.canvas.toBuffer('image/png');
      h.tap(121, 187); board(h, AFTER6); assert.deepEqual(h.canvas.toBuffer('image/png'), picture);
      h.time.frame(); board(h, AFTER5); h.time.frame(); board(h, AFTER5);
    } finally { h.close(); }
  });

  it('Pack1 puzzle pointer truncates a fractional last-column point before cell hit testing', async () => {
    const h = await mounted();
    try {
      h.tap(120, 160); h.time.frame();
      // Approved ROP1-B179: the drawn grid ends at x=158; 158.5 truncates to
      // 158 and still selects cell 5, while an untruncated 158.5 is outside.
      h.tap(158.5, 174); h.time.frame();
      board(h, AFTER6);
    } finally { h.close(); }
  });

  it('two points before one Render retain the first press despite both releases', async () => {
    const h = await mounted();
    try {
      pressKey(h, 5); h.tap(147, 187); h.tap(121, 187); board(h, INITIAL);
      h.time.frame(); board(h, AFTER6); h.time.frame(); board(h, AFTER6);
    } finally { h.close(); }
  });

  it('confirm-zone opens the incorrect-answer popup on Render, not callback', async () => {
    const h = await mounted();
    try {
      pressKey(h, 5); h.tap(121, 247); assert.equal(h.session.snapshot().popup, -1); board(h, INITIAL);
      h.time.frame(); assert.equal(h.session.snapshot().popup, 3); board(h, INITIAL);
      h.time.frame(); assert.equal(h.session.snapshot().popup, 3); board(h, INITIAL);
    } finally { h.close(); }
  });

  it('an outside first point still occupies the slot before hit testing', async () => {
    const h = await mounted();
    try {
      pressKey(h, 5); h.tap(10, 10); h.tap(147, 187); board(h, INITIAL);
      h.time.frame(); board(h, INITIAL);
      h.tap(147, 187); h.time.frame(); board(h, AFTER6);
    } finally { h.close(); }
  });

  it('legacy frame taps and semantic button clicks retain their existing immediate contract', async () => {
    for (const nativeKeyRender of [false, true]) {
      const h = await mounted({ nativeKeyRender });
      try {
        h.controller.confirm();
        if (!nativeKeyRender) { h.tap(147, 187); board(h, AFTER6); }
        else {
          const tile = h.env.support.walk(h.parent, e => e.tagName === 'BUTTON' && e.getAttribute?.('aria-label') === '블럭 6')[0];
          assert.ok(tile); tile.dispatchEvent({ type: 'click', preventDefault() {} }); board(h, AFTER6);
        }
      } finally { h.close(); }
    }
  });
});

describe('ID2 queued touch lifecycle guards', () => {
  function harness({ nativeKeyRender = true, id = 2 } = {}) {
    const time = clock(), session = new MiniGameSession({ id }), points = [], paints = [], exits = [];
    const controller = createMiniGameController(session, { nativeKeyRender, now: time.now, scheduler: time.scheduler,
      onNativePuzzlePoint(p) { points.push(p); }, onPaint(s) { paints.push(s); }, onExit(r, receipt) { exits.push({ r, receipt }); } });
    time.frame(0); return { time, session, controller, points, paints, exits };
  }
  it('copies the first point, rejects invalid input, and remains ID2/native-only', () => {
    const h = harness();
    try {
      pressKey(h, 5); const p = { x: 147, y: 187 };
      assert.equal(h.controller.queueNativePuzzlePoint({ x: NaN, y: 187 }), false);
      assert.equal(h.controller.queueNativePuzzlePoint(p), true); p.x = 121;
      assert.equal(h.controller.queueNativePuzzlePoint(p), false); h.time.frame();
      assert.deepEqual(h.points, [{ x: 147, y: 187 }]);
    } finally { h.controller.destroy(); }
    for (const opts of [{ nativeKeyRender: false }, { id: 3 }]) {
      const other = harness(opts);
      try { assert.equal(other.controller.queueNativePuzzlePoint({ x: 147, y: 187 }), false); }
      finally { other.controller.destroy(); }
    }
  });
  it('pause/destroy discard pending input; resume accepts a new gesture', () => {
    const h = harness();
    try {
      pressKey(h, 5); h.controller.queueNativePuzzlePoint({ x: 147, y: 187 });
      h.controller.pause(); h.time.frame(); h.controller.resume(); h.time.frame(); assert.deepEqual(h.points, []);
      h.controller.queueNativePuzzlePoint({ x: 121, y: 187 }); h.time.frame(); assert.deepEqual(h.points, [{ x: 121, y: 187 }]);
      h.controller.queueNativePuzzlePoint({ x: 147, y: 187 }); h.controller.destroy(); h.time.frame();
      assert.deepEqual(h.points, [{ x: 121, y: 187 }]);
    } finally { h.controller.destroy(); }
  });
  it('failure ACK is finalized once at scheduled Render without repainting afterward', () => {
    const h = harness();
    try {
      pressKey(h, 5); h.controller.confirm(); assert.equal(h.session.snapshot().popup, 3);
      const paints = h.paints.length;
      h.controller.queueNativePuzzlePoint({ x: 121, y: 187 }); assert.equal(h.exits.length, 0);
      h.time.frame(); assert.equal(h.exits.length, 1); assert.equal(h.exits[0].receipt.boundary, 'scheduled-render');
      assert.equal(h.paints.length, paints); assert.equal(h.controller._pendingNativePuzzlePoint, null);
      h.time.frame(); assert.equal(h.exits.length, 1);
    } finally { h.controller.destroy(); }
  });
});
