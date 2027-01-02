// @ts-check
/** Precomputed 1,024-byte 5-bit screen-blend LUT (`DM_SetBlendingTable565` table 4):
 *  indexed by `(src5 << 5) | dst5`, value `(31 - trunc((31-s)*(31-d)/31)) << 3`.
 *  Applied to ALL 3 channels (R, G, B), preserving the native 5-bit green LSB drop. */
export const SCREEN5_LUT = new Uint8Array(1024);
for (let s = 0; s < 32; s += 1) {
  const base = s << 5;
  const ms = 31 - s;
  for (let d = 0; d < 32; d += 1) {
    SCREEN5_LUT[base | d] = (31 - Math.trunc((ms * (31 - d)) / 31)) << 3;
  }
}

/**
 * Blend one native RGB565 `/256` alpha rect into a pre-locked RGBA `ImageData` strip.
 * Positional args: (data, bufX, bufY, bufW, bufH, rect, alpha, color = [0,0,0]) — rest form keeps the public positional call shape while satisfying max-params.
 * @param {any[]} args
 */
export function blendNativeAlphaRectInBuffer(...args) {
  const [data, bufX, bufY, bufW, bufH, rect, alpha, color = [0, 0, 0]] = args;
  if (alpha === 0) return;
  const left = Math.max(bufX, Math.trunc(rect.x));
  const top = Math.max(bufY, Math.trunc(rect.y));
  const right = Math.min(bufX + bufW, Math.trunc(rect.x + rect.w));
  const bottom = Math.min(bufY + bufH, Math.trunc(rect.y + rect.h));
  if (left >= right || top >= bottom) return;
  const inverse = 255 - alpha;
  const red = color[0] * alpha;
  const green = color[1] * alpha;
  const blue = color[2] * alpha;
  for (let row = top; row < bottom; row += 1) {
    let p = ((row - bufY) * bufW + (left - bufX)) * 4;
    for (let col = left; col < right; col += 1) {
      data[p] = ((red + ((data[p] >> 3) << 3) * inverse) >> 11) << 3;
      data[p + 1] = ((green + ((data[p + 1] >> 2) << 2) * inverse) >> 10) << 2;
      data[p + 2] = ((blue + ((data[p + 2] >> 3) << 3) * inverse) >> 11) << 3;
      data[p + 3] = 255;
      p += 4;
    }
  }
}

/**
 * Blend one native mode-4 screen-blend clip into a pre-locked RGBA `ImageData` strip.
 * Positional args: (data, bufX, bufY, bufW, bufH, source, x, y, crop) — rest form keeps the public positional call shape while satisfying max-params.
 * @param {any[]} args
 */
export function blendNativeScreenImageClipInBuffer(...args) {
  const [data, bufX, bufY, bufW, bufH, source, x, y, crop] = args;
  const left = Math.max(bufX, x);
  const top = Math.max(bufY, y);
  const right = Math.min(bufX + bufW, x + crop.w);
  const bottom = Math.min(bufY + bufH, y + crop.h);
  if (left >= right || top >= bottom) return;
  const srcData = source.data;
  const srcW = source.w;
  for (let row = top; row < bottom; row += 1) {
    let p = ((row - bufY) * bufW + (left - bufX)) * 4;
    let s = ((row - y + crop.y) * srcW + (left - x + crop.x)) * 4;
    for (let col = left; col < right; col += 1) {
      if (srcData[s + 3] !== 0) {
        data[p] = SCREEN5_LUT[((srcData[s] >> 3) << 5) | (data[p] >> 3)];
        data[p + 1] = SCREEN5_LUT[((srcData[s + 1] >> 3) << 5) | (data[p + 1] >> 3)];
        data[p + 2] = SCREEN5_LUT[((srcData[s + 2] >> 3) << 5) | (data[p + 2] >> 3)];
        data[p + 3] = 255;
      }
      p += 4;
      s += 4;
    }
  }
}

/** Original RoP1 DM_FillRectAlphaRGB (0x32b20), RGB565 destination mode.
 * Native alpha is integer /256 with a (255 - alpha) destination weight,
 * not Canvas source-over. Pixels are unpacked/repacked at RGB565 precision.
 * Like putImageData, this operates in logical framebuffer coordinates and
 * ignores Canvas transforms/clips; the supplied rectangle is explicit.
 * @param {any} ctx
 * @param {{x:number,y:number,w:number,h:number}} rect
 * @param {number} alpha
 * @param {number[]} [color]
 */
export function paintNativeAlphaRect(ctx, rect, alpha, color = [0, 0, 0]) {
  if (alpha === 0) return; // Native zero-alpha fast return must not quantize.
  const left = Math.max(0, Math.trunc(rect.x)), top = Math.max(0, Math.trunc(rect.y));
  const right = Math.min(ctx.canvas.width, Math.trunc(rect.x + rect.w));
  const bottom = Math.min(ctx.canvas.height, Math.trunc(rect.y + rect.h));
  if (left >= right || top >= bottom) return;
  const image = ctx.getImageData(left, top, right - left, bottom - top), data = image.data;
  const inverse = 255 - alpha, red = color[0] * alpha, green = color[1] * alpha, blue = color[2] * alpha;
  for (let p = 0; p < data.length; p += 4) {
    data[p] = ((red + ((data[p] >> 3) << 3) * inverse) >> 11) << 3;
    data[p + 1] = ((green + ((data[p + 1] >> 2) << 2) * inverse) >> 10) << 2;
    data[p + 2] = ((blue + ((data[p + 2] >> 3) << 3) * inverse) >> 11) << 3;
    data[p + 3] = 255;
  }
  ctx.putImageData(image, left, top);
}

/** DM_DrawAlphaProc RGB565 path (0x33a64..0x33aac), not Canvas /255
 * source-over. Source art has already had native PNG color keys removed.
 * Work in the explicit logical rectangle; putImageData ignores Canvas clip.
 * @param {any} ctx
 * @param {any} source
 * @param {number} x
 * @param {number} y
 * @param {number} alpha
 */
export function paintNativeAlphaImage(ctx, source, x, y, alpha) {
  if (alpha === 0) return;
  const left = Math.max(0, x), top = Math.max(0, y);
  const right = Math.min(ctx.canvas.width, x + source.w), bottom = Math.min(ctx.canvas.height, y + source.h);
  if (left >= right || top >= bottom) return;
  const image = ctx.getImageData(left, top, right - left, bottom - top), out = image.data;
  const inverse = 255 - alpha, width = right - left;
  const srcData = source.data, srcW = source.w;
  for (let row = top; row < bottom; row += 1) {
    let p = (row - top) * width * 4;
    let s = ((row - y) * srcW + (left - x)) * 4;
    for (let col = left; col < right; col += 1) {
      if (srcData[s + 3] !== 0) {
        out[p] = ((((srcData[s] >> 3) << 3) * alpha + ((out[p] >> 3) << 3) * inverse) >> 11) << 3;
        out[p + 1] = ((((srcData[s + 1] >> 2) << 2) * alpha + ((out[p + 1] >> 2) << 2) * inverse) >> 10) << 2;
        out[p + 2] = ((((srcData[s + 2] >> 3) << 3) * alpha + ((out[p + 2] >> 3) << 3) * inverse) >> 11) << 3;
        out[p + 3] = 255;
      }
      p += 4;
      s += 4;
    }
  }
  ctx.putImageData(image, left, top);
}

/** Pack1 GM_DrawImageBlendingClip565, mode4/alpha255 (HUD center strip).
 * Unlike DM_DrawAlphaProc this is the screen-blend table, not /256 alpha.
 * DM_SetBlendingTable565 table4 = 31 - trunc((31-src)*(31-dst)/31).
 * All table channels are 5-bit; green is doubled when packed to RGB565
 * (0x454cc..0x45588), so its low bit is intentionally discarded.
 * Callers supply an explicit source crop; destination bounds are logical.
 * @param {any} ctx
 * @param {any} source
 * @param {number} x
 * @param {number} y
 * @param {any} crop
 */
export function paintNativeScreenImageClip(ctx, source, x, y, crop) {
  const left = Math.max(0, x), top = Math.max(0, y);
  const right = Math.min(ctx.canvas.width, x + crop.w), bottom = Math.min(ctx.canvas.height, y + crop.h);
  if (left >= right || top >= bottom) return;
  const width = right - left;
  const height = bottom - top;
  const image = ctx.getImageData(left, top, width, height);
  blendNativeScreenImageClipInBuffer(image.data, left, top, width, height, source, x, y, crop);
  ctx.putImageData(image, left, top);
}
