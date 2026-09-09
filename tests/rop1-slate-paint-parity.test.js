import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { HOST_NAMES, loadMiniExitModules, createMiniExitHost } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { createRasterMiniEnvironment } from '../tools/rop-audit/rop1-ui-cpu-audit.mjs';

// Controller readiness is deferred when waitForNativeArt is active (a79e503cf);
// createMiniExitHost in tools/rop-audit/rop1-mini-exit-fast-audit.mjs dynamically asserts readiness.
test('slate picture survives background repaint on the next unchanged scheduler frame', async () => {
  const root = resolve(import.meta.dirname, '..'), m = await loadMiniExitModules(root);
  const host = extractHostFunctions(readFileSync(resolve(root, 'src/app.js'), 'utf8'), HOST_NAMES);
  const env = createRasterMiniEnvironment(root); let h;
  try {
    h = createMiniExitHost(host, m, env, 3, { beforeMount(c) {
      c.childItems = name => m.assets.groupChildren(m.manifest, name).map(i => ({ url: i.src, format: i.format })); c.sprites = m.sprites;
    } });
    await env.raster.settle(); h.advanceFrame(0); h.click('확인');
    const c = h.walk(e => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400);
    assert.equal(c.length, 1); const ctx = c[0].getContext('2d');
    const pixels = () => Buffer.from(ctx.getImageData(0, 0, 240, 400).data);
    assert.equal(h.mounted.controller.routeKeyEvent({ key: 'ArrowLeft' }).handled, true);
    h.advanceFrame(55);
    h.mounted.controller.routeKeyUp({ key: 'ArrowLeft' });
    const snap = h.mounted.session.snapshot(), painted = pixels();
    for (let i = 0; i < 3; i++) {
      h.advanceFrame(55); assert.deepEqual(h.mounted.session.snapshot(), snap);
      assert.equal(pixels().equals(painted), true, 'same slate state must retain the picture after the background is cleared');
    }
  } finally { try { h?.close(); } finally { env.restore(); } }
});

test('lock IDs 5 and 6 paint their own room25 background, not ID4 room22', async () => {
  const root = resolve(import.meta.dirname, '..'), m = await loadMiniExitModules(root);
  const host = extractHostFunctions(readFileSync(resolve(root, 'src/app.js'), 'utf8'), HOST_NAMES), pictures = [];
  for (const id of [4, 5, 6]) {
    const env = createRasterMiniEnvironment(root); let h;
    try {
      h = createMiniExitHost(host, m, env, id, { beforeMount(c) {
        c.childItems = name => m.assets.groupChildren(m.manifest, name).map(i => ({ url: i.src, format: i.format })); c.sprites = m.sprites;
      } });
      await env.raster.settle(); h.click('확인'); h.advanceFrame(0);
      const c = h.walk(e => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400);
      assert.equal(c.length, 1);
      pictures.push(Buffer.from(c[0].getContext('2d').getImageData(0, 97, 58, 206).data));
    } finally { try { h?.close(); } finally { env.restore(); } }
  }
  assert.equal(pictures[0].equals(pictures[1]), false, 'room22 and room25 may not use the same picture');
  assert.equal(pictures[1].equals(pictures[2]), true, 'both room25 locks share the same room background');
});
