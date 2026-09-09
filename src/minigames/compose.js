/**
 * Pure image helpers for minigame views (browser-safe, node-testable).
 * No DOM here: callers rasterize PNGs to {w,h,data} RGBA buffers.
 */

/**
 * Cached-background plan for one minigame id (native MiniGame_Initialize
 * 0x55864..0x56130 shared tail, 0x55bf8..0x55cc0):
 * - ID0: 12 gradient bands + 120x146 center crop of raw mt/_IMG_M_19 +
 *   black alpha-150 dim over the crop + outer GameFrame UI + 1px
 *   RGB(70,70,70) border (existing wall.js cache plus the outer call).
 * - IDs 1..6: black fill + centered raw mt/_IMG_M_<originMap> +
 *   DM_FillRectAlphaRGB black alpha 150 over the whole 240x400 screen
 *   (0x56024..0x56130) + outer UI + the same RGB(70,70,70) border.
 * Pure over the id; the caller resolves ORIGIN_MAPS art + outer HUD.
 */
export function miniBackgroundPlan(id) {
  if (!Number.isInteger(id) || id < 0 || id > 6) {
    throw new RangeError(`compose: minigame id must be 0..6, got ${id}`);
  }
  if (id === 0) return { kind: 'bands', originRecord: 'mt/_IMG_M_19' };
  const originMapById = { 1: 19, 2: 20, 3: 22, 4: 22, 5: 25, 6: 25 };
  const originMap = originMapById[id];
  const pad2 = String(originMap).padStart(2, '0');
  return { kind: 'dimmedMap', originRecord: `mt/_IMG_M_${pad2}`, originMap };
}

/** Native RGB565 magenta key 0xF81F. */
export function isMagentaKey(r, g, b) {
  return (((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)) === 0xf81f;
}

/**
 * Apply the native PNG rule in place: magenta-keyed pixels become
 * transparent, everything else opaque. Returns the keyed pixel count.
 * Harmless no-op on art whose transparency already lives in alpha.
 */
export function applyMagentaKey(rgba) {
  if (!(rgba instanceof Uint8ClampedArray) || rgba.length % 4 !== 0) {
    throw new TypeError('compose: RGBA bytes required');
  }
  let keyed = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (isMagentaKey(rgba[i], rgba[i + 1], rgba[i + 2])) {
      if (rgba[i + 3] !== 0) keyed += 1;
      rgba[i + 3] = 0;
    }
  }
  return keyed;
}

/**
 * Source-over composite of ordered layers onto a base. Returns a fresh
 * w*h*4 buffer in base geometry; layers carry their own {x,y} offsets
 * and are clipped. Alpha blends with premultiplied-correct math.
 */
export function compositeSlate(base, layers) {
  if (!base || !Number.isInteger(base.w) || !Number.isInteger(base.h)
    || !(base.data instanceof Uint8ClampedArray)
    || base.data.length !== base.w * base.h * 4) {
    throw new TypeError('compose: base {w,h,data} required');
  }
  if (!Array.isArray(layers)) throw new TypeError('compose: layers array required');
  const out = new Uint8ClampedArray(base.data);
  for (const layer of layers) {
    if (!Number.isInteger(layer.w) || !Number.isInteger(layer.h)
      || !(layer.data instanceof Uint8ClampedArray)
      || layer.data.length !== layer.w * layer.h * 4
      || !Number.isInteger(layer.x) || !Number.isInteger(layer.y)) {
      throw new TypeError('compose: layer {w,h,data,x,y} required');
    }
    for (let ly = 0; ly < layer.h; ly += 1) {
      const by = layer.y + ly;
      if (by < 0 || by >= base.h) continue;
      for (let lx = 0; lx < layer.w; lx += 1) {
        const bx = layer.x + lx;
        if (bx < 0 || bx >= base.w) continue;
        const si = (ly * layer.w + lx) * 4;
        const a = layer.data[si + 3] / 255;
        if (a <= 0) continue;
        const di = (by * base.w + bx) * 4;
        if (a >= 1) {
          out[di] = layer.data[si];
          out[di + 1] = layer.data[si + 1];
          out[di + 2] = layer.data[si + 2];
          out[di + 3] = 255;
        } else {
          out[di] = Math.round(layer.data[si] * a + out[di] * (1 - a));
          out[di + 1] = Math.round(layer.data[si + 1] * a + out[di + 1] * (1 - a));
          out[di + 2] = Math.round(layer.data[si + 2] * a + out[di + 2] * (1 - a));
          out[di + 3] = Math.round(255 * (a + (out[di + 3] / 255) * (1 - a)));
        }
      }
    }
  }
  return out;
}
