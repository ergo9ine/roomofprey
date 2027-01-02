// @ts-check
/* RoP4 dialogue + select-box layout: markup segments -> lines/pages/bars (P6).
 *
 *  NEW module: takes decoded data in, emits layout out, imports no VM.
 *  Input is the segment list from `./markup.js`
 *  ({t:'text',s} | {t:'nl'} | {t:'color',color} | {t:'pause'} |
 *   {t:'look',n,raw} | {t:'speed',n} | {t:'outline',n}); output is laid-out
 *  lines grouped into pages, plus the select-box bar/cursor/question layout.
 *  No DOM, no fs, no pixels: asserts on segment lists, line breaks, page
 *  boundaries, bar positions and counts only.
 *
 *  Guest authority per rule (all `libroomofprey4.arm32` file offsets):
 *  - `;` LINE BREAK: `EFont::GetByteLenPrintable 0x7c22c` (`cmp fp,#0x3b
 *    0x7c2dc`, line++ 0x7c2e0); consumed as newline in
 *    `EFont::DrawSDKString 0x7c6d8` (0x7cd78/0x7cbb0/0x7ca38/0x7ce18 ->
 *    newline 0x7d048).
 *  - backtick PAGE BREAK (pause-delimited reveal stage): `EFont::IsPauseChar
 *    0x7bcec`; `DrawSDKString` consumes it zero-width (`cmp #0x60 0x7cd1c`
 *    -> `add r4,r4,#1 0x7c97c`, never drawn) — the sole zero-width
 *    time-stop in the draw path (colors/speed/motion change state, `;`
 *    breaks the line, none of them waits). The staged reveal is owned by
 *    the EventMgr typewriter: `KeyPressedInTextBox 0x85874` two-phase tap
 *    (first tap completes the current stage `0x85914-1c`, second tap
 *    advances `0x85920-50` via `SetCurLineLength 0x848c4`), and
 *    `TickTextBox 0x84a50` feeds the same routine every tick. Corpus shape
 *    agrees: 1,824/1,911 pauses follow `.`/`!`/`?` (segment-end stop) and
 *    the df172 e2 tutorial holds 3 pause-delimited segments (see
 *    `tests/fixtures/rop4-markup/spots.json` `pages: 3`).
 *    RESIDUAL UNKNOWN (inherited from markup.js): tap-vs-timed wait
 *    mechanics — a page here is a reveal stage, not a proven tap gate.
 *  - colours: `EFont::GetColorByColorChar 0x7bd34` (`&`->0 `|`->1 `$`->2
 *    `{`->3 `}`->4, else -1); 5-word RGB table at fileoff 0xe6ae8
 *    (re-exported as palette; FColor-vs-BColor slot roles UNKNOWN, see
 *    `DrawSDKString 0x7cdb8/0x7cdc0` per markup.js).
 *  - zero-width events (recorded on the line, never break it):
 *    `>` speed +2 units -> `SetTextSpeed 0x7e6f4` (0x7cd24/0x7cccc);
 *    `_` outline +2 -> `SetOutColorType 0x7c068` (0x7cf88);
 *    `#` look +3 (`#1D`) / +4 (3-digit) -> `SetTalkerMotion 0x7ddfc`
 *    (0x7d0b4/0x7ce78, `cmp #0x31 0x7cd54`).
 *  - advances (EFont UTF-16 layout engine over SDKString):
 *    `GetRealHanWidth 0x7bd2c` returns constant 10 — every wide (CP949
 *    double-byte) glyph advances 10; `GetRealEngWidth 0x7bf9c` returns 3
 *    for U+0020, 7 outside U+0021..U+007E, else `getSubStringSize 0x7833c`
 *    (per-face MXFont measure; cell assignment UNKNOWN per mxfont.js, so
 *    ASCII 0x21..0x7E advances are UNKNOWN, counted not guessed).
 *    Han-vs-Eng PATH selection branch itself is unaudited: wide chars are
 *    measured at 10 under the documented model assumption (every non-ASCII
 *    corpus char is a CP949 wide unit; single bytes 0x80..0xFF take the Eng
 *    rule and measure 7).
 *  - select box: ops 104-107 share `SetSelect 0x874e4` case `0x8b420`;
 *    bar count from `Menu::SetSelMenu 0xab65c` (sb/maxsel 3 for 104/106, 2
 *    for 105/107); cursor bounded by `Menu::SetCurSel 0xab6fc`
 *    (`ldrsh [menu,#2]` maxsel, `cmp` + reject when asked >= maxsel);
 *    `DrawSelect 0x85f54` draws sb bars; question box iff 106/107 (the
 *    `bls 0x876d8` SetTextBox tail); timer byte unsigned seconds, 0 =
 *    untimed. The countdown of a timed select belongs to the choice box
 *    (DrawSelect -> DrawSTimer 0x85a3c, src/game/rop4/select4.js over
 *    `../core/select-timer.js`): SetSelect arms the clock paused (STimerPause(1)
 *    0x875d4 / 0x876fc), the first highlighted bar starts it (0x85f9c-
 *    0x85fb4), and when it runs out while the box waits it answers the
 *    highlighted bar (0x85b10-0x85b28 -> SetSelectOkKey 0x85f10). A box
 *    nobody touched never runs out. The layout below names that rule
 *    (`timer.expiry`) and models nothing of the clock.
 *  - select origins are PARAMETRIC (never a frozen rect): text-origin
 *    immediates pinned by `tests/rop4-selectrects.test.js` — pitch 31
 *    (`add r8,#0x1f 0x860ec`), x-centre `sub r3,r1,#0x3f 0x86098`
 *    (ops 104/105) vs `#0x3b/#0x36/#0x39 0x86154/0x861d0/0x861ac`
 *    (ops 106/107 slots 0/1/2), y-base +61 (`add r8,#0x3d 0x86118`,
 *    ops 106/107), y-biases −88 (`mov #0xff00 0x85fe4` + `add #0xa8
 *    0x85ff4`, op 104) vs −57 (`mov #0x10000 0x85fe8` + `sub #0x39
 *    0x85ffc`, else) selected by `cmp r1,#0x68 0x85ff8` — with the two
 *    live halfwords `S+6 = W−40` (`sub #0x28 0xa7a60`) and `S+8 = H`
 *    (`strh 0xa7a48`) written once per scene load by `Scene::InitVar
 *    0xa7a04` from `getGraphics 0x97c1c`, traced by
 *    `tests/rop4-graphics-metrics.test.js` to `nativeInitDisplay 0xdbf34`
 *    (genuinely DEVICE-QUERIED; `U16[S+2]`/`U16[S+4]` read constant zero).
 *    Reduced with `cx = (W−40)>>1`: ops 104/105 → `x = cx−0x3f`,
 *    `y = H+bias+31·slot`; ops 106/107 → `x = cx−{0x3b,0x36,0x39}[slot]`,
 *    `y = 61+31·slot`; the `bls` dispatch selects exactly {106,107}.
 *    NO bar width or height exists image-wide (BL-closure over
 *    `0x85f54`–`0x861e8`: 8 callees, sole text sink `DrawOutText 0x7d570`,
 *    no fill-rect / blit) — the native answers touch by component id +
 *    sub-index (`onReleasedComponent`), so the port resolves a tap to
 *    (park id, slot), never to a pixel rect (`ROP4_SELECT_GEOMETRY` +
 *    `resolveRoP4SelectSlot` below; `layoutRoP4Select` bars still carry no
 *    rect for this reason).
 *
 *  Named UNKNOWNs (emitted, never guessed): line height, dialogue box rect,
 *  frozen bar rects (underivable by construction — no width/height immediate
 *  exists; origins are parametric per ROP4_SELECT_GEOMETRY below), bar
 *  stacking order beyond the pitch-31 bands, native initial cursor, ASCII
 *  per-glyph advances, pause wait mechanics, FColor/BColor slot roles.
 */

import {
  ROP4_MARKUP_PALETTE,
} from './markup.js';
/* Palette indices 0..4 (RGB words at fileoff 0xe6ae8; see markup.js). */
export const ROP4_DIALOGUE_PALETTE = ROP4_MARKUP_PALETTE;

/* `EFont::GetRealHanWidth 0x7bd2c`: constant advance for wide glyphs. */
export const ROP4_DIALOGUE_HAN_ADVANCE = 10;
/* `EFont::GetRealEngWidth 0x7bf9c`: U+0020 advances 3. */
export const ROP4_DIALOGUE_SPACE_ADVANCE = 3;
/* `EFont::GetRealEngWidth 0x7bf9c`: outside U+0021..U+007E advances 7. */
export const ROP4_DIALOGUE_OTHER_ADVANCE = 7;

/* DrawTextFrame body line pitch: `add sb,sb,#0x15 0x84108` (line 2 = y+21).
 *  Role by address only (second `0x7d8ec` draw takes y+0x15). */
export const ROP4_DIALOGUE_BODY_PITCH = 21;
/* DrawText mode-2 row pitch: `mov r4,#0xb 0x84460` (11). */
export const ROP4_DIALOGUE_MODE2_PITCH = 11;
/* DrawText mode-2 line-count clamp: `cmp r3,#5 0x84450` + `movge r3,#5
 *  0x84454` (at most 5 rows). */
export const ROP4_DIALOGUE_MODE2_MAXLINES = 5;
/* DrawTextBackGround insets: `add r2,lr,#0x2a 0x84664` / `sub ip,ip,#0x2a
 *  0x84674` (box shrinks the display-derived rect by 42 on each inset edge;
 *  entry `push 0x8450c`). */
export const ROP4_DIALOGUE_BG_INSET = 0x2a;
/* Mode-4 frame pre-adjust: `add r7,r7,#0x5a0000 0x84208` (+0x5a halfword).
 *  Applied to the r7 frame origin ahead of the arm, not inside the y arm. */
export const ROP4_DIALOGUE_MODE4_PRE = 0x5a;
/* Mode-9 frame pre-adjust: `sub r7,r7,#0x5a 0x8422c` (−90). Same: frame
 *  origin, not the y arm. */
export const ROP4_DIALOGUE_MODE9_PRE = -90;
/* Mode-2/6 fast-path pre-adjust: `sub r7,r7,#0x16 0x84020` (−22). */
export const ROP4_DIALOGUE_MODE26_PRE = -22;

/* Wrap width source rule (DrawTextFrame 0x83e40 / EFont path 0x7d8ec).
 *
 *  Native wraps at a width parameter: single check site `ldr ip,[sp,#0x34]
 *  0x7ca20` + `cmp ip,r3 0x7ca2c` / `bge 0x7ca30 -> 0x7cbb0`. The
 *  display-W path (`0x7d8ec`, the two DrawTextFrame body draws 0x840cc /
 *  0x84138) feeds RAW display W — `ldr r3,[r0,#0x20] 0x7d90c` with no
 *  margin subtraction — i.e. the live getGraphics 0x97c1c value. The
 *  one-shot path (`0x7d404` 0x83fb0) feeds a struct pointer as width
 *  (`ldr r5,[r5,sl] 0x83f48`, `mov r3,r5 0x83f84`: effectively never
 *  wraps). Single value per path — NO ladder (no lcdW-0x14/0x28/0x3c/0x32
 *  arms anywhere in 0x83e40..0x84360).
 *
 *  Port rule: every wrap entry below takes its width as a LIVE caller
 *  argument (the host reads it from the live canvas per paint/tap — the
 *  host-side getGraphics equivalent) and fail-closes when it is missing.
 *  No width literal lives in this module: a baked width is correct on
 *  exactly one display.
 */
export const ROP4_DIALOGUE_WRAP = Object.freeze({
  source: 'live display W (getGraphics @0x97c1c; ldr r3,[r0,#0x20] @0x7d90c, no subtraction)',
  checkSite: 'ldr ip,[sp,#0x34] @0x7ca20; cmp ip,r3 @0x7ca2c; bge @0x7ca30 -> @0x7cbb0',
  ladder: 'none: single value per path (display-W @0x7d8ec vs pointer-W @0x7d404)',
});

/* Grounded advance of one JS char for wrap accounting (same cell model as
 *  measureRoP4Run: han x10 0x7bd2c, space x3 / other x7 0x7bf9c).
 *  ASCII U+0021..U+007E measures UNKNOWN (0x7833c) and accounts 0 here, so
 *  wrapping is conservative: a line we break truly overflows (its grounded
 *  width alone exceeds W); a heavily-ASCII line may wrap late — named, not
 *  guessed. */
/**
 * @param {any} ch
 */
export function rop4GlyphAdvance(ch) {
  if (typeof ch !== 'string') fail('wrap', 'glyph must be a string');
  const cp = ch.codePointAt(0);
  if (cp === 0x20) return ROP4_DIALOGUE_SPACE_ADVANCE;
  if (cp >= 0x21 && cp <= 0x7e) return 0;
  if (cp > 0xff) return ROP4_DIALOGUE_HAN_ADVANCE;
  return ROP4_DIALOGUE_OTHER_ADVANCE;
}

/* Require a live display width (fail-closed: never bake, never default). */
/**
 * @param {any} widthPx
 * @param {any} what
 */
function liveWidth(widthPx, what) {
  if (!Number.isInteger(widthPx) || widthPx <= 0) {
    fail(what, `no-live-width W=${String(widthPx)} (read display W live per paint/tap — getGraphics @0x97c1c — never bake)`);
  }
  return widthPx;
}

/* Greedy native-shaped wrap of one plain string at live width W.
 *  Breaks BEFORE the glyph that would overflow (cmp 0x7ca2c fires), so a
 *  lone glyph wider than W still occupies its own line. Empty input stays
 *  one empty line (the native `;` counter 0x7c2dc counts empty lines).
 *  Returns a frozen array of frozen strings; the join of the pieces is the
 *  input (no text lost). */
/**
 * @param {any} text
 * @param {any} widthPx
 * @param {any} what
 */
export function wrapRoP4TextToWidth(text, widthPx, what = 'wrap') {
  if (typeof text !== 'string') fail(what, 'text must be a string');
  liveWidth(widthPx, what);
  const pieces = [];
  let cur = '';
  let curW = 0;
  for (const ch of text) {
    const adv = rop4GlyphAdvance(ch);
    if (cur.length > 0 && curW + adv > widthPx) {
      pieces.push(cur);
      cur = '';
      curW = 0;
    }
    cur += ch;
    curW += adv;
  }
  pieces.push(cur);
  return Object.freeze(pieces);
}

/* Split a paint caption into wrapped display lines at live width W.
 *  The caption is already one `'\n'`-joined page worth of laid-out line text
 *  (or a raw fallback caption); each `'\n'` part wraps independently via
 *  wrapRoP4TextToWidth. Nothing is truncated and no line is dropped: the
 *  returned frozen array holds every display line in order. */
/**
 * @param {any} caption
 * @param {any} widthPx
 * @param {any} what
 */
export function layoutRoP4CaptionLines(caption, widthPx, what = 'caption') {
  if (typeof caption !== 'string') fail(what, 'caption must be a string');
  liveWidth(widthPx, what);
  const out = [];
  for (const part of caption.split('\n')) {
    for (const piece of wrapRoP4TextToWidth(part, widthPx, what)) out.push(piece);
  }
  return Object.freeze(out);
}

/* Wrap one `;`-delimited logical line (runs + zero-width events) at live W.
 *  Runs are re-cut per piece with measureRoP4Run (identical shape to the
 *  unwrapped path); same-colour neighbours re-merge. Events ride the FIRST
 *  piece (zero-width state: speed 0x7cd24 / outline 0x7cf88 / look
 *  0x7d0b4 — order preserved, no line broken). Empty logical lines stay one
 *  empty line. Returns a frozen array of {runs, events, text}. */
/**
 * @param {any} runs
 * @param {any} events
 * @param {any} widthPx
 * @param {any} what
 */
function wrapLogicalLine(runs, events, widthPx, what) {
  liveWidth(widthPx, what);
  const glyphs = [];
  for (const run of runs) {
    for (const ch of run.text) glyphs.push({ ch, color: run.color });
  }
  if (glyphs.length === 0) {
    return Object.freeze([Object.freeze({
      runs: Object.freeze([]), events: Object.freeze([...events]), text: '',
    })]);
  }
  const /** @type {any[]} */ pieces = [];
  let /** @type {any[]} */ cur = [];
  let curW = 0;
  const flush = () => {
    const text = cur.map(/** @param {any} g */ (g) => g.ch).join('');
    const out = [];
    for (const g of cur) {
      const prev = out[out.length - 1];
      if (prev && prev.color === g.color) prev.s += g.ch;
      else out.push({ s: g.ch, color: g.color });
    }
    pieces.push({
      runs: Object.freeze(out.map(/** @param {any} r */ (r) => measureRoP4Run(r.s, r.color))),
      events: pieces.length === 0 ? Object.freeze([...events]) : Object.freeze([]),
      text,
    });
    cur = [];
    curW = 0;
  };
  for (const g of glyphs) {
    const adv = rop4GlyphAdvance(g.ch);
    if (cur.length > 0 && curW + adv > widthPx) flush();
    cur.push(g);
    curW += adv;
  }
  flush();
  return Object.freeze(pieces.map(/** @param {any} p */ (p) => Object.freeze(p)));
}

/** Per-mode text-y arms of DrawText 0x842a0 (dispatch `sub r3,r3,#1
 *  0x842d8`, `cmp r3,#8 0x842dc`, `addls pc,pc,r3,lsl#2 0x842e0`, table
 *  0x842e4..0x84308; +4 slot is the out-of-range DEFAULT per the PC+8
 *  rule). Each arm is kept separate — never one formula.
 *
 *  D is the caller-supplied live display struct halfwords {d4, d8, d12,
 *  d16} (DEVICE-DERIVED via getGraphics 0x97c1c; layout undecoded, so the
 *  host supplies the cells, never constants). All four must be integers
 *  0..0xffff; d8 reads SIGNED where noted (SH16).
 *
 *  Fail-closed (no op→mode map is sourced anywhere in this repo — the audit
 *  refused to infer it — so unmapped selections throw instead of guessing):
 *  non-integer mode; mode 1 with [ev+#0xc8]==0x4e (selector 0x843d0 takes
 *  the unaudited arm); mode 2 anchor (centering math unaudited — pitch 11
 *  and clamp 5 are pinned; build rows explicitly via
 *  rop4DialogueMode2Rows); mode 8 without an integer count.
 *
 *  @returns the arm's base y (number). Frame pre-adjusts (−90 0x8422c for
 *  mode 9, +0x5a halfword 0x84208 for mode 4, −22 0x84020 fast path) live
 *  on the r7 frame origin and are exported separately, not folded in.
  * @param {any} mode
 * @param {any} D
 * @param {any} opts
 */
export function rop4DialogueTextY(mode, D, opts = {}) {
  if (!Number.isInteger(mode)) fail('text-y', `mode ${String(mode)} is not an integer (DrawText dispatch @0x842d8..@0x842e0)`);
  if (!D || typeof D !== 'object') fail('text-y', 'D must be {d4,d8,d12,d16} live display halfwords');
  for (const k of ['d4', 'd8', 'd12', 'd16']) {
    if (!Number.isInteger(D[k]) || D[k] < 0 || D[k] > 0xffff) {
      fail('text-y', `${k}=${String(D[k])} is not a u16 halfword (display struct at [D+#0x98], undecoded — supply live)`);
    }
  }
  const { d4, d8, d12, d16 } = D;
  const s8 = d8 >= 0x8000 ? d8 - 0x10000 : d8; // SH16[D+8] where the arm says so
  switch (mode) {
    case 1: { // 0x843c4: HU16[D+12]+5 0x843dc, unless [ev+#0xc8]==0x4e 0x843d0
      if (opts.evC8 === 0x4e) fail('text-y', 'mode-1 with [ev+#0xc8]==0x4e takes the unaudited selector arm @0x843d0');
      return d12 + 5;
    }
    case 2: // 0x84408: centered, count clamp 5 0x84450/54, pitch 11 0x84460
      fail('text-y', 'mode-2 y anchor unaudited (centering math not decoded; clamp 5 @0x84450/54 + pitch 11 @0x84460 pinned — use rop4DialogueMode2Rows with an explicit anchor)');
      break;
    case 3: // 0x8430c, shared with 5/6/7: HU16[D+16]+HU16[D+12]-0x39 0x84324
    case 5:
    case 6:
    case 7:
      return d16 + d12 - 0x39;
    case 4: // 0x844c4: HU16[D+4]+(SH16[D+8]>>1)-0x1d 0x844e0
      return d4 + (s8 >> 1) - 0x1d;
    case 8: { // 0x84368: r3-16*count, r3=HU16[D+12]+HU16[D+16]-0x13 (0x84374 mvn, 0x84388)
      if (!Number.isInteger(opts.count) || opts.count < 0) {
        fail('text-y', `mode-8 needs an integer count>=0 (16*count @0x84374), got ${String(opts.count)}`);
      }
      return (d12 + d16 - 0x13) - 16 * opts.count;
    }
    case 9: // 0x844a0: HU16[D+4]+(SH16[D+8]>>1) (pre −90 0x8422c on r7)
      return d4 + (s8 >> 1);
    default: // DEFAULT 0x8439c (table +4 slot): HU16[D+4]+HU16[D+8]-0x27 0x843b4
      return d4 + d8 - 0x27;
  }
}

/* Mode-2 row ys from an explicit anchor (the anchor itself is unaudited —
 *  see rop4DialogueTextY case 2). Count clamps to 5 (0x84450/54), rows step
 *  by pitch 11 (0x84460). Fail-closed on bad anchor/count. */
/**
 * @param {any} anchorY
 * @param {any} count
 */
export function rop4DialogueMode2Rows(anchorY, count) {
  if (typeof anchorY !== 'number' || !Number.isFinite(anchorY)) {
    fail('mode2-rows', `anchorY ${String(anchorY)} is not a number (mode-2 anchor unaudited — supply explicitly)`);
  }
  if (!Number.isInteger(count) || count < 0) fail('mode2-rows', `count ${String(count)} is not an integer >= 0`);
  const n = Math.min(count, ROP4_DIALOGUE_MODE2_MAXLINES);
  return Object.freeze(Array.from({ length: n }, /** @param {any} _ @param {any} i */ (_, i) => anchorY + ROP4_DIALOGUE_MODE2_PITCH * i));
}

/* Apply the DrawTextBackGround insets (0x84664/0x84674, entry 0x8450c)
 *  to a caller-supplied rect. The native rect is display-derived (range gate
 *  `sub r3,#0x3f 0x84548` / `cmp #0x2c 0x8454c`, jump table 0x84550 —
 *  ops 63..107); the host supplies its rect live, this helper only cuts the
 *  pinned 0x2a per inset edge. Fail-closed on bad rects. */
/**
 * @param {any} rect
 * @param {any} what
 */
export function rop4DialogueBoxInset(rect, what = 'box') {
  if (!rect || typeof rect !== 'object') fail(what, 'rect must be {x,y,w,h}');
  for (const k of ['x', 'y', 'w', 'h']) {
    if (typeof rect[k] !== 'number' || !Number.isFinite(rect[k])) fail(what, `rect.${k}=${String(rect[k])} is not a number`);
  }
  if (!(rect.w > 0 && rect.h > 0)) fail(what, `rect ${rect.w}x${rect.h} has no area`);
  const inset = ROP4_DIALOGUE_BG_INSET;
  return Object.freeze({
    x: rect.x + inset,
    y: rect.y + inset,
    w: rect.w - 2 * inset,
    h: rect.h - 2 * inset,
  });
}

/* Every ungrounded layout metric, named so hosts cannot mistake it.
 *  `barRects` is NOT a frozen rect: bar width/height do not exist image-wide
 *  (BL-closure over DrawSelect 0x85f54–0x861e8) and W/H are device-queried
 *  (0xdbf34), so a baked coordinate is correct on exactly one device. Hosts
 *  resolve taps through ROP4_SELECT_GEOMETRY + resolveRoP4SelectSlot instead.
 */
export const ROP4_DIALOGUE_UNKNOWN = Object.freeze({
  lineHeight: 'UNKNOWN: line pitch unaudited (DrawTextFrame @0x83e40 / DrawText @0x842a0 immediates not decoded)',
  boxRect: 'UNKNOWN: dialogue box rect unaudited (DrawTextFrame @0x83e40 / DrawTextBackGround @0x8450c)',
  barRects: 'UNKNOWN: frozen select bar rects underivable — no width/height immediate exists image-wide (BL-closure over DrawSelect @0x85f54–@0x861e8, sole text sink DrawOutText @0x7d570); origins are PARAMETRIC per ROP4_SELECT_GEOMETRY (pitch/x-centre/y-base/biases pinned, live S+6=W-40 S+8=H device-queried @0xdbf34) — resolve taps via resolveRoP4SelectSlot, never bake a coordinate',
  barOrder: 'UNKNOWN: bar stacking order unaudited; bars are emitted in option order (index 0 first)',
  asciiAdvance: 'UNKNOWN: ASCII U+0021..U+007E per-glyph advance via getSubStringSize @0x7833c (MXFont cell assignment UNKNOWN per mxfont.js)',
  cursorInit: 'UNKNOWN: native initial cursor unaudited (Menu +0x0 at SetSelMenu @0xab65c); hosts start at 0 by convention',
  pauseWait: 'UNKNOWN: backtick wait mechanics tap-vs-timed (EventMgr typewriter owns the wait; draw consumes it zero-width @0x7c97c)',
  colorSlots: 'UNKNOWN: FColor-vs-BColor slot roles for the palette (DrawSDKString @0x7cdb8/@0x7cdc0)',
  cursorSprite: 'UNKNOWN: select cursor sprite asset unidentified',
});

/* Bar counts per select opcode (SetSelMenu 0xab65c sb/maxsel; select test pins 3/2/3/2). */
export const ROP4_SELECT_BARS = /** @type {any} */ (Object.freeze({ 104: 3, 105: 2, 106: 3, 107: 2 }));
/* Question box iff 106/107 (SetSelect 0x874e4 bls 0x876d8 SetTextBox tail). */
export const ROP4_SELECT_QUESTION_OPS = Object.freeze([106, 107]);

/*
 * Parametric select-origin model (DrawSelect 0x85f54; every number pinned
 * by tests/rop4-selectrects.test.js + tests/rop4-graphics-metrics.test.js).
 * Frozen immediates only — W and H are live display inputs, never baked.
 */
export const ROP4_SELECT_GEOMETRY = Object.freeze({
  /* Row pitch: `add r8,r8,#0x1f 0x860ec`. */
  pitch: 31,
  /* Ops 104/105 x-centre: `sub r3,r1,#0x3f 0x86098` (every bar). */
  xCentre104: 0x3f,
  /* Ops 106/107 per-slot x-centre: `#0x3b 0x86154` (sl 0), `#0x36 0x861d0`
   *  (sl 1), `#0x39 0x861ac` (sl 2). */
  xCentre106: Object.freeze([0x3b, 0x36, 0x39]),
  /* Ops 106/107 y-base: `add r8,r8,#0x3d 0x86118` (S+4 reads 0). */
  yBase106: 61,
  /* Op 104 y-bias −88: `mov r2,#0xff00 0x85fe4` + `add r2,r2,#0xa8 0x85ff4`. */
  yBias104: -88,
  /* Ops 105/106/107 y-bias −57: `mov r3,#0x10000 0x85fe8` +
   *  `sub r3,r3,#0x39 0x85ffc` (taken unless op == 104: `cmp r1,#0x68
   *  0x85ff8`, `moveq r3,r2 0x86004`). */
  yBiasOther: -57,
  /* Supported select opcodes (the `bls` dispatch takes exactly {106,107};
   *  104/105 share the fall-through arm — never "ops <= 106"). */
  ops: Object.freeze([104, 105, 106, 107]),
  /* Live halfword S+6 = W−40: `ldr r1,[r0,#0x20] 0xa7a54` then
   *  `sub r1,r1,#0x28 0xa7a60` (InitVar 0xa7a04, graphics 0x97c1c). */
  s6WidthSub: 40,
  /* Live halfword S+8 = H: `ldrh r0,[r0,#0x24] 0xa7a40` → `strh 0xa7a48`.
   *  Both cells are DEVICE-QUERIED (nativeInitDisplay 0xdbf34); S+2/S+4
   *  read constant zero (`mov r5,#0 0xa7a1c`, `strh 0xa7a9c/0xa7a44`). */
  liveCells: Object.freeze({ s6: 'W-40', s8: 'H', s2: 0, s4: 0 }),
});

/**
 * Text origin of one select bar at LIVE display size (pure).
 * @param {number} op select opcode (104..107).
 * @param {number} slot bar sub-index (0-based, < bar count for op).
 * @param {number} W live display width (> 0 — device-queried, never baked).
 * @param {number} H live display height (> 0 — device-queried, never baked).
 * @returns frozen {op, slot, x, y}: the DrawOutText origin (NOT a rect —
 *   no width/height immediate exists to bound it).
 * @throws RangeError on missing W/H, unsupported op, or out-of-range slot
 *   (fail-closed: a wrong constant lands taps on the wrong row silently).
 */
export function rop4SelectOrigin(op, slot, W, H) {
  if (!Number.isInteger(W) || W <= 0 || !Number.isInteger(H) || H <= 0) {
    fail('select-origin', `no-live-size W=${String(W)} H=${String(H)} (S+6/S+8 are device-queried @0xdbf34 — never bake)`);
  }
  if (!ROP4_SELECT_GEOMETRY.ops.includes(op)) {
    fail('select-origin', `unsupported op ${String(op)} (want one of 104,105,106,107)`);
  }
  const barCount = ROP4_SELECT_BARS[op];
  if (!Number.isInteger(slot) || slot < 0 || slot >= barCount) {
    fail('select-origin', `slot ${String(slot)} out of range for op${op} (${barCount} bars @0xab65c)`);
  }
  const cx = (W - ROP4_SELECT_GEOMETRY.s6WidthSub) >> 1;
  if (op === 106 || op === 107) {
    return Object.freeze({
      op,
      slot,
      x: cx - ROP4_SELECT_GEOMETRY.xCentre106[slot],
      y: ROP4_SELECT_GEOMETRY.yBase106 + ROP4_SELECT_GEOMETRY.pitch * slot,
    });
  }
  return Object.freeze({
    op,
    slot,
    x: cx - ROP4_SELECT_GEOMETRY.xCentre104,
    y: H + (op === 104 ? ROP4_SELECT_GEOMETRY.yBias104 : ROP4_SELECT_GEOMETRY.yBiasOther)
      + ROP4_SELECT_GEOMETRY.pitch * slot,
  });
}

/**
 * Resolve a logical-canvas tap to a select-bar sub-index (pure).
 *
 * Why component id + sub-index, not a pixel rect: the BL-closure over
 * DrawSelect 0x85f54–0x861e8 finds 8 callees and no fill-rect / blit —
 * there is no bar width or height immediate to hit-test against — and the
 * native touch path answers by component id + sub-index
 * (`onReleasedComponent`). So a tap names the parked select (the caller
 * passes its park id to commitSelect4/releaseSelect4) and the bar by
 * sub-index; the per-slot y-band below is pitch-derived ([y, y+31)),
 * x-gated at the text origin (taps left of the drawn text are misses),
 * and deliberately unbounded right (no width exists — bounding it would
 * be guessing).
 *
 * @returns slot index (0-based), or −1 when the tap is outside every slot
 *   (miss — the caller fires no verb and stays parked).
 * @throws RangeError on missing W/H or unsupported op (fail-closed).
  * @param {any} op
 * @param {any} x
 * @param {any} y
 * @param {any} W
 * @param {any} H
 */
export function resolveRoP4SelectSlot(op, x, y, W, H) {
  if (!Number.isInteger(W) || W <= 0 || !Number.isInteger(H) || H <= 0) {
    fail('select-resolve', `no-live-size W=${String(W)} H=${String(H)} (read W/H live at tap time — never bake)`);
  }
  if (!ROP4_SELECT_GEOMETRY.ops.includes(op)) {
    fail('select-resolve', `unsupported op ${String(op)} (want one of 104,105,106,107)`);
  }
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    return -1;
  }
  const barCount = ROP4_SELECT_BARS[op];
  for (let slot = 0; slot < barCount; slot += 1) {
    const o = rop4SelectOrigin(op, slot, W, H);
    if (x >= o.x && y >= o.y && y < o.y + ROP4_SELECT_GEOMETRY.pitch) {
      return slot;
    }
  }
  return -1;
}

/**
 * @param {any} what
 * @param {any} msg
 */
function fail(what, msg) {
  throw new RangeError(`rop4 dialogue: ${what} ${msg}`);
}

/*
 * Measure one laid-out text run.
 * Returns frozen {text, color, han, space, asciiUnknown, other, widthPx, widthUnknown}.
 * widthPx sums ONLY grounded advances (wide x10 0x7bd2c, space x3, other x7
 * 0x7bf9c); widthUnknown is true when ASCII 0x21..0x7E is present (advance
 * UNKNOWN 0x7833c). `color` is the palette index or null (engine default).
 */
/**
 * @param {any} text
 * @param {any} color
 */
export function measureRoP4Run(text, color) {
  if (typeof text !== 'string') fail('run', 'text must be a string');
  if (color !== null && !(Number.isInteger(color) && color >= 0 && color <= 4)) {
    fail('run', `bad color ${color}`);
  }
  let han = 0;
  let space = 0;
  let asciiUnknown = 0;
  let other = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === 0x20) space += 1;
    else if (cp >= 0x21 && cp <= 0x7e) asciiUnknown += 1;
    else if (cp > 0xff) han += 1;
    else other += 1;
  }
  const widthPx = han * ROP4_DIALOGUE_HAN_ADVANCE
    + space * ROP4_DIALOGUE_SPACE_ADVANCE
    + other * ROP4_DIALOGUE_OTHER_ADVANCE;
  return Object.freeze({
    text,
    color,
    han,
    space,
    asciiUnknown,
    other,
    widthPx,
    widthUnknown: asciiUnknown > 0,
  });
}

/**
 * @param {any} opts
 * @param {any} what
 */
function dialogueWrapWidth(opts, what) {
  if (opts === null || opts === undefined) return null;
  if (typeof opts !== 'object') fail(what, 'opts must be {widthPx}');
  if (opts.widthPx === null || opts.widthPx === undefined) return null;
  return liveWidth(opts.widthPx, what);
}

/**
 * Lay out a markup segment list into lines and pause-delimited pages.
 * @param {any} segments frozen list from parseRoP4Markup (markup.js).
 * @param {string} [what] label for fail-closed errors.
 * @param {any} [opts] optional `{widthPx}`: LIVE display W for native
 *   wrap (wrapRoP4TextToWidth per `;`-line; single path, no ladder — see
 *   ROP4_DIALOGUE_WRAP). Absent/null = no auto-wrap (legacy shape,
 *   byte-identical to before). Present = validated live (RangeError when
 *   not an integer > 0 — never baked, never defaulted).
 * @returns frozen {lines, pages, stats}: lines carry runs/events/text/width;
 *   pages carry their lines plus `empty` (no text runs and no newlines —
 *   e.g. a trailing `` `& `` color tail, corpus: df202 e4, df271 e4);
 *   stats {lineCount, pageCount, nonEmptyPages, pauseCount, hasQuestion}
 *   per the docstring contract pinned by tests/seam-key-agreement.test.js
 *   (DEFECT, silent/latent: the emitted literal carries the first four keys
 *   only — the stats key set is otherwise frozen, never extend it); the
 *   wrap width rides top-level as `wrapWidthPx` (null when wrap is off).
 */
export function layoutRoP4Dialogue(segments, what = 'chunk', opts = null) {
  if (!Array.isArray(segments)) fail(what, 'segments must be an array');
  const wrapWidth = dialogueWrapWidth(opts, what);
  const /** @type {any[]} */ lines = [];
  const /** @type {any[]} */ pages = [];
  let color = null;
  let /** @type {any[]} */ runs = [];
  let /** @type {any[]} */ events = [];
  let /** @type {any[]} */ pageLines = [];
  let pageHasContent = false;
  let partHadNl = false;
  let pauseCount = 0;

  const emitLine = /** @param {any} lineRuns @param {any} lineEvents */ (lineRuns, lineEvents) => {
    const text = lineRuns.map(/** @param {any} r */ (r) => r.text).join('');
    const widthPx = lineRuns.reduce(/** @param {any} a @param {any} r */ (a, r) => a + r.widthPx, 0);
    const widthUnknown = lineRuns.some(/** @param {any} r */ (r) => r.widthUnknown);
    const line = Object.freeze({
      runs: Object.freeze(lineRuns),
      events: Object.freeze(lineEvents),
      text,
      widthPx,
      widthUnknown,
      lineHeight: ROP4_DIALOGUE_UNKNOWN.lineHeight,
    });
    lines.push(line);
    pageLines.push(line);
    // A newline-only line is still drawn line-feed content (the `;` line
    // counter 0x7c2dc counts it); only a wholly event-free empty line that
    // terminates the list is an artefact (handled after the loop).
    if (text.length > 0 || lineEvents.length > 0) pageHasContent = true;
    return line;
  };
  const endLine = () => {
    const logicalRuns = runs;
    const logicalEvents = events;
    runs = [];
    events = [];
    if (wrapWidth === null) {
      emitLine(logicalRuns, logicalEvents);
      return;
    }
    // Native wrap breaks the `;`-line mid-line at display W (wrap check
    // 0x7ca2c fires); pages are untouched (pause-delimited only).
    for (const piece of wrapLogicalLine(logicalRuns, logicalEvents, wrapWidth, what)) {
      emitLine([...piece.runs], [...piece.events]);
    }
  };
  const endPage = () => {
    // A newline-only part still laid out a line feed (the `;` line counter
    // 0x7c2dc counts it), so it is content; a part with no text, no events
    // and no newlines draws nothing (corpus: trailing `` `& `` tails).
    const page = Object.freeze({
      lines: Object.freeze(pageLines),
      empty: !pageHasContent && !partHadNl,
    });
    pages.push(page);
    pageLines = [];
    pageHasContent = false;
    partHadNl = false;
    return page;
  };

  for (const seg of segments) {
    if (!seg || typeof seg.t !== 'string') fail(what, 'bad segment');
    switch (seg.t) {
      case 'text': {
        if (typeof seg.s !== 'string') fail(what, 'bad text run');
        const run = measureRoP4Run(seg.s, color);
        const prev = runs[runs.length - 1];
        if (prev && prev.color === run.color) {
          runs[runs.length - 1] = measureRoP4Run(prev.text + run.text, run.color);
        } else {
          runs.push(run);
        }
        break;
      }
      case 'color':
        if (!Number.isInteger(seg.color) || seg.color < 0 || seg.color > 4) {
          fail(what, 'bad color event');
        }
        color = seg.color;
        break;
      case 'nl': // `;` line break 0x7c2dc/0x7cd78
        partHadNl = true;
        endLine();
        break;
      case 'pause': // backtick page break 0x7c97c (+ staged reveal 0x85874)
        endLine();
        pauseCount += 1;
        endPage();
        break;
      case 'speed':
      case 'outline':
      case 'look': // zero-width state events (0x7cd24/0x7cf88/0x7d0b4/0x7ce78)
        events.push(Object.freeze({ ...seg }));
        break;
      default:
        fail(what, `unknown segment ${seg.t}`);
    }
  }
  // Terminate the list: the final endLine flushes the tail line and the
  // final endPage closes the tail page. A pause always closes a page, so
  // the pop below only removes the list-termination artefact (a trailing
  // page holding nothing but the final empty flush line).
  endLine();
  endPage();
  if (pages.length > 1) {
    const last = pages[pages.length - 1];
    if (last.empty) pages.pop();
  }
  const nonEmptyPages = pages.filter(/** @param {any} p */ (p) => !p.empty).length;
  return Object.freeze({
    lines: Object.freeze(lines),
    pages: Object.freeze(pages),
    stats: Object.freeze({
      lineCount: lines.length,
      pageCount: pages.length,
      nonEmptyPages,
      pauseCount,
    }),
    wrapWidthPx: wrapWidth,
  });
}

/**
 * Lay out one select group (ops 104-107).
 * @param {any} group {opcode, options: string[] (laid-out bar texts in
 *   option order), question: string|null, timerSec, cursor=0}.
 * Bar texts are already-decoded option strings (the VM parks rawText
 * byte-exact; the host decodes via markup+layout per bar if it wants runs —
 * use layoutRoP4Dialogue on each bar's segments for that).
 * Geometry per bar is PARAMETRIC (origins via rop4SelectOrigin at live
 * W/H — DrawSelect 0x85f54 decoded; no width/height exists so bars carry
 * no rect, only {index}): bars carry
 * {index} in option order. cursor rejects >= barCount (SetCurSel 0xab6fc).
 * timerSec is unsigned seconds, 0 = untimed. timer.expiry is 'answers-highlighted' for a timed select (the box's clock starts with
 * the first highlighted bar and, when it runs out, answers the bar highlighted then: DrawSTimer 0x85b10-0x85b28 -> SetSelectOkKey
 * 0x85f10; an untouched box never runs out) and 'none' for an untimed one (DrawSelect 0x85f90-0x85f98 skips DrawSTimer).
 *
 * The countdown of a timed select is not part of this model: the choice box draws it (DrawSelect 0x85f54 -> DrawSTimer
 * 0x85a3c, src/game/rop4/select4.js over ../core/select-timer.js) and nothing else paints a select clock.
  * @param {any} what
 */
export function layoutRoP4Select(group, what = 'select') {
  if (!group || typeof group !== 'object') fail(what, 'group must be an object');
  const {
    opcode, options, question = null, timerSec = 0, cursor = 0,
  } = group;
  if (!(opcode in ROP4_SELECT_BARS)) fail(what, `bad opcode ${opcode}`);
  if (!Array.isArray(options)) fail(what, 'options must be an array');
  const barCount = ROP4_SELECT_BARS[opcode];
  if (options.length !== barCount) fail(what, `op${opcode} needs ${barCount} bars, got ${options.length}`);
  const wantsQuestion = ROP4_SELECT_QUESTION_OPS.includes(opcode);
  if (wantsQuestion && !(typeof question === 'string' && question.length > 0)) {
    fail(what, `op${opcode} carries a question box`);
  }
  if (!wantsQuestion && question !== null) fail(what, `op${opcode} carries no question box`);
  if (!Number.isInteger(timerSec) || timerSec < 0 || timerSec > 255) {
    fail(what, `bad timer ${timerSec}`);
  }
  if (!Number.isInteger(cursor) || cursor < 0 || cursor >= barCount) {
    // SetCurSel 0xab6fc: asked >= maxsel ([menu,#2]) rejects.
    fail(what, `cursor ${cursor} out of range for ${barCount} bars`);
  }
  const bars = Object.freeze(options.map(/** @param {any} text @param {any} index */ (text, index) => {
    if (typeof text !== 'string') fail(what, `bar ${index} text must be a string`);
    return Object.freeze({
      index,
      text,
      rect: ROP4_DIALOGUE_UNKNOWN.barRects,
    });
  }));
  const timer = buildRoP4SelectTimer(timerSec);
  return Object.freeze({
    opcode,
    barCount,
    bars,
    cursor: Object.freeze({ position: cursor, maxsel: barCount, init: ROP4_DIALOGUE_UNKNOWN.cursorInit }),
    question: wantsQuestion ? Object.freeze({ text: question }) : null,
    timer,
    boxRect: ROP4_DIALOGUE_UNKNOWN.boxRect,
  });
}

/* Timer block of the select layout: `{sec, timed, expiry}` (the box owns the clock, the countdown and the expiry). */
/**
 * @param {any} timerSec
 */
function buildRoP4SelectTimer(timerSec) {
  return Object.freeze({ sec: timerSec, timed: timerSec > 0, expiry: timerSec > 0 ? 'answers-highlighted' : 'none' });
}

/* What the wiring job still needs (note only — this module wires nothing). */
export const ROP4_DIALOGUE_HOST_NOTES = Object.freeze([
  'glyph raster: EFont::DrawSDKString @0x7c6d8 -> SDKUtils::drawSubString @0x78704 -> SDKGraphics::drawMXFont @0x67ed8 -> MX::fntDrawString @0x449dc -> FntGroup_RowModule @0x3f54c -> FntGroup_GetEIMFEx @0x375d0 (live path per drawpath.js); measure via MX::fntGetStringWidth @0x3fd60 (same RowModule, widths share the map)',
  'colours: palette indices 0..4 -> #FFFFFF #AB5636 #A32D24 #D78330 #C69F59 (fileoff 0xe6ae8); FColor-vs-BColor slot roles UNKNOWN (setMXFontFColor/setMXFontBColor @0x7cdb8/@0x7cdc0)',
  'cursor sprite: asset unidentified (UNKNOWN); position = cursor.position over bars in option order; clamp < maxsel per SetCurSel @0xab6fc',
  'input hit areas: one per bar in option order, resolved to (park id, slot) via resolveRoP4SelectSlot at live W/H (pitch-31 y-bands x-gated at the text origin; unbounded right — no width immediate exists); question box (106/107) is display-only, not hittable; on a timed box the hit areas stay live until the clock (started by the first highlight) answers the highlighted bar (DrawSTimer @0x85a3c -> SetSelectOkKey @0x85f10)',
  'advance/dismiss: tap staged reveal per KeyPressedInTextBox @0x85874 (complete-then-advance) via SetCurLineLength @0x848c4; select parks until answered (TickMovie @0x86f68 holds while IsSelectPopup @0x7e914)',
  'select countdown: the choice box draws it (DrawSelect @0x85f54 -> DrawSTimer @0x85a3c, its only caller bl @0x85fc0): src/game/rop4/select4.js over the clock model of ../core/select-timer.js - MM:SS.CC in eight df2120 cells at (d2-0x1c+(d6>>1), d4+0x13) of the view struct (@0x85b90/@0x85b98), only for ops 106 / 107 with stimMode 1 ([+0x741], @0x85b70); the clock is paused from SetSelect (STimerPause(1) @0x875d4 / @0x876fc) until the first highlighted bar (@0x85f9c-@0x85fb4). This page-side layout carries no countdown.',
]);
