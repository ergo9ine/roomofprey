import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { HOST_NAMES, loadMiniExitModules, createMiniExitDom, createMiniExitHost } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
test('actual mini host supplies original font and advances MainFrame only on its scheduled frame', async () => {
  const m = await loadMiniExitModules(root);
  const host = extractHostFunctions(readFileSync(resolve(root, 'src/app.js'), 'utf8'), HOST_NAMES);
  const env = createMiniExitDom(root), h = createMiniExitHost(host, m, env, 4);
  try {
    const assets = h.ctx.minigameAssets();
    assert.equal(assets.font, m.bitmapFont);
    assert.equal(typeof assets.font.drawGlyph, 'function');
    assert.equal(assets.frame(), 1, 'next outer Process advances before the initial mini render');
    h.mounted.controller.sync(); h.click('확인');
    assert.equal(assets.frame(), 1, 'input redraws do not advance MainFrame');
    h.advanceFrame(0); assert.equal(assets.frame(), 2);
    h.mounted.controller.setActive(false); h.advanceFrame(55);
    assert.equal(assets.frame(), 2, 'inactive controller does not advance MainFrame');
    h.mounted.controller.setActive(true);
    for (let i = 2; i < 1001; i++) h.advanceFrame(0);
    assert.equal(assets.frame(), 1001, 'native permits 1001 before wrapping');
    h.advanceFrame(0); assert.equal(assets.frame(), 0);
    h.advanceFrame(0); assert.equal(assets.frame(), 1);
    assert.equal(h.resolves.length, 0);
  } finally { h.close(); env.restore(); }
});
