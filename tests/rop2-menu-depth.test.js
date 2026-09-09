/** Pack-2 menu depth: every depth of both chains paints its full native layer
 *  set over a NON-black synthetic room — panel pixels match the decoded
 *  colours (<5% equal the underlay), every text/icon op sits at its pinned
 *  coordinate, sibling text runs are disjoint. Shot-A/shot-B regression:
 *  no depth ghosts the previous surface.
 *
 *  Test double honesty: fills/blends/transforms are source-over exact; image
 *  surfaces are solid-colour stubs at manifest sizes (geometry-exact part
 *  boxes via the real sprite records); bitmap-font text renders REAL glyph
 *  pixels from font-glyphs.json; the collection painter's fillText calls draw
 *  a native-advance x 11 footprint honouring align/baseline, and the test
 *  ALSO asserts the call args (centre/baseline) exactly.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP2Text, drawRoP2Page, rope2TextWidth, rop2HfGetWidth } from '../src/render/rop2/text.js';
import {
  ROP2_TITLE_LCD, ROP2_START_MENU, ROP2_CONFIRM_POPUP,
  describeRoP2StartMenuDraw, describeRoP2ConfirmDraw, paintRoP2TitlePlan,
} from '../src/render/rop2/title.js';
import {
  ROP2_MENU_GEOMETRY, ROP2_LEAF_GEOMETRY,
  describeRoP2MenuDraw, paintRoP2Menu,
} from '../src/render/rop2/menu.js';
import {
  ROP2_COLLECTION_MAIN, ROP2_COLLECTION_HEADER, ROP2_COLLECTION_POPUP,
  ROP2_COLLECTION_ENDMENU, ROP2_COLLECTION_DSC, ROP2_COLLECTION_CHAR_HEADER,
  describeRoP2CollectionDraw, paintRoP2CollectionPlan,
} from '../src/render/rop2/collection.js';
import { describeRoP2OptMenuDraw, paintRoP2SecondaryPlan } from '../src/render/rop2/secondary.js';
import { paintRoP2HostBackdrop, paintRoP2HostCancel, paintRoP2HostSubTitle } from '../src/ui/rop2/host/backdrop.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { loadRoP2Content, keywordSwitchEnabled } from '../src/resources/rop2/catalogs2.js';
import { rop2Css565 } from '../src/render/rop2/prim565.js';

const W = 240; const H = 400;
const ROOM = [0x20, 0x30, 0x40]; // synthetic non-black room (show-through is measurable)
const css = (r, g, b) => `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
const hex2rgb = (s) => { const v = Number.parseInt(s.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
// Panel fills are DM_FillRectAlphaRGB @0x33d14 painted 565-exact by
// src/render/rop2/prim565.js (byte-exact to the Unicorn vectors in
// tests/rop2-parity-primitives.test.js): a = pct*255/100, per channel
// (inv*(dst & mask) + a*src) >> 11 (R/B) | >> 10 (G), replicated back to 8 bits.
// NOT canvas source-over — pct 100 re-quantises ('#444738' paints '#424531').
const alpha565 = (fg, bg, pct) => {
  const a = Math.trunc((pct * 255) / 100) & 0xff; const inv = 255 - a;
  const r5 = (inv * ((bg[0] >> 3) << 3) + a * fg[0]) >> 11;
  const g6 = (inv * ((bg[1] >> 2) << 2) + a * fg[1]) >> 10;
  const b5 = (inv * ((bg[2] >> 3) << 3) + a * fg[2]) >> 11;
  return [(r5 << 3) | (r5 >> 2), (g6 << 2) | (g6 >> 4), (b5 << 3) | (b5 >> 2)];
};
const mix = (fg, bg, a) => alpha565(fg, bg, Math.round(a * 100));
const mixCss = (fgCss, bg, a) => css(...mix(hex2rgb(fgCss), bg, a));
// Under a SCALING transform putImageData cannot address logical pixels, so
// the primitives take their canvas fallback (quantised ink, percent opacity,
// source-over) — the scaled checks below model that path.
const canvasMix = (fg, bg, a) => fg.map((c, i) => Math.round(c * a + bg[i] * (1 - a)));
const PILL_SEL = css(...alpha565(hex2rgb('#444738'), [0, 0, 0], 100)); // drawMenuSelRect selected body at PERCENT 100
const PILL_NORM = css(...alpha565(hex2rgb('#1e2217'), [0, 0, 0], 100)); // unselected body
const PILL_SEL_SCALED = rop2Css565('#444738'); // canvas fallback: the quantised ink at opacity 1
const PILL_NORM_SCALED = rop2Css565('#1e2217');

function parseCss(s) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(s).trim());
  if (!m) throw new Error(`depth test: unparsable color ${s}`);
  return hex2rgb(m[0].toLowerCase());
}

/** Minimal source-over canvas double (see module honesty note). */
class TestCtx {
  constructor(fb, w, h) {
    this.fb = fb; this.w = w; this.h = h; this.calls = [];
    this._fillCss = '#000000'; this._fill = [0, 0, 0]; this._alpha = 1;
    this.textBaseline = 'alphabetic'; this.textAlign = 'start';
    this._ctm = [1, 0, 0, 1, 0, 0]; this._stack = []; this._path = null;
  }
  set fillStyle(v) { this._fillCss = String(v); this._fill = parseCss(v); }
  get fillStyle() { return this._fillCss; }
  set globalAlpha(v) { this._alpha = v; }
  get globalAlpha() { return this._alpha; }
  save() { this._stack.push([this._fillCss, this._alpha, this.textBaseline, this.textAlign, [...this._ctm]]); }
  restore() {
    const s = this._stack.pop(); if (!s) return;
    this._fillCss = s[0]; this._fill = parseCss(s[0]); this._alpha = s[1];
    this.textBaseline = s[2]; this.textAlign = s[3]; this._ctm = s[4];
  }
  translate(x, y) { const [a, b, c, d, e, f] = this._ctm; this._ctm = [a, b, c, d, e + a * x + c * y, f + b * x + d * y]; }
  scale(sx, sy) { const [a, b, c, d, e, f] = this._ctm; this._ctm = [a * sx, b * sx, c * sy, d * sy, e, f]; }
  setTransform(a, b, c, d, e, f) { this._ctm = [a, b, c, d, e, f]; }
  getTransform() { return { a: this._ctm[0], b: this._ctm[1], c: this._ctm[2], d: this._ctm[3], e: this._ctm[4], f: this._ctm[5] }; }
  beginPath() { this._path = []; }
  rect(x, y, w, h) { this._path.push([x, y, w, h]); }
  roundRect(x, y, w, h) { this._path.push([x, y, w, h]); } // bbox approx (r<=6 « cell)
  fill() { for (const p of this._path ?? []) this.fillRect(p[0], p[1], p[2], p[3]); this._path = null; }
  _map(x, y) { const [a, b, c, d, e, f] = this._ctm; return [a * x + c * y + e, b * x + d * y + f]; }
  fillRect(x, y, w, h) {
    const [r, g, b] = this._fill; const a = this._alpha;
    this.calls.push({ op: 'fillRect', x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), style: this._fillCss, alpha: a });
    const ps = [this._map(x, y), this._map(x + w, y), this._map(x, y + h), this._map(x + w, y + h)];
    const xs = ps.map((p) => p[0]); const ys = ps.map((p) => p[1]);
    const x0 = Math.max(0, Math.floor(Math.min(...xs))); const x1 = Math.min(this.w, Math.ceil(Math.max(...xs)));
    const y0 = Math.max(0, Math.floor(Math.min(...ys))); const y1 = Math.min(this.h, Math.ceil(Math.max(...ys)));
    for (let yy = y0; yy < y1; yy += 1) {
      for (let xx = x0; xx < x1; xx += 1) {
        const i = (yy * this.w + xx) * 4; const fb = this.fb;
        fb[i] = Math.round(r * a + fb[i] * (1 - a));
        fb[i + 1] = Math.round(g * a + fb[i + 1] * (1 - a));
        fb[i + 2] = Math.round(b * a + fb[i + 2] * (1 - a));
        fb[i + 3] = 255;
      }
    }
  }
  drawImage(img, ...args) {
    let dx = 0; let dy = 0;
    if (args.length === 2) [dx, dy] = args;
    else if (args.length === 4) [dx, dy] = [args[0], args[1]];
    else if (args.length >= 8) [dx, dy] = [args[4], args[5]];
    this.calls.push({ op: 'drawImage', tag: img.tag, x: Math.round(dx), y: Math.round(dy), w: img.width, h: img.height });
    const keep = [this._fillCss, this._alpha];
    this._fillCss = img.css; this._fill = parseCss(img.css);
    this.fillRect(dx, dy, img.width, img.height);
    this._fillCss = keep[0]; this._fill = parseCss(keep[0]); this._alpha = keep[1];
  }
  // The wide-part 565 rasterizer (paintWidePartOp) clips to ctx.canvas and
  // read-modify-writes through getImageData/putImageData (effects.js
  // nativeStoreBlit565): dst pixels it does not touch must survive verbatim.
  get canvas() { return { width: this.w, height: this.h }; }
  getImageData(x, y, w, h) {
    const data = new Uint8ClampedArray(Math.max(1, w * h) * 4);
    for (let yy = 0; yy < h; yy += 1) {
      const sy = Math.floor(y) + yy; if (sy < 0 || sy >= this.h) continue;
      for (let xx = 0; xx < w; xx += 1) {
        const sx = Math.floor(x) + xx; if (sx < 0 || sx >= this.w) continue;
        const si = (sy * this.w + sx) * 4; const di = (yy * w + xx) * 4;
        data[di] = this.fb[si]; data[di + 1] = this.fb[si + 1]; data[di + 2] = this.fb[si + 2]; data[di + 3] = this.fb[si + 3];
      }
    }
    return { width: w, height: h, data };
  }
  putImageData(imageData, x, y) {
    const { data, width: w, height: h } = imageData;
    this.calls.push({ op: 'putImageData', x: Math.round(x), y: Math.round(y), w, h });
    for (let yy = 0; yy < h; yy += 1) {
      const ty = Math.floor(y) + yy; if (ty < 0 || ty >= this.h) continue;
      for (let xx = 0; xx < w; xx += 1) {
        const tx = Math.floor(x) + xx; if (tx < 0 || tx >= this.w) continue;
        const si = (yy * w + xx) * 4; const ti = (ty * this.w + tx) * 4;
        this.fb[ti] = data[si]; this.fb[ti + 1] = data[si + 1]; this.fb[ti + 2] = data[si + 2]; this.fb[ti + 3] = 255;
      }
    }
  }
  fillText(text, x, y) {
    const s = String(text);
    this.calls.push({ op: 'fillText', text: s, x, y, style: this._fillCss, baseline: this.textBaseline, align: this.textAlign });
    const fw = Math.max(1, rope2TextWidth(s));
    const fx = this.textAlign === 'center' ? x - (fw >> 1) : x;
    const keep = [this._fillCss, this._alpha];
    this.fillRect(fx, y, fw, 11);
    this._fillCss = keep[0]; this._fill = parseCss(keep[0]); this._alpha = keep[1];
  }
}

function makeFb(w, h, fill) {
  const fb = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) { fb[i * 4] = fill[0]; fb[i * 4 + 1] = fill[1]; fb[i * 4 + 2] = fill[2]; fb[i * 4 + 3] = 255; }
  return fb;
}
const px = (fb, w, x, y) => [fb[(y * w + x) * 4], fb[(y * w + x) * 4 + 1], fb[(y * w + x) * 4 + 2]];
function regionMode(fb, w, h, { x, y, w: rw, h: rh }) {
  const counts = new Map();
  for (let yy = Math.max(0, y); yy < Math.min(h, y + rh); yy += 1) {
    for (let xx = Math.max(0, x); xx < Math.min(w, x + rw); xx += 1) {
      const k = css(...px(fb, w, xx, yy));
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  let best = null; let bestN = 0; let total = 0;
  for (const [k, n] of counts) { total += n; if (n > bestN) { bestN = n; best = k; } }
  return { mode: best, frac: total ? bestN / total : 0 };
}
function fracEqual(fbA, fbB, w, h, { x, y, w: rw, h: rh }) {
  let same = 0; let total = 0;
  for (let yy = Math.max(0, y); yy < Math.min(h, y + rh); yy += 1) {
    for (let xx = Math.max(0, x); xx < Math.min(w, x + rw); xx += 1) {
      total += 1;
      const i = (yy * w + xx) * 4;
      if (fbA[i] === fbB[i] && fbA[i + 1] === fbB[i + 1] && fbA[i + 2] === fbB[i + 2]) same += 1;
    }
  }
  return total ? same / total : 1;
}
function overlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/* ------------------------------------------------- fixtures (served data) */
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
const glyphsJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/font-glyphs.json', import.meta.url), 'utf8'));
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));

function payloadRec(name) {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}
function bankStubs(name, tag, seed) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id, i) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, tag: `${tag}${i}`, css: css((seed + i * 37) % 200 + 30, (seed + i * 61) % 180 + 30, (seed + i * 97) % 160 + 40), px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
}
const fontBundle = { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page };
const hostAssets = {
  banks: {
    PRESS: bankStubs('i/IMG_PRESS', 'P', 11),
    GRADE: bankStubs('i/IMG_GRADE_12', 'G', 77),
    CMENU: bankStubs('i/IMG_CMENU', 'C', 131),
  },
  sprites: { TITLE: payloadRec('s/SPR_TITLE'), MAIN: payloadRec('s/SPR_MAIN'), M_SUB: payloadRec('s/SPR_M_SUB') },
  spriteImages: {
    TITLE: bankStubs('i/IMG_TITLE', 'T', 7),
    MAIN: bankStubs('i/IMG_MAIN', 'M', 41),
    M_SUB: bankStubs('i/IMG_M_SUB', 'S', 83),
  },
  font: fontBundle,
};
const menuAssets = {
  banks: {
    GMEM: bankStubs('i/IMG_GMENU', 'GM', 5),
    CMENU: bankStubs('i/IMG_CMENU', 'C', 131),
    I: bankStubs('i/IMG_I', 'I', 200),
  },
  sprites: { GM_T: payloadRec('s/SPR_GM_T'), M_SUB: payloadRec('s/SPR_M_SUB') },
  spriteImages: { GM_T: bankStubs('i/IMG_GM_T', 'GT', 23), M_SUB: bankStubs('i/IMG_M_SUB', 'S', 83) },
  font: fontBundle, tick: 0,
};

/** Paint like the hosts do: backdrop + plan + cancel over the synthetic room. */
function composeTitle(plan) {
  const under = makeFb(W, H, ROOM);
  const fb = makeFb(W, H, ROOM);
  const ctx = new TestCtx(fb, W, H);
  const backdrop = paintRoP2HostBackdrop(ctx, hostAssets);
  const audit = paintRoP2TitlePlan(ctx, plan, hostAssets);
  const cancel = paintRoP2HostCancel(ctx, hostAssets);
  return { fb, under, ctx, audit, backdrop, cancel };
}
function composeCollection(plan, subAction) {
  const under = makeFb(W, H, ROOM);
  const fb = makeFb(W, H, ROOM);
  const ctx = new TestCtx(fb, W, H);
  const backdrop = paintRoP2HostBackdrop(ctx, hostAssets);
  const subtitle = paintRoP2HostSubTitle(ctx, hostAssets, subAction, 0);
  const audit = paintRoP2CollectionPlan(ctx, plan);
  const cancel = paintRoP2HostCancel(ctx, hostAssets);
  return { fb, under, ctx, audit, backdrop, subtitle, cancel };
}
// Layered expectations over the room: backdrop blend, then the panel alpha.
// Mode 3: T(s,d) = trunc(s*d/31) per 5-bit channel, green (g>>2)>>1, expanded 5->8 / 6->8.
const blendTable3 = (fgHex, bgRgb) => {
  const fg = hex2rgb(fgHex);
  const sR = fg[0] >> 3;
  const sG = (fg[1] >> 2) >> 1;
  const sB = fg[2] >> 3;
  const dR = bgRgb[0] >> 3;
  const dG = (bgRgb[1] >> 2) >> 1;
  const dB = bgRgb[2] >> 3;
  const tR = Math.trunc((sR * dR) / 31);
  const tG = Math.trunc((sG * dG) / 31);
  const tB = Math.trunc((sB * dB) / 31);
  const word = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
  const expand5 = (v) => (v << 3) | (v >> 2);
  const expand6 = (v) => (v << 2) | (v >> 4);
  return [expand5((word >> 11) & 0x1f), expand6((word >> 5) & 0x3f), expand5(word & 0x1f)];
};
const BLEND = blendTable3('#3b5e41', ROOM);
// GameMenu_drawBack @0x47fd4 paints TWO white PERCENT-10 scanline passes over
// the blend (3px pitch 0x480b8 + 2px pitch 0x48150, the latter phase-flipped by
// the frame word), so a backdrop region carries four row classes: unlit, lit
// once (either pass), lit twice (y % 6 == 0 at phase 0). A region's mode is
// any of the three colours — a pin on ONE of them pinned the old single-pass
// port, not the native.
const SCAN1 = hex2rgb(mixCss('#ffffff', BLEND, 0.1));
const SCAN2 = hex2rgb(mixCss('#ffffff', SCAN1, 0.1));
const BACKDROP_MODES = [BLEND, SCAN1, SCAN2].map((b) => css(...b));
const SCAN1_SCALED = canvasMix([255, 255, 255], BLEND, 0.1);
const BACKDROP_MODES_SCALED = [BLEND, SCAN1_SCALED, canvasMix([255, 255, 255], SCAN1_SCALED, 0.1)].map((b) => css(...b));
const expBands = (bandCss, a) => [BLEND, SCAN1, SCAN2].map((b) => mixCss(bandCss, b, a));
// Title / Collection frames use GameMenu_drawBack's _bInGame=0 blend #555f57
// (0x483f8), not the in-game #3b5e41 (0x483dc).
const TITLE_BLEND = blendTable3('#555f57', ROOM);
const TITLE_SCAN1 = hex2rgb(mixCss('#ffffff', TITLE_BLEND, 0.1));
const TITLE_SCAN2 = hex2rgb(mixCss('#ffffff', TITLE_SCAN1, 0.1));
const TITLE_BACKDROP_MODES = [TITLE_BLEND, TITLE_SCAN1, TITLE_SCAN2].map((b) => css(...b));
const TITLE_SCAN1_SCALED = canvasMix([255, 255, 255], TITLE_BLEND, 0.1);
const TITLE_BACKDROP_MODES_SCALED = [TITLE_BLEND, TITLE_SCAN1_SCALED, canvasMix([255, 255, 255], TITLE_SCAN1_SCALED, 0.1)].map((b) => css(...b));
const expTitleBands = (bandCss, a) => [TITLE_BLEND, TITLE_SCAN1, TITLE_SCAN2].map((b) => mixCss(bandCss, b, a));

function titleAdapterOn(record) {
  const ds = {};
  const fb = makeFb(W, H, ROOM);
  const adapter = createRoP2TitleAdapter({
    ctx: new TestCtx(fb, W, H), publish: (k, v) => { ds[k] = String(v); }, gameTickMs: 50,
    content: () => content, assets: () => hostAssets,
    session: { titleActivate: (t, r) => record.push([t, r]), titleHasSave: () => true, titleOnPhase: () => {} },
  });
  return { adapter, ds, fb };
}
function hubAdapterOn() {
  const ds = {};
  const fb = makeFb(W, H, ROOM);
  const adapter = createRoP2CollectionHubAdapter({
    ctx: new TestCtx(fb, W, H), publish: (k, v) => { ds[k] = String(v); }, gameTickMs: 50,
    content: () => content, assets: () => hostAssets,
    session: { saveGameState: () => ({ itemSlots: [], collSwitch: 0 }), saveProfileState: () => ({ endings: [0, 0, 0, 0] }) },
  });
  return { adapter, ds, fb };
}

/* ------------------------------------------- chain 1a: start + confirm ---- */
test('depth start: backdrop + rows + cancel own every pixel; rows at the pinned coords', () => {
  const { CX, CY } = ROP2_TITLE_LCD;
  const plan = describeRoP2StartMenuDraw({ sel: 1, texts: ['처음부터', '불러오기', '다시하기', '컬렉션 리스트'], subTitle: 0 });
  const { fb, under, audit } = composeTitle(plan);
  // Backdrop blend repaints the row band (right of the pills, no covers/subtitle here).
  const band = { x: 196, y: 150, w: 36, h: 30 };
  assert.ok(fracEqual(fb, under, W, H, band) < 0.05, 'row band shows no underlay');
  assert.ok(TITLE_BACKDROP_MODES.includes(regionMode(fb, W, H, band).mode), 'row band mode is the 50% title blend (either scanline class)');
  // Cancel band paints (window x0..110 avoids the CMENU 6 label blit AND the
  // CMENU[1] bottom-right cover, x >= 115: with the native two scanline passes
  // only three of the nine band rows stay unlit, so a window that includes the
  // cover would make the band-over-cover colour the plurality).
  const cb = { x: 0, y: 391, w: 110, h: 9 };
  assert.ok(fracEqual(fb, under, W, H, cb) < 0.05, 'cancel band shows no underlay');
  assert.ok(expTitleBands('#0e110c', 0.8).includes(regionMode(fb, W, H, cb).mode), 'cancel band mode is the 80% band blend');
  // Rows: pinned centres/ys, selected 144 / unselected 132, disjoint runs.
  const rects = audit.audit.filter((a) => a.kind === 'sel-rect');
  assert.deepEqual(rects.map((r) => [r.x, r.y, r.w, r.h, r.selected]),
    [[54, 142, 132, 16, false], [48, 170, 144, 16, true], [54, 198, 132, 16, false], [54, 226, 132, 16, false]]);
  const texts = audit.audit.filter((a) => a.kind === 'text');
  assert.equal(texts.length, 4);
  const runs = texts.map((t) => ({ x: t.x, y: t.y, w: rope2TextWidth(t.text), h: 11 }));
  for (let i = 0; i < runs.length; i += 1) {
    assert.equal(texts[i].y, ROP2_START_MENU.rowYs[i] + 3, `row ${i} y`);
    assert.equal(texts[i].x, CX - (rope2TextWidth(texts[i].text) >> 1), `row ${i} centred on CX=${CX}`);
    for (let j = i + 1; j < runs.length; j += 1) assert.ok(!overlap(runs[i], runs[j]), `rows ${i}/${j} disjoint`);
  }
  assert.ok(CY === 200 && ROP2_START_MENU.rowYs[0] === CY - 58, 'rows derive from the live CY word');
});

test('depth confirm: info frame + band + labels at the NewGame_Render coords', () => {
  const { CX, CY } = ROP2_TITLE_LCD;
  const body = '저장한 데이터를 불러옵니다.;이대로 진행하시겠습니까?';
  const plan = describeRoP2ConfirmDraw({ sel: 1, bodyText: body, rowLabels: ['예', '아니오'], infoLines: ['1층 현관', '양수연 00:00:00'] });
  const { fb, under, audit } = composeTitle(plan);
  // Info frame fill (50% #7d846a over the blend) owns its rect (text-free window above line 1).
  const info = { x: 48, y: 138, w: 144, h: 8 };
  assert.ok(fracEqual(fb, under, W, H, info) < 0.05, 'info frame shows no underlay');
  assert.ok(expTitleBands('#7d846a', 0.5).includes(regionMode(fb, W, H, info).mode), 'info fill mode is the 50% round-rect fill');
  // Band body (80% black over the blend) owns its rect (window above line 1).
  const bodyRect = { x: 10, y: 204, w: 220, h: 9 };
  assert.ok(fracEqual(fb, under, W, H, bodyRect) < 0.05, 'band body shows no underlay');
  assert.ok(expTitleBands('#000000', 0.8).includes(regionMode(fb, W, H, bodyRect).mode), 'band body mode is the 80% black');
  // Geometry is relative to the live LCD words, values are the native words.
  assert.deepEqual([ROP2_CONFIRM_POPUP.band.y, ROP2_CONFIRM_POPUP.msg.y, ROP2_CONFIRM_POPUP.noticeMsgY], [CY + 1, CY + 14, CY + 27 - 5]);
  assert.deepEqual([ROP2_CONFIRM_POPUP.info.x, ROP2_CONFIRM_POPUP.info.y], [CX - 0x52, CY - 0x3f]);
  const texts = audit.audit.filter((a) => a.kind === 'text');
  const ys = texts.map((t) => t.y);
  assert.deepEqual(ys.slice(0, 2), [CY - 53, CY - 39], 'info lines at 147/161');
  assert.deepEqual(ys.slice(2, 4), [CY + 14, CY + 30], 'message lines at 214/230 (step HEIGHT_HAN+5=16 @0x55360, audit popup-multiline-pitch-15 — a move back to 214/229 re-asserts RoP1s 15px step)');
  assert.deepEqual(ys.slice(4), [CY + 78, CY + 78], 'row labels at 278');
  const runs = texts.map((t) => ({ x: t.x, y: t.y, w: rope2TextWidth(t.text), h: 11 }));
  for (let i = 0; i < runs.length; i += 1) {
    for (let j = i + 1; j < runs.length; j += 1) assert.ok(!overlap(runs[i], runs[j]), `texts ${i}/${j} disjoint`);
  }
  const rows = audit.audit.filter((a) => a.kind === 'sel-rect');
  assert.deepEqual(rows.map((r) => [r.x, r.selected]), [[45, false], [129, true]]);
  assert.deepEqual(plan.notes, [], 'info lines supplied: no fail-closed note');
  const planNull = describeRoP2ConfirmDraw({ sel: 1, bodyText: body, rowLabels: ['예', '아니오'] });
  assert.deepEqual(planNull.notes, ['save-info-unavailable:floor/room/time (pre-game save readers)'], 'missing save words fail closed BY NAME');
});

test('depth confirm delete-notice: single pill + OK label + centred line', () => {
  const { CX, CY } = ROP2_TITLE_LCD;
  const plan = describeRoP2ConfirmDraw({ sel: 0, bodyText: '삭제되었습니다.', deleteNotice: true, rowLabels: ['OK'] });
  const rows = plan.draws.filter((d) => d.kind === 'sel-rect');
  assert.equal(rows.length, 1, 'one pill');
  assert.deepEqual([rows[0].x, rows[0].anchor, rows[0].selected], [CX, 0x11, true], 'centred single pill, selected: true per native NewGame_Render 0x75a20');
  const labels = plan.draws.filter((d) => d.kind === 'text' && d.y === CY + 78);
  assert.equal(labels.length, 1);
  assert.deepEqual([labels[0].x, labels[0].text], [CX, 'OK']);
  const msg = plan.draws.filter((d) => d.kind === 'text' && d.y !== CY + 78);
  assert.deepEqual(msg.map((m) => m.y), [CY + 27 - 5], 'notice line at 222');
});

/* ------------------------------------------- chain 1b: hub views ---------- */
test('depth hub-main: frame fill + band body + pills at 48/54; texts centred', () => {
  const { CY } = ROP2_TITLE_LCD;
  const rows = ['엔딩 0/30', '캐릭터 10 · 프로필 0/90', '키워드 0/165'];
  const plan = describeRoP2CollectionDraw({ view: 'main', heading: '엔딩 0/30', sel: 0, percent: 0, popup: '선택하십시오.', rows });
  const { fb, under, ctx, audit, subtitle } = composeCollection(plan, 6);
  assert.equal(subtitle.painted, true, 'M_SUB action 6 paints');
  assert.equal(subtitle.action, 6);
  // Header frame fill (50% #7d846a; text-free window left of the centred header).
  const fr = { x: 40, y: 139, w: 30, h: 16 };
  assert.ok(fracEqual(fb, under, W, H, fr) < 0.05, 'header frame shows no underlay');
  assert.ok(expBands('#7d846a', 0.5).includes(regionMode(fb, W, H, fr).mode), 'header fill mode is the 50% round-rect fill');
  // Popup band body (80% black; window between the top bands and line 1 at 184).
  const band = { x: 10, y: 175, w: 220, h: 8 };
  assert.ok(fracEqual(fb, under, W, H, band) < 0.05, 'band body shows no underlay');
  assert.ok(expBands('#000000', 0.8).includes(regionMode(fb, W, H, band).mode), 'band body mode is the 80% black');
  // Pills land at the native anchored boxes (selected 48/144, unselected 54/132).
  const pills = audit.rects.filter((r) => !r.frame && !r.popup);
  assert.deepEqual(pills.map((r) => [r.x, r.y, r.w, r.selected]), [[48, 236, 144, true], [54, 261, 132, false], [54, 286, 132, false]]);
  const pillPx = regionMode(fb, W, H, { x: 48, y: 236, w: 144, h: 16 });
  assert.equal(pillPx.mode, PILL_SEL, 'selected pill body paints at the native rect');
  // Texts: audit carries native centres; calls centre on the top baseline.
  const calls = ctx.calls.filter((c) => c.op === 'fillText');
  assert.ok(calls.length >= 4, 'header + popup + 3 rows paint');
  for (const c of calls) {
    assert.equal(c.align, 'center', `'${c.text.slice(0, 12)}' centred`);
    assert.equal(c.baseline, 'top', `'${c.text.slice(0, 12)}' top-baselined`);
    assert.equal(c.x, 120, `'${c.text.slice(0, 12)}' at CX`);
  }
  const header = calls[0];
  assert.deepEqual([header.y, header.style], [CY - 58, '#fdff9a'], 'header at 142 in 0xFDFF9A');
  assert.deepEqual(audit.texts.map((t) => t.y), [CY - 58, CY - 16, CY + 39, CY + 64, CY + 89], 'text rows at 142/184/239/264/289');
  const runs = calls.map((c) => { const w = rope2TextWidth(c.text); return { x: c.x - (w >> 1), y: c.y, w, h: 11 }; });
  for (let i = 0; i < runs.length; i += 1) {
    for (let j = i + 1; j < runs.length; j += 1) assert.ok(!overlap(runs[i], runs[j]), `hub texts ${i}/${j} disjoint`);
  }
});

test('depth hub-endmenu: header + 30 cells at the grid coords', () => {
  const cells = Array.from({ length: 30 }, (_, i) => ({ open: i % 3 !== 0, seen: true, badge: 0, index: i }));
  const plan = describeRoP2CollectionDraw({ view: 'endmenu', heading: '엔딩', cells, sel: 0, openTotal: 20, lockedLabel: '미입수 엔딩' });
  const { fb, under, audit, subtitle } = composeCollection(plan, 9);
  assert.equal(subtitle.action, 9, 'M_SUB action 9 paints');
  const g = ROP2_COLLECTION_ENDMENU;
  assert.deepEqual([g.x0, g.y0, g.pitchX, g.pitchY], [26, 167, 24, 23]);
  const icons = audit.icons.filter((c) => c.kind === 'kw-icon');
  assert.equal(icons.length, 30, '30 cell icons audited');
  // Cell 0 is locked (0%3===0) → GMEM dot at cell+(4,6); cell 29 is open → CMENU 15 at the cell.
  assert.deepEqual([icons[0].x, icons[0].y, icons[0].child], [26 + 4, 167 + 6, 0], 'locked cell 0 draws the dot at cell+(4,6)');
  assert.deepEqual([icons[29].x, icons[29].y, icons[29].child], [26 + 24 * 5, 167 + 23 * 3, 15], 'open id 29 at col 5 row 3');
  const cellPx = regionMode(fb, W, H, { x: 26, y: 167, w: 21, h: 21 });
  assert.notEqual(cellPx.mode, css(...ROOM), 'cell paints over the room');
  assert.ok(fracEqual(fb, under, W, H, { x: 26, y: 167, w: 188, h: 92 }) < 0.05, 'grid shows no underlay');
  const fr = { x: 40, y: 139, w: 30, h: 16 };
  assert.ok(expBands('#7d846a', 0.5).includes(regionMode(fb, W, H, fr).mode), 'endmenu header fill matches the main header');
});

test('depth hub-char (adapter): header at 131 + centred names/jobs', () => {
  const { adapter, ds, fb } = hubAdapterOn();
  adapter.mount();
  adapter.handlePointer(120, 268); // main row 1 cursor move
  adapter.paint(); // the rendered frame consumes the pending point (MainFrame_initTouchPoint @0x5be94)
  adapter.handlePointer(120, 268); // main row 1 -> char
  assert.equal(ds.rop2CollectionView, 'char');
  const under = makeFb(W, H, ROOM);
  const audit = adapter.paint();
  assert.ok(audit && audit.subtitle && audit.subtitle.painted, 'subtitle composes');
  assert.equal(audit.subtitle.action, 7, 'char subtitle action 7');
  const header = audit.texts[0];
  assert.deepEqual([header.x, header.y], [120, ROP2_COLLECTION_CHAR_HEADER.y], 'char header centred at (120,131)');
  assert.match(String(header.text), /0\/90$/, 'char header carries open/90');
  const names = audit.texts.filter((t) => t.kind === 'char-name');
  assert.ok(names.length > 0, 'names paint');
  assert.ok(names.every((t) => t.x === 87), 'names centred on 87');
  const jobs = audit.texts.filter((t) => t.kind === 'char-job');
  assert.ok(jobs.every((t) => t.x === 153), 'jobs centred on 153');
  const pills = audit.rects.filter((r) => !r.frame && !r.popup);
  assert.deepEqual(pills.map((r) => [r.x, r.y, r.w, r.h, r.selected])[0], [43, 150, 154, 15, true], 'selected char pill at (43,150,154,15)');
  assert.ok(pills.slice(1).every((r) => r.x === 50 && r.w === 141 && r.h === 15 && !r.selected), 'unselected char pills at (50,*,141,15)');
  assert.ok(fracEqual(fb, under, W, H, { x: 43, y: 150, w: 154, h: 15 }) < 0.05, 'char row 0 shows no underlay');
  assert.equal(regionMode(fb, W, H, { x: 43, y: 150, w: 154, h: 15 }).mode, PILL_SEL, 'selected char pill body paints');
});

test('depth hub-detail: banded frame + centred title; locked labels by kind', () => {
  for (const [dscKind, lockedLabel, subAction, line2Y] of [['end', '미입수 엔딩', 9, 225], ['keyword', '미입수 키워드', 8, 225]]) {
    const plan = describeRoP2CollectionDraw({ view: 'detail', detail: { title: 'catalog-row', sw: 0 }, dscKind, page: 0, pages: 1, lockedLabel });
    const { fb, under, ctx, audit, subtitle } = composeCollection(plan, subAction);
    assert.equal(subtitle.action, subAction, `${dscKind} keeps the parent subtitle`);
    // Dsc frame body (60% black over the blend; window below the dots row).
    const body = { x: 10, y: 230, w: 220, h: 20 };
    assert.ok(fracEqual(fb, under, W, H, body) < 0.05, `${dscKind} frame shows no underlay`);
    assert.ok(expBands('#000000', 0.6).includes(regionMode(fb, W, H, body).mode), `${dscKind} frame body is the 60% black`);
    const calls = ctx.calls.filter((c) => c.op === 'fillText');
    assert.equal(calls.length, 3, 'locked num prefix + subject + second line (KeywordMenu_drawTitle @0x594e8)');
    const w1 = rop2HfGetWidth('01.');
    const w2 = rop2HfGetWidth(lockedLabel);
    const x0 = 120 - ((w1 + w2) >> 1);
    assert.deepEqual([calls[0].x, calls[0].y, calls[0].text, calls[0].align, calls[0].baseline], [x0, 191, '01.', 'left', 'top'], `locked num prefix at (${x0},191)`);
    assert.deepEqual([calls[1].x, calls[1].y, calls[1].text, calls[1].align, calls[1].baseline], [x0 + w1, 191, lockedLabel, 'left', 'top'], `locked subject at (${x0 + w1},191)`);
    assert.equal(audit.texts[0].y, ROP2_COLLECTION_DSC.titleY, 'locked title at the pinned y');
    assert.deepEqual([calls[2].x, calls[2].y, calls[2].text, calls[2].align, calls[2].baseline], [120, line2Y, lockedLabel, 'center', 'top'], `locked second line at (120,${line2Y})`);
  }
  // Unlocked keyword detail: num-title centred as prefix+subject, body left at 26, disjoint.
  const plan = describeRoP2CollectionDraw({
    view: 'detail', dscKind: 'keyword', page: 0, pages: 1,
    detail: { title: '메뉴 사용', body: '밤 11시에 이방 저방에서;소리가 들린다.', subject: '밤 11시', sw: 2 },
  });
  const { ctx } = composeCollection(plan, 8);
  const calls = ctx.calls.filter((c) => c.op === 'fillText');
  const w1 = rop2HfGetWidth('01.');
  const w2 = rop2HfGetWidth('메뉴 사용');
  const x0 = 120 - ((w1 + w2) >> 1);
  const prefix = calls.find((c) => /^\d\d\./.test(c.text));
  const subject = calls.find((c) => c.text === '메뉴 사용');
  assert.ok(prefix, 'num-title prefix paints');
  assert.ok(subject, 'num-title subject paints');
  assert.deepEqual([prefix.x, prefix.y, prefix.align], [x0, 191, 'left'], `num-title prefix at (${x0},191)`);
  assert.deepEqual([subject.x, subject.y, subject.align], [x0 + w1, 191, 'left'], `num-title subject at (${x0 + w1},191)`);
  const bodyCalls = calls.filter((c) => !/^\d\d\./.test(c.text) && c.text !== '메뉴 사용');
  assert.ok(bodyCalls.length > 0, 'desc body paints');
  for (const bc of bodyCalls) {
    assert.deepEqual([bc.x, bc.align], [26, 'left'], 'desc body left at 26');
  }
  const runs = calls.map((c) => { const w = rope2TextWidth(c.text); return { x: c.align === 'center' ? c.x - (w >> 1) : c.x, y: c.y, w, h: 11 }; });
  for (let i = 0; i < runs.length; i += 1) {
    for (let j = i + 1; j < runs.length; j += 1) assert.ok(!overlap(runs[i], runs[j]), `detail texts ${i}/${j} disjoint`);
  }
});

test('depth title-options overlay: no up tabs out of game; chrome composes', () => {
  const entries = content.textBanks['t/T_SYS'].entries;
  const plan = describeRoP2OptMenuDraw({
    sel: 2, labels: [2, 3, 4, 5, 6, 7, 8, 9].map((id) => entries[id]),
    values: [1, 1, 1, 4, 0, 1, 0, 0],
    valueStrings: { on: entries[10], off: entries[11], basic: entries[12], word: entries[13] },
    head: { inGame: false },
  });
  assert.ok(!plan.draws.some((d) => d.kind === 'leaf-strip'), 'title-side overlay emits no up tabs');
  const under = makeFb(W, H, ROOM);
  const fb = makeFb(W, H, ROOM);
  const ctx = new TestCtx(fb, W, H);
  const secAssets = {
    banks: { CMENU: menuAssets.banks.CMENU }, sprites: { M_SUB: menuAssets.sprites.M_SUB },
    spriteImages: { M_SUB: menuAssets.spriteImages.M_SUB }, font: fontBundle,
  };
  const backdrop = paintRoP2HostBackdrop(ctx, secAssets);
  const subtitle = paintRoP2HostSubTitle(ctx, secAssets, 1, 0);
  const audit = paintRoP2SecondaryPlan(ctx, plan, secAssets);
  const cancel = paintRoP2HostCancel(ctx, secAssets);
  assert.equal(backdrop.painted, true);
  assert.equal(subtitle.painted, true, 'M_SUB action 1 paints');
  assert.equal(cancel.painted, true);
  assert.ok(fracEqual(fb, under, W, H, { x: 20, y: 150, w: 200, h: 120 }) < 0.05, 'row zone shows no underlay');
  assert.ok(fracEqual(fb, under, W, H, { x: 0, y: 391, w: 200, h: 9 }) < 0.05, 'cancel band shows no underlay');
  const rows = audit.audit.filter((a) => a.kind === 'sel-rect');
  assert.equal(rows.length, 8, '8 row pills');
  assert.deepEqual([rows[0].x, rows[0].y, rows[2].x, rows[2].w], [50, 134, 43, 154], 'unselected 50/140, selected 43/154');
  assert.ok(audit.audit.some((a) => a.kind === 'cancel-band'), 'cancel marker audited');
});

test('shot-B regression: start over a hub-painted canvas owns its band', () => {
  const record = [];
  const { adapter, fb } = titleAdapterOn(record);
  adapter.mount();
  adapter.handlePointer(120, 200); adapter.handlePointer(120, 200); adapter.tick(50 * 40);
  adapter.handlePointer(94 + 27, 136 + 7); // menu row 0 -> start
  adapter.paint(); // start over the menu
  // Paint the hub onto the shared canvas, then leave its pixels stale (hub
  // dismiss keeps the last hub frame on screen — the shot-B setup).
  const hubPlan = describeRoP2CollectionDraw({ view: 'main', heading: '엔딩 0/30', sel: 0, percent: 0, popup: '', rows: ['엔딩 0/30', '캐릭터 10 · 프로필 0/90', '키워드 0/165'] });
  paintRoP2HostBackdrop(new TestCtx(fb, W, H), hostAssets);
  paintRoP2CollectionPlan(new TestCtx(fb, W, H), hubPlan);
  const stale = Uint8ClampedArray.from(fb);
  adapter.paint(); // start repaints over the stale hub surface
  const band = { x: 0, y: 137, w: 240, h: 120 };
  assert.ok(fracEqual(fb, stale, W, H, band) < 0.5, `start band mostly fresh (got ${fracEqual(fb, stale, W, H, band).toFixed(3)})`);
  // And the composed audit still carries the plan audit for the headless mirror.
  const audit = adapter.paint();
  assert.equal(audit.kind, 'rop2-start-menu');
  assert.ok(Array.isArray(audit.audit) && audit.audit.length > 0, 'plan audit intact');
  assert.ok(audit.backdrop && audit.backdrop.painted, 'backdrop audit attached');
  assert.ok(audit.cancel && audit.cancel.painted, 'cancel audit attached');
});

/* ------------------------------------------------ chain 2: notebook ----- */
function menuExtra(over = {}) {
  const kwSwitch = new Map(content.keywords.map((k) => [k.id, 2]));
  return {
    rosterIds: content.chars.map((c) => c.id),
    seen: new Set(), kwSwitch,
    kwEnabled: (id) => keywordSwitchEnabled(kwSwitch.get(id)),
    profileEnabled: () => true, profileSwitch: new Map(content.profiles.map((p) => [p.id, 1])),
    inGame: true, mapIndex: 7, optValues: [1, 1, 1, 4, 0, 1, 0, 0],
    ...over,
  };
}
function composeMenu(menu) {
  const under = makeFb(W, H, ROOM);
  const fb = makeFb(W, H, ROOM);
  const ctx = new TestCtx(fb, W, H);
  const ops = describeRoP2MenuDraw(menu, { inventory: [0, 1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1], mapId: 7 }, content, menuExtra());
  const audit = paintRoP2Menu(ctx, ops, menuAssets);
  return { fb, under, ctx, ops, audit };
}
const BACKDROP_WIN = { x: 150, y: 60, w: 60, h: 30 }; // no covers/subtitle/rows
const CANCEL_WIN = { x: 0, y: 391, w: 200, h: 9 }; // label-free band window

test('depth menu leaves: backdrop + cancel repaint every depth; texts disjoint', () => {
  const depths = [
    ['overview', { open: true, overview: true, tab: 0, sel: 0, anim: 0 }],
    ['item', { open: true, tab: 0, sel: 0, anim: 0 }],
    ['char', { open: true, tab: 1, sel: 0, anim: 0 }],
    ['char-info', { open: true, tab: 1, sel: 0, sub: 'char-info', charId: 0, subSel: 0, anim: 0 }],
    ['keyword', { open: true, tab: 2, sel: 0, cat: 0, kwTab: 0, anim: 0 }],
    ['keyword-dsc', { open: true, tab: 2, sel: 0, cat: 0, sub: 'keyword-dsc', dscIdx: 0, dscSel: 0, anim: 0 }],
    ['map', { open: true, tab: 3, sel: 0, anim: 0 }],
    ['opt', { open: true, tab: 4, sel: 3, anim: 0 }],
    ['sys', { open: true, tab: 5, sel: 0, anim: 0 }],
  ];
  for (const [label, menu] of depths) {
    const { fb, under, ops, audit } = composeMenu(menu);
    assert.ok(ops, `${label}: plan builds`);
    assert.ok(fracEqual(fb, under, W, H, BACKDROP_WIN) < 0.05, `${label}: backdrop shows no underlay`);
    assert.ok(BACKDROP_MODES.includes(regionMode(fb, W, H, BACKDROP_WIN).mode), `${label}: backdrop mode is the 50% blend (either scanline class)`);
    assert.ok(fracEqual(fb, under, W, H, CANCEL_WIN) < 0.05, `${label}: cancel shows no underlay`);
    assert.ok(ops.draws.some((d) => d.kind === 'cancel-band'), `${label}: cancel emitted`);
    // Menu audits carry native centres for centred kinds (first-line footprints;
    // multi-line desc bodies are bound by their plan width/maxLines pins).
    const runs = (audit.text ?? []).map((t) => {
      const w = Math.max(1, rope2TextWidth(String(t.text ?? '').slice(0, 24)));
      const centred = t.kind === 'opt-label' || t.kind === 'num-title' || t.anchor === 1;
      return { x: centred ? t.x - (w >> 1) : t.x, y: t.y, w, h: 11 };
    });
    for (let i = 0; i < runs.length; i += 1) {
      for (let j = i + 1; j < runs.length; j += 1) assert.ok(!overlap(runs[i], runs[j]), `${label}: texts ${i}/${j} disjoint`);
    }
  }
});

test('depth opt/sys: a drawMenuSelRect pill behind EVERY row at 43/50', () => {
  const opt = composeMenu({ open: true, tab: 4, sel: 3, anim: 0 });
  const optPills = opt.ops.draws.filter((d) => d.kind === 'opt-row');
  assert.equal(optPills.length, 8, '8 opt pills');
  assert.deepEqual(optPills.map((d) => [d.y, d.w, d.selected]),
    [134, 154, 174, 194, 214, 234, 254, 274].map((y) => [y, y === 194 ? 154 : 140, y === 194]));
  assert.ok(optPills.every((d) => d.x === 120 && d.anchor === 0x11), 'opt pills centred on CX anchor 0x11');
  assert.equal(regionMode(opt.fb, W, H, { x: 43, y: 194, w: 154, h: 16 }).mode, PILL_SEL, 'selected opt pill body at (43,194)');
  assert.equal(regionMode(opt.fb, W, H, { x: 50, y: 134, w: 140, h: 16 }).mode, PILL_NORM, 'unselected opt pill body at (50,134)');
  const sys = composeMenu({ open: true, tab: 5, sel: 0, anim: 0 });
  const sysPills = sys.ops.draws.filter((d) => d.kind === 'opt-row');
  assert.equal(sysPills.length, 4, '4 sys pills');
  assert.deepEqual(sysPills.map((d) => [d.y, d.w, d.selected]),
    [170, 190, 210, 230].map((y) => [y, y === 170 ? 154 : 140, y === 170]));
  assert.equal(regionMode(sys.fb, W, H, { x: 43, y: 170, w: 154, h: 16 }).mode, PILL_SEL, 'selected sys pill body at (43,170)');
  assert.equal(regionMode(sys.fb, W, H, { x: 50, y: 190, w: 140, h: 16 }).mode, PILL_NORM, 'unselected sys pill body at (50,190)');
  const quit = composeMenu({ open: true, tab: 5, sel: 3, quitConfirm: { v: 0 }, anim: 0 });
  const qpills = quit.ops.draws.filter((d) => d.kind === 'opt-row' && d.y === 251);
  assert.equal(qpills.length, 2, 'both quit buttons paint');
  assert.deepEqual(qpills.map((d) => [d.x, d.w, d.selected]), [[40, 66, false], [134, 66, true]],
    'CENTRES CX-0x2f=73 / CX+0x2f=167 (0x4849c sub r0,r0,#0x2f) — top-lefts 40/134, exactly the touch zones (0x45e30 sub r2,r5,#0x50 / 0x45e8c add r5,#0xe); move back = the 91/149 decimal-slip pill pair at 58/116');
});

test('depth keyword-dsc: banded frame + centred num-title + left body', () => {
  const { fb, under, ops } = composeMenu({ open: true, tab: 2, sel: 0, cat: 0, sub: 'keyword-dsc', dscIdx: 0, dscSel: 0, anim: 0 });
  const frame = ops.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame.x, frame.y, frame.w, frame.h, frame.mode, frame.alphaPct], [0, 137, 240, 196, 1, 0x3c], 'dsc frame is the XYWH style-1 call at alpha 60');
  const body = { x: 10, y: 310, w: 40, h: 20 };
  assert.ok(fracEqual(fb, under, W, H, body) < 0.05, 'dsc body shows no underlay');
  assert.ok(expBands('#000000', 0.6).includes(regionMode(fb, W, H, body).mode), 'dsc body mode is the 60% black');
  const top = { x: 150, y: 137, w: 80, h: 1 };
  assert.ok(expBands('#898989', 0.6).includes(regionMode(fb, W, H, top).mode), 'dsc top band is the style-1 0x898989');
  const nt = ops.draws.find((d) => d.kind === 'num-title');
  assert.deepEqual([nt.cx, nt.y], [120, 191], 'num-title centred at (120,191)');
});

test('depth sys overlays: help tab glyphs + quit pills paint at the native coords (both sizes)', () => {
  // HelpMenu_Render @0x485d8: the 8 section tabs are CMENU glyph blits
  // (plain child 0x11, selected 0x10, 9x14, x (CX-0x2e)+12i, y CY-0x14 —
  // 0x486f4/0x48708/0x48720), NOT an 'n/8' text stand-in.
  const help = composeMenu({ open: true, tab: 5, sel: 2, help: { section: 3, page: 0 }, anim: 0 });
  const tabs = help.ops.draws.filter((d) => d.kind === 'help-tab');
  assert.equal(tabs.length, 8, 'eight tab glyphs');
  assert.deepEqual(tabs.map((d) => [d.child, d.x, d.y, d.anchor]),
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i === 3 ? 0x10 : 0x11, 74 + 12 * i, 180, 9]),
    'selected glyph child 16 at the section, 17 elsewhere, on the 12px ladder');
  assert.ok(!help.ops.draws.some((d) => d.kind === 'opt-label' && /\/8$/.test(String(d.text))),
    'move back = the "section x/8" text stand-in for the CMENU 16/17 glyphs returns');
  const glyph = help.ctx.calls.filter((c) => c.op === 'drawImage' && (c.tag === 'C16' || c.tag === 'C17'));
  assert.equal(glyph.length, 8, 'every glyph blits through the anchored image path');
  assert.deepEqual(glyph.map((c) => [c.x, c.y]), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [74 + 12 * i, 180]));

  // QuitGame_Render @0x4849c/0x484d8: pill CENTRES CX-0x2f=73 / CX+0x2f=167 —
  // anchored lefts 40/134, exactly the checkTouchPoint zones @0x45e30/0x45e8c.
  const quit = composeMenu({ open: true, tab: 5, sel: 3, quitConfirm: { v: 0 }, anim: 0 });
  assert.equal(regionMode(quit.fb, W, H, { x: 44, y: 252, w: 58, h: 13 }).mode, PILL_NORM,
    'v 0 = 아니오 held: the YES pill (left x 40) paints UNSELECTED #1e2217');
  assert.equal(regionMode(quit.fb, W, H, { x: 137, y: 252, w: 58, h: 13 }).mode, PILL_SEL,
    'the NO pill (left x 134) paints SELECTED #444738');
  const gap = regionMode(quit.fb, W, H, { x: 108, y: 251, w: 24, h: 16 });
  assert.ok(BACKDROP_MODES.includes(gap.mode),
    `the 106..134 inter-pill gap stays pure backdrop (old 91/149 pair painted pill into it): ${gap.mode}`);
  // Same geometry at 320x480 client pixels (non-uniform scale, logical 240x400).
  const fb2 = makeFb(320, 480, ROOM);
  const ctx2 = new TestCtx(fb2, 320, 480);
  ctx2.setTransform(320 / 240, 0, 0, 480 / 400, 0, 0);
  paintRoP2Menu(ctx2, quit.ops, menuAssets);
  assert.equal(regionMode(fb2, 320, 480, { x: 64, y: 310, w: 60, h: 12 }).mode, PILL_NORM_SCALED,
    'scaled yes-pill body (logical 43..103) still unselected grey');
  assert.equal(regionMode(fb2, 320, 480, { x: 190, y: 310, w: 60, h: 12 }).mode, PILL_SEL_SCALED,
    'scaled no-pill body (logical 137..197) still selected gold-brown');
});

/* --------------------------------------- size-proof + blank control ------ */
test('painters assume no backing size: the start frame scales to 320x480', () => {
  const plan = describeRoP2StartMenuDraw({ sel: 0, texts: ['처음부터', '불러오기', '다시하기', '컬렉션 리스트'], subTitle: 0 });
  const under = makeFb(320, 480, ROOM);
  const fb = makeFb(320, 480, ROOM);
  const ctx = new TestCtx(fb, 320, 480);
  ctx.setTransform(320 / 240, 0, 0, 480 / 400, 0, 0); // logical 240x400 -> 320x480 backing
  paintRoP2HostBackdrop(ctx, hostAssets);
  paintRoP2TitlePlan(ctx, plan, hostAssets);
  paintRoP2HostCancel(ctx, hostAssets);
  // Scaled row band (0,137,240,120) -> (0,182.7,320,160): right of the pills.
  // (Fractional scanline rows inflate under ceil, so either row phase proves the paint.)
  const band = { x: 264, y: 240, w: 48, h: 40 };
  assert.ok(fracEqual(fb, under, 320, 480, band) < 0.05, 'scaled band shows no underlay');
  assert.ok(TITLE_BACKDROP_MODES_SCALED.includes(regionMode(fb, 320, 480, band).mode), 'scaled band mode is the 50% title blend (either scanline class)');
  // Scaled selected pill (48,142,144,16) -> x64..256, y170.4..189.6.
  const pill = { x: 80, y: 174, w: 160, h: 12 };
  assert.equal(regionMode(fb, 320, 480, pill).mode, PILL_SEL_SCALED, 'scaled pill body paints');
});

test('depth hub-keyword: hub fill + tabs + 32-grid + footer; art blits with banks, boxes without', () => {
  const plan = describeRoP2CollectionDraw({
    view: 'keyword', heading: '달성도', openTotal: 0, cat: 0, sel: 0, gridFocus: true,
    content, kwSwitch: () => 0, mapIndex: 0,
  });
  const under = makeFb(W, H, ROOM);
  const fb = makeFb(W, H, ROOM);
  const ctx = new TestCtx(fb, W, H);
  paintRoP2HostBackdrop(ctx, hostAssets);
  const audit = paintRoP2CollectionPlan(ctx, plan, menuAssets);
  paintRoP2HostCancel(ctx, hostAssets);
  // Hub fill (80,140,84,20) paints before the strip; header text at y145.
  // The hub fill is the OPAQUE DM_FillRectRGB (no alpha slot): its pixels are
  // 0x7b7e6e's packed 565 word, whatever lies beneath.
  assert.equal(regionMode(fb, W, H, { x: 80, y: 155, w: 84, h: 5 }).mode, rop2Css565('#7b7e6e'), 'hub fill owns its band');
  const tabs = audit.icons.filter((c) => c.kind === 'kw-tab');
  assert.equal(tabs.length, 4, '4 strip tabs');
  assert.ok(tabs.every((t) => t.blitted), 'tabs blit with banks (no fallback)');
  const dots = audit.icons.filter((c) => c.kind === 'kw-icon');
  assert.ok(dots.length > 0 && dots.every((d) => d.blitted && d.child === 0), 'sw0 type-0 cells blit the GMEM dot');
  assert.ok(audit.missingArt.length === 0, `no missing art with full banks (got ${JSON.stringify(audit.missingArt).slice(0, 200)})`);
  // Without banks the SAME plan degrades to exact-geometry boxes, every miss listed.
  const ctx2 = new TestCtx(makeFb(W, H, ROOM), W, H);
  const audit2 = paintRoP2CollectionPlan(ctx2, plan);
  assert.ok(audit2.missingArt.length > 0, 'missing banks are listed, never silent');
  assert.ok(audit2.icons.every((c) => c.blitted === false), 'fallback boxes, no blits');
});

test('depth hub-profile: band + labels/fields + 5x2 grid + edge-box footer; portrait audits without art', () => {
  const plan = describeRoP2CollectionDraw({
    view: 'profile', charId: 0, sel: 0, content,
    profileSwitch: () => 3, charAction: 22, tick: 0,
  });
  const { fb, under, ctx, audit } = composeCollection(plan, 7);
  assert.ok(expBands('#000000', 0x46 / 100).includes(regionMode(fb, W, H, { x: 10, y: 165, w: 220, h: 5 }).mode), 'ci band owns its row (70% black)');
  assert.equal(audit.icons.filter((c) => c.kind === 'ci-label').length, 5, '5 field labels');
  assert.equal(audit.texts.filter((c) => c.kind === 'ci-field').length, 4, '4 field texts');
  assert.ok(audit.rects.some((r) => r.edgeBox && r.w === 117 && r.h === 18), 'footer edge box (21,336,117,18)');
  const portrait = audit.sprites.find((s) => s.sprite === 'CH_00');
  assert.equal(portrait.action, 22, 'portrait sprite + hub action audited');
  assert.equal(portrait.parts, 0, 'no CH art in the host bundle (app.js DIFF pending)');
  assert.ok(audit.missingArt.some((m) => m.kind === 'ci-portrait'), 'portrait miss listed, never a silent hole');
});

test('depth hub-desc: full-text op slices the requested 6-line page at (26,225)', () => {
  const body = Array.from({ length: 14 }, (_, i) => `line${i};`).join('');
  for (const [page, first] of [[0, 'line0'], [1, 'line6']]) {
    const plan = describeRoP2CollectionDraw({
      view: 'detail', dscKind: 'keyword', page, pages: 3,
      detail: { title: 't', body, sw: 2, number: 0 },
    });
    const ctx = new TestCtx(makeFb(W, H, ROOM), W, H);
    const audit = paintRoP2CollectionPlan(ctx, plan);
    const desc = audit.texts.find((t) => t.kind === 'desc');
    assert.deepEqual([desc.x, desc.y, desc.page, desc.lines], [26, 225, page, 6], `page ${page} slices 6 lines at (26,225)`);
    const firstLine = ctx.calls.find((c) => c.op === 'fillText' && c.y === 225 && c.align === 'left' && !/^\d\d\./.test(c.text));
    assert.ok(firstLine && firstLine.text.startsWith(first), `page ${page} starts at ${first} (got ${firstLine?.text})`);
  }
});

test('blank control: empty plans score 0 and touch no pixel', () => {
  const under = makeFb(W, H, ROOM);
  const fb = makeFb(W, H, ROOM);
  const audit = paintRoP2CollectionPlan(new TestCtx(fb, W, H), { kind: 'rop2-collection', view: 'main', draws: [] });
  assert.equal(audit.score, 0);
  assert.equal(fracEqual(fb, under, W, H, { x: 0, y: 0, w: W, h: H }), 1, 'no pixel touched');
  const taudit = paintRoP2TitlePlan(new TestCtx(fb, W, H), { kind: 'rop2-start-menu', draws: [] }, hostAssets);
  assert.deepEqual(taudit.audit, []);
  assert.equal(fracEqual(fb, under, W, H, { x: 0, y: 0, w: W, h: H }), 1, 'no pixel touched');
});
