/** S09-07 — room-title and mission transition text use the raw HF alpha BYTE.
 *
 *  HF_SetAlpha @0x63f3c stores its argument verbatim as a byte (@0x63f60 strb)
 *  and HF_DrawPixel @0x640c4..0x64124 blends with integer RGB565 arithmetic
 *  against 255-a (e.g. #a7a090 over black at 50 -> 0x20e3). GameFrame_drawTitle
 *  @0x4f978 supplies 0x1e/0x50/0x32 at @0x4fb44/@0x4fb50/@0x4fb88 for states 7/8/17,
 *  and MissionData_drawBase @0x347fc..0x34810 passes alpha2 through unless it
 *  is 0 or the 100 bypass. These are raw bytes (30/255 ...), not percents; the
 *  original's fades are much dimmer than the intended percentages. That is an
 *  ORIGINAL-BUG (P3-S09-07), reproduced here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

import { describeHudTitleBannerDraw, paintRoP3HudTitleBanner } from '../src/render/rop3/hud.js';
import { describeRoP3MissionPopDraw, paintRoP3MissionPop } from '../src/render/rop3/missionpop.js';
import { rop3AlphaByte } from '../src/render/rop3/alpha-domains.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP3Text, drawRoP3Page } from '../src/render/rop3/text.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const LCD = { W: 240, H: 400, CX: 120, CY: 200 };

const fontAssets = (seen) => ({
  font: {},
  layout: () => ({ pages: [{ lines: [{ items: [{ char: 'A', drawX: 0, advance: 7, x: 0 }], width: 7 }] }] }),
  drawPage: (ctx) => { seen.push(ctx.globalAlpha); },
});

function decodePngRgba(raw) {
  const w = raw.readUInt32BE(16);
  const h = raw.readUInt32BE(20);
  const idat = [];
  let offset = 8;
  while (offset < raw.length) {
    const len = raw.readUInt32BE(offset);
    const type = raw.subarray(offset + 4, offset + 8).toString();
    if (type === 'IDAT') idat.push(raw.subarray(offset + 8, offset + 8 + len));
    offset += 12 + len;
    if (type === 'IEND') break;
  }
  const data = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const px = new Uint8ClampedArray(w * h * 4);
  let pos = 0;
  for (let y = 0; y < h; y += 1) {
    const filter = data[pos++];
    for (let x = 0; x < stride; x += 1) {
      const i = y * stride + x;
      const a = x >= 4 ? px[i - 4] : 0;
      const b = y > 0 ? px[i - stride] : 0;
      const c = x >= 4 && y > 0 ? px[i - stride - 4] : 0;
      let recon = data[pos++];
      if (filter === 1) recon = (recon + a) & 0xff;
      else if (filter === 2) recon = (recon + b) & 0xff;
      else if (filter === 3) recon = (recon + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        recon = (recon + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      }
      px[i] = recon;
    }
  }
  return { width: w, height: h, px };
}

function bankChildren(manifest, name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((e) => e.id === id);
    const file = path.join(ROOT, 'public', img.src.replace(/^\/+/, ''));
    return decodePngRgba(fs.readFileSync(file));
  });
}

function makeCanvas(W, H) {
  const px = new Uint8ClampedArray(W * H * 4);
  const state = { alpha: 1, a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const stack = [];
  const sink = {
    canvas: { width: W, height: H },
    px, W, H,
    get globalAlpha() { return state.alpha; },
    set globalAlpha(v) { state.alpha = v; },
    fillStyle: '#000000',
    save() { stack.push({ ...state, fillStyle: sink.fillStyle }); },
    restore() { const s = stack.pop(); if (s) Object.assign(state, s); },
    translate(tx, ty) { state.e += tx * state.a + ty * state.c; state.f += tx * state.b + ty * state.d; },
    scale(sx, sy) { state.a *= sx; state.b *= sy; state.c *= sx; state.d *= sy; },
    fillRect() {},
    drawImage(img, dx, dy) {
      const dw = img.width; const dh = img.height;
      for (let row = 0; row < dh; row += 1) {
        const yy = dy + row;
        if (yy < 0 || yy >= H) continue;
        for (let col = 0; col < dw; col += 1) {
          const xx = dx + col;
          if (xx < 0 || xx >= W) continue;
          const si = (row * img.width + col) * 4;
          const sa = img.px[si + 3];
          if (sa === 0) continue;
          const di = (yy * W + xx) * 4;
          px[di] = img.px[si];
          px[di + 1] = img.px[si + 1];
          px[di + 2] = img.px[si + 2];
          px[di + 3] = sa;
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row += 1) {
        const yy = y + row;
        if (yy < 0 || yy >= H) continue;
        for (let col = 0; col < w; col += 1) {
          const xx = x + col;
          if (xx < 0 || xx >= W) continue;
          const si = (yy * W + xx) * 4;
          const di = (row * w + col) * 4;
          data[di] = px[si];
          data[di + 1] = px[si + 1];
          data[di + 2] = px[si + 2];
          data[di + 3] = px[si + 3];
        }
      }
      return { width: w, height: h, data };
    },
    putImageData(img, x, y) {
      const { width: w, height: h, data } = img;
      for (let row = 0; row < h; row += 1) {
        const yy = y + row;
        if (yy < 0 || yy >= H) continue;
        for (let col = 0; col < w; col += 1) {
          const xx = x + col;
          if (xx < 0 || xx >= W) continue;
          const si = (row * w + col) * 4;
          const di = (yy * W + xx) * 4;
          px[di] = data[si];
          px[di + 1] = data[si + 1];
          px[di + 2] = data[si + 2];
          px[di + 3] = data[si + 3];
        }
      }
    },
    getWord565(x, y) {
      const idx = (y * W + x) * 4;
      const r = px[idx];
      const g = px[idx + 1];
      const b = px[idx + 2];
      return (((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)) & 0xffff;
    },
  };
  return sink;
}

/** Independent APK-derived oracle for HF_DrawPixel @0x640c4..0x64124 integer RGB565 blend.
 *  Never calls implementation helpers to ensure independent test pinning.
 */
function independentHfBlend(dest, fontR, fontG, fontB, alpha) {
  if ((alpha & 0xff) === 0xff) {
    return (((fontR >> 3) << 11) | ((fontG >> 2) << 5) | (fontB >> 3)) & 0xffff;
  }
  const a = alpha & 0xff;
  const inv = 255 - a;
  const ipG = (dest & 0x7e0) >> 3;
  const ipR = (dest & 0xf800) >> 8;
  const r2B = (dest << 3) & 0xff;
  const r1G = ((inv * ipG + fontG * a) >> 5) & 0x7e0;
  const r3R = (inv * ipR + fontR * a) & 0xf800;
  const r2Full = inv * r2B + fontB * a;
  const r3B = ((r2Full << 16) >>> 27) & 0x1f;
  return (r3R | r1G | r3B) & 0xffff;
}

test('GameFrame_drawTitle states 7/8/17 use the raw HF alpha byte, not percent', () => {
  for (const [step, raw] of [[7, 30], [8, 80], [17, 50]]) {
    const seen = [];
    const ops = describeHudTitleBannerDraw({ step, roomTitle: '지하 1층', lcd: LCD });
    const text = ops.find((o) => o.kind === 'centerText');
    assert.ok(text, `state ${step} draws the room title`);
    assert.equal(text.alpha255, raw, `@0x4fb44/0x4fb50/0x4fb88 supply raw byte ${raw}`);
    const ctx = makeCanvas(240, 400);
    paintRoP3HudTitleBanner(ctx, ops, { banks: { 'i/MGR_TITLE': [{ width: 10, height: 10, px: new Uint8ClampedArray(400) }] }, font: fontAssets(seen) });
    assert.equal(seen.length, 1);
    assert.equal(seen[0], rop3AlphaByte(raw), `HF_SetAlpha @0x63f3c byte ${raw} -> ${raw}/255 canvas alpha`);
    assert.ok(seen[0] < 0.5, `raw byte ${raw} is a byte, not ${raw} %`);
  }
  // States without a SetAlpha call draw opaque (255).
  const seen = [];
  const plain = describeHudTitleBannerDraw({ step: 10, roomTitle: '지하 1층', lcd: LCD });
  assert.equal(plain.find((o) => o.kind === 'centerText').alpha255, 255);
  paintRoP3HudTitleBanner(makeCanvas(240, 400), plain, { banks: { 'i/MGR_TITLE': [{ width: 10, height: 10, px: new Uint8ClampedArray(400) }] }, font: fontAssets(seen) });
  assert.deepEqual(seen, [1]);
});

test('MissionData_drawBase alpha2 is the raw HF byte; the 100 bypass stays opaque', () => {
  const seen = [];
  const ops = describeRoP3MissionPopDraw({ x: 240, y: 8, alpha: 0x64, alpha2: 50, id: 3 });
  const text = ops.filter((o) => o.kind === 'text');
  assert.equal(text.length, 2);
  assert.equal(text[0].alpha255, 50, 'MissionData_drawBase @0x3480c-10 passes alpha2=0x32 to HF_SetAlpha');
  const ctx = makeCanvas(240, 400);
  paintRoP3MissionPop(ctx, ops, {
    cm: Array.from({ length: 0x20 }, () => ({ width: 10, height: 10, px: new Uint8ClampedArray(400) })),
    font: fontAssets(seen),
    text: () => '훈련',
  });
  assert.deepEqual(seen, [rop3AlphaByte(50), rop3AlphaByte(50)]);

  const bypass = describeRoP3MissionPopDraw({ x: 240, y: 8, alpha: 0x64, alpha2: 100, id: 3 });
  assert.deepEqual(bypass.filter((o) => o.kind === 'text').map((o) => o.alpha255), [255, 255], 'alpha2==100 skips HF_SetAlpha (@0x34804-08)');
});

test('GameFrame_drawTitle and MissionData_drawBase render exact HF_DrawPixel integer RGB565 over actual backgrounds', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(A3, 'manifest.json'), 'utf8'));
  const fontData = JSON.parse(fs.readFileSync(path.join(A3, 'font-glyphs.json'), 'utf8'));
  const realFont = createBitmapFont(fontData);
  const realFontAsset = { font: realFont, layout: layoutRoP3Text, drawPage: drawRoP3Page };

  const TITLE = bankChildren(manifest, 'i/MGR_TITLE');
  const CM = bankChildren(manifest, 'i/MGR_CM');

  // Shipped map-0 title: APK VFS d/DI_08 row 0 is "감옥" (bytes 060004b0a8bfc100 at offset 305854).
  // GameFrame_drawTitle @0x4f978: states 7 (alpha 30), 8 (alpha 80), 17 (alpha 50), 10 (opaque 255).
  // Native: Map_drawMapTitle @0x74b34 executes bl HF_SetColor @0x74b70 with literal 0x00ccc1a2 @0x74ba8
  // before ItemData_DrawTextAnchor @0x74b94, so banner title ink is #ccc1a2 (opaque RGB565 0xce14).
  // Compares complete glyph region over shipped i/MGR_TITLE artwork against independent APK-derived oracle.
  for (const [step, rawAlpha, expectedGlyphPixels] of [
    [7, 30, 70],
    [8, 80, 78],
    [17, 50, 78],
    [10, 255, 78],
  ]) {
    const ops = describeHudTitleBannerDraw({ step, roomTitle: '감옥', lcd: LCD });
    const cBg = makeCanvas(240, 400);
    paintRoP3HudTitleBanner(cBg, ops.filter((o) => o.kind !== 'centerText'), { banks: { 'i/MGR_TITLE': TITLE } });

    const cFull = makeCanvas(240, 400);
    paintRoP3HudTitleBanner(cFull, ops, { banks: { 'i/MGR_TITLE': TITLE }, font: realFontAsset });

    let diffCount = 0;
    for (let y = 199; y < 199 + 11; y += 1) {
      for (let x = 109; x < 109 + 22; x += 1) {
        const bgWord = cBg.getWord565(x, y);
        const fullWord = cFull.getWord565(x, y);
        if (fullWord !== bgWord) {
          diffCount += 1;
          const expected = independentHfBlend(bgWord, 0xcc, 0xc1, 0xa2, rawAlpha);
          assert.equal(fullWord, expected, `title pixel (${x},${y}) step ${step} alpha ${rawAlpha} matches native HF_DrawPixel @0x640c4`);
        }
      }
    }
    assert.equal(diffCount, expectedGlyphPixels, `step ${step} covers ${expectedGlyphPixels} glyph pixels`);
  }

  // Mission popup over shipped i/MGR_CM artwork (child 0x10 and gradient strips):
  // alpha2 = 50: raw HF byte 50 blends title (#a7a090) and label (#ac9669) against actual background.
  // Note: native HF_DrawPixel @0x640c4 over black yields 0x20e3 (correcting 0x20e2 claim).
  // alpha2 = 100 bypass: draws fully opaque (alpha 255).
  for (const [alpha2, effAlpha] of [[50, 50], [100, 255]]) {
    const ops = describeRoP3MissionPopDraw({ x: 240, y: 8, alpha: 0x64, alpha2, id: 3 });
    const cBg = makeCanvas(240, 400);
    paintRoP3MissionPop(cBg, ops.filter((o) => o.kind !== 'text'), { cm: CM });

    const cFull = makeCanvas(240, 400);
    paintRoP3MissionPop(cFull, ops, { cm: CM, font: realFontAsset, text: (op) => (op.role === 'title' ? '탈락자 발생' : '달성') });

    let diffCount = 0;
    let titleMatch = 0;
    let labelMatch = 0;
    for (let y = 21; y < 21 + 11; y += 1) {
      for (let x = 130; x < 240; x += 1) {
        const bgWord = cBg.getWord565(x, y);
        const fullWord = cFull.getWord565(x, y);
        if (fullWord !== bgWord) {
          diffCount += 1;
          const expTitle = independentHfBlend(bgWord, 167, 160, 144, effAlpha);
          const expLabel = independentHfBlend(bgWord, 172, 150, 105, effAlpha);
          if (fullWord === expTitle) {
            titleMatch += 1;
          } else if (fullWord === expLabel) {
            labelMatch += 1;
          } else {
            assert.fail(`pixel at (${x},${y}) full=0x${fullWord.toString(16)} matches neither title nor label expected blend`);
          }
        }
      }
    }
    assert.equal(diffCount, 304, `complete mission glyph region has 304 pixels (alpha2=${alpha2})`);
    assert.equal(titleMatch, 219, '219 title pixels match independent oracle');
    assert.equal(labelMatch, 85, '85 label pixels match independent oracle');
  }

  // Exact native HF_DrawPixel @0x640c4 calculation check over black (dest 0):
  // #a7a090 (167, 160, 144) with alpha 50 yields exactly 0x20e3 (rFull=8350->0x2000, gFull=8000->0x00e0, bFull=7200->0x0003).
  assert.equal(independentHfBlend(0, 167, 160, 144, 50), 0x20e3, 'HF_DrawPixel @0x640c4 gives 0x20e3 over black');
});
