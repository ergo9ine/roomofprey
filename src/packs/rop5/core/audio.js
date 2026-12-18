/** RoP5 (회색도시) audio host model: buses, channels, volumes, fades.
 *
 * Pure reducer over `cSoundEngineController` (guest `libmyst.original.arm32`,
 * THUMB). It never touches Web Audio or the DOM: `audioHandle(state, event)`
 * returns the next state plus the NAMED platform actions the shell (P5-H)
 * must execute. Fail-closed: unknown bus / channel / id throws by name.
 *
 * Native ground (all vaddrs THUMB):
 * - Buses are the small ints 0/1/2 = BGM/FX/voice. Proven three times over:
 *   `EvtPlaySound` @0x10f63f dispatches bus 0->`ChStopBgm`/`ChPlayBgm`
 *   (@0x10f66e/@0x10f6d2), 1->`ChStopFx`/`ChPlayFx` (@0x10f67e/@0x10f6e4),
 *   2->`ChStopVoice`/`ChPlayVoice` (@0x10f690/@0x10f73c); `EvtChangeVol`
 *   @0x10effd reads the current vol via `ChGetVolBgm/Fx/Voice` on the same
 *   bus id (@0x10f02a/@0x10f036/@0x10f044); `ChSetVol` @0x10efcb routes
 *   0->Bgm, 1->Fx, else Voice (@0x10efd0/@0x10efdc/@0x10efec).
 * - Channels per bus: BGM 1 (ch<=0, `ChGetVolBgm` @0x10ea60), FX 3 (ch<=2,
 *   `ChGetVolFx` @0x10ea72), voice 2 (ch<=1, `ChGetVolVoice` @0x10ea84).
 *   `ChStopAll` @0x10f50d stops exactly BGM(0) + FX(0,1,2) + voice(0,1).
 * - Volumes are ints clamped to [0,100] (`CorrectVolValue` @0x10ed78).
 *   Option volumes live in GameSwitch+0x2c1c1 (BG) / +0x2c1c2 (Eff) /
 *   +0x2c1c3 (voice), vib flag +0x2c1c0 (`optVib`: written @0x14d5f8 and
 *   @0x11b2a4); defaults BG=40/Eff=60/voice=100/
 *   vib=1 (`InitOptionData` @0x11b299; `SetBGSndVol` @0x11b1e9,
 *   `SetEffSndVol` @0x11b215, `SetVoiceSndVol` @0x11b259).
 * - MIX FORMULA: `ChCalcOptVolAndRealVol` @0x10ea0d — RESOLVED in round 5
 *   (@0x10ea3b-@0x10ea47, see below): real = s16(trunc(event*opt/100))
 *   (the `sxth` @0x10ea46 sign-extends the quotient; `rop5MixVol`).
 * - Fade setup is `EvtChangeVol` @0x10effd: frames<=1 applies immediately
 *   (@0x10f0c2); else target+framesLeft persist and per-tick `ProcSound`
 *   @0x10f0d5 advances: step applies when framesLeft%interval==0
 *   (interval 0: every tick but the last), snaps to target on the last
 *   frame (@0x10f20a), framesLeft-- (@0x10f224). Step/interval: |d|<frames
 *   -> step=sign(d), interval=frames/|d| (@0x10f086); else interval=0,
 *   step=trunc(d/frames) (@0x10f0a6).
 * - FX auto-repeat (`ProcSound` @0x10f114): while isLoop(+0xaa)!=0 and
 *   guard(+0xad)==0, counter(+0xa4)++ per tick; counter==repeat(+0x9e)
 *   replays the channel index and clears the counter; counter>10000
 *   resets. Guard+0xad's fresh value is UNREAD (writer @0x10eef6 stores
 *   `ChSetVolFx`'s return, unproven) — default 0, flagged in the report.
 * - Voice play gates on `IsPlayableVoice` @0x10e9b9 (chapter voice-bought
 *   server flag) and ducks the BGM (`SetBgmVolDown` @0x10f5f0 inside
 *   `ChPlayVoice`). Duck-off (`SetBgmOriginVol` @0x10f3df) has ZERO thumb
 *   `bl` sites (SUPERSEDED by the round-5 block: the release happens via
 *   TAIL `b.w` from the voice stop/free paths — duck does not latch).
 * - Loop parameter (ChPlay r3) observed values: -1 = title/main BGM
 *   (`ChPlayBgm(1, ch, -1)` @0x15e418/@0x178d48 — BGM by design loops, so
 *   -1 reads as infinite) and 1 = op65 dialogue voice (@0x110d44), op99/
 *   op101 (@0x1115b0/@0x111634), FX-event default (@0x10f72a). The media
 *   layer consumes it through a virtual (@0x10e898), so 1's exact meaning
 *   (once? count?) is UNPROVEN: the reducer carries the raw value and the
 *   shell maps it (P5-H: verify audibly; see "Seams for P5-H").
 * - First play: `CheckAndPlayForFirstPlay` @0x10f363 resumes the saved BGM
 *   index+loop on the first user gesture (autoplay lock). The exact native
 *   defer trigger is unread; the reducer models it as an explicit gate.
 * - Vibration (`PlayVib` @0x10e79d): vib flag 0 honors mode 0 only, nonzero
 *   honors 0 and 1; mode 0 takes no args (reads as stop/cancel — the only
 *   coherent reading, since it fires even with vib off), mode 1 starts
 *   with (p0,p1). Anything else is ignored (@0x10e7d2).
 *
 * Opcode map (script -> sound): op37/38 vibrate, op65 dialogue voice,
 * op93 shake+vibrate, op95 BGM play, op96 BGM fade, op97 FX play, op98 FX
 * fade, op99 voice-ch0 play, op100 voice fade, op101 voice-ch1 play. Case
 * addresses in `ROP5_OPCODE_SOUND`; arg wiring in `rop5SoundEventFromOpcode`.
 *
 * ROUND 5 (P5-P) — what a RUNNING scene does (all re-read at the guest):
 * - MIX FORMULA PROVEN: `ChCalcOptVolAndRealVol` @0x10ea0d tail
 *   @0x10ea3b-@0x10ea47: `ldrsb opt` (bus byte) -> `muls vol*opt` ->
 *   `blx __aeabi_idiv(r=100)` -> `uxth`/`sxth` => real =
 *   s16(trunc(eventVol * optVol / 100)) (`rop5MixVol`). `ChSetVolFx`
 *   @0x10edfb applies it to the media
 *   object and stores the RAW event vol at this+0x5c+4ch; `ChSetVolBgm`
 *   @0x10ef11 same shape (raw vol at this+0x58) — option changes re-derive
 *   every channel's real vol (`ChSetAllVol` @0x10f285 loops all six).
 * - DUCK NUMERIC PROVEN: `SetBgmVolDown` @0x10f543: latch word this+0x7c
 *   (-1 = not ducked, init `InitBgmFxVoice` @0x10ecf1); a second voice
 *   while ducked only bumps the latch (@0x10f579). Fresh duck: saves the
 *   current BGM event vol into +0x7c and sets the channel to
 *   trunc(ref * 70 / 100) (`movs r0,#0x46; smulbb; idiv 100` @0x10f585-
 *   @0x10f59b -> `ChSetVolBgm` writes the DUCKED vol into the event slot —
 *   a save taken mid-duck persists the ducked volume, `SaveEandDGameData`
 *   @0x189f3a reads the same slots). Release `SetBgmOriginVol` @0x10f3df:
 *   skips while the lock byte this+0xae != 0 or the voice-playing flag
 *   this+0xbe != 0, else restores +0x7c through `ChSetVolBgm` and sets the
 *   latch back to -1. Byte +0xae (the duck lock) is carried as
 *   `state.duckLock`: a nonzero lock defers the release exactly like the
 *   voice-playing flag.
 * - DUCK RELEASE LIVES, ROUND 2 WAS WRONG: `SetBgmOriginVol` is reached by
 *   TAIL BRANCHES, not `bl`: `ChStopVoice` @0x10f4f1 and
 *   `ChFreeWithObject`'s voice arm @0x10f473 both `b.w` into it. So every
 *   voice stop AND every natural voice end releases the duck (the free
 *   first clears the +0xbe flag inside `ChFreeVoice` @0x10eb9f, so the
 *   gate passes). `ChStopAll` @0x10f50d stops voice(0)+voice(1) and
 *   releases the duck too.
 * - STOP PATHS FREE THE INDEX: `ChStopBgm` @0x10eabd -> `ChFreeBgm`
 *   @0x10ea97 and `ChStopFx` @0x10eb19 -> `ChFreeFx` @0x10eaf3 clear the
 *   channel index word to -1 (@0x10eab5/@0x10eb11); `ChStopFx` also zeroes
 *   isLoop(+0xaa) and the repeat guard(+0xad) (@0x10eb4b/@0x10eb4f). The
 *   round-2 "index survives" note applied to `InitEvtValue` alone —
 *   EvtPlaySound(-1) runs InitEvtValue THEN the stop/free pair.
 * - FX AUTO-REPEAT GUARD: play arms guard=1/counter=0 (`ChPlayFx`
 *   @0x10eef7/@0x10eefd); a natural end frees -> guard=0
 *   (`ChFreeWithObject` @0x10f451); `ProcSound` @0x10f114 counts only
 *   while isLoop != 0 AND guard == 0, replays the stored index with
 *   loop=1 (`mov r3,r6` @0x10f151) at counter==repeat(+0x9e) and re-arms.
 *   Voice fade processing in the all-channels loop is CH 0 ONLY
 *   (`ProcSoundEv` @0x10f272 `movs r2,#0`); a direct per-channel
 *   `ProcSound(bus,ch)` (@0x10f0d5) DOES advance voice ch1, reading its
 *   current volume from voice ch0 (`ChGetVolVoice(0)` @0x10f17a).
 * - EvtPlaySound ALWAYS FADES THE PLAY VOLUME: @0x10f6cd calls
 *   `EvtChangeVol` with frames = max(p6,1) BEFORE the play — op95 @12 and
 *   op97 @14 are those frame counts (real corpus: block 1003 op95
 *   [1,-1,10,40] = BGM 1, loop -1, 10-frame fade to vol 40; block 1202
 *   [7,-1,5,100]). A fresh BGM starts at the OLD slot volume and walks to
 *   the target — that is the scene-to-scene crossfade; there is no other
 *   implicit BGM handling on map change (`cGameInGameState::Run` @0x151761
 *   drives `ProcSound` every frame; states 3/4 freeze it and re-assert
 *   `CheckAndPlayForFirstPlay` once on exit @0x151775-@0x151787).
 * - FX LOOP SOURCE FIXED: @0x10f6e9-@0x10f72b derives it from the raw loop
 *   byte: repeat-mode (ChPlayFx loop -1 + isLoop=1 + repeatFrames forced 0)
 *   iff |loop+1| is ODD and p7<=0 — in practice op97 @11==0; @11==-1 gives
 *   isLoop=0 (plain once); @11==1 gives isLoop=2 with repeatFrames=@12.
 *   ChPlayFx's loop word is 1 on every normal path, so media-infinite FX
 *   ONLY comes from @11==0 — not from -1 (round-2 mapping corrected).
 * - VOICE RIDES THE TEXT LINE: op65 plays through `ChPlayVoice` directly
 *   (@0x10f5a3): it stops its own channel first ONLY while a media object
 *   reports playing (@0x10f5d5-@0x10f5eb), then ducks and stores the index
 *   (+0x54+2ch) and, for ch0, sets the +0xbe flag (@0x10f62b-@0x10f637).
 *   The NEXT LINE'S tap does not just replace — `ProcPrint` @0x13e9b5, on
 *   the ack byte [ev+0xec], calls `StopVoice` @0x13e98d: if a line-voice
 *   was armed ([ev+0x24] != -1) it runs `ChStopVoice(0)` and clears the
 *   arm (so a voice line is cut by the advance tap, and a no-voice next
 *   line cannot resurrect it; without an ack the old voice keeps playing).
 *   Entering SKIP (`cGameInGameEvent::SetSkip(1)` @0x13ea01, HUD skip
 *   buttons e.g. `cEventCommon::_pnlTouchSkip__OnKeypress` @0x13f039) also
 *   runs `ChStopVoice(0)`, and skipping suppresses op65 voice play
 *   (@0x110d33 `ldrb [r5,#8]` — the vm's `voiceSuppressed`). The op99 wait
 *   releases when the +0xbe flag clears (`ProcEventVoiceSound` @0x10ec7b
 *   returns `[this+0xbe] ^ 1`) — i.e. voice ended (free) or stopped.
 * - ISPLAYABLEVOICE EXTRA GATE: @0x10e9d3-@0x10e9d9 — chapter (GS+0) == -1
 *   returns NOT playable before the buy flag; voice never plays outside a
 *   chapter context.
 * - BGM STOP EVERYWHERE: `ChStopBgm` call sites outside the play paths:
 *   `cGameInGameState::Finalize` @0x15032b, `RunEnding` @0x1517d9,
 *   `RealRunNewGame` @0x151829 (via `ChStopAll`), `cGameMainMenuForm::
 *   OnConstruct` @0x15e401, `cGameTitleState::Initialize` @0x178933,
 *   `GameWorldMapForm::__ProcState_BGMFadeOut` @0x17a7b3 (after 6 ticks,
 *   counter [0x18c]) and `__ChangeWorldMapState` @0x17a68d — world-map
 *   transitions HARD-STOP the BGM; nothing crossfades on scene change.
 *   The in-game OPTIONS overlay instead holds and resumes: StartUp
 *   @0x14d853 saves `GetValueSoundIndex(0,0)` into [form+0x2e6] and tails
 *   `ChStopBgm(0)` @0x14d863; OnSpriteEnd @0x14dc87-@0x14dc9b replays it
 *   through `ChPlayBgm(id, 0, -1)`.
 * - `CheckAndPlayForFirstPlay` @0x10f363 also re-asserts FX ch0..2, but
 *   only when the loop word (+0x72+2ch) == -1 — reachable only from the
 *   @11==0 infinite FX path; BGM resume additionally requires event vol
 *   [this+0x58] > 0 (@0x10f375).
 * - `PlayUISoundFx` @0x10f759 id table SHAPE (runtime data at
 *   [[GameSwitch-style pp]+0x70], entries 8 B, fed by `SetSoundInfos`
 *   @0x10e4fc): sound index s16@0, FX channel s8@2, media loop u16@4
 *   (0 -> 1), volume s16@6; the UI play stops ch [2] first and sets the
 *   volume through `ChSetVol` immediately (@0x10f771-@0x10f7a1). The
 *   ENTRY VALUES are runtime data (not shipped statically) — the reducer
 *   still refuses a uiSound without explicit ch/vol/loop, but converts a
 *   supplied entry through `rop5UiSoundFromEntry`.
 * - `PlayUISoundFxForOption` @0x10f7ad always plays on FX ch 2 (@0x10f7c7
 *   `movs r1,#2` -> ChStopFx/ChSetVolFx), sound index =
 *   u16[table + line*8], volume = table+6 MIXED with the FX option
 *   through `ChCalcOptVolAndRealVol` (@0x10f7cd).
 *
 * MOVE-BACK NOTE: none — this module owns the audio reducer; P5-H owns the
 * Web Audio shell that executes the actions.
 */

import { applyRoP5Patch } from './patches/policy.js';

const fail = (msg) => {
  throw new Error(`rop5 audio: ${msg}`);
};

/** Bus ids, proven at `EvtPlaySound` @0x10f66e/@0x10f67e/@0x10f690. */
export const ROP5_BUS_BGM = 0;
export const ROP5_BUS_FX = 1;
export const ROP5_BUS_VOICE = 2;

/** Bus metadata: id, name, channel count (proofs in the header comment). */
export const ROP5_AUDIO_BUSES = Object.freeze([
  Object.freeze({ id: 0, name: 'bgm', channels: 1 }),
  Object.freeze({ id: 1, name: 'fx', channels: 3 }),
  Object.freeze({ id: 2, name: 'voice', channels: 2 }),
]);

/** Volume clamp bounds (`CorrectVolValue` @0x10ed78: [0,100]). */
export const ROP5_VOL_MIN = 0;
export const ROP5_VOL_MAX = 100;

/** Option-volume fresh defaults (`InitOptionData` @0x11b299). */
export const ROP5_OPT_VOL_DEFAULTS = Object.freeze({
  bg: 40,
  eff: 60,
  voice: 100,
  vib: 1,
});

/** Observed ChPlay loop values (semantics: see header comment). */
export const ROP5_LOOP_INFINITE = -1; // title/main BGM @0x15e418/@0x178d48
export const ROP5_LOOP_SINGLE = 1; // op65 voice @0x110d44, op99/101, FX default

/** Option mix: real = trunc(eventVol * optVol / 100) @0x10ea3b-@0x10ea47. */
export const ROP5_MIX_BASE = 100; // `movs r1,#0x64` @0x10ea3d

/** Voice duck scale: SetBgmVolDown @0x10f585 `movs r0,#0x46` (70%). */
export const ROP5_DUCK_NUMERATOR = 70;

/** Signed-byte / signed-halfword truncations (`sxtb`/`sxth` stores+loads). */
const s8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
const u16 = (v) => v & 0xffff;

/** Integer mix of an event volume with an option volume (proven formula). */
export function rop5MixVol(vol, optVol) {
  if (!Number.isInteger(vol) || !Number.isInteger(optVol)) {
    fail(`rop5MixVol(${String(vol)}, ${String(optVol)}) needs integers`);
  }
  // __aeabi_idiv @0x10ea40, then uxth+sxth @0x10ea44/0x10ea46: the
  // quotient wraps to signed 16-bit (38100 -> -27436).
  return s16(Math.trunc((vol * optVol) / ROP5_MIX_BASE));
}

/** Duck scale of a reference volume (`smulbb r0=ref*70; idiv 100` @0x10f58d). */
export function rop5DuckVol(refVol) {
  if (!Number.isInteger(refVol)) fail(`rop5DuckVol(${String(refVol)}) needs an integer`);
  return Math.trunc((refVol * ROP5_DUCK_NUMERATOR) / ROP5_MIX_BASE);
}

/** Title AND main-menu BGM: sound id 1 (`hc04d16.mp3` via the SOUND sheet). */
export const ROP5_TITLE_BGM_ID = 1;

/**
 * Script-opcode -> sound-role map. `bus` is the audio bus the opcode drives
 * (null = vibrate-only, no bus); `via` is the native call; `cs` the game
 * case that wires it (all in `cGameScript::SetThreadFunc`).
 */
export const ROP5_OPCODE_SOUND = Object.freeze({
  37: Object.freeze({ bus: null, via: 'PlayVib', cs: '0x10c423' }),
  38: Object.freeze({ bus: null, via: 'PlayVib', cs: '0x10c431' }),
  65: Object.freeze({ bus: 2, ch: 0, via: 'ChPlayVoice', cs: '0x110cd7' }),
  93: Object.freeze({ bus: null, via: 'PlayVib', cs: '0x11137d' }),
  95: Object.freeze({ bus: 0, via: 'EvtPlaySound', cs: '0x111433' }),
  96: Object.freeze({ bus: 0, via: 'EvtChangeVol', cs: '0x11148d' }),
  97: Object.freeze({ bus: 1, via: 'EvtPlaySound', cs: '0x1114c7' }),
  98: Object.freeze({ bus: 1, via: 'EvtChangeVol', cs: '0x111541' }),
  99: Object.freeze({ bus: 2, ch: 0, via: 'EvtPlaySound', cs: '0x111583' }),
  100: Object.freeze({ bus: 2, ch: 0, via: 'EvtChangeVol', cs: '0x1115c5' }),
  101: Object.freeze({ bus: 2, ch: 1, via: 'EvtPlaySound', cs: '0x1115ff' }),
});

const busOf = (bus) => {
  const b = ROP5_AUDIO_BUSES[bus];
  if (!b) fail(`unknown bus ${String(bus)} (want 0=bgm, 1=fx, 2=voice)`);
  return b;
};

const checkChannel = (bus, ch) => {
  const b = busOf(bus);
  if (!Number.isInteger(ch) || ch < 0 || ch >= b.channels) {
    fail(`unknown channel ${String(ch)} on bus ${b.name} (0..${b.channels - 1})`);
  }
  return b;
};

const clampVol = (v, what) => {
  if (!Number.isInteger(v)) fail(`${what} volume ${String(v)} is not an integer`);
  return Math.min(ROP5_VOL_MAX, Math.max(ROP5_VOL_MIN, v));
};

/** Flat channel slot: bgm0=0, fx0..2=1..3, voice0..1=4..5. */
const slotOf = (bus, ch) => (bus === 0 ? 0 : bus === 1 ? 1 + ch : 4 + ch);

/**
 * Current volume `EvtChangeVol`/`ProcSound` read for a fade: `ChGetVol*`
 * is called with ch for BGM/FX but ALWAYS ch 0 for voice (@0x10f04c
 * `mov r1,r6` r6=0; @0x10f17a `ChGetVolVoice(0)`), sxth'd on return.
 */
function currentVolOf(state, bus, ch) {
  return s16(state.ch[slotOf(bus, bus === 2 ? 0 : ch)].vol);
}

/**
 * `EvtChangeVol` @0x10effd against `state`: stores the RAW target s16
 * (strh @0x10f06a) and left = frames>1 ? s16(frames) : 0 (strh @0x10f066);
 * left==0 applies through `ChSetVol` (clamps [0,100]; voice writes ch0
 * @0x10eff0), else step/interval derive from s8(target-cur) @0x10f076.
 * No-op when sxth(cur) == the vol register (@0x10f056). Returns true when
 * the change was applied (the caller emits the vol action).
 */
function evtChangeVol(state, bus, ch, vol, frames) {
  if (!Number.isInteger(vol)) fail(`${audioBusName(bus)}${ch} volume ${String(vol)} is not an integer`);
  const slot = state.ch[slotOf(bus, ch)];
  const cur = currentVolOf(state, bus, ch);
  if (cur === vol) return false;
  const framesS16 = s16(frames | 0);
  const left = framesS16 > 1 ? framesS16 : 0;
  slot.fade.target = s16(vol);
  slot.fade.left = left;
  if (left === 0) {
    const write = bus === 2 ? state.ch[slotOf(2, 0)] : slot;
    write.vol = clampVol(vol, `${audioBusName(bus)}${ch}`);
    return true;
  }
  const delta = s8(vol - cur);
  const absByte = s8(Math.abs(delta) & 0xff);
  if (absByte < left) {
    slot.fade.interval = s16(absByte === 0 ? 0 : Math.trunc(left / absByte));
    slot.fade.step = delta >= 0 ? 1 : -1;
  } else {
    slot.fade.interval = 0;
    slot.fade.step = s8(Math.trunc(delta / left));
  }
  return true;
}

/**
 * `SetBgmOriginVol` @0x10f3df: release the duck only when the lock byte
 * this+0xae is clear, the voice-playing flag this+0xbe is clear, and the
 * latch this+0x7c is set; restores the latch through `ChSetVolBgm`
 * (clamped) and clears it to -1.
 */
function releaseBgmDuck(state, actions) {
  if (state.duckLock || state.voicePlaying) return;
  if (state.duckRef === -1 || state.duckRef === undefined) return;
  state.ducked = false;
  const bgm = state.ch[0];
  bgm.vol = clampVol(state.duckRef, 'bgm0 unduck');
  state.duckRef = -1;
  actions.push({ t: 'duck', on: false, vol: bgm.vol });
}

function deferBgmPlay(state, slot, event, what) {
  const loop = event.loop ?? ROP5_LOOP_SINGLE;
  const hasVol = event.vol !== undefined;
  const vol = hasVol ? clampVol(event.vol, what) : undefined;
  state.deferredBgm = hasVol ? { id: event.id, loop, vol } : { id: event.id, loop };
  slot.index = event.id;
  slot.loop = loop;
  if (hasVol) slot.vol = vol;
}

function applyFirstPlay(state, actions) {
  state.firstPlayDone = true;
  if (!state.deferredBgm) return;
  const { id, loop, vol } = state.deferredBgm;
  state.deferredBgm = null;
  const slot = state.ch[0];
  slot.index = id;
  slot.loop = loop;
  if (vol !== undefined) slot.vol = vol;
  slot.playing = true;
  actions.push({ t: 'play', bus: 0, ch: 0, id, vol: slot.vol, loop });
}

function handleOptionsOpen(state, event, actions) {
  // In-game options StartUp @0x14d841: gate [form+0x2d9] (in-game);
  // saves GetValueSoundIndex(0,0) at [form+0x2e6] (@0x14d859) and
  // tails ChStopBgm(0) (@0x14d863).
  if (event.inGame === false) return;
  if (state.heldBgm !== null && state.heldBgm >= 0) return;
  const bgm = state.ch[0];
  if (!state.firstPlayDone && state.deferredBgm) {
    state.heldBgm = state.deferredBgm.id;
    state.deferredBgm = null;
    bgm.playing = false;
    bgm.index = -1;
    return;
  }
  state.heldBgm = bgm.index;
  if (bgm.playing) {
    bgm.playing = false;
    actions.push({ t: 'stop', bus: 0, ch: 0 });
  }
  bgm.index = -1; // ChFreeBgm @0x10eab5
}

function handleOptionsClose(state, checkIdFn, actions) {
  // OnSpriteEnd @0x14dc87: saved id >= 0 -> ChPlayBgm(id, 0, -1)
  // (@0x14dc97 `movs r3,#-1` loop) — the overlay resumes BGM looping.
  if (state.heldBgm === null || state.heldBgm < 0) {
    state.heldBgm = null;
    return;
  }
  const id = state.heldBgm;
  checkIdFn(state, id);
  state.heldBgm = null;
  const bgm = state.ch[0];
  if (bgm.playing) {
    bgm.playing = false;
    actions.push({ t: 'stop', bus: 0, ch: 0 });
  }
  if (!state.firstPlayDone) {
    deferBgmPlay(state, bgm, { id, loop: ROP5_LOOP_INFINITE, vol: bgm.vol }, 'bgm0');
    return;
  }
  bgm.index = id;
  bgm.loop = ROP5_LOOP_INFINITE;
  bgm.playing = true;
  actions.push({ t: 'play', bus: 0, ch: 0, id, vol: bgm.vol, loop: bgm.loop });
}

const freshChannel = (vol = 0) => ({
  index: -1, // sound id, -1 = empty (ChPlay guards `adds rX,r1,#1; beq`)
  vol, // current event vol (`InitOptionData @0x11b298` sets voice channels to 100)
  loop: ROP5_LOOP_SINGLE,
  playing: false,
  fade: { target: 0, left: 0, interval: 0, step: 0 },
  repeat: { frames: 0, counter: 0, isLoop: 0, guard: 0 },
});

/**
 * Fresh audio state. `soundCount` (SOUND sheet rows, 4177 in round 1) is
 * REQUIRED: id bounds are data, and this module invents none. `voiceOwned`
 * defaults true per the offline-owned net policy (IsPlayableVoice @0x10e9b9
 * stubbed owned); pass false to model a locked voice track.
 */
export function createRoP5Audio({ soundCount, voiceOwned = true } = {}) {
  if (!Number.isInteger(soundCount) || soundCount <= 0) {
    fail(`soundCount ${String(soundCount)} is not a positive integer`);
  }
  return {
    soundCount,
    opt: { ...ROP5_OPT_VOL_DEFAULTS },
    voiceOwned: voiceOwned !== false,
    ch: [freshChannel(0), freshChannel(0), freshChannel(0),
      freshChannel(0), freshChannel(100), freshChannel(100)],
    ducked: false,
    duckRef: -1, // saved BGM event vol while ducked (native latch this+0x7c)
    duckLock: false, // native lock byte this+0xae (defers SetBgmOriginVol)
    voicePlaying: false, // native this+0xbe (ch0 line-voice; op99 wait gate)
    voiceLine: false, // native [ev+0x24] != -1 (a dialogue voice is armed)
    heldBgm: null, // options overlay hold ([form+0x2e6] @0x14d859)
    firstPlayDone: false,
    deferredBgm: null,
  };
}

const checkId = (state, id) => {
  if (!Number.isInteger(id) || id < -1 || id >= state.soundCount) {
    fail(`unknown sound id ${String(id)} (want -1 or 0..${state.soundCount - 1})`);
  }
};

const clone = (state) => ({
  ...state,
  opt: { ...state.opt },
  ch: state.ch.map((c) => ({
    ...c,
    fade: { ...c.fade },
    repeat: { ...c.repeat },
  })),
  deferredBgm: state.deferredBgm ? { ...state.deferredBgm } : null,
});

/**
 * Build the audio event a script opcode wants. `argv` are the DECODED arg
 * values (round-1 `script.js`); `opts.voiceSuppressed` is the live
 * `[r5,#8]` flag op65 tests (@0x110d32). Returns null when the opcode
 * natively skips (op65 voice -1 or suppressed). Throws on opcodes with no
 * sound role. Wiring (all read at the case, not assumed):
 * - 95: EvtPlaySound(bus 0, ch 0, id=sxth@8, vol=sxtb@14, loop=sxtb@10,
 *   frames=sxth@12, p8=0) (@0x111468-@0x111484; slot order proven at
 *   EvtPlaySound @0x10f645-@0x10f6cd: loop feeds ChPlayBgm r3,
 *   frames feed the pre-play EvtChangeVol @0x10f6cd).
 * - 96: EvtChangeVol(bus 0, ch 0, vol=sxtb@10, frames=sxth@8) (@0x1114aa+).
 * - 97: EvtPlaySound(bus 1, ch=sxtb@10, id=sxth@8, vol=sxtb@16,
 *   loop-derivation @0x10f6e9-@0x10f72b on the @11 byte: media loop -1 +
 *   isLoop 1 + repeatFrames FORCED 0 iff @11==0 (odd |@11+1| with p7<=0);
 *   else media loop 1, isLoop = |@11+1| (0 for -1, 2 for +1),
 *   repeatFrames = sxth@12), frames = sxth@14 (@0x111514-@0x111538).
 * - 98: EvtChangeVol(bus 1, ch=sxtb@8, vol=sxtb@12, frames=sxth@10).
 * - 99/101: voice ch0/ch1 EvtPlaySound(id=sxth@8, vol=sxtb@10, loop 1, 0, 0)
 *   (@0x1115a0/@0x11161c; ch: r2=0 @0x1115b2 / r2=1 @0x111632).
 * - 100: EvtChangeVol(bus 2, ch 0, vol=sxtb@10, frames=sxth@8).
 * - 65: ChPlayVoice(id=arg1, ch 0, loop 1) unless id -1/suppressed; the
 *   event carries `line: true` (the native [ev+0x24] arm that makes the
 *   NEXT advance tap stop this voice — ProcPrint @0x13e9c5).
 * - 37: vib(1, arg0, arg1); 38: vib(0, 0, 0); 93: the PlayVib(1, 500, 0)
 *   tail of the shake case @0x11137c — fires ONLY when s16(u16@8)==1
 *   (@0x1113c0-c4), null otherwise; the camera-shake leg is the VM's
 *   `field-shake` event, not audio.
 */
export function rop5SoundEventFromOpcode(op, argv, opts = {}) {
  const role = ROP5_OPCODE_SOUND[op];
  if (!role) fail(`opcode ${String(op)} has no sound role`);
  const s8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
  const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
  switch (op) {
    case 37: return { k: 'vib', mode: 1, p0: argv[0], p1: argv[1] };
    case 38: return { k: 'vib', mode: 0, p0: 0, p1: 0 };
    case 93:
      // op93's AUDIO leg only: the case @0x1113c0-c4 tail-calls
      // PlayVib(1, 0x1f4, 0) @0x10e79c EXACTLY when s16(u16@8) == 1 (a
      // 500 ms vibrate; the vib-option gate [GS+0x2c1c0] @0x10e7aa is the
      // 'vib' lane below). Every other arg0 value skips PlayVib entirely
      // (@0x1113c4 bne -> case end). The companion camera shake
      // (SetShake @0x10cf10 with (u16@8==1) @0x1113ae-b8 and
      // s16(u16@10) amplitude) is not audio — the VM publishes it as a
      // `field-shake` event from the op93 case (vm.js).
      return s16(argv[0]) === 1 ? { k: 'vib', mode: 1, p0: 500, p1: 0 } : null;
    case 65: {
      if (s16(argv[1]) === -1 || opts.voiceSuppressed) return null;
      return {
        k: 'play', bus: 2, ch: 0, id: s16(argv[1]), loop: ROP5_LOOP_SINGLE, line: true,
      };
    }
    case 95:
      return {
        k: 'play', bus: 0, ch: 0, id: s16(argv[0]), vol: s8(argv[3]),
        loop: s8(argv[1]), frames: s16(argv[2]),
      };
    case 96: return { k: 'vol', bus: 0, ch: 0, vol: s8(argv[1]), frames: s16(argv[0]) };
    case 97: {
      const lp = s8(argv[2]);
      const rep = s16(argv[3]);
      // EvtPlaySound @0x10f6e8-@0x10f6ee: isLoop = (loopArg == -1) ? 1 : 0; continuous iff isLoop==1 && rep<=0.
      const isLoop = lp === -1 ? 1 : 0;
      const continuous = isLoop === 1 && rep <= 0;
      return {
        k: 'play', bus: 1, ch: s8(argv[1]), id: s16(argv[0]), vol: s8(argv[5]),
        loop: continuous ? ROP5_LOOP_INFINITE : ROP5_LOOP_SINGLE,
        frames: s16(argv[4]),
        isLoop,
        repeatFrames: continuous ? 0 : rep,
      };
    }
    case 98:
      return {
        k: 'vol', bus: 1, ch: s8(argv[0]), vol: s8(argv[2]), frames: s16(argv[1]),
      };
    case 99:
      return {
        k: 'play', bus: 2, ch: 0, id: s16(argv[0]), vol: s8(argv[1]),
        loop: ROP5_LOOP_SINGLE, frames: 0,
      };
    case 100:
      return { k: 'vol', bus: 2, ch: 0, vol: s8(argv[1]), frames: s16(argv[0]) };
    case 101:
      return {
        k: 'play', bus: 2, ch: 1, id: s16(argv[0]), vol: s8(argv[1]),
        loop: ROP5_LOOP_SINGLE, frames: 0,
      };
    default: fail(`opcode ${String(op)} has no sound role`);
  }
}

function clearBgmDuckOnOverride(state, event, site, detail) {
  if (state.ducked && applyRoP5Patch(event?.patchPolicy ?? null, 'ROP5-B21', site, detail)) {
    state.ducked = false;
    state.duckRef = -1;
  }
}

function duckBgmForVoice(state, actions) {
  // SetBgmVolDown @0x10f543: latch already set -> exit (@0x10f57c); the
  // BGM slot word <= 0 -> exit (@0x10f580). The reference is the fade
  // target (ldrh, uxth) while a fade is active, else the BGM vol (uxth
  // @0x10f572); the latch stores sxth(ref) and the ducked vol is
  // clamp(trunc(ref*70/100)) through ChSetVolBgm (@0x10f58a-0x10f59a).
  const bgm = state.ch[0];
  if (state.duckRef !== -1) return;
  if (!(bgm.vol > 0)) return;
  const ref = s16(s16(bgm.fade.left) > 0 ? u16(bgm.fade.target) : u16(bgm.vol));
  state.ducked = true;
  state.duckRef = ref;
  bgm.vol = clampVol(rop5DuckVol(ref), 'bgm0 duck');
  actions.push({ t: 'duck', on: true, vol: bgm.vol });
}

/**
 * Pure transition. Returns `{ state, actions }`; actions are plain data the
 * shell executes (play/stop/vol/vib/duck/optVol/denied — see "Seams for
 * P5-H" in the audit record; `optVib` is state-only). The input state is never mutated.
 */
/** Bus display name for clamp diagnostics (`audioHandle` local, lifted for the case handlers). */
function audioBusName(b) {
  return ROP5_AUDIO_BUSES[b].name;
}

function handleAudioPlay(state, event, actions) {
  const { bus, ch } = event;
  checkChannel(bus, ch);
  checkId(state, event.id);
  if (bus === 0) clearBgmDuckOnOverride(state, event, 'audio.playBgmClearsDuck', { id: event.id });
  const slot = state.ch[slotOf(bus, ch)];
  // SetBgmOriginVol via the stop/free tails (@0x10f4f1/@0x10f473): the
  // voice stop clears voicePlaying first, then the gated release runs.
  const unduck = () => releaseBgmDuck(state, actions);
  // EvtPlaySound stop-first (@0x10f6a2): the voice bus stops CH 0
  // regardless (@0x10f6bb `movs r1,#0`), and ChPlayVoice additionally
  // stops its own target channel when it is playing (@0x10f5eb).
  // Every stop tail frees: index -> -1, FX isLoop/guard -> 0, voice
  // +0xbe -> 0 + duck release.
  const stopFirst = (b, c) => {
    const s = state.ch[slotOf(b, c)];
    if (!s.playing) return;
    s.playing = false;
    s.index = -1; // ChFree* @0x10eab5/@0x10eb11/@0x10eb97
    if (b === 1) s.repeat = { ...s.repeat, isLoop: 0, guard: 0, counter: 0 };
    actions.push({ t: 'stop', bus: b, ch: c });
    if (b === 2) {
      state.voicePlaying = false;
      unduck();
    }
  };
  if (event.id === -1) {
    // EvtPlaySound stop path (@0x10f668): InitEvtValue clears fade +
    // repeat for the bus/ch, then the channel stops AND FREES (index
    // -> -1, FX isLoop/guard -> 0; voice: ALWAYS ch0 @0x10f697, +0xbe
    // -> 0 + duck release via the ChStopVoice tail @0x10f4f1).
    slot.fade = { target: 0, left: 0, interval: 0, step: 0 };
    slot.repeat = { ...slot.repeat, frames: 0, counter: 0 };
    if (bus === 1) slot.repeat = { ...slot.repeat, isLoop: 0, guard: 0 };
    if (bus === 2) {
      const v0 = state.ch[slotOf(2, 0)];
      v0.fade = { target: 0, left: 0, interval: 0, step: 0 };
      if (v0.playing) {
        v0.playing = false;
        actions.push({ t: 'stop', bus: 2, ch: 0 });
      }
      v0.index = -1;
      state.voicePlaying = false;
      unduck();
      return;
    }
    if (slot.playing) {
      slot.playing = false;
      actions.push({ t: 'stop', bus, ch });
    }
    slot.index = -1; // ChFree* @0x10eab5/@0x10eb11
    return;
  }
  if (bus === 2 && !state.voiceOwned) {
    actions.push({ t: 'denied', reason: 'voice-not-owned', id: event.id });
    return;
  }
  if (bus === 0 && !state.firstPlayDone) {
    // Autoplay lock: hold the BGM for the first gesture
    // (`CheckAndPlayForFirstPlay` @0x10f363 resumes index+loop).
    deferBgmPlay(state, slot, event, `${audioBusName(bus)}${ch}`);
    return;
  }
  if (bus === 2) {
    stopFirst(2, 0);
    if (ch !== 0) stopFirst(2, ch); // ChPlayVoice internal stop @0x10f5eb
  } else {
    stopFirst(bus, ch);
  }
  slot.index = event.id;
  slot.loop = event.loop ?? ROP5_LOOP_SINGLE;
  slot.playing = true;
  handleAudioPlayVolume(state, slot, event, bus, ch);
  actions.push({
    t: 'play', bus, ch, id: slot.index, vol: slot.vol, loop: slot.loop,
  });
  if (bus === 2) {
    if (event.line) state.voiceLine = true; // [ev+0x24] arm @0x1475xx
    if (ch === 0) state.voicePlaying = true; // SetIsPlayingVoice @0x10f637
    duckBgmForVoice(state, actions);
  }
  return;
}

function handleAudioPlayVolume(state, slot, event, bus, ch) {
  if (event.vol !== undefined) {
    // EvtPlaySound @0x10f6cd: the play volume always runs through
    // EvtChangeVol(bus, ch, vol, max(frames,1)) BEFORE the play — a
    // fresh track STARTS at the current volume and the fade walks it
    // to the raw target (scene-to-scene crossfade). The vol operand is
    // the s8 byte (@0x10f65c ldrsb: 150 -> -106); opcode events already
    // carry s8 vols, and EvtChangeVol stores them s16/target-raw.
    const frames = Math.max(event.frames | 0, 1);
    evtChangeVol(state, bus, ch, event.vol, frames);
  }
  if (bus === 1) {
    // ChPlayFx @0x10eef7/@0x10eefd: every play guards the repeat
    // machine off and zeroes the counter; isLoop/repeat come from the
    // EvtPlaySound derivation (@0x10f701/@0x10f71d-@0x10f727).
    slot.repeat.guard = 1;
    slot.repeat.counter = 0;
    if (event.isLoop !== undefined) slot.repeat.isLoop = event.isLoop ? 1 : 0;
    if (event.repeatFrames !== undefined) slot.repeat.frames = event.repeatFrames;
  }
}

function handleAudioVol(state, event, actions) {
  const { bus, ch } = event;
  checkChannel(bus, ch);
  if (bus === 0) clearBgmDuckOnOverride(state, event, 'audio.volBgmClearsDuck', { vol: event.vol });
  const applied = evtChangeVol(state, bus, ch, event.vol, event.frames | 0);
  if (!applied) return; // no-op @0x10f056 (cur == vol register)
  const writeCh = bus === 2 ? 0 : ch; // ChSetVol voice writes ch0 @0x10eff0
  const writeSlot = state.ch[slotOf(bus, writeCh)];
  if (state.ch[slotOf(bus, ch)].fade.left === 0) {
    actions.push({ t: 'vol', bus, ch: writeCh, vol: writeSlot.vol });
  }
  return;
}

/**
 * `ProcSound(bus,ch)` @0x10f0d5 for ONE channel: the FX repeat machine
 * (bus 1 only), then the fade advance. The step base is the `ChGetVol*`
 * current (voice: ALWAYS ch0's vol, @0x10f17a), while the fade pointers
 * belong to the requested channel; the step write goes to the requested
 * channel (@0x10f1ea per-bus setters), the last-frame snap goes through
 * the `ChSetVol` dispatch (@0x10f220 — voice therefore writes ch0).
 */
function procSoundOne(state, actions, bus, ch) {
  const slot = state.ch[slotOf(bus, ch)];
  const name = audioBusName(bus);
  if (bus === 1 && slot.repeat.isLoop !== 0 && slot.repeat.guard === 0) {
    // @0x10f13a-0x10f142: counter++ is stored, but the replay fires when
    // the OLD counter (ldrh) equals repeat frames — frames 3 / counter 2
    // ticks to 3 with no play; frames 0 / counter 0 replays at once.
    const oldCounter = u16(slot.repeat.counter);
    slot.repeat.counter = s16(oldCounter + 1);
    if (u16(slot.repeat.frames) === oldCounter) {
      if (slot.index >= 0) {
        // Replay through ChPlayFx with loop 1 (@0x10f14d-@0x10f151,
        // `mov r3,r6` — r6=bus=1); the real ChPlayFx re-arms
        // guard=1 (@0x10eef7). A freed index (== -1) no-ops the
        // media play (@0x10eecb playSoundImpl fails) but the
        // machine keeps cycling.
        slot.playing = true;
        slot.loop = ROP5_LOOP_SINGLE;
        slot.repeat.guard = 1;
        actions.push({
          t: 'play', bus: 1, ch, id: slot.index, vol: slot.vol,
          loop: ROP5_LOOP_SINGLE,
        });
      }
      slot.repeat.counter = 0; // := guard (was 0) @0x10f156
    }
    if (s16(slot.repeat.counter) > 10000) {
      slot.repeat.counter = 0; // overflow guard @0x10f16a
    }
  }
  const f = slot.fade;
  const left = s16(f.left);
  if (left <= 0) return;
  const cur = currentVolOf(state, bus, ch);
  const intervalU = u16(f.interval);
  let fire = false;
  if (intervalU === 0) {
    fire = left !== 1; // @0x10f1a0: last frame snaps instead of stepping
  } else if (s16(f.interval) > 0) {
    fire = left % s16(f.interval) === 0; // idivmod remainder @0x10f198
  }
  const target = s16(f.target);
  if (fire) {
    const step = s8(f.step);
    let v = cur + step;
    v = step >= 0 ? Math.min(v, target) : Math.max(v, target);
    slot.vol = clampVol(s8(v & 0xff), `${name}${ch}`);
    actions.push({ t: 'vol', bus, ch, vol: slot.vol });
  }
  if (left === 1) {
    // Exact snap through ChSetVol dispatch @0x10f20a-0x10f220.
    const writeCh = bus === 2 ? 0 : ch;
    const writeSlot = state.ch[slotOf(bus, writeCh)];
    const snapped = clampVol(target, `${name}${ch}`);
    if (writeSlot.vol !== snapped) {
      writeSlot.vol = snapped;
      actions.push({ t: 'vol', bus, ch: writeCh, vol: snapped });
    }
  }
  f.left = s16(left - 1); // @0x10f224
}

function handleAudioTick(state, event, actions) {
  // Targeted: ProcSound(bus,ch) @0x10f0d5 for one channel (voice ch1
  // DOES advance here, from the voice-ch0 current). Bare: ProcSoundEv
  // @0x10f233 per frame — BGM only while fading, FX while fading or
  // looping, voice CH 0 ONLY (@0x10f272 `movs r2,#0`).
  if (event.bus !== undefined || event.ch !== undefined) {
    checkChannel(event.bus, event.ch);
    procSoundOne(state, actions, event.bus, event.ch);
    return;
  }
  if (s16(state.ch[0].fade.left) > 0) procSoundOne(state, actions, 0, 0);
  for (let ch = 0; ch < 3; ch += 1) {
    const slot = state.ch[slotOf(1, ch)];
    if (s16(slot.fade.left) > 0 || slot.repeat.isLoop !== 0) {
      procSoundOne(state, actions, 1, ch);
    }
  }
  procSoundOne(state, actions, 2, 0);
  return;
}

function handleAudioStop(state, event, actions) {
  // Direct ChStop*(bus, ch) (BackLogMenu voice cuts @0x13d1ff etc.).
  const { bus, ch } = event;
  checkChannel(bus, ch);
  const slot = state.ch[slotOf(bus, ch)];
  if (slot.playing) {
    slot.playing = false;
    actions.push({ t: 'stop', bus, ch });
  }
  slot.index = -1; // stop tails free (@0x10eab5/@0x10eb11/@0x10eb97)
  if (bus === 0) {
    state.deferredBgm = null;
    clearBgmDuckOnOverride(state, event, 'audio.stopBgmClearsDuck', { ch });
  }
  if (bus === 1) slot.repeat = { ...slot.repeat, isLoop: 0, guard: 0, counter: 0 };
  if (bus === 2) {
    state.voicePlaying = false; // ChFreeVoice @0x10eb9f
    releaseBgmDuck(state, actions);
  }
  return;
}

function handleAudioStopAll(state, event, actions) {
  // ChStopAll @0x10f50d: stops/frees all six; voice stops release the
  // duck (ChStopVoice tails), FX stops clear isLoop+guard.
  for (const b of ROP5_AUDIO_BUSES) {
    for (let ch = 0; ch < b.channels; ch += 1) {
      const slot = state.ch[slotOf(b.id, ch)];
      if (slot.playing) {
        slot.playing = false;
        actions.push({ t: 'stop', bus: b.id, ch });
      }
      slot.index = -1;
      if (b.id === 1) slot.repeat = { ...slot.repeat, isLoop: 0, guard: 0, counter: 0 };
    }
  }
  state.voicePlaying = false;
  state.heldBgm = null;
  state.deferredBgm = null;
  releaseBgmDuck(state, actions);
  return;
}

function handleAudioEnded(state, event, actions) {
  // Natural stream end (SoundCB @0x10f4a1 -> ChFreeWithObject @0x10f401):
  // infinite BGM/voice loops stay armed, FX frees -> guard drops to 0
  // (auto-repeat machine resumes @0x10f129), voice frees -> +0xbe=0
  // and the duck releases through the free tail (@0x10f473).
  const { bus, ch } = event;
  checkChannel(bus, ch);
  const slot = state.ch[slotOf(bus, ch)];
  if (!slot.playing) return;
  if (bus === 2) {
    slot.playing = false;
    slot.index = -1;
    state.voicePlaying = false;
    releaseBgmDuck(state, actions);
    return;
  }
  if ((bus === 0 || bus === 1) && slot.loop > 1) {
    slot.loop -= 1;
    slot.playing = true;
    actions.push({
      t: 'play', bus, ch, id: slot.index, vol: slot.vol, loop: slot.loop,
    });
    return;
  }
  if (bus === 0 && slot.loop === ROP5_LOOP_INFINITE) {
    actions.push({
      t: 'play', bus, ch, id: slot.index, vol: slot.vol, loop: slot.loop,
    });
    return;
  }
  slot.playing = false; // media stopped; index stays for FX re-arm
  if (bus === 1) slot.repeat.guard = 0; // @0x10f451
  return;
}

function handleAudioUnduck(state, event, actions) {
  // SetBgmOriginVol @0x10f3df directly: gated on the lock byte, the
  // voice-playing flag, and the latch (releaseBgmDuck).
  releaseBgmDuck(state, actions);
  return;
}

function handleAudioAdvance(state, event, actions) {
  // Dialogue-ack tap: ProcPrint @0x13e9b5 calls StopVoice (@0x13e98d)
  // when the line-voice arm [ev+0x24] is set: ChStopVoice(0) + clear.
  if (!state.voiceLine) return;
  state.voiceLine = false;
  const v0 = state.ch[slotOf(2, 0)];
  if (v0.playing) {
    v0.playing = false;
    actions.push({ t: 'stop', bus: 2, ch: 0 });
  }
  v0.index = -1;
  state.voicePlaying = false;
  releaseBgmDuck(state, actions);
  return;
}

function handleAudioSkipStart(state, event, actions) {
  // cGameInGameEvent::SetSkip(1) @0x13ea01 (HUD skip buttons, e.g.
  // cEventCommon::_pnlTouchSkip__OnKeypress @0x13f039): ChStopVoice(0).
  // Skip also suppresses op65 voice entry (@0x110d33) — vm side.
  const v0 = state.ch[slotOf(2, 0)];
  state.voiceLine = false;
  if (v0.playing) {
    v0.playing = false;
    actions.push({ t: 'stop', bus: 2, ch: 0 });
  }
  v0.index = -1;
  state.voicePlaying = false;
  releaseBgmDuck(state, actions);
  return;
}

function handleAudioOptionsOpen(state, event, actions) {
  handleOptionsOpen(state, event, actions);
  return;
}

function handleAudioOptionsClose(state, event, actions) {
  handleOptionsClose(state, checkId, actions);
  return;
}

function handleAudioWorldMapExit(state, event, actions) {
  // GameWorldMapForm::__ProcState_BGMFadeOut @0x17a79d: after 6 ticks
  // ChStopBgm(0) (@0x17a7b3) — a hard stop, no fade.
  state.deferredBgm = null;
  const bgm = state.ch[0];
  if (bgm.playing) {
    bgm.playing = false;
    actions.push({ t: 'stop', bus: 0, ch: 0 });
  }
  bgm.index = -1;
  return;
}

function handleAudioChapterStart(state, _event, _actions) {
  // cGameInGameState::RealRunNewGame @0x151829: ChStopAll on entry
  // (new game AND continue), then the fresh chapter scripts re-issue
  // their own op95 BGM. Held overlay state dies with the chapter.
  const all = audioHandle(state, { k: 'stopAll' });
  return { state: all.state, actions: all.actions };
}

function handleAudioFirstPlay(state, event, actions) {
  applyFirstPlay(state, actions);
  return;
}

function handleAudioOptVol(state, event, actions) {
  // SetBGSndVol/Eff/Voice (@0x11b1e9/@0x11b215/@0x11b259). Live-channel
  // application is shell-side (mix formula unproven — see header).
  const { which, value } = event;
  if (which !== 'bg' && which !== 'eff' && which !== 'voice') {
    fail(`unknown option volume ${String(which)} (want bg/eff/voice)`);
  }
  state.opt[which] = clampVol(value, `opt ${which}`);
  actions.push({ t: 'optVol', which, value: state.opt[which] });
  return;
}

function handleAudioOptVib(state, event, _actions) {
  // GameSwitch+0x2c1c0: written @0x14d5f8 (option toggle) and @0x11b2a4
  // (InitOptionData), read by PlayVib @0x10e7aa. State-only.
  const v = event.value;
  if (v !== 0 && v !== 1) {
    fail(`optVib must be 0 or 1, got ${String(v)}`);
  }
  state.opt.vib = v;
  return;
}

function handleAudioVib(state, event, actions) {
  // PlayVib @0x10e79d: flag 0 honors mode 0 only; nonzero honors 0+1.
  const { mode, p0 = 0, p1 = 0 } = event;
  if (mode === 0) actions.push({ t: 'vibStop' });
  else if (mode === 1 && state.opt.vib !== 0) actions.push({ t: 'vibStart', p0, p1 });
  return;
}

function handleAudioUiSound(state, event, actions) {
  // PlayUISoundFx @0x10f759 drives the FX bus from the runtime 8-byte
  // table at [[pp]+0x70] (entry layout proven: sound index s16@0,
  // FX channel s8@2, media loop u16@4 with 0 -> 1, volume s16@6).
  // The table VALUES are runtime data (SetSoundInfos @0x10e4fc), so the
  // shell supplies the entry-derived fields through `rop5UiSoundFromEntry`
  // or explicit ch/vol/loop; a bare {id} still fails closed.
  const { id, ch, vol, loop } = event;
  checkId(state, id);
  if (id === -1) fail('uiSound needs a concrete id');
  if (ch === undefined || vol === undefined || loop === undefined) {
    fail('uiSound needs explicit ch/vol/loop (table @0x10f768 is runtime data)');
  }
  checkChannel(ROP5_BUS_FX, ch);
  const slot = state.ch[slotOf(ROP5_BUS_FX, ch)];
  if (slot.playing) actions.push({ t: 'stop', bus: ROP5_BUS_FX, ch });
  slot.index = id;
  slot.vol = clampVol(vol, `fx${ch}`);
  slot.loop = loop;
  slot.playing = true;
  slot.repeat.guard = 1; // ChPlayFx @0x10eef7
  slot.repeat.counter = 0;
  actions.push({ t: 'play', bus: ROP5_BUS_FX, ch, id, vol: slot.vol, loop });
  return;
}

function handleAudioLoadValues(state, event, _actions) {
  // [p5-S09] LoadEandDGameData @0x18a54a-0x18a646: SetValueSoundIndex/Vol/Loop for bgm0 + fx0..2,
  // SetValueEffRepeatFrm and SetValueIsEffLoop(byte == 1). Value slots only: no ChPlay/ChStop, so
  // `playing`, `fade`, `guard`, `counter` and the media elements are untouched.
  const { bgm, fx, fxRepeat } = event;
  if (!Array.isArray(bgm) || bgm.length !== 1 || !Array.isArray(fx) || fx.length !== 3
    || !Array.isArray(fxRepeat) || fxRepeat.length !== 3) fail('loadValues wants bgm[1], fx[3], fxRepeat[3]');
  const put = (slot, e, what) => {
    checkId(state, e.idx);
    if (!Number.isInteger(e.loop)) fail(`${what} loop ${String(e.loop)} is not an integer`);
    slot.index = e.idx; slot.vol = clampVol(e.vol, what); slot.loop = e.loop;
  };
  put(state.ch[0], bgm[0], 'bgm0');
  fx.forEach((e, i) => put(state.ch[1 + i], e, `fx${i}`));
  fxRepeat.forEach((r, i) => {
    const s = state.ch[1 + i];
    s.repeat = { ...s.repeat, frames: r.frames | 0, isLoop: r.isLoop === 1 ? 1 : 0 };
  });
  return;
}

function handleAudioInitValues(state, _event, _actions) {
  // [p5-S09] InitEandDGameData @0x18aab6-0x18aada: index -1, vol 0, loop 0 (repeat untouched, Unicorn R3).
  for (let i = 0; i < 4; i += 1) { const s = state.ch[i]; s.index = -1; s.vol = 0; s.loop = 0; }
  return;
}

const AUDIO_CASE_HANDLERS = Object.freeze({
  play: handleAudioPlay,
  vol: handleAudioVol,
  tick: handleAudioTick,
  stop: handleAudioStop,
  stopAll: handleAudioStopAll,
  ended: handleAudioEnded,
  unduck: handleAudioUnduck,
  advance: handleAudioAdvance,
  skipStart: handleAudioSkipStart,
  optionsOpen: handleAudioOptionsOpen,
  optionsClose: handleAudioOptionsClose,
  worldMapExit: handleAudioWorldMapExit,
  chapterStart: handleAudioChapterStart,
  firstPlay: handleAudioFirstPlay,
  optVol: handleAudioOptVol,
  optVib: handleAudioOptVib,
  vib: handleAudioVib,
  uiSound: handleAudioUiSound,
  loadValues: handleAudioLoadValues,
  initValues: handleAudioInitValues,
});

export function audioHandle(prev, event) {
  if (!prev || !Array.isArray(prev.ch) || prev.ch.length !== 6) {
    fail('state is not a createRoP5Audio() state');
  }
  if (!event || typeof event.k !== 'string') fail('event needs a string k');
  const state = clone(prev);
  const actions = [];
  const handler = AUDIO_CASE_HANDLERS[event.k];
  if (!handler) fail(`unknown event ${String(event.k)}`);
  return handler(state, event, actions) ?? { state, actions };
}

/**
 * Convert one UI-sound table entry (`[[GameSwitch-style pp]+0x70] + id*8`,
 * read at `PlayUISoundFx` @0x10f76b-@0x10f7a1) into the reducer's explicit
 * uiSound event: [index s16@0, channel s8@2, media loop u16@4 (0 -> 1),
 * volume s16@6]. Loop u16 becomes s16 (0xFFFF -> -1 infinite). The entry
 * VALUES are runtime data — supplying them is the shell's job, the SHAPE
 * is proven here.
 */
export function rop5UiSoundFromEntry(entry) {
  if (!Array.isArray(entry) || entry.length !== 4) {
    fail(`uiSound entry needs [index, ch, loopU16, vol], got ${JSON.stringify(entry)}`);
  }
  const [id, ch, loopRaw, vol] = entry;
  for (const [n, v] of entry.entries()) {
    if (!Number.isInteger(v)) fail(`uiSound entry field ${n} ${String(v)} is not an integer`);
  }
  return {
    k: 'uiSound', id, ch, vol,
    loop: loopRaw === 0 ? ROP5_LOOP_SINGLE : ((loopRaw & 0xffff) ^ 0x8000) - 0x8000,
  };
}

/** PlayUISoundFx @0x10f768-0x10f79a: SET_31[id], not SOUND[id]. */
export function rop5UiSoundFromTable(tables, index) {
  const sheet = tables?.sheets?.SET_31;
  if (!sheet || sheet.stride !== 8 || !Number.isInteger(index)
      || index < 0 || index >= sheet.count) {
    fail(`UI sound id ${String(index)} outside SET_31 rows`);
  }
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const at = index * 8;
  return rop5UiSoundFromEntry([
    view.getInt16(at, true), view.getInt8(at + 2),
    view.getUint16(at + 4, true), view.getInt16(at + 6, true),
  ]);
}
