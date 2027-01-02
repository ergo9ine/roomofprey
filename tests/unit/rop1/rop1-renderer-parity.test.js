// Rop1Renderer parity: the fb565-backed Pack 1 renderer exercised in
// pure Node (zero DOM, zero canvas implementations) against the real
// public/assets font and PNGs. Every paint mirrors src/render/renderer.js
// through the draw-list planners; assertions check frozen draw lists,
// exact framebuffer words, generation staleness, and staged-commit
// atomicity (a throwing choice leaves the live words byte-identical).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test, { describe, it } from 'node:test';
import * as packRender from '../../../src/packs/rop1/presentation/render/index.js';
import { Rop1Renderer } from '../../../src/packs/rop1/presentation/render/rop1-renderer.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { creditsPlan } from '../../../src/packs/rop1/presentation/render/native-credits.js';
import { viewportGeometry } from '../../../src/platform/classic/viewport.js';
import { stageAndCommitTerminalPlan } from '../../../src/packs/rop1/presentation/ui/native-terminal-compositor.js';

const ROOT = new URL('../../../', import.meta.url);

async function readPublicJson(rel) {
  return JSON.parse(await readFile(new URL(`public/${rel}`, ROOT), 'utf8'));
}

const font = createBitmapFont(await readPublicJson('assets/font.json'));
const manifest = await readPublicJson('assets/manifest.json');
const imageById = new Map(manifest.images.map((im) => [im.id, im]));

function itemOfId(id) {
  const im = imageById.get(id);
  assert.ok(im, `manifest image ${id}`);
  return { url: im.src, format: im.format };
}

function recordItems(name) {
  const rec = manifest.records.find((r) => r.name === name);
  assert.ok(rec, `manifest record ${name}`);
  return rec.imageIds.map(itemOfId);
}

/** Real-file byte source: `/assets/...` URLs resolve under public/. */
async function fetchBytes(url) {
  const rel = url.startsWith('/') ? url.slice(1) : url;
  return new Uint8Array(await readFile(new URL(`public/${rel}`, ROOT)));
}

const patched = { isEnabled: () => true, patchFired: () => {} };

function makeRenderer(overrides = {}) {
  const renderer = new Rop1Renderer(null, { fetchBytes, policy: patched, ...overrides });
  renderer.setFont(font);
  return renderer;
}

function pixel(renderer, x, y) {
  return renderer.fb.words[y * renderer.fb.width + x];
}

function anyNonZeroInRect(renderer, x, y, w, h) {
  for (let row = y; row < y + h; row += 1) {
    for (let col = x; col < x + w; col += 1) {
      if (pixel(renderer, col, row) !== 0) return true;
    }
  }
  return false;
}

function assertFrozenList(list) {
  assert.ok(list, 'draw list recorded');
  assert.equal(list.schema, 'rop1-draw-list/1');
  assert.ok(Object.isFrozen(list), 'list frozen');
  assert.ok(Object.isFrozen(list.ops), 'ops array frozen');
  assert.ok(list.ops.every((op) => Object.isFrozen(op)), 'every op frozen');
}

function findOpaque(img, predicate = () => true) {
  for (let y = 0; y < img.height; y += 1) {
    for (let x = 0; x < img.width; x += 1) {
      const i = y * img.width + x;
      if (img.alpha[i] === 255 && predicate(x, y, i)) return { x, y, word: img.words[i] };
    }
  }
  return null;
}

function opIndex(ops, predicate, label) {
  const index = ops.findIndex(predicate);
  assert.notEqual(index, -1, `expected op: ${label}`);
  return index;
}

/** Frozen UI draw-list envelope holding `ops` (schema/owner like planners). */
function uiEnvelope(ops, tag = 'test-ui-draw-list') {
  return Object.freeze({
    schema: 'rop1-draw-list/1',
    owner: 'rop1',
    tag,
    ops: Object.freeze([...ops]),
  });
}

/** Word at (x, y) after executing `list` once vs twice on a black scratch fb. */
function alphaExecutionWords(list, x, y) {
  const scratch = new packRender.Rop1Fb565(240, 400);
  const index = y * 240 + x;
  packRender.executeDrawList(scratch, list, { font, policy: patched });
  const once = scratch.words[index];
  packRender.executeDrawList(scratch, list, { font, policy: patched });
  return { once, twice: scratch.words[index] };
}

// Manifest-verified real assets (dims asserted in the tests below).
const EA_ID = 'f90adfaa3172dd59a580080158e20070c8671250db8f03ec21a38a1fcfe23126'; // p/RMH[4] 69x78 png
const MOBILE_ID = '8c56ace87cd16c24c240ca662ad687d84d939de29ac925fae4caf202a149c2e4'; // p/RMH[5] 79x17 png
const MAP_BG_ID = 'b6d564a04a166d85098bb5b97d29bdbf172b39fc350ee13889195aedce79e967'; // 206x206 png
const TITLE_BG_ID = '361348817e120ce3a80321fd35750aa156ed8a6a4db51be7bf8669332bb79133'; // 240x206 png
const CANCEL_ID = 'a399d13ef5cec3e6daa3211ed85146b25e8e94294b34add27019240acb0e5247'; // c/RPT1[9] 20x20 rgb565-indexed
const TOUCH_ID = '5f4ed5ebae8ae626370920902a384502bc02446ea741552179abab6aec8a029c'; // c/RPT_Touch 76x12 rgb565-indexed

/** Minimal scene state; callers override whole top-level fields. */
function sceneState(overrides = {}) {
  return {
    screen: 'scene',
    hud: {
      outer: true, bottom: 'full', textRight: 'skip', mapId: 5,
      ui: recordItems('p/_IMG_G_UI'), touch: itemOfId(TOUCH_ID),
    },
    map: {
      background: itemOfId(MAP_BG_ID), mapW: 206, mapH: 206, camera: { x: 0, y: 0 },
      sprites: [{ x: 10, y: 10, images: [itemOfId(EA_ID)], parts: [{ image: 0, x: 0, y: 0 }] }],
      markers: [], cursor: null, invertCount: 0,
    },
    effectSprite: null, effectImage: null, closeup: null, face: null,
    frame: null, name: null, text: null, popup: null, arrow: null,
    title: null, badge: null, timer: null, timerStrip: null, icons: null,
    ...overrides,
  };
}

describe('pure-Node construction and barrel exports', () => {
  it('runs with zero DOM globals and a null canvas', () => {
    assert.equal(typeof globalThis.document, 'undefined');
    const renderer = new Rop1Renderer(null, { fetchBytes });
    assert.equal(renderer.canvas, null);
    assert.equal(renderer.presentation, null);
    assert.equal(renderer.nativeRgb565Presentation, true);
    assert.equal(renderer.fb.width, 240);
    assert.equal(renderer.fb.height, 400);
    assert.equal(renderer.fb.words.length, 240 * 400);
    assert.equal(renderer.ctx.fb, renderer.fb);
    assert.equal(renderer.cache, renderer.assetStore.cache);
    assert.equal(renderer.bgDerived, renderer.assetStore.bgDerived);
    assert.equal(renderer.paintPolicy, null);
    assert.equal(renderer.font, null);
    assert.equal(renderer.host, null);
    assert.equal(renderer.lastBgm, null);
    assert.equal(renderer.generation, 0);
    assert.equal(renderer.lastDrawList, null);
    assert.equal(renderer.present(), false);
  });

  it('tolerates a canvas without getContext and an opt-out flag', () => {
    const bare = new Rop1Renderer({}, { fetchBytes });
    assert.equal(bare.presentation, null);
    assert.equal(bare.present(), false);
    const optedOut = new Rop1Renderer({}, { fetchBytes, nativeRgb565Presentation: false });
    assert.equal(optedOut.nativeRgb565Presentation, false);
    assert.equal(optedOut.presentation, null);
  });

  it('presents through a mock canvas presenter exactly once per frame', () => {
    const calls = [];
    const ctx = {
      imageSmoothingEnabled: true,
      putImageData(data, x, y) { calls.push([data.width, data.height, x, y]); },
      createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
    };
    const canvas = { width: 240, height: 400, getContext: (kind) => (kind === '2d' ? ctx : null) };
    const renderer = new Rop1Renderer(canvas, { fetchBytes });
    assert.ok(renderer.presentation);
    assert.equal(renderer.present(), true);
    assert.deepEqual(calls, [[240, 400, 0, 0]]);
  });

  it('installPresentation keeps the first presenter only', () => {
    const renderer = new Rop1Renderer(null, { fetchBytes });
    const seen = [];
    const fake = { presentFb(fb) { seen.push(fb); return true; } };
    assert.equal(renderer.installPresentation(null), false);
    assert.equal(renderer.installPresentation(fake), true);
    assert.equal(renderer.installPresentation({ presentFb: () => true }), false);
    assert.equal(renderer.present(), true);
    assert.equal(seen[0], renderer.fb);
  });

  it('generation, invalidate, and current mirror the canvas Renderer', () => {
    const renderer = makeRenderer();
    assert.equal(renderer.current(0), true);
    assert.equal(renderer.invalidate(), 1);
    assert.equal(renderer.current(0), false);
    assert.equal(renderer.current(1), true);
    assert.equal(renderer.invalidate(), 2);
  });

  it('index.js re-exports all nine render modules without collisions', () => {
    assert.equal(packRender.Rop1Renderer, Rop1Renderer);
    assert.equal(packRender.LOGICAL_WIDTH, 240);
    assert.equal(packRender.LOGICAL_HEIGHT, 400);
    assert.equal(typeof packRender.Rop1Fb565, 'function');
    assert.equal(typeof packRender.executeDrawList, 'function');
    assert.equal(typeof packRender.planSceneDrawList, 'function');
    assert.equal(typeof packRender.startupSplashToDrawList, 'function');
    assert.equal(typeof packRender.notebookPlanToDrawList, 'function');
    assert.equal(typeof packRender.decodePngToImage565, 'function');
    assert.equal(typeof packRender.createRop1FbPresenter, 'function');
    assert.equal(typeof packRender.Rop1AssetStore, 'function');
    assert.equal(typeof packRender.planMiniPopupDrawList, 'function');
    assert.ok(Object.keys(packRender).length >= 81);
  });
});

describe('asset store, cursor, inversion, and cache', () => {
  it('loads real PNG and rgb565-indexed images through fetchBytes', async () => {
    const renderer = makeRenderer();
    const ea = await renderer.loadImage(itemOfId(EA_ID).url, 'png');
    assert.equal(ea.kind, 'rop1-image565');
    assert.deepEqual([ea.width, ea.height], [69, 78]);
    const again = await renderer.loadImage(itemOfId(EA_ID).url, 'png');
    assert.equal(again, ea);
    const cancel = await renderer.loadImage(itemOfId(CANCEL_ID).url, 'rgb565-indexed');
    assert.deepEqual([cancel.width, cancel.height], [20, 20]);
    assert.ok(renderer.cache.size >= 2);
  });

  it('invertCountOf mirrors Renderer including the mapInverted fallback', () => {
    const renderer = makeRenderer();
    assert.equal(renderer.invertCountOf(null), 0);
    assert.equal(renderer.invertCountOf({}), 0);
    assert.equal(renderer.invertCountOf({ invertCount: 0 }), 0);
    assert.equal(renderer.invertCountOf({ invertCount: 3 }), 3);
    assert.equal(renderer.invertCountOf({ mapInverted: true }), 1);
    assert.equal(renderer.invertCountOf({ mapInverted: false }), 0);
    assert.throws(() => renderer.invertCountOf({ invertCount: -1 }), RangeError);
    assert.throws(() => renderer.invertCountOf({ invertCount: 1.5 }), RangeError);
  });

  it('derivedBackground inverts a copy, caches per count, and spares the source', async () => {
    const renderer = makeRenderer();
    const source = await renderer.loadImage(itemOfId(MAP_BG_ID).url, 'png');
    const sourceWords = Uint16Array.from(source.words);
    assert.equal(renderer.derivedBackground(source, 'u', 0), source);
    const once = renderer.derivedBackground(source, 'u', 1);
    assert.notEqual(once, source);
    assert.equal(renderer.derivedBackground(source, 'u', 1), once);
    const spot = findOpaque(source);
    assert.ok(spot);
    assert.equal(once.words[spot.y * source.width + spot.x], sourceWords[spot.y * source.width + spot.x] ^ 0xffff);
    const twice = renderer.derivedBackground(source, 'u', 2);
    assert.deepEqual(twice.words, sourceWords);
    assert.deepEqual(source.words, sourceWords);
    renderer.clearImageCache();
    assert.equal(renderer.cache.size, 0);
    assert.equal(renderer.bgDerived.size, 0);
  });

  it('loadCursor returns null for absent/invalid and resolves real cursors', async () => {
    const renderer = makeRenderer();
    assert.equal(await renderer.loadCursor(null), null);
    assert.equal(await renderer.loadCursor({ kind: 'nope' }), null);
    assert.equal(await renderer.loadCursor({ kind: 'sprite', images: [], parts: [], x: 0, y: 0 }), null);
    const sprite = await renderer.loadCursor({
      kind: 'sprite', images: [itemOfId(EA_ID)], parts: [{ image: 0, x: 1, y: 2 }], x: 10, y: 20,
    });
    assert.equal(sprite.kind, 'sprite');
    assert.deepEqual([sprite.images[0].width, sprite.images[0].height], [69, 78]);
    assert.deepEqual([sprite.x, sprite.y], [10, 20]);
    const icon = await renderer.loadCursor({
      kind: 'icon', image: itemOfId(MOBILE_ID), x: 5, y: 6,
    });
    assert.equal(icon.image.width, 79);
    assert.equal(icon.anchor, 8);
  });
});

describe('direct draw primitives', () => {
  it('drawAnchored paints opaque pixels at the anchor top-left and honors alpha 0', async () => {
    const renderer = makeRenderer();
    const img = await renderer.loadImage(itemOfId(EA_ID).url, 'png');
    const spot = findOpaque(img);
    assert.ok(spot);
    renderer.clear();
    renderer.drawAnchored(img, 0, 0, 9, 1);
    assert.equal(pixel(renderer, spot.x, spot.y), spot.word);
    const before = Uint16Array.from(renderer.fb.words);
    renderer.drawAnchored(img, 0, 0, 9, 0, true);
    assert.deepEqual(renderer.fb.words, before);
  });

  it('drawSpriteParts skips out-of-range parts only with nativeGbm', async () => {
    const renderer = makeRenderer();
    const img = await renderer.loadImage(itemOfId(EA_ID).url, 'png');
    renderer.clear();
    renderer.drawSpriteParts([img], [{ image: 9, x: 0, y: 0 }], 0, 0, 1, false, true);
    assert.equal(anyNonZeroInRect(renderer, 0, 0, 240, 400), false);
    assert.throws(
      () => renderer.drawSpriteParts([img], [{ image: 9, x: 0, y: 0 }], 0, 0, 1),
      /sprite part images\[9\] missing/,
    );
  });

  it('drawRunText requires a font and centers with the native +1 width', () => {
    const renderer = new Rop1Renderer(null, { fetchBytes, policy: patched });
    assert.throws(() => renderer.drawRunText('A', 10, 10, '#fff'), /font required/);
    renderer.setFont(font);
    renderer.clear();
    renderer.drawRunText('AA', 20, 20, '#fff', 'left');
    let minLeft = 240;
    for (let x = 0; x < 240; x += 1) if (pixel(renderer, x, 25) !== 0) { minLeft = x; break; }
    assert.equal(minLeft, 20);
    renderer.clear();
    renderer.drawRunText('AA', 20, 20, '#fff', 'center');
    let minCenter = 240;
    for (let x = 0; x < 240; x += 1) if (pixel(renderer, x, 25) !== 0) { minCenter = x; break; }
    assert.ok(minCenter < 20, `centered pen starts left of 20, got ${minCenter}`);
    assert.throws(() => renderer.drawRunText('A', Number.NaN, 10, '#fff'), TypeError);
  });

  it('drawText centers its run and paintMask blackens outside the disc', async () => {
    const renderer = makeRenderer();
    renderer.clear();
    renderer.drawText({ text: 'HELLO', x: 120, y: 100, color: '#fff' });
    assert.equal(anyNonZeroInRect(renderer, 80, 100, 80, 15), true);
    renderer.fb.clear(0xffff);
    renderer.paintMask(120, 200, 60, { x: 0, y: 0, w: 240, h: 400 }, false);
    assert.equal(pixel(renderer, 0, 0), 0);
    assert.equal(pixel(renderer, 120, 200), 0xffff);
  });

  it('createContextShim draws into the default and a custom framebuffer', () => {
    const renderer = makeRenderer();
    renderer.clear();
    const shim = renderer.createContextShim();
    shim.fillStyle = '#ff0000';
    shim.fillRect(0, 0, 5, 5);
    assert.equal(pixel(renderer, 0, 0), 0xf800);
    const other = new packRender.Rop1Fb565(10, 10);
    const before = pixel(renderer, 0, 0);
    const shim2 = renderer.createContextShim(other);
    shim2.fillStyle = '#ffffff';
    shim2.fillRect(0, 0, 3, 3);
    assert.equal(other.words[0], 0xffff);
    assert.equal(pixel(renderer, 0, 0), before);
  });

  it('snapshotFb, restoreFb, and toRgb565Bytes round-trip the words', async () => {
    const renderer = makeRenderer();
    const img = await renderer.loadImage(itemOfId(EA_ID).url, 'png');
    renderer.clear();
    renderer.drawAnchored(img, 0, 0, 9, 1);
    const snap = renderer.snapshotFb();
    assert.notEqual(snap, renderer.fb);
    assert.deepEqual(snap.words, renderer.fb.words);
    const snapWords = Uint16Array.from(snap.words);
    renderer.clear();
    assert.equal(anyNonZeroInRect(renderer, 0, 0, 240, 400), false);
    assert.deepEqual(snap.words, snapWords);
    renderer.restoreFb(snap);
    assert.deepEqual(renderer.fb.words, snapWords);
    const bytes = renderer.toRgb565Bytes();
    assert.equal(bytes.length, 240 * 400 * 2);
    assert.equal(bytes[0] | (bytes[1] << 8), renderer.fb.words[0]);
    const out = new Uint8Array(240 * 400 * 2);
    assert.equal(renderer.toRgb565Bytes(out), out);
  });
});

describe('startup splash via ui-plans', () => {
  it('paints the white frame with the real EA/mobile children at native anchors', async () => {
    const renderer = makeRenderer();
    const ea = await renderer.loadImage(itemOfId(EA_ID).url, 'png');
    const mobile = await renderer.loadImage(itemOfId(MOBILE_ID).url, 'png');
    assert.deepEqual([ea.width, ea.height], [69, 78]);
    assert.deepEqual([mobile.width, mobile.height], [79, 17]);
    const list = packRender.startupSplashToDrawList(ea, mobile);
    assertFrozenList(list);
    assert.deepEqual(
      { op: list.ops[0].op, w: list.ops[0].w, h: list.ops[0].h, color: list.ops[0].color },
      { op: 'fillRect', w: 240, h: 400, color: '#ffffff' },
    );
    assert.deepEqual([list.ops[1].image, list.ops[1].x, list.ops[1].y], [ea, 86, 142]);
    assert.deepEqual([list.ops[2].image, list.ops[2].x, list.ops[2].y], [mobile, 81, 220]);
    packRender.executeDrawList(renderer.fb, list, { font });
    assert.equal(pixel(renderer, 0, 0), 0xffff);
    const spot = findOpaque(ea);
    assert.ok(spot);
    assert.equal(pixel(renderer, 86 + spot.x, 142 + spot.y), spot.word);
  });
});

describe('title rendering', () => {
  function titleState() {
    return {
      screen: 'title',
      bgm: 'title-bgm',
      background: itemOfId(TITLE_BG_ID),
      backgroundAnchor: { x: 120, y: 200, anchor: 0x12 },
      group: [itemOfId(EA_ID)],
      corner: itemOfId(MOBILE_ID),
      ops: [
        { op: 'sprite', images: [itemOfId(EA_ID)], parts: [{ image: 0, x: 0, y: 0 }], x: 20, y: 20, alpha: 0.5 },
        { op: 'image', index: 0, x: 30, y: 40, anchor: 9, alpha: 1 },
        { op: 'corner', x: 50, y: 60, anchor: 9, alpha: 0.5 },
        { op: 'text', text: 'ROOM', x: 120, y: 300, color: '#ffffff' },
      ],
    };
  }

  it('paints through render(), notifies BGM once, and records a frozen list', async () => {
    const renderer = makeRenderer();
    const bgmCalls = [];
    renderer.setEffectsHost({ playBg: (id) => bgmCalls.push(id) });
    assert.equal(await renderer.render(titleState()), 'painted');
    assert.deepEqual(bgmCalls, ['title-bgm']);
    assert.equal(await renderer.render(titleState()), 'painted');
    assert.deepEqual(bgmCalls, ['title-bgm']);
    assertFrozenList(renderer.lastDrawList);
    assert.equal(renderer.lastDrawList.tag, 'planTitleDrawList');
    assert.equal(renderer.lastDrawList.ops[0].op, 'clear');
    assert.ok(renderer.lastDrawList.ops.some((op) => op.op === 'textLine' && op.text === 'ROOM'));
    assert.equal(anyNonZeroInRect(renderer, 0, 0, 240, 400), true);
    const bgItem = imageById.get(TITLE_BG_ID);
    assert.deepEqual([bgItem.width, bgItem.height], [240, 206]);
  });

  it('a stale title generation returns stale without touching the framebuffer', async () => {
    const renderer = makeRenderer();
    assert.equal(await renderer.render(titleState()), 'painted');
    const before = Uint16Array.from(renderer.fb.words);
    const staleGeneration = renderer.generation;
    renderer.invalidate();
    assert.equal(await renderer.renderTitle(titleState(), staleGeneration), 'stale');
    assert.deepEqual(renderer.fb.words, before);
  });

  it('render() rejects missing and unknown screens 1:1', async () => {
    const renderer = makeRenderer();
    await assert.rejects(() => renderer.render({}), /state\.screen/);
    await assert.rejects(() => renderer.render({ screen: 'nope' }), /unknown screen nope/);
  });
});

describe('map rendering, inversion, spotlight, and shake', () => {
  function mapState(overrides = {}) {
    return {
      screen: 'map',
      background: itemOfId(MAP_BG_ID), mapW: 206, mapH: 206, camera: { x: 0, y: 0 },
      sprites: [{ x: 150, y: 10, images: [itemOfId(EA_ID)], parts: [{ image: 0, x: 0, y: 0 }] }],
      markers: [{ x: 5, y: 5 }],
      cursor: { kind: 'icon', image: itemOfId(MOBILE_ID), x: 20, y: 20, anchor: 9 },
      invertCount: 0,
      ...overrides,
    };
  }

  it('renderMap returns viewport geometry and paints background, sprite, cursor, markers', async () => {
    const renderer = makeRenderer();
    const geometry = await renderer.render(mapState());
    assert.deepEqual(geometry, viewportGeometry(206, 206, 0, 0));
    assertFrozenList(renderer.lastDrawList);
    assert.equal(renderer.lastDrawList.tag, 'planMapDrawList');
    const bg = await renderer.loadImage(itemOfId(MAP_BG_ID).url, 'png');
    const spot = findOpaque(bg, (x, y) => x >= 120 && y <= 40);
    assert.ok(spot);
    assert.equal(pixel(renderer, 17 + spot.x, 97 + spot.y), spot.word);
    assert.ok(renderer.lastDrawList.ops.some((op) => op.op === 'blit' && op.image === bg));
    assert.ok(renderer.lastDrawList.ops.some((op) => op.op === 'strokeRect'));
  });

  it('invertCount 0 vs 1 flips only the background copy', async () => {
    const renderer = makeRenderer();
    const bg = await renderer.loadImage(itemOfId(MAP_BG_ID).url, 'png');
    const sourceWords = Uint16Array.from(bg.words);
    const spot = findOpaque(bg, (x, y) => x >= 120 && y <= 40);
    assert.ok(spot);
    const sx = 17 + spot.x;
    const sy = 97 + spot.y;
    await renderer.render(mapState());
    assert.equal(pixel(renderer, sx, sy), spot.word);
    await renderer.render(mapState({ invertCount: 1 }));
    assert.equal(pixel(renderer, sx, sy), spot.word ^ 0xffff);
    assert.deepEqual(bg.words, sourceWords);
  });

  it('a stale map generation returns null without painting', async () => {
    const renderer = makeRenderer();
    await renderer.render(mapState());
    const before = Uint16Array.from(renderer.fb.words);
    const gen = renderer.generation;
    renderer.invalidate();
    assert.equal(await renderer.renderMap(mapState(), gen), null);
    assert.deepEqual(renderer.fb.words, before);
  });

  it('focus spotlight emits a maskShape op and blackens outside the disc', async () => {
    const renderer = makeRenderer();
    const state = sceneState({
      hud: null,
      map: {
        background: itemOfId(MAP_BG_ID), mapW: 206, mapH: 206, camera: { x: 0, y: 0 },
        sprites: [], markers: [], cursor: null, invertCount: 0,
        focusSpot: { x: 100, y: 100, phase: 'spot' },
      },
    });
    const result = await renderer.render({ ...state, screen: 'scene' });
    assert.equal(result.status, 'painted');
    const mask = renderer.lastDrawList.ops.find((op) => op.op === 'maskShape');
    assert.ok(mask);
    assert.equal(mask.radius, 60);
    assert.deepEqual([mask.cx, mask.cy], [117, 197]);
    assert.equal(pixel(renderer, 17, 97), 0);
  });

  it('native shake shifts the resolved geometry origin and the painted background', async () => {
    const renderer = makeRenderer();
    const bg = await renderer.loadImage(itemOfId(MAP_BG_ID).url, 'png');
    const spot = findOpaque(bg, (x, y) => x >= 120 && y >= 10 && y <= 40);
    assert.ok(spot);
    const base = await renderer.prepareScene(sceneState({ hud: null }));
    assert.equal(base.status, 'ready');
    assert.equal(base.geometry.originX, 17);
    renderer.commitPreparedScene(base);
    assert.equal(pixel(renderer, 17 + spot.x, 97 + spot.y), spot.word);
    const shakenState = sceneState({ hud: null });
    shakenState.map = { ...shakenState.map, nativeShake: { dx: 3, dy: -2 } };
    const shaken = await renderer.prepareScene(shakenState);
    assert.equal(shaken.geometry.originX, 20);
    assert.equal(shaken.geometry.originY, 95);
    renderer.commitPreparedScene(shaken);
    assert.equal(pixel(renderer, 20 + spot.x, 95 + spot.y), spot.word);
  });
});

/** Full dialogue scene: face + frame + namebox + HUD label + text page. */
function dialogueState() {
  return sceneState({
    face: {
      images: [itemOfId(EA_ID)], partsBase: [{ image: 0, x: 0, y: 0 }], partsExpr: [],
      x: 180, y: 120,
    },
    frame: { x: 1, y: 328, w: 238, h: 57, fillAlpha: 150 / 255, border: '#aaa' },
    name: {
      text: '이름', x: 6, y: 315, align: 'left', color: '#000',
      box: { x: 1, y: 313, w: 43, h: 15 }, slants: [{ x: 44, y: 314, w: 2, h: 14 }],
    },
    text: {
      page: {
        lines: [{
          items: [
            { kind: 'glyph', char: '가', x: 0, y: 0, drawX: 0 },
            { kind: 'glyph', char: 'A', x: 11, y: 0, drawX: 11 },
          ],
        }],
      },
      x: 11, y: 337,
    },
    popup: { keywordId: 0 },
    arrow: { image: itemOfId(MOBILE_ID), x: 219, y: 380, up: true },
    timer: { remainingMs: 61000 },
    timerStrip: itemOfId(TITLE_BG_ID),
    effectSprite: { images: [itemOfId(EA_ID)], parts: [{ image: 0, x: 0, y: 0 }], x: 150, y: 200 },
    title: {
      counter: 10, text: '방 제목', showW: 240, showBottom: 348,
      nativeRgb565: true, floor: 1, badgeImage: itemOfId(EA_ID),
    },
  });
}

describe('composed scene: HUD, dialogue, namebox, and text page', () => {
  it('paints in native Z-order with HUD, timer, dialogue, popup, arrow, title', async () => {
    const renderer = makeRenderer();
    const result = await renderer.render(dialogueState());
    assert.equal(result.status, 'painted');
    assertFrozenList(renderer.lastDrawList);
    assert.equal(renderer.lastDrawList.tag, 'planSceneDrawList');
    const ops = renderer.lastDrawList.ops;
    const bg = await renderer.loadImage(itemOfId(MAP_BG_ID).url, 'png');
    const hudUi = await Promise.all(recordItems('p/_IMG_G_UI').map(
      (item) => renderer.loadImage(item.url, item.format),
    ));
    const index = {
      map: opIndex(ops, (op) => op.op === 'blit' && op.image === bg, 'map bg'),
      outer: opIndex(ops, (op) => op.op === 'fillRect' && op.w === 240 && op.h === 52, 'hud outer'),
      timer: opIndex(ops, (op) => op.op === 'blit' && op.sw === 9, 'timer digit'),
      effect: opIndex(ops, (op) => op.op === 'blit' && op.x === 150 && op.y === 200, 'effect sprite'),
      face: opIndex(ops, (op) => op.op === 'blit' && op.x === 180 && op.y === 120, 'face'),
      frame: opIndex(ops, (op) => op.op === 'fillAlphaRect' && op.y === 328, 'text frame'),
      namebox: opIndex(ops, (op) => op.op === 'fillAlphaRect' && op.y === 313, 'namebox'),
      name: opIndex(ops, (op) => op.op === 'textLine' && op.text === '이름', 'name text'),
      textRight: opIndex(ops, (op) => op.op === 'blit' && op.image === hudUi[5], 'hud text-right'),
      text: opIndex(ops, (op) => op.op === 'textPage', 'text page'),
      popup: opIndex(ops, (op) => op.op === 'fillRect' && op.y === 140, 'popup'),
      arrow: opIndex(ops, (op) => op.op === 'blit' && op.x === 219 && op.y === 379, 'arrow'),
      title: opIndex(ops, (op) => op.op === 'fillAlphaRect' && op.y === 161 && op.h === 31, 'title band'),
    };
    const ordered = Object.values(index);
    for (let i = 1; i < ordered.length; i += 1) {
      assert.ok(ordered[i] > ordered[i - 1], `Z-order step ${i}`);
    }
    // Namebox white-180 fill over black, glyph ink in the text page band.
    assert.notEqual(pixel(renderer, 2, 314), 0);
    assert.notEqual(pixel(renderer, 2, 314), 0xffff);
    assert.equal(anyNonZeroInRect(renderer, 11, 337, 30, 12), true);
    // Full-bottom HUD labels/backing reach the bottom band.
    assert.equal(anyNonZeroInRect(renderer, 0, 389, 240, 11), true);
    // Background pixel survives under no overlay/effect at that spot.
    const spot = findOpaque(bg, (x, y) => x >= 120 && y <= 40);
    assert.ok(spot);
    assert.equal(pixel(renderer, 17 + spot.x, 97 + spot.y), spot.word);
  });

  it('renderScene stale returns stale geometry without painting', async () => {
    const renderer = makeRenderer();
    await renderer.render(dialogueState());
    const before = Uint16Array.from(renderer.fb.words);
    const gen = renderer.generation;
    renderer.invalidate();
    const result = await renderer.renderScene(dialogueState(), gen);
    assert.deepEqual(result, { status: 'stale', geometry: null });
    assert.deepEqual(renderer.fb.words, before);
  });
});

describe('prepareScene and commitPreparedScene atomicity', () => {
  it('prepareScene returns ready with generation and resolved assets', async () => {
    const renderer = makeRenderer();
    const prepared = await renderer.prepareScene(dialogueState());
    assert.equal(prepared.status, 'ready');
    assert.equal(prepared.generation, renderer.generation);
    assert.ok(prepared.resolved.background);
    assert.equal(prepared.resolved.hudUi.length, 6);
    assert.equal(prepared.resolved.hudTouch.width, 76);
  });

  it('a prepare invalidated mid-load resolves stale', async () => {
    const renderer = makeRenderer();
    const pending = renderer.prepareScene(dialogueState());
    renderer.invalidate();
    const prepared = await pending;
    assert.equal(prepared.status, 'stale');
    assert.equal(prepared.geometry, null);
    assert.notEqual(prepared.generation, renderer.generation);
  });

  it('committing a stale prepared scene paints nothing', async () => {
    const renderer = makeRenderer();
    renderer.clear();
    const before = Uint16Array.from(renderer.fb.words);
    const prepared = await renderer.prepareScene(dialogueState());
    renderer.invalidate();
    assert.deepEqual(renderer.commitPreparedScene(prepared), { status: 'stale', geometry: null });
    assert.deepEqual(renderer.fb.words, before);
  });

  it('staged choice success paints the title after the choice on the live fb', async () => {
    const renderer = makeRenderer();
    const liveFb = renderer.fb;
    const liveCtx = renderer.ctx;
    let seenTarget = null;
    const prepared = await renderer.prepareScene(dialogueState());
    const result = renderer.commitPreparedScene(prepared, {
      choice: (target) => {
        seenTarget = target;
        target.ctx.fillStyle = '#ffffff';
        target.ctx.fillRect(0, 0, 8, 8);
        target.drawRunText('OK', 30, 30, '#fff', 'left');
      },
    });
    assert.equal(result.status, 'painted');
    assert.equal(result.geometry, prepared.geometry);
    assert.equal(renderer.fb, liveFb);
    assert.equal(renderer.ctx, liveCtx);
    assert.ok(seenTarget);
    assert.notEqual(seenTarget.fb, liveFb);
    assert.equal(seenTarget.ctx.fb, seenTarget.fb);
    assert.equal(seenTarget.ctx.canvas.width, 240);
    assert.equal(pixel(renderer, 0, 0), 0xffff);
    assertFrozenList(renderer.lastDrawList);
    assert.ok(renderer.lastDrawList.ops.some(
      (op) => op.op === 'fillAlphaRect' && op.y === 161 && op.h === 31,
    ));
  });

  it('choice returning ops has them executed and recorded', async () => {
    const renderer = makeRenderer();
    const red = packRender.opFillRect(0, 0, 4, 4, '#ff0000');
    const prepared = await renderer.prepareScene(sceneState({ hud: null }));
    const result = renderer.commitPreparedScene(prepared, { choice: () => [red] });
    assert.equal(result.status, 'painted');
    assert.equal(pixel(renderer, 0, 0), 0xf800);
    assert.ok(renderer.lastDrawList.ops.includes(red));
  });

  it('a throwing choice rolls back: live words stay byte-identical', async () => {
    const renderer = makeRenderer();
    const first = await renderer.prepareScene(dialogueState());
    renderer.commitPreparedScene(first);
    const liveFb = renderer.fb;
    const liveCtx = renderer.ctx;
    const before = Uint16Array.from(renderer.fb.words);
    const prepared = await renderer.prepareScene(dialogueState());
    assert.throws(
      () => renderer.commitPreparedScene(prepared, {
        choice: (target) => {
          target.ctx.fillStyle = '#ffffff';
          target.ctx.fillRect(0, 0, 240, 400);
          throw new Error('choice boom');
        },
      }),
      /choice boom/,
    );
    assert.equal(renderer.fb, liveFb);
    assert.equal(renderer.ctx, liveCtx);
    assert.deepEqual(renderer.fb.words, before);
  });

  it('acquire-only commits directly and restores the prior paint policy', async () => {
    const renderer = makeRenderer();
    const otherPolicy = { isEnabled: () => false, patchFired: () => {} };
    const state = dialogueState();
    state.patchPolicy = otherPolicy;
    const prepared = await renderer.prepareScene(state);
    const result = renderer.commitPreparedScene(prepared, {
      acquire: (target) => {
        target.ctx.fillStyle = '#ff0000';
        target.ctx.fillRect(20, 20, 4, 4);
      },
    });
    assert.equal(result.status, 'painted');
    assert.equal(pixel(renderer, 20, 20), 0xf800);
    assert.equal(renderer.paintPolicy, patched);
  });

  it('direct paintComposedScene runs callbacks in Z-order and executes returned ops', async () => {
    const renderer = makeRenderer();
    const resolved = await renderer.resolveSceneAssets(dialogueState());
    const green = packRender.opFillRect(10, 10, 4, 4, '#00ff00');
    const order = [];
    const result = renderer.paintComposedScene(resolved, {
      choice: () => { order.push('choice'); return [green]; },
      acquire: (target) => {
        order.push('acquire');
        assert.equal(target, renderer);
        target.ctx.fillStyle = '#0000ff';
        target.ctx.fillRect(30, 10, 4, 4);
      },
    });
    assert.equal(result.status, 'painted');
    assert.deepEqual(order, ['choice', 'acquire']);
    assert.equal(pixel(renderer, 10, 10), 0x07e0);
    assert.equal(pixel(renderer, 30, 10), 0x001f);
    assert.ok(renderer.lastDrawList.ops.includes(green));
    assert.ok(renderer.lastDrawList.ops.some((op) => op.op === 'fillAlphaRect' && op.y === 161));
  });
});

describe('minimap overlay, popup, and status', () => {
  function minimapPlan() {
    return {
      available: true,
      note: { x: 120, y: 200, parts: [{ image: 0, x: 0, y: 0 }], images: [itemOfId(EA_ID)] },
      drawList: [{ x: 120, y: 200, parts: [{ image: 0, x: 10, y: 10 }], images: [itemOfId(MOBILE_ID)] }],
      currentRoomDraw: { x: 120, y: 200, parts: [{ image: 0, x: 20, y: 20 }], images: [itemOfId(EA_ID)] },
      titles: [
        { text: '3층', x: 120, y: 124, color: '#000', align: 'right' },
        { text: '방이름', x: 190, y: 124, color: '#000', align: 'right' },
      ],
    };
  }

  it('unavailable and already-invalid plans paint nothing', async () => {
    const renderer = makeRenderer();
    renderer.fb.clear(0xffff);
    const before = Uint16Array.from(renderer.fb.words);
    assert.equal(await renderer.renderMinimapOverlay({ available: false }), 'unavailable');
    const gen = renderer.generation;
    assert.equal(await renderer.renderMinimapOverlay(minimapPlan(), { isValid: () => false }), 'stale');
    assert.equal(renderer.generation, gen);
    assert.deepEqual(renderer.fb.words, before);
  });

  it('painted minimap dims, blits rooms, right-aligns titles, and validates cancel art', async () => {
    const renderer = makeRenderer();
    renderer.fb.clear(0xffff);
    const result = await renderer.renderMinimapOverlay(minimapPlan(), { cancel: itemOfId(CANCEL_ID) });
    assert.equal(result, 'painted');
    assertFrozenList(renderer.lastDrawList);
    assert.equal(renderer.lastDrawList.tag, 'planMinimapDrawList');
    const [dimmer] = renderer.lastDrawList.ops;
    assert.deepEqual(
      { op: dimmer.op, w: dimmer.w, h: dimmer.h, alpha: dimmer.alpha },
      { op: 'fillAlphaRect', w: 240, h: 400, alpha: 200 },
    );
    assert.ok(renderer.lastDrawList.ops.some((op) => op.op === 'blit' && op.x === 220 && op.y === 380));
    assert.ok(renderer.lastDrawList.ops.some((op) => op.op === 'textLine' && op.text === '3층'));
    assert.notEqual(pixel(renderer, 5, 5), 0xffff);
    await assert.rejects(
      () => renderer.renderMinimapOverlay(minimapPlan(), { cancel: itemOfId(EA_ID) }),
      /minimap cancel/,
    );
  });

  it('paintPopup records the frozen popup list and blacks the box', () => {
    const renderer = makeRenderer();
    renderer.fb.clear(0xffff);
    renderer.paintPopup({ keywordId: 0 });
    assertFrozenList(renderer.lastDrawList);
    assert.equal(renderer.lastDrawList.tag, 'planPopupDrawList');
    const fill = renderer.lastDrawList.ops[0];
    assert.equal(fill.op, 'fillRect');
    assert.equal(pixel(renderer, fill.x + 2, fill.y + 2), 0);
    assert.ok(renderer.lastDrawList.ops.some((op) => op.text === '키워드 입수'));
  });

  it('renderStatus clears to black and stamps centered lines at 22px pitch', async () => {
    const renderer = makeRenderer();
    renderer.fb.clear(0xffff);
    renderer.renderStatus({ lines: ['HELLO', 'WORLD'] });
    assertFrozenList(renderer.lastDrawList);
    assert.equal(renderer.lastDrawList.tag, 'planStatusDrawList');
    assert.deepEqual(renderer.lastDrawList.ops.map((op) => op.op), ['clear', 'textLine', 'textLine']);
    assert.deepEqual(
      renderer.lastDrawList.ops.slice(1).map((op) => [op.x, op.y, op.align]),
      [[120, 150, 'center'], [120, 172, 'center']],
    );
    assert.equal(pixel(renderer, 0, 0), 0);
    assert.equal(anyNonZeroInRect(renderer, 60, 150, 120, 12), true);
    const viaRender = makeRenderer();
    await viaRender.render({ screen: 'status', lines: ['HELLO'] });
    assert.equal(viaRender.lastDrawList.tag, 'planStatusDrawList');
  });
});

describe('notebook, game over, and credits via ui-plans', () => {
  async function loadGroup(renderer, name) {
    return Promise.all(recordItems(name).map((item) => renderer.loadImage(item.url, item.format)));
  }

  it('notebook plan executes the real menu groups onto the framebuffer', async () => {
    const renderer = makeRenderer();
    const ea = await renderer.loadImage(itemOfId(EA_ID).url, 'png');
    const assets = {
      noteImages: [ea],
      noteParts: Array.from({ length: 81 }, () => ({ image: 0, x: 0, y: 0 })),
      rmni: await loadGroup(renderer, 'p/RMNI'),
      rmnt: await loadGroup(renderer, 'p/RMNT'),
      rmgm: await loadGroup(renderer, 'p/RMGM'),
      rmi: await loadGroup(renderer, 'p/RMI'),
      rpt1: await loadGroup(renderer, 'c/RPT1'),
    };
    const ops = {
      tab: 0,
      draws: [
        { op: 'tab-icon', child: 5, x: 14, y: 94, anchor: 9 },
        { op: 'name', itemType: 13, cx: 117, y: 214, empty: false, preview: false },
        { op: 'desc-frame', x: 1, y: 323, w: 238, h: 57 },
        { op: 'desc-text', overview: false, itemType: 13, x: 11, y: 332 },
        { op: 'cancel', child: 9, x: 240, y: 400, anchor: 0x24 },
      ],
    };
    const texts = {
      itemName: (t) => `이름${t}`,
      itemDsc: (t) => `설명${t}`,
      bagName: '가방',
      emptySlot: '빈 슬롯',
      uiText: (id) => `라벨${id}`,
    };
    const list = packRender.notebookPlanToDrawList(ops, assets, texts, {}, font);
    assertFrozenList(list);
    assert.equal(list.tag, 'notebook');
    assert.ok(list.ops.some((op) => op.op === 'blit' && op.image === assets.rmni[5] && op.x === 14 && op.y === 94));
    assert.ok(list.ops.some((op) => op.op === 'textLine' && op.text === '이름13'));
    packRender.executeDrawList(renderer.fb, list, { font, policy: patched });
    assert.equal(anyNonZeroInRect(renderer, 0, 0, 240, 400), true);
  });

  it('game-over plan executes real images and bars onto the framebuffer', async () => {
    const renderer = makeRenderer();
    const ea = await renderer.loadImage(itemOfId(EA_ID).url, 'png');
    const mobile = await renderer.loadImage(itemOfId(MOBILE_ID).url, 'png');
    const list = packRender.gameOverPlanToDrawList({
      ops: [
        { op: 'fill' },
        { op: 'image', group: 'rem0', child: 0, x: 120, y: 210, anchor: 0x12, alpha: 0.5, nativeAlpha: true },
        { op: 'bars', mode: 0, height: 27, alpha: 0.5 },
      ],
    }, { rem0: [ea, mobile] });
    assertFrozenList(list);
    assert.equal(list.tag, 'game-over');
    assert.deepEqual(list.ops[0], { op: 'clear', word: 0 });
    packRender.executeDrawList(renderer.fb, list, { font, policy: patched });
    assert.equal(anyNonZeroInRect(renderer, 100, 180, 40, 60), true);
    assert.equal(pixel(renderer, 0, 0), 0);
  });

  it('credits plan executes glyph lines and bands onto the framebuffer', () => {
    const renderer = makeRenderer();
    const plan = creditsPlan(
      { owner: {}, revision: 1, generation: 2, phase: 2, y: 120, counter: 5, threshold: 100 },
      { roll: '롤 텍스트', end: '끝;두째줄' },
    );
    const list = packRender.creditsPlanToDrawList(plan, font);
    assertFrozenList(list);
    assert.equal(list.tag, 'credits');
    assert.equal(list.ops.filter((op) => op.op === 'glyphs').length, 2);
    packRender.executeDrawList(renderer.fb, list, { font, policy: patched });
    assert.equal(anyNonZeroInRect(renderer, 80, 120, 80, 30), true);
    assert.equal(pixel(renderer, 0, 0), 0);
  });
});

describe('executeUiDrawList hook and staged terminal commit', () => {
  it('executeUiDrawList paints onto renderer.fb, records the list, and returns painted', () => {
    const renderer = makeRenderer();
    renderer.clear();
    const list = uiEnvelope([packRender.opFillRect(0, 0, 4, 4, '#ff0000')]);
    assert.equal(renderer.executeUiDrawList(list), 'painted');
    assert.equal(renderer.lastDrawList, list);
    assert.equal(pixel(renderer, 0, 0), 0xf800);
    // executeDrawListOn paints onto the supplied fb and returns the list itself.
    const stage = new packRender.Rop1Fb565(240, 400);
    const stageList = uiEnvelope([packRender.opFillRect(10, 10, 4, 4, '#00ff00')]);
    assert.equal(renderer.executeDrawListOn(stage, stageList), stageList);
    assert.equal(stage.words[10 * 240 + 10], 0x07e0);
    assert.equal(renderer.lastDrawList, list);
  });

  it('stageAndCommitTerminalPlan commits facade.executeUiDrawList pixels and records the staged list', () => {
    const renderer = makeRenderer();
    renderer.clear();
    const sentinel = uiEnvelope([packRender.opFillRect(20, 20, 2, 2, '#0000ff')]);
    renderer.lastDrawList = sentinel;
    const list = uiEnvelope([packRender.opFillRect(0, 0, 4, 4, '#ff0000')]);
    let seenFacade = null;
    const result = stageAndCommitTerminalPlan(renderer, {}, {}, (facade) => {
      seenFacade = facade;
      return facade.executeUiDrawList(list);
    }, () => true);
    assert.equal(result, 'painted');
    assert.equal(seenFacade.fb.kind, 'rop1-fb565');
    assert.notEqual(seenFacade.fb, renderer.fb);
    assert.equal(pixel(renderer, 0, 0), 0xf800);
    assert.equal(renderer.lastDrawList, list);
  });

  it('a throw after facade.executeUiDrawList leaves fb words and lastDrawList unchanged', () => {
    const renderer = makeRenderer();
    renderer.clear();
    const sentinel = uiEnvelope([packRender.opFillRect(20, 20, 2, 2, '#0000ff')]);
    renderer.lastDrawList = sentinel;
    const before = Uint16Array.from(renderer.fb.words);
    const list = uiEnvelope([packRender.opFillRect(0, 0, 4, 4, '#ff0000')]);
    const result = stageAndCommitTerminalPlan(renderer, {}, {}, (facade) => {
      facade.executeUiDrawList(list);
      throw new Error('ui paint boom');
    }, () => true);
    assert.equal(result, 'failed');
    assert.deepEqual(renderer.fb.words, before);
    assert.equal(renderer.lastDrawList, sentinel);
  });

  it('stale isCurrent after facade.executeUiDrawList leaves fb words and lastDrawList unchanged', () => {
    const renderer = makeRenderer();
    renderer.clear();
    const sentinel = uiEnvelope([packRender.opFillRect(20, 20, 2, 2, '#0000ff')]);
    renderer.lastDrawList = sentinel;
    const before = Uint16Array.from(renderer.fb.words);
    const list = uiEnvelope([packRender.opFillRect(0, 0, 4, 4, '#ff0000')]);
    let alive = true;
    const result = stageAndCommitTerminalPlan(renderer, {}, {}, (facade) => {
      facade.executeUiDrawList(list);
      alive = false;
      return 'painted';
    }, () => alive);
    assert.equal(result, 'stale');
    assert.deepEqual(renderer.fb.words, before);
    assert.equal(renderer.lastDrawList, sentinel);
  });
});

describe('commitPreparedScene choice draw lists execute once', () => {
  /** Renderer whose plain scene leaves the (0, 0) origin pixel black. */
  async function rendererWithBlackOrigin() {
    const renderer = makeRenderer();
    const plain = await renderer.prepareScene(sceneState({ hud: null }));
    renderer.commitPreparedScene(plain);
    assert.equal(pixel(renderer, 0, 0), 0);
    return renderer;
  }

  function alphaEnvelope() {
    const op = packRender.opFillAlphaRect(0, 0, 4, 4, 128, [255, 255, 255]);
    return { op, envelope: uiEnvelope([op]) };
  }

  it('choice returning an envelope executes it once onto the stage and appends its ops', async () => {
    const renderer = await rendererWithBlackOrigin();
    const { op, envelope } = alphaEnvelope();
    const { once, twice } = alphaExecutionWords(envelope, 0, 0);
    assert.notEqual(once, twice);
    const prepared = await renderer.prepareScene(sceneState({ hud: null }));
    const result = renderer.commitPreparedScene(prepared, { choice: () => envelope });
    assert.equal(result.status, 'painted');
    assert.equal(pixel(renderer, 0, 0), once);
    assert.equal(renderer.lastDrawList.ops.filter((candidate) => candidate === op).length, 1);
  });

  it('choice using target.executeUiDrawList executes once and appends its ops', async () => {
    const renderer = await rendererWithBlackOrigin();
    const { op, envelope } = alphaEnvelope();
    const { once, twice } = alphaExecutionWords(envelope, 0, 0);
    assert.notEqual(once, twice);
    const prepared = await renderer.prepareScene(sceneState({ hud: null }));
    const result = renderer.commitPreparedScene(prepared, {
      choice: (target) => target.executeUiDrawList(envelope),
    });
    assert.equal(result.status, 'painted');
    assert.equal(pixel(renderer, 0, 0), once);
    assert.equal(renderer.lastDrawList.ops.filter((candidate) => candidate === op).length, 1);
  });

  it('calling target.executeUiDrawList and returning the same envelope does not execute twice', async () => {
    const renderer = await rendererWithBlackOrigin();
    const { op, envelope } = alphaEnvelope();
    const { once, twice } = alphaExecutionWords(envelope, 0, 0);
    assert.notEqual(once, twice);
    const prepared = await renderer.prepareScene(sceneState({ hud: null }));
    const result = renderer.commitPreparedScene(prepared, {
      choice: (target) => {
        target.executeUiDrawList(envelope);
        return envelope;
      },
    });
    assert.equal(result.status, 'painted');
    assert.equal(pixel(renderer, 0, 0), once);
    assert.equal(renderer.lastDrawList.ops.filter((candidate) => candidate === op).length, 1);
  });
});

test('parity suite leaves no DOM or canvas globals behind', () => {
  assert.equal(typeof globalThis.document, 'undefined');
  assert.equal(typeof globalThis.HTMLCanvasElement, 'undefined');
});



