/** RoP4 dialogue markup: wire bytes -> segment list (P5).
 *
 *  Guest authority: libroomofprey4.arm32 EFont classifiers — IsEscape
 *  @0x7bcac (`;`@0x7bcac, `&`@0x7bcb4, `|`@0x7bcbc, `$`@0x7bcc4,
 *  `{`@0x7bccc, `}`@0x7bcd4), IsPauseChar @0x7bcec, IsLookChar @0x7bcfc,
 *  IsSpeedChar @0x7bd0c, IsOutLineChar @0x7bd1c; GetColorByColorChar
 *  @0x7bd34 (`&`->0 `|`->1 `$`->2 `{`->3 `}`->4, else -1); 5-word RGB
 *  table at fileoff 0xe6ae8; `;` newline (GetByteLenPrintable @0x7c2dc,
 *  DrawSDKString @0x7cd78); pause/speed/outline/look advance +1/+2/+2/+3/+4
 *  (DrawSDKString @0x7c97c/@0x7cd24/@0x7cf88/@0x7d0b4/@0x7ce78;
 *  SetTextSpeed @0x7e6f4, SetOutColorType @0x7c068, SetTalkerMotion @0x7ddfc).
 *  `[`/`]` are literal (221/221 paired, every `]` closed by `&`).
 *  No DOM, no fs: pure over CP949 body bytes.
 *
 *  Input: a `Uint8Array` of CP949 body bytes (NUL terminator already
 *  stripped by the caller — the byte-exact park in the VM holds the NUL;
 *  see tests/rop4-markup.test.js which asserts termination before parsing).
 *
 *  Segment shapes (identical to the reference parser in
 *  tests/rop4-markup.test.js):
 *  {t:'text',s} | {t:'nl'} | {t:'color',color} | {t:'pause'} |
 *  {t:'look',n,raw} | {t:'speed',n} | {t:'outline',n}.
 *
 *  Fail-closed: any malformed event argument (the three documented `#`
 *  corpus edges — trailing `#`, `#*`, `#0..` — plus any other non-digit
 *  speed/outline/look argument, truncation, or C0 control byte) throws
 *  `RangeError`. Malformed input never yields a plausible partial list.
 *
 *  `_` (outline, SetOutColorType @0x7c068) is implemented exactly as the
 *  code describes but has ZERO corpus sites — untestable from data.
 *
 *  UNKNOWN (named, not guessed): backtick runtime wait mechanics (tap vs
 *  timed — draw consumes it zero-width; the EventMgr typewriter state owns
 *  the wait); 3-digit `#` middle-digit role and full motion-id space (only
 *  201/210/211 observed); visual effect of the 3 `#` edges (engine
 *  over-consumes +4 units past the event); `>` speed timebase units; page
 *  size/geometry (pause-delimited segments: 3 in the df172 e2 tutorial spot;
 *  layout lines unknown); FColor-vs-BColor slot roles for the palette in
 *  DrawSDKString @0x7cdb8/@0x7cdc0 (values exact, assignment order as-called).
 */
import { decodeCp949 } from '../../../platform/primitives/cp949.js';

export const ROP4_MARKUP_ESCAPES = Object.freeze([';', '&', '|', '$', '{', '}']);
export const ROP4_MARKUP_PAUSE = '`';
export const ROP4_MARKUP_LOOK = '#';
export const ROP4_MARKUP_SPEED = '>';
export const ROP4_MARKUP_OUTLINE = '_';
export const ROP4_MARKUP_CONTROL_SET = Object.freeze(
  [...ROP4_MARKUP_ESCAPES, ROP4_MARKUP_PAUSE, ROP4_MARKUP_LOOK, ROP4_MARKUP_SPEED, ROP4_MARKUP_OUTLINE],
);
export const ROP4_MARKUP_COLOR_INDEX = Object.freeze({ '&': 0, '|': 1, $: 2, '{': 3, '}': 4 });
export const ROP4_MARKUP_PALETTE = Object.freeze(['#FFFFFF', '#AB5636', '#A32D24', '#D78330', '#C69F59']);
/** Advance rule (SDKString u16 units): escape/pause/newline/color = +1. */
export const ROP4_MARKUP_ADVANCE = Object.freeze({ escape: 1, pause: 1, speed: 2, outline: 2, look2: 3, look3: 4 });

function fail(what, msg) {
  throw new RangeError(`rop4 markup: ${what} ${msg}`);
}

/** Split body bytes into CP949 units: ascii | double | controls. */
function unitsOfBody(body, what) {
  const units = [];
  let i = 0;
  while (i < body.length) {
    const b = body[i];
    if (b >= 0x81 && b <= 0xfe && i + 1 < body.length) {
      const t = body[i + 1];
      if ((t >= 0x41 && t <= 0x5a) || (t >= 0x61 && t <= 0x7a) || (t >= 0x81 && t <= 0xfe)) {
        units.push({ kind: 'wide', bytes: [b, t] });
        i += 2;
        continue;
      }
    }
    if (b < 0x20) fail(what, `carries C0 control 0x${b.toString(16)}`);
    units.push({ kind: 'narrow', byte: b, char: String.fromCharCode(b) });
    i += 1;
  }
  return units;
}

/**
 * Parse one RoP4 dialogue body into a frozen segment list.
 * @param {Uint8Array} body CP949 body bytes, NUL already stripped (caller precondition).
 * @param {string} [what='chunk'] label used in fail-closed errors.
 */
export function parseRoP4Markup(body, what = 'chunk') {
  if (!(body instanceof Uint8Array)) fail(what, 'body must be a Uint8Array');
  const units = unitsOfBody(body, what);
  const narrow = (k) => (units[k] && units[k].kind === 'narrow' ? units[k].char : null);
  const segs = [];
  let text = '';
  const flush = () => { if (text) { segs.push({ t: 'text', s: text }); text = ''; } };
  let k = 0;
  while (k < units.length) {
    const u = units[k];
    if (u.kind === 'wide') { text += decodeCp949(Uint8Array.from(u.bytes), { fatal: true, what, prefix: 'rop4 markup' }); k += 1; continue; }
    const c = u.char;
    if (c === ';') { flush(); segs.push({ t: 'nl' }); k += 1; continue; }
    if (c in ROP4_MARKUP_COLOR_INDEX) { flush(); segs.push({ t: 'color', color: ROP4_MARKUP_COLOR_INDEX[c] }); k += 1; continue; }
    if (c === '`') { flush(); segs.push({ t: 'pause' }); k += 1; continue; }
    if (c === '>') {
      const d = narrow(k + 1);
      if (d === null || d < '0' || d > '9') fail(what, 'bad speed arg');
      flush(); segs.push({ t: 'speed', n: d.charCodeAt(0) - 0x30 }); k += 2; continue;
    }
    if (c === '_') {
      const d = narrow(k + 1);
      if (d === null || d < '0' || d > '9') fail(what, 'bad outline arg');
      flush(); segs.push({ t: 'outline', n: d.charCodeAt(0) - 0x30 }); k += 2; continue;
    }
    if (c === '#') {
      const d1 = narrow(k + 1);
      if (d1 === null || d1 < '0' || d1 > '9') fail(what, 'bad look arg');
      if (d1 === '1') {
        const d2 = narrow(k + 2);
        if (d2 === null || d2 < '0' || d2 > '9') fail(what, 'truncated #1X');
        flush(); segs.push({ t: 'look', n: 10 + (d2.charCodeAt(0) - 0x30), raw: `#1${d2}` }); k += 3; continue;
      }
      const d2 = narrow(k + 2);
      const d3 = narrow(k + 3);
      if (d2 === null || d2 < '0' || d2 > '9' || d3 === null || d3 < '0' || d3 > '9') {
        fail(what, 'truncated 3-digit look');
      }
      flush();
      segs.push({ t: 'look', n: 100 * (d1.charCodeAt(0) - 0x30) + 10 * (d2.charCodeAt(0) - 0x30) + (d3.charCodeAt(0) - 0x30), raw: `#${d1}${d2}${d3}` });
      k += 4;
      continue;
    }
    text += c;
    k += 1;
  }
  flush();
  return Object.freeze(segs.map((s) => Object.freeze(s)));
}
