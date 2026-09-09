/** Original RoP1 DM_FillRectAlphaRGB (0x32b20), RGB565 destination mode.
 * Native alpha is integer /256 with a (255 - alpha) destination weight,
 * not Canvas source-over. Pixels are unpacked/repacked at RGB565 precision.
 * Like putImageData, this operates in logical framebuffer coordinates and
 * ignores Canvas transforms/clips; the supplied rectangle is explicit.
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
 */
export function paintNativeAlphaImage(ctx, source, x, y, alpha) {
  if (alpha === 0) return;
  const left = Math.max(0, x), top = Math.max(0, y);
  const right = Math.min(ctx.canvas.width, x + source.w), bottom = Math.min(ctx.canvas.height, y + source.h);
  if (left >= right || top >= bottom) return;
  const image = ctx.getImageData(left, top, right - left, bottom - top), out = image.data;
  const inverse = 255 - alpha, width = right - left;
  for (let row = top; row < bottom; row += 1) {
    for (let col = left; col < right; col += 1) {
      const p = ((row - top) * width + col - left) * 4;
      const s = ((row - y) * source.w + col - x) * 4;
      if (source.data[s + 3] === 0) continue;
      out[p] = ((((source.data[s] >> 3) << 3) * alpha + ((out[p] >> 3) << 3) * inverse) >> 11) << 3;
      out[p + 1] = ((((source.data[s + 1] >> 2) << 2) * alpha + ((out[p + 1] >> 2) << 2) * inverse) >> 10) << 2;
      out[p + 2] = ((((source.data[s + 2] >> 3) << 3) * alpha + ((out[p + 2] >> 3) << 3) * inverse) >> 11) << 3;
      out[p + 3] = 255;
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
 */
export function paintNativeScreenImageClip(ctx, source, x, y, crop) {
  const left = Math.max(0, x), top = Math.max(0, y);
  const right = Math.min(ctx.canvas.width, x + crop.w), bottom = Math.min(ctx.canvas.height, y + crop.h);
  if (left >= right || top >= bottom) return;
  const image = ctx.getImageData(left, top, right - left, bottom - top), out = image.data;
  const width = right - left;
  for (let row = top; row < bottom; row += 1) for (let col = left; col < right; col += 1) {
    const p = ((row - top) * width + col - left) * 4;
    const s = ((row - y + crop.y) * source.w + col - x + crop.x) * 4;
    if (source.data[s + 3] === 0) continue;
    for (let channel = 0; channel < 3; channel += 1) {
      out[p + channel] = (31 - Math.trunc((31 - (source.data[s + channel] >> 3)) * (31 - (out[p + channel] >> 3)) / 31)) << 3;
    }
    out[p + 3] = 255;
  }
  ctx.putImageData(image, left, top);
}
