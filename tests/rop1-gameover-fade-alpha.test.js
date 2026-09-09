// Literal original GO0 state9 regressions, not a whole-game/platform claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { parse } from 'acorn';
import { loadManifest, groupChildren } from '../src/resources/assets.js';
import { loadSprites } from '../src/resources/sprites.js';
import { Renderer } from '../src/render/renderer.js';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { gameOverPlan, paintGameOverPlan, paintGameOverPlanGuarded, prepareAndPaintGameOver } from '../src/render/native-gameover.js';
import { stageAndCommitTerminalPlan } from '../src/ui/native-terminal-compositor.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const manifest = loadManifest(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'))));
const sprites = loadSprites(JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'))));
const word = ([r, g, b]) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
async function fixture(step, run) {
  const env = createSoftwareCanvas(root), owner = createNativeGameOver({ kind: 0, rec0MaxFrames: 36 });
  try {
    const canvas = env.createCanvas(240, 400), renderer = new Renderer(canvas);
    const rem0 = await Promise.all(groupChildren(manifest, 's/REM0').map(i => renderer.loadImage(i.src, i.format)));
    await env.settle();
    let result;
    for (let i = 1; i <= step; i++) result = owner.step(i);
    assert.equal(result.display.nativeState, 9);
    const plan = gameOverPlan(result.display, { rec0: sprites.get('s/REC0') });
    await run({ renderer, owner, plan, assets: { rem0, rec0: rem0 },
      pixel: (x, y) => word(renderer.ctx.getImageData(x, y, 1, 1).data) });
  } finally { owner.destroy(); env.restore(); }
}

// Original new post-timeout run: state9 alpha122 -> 31695 at (150,127),
// alpha2 -> 0 at (76,163). Canvas /255 produced 31727 and 32 respectively.
// Step 155 is the alpha -6 frame (GameOver_tick 0x3e870). Approved
// ROP1-B61 (S17-02): that paint is black, not the full REC0 caption.
for (const [step, x, y, expected] of [[139, 150, 127, 31695], [154, 76, 163, 0]]) {
  test(`GO0 draw${step} sprite and white overlay use original integer blending`, () => fixture(step, f => {
    assert.equal(paintGameOverPlan(f.renderer, f.assets, f.plan, { nativeAlpha: true }), 'painted');
    assert.equal(f.pixel(x, y), expected);
    assert.equal(f.renderer.ctx.globalAlpha, 1);
  }));
}

test('GO0 draw155 terminal state9 frame paints black with no caption', () => fixture(155, f => {
  assert.equal(paintGameOverPlan(f.renderer, f.assets, f.plan, { nativeAlpha: true }), 'painted');
  const data = f.renderer.ctx.getImageData(0, 0, 240, 400).data;
  let nonBlack = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] || data[i + 1] || data[i + 2]) nonBlack += 1;
  }
  assert.equal(nonBlack, 0, 'held last frame must not keep the full-alpha caption');
  assert.equal(f.plan.ops.some(op => op.op === 'sprite' || op.op === 'fill-white'), false);
  assert.equal(f.renderer.ctx.globalAlpha, 1);
}));

test('GO owner guard forwards alpha mode and stale paint changes no pixels', () => fixture(139, f => {
  assert.equal(paintGameOverPlanGuarded(f.renderer, f.assets, f.plan, f.owner.state, { nativeAlpha: true }), 'painted');
  assert.equal(f.pixel(150, 127), 31695);
  const before = Buffer.from(f.renderer.ctx.getImageData(0, 0, 240, 400).data);
  assert.equal(paintGameOverPlanGuarded(f.renderer, f.assets, f.plan, { ...f.owner.state, owner: {} }, { nativeAlpha: true }), 'stale');
  assert.deepEqual(Buffer.from(f.renderer.ctx.getImageData(0, 0, 240, 400).data), before);
}));

test('async GO preparation preserves integer blend and rechecks current owner', () => fixture(139, async f => {
  assert.equal(await prepareAndPaintGameOver(f.renderer, async () => f.assets, f.plan, () => f.owner.state, { nativeAlpha: true }), 'painted');
  assert.equal(f.pixel(150, 127), 31695);
  let current = f.owner.state;
  assert.equal(await prepareAndPaintGameOver(f.renderer, async () => { current = { ...current, owner: {} }; return f.assets; },
    f.plan, () => current, { nativeAlpha: true }), 'stale');
}));

function actualHostPainter(name, pack) {
  const fn = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === name), found = [];
  function walk(n) {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'CallExpression' && n.callee?.name === 'stageAndCommitTerminalPlan') found.push(n);
    for (const value of Object.values(n)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  }
  walk(fn); assert.equal(found.length, 1);
  const callback = found[0].arguments[3];
  return vm.runInNewContext(`(${source.slice(callback.start, callback.end)})`, { paintGameOverPlan, GAME_PACK: { id: pack } });
}
for (const host of ['stepGameOverOwner', 'retryGameOverOwner']) for (const pack of [1, 2]) {
  test(`${host} real staging honors pack${pack} blend mode including sprite facade`, () => fixture(139, f => {
    assert.equal(stageAndCommitTerminalPlan(f.renderer, f.assets, f.plan, actualHostPainter(host, pack), () => true), 'painted');
    assert.equal(f.pixel(150, 127), pack === 1 ? 31695 : 31727);
    assert.equal(f.renderer.ctx.globalAlpha, 1);
  }));
}
