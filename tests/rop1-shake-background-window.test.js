// Renderer-only regressions with decoded synthetic assets. The first case's
// edge is observed in the saved normal map101 replay (row4836, 249270ms),
// not a claim that this synthetic scene is an earned gameplay replay.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { Renderer } from '../src/render/renderer.js';
import { HUD_CHILD_DIMS, HUD_OUTER_LINES, HUD_OUTER_LINE_RGB } from '../src/render/native-hud.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const env = createSoftwareCanvas(process.cwd());
after(() => env.restore());

async function renderBackground({ w = 248, h = 206, camera = { x: 4, y: 0 }, shake,
  sprite = false, cursor = false, hud = false, badge = false, nativeBoundary = true,
  cursorSuffix, flipH = false, flipV = false } = {}) {
  const background = env.createCanvas(w, h);
  const source = background.getContext('2d');
  source.fillStyle = '#fff'; source.fillRect(0, 0, w, h);
  const canvas = env.createCanvas(240, 400), renderer = new Renderer(canvas);
  const images = new Map([['decoded-unit-background', background]]);
  const imageRef = (url, width, height, color) => {
    const image = env.createCanvas(width, height), ctx = image.getContext('2d');
    ctx.fillStyle = color; ctx.fillRect(0, 0, width, height); images.set(url, image); return { url };
  };
  const spriteRef = sprite ? imageRef('unit-sprite', 3, 3, '#f00') : null;
  const cursorRef = cursor ? imageRef('unit-cursor', 3, 3, '#00f') : null;
  renderer.loadImage = async url => {
    assert.ok(images.has(url), `unexpected asset ${url}`); return images.get(url);
  };
  const state = { screen: 'scene', map: { mapW: w, mapH: h, camera,
    background: { url: 'decoded-unit-background' }, markers: [], nativeCursorBoundary: nativeBoundary,
    bgTransform: { flipH, flipV },
    nativeCursorPaint: cursorSuffix === undefined ? undefined : () => cursorSuffix,
    sprites: sprite ? [{ x: 244, y: 50, images: [spriteRef], parts: [{ image: 0, x: 0, y: 0 }], nativeLcdClip: true }] : [],
    cursor: cursor ? { kind: 'icon', x: 244, y: 70, anchor: 9, image: cursorRef } : null,
    ...(shake === undefined ? {} : { nativeShake: shake }) } };
  if (hud) state.hud = { outer: true, ui: HUD_CHILD_DIMS.map(({ w, h }, i) => imageRef(`hud-${i}`, w, h, '#0f0')) };
  if (badge) {
    state.badge = { image: imageRef('unit-badge', 10, 12, '#0f0'), name: 'unit recipient' };
    renderer.drawRunText = () => {}; // Text raster is unrelated to edge-fill ordering.
  }
  const resolved = await renderer.resolveSceneAssets(state);
  const result = renderer.paintComposedScene(resolved);
  assert.equal(result.status, 'painted');
  return { geometry: resolved.geometry,
    pixels: canvas.getContext('2d').getImageData(0, 0, 240, 400).data,
    pixel: (x, y) => Array.from(canvas.getContext('2d').getImageData(x, y, 1, 1).data) };
}

function differingPixels(pixels, whiteRect) {
  const [left, top, width, height] = whiteRect;
  let different = 0;
  for (let y = 0; y < 400; y++) for (let x = 0; x < 240; x++) {
    const expected = x >= left && x < left + width && y >= top && y < top + height ? 255 : 0;
    const at = (y * 240 + x) * 4;
    if (pixels[at] !== expected || pixels[at + 1] !== expected || pixels[at + 2] !== expected || pixels[at + 3] !== 255) different++;
  }
  return different;
}

test('saved map101 shake boundary leaves the observed right four-pixel strip black', async () => {
  const h = await renderBackground({ shake: { dx: -5, dy: -2 } });
  assert.deepEqual([h.geometry.originX, h.geometry.originY], [-9, 95]);
  // Native RAW row4836 has black x235..238/y97..300, while the old full-image
  // paint leaves these 4*204=816 pixels white. Other pixels already agree.
  assert.equal(differingPixels(h.pixels, [0, 97, 235, 204]), 0);
});

test('unshaken native background retains the complete stationary show window', async () => {
  const h = await renderBackground({ shake: { dx: 0, dy: 0 } });
  assert.equal(differingPixels(h.pixels, [0, 97, 240, 206]), 0);
});

test('a scene without nativeShake retains its legacy complete background paint', async () => {
  const h = await renderBackground();
  assert.equal(differingPixels(h.pixels, [0, 97, 240, 206]), 0);
});

// Exact state4 post-draw rectangle conditions from native drawMap:
// left/top when camera-offset < 0; right/bottom when camera-offset > max.
// Equality does not paint. Positive X is a static-only branch: Pack1's
// normal UM_Rand(-5,0) cannot produce it. These are branch regressions.
for (const [name, opts, expected] of [
  ['negative offsets beyond both scroll maxima', { w: 248, h: 304, camera: { x: 4, y: 4 }, shake: { dx: -5, dy: -5 } }, [0, 52, 235, 291]],
  ['positive offsets beyond both scroll minima', { w: 248, h: 304, camera: { x: 4, y: 4 }, shake: { dx: 5, dy: 5 } }, [5, 57, 235, 291]],
  ['negative offsets exactly on both maxima', { w: 248, h: 304, camera: { x: 4, y: 4 }, shake: { dx: -4, dy: -4 } }, [0, 52, 240, 296]],
  ['positive offsets exactly on both minima', { w: 248, h: 304, camera: { x: 4, y: 4 }, shake: { dx: 4, dy: 4 } }, [0, 52, 240, 296]],
  ['shake inside a larger scrolled map', { w: 260, h: 320, camera: { x: 10, y: 12 }, shake: { dx: -5, dy: -5 } }, [0, 52, 240, 296]],
  ['centered small map with mixed-sign shake', { w: 200, h: 160, camera: { x: 0, y: 0 }, shake: { dx: -5, dy: 2 } }, [20, 122, 195, 158]],
]) test(`state4 edge fill: ${name}`, async () => {
  const h = await renderBackground(opts);
  assert.equal(differingPixels(h.pixels, expected), 0);
});

for (const [flipH, flipV] of [[true, false], [false, true], [true, true]]) {
  test(`shake edge fill survives background flip ${flipH}/${flipV}`, async () => {
    const h = await renderBackground({ shake: { dx: -5, dy: -2 }, flipH, flipV });
    assert.equal(differingPixels(h.pixels, [0, 97, 235, 204]), 0);
  });
}

test('shake blackens the strip after both ordinary sprite and native cursor paint', async () => {
  const h = await renderBackground({ shake: { dx: -5, dy: -2 }, sprite: true, cursor: true });
  assert.equal(differingPixels(h.pixels, [0, 97, 235, 204]), 0,
    'a background-only clip would leave sprite/cursor pixels in the black strip');
});

test('outer HUD remains a later owner outside the shaken map window', async () => {
  const h = await renderBackground({ shake: { dx: -5, dy: -2 }, hud: true });
  const { x, y } = HUD_OUTER_LINES[0], at = (y * 240 + x) * 4;
  assert.deepEqual(Array.from(h.pixels.slice(at, at + 4)), [HUD_OUTER_LINE_RGB, HUD_OUTER_LINE_RGB, HUD_OUTER_LINE_RGB, 255]);
  for (let y = 97; y <= 300; y++) for (let x = 235; x <= 238; x++) {
    const p = (y * 240 + x) * 4;
    assert.deepEqual(Array.from(h.pixels.slice(p, p + 4)), [0, 0, 0, 255]);
  }
});

test('native target badge is painted before full-map left/top shake edge fills', async () => {
  const h = await renderBackground({ w: 248, h: 304, camera: { x: 0, y: 0 },
    shake: { dx: 5, dy: 5 }, badge: true });
  assert.deepEqual(h.pixel(4, 60), [0, 0, 0, 255], 'left edge covers the badge first column');
  assert.deepEqual(h.pixel(8, 55), [0, 0, 0, 255], 'top edge covers the badge first rows');
  assert.deepEqual(h.pixel(5, 57), [0, 255, 0, 255], 'badge remains beyond both edge fills');
});

test('small-room target badge remains outside the map show clip', async () => {
  const h = await renderBackground({ w: 200, h: 160, camera: { x: 0, y: 0 },
    shake: { dx: -5, dy: 2 }, badge: true });
  assert.deepEqual(h.pixel(4, 55), [0, 255, 0, 255]);
  assert.deepEqual(h.pixel(13, 66), [0, 255, 0, 255]);
});

test('legacy non-native composition retains its external badge after map paint', async () => {
  const h = await renderBackground({ w: 248, h: 304, camera: { x: 0, y: 0 },
    nativeBoundary: false, badge: true });
  assert.deepEqual(h.pixel(4, 55), [0, 255, 0, 255]);
  assert.deepEqual(h.pixel(13, 66), [0, 255, 0, 255]);
});

test('a cursor-installed map effect replaces the prepared shake suffix', async () => {
  const h = await renderBackground({ shake: { dx: -5, dy: -2 },
    cursorSuffix: { mapEffect: { kind: 'flash', counter: 10, mode: 1 }, focusSpot: null } });
  assert.equal(differingPixels(h.pixels, [0, 97, 240, 206]), 0,
    'the new white flash must not receive old shake black strips');
});
