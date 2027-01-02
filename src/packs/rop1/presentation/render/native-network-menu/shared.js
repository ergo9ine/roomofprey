// @ts-check

/** Shared constants and plain-H2 text metrics for the network menu. */

import { NETWORK_TEXT_WIDTH } from '../../ui/native-network-menu.js';

export const NOTEBOOK = Object.freeze({ seq: 2, direction: 1, frame: 0, x: 120, y: 200 });
export const HEADING = Object.freeze({ child: 5, x: 182, y: 125, anchor: 0x21 });

export const COLOR_RECORD_BLUE = Object.freeze({ css: '#0800ce', rgb: [8, 0, 206] });
export const COLOR_BODY_GRAY = Object.freeze({ css: '#4a4c47', rgb: [74, 76, 71] });
/** Separately labeled browser-only adapter note: readable light on the
 *  black canvas. Native bank text stays body gray and must not change. */
export const COLOR_ADAPTER_NOTE = Object.freeze({ css: '#dddddd' });

export const TEXT_LINE_HEIGHT = 15;

/** Native H2 plain metrics: ASCII 32..126 advance 7 / extent 6, else 11/10.
 *  Letters a..i stay literal ASCII here (never dialogue-icon expansion). */
export const H2_ASCII_ADVANCE = 7;
export const H2_ASCII_EXTENT = 6;
export const H2_KOREAN_ADVANCE = 11;
export const H2_KOREAN_EXTENT = 10;

/**
 * @param {any} ch
 * @returns {any}
 */
export function h2AdvanceExtent(ch) {
  const code = ch.codePointAt(0);
  if (Number.isInteger(code) && code >= 32 && code <= 126) {
    return { advance: H2_ASCII_ADVANCE, extent: H2_ASCII_EXTENT };
  }
  return { advance: H2_KOREAN_ADVANCE, extent: H2_KOREAN_EXTENT };
}

/** Wrap one `;`-split native line into plain H2 rows of at most `width`.
 *  Pure, literal-preserving (no icon semantics, no trimming). 
 * @param {any} line
 * @param {any} width
 * @returns {any}
 */
export function wrapH2PlainLine(line, width = NETWORK_TEXT_WIDTH) {
  const text = String(line);
  if (!Number.isInteger(width) || width < 1) throw new RangeError('native-network-render: wrap width must be >= 1');
  if (text.length === 0) return Object.freeze(['']);
  const rows = [];
  let current = '';
  let pen = 0;
  for (const ch of text) {
    const { advance, extent } = h2AdvanceExtent(ch);
    if (current.length > 0 && pen + extent > width) {
      rows.push(current);
      current = '';
      pen = 0;
      if (ch === ' ') continue;
    }
    current += ch;
    pen += advance;
  }
  rows.push(current);
  return Object.freeze(rows);
}

/**
 * Split `;` lines then H2-wrap each at `width` (15px rows downstream).
 * @param {any} text
 * @param {any} width
 * @returns {any}
 */
export function splitAndWrapH2(text, width = NETWORK_TEXT_WIDTH) {
  const lines = String(text).split(';');
  const out = [];
  for (const line of lines) {
    for (const row of wrapH2PlainLine(line, width)) out.push(row);
  }
  return Object.freeze(out);
}

// HF_GetWidth2 0x470d8 measures from the raw cursor, with a one-pixel
// initial width and full advances. H2 drawing (0x48858/0x48a68) instead
// fits occupied extents and skips leading spaces after choosing its pen.
/**
 * @param {any} text
 * @param {any} width
 * @returns {any[]}
 */
export function centeredH2Rows(text, width) {
  const raw = [...String(text)];
  const measuredWidth = /** @type {(start: any) => number} */ ((start) => {
    let measured = 1;
    for (let i = start; i < raw.length && raw[i] !== ';'; i++) {
      const next = measured + h2AdvanceExtent(raw[i]).advance;
      if (next > width) return measured;
      measured = next;
    }
    return measured === 1 ? 0 : measured;
  });
  /** @type {any[]} */
  const rows = [];
  let start = 0;
  let line = '';
  let pen = 0;
  const finish = () => rows.push({ text: line, width: measuredWidth(start) });
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === ';') {
      finish();
      start = i + 1;
      line = '';
      pen = 0;
      continue;
    }
    const { advance, extent } = h2AdvanceExtent(ch);
    if (pen === 0 && ch === ' ') continue;
    if (pen > 0 && pen + extent > width) {
      finish();
      start = i;
      line = '';
      pen = 0;
      if (ch === ' ') continue;
    }
    line += ch;
    pen += advance;
  }
  finish();
  return rows;
}

/** Adapter explanation geometry (clearly below the native zones). */
export const ADAPTER_NOTE_POS = Object.freeze({ x: 120, y: 300, width: 200 });
