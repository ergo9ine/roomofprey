/**
 * EFont call wrappers the collection frames (Timeline, MiniMap, ColEnd, Mission, ...) use on top of the one leaf
 * `EFont::DrawSDKString @0x7c6d8` (see src/ui/rop4/uitext.js): the `char*` family - `DrawText3 @0x7da5c`, `DrawOutText3 @0x7d8ec`
 * and `DrawOutText4 @0x7d1fc` - and the `SDKString` family, each a pure argument shuffle over `EFont::DrawText4 @0x7d310`
 * (builds an SDKString of the C string: flag byte 0x41) or the leaf. The EFont colours live in `host.efont`
 * (EFont::SetColor @0x7bffc / SetOutColor @0x7c04c).
 */

const hexOf = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const ENC_CSTRING = 0x41;

export const bytesOf = (s) => (typeof s === 'string' ? Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff) : Uint8Array.from(s));

/** EFont::GetTextSize(char*) @0x7bd94: the byte length of the C string. */
export const textSize = (bytes) => bytes.length;

/**
 * EFont::DrawText3(x, y, str, start, count, end, mode) @0x7da5c -> DrawText4(x, y, GameImpl::getGraphics()->width, str, start, count,
 * end, mode, fcolor, bcolor, 0, 0, 0); `outline` selects DrawOutText3 @0x7d8ec (outline flag 1).
 */
export function drawText3(host, x, y, str, start, count, end, mode, outline = false) {
  const b = bytesOf(str);
  return host.text.drawSDKString(x, y, host.gfx.width, { id: null, enc: ENC_CSTRING, hex: hexOf(b) }, start, count, end, mode,
    host.efont.fcolor, host.efont.bcolor, outline ? 1 : 0, 0, 0);
}

export const drawOutText3 = (host, x, y, str, start, count, end, mode) => drawText3(host, x, y, str, start, count, end, mode, true);

/** The CSV row seam (`host.services.csvRows`, src/game/rop4/csvrows4.js): the page passes it next to `fs` / `game` / `csv`. */
export function csvRowsOf(host) {
  const rows = host.services?.csvRows;
  if (!rows) throw new RangeError('rop4 collection frames: host.services.csvRows is missing (createCsvRows(content) of src/game/rop4/csvrows4.js)');
  return rows;
}
