// @ts-check
/**
 * Pack-2 host input router — Dialogue paging state and tap-verdict mapping.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { rop2TextBoxWrapWidth } from '../../presentation/render/text.js';
import { rop2DialoguePageView } from '../boot.js';

/**
 * The VM publishes ONE dialogue wait per string and knows nothing of pages;
 * the host owns the page turn, keyed to the live dialogue text.
 * @param {any} snap
 * @returns {string | null}
 */
export function rop2DialogueKey(snap) {
  const d = snap?.dialogue;
  return d ? `${snap.mapId}:${d.mode}:${d.textId}` : null;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function resetRop2DialoguePaging(c) {
  c.state.dialogue.key = null;
  c.state.dialogue.pageIndex = 0;
  c.state.dialogue.pageCount = 0;
  c.state.dialogue.hasMore = false;
}

/**
 * Resolve (and cache) the live dialogue's page view; a null view means no
 * pageable text (the painter draws its textMissing diagnostic).
 * @param {any} c
 * @param {any} snap
 * @returns {any}
 */
export function syncRoP2DialoguePaging(c, snap) {
  const key = rop2DialogueKey(snap);
  if (!key) { resetRop2DialoguePaging(c); return null; }
  if (c.state.dialogue.key !== key) {
    c.state.dialogue.key = key;
    c.state.dialogue.pageIndex = 0;
    c.state.dialogue.pageCount = 0;
    c.state.dialogue.hasMore = false;
  }
  // D3 (sweep-dialogue-select): the page walk must match the PAINTER's
  // paging — thread the live opcode + mode and the LIVE device width through
  // the +0xa8 budget / +0xa0 wrap ladder.
  const view = rop2DialoguePageView(snap.dialogue.rawText, c.state.dialogue.pageIndex, {
    op: snap.dialogue.opcode,
    mode: snap.dialogue.mode,
    width: rop2TextBoxWrapWidth(snap.dialogue.opcode, { mode: snap.dialogue.mode, lcdW: c.canvas.width }),
  });
  if (!view) return null;
  // The live native box (boot) owns the page walk (+0x80/+0xbf); the layout
  // view is only the fallback observation before it is armed.
  const st = c.rop2.dialogueRevealState();
  c.state.dialogue.pageIndex = st.armed ? st.page : view.pageIndex;
  c.state.dialogue.pageCount = st.armed ? st.pageCount : view.pageCount;
  c.state.dialogue.hasMore = st.armed ? st.page < st.pageCount - 1 : view.hasMore;
  return view;
}

/**
 * One OK tap over a dialogue: turn the page while one remains, else ask the
 * VM to advance (native EventMgr_keyPressedInTextBox closes only at the whole
 * string). Never skips to the end, never closes early.
 * @param {any} c
 * @returns {'none'|'skipping'|'reveal'|'page'|'close'}
 */
export function rop2AdvanceDialogueTap(c) {
  const session = c.rop2.session;
  const live = session.snapshot();
  if (live.wait !== 'dialogue' || !live.dialogue) return 'none';
  if (live.skipping === true) return 'skipping'; // keys ignored while skip holds
  // [p2-F5] F2 hunk — OK-to-complete the typing (EventMgr_keyPressedInTextBox
  // @ 0x3d230: while isProceedTalk @ 0x39598 == (+0x88 < +0x8c) the FIRST OK
  // jumps +0x88 to +0x8c and is SWALLOWED — no page turn, no close).
  if (c.rop2.completeDialogueReveal() === 'reveal') {
    c.canvas.dataset.rop2DialogueKey = String(c.rop2.dialogueRevealState().lastKey);
    c.canvas.dataset.rop2DialogueReveal = 'completed';
    return 'reveal';
  }
  const view = syncRoP2DialoguePaging(c, live);
  // EventMgr_keyPressedInTextBox @ 0x3d23c-@ 0x3d28c: +0x80 += +0x88 and
  // re-measure ('page'), or initTextBox at the string end ('close').
  if (c.rop2.turnDialoguePage() === 'page') {
    const st = c.rop2.dialogueRevealState();
    c.state.dialogue.pageIndex = st.page;
    c.state.dialogue.pageCount = st.pageCount ?? view?.pageCount ?? 0;
    c.state.dialogue.hasMore = st.page < (st.pageCount ?? 0) - 1;
    c.canvas.dataset.rop2DialogueKey = 'page';
    c.canvas.dataset.rop2DialogueTurn = `${c.state.dialogue.pageIndex + 1}/${c.state.dialogue.pageCount}`;
    return 'page';
  }
  c.canvas.dataset.rop2DialogueKey = 'close';
  // [S01-01] EventMgr_keyPressedInTextBox @ 0x3d1f8 -> initTextBox @ 0x3a3b8
  // clears the manual textbox only; script continuation resumes on the
  // scheduled event frame.
  if (typeof session.requestDialogueAdvance === 'function') session.requestDialogueAdvance(() => true);
  else session.advanceDialogue();
  // S21-13: EventMgr_setTextScript op38 calls EventMgr_loadImage @ 0x3e4f8
  // synchronously before installing the textbox @ 0x3e51c.
  try { c.rop2.noteDialogueArt?.(session.snapshot()); } catch { /* expected: art bookkeeping */ }
  try { c.rop2.primeFrameArt?.(); } catch { /* expected: art bookkeeping */ }
  if (session.wait === 'delay') c.state.frame.prevWait = null;
  resetRop2DialoguePaging(c);
  return 'close';
}

/**
 * @param {string} tap
 * @returns {string}
 */
export function mapRop2DialogueTapVerdict(tap) {
  if (tap === 'page') return 'advance-page';
  if (tap === 'reveal') return 'advance-reveal';
  return 'advance';
}
