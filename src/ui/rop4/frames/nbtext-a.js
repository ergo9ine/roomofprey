/**
 * EFont wrappers of the Keyword / ProfileBase / CollectDetail frames that nbtext.js (the `DrawText3` / `DrawOutText3` family) does not have:
 * `EFont::DrawOutText2(x, y, width, char*, size) @0x7d520` -> `DrawText4(x, y, width, str, 0, 0, size, 0, fcolor, bcolor, 1, 0, 0)` (the wrapped
 * outlined body text; DrawText4 @0x7d310 builds a `char*` SDKString (flag byte 0x41) and calls the leaf `EFont::DrawSDKString @0x7c6d8`).
 */
import { bytesOf } from './nbtext.js';

const hexOf = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

export function drawOutText2(host, x, y, width, str, size) {
  const b = bytesOf(str);
  return host.text.drawSDKString(x, y, width, { id: null, enc: 0x41, hex: hexOf(b) }, 0, 0, size, 0, host.efont.fcolor, host.efont.bcolor, 1, 0, 0);
}
