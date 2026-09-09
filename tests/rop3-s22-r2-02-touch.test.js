import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { loadFunctions } from './helpers/host-input-source.js';
import { createRoP3Stu, loadTouchLayouts, TOUCH_PRESS } from '../src/resources/rop3/touch-layout.js';

// FixedRenderGeometry.touchX/touchY classes.dex 0x3c516..0x3c580 (mul, div,
// sub, div, float-to-int). libmidas_bridge.so 0x1a9e88..0x1a9ea4 keeps the
// float32 half-spare; fcvtzu at 0x1a9eb8 is the quad origin only.
// stuOnEvent 0x8fc5c: shipped td/T_D_IG page 0 mission zone is x=[125,158).
// Physical (166,444) on a 320x480 stage is guest (124,370), act -1.
// The CSS quad at left 16 / width 288 floors to (125,370), act 15002.

function stageCanvas() {
  const stage = {
    style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 320, height: 480 }),
  };
  const wrap = {
    style: {},
    closest: (selector) => (selector === '.stage' ? stage : null),
  };
  const canvas = {
    width: 240,
    height: 400,
    style: {},
    dataset: {},
    closest: (selector) => (selector === '.frame-wrap' ? wrap : null),
    // CSS centering of the 288x480 quad inside 320x480. The old DOWN path
    // reads this rect and lands on x=125.
    getBoundingClientRect: () => ({ left: 16, top: 0, width: 288, height: 480 }),
    ownerDocument: {
      documentElement: { dataset: {} },
      defaultView: {
        devicePixelRatio: 1,
        getComputedStyle: () => ({
          paddingLeft: '0px', paddingRight: '0px', paddingTop: '0px', paddingBottom: '0px',
        }),
        addEventListener: () => {},
        matchMedia: () => ({ addEventListener: () => {} }),
      },
    },
  };
  return canvas;
}

function host(canvas) {
  const taps = [];
  const context = vm.createContext({
    GAME_PACK: { id: 3 },
    canvas,
    Math,
    Number,
    Object,
    clampTouchToFrame(x, y) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      return {
        x: Math.min(239, Math.max(0, Math.floor(x))),
        y: Math.min(399, Math.max(0, Math.floor(y))),
      };
    },
    routeRoP3LogicalTap: async (x, y) => { taps.push({ x, y }); },
  });
  loadFunctions(context, ['eventLogicalPoint', 'handleRoP3SoftkeyTap']);
  return { context, taps };
}

test('S22-02: pack-3 DOWN, MOVE and UP use the float32 full-surface point', async () => {
  const cssX = Math.floor(((166 - 16) / 288) * 240);
  assert.equal(cssX, 125);
  const canvas = stageCanvas();
  try {
    const { attachRop3Display } = await import('../src/render/rop1-display.js');
    assert.ok(attachRop3Display(canvas));
    assert.equal(typeof canvas.rop3DisplayPoint, 'function');
  } catch (error) {
    if (error?.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  }

  const { context, taps } = host(canvas);
  const down = { type: 'pointerdown', clientX: 166, clientY: 444, button: 0 };
  await context.handleRoP3SoftkeyTap(down);
  assert.deepEqual(taps, [{ x: 124, y: 370 }]);
  // DOWN stamps the guest point; a later read of the same event does not recompute.
  down.clientX = 0;
  await context.handleRoP3SoftkeyTap(down);
  assert.deepEqual(taps[1], { x: 124, y: 370 });

  const move = context.eventLogicalPoint({ type: 'pointermove', clientX: 166, clientY: 444 });
  const up = context.eventLogicalPoint({ type: 'pointerup', clientX: 166, clientY: 444 });
  assert.deepEqual(move, { x: 124, y: 370 });
  assert.deepEqual(up, { x: 124, y: 370 });
});

test('S22-02: a pack-3 canvas without the presenter keeps the CSS quad floor', async () => {
  const canvas = stageCanvas();
  const { context, taps } = host(canvas);
  await context.handleRoP3SoftkeyTap({ type: 'pointerdown', clientX: 166, clientY: 444, button: 0 });
  assert.deepEqual(taps, [{ x: 125, y: 370 }]);
});

// FixedRenderGeometry.<init> classes.dex 0x3c67e..0x3c690: separate float32
// mul-float (240*scale, 400*scale), sub-float (W-scaledW, H-scaledH) and
// mul-float 0.5f produce touchMarginX=16, touchMarginY=-0.0000152587890625 on
// 320x480, while ARM64 libmidas_bridge.so 0x1a9e88..0x1a9ea4 FMADD keeps
// draw marginX=15.999994277954102 (drawX=15) and marginY=-0.0000095367431640625.
// stuOnEvent 0x8fc5c on shipped td/T_D_IG page 1: physical (52, 3) maps to
// guest (29, 2), hitting inventory left-arrow act 15000 ([0, 30) x [2, 45)).
test('S22-02: DEX float32 touch margins stay separate from ARM64 FMADD draw margins on shipped IG page 1', async () => {
  const { rop3DisplayGeometry, attachRop3Display } = await import('../src/render/rop1-display.js');
  const shell = JSON.parse(readFileSync(new URL('../public/assets3/shell-records.json', import.meta.url), 'utf8'));
  const layouts = loadTouchLayouts(shell);
  const stu = createRoP3Stu();
  stu.initWithResource(layouts['td/T_D_IG']);
  stu.setPage(1);
  assert.equal(stu.onEvent(TOUCH_PRESS, 30, 2), -1);

  const canvas = stageCanvas();
  assert.ok(attachRop3Display(canvas));
  const { context, taps } = host(canvas);
  await context.handleRoP3SoftkeyTap({ type: 'pointerdown', clientX: 52, clientY: 3, button: 0 });
  assert.deepEqual(taps, [{ x: 29, y: 2 }]);
  assert.equal(stu.onEvent(TOUCH_PRESS, taps[0].x, taps[0].y), 15000);

  const boundaryXs = [34, 46, 52, 76, 82, 88, 136, 142].map(
    (clientX) => context.eventLogicalPoint({ type: 'pointermove', clientX, clientY: 3 }).x,
  );
  assert.deepEqual(boundaryXs, [14, 24, 29, 49, 54, 59, 99, 104]);

  const g320 = rop3DisplayGeometry(320, 480);
  assert.equal(g320.marginX, 15.999994277954102);
  assert.equal(g320.marginY, -0.0000095367431640625);
  assert.equal(g320.drawX, 15);
  assert.equal(g320.drawY, 0);
  assert.equal(g320.touchMarginX, 16);
  assert.equal(g320.touchMarginY, -0.0000152587890625);

  const g393 = rop3DisplayGeometry(393, 851);
  assert.equal(g393.marginY, 97.99999237060547);
  assert.equal(g393.touchMarginY, 98);
  assert.equal(g393.drawY, 97);

  const g481 = rop3DisplayGeometry(481, 801);
  assert.equal(g481.marginX, 0.19999313354492188);
  assert.equal(g481.touchMarginX, 0.1999969482421875);
});
