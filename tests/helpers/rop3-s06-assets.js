/** Shared S06 (pack-3 HUD/chrome) test assets: the staged manifest banks,
 *  the staged `s/` sprite payloads and a small RGBA canvas double with the
 *  pixel access the pack-3 wide-part rasterizer needs. Everything is read
 *  from the committed `public/assets3/` bundle (never scratch/). */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

import { parseSpriteRecord3 } from '../../src/packs/rop3/presentation/render/sprite.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.join(HERE, '..', '..');
const A3 = path.join(ROOT, 'public', 'assets3');

export const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

export function decodePngRgba(raw) {
  if (raw.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('not a PNG');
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
      } else if (filter !== 0) throw new Error(`PNG filter ${filter}`);
      px[i] = recon;
    }
  }
  return { width: w, height: h, px };
}

let manifestCache = null;
export function manifest() {
  if (!manifestCache) manifestCache = readJson(path.join(A3, 'manifest.json'));
  return manifestCache;
}

/** Every staged child of a multi-image gbm record, in manifest (child) order. */
export function bankChildren(name) {
  const man = manifest();
  const rec = man.records.find((r) => r.name === name);
  if (!rec) throw new Error(`manifest has no ${name}`);
  return (rec.imageIds ?? []).map((id) => {
    const entry = man.images.find((e) => e.id === id);
    if (!entry) throw new Error(`manifest image ${id} of ${name} missing`);
    return decodePngRgba(fs.readFileSync(path.join(ROOT, 'public', publicPath(entry.src))));
  });
}
export const publicPath = (src) => String(src).replace(/^\/+/, '');

let spriteCache = null;
export function spriteRecord(name) {
  if (!spriteCache) spriteCache = readJson(path.join(A3, 'sprites.json')).sprites ?? [];
  const raw = spriteCache.find((item) => item.name === name && item.payloadHex);
  if (!raw) throw new Error(`staged sprite ${name} missing`);
  return parseSpriteRecord3(Uint8Array.from(raw.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), raw.name);
}

/** RGBA canvas double: fillRect/drawImage/save/restore + the get/putImageData
 *  pair paintWidePartOp's exact 565 rasterizer uses. */
export function makeCanvas(W, H) {
  const px = new Uint8ClampedArray(W * H * 4);
  const fills = [];
  const state = { alpha: 1, composite: 'source-over', a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const stack = [];
  const sink = {
    px, W, H, fills, drawOps: [],
    canvas: { width: W, height: H },
    get globalCompositeOperation() { return state.composite; },
    set globalCompositeOperation(v) { state.composite = String(v); },
    get globalAlpha() { return state.alpha; },
    set globalAlpha(v) { state.alpha = v; },
    fillStyle: '#000000',
    save() { stack.push({ ...state, fillStyle: sink.fillStyle }); },
    restore() { const s = stack.pop(); if (s) Object.assign(state, s); },
    translate(tx, ty) { state.e += tx * state.a + ty * state.c; state.f += tx * state.b + ty * state.d; },
    scale(sx, sy) { state.a *= sx; state.b *= sy; state.c *= sx; state.d *= sy; },
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, alpha: state.alpha });
      const col = String(sink.fillStyle);
      const r = parseInt(col.slice(1, 3), 16);
      const g = parseInt(col.slice(3, 5), 16);
      const b = parseInt(col.slice(5, 7), 16);
      for (let row = 0; row < h; row += 1) {
        const yy = Math.round(y + row);
        if (yy < 0 || yy >= H) continue;
        for (let colx = 0; colx < w; colx += 1) {
          const xx = Math.round(x + colx);
          if (xx < 0 || xx >= W) continue;
          const d = (yy * W + xx) * 4;
          const sa = Math.round(255 * state.alpha);
          const inv = 255 - sa;
          px[d] = Math.round((r * sa + px[d] * inv) / 255);
          px[d + 1] = Math.round((g * sa + px[d + 1] * inv) / 255);
          px[d + 2] = Math.round((b * sa + px[d + 2] * inv) / 255);
          px[d + 3] = Math.max(px[d + 3], sa);
        }
      }
    },
    drawImage(img, ...a) {
      sink.drawOps.push({ op: 'drawImage', composite: state.composite, alpha: state.alpha, args: a });
      let sx = 0; let sy = 0; let sw = img.width; let sh = img.height; let dx; let dy; let dw; let dh;
      if (a.length === 2) [dx, dy] = a;
      else if (a.length === 4) { [dx, dy, dw, dh] = a; }
      else if (a.length === 8) [sx, sy, sw, sh, dx, dy, dw, dh] = a;
      else throw new Error(`canvas sink: unsupported drawImage(${a.length})`);
      dw = dw ?? sw; dh = dh ?? sh;
      for (let row = 0; row < dh; row += 1) {
        for (let col = 0; col < dw; col += 1) {
          const ux = dx + col + 0.5;
          const uy = dy + row + 0.5;
          const xx = Math.floor(state.a * ux + state.c * uy + state.e);
          const yy = Math.floor(state.b * ux + state.d * uy + state.f);
          if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue;
          const srcY = sy + Math.min(sh - 1, Math.floor((row * sh) / dh));
          const srcX = sx + Math.min(sw - 1, Math.floor((col * sw) / dw));
          if (srcX < 0 || srcY < 0 || srcX >= img.width || srcY >= img.height) continue;
          const s = (srcY * img.width + srcX) * 4;
          const sa = img.px[s + 3];
          if (sa === 0) continue;
          const d = (yy * W + xx) * 4;
          const aa = Math.round(sa * state.alpha);
          px[d] = img.px[s];
          px[d + 1] = img.px[s + 1];
          px[d + 2] = img.px[s + 2];
          px[d + 3] = Math.max(px[d + 3], aa);
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row += 1) {
        for (let col = 0; col < w; col += 1) {
          const sx = x + col; const sy = y + row;
          if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
          const s = (sy * W + sx) * 4; const d = (row * w + col) * 4;
          data[d] = px[s]; data[d + 1] = px[s + 1]; data[d + 2] = px[s + 2]; data[d + 3] = px[s + 3];
        }
      }
      return { width: w, height: h, data };
    },
    putImageData(img, x, y) {
      const w = img.width; const h = img.height;
      for (let row = 0; row < h; row += 1) {
        for (let col = 0; col < w; col += 1) {
          const dx = x + col; const dy = y + row;
          if (dx < 0 || dy < 0 || dx >= W || dy >= H) continue;
          const s = (row * w + col) * 4; const d = (dy * W + dx) * 4;
          px[d] = img.data[s]; px[d + 1] = img.data[s + 1]; px[d + 2] = img.data[s + 2]; px[d + 3] = img.data[s + 3];
        }
      }
    },
  };
  return sink;
}

export function boxBytes(canvas, x, y, w, h) {
  const out = [];
  for (let row = 0; row < h; row += 1) {
    for (let col = 0; col < w; col += 1) {
      const d = ((y + row) * canvas.W + (x + col)) * 4;
      out.push([canvas.px[d], canvas.px[d + 1], canvas.px[d + 2], canvas.px[d + 3]]);
    }
  }
  return out;
}
