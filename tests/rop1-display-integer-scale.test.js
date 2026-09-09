import test from 'node:test';
import assert from 'node:assert/strict';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';

// libmidas_bridge.so 0x1a9e34..0x1a9ed0: scale = min(W/240, H/400) (fdiv
// 0x1a9e64/0x1a9e74, fcsel 0x1a9e7c); float letterbox margins (fmadd
// 0x1a9e88/0x1a9e98, fmul 0x1a9ea0/0x1a9ea4) are converted with FCVTZU to
// unsigned integers (0x1a9eb8/0x1a9ec0) and passed as nativeInitDisplay
// arguments 8 and 9. Java_co_kr_eamobile_CletEntry_nativeInitDisplay 0x65734
// forwards them to MIDASKernelManager::setTargetDisplayInfo 0x68378
// (+0x648/+0x64c), createTextures 0x68d28 passes them as the Texture2D
// constructor's integer margin arguments, and Texture2D::Texture2D 0x699fc
// converts them with __aeabi_i2f (0x69a70..0x69a80) into the GL_NEAREST
// screen quad (filter 9728.0 selected at 0x68d58..0x68d6c). Emulating the
// bridge + guest constructor gives e.g. 1281x800 quad x [400, 880) and
// 720x1257 quad y [29, 1229) in GL coordinates (drawY 28 top-down).
// S22-01: the port must truncate the shared B85 draw/touch margin to that
// integer the same way, so at integer scales every logical pixel covers
// exactly scale x scale device pixels and no pixel centre sits on a texel
// boundary.

// width, height, scale, drawX, drawY, vertices (native Texture2D quad).
const ODD_SPARE = [
  [1281, 800, 2, 400, 0, [400, 0, 880, 0, 400, 800, 880, 800]],
  [720, 1257, 3, 0, 28, [0, 29, 720, 29, 0, 1229, 720, 1229]],
  [721, 1200, 3, 0, 0, [0, 0, 720, 0, 0, 1200, 720, 1200]],
  [1441, 2400, 6, 0, 0, [0, 0, 1440, 0, 0, 2400, 1440, 2400]],
];

// Even spare: truncation is a no-op, so draw and touch stay as they were.
const EVEN_SPARE = [
  [1280, 800, 2, 400, 0, [400, 0, 880, 0, 400, 800, 880, 800]],
  [720, 1258, 3, 0, 29, [0, 29, 720, 29, 0, 1229, 720, 1229]],
];

function checkIntegerScale(rows) {
  for (const [width, height, scale, drawX, drawY, vertices] of rows) {
    const geometry = rop1DisplayGeometry(width, height);
    assert.equal(geometry.scale, scale, `${width}x${height} scale`);
    assert.equal(geometry.drawX, drawX, `${width}x${height} drawX`);
    assert.equal(geometry.drawY, drawY, `${width}x${height} drawY`);
    assert.deepEqual([...geometry.vertices], vertices, `${width}x${height} vertices`);
    // GL_NEAREST sampling of the uploaded quad: every device pixel centre
    // lands strictly inside one logical column/row, each scale px wide.
    for (let c = 0; c < 240; c++) {
      for (let k = 0; k < scale; k++) {
        const px = drawX + c * scale + k;
        const logical = Math.floor((px + 0.5 - drawX) / scale);
        assert.equal(logical, c, `${width}x${height} col ${c} px ${px}`);
      }
    }
    for (let r = 0; r < 400; r++) {
      for (let k = 0; k < scale; k++) {
        const py = drawY + r * scale + k;
        const logical = Math.floor((py + 0.5 - drawY) / scale);
        assert.equal(logical, r, `${width}x${height} row ${r} py ${py}`);
      }
    }
    // rop1DisplayPoint maps every device pixel of a drawn column/row to
    // that column/row (the B85 shared-margin alignment).
    const rect = { left: 0, top: 0, width, height };
    for (let c = 0; c < 240; c++) {
      for (let k = 0; k < scale; k++) {
        const px = drawX + c * scale + k;
        assert.equal(rop1DisplayPoint({ clientX: px, clientY: drawY }, geometry, rect, 1).x, c,
          `${width}x${height} touch col ${c} px ${px}`);
      }
    }
    for (let r = 0; r < 400; r++) {
      for (let k = 0; k < scale; k++) {
        const py = drawY + r * scale + k;
        assert.equal(rop1DisplayPoint({ clientX: drawX, clientY: py }, geometry, rect, 1).y, r,
          `${width}x${height} touch row ${r} py ${py}`);
      }
    }
  }
}

test('S22-01 odd-spare integer scale draws uniform columns and touch matches the drawn pixel', () => {
  checkIntegerScale(ODD_SPARE);
});

test('S22-01 even-spare integer scale is unchanged', () => {
  checkIntegerScale(EVEN_SPARE);
  assert.equal(rop1DisplayGeometry(1280, 800).marginX, 400);
  assert.equal(rop1DisplayGeometry(1280, 800).drawX, 400);
  assert.equal(rop1DisplayGeometry(720, 1258).marginY, 29);
  assert.equal(rop1DisplayGeometry(720, 1258).drawY, 29);
});
