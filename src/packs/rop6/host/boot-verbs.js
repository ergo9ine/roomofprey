// Pack 6 play-loop player verbs: print publishing and the text/choice
// verbs, moved out of the play-loop factory onto the shared `rt`.
import { ROP6_VM_SELECT_SFX } from '../core/vm.js';


function rop6LoopPublishPrint(rt) {
  if (rt.status === 'done' && typeof rt.session.clearIdlePrint === 'function') rt.session.clearIdlePrint(); // [P6-G21] idle field: drop stale inspection dialogue before publishing
  const p = rt.session.vmPrintState();
  const c = rt.session.vmChoiceState();
  rt.published = {
    ...rt.published,
    print: rt.rop6BuildPublishedPrint(p, rt.sceneFx, p.backlogOpen),
    choice: c.open ? c : null,
  };
  rt.onState({ ...rt.published, status: rt.status, block: rt.block, frame: rt.frame });
}
// ---- player verbs (the ONLY things that release a tap wait) ----
// [p6-AUA] MF1: PrintTalk::ProcPrint reads the [+0x11] advance flag (`ldrb r6,[r0,#0x11]` @T 0x1b1d74,
// `cbnz r6` @T 0x1b1d76 — set by KeyProcPrint @T 0x1b1c5e-0x1b1c60 from the talk-panel release
// EventTalk::_pnlTTalk__OnKeypress -> UIKeyPress @T 0x1b1c7c, and from auto mode @T 0x1b1d30) and calls
// PrintTalk::StopVoice @T 0x1b1c00 (@T 0x1b1d88), which runs ChStopSound(2,0) @T 0x1b1c16 when the line's
// voice [PrintTalk+0x24] != -1 (the `adds r3,#1; beq` @T 0x1b1c06-0x1b1c08) and always clears it
// (`mov.w r3,#-1; str r3,[r4,#0x24]` @T 0x1b1c1a-0x1b1c1e); the VOICE tail (@T 0x18e1c4) releases the
// duck. BEFORE the ack: the advance may print the next line, which re-stores [PrintTalk+0x24].
function rop6LoopAdvanceText(rt) {
  if (rt.lineVoice >= 0) { try { rt.audio?.stopChannel?.(2, 0); } catch { /* expected: best-effort headless host optional */ } }
  rt.lineVoice = -1;
  rt.session.advanceText(); rt.status = 'running'; return rt.publishAfterVerb('text');
}
function rop6LoopAnswerChoice(rt, index) {
  const r = rt.session.answerChoice(index);
  return rt.publishAfterVerb(r === null ? `choice:${index}` : r);
}
/** [P6-C03] THE PLAYER'S select lane — one release-inside on answer row `row` (the host hit-tests the
 *  anchored _pnlTAns rows; a release over no row never reaches here: cflUi::ProcessInputEvent_Touch
 *  @0x23df7c -> @0x23dfde-e4 captures nothing). EventSelect::ChangeAnsMot (T @0x1b57b0) via the vm:
 *  an unhighlighted row only HIGHLIGHTS ("select_first_select", tail @0x1b5838); the highlighted row
 *  CONFIRMS ("select_second_select", tail @0x1b58b2) and starts the close — the branch fires in
 *  selectClosePass at verbFrame + ANS_OUT + TALKBACK_OUT. The host plays `sfx` (the device's
 *  PlayUISoundFx). A player touch ends the unattended chain itself (PH-01): it is deliberately NOT in
 *  ROP6_PLAY_PLAYER_VERBS, whose exhaustive ARGS table lives in tests/rop6-robust.test.js. */
function rop6LoopReleaseChoiceRow(rt, row) {
  rt.unattended = 0;
  const before = rt.session.vmChoiceState();
  const r = rt.session.releaseChoiceRow(row);
  let leg = null;
  if (r === null) {
    const after = rt.session.vmChoiceState();
    leg = after.confirmLocked ? 'confirm' : 'highlight'; // the vm refuses a locked select, so a lock NOW is this release's confirm leg
    if (leg === 'confirm') {
      const T = rt.ROP6_SELECT_MOTION_TICKS;
      // The release is input of the UI pass at the top of tick frame+1 (u1); the rows' ProcessTick #j runs
      // at the top of tick frame+j. Ans state 2 ends at #15 -> SetCloseMot (tick frame+15); _sgTalkBack is
      // ticked before the rows (cflUiContainer::ProcessTick @0x243450, child order) so its state-2 #1 is
      // frame+16 and its end (#9) frame+24 -> SelectAns(+0x31) @0x1b5978.
      rt.selectClose = { row, start: after.start, verbFrame: rt.frame, closeMotAt: rt.frame + T.ANS_OUT, fireAt: rt.frame + T.ANS_OUT + T.TALKBACK_OUT };
    }
  }
  const out = rt.publishAfterVerb(r === null ? `choice-${leg}:${row}` : r);
  return { ...out, leg, sfx: leg ? ROP6_VM_SELECT_SFX[leg] : null, highlighted: rt.session.vmChoiceState().highlighted, prevHighlighted: before.highlighted };
}
/** [P6-C03] the close in flight for painters/oracles: { row, verbFrame, closeMotAt, fireAt } | null. */
function rop6LoopChoiceClose(rt) {
  return rt.selectClose ? { row: rt.selectClose.row, verbFrame: rt.selectClose.verbFrame, closeMotAt: rt.selectClose.closeMotAt, fireAt: rt.selectClose.fireAt } : null;
}
/** [P6-C03] one UI pass of the close, at the top of tick() before timerPass (§1.1). A select that is no
 *  longer this close's (InitSelect ran — an expiry won — or a new op100 replaced the record) drops it;
 *  otherwise at fireAt the TalkBack motion-2 end fires: TalkBack_SpriteEnd @0x1b5954 -> SelectAns
 *  (ldrsb [+0x31]) @0x1b5970-78 = session.choiceTalkBackEnd(). Its select-answer event is chased after
 *  this tick's session.tick (the timer lane's shape). */
function rop6LoopSelectClosePass(rt) {
  if (!rt.selectClose) return;
  const c = rt.session.vmChoiceState();
  if (!c.open || c.start !== rt.selectClose.start || !c.confirmLocked || c.highlighted !== rt.selectClose.row) {
    rt.lastSelectClose = { ...rt.choiceClose(), end: c.open ? 'superseded' : 'closed', frame: rt.frame };
    rt.selectClose = null;
    return;
  }
  if (rt.frame < rt.selectClose.fireAt) return;
  const view = rt.choiceClose();
  rt.selectClose = null;
  const r = rt.session.choiceTalkBackEnd();
  rt.lastSelectClose = { ...view, end: r === null ? 'fired' : `refused:${r}`, frame: rt.frame };
}
function rop6LoopClosePopup(rt) { rt.session.closePopup(); return rt.publishAfterVerb('popup'); }
// [p6-AS step 6] H-CA2: the pair rides through (confirm = [0x1f1] bool,
// pressed = [0x1f0] s8 — the [0x220]/[0x224] close pair @0x18e7ce-7ec);
// argless = the legacy tap release.
function rop6LoopResolvePrintPopup(rt, confirm = null, pressed = null) { rt.session.resolvePrintPopup(confirm, pressed); return rt.publishAfterVerb('printpopup'); }
// [p6-AS step 6] H-CF1b/H-CF2: the talk-cell verbs the router's form-2/7/40
// cells call (loop targets — the session owns the bytes). changeAutoMode
// ALWAYS toggles (eor @0x15f5a0); openBacklog toggles auto AND opens the
// backlog UI (StartBacklog @0x15f624); setStaffWord stores the PressStaff
// speed (press 10 / release 5 @0x16352c); setStaff is the router's alias
// (screens.js mountRoP6OnlySkipSurface calls loop.setStaff).
// [p6-AU] SetSkip(1) cuts the voice first: ChStopSound(2,0) (O @0x15f38a-94, talkextras.js:259-267) — the release of the duck rides the stop
// [p6-AUA] THEATER IngameEvent::SetSkip @T 0x1b0294: v != 0 -> ChStopSound(2,0) @T 0x1b02a8 then PlayUISoundFx(
// "event_press_skip_btn") @T 0x1b02b2 (SET_03 id -1: silent, but its ChStopSound(1,2)/ChSetVol(1,vol,2) legs run on
// the REAL FX slot 2), then [this+5] = v @T 0x1b02b6.
function rop6LoopSetSkip(rt, v) { if (v) { try { rt.audio?.stopChannel?.(2, 0); rt.audio?.playUISound?.('event_press_skip_btn'); } catch { /* expected: headless audio host optional */ } rt.sceneFx.typingFont.setInputTypingSkip(true); } rt.session.setSkip(v); return rt.publishAfterVerb('skip'); }
function rop6LoopChangeAutoMode(rt, v) { const auto = rt.session.changeAutoMode(v); return { ...rt.publishAfterVerb('auto'), auto }; }
function rop6LoopOpenBacklog(rt) { rt.session.openBacklog(); return rt.publishAfterVerb('backlog-open'); }
function rop6LoopCloseBacklog(rt) { rt.unattended = 0; rt.session.closeBacklog?.(); return rt.publishAfterVerb('backlog-close'); }
function rop6LoopSetStaffWord(rt, v) { rt.sceneFx.staffSpeed = rt.rop6StaffSpeedOf(v); const word = rt.session.setStaffWord(v); return { ...rt.publishAfterVerb('staff'), word }; }
function rop6LoopSetStaff(rt, v) { return rt.setStaffWord(v); }
function rop6LoopResolveMono(rt) { rt.session.resolveMono(); return rt.publishAfterVerb('mono'); }
/**
 * [p6-W] SCREEN-LANE seam-park release (the costume screen's wire): the
 * engine releases an op246/247 (and 114/116/198/79/197) park through
 * GameScript::EndScript @0x1486bc — `strb.w 1,[r0,#0x36d]` @0x1486c4, the
 * same write NotifyResume @0x17794a / popup-OK make. A costume-screen answer
 * IS that resume, so the screen lane gets this explicit named verb: the park
 * its opcodes armed is released HERE, not silently. Only the net-family kinds
 * take it; a VERDICT kind (qte/talent/minigame) refuses BY NAME — this door
 * can never win a player verdict (trap #4).
 */
function rop6LoopReleaseSeamPark(rt, kind = 'costume') {
  if (!rt.ROP6_PLAY_NET_WAITS.includes(kind)) {
    return { released: false, refusal: `rop6-play-park-not-resumable:${String(kind)}` };
  }
  // [p6-AS step 8] the screen's resume runs the owed exchanges first
  // (usually none — the tick's busy branch already pumped them); an
  // owed popup refuses BY NAME until netPopupChoice answers it.
  const pumped = rt.pumpNetParks();
  if (!pumped.released) {
    return { released: false, kind, frame: rt.frame, popup: pumped.popup ?? null, refusal: `rop6-net-popup-owed:${pumped.popup ? `${pumped.popup.kind}:task${pumped.popup.task}` : 'parked'}` };
  }
  rt.session.resolveNet(); // @0x1486c4: [eng+0x36d] = 1 + drop armed net-family parks
  return { released: true, kind, frame: rt.frame };
}
function rop6LoopPublishAfterVerb(rt, v) {
  rt.publishPrint();
  return { verb: v, status: rt.status, block: rt.block, frame: rt.frame, waits: rt.session.waits() };
}
export function rop6RegisterVerbsRt(rt) {
  rt.publishPrint = (...args) => rop6LoopPublishPrint(rt, ...args);
  rt.advanceText = (...args) => rop6LoopAdvanceText(rt, ...args);
  rt.answerChoice = (...args) => rop6LoopAnswerChoice(rt, ...args);
  rt.releaseChoiceRow = (...args) => rop6LoopReleaseChoiceRow(rt, ...args);
  rt.choiceClose = (...args) => rop6LoopChoiceClose(rt, ...args);
  rt.selectClosePass = (...args) => rop6LoopSelectClosePass(rt, ...args);
  rt.closePopup = (...args) => rop6LoopClosePopup(rt, ...args);
  rt.resolvePrintPopup = (...args) => rop6LoopResolvePrintPopup(rt, ...args);
  rt.setSkip = (...args) => rop6LoopSetSkip(rt, ...args);
  rt.changeAutoMode = (...args) => rop6LoopChangeAutoMode(rt, ...args);
  rt.openBacklog = (...args) => rop6LoopOpenBacklog(rt, ...args);
  rt.closeBacklog = (...args) => rop6LoopCloseBacklog(rt, ...args);
  rt.setStaffWord = (...args) => rop6LoopSetStaffWord(rt, ...args);
  rt.setStaff = (...args) => rop6LoopSetStaff(rt, ...args);
  rt.resolveMono = (...args) => rop6LoopResolveMono(rt, ...args);
  rt.releaseSeamPark = (...args) => rop6LoopReleaseSeamPark(rt, ...args);
  rt.publishAfterVerb = (...args) => rop6LoopPublishAfterVerb(rt, ...args);
}
