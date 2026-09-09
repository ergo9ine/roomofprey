import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';
import { inputBrowser } from './helpers/rop1-s22-browser.js';

// libmidas_bridge 0x1a9e88..0x1a9ed0: FMADD, FMUL, FCVTZU, integer initDisplay args.
// Texture2D::Texture2D 0x69a70..0x69ad8: integer offsets -> float quad coordinates.
test('S22-01 physical draw and touch share one truncated integer margin', () => {
  const g = rop1DisplayGeometry(391, 845);
  assert.equal(g.scale, 1.6291667222976685);
  // S22-01: the bridge FCVTZU truncates the float margin 96.666 to 96; the
  // margin fields keep the DEX float margin (touch reference value only).
  assert.equal(g.drawY, 96);
  assert.equal(g.marginY, 96.66665649414062);
  assert.deepEqual([...g.vertices], [0, 97.33331298828125, 391, 97.33331298828125, 0, 749, 391, 749]);
  // Approved ROP1-B85: the drawing plane starts at the same truncated
  // integer origin the touch inverse uses, so (98-96)/1.629 lands in row 1
  // and a point above the origin clamps to row zero.
  assert.equal(rop1DisplayPoint({ clientX: 0, clientY: 98 }, g,
    { left: 0, top: 0, width: 391, height: 845 }).y, 1);
  assert.equal(rop1DisplayPoint({ clientX: 0, clientY: 97 }, g,
    { left: 0, top: 0, width: 391, height: 845 }).y, 0);
  const wide = rop1DisplayGeometry(845, 391);
  assert.equal(wide.drawX, 305);
  assert.equal(wide.marginX, 305.20001220703125);
  assert.equal(rop1DisplayGeometry(288, 600).drawY, 59);
});

test('S22-01 execute original host and guest instructions from the repository APK', () => {
  const child = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-display-native.py'], {
    cwd: new URL('..', import.meta.url), encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PYTHONPATH: '' }, timeout: 30000,
  });
  assert.equal(child.status, 0, child.stderr);
  for (const row of JSON.parse(child.stdout)) {
    const geometry = rop1DisplayGeometry(row.width, row.height);
    assert.equal(geometry.scale, row.scale);
    // S22-01: the APK truncates the draw offset (row.drawX/drawY) while its
    // Java touch origin keeps the float (touchGeometry.marginX/Y); the port
    // uses that truncated integer margin for both (B85 shared margin).
    assert.equal(geometry.drawX, row.drawX);
    assert.equal(geometry.drawY, row.drawY);
    assert.equal(geometry.marginX, row.touchGeometry.marginX);
    assert.equal(geometry.marginY, row.touchGeometry.marginY);
    assert.deepEqual([...geometry.vertices], row.vertices);
  }
});

test('S22-01 app.js mounts the drawing plane at the truncated integer margin after ordinary browser resize', async () => {
  await inputBrowser(async (page, errors) => {
    for (const [width, height] of [[391, 845], [288, 600], [845, 391]]) {
      await page.setViewportSize({ width, height });
      const origin = await page.evaluate(async ({ width, height }) => {
        const { rop1DisplayGeometry } = await import('/src/render/rop1-display.js');
        const geometry = rop1DisplayGeometry(width, height);
        return { left: geometry.drawX, top: geometry.drawY };
      }, { width, height });
      await page.waitForFunction(({ left, top }) => {
        const r = document.getElementById('game').getBoundingClientRect();
        return Math.abs(r.left - left) < 0.02 && Math.abs(r.top - top) < 0.02;
      }, origin);
    }
    assert.deepEqual(errors, []);
  });
});
