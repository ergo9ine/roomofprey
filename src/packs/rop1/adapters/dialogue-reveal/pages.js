// @ts-check
/**
 * Dialogue pagination cache, page text, and placed-bank room ownership.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { layoutText } from '../../../../platform/classic/text.js';
import { placedTrackerOf } from './shared.js';

// -------------------------- dialogue page owners -------------------------

/** Room-load ownership for the placed-sprite bank (native loadEvtObj
 *  calloc): every real room entry installs a zeroed bank, including
 *  same-room reloads. Called on the live snapshot before painting --
 *  never from a speculative/stale build.
 * @param {any} c
 * @param {any} snap
 * @returns {void}
 */
export function syncPlacedBankFor(c, snap) {
  if (!snap || snap.mapId === undefined) return;
  const screen = c.state.screen;
  if (snap.mapId !== screen.lastPlacedMapId) {
    screen.lastPlacedMapId = snap.mapId;
    placedTrackerOf(c).reset();
  }
}

/** Textbox identity for portrait resets. The global native MainFrame has
 *  separate completion/initTemp ownership; setTextBox does not reset it.
 * @param {any} snap
 * @returns {string | null}
 */
export function dialogueKeyOf(snap) {
  const dialogue = snap?.dialogue;
  if (!dialogue) return null;
  const face = dialogue.face;
  return `${snap.mapId}:${dialogue.mode}:${dialogue.profileId}:${dialogue.textId}:` +
    (face ? `${face.a}:${face.faceId}:${face.motion}` : 'noface');
}

/** Pagination for the waiting dialogue (pages complete before advanceDialogue).
 * @param {any} c
 * @param {any} snap
 * @param {any} layout
 * @returns {any}
 */
export function pagesForDialogueFor(c, snap, layout) {
  const dialogue = snap.dialogue;
  const key = `${snap.mapId}:${dialogue.mode}:${dialogue.profileId}:${dialogue.textId}`;
  const session = c.state.session.session;
  const screen = c.state.screen;
  const assets = c.state.assets;
  const textbox = session?.dialogue ?? null;
  if (screen.pagesCache.key !== key || screen.pagesCache.textbox !== textbox) {
    // Real recovered-font layout (live text-api.md): raw markers/colors
    // preserved, icon advances from exact c/RPT1 widths, overflow paginates.
    // Pages stay left-laid-out here: slicePageForReveal owns per-prefix
    // center alignment and the Pack1 caption's full-line right alignment,
    // so the cached page never carries an anchor offset.
    // Captions (kind 'caption') open one wide page: native
    // EventMgr_setTextScript 0x37740..0x37768 sets maxLinePage to the total
    // line count, so the whole caption shows at once (layout.maxLines is
    // the wide caption cap from dialogueLayout).
    // Approved ROP1-B119 (S09-V01, round 10): the APK maps a-i to help icons in every H3 string (HF_DrawTextAnchorH3 0x47e20..0x484ec); the port draws a-i as t/RFTE Latin glyphs in map-51 op37 studio dialogue lines 196/197/200/201.
    const laidOut = layoutText(dialogue.rawText, {
      font: assets.bitmapFont,
      width: layout.wrapWidth,
      maxLines: layout.maxLines,
      lineHeight: layout.lineHeight,
      align: 'left',
      iconAdvance: assets.iconAdvances,
      packId: session?.gamePack?.id ?? 1,
      mapId: snap.mapId,
      textId: dialogue.textId,
      mode: dialogue.mode,
      profileId: dialogue.profileId,
      face: dialogue.face,
      closeup: dialogue.closeup,
    });
    const pages = laidOut.pages;
    // Approved opening-text corrections (ROP1-B292..B297) change the served
    // length, so the pack-1 typewriter must scan the laid-out (served)
    // string, not snap.dialogue.rawText: page rawStart/rawEnd and item
    // rawIndex are offsets into laidOut.sourceText (servedDialogueText).
    const revealRaw = laidOut.sourceText ?? dialogue.rawText;
    // Reachable ROP1 text owners begin after initTextBox: event initTemp,
    // ordinary textbox retirement, or the corpus choice -> opcode-20
    // event boundary. setTextBox itself DOES NOT zero page-total/offset
    // (0x36b9c..0x36c74); this latch models those reset owners, not an
    // arbitrary direct native setter inheriting an unfinished old page.
    // Later pages and repaints are not newly initialized textboxes.
    screen.pagesCache = { key, pages, textbox, revealRaw, nativePagePending: true,
      nativeRevealPage: 0, nativeRawOffset: pages[0]?.rawStart ?? 0 };
    screen.pageIndex = 0;
    screen.revealShown = 0;
  }
  if (screen.pagesCache.nativeRevealPage !== screen.pageIndex) {
    screen.pagesCache.nativeRevealPage = screen.pageIndex;
    screen.pagesCache.nativeRawOffset = screen.pagesCache.pages[Math.min(screen.pageIndex, screen.pagesCache.pages.length - 1)]?.rawStart ?? 0;
  }
  return screen.pagesCache.pages;
}

/** Plain screen-reader text for one laid-out page (markers resolved).
 *  S06-02 (r36 S06): the pack-1 mirror carries the page's own
 *  characters. EventMgr_drawText 0x370fc -> HF_DrawTextAnchorH3
 *  0x47b1c draws the raw script bytes; icon codes draw c/RPT1
 *  pictures (0x48480) with no added characters, and a soft wrap
 *  adds no space. So in pack 1 an icon contributes no word, a
 *  soft wrap joins with no space, and only a literal ';' hard
 *  break becomes one space (source spaces are kept as glyphs).
 *  Packs 2-6 keep the port word '［그림］' and the ' ' join.
 *  S06-02 (r35 S07 round 3): preserve each revealed source space even
 *  when HF_DrawTextAnchorH3 skips it at a line start (0x47df8) and emit
 *  a hard-break space only when its ';' is in the revealed range. The
 *  layout retains that boundary as `line.separator` (soft wraps get their
 *  literal spaces, hard breaks their ';' plus following spaces); the
 *  mirror joins only up to the last line with revealed items, so a birth
 *  frame is '' and 'AAA;BBB' reveals 'A', not 'A '.
 * @param {any} page
 * @param {any} [packId]
 * @returns {string}
 */
export function laidOutPageText(page, packId = null) {
  const isPack1 = packId === 1 || (packId !== null && typeof packId === 'object' && packId.id === 1);
  if (isPack1) {
    if (!Array.isArray(page?.lines) || page.lines.length === 0) return '';
    const texts = page.lines.map(/** @param {any} line */ (line) => line.items.map(/** @param {any} item */ (item) => (item.kind === 'glyph' ? item.char : '')).join(''));
    let last = -1;
    for (let i = 0; i < page.lines.length; i += 1) {
      if (Array.isArray(page.lines[i]?.items) && page.lines[i].items.length > 0) last = i;
    }
    if (last < 0) return '';
    let out = texts[0] ?? '';
    for (let i = 1; i <= last; i += 1) {
      const separator = typeof page.lines[i]?.separator === 'string'
        ? page.lines[i].separator
        : (page.lines[i - 1]?.hardBreak === true ? ' ' : '');
      out += separator + (texts[i] ?? '');
    }
    return out;
  }
  return page.lines
    .map(/** @param {any} line */ (line) => line.items.map(/** @param {any} item */ (item) => (item.kind === 'glyph' ? item.char : '［그림］')).join(''))
    .join(' ');
}

/**
 * @param {any} imageId
 * @returns {string}
 */
export function bgRecordName(imageId) {
  return `mt/_IMG_M_${String(imageId).padStart(2, '0')}`;
}
