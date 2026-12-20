// Pack 6 play-loop verdict models: QTE build/advance, talent press/retry
// and minigame input routing, moved out of the play-loop factory onto `rt`.
import { roP6QteSpec, createRoP6QteModel } from '../core/minigames/qte.js';


// [p6-AUA] M2: the machine's ChangeState mirror — a direct state.mode on keypad/pass, the read() mirror
// on dial/lockpick (closure-private there), undefined on the modeless games (roll/scratch: sync verdicts,
// no mid-judgment states). Read-only (the MG snapshot already calls read() every frame).
function rop6LoopMgModeOf(rt, st) {
  if (!st) return undefined;
  if (typeof st.mode === 'number') return st.mode;
  if (typeof st.read === 'function') {
    try {
      const r = st.read();
      if (r && typeof r.mode === 'number') return r.mode;
    } catch { /* expected: a read refusal leaves the mode unknown (modeless treatment) */ }
  }
  return undefined;
}
// kind -> Promise (started at most once)
function rop6LoopEnsureQteWidget(rt, kind) {
  // The LoadImgSet moment for kind (rush/release only — tab is baked, the
  // rest carry no circle). Starts the transport read once; the live getter
  // on the model's geom picks the height-half up when it lands.
  const img = rt.QTE_WIDGET_IMG[kind];
  if (!img || rt.qteWidgetLoads.has(kind)) return rt.qteWidgetLoads.get(kind) ?? null;
  if (typeof rt.boot?.assets?.loadImage !== 'function') return null;
  const p = rt.boot.assets.loadImage(img.set, img.frame).then((got) => {
    // +0x74>>1 @0x1a3d2c (rush) / @0x1a3c2c (release) — HEIGHT half, not width.
    rt.qteRadiusByKind[kind] = got.h >> 1;
    return rt.qteRadiusByKind[kind];
  }).catch(() => false);
  rt.qteWidgetLoads.set(kind, p);
  return p;
}
// ---- [p6-AC] verdict models (R §4 hunk (2): build from the emitted park
// events, drive with the REAL touch stream, release with the §1 verbs) ----
/** The press/hold/lift event a single model.tick() sees THIS frame
 *  (cflInput parity above). null = an idle frame — the release-fill leg
 *  drains the fraction (vmls @0x1a3bc6) and timing just oscillates. */
function rop6LoopFrameTouch(rt, input) {
  if (input) {
    // [p6-QX] a touch event is a cflInputSingleTouchParser EDGE between frames (TDown @0x27b590 / TMove @0x27b5e0 /
    // TUp @0x27b5b4): the model queues it for its NEXT frame and never runs a frame for it (QX1 §2). `held` moves
    // in qteTouch, whether or not a quick-time is live. An unknown phase is nothing (no frame).
    if (input.phase === 'press') return { press: true, x: input.x, y: input.y };
    if (input.phase === 'moved') return { move: true, x: input.x, y: input.y };
    if (input.phase === 'release') return { lift: true, x: input.x, y: input.y };
    return null;
  }
  return rt.held ? { x: rt.held.x, y: rt.held.y } : null; // [p6-QX] the frame: IsTouchPressed @0x27b824 polled once per guest tick
}
function rop6LoopBuildQteModel(rt, e) {
  // [p6-AJ] AB §6 hunk (2): op138 Play_Slide's node string arrives resolved on
  // the park event (vm keyTextOf); without it the committed model keeps its
  // named nodesWhy refusal — the slide never wins on a guessed chain.
  const spec = roP6QteSpec(e.op, e.bytes, { keyText: e.keyText });
  if (!spec) return null; // unknown op — the vm would not have parked on it
  if (spec.kind === 'tabRushNode') { // op140: append to the LIVE TabRush
    if (rt.verdicts.qte && rt.verdicts.qte.kind() === 'tabRush') rt.verdicts.qte.addNode(spec);
    return null; // @0x1a9b0c guard: with no TabRush live the engine no-ops
  }
  // Play_* — the fresh singleton (Play_* news one; the previous is gone with
  // its verdict — the release below nulls the slot on every resolve).
  // Geometry: the port-centre default the committed model itself documents
  // (widget % anchors refused @0x1a7b78); a host may supply the refused
  // numbers (timing normalization, fill rate) through opts.qteGeomFor(spec).
  // The port-centre anchor: the engine places the widget at the VIEWBOX
  // halves (GetViewBoxHW @0x19fa84 / HHEv @0x19faac — the same pair the
  // heartbeat lane uses @0x15a73e); the exact per-percentage anchors are
  // REFUSED (@0x1a7b78), so the live surface centre is the geometry, never
  // a fixed pixel.
  const geom = { cx: rt.surface.width / 2, cy: rt.surface.height / 2, ...(typeof rt.qteGeomFor === 'function' ? (rt.qteGeomFor(spec) || {}) : {}) };
  // [p6-AO] AG hunk applied ([p6-AS] lazy): when the host did not pin the
  // radius, the loop resolves it per kind from the bytes above — a LIVE
  // getter so the async widget read lands into the ALREADY-LIVE model (the
  // model reads geom.radius inside every inside() call). The read STARTS
  // here, at the element-construction moment (the Play_* arm), never at
  // loop construction — a tab verdict reads nothing at all.
  rt.ensureQteWidget(spec.kind);
  if (geom.radius === undefined && (rt.QTE_WIDGET_IMG[spec.kind] || rt.QTE_BAKED_RADIUS[spec.kind])) {
    // [p6-QX2 MF1] undefined until the staged read lands (was `?? 0`): a 0 radius/rate is undrawable and
    // unhittable, and the device never runs a frame of the element with one — LoadImgSet @0x1f44bc runs
    // synchronously (bl LoadImgSet @0x1f8af4/@0x1f8974) inside Rush C1 @0x1f8a6c / Release C1 @0x1f88e8, before APPEAR is entered @0x1ffcae.
    // The model freezes on the unresolved widget (createTimerFamilyModel) instead of timing out the
    // cold first rush/release of a session while containers/image02.png is still in flight.
    Object.defineProperty(geom, 'radius', {
      enumerable: true,
      configurable: true,
      get: () => rt.qteRadiusByKind[spec.kind],
    });
  }
  // [p6-AS step 5] H-BA1 (AV7-confirmed well-formed, adapted to the
  // committed spec+geom shape): the geometry the model resolves
  // scale/rate/window from. surfaceW/surfaceH ride the live surface
  // (the engine reads the letterboxed 5:3 frame; equal on 5:3 incl. the
  // port 1280x768 — AV7 D3, no shipped impact; the model needs BOTH —
  // roP6QteFrameWidth nulls unless both dims resolve, so surfaceW alone
  // would leave the stage inert). widgetH is a LIVE getter mirroring
  // the effective radius (2 * radius: rush/release 2*144 when the
  // widget lands, tab 2*75 = 150 by fiat per BA §7, timing/slide 0 —
  // no circle lane) — a live NUMBER getter like radius itself, not the
  // hunk's { value } object (the committed model takes typeof number
  // only — roP6QteFillRate nulls otherwise). No new reads: everything
  // rides values the loop already holds (a host qteGeomFor override
  // still wins).
  if (geom.surfaceW === undefined) geom.surfaceW = rt.surface.width;
  if (geom.surfaceH === undefined) geom.surfaceH = rt.surface.height;
  if (geom.widgetH === undefined) {
    // [p6-QX2 MF1] undefined until the radius lands (was `2 * (radius ?? 0)`): keeps roP6QteFillRate null
    // (not 0) while the widget is in flight, so the element freezes instead of running APPEAR/CURRENT.
    Object.defineProperty(geom, 'widgetH', {
      enumerable: true,
      configurable: true,
      get: () => (Number.isFinite(geom.radius) ? 2 * geom.radius : undefined),
    });
  }
  if (geom.paused === undefined) {
    Object.defineProperty(geom, 'paused', {
      enumerable: true,
      configurable: true,
      get: () => Boolean(rt.eventPaused || rt.tutorialActive || (rt.talentUi && rt.talentUi.state().eventPaused)),
    });
  }
  if (geom.onSfx === undefined) {
    geom.onSfx = (ev) => {
      if (!ev || !rt.audio) return;
      try {
        // PlayTouchSE targets FX slot 2 at vol 100 (stop, setvol, play).
        if (ev.op === 'stop') rt.audio.stopChannel?.(1, 2);
        else if (Number.isInteger(ev.id) && ev.id >= 0) {
          rt.audio.stopChannel?.(1, 2);
          rt.audio.chSetVol?.(1, 2, 100);
          rt.audio.chPlaySound?.(1, 2, ev.id, 1);
        }
      } catch { /* expected: best-effort headless audio */ }
    };
  }
  if (geom.patchPolicy === undefined) geom.patchPolicy = rt.patchPolicy;
  const model = createRoP6QteModel(spec, geom);
  rt.verdicts.qte = model;
  rt.verdicts.qteSpec = spec;
  return model;
}
const ROP6_MINIGAME_END_SOUNDS = Object.freeze({
  dialLock: { win: 'minigame_diallock_success', lose: 'minigame_diallock_fail' },
  passDecode: { win: 'minigame_passdecoder_success', lose: 'minigame_passdecoder_fail' },
  keypad: { win: 'minigame_keypad_success', lose: 'minigame_keypad_fail' },
  lockpick: { win: 'minigame_lockpick_success' },
  rollNumber: { win: 'minigame_rolllock_success' },
  scratch: { win: 'minigame_scratch_success' },
  jigsaw: { win: 'minigame_jigsaw_success' },
});

function rop6MinigameEndSoundName(rt, scp) {
  const mgEnd = rt.mgEnd;
  if (!mgEnd || !mgEnd.game || !Number.isInteger(scp)) return null;
  const entry = ROP6_MINIGAME_END_SOUNDS[mgEnd.game];
  if (!entry) return null;
  if (scp === mgEnd.win) return entry.win;
  if (entry.lose && scp === mgEnd.lose) return entry.lose;
  return null;
}

function rop6AdvanceQteVerdict(rt, input, out) {
  if (!rt.verdicts.qte) return;
  const m = rt.verdicts.qte;
  const t = rt.frameTouch(input);
  if (!input || t) m.tick(t); // [p6-QX] null input = the guest tick's frame; an event = a queued edge (no frame)
  const v = m.verdict();
  if (v === 1 || v === 2) {
    const scp = (v === 1 ? rt.verdicts.qteSpec.win : rt.verdicts.qteSpec.lose) | 0;
    const r = rt.session.resolveQte(v, scp);
    out.push({ kind: 'qte', verdict: v, scp, refusal: r.refusal ?? null });
    // destroy-after-run @0x1a9bd8. [p6-QX] supersedes [p6-QT]'s `held = null` here: `held` is now the real finger
    // (every lift reaches qteTouch), and the parser's pressed bit outlives any element on the device — a finger
    // still down when one quick-time ends is still pressed for the next one.
    if (!r.refusal) { rt.verdicts.qte = null; rt.verdicts.qteSpec = null; }
  }
}

function rop6PlayMinigameEndSound(rt, scp) {
  const endName = rop6MinigameEndSoundName(rt, scp);
  if (endName && !rt.mgEnd.quiet) { try { rt.audio?.playUISound?.(endName); } catch { /* expected: best-effort headless host optional */ } }
}

/** Advance + harvest: when a model reports a verdict/done, call the §1 verb
 *  with its script id; the verb emits verdict-fire, the NEXT tick chases it
 *  through the band lane (one mechanism for every cross). */
function rop6LoopAdvanceVerdictModels(rt, input) {
  const out = [];
  rop6AdvanceQteVerdict(rt, input, out);
  if (rt.verdicts.minigame && rt.verdicts.minigame.state.done) {
    const scp = rt.verdicts.minigame.state.verdictScp;
    // [p6-AUA] O-11: the terminal state sounds (the earned verdict selects the __ChangeState leg: dial
    // minigame_diallock_success/fail (bl @T 0x1faf06/0x1faf40), pass minigame_passdecoder_success/fail
    // (bl @T 0x1fcd28/0x1fcd6c), lockpick minigame_lockpick_success (bl @T 0x1f6b7a), keypad
    // minigame_keypad_success/fail (bl @T 0x1ff0de/0x1ff12e); rollNumber/scratch/jigsaw play their
    // success only (bl @T 0x1fe11e/0x1f9762/0x1f54a0 — no _fail string exists in the binary for any
    // of the three). A cancel-quieted terminal (mgEnd.quiet, M2) plays nothing — the router's linked
    // *_close_btn was the cancel's only sound; the scp below still fires (verdict, not audio).
    rop6PlayMinigameEndSound(rt, scp);
    const r = rt.session.resolveMinigame(scp);
    out.push({ kind: 'minigame', scp, refusal: r.refusal ?? null });
    if (!r.refusal) { rt.verdicts.minigame = null; rt.mgEnd = null; } // the panel ran OnDraw and closed
    else if (rt.mgEnd) { rt.mgEnd.quiet = false; } // [p6-AUA] AUA4 hardening: a refused release must not leave a cancel-quiet set past the terminal
  }
  return out;
}
/** THE PLAYER'S QTE TOUCH (one PRESS per tap; the held point per frame for
 *  the release game; {phase:'release'} = the lift the slide commits on). */
function rop6LoopQteTouch(rt, phase, x, y) {
  // [p6-QX] THE FINGER IS THE PARSER STATE, quick-time or not (QX1 §2): a down sets the pressed bit at its point
  // (cflInputEventTDown::UpdateMask @0x27b590 `orr #0x42`), a move moves it (TMove @0x27b5e0), a lift clears it
  // (TUp @0x27b5b4 `bic #2`) — so `held` is the real finger, which the frame pump hands the model once per guest
  // tick (IsTouchPressed @0x27b824, polled by QTEElementRelease::__UpdateProc_Current @0x1f800e-@0x1f801e), never
  // a replayed gesture. This also retires the stale-hold defect (TQ1 H-TQ1 / TX1 F6): every lift clears it.
  if (phase === 'press') rt.held = { x, y };
  else if (phase === 'moved') { if (rt.held) rt.held = { x, y }; }
  else if (phase === 'release') rt.held = null;
  if (!rt.verdicts.qte) return { status: 'no-qte' }; // nothing armed (Update @0x1a9bc2 returns 1 — byte-faithful no-op)
  const resolved = rt.advanceVerdictModels({ phase, x, y });
  return { status: 'fed', verdicts: resolved };
}
/** THE PLAYER'S TALENT PRESS (0 = TRUE/정답, 1 = LIE/거짓 — the four
 *  _sgYesBut/_sgNoBut thunks @0x15b438-@0x15b45c route to
 *  SelectTrueLieBut(a) @0x15b394; the fire is QuitSelectState @0x15bc9c:
 *  GetSelectScpNum(answer) @0x15a5f8 -> RunEventScript @0x15bcc0).
 *  [p6-AS step 5] H-BB3: the press fires MODELESSLY (BB §2: press ->
 *  sprite-end -> SendPingPong(0x31) -> NetCB(0x31) -> QuitSelectState ->
 *  triple[answer]) — it answers no park (the script parks are 'talk'
 *  motion now). Presses BEFORE the panel opens (shadow <= 4, no op145
 *  yet) are IGNORED (the timer-panel bit15 gate @0x15b39e-@0x15b3a0);
 *  a fire moves the shadow to 5 (SetState(5) @0x15bcc6). The model's
 *  once-guard is per-question: every op145 re-arms it (routeTalentEvent).
 */
function rop6LoopTalentPress(rt, which) {
  // [p6-TL] with the form clock the press is SelectTrueLieBut @0x1ac1f8:
  // accepted only while the timer panel shows (after the pair's 9-tick
  // intro), then the pair's outro -> QuitSelectState fires the leg on a
  // later tick (applyTalentUiFire) — never an instant fire.
  if (rt.talentUi) {
    const r = rt.talentUi.press(which);
    if (r && r.status === 'pressed') {
      try { rt.audio?.playUISound?.('talent_press_select_btn'); } catch { /* expected: best-effort headless host optional */ }
    }
    return { status: r.status, which, why: r.why ?? null, shadow: rt.talentUi.state().state };
  }
  const m = rt.verdicts.talent;
  if (!m) return { status: 'no-talent' };
  if (rt.talentShadow <= 4) return { status: 'ignored', which, shadow: rt.talentShadow }; // panel closed — the press never reaches SelectTrueLieBut (@0x15b39e gate)
  if (m.state.resolved) return { status: 'already-answered' };
  // [p6-AUA] O-11: the press reaches SelectTrueLieBut -> PlayUISoundFx talent_press_select_btn @T 0x1ac246
  // (row 168, id 456). No port tap surface yet — the verb sounds for the future surface.
  try { rt.audio?.playUISound?.('talent_press_select_btn'); } catch { /* expected: best-effort headless host optional */ }
  // With the triple armed (op145 @0x15c78a-@0x15c79a) QuitSelectState runs
  // GetSelectScpNum(answer) @0x15a5f8; UNARMED it is the -1 sentinel leg —
  // NO script runs (@0x15bcb0 beq skips the fire) but the shadow still
  // advances to 5 (the SetState(5) tail @0x15bcc6 is unconditional).
  const scp = m.state.scripts ? m.answer(which, { armed: true }) : null;
  rt.talentShadow = 5; // QuitSelectState @0x15bcc6 (BB §2; BB-sourced address)
  rt.talentRetryHold = null; // [p6-AO round 10] shadow 5 releases the kind incl. any op151 park
  const r = rt.session.resolveTalent(scp === null || scp === undefined ? -1 : scp);
  return { status: r.refusal ? 'refused' : 'answered', which, scp: scp === null || scp === undefined ? -1 : scp, shadow: rt.talentShadow, refusal: r.refusal ?? null };
}
/** [p6-AO round 10] THE PLAYER'S RETRY PRESS after a talent bad end: the
 *  port's QuitGameStart @0x15bc54. Fires ONLY behind an armed op151 hold
 *  (else `rop6-talent-retry-unarmed` — the device has no retry press with
 *  no form); reads the retry id from the talent model's [form+0x2ec]
 *  mirror, runs the session's guarded fire + SetState(5) + kind release
 *  (session.talentRetryFire), then the one-shot `str -1,[r4,#0x2ec]`
 *  @0x15bc78-7c (model.setRetry(-1)) and clears the loop hold. A -1 retry
 *  (armed-then-fired) still advances the shadow to 5 and releases, firing
 *  nothing — exactly the beq @0x15bc66-68 leg. The UI choreography
 *  between the press and QuitGameStart (_sgRestart motion ends ->
 *  SetState(2/3/4) @0x15be10/3a/5c -> the state-4 bpl leg @0x15b7ce -> the
 *  QuitGameStart tail @0x15b8ca) collapses into this one verb: the
 *  intermediate shadows (2/3/4) all hold the ProcessStart poll (<= 4),
 *  so only the fire + SetState(5) are script-visible. NEVER auto-called.
 */
function rop6LoopTalentRetry(rt) {
  // [p6-TL] with the form clock the retry is AUTOMATIC (the restart card ->
  // QuitGameStart @0x1acab8 fires [form+0x2ec]); there is no player press.
  if (rt.talentUi) return { status: 'refused', why: 'rop6-talent-retry-automatic (the restart card fires the retry by itself: ChangeGauge @0x1ac2cc -> EndTitleGaugeChange @0x1acbcc -> QuitGameStart @0x1acab8)' };
  const m = rt.verdicts.talent;
  if (!m || !rt.talentRetryHold) return { status: 'refused', why: 'rop6-talent-retry-unarmed (QuitGameStart @0x15bc54 runs only behind an armed op151 retry — no hold, no fire, no state change)' };
  const scp = m.state.retryScp;
  if (scp === null || scp === undefined) return { status: 'refused', why: 'rop6-talent-retry-unarmed (the [form+0x2ec] mirror was never armed — no fire, no state change)' };
  const r = rt.session.talentRetryFire(scp | 0);
  if (r.refusal) return { status: 'refused', why: r.refusal };
  m.setRetry(-1); // the one-shot clear (str -1,[r4,#0x2ec] @0x15bc78-7c; idempotent on the -1 leg)
  rt.talentShadow = 5; // SetState(5,-1) @0x15bc54-5e (mirrors the session's move)
  rt.talentRetryHold = null;
  return { status: r.fired === null || r.fired === undefined ? 'released' : 'fired', scp: scp | 0, fired: r.fired ?? null, shadow: rt.talentShadow };
}
function rop6MinigameQuietAfter(rt, action, st, doneBefore, modeBefore) {
  if (action === 'cancel') {
    const changed = st.done !== doneBefore || rt.mgModeOf(st) !== modeBefore;
    rt.mgEnd.quiet = changed && !doneBefore && modeBefore !== 1 && modeBefore !== 2;
    return;
  }
  if (action === 'tick') return;
  const modeAfter = rt.mgModeOf(st);
  if ((modeAfter === 1 || modeAfter === 2) && modeAfter !== modeBefore) rt.mgEnd.quiet = false;
}

/** THE PLAYER'S MINIGAME HANDS: route one action to the live machine
 *  (keypad digit/back/enter, roll(i,delta), dial rotate/nextDigit, scratch,
 *  lockpick setPins/check, cancel) and harvest a terminal state — the panel
 *  OnDraw leg then runs the pending slot (resolveMinigame). */
function rop6LoopMinigameInput(rt, action, ...args) {
  const m = rt.verdicts.minigame;
  if (!m) return { status: 'no-minigame' };
  const st = m.state;
  // `cancel` lives on the model's API (m_sgCancelBtn__OnAction thunks
  // @0x1a9694/@0x1a88fc — the lose-pending leg), the per-game hands on state.
  const fn = typeof action === 'function' ? action : (action === 'cancel' ? m.cancel : st[action]);
  if (typeof fn !== 'function') return { status: 'refused', why: `rop6-minigame-no-action:${String(action)} (${st.game})` };
  // [p6-AUA] M2: arm/clear the cancel quiet (see the mgEnd note). A cancel that changed a not-done machine
  // outside a judgment state quiets the terminal the cancel itself produces — including the ticked outros
  // (keypad/pass 11 ticks, dial 10), which complete on LATER 'tick' feeds, long after a call-scoped hold
  // would have restored; a no-op cancel (lockpick's non-action, an already-done machine) and a cancel
  // inside a judgment pause (the success/fail already sounded on entry) leave the terminal sounding.
  const quietWatch = typeof action === 'string' && rt.mgEnd && (action === 'cancel' || rt.mgEnd.quiet);
  const doneBefore = quietWatch ? st.done : false;
  const modeBefore = quietWatch ? rt.mgModeOf(st) : undefined;
  const out = fn.call(action === 'cancel' ? m : st, ...args);
  if (quietWatch) rop6MinigameQuietAfter(rt, action, st, doneBefore, modeBefore);
  // [p6-AUA] AUA4 MF1: the dial commit leg (wheels remain) plays minigame_diallock_dial_match — tail b.w
  // @T 0x1fb0fa <- blt @T 0x1fb02a <- commit (sb!=0, r1=1 @T 0x1fb158). enter() returns
  // {committed:true, matched:null} exactly on this leg (minigame.js:749); the final-wheel commit
  // (matched:true/false) sounds only via the success/fail harvest. Best-effort like the harvest.
  if (typeof action === 'string' && action === 'enter' && st.game === 'dialLock' && out && out.committed === true && out.matched === null) {
    try { rt.audio?.playUISound?.('minigame_diallock_dial_match'); } catch { /* expected: best-effort headless host optional */ }
  }
  const resolved = rt.advanceVerdictModels(null);
  // [p6-AUA] O-11: surface the model's own feed result (dial enter's {committed, ...}, ...) to the caller.
  // [AUA3 M3, narrowed AUA4: the dial roll/match ROTATION tails (b.w @T 0x1fb09a/0x1fb0be) stay refused
  // (R21): the match edge needs the frame-consumed [0x1d7] latch + per-move-event granularity, i.e. model state
  // this surface cannot carry. Handoff to the model lane (record AUA3-5).]
  return { status: 'input', resolved, out: out === undefined ? null : out };
}
/** The park a verdict kind is waiting on may only free through the player's
 *  models; the QTE machine ticks every frame (hold-to-fill, oscillation).
 *  Returns the frame's earned releases so tick() can drop the seam. */
function rop6LoopPumpVerdictModels(rt) {
  return rt.verdicts.qte ? rt.advanceVerdictModels(null) : [];
}
/** The live verdict surface for the painter/host: kind, phase, plan ops
 *  (dim + set-225/155/145 sprites), and the verdict byte. */
function rop6LoopVerdictState(rt) {
  return {
    qte: rt.verdicts.qte ? { kind: rt.verdicts.qte.kind(), verdict: rt.verdicts.qte.verdict(), plan: rt.verdicts.qte.plan(), spec: rt.verdicts.qteSpec ?? null, state: rt.verdicts.qte.state } : null,
    talent: rt.verdicts.talent ? { beat: rt.verdicts.talent.state.beat, stages: rt.verdicts.talent.state.stages, resolved: rt.verdicts.talent.state.resolved, plan: rt.verdicts.talent.plan(), shadow: rt.talentShadow } : null, // [p6-AS step 5] H-BB3: shadow = the +0x274 mirror (additive field; the machine persists across blocks now)
    minigame: rt.verdicts.minigame ? { game: rt.verdicts.minigame.state.game, done: rt.verdicts.minigame.state.done, refused: rt.verdicts.minigame.state.refused ?? null } : null,
  };
}
export function rop6RegisterVerdictsRt(rt) {
  rt.mgModeOf = (...args) => rop6LoopMgModeOf(rt, ...args);
  rt.ensureQteWidget = (...args) => rop6LoopEnsureQteWidget(rt, ...args);
  rt.frameTouch = (...args) => rop6LoopFrameTouch(rt, ...args);
  rt.buildQteModel = (...args) => rop6LoopBuildQteModel(rt, ...args);
  rt.advanceVerdictModels = (...args) => rop6LoopAdvanceVerdictModels(rt, ...args);
  rt.qteTouch = (...args) => rop6LoopQteTouch(rt, ...args);
  rt.talentPress = (...args) => rop6LoopTalentPress(rt, ...args);
  rt.talentRetry = (...args) => rop6LoopTalentRetry(rt, ...args);
  rt.minigameInput = (...args) => rop6LoopMinigameInput(rt, ...args);
  rt.pumpVerdictModels = (...args) => rop6LoopPumpVerdictModels(rt, ...args);
  rt.verdictState = (...args) => rop6LoopVerdictState(rt, ...args);
}
