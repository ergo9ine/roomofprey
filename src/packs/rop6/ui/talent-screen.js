/** Pack-6 (회색도시 2) TALENT UI CLOCK — the Talent form (form 23) and the
 *  EventTalent singleton as the script sees them, tick by tick.
 *
 * [p6-TL] Every address below is the THEATER blob
 * (`libmyst2.theater.5579f076.arm32`, the build the bridge boots); record
 * `.analysis/rop6/audit/TL1-talent-touch.md`. Durations are GUEST TICKS
 * (one ProcessTick / NextCut per tick), read from the shipped sprite sets
 * (`sprite.png/1_<set>.bin`, NextCut @0x24dc44: a cut of duration d spans
 * d+1 ticks and the motion "ends" on the tick that wraps it — every motion
 * reports its end, looping ones included).
 *
 * WHY THIS EXISTS. The script parks every talent op (142/145-154/157) on a
 * Talent-form poll (ScriptPlay::RunOneTickImpl tbh @0x19849e): 142/151/152 ->
 * EventTalent::ProcessStart @0x1ab4f0 (done iff no visible form or state
 * +0x274 > 4); 145/146/147/148/149/150/157/153/154 -> ProcessSpecifyState(n)
 * @0x1ab534 (done iff no visible form or state != n; 154 ANDs 15 and 16 —
 * table entries @0x19853e, legs @0x1988a8-@0x198916). Those states are moved
 * by the FORM's own animations, not by the script: the op142 hold that the
 * port used to stop BY NAME as a "device deadlock" (talent-fresh-hold) is
 * released on the device by the title card: OnConstruct stores 0xFF and tails
 * SetState(0,-1) @0x1ad114; state 0 shows `_sgStart` (Show(1) on a hidden
 * cflUiSpriteGroup runs ChangeState(0) @0x246dfa, whose motion ProcessTick
 * @0x246e14 plays and whose end it reports through OnSpriteEnd with the
 * ended state in [el+0x84] @0x246e3c) -> Start__OnSpriteEnd @0x1acc58 motion 0
 * with EventTalent+4==0 -> SetState(2) @0x1acc74; the motion-1 wrap -> 3
 * @0x1acc9e; the +0x264 countdown -> 4 @0x1ace30; the color-back intro end ->
 * QuitGameStart @0x1acab8 -> SetState(5) @0x1acac2. Likewise the op151
 * retry is NOT a player press: the restart card runs ChangeGauge @0x1ac2cc
 * (a spent stage), EndTitleGaugeChange @0x1acbcc (ET+5 -= 1 @0x1acbea,
 * SetState(2)), the _sgRestart wrap -> 3, the countdown -> 4 and
 * QuitGameStart, which fires [form+0x2ec] @0x1acad8.
 *
 * WHAT THE PLAYER DOES: answers each op145 question with the TRUE (Yes, 0) or
 * LIE (No, 1) button (SelectTrueLieBut @0x1ac1f8, gated on the timer panel
 * @0x1ac1fc-@0x1ac204); a question left unanswered for the whole countdown
 * answers 2 by itself (SetTimerTime(<=0) -> InitTimer + SelectTrueLieBut(2)
 * @0x1ac388-@0x1ac396) — the THIRD leg of the op145 triple. The fire is
 * QuitSelectState @0x1acb00: GetSelectScpNum(answer) @0x1ab45c ([ET+0x38+
 * 4*answer]) -> Event::RunEventScript(scp,0) @0x1acb24 -> SetState(5).
 *
 * First-use tutorial popups (Tutorial::Run 15 @0x1ace8c / 16 @0x1ac99a) emit
 * explicit `tutorial: 15 | 16` triggers and feed the `eventPaused` gate
 * (`opts.tutorialPause`, `dismissTutorial()`) for host Form-36 overlay wiring.
 * Refused by name: the replay skip button (shown iff the line's voice was
 * heard before, [ET+0x28]) and EFont paging of an over-long line. A talent
 * op that finds NO visible form refuses `rop6-talent-no-form` (the device
 * calls Talent::SetState on NULL — ROP6_TALENT_NO_FORM_SITES); the loop
 * stops on it by name.
 *
 * THE CANCEL PAUSE [P6-C05]. ActionCancelBut @0x1ad750 = PauseTextAndVoice(1)
 * (bl @0x1ad756) + CommonPop::ShowPopup_Restart (bl @0x1ad776; the popup is
 * the HOST's). Two separate native gates follow, and nothing else:
 *  - gClEFont+0x3b (pauseTextAndVoice()/popCloseCB(), a latch; gClEFont is
 *    process-global): read ONLY by EFont::DrawTypingString (ldrb @0x1e52c4,
 *    cbnz @0x1e52c8 skips the typed-pixel advance @0x1e52cc-@0x1e52ce), so
 *    the 'type' phase holds;
 *  - GameUtilUtil::IsInGameEventPause @0x1e6038 (tick({eventPaused}): a
 *    visible form 0x11 @0x1e6054 or form 3 @0x1e6072, or a live Tutorial
 *    @0x1e6084) holds _cusAfterCheck's s8 window k (@0x1acd88), the s6/s8
 *    completed-line tail (@0x1acde8) and the s10 attack counter (@0x1ace3c);
 *    DrawBackRect's state-0/3 counter (@0x1ab73e); DrawMono's fades
 *    (@0x1ac85e); and every DrawEventSprite clock (the question ring,
 *    DrawTimer @0x1ac3d2, and the STOP act, DrawTalkStopAct @0x1aca54)
 *    through DrawSprite's advance flag (bl @0x1f43ea, r5=0 @0x1f43f6).
 * The form's cflUiSpriteGroup motions (the cards, _sgText, the answer pair,
 * _sgColorBack, _sgCancelBut) never ask (ProcessTick @0x246e14 -> NextCut
 * @0x246e30) and run on, sprite-end legs included (a pair outro still fires
 * QuitSelectState; the loop holds the script, not the fire).
 *
 * THE TALK-STOP (op147, state 8) IS a player input: while the stop window
 * is open ([ET+0x30] <= k < [ET+0x32], ShowTalkStopEff(1) @0x1abd10) a swipe
 * over 99 px on the full-screen _pnlTAll (@0x1acedc) runs the STOP act, whose
 * end fires the stop script [ET+0x34] (QuitTalkStopState(1) @0x1ac9cc) — the
 * way through the 26/68 belts, whose TRUE/LIE legs all fail at 26440/68430.
 */

import { applyRoP6Patch, resolveRoP6PatchPolicy } from '../core/patches/policy.js';

const policyOf = (opts) => (
  opts && (opts.patchPolicy != null || typeof opts.patchMode === 'string' || typeof opts.search === 'string')
    ? resolveRoP6PatchPolicy(opts)
    : null
);

/** Tick durations (guest ticks) with their byte sources. */
export const ROP6_TALENT_UI_TICKS = Object.freeze({
  START_IN: 78, // set 144 data 10 (_sgStart state 0 @form rec+0x14): 27x(1+1) + (23+1)
  START_IDLE: 36, // set 144 data 9 (state 1 loop, 18x(1+1)) — first wrap with state 2 -> SetState(3) @0x1acc98
  BACKRECT: 8, // SetState(3) +0x264=8 @0x1ac67a; DrawBackRect -1/tick @0x1ab7d4; cusAfterCheck s3 <=0 -> SetState(4) @0x1ace30
  COLORBACK_IN: 9, // set 137 data 1 (_sgColorBack state 0) -> _sgColorBack__OnSpriteEnd m0 -> QuitGameStart @0x1acaf6
  GAUGE_WAIT: 9, // state 0: DrawBackRect +0x264 +1/tick capped 8 @0x1ab7c8; cusAfterCheck s0 >7 -> ChangeGauge @0x1ace6e
  GAUGE_CHG: 16, // set 143 data 6 (_sprTitleGaugeChg*, rec+0x14 8f 00 06 00) -> EndTitleGaugeChange @0x1acbcc
  RESTART_IN: 100, // set 144 data 13 (_sgRestart state 0): 22x(1+1) + (55+1)
  RESTART_IDLE: 36, // set 144 data 12 (state 1 loop) — wrap with state 2 -> SetState(3)
  SUCCESS_IN: 100, // set 144 data 19 (_sgSuccess state 0): 50x(1+1)
  SUCCESS_IDLE: 35, // set 144 data 18 — _sgSuccess__OnSpriteEnd m1 -> ChangeState(2) @0x1acd06
  SUCCESS_OUT: 20, // set 144 data 20 — m2 -> Start__OnSpriteEnd -> mode 2 -> SetState(19) @0x1acc8c -> SetDead
  TEXT_IN: 9, // set 141 data 1 (_sgText state 0) -> _sgText__OnSpriteEnd m0: Show(_pnlText)+PlayVoice @0x1acbae
  TEXT_OUT: 10, // set 141 data 2 (_sgText state 2) -> _sgText__OnSpriteEnd m2 -> SetState(5) @0x1acba6
  TALK_TAIL: 20, // SetTalk passes 0x14 @0x1ad6ca -> [ET+0x1e] @0x1ab262; cusAfterCheck s6 +0x26c >= [ET+0x1e] @0x1acdfe
  TALK_DEFAULT: 10, // SetTalk: display ticks <= 0 -> 10 @0x1ad6c0
  BUTTON_IN: 9, // sets 146/147/245/246 data 1 (answer pair state 0) -> SpriteEndYesBut m0 -> Show(_pnlLimitTime) @0x1abdc8
  BUTTON_OUT: 10, // data 2 (state 2 after SelectTrueLieBut) -> SpriteEndYesBut m2 -> SendPingPongNetwork(0x31) @0x1aba7e
  TIMER_RING: 30, // set 145 data 0 (timer ring) — DrawTimer IsEnd -> SetTimerTime(n-1) @0x1ac402-@0x1ac410
  ATTACK: 11, // SetState(10) +0x264=10 @0x1ac540; cusAfterCheck s10 -1/tick, <0 -> SetState(5) @0x1ace5e
  MONO_FADE: 9, // SetMonoState st1/st3 counter 9 @0x1ac162/@0x1ac132; DrawMono -1/tick, settled -> SetState(5) @0x1ac952
  CANCEL_OUT: 10, // set 142 data 2 (_sgCancelBut state 2) -> _sgCancelBut__OnSpriteEnd m2: 15 -> 18 @0x1acb72, else 19 @0x1acb64
  COLORBACK_OUT: 10, // set 137 data 2 (state-15/17 close leg ChangeState(2) @0x1ac738) -> ProcessTick hides it
  STOP_ACT: 28, // set 152 data 0 (SetTalkStopAct SetSprite(&+0x284, 0x98, 0) @0x1abcea) -> DrawTalkStopAct IsEnd @0x1aca5c
});

/** Guest tick rate the voice length is scaled by (SetTalk: len*rate/1000
 *  @0x1ad6a0-@0x1ad6aa, rate = gp_TarSystem vtbl+0x1c @0x1ad688 — the host
 *  rate, 30 Hz on the bridge). */
export const ROP6_TALENT_TICK_RATE = 30;

const POLL_STATE = Object.freeze({ 145: 7, 146: 6, 147: 8, 148: 10, 149: 11, 150: 12, 153: 17, 157: 9 });

/** A talent op with NO visible Talent form. Every EventTalent op handler
 *  (the sole callee of its op's case in GameScript::SetThreadFunc; the bl in
 *  brackets) scans the form list for the first visible form 23 (flags &
 *  0x1800000 clear, id 0x17 — e.g. @0x1ad388-@0x1ad39e) and calls
 *  Talent::SetState on the result with NO null test; SetState's first read
 *  is `ldrsb.w r3,[r0,#0x274]` @0x1ac42c. With no form the device has no
 *  defined continuation, so the clock refuses the op BY NAME and the loop
 *  stops on it (never a released park). Only RestartTalent's no-stage leg
 *  (+5 == 0 @0x1ad3ce-@0x1ad3d4 -> RunEventScript([+0xc]) @0x1ad434) reads
 *  no form. */
export const ROP6_TALENT_NO_FORM = 'rop6-talent-no-form';
export const ROP6_TALENT_NO_FORM_SITES = Object.freeze({
  145: 'EventTalent::SetSelect @0x1ad5e8 [bl @0x199c3a]: Talent::SetSelect(NULL) @0x1ad624 (reads [this+0x144|0x108] @0x1ac31e/@0x1ac330), SetState(NULL,7) @0x1ad630',
  146: 'EventTalent::SetTalk @0x1ad644 [bl @0x19a276]: b.w SetState(NULL,6) @0x1ad706',
  147: 'EventTalent::SetTalkStop @0x1ad558 [bl @0x19a32a]: SetState(NULL,8) @0x1ad5c2',
  148: 'EventTalent::SetTalkAttack @0x1ad504 [bl @0x19bebe]: SetState(NULL,10) @0x1ad534',
  149: 'EventTalent::SetTalkMono @0x1ad448 [bl @0x19a370]: b.w SetState(NULL,11) @0x1ad488',
  150: 'EventTalent::SetTalkMono @0x1ad448 [bl @0x19bed4]: b.w SetState(NULL,12) @0x1ad488',
  151: 'EventTalent::RestartTalent @0x1ad3cc [bl @0x19be56] (stages left): str [NULL+0x2ec] @0x1ad404, SetState(NULL,0) @0x1ad40e',
  152: 'EventTalent::SuccessTalent @0x1ad370 [bl @0x19be2c]: SetState(NULL,0) @0x1ad3a6',
  153: 'EventTalent::SetTalentSetDead @0x1ad4cc [bl @0x19beb0]: b.w SetState(NULL,17) @0x1ad4fa',
  154: 'EventTalent::SetTalentOnlyUIClose @0x1ad490 [bl @0x19bea2]: b.w SetState(NULL,15|16) @0x1ad4c4',
  157: 'EventTalent::SetTalkClose @0x1ad718 [bl @0x19b75a]: b.w SetState(NULL,9) @0x1ad746',
});

/** SET_08 tutorial rows triggered inside Talent (form 23):
 *  - 15: @T 0x1ace8c — _cusAfterCheck when ET+0x18 != 0 (talk box open in s6/s8)
 *  - 16: @T 0x1ac99a — DrawMono when mono slot 0 finishes fade-in (st 1 -> 2) */
export const ROP6_TALENT_TUTORIAL_SPECS = Object.freeze({
  15: Object.freeze({
    id: 15,
    formId: 36,
    switchId: 14,
    steps: Object.freeze([495, 3]),
    doneState: 2,
    addr: 0x1ace8c,
  }),
  16: Object.freeze({
    id: 16,
    formId: 36,
    switchId: 15,
    steps: Object.freeze([496, 1]),
    doneState: 2,
    addr: 0x1ac99a,
  }),
});

/**
 * @param {{
 *   voiceMs?: (voice:number)=>number|null,
 *   rate?: number,
 *   tutorialPause?: boolean,
 *   canShowTutorial?: (id:15|16, spec:object)=>boolean,
 * }} opts
 *   voiceMs = the SOUND sheet length (SET_01 row `voice` u32@+0x14 in ms —
 *   [[GameUtilXls]+4] + voice*24 + 0x14 @0x1ad662-@0x1ad678).
 */
export function createRoP6TalentUi(opts = {}) {
  const T = ROP6_TALENT_UI_TICKS;
  const patchPolicy = policyOf(opts);
  const rate = Number.isInteger(opts.rate) && opts.rate > 0 ? opts.rate : ROP6_TALENT_TICK_RATE;
  const voiceMs = typeof opts.voiceMs === 'function' ? opts.voiceMs : () => null;
  const tutorialPause = opts.tutorialPause === true;
  const canShowTutorial = typeof opts.canShowTutorial === 'function' ? opts.canShowTutorial : () => true;
  const s = {
    alive: false, // a visible Talent form exists (ProcessStart's scan @0x1ab4f8-@0x1ab516)
    state: -1, // form +0x274 (s8); -1 = no form
    mode: 0, // EventTalent+4: 0 start / 1 restart / 2 success
    stages: 5, // EventTalent+5 (StartTalent @0x1adc4c)
    label: null, // EventTalent+0x60 (op142/op152 label run)
    retry: -1, // [form+0x2ec] (op151 @0x1ad404; one-shot clear @0x1acae0)
    stageOut: -1, // EventTalent+0xc (op142 u32@16): RestartTalent's no-stage leg @0x1ad426-@0x1ad434
    beat: 0, // heartbeat level (SetHeartBeat)
    colorBack: false, // _sgColorBack shown
    colorBackOutT: 0, // its state-2 outro (close legs) — hidden at the end
    cancel: false, // _sgCancelBut shown
    gauge: false, // in-talk gauge shown (SetGauge(1) at state 4)
    card: null, // { kind:'start'|'restart'|'success', t, phase }
    box: 'hidden', // _sgText: hidden | in | open | out
    talk: null, // { char, voice, text, dur, close, phase, t, total }
    select: null, // { pair, timer, T, L, X, phase, t, digit, ring, answer }
    monos: [0, 1, 2, 3].map(() => ({ st: 0, counter: 0, text: null })),
    attackT: 0,
    closing: null, // { kind:'ui'|'dead', t }
    answered: 0,
    tick: 0,
    entry: null, // { block, defOffset } the op142 that opened this form (port bookkeeping for a resume — handoff H-TL7; the device saves no script position)
    fontPause: false, // [P6-C05] gClEFont+0x3b (THE CANCEL PAUSE): set by pauseTextAndVoice/tutorialPause, cleared by popCloseCB/dismissTutorial
    tutorial: null, // 15 | 16 when active/pending tutorial trigger is emitted (@T 0x1ace8c / 0x1ac99a)
    tutorialPaused: false, // true while tutorial waits for dismissTutorial() when opts.tutorialPause
    externalEventPaused: false, // host IsInGameEventPause latch via setEventPaused()
    lastTickEventPaused: false, // opts.eventPaused from the most recent tick()
    tut15: false, // per-form Tutorial 15 one-shot latch
    tut16: false, // per-form Tutorial 16 one-shot latch
  };
  const log = [];
  const note = (e) => { log.push({ tick: s.tick, ...e }); if (log.length > 64) log.shift(); };
  const setState = (n) => { s.state = n; };
  const isEventPaused = (tickEv = s.lastTickEventPaused) => !!(tickEv || s.externalEventPaused || s.tutorialPaused);
  const resetFormTutorials = () => {
    s.tutorial = null;
    s.tutorialPaused = false;
    s.tut15 = false;
    s.tut16 = false;
  };
  const triggerTutorial = (id) => {
    const spec = ROP6_TALENT_TUTORIAL_SPECS[id];
    const flagKey = id === 15 ? 'tut15' : 'tut16';
    if (!spec || s[flagKey]) return false;
    s[flagKey] = true;
    if (!canShowTutorial(id, spec)) return false;
    s.tutorial = id;
    if (tutorialPause) {
      s.tutorialPaused = true;
      s.fontPause = true;
    }
    note({ k: 'tutorial', id, switchId: spec.switchId });
    return true;
  };
  const maybeTalkTutorial = () => {
    if ((s.state === 6 || s.state === 8) && s.box === 'open') triggerTutorial(15);
  };
  const quitGameStart = (fires) => { // @0x1acab8: SetState(5) then the guarded retry fire + one-shot clear
    setState(5);
    s.card = null;
    if (s.retry !== -1) { fires.push({ fire: s.retry, why: 'retry' }); s.retry = -1; }
  };
  const talkTicks = (voice, a4) => {
    let lr = a4 | 0; // [sp+0x30] a4 (u16@20 sxth) @0x1ad654
    if (Number.isInteger(voice) && voice >= 0) {
      const ms = voiceMs(voice);
      if (Number.isFinite(ms) && ms > 0) lr = Math.trunc((ms * rate) / 1000); // smull /1000 @0x1ad6a4-@0x1ad6aa
    }
    return lr <= 0 ? T.TALK_DEFAULT : lr; // @0x1ad6ba-@0x1ad6c0
  };

  const api = {
    /** op142 StartTalent @0x1adc24: +4=0, +5=5, +0x60 label, +8/+0xc/+0x10;
     *  a visible form returns early (no SetState) @0x1adc88; else
     *  ManageShowForm -> OnConstruct -> SetState(0) (the title card). */
    start({ label = null, beat = 0, a4 = -1, entry = null } = {}) {
      s.mode = 0;
      s.stages = 5;
      s.label = label;
      s.beat = beat | 0;
      s.stageOut = a4 | 0;
      if (s.alive) { note({ k: 'start', reuse: true, state: s.state }); return { reuse: true }; }
      s.alive = true;
      s.entry = entry && Number.isInteger(entry.block) ? { block: entry.block, defOffset: entry.defOffset | 0 } : null;
      s.colorBack = false;
      s.cancel = false;
      s.gauge = false;
      s.box = 'hidden';
      s.talk = null;
      s.select = null;
      s.retry = -1; // OnConstruct str -1,[+0x2ec] @0x1ad0f0
      resetFormTutorials();
      for (const m of s.monos) { m.st = 0; m.counter = 0; m.text = null; }
      setState(0);
      s.card = { kind: 'start', phase: 'in', t: 0 };
      note({ k: 'start', fresh: true });
      return { fresh: true };
    },
    /** op146 SetTalk @0x1ad644 -> SetState(6); op147 SetTalkStop @0x1ad558 ->
     *  SetState(8) with the stop window [ET+0x30]/[ET+0x32] and the stop
     *  script [ET+0x34] (@0x1ad590-@0x1ad598). */
    talk({ char = -1, voice = -1, text = '', a4 = -1, close = false, op = 146, win0 = 0, win1 = 0, stop = -1 } = {}) {
      if (!s.alive) return { refused: ROP6_TALENT_NO_FORM };
      // op147 SetTalkStop hands a4 to SetTalkDef as the duration directly
      // (@0x1ad560/@0x1ad57a — no voice lookup); op146 derives it.
      const dur = op === 147 ? (a4 > 0 ? a4 : T.TALK_DEFAULT) : talkTicks(voice, a4);
      const open = s.box === 'open';
      s.talk = {
        op, char: char | 0, voice: voice | 0, text: String(text ?? ''), dur, close: !!close, phase: open ? 'type' : 'in', t: 0,
        stop: op === 147 ? { w0: win0 | 0, w1: win1 | 0, scp: stop | 0, k: 0, armed: false, act: 0, swiped: false } : null,
      };
      if (!open) s.box = 'in';
      setState(op === 147 ? 8 : 6);
      return { dur };
    },
    /** The player's swipe on the live form in state 8 — _pnlTAll__OnKeypress
     *  @0x1acedc: only while ShowTalkStopEff(1) armed [+0x276] (@0x1acef4) and
     *  the finger left its press point by more than 99 px on either axis
     *  (@0x1acf38-@0x1acf48 / @0x1acfaa-@0x1acfba) -> StopVoice +
     *  SetInputTypingSkip + SetTalkStopAct @0x1abcc0 (the STOP act). */
    swipe(dx, dy) {
      const tk = s.talk;
      const st = tk && tk.stop;
      if (!st || s.state !== 8) return { status: 'ignored', why: 'no-talk-stop' };
      if (st.act > 0
          && applyRoP6Patch(patchPolicy, 'ROP6-B19', 'ui/talent-screen.swipeDoubleTrigger', { act: st.act })) {
        return { status: 'ignored', why: 'act-running' };
      }
      if (!st.armed) return { status: 'ignored', why: 'window-closed' };
      if (!(Math.abs(dx) > 99 || Math.abs(dy) > 99)) return { status: 'ignored', why: 'under-99px' };
      st.act = T.STOP_ACT; // [+0x277]=1 @0x1abcca; set 152 data 0 at +0x284 @0x1abcea
      st.swiped = true;
      if (applyRoP6Patch(patchPolicy, 'ROP6-B19', 'ui/talent-screen.setTalkStopAct', { act: st.act })) {
        st.armed = false;
      }
      tk.typed = true; // SetInputTypingSkip(1) @0x1acf5a: the line shows whole
      note({ k: 'talk-stop' });
      return { status: 'stopped' };
    },
    /** op145 SetSelect @0x1ad5e8: triple +0x38/+0x3c/+0x40, Talent::SetSelect(pair)
     *  @0x1ac31c, SetState(7), SetTimerTime(timer) @0x1ac344. */
    select({ pair = 0, timer = 9, T: tS = -1, L: lS = -1, X: xS = -1 } = {}) {
      if (!s.alive) return { refused: ROP6_TALENT_NO_FORM };
      s.select = { pair: pair ? 1 : 0, timer: timer | 0, T: tS | 0, L: lS | 0, X: xS | 0, phase: 'in', t: 0, digit: timer | 0, ring: 0, answer: null };
      setState(7);
      return { armed: true };
    },
    /** The player's TRUE (0) / LIE (1) press — SelectTrueLieBut @0x1ac1f8. */
    press(answer) {
      const q = s.select;
      if (!q || s.state !== 7) return { status: 'ignored', why: 'no-open-question' };
      if (q.phase !== 'open') return { status: 'ignored', why: `timer-panel-hidden:${q.phase}` }; // @0x1ac1fc-@0x1ac204
      if (answer !== 0 && answer !== 1) return { status: 'ignored', why: 'bad-answer' };
      q.answer = answer;
      q.phase = 'out';
      q.t = 0;
      for (const m of s.monos) if (m.st > 0) { m.st = 3; m.counter = T.MONO_FADE; } // CloseAllMono @0x1ac240
      note({ k: 'press', answer });
      return { status: 'pressed', answer };
    },
    /** op148 SetTalkAttack @0x1ad504 -> SetState(10). */
    attack() { if (!s.alive) return { refused: ROP6_TALENT_NO_FORM }; s.attackT = T.ATTACK; setState(10); return {}; },
    /** op149 (show) / op150 (close) SetTalkMono @0x1ad448 -> SetState(11|12, pos). */
    mono(pos, text) {
      if (!s.alive) return { refused: ROP6_TALENT_NO_FORM };
      const m = s.monos[pos & 3];
      m.st = 1; m.counter = T.MONO_FADE; m.text = String(text ?? '');
      setState(11);
      return {};
    },
    monoClose(pos) {
      if (!s.alive) return { refused: ROP6_TALENT_NO_FORM };
      const m = s.monos[pos & 3];
      m.st = 3; m.counter = T.MONO_FADE; // SetMonoState(pos,3) @0x1ac130
      setState(12);
      return {};
    },
    /** op154 SetTalentOnlyUIClose @0x1ad490 -> SetState(b ? 15 : 16). */
    uiClose(b = 1) {
      if (!s.alive) return { refused: ROP6_TALENT_NO_FORM };
      closeLeg();
      const target = b ? 15 : 16;
      setState(target);
      if (!s.cancel
          && applyRoP6Patch(patchPolicy, 'ROP6-B19', 'ui/talent-screen.uiCloseCancelHidden', { target })) {
        s.closing = null;
        if (target === 15) { setState(18); return { stuck: false }; }
        setState(19);
        die();
        return { stuck: false, dead: true };
      }
      s.closing = s.cancel ? { kind: 'ui', t: 0 } : null; // hidden cancel: no sprite end ever moves 15 (device holds)
      return { stuck: !s.cancel };
    },
    /** op153 SetTalentSetDead @0x1ad4cc -> SetState(17): cancel shown -> close
     *  + its outro -> 19 -> SetDead; hidden -> SetDead now @0x1ac4be-@0x1ac4ca.
     *  No form: SetState(NULL,17) @0x1ad4fa — refused like every other op. */
    setDead() {
      if (!s.alive) return { refused: ROP6_TALENT_NO_FORM };
      if (!s.cancel) { die(); return { dead: true }; }
      closeLeg();
      setState(17);
      s.closing = { kind: 'dead', t: 0 };
      return {};
    },
    /** op151 RestartTalent @0x1ad3cc: +5 == 0 -> RunEventScript(+0xc) only;
     *  else +0x10/+4=1/[form+0x2ec]=retry, SetState(0) (the restart card). */
    restart(retry) {
      if (s.stages <= 0) { note({ k: 'restart-out', stageOut: s.stageOut }); return { fire: s.stageOut, why: 'stages-out' }; }
      if (!s.alive) return { refused: ROP6_TALENT_NO_FORM };
      s.mode = 1;
      s.retry = retry | 0;
      setState(0);
      s.card = { kind: 'restart', phase: 'in', t: 0, gauge: 'wait', gt: 0, st2: false };
      note({ k: 'restart', retry: retry | 0, stages: s.stages });
      return {};
    },
    /** op152 SuccessTalent @0x1ad370: +0x60 label, +4=2, SetState(0) (the success card). */
    success(label = null) {
      if (!s.alive) return { refused: ROP6_TALENT_NO_FORM };
      s.label = label ?? s.label;
      s.mode = 2;
      setState(0);
      s.card = { kind: 'success', phase: 'in', t: 0 };
      return {};
    },
    /** op157 SetTalkClose @0x1ad718 -> SetState(9): HideTextUI; the text outro end -> 5.
     *  No form: SetState(NULL,9) @0x1ad746 — refused. */
    talkClose() {
      if (!s.alive) return { refused: ROP6_TALENT_NO_FORM };
      setState(9);
      // a hidden box plays no outro, so no sprite end ever leaves state 9 (0 shipped op157)
      if (s.box === 'open' || s.box === 'in') { s.box = 'out'; s.talk = s.talk ? { ...s.talk, phase: 'out', t: 0, close: true } : { phase: 'out', t: 0, close: true, text: '' }; }
      return {};
    },
    heartbeat(level) { s.beat = level | 0; },
    /** [P6-C05] Talent::PauseTextAndVoice(1) @0x1abbac, ActionCancelBut's first call (bl @0x1ad756):
     *  strb 1,[gClEFont,#0x3b] @0x1abbb8; b != 0 -> StopVoice (b.w @0x1abbcc -> @0x1abb80): ChStopSound(2,0)
     *  @0x1abb8e and [ET+0x24] = -1 @0x1abb9e. The model owns no audio: it returns {stopVoice:true} and the
     *  caller stops channel 2. No live form = no cancel twin to press. */
    pauseTextAndVoice() {
      if (!s.alive) return { refused: 'rop6-talent-cancel-no-form' };
      s.fontPause = true;
      if (s.talk) s.talk.voice = -1; // [ET+0x24] = -1: PlayVoice @0x1abb30 stays silent (adds r0,r2,#1; beq @0x1abb3e-@0x1abb40) until SetTalkDef stores a new voice (@0x1ab268)
      note({ k: 'pause-text' });
      return { stopVoice: true };
    },
    /** [P6-C05] Talent::PopCloseCB @0x1ab094, the restart popup's close callback (CommonPop::_sgPopBack__OnSpriteEnd
     *  motion-2 leg @0x1e0278/@0x1e0288, the same call that SetDeads the popup @0x1e029c): strb 0,[gClEFont,#0x3b]
     *  @0x1ab09e; bx lr @0x1ab0a2. No voice restart, no state change, no form needed (static callback). */
    popCloseCB() {
      s.fontPause = false;
      note({ k: 'pop-close' });
      return {};
    },
    /** The script poll for the parked talent op (true = the park releases). */
    pollDone(op) {
      if (!s.alive) return true;
      if (op === 142 || op === 151 || op === 152) return s.state > 4; // ProcessStart @0x1ab518-@0x1ab522
      if (op === 154) return s.state !== 15 && s.state !== 16; // @0x1988c0-@0x1988e2
      const want = POLL_STATE[op];
      return want === undefined ? true : s.state !== want; // ProcessSpecifyState @0x1ab55e-@0x1ab566
    },
    /** One guest tick. Returns the fires this tick produced:
     *  [{ fire: relativeScp, why: 'answer'|'timeout'|'retry' }].
     *  [P6-C05] opts.eventPaused = GameUtilUtil::IsInGameEventPause @0x1e6038 for this frame (the host's
     *  predicate, see THE CANCEL PAUSE); absent or false = the unpaused tick every existing caller runs. */
    tick(opts) {
      const tickEv = !!(opts && opts.eventPaused === true);
      s.lastTickEventPaused = tickEv;
      s.tick += 1;
      const fires = [];
      if (!s.alive) return fires;
      stepCard(fires, isEventPaused(tickEv));
      maybeTalkTutorial();
      stepTalk(fires, isEventPaused(tickEv));
      maybeTalkTutorial();
      stepSelect(fires, isEventPaused(tickEv));
      // _cusAfterCheck s10 @0x1ace36: bl IsInGameEventPause @0x1ace3c, cbnz @0x1ace44 skips the -1 (@0x1ace46-@0x1ace48)
      if (s.state === 10 && !isEventPaused(tickEv)) { s.attackT -= 1; if (s.attackT < 0) { s.attackT = 0; setState(5); } }
      stepMonos(isEventPaused(tickEv));
      stepClosing();
      return fires;
    },
    /** @T TutorialCloseCB @0x1abb64: clear Form-36 tutorial gate and EFont pause without wiping voice. */
    dismissTutorial() {
      if (s.tutorial === null) return { dismissed: false, id: null, switchId: null, resumeVoice: false };
      const id = s.tutorial;
      const spec = ROP6_TALENT_TUTORIAL_SPECS[id] || null;
      s.tutorial = null;
      s.tutorialPaused = false;
      s.fontPause = false;
      const resumeVoice = !!(s.talk && Number.isInteger(s.talk.voice) && s.talk.voice >= 0);
      note({ k: 'tutorial-dismiss', id, switchId: spec ? spec.switchId : null, resumeVoice });
      return {
        dismissed: true,
        id,
        switchId: spec ? spec.switchId : null,
        resumeVoice,
      };
    },
    /** Set or clear host IsInGameEventPause latch (e.g. Form-36 overlay open/closed). */
    setEventPaused(paused) {
      s.externalEventPaused = paused === true;
      return s.externalEventPaused;
    },
    state: () => ({
      alive: s.alive,
      state: s.state,
      mode: s.mode,
      stages: s.stages,
      retry: s.retry,
      tick: s.tick,
      answered: s.answered,
      entry: s.entry,
      fontPaused: s.fontPause,
      eventPaused: isEventPaused(),
      tutorial: s.tutorial,
      tutorialSpec: ROP6_TALENT_TUTORIAL_SPECS[s.tutorial] || null,
    }),
    view() {
      const q = s.select;
      const tk = s.talk;
      return {
        alive: s.alive,
        state: s.state,
        mode: s.mode,
        stages: s.stages,
        entry: s.entry,
        label: s.label,
        beat: s.beat,
        card: s.card ? { kind: s.card.kind, phase: s.card.phase } : null,
        dark: s.colorBack,
        gauge: s.gauge ? s.stages : null,
        cancel: s.cancel,
        box: s.box,
        talk: tk && s.box !== 'hidden' ? {
          char: tk.char,
          text: tk.text,
          shown: tk.typed ? tk.text.length : (tk.phase === 'type' ? Math.min(tk.text.length, Math.ceil((tk.text.length * tk.t) / Math.max(1, tk.dur))) : (tk.phase === 'in' ? 0 : tk.text.length)),
          phase: tk.phase,
          stop: tk.stop ? { armed: tk.stop.armed, act: tk.stop.act > 0, k: tk.stop.k } : null, // [+0x276] / [+0x277] / [+0x264]
        } : null,
        monos: s.monos.map((m, i) => (m.st > 0 ? { pos: i, text: m.text, alpha: m.st === 1 ? 100 - 10 * m.counter : (m.st === 3 ? m.counter * 10 : 100) } : null)).filter(Boolean),
        select: q ? { pair: q.pair, phase: q.phase, digit: q.digit, ring: q.ring, timer: q.timer, answer: q.answer } : null,
        attack: s.state === 10,
        fontPaused: s.fontPause,
        eventPaused: isEventPaused(),
        tutorial: s.tutorial,
        tutorialSpec: ROP6_TALENT_TUTORIAL_SPECS[s.tutorial] || null,
        log: log.slice(-8),
      };
    },
  };

  function closeLeg() { // SetState 15/17 leg @0x1ac4e8: HideTextUI + gauge/shadow off + outros
    if (s.box === 'open' || s.box === 'in') s.box = 'out';
    s.talk = s.talk ? { ...s.talk, phase: 'closed', t: 0 } : null;
    s.gauge = false;
    for (const m of s.monos) if (m.st > 0) { m.st = 3; m.counter = T.MONO_FADE; }
    if (s.colorBack) s.colorBackOutT = T.COLORBACK_OUT;
  }
  function die() { // cflUiForm::SetDead @0x248c74 (s19 @0x1ac4be-@0x1ac4ca)
    s.alive = false;
    setState(-1);
    s.card = null;
    s.select = null;
    s.talk = null;
    s.box = 'hidden';
    s.colorBack = false;
    s.cancel = false;
    s.gauge = false;
    s.closing = null;
    s.entry = null;
    resetFormTutorials();
    for (const m of s.monos) { m.st = 0; m.counter = 0; m.text = null; }
  }
  function toState4(fires) { // SetState(4) leg @0x1ac61a: gauge+shadow on; color back shown -> QuitGameStart now
    setState(4);
    s.gauge = true;
    if (s.colorBack) { quitGameStart(fires); return; }
    s.colorBack = true; // Show(_pnlBlackBack/_sgColorBack/_sgCancelBut) @0x1ac64c-@0x1ac66e
    s.cancel = true;
    s.card.phase = 'colorback';
    s.card.t = 0;
  }
  function stepCard(fires, ev) {
    const c = s.card;
    if (!c) return;
    // [P6-C05] 'backrect' is DrawBackRect's state-3 -1/tick (@0x1ab7d4), held while IsInGameEventPause (bl @0x1ab73e;
    // the paused leg @0x1ab748-@0x1ab76a only clamps); every other card phase is a sprite-group motion and runs on.
    if (!(ev && c.phase === 'backrect')) c.t += 1;
    if (c.kind === 'start') {
      if (c.phase === 'in' && c.t >= T.START_IN) { setState(2); c.phase = 'idle'; c.t = 0; } // @0x1acc74
      else if (c.phase === 'idle' && c.t >= T.START_IDLE) { setState(3); c.phase = 'backrect'; c.t = 0; } // @0x1acc9e
      else if (c.phase === 'backrect' && c.t >= T.BACKRECT) toState4(fires); // @0x1ace30
      else if (c.phase === 'colorback' && c.t >= T.COLORBACK_IN) quitGameStart(fires); // @0x1acaf6
      return;
    }
    if (c.kind === 'restart') {
      // the gauge lane (state 0): +0x264 reaches 8 -> ChangeGauge -> the chg
      // sprite end -> EndTitleGaugeChange (ET+5 -= 1, SetState(2)).
      // [P6-C05] 'wait' is DrawBackRect's state-0 +1/tick (@0x1ab7c8), held while paused; 'chg' is the _sprTitleGaugeChg sprite and runs.
      if (c.gauge === 'wait') { if (!ev) { c.gt += 1; if (c.gt >= T.GAUGE_WAIT) { c.gauge = 'chg'; c.gt = 0; } } }
      else if (c.gauge === 'chg') { c.gt += 1; if (c.gt >= T.GAUGE_CHG) { c.gauge = 'done'; s.stages = Math.max(0, s.stages - 1); if (s.state === 0) setState(2); } }
      if (c.phase === 'in' && c.t >= T.RESTART_IN) { c.phase = 'idle'; c.t = 0; } // m13 end: Start__OnSpriteEnd m0, mode 1 -> nothing
      else if (c.phase === 'idle' && c.t >= T.RESTART_IDLE) { c.t = 0; if (s.state === 2) { setState(3); c.phase = 'backrect'; } } // each m12 wrap
      else if (c.phase === 'backrect' && c.t >= T.BACKRECT) toState4(fires);
      else if (c.phase === 'colorback' && c.t >= T.COLORBACK_IN) quitGameStart(fires);
      return;
    }
    if (c.kind === 'success') {
      if (c.phase === 'in' && c.t >= T.SUCCESS_IN) { c.phase = 'idle'; c.t = 0; }
      else if (c.phase === 'idle' && c.t >= T.SUCCESS_IDLE) { c.phase = 'out'; c.t = 0; }
      else if (c.phase === 'out' && c.t >= T.SUCCESS_OUT) { setState(19); die(); } // @0x1acc8c -> s19 SetDead
    }
  }
  function finishTalkStopFire(fires, st) {
    for (const m of s.monos) if (m.st > 0) { m.st = 3; m.counter = T.MONO_FADE; } // CloseAllMono @0x1ac9f4
    if (st.scp !== -1) fires.push({ fire: st.scp, why: 'talk-stop' }); // RunEventScript([ET+0x34],0) @0x1aca08
    st.armed = false;
    st.swiped = false;
  }
  function stepTalkStop(fires, tk, ev) {
    const st = tk.stop;
    if (!st || s.state !== 8 || (tk.phase !== 'type' && tk.phase !== 'tail')) return false;
    // cusAfterCheck s8 @0x1acd82-@0x1acdb0: +0x264 +1/tick once the text
    // draws; [ET+0x30] <= k < [ET+0x32] -> ShowTalkStopEff(1) arms the swipe.
    if (!ev) st.k += 1; // [P6-C05] bl IsInGameEventPause @0x1acd88, cbnz @0x1acd90 skips @0x1acd92-@0x1acd94; the window test below re-runs on the held k
    if (st.act === 0 || st.armed) st.armed = st.k >= st.w0 && st.k < st.w1;
    if (st.act <= 0) return false;
    if (ev) return true; // [P6-C05] the STOP act is a DrawEventSprite clock (@0x1aca54): no NextCut under the pause, so IsEnd @0x1aca5c never fires
    st.act -= 1;
    if (st.act === 0) { // DrawTalkStopAct IsEnd @0x1aca5c -> QuitTalkStopState(1) @0x1aca92
      if (tk.close) { tk.phase = 'out'; tk.t = 0; s.box = 'out'; return true; } // flag set: HideTextUI @0x1aca8e -> outro -> QuitTalkStopState(0)
      finishTalkStopFire(fires, st);
      tk.phase = 'done';
      setState(5); // ShowTalkStopEff(0) + SetState(5) @0x1ac9dc-@0x1ac9f0
    }
    return true; // [+0x277] != 0 holds the line's own end (@0x1aceae-@0x1aceb4)
  }
  function stepTalk(fires, ev) {
    const tk = s.talk;
    if (!tk) return;
    // [P6-C05] 'type' = the EFont typed run, held by gClEFont+0x3b ONLY (ldrb @0x1e52c4/cbnz @0x1e52c8, no pause
    // query there); 'tail' = _cusAfterCheck s6/s8 +0x26c, held by IsInGameEventPause (bl @0x1acde8, cbnz @0x1acdf0
    // skips @0x1acdf2-@0x1acdf4); 'in'/'out'/'closed' are _sgText motions and run on.
    const held = (tk.phase === 'type' && s.fontPause) || (tk.phase === 'tail' && ev);
    if (!held) tk.t += 1;
    if (stepTalkStop(fires, tk, ev)) return;
    if (held) return; // a held clock crosses no edge
    if (tk.phase === 'in' && tk.t >= T.TEXT_IN) { tk.phase = 'type'; tk.t = 0; s.box = 'open'; }
    else if (tk.phase === 'type' && tk.t >= tk.dur) { tk.phase = 'tail'; tk.t = 0; }
    else if (tk.phase === 'tail' && tk.t >= T.TALK_TAIL) {
      if (tk.close) { tk.phase = 'out'; tk.t = 0; s.box = 'out'; } // HideTextUI @0x1ace16
      else { tk.phase = 'done'; if (s.state === 6 || s.state === 8) setState(5); } // @0x1ace56
    } else if (tk.phase === 'out' && tk.t >= T.TEXT_OUT) {
      if (tk.stop && tk.stop.swiped
          && applyRoP6Patch(patchPolicy, 'ROP6-B19', 'ui/talent-screen.talkStopCloseFire', { scp: tk.stop.scp })) {
        finishTalkStopFire(fires, tk.stop);
      }
      tk.phase = 'done';
      s.box = 'hidden';
      if (s.state !== 15) setState(5); // _sgText__OnSpriteEnd m2 @0x1acb9c-@0x1acba6
    } else if (tk.phase === 'closed') {
      if (s.box === 'out' && tk.t >= T.TEXT_OUT) { s.box = 'hidden'; s.talk = null; }
    }
  }
  function tickSelectTimerRing(q, ev) {
    if (!(q.timer >= 1 && q.timer <= 9) || ev) return; // SetTimerTime 1..9 runs the ring @0x1ac35a; <=0 is untimed in @T
    // [P6-C05] the ring is a DrawEventSprite clock (Talent::DrawTimer @0x1ac3d2): under IsInGameEventPause DrawSprite
    // advances nothing (r5=0 @0x1f43f6), cGameSprite::IsEnd @0x1ac3f8 stays 0, and neither SetTimerTime(n-1) @0x1ac410
    // nor its <=0 leg (InitTimer + SelectTrueLieBut(2) @0x1ac388-@0x1ac396) runs.
    q.ring += 1;
    if (q.ring < T.TIMER_RING) return;
    q.ring = 0;
    q.digit -= 1;
    if (q.digit > 0) return; // SetTimerTime(0) -> InitTimer + SelectTrueLieBut(2) @0x1ac388-@0x1ac396
    q.digit = 0;
    q.answer = 2;
    q.phase = 'out';
    q.t = 0;
    for (const m of s.monos) if (m.st > 0) { m.st = 3; m.counter = T.MONO_FADE; }
    note({ k: 'timeout' });
  }
  function stepSelect(fires, ev) {
    const q = s.select;
    if (!q) return;
    q.t += 1;
    if (q.phase === 'in' && q.t >= T.BUTTON_IN) { q.phase = 'open'; q.t = 0; q.ring = 0; return; } // Show(_pnlLimitTime) @0x1abdc8
    if (q.phase === 'open') { tickSelectTimerRing(q, ev); return; }
    if (q.phase !== 'out' || q.t < T.BUTTON_OUT) return;
    // SpriteEndYesBut m2 -> SendPingPongNetwork(0x31) -> Talent_NetCB -> QuitSelectState @0x1acb00
    const scp = q.answer === 0 ? q.T : q.answer === 1 ? q.L : q.X;
    s.answered += 1;
    if (scp !== -1) fires.push({ fire: scp, why: q.answer === 2 ? 'timeout' : 'answer', answer: q.answer });
    else fires.push({ fire: -1, why: 'answer-unarmed', answer: q.answer });
    s.select = null;
    setState(5); // @0x1acb2a-@0x1acb34
  }
  function stepMonoSlot(m, idx, ev) {
    if (m.st !== 1 && m.st !== 3) return false;
    // [P6-C05] DrawMono @0x1ac774: the -1 (@0x1ac864-@0x1ac86c) sits behind IsInGameEventPause (bl @0x1ac85e,
    // cbnz @0x1ac862); a fading slot still clears the settled flag (@0x1ac8c6-@0x1ac8ca), so s11/s12 hold.
    if (ev) return true;
    m.counter -= 1;
    if (m.counter > 0) return true;
    m.counter = 0;
    if (m.st === 1) {
      m.st = 2;
      if (idx === 0) triggerTutorial(16); // @T 0x1ac99a: Tutorial::Run(16) when mono slot 0 finishes fade-in
    } else {
      m.st = 0;
      m.text = null;
    }
    return false;
  }
  function stepMonos(ev) {
    let moving = false;
    for (let idx = 0; idx < s.monos.length; idx += 1) {
      if (stepMonoSlot(s.monos[idx], idx, ev)) moving = true;
    }
    if ((s.state === 11 || s.state === 12) && !moving) setState(5); // @0x1ac944-@0x1ac952
  }
  function stepClosing() {
    if (s.colorBackOutT > 0) { s.colorBackOutT -= 1; if (s.colorBackOutT === 0) s.colorBack = false; }
    const c = s.closing;
    if (!c) return;
    c.t += 1;
    if (c.t < T.CANCEL_OUT) return;
    s.cancel = false;
    s.closing = null;
    if (c.kind === 'ui' && s.state === 15) { setState(18); return; } // @0x1acb72
    setState(19); // @0x1acb64 -> s19 SetDead
    die();
  }
  return api;
}
