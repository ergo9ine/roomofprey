/** S19-23 — the slice that arms a game over paints its first logo frame.
 *
 *  Native EventMgr_Render @0x3fb08 runs EventMgr_tickEvent @0x3fa04 at
 *  0x3fb5c; when the tick leaves em+0x45b != 0xFF, 0x3fb78-0x3fb80 branches to
 *  0x3fce4, which tail-branches GameFrame_drawGameOver @0x437c8 in the SAME
 *  render callback (0x3fcec). The freshly loaded state is counter 0 /
 *  spriteCell 0, so the logo's first cell is drawn on that frame.
 *
 *  The port installs the terminal owner in `syncRoP2SurfaceTransitions`
 *  (src/app.js), which runs after the slice's gameover.tick and before the
 *  transition repaint. This test extracts that production function plus the
 *  real `ensureRoP2GameOverMount` and runs them against the real gameover
 *  adapter and painter over the shipped assets: the transition slice mounts,
 *  paints frame 0, and the following slice's tick advances to frame 1 exactly
 *  once (no extra/missing later frame).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

import { createRoP2GameOverAdapter } from '../src/ui/rop2/host/gameover.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { layoutRoP2Text } from '../src/render/rop2/text.js';

const readJson = (rel) => JSON.parse(fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'));
const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const manifestJson = readJson('public/assets2/manifest.json');
const spritesJson = readJson('public/assets2/sprites.json');
const contentJson = readJson('public/assets2/content.json');

function functionBody(source, name) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  assert.ok(found, `${name} exists in src/app.js`);
  return source.slice(found.start, found.end);
}

function payload(name) {
  const entry = spritesJson.sprites.find((sprite) => sprite.name === name);
  assert.ok(entry && entry.payloadHex, `sprites.json payload ${name}`);
  return Uint8Array.from(entry.payloadHex.match(/../g), (h) => Number.parseInt(h, 16));
}
function childSizes(name) {
  const record = manifestJson.records.find((r) => r.name === name);
  assert.ok(record, `manifest record ${name}`);
  return record.imageIds.map((id) => {
    const image = manifestJson.images.find((i) => i.id === id);
    return { width: image.width, height: image.height };
  });
}
const logoRec = parseSpriteRecord(payload('s/SPR_GA_OV'), 's/SPR_GA_OV');
const glyphSizes = childSizes('i/IMG_GA_OV');

function fakeAssets() {
  return {
    banks: { GOV: [{ width: 122, height: 162 }] },
    sprites: { GA_OV: logoRec },
    spriteImages: { GA_OV: glyphSizes.map((size) => ({ ...size, px: new Uint8ClampedArray(size.width * size.height * 4) })) },
    font: { font: { drawGlyph: () => 0 }, layout: layoutRoP2Text, drawPage: () => 0 },
  };
}

function paintContext() {
  return {
    globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {},
    fillRect() {},
    drawImage() {},
    canvas: { width: 240, height: 400 },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4).fill(0xff) }),
    putImageData() {},
  };
}

/** Run the REAL transition function with the REAL mount helper/adapter. */
function makeTransition(adapter, snapshot) {
  const ensureBody = functionBody(appSrc, 'ensureRoP2GameOverMount');
  const syncBody = functionBody(appSrc, 'syncRoP2SurfaceTransitions');
  const published = {};
  const session = {
    gameoverId: () => 7,
    gameoverStepMainFrame: () => 1,
    gameoverFrameCount: () => 1,
    gameoverChapterFrame: () => 0,
    gameoverPlayFrame: () => 0,
  };
  const canvas = { dataset: {} };
  const factory = new Function(
    'rop2Host', 'rop2Session', 'canvas', 'rop2', 'rop2PublishWaitState',
    'rop2RepaintAfterTap', 'rop2Mini', 'rop2GameStarted',
    `let rop2PrevWait = null;\nlet rop2SessionTickedThisSlice = false;\n${ensureBody}\n${syncBody}\n`
    + 'return { sync: syncRoP2SurfaceTransitions, prev: () => rop2PrevWait };',
  );
  const api = factory(
    { gameover: adapter }, session, canvas,
    { session: { snapshot: () => snapshot } },
    (state) => { published.wait = state.wait; },
    () => { published.repaints = (published.repaints ?? 0) + 1; },
    null,
    true,
  );
  return { api, published };
}

function makeAdapter(session, published, ctx) {
  return createRoP2GameOverAdapter({
    publish: (key, value) => { published[key] = value; },
    session,
    ctx,
    assets: () => fakeAssets(),
    content: () => contentJson,
  });
}

test('S19-23: the op15 slice mounts and paints gameover frame 0; the next slice draws frame 1', () => {
  const published = {};
  const ctx = paintContext();
  let mainFrame = 1;
  const session = {
    gameoverId: () => 7,
    gameoverStepMainFrame: () => { mainFrame = mainFrame > 1000 ? 0 : mainFrame + 1; return mainFrame; },
    gameoverFrameCount: () => mainFrame,
    gameoverChapterFrame: () => 0,
    gameoverPlayFrame: () => 0,
  };
  const adapter = makeAdapter(session, published, ctx);
  const atEntry = makeTransition(adapter, { error: null, wait: 'gameover', queue: [] });

  assert.equal(adapter.status().mounted, false, 'the previous slice had no gameover owner');
  atEntry.api.sync();
  assert.equal(atEntry.api.prev(), 'gameover');
  assert.equal(adapter.status().mounted, true, 'the entering slice installs the owner');
  assert.equal(adapter.status().frame, 0, 'GameFrame_loadGameOver/chageStateGameOver(0) frame');
  assert.equal(adapter.status().spriteCell, 0, 'first logo cell');
  assert.equal(atEntry.published.repaints, 1, 'the transition repaint runs in this slice');
  // rop2PaintFrame (the pump's paint pass) calls this adapter paint right
  // after the slice; the owner is already mounted, so it draws frame 0.
  adapter.paint();
  assert.equal(published.rop2GameOverFrame, '0', 'the frame painted on entry is counter 0');
  assert.equal(published.rop2GameOverPhase, 'logo-in');

  // The next slice's global gameover.tick advances exactly one frame; the
  // host must not re-mount (which would reset the animation).
  atEntry.api.sync();
  assert.equal(atEntry.published.repaints, 1, 'same-wait slice needs no transition repaint');
  adapter.tick(50);
  adapter.paint();
  assert.equal(adapter.status().frame, 1, 'later alignment is one frame per slice');
  // S17-01 GameFrame_drawGameOver @0x437c8 draws the pre-step state, then runs
  // the tail: this slice still paints counter 0 and the NEXT one paints 1.
  assert.equal(published.rop2GameOverFrame, '0', 'the following slice paints the pre-step counter 0');
  adapter.tick(50);
  adapter.paint();
  assert.equal(adapter.status().frame, 2);
  assert.equal(published.rop2GameOverFrame, '1', 'the next slice paints counter 1');
});
