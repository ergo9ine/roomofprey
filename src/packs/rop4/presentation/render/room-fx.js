// @ts-check
/** RoP4 EventMgr screen-effect rasters in the RGB565 domain: the mosaic (`GrpMgr::ProdLcdMosaic 0x9d688`, called
 *  by `EventMgr::PostRender 0x8a61c`) and the executor of the tone ops src/game/rop4/evtfx4.js plans
 *  (`GrpMgr::DrawFillRectAlphaRGB 0x9dc1c`, `GrpMgr::DrawFillRectBlendingAlphaRGB 0x9c970`).
 *
 *  `mosaic4` is a transcription replayed against the ORIGINAL ARM routine under Unicorn on a real 400x240
 *  surface by tests/rop4-parity-room-evtfx.test.js (tools/rop-audit/rop4-mosaic-cpu.py -> tests/fixtures/
 *  rop4-parity-room/mosaic-vectors.json), including the `UtilMgr::UM_Rand 0xd286c` call sequence.
 */
import { fillRectAlpha4, fillRectBlend4 } from './prim565.js';
import { hexColorAlpha4, change255Alpha4 } from './map-draw.js';

/** GrpMgr::ProdLcdMosaic(g, x, y, w, h, block): every `block` x `block` cell of the rect takes the colour of ONE
 *  pixel sampled at a random offset (rx, ry) inside the cell (`rx` in 0..w%block-1, or 0..block>>2 when the
 *  rect divides evenly; same for ry), the fills clipped to the rect (0x9d904 SetContext) when it does not.
 *  `rand(lo, hi)` = UtilMgr::UM_Rand (inclusive); sx is drawn before sy. */
/**
 * Positional args: (fb, x, y, w, h, block, rand) — rest form keeps the public positional call shape while satisfying max-params.
 * @param {any[]} args
* @returns {any}
 */
export function mosaic4(...args) {
  const [fb, x, y, w, h, block, rand] = args;
  const B = block | 0;
  if (B === 0) return;
  const remW = w % B;
  const remH = h % B;
  const rx = remW > 0 ? rand(0, remW - 1) : rand(0, B >> 2);
  const ry = remH > 0 ? rand(0, remH - 1) : rand(0, B >> 2);
  const cols = ((w / B) | 0) + (remW !== 0 ? 1 : 0);
  const rows = ((h / B) | 0) + (remH !== 0 ? 1 : 0);
  const clip = (remW | remH) !== 0
    ? { x0: Math.max(0, x), y0: Math.max(0, y), x1: Math.min(fb.w, x + w), y1: Math.min(fb.h, y + h) }
    : { x0: 0, y0: 0, x1: fb.w, y1: fb.h };
  for (let j = 0; j < rows; j += 1) {
    const sy = ry + y + j * B;
    const fy = y + j * B;
    for (let i = 0; i < cols; i += 1) {
      const sx = rx + x + i * B;
      const fx = x + i * B;
      const px = fb.px[sy * fb.w + sx];
      const xa = Math.max(fx, clip.x0); const xb = Math.min(fx + B, clip.x1);
      const ya = Math.max(fy, clip.y0); const yb = Math.min(fy + B, clip.y1);
      for (let yy = ya; yy < yb; yy += 1) {
        const o = yy * fb.w;
        for (let xx = xa; xx < xb; xx += 1) fb.px[o + xx] = px;
      }
    }
  }
}

/** Run the planned tone / mosaic ops of evtfx4.js (`evtPToneOps4` / `evtSToneOps4` / `evtMosaicOps4`) on `fb`. */
/**
* @param {any} fb
* @param {any} ops
* @param {any} rand
* @returns {any}
*/
export function runEvtFxOps4(fb, ops, rand) {
  for (const o of ops) {
    if (o.op === 'fillAlpha') {
      fillRectAlpha4(fb, o.x, o.y, o.w, o.h, hexColorAlpha4(change255Alpha4(o.alphaPct), o.color));
    } else if (o.op === 'fillBlend') {
      fillRectBlend4(fb, o.x, o.y, o.w, o.h, o.mode, hexColorAlpha4(0xff, o.color));
    } else if (o.op === 'fillBlendAlpha') {
      fillRectBlend4(fb, o.x, o.y, o.w, o.h, o.mode, hexColorAlpha4(change255Alpha4(o.alphaPct), o.color));
    } else if (o.op === 'mosaic') {
      mosaic4(fb, o.x, o.y, o.w, o.h, o.block, rand);
    }
  }
}
