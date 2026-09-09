import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { mountMiniGame, paintOuterBands } from '../src/minigames/view.js';
import { createMiniExitDomFactory } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const createDom = createMiniExitDomFactory(root);
const deco = { src: 'fake://hud/deco', width: 6, height: 9 };
const rule = { src: 'fake://hud/rule', width: 240, height: 10 };
const ui = [null, null, null, deco, rule];
const expectedDraws = [
  ...Array.from({ length: 16 }, (_, i) => [[deco.src, 4 + i * 15, 28], [deco.src, 4 + i * 15, 363]]).flat(),
  [rule.src, 0, 41], [rule.src, 0, 349],
];
const settle = () => new Promise(resolve => setImmediate(resolve));

function fixture(id, { suppliedUi = null } = {}) {
  const env = createDom({ imageDims: new Map([[deco.src, { w: 6, h: 9 }], [rule.src, { w: 240, h: 10 }]]) });
  const draws = [], queries = [], scheduler = { requests: 0, requestFrame() { return ++this.requests; }, cancelFrame() {} };
  const create = env.dom.document.createElement;
  env.dom.document.createElement = tag => {
    const element = create(tag);
    if (tag === 'canvas') element.getContext('2d').drawImage = (image, ...args) => draws.push({ canvas: element, image, args });
    return element;
  };
  const container = new env.support.El('div');
  const handle = mountMiniGame(container, {
    id, now: () => 0, scheduler, hudUi: suppliedUi,
    assets: {
      groupChildren(name) {
        queries.push(name);
        return name === 'p/_IMG_G_UI' ? ui.map(image => image && ({ src: image.src, format: 'gbm' })) : [];
      },
      sprite: () => null,
    },
  });
  const visibleCanvas = env.support.walk(container, node => node.tagName === 'CANVAS' && node.width === 240 && node.height === 400)[0];
  return { env, draws, queries, scheduler, handle, visibleCanvas,
    hudDraws() { return draws.filter(d => d.canvas === visibleCanvas && [deco.src, rule.src].includes(d.image.src)).map(d => [d.image.src, ...d.args]); },
    close() { handle.destroy(); env.restore(); },
  };
}

test('native outer art keeps all 32 ticks and both rules at exact integer coordinates', () => {
  const draws = [];
  const ctx = { fillStyle: 'sentinel', fillRect() {}, drawImage(image, ...args) { draws.push([image.src, ...args]); } };
  paintOuterBands(ctx, ui);
  assert.deepEqual(draws, expectedDraws);
  assert.equal(ctx.fillStyle, 'sentinel');
});

for (const id of [0, 1, 2, 3, 4, 5, 6]) {
  test(`mini ${id}: loads shared outer art and applies it without advancing the session`, async () => {
    const f = fixture(id);
    try {
      const before = f.handle.session.snapshot(), scheduled = f.scheduler.requests;
      let syncs = 0;
      const sync = f.handle.controller.sync.bind(f.handle.controller);
      f.handle.controller.sync = () => { syncs++; return sync(); };
      f.env.dom.flushImages(); await settle();
      assert.deepEqual(f.hudDraws(), expectedDraws, 'late art appears on the visible canvas');
      assert.equal(f.queries.filter(name => name === 'p/_IMG_G_UI').length, 1);
      assert.equal(syncs, 0, 'decode completion must not advance a visual frame');
      assert.equal(f.scheduler.requests, scheduled);
      assert.deepEqual(f.handle.session.snapshot(), before);
      f.draws.length = 0;
      f.handle.controller.sync();
      assert.deepEqual(f.hudDraws(), expectedDraws, 'the next regular paint retains the shared art');
    } finally { f.close(); }
  });
}

test('already decoded host HUD art is used immediately without fetching it again', () => {
  const f = fixture(2, { suppliedUi: ui });
  try {
    assert.deepEqual(f.hudDraws(), expectedDraws);
    assert.equal(f.queries.includes('p/_IMG_G_UI'), false);
  } finally { f.close(); }
});

test('late shared HUD decode never paints a destroyed minigame', async () => {
  const f = fixture(0);
  try {
    f.handle.destroy();
    f.draws.length = 0;
    f.env.dom.flushImages(); await settle();
    assert.deepEqual(f.draws, []);
  } finally { f.env.restore(); }
});

test('family art waits for the shared outer art: the first art-ready paint already carries ticks+rules', async () => {
  // Slate pieces resolve through the Image loader while the two outer
  // children hang on a deferred PNG fetch: the family must not paint its
  // art-ready frame until the outer art has joined the same ready gate.
  const slateSrc = (i) => `fake://slate/${i}`;
  const pngBytes = new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10,
    0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 73, 69, 78, 68, 0, 0, 0, 0,
  ]);
  const prevFetch = globalThis.fetch;
  const prevBitmap = globalThis.createImageBitmap;
  const pendingFetches = [];
  globalThis.fetch = (url) => new Promise((resolve) => { pendingFetches.push({ url, resolve }); });
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 });
  const env = createDom({});
  const draws = [];
  const create = env.dom.document.createElement;
  env.dom.document.createElement = (tag) => {
    const element = create(tag);
    if (tag === 'canvas') element.getContext('2d').drawImage = (image, ...args) => draws.push({ canvas: element, image, args });
    return element;
  };
  const container = new env.support.El('div');
  const handle = mountMiniGame(container, {
    id: 3, now: () => 0,
    scheduler: { requestFrame() { return 1; }, cancelFrame() {} },
    assets: {
      timerStripReady: Promise.resolve(null),
      groupChildren(name) {
        if (name === 'p/_IMG_G_UI') {
          return [null, null, null,
            { src: 'fake://hud/deco.png', format: 'png' },
            { src: 'fake://hud/rule.png', format: 'png' }];
        }
        if (name === 'i/_IMG_M_3') return Array.from({ length: 9 }, (_, i) => ({ src: slateSrc(i), format: 'gbm' }));
        return [];
      },
      sprite: () => null,
    },
  });
  try {
    const visibleCanvas = env.support.walk(container, (node) => node.tagName === 'CANVAS' && node.width === 240 && node.height === 400)[0];
    assert.ok(visibleCanvas, 'slate frame canvas mounted');
    const batches = [];
    const sync = handle.controller.sync.bind(handle.controller);
    handle.controller.sync = () => {
      const mark = draws.length;
      const out = sync();
      batches.push(draws.slice(mark));
      return out;
    };
    env.dom.flushImages(); // slate pieces resolve; the outer PNG fetch stays pending
    await settle(); await settle(); await settle();
    assert.equal(pendingFetches.length, 2, 'both outer children still in flight');
    for (const f of pendingFetches.splice(0)) f.resolve({ ok: true, arrayBuffer: async () => pngBytes });
    await settle(); await settle(); await settle();
    const coords = (batch) => batch
      .filter((d) => d.canvas === visibleCanvas && d.args.length >= 2)
      .map((d) => [d.args[0], d.args[1]]);
    const slateBatches = batches.map(coords).filter((list) => list.some(([x, y]) => x === 60 && y === 127));
    assert.ok(slateBatches.length >= 1, 'family art painted at least once');
    const outerKeys = new Set(expectedDraws.map(([, x, y]) => `${x},${y}`));
    assert.equal(outerKeys.size, 34, '16x2 ticks plus 2 rules');
    const first = new Set(slateBatches[0].map(([x, y]) => `${x},${y}`));
    for (const key of outerKeys) assert.ok(first.has(key), `first art-ready paint carries outer draw ${key}`);
  } finally {
    handle.destroy();
    env.restore();
    if (prevFetch === undefined) delete globalThis.fetch;
    else globalThis.fetch = prevFetch;
    if (prevBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = prevBitmap;
  }
});
