/** Pack-6 text layout (회색도시 2): UTF-8 stepping, wrap, advance, align,
 *  line pitch, tag bytes. This is what makes Korean dialogue render right.
 *
 * Provenance (main binary; record `.analysis/rop6/audit/K-draw.md`). Re-derived
 * from pack-6 bytes; where it matches pack 5 it is stated, where it differs it
 * is flagged DIFFERS.
 * - size: `cSmartCacheFont::flSetSize @0x1da285` stores a u16 pixel size at
 *   font+0x74 (@0x1da288 `strh.w r2,[r0,#0x74]`), then calls the face SetSize
 *   vtable (font->[+8]) which forwards to `FT_Set_Char_Size`. Units are pixels
 *   (72 dpi). SAME as pack 5 (u16 px, 0 -> default 14).
 * - metrics: `cSmartCacheFont::flCompleteInit @0x1dafa9` floors the FT 26.6
 *   values and stores render width (font+4), render height (font+6),
 *   ascender/descender/lineDistance; `flGetRenderHeight @0x1da2e9` returns
 *   font+6 (or `font+6 * font+0x56 /100`), `flGetRenderWidth @0x1da29d`
 *   returns font+4 (or `/100`). EFont carries the layout height at EFont+4.
 * - advance width: per-glyph from the cache, `cSmartCacheFont::
 *   flGetRenderCharWidth @0x1db7ad` (hash-table lookup, cached byte at +0x12),
 *   base glyph advance `cflFreeTypeFont::GetCharWidth @0x1fbc29`. NOT a
 *   constant; a real per-glyph advance (Hangul syllables are wide).
 * - cursor step: `cSmartCacheFont::advance @0x1da389`: `newX = cursor +
 *   1 + letterSpace(u8 @0x77) + charWidth` (@0x1da390/@0x1da394), stored at
 *   font+0xd0; wrap when newX > maxX (@0x10c, `cmp/ble` @0x1da39e) -> cursor=0,
 *   ++line (font+0xcc, cap font+0xc4), and ++page (font+0xc8) on line overflow;
 *   returns 1 on wrap, 0 otherwise. SAME formula as pack 5.
 * - wrap: `EFont::GetByteLenPrintable @0x192d59`: UTF-8 step is 3 bytes iff
 *   `lead & 0xE0 == 0xE0` (@0x192d98 `and #0xe0; cmp #0xe0; beq`), else 1 byte
 *   (`adds r6,#1` @0x192d9c) — SAME 2-byte-blind quirk as pack 5. Greedy
 *   accumulate acc += width; break-with-carry when acc > maxWidth (the
 *   current char's width becomes the new line's acc, @0x192dcc); DIFFERS from
 *   pack 5: an EXACT fit (acc == maxWidth) does NOT break (`cmp r7,fp; ble`
 *   @0x192dc6 continues), pack 5 had a separate clean break at ==max.
 * - stepper: `EFont::GetNextLen @0x192d19` (same 1/3-byte rule as the wrap).
 * - align: `EFont::GetXByAlign @0x192e3d` / `GetYByAlign @0x192e55` (h: bit1
 *   centre, bit2 right; v: bit4 centre, bit5 bottom; centre = base - (size>>1)).
 *   Bit pairs are the SAME as pack 5 (shared with `draw.js`).
 * - pitch: `EFont::DrawString @0x192f79`: top Y = GetYByAlign(align, y,
 *   totalH); per line X = GetXByAlign(align, x, lineW); per-line advance =
 *   render height (EFont+4) + lineHeight. `SetLineHeight @0x192b99` stores
 *   lineHeight at EFont+0x2c (DIFFERS: pack 5 used +0x28); `GetTxtLineHeightPixel
 *   @0x192bcd` = height*lines + lineHeight*(lines-1), lines from the tag
 *   string's GetLineCount vtable ([+0x14] @0x192bae), 0 when lines <= 0.
 * - tag bytes: the engine's rich-text line builder is
 *   `cflTagString::CalculateLine @0x1b1221`. It classifies a UTF-8 lead fully
 *   (0xF0 4-byte @0x1b13e6, 0xE0 3-byte @0x1b13f0, 0xC0 2-byte @0x1b13fa —
 *   RICHER than the wrap stepper) and dispatches bytes 0x07..0x20 through a
 *   `tbh` (`sub #7; cmp #0x19 @0x1b12fe-@0x1b1302`, table `@0x1b1306`).
 *   SHIPPED dialogue carries exactly two tags (29,929 op64 runs, round 10):
 *   0x07<N> opens a colour run with index (N-'0')&0xff (`subs #0x30; uxtb
 *   @0x1b13ce-38`; applied iff <= 9 `@0x1b04ce-@0x1b04da`, else ignored) and
 *   0x0b closes it (pop `@0x1b0bdc-@0x1b0c02` + current := 0xff `@0x1b1532-38`:
 *   RESET TO DEFAULT, never restore-outer; orphan close keeps `@0x1b1480`;
 *   24,338 pairs, exactly balanced). 0x0d skips itself + 1 byte
 *   (`@0x1b143c-46`); 0x0a is the newline (`@0x1b14cc`); 0x08/0x09 are tab
 *   stops (`@0x1b1352/@0x1b133a`) and 0x0c is the letter-tag case (`@0x1b1448`,
 *   'o' `@0x1b1468`) — all three UNSHIPPED in op64 (0 instances) and refused
 *   by name. (The job brief's "ruby 0x0b" label does not match the bytes:
 *   0x0b is the close tag, not ruby.) The palette is 10 u32s at `@0x7b3734`
 *   (indexed `[table+idx*4] @0x1b04e4-@0x1b04e8`, byte0 = red per `@0x1a062e`):
 *   0 white, 1 black, 2 #887734 (5,554 name opens), 3 #daac1e, 4 #665a5a,
 *   5 #860000, 6 #a56f28, 7 #bdbbac (18,777 body opens), 8 #295e87, 9 #818b57.
 *   (Post-0x07 bytes over 24,338 opens: 7:18777 2:5554 0xEC:5 5:1 C:1.)
 *   `parseRoP6TagRuns` + the layout/paint run split model this exactly; tags
 *   are zero-width (consumed, never measured).
 * - legacy: EUC-KR (`Euc2Ucs2`) is not implemented; this module takes UTF-8
 *   bytes / JS strings (P6-I owns shipped-string decoding).
 *
 * Plan/paint split: layout is pure over a caller `measure(slice,start,len)`;
 * paint is per-line `fillText`/`strokeText` so Korean syllables keep browser
 * shaping. `src/**` lints browser-only: `globalThis.TextDecoder` is used.
 */

import { alignCflX as alignRoP6X, alignCflY as alignRoP6Y } from '../../../platform/primitives/cfl-draw.js';
import { PackError } from '../../../platform/primitives/errors.js';
import { advanceCursor, totalLineHeight, utf8Step, wrapUtf8Bytes } from '../../../platform/ui-stack/text-layout.js';
import { applyRoP6Patch, resolveRoP6PatchPolicy } from '../core/patches/policy.js';

function rop6TextPolicy(opts) {
  if (opts?.patchPolicy) return opts.patchPolicy;
  if (typeof opts?.patchMode === 'string') return resolveRoP6PatchPolicy(opts);
  return null;
}

function skipRoP6InvalidColorTag(bytes, pos, end, patchPolicy, site) {
  if (pos + 1 >= end) return false;
  const next = bytes[pos + 1];
  if (next >= 0x30 && next <= 0x39) return false;
  return applyRoP6Patch(patchPolicy, 'ROP6-B01', site, { offset: pos, next });
}

function consumeRoP6TagRunColor(bytes, i, state, tagBytes, patchPolicy) {
  tagBytes.add(i);
  if (skipRoP6InvalidColorTag(bytes, i, bytes.length, patchPolicy, 'text.parseTagRunsInvalidColor')) {
    return i + 1;
  }
  if (i + 1 < bytes.length) tagBytes.add(i + 1);
  const idx = (bytes[i + 1] - 0x30) & 0xff; // subs #0x30; uxtb @0x1b13ce-38
  state.stack.push(0x07); // push the TAG TYPE, always, before and without any idx gate (@0x1b13a6-c2)
  if (idx <= 9) state.color = idx; // cmp #9; hi -> keep @0x1b04ce-@0x1b04da
  return i + 2;
}

function rop6TextError(message, info) {
  return new PackError('ROP6_TEXT', message, { pack: 'rop6', info: info || {}, detail: info ?? null });
}

/** Default font size px when flSetSize(0) (`flSetSize @0x1da285`). */
export const ROP6_FONT_DEFAULT_SIZE = 14;

/** Control bytes CalculateLine treats as its own tokens, not printable glyphs
 *  (`cmp #0x19` @0x1b12fe and the C0 range). A run that carries one of these
 *  is refused by name by `layoutRoP6Text` unless `allowTags` is set. */
export const ROP6_TAG_CONTROL_MAX = 0x1f; // ASCII C0 control band

/** Normalize a set-size value to pixels (identity; 0 -> default 14). */
export function fontSizeRoP6(size) {
  return size === 0 ? ROP6_FONT_DEFAULT_SIZE : size;
}

/**
 * The shared font-size cell (`cSmartCacheFont::flSetSize @0x1da285` stores
 * the u16 at font+0x74, `@0x1da288`; 0 -> default 14). The G10/G11/mission
 * draws share one cell across calls — hosts that need the persistence own
 * one of these; single-shot draws just use `fontSizeRoP6`.
 */
export function createRoP6FontSize() {
  return {
    size: ROP6_FONT_DEFAULT_SIZE,
    set(size) {
      this.size = fontSizeRoP6(size === undefined ? 0 : size);
      return this.size;
    },
    get() {
      return this.size;
    },
  };
}

/**
 * The 10-entry text-tag palette at `@0x7b3734` (css fill styles; byte0 = red
 * per `@0x1a062e`). Index 0 white / 1 black / 2 #887734 / 3 #daac1e /
 * 4 #665a5a / 5 #860000 / 6 #a56f28 / 7 #bdbbac / 8 #295e87 / 9 #818b57.
 */
export const ROP6_TEXT_PALETTE = Object.freeze([
  '#ffffff', '#000000', '#887734', '#daac1e', '#665a5a',
  '#860000', '#a56f28', '#bdbbac', '#295e87', '#818b57',
]);

/**
 * Parse tag bytes into visible runs (`CalculateLine @0x1b1221` + the colour
 * apply `@0x1b04ce-@0x1b04e8`, pure). 0x07<N> pushes its tag type (the stack
 * stores TYPES only `@0x1b13a6-c2`, no colour) and applies (N-'0')&0xff iff
 * <= 9 else ignored; 0x0b pops and RESETS to default null, never
 * restore-outer (`movs r2,#0xff @0x1b1532`, `str @0x1b1536`); an orphan 0x0b
 * (empty stack) keeps the current colour (`beq @0x1b1480`); 0x0d skips
 * itself + 1 byte; 0x0a is kept as a visible break byte (the layout splits
 * on it). [p6-TXT] 0x08 is a zero-width skip, 0x0c a letter tag (consumed
 * to the next 0x08/0x0b), other C0 bytes stay in the run as the device's
 * default-path 1-byte chars (0x09 tab passes through, measured by the
 * caller). Nothing throws unless `opts.strict` (the old named refusal);
 * `allowTags` is accepted and no longer needed.
 * @returns {{runs: [{start, len, color}], tagBytes: Set<number>}} runs are
 *   original-coord visible spans (no tag byte inside); color null = untagged.
 */
export function parseRoP6TagRuns(bytes, opts) {
  const o = opts || {};
  const patchPolicy = rop6TextPolicy(o);
  const runs = [];
  const tagBytes = new Set();
  const state = { stack: [], color: null }; // open-tag TYPE depth (@0x1b13a6-c2); null = default 0xff
  let runStart = 0;
  const flush = (end) => {
    if (end > runStart) runs.push({ start: runStart, len: end - runStart, color: state.color });
  };
  // [p6-TXT] RC2-09: the device NEVER refuses a byte. Theater dispatch
  // (cflTagString::CalculateLine @0x23ba58, `subs #7; cmp #0x19; tbh` @0x23bb34-3a,
  // table @0x23bb3e): 0x08 skip @0x23bb8a, 0x09 tab @0x23bb72, 0x0a line end
  // @0x23bd04, 0x0b pop @0x23bcb2, 0x0c letter tag @0x23bc80, 0x0d skip 2
  // @0x23bc74, 0x0e-0x1f/0x01-0x06 the DEFAULT char path @0x23bc14 (a 1-byte
  // char drawn by the alter font, never zero-width), 0x20 space @0x23bc5a.
  // `strict` keeps the old named refusal for callers that want it.
  const refuse = (b, at) => {
    if (o.strict) {
      throw rop6TextError(
        `rop6-text: unmodelled tag byte 0x${b.toString(16)} at +${at} `
        + '(CalculateLine @0x1b1221; 0x08@0x1b1352/0x09@0x1b133a/0x0c@0x1b1448; 0 shipped op64 instances; strict refuses it)',
        { offset: at, byte: b },
      );
    }
  };
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i];
    if (b === 0x07) {
      flush(i);
      i = consumeRoP6TagRunColor(bytes, i, state, tagBytes, patchPolicy);
      runStart = i;
    } else if (b === 0x0b) {
      flush(i);
      tagBytes.add(i);
      // pop @0x1b0bdc-@0x1b0c02; the colour resets only when the popped TYPE is
      // 7 (theater @0x23bcd0-d2 -> @0x23bd6a `movs r2,#0xff`); orphan close keeps @0x1b1480.
      if (state.stack.length && state.stack.pop() === 0x07) state.color = null;
      i += 1;
      runStart = i;
    } else if (b === 0x0d) {
      flush(i);
      tagBytes.add(i);
      if (i + 1 < bytes.length) tagBytes.add(i + 1);
      i += 2; // skip self + 1 @0x1b143c-46
      runStart = i;
    } else if (b === 0x08) {
      refuse(b, i);
      flush(i); // [p6-TXT] skip, zero width (theater @0x23bb8a `adds r1,r4,#1`)
      tagBytes.add(i);
      i += 1;
      runStart = i;
    } else if (b === 0x0c) {
      refuse(b, i);
      // [p6-TXT] letter tag (theater @0x23bc80): push the letter as a TYPE,
      // then GotoEndTag @0x23a5a8 scans to the next 0x08/0x0b (not consumed;
      // the 0x08 is then skipped, a 0x0b pops the letter). Zero width.
      flush(i);
      state.stack.push(i + 1 < bytes.length ? bytes[i + 1] : 0);
      let j = i + 1;
      while (j < bytes.length && bytes[j] !== 0x08 && bytes[j] !== 0x0b) j += 1;
      for (let k = i; k < j; k += 1) tagBytes.add(k);
      i = j;
      runStart = i;
    } else {
      if (b < 0x20 && b !== 0x0a && b !== 0x09) refuse(b, i); // default-path C0: a visible 1-byte char
      i += 1;
    }
  }
  flush(i);
  return { runs, tagBytes };
}

/**
 * One UTF-8 step (`GetByteLenPrintable @0x192d59`, `@0x192d98`): lead & 0xE0
 * == 0xE0 -> 3 bytes, else 1. No 2-byte case (U+0080..U+07FF = two 1-byte
 * steps) — the shared `cflQuirk` stepper carries it for both packs.
 */
export function utf8RoP6Step(bytes, pos) {
  return utf8Step(bytes, pos, { cflQuirk: true });
}

/**
 * Greedy wrap (`GetByteLenPrintable @0x192d59`, byte-exact).
 * `measure(slice, start, len)` returns the pixel width of bytes
 * [start, start+len) as a 1/3-byte unit. Break only when acc > maxWidth
 * (carry the current char's width to the next line); an exact fit continues
 * (`breakOnExactFit: false` — the pack-6 libmyst2 difference from pack 5).
 * @returns {{bytes, lines}} bytes consumed from `start`, line breaks taken.
 */
export function wrapRoP6Bytes(bytes, start, end, maxWidth, maxLines, measure) {
  return wrapUtf8Bytes(bytes, start, end, {
    maxWidth,
    maxLines,
    measure,
    breakOnExactFit: false,
    cflQuirk: true,
  });
}

/**
 * Byte stepper (`GetNextLen @0x192d19`): counts chars until `count` or `end`;
 * 3-byte iff lead & 0xE0 == 0xE0 else 1. Returns bytes consumed from `start`.
 */
export function nextLenRoP6(bytes, start, end, count) {
  let pos = start;
  let n = 0;
  for (;;) {
    if (pos >= end) break;
    const len = utf8RoP6Step(bytes, pos);
    n = (n + 1) & 0xff;
    pos += len;
    const nS = n >= 0x80 ? n - 0x100 : n;
    if (nS === count) break;
  }
  return pos - start;
}

/**
 * Cursor advance (`advance @0x1da389`): `{x, wrapped}` where x is the new
 * cursor and wrapped signals a line break (caller bumps Y). `st` = {x, maxX};
 * pure (line/page counters live on the font object, the caller owns rows).
 */
export function advanceRoP6(st, charWidth, letterSpace) {
  return advanceCursor(st, charWidth, letterSpace);
}

/** Block height (`GetTxtLineHeightPixel @0x192bcd`): height*lines +
 *  lineHeight*(lines-1); 0 when lines <= 0. */
export function lineHeightRoP6(height, lineHeight, lines) {
  return totalLineHeight(lines, height, lineHeight);
}

/** Line pitch inside `DrawString @0x192f79`: render height + lineHeight. */
export function linePitchRoP6(height, lineHeight) {
  return height + lineHeight;
}

/**
 * Greedy wrap over VISIBLE bytes only (same rule as `wrapRoP6Bytes`: break
 * when acc > maxWidth with carry; exact fit continues). Tag-byte offsets
 * (from `parseRoP6TagRuns`) are consumed with zero width, never measured.
 * @returns {{bytes, lines}} bytes consumed from `start`, breaks taken.
 */
export function wrapRoP6TaggedBytes(bytes, start, end, maxWidth, maxLines, measure, tagBytes) {
  let pos = start;
  let acc = 0;
  let lines = 0;
  const tags = tagBytes || new Set();
  while (lines < maxLines && pos < end) {
    if (tags.has(pos)) {
      pos += 1;
      continue;
    }
    const len = utf8RoP6Step(bytes, pos);
    const w = measure(bytes, pos, len);
    pos += len;
    acc += w;
    if (acc > maxWidth) {
      lines += 1;
      acc = w;
    }
  }
  return { bytes: pos - start, lines };
}

/**
 * Lay out a UTF-8 byte string into aligned lines (pure; `DrawString @0x192f79`
 * shape). Explicit newlines (0x0A) force breaks; over-long lines wrap by
 * `measure` when `maxWidth` is finite. Widths exclude letterSpace (wrap uses
 * per-glyph width only); positions include the `+1 + letterSpace` cursor step.
 * `font` = {height, lineHeight, letterSpace}.
 * Tag bytes (0x07<N> colour, 0x0b pop, 0x0d skip) are consumed with zero
 * width and each line carries colour `runs` (see `parseRoP6TagRuns`);
 * [p6-TXT] nothing throws unless `strict` (device dispatch, RC2-09).
 * @param {{strict?: boolean, allowTags?: boolean, encodingNote?: string}} [opts]
 * @returns {{lines: [{bytes, start, len, x, y, w, advW, runs:[{start,len,color,x,w}]}], totalH}}.
 * @throws {RoP6TextError} only under `strict`, on a C0 byte the old model refused.
 */
export function layoutRoP6Text(bytes, x, y, align, font, measure, maxWidth, maxLines, opts) {
  const o = opts || {};
  const tags = parseRoP6TagRuns(bytes, o);
  const rows = [];
  const hard = [];
  for (let i = 0; i <= bytes.length; i += 1) {
    if (i === bytes.length || bytes[i] === 0x0a) hard.push(i);
  }
  let segStart = 0;
  for (const segEnd of hard) {
    let p = segStart;
    if (p === segEnd) rows.push({ start: p, len: 0 });
    while (p < segEnd) {
      let len;
      if (maxWidth === undefined || maxWidth === null) {
        len = segEnd - p;
      } else {
        const r = wrapRoP6TaggedBytes(bytes, p, segEnd, maxWidth, 1, measure, tags.tagBytes);
        len = r.bytes;
        if (len === 0) len = utf8RoP6Step(bytes, p); // one char min (progress)
      }
      rows.push({ start: p, len });
      p += len;
      if (maxLines !== undefined && rows.length >= maxLines) break;
    }
    segStart = segEnd + 1;
    if (maxLines !== undefined && rows.length >= maxLines) break;
  }
  const totalH = lineHeightRoP6(font.height, font.lineHeight, rows.length);
  const y0 = alignRoP6Y(align, y, totalH);
  const pitch = linePitchRoP6(font.height, font.lineHeight);
  const ls = font.letterSpace || 0;
  const measureVisible = (from, to) => {
    let w = 0;
    let q = from;
    while (q < to) {
      if (tags.tagBytes.has(q)) {
        q += 1;
        continue;
      }
      const l = utf8RoP6Step(bytes, q);
      w += measure(bytes, q, l);
      q += l;
    }
    return w;
  };
  const lines = rows.map((r, i) => {
    const qEnd = r.start + r.len;
    const w = measureVisible(r.start, qEnd);
    let adv = 0;
    let q = r.start;
    let visCount = 0;
    while (q < qEnd) {
      if (tags.tagBytes.has(q)) {
        q += 1;
        continue;
      }
      const l = utf8RoP6Step(bytes, q);
      adv += measure(bytes, q, l) + 1 + ls;
      visCount += 1;
      q += l;
    }
    if (visCount > 0) adv -= 1 + ls; // last visible char has no trailer
    const clipped = [];
    for (const run of tags.runs) {
      const rs = Math.max(run.start, r.start);
      const re = Math.min(run.start + run.len, qEnd);
      if (re > rs) clipped.push({ start: rs, len: re - rs, color: run.color });
    }
    const runs = [];
    let rx = 0;
    clipped.forEach((run, ri) => {
      const rw = measureVisible(run.start, run.start + run.len);
      let units = 0;
      let q2 = run.start;
      const q2End = run.start + run.len;
      while (q2 < q2End) {
        if (tags.tagBytes.has(q2)) {
          q2 += 1;
          continue;
        }
        units += 1;
        q2 += utf8RoP6Step(bytes, q2);
      }
      const last = ri === clipped.length - 1;
      const step = rw + units * (1 + ls) - (last && units > 0 ? 1 + ls : 0);
      runs.push({ start: run.start, len: run.len, color: run.color, x: rx, w: rw });
      rx += step;
    });
    return { bytes, start: r.start, len: r.len, x: alignRoP6X(align, x, w), y: y0 + i * pitch, w, advW: adv, runs };
  });
  return { lines, totalH };
}

/**
 * Paint a laid-out plan. `style` = {family, size, fill, stroke|null,
 * alpha (0-100), boldStrength (100|105), baseline}. stroke=null (or alpha 0)
 * disables the outline pass; bold maps >100 to font-weight bold.
 * Lines with colour `runs` paint each run in its palette entry
 * (`ROP6_TEXT_PALETTE[color]`); untagged runs (color null) use style.fill.
 */
export function paintRoP6Text(ctx, plan, style) {
  const size = fontSizeRoP6(style.size || 0);
  const weight = (style.boldStrength || 100) > 100 ? 'bold ' : '';
  ctx.save();
  try {
    ctx.font = `${weight}${size}px ${style.family}`;
    ctx.textBaseline = style.baseline || 'top';
    ctx.globalAlpha = (style.alpha === undefined ? 100 : style.alpha) / 100;
    const doStroke = style.stroke !== null && style.stroke !== undefined;
    if (doStroke) {
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = 1;
    }
    const dec = new globalThis.TextDecoder('utf-8');
    for (const ln of plan.lines) {
      const runs = Array.isArray(ln.runs) && ln.runs.length
        ? ln.runs
        : [{ start: ln.start, len: ln.len, color: null, x: 0 }];
      for (const run of runs) {
        ctx.fillStyle = run.color === null || run.color === undefined
          ? style.fill
          : ROP6_TEXT_PALETTE[run.color];
        const s = dec.decode(ln.bytes.subarray(run.start, run.start + run.len));
        if (doStroke) ctx.strokeText(s, ln.x + run.x, ln.y);
        ctx.fillText(s, ln.x + run.x, ln.y);
      }
    }
  } finally {
    ctx.restore();
  }
  return plan.lines.length;
}

/**
 * Mono-line anchor (`EventTalkMono::DrawMonoFade @0x1610f4`): X = the viewBox
 * centre X (`flGetViewBox @0x19fa84`, returned in r0, passed as the draw X
 * `@0x16117c-@0x16118e`), Y = s16 [mono,#0x24] (`ldrh @0x161182`).
 */
export function roP6MonoAnchor(viewW, monoY) {
  return { x: Math.trunc(viewW / 2), y: Number.isInteger(monoY) ? monoY : 0 };
}

/**
 * Mono alpha ramp (`@0x16113a-56`, pure): [mono,#0xb] += [mono,#7] per draw,
 * clamped to 0..100 (`bic` negatives, `cmp #0x64` cap), applied via
 * `EFont::SetFontAlpha @0x192b4c`; frozen iff [mono,#5]==2 (`cmp/beq
 * @0x16113e-44`).
 */
export function roP6MonoAlphaTick(alpha, step, mode5) {
  if (mode5 === 2) return alpha;
  const next = (Number.isInteger(alpha) ? alpha : 0) + (Number.isInteger(step) ? step : 0);
  if (next < 0) return 0;
  if (next > 100) return 100;
  return next;
}

/* ------------------------------------------------------------------------ */
/* [p6-TXT] TXT1 - the device text path, read on the THEATER build          */
/* (libmyst2.theater.5579f076.arm32, the build the device runs). Record:    */
/* .analysis/rop6/audit/TXT1-text-render.md.                                */
/* ------------------------------------------------------------------------ */

/** The family the pack-6 @font-face registers (track DP owns the rule). */
export const ROP6_FONT_FAMILY = 'RoP6NanumGothic';

/**
 * Canvas font stack for every pack-6 text draw: the staged face first, a
 * GENERIC fallback last. The device draws a code point NanumBarunGothic
 * lacks with the ALTER font: `cflFont::CreateAlterFont @0x298138`
 * (cAndCacheFont, the host typeface) is created for BOTH slots on both
 * `cflFreeTypeFont::flCompleteInit @0x29852c` paths (`bl` @0x2986a4 and
 * @0x298700, stored to [font+0x138] @0x2986ae/@0x298706). So the port never
 * skips an absent code point: the generic family stands in for the host
 * typeface.
 */
export const ROP6_FONT_STACK = '"RoP6NanumGothic", sans-serif';

/**
 * Device font slots at the 1280 design frame. `CreateGraphics @0x18f45c`:
 * slot 0 flags 0x80d000 (`mov.w #0xd000; movt #0x80` @0x18f4e2/@0x18f4ea),
 * size 0x26*k/100 (`movs r3,#0x26` @0x18f50a; mul @0x18f52e; smull/asr #5
 * @0x18f53a-40); slot 1 flags 0xf000 (@0x18f55c), size 28*k/100
 * (`rsb r8,r8,r8,lsl#3; lsl.w #2` @0x18f532-36; @0x18f54e/@0x18f56a; slot
 * index `movs r1,#1` @0x18f566); k = 100*gIFBSizeW/1280 (smull 0x66666667,
 * asr #9 @0x18f514-2a) = 100 at the 1280 frame. Letter space: slot 0 = 1
 * (`EFont::GetInstance @0x1e48f8` -> `SetFontLetterSpace(0,1)` @0x1e490a /
 * @0x1e4926 -> `strb r4,[font,#0xd]` @0x1e48f0), slot 1 = 0. Height =
 * ceil(asc) + floor(-desc) of the face at the size (850/-299 per 1000:
 * 33+12 = 45 and 24+9 = 33); ascent = the baseline offset. tabW =
 * [font+0x100] (flCompleteInit @0x2986be-ee): 4 x the space glyph when flag
 * bit 13 is clear (slot 0), the constant 0x20 when set (slot 1, 0xf000) -
 * so a slot-1 space draws 32/4 = 8 px, not the face's 6.
 */
export const ROP6_FONT_SLOTS = Object.freeze([
  Object.freeze({ slot: 0, size: 38, letterSpace: 1, height: 45, ascent: 33, fixedTab: 0 }),
  Object.freeze({ slot: 1, size: 28, letterSpace: 0, height: 33, ascent: 24, fixedTab: 32 }),
]);

/** Slot record (anything but 1 is slot 0). */
export function roP6FontSlot(slot) {
  return ROP6_FONT_SLOTS[slot === 1 ? 1 : 0];
}

/** Canvas `font` string for a slot at a design->canvas scale. */
export function roP6FontCss(slot, scale = 1) {
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const px = Math.max(1, Math.round(roP6FontSlot(slot).size * s * 100) / 100);
  return `${px}px ${ROP6_FONT_STACK}`;
}

/**
 * Alter-font advances (px at 53) for the 128 code units in 0x01..0xFF the
 * staged face lacks. Source: the device glyph precache (pack entry
 * `ftt윤바탕15053.png` = alias 윤바탕150 + size 53, 9,211,602 B:
 * u32@0x48 = 2,605 codes, u16 codes from 0x5c, 12-byte records from 5302,
 * byte 0 = advance). The layout reading is proven on the same file: all
 * 2,477 records of face-mapped code points equal round(hmtx*53/1000) (floor
 * matches only 2,410). Ranges `from-to:adv`, hex.
 */
const ROP6_ALTER_ADV53_RUNS = '1:b 2:0 3-8:b 9:d a-c:b d:d e-1f:b 7f-9f:18 a0:d a2:1d a3:1f a5:1c a6:d ac:1d ad:0 ae:2a af:18 b5:1e b7:e c0-c5:23 c7:23 c8-cb:1e cc-cf:e d1:26 d2-d6:24 d9-dc:22 dd:20 e0-e5:1d e7-eb:1c ec-ef:d f1:1d f2-f6:1e f9-fc:1d fd:19 ff:19';

const ROP6_ALTER_ADV53 = (() => {
  const m = new Map();
  for (const tok of ROP6_ALTER_ADV53_RUNS.split(' ')) {
    const [range, adv] = tok.split(':');
    const [a, b] = range.split('-');
    const lo = parseInt(a, 16);
    const hi = b === undefined ? lo : parseInt(b, 16);
    for (let cp = lo; cp <= hi; cp += 1) m.set(cp, parseInt(adv, 16));
  }
  return m;
})();

/** The alter-font advance at a slot for a code unit the face lacks, else
 *  null (the face advance applies). Scaled from the 53-px precache:
 *  `txt-alter-advance-scaled` (only 53 px is recorded on the device). */
export function roP6AlterAdvance(cp, slot) {
  const a = ROP6_ALTER_ADV53.get(cp);
  if (a === undefined) return null;
  return Math.round((a * roP6FontSlot(slot).size) / 53);
}

/** Number of code units the alter table covers (128). */
export const ROP6_ALTER_CODE_COUNT = ROP6_ALTER_ADV53.size;

/**
 * Device glyph advance (no letter space): the alter table for the code
 * units the face lacks, else the FreeType advance ROUNDED to whole pixels
 * (`cflFreeTypeFont::GetCharWidth` `advance.x >> 6` of a hinted load; the
 * precache proves round, not floor). `faceAdvance(ch)` = the unrounded face
 * advance in px at the slot size (canvas `measureText` with the staged face
 * loaded, or hmtx*size/upem offline).
 */
function rop6FallbackGlyphAdvance(cp, slot, faceAdvance) {
  if (cp === 0 || (cp >= 0x200b && cp <= 0x200d) || cp === 0xfeff) return 0;
  if (typeof faceAdvance === 'function') {
    const probe = faceAdvance('\u25a1');
    if (Number.isFinite(probe) && probe > 0) return Math.round(probe);
  }
  const size = roP6FontSlot(slot).size;
  const full = (cp >= 0x2e80 && cp <= 0x9fff)
    || (cp >= 0xac00 && cp <= 0xd7af)
    || (cp >= 0xf900 && cp <= 0xfaff)
    || (cp >= 0xff01 && cp <= 0xff60)
    || (cp >= 0xffe0 && cp <= 0xffe6)
    || cp === 0x2026;
  return Math.max(1, Math.round(full ? size : size * 0.5));
}

export function roP6DeviceAdvance(cp, slot, faceAdvance) {
  const alt = roP6AlterAdvance(cp, slot);
  if (alt !== null) return alt;
  const w = typeof faceAdvance === 'function' ? faceAdvance(String.fromCodePoint(cp)) : Number.NaN;
  return Number.isFinite(w) && w > 0 ? Math.round(w) : rop6FallbackGlyphAdvance(cp, slot, faceAdvance);
}

/**
 * Face metrics straight from the staged font bytes (`fonts/NanumBarunGothic
 * .ttf`, OTTO/CFF): cmap (3,1)/(3,10) formats 4 and 12, hmtx, hhea, head.
 * `faceAdvance(slot)(ch)` = hmtx * size / upem, the unrounded FreeType
 * advance the device rounds (the precache proves round). Layout then never
 * depends on which face the canvas resolves (track DP registers it).
 * @returns {{upem:number, asc:number, desc:number, has:(cp:number)=>boolean,
 *   units:(cp:number)=>(number|null), faceAdvance:(slot:number)=>(ch:string)=>number}}
 */
export function parseRoP6FaceMetrics(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const tab = {};
  for (let i = 0, n = dv.getUint16(4); i < n; i += 1) {
    const o = 12 + 16 * i;
    tab[String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3])] = dv.getUint32(o + 8);
  }
  if (tab.head === undefined || tab.hhea === undefined || tab.hmtx === undefined || tab.cmap === undefined) {
    throw rop6TextError('rop6-face-tables (head/hhea/hmtx/cmap missing)');
  }
  const upem = dv.getUint16(tab.head + 18);
  const numHM = dv.getUint16(tab.hhea + 34);
  const cmap = new Map();
  for (let i = 0, n = dv.getUint16(tab.cmap + 2); i < n; i += 1) {
    const pid = dv.getUint16(tab.cmap + 4 + 8 * i);
    const eid = dv.getUint16(tab.cmap + 6 + 8 * i);
    if (pid !== 3 || (eid !== 1 && eid !== 10)) continue;
    const off = tab.cmap + dv.getUint32(tab.cmap + 8 + 8 * i);
    const fmt = dv.getUint16(off);
    if (fmt === 4) {
      const seg2 = dv.getUint16(off + 6);
      const endO = off + 14;
      const startO = endO + seg2 + 2;
      const deltaO = startO + seg2;
      const rangeO = deltaO + seg2;
      for (let s = 0; s < seg2 / 2; s += 1) {
        const end = dv.getUint16(endO + 2 * s);
        const start = dv.getUint16(startO + 2 * s);
        const delta = dv.getInt16(deltaO + 2 * s);
        const ro = dv.getUint16(rangeO + 2 * s);
        for (let c = start; c <= end && c !== 0xffff; c += 1) {
          let g = ro === 0 ? (c + delta) & 0xffff : dv.getUint16(rangeO + 2 * s + ro + 2 * (c - start));
          if (ro !== 0 && g !== 0) g = (g + delta) & 0xffff;
          if (g !== 0) cmap.set(c, g);
        }
      }
    } else if (fmt === 12) {
      for (let k = 0, ng = dv.getUint32(off + 12); k < ng; k += 1) {
        const o = off + 16 + 12 * k;
        const sc = dv.getUint32(o);
        for (let c = sc, ec = dv.getUint32(o + 4); c <= ec; c += 1) cmap.set(c, dv.getUint32(o + 8) + (c - sc));
      }
    }
  }
  const units = (cp) => {
    const g = cmap.get(cp);
    return g ? dv.getUint16(tab.hmtx + 4 * Math.min(g, numHM - 1)) : null;
  };
  return {
    upem,
    asc: dv.getInt16(tab.hhea + 4),
    desc: dv.getInt16(tab.hhea + 6),
    has: (cp) => cmap.has(cp),
    units,
    faceAdvance: (slot) => (ch) => {
      const u = units(ch.codePointAt(0));
      return u === null ? Number.NaN : (u * roP6FontSlot(slot).size) / upem;
    },
  };
}

/** Space advance the device uses in BOTH measure and draw: [font+0x100]/4
 *  (flGetRenderStringWidth @0x277740-50; flDrawText @0x278204-12). */
export function roP6SpaceAdvance(slot, faceAdvance) {
  const s = roP6FontSlot(slot);
  if (s.fixedTab) return Math.trunc(s.fixedTab / 4);
  const w = faceAdvance(' ');
  return Number.isFinite(w) ? Math.round(w) : 0;
}

/** UTF-8 char length the device takes (`and #0xf0/#0xe0/#0xc0` @0x23bc14-34):
 *  0xF0 lead -> 4, 0xE0 -> 3, 0xC0 -> 2, anything else (ASCII, C0, a stray
 *  0x80-0xBF continuation) -> ONE byte. */
export function roP6DeviceCharLen(lead) {
  if ((lead & 0xf0) === 0xf0) return 4;
  if ((lead & 0xe0) === 0xe0) return 3;
  if ((lead & 0xc0) === 0xc0) return 2;
  return 1;
}

/** Code point of the device char at `p` (len from roP6DeviceCharLen); a
 *  1-byte char is its byte value (a stray continuation is a Latin-1 code
 *  unit the alter font draws, never U+FFFD). */
export function roP6DeviceCodePoint(bytes, p, len) {
  const b0 = bytes[p];
  const c = (k) => (p + k < bytes.length ? bytes[p + k] & 0x3f : 0);
  if (len === 4) return ((b0 & 0x07) << 18) | (c(1) << 12) | (c(2) << 6) | c(3);
  if (len === 3) return ((b0 & 0x0f) << 12) | (c(1) << 6) | c(2);
  if (len === 2) return ((b0 & 0x1f) << 6) | c(1);
  return b0;
}

/** `GotoEndTag @0x23a5a8`: scan to the next 0x08 or 0x0b (not consumed). */
function roP6GotoEndTag(bytes, p, end) {
  let q = p;
  while (q < end && bytes[q] !== 0x08 && bytes[q] !== 0x0b) q += 1;
  return q;
}

function consumeRoP6DeviceColorTag(bytes, p, e, state, patchPolicy) {
  if (skipRoP6InvalidColorTag(bytes, p, e, patchPolicy, 'text.layoutDeviceInvalidColor')) {
    return p + 1;
  }
  state.stack.push(0x07);
  const idx = ((p + 1 < e ? bytes[p + 1] : 0) - 0x30) & 0xff;
  if (idx <= 9) state.color = idx; else state.oob += 1;
  return p + 2;
}

function stepRoP6CalcTag07(bytes, p, end, m, state) {
  if (skipRoP6InvalidColorTag(bytes, p, end, m.patchPolicy, 'text.calcLineInvalidColor')) {
    return p + 1;
  }
  state.carry = p;
  return p + 2;
}

/**
 * One `cflTagString::CalculateLine @0x23ba58` call: from `start`, returns the
 * line end and the next cursor. acc = sum(glyph + letterSpace) (`vtable+0x40
 * (buf,1)` @0x23bd10-20), sb = spaces/tabs (@0x23bc5a/@0x23bb72, no check),
 * break when maxWidth < acc + sb (`cmp sl,r3; blo` @0x23bd26) and the cursor
 * goes back to r5 (@0x23bdb0): the overflowing char, or the colour/'o' tag
 * that opened right before it (@0x23bbfe / @0x23bd3c; 0x0b clears r5
 * @0x23bcf8, a measured char clears it @0x23bd2e). 0x0a ends the line
 * (@0x23bd04, consumed). Port guard (named `txt-calcline-progress`): a line
 * that would consume nothing takes one char so the walk always advances.
 */
function roP6CalcLine(bytes, start, end, m) {
  let p = start;
  let acc = 0;
  let sb = 0;
  const st = { carry: -1 };
  for (;;) {
    if (p >= end) return { lineEnd: p, next: p, last: true };
    const b = bytes[p];
    if (b === 0x07) { p = stepRoP6CalcTag07(bytes, p, end, m, st); continue; }
    if (b === 0x08) { p += 1; continue; }
    if (b === 0x09) { if (!m.tabSkip) sb += m.tab; p += 1; continue; }
    if (b === 0x0a) return { lineEnd: p, next: p + 1, last: false };
    if (b === 0x0b) { st.carry = -1; p += 1; continue; }
    if (b === 0x0c) {
      if (bytes[p + 1] === 0x6f) st.carry = p;
      p = roP6GotoEndTag(bytes, p + 1, end);
      continue;
    }
    if (b === 0x0d) { p += 2; continue; }
    if (b === 0x20) { sb += m.space; p += 1; continue; }
    if (st.carry < 0) st.carry = p;
    const len = Math.min(roP6DeviceCharLen(b), end - p);
    if (m.maxWidth > 0) {
      acc += m.advance(roP6DeviceCodePoint(bytes, p, len)) + m.letterSpace;
      if (m.maxWidth < acc + sb) {
        if (st.carry > start) return { lineEnd: st.carry, next: st.carry, last: false, overflow: true };
        return { lineEnd: p + len, next: p + len, last: false, overflow: true, guard: 'txt-calcline-progress' };
      }
    }
    st.carry = -1;
    p += len;
  }
}

/**
 * Lay out raw shipped text bytes the way the device does: line breaks by
 * CalculateLine (above), glyph positions by the draw pass (`flDrawText`
 * pen += glyph + letterSpace @0x2781f4-fa; space += tabW/4 @0x278204-12;
 * tab += tabW @0x2781fe) and colours by the line draw's persistent tag
 * stack (`@0x23ac48`: 0x07 pushes type 7 and applies palette[(N-'0')&0xff]
 * @0x23afdc-@0x23b118; 0x0b pops, type 7 resets to the default @0x23af4c-70;
 * an empty-stack 0x0b is a no-op). palette idx > 9: the device reads past
 * the 10-entry table @0x86039c with no bound (@0x23b10c-18) - the port keeps
 * the current colour and counts it (`txt-palette-oob`).
 * @param {Uint8Array} bytes raw text (NUL ends it)
 * @param {{slot?:number, maxWidth?:number, maxLines?:number, tabSkip?:boolean,
 *   advance:(cp:number)=>number, space?:number}} opts advance = device glyph
 *   advance WITHOUT letter space (`roP6DeviceAdvance`); space = the slot
 *   space advance (`roP6SpaceAdvance`).
 * @returns {{lines:{start:number,end:number,width:number,glyphs:{cp:number,x:number,w:number,color:(number|null),sp?:boolean}[]}[],
 *   pages:number, totalLines:number, oob:number, guards:string[]}}
 */
export function layoutRoP6DeviceText(bytes, opts = {}) {
  const slot = roP6FontSlot(opts.slot);
  const advance = typeof opts.advance === 'function' ? opts.advance : () => slot.size;
  const space = Number.isFinite(opts.space) ? opts.space : (slot.fixedTab ? slot.fixedTab / 4 : Math.round(slot.size * 0.224));
  const patchPolicy = rop6TextPolicy(opts);
  const m = {
    advance, space, tab: slot.fixedTab || space * 4, letterSpace: slot.letterSpace,
    maxWidth: Number.isFinite(opts.maxWidth) && opts.maxWidth > 0 ? Math.trunc(opts.maxWidth) : 0,
    tabSkip: !!opts.tabSkip,
    patchPolicy,
  };
  let end = bytes.indexOf(0);
  if (end < 0) end = bytes.length;
  const ranges = [];
  const guards = [];
  let pos = 0;
  for (let guard = 0; guard <= end + 1; guard += 1) {
    const r = roP6CalcLine(bytes, pos, end, m);
    ranges.push({ start: pos, end: r.lineEnd });
    if (r.guard) guards.push(`${r.guard}@${pos}`);
    if (r.last) break;
    if (r.next >= end) {
      if (bytes[r.lineEnd] === 0x0a) ranges.push({ start: end, end }); // a trailing newline opens an empty line
      break;
    }
    pos = r.next;
  }
  const tagState = { stack: [], color: null, oob: 0 };
  const lines = ranges.map(({ start, end: e }) => {
    const glyphs = [];
    let x = 0;
    let p = start;
    while (p < e) {
      const b = bytes[p];
      if (b === 0x07) {
        p = consumeRoP6DeviceColorTag(bytes, p, e, tagState, patchPolicy);
      } else if (b === 0x08 || b === 0x0a) {
        p += 1;
      } else if (b === 0x09) {
        glyphs.push({ cp: 0x09, x, w: m.tab, color: tagState.color, sp: true }); // 4 spaces in the draw pass (@0x23afbc-c6): advance only
        x += m.tab;
        p += 1;
      } else if (b === 0x0b) {
        if (tagState.stack.length && tagState.stack.pop() === 0x07) tagState.color = null;
        p += 1;
      } else if (b === 0x0c) {
        tagState.stack.push(p + 1 < e ? bytes[p + 1] : 0);
        p = roP6GotoEndTag(bytes, p + 1, e);
      } else if (b === 0x0d) {
        p += 2;
      } else if (b === 0x20) {
        glyphs.push({ cp: 0x20, x, w: m.space, color: tagState.color, sp: true }); // tabW/4, no letter space (@0x278204-12)
        x += m.space;
        p += 1;
      } else {
        const len = Math.min(roP6DeviceCharLen(b), e - p);
        const cp = roP6DeviceCodePoint(bytes, p, len);
        const w = advance(cp);
        glyphs.push({ cp, x, w, color: tagState.color });
        x += w + m.letterSpace;
        p += len;
      }
    }
    return { start, end: e, width: x, glyphs };
  });
  const pageLines = Number.isInteger(opts.maxLines) && opts.maxLines > 0 ? opts.maxLines : 0;
  return {
    lines: pageLines ? lines.slice(0, pageLines) : lines,
    pages: pageLines ? Math.max(1, Math.ceil(lines.length / pageLines)) : 1,
    totalLines: lines.length,
    oob: tagState.oob,
    guards,
  };
}

/** Drawn text of a laid-out plan (what the canvas receives, for oracles). */
export function roP6DeviceTextString(plan) {
  return plan.lines.map((ln) => ln.glyphs.map((g) => String.fromCodePoint(g.cp)).join('')).join('\n');
}

/**
 * [P6-C50] The lines `cflTagString::GetLineCount(w,-1) @0x23bea8` counts:
 * CalculateLine loops while the cursor byte is non-NUL (@0x23bbb0-@0x23bbc4);
 * an empty text is 0 lines (@0x23bb00 -> @0x23bdf8). `layoutRoP6DeviceText`'s
 * synthetic trailing empty line (after a final 0x0a, or for an empty text) is
 * not a device line (shipped: the "<07>2[힌트]<0b>\n" hint, 8 op64 sites).
 * `full` must be laid out WITHOUT `maxLines`.
 * @throws {RoP6TextError} rop6-typing-full-layout when `full` was paginated.
 */
export function roP6DeviceLines(bytes, full) {
  if (!full || !Array.isArray(full.lines) || full.lines.length !== full.totalLines) {
    throw rop6TextError('rop6-typing-full-layout (lay the text out without maxLines)');
  }
  let end = bytes.indexOf(0);
  if (end < 0) end = bytes.length;
  const last = full.lines[full.lines.length - 1];
  if (last && last.start === end && last.end === end && (end === 0 || bytes[end - 1] === 0x0a)) return full.lines.slice(0, -1);
  return full.lines;
}

/**
 * [P6-C50] One `EFont::DrawTypingString @0x1e5114` (or the full path
 * `EFont::DrawString @0x1e4e24`) as a plan for `paintRoP6DeviceText`. A row
 * with reveal null draws its device line whole; the typing row draws the
 * CalculateLine fit at maxW = reveal (`cflTagString::DrawString @0x23a378` ->
 * `GetCurLineTo(box.w)` @0x23a42c-@0x23a432 -> `CalculateLine @0x23ba58`,
 * overflow `cmp sl,r3; blo` @0x23bd26, NO progress guard: `GetCurLineTo`
 * returns NULL on zero progress @0x23c03e-@0x23c048). The walk does not stop at
 * the w-wide break: when the reveal covers the whole line and the line did not
 * end at 0x0a, the next line's leading glyphs that fit continue on the same row
 * (pen += line width). Each plan line keeps the FULL line width (x anchor:
 * `GetXByAlign` over the line object's flTextWidth @0x1e51ae-@0x1e51be) and its
 * row (`sl` steps @0x1e5216/@0x1e5324); blockLines = the frame's
 * (@0x1e5122-@0x1e513c / `GetTxtLineHeightPixel @0x1e4e56`). preLines = the
 * frame's: on the full path the y is aligned twice, first over the page block
 * (`GetYByAlign @0x1e5144`), then over the whole text by `EFont::DrawString`
 * (`GetYByAlign @0x1e4e62`); null on the typing path (one alignment).
 * @returns {{lines:{line:number,row:number,reveal:(number|null),start:number,
 *   end:number,width:number,glyphs:object[]}[], blockLines:number,
 *   preLines:(number|null), visible:number}}
 */
function appendRoP6TypingSpill(glyphs, ln, next, { reveal, ls, patchPolicy, lineIdx }) {
  const spilled = [];
  for (const g of next.glyphs) {
    const x = ln.width + g.x;
    if (!g.sp && x + g.w + ls > reveal) break;
    spilled.push({ ...g, x });
  }
  if (spilled.length === 0) return;
  if (applyRoP6Patch(patchPolicy, 'ROP6-B13', 'text.typingNoNextLineSpill', { line: lineIdx, reveal, lineW: ln.width, spilled: spilled.length })) {
    return;
  }
  for (const g of spilled) glyphs.push(g);
}

export function planRoP6TypingFrame(bytes, full, frame, opts = {}) {
  const lines = roP6DeviceLines(bytes, full);
  const ls = roP6FontSlot(opts.slot).letterSpace;
  const patchPolicy = rop6TextPolicy(opts);
  const out = [];
  let visible = 0;
  for (const r of frame.rows) {
    const ln = lines[r.line];
    if (!ln) continue; // the model never emits it (NULL line -> ret 1); defensive
    let glyphs = ln.glyphs;
    if (r.reveal !== null && r.reveal !== undefined) {
      glyphs = [];
      for (const g of ln.glyphs) {
        if (!g.sp && g.x + g.w + ls > r.reveal) break; // acc + sb > maxW (@0x23bd1c-@0x23bd28)
        glyphs.push(g);
      }
      const next = lines[r.line + 1];
      // The reveal exceeds the line width by at most budget − 1, so the walk can cross at most one break.
      if (glyphs.length === ln.glyphs.length && next && bytes[ln.end] !== 0x0a) {
        appendRoP6TypingSpill(glyphs, ln, next, { reveal: r.reveal, ls, patchPolicy, lineIdx: r.line });
      }
    }
    for (const g of glyphs) if (!g.sp) visible += 1;
    out.push({ line: r.line, row: r.row, reveal: r.reveal ?? null, start: ln.start, end: ln.end, width: ln.width, glyphs });
  }
  return { lines: out, blockLines: frame.blockLines, preLines: Number.isInteger(frame.preLines) ? frame.preLines : null, visible };
}

/** Block height `EFont::GetTxtLineHeightPixel @0x1e4a78`: lines*height +
 *  (lines-1)*lineHeight (lineHeight [EFont+0x2c] = 0: no SetLineHeight
 *  caller on these surfaces, named `txt-line-height-0`). */
export function roP6DeviceBlockHeight(lineCount, slot, lineHeight = 0) {
  return lineHeightRoP6(roP6FontSlot(slot).height, lineHeight, lineCount);
}

/** CSS colour for an ARGB u32 (0xAARRGGBB). */
export function roP6ArgbCss(argb) {
  const v = argb >>> 0;
  const a = ((v >>> 24) & 0xff) / 255;
  return `rgba(${(v >>> 16) & 0xff},${(v >>> 8) & 0xff},${v & 0xff},${Math.round(a * 1000) / 1000})`;
}

/**
 * Place a plan in a device control and paint it glyph by glyph (the device
 * draws per glyph at the pen; canvas shaping never moves a glyph). Design
 * units in, canvas pixels out (`sx`/`sy` = canvas/1280, canvas/768).
 * `x`,`y` = the DrawString anchor in design units, `align` = the DrawString
 * align byte (`GetXByAlign @0x1e4ce8`: bit2 right, bit1 centre;
 * `GetYByAlign @0x1e4d00`: bit5 bottom, bit4 centre), `fill` = the default
 * (NOL) ARGB, `alpha` 0..100 (`SetFontAlpha @0x1e49f8`), `shadow` = optional
 * ARGB/CSS shadow ink painted as a +1px offset pass under each glyph.
 * [P6-C50] optional `place.blockLines` overrides the page line count used for
 * the y anchor and block height (@0x1e5122-@0x1e5144); a plan from
 * `planRoP6TypingFrame` carries its own `blockLines`, and a plan line's
 * optional `row` sets `sl` (the row only steps on a line step
 * @0x1e5216/@0x1e5324). A full-path plan also carries `preLines`: the y is
 * first aligned over that page block (`DrawTypingString` @0x1e5122-@0x1e5144)
 * and the result aligned again over `blockLines` (`EFont::DrawString`
 * @0x1e4e56-@0x1e4e62). A plan from `layoutRoP6DeviceText` has none of these,
 * so it paints exactly as before.
 * @returns {{glyphs:number, box:({x:number,y:number,w:number,h:number}|null), lines:number}} box in design units
 */
function resolveRoP6OutlineCss(shadow) {
  if (shadow === undefined || shadow === null || shadow === 0) return null;
  if (typeof shadow === 'string') {
    const trimmed = shadow.trim();
    if (!trimmed || trimmed.toLowerCase() === 'transparent') return null;
    return trimmed;
  }
  if (!Number.isFinite(shadow) || ((shadow >>> 24) & 0xff) === 0) return null;
  return roP6ArgbCss(shadow);
}

function paintRoP6LineOutline(ctx, glyphs, { lx, gy, sx, sy, shadowCss, canStroke }) {
  if (!shadowCss) return;
  if (canStroke) {
    for (const g of glyphs) {
      if (g.sp) continue;
      ctx.strokeText(String.fromCodePoint(g.cp), (lx + g.x) * sx, gy);
    }
    return;
  }
  ctx.fillStyle = shadowCss;
  for (const g of glyphs) {
    if (g.sp) continue;
    ctx.fillText(String.fromCodePoint(g.cp), (lx + g.x) * sx + sx, gy + sy);
  }
}

export function paintRoP6DeviceText(ctx, plan, place) {
  const slot = roP6FontSlot(place.slot);
  const sx = Number.isFinite(place.sx) ? place.sx : 1;
  const sy = Number.isFinite(place.sy) ? place.sy : sx;
  const align = (place.align | 0) & 0xff;
  const blockLines = Number.isInteger(place.blockLines) ? place.blockLines
    : (Number.isInteger(plan.blockLines) ? plan.blockLines : plan.lines.length); // [P6-C50] typing: page lines, not drawn lines (@0x1e5122-@0x1e5144); full: the whole text (@0x1e4e56)
  const totalH = roP6DeviceBlockHeight(blockLines, place.slot);
  // [P6-C50] full (budget 0) path: EFont::DrawString @0x1e4e24 gets y = sl, already aligned over the page
  // block (`mov r2,sl` @0x1e536a), and aligns it again (@0x1e4e62). preLines * pitch @0x1e513c equals the
  // block height at lineHeight 0 (txt-line-height-0) for every reachable preLines >= 0.
  const yA = Number.isInteger(plan.preLines) ? alignRoP6Y(align, place.y | 0, roP6DeviceBlockHeight(plan.preLines, place.slot)) : place.y | 0;
  const y0 = alignRoP6Y(align, yA, totalH);
  let drawn = 0;
  let bx0 = Infinity;
  let by0 = Infinity;
  let bx1 = -Infinity;
  let by1 = -Infinity;
  ctx.save();
  try {
    ctx.font = roP6FontCss(place.slot, sy);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.globalAlpha = Math.max(0, Math.min(100, Number.isFinite(place.alpha) ? place.alpha : 100)) / 100;
    const deflt = typeof place.fill === 'string' ? place.fill : roP6ArgbCss(Number.isFinite(place.fill) ? place.fill : 0xffffffff);
    // Native Pack 6 EFont 1px outline (ARGB or CSS string): stroke a 1-design-px
    // rounded halo for all glyphs on each line before painting fills (matching
    // FreeType2 ±1px outline), degrading to a +1px offset pass on mock contexts
    // without strokeText.
    const shadowCss = resolveRoP6OutlineCss(place.shadow);
    const canStroke = Boolean(shadowCss && typeof ctx.strokeText === 'function');
    if (canStroke) {
      ctx.strokeStyle = shadowCss;
      ctx.lineWidth = Math.max(1, 2 * Math.min(sx, sy));
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
    }
    plan.lines.forEach((ln, i) => {
      const lx = alignRoP6X(align, place.x | 0, ln.width);
      const ly = y0 + (Number.isInteger(ln.row) ? ln.row : i) * slot.height; // [P6-C50] sl steps only on a line step
      const gy = (ly + slot.ascent) * sy;
      paintRoP6LineOutline(ctx, ln.glyphs, { lx, gy, sx, sy, shadowCss, canStroke });
      for (const g of ln.glyphs) {
        if (g.sp) continue; // a space/tab is pure advance (no ink on the device either)
        const ch = String.fromCodePoint(g.cp);
        const gx = (lx + g.x) * sx;
        ctx.fillStyle = g.color === null || g.color === undefined ? deflt : ROP6_TEXT_PALETTE[g.color];
        ctx.fillText(ch, gx, gy);
        drawn += 1;
        bx0 = Math.min(bx0, lx + g.x);
        bx1 = Math.max(bx1, lx + g.x + g.w);
        by0 = Math.min(by0, ly);
        by1 = Math.max(by1, ly + slot.height);
      }
    });
  } finally {
    ctx.restore();
  }
  return { glyphs: drawn, lines: plan.lines.length, box: drawn ? { x: bx0, y: by0, w: bx1 - bx0, h: by1 - by0 } : null };
}
