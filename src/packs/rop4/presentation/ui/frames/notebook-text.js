// @ts-check
/**
 * EFont call wrappers the collection / notebook frames (Timeline, MiniMap, ColEnd, Mission, Keyword, ProfileBase, CollectDetail, ...)
 * use on top of the one leaf `EFont::DrawSDKString 0x7c6d8` (see `src/packs/rop4/presentation/ui/ui-text.js`): the `char*` family -
 * `DrawText3 0x7da5c`, `DrawOutText3 0x7d8ec`, `DrawOutText2 0x7d520`, and `DrawOutText4 0x7d1fc` - and the `SDKString` family,
 * each a pure argument shuffle over `EFont::DrawText4 0x7d310` (builds an SDKString of the C string: flag byte 0x41) or the leaf.
 * The EFont colours live in `host.efont` (`EFont::SetColor 0x7bffc` / `SetOutColor 0x7c04c`).
 */

const hexOf = (/** @type {any} */ bytes) => Array.from(bytes, (/** @type {any} */ b) => b.toString(16).padStart(2, '0')).join('');
const ENC_CSTRING = 0x41;

export const bytesOf = (/** @type {any} */ s) => (typeof s === 'string' ? Uint8Array.from(s, (/** @type {any} */ c) => c.charCodeAt(0) & 0xff) : Uint8Array.from(s));

/** EFont::GetTextSize(char*) 0x7bd94: the byte length of the C string. */
export const textSize = (/** @type {any} */ bytes) => bytes.length;

/**
 * EFont::DrawText3(x, y, str, start, count, end, mode) 0x7da5c -> DrawText4(x, y, GameImpl::getGraphics()->width, str, start, count,
 * end, mode, fcolor, bcolor, 0, 0, 0); `outline` selects DrawOutText3 0x7d8ec (outline flag 1).
 */
export function drawText3(/** @type {any[]} */ ...args) {
  const [host, x, y, str, start, count, end, mode, outline = false] = args;
  const b = bytesOf(str);
  return host.text.drawSDKString(x, y, host.gfx.width, { id: null, enc: ENC_CSTRING, hex: hexOf(b) }, start, count, end, mode,
    host.efont.fcolor, host.efont.bcolor, outline ? 1 : 0, 0, 0);
}

export const drawOutText3 = (/** @type {any[]} */ ...args) => drawText3(...args, true);

/**
 * EFont::DrawOutText2(x, y, width, char*, size) 0x7d520 -> DrawText4(x, y, width, str, 0, 0, size, 0, fcolor, bcolor, 1, 0, 0)
 * (the wrapped outlined body text; DrawText4 0x7d310 builds a `char*` SDKString (flag byte 0x41) and calls the leaf `EFont::DrawSDKString 0x7c6d8`).
 */
export function drawOutText2(/** @type {any} */ host, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ width, /** @type {any} */ str, /** @type {any} */ size) {
  const b = bytesOf(str);
  return host.text.drawSDKString(x, y, width, { id: null, enc: ENC_CSTRING, hex: hexOf(b) }, 0, 0, size, 0, host.efont.fcolor, host.efont.bcolor, 1, 0, 0);
}

/** The CSV row seam (`host.services.csvRows`, `src/packs/rop4/domain/csv-rows.js`): the page passes it next to `fs` / `game` / `csv`. */
export function csvRowsOf(/** @type {any} */ host) {
  const rows = host.services?.csvRows;
  if (!rows) throw new RangeError('rop4 collection frames: host.services.csvRows is missing (createCsvRows(content) of src/packs/rop4/domain/csv-rows.js)');
  return rows;
}
