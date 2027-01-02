// @ts-check
/**
 * Keyword subjects, typewriter stepping, page slicing, and show origins.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { WORD_REVEAL_DELIMITERS } from '../state.js';
import { laneFirePatch, lanePatchEnabled, resolveTextRevealMode } from './shared.js';

// ------------------------------ keyword text -----------------------------

/** Keyword-acquisition subject names (native catalog rows).
 * @param {number} keywordId
 * @returns {string | null}
 */
export function keywordSubject(keywordId) {
  switch (keywordId) {
    case 0: return '의문의 초대';
    case 1: return '각자의 사연';
    case 2: return '키워드 파일';
    case 79: return '퀵세이브';
    default: return null;
  }
}

// ----------------------------- reveal stepping ---------------------------

/** One typewriter step: a single printable glyph/icon per tick; spaces are
 *  revealed within the same tick and never consume one on their own.
 * @param {any[]} items
 * @param {number} revealed
 * @returns {number}
 */
export function advanceRevealOnce(items, revealed) {
  if (!Array.isArray(items)) throw new TypeError('app: page items must be an array');
  let n = Number.isInteger(revealed) && revealed >= 0 ? revealed : 0;
  if (n >= items.length) return items.length;
  while (n < items.length) {
    const item = items[n];
    n += 1;
    if (item && item.kind === 'glyph' && item.char === ' ') continue;
    break;
  }
  return n;
}

/**
 * @param {any} page
 * @returns {any[]}
 */
export function flatPageItems(page) {
  if (!page || !Array.isArray(page.lines)) throw new TypeError('app: laid-out page required');
  return page.lines.flatMap(/** @param {any} line */ (line) => line.items);
}

/** One word-reveal step mirroring HF_GetNextWord 0x47178: no pre-skip of
 *  spaces (unlike the basic HF_GetNextLen path, which skips ' '); when the
 *  item at `revealed` is a delimiter ('\n',' ','!',',','.','?' — the native
 *  table at 0x471b0 returns pos-start+1 immediately) reveal just it, so a
 *  lone space after punctuation costs its own tick; otherwise reveal
 *  through the first delimiter inclusive and stop, never swallowing
 *  trailing spaces. Non-glyph items (icons) are word constituents.
 * @param {any[]} items
 * @param {number} revealed
 * @returns {number}
 */
export function advanceRevealWord(items, revealed) {
  if (!Array.isArray(items)) throw new TypeError('app: page items must be an array');
  let n = Number.isInteger(revealed) && revealed >= 0 ? revealed : 0;
  if (n >= items.length) return items.length;
  const first = items[n];
  const firstChar = first && first.kind === 'glyph' && typeof first.char === 'string' ? first.char : null;
  if (firstChar !== null && WORD_REVEAL_DELIMITERS.includes(firstChar)) return n + 1;
  while (n < items.length) {
    const item = items[n];
    n += 1;
    if (item && item.kind === 'glyph' && typeof item.char === 'string'
      && WORD_REVEAL_DELIMITERS.includes(item.char)) break;
  }
  return n;
}


/** Mode-selected typewriter step for the single reveal path.
 * @param {any[]} items
 * @param {number} revealed
 * @param {any} [source]
 * @returns {number}
 */
export function advanceRevealStep(items, revealed, source = null) {
  return resolveTextRevealMode(source) === 'word'
    ? advanceRevealWord(items, revealed)
    : advanceRevealOnce(items, revealed);
}

// ------------------------------ page slicing -----------------------------

/** Visible prefix of a laid-out page after `revealed` items (same tick rule).
 *  With a layout, aligned kinds re-anchor each REVEALED line (never the
 *  full line): 'center' re-centers on the revealed draw-advance sum
 *  (HF_DrawTextAnchorH3 0x47b1c align-1 0x47f10..0x47f2c via HF_GetWidth2
 *  0x470d8, which stops at the revealed end — the text grows outward from
 *  the center while typing; a fully revealed line equals centerLaidOutPage
 *  exactly). Generic 'right' keeps its prefix-based adapter policy;
 *  Pack1 captions explicitly set nativeFullLineRight to measure the whole
 *  line, as HF_DrawTextAnchorH3 align 2 calls HF_GetLineWidth. The default
 *  math mirrors scene.js centerRevealedPage / rightAlignRevealedPage.
 *  Returns new line/item
 *  objects; the cached laid-out page is never mutated.
 * @param {any} page
 * @param {number} revealed
 * @param {any} [layout]
 * @param {any} [context]
 * @returns {any}
 */
export function slicePageForReveal(page, revealed, layout = null, context = null) {
  if (!page || !Array.isArray(page.lines)) throw new TypeError('app: laid-out page required');
  let remaining = Number.isInteger(revealed) && revealed >= 0 ? revealed : 0;
  const align = layout?.align ?? null;
  const rightEdge = layout?.rightEdge ?? null;
  const boxWidth = layout?.wrapWidth ?? null;
  const patchB299 = lanePatchEnabled(context, 'ROP1-B299');
  const lines = page.lines.map(/** @param {any} line */ (line) => {
    if (remaining <= 0) return { ...line, items: [] };
    const take = line.items.slice(0, remaining);
    remaining -= take.length;
    if ((align === 'center' && Number.isInteger(boxWidth) && boxWidth >= 1)
      || (align === 'right' && Number.isFinite(rightEdge))) {
      let sum = 0;
      // Native align 2 calls HF_GetLineWidth (0x47b80..98), unlike
      // align 1's revealed-end HF_GetWidth2 (0x47f10..2c). Only the
      // Pack1 caption owner opts into the full line's fixed right anchor.
      // Approved ROP1-B299 (S09-01): the APK's HF_GetLineWidth (0x47490) lets HF_GetByteLenPrintable (0x4732c, r1=1000) scan past the NUL, while the port sums only this line's own advances.
      const fullLineRight = align === 'right'
        && (layout.nativeFullLineRight === true || !patchB299);
      const measured = fullLineRight ? line.items : take;
      for (const it of measured) sum += Number.isFinite(it?.advance) ? it.advance : 0;
      if (align === 'right' && patchB299 && layout.nativeFullLineRight !== true
        && take.length !== line.items.length) {
        laneFirePatch(context, 'ROP1-B299', 'app.slicePageForReveal.lineWidth', {
          revealed: take.length,
          total: line.items.length,
        });
      }
      let shift = 0;
      if (align === 'center') {
        shift = (boxWidth - sum) >> 1;
      } else {
        shift = rightEdge - (take.length === 0 ? 0 : sum + 1);
      }
      if (shift !== 0) {
        return { ...line, items: take.map(/** @param {any} it */ (it) => ({ ...it, x: it.x + shift, drawX: (it.drawX ?? it.x) + shift })) };
      }
    }
    return { ...line, items: take };
  });
  return { ...page, lines };
}

/** Viewport show-origin for effect modes 0/1: geometry origin PLUS camera
 *  scroll (recovers the native showX/showY, never the camera-subtracted
 *  world origin).
 * @param {any} geometry
 * @param {any} scroll
 * @returns {{ x: number, y: number, w: any }}
 */
export function showOriginFor(geometry, scroll) {
  if (!geometry || !Number.isInteger(geometry.originX) || !Number.isInteger(geometry.originY)) {
    throw new TypeError('app: viewport geometry required');
  }
  return {
    x: geometry.originX + scroll.x,
    y: geometry.originY + scroll.y,
    w: geometry.displayedW,
  };
}
