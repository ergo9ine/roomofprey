// @ts-check
/* RoP4 native-metrics text painter (H2 `dialogue-system-font-fallback`).
 *
 *  WHAT THIS IS. The native draws every in-game string glyph-by-glyph out
 *  of the MXFont face pair (`EFont::DrawSDKString 0x7c6d8` ->
 *  `SDKUtils::drawSubString 0x78704` -> `SDKGraphics::drawMXFont 0x67ed8`
 *  -> `MX::fntDrawString 0x449dc` -> `FntGroup_RowModule 0x3f328/0x3f54c`).
 *  This module reproduces EVERYTHING on that chain that is decodable in the
 *  port TODAY — the walk and the cells:
 *  - per-glyph advance: `GetRealHanWidth 0x7bd2c` constant 10,
 *    `GetRealEngWidth 0x7bf9c` (3 for U+0020, 7 outside U+0021..U+007E,
 *    else `getSubStringSize 0x7833c`) — the pinned `rop4GlyphAdvance`
 *    model in ./dialogue.js;
 *  - per-glyph colour: the ink cell `EFont::GetColorByColorChar 0x7bd34`
 *    (markup runs carry the resolved colour — ./markup.js + ./dialogue.js);
 *  - row pitch: `DrawTextFrame 0x83e40` line walk `add sb,sb,#0x15 0x84108`
 *    = 21 (mode-2 pitch 11 `0x84460`);
 *  - the box: `DrawTextBackGround 0x8450c` 0x2a insets `0x84664/0x84674`,
 *    opaque `0xff000000` fill `0x84614`.
 *
 *  THE FACE ITSELF is resolved separately, by guest execution rather than a
 *  sheet-cell decoder: when the boot installs the baked atlas
 *  (`setNativeMxFont(createMxFont(font-mx.json))`, guest MX engine under
 *  Unicorn — see ROP4_NATIVE_FONT_STATUS), `paintNativeMetricsRun` blits the
 *  native glyphs through paintNativeText; the host-rasteriser walk described
 *  below is only the no-atlas fallback. What this module does NOT decode is
 *  the face sheets directly. The wired pair (UM assets
 *  0x693/0x694, staged payload `public/assets4/font-glyphs.json`, records
 *  1683/1684 = df533_0/df534_0) decodes as structurally exact GBM type-B
 *  100x100 8bpp sheets (mxfont.js, exact-EOF, sha-proven) but NOT as a
 *  glyph grid: `MX::fntOpen 0x428ec` reads n=0 from these bytes (their
 *  `[4]=0x64,[5]=0x00` — the per-glyph metric loops are SKIPPED, mxfont.js
 *  header), every 10x10 tile is multi-colour non-uniform (the tests/
 *  rop4-glyphmap distinct-cell probe passes only pairwise — no tile is a
 *  legible background-keyed glyph), and the runtime glyph resolution lives
 *  in `FntGroup_Draw 0x3f328` part tables built by `GetEIMFEx 0x375d0`
 *  over .bss tables the loader composes at start-up (the jamo window the
 *  `0x3131` arithmetic indexes is RAM, not file). Blinding those sheets at
 *  guessed cells would paint noise where the original shows text — the
 *  pack-4 rule refuses it. (Historical note: this paragraph is why the face
 *  was resolved by RUNNING RowModule under Unicorn instead of reversing its
 *  part tables on paper; the bake above is the resolution.)
 *
 *  So the seam this module closes is the LAYOUT: callers stop handing the
 *  canvas a single `fillText(line, x, y)` at host metrics and instead walk
 *  one glyph per native advance cell with the native ink colour, exactly
 *  like `FntGroup_RowModule` walks its rows.
 */

import {
  rop4GlyphAdvance, ROP4_DIALOGUE_BODY_PITCH, ROP4_DIALOGUE_PALETTE,
} from './dialogue.js';
import { drawSDKString } from './e-font.js';
import { createCp949Encoder, paintOpsCtx } from './mx-text.js';

/* The baked MX font (public/assets4/font-mx.json via createMxFont), installed by the pack-4 boot. While it is
 *  absent (headless probes without the atlas) the host-rasteriser walk below stays the labelled fallback. */
/** Instance-backed store for the baked Pack-4 MX font and CP949 encoder. */
export class Rop4NativeFontStore {
  /** @type {any} */
  #font = null;
  /** @type {((text: string) => Uint8Array) | null} */
  #encode = null;

  /** @param {any} font */
  set(font) {
    this.#font = font ?? null;
    this.#encode = font ? createCp949Encoder(font) : null;
  }

  /** @returns {any} */
  getFont() {
    return this.#font;
  }

  /** @returns {((text: string) => Uint8Array) | null} */
  getEncoder() {
    return this.#encode;
  }
}

/** Create an isolated Pack-4 native font store instance. @returns {Rop4NativeFontStore} */
export function createRop4NativeFontStore() {
  return new Rop4NativeFontStore();
}

const DEFAULT_NATIVE_FONT_STORE = new Rop4NativeFontStore();

/**
 * @param {any} font
 * @param {Rop4NativeFontStore} [store]
 */
export function setNativeMxFont(font, store = DEFAULT_NATIVE_FONT_STORE) {
  store.set(font);
}
/** @param {Rop4NativeFontStore} [store] */
export const getNativeMxFont = (store = DEFAULT_NATIVE_FONT_STORE) => store.getFont();

/*
 * Draw ONE string through the real EFont::DrawSDKString placement (efont.js) and the baked MX glyphs.
 * `y` is the native draw y (the glyph row origin, SDKUtils::drawSubString y); `width` the wrap limit
 * (default: no wrap); `align` 0 left / 1 centre / 2 right (DrawSDKString mode); `outline`/`bold` select the
 * MX property-0 mode (3 / 1). Returns { ops, glyphs, events }.
 */
/**
 * @param {any} ctx
 * @param {any} text
 * @param {any} x
 */
export function paintNativeText(ctx, text, {
  x, y, width = 100000, color = 0xffffff, outColor = 0x000000, align = 0, outline = false, bold = false,
  start = 0, end = null, bytes = null, store = DEFAULT_NATIVE_FONT_STORE,
} = {}) {
  const font = store.getFont();
  const encode = store.getEncoder();
  if (!font || !encode) throw new Error('nativefont: native MX font not installed');
  const b = bytes ?? encode(text);
  const d = drawSDKString(b, {
    x, y, width, start, end: end ?? b.length, mode: align, fcolor: color, bcolor: outColor, sb: outline ? 1 : 0, fp: bold ? 1 : 0, b3: 1,
    mx: { mode: 0, fore: color, bold: outColor },
  });
  const glyphs = paintOpsCtx(ctx, font, b, d.ops);
  return { ops: d.ops, glyphs, events: d.events };
}

/* Markup colour cell (0..4 index into the pinned palette, or a 24-bit
 *  word) -> 24-bit word. null/undefined falls to the caller default. */
/**
 * @param {any} color
 * @param {any} fallback
 */
export function rop4InkWord(color, fallback = 0xffffff) {
  if (Number.isInteger(color) && color >= 0 && color <= 4) {
    const hex = ROP4_DIALOGUE_PALETTE[color] ?? '#FFFFFF';
    return Number.parseInt(hex.slice(1), 16);
  }
  return Number.isInteger(color) ? (color >>> 0) : fallback;
}

/* The honest status word every report must carry (greppable; the tests pin
 *  it so the label cannot rot). The face is RESOLVED by guest execution, not
 *  by a sheet-cell decoder: `tools/rop-audit/rop4-font-cpu.py` runs the
 *  guest's own MX engine (MX_fntOpen 0x428ec / MX_fntDrawString 0x449dc ->
 *  FntGroup_RowModule 0x3f54c) under Unicorn over df1683/df1684/df1685 and
 *  bakes `public/assets4/font-mx.json`; re-running it on 2026-10-22 produced
 *  a parsed-identical atlas (3567+1313+1313 glyphs, pinned by
 *  tests/rop4-secondpass-pins.test.js). fntOpen itself still reads n=0 on
 *  these sheets — metrics come from the bake. The host rasteriser walk below
 *  runs only while that atlas is absent (headless probes). */
export const ROP4_NATIVE_FONT_STATUS = 'native MX face (guest MX_fntDrawString @0x449dc bake in font-mx.json, Unicorn-reproduced; advance @0x7bd2c/@0x7bf9c + ink @0x7bd34 + pitch @0x84108; fntOpen n=0 on df533_0/df534_0 so metrics come from the bake; host rasteriser only while the atlas is absent)';

/**
 * @param {any} what
 * @param {any} msg
 */
function fail(what, msg) {
  throw new RangeError(`rop4 nativefont: ${what} ${msg}`);
}

/* The advance cell for one glyph in the port's walk: the pinned model
 *  (`rop4GlyphAdvance`) answers Han (10 0x7bd2c), space (3) and the >0x20
 *  non-printable arm (7 — `GetRealEngWidth 0x7bf9c` outside 0x21..0x7E);
 *  printable ASCII is `getSubStringSize 0x7833c` — a RUNTIME glyph table of
 *  the unresolved face — so the port answers it with the host metric when a
 *  context can measure (labelled: same face the old single fillText used,
 *  now placed in the native grid), else the 7-cell default. Han/space are
 *  ALWAYS the pinned word, never the host metric. */
/**
 * @param {any} ctx
 * @param {any} ch
 */
function advanceOf(ctx, ch) {
  const pinned = rop4GlyphAdvance(ch);
  if (pinned !== 0) return pinned;
  let m = NaN;
  try { m = ctx.measureText(ch).width; } catch { m = NaN; }
  return Number.isFinite(m) && m > 0 ? m : ROP4_DIALOGUE_OTHER_ADVANCE_CELL;
}

const ROP4_DIALOGUE_OTHER_ADVANCE_CELL = 7;

/**
 * @param {any} runs
 * @param {any} color
 */
function nativeRunList(runs, color) {
  const list = typeof runs === 'string' ? [{ text: runs, color }] : (Array.isArray(runs) ? runs : null);
  if (!list) fail('paint', 'runs must be a string or [{text,color}] array');
  return list;
}

/**
 * @param {any} run
 */
function nativeRunText(run) {
  return typeof run?.text === 'string' ? run.text : '';
}

/**
 * @param {any} st
 */
function paintNativeMetricsNativeBranch(st) {
  // Native glyphs: legacy callers hand a fillText BASELINE; the guest draws from the glyph-row origin
  // (11 px high face), so a baseline y becomes y - 9 unless the caller already speaks native y (`top`).
  let pen = st.x;
  let glyphs = 0;
  let cells = 0;
  const yy = st.top ? st.y : st.y - 9;
  for (const run of st.list) {
    const text = nativeRunText(run);
    const ink = rop4InkWord(run?.color, st.color);
    const r = paintNativeText(st.ctx, text, { x: pen, y: yy, color: ink });
    glyphs += r.ops.length;
    cells += r.ops.length;
    const last = r.ops[r.ops.length - 1];
    if (last) {
      // pen after the last glyph (DrawSDKString r7 += w), + the 1px gap the next glyph/run takes
      const font = DEFAULT_NATIVE_FONT_STORE.getFont();
      const encode = DEFAULT_NATIVE_FONT_STORE.getEncoder();
      const lastByteKey = encode?.(text)?.at(-1)?.toString(16) ?? '';
      const adv = last.n === 2 ? 10 : (font?.advance?.[lastByteKey] ?? 7);
      pen = last.x + adv + 1;
    }
  }
  return { glyphs, cells, widthPx: pen - st.x };
}

/**
 * @param {any} ctx
 * @param {any} ch
 * @param {any} fallback
 */
function nativeMeasureWidth(ctx, ch, fallback) {
  try { return ctx.measureText(ch).width; } catch { /* expected: host metric optional */ return fallback; }
}

/**
 * @param {any} st
 */
function paintNativeMetricsFallbackBranch(st) {
  let pen = st.x;
  let glyphs = 0;
  let cells = 0;
  for (const run of st.list) {
    const text = nativeRunText(run);
    const ink = rop4InkWord(run?.color, st.color);
    st.ctx.fillStyle = `rgb(${(ink >> 16) & 0xff},${(ink >> 8) & 0xff},${ink & 0xff})`;
    for (const ch of text) {
      const adv = advanceOf(st.ctx, ch);
      cells += 1;
      if (ch !== ' ') {
        const w = nativeMeasureWidth(st.ctx, ch, adv);
        st.ctx.fillText(ch, pen + Math.max(0, (adv - w) / 2), st.y);
        glyphs += 1;
      }
      pen += adv;
    }
  }
  return { glyphs, cells, widthPx: pen - st.x };
}

/**
 * Draw one text run with the native per-glyph advance walk. `runs` is
 * either a plain string (single white run) or `[{text, color?}]` (the
 * markup-resolved segments from ./dialogue.js layouts, colors as 24-bit
 * words like `0xffffff`). Each glyph is centred inside its native advance
 * cell (the host face is stretched to the native grid, never re-flowed by
 * host metrics); U+0020 consumes its advance and draws nothing, exactly
 * like RowModule's space arm (0x3f748-0x3f750).
 *
 * @param {any} ctx 2d context (fillText required).
 * @param {any} runs
 * @param {any} x baseline of the FIRST glyph cell (the remaining
 *   destructured fields are `y` (baseline), `_fontSize` (defaults to the
 *   native 10-px cell body), `color`, and `top`).
 * @returns {any} receipt.
 */
export function paintNativeMetricsRun(ctx, runs, { x, y, fontSize: _fontSize = 10, color = 0xffffff, top = false } = {}) {
  if (DEFAULT_NATIVE_FONT_STORE.getFont() && ctx && typeof ctx.fillRect === 'function') {
    return paintNativeMetricsNativeBranch({ ctx, list: nativeRunList(runs, color), x, y, color, top });
  }
  if (!ctx || typeof ctx.fillText !== 'function') fail('paint', 'a fillText-capable 2d context required');
  return paintNativeMetricsFallbackBranch({ ctx, list: nativeRunList(runs, color), x, y, color });
}

/* Draw an array of lines at the native pitch (`ROP4_DIALOGUE_BODY_PITCH`
 *  21 0x84108, or the mode-2 pitch 11 0x84460 when the caller says so).
 *  Each line is a `runs` value per paintNativeMetricsRun. */
/**
 * @param {any} ctx
 * @param {any} lines
 * @param {any} x
 */
export function paintNativeMetricsLines(ctx, lines, { x, y, pitch = ROP4_DIALOGUE_BODY_PITCH, fontSize = 10, color = 0xffffff } = {}) {
  const /** @type {any[]} */ receipts = [];
  lines.forEach(/** @param {any} line @param {any} i */ (line, i) => {
    receipts.push(paintNativeMetricsRun(ctx, line, { x, y: y + pitch * i, fontSize, color }));
  });
  const glyphs = receipts.reduce(/** @param {any} n @param {any} r */ (n, r) => n + r.glyphs, 0);
  const cells = receipts.reduce(/** @param {any} n @param {any} r */ (n, r) => n + r.cells, 0);
  return { lines: lines.length, glyphs, cells, pitch, receipts };
}
