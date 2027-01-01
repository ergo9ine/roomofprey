// Pack-6 UI flicker continuity: multi-surface partial-load and
// cache-eviction resistance. Steady/settled blits and the direct sprite
// blit must keep painting the nearest ready cut while sibling cuts load,
// every draw must re-ensure every cut image so the frame image cache
// keeps the whole animation pinned, and the HUD / TalkExtra / MainMenu
// painters must never strobe a blank or grey fallback once one cut is
// ready. Fake-host patterns mirror rop6-host-stack.test.js
// (createRop6AssetsHost rig) and rop6-core-fast-p2.test.js
// (rop6BlitSpriteData host). No browser globals survive construction.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createRop6AssetsHost } from '../../../src/packs/rop6/host/assets-prefetch.js';
import { createRop6HostState } from '../../../src/packs/rop6/host/state.js';
import { Rop6FrameImageCache } from '../../../src/packs/rop6/host/ui-image-cache.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import {
  rop6BlitSpriteData, rop6CachedFormArt, rop6CreateMainMenuArtBridge,
  rop6PaintHudArt, rop6PaintTalkExtraOverlay,
} from '../../../src/packs/rop6/render/ui-art-host.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const A6_DIR = path.join(ROOT, 'public', 'assets6');
const readA6 = (rel) => new Uint8Array(fs.readFileSync(path.join(A6_DIR, rel)));
const INFO = readA6('blobs/gameui.png/0.bin');
const formRec = (n) => {
  const bytes = readA6(`blobs/gameui.png/1_${n}.bin`);
  return { st: 'ready', form: parseRoP6Form(bytes, { formIndex: n }), bytes };
};
async function waitFor(predicate, label) {
  for (let i = 0; i < 500; i += 1) {
    if (predicate()) return;
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.fail(`timed out waiting for ${label}`);
}

/** Recording 2d context: drawImage args and fillRect calls (grey strobes). */
function createRecordingCtx() {
  const draws = [];
  const fills = [];
  const noop = () => {};
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save: noop,
    restore: noop,
    setTransform: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    strokeRect: noop,
    fillText: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    putImageData: noop,
    measureText: () => ({ width: 7 }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    fillRect(...args) { fills.push({ style: this.fillStyle, args }); },
    drawImage(...args) { draws.push(args); },
  };
  return { ctx, draws, fills };
}

function createCanvas() {
  return {
    width: 1280,
    height: 768,
    dataset: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 768 }),
    addEventListener() {},
    removeEventListener() {},
  };
}

/** Node-safe window/document during assets-host construction (host-stack pattern). */
function withDom(fn) {
  const prev = ['window', 'document', 'requestAnimationFrame', 'cancelAnimationFrame']
    .map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  globalThis.window = {
    devicePixelRatio: 1,
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.document = {
    fonts: {},
    hidden: false,
    body: { appendChild() {} },
    head: { appendChild() {} },
    createElement: () => ({
      style: {},
      dataset: {},
      appendChild() {},
      addEventListener() {},
      remove() {},
      getContext: () => null,
    }),
    getElementById: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.cancelAnimationFrame = () => {};
  try {
    return fn();
  } finally {
    for (const [k, desc] of prev) {
      if (desc) Object.defineProperty(globalThis, k, desc);
      else delete globalThis[k];
    }
  }
}

/**
 * Synthetic parsed sprite set: one part per cut (image index, or null for
 * an empty frame), duration 0 so tick == cut index. Every data carries
 * the same cut list so any slot (set, data) of a real form resolves.
 */
function makeParsed(imageSetNo, cutImages = [10, 20, 30], dataCount = 1) {
  const frames = cutImages.map((img) => (img === null
    ? { parts: [], linkIdx: 0 }
    : { parts: [{ image: img, dx: 0, dy: 0, flip: 0, link: 0 }], linkIdx: 0 }));
  const cuts = cutImages.map((_, i) => ({ frame: i, dx: 0, dy: 0, duration: 0, link: 0 }));
  return {
    header: { setNo: 0, imageSetNo },
    links: [],
    frames,
    spriteDatas: Array.from({ length: dataCount }, () => ({ cuts })),
  };
}

function seedReadyImage(cache, imageSetNo, img, w = null, rgbaBytes = 400) {
  const size = w ?? 100 + img;
  cache.set(`${imageSetNo}/${img}`, {
    st: 'ready',
    im: { w: size, h: size, rgba: new Uint8Array(rgbaBytes) },
  });
}

function injectSprite(assets, setNo, parsed) {
  assets.rop6VpfSpriteSets.set(setNo, { st: 'ready', parsed });
}

/** Inject one synthetic parsed set per distinct slot set; seed cut-0 images. */
function injectSlotSets(rig, slots) {
  const bySet = new Map();
  for (const slot of slots ?? []) {
    if (!slot || !Number.isInteger(slot.set) || slot.set < 0 || slot.set === 0xffff) continue;
    bySet.set(slot.set, Math.max(bySet.get(slot.set) ?? 0, (slot.data ?? 0) + 1));
  }
  const imageSetBySet = new Map();
  for (const [setNo, dataCount] of bySet) {
    const imageSetNo = 900 + setNo;
    imageSetBySet.set(setNo, imageSetNo);
    injectSprite(rig.assets, setNo, makeParsed(imageSetNo, [10, 20, 30], dataCount));
    seedReadyImage(rig.assets.rop6VpfImages, imageSetNo, 10, 110);
    rig.held.add(`${imageSetNo}/20`);
    rig.held.add(`${imageSetNo}/30`);
  }
  return imageSetBySet;
}

const drawnWidths = (draws) => draws.map((args) => args[0]?.width);

/**
 * Real createRop6AssetsHost rig (host-stack fake-host pattern): recording
 * ctx, mock boot.assets.loadImage with held (never-resolving) pairs.
 */
function createAssetsRig({ memBudget = 64 * 1024 * 1024, held = new Set(), imageFor = null } = {}) {
  const canvas = createCanvas();
  const { ctx: ctx2d, draws, fills } = createRecordingCtx();
  const imageCalls = [];
  const boot = {
    manifest: {},
    tables: { sheets: {} },
    surface: { width: 1280, height: 768 },
    assets: {
      loadImage: async (imageSet, img) => {
        const key = `${imageSet}/${img}`;
        imageCalls.push(key);
        if (held.has(key)) await new Promise(() => {});
        return imageFor ? imageFor(imageSet, img) : { w: 100 + img, h: 100 + img, rgba: new Uint8Array(400) };
      },
      prefetchSet: async () => {},
    },
    gameSwitch: { option: [0, 0, 0, 0, 0, 0, 0] },
    dispose() {},
  };
  const formBytes = new Map();
  const fetchBytes6 = async (rel) => readA6(rel);
  const hostState = createRop6HostState({
    fetchFormBlob: async (key) => {
      const b = await fetchBytes6(key);
      const u8 = b instanceof Uint8Array ? b : new Uint8Array(b);
      formBytes.set(key, u8);
      return u8;
    },
  });
  const assets = withDom(() => createRop6AssetsHost({
    canvas,
    ctx2d,
    boot,
    fetchBytes6,
    gate: { isCurrent: () => true },
    token: 1,
    patchPolicy: { mode: 'native' },
    ROP6_MEM_BUDGET: memBudget,
    ROP6_PLAY_FONT_SIZE: 14,
    ROP6_TITLE_FONTS: [{ family: 'RoP6NanumGothic', file: 'fonts/NanumBarunGothic.ttf' }],
    listenerOpts: undefined,
    robustHost: {
      net: { may: () => true, run: (_rel, fn) => fn(), failed() {}, ok() {} },
      frameFault() {},
      guestStop: { reason: () => null },
      guestStopped: () => false,
      stopGuest: () => false,
      attach: () => ({ detach() {} }),
      paint() {},
    },
    dsSet: (k, v) => { canvas.dataset[k] = String(v); },
    refusalOf: (e) => String(e?.message || e),
    getPlay: () => null,
    getMode: () => 'play',
    hostState,
    formBytes,
    parseMenuForms: () => ({}),
    fallbackText: () => {},
    fallbackRect: () => {},
    fallbackCss: () => '#fff',
    onMenuFormsLanded: () => {},
    paintCoverLayer: () => 0,
    recordPaintStats: () => {},
  }));
  return { assets, canvas, ctx2d, boot, draws, fills, imageCalls, held, cache: assets.rop6VpfImages };
}

/** Painter host (ui-art-host shape) wired to a real assets rig + real forms. */
function painterHostFromRig(rig) {
  const { assets, ctx2d, canvas } = rig;
  return {
    ctx2d,
    canvas,
    paintCtx: () => ctx2d,
    ensureSprite: (s) => assets.rop6VpfSpriteEnsure(s),
    ensureImage: (s, i) => assets.rop6VpfImageEnsure(s, i),
    spriteSets: assets.rop6VpfSpriteSets,
    images: assets.rop6VpfImages,
    spriteSetsToParsed: () => assets.rop6VpfSpriteSetsToParsed(),
    imageSetOfSprite: (s) => assets.imageSetOfSprite(s),
    blitSteady: (slots, state, origin, tick) => assets.rop6VpfSteadyBlit(slots, state, origin, tick),
    blitSettled: (slots, state, origin, tick) => assets.rop6VpfSettledBlit(slots, state, origin, tick),
    fetchForm: (n) => formRec(n),
    infoBytes: () => INFO,
    tables: () => ({ sheets: {} }),
    drawText: () => null,
    fontReady: () => false,
    fallbackText: () => {},
    fallbackRect: () => {},
    cssOf: () => '#fff',
  };
}

test('flicker: rop6VpfSteadyBlit empty cut returns ready with no image ensure or draw', () => {
  const rig = createAssetsRig();
  injectSprite(rig.assets, 42, makeParsed(77, [10, null, 12]));
  rig.imageCalls.length = 0;
  rig.draws.length = 0;
  const slots = [{ set: 42, data: 0 }];
  assert.equal(
    rig.assets.rop6VpfSteadyBlit(slots, 0, { x: 0, y: 0 }, 1),
    'ready',
    'an empty target cut is a valid blank exit, ready immediately',
  );
  assert.deepEqual(rig.imageCalls, [], 'an empty cut ensures no image on the steady lane');
  assert.deepEqual(rig.draws, [], 'an empty cut paints nothing');
  assert.equal(typeof rig.assets.rop6VpfSettledBlit, 'function', 'settled blit is exposed on the assets host');
  assert.equal(
    rig.assets.rop6VpfSettledBlit(slots, 0, { x: 0, y: 0 }, 1),
    'ready',
    'the settled lane shares the empty-cut ready exit',
  );
  assert.deepEqual(rig.imageCalls, [], 'an empty cut ensures no image on the settled lane either');
});

test('flicker: rop6VpfSteadyBlit ensures every distinct cut image on first draw and re-ensures after eviction', async () => {
  const rig = createAssetsRig();
  injectSprite(rig.assets, 42, makeParsed(77, [10, 11, 12]));
  const slots = [{ set: 42, data: 0 }];
  rig.imageCalls.length = 0;
  const cold = rig.assets.rop6VpfSteadyBlit(slots, 0, { x: 0, y: 0 }, 0);
  assert.equal(cold, 'loading', 'a cold non-empty cut starts its sibling loads and reports loading synchronously');
  assert.deepEqual(
    [...rig.imageCalls].sort(),
    ['77/10', '77/11', '77/12'],
    'the first draw prefetches every cut image, not only the target cut',
  );
  await waitFor(
    () => ['77/10', '77/11', '77/12'].every((k) => rig.cache.peek(k)?.st === 'ready'),
    'all cut images ready',
  );
  rig.draws.length = 0;
  assert.equal(rig.assets.rop6VpfSteadyBlit(slots, 0, { x: 0, y: 0 }, 0), 'ready', 'cut 0 draws once ready');
  assert.deepEqual(drawnWidths(rig.draws), [110], 'cut 0 paints image 10');
  // Evict a sibling cut image; the next draw must re-ensure it (per-frame
  // re-pinning) while cut 0 keeps painting from its resident image.
  rig.cache.delete('77/12');
  rig.imageCalls.length = 0;
  rig.draws.length = 0;
  assert.equal(rig.assets.rop6VpfSteadyBlit(slots, 0, { x: 0, y: 0 }, 0), 'ready', 'cut 0 still draws after sibling eviction');
  assert.deepEqual(rig.imageCalls, ['77/12'], 'the evicted sibling image is re-ensured on the very next draw');
  await waitFor(() => rig.cache.peek('77/12')?.st === 'ready', 'evicted sibling re-warmed');
  rig.draws.length = 0;
  assert.equal(rig.assets.rop6VpfSettledBlit(slots, 0, { x: 0, y: 0 }, 2), 'ready', 'the settled lane draws cut 2 once every cut is ready');
  assert.deepEqual(drawnWidths(rig.draws), [112], 'cut 2 paints image 12');
});

test('flicker: rop6VpfSteadyBlit falls back to the nearest prior ready cut, never cut 0 or loading', () => {
  const rig = createAssetsRig({ held: new Set(['77/12']) });
  injectSprite(rig.assets, 42, makeParsed(77, [10, 11, 12]));
  seedReadyImage(rig.cache, 77, 10);
  seedReadyImage(rig.cache, 77, 11);
  const slots = [{ set: 42, data: 0 }];
  rig.draws.length = 0;
  const fellBack = rig.assets.rop6VpfSteadyBlit(slots, 0, { x: 0, y: 0 }, 2);
  assert.equal(fellBack, 'ready', 'cut 1 draws instead of a loading blank while cut 2 loads');
  assert.deepEqual(drawnWidths(rig.draws), [111], 'nearest prior ready cut 1 (image 11) paints');
  assert.equal(drawnWidths(rig.draws).includes(110), false, 'cut 0 is not the fallback once cut 1 is ready');
  rig.draws.length = 0;
  assert.equal(rig.assets.rop6VpfSettledBlit(slots, 0, { x: 0, y: 0 }, 2), 'ready', 'the settled lane takes the same nearest-prior fallback');
  assert.deepEqual(drawnWidths(rig.draws), [111], 'the settled lane also paints cut 1');
});

test('flicker: rop6VpfSteadyBlit forward fallback picks the next ready cut in both directions', () => {
  const rig = createAssetsRig({ held: new Set(['77/10', '77/12']) });
  injectSprite(rig.assets, 42, makeParsed(77, [10, 11, 12]));
  seedReadyImage(rig.cache, 77, 11);
  const slots = [{ set: 42, data: 0 }];
  rig.draws.length = 0;
  assert.equal(
    rig.assets.rop6VpfSteadyBlit(slots, 0, { x: 0, y: 0 }, 0),
    'ready',
    'targeting a loading cut 0 falls forward to ready cut 1',
  );
  assert.deepEqual(drawnWidths(rig.draws), [111], 'cut 1 paints when cut 0 is the target');
  rig.draws.length = 0;
  assert.equal(
    rig.assets.rop6VpfSteadyBlit(slots, 0, { x: 0, y: 0 }, 2),
    'ready',
    'targeting a loading cut 2 falls back to ready cut 1',
  );
  assert.deepEqual(drawnWidths(rig.draws), [111], 'cut 1 paints when cut 2 is the target');
});

test('flicker: rop6VpfSteadyBlit never selects an empty cut as the fallback', () => {
  const rig = createAssetsRig({ held: new Set(['77/12']) });
  injectSprite(rig.assets, 42, makeParsed(77, [10, null, 12]));
  seedReadyImage(rig.cache, 77, 10);
  const slots = [{ set: 42, data: 0 }];
  rig.draws.length = 0;
  assert.equal(
    rig.assets.rop6VpfSteadyBlit(slots, 0, { x: 0, y: 0 }, 2),
    'ready',
    'the empty middle cut is skipped and ready cut 0 paints',
  );
  assert.deepEqual(drawnWidths(rig.draws), [110], 'fallback is cut 0 because cut 1 is empty, never a candidate');
});

test('flicker: an animating sprite stays resident over budget across 12 frame cycles under cold pressure', async () => {
  // Tight byte budget: floor(8192 * 0.12) = 983 bytes while each decoded
  // image accounts 800 bytes, so three resident cuts are already over
  // budget and only frame pinning can keep them resident.
  const rig = createAssetsRig({ memBudget: 8192 });
  injectSprite(rig.assets, 43, makeParsed(78, [10, 11, 12]));
  const slots = [{ set: 43, data: 0 }];
  const keys = ['78/10', '78/11', '78/12'];
  const cache = rig.cache;
  cache.beginFrame();
  assert.equal(
    rig.assets.rop6VpfSteadyBlit(slots, 0, { x: 0, y: 0 }, 0),
    'loading',
    'the first animated draw starts the sibling image loads',
  );
  await waitFor(() => keys.every((k) => cache.peek(k)?.st === 'ready'), 'every cut image ready');
  let loadingDrops = 0;
  let failures = 0;
  for (let cycle = 0; cycle < 12; cycle += 1) {
    cache.beginFrame();
    rig.draws.length = 0;
    let result;
    try {
      result = rig.assets.rop6VpfSteadyBlit(slots, 0, { x: 0, y: 0 }, cycle % 3);
    } catch {
      failures += 1;
      continue;
    }
    if (result !== 'ready') loadingDrops += 1;
    assert.equal(result, 'ready', `cycle ${cycle}: the active cut draws while the animation runs`);
    assert.ok(rig.draws.length > 0, `cycle ${cycle}: the active cut paints pixels`);
    for (const j of [0, 1, 2]) {
      cache.set(`cold/${cycle}/${j}`, {
        st: 'ready',
        im: { w: 1, h: 1, rgba: new Uint8Array(400) },
      });
    }
    assert.ok(cache.bytes > cache.maxBytes, `cycle ${cycle}: the pinned working set sits over the nominal budget`);
    for (const key of keys) {
      assert.ok(cache.has(key), `cycle ${cycle}: ${key} stays resident under cold-insertion pressure`);
    }
  }
  assert.equal(loadingDrops, 0, 'zero loading drops across 12 consecutive frame cycles');
  assert.equal(failures, 0, 'zero draw failures across 12 consecutive frame cycles');
});

/** Bare rop6BlitSpriteData host (core-fast-p2 pattern) over a plain Map. */
function createSpriteDataHost(parsed, setNo, imageSetNo) {
  const images = new Map();
  const requested = new Set();
  const draws = [];
  const fills = [];
  const noop = () => {};
  const ctx = {
    fillStyle: '',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    setTransform: noop,
    fillRect: (...args) => { fills.push(args); },
    strokeRect: noop,
    fillText: noop,
    drawImage(src, dx, dy) { draws.push({ srcW: src?.width ?? src?.w, dx, dy }); },
  };
  const host = {
    ctx2d: ctx,
    paintCtx: () => ctx,
    images,
    spriteSetsToParsed: () => new Map([[setNo, parsed]]),
    imageSetOfSprite: () => imageSetNo,
    ensureSprite: () => ({ st: 'ready', parsed }),
    ensureImage: (iset, im) => {
      const k = `${iset}/${im}`;
      requested.add(k);
      return images.get(k) || { st: 'loading' };
    },
  };
  const seed = (img) => {
    const size = 100 + img;
    images.set(`${imageSetNo}/${img}`, {
      st: 'ready',
      im: { w: size, h: size, rgba: new Uint8Array(4) },
    });
  };
  return { host, images, requested, draws, fills, seed };
}

test('flicker: rop6BlitSpriteData follows progressive cut arrival without snapping back to cut 0', () => {
  const parsed = makeParsed(79, [10, 11, 12]);
  const rig = createSpriteDataHost(parsed, 44, 79);
  const spec = { set: 44, data: 0, cutIdx: 2, x: 0, y: 0 };
  rig.seed(10);
  rig.draws.length = 0;
  assert.ok(rop6BlitSpriteData(rig.host, spec) > 0, 'cut 0 paints while cuts 1-2 still load');
  assert.deepEqual(rig.draws.map((d) => d.srcW), [110], 'only cut 0 is ready, so cut 0 paints');
  rig.seed(11);
  rig.draws.length = 0;
  assert.ok(rop6BlitSpriteData(rig.host, spec) > 0, 'cut 1 paints once it arrives, cut 2 still loading');
  assert.deepEqual(
    rig.draws.map((d) => d.srcW),
    [111],
    'nearest prior ready cut 1 paints; the fallback never snaps back to cut 0',
  );
  rig.seed(12);
  rig.draws.length = 0;
  assert.ok(rop6BlitSpriteData(rig.host, spec) > 0, 'cut 2 paints once it arrives');
  assert.deepEqual(rig.draws.map((d) => d.srcW), [112], 'the target cut paints once its image is ready');
});

test('flicker: rop6BlitSpriteData re-ensures every cut image after explicit cache eviction', () => {
  const parsed = makeParsed(79, [10, 11, 12]);
  const rig = createSpriteDataHost(parsed, 44, 79);
  rig.seed(10);
  rig.seed(11);
  rig.seed(12);
  const spec = { set: 44, data: 0, cutIdx: 0, x: 0, y: 0 };
  assert.ok(rop6BlitSpriteData(rig.host, spec) > 0, 'the first draw paints cut 0');
  assert.ok(
    rig.requested.has('79/11') && rig.requested.has('79/12'),
    'the first draw prefetches later-cut images',
  );
  rig.images.delete('79/11');
  rig.images.delete('79/12');
  rig.requested.clear();
  assert.ok(rop6BlitSpriteData(rig.host, spec) > 0, 'the second draw still paints cut 0');
  assert.ok(
    rig.requested.has('79/10') && rig.requested.has('79/11') && rig.requested.has('79/12'),
    'evicted later-cut images are re-ensured on the very next draw (WeakMap ids, no permanent WeakSet)',
  );
});

test('flicker: rop6PaintHudArt draws every frame on every tick under a tight frame cache', () => {
  const parsed = makeParsed(80, [10, 11, 12]);
  const cache = new Rop6FrameImageCache({
    maxEntries: 2,
    maxBytes: 983,
    sizeOf: (v) => (v?.im?.rgba?.byteLength ? v.im.rgba.byteLength * 2 : 64),
  });
  const { ctx, draws } = createRecordingCtx();
  const host = {
    ctx2d: ctx,
    canvas: { width: 1280, height: 768 },
    paintCtx: () => ctx,
    fetchForm: () => ({ st: 'loading' }),
    infoBytes: () => INFO,
    tables: () => ({ sheets: {} }),
    ensureSprite: (set) => (set === 45 ? { st: 'ready', parsed } : { st: 'loading' }),
    ensureImage: (iset, img) => {
      const key = `${iset}/${img}`;
      const hit = cache.get(key);
      if (hit) return hit;
      const rec = { st: 'loading' };
      cache.set(key, rec);
      return rec;
    },
    images: cache,
    spriteSetsToParsed: () => new Map([[45, parsed]]),
    imageSetOfSprite: () => 80,
    drawText: () => null,
    fontReady: () => false,
    fallbackText: () => {},
    fallbackRect: () => {},
  };
  const st = {
    visible: ['_sgMenuBut'],
    mount: {
      cells: { _sgMenuBut: { x: 0, y: 0, w: 119, h: 120 } },
      frames: { _sgMenuBut: { state: 1, set: 45, data: 0 } },
    },
    origin: { x: 0, y: 0 },
    armedSlot: -1,
    armedItem: -1,
    passChar: -1,
    mot: -1,
    tables: { sheets: {} },
  };
  const keys = ['80/10', '80/11', '80/12'];
  // Prime every cut image through the loading lane so the frame cache
  // pins each key, then complete the records in place (as the async
  // image loader would) before the asserted cycles.
  cache.beginFrame();
  rop6PaintHudArt(host, { st, tick: 0 });
  assert.deepEqual(
    keys.map((k) => cache.peek(k)?.st),
    ['loading', 'loading', 'loading'],
    'the priming paint ensures every cut image',
  );
  for (const img of [10, 11, 12]) {
    const rec = cache.peek(`80/${img}`);
    rec.im = { w: 100 + img, h: 100 + img, rgba: new Uint8Array(400) };
    rec.st = 'ready';
    cache.set(`80/${img}`, rec);
  }
  for (let tick = 0; tick < 10; tick += 1) {
    cache.beginFrame();
    draws.length = 0;
    const { drawn, total } = rop6PaintHudArt(host, { st, tick });
    assert.ok(total > 0, `tick ${tick}: the HUD has a frame to draw`);
    assert.equal(drawn, total, `tick ${tick}: drawn === total (${drawn}/${total}), zero HUD drops`);
    assert.ok(draws.length > 0, `tick ${tick}: the HUD frame paints pixels`);
    for (const j of [0, 1]) {
      cache.set(`cold/hud/${tick}/${j}`, {
        st: 'ready',
        im: { w: 1, h: 1, rgba: new Uint8Array(400) },
      });
    }
    for (const key of keys) {
      assert.ok(cache.has(key), `tick ${tick}: ${key} stays resident under competing inserts`);
    }
  }
});

function runTalkExtraCase({ formIdx, cell, stateLabel }) {
  const rig = createAssetsRig();
  const fm = rop6CachedFormArt(formRec(formIdx), INFO);
  const slots = fm?.slotsByName.get(cell);
  const rect = fm?.byName.get(cell)?.rect;
  assert.ok(slots?.length >= 2, `${cell} resolves its real Form-${formIdx + 1} slots`);
  assert.ok(rect && rect.w > 0 && rect.h > 0, `${cell} resolves its anchored rect`);
  injectSlotSets(rig, slots);
  const host = painterHostFromRig(rig);
  const op = {
    t: 'marker',
    label: `${cell} ${stateLabel}`,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
  };
  for (let tick = 0; tick < 6; tick += 1) {
    rig.draws.length = 0;
    rig.fills.length = 0;
    rop6PaintTalkExtraOverlay(host, { formIdx, ops: [op], tick });
    assert.deepEqual(
      rig.fills,
      [],
      `tick ${tick}: zero grey fallback fillRect strobes once cut 0 is ready (${JSON.stringify(rig.fills)})`,
    );
    assert.ok(rig.draws.length > 0, `tick ${tick}: the overlay sprite keeps drawing`);
    assert.deepEqual(
      drawnWidths(rig.draws),
      [110],
      `tick ${tick}: ready cut 0 paints while later cuts load (or the settled cut paints)`,
    );
  }
}

test('flicker: rop6PaintTalkExtraOverlay Mission Banner never strobes grey while later cuts load', () => {
  runTalkExtraCase({ formIdx: 5, cell: '_sgMissionBack', stateLabel: 'state=1' });
});

test('flicker: rop6PaintTalkExtraOverlay ItemPop never strobes grey while later cuts load', () => {
  runTalkExtraCase({ formIdx: 14, cell: '_sgPopBack0', stateLabel: '(op108)' });
});

test('flicker: rop6CreateMainMenuArtBridge drawSprite stays positive on every tick under cache pressure', () => {
  const rig = createAssetsRig();
  const fm25 = rop6CachedFormArt(formRec(24), INFO);
  const slots = fm25?.slotsByName.get('m_sgEpisodeSelectBtn');
  assert.ok(slots?.length >= 2, 'm_sgEpisodeSelectBtn resolves its real Form-25 slots');
  injectSlotSets(rig, slots);
  const host = painterHostFromRig(rig);
  const spec = {
    name: 'm_sgEpisodeSelectBtn',
    set: slots[1].set,
    data: slots[1].data,
    rect: { x: 20, y: 228, w: 453, h: 224 },
  };
  for (let tick = 0; tick < 8; tick += 1) {
    rig.cache.beginFrame();
    rig.draws.length = 0;
    rig.fills.length = 0;
    const bridge = rop6CreateMainMenuArtBridge(host, tick);
    const px = bridge.drawSprite(spec);
    assert.ok(px > 0, `tick ${tick}: drawSprite reports painted pixels, no fallback gap`);
    assert.ok(rig.draws.length > 0, `tick ${tick}: drawSprite paints sprite pixels`);
    assert.deepEqual(rig.fills, [], `tick ${tick}: no fallback fillRect strobe`);
    rig.cache.set(`cold/menu/${tick}`, {
      st: 'ready',
      im: { w: 1, h: 1, rgba: new Uint8Array(400) },
    });
  }
});
