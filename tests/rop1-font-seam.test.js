/** RoP1 font seam oracle — read-back, not inspection (RoP2 atlas precedent).
 *
 * User report: "모바일 브라우저 환경에서 특정 폰트에 흰색 세로줄이 가 있음"
 * (white vertical lines on a specific font, mobile). This suite proves, per
 * font and per glyph, that no bright pixel can ever exist outside a glyph's
 * declared cell box / advance slot, and that every composed real in-game
 * string renders exactly equal to an independent atlas blit — so no font,
 * glyph, cell stride, advance table or renderer loop can ever paint a stray
 * vertical line. Everything is software-rastered in Node (no browser).
 *
 * RoP1 fonts enumerated (there is no third one; HIT/HCT/HFK are RoP2/RoP3
 * resources, audited by their own suites):
 *   ASCII   t/RFTE   95 glyphs, cell 8x11 (MSB-left), advance 7, extent 6,
 *                    drawn at baseline y+2   -> src/render/font.js drawGlyph
 *   Korean  t/RFTK   composed via t/RFTC tables + t/RFTT index: 2350 glyphs,
 *                    cell 16x11 (bit 15 left), advance 11, extent 10,
 *                    rowUnion 0xffc0         -> composeKoreanGlyphBytes
 *   Help-icon font a..i = c/RPT1 PNG children (integrator-owned image blits);
 *                    the font's own fallback box / missing diagnostic is
 *                    geometry-checked here too.
 *
 * Layout side: src/render/text.js layoutText + drawLaidOutPage. Asset:
 * public/assets/font.json, produced by scripts/extract_font.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import {
  createBitmapFont, KS_COUNT, ASCII_COUNT, ASCII_MIN, ASCII_MAX,
  KOREAN_ADVANCE, ASCII_ADVANCE, KOREAN_ROWS, KOREAN_COLS,
  ASCII_ROWS, ASCII_COLS, ASCII_BASELINE_SHIFT,
  KOREAN_EXTENT, ASCII_EXTENT, ROW_UNION,
  composeKoreanGlyphBytes, rowUnionOfAll,
} from '../src/render/font.js';
import { layoutText, drawLaidOutPage, DIALOGUE_WIDTH } from '../src/render/text.js';
import { getHelpBank } from '../src/resources/native-help-text.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const fontJson = JSON.parse(readFileSync(path.join(ROOT, 'public/assets/font.json'), 'utf-8'));
const font = createBitmapFont(fontJson);
const koreanBytes = Uint8Array.from(fontJson.koreanBytes);
const asciiBytes = Uint8Array.from(fontJson.asciiBytes);

// ---- recording software raster (true pixels, not just a call log) ---------
function parseColor(c) {
  const s = String(c);
  if (s === '#ffffff' || s === '#fff') return 255;
  if (s === '#000000' || s === '#000') return 1; // black text still marks ink
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s);
  if (m) {
    const lum = (parseInt(m[1], 16) * 299 + parseInt(m[2], 16) * 587 + parseInt(m[3], 16) * 114) / 1000;
    if (lum < 1) return 1;
    return Math.round(lum);
  }
  const rgb = /^rgb\((\d+),(\d+),(\d+)\)$/i.exec(s.replace(/\s+/g, ''));
  if (rgb) return Math.max(1, Math.round((+rgb[1] * 299 + +rgb[2] * 587 + +rgb[3] * 114) / 1000));
  throw new Error(`oracle: unsupported color ${s}`);
}
function makeRaster(w, h) {
  const px = new Uint8Array(w * h);
  const ctx = {
    _lum: 255,
    set fillStyle(v) { this._lum = parseColor(v); },
    get fillStyle() { return this._lum; },
    fillRect(x, y, w2, h2) {
      assert.ok(Number.isInteger(x) && Number.isInteger(y), 'destination must be integer device pixels (no half-pixel blit)');
      for (let yy = y; yy < y + h2; yy++) {
        if (yy < 0 || yy >= h) continue;
        for (let xx = x; xx < x + w2; xx++) {
          if (xx >= 0 && xx < w) px[yy * w + xx] = this._lum;
        }
      }
    },
  };
  return { ctx, px, w, h, lit: (x, y) => x >= 0 && y >= 0 && x < w && y < h && px[y * w + x] > 0 };
}

/** Reference geometry straight from the atlas bytes (kind + box + ink test). */
function glyphRef(ch) {
  const g = font.glyphForChar(ch);
  if (g.kind === 'korean') {
    const rows = [];
    for (let row = 0; row < KOREAN_ROWS; row++) rows.push((g.bytes[2 * row] << 8) | g.bytes[2 * row + 1]);
    return { kind: 'korean', rows, cols: KOREAN_COLS, rowsN: KOREAN_ROWS, rowShift: 0, advance: KOREAN_ADVANCE };
  }
  if (g.kind === 'ascii') {
    return { kind: 'ascii', rows: [...g.rowBytes], cols: ASCII_COLS, rowsN: ASCII_ROWS, rowShift: ASCII_BASELINE_SHIFT, advance: ASCII_ADVANCE };
  }
  return { kind: 'missing' };
}
function inkAt(ref, col, row) {
  const bit = ref.kind === 'korean' ? 0x8000 >> col : 0x80 >> col;
  return (ref.rows[row] & bit) !== 0;
}

// ---- 1. per-font, per-glyph isolated read-back oracle ---------------------
test('oracle per (font, glyph): all 2350 Korean + 95 ASCII cells read back exact', () => {
  const violations = [];
  const blitCheck = (label, ch, ref, x, y, cellW, cellH, rowShift) => {
    const r = makeRaster(3 + cellW + 8, 3 + cellH + rowShift + 4);
    font.drawGlyph(r.ctx, ch, x, y, '#ffffff');
    const { px, w, h } = r;
    // (a) zero ink outside the declared cell box (scan the whole raster)
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        if (!px[yy * w + xx]) continue;
        const col = xx - x; const row = yy - y - rowShift;
        if (col < 0 || col >= cellW || row < 0 || row >= cellH) {
          violations.push(`${label}: ink outside ${cellW}x${cellH} cell box at (${col},${row})`);
        }
      }
    }
    // (b) the column immediately right of the advance (and every column after
    //     it) must be background — this is what "picks up the neighbour cell"
    for (let row = 0; row < cellH; row++) {
      for (let col = ref.advance; col < cellW; col++) {
        if (px[(y + rowShift + row) * w + x + col]) {
          violations.push(`${label}: ink at col ${col} >= advance ${ref.advance} (row ${row})`);
        }
      }
    }
    // ink must also respect the declared inclusive extent (Korean col <= 9,
    // ASCII col <= 6): the advance gutter is checked in (b); this is the
    // sibling "declared width exceeds its cell" guard.
    const extentMax = ref.kind === 'korean' ? KOREAN_EXTENT - 1 : ASCII_EXTENT;
    for (let row = 0; row < cellH; row++) {
      for (let col = extentMax + 1; col < ref.advance; col++) {
        if (px[(y + rowShift + row) * w + x + col]) {
          violations.push(`${label}: ink at col ${col} > extent ${extentMax} (row ${row})`);
        }
      }
    }
    // (c) raster == atlas cell byte-for-byte
    for (let row = 0; row < cellH; row++) {
      for (let col = 0; col < cellW; col++) {
        const want = inkAt(ref, col, row);
        const got = px[(y + rowShift + row) * w + x + col] > 0;
        if (want !== got) violations.push(`${label}: pixel (${col},${row}) ${got ? 'lit' : 'dark'}, atlas ${want ? 'lit' : 'dark'}`);
      }
    }
  };
  for (let idx = 0; idx < KS_COUNT; idx++) {
    const g = font.glyphForIndex(idx);
    blitCheck(`korean[${idx}] '${g.unicode}'`, g.unicode, glyphRef(g.unicode), 3, 3, KOREAN_COLS, KOREAN_ROWS, 0);
  }
  for (let code = ASCII_MIN; code <= ASCII_MAX; code++) {
    const ch = String.fromCharCode(code);
    blitCheck(`ascii U+${code.toString(16).toUpperCase()}`, ch, glyphRef(ch), 3, 3, ASCII_COLS, ASCII_ROWS, ASCII_BASELINE_SHIFT);
  }
  assert.deepEqual(violations.slice(0, 25), [], `${violations.length} violating (font, glyph) pairs`);
});

// ---- 2. geometry invariants that make a neighbour-column pick-up impossible
test('advance gutters: ink never reaches an adjacent cell (both fonts, all glyphs)', () => {
  let koMaxCol = -1; let ascMaxCol = -1;
  for (let idx = 0; idx < KS_COUNT; idx++) {
    for (let row = 0; row < KOREAN_ROWS; row++) {
      const w = (koreanBytes[idx * 22 + 2 * row] << 8) | koreanBytes[idx * 22 + 2 * row + 1];
      for (let c = 0; c < KOREAN_COLS; c++) if (w & (0x8000 >> c)) koMaxCol = Math.max(koMaxCol, c);
    }
  }
  for (let g = 0; g < ASCII_COUNT; g++) {
    for (let row = 0; row < ASCII_ROWS; row++) {
      const b = asciiBytes[g * ASCII_ROWS + row];
      for (let c = 0; c < ASCII_COLS; c++) if (b & (0x80 >> c)) ascMaxCol = Math.max(ascMaxCol, c);
    }
  }
  assert.ok(koMaxCol <= KOREAN_EXTENT - 1, `korean max ink col ${koMaxCol} <= ${KOREAN_EXTENT - 1} < advance ${KOREAN_ADVANCE}`);
  assert.ok(ascMaxCol <= ASCII_EXTENT, `ascii max ink col ${ascMaxCol} <= ${ASCII_EXTENT} < advance ${ASCII_ADVANCE}`);
  assert.equal(rowUnionOfAll(koreanBytes), ROW_UNION);
});

// ---- 3. real in-game strings: composed pages == independent atlas blit ----
function collectStrings(node, out) {
  if (typeof node === 'string') { if (node.trim()) out.add(node); }
  else if (Array.isArray(node)) node.forEach((v) => collectStrings(v, out));
  else if (node && typeof node === 'object') Object.values(node).forEach((v) => collectStrings(v, out));
}
const realStrings = new Set();
for (const file of ['maps.json', 'catalogs.json', 'linked-text.json', 'minigames.json']) {
  collectStrings(JSON.parse(readFileSync(path.join(ROOT, 'public/assets', file), 'utf-8')), realStrings);
}
for (const e of getHelpBank()) realStrings.add(e.text); // mobile-only touch help bank t/RTH_TOUCH

test('every glyph instance of every real string renders gap-clean and byte-exact', () => {
  let pages = 0; let instances = 0; let missing = 0;
  const violations = [];
  for (const raw of realStrings) {
    for (const opts of [{ width: DIALOGUE_WIDTH }, { width: DIALOGUE_WIDTH, align: 'center' }, { width: 1000 }]) {
      let laid;
      try { laid = layoutText(raw, { font, ...opts }); } catch { continue; }
      for (const page of laid.pages) {
        const items = page.lines.flatMap((l) => l.items);
        const glyphs = items.filter((it) => it.kind === 'glyph');
        if (!glyphs.length) continue;
        const maxRight = Math.max(...glyphs.map((it) => (it.drawX ?? it.x) + it.advance)) + 12;
        const maxBottom = Math.max(...page.lines.map((l) => l.items.reduce((m, it) => Math.max(m, (it.y ?? 0) + 2 + ASCII_BASELINE_SHIFT + ASCII_ROWS), 0)));
        const W = maxRight + 8; const H = maxBottom + 12;
        const r = makeRaster(W, H);
        // Independent reference: the OR of every instance's own atlas ink
        // (dark bits paint nothing, so draw order cannot change the union;
        // advance 7 < 8 / advance 11 < 16 means cells may legitimately
        // overlap, never invent a pixel).
        const want = new Uint8Array(W * H);
        for (const line of page.lines) {
          for (const it of line.items) {
            if (it.kind !== 'glyph') continue;
            const ref = glyphRef(it.char);
            if (ref.kind === 'missing') { missing += 1; violations.push(`missing glyph ${JSON.stringify(it.char)} in ${JSON.stringify(raw.slice(0, 24))}`); continue; }
            const x = 4 + (it.drawX ?? it.x); const y = 4 + (it.y ?? 0);
            // (a)+(b) this instance's ink must live inside its cell box AND
            // never cross its own advance into the gutter beyond.
            for (let row = 0; row < ref.rowsN; row++) {
              for (let col = 0; col < ref.cols; col++) {
                if (!inkAt(ref, col, row)) continue;
                if (col >= ref.advance) violations.push(`ink past advance: ${JSON.stringify(it.char)} col ${col} adv ${ref.advance} in ${JSON.stringify(raw.slice(0, 24))}`);
                if (col > (ref.kind === 'korean' ? KOREAN_EXTENT - 1 : ASCII_EXTENT)) violations.push(`ink past extent: ${JSON.stringify(it.char)} col ${col} in ${JSON.stringify(raw.slice(0, 24))}`);
                const xx = x + col; const yy = y + ref.rowShift + row;
                if (xx >= 0 && yy >= 0 && xx < W && yy < H) want[yy * W + xx] = 255;
              }
            }
          }
        }
        const res = drawLaidOutPage(r.ctx, font, page, 4, 4, { drawIcon: () => {} });
        pages += 1; instances += res.drawn;
        // (c) renderer output == reference, byte-for-byte, whole page
        for (let i = 0; i < W * H; i++) {
          const got = r.px[i] > 0 ? 255 : 0;
          if (got !== want[i]) {
            const x = i % W; const y = (i - x) / W;
            if (violations.length < 24) violations.push(`page pixel (${x},${y}) ${got ? 'lit' : 'dark'} vs atlas ${want[i] ? 'lit' : 'dark'} in ${JSON.stringify(raw.slice(0, 24))}`);
          }
        }
      }
    }
  }
  assert.equal(missing, 0, 'no real string may hit the missing-glyph fallback box');
  assert.ok(instances > 100000, `expected >100k real glyph instances across the banks, saw ${instances}`);
  assert.deepEqual(violations.slice(0, 12), [], `${violations.length} seam violations across ${pages} composed pages / ${instances} glyph instances`);
});

// ---- 4. the fallback box (the only renderer-painted vertical edges) -------
test('missing-glyph fallback box stays inside its own advance slot', () => {
  const r = makeRaster(4 + KOREAN_ADVANCE + 8, 4 + KOREAN_ROWS + 4);
  font.drawGlyph(r.ctx, '\u20ac', 3, 3, '#ffffff'); // euro: no glyph, box fallback
  for (let x = 3 + KOREAN_ADVANCE; x < r.w; x++) {
    for (let y = 0; y < r.h; y++) {
      assert.ok(!r.lit(x, y), `fallback box bleeds to col ${x - 3} >= advance ${KOREAN_ADVANCE}`);
    }
  }
});

// ---- 5. upscale-path evidence: nearest never invents a line; smooth can --
//    The white-line report can only come from the COMPOSITOR resampling the
//    240x400 backing store at a fractional factor without nearest semantics.
test('fractional NN upscale of real text adds no partial-intensity device pixel; bilinear does', () => {
  const laid = layoutText('아이템의 분해와 조합을 2회 이상 해야 하는 경우도 있습니다.', { font, width: DIALOGUE_WIDTH });
  const r = makeRaster(240, 15);
  drawLaidOutPage(r.ctx, font, laid.pages[0], 2, 2, {});
  const bright = [...r.px].filter((v) => v > 0).length;
  assert.ok(bright > 200);
  for (const f of [4.875, 4.5, 4.50625]) { // measured phone device factors
    const W2 = Math.floor(r.w * f); const H2 = Math.floor(r.h * f);
    let nnPartial = 0; let bilinPartial = 0;
    for (let y = 0; y < H2; y++) {
      const sy = Math.min(r.h - 1, Math.floor(y / f));
      const gy = (y + 0.5) / f - 0.5; const y0 = Math.floor(gy); const fy = gy - y0;
      for (let x = 0; x < W2; x++) {
        const sx = Math.min(r.w - 1, Math.floor(x / f));
        if (!(r.px[sy * r.w + sx] === 0 || r.px[sy * r.w + sx] === 255)) nnPartial += 1;
        const gx = (x + 0.5) / f - 0.5; const x0 = Math.floor(gx); const fx = gx - x0;
        const S = (xx, yy) => (xx < 0 || yy < 0 || xx >= r.w || yy >= r.h ? 0 : r.px[yy * r.w + xx]);
        const b = S(x0, y0) * (1 - fx) * (1 - fy) + S(x0 + 1, y0) * fx * (1 - fy)
          + S(x0, y0 + 1) * (1 - fx) * fy + S(x0 + 1, y0 + 1) * fx * fy;
        if (b > 20 && b < 200) bilinPartial += 1;
      }
    }
    assert.equal(nnPartial, 0, `nearest at factor ${f} must replicate whole pixels only`);
    assert.ok(bilinPartial > bright, `bilinear at factor ${f} smears 1px stems into ${bilinPartial} partial device pixels (the white-line mechanism)`);
  }
});

// ---- 6. extraction provenance: shipped bytes are recomposition-exact ------
test('shipped font.json == recomposition from raw records (extraction side clean)', (t) => {
  const rp = (n) => path.join(ROOT, '.analysis', 'records', n);
  if (!existsSync(rp('0461-19f61957.bin'))) { t.skip('raw records absent'); return; }
  const C = new Uint8Array(readFileSync(rp('0461-19f61957.bin')));
  const E = new Uint8Array(readFileSync(rp('0462-19f61959.bin')));
  const K = new Uint8Array(readFileSync(rp('0463-19f6195f.bin')));
  const T = new Uint8Array(readFileSync(rp('0464-19f61968.bin')));
  assert.deepEqual([...asciiBytes], [...E], 'ASCII == raw t/RFTE byte-for-byte');
  for (let idx = 0; idx < KS_COUNT; idx++) {
    const g = composeKoreanGlyphBytes(C, K, T, idx);
    for (let b = 0; b < 22; b++) {
      assert.equal(koreanBytes[idx * 22 + b], g[b], `korean cell ${idx} byte ${b} drifts from recomposition`);
    }
  }
});
