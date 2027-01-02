// @ts-check
/**
 * Pack-4 `EFont` call layer: the thin wrappers the frames call (`EFont::DrawText 0x7d62c`,
 * `DrawOutText4 0x7d1fc`, `DrawOutTextAnchorH 0x7d9e4`, ...) reduce to ONE leaf,
 * `EFont::DrawSDKString(this, x, y, width, str, start, count, end, mode, fcolor, bcolor,
 * sb, fp, b3) 0x7c6d8`, whose arguments are recorded as the normalized `text` op:
 * `{ op: 'text', x, y, w, id, enc, hex, args: [start, count, end, mode, fcolor, bcolor, sb, fp, b3] }`
 * (`hex` = the stored string bytes, `enc` = the SDKString flag byte, `id` = the text-bank id
 * SDKUtils::getString filled it from, or null for a C string).
 *
 * The EFont object carries the colours the wrappers pass ([efont+4] fcolor, [efont+8]
 * bcolor; EFont::SetColor 0x7bffc / SetOutColor 0x7c04c store them, zero after InitFont
 * 0x7bc78): `host.efont` holds them across frames like the native global.
 * Wrapper bodies (every one a pure argument shuffle, verified by the frame traces):
 *  - DrawText(x, y, char*) -> DrawText4(x, y, 1000, str, 0, 0, GetTextSize(str), 0, fcolor, bcolor, 0, 0, 0)
 */

const ENC_CSTRING = 0x41; // SDKString::SDKString(char*) @0x76a44 flag byte (probed: every char* draw reports 65)

/** EFont::SetOutColorType(t) 0x7c068: (fcolor, bcolor) pairs of the shipped table 0xe6b18 / 0xe6b34, indices 0..6 (above: white / 0). */
const OUT_TYPE_FG = [0x260b00, 0x222222, 0x222222, 0x948b7f, 0x645a4e, 0x891313, 0xc69f59];
const OUT_TYPE_BG = [0x645a4e, 0x948b7f, 0xcbc4ba, 0x222222, 0x222222, 0x222222, 0x222222];

const hexOf = (/** @type {any} */ bytes) => Array.from(bytes, (/** @type {any} */ b) => b.toString(16).padStart(2, '0')).join('');

export function createEFont() {
  return { fcolor: 0, bcolor: 0 };
}

/** EFont::GetTextSize(char*) 0x7bd94: the byte length of the C string. */
export const textSize = (/** @type {any} */ bytes) => bytes.length;

/** A C string argument (ASCII / CP949 bytes) as a Uint8Array. */
export function cstr(/** @type {any} */ s) {
  if (typeof s !== 'string') return Uint8Array.from(s);
  return Uint8Array.from(s, (/** @type {any} */ ch) => ch.charCodeAt(0) & 0xff);
}

export function createText(/** @type {any} */ g, /** @type {any} */ efont) {
  const leaf = (/** @type {any[]} */ ...args) => { const [x, y, w, str, id, enc, start, count, end, mode, fcolor, bcolor, sb, fp, b3] = args; return g.push({
    op: 'text', x, y, w, id, enc, hex: hexOf(str), args: [start, count, end, mode, fcolor, bcolor, sb, fp, b3],
  }); };
  return {
    /** @this {any} */ setColor(/** @type {any} */ c) { efont.fcolor = c | 0; },
    /** @this {any} */ setOutColor(/** @type {any} */ c) { efont.bcolor = c | 0; },
    /** EFont::DrawSDKString(x, y, width, SDKString, start, count, end, mode, fcolor, bcolor, sb, fp, b3) 0x7c6d8; `str` = { id, enc, n, hex } from the string table. */
    /** @this {any} */ drawSDKString(/** @type {any[]} */ ...args) {
      const [x, y, w, str, start, count, end, mode, fcolor, bcolor, sb, fp, b3] = args;
      return g.push({ op: 'text', x, y, w, id: str.id, enc: str.enc, hex: str.hex, args: [start, count, end, mode, fcolor | 0, bcolor | 0, sb, fp, b3] });
    },
    /** EFont::DrawTextAnchorH(x, y, char*, size, anchor) 0x7dad8 -> DrawText4(x, y, GameImpl::getGraphics()->width, str, 0, 0, size, anchor, fcolor, bcolor, 0, 0, 0). */
    /** @this {any} */ drawTextAnchorH(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ s, /** @type {any} */ size, /** @type {any} */ anchor, /** @type {any} */ width) {
      const b = cstr(s);
      return leaf(x, y, width, b, null, ENC_CSTRING, 0, 0, size, anchor, efont.fcolor, efont.bcolor, 0, 0, 0);
    },
    /** EFont::DrawOutTextAnchorH(x, y, SDKString*, size, anchor) 0x7d96c: DrawSDKString(x, y, graphics width, str, 0, 0, size, anchor, fcolor, bcolor, 1, 0, 0). */
    /** @this {any} */ drawOutTextAnchorHStr(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ str, /** @type {any} */ size, /** @type {any} */ anchor, /** @type {any} */ width) {
      return g.push({ op: 'text', x, y, w: width, id: str.id, enc: str.enc, hex: str.hex, args: [0, 0, size, anchor, efont.fcolor | 0, efont.bcolor | 0, 1, 0, 0] });
    },
    /** EFont::SetOutColorType(t) 0x7c068 = SetColor(fg[t]) + SetOutColor(bg[t]). */
    /** @this {any} */ setOutColorType(/** @type {any} */ t) {
      const k = t & 0xff;
      if (k > 6) { efont.fcolor = 0x00ffffff; efont.bcolor = 0; } else { efont.fcolor = OUT_TYPE_FG[k]; efont.bcolor = OUT_TYPE_BG[k]; }
    },
    /** EFont::DrawOutText(x, y, char*) 0x7d570 = DrawText4(x, y, 1000, str, 0, 0, size, 0, fcolor, bcolor, 1, 0, 0). */
    /** @this {any} */ drawOutText(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ s) {
      const b = cstr(s);
      return leaf(x, y, 1000, b, null, ENC_CSTRING, 0, 0, textSize(b), 0, efont.fcolor, efont.bcolor, 1, 0, 0);
    },
    /** EFont::DrawOutTextAnchorH(x, y, char*, size, anchor) 0x7d9e4: as DrawTextAnchorH with the outline flag. */
    /** @this {any} */ drawOutTextAnchorH(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ s, /** @type {any} */ size, /** @type {any} */ anchor, /** @type {any} */ width) {
      const b = cstr(s);
      return leaf(x, y, width, b, null, ENC_CSTRING, 0, 0, size, anchor, efont.fcolor, efont.bcolor, 1, 0, 0);
    },
    /** EFont::DrawText4(x, y, width, char*, start, count, end, mode, fcolor, bcolor, sb, fp, b3) 0x7d310: the leaf with a C string. */
    /** @this {any} */ drawText4(/** @type {any[]} */ ...args) {
      const [x, y, w, s, start, count, end, mode, fcolor, bcolor, sb, fp, b3] = args;
      const b = cstr(s);
      return leaf(x, y, w, b, null, ENC_CSTRING, start, count, end, mode, fcolor | 0, bcolor | 0, sb, fp, b3);
    },
    /** EFont::DrawText(x, y, char*) 0x7d62c. */
    /** @this {any} */ drawText(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ s) {
      const b = cstr(s);
      return leaf(x, y, 1000, b, null, ENC_CSTRING, 0, 0, textSize(b), 0, efont.fcolor, efont.bcolor, 0, 0, 0);
    },
  };
}

/** The UI string table (public/assets4/ui/strings.json): id -> { id, enc (flag byte), n (characters), hex }. */
export function createUiStrings(/** @type {any} */ doc) {
  return {
    count: doc.strings.length,
    /** @this {any} */ get(/** @type {any} */ id) {
      const r = doc.strings[id];
      if (!r) throw new RangeError(`rop4 ui strings: id ${id} is outside the table (${doc.strings.length})`);
      return { id, enc: r[0], n: r[1], hex: r[2] };
    },
  };
}
