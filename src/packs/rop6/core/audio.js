// RoP6 (회색도시 2) audio model: buses, channels, volumes, the sound id→file
// lane, and the script sound opcodes. Pack 5 (src/game/rop5/audio.js) is the
// SHAPE MODEL ONLY — every address, constant and channel count below was
// re-derived from pack-6 bytes this round (.analysis/rop6/audit/L-audio.md).
//
// Guest binary: .analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32
// (THUMB, .dynsym via section headers — 14,819 names). Data:
// public/assets6/blobs/xlsx.png (sheets 1 SOUND / 2 SOUND_FILE, src/game/rop6/
// tables.js), public/assets6/audio/*.mp3 (12,982 shipped).
//
// NATIVE GROUND (vaddrs):
// - cSoundEngineController singleton: GetInstance @0x13cf25 / CreateInstance
//   @0x13d7c1; SetSoundInfos(SOUND* rows, int count, SOUND_FILE* u32 pool-off
//   array) @0x13d029 (308 B, mangled name carries both struct tags). Row
//   stride 0x18 @0x13d094; id u16@[row+0] -> record+4 @0x13ce9e; byte@2 ->
//   record+0x12 (pack-5 lineage: FX channel) @0x13ceba; byte@3 -> record+0x10
//   @0x13cea4; byte@4 -> record+0x34 @0x13ceae = a per-row loop DEFAULT (read at
//   playSoundImpl @0x13d462 — `ROP6_ROW_LOOP`: the shipped column is uniform 1
//   across all 13,454 playable rows and 0 only on the row-0 null sentinel, so it
//   is a load-time "real sound" flag, NOT the audible discriminator; the loop the
//   player hears is the EvtPlaySound operand — `rop6LoopFromOperand`); byte@5
//   copied into the stack arg block @0x13d0a2-0x13d0c8 but NEVER consumed by
//   cGameSoundData::Init @0x13ce98 (dead param); bytes@2/@3/@5 are CONSTANT across
//   the whole sheet (2, 3, 0 — 13,455/13,455) so they carry no per-sound data (the
//   round-2 "byte@3 UNREAD" refusal is retired as a uniform column; the many
//   `[reg,#0x10]` reads are the engine's OWN row-count field engine+0x10 @0x13dcaa,
//   a different object); u16@6 fileIdx -> record+0x2c @0x13ceb6 — the play
//   guard rejects fileIdx==0 (`cmp r2,#0 / beq` @0x13dcb8-0x13dbe): measured
//   exactly ONE shipped row carries fileIdx 0 (row 0, 's0.mp3'). Filename =
//   pool + SOUND_FILE[fileIdx] u32 (@0x13d0ae loads [xlsSingleton+0x20] = the
//   pool base, `add r7,lr` @0x13d0ba = pool+off VERBATIM — the name is NOT
//   concatenated; the v/s/wb/… prefixes ARE the pool bytes) — the GetXlsString
//   @0x1922ad lane. Wired at boot by
//   cGameManager::InitOnStartUp @0x13f040 (IsLoaded/LoadXlsxData(1)
//   @0x13f066/0x13f070, (2) @0x13f08a/0x13f094).
// - ID SPACE: [engine+0x10] = row count (ChPlaySound bound @0x13dcaa-0x13dce);
//   measured across all 13,455 shipped rows the row's own u16@0 id field EQUALS
//   the row index in 13,455/13,455 — script sound ids ARE row indices.
// - BUSES: three — InitBgmFxVoice @0x13d6e1 loops bus 0..2 (`cmp r6,#3`
//   @0x13d738). Option bytes and mix select the same numbering
//   (ChCalcOptVolAndRealVol @0x13d56d: r1==0 -> GS+0x329de (movw #0x29de
//   @0x13d584 + movt #3 @0x13d58a); r1==1 -> GS+0x329df (movw #0x29df
//   @0x13d5ae + movt #3 @0x13d58a via b @0x13d5b2); r1==2 ->
//   GS+0x32800+0x1e0 = GS+0x329e0 @0x13d5b4-0x13d5c6). 0 = BGM, 1 = FX,
//   2 = VOICE. (Round 10: the `0x30029dx` spellings were a movt misread —
//   movt #3 sets the HIGH halfword 0x0003, not 0x3000.)
// - CHANNELS PER BUS — [p6-AU] BGM {0}, FX {0,1,2}, VOICE {0,1} (H-CE5 / AU2 finding 06, APPLIED). Read on
//   the THEATER blob (the device): IsNotUseChannel @T 0x18daa8 = (bus==0 && slot>0) || (bus==2 && slot>1)
//   (`rsbs/it lo` @T 0x18daa8-0x18daae, then `sub #2; rsbs; adc` + `cmp r2,#1; ite le` @T 0x18dabc-0x18dacc —
//   each ==1 idiom read with its next two instructions, trap #1); FX is never restricted there. EvtPlaySound
//   @T 0x18e5b4 and ChStopSound @T 0x18e124 repeat the BGM/VOICE tests inline and ADD the FX gate
//   (bus==1 && slot>2: `sub #1; rsbs; adc` + `cmp r2,#2; ite le` @T 0x18e5ee-0x18e606 / @T 0x18e148-0x18e15c).
//   The original blob's IsNotUseChannel @0x13d474 is byte-identical; the old "BGM 1, FX 2, VOICE 3" table
//   assigned the bus-2 term to bus 1. InitBgmFxVoice @T 0x18dd00 passes r5 = 0, 1, 2 (`adds r5,#1; sxtb r2,r5;
//   cmp r2,#3` @T 0x18dd2c-50; r4 += 2 is the 2-byte halfword stride, not 2*slot), priming all 6 legal channels
//   (BGM0, FX0..2, VOICE0..1).
// - VOLUMES: option bytes are s8, stored UNCLAMPED (SetBGSndVol @0x1530f5:
//   `strb r1,[GS+0x329de]` @0x153100 (movw #0x29de @0x1530f6 + movt #3
//   @0x1530fa), no cmp before it; SetEffSndVol @0x153139 (GS+0x329df,
//   movw #0x29df @0x15313a + movt #3 @0x15313e); SetVoiceSndVol @0x153195
//   `strb` @0x15319a (GS+0x329e0)). Event volumes are
//   s16 clamped to [0,100] by CorrectVolValue @0x13d7f1 (`cmp #0x64 bgt` /
//   `cmp #0 blt -> 0`). MIX: ChCalcOptVolAndRealVol = trunc(opt * vol / 100)
//   (`mul` @0x13d59c by the ldrsb option byte @0x13d59a, /100 via the
//   0x51eb851f + smull + asr #5 magic @0x13d58e-0x13d5a6, uxth @0x13d5aa).
//   Boot seeding: InitFirstVolValue @0x13e271 reads the same bytes
//   (@0x13e276 movw #0x29de + @0x13e290 movw #0x29df) and ChSetVol's each bus.
// - VIBRATION: PlayVib(int,int,int) @0x13d339 gates on OPTION byte
//   GS+0x329da (`movw #0x29da @0x13d33a / movt #3 @0x13d340`, `ldrb` @0x13d34a):
//   byte==0 -> start(1) returns without touching the platform lane @0x13d34e-50;
//   stop(0) falls through to the vtable call @0x13d354. Reserved ops 37/38
//   tail-call it with r1=1 / r1=0 (router @0x13e414 tbb @0x13e43a, cases
//   @0x13e4b6 / @0x13e458).
// - SCRIPT OPS: callee EvtPlaySound @0x13df24 (a1..a7 = bus, slot, id, target,
//   loop, -, fadeFrames — the 6th short is read by EvtChangeVol's unused slot;
//   EvtChangeVol @0x13d858 = (bus, slot, target, unused, frames): skip when
//   current==target @0x13d89c, write target to the vol field +0xa4 and
//   frames>1 (else 0) to +0xb6 @0x13d8a0-0x13d8b0 (ite gt read with its two
//   instructions — a select, trap #1), step from the signed delta
//   @0x13d8ba-0x13d8cc; EvtPlaySound fades BEFORE starting: bl EvtChangeVol
//   @0x13dfb8 then tail ChPlaySound @0x13dfdc — a fresh play walks from the
//   OLD slot volume to target (pack 5's observed rule, same callee). id == -1
//   is the STOP form: InitEvtValue @0x13d639 + ChStopSound @0x13dad0
//   (@0x13df9c beq -> @0x13e01e-0x13e034).
// - THE FIRST CHAPTER'S BGM (delivery lane's refusal closed): New Game fires
//   block 2009 (play:running:2009, rounds 4-5). Its op93 EvtPlaySound(BGM)
//   operand `id = u16@8` reads 472 -> s472.mp3 (2,982,096 bytes, a music-length
//   track, vs 36,583 for s255.mp3 = an FX click in the same block's op95). The
//   command walks the media-object play through `blx r5` @0x13d45d; `rop6LoopFromOperand`
//   decides loop vs one-shot. Blocks 2013 and 2006 (the rest of the first
//   playable stretch) carry NO BGM op (only FX) — so the chapter's first BGM
//   is 472/s472.mp3 and it is started by a SCRIPT opcode, not the engine. The
//   only other BGM-named symbols in `.dynsym` are `cSoundEngineController::
//   GetIsPlayingBgm` @0x13d6b9 / `InitBgmFxVoice` @0x13d6e1 / `SetBgmVolDown`
//   @0x13dc21 / `SetBgmOriginVol` @0x13d9ed — NONE plays a BGM (they are duck
//   and getters); there is NO Map/scene/episode record BGM field (a whole-symbol
//   scan finds no `PlayBgm`/`SetBgmId`). Trap #3 checked: the local writer IS the
//   script op93; nothing is server-fed here (rounds 4/5 retired "server-fed").
// - THE DUCK (round-2 "duck numeric rule" refusal RESOLVED): `engine+0x34` (the
//   singleton's OWN field, distinct from a sound record's +0x34) is a LATCH
//   initialized to -1 (mov.w r3,#-1; str.w r3,[sb,#0x34] @0x13d740).
//   SetBgmVolDown @0x13dc21 runs ONLY while the latch is -1 (`ldr r3,[r4,#0x34];
//   adds r3,#1; beq` @0x13dc58-5d); it latches the current BGM volume
//   (`str r5,[r4,#0x34]` @0x13dc6a) then ChSetVol @0x13d809 to orig * 70 / 100
//   (`add r5,r5,r5,ls#2; rsb r5,r5,r5,ls#3; lsls r5,#1` @0x13dc74-81 = *70, then
//   the /100 magic 0x51eb851f @0x13dc6c-8b) — a 0.7x duck. SetBgmOriginVol
//   @0x13d9ed, gated on flag bytes +0xf4/+0xf6==0 and latch != -1, ChSetVols
//   the latch value back and resets it to -1 (@0x13da09-0d). The duck TRIGGER is
//   ChPlaySound's bus==2 (VOICE) path: `cmp r6,#2; beq` @0x13dcf0 -> SetBgmVolDown
//   @0x13dd8d — i.e. playing a VOICE sound ducks the BGM to 70%.
// - THE JOIN: p6 94/95/96/97/98/99 = p5 96/97/98/101/100/99 EXACT (F-dispatch
//   §3; L-audio.md §2 gates two of its Item pairs and the fwd claims).
//   p6 op93 = EvtPlaySound BGM lane with NO pack-5 same-layout twin.
// - PLT NAMES SETTLED (round-1 refusal retired): the ARM .plt is PLT0 (20 B) +
//   278 12-byte entries, entry i <-> .rel.plt[i]; @0x10e1b8 = `memset`,
//   @0x10e1d0 = `memcpy` (order-based DT walk — e.g. InitSaveDGameData's
//   `blx #0x10e1b8` @0x153570 is a real memset call). The old "reloc-voting"
//   map (0x10e1c0 -> btowc) pointed INSIDE memset's entry — 0x10e1a0+12i never
//   lands on 0x10e1c0; the vote decoded mid-entry words. This derivation has
//   no voting step.
// - H-CC3 SOUND-MODE (round 9, re-derived for the collection lane): entering
//   the collection SOUND tab (`__InitMode_Sound` tail @0x168d78-9e) snapshots
//   BGM0's current id (engine s16 +0x80 @0x168d82 — the (3*bus+slot+0x40)*2
//   current-id cell for bus 0 slot 0), ChGetVol(0,0) (@0x168d8a — r6 proven 0
//   @0x168cb0, no rewrite before use) and FX0's current id (engine s16 +0x86
//   @0x168d96) into menu +0x7e8/+0x7ec/+0x7f0 (ctor @0x167520-34 inits them
//   -1/0/-1; the scan finds NO other writer), then ChStopAll @0x168d9e.
//   ChStopAll @0x13dbd8 loops bus/slot 0..2 predicate-gated (6 real stops)
//   and does NOT touch the duck latch or phantom UI slots. Play
//   (`OnBtnAction_ArtSound` @0x169d00-3c, id>=0 guard @0x169ce6-ec, r8 proven
//   0 @0x169ca4) is ChStopSound(0,0) [CORRECTION: single-slot, NOT "all" —
//   ChStopSound @0x13db52 is a plain return for bad args, ChStopAll is the
//   all-stop] + ChSetVol(0, s8 opt @0x329de, 0) + ChPlaySound(0, s16 row+2,
//   0, loop -1). Stop (`OnBtnAction_SoundStop` @0x169f58 — the CC §7 "unread
//   leg", found by xref) is ChStopSound(0,0) ONLY, no restore. Restore
//   (`__PlayBackupedSound` @0x169ff4) is ChStopAll @0x16a002, then BGM0 <=
//   ([0x7e8]>=0 ? setvol [0x7ec] + play looped : skip) and FX0 <= ([0x7f0]>=0
//   ? play looped, NO setvol : skip); the FX restore passes loop -1 like the
//   preview (device quirk, mirrored). Restore runs on hide-while-mode-3
//   (`ShowMenu` @0x16a8fc), leaving mode 3 (`__ChangeMode` @0x16a74e) and
//   disappear-artsound-mode-3 (tail @0x16a0c6) — mode-leave/hide, not
//   menu-close (H-CC3's onClose framing corrected).
// - H-CF3 UI SOUNDS (round 9, re-derived for the talk-extras lane):
//   PlayUISoundFx(char const*) @0x13e0d8 resolves the NAME via
//   GameUtilXls::GetUISndData @0x192390 (std::map<string,
//   tagGS_INIT_DATA_UI_SOUND*>, NULL -> silent return @0x13e0ec) and runs
//   ChStopSound(1,slot) + ChSetVol(1,vol,slot) + ChPlaySound(1,id,slot,
//   loop||1 — the u16 0->1 rule @0x13e112-16) on the FX bus, where the record
//   is a 12-byte SET_03 row (+0 name pool-off, +4 s16 id, +6 s8 slot, +8 u16
//   loop, +10 s16 vol) inserted by __InitUISndDataMap @0x192560 (skips empty
//   names and strcmp-vs-"oryStream" @0x7b5418 rows; first-wins on dups).
//   Shipped SET_03: 203 rows / 200 distinct names (4x "." rows 10/18/19/20,
//   row 10 wins); slot 2 x202 + slot 3 x1 (row 2); loop 0 x203 (all one-shot);
//   vol 100 x201 + 60 x2 (rows 156/157); id<0 x4 (rows 2/13/173/189).
//   ChPlaySound does NOT validate (bus,slot) — UI sounds play on the phantom
//   FX slot 2/3 (audible through the FX opt byte; ChStopAll never stops them)
//   — while ChStopSound/ChGetVol DO validate (the UI stop leg always voids).
//   skip-on = "event_press_skip_btn" @0x7b1404 (SetSkip(1) @0x15f398, literal
//   u32 0x652064 @0x15f3ac; row 13: id -1 -> SILENT, ChPlaySound blt-return
//   @0x13dc98-a8; the audible half of skip is its ChStopSound(2,0) VOICE cut
//   @0x15f38a-94) + auto-toggle = "event_press_auto_btn" @0x7b141c
//   (ChangeAutoMode(1) @0x15f5ae, literal 0x651e64 @0x15f5c4; row 12: id 450
//   -> s450.mp3 staged, one-shot @vol 100) + itempop-show = "popup_item_show"
//   @0x7b22f0 (StartPop tail @0x18ef5c, literal 0x62338a @0x18ef7c; row 0: id
//   449 -> s449.mp3 staged). CORRECTION: H-CF3's @0x1be43c(1) "sounds"
//   (banner-hold/screenrate-close/eventpopup) are cflUiForm::SetDead — pure
//   form-flag code with no sound call, REFUTED as audio.
//   Round 10 ports the option-sample sibling PlayUISoundFxForOption(engine,
//   bus=row, name) @0x13e188 as `playOptionSample`: NULL record -> silent
//   (cbz @0x13e1a0); ChStopSound(1,2) @0x13e1a8; mix1 = mix(rowOpt-NEW,
//   recVol) @0x13e1b4; ChSetVol(1,[eng+0x70],2) stored-refresh @0x13e1c2;
//   playSoundImpl DIRECT on the FX2 media cell (eng+0x4c, loop 1, no
//   ChPlaySound guards, no current-id write) @0x13e1d6; on success the tail
//   programs mix(FXopt, mix1) via vtable+0x30 @0x13e1e0-0x13e1f4 (DOUBLE mix:
//   the row byte AND the FX byte both scale the sample). Callers pass
//   bus = row index AFTER the BGM/EFF/VOICE trio stored the NEW byte
//   (sound-L @0x17a948-90, R twins). Only the byIndex forms stay refused.

import { getRoP6SoundFileName, getRoP6Text } from './tables.js';
import { PackError, isPackError } from '../../../platform/primitives/errors.js';
import { applyRoP6Patch, resolveRoP6PatchPolicy } from './patches/policy.js';

function resolveAudioPolicy(opts) {
  if (opts?.patchPolicy) return opts.patchPolicy;
  if (typeof opts?.patchMode === 'string') return resolveRoP6PatchPolicy(opts);
  return null;
}

function clearAudioRamp(r, target = 0) {
  r.left = 0;
  r.target = target;
  r.step = 0;
  r.interval = 0;
}

function startAudioElement(el, file, loopBool, patchPolicy) {
  if (!el) return true;
  el.loop = loopBool;
  el.src = `${ROP6_DATA_BASE}${file}`;
  if (typeof el.play !== 'function') return true;
  try {
    const res = el.play();
    if (res === false && applyRoP6Patch(patchPolicy, 'ROP6-B20', 'audio.chPlayMediaStartFailed', { file })) {
      return false;
    }
    return true;
  } catch (err) {
    if (applyRoP6Patch(patchPolicy, 'ROP6-B20', 'audio.chPlayMediaStartThrew', { file, error: String(err?.message ?? err) })) {
      return false;
    }
    throw err;
  }
}

/** Served base the element src is built against (matches boot.js ROP6_DATA_BASE;
 *  kept local so audio.js has no dependency on the boot module). */
const ROP6_DATA_BASE = 'assets6/';

const fail = (kind, msg, info = {}) => {
  throw new PackError('ROP6_AUDIO', `${kind}: ${msg}`, { pack: 'rop6', kind, detail: info, info, props: info });
};

/** Three buses; slots per bus from the IsNotUseChannel @0x13d474 truth table. */
export const ROP6_BUSES = Object.freeze([
  Object.freeze({ id: 0, name: 'BGM', slots: 1, optAddr: 0x329de, setter: '0x1530f5' }),
  Object.freeze({ id: 1, name: 'FX', slots: 3, optAddr: 0x329df, setter: '0x153139' }), // T IsNotUseChannel @0x18daa8 + EvtPlaySound inline gates @0x18e5bc-0x18e620: FX {0,1,2}
  Object.freeze({ id: 2, name: 'VOICE', slots: 2, optAddr: 0x329e0, setter: '0x153195' }), // VOICE {0,1}
]);
export const ROP6_BUS_BGM = 0;
export const ROP6_BUS_FX = 1;
export const ROP6_BUS_VOICE = 2;
export const ROP6_OPT_VIB = 0x329da; // PlayVib gate byte @0x13d33a-4a

/** Sound lane constants; `rows` = the engine's [engine+0x10] id bound. */
export const ROP6_SOUND_SHEET = Object.freeze({
  set: 1,
  fileSet: 2,
  rows: 13455,
  stride: 0x18,
  idU16At: 0, // == row index for 13,455/13,455 shipped rows (measured)
  fxChU8At: 2, // -> record+0x12 (uniform 2 across the sheet; TryLoad @0x13d2f9 reads it)
  loopDefaultU8At: 4, // -> record+0x34, per-row loop DEFAULT (uniform 1 on all playable rows)
  fileU16At: 6, // -> SOUND_FILE index; 0 = unplayable marker @0x13dcb8
  nameSlot: 4, // u32@0x10 pool string (ROP6_POOL_STRING_COLUMNS[1]) — verbatim `add r7,lr` @0x13d0ba
  citeWiring: '0x13f040 -> 0x13d029',
});

/** Round-2 left `unreadU8At`/`deadU8At` as separate fields; they are retired here as
 *  UNIFORM columns (byte@2=2, byte@3=3, byte@5=0 for 13,455/13,455 — no per-sound
 *  data). The `loopU8At` name is kept only as an alias of the row DEFAULT. */
export const ROP6_ROW_LOOP = Object.freeze({
  byteAt: 4, // SOUND row byte@4 -> record+0x34 @0x13ceae
  storeSite: '0x13ceae',
  readSite: '0x13d462', // playSoundImpl: `ldr r2,[r0,#0x34]; cmp r2,#0` -> return (r2!=0)
  set: 13454, // rows whose byte@4 == 1 (all playable rows)
  clear: 1, // rows whose byte@4 == 0 (only row 0, the fileIdx-0 null sentinel)
  clearRow: 0,
  uniformAcrossPlayable: true, // the column does not discriminate one-shot from loop
  meaning: 'load-time "real looping-capable sound" flag; the AUDIBLE loop is the EvtPlaySound operand (see ROP6_CORPUS_PLAY)',
});

/** The per-COMMAND loop the player actually hears (grounded on the shipped corpus). */
export const ROP6_LOOP_OPERAND = Object.freeze({
  oneShot: 1, // value 1 = play once
  infinite: -1, // op95 0xFF sentinel -> -1 = loop forever (248 shipped commands)
  bgm: 255, // op93 BGM operand (576 of 577 shipped BGM plays)
  cite: 'rop6SoundAction loop@op93 u8@10 / op95 (0xFF?-1:1) @0x149518-1e; media Play fed by arg3 @0x13d45d',
});
/** operand -> HTML-style boolean loop: 1/0 = one-shot; any other value (=-1/-255) = loop. */
export function rop6LoopFromOperand(loop) {
  return loop !== 0 && loop !== ROP6_LOOP_OPERAND.oneShot;
}

/** The DUCK model (engine+0x34 latch, 0.7x). See NATIVE GROUND. */
export const ROP6_DUCK = Object.freeze({
  latchOff: 0x34, // the singleton's own field (NOT a sound record's +0x34)
  idle: -1,
  initSite: '0x13d740', // mov.w r3,#-1; str.w r3,[sb,#0x34]
  downSite: '0x13dc21', // SetBgmVolDown
  originSite: '0x13d9ed', // SetBgmOriginVol
  downGate: '0x13dc58', // latch==-1 gate (adds #1 / beq)
  downStore: '0x13dc6a', // str r5,[r4,#0x34] (save orig)
  factorNum: 70, // @0x13dc74-81 = *70 then /100 magic
  factorDen: 100,
  originReset: '0x13da0c', // str r3(=-1),[r4,#0x34]
  trigger: 'ChPlaySound bus==2 (VOICE) -> SetBgmVolDown @0x13dd8d (@0x13dcf0 cmp r6,#2)',
});
/** SetBgmVolDown: the ducked BGM volume = trunc(origin * 70 / 100). */
export function rop6DuckDown(originVol) {
  const v = rop6ClampVol(originVol);
  return Math.trunc((v * ROP6_DUCK.factorNum) / ROP6_DUCK.factorDen);
}

/** First-chapter BGM fact (delivery lane's U-hot refusal closed). */
export const ROP6_FIRST_BGM = Object.freeze({
  newGameBlock: 2009,
  op: 93, // EvtPlaySound BGM
  id: 472,
  file: 's472.mp3',
  bytes: 2982096, // music-length, vs 36,583 for the block's FX s255.mp3
  operandLoop: 255,
  target: 100,
  cite: 'block 2009 op93 @stream+1096; engine writer none — only cSoundEngineController duck/getter Bgm symbols',
});

/** Corpus play-operand census (statically enumerated over all 303,665 commands):
 *  every EvtPlaySound id resolves to a staged file — the 473 download-lane rows
 *  are NEVER named by a shipped play command, so they cost the port nothing. */
export const ROP6_CORPUS_PLAY = Object.freeze({
  playOps: [93, 95, 99], // op97 (VOICE slot0) exists in the table but ships 0 commands
  perOp: { 93: 577, 95: 7648, 99: 976 },
  total: 9201,
  distinctIds: 542,
  stopForms: 0, // id==0xFFFF: none shipped (op95's 0xFF literal is the LOOP sentinel, not the id)
  // IsNotUseChannel @0x13d474 re-validation rejects plays on slots the bus lacks:
  channelRejected: 1, // [p6-AU] only the lone FX slot-3 play: T IsNotUseChannel @0x18daa8 restricts BGM slot>0 and VOICE slot>1, EvtPlaySound's inline FX gate is slot>2, so the 78 slot-2 plays are LEGAL
  legalPlays: 9200, // total - channelRejected
  fileHits: 9200, // every legal play id points at a staged file (the 36 slot-2 ids exist)
  fileMisses: 0, // no played id points at a missing (download-lane) file
  idsInDownloadBand: 0, // played ids never fall in rows 12874..13454 (the v*.mp3 lane)
  loopOperand: { op93: { 255: 576, 1: 1 }, op95: { 1: 7400, '-1': 248 }, op99: { 1: 976 } },
  cite: 'walked via rop6SoundAction + rop6ChannelOk over decodeRoP6File(script000.png)',
});


/** H-CF3: the UI-sound sheet (tagGS_INIT_DATA_UI_SOUND rows) + the three settled
 *  talk-extras names. Record = 12-byte SET_03 row, read VERBATIM by
 *  PlayUISoundFx @0x13e0d8 (+4 s16 id @0x13e10c, +6 s8 slot @0x13e0ee,
 *  +8 u16 loop @0x13e10a with the 0->1 one-shot rule @0x13e112-16, +10 s16
 *  vol @0x13e0fa). Map rule = __InitUISndDataMap @0x192560: skip empty names
 *  and strcmp-vs-"oryStream" rows (0 of either shipped), first-wins on the
 *  4x "." dup (row 10 wins). Shipped census: 203 rows, 200 distinct names,
 *  slot 2 x202 / slot 3 x1 (row 2 popup_center_show), loop 0 x203, vol
 *  100 x201 / 60 x2 (rows 156/157 minigame_diallock_*), id<0 x4 (rows
 *  2/13/173/189 — silent via the ChPlaySound blt-return @0x13dc98-a8). */
export const ROP6_UI_SOUND_SHEET = Object.freeze({
  set: 3, // GetXlsCount(3) @0x19256a; enum 3 -> field +0x08 = set-3 rows (@0x192588)
  stride: 12, // r4 += 0xc @0x192582
  nameU32At: 0, // GetXlsString(u32@+0) @0x192592
  idS16At: 4,
  slotS8At: 6,
  loopU16At: 8,
  volS16At: 10,
  count: 203,
  mapped: 200, // distinct names after the empty/oryStream/dup rules
  filter: 'oryStream', // strcmp @0x1925a4 vs @0x7b5418 (tail-merged into the 23YsPngBinaryMemoryStream typeinfo string)
  citeInit: '0x192560',
  citeGet: '0x192390',
  citePlay: '0x13e0d8',
});
export const ROP6_UI_SOUNDS = Object.freeze({
  skipOn: Object.freeze({ name: 'event_press_skip_btn', row: 13, id: -1, slot: 2, loop: 0, vol: 100, audible: false, callSite: '0x15f398', literalAt: 0x15f3ac, literal: 0x652064, stringAt: 0x7b1404 }),
  autoToggle: Object.freeze({ name: 'event_press_auto_btn', row: 12, id: 450, file: 's450.mp3', slot: 2, loop: 0, vol: 100, audible: true, callSite: '0x15f5ae', literalAt: 0x15f5c4, literal: 0x651e64, stringAt: 0x7b141c }),
  itempopShow: Object.freeze({ name: 'popup_item_show', row: 0, id: 449, file: 's449.mp3', slot: 2, loop: 0, vol: 100, audible: true, callSite: '0x18ef5c', literalAt: 0x18ef7c, literal: 0x62338a, stringAt: 0x7b22f0 }),
});

/** H-CC3: collection sound-mode backup/restore sites. The backup members live
 *  on the menu (+0x7e8 BGM id / +0x7ec BGM vol / +0x7f0 FX id; ctor
 *  @0x167520-34 inits -1/0/-1; NO other writer in the scanned range); the
 *  engine cells they snapshot are the current-id s16s +0x80 (BGM0) / +0x86
 *  (FX0) = (3*bus+slot+0x40)*2 per the ChStopSound reader @0x13db30-36. */
export const ROP6_SOUNDMODE = Object.freeze({
  bgmIdOff: 0x7e8,
  bgmVolOff: 0x7ec,
  fxIdOff: 0x7f0,
  ctorInit: Object.freeze({ bgmId: -1, bgmVol: 0, fxId: -1 }),
  engBgmIdOff: 0x80, // ldrsh @0x168d82
  engFxIdOff: 0x86, // ldrsh @0x168d96
  backupSite: '0x168d78-9e', // __InitMode_Sound tail: snapshot + ChStopAll
  playSite: '0x169d00-3c', // OnBtnAction_ArtSound: stop(0,0) + setvol(opt) + play(id,loop -1)
  playGuard: '0x169ce6-ec', // ldrsh row+2 / blt return unless id>=0
  stopSite: '0x169f58', // OnBtnAction_SoundStop: ChStopSound(0,0) ONLY
  restoreSite: '0x169ff4-46', // __PlayBackupedSound
  restoreCalls: Object.freeze(['0x16a8fc', '0x16a74e', '0x16a0c6']), // hide-mode-3 / leave-mode-3 / disappear-artsound-3
});

/** CorrectVolValue @0x13d7f1: clamp the s16 event volume to [0,100]. */
export function rop6ClampVol(v) {
  if (!Number.isFinite(v)) fail('bad-vol', `non-finite volume ${v}`);
  if (v > 100) return 100;
  if (v < 0) return 0;
  return v | 0;
}

/** ChCalcOptVolAndRealVol @0x13d56d: real = trunc(s8opt * vol / 100).
 *  The engine's uxth@0x13d5aa -> sxth@0x13d57e round trip is identity on the
 *  reachable range [-128*100, 127*100]/100, so the model returns the signed
 *  truncation directly. */
export function rop6MixVol(optByte, vol) {
  const o = (optByte << 24) >> 24;
  return Math.trunc((o * vol) / 100);
}

/** [p6-AU] What a media element is given for a real volume: `real / 100` clamped to 0..1. An element THROWS IndexSizeError
 *  outside 0..1 (an s8 option byte above 100 or below 0 from a corrupt save gives 1.27 / -0.56); the device bridge clamps the
 *  same way (`ClipAudioBridge.setVolume`: divide by 100.0f, cap at 1.0f — dex units 122-127). */
export function rop6ElementVolume(real) {
  const v = real / 100;
  return v > 1 ? 1 : v < 0 ? 0 : v;
}

/** Roster of the sound-band commands; details encoded in rop6SoundAction. */
export const ROP6_SOUND_OPS = Object.freeze({
  37: Object.freeze({ k: 'PlayVib', case: '0x13e4b6', start: 1 }),
  38: Object.freeze({ k: 'PlayVib', case: '0x13e458', start: 0 }),
  93: Object.freeze({ k: 'EvtPlaySound', g2: '0x14ad1a', bus: 0, p5: null }),
  94: Object.freeze({ k: 'EvtChangeVol', g2: '0x14ad86', bus: 0, p5: 96 }),
  95: Object.freeze({ k: 'EvtPlaySound', g2: '0x14b788', fetch: '0x149510', bus: 1, p5: 97 }),
  96: Object.freeze({ k: 'EvtChangeVol', g2: '0x14ad68', bus: 1, p5: 98 }),
  97: Object.freeze({ k: 'EvtPlaySound', g2: '0x14ad44', bus: 2, p5: 101 }),
  98: Object.freeze({ k: 'EvtChangeVol', g2: '0x14adc6', bus: 2, p5: 100 }),
  99: Object.freeze({ k: 'EvtPlaySound', g2: '0x14ada2', bus: 2, p5: 99 }),
});

/**
 * One sound-band command -> engine actions, byte-derived per case block:
 *   op93 @0x14ad1a EvtPlaySound(BGM, 0, id=u16@8, target=u8@14, loop=u8@10, frames=0)
 *   op94 @0x14ad86 EvtChangeVol(BGM, 0, target=u8@10, frames=u16@8)
 *   op95 @0x14b788/0x149510 EvtPlaySound(FX, slot=u8@10, id=u16@8, target=i8@16,
 *              loop=(u8@11==0xFF?-1:+1), frames=u16@12)   [p5 op97 twin]
 *   op96 @0x14ad68 EvtChangeVol(FX, slot=u8@8, target=u8@12, frames=u16@10)
 *   op97 @0x14ad44 EvtPlaySound(VOICE, 0, id=u16@8, target=u8@10, loop=1, frames=0)
 *   op98 @0x14adc6 EvtChangeVol(VOICE, 0, target=u8@10, frames=u16@8)
 *   op99 @0x14ada2 EvtPlaySound(VOICE, 1, id=u16@8, target=u8@10, loop=1, frames=0)
 *   op37/38 @0x13e4b6/0x13e458 PlayVib(start/stop), gated on ROP6_OPT_VIB.
 * `a` = the command bytes the VM read (halfword/i8 as fetched at those slots).
 */
export function rop6SoundAction(op, a) {
  const u8 = (at) => (a[at] >>> 0) & 0xff;
  const su8 = (at) => ((a[at] << 24) >> 24);
  const s16 = (at) => (((u8(at) | (u8(at + 1) << 8)) << 16) >> 16); // ldrsh
  switch (op) {
    case 37:
      return { k: 'PlayVib', start: 1, ms: u8(8) | (u8(9) << 8), arg3: u8(10) | (u8(11) << 8) };
    case 38:
      return { k: 'PlayVib', start: 0, ms: 0, arg3: 0 };
    case 93:
      // [p6-AUA] THEATER op93 (tbh entry @T 0x1992d2 -> fetch @T 0x19a010): GetShort(4) = s16@12 -> [sp+0x6c]
      // (@T 0x19a038 / @T 0x19994c) -> EvtPlaySound param6 = the EvtChangeVol frames ([sp+8] @T 0x19a8ba / 0x19a8ce),
      // param7 (period) = 0 (@T 0x19a8d6). Was `frames: 0` (a BGM fade-in the port never ran).
      return { k: 'EvtPlaySound', bus: 0, slot: 0, id: u8(8) | (u8(9) << 8), target: su8(14), loop: u8(10), frames: s16(12) };
    case 94:
      return { k: 'EvtChangeVol', bus: 0, slot: 0, target: su8(10), frames: u8(8) | (u8(9) << 8) };
    case 95:
      // [p6-AUA] THEATER op95 (tbh entry @T 0x1992d6 -> fetch @T 0x199c42): GetShort(4) = s16@12 -> [sp+0x6e]
      // (@T 0x199c7c) -> EvtPlaySound param7 = the retrigger PERIOD ([sp+0xc] @T 0x199cbe -> fp @T 0x18e5d2 ->
      // [this+0xec+2*slot] @T 0x18e6d2); GetShort(6) = s16@14 -> [sp+0x70] (@T 0x199c8c) -> param6 = the EvtChangeVol
      // frames ([sp+8] @T 0x199cbc -> r8 @T 0x18e5ce, clamped >= 1 @T 0x18e622-0x18e628, passed @T 0x18e644). The
      // original blob is identical (@O 0x1494f8 / 0x149508 / 0x149538-0x14953a). Was `frames: u16@12` (the period).
      return { k: 'EvtPlaySound', bus: 1, slot: su8(10), id: u8(8) | (u8(9) << 8), target: su8(16), loop: u8(11) === 0xff ? -1 : 1, frames: s16(14), period: s16(12) };
    case 96:
      return { k: 'EvtChangeVol', bus: 1, slot: su8(8), target: su8(12), frames: u8(10) | (u8(11) << 8) };
    case 97:
      return { k: 'EvtPlaySound', bus: 2, slot: 0, id: u8(8) | (u8(9) << 8), target: su8(10), loop: 1, frames: 0 };
    case 98:
      return { k: 'EvtChangeVol', bus: 2, slot: 0, target: su8(10), frames: u8(8) | (u8(9) << 8) };
    case 99:
      return { k: 'EvtPlaySound', bus: 2, slot: 1, id: u8(8) | (u8(9) << 8), target: su8(10), loop: 1, frames: 0 };
    default:
      fail('not-a-sound-op', `op ${op}: not in the sound band (93..99) or vib (37/38)`, { op });
  }
}

/** Channel legality = IsNotUseChannel @0x13d474 truth table (buses 0..2). */
export function rop6ChannelOk(bus, slot) {
  if (!(bus >= 0 && bus <= 2) || !Number.isInteger(slot) || slot < 0) return false;
  return slot < ROP6_BUSES[bus].slots;
}
/** [p6-SF2] XS-G5: cSoundEngineController::IsPlayableVoice @0x18dad9 as a
 *  pure gate (THEATER re-derivation, SF2 §1): theater-live -> 1
 *  (@0x18dae0-84); IngameEvent+[5] (skip) -> 0 (@0x18daf0-04); else the
 *  store must be built (TitleMenu::Create @0x1cfe40 ->
 *  LoadGameDataOnlyOne @0x18f7f8) with GS[+4] != -1 (@0x18db06-0c) and
 *  the episode record's +0x12 byte == 1 (@0x18db0e-20, the ADC idiom —
 *  exactly 1, no remap). bought: null = no record (pre-T19 count 0).
 *  The future dialogue-voice path (aua) consults this; bus-2 execute()
 *  stays unconditional (the offline verdict below says open). */
export function rop6IsPlayableVoice({ theater = false, ingame = true, skip = 0, store = false, epi = -1, bought = null } = {}) {
  if (theater) return true;
  if (ingame && skip) return false;
  if (!store) return false;
  if (!Number.isInteger(epi) || epi === -1) return false;
  return bought === 1;
}
/** [p6-SF2] XS-G5: the OFFLINE verdict inputs — the bridge's episode/status
 *  answers build every listed record with +0x12 = cv_purchased_flag = 1
 *  (SetPurchaseItemInfo @0x1a03d1) and episode_voices:[] runs zero
 *  SetVoicePrice resets (@0x1edf96), so in-story (episode listed, no
 *  skip) the gate is OPEN. Pinned by tests/rop6-voice-gate.test.js. */
export function rop6OfflineVoiceInputs(epi = 0) {
  return { theater: false, ingame: true, skip: 0, store: true, epi, bought: 1 };
}

const ROP6_SOUND_OP_MIN_LEN = Object.freeze({
  37: 12, 38: 8, 93: 15, 94: 11, 95: 17, 96: 13, 97: 11, 98: 11, 99: 11,
});

/** Build the (op, a)-indexed byte block rop6SoundAction wants from a live command.
 *  A packed command is [u16 op][u8 len]...[args @+8]; rop6SoundAction reads args
 *  at fixed per-op slots inside [8, 24). Used by the boot play loop and tests. */
export function rop6SoundActionFromBytes(bytes, at) {
  if (!bytes || !Number.isInteger(at) || at < 0 || at + 2 > bytes.length) {
    fail('bad-cmd-window', `sound action needs bytes[ ${at}..${at + 2} )`, { at });
  }
  const op = bytes[at] | (bytes[at + 1] << 8);
  const minLen = ROP6_SOUND_OP_MIN_LEN[op] ?? 17;
  if (at + minLen > bytes.length) {
    fail('bad-cmd-window', `sound action op ${op} needs bytes[ ${at}..${at + minLen} )`, { at, op, minLen });
  }
  const a = new Uint8Array(24);
  const avail = Math.min(24, bytes.length - at);
  for (let i = 8; i < avail; i++) a[i] = bytes[at + i];
  return { op, action: rop6SoundAction(op, a) };
}

/**
 * [p6-AUA] O-2: the QTE touch-SE id of one QTE script command (or null for a non-QTE op). QTEElementBase::
 * __PlayTouchSE @T 0x1f7fb4 plays [this+0x14] ([this+0x14] < 0 is silent, @T 0x1f7fbe-0x1f7fc0) via
 * ChStopSound(1,2) @T 0x1f7fd0 + ChSetVol(1,100,2) @T 0x1f7fdc + ChPlaySound(1,id,2,loop) @T 0x1f7fee, and
 * [this+0x14] is the base ctor's 4th arg (`str.w lr,[r4,#0x14]` @T 0x1f8844). The MiniGame_QTE::Play_* statics
 * feed it from the op operands (all static: the callers pass shorts in r0, e.g. Play_Timing's r0 = ldrsh
 * [sp,#0x68] @T 0x199f9a):
 *   op135 rush: Play_Rush a4 = [sp,#0x88] = u32@16 (tail @T 0x19bd42-0x19bd56; Rush ctor r3 -> base 4th @T 0x1f8a72-0x1f8a7e)
 *   op136 release: Play_Release a4 = [sp,#0x88] = u32@16 (tail @T 0x19bd0a-0x19bd1e; Release ctor r3 -> base 4th @T 0x1f88ee-0x1f88fa)
 *   op137 timing: Play_Timing a5 = [sp,#4] = GetScriptValue<int>(0x10) = i32@24 (cs @T 0x199f2a; ctor [sp] <- [sp,#0x2c] @T 0x1ffac2-0x1fface)
 *   op138 slide: Play_Slide a4 = [sp] = GetScriptValue<int>(0x0c) = i32@20 (cs @T 0x199a42; Slide ctor r3 -> base 4th @T 0x200bee-0x200bfa)
 *   op139 tabRush head: the element is silent by construction (base 4th = -1, `mov.w r5,#-1` @T 0x1f8dc6-0x1f8dca)
 *   op140 tabRush node: node+0x10 = __SetNode a4 = [sp,#0x88] = u32@16 (tail @T 0x19bca4-0x19bcb8; node fill @T 0x1f8f58-0x1f8f5c; child Tab ctor 4th <- [sl,#0x10] @T 0x1f8cf2-0x1f8d02)
 *   op141 tab: Play_Tab a5 = [sp,#4] = GetScriptValue<int>(0x0c) = u32@20 (cs @T 0x199acc; Tab ctor 4th = [sp,#0x30] -> base 4th @T 0x1f8bf4-0x1f8c00)
 * `args` = the command's operand bytes at command+8 (cmd.args). The per-kind trigger edge + loop operand are NOT
 * derived (the virtual vtbl+0x4c call sites were not located; only candidate: Timer::__Draw @T 0x1f7c8a-0x1f7c90
 * with an entry-residue r1) — sounds are NOT wired to QTE touches here; this map is the plug-in point.
 */
export function rop6QteTouchSeId(op, args) {
  const i32 = (at) => {
    if (!args || args.length < at + 4) return -1;
    return new DataView(args.buffer, args.byteOffset + at, 4).getInt32(0, true);
  };
  switch (op) {
    case 135: case 136: case 140: return i32(8); // u32@16
    case 137: return i32(16); // i32@24
    case 138: case 141: return i32(12); // i32/u32@20
    case 139: return -1; // the head element is silent; its nodes (op140) carry their own
    default: return null;
  }
}

/**
 * [p6-AUA] MF4: one theater-play sound event -> the engine action the DEVICE runs (or null for a non-sound
 * event). Derived from the shipped cmd.m2t Lua (public/assets6/blobs/cmd.png/container.bin, the 61 ops the guest
 * dispatches by tag name, CallScript @T 0x215ed4), which calls the lua_tinker-bound
 * SoundEngineControllerInstance:EvtPlaySound(bus, slot, id, target, loop, frames, period) /
 * :EvtChangeVol(bus, slot, target, frames) — the EvtPlaySound arg order is its own body
 * (EvtPlaySoundEaasaass @T 0x18e5b5: r1 = bus, r2 = slot, r3 = id, [sp+0] = target, [sp+4] = loop,
 * [sp+8] = frames, [sp+12] = period; target/loop ldrsb @T 0x18e5c6-0x18e5ca, frames/period ldrsh
 * @T 0x18e5ce-0x18e5d2):
 *   PlayBgmSound(a,b,c,d) L180-182 -> EvtPlaySound(0, 0, a, d, b, c, 0)
 *   VolumeBgmSound(a,b) L186-188 -> EvtChangeVol(0, 0, b, a)
 *   PlayEffectSound(a,b,c,d,e,f) L192-199 -> EvtPlaySound(1, b, a, f, set_c, e, d), set_c = tonumber(c) == -1 ? -1 : 1
 *   VolumeEffectSound(a,b,c) L203-205 -> EvtChangeVol(1, a, c, b)
 *   PlayVoiceSound(a,b) L209-211 -> EvtPlaySound(2, 0, a, b, 1, 0, 0)
 *   VolumeVoiceSound(a,b) L215-217 -> EvtChangeVol(2, 0, b, a)
 *   Reaction(a,b) L221-223 -> EvtPlaySound(2, 1, a, b, 1, 0, 0)
 * `t`/`args` = the port's theater-play event shape ({ t, ci, args, ri }, theater-play.js); args are Lua strings,
 * so the number read is tonumber-or-0 (lua_tinker read: nil -> 0; the port's '' -> 0 matches).
 */
export function rop6TheaterSoundAction(t, args) {
  const A = Array.isArray(args) ? args : [];
  const tone = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.trunc(n) : 0; };
  switch (t) {
    case 'bgm': return { k: 'EvtPlaySound', bus: 0, slot: 0, id: tone(A[0]), target: tone(A[3]), loop: tone(A[1]), frames: tone(A[2]), period: 0 };
    case 'sfx': return { k: 'EvtPlaySound', bus: 1, slot: tone(A[1]), id: tone(A[0]), target: tone(A[5]), loop: Number(A[2]) === -1 ? -1 : 1, frames: tone(A[4]), period: tone(A[3]) }; // set_c compares the Lua number itself (num_c = tonumber(c), L194-198), not a truncated int
    case 'voice': return { k: 'EvtPlaySound', bus: 2, slot: 0, id: tone(A[0]), target: tone(A[1]), loop: 1, frames: 0, period: 0 };
    case 'reaction': return { k: 'EvtPlaySound', bus: 2, slot: 1, id: tone(A[0]), target: tone(A[1]), loop: 1, frames: 0, period: 0 };
    case 'bgmVol': return { k: 'EvtChangeVol', bus: 0, slot: 0, target: tone(A[1]), frames: tone(A[0]) };
    case 'sfxVol': return { k: 'EvtChangeVol', bus: 1, slot: tone(A[0]), target: tone(A[2]), frames: tone(A[1]) };
    case 'voiceVol': return { k: 'EvtChangeVol', bus: 2, slot: 0, target: tone(A[1]), frames: tone(A[0]) };
    default: return null;
  }
}

/**
 * Controller model + an ORDERED sound executor. Host supplies `tables`
 * (parseRoP6Tables result), an existence oracle for staged audio files, and (for
 * section-5 proofs / real mounts) a `createAudioElement({key})` factory. All
 * refusals name themselves; resolveSound never returns a path the pack does not
 * ship. `execute(action)` replays one rop6SoundAction in engine order — for
 * EvtPlaySound it FADES the volume BEFORE starting (EvtPlaySound bl EvtChangeVol
 * @0x13dfb8 then ChPlaySound @0x13dfdc), plays/stops the sound, and on the VOICE
 * bus ducks the BGM (ChPlaySound bus==2 -> SetBgmVolDown @0x13dd8d). Every call is
 * appended to an ordered log; when createAudioElement is present the matching
 * element's .src/.loop/.volume/play()/pause() are driven in the same order.
 */
function rop6DefaultVibHost(ms) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try { return Boolean(navigator.vibrate(ms)); } catch { return false; }
  }
  return false;
}

/** cSoundEngineController::PlayVib(mode, ms, arg3) THEATER @0x18d970 / ORIGINAL @0x13d339
 *  (platform vtable [obj+4]+0x2c @0x13d358): mode == 0 (op38) always stops; mode == 1 (op37)
 *  gates on GameSwitch vib option byte (THEATER GS+0x329de / ORIGINAL GS+0x329da). */
function rop6ExecutePlayVib(action, vibEnabledOpt, vibHostFn, rec) {
  const start = action.start ? 1 : 0;
  if (start === 0) {
    return rec({ op: 'vib', start: 0, ms: 0, enabled: vibEnabledOpt, vibrated: Boolean(vibHostFn && vibHostFn(0)) });
  }
  const ms = Math.max(0, Math.min(5000, action.ms > 0 ? Math.trunc(action.ms) : 500));
  const vibrated = vibEnabledOpt ? Boolean(vibHostFn && vibHostFn(ms)) : false;
  return rec({ op: 'vib', start: 1, ms, enabled: vibEnabledOpt, vibrated, suppressed: !vibEnabledOpt });
}

function rop6InitAudioState(vibHost, vibEnabled) {
  return {
    options: [100, 100, 100], // engine default at InitFirstVolValue pre-load
    // [p6-AUA] stored vol 0 at construction: the ctor (T @0x18dd68) runs InitBgmFxVoice (T @0x18dd00), which writes 0 to
    // the stored-vol cell [this+0x64+4*(3*bus+slot)] of BGM0, FX0..2 and VOICE0 (`str r0,[r7,#4]!` @T 0x18dd42, r0 = the
    // IsNotUseChannel result 0) and -1 to their id cells (@T 0x18dd48). VOICE1 is never written there (the 2*slot
    // probe ends the voice bus @T 0x18dd32) and is modelled 0 too: op99 always programs it first (EvtChangeVol
    // @T 0x18e648). InitFirstVolValue (T @0x18e914) then sets slot 0 of each bus from the option bytes.
    channels: ROP6_BUSES.map((b) => Array.from({ length: b.slots }, () => ({ id: -1, loop: false, vol: 0 }))),
    // [p6-AU] THEATER engine cells the port mirrors (cSoundEngineController, libmyst2.theater.5579f076 = the device):
    // the EvtGetValue ramp cells per channel (target / frames-left / interval / s8 step: EvtChangeVol @T 0x18de80,
    // stepped by ProcSound @T 0x18e430 once per IngameMain::Run @T 0x1c776e = once per guest tick), the FX flags
    // [this+0xfb+slot] playing / [this+0xf8+slot] loop / [this+0xec+2*slot] period / [this+0xf2+2*slot] retrigger
    // counter, and [this+0xfe] IsPlayingVoice.
    ramps: ROP6_BUSES.map((b) => Array.from({ length: b.slots }, () => ({ left: 0, target: 0, step: 0, interval: 0 }))),
    fxActive: [false, false, false], // T [this+slot+0xfb]: FX slot playing (gates SetBgmOriginVol via [this+0xfc])
    fxLoop: [false, false, false], // [p6-AUA] T [this+slot+0xf8]: EvtPlaySound FX leg @T 0x18e6a2 / @T 0x18e6da; cleared by ChStopSound @T 0x18e1d2
    fxPeriod: [0, 0, 0], // [p6-AUA] T [this+2*slot+0xec]: EvtPlaySound param7 (op95 s16@12) @T 0x18e6d2 (0 on the native-loop leg @T 0x18e6ac)
    fxCount: [0, 0, 0], // [p6-AUA] T [this+2*slot+0xf2]: the retrigger counter (ChPlaySound bus 1 zeroes it @T 0x18e42a)
    vibEnabledOpt: Boolean(vibEnabled), // GameSwitch option byte [GS+0x329de] (@0x18d970) / [GS+0x329da] (@0x13d339)
    vibHostFn: typeof vibHost === 'function' ? vibHost : rop6DefaultVibHost, // host vibration verb (navigator.vibrate, vtable [obj+4]+0x2c @0x13d358)
  };
}

export function createRoP6AudioController({ tables, soundExists = () => true, createAudioElement = null, callLogCap = 0, vibHost = null, vibEnabled = true } = {}) {
  if (!tables || !tables.sheets || !tables.sheets.SET_01) fail('no-sheet', 'tables without SET_01 (SOUND)');
  const defaultPolicy = resolveAudioPolicy(arguments[0]);
  const initSt = rop6InitAudioState(vibHost, vibEnabled);
  const { options, channels, ramps, fxActive, fxLoop, fxPeriod, fxCount } = initSt;
  let { vibEnabledOpt, vibHostFn } = initSt;
  const els = new Map(); // bus:slot -> element
  const calls = [];
  let duckLatch = ROP6_DUCK.idle; // engine+0x34 latch (-1 = not ducked)
  const soundmodeBackup = { ...ROP6_SOUNDMODE.ctorInit }; // menu +0x7e8/+0x7ec/+0x7f0 (H-CC3)
  const soundmodeFxBackup = { loop: false, vol: 0 };
  const uiCh = new Map(); // phantom FX slot -> { id, loop, vol } (H-CF3; touched slots only)
  let voicePlayableFn = () => true; // IsPlayableVoice @T 0x18dad8 — host hook (default: playable)
  let voiceActive = false; // T [this+0xfe] IsPlayingVoice: set by ChPlaySound bus 2 slot 0 (@0x18e3fa-0x18e404), cleared by ChFreeSound(bus 2, any slot) (@0x18dc4c-0x18dc4e); gates SetBgmOriginVol (@0x18e01e-0x18e022)
  let uiMap = null; // name -> SET_03 record, built lazily (__InitUISndDataMap @0x192560 rule)
  const keyOf = (bus, slot) => (bus === ROP6_BUS_BGM ? 'bgm' : `${bus}:${slot}`);
  function elementFor(bus, slot) {
    if (!createAudioElement) return null;
    const k = keyOf(bus, slot);
    let el = els.get(k);
    if (!el) { el = createAudioElement({ key: k, bus, slot }); els.set(k, el); }
    return el;
  }
  // The engine skips NULL media objects (ChStopSound cbz @0x13db2e, ChSetVol
  // cbz @0x13d82a); the new verbs below mirror that by never creating an
  // element for a mere stop/volume (the older verbs keep their eager style).
  function elementIfPresent(bus, slot) {
    if (!createAudioElement) return null;
    return els.get(keyOf(bus, slot)) ?? null;
  }
  function stopAllLegal() {
    // [p6-AUA] ChStopAll @T 0x18e25c: ChStopSound @T 0x18e124 over bus 0..2 x slot 0..2 while
    // IsNotUseChannel @T 0x18daa8 allows it (BGM{0} FX{0,1,2} VOICE{0,1} = 6 real stops). Each stop is the
    // FULL ChStopSound: the FX legs clear [+0xfb]/[+0xf8] (@T 0x18e1c8-0x18e1d2) and the VOICE legs tail-call
    // SetBgmOriginVol (@T 0x18e1c4) — FX slot 1 was just cleared, so a live duck latch IS released here.
    for (let bus = 0; bus < 3; bus += 1) {
      for (let slot = 0; slot < 3; slot += 1) {
        if (!rop6ChannelOk(bus, slot)) break; // cbnz @T 0x18e27e: the first unusable slot ends the bus
        stopLeg(bus, slot);
      }
    }
  }
  function uiMapOf() {
    if (uiMap) return uiMap;
    const sheet = tables.sheets.SET_03;
    if (!sheet) fail('no-ui-sheet', 'playUISound needs SET_03 (UI_SOUND rows, __InitUISndDataMap @0x192560)');
    const rv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    uiMap = new Map();
    for (let r = 0; r < sheet.count; r += 1) {
      const o = r * sheet.stride;
      const name = getRoP6Text(tables, rv.getUint32(o + ROP6_UI_SOUND_SHEET.nameU32At, true));
      if (name.length === 0) continue; // empty-name skip @0x19259c-a0
      if (name === ROP6_UI_SOUND_SHEET.filter) continue; // strcmp skip @0x1925a2-aa
      if (uiMap.has(name)) continue; // std::map insert: first-wins (the 4x "." dup)
      uiMap.set(name, Object.freeze({
        row: r,
        id: rv.getInt16(o + ROP6_UI_SOUND_SHEET.idS16At, true),
        slot: rv.getInt8(o + ROP6_UI_SOUND_SHEET.slotS8At),
        loop: rv.getUint16(o + ROP6_UI_SOUND_SHEET.loopU16At, true),
        vol: rv.getInt16(o + ROP6_UI_SOUND_SHEET.volS16At, true),
      }));
    }
    return uiMap;
  }
  function uiSlotState(slot) {
    let st = uiCh.get(slot);
    if (!st) { st = { id: -1, loop: false, vol: 100 }; uiCh.set(slot, st); }
    return st;
  }
  // [p6-RB] PH-09: the log only grows (every play/volume/stop/duck), and the
  // host used to copy it whole every frame (PH1 §4.5: 3.7% of a 6x main
  // thread at n=505, ~43% of a frame budget after a voiced 2 h). With
  // callLogCap > 0 (the live host) the log keeps the newest cap..2cap entries
  // (amortised splice); the all-time totals the QA oracle publishes
  // (rop6Sound = play count + the FIRST two played names) ride counters that
  // never drop. callLogCap 0 (the default) keeps the full ordered log.
  const logCap = Number.isInteger(callLogCap) && callLogCap > 0 ? callLogCap : 0;
  let callTotal = 0;
  let playTotal = 0;
  const firstPlays = [];
  // [PERF-10] O(1) aua counter since the host's game-start mark (rop6SoundBase):
  // counts play calls excluding VOICE slot 0 (`!(c.bus === 2 && c.slot === 0)`)
  // without copying or scanning `calls` per frame and without drifting under logCap.
  let markPlayCount = 0;
  const markFirstPlays = [];
  const rec = (c) => {
    calls.push(Object.freeze(c));
    callTotal += 1;
    if (c.op === 'play') {
      playTotal += 1;
      if (firstPlays.length < 2) firstPlays.push(c.name);
      if (!(c.bus === 2 && c.slot === 0)) {
        markPlayCount += 1;
        if (markFirstPlays.length < 2) markFirstPlays.push(c.name);
      }
    }
    if (logCap && calls.length > 2 * logCap) calls.splice(0, calls.length - logCap);
    return c;
  };
  function setChannelVol(bus, slot, target, frames) {
    if (!rop6ChannelOk(bus, slot)) return rec({ op: 'volume-refused', bus, slot, target, frames, why: `IsNotUseChannel @0x13d474 rejects bus ${bus} slot ${slot}` });
    const ch = channels[bus][slot];
    // [p6-AU] EvtChangeVol @T 0x18de80 (the ramp cells; the steps run in tick() = ProcSound @T 0x18e430)
    const t = rop6ClampVol(target);
    const r = ramps[bus][slot];
    const real = rop6MixVol(options[bus], t);
    if (bus === ROP6_BUS_BGM && slot === 0 && duckLatch !== ROP6_DUCK.idle
      && applyRoP6Patch(defaultPolicy, 'ROP6-B21', 'audio.clearDuckOnEvtChangeVol', { duckLatch, target: t })) {
      duckLatch = ROP6_DUCK.idle;
    }
    // the ordered log keeps its pre-hunk shape {op:'volume', bus, slot, target, real, frames} for every leg (fixtures pin it)
    if (ch.vol === t) {
      if (r.left > 0 && applyRoP6Patch(defaultPolicy, 'ROP6-B21', 'audio.evtChangeVolCancelActiveRamp', { bus, slot, target: t, prevLeft: r.left, prevTarget: r.target })) {
        clearAudioRamp(r, t);
      }
      return rec({ op: 'volume', bus, slot, target: t, real, frames }); // cmp current,target; beq @T 0x18dec4-0x18dec6
    }
    const n = frames > 1 ? frames | 0 : 0; // @T 0x18dece-0x18ded4: frames <= 1 -> 0 (immediate)
    r.target = t; r.left = n;
    if (n === 0) { applyVol(bus, slot, t); return rec({ op: 'volume', bus, slot, target: t, real, frames }); }
    const diff = ((t - ch.vol) << 24) >> 24; // sxtb @T 0x18dee6
    if (Math.abs(diff) >= n) { r.step = Math.trunc(diff / n); r.interval = 0; } // @T 0x18df14-0x18df2a (idiv)
    else { r.step = diff >= 0 ? 1 : -1; r.interval = Math.trunc(n / Math.abs(diff)); } // @T 0x18def6-0x18df0c
    return rec({ op: 'volume', bus, slot, target: t, real, frames }); // the steps run in tick() (ProcSound @T 0x18e430)
  }
  // [p6-AU] ChSetVol(bus, vol, slot) @T 0x18de30: CorrectVolValue clamp (@T 0x18de44), program the media ONLY when
  // it exists (`cbz r7` @T 0x18de52: a NULL media object is skipped — no idle element is ever created for a mere
  // volume) with ChCalcOptVolAndRealVol(bus, vol) (@T 0x18de62), then store vol (@T 0x18de76).
  function applyVol(bus, slot, vol) {
    const ch = channels[bus][slot];
    ch.vol = rop6ClampVol(vol);
    const real = rop6MixVol(options[bus], ch.vol);
    const el = elementIfPresent(bus, slot);
    if (el) el.volume = rop6ElementVolume(real); // clamped 0..1 (H11): an out-of-range option byte must never throw IndexSizeError
    return real;
  }
  // [p6-AUA] SetBgmOriginVol @T 0x18e014 (internal leg): `ldrb [+0xfc]; cbnz` (FX slot 1 playing) @T 0x18e014-0x18e01c,
  // `ldrb [+0xfe]; cbnz` (IsPlayingVoice) @T 0x18e01e-0x18e022, latch [+0x3c] == -1 -> return @T 0x18e024-0x18e028;
  // else ChSetVol(0, latch, 0) @T 0x18e02c and latch := -1 @T 0x18e030-0x18e034. Logs only what happened to a
  // live latch (an idle latch is the silent common case of every VOICE stop).
  function originVol(via) {
    if (duckLatch === ROP6_DUCK.idle) return null;
    if (fxActive[1] || voiceActive) return rec({ op: 'unduck-skipped', via, why: fxActive[1] ? 'FX slot 1 still playing: [this+0xfc] != 0 @T 0x18e014-0x18e01c' : 'voice slot 0 still playing (IsPlayingVoice): [this+0xfe] != 0 @T 0x18e01e-0x18e022' });
    const from = channels[ROP6_BUS_BGM][0].vol;
    applyVol(ROP6_BUS_BGM, 0, duckLatch);
    duckLatch = ROP6_DUCK.idle;
    return rec({ op: 'unduck', via, from, to: channels[ROP6_BUS_BGM][0].vol });
  }
  function clearVoiceActiveOnStop(slot, site) {
    if (slot === 0) {
      voiceActive = false;
      return;
    }
    if (voiceActive && applyRoP6Patch(defaultPolicy, 'ROP6-B20', site, { slot, voice0Id: channels[ROP6_BUS_VOICE][0].id })) {
      return;
    }
    voiceActive = false;
  }
  function shouldVoiceUnduck(slot, site) {
    const otherSlot = slot === 0 ? 1 : 0;
    if (channels[ROP6_BUS_VOICE][otherSlot].id !== -1
      && applyRoP6Patch(defaultPolicy, 'ROP6-B20', site, { slot, otherSlot, otherId: channels[ROP6_BUS_VOICE][otherSlot].id })) {
      return false;
    }
    return true;
  }
  // [p6-AUA] ChStopSound(bus, slot) @T 0x18e124 past its gates (@T 0x18e124-0x18e172): stop a present media
  // (vtbl+0x1c / +0xc @T 0x18e17e-0x18e1b6); FX: [+0xfb] = [+0xf8] = 0 then ChFreeSound (@T 0x18e1c8-0x18e1de);
  // BGM/VOICE: ChFreeSound (@T 0x18e1a0: id cell -1 @T 0x18dc32-0x18dc44, bus 2 clears [+0xfe] @T 0x18dc48-0x18dc4e);
  // VOICE then tail-calls SetBgmOriginVol (@T 0x18e1c4).
  function stopLeg(bus, slot) {
    channels[bus][slot].id = -1; channels[bus][slot].loop = false;
    const el = elementIfPresent(bus, slot);
    if (el && typeof el.pause === 'function') el.pause();
    if (bus === ROP6_BUS_BGM && slot === 0) {
      if (duckLatch !== ROP6_DUCK.idle && applyRoP6Patch(defaultPolicy, 'ROP6-B21', 'audio.clearDuckOnBgmStop', { duckLatch })) {
        duckLatch = ROP6_DUCK.idle;
      }
      if (ramps[0][0].left > 0 && applyRoP6Patch(defaultPolicy, 'ROP6-B21', 'audio.cancelRampOnBgmStop', { prevLeft: ramps[0][0].left })) {
        clearAudioRamp(ramps[0][0], channels[0][0].vol);
      }
    }
    if (bus === ROP6_BUS_FX) { fxActive[slot] = false; fxLoop[slot] = false; }
    if (bus === ROP6_BUS_VOICE) clearVoiceActiveOnStop(slot, 'audio.stopLegScopeVoiceActive');
    const stopped = rec({ op: 'stop', bus, slot });
    if (bus === ROP6_BUS_VOICE && shouldVoiceUnduck(slot, 'audio.stopLegScopeUnduck')) originVol('stop');
    if (bus === ROP6_BUS_FX && slot === 1 && duckLatch !== ROP6_DUCK.idle && !voiceActive
      && applyRoP6Patch(defaultPolicy, 'ROP6-B20', 'audio.stopFx1Unduck', { duckLatch })) {
      originVol('stop');
    }
    return stopped;
  }
  // [p6-AUA] SetBgmVolDown @T 0x18e2a4 (internal leg): the latched value is the BGM ramp TARGET while a ramp is live
  // (frames-left > 0, `itee le` @T 0x18e2d2-0x18e2da), else the stored vol [+0x64]; skip while the latch [+0x3c] is
  // set (@T 0x18e2dc-0x18e2e0) or the stored BGM vol is <= 0 (@T 0x18e2e6-0x18e2ea); latch it (@T 0x18e2ee) and
  // ChSetVol(0, trunc(v*70/100), 0) (@T 0x18e2f8-0x18e312). Under ROP6-B21, cancels active BGM ramp and handles zero-vol fade-in.
  function volDown() {
    if (duckLatch !== ROP6_DUCK.idle) return rec({ op: 'duck-skipped', why: 'latch != -1 (already ducked) @T 0x18e2dc-0x18e2e0' });
    const bgm = channels[ROP6_BUS_BGM][0];
    const r = ramps[ROP6_BUS_BGM][0];
    if (!(bgm.vol > 0)) {
      if (r.left > 0 && r.target > 0
        && applyRoP6Patch(defaultPolicy, 'ROP6-B21', 'audio.duckDuringZeroRamp', { target: r.target, left: r.left })) {
        const v = r.target;
        clearAudioRamp(r, rop6DuckDown(v));
        duckLatch = v;
        const to = rop6DuckDown(v);
        applyVol(ROP6_BUS_BGM, 0, to);
        return rec({ op: 'duck', from: v, to, factor: `${ROP6_DUCK.factorNum}/${ROP6_DUCK.factorDen}` });
      }
      return rec({ op: 'duck-skipped', why: 'stored BGM vol <= 0 @T 0x18e2e6-0x18e2ea' });
    }
    const v = r.left > 0 ? r.target : bgm.vol;
    if (r.left > 0 && applyRoP6Patch(defaultPolicy, 'ROP6-B21', 'audio.duckCancelsActiveBgmRamp', { from: v, prevLeft: r.left })) {
      clearAudioRamp(r, rop6DuckDown(v));
    }
    duckLatch = v;
    const to = rop6DuckDown(v);
    applyVol(ROP6_BUS_BGM, 0, to);
    return rec({ op: 'duck', from: v, to, factor: `${ROP6_DUCK.factorNum}/${ROP6_DUCK.factorDen}` });
  }
  // [p6-AUA] ChPlaySound(bus, id, slot, loop, j) @T 0x18e318. Under ROP6-B20,
  // verifies file existence and media start before calling volDown() so missing
  // voices never permanently stick BGM at 70%.
  function chPlay(bus, slot, id, loop, extra = null, quiet = false) {
    if (!Number.isInteger(id) || id < 0 || id >= ROP6_SOUND_SHEET.rows) return rec({ op: 'play-silent', bus, slot, id, why: 'id<0 / >= count @T 0x18e31c-0x18e336' });
    const rows = tables.sheets.SET_01.rows;
    const fileIdx = new DataView(rows.buffer, rows.byteOffset + id * ROP6_SOUND_SHEET.stride, ROP6_SOUND_SHEET.stride).getUint16(6, true);
    if (fileIdx === 0) return rec({ op: 'play-silent', bus, slot, id, why: 'SOUND_FILE index 0 @T 0x18e340-0x18e344' });
    if (bus === ROP6_BUS_VOICE && !voicePlayableFn()) return rec({ op: 'play-silent', bus, slot, id, why: 'IsPlayableVoice == 0 @T 0x18e408-0x18e40e' });
    if (channels[bus][slot].id !== -1 && (bus !== ROP6_BUS_FX || fxActive[slot])) stopLeg(bus, slot);
    if (bus === ROP6_BUS_BGM && slot === 0 && duckLatch !== ROP6_DUCK.idle
      && applyRoP6Patch(defaultPolicy, 'ROP6-B21', 'audio.clearDuckOnBgmPlay', { duckLatch, id })) {
      duckLatch = ROP6_DUCK.idle;
    }
    const name = getRoP6SoundFileName(tables, id);
    if (!soundExists(name)) {
      if (bus === ROP6_BUS_VOICE && !applyRoP6Patch(defaultPolicy, 'ROP6-B20', 'audio.chPlaySkipDuckMissingFile', { bus, slot, id, name })) {
        volDown();
      }
      return rec({ op: 'play-silent', bus, slot, id, why: `download-lane ${name}: IsExistSoundFile == 0 @T 0x18e380` });
    }
    const file = `audio/${name}`;
    const loopBool = rop6LoopFromOperand(loop);
    const el = elementFor(bus, slot);
    if (!startAudioElement(el, file, loopBool, defaultPolicy)) {
      return rec({ op: 'play-silent', bus, slot, id, why: `media start failed for ${name}` });
    }
    if (bus === ROP6_BUS_VOICE) volDown();
    applyVol(bus, slot, channels[bus][slot].vol);
    channels[bus][slot].id = id; channels[bus][slot].loop = loopBool;
    if (bus === ROP6_BUS_FX) { fxActive[slot] = true; fxCount[slot] = 0; }
    if (bus === ROP6_BUS_VOICE && slot === 0) voiceActive = true;
    const out = { op: 'play', bus, slot, id, name, file, loop: loopBool, loopOperand: loop, volume: channels[bus][slot].vol, ...(extra || {}) };
    return quiet ? out : rec(out); // quiet: the caller logs its own record (PlayUISoundFx's 'ui-play')
  }
  return {
    /** id -> { id, name, file, loop, loopOperand, fxCh, fxChUniform } — the SetSoundInfos @0x13d029 lane.
     *  `loop` is the per-ROW DEFAULT (byte@4, uniform 1 on playable rows); it is NOT the
     *  audible one-shot discriminator (that is the EvtPlaySound operand — see ROP6_ROW_LOOP). */
    resolveSound(id) {
      if (!Number.isInteger(id) || id < 0 || id >= ROP6_SOUND_SHEET.rows) {
        fail('sound-id-oob', `sound id ${id} outside [0,${ROP6_SOUND_SHEET.rows}) (@0x13dcaa guard)`, { id });
      }
      const rows = tables.sheets.SET_01.rows;
      const rv = new DataView(rows.buffer, rows.byteOffset + id * ROP6_SOUND_SHEET.stride, ROP6_SOUND_SHEET.stride);
      const fileIdx = rv.getUint16(6, true);
      if (fileIdx === 0) fail('sound-fileidx0', `sound ${id}: SOUND_FILE index 0 is the unplayable marker (@0x13dcb8 cmp #0 beq)`, { id });
      const name = getRoP6SoundFileName(tables, id);
      if (!soundExists(name)) {
        fail('download-lane', `sound ${id} -> ${name}: GetUISndData @0x192390 download lane — no staged file; REFUSED offline (no shipped script play command names it)`, { id, name });
      }
      return { id, name, file: `audio/${name}`, loop: rv.getUint8(4), loopOperand: null, fxCh: rv.getUint8(2), fxChUniform: true };
    },
    /** Execute one derived sound action in engine order. Throws the SAME named
     *  refusals resolveSound throws (unplayable / download lane / oob) — a refusal
     *  records NOTHING and never leaves a half-played element. */
    execute(action) {
      if (!action || typeof action.k !== 'string') fail('bad-action', `execute needs a rop6SoundAction result, got ${JSON.stringify(action)}`);
      if (action.k === 'PlayVib') return rop6ExecutePlayVib(action, vibEnabledOpt, vibHostFn, rec);
      if (action.k === 'EvtChangeVol') return setChannelVol(action.bus, action.slot, action.target, action.frames);
      if (action.k !== 'EvtPlaySound') fail('bad-action', `execute: unknown action kind ${action.k}`, { action });
      const { bus, slot, id, target, loop, frames } = action;
      // IsNotUseChannel re-validation @0x13df48-0x13df90: a play on an illegal
      // slot (e.g. FX slot 2, which shipped commands DO emit) is rejected by the
      // engine (`bne -> @0x13dfe1`) — the port records a named refusal, never a crash.
      if (!rop6ChannelOk(bus, slot)) {
        return rec({ op: 'play-refused', bus, slot, id, why: `IsNotUseChannel @0x13d474 rejects bus ${bus} slot ${slot} (engine reject @0x13dfe1)` });
      }
      // The STOP form (id == -1 == 0xFFFF): InitEvtValue @T 0x18dc58 (the ramp cells reset) + ChStopSound
      // (tail @T 0x18e6c6) — [p6-AUA] the full ChStopSound leg (a NULL media is skipped, no element is made).
      if (id === 0xffff || id === -1) {
        clearAudioRamp(ramps[bus][slot], 0);
        return stopLeg(bus, slot);
      }
      // Resolve the sound FIRST (throws the unplayable / download-lane refusals by
      // name) so a refused play NEVER programs a volume or leaves a half-played
      // element (port contract — every shipped play id resolves: ROP6_CORPUS_PLAY.fileHits).
      this.resolveSound(id);
      // [p6-AUA] EvtPlaySound @T 0x18e5b4 in device order: ChStopSound(bus, slot) FIRST (@T 0x18e638; on the VOICE
      // bus its tail releases a live duck), EvtChangeVol(bus, slot, target, max(frames, 1)) (@T 0x18e622-0x18e648),
      // the FX loop/period leg (@T 0x18e67a-0x18e6de), then ChPlaySound (tail @T 0x18e670).
      stopLeg(bus, slot);
      setChannelVol(bus, slot, target, frames);
      let playLoop = loop;
      if (bus === ROP6_BUS_FX) {
        const period = Number.isInteger(action.period) ? action.period : 0;
        const infinite = ((loop << 24) >> 24) === -1; // sub #-1 / rsbs / adc @T 0x18e67a-0x18e682
        if (infinite && !(period > 0)) { fxLoop[slot] = true; fxPeriod[slot] = 0; fxCount[slot] = 0; } // native loop leg @T 0x18e694-0x18e6b0
        else { fxLoop[slot] = infinite; fxPeriod[slot] = period; fxCount[slot] = 0; playLoop = 1; } // one-shot + retrigger leg @T 0x18e6ca-0x18e6de
      }
      return chPlay(bus, slot, id, playLoop, { loopOperand: loop, volume: rop6ClampVol(target) });
    },
    /** SetBgmVolDown @T 0x18e2a4 (see volDown): latch the BGM volume (or its live ramp target) and drop it to 0.7x. */
    duckBgm() {
      return volDown();
    },
    /** SetBgmOriginVol @T 0x18e014 as a public verb: restore the latched BGM volume and reset the latch to -1
     *  (an idle latch logs `unduck-skipped`; the internal legs stay silent for it). */
    unduckBgm() {
      if (duckLatch === ROP6_DUCK.idle) return rec({ op: 'unduck-skipped', why: 'latch == -1 (nothing to restore) @T 0x18e024-0x18e028' });
      return originVol('verb');
    },
    /** Host -> controller: the element of (bus,slot) fired `ended` (or `error`). ChFreeWithObject @T 0x18e038:
     *  FX clears the media cell and [+0xfb] (@T 0x18e090-0x18e094) but KEEPS its id cell (the periodic retrigger
     *  replays it), and FX slot 1 tail-calls SetBgmOriginVol (@T 0x18e098-0x18e0a0); BGM/VOICE run ChFreeSound
     *  (@T 0x18e0aa: id cell -1, bus 2 clears [+0xfe]) and VOICE (any slot) then SetBgmOriginVol (@T 0x18e0ae-0x18e0b4). */
    channelEnded(bus, slot) {
      if (!rop6ChannelOk(bus, slot)) return rec({ op: 'ended-void', bus, slot });
      if (bus === ROP6_BUS_FX) fxActive[slot] = false;
      else channels[bus][slot].id = -1;
      if (bus === ROP6_BUS_VOICE) clearVoiceActiveOnStop(slot, 'audio.channelEndedScopeVoiceActive');
      rec({ op: 'ended', bus, slot });
      if (bus === ROP6_BUS_VOICE) {
        if (shouldVoiceUnduck(slot, 'audio.channelEndedScopeUnduck')) return originVol('ended');
        return null;
      }
      if (bus === ROP6_BUS_FX && slot === 1) return originVol('ended');
      return null;
    },
    /** Host hook for IsPlayableVoice @T 0x18dad8 (TheaterPlay || !skip && ItemPriceInfo[epi][+0x12] == 1). */
    setVoicePlayable(fn) { voicePlayableFn = typeof fn === 'function' ? fn : () => true; },
    voicePlayable() { return !!voicePlayableFn(); },
    /** T ProcEventVoiceSound @0x18dccc = NOT IsPlayingVoice ([this+0xfe]). Read by PrintTalk::ProcPrint @0x1b1db4 (the auto countdown
     *  only runs once the voice has ended), EventAuto::ProcAutoMode @0x1b1d48, EventChar::IsShowTalkMotion @0x1b2314 (talk motion
     *  while the voice plays) and Talent::_cusAfterCheck__OnProcess @0x1acdce. The port's loop has no auto-advance yet (finding 25). */
    isPlayingVoice() { return voiceActive; },
    /** Host vibration verb (PlayVib @0x18d970 / @0x13d339, vtable +0x2c @0x13d358: ms clamp 0..5000, option-gated on start). */
    setVibHost(fn) { vibHostFn = typeof fn === 'function' ? fn : rop6DefaultVibHost; },
    setVibOption(on) { vibEnabledOpt = Boolean(on); },
    getVibOption() { return vibEnabledOpt; },
    vib(on, ms) {
      if (!on) return vibHostFn ? vibHostFn(0) : false;
      return vibEnabledOpt && vibHostFn ? vibHostFn(Math.max(0, Math.min(5000, ms > 0 ? ms : 500))) : false;
    },
    /** ChPlaySound(bus, id, slot, loop) @T 0x18e318 as a host verb (dialogue voice @T 0x1b4f48, backlog replay,
     *  title/menu BGM): NO volume leg - the channel's STORED volume is re-programmed (ChSetVol @T 0x18e3c6). */
    chPlaySound(bus, slot, id, loop) {
      if (!rop6ChannelOk(bus, slot)) return rec({ op: 'play-silent', bus, slot, id, why: `bus ${bus} slot ${slot}: no such channel in the port's table (IsNotUseChannel @T 0x18daa8)` });
      return chPlay(bus, slot, id, loop);
    },
    /** [p6-AU] ChSetVol(bus, vol, slot) @T 0x18de30 as a host verb (TitleMenu::__Init / MainMenuState::__CreateNextMenu
     *  run ChSetVol(0, opt, 0) before their ChPlaySound): store the clamped vol, program a present element. */
    chSetVol(bus, slot, vol) {
      if (!rop6ChannelOk(bus, slot)) return rec({ op: 'volume-void', bus, slot, vol });
      const real = applyVol(bus, slot, vol);
      return rec({ op: 'setvol', bus, slot, vol: channels[bus][slot].vol, real });
    },
    /** [p6-AUA] InitFirstVolValue @T 0x18e914 (tail of cGameManager::Initialize @T 0x19320a): ChSetVol(bus, s8 GS
     *  option byte, slot 0) for bus 0/1/2 from GS+0x329e2 / 0x329e3 / 0x32800+0x1e4 (@T 0x18e91a-0x18e95c) — slot 0
     *  ONLY; the option bytes become the mix inputs (ChCalcOptVolAndRealVol @T 0x18db8c reads the same three). */
    initFirstVolValue({ bgm, eff, voice } = {}) {
      const vals = [bgm, eff, voice];
      for (const v of vals) if (!Number.isFinite(v)) fail('bad-vol', `initFirstVolValue needs finite { bgm, eff, voice }, got ${JSON.stringify(vals)}`);
      for (let bus = 0; bus < 3; bus += 1) {
        options[bus] = (vals[bus] << 24) >> 24; // the GS bytes are s8 (ldrsb @T 0x18e92c / 0x18e940 / 0x18e952)
        const storedTarget = (options[bus] !== 100
          && applyRoP6Patch(defaultPolicy, 'ROP6-B21', 'audio.initFirstVolLinear', { bus, opt: options[bus] }))
          ? 100 : options[bus];
        const real = applyVol(bus, 0, storedTarget);
        rec({ op: 'init-volume', bus, slot: 0, opt: options[bus], stored: channels[bus][0].vol, real });
      }
      return { bgm: options[0], eff: options[1], voice: options[2] };
    },
    /** ChStopAll @T 0x18e25c: ChStopSound over every LEGAL (bus, slot) — BGM{0}, FX{0,1,2}, VOICE{0,1} — so the FX flags and
     *  IsPlayingVoice clear and the bus-2 legs release the duck. IngameMain::StartGame (T @0x1c8e4c) calls it FIRST (@0x1c8e6a): the
     *  hub music ends with the menu and the game's own script starts the next track. */
    stopAll() {
      stopAllLegal();
    },
    /** ChStopSound_ExceptUISound: stops BGM0, FX0, FX1, VOICE0 (keeps UI FX2); under ROP6-B20 also stops VOICE1 (2, 1). */
    stopAllExceptUi() {
      stopLeg(ROP6_BUS_BGM, 0);
      stopLeg(ROP6_BUS_FX, 0);
      stopLeg(ROP6_BUS_FX, 1);
      stopLeg(ROP6_BUS_VOICE, 0);
      if (applyRoP6Patch(defaultPolicy, 'ROP6-B20', 'audio.stopAllExceptUiVoice1', { id: channels[ROP6_BUS_VOICE][1].id })) {
        stopLeg(ROP6_BUS_VOICE, 1);
      }
    },
    /** ProcSound() @T 0x18e56c -> ProcSound(bus,slot) @T 0x18e430 over the legal channels: ONE guest frame of every
     *  FX retrigger counter and every live volume ramp. Called once per guest tick (IngameMain::Run @T 0x1c776e;
     *  the port's loop tick runs once per stepped 30 fps guest tick, src/game/rop6/stepper.js). */
    tick() {
      for (let bus = 0; bus < 3; bus += 1) {
        for (let slot = 0; slot < 3; slot += 1) {
          if (!rop6ChannelOk(bus, slot)) break; // cbnz @T 0x18e58e
          // [p6-AUA] the FX retrigger leg @T 0x18e4dc-0x18e568: loop flag [+0xf8] set and the slot NOT playing
          // [+0xfb] == 0 -> if counter == period: ChPlaySound(1, id cell, slot, 1, 0) and counter = 0 (@T 0x18e54e-0x18e564)
          // else counter + 1, wrapped to 0 past 10000 (@T 0x18e504-0x18e51a).
          if (bus === ROP6_BUS_FX && fxLoop[slot] && !fxActive[slot]) {
            if (fxPeriod[slot] === fxCount[slot]) {
              const id = channels[bus][slot].id;
              if (id >= 0) chPlay(bus, slot, id, 1, { retrigger: true }); // an id cell of -1 is ChPlaySound's silent id<0 return
              fxCount[slot] = 0;
            } else {
              fxCount[slot] = (fxCount[slot] + 1) & 0xffff;
              if (((fxCount[slot] << 16) >> 16) > 10000) fxCount[slot] = 0;
            }
          }
          const r = ramps[bus][slot];
          if (r.left <= 0) continue;
          const ch = channels[bus][slot];
          if ((r.interval === 0 || (r.interval > 0 && r.left % r.interval === 0)) && r.left !== 1) {
            const next = r.step >= 0 ? Math.min(r.target, ch.vol + r.step) : Math.max(r.target, ch.vol + r.step);
            applyVol(bus, slot, ((next & 0xff) << 24) >> 24); // uxtb / sxtb @T 0x18e4ae-0x18e4b0, then ChSetVol @T 0x18e4b8
          }
          if (r.left === 1) applyVol(bus, slot, r.target); // @T 0x18e520-0x18e52c: the last frame snaps to the target
          r.left -= 1;
        }
      }
    },
    /** ChStopSound @T 0x18e124 as one verb (H-CC3 stop leg + H-CF3 skip's VOICE
     *  cut): gated like the device — (bus|slot) < 0, BGM slot > 0, FX slot > 2,
     *  VOICE slot > 1 are a SILENT return (@T 0x18e124-0x18e172), logged
     *  `stop-void`, never a throw. A NULL media object is skipped: no element
     *  is created. See stopLeg for the legs past the gates. */
    stopChannel(bus, slot) {
      if (!rop6ChannelOk(bus, slot)) {
        return rec({ op: 'stop-void', bus, slot, why: `IsNotUseChannel @0x13d474 rejects bus ${bus} slot ${slot} (silent return @0x13db52)` });
      }
      return stopLeg(bus, slot);
    },
    /** H-CC3 enter: mirror the `__InitMode_Sound` tail @0x168d78-9e — snapshot
     *  BGM0's id, ChGetVol(0,0) and FX0's id, then ChStopAll. Volumes, the
     *  duck latch and phantom UI slots survive (ChStopAll @0x13dbd8 touches
     *  none of them). Returns the snapshot (a copy of menu +0x7e8..+0x7f0). */
    enterSoundMode() {
      soundmodeBackup.bgmId = channels[ROP6_BUS_BGM][0].id;
      soundmodeBackup.bgmVol = channels[ROP6_BUS_BGM][0].vol;
      soundmodeBackup.fxId = channels[ROP6_BUS_FX][0].id;
      soundmodeFxBackup.loop = channels[ROP6_BUS_FX][0].loop;
      soundmodeFxBackup.vol = channels[ROP6_BUS_FX][0].vol;
      rec({ op: 'soundmode-backup', ...soundmodeBackup });
      stopAllLegal();
      return { ...soundmodeBackup };
    },
    /** H-CC3 preview: mirror the Play leg @0x169d00-3c — ChStopSound(0,0)
     *  [single-slot], ChSetVol(0, targetVol, 0), ChPlaySound(0, id, 0, loop -1).
     *  Under ROP6-B21, passes 100 instead of options[BGM] to avoid quadratic scaling. */
    previewSound(id) {
      if (!Number.isInteger(id) || id < 0) {
        return rec({ op: 'preview-silent', id, why: 'id<0 guard @0x169ce6-ec (blt return, no audio verbs run)' });
      }
      this.stopChannel(ROP6_BUS_BGM, 0);
      const targetVol = (options[ROP6_BUS_BGM] !== 100
        && applyRoP6Patch(defaultPolicy, 'ROP6-B21', 'audio.previewSoundLinear', { id, opt: options[ROP6_BUS_BGM] }))
        ? 100 : options[ROP6_BUS_BGM];
      setChannelVol(ROP6_BUS_BGM, 0, targetVol, 0);
      try {
        this.resolveSound(id);
      } catch (e) {
        if (isPackError(e, 'ROP6_AUDIO')) {
          return rec({ op: 'preview-silent', id, why: `${e.kind} (ChPlaySound silent-return @0x13dc98-d8 — no throw on device)` });
        }
        throw e;
      }
      return chPlay(ROP6_BUS_BGM, 0, id, -1); // [p6-AU] ChPlaySound(0, id, 0, -1): the element gets the STORED vol (@T 0x18e3c6)
    },
    /** H-CC3 stop: mirror `OnBtnAction_SoundStop` @0x169f58 — ChStopSound(0,0)
     *  ONLY. The backup is NOT restored here (restore runs on mode-leave). */
    stopPreview() {
      return this.stopChannel(ROP6_BUS_BGM, 0);
    },
    /** H-CC3 leave: mirror `__PlayBackupedSound` @0x169ff4-46 — ChStopAll,
     *  then BGM0 <= (backup id>=0 ? setvol backup-vol + looped play : skip)
     *  and FX0 <= (backup id>=0 ? play : skip). Under ROP6-B21, preserves the
     *  original FX0 loop mode and volume instead of hardcoded loop = -1. */
    leaveSoundMode() {
      stopAllLegal();
      if (soundmodeBackup.bgmId < 0) {
        rec({ op: 'restore-skip', which: 'bgm', id: soundmodeBackup.bgmId });
      } else {
        setChannelVol(ROP6_BUS_BGM, 0, soundmodeBackup.bgmVol, 0);
        try {
          const s = this.resolveSound(soundmodeBackup.bgmId);
          chPlay(ROP6_BUS_BGM, 0, s.id, -1); // [p6-AU] ChPlaySound programs the stored vol (@T 0x18e3c6)
        } catch (e) {
          if (isPackError(e, 'ROP6_AUDIO')) rec({ op: 'restore-silent', which: 'bgm', id: soundmodeBackup.bgmId, why: `${e.kind} (ChPlaySound silent-return @0x13dc98-d8)` });
          else throw e;
        }
      }
      if (soundmodeBackup.fxId < 0) {
        rec({ op: 'restore-skip', which: 'fx', id: soundmodeBackup.fxId });
      } else {
        try {
          const s = this.resolveSound(soundmodeBackup.fxId);
          const preserveFx = (!soundmodeFxBackup.loop || channels[ROP6_BUS_FX][0].vol !== soundmodeFxBackup.vol)
            && applyRoP6Patch(defaultPolicy, 'ROP6-B21', 'audio.leaveSoundModePreserveFxLoop', {
              fxId: soundmodeBackup.fxId, origLoop: soundmodeFxBackup.loop, origVol: soundmodeFxBackup.vol,
            });
          if (preserveFx) {
            if (channels[ROP6_BUS_FX][0].vol !== soundmodeFxBackup.vol) {
              setChannelVol(ROP6_BUS_FX, 0, soundmodeFxBackup.vol, 0);
            }
            chPlay(ROP6_BUS_FX, 0, s.id, soundmodeFxBackup.loop ? -1 : 1);
          } else {
            chPlay(ROP6_BUS_FX, 0, s.id, -1); // [p6-AU] ChPlaySound(1, id, 0, -1)
          }
        } catch (e) {
          if (isPackError(e, 'ROP6_AUDIO')) rec({ op: 'restore-silent', which: 'fx', id: soundmodeBackup.fxId, why: `${e.kind} (ChPlaySound silent-return @0x13dc98-d8)` });
          else throw e;
        }
      }
      return { ...soundmodeBackup };
    },
    /** H-CF3: PlayUISoundFx(name) @0x13e0d8 — resolve the SET_03 record, then
     *  ChStopSound(1,slot) [voids on shipped slots 2/3] + ChSetVol(1,vol,
     *  slot) [clamped store; programs a present element only] +
     *  ChPlaySound(1,id,slot,loop||1). Unknown names return silently
     *  (`ui-unknown`, @0x13e0ec cbz); id<0 rows (e.g. skip-on) log the stop
     *  + volume legs then `ui-silent` (ChPlaySound blt-return @0x13dc98-a8).
     *  ChPlaySound validates nothing, so UI slots bypass rop6ChannelOk —
     *  the script path (execute) keeps refusing FX slot 2. No duck: UI plays
     *  are bus 1 (duck needs bus==2 @0x13dcf0). */
    playUISound(name) {
      const r = uiMapOf().get(name);
      if (!r) return rec({ op: 'ui-unknown', name, why: 'GetUISndData NULL -> silent return @0x13e0ec' });
      // [p6-AU] PlayUISoundFx @T 0x18e774: ChStopSound(1, slot) @T 0x18e792 — FX slot 2 is a REAL channel (EvtPlaySound /
      // ChStopSound FX gate is slot > 2, @T 0x18e5ee-0x18e606 / @T 0x18e148-0x18e15c), so the stop is real; slot 3 voids.
      this.stopChannel(ROP6_BUS_FX, r.slot);
      const st = uiSlotState(r.slot); // touched-slot record (uiChannelState)
      let real;
      if (rop6ChannelOk(ROP6_BUS_FX, r.slot)) {
        real = applyVol(ROP6_BUS_FX, r.slot, r.vol); // ChSetVol(1, vol, slot) @T 0x18e7a2 on the real FX cell
        st.vol = channels[ROP6_BUS_FX][r.slot].vol;
      } else {
        // [p6-AUA] ChSetVol never validates (bus, slot): FX slot 3 is the flat cell 3*1+3 = 6 = VOICE slot 0 (media
        // [this+0x58], stored vol [this+0x7c]: @T 0x18de48-0x18de4e / @T 0x18de6c-0x18de76), programmed with the FX
        // option (ChCalcOptVolAndRealVol(bus 1) @T 0x18de62). Shipped: SET_03 row 2 popup_center_show (slot 3, id -1).
        st.vol = rop6ClampVol(r.vol);
        real = rop6MixVol(options[ROP6_BUS_FX], st.vol);
        const flat = 3 * ROP6_BUS_FX + r.slot;
        const ab = Math.floor(flat / 3);
        const as = flat % 3;
        if (ab <= 2 && rop6ChannelOk(ab, as)
          && !applyRoP6Patch(defaultPolicy, 'ROP6-B20', 'audio.playUISoundSlotBounds', { name, bus: ROP6_BUS_FX, slot: r.slot, aliasedBus: ab, aliasedSlot: as })) {
          channels[ab][as].vol = st.vol;
          const ael = elementIfPresent(ab, as);
          if (ael) ael.volume = rop6ElementVolume(real);
        }
      }
      rec({ op: 'ui-volume', bus: ROP6_BUS_FX, slot: r.slot, vol: st.vol, real });
      if (r.id < 0) {
        return rec({ op: 'ui-silent', name, id: r.id, why: 'id<0 ChPlaySound blt-return @0x13dc98-a8 (stop+volume legs already ran)' });
      }
      let s;
      try {
        s = this.resolveSound(r.id);
      } catch (e) {
        if (isPackError(e, 'ROP6_AUDIO')) {
          return rec({ op: 'ui-silent', name, id: r.id, why: `${e.kind} (ChPlaySound silent-return @0x13dc98-d8)` });
        }
        throw e;
      }
      const loopOperand = r.loop === 0 ? 1 : r.loop; // u16 0->1 one-shot rule @0x13e112-16
      const loopBool = rop6LoopFromOperand(loopOperand);
      if (!rop6ChannelOk(ROP6_BUS_FX, r.slot)) {
        return rec({ op: 'ui-silent', name, id: r.id, why: `FX slot ${r.slot} aliases another channel's media cell in ChPlaySound — no shipped SET_03 row plays one (refused by name)` });
      }
      chPlay(ROP6_BUS_FX, r.slot, r.id, loopOperand, null, true); // ChPlaySound(1, id, slot, loop || 1) @T 0x18e7c2
      st.id = r.id; st.loop = loopBool;
      return rec({ op: 'ui-play', name, id: r.id, slot: r.slot, file: s.file, loop: loopBool, loopOperand, volume: st.vol });
    },
    /** Round 10: PlayUISoundFxForOption(engine, bus=row, name) @0x13e188 —
     *  the option-screen sample player. NULL record -> `sample-unknown`, no
     *  verbs (cbz @0x13e1a0). Else ChStopSound(1,2) @0x13e1a8 (via
     *  stopChannel — voids under the current table, a real stop after H-CE5),
     *  then the ChSetVol(1,[eng+0x70],2) stored-refresh @0x13e1c2
     *  (`sample-volume`: stored clamped, live mix(FXopt, stored) programmed),
     *  then playSoundImpl DIRECT on the FX2 media cell (eng+0x4c, loop 1)
     *  @0x13e1d6 — no ChPlaySound guards, no current-id write, no duck.
     *  Unresolvable ids (incl. id<0, whose direct playSoundImpl would read
     *  pre-table memory past the TryLoad guard @0x13d2e8) fail closed as
     *  `sample-silent` AFTER the stop+volume legs. On success the tail
     *  programs mix1 = mix(rowOpt-NEW, recVol) @0x13e1b4 re-mixed with the FX
     *  byte — live = mix(FXopt, mix1) via vtable+0x30 @0x13e1e0-0x13e1f4 —
     *  and logs `sample-play` (one-shot, loop operand 1). The caller (option
     *  L/R) passes bus = the edited row AFTER the trio stored the NEW byte.
     *  Non-0..2 buses fail `bad-bus` (the device mix path off-bus is unproven;
     *  shipped callers pass rows 0/1/2 only). */
    playOptionSample(bus, name) {
      if (!Number.isInteger(bus) || bus < 0 || bus > 2) fail('bad-bus', `playOptionSample bus ${bus}`, { bus });
      const r = uiMapOf().get(name);
      if (!r) return rec({ op: 'sample-unknown', name, why: 'GetUISndData NULL -> silent return @0x13e1a0 (no audio verbs run)' });
      this.stopChannel(ROP6_BUS_FX, 2);
      // [p6-AU] ChSetVol(1, [this+0x78], 2) @T 0x18e85c-0x18e866: [this+0x78] = (3*1+2)*4 + 0x64 = the REAL FX slot-2
      // stored vol (FX slot 2 is a legal channel, @T 0x18e5ee-0x18e606), re-stored and re-mixed.
      const st = uiSlotState(2);
      const stored = applyVol(ROP6_BUS_FX, 2, channels[ROP6_BUS_FX][2].vol);
      st.vol = channels[ROP6_BUS_FX][2].vol;
      rec({ op: 'sample-volume', bus: ROP6_BUS_FX, slot: 2, stored: st.vol, real: stored });
      if (r.id < 0) {
        return rec({ op: 'sample-silent', name, bus, id: r.id, why: 'id<0: direct playSoundImpl reads pre-table memory past the TryLoad guard @0x13d2e8 — fail closed (stop+volume legs already ran)' });
      }
      let s;
      try {
        s = this.resolveSound(r.id);
      } catch (e) {
        if (isPackError(e, 'ROP6_AUDIO')) {
          return rec({ op: 'sample-silent', name, bus, id: r.id, why: `${e.kind} (playSoundImpl r0==0 -> return @0x13e1dc — the tail volume is skipped)` });
        }
        throw e;
      }
      const mix1 = rop6MixVol(options[bus], r.vol);
      const nativeLive = rop6MixVol(options[ROP6_BUS_FX], mix1);
      const live = (nativeLive !== mix1
        && applyRoP6Patch(defaultPolicy, 'ROP6-B21', 'audio.playOptionSampleSingleScale', { bus, name, optBus: options[bus], optFx: options[ROP6_BUS_FX], mix1, nativeLive }))
        ? mix1 : nativeLive;
      // [p6-AU] playSoundImpl DIRECT (@T 0x18e87a): no id-cell write and no [+0xfb] flag (ChPlaySound is bypassed).
      const el = elementFor(ROP6_BUS_FX, 2);
      if (el) { el.volume = rop6ElementVolume(live); el.loop = false; el.src = `${ROP6_DATA_BASE}${s.file}`; if (typeof el.play === 'function') el.play(); }
      return rec({ op: 'sample-play', name, bus, id: r.id, slot: 2, file: s.file, mix1, loop: false, loopOperand: 1, volume: live });
    },
    /** FX-slot state the UI path has touched (slot -> {id,loop,vol}); slots 0..2 are the REAL channel cells
     *  ([p6-AU] FX slot 2 is legal on the device), slot 3 the record of its aliased volume leg; untouched slots
     *  are unreported. */
    uiChannelState() {
      const out = {};
      for (const [slot, st] of uiCh) out[slot] = rop6ChannelOk(ROP6_BUS_FX, slot) ? { ...channels[ROP6_BUS_FX][slot] } : { ...st };
      return out;
    },
    /** ordered play/stop/loop/volume/duck log the executor has produced. */
    callsOf: () => calls.map((c) => ({ ...c })),
    // [p6-RB] PH-09: O(1) totals (never capped): every recorded call, and
    // the 'play' calls' count + the first two played names (the rop6Sound
    // oracle's `n:a,b`), so a frame never copies the log to publish them.
    callCount: () => callTotal,
    playStats: () => ({ count: playTotal, first: firstPlays.slice() }),
    markSoundBase: () => {
      markPlayCount = 0;
      markFirstPlays.length = 0;
    },
    soundStatsSinceMark: () => ({ count: markPlayCount, first: markFirstPlays.slice() }),
    channelState: () => channels.map((slots) => slots.map((c) => ({ ...c }))),
    setBusOption(bus, byte) {
      if (!(bus >= 0 && bus <= 2)) fail('bad-bus', `bus ${bus}`, { bus });
      options[bus] = (byte << 24) >> 24; // GS stores s8 UNCLAMPED (@0x153100)
    },
    /** The SndVol setter trio as one verb (surface census handoff H-BD2):
     *  SetBGSndVol @0x1530f4 / SetEffSndVol @0x153138 / SetVoiceSndVol @0x153194.
     *  Each stores its option byte unclamped (`strb` @0x153100/@0x153144/
     *  @0x15319a), then applies:
     *  - in game (IngameMain::GetInstance() != NULL @0x153106):
     *    ChApplyOptionValueInGame @0x13d959 re-runs every usable slot's STORED
     *    event volume through ChSetVol @0x13d808, which programs
     *    mix(newOpt, stored) (@0x13d83a) and keeps the stored volume.
     *  - out of game: the trio calls ChSetVol directly with the option byte
     *    itself (BG @0x15311c-0x15312a, EFF slot loop @0x15316c-0x153186,
     *    voice likewise), so stored := opt and the live channel programs
     *    mix(opt, opt) (ChSetVol stores its vol arg @0x13d84e, then mixes).
     *  `vols` carries any subset of { bgm, eff, voice }; missing buses are left
     *  alone. Validation is atomic: nothing is stored unless every supplied
     *  value is finite (the s8 store itself is unclamped, like setBusOption).
     *  `opts.inGame` (default true) selects the leg. Every re-mixed usable slot
     *  is appended to the ordered log as `option-volume`. */
    setVolumes(vols = {}, opts = {}) {
      if (!vols || typeof vols !== 'object' || Array.isArray(vols)) {
        fail('bad-vols', `setVolumes needs { bgm, eff, voice }, got ${JSON.stringify(vols)}`);
      }
      const inGame = opts.inGame === undefined ? true : opts.inGame;
      const keys = ['bgm', 'eff', 'voice'];
      const next = [undefined, undefined, undefined];
      for (let bus = 0; bus < 3; bus += 1) {
        const v = vols[keys[bus]];
        if (v === undefined) continue;
        if (!Number.isFinite(v)) fail('bad-vol', `non-finite ${keys[bus]} volume ${v}`);
        next[bus] = (v << 24) >> 24;
      }
      for (let bus = 0; bus < 3; bus += 1) {
        if (next[bus] === undefined) continue;
        options[bus] = next[bus];
        for (let slot = 0; slot < channels[bus].length; slot += 1) {
          if (!rop6ChannelOk(bus, slot)) continue;
          // [p6-AUA] out of game SetBGSndVol / SetVoiceSndVol ChSetVol slot 0 ONLY (@T 0x1a3f1c-0x1a3f2c /
          // @T 0x1a3fb8-0x1a3fca); SetEffSndVol loops FX slots 0..2 (@T 0x1a3f5e-0x1a3f86).
          if (!inGame && bus !== ROP6_BUS_FX && slot > 0) continue;
          if (!inGame) {
            const clamped = rop6ClampVol(next[bus]);
            channels[bus][slot].vol = (clamped !== 100
              && applyRoP6Patch(defaultPolicy, 'ROP6-B21', 'audio.setVolumesOutOfGameLinear', { bus, slot, opt: next[bus] }))
              ? 100 : clamped;
          }
          const real = rop6MixVol(next[bus], channels[bus][slot].vol);
          const el = elementIfPresent(bus, slot); // [p6-AU] ChSetVol skips a NULL media (@T 0x18de52): no idle element
          if (el) el.volume = rop6ElementVolume(real);
          rec({ op: 'option-volume', bus, slot, opt: next[bus], stored: channels[bus][slot].vol, real, inGame });
        }
      }
      return { bgm: options[0], eff: options[1], voice: options[2] };
    },
    getBusOption(bus) {
      if (!(bus >= 0 && bus <= 2)) fail('bad-bus', `bus ${bus}`, { bus });
      return options[bus];
    },
    /** real volume the engine would program for (bus, event-vol s16). */
    mixVol(bus, vol) {
      if (!(bus >= 0 && bus <= 2)) fail('bad-bus', `bus ${bus}`, { bus });
      return rop6MixVol(options[bus], rop6ClampVol(vol));
    },
  };
}

/** Fresh-install option defaults: SetOptDefVal @0x1531d8 plays
 *  atoi(GetXlsString(SET_07[+0x18/+0x1c/+0x20])) (cells loaded @0x153208/
 *  @0x15321e/@0x153234) through the SndVol trio (bl @0x153216/@0x15322c,
 *  b.w @0x153246; taken for arg -1 and 1 by the dispatch @0x1531e6-1fa).
 *  The shipped cells are pool 205352/205355/205358 = "50"/"60"/"100", so the
 *  device boots at BGM 50 / EFF 60 / VOICE 100 (see CE-options.md). */
export const ROP6_VOLUME_DEFAULTS = Object.freeze({ bgm: 50, eff: 60, voice: 100 });

/** Native GameSwitch option-byte addresses for the three volumes. The trio
 *  composes them as movw #0x29de + movt #3 = 0x000329de (@0x1530fa-0x1530fe),
 *  0x329df (@0x15313e-0x153142) and GS+0x32800+0x1e0 = 0x329e0 (@0x15319a).
 *  (Round 10: ROP6_BUSES[].optAddr and ROP6_OPT_VIB above are corrected to
 *  these same values — the old 0x30029dx spellings misread movt #3 as 0x3000.
 *  Old -> new: 0x30029de->0x329de, 0x30029df->0x329df, 0x30029da->0x329da.) */
export const ROP6_OPTION_VOLUME_ADDR = Object.freeze({ bgm: 0x329de, eff: 0x329df, voice: 0x329e0 });

/** [p6-AUA] THE GENERIC BUTTON SOUND (THEATER blob). A touch element (cflUiPanel / cflUiCustom) runs its own handler and
 *  THEN cflUiElement::__ChangeLinkedSpriteGroupState_byInput (T @0x246ed0, called @T 0x246fd6 / 0x247014): on the
 *  release (touch type 0xa @T 0x246f2e-0x246f32) INSIDE the element (vtbl+0x88 hit @T 0x246f2c) its LINKED sprite
 *  group ([el+0x38], kind 4 @T 0x246edc-0x246ee0, not hidden bit15 @T 0x246ee8-0x246eec, states on [+0x74]
 *  @T 0x246eee-0x246ef4, state 1 or 3 @T 0x246ef6-0x246f0c) goes to state 5 (@T 0x246f64-0x246f66), and
 *  cflUiSpriteGroup::ChangeState(5) (T @0x246cd0) plays PlayUISoundFx([sg+0x78]) when that name is non-empty
 *  (@T 0x246cf4-0x246d06). cflUiSpriteGroup::Construct (T @0x247020) copies the record's first 0x30 bytes to
 *  [sg+0x3c] (@T 0x247034), so [sg+0x68] = record+0x2c is the sound name's pool offset (-1 = none) and [sg+0x64] =
 *  record+0x28 the LINKED element's name (GetLinkedElementName T @0x242d64); [sg+0x74] = idWord bit22 (@T 0x24703e).
 *  Both names resolve in the gameui string pool = info blob + u32[info+4] ([mgr+0x14] @T 0x247054 / 0x242d72).
 *  Returns Map(linked element name -> sound name) for one parsed form (forms.js `offset` = the record start). */
export function rop6LinkedUiSounds(form, formBytes, infoBytes) {
  const out = new Map();
  if (!form || !formBytes || !infoBytes || infoBytes.length < 12) return out;
  const iv = new DataView(infoBytes.buffer, infoBytes.byteOffset, infoBytes.byteLength);
  const pool = iv.getUint32(4, true);
  const fv = new DataView(formBytes.buffer, formBytes.byteOffset, formBytes.byteLength);
  const dec = new TextDecoder();
  const cstr = (off) => {
    const at = pool + off;
    if (off < 0 || at >= infoBytes.length) return null;
    let e = at;
    while (e < infoBytes.length && infoBytes[e] !== 0) e += 1;
    return dec.decode(infoBytes.subarray(at, e));
  };
  const visit = (c) => {
    // the hidden bit is a RUNTIME test (Show() rewrites [sg+0x14]): the caller's twin hit already models visibility
    if (c.kind === 4 && c.offset + 0x30 <= formBytes.length && ((c.idWord >>> 22) & 1) === 1) {
      const sound = cstr(fv.getInt32(c.offset + 0x2c, true));
      const linked = cstr(fv.getInt32(c.offset + 0x28, true));
      if (sound && linked && !out.has(linked)) out.set(linked, sound);
    }
    for (const ch of c.children || []) visit(ch);
  };
  for (const c of form.children || []) visit(c);
  return out;
}

/** H-BD2 host verb: run the SndVol trio + apply over a controller made by
 *  createRoP6AudioController. Thin wrapper over controller.setVolumes (which
 *  see for the in-game / out-of-game legs); fails named (never silent) on a
 *  foreign controller. */
export function setRoP6Volumes(controller, vols, opts) {
  if (!controller || typeof controller.setVolumes !== 'function') {
    fail('bad-controller', 'setRoP6Volumes needs a createRoP6AudioController result');
  }
  return controller.setVolumes(vols, opts);
}

/** Refused by name (none throws at load; each cites its site). Retired this round:
 *  the byte@3/byte@5 "unread" refusals (uniform columns), the duck numeric rule
 *  (derived in ROP6_DUCK), the download-lane "network-bound" framing (nothing in
 *  pack 6 is network-bound — rounds 4/5), and record+0x12 (TryLoad @0x13d2f9 reads
 *  it but the value is the uniform constant 2). Round 9 adds four H-CF3
 *  neighbors (8 total). Round 10 ports the ForOption name form
 *  (playOptionSample) and swaps its slot for the byIndex form (still 8).
 *  What genuinely stays unproven: */
export const ROP6_AUDIO_REFUSALS = Object.freeze([
  Object.freeze({ name: 'download-lane names: 472 v<digit>.mp3 (rows in 12874..13454) + ybd32574c03.mp3 (row 8483) carry no staged file', cite: 'GetUISndData @0x192390, __InitUISndDataMap @0x192561; measured bijective row<->file (0 orphans), and 0 of the 9,201 shipped script play commands name any of them' }),
  Object.freeze({ name: 'media-object Play(loop) internals (the actual loop/one-shot implementation)', cite: 'vtable +0xc blx @0x13d45d with arg3; the loop OPERAND and the row DEFAULT are settled — the object method body is not modelled' }),
  Object.freeze({ name: 'record+0x13 runtime flag consumers (bit set by Init @0x13cea6)', cite: 'Init @0x13cea6 orr #2 / @0x13ceb3 str; runtime state bits, no shipped column feeds them (byte@7 is not copied)' }),
  Object.freeze({ name: 'PlayUISoundFx_byIndex(short) — the runtime-index UI form', cite: '@0x13e130: index*12 direct into the SET_03 rows, same stop/setvol/play verbs; no caller derived this step, so only the name form is ported' }),
  Object.freeze({ name: 'PlayUISoundFxForOption_byIndex(schar) — the runtime-index sample form', cite: '@0x13e1fc: same row layout as the name form @0x13e188 (now ported as playOptionSample); no caller derived, so only the name form is ported' }),
  Object.freeze({ name: 'talk-extras banner-show / screenrate-open sounds', cite: 'CF-small-surfaces.md H-CF3 marks both UNVERIFIED (no call site reached); the sibling @0x1be43c(1) names are cflUiForm::SetDead, not audio' }),
  Object.freeze({ name: 'talk-backlog show sound (StartBacklog tail)', cite: 'StartBacklog @0x15f624 tail site unreached per CF-small-surfaces.md §G10.1 — no name, no literal' }),
]);

