import test from 'node:test';
import assert from 'node:assert/strict';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';

// libmidas_bridge.so 0x1a9e34..0x1a9ed0: scale = min(W/240, H/400) (fdiv
// 0x1a9e64/0x1a9e74, fcsel 0x1a9e7c); the letterbox spare is one FMADD
// (0x1a9e88/0x1a9e98) of scale * -240/-400 + size, halved by FMUL
// (0x1a9ea0/0x1a9ea4) and truncated by FCVTZU (0x1a9eb8/0x1a9ec0) to unsigned
// integers passed as nativeInitDisplay arguments 8 and 9.
// Texture2D::Texture2D 0x699fc converts those integers with __aeabi_i2f
// (0x69a70..0x69a80) into the GL_NEAREST screen quad.
// Emulating the bridge FMADD/FMUL/FCVTZU and the Texture2D constructor
// at non-integer scales gives the fused offsets below: 408x700 drawY 9
// (fused half-spare 9.99999 truncates to 9, while the DEX-style
// fround(400*scale) margin is 10), 768x1600 drawY 159 (fused 159.99998)
// and 360x480 drawX 35 (fused 35.99999). The quad vertices are the executed
// guest constructor output for those integer origins.
// S22-01 review: the port must keep the DEX float margin as a reference
// value only and truncate the fused bridge margin for the shared quad and
// touch origin (B85). FixedRenderGeometry.touchX/Y DEX0x3c516..0x3c580 is
// retained as the approved exact rational projection from that origin.

// width, height, scale, drawX, drawY, vertices (native Texture2D quad).
const FRACTIONAL = [
  [408, 700, 1.7000000476837158, 0, 9, [0, 11, 408, 11, 0, 691, 408, 691]],
  [768, 1600, 3.200000047683716, 0, 159, [0, 161, 768, 161, 0, 1441, 768, 1441]],
  [360, 480, 1.2000000476837158, 35, 0, [35, -0.000030517578125, 323, -0.000030517578125, 35, 480, 323, 480]],
];

test('S22-01 review fused bridge offsets at fractional scales match the executed quad', () => {
  for (const [width, height, scale, drawX, drawY, vertices] of FRACTIONAL) {
    const geometry = rop1DisplayGeometry(width, height);
    assert.equal(geometry.scale, scale, `${width}x${height} scale`);
    assert.equal(geometry.drawX, drawX, `${width}x${height} drawX`);
    assert.equal(geometry.drawY, drawY, `${width}x${height} drawY`);
    assert.deepEqual([...geometry.vertices], vertices, `${width}x${height} vertices`);
  }
});

test('S22-01 review corrected shared-origin touch follows the fused drawY', () => {
  // Native drawY at 408x700 is 9, so physical y=11 is logical row 1.
  const geometry = rop1DisplayGeometry(408, 700);
  assert.equal(rop1DisplayPoint({ clientX: 100, clientY: 11 }, geometry,
    { left: 0, top: 0, width: 408, height: 700 }, 1).y, 1);
  // Native drawX at 360x480 is 35, so the quarter pixel x=36.25 is column 1.
  const wide = rop1DisplayGeometry(360, 480);
  assert.equal(rop1DisplayPoint({ clientX: 36.25, clientY: 0 }, wide,
    { left: 0, top: 0, width: 360, height: 480 }, 1).x, 1);
});

test('S22-01 review continuous quarter pixels use the single shared-origin quotient', () => {
  // libmidas_bridge display init 0x1a9e98 gives integer drawY 299 at
  // 1082x2402. The approved exact mapping is (434.25-299)*240/1082 = 30.
  const geometry = rop1DisplayGeometry(1082, 2402);
  assert.equal(geometry.drawY, 299);
  assert.equal((434.25 - 299) * 240 / 1082, 30);
  assert.equal(rop1DisplayPoint({ clientX: 100, clientY: 434.25 }, geometry,
    { left: 0, top: 0, width: 1082, height: 2402 }, 1).y, 30);
  // The companion quarter pixel at 845x391: (402.75-305)*400/391 = 100.
  const landscape = rop1DisplayGeometry(845, 391);
  assert.equal(landscape.drawX, 305);
  assert.equal((402.75 - 305) * 400 / 391, 100);
  assert.equal(rop1DisplayPoint({ clientX: 402.75, clientY: 0 }, landscape,
    { left: 0, top: 0, width: 845, height: 391 }, 1).x, 100);
});
