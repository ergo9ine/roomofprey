/**
 * RoP5 (Gray City) investigation screens — the inquiry (form 31 / op150-154),
 * the subtitles quiz band (form 34 / op158-162) and the insight view
 * (form 22 / op163-164), as finger-answerable port screens.
 *
 * Everything numeric here is read from `libmyst.original.arm32` (THUMB;
 * symbols from `.dynsym`, even CODE addresses; the mangled names carry the
 * class). Records: `N-vm2.md` (op decode), `Z-surfaces2.md` (damage arm +
 * flash), `K-scene.md` §7 (form wiring indices), this job's record
 * `BC-inquiry.md` (wiring GOT decode, stage table, verdict legs).
 *
 * @module ui/rop5/inquiry
 */

import { rop5UiError } from './errors.js';
import { getRoP5Text, getRoP5InsightRightIdx } from '../core/tables.js';

export const ROP5_FORM_INQUIRY = 31; // cBaseFormInquiry::ID @0x2b60b8 = 31
export const ROP5_FORM_SUBS = 34; // cBaseFormSubs::ID @0x2b60ac = 34
export const ROP5_FORM_INSIGHT = 22; // cBaseFormInsight::ID @0x2b60dc = 22

function fail(kind, message) {
  throw rop5UiError(kind, message);
}

/* ---------------- native wiring (OnConstruct GOT decode) ----------------
 * Each row: {reg, ev, panel, code}. ev follows the engine convention used by
 * the router family (L-screens §3): 1 = keypress (a touch action; activation
 * is type 3, a release INSIDE the control @0x1a067e), 3 = draw, 6 = proc.
 * The base `cBaseForm*::OnConstruct` registers a 12-byte thunk per control
 * through `SetEventHandler` (vslot +0x90); the GOT array runs 2 slots BEHIND
 * the (reg, ev) scan window for all three forms (the stale head slots still
 * hold the previous base's handlers — InfoPopup / TitleMenuTemp / SelectThree,
 * each verified by symbol), and the handler NAME KIND (draw/keypress/process)
 * matches the row event for every one of the 21+18+44 rows. Driver classes
 * re-register the sprite controls as custom input (`movs r1,#4`, e.g.
 * GameEvSpInquiry::OnConstruct @0x17b802) — the same refused-layout family as
 * the collection tabs (`rop5-collection-tab-inputproc-unpinned`).
 */

/** Form 31 — cBaseFormInquiry::OnConstruct CODE @0x103cec (476 B); the six
 *  keypress regs resolve at GOT 0x2b41f8..0x2b4214 (thunk SYMs @0x103ca3..
 *  @0x103cdf). Driver GameEvSpInquiry _ZTI @0x2abc54 / _ZTV @0x2abe50. */
export const ROP5_INQUIRY_WIRING = Object.freeze([
  { reg: 0, ev: 3, panel: 'cusBefDraw', code: 0x103bf0 },
  { reg: 1, ev: 3, panel: 'cusCharDraw', code: 0x103bfc },
  { reg: 7, ev: 3, panel: 'pnlTimerNum', code: 0x103c08 },
  { reg: 9, ev: 3, panel: 'pnlLGauge_00', code: 0x103c14 },
  { reg: 12, ev: 3, panel: 'pnlRGauge_00', code: 0x103c20 },
  { reg: 14, ev: 3, panel: 'pnlLFace', code: 0x103c2c },
  { reg: 15, ev: 3, panel: 'pnlRFace', code: 0x103c38 },
  { reg: 16, ev: 3, panel: 'pnlLName', code: 0x103c44 },
  { reg: 17, ev: 3, panel: 'pnlRName', code: 0x103c50 },
  { reg: 18, ev: 3, panel: 'pnlLProperty', code: 0x103c5c },
  { reg: 19, ev: 3, panel: 'pnlRProperty', code: 0x103c68 },
  { reg: 36, ev: 3, panel: 'pnlTalkBox', code: 0x103c74 },
  { reg: 58, ev: 3, panel: 'pnlQuestButTxt', code: 0x103c80 },
  { reg: 76, ev: 3, panel: 'pnlIntuNum', code: 0x103c8c },
  { reg: 85, ev: 3, panel: 'pnlStart_Text', code: 0x103c98 },
  { reg: 87, ev: 1, panel: 'pnlAllTouch', code: 0x103ca4 },
  { reg: 88, ev: 1, panel: 'pnlLBut', code: 0x103cb0 },
  { reg: 89, ev: 1, panel: 'pnlRBut', code: 0x103cbc },
  { reg: 90, ev: 1, panel: 'pnlQuestBut', code: 0x103cc8 },
  { reg: 91, ev: 1, panel: 'pnlInfoBut', code: 0x103cd4 },
  { reg: 92, ev: 1, panel: 'pnlIntuBut', code: 0x103ce0 },
]);

/** Form 34 — cBaseFormSubs::OnConstruct CODE @0x10403c (412 B); keypress
 *  regs GOT 0x2b4230..0x2b426c. Driver GameEvSpSubs _ZTI @0x2abc60 /
 *  _ZTV @0x2abfd8. Five clue rows (0..4 = regs 7..11) + AllTouch(34)
 *  + InfoBut(35). */
export const ROP5_SUBS_WIRING = Object.freeze([
  { reg: 0, ev: 3, panel: 'cusBefDraw', code: 0x103f60 },
  { reg: 4, ev: 3, panel: 'pnlDownInfo', code: 0x103f6c },
  { reg: 5, ev: 3, panel: 'pnlFilm', code: 0x103f78 },
  { reg: 7, ev: 3, panel: 'pnlClue_00', code: 0x103f84 },
  { reg: 7, ev: 1, panel: 'pnlClue_00', code: 0x103f90 },
  { reg: 8, ev: 3, panel: 'pnlClue_01', code: 0x103f9c },
  { reg: 8, ev: 1, panel: 'pnlClue_01', code: 0x103fa8 },
  { reg: 9, ev: 3, panel: 'pnlClue_02', code: 0x103fb4 },
  { reg: 9, ev: 1, panel: 'pnlClue_02', code: 0x103fc0 },
  { reg: 10, ev: 3, panel: 'pnlClue_03', code: 0x103fcc },
  { reg: 10, ev: 1, panel: 'pnlClue_03', code: 0x103fd8 },
  { reg: 11, ev: 3, panel: 'pnlClue_04', code: 0x103fe4 },
  { reg: 11, ev: 1, panel: 'pnlClue_04', code: 0x103ff0 },
  { reg: 12, ev: 3, panel: 'pnlSubsGauge', code: 0x103ffc },
  { reg: 17, ev: 3, panel: 'cusDraw1', code: 0x104008 },
  { reg: 26, ev: 3, panel: 'pnlStart_Text', code: 0x104014 },
  { reg: 34, ev: 1, panel: 'pnlAllTouch', code: 0x104020 },
  { reg: 35, ev: 1, panel: 'pnlInfoBut', code: 0x10402c },
]);

/** Form 22 — cBaseFormInsight::OnConstruct CODE @0x1032cc (984 B); 44 rows,
 *  keypress regs 178..191 at GOT 0x2b4124..0x2b412c wrap (IntuButR/L).
 *  Driver GameEvSpInsight _ZTI @0x2abc48 / _ZTV @0x2abc70. */
export const ROP5_INSIGHT_WIRING = Object.freeze([
  { reg: 0, ev: 3, panel: 'cusDrawBef', code: 0x1030be },
  { reg: 0, ev: 6, panel: 'cusDrawBef__process', code: 0x1030ca },
  { reg: 28, ev: 3, panel: 'cusRUChain', code: 0x1030d6 },
  { reg: 29, ev: 3, panel: 'cusRDChain', code: 0x1030e2 },
  { reg: 41, ev: 3, panel: 'pnlLAns', code: 0x1030ee },
  { reg: 52, ev: 3, panel: 'pnlRAns', code: 0x1030fa },
  { reg: 53, ev: 3, panel: 'cusRAngel', code: 0x103106 },
  { reg: 78, ev: 3, panel: 'pnlCharPosition', code: 0x103112 },
  { reg: 86, ev: 3, panel: 'pnlLCurIdx', code: 0x10311e },
  { reg: 87, ev: 3, panel: 'pnlLTotalIdx', code: 0x10312a },
  { reg: 88, ev: 3, panel: 'pnlRCurIdx', code: 0x103136 },
  { reg: 89, ev: 3, panel: 'pnlRTotalIdx', code: 0x103142 },
  { reg: 93, ev: 3, panel: 'pnlIntuNum', code: 0x10314e },
  { reg: 122, ev: 3, panel: 'cusDraw0', code: 0x10315a },
  { reg: 123, ev: 3, panel: 'pnlCandle00', code: 0x103166 },
  { reg: 124, ev: 3, panel: 'pnlCandle01', code: 0x103172 },
  { reg: 125, ev: 3, panel: 'pnlCandle02', code: 0x10317e },
  { reg: 126, ev: 3, panel: 'pnlCandle03', code: 0x10318a },
  { reg: 127, ev: 3, panel: 'pnlCandle04', code: 0x103196 },
  { reg: 128, ev: 3, panel: 'pnlCandle05', code: 0x1031a2 },
  { reg: 129, ev: 3, panel: 'pnlCandle06', code: 0x1031ae },
  { reg: 130, ev: 3, panel: 'pnlCandle07', code: 0x1031ba },
  { reg: 131, ev: 3, panel: 'pnlCandle08', code: 0x1031c6 },
  { reg: 132, ev: 3, panel: 'pnlCandle09', code: 0x1031d2 },
  { reg: 140, ev: 3, panel: 'pnlYesButTxt', code: 0x1031de },
  { reg: 145, ev: 3, panel: 'pnlNoButTxt', code: 0x1031ea },
  { reg: 150, ev: 3, panel: 'pnlInsightTxt', code: 0x1031f6 },
  { reg: 154, ev: 3, panel: 'pnlTalkBox', code: 0x103202 },
  { reg: 155, ev: 3, panel: 'cusDraw1', code: 0x10320e },
  { reg: 164, ev: 3, panel: 'pnlStart_Txt', code: 0x10321a },
  { reg: 178, ev: 1, panel: 'pnlAllTouch', code: 0x103226 },
  { reg: 179, ev: 1, panel: 'pnlLeftTouch', code: 0x103232 },
  { reg: 180, ev: 1, panel: 'pnlRightTouch', code: 0x10323e },
  { reg: 181, ev: 1, panel: 'pnlPlusBut', code: 0x10324a },
  { reg: 182, ev: 1, panel: 'pnlLUpBut', code: 0x103256 },
  { reg: 183, ev: 1, panel: 'pnlLDownBut', code: 0x103262 },
  { reg: 184, ev: 1, panel: 'pnlRUpBut', code: 0x10326e },
  { reg: 185, ev: 1, panel: 'pnlRDownBut', code: 0x10327a },
  { reg: 186, ev: 1, panel: 'pnlYesBut', code: 0x103286 },
  { reg: 187, ev: 1, panel: 'pnlNoBut', code: 0x103292 },
  { reg: 188, ev: 1, panel: 'pnlInsightBut', code: 0x10329e },
  { reg: 189, ev: 1, panel: 'pnlInfoBut', code: 0x1032aa },
  { reg: 190, ev: 1, panel: 'pnlIntuButR', code: 0x1032b6 },
  { reg: 191, ev: 1, panel: 'pnlIntuButL', code: 0x1032c2 },
]);

export function rop5InvestigationWiringFor(formId) {
  if (formId === ROP5_FORM_INQUIRY) return ROP5_INQUIRY_WIRING;
  if (formId === ROP5_FORM_SUBS) return ROP5_SUBS_WIRING;
  if (formId === ROP5_FORM_INSIGHT) return ROP5_INSIGHT_WIRING;
  return null;
}

/* ---------------- 1. the inquiry (op150 -> op152 -> [153] -> op154) ------ */

export const ROP5_INQUIRY_NATIVE = Object.freeze({
  idWord: 0x2b60b8, // cBaseFormInquiry::ID = 31
  formIndex: 31, // ShowForm/ManageShowForm callers pass #0x1f: @0x1490ba, @0x1493f0
  driver: 'GameEvSpInquiry',
  driverZti: 0x2abc54,
  opener: 0x14908c, // cGameInGameEvent::StartInquiry(const char*, s16 x4) — op150 case @0x112157
  setAns: 0x1493e8, // SetInquiryAns(s16 x7) — op152 case @0x1121e9
  damage: 0x14944c, // SetInquiryDamage(s16,s16) — op153 case @0x112265 (round 6)
  close: 0x149494, // CloseInquiry — op154 case @0x11229b (tail b.w)
  gaugeOp: 0x140c3c, // op151 SetInquiryGauge -> SetGaugeMot(0,1,v) @0x140c58
  gaugeMot: 0x17f014, // SetGaugeMot(side, op, v); op==1 = the cell-preview arm
  gaugePreviewMot: 0x13, // SetEachGaugeMot motion 19 @0x17f04e (cells <= 19 @0x17eb70)
  // poll bytes (procEvent @0x10d35a cases @0x11036e/76/7e/86):
  pollOpen: { at: 0x11036e, proc: 0x140c64, byte: 0x15f }, // ^1; armed @0x1490fc
  pollAns: { at: 0x110376, proc: 0x140c76, byte: 0x161 }, // ^1; armed @0x14943e
  pollDamage: { at: 0x11037e, proc: 0x140d00, byte: 0x162 }, // armed @0x149478
  pollClose: { at: 0x110386, byte: 0x163 }, // ^1 inline; armed @0x1494bc
  // form fields (all offsets into the GameEvSpInquiry object):
  fields: Object.freeze({
    question: 0x2c, // SetInquiry @0x17eb5c (also mirrored at [ev+0x2c] @0x140ca8)
    ansBase: 0x254, // 7 s16 (SetAnsIdx @0x17f548; -1 = empty @0x17f60e)
    cursor: 0x262, // answer cursor (MoveAns @0x17f42e)
    count: 0x264, // non-(-1) answer count @0x17f614
    state: 0x27c, // current stage byte @0x17ee3a
    netLatch: 0x26d, // non-zero blocks ALL handlers (@0x17eab4/@0x17ea40/@0x17f432)
    gaugeL: 0x27e, // u16, init 10 (@0x17b7f8-ff), clamp 0..10 (@0x17f102-18)
    gaugeR: 0x280,
    flashCount: 0x165, // [ev] flash countdown, init 50 @0x149116, -10/frame @0x140d74-86
    shake: 0x164, // [ev] shake countdown 8 (negative damage @0x149480), -1/frame @0x140d0c
  }),
  // SetInquiryState @0x17ec8c, tbb @0x17ecf2 bytes 03 3b 70 88 8f (states 0..4):
  // state 4 = the CommonPopup type-2 confirm (ShowCommonPopup(2) @0x17ee1e).
  stages: Object.freeze(['start', 'answer', 'verdict', 'closing', 'confirm']),
  popupType: 2, // ShowCommonPopup(2) @0x17ee1e
  popupOpenSound: 0, // SetCommonType(2) tail @0x12ed5e (UI row 0)
  timerLane: 1,
  timerRun: 0x17bfce, // _cusCharDraw__OnDraw state-1 un-pause
  timerDraw: 0x17ee4c, // _pnlTimerNum__OnDraw ETimerDraw(1)
  gaugeCheck: 0x17eefa,
  closeEnd: 0x17f7f4, // [0x98] end -> InitInquiry + RunEventScript
  gaugeCellIdle: 0x12,
  gaugeCellEmpty: -1,
  // [p5-S06 mfix] A-03: the per-cell motion and its length (shipped data).
  // CheckAndSetGaugeMot @0x17eec0-d8 picks s16 [[xls+0x94]+off] by mode/side:
  // mode 0 (heal) +0xe2/+0xde, mode 2 (damage) +0xea/+0xe6 = SET_40 row 0
  // 28/27 and 26/25; SetEachGaugeMot @0x17eba0-a4 builds the cell on sprite
  // set s16[+0xdc] = 201, motion = data index (SetActionIndex @0x1928d8).
  gaugeSpriteSet: 201,
  gaugeMotion: Object.freeze({ heal: Object.freeze([0x1c, 0x1b]), damage: Object.freeze([0x1a, 0x19]) }), // [side0, side1]
  // Set 201 cut counts, every duration 0: DrawGauge draws each cell with
  // DrawSprite(..,1) @0x18156c -> Draw @0x192aac -> one NextCut @0x192976 per
  // frame, and IsEnd @0x192a46 trips on the cut wrap (@0x1929f2-fa).
  gaugeMotionLen: Object.freeze({ 0x19: 12, 0x1a: 13, 0x1b: 8, 0x1c: 8 }),
  // DrawGauge end map @0x17ef94-c0: a damage cell (0x19/0x1a) ends on 0x12,
  // a heal cell (0x1b/0x1c) is removed (-1).
  gaugeCellEnd: Object.freeze({ 0x19: 0x12, 0x1a: 0x12, 0x1b: -1, 0x1c: -1 }),
  titleRelease: 0x17f6e0, // [0x1d4] end -> SetInquiryState(2) @0x17edfc
  questEnd: 0x17f78a, // [0x164] end -> SetInquiryState(4) @0x17ee10
  popYesNo: 0x17f1ae, // SelectPopYesNo
  closeFire: 0x1494c2, // op154 -> SetInquiryState(3)
  failLane: 0x149108, // [ev+0x15a]=c
  failLane2: 0x149110, // [ev+0x15c]=d
  stageCases: Object.freeze([0x17ecf8, 0x17ed68, 0x17edd2, 0x17ee02, 0x17ee10]),
  // release legs:
  exitTitle: 0x140c6e, // clears 0x15f; called from the STATE-1 arm @0x17edfc
  exitAns: 0x140c80, // ExitInquiryAns(int) clears 0x161 + runs script @0x150ea4
  select: 0x17f090, // SelectCurAns -> SetInquiryState(2,0) + exitAns(result)
  questButSound: 0x4a, // QuestBut release @0x17ea76-80 -> PlayUISoundFx @0x10f758
  exitAnsFire: 0x140c94, // ExitInquiryAns: [ev+0x161]=0 @0x140c8a, then RunEventScript(result,0,0,0) @0x140c94 (b3=0 -> +[0x20])
  selectSite: 0x17f7be, // the ONLY SelectCurAns caller: OnSpriteEnd [0xf0] end, after the state-4 YES popup (P5-C28)
  // [p5-CC] THE ANSWER RESULT TABLE IS SETTLED — it is SET_26, the offline
  // XLS sheet sitting in the [X+0x54] slot (the port's own tables.js field
  // map pins `26: { set: 26, field: 0x54 }`; neighbours +0x4c = SET_24 and
  // +0x50 = SET_25 are read the same way by GetSpSubsAns @0x18d82a /
  // GetSpSubsClueStr @0x18d7b1). Records are 12 bytes — the earlier
  // "stride 20" note was misread arithmetic: @0x17f0ba-c0 computes
  // `id*16 - id*4 = id*12` and takes s16[rec+0] as the RESULT handed to
  // ExitInquiryAns @0x140c80 (which runs the script leg @0x150ea4); @0x17f61a
  // -628 does the same 12*x walk and reads u32[rec+8] as the GATE
  // (gate==1 marks the selection index @0x26c). u32[rec+4] is the ANSWER
  // STRING pool offset — the display text the form lists. Shipped data:
  // SET_26 = 64 rows x 12 (row 0 = result 354 / str 220814 / gate 0).
  // The refusal `rop5-inquiry-answer-table-unpinned` is RESOLVED by these
  // bytes — see `roP5InquiryAnsRecord`.
  ansRecord: Object.freeze({ set: 26, stride: 12, result: 0, str: 4, gate: 8 }),
  resultRead: '@0x17f0a8-c0 (SelectCurAns); gate read @0x17f620-28 (SetAnsIdx)',
  verdictFlash: 0xff481727, // FillFullAlphaRect(gfx,0x27,0x17,0x48,alpha) @0x140d8a-9e (round 6)
  timerMs: 1000, // op150 a@14 * 1000 @0x1490d4 -> SetTimer @0x140184
  intuitionUse: 0x17f288, // UseIntuition -> net @0x17f39c (server-fed)
});

export function createRoP5Inquiry(model = {}) {
  const answers = Array.isArray(model.answers) ? model.answers : [];
  const gauges = Array.isArray(model.gauges) ? [...model.gauges] : [10, 10];
  const fail = model.failScripts ?? {};
  return Object.freeze({
    stage: 'start',
    question: typeof model.question === 'string' ? model.question : null,
    timeMs: Number.isFinite(model.timeMs) ? model.timeMs : 0, // @0x1490d4 (a14 * 1000)
    gauges: Object.freeze([gauges[0] ?? 10, gauges[1] ?? 10]), // @0x17b7f8-ff
    gaugeUnit: 0, // [form+0x202] SetInquiryGaugeUnit @0x17eb62 (not op151's callee)
    // [p5-S04] P5-C22: the 20 gauge cells (0-9 left, 10-19 right). SetGaugeMot
    // op==1 @0x17f048 marks cells with sprite motion 0x13; null = untouched.
    gaugeCellMot: Object.freeze(new Array(20).fill(null)),
    answers: Object.freeze([...answers]),
    count: 0,
    cursor: 0, // @0x17f5d8
    selected: -1,
    // [p5-S05] P5-C02: the SET_26 s16 result per answer slot (SelectCurAns
    // @0x17f0b6-c0 reads s16 SET_26[id*12]); null = unresolved slot.
    answerResults: Object.freeze(new Array(7).fill(null)),
    latch: false, // [form+0x26d]
    infoPaused: false, // [form+0x1f8] info/timer-pause leg @0x17e9dc
    flash: 0, // countdown from 50 while [ev+0x15e] (SetInquiryDamage@0x149478 arms 0x162)
    shake: 0,
    closeRequested: false,
    done: false,
    // [p5-S06] P5-C28 motion/state lanes:
    mot: null, // the active sprite motion id ('title-out'|'quest-in'|'quest-out'|'ans-out'|'close')
    motFresh: false, // an event-started motion spans one frame
    mainLoop: false, // [0x94] end -> (0,[0x90]) loop (the timer panel is visible)
    gaugeMot: null, // SetGaugeMot/CheckAndSetGaugeMot state
    // StartInquiry [ev+0x15a]=c / [ev+0x15c]=d @0x149108/@0x149110.
    failScripts: Object.freeze({
      c: Number.isInteger(fail.c) ? fail.c : -1,
      d: Number.isInteger(fail.d) ? fail.d : -1,
    }),
    closeScript: -1, // [form+0x266] OnConstruct -1 @0x17b9dc
    timerHold: false, // [0x26e] (Info/collection hold)
  });
}

/** op152 leg: SetInquiryAns stores the 7 s16 and enters state 1 (answer mode)
 *  @0x14942e/@0x149436; the -1 tail = empty slots (@0x17f60e). Returns a new
 *  view (the count is the non-(-1) prefix, @0x17f614). `results7` optionally
 *  carries the SET_26 s16 result per slot (P5-C02; SelectCurAns @0x17f0b6-c0).
 *  [p5-S05] SetInquiryAns @0x149434-38 enters state 1 UNCONDITIONALLY (even for
 *  a re-ask that arrives while the view sits in 'verdict'). */
export function roP5InquirySetAnswers(view, answers7, results7 = null) {
  if (!view || typeof view !== 'object') fail('inquiry-shape', 'view required');
  const list = Array.isArray(answers7) ? answers7.slice(0, 7) : [];
  while (list.length < 7) list.push(-1);
  let count = 0;
  for (const a of list) if (a !== -1) count += 1; // -1 tail = empty @0x17f60e
  const results = list.map((id, i) => (
    id !== -1 && Number.isInteger(results7?.[i]) ? results7[i] : null
  ));
  return Object.freeze({
    ...view,
    answers: Object.freeze(list),
    answerResults: Object.freeze(results),
    count,
    cursor: 0, // @0x17f5d0/@0x17f5d8
    selected: -1,
    stage: 'answer', // SetInquiryState(1,0) @0x149434-38 (unconditional)
    // [p5-S06] P5-C28: state-1 entry ChangeMotSpr(7,[0x160]) @0x17eda8-b0,
    // started by the op152 event (fresh = one full frame).
    mot: 'quest-in',
    motFresh: true,
  });
}

/** [p5-S06] P5-C28 CheckAndSetGaugeMot @0x17ee7c: step to the next cell while
 *  u8 cell <= 9 and left > 0, else the gauge check @0x17eefa (L empty -> [ev+
 *  0x15c]=d, R empty -> [ev+0x15a]=c, else release [ev+0x162]=0).
 *  [p5-S06 mfix] A-03: the started cell carries its motion (0x19..0x1c by
 *  mode/side @0x17eec0-d8) and `remain` = the NextCuts until its wrap. */
function checkAndSetGaugeMot(mot, gauges, fail) {
  if (mot.cell <= 9 && mot.left > 0) {
    const anim = mot.side * 10 + mot.cell;
    const N = ROP5_INQUIRY_NATIVE;
    const motion = (mot.mode === 0 ? N.gaugeMotion.heal : N.gaugeMotion.damage)[mot.side];
    return {
      outcome: 'anim',
      mot: Object.freeze({
        ...mot,
        anim,
        motion,
        remain: N.gaugeMotionLen[motion],
        left: mot.left - 1,
        cell: (mot.cell + (mot.mode === 0 ? 1 : -1)) & 0xff,
      }),
    };
  }
  if (gauges[0] === 0) return { outcome: 'close', closeScript: fail.d }; // L empty -> [ev+0x15c] @0x17ef04-08
  if (gauges[1] === 0) return { outcome: 'close', closeScript: fail.c }; // R empty -> [ev+0x15a] @0x17ef0e-16
  return { outcome: 'release' }; // [ev+0x162]=0 @0x17ef2a-2c
}

/** op153 leg: TakeDamage(side, delta) @0x17f0d4 — side 0/1 only (@0x17f0d6-
 *  d8), SetGaugeMot FIRST (@0x17f0f2) then gauge += delta, clamped 0..10
 *  (@0x17f0f6-118); a negative delta also arms the 8-frame UI shake
 *  (@0x14947e-88). Returns {view, armed, stuck} — `stuck` marks the native hang
 *  where TakeDamage never reaches CheckAndSetGaugeMot's release (a heal at full
 *  gauge / a zero delta re-arms [0x162] @0x149474; unshipped). */
export function roP5InquiryDamage(view, side, delta) {
  if (side !== 0 && side !== 1) return { view, armed: false, stuck: true }; // bhi @0x17f0d8 (SetInquiryDamage still arms [0x162] @0x149474)
  const d = (delta << 16) >> 16; // sxth
  const g = view.gauges[side];
  const mode = d <= 0 ? 2 : 0; // @0x17f0e6
  const start = mode === 0 ? (g & 0xff) : (Math.max(0, g - 1) & 0xff); // @0x17f02a-6c
  const r = checkAndSetGaugeMot(
    { side, mode, left: Math.abs(d), cell: start, anim: null, motion: null, remain: 0 },
    view.gauges, // PRE-damage (the sync tail @0x17f07e)
    view.failScripts,
  );
  const gauge = Math.min(10, Math.max(0, g + d)); // @0x17f0f6-118
  const gauges = [...view.gauges];
  gauges[side] = gauge;
  const shake = d < 0 ? 8 : view.shake; // [ev+0x164]=8 @0x149480
  const next = {
    ...view,
    gauges: Object.freeze(gauges),
    shake,
    flash: view.flash || 50, // DrawInquiryBackAlpha countdown @0x140d74-86
  };
  let stuck = false;
  if (r.outcome === 'anim') {
    // [p5-S06 mfix] A-03: the first cell motion is set by the op153 event
    // (SetEachGaugeMot @0x17eb68 + ToFirstCut @0x192a3a); this frame's draw
    // (the env Run precedes the Draw pass, cGameManager::Run @0x10b4a0) gives
    // it its first NextCut — no extra frame.
    next.gaugeMot = r.mot;
    const cells = [...view.gaugeCellMot];
    cells[r.mot.anim] = r.mot.motion;
    next.gaugeCellMot = Object.freeze(cells);
  } else if (r.outcome === 'close') {
    next.stage = 'closing'; next.mot = 'close'; next.motFresh = false;
    next.closeScript = r.closeScript; next.gaugeMot = null; // unshipped
  } else {
    next.gaugeMot = null; stuck = true; // [0x162] re-armed @0x149474 -> a native hang (unshipped)
  }
  const armed = true; // [ev+0x162]=1 @0x149478 regardless of sign
  return { view: Object.freeze(next), armed, stuck };
}

/** [p5-S04] P5-C22 op151 SetInquiryGauge @0x1121bc -> SetGaugeMot(0,1,v)
 *  @0x17f014, the op==1 CELL-PREVIEW arm (@0x17f02a-5c/@0x17f082-8e): the
 *  stored gauge [+0x27e] is NOT written (only TakeDamage @0x17f0d4 stores it).
 *  Cells [max(0, s16(g-u16(v))), +min(s16(v),s16(g))) of the LEFT gauge get
 *  sprite motion 0x13 (@0x17f04e, cells <= 0x13 only @0x17eb70). Returns a new
 *  view with `gaugeCellMot` updated; `gauges` is untouched. */
export function roP5InquiryGaugePreview(view, v) {
  const g = view.gauges[0] & 0xffff;
  const vv = v | 0;
  let start = ((g - (vv & 0xffff)) << 16) >> 16; // uxth/sxth @0x17f032-3a
  if (start < 0) start = 0; // bic r7,r7,r7,asr#31 @0x17f03c
  const gs = (g << 16) >> 16; // sxth.w r8,r8 @0x17f082
  const n = vv < gs ? vv : gs; // it lt; mov r8,r3 @0x17f088-8c
  const cells = [...view.gaugeCellMot];
  for (let i = 0; i < n; i += 1) {
    const c = (((start + i) << 24) >> 24) & 0xff; // sxtb r2,r2 @0x17f050
    if (c <= ROP5_INQUIRY_NATIVE.gaugePreviewMot) cells[c] = ROP5_INQUIRY_NATIVE.gaugePreviewMot;
  }
  return Object.freeze({ ...view, gaugeCellMot: Object.freeze(cells) });
}

/** op154 leg: CloseInquiry arms [ev+0x163] and enters state 3 @0x1494bc/@0x1494c2. */
export function roP5InquiryClose(view) {
  return Object.freeze({
    ...view, closeRequested: true, stage: 'closing', mot: 'close', motFresh: true, gaugeMot: null,
  });
}

/** [p5-S06] P5-C28 _cusCharDraw__OnDraw @0x17bfce-ec: state 1, the [0xdc] help
 *  motion not playing, [0x26e]==0, net latch clear. (The "no GameMenu form 4"
 *  leg @0x17bfbc is the host's check.) */
export function roP5InquiryTimerRuns(view) {
  return view.stage === 'answer' && !view.infoPaused && !view.timerHold && !view.latch;
}

/** [p5-S06] P5-C28 pnlTimerNum @0x17ee4c draws (and can expire) only while
 *  group 0 loops [0x90] (@0x17e6c8-fc). */
export function roP5InquiryTimerShown(view) {
  return view.mainLoop === true && view.stage !== 'closing' && view.stage !== 'done';
}

/** [p5-S06] P5-C28 SelectPopYesNo @0x17f1ae (reached only from
 *  CommonPopup::SelectYesNo type 2 @0x12e46c-72): SetInquiryState(1,1) first
 *  (QuestBut intro restarts). NO -> ChangeMotSpr(7,[0x160]) @0x17f278; YES ->
 *  QuestBut/L/R/Intu out + ChangeMotSpr(4,[0xf0]) whose end runs SelectCurAns
 *  (@0x17f7a0-be). */
export function roP5InquirySelectPopYesNo(view, yes) {
  if (view.stage !== 'confirm') return { view, fx: [{ type: 'note', kind: 'inq-popup-stale' }] };
  return {
    view: Object.freeze({
      ...view, stage: 'answer', mot: yes ? 'ans-out' : 'quest-in', motFresh: false, fx: Object.freeze([]),
    }),
    fx: [{ type: 'note', kind: 'inq-popup-answer', yes }],
  };
}

/** One frame of the inquiry state chain (P5-C28). One call = one frame; the
 *  timer and gauge checks run before the sprite legs (a closing entered this
 *  tick drops a pending `mot` and ends next tick). Effects ride `view.fx`. */
export function roP5InquiryTick(view, env = {}) {
  const flash = view.flash > 0 ? Math.max(0, view.flash - 10) : 0; // -10/frame @0x140d74-86
  const shake = view.shake > 0 ? view.shake - 1 : 0; // -1/frame @0x140d0c
  const fx = [];
  let {
    stage, mot, motFresh, mainLoop, gaugeMot, closeScript, infoPaused, timerHold, done,
  } = view;
  const cells = [...view.gaugeCellMot];
  const enterClosing = (id) => {
    stage = 'closing'; mot = 'close'; motFresh = false; closeScript = id; gaugeMot = null;
  };
  if (stage === 'closing') { // [0x98] end @0x17f7f4-3c
    if (motFresh) motFresh = false;
    else {
      stage = 'done'; done = true; mot = null; fx.push({ type: 'inquiry-closed', fire: closeScript });
    }
  } else if (stage !== 'done') {
    const shownAtStart = roP5InquiryTimerShown(view);
    if (!mainLoop) mainLoop = true; // [0x94] end -> (0,[0x90])
    // pnlTimerNum @0x17ee5a-70: [0x266]=[ev+0x15c]=d, state 3.
    if (env.timerExpired === true && shownAtStart) {
      enterClosing(view.failScripts.d);
      fx.push({ type: 'note', kind: 'inq-timeout', fire: closeScript });
    } else {
      // gauges shown in states 1/2 only; DrawGauge/CheckAndSetGaugeMot @0x17ef3c/@0x17ee7c
      if (gaugeMot && (stage === 'answer' || stage === 'answer-wait' || stage === 'verdict')) {
        // [p5-S06 mfix] A-03: one NextCut per drawn frame; the cell ends on its
        // wrap (12/13 frames per damage cell, 8 per heal cell), then the
        // DrawGauge end map and the tail CheckAndSetGaugeMot (@0x17efe0-ee).
        if (gaugeMot.remain > 1) gaugeMot = Object.freeze({ ...gaugeMot, remain: gaugeMot.remain - 1 });
        else {
          cells[gaugeMot.anim] = ROP5_INQUIRY_NATIVE.gaugeCellEnd[gaugeMot.motion]; // DrawGauge end map @0x17ef94-c0
          const r = checkAndSetGaugeMot({ ...gaugeMot, anim: null }, view.gauges, view.failScripts);
          if (r.outcome === 'anim') { gaugeMot = r.mot; cells[r.mot.anim] = r.mot.motion; } // SetEachGaugeMot @0x17eee4
          else if (r.outcome === 'release') { gaugeMot = null; fx.push({ type: 'vm-verb', verb: 'resolveInquiryDamage' }); } else { enterClosing(r.closeScript); fx.push({ type: 'note', kind: 'inq-gauge-empty', fire: closeScript }); }
        }
      }
      if (stage !== 'closing') {
        if (infoPaused) { // [0xdc] end @0x17f85e-98 -> mount Collection @0x12a024 (keeps timerHold until Collection closes)
          infoPaused = false;
          fx.push({
            type: 'screen',
            screen: 'collection',
            owner: 'inquiry',
            via: 'cGameInCollectionMenu::CreateForm @0x12a024 (@0x17f890); CollMenuCB @0x17b0cc',
          });
        }
        if (motFresh) motFresh = false;
        else if (stage === 'start' && mot === 'title-out') { stage = 'answer-wait'; mot = null; fx.push({ type: 'vm-verb', verb: 'resolveInquiryOpen' }); } // [0x1d4] end -> state 2
        else if (stage === 'answer' && mot === 'quest-in') mot = null; // [0x160] end -> QuestBut idle
        else if (stage === 'answer' && mot === 'quest-out') { // [0x164] end -> state 4 @0x17f78a
          stage = 'confirm'; mot = null;
          fx.push({ type: 'popup', popupType: ROP5_INQUIRY_NATIVE.popupType, text: null }); // ShowCommonPopup(2) @0x17ee26
          fx.push({ type: 'sound', id: ROP5_INQUIRY_NATIVE.popupOpenSound }); // SetCommonType(2) tail @0x12ed5e
        } else if (stage === 'answer' && mot === 'ans-out') { // [0xf0] end -> SelectCurAns @0x17f7be
          const sel = roP5InquirySelectCurAns({ ...view, stage, mot: null });
          stage = sel.view.stage; mot = null; fx.push(...sel.fx);
          return Object.freeze({
            ...sel.view, flash, shake, mot, motFresh, mainLoop, gaugeMot, gaugeCellMot: Object.freeze(cells), closeScript, infoPaused, timerHold, fx: Object.freeze(fx),
          });
        }
      }
    }
  }
  return Object.freeze({
    ...view, flash, shake, stage, mot, motFresh, mainLoop, gaugeMot, gaugeCellMot: Object.freeze(cells), closeScript, infoPaused, timerHold, done, fx: Object.freeze(fx),
  });
}

/** Resume Inquiry timer when the Collection overlay closes (`CollMenuCB @0x17b0cc` -> `ETimerPause(1, 0)`). */
export function rop5InquiryCollectionClosed(view) {
  if (!view) return { view, fx: Object.freeze([]) };
  const wasHeld = view.timerHold === true || view.infoPaused === true;
  const next = Object.freeze({ ...view, infoPaused: false, timerHold: false, fx: Object.freeze([]) });
  if (!wasHeld) return { view: next, fx: Object.freeze([]) };
  return {
    view: next,
    fx: Object.freeze([
      { type: 'vm-verb', verb: 'inquiryTimerPause', args: [false] },
      { type: 'note', kind: 'inq-info-collection-closed', via: 'CollMenuCB @0x17b0cc -> ETimerPause(1,0)' },
    ]),
  };
}

/**
 * SelectCurAns @0x17f090 -> ExitInquiryAns @0x140c80 (see ROP5_INQUIRY_NATIVE).
 * The vm-verb carries the SET_26 result so the host runs
 * session.resolveInquiryAns(result). Unresolved slot: release + named refusal,
 * never a guessed block.
 */
export function roP5InquirySelectCurAns(view) {
  const answerId = view.count > 0 ? view.answers[view.cursor] : null;
  const result = answerId !== null && answerId !== -1
    ? (view.answerResults?.[view.cursor] ?? null) : null;
  const fx = [{ type: 'note', kind: 'inq-select', answerId, result }];
  if (Number.isInteger(result)) {
    fx.push({ type: 'vm-verb', verb: 'resolveInquiryAns', args: [result] });
  } else {
    fx.push({ type: 'vm-verb', verb: 'resolveInquiryAns' });
    fx.push({ type: 'refusal', reason: `rop5-inquiry-ans-result-unresolved:${String(answerId)} (SET_26 s16[id*12] @0x17f0b6-c0)` });
  }
  return { view: Object.freeze({ ...view, stage: 'verdict', selected: view.cursor }), fx };
}

/** Host leg: the inquiry answer record. The table is SET_26 (see
 *  ROP5_INQUIRY_NATIVE.ansRecord — the [X+0x54] slot, 12-byte records):
 *  s16@+0 = result fed to ExitInquiryAns @0x140c80 (@0x17f0a8-c0), u32@+4 =
 *  the answer display string pool offset, u32@+8 = gate read by SetAnsIdx
 *  (@0x17f620-28). Returns {ansId, result, text, gate} or a NAMED refusal —
 *  never a throw. */
export function roP5InquiryAnsRecord(tables, ansId) {
  if (!tables || !tables.sheets) {
    return Object.freeze({ ansId, refusal: 'rop5-inquiry-ans-table-shape (parsed tables required)' });
  }
  const sheet = tables.sheets.SET_26;
  if (!sheet || sheet.stride !== 12) {
    return Object.freeze({ ansId, refusal: 'rop5-inquiry-ans-set26-shape (expect stride 12 @0x17f0ba-c0)' });
  }
  if (!Number.isInteger(ansId) || ansId < 0 || ansId >= sheet.count) {
    return Object.freeze({ ansId, refusal: `rop5-inquiry-ans-id-oob:${String(ansId)} (SET_26 count ${sheet.count})` });
  }
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset + ansId * 12, 12);
  const rec = {
    ansId,
    result: dv.getInt16(0, true), // @0x17f0c0 ldrsh [rec+0]
    gate: dv.getUint32(8, true), // @0x17f624 ldr [rec+8]; ==1 marks [form+0x26c]
    text: null,
  };
  try {
    rec.text = getRoP5Text(tables, 'pool', dv.getUint32(4, true));
  } catch (err) {
    rec.refusal = `rop5-inquiry-ans-text:${String(err?.message ?? err).slice(0, 80)}`;
  }
  return Object.freeze(rec);
}

/** Host confirmed the teardown sprite finished (OnSpriteEnd @0x17f670): the view is
 *  done and the op154 park may resolve. */
export function roP5InquiryEndClosed(view) {
  return Object.freeze({ ...view, stage: 'done', done: true });
}

/* Finger layout. The native rest layout of the six buttons is custom-input
 * territory (driver OnConstruct re-registers via `movs r1,#4` @0x17b802..,
 * same refused family as the collection tabs @0x125e35) — so the port page
 * places the controls itself and every row rests inside the live surface.
 * `opts.rects` (a {reg: rect} map from the parsed form blob) overrides. */
const INQ_ROWS_BY_STAGE = {
  start: ['pnlAllTouch'],
  answer: ['pnlLBut', 'pnlQuestBut', 'pnlRBut', 'pnlInfoBut', 'pnlIntuBut', 'pnlAllTouch'],
  verdict: ['pnlAllTouch'],
  'answer-wait': [],
  confirm: [],
  closing: [],
  done: [],
};

/** [p5-S06] P5-C28 the live answer rows: QuestBut only while its intro is idle
 *  (@0x17eda8), L/R/Intu hidden while the ans-out motions play (@0x17f1d6-ea),
 *  InfoBut dropped while the [0x1f8] hold is up. */
function inquiryAnswerRows(view) {
  return INQ_ROWS_BY_STAGE.answer.filter((panel) => {
    if (panel === 'pnlQuestBut') return view.mot === null;
    if (panel === 'pnlLBut' || panel === 'pnlRBut' || panel === 'pnlIntuBut') return view.mot !== 'ans-out';
    if (panel === 'pnlInfoBut') return !view.infoPaused;
    return true;
  });
}

const INQ_PANEL_REG = Object.freeze({
  pnlAllTouch: 87,
  pnlLBut: 88,
  pnlRBut: 89,
  pnlQuestBut: 90,
  pnlInfoBut: 91,
  pnlIntuBut: 92,
  pnlTalkBox: 36,
  pnlQuestButTxt: 58,
});

export function roP5InquiryRows(view, surfW, surfH, opts = {}) {
  if (!Number.isFinite(surfW) || !Number.isFinite(surfH)) fail('surface', 'surfW/surfH required');
  const stage = view.stage;
  const names = stage === 'answer' ? inquiryAnswerRows(view) : (INQ_ROWS_BY_STAGE[stage] ?? []);
  const rects = opts.rects ?? {};
  const rows = [];
  const rowH = Math.min(56, Math.max(40, Math.trunc(surfH * 0.24)));
  const bandY = surfH - rowH;
  // side by side: L | QUEST | R, then the small buttons top-right, AllTouch
  // is the full-surface backdrop (the native panel is (0,0,w,h)-style).
  const layout = {
    pnlLBut: { x: 0, y: bandY, w: Math.trunc(surfW * 0.25), h: rowH },
    pnlRBut: { x: surfW - Math.trunc(surfW * 0.25), y: bandY, w: Math.trunc(surfW * 0.25), h: rowH },
    pnlQuestBut: { x: Math.trunc(surfW * 0.25), y: bandY, w: surfW - 2 * Math.trunc(surfW * 0.25), h: rowH },
    pnlInfoBut: { x: 0, y: 0, w: Math.trunc(surfW * 0.2), h: 40 },
    pnlIntuBut: { x: surfW - Math.trunc(surfW * 0.2), y: 0, w: Math.trunc(surfW * 0.2), h: 40 },
    pnlAllTouch: { x: 0, y: 0, w: surfW, h: Math.max(1, bandY) },
  };
  for (const panel of names) {
    const reg = INQ_PANEL_REG[panel];
    const rect = rects[reg] ?? layout[panel];
    if (!rect) continue;
    rows.push(Object.freeze({
      kind: panel === 'pnlAllTouch' ? 'alltouch' : 'button',
      panel,
      reg,
      rect: Object.freeze({ ...rect }),
      answerIndex: panel === 'pnlQuestBut' && stage === 'answer' ? view.cursor : null,
    }));
  }
  return rows;
}

export function roP5InquiryHit(rows, x, y) {
  let best = null;
  for (const row of rows) {
    const r = row.rect;
    if (!(x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
    if (!best || (best.kind === 'alltouch' && row.kind !== 'alltouch')) best = row;
  }
  return best;
}

/**
 * A release INSIDE the row (activation = touch type 3 @0x1a067e). Returns
 * `{view, fx}`; fx items are data, never a throw:
 *  - {type:'vm-verb', verb} — the host calls that vm.js resolver
 *  - {type:'refusal', reason} — named, non-crashing (incl. every server-fed
 *    leg: intuition @0x17f288, info @0x17e9b8, the result-table text lane)
 *  - {type:'note', kind}
 */
export function roP5InquiryActivate(view, row) {
  if (!view || typeof view !== 'object' || !row || typeof row !== 'object') {
    fail('inquiry-shape', 'view + row required');
  }
  if (view.latch) {
    // the net latch blocks every handler (@0x17eab4/@0x17ea40/@0x17f432)
    return { view, fx: [{ type: 'note', kind: 'inq-latched' }] };
  }
  const stage = view.stage;
  const panel = row.panel;
  if (stage === 'start' && panel === 'pnlAllTouch') {
    // [p5-S06] P5-C28 AllTouch @0x17eac4-ee: ChangeMotSpr(1,[0x1c4]) +
    // (3,[0x1d4]). The [0x1d4] end -> SetInquiryState(2,0) @0x17f6e0 ->
    // ExitInquiryTitle. The tap only starts the outro; the park releases on the
    // sprite-end tick (roP5InquiryTick). No verb here.
    if (view.mot === 'title-out') {
      return { view, fx: [{ type: 'note', kind: 'inq-title-out-pending' }] };
    }
    return {
      view: Object.freeze({ ...view, mot: 'title-out', motFresh: false }),
      fx: [{ type: 'note', kind: 'inq-title-out', via: 'AllTouch @0x17eac4-ee: ChangeMotSpr(1,[0x1c4]) + (3,[0x1d4])' }],
    };
  }
  if (stage !== 'answer') {
    return { view, fx: [{ type: 'refusal', reason: `rop5-inquiry-inert-stage:${stage}:${panel ?? '?'} (SetInquiryState gate @0x17eac4/@0x17f432)` }] };
  }
  if (panel === 'pnlLBut' || panel === 'pnlRBut') {
    if (view.mot === 'ans-out') return { view, fx: [{ type: 'note', kind: 'inq-lr-hidden' }] }; // groups 5/6 out @0x17f1d6-ea
    if (view.count === 0) {
      return { view, fx: [{ type: 'note', kind: 'inq-no-answers' }] };
    }
    // MoveAns @0x17f42e: cursor -/+ 1 then clamp [0, count-1] (@0x17f450-62)
    let cur = view.cursor + (panel === 'pnlRBut' ? 1 : -1);
    if (cur < 0) cur = 0;
    if (cur > view.count - 1) cur = view.count - 1;
    return {
      view: Object.freeze({ ...view, cursor: cur }),
      fx: [{ type: 'note', kind: 'inq-move-ans', cursor: cur }],
    };
  }
  if (panel === 'pnlQuestBut') {
    // [p5-S06] P5-C28 QuestBut @0x17ea3c: ETimerPause(1,1) @0x17ea66 +
    // ChangeMotSpr(7,[0x164]) + sound 0x4a. The [0x164] end -> SetInquiryState(4)
    // -> CommonPopup type 2; SelectCurAns runs at the [0xf0] end after YES.
    if (view.mot !== null) return { view, fx: [{ type: 'note', kind: 'inq-questbut-hidden' }] };
    return {
      view: Object.freeze({ ...view, mot: 'quest-out', motFresh: false }),
      fx: [
        { type: 'sound', id: ROP5_INQUIRY_NATIVE.questButSound },
        { type: 'note', kind: 'inq-quest-out' },
        { type: 'vm-verb', verb: 'inquiryTimerPause', args: [true] },
      ],
    };
  }
  if (panel === 'pnlIntuBut') {
    if (view.mot === 'ans-out') return { view, fx: [{ type: 'note', kind: 'inq-intu-hidden' }] };
    return {
      view,
      fx: [{ type: 'refusal', reason: 'rop5-inquiry-intuition-server-fed (@0x17f288 -> StartNetwork; NetProcCB_UsetIntuition @0x17f39c)' }],
    };
  }
  if (panel === 'pnlInfoBut') {
    // [p5-CC]/[p5-S06] RESOLVED OFFLINE: `GameEvSpInquiry::_pnlInfoBut__OnKeypress`
    // @0x17e9b8 — net latch guarded (@0x17e9bc), the RELEASE leg (type 3 -> arm
    // @0x17e9d6) is one-shot through s8[form+0x1f8] (@0x17e9dc cbnz -> @0x17ea2c),
    // else mode r5=1 stores [0x1f8]/[0x26e] (@0x17e9e4/ec), calls
    // cGameInGameEvent::ETimerPause(1,1) @0x1400e8 (@0x17e9f2), the sprite leg
    // @0x17e9fe and UI sound 0x48 @0x17ea0c. The [0xdc] end clears the hold.
    if (view.infoPaused) {
      return { view, fx: [{ type: 'note', kind: 'inq-info-pause-used (@0x17e9dc cbnz -> @0x17ea2c)' }] };
    }
    return {
      view: Object.freeze({ ...view, infoPaused: true, timerHold: true }),
      fx: [
        { type: 'note', kind: 'inq-info-pause', mode: 1, via: 'ETimerPause @0x1400e8 via bl @0x17e9f2; sprite leg @0x17e9fe' },
        { type: 'sound', id: 0x48 },
        { type: 'vm-verb', verb: 'inquiryTimerPause', args: [true] },
      ],
    };
  }
  if (panel === 'pnlAllTouch') {
    // AllTouch only acts in state 0 (@0x17eac4 `cbnz` on s8[state]) — inert here.
    return { view, fx: [{ type: 'note', kind: 'inq-alltouch-inert' }] };
  }
  return { view, fx: [{ type: 'refusal', reason: `rop5-inquiry-unknown-panel:${panel}` }] };
}

/* ---------------- 2. the subs band (op158..162) ---------------- */

export const ROP5_SUBS_NATIVE = Object.freeze({
  idWord: 0x2b60ac, // cBaseFormSubs::ID = 34 (0x22 — the brief's form id)
  driver: 'GameEvSpSubs',
  driverZti: 0x2abc60,
  startSubs: 0x149b98, // op158 case @0x112329; ManageShowForm caller @0x149bcc (#0x22)
  endSubs: 0x149b5c, // op162 case @0x11244d
  filmMot: 0x140de8, // op159 -> GameEvSpSubs::ChangeFilmMot @0x18010d
  question: 0x1493ac, // op160 SetSubsQuestion(s16, const char*, s16, s16, s16)
  damage: 0x140e0c, // op161 AddSubsDamage(s16): meter -= delta, clamp 0..10 @0x140e1c-26
  procSubsDamage: 0x140e5c, // op161 poll: [0x183] -1/poll, done <= 0 @0x140e68-70
  endSucMot: 0x180454, // op162(1) SetEndSucMot = SetSubsState(12,1)
  endSucState: 12, // ChangeMotSpr(5,[0xf8]) @0x180390-ae -> CloseSubs(-1) @0x180c2a
  poll: { at: 0x11039a, proc: 0x140e38 }, // form open? GameEvSpSubs::ProcSubs : 1 (@0x140e52)
  fields: Object.freeze({
    idx: 0x11e, // StartSubs arg0 @0x180160 (SET_24/25 row)
    text: 0x118, // arg1 (pool string)
    n: 0x11c, // arg2
    state: 0x116, // s8 film/answer state (ProcSubs countdown @0x1803d4)
    shown: 0x130, // s16 visible clue count (@0x180a14 gate)
    sel: 0x142, // selected clue idx @0x180a24
    verdictTimer: 0x128, // 100, -10/frame @0x1806fe-706 -> state 6 @0x180710
    meterEv: 0x182, // [ev] damage meter, armed 10 @0x149b9e; AddSubsDamage clamps
    shakeEv: 0x183, // [ev] = 8 on damage @0x140e2a
    busyEv: 0x181, // armed @0x149bb6; EndSubs(0) clears @0x149b82
    // [p5-S05] P5-C03: the three op160 lanes, writer SetQuestion @0x180540-552:
    //   [0x136] = op160 b (`strh sb`) -> FILM script, fired at the state-7 end
    //   [0x138] = op160 c (`strh sl`) -> wrong-leg script, fired by ProcSubs
    //   [0x132] = op160 d (`strh fp`) -> S9 AddSubsDamage damage (P5-C26)
    filmScript: 0x136,
    doneScript: 0x138,
    damage: 0x132,
  }),
  filmFire: 0x180962, // _pnlFilm__OnDraw state-7 end: RunEventScript(s16[0x136],0,0,0) @0x18095a
  chainFire: 0x18043a, // ProcSubs state-9: RunEventScript(s16[0x138],0,0,0) @0x180432
  meterGate: 0x180404, // ProcSubs `ldrsb [r3,#0x182]; cmp #0; bgt` — fire iff meter > 0
  // SetSubsState @0x180174 (604 B), tbh @0x1801dc (13 cases, table @0x1801e0);
  // the clue tap gate: state==4 && clue < shown (@0x180a14-22) -> [0x142],
  // state 5 (@0x180a2a), verdict timer, state 6 (@0x180710).
  cluePress: 0x180a14,
  drawEachClue: 0x1806b0,
  // sheets: SET_25 clue strings @0x18d7b0 (row*24, u32 @+4/+8/+c/+10/+14 for
  // cols 0..4), SET_24 u16 answers @0x18d82b (@+4/+8/+c/+10/+14), PointX/Y
  // u16 @+8/+c @0x18d884/@0x18d8de (pins: ans00=0, px00=68, py00=-142 — L).
  setClue: 25,
  setAns: 24,
  rowStrideClue: 24, // row*32-row*8 @0x18d7d0-7d4
  rowStrideAns: 64, // row<<6 @0x18d84c
  // [p5-CC] THE VERDICT RULE IS SETTLED OFFLINE (was
  // `rop5-subs-verdict-rule-unpinned`): op160's FIRST operand is the answer
  // COLUMN — the driver `GameEvSpSubs::SetQuestion` @0x18045c ends with
  // `bl #0x18d82a` (GetSpSubsAns(tables, [form+0x11e], s8(a) @0x180526)) and
  // stores the u16 result at [form+0x13a] @0x180560 (plus PointX/Y at
  // [0x13c]/[0x13e] @0x180570/0x180584). The reveal count [form+0x130] is
  // u16[SET_25 row*24 + 2] (@0x180484-92), and [form+0x114] is u16[row+0]
  // (@0x18053a-544). The state-11 arm @0x180326 of SetSubsState then opens
  // the CommonPopup (@0x18032e) and computes the correctness as the
  // PLAIN-ADC == idiom (@0x18035e-62: `subs r0,[0x13a]-[0x142]; rsbs r2,r0,
  // #0; adc r2,r2,r0` -> r2 = (answer == tapped column), NOT a magnitude),
  // reads the per-clue flag byte from a 5-byte malloced array [form+0x144]
  // (@0x180366; alloc @0x180594-0x1805a0, writer in the DrawEachClue chain)
  // and pushes `cGameCommonPopup::SetCommonSubsStr(clueStr, correct, flag)`
  // @0x12ea82 — which stores the text at [popup+0x144], the flags at
  // [0x174]/[0x175] @0x12ea92/6 and picks the shown sprite by them (element
  // 7 when flag==0 @0x12ea9c, 8 when correct @0x12eaa8, else 9). The SCRIPT
  // leg ([form+0x138] -> RunEventScript @0x18043a) remains the verdict's
  // consumer — the form still never branches.
  answerSlot: 0x13a,
  answerStore: 0x180560,
  revealSrcSlot: 0x130,
  revealSrcOff: 2, // u16[SET_25 row*24 + 2] @0x18048e
  verdictArms: { state11: 0x180326, eqIdiom: 0x18035e, flagArray: 0x144, text: 0x12ea82 },
  // [p5-S06] P5-C26 state chain / confirm / fail legs.
  stateTable: 0x1801dc, // SetSubsState tbh
  highlight: Object.freeze({ from: 100, step: 10, at: 0x1806fe }), // state 5 [0x128]
  zoomFrames: 10, // _pnlFilm__OnDraw state 6 @0x1808d8
  film: Object.freeze({ from: 100, step: 10, at: 0x180922 }), // state 7/8 [0x126]
  shakeFrames: 8, // [ev+0x183] @0x180310/ProcSubsDamage
  popupType: 1, // ShowCommonPopup(1) @0x180326
  sounds: Object.freeze({ popupOpen: 0x50, wrong: 0x54, fail: 0x70 }), // @0x12ed5e/@0x180acc/@0x18039c
  closeFire: 0x180bf2, // [0x108] end -> CloseSubs(s16[0x11c]) @0x180aec
  failTap: 0x180072, // AllTouch state 13 -> ChangeMotSpr(6,[0x108])
  endTap: 0x180086, // AllTouch state 12 -> ChangeMotSpr(5,[0xfc])
  popYesNo: 0x180aac, // SelectPopYesNo
  // [p5-DC] §2 THE PER-CLUE BYTE WRITER (`form+0x144]`) — CLOSED.
  // A full scan of all 33 `GameEvSpSubs` methods finds `[r?,#0x144]` in exactly
  // three places, and NONE of them stores a non-zero byte:
  //   * `SetQuestion` @0x180586-0x1805a5: `ldr r0,[r4,#0x144]` (free old via
  //     `_ZdlPv`@0x1c2089) → `str r0(=0),[r4,#0x144]` → `new(5)` →
  //     `str r0,[r4,#0x144]` → `memset(r0,0,5)` (@0x1805a4 `bl`, r1=r6=0, r2=5).
  //     So the 5-byte array is created and ZEROED and nothing else.
  //   * `Free` @0x17fe05/0x17fe0f: `delete [r4,#0x144]; [r4,#0x144]=0` (teardown).
  //   * `SetSubsState` state-11 @0x180367-6b: `ldr r0,[r4,#0x144]; ldrb r3,[r0,
  //     r3]` — the READER, indexing by the selected clue [0x142].
  // There is therefore NO setter that ever writes a byte 1..N into [0x144];
  // the `flag` handed to `SetCommonSubsStr(clueStr, correct, flag)` @0x12ea82 is
  // structurally ALWAYS 0. That picks the subtitle card sprite element 7
  // (@0x12ea9f `movs r1,#7`, taken when flag==0; elements 8/9 are the
  // correct/wrong sprites gated behind a non-zero flag @0x12eaa7, dead here).
  // The SUBTITLE TEXT itself is the clue string: SetCommonSubsStr @0x12ea87
  // `add r0,[popup,#0x144]; bl 0x1da425` writes the tString, fed by
  // GetSpSubsClueStr @0x18d7b1 (SET_25 idx/selected) in the @0x180351 arm.
  // The port carries the clue string already (view.clueTexts). `rop5-subs-clue-
  // flag-writer-unpinned` is CLOSED — see `roP5SubsClueFlag`.
  clueFlag: Object.freeze({
    arrayOffset: 0x144,
    size: 5,
    writer: 'SetQuestion calloc+memset only @0x180586-0x1805a5 (no non-zero store in 33 methods)',
    reader: 'SetSubsState @0x180367 (ldrb [[0x144]+[0x142]] -> SetCommonSubsStr flag)',
    value: 0, // provably zero: the array is created zeroed and never set
    subtitleTextSlot: 0x144, // [popup+0x144] tString via SetCommonSubsStr @0x12ea87
    elementFlagZero: 7, // @0x12ea9f (the sprite the card shows, flag==0)
  }),
});

/**
 * [p5-DC] §2 the per-clue subtitle byte, resolved for good. Returns
 * `{k, flag, element}` — flag is PROVEN zero (@0x144 is calloc/memset-only, no
 * setter across all 33 GameEvSpSubs methods), so the subtitle card uses sprite
 * element 7 (@0x12ea9f). Never throws; `k` out of the 5-clue band just carries
 * through the same zero (the native reads the same calloc'd 5 bytes regardless).
 */
export function roP5SubsClueFlag(k) {
  const kk = Number.isInteger(k) ? k : -1;
  return Object.freeze({ k: kk, flag: 0, element: 7, via: 'roP5SubsClueFlag: [0x144] calloc/memset-only @0x180586-0x1805a5, no setter' });
}

export function createRoP5SubsView(model = {}) {
  return Object.freeze({
    stage: 'intro', // SetSubsState chain; 'answer' = native state 4
    idx: Number.isFinite(model.idx) ? model.idx : -1,
    text: typeof model.text === 'string' ? model.text : null, // StartSubs arg1
    n: Number.isFinite(model.n) ? model.n : 0,
    question: null, // SetSubsQuestion @0x1493ac leg
    clueTexts: Object.freeze(Array.isArray(model.clueTexts) ? [...model.clueTexts] : []),
    clueAns: Object.freeze(Array.isArray(model.clueAns) ? [...model.clueAns] : []),
    // [p5-CC] correct-answer column value (the native [form+0x13a], written
    // by SetQuestion @0x180560 from GetSpSubsAns @0x18d82a): the host passes
    // `answer` with the park so the verdict publishes the byte-exact ==
    // rule (@0x18035e-62). null = not supplied (host has no tables).
    answer: Number.isInteger(model.answer) ? model.answer : null,
    correct: null, // set on the verdict tap (@0x18035e-62)
    // [p5-CC] the subtitle card published by a verdict tap (@0x12ea82
    // SetCommonSubsStr: text=[popup+0x144], correct=[0x174], flag=[0x175], sprite
    // element 7). Filled on the tap; null until the player answers.
    subtitle: null,
    shown: 0, // [0x130]
    selected: -1, // [0x142]
    meter: Number.isFinite(model.meter) ? model.meter : 10, // [ev+0x182]
    shake: 0,
    fx: Object.freeze([]), // tick-carried effects (P5-CC contract)
    verdictTimer: 0, // [0x128]
    // [p5-S06] P5-C26 state-chain lanes:
    zoom: 0, // [0x12a] state-6 countdown (@0x1802dc/@0x1808d8)
    film: 0, // [0x126] state-7/8 countdown (@0x1802f0/@0x180922)
    phase: null, // 'in' (intro) | 'mot' | 'loop' | 'out'
    fresh: false, // an event-started motion spans one full frame
    busy: true, // [ev+0x181] armed @0x149bb6
    done: false,
    infoPaused: false, // [form+0x140] info sprite opening leg @0x17fffe
    timerHold: false, // true from InfoBut release until Collection exits
    // [p5-S05] P5-C03: the three op160 lanes (@0x180540/0x18054e/0x180552).
    filmScript: Number.isInteger(model.filmScript) ? model.filmScript : -1, // [0x136] = op160 b
    doneScript: Number.isInteger(model.doneScript) ? model.doneScript : -1, // [0x138] = op160 c
    damage: Number.isInteger(model.damage) ? model.damage : 0, // [0x132] = op160 d
    doneScriptFired: false, // [p5-EC] the @0x18043a/@0x180962 RunEventScript leg, once
  });
}

/**
 * [p5-DA]/[p5-S05] op160's SetQuestion leg. The native `GameEvSpSubs::SetQuestion`
 * @0x18045c stores the three s16 lanes on the form (@0x180540-552):
 *   [0x136] = b (op160 3rd operand) -> the FILM script,
 *   [0x138] = c (op160 4th operand) -> the wrong-leg script,
 *   [0x132] = d (op160 5th/last)   -> the S9 AddSubsDamage damage (P5-C26).
 * Correct answer -> `_pnlFilm__OnDraw` state-7 end fires [0x136] @0x18095a;
 * wrong answer -> `ProcSubs` state-9 (meter [ev+0x182] > 0) fires [0x138]
 * @0x180432. Both run RunEventScript(id,0,0,0) (b3=0 -> +[0x20]). The view
 * carries the ids; `roP5SubsTick` emits the fire at the terminal tick.
 */
export function roP5SubsSetQuestion(view, a, text, b, c, d) {
  return Object.freeze({
    ...view,
    question: { a, text, b, c, d },
    filmScript: Number.isInteger(b) ? b : -1, // [0x136] @0x180540
    doneScript: Number.isInteger(c) ? c : -1, // [0x138] @0x18054e
    damage: Number.isInteger(d) ? d : 0, // [0x132] @0x180552
    doneScriptFired: false, // a new [0x136]/[0x138] write = a new fire
    // [p5-S05] A-01: SetQuestion arms SetSubsState(4,1) @0x1805ae, so every
    // op160 (including the re-ask that CallBlocks the op160 after a wrong
    // verdict) re-arms the tap state on the form that never left state 10.
    stage: 'answer',
    selected: -1,
    correct: null,
    subtitle: null,
    verdictTimer: 0,
    zoom: 0,
    film: 0,
    phase: null,
    fresh: false,
    done: false,
    busy: true,
    fx: Object.freeze([]),
  });
}

/** [p5-CC] inject the native [form+0x13a] (the correct-answer column value
 *  from GetSpSubsAns @0x18d82a, stored by SetQuestion @0x180560). */
export function roP5SubsAnswer(view, answer) {
  return Object.freeze({ ...view, answer: Number.isInteger(answer) ? answer : view.answer });
}

/** [p5-CC] the native reveal ceiling: [form+0x130] = u16[SET_25 row*24 + 2]
 *  (@0x180484-92: `ldr [X,#0x50]`, `idx*24`, `ldrh [r3,#2]`). null when the
 *  row is out of range — never a throw. */
export function roP5SubsRevealCount(tables, idx) {
  const sheet = tables?.sheets?.SET_25;
  if (!sheet || sheet.stride !== 24) return null;
  if (!Number.isInteger(idx) || idx < 0 || idx >= sheet.count) return null;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset + idx * 24, 24);
  return dv.getUint16(2, true);
}

export function roP5SubsReveal(view, shown) {
  const s = Math.max(0, Math.min(5, shown | 0));
  return Object.freeze({
    ...view,
    shown: s,
    stage: view.stage === 'intro' && s > 0 ? 'answer' : view.stage,
  });
}

export function roP5SubsDamage(view, delta) {
  // AddSubsDamage @0x140e0c-2e, byte-exact: [0x182] = uxtb([0x182] - s16(d));
  // the sxtb of that byte is clamped 0..10 (@0x140e1c-26), then [0x183] = 8.
  const r = ((((view.meter - ((delta | 0) << 16 >> 16)) & 0xff) << 24) >> 24);
  const meter = r < 0 ? 0 : (r > 10 ? 10 : r);
  return Object.freeze({ ...view, meter, shake: 8 });
}

/** [p5-S04] P5-C05 op162 success leg: `SetEndSucMot` @0x180454 = SetSubsState
 *  (12,1); state 12 runs ChangeMotSpr(5,[0xf8]) and its sprite end closes the
 *  form (CloseSubs(-1) @0x180c2a). The port parks the view in 'end-success' (the
 *  real motion length is form art, withheld) and `roP5SubsTick` ends it. */
export function roP5SubsSetEndSucMot(view) {
  return Object.freeze({
    ...view, stage: 'end-success', phase: 'mot', fresh: true, fx: Object.freeze([]),
  });
}

/** [p5-S06] P5-C26 Subs SelectPopYesNo @0x180aac (reached only from
 *  CommonPopup::SelectYesNo type 1 @0x12e452-58): NO -> SetSubsState(4,0)
 *  @0x180ade; YES -> [0x13a]==[0x142] ? state 7 : state 8 + UI sound 0x54
 *  @0x180ac4-da. */
export function roP5SubsSelectPopYesNo(view, yes) {
  if (view.stage !== 'confirm') return { view, fx: [{ type: 'note', kind: 'subs-popup-stale' }] };
  if (!yes) {
    return {
      view: Object.freeze({ ...view, stage: 'answer', fx: Object.freeze([]) }),
      fx: [{ type: 'note', kind: 'subs-popup-no' }],
    };
  }
  const correct = Number.isInteger(view.answer) ? view.answer === view.selected : null;
  const fx = correct === false ? [{ type: 'sound', id: ROP5_SUBS_NATIVE.sounds.wrong }] : [];
  fx.push({ type: 'note', kind: 'subs-popup-yes', correct });
  return {
    view: Object.freeze({
      ...view, stage: 'film', film: ROP5_SUBS_NATIVE.film.from, correct, fx: Object.freeze([]),
    }),
    fx,
  };
}

/** One frame of the subs state chain (P5-CC contract): returns the NEW VIEW
 *  (boot.js mounts it directly via `router.vmSetView`), carrying `view.fx`
 *  — an array of data effects the host drains. The chain end emits
 *  `{type:'vm-verb', verb:'resolveSubs'}` (A-01: state 10 releases only the
 *  question wait, form 0x22 is retained) or `resolveSubs close:true` on the
 *  state-12/EndSubs leg (the form closes). Shake decays -1/frame
 *  (@0x140d0c sibling of the inquiry leg), the verdict countdown -10/frame
 *  from 0x64 (@0x1806fe-706), at 0 the state-6 leg (@0x180710), then the
 *  chain end. `roP5SubsVerbs(view)` drains the array host-side. */
function stepSubsInfoHold(view) {
  if (!view.timerHold) return null;
  if (view.infoPaused) {
    return Object.freeze({
      ...view,
      infoPaused: false,
      timerHold: true,
      fx: Object.freeze([{
        type: 'screen',
        screen: 'collection',
        owner: 'subs',
        via: 'GameEvSpSubs::OnSpriteEnd @0x180c3c -> cGameInCollectionMenu::CreateForm @0x12a024',
      }]),
    });
  }
  return view.fx.length ? Object.freeze({ ...view, fx: Object.freeze([]) }) : view;
}

function stepSubsClosingStage(view, s, fx) {
  if (s.stage === 'damage') {
    if (s.shake <= 0) { // ProcSubsDamage done <= 0 @0x140e68-70, then ProcSubs @0x180404
      if (s.meter > 0) {
        s.stage = 'done'; s.done = true; s.busy = false;
        if (view.question && !view.doneScriptFired && Number.isInteger(view.doneScript)) {
          fx.push({ type: 'run-event-script', id: view.doneScript, lane: 0x138, via: 'ProcSubs @0x180432 -> RunEventScript @0x18043a' });
          s.fired = true;
        }
        fx.push({ type: 'vm-verb', verb: 'resolveSubs' });
      } else { // SetSubsState(13,1) @0x18040c
        s.stage = 'fail'; s.phase = 'mot';
        fx.push({ type: 'sound', id: ROP5_SUBS_NATIVE.sounds.fail }); // 0x70 @0x18039c
        fx.push({ type: 'note', kind: 'subs-state13' });
      }
    }
  } else if (s.stage === 'fail') {
    if (s.phase === 'mot') s.phase = 'loop'; // [0x104] end -> (6,[0x100]) @0x180bd8
    else if (s.phase === 'out') { // [0x108] end -> CloseSubs(n) @0x180bf2
      s.stage = 'closed'; s.done = true; s.busy = false;
      fx.push({ type: 'vm-verb', verb: 'resolveSubs', close: true });
      if (view.n !== -1) {
        fx.push({ type: 'run-event-script', id: view.n, lane: 0x11c, via: 'OnSpriteEnd [0x108] @0x180bf2 -> CloseSubs(n) @0x180aec -> RunEventScript @0x180b0a' });
      }
    }
  } else if (s.stage === 'end-success') {
    if (s.fresh) s.fresh = false;
    else if (s.phase === 'mot') s.phase = 'loop'; // [0xf8] end -> (5,[0xf4]) @0x180c0e
    else if (s.phase === 'out') { // [0xfc] end -> CloseSubs(-1) @0x180c2a
      s.stage = 'closed'; s.done = true; s.busy = false;
      fx.push({ type: 'note', kind: 'subs-end-success', via: 'SetEndSucMot @0x180454 -> [0xfc] end CloseSubs(-1) @0x180c2a' });
      fx.push({ type: 'vm-verb', verb: 'resolveSubs', close: true });
    }
  }
}

/** Resume Subs after the Collection overlay closes (`Collection::__Exit`). */
export function rop5SubsCollectionClosed(view) {
  if (!view) return { view, fx: Object.freeze([]) };
  const wasHeld = view.timerHold === true || view.infoPaused === true;
  const next = Object.freeze({ ...view, infoPaused: false, timerHold: false, fx: Object.freeze([]) });
  return {
    view: next,
    fx: wasHeld
      ? Object.freeze([{ type: 'note', kind: 'subs-info-collection-closed', via: 'Collection::__Exit @0x129b94' }])
      : Object.freeze([]),
  };
}

export function roP5SubsTick(view) {
  const held = stepSubsInfoHold(view);
  if (held) return held;
  const shake = view.shake > 0 ? view.shake - 1 : 0;
  const s = {
    shake,
    shakeOut: shake,
    stage: view.stage,
    phase: view.phase,
    fresh: view.fresh,
    done: view.done,
    busy: view.busy,
    verdictTimer: view.verdictTimer,
    zoom: view.zoom,
    film: view.film,
    meter: view.meter,
    correct: view.correct,
    subtitle: view.subtitle,
    fired: false,
  };
  const fx = [];
  if (s.stage === 'highlight') {
    s.verdictTimer = ((s.verdictTimer - 10) << 16) >> 16; // [0x128] -= 10 @0x1806fe-706
    if (s.verdictTimer <= 0) { s.stage = 'zoom'; s.zoom = 0; fx.push({ type: 'note', kind: 'subs-state6' }); } // SetSubsState(6,1) @0x180710
  } else if (s.stage === 'zoom') {
    s.zoom += 1; // [0x12a] += 1 @0x1808d8
    if (s.zoom > 9) { // SetSubsState(11,1) -> ShowCommonPopup(1) @0x180326
      s.stage = 'confirm';
      s.correct = Number.isInteger(view.answer) ? view.answer === view.selected : null; // @0x18035e-62
      const cf = roP5SubsClueFlag(view.selected);
      s.subtitle = Object.freeze({
        text: view.clueTexts[view.selected] ?? null,
        correct: s.correct,
        flag: cf.flag,
        element: cf.element,
        via: 'SetCommonSubsStr @0x12ea82 (text->[popup+0x144], correct->[0x174], flag->[0x175])',
      });
      fx.push({
        type: 'popup', popupType: ROP5_SUBS_NATIVE.popupType, text: s.subtitle.text, correct: s.correct, flag: 0, element: 7,
      });
      fx.push({ type: 'sound', id: ROP5_SUBS_NATIVE.sounds.popupOpen }); // SetCommonType(1) tail @0x12ed5e
    }
  } else if (s.stage === 'film') {
    s.film = (s.film - 10) & 0xff; // [0x126] -= 10 @0x180922
    if (s.film & 0x80) {
      if (s.correct === true) { // state-7 end -> SetSubsState(10,1) + RunEventScript([0x136])
        s.stage = 'done'; s.done = true; s.busy = false;
        if (view.question && !view.doneScriptFired && Number.isInteger(view.filmScript)) {
          fx.push({ type: 'run-event-script', id: view.filmScript, lane: 0x136, via: '_pnlFilm__OnDraw @0x18095a -> RunEventScript @0x180962' });
          s.fired = true;
        }
        fx.push({ type: 'vm-verb', verb: 'resolveSubs' });
      } else if (s.correct === false) { // state-8 -> SetSubsState(9) AddSubsDamage([0x132])
        s.stage = 'damage';
        s.meter = roP5SubsDamage(view, view.damage).meter; // @0x18030e-18
        s.shakeOut = 8;
        fx.push({ type: 'subs-meter', meter: s.meter, via: 'SetSubsState(9) AddSubsDamage([0x132]) @0x18030e-18' });
      } else {
        s.stage = 'done'; s.done = true; s.busy = false;
        fx.push({ type: 'note', kind: 'subs-verdict-unknown' });
        fx.push({ type: 'vm-verb', verb: 'resolveSubs' });
      }
    }
  } else if (s.stage !== 'confirm') {
    stepSubsClosingStage(view, s, fx);
  }
  return Object.freeze({
    ...view,
    meter: s.meter,
    shake: s.shakeOut,
    verdictTimer: s.verdictTimer,
    zoom: s.zoom,
    film: s.film,
    stage: s.stage,
    phase: s.phase,
    fresh: s.fresh,
    correct: s.correct,
    subtitle: s.subtitle,
    done: s.done,
    busy: s.busy,
    doneScriptFired: view.doneScriptFired || s.fired,
    fx: Object.freeze(fx),
  });
}

/** Drain a ticked subs view's effects (data, never a throw). */
export function roP5SubsVerbs(view) {
  return Array.isArray(view?.fx) ? view.fx : [];
}

const SUBS_PANEL_REG = Object.freeze({
  pnlClue_00: 7,
  pnlClue_01: 8,
  pnlClue_02: 9,
  pnlClue_03: 10,
  pnlClue_04: 11,
  pnlAllTouch: 34,
  pnlInfoBut: 35,
});

export function roP5SubsRows(view, surfW, surfH, opts = {}) {
  const rects = opts.rects ?? {};
  const rows = [];
  // [p5-S06] P5-C26: only the fail/end-success loop row (AllTouch @0x180072/
  // @0x180086) is live while the T13/T12 legs wait for the player's tap.
  if (view.stage === 'confirm' || view.stage === 'closed') return rows;
  if (view.stage === 'fail' || view.stage === 'end-success') {
    if (view.phase !== 'loop') return rows;
    rows.push(Object.freeze({
      kind: 'alltouch',
      panel: 'pnlAllTouch',
      reg: 34,
      rect: Object.freeze(rects[34] ?? { x: 0, y: 0, w: surfW, h: surfH }),
    }));
    return rows;
  }
  const startY = Math.trunc(surfH * 0.3);
  const gap = 4;
  const clueH = Math.max(18, Math.trunc((surfH - startY - 4 * gap) / 5)); // 5 rows always fit
  for (let k = 0; k < 5; k += 1) {
    const panel = `pnlClue_0${k}`;
    const reg = SUBS_PANEL_REG[panel];
    rows.push(Object.freeze({
      kind: 'clue',
      panel,
      reg,
      index: k,
      revealed: k < view.shown,
      selected: view.selected === k,
      rect: Object.freeze(rects[reg] ?? { x: Math.trunc(surfW * 0.06), y: Math.trunc(surfH * 0.30) + k * (clueH + 4), w: Math.trunc(surfW * 0.88), h: clueH }),
    }));
  }
  rows.push(Object.freeze({
    kind: 'alltouch',
    panel: 'pnlAllTouch',
    reg: 34,
    rect: Object.freeze(rects[34] ?? { x: 0, y: 0, w: surfW, h: Math.max(1, Math.trunc(surfH * 0.30)) }),
  }));
  rows.push(Object.freeze({
    kind: 'button',
    panel: 'pnlInfoBut',
    reg: 35,
    rect: Object.freeze(rects[35] ?? { x: surfW - 48, y: surfH - 48, w: 48, h: 48 }),
  }));
  return rows;
}

export function roP5SubsHit(rows, x, y) {
  let best = null;
  for (const row of rows) {
    const r = row.rect;
    if (!(x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
    if (!best || (best.kind === 'alltouch' && row.kind !== 'alltouch')) best = row;
  }
  return best;
}

export function roP5SubsActivate(view, row) {
  if (!view || typeof view !== 'object' || !row || typeof row !== 'object') {
    fail('subs-shape', 'view + row required');
  }
  if (row.kind === 'clue') {
    // native gate @0x180a14: shown > idx && state == 4
    if (view.stage !== 'answer') {
      return { view, fx: [{ type: 'refusal', reason: `rop5-subs-clue-out-of-stage:${view.stage} (gate s8[0x116]==4 @0x180a1c-22)` }] };
    }
    if (row.index >= view.shown) {
      return { view, fx: [{ type: 'refusal', reason: `rop5-subs-clue-not-shown:${row.index} (gate s16[0x130] @0x180a14-1a)` }] };
    }
    const ans = view.clueAns[row.index] ?? null;
    // [p5-S06] P5-C26 PressEachClue @0x180a14: state 4 + clue < shown ->
    // [0x142]=k, SetSubsState(5,1) ([0x128]=100 @0x1802c8). The correctness
    // verdict + subtitle card now publish at the state-11 confirm entry
    // (@0x18035e-62/@0x12ea82), not on the raw tap.
    return {
      view: Object.freeze({
        ...view, selected: row.index, stage: 'highlight', verdictTimer: 100, correct: null, subtitle: null,
      }),
      fx: [{ type: 'note', kind: 'subs-answer', index: row.index, ans }],
    };
  }
  if (row.panel === 'pnlAllTouch') {
    // GameEvSpSubs::pnlAllTouch__OnKeypress @0x180039: the T13/T12 loop tap
    // (@0x180072 / @0x180086) starts the fail/success outro; otherwise inert.
    if ((view.stage === 'fail' || view.stage === 'end-success') && view.phase === 'loop') {
      return {
        view: Object.freeze({ ...view, phase: 'out', fx: Object.freeze([]) }),
        fx: [{ type: 'note', kind: 'subs-alltouch-out', via: 'AllTouch @0x180072 / @0x180086' }],
      };
    }
    return { view, fx: [{ type: 'note', kind: 'subs-alltouch' }] };
  }
  if (row.panel === 'pnlInfoBut') {
    // `GameEvSpSubs::_pnlInfoBut__OnKeypress` @0x17ffe4 -> ChangeMotSpr(1, [form+0xc0]) + sound 0x48;
    // OnSpriteEnd @0x180c3c -> cGameInCollectionMenu::CreateForm @0x12a024.
    if (view.infoPaused) {
      return { view, fx: [{ type: 'note', kind: 'subs-info-busy' }] };
    }
    return {
      view: Object.freeze({ ...view, infoPaused: true, timerHold: true }),
      fx: [
        { type: 'note', kind: 'subs-info-mot', via: 'ChangeMotSpr(1,[form+0xc0]) @0x180006 ([0x140]=1 @0x17fffe)' },
        { type: 'sound', id: 0x48 },
      ],
    };
  }
  return { view, fx: [{ type: 'refusal', reason: `rop5-subs-unknown-row:${row.panel ?? '?'}` }] };
}

/* ---------------- 3. the insight view (op163/164) ---------------- */

export const ROP5_INSIGHT_NATIVE = Object.freeze({
  idWord: 0x2b60dc, // cBaseFormInsight::ID = 22 (0x16)
  driver: 'GameEvSpInsight',
  driverZti: 0x2abc48,
  startInsight: 0x148e4c, // op163 case @0x11247d (4 s16, u32 e @0x1124ae, text); ManageShowForm caller @0x148e7c (#0x16)
  continueInsight: 0x148de0, // op164 case @0x1124f1; caller @0x148e10 (#0x16)
  continueSetInsight: 0x148e2c, // op164 SetInsight(a,b,candles,c,d,NULL) @0x17cdc8
  candleWriteBack: 0x17d5b2, // SetInsightState(7): strb [ev+0x185] <- u16[form+0x3bc]
  poll: { at: 0x1103aa, proc: 0x140ea0, byte: 0x184 }, // ^1; armed @0x148eac/@0x148e3a
  exitInsight: 0x140e80, // ExitInsight(int): [ev+0x184]=0 @0x140e8a, then RunEventScript @0x140e94
  setInsightState: 0x17cf90, // state machine; state byte [0x3d4]
  stateCases: Object.freeze({ S0: 0x17cffe, S1: 0x17d05a, S2: 0x17d23c, S3: 0x17d2ec, S4: 0x17d324, S5: 0x17d3d6, S6: 0x17d40e, S7: 0x17d5a4 }),
  pressUpDown: 0x17dd5c, // PressUpDown(side,dir): gates @0x17dd60-6e, wrap @0x17dd96-a8, [0x3c8]=3 + sound 87 @0x17dde6
  isPressable: 0x17d978, // isPressableUpDown = (s8[0x3d4]==2) — gates Info/Plus/Insight/the four cursor buttons
  procAnsPanel: 0x17d87c, // ProcAnsPanel: the [0x3c8] slide offset
  lockFrames: 3, // [0x3c8] = 3 on a move @0x17dde6
  pressYes: 0x17d900, // PressInsightYes: 32-bit word compare of both cursors vs both answers
  answerKey: 0x17ca50, // GetExcelDataCnt: count + the LAST col whose u8 mark == 1 (default 0xffff)
  scripts: Object.freeze({ success: 0x394, failure: 0x398 }), // SetInsight @0x17cde8/f6
  wrongSwitch: 625, // SetSwitchEvent(625,1) on the S4 wrong arm @0x17d39e-a8
  sounds: Object.freeze({
    yes: 91, no: 92, candle: 93, verdict: 94, correct: 95, wrong: 96, outro: 97, move: 87, plus: 89, insight: 90, intro: 86,
  }),
  outroFrames: 11, // [0x38c]=11 @0x17d40e; OnProcess @0x17d8d4 decrements to 0 then S7
  allTouchReg: 178, // pnlAllTouch @0x103226 (the S4 correct-path tap @0x17c9ca)
  s23Start: 0x148e4c,
  stageNames: Object.freeze({ S0: 'title', S1: 'intro', S2: 'select', S3: 'confirm', S4: 'verdict', S5: 'candle', S6: 'outro', S7: 'done' }),
  panelGroups: Object.freeze({ plus: [0x12, 181], yes: [0x19, 186], no: [0x1a, 187], insight: [0x1b, 188] }),
  // sheets: SET_23 @0x18d726: row*32 stride from the accessor; the marker is
  // SIGNED — GetSpInsightRightIdx loads `ldrb` but its SHARED return extends
  // (`sxtb r0,r0` @0x18d722), so an empty column is -1. The strings are
  // u32 @+12/+16/+20 (cols 0..2, @0x18d752-772).
  setInsight: 23,
  getStr: 0x18d726,
  getRightIdx: 0x18d6ae,
  yes: { code: 0x17d91c, sound: 91 }, // pnlYesBut__OnKeypress: 0x17c136(0x21)+0x17d900+fx 0x5b
  no: { code: 0x17d5f0, sound: 92 }, // pnlNoBut__OnKeypress: 0x17c136(0x21)+0x17cf90(2)+fx 0x5c
  candles: 10, // pnlCandle00..09 regs 123..132
});

/**
 * GetExcelDataCnt @0x17ca50 over a SET_23 row (cols 0..5). GetSpInsightRightIdx
 * @0x18d6ae loads `ldrb` but its SHARED return sign-extends (`sxtb` @0x18d722),
 * so the marker is signed: an empty column is -1. The counter @0x17ca8c does
 * `sxth(m); cmp #0; blt` — it counts ONLY nonnegative markers; the answer is
 * the LAST col whose marker == 1 (@0x17ca94), default 0xffff. Out-of-range row
 * -> `{0, 0xffff}` (@0x17ca70-76). (A-05: the previous `&0xff` erased the sign
 * and counted every column, returning 6 for every valid row.)
 */
export function roP5InsightAnswerKey(tables, row) {
  const sheet = tables?.sheets?.SET_23;
  if (!sheet || !Number.isInteger(row) || row < 0 || row >= sheet.count) {
    return Object.freeze({ count: 0, solution: 0xffff });
  }
  let count = 0;
  let solution = 0xffff;
  for (let c = 0; c < 6; c += 1) {
    const m = getRoP5InsightRightIdx(tables, row, c); // s8 (sxtb @0x18d722)
    if (m >= 0) count += 1; // @0x17ca8c: sxth(m) >= 0
    if (m === 1) solution = c; // @0x17ca94: the LAST marked col wins
  }
  return Object.freeze({ count, solution });
}

/**
 * PressInsightYes @0x17d900: the 32-bit word compare of (cursorL | cursorR<<16)
 * vs (answerL | answerR<<16) — BOTH cursors against BOTH answer columns
 * (@0x17d900-0c), not just the left one. True iff both match.
 */
export function roP5InsightVerdict(view) {
  const s = view.solution;
  if (!Array.isArray(s) || s.length < 2) return false;
  return (view.leftCursor & 0xffff) === (s[0] & 0xffff)
    && (view.rightCursor & 0xffff) === (s[1] & 0xffff);
}

export function createRoP5InsightView(model = {}) {
  const left = Array.isArray(model.left) ? model.left : [];
  const right = Array.isArray(model.right) ? model.right : [];
  const candles = Number.isFinite(model.candles) ? model.candles : 10; // [ev+0x185] @0x148e8c
  // [p5-S06] P5-C27: op163 starts at S0 (title, SetInsightState(0) @0x17cffe);
  // op164 ContinueInsight starts at S1 (SetInsightState(1) @0x148de0).
  const stage = ['title', 'intro', 'select'].includes(model.stage)
    ? model.stage : (model.intro ? 'intro' : 'select');
  return Object.freeze({
    stage,
    fresh: model.fresh === true, // an event-started motion spans one full frame
    text: typeof model.text === 'string' ? model.text : null, // op163 pool string
    left: Object.freeze([...left]),
    right: Object.freeze([...right]),
    leftCursor: 0, // pnlLCurIdx @0x17de05 family
    rightCursor: 0,
    candles, // [ev+0x185] read @0x148e8c
    candlesMax: candles, // [0x3ba]
    intu: Number.isFinite(model.intu) ? model.intu : 0,
    answer: null, // 'yes' | 'no' once confirmed
    // [p5-S05] P5-C04 verdict machine state:
    scripts: Array.isArray(model.scripts) ? Object.freeze([...model.scripts]) : null, // [0x394]/[0x398]
    solution: Array.isArray(model.solution) ? Object.freeze([...model.solution]) : null, // [0x3a8]/[0x3aa]
    verdict: null, // [0x3ac] boolean once YES is pressed
    phase: null, // sprite-chain phase ('out' title, 'in' intros, 'mot' | 'mot2' | 'wait-tap' | 'exit-mot')
    countdown: 0, // [0x38c]
    // [p5-S06] P5-C27 cursor lockout/slide (ProcAnsPanel @0x17d87c):
    lock: 0, // [0x3c8] slide countdown; > 0 blocks PressUpDown @0x17dd60-6e
    lockSide: null, // [0x3c9]
    lockDir: null, // [0x3ca]
    nudge: null, // ProcAnsPanel panel y-offset { side, px }
    intuLatch: false, // [0x3b9] (intuition latch; server-fed, stays false offline)
    infoPaused: false, // [form+0x425] info motion opening leg @0x17d9ca
    timerHold: false, // true from InfoBut release until Collection exits
    fx: Object.freeze([]), // per-tick effects the host drains
    done: false,
  });
}

/** [p5-S04] P5-C05 op164 ContinueInsight @0x148de0 -> SetInsight @0x17cdc8:
 *  re-arms an existing insight view with new columns and the current candle
 *  lane, resetting both cursors/selection (@0x17cdee/f2) and the text
 *  (@0x17cdfc). `model` = { text, candles, left, right }. */
export function roP5InsightContinue(view, model = {}) {
  const candles = Number.isFinite(model.candles) ? model.candles : view.candles;
  return Object.freeze({
    ...view,
    stage: 'intro', // [p5-S06] ContinueInsight -> SetInsightState(1) @0x148de0
    fresh: true, // the op164 event starts the [0x16c] intro motion
    text: null, // [form+0x39c] = NULL @0x17cdfc
    left: Object.freeze([...(model.left ?? [])]),
    right: Object.freeze([...(model.right ?? [])]),
    leftCursor: 0, // [0x3a4] @0x17cdf2
    rightCursor: 0, // [0x3a6] @0x17cdee
    candles,
    candlesMax: candles, // [0x3ba]
    scripts: Array.isArray(model.scripts) ? Object.freeze([...model.scripts]) : view.scripts, // [0x394]/[0x398]
    solution: Array.isArray(model.solution) ? Object.freeze([...model.solution]) : view.solution, // [0x3a8]/[0x3aa]
    answer: null,
    verdict: null, // [0x3ac]
    phase: null,
    lock: 0,
    lockSide: null,
    lockDir: null,
    nudge: null,
    countdown: 0, // [0x38c]
    infoPaused: false,
    timerHold: false,
    fx: Object.freeze([]),
    done: false,
  });
}

export function roP5InsightRows(view, surfW, surfH, opts = {}) {
  const rects = opts.rects ?? {};
  // [p5-S06] P5-C27: S0 title = only AllTouch (AllTouch @0x17c9a4); S4 correct
  // tap = AllTouch @0x17c9ca; S3 YES/NO shown only after their intros
  // (@0x17d30e-22/@0x17e308/@0x17e324); S2 = the 9 select rows (YES/NO hidden,
  // @0x17d278; the 0x1b Insight intro during `phase==='in'` hides pnlInsightBut
  // @0x17d28c-9e). Every other state hides AllTouch/Left/Right (@0x17cfb4-e2).
  if (view.stage === 'title') {
    return [Object.freeze({
      kind: 'alltouch',
      panel: 'pnlAllTouch',
      reg: ROP5_INSIGHT_NATIVE.allTouchReg,
      rect: Object.freeze(rects[ROP5_INSIGHT_NATIVE.allTouchReg] ?? { x: 0, y: 0, w: surfW, h: surfH }),
    })];
  }
  if (view.stage === 'verdict' && view.phase === 'wait-tap') {
    return [Object.freeze({
      kind: 'alltouch',
      panel: 'pnlAllTouch',
      reg: ROP5_INSIGHT_NATIVE.allTouchReg,
      rect: Object.freeze(rects[ROP5_INSIGHT_NATIVE.allTouchReg] ?? { x: 0, y: 0, w: surfW, h: surfH }),
    })];
  }
  const bandH = Math.max(40, Math.trunc(surfH * 0.16));
  const yBand = surfH - bandH;
  const mk = (panel, reg, rect) => Object.freeze({
    kind: 'button', panel, reg, rect: Object.freeze(rects[reg] ?? rect),
  });
  if (view.stage === 'confirm') {
    if (view.phase === 'in') return []; // the YES/NO intros are still playing
    return [
      mk('pnlYesBut', 186, { x: Math.trunc(surfW * 0.25), y: yBand, w: Math.trunc(surfW * 0.25), h: bandH }),
      mk('pnlNoBut', 187, { x: Math.trunc(surfW * 0.5), y: yBand, w: Math.trunc(surfW * 0.25), h: bandH }),
    ];
  }
  if (view.stage !== 'select') return [];
  const colW = Math.trunc(surfW * 0.42);
  const rows = [
    mk('pnlLUpBut', 182, { x: 0, y: Math.trunc(surfH * 0.3), w: 48, h: bandH }),
    mk('pnlLDownBut', 183, { x: 0, y: Math.trunc(surfH * 0.3) + bandH + 4, w: 48, h: bandH }),
    mk('pnlRUpBut', 184, { x: surfW - 48, y: Math.trunc(surfH * 0.3), w: 48, h: bandH }),
    mk('pnlRDownBut', 185, { x: surfW - 48, y: Math.trunc(surfH * 0.3) + bandH + 4, w: 48, h: bandH }),
    mk('pnlLeftTouch', 179, { x: 48, y: 0, w: colW, h: surfH - bandH }),
    mk('pnlRightTouch', 180, { x: surfW - colW - 48, y: 0, w: colW, h: surfH - bandH }),
    mk('pnlPlusBut', 181, { x: 0, y: yBand, w: Math.trunc(surfW * 0.25), h: bandH }),
  ];
  if (view.phase !== 'in') {
    rows.push(mk('pnlInsightBut', 188, { x: Math.trunc(surfW * 0.75), y: yBand, w: Math.trunc(surfW * 0.125), h: bandH }));
  }
  rows.push(mk('pnlInfoBut', 189, { x: Math.trunc(surfW * 0.875), y: yBand, w: Math.trunc(surfW * 0.125), h: bandH }));
  return rows;
}

export function roP5InsightHit(rows, x, y) {
  let best = null;
  for (const row of rows) {
    const r = row.rect;
    if (!(x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
    best = row; // later rows (YES/NO band) win over the tall column touches
  }
  return best;
}

/** [p5-S06] P5-C27 PressUpDown(side, dir) @0x17dd5c: side 1 = LEFT
 *  ([0x3a0] count / [0x3a4] cursor), 0 = RIGHT ([0x3a2]/[0x3a6]); dir 1 = -1
 *  (Up), 0 = +1 (Down). Gates [0x3b9] (intuition latch) and s8[0x3c8] > 0 (the
 *  3-frame lockout) @0x17dd60-6e; WRAP @0x17dd96-a8; [0x3c8]=3 + UI sound 87
 *  @0x17dde6-fa. SetQuestMarkBut's tried-marks ([0x3b0]/[0x3b4]) are
 *  intuition-only (unported). */
export function roP5InsightPressUpDown(view, side, dir) {
  if (view.intuLatch || view.lock > 0) {
    return { view, fx: [{ type: 'note', kind: 'insight-updown-locked', lock: view.lock }] };
  }
  const n = side ? view.left.length : view.right.length;
  let cur = (side ? view.leftCursor : view.rightCursor) + (dir ? -1 : 1);
  if (n <= 0) cur = 0;
  else if (cur >= n) cur = 0; // @0x17dd96-a0
  else if (cur < 0) cur = n - 1; // @0x17dda2-a8
  const next = {
    ...view, lock: ROP5_INSIGHT_NATIVE.lockFrames, lockSide: side ? 'L' : 'R', lockDir: dir ? 1 : 0, fx: Object.freeze([]),
  };
  if (side) next.leftCursor = cur; else next.rightCursor = cur;
  return {
    view: Object.freeze(next),
    fx: [
      { type: 'sound', id: ROP5_INSIGHT_NATIVE.sounds.move },
      { type: 'note', kind: 'insight-move', column: side ? 'L' : 'R', cursor: cur },
    ],
  };
}

/** [p5-S06] P5-C27 painter data (pnlLAns/pnlRAns draw ONLY the selected option
 *  @0x17bf66-7c; LCurIdx = cursor+1 @0x17d86a, LTotalIdx = count @0x17d85a;
 *  `nudge` = ProcAnsPanel's slide of the moved panel @0x17d884-c6). */
export function roP5InsightPanels(view) {
  const side = (texts, cur) => Object.freeze({ text: texts[cur] ?? null, cur: cur + 1, total: texts.length });
  return Object.freeze({
    left: side(view.left, view.leftCursor),
    right: side(view.right, view.rightCursor),
    nudge: view.nudge ?? null,
  });
}

export function roP5InsightActivate(view, row) {
  if (!view || typeof view !== 'object' || !row || typeof row !== 'object') {
    fail('insight-shape', 'view + row required');
  }
  const panel = row.panel;
  if (panel === 'pnlLUpBut' || panel === 'pnlLDownBut' || panel === 'pnlRUpBut' || panel === 'pnlRDownBut') {
    // The four cursor buttons all call PressUpDown with (side, dir) — side 1 =
    // LEFT, 0 = RIGHT (@0x17de04/@0x17de5e/@0x17deb8/@0x17df12); dir 1 = Up.
    const map = {
      pnlLUpBut: [1, 1], pnlLDownBut: [1, 0], pnlRUpBut: [0, 1], pnlRDownBut: [0, 0],
    };
    const [side, dir] = map[panel];
    // isPressableUpDown @0x17d978: only S2 (s8[0x3d4]==2) is pressable.
    if (view.stage !== 'select') {
      return { view, fx: [{ type: 'note', kind: `insight-updown-inert:${view.stage}` }] };
    }
    return roP5InsightPressUpDown(view, side, dir);
  }
  if (panel === 'pnlPlusBut' || panel === 'pnlInsightBut') {
    // [p5-S06] P5-C27: Plus @0x17da60 / Insight @0x17da00 are LOCAL S2 -> S3
    // legs (sounds 89/90), NOT server-fed. S3 is the YES/NO confirm.
    if (view.stage !== 'select') {
      return { view, fx: [{ type: 'note', kind: `insight-confirm-inert:${view.stage}` }] };
    }
    if (panel === 'pnlInsightBut' && view.phase === 'in') {
      return { view, fx: [{ type: 'note', kind: 'insight-insightbut-hidden' }] };
    }
    const plus = panel === 'pnlPlusBut';
    return {
      view: Object.freeze({ ...view, stage: 'confirm', phase: 'in', answer: null, fx: Object.freeze([]) }),
      fx: [
        { type: 'sound', id: plus ? ROP5_INSIGHT_NATIVE.sounds.plus : ROP5_INSIGHT_NATIVE.sounds.insight },
        { type: 'note', kind: 'insight-confirm', via: plus ? 'PlusBut @0x17da82-94' : 'InsightBut @0x17da22-34' },
      ],
    };
  }
  if (panel === 'pnlYesBut' || panel === 'pnlNoBut') {
    // [p5-S06] P5-C27: YES/NO are reachable only in S3 (their panels are
    // visible only after the S3 intros @0x17d30e). YES @0x17d91c ->
    // PressInsightYes @0x17d900 (word compare) -> S4 + sound 94 + (wrong)
    // SetSwitchEvent(625,1) @0x17d39e + sound 91. NO @0x17d606 -> S2 + sound 92.
    if (!(view.stage === 'confirm' && view.phase === null)) {
      return { view, fx: [{ type: 'note', kind: `insight-yesno-inert:${view.stage}${view.phase ? `:${view.phase}` : ''}` }] };
    }
    const yes = panel === 'pnlYesBut';
    if (!yes) {
      // IS-03: NO -> SetInsightState(2): re-enter select, answer 'no'.
      return {
        view: Object.freeze({ ...view, stage: 'select', phase: 'in', answer: 'no', fx: Object.freeze([]) }),
        fx: [
          { type: 'sound', id: ROP5_INSIGHT_NATIVE.sounds.no },
          { type: 'note', kind: 'insight-answer', yes: false },
        ],
      };
    }
    const correct = roP5InsightVerdict(view);
    const fx = [{ type: 'sound', id: ROP5_INSIGHT_NATIVE.sounds.verdict }];
    if (!correct) {
      fx.push({ type: 'vm-verb', verb: 'setFormSwitchEvent', args: [ROP5_INSIGHT_NATIVE.wrongSwitch, 1] });
    }
    fx.push({ type: 'sound', id: ROP5_INSIGHT_NATIVE.sounds.yes });
    fx.push({ type: 'note', kind: 'insight-answer', yes: true, correct });
    return {
      view: Object.freeze({
        ...view, stage: 'verdict', verdict: correct, phase: 'mot', answer: 'yes', fx: Object.freeze([]),
      }),
      fx,
    };
  }
  if (panel === 'pnlAllTouch') {
    // S0 title tap @0x17c9a4: (0x1c,[0x300]) + (0x1e,[0x310]); its end -> S1.
    // S4 correct-path tap @0x17c9ca: [0x31c] shown -> ChangeMotSpr(0x1f,
    // [0x324]); its end @0x17e3dc -> S6.
    if (view.stage === 'title') {
      if (view.phase === 'out') return { view, fx: [{ type: 'note', kind: 'insight-title-out-pending' }] };
      return {
        view: Object.freeze({ ...view, phase: 'out', fx: Object.freeze([]) }),
        fx: [{ type: 'note', kind: 'insight-title-out', via: 'AllTouch @0x17c9a4: (0x1c,[0x300]) + (0x1e,[0x310])' }],
      };
    }
    if (view.stage === 'verdict' && view.phase === 'wait-tap') {
      return {
        view: Object.freeze({ ...view, phase: 'exit-mot', fx: Object.freeze([]) }),
        fx: [{ type: 'note', kind: 'insight-exit-mot' }],
      };
    }
    return { view, fx: [{ type: 'note', kind: 'insight-alltouch-inert' }] };
  }
  if (panel === 'pnlIntuButL' || panel === 'pnlIntuButR') {
    return {
      view,
      fx: [{ type: 'refusal', reason: `rop5-insight-netlane-refused:${panel} (UseIntuition @0x17dac0 -> NetProcHdr_UseIntuition @0x1831b8, server-fed)` }],
    };
  }
  if (panel === 'pnlInfoBut') return activateInsightInfo(view);
  if (panel === 'pnlLeftTouch' || panel === 'pnlRightTouch') {
    // drag-only columns on native @0x17dfec/@0x17dffc
    return { view, fx: [{ type: 'note', kind: 'insight-column-touch-inert' }] };
  }
  return { view, fx: [{ type: 'refusal', reason: `rop5-insight-unknown-panel:${panel ?? '?'}` }] };
}

function activateInsightInfo(view) {
  if (view.stage !== 'select' || view.intuLatch) {
    return { view, fx: [{ type: 'note', kind: `insight-info-inert:${view.stage}` }] };
  }
  if (view.infoPaused) {
    return { view, fx: [{ type: 'note', kind: 'insight-info-busy' }] };
  }
  return {
    view: Object.freeze({ ...view, infoPaused: true, timerHold: true }),
    fx: [
      { type: 'note', kind: 'insight-info-control', via: '@0x17c136(form,0x24,[0x1d4]) @0x17d9ca ([0x425]=1)' },
      { type: 'sound', id: 0x48 },
    ],
  };
}

function stepInsightInfoHold(view) {
  if (!view.timerHold) return null;
  if (view.infoPaused) {
    return Object.freeze({
      ...view,
      infoPaused: false,
      timerHold: true,
      fx: Object.freeze([{
        type: 'screen',
        screen: 'collection',
        owner: 'insight',
        via: 'GameEvSpInsight::OnSpriteEnd @0x17e420 -> cGameInCollectionMenu::CreateForm @0x12a024',
      }]),
    });
  }
  return view.fx.length ? Object.freeze({ ...view, fx: Object.freeze([]) }) : view;
}

/** Resume Insight after the Collection overlay closes (`Collection::__Exit`). */
export function rop5InsightCollectionClosed(view) {
  if (!view) return { view, fx: Object.freeze([]) };
  const wasHeld = view.timerHold === true || view.infoPaused === true;
  const next = Object.freeze({ ...view, infoPaused: false, timerHold: false, fx: Object.freeze([]) });
  return {
    view: next,
    fx: wasHeld
      ? Object.freeze([{ type: 'note', kind: 'insight-info-collection-closed', via: 'Collection::__Exit @0x129b94' }])
      : Object.freeze([]),
  };
}

function stepInsightVerdictStage(view, s, fx, S) {
  if (s.stage === 'verdict' && view.verdict === true) {
    if (s.phase === 'mot') {
      s.phase = 'wait-tap';
      fx.push({ type: 'sound', id: S.correct }); // [0x320] end @0x17e32e-56
    } else if (s.phase === 'exit-mot') {
      s.stage = 'outro';
      s.phase = null;
      s.countdown = ROP5_INSIGHT_NATIVE.outroFrames; // [0x324] end -> S6
      fx.push({ type: 'sound', id: S.outro });
    }
  } else if (s.stage === 'verdict' && view.verdict === false) {
    if (s.phase === 'mot') {
      s.phase = 'mot2';
      fx.push({ type: 'sound', id: S.wrong }); // [0x32c] end @0x17e374-9c
    } else if (s.phase === 'mot2') {
      s.stage = 'candle';
      s.phase = null;
      s.candles = ((s.candles - 1) << 16) >> 16; // [0x3bc]-- (u16) @0x17d3f8
      fx.push({ type: 'sound', id: S.candle }); // [0x330] end -> S5
    }
  } else if (s.stage === 'candle') {
    if (s.candles > 0) { s.stage = 'select'; s.phase = 'in'; } else { s.stage = 'outro'; s.countdown = ROP5_INSIGHT_NATIVE.outroFrames; fx.push({ type: 'sound', id: S.outro }); }
  } else if (s.stage === 'outro') {
    if (s.countdown > 0) s.countdown -= 1;
    else {
      s.stage = 'done';
      s.done = true;
      const script = view.verdict === true ? view.scripts?.[0] : view.scripts?.[1];
      fx.push({ type: 'candle-writeback', candles: s.candles & 0xffff }); // strb [ev+0x185] @0x17d5b2
      fx.push({ type: 'set-dead' }); // SetDead(1) @0x17d5b6
      fx.push(Number.isInteger(script)
        ? { type: 'vm-verb', verb: 'resolveInsight', args: [script] }
        : { type: 'vm-verb', verb: 'resolveInsight' });
    }
  }
}

function stepInsightLockNudge(s) {
  if (s.stage === 'outro' || s.lock < 0) return;
  let off = 0;
  if (s.lock === 3) off = 4;
  else if (s.lock === 2) off = 2;
  const px = s.lockDir ? off : -off;
  s.nudge = off && s.lockSide ? Object.freeze({ side: s.lockSide, px }) : null;
  s.lock -= 1;
}

function stepInsightMainStage(view, s, fx, S) {
  if (s.fresh) {
    s.fresh = false;
    return;
  }
  if (s.stage === 'title' && s.phase === 'out') {
    s.stage = 'intro';
    s.phase = null;
    fx.push({ type: 'sound', id: S.intro });
    return;
  }
  if (s.stage === 'intro') {
    s.stage = 'select';
    s.phase = 'in';
    return;
  }
  if ((s.stage === 'select' || s.stage === 'confirm') && s.phase === 'in') {
    s.phase = null;
    return;
  }
  stepInsightVerdictStage(view, s, fx, S);
}

function hasInsightTickChanged(view, s, fx) {
  if (fx.length > 0) return true;
  if (s.stage !== view.stage || s.phase !== view.phase || s.candles !== view.candles) return true;
  if (s.countdown !== view.countdown || s.lock !== view.lock || s.fresh !== view.fresh) return true;
  const on = view.nudge;
  if ((on === null) !== (s.nudge === null)) return true;
  return on !== null && s.nudge !== null && (on.side !== s.nudge.side || on.px !== s.nudge.px);
}

/**
 * [p5-S05] P5-C04 one frame of the insight sprite/verdict chain. One call =
 * one frame; each sprite end is one tick (motion lengths are form art,
 * withheld, like the subs end-success convention). Chain (SetInsightState
 * @0x17cf90, OnSpriteEnd @0x17e010, DrawCandle @0x17d650, OnProcess @0x17d8d4):
 *   correct: S4 (mot) -> sound 95 + wait-tap (AllTouch @0x17c9ca) -> exit-mot
 *            -> S6 (countdown 11, sound 97) -> S7 ExitInsight(success).
 *   wrong:   S4 (mot) -> 96 -> mot2 -> 93 + candles-- -> S2 retry (candles > 0)
 *            or S6 (candles == 0) -> S7 ExitInsight(failure).
 */
export function rop5InsightTick(view) {
  const held = stepInsightInfoHold(view);
  if (held) return held;
  const S = ROP5_INSIGHT_NATIVE.sounds;
  const s = {
    stage: view.stage,
    phase: view.phase,
    candles: view.candles,
    countdown: view.countdown,
    done: view.done,
    fresh: view.fresh,
    lock: view.lock,
    lockSide: view.lockSide,
    lockDir: view.lockDir,
    nudge: view.nudge ?? null,
  };
  const fx = [];
  stepInsightLockNudge(s);
  stepInsightMainStage(view, s, fx, S);
  if (!hasInsightTickChanged(view, s, fx)) {
    return view.fx.length ? Object.freeze({ ...view, fx: Object.freeze([]) }) : view;
  }
  return Object.freeze({
    ...view, ...s, fx: Object.freeze(fx),
  });
}
