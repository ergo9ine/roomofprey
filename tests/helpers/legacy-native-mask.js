// Archived legacy native-mask helper copied from src/render/native-mask.js in M3.
/** Original RoP1 DM_MaskShape (0x346d4), shape 0, RGB565 framebuffer.
 * Integer pixel samples and four black alpha bands, NOT a Canvas arc or
 * radial gradient. putImageData ignores Canvas clips, so callers pass the
 * exact map clip; pixels outside it must remain untouched.
 *
 * The sixth argument is either the legacy `closedDisc` boolean or an options
 * bag `{ closedDisc, policy }`. `closedDisc` is the Approved ROP1-B285 pack-1
 * divergence. It is applied only while the effective PatchPolicy enables that
 * ID; otherwise the native half-open [cx-r,cx+r) square is sampled. `policy`
 * may be supplied by the renderer's per-frame policy; direct callers fall
 * back to the active policy.
 */
import { getActivePatchPolicy } from '../../src/platform/contracts/patch-policy.js';

function resolveMaskOptions(options) {
  if (options === true) return { closedDisc: true, policy: null };
  if (!options || typeof options !== 'object') return { closedDisc: false, policy: null };
  return { closedDisc: options.closedDisc === true, policy: options.policy ?? null };
}

function resolveMaskGate(closedDisc, policy) {
  const effectivePolicy = policy ?? getActivePatchPolicy();
  return {
    apply: closedDisc === true && effectivePolicy.isEnabled('ROP1-B285'),
    policy: effectivePolicy,
  };
}

function fireMaskGate(gate, centerX, centerY, radius) {
  if (!gate.apply) return;
  gate.policy.patchFired({
    id: 'ROP1-B285',
    site: 'nativeMask.paintNativeMask.closedDisc',
    detail: { x: centerX, y: centerY, radius },
  });
}

export function paintNativeMask(ctx, centerX, centerY, radius, clip, options = false) {
  const width = ctx.canvas.width, height = ctx.canvas.height;
  const x = Math.round(centerX), y = Math.round(centerY), r = Math.trunc(radius);
  const { closedDisc, policy } = resolveMaskOptions(options);
  const gate = resolveMaskGate(closedDisc, policy);
  if (r < 0 || r * r > width * width + height * height) return;
  const left = Math.max(0, clip.x), top = Math.max(0, clip.y);
  const right = Math.min(width, clip.x + clip.w), bottom = Math.min(height, clip.y + clip.h);
  if (left >= right || top >= bottom) return;
  const image = ctx.getImageData(left, top, right - left, bottom - top), data = image.data;
  const r2 = r * r, band2 = (r - 2) ** 2, band5 = (r - 5) ** 2;
  const band8 = (r - 8) ** 2, band12 = (r - 12) ** 2;
  let p = 0;
  for (let py = top; py < bottom; py++) {
    const dy2 = (py - y) ** 2;
    for (let px = left; px < right; px++, p += 4) {
      const distance2 = (px - x) ** 2 + dy2;
      // Approved ROP1-B285 (S04-01): DM_MaskShape 0x3473c keeps [cx-r,cx+r) x [cy-r,cy+r) (strips at 0x3476c/0x347ac, half-open loops 0x347dc/0x347ec) so (cx+r,cy) and (cx,cy+r) are black; pack 1 lights the closed disc d <= r*r over [cx-r,cx+r] x [cy-r,cy+r] so the disc is symmetric, other packs keep the native half-open square.
      const alpha = px < x - r || (gate.apply ? px > x + r : px >= x + r) || py < y - r || (gate.apply ? py > y + r : py >= y + r) || distance2 > r2 ? 255
        : distance2 > band2 ? 200 : distance2 > band5 ? 150
          : distance2 > band8 ? 100 : distance2 > band12 ? 50 : 0;
      if (alpha === 0) continue;
      const factor = 255 - alpha;
      // MC_grpGetRGBFromPixel -> DM_ProcMixRGB (>>8) -> RGB565 repack.
      data[p] = ((((data[p] >> 3) << 3) * factor) >> 11) << 3;
      data[p + 1] = ((((data[p + 1] >> 2) << 2) * factor) >> 10) << 2;
      data[p + 2] = ((((data[p + 2] >> 3) << 3) * factor) >> 11) << 3;
      data[p + 3] = 255;
    }
  }
  ctx.putImageData(image, left, top);
  fireMaskGate(gate, centerX, centerY, radius);
}
