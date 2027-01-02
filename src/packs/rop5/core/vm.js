/**
 * RoP5 cflScript interpreter: runs parsed `tSCP_COMMAND` blocks the way the
 * engine's script threads do (single active script, per-frame pump, waits).
 *
 * Provenance: every behaviour cites a guest vaddr in
 * `.analysis/rop5/audit/J-vm.md`. Anything not proven there throws a named
 * error here instead of guessing. Owned by P5-J; do not extend the public
 * surface without updating the J-vm record.
 */
import { applyRoP5Patch } from './patches/policy.js';
import { buildSessionApi, createSessionState, s8, s16, i32, signWord } from './vm-session.js';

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
  // 61 InitVars3 IMPLEMENTED: case @0x110c35 (three direct var writes
  // {20,0}/{30000,0}/{60000,0}, bank @5.0); vm-session gameCaseOp61.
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
  // 259 GetSwitchExtra IMPLEMENTED: case @0x113a74 + thread predicate
  // @0x11073c (thread iff GetSwitchExtra == 0); vm-session gameCase3Op259.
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
  worldmap: 'resolveWorldMap', // [P5-G06] 77 SetWorldMap -> form 35 selection @0x150e58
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
   // Goal system (SetSwitchGoalState @0x11a560 / GetSwitchGoalState @0x11a4c8 /
   // GetSwitchGoalShow @0x11a654): 2-bit state table GS+0x25238 (0x2ef B memset 0
   // @0x119e24 = 3004 fields, E-payload span m3), per-idx shown bit table
   // GS+0x2b83c (idx <= 0xbb7 = 2999, 375 B), 4 s16 scalars GS+0x1e..0x24
   // [big, small0, small1, small2] fresh 0xffff (@0x119d60-66).
   goalStateBase: 0x25238,
   goalStateBytes: 0x2ef,
   goalShowBase: 0x2b83c,
   goalShowBytes: 375,
   goalShowCount: 3000,
   // PassChar 6-slot list GS+0x2c..0x31 (SetSwitchPassChar @0x11a878,
   // GetPassCharIndex @0x11a030, CheckCntExistPassChar @0x119fb4), fresh 0xff x6
   // (@0x119d70-74), E-payload span m1.
   passBase: 0x2c,
   passSlots: 6,
   // ExtraMenuLock bit lane GS+0x259ae (SetSwitchExtraMenuLock @0x11ae30 /
   // GetSwitchExtraMenuLock @0x11ae50), K-payload byte k0.
   extraMenuLockBase: 0x259ae,
   // Zero-fill lane between shake-C and motion (@0x119de8 memset 0x1118):
   // real GameSwitch memory the obj lanes alias into at negative/OOB indices.
   objGapBase: 0x1e3db,
   objGapBytes: 0x1118,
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

function switchSmallUiNow(gs) { return typeof gs.isSmallUi === 'function' ? Boolean(gs.isSmallUi()) : false; }
function switchRemapTutoIdx(gs, idx) { return idx === 6 && switchSmallUiNow(gs) ? 7 : idx; }
function switchSelectIndex(gs, kind, sel) { // GetIndexSwitchSelect @0x11b06c
    if (!Number.isInteger(kind) || !Number.isInteger(sel)) return -1;
    const k = kind & 0xffff;
    if (k >= gs.selectKinds || sel < 0 || sel > 2) return -1;
    return 3 * k + sel;
  }
function switchSheets(gs) { return gs.collSheets ?? fail('rop5-coll-sheets-unbound'); }
function switchGetBit(gs, arr, base, id) { // GetBitSwitch @0x119bd8 (C division)
    const q = Math.trunc(id / 8);
    const r = id % 8;
    const b = s8(arr[base + q] ?? 0);
    return r < 0 ? (b < 0 ? 1 : 0) : (b >> r) & 1;
  }
function switchSetBit(gs, arr, base, id, val) { // SetBitSwitch @0x119c04 (negative id: lsl by 255 -> no-op)
    const q = Math.trunc(id / 8);
    const r = id % 8;
    if (r < 0) return;
    const m = 1 << r;
    arr[base + q] = val === 1 ? (arr[base + q] | m) : (arr[base + q] & ~m);
  }
function switchCell(gs, k, i) { return (s8(gs.coll[k * 251 + Math.trunc(i / 4)]) >> ((3 - (i % 4)) * 2)) & 3; }
function switchSetCell(gs, k, i, v) { // Set2BitSwitch @0x11bf80
    const at = k * 251 + Math.trunc(i / 4);
    const r = i % 4;
    gs.coll[at] = ((gs.coll[at] & ~(0xc0 >> (r * 2))) | ((v << ((3 - r) * 2)) & 0xff)) & 0xff;
  }
function switchOob(gs, kind, idx) { return (kind & 0xff) > 3 || (idx & 0xffff) >= 1000; }
function switchExcelCnt(gs, kind) { return (kind & 0xff) > 3 ? -1 : switchSheets(gs).count(s8(kind)); }
function switchAllCollCount(gs, kind) { // @0x11a9b8
    if (kind === -1) return [0, 1, 2, 3].reduce((a, k) => a + switchSheets(gs).count(k), 0);
    return (kind >>> 0) > 3 ? 0 : switchSheets(gs).count(kind);
  }
function switchOpenPerChapter(gs, kind, chap) { // GetOpenCollDataPerChapter @0x11aa80
    let gained = 0;
    let total = 0;
    const loops = kind !== -1 ? 1 : 4;
    for (let r7 = 0; r7 < loops; r7 += 1) {
      const k = loops === 1 ? s16(kind) : r7;
      const n = s16(switchAllCollCount(gs, s8(k)) & 0xffff);
      for (let r5 = 0; r5 < n; r5 += 1) {
        if ((k & 0xffff) > 3) continue;
        const c = s8(switchSheets(gs).chapter(k, r5));
        if (c < 0 || (chap !== -1 && c !== chap)) continue;
        total = s16(total + 1);
        if (switchCell(gs, k, r5) > 0) gained = s16(gained + 1);
      }
    }
    return { gained, total };
  }
function switchPercentGain(gs, kind, chap, opts = null) { return rop5PercentGain(
    (...args) => switchOpenPerChapter(gs, ...args), kind, chap, opts?.patchPolicy ?? gs.gsPatchPolicy,
  ); }
function switchInTable(gs, id) { return Number.isInteger(id) && id >= 0 && id < gs.eventBits; }

function switchGetSwitchByte(gs, off) {
      if (off >= gs.eventBase && off < gs.eventBase + gs.eventBytes) return gs.bytes[off - gs.eventBase];
      if (off >= 0x1e && off < 0x26) return (s16(gs.goalLanes[(off - 0x1e) >> 1]) >> (8 * (off & 1))) & 0xff;
      if (off >= 0x2c && off < 0x32) return gs.passSlots[off - 0x2c] & 0xff;
      return gs.scalars.get(off) ?? 0;
    }
function switchGetMainCharacter(gs) { // @0x11a800: ldrsb [this,#0x26]
      return s8(gs.scalars.get(0x26) ?? 0xff);
    }
function switchSetMainCharacter(gs, v) { // @0x11a7fa: strb r1,[r0,#0x26] (op203's u16 & 0xff)
      gs.scalars.set(0x26, v & 0xff);
    }
function switchGetSwitchGoalIdx(gs) { return s16(gs.goalLanes[0]); }
function switchGoalRow(gs, idx) {
      const sheet = gs.goalSheet;
      if (!sheet || typeof sheet.row !== 'function') return { kind: 0, arg: 0 };
      const r = sheet.row(idx);
      return { kind: (r?.kind ?? 0) & 0xffff, arg: (r?.arg ?? 0) & 0xffff };
    }
function switchGoalCount(gs) {
      const sheet = gs.goalSheet;
      if (!sheet) return 0;
      const c = typeof sheet.count === 'function' ? sheet.count() : sheet.count;
      return Number.isInteger(c) ? c : 0;
    }
function switchClampGoalMode(mode) { // @0x11a564-72: mode>2 -> 2, mode<0 -> 0
      const m = i32(mode);
      return m > 2 ? 2 : (m < 0 ? 0 : m);
    }
function switchGetSwitchGoalState(gs, idx) { // @0x11a4c8 -> Get2BitSwitch @0x119b68 (GS+0x25238)
      const i = i32(idx);
      if (i < 0 || i >= gs.goalStateBytes * 4) return 0;
      return (gs.goalStateBits[i >> 2] >> (2 * (3 - (i & 3)))) & 3;
    }
function switchSetSwitchGoalState(gs, idx, mode) { // @0x11a560 SetSwitchGoalState(idx, mode)
      const i = i32(idx);
      const clamped = switchClampGoalMode(mode);
      if (i >= 0 && i < gs.goalStateBytes * 4) {
        const at = i >> 2;
        const rem = i % 4;
        const sh = 2 * (3 - rem);
        const mask = 0xc0 >> (2 * rem); // Set2BitSwitch mask @0x119bb6-bc
        gs.goalStateBits[at] = ((gs.goalStateBits[at] & ~mask) | ((clamped << sh) & 0xff)) & 0xff;
      }
      if (switchGoalCount(gs) > i) { // count <= idx skips the scalar leg @0x11a59a
        const row = switchGoalRow(gs, i);
        if (clamped === 1) {
          if (row.kind === 0) gs.goalLanes[0] = s16(i); // big @+0x1e
          else if (row.kind >= 1 && row.kind <= 3 && row.arg === (gs.goalLanes[0] & 0xffff)) {
            gs.goalLanes[row.kind] = s16(i); // small[kind-1] @+0x20/+0x22/+0x24
          }
        } else if (clamped === 2 && row.kind === 0) gs.goalLanes.fill(-1);
      }
      // Tail @0x11a5f2: kind 0 -> SetShowBigGoal + SetSwitchGoalShow(idx, 1);
      // else AddSmallGoal(state, idx, clamped, -1) — reported, owned by the host state.
      const tailKind = s16(switchGoalRow(gs, i).kind);
      let smallGoalAdd = null;
      if (tailKind === 0) switchSetSwitchGoalShown(gs, i, 1);
      else smallGoalAdd = Object.freeze([s16(i), clamped, -1]);
      return Object.freeze({ mode: clamped, bigShown: tailKind === 0, smallGoalAdd });
    }
function switchStartBigGoalIdx(gs, idx) { // UserData.StartBigGoalIdx @0x11b7b8: strh [ud,#4] (op235/236 tail)
      gs.bigGoalStart = s16(idx | 0);
    }
function switchGetStartBigGoalIdx(gs) { return gs.bigGoalStart; }
function switchGetSwitchGoalShown(gs, idx) { // @0x11a654 GetSwitchGoalShow: unsigned idx>0xbb7 -> -1
      if (!Number.isInteger(idx) || (idx >>> 0) > 0xbb7) return -1;
      return (gs.goalShow[idx >> 3] >>> (idx & 7)) & 1;
    }
function switchSetSwitchGoalShown(gs, idx, val = 1) { // @0x11a540 -> SetBitSwitch (on iff val==1)
      if (!Number.isInteger(idx) || (idx >>> 0) > 0xbb7) return false;
      const m = 1 << (idx & 7);
      const at = idx >> 3;
      gs.goalShow[at] = val === 1 ? gs.goalShow[at] | m : gs.goalShow[at] & ~m;
      return true;
    }
function switchShowAllLastSmallGoal(gs) { // @0x11a4d8: small lanes whose state != 2, as [idx, 0, -1]
      const out = [];
      for (let lane = 1; lane < 4; lane += 1) {
        const idx = s16(gs.goalLanes[lane]);
        if (idx === -1) continue;
        if (switchGetSwitchGoalState(gs, idx) !== 2) out.push(Object.freeze([idx, 0, -1]));
      }
      return Object.freeze(out);
    }
function switchGoalStateBytes(gs) { return Array.from(gs.goalStateBits); }
function switchRestoreGoalStateBytes(gs, arr) {
      const list = arr instanceof Uint8Array ? Array.from(arr) : arr;
      if (!Array.isArray(list) || list.length !== gs.goalStateBytes
        || list.some((b) => !Number.isInteger(b) || b < 0 || b > 255)) return 'goal-state lane wants 751 bytes';
      gs.goalStateBits.set(list);
      return null;
    }
function switchGoalScalars(gs) { return Object.freeze([...gs.goalLanes]); }
function switchRestoreGoalScalars(gs, lanes) {
      if (!Array.isArray(lanes) || lanes.length !== 4 || lanes.some((v) => !Number.isInteger(v))) {
        return 'goal-lane scalars';
      }
      for (let i = 0; i < 4; i += 1) gs.goalLanes[i] = s16(lanes[i]);
      return null;
    }
function switchBindSheets(gs, sheets) {
      if (sheets?.goalSheet) gs.goalSheet = sheets.goalSheet;
      if (sheets?.passSheet) gs.passSheet = sheets.passSheet;
    }
function switchPassCount(gs) {
      const sheet = gs.passSheet;
      if (!sheet) return 0;
      const c = typeof sheet.count === 'function' ? sheet.count() : sheet.count;
      return Number.isInteger(c) ? c : 0;
    }
function switchPassableField(gs, charId) { // SET_06 s16@+0x24 @0x11a85e (addable iff != -1)
      const sheet = gs.passSheet;
      if (!sheet || typeof sheet.passableField !== 'function') return 0;
      const v = sheet.passableField(charId);
      return Number.isInteger(v) ? s16(v) : 0;
    }
function switchIsAddablePassChar(gs, charId, flag) { // @0x11a808 IsAddablePassChar
      const c = s8(charId);
      if (c === switchGetMainCharacter(gs)) return false;
      if (c < 0) return false;
      if (c > switchPassCount(gs)) return false; // > count, so == count reads the row
      if (flag === 1 && gs.passSlots.includes(c)) return false;
      return switchPassableField(gs, c) !== -1;
    }
function switchSortPassSlots(gs) { // bubble sort @0x119ff4 (5 passes; -1 next never swaps up)
      for (let p = 0; p < 5; p += 1) {
        for (let i = 0; i < 5; i += 1) {
          const n = gs.passSlots[i + 1];
          if (n === -1 || gs.passSlots[i] <= n) continue;
          const cur = gs.passSlots[i];
          gs.passSlots[i] = n;
          gs.passSlots[i + 1] = cur;
        }
      }
    }
function switchRemovePassSlot(gs, at) { // shift-left @0x119fd0 until a -1 copies in (or the tail)
      let i = at;
      for (;;) {
        if (i > 5) { gs.passSlots[5] = -1; break; }
        const v = i < 5 ? gs.passSlots[i + 1] : -1;
        gs.passSlots[i] = v;
        if (v === -1 || i === 5) break;
        i += 1;
      }
    }
function switchSetSwitchPassChar(gs, charId, flag) { // @0x11a878 SetSwitchPassChar(s8 char, s8 flag)
      const c = s8(charId);
      const f = i32(flag);
      if (!switchIsAddablePassChar(gs, c, f)) return false;
      if (f === 1) {
        const at = gs.passSlots.indexOf(-1);
        if (at === -1) return false;
        gs.passSlots[at] = c;
        switchSortPassSlots(gs);
        return true;
      }
      if (f === 0) {
        const at = gs.passSlots.indexOf(c);
        if (at === -1) return false;
        switchRemovePassSlot(gs, at);
        return true;
      }
      return false;
    }
function switchGetPassCharIndex(gs, slot) { // @0x11a030: ldrsb [this+slot,#0x2c]
      const i = i32(slot);
      return i >= 0 && i < gs.passSlots.length ? gs.passSlots[i] : -1;
    }
function switchCheckCntExistPassChar(gs) { // @0x119fb4: slots != -1
      let n = 0;
      for (const v of gs.passSlots) if (v !== -1) n += 1;
      return n;
    }
function switchPassCharBytes(gs) { return Array.from(gs.passSlots, (v) => v & 0xff); }
function switchRestorePassCharBytes(gs, arr) {
      const list = arr instanceof Uint8Array ? Array.from(arr) : arr;
      if (!Array.isArray(list) || list.length !== gs.passSlots.length
        || list.some((b) => !Number.isInteger(b) || b < 0 || b > 255)) return 'pass-char lane wants 6 bytes';
      list.forEach((b, i) => { gs.passSlots[i] = s8(b); });
      return null;
    }
function switchGetSwitchExtraMenuLock(gs, idx) { // @0x11ae50: uxth idx > 3 -> -1
      if (!Number.isInteger(idx) || (idx & 0xffff) > 3) return -1;
      return switchGetBit(gs, gs.extraMenuLock, 0, idx & 0xffff);
    }
function switchSetSwitchExtraMenuLock(gs, idx, val) { // @0x11ae30 -> SetBitSwitch (on iff val==1)
      if (!Number.isInteger(idx) || (idx & 0xffff) > 3) return false;
      switchSetBit(gs, gs.extraMenuLock, 0, idx & 0xffff, i32(val));
      return true;
    }
function switchExtraMenuLockByte(gs) { return gs.extraMenuLock[0]; }
function switchRestoreExtraMenuLockByte(gs, b) {
      if (!Number.isInteger(b) || b < 0 || b > 255) return 'extra-menu-lock lane wants a byte';
      gs.extraMenuLock[0] = b;
      return null;
    }
function switchGetSwitchEvent(gs, id) { // @0x11a054 -> @0x119bd8
      if (!switchInTable(gs, id)) fail(`rop5-switchevent-id-oob:${String(id)}`);
      return (gs.bytes[id >> 3] >>> (id & 7)) & 1;
    }
function switchSetSwitchEvent(gs, id, value) { // @0x11a038 (bit = value > 0) -> @0x119c04
      if (!switchInTable(gs, id)) fail(`rop5-switchevent-id-oob:${String(id)}`);
      const bit = value > 0 ? 1 : 0; // @0x11a040-48
      const i = id >> 3;
      const m = 1 << (id & 7);
      gs.bytes[i] = bit ? gs.bytes[i] | m : gs.bytes[i] & ~m;
      return bit;
    }
function switchSetSwitchMapBackScpIdx(gs, idx, value) { // @0x11a43c -> Set4ByteSwitch @0x119cd4
      if (!Number.isInteger(idx) || idx < 0 || idx >= gs.mapBackCount) return false;
      gs.mapBack[idx] = value | 0;
      return true;
    }
function switchGetSwitchMapBackScpIdx(gs, idx) { // @0x11a454 -> Get4ByteSwitch @0x119cc0
      if (!Number.isInteger(idx) || idx < 0 || idx >= gs.mapBackCount) return gs.mapBackInit;
      return gs.mapBack[idx];
    }
// Obj-switch lanes (idx = map*70 + uid @0x11a080 `smlabb r0,r1,#0x46,r2`).
// Bases/sizes/init are the InitSaveDGameData memsets @0x119d38: show bit lane
// GS+0x554 fill 0xff[0x1118] @0x119d94, motion 4-bit lane GS+0x1f4f3
// fill 0[0x445d] @0x119df4 (setter @0x119b2c: byte idx/2, nibble 1-(idx&1)),
// door 2-bit lane GS+0x166c fill 0xaa[0x222f] @0x119da2 (setter @0x119b98:
// (3-(idx&3))*2 packing), shake bit lane GS+0x389b fill 0[0x1118] @0x119db2
// plus byte lanes GS+0x49b3/GS+0xd26b/GS+0x15800+0x323 fill 0[0x88b8]
// @0x119dc0/ce/dc, observe bit lane GS+0x23950 fill 0[0x1118] @0x119e02.
// Obj-switch lanes are one contiguous GameSwitch region GS+0x554..0x24a68
// (show/door/shake/A/B/C/gap/motion/observe memsets @0x119d94-0x119e0e). The
// native accessors compute a bare byte address (base + idx/8 etc. with C
// truncating division) and read/write wherever it lands — negative or OOB
// object indices alias into the neighbouring lanes exactly as the ARM code
// does (e.g. door idx -70 reads the show lane's trailing 0xff byte). The
// lane registry below resolves those absolute addresses against the owning
// lane array; addresses outside the region read 0 / no-op.
const SWITCH_OBJ_SHOW_BASE = 0x554;
const SWITCH_OBJ_DOOR_BASE = 0x166c;
const SWITCH_OBJ_SHAKE_BASE = 0x389b;
const SWITCH_OBJ_SHAKE_A_BASE = 0x49b3;
const SWITCH_OBJ_SHAKE_B_BASE = 0xd26b;
const SWITCH_OBJ_SHAKE_C_BASE = 0x15b23;
const SWITCH_OBJ_MOTION_BASE = 0x1f4f3;
const SWITCH_OBJ_OBSERVE_BASE = 0x23950;
const SWITCH_OBJ_LANES = Object.freeze([
  Object.freeze({ base: SWITCH_OBJ_SHOW_BASE, len: 0x1118, key: 'objShow' }),
  Object.freeze({ base: SWITCH_OBJ_DOOR_BASE, len: 0x222f, key: 'objDoor' }),
  Object.freeze({ base: SWITCH_OBJ_SHAKE_BASE, len: 0x1118, key: 'objShake' }),
  Object.freeze({ base: SWITCH_OBJ_SHAKE_A_BASE, len: 0x88b8, key: 'objShakeA' }),
  Object.freeze({ base: SWITCH_OBJ_SHAKE_B_BASE, len: 0x88b8, key: 'objShakeB' }),
  Object.freeze({ base: SWITCH_OBJ_SHAKE_C_BASE, len: 0x88b8, key: 'objShakeC' }),
  Object.freeze({ base: ROP5_GAME_SWITCH.objGapBase, len: ROP5_GAME_SWITCH.objGapBytes, key: 'objGap' }),
  Object.freeze({ base: SWITCH_OBJ_MOTION_BASE, len: 0x445d, key: 'objMotion' }),
  Object.freeze({ base: SWITCH_OBJ_OBSERVE_BASE, len: 0x1118, key: 'objObserve' }),
]);
function switchObjByte(gs, addr) {
      for (const lane of SWITCH_OBJ_LANES) {
        if (addr >= lane.base && addr < lane.base + lane.len) return gs[lane.key][addr - lane.base];
      }
      return 0;
    }
function switchObjSetByte(gs, addr, val) {
      for (const lane of SWITCH_OBJ_LANES) {
        if (addr >= lane.base && addr < lane.base + lane.len) {
          gs[lane.key][addr - lane.base] = val & 0xff;
          return true;
        }
      }
      return false;
    }
function switchObjIdx(map, uid) { // smlabb @0x11a080: s16(map) * 70 + uid (i32 wrap)
      if (!Number.isInteger(map) || !Number.isInteger(uid)) return null;
      return i32(s16(map) * 0x46 + i32(uid));
    }
function switchGetObjBit(gs, base, map, uid) { // GetBitSwitch @0x119bd8 arithmetic on the absolute byte
      const idx = switchObjIdx(map, uid);
      if (idx === null) return 0;
      const r = idx % 8;
      const b = s8(switchObjByte(gs, base + Math.trunc(idx / 8)));
      return r < 0 ? (b < 0 ? 1 : 0) : (b >> r) & 1;
    }
function switchSetObjBit(gs, base, map, uid, val) { // SetBitSwitch @0x119c04 (on iff val==1)
      const idx = switchObjIdx(map, uid);
      if (idx === null) return false;
      const r = idx % 8;
      if (r < 0) return true; // masked-shift store leaves the byte unchanged
      const addr = base + Math.trunc(idx / 8);
      const m = 1 << r;
      const cur = switchObjByte(gs, addr);
      return switchObjSetByte(gs, addr, val === 1 ? cur | m : cur & ~m);
    }
function switchGetSwitchObjShow(gs, map, uid) { return switchGetObjBit(gs, SWITCH_OBJ_SHOW_BASE, map, uid); } // @0x11a0bc
function switchSetSwitchObjShow(gs, map, uid, val) { // @0x11a088: bit = val > 0 (signed)
      return switchSetObjBit(gs, SWITCH_OBJ_SHOW_BASE, map, uid, i32(val) > 0 ? 1 : 0);
    }
function switchGetSwitchObjObserve(gs, map, uid) { return switchGetObjBit(gs, SWITCH_OBJ_OBSERVE_BASE, map, uid); } // @0x11a360
function switchSetSwitchObjObserve(gs, map, uid, val) { // @0x11a330: raw val into SetBitSwitch
      return switchSetObjBit(gs, SWITCH_OBJ_OBSERVE_BASE, map, uid, i32(val));
    }
function switchObj2Bit(idx) { // Get/Set2BitSwitch @0x119b68/@0x119b98 addressing
      const q = idx < 0 ? (idx + 3) >> 2 : idx >> 2; // (idx + (idx>>31 & 3)) >> 2 arithmetic
      const rem = idx % 4; // C remainder via mask-adjust (negative for idx<0)
      return { q, rem, shift: 2 * (3 - rem) };
    }
function switchGetSwitchObjMotion(gs, map, uid) { // @0x11a30c Get4BitSwitch @0x119b00
      const idx = switchObjIdx(map, uid);
      if (idx === null) return 0;
      const q = (idx + (idx >>> 31)) >> 1;
      const shift = 4 * (1 - (idx % 2));
      return (s8(switchObjByte(gs, SWITCH_OBJ_MOTION_BASE + q)) >> shift) & 0xf;
    }
function switchSetSwitchObjMotion(gs, map, uid, val) { // @0x119b2c Set4BitSwitch
      const idx = switchObjIdx(map, uid);
      if (idx === null) return false;
      const addr = SWITCH_OBJ_MOTION_BASE + ((idx + (idx >>> 31)) >> 1);
      const shift = 4 * (1 - (idx % 2));
      const cur = switchObjByte(gs, addr);
      const mask = 0xf0 >> (4 * (idx % 2)); // 0xf0 >> (rem<<2) @0x119b44-4c (JS >> wraps counts &31)
      return switchObjSetByte(gs, addr, ((cur & ~mask) | ((i32(val) << shift) & 0xff)) & 0xff);
    }
function switchGetSwitchObjDoorOpen(gs, map, uid) { // @0x11a144 -> Get2BitSwitch @0x119b68
      const idx = switchObjIdx(map, uid);
      if (idx === null) return 0;
      const { q, shift } = switchObj2Bit(idx);
      return (s8(switchObjByte(gs, SWITCH_OBJ_DOOR_BASE + q)) >> shift) & 3;
    }
function switchSetSwitchObjDoorOpen(gs, map, uid, val) { // @0x119b98 Set2BitSwitch
      const idx = switchObjIdx(map, uid);
      if (idx === null) return false;
      const { q, rem, shift } = switchObj2Bit(idx);
      const addr = SWITCH_OBJ_DOOR_BASE + q;
      const cur = switchObjByte(gs, addr);
      const mask = 0xc0 >> (2 * rem); // 0xc0 >> (rem<<1) @0x119bb6-bc
      return switchObjSetByte(gs, addr, ((cur & ~mask) | ((i32(val) << shift) & 0xff)) & 0xff);
    }
function switchSetSwitchObjShake(gs, map, uid, shake) { // @0x11a1a8
      const idx = switchObjIdx(map, uid);
      if (idx === null) return false;
      switchSetObjBit(gs, SWITCH_OBJ_SHAKE_BASE, map, uid, s8(shake.flag));
      switchObjSetByte(gs, SWITCH_OBJ_SHAKE_A_BASE + idx, shake.a);
      switchObjSetByte(gs, SWITCH_OBJ_SHAKE_B_BASE + idx, shake.b);
      switchObjSetByte(gs, SWITCH_OBJ_SHAKE_C_BASE + idx, shake.c);
      return true;
    }
function switchGetSwitchObjShake(gs, map, uid) {
      const idx = switchObjIdx(map, uid);
      if (idx === null) return Object.freeze({ on: 0, a: 0, b: 0, c: 0 });
      return Object.freeze({
        on: switchGetObjBit(gs, SWITCH_OBJ_SHAKE_BASE, map, uid),
        a: switchObjByte(gs, SWITCH_OBJ_SHAKE_A_BASE + idx),
        b: switchObjByte(gs, SWITCH_OBJ_SHAKE_B_BASE + idx),
        c: switchObjByte(gs, SWITCH_OBJ_SHAKE_C_BASE + idx),
      });
    }
function switchGetSwitchExtra(gs, kind, idx) {
      if (!Number.isInteger(kind) || kind < 0 || kind > 3) return -1; // @0x11ae6c
      if (!Number.isInteger(idx) || idx < 0 || idx > 0xc7) return -1; // @0x11ae72
      return gs.extra[kind * gs.extraCount + idx] | 0;
    }
function switchSetSwitchExtra(gs, kind, idx, value) { // @0x11bffc bounds + Set2BitSwitch @0x11bf80
      if (!Number.isInteger(kind) || kind < 0 || kind > 3) return false;
      if (!Number.isInteger(idx) || idx < 0 || idx > 0xc7) return false;
      const v = i32(value);
      gs.extra[kind * gs.extraCount + idx] = v & 3; // 2-bit field packing @0x11c09c-a4
      if (v === 2) gs.api.setSwitchExtraNewRead(kind, idx, 0); // @0x11c0a8-cb6
      return true;
    }
function switchGetSwitchExtraNewRead(gs, kind, idx) { // @0x11b3fc
      if ((kind & 0xff) > 3 || (idx & 0xffff) > 0xc7) return 0;
      return switchGetBit(gs, gs.extraNewRead, 26 * s8(kind), s16(idx)) === 1 ? 1 : 0;
    }
function switchSetSwitchExtraNewRead(gs, kind, idx, b) { // @0x11b3c0
      if ((kind & 0xff) > 3 || (idx & 0xffff) > 0xc7) return;
      switchSetBit(gs, gs.extraNewRead, 26 * s8(kind), s16(idx), s8(b));
    }
function switchSetExtraSwitchServerToClient(gs, kind, idx, val) { // @0x11c454 (ExtraList reply)
      if (!Number.isInteger(kind) || kind < 0 || kind > 3) return;
      if (!Number.isInteger(idx) || idx < 0 || idx > 0xc7) return;
      gs.api.setSwitchExtra(kind, idx, val === 1 ? (gs.api.getSwitchExtraNewRead(kind, idx) === 0 ? 2 : 1) : 0);
    }
function switchGetSwitchCollData(gs, kind, idx) { return switchOob(gs, kind, idx) ? -1 : switchCell(gs, s8(kind), s16(idx)); }
function switchGetSwitchCollLock(gs, kind) { return (kind & 0xff) > 3 ? -1 : switchGetBit(gs, gs.collLock, 0, s8(kind)); }
function switchSetSwitchCollLock(gs, kind, val) { if ((kind & 0xff) <= 3) switchSetBit(gs, gs.collLock, 0, s8(kind), s8(val)); }
function switchGetSwitchCollCate(gs, kind, cate) { // @0x11a91c
      if ((kind & 0xff) > 3 || ROP5_GAME_SWITCH.collMaxSubFolder[kind] <= cate) return -1;
      return switchGetBit(gs, gs.collCate, 3 * kind, cate);
    }
function switchSetSwitchCollCate(gs, kind, cate, val) { // @0x11a954
      if ((kind & 0xff) > 3 || ROP5_GAME_SWITCH.collMaxSubFolder[kind] <= cate) return;
      switchSetBit(gs, gs.collCate, 3 * kind, cate, val);
    }
function switchGetSwitchCollNewRead(gs, kind, idx) { // @0x11b370
      if (switchOob(gs, kind, idx) || switchExcelCnt(gs, kind) <= s16(idx)) return 0;
      return switchGetBit(gs, gs.collNewRead, 0x7e * s8(kind), s16(idx)) === 1 ? 1 : 0;
    }
function switchSetSwitchCollNewRead(gs, kind, idx, b) { // @0x11b32c
      if (switchOob(gs, kind, idx) || switchExcelCnt(gs, kind) <= s16(idx)) return;
      switchSetBit(gs, gs.collNewRead, 0x7e * s8(kind), s16(idx), s8(b));
    }
function switchGetLastAddCollIdx(gs, kind) { return (kind & 0xff) > 3 ? -1 : gs.lastAddKind[kind]; }
function switchSetCollSwitchServerToClient(gs, kind, idx, val) { // @0x11c684 (CollectionList reply)
      if (switchOob(gs, kind, idx)) return;
      switchSetCell(gs, s8(kind), s16(idx), val === 1 ? (gs.api.getSwitchCollNewRead(kind, idx) === 0 ? 2 : 1) : 0);
    }
function switchSetSwitchCollData(gs, kind, idx, val, flag = true) {
      const k = s8(kind);
      const i = s16(idx);
      let r3;
      let cur = 0;
      if (switchOob(gs, kind, idx)) r3 = 1;
      else { cur = switchCell(gs, k, i); r3 = cur > 0 && val === 1 ? 1 : 0; } // @0x11c4cc-e6
      const base = { wrote: false, firstGain: false, journal: null, extra: null, cell: switchOob(gs, kind, idx) ? -1 : cur };
      if (flag && r3) return Object.freeze({ ...base, cb: 'now' }); // @0x11c4ec-f8 -> cb(p) @0x11c668
      // flag-0 OOB: native Set2BitSwitch writes through to aliased record memory
      // (@0x11c4fa-510, no bounds check) and the excel gate then stops the leg;
      // the typed-array lane has no alias record, so the write is unobservable
      // through the getters (which answer -1 OOB) — report cell -1, never throw.
      if (switchOob(gs, kind, idx)) return Object.freeze({ ...base, cb: 'none' });
      const masked = i32(val) & 3; // 2-bit field packing @0x11c4fa-510
      switchSetCell(gs, k, i, masked);
      if (val === 2) gs.api.setSwitchCollNewRead(k, i, 0); // @0x11c514-22
      if (switchExcelCnt(gs, k) <= i) return Object.freeze({ ...base, wrote: true, cell: masked, cb: 'none' }); // @0x11c52e: no callback
      const cate = s8(switchSheets(gs).cate(k, i)); // row byte +0 @0x11c540-7a
      gs.api.setSwitchCollCate(k, cate, 1); // @0x11c58e
      let journal = null;
      let firstGain = false;
      if ((cur & 0xff) === 0 && val > 0) { // @0x11c592-a8
        firstGain = true;
        if (gs.collCounter[k] === 0) switchSetBit(gs, gs.collLock, 0, k, 1); // SetSwitchCollLock @0x11c5c4
        gs.collCounter[k] = gs.collCounter[k] + 1; // @0x11c5d0-d4
        journal = Object.freeze([k, i]); // AddCollDataList @0x11c5de
      }
      let extra = null;
      if (val === 1 && s8(cur) !== 1) { // @0x11c5e2-fe
        gs.lastAdd[18 * k + cate] = i; // @0x11c620
        gs.lastAddKind[k] = i; // @0x11c624
        if (switchPercentGain(gs, k, -1) === 100 && gs.api.getSwitchExtra(1, k + 0x21) === 0) { // @0x11c628-3c
          gs.api.setSwitchExtra(1, k + 0x21, 1); // SetSwitchExtra(1, k+33, 1, b1=1, b2=0) @0x11c654 writes EXTRA(1,k+33)
          extra = Object.freeze({ kind: 1, idx: k + 0x21, sound: 0x6e }); // AddExtraPopup + PlayUISoundFx(0x6e) @0x11c112-120
        }
      }
      return Object.freeze({
        wrote: true,
        firstGain,
        journal,
        extra,
        cell: masked,
        cb: extra ? 'extra' : (flag ? 'now' : 'none'),
      });
    }
function switchCollKSpans(gs) {
      const le16 = (a) => {
        const dv = new DataView(new ArrayBuffer(a.length * 2));
        a.forEach((v, j) => dv.setInt16(j * 2, v, true));
        return Array.from(new Uint8Array(dv.buffer));
      };
      return Object.freeze({
        k4: le16(gs.lastAddKind),
        k5: gs.collLock[0],
        k6: Array.from(gs.collNewRead),
        k7: Array.from(gs.collCate),
        k8: le16(gs.lastAdd),
        k9: le16(gs.collCounter),
      });
    }
function switchRestoreCollKSpans(gs, sp) { // inverse of collKSpans; null on success, else a named refusal (never a throw)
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
      rd16(sp.k4, gs.lastAddKind);
      gs.collLock[0] = sp.k5;
      gs.collNewRead.set(sp.k6);
      gs.collCate.set(sp.k7);
      rd16(sp.k8, gs.lastAdd);
      rd16(sp.k9, gs.collCounter);
      return null;
    }
function switchExtraNewReadKSpan(gs) { return Array.from(gs.extraNewRead); }
function switchRestoreExtraNewReadKSpan(gs, bytes) { // null on success, else a named refusal (never a throw)
      if (!Array.isArray(bytes) || bytes.length !== 104
        || !bytes.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return 'coll-k-span-k1';
      gs.extraNewRead.set(bytes);
      return null;
    }
function switchInitSaveKGameData(gs) {
      gs.extraMenuLock[0] = 0; // strb 0,[this,#0x259ae] @0x119e7a (K k0)
      gs.extraNewRead.fill(0xff); // memset 0x68 @0x119e6e
      gs.profileNewRead.fill(0xff); // memset 0x1a @0x119e7c (K k2)
      gs.lastAddKind.fill(-1); // memset 8 x 0xff @0x119e92
      gs.collLock[0] = 0; // @0x119eaa
      gs.collNewRead.fill(0xff); // memset 0x1f8 @0x119ea0
      gs.collCate.fill(0); // @0x119eb0
      gs.lastAdd.fill(0); // @0x119ebc
      gs.collCounter.fill(0); // @0x119ecc
      gs.selectBef.fill(0); // memset 0xbc @0x119ed8 (K k10)
    }
function switchGetTutorialSwitch(gs, idx) {
      if (!Number.isInteger(idx) || (idx >>> 0) >= gs.tutoCount) return -1;
      return switchGetBit(gs, gs.tuto, 0, switchRemapTutoIdx(gs, idx));
    }
function switchCheckAndSetCurTutorial(gs) {
      for (let i = 0; i < gs.tutoCount; i += 1) {
        if (gs.api.getTutorialSwitch(i) > 0) {
          gs.curTutorial = i;
          return i;
        }
      }
      gs.curTutorial = -1;
      return -1;
    }
function switchSetTutorialSwitch(gs, idx, val) {
      if (!Number.isInteger(idx) || (idx >>> 0) >= gs.tutoCount) return false;
      const eff = switchRemapTutoIdx(gs, idx);
      const sv = s8(val);
      switchSetBit(gs, gs.tuto, 0, eff, sv);
      if (sv > 0) gs.curTutorial = eff;
      else if (sv === 0) {
        gs.curTutorial = -1;
        gs.api.checkAndSetCurTutorial();
      }
      return true;
    }
function switchAvailableTouchForTuto(gs, idx = -1) {
      const eff = switchRemapTutoIdx(gs, idx);
      if (Number.isInteger(eff) && (eff >>> 0) < gs.tutoCount && gs.api.getTutorialSwitch(eff) > 0) return 1;
      for (let i = 0; i < gs.tutoCount; i += 1) {
        if (gs.api.getTutorialSwitch(i) > 0) return 0;
      }
      return 1;
    }
function switchCurrentTutorialIdx(gs) { return gs.curTutorial; }
function switchTutorialState(gs) {
      const bits = [];
      for (let i = 0; i < gs.tutoCount; i += 1) {
        if (switchGetBit(gs, gs.tuto, 0, i) > 0) bits.push(i);
      }
      return Object.freeze({
        available: gs.api.availableTouchForTuto(-1),
        active: gs.curTutorial,
        bits: Object.freeze(bits),
      });
    }
function switchGetSwitchSelectBef(gs, kind, sel) {
      const bit = switchSelectIndex(gs, kind, sel);
      return bit < 0 ? -1 : switchGetBit(gs, gs.selectBef, 0, bit);
    }
function switchSetSwitchSelectBef(gs, kind, sel, val) {
      const bit = switchSelectIndex(gs, kind, sel);
      if (bit < 0) return false;
      switchSetBit(gs, gs.selectBef, 0, bit, s8(val) > 0 ? 1 : 0);
      return true;
    }
function switchGetSwitchSelectCur(gs, kind, sel) {
      const bit = switchSelectIndex(gs, kind, sel);
      return bit < 0 ? -1 : switchGetBit(gs, gs.selectCur, 0, bit);
    }
function switchSetSwitchSelectCur(gs, kind, sel, val, count = 3) {
      const bit = switchSelectIndex(gs, kind, sel);
      if (bit < 0) return false;
      const sv = s8(val);
      if (sv === 1) {
        gs.api.setSwitchSelectBef(kind, sel, 1); // @0x11b160-72
        const n = Math.max(0, Math.min(3, Number.isInteger(count) ? count : 3));
        for (let i = 0; i < n; i += 1) {
          const b = switchSelectIndex(gs, kind, i);
          if (b >= 0) switchSetBit(gs, gs.selectCur, 0, b, 0);
        }
      }
      switchSetBit(gs, gs.selectCur, 0, bit, sv);
      return true;
    }
function switchSelectBefKSpan(gs) { return Array.from(gs.selectBef); }
function switchRestoreSelectBefKSpan(gs, arr) {
      if (!Array.isArray(arr) || arr.length !== gs.selectBytes
        || !arr.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return 'coll-k-span-k10';
      gs.selectBef.set(arr);
      return null;
    }
function switchSelectCurDSpan(gs) { return Array.from(gs.selectCur); }
function switchRestoreSelectCurDSpan(gs, arr) {
      const list = arr instanceof Uint8Array ? Array.from(arr) : arr;
      if (!Array.isArray(list) || list.length !== gs.selectBytes
        || !list.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return 'select-cur-m4-malformed';
      gs.selectCur.set(list);
      return null;
    }
function switchGetSwitchProfileNewRead(gs, idx) {
      if (!Number.isInteger(idx) || (idx >>> 0) >= gs.profileCount) return 0;
      return switchGetBit(gs, gs.profileNewRead, 0, idx) === 1 ? 1 : 0;
    }
function switchSetSwitchProfileNewRead(gs, idx, val) {
      if (!Number.isInteger(idx) || (idx >>> 0) >= gs.profileCount) return false;
      switchSetBit(gs, gs.profileNewRead, 0, idx, s8(val) === 1 ? 1 : 0);
      return true;
    }
function switchProfileNewReadKSpan(gs) { return Array.from(gs.profileNewRead); }
function switchRestoreProfileNewReadKSpan(gs, arr) {
      if (!Array.isArray(arr) || arr.length !== gs.profileNewReadBytes
        || !arr.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)) return 'coll-k-span-k2';
      gs.profileNewRead.set(arr);
      return null;
    }
function switchCollState(gs) {
      return Object.freeze({
        lock: gs.collLock[0],
        cate: Array.from(gs.collCate),
        lastAddKind: Array.from(gs.lastAddKind),
        lastAdd: Array.from(gs.lastAdd),
        counter: Array.from(gs.collCounter),
      });
    }
function switchExtraSnapshot(gs) {
      const out = [];
      for (let kind = 0; kind < gs.extraKinds; kind += 1) {
        const row = [];
        for (let idx = 0; idx < gs.extraCount; idx += 1) row.push(gs.extra[kind * gs.extraCount + idx] | 0);
        out.push(Object.freeze(row));
      }
      return Object.freeze(out);
    }
function switchMapBackBytes(gs) {
      const out = new Array(gs.mapBackCount * 4);
      for (let i = 0; i < gs.mapBackCount; i += 1) {
        const v = gs.mapBack[i] >>> 0;
        out[4 * i] = v >>> 24; out[4 * i + 1] = (v >>> 16) & 0xff; out[4 * i + 2] = (v >>> 8) & 0xff; out[4 * i + 3] = v & 0xff;
      }
      return out;
    }
function switchRestoreMapBackBytes(gs, arr) {
      if (!Array.isArray(arr) || arr.length !== gs.mapBackCount * 4
        || arr.some((b) => !Number.isInteger(b) || b < 0 || b > 255)) return `map-back lane wants ${gs.mapBackCount * 4} bytes`;
      for (let i = 0; i < gs.mapBackCount; i += 1) {
        gs.mapBack[i] = ((arr[4 * i] << 24) | (arr[4 * i + 1] << 16) | (arr[4 * i + 2] << 8) | arr[4 * i + 3]) | 0;
      }
      return null;
    }
function switchInitSaveDGameData(gs) { // @0x119d38 memsets (D lanes)
      gs.bytes.fill(0); // event bits @0x119d7a
      gs.mapBack.fill(gs.mapBackInit); // @0x119e12
      gs.selectCur.fill(0); // @0x119da4
      gs.tuto.fill(0);
      gs.curTutorial = -1;
      gs.scalars.set(0x26, 0xff); // mainChar @0x119d68
      gs.passSlots.fill(-1); // pass-char ids 0xff @0x119d70
      gs.goalLanes.fill(-1); // goal scalars 0xffff @0x119d60-66
      gs.goalStateBits.fill(0); // GS+0x25238 @0x119e24
      gs.goalShow.fill(0); // shown bits (fresh GS object is zeroed)
      gs.bigGoalStart = -1;
      gs.objShow.fill(0xff); // @0x119d94
      gs.objDoor.fill(0xaa); // @0x119da2
      gs.objShake.fill(0); // @0x119db2
      gs.objShakeA.fill(0); // @0x119dc0
      gs.objShakeB.fill(0); // @0x119dce
      gs.objShakeC.fill(0); // @0x119ddc
      gs.objGap.fill(0); // @0x119de8
      gs.objMotion.fill(0); // @0x119df4
      gs.objObserve.fill(0); // @0x119e02
    }
function switchSerializeEvents(gs) { return Array.from(gs.bytes); }
function switchRestoreEvents(gs, arr) {
      if (!Array.isArray(arr) || arr.length !== gs.eventBytes
        || arr.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) {
        return `sw lane wants ${gs.eventBytes} byte values, got ${String(arr?.length)}`;
      }
      gs.bytes.set(arr);
      return null;
    }
function switchSnapshot(gs) {
      const set = [];
      for (let id = 0; id < gs.eventBits; id += 1) {
        if ((gs.bytes[id >> 3] >>> (id & 7)) & 1) set.push(id);
      }
      return Object.freeze({ set: Object.freeze(set), count: set.length });
    }

function createGameSwitchState({ collSheets, goalSheet, passSheet, isSmallUi, patchPolicy }) {
  const {
    eventBase, eventBytes, eventBits, mapBackCount, mapBackInit,
    extraKinds, extraCount, selectBytes, selectKinds, profileNewReadBytes, profileCount,
    tutoBytes, tutoCount, goalStateBytes, goalShowBytes, objGapBytes,
  } = ROP5_GAME_SWITCH;
  return {
    collSheets, goalSheet: goalSheet ?? null, passSheet: passSheet ?? null, isSmallUi, gsPatchPolicy: patchPolicy,
    eventBase, eventBytes, eventBits, mapBackCount, mapBackInit,
    extraKinds, extraCount, selectBytes, selectKinds, profileNewReadBytes, profileCount,
    tutoBytes, tutoCount, goalStateBytes, goalShowBytes,
    bytes: new Uint8Array(eventBytes), // fresh memset 0 @0x119d7a
    mapBack: Int32Array.from({ length: mapBackCount }, () => mapBackInit), // @0x119e12
    extra: new Int32Array(extraKinds * extraCount),
    extraNewRead: new Uint8Array(4 * 26).fill(0xff), // @0x119e60-64 (GS+0x25946, 4 kinds * 0x1a)
    profileNewRead: new Uint8Array(profileNewReadBytes).fill(0xff), // @0x119e7c (K k2)
    selectCur: new Uint8Array(selectBytes), // @0x119da4 (GS+0x257ce, D m4)
    selectBef: new Uint8Array(selectBytes), // @0x119ed8 (GS+0x2588a, K k10)
    tuto: new Uint8Array(tutoBytes), // @0x119df8 (GS+0x2c1b1, 100 bits)
    curTutorial: -1, // Tutorial::SetTutorialIdx @0x121c30
    coll: new Uint8Array(4 * 251), // FLSecureVal value bytes; InitGameSwitchValue @0x11be22 -> 0
    collLock: new Uint8Array(1), // @0x119eaa
    collCate: new Uint8Array(12), // @0x119eb0
    collNewRead: new Uint8Array(504).fill(0xff), // @0x119ea0
    lastAddKind: new Int16Array(4).fill(-1), // @0x119e92
    lastAdd: new Int16Array(72), // @0x119ebc
    collCounter: new Int16Array(4), // @0x119ecc
    objShow: new Uint8Array(0x1118).fill(0xff), // @0x119d94 GS+0x554
    objMotion: new Uint8Array(0x445d), // @0x119df4 GS+0x1f4f3 (4-bit fields)
    objDoor: new Uint8Array(0x222f).fill(0xaa), // @0x119da2 GS+0x166c (2-bit fields = 2)
    objShake: new Uint8Array(0x1118), // @0x119db2 GS+0x389b bit lane
    objShakeA: new Uint8Array(0x88b8), // @0x119dc0 GS+0x49b3
    objShakeB: new Uint8Array(0x88b8), // @0x119dce GS+0xd26b
    objShakeC: new Uint8Array(0x88b8), // @0x119ddc GS+0x15800+0x323
    objGap: new Uint8Array(objGapBytes), // @0x119de8 GS+0x1e3db (zero lane)
    objObserve: new Uint8Array(0x1118), // @0x119e02 GS+0x23950
    scalars: new Map([[0x26, 0xff]]),
    goalLanes: [-1, -1, -1, -1], // GS+0x1e..0x24 [big, small0, small1, small2] 0xffff @0x119d60
    goalStateBits: new Uint8Array(goalStateBytes), // GS+0x25238 memset 0x2ef @0x119e24 (E m3)
    goalShow: new Uint8Array(goalShowBytes), // GS+0x2b83c shown bits (idx <= 0xbb7)
    bigGoalStart: -1, // UserData+4 (StartBigGoalIdx @0x11b7b8), not a GS scalar
    passSlots: new Int8Array(6).fill(-1), // GS+0x2c..0x31 0xff @0x119d70 (E m1)
    extraMenuLock: new Uint8Array(1), // GS+0x259ae byte lane (K k0)
    api: null,
  };
}

function buildGameSwitchApi(gs) {
  return {
    getSwitchByte: (...args) => switchGetSwitchByte(gs, ...args),
    getMainCharacter: (...args) => switchGetMainCharacter(gs, ...args),
    setMainCharacter: (...args) => switchSetMainCharacter(gs, ...args),
    bindSheets: (...args) => switchBindSheets(gs, ...args),
    getSwitchGoalIdx: (...args) => switchGetSwitchGoalIdx(gs, ...args),
    setSwitchGoalState: (...args) => switchSetSwitchGoalState(gs, ...args),
    getSwitchGoalState: (...args) => switchGetSwitchGoalState(gs, ...args),
    startBigGoalIdx: (...args) => switchStartBigGoalIdx(gs, ...args),
    getStartBigGoalIdx: (...args) => switchGetStartBigGoalIdx(gs, ...args),
    getSwitchGoalShown: (...args) => switchGetSwitchGoalShown(gs, ...args),
    setSwitchGoalShown: (...args) => switchSetSwitchGoalShown(gs, ...args),
    showAllLastSmallGoal: (...args) => switchShowAllLastSmallGoal(gs, ...args),
    goalScalars: (...args) => switchGoalScalars(gs, ...args),
    restoreGoalScalars: (...args) => switchRestoreGoalScalars(gs, ...args),
    goalStateBytes: (...args) => switchGoalStateBytes(gs, ...args),
    restoreGoalStateBytes: (...args) => switchRestoreGoalStateBytes(gs, ...args),
    setSwitchPassChar: (...args) => switchSetSwitchPassChar(gs, ...args),
    getPassCharIndex: (...args) => switchGetPassCharIndex(gs, ...args),
    checkCntExistPassChar: (...args) => switchCheckCntExistPassChar(gs, ...args),
    passCharBytes: (...args) => switchPassCharBytes(gs, ...args),
    restorePassCharBytes: (...args) => switchRestorePassCharBytes(gs, ...args),
    setSwitchExtraMenuLock: (...args) => switchSetSwitchExtraMenuLock(gs, ...args),
    getSwitchExtraMenuLock: (...args) => switchGetSwitchExtraMenuLock(gs, ...args),
    extraMenuLockByte: (...args) => switchExtraMenuLockByte(gs, ...args),
    restoreExtraMenuLockByte: (...args) => switchRestoreExtraMenuLockByte(gs, ...args),
    getSwitchEvent: (...args) => switchGetSwitchEvent(gs, ...args),
    setSwitchEvent: (...args) => switchSetSwitchEvent(gs, ...args),
    setSwitchMapBackScpIdx: (...args) => switchSetSwitchMapBackScpIdx(gs, ...args),
    getSwitchMapBackScpIdx: (...args) => switchGetSwitchMapBackScpIdx(gs, ...args),
    getSwitchObjShow: (...args) => switchGetSwitchObjShow(gs, ...args),
    setSwitchObjShow: (...args) => switchSetSwitchObjShow(gs, ...args),
    getSwitchObjMotion: (...args) => switchGetSwitchObjMotion(gs, ...args),
    setSwitchObjMotion: (...args) => switchSetSwitchObjMotion(gs, ...args),
    getSwitchObjDoorOpen: (...args) => switchGetSwitchObjDoorOpen(gs, ...args),
    setSwitchObjDoorOpen: (...args) => switchSetSwitchObjDoorOpen(gs, ...args),
    getSwitchObjShake: (...args) => switchGetSwitchObjShake(gs, ...args),
    setSwitchObjShake: (map, uid, flag, a, b, c) => switchSetSwitchObjShake(gs, map, uid, { flag, a, b, c }),
    getSwitchObjObserve: (...args) => switchGetSwitchObjObserve(gs, ...args),
    setSwitchObjObserve: (...args) => switchSetSwitchObjObserve(gs, ...args),
    getSwitchExtra: (...args) => switchGetSwitchExtra(gs, ...args),
    setSwitchExtra: (...args) => switchSetSwitchExtra(gs, ...args),
    getSwitchExtraNewRead: (...args) => switchGetSwitchExtraNewRead(gs, ...args),
    setSwitchExtraNewRead: (...args) => switchSetSwitchExtraNewRead(gs, ...args),
    setExtraSwitchServerToClient: (...args) => switchSetExtraSwitchServerToClient(gs, ...args),
    getSwitchCollData: (...args) => switchGetSwitchCollData(gs, ...args),
    getSwitchCollLock: (...args) => switchGetSwitchCollLock(gs, ...args),
    setSwitchCollLock: (...args) => switchSetSwitchCollLock(gs, ...args),
    getSwitchCollCate: (...args) => switchGetSwitchCollCate(gs, ...args),
    setSwitchCollCate: (...args) => switchSetSwitchCollCate(gs, ...args),
    getSwitchCollNewRead: (...args) => switchGetSwitchCollNewRead(gs, ...args),
    setSwitchCollNewRead: (...args) => switchSetSwitchCollNewRead(gs, ...args),
    getLastAddCollIdx: (...args) => switchGetLastAddCollIdx(gs, ...args),
    getSwitchCollExcelDataCnt: (...args) => switchExcelCnt(gs, ...args),
    getAllCollCount: (...args) => switchAllCollCount(gs, ...args),
    getOpenCollDataPerChapter: (...args) => switchOpenPerChapter(gs, ...args),
    getPercentGainCollByChap: (...args) => switchPercentGain(gs, ...args),
    setCollSwitchServerToClient: (...args) => switchSetCollSwitchServerToClient(gs, ...args),
    setSwitchCollData: (...args) => switchSetSwitchCollData(gs, ...args),
    collKSpans: (...args) => switchCollKSpans(gs, ...args),
    restoreCollKSpans: (...args) => switchRestoreCollKSpans(gs, ...args),
    extraNewReadKSpan: (...args) => switchExtraNewReadKSpan(gs, ...args),
    restoreExtraNewReadKSpan: (...args) => switchRestoreExtraNewReadKSpan(gs, ...args),
    initSaveKGameData: (...args) => switchInitSaveKGameData(gs, ...args),
    getTutorialSwitch: (...args) => switchGetTutorialSwitch(gs, ...args),
    checkAndSetCurTutorial: (...args) => switchCheckAndSetCurTutorial(gs, ...args),
    setTutorialSwitch: (...args) => switchSetTutorialSwitch(gs, ...args),
    availableTouchForTuto: (...args) => switchAvailableTouchForTuto(gs, ...args),
    currentTutorialIdx: (...args) => switchCurrentTutorialIdx(gs, ...args),
    tutorialState: (...args) => switchTutorialState(gs, ...args),
    getIndexSwitchSelect: (...args) => switchSelectIndex(gs, ...args),
    getSwitchSelectBef: (...args) => switchGetSwitchSelectBef(gs, ...args),
    setSwitchSelectBef: (...args) => switchSetSwitchSelectBef(gs, ...args),
    getSwitchSelectCur: (...args) => switchGetSwitchSelectCur(gs, ...args),
    setSwitchSelectCur: (...args) => switchSetSwitchSelectCur(gs, ...args),
    selectBefKSpan: (...args) => switchSelectBefKSpan(gs, ...args),
    restoreSelectBefKSpan: (...args) => switchRestoreSelectBefKSpan(gs, ...args),
    selectCurDSpan: (...args) => switchSelectCurDSpan(gs, ...args),
    restoreSelectCurDSpan: (...args) => switchRestoreSelectCurDSpan(gs, ...args),
    getSwitchProfileNewRead: (...args) => switchGetSwitchProfileNewRead(gs, ...args),
    setSwitchProfileNewRead: (...args) => switchSetSwitchProfileNewRead(gs, ...args),
    profileNewReadKSpan: (...args) => switchProfileNewReadKSpan(gs, ...args),
    restoreProfileNewReadKSpan: (...args) => switchRestoreProfileNewReadKSpan(gs, ...args),
    collState: (...args) => switchCollState(gs, ...args),
    extraSnapshot: (...args) => switchExtraSnapshot(gs, ...args),
    mapBackBytes: (...args) => switchMapBackBytes(gs, ...args),
    restoreMapBackBytes: (...args) => switchRestoreMapBackBytes(gs, ...args),
    initSaveDGameData: (...args) => switchInitSaveDGameData(gs, ...args),
    serializeEvents: (...args) => switchSerializeEvents(gs, ...args),
    restoreEvents: (...args) => switchRestoreEvents(gs, ...args),
    snapshot: (...args) => switchSnapshot(gs, ...args),
  };
}

/** Byte-faithful GameSwitch flag store (host state; survives script threads). */
export function createRoP5GameSwitch({ collSheets = null, goalSheet = null, passSheet = null, isSmallUi = null } = {}) {
  const gs = createGameSwitchState({
    collSheets, goalSheet, passSheet, isSmallUi, patchPolicy: arguments[0]?.patchPolicy ?? null,
  });
  const api = buildGameSwitchApi(gs);
  gs.api = api;
  return api;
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

/**
 * Create a pure cflScript session. `chunks` maps chunk index ->
 * `{ bytes, bank, count }` (the streams.json/bin shape). `gameState`
 * answers the ROP5_VM_GAME_QUERIES seam (default: every query throws
 * `unknown-game-query:<name>`). `rng` returns a u32 (IfRand/RandN).
 */
export function createRoP5Session({ chunks, gameState = null, rng = null } = {}) {
  const vmDefs = Object.freeze({
    globalSlots: ROP5_VM_GLOBAL_SLOTS,
    localSlots: ROP5_VM_LOCAL_SLOTS,
    threadCap: ROP5_VM_THREAD_CAP,
    sametimeCap: ROP5_VM_SAMETIME_CAP,
    doneEvents: ROP5_VM_DONE_EVENTS,
    controlSplitId: ROP5_VM_CONTROL_SPLIT_ID,
    unimplemented: ROP5_VM_UNIMPLEMENTED,
    gameQueries: ROP5_VM_GAME_QUERIES,
    numericOperate,
    compareOp,
  });
  const st = createSessionState({
    chunks, gameState, rng, patchPolicy: arguments[0]?.patchPolicy ?? null, vmDefs,
  });
  return buildSessionApi(st);
}
