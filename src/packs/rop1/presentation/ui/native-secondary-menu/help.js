// @ts-check
import { getHelpBody, getHelpTitle } from '../../../../../resources/native-help-text.js';
import { LOGICAL_WIDTH, LOGICAL_HEIGHT, pointInRect, isCancelTouch, scrollBarHit } from './shared.js';
import { withRevision, withOwner } from './owner.js';
import { cp949ByteLengthOf } from './options.js';

// ---------------------------------------------------------------------------
// 4. Help: eight topics, six-line source-span pages
// ---------------------------------------------------------------------------

export const HELP_WIDTH = 96;

export const HELP_MAX_LINES = 6;

export const HELP_LINE_HEIGHT = 15;

export function helpGeometryOf(/** @type {any} */ phase, /** @type {any} */ lcdW = LOGICAL_WIDTH, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  const cx = lcdW >> 1;
  const cy = lcdH >> 1;
  if (phase === 'nogame') {
    const titleY = cy - 0x33;
    const titleX = cx;
    const scrollbarX = cx + 0x37;
    const bodyX = cx - 0x30;
    const bodyY = titleY + 0x1d;
    return Object.freeze({
      title: Object.freeze({ x: titleX, y: titleY }),
      body: Object.freeze({ x: bodyX, y: bodyY, w: 96 }),
      scrollbar: Object.freeze({ x: scrollbarX, y: bodyY, length: 72 }),
      scrollbarHit: Object.freeze({ x: scrollbarX, y: bodyY - 1, length: 72 }),
    });
  }
  const titleY = cy - 0x55;
  const titleX = 0x76;
  const scrollbarX = 0xb4;
  const scrollbarHitX = 0xb7;
  const bodyX = 0x46;
  const bodyY = titleY + 0x1d;
  return Object.freeze({
    title: Object.freeze({ x: titleX, y: titleY }),
    body: Object.freeze({ x: bodyX, y: bodyY, w: 96 }),
    scrollbar: Object.freeze({ x: scrollbarX, y: bodyY, length: 72 }),
    scrollbarHit: Object.freeze({ x: scrollbarHitX, y: bodyY - 1, length: 72 }),
  });
}

export const HELP_GEOMETRY = Object.freeze({
  ingame: helpGeometryOf('ingame', LOGICAL_WIDTH, LOGICAL_HEIGHT),
  nogame: helpGeometryOf('nogame', LOGICAL_WIDTH, LOGICAL_HEIGHT),
});

export function helpTitleBar(/** @type {any} */ titleX, /** @type {any} */ baseY) {
  if (!Number.isInteger(titleX) || !Number.isInteger(baseY)) throw new TypeError('secondary-menu: title bar needs integers');
  const barX = titleX - 36;
  const barY = baseY + 17;
  return Object.freeze({
    barX, barY,
    track: Object.freeze({ x: barX, y: barY - 1, w: 73, h: 5 }),
    segments: Object.freeze(Array.from({ length: 8 }, (/** @type {any} */ _, /** @type {any} */ i) => Object.freeze({ x: barX + 1 + 9 * i, y: barY - 1, w: 8, h: 5, topic: i }))),
    leftArrow: Object.freeze({ direction: 3, x: barX - 12, y: barY + 1 }),
    rightArrow: Object.freeze({ direction: 4, x: barX + 83, y: barY + 1 }),
    leftZone: Object.freeze({ x: barX - 16, y: barY - 10, w: 15, h: 15 }),
    rightZone: Object.freeze({ x: barX + 74, y: barY - 10, w: 15, h: 15 }),
  });
}

/**
 * Only topic 1 (`기본 조작`) routes to `HF_DrawTextIncludeImage`; all
 * other topics use ordinary `HF_DrawText3` (`HelpMenu_setText@0x499c8`
 * context). Inline `a..i` help-icon parsing applies to topic 1 only —
 * ordinary topics keep those ASCII letters as plain glyphs (topic 5's
 * `www.eamobile` / `.co.kr` / email text must never become icons).
 */

export const HELP_ICON_TOPIC = 1;

/** Default body ink per topic: RGB75, except the green panel (topic 6). */
export function helpDefaultColor(/** @type {any} */ topic) {
  if (!Number.isInteger(topic) || topic < 0 || topic > 7) throw new RangeError('secondary-menu: bad help topic');
  return topic === 6 ? '#f7f4ce' : '#4b4b4b';
}

const HELP_COLORS = Object.freeze({
  '&': '#ffffff',
  '|': '#e39c54',
  '{': '#ddc566',
  '}': '#d6b082',
  $: '#4b4b4b',
  '\\': '#0d00ce',
});

const HELP_ICON_LETTERS = 'abcdefghi';

/**
 * Tokenize one help body preserving every raw UTF-16 index and the
 * original CP949 byte offset/length of each source character
 * (corpus-verified: ASCII 1 byte, all other corpus characters 2 bytes;
 * reproduces all 16 `t/RTH_TOUCH` entry spans exactly).
 */

export function tokenizeHelpBody(/** @type {any} */ bodyText, /** @type {any} */ iconsEnabled = false) {
  if (typeof bodyText !== 'string') throw new TypeError('secondary-menu: help body must be a string');
  const tokens = [];
  let i = 0;
  let byte = 0;
  for (const ch of bodyText) {
    const byteLength = cp949ByteLengthOf(ch);
    if (ch === ';') tokens.push({ type: 'newline', char: ch, rawIndex: i, byteOffset: byte, byteLength });
    else if (ch === '&' || ch === '|' || ch === '{' || ch === '}' || ch === '$' || ch === '\\') {
      tokens.push({ type: 'color', color: HELP_COLORS[ch], char: ch, rawIndex: i, byteOffset: byte, byteLength });
    } else if (iconsEnabled && HELP_ICON_LETTERS.includes(ch)) {
      tokens.push({ type: 'icon', iconIndex: HELP_ICON_LETTERS.indexOf(ch), letter: ch, rawIndex: i, byteOffset: byte, byteLength });
    } else {
      const cp = /** @type {any} */ (ch.codePointAt(0));
      tokens.push({ type: 'glyph', char: ch, rawIndex: i, byteOffset: byte, byteLength, ascii: cp >= 32 && cp <= 126 });
    }
    i += ch.length;
    byte += byteLength;
  }
  return Object.freeze(tokens.map((/** @type {any} */ t) => Object.freeze(t)));
}

function helpPrintableAdvance(/** @type {any} */ token) {
  // Native `HF_GetByteLenPrintable`: icons count as ordinary ASCII.
  if (token.type === 'icon') return 7;
  return token.ascii ? 7 : 11;
}

function helpDrawAdvance(/** @type {any} */ token, /** @type {any} */ iconDrawWidth) {
  if (token.type === 'icon') return iconDrawWidth;
  return token.ascii ? 7 : 11;
}

function helpExtent(/** @type {any} */ token) {
  // Native inclusive wrap rule: ASCII/icons pen+6, Korean pen+10.
  if (token.type === 'icon') return 6;
  return token.ascii ? 6 : 10;
}

/**
 * Native printable line walk (`HF_GetLineCount` / `HF_GetByteLenPrintable`
 * domain): explicit `;` forces a line, wraps use the inclusive occupied
 * extent, colors are zero-width. Returns frozen line token ranges
 * `[{ start, end }]` over the token array.
 *
 * Span rule (original-byte oracle, `HF_GetByteLenPrintable@0x4732c`):
 * after an explicit newline, following spaces attach to the PREVIOUS
 * span (consumed before the cut); after an implicit wrap, the unlaid
 * leading space attaches to the NEXT span (topic4 page2 is [99,112):
 * byte99 is that space). The draw pass (`reflowHelpPage`) still skips
 * leading spaces, so visible layout is unchanged — only span metadata
 * keeps the byte. Line ranges stay contiguous: each page span is
 * `[first.startByte, last.endByte)`.
 */

/** Commit one printable line span into the walk state. */
function commitHelpPrintableLine(/** @type {any} */ state, /** @type {any} */ end) {
  if (end > state.start) state.lines.push(Object.freeze({ start: state.start, end }));
  state.start = end;
  state.pen = 0;
  state.hasDrawable = false;
}

/** Advance `state.t` past following glyph spaces (span-attach rule inputs). */
function skipHelpPrintableSpaces(/** @type {any} */ ctx) {
  const { tokens, state, bound } = ctx;
  while (state.t < bound && tokens[state.t].type === 'glyph' && tokens[state.t].char === ' ') state.t += 1;
}

/** One step of the printable line walk over the mutable walk state. */
function helpPrintableStep(/** @type {any} */ ctx) {
  const { tokens, width, state } = ctx;
  const tok = tokens[state.t];
  if (tok.type === 'color') { state.t += 1; return; }
  if (tok.type === 'newline') {
    state.t += 1;
    skipHelpPrintableSpaces({ tokens, state, bound: tokens.length });
    commitHelpPrintableLine(state, state.t);
    return;
  }
  if (!state.hasDrawable && tok.type === 'glyph' && tok.char === ' ') { state.t += 1; return; }
  if (state.pen + helpExtent(tok) > width && state.hasDrawable) {
    commitHelpPrintableLine(state, state.t);
    skipHelpPrintableSpaces({ tokens, state, bound: tokens.length });
    return;
  }
  state.pen += helpPrintableAdvance(tok);
  state.hasDrawable = true;
  state.t += 1;
}

export function helpPrintableLines(/** @type {any} */ tokens, /** @type {any} */ width = HELP_WIDTH) {
  if (!Array.isArray(tokens)) throw new TypeError('secondary-menu: help tokens required');
  if (!Number.isInteger(width) || width < 1) throw new RangeError('secondary-menu: bad help width');
  const state = /** @type {any} */ ({ lines: [], start: 0, pen: 0, hasDrawable: false, t: 0 });
  while (state.t < tokens.length) {
    helpPrintableStep({ tokens, width, state });
  }
  commitHelpPrintableLine(state, state.t);
  return Object.freeze(state.lines);
}

/**
 * Reflow one printable page token range at page-local y0
 * (`HelpMenu_Render` draws the selected raw byte span afresh; implicit
 * printable wraps never leak fabricated breaks into the draw domain).
 * Returns frozen lines of drawable items with page-local y
 * (0, 15, ...), logical + pixel pens, and per-item ink (entry default
 * plus inline controls). Icon items (topic 1 only) use the real image
 * width with the native -3 pixel offset.
 */

/** Commit one reflowed line into the walk state. */
function commitReflowLine(/** @type {any} */ state) {
  state.lines.push(Object.freeze({ items: Object.freeze(state.items), width: state.L }));
  state.items = [];
  state.L = 0;
  state.P = 0;
}

/** Append one icon/glyph draw item and advance the logical/pixel pens. */
function reflowPushItem(/** @type {any} */ ctx) {
  const { state, tok, drawAdv } = ctx;
  if (tok.type === 'icon') {
    const drawX = state.P - 3;
    state.items.push(Object.freeze({
      kind: 'icon', iconIndex: tok.iconIndex, letter: tok.letter,
      x: state.L, drawX, advance: drawAdv, y: 0, color: state.color, rawIndex: tok.rawIndex, byteOffset: tok.byteOffset,
    }));
    state.L += drawAdv;
    state.P = drawX + drawAdv;
  } else {
    state.items.push(Object.freeze({
      kind: 'glyph', char: tok.char, x: state.L, drawX: state.P, advance: drawAdv,
      y: 0, color: state.color, rawIndex: tok.rawIndex, byteOffset: tok.byteOffset,
    }));
    state.L += drawAdv;
    state.P += drawAdv;
  }
}

/** One step of the reflow walk over the mutable walk state. */
function reflowHelpStep(/** @type {any} */ ctx) {
  const { tokens, end, width, iconDrawWidth, state } = ctx;
  const tok = tokens[state.t];
  if (tok.type === 'color') { state.color = tok.color; state.t += 1; return; }
  if (tok.type === 'newline') {
    commitReflowLine(state);
    state.t += 1;
    while (state.t < end && tokens[state.t].type === 'glyph' && tokens[state.t].char === ' ') state.t += 1;
    return;
  }
  if (tok.type === 'glyph' && tok.char === ' ' && state.items.length === 0) { state.t += 1; return; }
  const drawAdv = helpDrawAdvance(tok, iconDrawWidth);
  if (state.L + helpExtent(tok) > width && state.items.length > 0) {
    commitReflowLine(state);
    if (tok.type === 'glyph' && tok.char === ' ') { state.t += 1; return; }
  }
  reflowPushItem({ state, tok, drawAdv });
  state.t += 1;
}

export function reflowHelpPage(/** @type {any} */ tokens, /** @type {any} */ start, /** @type {any} */ end, /** @type {any} */ { defaultColor = '#4b4b4b', width = HELP_WIDTH, iconDrawWidth = 11 } = {}) {
  if (!Array.isArray(tokens)) throw new TypeError('secondary-menu: help tokens required');
  let color = defaultColor;
  for (let k = 0; k < start; k++) {
    if (tokens[k].type === 'color') color = tokens[k].color;
  }
  const state = /** @type {any} */ ({ color, lines: [], items: [], L: 0, P: 0, t: start });
  while (state.t < end) {
    reflowHelpStep({ tokens, end, width, iconDrawWidth, state });
  }
  if (state.items.length > 0) commitReflowLine(state);
  const lines = state.lines;
  if (lines.length === 0) lines.push(Object.freeze({ items: Object.freeze([]), width: 0 }));
  return Object.freeze(lines.map((/** @type {any} */ line, /** @type {any} */ li) => Object.freeze({
    items: Object.freeze(line.items.map((/** @type {any} */ it) => Object.freeze({ ...it, y: li * HELP_LINE_HEIGHT }))),
    width: line.width,
    lineIndex: li,
  })));
}

/**
 * Paginate one help body exactly like native `HelpMenu_setText`:
 * `HF_GetLineCount`, page count `floor((lineCount-1)/6)+1`, and each
 * page's raw CP949 span derived by repeated
 * `HF_GetByteLenPrintable(width96, maxLines6)`. Every page is reflowed
 * at y0. Returns frozen pages
 * `[{ pageIndex, lines, span: { startByte, byteLength, startRaw, endRaw } }]`.
 */

export function paginateHelpBody(/** @type {any} */ bodyText, /** @type {any} */ { iconsEnabled = false, width = HELP_WIDTH, defaultColor = '#4b4b4b', iconDrawWidth = 11 } = {}) {
  const tokens = tokenizeHelpBody(bodyText, iconsEnabled);
  const lineRanges = helpPrintableLines(tokens, width);
  const count = Math.max(1, Math.floor((lineRanges.length - 1) / HELP_MAX_LINES) + 1);
  const pages = [];
  for (let p = 0; p < count; p++) {
    const chunk = lineRanges.slice(p * HELP_MAX_LINES, p * HELP_MAX_LINES + HELP_MAX_LINES);
    const start = chunk[0].start;
    const end = chunk[chunk.length - 1].end;
    const firstToken = tokens[start];
    const lastToken = tokens[end - 1];
    const lines = reflowHelpPage(tokens, start, end, { defaultColor, width, iconDrawWidth });
    pages.push(Object.freeze({
      pageIndex: p,
      lines,
      span: Object.freeze({
        startByte: firstToken.byteOffset,
        byteLength: (lastToken.byteOffset + lastToken.byteLength) - firstToken.byteOffset,
        startRaw: firstToken.rawIndex,
        endRaw: lastToken.rawIndex + (lastToken.char ?? lastToken.letter).length,
      }),
    }));
  }
  return Object.freeze(pages);
}

/**
 * Flat laid-out lines for a body (page-local y, each line carrying its
 * pageIndex). Prefer `paginateHelpBody` for span metadata.
 */

export function layoutHelpBody(/** @type {any} */ bodyText, /** @type {any} */ { iconsEnabled = false, width = HELP_WIDTH, defaultColor = '#4b4b4b' } = {}) {
  if (typeof bodyText !== 'string') throw new TypeError('secondary-menu: help body must be a string');
  const pages = paginateHelpBody(bodyText, { iconsEnabled, width, defaultColor });
  const flat = [];
  for (const page of pages) {
    for (const line of page.lines) flat.push(Object.freeze({ ...line, pageIndex: page.pageIndex }));
  }
  return Object.freeze(flat);
}

/** Page count: floor((lineCount-1)/6)+1 over the native line count. */
export function helpPageCount(/** @type {any} */ bodyText, /** @type {any} */ optsOrLayoutFn = null) {
  if (typeof optsOrLayoutFn === 'function') {
    const lines = optsOrLayoutFn(bodyText);
    const n = lines.length;
    if (n < 1) return 1;
    return Math.floor((n - 1) / HELP_MAX_LINES) + 1;
  }
  const opts = optsOrLayoutFn ?? {};
  return paginateHelpBody(bodyText, opts).length;
}

/** Six-line page slice (0-based pageIndex) reflowed at y0. */
export function helpPageLines(/** @type {any} */ bodyText, /** @type {any} */ pageIndex, /** @type {any} */ optsOrLayoutFn = null) {
  if (typeof optsOrLayoutFn === 'function') {
    const lines = optsOrLayoutFn(bodyText);
    const count = helpPageCount(bodyText, () => lines);
    if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= count) {
      throw new RangeError('secondary-menu: bad help page');
    }
    return Object.freeze(lines.slice(pageIndex * HELP_MAX_LINES, pageIndex * HELP_MAX_LINES + HELP_MAX_LINES));
  }
  const opts = optsOrLayoutFn ?? {};
  const pages = paginateHelpBody(bodyText, opts);
  if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= pages.length) {
    throw new RangeError('secondary-menu: bad help page');
  }
  return pages[pageIndex].lines;
}

function helpOptsForTopic(/** @type {any} */ topic) {
  return { iconsEnabled: topic === HELP_ICON_TOPIC, defaultColor: helpDefaultColor(topic) };
}

// Approved ROP1-B287 (S08-01): the APK leaves HelpMenu_setText's talk state armed after Help closes; the port does not
export function createHelpMenu(/** @type {any} */ {
  topic = 0, page = 1, phase = 'ingame', revision = 0, owner = null, renderCached = false,
} = {}) {
  if (!Number.isInteger(topic) || topic < 0 || topic > 7) throw new RangeError('secondary-menu: bad help topic');
  if (phase !== 'ingame' && phase !== 'nogame') throw new RangeError('secondary-menu: bad help phase');
  const bodyText = getHelpBody(topic);
  const count = paginateHelpBody(bodyText, helpOptsForTopic(topic)).length;
  if (!Number.isInteger(page) || page < 1 || page > count) throw new RangeError('secondary-menu: bad help page');
  const base = Object.freeze({
    kind: 'help-menu',
    topic,
    page,
    pageCount: count,
    phase,
    title: getHelpTitle(topic),
    bodyText,
    ...(renderCached ? { renderCached: true, cachedTopic: topic } : {}),
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}

/** Cached Help changes topic now and resolves its text/page state in Render. */
export function helpSetTopic(/** @type {any} */ state, /** @type {any} */ topic) {
  if (!state || state.kind !== 'help-menu') throw new TypeError('secondary-menu: help-menu required');
  if (!Number.isInteger(topic) || topic < 0 || topic > 7) throw new RangeError('secondary-menu: bad help topic');
  if (state.renderCached === true) {
    if (state.topic === topic) return state;
    return withRevision(Object.freeze({ ...state, topic }), state.ownerRevision ?? 0);
  }
  const bodyText = getHelpBody(topic);
  return withRevision(Object.freeze({
    ...state, topic, page: 1, pageCount: paginateHelpBody(bodyText, helpOptsForTopic(topic)).length,
    title: getHelpTitle(topic), bodyText,
  }), state.ownerRevision ?? 0);
}

/**
 * Resolve Help_setText after Render's touch handling. A topic roundtrip
 * within one Render preserves the page because the cached topic matches.
 */

export function helpRenderCached(/** @type {any} */ state) {
  if (!state || state.kind !== 'help-menu') throw new TypeError('secondary-menu: help-menu required');
  if (state.renderCached !== true || state.cachedTopic === state.topic) return state;
  const bodyText = getHelpBody(state.topic);
  return withRevision(Object.freeze({
    ...state, cachedTopic: state.topic, page: 1,
    pageCount: paginateHelpBody(bodyText, helpOptsForTopic(state.topic)).length,
    title: getHelpTitle(state.topic), bodyText,
  }), state.ownerRevision ?? 0);
}

/**
 * Help keys: left/right/4/6 cycle topic (cached mode resets on Render); up/2 wraps
 * 1->last else -1; down/8 wraps last->1 else +1; OK/5 or cancel closes
 * (in-game back is QuitMenu, title back is main — host maps `close`).
 */

/** Help left/right topic cycle. */
function helpTopicKey(/** @type {any} */ ctx) {
  const { state, key } = ctx;
  const delta = (key === -3 || key === 4) ? -1 : 1;
  return { state: helpSetTopic(state, (state.topic + delta + 8) % 8), effect: null };
}

/** Help up/down page step with wrap. */
function helpPageKey(/** @type {any} */ ctx) {
  const { state, key } = ctx;
  const page = (key === -1 || key === 2)
    ? (state.page <= 1 ? state.pageCount : state.page - 1)
    : (state.page >= state.pageCount ? 1 : state.page + 1);
  return { state: withRevision(Object.freeze({ ...state, page }), state.ownerRevision ?? 0), effect: null };
}

export function helpKey(/** @type {any} */ state, /** @type {any} */ key) {
  if (!state || state.kind !== 'help-menu') throw new TypeError('secondary-menu: help-menu required');
  if (key === -3 || key === 4 || key === -4 || key === 6) {
    return helpTopicKey({ state, key });
  }
  if (key === -1 || key === 2 || key === -2 || key === 8) {
    return helpPageKey({ state, key });
  }
  if (key === -5 || key === 5 || key === -16) {
    return { state, effect: Object.freeze({ type: 'close', reason: state.phase === 'ingame' ? 'quit-menu' : 'title-main' }) };
  }
  return { state, effect: null };
}

/**
 * Help touch: cancel first; topic-arrow zones send left/right;
 * scrollbar halves send one up/down page. No wheel/drag.
 */

export function helpTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context = {}) {
  if (!state || state.kind !== 'help-menu') throw new TypeError('secondary-menu: help-menu required');
  const lcdW = context?.lcdW ?? context?.w ?? LOGICAL_WIDTH;
  const lcdH = context?.lcdH ?? context?.h ?? LOGICAL_HEIGHT;
  if (isCancelTouch(x, y, lcdW, lcdH)) {
    return { state, effect: Object.freeze({ type: 'close', reason: state.phase === 'ingame' ? 'quit-menu' : 'title-main' }) };
  }
  const geo = helpGeometryOf(state.phase, lcdW, lcdH);
  const bar = helpTitleBar(geo.title.x, geo.title.y);
  if (pointInRect(x, y, bar.leftZone)) return { state: helpSetTopic(state, (state.topic + 7) % 8), effect: null };
  if (pointInRect(x, y, bar.rightZone)) return { state: helpSetTopic(state, (state.topic + 1) % 8), effect: null };
  if (state.pageCount > 1) {
    // Approved ROP1-B210 (S05-T03): the drawn bar sits one pixel below the
    // native hit origin; pass it so the lower half covers the painted arrow.
    const half = scrollBarHit(geo.scrollbarHit.x, geo.scrollbarHit.y, geo.scrollbarHit.length, x, y,
      context?.packId === 1 ? geo.scrollbar.y : null);
    if (half === 'up') return helpKey(state, -1);
    if (half === 'down') return helpKey(state, -2);
  }
  return { state, effect: null };
}

/** True only for the green product panel (topic 6). */
export function isHelpGreenTopic(/** @type {any} */ topic) {
  return topic === 6;
}
