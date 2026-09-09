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
import { RoP5UiError } from './errors.js';
import { alignRoP5X, alignRoP5Y } from '../../render/rop5/draw.js';
import { paintRoP5Text } from '../../render/rop5/text.js';
import { getRoP5SoundFileName } from '../../game/rop5/tables.js';

// ---------------------------------------------------------------------------
// tag bytes (`CalculateLine` dispatch @0x1982e4; `DrawLineString` tbb @0x197828)
// ---------------------------------------------------------------------------

/** Style-on: `\x07` + exactly 1 letter byte (`@0x198314`). */
export const ROP5_TAG_ON = 0x07;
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

function fail(kind, message) {
  throw new RoP5UiError(kind, message);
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
export function layoutRoP5Dialogue(text, opts = {}) {
  const bytes = asBytes(text);
  const maxWidth = opts.maxWidth ?? 0;
  const maxLines = opts.maxLines ?? 0xffffffff;
  const measure = opts.measure;
  if (typeof measure !== 'function') fail('dialogue/no-measure', 'layout needs a measure callback');
  let fill = (opts.startFill ?? ROP5_TAG_DEFAULT) & 0xff;
  let outline = (opts.startOutline ?? ROP5_TAG_DEFAULT) & 0xff;
  const stack = [];
  const lines = [];
  const end = bytes.length;
  let cursor = 0;
  while (cursor < end && lines.length < maxLines) {
    const lineFill = fill;
    const lineOutline = outline;
    const start = cursor;
    let width = 0;
    // Pending-tag rewind (r7): {pos, is07} of the last `\x07` / `\fo` tag.
    // Cleared by the next fitting measured char and by `\x0b` (both via
    // `r7=0 @0x198476`; `\x0b` jumps there `@0x198362`); spaces/tabs/other
    // tags leave it (`@0x19846c`). Reset per line, exactly like the engine
    // (next-line loop re-enters at `@0x1982ce`, past `movs r7,#0`).
    let pending = null;
    let lfBreak = false;
    while (cursor < end) {
      const b = bytes[cursor];
      if (b === 0) break;
      if (b === ROP5_TAG_LF) {
        cursor += 1;
        lfBreak = true;
        break;
      }
      if (b === ROP5_TAG_ON) {
        const letter = cursor + 1 < end ? bytes[cursor + 1] : 0;
        fill = (letter - 0x30) & 0xff;
        stack.push(ROP5_TAG_ON);
        pending = { pos: cursor, is07: true };
        cursor = Math.min(cursor + 2, end);
        continue;
      }
      if (b === ROP5_TAG_OFF) {
        if (stack.length > 0) {
          const top = stack.pop();
          if (top === ROP5_TAG_ON) fill = ROP5_TAG_DEFAULT;
          else if (top === ROP5_TAG_OUTLINE_LETTER) outline = ROP5_TAG_DEFAULT;
        }
        pending = null;
        cursor += 1;
        continue;
      }
      if (b === ROP5_TAG_SKIP) {
        const letter = cursor + 1 < end ? bytes[cursor + 1] : 0;
        stack.push(letter);
        const term = endTagRoP5(bytes, cursor + 1, end);
        if (letter === ROP5_TAG_OUTLINE_LETTER) {
          outline = calcRoP5Arg(bytes, cursor + 1, term) & 0xff;
          pending = { pos: cursor, is07: false };
        }
        cursor = term;
        continue;
      }
      if (b === ROP5_TAG_END8) {
        cursor += 1;
        continue;
      }
      if (b === ROP5_TAG_ALIGN) {
        cursor = Math.min(cursor + 2, end);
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
        if (pending !== null) {
          cursor = pending.pos;
          if (pending.is07) fill = ROP5_TAG_DEFAULT;
        } else if (b === 0x6f) {
          outline = ROP5_TAG_DEFAULT;
        }
        break;
      }
      width += w;
      if (checksOverflow) pending = null;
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
  return { lines, endFill: fill, endOutline: outline };
}

/**
 * Strip a laid-out line span to printable bytes (`DrawLineString` buffer
 * rules `@0x19782c`): `\x07`+letter dropped, `\x0b`/`\x08` dropped,
 * `\x0c`..term dropped, `\x0d`X dropped (2), `\t` -> 4 spaces, text kept.
 * @returns a fresh Uint8Array (frozen `paintRoP5Text` input).
 */
export function stripRoP5Line(bytes, start, end) {
  const out = [];
  let p = start;
  while (p < end) {
    const b = bytes[p];
    if (b === ROP5_TAG_ON || b === ROP5_TAG_ALIGN) {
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

/**
 * Panel-local text box for a print type (`@0x1473d2`): x/y = panel origin
 * (local 0,0), w = panel.w − margin, h = panel.h.
 * `form` = 'S' | 'B' | 'NA'; `uiSize` = 'small' | 'big' (S only).
 */
export function printTextBox(form, uiSize = 'big') {
  const t = ROP5_TALKBOX[form];
  if (!t) fail('dialogue/bad-form', `print form ${form}`);
  const box = form === 'S' ? t[uiSize] : t;
  if (!box || !box.panel) fail('dialogue/bad-form', `print form ${form}/${uiSize}`);
  return {
    x: 0,
    y: 0,
    w: box.panel.w - ROP5_PRINT_MARGIN[form],
    h: box.panel.h,
    origin: box.origin,
    reg: box.reg,
  };
}

/**
 * The 3x3 print anchor grid (`CalcPrintTxtPos` @0x13e8fc). mode = xGroup*3
 * + yGroup; x: {0,1,2}->(1,0) {3,4,5}->(4,W) {6,7,8}->(2,W>>1);
 * y: {0,3,6}->(8,0) {1,4,7}->(0x10,H>>1) {2,5,8}->(0x20,H-50).
 * @returns `{x, y, align}` panel-local, or `null` when mode is outside
 * 0..8 (the engine keeps STALE values — see `applyPrintMode`).
 */
export function printAnchorFor(mode, w, h) {
  if (!Number.isInteger(mode) || mode < 0) {
    fail('dialogue/print-mode', `mode ${mode} is not a u16`);
  }
  if (mode > 8) return null;
  const bit = 1 << mode;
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
// box kind (`ShowPrintWindow` type switch @0x1473d2/@0x1473f0)
// ---------------------------------------------------------------------------

/**
 * Print-box kind from the print type s8[event+0x14] (loaded `ldrsb [r4,#0x14]`
 * `@0x1473ba`; the show-path switch `@0x1473d2` (TalkS forms) and `@0x1473f0`
 * (TalkNa) route: {0,1,4} -> TalkS, 3 -> TalkB, 2 -> TalkNa — K-scene §3).
 * Any other value has no shipped handler -> named refusal.
 */
export function boxKindForPrintType(type) {
  if (type === 0 || type === 1 || type === 4) return 'S';
  if (type === 3) return 'B';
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

/** Name text draws panel-local (0,0), align 9 (L|T), w = plate W. */
export const ROP5_NAME_ALIGN = 9;

/**
 * Name plates from the TalkS wiring (TalkB/TalkNa have none). `abs` folds
 * the parent offset in. L/R share coords (different parents); the visible
 * side is VM-published (`nameSide`).
 */
export const ROP5_NAME_PLATE = Object.freeze({
  S: Object.freeze({
    small: Object.freeze({
      L: Object.freeze({ panel: Object.freeze({ x: 19, y: 28, w: 186, h: 46 }), abs: Object.freeze({ x: 19, y: 125, w: 186, h: 46 }), reg: 21 }),
      R: Object.freeze({ panel: Object.freeze({ x: 19, y: 28, w: 186, h: 46 }), abs: Object.freeze({ x: 19, y: 125, w: 186, h: 46 }), reg: 31 }),
    }),
    big: Object.freeze({
      L: Object.freeze({ panel: Object.freeze({ x: 19, y: 48, w: 186, h: 46 }), abs: Object.freeze({ x: 19, y: 173, w: 186, h: 46 }), reg: 16 }),
      R: Object.freeze({ panel: Object.freeze({ x: 19, y: 48, w: 186, h: 46 }), abs: Object.freeze({ x: 19, y: 173, w: 186, h: 46 }), reg: 26 }),
    }),
  }),
});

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
export function resolveRoP5Speaker(speaker, opts = {}) {
  if (!Number.isInteger(speaker)) fail('dialogue/speaker-oob', `speaker ${speaker}`);
  const mainChar = opts.mainChar ?? -1;
  if (speaker === -1) return { kind: 'none' };
  if (speaker >= 0 && speaker < ROP5_CHARACTER_ROWS) {
    return {
      kind: 'character',
      row: speaker,
      nameRef: { sheet: 'CHARACTER', row: speaker, slot: 1 },
      palette: speaker % 100 === mainChar ? 'main' : 'other',
    };
  }
  if (speaker > 99) {
    return {
      kind: 'fixed',
      nameRef: { sheet: ROP5_FIXED_NAME.sheet, row: ROP5_FIXED_NAME.row },
      palette: speaker % 100 === mainChar ? 'main' : 'other',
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
  if (opts.rowVisible === false) {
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
 * PORT placement of the select row band in SURFACE pixels (1 unit == 1 px,
 * Ux==Phy @0x1b0ff8). Native placement facts (re-read from the guest this
 * round, P5-X):
 * - the select forms are shown through `ShowForm<cFormSelectTwo/Three>`
 *   (CODE 0x148319/0x148759): the `ManageShowForm` bodies (CODE
 *   0x14836d/0x1487ad) pass stack-arg 0 for a fresh form, so the
 *   `tst #1; ite; bl SetFormPos` arm @0x148350-0x14835a runs with j=1;
 * - `SetFormPos` CODE @0x19accc with j!=0 calls `SetSize(surfW,surfH)`
 *   FIRST (@0x19acf6 vtable +0x2c = @0x19b25b: `str r1,[+0x24]; str
 *   r2,[+0x28]`), and the centering halves (@0x19ad02/@0x19ad24,
 *   truncating-halve @0x19ad0a/28) therefore compute (surfW-W, surfH-H)
 *   = (0,0); j==0 on the 960x640-authored forms (gameui header x,y,w,h
 *   0,0,960,640 — `1_17.bin`/`1_18.bin` bytes @0..0xe) gives the same
 *   origin on a 960 surface;
 * - the row panels are never moved: the element vtable slot +0x28
 *   (`SetPos` @0x19b249: `str r1,[+0x1c]; str r2,[+0x20]`) has NO caller
 *   anywhere in 0x100000..0x197000 (capstone scan this round; only
 *   `SetFormPos` itself calls it), and nothing in the game range writes
 *   +0x1c/+0x20 of a control directly;
 * - the answers PAINT relative to the select talk box: the wired TalkBox_B
 *   OnDraw handler (game vtable 0x2a88d0 slot +0x130 CODE @0x140764) and
 *   TalkBox_S (+0x134 @0x140709) call `DrawSelectAns` (CODE @0x14065c,
 *   text centred at (W>>1,H>>1), the x argument DEAD — K-scene §5), and
 *   the row bands' own OnDraw slots (@0x1450fb/+0x128, @0x1407c1/+0x12c)
 *   run the appear-animation tick (`__cusFirstProc__OnProcess` state
 *   machine CODE @0x1452cd -> `bl @0x144ca4` cases), NOT a rest position.
 * The engine's slide-in rests the band at an address-reachable position
 * this port has not proven: `rop5-play-choice-origin-unpinned` stays
 * REFUSED BY NAME for the native rest position (case addresses above);
 * it never crashes — the VM `popup`/`choice` parks release through the
 * reducer with the rects below.
 *
 * The placement rule below is therefore PORT POLICY, built only from
 * proven extents: band centre -> surface centre horizontally (the authored
 * band is centred on the design), band vertically centred, clamped to
 * >= 0 so every row is inside the live surface at every shipped row count
 * (2 rows: band 155 tall; 3 rows: 223 tall — both fit the smallest proven
 * phone surface 358x239, S-mobile §2).
 */
export function placeRoP5ChoiceRows(mode, surfW, surfH) {
  if (mode !== ROP5_SELECT_TWO && mode !== ROP5_SELECT_THREE) {
    fail('dialogue/choice-mode', `mode ${mode} (only 0/1 ship)`);
  }
  if (!Number.isInteger(surfW) || !Number.isInteger(surfH) || surfW <= 0 || surfH <= 0) {
    fail('dialogue/placement-surface', `need integer live surface {width,height}, got ${surfW}x${surfH}`);
  }
  const rows = mode === ROP5_SELECT_THREE ? ROP5_CHOICE_ROWS.three : ROP5_CHOICE_ROWS.two;
  const band = mode === ROP5_SELECT_THREE ? ROP5_CHOICE_BANDS.three : ROP5_CHOICE_BANDS.two;
  const bandW = band.x1 - band.x0;
  const bandH = band.y1 - band.y0;
  // Content slides in FROM the negative edge: centre it when it fits, clamp
  // the authored (negative) edge to 0 when the band is wider/taller than the
  // surface — the same rest rule the router applies to menu rows (router.js
  // `slideFor`). For every shipped surface the 1280-wide band clamps to full
  // surface width and both bands fit vertically (154/223 <= 239), so every
  // row is fully reachable.
  const shiftX = bandW <= surfW ? Math.trunc((surfW - bandW) / 2) - band.x0 : -band.x0;
  const shiftY = bandH <= surfH ? Math.trunc((surfH - bandH) / 2) - band.y0 : -band.y0;
  return rows.map((r) => {
    const t = r.touch;
    const s = r.text;
    const tx = Math.max(0, t.x + shiftX);
    const txEnd = Math.min(surfW, t.x + shiftX + t.w);
    const sx = Math.max(0, s.x + shiftX);
    const sxEnd = Math.min(surfW, s.x + shiftX + s.w);
    return Object.freeze({
      touch: Object.freeze({ x: tx, y: t.y + shiftY, w: Math.max(0, txEnd - tx), h: t.h }),
      text: Object.freeze({ x: sx, y: s.y + shiftY, w: Math.max(0, sxEnd - sx), h: s.h }),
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
 * Answer colours (`DrawSelectAns` `@0x14067e`): b!=0 (row visible) ->
 * selected; else first-answer switch (`GetSwitchSelectBef`) -> first;
 * else rest. `firstAns` is VM-published (switch state for [0xf6]).
 */
export function choiceRowColors(opts) {
  if (opts.rowVisible) return ROP5_CHOICE_COLORS.selected;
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

/**
 * Countdown against the loop clock (`ETimerOn(0, timer*1000)` `@0x140184`;
 * expiry -> `SetCloseMot` `@0x14027c` -> `RunSelectEvent` with [0x121]==-1 ->
 * the default branch, `timeoutRoP5Choice`). `choice.timerMs` null -> no timer,
 * never expires. Returns `{expired, branch?}`; the branch is only set on
 * expiry (a real answer flows through `confirmRoP5Choice` instead).
 */
export function stepRoP5ChoiceTimer(choice, nowMs, startMs) {
  if (choice.timerMs === null) return { expired: false };
  const elapsed = nowMs - startMs;
  if (elapsed < choice.timerMs) return { expired: false };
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
    case 'print-align': play.alignMode = evt.align; return play;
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
  const box = ctx.box ?? printTextBox(play.form);
  const maxWidth = box.w;
  if (evt.type !== undefined && evt.type !== null) {
    play.type = evt.type;
    play.form = boxKindForPrintType(evt.type);
  }
  const bytes = new TextEncoder().encode(evt.text);
  const layout = layoutRoP5Dialogue(bytes, {
    maxWidth,
    measure: ctx.measure,
    startFill: ROP5_PRINT_DEFAULT_STYLE.fill,
  });
  const widths = layout.lines.map((l) => l.width);
  const xs = layout.lines.map(() => 0);
  const anchor = printAnchorFor(play.alignMode, box.w, box.h);
  play.prevSpeaker = play.speaker;
  play.speaker = evt.speaker;
  play.voice = evt.voice;
  play.text = evt.text;
  play.bytes = bytes;
  play.layout = layout;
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
 * pre-set font colours, e.g. white/black for print).
 */
export function lineColorsRoP5(line, cur) {
  if (line.fill <= 9) cur.fill = ROP5_HIGHLIGHT_COLORS[line.fill];
  if (line.outline <= 9) cur.outline = ROP5_HIGHLIGHT_COLORS[line.outline];
  return cur;
}

/**
 * Paint laid-out dialogue lines. `layout` = `layoutRoP5Dialogue` output;
 * `anchor` = {x, y, align} (panel-local); `font` = {height, lineHeight,
 * size, family}; `style` = {fill, outline|null} ARGB defaults (the
 * pre-set font colours); `clips[i]` = reveal px for line i (undefined =
 * full). Lines at `alignRoP5Y(align, y, totalH) + i*pitch`, x per line via
 * `alignRoP5X` — the `EFont::DrawString` block shape `@0x181dc0`.
 * @returns lines painted.
 */
export function paintRoP5Dialogue(ctx, opts) {
  const { bytes, layout } = opts;
  const raw = asBytes(bytes);
  const font = opts.font;
  const pitch = font.height + font.lineHeight;
  const n = layout.lines.length;
  const totalH = n <= 0 ? 0 : font.height * n + font.lineHeight * (n - 1);
  const y0 = alignRoP5Y(opts.anchor.align, opts.anchor.y, totalH);
  const cur = { fill: opts.style.fill, outline: opts.style.outline };
  let painted = 0;
  for (let i = 0; i < n; i += 1) {
    const ln = layout.lines[i];
    lineColorsRoP5(ln, cur);
    const stripped = stripRoP5Line(raw, ln.start, ln.end);
    const x = alignRoP5X(opts.anchor.align, opts.anchor.x, ln.width);
    const y = y0 + i * pitch;
    const clip = opts.clips ? opts.clips[i] : undefined;
    const w = clip === undefined ? ln.width : Math.min(clip, ln.width);
    if (w <= 0 || stripped.length === 0) continue;
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(x, y, w, pitch);
      ctx.clip();
      paintRoP5Text(ctx, {
        lines: [{ bytes: stripped, start: 0, len: stripped.length, x, y }],
      }, {
        family: font.family,
        size: font.size,
        fill: cssRoP5(cur.fill),
        stroke: cur.outline === null ? null : cssRoP5(cur.outline),
      });
    } finally {
      ctx.restore();
    }
    painted += 1;
  }
  return painted;
}

/**
 * Paint a speaker name (`DrawNameTag` `@0x142678` + `EFont::DrawString`
 * `@0x181ee0`): layout at maxWidth = plate W (names may carry pool tags),
 * drawn panel-local (0,0), align 9, in the resolved name palette.
 */
export function paintRoP5Name(ctx, nameBytes, plate, palette, font) {
  const raw = asBytes(nameBytes);
  const layout = layoutRoP5Dialogue(raw, { maxWidth: plate.w, measure: font.measure });
  return paintRoP5Dialogue(ctx, {
    bytes: raw,
    layout,
    anchor: { x: 0, y: 0, align: ROP5_NAME_ALIGN },
    font,
    style: { fill: palette.fill, outline: palette.outline },
  });
}
