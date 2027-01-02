// @ts-check
/**
 * Pack-4 (검은방 4) graphics call layer the UI frames draw through: the
 * `GrpMgr` image wrappers on top of the `SDKGraphics::drawRegion` leaf.
 *
 * Every wrapper below is a port of one shipped routine, replayed against the
 * routine under Unicorn (tools/rop-audit/rop4-ui-effects-cpu.py ->
 * tests/fixtures/rop4-parity-ui/effect-vectors.json, 1400 calls):
 *  - GrpMgr::DrawImage 0x9e7a8 -> SDKGraphics::drawImage 0x6cb20: the whole
 *    image, `drawRegion(img, 0, 0, w, h, 0, x, y, anchor)` (w / h =
 *    SDKImage::getWidth/getHeight 0x6ee20/0x6ee28);
 *  - GrpMgr::DrawImageMirror 0x9e73c -> drawImage 0x6cab4: the same with the
 *    transform byte passed through;
 *  - GrpMgr::DrawImageClip 0x9adb4: `drawRegion(img, sx, sy, w, h, 0, x, y,
 *    anchor)` with the current alpha / blend bytes untouched;
 *  - GrpMgr::DrawEffect 0x9e6d4 = DrawEffectClip 0x9e63c over the whole image
 *    (w = [img], h = [img+4], sx = sy = 0); DrawEffectClip picks
 *    DrawImageRotateClip 0x9e49c when (p1, p2) == (100, 100) else
 *    DrawImageRotateExClip 0x9e2f0. Both: CalcAnchorR 0x9b2ac turns the caller's
 *    anchor into a centre point (bits 1 LEFT, 4 RIGHT, 8 TOP, 0x20 BOTTOM; the
 *    centre bits 2 / 0x10 move nothing; angle 90 / 180 / 270 swap or mirror the
 *    arms), the transform byte is the code (angle 180 / 270: the code looked up in
 *    the {0, 2, 1, 3} table and read back from the far end = 3 - code), the leaf is
 *    drawRegion (angle 0 and every non-quarter angle), drawRegionRoatate (90 / 270;
 *    not rendered here: the shipped UI uses it for QTE def 2180 only) and, for the
 *    scaled Ex variant, the 11-argument stretch leaf `drawRegion 0x64150` with
 *    (p1, p2) = (percent X, percent Y); the call always draws at the centre anchor
 *    0x12 and sets [g+0x19] = alpha, [g+0x1a] = mode around the leaf, restoring
 *    0xff / 0 afterwards.
 *
 * Pure: records normalized leaf calls ({ op: 'region' | 'region2' | 'rot' |
 * 'rot2', rec, child, sx, sy, w, h, t, x, y, [pctW, pctH,] anchor, alpha, mode })
 * and forwards each to an optional `sink` (the 565 renderer).
 */

const ANCHOR_CENTRE = 0x12;

/** GrpMgr::CalcAnchorR 0x9b2ac: [x, y] of the centre the effect leaf draws at. */
/**
* @param {any} x
* @param {any} y
* @param {any} w
* @param {any} h
* @param {any} anchor
* @param {any} angle
* @returns {any}
*/
export function calcAnchorR(x, y, w, h, anchor, angle) {
  const hw = w >> 1;
  const hh = h >> 1;
  if (angle === 180) { // @0x9b380
    if (anchor & 1) x -= hw; else if (anchor & 4) x += hw;
    if (anchor & 8) y -= hh; else if (anchor & 0x20) y += hh;
  } else if (angle === 270) { // @0x9b348
    if (anchor & 1) y -= hw; else if (anchor & 4) y += hw;
    if (anchor & 8) x += hh; else if (anchor & 0x20) x -= hh;
  } else if (angle === 90) { // @0x9b310
    if (anchor & 1) y += hw; else if (anchor & 4) y -= hw;
    if (anchor & 8) x -= hh; else if (anchor & 0x20) x += hh;
  } else { // @0x9b2d8
    if (anchor & 1) x += hw; else if (anchor & 4) x -= hw;
    if (anchor & 8) y += hh; else if (anchor & 0x20) y -= hh;
  }
  return [x | 0, y | 0];
}

/** The {0, 2, 1, 3} byte table of DrawImageRotateClip 0x9e49c / Ex 0x9e2f0; index of `code`, 4 when absent. */
const ROTATE_TABLE = [0, 2, 1, 3];

/** The transform byte the effect leaf gets (0x9e554-0x9e590): code, or table[3 - index(code)] for angle 180 / 270. */
/**
* @param {any} code
* @param {any} angle
* @returns {any}
*/
export function effectTransform(code, angle) {
  if (angle !== 180 && angle !== 270) return code & 0xff;
  const idx = ROTATE_TABLE.indexOf(code & 0xff);
  if (idx < 0) throw new RangeError(`rop4 uigfx: DrawEffect code ${code} outside the rotate table (the native reads stack garbage)`);
  return ROTATE_TABLE[3 - idx];
}

export class Gfx {
             /**
             * @param {{ sink?: object|null, width?: number, height?: number }} [opts]
             * `sink` receives every normalized op after it is recorded.
             */
  /**
  * @param {any} opts
  */
  constructor({ sink = null, width = 400, height = 240 } = {}) {
    this.width = width;
    this.height = height;
    this.sink = sink;
    this.ops = /** @type {any} */ ([]);
    this.alpha = 0xff; // [g+0x19]
    this.mode = 0; // [g+0x1a]
    this.color = 0; // [g+0x1c]
  }

  reset() { this.ops = []; }

  /**
  * @param {any} op
  * @returns {any}
  */
  push(op) {
    this.ops.push(op);
    if (this.sink && typeof this.sink.op === 'function') this.sink.op(op, this);
    return op;
  }

  // ---- SDKGraphics leaves --------------------------------------------------
  /**
   * Positional args: (img, sx, sy, w, h, t, x, y, anchor) — rest form keeps the public positional call shape while satisfying max-params.
   * @param {any[]} args
  * @returns {any}
   */
  drawRegion(...args) {
    const [img, sx, sy, w, h, t, x, y, anchor] = args;
    return this.push({ op: 'region', rec: img.rec, child: img.child, sx, sy, w, h, t, x, y, anchor, alpha: this.alpha, mode: this.mode });
  }

  /**
   * Positional args: (img, sx, sy, w, h, t, x, y, pctW, pctH, anchor) — rest form keeps the public positional call shape while satisfying max-params.
   * @param {any[]} args
  * @returns {any}
   */
  drawRegionScaled(...args) {
    const [img, sx, sy, w, h, t, x, y, pctW, pctH, anchor] = args;
    return this.push({ op: 'region2', rec: img.rec, child: img.child, sx, sy, w, h, t, x, y, pctW, pctH, anchor, alpha: this.alpha, mode: this.mode });
  }

  /**
   * Positional args: (img, sx, sy, w, h, t, x, y, anchor) — rest form keeps the public positional call shape while satisfying max-params.
   * @param {any[]} args
  * @returns {any}
   */
  drawRegionRotate(...args) {
    const [img, sx, sy, w, h, t, x, y, anchor] = args;
    return this.push({ op: 'rot', rec: img.rec, child: img.child, sx, sy, w, h, t, x, y, anchor, alpha: this.alpha, mode: this.mode });
  }

  /**
   * Positional args: (img, sx, sy, w, h, t, x, y, pctW, pctH, anchor) — rest form keeps the public positional call shape while satisfying max-params.
   * @param {any[]} args
  * @returns {any}
   */
  drawRegionRotateScaled(...args) {
    const [img, sx, sy, w, h, t, x, y, pctW, pctH, anchor] = args;
    return this.push({ op: 'rot2', rec: img.rec, child: img.child, sx, sy, w, h, t, x, y, pctW, pctH, anchor, alpha: this.alpha, mode: this.mode });
  }

  /** SDKGraphics::fillRect(x, y, w, h, argb) 0x68080 (via GrpMgr::DrawFillRectAlphaRGB 0x9dc1c). */
  /**
  * @param {any} x
  * @param {any} y
  * @param {any} w
  * @param {any} h
  * @param {any} argb
  * @returns {any}
  */
  fillRectArgb(x, y, w, h, argb) {
    return this.push({ op: 'fillA', x, y, w, h, argb: argb >>> 0 });
  }

  /** SDKGraphics::fillRect(x, y, w, h) 0x68224 with the colour set by setColor (GrpMgr::DrawFillRect 0x9af3c). */
  /**
  * @param {any} x
  * @param {any} y
  * @param {any} w
  * @param {any} h
  * @returns {any}
  */
  fillRect(x, y, w, h) {
    return this.push({ op: 'fill', x, y, w, h, rgb: this.color & 0xffffff });
  }

  /**
  * @param {any} rgb
  * @returns {any}
  */
  setColor(rgb) { this.color = rgb | 0; }

  /** SDKGraphics::setClip 0x626f4 (the UI frames only reset it to the screen; the blit ignores it). */
  /**
  * @param {any} x
  * @param {any} y
  * @param {any} w
  * @param {any} h
  * @returns {any}
  */
  setClip(x, y, w, h) { this.clip = { x, y, w, h }; }

  /** GrpMgr::DrawFillRectBlendingAlphaRGB 0x9c970. */
  /**
  * @param {any} x
  * @param {any} y
  * @param {any} w
  * @param {any} h
  * @param {any} mode
  * @param {any} argb
  * @returns {any}
  */
  fillRectBlend(x, y, w, h, mode, argb) {
    return this.push({ op: 'fillBlend', x, y, w, h, mode: mode & 0xff, argb: argb >>> 0 });
  }

  // ---- GrpMgr wrappers -----------------------------------------------------
  /**
  * @param {any} img
  * @param {any} x
  * @param {any} y
  * @param {any} anchor
  * @returns {any}
  */
  drawImage(img, x, y, anchor) {
    return this.drawRegion(img, 0, 0, img.w, img.h, 0, x, y, anchor);
  }

  /**
  * @param {any} img
  * @param {any} x
  * @param {any} y
  * @param {any} type
  * @param {any} anchor
  * @returns {any}
  */
  drawImageMirror(img, x, y, type, anchor) {
    return this.drawRegion(img, 0, 0, img.w, img.h, type & 0xff, x, y, anchor);
  }

  /**
   * Positional args: (img, x, y, w, h, sx, sy, anchor) — rest form keeps the public positional call shape while satisfying max-params.
   * @param {any[]} args
  * @returns {any}
   */
  drawImageClip(...args) {
    const [img, x, y, w, h, sx, sy, anchor] = args;
    return this.drawRegion(img, sx, sy, w, h, 0, x, y, anchor);
  }

  /** GrpMgr::DrawEffectClip 0x9e63c. */
  /**
   * Positional args: (img, x, y, w, h, sx, sy, p1, p2, code, alpha, mode, angle, anchor) — rest form keeps the public positional call shape while satisfying max-params.
   * @param {any[]} args
  * @returns {any}
   */
  drawEffectClip(...args) {
    const [img, x, y, w, h, sx, sy, p1, p2, code, alpha, mode, angle, anchor] = args;
    const rotated = angle === 90 || angle === 270;
    const [cx, cy] = calcAnchorR(x, y, w, h, anchor, angle);
    const t = effectTransform(code, angle);
    this.alpha = alpha & 0xff;
    this.mode = mode & 0xff;
    let op;
    if (p1 === 100 && p2 === 100) {
      op = rotated ? this.drawRegionRotate(img, sx, sy, w, h, t, cx, cy, ANCHOR_CENTRE)
        : this.drawRegion(img, sx, sy, w, h, t, cx, cy, ANCHOR_CENTRE);
    } else {
      op = rotated ? this.drawRegionRotateScaled(img, sx, sy, w, h, t, cx, cy, p1, p2, ANCHOR_CENTRE)
        : this.drawRegionScaled(img, sx, sy, w, h, t, cx, cy, p1, p2, ANCHOR_CENTRE);
    }
    this.alpha = 0xff;
    this.mode = 0;
    return op;
  }

  /** GrpMgr::DrawEffect 0x9e6d4: DrawEffectClip over the whole image. */
  /**
   * Positional args: (img, x, y, p1, p2, code, alpha, mode, angle, anchor) — rest form keeps the public positional call shape while satisfying max-params.
   * @param {any[]} args
  * @returns {any}
   */
  drawEffect(...args) {
    const [img, x, y, p1, p2, code, alpha, mode, angle, anchor] = args;
    return this.drawEffectClip(img, x, y, img.w, img.h, 0, 0, p1, p2, code, alpha, mode, angle, anchor);
  }
}
