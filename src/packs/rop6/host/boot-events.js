// Pack 6 play-loop event routing: talent ops, talk-char placement, field
// object motion and fan clocks, moved out of the play-loop factory onto `rt`.
import { createRoP6TalentModel } from '../core/minigames/talent.js';
import { roP6TimerVerbOf } from '../core/timer.js';
import { ROP6_TALENT_NO_FORM_SITES } from '../ui/talent-screen.js';
import { freshRoP6Fan, fanSetAction, stepRoP6FanCut, fanFadeRate } from '../render/field-animation.js';
import { applyRoP6Patch } from '../core/patches/policy.js';


/** [p6-AS step 3] H-AZ1/H-AZ2: the talent finger inputs — { talentStage,
 *  talentPair } (ints, null when unknown). The ui's finger() treats a
 *  non-integer stage as unstaged and a non-integer pair as either-pair. */
function rop6LoopTalentFinger(rt) {
  if (rt.talentUi) { const v = rt.talentUi.state(); return { talentStage: v.alive ? v.state : null, talentPair: rt.talentPairBit }; } // [p6-TL] the live +0x274
  return { talentStage: rt.talentStageKnown, talentPair: rt.talentPairBit };
}
function rop6LoopEnsureTalentModel(rt) {
  if (!rt.verdicts.talent) rt.verdicts.talent = createRoP6TalentModel({ beat: 0 });
  return rt.verdicts.talent;
}
function rop6TalentU16At(bytes, o) {
  return bytes && bytes.length > o + 1 ? bytes[o] | (bytes[o + 1] << 8) : 0;
}

function rop6TalentU32At(bytes, o) {
  return bytes && bytes.length > o + 3 ? ((bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) | 0) : 0;
}

function rop6TalentOp142(rt, e) {
  // [p6-BB] H-BB3: StartTalent @0x15cdb0 clears NO triple/state/retry — the model
  // (panel + triple + shadow +0x274) PERSISTS across op142/blocks/chapters. Fresh
  // machine: shadow 0 (OnConstruct->SetState(0)); motion park releases
  // iff shadow > 4, else the named hold below ([p6-AS step 6]: the
  // talent-show-rescue is disproven — BB §8 + the header).
  const fresh = !rt.verdicts.talent;
  const m = rt.ensureTalentModel();
  m.state.beat = Math.min(4, Math.max(0, rop6TalentU16At(e.bytes, 4) | 0)); // SetHeartBeat(a1) EVERY op142 (@0x15cde0; clamp = the model's ctor clamp — no render/ edit)
  if (rt.pendingTalentSelect) { m.setSelect(rt.pendingTalentSelect); rt.pendingTalentSelect = null; }
  if (rt.talentShadow > 4) { rt.talentRetryHold = null; return { armed: true, shadow: rt.talentShadow }; } // stale panel: ProcessStart releases (motion) — the kind incl. any op151 park
  // [p6-AS step 6] RETRACT of the step-5 talent-show-rescue assumption
  // (DISPROVEN from the bytes — see the header + AO-play4 step 6): fresh
  // AND stale holds stop BY NAME (the session refuses first with the same
  // mirror; this hold is the backstop if the mirrors ever drift — stop,
  // never spin).
  rt.talentMotionHold = { op: e.op, block: rt.block, shadow: rt.talentShadow, fresh };
  return { armed: true, shadow: rt.talentShadow, hold: fresh ? 'talent-fresh-hold' : 'talent-stale-hold' };
}

function rop6TalentOp145(rt, e) { // arrives on the k:'talk-lane' emit (SetSelect parks 'talk' — motion)
  const bytes = e.bytes;
  if (rt.verdicts.talent) {
    rt.verdicts.talent.setSelect(bytes); // +0x38/3c/40 @0x15c78a-9a + shadow 7 (@0x15c7cc)
    // a new question re-arms the answer: the model's once-guard is
    // per-question (native +0x275 has no clear — every press overwrites
    // and fires; the port allows exactly one fire per op145, documented).
    rt.verdicts.talent.state.resolved = false;
    rt.verdicts.talent.state.answer = null;
    rt.verdicts.talent.state.resolvedScp = null;
  } else rt.pendingTalentSelect = bytes;
  rt.talentShadow = 7; // SetState(7) @0x15c7cc — unconditional (even the lookup-miss leg falls through to it)
  rt.talentRetryHold = null; // [p6-AO round 10] shadow 7 releases the kind incl. any op151 park
  // [p6-AS step 3] H-AZ2/H-AZ1: the pair bit is live from THIS op (u16@+8
  // low byte, vm-resolved); the stage is KNOWN 7 from here until the
  // machine closes — the rest of the native 0..19 SetState machine
  // (@0x15b5c4) stays unmodelled (null) in the finger (the full shadow
  // above is the loop-internal mirror — the finger contract is unchanged).
  rt.talentPairBit = Number.isInteger(e.talentPair) ? e.talentPair & 0xff : (bytes && bytes.length > 0 ? bytes[0] & 0xff : null);
  rt.talentStageKnown = 7;
  return { selectArmed: true };
}

function rop6TalentOp151(rt, e) {
  // [p6-AO round 10] op151 RestartTalent @0x15c568: [form+0x2ec] @0x15c5a0 +
  // SetState(0) @0x15c5aa (+ the +5!=0 guard @0x15c56e-70, unmodelled — no
  // shipped walk spends stages). The park holds for the player's retry
  // press (talentRetry mirrors QuitGameStart @0x15bc54); it NEVER
  // self-releases (trap #4).
  const m = rt.ensureTalentModel();
  const retry = rop6TalentU32At(e.bytes, 0);
  m.setRetry(retry);
  rt.talentShadow = 0;
  rt.talentRetryHold = { block: rt.block, retry };
  // [p6-AUA] O-11: RestartTalent -> PlayUISoundFx talent_start_restart @T 0x1ad422 (row 166, id 449).
  try { rt.audio?.playUISound?.('talent_start_restart'); } catch { /* expected: best-effort headless host optional */ }
  return { retryArmed: true };
}

const ROP6_TALENT_CLOSER_SHADOW = Object.freeze({ 152: 0, 153: 17 });
const ROP6_TALENT_CLOSER_CLOSED = Object.freeze({ 152: 'success', 153: 'dead', 154: 'ui-close' });

function rop6TalentOpCloser(rt, e) {
  // [p6-BB] H-BB3: closers only move the shadow (op152->0 @0x15c53c, op153->17
  // @0x15c690, op154->15/16 @0x15c648; form NEVER destroyed, triple NEVER cleared).
  // Motion parks self-release; no press required, no model drop.
  // [p6-AO round 10] the closer completion clears the op151 retry hold
  // (the kind releases) and op154's shadow is operand-driven: b =
  // (s16@8==1) @0x14b4f4-500, b!=0 -> 15 / b==0 -> 16 (ite ne
  // @0x15c654-5a — BB's 15-vs-16 SETTLED; all 21 shipped sites carry 1).
  rt.ensureTalentModel();
  rt.talentRetryHold = null;
  if (e.op === 154) rt.talentShadow = (((rop6TalentU16At(e.bytes, 0) << 16) >> 16) === 1) ? 15 : 16;
  else rt.talentShadow = ROP6_TALENT_CLOSER_SHADOW[e.op];
  rt.talentPairBit = null;
  rt.talentStageKnown = null; // clear known-7 window across all three talent closers (op152/153/154)
  // [p6-AUA] O-11: SuccessTalent -> PlayUISoundFx talent_start_success @T 0x1ad3ba (row 167, id 200).
  if (e.op === 152) { try { rt.audio?.playUISound?.('talent_start_success'); } catch { /* expected: best-effort headless host optional */ } }
  return { closed: ROP6_TALENT_CLOSER_CLOSED[e.op] };
}

const ROP6_TALENT_OP_HANDLERS = Object.freeze({
  142: rop6TalentOp142,
  145: rop6TalentOp145,
  151: rop6TalentOp151,
  152: rop6TalentOpCloser,
  153: rop6TalentOpCloser,
  154: rop6TalentOpCloser,
});

function rop6LoopRouteTalentEvent(rt, e) {
  const handler = ROP6_TALENT_OP_HANDLERS[e.op];
  if (!handler) { rt.ensureTalentModel(); return { ignored: e.op }; }
  return handler(rt, e);
}

// [p6-TL] THE TALENT FORM CLOCK (opt-in). Each talent op drives the form
// mirror (talent-ui.js) with its decoded operands; the loop releases the
// op's 'talk' park only when the device poll is satisfied (pollDone), and
// applies the form's fires: an answer/timeout leg through resolveTalent
// (QuitSelectState @0x1acb00 -> RunEventScript(scp,0) @0x1acb24), a retry
// or the no-stage op142 a4 script through talentRetryFire (QuitGameStart
// @0x1acad8 / RestartTalent @0x1ad434). Operands (fwd bytes from +8):
// op142 u32@16 = a4 -> ET+0xc; op145 u16@8 pair / u16@10 timer (-> +0x2c,
// SetTimerTime) / u32@12,16,20 triple; op146/147 u32@8 char, u32@12 voice,
// u16@20 a4, i16@22 flag with the case's `rsbs;it lo` remap @0x19a260-6c
// (close = flag==0); op149 i16@12 pos; op150 u16@8 pos; op151 u32@8
// retry; op154 b = (s16@8==1).
function rop6LoopApplyTalentUiFire(rt, f) {
  if (!f || !Number.isInteger(f.fire)) return null;
  if (f.why === 'retry' || f.why === 'stages-out') return rt.session.talentRetryFire(f.fire);
  if (f.why === 'talk-stop') return rt.session.resolveTalent(f.fire); // QuitTalkStopState(1): RunEventScript([ET+0x34],0) @0x1aca08 — no question answered
  const m = rt.verdicts.talent;
  if (m) { m.state.resolved = true; m.state.answer = f.answer ?? null; m.state.resolvedScp = f.fire === -1 ? null : f.fire; }
  return rt.session.resolveTalent(f.fire);
}
// [p6-TL] fix round: a talent op the clock refuses — no visible Talent form.
// Every EventTalent op handler calls Talent::SetState on the NULL form it
// found (talent-ui ROP6_TALENT_NO_FORM_SITES), so the device has no defined
// continuation. Two port situations reach it:
//  (R) no op142 opened a form since the host started this scene — a resume
//      inside a talent session (the save carries no form; Continue of the
//      wrong path's autosave = block 8398). The loop STOPS BY NAME
//      (`rop6-talent-no-form`); the park is never released (the old leg let
//      pollDone's no-form `true` release it: a silent `done`, no retry).
//      Sticky until the host starts another scene (startBlock/startEpisode).
//  (U) a form opened in this scene and is gone: the op sits in a frame the
//      port's call-with-return fire model (engineFireScript -> scriptCall,
//      the bit-2 writer unread — H-TL5) returns into AFTER the session
//      ended (a talk-stop parked mid-block, e.g. 26440 after 26004's op77
//      ExitEvent; the device runs IngameEvent::Proc on the exit arm every
//      frame, the port only at drain — H-TL8). Stopping there would block
//      the story past every won talk-stop belt, so the release stays, but
//      NAMED and COUNTED (`rop6-talent-ghost-tail`, talentGhost()) — never
//      silent. The states are declared beside the clock (top of the loop).
function rop6LoopRouteTalentUi(rt, e) {
  const r = rt.routeTalentUiOp(e);
  if (e.op === 142 && r && !r.refused) rt.talentSceneOpened = true;
  if (r && r.refused) {
    const at = { op: e.op, name: r.refused, block: Number.isInteger(e.block) ? e.block : rt.block, at: Number.isInteger(e.at) ? e.at : -1 };
    if (!rt.talentSceneOpened) { if (!rt.talentUiStop) rt.talentUiStop = at; } else {
      rt.talentGhost.count += 1;
      rt.talentGhost.last = { ...at, name: 'rop6-talent-ghost-tail' };
      if (!rt.talentGhost.first) rt.talentGhost.first = rt.talentGhost.last;
    }
  }
  return r;
}
function rop6LoopTalentUiStopped(rt) {
  const ts = rt.talentUiStop;
  rt.status = 'refused';
  rt.refusal = {
    kind: 'talent', name: ts.name, op: ts.op, block: ts.block,
    why: `op${ts.op} at block ${ts.block} finds no visible Talent form — ${ROP6_TALENT_NO_FORM_SITES[ts.op] ?? 'EventTalent handler'}; SetState reads [this+0x274] @0x1ac42c with no null test, so the device has no defined continuation: the port stops BY NAME and never releases the park (a resume inside a talent session never re-opens the form — handoff H-TL7)`,
  };
  rt.publishPrint();
  return { status: rt.status, block: rt.block, frame: rt.frame, refusal: rt.refusal };
}
function rop6TalentStopVoice(rt) {
  try { rt.audio?.stopChannel?.(2, 0); } catch { /* expected: headless optional */ }
}
function rop6TalentTalkVoice(rt, r, voice) {
  if (r && !r.refused && voice >= 0) {
    try { rt.audio?.onDialogueVoice?.(voice); } catch { /* expected: headless optional */ }
  }
}
function rop6LoopRouteTalentUiOp(rt, e) {
  const b = e.bytes;
  const u16at = (o) => (b && b.length > o + 1 ? b[o] | (b[o + 1] << 8) : 0);
  const i32at = (o) => (b && b.length > o + 3 ? ((b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) | 0) : 0);
  const s16 = (v) => ((v & 0xffff) << 16) >> 16;
  switch (e.op) {
    // [p6-TL] entry = the op142's block + the scene offset it runs under (port bookkeeping for H-TL7)
    case 142: return rt.talentUi.start({ label: e.keyText ?? null, beat: u16at(4), a4: i32at(8), entry: { block: e.block, defOffset: rt.session.defOffsetState().defOffset } });
    case 145: return rt.talentUi.select({ pair: u16at(0) & 0xff, timer: s16(u16at(2)), T: i32at(4), L: i32at(8), X: i32at(12) });
    case 146: {
      const voice = i32at(4);
      const r = rt.talentUi.talk({ op: 146, char: s16(i32at(0)), voice, text: e.text ?? '', a4: s16(u16at(12)), close: s16(u16at(14)) === 0 });
      rop6TalentTalkVoice(rt, r, voice);
      return r;
    }
    // op147 case @0x19a27e -> SetTalkStop @0x19a32a: dur u16@20, window
    // u16@22..s16(u32@24), stop u32@28, flag = (u32@32 == 0) (the same
    // `rsbs;it lo` remap @0x19a2fc-@0x19a312)
    case 147: {
      const voice = i32at(4);
      const r = rt.talentUi.talk({ op: 147, char: s16(i32at(0)), voice, text: e.text ?? '', a4: s16(u16at(12)), win0: s16(u16at(14)), win1: s16(i32at(16)), stop: i32at(20), close: i32at(24) === 0 });
      rop6TalentTalkVoice(rt, r, voice);
      return r;
    }
    case 148: return rt.talentUi.attack();
    case 149: return rt.talentUi.mono(s16(u16at(4)) & 3, e.text ?? '');
    case 150: return rt.talentUi.monoClose(s16(u16at(0)) & 3);
    case 151: { const r = rt.talentUi.restart(i32at(0)); if (r && Number.isInteger(r.fire)) rt.applyTalentUiFire(r); return r; }
    case 152: return rt.talentUi.success(e.keyText ?? null);
    case 153: {
      rop6TalentStopVoice(rt);
      return rt.talentUi.setDead();
    }
    case 154: {
      rop6TalentStopVoice(rt);
      return rt.talentUi.uiClose(s16(u16at(0)) === 1 ? 1 : 0);
    }
    case 157: {
      rop6TalentStopVoice(rt);
      return rt.talentUi.talkClose();
    }
    default: return null;
  }
}
/** [p6-TL] the parked talent op (the one 'talk' park the waiter holds). */
function rop6LoopParkedTalentOp(rt) {
  const ops = rt.session.state().threadOps || [];
  for (const op of ops) if (op >= 142 && op <= 157) return op;
  return null;
}
function rop6LoopShakeRandN(rt, n) { // RandN @0x1e8b28: 0-leg @0x1e8b2c, mod @0x1e8b38 (s8 used as u32)
  const u = (n | 0) >>> 0;
  if (u === 0) return 0;
  return (rt.shakeLcg() % u) | 0;
}
function rop6LoopCostumeModelOf(rt, charId) {
  const s13 = rt.tables?.sheets?.SET_13;
  if (!rt.costumeCatalog || !s13 || !Number.isInteger(charId) || charId < 0 || charId >= s13.count) return null;
  const dv = new DataView(s13.rows.buffer, s13.rows.byteOffset + charId * s13.stride, s13.stride);
  return rt.costumeCatalog.models.find((m) => m.index === dv.getInt16(6, true)) ?? null; // @0x1614dc
}
function rop6LoopBoundTalkMotion(rt, charId, motion, prevMotion) {
  // SetCurrentAnimationIndex @0x1457f0 IGNORES an OOR motion (blt/bhs to the
  // @0x14583a return — the drawn index keeps its old value), so the port
  // keeps the previous placement's motion (default 2 on a fresh char). The
  // bound needs the char's model: without a catalog the named value rides
  // raw and the paint refuses OOR by name. (0/6744 shipped op129 are OOR.)
  const model = rt.costumeModelOf(charId);
  const n = model && Array.isArray(model.anims) ? model.anims.length : 0;
  if (n > 0 && (!Number.isInteger(motion) || motion < 0 || motion >= n)) return prevMotion ?? 2;
  return motion;
}
function rop6LoopRouteTalkCharEvent(rt, e) {
  // [p6-AO round 10] op132 reads the emit's `shake` field (its `talk` is
  // undefined by the H-AY2 contract — jitter, not placement).
  const t = e.op === 132 ? e.shake : e.talk;
  if (!t) return { ignored: e.op };
  if (e.op === 133) { // SetTalkCharAllLeave @0x161960
    rt.talkPlacementByChar.clear();
    return { cleared: true };
  }
  const charId = t.char;
  if (!Number.isInteger(charId)) return { ignored: e.op };
  // [p6-AO round 10] op132 SetTalkCharShake @0x161938: slot =
  // GetCharPosition(char) @0x16146c (-1 = unplaced -> the skip gate
  // (adds @0x161944 + itttt @0x161946, AV48 C4) SKIPS the @0x16194a-58
  // stores, so an unplaced char is ignored here); else
  // [this+slot+0x27]=flag, +0x2c=a, +0x31=b (@0x16194e-58) ride the
  // placement for the paint (talkShakeOffset publishes the per-frame
  // deterministic offset). Nothing clears a shake but a later op132
  // with flag 0 (sole writer @0x161938 — stage-2 @0x14af3e is its only
  // caller shape; op133's clear-all drops placements whole).
  if (e.op === 132) {
    const prev = rt.talkPlacementByChar.get(charId);
    if (!prev) return { ignored: e.op };
    rt.talkPlacementByChar.set(charId, { slot: prev.slot, motion: prev.motion, flag: prev.flag, shake: { flag: t.flag | 0, a: t.a | 0, b: t.b | 0 } });
    return { shake: charId };
  }
  if (e.op === 130) { // SetTalkCharLeave(char) @0x161874
    rt.talkPlacementByChar.delete(charId);
    return { left: charId };
  }
  if (e.op === 131) { // SetTalkCharMotionByCharIndex @0x1618e8: slot -1 no-ops @0x1618fc
    const prev = rt.talkPlacementByChar.get(charId);
    if (!prev) return { ignored: e.op };
    rt.talkPlacementByChar.set(charId, { slot: prev.slot, motion: rt.boundTalkMotion(charId, t.motion, prev.motion), flag: t.flag, ...(prev.shake ? { shake: prev.shake } : {}) });
    return { motion: charId };
  }
  // op129 SetTalkChar @0x161808 (char/slot/flag/motion = sxtb(cmd+8..11)).
  // [p6-AO round 10] a re-place does NOT clear a shake (no writer but
  // op132) — the stored shake rides on. NAMED RISK: the device keys shake
  // by SLOT (fp=this+slot @0x161a1a) while the port keys by char, so a
  // re-place to another slot may diverge until op132 re-arms (named;
  // the 8 shipped sites are censused in AO-play4 — none re-places).
  const slot = t.slot | 0;
  if ((slot < 0 || slot >= 5) && applyRoP6Patch(rt.patchPolicy, 'ROP6-B04', 'boot.routeTalkCharEvent:slot-bounds', { charId, slot })) {
    return { ignored: e.op, reason: 'slot-oob', slot };
  }
  const prev = rt.talkPlacementByChar.get(charId);
  rt.talkPlacementByChar.set(charId, { slot, motion: rt.boundTalkMotion(charId, t.motion, prev?.motion), flag: t.flag, ...(prev?.shake ? { shake: prev.shake } : {}) });
  return { placed: charId };
}
/** [p6-AS step 3] H-AY2/H-AY3: the char's talk placement for the paint —
 *  { slot, motion, flag, y }. Unknown chars default {2,2,2} (centre slot,
 *  motion 2, unflipped); y is the save-carried charPosY (GetCharPosition
 *  @0x151d84 — fresh/OP134-absent = 0). Never throws. */
function rop6LoopTalkPlacement(rt, charId) {
  const p = rt.talkPlacementByChar.get(charId);
  const cps = rt.session.gameSwitch.charPositions;
  const y = Number.isInteger(charId) && charId >= 0 && charId < cps.length ? cps[charId] | 0 : 0;
  // [p6-AO round 10] the stored shake does NOT ride this return (the H-AY2
  // contract pins exactly { slot, motion, flag, y } — the paint reads the
  // live jitter via talkShakeOffset, which draws from the stored shake).
  return { slot: p?.slot ?? 2, motion: p?.motion ?? 2, flag: p?.flag ?? 2, y };
}
/** [p6-AO round 10] the talk portrait's per-frame shake offset (the AY
 *  paint lane consumes this): { dx, dy } with dx = RandN(a), dy = RandN(b)
 *  (DrawTalkChar @0x161bc2-e2; the flag gate @0x161a50-52 returns {0,0}
 *  when flag == 0 or the char is unplaced). Each call draws TWICE (X then
 *  Y) from the loop's deterministic LCG — port-deterministic, never the
 *  device's runtime-seeded rand() sequence (Srand caller unproven).
 *  Amplitudes are the s8 op132 operands (8 shipped sites: (7,5) in
 *  114009, (6,2) x3 in 115004 — 4 flag-1 arms, 4 flag-0 clears).
 */
function rop6LoopTalkShakeOffset(rt, charId) {
  const p = Number.isInteger(charId) ? rt.talkPlacementByChar.get(charId) : undefined;
  const sh = p?.shake;
  if (!sh || (sh.flag | 0) === 0) return { dx: 0, dy: 0 };
  return { dx: rt.shakeRandN(sh.a), dy: rt.shakeRandN(sh.b) };
}
// [p6-KFAN21] fresh clocks per ShowField (THEATER, from the blob bytes:
// ShowField @0x177a94 creates the objects, then the frame's Draw paints cut
// [spr+6] and NextCut advances — advance = 1 @0x203d66/@0x203da2, NextCut iff
// advance != 0 @0x24de50, hold iff duration >= ++tick @0x24dcae-@0x24dcb0 —
// so the first window holds durs[0]+1 like every window, 31 for map-21 uid
// 17, never 32: no leg exempts the first Draw). The port's fanTick runs
// BEFORE the mid-tick swap, so without seeding the swap tick paints the
// record default (cut 0) and the next tick's fresh fan paints (0,0) AGAIN
// (32 = 1 record + 31 fan: the swap tick's Draw-NextCut is lost). Seeding
// makes the swap tick's paint the fresh clock's first Draw: `painted` (the
// owed-cross moment, before this tick's paint) seeds prevShow=true so the
// next fanTick performs this Draw's deferred NextCut; the between-ticks
// path (mapFirstScript verb / loadFieldBytes) seeds false — the next
// fanTick precedes the first paint and must not advance. Keys that already
// have a clock are kept (a revisit continues its clock AND its retarget —
// the pinned objMotion contract, rop6-fa.test.js 'keeps its retarget').
function rop6LoopSeedFansForSwap(rt, fieldNo, painted) {
  if (!rt.fieldView || !Array.isArray(rt.fieldView.objects) || !Number.isInteger(fieldNo)) return;
  for (const o of rt.fieldView.objects) {
    if (!o || o.kind !== 'sprite' || !Number.isInteger(o.uid)) continue;
    const k = `${fieldNo}:${o.uid}`;
    if (rt.fanByUid.has(k)) continue;
    const f = freshRoP6Fan(Number.isInteger(o.motion) ? o.motion : 0);
    f.prevShow = painted === true;
    rt.fanByUid.set(k, f);
  }
}
function rop6ObjVisibleOf(kind, a, prev) {
  if (a <= 1) return kind !== 0;
  if (kind === 0) return false;
  return prev ? prev.visible : null;
}

function rop6ObjImmediateLeg(rt, e, kind, fan, resets) {
  // the immediate leg @0x203be8 (Show + SetSpriteAction, no fade state);
  // an in-flight fade is dropped (latest-wins, port-defined: the device
  // parks until fade end, so re-arm is unreachable there — FAN1 §4).
  if (kind !== 0) {
    if (resets) rt.fanSkip.set(rt.objKey(e.uid), { main: true, second: false });
    fanSetAction(fan, e.b | 0);
    fan.loop = (e.flag | 0) & 0xff; // strb @0x203b68
  }
  fan.second = null;
  fan.fade = null;
}

function rop6ObjFadeShowLeg(rt, e, a, fan, resets) {
  fan.alpha = 0; // [0x50] := 0 @0x203c76
  if (resets) rt.fanSkip.set(rt.objKey(e.uid), { main: true, second: false });
  fanSetAction(fan, e.b | 0); // SetSpriteAction(b, flag) @0x203c82
  fan.loop = (e.flag | 0) & 0xff;
  fan.second = null;
  fan.fade = { kind: 1, rate: fanFadeRate(a), out: 0, inn: 0 }; // [st+4] := 0.0 @0x203c80
}

function rop6ObjFadeChangeLeg(rt, e, a, fan) {
  fan.second = { motion: e.b | 0, cut: 0, tick: 0, end: 0, alpha: 0, loop: (e.flag | 0) & 0xff }; // SetSprite @0x203c4c + [0x51] := 0 + [0x53] := flag
  rt.fanSkip.set(rt.objKey(e.uid), { main: false, second: true }); // the fresh second's first draw is pre-advance; the main is untouched and advances
  fan.fade = { kind: 2, rate: fanFadeRate(a), out: fan.alpha, inn: 0 }; // [st+4] := current alpha @0x203c22
}

function rop6ObjLiveFanLeg(rt, e, a, kind, prev) {
  // [p6-FAN] ChangeMotion @0x203b70 on the live sprite. Frame-draw objects
  // (record bit8 — 0 shipped children) ignore it (@0x203b82-@0x203b8a).
  const rec = rt.fieldView && Array.isArray(rt.fieldView.objects)
    ? rt.fieldView.objects.find((x) => x.kind === 'sprite' && x.uid === e.uid)
    : null;
  if (rec && rec.frameDraw) return;
  const fan = rt.fanOf(e.uid, rec ? rec.motion : (prev && Number.isInteger(prev.motion) ? prev.motion : 0));
  // SetActionIndex resets cut/tick/end for a NEW index only (same/negative
  // preserves @0x24dbba): only the reset holds the main advance this tick.
  const resets = (e.b | 0) >= 0 && fan.motion !== (e.b | 0);
  if (a <= 1) { rop6ObjImmediateLeg(rt, e, kind, fan, resets); return; }
  if (kind === 0) { rt.rop6ApplySpriteHideFade(fan, a, rt.patchPolicy, rt.objMotionsByUid, rt.objKey(e.uid), prev); return; }
  if (kind === 1) { rop6ObjFadeShowLeg(rt, e, a, fan, resets); return; }
  rop6ObjFadeChangeLeg(rt, e, a, fan);
}

/** [m2-p6-core-vm-save-timer] op126 SetEvent_DoorState @T 0x20444c: the
 *  per-uid door-open value (the GameSwitch span1 pool already persisted it
 *  in the vm handler @T 0x1a45c8; this keeps the host paint lane's mirror). */
function rop6LoopRouteObjDoorEvent(rt, e) {
  if (!Number.isInteger(e.uid)) return { ignored: e.op ?? 'obj-door' };
  if (!rt.objDoorsByUid) rt.objDoorsByUid = new Map();
  const key = typeof rt.objKey === 'function' ? rt.objKey(e.uid) : String(e.uid);
  const val = Number.isInteger(e.val) ? e.val : 0;
  rt.objDoorsByUid.set(key, val);
  return { door: e.uid, val };
}
/** The host mirror of GetSwitchObjDoorOpen(uid) for the paint lane (the
 *  persisted pool on the session GameSwitch stays authoritative). */
function rop6LoopObjDoorOf(rt, uid) {
  if (!Number.isInteger(uid) || !rt.objDoorsByUid) return null;
  const key = typeof rt.objKey === 'function' ? rt.objKey(uid) : String(uid);
  return rt.objDoorsByUid.has(key) ? rt.objDoorsByUid.get(key) : null;
}
/** [m2-p6-core-vm-save-timer] the op214 AddTimer / op215-216 checkpoint verbs
 *  (decoded in timer.js roP6TimerVerbOf): apply them to the loop's EventTimer
 *  so the countdown the HUD draws is the one the script adjusted. */
function rop6LoopRouteTimerAddEvent(rt, e) {
  const v = roP6TimerVerbOf(e);
  if (!v || !rt.timer) return { ignored: e.op ?? 'timer' };
  if (v.verb === 'add' && typeof rt.timer.addTimer === 'function') {
    const r = rt.timer.addTimer(v.idx, v.sec, v.flag); // AddTimer @T 0x1b2fdc (slot 2)
    return { added: v.idx, totalMs: r && r.totalMs !== undefined ? r.totalMs : null };
  }
  if (v.verb === 'checkpoint' && typeof rt.timer.setCheckPoint === 'function') {
    return rt.timer.setCheckPoint(v.sec, v.script); // SetCheckPointTimer @T 0x1b362c
  }
  return { ignored: e.op ?? 'timer' };
}
function rop6LoopRouteObjEvent(rt, e) {
  if (e.op === 126) return rop6LoopRouteObjDoorEvent(rt, e); // [m2-p6-core-vm-save-timer] door lane
  if ((e.op !== 122 && e.op !== 123 && e.op !== 124) || !Number.isInteger(e.uid)) return { ignored: e.op ?? 'obj' };
  const kind = e.op === 122 ? 2 : e.op === 124 ? 1 : 0; // [p6-FA] @0x19b85e / @0x19b7ce / @0x19b80c
  const a = e.a | 0;
  const prev = rt.objMotionsByUid.get(rt.objKey(e.uid));
  const visible = rop6ObjVisibleOf(kind, a, prev);
  rt.objMotionsByUid.set(rt.objKey(e.uid), {
    kind, motion: kind === 0 ? (prev ? prev.motion : null) : (e.b | 0), a, b: e.b | 0, flag: e.flag | 0, op: e.op, visible,
  });
  rop6ObjLiveFanLeg(rt, e, a, kind, prev);
  return { motion: e.uid };
}
// [p6-FAN] the sprite clocks (guest ticks; paint only reads). Per tick, AFTER
// the script events arm and BEFORE the frame paints: (1) the deferred
// post-draw cut advance (the device's Draw paints the entering cut, then
// NextCut — the port advances the previous frame's draw now) for objects
// visible last tick AND this tick, minus the arming-tick hold (fanSkip: a
// SetActionIndex reset holds the main, a fresh kind-2 second holds itself —
// every other arm advances, like the device); (2) one Proc call per active
// fade (ProcEvent_ChangeObjMotion @0x204ec8, which the wait leg @0x198932
// runs — Proc #1 lands in the arming tick, same as the device's arm-then-
// poll call @0x1989fc-@0x198a06). Without resident sets the clock holds
// (durations are data; named: rop6-fan-clock-without-art).
function rop6FanSetOf(rt, setNo) {
  return rt.sprites && typeof rt.sprites.get === 'function' ? rt.sprites.get(setNo) : null;
}

function rop6FanTickObject(rt, o0) {
  if (o0.kind !== 'sprite' || !Number.isInteger(o0.uid)) return;
  const key = rt.objKey(o0.uid);
  const m = rt.objMotionsByUid.get(key);
  const visible = m && m.visible !== null && m.visible !== undefined ? !!m.visible : !!o0.visible;
  let fan = rt.fanByUid.get(key);
  if (!fan) {
    fan = freshRoP6Fan(m && Number.isInteger(m.motion) ? m.motion : o0.motion);
    rt.fanByUid.set(key, fan);
  }
  if (fan.prevShow === true && visible === true) {
    const set = rop6FanSetOf(rt, o0.setNo);
    const datas = set && Array.isArray(set.spriteDatas) ? set.spriteDatas : null;
    const data = datas ? datas[fan.motion] : null;
    const data2 = datas && fan.second ? datas[fan.second.motion] : null;
    stepRoP6FanCut(fan, data && Array.isArray(data.cuts) ? data : null, data2 && Array.isArray(data2.cuts) ? data2 : null, rt.fanSkip.get(key) || null);
  }
  fan.prevShow = visible === true;
  rt.rop6StepFanFade(fan, m, rt.patchPolicy);
}

function rop6LoopFanTick(rt) {
  if (!rt.fieldView || !Array.isArray(rt.fieldView.objects)) {
    rt.fanSkip.clear();
    return;
  }
  for (const o0 of rt.fieldView.objects) rop6FanTickObject(rt, o0);
  rt.fanSkip.clear();
}
/** [p6-AO round 10] the live retarget for one field uid (or null): the AY
 *  render hunk applies {motion,a,b,flag} to the sprite (ChangeMotion
 *  @0x1adcf0: the flag byte lands [r4,#0x53] @0x1adde0 + rides the
 *  sub-calls @0x1add82/@0x1addfc; the rate = 1.0/b float-div — b<=1
 *  takes the @0x1add68 leg instead). [p6-FA] CORRECTED (THEATER
 *  ChangeMotion @0x203b70): `a` (s16@10) is the fade length — a <= 1 takes the
 *  immediate leg (`cmp r6,#1; ble` @0x203b8c), a > 1 the timed one (rate 100/a
 *  @0x203baa-@0x203bb6) — and b is the motion; the entry carries {kind, motion,
 *  a, b, flag, op, visible} for the SHOWN field (see routeObjEvent). */
function rop6LoopObjMotion(rt, uid) {
  const m = Number.isInteger(uid) ? rt.objMotionsByUid.get(rt.objKey(uid)) : undefined; // [p6-FA] the shown field's object
  return m ? { ...m } : null;
}
/** [p6-AS step 3] H-AY3: op134 SetCharPosition(char, value) @0x151d64 —
 *  the 0<=char<GetCharCnt guard (@0x151d6e-76) then the store (@0x151d7c).
 *  Ships 0 sites, so live values arrive from saves only; the route keeps
 *  the model honest for synthetic sessions. */
function rop6LoopRouteCharPosEvent(rt, e) {
  const pos = e.pos;
  const cps = rt.session.gameSwitch.charPositions;
  if (!pos || !Number.isInteger(pos.char) || pos.char < 0 || pos.char >= cps.length) return { ignored: 'char-pos' };
  cps[pos.char] = pos.value | 0;
  return { charPos: pos.char };
}
/** [P6-C05] the player's Cancel on the live Talent form (Talent::ActionCancelBut @0x1ad750), its
 *  PauseTextAndVoice(1) leg: gClEFont+0x3b = 1 and StopVoice = ChStopSound(2,0) @0x1abb8e (the channel-2 stop runs
 *  HERE, once) + [ET+0x24] = -1. The host then opens the restart CommonPop (form 3) and reports it through
 *  tick({eventPaused:true}) until the popup's close motion ends. Not in ROP6_PLAY_PLAYER_VERBS: it fires nothing. */
function rop6LoopTalentPauseTextAndVoice(rt) {
  if (!rt.talentUi) return { status: 'refused', why: 'no-talent-ui' };
  const r = rt.talentUi.pauseTextAndVoice();
  if (r.refused) return { status: 'refused', why: r.refused };
  try { rt.audio?.stopChannel?.(2, 0); } catch { /* expected: best-effort headless host optional */ }
  return { status: 'paused', stopVoice: true };
}
/** [P6-C05] Talent::PopCloseCB @0x1ab094: the host calls it when the restart popup's close motion ends
 *  (CommonPop::_sgPopBack__OnSpriteEnd m2 @0x1e0250: callbacks @0x1e0278/@0x1e0288, SetDead @0x1e029c), on the
 *  same host step that stops reporting eventPaused. Clears +0x3b only. */
function rop6LoopTalentPopClose(rt) {
  if (!rt.talentUi) return { status: 'refused', why: 'no-talent-ui' };
  rt.talentUi.popCloseCB();
  return { status: 'resumed' };
}
export function rop6RegisterEventsRt(rt) {
  rt.talentFinger = (...args) => rop6LoopTalentFinger(rt, ...args);
  rt.ensureTalentModel = (...args) => rop6LoopEnsureTalentModel(rt, ...args);
  rt.routeTalentEvent = (...args) => rop6LoopRouteTalentEvent(rt, ...args);
  rt.applyTalentUiFire = (...args) => rop6LoopApplyTalentUiFire(rt, ...args);
  rt.routeTalentUi = (...args) => rop6LoopRouteTalentUi(rt, ...args);
  rt.talentUiStopped = (...args) => rop6LoopTalentUiStopped(rt, ...args);
  rt.routeTalentUiOp = (...args) => rop6LoopRouteTalentUiOp(rt, ...args);
  rt.parkedTalentOp = (...args) => rop6LoopParkedTalentOp(rt, ...args);
  rt.shakeRandN = (...args) => rop6LoopShakeRandN(rt, ...args);
  rt.costumeModelOf = (...args) => rop6LoopCostumeModelOf(rt, ...args);
  rt.boundTalkMotion = (...args) => rop6LoopBoundTalkMotion(rt, ...args);
  rt.routeTalkCharEvent = (...args) => rop6LoopRouteTalkCharEvent(rt, ...args);
  rt.talkPlacement = (...args) => rop6LoopTalkPlacement(rt, ...args);
  rt.talkShakeOffset = (...args) => rop6LoopTalkShakeOffset(rt, ...args);
  rt.seedFansForSwap = (...args) => rop6LoopSeedFansForSwap(rt, ...args);
  rt.routeObjEvent = (...args) => rop6LoopRouteObjEvent(rt, ...args);
  rt.routeObjDoorEvent = (...args) => rop6LoopRouteObjDoorEvent(rt, ...args);
  rt.objDoorOf = (...args) => rop6LoopObjDoorOf(rt, ...args);
  rt.routeTimerAddEvent = (...args) => rop6LoopRouteTimerAddEvent(rt, ...args);
  rt.fanTick = (...args) => rop6LoopFanTick(rt, ...args);
  rt.objMotion = (...args) => rop6LoopObjMotion(rt, ...args);
  rt.routeCharPosEvent = (...args) => rop6LoopRouteCharPosEvent(rt, ...args);
  rt.talentPauseTextAndVoice = (...args) => rop6LoopTalentPauseTextAndVoice(rt, ...args);
  rt.talentPopClose = (...args) => rop6LoopTalentPopClose(rt, ...args);
}
