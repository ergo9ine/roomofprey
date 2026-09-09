// Approved ROP1-B329 (S13-01): a tap on the topmost drawn steam patch
// outside the 120x146 picture selects that patch's cell.
// Native: MiniGame_Render 0x553e4..0x55480 draws the steam sprite for cell i
// at (x+1+DRY_FIXED_X[i&1], y-16+DRY_FIXED_Y[i>>1]) = (153,146) for cell 1,
// so the stage-2 image i/_IMG_M_1_01[2] (sprite part dx=-26, dy=-20) is
// painted from (127,126) filtered by DRY_ALPHA=180. Its row 0 lies at
// y=126, one row above the picture (60,127) that
// MiniGame_checkTouchRegion 0x52cb4..0x52d98 accepts (py >= 127). The APK
// therefore paints a 42-pixel row (x 132..173, y 126) that no touch reaches.
// The port tests the topmost drawn patch before the picture gate, so a tap
// on any painted patch pixel also outside the picture selects that cell.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  buildSteamDrawList,
  createSteamVisual,
  steamHitFromPoint,
} from '../src/minigames/steam.js';
import { loadSprites } from '../src/resources/sprites.js';
import { applyPngColorkey, groupChildren, loadManifest } from '../src/resources/assets.js';
import { mountMiniGame } from '../src/minigames/view.js';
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
const entries = [0, 1, 2, 3, 4, 5].map((i) => byName.get(`s/_SPR_M_1_0${i}`));
const toolEntry = byName.get('s/_SPR_M_1_06');
const imgById = new Map(manifestJson.images.map((im) => [im.id, im]));

function decodedGroup(recordName) {
  const rec = manifestJson.records.find((r) => r.name === recordName);
  assert.ok(rec, `manifest record ${recordName}`);
  return rec.imageIds.map((id) => {
    const im = imgById.get(id);
    const buf = fs.readFileSync(new URL(`../public${im.src}`, import.meta.url));
    const d = decodePng(buf);
    assert.equal(d.width, im.width, `manifest width for ${im.src}`);
    assert.equal(d.height, im.height, `manifest height for ${im.src}`);
    const data = new Uint8ClampedArray(d.rgba);
    applyPngColorkey(data, { preserveAlpha: true });
    return { w: d.width, h: d.height, data };
  });
}

const steamPixels = [0, 1, 2, 3, 4, 5].map((i) => decodedGroup(`i/_IMG_M_1_0${i}`));
steamPixels[6] = [decodedGroup('i/_IMG_M_1_06')[0]];

test('Approved ROP1-B329: painted row y=126 selects cell 1, undrawn pixels select nothing', () => {
  // Cell 1 dried (stage 2), everything else cold. Tool on cell 0.
  const dl = buildSteamDrawList({
    heat: [0, 2000, 0, 0, 0, 0], selected: 0, holding: false,
    visual: createSteamVisual(), steamEntries: entries, toolEntry,
  });
  // (150,126) is on cell 1's painted top row (x 132..173, y 126).
  assert.equal(steamHitFromPoint(150, 126, { drawList: dl, steamPixels }), 1);
  // One row above the patch is undrawn.
  assert.equal(steamHitFromPoint(150, 125, { drawList: dl, steamPixels }), null);
  // Left of the patched image, row 126 is undrawn.
  assert.equal(steamHitFromPoint(100, 126, { drawList: dl, steamPixels }), null);
  // Without a draw context the picture gate still applies.
  assert.equal(steamHitFromPoint(150, 126), null);
  // Inside the picture the drawn patch still wins as before.
  assert.equal(steamHitFromPoint(150, 151, { drawList: dl, steamPixels }), 1);
});

function clock() {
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

test('mounted Approved ROP1-B329: tap on the painted row starts cell 1 heat', async () => {
  const ROOT = fileURLToPath(new URL('..', import.meta.url));
  const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url))));
  const sprites = new Map(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url))).sprites.map((s) => [s.name, s]));
  const env = createRasterMiniEnvironment(ROOT);
  const time = clock();
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, {
    id: 1,
    nativeDryerInput: true,
    now: time.now,
    scheduler: time.scheduler,
    assets: {
      groupChildren(name) { return groupChildren(manifest, name).map((item) => ({ url: item.src, format: item.format })); },
      sprite(name) { return sprites.get(name); },
    },
  });
  const values = (s) => { const v = s.snapshot(); return { popup: v.popup, selected: v.selected, heat: [...v.heat], holding: v.holding ? v.holding.index : null }; };
  try {
    await env.raster.settle();
    time.frame(0);
    const canvas = handle.currentCanvas();
    assert.ok(canvas, 'frame canvas exists');
    const emit = (target, type, x, y, pointerId = 7) => target.dispatchEvent({
      type, pointerId, bubbles: true, clientX: x, clientY: y,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.bubbles = false; },
    });
    emit(canvas, 'pointerdown', 10, 10, 7);
    emit(canvas, 'pointerup', 10, 10, 7);
    time.frame();
    assert.equal(values(handle.session).popup, -1);
    // Dry cell 1 to stage 2 by holding its grid center.
    emit(canvas, 'pointerdown', 150, 151, 7);
    let staged = 0;
    while (values(handle.session).heat[1] < 1500 && staged < 80) { time.frame(); staged += 1; }
    emit(canvas, 'pointerup', 150, 151, 7);
    time.frame();
    assert.ok(values(handle.session).heat[1] >= 1500, 'cell 1 must reach stage 2');
    assert.equal(values(handle.session).selected, 1);
    // Tap the painted row above the picture: must select and heat cell 1.
    const heatBefore = values(handle.session).heat[1];
    emit(canvas, 'pointerdown', 150, 126, 7);
    assert.equal(values(handle.session).selected, 1, 'painted row must select cell 1');
    assert.equal(values(handle.session).holding, 1, 'painted row must start heating cell 1');
    emit(canvas, 'pointerup', 150, 126, 7);
    time.frame();
    const after = values(handle.session);
    assert.ok(after.heat[1] >= heatBefore, 'cell 1 heat must not drop on the painted-row tap');
  } finally {
    handle.destroy();
    env.restore();
  }
});
