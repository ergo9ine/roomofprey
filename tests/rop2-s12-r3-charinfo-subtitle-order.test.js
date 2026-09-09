/**
 * S12-01 (round 3): In-game CharInfoMenu profile portraits must draw before
 * the CHARACTER subtitle sprite so tall portraits do not cover the subtitle.
 *
 * Native ground truth (libroomofprey2.arm32):
 *   - CharInfoMenu_Render @0x2f438:
 *       0x2f43c bl GameMenu_drawBack        (@0x47fd4)
 *       0x2f440 bl CharInfoMenu_drawBg      (@0x2ee84 -> portrait SP_drawSprite @0x2ef94 at (120,206), flags 0x12)
 *       0x2f444 bl GameMenu_drawSubMenuTitle (@0x46e28 -> SPR_GM_T SP_drawSprite @0x46ea8 at (120,122), flags 0x11)
 *       0x2f448 bl GameMenu_drawCancel      (@0x4738c)
 *   - Other leaves (e.g. CharMenu_Render @0x2fd0c: 0x2fd14 drawBack -> 0x2fd18 drawSubMenuTitle -> drawBg;
 *     CharDscMenu_Render @0x2ebd8: 0x2ebdc drawBack -> 0x2ebe0 drawSubMenuTitle -> 0x2ebe4 drawBg)
 *     keep drawSubMenuTitle before drawBg.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inflateSync } from 'node:zlib';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { describeRoP2MenuDraw, paintRoP2Menu } from '../src/render/rop2/menu.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));

function decodePng(url) {
  const buf = fs.readFileSync(url);
  let pos = 8;
  let w = 0;
  let h = 0;
  let depth = 0;
  let color = 0;
  let plte = null;
  let trns = null;
  const idats = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      depth = data[8];
      color = data[9];
    } else if (type === 'PLTE') plte = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idats.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idats));
  const bpp = color === 6 ? 4 : (color === 2 ? 3 : 1);
  const stride = color === 3 && depth === 4 ? Math.ceil(w / 2) : w * bpp;
  const rows = [];
  let prev = new Uint8Array(stride);
  for (let y = 0; y < h; y += 1) {
    const f = raw[y * (stride + 1)];
    const cur = new Uint8Array(stride);
    for (let i = 0; i < stride; i += 1) {
      const x = raw[y * (stride + 1) + 1 + i];
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      if (f === 0) cur[i] = x;
      else if (f === 1) cur[i] = (x + a) & 255;
      else if (f === 2) cur[i] = (x + b) & 255;
      else if (f === 3) cur[i] = (x + ((a + b) >> 1)) & 255;
      else {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        cur[i] = (x + (pa <= pb && pa <= pc ? a : (pb <= pc ? b : c))) & 255;
      }
    }
    rows.push(cur);
    prev = cur;
  }
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    const row = rows[y];
    for (let x = 0; x < w; x += 1) {
      const o = (y * w + x) * 4;
      if (color === 6) {
        const s = x * 4;
        px[o] = row[s];
        px[o + 1] = row[s + 1];
        px[o + 2] = row[s + 2];
        px[o + 3] = row[s + 3];
      } else if (color === 2) {
        const s = x * 3;
        px[o] = row[s];
        px[o + 1] = row[s + 1];
        px[o + 2] = row[s + 2];
        px[o + 3] = 255;
      } else if (color === 3) {
        const idx = depth === 4 ? ((x & 1) ? (row[x >> 1] & 15) : (row[x >> 1] >> 4)) : row[x];
        px[o] = plte[idx * 3];
        px[o + 1] = plte[idx * 3 + 1];
        px[o + 2] = plte[idx * 3 + 2];
        px[o + 3] = trns && idx < trns.length ? trns[idx] : 255;
      }
    }
  }
  return { width: w, height: h, px };
}

function loadBank(name) {
  const rec = manifest.records.find((r) => r.name === name);
  assert.ok(rec, `missing manifest bank ${name}`);
  return rec.imageIds.map((id) => decodePng(new URL(`../public/assets2/images/${id}.png`, import.meta.url)));
}

function loadSprite(name) {
  const entry = spritesJson.sprites.find((x) => x.name === name);
  assert.ok(entry?.payloadHex, `missing sprite ${name}`);
  return parseSpriteRecord(Uint8Array.from(entry.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}

class PixelCanvasCtx {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.fb = new Uint8ClampedArray(w * h * 4);
    for (let i = 3; i < this.fb.length; i += 4) this.fb[i] = 255;
    this.globalAlpha = 1;
    this.fillStyle = '#000000';
    this._stack = [];
    this._ctm = [1, 0, 0, 1, 0, 0];
  }

  get canvas() {
    return { width: this.w, height: this.h };
  }

  save() {
    this._stack.push([this.globalAlpha, this.fillStyle, [...this._ctm]]);
  }

  restore() {
    const s = this._stack.pop();
    if (s) [this.globalAlpha, this.fillStyle, this._ctm] = s;
  }

  translate(x, y) {
    const [a, b, c, d, e, f] = this._ctm;
    this._ctm = [a, b, c, d, e + a * x + c * y, f + b * x + d * y];
  }

  scale(sx, sy) {
    const [a, b, c, d, e, f] = this._ctm;
    this._ctm = [a * sx, b * sx, c * sy, d * sy, e, f];
  }

  getTransform() {
    const [a, b, c, d, e, f] = this._ctm;
    return { a, b, c, d, e, f };
  }

  fillRect() {}

  getImageData(x, y, w, h) {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let yy = 0; yy < h; yy += 1) {
      for (let xx = 0; xx < w; xx += 1) {
        const sx = Math.floor(x) + xx;
        const sy = Math.floor(y) + yy;
        if (sx < 0 || sx >= this.w || sy < 0 || sy >= this.h) continue;
        const si = (sy * this.w + sx) * 4;
        const di = (yy * w + xx) * 4;
        data.set(this.fb.subarray(si, si + 4), di);
      }
    }
    return { width: w, height: h, data };
  }

  putImageData(img, x, y) {
    for (let yy = 0; yy < img.height; yy += 1) {
      for (let xx = 0; xx < img.width; xx += 1) {
        const dx = Math.floor(x) + xx;
        const dy = Math.floor(y) + yy;
        if (dx < 0 || dx >= this.w || dy < 0 || dy >= this.h) continue;
        const si = (yy * img.width + xx) * 4;
        const di = (dy * this.w + dx) * 4;
        this.fb.set(img.data.subarray(si, si + 4), di);
      }
    }
  }

  drawImage(img, dx = 0, dy = 0) {
    const [a, , , d, e, f] = this._ctm;
    for (let sy = 0; sy < img.height; sy += 1) {
      for (let sx = 0; sx < img.width; sx += 1) {
        const si = (sy * img.width + sx) * 4;
        const sa = (img.px[si + 3] / 255) * this.globalAlpha;
        if (sa <= 0) continue;
        const tx = Math.round((dx + sx) * a + e - (a < 0 ? 1 : 0));
        const ty = Math.round((dy + sy) * d + f - (d < 0 ? 1 : 0));
        if (tx < 0 || tx >= this.w || ty < 0 || ty >= this.h) continue;
        const di = (ty * this.w + tx) * 4;
        this.fb[di] = Math.round(img.px[si] * sa + this.fb[di] * (1 - sa));
        this.fb[di + 1] = Math.round(img.px[si + 1] * sa + this.fb[di + 1] * (1 - sa));
        this.fb[di + 2] = Math.round(img.px[si + 2] * sa + this.fb[di + 2] * (1 - sa));
        this.fb[di + 3] = 255;
      }
    }
  }
}

function rgbAt(fb, x, y) {
  const i = (y * 240 + x) * 4;
  return [fb[i], fb[i + 1], fb[i + 2]];
}

test('S12-01: CharInfoMenu_Render @0x2f438 draws profile portrait (@0x2ef94) before GameMenu_drawSubMenuTitle (@0x46e28)', () => {
  const roster = [5, 7, 8];
  const menu = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [], mapId: 6 }),
    getRoster: () => roster,
    getContent: () => content,
    getProfileSwitch: () => 1,
    isProfileEnabled: () => true,
  });

  menu.open();
  menu.key('right');
  menu.key('OK');
  // CharMenu_Render @0x2fd0c keeps drawSubMenuTitle @0x2fd18 before drawBg.
  const charListPlan = describeRoP2MenuDraw(menu.snapshot(), { inventory: [], mapId: 6 }, content, {
    inGame: true,
    rosterIds: roster,
  });
  const charSubIdx = charListPlan.draws.findIndex((d) => d.kind === 'sub-title');
  const charRowIdx = charListPlan.draws.findIndex((d) => d.kind === 'char-row');
  assert.ok(charSubIdx >= 0 && charRowIdx > charSubIdx, 'CharMenu_Render @0x2fd0c draws sub-title before char rows');

  const assets = {
    banks: {
      GMEM: loadBank('i/IMG_GMENU'),
      CMENU: loadBank('i/IMG_CMENU'),
    },
    sprites: {
      GM_T: loadSprite('s/SPR_GM_T'),
      CH_05: loadSprite('s/SPR_CH_05'),
      CH_07: loadSprite('s/SPR_CH_07'),
      CH_08: loadSprite('s/SPR_CH_08'),
    },
    spriteImages: {
      GM_T: loadBank('i/IMG_GM_T'),
      CH_05: loadBank('i/IMG_CH_05'),
      CH_07: loadBank('i/IMG_CH_07'),
      CH_08: loadBank('i/IMG_CH_08'),
    },
  };

  for (let idx = 0; idx < roster.length; idx += 1) {
    if (idx > 0) menu.key('down');
    menu.key('OK');
    const snap = { ...menu.snapshot(), anim: 15 };
    assert.equal(snap.sub, 'char-info');
    assert.equal(snap.charId, roster[idx]);

    const extra = {
      inGame: true,
      rosterIds: roster,
      profileEnabled: () => true,
      profileSwitch: () => 1,
      globalFrame: 0,
      back: { slowLineY: -361, lineFrm: 0, prevFrame: 0 },
    };
    const plan = describeRoP2MenuDraw(snap, { inventory: [], mapId: 6 }, content, extra);
    const portraitIdx = plan.draws.findIndex((d) => d.kind === 'ci-portrait');
    const subTitleIdx = plan.draws.findIndex((d) => d.kind === 'sub-title');
    const cancelIdx = plan.draws.findIndex((d) => d.kind === 'cancel-band');
    assert.ok(portraitIdx >= 0, `CH_0${roster[idx]} emits ci-portrait`);
    assert.ok(
      subTitleIdx > portraitIdx,
      `CH_0${roster[idx]}: sub-title (${subTitleIdx}) must follow ci-portrait (${portraitIdx}) per CharInfoMenu_Render @0x2f440->0x2f444`,
    );
    assert.ok(cancelIdx > subTitleIdx, `CH_0${roster[idx]}: cancel-band follows sub-title (@0x2f448)`);

    // Paint actual pixels at subtitle cell 15 and compare against a subtitle-only
    // canvas (no portrait) in the subtitle band: no subtitle pixel may be
    // overwritten by the portrait's dark top outline.
    const actualCtx = new PixelCanvasCtx(240, 400);
    paintRoP2Menu(actualCtx, plan, assets);

    const subOnlyCtx = new PixelCanvasCtx(240, 400);
    const subOnlyOps = {
      ...plan,
      draws: plan.draws.filter((d) => d.kind !== 'ci-portrait'),
    };
    paintRoP2Menu(subOnlyCtx, subOnlyOps, assets);

    // Paint ONLY the subtitle onto black vs white backdrops to identify opaque
    // subtitle pixels (paintWidePartOp writes dst alpha=255 across the part box
    // even for transparent source pixels, so black-vs-white equality isolates
    // opaque subtitle pixels).
    const maskBlack = new PixelCanvasCtx(240, 400);
    const maskWhite = new PixelCanvasCtx(240, 400);
    maskWhite.fb.fill(255);
    const subDrawsOnly = { ...plan, draws: plan.draws.filter((d) => d.kind === 'sub-title') };
    paintRoP2Menu(maskBlack, subDrawsOnly, assets);
    paintRoP2Menu(maskWhite, subDrawsOnly, assets);

    let subtitleOverwritten = 0;
    for (let y = 100; y < 145; y += 1) {
      for (let x = 0; x < 240; x += 1) {
        const [br, bg, bb] = rgbAt(maskBlack.fb, x, y);
        const [wr, wg, wb] = rgbAt(maskWhite.fb, x, y);
        if (br !== wr || bg !== wg || bb !== wb) continue;
        const [ar, ag, ab] = rgbAt(actualCtx.fb, x, y);
        const [sr, sg, sb] = rgbAt(subOnlyCtx.fb, x, y);
        if (ar !== sr || ag !== sg || ab !== sb) subtitleOverwritten += 1;
      }
    }
    assert.equal(subtitleOverwritten, 0, `CH_0${roster[idx]}: portrait must not overwrite any opaque subtitle pixel`);

    if (roster[idx] === 7) {
      assert.notDeepEqual(rgbAt(actualCtx.fb, 150, 119), [8, 8, 8], 'CH_07 (150,119) keeps subtitle pixel, not portrait outline');
    }
    if (roster[idx] === 8) {
      assert.notDeepEqual(rgbAt(actualCtx.fb, 148, 112), [8, 8, 8], 'CH_08 (148,112) keeps subtitle pixel, not portrait outline');
    }

    menu.key('CLR');
    assert.equal(menu.snapshot().sub, null);
  }
});
