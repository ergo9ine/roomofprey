// @ts-check
import { rop2TextBoxWrapWidth } from '../../presentation/render/text.js';
import {
  rop2OpenTextBox, rop2TextBoxTick, rop2TextBoxKey, rop2TextBoxPageCount, rop2GlyphCount,
} from '../../presentation/render/textbox.js';
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import {
  LOGICAL_WIDTH, LOGICAL_HEIGHT,
} from '../../../../resources/maps.js';
import { rop2DialogueLinesPerPage } from './dialogue-page.js';
import { resetClosedSelectBoxIfNative } from './dialogue-paint.js';

/** @typedef {Record<string, any>} RoP2BootHostState */

// ---- dialogue textbox (the native _eventManager textbox machine) ----
// One live box per VM text wait, driven by src/render/rop2/textbox.js — the
// guest's own routines field by field (verified frame by frame against the
// emulated libroomofprey2.arm32 on the corpus): +0x80 page start, +0x88
// typed length, +0x8c page length, _iPauseSkipCnt / pause state, +0x78
// dwell. Per game frame EventMgr_tickMovie runs EventMgr_tickTextBox
// @0x3dc94 → setCurLineLength @0x3d140 → HF_GetNextLen @0x52648, which
// types TWO printable glyphs per frame (@0x526b0/@0x526c4), or
// HF_GetNextWord @0x524e8 when option row 6 (텍스트 단어) is set
// ([_iOptionSel+6] @0x3d180); op41 lands the page on its first tick
// (@0x3d1bc). The frame's draw stops at the (skip+1)-th pause char
// (HF_DrawTextAnchorH2 @0x554a4 → EventMgr_PauseText(1)) and the typing
// freezes until OK (EventMgr_keyPressedInTextBox @0x3d228). op37/41/42
// boxes whose dwell byte is not 1 ignore OK and close themselves dwell
// frames after the whole string is typed (tickMovie @0x3de58-0x3deac).
// The select popup's body box (EventMgr_setSelect @0x3c710 setTextBox)
// types the same way (tickMovie cases 64/65 @0x3dfb8) but never takes a
// key (the select owns them). A box is armed on the frame it is first
// seen and ticks from the NEXT frame (tickMovie runs before the opcodes
// that create it, EventMgr_tickEvent) — its first frame draws no glyph.
/**
 * @returns {any}
 */
/**
 * @returns {any}
 */
export function initialDialogueBox() {
  return {
    owner: null, // the LIVE session.dialogue object the box belongs to
    tb: null, // the native textbox state (textbox.js)
    lastKey: null, // last EventMgr_keyPressedInTextBox verdict
    fullNext: false, // static-capture convention: arm fully typed
    lastPageLen: 0, // the +0x8c a new box inherits (see rop2OpenTextBox)
    tickedThisFrame: false,
    frameView: null, // the select body as the expiry frame drew it (selectCommitKey)
    frameViewTicked: false,
    frameDsc: null, // +0xbe drawn by this EventMgr_Render frame before @0x3c9ac-0x3c9c0 decrement
    frameDscAfter: null, // post-decrement +0xbe of this EventMgr_Render frame
    frameDscOwner: null, // live owner latched for this EventMgr_Render frame
  };
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function clearDialogueDscLatchImpl(S) {
  const { dialogueBox } = S;
  dialogueBox.frameDsc = null;
  dialogueBox.frameDscAfter = null;
  dialogueBox.frameDscOwner = null;
}

/** Explicit seam: drop box-local reveal ownership, the latched DSC and
 *  the temporary frame view so the next supplied session.dialogue arms
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  from a clean box. Session/VM state (incl. textDsc) is untouched. */
export function resetDialogueBoxImpl(S) {
  const { dialogueBox } = S;
  Object.assign(dialogueBox, initialDialogueBox());
}

/** Step _eventManager+0xbe once per EventMgr_Render frame that reaches
 *  EventMgr_drawText @ 0x3cb88 → EventMgr_drawTextFrame @ 0x3c830
 *  (Render @ 0x3fb6c-0x3fbf4 / @ 0x3fdf4 / @ 0x3fe00): latch the pre-decrement
 *  byte drawn by drawDscBox @ 0x39c18 / drawNameBox @ 0x3b674, then apply the
 *  epilogue decrement @ 0x3c9ac-0x3c9c0 (`ldrb/lsl/cmp/subgt/strbgt`).
 *  Transition and input repaints in the same frame read `frameDsc` without
 * @param {RoP2BootHostState} S
 * @param {any} live
 * @returns {any}
 *  consuming another step (EventMgr_keyPressedInTextBox @ 0x3d1f8 never draws). */
export function stepDialogueDscImpl(S, live) {
  const { clearDialogueDscLatch, dialogueBox, session } = S;
  if (!live || session.skipping === true || (session.sky?.loaded && (session.sky.phase & 0xff) <= 2)) {
    clearDialogueDscLatch();
    return false;
  }
  const raw = Number.isInteger(session.textDsc) ? (session.textDsc << 24) >> 24 : 0;
  const next = raw > 0 ? raw - 1 : raw;
  const prev = dialogueBox.frameDscOwner === live ? dialogueBox.frameDsc : null;
  session.textDsc = next;
  dialogueBox.frameDsc = raw;
  dialogueBox.frameDscAfter = next;
  dialogueBox.frameDscOwner = live;
  return raw > 0 || (prev !== null && prev !== raw);
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function liveTextOwnerImpl(S) {
  const { session } = S;
  if (session.wait === 'dialogue' && session.dialogue) return session.dialogue;
  if (session.wait === 'select' && session.select && session.dialogue) return session.dialogue;
  if (session.dialogue && session.dialogue.fromSelect === true && session.dialogue.closed !== true) return session.dialogue;
  return null;
}

/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function textWordModeImpl(S) {
  const { session } = S;
  return Array.isArray(session.rop2Options) && session.rop2Options[6] !== 0 && session.rop2Options[6] !== undefined;
}

/**
 * @param {RoP2BootHostState} S
 * @param {any} live
 * @param {any} [stalePageLen]
 * @returns {any}
 */
export function openTextBoxForImpl(S, live, stalePageLen = 0) {
  const { canvas, policy, session } = S;
  const ctx = canvas();
  const lcdW = ctx.canvas?.width ?? LOGICAL_WIDTH;
  const lcdH = ctx.canvas?.height ?? LOGICAL_HEIGHT;
  const op = Number.isInteger(live.opcode) ? live.opcode : (session.wait === 'select' ? (session.select?.opcode ?? null) : null);
  const mode = Number.isInteger(live.mode) ? live.mode : 0;
  return rop2OpenTextBox(/** @type {any} */ ({
    raw: typeof live.rawText === 'string' ? live.rawText : '',
    op, mode,
    width: rop2TextBoxWrapWidth(op, { mode, lcdW }), // +0xa0 (EventMgr_setTextBox @0x3c5e4-0x3c67c)
    maxLines: rop2DialogueLinesPerPage(op, { lcdH }), // +0xa8 (setTextScript arms / initTextBox 3)
    dwell: Number.isInteger(live.scroll?.dwell) ? live.scroll.dwell : null, // +0x78/+0x74 (@0x3e4d8/@0x3e5b4)
    stalePageLen, policy,
  }));
}

/** Arm (or return) the live box. Returns { tb, fresh }. */
/**
 * @param {RoP2BootHostState} S
 * @returns {any}
 */
export function syncDialogueBoxImpl(S) {
  const { dialogueBox, liveTextOwner, openTextBoxFor, policy, session, textWordMode } = S;
  const live = liveTextOwner();
  // ORIGINAL-BUG P2-S01-R2-V02 (gated under Approved ROP2-B20): preserve the previous box's CP949 byte +0x8c across EventMgr_initTextBox/EventMgr_setTextBox
  if (dialogueBox.tb && dialogueBox.owner !== live) {
    dialogueBox.lastPageLen = applyRoP2Patch(policy, 'ROP2-B20', 'EventMgr_initTextBox:clear-stale-page-len', {
      prevPageLen: dialogueBox.tb.pageLen,
    })
      ? 0
      : dialogueBox.tb.pageLen;
  }
  if (!live) {
    dialogueBox.owner = null;
    dialogueBox.tb = null;
    return { tb: null, fresh: false };
  }
  if (dialogueBox.owner === live && dialogueBox.tb) return { tb: dialogueBox.tb, fresh: false };
  dialogueBox.owner = live;
  dialogueBox.tb = openTextBoxFor(live, dialogueBox.lastPageLen);
  dialogueBox.lastKey = null;
  if (session.skipping === true || dialogueBox.fullNext) {
    // skip drive / static capture: the page lands typed at once
    rop2TextBoxTick(dialogueBox.tb, { wordMode: textWordMode(), policy });
    dialogueBox.tb.cursor = dialogueBox.tb.pageLen;
    dialogueBox.fullNext = false;
  }
  return { tb: dialogueBox.tb, fresh: true };
}

/** The expiry frame's kept select view ticks once (its own tickTextBox ran
 *  BEFORE its commit: tickEvent @ 0x3fb5c precedes drawSelect); a frame that
 *  is not the timeout frame drops the kept view instead.
 *  @param {RoP2BootHostState} S */
export function tickDialogueFrameView(S) {
  const { session, dialogueBox, textWordMode } = S;
  // (MainFrame[0] was stepped by this frame's MainFrame_Process @0x5bf9c —
  // the VM tick / the element's own step — before the render reads it.)
  if (dialogueBox.frameView) {
    if (session.select?.timeoutFrame !== true) dialogueBox.frameView = null;
    else if (!dialogueBox.frameViewTicked) {
      rop2TextBoxTick(dialogueBox.frameView, { wordMode: textWordMode(), policy: S.policy });
      dialogueBox.frameViewTicked = true;
    }
  }
}

/** The closed-box arm of tickDialogueReveal: a select body closed by the
 *  commit OK draws nothing (no talk state); the close fade it sits under
 *  steps every other frame (@ 0x3dc00).
 *  @param {RoP2BootHostState} S @param {any} tb @returns {boolean} */
export function tickClosedDialogueBox(S, tb) {
  const { session, dialogueBox, policy, stepDialogueDsc, clearDialogueDscLatch } = S;
  dialogueBox.tickedThisFrame = false;
  resetClosedSelectBoxIfNative(tb, session, policy);
  if (dialogueBox.frameView && !dialogueBox.frameView.closed && session.wait === 'select' && session.select?.timeoutFrame === true) {
    stepDialogueDsc(dialogueBox.owner);
  } else {
    clearDialogueDscLatch();
  }
  return session.wait === 'select';
}

/** The typing arm: one tickTextBox step over the live box, including the
 *  dwell-close arm that resumes the parked script and re-arms the next box.
 *  @param {RoP2BootHostState} S @param {any} tb @param {boolean} fresh
 *  @returns {{ dwellClosed: boolean, moved: boolean, pauseBeforeDraw: any }} */
export function tickDialogueTyping(S, tb, fresh) {
  const { session, dialogueBox, policy, textWordMode, clearDialogueDscLatch, textBoxInitMainFrame, syncDialogueBox, stepDialogueFaces, stepDialogueDsc } = S;
  let moved = false;
  let pauseBeforeDraw = tb.pauseState;
  if (!dialogueBox.tickedThisFrame && !fresh && (session.wait === 'dialogue' || session.wait === 'select' || session.selectRetiredThisFrame === true)) {
    const step = rop2TextBoxTick(tb, { wordMode: textWordMode(), policy });
    if (step.close && session.wait === 'dialogue') {
      // tickMovie @0x3deac: the dwell ran out → EventMgr_initTextBox; the
      // parked script resumes exactly like an OK close.
      dialogueBox.lastPageLen = tb.pageLen;
      dialogueBox.owner = null;
      dialogueBox.tb = null;
      clearDialogueDscLatch();
      textBoxInitMainFrame();
      session.advanceDialogue();
      const nextBox = syncDialogueBox();
      if (nextBox.tb && !nextBox.tb.closed) {
        stepDialogueFaces(dialogueBox.owner, nextBox.tb, nextBox.tb.pauseState);
        stepDialogueDsc(dialogueBox.owner);
      }
      return { dwellClosed: true, moved: true, pauseBeforeDraw };
    }
    moved = step.moved;
    pauseBeforeDraw = step.pauseBeforeDraw;
  }
  return { dwellClosed: false, moved, pauseBeforeDraw };
}

/** The render-side arms of tickDialogueReveal: faces, the +0xbe DSC fade,
 *  and the ▼ blink / paused-marker repaints.
 *  @param {RoP2BootHostState} S @param {any} tb @param {any} typing @returns {boolean} */
export function finishDialogueRevealTick(S, tb, typing) {
  const { dialogueBox, stepDialogueFaces, stepDialogueDsc } = S;
  let moved = typing.moved;
  const pauseBeforeDraw = typing.pauseBeforeDraw;
  // This frame's render draws the op39 faces (slide/motion/cell step), the
  // +0xbe DSC/name-tag fade (@0x3c9ac-0x3c9c0), and the ▼ blink — all change
  // pixels per EventMgr_Render frame while active.
  if (stepDialogueFaces(dialogueBox.owner, tb, pauseBeforeDraw)) moved = true;
  if (stepDialogueDsc(dialogueBox.owner)) moved = true;
  if (!moved && tb.cursor >= tb.pageLen && (tb.mode <= 1 || tb.mode === 4)) moved = true; // ▼ blink @0x39efc
  // A paused flag box (mode <= 1) mid-page blinks the continue marker five
  // frames on / five off (@0x39e64) while the typing is frozen — the host
  // owes a repaint every frame or the marker sits frozen in a static room.
  if (!moved && tb.pauseState === 1 && tb.mode <= 1 && tb.cursor < tb.pageLen) moved = true;
  return moved;
}

/** One game frame of the live box (tickMovie → tickTextBox, dwell arm).
 *  Returns true when the frame changed what the box draws (typed glyphs,
 *  a pause landing, or the box closing) — the host repaints only then.
 *  @param {RoP2BootHostState} S @returns {boolean} */
export function tickDialogueRevealImpl(S) {
  const { dialogueBox, faceView, syncDialogueBox, clearDialogueDscLatch } = S;
  tickDialogueFrameView(S);
  const { tb, fresh } = syncDialogueBox();
  if (!tb) {
    faceView.draws = [];
    faceView.owner = null;
    clearDialogueDscLatch();
    return false;
  }
  if (tb.closed) return tickClosedDialogueBox(S, tb);
  const typing = tickDialogueTyping(S, tb, fresh);
  if (typing.dwellClosed) return true;
  dialogueBox.tickedThisFrame = false;
  return finishDialogueRevealTick(S, tb, typing);
}

/** The swallow arms of EventMgr_keyPressedInTextBox @ 0x3d1f8: an OK that
 *  the box consumes without turning or closing — the dwell lock (+0x78 > 0
 *  0x3d214, 'ignored'), a pause release (EventMgr_PauseText(0) @ 0x3d284,
 *  'unpause') or the typing completion (@ 0x3d270, 'reveal'). Returns
 *  'reveal' for any of them (the detailed verdict rides
 *  dialogueRevealState().lastKey); null = the OK proceeds to the page /
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  close rule (turnDialoguePage). */
export function completeDialogueRevealImpl(S) {
  const { dialogueBox, session, syncDialogueBox, textWordMode } = S;
  if (session.wait !== 'dialogue') return null;
  const { tb } = syncDialogueBox();
  if (!tb) return null;
  if (!(tb.dwell > 0 || tb.pauseState === 1 || tb.cursor < tb.pageLen)) return null;
  dialogueBox.lastKey = rop2TextBoxKey(tb, { wordMode: textWordMode() });
  return 'reveal';
}

/** The page/close half of EventMgr_keyPressedInTextBox (@ 0x3d23c-0x3d28c):
 *  +0x80 += +0x88 and re-measure ('page'), or initTextBox at the string
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  end ('close' — the caller resumes the VM). */
export function turnDialoguePageImpl(S) {
  const { clearDialogueDscLatch, dialogueBox, session, syncDialogueBox, textBoxInitMainFrame, textWordMode } = S;
  if (session.wait !== 'dialogue') return 'close';
  const { tb } = syncDialogueBox();
  if (!tb) return 'close';
  const verdict = rop2TextBoxKey(tb, { wordMode: textWordMode() });
  dialogueBox.lastKey = verdict;
  if (verdict === 'page') return 'page';
  dialogueBox.lastPageLen = tb.pageLen;
  dialogueBox.owner = null;
  dialogueBox.tb = null;
  clearDialogueDscLatch();
  textBoxInitMainFrame();
  return 'close';
}

/** EventMgr_initTextBox @ 0x3a408-0x3a410 `str #0,[MainFrame_Get()]`: every
 *  box close zeroes MainFrame[0] — the word the ▼ blink / face cells
 *  (textMainFrame) and the select close fade (@ 0x3dc00, the VM's
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  gameFrameCount) read. */
export function textBoxInitMainFrameImpl(S, { afterProcess = false } = {}) {
  const { session } = S;
  // A touch is serviced in EventMgr_Render (@0x3fcb8), after this frame's MainFrame_Process
  // step: when the host already pre-stepped MainFrame[0] before EventMgr touch dispatch
  // (session._mainFramePreStepped, S21-V02), tick() skips its head step so MainFrame[0] is
  // zeroed directly; otherwise park one below 0 so tick()'s head step lands on 0.
  session.gameFrameCount = (afterProcess && !session._mainFramePreStepped) ? -1 : 0;
}

/** A select commit — OK (EventMgr_KeyPressed @ 0x3d3dc), a tap on the current
 *  row (-5 → same arm) or the expiry (drawSTimer @ 0x3d770) — tail-calls
 *  EventMgr_keyPressedInTextBox: the BODY box takes that OK. Typing →
 *  typed out; more pages → the next page types under the fade; the last
 *  page → initTextBox: the talk state ends (+0x7e = -1, isTalkState
 *  0x39570) and EventMgr_Render stops calling drawText (@ 0x3fbec) — the
 * @param {RoP2BootHostState} S
 * @param {any} [via]
 * @returns {any}
 *  question box, its sheet, name and faces vanish at the commit. */
export function selectCommitKeyImpl(S, via = {}) {
  const { dialogueBox, policy, session, syncDialogueBox, textBoxInitMainFrame, textWordMode } = S;
  if (session.wait !== 'select') return;
  const { tb } = syncDialogueBox();
  if (!tb) return;
  // EventMgr_Render @0x3fb08: tickEvent -> tickMovie -> tickTextBox @0x3dfc4 runs
  // before drawText @0x3fdf4 and drawSelect @0x3fc04. When drawSTimer times out at
  // @0x3d770, this frame has already ticked the body textbox.
  if (session.select?.timeoutFrame === true && !dialogueBox.tickedThisFrame) {
    rop2TextBoxTick(tb, { wordMode: textWordMode(), policy });
    dialogueBox.tickedThisFrame = true;
  }
  // The EXPIRY commit runs inside drawSelect (drawSTimer @0x3d770), after
  // this frame's drawText (@0x3fbec): the frame still shows the box as it
  // stood — keep that view for the expiry frame's paint (select.timeoutFrame).
  dialogueBox.frameView = session.select?.timeoutFrame === true ? { ...tb } : null;
  dialogueBox.frameViewTicked = true;
  dialogueBox.lastKey = rop2TextBoxKey(tb, { wordMode: textWordMode() });
  if (tb.closed) {
    if (session.dialogue) session.dialogue.closed = true;
    textBoxInitMainFrame({ afterProcess: via?.touch === true });
  }
}

/** EventMgr_KeyPressed @ 0x3d3e0..0x3d3e8 -> @ 0x3d468: while a retired select's
 *  body textbox remains live ([em+0x7e] >= 0, isTalkState == 1) and no popup
 *  stands, an OK key/tap still feeds EventMgr_keyPressedInTextBox without
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  resuming the already-running script queue. */
export function keyRetainedSelectBoxImpl(S, { afterProcess = false } = {}) {
  const { clearDialogueDscLatch, dialogueBox, session, syncDialogueBox, textBoxInitMainFrame, textWordMode } = S;
  if (session.wait === 'dialogue' || session.wait === 'select') return null;
  if (!(session.dialogue && session.dialogue.fromSelect === true && session.dialogue.closed !== true)) return null;
  const { tb } = syncDialogueBox();
  if (!tb || tb.closed) return null;
  const verdict = rop2TextBoxKey(tb, { wordMode: textWordMode() });
  dialogueBox.lastKey = verdict;
  if (tb.closed) {
    dialogueBox.lastPageLen = tb.pageLen;
    dialogueBox.owner = null;
    dialogueBox.tb = null;
    clearDialogueDscLatch();
    session.dialogue.closed = true;
    session.dialogue = null;
    textBoxInitMainFrame({ afterProcess });
    return 'close';
  }
  return verdict;
}

/** Observation-only snapshot of the live box (tests + the band audit lane).
 *  `cursor`/`glyphs` count drawable glyphs of the current page (typed /
 * @param {RoP2BootHostState} S
 * @returns {any}
 *  whole page); the raw native fields ride alongside. */
export function dialogueRevealStateImpl(S) {
  const { dialogueBox } = S;
  const tb = dialogueBox.tb;
  if (!tb) {
    return { armed: false, page: 0, cursor: 0, glyphs: 0, instant: false, complete: true, lastKey: dialogueBox.lastKey };
  }
  const glyphs = rop2GlyphCount(tb.raw, tb.pageStart, tb.pageStart + tb.pageLen, tb.width);
  const cursor = rop2GlyphCount(tb.raw, tb.pageStart, tb.pageStart + tb.cursor, tb.width);
  return {
    armed: true,
    page: tb.page,
    pageCount: rop2TextBoxPageCount(tb.raw, tb.width, tb.maxLines),
    cursor, glyphs,
    instant: tb.op === 41,
    complete: tb.cursor >= tb.pageLen,
    pageStart: tb.pageStart, pageLen: tb.pageLen, typed: tb.cursor,
    pauseState: tb.pauseState, pauseSkip: tb.pauseSkip, dwell: tb.dwell,
    lastKey: dialogueBox.lastKey,
  };
}
