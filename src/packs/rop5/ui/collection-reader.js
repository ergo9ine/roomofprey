// @ts-check
import { getRop5FontMetrics, measureRop5CharWidth, rop5FontSlot, wrapRop5TextLines } from '../render/typography.js';
import { isRoP5SmallUi } from './dialogue.js';

// Form 15 keeps the illustration and heading in place above six ruled lines.
export const COLLECTION_BODY = Object.freeze({ x: 62, y: 243, w: 836, pitch: 63, rows: 6 });

/** Strip inline color tags (`\x07<0-9>`, `\x0b`) and normalize newlines. */
function stripInlineTags(text) {
  const raw = String(text ?? '').replace(/\r\n?/g, '\n');
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code === 0x07) {
      const next = raw.charCodeAt(i + 1);
      if (next >= 0x30 && next <= 0x39) i += 1;
      continue;
    }
    if (code === 0x0b || (code < 0x20 && code !== 0x0a && code !== 0x09)) continue;
    out += raw[i];
  }
  return out;
}

/**
 * Wrap one paragraph using native `EFont` per-character advances
 * (`letterSpace` applies to non-whitespace glyphs; spaces accumulate unchecked).
 */
function wrapEFontParagraph(para, maxW, font, metrics, letterSpace) {
  if (para === '') return [''];
  const lines = [];
  let line = '';
  let width = 0;
  for (let i = 0; i < para.length; i += 1) {
    const cp = para.codePointAt(i);
    if (cp === undefined) break;
    const ch = String.fromCodePoint(cp);
    if (cp > 0xffff) i += 1;
    const chW = measureRop5CharWidth(ch, font, metrics);
    if (chW === null) return null;
    const isSpace = ch === ' ' || ch === '\t';
    const adv = isSpace ? chW : chW + letterSpace;
    if (line === '' || isSpace || width + adv <= maxW) {
      line += ch;
      width += adv;
    } else {
      lines.push(line);
      line = ch;
      width = adv;
    }
  }
  lines.push(line);
  return lines;
}

/** Wrap text using native `EFont` metrics when installed, else `wrapRop5TextLines`. */
export function wrapCflTextLines(ctx, text, maxW, font) {
  const metrics = getRop5FontMetrics();
  if (!metrics || !Number.isFinite(maxW) || maxW <= 0) {
    return wrapRop5TextLines(ctx, text, maxW, font);
  }
  const ls = Number.isFinite(font?.letterSpace) && font.letterSpace > 0 ? font.letterSpace : 0;
  const paragraphs = stripInlineTags(text).split('\n');
  const out = [];
  for (const para of paragraphs) {
    const wrapped = wrapEFontParagraph(para, maxW, font, metrics, ls);
    if (!wrapped) return wrapRop5TextLines(ctx, text, maxW, font);
    for (const ln of wrapped) out.push(ln);
  }
  return out;
}

// Use the same grouping key for Form 57, its hit map and Form 15's
// item ordinal. Miscellany rows for one folder can be non-contiguous.
export function collectionFolderNameOf(item) {
  for (const src of [item, item?.artwork]) {
    for (const key of ['tag', 'area', 'categoryName', 'folder']) {
      if (typeof src?.[key] === 'string' && src[key].length > 0) return src[key];
    }
  }
  return '';
}

export function collectionFolderIndices(list) {
  const groups = new Map();
  for (const [id, item] of list.entries()) {
    const key = collectionFolderNameOf(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(id);
  }
  return [...groups.values()];
}

export function collectionBodyLayout(ctx, text, font, first = 0) {
  const { w, rows } = COLLECTION_BODY;
  const lines = wrapCflTextLines(ctx, text, w, font);
  const max = Math.max(0, lines.length - rows);
  const start = Math.max(0, Math.min(max, first));
  return { start, max, lines, visible: lines.slice(start, start + rows) };
}

export function collectionBodyLimit(view, width, height) {
  if (view?.tab !== 'detail' || view.detailFullscreen) return 0;
  const item = view.state.items[view.state.activeCategory]?.[view.selected];
  if (!item || item.locked || item.unlocked === false) return 0;
  const font = rop5FontSlot(0, isRoP5SmallUi(width, height));
  return collectionBodyLayout(null, item.description ?? item.desc ?? '', font).max;
}
