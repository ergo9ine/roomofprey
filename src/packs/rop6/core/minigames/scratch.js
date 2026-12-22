/** Pack-6 scratch raster (P6-C24): the native MiniGame_Scratch pixel rule,
 *  re-read on the THEATER ELF for this batch.
 *
 *  __ProcImageScratch @0x1f92d8 (per dab, per FG image): a box gate
 *  (CheckCollision_BoxToBox bl @0x1f93a0, beq-skip @0x1f93a6), then an
 *  integer loop over the 70x70 box at center-35 clipped to the image.
 *  Per pixel: d2 = dx*dx+dy*dy (mla @0x1f9572); d2 > 1224 skips
 *  (cmp #0x4c8 @0x1f957a, bgt @0x1f957e); d2 <= 624 writes alpha 255
 *  (cmp #0x270 @0x1f9580, mov #0xff @0x1f9584, ble @0x1f9588); the ring is
 *  trunc((35-sqrt(d2))*255/10) clamped to 255 (vsub/vmul/vdiv/vcvt.s32
 *  @0x1f95a8-95b8, clamp @0x1f95c2-c8; pools 25/255/10/100 @0x1f9624-30).
 *  The image alpha byte only ever RISES: cmp new,old / ble skip
 *  @0x1f954a-50 (per-pixel max), and the per-image cleared percent grows
 *  by sum(new-old)*100/255/(w*h) (@0x1f9552-960a).
 *
 *  __Update @0x1f97b0 input (state 0): a press only stores the previous
 *  point (@0x1f990a-36, dabs nothing); a move segments prev->cur with
 *  D = f32(f64 sqrt) (@0x1f9868-80): D > 17.5 (bhi @0x1f9890, pool
 *  @0x1f9aa4) subdivides into N = trunc(D/17.5) interpolated dabs at
 *  spacing D/(N+1) (@0x1f9996-9a40, dab point = trunc(pos+0.5), pool
 *  0.5 @0x1f9ab0) plus the endpoint dab (@0x1f9a42); a short move dabs
 *  its endpoint only (@0x1f9894). Every dab runs over ALL FG images.
 *  The win test averages the per-image percents and fires at >= 80.0
 *  (vdiv @0x1f98ea, vcmpe @0x1f98f2, bge @0x1f98fa, pool @0x1f9aac).
 *
 *  Callers supply scratch-area-local design px. Move interpolation first
 *  restores the absolute s16 touch frame; rounded centers become local only
 *  for stamping (__Update @0x1f99fc-22, __ProcImageScratch @0x1f92f8-10).
 *  Percentages telescope from the stored masks (sum(mask)*100/(255*w*h)
 *  per tile) instead of replaying the native f32 delta accumulation;
 *  the two agree up to f32 rounding.
 */

// The shipped SET_25 row 0 tiles (image set 32 img2/img3, 100x300 each;
// ROP6_SCRATCH_FG in inplay-art.js carries the same x positions).
export const ROP6_SCRATCH_TILES = Object.freeze([
  Object.freeze({ x: 0, y: 0, w: 100, h: 300 }),
  Object.freeze({ x: 448, y: 0, w: 100, h: 300 }),
]);
export const ROP6_SCRATCH_DISK2 = 1224; // cmp #0x4c8 @0x1f957a
export const ROP6_SCRATCH_ORIGIN = Object.freeze({ x: 362, y: 235 }); // form 10 reg2 post-layout m_pnlScratchArea getter vtable offsets 0x20 and 0x24 in both ARM variants
export const ROP6_SCRATCH_INNER2 = 624; // cmp #0x270 @0x1f9580
export const ROP6_SCRATCH_STEP = 17.5; // pool @0x1f9aa4
export const ROP6_SCRATCH_COMPLETE_AT = 80; // pool @0x1f9aac (80.0f)

const f32 = Math.fround;

/** The alpha one dab writes at integer offset (dx, dy) from its center. */
export function roP6ScratchDabAlpha(dx, dy) {
  const d2 = dx * dx + dy * dy;
  if (d2 > ROP6_SCRATCH_DISK2) return 0;
  if (d2 <= ROP6_SCRATCH_INNER2) return 255;
  // ring: (10 - (dist - 25)) * 255 / 10 in f32 steps, trunc, min(., 255)
  const dist = f32(Math.sqrt(d2));
  const v = Math.trunc(f32(f32(f32(10 - f32(dist - 25)) * 255) / 10));
  return v > 255 ? 255 : v;
}

/** Dab centers for one native move segment (integer endpoints, s16 shape):
 *  endpoint only when D <= 17.5, else N interpolated points + endpoint. */
export function roP6ScratchDabPoints(x0, y0, x1, y1, origin = ROP6_SCRATCH_ORIGIN) {
  // __Update rounds absolute s16 touch points; __ProcImageScratch then
  // translates them against the widget. Rounding local negatives shifts dabs.
  const s16 = (v) => (Math.trunc(v) << 16) >> 16;
  x0 = s16(x0 + origin.x); y0 = s16(y0 + origin.y);
  x1 = s16(x1 + origin.x); y1 = s16(y1 + origin.y);
  const local = (x, y) => ({ x: s16(x) - origin.x, y: s16(y) - origin.y });
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = f32(Math.sqrt(f32(f32(dx * dx) + f32(dy * dy)))); // @0x1f9858-80
  if (!(dist > ROP6_SCRATCH_STEP)) return [local(x1, y1)]; // bhi @0x1f9890
  const n = Math.trunc(f32(dist / ROP6_SCRATCH_STEP)); // vcvt.s32 @0x1f99a8
  if (n <= 0) return [local(x1, y1)]; // ble @0x1f99c4
  const stepLen = f32(dist / (n + 1)); // @0x1f99ec
  const sx = f32(stepLen * f32(dx / dist)); // @0x1f99e8/f4
  const sy = f32(stepLen * f32(dy / dist)); // @0x1f99f0/f8
  const pts = [];
  let px = f32(x0);
  let py = f32(y0);
  for (let i = 0; i < n; i += 1) {
    px = f32(px + sx); // vadd.f32 @0x1f99fc
    py = f32(py + sy); // vadd.f32 @0x1f9a02
    pts.push(local(f32(px + 0.5), f32(py + 0.5))); // vcvt.s32 + strh @0x1f9a06-22
  }
  pts.push(local(x1, y1)); // endpoint @0x1f9a42
  return pts;
}

/** One cleared-mask owner: a Uint8 alpha mask per FG tile, max-accumulated.
 *  `version` bumps only when a dab raises at least one pixel (paint cache). */
export function createRoP6ScratchRaster(tiles = ROP6_SCRATCH_TILES) {
  const ts = tiles.map((t) => ({
    x: t.x | 0, y: t.y | 0, w: t.w | 0, h: t.h | 0,
    mask: new Uint8Array((t.w | 0) * (t.h | 0)),
    sum: 0,
  }));
  const raster = {
    tiles: ts,
    version: 0,
    /** Stamp one dab at integer area-local (cx, cy) over every tile
     *  (per-image clip); returns the number of raised pixels. */
    dab(cx, cy) {
      let raised = 0;
      for (const t of ts) {
        const lx = cx - t.x;
        const ly = cy - t.y;
        // loop box center-35, 70 wide, clipped to the image (@0x1f93b6-c2);
        // the +35 rim is dead by the d2 gate, so -35..35 is identical.
        const x0 = Math.max(0, lx - 35);
        const x1 = Math.min(t.w - 1, lx + 35);
        const y0 = Math.max(0, ly - 35);
        const y1 = Math.min(t.h - 1, ly + 35);
        for (let y = y0; y <= y1; y += 1) {
          const dy = y - ly;
          const row = y * t.w;
          for (let x = x0; x <= x1; x += 1) {
            const a = roP6ScratchDabAlpha(x - lx, dy);
            const i = row + x;
            if (a > t.mask[i]) { // cmp/ble @0x1f954a-50: max only
              t.sum += a - t.mask[i];
              t.mask[i] = a;
              raised += 1;
            }
          }
        }
      }
      if (raised > 0) raster.version += 1;
      return raised;
    },
    /** Mask alpha at tile-local (x, y) of tile i (0 outside). */
    alphaAt(i, x, y) {
      const t = ts[i];
      if (!t || x < 0 || y < 0 || x >= t.w || y >= t.h) return 0;
      return t.mask[y * t.w + x];
    },
    /** Per-image cleared percents [img+0xc]: sum(mask)*100/(255*w*h). */
    percentages() {
      return ts.map((t) => (t.sum * 100) / (255 * t.w * t.h));
    },
    /** The win-test average @0x1f98ea. */
    average() {
      if (!ts.length) return 0;
      return raster.percentages().reduce((a, b) => a + b, 0) / ts.length;
    },
    /** avg >= 80.0 -> ChangeState(1) @0x1f9a6c. */
    complete() {
      return raster.average() >= ROP6_SCRATCH_COMPLETE_AT;
    },
  };
  return raster;
}
