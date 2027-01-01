// Pack 6 play-loop frame tick: session poll, event harvest, busy waits
// and the cross-fire lane, moved out of the play-loop factory onto `rt`.
import { roP6MinigameSpec, createRoP6Minigame } from '../core/minigames/minigame.js';
import { roP6FieldCameraFocus } from '../render/field.js';


/** [p6-AS step 8] run this frame's owed script exchanges through the
 *  offline server (net.startScriptTask: the exchange + GameScript_NetCB,
 *  34 chaining 31 inside). An OWED popup (unanswered) short-circuits to
 *  unreleased (the host must choose first); empty netDue + no popup =
 *  released (nothing owed — the motion verb releases, as before).
 *  Returns {released, ran, popup?}. Never throws. */
function rop6LoopPumpNetParks(rt) {
  if (rt.net.sd.popup) return { released: false, ran: 0, popup: rt.net.sd.popup };
  if (!rt.netDue.length) return { released: true, ran: 0 };
  const due = rt.netDue;
  rt.netDue = [];
  let released = true;
  for (const d of due) {
    const r = rt.net.startScriptTask(d.op, { args: d.args });
    if (!r.released) released = false;
  }
  if (!released) return { released: false, ran: due.length, popup: rt.net.sd.popup };
  return { released: true, ran: due.length };
}
// parseRoP6CostumeCatalog (render/rop6/costume.js)

/** [P0-09] motion waits the live host holds until their scene motion
 *  actually completes (default loops resolve them instantly, as before). */
export const ROP6_HELD_MOTION_PARKS = Object.freeze([
  'mono', 'staff', 'fadestate', 'field', 'fieldzoom', 'flashlightcam', 'flashlight', 'cutin',
]);

function rop6ParkMonoReady(fx) {
  const m = fx.mono;
  if (!m) return true;
  return m.done === true || m.completed === true || m.finished === true
    || m.state === 'done' || m.phase === 'done' || fx.monoDone === true;
}

function rop6ParkCutinReady(fx) {
  for (const c of fx.cutIns || []) {
    if (!c) continue;
    if (c.action === 2 ? !(c.alpha <= 0) : !(c.alpha >= 100)) return false;
  }
  return true;
}

function rop6ParkFadeReady(fx) {
  return (fx.fades || []).every((f) => !f || f.done === true);
}

function rop6ParkByKind(rt, fx, wait) {
  if (wait === 'mono') return rop6ParkMonoReady(fx);
  if (wait === 'staff') return !fx.staffroll || fx.staffroll.active === false;
  if (wait === 'fadestate') return rop6ParkFadeReady(fx);
  if (wait === 'cutin') return rop6ParkCutinReady(fx);
  if (wait === 'fieldzoom') return !fx.fieldZoomAnim || fx.fieldZoomAnim.done === true;
  if (wait === 'flashlightcam') return !fx.flashlightAnim || fx.flashlightAnim.done === true;
  if (wait === 'flashlight') return !fx.flashlightEnable || fx.flashlightEnable.done === true;
  if (wait === 'field') return (!fx.fieldMove || fx.fieldMove.done === true) && !rt.fieldView?.pan?.pts?.length;
  return true;
}

/** [P0-09] Is motion park `wait` complete? `!rt.holdMotionParks || skip`
 *  (player skip/fast-forward) is ready instantly — solver speed preserved.
 *  Held kinds consult the live sceneFx progress (stepped by
 *  rop6StepSceneFx); every held motion is bounded (fade limits, cutin
 *  alpha steps, zoom/flashlight step counts, pan list length, staff
 *  scroll end, mono hold cap), so a held park never spins forever. */
export function rop6MotionParkReady(rt, wait, skip = false) {
  if (!rt || rt.holdMotionParks !== true || skip === true) return true;
  if (!ROP6_HELD_MOTION_PARKS.includes(wait)) return true;
  return rop6ParkByKind(rt, rt.sceneFx || {}, wait);
}

function rop6TickSkipFlag(rt) {
  try { return rt.session?.vmPrintState?.()?.skip === true; } catch { return false; }
}

/**
 * Whether this loop runs under the live host banner gate.
 * @param {any} rt
 * @returns {boolean}
 */
function rop6GoalBannerLive(rt) {
  return rt.holdMotionParks === true && typeof rt.opts?.goalBannerActive === 'function';
}

/**
 * Release a goal park left by an earlier tick after the host banner retired.
 * The tick that arms the goal runs this check before the park exists.
 * @param {any} rt
 */
function rop6ReleaseRetiredGoalPark(rt) {
  if (!rop6GoalBannerLive(rt)) return;
  if (!rt.session.waits().includes('goal')) return;
  if (rt.opts.goalBannerActive()) return;
  rt.session.resolveGoal();
}

/** Chase an engine fire lane to its target block. `via` names the lane
 *  ('select-answer' | 'select-timeout' | 'show-field'); a missing target is
 *  the engine's own silent miss (FireScript -> SearchScriptNo fail), which the
 *  port records and lets drain. Never throws. */
function rop6LoopChaseCross(rt, target, via) {
  rt.timerOnFire(); // [p6-CT] Event::RunEventScript pauses the game timers @0x1c8fa8; the fire ends IngameMain state 0 (SetIngameState(1) @0x1c8f74)
  rt.chases += 1;
  rt.unattended += 1; // [p6-RB] PH-01: a player verb resets this, nothing else but a scene start
  rt.firedFrame = true; // a fire THIS frame outranks the pre-chase status snapshot
  rt.block = target;
  rt.refusal = null;
  rt.status = 'running';
  rt.crosses += 1;
  rt.crossLog.push(`${via}:${target}`);
  if (rt.rbCrossCap && rt.crossLog.length > 2 * rt.rbCrossCap) { rt.crossDropped += rt.crossLog.length - rt.rbCrossCap; rt.crossLog.splice(0, rt.crossLog.length - rt.rbCrossCap); } // [p6-RB] PH-01: the live host keeps the newest cap..2cap
  rt.rbSnapBlockStart(); // [p6-RB] PH-14: the fired block's START state (no op of it has run yet)
  rt.session.fireBlock(target);
  return { status: 'cross', via, block: target, frame: rt.frame };
}
function rop6LoopStartBlock(rt, id) {
  if (!Number.isInteger(id) || id < 1000) {
    // The offline entry is caller-named; refuse an invented/unproven block.
    rt.refusal = { name: `rop6-entry-block-unnamed:${String(id)}`, why: rt.boot.entry.note };
    rt.status = 'refused';
    return { status: rt.status, refusal: rt.refusal };
  }
  rt.block = id;
  rt.refusal = null;
  rt.status = 'running';
  rt.session.consumeIngameArm(); // [p6-AJ] a host-named scene starts clean (IngameEvent::Init @0x16175c zeroes [IE+4])
  rt.session.resetMenu(); // [p6-AJ/AO] the scene rebuild re-creates IngameGame (OnConstruct @0x15e3e8 re-stores +0x114)
  rt.timer.pauseGame(true, rt.frame); rt.timerHud = false; // [p6-CT] a host-named scene is a script start (the merge-pop close's RunEventScript([0x4b4],0) @0x1aa29a pauses the game timers @0x1c8fa8) in state 1 (the HUD is gone); the slots stay (a merge-pop startBlock is mid-game)
  rt.fieldHold = null; // [p6-AS] a host-named scene is a new ShowField moment, never the last one's wait
  rt.selectClose = null; // [P6-C03] a host-named scene drops any close in flight (choiceClose() honesty)
  rt.coverLane.reset(); // [p6-FA] a host-named scene starts with no cover object
  rt.coverNudgePending = null; // [p6-FAN] gap 3: no staged nudge survives the scene (fresh field, record origin)
  rt.lastExitArm = 0;
  rt.chases = 0;
  rt.unattended = 0; // [p6-RB] PH-01: a host-named scene starts a fresh chain
  rt.crosses = 0;
  rt.crossLog.length = 0;
  rt.crossDropped = 0; // [p6-RB] PH-01
  // [p6-AC] a fresh scene starts with no live verdict machines (the engine's
  // owners are per-scene singletons; CloseMiniGame @0x162578 force-kills the
  // minigame lanes on the state change too) and no finger down.
  rt.verdicts.qte = null;
  rt.verdicts.qteSpec = null;
  rt.verdicts.minigame = null;
  // [p6-BB] H-BB3: DO NOT clear pendingTalentSelect / verdicts.talent / shadow on
  // startBlock/startEpisode (device: EventTalent + form are process-persistent; only
  // op145 overwrites the triple). The pending store survives for an op145 that
  // arrives before any op142 in a FRESH process; the finger inputs are
  // machine-scoped (they persist with the machine — the step-3 scene clear is
  // retired by the same persistence). The per-BLOCK stale-hold stop resets.
  rt.talentMotionHold = null;
  rt.talentUiStop = null; // [p6-TL] a host-named scene clears the no-form stop (the form itself is process-persistent — untouched)
  rt.talentSceneOpened = false; // [p6-TL] …and the scene's opened-form mark
  rt.held = null;
  rt.rbSnapBlockStart(); // [p6-RB] PH-14: the host-named block's START state
  rt.session.fireBlock(id);
  return { status: rt.status, block: rt.block };
}
/**
 * One frame. Motion waits advance via the host (they complete without player
 * skill, INCLUDING the net-family parks — the round-4 gate proved the engine
 * releases them locally via EndScript @0x1486c4, so they are not verdicts);
 * delay waits run on the clock; tap waits HOLD the block until a real player
 * verb; verdict parks (qte/minigame) STOP the block BY NAME — the loop
 * never answers them (no auto-win). ([p6-AS step 5] H-BB3 + [step 6]
 * retract: talent parks are 'talk' motion — releasable ones auto-release;
 * a held op142 stops BY NAME as talent-fresh-hold/talent-stale-hold
 * instead.) An op114 autosave persists the
 * flag store.
 * [p6-W] CROSS CHASE (ROP6_PLAY_CROSS): a select answer/timeout event fires
 * `branch + defOffset` through the engine lane (SelectAns @0x16468c ->
 * RunEventScript(id,0) @0x17799c -> the arg2==0 add @0x177990 -> FireScript
 * @0x13f5b0); a ChangeMap (op72/73) owes a RunMapFirstScript @0x177a28 fire of
 * the def offset AT THE SCENE END (the port's ShowField moment). A fired id of
 * -1 fires NOTHING (@0x1779aa); a missing target is the engine's silent miss.
 */
function rop6TickCoverNudge(rt) {
  // [p6-FAN] gap 3: last tick's wipe nudge lands now (device frame N+1 shows
  // post-Update_N; MoveField(dx,dy) @0x2017b0 in port sign through the same
  // clamped writer the drag verb uses — one cam, like the device's one
  // position; a null field skips @0x19d7f6-@0x19d808, a re-showed one drops).
  // [p6-INT6] merge: kept with HEAD's CT/RB lines (fan's chases predates RB PH-01 unattended).
  if (!rt.coverNudgePending) return;
  const pd = rt.coverNudgePending;
  rt.coverNudgePending = null;
  if (rt.fieldView && rt.fieldView === pd.view) {
    roP6FieldCameraFocus(rt.fieldView, rt.fieldView.cam.x + rt.fieldView.viewW / 2 + pd.dx, rt.fieldView.cam.y + rt.fieldView.viewH / 2 + pd.dy);
  }
}

function rop6TickBudgetRefusal(rt) {
  if (!(rt.unattended > rt.ROP6_PLAY_CROSS_BUDGET)) return null; // [p6-RB] PH-01: CONSECUTIVE fires with no player verb (was: every fire since the scene start)
  // Terminal BY NAME: a self-referencing branch band must never spin the host.
  // (Held until the next player verb ends the chain — ROP6_PLAY_PLAYER_VERBS.)
  rt.status = 'refused';
  rt.refusal = {
    kind: 'cross', name: 'rop6-play-cross-budget',
    why: rt.unattended + ' consecutive cross chases with no player verb between them exceed the ' + rt.ROP6_PLAY_CROSS_BUDGET + '-fire budget — a branching band is self-referencing; stopped BY NAME, never spun',
  };
  return { status: rt.status, block: rt.block, frame: rt.frame, refusal: rt.refusal };
}

function rop6TickSelectAnswer(rt, e) {
  // SelectAns leg: branch == -1 fires NOTHING (@0x1779aa adds/beq); else the
  // engine fires branch + defOffset (the arg2==0 add @0x177990 — NO lock gate
  // in pack 6: pack 5's locked-offset reading does not transfer).
  if (e.branch + 1 !== 0) rt.chaseCross(e.branch + rt.session.defOffsetState().defOffset, e.k);
}

function rop6TickTalkLane(rt, e) {
  if (e.op === 145) {
    rt.routeTalentEvent(e); // EventTalent::SetSelect arms the triple @0x15c784 (pending if op142 has not opened the machine yet)
    if (rt.talentUi) rt.routeTalentUi(e); // [p6-TL]
    return;
  }
  if (e.op === 147 || e.op === 148) {
    // [p6-AUA] O-11: op147 SetTalkStop -> PlayUISoundFx talent_start_talkstop @T 0x1ad5c8 (row 169);
    // op148 SetTalkAttack -> PlayUISoundFx talent_start_talkattack @T 0x1ad53a (row 171). Sound-only legs
    // (the ops are otherwise ignored here); op149/150 SetTalkMono play nothing found.
    try { rt.audio?.playUISound?.(e.op === 147 ? 'talent_start_talkstop' : 'talent_start_talkattack'); } catch { /* expected: best-effort headless host optional */ }
    if (rt.talentUi) rt.routeTalentUi(e); // [p6-INT6] merge: HEAD's generic leg also routed 147/148 to the form states — kept with aua's sound legs
    return;
  }
  if (rt.talentUi) rt.routeTalentUi(e); // [p6-TL] 146-150/157 drive the form states 6/8/10/11/12/9
}

const ROP6_TICK_EVENT_HANDLERS = Object.freeze({
  save: (rt, e) => { rt.autosave({ auto: e.auto !== false, ...(Number.isInteger(e.saveCase) ? { saveCase: e.saveCase } : {}) }); }, // [P6-C01] op114 Save(0) / op116 Save(2), emitted by the vm; [P6-C10] op198 Save(2) @0x19b584 (no netTask: its T36 rides the 'run' emit)
  load: (rt) => { rt.loadManual({ confirm: true }); }, // [p6-AS step 7] H-CG1: op115 IS Load(save,1,-1,-1) @0x14ab4c (menu-only, 0 shipped commands) — the unconditional confirm leg.
  sound: (rt, e) => { if (rt.audio?.onSound) rt.audio.onSound(e.action); }, // [p6-AJ] AA §6 hunk (2a): the sound-band emit carries the byte-built action (vm.js @0x14ad1a-@0x14ada2 cases); the host's onSound executes it in engine order. Refusals record nothing and never throw.
  print: (rt, e) => {
    if (!rt.audio?.onDialogueVoice) return;
    rt.audio.onDialogueVoice(e.voice, { skip: e.skip === true }); // [p6-AU] PrintTalk::PrintTextStart T @0x1b4f48
    // [p6-AUA] MF1: the unconditional [PrintTalk+0x24] store (str.w r8,[r5,#0x24] @T 0x1b4f34 — voice -1 included,
    // ChPlaySound's id<0 silent return @T 0x1b4f48/@T 0x18e31c still stores it), skipped only under skip.
    if (e.skip !== true && Number.isInteger(e.voice)) rt.lineVoice = e.voice;
  },
  vib: (rt, e) => { if (rt.audio?.onVib) rt.rop6DispatchVibEvent(rt.audio, rt.session.gameSwitch, e); }, // [p6-AU] PlayVib T @0x18d970
  'chapter-clear': (rt, e) => { rt.chapterClear(e); }, // [P6-C08] SetSwitchClear @0x198c64: Save(0) -> (T34 via netDue) -> DeleteDFile -> SetLastSaveEpiNumAndClear(0,-1,0,0)
  map: (rt, e) => { rt.lastMap = Number.isInteger(e.args?.[0]) ? e.args[0] : rt.lastMap; }, // op72/73 ChangeMap(map, -1): the ONE-SHOT arm is the session's [IE+4] byte (vm.js @0x15f30c) — no loop-side counter any more. Map+8 @0x15f318
  'select-answer': rop6TickSelectAnswer,
  'select-timeout': rop6TickSelectAnswer,
  'verdict-fire': (rt, e) => {
    // [p6-AC] a verdict/modeless fire's script: RunEventScript(scp, FALSE) —
    // the band add @0x177990 like every other event-relative fire (QTE Update
    // @0x1a9bd4, QuitSelectState @0x15bcc0, the minigame OnDraw legs @0x1a9836...).
    // ([p6-AS step 5] H-BB3: the talent fire is modeless now — no park waits
    // on it; the chase lane is unchanged.)
    if (e.id + 1 !== 0) rt.chaseCross(e.id + rt.session.defOffsetState().defOffset, 'verdict:' + e.kind);
  },
  'menu-fire': (rt, e) => {
    // [p6-AO] IngameClose mode-2's RunEventScript([GS+0x330], 0) @0x15e1a8
    // ([p6-AO round 10] + mode-1's RunEventScript([Event+0x10],0)
    // @0x15e180 — the same chase shape) — a flag-0 fire, so the mission code
    // runs (id + [Event+4]) through the same band lane as every verdict
    // (@0x177990); -1 never reaches here (the @0x1779aa skip is modelled in
    // the vm dispatch).
    if (e.id + 1 !== 0) rt.chaseCross(e.id + rt.session.defOffsetState().defOffset, 'menu-fire:' + e.mode);
  },
  qte: (rt, e) => { rt.buildQteModel(e); },
  minigame: (rt, e) => {
    // [p6-AJ] AB §6 hunk (2): the resolved keypad key rides the park event.
    const spec = roP6MinigameSpec(e.op, e.bytes, { keyText: e.keyText, patchPolicy: rt.patchPolicy });
    // The models' fireSfx legs (named UI sounds; a numeric id rides the FX
    // slot-2 stop/vol/play lane like PlayTouchSE) reach the host audio.
    const onSfx = (sfx) => {
      if (!rt.audio) return;
      try {
        if (typeof sfx === 'string') rt.audio.playUISound?.(sfx);
        else if (Number.isInteger(sfx)) {
          rt.audio.stopChannel?.(1, 2);
          rt.audio.chSetVol?.(1, 2, 100);
          rt.audio.chPlaySound?.(1, 2, sfx, 1);
        }
      } catch { /* expected: best-effort headless host audio */ }
    };
    rt.verdicts.minigame = spec ? createRoP6Minigame(spec, { patchPolicy: rt.patchPolicy, onSfx }) : null;
    // [p6-AUA] O-11: stash the terminal pair for the state sounds (see the harvest above).
    rt.mgEnd = spec ? { game: spec.game ?? null, win: spec.win ?? null, lose: spec.lose ?? null } : null;
  },
  talent: (rt, e) => { rt.routeTalentEvent(e); if (rt.talentUi) rt.routeTalentUi(e); }, // [p6-TL]
  'talk-lane': rop6TickTalkLane,
  heartbeat: (rt, e) => {
    const level = Array.isArray(e.args) ? (e.args[0] | 0) : 0;
    if (rt.talentUi) rt.talentUi.heartbeat(level);
    if (rt.audio?.onVib && rt.rop6DispatchVibEvent) {
      try {
        rt.rop6DispatchVibEvent(rt.audio, rt.session.gameSwitch, level > 0 ? { on: true, a: 180 } : { on: false, a: 0 });
      } catch { /* expected: headless vib optional */ }
    }
  }, // [p6-TL] op143 SetHeartBeat level
  'talk-char': (rt, e) => { rt.routeTalkCharEvent(e); }, // [p6-AS step 3] H-AY2: op129/130/131/133 keep per-char placement
  'char-pos': (rt, e) => { rt.routeCharPosEvent(e); }, // [p6-AS step 3] H-AY3: op134 SetCharPosition @0x151d64
  subfield: (rt) => { rt.session.armSubfieldBand(); }, // [p6-AS step 4] op235/236 re-arm the record band while unlocked (@0x1764ae-@0x1764c6)
  obj: (rt, e) => { rt.routeObjEvent(e); }, // [p6-AO round 10] op122's field-verb retarget (ChangeMotion @0x1adcf0) for the AY render hunk
  'obj-door': (rt, e) => {
    // op126 SetEvent_DoorState: the VM wrote GameSwitch at emit; the loop
    // keeps the door leg (IsDoorOpened @0x1ad544 reads it from the field
    // touch lane) instead of dropping the event.
    if (typeof rt.routeObjDoorEvent === 'function') { rt.routeObjDoorEvent(e); return; }
    const args = Array.isArray(e.args) ? e.args : [];
    const uid = args[0] | 0;
    const open = (((args[1] | 0) << 24) >> 24) !== 0;
    if (!rt.objDoorOpen) rt.objDoorOpen = new Map();
    rt.objDoorOpen.set(uid, open);
  },
  'pass-char': (rt, e) => {
    // op194 SetSwitchPassChar: the VM wrote the pass-char slots at emit; the
    // AddExtraPop kinds 5/10 @0x19b4c4 queue here for the host pop surface
    // (rop6-passchar-extrapop-surface) instead of dropping the event.
    if (e.extraPop && Number.isInteger(e.extraPop.kind)) {
      if (!rt.passCharPops) rt.passCharPops = [];
      rt.passCharPops.push({ kind: e.extraPop.kind, char: e.extraPop.char });
    }
  },
  cover: (rt, e) => { rt.coverLane.push(e.op, e.args?.[0], e.args?.[1]); }, // [p6-FA] a = s16@8, speed = s16@10 (@0x19b458/@0x19b45c)
  'challenge-pop': (rt, e) => {
    // [p6-SF2] XS-G8: the exact tier hit queues a host toast
    // (ShowChallPop @0x1a1bad fires iff the new count EQUALS a stage
    // threshold @0x1a1bfe-10; AddExtraPop @0x1e1a04 queues kind 1).
    // Non-blocking: the script never waits on it. (The challenge-cnt
    // marker needs no consumer: the counter write is inline via
    // gs.addChallengeCnt — same as the switch-summary markers.)
    if (Number.isInteger(e.id)) rt.challengePending.pops.push({ id: e.id });
  },
  'challenge-server-post': (rt, e) => {
    // [p6-SF2] XS-G8: the task-0x29 post is dead offline (BE §0: no
    // bridge route answers it — queued-never-sent), refused by name.
    // [p6-INT6] merge: HEAD fa cover leg + sf2 challenge legs (disjoint on e.k, all kept)
    if (Number.isInteger(e.id)) rt.challengePending.posts.push({ id: e.id, posted: false, refusal: 'rop6-challenge-post-offline (task 0x29 has no offline bridge route — StartNetwork kind 0x29 @0x1a1fcc queued-never-sent, BE §0)' });
  },
});

function rop6TickHarvestEvents(rt) {
  for (const e of rt.lastEvents) {
    rt.timerEvent(e); // [p6-CT] ops 213/217/218/219 + op100's select slot + the QTE/minigame resume + op211's pause
    // [p6-AS step 8] the net pump's intake: every netTask emit becomes an
    // owed exchange (op, task, args). op223's T35 runs AT EMIT (stage-2
    // order — the send precedes the form-6 park and the response has no
    // guest effect); the net-family parks pump in the busy branch below.
    rt.rop6PumpNetIntake(e, rt.net, rt.lastStart, rt.netDue);
    const handler = ROP6_TICK_EVENT_HANDLERS[e.k];
    if (handler) handler(rt, e);
  }
}

function rop6TickDoneLeg(rt, st) {
  if (st.status !== 'done' || rt.firedFrame) return null;
  // [p6-AJ] THE HUB GATE: consume the engine's one-shot byte exactly where
  // IngameEvent::Proc @0x1650e4 would. Only the ChangeMap arm (1) re-shows
  // the field (state 6 -> LoadIngameState @0x177638 -> Map::ShowField
  // @0x17764a); the exit-event arms (2/3/4 -> states 7/9/8 ([p6-AS] H-AQ1:
  // arm 2 -> SetIngameState(7) @0x165112/@0x165116, arm 3 ->
  // SetIngameState(9) @0x165106/@0x16510a — AJ had them transposed),
  // cGameState:: Push tails @0x1776f2/@0x177686/@0x177700) VOID the owed
  // fire — that is what stops a drained scene from replaying its hub on
  // every return.
  // [p6-AS] the arm is PEEKED here and consumed at the fire below: a
  // ShowField moment whose record has not landed HOLDS (the hold leg),
  // and the hold must not eat the one-shot (Proc runs once per frame
  // @0x1761de — the port's retry next frame is that next frame).
  const armPeek = rt.session.ingameArm();
  if (armPeek === 1) return 'owed';
  const arm = rt.session.consumeIngameArm();
  rt.status = 'done';
  rt.lastExitArm = arm; // [p6-AJ] observable: 0 idle-done, 2/3/4 scene-exit
  rt.publishPrint();
  return { status: 'done', block: rt.session.state().finishedBlock ?? rt.block, frame: rt.frame, crosses: rt.crosses, pending: arm };
}

function rop6TickRefusedLeg(rt, st) {
  if (st.status !== 'refused') return null;
  rt.status = 'refused';
  // [p6-AS step 6] the session's talent-hold refusal wears the loop's
  // talent-stop shape (one contract no matter which mirror caught it).
  if (st.refusal && (st.refusal.name === 'talent-fresh-hold' || st.refusal.name === 'talent-stale-hold')) {
    rt.refusal = { kind: 'talent', name: st.refusal.name, why: st.refusal.why + ' [' + st.refusal.where + ']' };
  }
  rt.publishPrint();
  return { status: 'refused', block: rt.block, frame: rt.frame, refusal: rt.refusal };
}

function rop6TickBusyScan(rt, st, coverPreStepReleased) {
  const flags = { verdictSeam: null, talentHoldStop: null, talentRetryStop: null };
  const skipMotion = rop6TickSkipFlag(rt); // [P0-09] player skip fast-forwards held parks
  for (const w of st.waits) {
    if (rt.ROP6_PLAY_VERDICT_WAITS.includes(w)) { flags.verdictSeam = w; break; }
    // [p6-TL] with the Talent form clock the 'talk' park releases exactly
    // when the device poll does (ProcessStart / ProcessSpecifyState on the
    // mirrored +0x274) — never a named stop, never an instant release.
    if (w === 'talk' && rt.talentUi) {
      if (rt.talentUi.pollDone(rt.parkedTalentOp())) rt.session.resolveTalk();
      continue;
    }
    // [p6-AS step 5] H-BB3 + [step 6] retract: a held talent 'talk' park
    // (fresh or stale) is NOT motion-released (the device holds:
    // ProcessStart reads shadow <= 4) — the block stops BY NAME below
    // (never spins; backstop — the session refuses first with the same
    // mirror, so this fires only on mirror drift).
    if (w === 'talk' && rt.talentMotionHold) { flags.talentHoldStop = w; continue; }
    // [p6-AO round 10] an op151 retry park is NOT motion-released
    // either (QuitGameStart-only release @0x15bc54 — the player's retry
    // press runs talentRetry()). The session parks it as plain 'talk'
    // motion (its mirror gates the regen via talentRetryHeld); the LOOP
    // is what stops it BY NAME here.
    if (w === 'talk' && rt.talentRetryHold) { flags.talentRetryStop = w; continue; }
    if (rt.ROP6_PLAY_TAP_WAITS.includes(w)) continue; // hold: only a player verb releases
    if (w === 'delay') continue; // clock-driven
    // [p6-banner-gate] a live goal park holds for the host banner instead of the instant motion release below
    if (w === 'goal' && rop6GoalBannerLive(rt)) continue;
    // [p6-AS step 8] net-family parks pump the offline server BEFORE
    // any release: the owed exchanges run (URL + params -> response
    // legs -> GameScript_NetCB) and the park releases iff every NetCB
    // releases. An unreleased park (an error result + its popup, r3=-1
    // releases nothing) stops BY NAME below — the host answers via
    // netPopupChoice, like a verdict seam. On shipped bytes every
    // script exchange returns 0, so walks release exactly as before.
    if (rt.ROP6_PLAY_NET_WAITS.includes(w)) {
      const pumped = rt.pumpNetParks();
      if (!pumped.released) rt.netParkHold = pumped;
      else rt.session.resolveNet();
      continue;
    }
    // [p6-FAN] gap 5: the cover park holds until the pre-step poll releases
    // (op167/168 wait leg @0x19881a: no active cover, or subtype 20 at rest).
    if (w === 'cover' && !coverPreStepReleased) continue;
    // [P0-09] live motion parks: hold until the scene motion completes
    // (rop6StepSceneFx stepped it this frame, before this scan).
    if (!rop6MotionParkReady(rt, w, skipMotion)) continue;
    const verb = rt.ROP6_PLAY_MOTION_VERBS[w];
    if (verb) rt.session[verb](); // motion completes host-side (not a player verdict)
  }
  return flags;
}

function rop6TickBusyStop(rt, flags) {
  if (rt.netParkHold) {
    const held = rt.netParkHold;
    rt.netParkHold = null;
    rt.status = 'seam';
    const popupName = held.popup ? held.popup.kind + ':task' + held.popup.task + ':result' + held.popup.result : 'parked';
    rt.refusal = {
      kind: 'net',
      name: 'rop6-net-popup:' + popupName,
      why: 'a script exchange failed (nonzero result_code) and its popup awaits a host choice — the loop never answers it (netPopupChoice), never auto-releases (r3=-1 releases nothing @0x148584)',
    };
    rt.publishPrint();
    return { status: 'seam', block: rt.block, frame: rt.frame, refusal: rt.refusal, netPopup: held.popup ?? null };
  }
  if (flags.talentHoldStop && !flags.verdictSeam) {
    rt.status = 'refused';
    const hold = rt.talentMotionHold;
    if (hold.fresh) {
      rt.refusal = { kind: 'talent', name: 'talent-fresh-hold', why: 'op' + hold.op + ' parks on a fresh shadow 0 (no prior talent in this process) at block ' + hold.block + ' — the device holds (ProcessStart @0x15a68c; the rescue is disproven, step-6 proof), so the port stops BY NAME, never spins (BB-belts.md §1+§8)' };
    } else {
      rt.refusal = { kind: 'talent', name: 'talent-stale-hold', why: 'op' + hold.op + ' parks on a stale shadow ' + hold.shadow + ' (<= 4, prior talent in this process) at block ' + hold.block + ' — the device holds (ProcessStart @0x15a68c), so the port stops BY NAME, never spins (BB-belts.md §1)' };
    }
    rt.publishPrint();
    return { status: 'refused', block: rt.block, frame: rt.frame, refusal: rt.refusal };
  }
  // [p6-AO round 10] the op151 retry hold stops BY NAME (the player
  // answers via talentRetry() — the ONLY release besides a kind-level
  // shadow>4 transition / closer completion, which clears the hold).
  if (flags.talentRetryStop && !flags.verdictSeam) {
    rt.status = 'refused';
    rt.refusal = { kind: 'talent', name: 'talent-retry-hold', why: "op151 parks at block " + rt.talentRetryHold.block + ' with retry ' + rt.talentRetryHold.retry + " armed ([form+0x2ec] @0x15c5a0 + SetState(0) @0x15c5aa) — the device holds it for the player's retry press (QuitGameStart @0x15bc54 fires the retry + SetState(5)), so the port stops BY NAME, never spins and never auto-fires" };
    rt.publishPrint();
    return { status: 'refused', block: rt.block, frame: rt.frame, refusal: rt.refusal };
  }
  return null;
}

function rop6TickVerdictLeg(rt, st, verdictSeam) {
  if (!verdictSeam) return null;
  // NO AUTO-WIN: the loop never answers a verdict park (trap #4). The
  // round-4 gate retired the 'server must answer' half of this wording —
  // nothing here needs a server (H5); what it needs is the PLAYER.
  // [p6-AC] the player's touch stream runs the MODELS (R §4 hunk (2)):
  // the QTE machine ticks every frame (press/hold/lift parity) and a
  // verdict inside one calls the §1 verb — an EARNS-relase, visible as a
  // verdict: chase, never a loop-side answer.
  const resolved = rt.pumpVerdictModels();
  if (resolved.some((r) => !r.refusal)) {
    rt.status = 'running';
    rt.refusal = null;
    rt.publishPrint();
    return { status: 'running', block: rt.block, frame: rt.frame, waits: st.waits, verdicts: resolved };
  }
  rt.status = 'seam';
  rt.refusal = { kind: 'verdict', name: 'seam:wait:' + verdictSeam, why: 'the player must earn this verdict — the loop never resolves it' };
  rt.publishPrint();
  return { status: 'seam', block: rt.block, frame: rt.frame, refusal: rt.refusal };
}

function rop6TickCrossFireLeg(rt, st) {
  // [p6-AC] with the shown map's RECORD loaded, run the engine's own legs:
  // loadField arms the record band while unlocked (@0x177ac4/@0x177ad2-@0x177ad4/
  // @0x177adc), mapFirstScript fires slot-or-band (@0x177a3c/@0x177a42/@0x177a70).
  // [p6-AO] Map::ShowField RE-LOADS the shown map (@0x177a98-@0x177aba: the
  // itte leg picks (Map+8,-1) or (Map+0xc,Map+8), bl 0x1aeaf4), then arms
  // the FRESH record's band (@0x177aca reads manager+0x54 = the NEW shown
  // field) — so a ChangeMap to a whose-record-is-resident map swaps the
  // session's field lanes BEFORE the map-first fire. Without the swap the
  // old map's band replays on the new map (round 6's single-record model
  // did exactly that).
  // [P6-C04] THE HOLD HAS NO FALLBACK (HL-04). THEATER Map::ShowField @0x1c9084 runs
  // cSlm::ShowField (bl @0x1c90aa: DestroyField + CreateField @0x204a0e over the record
  // tree, the sprite children's synchronous set load AddItemForLoading/LoadItems
  // @0x203aaa/@0x203ab4) to completion, THEN reads the NEW field's band (ldr r1,[r3,#0x20]
  // @0x1c90c2 off cSlm+0x54/+0x50 @0x1c90ba/@0x1c90da; skipped while locked, cbnz
  // @0x1c90b6) and tail-calls RunMapFirstScript (b.w @0x1c90d6), all inside the one
  // IngameMain::Run whose IngameEvent::Proc saw arm 1 (SetIngameState(6) @0x1b626a ->
  // LoadIngameState @0x1c8e3a -> @0x1c8cfe); the arm is cleared after it (strb @0x1b6248).
  // The device never waits, so no wait may end in a fire: the moment holds (arm peeked,
  // never consumed; the old field stays shown) until the record AND its art are resident
  // (fieldLoadState), then fires the NEW band exactly once. A loader failure, or a hold
  // past ROP6_FIELD_HOLD_FRAMES ticks, is REPORTED on the refusal surface
  // (holdShowFieldMoment); the hold goes on.
  const need = rt.showFieldNeededMap();
  if (need !== null) {
    const ld = rt.fieldLoadState(need);
    if (!ld.ready) return rt.holdShowFieldMoment(need, ld);
  }
  rt.fieldHold = null;
  rt.session.consumeIngameArm(); // the owed moment fires (the peek above was 1)
  rt.showFieldSwap(true); // [p6-KFAN21] mid-tick: this tick's paint is the fresh clocks' first Draw
  // [p6-AS step 8] H-AV24-4: the never-loaded case fires IMMEDIATELY
  // (no stale band to replay — nothing is loaded — so no hold), but
  // the fallback is NAMED (staleField + the staleFires count), never
  // silent: the device NEVER fires record-less (cSlm resident @0x1af740),
  // so a record-less fire is always a port-side gap worth counting.
  // [P6-C04] a host loop created with holdUnshownField waits here too (showFieldNeededMap).
  const recordLessNeed = rt.lastMap !== null && !rt.fieldRecords.has(rt.lastMap) ? rt.lastMap : null;
  if (recordLessNeed !== null) rt.staleFires += 1;
  const fs = rt.session.fieldState();
  // RunMapFirstScript reads Map+0x18 FIRST (@0x177a3c): an armed slot fires
  // RAW (@0x177a42-@0x177a44) whether or not the shown record is on hand;
  // only the slot==-1 leg needs a band (@0x177a70-@0x177a74 = the CURRENT
  // [Event+4] — by now the record is resident and the band is armed; the
  // only record-less fire left is the walker's never-loaded leg above (no
  // field shown, holdUnshownField off), named and counted).
  const armedSlot = fs.loaded && fs.firstScript >= 0;
  const via = fs.loaded && (rt.lastMap === null || fs.fieldNo === rt.lastMap) ? 'map-first' : (armedSlot ? 'map-first-slot' : 'show-field');
  const target = via === 'show-field' ? rt.session.defOffsetState().defOffset : rt.session.mapFirstScript().fired;
  const r = rt.chaseCross(target, via);
  rt.publishPrint();
  if (recordLessNeed !== null) return { ...r, from: st.block, staleField: recordLessNeed };
  return { ...r, from: st.block };
}

function rop6LoopTick(rt, opts) {
  // [P6-C05] opts.eventPaused = GameUtilUtil::IsInGameEventPause @0x1e6038 for this frame (the host's predicate:
  // a visible CommonPop form 3 / InGameMenu form 0x11, or a live Tutorial). Absent = false (every existing caller).
  const eventPaused = !!(opts && opts.eventPaused === true);
  rt.frame += 1;
  rt.firedFrame = false;
  if (!rt.talentUiStop) rt.selectClosePass(); // [P6-C03] the UI pass of the previous device frame (cflUi::Process @0x23dc30 runs before its Draw = timerPass)
  if (!rt.talentUiStop) rt.timerPass(rt.frame - 1); // [p6-CT] the previous frame's DrawTimer pass; its fire is chased BEFORE this frame's Run, [p6-INT3] TL x CT: never while TL's no-form stop holds (nothing ticks)
  rt.firedFrame = false; // [p6-CT] so the status snapshot below is fresh (not a mid-frame chase)
  rop6TickCoverNudge(rt);
  const budget = rop6TickBudgetRefusal(rt);
  if (budget) return budget;
  if (rt.talentUiStop) { rt.lastEvents = []; return rt.talentUiStopped(); } // [p6-TL] the no-form stop holds (nothing ticks, nothing releases)
  const nowMs = Math.trunc(Number(rt.now()));
  // [p6-TL] one guest tick of the Talent form BEFORE the script poll (the
  // form's OnProcess/ProcessTick run in the UI pass); its fires queue as
  // verdict-fire events the chase below takes this frame.
  if (rt.talentUi) for (const f of rt.talentUi.tick({ eventPaused })) rt.applyTalentUiFire(f);
  // [P6-C05] ScriptPlay::RunOneTickImpl @0x198418 asks IsInGameEventPause first (bl @0x19842e) and returns 0 while
  // it holds (cbz r6 @0x198436 not taken -> pop @0x198438): no op runs, no park is polled (the talent
  // ProcessStart/ProcessSpecifyState polls sit behind it, tbh @0x19849e), no fired script starts.
  if (eventPaused) return rt.pausedFrame();
  rop6ReleaseRetiredGoalPark(rt);
  const st = rt.session.tick(nowMs);
  rt.lastEvents = rt.session.takeEvents(); // this frame's ops: op114/116/198 emit {k:'save'}
  rt.netDue = []; // [p6-AS step 8] this frame's owed script exchanges (rebuilt below)
  // [p6-AS] a HELD moment persists across ticks: the session reports done
  // only on the drain tick (later ticks idle), so the hold — not the
  // tick-local flag — carries the owed fire. Cleared at the fire, the
  // stale fallback, startBlock and startEpisode.
  let owedCrossFire = !!rt.fieldHold;
  rop6TickHarvestEvents(rt);
  if (rt.talentUiStop) return rt.talentUiStopped(); // [p6-TL] a no-form talent op this frame: stop BY NAME before any release
  rt.rop6TickScene(rt.sceneFx, rt.lastEvents, { fieldView: rt.fieldView, tables: rt.tables, session: rt.session, frame: rt.frame, measureBytes: rt.measureBytes, pausedFrame: false, published: rt.published, audio: rt.audio, coverLane: rt.coverLane, costumeCatalog: rt.costumeCatalog, sprites: rt.sprites, holdMotionParks: rt.holdMotionParks === true });
  // [p6-INT6] merge: TL early-return above (unchanged), fa cover-art block below.
  const coverPreStepReleased = rt.frameClocks(); // [P6-C05] fan/cover/ProcSound, shared with pausedFrame
  rt.refusal = st.refusal ?? null;
  const doneLeg = rop6TickDoneLeg(rt, st);
  if (doneLeg === 'owed') owedCrossFire = true;
  else if (doneLeg) return doneLeg;
  const refusedLeg = rop6TickRefusedLeg(rt, st);
  if (refusedLeg) return refusedLeg;
  if (st.status === 'seam' && st.refusal) { rt.status = 'seam'; rt.publishPrint(); return { status: 'seam', block: rt.block, frame: rt.frame, refusal: st.refusal }; }
  if (st.status === 'busy') {
    const flags = rop6TickBusyScan(rt, st, coverPreStepReleased);
    const stop = rop6TickBusyStop(rt, flags);
    if (stop) return stop;
    const verdict = rop6TickVerdictLeg(rt, st, flags.verdictSeam);
    if (verdict) return verdict;
    // Running/parked (tap hold or motion in flight): stays live; the block
    // advances only when the player answers a tap wait or the waiter releases.
    rt.status = 'running';
  }
  if (owedCrossFire) return rop6TickCrossFireLeg(rt, st);
  rt.publishPrint();
  return { status: rt.status, block: rt.block, frame: rt.frame, waits: st.waits };
}
/** [P6-C05] the frame's non-script clocks, moved verbatim from tick(): the fan sprite clocks, the cover lane step
 *  with its art hold, and ProcSound. One call per loop tick, paused or not (tests/rop6-audio-mobile pins ProcSound
 *  once per tick). Returns the cover poll's pre-step snapshot for the busy branch. */
function rop6LoopFrameClocks(rt) {
  // [p6-FA] MF3: the device never draws a wipe without its sprite — the cover's Init
  // loads the set synchronously (GameUtilDraw::SetSprite @0x1f4220: AddItemForLoading /
  // LoadItems @0x1f428c-@0x1f42ac) and the first GetImage loads the pixels in the same
  // frame (cGameImageSet::GetImage @0x24badc -> ReqImageLoadToSmartLoader @0x2427f0 =
  // AddItemForLoading(1) @0x242804 + LoadItems(1) @0x24280c, re-checked @0x24bb1e). The
  // port streams the art, so the lane waits (the device frame is blocked in that load)
  // until the host reports it resident; past the hold budget it runs, counted by name.
  rt.fanTick(); // [p6-FAN] the sprite clocks (guest ticks; paint only reads)
  // [p6-FAN] gap 5: snapshot the cover poll BEFORE the step (the device poll
  // @0x19881a sees the pre-Update state; the 'cover' park below gates on this).
  const coverPreStepReleased = rt.coverLane.released();
  const coverArt = !rt.coverLane.busy() || rt.artIsReady({ kind: 'cover' });
  rt.coverArtWait = coverArt ? 0 : rt.coverArtWait + 1;
  if (coverArt || rt.coverArtWait > rt.ROP6_FIELD_HOLD_FRAMES) {
    if (rt.coverArtWait === rt.ROP6_FIELD_HOLD_FRAMES + 1) rt.artLate.cover += 1;
    const coverStep = rt.coverLane.step(); // [p6-FA] one device frame of the cover object
    // [p6-FAN] gap 3: this step's wipe nudge stages for the TOP of next tick
    // (Draw_N shows pre-Update; latest wins — one step per tick anyway).
    if (coverStep && coverStep.nudge && rt.fieldView) {
      rt.coverNudgePending = { dx: coverStep.nudge.dx, dy: coverStep.nudge.dy, view: rt.fieldView };
    }
  } else rt.artHolds.cover += 1;
  // [p6-AU] ProcSound() @T 0x18e56c: ONE retrigger/volume-ramp step per guest frame, AFTER this frame's script
  // sound commands ran (IngameMain::Run calls it last, @T 0x1c776e) — the loop tick is the stepped 30 fps guest tick.
  rt.audioTick(); // [p6-INT6] merge: aua's ProcSound step runs last, after the TL/fa blocks above
  return coverPreStepReleased;
}
/** [P6-C05] a frame under IsInGameEventPause. The Talent clock already ticked (paused). The script does not
 *  (RunOneTickImpl @0x198418 returns 0 at its head), so no op, no event, no park poll, no owed exchange, no
 *  ShowField moment and no verdict-model pump runs. A fire the paused clock produced (a pair outro, a restart-card
 *  colour-back end: sprite-group motions run on) stays queued in the session and is chased on the first unpaused
 *  frame, after session.tick, exactly where an unpaused frame chases it. */
function rop6LoopPausedFrame(rt) {
  rt.lastEvents = [];
  rt.netDue = [];
  rt.frameClocks();
  rt.publishPrint();
  return { status: rt.status, block: rt.block, frame: rt.frame, waits: rt.session.waits(), paused: 'event' };
}
export function rop6RegisterTickRt(rt) {
  rt.motionParkReady = (...args) => rop6MotionParkReady(rt, ...args);
  rt.pumpNetParks = (...args) => rop6LoopPumpNetParks(rt, ...args);
  rt.chaseCross = (...args) => rop6LoopChaseCross(rt, ...args);
  rt.startBlock = (...args) => rop6LoopStartBlock(rt, ...args);
  rt.tick = (...args) => rop6LoopTick(rt, ...args);
  rt.frameClocks = (...args) => rop6LoopFrameClocks(rt, ...args);
  rt.pausedFrame = (...args) => rop6LoopPausedFrame(rt, ...args);
}
