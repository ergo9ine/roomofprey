import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { buildWallDrawList, createWallVisual, wallHitFromPoint } from '../src/minigames/wall.js';
import { loadSprites } from '../src/resources/sprites.js';

function decodePng(buf) {
  if (buf[0] !== 0x89) throw new Error('png sig');
  let off = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idats = [];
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
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8 || colorType !== 6) throw new Error(`png ${width}x${height} bd${bitDepth} ct${colorType}`);
  const raw = zlib.inflateSync(Buffer.concat(idats));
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
const rec = manifestJson.records.find((r) => r.name === 'i/_IMG_M_0_00');
const imgById = new Map(manifestJson.images.map((im) => [im.id, im]));
const wallImgs = rec.imageIds.map((id) => imgById.get(id));
const decoded = wallImgs.map((im) => {
  const buf = fs.readFileSync(new URL(`../public${im.src}`, import.meta.url));
  const d = decodePng(buf);
  assert.equal(d.width, im.width, `manifest width for ${im.src}`);
  assert.equal(d.height, im.height, `manifest height for ${im.src}`);
  return d;
});

function drawList(counters) {
  return buildWallDrawList({ counters, selected: 0, visual: createWallVisual(), wallEntry, hammerEntry });
}

function ownerMap(dl) {
  const W = 240;
  const H = 400;
  const owner = new Int16Array(W * H).fill(-1);
  for (const w of dl.walls) {
    if (w.motion >= 4) continue;
    for (const part of w.parts) {
      const d = decoded[part.image];
      if (!d) continue;
      const ox = w.x + part.x;
      const oy = w.y + part.y;
      for (let sy = 0; sy < d.height; sy += 1) {
        const ey = oy + sy;
        if (ey < 0 || ey >= H) continue;
        for (let sx = 0; sx < d.width; sx += 1) {
          const ex = ox + sx;
          if (ex < 0 || ex >= W) continue;
          const a = d.rgba[(sy * d.width + sx) * 4 + 3];
          if (a > 0) owner[ey * W + ex] = w.seq;
        }
      }
    }
  }
  return owner;
}

describe('Approved ROP1-B290 (S13-01): wall pixel drives its own wall', () => {
  it('taps at (119,213) and (79,218) strike their drawn walls 5 and 4', () => {
    const dl = drawList([0, 0, 0, 0, 0, 0]);
    // Approved ROP1-B290 (S13-01): APK MiniGame_checkTouchPoint 0x532a4..0x53350 maps Break[1] on a 60x48 grid (119,213)->2, (79,218)->2 while MiniGame_Render 0x55140..0x551a4 draws overlapping walls in ORDER_DRAW [1,0,2,3,5,4]; port strikes 5 and 4 via pixel ownership.
    assert.equal(wallHitFromPoint(119, 213, { drawList: dl, images: decoded }), 5, '119,213 is on wall 5 but its grid cell is 2');
    assert.equal(wallHitFromPoint(79, 218, { drawList: dl, images: decoded }), 4, '79,218 is on wall 4 but its grid cell is 2');
    // Without draw context the grid still maps there (base behaviour preserved for callers without art).
    assert.equal(wallHitFromPoint(119, 213), 2);
    assert.equal(wallHitFromPoint(79, 218), 2);
  });

  it('every drawn non-transparent pixel strikes its topmost wall in motions 1,2,3', () => {
    const cases = [
      { counters: [0, 0, 0, 0, 0, 0], label: 'motion1' },
      { counters: [5, 5, 5, 5, 5, 5], label: 'motion2' },
      { counters: [10, 10, 10, 10, 10, 10], label: 'motion3' },
    ];
    for (const { counters, label } of cases) {
      const dl = drawList(counters);
      const owner = ownerMap(dl);
      let visible = 0;
      let mis = 0;
      for (let y = 0; y < 400; y += 1) {
        for (let x = 0; x < 240; x += 1) {
          const o = owner[y * 240 + x];
          if (o < 0) continue;
          visible += 1;
          const improved = wallHitFromPoint(x, y, { drawList: dl, images: decoded });
          if (improved !== o) mis += 1;
        }
      }
      assert.ok(visible > 0, `${label} has visible pixels`);
      assert.equal(mis, 0, `${label}: 0 mis-strikes expected, got ${mis}/${visible}`);
    }
  });

  it('tap in a gap keeps the 60x48 grid (ROP1-B01/B131)', () => {
    const dl = drawList([0, 0, 0, 0, 0, 0]);
    const owner = ownerMap(dl);
    let checked = 0;
    outer: for (let y = 127; y < 273; y += 1) {
      for (let x = 60; x < 180; x += 1) {
        if (owner[y * 240 + x] !== -1) continue;
        const grid = wallHitFromPoint(x, y);
        const improved = wallHitFromPoint(x, y, { drawList: dl, images: decoded });
        assert.equal(improved, grid, `gap (${x},${y}) must keep grid ${grid}`);
        checked += 1;
        if (checked >= 50) break outer;
      }
    }
    assert.ok(checked >= 1, 'need at least one gap pixel inside the picture');
  });

  it('tap on a broken wall former area keeps the grid when no wall is drawn there', () => {
    // Break wall 5 only; its former opaque pixel at (119,213) is no longer opaque from wall 5.
    // If no other wall covers it, improved falls back to grid; if another wall covers, it returns that wall (still 2 here).
    const dl = drawList([0, 0, 0, 0, 0, 15]);
    const owner = ownerMap(dl);
    // (119,213) under wall5 broken: check that improved is either grid or topmost drawn wall (which is 2 either way).
    const improved = wallHitFromPoint(119, 213, { drawList: dl, images: decoded });
    const grid = wallHitFromPoint(119, 213);
    // grid is 2; improved must not be 5 (broken wall gone)
    assert.notEqual(improved, 5, 'broken wall 5 must not be struck');
    assert.ok(improved === grid || owner[213 * 240 + 119] === improved, 'broken area either grid or underlying drawn wall');
    // Find a point whose only owner was wall 5 when intact and is now -1 (gap) and ensure grid fallback.
    const dlIntact = drawList([0, 0, 0, 0, 0, 0]);
    const ownerIntact = ownerMap(dlIntact);
    let found = null;
    outer2: for (let y = 127; y < 273; y += 1) {
      for (let x = 60; x < 180; x += 1) {
        if (ownerIntact[y * 240 + x] !== 5) continue;
        if (owner[y * 240 + x] !== -1) continue;
        found = { x, y };
        break outer2;
      }
    }
    if (found) {
      const g = wallHitFromPoint(found.x, found.y);
      const imp = wallHitFromPoint(found.x, found.y, { drawList: dl, images: decoded });
      assert.equal(imp, g, `former wall5-only gap (${found.x},${found.y}) keeps grid`);
    }
  });

  it('grid API without draw context is unchanged (B01/B131 limits)', () => {
    assert.equal(wallHitFromPoint(59, 151), null);
    assert.equal(wallHitFromPoint(179, 151), 1);
    assert.equal(wallHitFromPoint(180, 151), null);
    assert.equal(wallHitFromPoint(90, 272), 4);
    assert.equal(wallHitFromPoint(90, 273), null);
    assert.equal(wallHitFromPoint(90, 151), 0);
    assert.equal(wallHitFromPoint(Number.NaN, 151), null);
  });
});
