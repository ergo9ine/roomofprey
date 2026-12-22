// RoP5 play loop helpers extracted from host/boot.js (P5-G22 complexity refactor):
// each function receives the shared mutable rt context of one loop instance;
// cross-helper calls go through rt.<name> bindings installed by the binder below.
import { roP5QteUpdate } from '../core/minigames/qte-engine.js';
import { rop5MinigameForWaitKind } from '../core/minigames/minigame.js';
import { rop5FieldCameraBusy, rop5FieldCameraStep } from '../render/field.js';
import { rop5CameraSpotlightDone } from '../core/field-state.js';
import { rop5ParkSubfield } from './boot-play-subfield.js';

function rop5ParkSkip(rt) {
  try { return rt.session?.state?.().skip === true; } catch { return false; }
}

function rop5ParkLiveSurface(rt) {
  return Boolean(rt.ctx2d || typeof rt.art?.loadImage === 'function');
}

function rop5BgEffectActive(rt) {
  return Boolean(
    rt.bgEffect?.coverTransition
    || rt.bgEffect?.quickScroll
    || (rt.bgEffect?.blend && rt.bgEffect.blend.tick < rt.bgEffect.blend.total),
  );
}

export function rop5PlayResolveSimplePark(rt, w) { // [P5-G22/G06] printbox/worldmap park arms
    if (w === 'printbox') {
      if (rt.printBox && rt.printBox.ticks === 0) return true;
      rt.session.resolvePrintBox();
      return true;
    }
    if (w === 'worldmap') {
      if (rt.worldMapPark) {
        if (rt.worldMapParkPrefetched !== true && typeof rt.prefetchWorldMap === 'function') {
          rt.prefetchWorldMap(rt.router?.vmViewOf?.('worldmap') ?? null);
        }
        return true;
      }
      rt.session.resolveWorldMap?.();
      return true;
    }
    return false;
  }

/** Park releases from REAL state (M-play §4). Unported kinds refuse. */
export function rop5PlayResolveParks(rt, waits) {
    for (const w of waits) {
      if (rt.resolveSimplePark(w)) continue;
      const parkHandler = ROP5_PLAY_PARK_HANDLERS[w];
      if (parkHandler) { parkHandler(rt, w); continue; }
      if (w.startsWith('minigame-') && rop5MinigameForWaitKind(w)) { rop5PlayParkMinigame(rt, w); continue; }
      rt.refuse(`rop5-play-wait-unported:${w}`);
    }
  }

const ROP5_PLAY_PARK_HANDLERS = {
  "text": rop5PlayParkText,
  "choice": rop5PlayParkText,
  "delay-frames": rop5PlayParkDelayFrames,
  "delay-ms": rop5PlayParkDelayFrames,
  "obj": rop5PlayParkObj,
  "fight": rop5PlayParkFight,
  "popup": rop5PlayParkPopup,
  "effdelay": rop5PlayParkEffdelay,
  "voice": rop5PlayParkVoice,
  "network": rop5PlayParkNetwork,
  "field": rop5PlayParkField,
  "camera": rop5PlayParkCamera,
  "fadestate": rop5PlayParkFadestate,
  "flashlight": rop5PlayParkFlashlight,
  "cutin": rop5PlayParkCutin,
  "closeup": rop5PlayParkCloseup,
  "inq-open": rop5PlayParkInqOpen,
  "inq-ans": rop5PlayParkInqOpen,
  "subs-damage": rop5PlayParkSubsDamage,
  "subs": rop5PlayParkSubs,
  "insight": rop5PlayParkInsight,
  "printpopup": rop5PlayParkPrintpopup,
  "bgeffect": rop5PlayParkBgeffect,
  "bigoal": rop5PlayParkBigoal,
  "inq-damage": rop5PlayParkInqDamage,
  "deadscreen": rop5PlayParkDeadscreen,
  "qte": rop5PlayParkQte,
  "mapname": rop5PlayParkMapname,
  "mono": rop5PlayParkMono,
  "subfield": rop5ParkSubfield,
  "clue": rop5PlayParkClue,
  "staff": rop5PlayParkStaff,
  "focusline": rop5PlayParkFocusline,
  "effect": rop5PlayParkFocusline,
  "switch": rop5PlayParkSwitch,
  "inquiry": rop5PlayParkInquiry,
  "retry": rop5PlayParkRetry,
  "timeup": rop5PlayParkTimeup,
};

function rop5PlayParkText(_rt, _w) {
return;
}

// tap-driven (§3)
function rop5PlayParkDelayFrames(_rt, _w) {
return;
}

// clock inside the session
      // [p5-AA] Z-H3: `obj` is poll-driven inside the session — the engine's
      // `procEvent` (@0x110344 -> @0x10d35a, AND at @0x10d398) completes the
      // thread on its own; the loop just waits the frames.
function rop5PlayParkObj(_rt, _w) {
return;
}

// [p5-AA] Z-H3: `fight` runs its byte-proven 8-frame countdown in the
      // poll (@0x140a90 via stepRoP5Fight) — including the fail-script leg
      // (@0x140abc, -1 sentinel @0x140ac0). The loop waits it out.
function rop5PlayParkFight(_rt, _w) {
return;
}

// [p5-AA] X-H4: a shown popup is released by the player's answer
      // through the router form (the @0x13fce2 clear); while it is up the
      // park waits. Without a form (the router refused) the loop already
      // refused at the event — never a silent release here.
function rop5PlayParkPopup(rt, _w) {
rt.rop5ResolvePopupPark(rt.session, rt.popupPark, rt.extraPop, rt.collStall, rt.refuse);
        return;
}

function rop5PlayParkEffdelay(rt, _w) {
rt.rop5ResolveEffDelayPark(rt.effState, rt.mount, rt.session);
        return;
}

function rop5PlayParkVoice(rt, _w) {
const snap = rt.audio.snapshot();
        const v0 = snap?.ch?.[4];
        if (!v0 || !v0.playing) rt.session.resolveVoice(); // engine ChPlayVoice gate: nothing sounding -> done
        return;
}

function rop5PlayParkNetwork(rt, _w) {
if (rt.presentHold) return;
        rt.session.resolveNet(); // offline answers land same-frame in `answerNetwork`
        return;
}

function rop5PlayParkField(rt, _w) {
  if (rop5ParkSkip(rt)) {
    if (rt.fieldView) rt.fieldView = rop5FieldCameraStep(rt.fieldView, { skip: true });
    if (rt.flashMove) {
      rt.flashMove = { ...rt.flashMove, cx: rt.flashMove.tx, cy: rt.flashMove.ty, done: true };
    }
    rt.session.resolveField();
    return;
  }
  const cameraBusy = Boolean(rt.fieldView && rop5FieldCameraBusy(rt.fieldView));
  if (!rop5ParkLiveSurface(rt) && rt.flashMove && !rt.flashMove.done) {
    rt.flashMove = { ...rt.flashMove, cx: rt.flashMove.tx, cy: rt.flashMove.ty, done: true };
  }
  const flashBusy = Boolean(rop5ParkLiveSurface(rt) && rt.flashMove && !rt.flashMove.done);
  if (!cameraBusy && !flashBusy) rt.session.resolveField();
}

function rop5PlayParkCamera(rt, _w) {
  const fast = rop5ParkSkip(rt) || !rop5ParkLiveSurface(rt) || !rt.cameraSpotlight;
  if (fast || rop5CameraSpotlightDone(rt.cameraSpotlight)) rt.session.resolveCamera();
}

// worldmap resolves through resolveSimplePark above ([P5-G06]).
function rop5PlayParkFadestate(_rt, _w) {
return;
}

function rop5PlayParkFlashlight(_rt, _w) {
return;
}

function rop5PlayParkCutin(rt, _w) {
if (!rt.mount) { rt.refuse('rop5-play-wait-unported:cutin'); return; }
        if (rt.cutin && !rt.cutin.torn && rt.mount.parsed(rt.cutin.spriteSet) !== null) return;
        rt.session.resolveCutIn();
        rt.cutin = null;
        return;
}

function rop5PlayParkCloseup(rt, _w) {
if (!rt.mount) { rt.refuse('rop5-play-wait-unported:closeup'); return; }
        if (rt.closeup && !rt.closeup.torn && rt.closeupPark && rt.mount.parsed(rt.closeup.baseSet) !== null) return;
        rt.session.resolveCloseup();
        rt.closeupPark = false;
        return;
}

// [p5-CA] BC H2: the inquiry screen park is owned by the mounted router
      // frame; the player's banner tap (AllTouch -> resolveInquiryOpen) and the
      // QuestBut tap (SelectCurAns -> ExitInquiryAns @0x140c80, carrying the
      // SET_26 result [p5-S05]) queue the verb, drained per frame from
      // `router.vmVerbs()`. The loop waits for the tap.
function rop5PlayParkInqOpen(_rt, _w) {
return;
}

// [p5-DA] CC H-CC3/4: the mounted subs/insight screens own their parks —
      // the clue tap runs the decoded verdict chain (resolveSubs queued by
      // roP5SubsTick's terminal fx) and the insight verdict machine ticks in
      // the frame section to the S7 ExitInsight(d|e) fire. The op158 leg is
      // the ENGINE'S PASS-THROUGH (state 0
      // -> ProcSubs returns done @0x1803d0/@0x10d8ce; the session poll clears
      // the thread op next tick), so an unmounted `subs` wait with busy=false
      // is NOT a park — it must not refuse. Only a BUSY chain (op160 armed
      // state 4 @0x1805ae) with no mounted form is the unported case.
      // [p5-S04] P5-C05 op161: the ProcSubsDamage countdown is poll-driven
      // inside the session (@0x140e5c, [0x183] -1/poll, done <= 0) — the loop
      // waits the 8 frames, never a same-frame fake.
function rop5PlayParkSubsDamage(_rt, _w) {
return;
}

function rop5PlayParkSubs(rt, _w) {
if (rt.router?.vmViewOf?.('subs')) return;
        if (!rt.session?.subsState?.().busy) return;
        rt.refuse('rop5-play-wait-unported:subs(no-form)');
        return;
}

function rop5PlayParkInsight(rt, _w) {
if (rt.router?.vmViewOf?.('insight')) return;
        rt.refuse('rop5-play-wait-unported:insight(no-form)');
        return;
}

function rop5PlayParkPrintpopup(rt, _w) {
if (!rt.printPark) {
          const txt = rt.session?.vmPrintState?.().popupText ?? null;
          const opened = rt.router?.showScriptPopup?.(3, txt);
          if (opened?.opened) {
            rt.printPark = true;
            rt.eventLog.push('printpopup-open');
          } else {
            rt.refuse(`rop5-play-wait-unported:printpopup${opened?.refusal ? `:${opened.refusal}` : ''}`);
          }
          return;
        }
        return;
}

function rop5PlayParkBgeffect(rt, _w) {
  if (rop5ParkSkip(rt) || !rop5BgEffectActive(rt) || !rop5ParkLiveSurface(rt)) {
    rt.bgEffectParkTicks = 0;
    rt.session.resolveBGEffect();
    return;
  }
  rt.bgEffectParkTicks = (rt.bgEffectParkTicks || 0) + 1;
  if (rt.bgEffectParkTicks > 600) {
    rt.bgEffectParkTicks = 0;
    rt.session.resolveBGEffect();
  }
}

function rop5PlayParkBigoal(rt, _w) {
  const banner = rt.goalBanner;
  const running = banner && banner.kind === 'big' && banner.ticks < banner.duration;
  if (rop5ParkSkip(rt) || !rop5ParkLiveSurface(rt) || !running) rt.session.resolveBigGoal();
}

function rop5PlayParkInqDamage(rt, _w) {
if (rt.router?.vmViewOf?.('inquiry')) return;
        rt.session.resolveInquiryDamage();
        return;
}

function rop5PlayParkDeadscreen(rt, _w) {
if (rt.deadScreen && rt.deadScreen.procFlag === 1) return;
        rt.refuse('rop5-play-deadscreen-unmounted (op186: no live dead screen holds [ev+0x215])');
        return;
}

function rop5PlayParkQte(_rt, _w) {
return;
}

function rop5PlayParkMapname(rt, _w) {
  if (rop5ParkSkip(rt) || !rop5ParkLiveSurface(rt) || !rt.mapNameState?.active) rt.session.resolveMapName();
}

function rop5PlayParkMono(rt, _w) {
  if (rop5ParkSkip(rt)) {
    rt.monoState = null;
    rt.session.resolveMonoFade();
    return;
  }
  if (rop5ParkLiveSurface(rt) && rt.monoState?.active) return;
  rt.session.resolveMonoFade();
}

// ---- [p5-BA] seams the seam census (`.analysis/rop5/audit/BA-seams.md`)
      // put at the top and that the HOST can drive with a byte-cited verb,
      // none of which needs a surface the port has not landed. ----
function rop5PlayParkClue(rt, _w) {
const cs = rt.session.vmClueState();
        if (cs.state !== 1 && cs.state !== 2) {
          rt.refuse(`rop5-play-clue-park-dead:state${cs.state} (ProcClue @0x17fbea returns 0 outside states 1/2 — GetClue on an acquired slot @0x17fb44)`);
        }
        return;
}

function rop5PlayParkStaff(rt, _w) {
  if (rt.staff && rt.staff.active) return;
  rt.refuse('rop5-play-staff-unmounted (op196 StartStaff @0x14992c: no SET_38 roll model)');
}

function rop5ScreenFxRamping(sfx) {
  if (!sfx) return false;
  return ['flashback', 'negative', 'oldFilm', 'frame'].some((key) => {
    const state = sfx[key]?.state;
    return state === 'in' || state === 'out';
  });
}

function rop5PlayParkFocusline(rt, w) {
  const skip = rop5ParkSkip(rt) || !rop5ParkLiveSurface(rt);
  if (w === 'focusline') {
    const focusLine = rt.screenFx?.focusLine;
    if (focusLine && !focusLine.fixed && !skip) return;
    rt.session.resolveFocusLine();
    return;
  }
  if (!skip && rop5ScreenFxRamping(rt.screenFx)) return;
  rt.session.resolveEffect();
}

function rop5PlayParkSwitch(rt, _w) {
rt.netLog.push('switch-extra:offline([0x36d])');
        rt.session.resolveSwitch();
        return;
}

function rop5PlayParkInquiry(rt, _w) {
if (rt.router?.vmViewOf?.('inquiry')) return;
        rt.session.resolveInquiry();
        // [p5-EA DC §3] CloseInquiry tears the inquiry frame down by name so a
        // host that raised it can lower it (router.vmClose removes the frame +
        // anything layered above it — SetDead @0x1a0634 + OnSpriteEnd).
        if (rt.router?.vmClose) rt.router.vmClose('inquiry');
        else if (rt.router?.stackOf?.().some((f2) => f2.screen === 'inquiry')) rt.router.close();
        return;
}

function rop5PlayParkRetry(rt, _w) {
const goVerbs = rt.router?.peekVmVerbs?.() ?? rt.router?.vmVerbs?.() ?? [];
        const goPending = goVerbs.some((v) => v.verb === 'answerGameOverRetryGiveUp'
          || v.verb === 'answerGameOverRetryConfirm');
        if (rt.router?.vmViewOf?.('gameover') || goPending) return;
        rt.refuse('rop5-play-wait-unported:retry(player-answer-pending)');
        return;
}

function rop5PlayParkTimeup(rt, _w) {
const tuVerbs = rt.router?.peekVmVerbs?.() ?? rt.router?.vmVerbs?.() ?? [];
        const tuPending = tuVerbs.some((v) => v.verb === 'answerPopupTimeUpYes'
          || v.verb === 'answerPopupTimeUpNo');
        if (rt.router?.vmViewOf?.('timeup') || tuPending) return;
        rt.refuse('rop5-play-wait-unported:timeup(player-answer-pending)');
        return;
}

function rop5PlayParkMinigame(rt, w) {
if (rt.minigameMounted) return;
        if (w === 'minigame-montage' && rt.montage) return;
        if (w === 'minigame-jigsow' && (rt.jigsow || rt.jigsowPending)) return;
        if (w === 'minigame-keypad' && rt.keypadMachine) return;
        if (w === 'minigame-roll-number-lock' && rt.rollCtl) return;
        if (w === 'minigame-dial-lock' && rt.dialMachine) return;
        if (w === 'minigame-scratch' && rt.scratchGame) return;
        if (w === 'minigame-scratch' && rt.scratchRefusal) {
          rt.refuse(`rop5-play-wait-unported:${w}:${rt.scratchRefusal}`);
          return;
        }
        if (w === 'minigame-lockpick' && rt.lockpickGame) {
          if (rt.lockpickGame.refusals.length === 0) return;
          rt.refuse(`rop5-play-wait-unported:${w}:${rt.lockpickGame.refusals[0]}`);
          return;
        }
        rt.refuse(`rop5-play-wait-unported:${w}:${rt.minigameRefusal ?? 'rop5-minigame-mount-missing'}`);
        return;
}

export function rop5PlaySelectTimeoutTick(rt) {
    if (!rt.session || !rt.choiceOpen || rt.inGameMenuUp() || rt.backlogExists()) return;
    if (rt.session.choiceTimerExpired?.(rt.now()) !== true) return;
    // [p5-S02] P5-C01: engine expiry is the answer path with sel = -1
    // (ETimerDraw @0x14027c -> SetCloseMot @0x14495c -> SetSelectDead(-1) ->
    // RunSelectEvent @0x140520: [ev+0x120]=0 @0x14052a releases the op105
    // wait, default [0xfc] fires ADD). The VM verb performs the release and
    // publishes `select-timeout`; applyEvent fires the default branch and
    // the pump keeps running — no refusal, no halt.
    try {
      rt.session.timeoutChoice();
    } catch {
      return; // the choice was answered first; nothing expired
    }
    rt.choiceOpen = false;
    rt.choiceState = null;
    rt.choicePressedIdx = -1;
    rt.selectDraft = null;
  }

// [p5-S13] ProcQTE @0x140010 -> GameQuickTimeEvent::Update @0x11dedc, called
  // by the VM waiter poll once per op140-146 thread slot: a mini-rush group with
  // N op145 polls it N times per frame (RunOneTickImpl walks every slot,
  // @0x11012a-@0x110504). The return IS the poll result (1 done / 0 busy). On a
  // terminal the guest runs RunEventScript(id, 0, 0, b3=0) (@0x11e584 /
  // @0x11e45e: ADD [state+0x20]) and then ExitQTE; the port clears the VM
  // mirror first (resolveQTE), then fires. An un-loadable target is the
  // census's `branch-def-gated` seam, never a loop crash.
function rop5ParkQteGaugeImages(rt, imgSetNo) {
  const out = new Set();
  const art = rt.qteEngine?.art;
  const timeImg = Number.isInteger(art?.timeImg) ? art.timeImg : 5;
  for (const e of rt.qteEngine?.elements ?? []) {
    if (e?.kind !== 'rush' && e?.kind !== 'release') continue;
    out.add(Number.isInteger(e.gaugeImg) ? e.gaugeImg : (e.kind === 'release' ? 2 : 7));
    out.add(timeImg);
  }
  if (out.size > 0) return [...out];
  return imgSetNo === 70 ? [2, 5, 7] : [0];
}

function rop5ParkQteIsArtPending(rt, setNo, imgSetNo) {
  const mount = rt.mount;
  if (typeof mount?.pendingCount !== 'function' || !(mount.pendingCount() > 0)) return false;
  if (Number.isInteger(setNo) && setNo >= 0 && typeof mount.parsed === 'function') {
    if (mount.parsed(setNo) === undefined) return true;
  }
  if (Number.isInteger(imgSetNo) && imgSetNo >= 0) {
    if (typeof mount.imageAt === 'function') {
      for (const idx of rop5ParkQteGaugeImages(rt, imgSetNo)) {
        if (mount.imageAt(imgSetNo, idx) == null) return true;
      }
      return false;
    }
    if (typeof mount.parsed === 'function' && mount.parsed(imgSetNo) === undefined) return true;
  }
  return false;
}

function rop5ParkQteUpdateOpts(rt) {
  if (!rop5ParkLiveSurface(rt)) return null;
  if (typeof rt.mount?.pendingCount !== 'function') return null;
  return { isArtPending: (setNo, imgSetNo) => rop5ParkQteIsArtPending(rt, setNo, imgSetNo) };
}

export function rop5PlayQteProc(rt) {
    const opts = rop5ParkQteUpdateOpts(rt);
    const r = opts ? roP5QteUpdate(rt.qteEngine, rt.touchParser, opts) : roP5QteUpdate(rt.qteEngine, rt.touchParser);
    for (const id of r.se) rt.playQteTouchSe(id);
    if (r.terminal) {
      const fired = r.fire;
      rt.session.resolveQTE(fired);
      if (fired !== null) {
        try {
          rt.session.runEventScript(fired, false);
        } catch (err) {
          rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`);
        }
      }
      rt.eventLog.push(`qte:${fired === null ? 'none' : fired}`);
    }
    return r.done;
  }

// [p5-S13] __PlayTouchSE @0x11d390: ChStopFx(2), ChSetVolFx(100, 2, 0),
  // ChPlayFx(id, 2, 1) = the reducer's FX play on channel 2 (stop first,
  // volume 100, single loop). An id the reducer refuses changes no verdict.
export function rop5PlayPlayQteTouchSe(rt, id) {
    try {
      rt.audio.playAudioEvent({ k: 'play', bus: 1, ch: 2, id, vol: 100, loop: 1, frames: 0 }, { patchPolicy: rt.playPatchPolicy });
      rt.audioLog.push(`play:1:2:${id}`);
    } catch { /* expected: the verdict stands */ }
  }

function rop5PlayDrainGoWorldMap(rt) {
  if (rt.worldMapPark || rt.router?.vmViewOf?.('worldmap') || rt.session.worldMapSelectionOf?.()) return;
  if (typeof rt.applyWorldMapEvent === 'function') {
    const cur = rt.session.mapState?.()?.cur;
    rt.applyWorldMapEvent({ map: Number.isInteger(cur) && cur >= 0 ? cur : 0 });
  }
}

function rop5PlayDrainDeferredProc(rt) {
  // [p5-S09] cGameInGameEvent::Proc @0x149736..0x1497a4 priority order.
  if (rt.session.takeLoadNextMap?.()) {
    rt.loadStateMap(4, { via: 'cGameInGameEvent::Proc [ev+0xe9] @0x149736' });
    if (!rt.mapLoad) rt.phase = 'done';
    return true;
  }
  if (rt.session.takeGoWorldMap?.()) {
    rop5PlayDrainGoWorldMap(rt);
    if (!rt.mapLoad) rt.phase = 'done';
    return true;
  }
  const goMainMenuOp = rt.session.goMainMenuOpOf?.() ?? 0;
  if (goMainMenuOp !== 83 && rt.session.takeGoMainMenu?.()) {
    const via = 'cGameInGameEvent::Proc [ev+0xe8] @0x14977c (SetGoMainMenu op81/op248)';
    if ((goMainMenuOp === 81 || goMainMenuOp === 248) && rt.world === 'ingame' && typeof rt.leaveInGame === 'function') {
      rt.leaveInGame(via);
    } else {
      rt.phase = 'done';
    }
    return true;
  }
  if (rt.session.takeGoTitle?.()) {
    const via = 'cGameInGameEvent::Proc [ev+0xeb] @0x149790 (SetGoTitle op82)';
    if (rt.world === 'ingame' && (typeof rt.leaveToTitle === 'function' || typeof rt.leaveInGame === 'function')) {
      rt.leaveToTitle?.() ?? rt.leaveInGame?.(via);
    } else {
      rt.phase = 'done';
    }
    return true;
  }
  return false;
}

export function rop5PlaySettleIdleSceneState(rt, st) {
    // `done` only when the ENGINE is drained: idle script, no fired
    // flag, nothing pending/stacked/queued and no park. A branch fired
    // during this frame's event drain (select-answer -> RunEventScript)
    // keeps the loop alive for the next tick, exactly like [gm+0x58].
    if (rt.phase !== 'scene' || st.state === 2 || st.gmFired) return;
    if (st.pending !== 0 || st.queue.length !== 0 || st.stacked.length !== 0) return;
    if (rt.session.waits().length !== 0) return;
    if (rop5PlayDrainDeferredProc(rt) || rt.mapLoad) return;
    rt.phase = 'done';
    // The office and refrigerator return to free inspection after a final
    // print with no op69. Its dismissed box would cover the active back arrow.
    if (rt.subfield?.ready && rt.print && rt.session.vmInGameState().mode === 0) {
      rt.print = null;
      rt.printWindow = 0;
    }
  }

export function rop5PlayPumpScriptFrame(rt) {
    if (rt.mapLoad || !rt.session || (rt.phase !== 'scene' && rt.phase !== 'done')) return;
    // The engine keeps pumping the env every frame after `done` too: a
    // late fire (a select-answer RunEventScript lands in this very class)
    // must run on the next frame, not a dead phase.
    rt.selectTimeoutTick();
    let t;
    try {
      t = rt.session.tick(rt.now(), { drawTimer: false, drawClue: false }); // Run: manager, then ProcTimer2
    } catch (err) {
      rt.refuse(`rop5-play-script:${String(err?.message ?? err)}`);
      return;
    }
    if (!t) return;
    rt.pump = t.state;
    rt.lastBlock = t.block ?? rt.lastBlock;
    try {
      for (const e of rt.session.takeEvents()) {
      rt.applyEvent(e);
      // Proc @0x14977c checks the exit every frame. A suspended battle
      // or deduction script can still have callbacks on the stack.
      if ((e.op === 81 || e.op === 248) && rt.world === 'ingame' && rt.session.takeGoMainMenu?.()) {
        rt.leaveInGame('cGameInGameEvent::Proc [ev+0xe8] @0x14977c (SetGoMainMenu op81/op248)');
        return;
      }
    }
    } catch (err) {
      rt.refuse(`rop5-play-event:${String(err?.message ?? err)}`);
    }
    if (rt.phase !== 'refused') rt.resolveParks(t.waits);
    const st = rt.session.state();
    rt.finishedBlock = st.finishedBlock;
    // Event drains can fire (select-answer -> RunEventScript tail);
    // the published block tracks the session's live one.
    if (st.block !== null && st.block !== undefined) rt.lastBlock = st.block;
    rt.settleIdleSceneState(st);
  }

export function rop5BindPlayParks(rt) {
  rt.resolveSimplePark = rop5PlayResolveSimplePark.bind(null, rt);
  rt.resolveParks = rop5PlayResolveParks.bind(null, rt);
  rt.selectTimeoutTick = rop5PlaySelectTimeoutTick.bind(null, rt);
  rt.qteProc = rop5PlayQteProc.bind(null, rt);
  rt.playQteTouchSe = rop5PlayPlayQteTouchSe.bind(null, rt);
  rt.settleIdleSceneState = rop5PlaySettleIdleSceneState.bind(null, rt);
  rt.pumpScriptFrame = rop5PlayPumpScriptFrame.bind(null, rt);
}
