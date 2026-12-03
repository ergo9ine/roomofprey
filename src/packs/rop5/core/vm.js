/**
 * RoP5 cflScript interpreter: runs parsed `tSCP_COMMAND` blocks the way the
 * engine's script threads do (single active script, per-frame pump, waits).
 *
 * Provenance: every behaviour cites a guest vaddr in
 * `.analysis/rop5/audit/J-vm.md`. Anything not proven there throws a named
 * error here instead of guessing. Owned by P5-J; do not extend the public
 * surface without updating the J-vm record.
 */
import { parseRoP5Script } from './script.js';
import { ROP5_OPCODES } from './opcodes.js';
import { rop5SoundEventFromOpcode } from './audio.js';
import { applyRoP5Patch } from './patches/policy.js';
// [p5-AA] Z-H3 handoff (`.analysis/rop5/audit/Z-surfaces2.md` §2/§3): the
// field-object poll and the fight dead-screen runners are byte-settled
// reducers in the render lane; the interpreter DRIVES them per frame, it
// never reimplements them.
import { roP5ProcObjEventDone } from '../render/field.js';
import {
  createRoP5FlashLight,
  roP5FlashActivate,
  stepRoP5FlashLight,
  roP5FlashPollDone,
  ROP5_CLUE_REVEAL_SCALE, // [p5-S04] P5-C05 DrawClue state-2 icon scale LUT
} from '../render/field.js';
import { addRoP5FightValue, stepRoP5Fight, roP5SetDeadScreen, ROP5_QTE_OPS, rop5MinigameForOp } from './minigames/minigame.js';

const fail = (msg) => {
  throw new Error(`rop5-vm: ${msg}`);
};

/** Global var bank: 32 slots of 8 bytes embedded at cflScript+0x110. */
export const ROP5_VM_GLOBAL_SLOTS = 32;
/** Local var frame: 8 slots of 8 bytes, inherited by copy on push. */
export const ROP5_VM_LOCAL_SLOTS = 8;
/** Thread-op list capacity (InitThreadFunc memset 0x320 @0x11002f). */
export const ROP5_VM_THREAD_CAP = 200;
/** Sametime-op list capacity (memset 0x28 @0x11004f). */
export const ROP5_VM_SAMETIME_CAP = 10;
/** Done-event bits (SetDoneEvent guard @0x10c327). */
export const ROP5_VM_DONE_EVENTS = 0x400;
/** Block ids below this use control 1 when sign==0 (SelectControl). */
export const ROP5_VM_CONTROL_SPLIT_ID = 1000;
/** Boot entry: externally fired, calls 1001 (no in-corpus callers). */
export const ROP5_VM_BOOT_BLOCK = 1;
/** First scene block (24 commands, self-contained). */
export const ROP5_VM_FIRST_BLOCK = 1001;

/**
 * Opcodes the session refuses to execute, with the engine handler name from
 * round 1 (`src/game/rop5/opcodes.js` `n`). Round-1 absent ops with a proven
 * trivial body (jumps, if-rand, numeric, push/pop-local, no-op defaults)
 * ARE implemented; only ops whose effect or wait rule is unproven (or whose
 * witness bytes never shipped and whose body is non-trivial) are listed.
 * Key: opcode. Value: handler name for the refusal + the J-vm record.
 *
 * Round N (P5-N, 2026-09-22): every opcode the chapter-1 call/branch
 * closure executes is implemented (see tests/fixtures/rop5-vm/chapter1.json
 * and .analysis/rop5/audit/N-vm2.md); what remains here is either absent
 * from the corpus with an unproven body, or unreachable from the New-Game
 * entry chain (case addresses in the comments for the next round).
 */
export const ROP5_VM_UNIMPLEMENTED = Object.freeze({
  18: 'InitVars', // fill globals; absent + non-trivial loop @0x1d74fc
  19: 'CopyVars', // copy globals; absent + non-trivial loop @0x1d753c
  23: 'NumericOp', // direct NumericOperate; absent + partial reads @0x1d9122
  24: 'SetMultiTickOp', // cMultiTickCommand; absent @0x1d90f6
  25: 'SetMultiTickOp', // cMultiTickCommand; absent @0x1d90f6
  28: 'SetWaitOp', // cWaitCommand; absent @0x1d8faa
  29: 'SetField80Op', // absent @0x1d91f0
  30: 'SetField80Op', // [script+0x80] writer; absent @0x1d9064
  31: 'SetFadeOp', // cFadeCommand; absent @0x1d9050
  32: 'SetFadeOp', // cFadeCommand; absent @0x1d9050
  33: 'SetFadeOp', // cFadeCommand; absent @0x1d9050
  34: 'SetMultiTickGroupOp', // absent @0x1d9044
  40: 'CloseScriptOp', // absent @0x1d9002
  41: 'CloseScriptOp', // absent @0x1d8ff6
  43: 'TextOut', // ScriptTextOut; absent @0x1d91e4
  44: 'SetCounter', // [script+0x20] writer; absent @0x1d9158
  45: 'UpdateCounter', // absent @0x1d91c2 (body decoded, never shipped)
  46: 'StringLength', // absent @0x1d917c
  51: 'StrCopy', // string slot write; absent @0x1d8c1c
  52: 'StrCat', // absent @0x1d8be8
  53: 'StrCopy2', // absent @0x1d8b8a
  54: 'UNKNOWN_54', // unknown @0x1d8d50 (no round-1 witness)
  55: 'AllocStr', // absent @0x1d8c88
  56: 'UNKNOWN_56', // unknown @0x1d8dee (no round-1 witness)
  57: 'FreeStr', // absent @0x1d8f1a
  61: 'InitVars3', // triple var-init; absent @0x110c37
  // 155 SetClue IMPLEMENTED [p5-BA]: case @0x1122a6 (StopSkip @0x10ffb2 + tail
  // b @0x146488 AddClue), poll @0x110392 -> @0x140dd4 -> @0x17fb78 ramp model.
  // [p5-S04] P5-C05 IMPLEMENTED 156 GetClue (@0x1122e6 -> @0x17fb38; ProcClue
  // state 2 @0x17fb78), 161 AddSubsDamage (@0x112420 -> @0x140e0c), 162 EndSubs
  // (@0x11244c -> @0x149b5c), 164 ContinueInsight (@0x1124f0 -> @0x148de0).
  // 196 StartStaff IMPLEMENTED [p5-BA]: case @0x113574 tail-b @0x14992c (no
  // StopSkip); arms [ev+0x1f8], spawns SET_38 rows @0x141648, THREAD parks on
  // tbh arm @0x11041c -> @0x14163c ([0x1f8]^1); the roll clears the byte
  // @0x1497c6 when it ends (staff.js draws it).
  // 239-245 minigame launchers IMPLEMENTED [p5-S01] P5-C06: shared case
  // @0x113580 (239/240/241/242/244) + keypad case @0x11361e + dial case
  // @0x113676 (StopSkip + SetDeadAllEventUiForm(-1) + ::Run); THREAD parks on
  // tbh @0x11044e-72 -> per-game ::Proc; verdicts fire b3=0 (ADD). The
  // per-game controller registry lives in render/rop5/minigame.js (G-MG).
  // 247 ActivateFlashLight IMPLEMENTED [p5-CA]: case @0x113728 (`ldrsb r1,[r0,#8]`
  // + tail `b.w #0x10d4b4` cSlmEngineController::ActivateFlashLight -> the effect
  // method @0x117818). THREAD op; the poll @0x110478 -> `b.w #0x117355`
  // ProcForScriptEvent ends on the idle Dummy state (roP5FlashPollDone), the
  // transition states 2/3 ramp the radius (field.js). The pixel model is
  // P5-AB/P5-BB's flashlight lane (R7 §1c, BB §7 56-frame proof).
  259: 'GetSwitchExtraNet', // GetSwitchExtra predicate @0x11073c; not chapter-1
});

/** Wait kinds the session can park on, with their release verbs. */
export const ROP5_VM_WAITS = Object.freeze({
  text: 'advanceText', // 65/66 ProcPrint @0x13e9b4
  printbox: 'resolvePrintBox', // 69 ProcPrintBox @0x14729c
  printpopup: 'resolvePrintPopup', // 71 [ev+0x48]^1 @0x1102cc
  popup: 'closePopup', // 109-113/204 ProcShowPopup @0x13fcd6
  choice: 'answerChoice', // 105 ProcSelectShow @0x140650
  'delay-frames': null, // 125 ProcDelay @0x13e9d8 (tick-driven)
  'delay-ms': null, // 126 ProcDelayMilliSecond @0x13f568 (tick-driven)
  mono: 'resolveMonoFade', // 72-74 ProcMonoFade @0x13f198
  mapname: 'resolveMapName', // 79 ProcMapName @0x147b18 via tbh @0x1102e4
  field: 'resolveField', // 84-87/89/94 procEvent @0x10d2f4
  obj: 'resolveObj', // 127-129 procObjEvent @0x10d35a
  camera: 'resolveCamera', // 90/91 ProcCameraFocus @0x10d454
  fadestate: 'resolveFadeState', // 165-169 ProcFadeState @0x13fec4
  bgeffect: 'resolveBGEffect', // 170/174/175/183-185 ProcBGEffect @0x10d62e
  focusline: 'resolveFocusLine', // 171 ProcEffect_FocusLine @0x11f2a4
  effect: 'resolveEffect', // 177/178/179/181 ProcEffect_* @0x1103e4+
  effdelay: 'notifyEffCutEnd', // 195 ProcEffDelay @0x1411cc
  subfield: 'resolveSubField', // 250/251 ProcShow/HideSubField
  inquiry: 'resolveInquiry', // 154 [ev+0x163]^1 @0x110386
  voice: 'resolveVoice', // 99 ProcEventVoiceSound @0x10ec7a
  cutin: 'resolveCutIn', // 197-200 ProcCutIn @0x1418d4
  closeup: 'resolveCloseup', // 201 ProcCloseup @0x141e18
  network: 'resolveNet', // 83/119/121/208/258 [eng+0x36d] @0x1104ca
  switch: 'resolveSwitch', // 117/118/210 [eng+0x36d] @0x1104ca
  // Round N (P5-N): the chapter-1 parks (tbh @0x11013e entries proven 2026-09-22).
  qte: 'resolveQTE', // 140-143/145/146 QTE singleton proc @0x140010 -> @0x11dedc
  'inq-open': 'resolveInquiryOpen', // 150 [ev+0x15f]^1 @0x11036e/@0x140c64
  'inq-ans': 'resolveInquiryAns', // 152 [ev+0x161]^1 @0x110376/@0x140c76
  subs: 'resolveSubs', // 158-160/162 subs form 0x22 state @0x11039a/@0x140e38
  // [p5-S04] P5-C05: op161's 8-poll damage countdown ([ev+0x183] -1/poll,
  // done <= 0) — a self-polling park like the fight countdown.
  'subs-damage': 'resolveSubsDamage', // 161 ProcSubsDamage @0x1103a2 -> @0x140e5c
  insight: 'resolveInsight', // 163/164 [ev+0x184]^1 @0x1103aa/@0x140ea0
  bigoal: 'resolveBigGoal', // 235/236/238 [ev+0xcd]^1 @0x110434/@0x13fccc
  retry: 'resolveGameOverRetry', // 255 [ev+0x23c]!=0 @0x1104ba
  timeup: 'resolvePopupTimeUp', // 256 [ev+0x248]!=0 @0x1104c2/@0x14259c
  // Round Q (P5-Q): Chapter 1-2 progression parks
  fight: 'resolveFight', // 148 StartFight poll @0x110366 -> @0x140a90
  'inq-damage': 'resolveInquiryDamage', // 153 SetInquiryDamage poll @0x11037e -> [ev+0x162]^1
  deadscreen: 'resolveDeadScreen', // 186 SetDeadScreen poll @0x1103d0 -> [ev+0x215]^1
  // [p5-BA] P5-BA: op155 SetClue parks on the GameEvSpClue alpha ramp
  // (poll arm @0x110392 -> @0x140dd4 -> @0x17fb78): +5/frame clamped 50
  // (@0x17fb8a-@0x17fb9e), done at the clamp (@0x17fba8 `movs r0,r5` state==1).
  clue: 'resolveClue', // 155 + 156 (ProcClue @0x110392 -> @0x140dd4 -> @0x17fb78)
  staff: 'resolveStaff', // 196 StartStaff poll @0x11041c -> [ev+0x1f8]^1 @0x14163c
  // [p5-CA] op247 flashlight: proc @0x117355 (poll tbh idx 182 -> @0x110478)
  // ends on the idle Dummy state; the transition ramps in the DRAW (@0x1173ac).
  flashlight: 'resolveFlashLight', // 247 [inst+0x1c] state 0/1 idle @0x117355
  // [p5-S01] P5-C06: the seven minigame parks (tbh @0x11044e-72 -> per-game
  // ::Proc = instance-null check; the resolve verb clears the busy bit and,
  // when the verdict lands, fires the result id band-relative, b3=0).
  'minigame-lockpick': 'resolveMinigameLockpick', // 239 ::Proc @0x164acc
  'minigame-jigsow': 'resolveMinigameJigsow', // 240 ::Proc @0x1631fc
  'minigame-montage': 'resolveMinigameMontage', // 241 ::Proc @0x165a8c
  'minigame-scratch': 'resolveMinigameScratch', // 242 ::Proc @0x167bf4
  'minigame-keypad': 'resolveMinigameKeypad', // 243 ::Proc @0x163f74
  'minigame-roll-number-lock': 'resolveMinigameRollNumberLock', // 244 ::Proc @0x1673ec
  'minigame-dial-lock': 'resolveMinigameDialLock', // 245 ::Proc @0x1620f8
});

/**
 * Host query seam. Every method the engine routes to GameSwitch / Item /
 * ServerData / cursor / save-manager state. Defaults throw
 * `unknown-game-query:<name>`; tests and P5-I inject answers. No method may
 * guess: the engine reads live game state the scripts never carry.
 * [p5-DA] The GameSwitch members are LOCAL save state, not server state —
 * `GetSwitchEvent` is `_ZN10GameSwitch14GetSwitchEventEi`, the scripts write
 * it (op205 -> `SetSwitchEvent` @0x11a038) and the save codec persists the
 * whole table (D-payload `m2` lane = memcpy GS+0x32, 1251 B @0x18a1fa).
 * `createRoP5GameSwitch` (below) is the byte-faithful model the host wires
 * these four seam names to: getSwitchEvent / setSwitchEvent /
 * getSelectPrecheck / checkCursor.
 */
export const ROP5_VM_GAME_QUERIES = Object.freeze([
  'getMainCharacter', // 211 (int)
  'getSwitchCollData', // 212-215/218 (kind, arg) -> int
  'setSwitchCollData', // 109-112 -> GameSwitch::SetSwitchCollData @0x11c4a0
  'setSwitchCollLock', // 108 -> GameSwitch::SetSwitchCollLock @0x11a7c0
  'getSwitchClearChapter', // 217 (arg) -> int
  'checkCursor', // 219/220 (arg) -> cGameScript::CheckCursor @0x110868 (gClItem @0x2b6a88, GOT slot 0x2b491c; fresh CheckCursor(-1)=1)
  'isHaveItemIdx', // 222 (arg) -> Item::IsHaveItemIdx @0x11c9fc
  'insertItem', // 113/114 -> Item::InsertItem @0x11cbae (gClItem @0x2b6a88)
  'removeItemIdx', // 115 -> Item::RemoveItemIdx @0x11cbfa
  'useSpecificItem', // 246 -> Item::UseSpecificItem(int) @0x11ca16
  'getSwitchExtra', // 223/226 (a, b) -> int
  'getSwitchEvent', // 216/220/221 (arg) -> int — GameSwitch+0x32 bit table (p5-DA)
  'setSwitchEvent', // 205 (id, i8 val) -> GameSwitch.SetSwitchEvent @0x11a038 (p5-DA write leg)
  'getMainCharacter', // 211 read: GameSwitch s8 @+0x26 @0x11a800
  'setMainCharacter', // 203 write: GameSwitch.SetMainCharacter @0x11a7fa (p5-DA write leg)
  'getSelectPrecheck', // 221 -> { a, b } — gClItem @0x2b6a88 (GOT slot 0x2b491c = 0x2b5cf8 + 0xffffec24)
  // +0x4c/+0x4f/+0x50 gate-read @0x113150-64; fresh answer is { a: 0xffff, b: -1 }
  'isItemCursorState', // 224 gate -> cGameInGameState::IsItemCursorState @0x14f1cc (gClItem +0x4e/+0x4f; fresh 0)
  'getItemCursor', // 224 match value -> gClItem s16@+0x4c (@0x11323e; fresh -1)
  'readMgrByte', // 225 (offset 0x2c1b0) -> s8
  'getLoadingGuard', // 119/121 predicate + 227 ([guard+0x27])
  'isFormType1Open', // RunEventScript deferral @0x150eb0
  'isInquiryFormOpen', // op154 CloseInquiry gate @0x1494b6
  // Round N (P5-N): the goal-family reads/writes (ops 236/238, the @0x11069a
  // thread predicate) + the talk-char BefMot table. Host owns GameSwitch /
  // GameUtilUserData / GameUtilXls (SET_08 goals, SET_20 TALK_MOTION); the
  // VM never guesses them. getGoalRow folds GetXlsCount(8) @0x18d454:
  // { withinRange: idx<=count, active: s16[row+4], startShown: s16[row+0xa] }.
  'getSwitchGoalIdx', // 236 (s16 GameSwitch+0x1e)
  'getSwitchGoalShown', // 236 (idx) -> int (@0x11a654 GetSwitchGoalShow)
  'setSwitchGoalShown', // 236 (idx) (@0x11a540 SetSwitchGoalShow idx,1)
  'getGoalRow', // 236/238 predicate (idx) -> {withinRange, active, startShown}
  'setSwitchGoalState', // 238 (idx, mode=2) (@0x11a560 SetSwitchGoalState)
  'getSwitchNetGuard', // 238 gate (GameSwitch+0x27, u8; 0 = open)
  'startBigGoalIdx', // 236/235 tail (@0x11b7b8 UserData.StartBigGoalIdx)
  'getTalkCharBefMotData', // 135/137 flag=1 action (@0x18d4ac, TALK_MOTION)
  // [p5-S03] P5-C20: SetTimerMotion @0x150090 reads SET_40 s16@+0x94 (set)
  // and s8@+0x96 (action) through GameUtilXls — a host table read, like
  // getGoalRow. Returns { set, action }.
  'getTimerMotionArt', // StartTimer/PauseTimer SetTimerMotion leg
  // [p5-S04] P5-C05: StartClue @0x17facc-e0 reads SET_25 [xls+0x50]+row*24,
  // sxtb(ldrh +2) = the row's slot count (a host table read).
  'getClueSlotCount',
]);

const throwingGameState = () => {
  const o = {};
  for (const name of ROP5_VM_GAME_QUERIES) {
    o[name] = () => fail(`unknown-game-query:${name}`);
  }
  return o;
};

/**
 * [p5-DA] GameSwitch — the LOCAL save/flag store, settled from the bytes.
 *
 * Lifetime: a process singleton — `GetInstance` @0x11becd (`operator new`
 * arg 0x2c1d0 from the literal @0x11bf00, ctor `GameSwitch::GameSwitch`
 * @0x11bca8, store to the sInstance global @0x11bee4), `FreeInstance`
 * @0x11cf5. Fresh game/load init is `InitSaveDGameData` @0x119d38:
 *   +0x2c..+0x31 = 0xff (6 B, @0x119d70-74);
 *   EVENT BITS  +0x32, 0x4e3 = 1251 bytes = 10,008 bits, memset 0
 *               (@0x119d7a-82);
 *   MAP-FIRST   +0x515 (0x510+5), 0x3f = 63 bytes, memset 0
 *               (@0x119d86-90, SetMapFirstSettingSwitch @0x11a05e);
 *   MAP-BACK    +0x24a68 (0x24800+0x268), 0x7d0 = 500 x i32, fill 0xff
 *               (= -1, @0x119e12-20; SetSwitchMapBackScpIdx @0x11a43c).
 * Accessors: `GetSwitchEvent(int)` @0x11a054 tail-calls
 * `GetBitSwitch(this+0x32)` @0x119bd8 — byte (id >> 3), bit (id & 7);
 * `SetSwitchEvent(int, i8)` @0x11a038 normalizes the value (it le #0 /
 * it gt #1 @0x11a040-48: bit = value > 0) and tail-calls `SetBitSwitch`
 * @0x119c04 (sets iff == 1). Script side: op205 @0x112c88 writes (id =
 * sxth(@4.0 ? var : u16@8), val = s8@10); op216 @0x11300c ANDs 7 reads
 * (each `-1` skipped @0x113042-44, first 0 breaks @0x113054-56);
 * op220 @0x113081 gates on `cGameScript::CheckCursor` @0x110868 then ANDs
 * 6; op221 @0x113123 prechecks the cursor/select triple then ANDs 4.
 * Persistence: `SaveDataType`'s D payload memcpy-lists the live event table
 * verbatim (save.js field `m2`: 'GS+0x32 @0x18a1fa', 1251 B) — the flag
 * store IS the save store. Offsets +0x4c/+0x4e/+0x4f/+0x50 (CheckCursor
 * match/state reads @0x11089a/@0x14f1d4-0xe0; op221 precheck @0x113150-64)
 * ride the Item singleton `gClItem` @0x2b6a88 (GOT slot 0x2b491c = 0x2b5cf8 +
 * 0xffffec24), modelled by `createRoP5Item` below.
 */
export const ROP5_GAME_SWITCH = Object.freeze({
  size: 0x2c1d0, // operator new arg, literal @0x11bf00 (lit @0x11bed8 + 0x20)
  eventBase: 0x32,
  eventBytes: 0x4e3, // memset size @0x119d7e
  eventBits: 0x4e3 * 8, // 10,008
  mapFirstBase: 0x515,
  mapFirstBytes: 0x3f,
   mapBackBase: 0x24a68,
   mapBackCount: 500,
   mapBackInit: -1, // 0xff fill @0x119e16
   // [p5-HA] GD-H3 EXTRA table (the fifth GameSwitch-vs-ServerData mislabel).
   // `GameSwitch::GetSwitchExtra(int kind, short idx)` @0x11ae6d verified bytes:
   //   @0x11ae6c uxtb r3,r1; cmp #3; bhi fail   -> kind 0..3
   //   @0x11ae72 uxth r3,r2; cmp #0xc7; bhi fail -> idx 0..199
   //   @0x11ae78 mov.w r3,#0x3fc; mla r1,r3,r1,r0; add #0x25800; add #0x1cc
   //             -> addr = this + 0x259cc + kind*0x3fc
   //   @0x11ae88 tail `b.w Get2BitSwitch @0x119c54` (the 2-bit FLSecureVal<s8> reader)
   //   @0x11ae8c fail arm `mov.w r0,#-1; bx lr`  -> out-of-range returns -1
   // The EXTRA window @0x259cc..@0x269bc is 4 x 0x3fc and ends EXACTLY where the
   // collection bits (@+0x269bc, AC §) begin: the same GameSwitch alloc
   // (0x2c1d0 @0x11becd), i.e. LOCAL save state, NOT ServerData.
   extraBase: 0x259cc,
   extraStride: 0x3fc, // 0x269bc - 0x259cc == 4*0x3fc (the window is tight)
   extraKinds: 4,
   extraCount: 200, // idx 0..199 (0xc7 @0x11ae74)
   extraNewRead: 0x25946, // K k1 (Set/GetSwitchExtraNewRead @0x11b3e4 / @0x11b41e: +0x25800+0x146)
   collBase: 0x269bc,
   collStride: 0x139c,
   collRecords: 251,
   collValueOff: 0x10,
   collKinds: 4,
   collCount: 1000,
   collLock: 0x25728,
   collCate: 0x25729,
   collNewRead: 0x25527,
   collNewReadStride: 0x7e,
   collLastAddKind: 0x25720,
   collLastAdd: 0x25736,
   collCounter: 0x257c6,
   collMaxSubFolder: Object.freeze([9, 18, 10, 4]), // GetMaxSubFolderCnt table @0x27ccf4
   // Select history (D m4 @+0x257ce & K k10 @+0x2588a; 500 kinds x 3 answers = 1500 bits = 188 B,
   // GetIndexSwitchSelect @0x11b06c, SetSwitchSelectCur @0x11b138, SetSwitchSelectBef @0x11b0cc).
   selectCurBase: 0x257ce,
   selectBefBase: 0x2588a,
   selectBytes: 188,
   selectKinds: 500,
   // Profile NewRead bits (K k2 @+0x259af, 26 B, fresh 0xff; SetSwitchProfileNewRead @0x11b2c0,
   // GetSwitchProfileNewRead @0x11b2f0, cleared by cGameProfileMenu::~cGameProfileMenu @0x16d85e).
   profileNewReadBase: 0x259af,
   profileNewReadBytes: 26,
   profileCount: 42, // SET_36.count = 42
   // Tutorial bit table (GS+0x2c1b1, 13 B = 100 bits 0..99; op252 @0x113892 -> SetTutorialSwitch
   // @0x11a6e4, GetTutorialSwitch @0x11a670, CheckAndSetCurTutorial @0x11a6b0, AvailableTouchForTuto @0x11a750).
   tutoBase: 0x2c1b1,
   tutoBytes: 13,
   tutoCount: 100,
 });

function rop5PercentGain(openPerChapter, kind, chap, patchPolicy = null) {
  let g = 0;
  let t = 0;
  if (kind !== -1 && applyRoP5Patch(patchPolicy, 'ROP5-B02', 'vm.percentGain', { kind, chap })) {
    const o = openPerChapter(kind, chap);
    g = o.gained & 0xffff;
    t = o.total & 0xffff;
  } else {
    const ip = kind === -1 ? 4 : 1;
    const useR4 = kind === -1 && applyRoP5Patch(patchPolicy, 'ROP5-B02', 'vm.percentGainAll', { chap });
    for (let r4 = 0; r4 < ip; r4 += 1) {
      if (kind === -1 || kind === s8(r4)) {
        const o = openPerChapter(useR4 ? r4 : kind, chap);
        g = (g + o.gained) & 0xffff;
        t = (t + o.total) & 0xffff;
      }
    }
  }
  if (s16(t) === 0 || g === 0) return 0;
  const p = Math.trunc((s16(g) * 100) / s16(t)) & 0xffff;
  return s16(p) === 0 && s16(g) > 0 ? 1 : s16(p);
}

/** Byte-faithful GameSwitch flag store (host state; survives script threads). */
export function createRoP5GameSwitch({ collSheets = null, isSmallUi = null } = {}) {
  const gsPatchPolicy = arguments[0]?.patchPolicy ?? null;
  const {
    eventBase, eventBytes, eventBits, mapBackCount, mapBackInit,
    extraKinds, extraCount, selectBytes, selectKinds, profileNewReadBytes, profileCount,
    tutoBytes, tutoCount,
  } = ROP5_GAME_SWITCH;
  const bytes = new Uint8Array(eventBytes); // fresh memset 0 @0x119d7a
  const mapBack = Int32Array.from({ length: mapBackCount }, () => mapBackInit); // @0x119e12
  // [p5-HA] GD-H3: the EXTRA store — 4 kinds x 200 idx words, the GameSwitch
  // window @0x259cc + kind*0x3fc (layout proven @0x11ae6d above). Fresh 0 (the
  // window is not in the @0x119d38 memset list, so an unset switch reads 0);
  // `GetSwitchExtra` returns the word in range and -1 out of range (@0x11ae8c).
  const extra = new Int32Array(extraKinds * extraCount);
  const extraNewRead = new Uint8Array(4 * 26).fill(0xff); // @0x119e60-64 (GS+0x25946, 4 kinds * 0x1a)
  const profileNewRead = new Uint8Array(profileNewReadBytes).fill(0xff); // @0x119e7c (GS+0x259af, K k2)
  const selectCur = new Uint8Array(selectBytes); // @0x119da4 (GS+0x257ce, D m4)
  const selectBef = new Uint8Array(selectBytes); // @0x119ed8 (GS+0x2588a, K k10)
  const tuto = new Uint8Array(tutoBytes); // @0x119df8 (GS+0x2c1b1, 100 bits)
  let curTutorial = -1; // Tutorial::SetTutorialIdx @0x121c30
  const smallUiNow = () => (typeof isSmallUi === 'function' ? Boolean(isSmallUi()) : false);
  const remapTutoIdx = (idx) => (idx === 6 && smallUiNow() ? 7 : idx); // IsUseSmallUi @0x18135a
  const selectIndex = (kind, sel) => { // GetIndexSwitchSelect @0x11b06c
    if (!Number.isInteger(kind) || !Number.isInteger(sel)) return -1;
    const k = kind & 0xffff;
    if (k >= selectKinds || sel < 0 || sel > 2) return -1;
    return 3 * k + sel;
  };
  const coll = new Uint8Array(4 * 251); // FLSecureVal value bytes; InitGameSwitchValue @0x11be22 -> 0
  const collLock = new Uint8Array(1); // @0x119eaa
  const collCate = new Uint8Array(12); // @0x119eb0
  const collNewRead = new Uint8Array(504).fill(0xff); // @0x119ea0
  const lastAddKind = new Int16Array(4).fill(-1); // @0x119e92
  const lastAdd = new Int16Array(72); // @0x119ebc
  const collCounter = new Int16Array(4); // @0x119ecc
  const sheets = () => collSheets ?? fail('rop5-coll-sheets-unbound');
  const getBit = (arr, base, id) => { // GetBitSwitch @0x119bd8 (C division)
    const q = Math.trunc(id / 8);
    const r = id % 8;
    const b = s8(arr[base + q] ?? 0);
    return r < 0 ? (b < 0 ? 1 : 0) : (b >> r) & 1;
  };
  const setBit = (arr, base, id, val) => { // SetBitSwitch @0x119c04 (negative id: lsl by 255 -> no-op)
    const q = Math.trunc(id / 8);
    const r = id % 8;
    if (r < 0) return;
    const m = 1 << r;
    arr[base + q] = val === 1 ? (arr[base + q] | m) : (arr[base + q] & ~m);
  };
  const cell = (k, i) => (s8(coll[k * 251 + Math.trunc(i / 4)]) >> ((3 - (i % 4)) * 2)) & 3; // @0x119c54
  const setCell = (k, i, v) => { // Set2BitSwitch @0x11bf80
    const at = k * 251 + Math.trunc(i / 4);
    const r = i % 4;
    coll[at] = ((coll[at] & ~(0xc0 >> (r * 2))) | ((v << ((3 - r) * 2)) & 0xff)) & 0xff;
  };
  const oob = (kind, idx) => (kind & 0xff) > 3 || (idx & 0xffff) >= 1000;
  const excelCnt = (kind) => ((kind & 0xff) > 3 ? -1 : sheets().count(s8(kind))); // @0x11a8cc
  const allCollCount = (kind) => { // @0x11a9b8
    if (kind === -1) return [0, 1, 2, 3].reduce((a, k) => a + sheets().count(k), 0);
    return (kind >>> 0) > 3 ? 0 : sheets().count(kind);
  };
  const openPerChapter = (kind, chap) => { // GetOpenCollDataPerChapter @0x11aa80
    let gained = 0;
    let total = 0;
    const loops = kind !== -1 ? 1 : 4;
    for (let r7 = 0; r7 < loops; r7 += 1) {
      const k = loops === 1 ? s16(kind) : r7;
      const n = s16(allCollCount(s8(k)) & 0xffff);
      for (let r5 = 0; r5 < n; r5 += 1) {
        if ((k & 0xffff) > 3) continue;
        const c = s8(sheets().chapter(k, r5));
        if (c < 0 || (chap !== -1 && c !== chap)) continue;
        total = s16(total + 1);
        if (cell(k, r5) > 0) gained = s16(gained + 1);
      }
    }
    return { gained, total };
  };
  const percentGain = (kind, chap, opts = null) => rop5PercentGain(
    openPerChapter, kind, chap, opts?.patchPolicy ?? gsPatchPolicy,
  );
  // Documented fresh scalars outside the event window: +0x26 MAIN CHARACTER
  // (`GetMainCharacter` s8 @0x11a800 / `SetMainCharacter` @0x11a7fa) is
  // seeded 0xff by InitSaveDGameData (@0x119d68, r3 = 0xffff) -> fresh s8 -1.
  const scalars = new Map([[0x26, 0xff]]);
  const inTable = (id) => Number.isInteger(id) && id >= 0 && id < eventBits;
  return {
    getSwitchByte(off) {
      if (off >= eventBase && off < eventBase + eventBytes) return bytes[off - eventBase];
      return scalars.get(off) ?? 0;
    },
    getMainCharacter() { // @0x11a800: ldrsb [this,#0x26]
      return s8(scalars.get(0x26) ?? 0xff);
    },
    setMainCharacter(v) { // @0x11a7fa: strb r1,[r0,#0x26] (op203's u16 & 0xff)
      scalars.set(0x26, v & 0xff);
    },
    getSwitchEvent(id) { // @0x11a054 -> @0x119bd8
      if (!inTable(id)) fail(`rop5-switchevent-id-oob:${String(id)}`);
      return (bytes[id >> 3] >>> (id & 7)) & 1;
    },
    setSwitchEvent(id, value) { // @0x11a038 (bit = value > 0) -> @0x119c04
      if (!inTable(id)) fail(`rop5-switchevent-id-oob:${String(id)}`);
      const bit = value > 0 ? 1 : 0; // @0x11a040-48
      const i = id >> 3;
      const m = 1 << (id & 7);
      bytes[i] = bit ? bytes[i] | m : bytes[i] & ~m;
      return bit;
    },
    setSwitchMapBackScpIdx(idx, value) { // @0x11a43c -> Set4ByteSwitch @0x119cd4
      if (!Number.isInteger(idx) || idx < 0 || idx >= mapBackCount) return false;
      mapBack[idx] = value | 0;
      return true;
    },
    getSwitchMapBackScpIdx(idx) { // @0x11a454 -> Get4ByteSwitch @0x119cc0
      if (!Number.isInteger(idx) || idx < 0 || idx >= mapBackCount) return mapBackInit;
      return mapBack[idx];
    },
    // [p5-HA] GD-H3 `GameSwitch::GetSwitchExtra(int kind, short idx)` @0x11ae6d
    // (verified bytes above): kind 0..3, idx 0..199, else -1. The op223/226
    // reads (vm.js runGameCase3) route here; op117/118/209/210 writers
    // (`SetSwitchExtra` @0x11bffc) go through `setSwitchExtra`.
    getSwitchExtra(kind, idx) {
      if (!Number.isInteger(kind) || kind < 0 || kind > 3) return -1; // @0x11ae6c
      if (!Number.isInteger(idx) || idx < 0 || idx > 0xc7) return -1; // @0x11ae72
      return extra[kind * extraCount + idx] | 0;
    },
    setSwitchExtra(kind, idx, value) { // @0x11bffc bounds + Set2BitSwitch @0x11bf80
      if (!Number.isInteger(kind) || kind < 0 || kind > 3) return false;
      if (!Number.isInteger(idx) || idx < 0 || idx > 0xc7) return false;
      extra[kind * extraCount + idx] = value | 0;
      return true;
    },
    getSwitchExtraNewRead(kind, idx) { // @0x11b3fc
      if ((kind & 0xff) > 3 || (idx & 0xffff) > 0xc7) return 0;
      return getBit(extraNewRead, 26 * s8(kind), s16(idx)) === 1 ? 1 : 0;
    },
    setSwitchExtraNewRead(kind, idx, b) { // @0x11b3c0
      if ((kind & 0xff) > 3 || (idx & 0xffff) > 0xc7) return;
      setBit(extraNewRead, 26 * s8(kind), s16(idx), s8(b));
    },
    setExtraSwitchServerToClient(kind, idx, val) { // @0x11c454 (ExtraList reply)
      if (!Number.isInteger(kind) || kind < 0 || kind > 3) return;
      if (!Number.isInteger(idx) || idx < 0 || idx > 0xc7) return;
      this.setSwitchExtra(kind, idx, val === 1 ? (this.getSwitchExtraNewRead(kind, idx) === 0 ? 2 : 1) : 0);
    },
    getSwitchCollData(kind, idx) { return oob(kind, idx) ? -1 : cell(s8(kind), s16(idx)); }, // @0x11a990
    getSwitchCollLock(kind) { return (kind & 0xff) > 3 ? -1 : getBit(collLock, 0, s8(kind)); }, // @0x11a7e0
    setSwitchCollLock(kind, val) { if ((kind & 0xff) <= 3) setBit(collLock, 0, s8(kind), s8(val)); }, // @0x11a7c0
    getSwitchCollCate(kind, cate) { // @0x11a91c
      if ((kind & 0xff) > 3 || ROP5_GAME_SWITCH.collMaxSubFolder[kind] <= cate) return -1;
      return getBit(collCate, 3 * kind, cate);
    },
    setSwitchCollCate(kind, cate, val) { // @0x11a954
      if ((kind & 0xff) > 3 || ROP5_GAME_SWITCH.collMaxSubFolder[kind] <= cate) return;
      setBit(collCate, 3 * kind, cate, val);
    },
    getSwitchCollNewRead(kind, idx) { // @0x11b370
      if (oob(kind, idx) || excelCnt(kind) <= s16(idx)) return 0;
      return getBit(collNewRead, 0x7e * s8(kind), s16(idx)) === 1 ? 1 : 0;
    },
    setSwitchCollNewRead(kind, idx, b) { // @0x11b32c
      if (oob(kind, idx) || excelCnt(kind) <= s16(idx)) return;
      setBit(collNewRead, 0x7e * s8(kind), s16(idx), s8(b));
    },
    getLastAddCollIdx(kind) { return (kind & 0xff) > 3 ? -1 : lastAddKind[kind]; }, // @0x11ad58
    getSwitchCollExcelDataCnt: excelCnt,
    getAllCollCount: allCollCount,
    getOpenCollDataPerChapter: openPerChapter,
    getPercentGainCollByChap: percentGain,
    setCollSwitchServerToClient(kind, idx, val) { // @0x11c684 (CollectionList reply)
      if (oob(kind, idx)) return;
      setCell(s8(kind), s16(idx), val === 1 ? (this.getSwitchCollNewRead(kind, idx) === 0 ? 2 : 1) : 0);
    },
    /** SetSwitchCollData @0x11c4a0. Returns how GameScript_ExtraPopCB fires: 'now' (synchronously), 'none'
     *  (never: idx >= Excel count, or flag 0), 'extra' (SetSwitchExtra(1, kind+0x21) took it -> the extra
     *  popup's end). The caller pushes `journal` to ServerData (AddCollDataList @0x11c5de) and queues `extra`. */
    setSwitchCollData(kind, idx, val, flag = true) {
      const k = s8(kind);
      const i = s16(idx);
      let r3;
      let cur = 0;
      if (oob(kind, idx)) r3 = 1;
      else { cur = cell(k, i); r3 = cur > 0 && val === 1 ? 1 : 0; } // @0x11c4cc-e6
      const base = { wrote: false, firstGain: false, journal: null, extra: null, cell: oob(kind, idx) ? -1 : cur };
      if (flag && r3) return Object.freeze({ ...base, cb: 'now' }); // @0x11c4ec-f8 -> cb(p) @0x11c668
      if (oob(kind, idx)) fail(`rop5-coll-oob-write:${kind}:${idx}`); // flag-0 OOB writes through natively; no shipped caller
      setCell(k, i, val);
      if (val === 2) this.setSwitchCollNewRead(k, i, 0); // @0x11c514-22
      if (excelCnt(k) <= i) return Object.freeze({ ...base, wrote: true, cell: val, cb: 'none' }); // @0x11c52e: no callback
      const cate = s8(sheets().cate(k, i)); // row byte +0 @0x11c540-7a
      this.setSwitchCollCate(k, cate, 1); // @0x11c58e
      let journal = null;
      let firstGain = false;
      if ((cur & 0xff) === 0 && val > 0) { // @0x11c592-a8
        firstGain = true;
        if (collCounter[k] === 0) setBit(collLock, 0, k, 1); // SetSwitchCollLock @0x11c5c4
        collCounter[k] = collCounter[k] + 1; // @0x11c5d0-d4
        journal = Object.freeze([k, i]); // AddCollDataList @0x11c5de
      }
      let extra = null;
      if (val === 1 && s8(cur) !== 1) { // @0x11c5e2-fe
        lastAdd[18 * k + cate] = i; // @0x11c620
        lastAddKind[k] = i; // @0x11c624
        if (percentGain(k, -1) === 100 && this.getSwitchExtra(1, k + 0x21) === 0) { // @0x11c628-3c
          this.setSwitchExtra(1, k + 0x21, 1); // SetSwitchExtra(1, k+33, 1, b1=1, b2=0) @0x11c654 writes EXTRA(1,k+33)
          extra = Object.freeze({ kind: 1, idx: k + 0x21, sound: 0x6e }); // AddExtraPopup + PlayUISoundFx(0x6e) @0x11c112-120
        }
      }
      return Object.freeze({
        wrote: true,
        firstGain,
        journal,
        extra,
        cell: val,
        cb: extra ? 'extra' : (flag ? 'now' : 'none'),
      });
    },
    /** K record spans (SfA/3: k4 lastAddKind, k5 lock, k6 newread, k7 cate, k8 lastAdd, k9 counter) for S08.
     *  Shapes follow save.js ROP5_SAVE_FIELDS exactly: k5 is kind 'u8' (a scalar byte, save.js:201),
     *  k4/k6/k7/k8/k9 are kind 'bytes' (byte arrays). */
    collKSpans() {
      const le16 = (a) => {
        const dv = new DataView(new ArrayBuffer(a.length * 2));
        a.forEach((v, j) => dv.setInt16(j * 2, v, true));
        return Array.from(new Uint8Array(dv.buffer));
      };
      return Object.freeze({
        k4: le16(lastAddKind),
        k5: collLock[0],
        k6: Array.from(collNewRead),
        k7: Array.from(collCate),
        k8: le16(lastAdd),
        k9: le16(collCounter),
      });
    },
    restoreCollKSpans(sp) { // inverse of collKSpans; null on success, else a named refusal (never a throw)
      const isByte = (b) => Number.isInteger(b) && b >= 0 && b <= 255;
      if (!isByte(sp?.k5)) return 'coll-k-span-k5'; // the 'u8' lane: a scalar, never [b]
      const want = { k4: 8, k6: 504, k7: 12, k8: 144, k9: 8 };
      for (const [key, n] of Object.entries(want)) {
        const v = sp?.[key];
        if (!Array.isArray(v) || v.length !== n || !v.every(isByte)) return `coll-k-span-${key}`;
      }
      const rd16 = (bytes, out) => {
        const dv = new DataView(Uint8Array.from(bytes).buffer);
        for (let j = 0; j < out.length; j += 1) out[j] = dv.getInt16(j * 2, true);
      };
      rd16(sp.k4, lastAddKind);
      collLock[0] = sp.k5;
      collNewRead.set(sp.k6);
      collCate.set(sp.k7);
      rd16(sp.k8, lastAdd);
      rd16(sp.k9, collCounter);
      return null;
    },
    /** [p5-S08] K k1 = the EXTRA newread bits (GS+0x25946, 4 kinds x 0x1a): SaveKGameData @0x189bfc, LoadKGameData @0x189d0e. */
    extraNewReadKSpan() { return Array.from(extraNewRead); },
    restoreExtraNewReadKSpan(bytes) { // null on success, else a named refusal (never a throw)
      if (!Array.isArray(bytes) || bytes.length !== 104
        || !bytes.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return 'coll-k-span-k1';
      extraNewRead.set(bytes);
      return null;
    },
    /** [p5-S08] InitSaveKGameData @0x119e5c for the K tables this store owns (k1, k2, k4..k10): LoadKGameData's flag-0 /
     *  no-file leg (InitKGameData @0x189cdc). Collection CELLS (GS+0x269bc) are not K and stay. */
    initSaveKGameData() {
      extraNewRead.fill(0xff); // memset 0x68 @0x119e6e
      profileNewRead.fill(0xff); // memset 0x1a @0x119e7c (K k2)
      lastAddKind.fill(-1); // memset 8 x 0xff @0x119e92
      collLock[0] = 0; // @0x119eaa
      collNewRead.fill(0xff); // memset 0x1f8 @0x119ea0
      collCate.fill(0); // @0x119eb0
      lastAdd.fill(0); // @0x119ebc
      collCounter.fill(0); // @0x119ecc
      selectBef.fill(0); // memset 0xbc @0x119ed8 (K k10)
    },
    /** GameSwitch::GetTutorialSwitch(int idx) @0x11a670 -> GetBitSwitch(GS+0x2c1b1, idx) @0x119bd8. */
    getTutorialSwitch(idx) {
      if (!Number.isInteger(idx) || (idx >>> 0) >= tutoCount) return -1;
      return getBit(tuto, 0, remapTutoIdx(idx));
    },
    /** GameSwitch::CheckAndSetCurTutorial() @0x11a6b0: first set bit in 0..99, else -1. */
    checkAndSetCurTutorial() {
      for (let i = 0; i < tutoCount; i += 1) {
        if (this.getTutorialSwitch(i) > 0) {
          curTutorial = i;
          return i;
        }
      }
      curTutorial = -1;
      return -1;
    },
    /** GameSwitch::SetTutorialSwitch(int idx, signed char val) @0x11a6e4 (op252 @0x113892). */
    setTutorialSwitch(idx, val) {
      if (!Number.isInteger(idx) || (idx >>> 0) >= tutoCount) return false;
      const eff = remapTutoIdx(idx);
      const sv = s8(val);
      setBit(tuto, 0, eff, sv > 0 ? 1 : 0);
      if (sv > 0) curTutorial = eff;
      else if (sv === 0) {
        curTutorial = -1;
        this.checkAndSetCurTutorial();
      }
      return true;
    },
    /** GameSwitch::AvailableTouchForTuto(int idx) @0x11a750: 1 if idx active or no tutorial bit set; 0 if blocked. */
    availableTouchForTuto(idx = -1) {
      const eff = remapTutoIdx(idx);
      if (Number.isInteger(eff) && (eff >>> 0) < tutoCount && this.getTutorialSwitch(eff) > 0) return 1;
      for (let i = 0; i < tutoCount; i += 1) {
        if (this.getTutorialSwitch(i) > 0) return 0;
      }
      return 1;
    },
    currentTutorialIdx() { return curTutorial; },
    tutorialState() {
      const bits = [];
      for (let i = 0; i < tutoCount; i += 1) {
        if (getBit(tuto, 0, i) > 0) bits.push(i);
      }
      return Object.freeze({
        available: this.availableTouchForTuto(-1),
        active: curTutorial,
        bits: Object.freeze(bits),
      });
    },
    /** Select history: GetIndexSwitchSelect @0x11b06c, Set/GetSwitchSelectBef @0x11b0cc/@0x11b0ee, Cur @0x11b138/@0x11b098. */
    getIndexSwitchSelect: selectIndex,
    getSwitchSelectBef(kind, sel) {
      const bit = selectIndex(kind, sel);
      return bit < 0 ? -1 : getBit(selectBef, 0, bit);
    },
    setSwitchSelectBef(kind, sel, val) {
      const bit = selectIndex(kind, sel);
      if (bit < 0) return false;
      setBit(selectBef, 0, bit, s8(val) > 0 ? 1 : 0);
      return true;
    },
    getSwitchSelectCur(kind, sel) {
      const bit = selectIndex(kind, sel);
      return bit < 0 ? -1 : getBit(selectCur, 0, bit);
    },
    setSwitchSelectCur(kind, sel, val, count = 3) {
      const bit = selectIndex(kind, sel);
      if (bit < 0) return false;
      const sv = s8(val) > 0 ? 1 : 0;
      if (sv === 1) this.setSwitchSelectBef(kind, sel, 1); // @0x11b160-72
      const n = Math.max(0, Math.min(3, Number.isInteger(count) ? count : 3));
      for (let i = 0; i < n; i += 1) {
        const b = selectIndex(kind, i);
        if (b >= 0) setBit(selectCur, 0, b, 0);
      }
      setBit(selectCur, 0, bit, sv);
      return true;
    },
    selectBefKSpan() { return Array.from(selectBef); },
    restoreSelectBefKSpan(arr) {
      if (!Array.isArray(arr) || arr.length !== selectBytes
        || !arr.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return 'coll-k-span-k10';
      selectBef.set(arr);
      return null;
    },
    selectCurDSpan() { return Array.from(selectCur); },
    restoreSelectCurDSpan(arr) {
      const list = arr instanceof Uint8Array ? Array.from(arr) : arr;
      if (!Array.isArray(list) || list.length !== selectBytes
        || !list.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return 'select-cur-m4-malformed';
      selectCur.set(list);
      return null;
    },
    /** Profile NewRead bits (K k2 @0x259af): SetSwitchProfileNewRead @0x11b2c0, GetSwitchProfileNewRead @0x11b2f0. */
    getSwitchProfileNewRead(idx) {
      if (!Number.isInteger(idx) || (idx >>> 0) >= profileCount) return 0;
      return getBit(profileNewRead, 0, idx) === 1 ? 1 : 0;
    },
    setSwitchProfileNewRead(idx, val) {
      if (!Number.isInteger(idx) || (idx >>> 0) >= profileCount) return false;
      setBit(profileNewRead, 0, idx, s8(val) === 1 ? 1 : 0);
      return true;
    },
    profileNewReadKSpan() { return Array.from(profileNewRead); },
    restoreProfileNewReadKSpan(arr) {
      if (!Array.isArray(arr) || arr.length !== profileNewReadBytes
        || !arr.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return 'coll-k-span-k2';
      profileNewRead.set(arr);
      return null;
    },
    collState() {
      return Object.freeze({
        lock: collLock[0],
        cate: Array.from(collCate),
        lastAddKind: Array.from(lastAddKind),
        lastAdd: Array.from(lastAdd),
        counter: Array.from(collCounter),
      });
    },
    // The extra window is NOT part of the m2 D-payload memcpy (that is the
    // event table @0x32 only, @0x18a1fa), so it does not ride `serializeEvents`;
    // a fresh profile reads it 0 and the scripts re-arm it live. Exposed for
    // status/tests, symmetric with the event snapshot.
    extraSnapshot() {
      const out = [];
      for (let kind = 0; kind < extraKinds; kind += 1) {
        const row = [];
        for (let idx = 0; idx < extraCount; idx += 1) row.push(extra[kind * extraCount + idx] | 0);
        out.push(Object.freeze(row));
      }
      return Object.freeze(out);
    },
    /** [p5-S09] The m10 save lane: 500 x i32 big-endian (Set4ByteSwitch @0x119cd4 -> Int32ToByte_BE @0x18c948). */
    mapBackBytes() {
      const out = new Array(mapBackCount * 4);
      for (let i = 0; i < mapBackCount; i += 1) {
        const v = mapBack[i] >>> 0;
        out[4 * i] = v >>> 24; out[4 * i + 1] = (v >>> 16) & 0xff; out[4 * i + 2] = (v >>> 8) & 0xff; out[4 * i + 3] = v & 0xff;
      }
      return out;
    },
    /** LoadEandD's memcpy back @0x18a92e; null or a named refusal (never a throw). */
    restoreMapBackBytes(arr) {
      if (!Array.isArray(arr) || arr.length !== mapBackCount * 4
        || arr.some((b) => !Number.isInteger(b) || b < 0 || b > 255)) return `map-back lane wants ${mapBackCount * 4} bytes`;
      for (let i = 0; i < mapBackCount; i += 1) {
        mapBack[i] = ((arr[4 * i] << 24) | (arr[4 * i + 1] << 16) | (arr[4 * i + 2] << 8) | arr[4 * i + 3]) | 0;
      }
      return null;
    },
    /** InitSaveDGameData @0x119d38 for the D tables this store owns: events 0 (@0x119d7a), mainChar 0xff
     *  (@0x119d68), map-back -1 (@0x119e12), select-cur 0 (@0x119da4), tutorial bits 0 (@0x119df8). K tables stay. */
    initSaveDGameData() {
      bytes.fill(0);
      mapBack.fill(mapBackInit);
      selectCur.fill(0);
      tuto.fill(0);
      curTutorial = -1;
      scalars.set(0x26, 0xff);
    },
    /** The m2 save lane's 1251 bytes (`SaveEandD` memcpy @0x18a1fa). */
    serializeEvents: () => Array.from(bytes),
    /** `LoadEandD` leg: null on success, else the named refusal (never a throw). */
    restoreEvents(arr) {
      if (!Array.isArray(arr) || arr.length !== eventBytes
        || arr.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) {
        return `sw lane wants ${eventBytes} byte values, got ${String(arr?.length)}`;
      }
      bytes.set(arr);
      return null;
    },
    /** Id-set view for status/tests. */
    snapshot() {
      const set = [];
      for (let id = 0; id < eventBits; id += 1) {
        if ((bytes[id >> 3] >>> (id & 7)) & 1) set.push(id);
      }
      return Object.freeze({ set: Object.freeze(set), count: set.length });
    },
  };
}

export const ROP5_ITEM = Object.freeze({
  instance: 0x2b6a88, gotSlot: 0x2b491c, size: 0x54, slotCount: 15,
  slots: 0x0c, imgSets: 0x2a, beltCursor: 0x4a, curItem: 0x4c, curSlot: 0x4e, useMode: 0x4f, passChar: 0x50,
});

/** [p5-S07] P5-C23: byte-faithful Item singleton (a 0x54-byte DataView, so the
 *  native over-reads stay literal: RemoveSlotIdx's j=14 copy reads imgSet[0] @+0x2a,
 *  DeleteItemImgSet's not-found 0xff index starts at +0x28). `imgSetOf(id)` = s16
 *  SET_03[id]+0x10 (InsertItemImgSet @0x11c768 / DeleteItemImgSet @0x11c7c8). */
function rop5ItemDeleteImg(item, slot, policy) {
  if ((slot & 0xffff) > 14) return;
  const set = item.setOf(item.h(item.SLOT(slot)));
  for (let k = 0; k < 15; k += 1) {
    const v = item.h(item.SLOT(k));
    if (v === -1) break;
    if (k === slot) continue;
    if (item.setOf(v) === set) return;
  }
  let idx = 0xff;
  for (let k = 0; k < 15; k += 1) if (item.h(item.IMG(k)) === set) { idx = k; break; }
  if (applyRoP5Patch(policy, 'ROP5-B08', 'vm.itemDeleteImg', { slot, idx })) {
    if (idx === 0xff) return;
    for (let k = idx; k < 14; k += 1) item.sh(item.IMG(k), item.h(item.IMG(k + 1)));
    item.sh(item.IMG(14), -1);
    return;
  }
  let at = 0x2a + s8(idx) * 2;
  let r5 = idx;
  do { r5 = (r5 + 1) & 0xff; item.dv.setUint16(at, item.dv.getUint16(at + 2, true), true); at += 2; } while (s8(r5) <= 14);
  item.sh(0x46, -1);
}

function rop5ItemRemoveSlotIdx(item, slot, policy) {
  const curSlot = s8(item.dv.getUint8(0x4e));
  const patched = applyRoP5Patch(policy, 'ROP5-B08', 'vm.itemRemoveSlotIdx', { slot, curSlot });
  if (curSlot !== -1 && item.h(0x4c) === item.h(item.SLOT(slot))) {
    item.setCurSel(-1);
    item.dv.setUint8(0x50, 0xff);
  } else if (patched && curSlot > slot) {
    item.setCurSel(curSlot - 1);
  }
  rop5ItemDeleteImg(item, slot, policy);
  if (patched) {
    let sawSentinel = false;
    for (let k = slot; k < 14; k += 1) {
      const v = item.h(item.SLOT(k + 1));
      item.sh(item.SLOT(k), v);
      if (v === -1) { sawSentinel = true; break; }
    }
    if (!sawSentinel) {
      item.sh(0x28, -1);
      item.clampCursor(slot > 0 ? s8((slot - 1) & 0xff) : 0);
    }
    return;
  }
  let k = slot;
  let at = item.SLOT(slot);
  for (;;) {
    const v = item.dv.getUint16(at + 2, true);
    item.dv.setUint16(at, v, true);
    at += 2;
    if (s16(v) === -1) return;
    k += 1;
    if (k === 15) break;
  }
  item.sh(0x28, -1);
  const r5 = slot > 0 ? s8((slot - 1) & 0xff) : 0;
  item.clampCursor(r5);
}

function rop5ItemRemoveByIdx(item, id, policy) {
  const v = s16(id);
  const patched = applyRoP5Patch(policy, 'ROP5-B08', 'vm.itemRemoveItemIdx', { id: v });
  for (let k = 0; k < 15; k += 1) {
    if (item.h(item.SLOT(k)) !== v) continue;
    rop5ItemRemoveSlotIdx(item, k, policy);
    item.clampCursor(s8((item.dv.getUint8(0x4a) - 1) & 0xff));
    if (patched && v !== -1) k -= 1;
  }
}

export function createRoP5Item({ imgSetOf } = {}) {
  const itemPatchPolicy = arguments[0]?.patchPolicy ?? null;
  const dv = new DataView(new ArrayBuffer(ROP5_ITEM.size)); // operator new(0x54) @0x11c9d4 (port: zeroed)
  const h = (off) => dv.getInt16(off, true);
  const sh = (off, v) => dv.setInt16(off, s16(v), true);
  const SLOT = (k) => 0x0c + 2 * k;
  const IMG = (k) => 0x2a + 2 * k;
  const setOf = (id) => {
    if (typeof imgSetOf !== 'function') fail('rop5-item-imgset-unbound');
    return s16(imgSetOf(id));
  };
  const setCurSel = (arg) => { // SetCurSelItemSlotIdx @0x11c990
    const slot = s8(arg);
    if (slot !== -1) { dv.setUint8(0x4e, slot & 0xff); sh(0x4c, dv.getUint16(0x0c + slot * 2, true)); }
    else { sh(0x4c, -1); dv.setUint8(0x4e, 0xff); }
  };
  const isHave = (id) => { // IsHaveItemIdx @0x11c9fc (a -1 id matches a blank slot)
    const v = s16(id);
    for (let k = 0; k < 15; k += 1) if (h(SLOT(k)) === v) return 1;
    return 0;
  };
  const getSlotIdx = (id) => { // GetSlotIdx @0x11c8c8: LAST match, int compare
    let r = -1;
    for (let k = 0; k < 15; k += 1) if (h(SLOT(k)) === id) r = k;
    return r;
  };
  const clampCursor = (v) => { const x = s16(v); sh(0x4a, x < 0 ? 0 : (x > 14 ? 14 : x)); };
  const insertImg = (id) => { // InsertItemImgSet @0x11c768
    const set = setOf(id);
    for (let k = 0; k < 15; k += 1) if (h(IMG(k)) === set) return;
    let last = -1;
    for (let k = 0; k < 15; k += 1) if (h(IMG(k)) === -1) last = k; // keeps the LAST blank (@0x11c7a8)
    if (last !== -1) sh(IMG(last), set);
  };
  const itemOps = { dv, setOf, h, sh, SLOT, IMG, setCurSel, clampCursor };
  return {
    initInventorySlot() { for (let k = 0; k < 15; k += 1) { sh(SLOT(k), -1); sh(IMG(k), -1); } }, // @0x11c730
    initValue() { setCurSel(-1); dv.setUint8(0x50, 0xff); dv.setUint8(0x4f, 0); }, // @0x11c9ae
    isHaveItemIdx: isHave,
    insertItem(id) { // InsertItem @0x11cbae
      let b = -1;
      for (let k = 0; k < 15; k += 1) if (h(SLOT(k)) === -1) { b = k; break; }
      if (b === -1) return false;
      sh(SLOT(b), id);
      clampCursor(b);
      insertImg(s16(id));
      return true;
    },
    removeItemIdx(id, opts = null) { // RemoveItemIdx @0x11cbfa
      rop5ItemRemoveByIdx(itemOps, id, opts?.patchPolicy ?? itemPatchPolicy);
    },
    useSpecificItem(arg) { // UseSpecificItem(int) @0x11ca16
      const n = arg | 0;
      if (n === -1) { dv.setUint8(0x4f, 0); setCurSel(-1); dv.setUint8(0x50, 0xff); return; }
      if (!isHave(s16(n))) return;
      const slot = getSlotIdx(n);
      if (slot === -1) return;
      dv.setUint8(0x4f, 1);
      setCurSel(slot);
      clampCursor(slot);
    },
    setCurSelItemSlotIdx: setCurSel, // S19 (cFormInven::CloseInven @0x154134)
    setPassChar(v) { dv.setUint8(0x50, v & 0xff); }, // S19 (@0x153c82 / @0x15408a)
    isItemCursorState() { return s8(dv.getUint8(0x4e)) !== -1 ? dv.getUint8(0x4f) : 0; }, // @0x14f1cc
    checkCursor(arg) { // cGameScript::CheckCursor @0x110868
      const id = s16(arg);
      const st = this.isItemCursorState();
      if (id === -1) return st === 0 ? 1 : 0;
      if (id < 0 || st === 0) return 0;
      return h(0x4c) === id ? 1 : 0;
    },
    selectPrecheck() { // op221 @0x113150-64
      return { a: dv.getUint8(0x4f) !== 0 ? dv.getUint16(0x4c, true) : 0xffff, b: s8(dv.getUint8(0x50)) };
    },
    cursorItem() { return h(0x4c); }, // op224 compare @0x11323e
    getItemAllCnt() { // @0x11c8b0
      let n = 0;
      while (n < 15 && h(SLOT(n)) !== -1) n += 1;
      return n;
    },
    saveItem() { return Array.from({ length: 15 }, (_, k) => [h(SLOT(k)), h(IMG(k))]); }, // @0x11cb00
    loadItem(pairs) { // @0x11cb4c (selection bytes untouched)
      if (!Array.isArray(pairs) || pairs.length !== 15) return 'item lane wants 15 pairs';
      for (let k = 0; k < 15; k += 1) { sh(SLOT(k), pairs[k][0]); sh(IMG(k), pairs[k][1]); }
      return null;
    },
    snapshot() {
      return Object.freeze({
        slots: Object.freeze(Array.from({ length: 15 }, (_, k) => h(SLOT(k)))),
        imgSets: Object.freeze(Array.from({ length: 15 }, (_, k) => h(IMG(k)))),
        beltCursor: h(0x4a), curItem: h(0x4c), curSlot: s8(dv.getUint8(0x4e)),
        useMode: dv.getUint8(0x4f), passChar: s8(dv.getUint8(0x50)),
      });
    },
  };
}

// ---- tiny int helpers (exact ARM semantics) ----
const s8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
const u32 = (v) => v >>> 0;
const i32 = (v) => v | 0;
const signWord = (v) => (i32(v) < 0 ? -1 : 0);

// ---- thread / sametime routing (IsThisFuncForThread @0x110561) ----
// Constant-1 set, transcribed from the decision tree (J-vm §1). The 261
// entry in the tree is dead (op range ends at 259) and is not listed.
const THREAD_OPS = new Set([
  65, 66, 69, 71, 72, 73, 74, 79, 83, 84, 85, 86, 87, 89, 90, 91,
  94, 99, 105, 113, 125, 126, 127, 128, 129, 140, 141, 142, 143,
  145, 146, 148, 150, 152, 153, 154, 155, 156, 158, 159, 160, 161,
  163, 164, 165, 166, 167, 168, 169, 170, 171, 174, 175, 177, 178,
  179, 181, 184, 185, 186, 195, 196, 197, 198, 199, 200, 201, 208,
  210, 236, 239, 240, 241, 242, 243, 244, 245, 247, 250, 251, 255,
  256, 258,
]);

// Conditional-thread leaves that need runtime state. Returns 1 (thread),
// 0 (sync), or null (decided by the constant set / unimplemented throw).
const threadLeaf = (op, cmd, sess) => {
  if (op === 109 || op === 110 || op === 111 || op === 112
    || op === 117 || op === 118) {
    // @0x110712: u16@10, or var[u16@10] (bank @5.0) when @4.0 set.
    const v = (cmdU8(cmd, 4) & 1)
      ? sess.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, argU16(cmd, 10))
      : argU16(cmd, 10);
    return (v & 0xffff) === 1 ? 1 : 0;
  }
  if (op === 119 || op === 121) {
    return sess.gameState.getLoadingGuard() === 0 ? 1 : 0; // @0x11068a
  }
  if (op === 204) {
    return argS8(cmd, 8) === 1 && argS8(cmd, 10) === 1 ? 1 : 0; // @0x1106f2
  }
  if (op === 162) {
    // EndSubs @0x1106de (HALFWORD): threaded iff the LOW u16 of the @8
    // operand (var or direct) == 1 (@4.0 gate; ldrh @0x1106e4/0x110730, the
    // sub/rsb/adc ==1 idiom @0x110730-36). The full var word never matters.
    const v = (cmdU8(cmd, 4) & 1)
      ? sess.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, argU16(cmd, 8)) & 0xffff
      : argU16(cmd, 8);
    return v === 1 ? 1 : 0;
  }
  if (op === 235 || op === 238) {
    // SetSwitchGoal* @0x11069a: the goal-row tree (SET_08, row=idx*12):
    // active s16@+4 != 0 -> sync; else threaded iff s16@+0xa != -1.
    // Round N: the row is a host read (getGoalRow) — J-vm §5 unresolved
    // singleton settled into the named query seam. (Only 238 reaches here:
    // 235 stays refused before dispatch.)
    const idx = (cmdU8(cmd, 4) & 1)
      ? s16(sess.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, 8)))
      : s16(cmdU16(cmd, 8));
    const row = sess.gameState.getGoalRow(idx);
    if (row.active !== 0) return 0;
    return row.startShown !== -1 ? 1 : 0;
  }
  return null;
};

const isThreadOp = (op, cmd, sess) => {
  const leaf = threadLeaf(op, cmd, sess);
  if (leaf !== null) return leaf;
  return THREAD_OPS.has(op) ? 1 : 0;
};

// Sametime predicate (IsThisFuncForSameTimeFunc @0x110791). The flag bytes
// are @11 for ops 84/86 and @13 for ops 85/87 (fwd 4 / fwd 8 tails).
const isSametimeOp = (op, cmd) => {
  if (op === 84 || op === 86) return argS8(cmd, 11) === 1;
  if (op === 85 || op === 87) return argS8(cmd, 13) === 1;
  return false;
};

// ---- raw command byte readers (cmd.bytes = chunk stream, cmd.at = base) ----
const cmdU8 = (cmd, off) => cmd.bytes[cmd.at + off];
const cmdU16 = (cmd, off) => cmd.bytes[cmd.at + off] | (cmd.bytes[cmd.at + off + 1] << 8);
const cmdU32 = (cmd, off) => u32(
  cmd.bytes[cmd.at + off] | (cmd.bytes[cmd.at + off + 1] << 8)
  | (cmd.bytes[cmd.at + off + 2] << 16) | (cmd.bytes[cmd.at + off + 3] << 24),
);
const argU16 = (cmd, off) => cmdU16(cmd, off);
const argS8 = (cmd, off) => s8(cmdU8(cmd, off));
// Dest-bank bit for dest argv position p (bank bit lives in args.bank).
const cmdArgBank = (cmd, p) => (cmd.args.argv[p]?.bank === 'local' ? 1 : 0);

// ---- NumericOperate sub-op table (tbb @0x1d75c6, J-vm §3) ----
// Operands: A = r3, B = r1 (both i32). Unknown sub-ops (15-29, 0, 40+)
// fall through with the zeroed result slot: dest = { 0, 0 } @0x1d7608.
// Shifts are ARM register-shifts (count B&255; >=32: shl -> 0,
// shr -> sign fill), not JS &31.
const armShl = (A, B) => {
  const n = i32(B) & 255;
  return n >= 32 ? 0 : i32(A) << n;
};
const armShr = (A, B) => {
  const n = i32(B) & 255;
  if (n >= 32) return i32(A) < 0 ? -1 : 0;
  return i32(A) >> n;
};
const numericOperate = (op, a, b) => {
  const A = i32(a);
  const B = i32(b);
  const pair = (v, s) => ({ v: i32(v), s: s === undefined ? signWord(v) : s });
  switch (op) {
    case 1: case 30: return pair(A + B);
    case 2: case 31: return pair(A - B);
    case 3: case 32: return pair(Math.imul(A, B));
    case 4: return B === 0 ? { v: 1, s: 0 } : pair(i32(A / B));
    case 33: { const d = B === 0 ? 1 : B; return pair(i32(A / d)); }
    case 5: case 34: return pair(A & B);
    case 6: case 35: return pair(A | B);
    case 7: return pair(~A);
    case 8: return pair(A ^ B);
    case 9: return pair(A !== 0 && B !== 0 ? 1 : 0, 0);
    case 10: return pair(A !== 0 || B !== 0 ? 1 : 0, 0);
    case 11: return pair(B === 0 ? 1 : 0, 0);
    case 12: case 36: return pair(armShl(A, B));
    case 13: case 37: return pair(armShr(A, B));
    case 14: case 38: return B === 0 ? { v: 0, s: 0 } : pair(A % B);
    case 39: return pair(B);
    default: return { v: 0, s: 0 };
  }
};

// ---- ScriptCompare sub-op table (tbb @0x1d785a, J-vm §3) ----
// 5..25 map to predicates over (A, B); anything else (incl. 7, 14-19)
// yields TF=0. Result is the TF bit (bit0 of [script+0x10).
const compareOp = (op, a, b) => {
  const A = i32(a);
  const B = i32(b);
  switch (op) {
    case 5: return (A & B) !== 0;
    case 6: return (A | B) !== 0;
    case 8: return (A ^ B) !== 0;
    case 9: return A !== 0 && B !== 0;
    case 10: return A !== 0 || B !== 0;
    case 11: return B === 0;
    case 12: return armShl(A, B) !== 0;
    case 13: return armShr(A, B) !== 0;
    case 20: return A > B;
    case 21: return A >= B;
    case 22: return A === B;
    case 23: return A <= B;
    case 24: return A < B;
    case 25: return A !== B;
    default: return false;
  }
};

export { numericOperate as roP5NumericOperate, compareOp as roP5CompareOp };

// SetTutorialSwitch op252 @0x113892 -> GameSwitch::SetTutorialSwitch(idx, val) @0x11a6e4
function runOp252TutorialSwitch(cmd, gs, readVar, emit, opName, cmdArgs) {
  const idx = s16((cmdU8(cmd, 4) & 1)
    ? readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, 8))
    : cmdU16(cmd, 8));
  const val = s8((cmdU8(cmd, 4) & 1)
    ? readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, 10))
    : cmdU16(cmd, 10));
  if (typeof gs.setTutorialSwitch === 'function') gs.setTutorialSwitch(idx, val);
  emit({ k: 'tutorial', name: opName(cmd.op), idx, val, args: cmdArgs(cmd) });
}

// ---- chunk store: on-demand parse + block index + range table ----
// Mirrors MapScriptMem-per-chunk (entries indexed by id; the engine sorts
// for binary search — a Map is behaviourally identical for exact match)
// and MapScriptToFile (range table in chunk 1's databank head).
const parseRangeTable = (chunk1) => {
  const { bytes, bank } = chunk1;
  const u16e = (o) => bytes[bank + o] | (bytes[bank + o + 1] << 8);
  const u32e = (o) => u32(
    bytes[bank + o] | (bytes[bank + o + 1] << 8)
    | (bytes[bank + o + 2] << 16) | (bytes[bank + o + 3] << 24),
  );
  const total = u32e(0);
  const entrySize = u16e(4);
  const count = u16e(6);
  if (entrySize !== 12) fail(`range-table entry size ${entrySize}, want 12`);
  if (total !== 8 + count * 12) fail(`range-table total ${total} vs count ${count}`);
  const entries = [];
  for (let i = 0; i < count; i++) {
    const o = 8 + i * 12;
    entries.push({ file: u32e(o), lo: i32(u32e(o + 4)), hi: i32(u32e(o + 8)) });
  }
  return entries;
};

// Signed MapScriptToFile replica (@0x1d7bb1): negative ids and small
// non-negative ids map to file 0; the rest scan the range table.
const mapScriptToFile = (entries, id, sign) => {
  const sid = i32(id);
  if (sign > 0) return scanRangeTable(entries, sid, sign);
  if (sign === 0) {
    if (sid >= ROP5_VM_CONTROL_SPLIT_ID) return scanRangeTable(entries, sid, sign);
    return 0;
  }
  return 0;
};

const scanRangeTable = (entries, sid, sign) => {
  for (const e of entries) {
    const loSign = e.lo < 0 ? -1 : 0;
    const hiSign = e.hi < 0 ? -1 : 0;
    if (loSign > sign) continue;
    if (loSign === sign && e.lo > sid) continue;
    if (sign > hiSign) continue;
    if (sign === hiSign && sid > e.hi) continue;
    return e.file;
  }
  return -1;
};

const selectControl = (id, sign) => {
  if (sign > 0) return 0; // @0x1d74e1
  if (sign < 0) return 1;
  return i32(id) >= ROP5_VM_CONTROL_SPLIT_ID ? 0 : 1;
};

const createChunkStore = (chunks) => {
  if (!(chunks instanceof Map)) fail('chunks must be a Map<idx,{bytes,bank,count}>');
  const c1 = chunks.get(1);
  if (!c1) fail('chunk 1 (system blocks + range table) is required');
  const rangeTable = parseRangeTable(c1);
  const parsed = new Map(); // chunkIdx -> { blocks, byId, byAt, ordered, bank }
  const ensure = (idx) => {
    let p = parsed.get(idx);
    if (p) return p;
    const raw = chunks.get(idx);
    if (!raw) return null;
    const { blocks } = parseRoP5Script(raw.bytes, {
      bank: raw.bank, count: raw.count, chunkIndex: idx,
    });
    // The parser decodes args but omits the raw stream: attach it so the VM
    // can read flag/fwd/dest bytes (cmd.at is stream-relative; J-vm §2).
    for (const b of blocks) for (const c of b.commands) c.bytes = raw.bytes;
    const byId = new Map();
    for (const b of blocks) byId.set(b.id, b);
    // [p5-S01] P5-C19: chunk-wide command index in stream order — the engine
    // has no per-block command list (NextCommand walks raw offsets).
    const ordered = blocks.flatMap((b) => b.commands);
    const byAt = new Map();
    const byAtIdx = new Map();
    for (let i = 0; i < ordered.length; i += 1) {
      const c = ordered[i];
      byAt.set(c.at, c);
      if (!byAtIdx.has(c.at)) byAtIdx.set(c.at, i);
    }
    p = { blocks, byId, byAt, byAtIdx, ordered, bank: raw.bank, bytes: raw.bytes };
    parsed.set(idx, p);
    return p;
  };
  // Boot parses chunk 1 eagerly (InitScriptEngine loads file 0).
  ensure(1);
  return { rangeTable, ensure };
};

// Engine flag bits ([eng+0xc] @0x10c7e9: bit0 in-Run, bit2 busy, bit3 queue).
const EF_BUSY = 4;
const EF_QUEUE = 8;

const newSlot = (v = 0, s = 0) => ({ v: i32(v), s: i32(s) });

/** [p5-S09] The VM-owned EandD lanes of a fresh session (S09 §2.3c). Boot uses it when no session exists. */
export function freshRoP5EandDLanes() {
  return {
    map: { cur: -1, next: -1, p1c: -1, p1e: -1 },
    def: { offset: 0, locked: false },
    print: { type: 0, align: 0, inputMode: 0, autoTimer: 0 },
    candles: 0,
    scvars: new Array(ROP5_VM_GLOBAL_SLOTS).fill(0),
    clue: { active: false, state: 0, slots: 0, acquired: 0, set: -1, row: -1, fireId: 0, revealed: [0, 0, 0, 0, 0] },
    timer: { limit: -1, show: false, id: -1, cpMs: -1, cpAbs: false, cpId: -1 },
    timer2: { limit: -1, id: -1 },
    fight: null,
  };
}

function rop5OpIndirectS16(ctx, cmd, off) {
  return s16((cmdU8(cmd, 4) & 1)
    ? ctx.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, argU16(cmd, off))
    : argU16(cmd, off));
}

function rop5OpIndirectU16(ctx, cmd, off) {
  return (cmdU8(cmd, 4) & 1)
    ? ctx.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, argU16(cmd, off))
    : argU16(cmd, off);
}

function rop5HandlePopupColl(ctx, cmd) { // SetShowPopup @0x111674
  const { op } = cmd;
  const ind = (cmdU8(cmd, 4) & 1) !== 0;
  const bk = (cmdU8(cmd, 5) & 1) ? 1 : 0;
  const id = s16(ind ? ctx.readVar(bk, argU16(cmd, 8)) : argU16(cmd, 8));
  const flag = s16(ind ? ctx.readVar(bk, argU16(cmd, 10)) : argU16(cmd, 10));
  // Native order in op109-112 @0x1116c2-f2:
  // 1) If flag==1 && GetLoadingGuard()==0, call SetShowPopup(kind=op-108, id) @0x1461dc.
  //    SetShowPopup @0x1461dc runs StopSkip() @0x1461f2, then for kinds 1..4 checks
  //    GetSwitchCollData(GS, kind-1, id) @0x146244; if non-zero (already unlocked),
  //    returns early @0x14624a WITHOUT setting [event+0xcf] or opening form 29.
  // 2) Unconditionally clear [eng+0x36d]=0 @0x1116d2 and call SetSwitchCollData @0x1116f2.
  const collKind = op - 109;
  const wouldTry = flag === 1 && ctx.gs.getLoadingGuard() === 0;
  if (wouldTry) ctx.ev.skip = false; // StopSkip @0x1461f2 runs before GetSwitchCollData @0x146244
  const alreadyUnlocked = wouldTry && ctx.gs.getSwitchCollData(collKind, id) !== 0;
  const shown = wouldTry && !alreadyUnlocked;
  const gated = wouldTry && alreadyUnlocked;
  if (shown) ctx.ev.popup = true; // [event+0xcf]=1 @0x1462a6
  ctx.eng.netFlag = false; // @0x1116d2
  // [p5-S07] SetSwitchCollData(GS, op-109, sxth id, 1, flag=1, this, GameScript_ExtraPopCB) @0x1116dc-f2.
  const coll = ctx.gs.setSwitchCollData(collKind, id, 1, true);
  if (coll.cb === 'now') ctx.eng.netFlag = true; // GameScript_ExtraPopCB @0x10fc34: strb 1,[eng+0x36d]
  ctx.emit({ k: 'popup', popupId: id, kind: op - 108, shown, ...(gated ? { gated: true } : {}), fetchKind: collKind });
  if (coll.cb === 'extra') ctx.emit({ k: 'extra-popup', ...coll.extra, via: `coll-100:${collKind}` });
  if (coll.cb === 'none') ctx.emit({ k: 'coll-gain-stalled', collKind, idx: id });
}

function rop5HandlePopupItem(ctx, cmd) { // ShowPopup(kind 0, id) + item call, StopSkip tail @0x1117ec
  const id = rop5OpIndirectS16(ctx, cmd, 8);
  ctx.ev.skip = false;
  ctx.ev.popup = true;
  ctx.emit({ k: 'popup', popupId: id, kind: 0, shown: true });
  ctx.gs.insertItem(id); // InsertItem @0x111824 (unconditional, after SetShowPopup @0x111816)
}

function rop5HandleItemIdx(ctx, cmd) { // Insert/RemoveItemIdx(sxth) @0x1117ec tail-calls
  const id = rop5OpIndirectS16(ctx, cmd, 8);
  if (cmd.op === 114) ctx.gs.insertItem(id);
  else ctx.gs.removeItemIdx(id);
  ctx.emit({ k: 'item', itemOp: cmd.op === 114 ? 'insert' : 'remove', idx: id });
}

function rop5HandleMenuLock(ctx, cmd) { // SetSwitchExtraMenuLock(sxth) @0x111866 (tail 0x11ae30)
  ctx.emit({ k: 'menu-lock', v: rop5OpIndirectS16(ctx, cmd, 8) });
}

function rop5HandleSwitchExtra117(ctx, cmd) { // SetSwitchExtra(key op-115) @0x11189b:
  // GameSwitch.SetSwitchExtra @0x11bffc write (key, u16@8, flag) plus
  // the [eng+0x36d] arm GATED on (u16@10 == 1): @0x1118c0-c6 computes
  // the rsbs/adc ==1 idiom (plain adc, no shift) and @0x1118ca `cbz`
  // SKIPS the strb 0 @0x1118ce when the flag is 0. Threading has the
  // same predicate (@0x110712, threadLeaf), so with flag 0 the op
  // passes sync AND leaves the shared net byte untouched — the
  // unconditional clear here used to arm a wait nobody releases.
  // [p5-HA] GD-H3 the @0x1118d2-0x1118f8 call: r1 = kind = op-115
  // (`sub.w r1,r6,#0x73` @0x1118d4), r2 = idx = sxth(u16@8), r3 = val = 1
  // (`movs r3,#1` @0x1118ea). Stored on the host's EXTRA table when wired.
  if (ctx.qg16u(cmd, 10) === 1) ctx.eng.netFlag = false;
  const kx = cmd.op - 115;
  const ix = s16(rop5OpIndirectU16(ctx, cmd, 8) & 0xffff);
  ctx.gs.setSwitchExtra?.(kx, ix, 1);
  ctx.emit({ k: 'switch-extra', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleSwitchExtra210(ctx, cmd) { // SetSwitchExtra(key 1) @0x112df8 (branchlet shared with
  // op209): the (op == 210) rsbs/adc idiom @0x112df8-fe is constant-1
  // here, so the [eng+0x36d] arm @0x112e24 IS unconditional for op210
  // (op209 gets flag 0 -> no arm, no thread: see its own case).
  // [p5-HA] GD-H3 the @0x112e28-0x112e4e call: r1 = kind = (op+47)&0xff
  // (`add.w r1,r6,#0x2f; uxtb` @0x112e2a -> op210 -> 1), r2 = idx =
  // sxth(u16@8), r3 = val = 1 (`movs r3,#1` @0x112e40).
  ctx.eng.netFlag = false;
  const ix = s16(rop5OpIndirectU16(ctx, cmd, 8) & 0xffff);
  ctx.gs.setSwitchExtra?.((cmd.op + 47) & 0xff, ix, 1);
  ctx.emit({ k: 'switch-extra', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleSaveNet(ctx, cmd) { // save + network (guard re-check at case)
  const { op } = cmd;
  if (ctx.gs.getLoadingGuard() !== 0) return; // self-skip @0x11190e
  if (op === 119) ctx.emit({ k: 'loading-view', show: true });
  ctx.emit({ k: 'save-data', mode: op === 119 ? 0 : 2, saveType: op === 119 ? 0 : 2, arg: 0 }); // SaveDataType(0,0) @0x111932 / (2,0) @0x111a18
  if (op === 119) ctx.emit({ k: 'loading-view', show: false });
  ctx.eng.netFlag = false; // [0x36d]=0 @0x111944/0x111a22
  ctx.gstate.netState11 = 1; // [state+0x11]=1 (poll clears on done)
  ctx.emit({ k: 'network', req: op === 119 ? 'save119' : 'save121' });
}

function rop5HandleSaveLoadData(ctx, cmd) {
  const { op } = cmd;
  // [p5-S09] P5-C36. [GS+0x27] guard @0x1119c0/@0x111a92/@0x111ace (the [GS+0x27] seam, not loadingGuard);
  // ShowLoadingView @0x10a310 ignores its byte and is host-view only (never loadingGuard).
  if (ctx.gs.getSwitchNetGuard() !== 0) return;
  if (op === 122) {
    const arg = s8(cmdU8(cmd, 8));
    const applied = typeof ctx.gs.saveDataType === 'function' ? (ctx.gs.saveDataType(3, arg, 'op122'), true) : false;
    ctx.emit({ k: 'save-data', mode: 3, saveType: 3, arg, loadingView: true, ...(applied ? { applied: true } : {}) }); // SaveDataType(3, ldrsb [cmd+8]) @0x111ab8
    return;
  }
  const loadType = op === 120 ? 1 : 4;
  const arg = op === 120 ? 0 : s8(cmdU8(cmd, 8));
  const applied = typeof ctx.gs.loadDataType === 'function' ? (ctx.gs.loadDataType(loadType, arg, `op${op}`), true) : false;
  ctx.emit({ k: 'load-data', loadType, arg, loadingView: true, ...(applied ? { applied: true } : {}) }); // @0x1119e0 / @0x111af2
  ctx.ev.loadNextMapPending = true; // SetLoadNextMap(-1) @0x1119f0/@0x111b02 -> [ev+0xe9] @0x13f4c8 (no +0x14 write)
}

function rop5HandleEmitScene(ctx, cmd) {
  ctx.emit({ k: 'scene', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleDelayFrames(ctx, cmd) { // SetDelayFrame @0x13f4ec (no write when skipping @0x13f4ee)
  const n = ctx.resolveOperand(cmd, 0, 'i32');
  if (!ctx.ev.skip) ctx.ev.delayFrames = n;
  ctx.emit({ k: 'delay-frames', frames: n });
}

function rop5HandleDelayMs(ctx, cmd) { // SetDelayMilliSecond @0x13f4f6 (u32 SECONDS, x1000)
  // [p5-S01] P5-C63: the case @0x111b4e pre-scales `mov.w r1,#0x3e8;
  // muls; asrs #31` (@0x111b6c-72) — signed i32 SECONDS * 1000 with
  // 32-bit wrap, sign-extended to the i64 SetDelayMilliSecond takes.
  // The port stored the raw seconds as ms (1,000x too short). Math.imul
  // is the muls; BigInt(ms) keeps op126(0xffffffff) exact and both
  // operands of the poll comparison BigInt (never Number-vs-BigInt).
  const secs = ctx.resolveOperand(cmd, 0, 'u32');
  const ms = Math.imul(i32(secs), 1000);
  ctx.ev.delayMs = BigInt(ms);
  ctx.ev.delayMsStart = BigInt(ctx.sessionNowMs());
  ctx.emit({ k: 'delay-ms', ms });
}

function rop5HandleObjBusy(ctx, cmd) { // ChangeObjMot* (procObjEvent poll
  // @0x110344: `cmp r6,#0; beq 0x110522` — NULL field controller is
  // done immediately; else AND over per-element fade/motion results,
  // @0x10d35a/@0x10d398 — field.js `roP5ProcObjEventDone`. The host
  // supplies the pending elements through gs.objEventPending(); with
  // no field mounted (the play loop's scenes) the AND-over-empty is
  // done, exactly like the engine's null-guard arm. [p5-AA] Z-H3.)
  ctx.ev.objBusy = true;
  ctx.emit({ k: 'obj', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleObjEmit(ctx, cmd) {
  ctx.emit({ k: 'obj', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleMapBackScp(ctx, cmd) { // [p5-EA] SetSwitchMapBackScpIdx @0x111da1 -> tail @0x11a43c.
  const sel = ctx.resolveOperand(cmd, 0, 'u32');
  const val = sel === 0 ? -1 : i32(ctx.resolveOperand(cmd, 1, 'u32'));
  ctx.gs.setSwitchMapBackScpIdx?.(ctx.gstate.curMap, val);
  ctx.emit({ k: 'scene', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleTalkCharSet(ctx, cmd) { // SetTalkChar @0x111eba -> @0x13f794:
  // (char s8@8, slot s8@9, shiftFlag s8@10, motion s8@11, befFlag s8@12).
  // The case pushes the stack args in cmd order (@0x111eba-ec:
  // [sp]=cmd+0xa, [sp+4]=cmd+0xb, [sp+8]=cmd+0xc). In the callee the
  // motion is r7 = [sp+0x2c] = cmd+0xb (@0x13f7a8); the +28 shift is
  // gated by [sp+0x28] = cmd+0xa (@0x13f7e0 `cmp #1` -> @0x13f7e8
  // `adds r7,#0x1c` — ONLY ==1 shifts, value 2 does not); and
  // [sp+0x30] = cmd+0xc is the BefMot flag handed to SetTalkCharMotion
  // @0x13f71c (`ldrsb [sp+0x20]; cmp #1` @0x13f72c: ==1 ->
  // getTalkCharBefMotData @0x18d4ac result is the action byte, else the
  // motion is stored directly @0x13f754). Same (gate, motion, flag)
  // shape as op137 (@0x111ef0 -> @0x13f958, cmp r7,#1 @0x13f972).
  // Guard @0x13f7b8 (the a0==0 call shape op135 always makes): the slot
  // must be EMPTY — on an occupied slot the callee returns at @0x13f7c6
  // (K-scene §6's "occupied" note inverted the byte: `adds r3,#1; bne`
  // exits when slot.char != -1).
  const ch = argS8(cmd, 8);
  const slot = argS8(cmd, 9);
  const shift = argS8(cmd, 10); // +28 gate   (cmd+0xa)
  const mot0 = argS8(cmd, 11); // motion      (cmd+0xb)
  const bef = argS8(cmd, 12); // BefMot flag (cmd+0xc)
  if (slot < 0 || slot > 4) fail(`talkslot-oob:${slot}:${ctx.where()}`);
  ctx.emit({ k: 'talkchar', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
  const sl = ctx.ev.charSlots[slot];
  if (sl.char !== -1) return; // occupied: engine no-op (@0x13f7c6)
  const mot = shift === 1 ? s8(mot0 + 28) : mot0;
  sl.char = ch;
  sl.motion = mot;
  sl.action = bef === 1 ? s8(ctx.gs.getTalkCharBefMotData(ch, mot)) : mot;
}

function rop5HandleTalkCharLeave(ctx, cmd) { // SetTalkCharLeave(char) @0x111ee1 -> @0x13f868: slot found
  // by char (@0x13f656); skipping (u8[ev+8]) clears the slot at once,
  // otherwise it writes leave state 2 (@0x13f91a..0x13f920).
  const ch = argS8(cmd, 8);
  ctx.emit({ k: 'talkchar', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
  const i = ctx.ev.charSlots.findIndex((s) => s.char === ch);
  if (i < 0) return;
  if (ctx.ev.skip) ctx.resetCharSlot(i);
  else ctx.ev.charSlots[i].enter = 2;
}

function rop5HandleTalkCharMotion(ctx, cmd) { // SetTalkCharMotionByCharIndex @0x111ef1 -> @0x13f958:
  // (char s8@8, shiftFlag s8@9, motion s8@10, befFlag s8@11).
  const ch = argS8(cmd, 8);
  const shift = argS8(cmd, 9);
  const mot0 = argS8(cmd, 10);
  const bef = argS8(cmd, 11);
  ctx.emit({ k: 'talkchar', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
  const i = ctx.ev.charSlots.findIndex((s) => s.char === ch);
  if (i < 0) return;
  const mot = shift === 1 ? s8(mot0 + 28) : mot0;
  const sl2 = ctx.ev.charSlots[i];
  sl2.motion = mot;
  sl2.action = bef === 1 ? s8(ctx.gs.getTalkCharBefMotData(ch, mot)) : mot;
}

function rop5HandleTalkCharShake(ctx, cmd) { // SetTalkCharShake @0x111f0d -> @0x13f6f4: (char, x s8@10,
  // y s8@12, on = (s8@14 == 1) — the ==1 idiom @0x111f42; [0x92+i]/
  // [0x97+i]/[0x9c+i], params written even when off).
  const ch = ctx.qgS8(cmd, 8);
  const x = ctx.qgS8(cmd, 10);
  const y = ctx.qgS8(cmd, 12);
  const on = ctx.qg16u(cmd, 14) === 1; // ==1 idiom on the u16 (@0x111f42)
  ctx.emit({ k: 'talkchar', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
  const i = ctx.ev.charSlots.findIndex((s) => s.char === ch);
  if (i < 0) return;
  ctx.ev.charSlots[i].shake = { on, x, y };
}

function rop5HandleTalkCharAllLeave(ctx, cmd) { // SetTalkCharAllLeave @0x111f5f -> @0x13f93c
  ctx.emit({ k: 'talkchar', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
  for (let i = 0; i < 5; i++) {
    if (ctx.ev.charSlots[i].char === -1) continue;
    if (ctx.ev.skip) ctx.resetCharSlot(i);
    else ctx.ev.charSlots[i].enter = 2;
  }
}

function rop5HandleQteMiniRush(ctx, cmd) {
  // [p5-S13] RunQTE_MiniRush: the shared arm @0x11201c (StopSkip @0x11201e;
  // s16(u32@8) bars, u16@c win, u16@e lose, u32@0x10 unused) -> @0x149518 ->
  // ActivateQTE_MiniRush @0x11df5c. SYNC (tbh default @0x110522): no waiter;
  // the op145 parks that follow poll the singleton.
  // RunQTE_Slide @0x11201d (r6 0x8e -> @0x1495fc): arg0 is the
  // u32@8 word (sxth'd), @10-11 dead pad.
  ctx.qteCase(cmd, [ctx.qgT(cmd, 8), ctx.qg16(cmd, 12), ctx.qg16(cmd, 14), ctx.qgT(cmd, 16)]);
}

function rop5HandleQte5(ctx, cmd) {
  // RunQTE_Timing/Rush/AddQTE_MiniTab
  // @0x111f6b (r6 0x8c/0x8d/0x91 -> @0x149640/@0x14968c/@0x1494cc):
  // 4 sxth'd i16 + u32@16 sxth'd at the callee; StopSkip head.
  ctx.qteCase(cmd, [ctx.qg16(cmd, 8), ctx.qg16(cmd, 10), ctx.qg16(cmd, 12), ctx.qg16(cmd, 14), ctx.qgT(cmd, 16)]);
}

function rop5HandleQteTab143(ctx, cmd) {
  // RunQTE_Tab @0x111f6b (r6 0x8f -> @0x1495b0): arg1 sxtb.
  ctx.qteCase(cmd, [ctx.qg16(cmd, 8), ctx.qgS8(cmd, 10), ctx.qg16(cmd, 12), ctx.qg16(cmd, 14), ctx.qgT(cmd, 16)]);
}

function rop5HandleQteTab146(ctx, cmd) {
  // RunQTE_Tab @0x11208b (6 args with @4.0 / @5.0):
  ctx.qteCase(cmd, [ctx.qgT(cmd, 8), ctx.qg16(cmd, 12), ctx.qg16(cmd, 14), ctx.qg16(cmd, 16), ctx.qg16(cmd, 18), ctx.qg32(cmd, 20)]);
}

function rop5HandleStartFight(ctx, cmd) { // StartFight @0x1120f5 -> cGameInGameEvent::StartFight
  // CODE @0x140a14 (read this round): u8[ev+0x13d]=1, s32[ev+0x140]
  // = arg (the fail-script id; -1 sentinel @0x140ac0), the damage
  // byte gs[+0x2c1b0] := 10 (@0x140a1c/2e `movs r2,#0xa; strb`),
  // tail SetFightSpr(0) @0x140964. Sync (tbh default 0x01f2).
  ctx.ev.fightGate = true;
  ctx.ev.fightFailScript = i32(ctx.resolveOperand(cmd, 0, 'u32'));
  ctx.ev.fight = { damage: 10, countdown: ctx.ev.fight?.countdown ?? 0 };
  ctx.emit({ k: 'fight-start', failScript: ctx.ev.fightFailScript });
}

function rop5HandleAddFightValue(ctx, cmd) { // AddFightValue @0x11211f -> CODE @0x1409d8 (read this
  // round): `u8 gs[+0x1b0] += s8` clamped 0..10 (@0x1409f2-fe), arms
  // the 8-frame flash countdown u8[ev+0x144]=8 (@0x140a02), tail
  // SetFightSpr(0) @0x140a0a. minigame.js `addRoP5FightValue` is the
  // byte model; the park releases through `stepRoP5Fight`
  // (`ProcFightDamage` @0x140a90) in the poll below. [p5-AA] Z-H3.
  const val = ctx.qgS8(cmd, 8); // @0x112124-3c: gated u16@8 halfword, sxtb
  ctx.ev.fight = addRoP5FightValue(ctx.ev.fight?.damage ?? 0, val, 0);
  ctx.ev.fightBusy = true;
  ctx.emit({ k: 'fight', val, damage: ctx.ev.fight.damage });
}

function rop5HandleExitFight(ctx) { // ExitFight @0x11214b -> CODE @0x140a8c: clears the
  // [ev+0x13d] gate; sync.
  ctx.ev.fightGate = false;
  ctx.emit({ k: 'fight-exit' });
}

function rop5HandleStartInquiry(ctx, cmd) { // StartInquiry @0x112157 (StopSkip; text bank+u32@8 with
  // @4.0 tm, then 4 sxth'd i16 @12/14/16/18): opens the Inquiry form
  // (0x1f), arms [ev+0x15f] (poll @0x11036e -> @0x140c64).
  ctx.ev.skip = false;
  const text = ctx.resolveText(cmd, 0);
  const a = ctx.qg16(cmd, 12); const b = ctx.qg16(cmd, 14);
  const c = ctx.qg16(cmd, 16); const d = ctx.qg16(cmd, 18);
  ctx.ev.inquiryOpen = true;
  ctx.etimer1On(((b << 16) >> 16) * 1000); // StartInquiry ETimerOn(1, smulbb(b,1000)) @0x1490d4-f2
  ctx.emit({ k: 'inq-open', text, a, b, c, d });
}

function rop5HandleInquiryGauge(ctx, cmd) { // [p5-S04] P5-C22 SetInquiryGauge @0x1121bc (no StopSkip;
  // sxth @0x1121da) -> @0x140c3c: CheckExistForm(0x1f) @0x140c4c (closed
  // = no-op @0x140c50) -> SetGaugeMot(0,1,v) @0x17f014. The op==1 arm
  // NEVER writes the gauge [form+0x27e]; it marks the [max(0,g-v),+min(v,g))
  // preview cells with sprite motion 0x13 (host view). Sync (tbh 0x110522).
  const v = ctx.qg16(cmd, 8);
  ctx.emit({ k: 'inq-gauge', v, applied: ctx.gs.isInquiryFormOpen(), side: 0, gaugeOp: 1 });
}

function rop5HandleInquiryAns(ctx, cmd) { // SetInquiryAns @0x1121e9 (StopSkip; 7 sxth'd i16 @8..20;
  // @0x1493e8 -> form 0x1f), arms [ev+0x161] (poll @0x110376 -> @0x140c76).
  ctx.ev.skip = false;
  const answers = [];
  for (let i = 0; i < 7; i++) answers.push(ctx.qg16(cmd, 8 + i * 2));
  ctx.ev.inquiryAns = true;
  ctx.emit({ k: 'inq-ans', answers });
}

function rop5HandleInquiryDamage(ctx, cmd) { // SetInquiryDamage @0x112265 -> CODE @0x14944c (read this
  // round): teardown `bl #0x1492f0(ev, 0x1f)` @0x149456, then the
  // park byte [ev+0x162]=1 is written ONLY when the Inquiry form
  // (0x1f) EXISTS (@0x14946a `cbz` past @0x149478; form check via
  // @0x13e5ac) — a closed inquiry passes SYNC (the old unconditional
  // arm invented a park the engine never takes). The a1<0 leg
  // (@0x149476 bge) also arms [ev+0x164]=8 + SetFightSpr(0) @0x140964.
  const a = ctx.qg16(cmd, 8);
  const b = ctx.qg16(cmd, 10);
  const armed = ctx.gs.isInquiryFormOpen();
  if (armed) {
    ctx.ev.inqDamageBusy = true;
    ctx.ev.inqDamage = { armed: true, a, b };
  } else {
    ctx.ev.inqDamage = { armed: false, a, b };
  }
  ctx.emit({ k: 'inq-damage', a, b, armed, sprRefresh: b < 0 });
}

function rop5HandleCloseInquiry(ctx) { // CloseInquiry @0x149494 (parks only if form open)
  if (ctx.gs.isInquiryFormOpen()) ctx.ev.inquiryClosing = true;
  ctx.emit({ k: 'inquiry-close' });
}

function rop5HandleSetClue(ctx, cmd) { // SetClue @0x1122a6 (P5-BA/[p5-S04]): StopSkip @0x10ffb2,
  // operands sxth(u16@8)/sxth(u16@10) (@0x1122d6-d8), tail `b @0x146488`
  // SetClue -> StartClue @0x17fac0: row = SET_25 [xls+0x50] + a*24
  // (s16[+0] icon set, s8[+2] slot count @0x17fae0), [0x30]=b (@0x17fadc),
  // SetCluePoint @0x17fa88 clears [0x25..0x29] (@0x17fa9c), [0x2f]=0,
  // [0x2a]=count, [0x2b]=0 (SetClueValue @0x17fa2a-2e), SetState(1)
  // (@0x17fa6a); [0x24]=1 (@0x17fae8); sound 0x4d. The thread parks on
  // ProcClue (@0x110392 -> @0x140dd4 -> @0x17fb78).
  ctx.ev.skip = false; // StopSkip @0x1122a8
  const a = ctx.qg16(cmd, 8);
  const b = ctx.qg16(cmd, 10);
  const count = s8(ctx.gs.getClueSlotCount(a)); // sxtb @0x17fae0
  ctx.ev.clueFireId = b; // [0x30] @0x17fadc
  ctx.ev.clueRevealed.fill(0); // SetIsSearchClue @0x17fa9c
  ctx.ev.clueSlots = count & 0xff; // [0x2a] @0x17fa2a
  ctx.ev.clueAcquired = 0; // [0x2b] @0x17fa2e
  ctx.setClueState(1); // [0x2f]=0 @0x17faa4, [0x2e]=1 @0x17fab2
  ctx.ev.clueActive = true; // [0x24] @0x17fae8
  ctx.ev.clueRow = a; // AddClue's SET_25 row index (@0x17fad2)
  ctx.ev.clueSet = typeof ctx.gs.getClueIconSet === 'function' ? s16(ctx.gs.getClueIconSet(a)) : -1; // StartClue @0x17fad6 ldrh + sxth @0x17fade
  ctx.emit({ k: 'clue', name: ctx.opName(cmd.op), a, b, slots: count, closeUiForm: 0x19, soundId: 0x4d });
}

function rop5HandleGetClue(ctx, cmd) { // GetClue @0x1122e6: StopSkip @0x1122e8; operand sxtb(u16@8)
  // @0x11230e -> @0x140dac -> GameEvSpClue::GetClue @0x17fb38. When the
  // slot [0x25+i] is already set: SetClueState(0), no sound @0x17fb46.
  // Otherwise SetClueState(2) @0x17fb50, [0x2c]=i @0x17fb58, [0x25+i]=1
  // @0x17fb5e, sound 0x4e (@0x17fb6e). Parks on ProcClue state 2.
  ctx.ev.skip = false; // StopSkip @0x1122e8
  const slot = ctx.qgS8(cmd, 8); // sxtb @0x11230e
  if (slot < 0 || slot > 4) fail(`clue-slot-oob:${slot}:${ctx.where()}`);
  const already = ctx.ev.clueRevealed[slot] !== 0; // [0x25+slot] @0x17fb40-44
  if (already) ctx.setClueState(0); // @0x17fb46-4c
  else { ctx.setClueState(2); ctx.ev.clueSel = slot; ctx.ev.clueRevealed[slot] = 1; } // @0x17fb50-5e
  ctx.emit({ k: 'clue-get', slot, already, soundId: already ? null : 0x4e });
}

function rop5HandleEndClue(ctx, cmd) { // EndClue @0x11231c -> @0x140dc0 -> GameEvSpClue::EndClue
  // @0x17fb08: [0x24]=0 (@0x17fb10), image freed, SetClueState(0). Sync.
  ctx.ev.clueActive = false;
  ctx.setClueState(0);
  ctx.emit({ k: 'clue-end', name: ctx.opName(cmd.op) });
}

function rop5HandleStartSubs(ctx, cmd) { // StartSubs @0x112329 (no StopSkip; idx = sxth(u32@8),
  // text bank+u32@12 with @4.0 tm, n = i16@16) -> @0x149b98: sets
  // [0x181]=1/[0x182]=10 and opens the subs form (0x22). Poll
  // @0x11039a -> @0x140e38 (form exists + film/answer state running).
  // [p5-DA] the ENGINE does not park at op158: StartSubs @0x149b98
  // arms the meter and the busy byte but leaves [form+0x116] (the
  // SetSubsState chain) at 0, and `GameEvSpSubs::ProcSubs` @0x1803d0
  // returns DONE for state 0 or 10 (@0x1803d8-e: the plain-ADC ==1
  // idiom on state==10, ORed with state==0 @0x1803e4-8, cbnz -> @1).
  // The state chain is armed to 4 by SetQuestion (@0x1805ae
  // `SetSubsState(4,1)`) — the op160 leg. So the park holds from
  // op160 (the quiz), not from the form open.
  const idx = ctx.qgT(cmd, 8);
  const text = ctx.resolveText(cmd, 1);
  const n = ctx.qg16(cmd, 16);
  ctx.ev.subsOpen = true;
  ctx.ev.subsBusy = false; // [0x181] @0x149bb6 is NOT the polled byte — the
  // poll reads the state chain; busy is cleared by EndSubs @0x149b82
  ctx.ev.subsMeter = 10; // [ev+0x182] = 10 @0x149b9e-a0
  ctx.emit({ k: 'subs-start', idx, text, n });
}

function rop5HandleChangeFilmMot(ctx, cmd) { // ChangeFilmMot @0x11236f (no StopSkip; i16@8) -> @0x140de8
  // (film proc while the subs form is open); shares the subs poll.
  ctx.emit({ k: 'subs-film-mot', mot: ctx.qg16(cmd, 8) });
}

function rop5HandleSetSubsQuestion(ctx, cmd) { // SetSubsQuestion @0x11239b (StopSkip; a i16@8, text =
  // bank + SIGNED u16@10, b/c/d i16@12/14/16) -> @0x1493ac (form 0x22).
  // [p5-DA] SetQuestion @0x18045c ARMS the chain: state 4 (@0x1805ae
  // `SetSubsState(4,1)`) — ProcSubs now returns 0 (not done) until the
  // player's clue tap runs 4->5->11(verdict popup)->...->9->10, so the
  // thread holds HERE (the form-exists gate @0x1493ca cbz: with no
  // mounted form the op passes sync — the port's park lifts anyway the
  // frame the view closes/EndSubs clears).
  ctx.ev.skip = false;
  const a = ctx.qg16(cmd, 8);
  const text = ctx.resolveText(cmd, 1);
  const b = ctx.qg16(cmd, 12); const c = ctx.qg16(cmd, 14); const d = ctx.qg16(cmd, 16);
  if (ctx.ev.subsOpen) ctx.ev.subsBusy = true; // form-exists gate @0x1493ca
  ctx.emit({ k: 'subs-question', a, text, b, c, d });
}

function rop5HandleAddSubsDamage(ctx, cmd) { // AddSubsDamage @0x112420 (no StopSkip; sxth @0x11243e) ->
  // @0x140e0c: [0x182] = uxtb([0x182] - d); sxtb < 0 -> 0, > 10 -> 10
  // (@0x140e1c-26); [0x183] = 8 (@0x140e2a-2e); SetFightSpr(1) @0x140e32.
  // Parks on ProcSubsDamage @0x1103a2 -> 8 polls (pollThreadOp below).
  const d = ctx.qg16(cmd, 8); // sxth @0x11243e
  const raw = s8((ctx.ev.subsMeter - d) & 0xff); // @0x140e0c-1a
  ctx.ev.subsMeter = raw < 0 ? 0 : (raw > 10 ? 10 : raw); // @0x140e1c-26
  ctx.ev.subsShake = 8; // @0x140e2a-2e
  ctx.emit({ k: 'subs-damage', delta: d, meter: ctx.ev.subsMeter, shake: 8, fightSpr: 1 });
}

function rop5HandleEndSubs(ctx, cmd) { // EndSubs @0x11244c (no StopSkip; u16 operand normalized to
  // bool @0x11246a-70) -> @0x149b5c: SetDeadAllEventUiForm(0x22)
  // @0x149b64; b==0 -> [0x181]=0 + ManageShowForm(0,0x22,0) close
  // @0x149b82-8e; b!=0 -> CheckExistForm(0x22) then SetEndSucMot
  // @0x149b7c (state 12 success motion). Thread rule is the SEPARATE
  // halfword==1 leaf @0x1106de.
  const raw = (cmdU8(cmd, 4) & 1)
    ? ctx.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, 8)) & 0xffff
    : cmdU16(cmd, 8);
  const success = raw !== 0; // @0x11246a-70 adds/it ne/movs
  if (success) { if (ctx.ev.subsOpen) ctx.ev.subsBusy = true; } // SetEndSucMot @0x149b7c
  else { ctx.ev.subsBusy = false; ctx.ev.subsOpen = false; } // @0x149b82-8e
  ctx.emit({ k: 'subs-end', success, deadForms: [7, 6, 2, 26, 27, 18, 19, 22, 31, 25, 72] });
}

function rop5HandleStartInsight(ctx, cmd) { // StartInsight @0x11247d (StopSkip; 4 x i16 @8..14,
  // u32@16 (stacked full), text bank+u32@20 with @4.0 tm) -> @0x148e4c:
  // insight form 0x16, arms [ev+0x184] (poll @0x1103aa -> @0x140ea0).
  ctx.ev.skip = false;
  const a = ctx.qg16(cmd, 8); const b = ctx.qg16(cmd, 10);
  const c = ctx.qg16(cmd, 12); const d = ctx.qg16(cmd, 14);
  const e = ctx.qg32(cmd, 16);
  const text = ctx.resolveText(cmd, 5);
  // [p5-S05] StartInsight @0x148e82-8c: c == -1 re-reads [ev+0x185]
  // (ldrsb), else the operand is the candle count.
  const candles = c === -1 ? s8(ctx.ev.insightCandles) : c;
  ctx.ev.insightBusy = true;
  ctx.emit({ k: 'insight-start', a, b, c, d, e, text, candles });
}

function rop5HandleContinueInsight(ctx, cmd) { // ContinueInsight @0x1124f0 (StopSkip @0x1124f2; four sxth'd
  // i16 @8..14 @0x112530-38) -> @0x148de0: reuse/mount insight form
  // 0x16, SetInsight(a,b,currentCandles,c,d,NULL) @0x17cdc8 (candles =
  // ldrsb [ev+0x185] @0x148e1c), SetInsightState(1), [0x184]=1,
  // [0x160]=1. Parks on the insight poll @0x1103aa.
  ctx.ev.skip = false; // StopSkip @0x1124f2
  const a = ctx.qg16(cmd, 8); const b = ctx.qg16(cmd, 10);
  const c = ctx.qg16(cmd, 12); const d = ctx.qg16(cmd, 14); // sxth @0x112530-38
  const candles = s8(ctx.ev.insightCandles); // @0x148e1c
  ctx.ev.insightBusy = true; // [0x184]=1 @0x148e3a
  ctx.emit({ k: 'insight-continue', a, b, c, d, candles, insightState: 1 });
}

function isFadeRamping(f) {
  return Boolean(f && f.counter < f.limit);
}

function snapRoP5FadeLayer(ev, layer) {
  const f = ev.fade[layer];
  if (!f) return;
  if (f.flag === 2) f.counter = f.limit;
  else ev.fade[layer] = null;
}

function stepRoP5FadePoll(ev, layer) {
  const f = ev.fade[layer];
  if (!f) {
    if (!isFadeRamping(ev.fade[0]) && !isFadeRamping(ev.fade[1])) ev.fadeBusy = false;
    return true;
  }
  if (ev.skip || f.counter >= f.limit) {
    snapRoP5FadeLayer(ev, layer);
    if (!isFadeRamping(ev.fade[0]) && !isFadeRamping(ev.fade[1])) ev.fadeBusy = false;
    return true;
  }
  f.counter += 1;
  if (f.counter >= f.limit) {
    snapRoP5FadeLayer(ev, layer);
    if (!isFadeRamping(ev.fade[0]) && !isFadeRamping(ev.fade[1])) ev.fadeBusy = false;
    return true;
  }
  return false;
}

function rop5CapScenarioTimerOnResume(t, elapsed, policy) {
  if (!(t.duration > 0) || !(t.initialDuration > 0)) return;
  if (!applyRoP5Patch(policy, 'ROP5-B14', 'vm.timerResumeCap', { duration: t.duration, initialDuration: t.initialDuration })) {
    return;
  }
  const maxDur = elapsed + t.initialDuration;
  if (t.duration > maxDur) t.duration = maxDur;
}

function rop5HandleFadeState(ctx, cmd) { // SetFadeState*
  const { op } = cmd;
  const a = ctx.cmdArgs(cmd); // [c1, c2, c3, extra]
  const layer = op >= 168 ? 1 : 0; // op167 (chan 2) is LAYER 0 with 165/166
  const flag = op === 165 || op === 168 ? 2 : 1; // @0x112584-a0 ADC+remap
  if (op === 167 && ctx.gstate.loadNextMap !== -1 && ctx.gstate.firstExecCount !== 2) {
    ctx.emit({ k: 'fadestate', ch: layer, flag, args: a, op, gated: true });
    return;
  }
  ctx.ev.fade[layer] = {
    flag,
    limit: Math.max(0, a[3] | 0),
    counter: 0,
    r: Math.min(255, Math.max(0, a[0] | 0)), // c1 = RED (@0x18ec30 R->byte0)
    g: Math.min(255, Math.max(0, a[1] | 0)),
    b: Math.min(255, Math.max(0, a[2] | 0)),
  };
  ctx.ev.fadeBusy = true;
  ctx.emit({ k: 'fadestate', ch: layer, flag, args: a, op });
}

function rop5HandleBgEffect(ctx, cmd) {
  ctx.ev.bgBusy = true;
  const rawArgs = ctx.cmdArgs(cmd);
  const args = cmd.op === 184 && rawArgs.length >= 6
    && !applyRoP5Patch(ctx.patchPolicy, 'ROP5-B04', 'vm.op184DurationOperand', { frames: rawArgs[3], blue: rawArgs[2] })
    ? [rawArgs[0], rawArgs[1], rawArgs[2], rawArgs[2], rawArgs[4], rawArgs[5]]
    : rawArgs;
  ctx.emit({ k: 'bgeffect', name: ctx.opName(cmd.op), args });
}

function rop5HandleFocusLine(ctx, cmd) {
  ctx.ev.focusBusy = true;
  ctx.emit({ k: 'focusline', args: ctx.cmdArgs(cmd) });
}

function rop5HandleFxEmit(ctx, cmd) {
  ctx.emit({ k: 'fx', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleFxBusy(ctx, cmd) {
  ctx.ev.fxBusy[cmd.op] = true;
  ctx.emit({ k: 'fx', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleDeadScreen(ctx, cmd) { // SetDeadScreen @0x112947 -> CODE @0x142308: the installer
  // passes r1 = (u16@8 == 1) (`sub/rsbs/adc` @0x11296c-7a) and the
  // callee maps it `cmp r1,#0; ite eq; moveq #4; movne #0`
  // (@0x142308-0e): operand 1 -> state 0, else 4 ([p5-S14] P5-C70
  // F-02). [ev+0x218]=a1 is the ART ADDEND, [0x215]=[0x216]=1
  // (@0x142318-26). The park releases when the DRAW stage clears
  // [0x215] (states 3/-1, @0x1421b8-d6): boot.js runs that screen.
  const a0 = ctx.qg16u(cmd, 8);
  const a = a0 === 1;
  const b = ctx.qg16(cmd, 10);
  const c = s8(cmdU8(cmd, 12));
  ctx.ev.dead = roP5SetDeadScreen(a0, b, c);
  ctx.ev.deadBusy = true;
  ctx.emit({ k: 'deadscreen', a, b, c, state: ctx.ev.dead.state, artAddend: ctx.ev.dead.artAddend });
}

function rop5HandleFxEnable(ctx, cmd) { // SetFire/VignettingEffectEnable(arg==1) @0x11298a
  const v = rop5OpIndirectU16(ctx, cmd, 8);
  ctx.emit({ k: 'fx', name: ctx.opName(cmd.op), enabled: (v & 0xffff) === 1 });
}

function rop5HandleSetEffSprite(ctx, cmd) { // SetEffSprite @0x140fc4: SLOT = s8@0xd direct (0..2),
  // id = sxth(@8, indirect-aware). Occupied slots free first @0x140fe4.
  const id = rop5OpIndirectS16(ctx, cmd, 8);
  const slot = s8(cmdU8(cmd, 13));
  if (slot < 0 || slot > 2) fail(`effslot-oob:${slot}:${ctx.where()}`);
  ctx.ev.effSlots[slot] = { id };
  ctx.emit({ k: 'effsprite', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleChangeEffSpriteMot(ctx, cmd) { // ChangeEffSpriteMot: no alloc @0x141094
  ctx.emit({ k: 'effsprite', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleDeleteEffSprite(ctx, cmd) { // DeleteEffSprite: frees by ID @0x141164 (argv1: fade mode)
  const id = rop5OpIndirectS16(ctx, cmd, 8);
  const at = ctx.ev.effSlots.findIndex((s) => s !== null && s.id === id);
  if (at >= 0) ctx.ev.effSlots[at] = null;
  ctx.emit({ k: 'effsprite-del', args: ctx.cmdArgs(cmd) });
}

function rop5HandleFixEffSpr(ctx, cmd) {
  ctx.emit({ k: 'fixeffspr', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleEffDelay(ctx) {
  ctx.emit({ k: 'effdelay' }); // parks on ProcEffDelay
}

function rop5HandleStartStaff(ctx) { // StartStaff @0x113574 (P5-BA): tail `b @0x14992c`, NO
  // StopSkip. [ev+0x1f8]=1 @0x149936; row count = GetXlsCount(0x26)
  // (SET_38, @0x149940) stored [ev+0x1ea]; limit = (draw height @0x1812e0)
  // - 0x3c stored [ev+0x1ec] (@0x14995a); rows spawn @0x141648; tail UI
  // form 0x48 (@0x149250 show + @0x1492f0). THREAD op: tbh arm
  // @0x11041c -> @0x14163c = `[ev+0x1f8]^1` — done when the byte is
  // cleared at @0x1497c6 (staff teardown; the DRAW-side staff proc
  // @0x149878: FillFullAlphaRect @0x181804, scroll @0x1415a0, spawn
  // @0x1416f0 — the rows staff.js paints). [p5-S14] P5-C71: boot.js
  // mounts the roll on this event, draws/steps it in the Render stage
  // and calls resolveStaff when InitStaff empties the list.
  ctx.ev.staffBusy = true; // [ev+0x1f8] @0x149936
  ctx.emit({ k: 'staff-start', form: 0x48, rowSet: 0x26 });
}

function rop5HandleCutIn(ctx, cmd) { // SetCutIn* @0x1417c5
  // style = op-197 (attack/def/special/eye), char = u16@8 (@0x141828
  // smulbb x52 CHARACTER row read), side = s8@10 (0/1). THREAD op parks
  // on ProcCutIn @0x1418d5; the cut-in ends on sprite-1 IsEnd wrap
  // (@0x141d08) or skip. The model is cutin.js (P5-BB); boot mounts it.
  const char = ctx.qg16u(cmd, 8);
  const side = ctx.qgS8(cmd, 10);
  ctx.ev.cutinBusy = true;
  ctx.emit({ k: 'cutin', name: ctx.opName(cmd.op), style: cmd.op - 197, char, side, args: ctx.cmdArgs(cmd) });
}

function rop5HandleCloseup(ctx, cmd) { // SetCloseup @0x141dd5: arg0 show (u16@8: 1 show / 0 hide),
  // arg1 id (u16@0xa, 0..54). THREAD op parks on ProcCloseup @0x141e19;
  // done when the sprite action <= 0 (loop keeps the art up until a hide).
  // [p5-S14 review] F-18: the installer passes show = (u16@8 == 1) (`sub r0,r1,#1; rsbs r1,r0,#0;
  // adc r1,r1,r0` @0x112bf8-0x112c00, the == 1 idiom) and the id `sxth` (@0x112bfc): an operand 2
  // takes the hide path. The 223 shipped op201s are direct 0/1 with ids 0..54.
  const show = ctx.qg16u(cmd, 8);
  const id = ctx.qg16(cmd, 10);
  ctx.ev.closeupBusy = true;
  ctx.emit({ k: 'closeup', show: show === 1, id, args: ctx.cmdArgs(cmd) });
}

function rop5HandleStopSkip(ctx) { // StopSkip
  ctx.ev.skip = false;
  ctx.emit({ k: 'stop-skip' });
}

function rop5HandleSetMainChar(ctx, cmd) { // SetMainCharacter @0x112c1c: id = u16@8 (var-indirect on
  // @4.0 like op205, but no closure instance sets @4.0) -> strb & 0xff
  // at GameSwitch+0x26 (@0x11a7fa); the chars emit is unchanged.
  const mraw = rop5OpIndirectU16(ctx, cmd, 8);
  ctx.gs.setMainCharacter(mraw & 0xff);
  ctx.emit({ k: 'chars', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleSetPopupChar(ctx, cmd) { // SetPopupChar @0x112c4c: direct s8@8/s8@9/u8@10 reads
  const a = s8(cmdU8(cmd, 8));
  const id = s8(cmdU8(cmd, 9));
  const flag = cmdU8(cmd, 10);
  // ShowPopup(kind 5, id) @0x1461dc iff a==1 && flag==1; the char
  // call (0x11a878) is unconditional.
  const shown = a === 1 && flag === 1;
  if (shown) ctx.ev.popup = true;
  ctx.emit({ k: 'popup-char', id, flag: s8(flag), shown });
}

function rop5HandleSetSwitchEvent(ctx, cmd) { // [p5-DA] SetSwitchEvent @0x112c88
  let id;
  if (cmdU8(cmd, 4) & 1) {
    const varIdx = applyRoP5Patch(ctx.patchPolicy, 'ROP5-B22', 'vm.op205IndirectIndex', { op: cmd.op })
      ? argU16(cmd, 8)
      : cmdU32(cmd, 8);
    id = s16(ctx.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, varIdx) & 0xffff);
  } else {
    id = s16(argU16(cmd, 8)); // direct u16@8 (@0x112c8e)
  }
  const val = s8(cmdU8(cmd, 10));
  ctx.gs.setSwitchEvent(id, val);
  ctx.emit({ k: 'scene', name: ctx.opName(cmd.op), args: ctx.cmdArgs(cmd) });
}

function rop5HandleNetWait208(ctx, cmd) { // net wait @0x112d35 (PG-01)
  ctx.ev.skip = false; // StopSkip @0x112d36
  ctx.eng.netFlag = false; // strb 0,[eng+0x36d] @0x112d4c
  // StartNetwork(0x1f, sxth GS+0) @0x112dd0..0x112dd2; omits SetGoMainMenu (unlike op83).
  ctx.emit({
    k: 'network', req: 0x1f, clearChapter: true, goMainMenu: false, args: ctx.cmdArgs(cmd),
  });
}

function createETimerLane() {
  return { duration: -1, initialDuration: -1, start: -1, accum: -1, paused: false };
}

function etimerElapsed(lane, nowMs) { // ETimerDraw @0x1402b2-32e
  return lane.paused ? lane.accum : lane.accum + (nowMs - lane.start);
}

function etimerInit(lane) { // ETimerInit @0x140064
  lane.duration = -1; lane.initialDuration = -1; lane.start = -1; lane.accum = -1; lane.paused = false;
}

function etimerPause(lane, pause, nowMs) { // ETimerPause @0x1400e8
  if (lane.duration < 1) return; // @0x140104-0a
  const p = Boolean(pause);
  if (lane.paused === p) return; // @0x14010e-12
  lane.paused = p; // @0x140114
  if (p) lane.accum += nowMs - lane.start; // @0x140118-5a
  else lane.start = nowMs; // @0x140160-7c
}

function etimerOn(lane, ms, nowMs) { // ETimerOn @0x140184 (lands PAUSED: On then Pause(1))
  lane.duration = ms; lane.initialDuration = ms; lane.start = nowMs; lane.accum = 0;
  etimerPause(lane, false, nowMs);
  etimerPause(lane, true, nowMs);
}

function etimerAdd(lane, ms, nowMs = 0, patchPolicy = null) { // ETimerAdd @0x140212
  if (!(lane.duration > 0)) return;
  const delta = (ms << 16) >> 16;
  lane.duration += delta;
  if (!(lane.duration > 0)) { lane.duration = 0; return; }
  if (delta > 0 && lane.initialDuration > 0
    && applyRoP5Patch(patchPolicy, 'ROP5-B14', 'vm.etimerResumeCap', { delta, duration: lane.duration, initialDuration: lane.initialDuration })) {
    const el = etimerElapsed(lane, nowMs);
    const maxDur = el + lane.initialDuration;
    if (lane.duration > maxDur) lane.duration = maxDur;
  }
}

function etimerExpired(lane, nowMs) { // ETimerDraw return @0x1403fc-0e
  return lane.duration < 0 ? false : etimerElapsed(lane, nowMs) >= lane.duration;
}

function etimerState(lane, nowMs) {
  if (lane.duration < 0) return null;
  const el = etimerElapsed(lane, nowMs);
  return Object.freeze({
    durationMs: lane.duration,
    elapsedMs: el,
    remainMs: el >= lane.duration ? 0 : lane.duration - el,
    paused: lane.paused,
  });
}

function rop5RunChapterClear83(ctx, cmd) { // op83 @0x11109a: StopSkip + SetGoMainMenu + netFlag = false
  let chapter = cmdU32(cmd, 8);
  if (cmdU8(cmd, 4) & 1) chapter = ctx.readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, chapter);
  ctx.ev.skip = false; // StopSkip @0x11109c
  ctx.eng.netFlag = false;
  ctx.ev.goMainMenu = true; // SetGoMainMenu @0x111166
  ctx.emit({ k: 'chapter-clear', chapter });
}

function rop5RunSelectStart102(ev, cmd, resolveOperand, emit, nowMs) {
  // SetSelectStart(a,b,c,d,e) @0x147535: [0xf6]=kind, [0xf4]=mode, [0xfc]=default branch, [0x100]=a5.
  const a = resolveOperand(cmd, 0, 'i16');
  const b = resolveOperand(cmd, 1, 's8');
  const c = resolveOperand(cmd, 2, 'i16');
  const d = resolveOperand(cmd, 3, 'i16');
  const e = resolveOperand(cmd, 4, 'i16');
  ev.selectOptions = [];
  ev.selectDefault = d;
  ev.printBox.show = 0; // ShowPrintWindow(0,0) @0x14753e
  const s = ev.select;
  s.kind = a; s.mode = b; s.timerSec = c; s.defaultBranch = d; s.a5 = e;
  s.question = null; s.answers = []; s.answer = null;
  if (c > 0) etimerOn(ev.choiceTimer, c * 1000, nowMs); // ETimerOn(0, c*1000) @0x14757e -> @0x1401ee (starts PAUSED)
  else etimerInit(ev.choiceTimer); // @0x147590: timerSec <= 0 -> duration = -1
  emit({ k: 'select-start', a, b, c, d, e });
}

function rop5HandleSwitchExtra209(ctx, cmd) { // SetSwitchExtra(kind 0, sxth), no netFlag touch @0x112df8
  // [p5-HA] GD-H3: shares the op210 branchlet; kind = (op+47)&0xff @0x112e2a
  // (op209 -> 0), idx = sxth(u16@8), val = 1 (@0x112e40). op209's rsbs/adc
  // idiom @0x112df8 is constant-0, so NO [eng+0x36d] arm and no thread.
  const v = rop5OpIndirectS16(ctx, cmd, 8);
  ctx.gs.setSwitchExtra?.((cmd.op + 47) & 0xff, v, 1);
  ctx.emit({ k: 'switch-extra', name: ctx.opName(cmd.op), args: [v] });
}

function rop5HandleFlashLight(ctx, cmd) { // ActivateFlashLight @0x117818 (case @0x113728): the single
  // i8@8 operand a1 arms the slm flashlight. THREAD op: first activation
  // lands on the idle state (0/1) -> done at once; a re-activation on a
  // live instance enters a transition (2/3) which the poll ramps to idle
  // (@0x110478 -> ProcForScriptEvent @0x117355, field.js roP5FlashPollDone).
  const a1 = s8(cmdU8(cmd, 8));
  ctx.ev.flash = roP5FlashActivate(ctx.ev.flash ?? createRoP5FlashLight(), a1);
  ctx.emit({ k: 'flashlight', a1 });
}

const GAME_CASE2_HANDLERS = Object.freeze({
  109: rop5HandlePopupColl, 110: rop5HandlePopupColl, 111: rop5HandlePopupColl, 112: rop5HandlePopupColl,
  113: rop5HandlePopupItem,
  114: rop5HandleItemIdx, 115: rop5HandleItemIdx,
  116: rop5HandleMenuLock,
  117: rop5HandleSwitchExtra117, 118: rop5HandleSwitchExtra117,
  119: rop5HandleSaveNet, 121: rop5HandleSaveNet,
  120: rop5HandleSaveLoadData, 122: rop5HandleSaveLoadData, 123: rop5HandleSaveLoadData,
  124: rop5HandleEmitScene,
  125: rop5HandleDelayFrames,
  126: rop5HandleDelayMs,
  127: rop5HandleObjBusy, 128: rop5HandleObjBusy, 129: rop5HandleObjBusy,
  130: rop5HandleObjEmit, 131: rop5HandleObjEmit, 133: rop5HandleObjEmit, 134: rop5HandleObjEmit,
  132: rop5HandleMapBackScp,
  135: rop5HandleTalkCharSet,
  136: rop5HandleTalkCharLeave,
  137: rop5HandleTalkCharMotion,
  138: rop5HandleTalkCharShake,
  139: rop5HandleTalkCharAllLeave,
  140: rop5HandleQte5, 141: rop5HandleQte5, 145: rop5HandleQte5,
  142: rop5HandleQteMiniRush, 144: rop5HandleQteMiniRush,
  143: rop5HandleQteTab143,
  146: rop5HandleQteTab146,
  147: rop5HandleStartFight,
  148: rop5HandleAddFightValue,
  149: rop5HandleExitFight,
  150: rop5HandleStartInquiry,
  151: rop5HandleInquiryGauge,
  152: rop5HandleInquiryAns,
  153: rop5HandleInquiryDamage,
  154: rop5HandleCloseInquiry,
  155: rop5HandleSetClue,
  156: rop5HandleGetClue,
  157: rop5HandleEndClue,
  158: rop5HandleStartSubs,
  159: rop5HandleChangeFilmMot,
  160: rop5HandleSetSubsQuestion,
  161: rop5HandleAddSubsDamage,
  162: rop5HandleEndSubs,
  163: rop5HandleStartInsight,
  164: rop5HandleContinueInsight,
  165: rop5HandleFadeState, 166: rop5HandleFadeState, 167: rop5HandleFadeState, 168: rop5HandleFadeState, 169: rop5HandleFadeState,
  170: rop5HandleBgEffect, 174: rop5HandleBgEffect, 175: rop5HandleBgEffect, 183: rop5HandleBgEffect, 184: rop5HandleBgEffect, 185: rop5HandleBgEffect,
  171: rop5HandleFocusLine,
  172: rop5HandleFxEmit, 173: rop5HandleFxEmit, 176: rop5HandleFxEmit, 180: rop5HandleFxEmit, 182: rop5HandleFxEmit, 194: rop5HandleFxEmit,
  177: rop5HandleFxBusy, 178: rop5HandleFxBusy, 179: rop5HandleFxBusy, 181: rop5HandleFxBusy,
  186: rop5HandleDeadScreen,
  187: rop5HandleFxEnable, 188: rop5HandleFxEnable,
  189: rop5HandleSetEffSprite,
  190: rop5HandleChangeEffSpriteMot,
  191: rop5HandleDeleteEffSprite,
  192: rop5HandleFixEffSpr, 193: rop5HandleFixEffSpr,
  195: rop5HandleEffDelay,
  196: rop5HandleStartStaff,
  197: rop5HandleCutIn, 198: rop5HandleCutIn, 199: rop5HandleCutIn, 200: rop5HandleCutIn,
  201: rop5HandleCloseup,
  202: rop5HandleStopSkip,
  203: rop5HandleSetMainChar,
  204: rop5HandleSetPopupChar,
  205: rop5HandleSetSwitchEvent,
  206: rop5HandleEmitScene, 207: rop5HandleEmitScene,
  208: rop5HandleNetWait208,
  209: rop5HandleSwitchExtra209,
  210: rop5HandleSwitchExtra210,
  247: rop5HandleFlashLight,
});

/**
 * Create a pure cflScript session. `chunks` maps chunk index ->
 * `{ bytes, bank, count }` (the streams.json/bin shape). `gameState`
 * answers the ROP5_VM_GAME_QUERIES seam (default: every query throws
 * `unknown-game-query:<name>`). `rng` returns a u32 (IfRand/RandN).
 */
function createScenarioTimerLane(paused) {
  return paused
    ? { duration: -1, initialDuration: -1, start: -1, accum: -1, show: false, paused: true, id: -1, cpMs: -1, cpId: -1, cpAbs: false, motion: null, remain: 0 }
    : { duration: -1, initialDuration: -1, start: -1, accum: -1, paused: false, id: -1, remain: 0 };
}

export function createRoP5Session({ chunks, gameState = null, rng = null } = {}) {
  if (!chunks) fail('chunks is required');
  const store = createChunkStore(chunks);
  const gs = { ...throwingGameState(), ...(gameState || {}) };
  const sessionPatchPolicy = arguments[0]?.patchPolicy ?? gs.patchPolicy ?? null;
  const rand32 = rng || (() => Math.floor(Math.random() * 0x100000000));

  // ---- engine singleton state (cScriptEngine @0x10ffb9) ----
  const eng = {
    flags: 0, // [eng+0xc]
    pending: 0, // [eng+8]
    queue: [], // FIFO at [eng+0x14]
    stacked: [], // FIFO at [eng+0x10]
    groupOpen: false, // [eng+0x18]
    threadOps: [], // [eng+0x1c], cap 200
    sametimeOps: [], // [eng+0x344], cap 10
    sametimeFlag: false, // [eng+0x340]
    netFlag: true, // [eng+0x36d], set by GetInstance @0x11000c
    fileNo: [0, 0], // per-control file ([0x6a]/[0x68]); control 1 always 0
  };
  // ---- cGameManager script flag + in-game state ----
  let gmFired = false; // [gm+0x58]
  const gstate = {
    mode: 0, // [state+0x2e]: field (0), event (1), map-load (3/4), menu (5)
    formSerial: 0, // MakeInGameForm @0x150814: one construct on each return to 0
    defOffset: 0, // [state+0x20]
    defLocked: false, // [state+0x24]
    loadNextMap: -1, // [state+0x18] (InitStateParam @0x14f14a)
    curMap: -1, // [state+0x14] (InitStateParam @0x14f14a; op75/76/250/LoadEandD write it)
    firstExecCount: 0, // [state+0x25]: CTor strb 0 @0x14f5b4; RunEventScript b1 tail @0x150f56-66 (read by SetFadeState chan 2 @0x13fdca, S16)
    p1c: -1, // [state+0x1c] (SetSubField show @0x14f198 / InitStateParam @0x14f14a)
    p1e: -1, // [state+0x1e] (SetSubField show @0x14f19a / hide @0x14f1c2 / InitStateParam)
    // [p5-S01] P5-C18: the RunEventScript @0x150ea4 deferral stash —
    // null, or { id, absolute } = stashed script id [0x50] + stashed b3 [0x4b]
    // (pending flag [0x4a] = non-null). Set ONLY by the FindFormWithType(1)
    // deferral arm (@0x150ecc-eda); the write lock [0x24] is NEVER consulted
    // on this path — the old `locked ? 0 : offset` proxy was a misroute.
    runDefer: null,
    // [p5-S03] P5-C20: the two scenario-countdown lanes of cGameInGameState
    // (InitTimer @0x14fedc fresh state): main +0x168 i64 duration (-1 off),
    // +0x170 start stamp, +0x178 accumulated ms, +0x180 show, +0x181 paused
    // (fresh 1), +0x184 expiry id, +0x188/+0x190/+0x194 checkpoint
    // {ms,id,absolute}, +0x164 motion sprite; lane2 mirrors at
    // +0x198/+0x1a0/+0x1a8/+0x1b0 (fresh 0)/+0x1b4 (InitTimer2 @0x150224).
    // `remain` is the last DrawTimer-computed display value (@0x1511cc).
    timer: createScenarioTimerLane(true),
    timer2: createScenarioTimerLane(false),
  };
  // ---- script state (cGameScript/cflScript) ----
  const sc = {
    control: 1, // ChangeControl(1) at boot @0x10c820
    chunk: 1, // active chunk index
    file: 0, // [0x14] active file number
    block: null, // [0x18] active block id
    cursor: 0, // [0x8] command offset in stream
    state: 1, // [0xc]: 1 idle, 2 running
    pump: 7, // [0xe] pump byte
    tf: false, // bit0 of [0x10]
    stack: [], // tSCP_STACK_ENTRY chain ([0x60])
    counter74: 0, // [0x74]: maintained, never branched on (J-vm §3)
    execMode: false, // [0x6c]&1 (ExecScript)
    multiDelay: 0, // [0x80] (op30 writer; absent in corpus)
    waiter: null, // [0x7c] cScriptPlay waiter
    global: Array.from({ length: ROP5_VM_GLOBAL_SLOTS }, () => newSlot()),
    locals: [], // frames of 8 slots; top = locals[locals.length-1]
  };
  // ---- game-event poll state (cGameInGameEvent bytes/counters) ----
  const ev = {
    skip: false, // [ev+8]
    delayFrames: 0, // [ev+0xb8]
    delayMs: 0n, // [ev+0xbc]
    delayMsStart: 0n, // [ev+0xc4]
    printAck: false, // [ev+0xec]
    printTyping: false, // [ev+0x30]!=0 (typewriter active)
    printBox: { show: 0, done: 0 }, // [0x3f]/[0x3e]
    printPopup: false, // [ev+0x48]
    popup: false, // [ev+0xcf]
    selectOpen: false, // [ev+0x120]
    selectOptions: [], // texts+values from op103/104
    selectDefault: 0, // op102 arg3 ([ev+0xfc])
    mapName: false, // [ev+0xcc]
    inquiryClosing: false, // [ev+0x163]
    effSlots: [null, null, null], // effect-sprite slots (189/190 busy)
    fieldBusy: false, // slm procEvent state (84-87/89/94 + sametime)
    objBusy: false, // procObjEvent (127-129)
    cameraBusy: false, // ProcCameraFocus (90/91)
    fadeBusy: false, // ProcFadeState (165-169)
    // [p5-CA] the two independent FADE LAYERS (DrawFadeState(0) @0x1498de /
    // (1) @0x149926, GetFadeValueAddress group @0x13fce8): layer0 = ops
    // 165/166/167 (+0xd4 group), layer1 = ops 168/169 (+0xe0 group). Each
    // entry is null | {flag, limit, counter, r, g, b}: the ProcFadeState
    // counter (@0x13ff6c +1/frame to limit @0x13ff7a; level = counter*100/limit
    // for flag 2 else its complement @0x13ff3e-60). The ramp is the script
    // thread's ProcFadeState, so it advances in the poll, and `vmFadeState()`
    // publishes the drawn alpha (the seam scene.js documents).
    fade: [null, null], // [ev+0xd4]/[ev+0xe0] group level words
    flash: null, // op247 flashlight model (field.js createRoP5FlashLight)
    monoBusy: false, // ProcMonoFade (72-74)
    bgBusy: false, // ProcBGEffect (170/174/175/183-185)
    focusBusy: false, // ProcEffect_FocusLine (171)
    fxBusy: {}, // ProcEffect_Flashback/OldFilm/Frame/Negative (177-181)
    subfieldBusy: false, // ProcShow/HideSubField (250/251)
    voiceBusy: false, // ProcEventVoiceSound (99)
    cutinBusy: false, // ProcCutIn (197-200)
    closeupBusy: false, // ProcCloseup (201)
    // Round N (P5-N) & Round Q (P5-Q): the event singleton park bytes.
    qteBusy: false, // 140-143/145/146
    // [p5-S01] P5-C06: per-minigame busy (op -> true while its form lives;
    // the seven ::Proc polls read the instance word, not one shared byte).
    minigameBusy: {},
    // [p5-AA] Z-H3 runner state (published per frame, `vmRunnerState()`):
    // the fight triple mirrors the engine bytes — u8[ev+0x13d] gate,
    // s32[ev+0x140] fail-script id, u8[ev+0x144] countdown and the damage
    // byte at gs+0x2c1b0 (`StartFight` @0x140a14 / `AddFightValue`
    // @0x1409d8 / `ProcFightDamage` @0x140a90, Z §3).
    fightGate: false, // [ev+0x13d] (StartFight arms 1, ExitFight clears)
    fightFailScript: -1, // [ev+0x140] (-1 sentinel @0x140ac0)
    fight: null, // {damage, countdown} = gs[+0x1b0] + [ev+0x144]
    dead: null, // roP5SetDeadScreen state (op186 @0x142308, [ev+0x215..0x218])
    qte: null, // last QTE install (op140-146; art = host tables, Z §3)
    qteActive: false, // GameQuickTimeEvent+0x10 != -1; ExitQTE @0x11e314 clears it
    qteFired: null, // [p5-FA] terminal RunEventScript id once the verdict lands
    inqDamage: null, // op153 arm state ([ev+0x162] armed iff form 0x1f exists)
    fightBusy: false, // 148 [ev+0x140]
    inquiryOpen: false, // [ev+0x15f] (150)
    inquiryAns: false, // [ev+0x161] (152)
    inqDamageBusy: false, // [ev+0x162] (153)
    // ETimer lane 0 = timed choice countdown (op102 @0x147534 -> ETimerOn(0, c*1000) @0x140184;
    // slot @0x140020 idx 0: dur [ev+0x124], start [0x12c], accum [0x134], paused u8 [0x13c]).
    choiceTimer: createETimerLane(),
    // [p5-S06] P5-C28 cGameInGameEvent ETimer lane 1 = the inquiry countdown.
    // Slot @0x140020 idx 1: dur [ev+0x168], start [0x170], accum [0x178],
    // paused u8 [0x180]. ETimerInit @0x140064.
    inqTimer: createETimerLane(),
    subsOpen: false, // subs form 0x22 exists (158-160 poll precondition)
    subsBusy: false, // subs quiz running ([ev+0x181]/film state)
    insightBusy: false, // [ev+0x184] (163)
    deadBusy: false, // [ev+0x215] (186)
    goalBig: false, // [ev+0xcd] big-goal banner (235/236 arms, 235/236/238 poll)
    retryMsg: [0, 0], // [ev+0x234]/[ev+0x238] (255 message ids)
    retryAnswer: 0, // [ev+0x23c] (255: case zeroes it, host answers)
    timeUpIds: [0, 0], // [ev+0x240]/[ev+0x244] (256 message ids)
    timeUpAnswer: 0, // [ev+0x248] (256: case zeroes it, host answers)
    timeUpArmed: false, // an op256 executed and its callback has not run yet
    // [p5-BA]/[p5-S04] op155 SetClue + op156 GetClue: the GameEvSpClue bytes
    // (GameEvSpClue @0x17fa6a/0x17fac0/0x17fb38/0x17fb78). op196 StartStaff
    // paints via the roll flag ([ev+0x1f8] @0x149936, no thread poll).
    clueActive: false, // [clue+0x24] @0x17fae8 / EndClue @0x17fb10
    clueState: 0, // [0x2e] SetClueState @0x17fa6a
    clueFade: 0, // [0x2f] alpha ramp (+5/poll clamp 50 @0x17fb8a; state 1 only)
    clueRow: -1, // SET_25 row op155's `a` selects (AddClue @0x17fad2)
    clueSlots: 0, // [0x2a] u8 slot count @0x17fa2a (sxtb SET_25 u16@2)
    clueAcquired: 0, // [0x2b] u8 acquired count (-- differs from slots)
    clueSel: 0, // [0x2c] s8 selected slot @0x17fb58
    clueReveal: 0, // [0x2d] u8 reveal counter, advanced in DrawClue @0x17fd9e
    clueRevealed: [0, 0, 0, 0, 0], // [0x25..0x29] per-slot acquired flags
    clueFireId: 0, // [0x30] s16 = op155 `b` @0x17fadc (re-fire id)
    clueSet: -1, // [clue+0x32] s16 icon sprite set (StartClue @0x17fad6-de; InitClue @0x17fa42 = -1)
    // [p5-S04] P5-C05 subs damage meter: [ev+0x182] (StartSubs arms 10 @0x149b9e)
    // and [ev+0x183] the 8-frame shake countdown (ProcSubsDamage @0x140e5c).
    subsMeter: 0, // [ev+0x182]
    subsShake: 0, // [ev+0x183]
    // [p5-S04] P5-C05 insight candle lane: [ev+0x185] (InitEandDGameData @0x18ab14).
    insightCandles: 0, // [ev+0x185]
    staffBusy: false, // [ev+0x1f8] (196) — the DRAW side consumes it (field/staff)
    goMainMenu: false, // [ev+0xe8] (83 / Chapter Clear)
    loadNextMapPending: false, // [ev+0xe9] (SetLoadNextMap @0x13f4c8; S09 uses it for op120/123)
    // ---- published dialogue/choice/char surface (K-scene §8 seam) ----
    print: {
      nameId: -1, // [ev+0x6c] speaker id (op65/66 AddCharName)
      prevNameId: -1, // [ev+0x72] (ShowPrintWindow hide resets to -1)
      text: null, // [ev+0x2c] (op65/66 set, op69 hide clears)
      voice: -1, // op65 arg1 (s16)
      type: 0, // [ev+0x14] print FORM kind (op63 writes: 0/1/4 TalkS, 3 TalkB, 2 TalkNa)
      align: 0, // [ev+0x16] CalcPrintTxtPos mode (op64 writes)
      inputMode: 0, // [ev+0x27] KeyProcPrint mode (op67/68 write)
      autoTimer: 0, // [ev+0x28] (op67 arg b when a==0)
      boxType: 0, // [ev+0x3f] ShowPrintWindow hide type arg (op69)
      popupText: null, // op71 SetPrintTextPopup body
    },
    backlog: [], // addBackLogData @0x13cf50 (op65/66 lines, engine order)
    select: {
      kind: 0, // [ev+0xf6] (op102 a)
      mode: 0, // [ev+0xf4] (op102 b: 0 two options, 1 three)
      timerSec: -1, // [ev+0xf8..] op102 c (raw; >0 -> ETimerOn(0, c*1000))
      defaultBranch: -1, // [ev+0xfc] (op102 d: RunEventScript branch when sel<0)
      a5: -1, // [ev+0x100] UNKNOWN_SELECT_A5 (opaque carrier, K-scene §8)
      question: null, // [ev+0x104] (op103)
      answers: [], // [ev+0x108+i*4] text, [ev+0x114+i*4] branch (op104)
      answer: null, // { index, branch } once answered/timed out
    },
    charSlots: Array.from({ length: 5 }, () => ({
      char: -1, enter: 0, motion: -1, action: -1, shake: null,
    })), // [ev+0x74+i*6]: {char,a1,motion[0x76],action[0x77]} + [0x92+i] shake
    doneEvents: new Uint8Array(ROP5_VM_DONE_EVENTS >> 3), // @+0x90
  };
  const events = []; // published op events (host drains via takeEvents)
  let finishedBlock = null; // last block that ran to End (host: fire next?)
  let currentCmd = null; // command under execution (for refusals)

  const where = () => `block:${sc.block ?? '-'}:at:${currentCmd ? currentCmd.at : '-'}`;
  const opName = (op) => ROP5_OPCODES[op]?.n ?? `op${op}`;

  const refuse = (op) => {
    const h = ROP5_VM_UNIMPLEMENTED[op];
    fail(`unknown-opcode:${op}:${h ?? opName(op)}:${where()}`);
  };

  // ---- variables (J-vm §3) ----
  const checkIdx = (bank, idx, op) => {
    const lim = bank === 1 ? ROP5_VM_LOCAL_SLOTS : ROP5_VM_GLOBAL_SLOTS;
    if (!Number.isInteger(idx) || idx < 0 || idx >= lim) {
      fail(`var-index-oob:op${op}:${bank === 1 ? 'local' : 'global'}[${idx}]:${where()}`);
    }
  };
  const readVar = (bank, idx) => {
    checkIdx(bank, idx, currentCmd ? currentCmd.op : -1);
    if (bank === 1) {
      const top = sc.locals[sc.locals.length - 1];
      if (!top) fail(`local-bank-empty:${where()}`);
      return top[idx].v;
    }
    return sc.global[idx].v;
  };
  const writeVar = (bank, idx, v, s) => {
    checkIdx(bank, idx, currentCmd ? currentCmd.op : -1);
    const slot = bank === 1
      ? (sc.locals[sc.locals.length - 1] ?? fail(`local-bank-empty:${where()}`))[idx]
      : sc.global[idx];
    slot.v = i32(v);
    slot.s = s === undefined ? signWord(v) : i32(s);
  };
  const pushLocalFrame = () => {
    // PushLocalVar @0x1d7d55: 8 zero slots, inherit parent's by copy.
    const parent = sc.locals[sc.locals.length - 1];
    const frame = Array.from({ length: ROP5_VM_LOCAL_SLOTS }, (_, i) => (
      parent ? newSlot(parent[i].v, parent[i].s) : newSlot()
    ));
    sc.locals.push(frame);
  };
  const popLocalFrame = () => {
    // PopLocalVar @0x1d7ce5: null-safe pop.
    sc.locals.pop();
  };
  const inner = { readVar, gameState: gs };

  // ---- block/chunk/cursor access ----
  const activeChunk = () => {
    const p = store.ensure(sc.chunk);
    if (!p) fail(`chunk-missing:${sc.chunk}:${where()}`);
    return p;
  };
  const activeBlock = () => {
    const blk = activeChunk().byId.get(sc.block);
    if (!blk) fail(`unknown-block:${sc.block}:chunk${sc.chunk}:${where()}`);
    return blk;
  };
  // [p5-S01] P5-C19: the cursor is a RAW chunk-stream offset
  // (NextCommand @0x1d8024 / ForwardCommand @0x1d7438 walk base+12+cursor with
  // NO block-bound check), so the lookup is chunk-wide by `at`: falling off a
  // no-End block lands on the next block's op1 marker and EXECUTES it. sc.block
  // intentionally stays at the ENTRY block (native [0x18] is not updated by
  // NextCommand either); only a call/return snapshot touches it.
  const cmdAtCursor = () => { // NextCommand's base+12+cursor (J-vm §2)
    activeBlock(); // still fail unknown-block when the entry block is gone
    const cmd = activeChunk().byAt.get(sc.cursor);
    if (!cmd) fail(`cursor-oob:${sc.cursor}:${where()}`);
    return cmd;
  };
  const fwdOf = (cmd) => cmd.bytes[cmd.at + 2];
  const forwardCmd = (cmd) => { // ForwardCommand @0x1d7438 (syncs cursor)
    sc.cursor += 8 + fwdOf(cmd);
    return cmdAtCursor();
  };
  const backwardCmd = (cmd) => { // BackwardCommand @0x1d744c
    sc.cursor -= 8 + cmd.bytes[cmd.at + 3];
    if (sc.cursor < 0) fail(`cursor-oob:${sc.cursor}:${where()}`);
    return cmdAtCursor();
  };

  // ---- call stack (Push @0x1d7e39 / Pop @0x1d7485 / ReturnFromBL @0x1d7f6d)
  // Push mallocs a 0x20 node: the copy @0x1d7b58 snapshots [script+8..
  // +0x20] (cursor, state, pump, flag, TF word, file/block/sign words),
  // then node[0]=cursor arg, node[7]=flag, node[0x1c]=old top. Push
  // also sets [script+0xd] bit0 (sticky, never read by the pump: the
  // port models it away). ReturnFromBL restores the whole snapshot,
  // so a callee's TF never leaks into its caller (compare-table test).
  const stackPush = (cursor, flag) => {
    sc.stack.push({
      cursor, flag,
      state: sc.state, pump: sc.pump, tf: sc.tf,
      file: sc.file, block: sc.block, chunk: sc.chunk, control: sc.control,
    });
  };
  const stackPop = () => {
    const node = sc.stack.pop() ?? null;
    if (node) sc.counter74 += 1; // Pop @0x1d7485
    return node;
  };
  const returnFromBL = () => {
    popLocalFrame(); // @0x1d7f74
    const doneBlock = sc.block;
    const node = stackPop();
    if (!node) {
      sc.pump &= ~1; // @0x1d8018: bit0 clear = finished
      return 0;
    }
    if (node.file !== sc.file || node.chunk !== sc.chunk) {
      // Cross-file return: reload the caller's chunk (@0x1d7fd0), then
      // restore. Observably: control/chunk/cursor of the caller.
      sc.control = node.control;
      sc.chunk = node.chunk;
      sc.file = node.file;
      activeChunk();
    }
    sc.cursor = node.cursor;
    sc.state = node.state;
    sc.pump = node.pump;
    sc.tf = node.tf;
    sc.file = node.file;
    sc.block = node.block;
    if (node.flag !== 0) {
      sc.pump &= ~4; // ScriptCall return: yield @0x1d7fe6
      // Outermost return (stack drained): the fired block ran to End.
      if (sc.stack.length === 0) finishedBlock = doneBlock;
    }
    return 1;
  };

  // ---- Load / ScriptCall / AutoBranch / AutoJump (J-vm §2) ----
  // Returns 0 on success, 0x100 when the stream is missing or the id
  // lookup misses (Load @0x1d7d95). Callers decide (branch hangs in the
  // engine on miss; jump terminates; the port throws unknown-block).
  const loadBlock = (id, sign) => {
    const control = selectControl(id, sign);
    const file = mapScriptToFile(store.rangeTable, id, sign);
    if (file < 0) return 0x100;
    const chunk = file + 1; // LoadScriptSub loads chunk fileNo+1 @0x18fd86
    const p = store.ensure(chunk);
    if (!p || !p.byId.has(id)) return 0x100;
    pushLocalFrame(); // Load pushes before publishing state @0x1d7db4
    sc.control = control;
    sc.chunk = chunk;
    sc.file = file;
    eng.fileNo[control] = file;
    sc.tf = false; // Load stores 0x10 to [+0x10] @0x1d7dce: TF bit clear
    sc.block = id;
    sc.cursor = p.byId.get(id).commands[0].at; // entry offset (op1)
    sc.state = 2;
    finishedBlock = null;
    return 0;
  };
  const missBlock = (id) => fail(`unknown-block:${id}:${where()}`);
  const scriptCall = (id) => { // ScriptCall @0x1d7e6c (flag 1)
    stackPush(sc.cursor, 1);
    // Engine ignores Load's 0x100 (silent no-op); the port refuses loudly.
    if (loadBlock(id, id < 0 ? -1 : 0) !== 0) { sc.stack.pop(); missBlock(id); }
    return 0;
  };
  const autoBranch = (id) => { // ScriptAutoBranch @0x1d7ee0 (flag 0)
    const next = sc.cursor + 8 + fwdOf(cmdAtCursor());
    stackPush(next, 0);
    if (loadBlock(id, id < 0 ? -1 : 0) !== 0) {
      if (applyRoP5Patch(sessionPatchPolicy, 'ROP5-B07', 'vm.autoBranchMissPop', { id })) {
        sc.stack.pop();
      }
      return 1;
    }
    return 1;
  };
  const autoJump = (id) => { // ScriptAutoJump @0x1d7ddc (no push)
    // Miss terminates the script ([0xe]&=~1 @0x1d7e08); out=1 either way
    // (hit: advance past the target entry).
    if (loadBlock(id, id < 0 ? -1 : 0) !== 0) sc.pump &= ~1;
    return 1;
  };

  // ---- engine queue/stack/flag machine (J-vm §1) ----
  const engineFireScript = (id) => { // @0x10c775 (BackLog.reset omitted)
    if (eng.flags & EF_QUEUE) {
      eng.queue.push(i32(id)); // EnQueue @0x10c6ef
      return 0;
    }
    if (!(eng.flags & EF_BUSY)) {
      scriptCall(i32(id));
      eng.flags |= 2;
      return 0;
    }
    if (eng.pending !== i32(id)) {
      eng.stacked.push(i32(id)); // AddTailScpCall @0x10c57d
      return 0;
    }
    scriptCall(i32(id));
    eng.flags |= 2;
    return 0;
  };
  const enginePendingScript = (id) => { // @0x10c8ad
    if (eng.flags & EF_QUEUE) {
      eng.queue.push(i32(id));
      return 0;
    }
    if (!(eng.flags & EF_BUSY) || !gmFired) {
      gmFired = true;
      eng.pending = i32(id);
      eng.flags |= 2;
      return 0;
    }
    eng.stacked.push(i32(id));
    return 0;
  };
  const engineDequeue = () => { // DeQueue @0x10c6b1
    if (eng.queue.length === 0) return 0;
    const id = eng.queue.shift();
    eng.flags &= ~EF_QUEUE; // queue mode clears after one pop
    engineFireScript(id);
    return 1;
  };
  const engineFireStacked = () => { // FireStackedScp @0x10c611
    if (eng.stacked.length === 0) return 0;
    const id = eng.stacked.shift();
    const busy = eng.flags & EF_BUSY;
    eng.flags &= ~EF_BUSY;
    engineFireScript(id);
    eng.flags |= busy;
    return 1;
  };

  // ---- waiter install / poll (SetMultiTickCommand + RunOneTickImpl) ----
  // The port installs one waiter object per park (the engine attaches a
  // cScriptPlay per thread op to a group; observably: the AND of the
  // recorded thread ops' Proc*s, polled once per Run). installWaiter
  // replicates the cursor bump + park bits; pollWaiter replicates the
  // tbh poll (J-vm §4) over the recorded thread ops.
  const installWaiter = () => {
    if (sc.execMode) return 1; // waiters install-then-delete @0x1d88c2
    const oldDelay = sc.multiDelay;
    sc.multiDelay = 0;
    sc.waiter = { delay: oldDelay, inited: false };
    sc.cursor += 8 + fwdOf(cmdAtCursor()); // past the installer @0x1d88fa
    sc.pump &= ~2; // 7 -> 5 @0x1d8902
    return oldDelay;
  };
  const clearDoneThreadOp = (idx) => { eng.threadOps[idx] = -1; }; // @0x1104e4
  const resetThreadOps = () => { eng.threadOps = []; }; // InitThreadFunc
  const resetSametimeOps = () => { // InitSameTimeFunc @0x11004f
    eng.sametimeOps = [];
    eng.sametimeFlag = false;
  };
  const pollWaiter = (nowMs) => {
    const w = sc.waiter;
    if (!w) return 1;
    if (w.delay > 0) { // countdown ticks first @0x1d72bd
      w.delay -= 1;
      return 0;
    }
    w.inited = true; // InitImpl is a no-op for cScriptPlay @0x10fc33
    // AND over recorded thread ops (RunOneTickImpl @0x1100f9 loop).
    // Op250 (show-subfield barrier) returns from the poll immediately on
    // done (shared return-1 epilogue @0x1104aa) after wiping both lists
    // (+ engine-UI bl 0x151720, no script-visible effect).
    let acc = 1;
    for (let i = 0; i < eng.threadOps.length; i++) {
      const op = eng.threadOps[i];
      if (op < 0) continue;
      const done = pollThreadOp(op, nowMs) ? 1 : 0;
      if (done) {
        clearDoneThreadOp(i);
        if (op === 250) { resetThreadOps(); resetSametimeOps(); return 1; }
      }
      acc &= done;
    }
    if (acc) resetThreadOps();
    return acc;
  };
  // Sametime background poll (RunSameTimeFunc @0x11006c): procEvent until
  // nonzero, then clear. Folded into tick() (engine: cGameInGameEvent::Proc).
  const pollSametime = () => {
    if (!eng.sametimeFlag) return;
    if (procEventDone()) {
      eng.sametimeOps = [];
      resetSametimeOps();
    }
  };

  // ---- NextCommand (cursor advance + End lookahead @0x1d8025) ----
  // [p5-S01] P5-C19: the successor is chunk-wide in `at` order (the engine
  // walks the raw stream): past a no-End block's tail comes the next block's
  // op1 marker, executed like any command — never an invented End throw.
  const nextCommand = () => {
    if (sc.counter74 > 0) sc.counter74 -= 1; // no behavioural effect (J-vm)
    activeBlock(); // still fail unknown-block when the entry block is gone
    const chunk = activeChunk();
    const idx = chunk.byAtIdx.get(sc.cursor);
    if (idx === undefined) fail(`cursor-oob:${sc.cursor}:${where()}`);
    const nxt = chunk.ordered[idx + 1];
    if (!nxt) fail(`cursor-eof:${sc.cursor}:${where()}`);
    if (nxt.op === 26 || nxt.op === 2) {
      // End lookahead: ReturnFromBL repositions (cursor+block), or parks
      // finished when the stack is empty (@0x1d8068). Popping the boot node
      // restores block=null; the engine computes a (discarded) pointer and
      // parks on pump!=7, so the port returns a sentinel (never executed:
      // every caller checks pump or discards the value).
      returnFromBL();
      if (sc.block === null) return { op: -1, at: sc.cursor, args: { argc: 0, argv: [] } };
      return cmdAtCursor();
    }
    sc.cursor = nxt.at;
    return nxt;
  };

  // ---- RunRunning pump (RunRunning @0x1d8325) ----
  // Returns 0 when the pump parks (caller checks sc.pump for the reason).
  const runRunning = () => {
    for (;;) {
      let out = 1;
      const cmd = cmdAtCursor();
      currentCmd = cmd;
      const { op } = cmd;
      if (op <= 59) {
        out = runReserved(cmd);
        if (out === 0 && sc.pump !== 7) return 0;
        if (out !== 0) { nextCommand(); if (sc.pump !== 7) return 0; }
      } else {
        runGame(cmd);
        if (sc.pump !== 7) return 0;
        if (out !== 0) { nextCommand(); if (sc.pump !== 7) return 0; }
      }
      if (sc.state !== 2) return 0;
    }
  };

  // ---- reserved cases (tbh @0x1d8aca + router @0x10c39d) ----
  // Each returns out (0 = hold position, 1 = advance). Default-advance
  // ops (tbh default @0x1d8b86 + out-of-range 0/1/58/59): 0,1,17,35,36,
  // 58,59. Ops 14/15/37/38 hit the tbh default (return 0) and are then
  // handled by cflScript::RunRunningReserved.
  const RESERVED_DEFAULT = new Set([0, 1, 17, 35, 36, 58, 59]);
  const runReserved = (cmd) => {
    const { op } = cmd;
    if (Object.prototype.hasOwnProperty.call(ROP5_VM_UNIMPLEMENTED, op)) refuse(op);
    if (RESERVED_DEFAULT.has(op)) return 1;
    switch (op) {
      case 2: case 26: returnFromBL(); return 0; // @0x1d8b3a
      case 3: { // CallBlock @0x1d8e4c (argc/fwd all 1/4 in corpus)
        if (cmd.args.argc !== 1) fail(`op3-extra-args:argc${cmd.args.argc}:${where()}`);
        if (fwdOf(cmd) > 4) fail(`op3-extra-fwd:${fwdOf(cmd)}:${where()}`); // copy @0x1d9204
        return autoBranch(resolveOperand(cmd, 0, 'u32'));
      }
      case 4: case 5: { // JumpBlock @0x1d90aa
        const id = resolveOperand(cmd, 0, 'u32');
        popLocalFrame();
        return autoJump(id);
      }
      case 6: case 11: case 48: scriptIfElse(cmd); return 0; // @0x1d909a
      case 7: scriptIfEnd(cmd); return 0; // @0x1d908a
      case 8: // GotoIfTF @0x1d907e (bit0; opcodes.js "bit31" is wrong)
        if (sc.tf) scriptGoto(cmd);
        return 1;
      case 9: // GotoIfNotTF @0x1d8b6a
        if (!sc.tf) scriptGoto(cmd);
        return 1;
      case 10: scriptIfCompare(cmd); return 0; // @0x1d906e
      case 12: scriptIfTrue(cmd); return 0; // @0x1d8f8e
      case 13: scriptIf(cmd); return 0; // @0x1d8b5a
      case 14: scriptIfRand(cmd, rand32()); return 0; // router @0x10c39d
      case 15: { // SetRand @0x10c3f4: bank[u16@8] = {RandN(u16@10), sign};
        // n and idx are direct (no @4 gate); dest bank is @5.0 direct
        // (the parser paints this argv always-global).
        const dest = argU16(cmd, 8);
        const n = argU16(cmd, 10);
        const v = n === 0 ? 0 : rand32() % n; // RandN @0x1c1ba4
        writeVar((cmdU8(cmd, 5) & 1) ? 1 : 0, dest, v);
        return 1;
      }
      case 16: scriptGoto(cmd); return 1; // Goto @0x1d8b72 (-> 0x1d8f16)
      case 20: scriptNumericOper(cmd); return 1; // @0x1d91cc
      case 21: scriptCompare(cmd, 0, 8); return 1; // @0x1d8f7e (sets TF)
      case 22: scriptNumericAssign(cmd); return 1; // @0x1d8f72
      case 27: popLocalFrame(); sc.pump &= ~1; return 0; // @0x1d8fcc
      case 37: case 38: // PlayVib via the audio model (router @0x10c42c)
        emitSound(cmd);
        return 1;
      case 39: emit({ k: 'text-color', color: resolveOperand(cmd, 0, 'u32') }); return 1;
      case 42: emit({ k: 'gfx-virt60' }); return 1; // presence op, no args
      case 47: scriptCheckEvent(cmd); scriptIf(cmd); return 0; // @0x1d8b4e
      case 49: pushLocalFrame(); return 1; // @0x1d8f68
      case 50: popLocalFrame(); return 1; // @0x1d8c7e
      default:
        fail(`unknown-opcode:${op}:${opName(op)}:${where()}`);
        return 1;
    }
  };

  // ---- operand resolution (paint work already done by the parser) ----
  const resolveOperand = (cmd, p, width) => {
    const a = cmd.args.argv[p];
    if (!a) fail(`missing-arg:op${cmd.op}[${p}]:${where()}`);
    const raw = a.indirect ? readVar(a.bank === 'local' ? 1 : 0, a.index) : a.raw;
    // Indirect reads are ldr.w (numerics) or ldrh (queries/events); both
    // agree after sxth/sxtb masking, so mask uniformly here.
    if (width === 'i16') return s16(raw);
    if (width === 's8') return s8(raw);
    if (width === 'i32') return i32(raw);
    return u32(raw);
  };
  const resolveText = (cmd, p) => {
    const a = cmd.args.argv[p];
    if (!a) fail(`missing-arg:op${cmd.op}[${p}]:${where()}`);
    if (a.text != null) return a.text;
    if (a.textError) fail(`bad-text:op${cmd.op}[${p}]:${a.textError.kind}:${where()}`);
    // Var-dependent text (tm bits set): zero corpus occurrences; the bank
    // selection for the dynamic deref is unproven. Refuse, don't guess.
    fail(`var-text-unproven:op${cmd.op}[${p}]:${where()}`);
    return '';
  };

  // ---- events (host feed; one event per engine effect — most ops publish
  // exactly one (65 adds its sound; 76 adds the offset; 119 adds save/view).
  // Structural no-ops 0/1/17/35/36/58/59/60/62/106/107 publish nothing.) ----
  const emit = (e) => {
    events.push({ op: currentCmd.op, block: sc.block, at: currentCmd.at, ...e });
  };
  const emitSound = (cmd) => {
    // The 11 sound opcodes resolve argv first (indirect @4.0), then take
    // the round-2 audio shapes (op93's leg is the PlayVib(1,500,0) tail
    // @0x1113c8-dc, null when s16(u16@8) != 1 — audio.js case 93).
    const argv = cmd.args.argv.map((a, i) => {
      if (a.text != null || a.textError) return a.raw;
      return resolveOperand(cmd, i, 'i32');
    });
    const audio = rop5SoundEventFromOpcode(cmd.op, argv, { voiceSuppressed: ev.skip });
    emit({ k: 'sound', name: opName(cmd.op), audio });
  };

  // ---- ScriptCompare (paintype-relativegate; sets TF @0x1d7801) ----
  // A = arg at ptr+0 gated by @4 bit paintype, op = u16@[ptr+2] always
  // direct, B = arg at ptr+4 gated by @4 bit paintype+2; banks from @5.
  // Values are full u32 slots (ldr.w), compared signed.
  const scriptCompare = (cmd, paintype, ptr) => {
    const gate = (bit, off, wide) => {
      if ((cmdU8(cmd, 4) >> bit) & 1) {
        const idx = wide === 32 ? cmdU32(cmd, off) : argU16(cmd, off);
        const bank = ((cmdU8(cmd, 5) >> bit) & 1) ? 1 : 0;
        return readVar(bank, idx);
      }
      return wide === 32 ? cmdU32(cmd, off) : argU16(cmd, off);
    };
    const a = gate(paintype, ptr, 16);
    const op = argU16(cmd, ptr + 2);
    const b = gate(paintype + 2, ptr + 4, 16);
    sc.tf = compareOp(op, a, b);
  };
  const scriptIfCompare = (cmd) => { // @0x1d8241: compare + ScriptIf
    scriptCompare(cmd, 1, 10);
    scriptIf(cmd);
  };
  const scriptIfTrue = (cmd) => { // @0x1d817d (absent, proven)
    const v = (cmdU8(cmd, 4) & 2)
      ? readVar((cmdU8(cmd, 5) & 2) ? 1 : 0, argU16(cmd, 10))
      : argU16(cmd, 10);
    sc.tf = v !== 0;
    scriptIf(cmd);
  };
  const scriptIfRand = (cmd, r) => { // @0x1d8111 (absent, proven)
    let a = (cmdU8(cmd, 4) & 2)
      ? readVar((cmdU8(cmd, 5) & 2) ? 1 : 0, argU16(cmd, 10))
      : argU16(cmd, 10);
    const b = (cmdU8(cmd, 4) & 4)
      ? readVar((cmdU8(cmd, 5) & 4) ? 1 : 0, argU16(cmd, 12))
      : argU16(cmd, 12);
    if (i32(a) === 0) a = 1;
    sc.tf = i32(b) <= u32(r) % u32(a); // TF = (B <= r%A) @0x1d8164
    scriptIf(cmd);
  };
  const scriptCheckEvent = (cmd) => { // @0x10c295: TF = IsDoneEvent(ev)
    const v = (cmdU8(cmd, 4) & 2)
      ? readVar((cmdU8(cmd, 5) & 2) ? 1 : 0, argU16(cmd, 10))
      : argU16(cmd, 10);
    sc.tf = isDoneEvent(i32(v));
  };
  const isDoneEvent = (evId) => {
    if (evId < 0 || evId >= ROP5_VM_DONE_EVENTS) return false;
    return ((ev.doneEvents[evId >> 3] >> (evId & 7)) & 1) === 1;
  };

  // ---- ScriptIf scan (takes by id; ForwardCommand syncs cursor @0x1d807d)
  // The engine walks raw pointers with no bound; the port walks the parsed
  // CHUNK ([p5-S01] P5-C19: block-scoped scans would strand execution that
  // fell through a no-End block edge, and native scans cross op1 markers
  // freely) and throws `if-scan-oob` instead of reading past the end.
  const scriptIf = (cmd) => {
    if (sc.tf) { // TRUE: step past the if @0x1d80ea
      nextCommand();
      return 1;
    }
    const id = argU16(cmd, 8);
    let cur = forwardCmd(cmdAtCursor()); // scan starts at if+1, syncs cursor
    for (;;) {
      const chunk = activeChunk();
      const idx = chunk.byAtIdx.get(cur.at);
      if (idx === undefined || chunk.ordered[idx] !== cur) fail(`if-scan-oob:${where()}`);
      if (cur.op === 11 && argU16(cur, 8) === id) {
        scriptCompare(cur, 1, 10); // elif re-compares @0x1d80c0
        if (sc.tf) { nextCommand(); return 1; }
      } else if (cur.op === 48 && argU16(cur, 8) === id) {
        scriptCheckEvent(cur); // long-else evaluates the event @0x1d80fa
        if (sc.tf) { nextCommand(); return 1; }
      } else if ((cur.op === 6 || cur.op === 7) && argU16(cur, 8) === id) {
        nextCommand(); // else/endif with matching id @0x1d80e4
        return 1;
      }
      if (idx + 1 >= chunk.ordered.length) fail(`if-scan-oob:${where()}`);
      cur = forwardCmd(cur);
    }
  };
  const scriptIfElse = (cmd) => { // @0x1d82f5: skip to endif with same id
    const id = argU16(cmd, 8);
    let cur = cmdAtCursor();
    for (;;) {
      const chunk = activeChunk();
      const idx = chunk.byAtIdx.get(cur.at);
      if (idx === undefined || chunk.ordered[idx] !== cur || idx + 1 >= chunk.ordered.length) fail(`if-scan-oob:${where()}`);
      cur = forwardCmd(cur);
      if (cur.op === 7 && argU16(cur, 8) === id) { nextCommand(); return 1; }
    }
  };
  const scriptIfEnd = () => { nextCommand(); return 1; }; // @0x1d82e0

  // ---- ScriptGoto (label scan, bounded by the bank @0x1d825d) ----
  const scriptGoto = (cmd) => {
    const dir = cmdU8(cmd, 8);
    const label = cmdU8(cmd, 9);
    const chunk = activeChunk();
    const blk = chunk.ordered;
    const byAtIdx = chunk.byAtIdx;
    if (dir === 0) { // forward: bounded by bank end (hdrA check @0x1d8290)
      let cur = cmdAtCursor();
      for (;;) {
        const idx = byAtIdx.get(cur.at);
        if (idx === undefined || blk[idx] !== cur || idx + 1 >= blk.length) fail(`goto-label-missing:${label}:${where()}`);
        cur = forwardCmd(cur);
        if (cur.op === 17 && cmdU8(cur, 8) === label) return 1;
      }
    }
    if (dir === 1) { // backward: engine has NO lower bound; port throws
      let cur = cmdAtCursor();
      for (;;) {
        const idx = byAtIdx.get(cur.at);
        if (idx === undefined || blk[idx] !== cur || idx <= 0) fail(`goto-backward-oob:${label}:${where()}`);
        cur = backwardCmd(cur);
        if (cur.op === 17 && cmdU8(cur, 8) === label) return 1;
      }
    }
    // dir >= 2: NextCommand then restore cursor (returns 1) @0x1d8270.
    const save = sc.cursor;
    nextCommand();
    sc.cursor = save;
    return 1;
  };

  // ---- numerics (ScriptNumericAssign @0x1d76e0 / Oper @0x1d7771) ----
  const scriptNumericAssign = (cmd) => { // op22
    const dest = argU16(cmd, 8);
    const bank = cmdArgBank(cmd, 0);
    const a = (cmdU8(cmd, 4) & 1) ? readVar(bank, dest) : dest;
    const op = argU16(cmd, 10);
    const b = (cmdU8(cmd, 4) & 4)
      ? readVar((cmdU8(cmd, 5) & 4) ? 1 : 0, cmdU32(cmd, 12))
      : cmdU32(cmd, 12);
    const r = numericOperate(op, a, b);
    writeVar(bank, dest, r.v, r.s);
  };
  const scriptNumericOper = (cmd) => { // op20
    const dest = argU16(cmd, 8);
    const bank = cmdArgBank(cmd, 0);
    const op = argU16(cmd, 10);
    const a = (cmdU8(cmd, 4) & 4)
      ? readVar((cmdU8(cmd, 5) & 4) ? 1 : 0, cmdU32(cmd, 12))
      : cmdU32(cmd, 12);
    const b = (cmdU8(cmd, 4) & 8)
      ? readVar((cmdU8(cmd, 5) & 8) ? 1 : 0, cmdU32(cmd, 16))
      : cmdU32(cmd, 16);
    const r = numericOperate(op, a, b);
    writeVar(bank, dest, r.v, r.s);
  };

  // ---- game router (RunRunningGame @0x113b7d) ----
  // Refusals precede any recording (documented deviation: the engine would
  // record an unimplemented op in a group before running its case, but the
  // port aborts the session at dispatch instead of running unknown code).
  const runGame = (cmd) => {
    const { op } = cmd;
    if (Object.prototype.hasOwnProperty.call(ROP5_VM_UNIMPLEMENTED, op)) refuse(op);
    if (eng.groupOpen && op !== 106 && op !== 107) addThreadFunc(cmd);
    // 60/62 are recorded in-group like any other op (@0x113b9a: no
    // predicate on the record path); the tbh default auto-dones them.
    if (op === 60 || op === 62) return; // dispatch/table no-ops (advance)
    if (op === 106) { // open thread group @0x113bac
      eng.groupOpen = true;
    } else if (op === 107) { // close: install group waiter @0x113bb6
      installWaiter();
      eng.groupOpen = false; // CloseThread @0x110029
    }
    if (isSametimeOp(op, cmd)) { // @0x113bde (checked first)
      addSameTimeFunc(cmd);
      runGameCase(cmd);
      return;
    }
    if (isThreadOp(op, cmd, inner)) {
      if (eng.groupOpen) { runGameCase(cmd); return; } // sync in group
      if (eng.threadOps.length >= ROP5_VM_THREAD_CAP) fail(`thread-overflow:${where()}`);
      eng.threadOps = [op]; // count=1, slot0=op @0x113bfc
      runGameCase(cmd);
      installWaiter();
      return;
    }
    runGameCase(cmd); // synchronous tail path @0x113c40
  };
  const addThreadFunc = (cmd) => { // @0x1107ed
    if (isSametimeOp(cmd.op, cmd)) return;
    if (eng.threadOps.length >= ROP5_VM_THREAD_CAP) fail(`thread-overflow:${where()}`);
    eng.threadOps.push(cmd.op);
  };
  const addSameTimeFunc = (cmd) => { // @0x110819 (dedup, cap 10)
    if (!isSametimeOp(cmd.op, cmd)) return;
    if (!eng.sametimeOps.includes(cmd.op)) {
      if (eng.sametimeOps.length >= ROP5_VM_SAMETIME_CAP) fail(`sametime-overflow:${where()}`);
      eng.sametimeOps.push(cmd.op);
    }
    eng.sametimeFlag = true;
  };

  // ---- shared-gate operand reads (round N; the @0x111f6b/@0x112157/... family) ----
  // One @4.0 bit gates ALL value args of the op (opcodes.js `shared: true`),
  // the bank bit is @5.0 (same bit index as the gate), and indirect reads
  // take the slot's LOW HALFWORD for i16/i8 results (engine ldrh + sxth/sxtb)
  // or the FULL slot word for u32 results (engine ldr.w).
  const qg16 = (cmd, off) => ((cmdU8(cmd, 4) & 1)
    ? s16(readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, off)))
    : s16(cmdU16(cmd, off)));
  const qgS8 = (cmd, off) => ((cmdU8(cmd, 4) & 1)
    ? s8(i32(readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, off))))
    : s8(cmdU8(cmd, off))); // direct: ldrh u16@off then sxtb = low byte
  const qg16u = (cmd, off) => ((cmdU8(cmd, 4) & 1)
    ? i32(readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, off))) & 0xffff
    : cmdU16(cmd, off));
  const resetCharSlot = (i) => {
    // InitTalkCharData @0x13f684: sprite freed (host side of the event),
    // char byte 0xff; the enter/motion/action bytes restart at rest.
    const sl = ev.charSlots[i];
    sl.char = -1; sl.enter = 0; sl.motion = -1; sl.action = -1; sl.shake = null;
  };
  const qg32 = (cmd, off) => ((cmdU8(cmd, 4) & 1)
    ? readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU32(cmd, off))
    : i32(cmdU32(cmd, off)));
  // The QTE 5th arg (@0x111f6b/@0x11201c): u32 operand (direct u32@16 or
  // u32@16-as-index into the bank), then sxth at the callee.
  const qgT = (cmd, off) => s16((cmdU8(cmd, 4) & 1)
    ? readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU32(cmd, off))
    : cmdU32(cmd, off));
  // QTE-family common head: StopSkip + park on the QTE singleton proc.
  // [p5-FA] H-EB1: decode the activate record (kind + the WIN [qte+0x20] /
  // LOSE [qte+0x22] script ids + the tab centre pct) from the resolved operands
  // so the host can mount the verdict machine. Operand roles are the per-arm
  // direct path (`roP5QteActivate` in render/rop5/minigame.js reads the SAME
  // byte offsets: op146 @0x1120ce u16@0xc/@0xe/@0x10/@0x12, the others
  // @0x111fa8/@0x112054). win/lose are s16 (`qg16`), so the ctor sentinel
  // 0xffff @0x11db50 arrives as -1 and the machine fires nothing (`blt #0`
  // @0x11e57c). Kind is refused by name for slide/mini-rush (verdict unsettled).
  const QTE_ROLES = Object.freeze({
    140: { win: 2, lose: 3 }, // rush   (u16@8,@a,@c,@e): q,arg2,win,lose
    141: { win: 2, lose: 3 }, // release
    142: { win: 1, lose: 2 }, // timing (u32@8,u16@c,u16@e): q,win,lose
    143: { win: 2, lose: 3 }, // slide  (refused)
    144: { win: 1, lose: 2 }, // [p5-S13] mini-rush (bars, win, lose): ActivateQTE_MiniRush @0x11df8a/@0x11df96
    145: { win: 2, lose: 3 }, // mini-rush-extend: (q, xPct, yPct, delay, se) — these slots are NOT win/lose
    146: { win: 3, lose: 4, xPct: 1, yPct: 2 }, // tab (u32@8,u16@c,@e,@10,@12)
  });
  // [p5-GA] Rush/Release per-frame gauge bump, DERIVED from the op operand.
  // FA/EB named the rate "host-published / no op writer"; the bytes say the
  // writer is `QTEElement_Timer::__ChangeState(1)` @0x11d6c8: on the state-1
  // arm it loads the two shipped float literals `48.0` (@0x11d750, vldr
  // @0x11d72a) and `#6.0` (vmov @0x11d732), computes `6 * (48 / [elem+0x18])`
  // = `288 / [elem+0x18]` and stores it to `[elem+0x38]` (vstr @0x11d73a). The
  // gauge `[elem+0x36]` (u16) then accumulates that rate per held frame until
  // the 288 cap (@0x11cd70-80 `cmp #0x120`) arms Success (return 8). And
  // `[elem+0x18]` is a DIRECT op operand: `ActivateQTE_Rush` @0x11e1dc reads
  // arg2 (the 2nd i16 operand), the base ctor @0x11d8bc `strh r3,[r4,#0x18]`
  // @0x11d8ec parks it, clamped to `>=1` @0x11d904-0a (`cmp r3,#0; bgt; #1`).
  // So the RATE is fully op-derived: `288 / max(1, s16 argv[1])`. The divisor
  // argv[1] is `RunQTE_Rush/Release`'s 2nd i16 operand (op140/141 av [["i16",8]
  // ,["i16",10],...] → argv[1]=@0xa), NOT win/lose (argv[2]/argv[3]). The only
  // rush/release inputs still host-owned are the collision CENTER and the
  // press-target (both read from the art sprite in `__SetStateSprite`
  // @0x11d6f2) — not the rate.
  const qteBumpPerFrame = (op, args) => {
    const kind = ROP5_QTE_OPS[op]?.kind;
    if (kind !== 'rush' && kind !== 'release') return null;
    const raw = args?.[1]; // qg16(cmd,10) for op140/141 — already s16-signed
    if (!Number.isInteger(raw)) return null;
    const divisor = Math.max(1, raw); // @0x11d904-0a clamp to >=1
    return 288 / divisor; // @0x11d72e-3a 6.0 * (48.0 / divisor)
  };
  const qteCase = (cmd, args) => {
    pauseAllTimers(false); // RunQTE_* @0x149584/@0x149664 resume the scenario lanes
    ev.skip = false; // @0x10ffb2 (case entry 0x111f6a/0x11201c)
    ev.qteBusy = true; // ProcQTE @0x140010 -> GameQuickTimeEvent proc @0x11dedc
    ev.qteActive = true;
    // [p5-AA] Z-H3 publish: the operand list rides out for the host art
    // lane (SET_40+0x680 (set,motion) pairs, Z §3 — the tables live in the
    // host, not the interpreter).
    const role = QTE_ROLES[cmd.op] ?? null;
    const qteKind = ROP5_QTE_OPS[cmd.op]?.kind ?? null;
    const rec = {
      name: opName(cmd.op), args: [...args], kind: qteKind,
      win: role && Number.isInteger(args[role.win]) ? args[role.win] : null,
      lose: role && Number.isInteger(args[role.lose]) ? args[role.lose] : null,
      xPct: role?.xPct != null && Number.isInteger(args[role.xPct]) ? args[role.xPct] : null,
      yPct: role?.yPct != null && Number.isInteger(args[role.yPct]) ? args[role.yPct] : null,
      bumpPerFrame: qteBumpPerFrame(cmd.op, args), // [p5-GA] op-derived (null = not rush/release)
    };
    ev.qte = rec;
    ev.qteFired = null; // terminal RunEventScript id, set when the verdict lands
    // [p5-S13] RunQTE_* / AddQTE_MiniTab -> ActivateQTE_* run INSIDE the case
    // (b.w @0x14950c/@0x149550/@0x1495a4/@0x1495f0/@0x149634/@0x149680/@0x1496cc)
    // on the host singleton (render/rop5/qte-engine.js). The case ignores the
    // 1/0 result (b.w @0x113b64): a refused activation still installs the
    // waiter, whose poll then answers from the live singleton.
    if (typeof gs.qteActivate === 'function') gs.qteActivate(cmd.op, args);
    emit({
      k: 'qte',
      name: rec.name,
      args,
      kind: qteKind,
      win: rec.win,
      lose: rec.lose,
      xPct: rec.xPct,
      yPct: rec.yPct,
      bumpPerFrame: rec.bumpPerFrame,
    });
  };

  // ---- game cases (SetThreadFunc @0x1108c9; arg shapes from opcodes.js) ----
  // Sync event ops publish and return; parking ops arm their poll state
  // (the router installed the waiter) and return; queries write vars.
  const runGameCase = (cmd) => {
    const { op } = cmd;
    switch (op) {
      case 61: { // InitVars3 @0x110c35 (absent, trivial, fully specified)
        const b61 = (cmdU8(cmd, 5) & 1) ? 1 : 0; // @5.0 per write, no @4 gate
        writeVar(b61, resolveOperand(cmd, 0, 's8'), 20, 0);
        writeVar(b61, resolveOperand(cmd, 1, 'u32'), 30000, 0);
        writeVar(b61, resolveOperand(cmd, 2, 'u32'), 60000, 0);
        return;
      }
      case 63: // SetPrintBGType @0x14307c: the arg IS [ev+0x14] (print FORM
        // kind: {0,1,4} TalkS / 3 TalkB / 2 TalkNa — K-scene §3/§8 resolved).
        ev.print.type = s8(cmdU8(cmd, 8));
        emit({ k: 'print-bg', bgType: resolveOperand(cmd, 0, 's8') }); return;
      case 64: // SetPrintTxtAlign @0x13eb1a: [ev+0x16] = strh (CalcPrintTxtPos
        // grid mode, K-scene §3). @4.0-gated halfword (case @0x110cab).
        ev.print.align = (cmdU8(cmd, 4) & 1)
          ? i32(readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, argU16(cmd, 8))) & 0xffff
          : argU16(cmd, 8);
        emit({ k: 'print-align', align: resolveOperand(cmd, 0, 'i16') }); return;
      case 65: { // dialogue @0x110cd7 (parks on ProcPrint)
        const speaker = resolveOperand(cmd, 0, 'i16');
        const voice = resolveOperand(cmd, 1, 'i16');
        const text = resolveText(cmd, 2);
        // AddCharName @0x142e10: [0x6c]=id, [0x72]=prev (K-scene §4);
        // [0x2c]=text (PrintTextStart @0x1475c8, K-scene §3).
        ev.print.prevNameId = ev.print.nameId;
        ev.print.nameId = speaker;
        ev.print.text = text;
        ev.print.voice = voice;
        ev.backlog.push({ speaker, voice, text }); // addBackLogData @0x13cf50
        emit({ k: 'print', speaker, voice, text });
        emitSound(cmd);
        ev.printTyping = true;
        ev.printAck = false;
        return;
      }
      case 66: { // dialogue, voice -1 fixed @0x110d51 (absent, proven)
        const speaker = resolveOperand(cmd, 0, 'i16');
        const text = resolveText(cmd, 1);
        ev.print.prevNameId = ev.print.nameId;
        ev.print.nameId = speaker;
        ev.print.text = text;
        ev.print.voice = -1;
        ev.backlog.push({ speaker, voice: -1, text });
        emit({ k: 'print', speaker, voice: -1, text });
        ev.printTyping = true;
        ev.printAck = false;
        return;
      }
      case 67: { // SetPrintInputType(s8@8, u8@9, both direct) @0x110d90:
        // [0x27]=a, [0x28]= a==0 ? b : 0 (@0x13eb1e).
        const a = s8(cmdU8(cmd, 8));
        ev.print.inputMode = a;
        ev.print.autoTimer = a === 0 ? cmdU8(cmd, 9) : 0;
        emit({ k: 'print-state', a, b: cmdU8(cmd, 9) }); return;
      }
      case 68: // SetPrintInputType(1, 0) @0x110da2 (arg-less)
        ev.print.inputMode = 1;
        ev.print.autoTimer = 0;
        emit({ k: 'print-type', a: 1, b: 0 }); return;
      case 69: { // ShowPrintWindow(0, s8@8 direct) @0x110db2: the SHOW arg is
        // constant 0 (C++ alone opens, via op65), so op69 is hide+reset:
        // [0x3f]=type, [0x3e]=0, [0x2c]=NULL, [0x72]=-1 (@0x147320-@0x14736c).
        const show = s8(cmdU8(cmd, 8));
        ev.printBox.show = show !== 0 ? 1 : 0;
        ev.print.boxType = show;
        ev.print.text = null;
        ev.print.prevNameId = -1;
        ev.printBox.done = 0;
        emit({ k: 'print-window', show });
        return;
      }
      case 70: // StoreField26: [field+0x26] = u8@8 direct @0x110dc4
        emit({ k: 'field26', v: cmdU8(cmd, 8) }); return;
      case 71: { // SetPrintTextPopup(text) @0x13f0cc
        const text = resolveText(cmd, 0);
        ev.printPopup = true;
        ev.print.popupText = text;
        emit({ k: 'print-popup', text });
        return;
      }
      case 72: case 73: case 74: // SetMono* @0x13f198 poll
        ev.monoBusy = true;
        emit({ k: 'mono', mode: op - 72, args: cmdArgs(cmd) });
        return;
      case 75: { // SetLoadNextMap(u16@8) @0x110f35
        const v = resolveOperand(cmd, 0, 'i16');
        gstate.loadNextMap = -1; // @0x110f66-70
        if (v !== -1) gstate.curMap = v; // SetLoadNextMap @0x13f4d6 (S12: [ev+0xe9] armed below)
        ev.loadNextMapPending = true; // SetLoadNextMap @0x13f4c4: strb #1,[ev+0xe9] @0x13f4c8 (op75 tail b.w @0x110f78 / op76 bl @0x110fc2)
        ev.skip = false; // StopSkip @0x10ffb2
        emit({ k: 'load-next-map', map: v });
        return;
      }
      case 76: { // SetLoadNextMap + SetDefScriptOffset(arg1, lock) @0x110f7d
        const map = s16(resolveOperand(cmd, 0, 'u32'));
        const off = resolveOperand(cmd, 1, 'i32');
        gstate.loadNextMap = -1; // @0x110fb6-c0
        if (map !== -1) gstate.curMap = map; // SetLoadNextMap @0x13f4d6
        ev.loadNextMapPending = true; // SetLoadNextMap @0x13f4c4: strb #1,[ev+0xe9] @0x13f4c8 (op75 tail b.w @0x110f78 / op76 bl @0x110fc2)
        ev.skip = false;
        setDefScriptOffset(off, true);
        emit({ k: 'load-next-map', map });
        emit({ k: 'def-offset', offset: gstate.defOffset, locked: gstate.defLocked });
        return;
      }
      case 77: emit({ k: 'world-map', map: resolveOperand(cmd, 0, 'i32') }); ev.skip = false; return;
      case 78: { // SetDefScriptOffset(arg, no-lock) @0x11100b
        const off = resolveOperand(cmd, 0, 'i32');
        setDefScriptOffset(off, false);
        emit({ k: 'def-offset', offset: gstate.defOffset, locked: gstate.defLocked });
        return;
      }
      case 79: ev.mapName = true; emit({ k: 'map-name' }); return;
      case 80: case 81: case 82:
        emit({ k: 'map', name: opName(op), args: cmdArgs(cmd) }); return;
      case 83: // chapter clear @0x11109a (§1.6 sequence: StopSkip + SetGoMainMenu + network clear)
        rop5RunChapterClear83(getGameCase2Ctx(), cmd);
        return;
      case 84: case 85: case 86: case 87: case 88: case 89:
      case 92: case 94: // field moves (SetMoveFieldEvent family)
        ev.fieldBusy = true;
        emit({ k: 'field', name: opName(op), args: cmdArgs(cmd) });
        return;
      case 90: case 91: // camera focus on/off @0x10d454 poll
        ev.cameraBusy = true;
        emit({ k: 'camera', name: opName(op), args: cmdArgs(cmd) });
        return;
      case 93: { // SetShake+PlayVib @0x11137c (op93): u16@8/u16@10 under the
        // shared @4.0 gate, @5.0 bank, halfword reads (@0x111382-ec: ldrh
        // direct / ldrh [bank, idx<<3]). With the SLM camera live
        // (@0x1113a2: sl != 0 && [sl+0x3c] != 0 — host-gated) it calls
        // SetShake @0x10cf10: [cam+0x18] = (u16@8 == 1) (rsbs/adc with PLAIN
        // adc — no shift operand @0x1113b4-b8: a 1/0 test, not a magnitude),
        // [cam+0x19] = 0, [cam+0x1a] = s16(u16@10), +0x1c..0x23 cleared
        // (@0x10cf10-1c tail memset 8). Only when s16(u16@8) == 1
        // (@0x1113c0-c4) does it tail-call PlayVib(1, 0x1f4, 0) @0x10e79c —
        // a 500 ms vibrate, gated on the vib option byte [GS+0x2c1c0]
        // (@0x10e7aa, the reducer's 'vib' lane). Corpus: 1,452 instances,
        // all direct, u16@8 in {0,1,4,6} -> 695 vibrate. The audio leg goes
        // out via emitSound (audio.js case 93); the shake is not audio, so
        // the VM publishes `field-shake` for the host camera lane.
        const a0 = qg16u(cmd, 8);
        emit({ k: 'field-shake', on: a0 === 1, amp: qg16(cmd, 10) });
        emitSound(cmd);
        return;
      }
      case 95: case 96: case 97: case 98: case 100: case 101:
        emitSound(cmd); return;
      case 99: emitSound(cmd); ev.voiceBusy = true; return; // parks
      case 102:
        rop5RunSelectStart102(ev, cmd, resolveOperand, emit, sessionNowMs());
        return;
      case 103: // SetSelectQ(text) @0x140470: [0x104] AND [0x2c] = Q
        ev.select.question = resolveText(cmd, 0);
        ev.print.text = ev.select.question; // the Q prints through the box (K §5)
        emit({ k: 'select-q', text: ev.select.question }); return;
      case 104: { // SetSelectA(text, value) @0x140478 (max 2/3 options by
        // mode 0/1; the slot write is capped, the emit stays (K-scene §5)).
        const text = resolveText(cmd, 0);
        // Value: @4.0 indirect with bank @5.0 DIRECT (@0x1117b4 — the
        // parser paints this argv always-global), else u32@12.
        const va = cmd.args.argv[1];
        const value = va.indirect
          ? readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, va.index) : i32(va.raw);
        const s = ev.select;
        const overCap = (s.mode === 0 && s.answers.length >= 2)
          || (s.mode === 1 && s.answers.length >= 3);
        if (!overCap) s.answers.push({ text, branch: value });
        if (!overCap) ev.selectOptions.push({ text, value });
        emit({ k: 'select-a', text, value });
        return;
      }
      case 105: // SetSelectShow: parks; answer fires RunEventScript @0x140650
        ev.skip = false; // StopSkip @0x1117dc
        ev.selectOpen = true; // [ev+0x120]=1 @0x148b62
        ev.select.answer = null;
        emit({ k: 'select-show', options: ev.selectOptions.map((o) => o.text) });
        return;
      case 106: case 107: return; // sentinels (router-handled, no case body)
      case 108: { // SetSwitchCollLock(sxtb(arg), 1) @0x111640 (tail-calls the
        // engine; the return convention is assumed advance — J-vm §6).
        const w = (cmdU8(cmd, 4) & 1)
          ? readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU32(cmd, 8)) : cmdU32(cmd, 8);
        gs.setSwitchCollLock(s8(w), 1); // tail SetSwitchCollLock(sxtb, 1) @0x111662-70
        emit({ k: 'switch-coll-lock', v: s8(w) });
        return;
      }
      default: break;
    }
    runGameCase2(cmd);
  };
  // Resolved numeric argv for generic event payloads (no text reads here).
  const cmdArgs = (cmd) => cmd.args.argv.map((a) => (
    a.indirect ? readVar(a.bank === 'local' ? 1 : 0, a.index) : a.raw
  ));
  // SetDefScriptOffset(v, lock) @0x14f0fa: one-shot lockable; v=-1 ignored.
  const setDefScriptOffset = (v, lock) => {
    if (gstate.defLocked) return;
    if (i32(v) + 1 === 0) return;
    gstate.defOffset = i32(v);
    if (lock) gstate.defLocked = true;
  };
  // [p5-S01] P5-C18: RunEventScript(id, b1, b2, b3) @0x150ea4, the ONE fire
  // path every event-script dispatch takes. `absolute` is the caller's b3
  // (4th bool, `str [sp]` before the bl): select/fight/QTE/choice-timeout and
  // all seven minigame verdicts pass 0 (ADD [0x20]); game-over-retry and both
  // scenario-timer expiries pass 1 (ABSOLUTE). The [0x24] write lock plays no
  // part here — it gates SetDefScriptOffset writes only (@0x14f0fa).
  // Deferral (@0x150eb8-eda): a type-1 form open stashes {id,b3} into
  // [0x4a]/[0x4b]/[0x50] and does NOT fire (the CloseThisForm(2) close lands
  // on a form the port never mounts — the stash + refire rules below are the
  // observable contract). A refire while stashed with a DIFFERENT id is
  // dropped without clearing (@0x150eee-f4); the matching refire adds iff
  // BOTH the stashed and the current b3 are 0 (@0x150f02-10). id==-1 skips
  // the fire but still clears the stash (@0x150ef6-52). Every completed fire
  // clears the stash. Returns the outcome for the host/tests.
  const setInGameState = (mode) => { // SetGameState @0x150df4, store @0x150e52
    const next = s8(mode);
    if (gstate.mode === next) return;
    gstate.mode = next;
    if (next === 0) gstate.formSerial += 1; // LoadState(0) -> MakeInGameForm
  };
  const bumpFirstExec = () => { // RunEventScript b1 tail @0x150f56-66: [0x25]+1, kept only while sxtb <= 2
    const n = (gstate.firstExecCount + 1) & 0xff;
    if (s8(n) <= 2) gstate.firstExecCount = n;
  };
  const firstExecFade = (rgb) => { // b1 && !b2 @0x150f22-44: SetFadeState(ev, chan 0, flag 2, [0x44],[0x46],[0x48], limit 0)
    const [r, g, b] = Array.isArray(rgb) ? rgb : [0, 0, 0];
    const c = (v) => Math.min(255, Math.max(0, s16(v | 0)));
    ev.fade[0] = { flag: 2, limit: 0, counter: 0, r: c(r), g: c(g), b: c(b) }; // limit-0 snap: alpha 100, state 2 (@0x13fe5a-0x13fe7c)
  };
  const runEventScript = (id, absolute, opts = {}) => {
    const b1 = opts.b1 === true;
    const b2 = opts.b2 === true;
    pauseAllTimers(true); // @0x150eb8, before even the deferred/dropped/-1 legs
    const sid = i32(id);
    if (gs.isFormType1Open()) {
      if (gstate.runDefer === null) gstate.runDefer = { id: sid, absolute: Boolean(absolute) };
      if (b1) bumpFirstExec(); // the deferral arm branches to @0x150f56
      return 'deferred';
    }
    let stashedAbsolute = false;
    if (gstate.runDefer !== null) {
      if (sid !== gstate.runDefer.id) return 'dropped'; // @0x150ef4 -> @0x150f6a: no [0x25] bump
      stashedAbsolute = gstate.runDefer.absolute;
    }
    gstate.runDefer = null;
    if (sid + 1 === 0) {
      setInGameState(1); // the -1 leg also reaches SetGameState @0x150f18
      if (b1 && !b2) firstExecFade(opts.rgb);
      if (b1) bumpFirstExec();
      return 'skipped';
    }
    const target = (stashedAbsolute || absolute) ? sid : i32(sid + gstate.defOffset);
    // [p5-S01-mfix] via fireBlock: RunEventScript calls FireScript @0x10a294
    // (@0x150f14), whose first store is [gm+0x58]=1 (@0x10a298) before the
    // engine call — the gmFired the tick idle gate reads.
    fireBlock(target);
    setInGameState(1); // SetGameState(1,1) @0x150f1e
    if (b1 && !b2) firstExecFade(opts.rgb);
    if (b1) bumpFirstExec();
    return 'fired';
  };

  // ---- [p5-S03] P5-C20 scenario timers (cGameInGameState @0x14fedc-0x1515c8) ----
  // The engine clock reads (GetTickCount-style vcall in PauseTimer/ProcTimer2/
  // DrawTimer) are the session ms clock; i64 lanes stay exact in JS numbers
  // for every script-reachable value (|s16*1000| arms, i32 checkpoint).
  const timerElapsed = (t) => (t.paused ? t.accum : t.accum + (sessionNowMs() - t.start));
  const timerRemain = (t) => { // DrawTimer @0x1512a8-0x15139a
    const el = timerElapsed(t);
    return el >= t.duration ? 0 : t.duration - el;
  };
  const setTimerMotion = () => { // SetTimerMotion @0x150090
    const art = gs.getTimerMotionArt();
    const t = gstate.timer;
    if (!t.motion) t.motion = { set: art.set, action: art.action }; // SetSprite @0x1814cc
    else t.motion.action = art.action; // ChangeAction @0x1814ac
  };
  // PauseTimer @0x1500d4 / PauseTimer2 @0x150358: duration <= 0 or already in
  // the requested state -> nothing. To-paused with reset=0 folds the running
  // span into the accumulator; to-running restamps (and zeroes on reset).
  const pauseTimerLane = (t, pause, reset, withMotion) => {
    if (t.duration <= 0) return;
    if (t.paused === pause) return;
    t.paused = pause;
    if (pause) {
      if (!reset) t.accum += sessionNowMs() - t.start; // @0x150150
    } else {
      t.start = sessionNowMs();
      if (reset) t.accum = 0;
      if (withMotion) setTimerMotion(); // tail @0x1501a4 (main lane only)
    }
    t.remain = timerRemain(t);
  };
  const initTimer = () => { // InitTimer @0x14fedc
    const t = gstate.timer;
    t.duration = -1; t.initialDuration = -1; t.start = -1; t.accum = -1; t.cpMs = -1; t.cpId = -1;
    t.id = -1; t.paused = true; t.show = false; t.cpAbs = false;
    t.motion = null; t.remain = 0;
  };
  const initTimer2 = () => { // InitTimer2 @0x150224
    const t = gstate.timer2;
    t.duration = -1; t.initialDuration = -1; t.start = -1; t.accum = -1; t.id = -1;
    t.paused = false; t.remain = 0;
  };
  // [p5-S13] [qte+0x10] != -1 is the host singleton's byte; a bare unit
  // session (no gameState hook) keeps the VM's own mirror.
  const qteActiveNow = () => (typeof gs.qteActive === 'function' ? gs.qteActive() === true : ev.qteActive);
  const exitTimerQte = (fromProcessor) => {
    if (!fromProcessor || !qteActiveNow()) return false;
    gs.exitQte?.(); // ExitQTE @0x11e2ea on the host singleton
    ev.qteActive = false; ev.qteBusy = false; // ExitQTE @0x11e2ea
    return true;
  };
  const timerTimeOver = (fromProcessor = false) => { // TimerTimeOver @0x1510ec
    const id = gstate.timer.id;
    const exitQte = exitTimerQte(fromProcessor); // DrawTimer @0x1515be; not AddTimerTime
    events.push({ op: 228, block: sc.block, at: sc.cursor, k: 'timer-expire', lane: 1, id, exitQte });
    runEventScript(id, true);
    initTimer();
  };
  const timerTimeOver2 = (fromProcessor = false) => { // TimerTimeOver2 @0x150f7c
    const id = gstate.timer2.id;
    const exitQte = exitTimerQte(fromProcessor); // ProcTimer2 @0x15107e; not AddTimer2Time
    events.push({ op: 233, block: sc.block, at: sc.cursor, k: 'timer-expire', lane: 2, id, exitQte });
    runEventScript(id, true);
    initTimer2();
  };
  // StartTimer @0x1501b4: store show/duration/id, accum=0, then
  // PauseTimer(0,1) + PauseTimer(1,1) — the arm lands PAUSED until a host
  // PauseAllEventTimer(0) resume — plus the SetTimerMotion tail. The
  // checkpoint words are NOT touched (only InitTimer clears them).
  const startTimer = (show, ms, id) => {
    const t = gstate.timer;
    t.show = show; t.duration = ms; t.initialDuration = ms; t.id = i32(id); t.accum = 0;
    pauseTimerLane(t, false, true, true);
    pauseTimerLane(t, true, true, true);
    setTimerMotion();
    t.remain = timerRemain(t);
  };
  const startTimer2 = (ms, id) => { // StartTimer2 @0x15041c (same dance, no motion)
    const t = gstate.timer2;
    t.duration = ms; t.initialDuration = ms; t.id = i32(id); t.accum = 0;
    pauseTimerLane(t, false, true, false);
    pauseTimerLane(t, true, true, false);
    t.remain = timerRemain(t);
  };
  // SetCheckPointTimer @0x14ff84 (the 0x00000000FFFFFFFF sentinel arm is
  // unreachable from the script ops, which sign-extend; ms=-1 lands here).
  const setCheckPointTimer = (ms, absolute, id) => {
    const t = gstate.timer;
    t.cpMs = ms; t.cpAbs = Boolean(absolute); t.cpId = i32(id);
  };
  const addTimerTime = (a, s) => { // AddTimerTime @0x15110c: LIMIT += (a?+s:-s)
    const t = gstate.timer;
    if (t.duration <= 0) return;
    t.duration += a !== 0 ? s : -s;
    t.remain = timerRemain(t);
    if (t.duration <= 0) timerTimeOver(); // @0x151164
  };
  const addTimer2Time = (s) => { // AddTimer2Time @0x15108e
    const t = gstate.timer2;
    if (t.duration <= 0) return;
    t.duration += s;
    t.remain = timerRemain(t);
    if (t.duration <= 0) timerTimeOver2();
  };
  // IsTimerOnState(/2) @0x150038/@0x15046a: keep the arm while an ordinary
  // event/menu is active; a live QTE enables either lane in those states.
  const isTimerOnState = (t) => t.duration !== -1 && (gstate.mode === 0 || qteActiveNow());
  // ProcTimer2 @0x150f9c (after the manager Run @0x1517b2).
  const procTimer2 = () => {
    const t = gstate.timer2;
    if (!isTimerOnState(t)) return;
    t.remain = timerRemain(t);
    if (timerElapsed(t) >= t.duration) timerTimeOver2(true); // @0x151070-84
  };
  // DrawTimer @0x1511cc, state leg (the pixels publish through vmTimerState):
  // visible motion action != 0 freezes expiry (@0x151226-284); hidden
  // timers bypass that draw branch and keep processing. The
  // checkpoint display-clamps remaining UP (@0x1513ee), fires once
  // (@0x15154e, b3 = the checkpoint absolute byte), clears itself; expiry at
  // remaining < 1 (@0x1515a4). The ExitQTE @0x11e2ea pre-fire leg surfaces as
  // the 'timer-expire' event the host consumes.
  const drawTimerLogic = () => {
    const t = gstate.timer;
    if (!isTimerOnState(t)) return null;
    if (t.show && t.motion && t.motion.action !== 0) return vmTimerState().main;
    let remaining = timerRemain(t);
    if (t.cpMs !== -1 && t.cpMs >= remaining) remaining = t.cpMs;
    t.remain = remaining;
    const painted = vmTimerState().main; // digits precede callbacks @0x1514d6/0x151578
    if (t.cpMs !== -1 && t.cpMs >= remaining) {
      const id = t.cpId;
      const absolute = t.cpAbs;
      events.push({
        op: 231, block: sc.block, at: sc.cursor, k: 'timer-checkpoint', lane: 1, id, absolute,
      });
      runEventScript(id, absolute);
      setCheckPointTimer(-1, false, -1); // @0x1515a0
      t.remain = remaining; // the DrawTimer-local clamp survives the entry pause
    }
    if (remaining < 1) timerTimeOver(true);
    return painted; // callback state changes cannot erase paint already issued this Draw
  };
  const drawTimers = () => {
    return gstate.mode === 3 || gstate.mode === 4 ? null : drawTimerLogic(); // Draw @0x15162a
  };
  // ---- [p5-S06] P5-C28 cGameInGameEvent ETimer lanes (0 = timed choice, 1 = inquiry) ----
  // Slot @0x140020 idx 0: dur [ev+0x124]..paused [0x13c]; idx 1: dur [ev+0x168]..paused [0x180].
  const etimer1On = (ms) => etimerOn(ev.inqTimer, ms, sessionNowMs());
  const inquiryTimerPause = (pause, nowMs = clockNowMs) => etimerPause(ev.inqTimer, pause, Math.trunc(Number(nowMs)));
  // ETimerDraw(1) return @0x1403fc-0e: elapsed >= duration. Port guard: a lane
  // never armed (a vmOpen without op150) reports false; natively StartInquiry
  // always arms it (@0x1490f2).
  const inquiryTimerExpired = (nowMs = clockNowMs) => etimerExpired(ev.inqTimer, Math.trunc(Number(nowMs)));
  const inquiryTimerState = (nowMs = clockNowMs) => etimerState(ev.inqTimer, Math.trunc(Number(nowMs)));
  const choiceTimerPause = (pause, nowMs = clockNowMs) => etimerPause(
    ev.choiceTimer, pause, (clockNowMs = Math.trunc(Number(nowMs))),
  );
  const choiceTimerAdd = (ms, nowMs = clockNowMs) => etimerAdd(ev.choiceTimer, ms, Math.trunc(Number(nowMs)), sessionPatchPolicy);
  const choiceTimerExpired = (nowMs = clockNowMs) => etimerExpired(ev.choiceTimer, Math.trunc(Number(nowMs)));
  const choiceTimerState = (nowMs = clockNowMs) => etimerState(ev.choiceTimer, Math.trunc(Number(nowMs)));
  // The inquiry [0x98] closing-sprite end @0x17f7f4-3c: InitInquiry @0x140c14
  // (clears [0x15f]/[0x161]/[0x163]/[0x162], ETimerInit(1)), then
  // RunEventScript([form+0x266],0,0,0) — the -1 sentinel skips the CALL itself
  // (@0x17f820-22), so no PauseAllEventTimer/SetGameState side effect — then
  // SetDead (the host tears the frame down).
  const inquiryClosed = (fireId = -1) => {
    ev.inquiryOpen = false; ev.inquiryAns = false; ev.inquiryClosing = false;
    ev.inqDamageBusy = false; ev.inqDamage = null;
    etimerInit(ev.inqTimer);
    const id = Number.isInteger(fireId) ? i32(fireId) : -1;
    if (id + 1 === 0) return 'skipped';
    return runEventScript(id, false);
  };
  // PauseAllEventTimer @0x150588 -> ETimerAllPause @0x1401f6 (lane 0 select + lane 1 inquiry).
  const pauseAllTimers = (paused, nowMs = clockNowMs) => {
    clockNowMs = Math.trunc(Number(nowMs)); // lifecycle notifications have their own clock
    pauseTimerLane(gstate.timer, Boolean(paused), false, true);
    pauseTimerLane(gstate.timer2, Boolean(paused), false, false);
    etimerPause(ev.choiceTimer, Boolean(paused), clockNowMs); // @0x140200
    etimerPause(ev.inqTimer, Boolean(paused), clockNowMs); // @0x14020e
  };
  // NotifyResume @0x1511b8: Add3AllEventTimer @0x151178 (+4000 ms to all timer lanes), then resume.
  const resumeAllTimers = (nowMs = clockNowMs) => {
    clockNowMs = Math.trunc(Number(nowMs));
    addTimerTime(1, 4000);
    rop5CapScenarioTimerOnResume(gstate.timer, timerElapsed(gstate.timer), sessionPatchPolicy);
    gstate.timer.remain = timerRemain(gstate.timer);
    addTimer2Time(4000);
    rop5CapScenarioTimerOnResume(gstate.timer2, timerElapsed(gstate.timer2), sessionPatchPolicy);
    gstate.timer2.remain = timerRemain(gstate.timer2);
    etimerAdd(ev.choiceTimer, 4000, clockNowMs, sessionPatchPolicy); // Add3AllEventTimer ETimerAdd(0,4000) @0x15119e
    etimerAdd(ev.inqTimer, 4000, clockNowMs, sessionPatchPolicy); // Add3AllEventTimer ETimerAdd(1,4000) @0x1511ae
    pauseAllTimers(false, clockNowMs);
  };

  let gameCase2Ctx = null;
  const getGameCase2Ctx = () => (gameCase2Ctx ??= {
    ev, eng, gs, gstate, patchPolicy: sessionPatchPolicy,
    opName, readVar, resolveOperand, resolveText, emit, cmdArgs,
    qteCase, qg16, qg16u, qgS8, qgT, qg32,
    resetCharSlot, etimer1On, setClueState, sessionNowMs, where,
  });

  const runGameCase2 = (cmd) => {
    const handler = GAME_CASE2_HANDLERS[cmd.op];
    if (handler) {
      handler(getGameCase2Ctx(), cmd);
      return;
    }
    runGameCase3(cmd);
  };
  // Effect-sprite slots (ev.effSlots, slot-indexed ×3): 189 occupies by
  // slot, 191 frees by id, 195 polls all-null. See the cases above.

  // [p5-S01] P5-C06: minigame launch common head — StopSkip (@0x10ffb2) +
  // SetDeadAllEventUiForm(-1) (@0x1492f0: the host closes the dead-list forms
  // on the launch event) + operand decode + per-game busy arm. The ::Run
  // tail/CALL opens the form + SetXParam — the host mounts the registry
  // controller (render/rop5/minigame.js) from the emitted params.
  const minigameCase = (cmd) => {
    const { op } = cmd;
    const entry = rop5MinigameForOp(op);
    ev.skip = false; // @0x10ffb2 (every minigame case head)
    let params;
    if (op === 243) {
      // Keypad case @0x11361e -> RunEPKcii @0x1648d4 (text, int, int): the
      // text is databank+u32@8 direct (resolveText; the var leg
      // double-derefs var[var[idx]] @0x113646-4e — refused as
      // var-text-unproven like every other text op), then two gated i16.
      params = { text: resolveText(cmd, 0), p1: qg16(cmd, 12), p2: qg16(cmd, 14) };
    } else if (op === 245) {
      // Dial case @0x113676 -> RunEbaaaaii @0x1630c4 via CALL bl @0x1136f4
      // (returns to the @0x113b64 epilogue — same observable install as the
      // tails in the port's split): a0 = (u16@8 == 1) as 0/1 — `sub r6,r0,#1;
      // rsbs r0,r6,#0; adc r0,r0,r6` @0x1136d6-40 is the is-zero idiom (r0 =
      // carry = (r6==0)), and the callee takes a bool first param
      // (RunEbaaaaii). u16 direct or gated halfword; bytes @0xa-@0xd ALWAYS
      // direct sxtb, a5/a6 gated halves.
      const gated = (cmdU8(cmd, 4) & 1) !== 0;
      const bank = (cmdU8(cmd, 5) & 1) ? 1 : 0;
      const raw0 = gated ? readVar(bank, cmdU16(cmd, 8)) & 0xffff : cmdU16(cmd, 8);
      params = {
        dial: raw0 === 1 ? 1 : 0,
        b: [s8(cmdU8(cmd, 10)), s8(cmdU8(cmd, 11)), s8(cmdU8(cmd, 12)), s8(cmdU8(cmd, 13))],
        p5: gated ? s16(readVar(bank, cmdU16(cmd, 14))) : s16(cmdU16(cmd, 14)),
        p6: gated ? s16(readVar(bank, cmdU16(cmd, 16))) : s16(cmdU16(cmd, 16)),
      };
    } else {
      // Shared case @0x113580: (u32 full word, i16, i16) via the shared gate
      // (@4.0 direct vs @5.0-banked halves; p1/p2 sxth @0x1135da+).
      const gated = (cmdU8(cmd, 4) & 1) !== 0;
      const bank = (cmdU8(cmd, 5) & 1) ? 1 : 0;
      params = gated
        ? {
          p0: u32(readVar(bank, cmdU32(cmd, 8))),
          p1: s16(readVar(bank, cmdU16(cmd, 12))),
          p2: s16(readVar(bank, cmdU16(cmd, 14))),
        }
        : { p0: cmdU32(cmd, 8), p1: s16(cmdU16(cmd, 12)), p2: s16(cmdU16(cmd, 14)) };
    }
    ev.minigameBusy[op] = true;
    emit({
      k: 'minigame', op, game: entry.game, formId: entry.formId, params,
      deadForms: [7, 6, 2, 26, 27, 18, 19, 22, 31, 25, 72], // SetDeadAllEventUiForm(-1) @0x1492f0
    });
  };

  function runOp236BigGoal(policy) {
    const idx = gs.getSwitchGoalIdx();
    if (gs.getSwitchGoalShown(idx) !== 0) {
      emit({ k: 'bigoal', idx, shown: true, armed: false, startBigGoal: false });
      return;
    }
    ev.goalBig = true;
    gs.setSwitchGoalShown(idx);
    const row = gs.getGoalRow(idx);
    const validRange = row.withinRange && (idx >= 0 || !applyRoP5Patch(policy, 'ROP5-B22', 'vm.op236IdxBounds', { idx }));
    const startShown = s16(row.startShown);
    const start = validRange && startShown + 1 !== 0;
    if (start) gs.startBigGoalIdx(startShown);
    emit({ k: 'bigoal', idx, startShown, shown: false, armed: true, startBigGoal: start });
  }

  const runGameCase3 = (cmd) => {
    const { op } = cmd;
    // Shared single-query case @0x112e57 (arg = @4.0?var[u32@8]:u16@8,
    // dest bank[s8@10] = {sxtb(result), sign}).
    if ((op >= 211 && op <= 215) || op === 217 || op === 218 || op === 219
      || op === 222 || op === 223) {
      const arg = (cmdU8(cmd, 4) & 1)
        ? s16(readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU32(cmd, 8)) & 0xffff)
        : s16(argU16(cmd, 8));
      let r;
      if (op === 217) r = gs.getSwitchClearChapter(arg);
      else if (op === 211) r = gs.getMainCharacter() === arg ? 1 : 0; // ==1 idiom @0x112eba
      else if (op >= 212 && op <= 215) r = gs.getSwitchCollData(op - 212, arg);
      else if (op === 218) r = gs.getSwitchCollData(0, arg) > 0 ? 1 : 0;
      else if (op === 219) r = gs.checkCursor(arg);
      else if (op === 222) r = gs.isHaveItemIdx(arg) !== 0 ? 1 : 0;
      else r = gs.getSwitchExtra(0, arg) > 0 ? 1 : 0; // 223
      writeVar((cmdU8(cmd, 5) & 1) ? 1 : 0, s8(cmdU8(cmd, 10)), s8(r));
      return;
    }
    switch (op) {
      case 216: { // GetSwitchEvent AND7 @0x11300d (dest s8@22, bank @5.0)
        const vals = [];
        for (let i = 0; i < 7; i++) {
          const raw = argU16(cmd, 8 + i * 2);
          const v = (cmdU8(cmd, 4) & 1)
            ? s16(readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, raw) & 0xffff) : s16(raw);
          vals.push(v);
        }
        let r = 1;
        for (const v of vals) {
          if (v + 1 === 0) continue; // -1 skips @0x11302c
          r = gs.getSwitchEvent(v);
          if (r === 0) break;
        }
        writeVar((cmdU8(cmd, 5) & 1) ? 1 : 0, s8(cmdU8(cmd, 22)), s8(r));
        return;
      }
      case 220: { // CheckCursor-gated AND6 @0x1130ac (dest s8@22)
        const gate = (cmdU8(cmd, 4) & 1)
          ? s16(readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU32(cmd, 8)) & 0xffff)
          : s16(argU16(cmd, 8));
        let r = gs.checkCursor(gate);
        if (r === 1) {
          r = 1;
          for (let i = 1; i < 7; i++) {
            const raw = argU16(cmd, 8 + i * 2);
            const v = (cmdU8(cmd, 4) & 1)
              ? s16(readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, raw) & 0xffff) : s16(raw);
            if (v + 1 === 0) continue;
            r = gs.getSwitchEvent(v);
            if (r === 0) break;
          }
        }
        writeVar((cmdU8(cmd, 5) & 1) ? 1 : 0, s8(cmdU8(cmd, 22)), s8(r));
        return;
      }
      case 221: { // select-precheck AND4 @0x113123 (dest s8@20)
        const a = (cmdU8(cmd, 4) & 1)
          ? readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, argU16(cmd, 8)) & 0xffff
          : argU16(cmd, 8);
        const b = (cmdU8(cmd, 4) & 1)
          ? s16(readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, argU16(cmd, 10)) & 0xffff)
          : s16(argU16(cmd, 10));
        const pre = gs.getSelectPrecheck();
        let r = 0;
        if (pre.a === a && s8(pre.b) === b) { // ldrsb vs sxth @0x113164
          r = 1;
          for (let i = 2; i < 6; i++) {
            const raw = argU16(cmd, 8 + i * 2);
            const v = (cmdU8(cmd, 4) & 1)
              ? s16(readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, raw) & 0xffff) : s16(raw);
            if (v + 1 === 0) continue;
            r = gs.getSwitchEvent(v);
            if (r === 0) break;
          }
        }
        writeVar((cmdU8(cmd, 5) & 1) ? 1 : 0, s8(cmdU8(cmd, 20)), s8(r));
        return;
      }
      case 224: { // CheckCursorAnyFire10 @0x1131e7 (may FireScript mid-pump)
        if (!gs.isItemCursorState()) return;
        const cur = s16(gs.getItemCursor());
        let match = false;
        for (let i = 0; i < 4; i++) {
          const raw = argU16(cmd, 8 + i * 2);
          const v = (cmdU8(cmd, 4) & 1)
            ? s16(readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, raw) & 0xffff) : s16(raw);
          if (v + 1 !== 0 && v === cur) { match = true; break; }
        }
        if (!match) engineFireScript(10); // stacked (pump busy) @0x113254
        return;
      }
      case 225: { // ReadMgrByte @0x113269: dest = {s8[mgr+0x2c1b0], sign}
        const v = gs.readMgrByte(0x2c1b0);
        writeVar(cmdArgBank(cmd, 0), s8(cmdU8(cmd, 8)), s8(v)); // sign @0x113290
        return;
      }
      case 226: { // GetSwitchExtra AND3 @0x112f6a (dest s8@14)
        let r = 1;
        for (let i = 0; i < 3; i++) {
          const raw = argU16(cmd, 8 + i * 2);
          const v = (cmdU8(cmd, 4) & 1)
            ? s16(readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, raw) & 0xffff) : s16(raw);
          if (v + 1 === 0) continue;
          if (gs.getSwitchExtra(1, v) === 0) { r = 0; break; }
        }
        writeVar((cmdU8(cmd, 5) & 1) ? 1 : 0, s8(cmdU8(cmd, 14)), s8(r));
        return;
      }
      case 227: { // ReadObjByte @0x112fdf: dest = {guard+0x27, 0}
        const v = gs.getLoadingGuard();
        writeVar(cmdArgBank(cmd, 0), s8(cmdU8(cmd, 8)), v & 0xff, 0);
        return;
      }
      case 228: { // StartTimer @0x11329a: bool=(u16@8==1) (@0x1132d2 rsbs/adc),
        // ms = s16(u16@0xa)*1000 (smulbb @0x1132de), id = u32@0xc; @4/@5 indirect.
        const show = (resolveOperand(cmd, 0, 'i32') & 0xffff) === 1;
        const ms = resolveOperand(cmd, 1, 'i16') * 1000;
        const id = resolveOperand(cmd, 2, 'i32');
        startTimer(show, ms, id);
        emit({ k: 'timer', lane: 1, act: 'start', show, ms, id });
        return;
      }
      case 229: { // AddTimerTime @0x113302: (s8(u16@8), u16@0xa*1000)
        const a = resolveOperand(cmd, 0, 's8');
        const rawMs = Math.imul(resolveOperand(cmd, 1, 'i32') & 0xffff, 1000);
        const s = applyRoP5Patch(sessionPatchPolicy, 'ROP5-B22', 'vm.op229Delta32', { rawMs })
          ? rawMs
          : s16(rawMs);
        addTimerTime(a, s);
        emit({
          k: 'timer', lane: 1, act: 'add', sign: a,
          deltaMs: a !== 0 ? s : -s, ms: gstate.timer.duration,
        });
        return;
      }
      case 230: { // SetCheckPointTimer(s16@8 RAW ms, bool=0, s16@0xa) @0x113344
        const ms = resolveOperand(cmd, 0, 'i16');
        const id = resolveOperand(cmd, 1, 'i16');
        setCheckPointTimer(ms, false, id);
        emit({ k: 'timer', lane: 1, act: 'checkpoint', ms, id, absolute: false });
        return;
      }
      case 231: { // SetCheckPointTimer(i32@8 ms, bool=1, i32@0xc) @0x113396
        const ms = resolveOperand(cmd, 0, 'i32');
        const id = resolveOperand(cmd, 1, 'i32');
        setCheckPointTimer(ms, true, id);
        emit({ k: 'timer', lane: 1, act: 'checkpoint', ms, id, absolute: true });
        return;
      }
      case 232: // InitTimer @0x1133e4
        initTimer();
        emit({ k: 'timer', lane: 1, act: 'init' });
        return;
      case 233: { // StartTimer2(i32@8*1000, i32@0xc) @0x1133f6 (muls @0x113422)
        const ms = Math.imul(resolveOperand(cmd, 0, 'i32'), 1000);
        const id = resolveOperand(cmd, 1, 'i32');
        startTimer2(ms, id);
        emit({ k: 'timer', lane: 2, act: 'start', ms, id });
        return;
      }
      case 234: // InitTimer2 @0x113442
        initTimer2();
        emit({ k: 'timer', lane: 2, act: 'init' });
        return;
      case 236: // GetSwitchGoalShow @0x113788 (no args)
        runOp236BigGoal(sessionPatchPolicy);
        return;
      case 235: case 238: { // SetSwitchGoalState @0x113452 (mode 1 for 235, 2 for 238):
        const mode = op === 235 ? 1 : 2;
        const idx = s16((cmdU8(cmd, 4) & 1)
          ? readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU16(cmd, 8))
          : cmdU16(cmd, 8));
        gs.setSwitchGoalState(idx, mode);
        const row = gs.getGoalRow(idx);
        if (!row.withinRange) return; // count <= idx @0x11349e
        if (gs.getSwitchNetGuard() !== 0) return; // [switch+0x27] @0x1134ac
        if (row.active !== 0) return; // s16[row+4] @0x1134ca
        if (s16(row.startShown) + 1 === 0) return; // @0x1134d2
        ev.skip = false;
        if (op === 238) {
          eng.netFlag = false; // strb 0, [eng+0x36d] @0x1134fe
          emit({ k: 'goal-net', idx, startShown: s16(row.startShown) });
        } else {
          ev.goalBig = true;
          gs.startBigGoalIdx(s16(row.startShown));
          emit({ k: 'bigoal', idx, startShown: s16(row.startShown), armed: true });
        }
        return;
      }
      case 237: emit({ k: 'goal', name: opName(op), args: cmdArgs(cmd) }); return;
      case 239: case 240: case 241: case 242: case 243: case 244: case 245:
        minigameCase(cmd); return; // [p5-S01] P5-C06 launch cases (see helper)
      case 246: { // UseSpecificItem(int) tail @0x113724: u32@8, or the 32-bit var word when @4.0 (@0x113714)
        const v = (cmdU8(cmd, 4) & 1)
          ? readVar((cmdU8(cmd, 5) & 1) ? 1 : 0, cmdU32(cmd, 8))
          : cmdU32(cmd, 8);
        gs.useSpecificItem(v | 0);
        emit({ k: 'item', name: opName(op), args: cmdArgs(cmd) });
        return;
      }
      case 248: emit({ k: 'scene', name: opName(op), args: cmdArgs(cmd) }); return;
      case 249: emit({ k: 'sprite-pre', args: cmdArgs(cmd) }); return;
      case 250: { // SetSubField(1,map,sub,flag) @0x11382d (barrier wait)
        const map = resolveOperand(cmd, 0, 'i16');
        const sub = resolveOperand(cmd, 1, 'i16');
        const flag = resolveOperand(cmd, 2, 'i16');
        ev.printBox.show = 0; // ShowPrintWindow(0,0) @0x11385c
        ev.subfieldBusy = true;
        const old = gstate.curMap; gstate.p1c = s16(sub); gstate.curMap = s16(map); gstate.loadNextMap = old; gstate.p1e = s16(flag); // SetSubField show @0x14f194-0x14f19c
        emit({ k: 'subfield', show: true, map, sub, flag });
        return;
      }
      case 251: // SetSubField(0,0,0,0) @0x11387f
        ev.subfieldBusy = true;
        if (gstate.loadNextMap !== -1) gstate.curMap = gstate.loadNextMap; gstate.loadNextMap = -1; gstate.p1e = -1; // hide @0x14f1b4-0x14f1c2
        emit({ k: 'subfield', show: false });
        return;
      case 252: runOp252TutorialSwitch(cmd, gs, readVar, emit, opName, cmdArgs); return;
      case 253: case 254:
        emit({ k: 'tutorial', name: opName(op), args: cmdArgs(cmd) }); return;
      case 255: { // SetGameOverRetryPop @0x113955 -> @0x1423bc:
        // [ev+0x234]=u32@8, [ev+0x238]=u32@12, [ev+0x23c]=0 (the park byte;
        // poll @0x1104ba reads it raw — nonzero answers, host side).
        const a = qg32(cmd, 8);
        const b = qg32(cmd, 12);
        ev.retryMsg = [a, b];
        ev.retryAnswer = 0;
        emit({ k: 'gameover-retry', a, b });
        return;
      }
      case 256: { // SetPopupTimeUp @0x113987 -> @0x142554:
        // [ev+0x240]=u32@8, [ev+0x244]=u32@12, [ev+0x248]=0 (poll @0x1104c2
        // -> @0x14259c reads [0x248] raw).
        const a = qg32(cmd, 8);
        const b = qg32(cmd, 12);
        ev.timeUpIds = [a, b];
        ev.timeUpAnswer = 0;
        ev.timeUpArmed = true; // the form-59 callback is now pending (once)
        emit({ k: 'popup-timeup', a, b });
        return;
      }
      case 257: emit({ k: 'scene', name: opName(op), args: cmdArgs(cmd) }); return;
      case 258: { // [p5-S07] Present @0x1139ec: clears [0x36d] (@0x113a0a),
        // installs cGameScript::GameScript_NetCB @0x10fc79 (GOT 0x2b4920), copies
        // u32@8 (direct or var) as `itemIndex=%d` (@0x113a26 / @0x27a5b5), and
        // sends the CONSTANT req 0x4c (@0x113a6a).
        eng.netFlag = false; // @0x113a0c strb 0,[r3,#0x36d]
        const args = cmdArgs(cmd);
        emit({ k: 'network', req: 0x4c, args, itemIndex: args[0] | 0 }); // u32@8 -> `itemIndex=%d` (@0x113a26)
        return;
      }
      default:
        fail(`unknown-opcode:${op}:${opName(op)}:${where()}`);
    }
  };

  // ---- thread-op polls (tbh @0x11013e arm of RunOneTickImpl; J-vm §4) ----
  // Each returns done (nonzero in the engine). Sync ops recorded in a group
  // hit the tbh default (01f2 → return 1 @0x110522): done immediately.
  const procEventDone = () => !ev.fieldBusy; // sametime bg poll @0x11006c
  // [p5-S04] P5-C05: GameEvSpClue::SetClueState @0x17fa6a — s==1 clears the
  // fade [0x2f], s==2 clears the reveal [0x2d], then [0x2e]=s.
  const setClueState = (s) => {
    if (s === 1) ev.clueFade = 0;
    else if (s === 2) ev.clueReveal = 0;
    ev.clueState = s & 0xff;
  };
  // GameEvSpClue::ProcClue @0x17fb78 (poll arm @0x110392 for op155 AND op156).
  // State 1 ramps [0x2f] +5/poll to the 50 clamp, then SetClueState(3).
  // State 2 waits the Draw-advanced reveal [0x2d] > 9, then ++[0x2b]; when the
  // acquired count equals [0x2a] (all slots) it fires RunEventScript([0x30])
  // with b3=0 (ADD defOffset @0x17fbda), then SetClueState(3).
  // Any other state returns 0 forever (@0x17fbea) — GetClue on an acquired
  // slot parks here and the engine never releases it either.
  const procClue = () => {
    const st = s8(ev.clueState);
    if (st === 1) {
      ev.clueFade = (ev.clueFade + 5) & 0xff; // uxtb @0x17fb90
      if (s8(ev.clueFade) <= 50) return false; // sxtb cmp #0x32 @0x17fb96-9a
      ev.clueFade = 50; // @0x17fb9c
      setClueState(3); // @0x17fba4
      return true; // @0x17fba8 (r0 = r5 = 1)
    }
    if (st === 2) {
      if (s8(ev.clueReveal) <= 9) return false; // @0x17fbac-b2
      ev.clueAcquired = (ev.clueAcquired + 1) & 0xff; // @0x17fbb4-c0
      if (ev.clueAcquired === (ev.clueSlots & 0xff)) {
        runEventScript(ev.clueFireId, false); // b3=0 @0x17fbcc-da
      }
      setClueState(3); // @0x17fbe0-e6
      return true;
    }
    if (st === 0 && applyRoP5Patch(sessionPatchPolicy, 'ROP5-B09', 'vm.procClueIdleDone', { st })) {
      return true;
    }
    return false; // @0x17fbea: dead park
  };

  const pollThreadOp = (op, nowMs) => {
    if (op === 65 || op === 66) { // ProcPrint @0x13e9b4
      if (ev.skip) return true;
      if (!ev.printAck) return false;
      ev.printTyping = false; // ack consumed on done @0x13e9c8
      ev.printAck = false;
      return true;
    }
    if (op === 69) { // ProcPrintBox @0x14729c
      if (ev.printBox.show === 0) {
        if (ev.printBox.done === 0) { ev.printBox.done = 1; return false; }
        return true; // (+ engine-UI bl 0x147238, no script-visible effect)
      }
      if (ev.print.type === 2) return true;
      return ev.printBox.done !== 0;
    }
    if (op === 71 || op === 154) return op === 71 ? !ev.printPopup : !ev.inquiryClosing; // ^1 @0x11038c
    if (op === 72 || op === 73 || op === 74) return !ev.monoBusy; // ProcMonoFade
    if (op === 79) return !ev.mapName; // @0x147b18
    if (op === 83 || op === 208 || op === 258) return eng.netFlag; // tbh 01c6
    if (op === 117 || op === 118 || op === 210) return eng.netFlag; // tbh 01c6
    if (op === 119 || op === 121) { // tbh 01c9: netFlag + clear [state+0x11]
      if (!eng.netFlag) return false;
      gstate.netState11 = 0;
      return true;
    }
    if (op === 84 || op === 85 || op === 86 || op === 87 || op === 89 || op === 94) {
      return !ev.fieldBusy; // procEvent @0x10d2f4 (controller assumed live)
    }
    if (op === 90 || op === 91) return !ev.cameraBusy; // ProcCameraFocus
    if (op === 99) return !ev.voiceBusy; // ProcEventVoiceSound
    if (op === 105) return !ev.selectOpen; // [0x120]^1 @0x140650
    if (op === 109 || op === 110 || op === 111 || op === 112) {
      return !ev.popup && eng.netFlag; // ProcShowPopup AND [0x36d] @0x110314
    }
    if (op === 113 || op === 204) return !ev.popup; // ProcShowPopup @0x110324
    if (op === 125) { // ProcDelay @0x13e9d8: n parks n+1 polls
      if (ev.skip) { ev.delayFrames = -1; return true; }
      ev.delayFrames -= 1;
      return ev.delayFrames < 0;
    }
    if (op === 126) { // ProcDelayMilliSecond @0x13f568
      if (ev.skip) { ev.delayMs = 0n; return true; }
      if ((BigInt(nowMs) - ev.delayMsStart) >= ev.delayMs) {
        ev.delayMs = 0n;
        return true;
      }
      return false;
    }
    if (op === 127 || op === 128 || op === 129) {
      // [p5-AA] Z-H3: the poll IS `procEvent` (branchlet @0x110344 ->
      // `cSlmEngineController::procEvent` @0x10d35a): null controller
      // (`cmp r6,#0; beq 0x110522`) or AND-over-empty (@0x10d398) is done;
      // pending elements come from the host field seam (gs.objEventPending).
      if (!ev.objBusy) return true;
      const pending = gs.objEventPending ? gs.objEventPending() : [];
      const done = roP5ProcObjEventDone(pending).done;
      if (done) ev.objBusy = false;
      return done;
    }
    if (op >= 165 && op <= 169) {
      return stepRoP5FadePoll(ev, op >= 168 ? 1 : 0);
    }

    if (op === 170 || op === 174 || op === 175 || op === 183 || op === 184 || op === 185) {
      return !ev.bgBusy; // ProcBGEffect
    }
    if (op === 171) return !ev.focusBusy; // ProcEffect_FocusLine
    if (op === 177 || op === 178 || op === 179 || op === 181) {
      return !ev.fxBusy[op]; // ProcEffect_* @0x11f218/280/25e/23c
    }
    if (op === 195) return ev.effSlots.every((s) => s === null); // ProcEffDelay
    if (op >= 197 && op <= 200) return !ev.cutinBusy; // ProcCutIn
    if (op === 201) return !ev.closeupBusy; // ProcCloseup
    // [p5-BA] op196 StartStaff: poll @0x11041c -> @0x14163c = [ev+0x1f8]^1
    // (done when the staff roll clears 0x1f8; the DRAW-side staff.js advances
    // it, same motion-park class as mono/fadestate).
    if (op === 196) return !ev.staffBusy;
    // [p5-CA] op247 flashlight: poll @0x110478 -> `bl #0x10d4ba` ProcFlashLight
    // -> `b.w #0x117355` ProcForScriptEvent: done on the idle Dummy state
    // (0/1); the transition (2/3) steps the radius ramp (@0x1177ac/+0x1177d8
    // +/-10/frame), snap-to-idle while [ev+8] (skip). field.js is the model.
    if (op === 247) {
      if (!ev.flash || roP5FlashPollDone(ev.flash)) return true;
      ev.flash = stepRoP5FlashLight(ev.flash, { eventFlag8: ev.skip ? 1 : 0 });
      return roP5FlashPollDone(ev.flash);
    }

    if (op === 250) return !ev.subfieldBusy; // barrier (wipe in pollWaiter)
    if (op === 251) return !ev.subfieldBusy; // ProcHideSubField
    // Round N (P5-N) & Round Q (P5-Q): the chapter-1 and progression parks.
    if (op === 140 || op === 141 || op === 142 || op === 143 || op === 145 || op === 146) {
      // ProcQTE @0x140018 -> Update @0x11dedc, inside the manager Run; @0x11035e
      // hands its r0 straight to the join @0x1104e2. [p5-S13] the host singleton
      // answers 1 (done) / 0 (busy) itself; a bare unit session keeps the flag.
      const r = gs.procQte?.();
      if (r === 0 || r === 1) return r === 1;
      return !ev.qteBusy;
    }
    if (op === 148) {
      // [p5-AA] Z-H3: @0x110366 -> `ProcFightDamage` CODE @0x140a90, one
      // countdown step per frame (@0x140a94-9c). At expiry: damage > 0 ->
      // done, no fail branch (@0x140aba bgt -> @0x140adc); damage == 0 ->
      // RunEventScript(s32[ev+0x140]) unless the -1 sentinel (@0x140ac0
      // `adds r0,r1,#1; beq`) then ExitFight — minigame.js
      // `stepRoP5Fight` is the byte model.
      if (!ev.fightBusy) return true;
      const r = stepRoP5Fight(ev.fight ?? { damage: 0, countdown: 0 }, ev.fightFailScript);
      ev.fight = { damage: r.st.damage, countdown: r.st.countdown };
      if (!r.done) return false;
      ev.fightBusy = false;
      if (r.exitFight) ev.fightGate = false; // ExitFight @0x140a8c
      if (r.fired !== null) {
        // [p5-S01] P5-C18: ProcFightDamage @0x140ac6 passes b3=0 — ADD
        // [0x20] whether the [0x24] write lock is set or not.
        runEventScript(r.fired, false);
      }
      return true;
    }
    // [p5-S01] P5-C06: tbh @0x11044e-72 -> per-game ::Proc (all seven bodies
    // identical: done iff the instance word is 0). The port's bit is the
    // per-op busy the launch case arms and the game's resolve verb clears.
    if (op >= 239 && op <= 245) return !ev.minigameBusy[op];
    if (op === 150) return !ev.inquiryOpen; // @0x11036e: [ev+0x15f]^1
    if (op === 152) return !ev.inquiryAns; // @0x110376: [ev+0x161]^1
    if (op === 153) return !ev.inqDamageBusy; // @0x11037e: [ev+0x162]^1
    if (op === 158 || op === 159 || op === 160 || op === 162) {
      // @0x11039a: subs form 0x22 exists? film/answer proc @0x1803d0 : done.
      // [p5-S04] op162 shares this thunk: its success leg arms subsBusy (the
      // state-12 end motion) and clears it when the form closes.
      return ev.subsOpen ? !ev.subsBusy : true;
    }
    if (op === 161) {
      // [p5-S04] P5-C05 ProcSubsDamage @0x140e5c (tbh @0x1103a2): [0x183] -1
      // per poll, done when sxtb([0x183]) <= 0 (the install frame + 7 busy
      // polls; done on the 8th).
      ev.subsShake = (ev.subsShake - 1) & 0xff;
      return s8(ev.subsShake) <= 0;
    }
    if (op === 163 || op === 164) return !ev.insightBusy; // @0x1103aa: [ev+0x184]^1
    if (op === 186) return !ev.deadBusy; // @0x1103d0: [ev+0x215]^1
    if (op === 235 || op === 236) return !ev.goalBig; // @0x110434: [ev+0xcd]^1 (@0x13fccc)
    if (op === 238) return !ev.goalBig && eng.netFlag; // @0x11043c: +[0x36d]
    if (op === 255) return ev.retryAnswer !== 0; // @0x1104ba: [ev+0x23c] raw
    if (op === 256) return ev.timeUpAnswer !== 0; // @0x1104c2: [ev+0x248] raw
    // [p5-BA]/[p5-S04] GameEvSpClue::ProcClue @0x17fb78 (tbh arm @0x110392 ->
    // @0x140dd4) is shared by op155 (state-1 ramp) and op156 (state-2 reveal).
    if (op === 155 || op === 156) return procClue();
    return true; // tbh default 01f2 @0x110522
  };

  // ---- wait kinds (for waits(); mirrors ROP5_VM_WAITS) ----
  const waitKindOf = (op) => {
    if (op === 65 || op === 66) return 'text';
    if (op === 69) return 'printbox';
    if (op === 71) return 'printpopup';
    if (op === 72 || op === 73 || op === 74) return 'mono';
    if (op === 79) return 'mapname';
    if (op === 83 || op === 119 || op === 121 || op === 208 || op === 258) return 'network';
    if (op === 84 || op === 85 || op === 86 || op === 87 || op === 89 || op === 94) return 'field';
    if (op === 90 || op === 91) return 'camera';
    if (op === 99) return 'voice';
    if (op === 105) return 'choice';
    if ((op >= 109 && op <= 113) || op === 204) return 'popup';
    if (op === 117 || op === 118 || op === 210) return 'switch';
    if (op === 125) return 'delay-frames';
    if (op === 126) return 'delay-ms';
    if (op === 127 || op === 128 || op === 129) return 'obj';
    if (op === 154) return 'inquiry';
    if (op === 155 || op === 156) return 'clue'; // [p5-BA]/[p5-S04] ProcClue @0x110392
    if (op >= 165 && op <= 169) return 'fadestate';
    if (op === 170 || op === 174 || op === 175 || op === 183 || op === 184 || op === 185) return 'bgeffect';
    if (op === 171) return 'focusline';
    if (op === 177 || op === 178 || op === 179 || op === 181) return 'effect';
    if (op === 195) return 'effdelay';
    if (op >= 197 && op <= 200) return 'cutin';
    if (op === 201) return 'closeup';
    if (op === 196) return 'staff'; // [p5-BA] StartStaff park @0x11041c
    if (op === 247) return 'flashlight'; // [p5-CA] ActivateFlashLight proc @0x110478
    if (op === 250 || op === 251) return 'subfield';
    // Round N (P5-N) & Round Q (P5-Q) kinds.
    if ((op >= 140 && op <= 143) || op === 145 || op === 146) return 'qte';
    if (op === 148) return 'fight';
    if (op === 150) return 'inq-open';
    if (op === 152) return 'inq-ans';
    if (op === 153) return 'inq-damage';
    if (op === 158 || op === 159 || op === 160 || op === 162) return 'subs';
    if (op === 161) return 'subs-damage'; // [p5-S04] ProcSubsDamage @0x1103a2
    if (op === 163 || op === 164) return 'insight';
    if (op === 186) return 'deadscreen';
    if (op === 235 || op === 236 || op === 238) return 'bigoal';
    if (op === 255) return 'retry';
    if (op === 256) return 'timeup';
    // [p5-S01] P5-C06: per-game minigame parks (registry waitKinds).
    const mg = rop5MinigameForOp(op);
    if (mg) return mg.waitKind;
    return null;
  };
  const waits = () => {
    if (!sc.waiter) return [];
    const out = [];
    for (const op of eng.threadOps) {
      if (op < 0) continue;
      const k = waitKindOf(op);
      if (k !== null && !out.includes(k)) out.push(k);
    }
    return out;
  };

  // ---- per-frame pump (cflScript::Run + Engine::Run + env loop; J-vm §1) ----
  let clockNowMs = 0;
  const sessionNowMs = () => clockNowMs;
  const scriptRun = () => { // cflScript::Run @0x10c454
    if (sc.state <= 1) return 0x100;
    if (sc.waiter && !sc.execMode) {
      if (pollWaiter(clockNowMs) === 0) return 0; // busy, retry next frame
      sc.waiter = null; // delete + continue in the same call @0x10c472
    }
    sc.pump = 7;
    runRunning();
    if (!(sc.pump & 1)) { // finished @0x10c4ac
      finishedBlock = sc.block;
      sc.cursor = -1;
      sc.state = 1;
      return 0x100;
    }
    // pump bit0+bit2 (5/7) = busy 0; bit0-only (yield) = 0x1f21 @0x10c4b8.
    return (sc.pump & 4) ? 0 : 0x1f21;
  };
  const engineRun = () => { // cflScriptEngine::Run @0x10c85c
    if (!(eng.flags & 2)) return 0;
    for (;;) {
      if (eng.pending !== 0) {
        const id = eng.pending;
        eng.pending = 0;
        engineFireScript(id);
      }
      eng.flags |= 1;
      if (scriptRun() === 0) return 0;
      if (eng.pending !== 0) continue;
      eng.flags &= ~3;
      return 1;
    }
  };
  const tickStatus = (state) => ({ state, block: sc.block, waits: waits() });
  // One frame. Returns idle (nothing to run), busy (parked on a waiter),
  // yield (drained this frame; a running script resumes next tick), or done
  // (script finished and queues drained). The game loop re-fires a running
  // script every frame (proven by boot-liveness, J-vm §1); the port folds
  // that into the re-fire line below instead of idling on yields.
  const runScriptFrame = () => {
    pollSametime(); // background (engine: cGameInGameEvent::Proc per frame)
    if (sc.state === 2) { gmFired = true; eng.flags |= 2; } // re-fire
    if (!gmFired && eng.pending === 0 && sc.state !== 2) return tickStatus('idle');
    for (;;) { // cEnvironmentScript::Run @0x114cd8
      if (engineRun() === 0) return tickStatus('busy'); // keep flag
      if (engineFireStacked()) return tickStatus('yield'); // keep flag
      if (engineDequeue()) continue; // run it this same frame
      gmFired = false;
      return tickStatus(sc.state === 2 ? 'yield' : 'done');
    }
  };
  // [p5-S04] P5-C05 DrawClue @0x17fbf4, called from cGameInGameState::Draw
  // @0x151682 (before DrawTimer @0x1516c6). The Draw stage advances the
  // state-2 reveal counter [0x2d] @0x17fd9e and returns the icon strip record
  // the host paints. `arg` is the caller's mode gate (@0x15166e-80):
  // mode0 -> 1, mode1 -> [state+0x11] (netState11), else 0. D2: with arg!=0 the
  // native Draw runs ProcClue @0x17fc32 first; the port deliberately does NOT
  // model that leg, because every FireScript-started scene runs in mode 0 here
  // and modelling it would double-step the state-1 ramp (and hang op155).
  const drawClue = () => {
    if (gstate.mode === 3 || gstate.mode === 4) return null; // @0x151620-2a
    const st = ev.clueState & 0xff;
    if (st === 0 || st === 4) return null; // @0x17fc04-18
    const arg = gstate.mode === 0 ? 1
      : (gstate.mode === 1 && gstate.netState11 ? 1 : 0);
    if (arg) {
      if (!ev.clueActive) return null; // @0x17fc1e-24
    } else if (st !== 1 && st !== 2) return null; // @0x17fc26-2c
    const reveal = s8(ev.clueReveal);
    const dimAlpha = st === 2 && reveal <= 4 ? 50 - 10 * reveal : null; // @0x17fc66-90 (WHITE)
    const n = Math.min(5, Math.max(0, s8(ev.clueSlots)));
    const icons = [];
    const revealed = [];
    for (let i = 0; i < n; i += 1) {
      icons.push(Object.freeze({ slot: i, alpha: st === 1 ? ev.clueFade : 50 })); // @0x17fca0-b6
      if (ev.clueRevealed[i]) { // @0x17fd0a
        const sel = st === 2 && i === ev.clueSel; // @0x17fd16-30
        // Index >= 10 is unreachable: the next poll ends state 2 before an
        // 11th draw (reveal clamps at 10 in ProcClue).
        const scale = sel && reveal >= 0 && reveal < 10 ? ROP5_CLUE_REVEAL_SCALE[reveal] : 100;
        revealed.push(Object.freeze({ slot: i, alpha: sel ? ev.clueFade : 50, scale: sel ? scale : 100 }));
      }
    }
    if (st === 2) ev.clueReveal = (ev.clueReveal + 1) & 0xff; // @0x17fd90-9e
    return Object.freeze({
      row: ev.clueRow, state: st, slots: n, arg, reveal, dimAlpha,
      icons: Object.freeze(icons), revealed: Object.freeze(revealed),
    });
  };
  const tick = (nowMs = Date.now(), { drawTimer = true, drawClue: drawClueStage = true } = {}) => {
    // [p5-AA] Integer ms clock: the engine's ETimer runs on whole
    // milliseconds, and the port's op126 poll compares `BigInt(now)` —
    // a fractional performance.now() would throw the BigInt conversion out
    // of tick() (round-6 no-throw invariant). Truncate at the door.
    clockNowMs = Math.trunc(Number(nowMs));
    if (gstate.mode === 3 || gstate.mode === 4) return tickStatus('idle'); // Run @0x151772
    const result = runScriptFrame(); // cGameManager::Run @0x15179a
    if (gstate.mode === 1 && !gmFired && sc.state !== 2 && eng.pending === 0) {
      setInGameState(0); // Event::Proc @0x1497a4 -> ChangeGameState(0)
    }
    procTimer2(); // @0x1517b2: script resets/adds/arms land first
    if (drawClueStage) drawClue(); // [p5-S04] DrawClue @0x151682 before DrawTimer
    if (drawTimer) drawTimers(); // standalone frame; boot supplies the later Draw stage
    return result; // timer fires queue work for the NEXT manager Run
  };

  // ---- script firing (cGameManager wrappers; J-vm §1) ----
  const fireBlock = (id) => { // FireScript @0x10a295
    gmFired = true;
    engineFireScript(i32(id));
  };
  const pendingBlock = (id) => { // PendingScript @0x10a2ab
    enginePendingScript(i32(id));
  };
  const enableQueue = () => { eng.flags |= EF_QUEUE; }; // @0x10c573
  const takeEvents = () => events.splice(0, events.length);
  const state = () => ({
    block: sc.block,
    cursor: sc.cursor,
    state: sc.state,
    pump: sc.pump,
    control: sc.control,
    chunk: sc.chunk,
    file: sc.file,
    tf: sc.tf,
    groupOpen: eng.groupOpen,
    threadOps: [...eng.threadOps],
    sametimeOps: [...eng.sametimeOps],
    netFlag: eng.netFlag,
    gmFired,
    flags: eng.flags,
    pending: eng.pending,
    queue: [...eng.queue],
    stacked: [...eng.stacked],
    waiter: sc.waiter !== null,
    finishedBlock,
    localsDepth: sc.locals.length,
    skip: !!ev.skip, // [p5-EA H-DB1] [ev+8] — the StopSkip gate ProcCutIn @0x1418dc
    // and the flashlight @0x247 poll read to fast-forward a watched image.
  });

  // ---- published dialogue/choice/char state (K-scene §8 seam, round N) ----
  // Shape is FROZEN for the siblings (P5-M play loop, P5-O scene/dialogue):
  // additive changes only, and never without updating N-vm2.md. Every field
  // mirrors a cGameInGameEvent byte the handlers write (addresses in `ev`).
  const vmPrintState = () => Object.freeze({
    nameId: ev.print.nameId, // [ev+0x6c] speaker id (-1 none)
    prevNameId: ev.print.prevNameId, // [ev+0x72]
    text: ev.print.text, // [ev+0x2c] (op65/66/103 set, op69 hide clears)
    voice: ev.print.voice, // op65 s16 (-1 none)
    type: ev.print.type, // [ev+0x14] form kind: {0,1,4} TalkS / 3 TalkB / 2 TalkNa
    align: ev.print.align, // [ev+0x16] CalcPrintTxtPos grid mode
    inputMode: ev.print.inputMode, // [ev+0x27] KeyProcPrint gate (0 timer / 1 direct / >1 ignore)
    autoTimer: ev.print.autoTimer, // [ev+0x28]
    boxType: ev.print.boxType, // [ev+0x3f] last ShowPrintWindow hide type arg
    boxDone: ev.printBox.done, // [ev+0x3e]
    typing: ev.printTyping, // typewriter armed (op65/66), consumed by advanceText
    popupText: ev.printPopup ? ev.print.popupText : null, // op71 (cleared on resolve)
    backlog: ev.backlog.map((e) => Object.freeze({ ...e })),
  });
  const vmChoiceState = () => Object.freeze({
    open: ev.selectOpen, // [ev+0x120]
    kind: ev.select.kind, // [ev+0xf6]
    mode: ev.select.mode, // [ev+0xf4] (0 two / 1 three options)
    timerSec: ev.select.timerSec, // op102 c (>0 -> ETimerOn(0, c*1000))
    defaultBranch: ev.select.defaultBranch, // [ev+0xfc]
    a5: ev.select.a5, // [ev+0x100] UNKNOWN_SELECT_A5 (opaque)
    question: ev.select.question, // [ev+0x104]
    answers: ev.select.answers.map((a) => Object.freeze({ ...a })), // text + RunEventScript branch
    answer: ev.select.answer ? Object.freeze({ ...ev.select.answer }) : null,
  });
  const vmCharSlots = () => Object.freeze(ev.charSlots.map((s) => Object.freeze({
    char: s.char, // [ev+0x74+i*6] (-1 empty)
    enter: s.enter, // [ev+0x75+i*6] (0 present / 1 enter / 2 leave — SetTalkCharLeave writes 2 @0x13f91a)
    motion: s.motion, // [ev+0x76+i*6]
    action: s.action, // [ev+0x77+i*6] sprite imgNo (BefMot resolved when op flag==1)
    shake: s.shake ? Object.freeze({ ...s.shake }) : null, // [0x92+i]/[0x97+i]/[0x9c+i]
  })));

  // [p5-AA] Z-H3 published runner state (one snapshot per frame; additive
  // surface, same protocol as vmCharSlots): fight {damage,countdown,gate,
  // failScript} bytes @0x140a90/0x140a14; dead {state,artAddend,arg}
  // @0x142308; qte {name,args} (operand list — SET_40 art is host tables,
  // Z §3); inqDamage {armed,a,b} @0x14944c.
  const vmRunnerState = () => Object.freeze({
    fight: ev.fight
      ? Object.freeze({
        damage: ev.fight.damage,
        countdown: ev.fight.countdown,
        gate: ev.fightGate === true,
        failScript: ev.fightFailScript,
      })
      : null,
    dead: ev.dead ? Object.freeze({ ...ev.dead }) : null,
    qte: ev.qte ? Object.freeze({
      name: ev.qte.name, kind: ev.qte.kind, win: ev.qte.win, lose: ev.qte.lose,
      xPct: ev.qte.xPct, yPct: ev.qte.yPct, fired: ev.qteFired,
      bumpPerFrame: ev.qte.bumpPerFrame ?? null, // [p5-GA] op-derived rush/release rate
      args: Object.freeze([...ev.qte.args]),
    }) : null,
    inqDamage: ev.inqDamage ? Object.freeze({ ...ev.inqDamage }) : null,
    inqTimer: inquiryTimerState(), // [p5-S06] P5-C28 ETimer lane 1 (or null)
    // [p5-CA] op247 flashlight model (field.js shape: {instance, mode, state,
    // radius, cx, cy}); boot publishes it as `view.flashlight` (planRoP5FlashLight
    // @0x1173ac silent-returns null until an instance exists).
    flashlight: ev.flash ? Object.freeze({ ...ev.flash }) : null,
  });

  // [p5-AA] W handoff: the engine's OWN state-load verb for the script vars
  // is `cflScript::LoadScpVariable` CODE @0x10c4f8 (read this round): it
  // walks 32 value words (r7 += 4 over the saved 0x80-byte bank) and writes
  // each into the global bank at [sc+0x110] stride 8 via `strd r2,r3,[r5,#8]!`
  // — the sign word is the arithmetic extension (`asrs r3,r0,#0x1f`),
  // because `SaveScpVariable` @0x10c535 persists ONLY the value words
  // (save.js `ROP5_...` scvars lane: "32x value words; signs not saved").
  // So a saved-Dg restore in the port = write the 32 values into the global
  // bank; that is exactly what the device does on continue (the EandD record
  // carries the lane; LoadField @0x14f111 re-enters the scene head after).
  const loadScvars = (values) => {
    if (!Array.isArray(values) || values.length !== ROP5_VM_GLOBAL_SLOTS) {
      fail('loadScvars: 32 value words required (LoadScpVariable @0x10c4f8 walks 0x80/4 = 32)');
    }
    for (let i = 0; i < ROP5_VM_GLOBAL_SLOTS; i++) {
      const v = i32(values[i]);
      sc.global[i].v = v;
      sc.global[i].s = signWord(v);
    }
  };

  // [p5-DA] def-offset round-trip legs (cGameInGameState+0x20/+0x24): the
  // controller scripts ARM it (op76 tail @0x110fca-0x110fd2 and op78
  // @0x111036 -> `SetDefScriptOffset(v, lock)` @0x14f0fa — one-shot: the
  // lock byte +0x24 blocks later writes @0x14f0fe, and v == -1 is ignored
  // @0x14f100-02), and `GameUtilSave::LoadEandDGameData` @0x18a45e
  // RESTORES it from the D-payload lane `state_defScriptOffset` (@0x189e46).
  // LOCAL script state on the save store — NOT server-fed (the round-9
  // `branch-def-gated` label is corrected; DA record §5).
  const defOffsetState = () => ({ offset: gstate.defOffset, locked: gstate.defLocked });
  const loadDefOffset = (offset, locked) => {
    if (!Number.isInteger(offset) || offset < -2147483648 || offset > 2147483647
      || typeof locked !== 'boolean') return 'def lane wants {offset:s32, locked:bool}';
    gstate.defOffset = i32(offset);
    gstate.defLocked = locked;
    return null;
  };
  /** [p5-S12] RealRunNewGame(true, a, b) @0x151814: the state writes before LoadDataType(0) — [0x14]=a if a != -1
   *  (@0x15184c-50), [0x18]=b if b != -1 (@0x151852-58), [0x20]=-1 (@0x151864). The lock byte is not written here
   *  (SetNewGame @0x14f0d8 inside LoadDataType(0) clears it). */
  const realRunNewGameState = (a, b) => {
    if (i32(a) !== -1) gstate.curMap = i32(a);
    if (i32(b) !== -1) gstate.loadNextMap = i32(b);
    gstate.defOffset = -1;
  };
  const mapState = () => ({ cur: gstate.curMap, next: gstate.loadNextMap, p1c: gstate.p1c, p1e: gstate.p1e });
  const eandDLanes = () => { // SaveEandDGameData's VM-owned reads (S09 §1.1)
    const t = gstate.timer; const t2 = gstate.timer2;
    return {
      map: mapState(),
      def: { offset: gstate.defOffset, locked: gstate.defLocked },
      print: { type: ev.print.type, align: ev.print.align, inputMode: ev.print.inputMode, autoTimer: ev.print.autoTimer },
      candles: ev.insightCandles,
      scvars: Array.from({ length: ROP5_VM_GLOBAL_SLOTS }, (_, i) => readVar(0, i)),
      clue: {
        active: ev.clueActive, state: ev.clueState, slots: ev.clueSlots, acquired: ev.clueAcquired,
        set: ev.clueSet, row: ev.clueRow, fireId: ev.clueFireId, revealed: [...ev.clueRevealed],
      },
      timer: { limit: t.duration === -1 ? -1 : t.duration - t.accum, show: t.show, id: t.id, cpMs: t.cpMs, cpAbs: t.cpAbs, cpId: t.cpId }, // GetTimerLimit @0x189768
      timer2: { limit: t2.duration === -1 ? -1 : t2.duration - t2.accum, id: t2.id }, // GetTimerLimit2 @0x1897ce
      fight: ev.fight ? ev.fight.damage : null,
    };
  };
  const loadEandDLanes = (l) => { // LoadEandDGameData @0x18a400 (b = 1), VM-owned legs in native order
    gstate.curMap = i32(l.map.cur); gstate.loadNextMap = i32(l.map.next); // @0x18a434/@0x18a448
    setDefScriptOffset(l.def.offset, true); // @0x18a45e (lock-respecting, -1 ignored)
    gstate.p1c = s16(l.map.p1c); gstate.p1e = s16(l.map.p1e); // @0x18a47a/@0x18a490
    ev.insightCandles = l.candles & 0xff; // @0x18a694
    loadScvars(l.scvars); // LoadScpVariable @0x10c4f8
    ev.clueActive = Boolean(l.clue.active); ev.clueState = l.clue.state & 0xff; // @0x18a6b6/@0x18a6c8 (no SetClueState)
    ev.clueSlots = l.clue.slots & 0xff; ev.clueAcquired = l.clue.acquired & 0xff; // SetClueValue @0x18a6f2
    ev.clueSet = s16(l.clue.set); ev.clueRow = Number.isInteger(l.clue.row) ? l.clue.row : -1;
    ev.clueFireId = s16(l.clue.fireId); // @0x18a716
    ev.clueRevealed = l.clue.revealed.map((b) => (b === 1 ? 1 : 0)); // SetIsSearchClue(b == 1) @0x18a764
    startTimer(Boolean(l.timer.show), l.timer.limit, l.timer.id); // @0x18a7aa
    setCheckPointTimer(l.timer.cpMs, Boolean(l.timer.cpAbs), l.timer.cpId); // @0x18a7ea
    startTimer2(l.timer2.limit, l.timer2.id); // @0x18a81a
    if (Number.isInteger(l.fight)) ev.fight = { damage: l.fight & 0xff, countdown: ev.fight?.countdown ?? 0 }; // GS+0x2c1b0 @0x18a830
    ev.print.type = l.print.type & 0xff; ev.print.align = s16(l.print.align); // cGameInGameEvent::LoadData @0x13e840
    ev.print.inputMode = l.print.inputMode & 0xff; ev.print.autoTimer = l.print.autoTimer & 0xff;
  };
  const initEandDLanes = () => { // InitEandDGameData @0x18aa58, VM-owned legs (Unicorn R3)
    gstate.defLocked = false; gstate.loadNextMap = -1; gstate.p1c = -1; gstate.p1e = -1; // SetNewGame @0x14f0d8
    initTimer(); initTimer2(); // @0x18ab02/@0x18ab08
    ev.insightCandles = 0; // @0x18ab14
    if (ev.fight) ev.fight = { ...ev.fight, damage: 10 }; // InitSaveDGameData GS+0x2c1b0 = 10 @0x119d56
  };
  const takeLoadNextMap = () => { const v = ev.loadNextMapPending; ev.loadNextMapPending = false; return v; }; // Proc @0x149736-44

  // ---- wait release verbs (one per ROP5_VM_WAITS kind with a verb) ----
  // Verbs only flip the polled state; the waiter releases at the next poll
  // (same tick the host calls tick()). Idle verbs are silent no-ops except
  // the narrowly validated answerChoice / notifyEffCutEnd.
  const advanceText = () => { ev.printAck = true; }; // [0xec]
  const resolvePrintBox = () => { ev.printBox.done = 1; }; // [0x3e]
  const resolvePrintPopup = () => { ev.printPopup = false; ev.print.popupText = null; }; // [0x48]
  const closePopup = () => { ev.popup = false; }; // [0xcf]
  const answerChoice = (index) => {
    // The engine routes the answer inside the select UI (RunEventScript);
    // the port releases the wait, publishes the answer, and leaves the
    // fire to P5-I (J-vm §6 + Seams).
    if (!ev.selectOpen) fail('choice-not-open');
    if (!Number.isInteger(index) || index < 0 || index >= ev.selectOptions.length) {
      fail(`bad-choice:${index}:of${ev.selectOptions.length}`);
    }
    const sel = ev.selectOptions[index];
    ev.selectOpen = false;
    etimerInit(ev.choiceTimer); // ETimerInit(0) on select close
    ev.select.answer = { index, branch: sel.value }; // [0x121]=index, fired = [0x114+i*4]
    events.push({
      op: 105, block: sc.block, at: sc.cursor, k: 'select-answer',
      index, value: sel.value, text: sel.text,
    });
  };
  const timeoutChoice = () => {
    // ETimerDraw expiry -> SetCloseMot -> RunEventScript([0xfc]) (K-scene
    // §5): the default branch fires with sel = -1. Same release, other arm.
    if (!ev.selectOpen) fail('choice-not-open');
    ev.selectOpen = false;
    etimerInit(ev.choiceTimer); // ETimerInit(0) on select timeout
    ev.select.answer = { index: -1, branch: ev.select.defaultBranch };
    events.push({
      op: 105, block: sc.block, at: sc.cursor, k: 'select-timeout',
      index: -1, branch: ev.select.defaultBranch,
    });
  };
  const resolveMonoFade = () => { ev.monoBusy = false; };
  const resolveMapName = () => { ev.mapName = false; };
  const resolveField = () => { ev.fieldBusy = false; };
  const resolveObj = () => { ev.objBusy = false; };
  const resolveCamera = () => { ev.cameraBusy = false; };
  const resolveFadeState = () => {
    ev.fadeBusy = false;
    snapRoP5FadeLayer(ev, 0);
    snapRoP5FadeLayer(ev, 1);
  };
  const resolveBGEffect = () => { ev.bgBusy = false; };
  const resolveFocusLine = () => { ev.focusBusy = false; };
  const resolveEffect = () => {
    const rec = eng.threadOps.filter(
      (op) => op === 177 || op === 178 || op === 179 || op === 181,
    );
    for (const op of rec.length > 0 ? rec : [177, 178, 179, 181]) {
      ev.fxBusy[op] = false;
    }
  };
  const notifyEffCutEnd = (slot) => {
    if (!Number.isInteger(slot) || slot < 0 || slot > 2) {
      fail(`effslot-oob:${slot}`);
    }
    ev.effSlots[slot] = null;
  };
  const resolveSubField = () => { ev.subfieldBusy = false; };
  const resolveInquiry = () => { ev.inquiryClosing = false; };
  const resolveVoice = () => { ev.voiceBusy = false; };
  const resolveCutIn = () => { ev.cutinBusy = false; };
  const resolveCloseup = () => { ev.closeupBusy = false; };
  const resolveNet = () => { eng.netFlag = true; }; // [0x36d]
  const resolveSwitch = () => { eng.netFlag = true; }; // same byte, tbh 01c6
  // Round N (P5-N): the chapter-1 parks (one verb per new kind, N-vm2.md §2).
  // [p5-FA] H-EB1: the QTE park releases when the singleton proc ends
  // (@0x11dedc). A caller that has driven the verdict machine through its
  // terminal (`__Update_NormalQTE` @0x11e535: element returns 5 → the WIN leg,
  // 6 → the LOSE leg) passes the RunEventScript id it fired so it is recorded
  // (the park releases AND the loop runs the script); a caller with no verdict
  // passes null — clears busy, fires nothing (the -1 sentinel @0x11e57c).
  const resolveQTE = (firedScriptId = null) => {
    ev.qteBusy = false;
    ev.qteActive = false; // terminal ExitQTE clears the native activity byte
    ev.qteFired = Number.isInteger(firedScriptId) && firedScriptId >= 0 ? firedScriptId : null;
  }; // QTE proc end @0x11dedc
  // [p5-S01] P5-C06: one release verb per minigame (the seven ::Proc polls
  // are per-instance, so the releases split per game too). A caller that has
  // driven the game's verdict through its terminal (the result word at each
  // entry's resultField) passes the RunEventScript id: the park releases AND
  // the id fires BAND-RELATIVE (b3=0 at all seven fireSites — see the
  // registry). A bare call / negative id just releases (the native
  // `cmp #0; blt` skips negatives at each fireSite).
  const resolveMinigame = (op, resultId = null) => {
    ev.minigameBusy[op] = false;
    if (Number.isInteger(resultId) && resultId >= 0) {
      runEventScript(i32(resultId), false);
    }
  };
  const resolveMinigameLockpick = (resultId = null) => resolveMinigame(239, resultId);
  const resolveMinigameJigsow = (resultId = null) => resolveMinigame(240, resultId);
  const resolveMinigameMontage = (resultId = null) => resolveMinigame(241, resultId);
  const resolveMinigameScratch = (resultId = null) => resolveMinigame(242, resultId);
  const resolveMinigameKeypad = (resultId = null) => resolveMinigame(243, resultId);
  const resolveMinigameRollNumberLock = (resultId = null) => resolveMinigame(244, resultId);
  const resolveMinigameDialLock = (resultId = null) => resolveMinigame(245, resultId);
  const resolveInquiryOpen = () => { ev.inquiryOpen = false; }; // [0x15f]
  // [p5-S05] P5-C02 ExitInquiryAns @0x140c80: [ev+0x161]=0 @0x140c8a BEFORE
  // RunEventScript(result,0,0,0) @0x140c94 (b3=0). A bare call (no-frame
  // fallback / legacy) only releases; a result id fires band-relative. The
  // -1 sentinel skips the fire inside runEventScript (@0x150ef6).
  const resolveInquiryAns = (resultId = null) => {
    ev.inquiryAns = false; // [0x161]
    if (Number.isInteger(resultId)) runEventScript(i32(resultId), false);
  };
  // [p5-S05] A-01: ProcSubs returns done for state 10 (@0x1803e4-8) WITHOUT
  // deleting form 0x22 — the verdict releases only the current question wait
  // and the next op160 SetQuestion re-arms the same form. The ONLY close legs
  // are EndSubs(false) @0x149b82-8e and the state-12 end (CloseSubs(-1)); the
  // tick marks that explicit close with `close:true`.
  const resolveSubs = (close = false) => { ev.subsBusy = false; if (close) ev.subsOpen = false; };
  // [p5-S05] A-02: state-9 AddSubsDamage([0x132]) writes the session meter
  // (@0x140e0c-2e) before the ProcSubs gate reads [ev+0x182]; the host writes
  // the post-damage value back so a later op161 subtracts from it.
  const setSubsMeter = (n) => { ev.subsMeter = n & 0xff; };
  // [p5-S04] P5-C05 op161 ProcSubsDamage @0x140e5c is poll-driven; the verb
  // snaps the 8-frame countdown to its last busy value for hosts that skip it.
  const resolveSubsDamage = () => { if (s8(ev.subsShake) > 1) ev.subsShake = 1; };
  // [p5-S05] P5-C04 ExitInsight @0x140e80: [ev+0x184]=0 @0x140e8a BEFORE
  // RunEventScript(id,0,0,0) @0x140e94 (b3=0). A bare call (no verdict id)
  // only releases; a supplied script id fires band-relative.
  const resolveInsight = (scriptId = null) => {
    ev.insightBusy = false; // [0x184]
    if (Number.isInteger(scriptId)) runEventScript(i32(scriptId), false);
  };
  // [p5-S04] P5-C05 op164 SetInsightState(7) writes the candle lane back:
  // [ev+0x185] <- u16[form+0x3bc] @0x17d5b2 (strb.w r2,[r5,#0x185]).
  const setInsightCandles = (n) => { ev.insightCandles = n & 0xff; };
  // [p5-S05] P5-C04 GameSwitch::SetSwitchEvent @0x11a038 invoked by a FORM leg
  // (the insight S4 wrong arm @0x17d39c-a8), not a script op.
  const setFormSwitchEvent = (id, value) => gs.setSwitchEvent(i32(id), value);
  const resolveBigGoal = () => { ev.goalBig = false; }; // [0xcd] banner end
  // [p5-FA] Task 4: `RunGameOverRetryScp(this, bool yes)` @0x142454 — the ONE
  // leg that unparks op255. @0x142468 `strb #1,[ev+0x23c]` (the raw poll
  // @0x1104ba byte), then @0x14246c `cbz` picks [ev+0x234] (RETRY, yes!=0) or
  // [ev+0x238] (GIVE-UP, NO) and @0x14247a-7e `str r4,[sp]; bl #0x150ea4`
  // RunEventScript(picked id) with b3=1 — ABSOLUTE, [0x20] is NEVER added
  // ([p5-S01] P5-C18: r4=1 @0x142464; the old comment's "+ defOffset" was the
  // lock-proxy misroute). Passing the already-picked id (the host's
  // `roP5GameOverRetryTrace().script`, EB §6) fires exactly that. A bare call
  // (no id) just releases — the give-up/retry decision is the HOST's (the popup
  // answer), never an auto-win here.
  const resolveGameOverRetry = (script = null) => {
    ev.retryAnswer = 1; // [ev+0x23c] @0x142468
    const id = Number.isInteger(script) ? i32(script) : null;
    if (id !== null && id >= 0) {
      runEventScript(id, true); // @0x14247e, b3=1 ABSOLUTE
    }
  };
  // [p5-FA] The game-over give-up the player CAN act on offline once the popup
  // is up: YES -> retry checkpoint ([ev+0x234], re-fires a DIFFERENT block),
  // NO -> give-up ([ev+0x238], the chapter-clear death path). The retry-YES
  // network (0x1d) is host/server-gated; the NO give-up fire is local.
  const answerGameOverRetry = (yes = false) => {
    resolveGameOverRetry(yes ? ev.retryMsg[0] : ev.retryMsg[1]);
  };
  const resolvePopupTimeUp = () => { ev.timeUpAnswer = 1; }; // [0x248] answer
  // [p5-S02] P5-C42: `PopupTime_PopupCB` @0x13e50c — the SmallPopup answer
  // (form 59, SetPopupTimeUp @0x142554) picks YES -> [ev+0x240] / NO ->
  // [ev+0x244] (@0x13e51a/@0x13e520), fires it through RunEventScript
  // @0x13e52c with b3=1 (ABSOLUTE — the stack arg 1 skips the [0x20] add
  // @0x150f08), and only then writes the poll byte [ev+0x248]=1 @0x13e530
  // (ProcPopupTimeUp @0x14259c). A -1 pick skips the fire (@0x150ef6) and
  // still releases, exactly like the retry leg.
  const answerPopupTimeUp = (yes = false) => {
    // The native callback runs exactly once, only while the popup is open
    // (SetCallBack @0x175b20; no path invokes it idle or twice). Mirror the
    // validated-verbs contract (answerChoice @0x140520 leg): an answer with
    // no live op256 park fails closed instead of firing a stale id.
    if (!ev.timeUpArmed || ev.timeUpAnswer !== 0) fail('timeup-not-open');
    const id = yes ? ev.timeUpIds[0] : ev.timeUpIds[1];
    const sid = Number.isInteger(id) ? i32(id) : null;
    if (sid !== null && sid >= 0) runEventScript(sid, true); // @0x13e52c, b3=1 ABSOLUTE
    ev.timeUpAnswer = 1; // [ev+0x248] @0x13e530
    ev.timeUpArmed = false;
  };
  // Round Q (P5-Q): Chapter 1-2 progression park release verbs
  const resolveFight = () => { ev.fightBusy = false; };
  const resolveInquiryDamage = () => { ev.inqDamageBusy = false; };
  const resolveDeadScreen = () => { ev.deadBusy = false; };
  // [p5-BA] Jump the clue ramp to its clamp (the proc's own done outcome
  // @0x17fb9c-a8: fade 50, state 3): used by hosts that skip the FX motion.
  const resolveClue = () => {
    // Fast-forward to the last BUSY value; the next poll takes the native
    // transition (state 1 -> clamp/state 3; state 2 -> ++acquired, fire iff
    // all slots, state 3) — so a skipped host still fires the re-fire id.
    if (ev.clueState === 1) ev.clueFade = 50;
    else if (ev.clueState === 2) ev.clueReveal = 10;
  };
  // [p5-BA] Staff-roll release: the engine clears [ev+0x1f8] at @0x1497c6
  // when the roll ends; resolveStaff mirrors that byte write.
  const resolveStaff = () => { ev.staffBusy = false; };
  // [p5-CA] Flashlight release: the transition ends on the idle state on its
  // own (the poll above); resolveFlashLight snaps it there for hosts that skip
  // the ramp (the [ev+8] arm @0x1177c8-7d).
  const resolveFlashLight = () => {
    if (ev.flash) ev.flash = { ...ev.flash, state: ev.flash.state === 3 ? 1 : 0 };
  };
  // [p5-CA] The published FADE STATE (`ProcFadeState` @0x13fec4, the seam
  // scene.js documents as `vmFadeState`). Per draw layer (0 = ops 165/166/167,
  // 1 = ops 168/169): null when idle, else {active, alpha 0..1, r, g, b} — the
  // drawn level (@0x13ff3e-60: counter*100/limit for flag 2, its complement for
  // flag 1). boot.js publishes this as `view.fade0`/`view.fade1`.
  const fadeLevel = (f) => {
    const covered = f.limit > 0
      ? Math.trunc((Math.min(f.counter, f.limit) * 100) / f.limit)
      : 100; // limit <= 0 -> fully faded (the @0x13fe64 snap-to-limit path)
    const level = f.flag === 2 ? covered : 100 - covered;
    return Math.max(0, Math.min(100, level));
  };
  const vmFadeState = () => Object.freeze({
    layer0: ev.fade[0]
      ? Object.freeze({ active: true, alpha: fadeLevel(ev.fade[0]) / 100, r: ev.fade[0].r, g: ev.fade[0].g, b: ev.fade[0].b })
      : null,
    layer1: ev.fade[1]
      ? Object.freeze({ active: true, alpha: fadeLevel(ev.fade[1]) / 100, r: ev.fade[1].r, g: ev.fade[1].g, b: ev.fade[1].b })
      : null,
  });
  // [p5-HE]/[p5-S04] the published CLUE STATE (GameEvSpClue @0x17fa6a). The
  // host paints the SET_25 strip from `drawClue()` now; this remains the raw
  // lifecycle seam (state 0 idle / 1 ramping / 2 revealing / 3 shown / 4),
  // the fade ramp, the row, the acquired/revealed flags and the re-fire id.
  const vmClueState = () => Object.freeze({
    state: ev.clueState, fade: ev.clueFade, row: ev.clueRow,
    active: ev.clueActive, slots: ev.clueSlots, acquired: ev.clueAcquired,
    sel: ev.clueSel, reveal: ev.clueReveal,
    revealed: Object.freeze([...ev.clueRevealed]), fireId: ev.clueFireId,
  });
  // Skip input ([ev+8], set by the host's input layer; releases text/delay
  // waits and suppresses SetDelay writes / voice, per the Proc* polls).
  const setSkip = (v) => { ev.skip = v !== false && v !== 0; };
  // [p5-DA]/[p5-S04] the subs chain legs (poll @0x11039a -> ProcSubs @0x140e38
  // -> GameEvSpSubs::ProcSubs @0x1803d0: state 0/10 = DONE). Host uses it to
  // tell the op158 first-frame pass-through from the op160 answer hold; the
  // meter/shake are the op161 damage bytes [ev+0x182]/[ev+0x183].
  const subsState = () => ({ open: ev.subsOpen, busy: ev.subsBusy, meter: ev.subsMeter, shake: ev.subsShake });

  // [p5-S03] P5-C20: the DrawTimer @0x1511cc published surface (the seam
  // scene.js documents for vmFadeState): `remainingMs` is the last
  // DrawTimer-computed display value (checkpoint clamp included), `motion`
  // is the +0x164 sprite {set, action} or null. GetTimerLimit @0x189768 =
  // duration - accum remains derivable for the save lane.
  const vmTimerState = () => Object.freeze({
    main: Object.freeze({
      on: isTimerOnState(gstate.timer), // IsTimerOnState @0x150038
      show: gstate.timer.show, // [+0x180] IsTimerDraw @0x150082 source byte
      paused: gstate.timer.paused, // [+0x181]
      durationMs: gstate.timer.duration, // [+0x168]
      remainingMs: gstate.timer.remain,
      id: gstate.timer.id, // [+0x184]
      checkpoint: gstate.timer.cpMs === -1 ? null : Object.freeze({
        ms: gstate.timer.cpMs, id: gstate.timer.cpId, absolute: gstate.timer.cpAbs,
      }),
      motion: gstate.timer.motion ? Object.freeze({ ...gstate.timer.motion }) : null,
    }),
    lane2: Object.freeze({
      on: isTimerOnState(gstate.timer2), // IsTimerOnState2 @0x15046a
      paused: gstate.timer2.paused, // [+0x1b0]
      durationMs: gstate.timer2.duration, // [+0x198]
      remainingMs: gstate.timer2.remain,
      id: gstate.timer2.id, // [+0x1b4]
    }),
  });
  const vmInGameState = () => Object.freeze({
    mode: gstate.mode, qteActive: qteActiveNow(), formSerial: gstate.formSerial, firstExecCount: gstate.firstExecCount,
  });

  return {
    tick,
    fireBlock,
    // [p5-S01] P5-C18: RunEventScript(id, absolute) @0x150ea4 — the shared
    // band-relative/absolute fire all host verdict legs (select, QTE, minigame)
    // route through. (New session surface in S01; the J-vm ownership record
    // is noted in the S01 commit message.)
    runEventScript,
    pendingBlock,
    enableQueue,
    takeEvents,
    waits,
    state,
    advanceText,
    resolvePrintBox,
    resolvePrintPopup,
    closePopup,
    answerChoice,
    timeoutChoice,
    resolveMonoFade,
    resolveMapName,
    resolveField,
    resolveObj,
    resolveCamera,
    resolveFadeState,
    resolveBGEffect,
    resolveFocusLine,
    resolveEffect,
    notifyEffCutEnd,
    resolveSubField,
    resolveInquiry,
    resolveVoice,
    resolveCutIn,
    resolveCloseup,
    resolveNet,
    resolveSwitch,
    resolveQTE,
    resolveMinigameLockpick, // [p5-S01] P5-C06 per-game releases
    resolveMinigameJigsow,
    resolveMinigameMontage,
    resolveMinigameScratch,
    resolveMinigameKeypad,
    resolveMinigameRollNumberLock,
    resolveMinigameDialLock,
    resolveInquiryOpen,
    resolveInquiryAns,
    // [p5-S06] P5-C28 ETimer lane 1 + lane 0 (timed choice) + [0x98]-end teardown leg.
    inquiryTimerPause,
    inquiryTimerExpired,
    inquiryTimerState,
    inquiryClosed,
    choiceTimerPause,
    choiceTimerAdd,
    choiceTimerExpired,
    choiceTimerState,
    resolveSubs,
    resolveSubsDamage, // [p5-S04] P5-C05 op161 ProcSubsDamage release
    setSubsMeter, // [p5-S05] A-02 state-9 AddSubsDamage write-back to [ev+0x182]
    resolveInsight,
    setInsightCandles, // [p5-S04] P5-C05 SetInsightState(7) candle write-back
    setFormSwitchEvent, // [p5-S05] P5-C04 insight S4 wrong arm -> GameSwitch.SetSwitchEvent @0x11a038
    resolveBigGoal,
    resolveGameOverRetry,
    answerGameOverRetry, // [p5-FA] game-over NO/YES leg (give-up fire)
    resolvePopupTimeUp,
    answerPopupTimeUp, // [p5-S02] P5-C42 time-up YES/NO leg (branch fire + release)
    resolveFight,
    resolveInquiryDamage,
    resolveDeadScreen,
    resolveClue,
    resolveStaff,
    resolveFlashLight, // [p5-CA] op247 flashlight release (snaps the transition to idle)
    setSkip,
    subsState, // [p5-DA] {open, busy} — resolves the op158 one-frame 'subs' wait
    vmPrintState,
    vmChoiceState,
    vmCharSlots,
    vmRunnerState, // [p5-AA] Z-H3 published runner state (fight/dead/qte/inq/flash)
    vmFadeState, // [p5-CA] the fade ramp state (the seam scene.js documents)
    vmClueState, // [p5-HE] HB-H3: {state, fade, row} — the SET_25 clue strip the host paints
    vmTimerState, // [p5-S03] P5-C20: {main, lane2} scenario-countdown surface
    vmInGameState, // [p5-S03-mfix] native mode/QTE gate + one-shot form identity
    setInGameState,
    drawClue, // [p5-S04] P5-C05 DrawClue @0x17fbf4: Draw-stage verb; boot calls it before drawTimers
    drawTimers, // DrawTimer @0x1516c6: boot calls after input, script Run and ProcTimer2
    pauseAllTimers, // [p5-S03] PauseAllEventTimer @0x150588 (form/suspend leg)
    resumeAllTimers, // [p5-S03] NotifyResume @0x1511b8 (+4 s, then resume)
    readVar: (bank, idx) => readVar(bank, idx), // inspector (tests/P5-I)
    loadScvars, // [p5-AA] W handoff: the LoadScpVariable @0x10c4f8 mirror
    defOffsetState, // [p5-DA] {offset,locked} — cGameInGameState+0x20/+0x24
    loadDefOffset, // [p5-DA] the LoadEandDGameData @0x18a45e restore leg
    realRunNewGameState, // [p5-S12] RealRunNewGame(true) state writes @0x151850-64
    mapState,
    eandDLanes,
    loadEandDLanes,
    initEandDLanes,
    takeLoadNextMap,
    setDefScriptOffset,
    gameState: gs,
  };
}

