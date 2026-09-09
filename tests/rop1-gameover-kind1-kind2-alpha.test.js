// Saved original public GameOver_OnMsgOpen(1/2) frames. These are component
// RGB565 regressions, not earned-ending, Android RGBA, or whole-host claims.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadManifest, groupChildren } from '../src/resources/assets.js';
import { loadSprites } from '../src/resources/sprites.js';
import { Renderer } from '../src/render/renderer.js';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { gameOverPlan, paintGameOverPlan } from '../src/render/native-gameover.js';
import { stageAndCommitTerminalPlan } from '../src/ui/native-terminal-compositor.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const root = resolve(import.meta.dirname, '..');
const manifest = loadManifest(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'))));
const sprites = loadSprites(JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'))));
const word = ([r, g, b]) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
function frameHash(renderer) {
  const data = renderer.ctx.getImageData(0, 0, 240, 400).data, raw = Buffer.alloc(240 * 400 * 2);
  for (let p = 0; p < 240 * 400; p++) raw.writeUInt16LE(word(data.subarray(p * 4, p * 4 + 3)), p * 2);
  return createHash('sha256').update(raw).digest('hex');
}
async function fixture(kind, step, run) {
  const env = createSoftwareCanvas(root), owner = createNativeGameOver({ kind, rec1MaxFrames: 8 });
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));
    const names = kind === 1 ? ['rem0'] : ['rem1', 'rem2'], assets = {};
    for (const name of names) assets[name] = await Promise.all(groupChildren(manifest, `s/${name.toUpperCase()}`)
      .map(i => renderer.loadImage(i.src, i.format)));
    if (kind === 2) Object.assign(assets, { 'rec1-rem1': assets.rem1, 'rec1-rem2': assets.rem2 });
    await env.settle();
    let outcome;
    for (let i = 1; i <= step; i++) outcome = owner.step(i);
    assert.equal(outcome.drew, true);
    const plan = gameOverPlan(outcome.display, { rec1: sprites.get('s/REC1') });
    await run({ renderer, assets, plan, owner,
      pixel: (x, y) => word(renderer.ctx.getImageData(x, y, 1, 1).data) });
  } finally { owner.destroy(); env.restore(); }
}

// Native JSON SHA256: GO1 69987098a66ca4bab8ab5d550540e3c7387999cf4e8b7ddf74482629e796325a;
// GO2 4fdc40d54dc0d97bd70824e687346646e0d66c53bc7a80238281a9d4bfc4fd44.
// Hashes below cover all 96,000 literal little-endian RGB565 framebuffer pixels.
const cases = [
  { kind: 1, step: 56, label: 'child7', hash: 'cfe9cf1194ad35389d4bafedc68e1ba9ec7f2d09d54b40811014dd86f987528c', pixels: [[215, 369, 2048]] },
  { kind: 1, step: 180, label: 'child6', hash: '875a1dbd9203d2d7e0bb04335871b50f510be5fba0c4635b9d3ff8a280221117', pixels: [[225, 380, 0]] },
  { kind: 2, step: 1, label: 'white fill', hash: 'a21b69b37618597d6a897248c54569bc0adfd511fc51f9fdc60ea54469e1eba4', pixels: [[48, 124, 65503]] },
  { kind: 2, step: 59, label: 'black bars then backdrop', hash: '802f9b8cffe310b3fab8a36213a5e6366e50463b06e9c453a8180dbad0254da9', pixels: [[0, 0, 10563], [176, 276, 12643]] },
  { kind: 2, step: 80, label: 'footer over fading backdrop', hash: '8434505a53d5e6acd0d68a7a45a4a7eb71fcf931f953f97d4cc4a22e4607b020', pixels: [[181, 271, 42226], [61, 98, 2932]] },
];
for (const c of cases) {
  test(`GO${c.kind} draw${c.step} ${c.label}: original integer blend through compositor`, () => fixture(c.kind, c.step, f => {
    const painter = (renderer, assets, plan) => paintGameOverPlan(renderer, assets, plan, { nativeAlpha: true });
    assert.equal(stageAndCommitTerminalPlan(f.renderer, f.assets, f.plan, painter, () => f.owner.isCurrentPlan(f.plan)), 'painted');
    assert.equal(frameHash(f.renderer), c.hash);
    for (const [x, y, expected] of c.pixels) assert.equal(f.pixel(x, y), expected);
    assert.equal(f.renderer.ctx.globalAlpha, 1);
    const before = frameHash(f.renderer);
    assert.equal(stageAndCommitTerminalPlan(f.renderer, f.assets, f.plan, painter, () => false), 'stale');
    assert.equal(frameHash(f.renderer), before);
  }));
  test(`GO${c.kind} draw${c.step}: omitted/false opt-in preserves Canvas path`, () => fixture(c.kind, c.step, f => {
    paintGameOverPlan(f.renderer, f.assets, f.plan);
    const originalDefault = frameHash(f.renderer);
    assert.notEqual(originalDefault, c.hash);
    paintGameOverPlan(f.renderer, f.assets, f.plan, { nativeAlpha: false });
    assert.equal(frameHash(f.renderer), originalDefault);
    assert.equal(f.renderer.ctx.globalAlpha, 1);
  }));
}
