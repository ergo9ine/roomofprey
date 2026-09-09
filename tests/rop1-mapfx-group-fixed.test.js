/**
 * Proof suite: Map-effect group fixes (Opcode 45 cover, Opcode 41 blind,
 * Opcode 48 flash, Opcode 44 screen alpha, Opcode 46 hold, Opcode 0/3 focus).
 *
 * Native binary evidence:
 * - Cover In/Out (Map_SetEffCoverIn 0x4e834 / CoverOut 0x4e8d4, drawMap 0x4fe00..0x50258):
 *   counter = type (+0x47), step = span/type (+0x46), dir 1 top, dir 2 bottom, dir 3 left, dir 4 right.
 *   Band thickness showH/15 (0x50918). Rect = (showX, showY, showW, showH).
 * - Blind (Map_setBlind 0x4e748, drawMap 0x4fd24..0x4fdf8):
 *   counter = type (+0x47), step = 20/type (+0x46), stripes = showH/20 from showY across showW.
 * - Flash (Map_SetEffFlash 0x4e97c, drawMap 0x4ff20..0x4ff90):
 *   counter = count (+0x47), even counter draws (including 0), spans count+1 ticks. Rect = show rect.
 * - Screen Alpha (EventMgr_setScreenEffect 0x3837c, tickAlpha 0x352dc):
 *   floor = tail (operand 4), stops at floor; does not restart alpha unless saturated (255/0).
 * - Instant Hold (EventMgr_onFunctions 0x38a18 / 0x38c08):
 *   46(1) sets color to (0,0,0) and alpha to 0; non-1 sets alpha to -1.
 * - Focus Object (Map_setFocusObject 0x4f3cc):
 *   Camera state 1 smooth scroll, no iris mask, no hold, no persistent spotlight.
 * - Direct Focus (Map_setFoucsDirectMove 0x4f08c):
 *   2-tick direct camera delay + 10-tick closing iris (radius 260..80) -> persistent spot 60 (12 ticks).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { Renderer, focusRadiusFor } from '../src/render/renderer.js';
import { VIEWPORT, viewportGeometry } from '../src/render/viewport.js';

function synthMap({ id = 900, conds = ['01'], funcs = [''], imageId = 0, strings = [], sprites = [] } = {}) {
  return {
    id, imageId, doors: [], sprites,
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: strings.map(([textId, text]) => ({ id: textId, text })) },
  };
}

const synthSession = (map, imageDimensions = { 0: { w: 240, h: 206 } }) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions,
});

function ticksWhile(session, kind, limit = 500) {
  let n = 0;
  while (session.snapshot().wait === kind) {
    if (n++ > limit) throw new Error(`${kind} stall`);
    session.tick();
  }
  return n;
}

function assertMapEffectCompletion(session, count) {
  for (let i = 0; i < count; i++) session.tick();
  assert.equal(session.snapshot().mapEffect.counter, 0, 'counter 0 remains drawable');
  session.tick();
  assert.equal(session.snapshot().mapEffect, null, 'count+1 clears effect painting');
  assert.equal(session.snapshot().wait, 'mapEffect', 'original owner still waits on completion tick');
  assert.equal(ticksWhile(session, 'mapEffect'), 1, 'next owner tick resumes bytecode');
}

/** Mock Canvas2D context recording draw operations and pixel stats. */
function createRasterContext(width, height, defaultColor = [128, 128, 128]) {
  const buffer = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    buffer[i * 4 + 0] = defaultColor[0];
    buffer[i * 4 + 1] = defaultColor[1];
    buffer[i * 4 + 2] = defaultColor[2];
    buffer[i * 4 + 3] = 255;
  }
  const fills = [];
  const pixelWrites = [];
  const ctx = {
    canvas: { width, height },
    fillStyle: '#000',
    globalAlpha: 1,
    fills,
    pixelWrites,
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
        const sx = x + col, sy = y + row;
        if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
        const source = (sy * width + sx) * 4;
        data.set(buffer.subarray(source, source + 4), (row * w + col) * 4);
      }
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      pixelWrites.push({ x, y, w: image.width, h: image.height });
      for (let row = 0; row < image.height; row++) for (let col = 0; col < image.width; col++) {
        const dx = x + col, dy = y + row;
        if (dx < 0 || dy < 0 || dx >= width || dy >= height) continue;
        const source = (row * image.width + col) * 4;
        buffer.set(image.data.subarray(source, source + 4), (dy * width + dx) * 4);
      }
    },
    fillRect(x, y, w, h) {
      fills.push({ style: ctx.fillStyle, alpha: ctx.globalAlpha, x, y, w, h });
      let r = 0;
      let g = 0;
      let b = 0;
      if (ctx.fillStyle === '#fff' || ctx.fillStyle === 'rgb(255,255,255)') {
        r = 255; g = 255; b = 255;
      } else if (ctx.fillStyle === 'rgb(255,0,0)') {
        r = 255; g = 0; b = 0;
      }
      const alpha = ctx.globalAlpha;
      const x0 = Math.max(0, Math.floor(x));
      const y0 = Math.max(0, Math.floor(y));
      const x1 = Math.min(width, Math.floor(x + w));
      const y1 = Math.min(height, Math.floor(y + h));
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          const idx = (py * width + px) * 4;
          buffer[idx + 0] = Math.round(buffer[idx + 0] * (1 - alpha) + r * alpha);
          buffer[idx + 1] = Math.round(buffer[idx + 1] * (1 - alpha) + g * alpha);
          buffer[idx + 2] = Math.round(buffer[idx + 2] * (1 - alpha) + b * alpha);
        }
      }
    },
    getPixel(x, y) {
      const idx = (y * width + x) * 4;
      return [buffer[idx], buffer[idx + 1], buffer[idx + 2]];
    },
  };
  return ctx;
}

function createMockRenderer(ctx) {
  const host = Object.create(Renderer.prototype);
  host.ctx = ctx;
  return host;
}

// ---------------------------------------------------------------------------
// 1. Opcode 45 Cover Wipe: Counter, Step, Directions, Show Rect & Band Size
// ---------------------------------------------------------------------------

test('Opcode 45: effect finishes at type+1, owner resumes next tick; step is span/type at two sizes', () => {
  // Standard 240x206 room: showH = 206, showW = 240.
  // 45(5, 0): packed 5 (inward, type 5), speedByte 0 -> speed 1 (top-down).
  // span = showH = 206. step = Math.floor(206 / 5) = 41.
  // Native procCamera runs type+1 = 6 ticks (ticks 1..6).
  const s1 = synthSession(synthMap({ funcs: ['', '2d0500'] }), { 0: { w: 240, h: 206 } });
  s1.loadMap(900);
  assert.equal(s1.snapshot().wait, 'mapEffect');
  const fx1 = s1.snapshot().mapEffect;
  assert.equal(fx1.kind, 'coverIn');
  assert.equal(fx1.type, 5);
  assert.equal(fx1.counter, 5);
  assert.equal(fx1.step, 41);
  assert.equal(fx1.showX, 0);
  assert.equal(fx1.showY, 97);
  assert.equal(fx1.showW, 240);
  assert.equal(fx1.showH, 206);
  assertMapEffectCompletion(s1, 5);
  assert.equal(s1.snapshot().mapEffect, null);

  // Second display size: 176x206 map (narrower room).
  // showX = (240-176)>>1 = 32, showW = 176, showY = 97, showH = 206.
  // 45(105, 2): packed 105 (outward, type 5), speedByte 2 -> speed 3 (left-to-right, horizontal).
  // span = showW = 176. step = Math.floor(176 / 5) = 35.
  const s2 = synthSession(synthMap({ funcs: ['', '2d6902'] }), { 0: { w: 176, h: 206 } });
  s2.loadMap(900);
  assert.equal(s2.snapshot().wait, 'mapEffect');
  const fx2 = s2.snapshot().mapEffect;
  assert.equal(fx2.kind, 'coverOut');
  assert.equal(fx2.type, 5);
  assert.equal(fx2.counter, 5);
  assert.equal(fx2.speed, 3);
  assert.equal(fx2.step, 35);
  assert.equal(fx2.showX, 32);
  assert.equal(fx2.showY, 97);
  assert.equal(fx2.showW, 176);
  assert.equal(fx2.showH, 206);
  assertMapEffectCompletion(s2, 5);
});

test('Opcode 45 direction mapping: dir 2 is bottom-up, dir 3 is left-to-right (asserted by painted pixels)', () => {
  // Test dir 2 (bottom-up): speed 2.
  // showBox = (0, 97, 240, 206). Bottom edge = 97 + 206 = 303.
  // At progress 1 (covered = 41px), bottom rows (y = 303 - 41 = 262 to 302) must be black,
  // while top rows (y = 97 to 150) must remain unpainted (grey).
  const ctx2 = createRasterContext(240, 400, [200, 200, 200]);
  const host2 = createMockRenderer(ctx2);
  host2.paintMapEffect({
    kind: 'coverOut', type: 5, speed: 2, counter: 4, total: 5, step: 41,
    showX: 0, showY: 97, showW: 240, showH: 206,
  });
  // Check pixel at bottom of room (x=120, y=280): must be black [0, 0, 0]
  assert.deepEqual(ctx2.getPixel(120, 280), [0, 0, 0], 'dir 2 bottom rows must be covered first');
  // Check pixel at top of room (x=120, y=110): must be original grey [200, 200, 200]
  assert.deepEqual(ctx2.getPixel(120, 110), [200, 200, 200], 'dir 2 top rows must NOT be covered');

  // Test dir 3 (left-to-right): speed 3.
  // showBox = (0, 97, 240, 206).
  // At progress 1 (covered = 48px), left columns (x = 0 to 47) must be black,
  // while right columns (x = 100 to 239) must remain unpainted (grey).
  const ctx3 = createRasterContext(240, 400, [200, 200, 200]);
  const host3 = createMockRenderer(ctx3);
  host3.paintMapEffect({
    kind: 'coverOut', type: 5, speed: 3, counter: 4, total: 5, step: 48,
    showX: 0, showY: 97, showW: 240, showH: 206,
  });
  // Check pixel at left (x=20, y=200): must be black [0, 0, 0]
  assert.deepEqual(ctx3.getPixel(20, 200), [0, 0, 0], 'dir 3 left columns must be covered first');
  // Check pixel at right (x=150, y=200): must be original grey [200, 200, 200]
  assert.deepEqual(ctx3.getPixel(150, 200), [200, 200, 200], 'dir 3 right columns must NOT be covered');
});

test('Opcode 45 opaque body stays in the show box while soft bands extend into the letterbox', () => {
  const ctx = createRasterContext(240, 400, [150, 150, 150]);
  const host = createMockRenderer(ctx);
  // Full coverOut at counter 0 (all 206px covered inside show box).
  host.paintMapEffect({
    kind: 'coverOut', type: 5, speed: 1, counter: 0, total: 5, step: 41,
    showX: 0, showY: 97, showW: 240, showH: 206,
  });
  // Inside show box (y=150): black
  assert.deepEqual(ctx.getPixel(120, 150), [0, 0, 0]);
  // Top letterbox band (y=70, in play rect y=52..96): untouched grey
  assert.deepEqual(ctx.getPixel(120, 70), [150, 150, 150], 'top letterbox band must remain untouched');
  // drawMap 0x50044..0x50088 emits the full alpha140 strip at y315;
  // DM_FillRectAlphaRGB 0x32b50..0x32bb4 clips to LCD, not showY+showH.
  assert.deepEqual(ctx.getPixel(120, 320), [64, 64, 64], 'the second soft band darkens the bottom letterbox');
});

test('Opcode 45 soft edge band thickness is showH/15 (13px for 206-tall map, 19px for 296-tall map)', () => {
  // 206-tall map: showH / 15 = Math.floor(206 / 15) = 13px.
  // Approved ROP1-B156 (S04-V02): the body is floor(span*k/total), so a
  // type-10 cover-in at counter 5 covers floor(206*5/10) = 103px.
  const ctx1 = createRasterContext(240, 400);
  const host1 = createMockRenderer(ctx1);
  host1.paintMapEffect({
    kind: 'coverIn', type: 10, speed: 1, counter: 5, total: 10, step: 20,
    showX: 0, showY: 97, showW: 240, showH: 206,
  });
  assert.deepEqual(ctx1.pixelWrites, [200, 213, 226].map(y => ({ x: 0, y, w: 240, h: 13 })),
    'all three native alpha bands have 13px thickness and exact frontier positions');
  assert.deepEqual([200, 213, 226].map(y => ctx1.getPixel(120, y)),
    [[24, 24, 24], [56, 56, 56], [80, 84, 80]], 'RGB565 /256 alpha 200/140/80');
  assert.deepEqual(ctx1.getPixel(120, 240), [128, 128, 128], 'pixel beyond last band stays untouched');

  // 296-tall map: showH / 15 = Math.floor(296 / 15) = 19px.
  const ctx2 = createRasterContext(240, 400);
  const host2 = createMockRenderer(ctx2);
  host2.paintMapEffect({
    kind: 'coverIn', type: 10, speed: 1, counter: 5, total: 10, step: 29,
    showX: 0, showY: 52, showW: 240, showH: 296,
  });
  assert.deepEqual(ctx2.pixelWrites, [200, 219, 238].map(y => ({ x: 0, y, w: 240, h: 19 })),
    'all three native alpha bands have 19px thickness and exact frontier positions');
  assert.deepEqual([200, 219, 238].map(y => ctx2.getPixel(120, y)),
    [[24, 24, 24], [56, 56, 56], [80, 84, 80]], 'RGB565 /256 alpha 200/140/80');
  assert.deepEqual(ctx2.getPixel(120, 260), [128, 128, 128], 'pixel beyond last band stays untouched');
});

// ---------------------------------------------------------------------------
// 2. Opcode 41 Blind: Counter, Stripe Count, Origin & Timing
// ---------------------------------------------------------------------------

test('Opcode 41 Blind: finishes at type+1, resumes next tick; draws showH/20 stripes from showY', () => {
  // Type 5: counter = 5, runs 5 + 1 = 6 ticks.
  const s = synthSession(synthMap({ funcs: ['', '2905'] }), { 0: { w: 240, h: 206 } });
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'mapEffect');
  const fx = s.snapshot().mapEffect;
  assert.equal(fx.kind, 'blind');
  assert.equal(fx.type, 5);
  assert.equal(fx.counter, 5);
  assert.equal(fx.step, 4); // 20 / 5 = 4
  assertMapEffectCompletion(s, 5);

  // Approved ROP1-B13 (S04-02): drawMap 0x4fd40..0x4fd64 (literal 0x66666667 at
  // 0x5048c) draws trunc(showH/20) stripes and leaves the remainder bare.
  // The port covers every row: Math.ceil(206/20) = 11. At this h=12 step the
  // last stripe is the 6px remainder [0, 297, 240, 6].
  const ctx = createRasterContext(240, 400, [200, 200, 200]);
  const host = createMockRenderer(ctx);
  host.paintMapEffect({
    kind: 'blind', type: 5, mode: 1, counter: 2, total: 5, step: 4,
    showX: 0, showY: 97, showW: 240, showH: 206,
  });
  assert.equal(ctx.fills.length, 11, 'must draw 11 stripes so the 206-tall room is fully covered');
  for (let i = 0; i < 10; i++) {
    assert.deepEqual(
      [ctx.fills[i].x, ctx.fills[i].y, ctx.fills[i].w, ctx.fills[i].h],
      [0, 97 + i * 20, 240, 12],
      `stripe ${i} must start at y=${97 + i * 20}`,
    );
  }
  assert.deepEqual(
    [ctx.fills[10].x, ctx.fills[10].y, ctx.fills[10].w, ctx.fills[10].h],
    [0, 297, 240, 6],
    'last stripe covers the showH%20 remainder',
  );
  // Letterbox bands must remain untouched
  assert.deepEqual(ctx.getPixel(120, 70), [200, 200, 200], 'top letterbox band untouched by blind');
  assert.deepEqual(ctx.getPixel(120, 320), [200, 200, 200], 'bottom letterbox band untouched by blind');
});

// ---------------------------------------------------------------------------
// 3. Opcode 48 Flash: Count+1 Ticks, Final Blink at Counter 0, Show Box Fill
// ---------------------------------------------------------------------------

test('Opcode 48 Flash: finishes at count+1, resumes next tick; even counters including 0 fill show box', () => {
  // 48(203): mode 2 (red), count 3. Native spans 3 + 1 = 4 ticks.
  const s = synthSession(synthMap({ funcs: ['', '30cb'] }), { 0: { w: 240, h: 206 } });
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'mapEffect');
  const fx = s.snapshot().mapEffect;
  assert.equal(fx.kind, 'flash');
  assert.equal(fx.type, 3);
  assert.equal(fx.counter, 3);
  assertMapEffectCompletion(s, 3);

  // Rendering: counter 2 and counter 0 must draw; counter 3 and 1 skip.
  const ctxEven = createRasterContext(240, 400, [100, 100, 100]);
  const hostEven = createMockRenderer(ctxEven);
  hostEven.paintMapEffect({
    kind: 'flash', mode: 1, counter: 0, total: 3,
    showX: 0, showY: 97, showW: 240, showH: 206,
  });
  assert.equal(ctxEven.fills.length, 1, 'counter 0 must draw final blink');
  assert.deepEqual(
    [ctxEven.fills[0].x, ctxEven.fills[0].y, ctxEven.fills[0].w, ctxEven.fills[0].h],
    [0, 97, 240, 206],
    'flash must fill show box (0, 97, 240, 206), not play rect',
  );
  // Check letterbox bands untouched
  assert.deepEqual(ctxEven.getPixel(120, 70), [100, 100, 100]);
  assert.deepEqual(ctxEven.getPixel(120, 320), [100, 100, 100]);

  // Odd counter skips
  const ctxOdd = createRasterContext(240, 400);
  const hostOdd = createMockRenderer(ctxOdd);
  hostOdd.paintMapEffect({
    kind: 'flash', mode: 1, counter: 3, total: 3,
    showX: 0, showY: 97, showW: 240, showH: 206,
  });
  assert.equal(ctxOdd.fills.length, 0, 'odd counter must skip');
});

// ---------------------------------------------------------------------------
// 4. Opcode 44 Screen Alpha: Floor Operand Honoured, No Force-Restart
// ---------------------------------------------------------------------------

test('Opcode 44: honours 5th operand (floor) and stops at floor without fading to 0', () => {
  // 44(0, 50, 50, 61, 155): 2c 00 32 32 3d 9b. Stops at floor 155.
  const s = synthSession(synthMap({ funcs: ['', '2c0032323d9b'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'fade44');
  ticksWhile(s, 'fade44');
  const snap = s.snapshot();
  assert.equal(snap.alpha, 155, 'alpha must settle at floor 155, NOT 0');
  assert.deepEqual(snap.screenColor, { r: 50, g: 50, b: 61 });
});

test('Opcode 44: does not force-restart alpha to 254/1 when chained (monotonically darkens without flashing)', () => {
  // Sequence of two opcode 44s:
  // 1. 44(0, 50, 50, 61, 225): 2c 00 32 32 3d e1 -> stops at 225.
  // 2. 44(0, 50, 50, 61, 185): 2c 00 32 32 3d b9 -> continues from 225 down to 185 without jumping to 254.
  const hex = '2c0032323de1' + '2c0032323db9';
  const s = synthSession(synthMap({ funcs: ['', hex] }));
  s.loadMap(900);
  const alphas = [];
  while (s.snapshot().wait === 'fade44') {
    alphas.push(s.snapshot().alpha);
    s.tick();
  }
  // Approved ROP1-B251 (S09-01): direction 0 starts the disabled -1 at the
  // 254 endpoint, so the first two frames are 254 -> 249 (not -1 -> floor225);
  // the enabled chain is monotonic thereafter.
  assert.deepEqual(alphas.slice(0, 2), [254, 249]);
  // The enabled alphas must be monotonically non-increasing (225 -> ... -> 185).
  // In the old bug, between the two op44s it would jump from 225 back to 254!
  for (let i = 2; i < alphas.length; i++) {
    assert.ok(
      alphas[i] <= alphas[i - 1],
      `chained op44 must monotonically decrease: ${alphas[i - 1]} -> ${alphas[i]} (saw ${alphas.join(',')})`,
    );
  }
  // Check that intermediate 225 was hit and final 185 was reached
  assert.ok(alphas.includes(225), 'must hit intermediate floor 225');
  assert.equal(alphas[alphas.length - 1], 185, 'must settle at final floor 185');
  assert.equal(s.snapshot().alpha, 185);
});

// ---------------------------------------------------------------------------
// 5. Opcode 46: 46(1) Resets Overlay Color to Black, Non-1 Clears
// ---------------------------------------------------------------------------

test('Opcode 46: 46(1) forces screenColor to (0,0,0) and alpha to 0; non-1 clears without error', () => {
  // Set screenColor to red first via op44, then 46(1) must force black.
  const s = synthSession(synthMap({ funcs: ['', '2c00ff000000' + '2e01'] }));
  s.loadMap(900);
  ticksWhile(s, 'fade44');
  s.tick(); // execute 46(1)
  assert.equal(s.snapshot().black, true);
  assert.equal(s.snapshot().alpha, 0);
  assert.deepEqual(s.snapshot().screenColor, { r: 0, g: 0, b: 0 }, '46(1) must reset screenColor to black');

  // Test operand 2 (non-1): native treats as clear (-1) without error.
  const s2 = synthSession(synthMap({ funcs: ['', '2e02'] }));
  s2.loadMap(900);
  s2.tick();
  assert.equal(s2.snapshot().black, false);
  assert.equal(s2.snapshot().alpha, -1);
});

// ---------------------------------------------------------------------------
// 6. Opcode 0 Focus Object: Camera Smooth Scroll Only, NO Iris
// ---------------------------------------------------------------------------

test('Opcode 0: smoothly scrolls camera to object coordinates without creating focus iris or hold', () => {
  // Map 12 chunk 19: 0(85, 66) -> 00 55 42.
  // Native Map_setFocusObject 0x4f3cc calls setSmoothCamera (camera state 1).
  // No iris mask, no hold counter, no persistent spotlight.
  const s = synthSession(synthMap({ funcs: ['', '005542'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'camera', 'wait must be camera, NOT focus');
  assert.equal(s.snapshot().focus, null, 'no focus state machine created');
  ticksWhile(s, 'camera');
  const snap = s.snapshot();
  assert.equal(snap.status, 'done');
  assert.equal(snap.focus, null, 'no persistent spotlight created');
});

// ---------------------------------------------------------------------------
// 7. Opcode 3 Direct Focus: 12 Ticks Total (2 Ticks Camera + 10 Ticks Iris)
// ---------------------------------------------------------------------------

test('Opcode 3 direct mode: runs 2-tick camera delay then 10-tick closing iris to spot (12 ticks total)', () => {
  // 3(1, 100, 60): 03 01 64 00 3c 00.
  const s = synthSession(synthMap({ funcs: ['', '030164003c00'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'focus');
  assert.equal(s.snapshot().focus.phase, 'direct');
  assert.equal(s.snapshot().focus.counter, 2);
  assert.equal(focusRadiusFor(s.snapshot().focus), null, 'phase direct has no iris mask');

  // Tick 1: counter 2 -> 1
  s.tick();
  assert.equal(s.snapshot().focus.phase, 'direct');
  assert.equal(s.snapshot().focus.counter, 1);

  // Tick 2: counter 1 -> 0, promotes to hold with counter 10
  s.tick();
  assert.equal(s.snapshot().focus.phase, 'hold');
  assert.equal(s.snapshot().focus.counter, 10);
  assert.equal(focusRadiusFor(s.snapshot().focus), 260, 'closing iris starts at radius 260');

  // Drain remaining 10 ticks
  let holdTicks = 0;
  while (s.snapshot().wait === 'focus') {
    s.tick();
    holdTicks++;
  }
  assert.equal(holdTicks, 10, 'hold phase must run exactly 10 ticks');
  assert.equal(s.snapshot().focus.phase, 'spot');
  assert.equal(focusRadiusFor(s.snapshot().focus), 60, 'terminal spot has radius 60');
});
