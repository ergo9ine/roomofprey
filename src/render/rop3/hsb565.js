/** Pack-3 DM_ChangeHSB @0x3b0b8 (565 arm @0x3b2f4, `_lcdG+0x86 == 1`) over one
 *  565 palette word, with DM_ConvertRGBtoHSB @0x3a258 / DM_ConvertHSBtoRGB
 *  @0x3a3d8 transliterated (integer C division = truncation). Proven over all
 *  65,536 words against the native code under Unicorn for every (h,s,b) the
 *  minigames pass (tests/rop3-parity-minigames.test.js). A zero word is left
 *  alone (`cmp r2,#0; beq` @0x3b354); a non-zero source mapping to 0 stores
 *  0x0821 instead (@0x3b48c..0x3b49c). DM_RestorePal @0x3b040 copies the
 *  saved palette back. */
const t = (a, b) => Math.trunc(a / b);

export function rgbToHsb(r, g, b) {
  const R = t(r * 100, 255); const G = t(g * 100, 255); const B = t(b * 100, 255);
  let max = R >= G ? R : G; if (max < B) max = B;
  const out = { h: 0, s: 0, v: 0 };
  if (max <= 0) return out;
  let min = R < G ? R : G; if (min >= B) min = B;
  const d = max - min;
  if (R === max) {
    if (G < B) out.h = d === 0 ? 0 : t((G - B) * 60, d) + 360;
    else out.h = d === 0 ? 0 : t((G - B) * 60, d);
  } else if (G === max) {
    out.h = d === 0 ? 120 : t((B - R) * 60, d) + 120;
  } else if (B === max) {
    out.h = d === 0 ? 240 : t((R - G) * 60, d) + 240;
  }
  out.s = t(-100 * min, max) + 100;
  out.v = max;
  return out;
}

export function hsbToRgb(h, s, v) {
  if (v === 0) return { r: 0, g: 0, b: 0 };
  if (s === 0) { const x = t(v * 255, 100); return { r: x, g: x, b: x }; }
  const sec = t(h * 100, 360);
  const p = t(v * (100 - s), 100);
  const q = v - p;
  let r; let g; let b;
  if (sec <= 15) { r = v; g = p + t(q * 6 * sec, 100); b = p; }
  else if (sec <= 32) { r = v - t(q * 6 * (sec - 0x10), 100); g = v; b = p; }
  else if (sec <= 49) { r = p; g = v; b = p + t(q * 6 * (sec - 0x21), 100); }
  else if (sec <= 65) { r = p; g = v - t(q * 6 * (sec - 0x32), 100); b = v; }
  else if (sec <= 82) { r = p + t(q * 6 * (sec - 0x42), 100); g = p; b = v; }
  else { r = v; g = p; b = v - t(q * 6 * (sec - 0x53), 100); }
  return { r: t(r * 255, 100), g: t(g * 255, 100), b: t(b * 255, 100) };
}

/** One palette word through DM_ChangeHSB(img, h, s, br). */
export function changeHsb565(word, h, s, br) {
  if (word === 0) return 0;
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
  return out === 0 ? 0x0821 : out;
}
