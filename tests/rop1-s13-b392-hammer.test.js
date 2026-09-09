// Approved ROP1-B392 (S13-V01): mounted + pure production path — the hammer
// drawn LAST strikes its own selected cell on an opaque pixel.
// Native: MiniGame_checkTouchPoint 0x532a4..0x53348 maps Break[1]=row*2+col
// on a 60x48 grid and MiniGame_Render 0x55164..0x551a4 draws six walls in
// ORDER_DRAW [1,0,2,3,5,4], then 0x551b8..0x55228 draws the hammer LAST at
// (x0+DRY_FIXED_X[sel%2]-5, y0+DRY_FIXED_Y[sel/2]-5) via SS_DrawSprite
// (seq Break[8], frame Break+0x34). Port must test the hammer's opaque pixel
// first and strike its own selected cell, then fall back to the B290 wall test.
import { describe, it, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildWallDrawList, createWallVisual, wallHitFromPoint } from '../src/minigames/wall.js';
import { loadSprites } from '../src/resources/sprites.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { groupChildren, loadManifest } from '../src/resources/assets.js';
import { createRasterMiniEnvironment } from '../tools/rop-audit/rop1-ui-cpu-audit.mjs';

function decodePng(buf) {
  if (buf[0] !== 0x89) throw new Error('png sig');
  let off = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idats = [];
  let palette = null;
  let trns = null;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') idats.push(data);
    else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8) throw new Error(`png ${width}x${height} bd${bitDepth} ct${colorType}`);
  const raw = zlib.inflateSync(Buffer.concat(idats));
  if (colorType === 3) {
    if (!palette) throw new Error(`palette png ${width}x${height} missing PLTE`);
    const paletteCount = palette.length / 3;
    const out = Buffer.alloc(width * height * 4);
    let pos = 0;
    let prevRow = Buffer.alloc(width);
    for (let y = 0; y < height; y += 1) {
      const filt = raw[pos];
      pos += 1;
      const row = raw.subarray(pos, pos + width);
      const cur = Buffer.alloc(width);
      for (let x = 0; x < width; x += 1) {
        const a = x >= 1 ? cur[x - 1] : 0;
        const b = prevRow[x];
        const c = x >= 1 ? prevRow[x - 1] : 0;
        let v;
        if (filt === 0) v = row[x];
        else if (filt === 1) v = (row[x] + a) & 0xff;
        else if (filt === 2) v = (row[x] + b) & 0xff;
        else if (filt === 3) v = (row[x] + ((a + b) >> 1)) & 0xff;
        else if (filt === 4) {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          v = (row[x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
        } else throw new Error(`filt ${filt}`);
        cur[x] = v;
        if (v >= paletteCount) throw new Error(`palette index ${v}`);
        const o = (y * width + x) * 4;
        out[o] = palette[v * 3];
        out[o + 1] = palette[v * 3 + 1];
        out[o + 2] = palette[v * 3 + 2];
        out[o + 3] = trns && v < trns.length ? trns[v] : 255;
      }
      prevRow = cur;
      pos += width;
    }
    return { width, height, rgba: out };
  }
  if (colorType !== 6) throw new Error(`png ${width}x${height} bd${bitDepth} ct${colorType}`);
  const stride = width * 4;
  const out = Buffer.alloc(height * stride);
  let pos = 0;
  for (let y = 0; y < height; y += 1) {
    const filt = raw[pos];
    pos += 1;
    const row = raw.subarray(pos, pos + stride);
    const prev = y === 0 ? Buffer.alloc(stride) : out.subarray((y - 1) * stride, y * stride);
    const cur = out.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x += 1) {
      const a = x >= 4 ? cur[x - 4] : 0;
      const b = prev[x];
      const c = x >= 4 ? prev[x - 4] : 0;
      let v = row[x];
      if (filt === 0) cur[x] = v;
      else if (filt === 1) cur[x] = (v + a) & 0xff;
      else if (filt === 2) cur[x] = (v + b) & 0xff;
      else if (filt === 3) cur[x] = (v + ((a + b) >> 1)) & 0xff;
      else if (filt === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        cur[x] = (v + pr) & 0xff;
      } else throw new Error(`filt ${filt}`);
    }
    pos += stride;
  }
  return { width, height, rgba: out };
}

const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const byName = loadSprites(spritesJson);
const wallEntry = byName.get('s/_SPR_M_0_00');
const hammerEntry = byName.get('s/_SPR_M_0_01');
const imgById = new Map(manifestJson.images.map((im) => [im.id, im]));

function loadDecoded(recordName) {
  const rec = manifestJson.records.find((r) => r.name === recordName);
  assert.ok(rec, `manifest record ${recordName}`);
  return rec.imageIds.map((id) => {
    const im = imgById.get(id);
    const buf = fs.readFileSync(new URL(`../public${im.src}`, import.meta.url));
    const d = decodePng(buf);
    assert.equal(d.width, im.width, `manifest width for ${im.src}`);
    assert.equal(d.height, im.height, `manifest height for ${im.src}`);
    return { width: d.width, height: d.height, rgba: d.rgba };
  });
}

const wallDecoded = loadDecoded('i/_IMG_M_0_00');
const hamDecoded = loadDecoded('i/_IMG_M_0_01');

function drawList(selected, visual = createWallVisual(), counters = [0, 0, 0, 0, 0, 0]) {
  return buildWallDrawList({ counters, selected, visual, wallEntry, hammerEntry });
}

describe('Approved ROP1-B392 (S13-V01): hammer pixel drives its own cell', () => {
  it('cursor on wall 0, tap (96,172) strikes wall 0 (hammer covers wall 2 underneath)', () => {
    const dl = drawList(0);
    // Approved ROP1-B392 (S13-V01): APK MiniGame_Render 0x551b8..0x55228 draws the hammer LAST at (83+9,157-20)=(92,137) size 23x45; (96,172) is its opaque pixel (palette alpha 255) while walls 0 and 2 both cover it (topmost 2). Port must strike selected 0, not 2.
    const base = wallHitFromPoint(96, 172, { drawList: dl, images: wallDecoded });
    const withHammer = wallHitFromPoint(96, 172, { drawList: dl, images: wallDecoded, hammerImages: hamDecoded, selected: 0 });
    assert.equal(base, 2, 'base (without hammer test) strikes wall 2 under the hammer');
    assert.equal(withHammer, 0, 'with hammer test (96,172) strikes selected 0');
    // Derivation fallback without explicit selected also works via hammer origin.
    assert.equal(wallHitFromPoint(96, 172, { drawList: dl, images: wallDecoded, hammerImages: hamDecoded }), 0);
    // Without any draw context the grid also maps there to 0, but B290 alone gives 2.
    assert.equal(wallHitFromPoint(96, 172), 0, 'grid alone is 0; B290 alone is 2, hammer test restores 0');
  });

  it('cursor on wall 3, pinned point (160,214) strikes wall 3', () => {
    const dl = drawList(3);
    // Approved ROP1-B392 (S13-V01): the drawn hammer at selected 3 is seq0 image1 at (156,182); pinned pixel (160,214) lies in grid cell 3 while wall 5 is drawn under it.
    assert.equal(wallHitFromPoint(160, 214), 3, 'fixed grid returns 3');
    assert.equal(wallHitFromPoint(160, 214, { drawList: dl, images: wallDecoded }), 5, 'ROP1-B290 returns 5');
    assert.equal(wallHitFromPoint(160, 214, { drawList: dl, images: wallDecoded, hammerImages: hamDecoded, selected: 3 }), 3, 'ROP1-B392 returns 3');
  });

  it('a wall pixel outside the hammer still strikes the drawn wall (B290)', () => {
    const dl = drawList(0);
    // (119,213) is drawn by wall 5, outside the idle hammer rect (x 92-114,y137-181), so hammer test must not intercept it.
    assert.equal(wallHitFromPoint(119, 213, { drawList: dl, images: wallDecoded }), 5);
    assert.equal(wallHitFromPoint(119, 213, { drawList: dl, images: wallDecoded, hammerImages: hamDecoded, selected: 0 }), 5);
    assert.equal(wallHitFromPoint(79, 218, { drawList: dl, images: wallDecoded, hammerImages: hamDecoded, selected: 0 }), 4);
    // Gap fallback still grid when neither hammer nor wall covers.
    assert.equal(wallHitFromPoint(60, 127, { drawList: dl, images: wallDecoded, hammerImages: hamDecoded, selected: 0 }), 0);
  });

  it('swing-frame hammer pixels also strike the selected cell', () => {
    const v = { ...createWallVisual(), hammerSeq: 1, hammerFrame: 0 };
    const dl = drawList(0, v);
    const h = dl.hammer;
    assert.equal(h.parts[0].image, 0, 'seq1 frame0 uses image 0 (26x45 at origin+(-9,-18))');
    let checked = 0;
    for (const part of h.parts) {
      const img = hamDecoded[part.image];
      for (let dy = 0; dy < img.height; dy += 1) {
        for (let dx = 0; dx < img.width; dx += 1) {
          if (img.rgba[(dy * img.width + dx) * 4 + 3] === 0) continue;
          const px = h.x + part.x + dx;
          const py = h.y + part.y + dy;
          if (px < 60 || px >= 180 || py < 127 || py >= 273) continue;
          const b290 = wallHitFromPoint(px, py, { drawList: dl, images: wallDecoded });
          const fixed = wallHitFromPoint(px, py, { drawList: dl, images: wallDecoded, hammerImages: hamDecoded, selected: 0 });
          assert.equal(fixed, 0, `swing hammer pixel (${px},${py}) must strike 0 (B290 alone gave ${b290})`);
          checked += 1;
        }
      }
    }
    assert.ok(checked > 0, 'need swing hammer pixels inside the picture');
  });
});

// Mounted production path (view.js viewWallHitFromPoint -> controller).
// The approved port path supplies hammer alpha and the painted origin with its shake offsets.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url))));
const sprites = new Map(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url))).sprites.map((sprite) => [sprite.name, sprite]));

function clockForMounted() {
  let now = 100050;
  let next = 0;
  const pending = new Map();
  return {
    now: () => now,
    scheduler: {
      requestFrame(fn) { pending.set(++next, fn); return next; },
      cancelFrame(id) { pending.delete(id); },
    },
    frame(dt = 55) {
      now += dt;
      const due = [...pending.values()];
      pending.clear();
      for (const fn of due) fn(now);
    },
  };
}

async function mountedWall() {
  const env = createRasterMiniEnvironment(ROOT);
  const time = clockForMounted();
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, {
    id: 0,
    nativeKeyRender: true,
    now: time.now,
    scheduler: time.scheduler,
    assets: {
      groupChildren(name) { return groupChildren(manifest, name).map((item) => ({ url: item.src, format: item.format })); },
      sprite(name) { return sprites.get(name); },
    },
  });
  await env.raster.settle();
  time.frame(0);
  const find = (predicate) => env.support.walk(parent, predicate);
  const canvas = find((e) => e.tagName === 'CANVAS' && (e.className ?? '').split(' ').includes('mg-wall'))[0];
  assert.ok(canvas, 'persistent wall canvas exists');
  const emit = (target, type, x, y) => target.dispatchEvent({
    type, pointerId: 7, bubbles: true, clientX: x, clientY: y,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.bubbles = false; },
  });
  return {
    ...handle,
    env,
    time,
    canvas,
    tap(x, y) { emit(canvas, 'pointerdown', x, y); emit(canvas, 'pointerup', x, y); },
    close() { handle.destroy(); env.restore(); },
  };
}

test('mounted: tap (96,172) on selected 0 strikes wall 0 through view/controller (Approved ROP1-B392)', async () => {
  const h = await mountedWall();
  try {
    assert.equal(h.session.snapshot().popup, 0);
    h.tap(10, 10);
    h.time.frame();
    assert.equal(h.session.snapshot().popup, -1);
    assert.equal(h.session.snapshot().selected, 0);
    // (96,172) is an opaque idle-hammer pixel at selected 0; B290 alone strikes wall 2 under it.
    h.tap(96, 172);
    h.time.frame();
    const snap = h.session.snapshot();
    assert.deepEqual({ selected: snap.selected, counters: snap.counters }, { selected: 0, counters: [1, 0, 0, 0, 0, 0] });
  } finally {
    h.close();
  }
});

test('mounted: wall pixel outside the hammer still strikes the drawn wall (Approved ROP1-B392 + B290)', async () => {
  const h = await mountedWall();
  try {
    h.tap(10, 10);
    h.time.frame();
    // (119,213) is outside the hammer and drawn by wall 5.
    h.tap(119, 213);
    h.time.frame();
    const snap = h.session.snapshot();
    assert.deepEqual({ selected: snap.selected, counters: snap.counters }, { selected: 5, counters: [0, 0, 0, 0, 0, 1] });
  } finally {
    h.close();
  }
});

async function mountedWall565() {
  const env = createRasterMiniEnvironment(ROOT);
  const time = clockForMounted();
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, {
    id: 0,
    nativeKeyRender: true,
    nativeRgb565Presentation: true,
    now: time.now,
    scheduler: time.scheduler,
    assets: {
      groupChildren(name) { return groupChildren(manifest, name).map((item) => ({ url: item.src, format: item.format })); },
      sprite(name) { return sprites.get(name); },
    },
  });
  await env.raster.settle();
  time.frame(0);
  const find = (predicate) => env.support.walk(parent, predicate);
  const canvas = find((e) => e.tagName === 'CANVAS' && (e.className ?? '').split(' ').includes('mg-wall'))[0];
  assert.ok(canvas, 'persistent wall canvas exists');
  const emit = (target, type, x, y) => target.dispatchEvent({
    type, pointerId: 7, bubbles: true, clientX: x, clientY: y,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.bubbles = false; },
  });
  return {
    ...handle,
    env,
    time,
    canvas,
    tap(x, y) { emit(canvas, 'pointerdown', x, y); emit(canvas, 'pointerup', x, y); },
    close() { handle.destroy(); env.restore(); },
  };
}

test('mounted RGB565 frame boundary: opaque painted swing (89,170) strikes selected 0 (Approved ROP1-B392)', async () => {
  const h = await mountedWall565();
  try {
    h.tap(10, 10);
    h.time.frame();
    h.tap(96, 172);
    h.time.frame();
    h.time.frame();
    assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    h.tap(89, 170);
    h.time.frame();
    const snap = h.session.snapshot();
    assert.deepEqual({ selected: snap.selected, counters: snap.counters }, { selected: 0, counters: [2, 0, 0, 0, 0, 0] });
  } finally {
    h.close();
  }
});

test('mounted RGB565 frame boundary: transparent painted swing (96,172) keeps B290 wall 2 (Approved ROP1-B392)', async () => {
  const h = await mountedWall565();
  try {
    h.tap(10, 10);
    h.time.frame();
    h.tap(96, 172);
    h.time.frame();
    h.time.frame();
    assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    h.tap(96, 172);
    h.time.frame();
    const snap = h.session.snapshot();
    assert.deepEqual({ selected: snap.selected, counters: snap.counters }, { selected: 2, counters: [1, 0, 1, 0, 0, 0] });
  } finally {
    h.close();
  }
});
