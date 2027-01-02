// @ts-check
/** GAME-PACK 3 (RoP3) HF_* glyph text drawer — pack-scoped, browser-safe.
 *
 *  Fork of src/render/rop2/text.js. The tokenizer / greedy-wrap / page-split /
 *  draw engine are REUSED VERBATIM in shape (RoP3 keeps the HF_* subsystem,
 *  renumbered) so every shell string lays out exactly as RoP2 did; the two
 *  pack-specific facts that changed are:
 *   - the CTT escape/palette table SHRANK 33 -> 25 bytes: HF_Initialize loads
 *     `count = t/CTT[0]` escape chars, each followed by an RGB triple. RoP2 had
 *     8 (`& | $ { } ' \ "`); RoP3 has SIX (` & $ { } | \ `) with a REMAPPED
 *     palette — derived from the raw t/CTT record below (not copied from RoP2):
 *       & c7c1b8 | $ a32d24 | { d78330 | } c69f59 | | ab5636 | \ 3b352c
 *     The two dropped escapes (' and ") therefore are PLAIN glyphs in RoP3
 *     (never colour sets) — the reason the palette cannot be lifted from RoP2.
 *   - the native metrics: Korean advance 11 / extent 10 (HEIGHT_HAN still 11),
 *     ASCII RoP1-style advance 7 / extent 6 (RoP3 reverted to the RoP1 ASCII
 *     metrics that the shared createBitmapFont carries — RoP2 had used 6/5).
 *  Line break is still ';' (hardcoded, consumed, +1 line advance); the backtick
 *  0x60 is still the PAUSE char (consumed, never drawn, no advance); colour
 *  escapes are consumed without drawing/advance; a trailing '&' resets. As in
 *  RoP2 there are NO embedded help-icon glyphs on this path, so a..i are plain.
 *
 *  Pure (no DOM, no I/O, deterministic); never fabricates a glyph — a code the
 *  font lacks falls through to the font's own missing-glyph diagnostic box.
 */
import { ROP3_NATIVE_METRICS } from './font.js';
import { rop3EngWidth } from './textbox.js';
import { LOGICAL_WIDTH as ROP3_LCD_WIDTH, LOGICAL_HEIGHT as ROP3_LCD_HEIGHT } from '../../../../resources/maps.js';
import { rop3Css565 } from './prim565.js';
import {
  pageGlyphCount,
  selectDialoguePage,
  slicePageForReveal,
} from '../../../../platform/shell/dialogue-pager.js';

/** RoP3 t/CTT escape -> colour, derived from the 25-byte record
 *  ([count][char][RGB]*count). The shell never sees a dropped escape as colour. */
export const /** @type {any} */ ROPE3_COLOR = Object.freeze({
  '&': '#c7c1b8',
  $: '#a32d24',
  '{': '#d78330',
  '}': '#c69f59',
  '|': '#ab5636',
  '\\': '#3b352c',
});

/** Decode the raw t/CTT into its escape->colour map: `[count][char*count]
 *  [rgb*count]` (RoP2 33 = 8 chars + 8 RGB, RoP3 25 = 6 + 6). Pure, fails
 *  closed on a length/count mismatch so the palette is checkable against the
 *  shipped record rather than trusted by eyeball. */
export function rope3ColorFromCtt(/** @type {any} */ cttBytes) {
  if (!(cttBytes instanceof Uint8Array) || cttBytes.length < 1) throw new TypeError('rop3 text: CTT must be a Uint8Array');
  const count = cttBytes[0];
  if (cttBytes.length !== 1 + count * 4) {
    throw new RangeError(`rop3 text: t/CTT length ${cttBytes.length} != 1 + ${count}*4`);
  }
  const /** @type {any} */ map = {};
  const rgbBase = 1 + count;
  for (let i = 0; i < count; i += 1) {
    const ch = String.fromCharCode(cttBytes[1 + i]);
    const at = rgbBase + 3 * i;
    map[ch] = `#${[cttBytes[at], cttBytes[at + 1], cttBytes[at + 2]].map((/** @type {any} */ b) => b.toString(16).padStart(2, '0')).join('')}`;
  }
  return Object.freeze(map);
}

export const DEFAULT_COLOR = '#ffffff';
export const PAUSE_CHAR = '`';
/* Native HF row pitch = `HEIGHT_HAN + 5 = 11 + 5 = 16` (`add r3,r3,#5`
 *  @0x6810c / @0x66524; HEIGHT_HAN 11 @0x84ec8 -> @0x63ba4). 15 was RoP1. */
export const LINE_HEIGHT = ROP3_NATIVE_METRICS.lineAdvance; // 16
/* Native four-arm wrap ladder (`EventMgr_setTextBox @0x41c70` writes the
 *  wrapped width to `+0xb0`; each arm is `lcdW - sub` where lcdW is the live
 *  logical LCD width, 240x400 per the shared DM init — DEVICE-DERIVED, so
 *  every arm below reads it live and never bakes 220/200/180/190: a baked
 *  value is correct on exactly one display. Arms kept SEPARATE, never one
 *  collapsed number (collapsing them was DIFF-3/4):
 *   - mode-0 standard (default path `@0x41cf0`): `sub r2,r2,#0x14`;
 *   - ops 48/54/59 kind (`@0x41d0c`): `sub r2,r2,#0x28`, reached via the
 *     opcode branch (`cmp #0x36 @0x41cbc` / `cmpne #0x30 @0x41cc0`) or the
 *     op59 prep flag (`ldrb [r4,#0xbc]`, `bne @0x41cfc`);
 *   - modes 9/a (`@0x41d80`): `sub r2,r2,#0x3c`;
 *   - mode-4 (`@0x41d8c`): `sub r2,r2,#0x32`.
 *  Branch order is the native order: mode-4 first, then the 48/54 opcode +
 *  prep-flag tests, then modes 9/a, else the mode-0 default. The FIFTH arm is
 *  now DECODED, not failed closed: mode 9 with a live battle face slot
 *  (`[0xc7] != 0 || [0xd0] != 0`) takes the constant 116
 *  (`mov r3,#0x74 @0x41da8`), selected by `battleFace`; without a face mode 9
 *  falls through to the 180 arm like mode 10. */
export const /** @type {any} */ ROP3_WRAP_SUB = Object.freeze({ mode0: 0x14, mode2: 0x28, mode9a: 0x3c, mode4: 0x32 });
/* Mode-9 battle-face wrap: a CONSTANT 116 (`mov r3,#0x74 @0x41da8`), NOT a
 *  function of lcdW. Reached only when a battle face slot is live
 *  (`[0xc7] != 0 || [0xd0] != 0 @0x41cd4`); without a face the mode-9 arm takes
 *  `lcdW - 0x3c` like mode 10. */
export const ROP3_BATTLE_WRAP_WIDTH = 116;
export function rop3BattleWrapWidth() {
  return ROP3_BATTLE_WRAP_WIDTH;
}
export function rop3Mode0WrapWidth(/** @type {any} */ lcdW = ROP3_LCD_WIDTH) {
  if (!Number.isInteger(lcdW) || lcdW <= ROP3_WRAP_SUB.mode0) {
    throw new RangeError(`rop3 text: live lcdW ${String(lcdW)} cannot carry the 0x14 wrap sub (read the device width, never bake)`);
  }
  return lcdW - ROP3_WRAP_SUB.mode0;
}
export function rop3Mode2WrapWidth(/** @type {any} */ lcdW = ROP3_LCD_WIDTH) {
  if (!Number.isInteger(lcdW) || lcdW <= ROP3_WRAP_SUB.mode2) {
    throw new RangeError(`rop3 text: live lcdW ${String(lcdW)} cannot carry the 0x28 wrap sub (read the device width, never bake)`);
  }
  return lcdW - ROP3_WRAP_SUB.mode2;
}
export function rop3Mode9aWrapWidth(/** @type {any} */ lcdW = ROP3_LCD_WIDTH) {
  if (!Number.isInteger(lcdW) || lcdW <= ROP3_WRAP_SUB.mode9a) {
    throw new RangeError(`rop3 text: live lcdW ${String(lcdW)} cannot carry the 0x3c wrap sub (read the device width, never bake)`);
  }
  return lcdW - ROP3_WRAP_SUB.mode9a;
}
export function rop3Mode4WrapWidth(/** @type {any} */ lcdW = ROP3_LCD_WIDTH) {
  if (!Number.isInteger(lcdW) || lcdW <= ROP3_WRAP_SUB.mode4) {
    throw new RangeError(`rop3 text: live lcdW ${String(lcdW)} cannot carry the 0x32 wrap sub (read the device width, never bake)`);
  }
  return lcdW - ROP3_WRAP_SUB.mode4;
}
/** Resolve the wrap width for one parked dialogue in native branch order.
 *  `mode`/`opcode` come from the VM dialogue; `textAuto` is the op59 prep
 *  flag (`interp[0xbc]`) — the snapshot does not carry it, so callers pass
 *  false unless they read it live (fail closed, said here). Unknown modes
 *  take the native default arm (the binary has no other branch for them). */
export function rop3WrapWidthForDialogue(/** @type {any} */ { mode = 0, opcode = null, textAuto = false, battleFace = false } = {}, /** @type {any} */ lcdW = ROP3_LCD_WIDTH) {
  if (mode === 4) return rop3Mode4WrapWidth(lcdW);
  if (opcode === 48 || opcode === 54 || textAuto === true) return rop3Mode2WrapWidth(lcdW);
  if (mode === 9) return battleFace ? rop3BattleWrapWidth() : rop3Mode9aWrapWidth(lcdW);
  if (mode === 10) return rop3Mode9aWrapWidth(lcdW);
  return rop3Mode0WrapWidth(lcdW);
}
/* Native textbox FRAME words (`EventMgr_drawTextFrame @0x47444`), device-derived
 *  so every anchor is a FUNCTION of the live logical LCD, never a baked pixel:
 *   - box top    `y = lcdH - 0x4b` (`sub r6,r6,#0x4b @0x488dc`, mode-0/3);
 *   - text pen   `x = 0xa` (`addne sb,sb,#0xa @0x474c0`), `y = boxY + 5`
 *                  (`add r8,r7,#5 @0x47478`) => `(10, lcdH - 70)`;
 *   - backdrop   `DM_FillRectBlendingRGB(0, y, lcdW, lcdH - y)` (`@0x47658`)
 *                  with colour `0x004b4a4a` (`ldr ip,[pc,#0x358] @0x4764c` ->
 *                  literal `@0x479ac`) at blend level 3 (`mov ip,#3 @0x47644`).
 *  The level-3 blend LUT is runtime-rebuilt (pack-2 lesson, see
 *  `.analysis/rop3/select-paint-build.md` §7), so the canvas approximation is a
 *  full-coverage 50/50 (`blendPct 50`) — the committed pack-2/RoP3-select
 *  backdrop-blend convention, NOT 3/15 nor 3/255. */
export const /** @type {any} */ ROP3_TEXTBOX_SHEET = Object.freeze({
  rgb: '#4b4a4a', rgbWord: 0x004b4a4a,
  blendLevel: 3, blendPct: 50, call: 0x38fb0,
  boxSub: 0x4b, textX: 0xa, textYAdd: 5,
  boxY: (/** @type {any} */ lcdH) => {
    if (!Number.isInteger(lcdH) || lcdH <= 0x4b) throw new RangeError(`rop3 text: live lcdH ${String(lcdH)} cannot carry the 0x4b box sub`);
    return lcdH - 0x4b;
  },
  textOrigin: (/** @type {any} */ lcdH) => ({ x: 0xa, y: lcdH - 0x46 }),
  backdrop: (/** @type {any} */ lcdW, /** @type {any} */ lcdH) => {
    const y = lcdH - 0x4b;
    return { x: 0, y, w: lcdW, h: lcdH - y };
  },
});

/* Native next-page marker (`EventMgr_drawDnArrow @0x42204`): GUI children 17
 *  (0x11) at `(x+3, y)` and 18 (0x12) at `(x, y)` with `x = lcdW - 0x13`,
 *  `y = lcdH - 0x19` (`sub r1,r1,#0x19 @0x47600`, `sub r0,r0,#0x13 @0x47604`),
 *  drawn ONLY while `MainFrame.frame % 10 <= 4` (magic `0x66666667 /10`
 *  @0x42220, `cmp r2,#4 @0x4223c`) — 5 on / 5 off. Art = the served `i/MGR_GUI`
 *  record (manifest rec 82) children 17/18, the same cells the select clock
 *  uses (`EventMgr_drawContinue @0x42094`). */
export const /** @type {any} */ ROP3_TEXTBOX_MARKER = Object.freeze({
  record: 'i/MGR_GUI', recordIndex: 82,
  nameBoxChild: 16,
  xSub: 0x13, ySub: 0x19,
  blinkPeriod: 10, blinkOn: 5,
  cells: Object.freeze([Object.freeze({ child: 17, sprite: 0x11, dx: 3 }), Object.freeze({ child: 18, sprite: 0x12, dx: 0 })]),
  x: (/** @type {any} */ lcdW) => lcdW - 0x13,
  y: (/** @type {any} */ lcdH) => lcdH - 0x19,
  /** Blink phase from the live MainFrame counter; a missing counter fails
   *  closed (no marker rather than a guessed phase). */
  visible: (/** @type {any} */ frame) => Number.isFinite(frame) && frame >= 0 && (Math.trunc(frame) % 10) <= 4,
});
/** Native per-op page budgets (`interp[0xb8]`, authored alongside the
 *  setTextBox calls per opcodes.md): ops 48/54/59 (mode-2, 5-line box) = 5;
 *  op 55 (gameover text, `[0xb8]=3`) = 3; op 60 (fullscreen, mode 1) =
 *  `(screenH-0x13)/(lineH+7)` with live lcdH. Everything else inherits the
 *  port's existing default 3 (native default unpinned in this budget — fail
 *  closed at DIALOGUE_MAX_LINES, said here). Arms kept separate. */
export const /** @type {any} */ ROP3_DIALOGUE_LINES_PER_OP = Object.freeze({ 48: 5, 54: 5, 59: 5, 55: 3 });
export const ROP3_OP60_HEIGHT_SUB = 19; // screenH-0x13 per opcodes.md (@0x4a608 family)
export const ROP3_OP60_STRIDE_ADD = 7; // (s8)lineH+7 per opcodes.md
export function rop3DialogueLinesPerPage(/** @type {any} */ opcode = null, /** @type {any} */ { lcdH = ROP3_LCD_HEIGHT, lineHeight = LINE_HEIGHT } = {}) {
  if (opcode === 48 || opcode === 54 || opcode === 59) return ROP3_DIALOGUE_LINES_PER_OP[48];
  if (opcode === 55) return ROP3_DIALOGUE_LINES_PER_OP[55];
  if (opcode === 60) {
    if (!Number.isInteger(lcdH) || lcdH <= ROP3_OP60_HEIGHT_SUB) {
      throw new RangeError(`rop3 dialogue: live lcdH ${String(lcdH)} cannot carry the op60 H-19 numerator (read the device height, never bake)`);
    }
    return Math.trunc((lcdH - ROP3_OP60_HEIGHT_SUB) / ((lineHeight - 5) + ROP3_OP60_STRIDE_ADD));
  }
  return DIALOGUE_MAX_LINES;
}
export const DIALOGUE_WIDTH = rop3Mode0WrapWidth();
export const DIALOGUE_MAX_LINES = 3;
export const ROPE3_ASCII_ADVANCE = ROP3_NATIVE_METRICS.asciiAdvance; // 7
export const ROPE3_ASCII_EXTENT = ROP3_NATIVE_METRICS.asciiExtent; // 6
export const ROPE3_KOREAN_ADVANCE = ROP3_NATIVE_METRICS.koreanAdvance; // 11
export const ROPE3_KOREAN_EXTENT = ROP3_NATIVE_METRICS.koreanExtent; // 10
const COLOR_CHARS = new Set(Object.keys(ROPE3_COLOR));

function isAsciiCode(/** @type {any} */ ch) {
  const code = ch.codePointAt(0);
  return code >= 32 && code <= 126;
}

/* Native RoP3 advance: Korean 11; ASCII is PROPORTIONAL — every HF drawer
 *  and span counter reads HF_getRealEngWidth @0x62d40 (the _iWidthEng
 *  @0xa808c table for 0x20..0x7d, WIDTH_ENG 7 otherwise) and advances
 *  width + 1 (' ' 4, '.' 3, '?' 7 ...). Proven on the whole corpus by
 *  tests/rop3-parity-dialogue.test.js (the former fixed 7 was WIDTH_ENG). */
export function rope3CharAdvance(/** @type {any} */ ch) {
  return isAsciiCode(ch) ? rop3EngWidth(ch) + 1 : ROPE3_KOREAN_ADVANCE;
}

/** Native RoP3 occupied extent (the wrap test pen + w > width): ASCII the
 *  real width, Korean REAL_WIDTH_HAN 10. */
export function rope3CharExtent(/** @type {any} */ ch) {
  return isAsciiCode(ch) ? rop3EngWidth(ch) : ROPE3_KOREAN_EXTENT;
}

/** Tokenize RoP3 source: CTT colour escapes, `;` newline, 0x60 pause, else glyph. */
export function tokenizeRoP3(/** @type {any} */ rawText) {
  if (typeof rawText !== 'string') throw new TypeError('rop3 text: rawText must be a string');
  const /** @type {any} */ tokens = [];
  let i = 0;
  for (const ch of rawText) {
    if (ch === ';') tokens.push({ type: 'newline', raw: ch, rawIndex: i });
    else if (ch === PAUSE_CHAR) tokens.push({ type: 'pause', raw: ch, rawIndex: i });
    else if (COLOR_CHARS.has(ch)) tokens.push({ type: 'color', color: ROPE3_COLOR[ch], raw: ch, rawIndex: i });
    else tokens.push({ type: 'glyph', char: ch, raw: ch, rawIndex: i });
    i += ch.length;
  }
  return tokens;
}

/**
 * Lay out one dialogue/notice string into pages of positioned glyph items.
 * Greedy wrap by occupied extent; only ';' forces a line; pause tokens consume
 * no draw/advance; pages split at maxLines; overflow never dropped.
 */
export function layoutRoP3Text(/** @type {any} */ rawText, /** @type {any} */ {
  font = null, width = DIALOGUE_WIDTH, maxLines = DIALOGUE_MAX_LINES, lineHeight = LINE_HEIGHT,
  defaultColor = DEFAULT_COLOR, suppressWrappedSpace = false,
} = {}) {
  if (!Number.isInteger(width) || width < 1) throw new RangeError('rop3 text: width >= 1');
  if (!Number.isInteger(maxLines) || maxLines < 1) throw new RangeError('rop3 text: maxLines >= 1');
  const tokens = tokenizeRoP3(rawText);
  const /** @type {any} */ pages = [];
  let /** @type {any} */ lines = [];
  let /** @type {any} */ items = [];
  let pen = 0;
  let color = defaultColor;
  let hasDrawable = false;

  const commitLine = () => {
    lines.push(Object.freeze({ items: Object.freeze(items), width: pen, lineIndex: lines.length }));
    items = [];
    pen = 0;
    hasDrawable = false;
    if (lines.length >= maxLines) {
      pages.push(Object.freeze({ pageIndex: pages.length, lines: Object.freeze(lines) }));
      lines = [];
    }
  };

  for (const tok of tokens) {
    if (tok.type === 'color') { color = tok.color; continue; }
    if (tok.type === 'pause') continue;
    if (tok.type === 'newline') { commitLine(); continue; }
    const adv = rope3CharAdvance(tok.char);
    const ext = rope3CharExtent(tok.char);
    if (!hasDrawable && tok.char === ' ') { continue; }
    // HF_DrawTextAnchorH2 @0x68060: the leading-space test (`cmp r4,#0x20;
    // cmpeq pen,#0`) sits at the TOP of the glyph loop, and an overflow
    // re-enters that loop before admitting the next byte (@0x68084). A space
    // that itself causes the wrap is therefore skipped on the new line.
    if (pen + ext > width && hasDrawable) {
      commitLine();
      if (suppressWrappedSpace && tok.char === ' ') continue;
    }
    items.push(Object.freeze({
      kind: 'glyph', char: tok.char, x: pen, drawX: pen, advance: adv, extent: ext, color, rawIndex: tok.rawIndex,
    }));
    pen += adv;
    hasDrawable = true;
  }
  if (hasDrawable) commitLine();
  if (lines.length > 0 || pages.length === 0) {
    pages.push(Object.freeze({ pageIndex: pages.length, lines: Object.freeze(lines) }));
  }
  return Object.freeze({ rawText, width, maxLines, lineHeight, pages: Object.freeze(pages) });
}

/* Menu/Help page layout: the HF_DrawTextAnchorH2 path, whose leading-space
 *  test sits at the top of the glyph loop and is re-evaluated after a wrap
 *  (@0x68060..0x68084). Dialogue layout keeps its own (PanicR) page split. */
export function layoutRoP3HfText(/** @type {any} */ rawText, /** @type {any} */ options = {}) {
  return layoutRoP3Text(rawText, { ...options, suppressWrappedSpace: true });
}

/** Draw one laid-out page (glyph runs) with the RoP3 bitmap font. */
export function drawRoP3Page(/** @type {any} */ ctx, /** @type {any} */ font, /** @type {any} */ page, /** @type {any} */ originX, /** @type {any} */ originY, /** @type {any} */ { lineHeight = LINE_HEIGHT } = {}) {
  if (!ctx || typeof ctx.fillRect !== 'function') throw new TypeError('rop3 text: ctx required');
  if (!page || !Array.isArray(page.lines)) throw new TypeError('rop3 text: page.lines required');
  let drawn = 0;
  for (const line of page.lines) {
    for (const it of line.items) {
      if (font && typeof font.drawGlyph === 'function') {
        const color = it.color ? rop3Css565(it.color) : '#ffffff';
        font.drawGlyph(ctx, it.char, originX + it.drawX, originY + (line.lineIndex ?? 0) * lineHeight, color);
        drawn += 1;
      }
    }
  }
  return drawn;
}

/** HF_GetWidth-style pen advance for one string (escape + pause consume nothing;
 *  `;` breaks lines and the WIDEST line wins). */
export function rope3TextWidth(/** @type {any} */ rawText) {
  let pen = 0;
  let best = 0;
  for (const tok of tokenizeRoP3(rawText)) {
    if (tok.type === 'color' || tok.type === 'pause') continue;
    if (tok.type === 'newline') { if (pen > best) best = pen; pen = 0; continue; }
    pen += rope3CharAdvance(tok.char);
  }
  return Math.max(pen, best);
}

/* HF_GetWidth2 @0x62e3c per-line bounded measurement for HF anchor positioning.
 *  Initialises measured width to 1 (0x62e64). Adds each glyph's advance.
 *  If adding a glyph causes the width to exceed maxW (> 0), returns the prior
 *  width before that glyph (@0x62ea4 -> @0x62f24). Returns 0 if width is 1. */
export function rop3HfLineWidth(/** @type {any} */ line, /** @type {any} */ maxW = 0) {
  let w = 1;
  if (!line?.items) return 0;
  let hasAdv = false;
  for (const it of line.items) {
    const adv = it.advance ?? it.glyph?.advance;
    if (typeof adv === 'number') {
      hasAdv = true;
      const next = w + adv;
      if (maxW > 0 && next > maxW) return w;
      w = next;
    }
  }
  if (!hasAdv && typeof line.width === 'number' && line.width > 0) {
    const next = 1 + line.width;
    return (maxW > 0 && next > maxW) ? line.width : next;
  }
  return w === 1 ? 0 : w;
}

/** The page a dialogue host should draw for a `pageIndex` (backed by `dialogue-pager.js`). */
export function rope3DialoguePage(/** @type {any} */ layout, /** @type {any} */ pageIndex = 0) {
  return selectDialoguePage(layout, pageIndex);
}

/** HF_GetLineCount parity: wrapped line count at `width` (same engine as
 *  layoutRoP3Text) — the credits/row height source. */
export function rope3LineCount(/** @type {any} */ rawText, /** @type {any} */ width = DIALOGUE_WIDTH) {
  return layoutRoP3Text(rawText, { width, maxLines: 999, lineHeight: 16 }).pages[0].lines.length;
}

/** Reveal only the first `revealed` glyph items of a page (typewriter). */
export function sliceRoP3PageForReveal(/** @type {any} */ page, /** @type {any} */ revealed) {
  return slicePageForReveal(page, revealed);
}

/* ============================ the typewriter reveal ======================= */

/** Total drawable glyph items of a laid-out page. */
export function rop3PageGlyphCount(/** @type {any} */ page) {
  return pageGlyphCount(page);
}

/* One typewriter tick over a laid-out page — the RoP3 twin of the cursor
 *  write `_eventManager+0x98`. `EventMgr_tickTextBox @0x48384` calls
 *  `EventMgr_setCurLineLength @0x4823c` and its standard-text arm (@0x482f4)
 *  runs `bl HF-family @0x6343c` with r0=[em,#0x98] and stores the result
 *  back: `str r0,[r4,#0x98] @0x48314`. HF consumes EXACTLY ONE printable
 *  glyph per call and walks over spaces (a space lands with the glyph that
 *  follows), and @0x482ac-@0x482b4 clamps: `cmp r3(new),[+0x9c]` ->
 *  `strgt +0x9c -> +0x98` (the cursor never passes the page length).
 *  `EventMgr_isProceedTalk @0x417bc` is exactly `cursor(+0x98) <
 *  length(+0x9c)` (ldr/ldr/cmp/movge 0/movlt 1) — the revealed-prefix paint
 *  (`EventMgr_drawTextFrame @0x47570` reads [+0x98]) and the marker swap run
 *  on it. `cursor` is items revealed so far; returns the next cursor. */
export function rop3RevealNextGlyph(/** @type {any} */ page, /** @type {any} */ cursor) {
  const items = page.lines.flatMap((/** @type {any} */ line) => line.items);
  const total = items.length;
  let i = Math.max(0, Math.min(total, Number.isInteger(cursor) && cursor > 0 ? cursor : 0));
  while (i < total) {
    i += 1; // consume the next item...
    if (items[i - 1].char !== ' ') break; // ...a printable glyph lands the tick
  }
  return Math.min(total, i); // the @0x482b0-4 strgt clamp
}

/* ===================== dialogue box mode arms (@0x48874) =================== */
/* [p3-G2] audit dialogue-mode-y-arms-unwired. `EventMgr_drawText @0x48874`
 *  dispatches the box Y over a jump table (@0x488a8, `sub #1; cmp #8; addls
 *  pc @0x488a0-4`) — EIGHT arms, all re-derived from the shipped words:
 *    mode 0/3  @0x488d0: y = lcdH - 0x4b          (sub #0x4b @0x488dc)
 *    mode 1    @0x48950: y = 2                    (mov r6,#0x20000 @0x48950)
 *    mode 2    @0x48958: y = CY - ((min(lines,5)-1)*5 >> 1)
 *              (line count @0x4896c, `movge #5` clamp @0x48990-4,
 *               `sub r6,r6,r3,asr #17` @0x489b4 — 5-line CY-centring)
 *    mode 4    @0x489d8: y = CY - 0x4a, pen +10   (sub #0x4a @0x489e4;
 *               MenuFrame_DrawPopupY @0x784ec bl @0x489f0; y+=10 @0x47714)
 *    mode 5/6/7 @0x489f8: y = Map_getShowY(0x72378) + Map_getShowH(0x723c0) - 0x4d (@0x48a10)
 *    mode 8    @0x48a1c: y = showY + showH - (lines*5 + 0x13) (@0x48a44-0x48a54)
 *    mode 9    @0x489c0: y = CY - 0x5d            (sub #0x5d @0x489cc)
 *    default (>=10 or <0) takes the mode-0 arm @0x488a8 entry (table slot 0).
 *  The grey sheet fill `DM_FillRectBlendingRGB @0x47658` runs ONLY while
 *  flag = (mode <= 1) (`cmp r2,#1; movgt 0; movle 1 @0x4891c-24`, consumed by
 *  `subs sl,r2; bne 0x47620 @0x4744c-60`) — modes 2+ never paint it.
 *  Align ladder in `EventMgr_drawTextFrame @0x47444`: centre for modes 2/4/6
 *  (@0x47494-9c -> @0x47518 / @0x4784c: sb = [lcdG,#0x48] CX), right for
 *  3/7/8 (@0x474a8-0x474d0: edge = (lcdW <= showW ? lcdW : showX+showW),
 *  `sub sb,#0xa @0x474f0`), left pen +10 for everything else (@0x474c0).
 *  Text pen y = boxY + 5 (`add r8,r7,#5 @0x47478`); mode 4 gets +10 more.
 *  The next-page marker moves for mode 4: @0x475b0 -> @0x47858-88 blits
 *  `drawDnArrow @0x42204` at (lcdW-0x13, CY-0x20) instead of
 *  (lcdW-0x13, lcdH-0x19) (@0x47890-478b4). */
export const /** @type {any} */ ROP3_TEXTBOX_MODE_ARMS = Object.freeze({
  sheetBoxSub: 0x4b,
  mode1Y: 2,
  mode2BoxSub: 0, // CY - ((min(lines,5)-1)*5 >> 1)
  mode2Clamp: 5, // movge #5 @0x48994
  mode4Sub: 0x4a,
  mode4PenAdd: 0xa,
  mode567Sub: 0x4d,
  mode8Base: 0x13,
  mode8LineMul: 5,
  mode9Sub: 0x5d,
  leftPen: 0xa,
  rightPenSub: 0xa,
  rowPenAdd: 5,
});

/* Resolve ONE dialogue mode's box for a frame: { boxY, penX, penY, align,
 *  sheet, marker } — every value a FUNCTION of the live display words and
 *  (for modes 5..8) the live room show rect `show = {x,y,w,h}` (Map_getShow*
 *  @0x72354/@0x72378/@0x7239c/@0x723c0 — the port twin rop3RoomViewRect).
 *  `lines` is the CURRENT page's line count (the mode-2/8 arms read the
 *  wrapped height like the native [em,#0x86]/[#0xa4] users). A mode-5..8 box
 *  without a show rect fail-closes to the mode-0 arm, named by the caller. */
export function rop3DialogueBoxArms(/** @type {any} */ mode = 0, /** @type {any} */ { lcdW, lcdH, show = null, lines = 1 } = {}) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH)) {
    throw new RangeError(`rop3 text: box arms need live integer lcdW/lcdH, got ${String(lcdW)}/${String(lcdH)}`);
  }
  const A = ROP3_TEXTBOX_MODE_ARMS;
  const CY = Math.trunc(lcdH / 2); // [lcdG,#0x4a] (DM_Initialize @0x3f644-64)
  const mk = (/** @type {any} */ boxY, /** @type {any} */ align, /** @type {any} */ extra = {}) => ({
    boxY, align,
    penX: align === 'left' ? A.leftPen : (lcdW >> 1),
    penY: boxY + A.rowPenAdd + (extra.yAdd ?? 0),
    sheet: mode <= 1 ? { x: 0, y: boxY, w: lcdW, h: lcdH - boxY } : null, // @0x4891c-24 flag = (mode<=1), consumed @0x47460
    marker: extra.marker ?? { x: lcdW - 0x13, y: lcdH - 0x19 }, // @0x47890-478b4 (mode 4 twin @0x47858-88)
    rightEdge: align === 'right'
      ? (show !== null && lcdW > show.x + show.w ? show.x + show.w : lcdW) - A.rightPenSub // @0x474d0-0x474f0 / @0x47950
      : null,
    popupFrame: extra.popupFrame ?? null,
  });
  switch (mode) {
    case 1: return mk(A.mode1Y, 'left'); // y=2 full-screen notice, sheet (mode<=1)
    case 2: {
      const n = Math.max(1, Math.min(Number.isInteger(lines) ? lines : 1, A.mode2Clamp)); // @0x48990-4 movge #5 clamp
      return mk(CY - (((n - 1) * 5) >> 1), 'center'); // @0x489b4 sub r6,r6,r3,asr#17
    }
    case 4: return mk(CY - A.mode4Sub, 'center', {
      yAdd: A.mode4PenAdd, // add r8,r8,#0xa @0x47714
      marker: { x: lcdW - 0x13, y: CY - 0x20 }, // @0x47868 sub r1,r1,#0x20
      popupFrame: { x: lcdW >> 1, y: CY - A.mode4Sub + 15, child: 0x16, record: 'i/MGR_GUI' }, // MenuFrame_DrawPopupY @0x784ec: 0x16 centred (CX, y+H/2) @0x785a8-0x785c4
    });
    case 5: case 6: case 7:
      return mk((show === null ? lcdH - A.sheetBoxSub : show.y + show.h) - A.mode567Sub, mode === 6 ? 'center' : (mode === 7 ? 'right' : 'left'));
    case 8:
      return mk((show === null ? lcdH : show.y + show.h) - (Math.max(1, Number.isInteger(lines) ? lines : 1) * A.mode8LineMul + A.mode8Base), 'right');
    case 9: return mk(CY - A.mode9Sub, 'left');
    default: return mk(lcdH - A.sheetBoxSub, mode === 3 ? 'right' : 'left'); // mode 0/3/default arm @0x488d0
  }
}

/* Draw one laid-out page under the native align ladder: 'left' starts the
 *  pen at x, 'center' centres each line on x (@0x47518 sb = [lcdG,#0x48]),
 *  'right' ends each line at x (the edge already carries the -10 @0x474f0). */
export function drawRoP3PageAligned(/** @type {any} */ ctx, /** @type {any} */ font, /** @type {any} */ page, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ { align = 'left', lineHeight = LINE_HEIGHT } = {}) {
  if (!page || !Array.isArray(page.lines)) throw new TypeError('rop3 text: page.lines required');
  let drawn = 0;
  for (const line of page.lines) {
    let dx = x;
    if (align === 'center') dx = x - Math.round((line.width ?? 0) / 2);
    else if (align === 'right') dx = x - (line.width ?? 0);
    const originY = y + (line.lineIndex ?? 0) * lineHeight;
    for (const it of line.items) {
      if (font && typeof font.drawGlyph === 'function') {
        const color = it.color ? rop3Css565(it.color) : '#ffffff';
        font.drawGlyph(ctx, it.char, dx + it.drawX, originY, color);
        drawn += 1;
      }
    }
  }
  return drawn;
}
