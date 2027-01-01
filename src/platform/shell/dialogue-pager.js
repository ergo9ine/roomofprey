// @ts-check
/**
 * Pure multi-page dialogue pagination controller (`E10` §2.2 `DUP-09`,
 * `PORT_COMPLETION_PLAN` §3.2).
 *
 * Replaces the 4 duplicated `pageIndex` / `pageCount` pagination loops across
 * Packs 1–4 hosts in `src/app.js`.
 */

/**
 * @typedef {{items: any[]} & Record<string, any>} DialogueLine
 * @typedef {{lines: DialogueLine[]} & Record<string, any>} DialoguePage
 * @typedef {{pages: Array<{lines: DialogueLine[]}>}} DialogueLayout
 */

/** @param {number} index @param {number} pageCount @returns {number} */
function clampPage(index, pageCount) {
  if (pageCount <= 0) return 0;
  if (!Number.isInteger(index) || index < 0) return 0;
  return index >= pageCount ? pageCount - 1 : index;
}

/**
 * Create a deterministic dialogue pager slicing `lines` into fixed-size pages.
 * @param {{ lines?: readonly string[], linesPerPage?: number }} [options]
 */
export function createDialoguePager(options = {}) {
  const linesPerPage = Number.isInteger(options.linesPerPage) && (/** @type {number} */ (options.linesPerPage)) > 0
    ? (/** @type {number} */ (options.linesPerPage))
    : 3;
  let lines = Array.isArray(options.lines) ? [...options.lines] : [];
  let pageIndex = 0;

  const pageCount = () => (lines.length === 0 ? 0 : Math.ceil(lines.length / linesPerPage));

  return {
    get linesPerPage() { return linesPerPage; },
    get totalLines() { return lines.length; },
    get pageIndex() { return pageIndex; },
    get pageCount() { return pageCount(); },
    get isFirstPage() { return pageIndex <= 0; },
    get isLastPage() {
      const count = pageCount();
      return count === 0 || pageIndex >= count - 1;
    },
    currentLines() {
      const count = pageCount();
      if (count === 0) return [];
      const start = pageIndex * linesPerPage;
      return lines.slice(start, start + linesPerPage);
    },
    /** Advance to next page; returns `true` if advanced, `false` if already on last page. */
    next() {
      const count = pageCount();
      if (pageIndex + 1 >= count) return false;
      pageIndex += 1;
      return true;
    },
    /** Move to previous page; returns `true` if moved, `false` if already on first page. */
    prev() {
      if (pageIndex <= 0) return false;
      pageIndex -= 1;
      return true;
    },
    /** @param {number} index @returns {number} */
    goto(index) {
      pageIndex = clampPage(index, pageCount());
      return pageIndex;
    },
    /** @param {readonly string[]} nextLines @returns {number} */
    setLines(nextLines) {
      lines = Array.isArray(nextLines) ? [...nextLines] : [];
      pageIndex = 0;
      return pageCount();
    },
    reset() {
      lines = [];
      pageIndex = 0;
    },
    snapshot() {
      const count = pageCount();
      return Object.freeze({
        pageIndex,
        pageCount: count,
        linesPerPage,
        totalLines: lines.length,
        isLastPage: count === 0 || pageIndex >= count - 1,
      });
    },
  };
}

/**
 * Re-split a prebuilt `{ pages: [{ lines }] }` layout into pages of
 * `linesPerPage` lines, renumbering each line's `lineIndex` within its page.
 * @param {DialogueLayout | null | undefined} layout
 * @param {number} linesPerPage
 * @param {string} [label]
 * @returns {ReadonlyArray<Readonly<{pageIndex: number, lines: ReadonlyArray<DialogueLine & {lineIndex: number}>}>>}
 */
export function splitLayoutPages(layout, linesPerPage, label = 'dialogue pager') {
  if (!Number.isInteger(linesPerPage) || linesPerPage < 1) {
    throw new RangeError(`${label}: linesPerPage >= 1`);
  }
  if (!layout || !Array.isArray(layout.pages) || layout.pages.length === 0) return Object.freeze([]);
  const lines = layout.pages.flatMap((p) => p.lines);
  const pages = [];
  for (let i = 0; i < lines.length; i += linesPerPage) {
    pages.push(Object.freeze({
      pageIndex: pages.length,
      lines: Object.freeze(lines.slice(i, i + linesPerPage).map((l, k) => ({ ...l, lineIndex: k }))),
    }));
  }
  return Object.freeze(pages);
}

/**
 * Select the active page of a laid-out dialogue (`{ page, pageIndex, pageCount, hasMore }`),
 * clamping `pageIndex` into bounds or returning `null` for an empty layout.
 * @param {DialogueLayout | null | undefined} layout
 * @param {number} [pageIndex]
 * @returns {{page: {lines: DialogueLine[]}, pageIndex: number, pageCount: number, hasMore: boolean} | null}
 */
export function selectDialoguePage(layout, pageIndex = 0) {
  if (!layout || !Array.isArray(layout.pages) || layout.pages.length === 0) return null;
  const index = clampPage(pageIndex, layout.pages.length);
  return {
    page: layout.pages[index],
    pageIndex: index,
    pageCount: layout.pages.length,
    hasMore: index < layout.pages.length - 1,
  };
}

/** Return a shallow-copied page carrying only the first `revealed` glyph items (typewriter). @param {DialoguePage} page @param {number} revealed @returns {DialoguePage} */
export function slicePageForReveal(page, revealed) {
  let remaining = Number.isInteger(revealed) && revealed >= 0 ? revealed : 0;
  const lines = page.lines.map((line) => {
    if (remaining <= 0) return { ...line, items: [] };
    const take = line.items.slice(0, remaining);
    remaining -= take.length;
    return { ...line, items: take };
  });
  return { ...page, lines };
}

/** Total drawable glyph item count on one laid-out page. @param {DialoguePage} page @returns {number} */
export function pageGlyphCount(page) {
  return page.lines.reduce((n, line) => n + line.items.length, 0);
}
