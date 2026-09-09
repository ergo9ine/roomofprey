/** A software RGBA compositor that speaks the frozen RoP5 painter contract.
 *
 * The pack-5 painters (`render/rop5/{draw,sprite,scene,cutin,field,staff}.js`)
 * touch exactly: save/restore/translate/scale/rotate, globalAlpha, fillStyle,
 * fillRect, drawImage (3/5/9-arg), and the text calls. This recorder executes
 * the first eight against a real RGBA buffer (source-over, straight alpha —
 * the staged PNG shape per draw.js's module note), so tests SAMPLE destination
 * pixels and prove that the bytes which landed are the bytes on disk — not a
 * model restatement. Text calls record coordinates only (the dialogue pixel
 * proofs in `rop5-scene` already pin the glyph layout numerically).
 *
 * @module tests/fixtures/rop5-scene/raster
 */

function parseCss(color) {
  if (typeof color !== 'string') return [0, 0, 0];
  if (color.startsWith('#')) {
    const s = color.slice(1);
    if (s.length === 6) {
      return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
    }
    if (s.length === 3) {
      return [0, 1, 2].map((i) => parseInt(s[i] + s[i], 16));
    }
  }
  const m = /rgba?\(([^)]+)\)/.exec(color);
  if (m) return m[1].split(',').slice(0, 3).map((v) => Number(v.trim()));
  return [0, 0, 0];
}

/**
 * @param {number} W buffer width
 * @param {number} H buffer height
 * @returns {{ctx: object, sample(x,y): [r,g,b,a], countWhere(pred): number,
 *   buf: Uint8ClampedArray, texts: Array}}
 */
export function createRgbaRaster(W, H) {
  const buf = new Uint8ClampedArray(W * H * 4);
  const texts = [];
  const draws = [];
  let state = { alpha: 1, fill: '#000000', m: [1, 0, 0, 1, 0, 0] };
  const stack = [];

  const mul = (a, b) => [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
  const inv = (m) => {
    const det = m[0] * m[3] - m[1] * m[2];
    if (!det) return null;
    return [
      m[3] / det, -m[1] / det, -m[2] / det, m[0] / det,
      (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det,
    ];
  };

  function blendPx(cx, cy, r, g, b, a) {
    if (!(a > 0)) return;
    const p = (cy * W + cx) * 4;
    const da = buf[p + 3] / 255;
    const oa = a + da * (1 - a);
    buf[p] = Math.round((r * a + buf[p] * da * (1 - a)) / oa);
    buf[p + 1] = Math.round((g * a + buf[p + 1] * da * (1 - a)) / oa);
    buf[p + 2] = Math.round((b * a + buf[p + 2] * da * (1 - a)) / oa);
    buf[p + 3] = Math.round(oa * 255);
  }

  /** Iterate the device-space pixels of a local-space rect under the CTM. */
  function* devicePixels(x, y, w, h) {
    const m = state.m;
    const corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]
      .map(([lx, ly]) => [m[0] * lx + m[2] * ly + m[4], m[1] * lx + m[3] * ly + m[5]]);
    const x0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[0]))));
    const x1 = Math.min(W, Math.ceil(Math.max(...corners.map((c) => c[0]))));
    const y0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[1]))));
    const y1 = Math.min(H, Math.ceil(Math.max(...corners.map((c) => c[1]))));
    const im = inv(m);
    for (let cy = y0; cy < y1; cy += 1) {
      for (let cx = x0; cx < x1; cx += 1) {
        const px = cx + 0.5; const py = cy + 0.5;
        const lx = im[0] * px + im[2] * py + im[4];
        const ly = im[1] * px + im[3] * py + im[5];
        if (lx < x || lx >= x + w || ly < y || ly >= y + h) continue;
        yield [cx, cy, lx, ly];
      }
    }
  }

  const ctx = {
    get globalAlpha() { return state.alpha; },
    set globalAlpha(v) { state.alpha = v; },
    get fillStyle() { return state.fill; },
    set fillStyle(v) { state.fill = v; },
    get strokeStyle() { return state.fill; },
    set strokeStyle(v) { state.fill = v; },
    lineWidth: 1,
    font: '',
    textBaseline: 'alphabetic',
    save() { stack.push({ alpha: state.alpha, fill: state.fill, m: [...state.m] }); },
    restore() { const s = stack.pop(); if (s) state = s; },
    translate(x, y) { state.m = mul(state.m, [1, 0, 0, 1, x, y]); },
    scale(x, y) { state.m = mul(state.m, [x, 0, 0, y, 0, 0]); },
    rotate(a) {
      const c = Math.cos(a); const s = Math.sin(a);
      state.m = mul(state.m, [c, s, -s, c, 0, 0]);
    },
    beginPath() {}, closePath() {}, clip() {}, rect() {}, moveTo() {}, lineTo() {}, arc() {},
    fill() {}, stroke() {},
    fillRect(x, y, w, h) {
      const [r, g, b] = parseCss(state.fill);
      for (const [cx, cy] of devicePixels(x, y, w, h)) blendPx(cx, cy, r, g, b, state.alpha);
    },
    strokeRect() {},
    drawImage(img, ...a) {
      draws.push({ img, a });
      if (!img || !img.rgba || !img.w || !img.h) return;
      let sx = 0; let sy = 0; let sw = img.w; let sh = img.h;
      let dx; let dy; let dw; let dh;
      if (a.length === 2 || a.length === 0) { [dx, dy] = a; dw = img.w; dh = img.h; }
      else if (a.length === 4) { [dx, dy, dw, dh] = a; }
      else { [sx, sy, sw, sh, dx, dy, dw, dh] = a; }
      if (!(dw > 0) || !(dh > 0) || !(sw > 0) || !(sh > 0)) return;
      for (const [cx, cy, lx, ly] of devicePixels(dx, dy, dw, dh)) {
        const u = sx + ((lx - dx) / dw) * sw;
        const v = sy + ((ly - dy) / dh) * sh;
        const tx = Math.min(img.w - 1, Math.max(0, Math.floor(u)));
        const ty = Math.min(img.h - 1, Math.max(0, Math.floor(v)));
        const t = (ty * img.w + tx) * 4;
        blendPx(cx, cy, img.rgba[t], img.rgba[t + 1], img.rgba[t + 2],
          state.alpha * (img.rgba[t + 3] / 255));
      }
    },
    fillText(text, x, y) { texts.push({ op: 'fillText', text, x, y, fill: state.fill, alpha: state.alpha }); },
    strokeText(text, x, y) { texts.push({ op: 'strokeText', text, x, y, fill: state.fill, alpha: state.alpha }); },
    measureText(s) { return { width: String(s).length * 7 }; },
  };

  return {
    ctx,
    buf,
    sample(x, y) {
      const p = (y * W + x) * 4;
      return [buf[p], buf[p + 1], buf[p + 2], buf[p + 3]];
    },
    countWhere(pred) {
      let n = 0;
      for (let y = 0; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) {
          const p = (y * W + x) * 4;
          if (pred(buf[p], buf[p + 1], buf[p + 2], buf[p + 3], x, y)) n += 1;
        }
      }
      return n;
    },
    /** Pixels inside [x0,x1) x [y0,y1) matching pred(r,g,b,a,x,y). */
    countRegion(x0, y0, x1, y1, pred) {
      let n = 0;
      for (let y = Math.max(0, y0); y < Math.min(H, y1); y += 1) {
        for (let x = Math.max(0, x0); x < Math.min(W, x1); x += 1) {
          const p = (y * W + x) * 4;
          if (pred(buf[p], buf[p + 1], buf[p + 2], buf[p + 3], x, y)) n += 1;
        }
      }
      return n;
    },
    texts,
    stats() { return { drawImages: draws.slice() }; },
  };
}

/** Find the first fully-opaque, non-near-black texel of a decoded image. */
export function firstOpaqueTexel(image, { minChannel = 40 } = {}) {
  for (let y = 0; y < image.h; y += 1) {
    for (let x = 0; x < image.w; x += 1) {
      const t = (y * image.w + x) * 4;
      if (image.rgba[t + 3] === 255
        && (image.rgba[t] > minChannel || image.rgba[t + 1] > minChannel || image.rgba[t + 2] > minChannel)) {
        return { x, y, rgb: [image.rgba[t], image.rgba[t + 1], image.rgba[t + 2]] };
      }
    }
  }
  return null;
}
