import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {
  buildSteamDrawList,
  createSteamVisual,
  steamHitFromPoint,
  steamTopmostDrawnAt,
} from '../src/minigames/steam.js';
import { loadSprites } from '../src/resources/sprites.js';
import { applyPngColorkey } from '../src/resources/assets.js';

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
    // Palette PNG (the steam/dryer art): PLTE + optional tRNS, 1 byte/pixel.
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
    // Production load (view.js loadPngImage): F81F key transparent, tRNS kept.
    const data = new Uint8ClampedArray(d.rgba);
    applyPngColorkey(data, { preserveAlpha: true });
    return { w: d.width, h: d.height, data };
  });
}

const steamPixels = [0, 1, 2, 3, 4, 5].map((i) => decodedGroup(`i/_IMG_M_1_0${i}`));
steamPixels[6] = [decodedGroup('i/_IMG_M_1_06')[0]];

function drawList(heat, selected, holding = false) {
  return buildSteamDrawList({ heat, selected, holding, visual: createSteamVisual(), steamEntries: entries, toolEntry });
}

function ownerMap(dl, selected) {
  const W = 240;
  const H = 400;
  const owner = new Int16Array(W * H).fill(-1);
  const paint = (parts, ox, oy, images, cell) => {
    for (const part of parts) {
      const img = images[part.image];
      if (!img) continue;
      const bx = ox + part.x;
      const by = oy + part.y;
      for (let sy = 0; sy < img.h; sy += 1) {
        const ey = by + sy;
        if (ey < 0 || ey >= H) continue;
        for (let sx = 0; sx < img.w; sx += 1) {
          const ex = bx + sx;
          if (ex < 0 || ex >= W) continue;
          if (img.data[(sy * img.w + sx) * 4 + 3] > 0) owner[ey * W + ex] = cell;
        }
      }
    }
  };
  for (const s of dl.steams) {
    if (!s.parts || s.parts.length === 0) continue;
    paint(s.parts, s.x, s.y, steamPixels[s.region], s.region);
  }
  paint(dl.tool.parts, dl.tool.x, dl.tool.y, steamPixels[6], selected);
  return owner;
}

describe('Approved ROP1-B314 (S13-01): steam/dryer pixel drives its own cell', () => {
  it('tap at (90,218) on cell 4 stage-2 fog selects cell 4, not grid cell 2', () => {
    const dl = drawList([0, 0, 0, 0, 2000, 0], 4);
    // Approved ROP1-B314 (S13-01): APK MiniGame_checkTouchPoint 0x53354..0x533e8 maps Dry[0]=2 for (90,218) on the fixed 60x48 grid while MiniGame_Render 0x553e4..0x5556c draws cell 4's stage-2 fog opaque there; port strikes 4 via pixel ownership.
    assert.equal(steamHitFromPoint(90, 218, { drawList: dl, steamPixels }), 4, '90,218 is on cell 4 fog but its grid cell is 2');
    assert.equal(steamHitFromPoint(90, 218), 2, 'grid without draw context stays 2');
    assert.equal(steamTopmostDrawnAt(90, 218, dl, steamPixels), 4);
  });

  it('every drawn opaque pixel inside the picture strikes its topmost cell; gaps keep the grid', () => {
    const cases = [
      { heat: [2000, 2000, 2000, 2000, 2000, 2000], selected: 4, label: 'all stage2' },
      { heat: [500, 500, 500, 500, 500, 500], selected: 0, label: 'all stage0' },
      { heat: [0, 0, 0, 0, 0, 0], selected: 2, label: 'tool only' },
    ];
    for (const { heat, selected, label } of cases) {
      const dl = drawList(heat, selected);
      const owner = ownerMap(dl, selected);
      let visible = 0;
      let mis = 0;
      let first = null;
      for (let y = 127; y < 273; y += 1) {
        for (let x = 60; x < 180; x += 1) {
          const o = owner[y * 240 + x];
          const grid = steamHitFromPoint(x, y);
          const improved = steamHitFromPoint(x, y, { drawList: dl, steamPixels });
          const want = o >= 0 ? o : grid;
          if (o >= 0) visible += 1;
          if (improved !== want) {
            mis += 1;
            if (!first) first = { x, y, o, grid, improved };
          }
        }
      }
      assert.ok(visible > 0, `${label} has visible pixels`);
      assert.equal(mis, 0, `${label}: 0 mis-strikes, got ${mis}/${visible} first=${JSON.stringify(first)}`);
    }
  });

  it("dryer overhang keeps the dryer's own cell", () => {
    // selected 0: the tool overhangs into row 1 (grid cells 2/3) below.
    const dl = drawList([0, 0, 0, 0, 0, 0], 0);
    const owner = ownerMap(dl, 0);
    let checked = 0;
    let overhang = 0;
    for (let y = 127; y < 273; y += 1) {
      for (let x = 60; x < 180; x += 1) {
        const o = owner[y * 240 + x];
        if (o !== 0) continue;
        checked += 1;
        const grid = steamHitFromPoint(x, y);
        if (grid !== 0) overhang += 1;
        assert.equal(steamHitFromPoint(x, y, { drawList: dl, steamPixels }), 0, `tool pixel (${x},${y}) grid ${grid}`);
      }
    }
    assert.ok(checked > 0, 'dryer has visible pixels');
    assert.ok(overhang > 0, 'dryer must overhang outside its own grid cell');
  });

  it('drawn pixels outside the picture stay null (B131 gate)', () => {
    const dl = drawList([2000, 2000, 2000, 2000, 2000, 2000], 0);
    assert.equal(steamHitFromPoint(90, 126, { drawList: dl, steamPixels }), null);
    assert.equal(steamHitFromPoint(90, 273, { drawList: dl, steamPixels }), null);
    assert.equal(steamHitFromPoint(180, 151, { drawList: dl, steamPixels }), null);
    assert.equal(steamHitFromPoint(59, 151, { drawList: dl, steamPixels }), null);
  });

  it('an image without alpha data is skipped, never treated as opaque', () => {
    // One fake stage-2 steam covering the whole picture; without alpha
    // data the tap must fall back to the grid instead of striking it.
    const fakePixels = [[], [], [], [], [{ w: 120, h: 146 }], [], []];
    const dl = drawList([0, 0, 0, 0, 2000, 0], 4);
    assert.equal(steamHitFromPoint(90, 218, { drawList: dl, steamPixels: fakePixels }), 2);
    assert.equal(steamHitFromPoint(90, 218), 2);
  });

  it('grid API without draw context is unchanged (B03/B131 limits)', () => {
    assert.equal(steamHitFromPoint(59, 151), null);
    assert.equal(steamHitFromPoint(179, 151), 1);
    assert.equal(steamHitFromPoint(180, 151), null);
    assert.equal(steamHitFromPoint(90, 272), 4);
    assert.equal(steamHitFromPoint(90, 273), null);
    assert.equal(steamHitFromPoint(90, 151), 0);
    assert.equal(steamHitFromPoint(Number.NaN, 151), null);
  });
});
