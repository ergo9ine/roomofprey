// @ts-check
/* RoP4 dialogue markup: wire bytes -> segment list (P5).
 *
 *  Guest authority: libroomofprey4.arm32 EFont classifiers — IsEscape
 *  0x7bcac (`;`0x7bcac, `&`0x7bcb4, `|`0x7bcbc, `$`0x7bcc4,
 *  `{`0x7bccc, `}`0x7bcd4), IsPauseChar 0x7bcec, IsLookChar 0x7bcfc,
 *  IsSpeedChar 0x7bd0c, IsOutLineChar 0x7bd1c; GetColorByColorChar
 *  0x7bd34 (`&`->0 `|`->1 `$`->2 `{`->3 `}`->4, else -1); 5-word RGB
 *  table at fileoff 0xe6ae8; `;` newline (GetByteLenPrintable 0x7c2dc,
 *  DrawSDKString 0x7cd78); pause/speed/outline/look advance +1/+2/+2/+3/+4
 *  (DrawSDKString 0x7c97c/0x7cd24/0x7cf88/0x7d0b4/0x7ce78;
 *  SetTextSpeed 0x7e6f4, SetOutColorType 0x7c068, SetTalkerMotion 0x7ddfc).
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
 *  `_` (outline, SetOutColorType 0x7c068) is implemented exactly as the
 *  code describes but has ZERO corpus sites — untestable from data.
 *
 *  UNKNOWN (named, not guessed): backtick runtime wait mechanics (tap vs
 *  timed — draw consumes it zero-width; the EventMgr typewriter state owns
 *  the wait); 3-digit `#` middle-digit role and full motion-id space (only
 *  201/210/211 observed); visual effect of the 3 `#` edges (engine
 *  over-consumes +4 units past the event); `>` speed timebase units; page
 *  size/geometry (pause-delimited segments: 3 in the df172 e2 tutorial spot;
 *  layout lines unknown); FColor-vs-BColor slot roles for the palette in
 *  DrawSDKString 0x7cdb8/0x7cdc0 (values exact, assignment order as-called).
 */
import { decodeCp949 } from '../../../../platform/primitives/cp949.js';

export const ROP4_MARKUP_ESCAPES = Object.freeze([';', '&', '|', '$', '{', '}']);
export const ROP4_MARKUP_PAUSE = '`';
export const ROP4_MARKUP_LOOK = '#';
export const ROP4_MARKUP_SPEED = '>';
export const ROP4_MARKUP_OUTLINE = '_';
export const ROP4_MARKUP_CONTROL_SET = Object.freeze(
  [...ROP4_MARKUP_ESCAPES, ROP4_MARKUP_PAUSE, ROP4_MARKUP_LOOK, ROP4_MARKUP_SPEED, ROP4_MARKUP_OUTLINE],
);
export const ROP4_MARKUP_COLOR_INDEX = /** @type {any} */ (Object.freeze({ '&': 0, '|': 1, $: 2, '{': 3, '}': 4 }));
export const ROP4_MARKUP_PALETTE = Object.freeze(['#FFFFFF', '#AB5636', '#A32D24', '#D78330', '#C69F59']);
/* Advance rule (SDKString u16 units): escape/pause/newline/color = +1. */
export const ROP4_MARKUP_ADVANCE = Object.freeze({ escape: 1, pause: 1, speed: 2, outline: 2, look2: 3, look3: 4 });

/**
 * @param {any} what
 * @param {any} msg
 */
function fail(what, msg) {
  throw new RangeError(`rop4 markup: ${what} ${msg}`);
}

/* Split body bytes into CP949 units: ascii | double | controls. */
/**
 * @param {any} body
 * @param {any} what
 */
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
 * @param {any} units
 * @param {any} index
 */
function markupNarrowAt(units, index) {
  const unit = units[index];
  return unit && unit.kind === 'narrow' ? unit.char : null;
}

/**
 * @param {any} st
 */
function markupFlushText(st) {
  if (st.text) {
    st.segs.push({ t: 'text', s: st.text });
    st.text = '';
  }
}

/**
 * @param {any} ch
 */
function markupIsDigit(ch) {
  return ch !== null && ch >= '0' && ch <= '9';
}

/**
 * @param {any} st
 * @param {any} index
 * @param {any} msg
 */
function markupDigitAt(st, index, msg) {
  const digit = markupNarrowAt(st.units, index);
  if (!markupIsDigit(digit)) fail(st.what, msg);
  return digit;
}

/**
 * @param {any} st
 * @param {any} kind
 * @param {any} msg
 */
function markupArgSegment(st, kind, msg) {
  const digit = markupDigitAt(st, st.k + 1, msg);
  markupFlushText(st);
  st.segs.push({ t: kind, n: digit.charCodeAt(0) - 0x30 });
  st.k += 2;
}

/**
 * @param {any} st
 */
function markupLookSegment(st) {
  const d1 = markupDigitAt(st, st.k + 1, 'bad look arg');
  if (d1 === '1') {
    const d2 = markupDigitAt(st, st.k + 2, 'truncated #1X');
    markupFlushText(st);
    st.segs.push({ t: 'look', n: 10 + (d2.charCodeAt(0) - 0x30), raw: `#1${d2}` });
    st.k += 3;
    return;
  }
  const d2 = markupNarrowAt(st.units, st.k + 2);
  const d3 = markupNarrowAt(st.units, st.k + 3);
  if (!markupIsDigit(d2) || !markupIsDigit(d3)) fail(st.what, 'truncated 3-digit look');
  markupFlushText(st);
  const n = 100 * (d1.charCodeAt(0) - 0x30) + 10 * (d2.charCodeAt(0) - 0x30) + (d3.charCodeAt(0) - 0x30);
  st.segs.push({ t: 'look', n, raw: `#${d1}${d2}${d3}` });
  st.k += 4;
}

/**
 * @param {any} st
 */
function markupStep(st) {
  const unit = st.units[st.k];
  if (unit.kind === 'wide') {
    st.text += decodeCp949(Uint8Array.from(unit.bytes), { fatal: true, what: st.what, prefix: 'rop4 markup' });
    st.k += 1;
    return;
  }
  const c = unit.char;
  if (c === ';') { markupFlushText(st); st.segs.push({ t: 'nl' }); st.k += 1; return; }
  if (c in ROP4_MARKUP_COLOR_INDEX) {
    markupFlushText(st);
    st.segs.push({ t: 'color', color: ROP4_MARKUP_COLOR_INDEX[c] });
    st.k += 1;
    return;
  }
  if (c === '`') { markupFlushText(st); st.segs.push({ t: 'pause' }); st.k += 1; return; }
  if (c === '>') { markupArgSegment(st, 'speed', 'bad speed arg'); return; }
  if (c === '_') { markupArgSegment(st, 'outline', 'bad outline arg'); return; }
  if (c === '#') { markupLookSegment(st); return; }
  st.text += c;
  st.k += 1;
}

/**
 * Parse one RoP4 dialogue body into a frozen segment list.
 * @param {Uint8Array} body CP949 body bytes, NUL already stripped (caller precondition).
 * @param {string} [what='chunk'] label used in fail-closed errors.
 */
export function parseRoP4Markup(body, what = 'chunk') {
  if (!(body instanceof Uint8Array)) fail(what, 'body must be a Uint8Array');
  const st = { units: unitsOfBody(body, what), segs: [], text: '', k: 0, what };
  while (st.k < st.units.length) markupStep(st);
  markupFlushText(st);
  return Object.freeze(st.segs.map(/** @param {any} s */ (s) => Object.freeze(s)));
}
