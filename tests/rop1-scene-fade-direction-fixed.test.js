/**
 * RoP1 Scene Transition Fade & Cover Direction Verification
 *
 * Proves that on scene transitions:
 * 1. Opcode 45 (Map Cover):
 *    - CoverOut (room exit, native camera state 5, Map_SetEffCoverOut 0x4e8d4):
 *      Wipes black over the scene: mean luminance falls monotonically to 0, mode colour becomes black (#000000).
 *    - CoverIn (room entry, native camera state 6, Map_SetEffCoverIn 0x4e834):
 *      Uncovers black from the scene: starts at 0 luminance, rises monotonically to full scene luminance.
 * 2. Opcode 41 (Map Blind):
 *    - BlindOut (room exit, mode 1, native camera state 7, Map_setBlind 0x4e748):
 *      Black stripes grow 0 -> 20px, darkening the screen to black.
 *    - BlindIn (room entry, mode 0, native camera state 8):
 *      Black stripes shrink 20 -> 0px, revealing the scene from black.
 * 3. Opcode 47 (Screen Fade) & Map Transition Boundary:
 *    - Exit fade (47(1, duration), EventMgr_setScreenFade 0x355bc kind 1):
 *      _screenAlpha steps 254 -> 0, overlay opacity 0 -> 1.0, luminance falls to 0.
 *    - Map transition (op 25 -> loader7 -> enterMap):
 *      Retirement and loader Process hold the prior picture. Map initialization
 *      clears the overlay (alpha -1), then C0 and that frame's destination Render
 *      run separately; entries without 47(0)/46(0) rely on the initialization clear.
 *    - Entry fade (47(0, duration), EventMgr_setScreenFade 0x355bc kind 0):
 *      _screenAlpha steps 1 -> 255, overlay opacity 1.0 -> 0, luminance rises to scene luminance.
 *
 * HARD RULE: Never opens/views images. Evaluates per-frame pixel statistics (mean luminance, mode colour).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer } from '../src/render/renderer.js';
import { GameSession } from '../src/game/vm.js';
import { overlayForSnapshot, LOGICAL_WIDTH, LOGICAL_HEIGHT } from '../src/render/scene.js';

/**
 * Software rasterizer for pixel statistics on a 240x400 canvas buffer.
 * Renders rects and opacity to compute true pixel statistics:
 * - mean luminance (ITU-R BT.709: 0.2126*R + 0.7152*G + 0.0722*B)
 * - mode colour (most common pixel hex)
 */
function createRasterContext(width = LOGICAL_WIDTH, height = LOGICAL_HEIGHT, baseColor = [180, 180, 180]) {
  // Base scene buffer filled with a known scene luminance (~180)
  const totalPixels = width * height;
  const rBuf = new Uint8Array(totalPixels).fill(baseColor[0]);
  const gBuf = new Uint8Array(totalPixels).fill(baseColor[1]);
  const bBuf = new Uint8Array(totalPixels).fill(baseColor[2]);

  const fills = [];
  let currentFillStyle = '#000';
  let currentGlobalAlpha = 1;

  const parseColor = (style) => {
    if (style === '#000' || style === '#000000') return [0, 0, 0];
    if (style === '#fff' || style === '#ffffff') return [255, 255, 255];
    const m = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(style);
    if (m) return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
    return [0, 0, 0];
  };

  const ctx = {
    canvas: { width, height },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
        const src = (y + row) * width + x + col, dst = (row * w + col) * 4;
        data.set([rBuf[src], gBuf[src], bBuf[src], 255], dst);
      }
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++) for (let col = 0; col < image.width; col++) {
        const dst = (y + row) * width + x + col, src = (row * image.width + col) * 4;
        rBuf[dst] = image.data[src]; gBuf[dst] = image.data[src + 1]; bBuf[dst] = image.data[src + 2];
      }
    },
    fillStyle: '#000',
    globalAlpha: 1,
    fillRect(x, y, w, h) {
      fills.push({ style: ctx.fillStyle, alpha: ctx.globalAlpha, x, y, w, h });
      const [cr, cg, cb] = parseColor(ctx.fillStyle);
      const alpha = ctx.globalAlpha;
      const x0 = Math.max(0, Math.min(width, Math.round(x)));
      const y0 = Math.max(0, Math.min(height, Math.round(y)));
      const x1 = Math.max(0, Math.min(width, Math.round(x + w)));
      const y1 = Math.max(0, Math.min(height, Math.round(y + h)));
      for (let py = y0; py < y1; py++) {
        const row = py * width;
        for (let px = x0; px < x1; px++) {
          const idx = row + px;
          rBuf[idx] = Math.round(rBuf[idx] * (1 - alpha) + cr * alpha);
          gBuf[idx] = Math.round(gBuf[idx] * (1 - alpha) + cg * alpha);
          bBuf[idx] = Math.round(bBuf[idx] * (1 - alpha) + cb * alpha);
        }
      }
    },
    getPixelStats(rect = null) {
      const rx0 = rect ? rect.x : 0;
      const ry0 = rect ? rect.y : 0;
      const rx1 = rect ? rect.x + rect.w : width;
      const ry1 = rect ? rect.y + rect.h : height;
      const regionPixels = (rx1 - rx0) * (ry1 - ry0);
      let sumL = 0;
      const counts = Object.create(null);
      let maxCount = 0;
      let mode = '#000000';
      for (let py = ry0; py < ry1; py++) {
        const row = py * width;
        for (let px = rx0; px < rx1; px++) {
          const idx = row + px;
          const r = rBuf[idx];
          const g = gBuf[idx];
          const b = bBuf[idx];
          const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          sumL += l;
          const hex = `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
          const c = (counts[hex] || 0) + 1;
          counts[hex] = c;
          if (c > maxCount) {
            maxCount = c;
            mode = hex;
          }
        }
      }
      return {
        meanL: sumL / regionPixels,
        modeColor: mode,
        fills: [...fills],
      };
    },
  };
  return ctx;
}

const VIEWPORT_RECT = { x: 0, y: 52, w: 240, h: 296 };

const createMockRenderer = (ctx) => {
  const host = Object.create(Renderer.prototype);
  host.ctx = ctx;
  return host;
};

// ---------------------------------------------------------------------------
// 1. Opcode 45 (Map Cover) Direction Tests
// ---------------------------------------------------------------------------

test('Opcode 45 CoverOut (scene exit) darkens to black monotonically', () => {
  const total = 10;
  const luminances = [];
  const modes = [];

  for (let counter = total; counter >= 0; counter--) {
    const ctx = createRasterContext(LOGICAL_WIDTH, LOGICAL_HEIGHT, [200, 200, 200]);
    const host = createMockRenderer(ctx);
    host.paintMapEffect({ kind: 'coverOut', type: 10, speed: 1, counter, total });
    const stats = ctx.getPixelStats(VIEWPORT_RECT);
    luminances.push(stats.meanL);
    modes.push(stats.modeColor);
  }

  // Frame 0 (counter 10, progress 0): full scene visible
  assert.ok(luminances[0] > 150, `initial luminance should be bright: ${luminances[0]}`);

  // Must monotonically decrease as the black cover wipes in
  for (let i = 1; i < luminances.length; i++) {
    assert.ok(
      luminances[i] <= luminances[i - 1],
      `CoverOut luminance must fall monotonically: frame ${i - 1}=${luminances[i - 1]} -> frame ${i}=${luminances[i]}`,
    );
  }

  // Final frame (counter 0, progress 10): fully covered in black
  const finalL = luminances[luminances.length - 1];
  const finalMode = modes[modes.length - 1];
  assert.ok(finalL < 5, `final luminance inside viewport must be dark: ${finalL}`);
  assert.equal(finalMode, '#000000', 'mode colour at end of CoverOut must be black');
});

test('Opcode 45 CoverIn (scene entry) lightens to scene monotonically', () => {
  const total = 10;
  const luminances = [];
  const modes = [];

  for (let counter = total; counter >= 0; counter--) {
    const ctx = createRasterContext(LOGICAL_WIDTH, LOGICAL_HEIGHT, [200, 200, 200]);
    const host = createMockRenderer(ctx);
    host.paintMapEffect({ kind: 'coverIn', type: 10, speed: 1, counter, total });
    const stats = ctx.getPixelStats(VIEWPORT_RECT);
    luminances.push(stats.meanL);
    modes.push(stats.modeColor);
  }

  // Frame 0 (counter 10, progress 0): fully covered in black
  assert.ok(luminances[0] < 5, `initial CoverIn luminance must be dark: ${luminances[0]}`);
  assert.equal(modes[0], '#000000', 'initial mode colour of CoverIn must be black');

  // Must monotonically increase as the black cover uncovers
  for (let i = 1; i < luminances.length; i++) {
    assert.ok(
      luminances[i] >= luminances[i - 1],
      `CoverIn luminance must rise monotonically: frame ${i - 1}=${luminances[i - 1]} -> frame ${i}=${luminances[i]}`,
    );
  }

  // Final frame (counter 0, progress 10): fully uncovered/clear scene
  const finalL = luminances[luminances.length - 1];
  assert.ok(finalL > 150, `final luminance must be bright: ${finalL}`);
});

test('Opcode 45 scene transition sequence: Exit darkens -> Entry lightens (no inversion)', () => {
  const total = 5;
  const transitionLuminances = [];

  // 1. Room exit with coverOut
  for (let c = total; c >= 0; c--) {
    const ctx = createRasterContext(LOGICAL_WIDTH, LOGICAL_HEIGHT, [180, 180, 180]);
    const host = createMockRenderer(ctx);
    host.paintMapEffect({ kind: 'coverOut', type: 5, speed: 2, counter: c, total });
    transitionLuminances.push({ phase: 'exit', counter: c, meanL: ctx.getPixelStats(VIEWPORT_RECT).meanL });
  }

  // 2. Room entry with coverIn
  for (let c = total; c >= 0; c--) {
    const ctx = createRasterContext(LOGICAL_WIDTH, LOGICAL_HEIGHT, [180, 180, 180]);
    const host = createMockRenderer(ctx);
    host.paintMapEffect({ kind: 'coverIn', type: 5, speed: 2, counter: c, total });
    transitionLuminances.push({ phase: 'entry', counter: c, meanL: ctx.getPixelStats(VIEWPORT_RECT).meanL });
  }

  const exitL = transitionLuminances.filter((e) => e.phase === 'exit').map((e) => e.meanL);
  const entryL = transitionLuminances.filter((e) => e.phase === 'entry').map((e) => e.meanL);

  // Exit: bright -> dark
  assert.ok(exitL[0] > exitL[exitL.length - 1], 'exit must go from bright to dark');
  // Entry: dark -> bright
  assert.ok(entryL[0] < entryL[entryL.length - 1], 'entry must go from dark to bright');
  // Boundary: end of exit and start of entry are both at minimum luminance
  assert.ok(exitL[exitL.length - 1] < 5, 'exit ends in black');
  assert.ok(entryL[0] < 5, 'entry starts in black');
});

// ---------------------------------------------------------------------------
// 2. Opcode 41 (Map Blind) Direction Tests
// ---------------------------------------------------------------------------

test('Opcode 41 BlindOut (mode 1) darkens; BlindIn (mode 0) lightens', () => {
  const total = 20;

  // BlindOut (leaving room): stripes grow 0 -> 20px
  const outL = [];
  for (let counter = total; counter >= 0; counter--) {
    const ctx = createRasterContext(LOGICAL_WIDTH, LOGICAL_HEIGHT, [200, 200, 200]);
    const host = createMockRenderer(ctx);
    host.paintMapEffect({ kind: 'blind', mode: 1, type: 2, counter, total });
    outL.push(ctx.getPixelStats(VIEWPORT_RECT).meanL);
  }
  assert.ok(outL[0] > outL[outL.length - 1], 'BlindOut must darken: initial > final');
  for (let i = 1; i < outL.length; i++) {
    assert.ok(outL[i] <= outL[i - 1], `BlindOut must decrease monotonically: ${outL[i - 1]} -> ${outL[i]}`);
  }

  // BlindIn (entering room): stripes shrink 20 -> 0px
  const inL = [];
  for (let counter = total; counter >= 0; counter--) {
    const ctx = createRasterContext(LOGICAL_WIDTH, LOGICAL_HEIGHT, [200, 200, 200]);
    const host = createMockRenderer(ctx);
    host.paintMapEffect({ kind: 'blind', mode: 0, type: 2, counter, total });
    inL.push(ctx.getPixelStats(VIEWPORT_RECT).meanL);
  }
  assert.ok(inL[0] < inL[inL.length - 1], 'BlindIn must lighten: initial < final');
  for (let i = 1; i < inL.length; i++) {
    assert.ok(inL[i] >= inL[i - 1], `BlindIn must increase monotonically: ${inL[i - 1]} -> ${inL[i]}`);
  }
});

// ---------------------------------------------------------------------------
// 3. Opcode 47 Screen Fade & Black Hold Across enterMap Tests
// ---------------------------------------------------------------------------

test('Opcode 47 exit fade darkens to black, boundary holds black, entry fade lightens to clear', () => {
  function synthMap({ id = 10, conds = ['01'], funcs = [''], imageId = 0 } = {}) {
    return {
      id, imageId, doors: [],
      conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
      functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
      strings: { entries: [] },
    };
  }

  // Map 10: exit chunk runs 47(1, 5) then 25(11)
  // Map 11: entry chunk runs 47(0, 5)
  const map10 = synthMap({ id: 10, funcs: ['', '2f0105190b'] }); // 47(1,5), 25(11)
  const map11 = synthMap({ id: 11, conds: ['01'], funcs: ['', '2f0005'] }); // 47(0,5)

  const session = new GameSession({
    mapsJson: { maps: [map10, map11] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });

  session.loadMap(10);
  assert.equal(session.snapshot().wait, 'fade');

  const transitionLog = [];
  let paintedContext = null;

  function recordFrame(tag, { paint = true } = {}) {
    const snap = session.snapshot();
    const ov = overlayForSnapshot(snap);
    if (paint) {
      paintedContext = createRasterContext(LOGICAL_WIDTH, LOGICAL_HEIGHT, [200, 200, 200]);
      if (ov && ov.opacity > 0) {
        paintedContext.globalAlpha = Math.min(1, Math.max(0, ov.opacity));
        paintedContext.fillStyle = ov.color || '#000';
        paintedContext.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      }
    }
    assert.ok(paintedContext, 'a no-paint boundary must retain an actual preceding raster');
    const stats = paintedContext.getPixelStats();
    transitionLog.push({
      tag,
      painted: paint,
      mapId: snap.mapId,
      wait: snap.wait,
      alpha: snap.alpha,
      opacity: ov?.opacity ?? 0,
      meanL: stats.meanL,
      modeColor: stats.modeColor,
    });
  }

  // Step through map 10 fade out, stopping at retirement rather than
  // conflating it with the next tick's destination Process + Render.
  let step = 0;
  while (session.snapshot().wait !== 'loader') {
    assert.ok(step < 100, 'exit must reach its bounded loader handoff');
    assert.equal(session.snapshot().mapId, 10);
    recordFrame(`step-${step++}`);
    session.tick();
  }
  recordFrame('loader-retired-no-paint', { paint: false });
  assert.deepEqual(session.snapshot().pendingLoader, {
    kind: 7, reason: 'event-map', originMapId: 10, targetMapId: 11,
  });

  // Observe the real initializer inside the public tick: LoadFrame_Process
  // has run C0, but the same frame's EventMgr_Render has not yet serviced
  // its new fade. This read-only observer does not replace the initializer.
  const enterMap = session.enterMap;
  session.enterMap = function (...args) {
    const result = enterMap.apply(this, args);
    assert.equal(this.mapId, 11);
    recordFrame('loader-process-C0-no-paint', { paint: false });
    return result;
  };
  try { session.tick(); } finally { session.enterMap = enterMap; }
  recordFrame('destination-first-render');

  // Step through map 11 fade in
  while (session.snapshot().wait === 'fade' || session.snapshot().wait === 'yield') {
    assert.ok(step < 100, 'entry fade must finish');
    session.tick();
    recordFrame(`step-${step++}`);
  }
  recordFrame(`final-step-${step++}`);

  // 1. Verify exit fade: mean luminance falls monotonically to 0, alpha reaches 0
  const exitFrames = transitionLog.filter((f) => f.mapId === 10 && f.painted);
  assert.ok(exitFrames.length >= 3, 'exit fade must take several ticks');
  for (let i = 1; i < exitFrames.length; i++) {
    assert.ok(
      exitFrames[i].meanL <= exitFrames[i - 1].meanL,
      `exit fade luminance must fall monotonically: ${exitFrames[i - 1].meanL} -> ${exitFrames[i].meanL}`,
    );
    assert.ok(
      exitFrames[i].alpha <= exitFrames[i - 1].alpha,
      `exit fade alpha must decrease: ${exitFrames[i - 1].alpha} -> ${exitFrames[i].alpha}`,
    );
  }
  const lastExit = exitFrames[exitFrames.length - 1];
  assert.equal(lastExit.alpha, 0, 'exit fade must reach alpha 0 (black)');
  assert.equal(lastExit.meanL, 0, 'exit fade must reach 0 luminance (black)');

  // 2. Original owner stages (map0/map8/map50 native traces): retirement
  // Render and following loader Process do not paint. C0 may change the
  // alpha state while the previous black raster remains held. The first
  // destination Render then ticks its new wait once; it is NOT the hold.
  const retired = transitionLog.find(f => f.tag === 'loader-retired-no-paint');
  assert.deepEqual([retired.mapId, retired.wait, retired.alpha, retired.meanL], [10, 'loader', 0, 0]);
  const initialized = transitionLog.find(f => f.tag === 'loader-process-C0-no-paint');
  assert.deepEqual([initialized.mapId, initialized.wait, initialized.alpha, initialized.meanL], [11, 'fade', 1, 0]);
  const firstDestination = transitionLog.find(f => f.tag === 'destination-first-render');
  assert.equal(firstDestination.alpha, 13, 'C0 alpha1 + first Render step trunc(255 / (5*4))=12');
  assert.ok(firstDestination.meanL > 0, 'first destination Render starts revealing the new scene');

  // 3. Verify entry fade: mean luminance rises monotonically to ~200, alpha reaches 255
  const entryFrames = transitionLog.filter((f) => f.mapId === 11 && f.painted);
  assert.ok(entryFrames.length >= 3, 'entry fade must take several ticks');
  for (let i = 1; i < entryFrames.length; i++) {
    assert.ok(
      entryFrames[i].meanL >= entryFrames[i - 1].meanL,
      `entry fade luminance must rise monotonically: ${entryFrames[i - 1].meanL} -> ${entryFrames[i].meanL}`,
    );
    assert.ok(
      entryFrames[i].alpha >= entryFrames[i - 1].alpha,
      `entry fade alpha must increase: ${entryFrames[i - 1].alpha} -> ${entryFrames[i].alpha}`,
    );
  }
  const finalFrame = transitionLog[transitionLog.length - 1];
  assert.equal(finalFrame.alpha, 255, 'entry fade must reach alpha 255 (clear)');
  assert.ok(finalFrame.meanL > 150, 'final frame must be fully clear and bright');
});
