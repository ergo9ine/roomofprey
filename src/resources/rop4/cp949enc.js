/**
 * CP949 (windows-949) string encoder for the pack-4 CSV text fields. The shipped CSV records store their `Set_Text` fields as raw CP949
 * bytes (CSVData::Set_Text copies the bytes into a NUL-terminated C string the frames hand to EFont::DrawText4 / DrawOutText3 as
 * `char*`), while the served content bundle (public/assets4/content.json, src/resources/rop4/catalogs4.js) keeps them decoded. The
 * frames need the stored bytes (the `text` draw op carries them), so this is the exact inverse of `decodeCP949`: the reverse table is
 * built from the WHATWG `euc-kr` decoder (= CP949), first byte pair wins, ASCII passes through. tests/rop4-parity-notebook-csv.test.js
 * proves `encode(decode(raw)) == raw` for every text field of the 13 shipped CSV groups.
 */

let reverse = null;

function build() {
  const dec = new TextDecoder('euc-kr');
  const rev = new Map();
  for (let lead = 0x81; lead <= 0xfe; lead += 1) {
    for (let trail = 0x41; trail <= 0xfe; trail += 1) {
      const s = dec.decode(Uint8Array.from([lead, trail]));
      if (s.length === 1 && s !== '�' && !rev.has(s)) rev.set(s, (lead << 8) | trail);
    }
  }
  return rev;
}

/** The CP949 bytes of `str`; a character without a code throws (the shipped tables never contain one). */
export function encodeCp949(str) {
  if (reverse === null) reverse = build();
  const out = [];
  for (const ch of String(str)) {
    const cp = ch.codePointAt(0);
    if (cp < 0x80) { out.push(cp); continue; }
    const code = reverse.get(ch);
    if (code === undefined) throw new RangeError(`rop4 cp949: U+${cp.toString(16)} has no CP949 code`);
    out.push(code >> 8, code & 0xff);
  }
  return Uint8Array.from(out);
}
