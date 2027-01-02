// @ts-check
import { ASCII_ADVANCE, KOREAN_ADVANCE, ASCII_EXTENT, KOREAN_EXTENT } from '../../../../../platform/classic/font.js';
import { getActivePatchPolicy } from '../../../../../platform/contracts/patch-policy.js';
import { CHOICE_WIDE_B, CHOICE_TEXT_WIDTH_SUB, CHOICE_LINE_STEP, CHOICE_ROW_PAD, CHOICE_ROW_GAP } from './shared.js';

/**
 * @param {any} label
 * @returns {any}
 */
export function assertLabel(label) {
  if (typeof label !== 'string') throw new TypeError('native-choice: label must be a string');
}

/**
 * @param {any} ch
 * @returns {any}
 */

function isAscii(ch) {
  const code = ch.codePointAt(0);
  return code >= 32 && code <= 126;
}

/**
 * @param {any} ch
 * @returns {any}
 */

function advanceOf(ch) {
  return isAscii(ch) ? ASCII_ADVANCE : KOREAN_ADVANCE;
}

/**
 * @param {any} ch
 * @returns {any}
 */

function extentOf(ch) {
  return isAscii(ch) ? ASCII_EXTENT : KOREAN_EXTENT;
}

/**
 * Native HF_GetLineCount(label, width) in the choice domain.
 *
 * Inclusive occupied-extent wrap (pen + extent must fit width), explicit
 * `;` forces a newline (following spaces attach to the previous span and
 * are skipped), leading spaces of a line are skipped. Choice rows carry a
 * single whole-row color (white 255 / grey 57), so every character except
 * `;` is drawable here. Native HF_IsEscape consumes `&`/`|`/`{`/`}`/`$`/`\`
 * with ZERO width and never draws them (EventMgr_drawMapTitle 0x47084);
 * this routine must not count them as glyphs. A zero-length label is 0 lines
 * natively (HF_GetByteLenPrintable returns 0 bytes; rowH = 15*0+5 = 5).
 */

const CHOICE_ESCAPE_BYTES = Object.freeze(new Set(['&', '|', '{', '}', '$', '\\']));

/**
 * @param {any} label
 * @param {any} width
 * @returns {any}
 */

export function hfChoiceLineCount(label, width) {
  assertLabel(label);
  if (!Number.isInteger(width) || width < 1) throw new RangeError('native-choice: width must be >= 1');
  if (label.length === 0) return 0;
  let lines = 1;
  let pen = 0;
  let hasDrawable = false;
  const chars = [...label];
  let t = 0;
  while (t < chars.length) {
    const ch = chars[t];
    if (ch === ';') {
      t += 1;
      while (t < chars.length && chars[t] === ' ') t += 1;
      lines += 1;
      pen = 0;
      hasDrawable = false;
      continue;
    }
    if (CHOICE_ESCAPE_BYTES.has(ch)) {
      t += 1; // HF_IsEscape: zero width, not drawn
      continue;
    }
    if (!hasDrawable && ch === ' ') {
      t += 1;
      continue;
    }
    if (pen + extentOf(ch) > width && hasDrawable) {
      lines += 1;
      pen = 0;
      hasDrawable = false;
      if (ch === ' ') {
        t += 1;
        continue;
      }
    }
    pen += advanceOf(ch);
    hasDrawable = true;
    t += 1;
  }
  return lines;
}

/**
 * Wrap one label with the same rule, returning drawable line strings
 * (without `;`). Used for the paint plan so geometry and text agree.
 */
/**
 * @param {any} label
 * @param {any} width
 * @returns {any}
 */

export function wrapChoiceLabel(label, width) {
  assertLabel(label);
  if (!Number.isInteger(width) || width < 1) throw new RangeError('native-choice: width must be >= 1');
  if (label.length === 0) return [];
  const lines = [];
  let current = '';
  let pen = 0;
  let hasDrawable = false;
  const chars = [...label];
  const commit = () => {
    lines.push(current);
    current = '';
    pen = 0;
    hasDrawable = false;
  };
  let t = 0;
  while (t < chars.length) {
    const ch = chars[t];
    if (ch === ';') {
      commit();
      t += 1;
      while (t < chars.length && chars[t] === ' ') t += 1;
      continue;
    }
    if (CHOICE_ESCAPE_BYTES.has(ch)) {
      t += 1; // HF_IsEscape: zero width, never drawn
      continue;
    }
    if (!hasDrawable && ch === ' ') {
      t += 1;
      continue;
    }
    if (pen + extentOf(ch) > width && hasDrawable) {
      commit();
      if (ch === ' ') {
        t += 1;
        continue;
      }
    }
    current += ch;
    pen += advanceOf(ch);
    hasDrawable = true;
    t += 1;
  }
  lines.push(current);
  return lines;
}

/** Menu width B = W > 239 ? 176 : (W-2)&255 (literal disassembly branch). */
/**
 * @param {any} W
 * @returns {any}
 */

export function choiceMenuWidth(W) {
  if (!Number.isInteger(W) || W < 1) throw new RangeError('native-choice: W must be a positive integer');
  if (W > 239) return CHOICE_WIDE_B;
  return (W - 2) & 255;
}

/**
 * Full layout for W,H framebuffer and ordered original labels.
 * Literal y: (H-57-10*n-7*(n-1)-11*L-4*(L-3))>>1 with floor-halving.
 * Rows share menu x, width B, height 15*lineCount+5, pitch height+7.
 */
/**
 * @param {any} W
 * @param {any} H
 * @param {any} labels
 * @returns {any}
 */

export function computeChoiceLayout(W, H, labels) {
  if (!Number.isInteger(H) || H < 1) throw new RangeError('native-choice: H must be a positive integer');
  if (!Array.isArray(labels) || (labels.length !== 2 && labels.length !== 3)) {
    throw new RangeError('native-choice: labels must be an array of 2 or 3 strings');
  }
  for (const label of labels) assertLabel(label);
  const n = labels.length;
  const B = choiceMenuWidth(W);
  const textWidth = B - CHOICE_TEXT_WIDTH_SUB;
  if (textWidth < 1) throw new RangeError('native-choice: menu too narrow for text');
  const lineCounts = labels.map((label) => hfChoiceLineCount(label, textWidth));
  const L = lineCounts.reduce((a, b) => a + b, 0);
  const x = Math.floor((W - B) / 2);
  const y = Math.floor((H - 57 - 10 * n - 7 * (n - 1) - 11 * L - 4 * (L - 3)) / 2);
  const rows = [];
  let rowY = y;
  for (let i = 0; i < n; i++) {
    const height = CHOICE_LINE_STEP * lineCounts[i] + CHOICE_ROW_PAD;
    rows.push(Object.freeze({
      index: i,
      label: labels[i],
      lineCount: lineCounts[i],
      lines: Object.freeze(wrapChoiceLabel(labels[i], textWidth)),
      x,
      y: rowY,
      w: B,
      h: height,
    }));
    rowY += height + CHOICE_ROW_GAP;
  }
  return Object.freeze({
    n,
    B,
    L,
    x,
    y,
    W,
    H,
    textWidth,
    rows: Object.freeze(rows),
  });
}

/** Native inclusive row test (MainFrame_isPointInZone 0x4db3c accepts both edges). */
/**
 * @param {any} px
 * @param {any} py
 * @param {any} row
 * @returns {any}
 */

function pointInRowNative(px, py, row) {
  return px >= row.x && px <= row.x + row.w && py >= row.y && py <= row.y + row.h;
}

/** Inclusive native point test (bounded to painted choice bar pixels under Approved ROP1-B28). */
/**
 * @param {any} px
 * @param {any} py
 * @param {any} row
 * @param {any} policy
 * @returns {any}
 */

export function pointInRowInclusive(px, py, row, policy = null) {
  // Approved ROP1-B28 (S10-08): the APK accepts x+w and y+h inclusive, 1px past the painted bar; the port bounds hit testing to painted pixels (row.x + row.w - 1, row.y + row.h - 1).
  const active = policy ?? getActivePatchPolicy();
  if (active.isEnabled('ROP1-B28')) {
    const hit = px >= row.x && px <= row.x + row.w - 1 && py >= row.y && py <= row.y + row.h - 1;
    // Emit only where the correction mattered: the native hit edge is outside the painted bar.
    if (!hit && pointInRowNative(px, py, row)) {
      active.patchFired({
        id: 'ROP1-B28',
        site: 'native-choice.pointInRowInclusive',
        detail: { px, py, x: row.x, y: row.y, w: row.w, h: row.h },
      });
    }
    return hit;
  }
  return pointInRowNative(px, py, row);
}
