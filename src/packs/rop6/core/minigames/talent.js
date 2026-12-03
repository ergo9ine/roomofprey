/** Pack-6 TALENT rules (EventTalent + the Talent form, id 0x17) — the
 *  309-block seam, the biggest one. Every fact below is read from
 *  `.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32`;
 *  record `.analysis/rop6/audit/R-verdict.md`.
 *
 * WHAT A TALENT IS (no pack-5 counterpart — pack 5's analogous surface was
 * the `Insight` class family, REMOVED here, round 1): a timed lie-detection
 * interrogation. The suspect talks; the protagonist hears a HEARTBEAT
 * (`EventTalent::SetHeartBeat(s) @0x15a5a4`: level 1..4 -> set 155 sprite,
 * motion level-1, @0x15a5b4-@0x15a5ca); a 5-stage GAUGE drains while the
 * exchange runs; the player must call each statement TRUE or LIE before the
 * stage timer ring (set 145, idx = the value @0x15b4fc/@0x15b524) closes.
 *
 * STATE (EventTalent singleton, _pInstance @0x95388c):
 * - +4 s8 verdict-mode: 0 = START (`StartTalent @0x15cdb0` writes 0
 *   @0x15cdd6; `RestartTalent(i) @0x15c568` writes 1 @0x15c57c and stores
 *   the retry script at i -> [form+0x2ec] @0x15c5a0; `SuccessTalent(PKc)
 *   @0x15c50c` writes 2 @0x15c518 and swaps the key @0x15c512).
 * - +5 s8 = remaining stages: StartTalent fixes it to 5 (@0x15cdd4
 *   movs r3,#5); RestartTalent refuses when it is 0 (@0x15c56e-@0x15c570);
 *   `Talent::ChangeGauge @0x1a5b468` (real @0x15b468) reads it with +4==1
 *   as the index into the gauge widget array [form+0x1e8 + 4*(stages-1)]
 *   (@0x15b484-@0x15b4a0) and animates one more spent segment.
 * - +8 u16 = StartTalent a2; +0xc u32 = a3; +0x10 u32 = a4 — the op142
 *   operand copy (@0x15cde6/0x15cdee/0x15cdf2).
 * - +0x2c..+0x40: `EventTalent::SetSelect(ss,iii) @0x15c784` (op145, 194
 *   instances) stores the VERDICT SCRIPT TRIPLE: +0x38 = answer TRUE,
 *   +0x3c = answer LIE, +0x40 = third slot (@0x15c78a/0x15c796/0x15c79a).
 * - +0x60 = key: P6-AB SETTLED as a CONTENT LABEL, not a verdict key. The
 *   op142 case's gate @4 bit2 = 0 (all 9 shipped rows) routes the first
 *   u32 through the stage-2 leg into [this+0x40] + u32@8 — the GetText
 *   @0x200030 base — so +0x60 receives a POINTER TO A TEXT RUN of the
 *   chunk's own databank (stream[bank+u32@8]): all 9 rows decode to
 *   Korean mission labels ("김성식의 면접을 통과하라." …) over the real
 *   bytes. StartTalent stores it @0x15cddc, SuccessTalent swaps it
 *   @0x15c512; a halfword scan of the whole EventTalent/Talent function
 *   space (0x15a245..0x15d000) for `ldr/str r?,[r?,#0x60]` (0x66xx) finds
 *   exactly those two stores plus `SetTalkMono`'s DISTINCT array slot
 *   (this + 4*idx + 0x64 @0x15c5ee) — NO reader of the +0x60 key gates a
 *   verdict, and the release path (answer +0x275 → GetSelectScpNum →
 *   RunEventScript, cited below) never touches it. The old "numeric text
 *   lane" refusal was round 6's mislabel: keys are ordinary bank text.
 * - `GetSelectScpNum(signed char a) @0x15a5f8` returns the u32 at
 *   +0x38 + 4*a for a <= 2 (base +0xe, lsl #2 — `adds r1,#0xe; ldr
 *   [r0,r1,lsl#2]` @0x15a5fe-@0x15a600), else **−1** (`bhi @0x15a606` →
 *   `mov.w r0,#-1` @0x15a606; the −1 sentinel is what `QuitSelectState`
 *   guards against @0x15bcb0 — no script, release without firing).
 *
 * THE FORM (`Talent`, form id 23 = chain tag [form+0x60] == 0x17, the scan
 * every EventTalent process runs, e.g. @0x15c590-@0x15c598):
 * - state byte +0x274; `Talent::SetState(a,a) @0x15b5c4` walks a 20-case
 *   tbh @0x15b614 (table @0x15b618: s0 @0x15b85c, s1 idle-store @0x15b67e,
 *   s2 @0x15b678 (+0x264=10), s4/s16 @0x15b756, s9 @0x15b6f6 (FreeMono
 *   @0x15af94), s10 @0x15b6dc (+0x264=10 then SetAttack @0x15ac58), s11
 *   @0x15b6ca (LoadMono @0x15af94 + SetMonoState(1)), s12 @0x15b6be
 *   (SetMonoState(3)), s15/s17 @0x15b684 (HideTextUI + SetGauge(0) +
 *   SetShadow(0)), s19 @0x15b7c4; >0x13 default just stores @0x15b67e).
 * - ANSWERS: the four button thunks — `_sgYesBut0/1__OnAction
 *   @0x15b45d/@0x15b444` -> `SelectTrueLieBut(0)`, `_sgNoBut0/1__OnAction
 *   @0x15b450/@0x15b438` -> `SelectTrueLieBut(1)` (r1 immediates @0x15b45e
 *   /0x15b446/0x15b452/0x15b43a). `SelectTrueLieBut(a) @0x15b394` gates on
 *   the widget-visible flags (flag>>16 tests @0x15b39e-@0x15b3cc over the
 *   two panels +0x104..+0x148), records the answer byte at +0x275
 *   (@0x15b3a6), closes the monologue (bl @0x15b36c = CloseAllMono) and
 *   plays the UI sound (tail b.w @0x13e0d8 = cSoundEngineController::
 *   PlayUISoundFx).
 * - RESOLUTION: `Talent::QuitSelectState @0x15bc9c` reads the answer byte
 *   +0x275 (@0x15bca4), asks `GetSelectScpNum(answer)` (@0x15bcac) and,
 *   when the id is not -1 (the `+1==0` test @0x15bcb0), runs
 *   `Event::RunEventScript @0x17799c` (@0x15bcc0) — THE talent verdict
 *   release, the same shape as QTE's — then SetState(5,-1) @0x15bcc6.
 *   `Talent::QuitGameStart @0x15bc54` = SetState(5,-1) + the retry script
 *   [form+0x2ec] (written by op151) through RunEventScript @0x15bc74.
 * - `Talent::SetSelect(bool) @0x15b4b8` swaps the ACTIVE panel: false ->
 *   pair (+0x108,+0x110), true -> (+0x144,+0x148) stored at (+0x25c,
 *   +0x260) (@0x15b4c2-@0x15b4d8).
 *
 * REFUSED BY NAME: which tbh case decrements the stage timer +0x264
 * (DrawBackRect @0x15a8e6/0x15a906 reads it; the per-frame decrement lane
 * was not settled) and the heartbeat audio (SOUND sheet lane). None of
 * them gates the verdict plumbing above, and every refusal here stays
 * inert. (The +0x60 key refusal was SETTLED by P6-AB above: ordinary
 * bank text, and no verdict path reads it.)
 */

/** Op142 StartTalent(PKc key, s1 a2, s2 a3, i a4, i a5) @0x15cdb0 operand
 *  decode (P6-AB): u32@8 = keyOperand — a databank OFFSET, materialised as
 *  the text pointer [this+0x40] + u32@8 by the case's gate leg
 *  `ldrb r2,[cmd,#4]; lsls; bpl.w #0x14b864` (@0x149990-@0x149996;
 *  @0x14b864 `ldr r1,[r4,#0x40]; adds r1,r7` → `bl #0x15cdb0` @0x1499c0;
 *  all 9 shipped rows carry byte@4 = 0, so the text leg is the only one
 *  ever taken). Pass `opts.keyText` (resolveRoP6Text at the chunk's own
 *  bank) for the CONTENT LABEL — the verdict triple (+0x38/+0x3c/+0x40)
 *  is armed separately by op145 and read by QuitSelectState @0x15bc9c;
 *  the key never gates a verdict (EventTalent-space store/scan cited in
 *  this file's header). */
export function roP6TalentStart(args, opts = {}) {
  const u16 = (o) => (args && args.length > o + 1 ? args[o] | (args[o + 1] << 8) : 0);
  const u32 = (o) => (args && args.length > o + 3
    ? ((args[o] | (args[o + 1] << 8) | (args[o + 2] << 16) | (args[o + 3] << 24)) | 0) : 0);
  const spec = {
    keyOperand: u32(0), // u32@8 — bank offset of the label run
    beat: u16(4), // u16@12 — SetHeartBeat operand @0x15cde0 (levels 1..4 @0x15a5a6)
    a3: u16(6), // u16@14
    a4: u32(8), // u32@16 → +0xc
    a5: u32(12), // u32@20 → +0x10
    stages: ROP6_TALENT_STAGES, // fixed 5 @0x15cdd4
  };
  if (typeof opts.keyText === 'string') spec.keyText = opts.keyText; // label, not a verdict key
  return spec;
}

/** Gauge/heartbeat art provenances (round 3): set 155 heartbeat, 4 levels. */
export const ROP6_TALENT_STAGES = 5; // @0x15cdd4
export const ROP6_TALENT_TIMER_SET = 0x91; // 145, image idx = value @0x15b4fc/0x15b524
export const ROP6_TALENT_ANSWER = Object.freeze({ TRUE: 0, LIE: 1, THIRD: 2 });

/**
 * Decode the op145 verdict-triple (args = raw fwd bytes from +8,
 * [u16@8, u16@10, u32@12, u32@16, u32@20] — EventTalent::SetSelect
 * @0x15c784 writes @0x38/@0x3c/@0x40):
 */
export function roP6TalentSelectScripts(args) {
  const u16 = (o) => (args && args.length > o + 1 ? args[o] | (args[o + 1] << 8) : 0);
  const u32 = (o) => (args && args.length > o + 3
    ? ((args[o] | (args[o + 1] << 8) | (args[o + 2] << 16) | (args[o + 3] << 24)) | 0) : 0);
  return { panel: u16(0), s2: u16(2), trueScp: u32(4), lieScp: u32(8), thirdScp: u32(12) };
}

/**
 * Tickable talent model. Host wires: op142 opens it (heartbeat level = a1
 * via SetHeartBeat @0x15cde0, stages 5), op145 arms the verdict triple,
 * op151 arms the retry script, and the answer press resolves through
 * `answer()` — which mirrors QuitSelectState: verdict script chosen,
 * park released ONLY by the host after it ran the script.
 */
export function createRoP6TalentModel(opts = {}) {
  const s = {
    stages: ROP6_TALENT_STAGES, // ET+5 @0x15cdd4
    beat: Math.min(4, Math.max(0, opts.beat | 0)), // SetHeartBeat cmp #4 @0x15a5a6
    state: 0, // form +0x274
    answer: null, // +0x275 (-1 until pressed)
    panel: 0, // SetSelect bool @0x15b4b8
    scripts: null, // op145 triple
    retryScp: null, // op151 [form+0x2ec]
    timer: 0, // SetTimerTime(i) ring value 1..9 @0x15b4e0 (0 = unset)
    gaugeShown: 0,
    resolved: false,
    resolvedScp: null,
  };
  return {
    state: s,
    /** op145 landed. */
    setSelect(args) { s.scripts = roP6TalentSelectScripts(args); },
    /** op151 RestartTalent(i). */
    setRetry(id) { s.retryScp = id | 0; },
    /** one stage spent: ChangeGauge @0x15b468 (index stages-1 into +0x1e8). */
    spendStage() {
      if (s.stages <= 0) return; // RestartTalent's own zero-guard @0x15c56e
      s.gaugeShown = Math.max(s.gaugeShown, s.stages);
      s.stages -= 1;
    },
    /** _sgYesBut and _sgNoBut press -> SelectTrueLieBut(a) @0x15b394, plus
     *  timeout slot THIRD (2 -> thirdScp). Returns the verdict script to run
     *  (>= 0), or null when the answer widget is not visible (the flag gates
     *  @0x15b39e..@0x15b3cc — the model asks for an explicit `armed` boolean
     *  from the host). */
    answer(which, { armed = true } = {}) {
      if (s.resolved || !armed) return null; // visible-gate parity
      if (which !== 0 && which !== 1 && which !== 2) return null;
      s.answer = which; // +0x275 @0x15b3a6
      if (!s.scripts) { s.resolved = true; s.resolvedScp = null; return null; }
      // QuitSelectState @0x15bca4-@0x15bcc0: scp = scripts[answer]; run it.
      const scp = (which === 0 ? s.scripts.trueScp : (which === 1 ? s.scripts.lieScp : s.scripts.thirdScp)) | 0;
      s.resolved = true;
      s.resolvedScp = scp === -1 ? null : scp;
      return s.resolvedScp;
    },
    /** QuitGameStart @0x15bc54: retry script (op151), -1 = none. */
    giveUp() {
      if (s.resolved) return null;
      s.resolved = true;
      s.resolvedScp = s.retryScp != null && (s.retryScp | 0) !== -1 ? (s.retryScp | 0) : null;
      return s.resolvedScp;
    },
    /** Heartbeat plan (effects.roP6TalentPlan owns set-155 geometry). */
    plan(geom = {}) {
      const ops = [];
      if (s.beat >= 1 && !s.resolved) {
        ops.push({ op: 'sprite', set: 0x9b, motion: s.beat - 1, x: geom.cx ?? 640, y: geom.cy ?? 384 }); // @0x15a5c8
      }
      if (s.timer >= 1 && s.timer <= 9) {
        ops.push({ op: 'sprite', set: ROP6_TALENT_TIMER_SET, motion: s.timer, x: geom.timerX ?? geom.cx ?? 640, y: geom.timerY ?? 0 }); // @0x15b524 sxth(i) image idx
      }
      for (let i = 0; i < s.gaugeShown && i < ROP6_TALENT_STAGES; i += 1) {
        ops.push({ op: 'gauge', idx: i, spent: i >= s.stages }); // widget array +0x1e8 @0x15b494
      }
      return ops;
    },
  };
}
