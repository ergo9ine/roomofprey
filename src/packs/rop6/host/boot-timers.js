// Pack 6 play-loop countdown timers: the EventTimer arms, fires, HUD draw
// and tutorial carry, moved out of the play-loop factory onto `rt`.
import { roP6TimerVerbOf, roP6SelectTimerVerbOf, ROP6_TIMER_SLOT, ROP6_TIMER_TUTORIAL, ROP6_TIMER_TUTORIAL_SPEC } from '../core/timer.js';


function rop6LoopTimerOnFire(rt) { rt.timer.pauseGame(true, rt.frame); rt.timerHud = false; }
function rop6LoopTimerOn(rt, idx) {
  // IsTimerOnState @0x1b3540: slot 0 = armed (its only drawer is the select
  // form while the rows show); slots 1/2 = state 0 OR QTE::IsActivated OR a
  // live MiniGame_* (IsMiniGameActive @0x1b34fc).
  if (idx === ROP6_TIMER_SLOT.select) return !!rt.session.vmChoiceState().open && !(rt.selectClose !== null && rt.frame >= rt.selectClose.closeMotAt);
  return (rt.timerHud && rt.status === 'done') || !!rt.verdicts.qte || !!rt.verdicts.minigame;
}
function rop6LoopTimerEvent(rt, e) {
  const v = roP6TimerVerbOf(e) || roP6SelectTimerVerbOf(e);
  switch (v?.verb) {
    case 'start': rt.timer.start(v.idx, v.sec, v.script, v.show, rt.frame); return;
    case 'init': rt.timer.init(v.idx); return;
    case 'add': rt.timer.addTimer(v.idx, v.sec, v.flag); return;
    case 'checkpoint': rt.timer.setCheckPoint(v.sec, v.script); return;
    default: break;
  }
  if ((e.k === 'qte' || e.k === 'minigame') && rt.TIMER_RESUME_OPS.has(e.op)) rt.timer.pauseGame(false, rt.frame);
  else if (e.k === 'fire-script') rt.timer.pauseGame(true, rt.frame); // op211 -> RunEventScript(10,1) @0x19b164 -> @0x1c8fa8
}
function rop6LoopTimerExpire(rt, { idx, script }, now) {
  rt.timerFired = { idx, script, frame: now, via: null };
  if (idx === ROP6_TIMER_SLOT.select) {
    const t = rt.session.timeoutChoice(); // SelectAns(-1) @0x1b5ce0: the default branch rides 'select-timeout' through the band lane
    rt.timerFired.via = t === null ? 'select-timeout' : `select-refused:${t}`;
    // [P6-C03] SelectAns(-1) has no [+0x33] check (@0x1b5768-6e): an expiry before SetCloseMot wins over a
    // confirmed close; InitSelect closed the select, so the close in flight is over.
    if (rt.selectClose) { rt.lastSelectClose = { ...rt.choiceClose(), end: t === null ? 'timeout' : `timeout-refused:${t}`, frame: rt.frame }; rt.selectClose = null; }
  } else {
    if (rt.verdicts.qte) { rt.session.forceExitVerdict('qte'); rt.verdicts.qte = null; rt.verdicts.qteSpec = null; } // ExitForced @0x1b5dcc
    if (rt.verdicts.minigame) { rt.session.forceExitVerdict('minigame'); rt.verdicts.minigame = null; } // CloseMiniGame @0x1b5dc6
    if (script + 1 !== 0) { rt.chaseCross(script, `timer:${idx}`); rt.timerFired.via = 'raw'; } // RunEventScript(script,1) @0x1b5d94 — RAW (no band add @0x1c8f68)
  }
  rt.timer.init(idx); // InitTimer(i) @0x1b5ce8
}
function rop6LoopTimerPass(rt, now) {
  // [P6-C03] slot 0's ONLY drawer is the select form's _cusTimer (DrawTimer(0,1) @0x1b5e12/@0x1b5e2e — xref
  // DrawTimer = 4 callers, IngameMain::Draw draws slots 1/2 only @0x1c7916/@0x1c7920). SetCloseMot hides it
  // (Show(0) @0x1b3fb8-c0) in the UI pass at the top of tick closeMotAt, before that frame's Draw — from then
  // on no expiry can fire (a hidden element is not drawn, DrawContainerImpl bit15 @0x2434b2-b8).
  const selTimerHidden = rt.selectClose !== null && rt.frame >= rt.selectClose.closeMotAt;
  for (const [idx, draw] of [[1, false], [2, true], [0, true]]) {
    if (idx === ROP6_TIMER_SLOT.select && selTimerHidden) continue;
    if (idx === ROP6_TIMER_SLOT.select && rt.session.vmChoiceState().open) rt.timer.pause(idx, false, now); // DrawSelectAns @0x1b3cdc-@0x1b3ce4 (rows drawn -> PauseTimer(0,0))
    const r = rt.timer.step(idx, now, { on: rt.timerOn(idx), draw });
    if (r.expired) rt.timerExpire(r.expired, now);
  }
}
/** [p6-CT] IngameGame::_cusBefore__OnDraw @0x1af750 — the HOST calls this on
 *  every frame it draws the field HUD. Only the loop's frontier ('done') has
 *  a HUD (state 0 builds it: LoadIngameState(0) -> MakeIngameForm
 *  @0x1c8d4e); anything else is refused by name, never a throw. */
function rop6LoopTimerHudDraw(rt) {
  if (rt.status !== 'done') return { drawn: false, refusal: `rop6-timer-hud-not-field:${rt.status}` };
  if (!rt.timerHud) { rt.timerHud = true; rt.timerHudLatch = true; rt.timerTutorialLatch = true; } // OnConstruct @0x1af264/@0x1af268
  let tutorial = null;
  if (rt.timerTutorialLatch && rt.timer.isShow(ROP6_TIMER_SLOT.hud, true)) { // IsShowTimer(2) @0x1af772
    rt.timerTutorialLatch = false; // @0x1af784
    tutorial = ROP6_TIMER_TUTORIAL; // TutorialRun(0x16) @0x1af77e / @0x1af6b0 -> Tutorial::Run(0x16,0,0,false) @0x1a56ec
    rt.timerTutorial = rt.rop6BuildTimerTutorial(rt.tables, rt.session.gameSwitch, tutorial, rt.frame);
  }
  let resumed = false;
  if (rt.timerHudLatch) { rt.timer.pauseGame(false, rt.frame); rt.timerHudLatch = false; resumed = true; } // @0x1af7a2 / @0x1af7a6
  return { drawn: true, resumed, tutorial };
}
/** Mark a shown timer tutorial complete (`SetSwitchTutorial(switchId, 2)` @T 0x1a3604). */
function rop6LoopCompleteTimerTutorial(rt) {
  if (!rt.timerTutorial) return { completed: false };
  const sw = rt.session.gameSwitch;
  const written = sw && typeof sw.setSwitchTutorial === 'function'
    ? sw.setSwitchTutorial(rt.timerTutorial.switchId, ROP6_TIMER_TUTORIAL_SPEC.doneState)
    : false;
  rt.timerTutorial = { ...rt.timerTutorial, shown: false, completed: true, state: ROP6_TIMER_TUTORIAL_SPEC.doneState };
  return { completed: true, switchId: rt.timerTutorial.switchId, written };
}
/** [p6-CT] the three slots at `frame` (painters + the oracle). */
function rop6LoopTimerState(rt) {
  const selTimerHidden = rt.selectClose !== null && rt.frame >= rt.selectClose.closeMotAt;
  return {
    frame: rt.frame, hud: rt.timerHud && rt.status === 'done', fired: rt.timerFired, tutorial: rt.timerTutorial,
    slots: [0, 1, 2].map((i) => {
      const v = rt.timer.view(i, rt.frame, { on: rt.timerOn(i) });
      if (v && i === ROP6_TIMER_SLOT.select && selTimerHidden) return { ...v, show: false, on: false };
      return v;
    }),
  };
}
/** [p6-CT] EventTimer::LoadTimerData @0x1b3a90 over the position blob's
 *  `timer` carry (positionBytes). The continue lane (IngameMain ctor ->
 *  InitTimer(-1) @0x1b38e2, then GameUtilSave::Load -> LoadDData @0x1f0378)
 *  and loadManual: every armed slot restarts PAUSED with its whole seconds
 *  (StartTimer @0x1b3bc4) and the HUD's first draw resumes it; null/absent
 *  = every slot clear; a malformed carry refuses by name (slots clear). */
function rop6LoopLoadTimerCarry(rt, payload) {
  rt.timerHud = false;
  return rt.timer.loadData(payload ?? null, rt.frame);
}
export function rop6RegisterTimersRt(rt) {
  rt.timerOnFire = (...args) => rop6LoopTimerOnFire(rt, ...args);
  rt.timerOn = (...args) => rop6LoopTimerOn(rt, ...args);
  rt.timerEvent = (...args) => rop6LoopTimerEvent(rt, ...args);
  rt.timerExpire = (...args) => rop6LoopTimerExpire(rt, ...args);
  rt.timerPass = (...args) => rop6LoopTimerPass(rt, ...args);
  rt.timerHudDraw = (...args) => rop6LoopTimerHudDraw(rt, ...args);
  rt.completeTimerTutorial = (...args) => rop6LoopCompleteTimerTutorial(rt, ...args);
  rt.timerState = (...args) => rop6LoopTimerState(rt, ...args);
  rt.loadTimerCarry = (...args) => rop6LoopLoadTimerCarry(rt, ...args);
}
