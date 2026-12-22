/** RoP5 (Gray City) in-game dialogue + choice model: tags, layout, typewriter.
 *
 * Pure: byte-level tag parsing, dialogue geometry, the reveal clock, and the
 * choice state machine. Painting goes through the frozen renderers
 * (`render/rop5/{draw,text}.js`) on a duck-typed 2D context. No DOM, no audio.
 *
 * Engine map (`libmyst.original.arm32`):
 * - tags: `cflTagString::CalculateLine` @0x198250, `GotoEndTag` @0x19709a,
 *   `CalcArg` @0x197278, `RefreshFlag` @0x1987c2, `RefreshDetail` @0x197cf8,
 *   colour table @0x27e4cc, per-line paint `DrawLineString` @0x197720.
 * - print: `PrintTextStart` @0x1475c8, `ShowPrintWindow` @0x1472cc,
 *   `CalcPrintTxtPos` @0x13e8fc, `DrawPrintText` @0x13eb30.
 * - typewriter: `EFont::DrawTypingString` @0x182068/@0x182298,
 *   `SetTyping` @0x181bcc/@0x181c08, `IsPrintTextTypingEnd` @0x1823b8.
 * - names: `AddCharName` @0x142e10, `DrawNameTag` @0x142678.
 * - choice: `SetSelectStart` @0x147534, `SetSelectQ` @0x140470,
 *   `SetSelectA` @0x140478, `RunSelectEvent` @0x140520, `SelectAns`
 *   @0x144b40, `DrawSelectAns` @0x14065c, `InitSelect` @0x1404b2.
 * Record: `.analysis/rop5/audit/K-scene.md`.
 *
 * @module ui/rop5/dialogue
 */
import { rop5UiError } from '../core/errors.js';
import { roP5AdjustAreaByAnchor, roP5ClipToSurface } from '../core/coords.js';
import { alignCflX as alignRoP5X, alignCflY as alignRoP5Y } from '../../../platform/primitives/cfl-draw.js';
import { paintRoP5Text, ROP5_TEXT_OUTLINE_WIDTH, rop5TextOutlinePad } from '../render/text.js';
import { ROP5_FONT_SLOTS, formatRop5CssFont, rop5QuoteFontFamily } from '../render/typography.js';
import { getRoP5SoundFileName } from '../core/tables.js';
import { applyRoP5Patch } from '../core/patches/policy.js';

function isAsciiDigitByte(b) {
  return b >= 0x30 && b <= 0x39;
}

function consumeColorTagOn(bytes, pos, end, patchPolicy) {
  const next = pos + 1 < end ? bytes[pos + 1] : 0;
  if (!isAsciiDigitByte(next) && applyRoP5Patch(patchPolicy, 'ROP5-B01', 'dialogue.invalidColorTag', { next })) {
    return { advance: 1, index: null };
  }
  return { advance: Math.min(2, end - pos), index: (next - 0x30) & 0xff };
}

// ---------------------------------------------------------------------------
// tag bytes (`CalculateLine` dispatch @0x1982e4; `DrawLineString` tbb @0x197828)
// ---------------------------------------------------------------------------

/** Style-on: `\x07` + exactly 1 letter byte (`@0x198314`). */
export const ROP5_TAG_ON = 0x07;

/** The CFL text renderer uses strings. Resolve malformed on-tags in the
 * original byte stream before decoding so strict mode consumes one byte
 * of the following UTF-8 character exactly as layoutRoP5Dialogue does. */
export function rop5TalkDisplayText(text, bytes, patchPolicy) {
  if (!text.includes('\x07')) return text;
  const visible = [];
  for (let i = 0; i < bytes.length;) {
    if (bytes[i] === ROP5_TAG_ON && !isAsciiDigitByte(bytes[i + 1])) {
      i += consumeColorTagOn(bytes, i, bytes.length, patchPolicy).advance;
    } else {
      visible.push(bytes[i++]);
    }
  }
  return new TextDecoder().decode(Uint8Array.from(visible));
}
/** Style-off / pop (`@0x198332`). Also terminates `GotoEndTag` scans. */
export const ROP5_TAG_OFF = 0x0b;
/** Skip-tag open: `\x0c`, body skipped to 0x08/0x0b (`@0x198394`). */
export const ROP5_TAG_SKIP = 0x0c;
/** Tag-body end: skip 1, NO pop (`@0x1983ba`). */
export const ROP5_TAG_END8 = 0x08;
/** Align leader: `\x0d` + 1 arg byte (string-start align, `@0x1987c2`). */
export const ROP5_TAG_ALIGN = 0x0d;
/** Tab: measured as the tab glyph, rendered as 4 spaces (`@0x197834`). */
export const ROP5_TAG_TAB = 0x09;
/** Line feed: ends the line (`@0x19830a`). */
export const ROP5_TAG_LF = 0x0a;

/** Outline-tag letter after `\x0c` (`\fo<decimal>`, `@0x19839c`). */
export const ROP5_TAG_OUTLINE_LETTER = 0x6f; // 'o'

/** Default (no-override) colour index: 0xff threads through lines. */
export const ROP5_TAG_DEFAULT = 0xff;

/**
 * Highlight colour table @0x27e4cc (10 ARGB u32). Applied when the running
 * index is <= 9; any other index keeps the current colour (`DrawLineString`
 * `@0x1977f4` gate). Index 0xff = default (never table-read).
 */
export const ROP5_HIGHLIGHT_COLORS = Object.freeze([
  0xffffffff, 0xff000000, 0xff0f6edf, 0xff1043e8, 0xff14b5e3,
  0xff4df0cf, 0xfff5a11d, 0xffbbbbbb, 0xffff9d90, 0xffa8a8a8,
]);

/**
 * BackLog-only highlight table (`P5-UI-15`): `SET_39` escapes use index 2,
 * which is a dark blue on the normal talk box but nearly invisible over the
 * 80%-black BackLog veil. Brighten the low-contrast indices without touching
 * the native talk-box `ROP5_HIGHLIGHT_COLORS` table.
 */
export const ROP5_BACKLOG_HIGHLIGHT_COLORS = Object.freeze(ROP5_HIGHLIGHT_COLORS.map((argb, idx) => {
  if (idx === 1) return 0xffc3ccda; // black -> light slate (shadow text)
  if (idx === 2) return 0xff7cc9ff; // #0f6edf -> readable sky blue
  if (idx === 3) return 0xff7aa8ff; // #1043e8 -> periwinkle
  if (idx === 4) return 0xff6fe1ff; // #14b5e3 -> bright cyan
  return argb;
}));

function fail(kind, message) {
  throw rop5UiError(kind, message);
}

function asBytes(text) {
  if (text instanceof Uint8Array) return text;
  if (typeof text === 'string') return new TextEncoder().encode(text);
  fail('dialogue/bad-text', `expected Uint8Array|string, got ${typeof text}`);
}

/**
 * UTF-8 step matching the engine lead masks (`@0x1983c4`): f0->4, e0->3,
 * c0->2, else 1. Clamped to `end` (the engine reads fixed counts; no
 * shipped string truncates — B-script pins all op65 as valid UTF-8).
 */
export function tagStepRoP5(bytes, pos, end) {
  const b = bytes[pos];
  let n;
  if ((b & 0xf0) === 0xf0) n = 4;
  else if ((b & 0xe0) === 0xe0) n = 3;
  else if ((b & 0xc0) === 0xc0) n = 2;
  else n = 1;
  return Math.min(n, end - pos);
}

/**
 * `CalcArg` @0x197278: backward decimal from `termPos-1` down to `oPos+1`
 * (the `o` itself excluded), unvalidated `(byte-0x30)` digits, empty -> 0.
 */
export function calcRoP5Arg(bytes, oPos, termPos) {
  let value = 0;
  let place = 1;
  for (let p = termPos - 1; p > oPos; p -= 1) {
    value += (bytes[p] - 0x30) * place;
    place *= 10;
  }
  return value;
}

/**
 * `GotoEndTag` @0x19709a: scan to 0x08/0x0b. The engine has no NUL check
 * (it would overrun an unterminated tag); the port also stops at NUL/end.
 * Safe direction: `\x0c` never ships (0 in both corpora).
 */
export function endTagRoP5(bytes, pos, end) {
  let p = pos;
  while (p < end && bytes[p] !== ROP5_TAG_END8 && bytes[p] !== ROP5_TAG_OFF && bytes[p] !== 0) {
    p += 1;
  }
  return Math.min(p, end);
}

/**
 * `RefreshFlag` @0x1987c2: whole-string flags (u16 at tag+6). Leading
 * `\r`: next byte `0`->|=8, `2`->|=0x10, else ->|=0x20. Walk: UTF-8
 * leads skip 2/3/4; `\x07` pushes, `\x0c` pushes (letter), `\x0b` pops
 * (|=2 when the popped opener was `\x07`). Empty -> 0.
 */
export function refreshRoP5Flags(text) {
  const bytes = asBytes(text);
  if (bytes.length === 0) return 0;
  let flags = 0;
  let pos = 0;
  if (bytes[0] === ROP5_TAG_ALIGN) {
    // The engine reads the arg byte unconditionally (NUL at end -> 0x20).
    const next = pos + 1 < bytes.length ? bytes[1] : 0;
    if (next === 0x30) flags |= 8;
    else if (next === 0x32) flags |= 0x10;
    else flags |= 0x20;
    pos = 1;
  }
  const stack = [];
  while (pos < bytes.length) {
    const b = bytes[pos];
    if (b === ROP5_TAG_ON || b === ROP5_TAG_SKIP) {
      stack.push(b === ROP5_TAG_ON ? ROP5_TAG_ON : (bytes[pos + 1] ?? 0));
      pos += 1;
    } else if (b === ROP5_TAG_OFF) {
      // `RefreshDetail`: top==7 -> flags|=2 (pop or not is unobservable in
      // the output flags, which are monotonic; `CalculateLine` pops always).
      if (stack.length > 0) {
        if (stack[stack.length - 1] === ROP5_TAG_ON) flags |= 2;
        stack.pop();
      }
      pos += 1;
    } else if (b === 0 || b === ROP5_TAG_LF) {
      pos += 1;
    } else if ((b & 0xf0) === 0xf0) {
      pos += 4;
    } else if ((b & 0xe0) === 0xe0) {
      pos += 3;
    } else if ((b & 0xc0) === 0xc0) {
      pos += 2;
    } else {
      pos += 1;
    }
  }
  return flags & 0xffff;
}

// ---------------------------------------------------------------------------
// line layout (`CalculateLine` @0x198250, single-line step, looped by caller)
// ---------------------------------------------------------------------------

/**
 * Lay out a tagged byte string into lines (pure).
 *
 * Engine-exact `CalculateLine` (maxLines=1) per line, looped to `maxLines`.
 * (`CalculateLine` outputs spans/colours/line-count only — `@0x198494`+ —
 * never widths; per-line `width` here = caller-side measurement, additive
 * per char exactly like the engine's run-buffer measure `@0x198440`.)
 * - breaks at `\n` (consumed), at `maxWidth` (greedy, carry), at NUL/end;
 *   space/tab accumulate width but never trigger the check (`@0x198368`);
 * - a line's `fill`/`outline` = the running colours at line START (the
 *   line-lag rule: `GetCurLineTo` `@0x19870a` stamps START colours);
 * - `\x07`letter sets running fill = (letter-0x30)&0xff (no bounds check);
 *   `\x0b` pops to 0xff (fill for `\x07`, outline for `\fo`);
 * - `\fo<decimal>` sets running outline (`CalcArg`); other `\x0c` letters
 *   are inert spans (`UNKNOWN_TAG_FBODY`); `\x08` skips; `\x0d`X skips 2;
 * - wrap rewinds to the pending tag (if any) else the current char; a
 *   `\x07` rewind resets this line's end fill to 0xff (`@0x198458`);
 *   wrapping at a literal `o` with no tag pending resets end outline
 *   (quirk `@0x19845c`; `\x0c` rewinds undo nothing).
 *
 * `measure(bytes, pos, len)` = px for one printable char. Called for `\t`
 * (len 1) too: the flag-clear path measures the tab GLYPH for width but
 * renders 4 spaces; a set flag bit zeroes tab width (`@0x198374`,
 * owner unresolved — `UNKNOWN_TAB_FLAG`).
 * `maxWidth` == 0 skips measure+check (`cbz @0x19843a`); negatives never
 * wrap (unsigned `bls @0x198456`). Either way no wrap happens here.
 *
 * @returns `{lines: [{start, end, fill, outline, width}], endFill, endOutline}`
 * (`start`/`end` = raw byte spans, tags included, `\n` excluded).
 */
function layoutLineTagStep(bytes, pos, end, st, patchPolicy) {
  const b = bytes[pos];
  if (b === ROP5_TAG_ON) {
    const tag = consumeColorTagOn(bytes, pos, end, patchPolicy);
    if (tag.index !== null) {
      st.fill = tag.index;
      st.stack.push(ROP5_TAG_ON);
      st.pending = { pos, is07: true };
    }
    return pos + tag.advance;
  }
  if (b === ROP5_TAG_OFF) {
    if (st.stack.length > 0) {
      const top = st.stack.pop();
      if (top === ROP5_TAG_ON) st.fill = ROP5_TAG_DEFAULT;
      else if (top === ROP5_TAG_OUTLINE_LETTER) st.outline = ROP5_TAG_DEFAULT;
    }
    st.pending = null;
    return pos + 1;
  }
  if (b === ROP5_TAG_SKIP) {
    const letter = pos + 1 < end ? bytes[pos + 1] : 0;
    st.stack.push(letter);
    const term = endTagRoP5(bytes, pos + 1, end);
    if (letter === ROP5_TAG_OUTLINE_LETTER) {
      st.outline = calcRoP5Arg(bytes, pos + 1, term) & 0xff;
      st.pending = { pos, is07: false };
    }
    return term;
  }
  if (b === ROP5_TAG_END8) return pos + 1;
  if (b === ROP5_TAG_ALIGN) return Math.min(pos + 2, end);
  return -1;
}

function rewriteOverflowCursor(st, b) {
  if (st.pending !== null) {
    if (st.pending.is07) st.fill = ROP5_TAG_DEFAULT;
    return st.pending.pos;
  }
  if (b === 0x6f) st.outline = ROP5_TAG_DEFAULT;
  return -1;
}

export function layoutRoP5Dialogue(text, opts = {}) {
  const bytes = asBytes(text);
  const maxWidth = opts.maxWidth ?? 0;
  const maxLines = opts.maxLines ?? 0xffffffff;
  const measure = opts.measure;
  if (typeof measure !== 'function') fail('dialogue/no-measure', 'layout needs a measure callback');
  const st = {
    fill: (opts.startFill ?? ROP5_TAG_DEFAULT) & 0xff,
    outline: (opts.startOutline ?? ROP5_TAG_DEFAULT) & 0xff,
    stack: [],
    pending: null,
  };
  const lines = [];
  const end = bytes.length;
  let cursor = 0;
  while (cursor < end && lines.length < maxLines) {
    const lineFill = st.fill;
    const lineOutline = st.outline;
    const start = cursor;
    let width = 0;
    // Pending-tag rewind (r7): {pos, is07} of the last `\x07` / `\fo` tag.
    // Cleared by the next fitting measured char and by `\x0b` (both via
    // `r7=0 @0x198476`; `\x0b` jumps there `@0x198362`); spaces/tabs/other
    // tags leave it (`@0x19846c`). Reset per line, exactly like the engine
    // (next-line loop re-enters at `@0x1982ce`, past `movs r7,#0`).
    st.pending = null;
    let lfBreak = false;
    while (cursor < end) {
      const b = bytes[cursor];
      if (b === 0) break;
      if (b === ROP5_TAG_LF) {
        cursor += 1;
        lfBreak = true;
        break;
      }
      const tagNext = layoutLineTagStep(bytes, cursor, end, st, opts?.patchPolicy);
      if (tagNext >= 0) {
        cursor = tagNext;
        continue;
      }
      // Printable char (UTF-8 step per `@0x1983c0`, incl. space/tab).
      // Space/tab accumulate width but NEVER trigger the overflow check
      // (`@0x198368`..`@0x198392`: measure into fp, no check, r7 kept).
      const len = tagStepRoP5(bytes, cursor, end);
      const w = measure(bytes, cursor, len);
      const checksOverflow = b !== ROP5_TAG_TAB && b !== 0x20;
      if (maxWidth > 0 && checksOverflow && width + w > maxWidth) {
        // Overflow: rewind to the pending tag (r7) else keep the current
        // char for the next line (`cmp r7,#0; moveq r7,r4` `@0x1983c4`).
        // Undo on `*r7` (`@0x19845c`): `\x07` resets this line's end
        // fill; `o` (0x6f) resets end outline — the latter fires when
        // wrapping at a literal `o` with no tag pending (engine quirk;
        // unobservable in shipped strings: no `\x0c` in the corpus).
        // `*r7==0x0c` matches neither rule: no `\x0c` rewind undo.
        const rewind = rewriteOverflowCursor(st, b);
        if (rewind >= 0) cursor = rewind;
        break;
      }
      width += w;
      if (checksOverflow) st.pending = null;
      cursor += len;
    }
    const lineEnd = lfBreak ? cursor - 1 : cursor;
    if (lineEnd === start && cursor === start) {
      // Zero-progress wrap (one char wider than the box): the engine
      // returns a NULL line (layout stalls); fail closed by name.
      fail('dialogue/wrap-stall', `byte ${bytes[start]} wider than maxWidth ${maxWidth}`);
    }
    lines.push({ start, end: lineEnd, fill: lineFill, outline: lineOutline, width });
    if (cursor >= end) break;
  }
  return { lines, endFill: st.fill, endOutline: st.outline };
}

/**
 * Strip a laid-out line span to printable bytes (`DrawLineString` buffer
 * rules `@0x19782c`): `\x07`+letter dropped, `\x0b`/`\x08` dropped,
 * `\x0c`..term dropped, `\x0d`X dropped (2), `\t` -> 4 spaces, text kept.
 * @returns a fresh Uint8Array (frozen `paintRoP5Text` input).
 */
export function stripRoP5Line(bytes, start, end, opts = {}) {
  const out = [];
  let p = start;
  while (p < end) {
    const b = bytes[p];
    if (b === ROP5_TAG_ON) {
      p += consumeColorTagOn(bytes, p, end, opts?.patchPolicy).advance;
    } else if (b === ROP5_TAG_ALIGN) {
      p = Math.min(p + 2, end);
    } else if (b === ROP5_TAG_SKIP) {
      p = endTagRoP5(bytes, p + 1, end);
    } else if (b === ROP5_TAG_OFF || b === ROP5_TAG_END8) {
      p += 1;
    } else if (b === ROP5_TAG_TAB) {
      out.push(0x20, 0x20, 0x20, 0x20);
      p += 1;
    } else {
      const len = tagStepRoP5(bytes, p, end);
      for (let i = 0; i < len; i += 1) out.push(bytes[p + i]);
      p += len;
    }
  }
  return Uint8Array.from(out);
}

// ---------------------------------------------------------------------------
// print geometry (`ShowPrintWindow` @0x1472cc, `CalcPrintTxtPos` @0x13e8fc)
// ---------------------------------------------------------------------------

/** `IsUseSmallUi` @0x18135a: W<960 or H<640. 960x640 itself is BIG. */
export function isRoP5SmallUi(viewW, viewH) {
  return viewW < 960 || viewH < 640;
}

/** Text-width margins (`subs #0x32` S/Na, `subs #0x50` B, `@0x1473f8`). */
export const ROP5_PRINT_MARGIN = Object.freeze({ S: 50, B: 80, NA: 50 });

/**
 * TalkBox panels from the form wiring (gameui idx 1/5/6; regs proven in
 * K-scene §7). `panel` = the wired rect; `origin` = its absolute origin
 * (panel-local text coords add this; nesting already folded in).
 */
export const ROP5_TALKBOX = Object.freeze({
  S: Object.freeze({
    small: Object.freeze({ panel: Object.freeze({ x: 78, y: 34, w: 832, h: 87 }), origin: Object.freeze({ x: 78, y: 34 }), reg: 33 }),
    big: Object.freeze({ panel: Object.freeze({ x: 78, y: 50, w: 832, h: 117 }), origin: Object.freeze({ x: 78, y: 50 }), reg: 32 }),
  }),
  B: Object.freeze({
    panel: Object.freeze({ x: 78, y: 87, w: 832, h: 510 }),
    origin: Object.freeze({ x: 78, y: 87 }),
    reg: 17,
  }),
  NA: Object.freeze({
    panel: Object.freeze({ x: 0, y: 0, w: 960, h: 640 }),
    origin: Object.freeze({ x: 0, y: 0 }),
    reg: 0,
  }),
});

/** Canonicalize print form name (`'S'`, `'B'`, or `'NA'`; accepts `'Na'`/`'na'`). */
export function normalizeRoP5PrintForm(form) {
  if (typeof form !== 'string') fail('dialogue/bad-form', `print form ${form}`);
  const key = form.toUpperCase();
  if (key === 'S' || key === 'B' || key === 'NA') return key;
  fail('dialogue/bad-form', `print form ${form}`);
}

// ---------------------------------------------------------------------------
// TalkS corner controls (`1_1.bin` regs 56..59): native rects, press art
// ---------------------------------------------------------------------------

/**
 * Native TalkS control sprites (`Sprite 5` rest/pressed pairs from
 * `1_1.bin`; rest data indices are the shipped idle frames, pressed is the
 * adjacent `0x2008001` control state). auto/backlog carry their touch regs
 * (58/59); skip's rest sprite is reg 8 (`5:18` rest / `5:21` pressed — never
 * `5:19`, the close/appear animation frame).
 */
export const ROP5_TALK_BUTTONS = Object.freeze({
  auto: Object.freeze({
    label: '자동', reg: 58,
    rest: Object.freeze({ setNo: 5, dataIdx: 39 }),
    pressed: Object.freeze({ setNo: 5, dataIdx: 42 }),
  }),
  backlog: Object.freeze({
    label: '지난글', reg: 59,
    rest: Object.freeze({ setNo: 5, dataIdx: 43 }),
    pressed: Object.freeze({ setNo: 5, dataIdx: 46 }),
  }),
  skip: Object.freeze({
    label: '건너뛰기', reg: 8,
    rest: Object.freeze({ setNo: 5, dataIdx: 18 }),
    pressed: Object.freeze({ setNo: 5, dataIdx: 21 }),
  }),
});

/** Height of the skip sprite (`1_1.bin` regs 8..11) and the mid chips (37). */
export const ROP5_TALK_SKIP_SIZE = Object.freeze({ w: 116, h: 49 });
export const ROP5_TALK_CHIP_SIZE = Object.freeze({ w: 177, h: 37 });

function talkSurface(surface) {
  const w = Number.isFinite(surface?.width) && surface.width > 0 ? surface.width : 960;
  const h = Number.isFinite(surface?.height) && surface.height > 0 ? surface.height : 640;
  return { w, h };
}

/**
 * Anchored TalkS control rect on a live surface. `skip` sits flush at the
 * native `1_1.bin` anchor (`x = W - 116`, `y = H - 57`; `844,583` on
 * 960x640) with no invented right margin.
 * @param {'auto'|'backlog'|'skip'} name
 */
export function rop5TalkButtonRect(name, surface = null) {
  if (!ROP5_TALK_BUTTONS[name]) fail('dialogue/talk-button', `unknown TalkS control ${name}`);
  const { w, h } = talkSurface(surface);
  if (name === 'auto') {
    return Object.freeze({ x: Math.max(0, Math.round(w / 2) - 33), y: Math.max(0, h - 37), w: ROP5_TALK_CHIP_SIZE.w, h: ROP5_TALK_CHIP_SIZE.h });
  }
  if (name === 'backlog') {
    return Object.freeze({ x: Math.max(0, Math.round(w / 2) + 145), y: Math.max(0, h - 37), w: ROP5_TALK_CHIP_SIZE.w, h: ROP5_TALK_CHIP_SIZE.h });
  }
  return Object.freeze({
    x: Math.max(0, w - 116),
    y: Math.max(0, h - 57),
    w: ROP5_TALK_SKIP_SIZE.w,
    h: ROP5_TALK_SKIP_SIZE.h,
  });
}

/** Pressed/rest sprite reference for a TalkS control. */
export function rop5TalkButtonArt(name, pressed = false) {
  const spec = ROP5_TALK_BUTTONS[name];
  if (!spec) fail('dialogue/talk-button', `unknown TalkS control ${name}`);
  return pressed ? spec.pressed : spec.rest;
}

/** TalkS voice panel (`1_1.bin` reg 57, anchored top-left 86x85 on 960x640). */
export const ROP5_TALK_VOICE_RECT = Object.freeze({ x: 0, y: 0, w: 86, h: 85, reg: 57 });

/** Voice replay hitbox (`_pnlTouchVoice__OnKeypress`): the reg-57 rect, clipped to the surface. */
export function rop5TalkVoiceRect(surface = null) {
  const { w, h } = talkSurface(surface);
  return Object.freeze({
    x: 0, y: 0,
    w: Math.min(ROP5_TALK_VOICE_RECT.w, w),
    h: Math.min(ROP5_TALK_VOICE_RECT.h, h),
  });
}

/** Native TalkS VoiceMark anchors from `1_1.bin` regs 41..43 (big) / 44..46
 * (small): `Sprite 5` action 34 idle, 35 playing, 36 pressed, anchored at
 * `x=51` with bottom offsets 188 / 168 on the 640 design height. */
const ROP5_TALK_VOICE_MARK_ANCHOR = Object.freeze({
  x: 51,
  bigBottom: 188,
  smallBottom: 168,
  data: Object.freeze({ idle: 34, playing: 35, pressed: 36 }),
});

function rop5TalkVoiceMarkPoint(surface) {
  const { w, h } = talkSurface(surface);
  const small = isRoP5SmallUi(w, h);
  const bottom = small ? ROP5_TALK_VOICE_MARK_ANCHOR.smallBottom : ROP5_TALK_VOICE_MARK_ANCHOR.bigBottom;
  return {
    x: Math.max(0, Math.min(ROP5_TALK_VOICE_MARK_ANCHOR.x, Math.floor(w))),
    y: Math.max(0, Math.round(h - bottom)),
  };
}

/**
 * DrawVoiceMark indicator paint op (voiceMark stage @0x1516aa): present only
 * while the mounted line carries a voice (`print.voice >= 0`). Uses the native
 * `Sprite 5` VoiceMark cut from Form 2 TalkS (34 idle / 35 playing / 36 held)
 * at the native anchored coordinates; the replay hit rect stays reg 57.
 */
export function rop5TalkVoiceMarkOp(voice, surface = null, opts = {}) {
  if (!Number.isInteger(voice) || voice < 0) return null;
  const options = opts ?? {};
  const point = rop5TalkVoiceMarkPoint(surface);
  const data = ROP5_TALK_VOICE_MARK_ANCHOR.data;
  const dataIdx = options.pressed ? data.pressed : (options.playing ? data.playing : data.idle);
  const sprite = Object.freeze({
    setNo: 5,
    dataIdx,
    cutIdx: options.cutIdx ?? 0,
  });
  return Object.freeze({
    stage: 'voiceMark',
    role: 'voice-mark',
    kind: 'sprite',
    x: point.x,
    y: point.y,
    sprite,
  });
}

/** True when (x, y) lands in the voice replay hitbox. */
export function rop5TalkVoiceHit(voice, surface, x, y) {
  if (!Number.isInteger(voice) || voice < 0) return false;
  const r = rop5TalkVoiceRect(surface);
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/**
 * Pointer-down press tracker for TalkS corner controls (`P5-UI-11`).
 * `captured` survives pointer moves; `pressed` is the live highlight and
 * clears when the pointer leaves the captured control. Phase names match the
 * play-loop touch records (`press` / `moved` / `release` / `cancelled`).
 */
export function createRoP5TalkPressTracker() {
  return { captured: null, pressed: null };
}

/** Advance the TalkS press tracker one pointer record. */
export function rop5TalkPressStep(tracker, phase, name = null) {
  if (!tracker) fail('dialogue/talk-press', 'tracker required');
  const valid = Object.prototype.hasOwnProperty.call(ROP5_TALK_BUTTONS, name);
  let released = null;
  if (phase === 'press') {
    tracker.captured = valid ? name : null;
    tracker.pressed = tracker.captured;
  } else if (phase === 'moved') {
    tracker.pressed = valid && tracker.captured === name ? name : null;
  } else if (phase === 'release' || phase === 'cancelled') {
    released = tracker.pressed;
    tracker.pressed = null;
    tracker.captured = null;
  }
  return Object.freeze({
    pressed: tracker.pressed,
    active: tracker.pressed !== null,
    released,
    captured: tracker.captured,
  });
}

/** Active highlight style while a TalkS control is held (tint + inner ring). */
export const ROP5_TALK_PRESS_STYLE = Object.freeze({
  tint: 0x4cc2ff,
  alpha: 0.14,
  ring: 0x8fd8ff,
  ringAlpha: 0.82,
  inset: 1,
});

/**
 * Paint op for the held TalkS control: a soft tint over the exact button rect
 * plus a bright inner ring, so pointer-down is visible even when the pressed
 * sprite frame is unavailable.
 */
export function rop5TalkPressOp(name, surface = null) {
  const r = rop5TalkButtonRect(name, surface);
  return Object.freeze({
    kind: 'rect',
    stage: 'uiOverlay',
    role: `talk-press-${name}`,
    el: Object.freeze({
      color: ROP5_TALK_PRESS_STYLE.tint,
      alpha: ROP5_TALK_PRESS_STYLE.alpha,
      box: Object.freeze({ x: r.x, y: r.y, w: r.w, h: r.h }),
    }),
    ring: Object.freeze({
      color: ROP5_TALK_PRESS_STYLE.ring,
      alpha: ROP5_TALK_PRESS_STYLE.ringAlpha,
      box: Object.freeze({
        x: r.x + ROP5_TALK_PRESS_STYLE.inset,
        y: r.y + ROP5_TALK_PRESS_STYLE.inset,
        w: Math.max(0, r.w - ROP5_TALK_PRESS_STYLE.inset * 2),
        h: Math.max(0, r.h - ROP5_TALK_PRESS_STYLE.inset * 2),
      }),
    }),
  });
}

/** Named horizontal text alignments supported by `op64` alongside numeric modes `0..8`. */
export const ROP5_PRINT_ALIGN_MODES = Object.freeze({ left: 0, right: 3, center: 6 });

/** Normalize `op64` text alignment (`0..8` integer or `'left'`/`'center'`/`'right'`). */
export function normalizeRoP5PrintAlign(mode) {
  if (typeof mode === 'string') {
    const mapped = ROP5_PRINT_ALIGN_MODES[mode.toLowerCase()];
    if (mapped !== undefined) return mapped;
    fail('dialogue/print-mode', `mode ${mode} is not a valid align`);
  }
  return mode;
}

/**
 * Panel-local text box for a print type (`@0x1473d2`): x/y = panel origin
 * (local 0,0), w = panel.w − margin, h = panel.h.
 * `form` = 'S' | 'B' | 'NA' (case-insensitive for 'NA'/'Na'); `uiSize` = 'small' | 'big' (S only).
 */
export function printTextBox(form, uiSize = 'big') {
  const key = normalizeRoP5PrintForm(form);
  const t = ROP5_TALKBOX[key];
  const box = key === 'S' ? t[uiSize] : t;
  if (!box || !box.panel) fail('dialogue/bad-form', `print form ${form}/${uiSize}`);
  return {
    x: 0,
    y: 0,
    w: box.panel.w - ROP5_PRINT_MARGIN[key],
    h: box.panel.h,
    origin: box.origin,
    reg: box.reg,
  };
}

/**
 * The 3x3 print anchor grid (`CalcPrintTxtPos` @0x13e8fc). mode = xGroup*3
 * + yGroup (or `'left'`/`'right'`/`'center'` -> `0`/`3`/`6`);
 * x: {0,1,2}->(1,0) {3,4,5}->(4,W) {6,7,8}->(2,W>>1);
 * y: {0,3,6}->(8,0) {1,4,7}->(0x10,H>>1) {2,5,8}->(0x20,H-50).
 * @returns `{x, y, align}` panel-local, or `null` when mode is outside
 * 0..8 (the engine keeps STALE values — see `applyPrintMode`).
 */
export function printAnchorFor(mode, w, h) {
  const m = normalizeRoP5PrintAlign(mode);
  if (!Number.isInteger(m) || m < 0) {
    fail('dialogue/print-mode', `mode ${mode} is not a u16`);
  }
  if (m > 8) return null;
  const bit = 1 << m;
  let ax;
  let x;
  if ((bit & 0x1c0) !== 0) {
    ax = 2;
    x = w >> 1;
  } else if ((bit & 0x38) !== 0) {
    ax = 4;
    x = w;
  } else {
    ax = 1;
    x = 0;
  }
  let ay;
  let y;
  if ((bit & 0x124) !== 0) {
    ay = 0x20;
    y = h - 50;
  } else if ((bit & 0x92) !== 0) {
    ay = 0x10;
    y = h >> 1;
  } else {
    ay = 8;
    y = 0;
  }
  return { x, y, align: ax | ay };
}

/**
 * Engine-exact print-mode application: mode 0..8 sets the anchor, any
 * other u16 keeps the state's stale values (`@0x13e900` unsigned `> 8`).
 */
export function applyPrintMode(state, mode, w, h) {
  const a = printAnchorFor(mode, w, h);
  if (a === null) return state;
  return { ...state, anchorX: a.x, anchorY: a.y, align: a.align };
}

// ---------------------------------------------------------------------------
// box kind (`ShowPrintWindow` type switch @0x1473ba..@0x1474ee)
// ---------------------------------------------------------------------------

/**
 * Print-box kind from the print type s8[event+0x14] (loaded `ldrsb [r4,#0x14]`
 * `@0x1473ba`; ARM32 `ShowPrintWindow @0x1473ba..@0x1474ee`:
 * `{0, 4} -> 'S'` (`TalkS`), `{1, 3} -> 'B'` (`TalkB`), `2 -> 'NA'` (`TalkNa`)).
 * Any other value has no shipped handler -> named refusal.
 */
export function boxKindForPrintType(type) {
  if (type === 0 || type === 4) return 'S';
  if (type === 1 || type === 3) return 'B';
  if (type === 2) return 'NA';
  fail('dialogue/print-type', `type ${type} has no box form (only 0/1/2/3/4 ship)`);
}

// ---------------------------------------------------------------------------
// speaker names (`AddCharName` @0x142e10, `DrawNameTag` @0x142678)
// ---------------------------------------------------------------------------

/**
 * Name colours (`SetCurFontInOutColor` @0x181ad8; literals @0x142720/24/28):
 * main speaker (id%100 == mainChar) vs everyone else.
 */
export const ROP5_NAME_COLORS = Object.freeze({
  main: Object.freeze({ fill: 0xff14b5e3, outline: 0xff000000 }),
  other: Object.freeze({ fill: 0xff748790, outline: 0xff182535 }),
});

/** Display CSS colours for `DrawNameTag` (native little-endian 0xAABBGGRR words). */
export const ROP5_NAME_CSS_COLORS = Object.freeze({
  main: Object.freeze({ fill: '#e3b514', outline: '#000000' }),
  other: Object.freeze({ fill: '#908774', outline: '#352518' }),
});

/** Name text draws panel-local (0,0), align 9 (L|T), w = plate W. */
export const ROP5_NAME_ALIGN = 9;
/** Right NameBox text alignment (`_pnlRightName_B/S__OnDraw @0x14274c`): Right|Top. */
export const ROP5_NAME_ALIGN_RIGHT = 12;

/**
 * Name plates from the TalkS wiring (`1_1.bin` anchored on 960x640; TalkB/TalkNa have none).
 * `panel` = authored relative to parent; `abs` = native anchored screen coordinates (`fnUiAdjustAreaByAnchor`).
 */
export const ROP5_NAME_PLATE = Object.freeze({
  S: Object.freeze({
    small: Object.freeze({
      L: Object.freeze({ panel: Object.freeze({ x: 19, y: 28, w: 186, h: 46 }), abs: Object.freeze({ x: 19, y: 466, w: 186, h: 46 }), reg: 21, side: 'L', align: 9, textX: 19 }),
      R: Object.freeze({ panel: Object.freeze({ x: 19, y: 28, w: 186, h: 46 }), abs: Object.freeze({ x: 755, y: 466, w: 186, h: 46 }), reg: 31, side: 'R', align: 12, textX: 941 }),
    }),
    big: Object.freeze({
      L: Object.freeze({ panel: Object.freeze({ x: 19, y: 48, w: 186, h: 46 }), abs: Object.freeze({ x: 19, y: 411, w: 186, h: 46 }), reg: 16, side: 'L', align: 9, textX: 19 }),
      R: Object.freeze({ panel: Object.freeze({ x: 19, y: 48, w: 186, h: 46 }), abs: Object.freeze({ x: 755, y: 411, w: 186, h: 46 }), reg: 26, side: 'R', align: 12, textX: 941 }),
    }),
  }),
});

/** Anchored TalkS NamePlate rectangle on `(viewW, viewH)` matching `1_1.bin` regs `16/21/26/31`. */
export function namePlateRectFor(side = 'L', uiSize = null, viewW = 960, viewH = 640) {
  const size = uiSize ?? (isRoP5SmallUi(viewW, viewH) ? 'small' : 'big');
  const w = 186;
  const h = 46;
  const x = side === 'R' ? viewW - 205 : 19;
  const y = size === 'small' ? viewH - 174 : viewH - 229;
  return Object.freeze({ x, y, w, h });
}

/** CHARACTER row count (53x52 sheet): speaker ids 0..52 index rows. */
export const ROP5_CHARACTER_ROWS = 53;

/** Fixed-name sheet/row for speaker > 99 (set39 row 48, `[set39]+0xc0`). */
export const ROP5_FIXED_NAME = Object.freeze({ sheet: 39, row: 48 });

/**
 * Resolve a speaker id to a name reference (`DrawNameTag` `@0x1426d6`):
 * -1 -> `{kind:'none'}` (skipped); 0..52 -> CHARACTER row (slot 1);
 * >99 -> fixed set39r48; 53..99 and <-1 throw (engine reads OOB — the
 * corpus never ships them: min -1, hole 53..99 empty).
 * `palette` = 'main' when (speaker%100 === mainChar) — the `%` applies
 * to the FULL id (`idivmod(id,100)` `@0x14269e`).
 */
function speakerMainChar(opts = {}) {
  const raw = opts.mainCharId ?? opts.mainChar ?? 1;
  return Number.isInteger(raw) ? raw : 1;
}

function speakerIsMain(speaker, mainChar) {
  return (speaker % 100) === (mainChar % 100);
}

/** CSS name-tag palette for a speaker (`DrawNameTag @0x142678`). */
export function resolveRoP5NameColors(speakerId, opts = {}) {
  const eq = speakerIsMain(speakerId, speakerMainChar(opts));
  return Object.freeze({
    eq,
    palette: eq ? 'main' : 'other',
    ...(eq ? ROP5_NAME_CSS_COLORS.main : ROP5_NAME_CSS_COLORS.other),
  });
}

/** Right/left name-box text anchor (`_pnlRightName_*__OnDraw @0x14274c`). */
export function rop5NamePlateAnchor(side = 'L', plate = {}) {
  const right = side === 'R';
  const w = Number.isFinite(plate?.w) ? plate.w : 186;
  let absX = 19;
  if (Number.isFinite(plate?.absX)) absX = plate.absX;
  else if (Number.isFinite(plate?.abs?.x)) absX = plate.abs.x;
  else if (Number.isFinite(plate?.x)) absX = plate.x;
  return Object.freeze({
    align: right ? ROP5_NAME_ALIGN_RIGHT : ROP5_NAME_ALIGN,
    x: right ? absX + w : absX,
  });
}

export function resolveRoP5Speaker(speaker, opts = {}) {
  if (!Number.isInteger(speaker)) fail('dialogue/speaker-oob', `speaker ${speaker}`);
  const mainChar = speakerMainChar(opts);
  if (speaker === -1) return { kind: 'none' };
  const isMain = speakerIsMain(speaker, mainChar);
  if (speaker >= 0 && speaker < ROP5_CHARACTER_ROWS) {
    return {
      kind: 'character',
      row: speaker,
      nameRef: { sheet: 'CHARACTER', row: speaker, slot: 1 },
      palette: isMain ? 'main' : 'other',
    };
  }
  if (speaker > 99) {
    return {
      kind: 'fixed',
      nameRef: { sheet: ROP5_FIXED_NAME.sheet, row: ROP5_FIXED_NAME.row },
      palette: isMain ? 'main' : 'other',
    };
  }
  fail('dialogue/speaker-oob', `speaker ${speaker} (hole 53..99 / <-1)`);
}

/** Continue-marker x-offset: `adds r3,#5` `@0x13ebc0`. */
export const ROP5_MARKER_DX = 5;

/**
 * Continue-marker pose (`DrawPrintText` `@0x13ebb4`): x = typing endX
 * ([EFont+0x3c]), y = revealed height + 5 ([EFont+0x38]+5), panel-local.
 * Shown iff typing ended AND the marker sprite exists. It animates via
 * its own cuts (`Draw` mode 1 -> `NextCut` @0x192976 every frame).
 */
export function markerPoseRoP5(endX, height) {
  return { x: endX, y: height + ROP5_MARKER_DX };
}

// ---------------------------------------------------------------------------
// typewriter (`EFont::DrawTypingString` @0x182068, `IsPrintTextTypingEnd`)
// ---------------------------------------------------------------------------

/** Default reveal step px/tick (`SetTypingPixel(10)` from `PrintTextStart`). */
export const ROP5_REVEAL_STEP_DEFAULT = 10;

/** Per-line step switch on [tag+0x5c] (`@0x18215e`); else the step keeps. */
export const ROP5_REVEAL_MODE_STEPS = Object.freeze([3, 10, 30]);

/** Typing-line cap (the 10 started flags @EFont+0x2c, `SetTyping`). */
export const ROP5_TYPE_MAX_LINES = 10;

/**
 * Create a reveal state. `widths`/`xs` = per-line px/positions (all lines);
 * `first`/`max` = first visible line + visible count; `mode` = [tag+0x5c]
 * (TagVarInit defaults 1); `step` = current px/tick (default 10).
 */
export function createRoP5Typewriter(opts) {
  const widths = opts.widths ?? fail('dialogue/typewriter', 'widths required');
  const xs = opts.xs ?? widths.map(() => 0);
  if (xs.length !== widths.length) fail('dialogue/typewriter', 'xs/widths length');
  return {
    widths: [...widths],
    xs: [...xs],
    first: opts.first ?? 0,
    max: opts.max ?? ROP5_TYPE_MAX_LINES,
    mode: opts.mode ?? 1,
    step: opts.step ?? ROP5_REVEAL_STEP_DEFAULT,
    current: opts.first ?? 0,
    revealed: 0,
    cursorX: 0,
  };
}

/**
 * Advance one frame (`@0x182158` + `@0x182208`): set the step from the
 * mode (0->3, 1->10, 2->30, else keep), add it unless `hold`
 * (u8[EFont+0x37] = BackLog form present), then complete every line the
 * reveal covers (cursorX = completed endX, next line restarts at 0).
 * The last line stays current once covered (no `SkipLine` advance).
 * Mutates and returns `st`.
 */
export function tickRoP5Typewriter(st, opts = {}) {
  if (st.mode === 0) st.step = ROP5_REVEAL_MODE_STEPS[0];
  else if (st.mode === 1) st.step = ROP5_REVEAL_MODE_STEPS[1];
  else if (st.mode === 2) st.step = ROP5_REVEAL_MODE_STEPS[2];
  if (!opts.hold) st.revealed += st.step;
  for (;;) {
    const w = st.widths[st.current];
    if (w === undefined || st.revealed < w) break;
    st.cursorX = st.xs[st.current] + w;
    if (st.current + 1 < st.widths.length) {
      st.current += 1;
      st.revealed = 0;
    } else {
      break;
    }
  }
  return st;
}

/**
 * `IsPrintTextTypingEnd` @0x1823b8: current >= total, or >= first+max,
 * or revealed >= current width.
 */
export function isRoP5TypingEnd(st) {
  if (st.current >= st.widths.length) return true;
  if (st.current >= st.first + st.max) return true;
  return st.revealed >= (st.widths[st.current] ?? 0);
}

/**
 * Per-line reveal clip (`@0x182182`/`@0x182194`): done lines full, the
 * current line min(revealed, width), future lines 0 (not drawn).
 */
export function typewriterLineClip(st, idx) {
  if (idx < st.current) return st.widths[idx] ?? 0;
  if (idx > st.current) return 0;
  return Math.min(st.revealed, st.widths[idx] ?? 0);
}

// ---------------------------------------------------------------------------
// choice lists (`SetSelect*` @0x147534/@0x140470/@0x140478, `SelectAns`)
// ---------------------------------------------------------------------------

/** Select modes: 0 = two answers, 1 = three (only these ship). */
export const ROP5_SELECT_TWO = 0;
export const ROP5_SELECT_THREE = 1;

/** Answer colours (`DrawSelectAns` pool @0x1406e8..@0x1406fc). */
export const ROP5_CHOICE_COLORS = Object.freeze({
  selected: Object.freeze({ fill: 0xffc1f3ff, outline: 0xff06286b }),
  first: Object.freeze({ fill: 0xff5f5f5f, outline: 0xff121928 }),
  rest: Object.freeze({ fill: 0xff2664c7, outline: 0xff0f1428 }),
});

/** Answer text align: H-centre|V-centre (`movs r3,#0x12` `@0x1406cc`). */
export const ROP5_CHOICE_ALIGN = 0x12;

/** Confirm/deny UI sounds (`SelectAns` @0x144b40). */
export const ROP5_CHOICE_SOUND_CONFIRM = 7;
export const ROP5_CHOICE_SOUND_DENIED = 6;

/**
 * Choice rows from the Select wirings (gameui idx 17/18). `touch` = the
 * hit rects (absolute, nesting folded); `text` = the answer-text panels
 * (panel-local layout at (W>>1,H>>1), align 0x12).
 */
export const ROP5_CHOICE_ROWS = Object.freeze({
  two: Object.freeze([
    Object.freeze({ touch: Object.freeze({ x: -159, y: -155, w: 1280, h: 65 }), text: Object.freeze({ x: -159, y: -149, w: 1280, h: 57 }) }),
    Object.freeze({ touch: Object.freeze({ x: -159, y: -66, w: 1280, h: 65 }), text: Object.freeze({ x: -159, y: -63, w: 1280, h: 57 }) }),
  ]),
  three: Object.freeze([
    Object.freeze({ touch: Object.freeze({ x: -159, y: -169, w: 1280, h: 65 }), text: Object.freeze({ x: -159, y: -169, w: 1280, h: 57 }) }),
    Object.freeze({ touch: Object.freeze({ x: -159, y: -90, w: 1280, h: 65 }), text: Object.freeze({ x: -159, y: -88, w: 1280, h: 57 }) }),
    Object.freeze({ touch: Object.freeze({ x: -159, y: -11, w: 1280, h: 65 }), text: Object.freeze({ x: -159, y: -7, w: 1280, h: 57 }) }),
  ]),
});

/** Form 18 (`cBaseFormSelectTwo`) id word. */
export const ROP5_FORM_SELECT_TWO = 18;
/** Form 19 (`cBaseFormSelectThree`) id word. */
export const ROP5_FORM_SELECT_THREE = 19;

/**
 * SelectTwo form 18 wiring (`cBaseFormSelectTwo::OnConstruct` thunks
 * 0x102d04..0x102d7c; driver `cFormSelectTwo`). Reg 62 `_pnlInfoBut`
 * ACT opens the event-info pause (flags +0x19d/+0x19e, ETimerPause,
 * sound 72 @0x1444e0); regs 63/64 are the intuition buttons.
 */
export const SELECT_TWO_WIRING = Object.freeze([
  Object.freeze({ reg: 6, ev: 3, panel: 'pnlAns0Text', code: 0x102d04 }),
  Object.freeze({ reg: 13, ev: 3, panel: 'pnlAns1Text', code: 0x102d10 }),
  Object.freeze({ reg: 26, ev: 3, panel: 'pnlTalkBox_B', code: 0x102d1c }),
  Object.freeze({ reg: 27, ev: 3, panel: 'pnlTalkBox_S', code: 0x102d28 }),
  Object.freeze({ reg: 31, ev: 3, panel: 'pnlTimerNum', code: 0x102d34 }),
  Object.freeze({ reg: 36, ev: 3, panel: 'pnlIntuitionItem_Count', code: 0x102d40 }),
  Object.freeze({ reg: 60, ev: 1, panel: 'pnlTouchAns0', code: 0x102d4c }),
  Object.freeze({ reg: 61, ev: 1, panel: 'pnlTouchAns1', code: 0x102d58 }),
  Object.freeze({ reg: 62, ev: 1, panel: 'pnlInfoBut', code: 0x102d64 }),
  Object.freeze({ reg: 63, ev: 1, panel: 'pnlTouch_IntuitionBtn1', code: 0x102d70 }),
  Object.freeze({ reg: 64, ev: 1, panel: 'pnlTouch_IntuitionBtn2', code: 0x102d7c }),
]);

/**
 * SelectThree form 19 wiring (`cBaseFormSelectThree::OnConstruct` thunks
 * 0x102eb8..0x102f54; driver `cFormSelectThree`). Reg 80 `_pnlInfoBut`
 * mirrors form 18 (+0x1e5/+0x1e8, sound 72 @0x1452cc).
 */
export const SELECT_THREE_WIRING = Object.freeze([
  Object.freeze({ reg: 7, ev: 3, panel: 'pnlAns0Text', code: 0x102eb8 }),
  Object.freeze({ reg: 14, ev: 3, panel: 'pnlAns1Text', code: 0x102ec4 }),
  Object.freeze({ reg: 21, ev: 3, panel: 'pnlAns2Text', code: 0x102ed0 }),
  Object.freeze({ reg: 34, ev: 3, panel: 'pnlTalkBox_B', code: 0x102edc }),
  Object.freeze({ reg: 35, ev: 3, panel: 'pnlTalkBox_S', code: 0x102ee8 }),
  Object.freeze({ reg: 39, ev: 3, panel: 'pnlTimerNum', code: 0x102ef4 }),
  Object.freeze({ reg: 43, ev: 3, panel: 'pnlIntuitionItem_Count', code: 0x102f00 }),
  Object.freeze({ reg: 77, ev: 1, panel: 'pnlTouchAns0', code: 0x102f0c }),
  Object.freeze({ reg: 78, ev: 1, panel: 'pnlTouchAns1', code: 0x102f18 }),
  Object.freeze({ reg: 79, ev: 1, panel: 'pnlTouchAns2', code: 0x102f24 }),
  Object.freeze({ reg: 80, ev: 1, panel: 'pnlInfoBut', code: 0x102f30 }),
  Object.freeze({ reg: 81, ev: 1, panel: 'pnlTouch_IntuitionBtn1', code: 0x102f3c }),
  Object.freeze({ reg: 82, ev: 1, panel: 'pnlTouch_IntuitionBtn2', code: 0x102f48 }),
  Object.freeze({ reg: 83, ev: 1, panel: 'pnlTouch_IntuitionBtn3', code: 0x102f54 }),
]);

/** Native `_pnlInfoBut` touch rect: Form 18 reg 62 / Form 19 reg 80 (`1_17.bin`/`1_18.bin`, both {0,0,160,80}). */
export const ROP5_CHOICE_INFO_RECT = Object.freeze({ x: 0, y: 0, w: 160, h: 80 });

/** The native info-button rect for a select mode (mode 0 = two answers, 1 = three). */
export function rop5ChoiceInfoRect(_mode) {
  return ROP5_CHOICE_INFO_RECT;
}

/** Wiring table for the select forms (18/19). */
export function rop5SelectWiringFor(formId) {
  if (formId === ROP5_FORM_SELECT_TWO) return SELECT_TWO_WIRING;
  if (formId === ROP5_FORM_SELECT_THREE) return SELECT_THREE_WIRING;
  return null;
}

/**
 * Create a choice state (`SetSelectStart` + Q + answers).
 * `timerSec` <= 0 -> no timer (`ble` `@0x147548`); else `timerMs`.
 * `a5` ([0x100]) is carried opaque (`UNKNOWN_SELECT_A5`).
 */
export function createRoP5Choice(opts) {
  const mode = opts.mode;
  if (mode !== ROP5_SELECT_TWO && mode !== ROP5_SELECT_THREE) {
    fail('dialogue/choice-mode', `mode ${mode} (only 0/1 ship)`);
  }
  const answers = opts.answers ?? fail('dialogue/choice-count', 'answers required');
  if (answers.length !== mode + 2) {
    fail('dialogue/choice-count', `mode ${mode} needs ${mode + 2}, got ${answers.length}`);
  }
  const timerSec = opts.timerSec ?? -1;
  return {
    kind: opts.kind ?? 0,
    mode,
    timerMs: timerSec > 0 ? timerSec * 1000 : null,
    defaultBranch: opts.defaultBranch ?? -1,
    a5: opts.a5 ?? -1,
    question: opts.question ?? null,
    answers: answers.map((a) => ({ text: a.text, branch: a.branch })),
    selection: -1,
    confirmed: false,
    locked: opts.locked ?? false,
  };
}

/**
 * Confirm an answer (`SelectAns` @0x144b40): locked -> noop; hidden row
 * (panel bit15) -> denied + sound 6; else select + sound 7.
 * @returns `{ok, branch?, sound?, denied?}` (branch feeds `RunSelectEvent`).
 */
export function confirmRoP5Choice(st, index, opts = {}) {
  if (st.locked) return { ok: false, denied: 'locked' };
  if (!Number.isInteger(index) || index < 0 || index >= st.answers.length) {
    fail('dialogue/choice-index', `index ${index}`);
  }
  // A row whose answer was never set (empty text / visible:false) keeps
  // its panel hidden (bit15), so confirming it is the denied SelectAns.
  const answer = st.answers[index];
  if (opts.rowVisible === false || answer?.visible === false
    || typeof answer?.text !== 'string' || answer.text.length === 0) {
    return { ok: false, denied: 'hidden', sound: ROP5_CHOICE_SOUND_DENIED };
  }
  st.selection = index;
  st.confirmed = true;
  return { ok: true, branch: st.answers[index].branch, sound: ROP5_CHOICE_SOUND_CONFIRM };
}

/** Timeout path (`RunSelectEvent` with [0x121] == -1 -> [0xfc]). */
export function timeoutRoP5Choice(st) {
  return { branch: st.defaultBranch };
}

/**
 * Row hit-test (`[X,X+W) x [Y,Y+H)` @0x19f823 — same rule as frozen
 * `beenHit`; kept rect-local here and equivalence-tested against it).
 * @returns the row index or -1.
 */
export function hitTestRoP5Choice(rows, x, y) {
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i].touch ?? rows[i];
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i;
  }
  return -1;
}

// ---------------------------------------------------------------------------
// choice placement (P5-X): the authored band -> the input reducer's space
// ---------------------------------------------------------------------------

/**
 * Authored touch-row band extents per select mode, from the SHIPPED row
 * rects above (`ROP5_CHOICE_ROWS`, gameui `1_17.bin`/`1_18.bin` touch-row
 * panels — K-scene §7 rects re-read from the blobs this round; F-ui §4
 * pre-order bit0 census). The band is 1280 wide with centre x=481 — the
 * 960-design centre is 480, so the row band was authored centred on the
 * design (1 px slop in the data).
 */
export const ROP5_CHOICE_BANDS = Object.freeze({
  two: Object.freeze({ x0: -159, x1: 1121, y0: -155, y1: -1 }),
  three: Object.freeze({ x0: -159, x1: 1121, y0: -169, y1: 54 }),
});

/**
 * Native placement of the select row band in SURFACE pixels (1 unit == 1 px,
 * Ux==Phy @0x1b0ff8):
 * - `ShowForm<cFormSelectTwo/Three>` (CODE 0x148319/0x148759, `ManageShowForm`
 *   CODE 0x14836d/0x1487ad) runs `SetFormPos` @0x19accc with j=1 (@0x148350-
 *   0x14835a) -> `SetSize(surfW,surfH)` (@0x19acf6 vtable +0x2c = @0x19b25b;
 *   centering halves @0x19ad02/@0x19ad24/@0x19ad0a; element `SetPos` @0x19b249)
 *   -> `cflUiForm::OnResize` @0x19c784 -> `OnParentResize` @0x19c9b8 ->
 *   `fnUiAdjustAreaByAnchor` @0x199e24.
 * - `DrawSelectAns` (CODE @0x14065c, called from TalkBox_B @0x140764 and
 *   TalkBox_S @0x140709; row bands @0x1450fb/@0x1407c1 -> `__cusFirstProc__
 *   OnProcess` @0x1452cd -> `__ChangeState` @0x144ca4) paints inside the
 *   anchored row panels.
 * - Native anchor byte (+0x11) of SelectTwo (`1_17.bin` regs 60/61/6/13) and
 *   SelectThree (`1_18.bin` regs 77/78/79/7/14/21): `0x74` (xStart=1/xEnd=3
 *   horizontal center `truncHalf(W+1-w)`, yStart=1/yEnd=0 `authoredY +
 *   truncHalf(H)`).
 */
export const ROP5_CHOICE_ANCHOR_BYTE = 0x74;

/**
 * Place the shipped choice rows (`ROP5_CHOICE_ROWS`) on a live surface using
 * native `fnUiAdjustAreaByAnchor` @0x199e24 (`ShowForm` j=1 -> `SetFormPos`
 * @0x19accc -> `cflUiForm::OnResize` @0x19c784 -> `OnParentResize` @0x19c9b8)
 * with anchor byte `0x74` from `1_17.bin`/`1_18.bin`.
 *
 * - On all standard viewports (`720x480`, `960x640`, etc.), every anchored row
 *   lands cleanly inside `[0, surfH]` (`960x640`: two-row y=165/254, three-row
 *   y=151/230/309; `720x480`: two-row y=85/174, three-row y=71/150/229) and is
 *   horizontally clipped to `[0, surfW]` (`roP5ClipToSurface`).
 * - On compact viewports where `truncHalf(surfH)` would push the anchored band
 *   above `y=0` or past `surfH` (e.g. `358x239`), the band shifts vertically so
 *   all rows stay touchable without overlap.
 */
export function placeRoP5ChoiceRows(mode, surfW, surfH) {
  if (mode !== ROP5_SELECT_TWO && mode !== ROP5_SELECT_THREE) {
    fail('dialogue/choice-mode', `mode ${mode} (only 0/1 ship)`);
  }
  if (!Number.isInteger(surfW) || !Number.isInteger(surfH) || surfW <= 0 || surfH <= 0) {
    fail('dialogue/placement-surface', `need integer live surface {width,height}, got ${surfW}x${surfH}`);
  }
  const rows = mode === ROP5_SELECT_THREE ? ROP5_CHOICE_ROWS.three : ROP5_CHOICE_ROWS.two;
  const parent = { w: surfW, h: surfH };
  const anchored = rows.map((r) => ({
    touch: roP5AdjustAreaByAnchor(parent, r.touch, ROP5_CHOICE_ANCHOR_BYTE, 0, 0),
    text: roP5AdjustAreaByAnchor(parent, r.text, ROP5_CHOICE_ANCHOR_BYTE, 0, 0),
  }));
  const bandTop = Math.min(...anchored.map((r) => r.touch.y));
  const bandBottom = Math.max(...anchored.map((r) => r.touch.y + r.touch.h));
  const bandH = bandBottom - bandTop;
  let shiftY = 0;
  if (bandTop < 0 || bandBottom > surfH) {
    shiftY = bandH <= surfH ? Math.trunc((surfH - bandH) / 2) - bandTop : -bandTop;
  }
  return anchored.map(({ touch, text }) => {
    const t = roP5ClipToSurface({ ...touch, y: touch.y + shiftY }, surfW, surfH);
    const s = roP5ClipToSurface({ ...text, y: text.y + shiftY }, surfW, surfH);
    return Object.freeze({
      touch: Object.freeze({ x: t.x, y: touch.y + shiftY, w: t.w, h: touch.h }),
      text: Object.freeze({ x: s.x, y: text.y + shiftY, w: s.w, h: text.h }),
    });
  });
}

let choiceSurface = null; // live {width,height} once the play loop mounts (boot)

/** Mount the live surface so `getRoP5ChoiceRows` answers in reducer space. */
export function setRoP5ChoiceSurface(width, height) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    fail('dialogue/placement-surface', `setRoP5ChoiceSurface(${width},${height})`);
  }
  choiceSurface = Object.freeze({ width, height });
  return choiceSurface;
}

/** Test seam only: back to the authored table (surface unknown). */
export function clearRoP5ChoiceSurface() {
  choiceSurface = null;
}

/** The shipped rows in the CURRENT space: authored until a surface mounts. */
export function getRoP5ChoiceRows(mode) {
  return choiceSurface
    ? placeRoP5ChoiceRows(mode, choiceSurface.width, choiceSurface.height)
    : (mode === ROP5_SELECT_THREE ? ROP5_CHOICE_ROWS.three : ROP5_CHOICE_ROWS.two);
}

/**
 * Answer colours (`DrawSelectAns` `@0x14065c..@0x1407b8`):
 * - `rowVisible === false` (`cbz r5`) skips draw -> `null`.
 * - active/pressed (`pressed` or `selected`, ARM32 `[form+0xc4]` param `r2 != 0`) -> `selected`.
 * - idle first-answer switch (`GetSwitchSelectBef`) -> `first`; otherwise -> `rest`.
 */
export function choiceRowColors(opts = {}) {
  if (opts.rowVisible === false) return null;
  if (opts.pressed || opts.selected) return ROP5_CHOICE_COLORS.selected;
  if (opts.firstAns) return ROP5_CHOICE_COLORS.first;
  return ROP5_CHOICE_COLORS.rest;
}

/**
 * Fold the select-op family (op102 start, op103 question, op104 answers,
 * op105 show) into a choice state (`SetSelectStart` @0x147534: kind=s16@8,
 * mode=s8@10, timer=s16@12, default=s16@14, a5=s16@16 -> the frozen
 * `createRoP5Choice`). Answers are capped by mode (`SetSelectA` @0x140478:
 * mode 0 -> 2, mode 1 -> 3); a value becomes the branch. Refuses on an
 * over-full answer list (the engine drops silently; the port fails closed).
 */
export function createRoP5PlayChoice(startEvt, qEvt, answerEvts) {
  if (!startEvt || startEvt.k !== 'select-start') fail('dialogue/choice-events', 'select-start required');
  const mode = startEvt.b;
  const cap = mode + 2;
  if ((answerEvts?.length ?? 0) > cap) fail('dialogue/choice-cap', `${answerEvts.length} > ${cap} (mode ${mode})`);
  return createRoP5Choice({
    kind: startEvt.a,
    mode,
    timerSec: startEvt.c,
    defaultBranch: startEvt.d,
    a5: startEvt.e,
    question: qEvt?.k === 'select-q' ? qEvt.text : null,
    answers: (answerEvts ?? []).map((a) => ({ text: a.text, branch: a.value })),
  });
}

/** ARM32 `ETimer` resume grace (+4000 ms on `ResumeAllTimers` / pause exit). */
export const ROP5_CHOICE_RESUME_GRACE_MS = 4000;

/** Create a pause-aware countdown timer state anchored at `startMs`. */
export function createRoP5ChoiceTimer(startMs = 0) {
  return Object.freeze({
    startMs,
    paused: false,
    pausedAtMs: null,
    pausedMs: 0,
    graceMs: 0,
    resumeCount: 0,
  });
}

/** Freeze a choice countdown timer at `nowMs` (idempotent if already paused). */
export function pauseRoP5ChoiceTimer(timer, nowMs = 0) {
  if (!timer || timer.paused) return timer;
  return Object.freeze({ ...timer, paused: true, pausedAtMs: nowMs });
}

/** Resume a paused choice countdown timer at `nowMs`, accumulating paused duration and `+4000 ms` grace. */
export function resumeRoP5ChoiceTimer(timer, nowMs = 0, graceMs = ROP5_CHOICE_RESUME_GRACE_MS, opts = null) {
  if (!timer || !timer.paused) return timer;
  const span = Math.max(0, nowMs - (timer.pausedAtMs ?? nowMs));
  const nextPausedMs = (timer.pausedMs ?? 0) + span;
  const nextGrace = (timer.graceMs ?? 0) + graceMs;
  const activeElapsed = Math.max(0, nowMs - (timer.startMs ?? 0) - nextPausedMs);
  const cappedGrace = nextGrace > activeElapsed
    && applyRoP5Patch(opts?.patchPolicy, 'ROP5-B14', 'dialogue.capResumeGrace', { nextGrace, activeElapsed })
    ? activeElapsed
    : nextGrace;
  return Object.freeze({
    ...timer,
    paused: false,
    pausedAtMs: null,
    pausedMs: nextPausedMs,
    graceMs: cappedGrace,
    resumeCount: (timer.resumeCount ?? 0) + 1,
  });
}

function choiceTimerField(opts, timerObj, key, fallback) {
  const a = opts ? opts[key] : undefined;
  if (a !== undefined && a !== null) return a;
  const b = timerObj ? timerObj[key] : undefined;
  if (b !== undefined && b !== null) return b;
  return fallback;
}

/**
 * Countdown against the loop clock (`ETimerOn(0, timer*1000)` `@0x140184`).
 * Pause-aware: while `paused` is true, countdown freezes; ROP5-B14 caps grace
 * so remaining countdown cannot exceed the timer's initial duration.
 */
export function stepRoP5ChoiceTimer(choice, nowMs, startOrTimer, opts = null) {
  if (choice.timerMs === null) return { expired: false };
  const timerObj = startOrTimer && typeof startOrTimer === 'object' ? startOrTimer : null;
  const startMs = timerObj ? timerObj.startMs : startOrTimer;
  if (choiceTimerField(opts, timerObj, 'paused', false)) return { expired: false, paused: true };
  const pausedMs = choiceTimerField(opts, timerObj, 'pausedMs', 0);
  const resumeCount = choiceTimerField(opts, timerObj, 'resumeCount', 0);
  const rawGrace = choiceTimerField(opts, timerObj, 'graceMs', resumeCount * ROP5_CHOICE_RESUME_GRACE_MS);
  const elapsed = (nowMs - startMs) - pausedMs;
  const graceMs = rawGrace > elapsed
    && applyRoP5Patch(opts?.patchPolicy, 'ROP5-B14', 'dialogue.capStepChoiceGrace', { rawGrace, elapsed })
    ? Math.max(0, elapsed)
    : rawGrace;
  if (elapsed < choice.timerMs + graceMs) return { expired: false };
  return { expired: true, ...timeoutRoP5Choice(choice) };
}

// ---------------------------------------------------------------------------
// running-script dialogue (speaker / box kind / voice / reveal)
// ---------------------------------------------------------------------------

/** Dialogue print fill/outline defaults (`DrawPrintText` @0x181aa8/@0x181ab8). */
export const ROP5_PRINT_DEFAULT_STYLE = Object.freeze({ fill: 0xffffffff, outline: 0xff000000 });

/**
 * Fresh in-play dialogue state. The print family (op63 bg, op64 align, op65
 * line, op69 window, op67/68 type) writes here; the loop paints `viewForPlay`.
 */
export function createRoP5Play() {
  return {
    type: 0, // s8[event+0x14] print type (box kind selector, `@0x1473ba`)
    form: 'S', // current TalkBox form ('S'/'B'/'NA')
    alignMode: 0, // s8[event+0x16] CalcPrintTxtPos mode
    bgType: 0, // op63 print bg
    windowShow: 0, // op69 show
    speaker: -1, // [event+0x6c]
    prevSpeaker: -1, // [event+0x72] (AddCharName prev)
    voice: -1, // op65 voice s16 (-1 = silence)
    text: null, // raw tagged text (string)
    bytes: null, // Uint8Array of `text`
    layout: null, // layoutRoP5Dialogue output
    typewriter: null, // reveal clock state
  };
}

/** Apply the non-line print state (bg / align / window / type). */
export function applyRoP5PrintState(play, evt) {
  switch (evt.k) {
    case 'print-bg': play.bgType = evt.bgType; return play;
    case 'print-align': play.alignMode = normalizeRoP5PrintAlign(evt.align); return play;
    case 'print-window': play.windowShow = evt.show; return play;
    case 'print-type': play.type = evt.a; play.form = boxKindForPrintType(evt.a); return play;
    default: fail('dialogue/print-state-event', `k=${evt.k}`);
  }
}

/**
 * Voice id for a text line (`PrintTextStart` @0x1475c8 -> `ChPlayVoice`
 * @0x10f5a3 unless -1; ROP5_OPCODE_SOUND 65 bus 2). -1 -> null (silence);
 * otherwise the id is a SOUND-sheet row, resolved through the shipped table
 * (`getRoP5SoundFileName`, set01 -> set02 -> filename). audio.js (P5-P) owns
 * the actual playback; this returns the id + its source file for the seam.
 */
export function resolveRoP5Voice(tables, voice) {
  if (!Number.isInteger(voice)) fail('dialogue/voice-id', `voice ${voice}`);
  if (voice === -1) return { voice: -1, file: null };
  return { voice, file: getRoP5SoundFileName(tables, voice) };
}

/**
 * Fold a real `print` event (op65/op66) into the play state: the speaker
 * changes (`AddCharName` prev/new @0x142e10), the box kind follows `play.type`
 * (a new type via `opts.type` first), the voice id is captured, and a fresh
 * reveal is built for the line's layout at the box width. `ctx` =
 * { tables, mainChar, box, font, measure, type? }. Returns a change report.
 */
export function applyRoP5PrintLine(play, evt, ctx) {
  if (evt.type !== undefined && evt.type !== null) {
    play.type = evt.type;
    play.form = boxKindForPrintType(evt.type);
  } else {
    play.form = normalizeRoP5PrintForm(play.form);
  }
  if (evt.align !== undefined && evt.align !== null) {
    play.alignMode = normalizeRoP5PrintAlign(evt.align);
  }
  const box = ctx.box ?? printTextBox(play.form, ctx.uiSize ?? 'big');
  const maxWidth = box.w;
  const bytes = new TextEncoder().encode(evt.text);
  const layout = layoutRoP5Dialogue(bytes, {
    maxWidth,
    measure: ctx.measure,
    startFill: ROP5_PRINT_DEFAULT_STYLE.fill,
  });
  const alignInput = ctx.align !== undefined ? normalizeRoP5PrintAlign(ctx.align) : play.alignMode;
  const anchor = printAnchorFor(alignInput, box.w, box.h) ?? play.anchor ?? printAnchorFor(0, box.w, box.h);
  const widths = layout.lines.map((l) => l.width);
  const xs = layout.lines.map((l) => alignRoP5X(anchor.align, anchor.x, l.width));
  play.prevSpeaker = play.speaker;
  play.speaker = evt.speaker;
  play.voice = evt.voice;
  play.text = evt.text;
  play.bytes = bytes;
  play.layout = layout;
  play.anchor = anchor;
  play.typewriter = createRoP5Typewriter({ widths, xs, mode: ctx.mode ?? 1 });
  const name = resolveRoP5Speaker(evt.speaker, { mainChar: ctx.mainChar ?? -1 });
  return {
    speakerChanged: play.speaker !== play.prevSpeaker,
    form: play.form,
    voice: evt.voice,
    anchor,
    name,
  };
}

/**
 * Reveal one or more LOOP FRAMES (`@0x182158` advances px/tick once per frame
 * the print draws). `hold` freezes it (BackLog present, [EFont+0x37]). Mutates
 * the play typewriter and returns `{clips, ended}` where `clips` is the
 * per-line reveal px (`typewriterLineClip`) and `ended` the marker gate
 * (`IsPrintTextTypingEnd` @0x1823b8).
 */
export function stepRoP5PlayReveal(play, frames = 1, opts = {}) {
  const tw = play.typewriter ?? fail('dialogue/no-typewriter', 'apply a print line first');
  for (let i = 0; i < frames; i += 1) tickRoP5Typewriter(tw, opts);
  return { clips: play.layout.lines.map((_, idx) => typewriterLineClip(tw, idx)), ended: isRoP5TypingEnd(tw) };
}



// ---------------------------------------------------------------------------
// painters (through frozen `paintRoP5Text`)
// ---------------------------------------------------------------------------

/** ARGB u32 -> `#rrggbb` (all shipped text colours are opaque). */
export function cssRoP5(argb) {
  const r = (argb >>> 16) & 0xff;
  const g = (argb >>> 8) & 0xff;
  const b = argb & 0xff;
  const hex = (v) => v.toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/**
 * Resolve one line's effective colours. Index <= 9 reads the highlight
 * table; 0xff AND any other index KEEP the current colours (`cmp sb,#9`
 * `@0x1977f4` skips the font call — sticky, never auto-default).
 * `cur` = {fill, outline} as ARGB, mutated across the draw (init = the
 * pre-set font colours, e.g. white/black for print). `colors` may override
 * the native table for a dark-backdrop lane (BackLog legibility, P5-UI-15).
 */
export function lineColorsRoP5(line, cur, colors = ROP5_HIGHLIGHT_COLORS) {
  if (line.fill <= 9) cur.fill = colors[line.fill];
  if (line.outline <= 9) cur.outline = colors[line.outline];
  return cur;
}

function popDialogueRunStyle(stack, baseStyle) {
  if (stack.length === 0) return { fill: baseStyle.fill, outline: baseStyle.outline };
  const prev = stack.pop();
  return { fill: prev.fill, outline: prev.outline };
}

function measureRunSpanWidth(ctx, dec, runBytes, measure, fontSize, letterSpace = 0) {
  let w = 0;
  let glyphs = 0;
  if (typeof measure === 'function') {
    let p = 0;
    while (p < runBytes.length) {
      const len = tagStepRoP5(runBytes, p, runBytes.length);
      w += measure(runBytes, p, len);
      glyphs += 1;
      p += len;
    }
    return w + glyphs * letterSpace;
  }
  if (ctx && typeof ctx.measureText === 'function') {
    const text = dec.decode(runBytes);
    glyphs = Array.from(text).length;
    w = ctx.measureText(text).width;
    return w + glyphs * letterSpace;
  }
  let p = 0;
  while (p < runBytes.length) {
    const len = tagStepRoP5(runBytes, p, runBytes.length);
    w += len >= 3 ? fontSize : fontSize * 0.5;
    glyphs += 1;
    p += len;
  }
  return w + glyphs * letterSpace;
}

function rop5DialogueFontInfo(font) {
  const spec = font && typeof font === 'object' ? font : {};
  const rawFamily = typeof spec.family === 'string' && spec.family.trim() !== ''
    ? spec.family
    : 'RoP5NanumGothic';
  const size = Number.isFinite(spec.size) && spec.size > 0 ? spec.size : 14;
  const height = Number.isFinite(spec.height) && spec.height >= 0 ? spec.height : size;
  const lineHeight = Number.isFinite(spec.lineHeight) ? spec.lineHeight : 0;
  const letterSpace = Number.isFinite(spec.letterSpace) ? spec.letterSpace : 0;
  const baselineOffset = Number.isFinite(spec.baselineOffset) ? spec.baselineOffset : null;
  return {
    spec,
    family: rop5QuoteFontFamily(rawFamily),
    size,
    height,
    lineHeight,
    letterSpace,
    baselineOffset,
  };
}

function stepDialogueTagByte(raw, p, end, st, opts) {
  const b = raw[p];
  const colors = opts.colors;
  if (b === ROP5_TAG_ON) {
    const tag = consumeColorTagOn(raw, p, end, opts.patchPolicy);
    if (tag.index !== null) {
      st.flush();
      st.styleStack.push({ fill: st.cur.fill, outline: st.cur.outline });
      if (tag.index <= 9) st.cur.fill = colors[tag.index];
    }
    return p + tag.advance;
  }
  if (b === ROP5_TAG_SKIP) {
    st.flush();
    const letter = p + 1 < end ? raw[p + 1] : 0;
    const term = endTagRoP5(raw, p + 1, end);
    st.styleStack.push({ fill: st.cur.fill, outline: st.cur.outline });
    if (letter === ROP5_TAG_OUTLINE_LETTER) {
      const arg = calcRoP5Arg(raw, p + 1, term) & 0xff;
      if (arg <= 9) st.cur.outline = colors[arg];
    }
    return term;
  }
  if (b === ROP5_TAG_OFF) {
    st.flush();
    st.cur = popDialogueRunStyle(st.styleStack, st.baseStyle);
    return p + 1;
  }
  if (b === ROP5_TAG_END8) return p + 1;
  if (b === ROP5_TAG_ALIGN) return Math.min(p + 2, end);
  return -1;
}

function collectDialogueLineRuns(raw, start, end, styles, opts) {
  const runs = [];
  let buf = [];
  const st = {
    baseStyle: styles.baseStyle,
    styleStack: [],
    cur: { fill: styles.startStyle.fill, outline: styles.startStyle.outline },
    flush() {
      if (buf.length === 0) return;
      runs.push({ bytes: Uint8Array.from(buf), fill: st.cur.fill, outline: st.cur.outline });
      buf = [];
    },
  };
  let p = start;
  while (p < end) {
    const nextPos = stepDialogueTagByte(raw, p, end, st, opts);
    if (nextPos >= 0) {
      p = nextPos;
      continue;
    }
    if (raw[p] === ROP5_TAG_TAB) {
      buf.push(0x20, 0x20, 0x20, 0x20);
      p += 1;
      continue;
    }
    const len = tagStepRoP5(raw, p, end);
    for (let i = 0; i < len; i += 1) buf.push(raw[p + i]);
    p += len;
  }
  st.flush();
  return runs;
}

/**
 * Port-only clip slack for laid-out dialogue rows (P5-UI-12). The native
 * `DrawLineString` paint box is byte-tight, but Canvas glyph side bearings and
 * the stroke outline extend past the measured advance; a zero-slack clip
 * shears terminal `!`/`?` vertically. Four px of horizontal slack plus half
 * the shared outline width keeps punctuation whole without revealing the next
 * row (the vertical slack stays inside the line gap).
 */
export const ROP5_DIALOGUE_CLIP_SLACK_X = 4;
/**
 * Vertical slack stays 0: the native row pitch already equals the line box,
 * and widening it would overlap adjacent rows. The horizontal slack above is
 * what prevents the right-edge `!`/`?` shear.
 */
export const ROP5_DIALOGUE_CLIP_SLACK_Y = 0;

function paintDialogueLineRuns(ctx, line) {
  ctx.save();
  try {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.miterLimit = 2;
    ctx.beginPath();
    ctx.rect(line.clipLeft, line.y - line.padY, line.clipRight - line.clipLeft, line.pitch + line.padY * 2);
    ctx.clip();
    ctx.font = line.cssFont;
    let runX = line.x;
    for (let r = 0; r < line.runs.length; r += 1) {
      const run = line.runs[r];
      paintRoP5Text(ctx, {
        lines: [{ bytes: run.bytes, start: 0, len: run.bytes.length, x: runX, y: line.y }],
      }, {
        ...line.paintStyle,
        fill: cssRoP5(run.fill),
        stroke: run.outline === null ? null : cssRoP5(run.outline),
      });
      if (r + 1 < line.runs.length) {
        runX += measureRunSpanWidth(
          ctx, line.dec, run.bytes, line.measure, line.size, line.letterSpace,
        );
      }
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Paint laid-out dialogue lines with native Pass-2 per-span colors (`DrawLineString @0x19797a..@0x197c88`).
 * Every line initializes from `opts.style` overridden by line-start `ln.fill`/`ln.outline` (`<= 9`),
 * avoiding cross-line color bleed when wrapped highlights close mid-line.
 * `opts.highlightColors` overrides the native 10-entry table for a specific
 * lane (the BackLog dark-backdrop contrast pass), leaving talk-box colours native.
 * @returns lines painted.
 */
export function paintRoP5Dialogue(ctx, opts) {
  const { bytes, layout } = opts;
  const raw = asBytes(bytes);
  const font = rop5DialogueFontInfo(opts.font);
  const pitch = font.height + font.lineHeight;
  const n = layout.lines.length;
  const totalH = n <= 0 ? 0 : font.height * n + font.lineHeight * (n - 1);
  const y0 = alignRoP5Y(opts.anchor.align, opts.anchor.y, totalH);
  const baseStyle = { fill: opts.style.fill, outline: opts.style.outline };
  const alpha = opts.alpha === undefined ? 100 : Math.max(0, Math.min(100, opts.alpha));
  if (alpha <= 0) return 0;
  const colors = opts.highlightColors ?? ROP5_HIGHLIGHT_COLORS;
  const outlineWidth = opts.outlineWidth ?? ROP5_TEXT_OUTLINE_WIDTH;
  const padX = ROP5_DIALOGUE_CLIP_SLACK_X + rop5TextOutlinePad(outlineWidth);
  const padY = ROP5_DIALOGUE_CLIP_SLACK_Y;
  const runOpts = { patchPolicy: opts.patchPolicy, colors };
  const cssFont = formatRop5CssFont({
    family: font.family,
    cssFamily: font.spec.cssFamily,
    size: font.size,
    bold: (font.spec.boldStrength || 100) > 100,
  });
  const paintStyle = {
    family: font.family,
    size: font.size,
    boldStrength: font.spec.boldStrength,
    alpha,
    outlineWidth,
    letterSpace: font.letterSpace,
    ...(font.baselineOffset !== null && font.spec.cssFont === undefined ? { baselineOffset: font.baselineOffset } : {}),
  };
  const dec = new TextDecoder();
  const measure = opts.measure ?? font.spec.measure;
  let painted = 0;
  for (let i = 0; i < n; i += 1) {
    const ln = layout.lines[i];
    const startStyle = {
      fill: ln.fill <= 9 ? colors[ln.fill] : baseStyle.fill,
      outline: ln.outline <= 9 ? colors[ln.outline] : baseStyle.outline,
    };
    const runs = collectDialogueLineRuns(raw, ln.start, ln.end, { baseStyle, startStyle }, runOpts);
    const x = alignRoP5X(opts.anchor.align, opts.anchor.x, ln.width);
    const y = y0 + i * pitch;
    const clip = opts.clips ? opts.clips[i] : undefined;
    const w = clip === undefined ? ln.width : Math.min(clip, ln.width);
    if (w <= 0 || runs.length === 0) continue;
    const revealDone = clip === undefined || w >= ln.width;
    const clipLeft = x - padX;
    const clipRight = revealDone ? x + w + padX : x + w;
    paintDialogueLineRuns(ctx, {
      runs, x, y, clipLeft, clipRight, padY, pitch, cssFont, paintStyle,
      dec, measure, size: font.size, letterSpace: font.letterSpace,
    });
    painted += 1;
  }
  return painted;
}

/**
 * Paint a speaker name (`DrawNameTag` `@0x142678` + `EFont::DrawString`
 * `@0x181ee0`): layout at maxWidth = plate W (names may carry pool tags),
 * drawn panel-local (0,0), align 9, in the resolved name palette.
 */
function abgrToArgb(value) {
  const n = value >>> 0;
  return (((n & 0xff) << 16) | (n & 0xff00) | ((n >>> 16) & 0xff) | (n & 0xff000000)) >>> 0;
}

function nameColorToArgb(value) {
  if (typeof value === 'number') return abgrToArgb(value);
  if (typeof value === 'string') {
    const m = /^#?([0-9a-f]{6})$/i.exec(value.trim());
    if (m) return (0xff000000 | parseInt(m[1], 16)) >>> 0;
  }
  return 0xff000000;
}

function nameFontOf(plate, font, ctx) {
  const small = plate?.smallUi === true;
  const slot0 = small ? ROP5_FONT_SLOTS.slot0.small : ROP5_FONT_SLOTS.slot0.big;
  const measure = typeof font?.measure === 'function'
    ? font.measure
    : (bytes, pos, len) => {
      if (typeof ctx?.measureText === 'function') {
        return Number(ctx.measureText(new TextDecoder().decode(bytes.subarray(pos, pos + len))).width) || slot0.size * 0.6 * len;
      }
      return slot0.size * 0.6 * len;
    };
  const isSlot0 = font && typeof font === 'object'
    && (font.id === 0 || /RoP5Yba/i.test(String(font.family ?? '')));
  return { ...(isSlot0 ? font : slot0), measure };
}

export function paintRoP5Name(ctx, nameBytes, plate, palette, font, opts = {}) {
  const raw = asBytes(nameBytes);
  let fontArg = font;
  let options = opts && typeof opts === 'object' ? opts : {};
  if (font && typeof font === 'object' && !font.family && !font.measure
    && (font.side || font.align !== undefined || font.absX !== undefined)) {
    options = font;
    fontArg = null;
  }
  const fontInfo = nameFontOf(plate, fontArg, ctx);
  const layout = layoutRoP5Dialogue(raw, { maxWidth: plate.w, measure: fontInfo.measure });
  const side = options.side ?? plate.side ?? (plate.align === ROP5_NAME_ALIGN_RIGHT ? 'R' : 'L');
  const localX = side === 'R' ? (Number.isFinite(plate.w) ? plate.w : 186) : 0;
  const abs = Number.isFinite(options.absX) ? options.absX : (Number.isFinite(plate.absX) ? plate.absX : null);
  const absY = Number.isFinite(options.absY) ? options.absY : (Number.isFinite(plate.absY) ? plate.absY : 0);
  const sourcePalette = palette ?? ROP5_NAME_CSS_COLORS.other;
  const style = {
    fill: nameColorToArgb(sourcePalette.fill),
    outline: nameColorToArgb(sourcePalette.outline),
  };
  ctx.save();
  try {
    if (abs !== null) ctx.translate(abs, absY);
    return paintRoP5Dialogue(ctx, {
      bytes: raw,
      layout,
      anchor: { x: localX, y: 0, align: side === 'R' ? ROP5_NAME_ALIGN_RIGHT : ROP5_NAME_ALIGN },
      font: fontInfo,
      style,
    });
  } finally {
    ctx.restore();
  }
}
