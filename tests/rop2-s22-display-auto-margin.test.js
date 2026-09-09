/** S22-04: Texture2D's automatic vertical centering for a two-pixel letterbox.
 *
 * Native (`libroomofprey2.arm32`):
 *  - MIDASKernelManager::createTextures @0x806f0 calls Texture2D::Texture2D
 *    @0x811e4 with the bridge width/height, its integer draw offsets and the
 *    float scale.
 *  - Texture2D::Texture2D @0x8125c..0x8130c computes
 *    spareH = f2iz(i2f(height) - scaledH); when the supplied Y is <= 0 and
 *    spareH >= 2 it stores spareH >> 1 as the effective vertical origin
 *    (0x812a0/0x8130c). The quad tail @0x81310..0x81378 then uses that origin:
 *    [x, height-y-scaledH, x+scaledW, ..., x, height-y, ...].
 *  - The Java touch projection keeps its own float margin; only the drawn quad
 *    moves.
 *
 * At 384x642 the bridge reports Y=0 (its margin rounds just below 1) while the
 * constructor's float32 scaledH is exactly 640 and spareH is 2, so the native
 * quad starts at physical Y=1 with one black row above and below.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

import { rop2DisplayGeometry } from '../src/render/rop1-display.js';

function nativeRows() {
  const child = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop2-display-native.py'], {
    cwd: new URL('..', import.meta.url), encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PYTHONPATH: '' }, timeout: 60000,
  });
  assert.equal(child.status, 0, child.stderr);
  return JSON.parse(child.stdout);
}

test('S22-04 rop2DisplayGeometry applies Texture2D autoMarginH when spareH >= 2', () => {
  for (const row of nativeRows()) {
    const geometry = rop2DisplayGeometry(row.width, row.height);
    assert.equal(geometry.scale, row.scale, `${row.width}x${row.height} bridge scale`);
    assert.equal(geometry.drawX, row.drawX, `${row.width}x${row.height} bridge drawX`);
    const effectiveY = row.drawY + row.autoH;
    assert.equal(geometry.drawY, effectiveY,
      `${row.width}x${row.height} effective vertical origin (autoMarginH 0x812a0/0x8130c)`);
    assert.deepEqual([...geometry.vertices], row.vertices,
      `${row.width}x${row.height} Texture2D quad 0x81310..0x81378`);
  }
});

test('S22-04 384x642 keeps the native two-row letterbox instead of the bridge zero origin', () => {
  const geometry = rop2DisplayGeometry(384, 642);
  assert.equal(geometry.drawY, 1);
  assert.deepEqual([...geometry.vertices], [0, 1, 384, 1, 0, 641, 384, 641]);
  // The Java touch margin stays the bridge float value, not the drawn origin.
  assert.equal(geometry.marginY, 1);
});
