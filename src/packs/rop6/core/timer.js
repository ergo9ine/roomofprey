/** Pack-6 (회색도시 2) EventTimer: the countdown timers (track CT).
 *
 * Provenance: the THEATER blob `libmyst2.theater.5579f076.arm32` (the build
 * the device runs), class `EventTimer` (`Singleton<EventTimer>::_pInstance
 * @0xa06920`; ctor @0x1b3814, built by `IngameEvent::IngameEvent` +0xa6
 * @0x1b68ea, which `IngameMain::Init @0x1c8692` constructs on every in-game
 * entry). Record: `.analysis/rop6/audit/CT1-timers.md`.
 *
 * THE OBJECT (int64 fields, per slot i at +i*8 unless noted):
 *   +0x04 initial ms   +0x1c total ms (-1 = unarmed)   +0x34 start (clock at
 *   resume)   +0x4c banked elapsed ms   +0x64+i paused byte   +0x67+i show
 *   byte   +0x6c+i*4 expiry script   +0x90+i*4 frame sprite   +0x78/+0x80/
 *   +0x84 the checkpoint (ms / script / flag).
 *
 * THE THREE SLOTS:
 *   0 SELECT  EventSelect::SetSelectStart @0x1b4dc0: op100 s16@12 > 0 ->
 *             StartTimer(0, sec, default s16@14, 1) @0x1b4e2e, else
 *             InitTimer(0) @0x1b4e48. Drawn/checked only by the select
 *             forms' `_cusTimer__OnDraw` (@0x1b5e12 / @0x1b5e2e); expiry ->
 *             `EventSelect::SelectAns(-1)` @0x1b5ce0 (the default branch).
 *   1 HIDDEN  op218 -> StartTimer(1, s32@8, u32@12, 0) @0x19b024; op219 ->
 *             InitTimer(1) @0x19aff4. No sprite (SetTimerMotion returns for
 *             slot 1 @0x1b2c32), show byte forced 0 @0x1b2eb8.
 *   2 HUD     op213 -> StartTimer(2, s16@10, u32@12, s16@8 == 1) @0x19b110
 *             (`sub lr,r4,#1; rsbs r4,lr,#0; adc r4,r4,lr` @0x19b0f2-@0x19b0fe
 *             is the ==1 idiom and NOTHING remaps it before `str r4,[sp,#4]`
 *             @0x19b10a); op217 -> InitTimer(2) @0x19b036. (op214 AddTimer
 *             @0x19b0d0 and ops 215/216 SetCheckPointTimer @0x19b096/@0x19b064
 *             ship 0 commands: the checkpoint is never armed in the shipped
 *             game, see CT1 section 3.)
 *
 * HOW IT COUNTS: wall-clock milliseconds on the device (cflFactory timer
 * object, vtbl+0x30 then vtbl+8, e.g. @0x1b2e36-@0x1b2e4a), banked across
 * pauses. The port counts GUEST TICKS: the guest runs one frame per 33 ms
 * (`1000/30` by `__aeabi_idiv` in `cNixSystem::SetFps @0x297a5c`, TK1), so
 * elapsed ms = ticks x 33. Callers pass `now` = their tick counter (the play
 * loop's frame). Once the fixed 30 Hz stepper runs the loop, one tick is one
 * guest frame of wall time and the countdown matches the device.
 *
 * THE STATE MACHINE (every method cites its body):
 *   StartTimer @0x1b2dac  sec <= 0 is a no-op (`cmp; sbcs; bge` @0x1b2dce-
 *     @0x1b2dd2, signed int64); ms = sec*1000 (@0x1b2dda-@0x1b2e18) into
 *     +0x1c (memcpy @0x1b2e1e) and +0x04 (@0x1b2e2e); start = now
 *     (@0x1b2e5a); banked = 0 (@0x1b2e74); script (@0x1b2e78); then
 *     PauseTimer(i,0) and PauseTimer(i,1) (@0x1b2e8e/@0x1b2e98, slot 1
 *     @0x1b2ebe/@0x1b2ec8): EVERY TIMER STARTS PAUSED; SetTimerMotion(i,1)
 *     (the appear motion). It never writes the paused byte itself; it
 *     rewrites every clock word, so it also re-arms a STALE slot (loadData)
 *     as a fresh countdown.
 *   AddTimer @0x1b2fdc  total <= 0 no-ops (@0x1b30bc-c2); deltaMs =
 *     deltaSec*1000 applied with sign = flag (@0x1b3040-88); a new total
 *     <= 0 clamps to 0 (@0x1b3132-4c); initialMs untouched.
 *   PauseTimer @0x1b2c9c  no-op when total <= 0 (@0x1b2cda-@0x1b2ce0) or
 *     when the paused byte already equals the request (@0x1b2ce4-@0x1b2cea);
 *     pause banks now-start (@0x1b2d3a-@0x1b2d78), resume sets start = now
 *     (@0x1b2d82-@0x1b2da4).
 *   PauseAllGameTimer @0x1b2f30 = slots 1 and 2; PauseAllTimer @0x1b2f4c = 0..2.
 *   InitTimer @0x1b36e4  -1 = all three (@0x1b36f6-@0x1b3706); a slot's
 *     int64s become -1, paused/show bytes 0 (@0x1b3744-@0x1b3758); slot 2
 *     also disarms the checkpoint (@0x1b378c); FreeTimerRes frees the sprite.
 *   DrawTimer @0x1b59ac  (the per-frame half; the play loop runs it):
 *     returns unless IsTimerOnState (@0x1b59f0); while the frame sprite runs
 *     its appear motion it returns before the update (`cmp sl,#0; bne`
 *     @0x1b5d44-@0x1b5d48; the appear end switches to the rest motion
 *     @0x1b5a9c); elapsed = paused ? banked : banked + now - start
 *     (@0x1b5ab8-@0x1b5bc2 / @0x1b5cf0-@0x1b5d20); remaining clamps at 0
 *     (@0x1b5bfa-@0x1b5c16); the digits draw iff the show byte (@0x1b5c1c-
 *     @0x1b5c22 -> DrawTime @0x1b5db4); EXPIRY when elapsed >= total
 *     (`cmp; sbcs; blt` @0x1b5cc8-@0x1b5cce): slot 0 -> SelectAns(-1)
 *     @0x1b5ce0; slots 1/2 -> MiniGame_QTE::ExitForced if activated
 *     (@0x1b5d76/@0x1b5dcc), CloseMiniGame if a minigame lives (@0x1b5d7e/
 *     @0x1b5dc6), Event::RunEventScript([+0x6c+i*4], 1) (@0x1b5d84-@0x1b5d94,
 *     the RAW leg: RunSavedScriptNum @0x1c8f68 skips the band add when the
 *     flag is 1); then InitTimer(i) (@0x1b5ce8). The CALLER performs the
 *     expiry actions (they belong to the loop's owners); step() reports it.
 *   IsTimerOnState @0x1b3540  slot 0: armed. Slots 1/2: armed AND
 *     ([IngameMain+0x14] == 0, the field/HUD state, OR MiniGame_QTE::
 *     IsActivated @0x1ff9bc OR a MiniGame_* instance lives, IsMiniGameActive
 *     @0x1b34fc). The caller supplies `on`.
 *   DrawTime @0x1b3154  slot 2: three ITOA(q,2) fields over the remaining ms
 *     with divisors 60000/1000/10 (`movw ip,#0xea60` @0x1b32fa, `ite eq`
 *     @0x1b3484-@0x1b348e); a field
 *     takes q = rem/d only when d < rem STRICTLY (`cmp; sbcs; blt`
 *     @0x1b33b4-@0x1b33ba), so exactly 60000 ms shows 00:60:00. Slot 0: the
 *     image (0x147,1) clipped to w*remaining/initial (`__aeabi_ldivmod`
 *     @0x1b329e, DrawImgClip @0x1b32ba).
 *   SaveTimerData @0x1b3918 / LoadTimerData @0x1b3a90  the D-lane legs
 *     (GameUtilSave::SaveDData @0x1eff68 / LoadDData @0x1f0378): the save
 *     pauses all three slots and writes remaining = total - banked; the load
 *     restarts each slot with its remaining whole seconds (see saveData /
 *     loadData below; the port carries the payload in its position blob).
 */

import { applyRoP6Patch, resolveRoP6PatchPolicy } from './patches/policy.js';

function resolveTimerPolicy(opts) {
  if (opts?.patchPolicy) return opts.patchPolicy;
  if (typeof opts?.patchMode === 'string') return resolveRoP6PatchPolicy(opts);
  return null;
}

/** Guest frame period (TK1: 1000/30 by `__aeabi_idiv` @0x297a5c). */
export const ROP6_TIMER_TICK_MS = 33;

/** The three EventTimer slots. */
export const ROP6_TIMER_SLOT = Object.freeze({ select: 0, hidden: 1, hud: 2 });

/** Frame-sprite appear motion: `SetTimerMotion(i,1)` = sprite data 1, which
 *  carries 9 cuts in BOTH sprite sets (sprite.png/1_8.bin slot 2, 1_258.bin
 *  slot 0; pinned by tests/rop6-timer.test.js). Each cut has duration 0; the
 *  port spends one drawn tick per cut (named `rop6-timer-appear-ticks`: the
 *  cGameSprite tick rule for a 0-duration cut is not re-derived). */
export const ROP6_TIMER_APPEAR_CUTS = 9;

/** DrawTime's field divisors (60000 @0x1b32fa; 1000/10 by the ite
 *  @0x1b3484-@0x1b348e). */
export const ROP6_TIMER_DIVISORS = Object.freeze([60000, 1000, 10]);

/** Slot-2 art: the frame sprite (SetTimerMotion @0x1b2c3c-@0x1b2c52: set 8 for
 *  slot 2, 0x102 for slot 0) and the digit font (`UIHelper_ImageFont::Init
 *  (this+0xa0, 8, 10, match, -calc(4), 1)` @0x1b2f06; the match table
 *  @0x859f34 maps '0'..'9' to images 4..13). Box/offset constants come from
 *  DrawTime (@0x1b333a 0x36, @0x1b3346 0x34, @0x1b3352 4) and DrawTimer
 *  (@0x1b5dd2 -0x50, @0x1b5ddc 0x28). */
export const ROP6_TIMER_HUD_ART = Object.freeze({
  spriteSet: 8, restData: 0, appearData: 1,
  digitSet: 8, digitFirstImage: 4,
  boxW: 0x36, boxH: 0x34, boxGap: 4, dx: -0x50, dy: 0x28,
  align: 0x11, scale: 100,
});

/** Slot-0 art (the select gauge): sprite set 0x102 (@0x1b2c40), gauge image
 *  (0x147, 1) (LoadImgSet @0x1b31ca, info vtbl+0x28 @0x1b31d4), offsets
 *  -0x52 / 0x3e (@0x1b5d50 / @0x1b5d5a). */
export const ROP6_TIMER_SELECT_ART = Object.freeze({
  spriteSet: 0x102, gaugeSet: 0x147, gaugeImage: 1, dx: -0x52, dy: 0x3e,
});

/** The tutorial the first HUD draw of a shown timer runs:
 *  `IngameGame::TutorialRun(0x16)` @T 0x1af6b0 / @0x1af77e (latch +0x101 @0x1af784)
 *  -> `Tutorial::Run(0x16, 0, 0, false)` @T 0x1a56ec -> `SET_08[0x16]`
 *  (steps `[502, 1]`, `switchId = 21`, `GameSwitch::GetSwitchTutorial(21)` @T 0x1a35e8,
 *  `ShowForm<Tutorial>(36)` @T 0x1a574c, `Tutorial::__Init` @T 0x1a5560). */
export const ROP6_TIMER_TUTORIAL = 0x16;

/** Pinned Tutorial::Run(0x16) descriptor (@T 0x1a56ec / SET_08 row 0x16). */
export const ROP6_TIMER_TUTORIAL_SPEC = Object.freeze({
  id: 0x16,
  sheet: 'SET_08',
  formId: 36,
  switchId: 21,
  steps: Object.freeze([502, 1]),
  doneState: 2,
  runAddr: 0x1a56ec,
  ingameRunAddr: 0x1af6b0,
  initAddr: 0x1a5560,
  showFormAddr: 0x1a574c,
});

/** Read one SET_08 tutorial row (`Tutorial::Run` @T 0x1a56ec: stride 20,
 *  8x s16 step ids at +0..+0xe terminated by <0, i32 switchId at +0x10). */
export function roP6TutorialRow(tables, id) {
  const s8 = tables?.sheets?.SET_08;
  if (!s8 || !Number.isInteger(id) || id < 0 || id >= s8.count) return null;
  const dv = new DataView(s8.rows.buffer, s8.rows.byteOffset + id * s8.stride, s8.stride);
  const steps = [];
  for (let i = 0; i < 8; i += 1) {
    const v = dv.getInt16(i * 2, true);
    if (v >= 0) steps.push(v);
  }
  const switchId = dv.getInt32(0x10, true);
  return { id, formId: ROP6_TIMER_TUTORIAL_SPEC.formId, switchId, steps };
}

const i32 = (v) => v | 0;
const s16 = (v) => ((v & 0xffff) << 16) >> 16;

/**
 * Decode one VM timer emit ({k:'timer', op, args} from vm.js, args = the
 * resolved operands in opcodes.js `av` order) into a timer verb. Returns null
 * for anything else. The reads follow the stage-2 bodies: op213 `ldrsh
 * [sp,#0x6a]` (seconds, sign-extended to int64 @0x19b0de-@0x19b0e6), `ldrsh
 * [sp,#0x68]` (mode) and `ldr [sp,#0x80]` (script); op218 `ldr [sp,#0x78]`
 * (seconds, `asrs #0x1f` @0x19b00c) and `ldr [sp,#0x7c]` (script).
 */
export function roP6TimerVerbOf(e) {
  if (!e || e.k !== 'timer' || !Array.isArray(e.args)) return null;
  switch (e.op) {
    case 213:
      return { verb: 'start', idx: ROP6_TIMER_SLOT.hud, sec: s16(e.args[1]), script: i32(e.args[2]), show: s16(e.args[0]) === 1 };
    case 218:
      return { verb: 'start', idx: ROP6_TIMER_SLOT.hidden, sec: i32(e.args[0]), script: i32(e.args[1]), show: false };
    case 217:
      return { verb: 'init', idx: ROP6_TIMER_SLOT.hud };
    case 219:
      return { verb: 'init', idx: ROP6_TIMER_SLOT.hidden };
    case 214:
      // [m2-p6-core-vm-save-timer] AddTimer @T 0x19b09e: slot HARDCODED 2
      // (`movs r1,#2` @0x19b0cc), delta = s16@10 sign-extended to int64,
      // the stack flag = (s16@8 == 1) via the rsbs/adc idiom @0x19b0b4-c2.
      return { verb: 'add', idx: ROP6_TIMER_SLOT.hud, sec: s16(e.args[1]), flag: s16(e.args[0]) === 1 };
    case 215:
      // SetCheckPointTimer @T 0x19b06c: sec = s16@8 (int64 sign-extended),
      // script = s16@10 (stack), flag r3 = 0 (`movs r3,#0` @0x19b094).
      return { verb: 'checkpoint', sec: s16(e.args[0]), script: s16(e.args[1]), flag: 0 };
    case 216:
      // SetCheckPointTimer @T 0x19b03e: sec = u32@8 (int64 sign-extended),
      // script = u32@12 (stack), flag r3 = 1 (`movs r3,#1` @0x19b062).
      return { verb: 'checkpoint', sec: i32(e.args[0]), script: i32(e.args[1]), flag: 1 };
    default:
      return null;
  }
}

/** The select slot's verb from op100's emit ({k:'select-start', args}):
 *  SetSelectStart's r3 = s16@12 (seconds) and stack s16@14 (the default
 *  branch, stored as the slot's script @0x1b4e20). */
export function roP6SelectTimerVerbOf(e) {
  if (!e) return null;
  if (e.k === 'select-confirm' && e.stopTimer === true) return { verb: 'init', idx: ROP6_TIMER_SLOT.select };
  if (e.k !== 'select-start' || !Array.isArray(e.args)) return null;
  const sec = s16(e.args[2]);
  if (sec > 0) return { verb: 'start', idx: ROP6_TIMER_SLOT.select, sec, script: s16(e.args[3]), show: true };
  return { verb: 'init', idx: ROP6_TIMER_SLOT.select };
}

/** `GameUtilUtil::ITOA(v, n, out)` @0x1e5c2c: the digits of v (none when
 *  v <= 0, @0x1e5c32-@0x1e5c3c) left-padded with '0' up to n (@0x1e5c6c-
 *  @0x1e5c84); a longer number is never truncated. */
export function roP6Itoa(v, n) {
  const x = i32(v);
  const digits = x > 0 ? String(x) : '';
  return digits.length < n ? '0'.repeat(n - digits.length) + digits : digits;
}

/** DrawTime's slot-2 fields for a remaining ms (see the header). Under
 *  `ROP6-B10`, exact boundary multiples (`d === rem`) use inclusive `d <= rem`
 *  so 60000ms -> "01:00:00", 1000ms -> "00:01:00", 10ms -> "00:00:01". */
export function roP6TimerDigits(remainingMs) {
  let rem = Math.max(0, Math.trunc(Number(remainingMs) || 0));
  const opts = arguments.length > 1 ? arguments[1] : null;
  const patchPolicy = resolveTimerPolicy(opts);
  return ROP6_TIMER_DIVISORS.map((d, group) => {
    const inclusive = d === rem && applyRoP6Patch(patchPolicy, 'ROP6-B10', 'timer.drawTimeBoundary', { group, remainingMs: rem, divisor: d });
    const q = (d < rem || inclusive) ? Math.floor(rem / d) : 0;
    rem -= q * d;
    if (rem < 0) rem = 0; // @0x1b3422-@0x1b343c
    return roP6Itoa(q, 2);
  });
}

function freshSlot() {
  return { initialMs: -1, totalMs: -1, startTick: -1, bankedTicks: -1, paused: false, show: false, script: -1, appearLeft: 0, stale: false };
}

function freshCheckpoint() {
  return { ms: -1, script: -1, armed: false };
}

function loadRoP6TimerSlotExact(slots, i, spec, now) {
  const s = slots[i];
  s.initialMs = spec.initMs > 0 ? spec.initMs : spec.rem;
  s.totalMs = spec.rem;
  s.startTick = now;
  s.bankedTicks = 0;
  s.stale = false;
  s.script = i32(spec.script);
  s.show = i === ROP6_TIMER_SLOT.hidden ? false : spec.show;
  s.paused = true;
  s.appearLeft = i === ROP6_TIMER_SLOT.hidden ? 0 : ROP6_TIMER_APPEAR_CUTS;
}

function parseRoP6TimerLoadRows(data, now) {
  if (!Number.isInteger(now)) return null;
  const rows = ['initialMs', 'remainingMs', 'show', 'script'].map((k) => (data && Array.isArray(data[k]) ? data[k] : null));
  if (rows.some((r) => !r || r.length !== 3 || r.some((v) => !Number.isInteger(v)))) return null;
  const [initialMs, remainingMs, show, script] = rows;
  return { initialMs, remainingMs, show, script };
}

/** `EventTimer::AddTimer @T 0x1b2fdc` (slot, int64 deltaSec, flag):
 *  deltaMs = deltaSec*1000 (the umull/mla @0x1b3022-2e); applied =
 *  deltaMs when flag!=0 else -deltaMs (the limit 1/-1 multiply
 *  @0x1b3040-48 + @0x1b307c-88); total <= 0 is a NO-OP return (the
 *  0-vs-total compare @0x1b30bc-c2 blt); else total += applied
 *  (@0x1b30fc-106) and a non-positive result clamps to 0 (the
 *  0-vs-new compare @0x1b3132-38, store @0x1b313a-4c). initialMs is
 *  never touched. A stale (loadData-remnant) slot refuses like pause. */
function addRoP6TimerDelta(slots, okIdx, i, deltaSec, flag) {
  if (!okIdx(i)) return { added: false, refused: `rop6-timer-add-bad-slot:${String(i)}` };
  const n = Number(deltaSec);
  if (!Number.isInteger(n)) return { added: false, refused: `rop6-timer-add-bad-delta:${String(deltaSec)}` };
  const s = slots[i];
  if (s.stale) return { added: false }; // a stale clock expires at its first on-check (loadData)
  if (!(s.totalMs > 0)) return { added: false }; // @0x1b30bc-c2: total <= 0 -> return (unarmed -1 included)
  const deltaMs = n * 1000;
  s.totalMs += flag ? deltaMs : -deltaMs; // @0x1b30fc-106 (limit*deltaMs)
  if (s.totalMs <= 0) s.totalMs = 0; // @0x1b3132-4c clamp
  return { added: true, totalMs: s.totalMs };
}

function viewRoP6TimerSlot(ctx, i, now, viewOpts) {
  const { on = false } = viewOpts;
  if (!ctx.okIdx(i)) return null;
  const s = ctx.slots[i];
  if (!ctx.armed(i)) return { idx: i, armed: false };
  const pol = ctx.policyFor(viewOpts);
  const m = ctx.measure(i, now);
  return {
    idx: i, armed: true, paused: s.paused, show: s.show, on: !!on,
    phase: s.appearLeft > 0 && i !== ROP6_TIMER_SLOT.hidden ? 'appear' : 'rest', appearLeft: s.appearLeft,
    initialMs: s.initialMs, totalMs: s.totalMs, elapsedMs: m.elapsedMs, remainingMs: m.remainingMs,
    script: s.script, digits: s.show ? roP6TimerDigits(m.remainingMs, { patchPolicy: pol }) : null, stale: s.stale,
  };
}

function saveRoP6TimerData(ctx, now, pauseFirst) {
  if (!ctx.okNow(now)) return null;
  if (pauseFirst) for (const i of [0, 1, 2]) ctx.pause(i, true, now); // PauseAllTimer(1) @0x1b392c
  const out = { initialMs: [], remainingMs: [], show: [], script: [] };
  let any = false;
  for (const i of [0, 1, 2]) {
    const s = ctx.slots[i];
    const on = ctx.armed(i);
    if (on) any = true;
    out.initialMs.push(s.initialMs);
    out.remainingMs.push(!on ? -1 : s.stale ? s.totalMs : s.totalMs - ctx.elapsedTicks(i, now) * ROP6_TIMER_TICK_MS);
    out.show.push(s.show ? 1 : 0);
    out.script.push(s.script);
  }
  const cp = ctx.getCheckpoint();
  if (cp.armed) {
    any = true;
    out.checkpoint = { ...cp };
  }
  return any ? out : null;
}

function loadRoP6TimerData(ctx, data, now, pol) {
  for (const i of [0, 1, 2]) ctx.slots[i] = freshSlot();
  ctx.setCheckpointState(freshCheckpoint());
  if (data === null || data === undefined) return { loaded: false, slots: [] };
  const parsed = parseRoP6TimerLoadRows(data, now);
  if (!parsed) {
    return { loaded: false, refusal: 'rop6-timer-load-bad-payload (want {initialMs,remainingMs,show,script} x3 ints)', slots: [] };
  }
  const { initialMs, remainingMs, show, script } = parsed;
  const loaded = [];
  for (const i of [0, 1, 2]) {
    const rem = remainingMs[i];
    if (rem === -1) continue; // total -1 = unarmed
    const sec = Math.trunc(rem / 1000) | 0; // __aeabi_ldivmod @0x1b3b9c (truncates toward 0; `| 0` folds -0)
    const needsFix = rem <= 0 || rem !== sec * 1000 || (initialMs[i] > 0 && initialMs[i] !== sec * 1000);
    if (needsFix && applyRoP6Patch(pol, 'ROP6-B11', 'timer.loadDataPrecision', { slot: i, remMs: rem, initialMs: initialMs[i] })) {
      if (rem > 0) {
        loadRoP6TimerSlotExact(ctx.slots, i, { rem, initMs: initialMs[i], show: show[i] !== 0, script: script[i] }, now);
        loaded.push({ idx: i, sec, stale: false });
      } else {
        ctx.init(i);
      }
    } else if (sec > 0) {
      ctx.slots[i].initialMs = initialMs[i];
      ctx.start(i, sec, script[i], show[i] !== 0, now); // @0x1b3bc4 (StartTimer rewrites +0x04 and forces slot 1's show byte 0)
      loaded.push({ idx: i, sec, stale: false });
    } else {
      ctx.slots[i] = { ...freshSlot(), initialMs: initialMs[i], totalMs: rem, show: show[i] !== 0, script: i32(script[i]), stale: true };
      loaded.push({ idx: i, sec, stale: true });
    }
  }
  if (data.checkpoint && data.checkpoint.armed && Number.isInteger(data.checkpoint.ms) && data.checkpoint.ms > 0) {
    ctx.setCheckpointState({ ms: data.checkpoint.ms, script: i32(data.checkpoint.script), armed: true });
  }
  return { loaded: loaded.length > 0, slots: loaded };
}

/**
 * Create the three-slot EventTimer. `now` everywhere is the caller's tick
 * counter. Pure state; never throws on bad input (a bad slot or a non-integer
 * clock is a no-op that reports `refused`).
 */
export function createRoP6EventTimer(opts = null) {
  const defaultPolicy = resolveTimerPolicy(opts);
  const slots = [freshSlot(), freshSlot(), freshSlot()];
  let checkpoint = freshCheckpoint();
  const okIdx = (i) => Number.isInteger(i) && i >= 0 && i < 3;
  const okNow = (n) => Number.isInteger(n);
  const policyFor = (callOpts) => resolveTimerPolicy(callOpts) ?? defaultPolicy;
  // armed = total != -1 (IsTimerOnState @0x1b3552-@0x1b3562 / @0x1b357c-@0x1b35b4):
  // StartTimer only ever stores total > 0; a LOADED stale slot keeps a
  // memcpy'd total < 1000 that is not -1 (see loadData).
  const armed = (i) => okIdx(i) && (slots[i].totalMs > 0 || slots[i].stale);

  function pause(i, p, now) {
    if (!okIdx(i) || !okNow(now)) return { refused: `rop6-timer-pause-bad-args:${String(i)}:${String(now)}` };
    const s = slots[i];
    if (s.stale) return { changed: false }; // a stale clock expires at its first on-check whatever PauseTimer does (loadData)
    if (!(s.totalMs > 0)) return { changed: false }; // @0x1b2cda-@0x1b2ce0 (unarmed -1 included)
    const want = !!p;
    if (s.paused === want) return { changed: false }; // @0x1b2ce4-@0x1b2cea
    s.paused = want;
    if (want) s.bankedTicks += now - s.startTick; // @0x1b2d3a-@0x1b2d78
    else s.startTick = now; // @0x1b2d82-@0x1b2da4
    return { changed: true };
  }
  function start(i, sec, script, show, now) {
    if (!okIdx(i) || !okNow(now)) return { started: false, refused: `rop6-timer-start-bad-args:${String(i)}:${String(now)}` };
    const n = Number(sec);
    if (!Number.isInteger(n) || !(n > 0)) return { started: false }; // bge @0x1b2dd2: 0 >= sec -> return
    const s = slots[i];
    s.initialMs = n * 1000; // +0x04 (@0x1b2e2e) and +0x1c (@0x1b2e1e memcpy)
    s.totalMs = n * 1000;
    s.startTick = now; // +0x34 (@0x1b2e5a)
    s.bankedTicks = 0; // +0x4c (@0x1b2e74)
    // [V-CT mustFix 1] every clock word is rewritten above (total @0x1b2e1e, initial
    // @0x1b2e2e, start @0x1b2e5a, banked @0x1b2e74), so a slot loadData left STALE
    // is a fresh countdown again — cleared BEFORE the PauseTimer pair, which then
    // pauses it like any start (a stale slot re-armed by the next timed op100 or
    // an op213/op218 runs its full time, it does not expire after the appear).
    s.stale = false;
    s.script = i32(script); // +0x6c+i*4 (@0x1b2e78)
    s.show = i === ROP6_TIMER_SLOT.hidden ? false : !!show; // @0x1b2eb8 / @0x1b2e88
    pause(i, false, now); // @0x1b2e8e / @0x1b2ebe
    pause(i, true, now); // @0x1b2e98 / @0x1b2ec8 -> starts PAUSED
    s.appearLeft = i === ROP6_TIMER_SLOT.hidden ? 0 : ROP6_TIMER_APPEAR_CUTS; // SetTimerMotion(i,1) (slot 1: none @0x1b2c32)
    return { started: true };
  }
  function init(i) {
    if (i === -1) { init(0); init(1); init(2); return { cleared: [0, 1, 2] }; } // @0x1b36f6-@0x1b3706
    if (!okIdx(i)) return { refused: `rop6-timer-init-bad-slot:${String(i)}` };
    slots[i] = freshSlot(); // @0x1b3744-@0x1b3758 (+ FreeTimerRes; slot 2 disarms the checkpoint @0x1b378c)
    if (i === ROP6_TIMER_SLOT.hud) checkpoint = freshCheckpoint();
    return { cleared: [i] };
  }
  function setCheckPoint(sec, script) {
    const n = Number(sec);
    if (!Number.isInteger(n) || n <= 0) {
      checkpoint = freshCheckpoint();
      return { armed: false };
    }
    checkpoint = { ms: n * 1000, script: i32(script), armed: true };
    return { armed: true, ms: checkpoint.ms, script: checkpoint.script };
  }

  function checkCheckpointFire(i, remainingMs, pol) {
    if (!checkpoint.armed || remainingMs > checkpoint.ms) return null;
    if (i !== ROP6_TIMER_SLOT.hud
      && applyRoP6Patch(pol, 'ROP6-B11', 'timer.drawTimerCheckpointSlot2Only', { slot: i, remainingMs, checkpointMs: checkpoint.ms })) {
      return null;
    }
    const fired = { idx: i, script: checkpoint.script };
    checkpoint = freshCheckpoint();
    return fired;
  }
  function elapsedTicks(i, now) {
    const s = slots[i];
    return s.paused ? s.bankedTicks : s.bankedTicks + (now - s.startTick);
  }
  function measure(i, now) {
    if (!armed(i)) return { armed: false };
    const s = slots[i];
    if (s.stale) return { armed: true, elapsedMs: null, remainingMs: 0, expired: true }; // the raw clock (epoch ms) >= total (loadData)
    const elapsedMs = elapsedTicks(i, now) * ROP6_TIMER_TICK_MS;
    return { armed: true, elapsedMs, remainingMs: Math.max(0, s.totalMs - elapsedMs), expired: elapsedMs >= s.totalMs };
  }
  /**
   * The DrawTimer pass for one slot at `now`. `on` = IsTimerOnState's host
   * half; `draw` = the call's bool (slot 1 is drawn false @0x1c7916). Returns
   * {on, phase, remainingMs, digits, expired: {idx, script} | null}; the
   * caller performs the expiry actions and then calls init(i).
   */
  function step(i, now, stepOpts = {}) {
    const { on = false, draw = true } = stepOpts;
    if (!okIdx(i) || !okNow(now)) return { refused: `rop6-timer-step-bad-args:${String(i)}:${String(now)}`, expired: null };
    if (!armed(i) || !on) return { on: false, expired: null }; // @0x1b59f0-@0x1b59f6
    const s = slots[i];
    if (draw && s.appearLeft > 0) { // the appear motion returns before the update (@0x1b5d44-@0x1b5d48)
      s.appearLeft -= 1;
      return { on: true, phase: 'appear', expired: null };
    }
    const pol = policyFor(stepOpts);
    const m = measure(i, now);
    const out = { on: true, phase: 'rest', remainingMs: m.remainingMs, digits: s.show ? roP6TimerDigits(m.remainingMs, { patchPolicy: pol }) : null, expired: null };
    const cp = checkCheckpointFire(i, m.remainingMs, pol);
    if (cp) out.checkpoint = cp;
    if (m.expired) out.expired = { idx: i, script: s.script }; // @0x1b5cc8-@0x1b5cce
    return out;
  }
  /** IsShowTimer @0x1b35b8: slot 0 = its show byte; else show AND on. */
  function isShow(i, on) {
    if (!armed(i)) return false;
    return i === ROP6_TIMER_SLOT.select ? slots[i].show : slots[i].show && !!on;
  }
  const helperCtx = {
    slots, okIdx, okNow, policyFor, armed, pause, start, init, elapsedTicks, measure,
    getCheckpoint: () => checkpoint,
    setCheckpointState: (cp) => { checkpoint = cp; },
  };
  /** A read-only view of one slot for painters / oracles. */
  function view(i, now, viewOpts = {}) {
    return viewRoP6TimerSlot(helperCtx, i, now, viewOpts);
  }
  /** `EventTimer::SaveTimerData @0x1b3918` (see module header & saveRoP6TimerData). */
  function saveData(now, { pauseFirst = true } = {}) {
    return saveRoP6TimerData(helperCtx, now, pauseFirst);
  }
  /** `EventTimer::LoadTimerData @0x1b3a90` (see module header & loadRoP6TimerData). */
  function loadData(data, now, loadOpts = null) {
    return loadRoP6TimerData(helperCtx, data, now, policyFor(loadOpts));
  }
  return {
    start, init, pause, setCheckPoint,
    addTimer: (i, deltaSec, flag) => addRoP6TimerDelta(slots, okIdx, i, deltaSec, flag), // EventTimer::AddTimer @T 0x1b2fdc
    pauseGame: (p, now) => [pause(1, p, now), pause(2, p, now)], // @0x1b2f30
    pauseAll: (p, now) => [pause(0, p, now), pause(1, p, now), pause(2, p, now)], // @0x1b2f4c
    armed, measure, step, isShow, view, saveData, loadData,
    checkpoint: () => ({ ...checkpoint }),
    snapshot: () => slots.map((s) => ({ ...s })),
  };
}
