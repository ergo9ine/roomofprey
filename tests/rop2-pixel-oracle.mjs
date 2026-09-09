/** Shared pixel oracle for the RoP2 paint suites (effects-paint, room-paint).
 *
 * Independent PNG decoder (color type 6 RGBA8 + all five unfilter rows) over
 * node:zlib — staged-PNG bytes come from here, never from a painter under
 * test — plus the minimal software raster (a mock 2d context implementing
 * exactly the ops the painters use) and pixel-diff helpers. Extracted
 * verbatim from tests/rop2-effects-paint.test.js (room-paint sweep) so both
 * suites share one oracle.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';

export const LCD_W = 240;
export const LCD_H = 400;

export function decodePngRgba(path) {
  const raw = fs.readFileSync(path);
  assertEq(raw.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const w = raw.readUInt32BE(16);
  const h = raw.readUInt32BE(20);
  assertEq(raw[24], 8);
  assertEq(raw[25], 6);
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
      } else assertEq(filter, 0);
      px[i] = recon;
    }
  }
  return { width: w, height: h, px };
}

function assertEq(a, b) {
  if (a !== b) throw new Error(`pixel oracle: expected ${b}, got ${a}`);
}

export function decodeStaged(src) {
  return decodePngRgba(`public${src}`);
}

export function countAlpha(px, pred) {
  let n = 0;
  for (let i = 3; i < px.length; i += 4) if (pred(px[i])) n += 1;
  return n;
}

export function makeSoftwareCanvas(w, h) {
  const px = new Uint8ClampedArray(w * h * 4);
  const parseCss = (css) => {
    const m = /^rgb\((\d+),(\d+),(\d+)\)$/.exec(css) || /^#([0-9a-f]{6})$/.exec(css);
    if (!m) throw new Error(`mock ctx: unsupported fillStyle ${css}`);
    if (m[1] !== undefined && css[0] === 'r') return [Number(m[1]), Number(m[2]), Number(m[3])];
    const v = parseInt(m[1], 16);
    return [(v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff];
  };
  const blend = (i, r, g, b, a) => {
    const inv = 255 - a;
    px[i] = Math.round((r * a + px[i] * inv) / 255);
    px[i + 1] = Math.round((g * a + px[i + 1] * inv) / 255);
    px[i + 2] = Math.round((b * a + px[i + 2] * inv) / 255);
    px[i + 3] = Math.round((a * 255 + px[i + 3] * inv) / 255);
  };
  const canvas = { width: w, height: h, px };
  const stack = [];
  const ctx = {
    canvas,
    fillStyle: '#000',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    tx: 0,
    ty: 0,
    tsx: 1,
    tsy: 1,
    save() {
      stack.push({
        fillStyle: this.fillStyle,
        globalAlpha: this.globalAlpha,
        tx: this.tx,
        ty: this.ty,
        tsx: this.tsx,
        tsy: this.tsy,
      });
    },
    restore() {
      const s = stack.pop();
      if (s) {
        this.fillStyle = s.fillStyle;
        this.globalAlpha = s.globalAlpha;
        this.tx = s.tx;
        this.ty = s.ty;
        this.tsx = s.tsx;
        this.tsy = s.tsy;
      }
    },
    translate(dx, dy) {
      this.tx += dx * this.tsx;
      this.ty += dy * this.tsy;
    },
    scale(sx, sy) {
      this.tsx *= sx;
      this.tsy *= sy;
    },
    fillRect(x, y, rw, rh) {
      const [r, g, b] = parseCss(this.fillStyle);
      const a = Math.round(this.globalAlpha * 255);
      if (a === 0) return;
      const x0 = Math.max(0, Math.trunc(x));
      const y0 = Math.max(0, Math.trunc(y));
      const x1 = Math.min(w, Math.trunc(x + rw));
      const y1 = Math.min(h, Math.trunc(y + rh));
      for (let yy = y0; yy < y1; yy += 1) {
        for (let xx = x0; xx < x1; xx += 1) blend((yy * w + xx) * 4, r, g, b, a);
      }
    },
    drawImage(...args) {
      let img;
      let sx; let sy; let sw; let sh; let dx; let dy; let dw; let dh;
      if (args.length === 3) {
        [img, dx, dy] = args;
        sx = 0; sy = 0; sw = img.width; sh = img.height; dw = img.width; dh = img.height;
      } else if (args.length === 9) {
        [img, sx, sy, sw, sh, dx, dy, dw, dh] = args;
      } else throw new Error('mock ctx: drawImage arity');
      const a = Math.round(this.globalAlpha * 255);
      for (let yy = 0; yy < dh; yy += 1) {
        for (let xx = 0; xx < dw; xx += 1) {
          // User-space dst pixel centre through the translate/scale transform.
          const tx = Math.floor(this.tx + this.tsx * (dx + xx + 0.5));
          const ty = Math.floor(this.ty + this.tsy * (dy + yy + 0.5));
          if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
          const qx = Math.trunc(sx + (xx * sw) / dw);
          const qy = Math.trunc(sy + (yy * sh) / dh);
          if (qx < 0 || qy < 0 || qx >= img.width || qy >= img.height) continue;
          const q = (qy * img.width + qx) * 4;
          const sa = Math.round((img.px[q + 3] * a) / 255);
          if (sa === 0) continue;
          blend((ty * w + tx) * 4, img.px[q], img.px[q + 1], img.px[q + 2], sa);
        }
      }
    },
    getImageData(x, y, gw, gh) {
      const out = new Uint8ClampedArray(gw * gh * 4);
      for (let yy = 0; yy < gh; yy += 1) {
        for (let xx = 0; xx < gw; xx += 1) {
          const sx = Math.trunc(x) + xx;
          const sy = Math.trunc(y) + yy;
          if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
          const s = (sy * w + sx) * 4;
          const d = (yy * gw + xx) * 4;
          out[d] = px[s];
          out[d + 1] = px[s + 1];
          out[d + 2] = px[s + 2];
          out[d + 3] = px[s + 3];
        }
      }
      return { width: gw, height: gh, data: out };
    },
    putImageData(img, dx, dy) {
      for (let yy = 0; yy < img.height; yy += 1) {
        for (let xx = 0; xx < img.width; xx += 1) {
          const tx = Math.trunc(dx) + xx;
          const ty = Math.trunc(dy) + yy;
          if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
          const s = (yy * img.width + xx) * 4;
          const d = (ty * w + tx) * 4;
          px[d] = img.data[s];
          px[d + 1] = img.data[s + 1];
          px[d + 2] = img.data[s + 2];
          px[d + 3] = img.data[s + 3];
        }
      }
    },
  };
  canvas.ctx = ctx;
  return canvas;
}

export function pixelAt(px, w, x, y) {
  const i = (y * w + x) * 4;
  return [px[i], px[i + 1], px[i + 2], px[i + 3]];
}

/** Tight bbox [x, y, w, h] of pixels differing between two buffers, or null. */
export function changedBox(before, after, w, h) {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      if (after[i] !== before[i] || after[i + 1] !== before[i + 1]
        || after[i + 2] !== before[i + 2] || after[i + 3] !== before[i + 3]) {
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

export function fillUniform(ctx, w, h, css) {
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, w, h);
}
