// S20-01: startup title-art preflight must use renderTitle's native-PNG gamma key
// Native: LoadFrame_Process 0x4d6d4 case 3 (0x4d820) -> LoadFrame_loadtitleBack 0x4d4a0 (DM_LoadImage i/RTBP)
// and TitleFrame_Initialize 0x5e23c (SS_LoadSprite s/RCT,s/RMT + DM_LoadImage s/RPA) decode synchronously
// via _knlGrpCreateImagePNG 0x633b8 which reads only IHDR/PLTE/tRNS/IDAT (never gAMA), so TitleFrame_Render
// 0x5de7c frame 0 does zero I/O. Port: renderer.renderTitle (src/render/renderer.js:513) requests
// { discardGamma: true } (key `${url}::native-png-gamma`); preflightStartupTitleArt must preload with the
// same key for pack 1 only, otherwise splash-to-title stalls on 9 fetches.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { loadManifest, groupChildren, singleImage } from '../src/resources/assets.js';
import { Renderer } from '../src/render/renderer.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { titleDrawList, titleLayout, TITLE_FRAME_COUNT } from '../src/render/title.js';
import { loadSprites, directionParts } from '../src/resources/sprites.js';

const root = resolve(import.meta.dirname, '..');
const appSource = readFileSync(resolve(root, 'src/app.js'), 'utf8');
// Extract production host functions (not a reimplementation).
const hostSource = extractHostFunctions(appSource, ['preflightStartupTitleArt', 'resolveTitleArt']).source;
const realHostSource = extractHostFunctions(appSource, ['preflightStartupTitleArt', 'resolveTitleArt', 'drawTitle', 'titleOps']).source;
const manifest = loadManifest(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8')));
const sprites = loadSprites(JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8')));

/** Mock renderer mirroring Renderer.loadImage key logic without I/O. */
function mockRenderer() {
  const cache = new Map();
  const calls = [];
  let misses = 0;
  const renderer = {
    cache,
    calls,
    get misses() { return misses; },
    loadImage(url, format, options) {
      calls.push({ url, format, options });
      const key = `${url}${options?.discardGamma ? '::native-png-gamma' : ''}`;
      const hit = cache.get(key);
      if (hit) return Promise.resolve(hit);
      misses += 1;
      const obj = { url, format, key };
      cache.set(key, obj);
      return Promise.resolve(obj);
    },
  };
  return renderer;
}

function host(pack, renderer) {
  const ctx = vm.createContext({
    GAME_PACK: { id: pack },
    manifest,
    singleImage: (m, name) => singleImage(m, name),
    childItems: (name) => groupChildren(manifest, name).map((item) => ({ url: item.src, format: item.format })),
    loadMenuImagesBounded: (items, load) => Promise.all((items ?? []).map(load)),
    renderer,
    splashLive: () => true,
  });
  vm.runInContext(hostSource, ctx);
  return ctx;
}

function realHost(renderer) {
  const ctx = vm.createContext({
    GAME_PACK: { id: 1 },
    manifest,
    singleImage: (m, name) => singleImage(m, name),
    childItems: (name) => groupChildren(manifest, name).map((item) => ({ url: item.src, format: item.format })),
    loadMenuImagesBounded: (items, load) => Promise.all((items ?? []).map(load)),
    renderer,
    splashLive: () => true,
    gate: { isCurrent: () => true },
    screen: 'title',
    titleLayout,
    titleDrawList,
    TITLE_FRAME_COUNT,
    titleFrame: 0,
    titleBlinkTick: 0,
    sprites,
    directionParts,
    ensureTrack: () => {},
    desiredTrackKey: () => 'bgm:8',
  });
  vm.runInContext(realHostSource, ctx);
  return ctx;
}

test('S20-01: pack1 preflight populates ::native-png-gamma keys for nine TitleFrame PNGs and title frame 0 needs no I/O', async () => {
  const env = createSoftwareCanvas(root);
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));
    renderer.setFont({
      measureLine: (text) => ({ width: text.length * 7 }),
      drawLine: () => ({ width: 0, drawn: 0 }),
    });
    let renderResult = null;
    const origRender = renderer.render.bind(renderer);
    renderer.render = async (...args) => { renderResult = await origRender(...args); return renderResult; };
    const ctx = realHost(renderer);
    await ctx.preflightStartupTitleArt('boot');
    await env.settle();

    const bg = singleImage(manifest, 'i/RTBP');
    const corner = singleImage(manifest, 's/RPA');
    const rmts = groupChildren(manifest, 's/RMT').map((i) => i.src);
    assert.equal(rmts.length, 7, 's/RMT has seven children');
    const titleUrls = [bg.src, corner.src, ...rmts];
    for (const url of titleUrls) {
      assert.ok(renderer.cache.has(`${url}::native-png-gamma`), `pack1 cache holds gamma key ${url}::native-png-gamma`);
      assert.equal(renderer.cache.has(url), false, `pack1 cache holds no plain key ${url}`);
    }
    assert.ok(env.requests.length > 0, 'preflight fetches title art');
    // Menu backdrop shares the cached gamma canvas (zero new fetches).
    const reqAfterPreflight = env.requests.length;
    const art = await ctx.resolveTitleArt({ includeMainSprite: false });
    await env.settle();
    assert.equal(env.requests.length, reqAfterPreflight, 'resolveTitleArt menu backdrop hits the preflight cache');
    assert.equal(art.background, await renderer.cache.get(`${bg.src}::native-png-gamma`), 'menu backdrop is the cached gamma canvas');
    // Paint title frame 0 through the production drawTitle -> Renderer.renderTitle path.
    const reqBefore = env.requests.length;
    const cacheBefore = renderer.cache.size;
    await ctx.drawTitle(7);
    await env.settle();
    assert.equal(renderResult, 'painted', 'title frame 0 paints');
    assert.equal(env.requests.length, reqBefore, 'title frame 0 triggers no image fetch');
    assert.equal(renderer.cache.size, cacheBefore, 'renderTitle adds no duplicate canvas');
  } finally {
    env.restore();
  }
});

for (const pack of [2, 3, 4, 5, 6]) {
  test(`S20-01: pack ${pack} preflight keeps legacy non-gamma keys`, async () => {
    const renderer = mockRenderer();
    const ctx = host(pack, renderer);
    await ctx.preflightStartupTitleArt('boot');
    const bg = singleImage(manifest, 'i/RTBP');
    const corner = singleImage(manifest, 's/RPA');
    const rmts = groupChildren(manifest, 's/RMT').map((i) => i.src);
    for (const url of [bg.src, corner.src, ...rmts]) {
      assert.equal(renderer.cache.has(`${url}::native-png-gamma`), false, `pack${pack} no gamma key for ${url}`);
    }
    const wanted = new Set([bg.src, corner.src, ...rmts]);
    const direct = renderer.calls.filter((c) => wanted.has(c.url));
    assert.ok(direct.every((c) => c.options?.discardGamma !== true), `pack${pack} must not discard gamma`);
  });
}

test('S20-01: resolveTitleArt menu background i/RTBP uses gamma key for pack1 only', async () => {
  for (const pack of [1, 2, 3, 4, 5, 6]) {
    const renderer = mockRenderer();
    const ctx = host(pack, renderer);
    await ctx.resolveTitleArt();
    const bg = singleImage(manifest, 'i/RTBP');
    const bgCalls = renderer.calls.filter((c) => c.url === bg.src);
    assert.ok(bgCalls.length >= 1, 'resolveTitleArt loads i/RTBP');
    for (const c of bgCalls) {
      if (pack === 1) assert.equal(c.options?.discardGamma, true, 'pack1 i/RTBP gamma true');
      else assert.notEqual(c.options?.discardGamma, true, `pack${pack} i/RTBP not gamma`);
    }
    // RMM still gamma only for pack1
    const rmmCalls = renderer.calls.filter((c) => groupChildren(manifest, 's/RMM').some((i) => i.src === c.url));
    if (pack === 1) {
      assert.ok(rmmCalls.length > 0 && rmmCalls.every((c) => c.options?.discardGamma === true), 'pack1 RMM gamma');
    } else {
      assert.ok(rmmCalls.every((c) => c.options?.discardGamma !== true), `pack${pack} RMM not gamma`);
    }
  }
});
