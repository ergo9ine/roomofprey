// @ts-check
/**
 * Pack-1 typewriter owner: confirm servicing and raw reveal advance.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { dialogueLayout } from '../../../../platform/classic/scene.js';
import { laneFirePatch, lanePatchEnabled, resolveTextRevealMode, portraitsTrackerOf } from './shared.js';
import { flatPageItems, advanceRevealStep } from './reveal-steps.js';
import { pagesForDialogueFor } from './pages.js';

/**
 * Resolve the ordinary/proceed textbox owners for this tick.
 * @param {any} c
 * @param {any} snap
 * @param {any} ordinaryProceed
 * @returns {{ ordinaryOwner: any, proceedOwner: any, active: boolean }}
 */
function confirmRevealOwners(c, snap, ordinaryProceed) {
  const session = c.state.session.session;
  const ordinaryOwner = snap.wait === 'dialogue' && ordinaryProceed?.textbox === session.dialogue
    ? ordinaryProceed : null;
  if (ordinaryOwner) ordinaryOwner.result = 'pending';
  const choiceOwner = c.state.choice.choiceOwner;
  const proceedOwner = snap.wait === 'select' && choiceOwner?.session === session
    && choiceOwner.id === snap.select?.id
    && choiceOwner.textboxProceed?.textbox === session.dialogue ? choiceOwner : null;
  return { ordinaryOwner, proceedOwner, active: Boolean(ordinaryOwner || proceedOwner) };
}

/** Advance the dialogue page by one revealed prefix (pack-1 confirmed OK).
 * @param {any} c
 * @param {any} pages
 * @returns {void}
 */
function turnRevealPage(c, pages) {
  const screen = c.state.screen;
  screen.pageIndex += 1;
  screen.pagesCache.nativeRevealPage = screen.pageIndex;
  screen.pagesCache.nativeRawOffset = pages[screen.pageIndex].rawStart;
  screen.revealShown = 0;
}

/** Retire the finished textbox and reset the MainFrame / flashlight phase.
 * @param {any} c
 * @returns {void}
 */
function retireRevealTextbox(c) {
  const screen = c.state.screen;
  screen.pagesCache.nativeTextboxRetired = true;
  screen.pagesCache.nativeRawOffset = 0;
  screen.pageIndex = 0;
  screen.revealShown = 0;
  screen.gameFrame = 0;
  if (lanePatchEnabled(c, 'ROP1-B234')) {
    if (typeof screen.flashlightPhase === 'number') {
      const phase = screen.flashlightPhase;
      screen.flashlightPhase = 0; // Approved ROP1-B234 (S18-V03): reset with the counter.
      if (phase !== 0) laneFirePatch(c, 'ROP1-B234', 'app.tickDialogueReveal.retireTextbox', { phase });
    }
  }
  portraitsTrackerOf(c).reset();
}

/**
 * Service a confirmed dialogue page (ordinary movie or choice prompt). The
 * page-still-typing arm completes the page; a completed non-last page turns;
 * a completed last page retires the text owner.
 * @param {any} c
 * @param {any} page
 * @param {any[]} pages
 * @param {any[]} items
 * @param {{ ordinaryOwner: any, proceedOwner: any }} owners
 * @returns {boolean}
 */
function serviceConfirmReveal(c, page, pages, items, owners) {
  const { ordinaryOwner, proceedOwner } = owners;
  if (ordinaryOwner) ordinaryOwner.result = 'serviced';
  else proceedOwner.textboxProceed = null;
  const screen = c.state.screen;
  const offset = screen.pagesCache.nativeRawOffset;
  if (offset < page.rawEnd && !proceedOwner) {
    // Partial page + pending OK: force current-page end on this real
    // Process tick (0x37460), not at the input/paint callback.
    screen.pagesCache.nativeRawOffset = page.rawEnd;
    screen.revealShown = items.length;
  } else if (offset >= page.rawEnd && screen.pageIndex < pages.length - 1) {
    // Completed page + pending OK: turn once, with an empty prefix;
    // later phase>0 ticks type the next page normally (0x37444..50).
    turnRevealPage(c, pages);
  } else if (ordinaryOwner) {
    // The ordinary movie returns false and lets tickEvent pump its
    // continuation. Do not replace this owner from the input callback.
    ordinaryOwner.result = 'retire';
    return true;
  } else if (offset < page.rawEnd) {
    // Approved ROP1-B235 (S10-02): the APK's page-still-typing arm only
    // completes the page and keeps the prompt box through the eight confirm
    // paints (0x373e0..0x373fc); the port retires a confirmed choice's box
    // in this same tick, so neither the leftover prompt nor the phase-0 SKIP
    // label can appear between the choice and its follow-up event.
    if (lanePatchEnabled(c, 'ROP1-B235')) {
      retireRevealTextbox(c);
      laneFirePatch(c, 'ROP1-B235', 'app.tickDialogueReveal.confirmedTyping', {
        offset,
        rawEnd: page.rawEnd,
        pageIndex: screen.pageIndex,
      });
    } else {
      // Native: complete the page and keep the prompt box.
      screen.pagesCache.nativeRawOffset = page.rawEnd;
      screen.revealShown = items.length;
    }
  } else {
    // Approved ROP1-B235 (S10-02): a confirmed choice whose page was still
    // typing retires here too; a last completed page initTextBox retires
    // only the text owner and resets MainFrame (0x3746c/0x360b4).
    // tickMovie's select arm ignores its false result (0x37ed8 mov r0,#1),
    // so quest, popup countdown and the VM wait remain owned until the
    // close receipt.
    retireRevealTextbox(c);
  }
  return true;
}

/**
 * Advance one page's raw reveal offset across escapes/spaces and delimiters
 * (HF_GetNextLen 0x472c0 / HF_GetNextWord 0x47178).
 * @param {string} raw
 * @param {number} start
 * @param {any} page
 * @param {string} mode
 * @returns {{ next: number, delimiter: boolean, offEnd: boolean }}
 */
function scanRevealAdvance(raw, start, page, mode) {
  let next = Math.max(page.rawStart, Math.min(page.rawEnd, start));
  const scanned = next < page.rawEnd;
  let delimiter = false;
  while (next < page.rawEnd) {
    const char = String.fromCodePoint(/** @type {number} */ (raw.codePointAt(next)));
    next += char.length;
    if (';&|{}$\\'.includes(char)) continue;
    if (mode === 'word') {
      if (' !,.?\n'.includes(char)) {
        delimiter = true;
        break;
      }
    } else if (char !== ' ') break;
  }
  return { next, delimiter, offEnd: scanned && mode === 'word' && !delimiter };
}

/**
 * Consume a trailing run of zero-width escape codes and spaces (native
 * HF_GetByteLenPrintable 0x4732c counts them into the page total).
 * @param {string} raw
 * @param {number} next
 * @param {number} pageEnd
 * @returns {number}
 */
function trailingRevealEnd(raw, next, pageEnd) {
  let tail = next;
  while (tail < pageEnd) {
    const tailChar = String.fromCodePoint(/** @type {number} */ (raw.codePointAt(tail)));
    if (!(';&|{}$\\'.includes(tailChar) || tailChar === ' ')) break;
    tail += tailChar.length;
  }
  return tail;
}

/**
 * Advance the pack-1 raw reveal offset for the current page.
 * @param {any} c
 * @param {any} snap
 * @param {any} page
 * @param {any[]} items
 * @returns {boolean}
 */
function advancePack1Reveal(c, snap, page, items) {
  const screen = c.state.screen;
  // HF_GetNextLen 0x472c0 skips spaces/escapes, then consumes one
  // printable character; HF_GetNextWord 0x47178 scans through its first
  // delimiter. Track source UTF-16 offsets (token.rawIndex), NOT
  // native byte counts: one recovered Korean character is one step in
  // either representation, while its encoded byte width differs.
  // Scan the served (laid-out) string cached by pagesForDialogue, not the
  // shipped rawText: corrected offsets into the served string stop one
  // glyph short (or one long) when scanned against the shipped string.
  const raw = screen.pagesCache.revealRaw ?? snap.dialogue.rawText;
  const start = screen.pagesCache.nativeRawOffset;
  const mode = resolveTextRevealMode(c);
  const scan = scanRevealAdvance(raw, start, page, mode);
  let next = scan.next;
  // Approved ROP1-B157 (S09-V01): the APK's HF_GetNextWord 0x472a8 returns end+1-start when its scan runs off the text, which EventMgr_setCurLineLength 0x37344..0x3734c clamps to _talkPageTotalLength; the port stops the word reveal exactly at page.rawEnd.
  // Approved ROP1-B298 (S01-R27-02): the APK counts trailing escapes/spaces into the page total (HF_GetByteLenPrintable 0x4732c) so its last-glyph tick needs one more empty tick and the arrow waits; the port completes the page on the last-glyph tick instead.
  if (scan.offEnd) {
    if (lanePatchEnabled(c, 'ROP1-B157')) {
      next = Math.min(page.rawEnd, next);
      laneFirePatch(c, 'ROP1-B157', 'app.tickDialogueReveal.wordScanEnd', {
        start,
        rawEnd: page.rawEnd,
      });
    } else {
      // Native (end+1)-start length, clamped to _talkPageTotalLength by
      // EventMgr_setCurLineLength 0x37344..0x3734c.
      next = Math.min(page.rawEnd, next + 1);
    }
  }
  if (lanePatchEnabled(c, 'ROP1-B298')) {
    const tail = trailingRevealEnd(raw, next, page.rawEnd);
    if (tail > next && tail >= page.rawEnd) {
      next = page.rawEnd;
      laneFirePatch(c, 'ROP1-B298', 'app.tickDialogueReveal.trailingAdvance', {
        start,
        next,
        rawEnd: page.rawEnd,
      });
    }
  }
  screen.pagesCache.nativeRawOffset = next;
  screen.revealShown = items.filter((item) => item.rawIndex + (item.char?.length ?? 1) <= next).length;
  return next !== start;
}

/**
 * Pack-1 branch of the typewriter owner.
 * @param {any} c
 * @param {any} snap
 * @param {{ page: any, pages: any[], items: any[], birthPage: boolean, ordinaryProceed: any }} reveal
 * @returns {boolean}
 */
function pack1RevealTick(c, snap, reveal) {
  const { page, pages, items, birthPage, ordinaryProceed } = reveal;
  const owners = confirmRevealOwners(c, snap, ordinaryProceed);
  // tickTextBox's zero-total branch initializes the first printable
  // prefix but does NOT clear _proceedTalk (0x37458). A confirm on the
  // blank birth frame therefore completes the page on the SECOND tick.
  if (owners.active && !birthPage && page.rawEnd > page.rawStart) {
    return serviceConfirmReveal(c, page, pages, items, owners);
  }
  return advancePack1Reveal(c, snap, page, items);
}

/** Service only the textbox that already owned the start of this tick.
 * EventMgr_tickEvent calls tickMovie at 0x3957c before running new opcodes
 * at 0x3960c; a textbox created by those opcodes first paints with no glyphs.
 * Compare the VM's textbox object, not its text key: consecutive commands
 * may create a fresh textbox with exactly the same map/text/face values.
 * @param {any} c
 * @param {any} snap
 * @param {any} dialogueAtTickStart
 * @param {any} [ordinaryProceed]
 * @returns {boolean}
 */
export function tickDialogueRevealFor(c, snap, dialogueAtTickStart, ordinaryProceed = null) {
  if (!snap.dialogue || snap.skipping) return false;
  const layout = dialogueLayout(snap, snap.effectSprite !== null);
  if (!layout) return false;
  const session = c.state.session.session;
  const screen = c.state.screen;
  const newTextbox = session.dialogue !== dialogueAtTickStart;
  if (newTextbox) screen.pagesCache = { key: null, pages: [] };
  const pages = pagesForDialogueFor(c, snap, layout);
  if (newTextbox) return false;
  if (screen.pagesCache.nativeTextboxRetired === true) return false;
  const birthPage = screen.pagesCache.nativePagePending === true;
  screen.pagesCache.nativePagePending = false;
  const page = pages[Math.min(screen.pageIndex, pages.length - 1)];
  const items = flatPageItems(page);
  if (session.gamePack?.id === 1) {
    return pack1RevealTick(c, snap, { page, pages, items, birthPage, ordinaryProceed });
  }
  if (screen.revealShown >= items.length) return false;
  screen.revealShown = advanceRevealStep(items, screen.revealShown, c);
  return true;
}

