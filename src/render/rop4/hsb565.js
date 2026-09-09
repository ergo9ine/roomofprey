/** Pack-4 GrpMgr::ChangeHSB @0x9ce94 over one 565 palette word, with ConvertRGBtoHSB @0x9bed4 / ConvertHSBtoRGB @0x9c054
 *  transliterated (integer C division = truncation). The routine skips the image's transparent key word (`[img+0x2c]`,
 *  `cmp r2,r1; beq` @0x9d008) and stores 0x0821 when a converted colour lands on the key (`strheq` @0x9cfe4); RestorePal
 *  @0x9ce6c copies the saved palette back first. Replayed over all 65,535 palette words for every brightness the dialogue faces
 *  use against the native code under unicorn (tests/rop4-parity-dialogue.test.js, tests/fixtures/rop4-parity-dialogue/hsb-vectors.json).
 *
 *  The colour maths is the pack-3 engine's (src/render/rop3/hsb565.js, DM_ChangeHSB @0x3b0b8): the same routines, so it is reused. */
import { rgbToHsb, hsbToRgb } from '../rop3/hsb565.js';

const t = (a, b) => Math.trunc(a / b);
export const ROP4_HSB_KEY = 0xf81f;

export function changeHsb565v4(word, h, s, br, key = ROP4_HSB_KEY) {
  if (word === key) return word;
  const R = (word >> 11) << 3; const G = (word >> 3) & 0xf8; const B = (word << 3) & 0xff;
  const hsb = rgbToHsb(R, G, B);
  let hue = hsb.h + h;
  if (hue < 0) hue += 360; else if (hue > 360) hue -= 360;
  let sat = hsb.s;
  if (s > 0) sat += t((100 - sat) * s, 100);
  else if (s < 0) sat += t(sat * s, 100);
  let { r, g, b } = hsbToRgb(hue, sat, hsb.v);
  if (br > 0) { r += t((255 - r) * br, 100); g += t((255 - g) * br, 100); b += t((255 - b) * br, 100); }
  else if (br < 0) { r += t(r * br, 100); g += t(g * br, 100); b += t(b * br, 100); }
  const out = (((r >> 3) & 0x1f) << 11) | (((g >> 2) & 0x3f) << 5) | ((b >> 3) & 0x1f);
  return out === key ? 0x0821 : out;
}

/** GrpMgr::ChangeHSB(img, h, s, br) over a palette (Uint16Array/array): a new array, the original stays (RestorePal). */
export function changeHsbPalette4(palette, h, s, br, key = ROP4_HSB_KEY) {
  if (h === 0 && s === 0 && br === 0) return palette.slice(); // `orrs r3,r3,r7; beq` @0x9ceb4
  return palette.map((w) => changeHsb565v4(w, h, s, br, key));
}
