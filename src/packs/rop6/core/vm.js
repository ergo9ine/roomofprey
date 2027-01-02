/**
 * RoP6 (회색도시 2) cflScript interpreter: runs parsed `tSCP_COMMAND` blocks the
 * way the engine's script threads do. Re-derived from the pack-6 guest binary
 * `.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32` — every
 * address cited below is a pack-6 vaddr (pack 5 is cited only inside INHERITED
 * join notes). Provenance record: `.analysis/rop6/audit/I-vm.md`.
 *
 * THE HARD RULE: `tick()` never throws. Anything the port cannot prove parks BY
 * NAME (case address + operand) and halts the block; `state().refusal` names it.
 * No player verdict is ever resolved here (no-auto-win): QTE / minigame
 * waits release ONLY through an explicit host verdict the caller must earn.
 * [p6-AS step 5] H-BB3: talent script-parks (op142/151/152/153/154) are NOT
 * verdicts — they poll EventTalent::ProcessStart (panel/animation state
 * +0x274 > 4 @0x15a68c via @0x148252/@0x148224/@0x1481fc), never the answer
 * byte, so they ride 'talk' motion like every other UI-completes wait. The
 * net-family parks (save op114/116, run op198, chapter-clear op79/197, costume
 * op246-250) are NOT verdicts — the round-4 gate proved none is truly network-bound
 * and the engine releases each through its own resume path (EndScript @0x1486bc),
 * so `resolveNet` releases them; the census drives them exactly like a motion park.
 *
 * Execution model (all re-read from this build's bytes):
 *  walk         cflScriptBase::ForwardCommand @0x2000d1: cursor(+4) += 8 + u8[cmd+2];
 *               BackwardCommand @0x2000e5; NextCommand @0x200b95 (skip counter
 *               [+0x6c] decrement @0x200ba0-bac; walk; op-2/op-26 lookahead calls
 *               ReturnFromBL @0x200bdc and re-reads the cursor — p5 @0x1d8025 shape).
 *  script obj   +4 cursor | +8 state(1 loaded,2 running) | +9 sticky (Push orr #1
 *               @0x2009d8) | +0xa pump (7; bit0 active, bit2 yield) | +0xb call
 *               flag | +0xc TF word (bit0 = TF @0x200462-76; Load presets 0x10
 *               @0x20096e; AutoBranch clears 0x10 @0x200aa6) | +0x10 file u16 |
 *               +0x12 u16 | +0x14 block id | +0x18 counter (UpdateCounter @0x2000b9)
 *               | +0x24 global var bank = this+0x108 u32[32] (cflScript ctor
 *               @0x13e576; corpus max slot idx 31 — measured over all 303,665
 *               commands) | +0x2c/+0x28/+0x30 per-control bank ptrs | +0x34
 *               stream base (commands at base+0xc) | +0x40 var-array bank
 *               (GetArrayPtr @0x20075c) | +0x4c block index (MapScriptMem @0x200615:
 *               {id,offset}×count, sorted @0x200570; SearchScriptNo @0x200081
 *               binary search) | +0x58 stack top | +0x5c file-u16 ptr | +0x64 bit0
 *               exec mode (SetMultiTickCommand @0x201414) | +0x6c skip counter
 *               (Pop @0x200126 +1) | +0x74 waiter head | +0x78 waiter tail |
 *               +0x7c local-frame stack top.
 *  controls     ChangeControl @0x200131 (control 0 = ids >= 1000, banks
 *               0x3c/0x48/0x54/0x62; control 1 = ids < 1000, banks
 *               0x38/0x44/0x50/0x60); SelectControl @0x200179: `id >= 1000 ? 0 : 1`
 *               — NO sign parameter (pack 5 had one — CORRECTED here).
 *               MapScriptToFile @0x200785: id < 1000 -> file 0 (@0x200790), else
 *               scan 12-byte {file,lo,hi} entries (u16 entry size @+4, count @+6
 *               — table at [this+0x44], chunk 1 databank head), miss -> -1.
 *               File f -> chunk f+1 (cflScript::LoadScriptFile @0x13e3f5 ->
 *               cResourceManager::LoadScript @0x1b7c5d; corpus-proven: every
 *               staged block's chunk == MapScriptToFile(id)+1, 39231/39231).
 *  stack node   Push @0x2009c5: new(0x1c); tSCP_STACK_ENTRY::Assign @0x200731
 *               copies [script+4..+0x1c] (cursor,state,sticky,pump,flag,TF word,
 *               file16,+0x12,block,counter) to node+0..0x14; node+0 = cursor arg
 *               (@0x2009e6), node+7 = flag arg (@0x2009e8 strb); node+0x18 = old
 *               top (@0x2009ec), [this+0x58] = node (@0x2009ee). Pop @0x20011d
 *               (null-safe, [+0x6c]++). ReturnFromBL @0x200adc: PopLocalVar; Pop;
 *               empty -> pump &= ~1 @0x200b86, return 0. Saved file16 (node+0xc)
 *               != [+0x10] -> control/file swap + vtable+0x14 LoadScriptFile
 *               @0x200b1c; restore = Assign @0x200b22 + file-bank sync @0x200b26;
 *               node flag byte @0xb != 0 -> pump &= ~4 (yield) @0x200b56;
 *               cursor < 0 -> pump &= ~1 @0x200b5e, return 1 (p5: TF isolation
 *               through the snapshot holds unchanged).
 *  call/jump    ScriptCall @0x2009f5: IsLoadedScript @0x2007ed; loaded ->
 *               SelectControl, Push([+4],1), [+0x10] = file-bank halfword,
 *               Load @0x20093d. Not loaded -> Push, SelectControl, vtable+0x14
 *               LoadScriptFile, Load. Load: state==0 / stream==0 / SearchScriptNo
 *               miss -> 0x100 (@0x200972); else PushLocalVar, cursor = block
 *               offset, block = id, state = 2, TF word = 0x10 (@0x20095a-70).
 *               ScriptAutoBranch @0x200a59: Push(cursor + 8 + fwd(cmd), flag 0);
 *               a miss leaves the node STALE and advances past op3 (cursor
 *               untouched, out=1, TF bit4 cleared @0x200aa0-b2 — p5's
 *               "15 corpus misses" behaviour identical). ScriptAutoJump
 *               @0x200979: SelectControl + Load; miss -> pump &= ~1 (terminate)
 *               @0x20099c-a2; always out=1.
 *  waiters      SetMultiTickCommand @0x201411: exec bit -> waiter Init + return;
 *               else chain (+0x74 head / +0x78 tail; installer cmd stored once);
 *               for a non-op-28 installer: cursor += 8 + fwd (@0x201452-4a),
 *               pump &= ~2 (@0x20145e) — 7 -> 5. Poll ScriptPlay::RunOneTickImpl
 *               @0x147d65: [eng+0x340] sametime flag -> lane @0x148338; AND over
 *               threadOps ([eng+0x33c] count, u32 slots at [eng+0x1c+4i] — cap
 *               (0x33c-0x1c)/4 = 200, @0x147dd4-80) through tbh @0x147dee
 *               (idx op-64, 184 slots; default @0x147fd2 = DONE; done-slot
 *               cleared; the net-family cases share [eng+0x36d] @0x147f62).
 *  pump         cflScript::Run @0x13e4d9: waiter poll first (RunOneTick vtable @
 *               0x1fff64; busy -> return 0x100; done -> delete, [+0x74] = 0);
 *               pump = 7 (@0x13e514); RunRunning @0x200e89 loop (vtable+8
 *               reserved / vtable+0x18 game; out != 0 -> NextCommand); finished
 *               (pump bit0 clear) -> cursor = -1 (@0x13e548), state = 1, return
 *               0x100; (pump&4) ? 0 : 0x1f21 (@0x13e556-60) — same sentinel as
 *               pack 5. Reserved router cflScript::RunRunningReserved @0x13e415
 *               (tbb @0x13e43a, live cases ONLY 14 @0x13e46c, 15 @0x13e48a,
 *               37 @0x13e4b6 PlayVib(1,u16@8,u16@a), 38 @0x13e458 PlayVib(0,0,0)).
 *  game band    RunRunningGame @0x14ba41: group flag [eng+0x18]; markers 104/105
 *               (@0x14ba60-66); in-group ops recorded via AddThreadFunc @0x148861
 *               (dedup, cap 200) then run SYNC; op105 installs the group waiter
 *               @0x14bb1c-3c then CloseThread @0x147c84; IsThisFuncForSameTimeFunc
 *               @0x148795 (bands {80,82} flag @0xb, {81,83} flag @0xd, {90} flag
 *               @0xc — the rsbs/adc + orr idiom READ WITH ITS NEXT TWO
 *               INSTRUCTIONS, trap #1: plain [flag==1] booleans);
 *               IsThisFuncForThread @0x1483d1 = byte[0x7b0960 + op - 64], parked
 *               iff the byte is 1 (re-read: the 184 table bytes are pure {0,1};
 *               81 ops park — round 2's "84 / 0x10-0x11 values" header was wrong,
 *               its own op-list is the 81; the frozen rows carry these bytes).
 *  operands     Game fetch stubs call GetScriptValue<char @0x1486d5 / short
 *               @0x1488ad / int @0x148971 with BYTE immediates (args at +8+imm).
 *               The gated strategies test @4 bit 0 with bank bit @5 bit 0
 *               (e.g. @0x148722/@0x148900). CORPUS-MEASURED: @5 == 0 for all
 *               303,665 commands; @4 bit 0 is NEVER set by a game-band op (the
 *               nonzero game gates are bits 1/6/7 on op203/206-210/212, which
 *               these paths ignore) — so every shipped game operand is a direct
 *               read; a gated game arg still resolves (bank[idx]) and is tested.
 *               Reserved handlers gate POSITIONALLY (@4 bit n — ScriptCompare
 *               @0x2003ec `asrs r4,r2`, IfRand @0x200c8a tests bit 1, NumericOper
 *               @0x20037e tests bit 2). Var-slot reads: char ldrb sxtb, short
 *               ldrh sxth, int ldr — 4-byte value slots, NO sign words (p5 had
 *               8-byte {v,s} pairs — corrected here: @0x148a0c ldr [bank, idx<<2]).
 */
import { parseRoP6Script, resolveRoP6Text } from './script.js';
import { rop6Opcode } from './opcodes.js';
import { createRoP6GameSwitch } from './save.js';
// [p6-AJ] AA-audio.md §6 handoff hunk (1): the sound-band emit carries the
// byte-derived ACTION so the loop's `audio.onSound` needs no raw bytes. audio.js
// imports only tables.js — no cycle back into vm.js.
import { rop6SoundActionFromBytes } from './audio.js';
// [p6-AS step 8] the script op -> network task map (net.js — imports only
// offline-server/tables/save, no cycle back into vm.js). Every net-park
// emit carries its task so the loop's net pump runs the exact exchange.
import { ROP6_SCRIPT_NET_TASKS } from './net.js';
import { applyRoP6Patch, resolveRoP6PatchPolicy } from './patches/policy.js';

function resolveVmPolicy(opts, gs) {
  if (opts?.patchPolicy) return opts.patchPolicy;
  if (typeof opts?.patchMode === 'string') return resolveRoP6PatchPolicy(opts);
  return gs?.patchPolicy ?? null;
}

const fail = (msg) => {
  throw new Error(`rop6-vm: ${msg}`);
};

/** Global var bank: 32 u32 slots at cflScript+0x108 (ctor @0x13e576; corpus max idx 31 — measured). */
export const ROP6_VM_GLOBAL_SLOTS = 32;
/** Local frame: 8 u32 slots + parent link @0x20 — PushLocalVar @0x2008ec new(0x24), zero 8 words, copy parent's 8. */
export const ROP6_VM_LOCAL_SLOTS = 8;
/** Thread-op list capacity: (0x33c-0x1c)/4 = 200 u32 slots (RunOneTickImpl @0x147dd4-80). */
export const ROP6_VM_THREAD_CAP = 200;
/** Sametime list capacity: (0x36c-0x344)/4 = 10 u32 slots (AddSameTimeFunc @0x148820-56). */
export const ROP6_VM_SAMETIME_CAP = 10;
/** Exec-lane scriptRun passes: shipped content needs exactly 1 (block 10 runs
 *  to its yield in one pass — waits publish without parking in execMode); past
 *  this the device would spin its Run loop forever, so the port refuses by
 *  name instead (exec-budget, seam). */
export const ROP6_VM_EXEC_BUDGET = 64;

/** Engine singleton fields (GetInstance @0x147c15; offsets re-read at the poll/record sites). */
export const ROP6_VM_ENG = Object.freeze({
  pending: 0x08,
  flags: 0x0c, // bit0 in-Run, bit2 busy, bit3 queue (p5 layout — same byte tests at the fire sites)
  stacked: 0x10,
  queue: 0x14,
  groupFlag: 0x18, // strb 1 @0x14bae8 (BeginThreadGroup 104); CloseThread @0x147c84
  threadOps: 0x1c, // str op @0x14ba8c — u32 slots, stride 4 (RunOneTick @0x147dd8)
  sametimeFlag: 0x340, // @0x14883c
  sametimeOps: 0x344, // @0x148856, stride 4
  sametimeCount: 0x36c, // @0x14882e ldrsb / @0x14885a strb
  threadCount: 0x33c, // @0x14ba9a str 1 / loop bound @0x147dca
  netFlag: 0x36d, // [eng+0x36d] — polled by every net-family park (@0x147f62, @0x147fc8)
});

/** Address map the tests re-check against the guest binary bytes. */
export const ROP6_VM_ADDR = Object.freeze({
  forwardCommand: 0x2000d1,
  backwardCommand: 0x2000e5,
  nextCommand: 0x200b95,
  setTf: 0x200039,
  push: 0x2009c5,
  pop: 0x20011d,
  assign: 0x200731,
  returnFromBL: 0x200adc,
  scriptCall: 0x2009f5,
  autoBranch: 0x200a59,
  autoJump: 0x200979,
  load: 0x20093d,
  loadScriptFile: 0x13e3f5,
  mapScriptToFile: 0x200785,
  searchScriptNo: 0x200081,
  mapScriptMem: 0x200615,
  selectControl: 0x200179,
  changeControl: 0x200131,
  isLoadedScript: 0x2007ed,
  pushLocalVar: 0x2008ed,
  popLocalVar: 0x200885,
  setMultiTickCommand: 0x201411,
  runRunning: 0x200e89,
  runRunningReserved: 0x13e415,
  runRunningReserved0: 0x201605,
  reservedTbh: 0x201622,
  routerTbb: 0x13e43a,
  runRunningGame: 0x14ba41,
  isThisFuncForThread: 0x1483d1,
  isThisFuncForSameTime: 0x148795,
  addThreadFunc: 0x148861,
  addSameTimeFunc: 0x148805,
  threadBitmap: 0x7b0960,
  setThreadFunc: 0x148b71,
  stage1Tbh: 0x148bca,
  stage2Table: 0x148e78,
  epilogue: 0x148ba9,
  runOneTickImpl: 0x147d65,
  pollTbh: 0x147dee,
  pollDefaultDone: 0x147fd3,
  scriptIf: 0x200bed,
  scriptIfCompare: 0x200da5,
  scriptIfElse: 0x200e59,
  scriptIfEnd: 0x200e45,
  scriptIfTrue: 0x200ce9,
  scriptIfRand: 0x200c81,
  scriptGoto: 0x200dc1,
  scriptCompare: 0x2003e9,
  compareTbb: 0x20043e,
  numericOperate: 0x200235,
  numericOperTable: 0x200244,
  scriptNumericOper: 0x200369,
  scriptNumericAssign: 0x2002fd,
  getScriptChar: 0x1486d5,
  getScriptShort: 0x1488ad,
  getScriptInt: 0x148971,
  playVib: 0x13d339,
  runEventScript: 0x17799d, // Event::RunEventScript(int,bool) — op211 fires constant 10
  setScriptOffset: 0x176461, // Event::SetScriptOffset(int,bool): [ev+4]=v, [ev+8]=lock
  checkEvent: 0x148451, // AND7 loop -> GetSwitchEvent @0x150a25 @0x148472
  checkCursor: 0x1483ed,
  checkUseCursor: 0x1484a9,
  getSwitchEvent: 0x150a25,
  setSwitchEvent: 0x150a09,
  getSwitchExtra: 0x150ad8, // (kind 0..2 bounds + per-kind count @0x150ab8, -1 out of range)
  setSwitchExtra: 0x1513e0,
  setSwitchClear: 0x1485a1,
});

/**
 * Ops the session refuses to execute. Every entry names the handler and its
 * dispatch/stage-2 case address from src/game/rop6/opcodes.js. A refusal is a
 * PARK BY NAME: the block stops with `state().refusal` set; `tick()` does NOT
 * throw. Rows absent from the corpus with an unproven body land here — the
 * census proves the shipped data reaches none of them.
 */
export const ROP6_VM_UNIMPLEMENTED = Object.freeze({
  // reserved band (p5-parity refusals; p6 RunRunningReserved_0 tbh @0x201622 case addrs in rows)
  18: 'InitVars', // ScriptInitValue @0x20018d loop; cnt 0 — body not ported this round
  19: 'CopyVars', // ScriptCopyValue @0x2001c5; cnt 0
  23: 'NumericOp', // direct NumericOperate @0x200235; cnt 0
  24: 'Wait', // cWaitCommand @0x20123d; cnt 0
  25: 'Wait', // cWaitCommand @0x20123d; cnt 0
  27: 'PopLocalHold', // @0x201bae; cnt 0
  28: 'BeginMTGroup', // cMultiTickCommandGroup @0x20159d; cnt 0 (installer-advance exemption @0x20144e reserved with it)
  29: 'ResumeBit', // @0x201c36; cnt 0
  30: 'SetField80', // @0x2019e2; cnt 0
  31: 'Fade', // cFadeCommand @0x2011e5; cnt 0
  32: 'Fade', // @0x2011e5; cnt 0
  33: 'Fade', // @0x2011e5; cnt 0
  34: 'Gfx7C', // @0x201c16; cnt 0
  40: 'ClearClipBox', // @0x201be0; cnt 0
  41: 'FillRect', // ScriptFillRect @0x2004e1; cnt 0 (reads @4 bits 0/1/2/3 positionally — not ported)
  43: 'TextOut', // ScriptTextOut @0x20081d; cnt 0
  44: 'SetCounter', // @0x201a36; cnt 0
  45: 'UpdateCounter', // UpdateCounter @0x2000b9; cnt 0
  46: 'GetGfxXY', // @0x2019f4; cnt 0
  47: 'CheckEvent', // blx [obj+0x10] vtable (REFUSED BY NAME @0x2016b0 — THUMB-indirect edge invisible offline) then ScriptIf
  51: 'StrDupVar', // @0x20174d fl_ZiAlloc; cnt 0
  52: 'FreeVar', // @0x201721; cnt 0
  53: 'ZiAllocVar', // @0x2016e3; cnt 0
  54: 'UNKNOWN_BLK54', // @0x201839; cnt 0
  55: 'MemCopy55', // blx ARM PLT @0x10e1d0 — PLT naming REFUSED (round-2 §7); cnt 0
  56: 'UNKNOWN_LD56', // blx ARM PLT @0x10e1b8 — REFUSED; cnt 0
  57: 'VarStore57', // @0x2019a7; cnt 0
  // game band (cnt 0 in the shipped corpus)
  155: 'SetCutIn', // p5-198 lane; cnt 0
  156: 'SetCutIn', // p5-197 lane; cnt 0
  185: 'SetFixedSpr', // cnt 0
  186: 'FreeFixedSpr', // cnt 0
  // [m2-p6-core-vm-save-timer] 202/205 (GetSwitchCharProfile), 214 (AddTimer)
  // and 215/216 (SetCheckPointTimer) now have live cases below — still
  // cnt 0 in the shipped corpus, but implemented, not refused.
  // [p6-AO r10p2] T renumber: 226 (minigame Create @0x1f6268), 236 (dead slot),
  // 237 (LoadPreSprite), 238 (ShowSubField), 239 (ShowSubFieldZero), 240 (Run),
  // 241-245 (dead slots), 246-250 (costume) all have live cases above — the
  // O-numbered refusals that shadowed them are deleted, not moved.
});

/** Wait kinds this session can park on, with their release verbs (poll cases from the tbh @0x147dee). */
export const ROP6_VM_WAITS = Object.freeze({
  text: 'advanceText', // op64 PrintTextStart — poll bl @0x160e44 @0x14809a
  printpopup: 'resolvePrintPopup', // op68 — [obj+6]^1 @0x14808a
  mono: 'resolveMono', // ops69/70/71 SetMono — bl @0x160fa0 @0x147ff4
  clear: 'resolveNet', // ops79/197 SetSwitchClear — netFlag [eng+0x36d] @0x147f5e (LOCAL: chapter-clear @0x1485a1 + engine-resume release)
  field: 'resolveField', // ops80-83 SetEvent_FieldMove — bl @0x1af298 @0x148324 (cSlm)
  fieldzoom: 'resolveField', // op85 — bl @0x1af0b0 @0x148316
  camera: 'resolveCamera', // ops86/87 CameraFocus — bl @0x1aef68/@0x1aefa8 @0x148308/@0x1482ec
  flashlightcam: 'resolveField', // op90 FlashLightMove — bl @0x1af050-lane @0x1482fa
  camera2: 'resolveCamera', // ops91/92 ComboIn/Out — @0x1482ec/@0x1482de
  choice: 'answerChoice', // op103 ShowSelect — [form+0x30]^1 @0x1482ce (driver composite; the player lane is releaseChoiceRow + choiceTalkBackEnd)
  itempop: 'closePopup', // ops107/108 InsertItem+StartPop — form-15 walk @0x148298
  delay: null, // ops120/121 — poll bl @0x15f94c @0x14827c (tick-driven countdown)
  obj: 'resolveObj', // ops122-124 ChangeObjectMotion — bl @0x1aefe8 @0x14826e
  // The two verdicts stay `null` here — THIS is the tripwire the census reads: a
  // null means driveBlock/driveRoute never auto-resolve them (trap #4). The player
  // lane's release verbs (resolveQte/resolveMinigame) exist as session
  // METHODS (see the returned object + R-verdict.md §4 handoff hunk (1)); they fire
  // the RunEventScript the earned verdict arms and release the park, but the census
  // does not wire them. rop6-vm.test.js pins BOTH halves: the methods exist AND the
  // census table keeps them null.
  // [p6-AS step 5] H-BB3: NO `talent` entry — the kind is RETIRED (the five
  // talent ops park 'talk' motion now; BB-belts.md §1 + own poll-entry reads
  // idx78/87/88/89/90 = 0x232/0x232/0x232/0x21b/0x207). The modeless answer
  // fire still rides session.resolveTalent (QuitSelectState @0x15bc9c shape),
  // which is a fire verb, not a wait release — nothing arms its busy slot.
  qte: null, // ops135-141 — bl @0x1a9b34^1 @0x148260 (player resolveQte; NEVER auto-resolved)
  talk: 'resolveTalk', // ops142/145-157 (EventTalk channels + the talent motion parks) — bl @0x1608c0(ch) @0x1481e4-250 / ProcessStart @0x15a68c @0x148252
  fadestate: 'resolveFade', // ops158/159/161/162 SetFadeState — bl @0x1608c0(ch) @0x1481ce
  effect: 'resolveEffect', // ops163/164/169 PlayEffect_* — @0x1481b4/@0x148186/@0x14812e
  cover: 'resolveCover', // ops167/168 CoverIn/Out — @0x148156 (GameEffectObj_Cover state)
  effwait: 'resolveEffWait', // op188 (park byte 1) — T poll @0x19872c -> ProcEffSprDelay @0x1b0e4c (O: bl @0x15ff2c @0x148062)
  staff: 'resolveStaff', // op189 StartStaff — bl @0x163524 @0x148054
  cutin: 'resolveCutIn', // ops190/191 ShowCutIn — bl @0x15f9a8 @0x148070
  network: 'resolveNet', // ops114/116 Save+StartScriptNetwork, 198 Run — [eng+0x36d] + pending-request @0x147fb8-012 (LOCAL: EndScript @0x1486bc sets the byte; round-4 gate)
  minigame: null, // ops225-233 Create parks (T poll IsComplete per panel @0x1984a2; player resolveMinigame; NEVER auto-resolved)
  flashlight: 'resolveFlashLight', // op235 (was O232) — T poll ProcEvent_FlashLight @0x204e48
  goal: 'resolveGoal', // ops220/221/223 — form-6 walk @0x148012 (banner/map-mission)
  costume: 'resolveNet', // ops246-250 (T: 246/247/248 task 16, 249/250 task 17) — netFlag (LOCAL: EndScript sets the byte; round-4 gate)
});

/**
 * Census policy classes. 'tap' = a player-equivalent press the harness may make
 * (text advance, popup close, choice row 0 — no verdict is won); 'motion' = a
 * host-side effect that completes without player skill (the harness drives it
 * via the release verb) — INCLUDING the net-family parks (network/clear/costume),
 * which the round-4 whole-segment gate proved are NOT network-bound: the engine
 * releases every one of them through its own resume path (GameScript::EndScript
 * @0x1486bc writes strb.w 1,[r0,#0x36d]), so the harness may and does drive them;
 * 'verdict' = something the PLAYER must earn — neither the interpreter nor the
 * census ever resolves it (trap #4).
 */
export const ROP6_VM_SEAM_KINDS = Object.freeze({
  tap: ['text', 'printpopup', 'itempop', 'choice'],
  motion: ['mono', 'field', 'fieldzoom', 'camera', 'camera2', 'flashlightcam', 'obj', 'fadestate', 'effect', 'cover', 'effwait', 'staff', 'cutin', 'talk', 'goal', 'flashlight', 'delay', 'network', 'clear', 'costume'],
  verdict: ['qte', 'minigame'], // [p6-AS step 5] H-BB3: 'talent' retired — the five talent ops park 'talk' motion (ProcessStart +0x274>4 @0x15a68c); answers fire modelessly via resolveTalent
});

/** The three net-family parks that [eng+0x36d] gates (all released by resolveNet). */
export const ROP6_VM_NET_PARK_KINDS = Object.freeze(['network', 'clear', 'costume']);

/**
 * [p6-AC] The two VERDICT release verbs — PLAYER-lane methods, deliberately
 * NOT wired into ROP6_VM_WAITS (the census table keeps qte/minigame null:
 * that null + the fixture's parked roots are the trap-#4 tripwire). Each fires
 * the model's script through the RunEventScript(id, 0) lane (@0x17799c arg2=0 ->
 * the band add @0x177990) and releases the whole kind (the engine destroys the
 * owner: QTE dtor leg @0x1a9bd8, the panel closing after OnDraw). Verdict byte
 * values are MiniGame_QTE+0xc (@0x1a9ed8): 1 win, 2 lose.
 * [p6-AS step 5] H-BB3: NO talent entry — talent answers fire modelessly
 * (QuitSelectState @0x15bc9c shape) through the session resolveTalent METHOD
 * (kept, below), which is a fire verb, not a verdict release: no wait kind
 * arms behind it, so it belongs to no release table.
 */
export const ROP6_VM_VERDICT_RELEASES = Object.freeze({
  qte: 'resolveQte', // (verdict in {1,2}, scp) — scp = spec.win/spec.lose, -1 = none (@0x1a9bca leg)
  minigame: 'resolveMinigame', // (scp) — scp = the pending slot the game armed, -1 = none
});

/** [P6-C03] EventSelect::ChangeAnsMot's two tail sounds (PlayUISoundFx @0x18e774): the highlight
 *  leg's "select_first_select" (string @0x85a064, b.w @0x1b5838) and the confirm leg's
 *  "select_second_select" (@0x85a078, b.w @0x1b58b2). Carried as `sfx` on the select-highlight /
 *  select-confirm events; the host plays them (P6-B009). */
export const ROP6_VM_SELECT_SFX = Object.freeze({ highlight: 'select_first_select', confirm: 'select_second_select' });
export const ROP6_VM_QTE_WIN = 1; // +0xc = 1 -> [QTE+4] (@0x1a9bcc-@0x1a9bd4)
export const ROP6_VM_QTE_LOSE = 2; // +0xc = 2 -> [QTE+8] (@0x1a9bea-@0x1a9bee)
// [p6-AS step 7] H-CH2: the merge-fail popup text = SET_07 row 13
// (`ldr r1,[r3,#0x34]` @0x159aa2 off the [Xls+0x18] row base = byte 0x34,
// row 0x34/4 — the InvenGame::AddItem rc -1 leg @0x159a98-0xb6).
export const ROP6_MERGE_FAIL_ROW = 13;

// tiny int helpers (exact ARM semantics)
const s8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
const u32 = (v) => v >>> 0;
const i32 = (v) => v | 0;

/**
 * NumericOperate sub-op table, @T 0x29c484 / @O 0x200234 (tbb idx = subop-1,
 * `cmp #0x26; bhi -> NO WRITE` for unknowns). Sub-ops 4/33 divide via signed
 * `__aeabi_idiv` (@T 0x80cab8 / @O 0x770818): sub-op 33 forces divisor 1 when
 * B==0 (@T 0x29c544 / @O 0x2002ee -> signed quotient A), whereas sub-op 4 writes
 * 1 to `*out` then branches into `__aeabi_idiv` where `@O 0x7708e0` is the
 * nonzero quotient tail (`bx lr`) and B==0 branches to `@O 0x7708e4` (`@T 0x80cb84`,
 * saturating 0 / INT_MAX / INT_MIN and calling `__aeabi_idiv0`; kept B==0 -> A as
 * zero shipped op 20 divides). Mod 14/38 forces divisor 1 on B==0 (@T 0x29c534).
 * Shifts are register shifts (lsls.w/asrs.w: count = low byte, >= 32 -> 0 / sign fill).
 */
const armShl = (A, B) => {
  const n = i32(B) & 255;
  return n >= 32 ? 0 : i32(A) << n;
};
const armShr = (A, B) => {
  const n = i32(B) & 255;
  if (n >= 32) return i32(A) < 0 ? -1 : 0;
  return i32(A) >> n;
};
const NUMERIC_OP_TABLE = Object.freeze({
  1: (a, b) => i32(a + b),
  30: (a, b) => i32(a + b),
  2: (a, b) => i32(a - b),
  31: (a, b) => i32(a - b),
  3: (a, b) => Math.imul(a, b),
  32: (a, b) => Math.imul(a, b),
  4: (a, b) => (b === 0 ? i32(a) : i32(a / b | 0)), // SIGNED __aeabi_idiv (@T 0x80cab8 / @O 0x770818; B==0 div0 trap @0x7708e4, 0 shipped divides)
  5: (a, b) => i32(a & b),
  34: (a, b) => i32(a & b),
  6: (a, b) => i32(a | b),
  35: (a, b) => i32(a | b),
  7: (a) => i32(~a), // @0x2002de mvns
  8: (a, b) => i32(a ^ b),
  9: (a, b) => (a !== 0 && b !== 0 ? 1 : 0), // @0x2002a8
  10: (a, b) => ((a | b) !== 0 ? 1 : 0), // @0x2002d2
  11: (_a, b) => (b === 0 ? 1 : 0), // @0x2002c6 rsbs/lo idiom
  12: (a, b) => armShl(a, b),
  36: (a, b) => armShl(a, b),
  13: (a, b) => armShr(a, b),
  37: (a, b) => armShr(a, b),
  14: (a, b) => (b === 0 ? 0 : i32(a % b)), // divisor forced 1 (@0x2002e4-ec)
  38: (a, b) => (b === 0 ? 0 : i32(a % b)),
  33: (a, b) => (b === 0 ? a : i32(a / b | 0)), // SIGNED __aeabi_idiv (@T 0x29c544 / @O 0x2002ee; B==0 -> divisor 1 -> A)
  39: (_a, b) => b, // @0x2002bc
});
const numericOperate = (op, a, b) => {
  const fn = Object.hasOwn(NUMERIC_OP_TABLE, op) ? NUMERIC_OP_TABLE[op] : null;
  return fn ? fn(i32(a), i32(b)) : null; // p6: dest UNCHANGED (tbb default @0x20027a pops)
};

/**
 * ScriptCompare predicate table, @T 0x29c638 (tbb @0x29c68e, idx = op-5,
 * `cmp #0x14; bhi -> TF=0`). `subs r3, r5, r1` computes wrapped i32 `(A - B) | 0`:
 * ops 20-25 test `r3` against 0 (preserving 32-bit subtraction wrap), and ops
 * 5/6/8/12/13 test `r3 !== 0` (`cbnz r3` @0x29c6b0, incl. sign bit 0x80000000).
 */
const compareOp = (op, a, b) => {
  const A = i32(a);
  const B = i32(b);
  switch (op) {
    case 5: return (A & B) !== 0;
    case 6: return (A | B) !== 0;
    case 8: return (A ^ B) !== 0;
    case 9: return A !== 0 && B !== 0;
    case 10: return (A | B) !== 0;
    case 11: return B === 0;
    case 12: return armShl(A, B) !== 0;
    case 13: return armShr(A, B) !== 0;
    case 20: return i32(A - B) > 0;
    case 21: return i32(A - B) >= 0;
    case 22: return i32(A - B) === 0;
    case 23: return i32(A - B) <= 0;
    case 24: return i32(A - B) < 0;
    case 25: return i32(A - B) !== 0;
    default: return false;
  }
};

export const rop6NumericOperate = numericOperate;
export const rop6CompareOp = compareOp;

// park-op -> wait kind (park bytes from the theater rows @0x85954c, ops 64..250; kind
// from the RunOneTickImpl tbh @0x19849e case + the bl'ed proc). 139 is sync (park
// bit 0). [p6-AO r10p2] renumbered to the theater dispatch: minigame 225-233,
// flashlight 232->235, costume 246/247->246-250. (Pre-renumber O cites kept on the
// EQUAL rows' behavior comments elsewhere in this file.)
const PARK_KIND = Object.freeze({
  64: 'text', 68: 'printpopup', 69: 'mono', 70: 'mono', 71: 'mono',
  79: 'clear', 80: 'field', 81: 'field', 82: 'field', 83: 'field',
  85: 'fieldzoom', 86: 'camera', 87: 'camera', 90: 'flashlightcam', 91: 'camera2', 92: 'camera2',
  103: 'choice', 107: 'itempop', 108: 'itempop', 114: 'network', 116: 'network',
  120: 'delay', 121: 'delay', 122: 'obj', 123: 'obj', 124: 'obj',
  135: 'qte', 136: 'qte', 137: 'qte', 138: 'qte', 140: 'qte', 141: 'qte',
  // [p6-BB] H-BB3: talent script-parks are MOTION (ProcessStart +0x274>4 @0x15a68c
  // via poll @0x148252/@0x148224/@0x1481fc — panel/animation state, never the answer
  // byte +0x275). Verdicts fire modelessly (QuitSelectState @0x15bc9c). See BB Section 2.
  142: 'talk', 145: 'talk', 146: 'talk', 147: 'talk', 148: 'talk', 149: 'talk', 150: 'talk',
  151: 'talk', 152: 'talk', 153: 'talk', 154: 'talk',
  157: 'talk', 158: 'fadestate', 159: 'fadestate', 160: 'fadestate', 161: 'fadestate', 162: 'fadestate',
  163: 'effect', 164: 'effect', 167: 'cover', 168: 'cover', 169: 'effect',
  171: 'effect', 173: 'effect', 175: 'effect', 176: 'effect',
  188: 'effwait', 189: 'staff', 190: 'cutin', 191: 'cutin', 197: 'clear', 198: 'network',
  220: 'goal', 221: 'goal', 223: 'goal', 225: 'minigame', 226: 'minigame', 227: 'minigame',
  228: 'minigame', 229: 'minigame', 230: 'minigame', 231: 'minigame', 232: 'minigame',
  233: 'minigame', 235: 'flashlight',
  246: 'costume', 247: 'costume', 248: 'costume', 249: 'costume', 250: 'costume',
});

// [p6-AO r10p2] theater-side StartScriptNetwork task per costume op (the task is a
// CONSTANT per H2: movs r1,#0x10 in ChangeScriptCos @0x198d6e and the T248 H2
// @0x19a814; movs r1,#0x11 in the T249 case @0x19951e and the T250 H2 @0x19a79c).
// This mirrors net.js ROP6_SCRIPT_NET_TASKS for ops 246..250 (EA owns that file;
// handoff hunk re-keys it to these same values) so the emits below stay correct
// whether or not EA's re-key has landed yet.
export const ROP6_COSTUME_NET_TASK = Object.freeze({ 246: 16, 247: 16, 248: 16, 249: 17, 250: 17 });

/**
 * Host query seam: singleton state the scripts read that the VM must not
 * invent. Defaults answer the documented FRESH state where the bytes pin it
 * (cursor: @0x1483ec with fresh [gs+0x29]/[gs+0x2a] = 0 -> checkCursor(x>=0)=0,
 * checkCursor(-1)=1; checkUseCursor @0x1484a8 -> 1 "no cursor consumed")
 * and otherwise park
 * `query:<name>` by name — never throw. get/setSwitchEvent default to the
 * save.js GameSwitch model (MSB-first bit math, round 2), and so does
 * getSwitchExtra(kind, id, counts) [P6-C11]: the live 2-bit Extra pools
 * (GetSwitchExtra THEATER @0x1a1850), 0 when fresh, -1 only out of range.
 */
export const ROP6_VM_GAME_QUERIES = Object.freeze([
  'getSwitchEvent', 'setSwitchEvent', // op203 AND7 / op195 — save.js GameSwitch
  'getSwitchExtra', 'setSwitchExtra', // op210 / ops111/112 (@0x150ad8 / @0x1513e0)
  'checkCursor', // ops206/207/208 (@0x1483ed)
  'checkPassChar', 'passCharTable', // [p6-HT] op208's 2nd leg (T @0x198b50) / op194's SET_13 adapter (T @0x1a15a8)
  'checkUseCursor', // op211 (@0x1484a8)
  'isHaveItemIdx', // op209 (@0x14de70)
  'getChallengeGrade', 'addChallengeCnt', // op212 / op199 (@0x150d3c / @0x151194)
  'setHintShow', 'getShowGoal', 'setShowGoal', 'getGoalIdx', // op224 / ops220/221/223 lanes
  'goalTypeOf', // [p6-AS] ops220/223: GetGoalType(idx) via the host's SET_16 (byte@+4 @0x152bd0); absent -> null legs
  'getSwitchCharProfile', 'setSwitchCharProfile', // ops202/205 / op106 (@0x151a74/@0x151aa0)
  'charLink', // [p6-AO round 10] op106's char leg: the host's SET_14 {count,stride,rows} (s16 row+0 @0x151b06); absent -> the profile write still lands, the link skips
  'getEpiState', 'setSwitchSummary', 'setSwitchPassChar', // op204 / op200 / op194
  'setSwitchObjDoorOpen', 'getSwitchObjDoorOpen', 'setSwitchObjMotion', 'getSwitchObjMotion', // op126 / ops122-124 object switches (@T 0x1a45c8/@T 0x1a4600)
  'setSwitchObjOnAndMotion', 'getObjOnBit', 'setObjShowBit', 'setCurMap', // ops122/124 (@T 0x198218) / op123 inline bit leg (@T 0x19b83c)
  'insertItem', 'removeItemIdx', 'useSpecificItem', // ops108/109 / op110 / op234 (was O231)
  'removeSlotIdx', 'itemGotCount', 'slotIdxByItemIdx', 'setItemUseFlag', // [p6-AS step 7] H-CH1/2/3 (@0x14d978/@0x14de54/@0x14de8c/@0x15e44c)
  'initItemCursor', 'itemCursorState', // [p6-AS step 7] H-CG1/H-CH3 (@0x14d9d4; the [0x28]/[0x29]/[0x2a]/[0x2b] read)
  'getCosBuyState', // T249/T250 send gates (stubbed always-2 @0x1a2e44; the 2-bit pool is unread on device)
  'getCosData', 'getRealCosDataForNetwork', 'setCosData', 'returnScriptCosData', // T246 gate / T248 h,b (@0x1a2c40 / @0x1a2cbc, story O-legs) + ChangeScriptCos writes (@T 0x198d08/@T 0x198d18) / ReturnScriptCosData (@T 0x1a2f0c)
]);

const freshGameState = () => ({
  checkCursor: (arg) => (arg === -1 ? 1 : 0), // @0x1483ec with fresh cursor bytes
  checkUseCursor: () => 1, // @0x1484b2: cursor char -1/0 state 0 -> consumed=1, no fire
  // [P6-C11] no getSwitchExtra stub: the session installs the GameSwitch fallback after
  // the gsState merge (the old () => -1 hid every acquired Extra from op210).
});

/**
 * Create a pure cflScript session. `chunks` maps chunk index ->
 * `{ stream, bank }` (the decodeRoP6File shape). `gameState` overrides the
 * ROP6_VM_GAME_QUERIES seam; `gs` supplies the flag store (default: a fresh
 * save.js GameSwitch); `rng` (u32 ->) feeds IfRand/RandN — a PINNED constant
 * rng is replaced by an LCG (trap #5: ops 14/15 never occur in the shipped
 * corpus, but a frozen draw must not pin a band either).
 */
export function rop6ChunksFromDecode(decoded) {
  const m = new Map();
  for (const c of decoded.chunks) {
    if (c.index === 0) continue;
    m.set(c.index, { stream: c.stream, bank: c.hdrA - 8 });
  }
  return m;
}

/** Deterministic LCG (Numerical-Recipes multiplier — same family p5's census used). */
export function rop6MakeLcg(seed = 0x2f6e2b1) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
}


const opName = (op) => rop6Opcode(op).n ?? `op${op}`;
const cmdU8 = (cmd, off) => cmd.bytes[cmd.at + off];
const cmdU16 = (cmd, off) => cmd.bytes[cmd.at + off] | (cmd.bytes[cmd.at + off + 1] << 8);
const cmdU32 = (cmd, off) => u32(
  cmd.bytes[cmd.at + off] | (cmd.bytes[cmd.at + off + 1] << 8)
  | (cmd.bytes[cmd.at + off + 2] << 16) | (cmd.bytes[cmd.at + off + 3] << 24),
);
const bankBit = (cmd, bit) => ((cmdU8(cmd, 5) >> bit) & 1) ? 1 : 0;

function rop6HandleNoOp() {}

function rop6HandlePrintTextStart(ctx, cmd) { // PrintTextStart @0x14a4c8 g2 -> @0x163d5c. INHERITED p5 op65 @0x110cd7
  // (exact join). p6 operands (u16@8 speaker, u16@10 voice, u32@12 text —
  // NO sound leg: p6 fwd=8 carries exactly 3 args; p5's voice-sound leg
  // split into ops 93..99). Trap #1: the @0x14a4ec `adds r3,r1,#1 / beq`
  // leg == [speaker != -1] gating the [+0x1a] clear — modelled.
  const speaker = s16(cmdU16(cmd, 8));
  const voice = s16(cmdU16(cmd, 10));
  if (speaker !== -1) ctx.ev.stores.obj1a = 0; // @0x14a4f2 strb 0,[obj+0x1a]
  const text = ctx.textAt(cmd, 12);
  if (text === null) return;
  ctx.ev.print.prevNameId = ctx.ev.print.nameId;
  ctx.ev.print.nameId = speaker;
  ctx.ev.print.text = text;
  ctx.ev.print.voice = voice;
  ctx.ev.print.typing = true;
  ctx.ev.print.ack = false;
  // [p6-AS step 6] H-CB3: native AddLog drops null/empty text (ldrb @0x0;
  // cbnz @0x15d16c-72 — the port's null leg already returns above; the
  // empty leg is latent — 0 corpus instances). The drop covers the PUSH
  // only (the print/park still run). No color: the lead id
  // (EventChar+0x32c) is unmodelled, so backlog.js derives via leadId
  // (default -1 -> OTHER @0x161432).
  // [p6-TXT] F03/backlog colour: PrintTextStart (theater @0x1b4e60) reads
  // s16 [GameSwitch+0x330] (`ldrsh r2,[r3,#0x330]` @0x1b4e98 through
  // Singleton<GameSwitch>::_pInstance @0xa06840 = defGs.headSlot, op193's
  // target) -> CheckSameCharacter @0x1b233c (bl @0x1b4e9c: -1 never
  // matches, else a%100 == b%100) ? 0xff94b8c0 : 0xff627fa2 (@0x1b4eaa-c4),
  // stored into the log entry at AddLog time.
  const leadTxt = ctx.defGs.headSlot | 0;
  const sameTxt = speaker !== -1 && leadTxt !== -1 && (speaker % 100) === (leadTxt % 100);
  if (text !== '') ctx.ev.backlog.push({ speaker, voice, text, color: sameTxt ? 0xff94b8c0 : 0xff627fa2 });
  ctx.emit({ k: 'print', speaker, voice, text, skip: ctx.ev.skip === true }); // [p6-AU] the voice leg is skipped while ev.skip (@T 0x1b4f2a) ([p6-INT6] merge: TXT color push + aua skip emit)
  ctx.armPark(cmd, 'text'); // parks: bit @0x7b0960+0 = 1
}

function rop6HandlePrintInputType(ctx, cmd) { // INHERITED p5 op67 SetPrintInputType @0x110d91 (exact join; callee @0x160ed0)
  const a = s8(cmdU8(cmd, 8));
  const b = cmdU8(cmd, 9);
  ctx.ev.print.inputMode = a;
  ctx.ev.print.autoTimer = a === 0 ? b : 0;
  ctx.emit({ k: 'print-input', a, b });
}

function rop6HandlePrintInputDefault(ctx) { // DERIVED @0x14a504: SetPrintInputType(1,0) — p5 op68 lane (name join)
  ctx.ev.print.inputMode = 1;
  ctx.ev.print.autoTimer = 0;
  ctx.emit({ k: 'print-input', a: 1, b: 0 });
}

function rop6HandlePrintWindowHide(ctx) { // DERIVED @0x14a224: ShowPrintWindow(obj,0) — p5 op69 lane (name join): hide+reset
  ctx.ev.print.text = null;
  ctx.ev.print.nameId = -1;
  ctx.ev.print.typing = false;
  ctx.emit({ k: 'print-window', show: 0 });
}

/** [P6-G21] Waits that keep the print lane owned by live dialogue. */
const ROP6_PRINT_DIALOGUE_WAITS = Object.freeze(['text', 'talk', 'printpopup', 'mono']);

/**
 * [P6-G21] Stale field-inspection fix: op69 is the only scripted print-window
 * hide, so a finished inspection left `ev.print.text` on screen through idle
 * field and Pause-menu close. The host loop calls this when execution settles
 * to done / a non-dialogue mode closes; it hides the line exactly like op69
 * (`rop6HandlePrintWindowHide`) only when no dialogue wait owns the lane and
 * the backlog/popup overlays are closed. Explicit op69 behaviour is unchanged.
 * @param {any} ev
 * @param {string[]} activeWaits
 * @param {(e: any) => void} emit
 * @returns {boolean}
 */
function clearRop6IdlePrint(ev, activeWaits, emit) {
  if (!ev.print.text || ev.print.popup || ev.backlogOpen) return false;
  if ((activeWaits || []).some((k) => ROP6_PRINT_DIALOGUE_WAITS.includes(k))) return false;
  ev.print.text = null;
  ev.print.nameId = -1;
  ev.print.typing = false;
  ev.print.ack = false;
  emit({ k: 'print-window', show: 0 });
  return true;
}

function rop6HandleTextPopup(ctx, cmd) { // SetTextPopup @0x14a1fc -> @0x15f328 (text bank+u32@8); parks [obj+6]^1 @0x14808a
  // [p6-AS step 6] H-CA2 (re-derived: the ONLY script op whose legs
  // call ShowPopup_* — the 47-caller census @0x18f980 confirms the
  // loop consumer is @0x15f344 alone, the other 46 are UI/NetCB/menu).
  // @0x15f328 arms strb 1,[this,#6] (@0x15f332) then ShowPopup_OnlyText
  // (text, NULL, s0, b0, this, PopCloseCB) @0x15f344 — kind 'only',
  // short 0, hideCancel false (the X shows iff bool==0 @0x18e70a).
  // The emit carries the showRoP6Popup opts; the script suspends on
  // the 'printpopup' park and resumes ONLY on the host's close pair
  // (resolvePrintPopup(confirm, pressed) — the [0x220]/[0x224] pair
  // @0x18e7ce-@0x18e7ec: bool [0x1f1] then s8 [0x1f0]).
  const text = ctx.textAt(cmd, 8);
  if (text === null) return;
  ctx.ev.print.popup = true;
  ctx.ev.print.popupText = text;
  ctx.emit({ k: 'print-popup', text, popup: { kind: 'only', title: null, short: 0, hideCancel: false } });
  ctx.armPark(cmd, 'printpopup');
}

function rop6HandleMonoShow(ctx, cmd) { // SetMono @0x14a484/@0x14a43a/@0x14b7a8 -> @0x1639c4 / @T 0x1b4ac8
  // [p6-AS step 6] H-CF1 + @T 0x1999ce-0x199a18 -> EventTalkMono::SetMono @T 0x1b4ac8:
  // op69 -> win 0, op70 -> win 1, op71 -> win 2 with BOTH strings (cmd+8 and cmd+20;
  // the int getter's direct leg aligns imm 0xe down to 0xc — bic #3 @0x1990c4 — so opcodes.js
  // records the EFFECTIVE u32@20, corpus-proven 54/54).
  const monoText = ctx.textAt(cmd, 8);
  if (monoText === null) return;
  const win = cmd.op === 71 ? 2 : cmd.op === 70 ? 1 : 0;
  const monoText2 = cmd.op === 71 ? ctx.textAt(cmd, 20) : null;
  if (cmd.op === 71 && monoText2 === null) return;
  const ev = {
    k: 'mono-show',
    win,
    text: monoText,
    params: ctx.cmdArgsOut(cmd).slice(1),
    ...(cmd.op === 71 ? { monoText2, lines: [monoText, monoText2] } : {}),
  };
  ctx.emit(ev);
  // [p6-AS step 6] H-CB3: mono lines log too (speaker -1, voice -1,
  // title color 0xff94b8c0; empty/null dropped like op64).
  if (monoText) ctx.ev.backlog.push({ speaker: -1, voice: -1, text: monoText, color: 0xff94b8c0 });
  if (monoText2) ctx.ev.backlog.push({ speaker: -1, voice: -1, text: monoText2, color: 0xff94b8c0 });
  ctx.armPark(cmd, 'mono');
}

function rop6HandlePrintAlign(ctx, cmd) { // DERIVED @0x14a558 -> ConvertAlignTypeForEvt @0x160a74: print align lane (p5 64)
  ctx.ev.print.align = s16(cmdU16(cmd, 8));
  ctx.emit({ k: 'print-align', align: ctx.ev.print.align });
}

function rop6HandleStoreObj1a(ctx, cmd) { // DERIVED @0x14a530: [obj+0x1a] = u8@8 (owner singleton REFUSED round-2 §5)
  ctx.ev.stores.obj1a = cmdU8(cmd, 8);
  ctx.emit({ k: 'store', to: 'obj+0x1a @0x93fb9a-slot(refused owner)', v: s8(cmdU8(cmd, 8)) });
}

function rop6HandleChangeMap(ctx, cmd) { // CloseBackLog @0x14a40c: SetSkip(0)+CloseBackLogAndPrintWindow+ChangeMap(sxth@8,-1) (p5 75 lane)
  ctx.ev.skip = false;
  ctx.ev.backlog.length = 0; // [p6-AS step 6] H-CB2: CloseBackLogAndPrintWindow @0x163e88 -> BackLogDataManager::Reset @0x15d1f8 (the b.w @0x163e94) — unconditional
  ctx.ev.backlogOpen = false;
  ctx.ingame.arm = 1; // [p6-AJ] IngameEvent::ChangeMap @0x15f2f8 `movs r4,#1; strb r4,[r0,#4]` @0x15f30a-0c — UNCONDITIONAL (the it-ne/movs pair @0x15f2fc-@0x15f2fe builds the map/sub coalescing flag r3, read with its legs per trap #1; it gates ONLY the Map+8/+0xc stores at the @0x15f30e cbz — the arm always lands)
  ctx.emit({ k: 'map', name: opName(cmd.op), args: ctx.cmdArgsOut(cmd), arm: ctx.ingame.arm });
}

function rop6HandleChangeMapOffset(ctx, cmd) { // @0x14a3d0: SetSkip(0), CloseBackLog, SetScriptOffset(u32@12,1), ChangeMap(u32@8,-1) (p5 76 def-offset lane)
  ctx.ev.skip = false;
  ctx.ev.backlog.length = 0; // [p6-AS step 6] H-CB2: CloseBackLogAndPrintWindow @0x163e88 -> BackLogDataManager::Reset @0x15d1f8 (the b.w @0x163e94) — unconditional
  ctx.ev.backlogOpen = false;
  ctx.setDefOffset(i32(cmdU32(cmd, 12)), true); // @0x14a3f8 bl #0x176460 (r2=#1 @0x14a3f0)
  ctx.ingame.arm = 1; // then ChangeMap @0x14a404 bl #0x15f2f8 -> the arm byte above
  ctx.emit({ k: 'map', name: opName(cmd.op), args: ctx.cmdArgsOut(cmd), defOffset: ctx.gstate.defOffset, locked: ctx.gstate.defLocked, arm: ctx.ingame.arm });
}

function rop6HandleSetDefOffset(ctx, cmd) { // @0x14a382 -> Event::SetScriptOffset(u32@8, 0) @0x176461 (RAW write; p5 78 lane)
  ctx.setDefOffset(i32(cmdU32(cmd, 8)), false);
  ctx.emit({ k: 'def-offset', offset: ctx.gstate.defOffset, locked: ctx.gstate.defLocked });
}

function rop6HandleExitEvent(ctx, cmd) { // ExitEvent lanes @0x14a35a/@0x14a342 (@0x14a32a)
  const { op } = cmd;
  ctx.ev.skip = false; // SetSkip(0) in every arm
  // [p6-AJ] IngameEvent::ExitEvent(a) @0x15f324 `strb r1,[r0,#4]; bx lr`:
  // op76 -> 4 (@0x14a378 movs r1,#4), op77 -> 2 (@0x14a350), op78 -> 3
  // (@0x14a338). Proc @0x1650ec's tbb @0x1650f0 {1d,17,11,0b,03} maps the
  // byte {0 -> SetIngameState(0) @0x16512e, 1 -> 6 @0x16511e, 2 -> 7
  // @0x165112 (`movs r1,#7` @0x165116), 3 -> 9 @0x165106 (`movs r1,#9`
  // @0x16510a), 4 -> 8 @0x1650f6} ([p6-AS] H-AQ1: AJ had 2/3 transposed)
  // and ALWAYS clears it
  // @0x165100-02 (`strb 0,[r4,#4]`) — ONE SHOT. Only 1 (ChangeMap) ->
  // state 6 reaches LoadIngameState's ShowField cases (tbh @0x177620
  // halves [+0xa]/[+0xc] = 0x000a -> @0x177638 -> bl Map::ShowField
  // @0x17764a); the exit legs (state 9 @0x177686, 7 @0x1776f2, 8 @0x177700)
  // tail cGameState::Push @0x13e62c transitions — NEVER a field re-show.
  // The store is a BYTE, not a counter: a scene that ChangeMaps and then
  // exits overwrites its own map-show, and two ChangeMaps coalesce into
  // ONE show. THAT is the engine's hub re-fire gate.
  ctx.ingame.arm = op === 76 ? 4 : op === 77 ? 2 : 3;
  ctx.emit({ k: 'exit-event', name: opName(op), args: ctx.cmdArgsOut(cmd), arm: ctx.ingame.arm });
}

function rop6HandleChapterClear(ctx, cmd) { // SetSwitchClear @0x14a300/@0x14b33a -> @0x1485a0 (LOCAL chapter clear)
  // The wait is net-family-parked (poll case @0x147f5e reads [eng+0x36d])
  // and releases LOCALLY (EndScript @0x1486bc sets the byte; gate H6).
  const { op } = cmd;
  ctx.ev.skip = false;
  // [p6-AJ] the clear ITSELF, from @0x1485a0's own bytes: both cases pass
  // r1 = -1 (@0x14a30e / @0x14b34a `mov.w r1,#-1`), so SetSwitchClear
  // takes the read-through guard `adds r5,r1,#1; it eq; ldrsheq r1,[r0,#6]`
  // @0x1485a6-@0x1485b4 — the episode id IS [GameSwitch+6] (the K-lane
  // episode word) — then `movs r2,#3; movs r3,#0; bl SetEpiState @0x152e70`
  // @0x1485b8-@0x1485bc (answer 0: the old>1/answer==2 skip @0x152e86-88
  // cannot fire; the answer==3 tab tail @0x152eac cannot either), then
  // GameUtilSave::Save @0x1485d2 (the loop autosaves on this event) and
  // then (THEATER @0x198c64) DeleteDFile(ldrsh [GS+0xa], false) @0x198cae and SetLastSaveEpiNumAndClear(0,-1,0,0) @0x198cd2. The loop's chapterClear (boot.js, [P6-C08]) runs Save → delete → record clear for this emit's `id`, which is the [GS+0xa] read here.
  const clearId = ctx.defGs.epiNum | 0;
  const clearRes = ctx.defGs.setEpiState(clearId, 3, 0);
  if (op === 79) ctx.ingame.arm = 4; // op79 tails ExitEvent(4) @0x14a322; op197 tails the epilogue @0x14b352 — NO exit arm
  // [p6-AS step 8] SetSwitchClear tails StartScriptNetwork(34)
  // (movs r1,#0x22 @0x1485d8 + bl @0x1485da) — the chapter door's
  // send; the loop's net pump runs it from this emit.
  ctx.emit({ k: 'chapter-clear', name: opName(op), id: clearId, state: clearRes.written ? 3 : (clearRes.old ?? null), refused: clearRes.refused ?? null, netTask: ROP6_SCRIPT_NET_TASKS[op] });
  ctx.armPark(cmd, 'clear');
}

function rop6MakeParkOnlyHandler(kind) {
  return (ctx, cmd) => ctx.armPark(cmd, kind);
}

const rop6HandleParkField = rop6MakeParkOnlyHandler('field');
const rop6HandleParkFieldZoom = rop6MakeParkOnlyHandler('fieldzoom');
const rop6HandleParkCamera = rop6MakeParkOnlyHandler('camera');
const rop6HandleParkFlashlightCam = rop6MakeParkOnlyHandler('flashlightcam');
const rop6HandleParkCamera2 = rop6MakeParkOnlyHandler('camera2');
const rop6HandleEffWait = rop6MakeParkOnlyHandler('effwait'); // opaque effect-manager wait (park byte 1; T poll @0x19872c -> ProcEffSprDelay @0x1b0e4c; O: bl @0x15ff2c @0x148062) — 656 uses

function rop6HandleEmitField(ctx, cmd) { // DERIVED @0x14a24e -> SetEvent_FieldPosition @0x1ae460 (sync)
  ctx.emit({ k: 'field', name: opName(cmd.op), args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleCameraShake(ctx, cmd) { // CameraShake (T H2 @0x19a960 -> @0x204308; sync) + PlayVib(1,500,0) @0x18d970 gated on arg1==1 (ldrsh @0x19a980 + bne.w @0x19a986)
  const a89 = ctx.cmdArgsOut(cmd);
  ctx.emit({ k: 'field-shake', args: a89 });
  if (a89[0] === 1) ctx.emit({ k: 'vib', on: true, a: 500, b: 0 });
}

function rop6HandleSound(ctx, cmd) { // -- sound (cSoundEngineController; EXACT joins cite p5 @0x10f63e/@0x10effc) --
  // [p6-AJ] AA §6 hunk (1) applied: `action` is the byte-derived engine
  // action (rop6SoundActionFromBytes over cmd.bytes at cmd.at) so the
  // loop's onSound dispatch needs nothing else.
  ctx.emit({ k: 'sound', name: opName(cmd.op), callee: cmd.op % 2 === 1 ? 0x13df24 : 0x13d858, args: ctx.cmdArgsOut(cmd), action: ctx.soundActionOf(cmd) });
}

function rop6HandleSelectStart(ctx, cmd) { // T stage-2 @0x19bc10-2a -> EventSelect::SetSelectStart(s16,s8,s8,s16) @0x1b4dc0 (sole caller @0x19bc2a).
  // Operands: r1 = ldrsh cmd@8 (@0x19bc18), r2 = ldrsb cmd@10 (@0x19bc1e — the LOW byte of the u16@10 av),
  // r3 = ldrsh cmd@12 (@0x19bc22), [sp] = ldrsh cmd@14 (@0x19bc14/@0x19bc28).
  // Stores: [+0x33] confirm lock = 0 (@0x1b4dee — every select starts unlocked), [+0xe] = cmd@8,
  // [+0xc] form flag = cmd@10 (@0x1b4df6), [+0xd] rows = flag != 0 ? 3 : 2 (`cmp sb,r6; ite ne;
  // movs #3/#2` @0x1b4de4-ea, strb @0x1b4dfa), [+0x14] seconds = cmd@12 (@0x1b4dfc), [+0x12]
  // default = cmd@14 (@0x1b4e00; SelectAns(-1) reads it @0x1b57a4), [+0x10] count = 0 (@0x1b4e38).
  // seconds > 0 (`cmp sl,r6` @0x1b4dec, `ble` @0x1b4e02): StartTimer(0,..) @0x1b4e2e then
  // [+0x31] = 0 (@0x1b4e32: row 0 starts HIGHLIGHTED); else InitTimer(0) @0x1b4e48 then
  // [+0x31] = -1 (@0x1b4e4c-4e). The slot-0 timer itself rides boot's roP6SelectTimerVerbOf.
  const choiceId = ctx.readArg(cmd, ['i16', 8]);
  const formFlag = s8(cmdU8(cmd, 10));
  const seconds = s16(cmdU16(cmd, 12));
  ctx.ev.select = {
    open: false,
    id: choiceId,
    start: ctx.cmdArgsOut(cmd),
    formFlag,
    rowCount: formFlag !== 0 ? 3 : 2,
    seconds,
    defaultBranch: s16(cmdU16(cmd, 14)), // [select+0x12] @0x1b4e00
    highlighted: seconds > 0 ? 0 : -1, // [+0x31] @0x1b4e32 / @0x1b4e4e
    confirmLocked: false, // [+0x33] @0x1b4dee
    question: null,
    answers: [],
    answer: null,
  };
  ctx.emit({ k: 'select-start', id: choiceId, args: ctx.cmdArgsOut(cmd), defaultBranch: ctx.ev.select.defaultBranch, formFlag, rowCount: ctx.ev.select.rowCount, highlighted: ctx.ev.select.highlighted });
}

function rop6HandleSelectQ(ctx, cmd) { // INHERITED p5 op103 SetSelectQ @0x111751 (exact; text bank+u32@8 -> [0x104])
  const q = ctx.textAt(cmd, 8);
  if (q === null) return;
  ctx.ev.select.question = q;
  ctx.ev.print.text = q; // p5 lane: the Q prints through the box
  ctx.emit({ k: 'select-q', text: q });
}

function rop6HandleSelectA(ctx, cmd) { // T stage-2 @0x19bb74 -> EventSelect::SetSelectA(text, branch) @0x1b3e34 (text bank+u32@8, branch u32@12)
  const t = ctx.textAt(cmd, 8);
  if (t === null) return;
  const branch = i32(cmdU32(cmd, 12));
  // The [+0x10] cap follows the op100 flag [+0xc] (`ldrb` @0x1b3e34): Sel2 (0) stores while count <= 1
  // (`sxth; cmp #1; ble` @0x1b3e3c-40) and DROPS the rest (`pop; bx lr` @0x1b3e42-44); Sel3 (1) stores
  // while count <= 2 (`cmp #2; bgt` @0x1b3e5e-60). Any other flag stores uncapped on the device
  // (@0x1b3e4c, overrunning [+0x24..]) — none ships (census: 124 x flag 0, 26 x flag 1); the port keeps 3.
  // Shipped drops: 25033 (branch 332) and 48204 (branch 323), both flag-0 selects with a third op102.
  const limit = ctx.ev.select.formFlag === 0 ? 2 : 3;
  if (ctx.ev.select.answers.length < limit) {
    ctx.ev.select.answers.push({ text: t, branch });
    ctx.emit({ k: 'select-a', text: t, branch });
  } else {
    ctx.emit({ k: 'select-a', text: t, branch, dropped: true }); // the device stores nothing; named, never silent
  }
}

function rop6HandleSelectShow(ctx, cmd) { // T stage-2 @0x19bb32-48: SetSkip(0) @0x1b0294 then ShowSelect @0x1b563c ([+0x30]=1 @0x1b5656; form 4 for flag 0 @0x1b569c, form 5 for flag 1 @0x1b56ea — see dialogue.roP6ChoiceForm); parks [form+0x30]^1 @0x1482ce
  ctx.ev.skip = false;
  ctx.ev.select.open = true;
  ctx.ev.select.answer = null;
  ctx.emit({ k: 'select-show', options: ctx.ev.select.answers.map((a) => a.text) });
  ctx.armPark(cmd, 'choice');
}

function rop6HandleCharProfile(ctx, cmd) { // [p6-AO round 10] SetSwitchCharProfile @0x151aa0, LOCALLY
  // modelled (613 shipped sites no longer drop): stage-2 @0x14ac7a
  // passes i=s16@8, a=(s16@10==1)?1:0 (the ==1 idiom @0x14ac92-9a, no
  // remap — trap #1 read), b=1 (@0x14aca4), 4th=0 (@0x14aca0).
  // defGs.setSwitchCharProfile runs the guard/one-way/2-bit legs
  // (@0x151aac-ee); on 'wrote' with a>0 the vm runs the char leg
  // (charIdx = s16 SET_14 row i +0 @0x151af6-506, stride-12 rows, via
  // the boot charLink seam; SetSwitchChar(charIdx,1) @0x1516ac
  // @0x151b0c) and — a==1 only (r8==0 always for op106) — the LOCAL
  // challenge bumps AddChallengeCnt(20,1)+AddChallengeCnt(22,1)
  // (@0x151b3e/@0x151b4a). UNMODELLED, named: the kind-4 server queue
  // (@0x151b2c) + the sl!=0 server post (@0x151b68-7a+) (queue-only by
  // the op223 precedent — EA's net lane); the Get-count discard loop
  // (@0x151b52-60, side-effect-free). A host seam override keeps the
  // old call shape and skips the local legs.
  if (ctx.gsState.setSwitchCharProfile) {
    ctx.gsState.setSwitchCharProfile(...ctx.cmdArgsOut(cmd));
    ctx.emit({ k: 'char-profile', args: ctx.cmdArgsOut(cmd), host: true });
    return;
  }
  const cpi = s16(cmdU16(cmd, 8));
  const cpa = s16(cmdU16(cmd, 10)) === 1 ? 1 : 0;
  const cpw = ctx.defGs.setSwitchCharProfile ? ctx.defGs.setSwitchCharProfile(cpi, cpa) : 'oob';
  let cpChar = null;
  if (cpw === 'wrote' && cpa > 0) { // the ble @0x151af4 returns on a<=0
    const link = ctx.gsState.charLink ?? null; // the boot SET_14 seam {count,stride,rows}
    if (link && cpi >= 0 && cpi < link.count) {
      const at = cpi * link.stride;
      cpChar = (link.rows[at] | (link.rows[at + 1] << 8)) << 16 >> 16; // s16 row+0 @0x151b06
      if (ctx.defGs.setSwitchChar) ctx.defGs.setSwitchChar(cpChar, 1);
    }
    if (cpa === 1) { // r8(sp+0x30)==0 always for op106 (@0x14aca0)
      ctx.challengeModel.addChallengeCnt(20, 1);
      ctx.challengeModel.addChallengeCnt(22, 1);
    }
  }
  ctx.emit({ k: 'char-profile', args: ctx.cmdArgsOut(cmd), i: cpi, a: cpa, wrote: cpw, char: cpChar });
}

function rop6HandleInsertItemPopup(ctx, cmd) { // @0x14ac28: InsertItem @0x14daa0 + ShowForm@0x148b14 + StartPop@0x18ef48 (parks
  // form-15 walk @0x148298). INHERITED p5 op115 (exact join) for the insert; the p6 POPUP leg is new scope.
  ctx.ev.skip = false;
  const idx = s16(cmdU16(cmd, 8));
  const r = ctx.gsState.insertItem ? ctx.gsState.insertItem(idx) : undefined;
  ctx.emit({ k: 'item', itemOp: 'insert', idx, popup: true });
  if (r && typeof r.inserted === 'boolean') ctx.emit({ k: 'item-got', idx, inserted: r.inserted, first: !!r.first });
  ctx.armPark(cmd, 'itempop');
}

function rop6HandleInsertItemSync(ctx, cmd) { // INHERITED p5 op114 InsertItem @0x11cbae (exact; p6 @0x14ac0a sync arm)
  ctx.ev.skip = false;
  const idx = s16(cmdU16(cmd, 8));
  const r = ctx.gsState.insertItem ? ctx.gsState.insertItem(idx) : undefined;
  ctx.emit({ k: 'item', itemOp: 'insert', idx, popup: false });
  if (r && typeof r.inserted === 'boolean') ctx.emit({ k: 'item-got', idx, inserted: r.inserted, first: !!r.first });
}

function rop6HandleRemoveItem(ctx, cmd) { // INHERITED p5 op113 RemoveItemIdx @0x11cbfa (exact)
  ctx.ev.skip = false;
  const idx = s16(cmdU16(cmd, 8));
  if (ctx.gsState.removeItemIdx) ctx.gsState.removeItemIdx(idx);
  ctx.emit({ k: 'item', itemOp: 'remove', idx });
}

function rop6HandleSwitchExtra(ctx, cmd) { // INHERITED p5 ops 118/117 SetSwitchExtra @0x11bffc (exact shapes:
  // u16@8 idx, u16@10 flag). p6 callee @0x1513e0 — kind baked per-op:
  // op111 = 1 (movs r1,#1 @0x14abda), op112 = 2 (movs r1,#2 @0x14abb6)
  // — re-read this round (H-BE4; the port's kind 3 hit the bls-fail
  // @0x151410 — BE-challenges §4).
  // [p6-HUB] G2: THE VALUE IS CONSTANT 1 — the (b != 0) normalize lands
  // on the STACK (the server-tail flag), never in r3. Theater op112:
  // `adds r1,#0; it ne; movs r1,#1` @0x19ba1c-20, `str r1,[sp]`
  // @0x19ba24, `movs r1,#2` @0x19ba26, `movs r3,#1` @0x19ba2c, bl
  // SetSwitchExtra @0x1a2134 @0x19ba2e; op111 the same with kind 1
  // (`movs r1,#1` @0x19ba4c, `mov r3,r1` @0x19ba54, bl @0x19ba56).
  // ORIG agrees (`movs r3,#1` @0x14abbc, flag `str r1,[sp]` @0x14abb4).
  // SetSwitchExtra stores r3 (r8) via Set2BitSwitch @0x1a21b4; the
  // stack flag only gates the unmodelled server tail (@0x1a21dc-e0).
  // The old value=(b!=0) kept 30/30 op111 + 48/49 op112 at 0, so the
  // hub collection gate could never open; the device sets 1 (the
  // only script extra reader is op210's single site, which reads
  // kind 0 only (P6-C11), so no census/route verdict moves). Host per-kind
  // counts ride along (null without a host = pool-capacity).
  if (ctx.gsState.setSwitchExtra) ctx.gsState.setSwitchExtra(cmd.op === 111 ? 1 : 2, s16(cmdU16(cmd, 8)), 1, ctx.gsState.extraCounts ?? null);
  ctx.emit({ k: 'switch-extra', name: opName(cmd.op), args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleMenuLock(ctx, cmd) { // @T 0x19b9fa -> GameSwitch::SetMenuLock(slot) @0x1a39d4
  const slot = ctx.readArg(cmd, ['i8', 8]);
  if (ctx.defGs && typeof ctx.defGs.setMenuLock === 'function') ctx.defGs.setMenuLock(slot);
  if (ctx.gsState.setMenuLock) ctx.gsState.setMenuLock(slot);
  ctx.emit({ k: 'menu-lock', slot, args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleSaveNet(ctx, cmd) { // T H2 @0x19b9c4: save-kind ldrsb [S+0xa] @0x19b9da (O: [S+6] @0x14ab6a) + Save dispatch + StartScriptNetwork(36)
  // (arms the [eng+0x36d] wait — released LOCALLY: EndScript @0x1486c4
  // sets the byte via NotifyResume @0x17794a / the NetCB error legs; the
  // census and the loop drive it with resolveNet, never a won verdict)
  // [p6-AS step 8] the send is T36 sync/up (movs r1,#0x24 @0x14ab74/
  // @0x14ab32) — the loop's net pump runs it from this emit.
  ctx.eng.netFlag = false;
  // [P6-C01] the native Save case rides the emit (op114 -> Save(0)
  // @0x19b9d0-0x19b9de = D + A{3,4,6}; op116 -> Save(2)
  // @0x19b994-0x19b99c = A{3,6} only, no D write).
  ctx.emit({ k: 'save', auto: cmd.op === 114, saveCase: cmd.op === 114 ? 0 : 2, netTask: ROP6_SCRIPT_NET_TASKS[cmd.op] });
  ctx.armPark(cmd, 'network');
}

function rop6HandleLoad(ctx) { // Load @0x19c920 (cnt 0)
  ctx.emit({ k: 'load' });
}

function rop6HandleLoadingView(ctx, cmd) { // INHERITED p5 123/122 loading-view lanes (exact joins; cnt 0)
  ctx.emit({ k: 'loading-view', args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleStore119(ctx, cmd) { // DERIVED @0x14aa58: SetSkip + store (cnt 0)
  ctx.ev.skip = false;
  ctx.emit({ k: 'store119', args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleDelayFrames(ctx, cmd) { // @0x14aa48: [obj+4] = u32@8 (loader) + delay park (@0x14827c bl @0x15f94c)
  // [p6-VD] THEATER stage-2 case @0x19b8b8 (delta table @0x199544 entry
  // 58): `str r2,[r3,#4]` @0x19b8c2 = the frame count into
  // Singleton<EventDelay> (GOT slot 0x9ef7d0) — polled by pollDelay.
  ctx.ev.stores.obj4 = i32(cmdU32(cmd, 8));
  ctx.delayWaiter.unit = 'frames';
  ctx.delayWaiter.frames = i32(cmdU32(cmd, 8));
  ctx.emit({ k: 'delay', frames: ctx.delayWaiter.frames });
  ctx.armPark(cmd, 'delay');
}

function rop6HandleDelayMs(ctx, cmd) { // SetDelayT @0x14b136 -> @0x15f708 (int64 SECONDS, stored x1000 ms) + delay park
  // [p6-VD] the operand is SECONDS: THEATER stage-2 case @0x19b890
  // (delta table @0x199544 entry 59) sign-extends u32@8 (`asrs r2,r2,
  // #0x1f` @0x19b89e) into an int64 and calls EventDelay::SetDelayT
  // @0x1b061c (`bl` @0x19b8b0), which stores operand x 1000 at
  // [this+8] (`mov.w r7,#0x3e8` @0x1b0624, `umull` @0x1b0654, `mla`
  // @0x1b0660, memcpy @0x1b066c) next to the GetMsec64 start at
  // [this+0x10] (gettimeofday ms, cNixSystem::GetMsec64 @0x297b48);
  // ProcDelayT @0x1b07a0 is done once now - start >= [this+8]. 1 s =
  // 31 ticks of the 33 ms guest clock (VD1-vm-time.md §1).
  ctx.delayWaiter.unit = 'ms';
  ctx.delayWaiter.ms = BigInt(i32(cmdU32(cmd, 8))) * 1000n;
  ctx.delayWaiter.startMs = BigInt(ctx.getClockNowMs());
  ctx.emit({ k: 'delay-ms', ms: Number(ctx.delayWaiter.ms) });
  ctx.armPark(cmd, 'delay');
}

function rop6HandleObjMot2(ctx, cmd) {
  // [p6-AO round 10] op122 SetEvent_ChangeObjectMotion @0x14b0ee (1,765
  // shipped): cSlm uid lookup @0x1ae3dc with a NULL cbz-skip @0x1ae586
  // (unknown uid = silent miss, never a crash), then the vtbl+0x48
  // ChangeMotion @0x1adcf0 (motion idx 2 = movs r2,#2 @0x14b104;
  // a=s16@10, b=s16@12; flag=(sb==0)?1:0 @0x14b106-0c, normalized
  // again @0x1ae58e-92 — the port dispatches every case synchronously
  // at dispatch ("before the waiter installs" @0x14ba9e; sb has no def
  // in RunRunningGame 0x14ba41-0x14bad0, so main-pump sb==0 -> flag 1;
  // a worker-drain context would be 0 — the port never drains on a
  // worker, noted here) + GameSwitch::SetSwitchObjOnAndMotion @T 0x198218
  // (stage-2 @T 0x19b870-88: uid=s16@8, motion=s8@12 (ldrb+sxtb), on =
  // (sb==0) sxtb'd, stack flag = 0) — the save.js span pools now carry it.
  // The k:'obj' emit is the loop's field-verb call
  // site (the AY render hunk applies it to the live sprite).
  const { op } = cmd;
  const onFlag = s8(cmdU8(cmd, 14)) === 0 ? 1 : 0;
  if (ctx.gsState.setSwitchObjOnAndMotion) ctx.gsState.setSwitchObjOnAndMotion(s16(cmdU16(cmd, 8)), s8(cmdU8(cmd, 12)), onFlag, 0);
  // [p6-FA] THEATER stub @0x19b848: r2 = KIND 2 (`movs r2,#2` @0x19b85e), a = s16@10 (r3),
  // b = s16@12 (r6 -> stack arg) = the MOTION, flag = (s8@14 == 0) (stage-1 @0x199d02-08
  // GetScriptValue<signed char>(cmd,6) -> sb; `cmp.w sb,#0` @0x19b860); the old
  // `motion: 2` applied the kind as the data index (RC1 F2).
  ctx.emit({ k: 'obj', op, name: opName(op), args: ctx.cmdArgsOut(cmd), uid: s16(cmdU16(cmd, 8)), kind: 2, motion: s16(cmdU16(cmd, 12)), a: s16(cmdU16(cmd, 10)), b: s16(cmdU16(cmd, 12)), flag: s8(cmdU8(cmd, 14)) === 0 ? 1 : 0 }); // [p6-FA]
  ctx.armPark(cmd, 'obj');
}

function rop6HandleObjMot01(ctx, cmd) {
  const { op } = cmd;
  // [m2-p6-core-vm-save-timer] the GameSwitch legs (stage-2 @T 0x19b7e2-fa /
  // @T 0x19b81e-40): op124 = SetSwitchObjOnAndMotion(uid, s8@12, (sb==0), 1);
  // op123 = SetBitSwitch(cur+uid, ident 0, 0) inline (save.js setObjShowBit).
  const uid = s16(cmdU16(cmd, 8));
  if (op === 124) {
    if (ctx.gsState.setSwitchObjOnAndMotion) ctx.gsState.setSwitchObjOnAndMotion(uid, s8(cmdU8(cmd, 12)), s8(cmdU8(cmd, 14)) === 0 ? 1 : 0, 1);
  } else if (ctx.gsState.setObjShowBit) ctx.gsState.setObjShowBit(uid, 0);
  // [p6-FA] op124 @0x19b7b8: kind 1 (`movs r2,#1` @0x19b7ce), a = s16@10, b = s16@12 =
  // the motion, flag = (s8@14 == 0) (@0x19b7d0-d8); op123 @0x19b802: kind 0 (hide),
  // a = s16@10, b = 0, flag = 0 (`mov r2,r4` / `str r4,[sp]` / `str r4,[sp,#4]` @0x19b80c-16).
  ctx.emit(op === 124
    ? { k: 'obj', op, name: opName(op), args: ctx.cmdArgsOut(cmd), uid: s16(cmdU16(cmd, 8)), kind: 1, motion: s16(cmdU16(cmd, 12)), a: s16(cmdU16(cmd, 10)), b: s16(cmdU16(cmd, 12)), flag: s8(cmdU8(cmd, 14)) === 0 ? 1 : 0 }
    : { k: 'obj', op, name: opName(op), args: ctx.cmdArgsOut(cmd), uid: s16(cmdU16(cmd, 8)), kind: 0, motion: null, a: s16(cmdU16(cmd, 10)), b: 0, flag: 0 }); // [p6-FA]
  ctx.armPark(cmd, 'obj');
}

function rop6HandleObjEmit(ctx, cmd) { // SetEvent_ShakeObject @0x1ae5a4 / SetEvent_MoveObject @0x1ae604 (cnt 0)
  ctx.emit({ k: 'obj', name: opName(cmd.op), args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleObjDoor(ctx, cmd) { // INHERITED p5 op131 (exact): SetEvent_DoorState @T 0x20444c +
  // GameSwitch::SetSwitchObjDoorOpen @T 0x1a45c8 (stage-2 @T 0x19b7a6-b0:
  // uid = s16@8, val = s8@10 raw — the ==1 idiom feeds only the sprite leg)
  const uid = s16(cmdU16(cmd, 8));
  const val = s8(cmdU8(cmd, 10));
  if (ctx.gsState.setSwitchObjDoorOpen) ctx.gsState.setSwitchObjDoorOpen(uid, val);
  ctx.emit({ k: 'obj-door', op: cmd.op, uid, val, args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleStoreEventBack(ctx, cmd) { // @0x14b006: [Event+0x10] = (u32@8 == 1 ? u32@12 : -1) — ite eq READ with its legs (trap #1)
  // [p6-AO round 10] the OWNER is Event, not obj: the singleton literal
  // [0x14ba00] = 0xffffd588 resolves slot [0x93d124] =
  // Singleton<Event> @0x9538b0 — the SAME slot IngameClose mode-1 reads
  // (literal [0x15e1b0] = 0xffffd588 @0x15e180-88). 379 shipped sites.
  ctx.ev.stores.obj10 = cmdU32(cmd, 8) === 1 ? i32(cmdU32(cmd, 12)) : -1;
  ctx.emit({ k: 'store', to: 'Event+0x10 (back script; IngameClose mode-1 fires it @0x15e180)', v: ctx.ev.stores.obj10 });
}

function rop6HandleTalkChar(ctx, cmd) {
  const { op } = cmd;
  const args = ctx.cmdArgsOut(cmd);
  // op129 SetTalkChar @0x14afe4: char=sxtb(cmd+8), slot=sxtb(cmd+9),
  // flag=sxtb(cmd+10), motion=sxtb(cmd+11) (ip/sl/fp/sb @0x1496d0-708);
  // op130 leave @0x14af82: char=sxtb(cmd+8); op131 motion-by-char
  // @0x14af68/@0x1618e8: char=cmd+8, flag=cmd+9 ([sp] -> [slot,#0xe]
  // @0x1615b6), motion=cmd+10 ([slot,#0xb] @0x16190a; slot -1 no-ops
  // @0x1618fc); op133 clears all (SetTalkCharAllLeave @0x161960).
  // [p6-AO round 10] op132 SetTalkCharShake @0x14af3e/@0x161938:
  // char=s8(cmd+8), flag=(s16(cmd+14)==1)?1:0 (the ==1 idiom
  // @0x14af46-4c, no remap — trap #1 read), a=s8(cmd+10), b=s8(cmd+12).
  // [p6-AO r10p2] the av now carries the 4th halfword @14 (shared-tail
  // read, sp+0x6e); the manual s16(cmdU16(cmd, 14)) below stays (same bytes).
  // Slot = GetCharPosition(char) @0x16146c (0..4, -1 = unplaced; the
  // -1 skip gate is adds @0x161944 + itttt @0x161946 — AV48 C4:
  // @0x16194a-4e are the SKIPPED stores, not the gate); [this+slot+0x27]=flag @0x16194e,
  // +0x2c=a @0x161952, +0x31=b @0x161958. DrawTalkChar reads them
  // (fp=this+slot @0x161a1a; flag ldrb @0x161a48, gate cmp/bne
  // @0x161a50-52; a/b ldrsb @0x161bc6/@0x161bd6) and jitters the
  // portrait by (RandN(a), RandN(b)) (RandN(n)=n?rand()%n:0 @0x1e8b28
  // via cflMath::GetInstance @0x1ed458; X @0x161bc2-cc, Y @0x161bd2-e2).
  const talk = op === 129
    ? { char: s8(args[0]), slot: s8(args[1]), flag: s8(args[2]), motion: s8(args[3]) }
    : op === 130 ? { char: s8(args[0]) }
    : op === 131 ? { char: s8(args[0]), flag: s8(args[1]), motion: s8(args[2]) }
    : op === 133 ? {} : null;
  if (op === 129 && (talk.slot < 0 || talk.slot >= 5)
    && applyRoP6Patch(ctx.patchPolicy, 'ROP6-B04', 'vm.op129SlotBounds', { block: ctx.getBlock?.() ?? null, char: talk.char, slot: talk.slot })) {
    return;
  }
  // [p6-AO round 10] op132's operands ride a `shake` field, NOT `talk`:
  // the [p6-AS step 3] H-AY2 contract pins the op132 emit's `talk` as
  // undefined (shake is runtime jitter, not placement) and
  // talkPlacement() as exactly { slot, motion, flag, y } — the paint
  // reads amplitudes via the loop's talkShakeOffset, never the emit.
  const shake = op === 132
    ? { char: s8(cmdU8(cmd, 8)), flag: s16(cmdU16(cmd, 14)) === 1 ? 1 : 0, a: s8(cmdU8(cmd, 10)), b: s8(cmdU8(cmd, 12)) }
    : null;
  ctx.emit({ k: 'talk-char', name: opName(op), args, ...(talk ? { talk } : {}), ...(shake ? { shake } : {}) });
}

function rop6HandleCharPos(ctx, cmd) { // SetCharPosition @0x151d64 (cnt 0; per-char Y offset — the paint origin lane)
  const args = ctx.cmdArgsOut(cmd);
  // stage-2 @0x14af1a reads SIGNED (ldrsh): char=s16(u16@8),
  // value=s16(u16@10); the callee guards 0<=char<GetCharCnt @0x151d6e-76.
  ctx.emit({ k: 'char-pos', args, pos: { char: s16(args[0]), value: s16(args[1]) } });
}

function rop6HandleQtePark(ctx, cmd) {
  ctx.ev.skip = false;
  // [p6-AJ] op138 Play_Slide's node string is a PKc operand (AB §3, 18/18
  // '1'..'9' digit runs); the raw bytes already ride, and keyText is the
  // materialised run so the committed spec builder can take its opts slot.
  ctx.emit({ k: 'qte', name: opName(cmd.op), args: ctx.cmdArgsOut(cmd), bytes: ctx.cmdBytesOut(cmd),
    ...(cmd.op === 138 ? { keyText: ctx.keyTextOf(cmd) } : {}) });
  ctx.armPark(cmd, 'qte');
}

function rop6HandleQteTabRushSync(ctx, cmd) { // Play_TabRush @0x14b1ae: park bit 0 -> SYNC (p5 QTE restructure)
  ctx.ev.skip = false;
  ctx.emit({ k: 'qte', name: opName(cmd.op), args: ctx.cmdArgsOut(cmd), bytes: ctx.cmdBytesOut(cmd) });
}

function rop6HandleTalentBand(ctx, cmd) {
  const { op } = cmd;
  ctx.ev.skip = false;
  if (op === 142 || op === 151) ctx.ev.auto = false; // @T 0x199b9c / @T 0x19be3e -> SetAutoMode(0) @0x1b0460
  // [p6-AJ] op142's +0x60 run is the CONTENT label (AB §3: 9/9 Hangul
  // mission labels, no verdict reader) — it rides the event as keyText;
  // the verdict triple stays op145's (@0x15c78a-9a).
  ctx.emit({ k: 'talent', name: opName(op), args: ctx.cmdArgsOut(cmd), bytes: ctx.cmdBytesOut(cmd),
    ...(op === 142 ? { keyText: ctx.keyTextOf(cmd) } : {}),
    ...(op === 152 ? { keyText: ctx.talentTextOf(cmd, 8) } : {}) }); // [p6-TL] the success card label
  // [p6-AS step 6] the op142 gate (ProcessStart @0x15a68c releases iff
  // shadow > 4; the rescue is DISPROVEN — see the state comment above):
  // a held op142 stops BY NAME (fresh vs stale by prior talent) and
  // NEVER arms 'talk'. [p6-AO round 10] op151 arms the RETRY hold
  // (QuitGameStart-only release, see talentRetryFire); the other
  // closers (op152/153/154) self-release on deterministic UI-side
  // SetState completions AND clear the hold (the kind releases).
  // Shadows: 151/152->0, 153->17, 154->15|16 by operand (b=(s16@8==1)
  // @0x14b4f4-500, no remap — trap #1 read; b!=0->15, b==0->16 via the
  // ite ne @0x15c654-5a; all 21 shipped op154 sites carry 1 -> 15).
  if (op === 142) {
    const fresh = !ctx.talent.seen;
    ctx.talent.seen = true;
    // [p6-TL] a host that runs the Talent form (gameState.talentUi — the
    // loop's talent UI clock, src/game/rop6/talent-ui.js) parks op142 on
    // ProcessStart @0x1ab4f0 like the device: the title card moves the
    // form 0->2->3->4->5 (Start__OnSpriteEnd @0x1acc58, QuitGameStart
    // @0x1acab8), so a fresh op142 is NOT a deadlock. VM-only hosts (the
    // census) keep the named stop below.
    if (ctx.talent.shadow > 4 || ctx.gsState.talentUi === true) { ctx.talent.retryHold = false; ctx.armPark(cmd, 'talk'); return; }
    ctx.refusePark(fresh ? 'talent-fresh-hold' : 'talent-stale-hold',
      `op142 parks on shadow ${ctx.talent.shadow} (<= 4, ${fresh ? 'no prior talent in this session' : 'prior talent in this session'}) — the device holds (ProcessStart @0x15a68c; step-6 proof disproves the rescue), so the port stops BY NAME, never spins`);
    return;
  }
  ctx.talent.seen = true;
  if (op === 151) {
    ctx.talent.shadow = 0; // RestartTalent @0x15c576 SetState(0) (+ the +5!=0 guard @0x15c56e-70, unmodelled: no shipped walk spends stages)
    ctx.talent.retryHold = true; // [form+0x2ec] armed (str @0x15c5a0); releases ONLY via talentRetryFire or a kind-level release
  } else {
    ctx.talent.retryHold = false; // closer completion releases the kind (form-hide for op152's shadow-0, shadow>4 for 153/154)
    ctx.talent.shadow = op === 152 ? 0 : op === 153 ? 17 : (s16(cmdU16(cmd, 8)) === 1 ? 15 : 16);
  }
  ctx.armPark(cmd, 'talk'); // the k:'talent' EVENT still routes the machine; the PARK is 'talk' motion (ProcessStart +0x274>4 @0x15a68c)
}

function rop6HandleHeartBeat(ctx, cmd) { // SetHeartBeat @0x14b170 (host audio/vibe lane, sync)
  ctx.emit({ k: 'heartbeat', args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleStoreObj8(ctx, cmd) { // [obj+8] = u16@8 (refused owner)
  ctx.ev.stores.obj8 = cmdU16(cmd, 8);
  ctx.emit({ k: 'store', to: 'obj+0x8', v: cmdU16(cmd, 8) });
}

function rop6HandleTalkLane(ctx, cmd) {
  // -- EventTalk lane (SetSelect/SetTalk*/SetTalkClose — channel parks) --
  // op145 doubles as EventTalent::SetSelect (the verdict-script triple the
  // talent model arms — R §2 @0x15c784); the raw bytes ride so the loop can
  // decode the triple with roP6TalentSelectScripts (the 5754afe API).
  const { op } = cmd;
  ctx.ev.skip = false;
  const args = ctx.cmdArgsOut(cmd);
  // [p6-AS step 3] H-AZ2: op145 SetSelect's first arg (u16@+8, s16 @0x149a0e)
  // feeds Talent::SetSelect's s8 (sxtb @0x15c7be, cbz @0x15b4b8: 0 -> But0
  // panels, nonzero -> But1) — the finger's pair bit is its low byte.
  ctx.emit({ k: 'talk-lane', name: opName(op), args, bytes: ctx.cmdBytesOut(cmd),
    ...(op === 145 ? { talentPair: (args[0] | 0) & 0xff } : {}),
    ...(op === 146 || op === 147 ? { text: ctx.talentTextOf(cmd, 16) } : op === 149 ? { text: ctx.talentTextOf(cmd, 8) } : {}) }); // [p6-TL]
  // [p6-AS step 6] op145 SetSelect also moves the talent mirror to 7
  // (SetState(7) @0x15c7cc — unconditional, even the lookup-miss leg
  // falls through); ops 146-150/157 are EventTalk channels (no mirror).
  // [p6-AO round 10] shadow 7 > 4 releases the kind incl. any op151 park.
  if (op === 145) { ctx.talent.seen = true; ctx.talent.shadow = 7; ctx.talent.retryHold = false; }
  ctx.armPark(cmd, 'talk');
}

function rop6HandleFadeState(ctx, cmd) {
  // -- fade: layer/flag RE-PINNED from p6 @0x14b51e. TRAP #1 BIT AGAIN AND
  // WAS CAUGHT BY TWO LANES INDEPENDENTLY (P6-N and the P6-P gate, round 4):
  // this case stopped at the rsbs/adc and shipped op158->1 / op159->2 /
  // op162->2, which is BACKWARDS for three of the four and would have run
  // 4,571 of the 4,741 shipped fades in the wrong direction — pack 5's own
  // fade bug reborn in pack 6. Reading PAST the `ite` @0x14b546 gives the
  // real split: {158,161} are the OUT direction and {159,162} are IN.
  // op160 -> mode 2, channel 0, flag 1 (@T 0x19c228 -> SetFadeState @0x1b16cc). --
  const { op } = cmd;
  const a = ctx.cmdArgsOut(cmd); // [c1@8, c2@10, c3@12, limit@14]
  const ch = op >= 161 ? 1 : 0; // @0x14b552 cmp #0x9f ite le
  const flag = (op === 158 || op === 161) ? 2 : 1; // @0x14b528-4c rsbs/adc, remapped @0x14b546
  ctx.ev.fades[ch] = { flag, args: a };
  ctx.emit({ k: 'fadestate', ch, flag, args: a, op });
  ctx.armPark(cmd, 'fadestate');
}

function rop6HandleEffectPark(ctx, cmd) {
  ctx.emit({ k: 'effect', name: opName(cmd.op), args: ctx.cmdArgsOut(cmd) });
  ctx.armPark(cmd, 'effect');
}

function rop6HandleEffectSync(ctx, cmd) { // FocusLineHorizone @0x14b456 / PlayEffect_Blur @0x14b3ba (sync; park bit 0)
  ctx.emit({ k: 'effect', name: opName(cmd.op), args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleCover(ctx, cmd) { // CoverIn/Out @0x155b54/@0x155aec (state parks @0x148156)
  ctx.emit({ k: 'cover', op: cmd.op, name: opName(cmd.op), args: ctx.cmdArgsOut(cmd) }); // [p6-FA] op rides the emit (167 CoverIn @0x1a6988 / 168 CoverOut @0x1a6920)
  ctx.armPark(cmd, 'cover');
}

function rop6HandleEffectGray(ctx, cmd) { // PlayEffect_Gray @0x14b372: [obj] state @0x14b37c-8c `lr = r1-1; rsbs/adc` = [|r1-1|==0]
  // READ WITH NEXT INSTRUCTIONS (trap #1): enabled = (u16@8 == 1)
  ctx.emit({ k: 'effect', name: opName(cmd.op), enabled: cmdU16(cmd, 8) === 1 });
}

function rop6HandleFocusLineVib(ctx, cmd) { // T H2 @0x19b348: PlayEffect_FocusLine + SetEvent_CameraShake(1, s16@12) @0x19b360-6c (ldrsh [sp,#0x6c]) + UNCONDITIONAL PlayVib(1,500,0) @0x18d970 (@0x19b372-7e) — sync
  ctx.emit({ k: 'effect', name: 'PlayEffect_FocusLine', args: ctx.cmdArgsOut(cmd) });
  ctx.emit({ k: 'field-shake', args: [1, s16(cmdU16(cmd, 12))] });
  ctx.emit({ k: 'vib', on: true, a: 500, b: 0 });
}

function rop6HandleDisableFocusLine(ctx, cmd) { // T H2 @0x19b32c: DisableFocusLine @0x1a6a8c + SetEvent_CameraShake(0, 0) @0x19b336-40 — sync
  ctx.emit({ k: 'effect', name: 'PlayEffect_DisableFocusLine', args: ctx.cmdArgsOut(cmd) });
  ctx.emit({ k: 'field-shake', args: [0, 0] });
}

function rop6HandleEffSprite(ctx, cmd) { // LoadEffSpr @0x16062c / ChangeEffSprMot @0x160300 (effect sprite slots, host)
  const args = ctx.cmdArgsOut(cmd);
  if (cmd.op === 182 && s16(cmdU16(cmd, 8)) === 4 && s16(cmdU16(cmd, 10)) === 0) {
    ctx.ev.skip = false; // @O 0x14b906 -> IngameEvent::SetSkip(0) @0x15f380
  }
  ctx.emit({ k: 'effsprite', name: opName(cmd.op), args });
}

function rop6HandleEffSpriteDel(ctx, cmd) { // INHERITED p5 op191 DeleteEffSprite @0x141164 (exact)
  ctx.emit({ k: 'effsprite-del', args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleStartStaff(ctx, cmd) { // INHERITED p5 op196 StartStaff lane (name join; callee @0x165970 @0x14b654)
  const a = ctx.cmdArgsOut(cmd);
  ctx.emit({ k: 'staff-start', rowSet: a });
  ctx.armPark(cmd, 'staff');
}

function rop6HandleCutIn(ctx, cmd) { // ShowCutIn @0x15fc0c (NEW op; state parks @0x148070 bl @0x15f9a8)
  ctx.ev.skip = false;
  ctx.emit({ k: 'cutin', name: opName(cmd.op), args: ctx.cmdArgsOut(cmd) });
  ctx.armPark(cmd, 'cutin');
}

function rop6HandleStopSkip(ctx) { // @0x14b68a: SetSkip(0) @0x15f380 — plain stop-skip (NOT a store; row name corrected)
  ctx.ev.skip = false;
  ctx.emit({ k: 'stop-skip' });
}

function rop6HandleSetHeadSlot(ctx, cmd) {
  // [p6-AO] OWNER RESOLVED for the 0x32c/0x330 pair — the round-1 slot
  // arithmetic was WRONG. SetThreadFunc r5 = [0x1496b8] + 0x148b86 =
  // 0x93fb9c (the `add r5,pc` @0x148b82 reads PC unaligned — addr+4 with
  // bit1 kept, NOT word-aligned like LDR; [p6-AS] re-verified), the
  // case-193 literal is `ldr r3,[pc,#0x38c]` @0x14b678 -> [0x14ba08] =
  // 0xffffd410 (pool bytes `10 d4 ff ff` read this round; the salvage's
  // [0x14ba04] cite was 4 low and the old 0x93cfaa was a mis-add),
  // slot = 0x93fb9c - 0x2bf0 = 0x93cfac, and [0x93cfac] = 0x9537e0 =
  // Singleton<GameSwitch>::_pInstance — the same GameSwitch the event-bit
  // table lives in. The fields are the D HEADER pair save.js already
  // carries: InitSaveDGameData strh -1 @GS+0x32c @0x153562 / str -1
  // @GS+0x330 @0x15356a; SaveDData copies both (ldrsh lr,[r0,#0x32c]
  // @0x153ade; ldr r1,[r6,#0x330] @0x153b06); LoadDData restores
  // (@0x154170/@0x15418a). Independent witness of the +0x32c owner: the
  // GameSwitch method `IsAddablePassChar` @0x150834 `ldrsh r3,[r0,#0x32c]`
  // on `this`, and PrintTalk reads it for the pass-char name tag
  // (@0x163d94/@0x16160a). op196's reader is IngameGame::IngameClose
  // mode-2 (@0x15e1a0, GameSwitch+0x330) — the menu-close lane below.
  // T H2 @0x19b698: strh u16@8 -> [GS+0x330] (O: +0x32c @0x14b678; ite NONE — plain store; the model writes defGs.headSlot, offset-free)
  ctx.ev.stores.obj32c = cmdU16(cmd, 8);
  ctx.defGs.headSlot = cmdU16(cmd, 8) << 16 >> 16; // the D header s16 (later ldrsh readers) — natively persisted via SaveDData @0x153ade
  ctx.emit({ k: 'store', to: 'GS+0x330 headSlot (pass-char; IngameClose-unrelated; D-persisted; T +0x330 @0x19b698, O +0x32c)', v: ctx.ev.stores.obj32c });
}

function rop6HandlePassChar(ctx, cmd) { // DERIVED @0x14b69a: SetSwitchPassChar @0x150908 + AddExtraPop (p5 204 lane name join)
  const a194 = ctx.cmdArgsOut(cmd);
  const set = ctx.gsState.setSwitchPassChar ? ctx.gsState.setSwitchPassChar(...a194) : null;
  // [p6-HT] T @0x19b4c4-f0: sxtb(byte0)==1 -> AddExtraPop @0x1e1a04
  // (kind = on==1 ? 5 : 10 — `cmp fp,#1; ite ne; movs #0xa / #5`
  // @0x19b4d8-e0; r2 = the char sl @0x19b4ea; 0,0,0,0 stacked) — the
  // popup runs whether or not the store landed. The host surface for
  // kinds 5/10 is unwired (named: rop6-passchar-extrapop-surface).
  const pop194 = s8(a194[0]) === 1 ? { kind: s8(a194[2]) === 1 ? 5 : 10, char: s8(a194[1]) } : null;
  ctx.emit({ k: 'pass-char', args: a194, set, extraPop: pop194 });
}

function rop6HandleSwitchEvent(ctx, cmd) { // SetSwitchEvent @0x150a08 (p5 205 name join): id = sxth(u16@8), val = s8@10
  const id = s16(cmdU16(cmd, 8));
  const val = s8(cmdU8(cmd, 10));
  ctx.gsState.setSwitchEvent(id, val); // save.js MSB-first bit math (@0x1501da rsb #7 / lsl)
  ctx.emit({ k: 'switch-event', id, val });
}

function rop6HandleSetHeadSeq(ctx, cmd) { // T H2 @0x19b5b0: [GS+0x334] = (u32@8 == 1 ? u32@12 : -1) — ite eq @0x19b5ba-5e, str @0x19b5c4 (O: +0x330 @0x14b356; the model writes defGs.headSeq, offset-free)
  // [p6-AC/Y hunk APPLIED — re-read THIS round] the +0x330 OWNER read retired:
  // IngameGame::IngameClose @0x15e1a0 `ldr.w r1,[r3,#0x330]` -> @0x15e19e
  // `movs r2,#0` -> tail `b.w RunEventScript @0x17799c` @0x15e1a8 — a FLAG-0
  // fire, so the close leg runs (v + [Event+4]) through the band add @0x177990.
  // [p6-AO] THE OPEN QUESTION CLOSED: op196's store object IS GameSwitch —
  // `ldr.w r3,[pc,#0x6b0]` @0x14b356 -> literal [0x14ba08] = 0xffffd410,
  // r5 = 0x93fb9c (@0x148b7e-@0x148b82), slot [0x93cfac] = 0x9537e0, and
  // IngameClose mode-2's `ldr r1,[r3,#0x330]` resolves the SAME slot
  // (@0x15e192-@0x15e1a0, base 0x93fb9c @0x15e13e-@0x15e144, literal
  // [0x15e1b4] = 0xffffd410). The ite pair (@0x14b360-64) lands at
  // `str.w r2,[r3,#0x330]` @0x14b36a — no remap follows (case tail
  // @0x14b36e). The field is the D header i32 (InitSaveDGameData str -1
  // @0x15356a; SaveDData copies it @0x153b06) — the mission code is
  // therefore SAVE-PERSISTENT, and the model writes defGs.headSeq.
  const v = cmdU32(cmd, 8) === 1 ? i32(cmdU32(cmd, 12)) : -1;
  ctx.ev.stores.obj330 = v;
  ctx.defGs.headSeq = v;
  ctx.emit({ k: 'store', to: 'GS+0x334 headSeq (mission code; T store @0x19b5c4, O +0x330 @0x14b356; D-persisted)', v });
}

function rop6HandleRunExtraSave(ctx, cmd) { // @0x14b2f2: Run @0x1548b8 + SetSwitchExtra + Save + StartScriptNetwork —
  // park polls [[?]+0x10] AND netFlag @0x147fb8-012 — LOCAL release: the
  // request pending pointer is null offline, so the NetCB/error/resume legs
  // set [eng+0x36d] and resolveNet drives it (gate H6 wording fixed).
  ctx.emit({ k: 'tutorial-run', args: [0x17] }); // [P2 #11] Tutorial::Run(0x17, 0, 0, 0) @0x19b556 -> @0x1a56ec runs FIRST (before the Extra unlock); boot's tutorial-run lane keys row 0x17
  if (ctx.gsState.setSwitchExtra) ctx.gsState.setSwitchExtra(0, s16(cmdU16(cmd, 8)), 1, ctx.gsState.extraCounts ?? null); // [p6-AS step 6] H-CC2: kind-0 leg (r1=r0=0, r3=1 @0x14b30c-10 — own re-read)
  // [P6-C10] THEATER case @0x19b54c (delta table @0x199544 entry 136): SetSwitchExtra bl @0x19b570,
  // THEN GameUtilSave::Save(2,-1,-1) @0x19b574-0x19b584 (movs r1,#2 @0x19b57c, the op116 shape
  // @0x19b98c-0x19b99c) = A{3,6} only (case 2 @0x1f0cb0-0x1f0cbc; the K payload carries the Extra
  // pools: SaveKData memcpy 0x99 from GS+0x31c0e @0x1a2572-0x1a2580), BEFORE StartScriptNetwork(36)
  // @0x19b588-0x19b58c. Unconditional (no branch between the calls). No netTask: the one T36 send
  // rides the 'run' emit below.
  ctx.emit({ k: 'save', auto: false, saveCase: 2 });
  ctx.eng.netFlag = false;
  // [p6-AS step 8] the send is T36 sync/up (movs r1,#0x24 @0x14b330).
  ctx.emit({ k: 'run', args: ctx.cmdArgsOut(cmd), netTask: ROP6_SCRIPT_NET_TASKS[cmd.op] });
  ctx.armPark(cmd, 'network');
}

function rop6HandleChallengeCnt(ctx, cmd) { // AddChallengeCnt @0x151194 (LOCAL GameSwitch write — host seam)
  if (ctx.gsState.addChallengeCnt) ctx.gsState.addChallengeCnt(s16(cmdU16(cmd, 8)));
  ctx.emit({ k: 'challenge-cnt', args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleSwitchSummary(ctx, cmd) { // SetSwitchSummary @0x1526d4 (idx,1,0) @0x14b2c6-ee — own re-read; returns immediately (no park, no UI)
  // [p6-AS step 6] H-CB1: the host SET_18 sheet rides along (null
  // without a host = unguarded write, no maxEpi — synthetic only).
  if (ctx.gsState.setSwitchSummary) ctx.gsState.setSwitchSummary(i32(cmdU32(cmd, 8)), ctx.gsState.summarySet18 ?? null);
  ctx.emit({ k: 'switch-summary', v: i32(cmdU32(cmd, 8)) });
}

function rop6HandleFieldDiff(ctx, cmd) { // @T 0x19b5cc / @T 0x19c0be: var[dest s8@0xa, bank @5.0] = (s16 == headSlot ? 1 : 0), honors flags4 & 1
  const arg0 = ctx.readArg(cmd, ['i16', 8]);
  const s = s16(ctx.defGs.headSlot | 0);
  ctx.ev.stores.obj32c = s & 0xffff;
  const v = arg0 === s ? 1 : 0; // subs+rsbs+adc @T 0x19b5ec-f4 / @T 0x19c0d2-d6 -> equality predicate
  ctx.writeVar(bankBit(cmd, 0), s8(cmdU8(cmd, 0xa)), v);
  ctx.emit({ k: 'field-diff', v, headSlot: s, arg: arg0 });
}

function rop6HandleGetCharProfile(ctx, cmd) { // [m2-p6-core-vm-save-timer] ops202/205 GetSwitchCharProfile @T 0x1a27c4:
  // var[dest s8@0xa, bank @5.0] = GetSwitchCharProfile(s16@8)
  // (stage-2 @T 0x19b616 (op202) / @T 0x19b266 (op205) — the same fetch +
  // var-write shape as op204; the value rides RAW (no ==1 remap).
  const id = ctx.readArg(cmd, ['i16', 8]);
  const v = typeof ctx.gsState.getSwitchCharProfile === 'function' ? ctx.gsState.getSwitchCharProfile(id) : -1;
  ctx.writeVar(bankBit(cmd, 0), s8(cmdU8(cmd, 0xa)), v);
  ctx.emit({ k: 'get-char-profile', id, v });
}

function rop6HandleGetEpiState(ctx, cmd) { // @T 0x19b28c / @T 0x19c0e2: var[dest s8@0xa, bank @5.0] = (GetEpiState(arg0) === 3 ? 1 : 0)
  const epiId = ctx.readArg(cmd, ['i16', 8]);
  const st = ctx.defGs && typeof ctx.defGs.getEpiState === 'function' ? ctx.defGs.getEpiState(epiId) : -1;
  const v = st === 3 ? 1 : 0; // sub #3; rsbs; adc @T 0x19b2aa-b2 / @T 0x19c0f2-fa
  ctx.writeVar(bankBit(cmd, 0), s8(cmdU8(cmd, 0xa)), v);
  ctx.emit({ k: 'get-epi-state', id: epiId, state: st, v });
}

function rop6HandleHintShow(ctx, cmd) { // SetHintShow @0x14a626 -> @0x152b0c (local GS lane)
  // [p6-AS step 6] H-CD2: the shown rows surface via the play emit the
  // G1 popup lane reads (H-CD4 renders the kind-2 notice from them).
  const hintShown = ctx.gsState.setHintShow ? ctx.gsState.setHintShow(s16(cmdU16(cmd, 8))) : [];
  ctx.emit({ k: 'hint-show', args: ctx.cmdArgsOut(cmd), shown: hintShown });
}

function rop6HandleTimer(ctx, cmd) { // timer lanes (p5 228-234 emit-only model; StartTimer @0x161e54)
  // [p6-CT] T: op213 StartTimer(2,...) @0x19b110, op218 StartTimer(1,...)
  // @0x19b024, op217 InitTimer(2) @0x19b036, op219 InitTimer(1) @0x19aff4
  // — the play loop's EventTimer (src/game/rop6/timer.js) consumes this
  // emit (args = the resolved operands); the census never counts time.
  // [m2-p6-core-vm-save-timer] + op214 AddTimer(2,...) @T 0x19b09e, op215
  // SetCheckPointTimer(flag 0) @T 0x19b06c, op216 SetCheckPointTimer(flag 1)
  // @T 0x19b03e — same emit; timer.js decodes the verb per op.
  ctx.emit({ k: 'timer', name: opName(cmd.op), args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleGoalSet(ctx, cmd) {
  const { op } = cmd;
  // -- goal (EventMapMission/goal banner; parks @0x148012 form-6 walk) --
  // [p6-AS] H-AX2/H-AU2: the cases call SetGoalState(idx, state, 0)
  // @0x152d00 synchronously — op220 state 1 (`movs r2,#1` @0x14a718,
  // `bl` @0x14a720), op223 state 2 (`movs r2,#2` @0x14a652, `bl`
  // @0x14a658) — with idx = s16@8 (`ldrsh [sp,#0x68]` @0x14a64c /
  // @0x14a714) BEFORE the park arms, so the state lands here and the
  // park still waits the form-6 walk. The type comes from the host's
  // tables (null without them — the joined tail still runs).
  const gidx = s16(cmdU16(cmd, 8));
  const gtype = typeof ctx.gsState.goalTypeOf === 'function' ? ctx.gsState.goalTypeOf(gidx) : null;
  // [p6-AS step 6] H-CD1 Anchor B: the host SET_17 adapter rides along
  // (null without a host = AddHint/SetHintClear skip their xls legs).
  const glegs = ctx.defGs.setGoalState(gidx, op === 220 ? 1 : 2, gtype, ctx.gsState.goalXls17 ?? null);
  ctx.ev.skip = false;
  // [p6-AS step 8] op223 (only) tails StartScriptNetwork(35)
  // (movs r1,#0x23 @0x14a676 + bl @0x14a678) — the mission/clear
  // server leg (cl_ms_i = the goal idx); op220 sends nothing. The
  // loop runs it at emit time (stage-2 order: the send precedes the
  // form-6 park, and the response has no guest effect).
  ctx.emit({ k: 'goal', name: opName(op), args: ctx.cmdArgsOut(cmd), goal: glegs, goalIdx: gidx, netTask: op === 223 ? ROP6_SCRIPT_NET_TASKS[op] : null });
  ctx.armPark(cmd, 'goal');
}

function rop6HandleGoalShow(ctx, cmd) { // T H2 @0x19aefc: idx = [GS+0x31b02] s16 (O: +0x31afe @0x14a6ca; the register is tailSlot, wired via getGoalIdx); if != -1 -> GetShowGoal; park form-6
  const idx = ctx.gsState.getGoalIdx ? s16(ctx.gsState.getGoalIdx()) : -1;
  if (idx === -1) return; // @0x14a6de adds/beq advance
  const shown = ctx.gsState.getShowGoal ? ctx.gsState.getShowGoal(idx) : 0;
  if (!shown) {
    if (ctx.gsState.startMapMission) ctx.gsState.startMapMission(idx);
    ctx.emit({ k: 'map-mission', idx });
  }
  ctx.emit({ k: 'goal-show', idx });
  ctx.armPark(cmd, 'goal');
}

function rop6HandleMinigame(ctx, cmd) {
  // -- minigame create (verdict parks — NEVER auto-resolved) --
  // [p6-AO r10p2] theater numbering: 225 lockpick / 226 jigsaw / 227 scratch
  // (EQUAL) + 228 keypad-FALSE / 229 keypad-CreateType2 (NEW) / 230 keypad-TRUE
  // + 231 rollNumber (was O229) / 232 dialLock (was O230) / 233 passDecode (NEW).
  // Keypad keys are PKc bank runs (AB §3: 11/11 REAL digit strings, 1087 ->
  // "1189"); the model judges only with the resolved string and keeps refusing
  // without it. T229 CreateType2 reads the SAME PKc lane (gate bytes @0x19ad8c/94,
  // key ldr @0x19ada0) so it takes keyText too. T228/T230 thread the Create
  // bool (FALSE iff op==228: subs r7,#0xe4 @0x19ae04 + it ne @0x19ae0a).
  // Roll judges operand ints (no text); dial's key stays REFUSED by name (the
  // @0x1a71e8 stores are script-number bytes — no digit producer).
  // (P6-AW handoff: e.op routes to the model (228/230 keypad with e.keypadBool,
  // 229 CreateType2, 231 roll, 232 dial, 233 passDecode); e.keyText carries the
  // resolved PKc string for 228/229/230/233 (AW §9.9 + §9.11: 233 was MISSING —
  // passDecode refused in-loop without it); e.args = cmdArgsOut; the release
  // rides the unchanged resolveMinigame(scp) band-relative fire.)
  const { op } = cmd;
  ctx.ev.skip = false;
  ctx.emit({ k: 'minigame', name: opName(op), args: ctx.cmdArgsOut(cmd), bytes: ctx.cmdBytesOut(cmd),
    ...((op === 228 || op === 229 || op === 230 || op === 233) ? { keyText: ctx.keyTextOf(cmd) } : {}),
    ...((op === 228 || op === 230) ? { keypadBool: op === 230 } : {}) });
  ctx.armPark(cmd, 'minigame');
}

function rop6HandleUseSpecificItem(ctx, cmd) { // INHERITED p5 op246 UseSpecificItem @0x11ca16 (exact; T H2 @0x19ad6a, was O231)
  if (ctx.gsState.useSpecificItem) ctx.gsState.useSpecificItem(i32(cmdU32(cmd, 8)));
  ctx.emit({ k: 'item', name: opName(cmd.op), args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleFlashlight(ctx, cmd) { // T renumber (was O232): EnableFlashLight @0x204e14; state parks (T poll ProcEvent_FlashLight @0x204e48)
  ctx.emit({ k: 'flashlight', args: ctx.cmdArgsOut(cmd) });
  ctx.armPark(cmd, 'flashlight');
}

function rop6HandleSpritePre(ctx, cmd) { // p5 op249 LoadPreSprite name join (exact DOWNGRADED: T gained the tail 4th read; T H2 @0x1b0cec, was O234)
  ctx.emit({ k: 'sprite-pre', args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleSubfield(ctx, cmd) { // T renumber (was O235): Map::ShowSubField @0x1c7a10 — SYNC (park byte 0)
  // [p6-AS step 4] the record arm routes in the loop (armSubfieldBand) —
  // the visual legs (Map-field stores only) stay unmodelled.
  ctx.emit({ k: 'subfield', args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleSubfieldZero(ctx) { // T: NOFETCH + LIVE H2 @0x19a882 — ShowSubField runs with ZERO args (slots cleared @0x199252-64); cnt 0
  ctx.emit({ k: 'subfield', args: [0, 0, 0] });
}

function rop6HandleTutorialRun(ctx, cmd) { // T renumber (was O237): Tutorial Run @0x1a56ec (p5 239 lane name join) — SYNC (park byte 0); cnt 0
  ctx.emit({ k: 'tutorial-run', args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleCostumeWear246(ctx, cmd) { // T renumber (was O243): GetCosData x2 + ChangeScriptCos @0x198ce4 -> StartScriptNetwork(16) @0x198d76 (tail b.w)
  // The H2 @0x19a834 skips (advance, no park) iff GetCosData(char,0,0) |
  // GetCosData(char,1,0) != 0 (2nd bl @0x19a852, orrs @0x19a856 + bne.w
  // @0x19a858 — AV48 C5: the orrs is @0x19a856, not @0x19a852); else it
  // stages (char,h,b) via ChangeScriptCos and sends task 16 (movs r1,#0x10
  // @0x198d6e). GetCosData(...,0) reads the wear array RAW ([GS+0x340];
  // story-mode O-leg @0x1a2ca8 — the theater fork reads NULL in story mode
  // and no guest writer to the flag exists, so the cbz @0x1a2c6a falls to
  // the O-leg). Fresh wear = 0 -> sends.
  const wChar = s16(cmdU16(cmd, 8));
  const wH = s16(cmdU16(cmd, 10));
  const wB = s16(cmdU16(cmd, 12));
  let wSend = true;
  if (typeof ctx.gsState.getCosData === 'function') {
    const d0 = ctx.gsState.getCosData(wChar, 0, 0) | 0;
    const d1 = ctx.gsState.getCosData(wChar, 1, 0) | 0;
    wSend = (d0 | d1) === 0;
  }
  if (!wSend) return; // the gate-failed leg: no send, no park (advance)
  // [m2-p6-core-vm-save-timer] ChangeScriptCos @T 0x198ce4 applies the LOCAL
  // writes synchronously (SetCosData(char,0,h,1) @T 0x198d08, then
  // (char,1,b,1) @T 0x198d18) before staging/sending — land them here.
  if (typeof ctx.gsState.setCosData === 'function') {
    ctx.gsState.setCosData(wChar, 0, wH, 1);
    ctx.gsState.setCosData(wChar, 1, wB, 1);
  }
  ctx.eng.netFlag = false;
  ctx.emit({ k: 'costume-wear', args: ctx.cmdArgsOut(cmd), netTask: ROP6_COSTUME_NET_TASK[cmd.op], op: cmd.op, s: wChar, h: wH, b: wB });
  ctx.armPark(cmd, 'costume');
}

function rop6HandleCostumeWear247(ctx, cmd) { // T renumber (was O244): ChangeScriptCos @0x198ce4 -> StartScriptNetwork(16) (tail b.w @0x198d76)
  const cChar = s16(cmdU16(cmd, 8));
  const cH = s16(cmdU16(cmd, 10));
  const cB = s16(cmdU16(cmd, 12));
  // [m2-p6-core-vm-save-timer] the same synchronous ChangeScriptCos writes
  // as op246 (stage-2 @T 0x19a81e-2c calls ChangeScriptCos directly).
  if (typeof ctx.gsState.setCosData === 'function') {
    ctx.gsState.setCosData(cChar, 0, cH, 1);
    ctx.gsState.setCosData(cChar, 1, cB, 1);
  }
  ctx.eng.netFlag = false;
  ctx.emit({ k: 'costume-wear', args: ctx.cmdArgsOut(cmd), netTask: ROP6_COSTUME_NET_TASK[cmd.op], op: cmd.op, s: cChar, h: cH, b: cB });
  ctx.armPark(cmd, 'costume');
}

function rop6HandleCostumeWear248(ctx, cmd) { // T renumber (was O245): ReturnScriptCosData + GetRealCosDataForNetwork x2 -> StartScriptNetwork(16) @0x19a816
  // The H2 @T 0x19a7a6 FIRST runs ReturnScriptCosData(char) @T 0x1a2f0c
  // (SetCosData(char,0,-1,1) + (char,1,-1,1)), THEN stages s = s16@8 and
  // h/b = GetRealCosDataForNetwork(char,slot,1) @T 0x1a2cbc — after the
  // return both buy slots read -1 for an in-range char, so the send stages
  // [char,-1,-1], never the pre-return costume.
  const rChar = s16(cmdU16(cmd, 8));
  if (typeof ctx.gsState.returnScriptCosData === 'function') ctx.gsState.returnScriptCosData(rChar);
  const rH = typeof ctx.gsState.getRealCosDataForNetwork === 'function' ? ctx.gsState.getRealCosDataForNetwork(rChar, 0, 1) : -1;
  const rB = typeof ctx.gsState.getRealCosDataForNetwork === 'function' ? ctx.gsState.getRealCosDataForNetwork(rChar, 1, 1) : -1;
  ctx.eng.netFlag = false;
  ctx.emit({ k: 'costume-wear', args: ctx.cmdArgsOut(cmd), netTask: ROP6_COSTUME_NET_TASK[cmd.op], op: cmd.op, s: rChar, h: rH, b: rB });
  ctx.armPark(cmd, 'costume');
}

function rop6HandleCostumeBuy(ctx, cmd) { // T renumber (was O246/O247): GetCosBuyState gates + StartScriptNetwork(17) -> netFlag park
  // [p6-AO r10p2] the triple is (char=u32@8, h=u16@12, b=u16@14):
  // T250's stage-1 fetches indexes 0/4/6 (@0x1998e4-900) to
  // [sp,#0x78]/#0x6a/#0x6c; T249's case (@0x199412-62) fetches the
  // same 0/4/6 (+ its u32@16 rides uninterpreted). The u32@8 ENCODING
  // is REFUSED (shipped values are 0x10000+ — raw char idx vs var-ref
  // needs GetScriptValue's var role, unmapped): the port reads it RAW.
  // T250's SEND GATE: the T17 send runs iff buy(char,0,h)<=1 OR
  // buy(char,1,b)<=1 (cmp #1 @0x19a712/@0x19a722 + ite; cbnz r5 @0x19a732 /
  // beq.w epilogue @0x19a736-3a — already-owned-both skips the send AND
  // the park). T249's SEND GATE: skip iff buy(char,0,h)>0 AND
  // buy(char,1,b)>0 — GetCosBuyState @0x199488/@0x1994a8, cmp #0
  // @0x19948c/@0x1994ac, ble.w @0x199498->@0x19c208 / @0x1994ae->@0x19c196,
  // the [sp,#0x1c] flag, beq.w epilogue @0x1994b4. NOTE the threshold
  // asymmetry: >0 here vs T250's >1. ON DEVICE both gates ALWAYS skip:
  // GameSwitch::GetCosBuyState is stubbed (movs r0,#2 @0x1a2e44), so
  // b0=b1=2 and the skip legs always take — the model reads the stubbed
  // gs.getCosBuyState (always 2) and advances without send or park.
  const { op } = cmd;
  const cosChar = i32(cmdU32(cmd, 8));
  const cosH = s16(cmdU16(cmd, 12));
  const cosB = s16(cmdU16(cmd, 14));
  let cosSend = true;
  let cosBuy = null;
  if ((op === 249 || op === 250) && typeof ctx.gsState.getCosBuyState === 'function') {
    const b0 = ctx.gsState.getCosBuyState(cosChar, 0, cosH);
    const b1 = ctx.gsState.getCosBuyState(cosChar, 1, cosB);
    cosBuy = { b0, b1 };
    cosSend = op === 250 ? !(b0 > 1 && b1 > 1) : !(b0 > 0 && b1 > 0);
  }
  if (!cosSend) return; // the gate-failed leg: no send, no park (advance)
  ctx.eng.netFlag = false;
  ctx.emit({ k: 'costume-buy', args: ctx.cmdArgsOut(cmd), netTask: ROP6_COSTUME_NET_TASK[op], op, char: cosChar, h: cosH, b: cosB, gate: cosBuy });
  ctx.armPark(cmd, 'costume');
}

function rop6HandleIngameState(ctx, cmd) { // T renumber (was O248): SetIngameState(u16@8 != 0 ? 3 : 2) @0x1c8e24
  // [p6-AJ] TRAP #1 FIX (T cites): @0x19ad16 `cmp r1,#0` / @0x19ad18
  // `ite ne` / @0x19ad1a `movs r1,#3` (the NE leg) / @0x19ad1c `movs r1,#2`
  // (the EQ leg) — the value is 0->2 / nonzero->3; the old emit had it
  // mirrored. (O: @0x14a548-4e, same remap.)
  ctx.emit({ k: 'ingame-state', v: s16(cmdU16(cmd, 8)) === 0 ? 2 : 3 });
}

function rop6HandleStore252(ctx, cmd) { // T renumber (was O249): Cauly 3-way @0x19aeb2: ==1 -> leg @0x19c132; ==2 -> GetInstance @0x26dee8 + veneer legs; else advance
  const v = s16(cmdU16(cmd, 8));
  ctx.emit({ k: 'store252', leg: v === 1 ? 1 : v === 2 ? 2 : 0, args: ctx.cmdArgsOut(cmd) });
}

function rop6HandleCheckUseCursor(ctx, cmd) { // CheckUseCursor @0x1484a8 (g2 @0x14a888): match -> advance; mismatch ->
  // RunEventScript(10, 1) @0x17799c — p5's op224 CheckCursorAnyFire10 lane renumbered.
  // [p6-AC/Y hunk APPLIED — re-read @0x177964 THIS round]: RunSavedScriptNum
  // `cbz r2` @0x177978 — the STORED arg2 selects the leg: op211's caller @0x14a8a4
  // passes r2=1, so the id-10 fire takes the RAW leg @0x17797a (`bl #0x13f5b0` —
  // FireScript(10) with NO add); the band add @0x177990-@0x177992 lives ONLY on
  // the arg2==0 leg. So block 10 is fired ABSOLUTE, never band+10 — the old
  // "add happens in the tail, offset 0 in standalone" note is retired.
  const items = [cmdU16(cmd, 8), cmdU16(cmd, 10), cmdU16(cmd, 12), cmdU16(cmd, 14)].map(s16);
  const r = ctx.gsState.checkUseCursor ? ctx.gsState.checkUseCursor(items) : 1;
  if (r === 0) {
    // @0x14a8a4 RunEventScript(Event, 10, FLAG-1) — fires id 10 RAW (absolute):
    // the flag-1 leg is @0x17797a, the band add @0x177990 belongs to flag-0 only.
    // [p6-AO round 12] the mismatch fire is the ExecScript lane, NOT a
    // plain FireScript: block 10 runs synchronously in execMode (the
    // denial publishes once, no parks) and resumes PAST op211 —
    // engineFireScript here returned onto op211 and replayed the
    // denial forever (PP round-12 wall: 700+ frozen taps).
    ctx.emit({ k: 'fire-script', id: 10, absolute: true });
    ctx.engineExecScript(10);
  }
  ctx.emit({ k: 'use-cursor', items, consumed: r !== 0 });
}

const GAME_CASE_HANDLERS = Object.freeze({
  60: rop6HandleNoOp, 61: rop6HandleNoOp, 75: rop6HandleNoOp, // NoOp75 @0x148e58 dead slot; 60/61 default-advance slots (cnt 0)
  62: rop6HandleStoreObj1a,
  63: rop6HandlePrintAlign,
  64: rop6HandlePrintTextStart,
  65: rop6HandlePrintInputType,
  66: rop6HandlePrintInputDefault,
  67: rop6HandlePrintWindowHide,
  68: rop6HandleTextPopup,
  69: rop6HandleMonoShow, 70: rop6HandleMonoShow, 71: rop6HandleMonoShow,
  72: rop6HandleChangeMap,
  73: rop6HandleChangeMapOffset,
  74: rop6HandleSetDefOffset,
  76: rop6HandleExitEvent, 77: rop6HandleExitEvent, 78: rop6HandleExitEvent,
  79: rop6HandleChapterClear, 197: rop6HandleChapterClear,
  80: rop6HandleParkField, 81: rop6HandleParkField, 82: rop6HandleParkField, 83: rop6HandleParkField,
  84: rop6HandleEmitField, 88: rop6HandleEmitField,
  85: rop6HandleParkFieldZoom,
  86: rop6HandleParkCamera, 87: rop6HandleParkCamera,
  89: rop6HandleCameraShake,
  90: rop6HandleParkFlashlightCam,
  91: rop6HandleParkCamera2, 92: rop6HandleParkCamera2,
  93: rop6HandleSound, 94: rop6HandleSound, 95: rop6HandleSound, 96: rop6HandleSound, 97: rop6HandleSound, 98: rop6HandleSound, 99: rop6HandleSound,
  100: rop6HandleSelectStart,
  101: rop6HandleSelectQ,
  102: rop6HandleSelectA,
  103: rop6HandleSelectShow,
  104: rop6HandleNoOp, 105: rop6HandleNoOp, // markers, consumed by the router (stage-2 = epilogue)
  106: rop6HandleCharProfile,
  107: rop6HandleInsertItemPopup, 108: rop6HandleInsertItemPopup,
  109: rop6HandleInsertItemSync,
  110: rop6HandleRemoveItem,
  111: rop6HandleSwitchExtra, 112: rop6HandleSwitchExtra,
  113: rop6HandleMenuLock,
  114: rop6HandleSaveNet, 116: rop6HandleSaveNet,
  115: rop6HandleLoad,
  117: rop6HandleLoadingView, 118: rop6HandleLoadingView,
  119: rop6HandleStore119,
  120: rop6HandleDelayFrames,
  121: rop6HandleDelayMs,
  122: rop6HandleObjMot2,
  123: rop6HandleObjMot01, 124: rop6HandleObjMot01,
  125: rop6HandleObjEmit, 128: rop6HandleObjEmit,
  126: rop6HandleObjDoor,
  127: rop6HandleStoreEventBack,
  129: rop6HandleTalkChar, 130: rop6HandleTalkChar, 131: rop6HandleTalkChar, 132: rop6HandleTalkChar, 133: rop6HandleTalkChar,
  134: rop6HandleCharPos,
  135: rop6HandleQtePark, 136: rop6HandleQtePark, 137: rop6HandleQtePark, 138: rop6HandleQtePark, 140: rop6HandleQtePark, 141: rop6HandleQtePark,
  139: rop6HandleQteTabRushSync,
  142: rop6HandleTalentBand, 151: rop6HandleTalentBand, 152: rop6HandleTalentBand, 153: rop6HandleTalentBand, 154: rop6HandleTalentBand,
  143: rop6HandleHeartBeat,
  144: rop6HandleStoreObj8,
  145: rop6HandleTalkLane, 146: rop6HandleTalkLane, 147: rop6HandleTalkLane, 148: rop6HandleTalkLane, 149: rop6HandleTalkLane, 150: rop6HandleTalkLane, 157: rop6HandleTalkLane,
  158: rop6HandleFadeState, 159: rop6HandleFadeState, 160: rop6HandleFadeState, 161: rop6HandleFadeState, 162: rop6HandleFadeState,
  163: rop6HandleEffectPark, 164: rop6HandleEffectPark, 169: rop6HandleEffectPark,
  165: rop6HandleEffectSync, 166: rop6HandleEffectSync, 172: rop6HandleEffectSync,
  167: rop6HandleCover, 168: rop6HandleCover,
  170: rop6HandleNoOp, 177: rop6HandleNoOp, 178: rop6HandleNoOp, 179: rop6HandleNoOp, 187: rop6HandleNoOp, // dead dispatch slots (advance)
  171: rop6HandleEffectPark, 173: rop6HandleEffectPark, 175: rop6HandleEffectPark, 176: rop6HandleEffectPark,
  174: rop6HandleEffectGray,
  180: rop6HandleFocusLineVib,
  181: rop6HandleDisableFocusLine,
  182: rop6HandleEffSprite, 183: rop6HandleEffSprite,
  184: rop6HandleEffSpriteDel,
  188: rop6HandleEffWait,
  189: rop6HandleStartStaff,
  190: rop6HandleCutIn, 191: rop6HandleCutIn,
  192: rop6HandleStopSkip,
  193: rop6HandleSetHeadSlot,
  194: rop6HandlePassChar,
  195: rop6HandleSwitchEvent,
  196: rop6HandleSetHeadSeq,
  198: rop6HandleRunExtraSave,
  199: rop6HandleChallengeCnt,
  200: rop6HandleSwitchSummary,
  201: rop6HandleFieldDiff,
  202: rop6HandleGetCharProfile, 205: rop6HandleGetCharProfile,
  204: rop6HandleGetEpiState,
  211: rop6HandleCheckUseCursor,
  213: rop6HandleTimer, 214: rop6HandleTimer, 215: rop6HandleTimer, 216: rop6HandleTimer, 217: rop6HandleTimer, 218: rop6HandleTimer, 219: rop6HandleTimer,
  220: rop6HandleGoalSet, 223: rop6HandleGoalSet,
  221: rop6HandleGoalShow,
  222: rop6HandleNoOp, // NoOp222 (advance; 13 corpus commands)
  224: rop6HandleHintShow,
  225: rop6HandleMinigame, 226: rop6HandleMinigame, 227: rop6HandleMinigame, 228: rop6HandleMinigame, 229: rop6HandleMinigame, 230: rop6HandleMinigame, 231: rop6HandleMinigame, 232: rop6HandleMinigame, 233: rop6HandleMinigame,
  234: rop6HandleUseSpecificItem,
  235: rop6HandleFlashlight,
  236: rop6HandleNoOp, // T dead slot (NOFETCH + EP; O236's ShowSubField moved to T238)
  237: rop6HandleSpritePre,
  238: rop6HandleSubfield,
  239: rop6HandleSubfieldZero,
  240: rop6HandleTutorialRun,
  241: rop6HandleNoOp, 242: rop6HandleNoOp, 243: rop6HandleNoOp, 244: rop6HandleNoOp, 245: rop6HandleNoOp, // T dead slots (NOFETCH + EP)
  246: rop6HandleCostumeWear246,
  247: rop6HandleCostumeWear247,
  248: rop6HandleCostumeWear248,
  249: rop6HandleCostumeBuy, 250: rop6HandleCostumeBuy,
  251: rop6HandleIngameState,
  252: rop6HandleStore252,
});

function rop6BindDefaultGsSwitchSelect(gsState, defGs) {
  if (!gsState.getSwitchSelectBef && defGs.getSwitchSelectBef) gsState.getSwitchSelectBef = (id, row = null) => defGs.getSwitchSelectBef(id, row);
  if (!gsState.getSwitchSelectCur && defGs.getSwitchSelectCur) gsState.getSwitchSelectCur = (id, row = null) => defGs.getSwitchSelectCur(id, row);
  if (!gsState.setSwitchSelectCur && defGs.setSwitchSelectCur) gsState.setSwitchSelectCur = (id, row, val = 1) => defGs.setSwitchSelectCur(id, row, val);
}

function rop6IsFirstAnsSel(sel) {
  return sel.seconds !== -1 && sel.defaultBranch !== -1;
}

function rop6CreateRand32(rng) {
  if (typeof rng !== 'function') return rop6MakeLcg();
  const a = rng(); const b = rng(); const c = rng();
  return a === b && b === c ? rop6MakeLcg() : rng;
}

function rop6VmBuildSetup(st) {
  // trap #5: a PINNED constant rng is replaced by an LCG (a frozen draw would
  // park every RandN arm forever); a real generator is used as given.
  st.rand32 = rop6CreateRand32(st.rng);

  // ---- range table (MapScriptToFile @0x200785): chunk-1 databank head ----
  st.rangeTable = (() => {
    const { stream, bank } = st.chunks.get(1);
    const u16e = (o) => stream[bank + o] | (stream[bank + o + 1] << 8);
    const u32e = (o) => u32(stream[bank + o] | (stream[bank + o + 1] << 8) | (stream[bank + o + 2] << 16) | (stream[bank + o + 3] << 24));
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
  })();
  st.stagedMaxFile = Math.max(...st.chunks.keys()) - 1;
  st.mapScriptToFile = (id) => {
    const sid = i32(id);
    if (sid < 1000) return 0; // @0x200790 bge — NO sign arm in p6 (p5 had negative-id lanes)
    for (const e of st.rangeTable) if (sid >= e.lo && sid <= e.hi) return e.file;
    return -1;
  };
  st.selectControl = (id) => (i32(id) >= 1000 ? 0 : 1); // @0x200179 ite ge

  // ---- per-chunk lazy parse (MapScriptMem @0x200615 + SearchScriptNo @0x200081) ----
  st.markerCount = (raw) => {
    const s = raw.stream;
    const bank = raw.bank;
    let n = 0;
    let at = 0;
    while (at < bank) {
      if ((s[at] | (s[at + 1] << 8)) === 1) n++;
      at += 8 + s[at + 2];
    }
    return n;
  };
  st.parsed = new Map();
  st.ensure = (idx) => {
    let p = st.parsed.get(idx);
    if (p) return p;
    const raw = st.chunks.get(idx);
    if (!raw) return null;
    const { blocks } = parseRoP6Script(raw.stream, { bank: raw.bank, count: st.markerCount(raw), chunkIndex: idx });
    for (const b of blocks) {
      const byAt = new Map();
      const cmds = b.commands;
      for (let i = 0; i < cmds.length; i += 1) {
        const c = cmds[i];
        c.bytes = raw.stream;
        if (!byAt.has(c.at)) byAt.set(c.at, i);
      }
      b.byAt = byAt;
    }
    const byId = new Map();
    for (const b of blocks) if (b.id != null && !byId.has(b.id)) byId.set(b.id, b);
    p = { blocks, byId, bank: raw.bank, stream: raw.stream };
    st.parsed.set(idx, p);
    return p;
  };
  st.ensure(1); // InitScriptEngine loads file 0 (p5 boot-lane shape)

  // ---- local item table (Item singleton @0x14d968; a GameSwitch sibling) ----
  // InsertItem @0x14daa0 appends idx into the first of 9 i16 slots (+4..+0x24,
  // stride 4) that holds -1 (empty): `cmp r1,#0; blt` @0x14daa6 rejects idx<0,
  // `cmp r6,#9` @0x14dab8 rejects a full inventory (returns 1, no write), else
  // `strh r4,[r6,#4]` @0x14dad0 stores it. RemoveItemIdx @0x14daf8 scans for the
  // first equal slot @0x14db10 and compacts via @0x14d978 @0x14db1a. IsHaveItemIdx
  // @0x14de70 returns 1 iff idx is in any slot (movs 1 @0x14de86 / movs 0 @0x14de82).
  // Only these LOCAL writers change it (no ServerData leg); a host that carries a
  // real Item store overrides all three.
  // THE ITEMGOT LANE (named — round-5 gate H8; the port no longer drops it):
  // after the strh, InsertItem @0x14dad2 calls GameSwitch::GetItemGotSwitch @0x150bd8
  // (idx >= 0x3e8 -> -1 @0x150bee; else a 1-bit pool at GS+0x31b0e through the SAME
  // MSB-first GetBitSwitch @0x150190 as the event table, `rsb #7 / lsl` @0x1501aa),
  // computes first = (got == 0) via `rsbs r0,r0,#1 / it lo / movs lo #0` @0x14dade-e0
  // (TRAP #1: the `it lo` read with its legs), stores that flag into the slot's
  // record byte @0x14dae4 `strb r0,[r6,#6]`, and calls SetItemGotSwitch(idx, 1)
  // @0x151381 — which writes the pool bit ONLY when not already got (@0x151396 beq
  // @0x1513d2 skips `bl SetBitSwitch` @0x1501b8) and on that first got tail-calls
  // AddChallengeCnt @0x151194 (`b.w` @0x1513ce); the already-got leg instead routes
  // ServerData::AddSendDataForServer(kind 5) @0x14ff94 — the SERVER-QUEUE lane,
  // which offline never sends and changes NOTHING LOCAL (named here, not silent).
  // The pool PERSISTS offline: SaveChallengeData @0x150430 memcpy leg 5 copies
  // 0x7e bytes @GS+0x31b0e (@0x1504a0 movw #0x1b0e / movt #3) into the A-file
  // challenge sub-slot at bytes 953..1078 (0x33+0x320+0x33+0x33 of preceding legs),
  // so writing the bit through `gs.challenge` round-trips with the save.
  // The insert leg is surfaced as an {k:'item-got', idx, first} event.
  st.ITEMGOT_MAX = 1000; // @0x150bdc cmp #0x3e8
  st.ITEMGOT_POOL_OFF = 953; // into gs.challenge: the @GS+0x31b0e leg's position
  st.itemGotBit = (idx) => ({ byte: st.ITEMGOT_POOL_OFF + (idx >> 3), mask: 1 << (7 - (idx & 7)) }); // MSB-first @0x1501aa
  st.itemSlots = []; // live i16 inventory (empty slot == absent; order is not observable)
  // [p6-AO round 10] the per-slot first-got flags (u8 [Item+6+4i]): InitInven
  // zeroes them (@0x14d96c strb), InsertItem stores first=(1-IsItemGot)?1:0
  // with the `it lo` clamp (@0x14dad2-e4), RemoveSlotIdx compacts them with
  // the ids (@0x14d9b2 strb — the "no port carrier" note below is RETIRED),
  // SaveInven persists them (@0x14df1c-26) and LoadInven normalizes to
  // (b==1)?1:0 (@0x14df64-6a). Rides itemSlots 1:1 (same splice points).
  st.itemFirst = [];
  // [p6-AS step 7] H-CH2/H-CH3: the Item cursor bytes (Item::Init @0x14d9e8 ->
  // InitCursorValue @0x14d9d4: [0x2a]=0xff, [0x29]=0, [0x28]=0xff; then
  // InitItemCursor @0x14dca4: [0x2b]=0). useFlag/armedSlot are the HUD/inven
  // arm; a28 lands on use/pass fire (UseItem @0x1598cc / PassItem @0x159862 —
  // [p6-AO round 10 step b]); b2b rides along unmodelled past init.
  st.itemCursor = { a28: 0xff, useFlag: 0, armedSlot: 0xff, b2b: 0 };
  // [p6-AS step 7] H-CH2: the port's [InvenGame+0x4b4] mirror (the merge's
  // u32 SET_12+0xc script, `str.w [r5,#0x4b4]` @0x14dc74). Fresh -1 is
  // ASSUMED (the InvenGame ctor is unread — `rop6-merge-4b4-fresh`); it only
  // surfaces on the empty-slot 0-exit, which the guarded UI never reaches.
  st.lastMerge = { script: -1, row: -1, rc: 0 };
}

function rop6VmBuildItemModel(st) {
  st.itemModel = {
    insertItem: (idx) => {
      if (idx < 0) return { inserted: false, first: false, rc: 0 }; // @0x14daa6 blt
      if (st.itemSlots.length >= 9) { // @0x14dab8 full -> no write, no got leg; native returns 1, ROP6-B05 returns 0
        const fixed = applyRoP6Patch(st.sessionPatchPolicy, 'ROP6-B05', 'vm.insertItemFullReturn', { idx, count: st.itemSlots.length });
        return { inserted: false, first: false, rc: fixed ? 0 : 1 };
      }
      st.itemSlots.push(idx); // @0x14dad0 strh
      let first = false;
      if (idx < st.ITEMGOT_MAX && st.defGs.challenge) {
        const prev = st.itemModel.isItemGot(idx); // @0x150bd8 (fresh pool 0)
        first = prev === 0; // device: r0 = 1-prev, `it lo` clamps (2 from the -1 leg) to 0 @0x14dada-e0 — identical for prev in {0,1,-1}
        st.itemFirst.push(first ? 1 : 0); // strb [r6,#6] @0x14dae4
      } else {
        st.itemFirst.push(0); // no got pool (synthetic): the device always has one; fail-closed 0
      }
      if (first) {
        const { byte, mask } = st.itemGotBit(idx);
        st.defGs.challenge[byte] |= mask; // SetBitSwitch @0x1501b8 (only when not yet got @0x151396)
        // [p6-AS step 5] H-BE1: the first-got leg tails
        // b.w AddChallengeCnt @0x151194 @0x1513ce with challenge id
        // CONSTANT 18 (r1 = movs #0x12 @0x1513c0, r2 = movs #1
        // @0x1513c2 — re-read this round; the port's spray of the item
        // index was wrong — BE-challenges §1)
        st.challengeModel.addChallengeCnt(18, 1);
        // already-got: the engine's AddSendDataForServer @0x14ff94 leg is server-queue only.
      }
      return { inserted: true, first, rc: 1 };
    },
    // [p6-AO round 11] H-LX1-1: Item::RemoveItemIdx routes through
    // RemoveSlotIdx (T bl @0x19e342 -> @0x19e1a0; O @0x14daf8) — so the
    // op110 path disarms when it removes the armed slot ([0x2a]=0xff
    // @0x19e1f2-4, useFlag UNTOUCHED) and compacts with it. Under ROP6-B05,
    // re-checks index `i` so consecutive duplicates are not skipped.
    removeItemIdx: (idx) => {
      for (let i = 0; i < st.itemSlots.length; i += 1) { // the 0..8 scan @0x19e326-48
        if (st.itemSlots[i] === idx) {
          st.itemModel.removeSlotIdx(i);
          if (i < st.itemSlots.length && st.itemSlots[i] === idx
            && applyRoP6Patch(st.sessionPatchPolicy, 'ROP6-B05', 'vm.removeItemIdxConsecutiveDup', { idx, slot: i })) {
            i -= 1;
          }
        }
      }
    },
    isHaveItemIdx: (idx) => (st.itemSlots.includes(idx) ? 1 : 0), // @0x14de70/@0x14de86
    isItemGot: (idx) => {
      if (idx < 0 || idx >= st.ITEMGOT_MAX) return -1; // @0x150bee
      if (!st.defGs.challenge) return -1;
      const { byte, mask } = st.itemGotBit(idx);
      return (st.defGs.challenge[byte] & mask) ? 1 : 0;
    },
    // [p6-AS step 7] H-CH2: Item::RemoveSlotIdx @0x14d978 — disarm when the
    // removed slot IS the armed one ([0x2a]==slot -> 0xff @0x14d9ca-cc); under
    // ROP6-B05, also decrement armedSlot when slot < armedSlot and keep
    // compaction bounded to 0..8 with slot 8 cleared cleanly.
    removeSlotIdx: (slot) => {
      if (!Number.isInteger(slot)) return;
      if (st.itemCursor.armedSlot === slot) {
        st.itemCursor.armedSlot = 0xff;
      } else if (slot >= 0 && slot < st.itemSlots.length && st.itemCursor.armedSlot !== 0xff && st.itemCursor.armedSlot > slot
        && applyRoP6Patch(st.sessionPatchPolicy, 'ROP6-B05', 'vm.removeSlotIdxArmedDecrement', { slot, armedSlot: st.itemCursor.armedSlot })) {
        st.itemCursor.armedSlot -= 1;
      }
      if (slot < 0 || slot > 8) return;
      if (slot < st.itemSlots.length) { st.itemSlots.splice(slot, 1); st.itemFirst.splice(slot, 1); }
    },
    // [p6-AS step 7] H-CH3: Item::GetItemGotCnt @0x14de54 — slots scanned
    // from 0 until the first -1 (the beq @0x14de64 exits early; `cmp #9`
    // @0x14de66 caps). Removes compact, so the prefix length IS the count.
    itemGotCount: () => st.itemSlots.length,
    // [p6-AS step 7] H-CH3: Item::GetSlotIdxByItemIdx @0x14de8c — the LAST
    // slot holding idx (no early exit; -1 default @0x14de8e).
    slotIdxByItemIdx: (idx) => {
      let at = -1;
      for (let s = 0; s < st.itemSlots.length; s += 1) if (st.itemSlots[s] === idx) at = s;
      return at;
    },
    // [p6-AS step 7] H-CH3: Item::UseSpecificItem @0x14deb0 — idx==-1 (full
    // r1, before the sxth) disarms ([0x29]=0, [0x2a]=-1, [0x28]=0xff
    // @0x14dedc-e8); else IsHaveItemIdx @0x14de70 ==0 -> silent return
    // (@0x14dec0-22), GetSlotIdxByItemIdx -1 -> silent return (@0x14decc-ce),
    // else [0x2a]=slot, [0x29]=1 (@0x14ded0-d6; T @0x19e6f8-6fe).
    // (Script NEVER arms: all 294 T-op234 sites carry -1 — own corpus
    // census this round, retiring the "3 shipped calls arm" note. Arms
    // arrive only via the session/facade (the UI path) — census-neutral.)
    useSpecificItem: (idx) => {
      if (!Number.isInteger(idx)) return { armed: false };
      const w = idx | 0; // the device's r1 is 32-bit (the adds/beq @0x14deb2-4 sees the full word — u32 0xffffffff disarms)
      if (w === -1) {
        st.itemCursor.useFlag = 0; st.itemCursor.armedSlot = 0xff; st.itemCursor.a28 = 0xff;
        return { armed: false };
      }
      const id = (w << 16) >> 16; // sxth @0x14deba (the u32 operand narrows)
      if (st.itemModel.isHaveItemIdx(id) !== 1) return { armed: false };
      const slot = st.itemModel.slotIdxByItemIdx(id);
      if (slot === -1) return { armed: false };
      st.itemCursor.armedSlot = slot;
      st.itemCursor.useFlag = 1;
      return { armed: true, slot };
    },
    // [p6-AS step 7] H-CH1: the ChangeItemToggleBut @0x15e44c store leg —
    // [Item+0x29] = button^1 (`eors r2,r1; strb [r3,#0x29]` @0x15e45e-60;
    // TogOn passes 1, TogOff 0). The anims + PlayUISoundFx are the UI's.
    setItemUseFlag: (button) => {
      st.itemCursor.useFlag = (button ? 1 : 0) ^ 1;
      return { useFlag: st.itemCursor.useFlag };
    },
    // [p6-AS step 7] H-CG1: Item::InitCursorValue @0x14d9d4 (the state-6
    // leg: [0x2a]=0xff, [0x29]=0, [0x28]=0xff @0x14d9d4-e0).
    initItemCursor: () => {
      st.itemCursor.useFlag = 0; st.itemCursor.armedSlot = 0xff; st.itemCursor.a28 = 0xff;
    },
    itemCursorState: () => ({ ...st.itemCursor }),
    // [p6-AO round 11] H-LX1-1: the LIVE cursor queries (T re-reads this
    // round; O: @0x1483ed/@0x1484a8). Inside itemModel so they win the
    // gsState spread over the fresh-frozen pair — and they answer
    // IDENTICALLY while armedSlot is 0xff (nothing arms in script, so
    // zero walker drift). Named deviation: the device indexes a fixed
    // 9-wide array; the port compacts — `undefined` fails closed (0).
    checkCursor: (arg) => { // GameScript::CheckCursor @0x198ab1
      if (arg === -1) return (st.itemCursor.armedSlot === 0xff || st.itemCursor.useFlag === 0) ? 1 : 0; // @0x198ae8-0x198b0a (rsbs+`it lo` exact; the port's useFlag is 0/1 so the >1 leg never differs)
      if (arg < 0) return 0; // @0x198ab4-6
      if (st.itemCursor.armedSlot === 0xff) return 0; // @0x198ac0-6
      if (st.itemCursor.useFlag === 0) return 0; // @0x198ac8-4c
      return (st.itemSlots[st.itemCursor.armedSlot] === arg) ? 1 : 0; // @0x198ace-4a, ADC ==, TRAP-1 CLEAN (sxtb+bx only after)
    },
    // [p6-HT] GameScript::CheckPassChar(short c) T @0x198b50: `ldrsb r0,
    // [Item+0x28]` @0x198b58 (slot 0x9ef7d8 -> Singleton<Item>::_pInstance
    // @0xa06910), `subs; rsbs; adc` @0x198b5c-60 = (a28 == c), then `bx lr`
    // (no remap, trap #1 clean). a28 = the pass char PassItem wrote
    // (GetPassCharIndex of the zone) or 0xff (-1) after a USE.
    checkPassChar: (c) => ((st.itemCursor.a28 > 0x7f ? st.itemCursor.a28 - 0x100 : st.itemCursor.a28) === c ? 1 : 0),
    checkUseCursor: (items) => { // GameScript::CheckUseCursor @0x198b6d (count=4 per the op211 g2 call shape)
      if (st.itemCursor.armedSlot === 0xff) return 1; // @0x198b76-7c
      if (st.itemCursor.useFlag === 0) return 1; // @0x198b7e-82
      if (!Array.isArray(items)) return 0; // no list (never from op211 — always a 4-array): device-exact 0, the count<=0 leg @0x198b84-86 (AV52 D2)
      const id = st.itemSlots[st.itemCursor.armedSlot]; // number|undefined (compacted; undefined fails closed)
      if (!Number.isInteger(id)) return 0;
      for (const it of items) { if (it === -1) continue; if (id === it) return 1; } // @0x198b96-0x198ba8
      return 0; // @0x198baa -> op211 fires block 10 absolute (the existing fire below)
    },
  };

  // ---- local challenge grade table (GameSwitch 2-bit slots @GS+0x3202a) ----
  // GetChallengeGrade @0x150d3c: id<0 -> -1 (@0x150d44 blt), id>=GetChallengeTotalCount
  // -> -1 (@0x150d4c blt past @0x150d4e), else a 2-bit grade read via Get2BitSwitch
  // @0x15012c out of GS+0x3202a. The count is GameUtilXls::GetXlsCount(CHALLENGE field
  // 0x13) @0x150c88 = the shipped CHALLENGE sheet, 99 rows (G-tables.md). In the
  // FRESH singleton every grade slot is 0 — InitChallengeGradeSToCESs @0x150cb6 writes
  // Set2BitSwitch(0) for every row — and grades rise ONLY via the server
  // (SetChallengeGrade @0x150d10 has no local caller: 13/13 xrefs are
  // server/error legs — BE-challenges §1; the old note claiming op199
  // raises a slot was wrong). So the honest FRESH answer is 0 for an
  // in-range id (never a win: 0 = "no medal"), read from the leg-1 pool
  // through defGs (faithful if a server-set save ever loads).
  // A host carrying real challenge state overrides getChallengeGrade via gameState.
  st.ROP6_CHALLENGE_GRADE_TOTAL = 99; // CHALLENGE 99 rows @0x150c88 (field 0x13)
  st.challengeCnt = []; // op199 AddChallengeCnt local writes (observed; grade stays fresh)
}

function rop6VmBuildChallengeState(st) {
  st.challengeModel = {
    getChallengeGrade: (id) => (id < 0 || id >= st.ROP6_CHALLENGE_GRADE_TOTAL ? -1 : (st.defGs.getChallengeGrade ? st.defGs.getChallengeGrade(id) : 0)),
    // [p6-AS step 5] H-BE2: the MEDAL COUNTER is written where the engine
    // writes it: the i32 at GS+0x31ca4 + 4*id (`add.w r3,r4,#0xc600;
    // add.w r3,#0x128` = id + 0xc728 @0x1511ba/@0x1511c0,
    // `add.w r3,r5,r3,lsl#2` + `ldr/str [r3,#4]` @0x1511c4-cc) — inside
    // SaveChallengeData leg 2 (@0x150450-68, 0x320 bytes), so it PERSISTS
    // in the A-file challenge slot (payload 51..850). save.js now runs the
    // whole @0x151194 (max guard bge @0x1511b8, threshold blt @0x1511d0,
    // rewardable/newread legs, NO grade write — @0x151164 is
    // SetChallRewardable, NOT "SetChallengeGrade"; @0x150d80 is
    // GetChallengeCnt, NOT "GetChallengeInfo"). Tiers arrive row-live
    // from SET_19 through gsState.challengeTiers (the boot seam; null =
    // sheet absent -> counter-only). Crossed legs emit the pop
    // (ShowChallPop @0x150e40, delta>0 only @0x1511e8-1f0) and the
    // server-post marker (StartNetwork kind 0x29 @0x151268-74) for the host.
    addChallengeCnt: (id, delta = 1) => {
      st.challengeCnt.push(id);
      if (!(id >= 0 && id < st.ROP6_CHALLENGE_GRADE_TOTAL) || !st.defGs.addChallengeCnt) return { refused: `rop6-challenge-cnt-id-${String(id)} (outside the 99-row sheet @0x150c88 / the 200-word leg @GS+0x31ca4 @0x150450)` };
      const tiers = typeof st.gsState.challengeTiers === 'function' ? st.gsState.challengeTiers(id) : null;
      const legs = st.defGs.addChallengeCnt(id, delta, tiers);
      if (legs && legs.crossed && delta > 0) st.emit({ k: 'challenge-pop', id });
      if (legs && legs.crossed) st.emit({ k: 'challenge-server-post', id });
      return legs;
    },
  };

  // ---- game state seam ----
  st.defGs = st.gs || createRoP6GameSwitch({ patchPolicy: st.sessionPatchPolicy });
  st.gsState = {
    ...freshGameState(), ...st.itemModel, ...st.challengeModel, ...st.gameState,
  };
  if (!st.gsState.getSwitchEvent) st.gsState.getSwitchEvent = (id) => st.defGs.getSwitchEvent(id);
  if (!st.gsState.setSwitchEvent) st.gsState.setSwitchEvent = (id, v) => st.defGs.setSwitchEvent(id, v);
  // [p6-AS step 6] H-CB1/H-CC2/H-CD2/F-LOOP1: the save-lane fallbacks — the
  // typed pools live on defGs (the REAL save in play, a fresh store in the
  // census); host adapters ride gsState when the boot provides them.
  if (!st.gsState.setSwitchSummary) st.gsState.setSwitchSummary = (idx, set18) => st.defGs.setSwitchSummary(idx, set18 ?? st.gsState.summarySet18 ?? null);
  if (!st.gsState.setSwitchExtra) st.gsState.setSwitchExtra = (kind, id, v, counts) => st.defGs.setSwitchExtra(kind, id, v, counts ?? st.gsState.extraCounts ?? null);
  // [P6-C11] GameSwitch::GetSwitchExtra(kind, id) THEATER @0x1a1850 (O @0x150ad8): -1 when
  // kind > 2 (uxtb/cmp #2/bhi @0x1a185c-60), id < 0 (@0x1a1862-64) or id >= GetAllExtraCount(kind)
  // (@0x1a1866-68; GetXlsCount(kind + 0x14) @0x1a1830-46 = SET_20/21/22 rows, 103/30/30 shipped);
  // else the 2-bit pool GS+0x31c0e+51*kind (@0x1a186a-80) via Get2BitSwitch @0x1a0e68:
  // 0 fresh, 1 unlocked (op198), 2 viewed (CollectionMenu release @0x1bb3f4-0x1bb40a).
  if (!st.gsState.getSwitchExtra) st.gsState.getSwitchExtra = (kind, id, counts) => st.defGs.getSwitchExtra(kind, id, counts ?? st.gsState.extraCounts ?? null);
  if (!st.gsState.setHintShow) st.gsState.setHintShow = (id) => st.defGs.setHintShow(id);
  if (!st.gsState.getGoalIdx) st.gsState.getGoalIdx = () => st.defGs.getGoalIdx();
  // [p6-AO r10p2] T249/T250's send gates read defGs.getCosBuyState — the
  // STUBBED always-2 (@0x1a2e44), so on device both gates always skip. (The
  // pool + setCosBuyState stay as the T17 write side, unread.) A host fake
  // injected via gameState.getCosBuyState exercises the >0/>1 gate logic.
  if (!st.gsState.getCosBuyState) st.gsState.getCosBuyState = (c, s, h) => st.defGs.getCosBuyState(c, s, h);
  // [p6-AO r10p2] T246's gate and T248's h/b read the live wear/data arrays
  // (GetCosData @0x1a2c40 / GetRealCosDataForNetwork @0x1a2cbc, story O-legs).
  if (!st.gsState.getCosData) st.gsState.getCosData = (c, s, t) => st.defGs.getCosData(c, s, t);
  if (!st.gsState.getRealCosDataForNetwork) st.gsState.getRealCosDataForNetwork = (c, s, t) => st.defGs.getRealCosDataForNetwork(c, s, t);
  // [m2-p6-core-vm-save-timer] the costume writes + ShowGoal + object-switch
  // fallbacks (the save.js GameSwitch methods; a host override via gameState
  // still wins): ChangeScriptCos's synchronous SetCosData legs, op248's
  // ReturnScriptCosData, op221's GetShowGoal, ops122-126's span pools.
  for (const name of ['setCosData', 'returnScriptCosData', 'getShowGoal', 'setShowGoal', 'getSwitchCharProfile',
    'setSwitchObjMotion', 'getSwitchObjMotion', 'setSwitchObjDoorOpen', 'getSwitchObjDoorOpen',
    'setSwitchObjOnAndMotion', 'getObjOnBit', 'setObjShowBit', 'getObjShowBit', 'setCurMap']) {
    if (!st.gsState[name]) st.gsState[name] = (...args) => st.defGs[name](...args);
  }
  // [p6-HT] op194's store had NO fallback (the pass slots never moved): T
  // case @0x19b4a6 sxtb's the fetched bytes 1/2/3 (sl/fp/sb @0x19b4a8-b0)
  // into SetSwitchPassChar(GS, c, on, mot) @0x1a1680; byte 0 is the popup
  // flag (ip). The SET_13 adapter rides gsState.passCharTable (boot seam).
  if (!st.gsState.setSwitchPassChar && st.defGs.setSwitchPassChar) {
    st.gsState.setSwitchPassChar = (pop, c, on, mot) => st.defGs.setSwitchPassChar(s8(c & 0xff), s8(on & 0xff), s8(mot & 0xff), st.gsState.passCharTable ?? null);
  }
  rop6BindDefaultGsSwitchSelect(st.gsState, st.defGs);

  // ---- engine singleton (ROP6_VM_ENG) ----
  st.eng = {
    flags: 0, pending: 0, queue: [], stacked: [],
    groupOpen: false, // [eng+0x18]
    threadOps: [], // [eng+0x1c] u32 slots, [eng+0x33c] count
    sametimeOps: [], sametimeFlag: false, // [eng+0x340]/[eng+0x344]
    netFlag: true, // [eng+0x36d] (GetInstance armed true; parks done iff true)
  };
  // ---- controls (ChangeControl @0x200131): control 1 = ids < 1000 ----
  st.controls = [
    { file: 0, loaded: false },
    { file: 0, loaded: false },
  ];
  st.gstate = { defOffset: 0, defLocked: false }; // [ev+4]/[ev+8] @0x176461
  // [p6-AJ] THE IngameEvent+4 ONE-SHOT STATE BYTE — Singleton<IngameEvent>::
  // _pInstance @0x9537e4 (`.dynsym` object, distinct from Singleton<Event>
  // @0x9538b0 whose +4 word is gstate.defOffset above). Arm writers on the
  // IngameEvent instance: ChangeMap @0x15f30c (`movs r4,#1; strb r4,[r0,#4]`,
  // ops 72/73) and ExitEvent @0x15f324 (`strb r1,[r0,#4]`, ops 76->4 /
  // 77->2 / 78->3 / 79->4); IngameEvent::Init @0x16175c zeroes it (`strb
  // r2(0),[r3,#4]`). Consumer: IngameEvent::Proc @0x1650b4, run EVERY FRAME by
  // IngameMain::Run @0x1761de-e4 ONLY while the stored state (IngameMain+0x14)
  // is 1 — the state the IngameEvent+4 leg of every scripted fire restores
  // (@0x177982-84 `movs r1,#1; bl SetIngameState`). Proc @0x1650e4 reads
  // `ldrsb r3,[r4,#4]`, dispatches the tbb above, and ALWAYS clears
  // @0x165102. The loop/census consume it at scene end (the frame Proc would
  // run on): arm 1 = the field re-show / map-first fire (state 6 -> LoadIngame-
  // State @0x177638 -> Map::ShowField -> RunMapFirstScript tail @0x177ae6);
  // arms 2/3/4 = scene-EXIT transitions, NO field fire. Fresh = 0 per Init.
  st.ingame = { arm: 0 };
  // ---- script object ----
  st.sc = {
    cursor: -1, state: 0, sticky: 0, pump: 7, flag: 0, tfWord: 0,
    file16: 0, u12: 0, block: null, counter18: 0, counter6c: 0,
    control: 1, chunk: 1, stack: [], execMode: false,
    waiterHead: null, // [this+0x74] — first installer cmd
    waiterTail: null, // [this+0x78] chain
    global: Array.from({ length: ROP6_VM_GLOBAL_SLOTS }, () => 0), // [this+0x108]
    locals: [], // frames of 8 u32 slots ([this+0x7c] chain)
  };
}

function rop6VmBuildEventState(st) {
  // ---- observable game-event state (p6 owner classes: PrintTalk / EventSelect /
  // EventFade / MiniGame_QTE / Talent / EventMapMission — one busy byte per kind) ----
  st.ev = {
    skip: false, // SetSkip @0x15f380 call sites
    // [p6-AS step 6] H-CF1b: the auto mode (ChangeAutoMode @0x15f59c — the
    // toggle; ProcAutoMode @0x160e1e reads it, unmodelled), the backlog-UI
    // open state (StartBacklog @0x15df30 call sites — a BOOL, separate from
    // the H-CB3 log array below), and the staff-credit speed word
    // (PressStaff @0x16352c; the credits painter reads it, unmodelled).
    // Fresh = bss zeros (skip precedent).
    auto: false,
    backlogOpen: false,
    staffWord: 0,
    print: { nameId: -1, prevNameId: -1, text: null, voice: -1, typing: false, ack: false, align: 0, inputMode: 0, autoTimer: 0, popup: false, popupText: null },
    // EventSelect::Init T @0x1b3bf0 (CreateInstance @0x1b4774): +0x31=-1, +0x12=-1,
    // +0x30=0; the flag/rows/seconds bytes have no Init store (unobservable before
    // the first op100).
    select: { open: false, id: -1, start: null, formFlag: 0, rowCount: 2, seconds: 0, defaultBranch: -1, highlighted: -1, confirmLocked: false, question: null, answers: [], answer: null },
    busy: {}, // kind -> armed parks
    stores: {}, // refused-owner singleton stores (round-2 §5): obj+0x1a/+0x4/+0x8/+0x10/+0x32c/+0x330
    fades: [null, null], // layer0/1 = {flag, args} — channels per @0x14b51e
    backlog: [],
    goalIdx: -1,
  };
  // ---- [p6-AS step 6] the op142 ProcessStart gate (RETRACT of the step-5
  // `talent-show-rescue` assumption; BB-belts.md §8 + AO-play4 step 6 carry the
  // full byte proof). EventTalent::ProcessStart @0x15a68c releases iff NO
  // visible form-0x17 or s8 +0x274 > 4 (@0x15a6b4-6be gate); the fresh form
  // (OnConstruct->SetState(0) @0x15c2b0) parks at 0 and NOTHING on the fresh
  // path starts ANY sprite motion (s0 = four Show(1) + SetStartPnl(true)
  // @0x15b85c-8ae, whose true legs are ALL Show(1) @0x15a89c-8c4 — the four
  // ChangeState(2) calls @0x15a842-98 sit on false legs only), so no sprite-
  // end can fire: neither the _sgColorBack rescue (bl QuitGameStart @0x15bc92,
  // needs a color-back motion-0 end) nor the _sgStart SetState(19) legs
  // (@0x15be22-28, need a _sgStart motion end + EventTalent+4==2; fresh +4
  // is 0 @0x15cdd6) is reachable — a held op142 is device-true and stops BY
  // NAME here, never auto-releases. Mirror of the loop's shadow (same
  // transition table; the form is never destroyed, so both persist across
  // fireBlocks within the session).
  st.talent = {
    shadow: 0, // the +0x274 mirror (fresh 0; op145->7; fire->5; op151/152->0; op153->17; op154->15|16 by operand)
    // [p6-AO round 10] the op151 retry hold: RestartTalent @0x15c568 arms
    // [form+0x2ec] + SetState(0), and the park releases ONLY through
    // Talent::QuitGameStart @0x15bc54 (the retry verb below) or a kind-level
    // release (any shadow>4 transition / closer completion clears this).
    // Exactly 2 QuitGameStart callers exist (xref: the state-4/16 bpl leg
    // @0x15b8d0 + the colorBack motion-0 end @0x15bc92) — NO script op calls
    // it, so the census never auto-fires a retry (trap #4).
    retryHold: false,
    seen: false, // any talent op fired this session (the "prior talent" bit: fresh-hold vs stale-hold)
  };
  st.delayWaiter = { unit: 'none', frames: 0, ms: 0n, startMs: 0n };
  st.events = [];
  st.execHist = new Map(); // op -> dispatch count (census proof: executed, not emitted)
  st.execBlocks = []; // [p6-AO round 10] H-AT2: the executed-block ring (cap 64; pushed in loadBlock)
  st.finishedBlock = null;
  st.currentCmd = null;
  st.refusal = null;

  st.where = () => `block:${st.sc.block ?? '-'}:at:${st.currentCmd ? st.currentCmd.at : '-'}`;
  st.caseAddrOf = (op) => {
    const row = rop6Opcode(op);
    return row && row.g2 ? row.g2 : row && row.cs ? row.cs : null;
  };
  st.emit = (e) => {
    st.events.push({ op: st.currentCmd ? st.currentCmd.op : -1, block: st.sc.block, at: st.currentCmd ? st.currentCmd.at : -1, ...e });
  };
  /** Refuse = PARK BY NAME — never a throw. */
  st.refusePark = (name, why, kind = 'refused') => {
    const op = st.currentCmd ? st.currentCmd.op : -1;
    st.refusal = { kind, name, op, caseAddr: st.caseAddrOf(op), why, where: st.where() };
    st.emit({ k: 'refused', name, why, caseAddr: st.refusal.caseAddr });
    st.sc.pump &= ~1;
    st.sc.state = 1;
  };

  // [p6-AJ] AA-audio.md §6 hunk (1): the sound-band emit carries the byte-built
  // ACTION (rop6SoundActionFromBytes wants bytes[at..at+17) — the engine reads
  // its operands straight from the stream pointer, so a command whose window
  // runs off the END of the stream is a byte-faithful overrun the port may not
  // reproduce; tick() NEVER throws, so such a window emits no action, never a
  // crash). The u8 target/loop bytes at +10/+14/+16 are NOT in cmdArgsOut —
  // audio.js reads them from the raw window at exactly those slots.
  st.soundActionOf = (cmd) => {
    try { return rop6SoundActionFromBytes(cmd.bytes, cmd.at).action; }
    catch { return null; }
  };
  // [p6-AJ] AB-numeric.md §1/§6 hunk (1): a PKc operand (ops 138/142/228) is
  // ORDINARY databank text on the GetText @0x200030 base — stream[bank +
  // u32@8] — materialised by the case's gate byte @4 bit2; every shipped row
  // has byte@4 = 0 (AB §4 census, 42/42), so the bpl bank-add leg
  // (@0x14b85c slide / @0x14b864 talent / @0x14b874 keypad) is the ONLY lane
  // ever taken and the chunk-1 numeric-router lane cannot arm (AB §2: the key
  // rows ship in chunks 3..348). {numeric} / {error} resolve to NO text — the
  // model then refuses by name exactly as AB §6 (1) prescribes. op232's
  // dialLock key stays REFUSED (AB §3: the @0x1a71e8-@0x1a71f4 stores carry
  // script-number bytes, no digit producer is proven) — no text is read for
  // it here, and the loop must not pass one. [p6-AO step b] T233 takes the
  // SAME u32@8 lane (T case @0x19a5ca fetches index 0 via GetScriptValue<int>
  // @0x199038 into r7, then ldr.w r0,[r3,r7,lsl#2] @0x19a626 feeds Create
  // @0x1fd9b4 — own T-blob re-read): all 5 shipped op233 keys resolve to
  // kept 3-char digits ("481"x2/"962"/"529"/"382").
  st.keyTextOf = (cmd) => {
    const p = st.parsed.get(st.sc.chunk);
    if (!p) return null;
    const r = resolveRoP6Text(p.stream, p.bank, i32(cmdU32(cmd, 8)));
    return r && typeof r.text === 'string' ? r.text : null;
  };
  // [p6-TL] the talent text runs the Talent form draws (op146/147 SetTalk*
  // text = bank + u32@16 — the op146 case loads it @0x19a252 into r3 of
  // SetTalk @0x1ad644; op149 SetTalkMono text = bank + u32@8 -> [ET+0x64+4*pos]
  // @0x1ad452; op152 SuccessTalent label = bank + u32@8 -> [ET+0x60]
  // @0x1ad376). Content only — never a verdict input; a bad run is null.
  st.talentTextOf = (cmd, off) => {
    const p = st.parsed.get(st.sc.chunk);
    if (!p) return null;
    const r = resolveRoP6Text(p.stream, p.bank, i32(cmdU32(cmd, off)));
    return r && typeof r.text === 'string' ? r.text : null;
  };

  // ---- variables (p6: 4-byte value slots, NO sign words — @0x148a0c ldr [bank, idx<<2]) ----
  st.inRange = (bank, idx) => (bank === 1 ? idx >= 0 && idx < ROP6_VM_LOCAL_SLOTS : idx >= 0 && idx < ROP6_VM_GLOBAL_SLOTS);
  st.readVar = (bank, idx) => {
    if (!st.inRange(bank, idx)) {
      st.refusePark(`var-oob:read:${bank === 1 ? 'local' : 'global'}[${idx}]`, 'engine reads adjacent memory; port refuses', 'seam');
      return 0;
    }
    return bank === 1 ? st.sc.locals[st.sc.locals.length - 1][idx] : st.sc.global[idx];
  };
  st.writeVar = (bank, idx, v) => {
    if (!st.inRange(bank, idx)) {
      st.refusePark(`var-oob:write:${bank === 1 ? 'local' : 'global'}[${idx}]`, 'engine writes adjacent memory; port refuses', 'seam');
      return;
    }
    if (bank === 1) st.sc.locals[st.sc.locals.length - 1][idx] = i32(v);
    else st.sc.global[idx] = i32(v);
  };
  st.pushLocalFrame = () => { // @0x2008ec
    const parent = st.sc.locals[st.sc.locals.length - 1];
    st.sc.locals.push(Array.from({ length: ROP6_VM_LOCAL_SLOTS }, (_, i) => (parent ? parent[i] : 0)));
  };
  st.popLocalFrame = () => { // @0x200884 (null-safe)
    if (st.sc.locals.length) st.sc.locals.pop();
  };

  // ---- game-op operand resolution (frozen opcodes.js `av` shapes) ----
  st.readArg = (cmd, [w, off]) => {
    if (cmdU8(cmd, 4) & 1) {
      // gated (engine strategy @0x148722/@0x148900): idx read at the aligned
      // operand; value = bank[idx] with the @5 bit-0 selector; zero corpus
      // occurrences for game ops, but proven from the bytes.
      const idx = (w === 'u32' ? cmdU32(cmd, off) : cmdU16(cmd, off & ~1)) >>> 0;
      const val = st.readVar(bankBit(cmd, 0), idx);
      if (w === 'u8') return val & 0xff;
      if (w === 'i8') return s8(val);
      if (w === 'u16') return val & 0xffff;
      if (w === 'i16') return s16(val);
      return i32(val);
    }
    if (w === 'u32') return i32(cmdU32(cmd, off));
    if (w === 'u16') return cmdU16(cmd, off);
    if (w === 'i16') return s16(cmdU16(cmd, off));
    if (w === 'i8') return s8(cmdU8(cmd, off));
    return cmdU8(cmd, off);
  };
  st.cmdArgsOut = (cmd) => (rop6Opcode(cmd.op).av ?? []).map((a) => st.readArg(cmd, a));
  /** RAW forward bytes from +8 (NOT the decoded av values): the model
   *  families' emits carry these so `src/render/rop6/{qte,talent,minigame}.js`
   *  specs (roP6QteSpec/roP6TalentSelectScripts/roP6MinigameSpec — the
   *  5754afe committed API) decode the shipped operands byte-for-byte at
   *  their cited offsets (R-verdict.md §1 OP DECODE). subarray over the
   *  immutable chunk stream — no copy, no mutation. ([p6-AS step 5] H-BB3:
   *  the k:'talent' emit is a machine event, not a verdict wait — the five
   *  talent ops park 'talk' motion; only qte/minigame still verdict-stop.) */
  st.cmdBytesOut = (cmd) => cmd.bytes.subarray(cmd.at + 8, cmd.at + 8 + st.fwdOf(cmd));
  st.textAt = (cmd, off) => {
    const p = st.ensure(st.sc.chunk);
    const r = resolveRoP6Text(p.stream, p.bank, cmdU32(cmd, off));
    if (r.error) {
      st.refusePark(`text:${r.error.kind}`, `op${cmd.op} text @${off}: ${r.error.detail}`, 'seam');
      return null;
    }
    return r.text;
  };
}

function rop6VmBuildCursorStack(st) {

  // ---- block/chunk/cursor ----
  st.activeChunk = () => {
    const p = st.ensure(st.sc.chunk);
    if (!p) st.refusePark('chunk-missing', `chunk ${st.sc.chunk} not staged`, 'seam');
    return p;
  };
  st.activeBlock = () => {
    const p = st.activeChunk();
    if (!p) return null;
    const blk = p.byId.get(st.sc.block);
    if (!blk) {
      st.refusePark(`unknown-block:${st.sc.block}`, `block ${st.sc.block} not in chunk ${st.sc.chunk}`, 'seam');
      return null;
    }
    return blk;
  };
  st.cmdAtCursor = () => {
    const blk = st.activeBlock();
    if (!blk) return null;
    const idx = blk.byAt.get(st.sc.cursor);
    const cmd = idx === undefined ? undefined : blk.commands[idx];
    if (!cmd) {
      st.refusePark('cursor-oob', `no command at ${st.sc.cursor}`, 'seam');
      return null;
    }
    return cmd;
  };
  st.fwdOf = (cmd) => cmd.bytes[cmd.at + 2];
  st.forwardCmd = (cmd) => { // @0x2000d1
    st.sc.cursor += 8 + st.fwdOf(cmd);
    return st.cmdAtCursor();
  };
  st.backwardCmd = (cmd) => { // @0x2000e5
    st.sc.cursor -= 8 + cmd.bytes[cmd.at + 3];
    if (st.sc.cursor < 0) {
      st.refusePark('cursor-oob', 'BackwardCommand past stream start', 'seam');
      return null;
    }
    return st.cmdAtCursor();
  };

  // ---- call stack (Push @0x2009c5 / Pop @0x20011d / ReturnFromBL @0x200adc) ----
  st.stackPush = (cursor, flag) => {
    st.sc.sticky |= 1; // @0x2009d8-0xdc (write-only)
    st.sc.stack.push({
      cursor, flag,
      state: st.sc.state, sticky: st.sc.sticky, pump: st.sc.pump, tf: st.sc.tfWord,
      file: st.sc.file16, u12: st.sc.u12, block: st.sc.block, counter: st.sc.counter18,
      control: st.sc.control, chunk: st.sc.chunk,
    });
  };
  st.stackPop = () => {
    const node = st.sc.stack.pop() ?? null;
    if (node) st.sc.counter6c += 1; // @0x200126 (skip counter — NextCommand decrements; no cursor effect)
    return node;
  };
  st.returnFromBL = () => {
    st.popLocalFrame(); // @0x200ae2
    const doneBlock = st.sc.block;
    const node = st.stackPop();
    if (!node) {
      st.sc.pump &= ~1; // @0x200b86
      return 0;
    }
    if (node.file !== st.sc.file16) {
      // @0x200af2-200b1c: control/file swap + vtable+0x14 reload (chunk file+1)
      st.sc.control = node.control;
      st.sc.chunk = node.chunk;
      st.sc.file16 = node.file;
      st.controls[st.sc.control].file = node.file;
      st.controls[st.sc.control].loaded = true;
      st.activeChunk();
    }
    st.sc.cursor = node.cursor;
    st.sc.state = node.state;
    st.sc.pump = node.pump;
    st.sc.tfWord = node.tf;
    st.sc.file16 = node.file;
    st.sc.u12 = node.u12;
    st.sc.block = node.block;
    st.sc.counter18 = node.counter;
    st.sc.flag = node.flag;
    st.controls[st.sc.control].file = st.sc.file16; // @0x200b26
    if (node.flag !== 0) {
      st.sc.pump &= ~4; // @0x200b56 ScriptCall return yield
      if (st.sc.stack.length === 0) st.finishedBlock = doneBlock;
    }
    if (st.sc.cursor < 0) st.sc.pump &= ~1; // @0x200b5e
    return 1;
  };

  // ---- Load / Call / Branch / Jump ----
  st.loadBlock = (id) => { // @0x20093d
    const file = st.mapScriptToFile(id);
    if (file < 0 || file > st.stagedMaxFile) return 0x100;
    const chunk = file + 1; // LoadScriptFile @0x13e3f5 -> LoadScript(chunk fileNo+1)
    const p = st.ensure(chunk);
    if (!p || !p.byId.has(id)) return 0x100;
    st.pushLocalFrame(); // @0x200956 BEFORE publishing state
    st.sc.control = st.selectControl(id);
    st.sc.chunk = chunk;
    st.sc.file16 = file & 0xffff;
    st.controls[st.sc.control].file = file & 0xffff;
    st.controls[st.sc.control].loaded = true;
    st.sc.tfWord = 0x10; // @0x20096e: TF bit0 clear, bit4 preset
    st.sc.block = i32(id);
    // [p6-AO round 10] H-AT2: the ring-kept executed-block log (cap 64,
    // oldest-first out). loadBlock @0x20093d is the single choke point
    // (scriptCall @0x2009f5 / autoBranch @0x200a59 / autoJump @0x200979 all
    // funnel through it), so op3/invisible executions land here too and the
    // verifier can attribute a hold to the block that REALLY executed.
    st.execBlocks.push(i32(id));
    if (st.execBlocks.length > 64) st.execBlocks.splice(0, st.execBlocks.length - 64);
    st.sc.cursor = p.byId.get(i32(id)).commands[0].at;
    st.sc.state = 2; // @0x20096a
    st.finishedBlock = null;
    return 0;
  };
}

function rop6VmBuildCallWait(st) {
  st.scriptCall = (id) => { // @0x2009f5 (flag 1)
    st.stackPush(st.sc.cursor, 1);
    const rc = st.loadBlock(id);
    if (rc !== 0) {
      // ROP6-B02: pop pushed return frame when target block load fails; in
      // strict-original, mirror native ScriptCall leaving the orphan frame.
      if (applyRoP6Patch(st.sessionPatchPolicy, 'ROP6-B02', 'vm.scriptCallMissingTarget', { block: st.sc.block, target: i32(id) })) {
        st.stackPop();
      }
      return rc;
    }
    return 0;
  };
  st.autoBranch = (cmd, id) => { // @0x200a59
    const target = i32(id);
    const next = st.sc.cursor + 8 + st.fwdOf(cmd);
    st.stackPush(next, 0);
    if (st.loadBlock(target) !== 0
      && applyRoP6Patch(st.sessionPatchPolicy, 'ROP6-B02', 'vm.autoBranchMissingTarget', { block: st.sc.block, target })) {
      st.stackPop();
    }
    st.sc.tfWord &= ~0x10; // @0x200aa6
    return 1; // RunRunning advances; from the callee entry (hit) or past op3 (miss)
  };
  st.autoJump = (id) => { // @0x200979 (no push)
    if (st.loadBlock(id) !== 0) st.sc.pump &= ~1; // @0x20099c terminate on miss
    return 1;
  };

  // ---- engine fire/stacked/queue (p5 @0x10c7xx lanes; same-named ScriptEngine trio @0x142c59/0x142d01/0x142ed9) ----
  st.gmFired = false;
  st.engineFireScript = (id) => {
    if (st.eng.flags & 8) {
      st.eng.queue.push(i32(id));
      return 0;
    }
    if (!(st.eng.flags & 4)) {
      st.scriptCall(i32(id));
      st.eng.flags |= 2;
      return 0;
    }
    if (st.eng.pending !== i32(id)) {
      st.eng.stacked.push(i32(id));
      return 0;
    }
    st.scriptCall(i32(id));
    st.eng.flags |= 2;
    return 0;
  };
  // [p6-AO round 12] cflScriptEngine::ExecScript @0x193445 (T; reached
  // from op211's mismatch ONLY — op211 is the sole mid-pump RunEventScript
  // caller, proven by census over opcodes.js calls[]). Chain on T: g2 bl
  // RunEventScript @0x19b164 -> RunSavedScriptNum RAW leg @0x1c8f68-6a ->
  // cGameManager::FireScript @0x18fc60 ([mgr+0x28]=1) -> engine vtbl+0x14 =
  // ExecScript (vtable word @0x9de710 = 0x193445, read from the blob).
  // ScriptCall pushes the RAW cursor (op211, flag 1) @0x29cc5c-62 — and
  // that does NOT loop, because the callee runs SYNCHRONOUSLY in execMode
  // ([script+0x64]|=1 @0x193460-70): waits publish once without parking,
  // block 10 runs to its End, ReturnFromBL pops (op211, flag1) -> pump
  // yield -> inner Run returns 0x1f21 -> ExecScript restores execMode and
  // pump|=4 (@0x193484-98) -> the g2 tail advances PAST op211. Effective
  // resume rule: PUSH-PAST (never onto op211). The loop PP hit (700+
  // frozen taps) was the port running block 10 with parks honored across
  // ticks and returning onto op211.
  st.engineExecScript = (id) => {
    st.scriptCall(id);
    const prevExec = st.sc.execMode;
    st.sc.execMode = true;
    let passes = 0;
    while (st.scriptRun() === 0) {
      passes += 1;
      if (passes > ROP6_VM_EXEC_BUDGET) {
        st.refusePark('exec-budget', `exec lane exceeded ${ROP6_VM_EXEC_BUDGET} scriptRun passes (a wait that never resolves inside sync-called content?)`, 'seam');
        break;
      }
    }
    st.sc.execMode = prevExec;
    st.sc.pump |= 4;
  };
  st.engineDequeue = () => {
    if (st.eng.queue.length === 0) return 0;
    const id = st.eng.queue.shift();
    st.eng.flags &= ~8;
    st.engineFireScript(id);
    return 1;
  };
  st.engineFireStacked = () => {
    if (st.eng.stacked.length === 0) return 0;
    const id = st.eng.stacked.shift();
    const busy = st.eng.flags & 4;
    st.eng.flags &= ~4;
    st.engineFireScript(id);
    st.eng.flags |= busy;
    return 1;
  };

  // ---- waiters (SetMultiTickCommand @0x201411; poll RunOneTickImpl @0x147d65) ----
  st.kindOf = (op) => PARK_KIND[op] ?? null;
  st.armPark = (cmd, kind) => {
    // [p6-AO round 12] the ExecScript lane publishes waits once WITHOUT
    // parking (cflScript::Run skips the waiter poll in execMode, T
    // @0x18eb92-98; installWaiter early-returns per the O cite @0x201414
    // the port already models): the script-level busy is never armed (the
    // device's busy stays proc-visual only), so NO leak accrues here.
    if (st.sc.execMode) return;
    st.ev.busy[kind] = (st.ev.busy[kind] ?? 0) + 1;
    st.emit({ k: 'park', kind, name: opName(cmd.op), args: st.cmdArgsOut(cmd) });
  };
  st.installWaiter = () => {
    if (st.sc.execMode) return; // @0x201414: exec lane runs the waiter Init once
    const cmd = st.cmdAtCursor();
    if (!cmd) return;
    st.sc.cursor += 8 + st.fwdOf(cmd); // @0x201452-4a walk past the installer
    st.sc.pump &= ~2; // @0x20145e: 7 -> 5
    if (!st.sc.waiterHead) st.sc.waiterHead = { op: cmd.op };
  };
  st.releaseKind = (kind) => {
    if (st.ev.busy[kind] > 0) st.ev.busy[kind] -= 1;
    if (st.refusal && st.refusal.kind === 'seam' && String(st.refusal.name).startsWith(`wait:${kind}`)) st.refusal = null;
  };
}

function rop6VmBuildWaiterPoll(st) {
  st.pollDelay = (nowMs) => {
    if (st.delayWaiter.unit === 'frames') {
      // [p6-VD] EventDelay::ProcDelayFrm THEATER @0x1b0774 (polled by
      // ProcDelay @0x1b0860 from RunOneTickImpl's delay case @0x198946):
      // [this+4] <= 0 is done at once (`cmp r1,#0; ble` @0x1b0778-7a ->
      // `movs r0,#1` @0x1b0798); else [this+4] -= 1 (`subs r1,#1; str`
      // @0x1b077e-80) and the poll is done iff the IngameEvent skip byte
      // (`ldrb r0,[r3,#5]` @0x1b0788, Singleton<IngameEvent> slot 0x9ef694)
      // or the NEW count is 0 (`cbz r1` @0x1b078c; [this+4] = 0 @0x1b0794).
      // An N-frame delay completes at the N-th poll — the old `< 0` test
      // took N+1 (TK1-clock.md F2; VD1-vm-time.md §2).
      if (st.delayWaiter.frames <= 0) { st.delayWaiter.unit = 'none'; return true; }
      st.delayWaiter.frames -= 1;
      if (st.ev.skip || st.delayWaiter.frames === 0) { st.delayWaiter.frames = 0; st.delayWaiter.unit = 'none'; return true; }
      return false;
    }
    if (st.delayWaiter.unit === 'ms') {
      if (st.ev.skip) { st.delayWaiter.unit = 'none'; return true; }
      if ((BigInt(nowMs) - st.delayWaiter.startMs) >= st.delayWaiter.ms) {
        st.delayWaiter.unit = 'none';
        return true;
      }
      return false;
    }
    return true;
  };
  st.pollThreadOp = (op, nowMs) => {
    const kind = st.kindOf(op);
    if (kind === null) return true; // tbh default @0x147fd2 done
    switch (kind) {
      case 'text':
        if (st.ev.skip) { st.ev.print.typing = false; st.ev.print.ack = false; return true; }
        if (!st.ev.print.ack) return false;
        st.ev.print.typing = false;
        st.ev.print.ack = false;
        return true;
      case 'printpopup':
        return !st.ev.print.popup;
      case 'choice':
        return !st.ev.select.open;
      case 'delay':
        return st.pollDelay(nowMs);
      case 'qte':
      case 'minigame':
      case 'network':
      case 'clear':
      case 'costume':
        // verdict / server parks: done iff the host resolved them (busy count) —
        // AND the netFlag byte for the [eng+0x36d]-polling cases (@0x147f5e/@0x147fb8)
        // ([p6-AS step 5] H-BB3: no 'talent' case — the kind is retired, the
        // five talent ops poll the 'talk' motion leg below.)
        return !st.ev.busy[kind] && (['clear', 'network', 'costume'].includes(kind) ? st.eng.netFlag : true);
      default:
        return !st.ev.busy[kind]; // motion kinds
    }
  };
  st.pollWaiter = (nowMs) => {
    let acc = 1;
    for (let i = 0; i < st.eng.threadOps.length; i++) {
      const op = st.eng.threadOps[i];
      if (op < 0) continue;
      if (st.pollThreadOp(op, nowMs)) st.eng.threadOps[i] = -1; // clear done slot (@0x147fd6 lane)
      else acc = 0;
    }
    if (acc) {
      st.eng.threadOps = [];
      st.eng.sametimeOps = [];
      st.eng.sametimeFlag = false;
    }
    return acc;
  };
  st.pollSametime = () => {
    if (!st.eng.sametimeFlag) return;
    if (!st.ev.busy.field) { // procEvent lane (@0x148338 -> cSlm proc)
      st.eng.sametimeOps = [];
      st.eng.sametimeFlag = false;
    }
  };

  // ---- NextCommand (@0x200b95): skip counter, walk, End lookahead ----
  st.nextCommand = () => {
    if (st.sc.counter6c > 0) st.sc.counter6c -= 1; // @0x200ba0-bac decrement only
    const blk = st.activeBlock();
    if (!blk) return null;
    const idx = blk.byAt.get(st.sc.cursor);
    if (idx === undefined) {
      st.refusePark('cursor-oob', `no command at ${st.sc.cursor}`, 'seam');
      return null;
    }
    const nxt = blk.commands[idx + 1];
    if (!nxt) {
      st.refusePark('cursor-eof', `walk past block ${st.sc.block} end`, 'seam');
      return null;
    }
    if (nxt.op === 26 || nxt.op === 2) {
      st.returnFromBL(); // @0x200bd8: repositions cursor + block; empty stack finished
      if (st.sc.block == null || st.sc.cursor < 0) return { op: -1, at: st.sc.cursor, bytes: null, args: null, flags4: 0, flags5: 0, rsv6: 0, argc: 0, fwd: 0, bwd: 0 };
      return st.cmdAtCursor();
    }
    st.sc.cursor = nxt.at;
    return nxt;
  };

  // ---- reserved band (ops 0..59; p6 RunRunningReserved_0 @0x201605 cases;
  // meanings 1:1 with pack 5 per round 2 — the join notes cite both sides) ----
  st.RESERVED_DEFAULT = new Set([0, 1, 17, 35, 36, 58, 59]); // @0x2016de advance set
  st.runReserved = (cmd) => {
    const { op } = cmd;
    if (Object.prototype.hasOwnProperty.call(ROP6_VM_UNIMPLEMENTED, op)) {
      st.refusePark(`opcode:${op}:${ROP6_VM_UNIMPLEMENTED[op]}`, `reserved op ${op} unimplemented`);
      return 0;
    }
    if (st.RESERVED_DEFAULT.has(op)) return 1;
    const head = st.runReservedHead(cmd);
    return head === undefined ? st.runReservedTail(cmd) : head;
  };
}

function rop6VmBuildReserved(st) {

  // Reserved control-flow band (ops 2..13): `undefined` falls through to the tail.
  st.runReservedHead = (cmd) => {
    const { op } = cmd;
    switch (op) {
      case 2: case 26: st.returnFromBL(); return 0; // @0x201692 (shared case; out=0, ppCmd repositioned)
      case 3: // CallBlock @0x201908 — argc 1 in all 26,368 shipped commands
        if (cmd.argc !== 1) {
          st.refusePark('op3-argc', `argc ${cmd.argc} (engine 0x20192e copy loop not ported)`, 'seam');
          return 0;
        }
        // [p6-AS step 6] H-CB2: reserved-op3 ALSO clears via RunRunningReserved
        // (cmp r3,#3 @0x147a4e-50, bl CloseBackLogAndPrintWindow @0x163e88
        // @0x147a6e — own re-reads) iff Singleton<PrintTalk>::_pInstance is
        // non-null (GOT 0x93d0bc -> 0x95387c, proven by `got`). The condition
        // is observationally moot — the log fills only via op64/mono (talk),
        // so a nonempty log implies PrintTalk exists — hence unconditional.
        // (The print-WINDOW half of the close stays unmodelled: no hunk.)
        st.ev.backlog.length = 0;
        st.ev.backlogOpen = false;
        return st.autoBranch(cmd, i32(st.readArg(cmd, ['u32', 8])));
      case 4: case 5: { // JumpBlock @0x201ab8 (cnt 0)
        const id = i32(st.readArg(cmd, ['u32', 8]));
        st.popLocalFrame(); // @0x200884 lane (p5 op4/5 parity)
        return st.autoJump(id);
      }
      case 6: case 11: case 48: st.scriptIfElse(cmd); return 0; // @0x201aa8
      case 7: st.scriptIfEnd(cmd); return 0; // @0x201a98
      case 8: if (st.sc.tfWord & 1) st.scriptGoto(cmd); return 1; // @0x201a8c GotoIfNeg(TF)
      case 9: if (!(st.sc.tfWord & 1)) st.scriptGoto(cmd); return 1; // @0x2016c2 GotoIfPos(TF)
      case 10: st.scriptIfCompare(cmd); return 0; // @0x201a7c — ScriptIfCompare @0x200da5 = compare(bits 1,3 @+0xa)+ScriptIf (p5 ScriptCompare@10 renamed — the ONLY sound op kept number+shape)
      case 12: st.scriptIfTrue(cmd); return 0; // @0x201b70
      default: return undefined;
    }
  };

  // Reserved data band (ops 13..50): unported ops refuse by name.
  st.runReservedTail = (cmd) => {
    const { op } = cmd;
    switch (op) {
      case 13: st.scriptIf(cmd); return 0; // @0x2016b2
      case 14: st.scriptIfRand(cmd, st.rand32()); return 0; // router @0x13e46c
      case 15: { // RandAssign @0x13e48a: bank[(idx=u16@8)] = RandN(u16@10) full word
        const dest = cmdU16(cmd, 8);
        const n = cmdU16(cmd, 10);
        const v = n === 0 ? 0 : st.rand32() % n; // @0x1e8b28 RandN
        st.writeVar(bankBit(cmd, 0), dest, v);
        return 1;
      }
      case 16: st.scriptGoto(cmd); return 1; // @0x2016ca
      case 20: st.scriptNumericOper(cmd); return 1; // @0x201a64
      case 21: st.scriptCompare(cmd, 0, 8); return 1; // @0x201b60
      case 22: st.scriptNumericAssign(cmd); return 1; // @0x201b54
      case 37: case 38: // PlayVib (1|0, u16@8, u16@a) @0x13d338 — router @0x13e4b6/@0x13e458
        st.emit({ k: 'vib', on: op === 37, a: op === 37 ? cmdU16(cmd, 8) : 0, b: op === 37 ? cmdU16(cmd, 10) : 0 });
        return 1;
      case 39: st.emit({ k: 'text-color', color: cmdU8(cmd, 8) }); return 1; // @0x201bee
      case 42: st.emit({ k: 'gfx-virt60' }); return 1; // @0x201bc4
      case 49: st.pushLocalFrame(); return 1; // @0x2019ea
      case 50: st.popLocalFrame(); return 1; // @0x20178e
      default:
        st.refusePark(`opcode:${op}:${opName(op)}`, `reserved op ${op} not ported`);
        return 0;
    }
  };

  // ---- reserved handlers (p6 bodies re-read; positional gates) ----
  st.gate = (cmd, bit, off, wide) => {
    if ((cmdU8(cmd, 4) >> bit) & 1) {
      const idx = (wide === 32 ? cmdU32(cmd, off) : cmdU16(cmd, off)) >>> 0;
      return st.readVar(bankBit(cmd, bit), idx);
    }
    return wide === 32 ? i32(cmdU32(cmd, off)) : cmdU16(cmd, off);
  };
  st.setTf = (on) => { // @0x200039: orr/bic #1 on [this+0xc]
    st.sc.tfWord = (st.sc.tfWord & ~1) | (on ? 1 : 0);
  };
  st.scriptCompare = (cmd, paintype, ptr) => { // @0x2003e8
    const a = st.gate(cmd, paintype, ptr, 16);
    const op = cmdU16(cmd, ptr + 2);
    const b = st.gate(cmd, paintype + 2, ptr + 4, 16);
    st.setTf(compareOp(op, a, b));
  };
  st.scriptIfCompare = (cmd) => { // @0x200da5: ScriptCompare(1, cmd+0xa) + ScriptIf
    st.scriptCompare(cmd, 1, 10);
    st.scriptIf(cmd);
  };
  st.scriptIfTrue = (cmd) => { // @0x200ce9 (cnt 0, p5 shape)
    const v = (cmdU8(cmd, 4) & 2) ? st.readVar(bankBit(cmd, 1), cmdU16(cmd, 10)) : cmdU16(cmd, 10);
    st.setTf(v !== 0);
    st.scriptIf(cmd);
  };
  st.scriptIfRand = (cmd, r) => { // @T 0x29ced0 / @O 0x200c80: __aeabi_idivmod(signed rand, a)
    let a = i32((cmdU8(cmd, 4) & 2) ? st.readVar(bankBit(cmd, 1), cmdU16(cmd, 10)) : cmdU16(cmd, 10));
    const b = i32((cmdU8(cmd, 4) & 4) ? st.readVar(bankBit(cmd, 2), cmdU16(cmd, 12)) : cmdU16(cmd, 12));
    if (a === 0) a = 1;
    st.setTf(b <= ((i32(r) % a) | 0)); // @T 0x29cf1c signed __aeabi_idivmod remainder
    st.scriptIf(cmd);
  };
  st.scriptCheckEvent = (cmd) => { // vtable+0x10 lane of ScriptIf (op48 arm)
    const v = (cmdU8(cmd, 4) & 2) ? st.readVar(bankBit(cmd, 1), cmdU16(cmd, 10)) : cmdU16(cmd, 10);
    st.setTf(i32(v) >= 0 && st.gsState.getSwitchEvent ? st.gsState.getSwitchEvent(i32(v)) !== 0 : false);
  };
}

function rop6VmBuildScriptControl(st) {
  st.scriptIf = (cmd) => { // @0x200bec
    if (st.sc.tfWord & 1) { // TRUE: NextCommand past the if (@0x200bfa-200c5c)
      st.nextCommand();
      return 1;
    }
    const id = cmdU16(cmd, 8);
    let cur = st.forwardCmd(st.cmdAtCursor()); // @0x200bfe
    for (let guard = 0; cur && guard < 4096; guard++) {
      const blk = st.activeBlock();
      const cmds = blk ? blk.commands : null;
      const idx = blk ? blk.byAt.get(cur.at) : undefined;
      if (idx === undefined || cmds[idx] !== cur) {
        st.refusePark('if-scan-oob', `ScriptIf id ${id} scan left the block`, 'seam');
        return 0;
      }
      if (cur.op === 11 && cmdU16(cur, 8) === id) {
        st.scriptCompare(cur, 1, 10); // elif re-compare @0x200c36
        if (st.sc.tfWord & 1) { st.nextCommand(); return 1; }
      } else if (cur.op === 48 && cmdU16(cur, 8) === id) {
        st.scriptCheckEvent(cur); // @0x200c7a vtable+0x10
        if (st.sc.tfWord & 1) { st.nextCommand(); return 1; }
      } else if ((cur.op === 6 || cur.op === 7) && cmdU16(cur, 8) === id) {
        st.nextCommand(); // @0x200c54/@0x200c10
        return 1;
      }
      if (idx + 1 >= cmds.length) {
        st.refusePark('if-scan-oob', `ScriptIf id ${id}: no chain close`, 'seam');
        return 0;
      }
      cur = st.forwardCmd(cur);
    }
    if (!cur) st.refusePark('if-scan-oob', `ScriptIf id ${id}: fell off the block`, 'seam');
    return 0;
  };
  st.scriptIfElse = (cmd) => { // @0x200e58: skip to EndIf with the same id
    const id = cmdU16(cmd, 8);
    let cur = st.cmdAtCursor();
    for (let guard = 0; cur && guard < 4096; guard++) {
      const blk = st.activeBlock();
      const cmds = blk ? blk.commands : null;
      const idx = blk ? blk.byAt.get(cur.at) : undefined;
      if (idx === undefined || cmds[idx] !== cur || idx + 1 >= cmds.length) {
        st.refusePark('if-scan-oob', `Else id ${id}`, 'seam');
        return 0;
      }
      cur = st.forwardCmd(cur);
      if (!cur) return 0;
      if (cur.op === 7 && cmdU16(cur, 8) === id) { st.nextCommand(); return 0; }
    }
    st.refusePark('if-scan-guard', 'else scan guard', 'seam');
    return 0;
  };
  st.scriptIfEnd = () => { st.nextCommand(); return 0; }; // @0x200e44
  // Shared goto label scan: walk `stepFn` from the cursor until the op-17
  // label lands; `isDone(idx)` is the direction's end-of-block test.
  st.scriptGotoScan = (cmds, byAt, label, stepFn, refuseName, isDone) => {
    let cur = st.cmdAtCursor();
    for (;;) {
      const idx = byAt ? byAt.get(cur.at) : undefined;
      if (idx === undefined || cmds[idx] !== cur || isDone(idx)) {
        st.refusePark(refuseName, `label ${label}`, 'seam');
        return 0;
      }
      cur = stepFn(cur);
      if (!cur) return 0;
      if (cur.op === 17 && cmdU8(cur, 8) === label) return 0;
    }
  };
  st.scriptGoto = (cmd) => { // @0x200dc1: dir u8@8, label u8@9
    const dir = cmdU8(cmd, 8);
    const label = cmdU8(cmd, 9);
    const blk = st.activeBlock();
    const cmds = blk ? blk.commands : [];
    const byAt = blk ? blk.byAt : null;
    if (dir === 0) { // forward, bounded by hdrA (@0x200df6)
      return st.scriptGotoScan(cmds, byAt, label, st.forwardCmd, 'goto-label-missing', (idx) => idx + 1 >= cmds.length);
    }
    if (dir === 1) { // backward (engine has no lower bound; the port refuses)
      return st.scriptGotoScan(cmds, byAt, label, st.backwardCmd, 'goto-backward-oob', (idx) => idx <= 0);
    }
    // dir >= 2: NextCommand then restore cursor (@0x200dd4-e2)
    const save = st.sc.cursor;
    st.nextCommand();
    st.sc.cursor = save;
    return 0;
  };
  st.scriptNumericAssign = (cmd) => { // @0x2002fd
    const dest = cmdU16(cmd, 8);
    const bank = (cmdU8(cmd, 4) & 1) ? bankBit(cmd, 0) : 0;
    const a = (cmdU8(cmd, 4) & 1) ? st.readVar(bank, dest) : dest;
    const op = cmdU16(cmd, 10);
    const b = st.gate(cmd, 2, 12, 32);
    const r = numericOperate(op, a, b);
    if (r === null) return; // p6: unknown subop = NO write (@0x20027a)
    st.writeVar(bank, dest, r);
  };
  st.scriptNumericOper = (cmd) => { // @0x200369
    const op = cmdU16(cmd, 10);
    const a = st.gate(cmd, 2, 12, 32);
    const b = st.gate(cmd, 3, 16, 32);
    const r = numericOperate(op, a, b);
    if (r === null) return;
    const bank = (cmdU8(cmd, 4) & 1) ? bankBit(cmd, 0) : 0;
    st.writeVar(bank, cmdU16(cmd, 8), r);
  };

  // ---- game router (RunRunningGame @0x14ba41) ----
  st.isThreadOp = (op) => {
    const row = rop6Opcode(op);
    return typeof row.park === 'number' && (row.park & 1) === 1;
  };
}

function rop6VmBuildGameBand(st) {
  st.isSametimeOp = (cmd) => { // @0x148795 (bands {80,82}@0xb, {81,83}@0xd, {90}@0xc) — [flag==1]
    const { op } = cmd;
    let off = null;
    if (op === 80 || op === 82) off = 11;
    else if (op === 81 || op === 83) off = 13;
    else if (op === 90) off = 12;
    else return false;
    return s8(cmdU8(cmd, off)) === 1;
  };
  st.addThreadFunc = (cmd) => { // @0x148861
    if (st.isSametimeOp(cmd)) return; // @0x148868 cbnz
    if (st.eng.threadOps.includes(cmd.op)) return; // dedup @0x14887e
    if (st.eng.threadOps.length >= ROP6_VM_THREAD_CAP) return;
    st.eng.threadOps.push(cmd.op);
  };
  st.addSameTimeFunc = (cmd) => { // @0x148805
    if (!st.isSametimeOp(cmd)) return;
    if (!st.eng.sametimeOps.includes(cmd.op)) {
      if (st.eng.sametimeOps.length >= ROP6_VM_SAMETIME_CAP) return;
      st.eng.sametimeOps.push(cmd.op);
    }
    st.eng.sametimeFlag = true;
  };
  st.runGame = (cmd) => {
    const { op } = cmd;
    if (Object.prototype.hasOwnProperty.call(ROP6_VM_UNIMPLEMENTED, op)) {
      st.refusePark(`opcode:${op}:${ROP6_VM_UNIMPLEMENTED[op]}`, `game op ${op} unimplemented`);
      return;
    }
    if (st.eng.groupOpen && op !== 104 && op !== 105) st.addThreadFunc(cmd); // @0x14badc
    if (op === 104) {
      st.eng.groupOpen = true; // @0x14baec strb 1
    } else if (op === 105) {
      st.installWaiter(); // @0x14bb1c-3c (the installer IS op105; walk past it)
      st.eng.groupOpen = false; // CloseThread @0x147c84
    }
    if (st.isSametimeOp(cmd)) { // @0x14ba6c runs FIRST
      st.addSameTimeFunc(cmd);
      st.runGameCase(cmd);
      return;
    }
    if (st.isThreadOp(op)) {
      if (st.eng.groupOpen) { st.runGameCase(cmd); return; } // sync inside a group (@0x14bb10)
      if (st.eng.threadOps.length >= ROP6_VM_THREAD_CAP) {
        st.refusePark('thread-overflow', 'parked-op list full', 'seam');
        return;
      }
      st.eng.threadOps = [op]; // [eng+0x1c]=op @0x14ba8c, count 1 @0x14ba9a
      st.runGameCase(cmd); // the case runs BEFORE the waiter installs (@0x14ba9e)
      st.installWaiter(); // SetMultiTickCommand @0x14baba
      return;
    }
    st.runGameCase(cmd); // sync tail (@0x14bb10 b.w SetThreadFunc)
  };

  // ---- RunRunning @0x200e89: dispatch loop (vtable+8 reserved / vtable+0x18
  // game; out != 0 -> NextCommand; park = pump != 7 stops; p5 parity shape) ----
  st.runRunning = () => {
    for (;;) {
      const cmd = st.cmdAtCursor();
      if (!cmd) return;
      st.currentCmd = cmd;
      st.refusal = null;
      st.execHist.set(cmd.op, (st.execHist.get(cmd.op) ?? 0) + 1);
      let out = 1;
      if (cmd.op <= 59) {
        out = st.runReserved(cmd);
        if (st.refusal) return;
        if (out === 0) {
          if (st.sc.pump !== 7) return; // @0x200eae
          // End/If family repositioned ppCmd; loop re-dispatches @0x200ee8
        } else {
          st.nextCommand(); // @0x200ed0
          if (st.sc.pump !== 7 || st.refusal) return;
        }
      } else {
        st.runGame(cmd);
        if (st.refusal) return;
        if (st.sc.pump !== 7) return; // @0x200eca
        st.nextCommand();
        if (st.sc.pump !== 7 || st.refusal) return;
      }
      if (st.sc.state !== 2) return; // @0x200ee8
    }
  };

  // ================= game op handlers =================
  // INHERITED = pack-5 semantics inherited wholesale through the EXACT join
  // (same callee + same argument shape, both addresses cited in
  // src/game/rop6/opcodes.js). DERIVED = re-read from the p6 handler body at the
  // cited stage-2 address. SYNC ops emit operands + the callee name: the callee
  // runs HOST state (renderer/scene) this job does not model — the emit carries
  // the resolved operands so the host lane can consume them (P6-J/P6-K).
  st.gameCaseCtx = null;
  st.getGameCaseCtx = () => (st.gameCaseCtx ??= {
    ev: st.ev, defGs: st.defGs, ingame: st.ingame, gsState: st.gsState, eng: st.eng, delayWaiter: st.delayWaiter, gstate: st.gstate, challengeModel: st.challengeModel, talent: st.talent,
    patchPolicy: st.sessionPatchPolicy,
    getBlock: () => st.sc.block,
    textAt: st.textAt, emit: st.emit, armPark: st.armPark, readArg: st.readArg, cmdArgsOut: st.cmdArgsOut, cmdBytesOut: st.cmdBytesOut, setDefOffset: st.setDefOffset, soundActionOf: st.soundActionOf,
    keyTextOf: st.keyTextOf, talentTextOf: st.talentTextOf, refusePark: st.refusePark, writeVar: st.writeVar, engineExecScript: st.engineExecScript,
    getClockNowMs: () => st.clockNowMs,
  });

  st.runGameCase = (cmd) => {
    const handler = GAME_CASE_HANDLERS[cmd.op];
    if (handler) {
      handler(st.getGameCaseCtx(), cmd);
      return;
    }
    st.runGameCaseQueries(cmd);
  };

  // ---- query ops that WRITE var slots (dest s8@0xa/@0x14/@0x16, bank @5.0;
  // corpus @5 == 0 -> global — full-word stores @0x14a99e) ----
  // Shared CheckEvent AND-leg: fold the `count` flag halfwords at
  // `8 + i*2` (i in [first, first+count)), -1 skipped, first 0 breaks.
  st.runGameQueryAndLeg = (cmd, first, count) => {
    let r = 1;
    for (let i = first; i < first + count; i += 1) {
      const v = s16(cmdU16(cmd, 8 + i * 2));
      if (v === -1) continue;
      r = st.gsState.getSwitchEvent(v);
      if (r === 0) break;
    }
    return r;
  };
}

function rop6VmBuildGameQueries(st) {
  st.runGameCaseQueries = (cmd) => {
    const { op } = cmd;
    switch (op) {
      case 203: { // CheckEvent @0x148451 (g2 @0x14b234): AND7 — each -1 skipped
        // (@0x148468 beq), first 0 breaks (@0x148476 cbz), else r0=1; result sxtb.
        // p5's op216 lane renumbered; the @4=128 gate bit is NEVER read (bit 0 only).
        let r = st.runGameQueryAndLeg(cmd, 0, 7);
        r = s8(r); // @0x148478 sxtb
        st.writeVar(bankBit(cmd, 0), s8(cmdU8(cmd, 0x16)), r); // dest @+0x16 (@0x14b246)
        return;
      }
      case 206: { // CheckCursor @0x1483ed (g2 @0x14a97e): var[s8@0xa] = s8(result)
        const r = st.gsState.checkCursor(s16(cmdU16(cmd, 8)));
        st.writeVar(bankBit(cmd, 0), s8(cmdU8(cmd, 0xa)), s8(r));
        return;
      }
      case 207: { // @0x14a948: CheckCursor(first); 0 -> var[s8@0x16] = 0; else
        // @0x14b956: CheckEvent(@sp+0x6a, 6) AND-leg -> 0/1 -> var[s8@0x16]
        const cursorGate = st.gsState.checkCursor(s16(cmdU16(cmd, 8)));
        let r = 0;
        if (cursorGate !== 0) {
          r = st.runGameQueryAndLeg(cmd, 1, 6) !== 0 ? 1 : 0; // @0x14b962 ite ne
        }
        st.writeVar(bankBit(cmd, 0), s8(cmdU8(cmd, 0x16)), s8(r));
        return;
      }
      case 208: { // [p6-HT] THEATER re-read (T g2 @0x19b22e, AND leg @0x19bfd4):
        // CheckCursor(s16@8) @0x198ab0 (0 -> var[s8@0x14] = 0 @0x19b23e-5e);
        // else CheckPassChar(s16@10) @0x198b50 (`bl @0x19bfda`; 0 -> var 0 via
        // beq.w @0x19bfe0) — the 2nd halfword is a PASS CHAR ([Item+0x28]),
        // NOT an event flag (313/313 shipped sites carry a real char 1..17);
        // else CheckEvent(&s16@12, 4) @0x198b14 (`bl @0x19bfea`: AND of the 4
        // flags, -1 skipped, GetSwitchEvent @0x1a179c) -> var = (r != 0)
        // (`ite ne` @0x19bff0-f4). The old model ANDed @10 as a flag.
        const cursorGate = st.gsState.checkCursor(s16(cmdU16(cmd, 8)));
        let r = 0;
        if (cursorGate !== 0 && st.gsState.checkPassChar(s16(cmdU16(cmd, 10))) !== 0) {
          r = st.runGameQueryAndLeg(cmd, 2, 4) !== 0 ? 1 : 0;
        }
        st.writeVar(bankBit(cmd, 0), s8(cmdU8(cmd, 0x14)), s8(r));
        return;
      }
      case 209: { // IsHaveItemIdx @0x14de70 (g2 @0x14a8d8): var[s8@0xa] = s8(r0&0xff)
        // LOCAL 9-slot Item table (insert @0x14daa0 / remove @0x14daf8, read @0x14de70).
        // The session default answers it (fresh = empty = 0). The refusal below fires
        // ONLY if a host explicitly passes gameState:{isHaveItemIdx:undefined}.
        if (typeof st.gsState.isHaveItemIdx !== 'function') {
          st.refusePark('query:isHaveItemIdx', 'isHaveItemIdx disabled by the host (no item table supplied)', 'seam');
          return;
        }
        const r = st.gsState.isHaveItemIdx(s16(cmdU16(cmd, 8)));
        st.writeVar(bankBit(cmd, 0), s8(cmdU8(cmd, 0xa)), s8(u32(r) & 0xff));
        return;
      }
      case 210: { // [P6-C11] THEATER: level 1 @0x19986e GetScriptValue<short>(cmd, 0) -> strh.w
        // [sp,#0x68] @0x199882; delta table @0x199544 entry 148 -> case @0x19b16c. KIND BAKED 0 on
        // both legs: bank 1 `movs r1,#0` @0x19b17a; bank 0 `ands r1,r3,#1` @0x19b170 is 0 on its
        // beq.w @0x19b174 to 0x19bffa. bl GetSwitchExtra @0x1a1850 (@0x19b18a / @0x19c00a) reads the
        // LIVE pool and the full word lands in the slot: str.w r0,[r4,r5,lsl #2] @0x19b18e (local,
        // [GameScript+0x7c]) / str.w r0,[r4,r6,lsl #2] @0x19c00e (global, [GameScript+0x24]).
        // (O: case @0x14a8ac, kind movs @0x14a8bc, bl @0x14a8cc / @0x14b808.) Sole shipped site:
        // 322005 op210(102) -> global[1]; its op10 tests global[1] >= 1 -> the choice (Episode 6
        // = branch 3 / Hidden Ending = branch 6) when held, else op3(322006).
        const r = st.gsState.getSwitchExtra(0, s16(cmdU16(cmd, 8)), st.gsState.extraCounts ?? null);
        st.writeVar(bankBit(cmd, 0), s8(cmdU8(cmd, 0xa)), r);
        return;
      }
      case 212: { // GetChallengeGrade @0x150d3c (g2 @0x14a856)
        // LOCAL GameSwitch 2-bit grade table @GS+0x3202a (read @0x15012c; total
        // @0x150c88). Session default: -1 out of range, else the fresh 0 (a medal
        // is earned by op199, whose threshold map is the CHALLENGE sheet and is not
        // read here — so no grade is ever invented). Fires ONLY if the host disables it.
        if (typeof st.gsState.getChallengeGrade !== 'function') {
          st.refusePark('query:getChallengeGrade', 'getChallengeGrade disabled by the host', 'seam');
          return;
        }
        const r = st.gsState.getChallengeGrade(s16(cmdU16(cmd, 8)));
        st.writeVar(bankBit(cmd, 0), s8(cmdU8(cmd, 0xa)), r);
        return;
      }
      default:
        st.refusePark(`opcode:${op}:${opName(op)}`, `game op ${op} has no ported case`, 'seam');
    }
  };

  // ---- def-offset ([ev+4]/[ev+8] @0x176461 — RAW write; p5's -1/lock gates lived in
  // the p5 callee, the p6 callee has none: later writes DO overwrite while unlocked) ----
  // Event::SetScriptOffset @0x176460 is `str r1,[r0,#4]; strb r2,[r0,#8]` —
  // the lock byte is a RAW WRITE: r2=1 arms, r2=0 CLEARS (op74 @0x14a382-84
  // passes #0; Map::ShowField's arm leg @0x177ad4 passes #0 and stores #0
  // again @0x177adc). The pre-fix one-way latch (lock could only ever become
  // true) left defLocked stuck after 2100's op73 even though 2101's op74
  // ran — caught THIS round by the goal-1 probe: every post-episode-0
  // ShowField replayed the stale band instead of arming the new map.
  st.setDefOffset = (v, lock) => {
    st.gstate.defOffset = i32(v);
    st.gstate.defLocked = !!lock;
  };

  // ---- per-frame pump (cflScript::Run @0x13e4d9 + ScriptEngine::Run @0x142ed9 lane) ----
  st.clockNowMs = 0;
  st.scriptRun = () => {
    if (st.sc.state <= 1) return 0x100; // @0x13e4dc-e8
    if (st.sc.waiterHead && !st.sc.execMode) { // @0x13e4ea-f4
      if (!st.pollWaiter(st.clockNowMs)) return 0;
      st.sc.waiterHead = null;
    }
    st.sc.pump = 7; // @0x13e512-514
    st.runRunning();
    if (!(st.sc.pump & 1)) { // finished @0x13e534
      if (st.sc.block != null && st.sc.cursor < 0) st.finishedBlock = st.sc.block;
      st.sc.cursor = -1; // @0x13e54c
      st.sc.state = 1; // @0x13e550
      return 0x100;
    }
    return (st.sc.pump & 4) ? 0 : 0x1f21; // @0x13e556-62
  };
  st.engineRun = () => {
    if (!(st.eng.flags & 2)) return 0;
    for (;;) {
      if (st.eng.pending !== 0) {
        const id = st.eng.pending;
        st.eng.pending = 0;
        st.engineFireScript(id);
      }
      st.eng.flags |= 1;
      if (st.scriptRun() === 0) return 0;
      if (st.eng.pending !== 0) continue;
      st.eng.flags &= ~3;
      return 1;
    }
  };
  st.status = (s) => ({
    status: s,
    block: st.sc.block,
    waits: st.waits(),
    refusal: st.refusal ? { ...st.refusal } : null,
  });
}

function rop6VmBuildRunState(st) {
  /**
   * One frame. Returns status 'idle'|'busy'|'yield'|'done'|'refused'|'seam' —
   * NEVER throws. 'refused'/'seam' carry refusal {name, op, caseAddr}.
   */
  st.tick = (nowMs = Date.now()) => {
    st.clockNowMs = Math.trunc(Number(nowMs)); // integer ms at the door (p5 round-6 lesson)
    st.pollSametime();
    if (st.sc.state === 2) { st.gmFired = true; st.eng.flags |= 2; }
    if (!st.gmFired && st.eng.pending === 0 && st.sc.state !== 2) return st.status('idle');
    for (;;) {
      if (st.engineRun() === 0) return st.status(st.refusal && st.refusal.kind === 'refused' ? 'refused' : st.refusal ? 'seam' : 'busy');
      if (st.engineFireStacked()) return st.status('yield');
      if (st.engineDequeue()) continue;
      st.gmFired = false;
      if (st.refusal) return st.status(st.refusal.kind === 'refused' ? 'refused' : 'seam');
      return st.status(st.sc.state === 2 ? 'yield' : 'done');
    }
  };

  // ---- host API ----
  st.fireBlock = (id) => { // cflScriptEngine FireScript lane (p5 @0x10c775 shape; p6
    // ScriptEngine::FireScript @0x142d01 name-parity — wrapper bytes not re-read)
    // [p6-AS step 6] H-CB2: FireScript always resets the STATIC LogData
    // (ClearLog @0x15d11c via the Reset @0x142d78 — own re-read; the "newest
    // first" quote is BackLogMenu's sort leg, not the store).
    st.ev.backlog.length = 0;
    st.ev.backlogOpen = false;
    st.gmFired = true;
    st.engineFireScript(i32(id));
  };
  st.pendingBlock = (id) => {
    if (st.eng.flags & 8) {
      st.eng.queue.push(i32(id));
      return;
    }
    if (!(st.eng.flags & 4) || !st.gmFired) {
      st.gmFired = true;
      st.eng.pending = i32(id);
      st.eng.flags |= 2;
      return;
    }
    st.eng.stacked.push(i32(id));
  };
  st.enableQueue = () => { st.eng.flags |= 8; };
  st.takeEvents = () => st.events.splice(0, st.events.length);
  st.waits = () => {
    if (!st.sc.waiterHead) return [];
    const out = [];
    for (const op of st.eng.threadOps) {
      if (op < 0) continue;
      const k = st.kindOf(op);
      if (k !== null && !out.includes(k)) out.push(k);
    }
    return out;
  };
  st.state = () => ({
    block: st.sc.block, cursor: st.sc.cursor, state: st.sc.state, pump: st.sc.pump,
    control: st.sc.control, chunk: st.sc.chunk, file: st.sc.file16, tf: (st.sc.tfWord & 1) !== 0,
    tfWord: st.sc.tfWord, sticky: st.sc.sticky, counter6c: st.sc.counter6c, counter18: st.sc.counter18,
    groupOpen: st.eng.groupOpen, threadOps: [...st.eng.threadOps], sametimeOps: [...st.eng.sametimeOps],
    sametimeFlag: st.eng.sametimeFlag, netFlag: st.eng.netFlag, gmFired: st.gmFired, flags: st.eng.flags,
    ingame: st.ingame.arm, // [p6-AJ] the IngameEvent+4 one-shot byte (@0x9537e4+4)
    pending: st.eng.pending, queue: [...st.eng.queue], stacked: [...st.eng.stacked],
    waiter: st.sc.waiterHead !== null, finishedBlock: st.finishedBlock, skip: st.ev.skip,
    stackDepth: st.sc.stack.length,
    refusal: st.refusal ? { ...st.refusal } : null,
    localsDepth: st.sc.locals.length,
  });

  // ---- wait release verbs (one per ROP6_VM_WAITS kind with a verb). Verbs flip
  // the POLLED state only; the waiter releases at the next poll, exactly like the
  // engine's per-tick AND. Verdict kinds (qte/minigame) have NO ENTRY in
  // ROP6_VM_WAITS (that null is the census tripwire): only the host's earned
  // verdict may resolve them, and the census never does. [p6-AC] they DO have
  // player-lane METHODS below (resolveQte/resolveMinigame, see
  // ROP6_VM_VERDICT_RELEASES) — R-verdict.md §4 handoff hunk (1).
  // [p6-AS step 5] H-BB3: resolveTalent is NOT a verdict release — it is the
  // modeless answer-fire verb (QuitSelectState @0x15bc9c shape); no wait kind
  // arms behind it (the five talent ops park 'talk' motion).
  // The net-family parks (network/clear/costume) DO have one — resolveNet — because
  // the round-4 gate proved they are not network-bound (see ROP6_VM_SEAM_KINDS). ----
  st.advanceText = () => { st.ev.print.ack = true; }; // [ev+0xec] lane (PrintTalk proc)
  // [p6-AS step 6] H-CA2: the resume is the close pair the popup lane fired
  // (PopCloseCB @0x15e964 = strb 0,[r0,#6] releases the park; the pair
  // rides the event for QA — confirm = [0x1f1] bool @0x18e7d4, pressed =
  // [0x1f0] s8 @0x18e7e4). Argless = the legacy release (census/loop taps).
  st.resolvePrintPopup = (confirm = null, pressed = null) => {
    st.ev.print.popup = false;
    st.ev.print.popupText = null;
    if (confirm !== null || pressed !== null) {
      st.emit({ k: 'popup-close', confirm: confirm === true || confirm === 1, pressed: Number.isInteger(pressed) ? pressed : 0 });
    }
  };
  st.closePopup = () => { st.releaseKind('itempop'); };
  // ---- [P6-C03] EventSelect's answer lane (THEATER). A row release never fires by itself:
  // ChangeAnsMot's highlight leg stores [+0x31], its confirm leg locks [+0x33] and starts the close
  // motions, and the branch fires only at _sgTalkBack's motion-2 end (TalkBack_SpriteEnd -> SelectAns
  // ([+0x31])). `xref SelectAns` = 3 callers: @0x1b5824 (highlight store), @0x1b5978 (TalkBack fire),
  // @0x1b5ce0 (slot-0 expiry, SelectAns(-1) — no [+0x33] check, so it wins even mid-confirm).
  st.closeSelect = (answer) => { // InitSelect T @0x1b570c (SelectAns tail @0x1b579a)
    st.ev.select.open = false; // [+0x30] = 0 @0x1b573e
    st.ev.select.highlighted = -1; // [+0x31] = -1 @0x1b5738 ([+0x33] is NOT cleared — only op100 clears it)
    st.ev.select.answer = answer;
  };
  /** ChangeAnsMot(row, arg) T @0x1b57b0 — a release-inside on _pnlTAns{row} (forwarders @0x1b58c8-0x1b5952).
   *  The touch-type-3 gate (CheckAreaTouchTypeState @0x248cc4, release inside the pressed row) is the
   *  HOST's: call this only for such a release. The [+0x4]==2 gate (@0x1b57be-c4) is not modelled: op103
   *  opens straight into answering (the opening stagger is CHOICE-03, outside P6-C03). */
  st.releaseChoiceRow = (row) => {
    if (!st.ev.select.open) return 'choice-not-open';
    if (st.ev.select.confirmLocked) return 'choice-confirm-locked'; // ldrb [+0x33]; cbnz -> return @0x1b57b6-bc
    if (!Number.isInteger(row) || row < 0 || row >= st.ev.select.answers.length) return `bad-choice:${row}:of${st.ev.select.answers.length}`;
    const sel = st.ev.select.answers[row];
    if (row !== st.ev.select.highlighted) { // highlight leg @0x1b57e0-0x1b5838
      st.ev.select.highlighted = row; // SelectAns(row) @0x1b5824 -> strb [+0x31] @0x1b579e (no fire)
      st.events.push({ op: 103, block: st.sc.block, at: st.sc.cursor, k: 'select-highlight', index: row, branch: sel.branch, sfx: ROP6_VM_SELECT_SFX.highlight });
      return null;
    }
    st.ev.select.confirmLocked = true; // confirm leg: strb 1,[+0x33] @0x1b585c; SetSelectState(3) @0x1b586a; rows ChangeState(2)
    const stopTimer = st.ev.select.seconds > 0
      && applyRoP6Patch(st.sessionPatchPolicy, 'ROP6-B12', 'vm.choiceConfirmStopTimer', { selectId: st.ev.select.id, row, seconds: st.ev.select.seconds });
    st.events.push({
      op: 103, block: st.sc.block, at: st.sc.cursor, k: 'select-confirm', index: row, branch: sel.branch, sfx: ROP6_VM_SELECT_SFX.confirm,
      ...(stopTimer ? { stopTimer: true } : {}),
    });
    return null;
  };
  /** TalkBack_SpriteEnd T @0x1b5954 (motion 2, `cmp #2` @0x1b595e) -> SelectAns(ldrsb [+0x31]) @0x1b5970-78
   *  -> RunEventScript([+0x24+row*4], 0) @0x1b5790 + InitSelect. Motion 2 only follows SetCloseMot
   *  @0x1b3fa0, reached only from the confirm leg's row motions. */
  st.choiceTalkBackEnd = () => {
    if (!st.ev.select.open) return 'choice-not-open'; // InitSelect ran (an expiry won): the late SelectAns(-1) fires [+0x12]=-1 = nothing
    if (!st.ev.select.confirmLocked) return 'choice-not-confirmed';
    const index = st.ev.select.highlighted;
    const sel = st.ev.select.answers[index];
    if (st.gsState.setSwitchSelectCur) st.gsState.setSwitchSelectCur(st.ev.select.id, index, 1);
    st.closeSelect({ index, branch: sel.branch });
    st.events.push({ op: 103, block: st.sc.block, at: st.sc.cursor, k: 'select-answer', index, branch: sel.branch, text: sel.text });
    st.releaseKind('choice');
    return null;
  };
}

function rop6VmBuildVerdicts(st) {
  /** DRIVER COMPOSITE (tests, census, regen-reachability, route-verify): the native sequence for one
   *  intended row with the close animation collapsed — highlight leg (unless `index` is already
   *  highlighted, e.g. timed row 0), confirm leg, TalkBack motion-2 end. The PLAYER lane is
   *  releaseChoiceRow + choiceTalkBackEnd (P6-B009); it must not call this. */
  st.answerChoice = (index) => {
    if (!st.ev.select.open) return 'choice-not-open';
    if (!Number.isInteger(index) || index < 0 || index >= st.ev.select.answers.length) return `bad-choice:${index}:of${st.ev.select.answers.length}`;
    if (st.ev.select.confirmLocked) return 'choice-confirm-locked';
    if (st.ev.select.highlighted !== index) { const h = st.releaseChoiceRow(index); if (h !== null) return h; }
    const c = st.releaseChoiceRow(index);
    if (c !== null) return c;
    return st.choiceTalkBackEnd();
  };
  st.timeoutChoice = () => {
    if (!st.ev.select.open) return 'choice-not-open';
    if (st.ev.select.confirmLocked
      && applyRoP6Patch(st.sessionPatchPolicy, 'ROP6-B12', 'vm.timeoutChoiceAfterConfirm', { selectId: st.ev.select.id, highlighted: st.ev.select.highlighted })) {
      return 'choice-confirm-locked';
    }
    // DrawTimer slot-0 expiry @0x1b5cd4-e0: SelectAns(-1) -> `r3=(row==-1)` (@0x1b5768-6e) -> the DEFAULT
    // branch ldrsh [+0x12] @0x1b57a4, the same RunEventScript(id,0) lane @0x1b5790, then InitSelect;
    // InitTimer(0) @0x1b5ce8. No [+0x33] check: it also wins during a confirm's close animation.
    const branch = Number.isInteger(st.ev.select.defaultBranch) ? st.ev.select.defaultBranch : -1;
    st.closeSelect({ index: -1, branch });
    st.events.push({ op: 103, block: st.sc.block, at: st.sc.cursor, k: 'select-timeout', index: -1, branch });
    st.releaseKind('choice');
    return null;
  };
  st.resolveMono = () => st.releaseKind('mono');
  st.resolveField = () => { st.releaseKind('field'); st.releaseKind('fieldzoom'); st.releaseKind('flashlightcam'); };
  st.resolveCamera = () => { st.releaseKind('camera'); st.releaseKind('camera2'); };
  st.resolveObj = () => st.releaseKind('obj');
  st.resolveFade = () => { st.ev.fades = [null, null]; st.releaseKind('fadestate'); };
  st.fadeLevel = (f) => {
    if (!f) return null;
    const limit = Math.max(0, i32(f.args?.[3] ?? 0));
    const covered = limit > 0 ? Math.min(100, Math.trunc((Math.min(f.counter ?? 0, limit) * 100) / limit)) : 100;
    return f.flag === 2 ? covered : 100 - covered; // @0x1607ac ramp model (p5 @0x13ff3e shape)
  };
  st.stepFades = () => {
    let completed = false;
    for (let i = 0; i < st.ev.fades.length; i += 1) {
      const layer = st.ev.fades[i];
      if (!layer) continue;
      layer.counter = (layer.counter ?? 0) + 1;
      if (layer.counter >= Math.max(1, i32(layer.args?.[3] ?? 1))) {
        st.ev.fades[i] = null;
        completed = true;
      }
    }
    if (completed && !st.ev.fades[0] && !st.ev.fades[1]) st.releaseKind('fadestate');
  };
  st.resolveEffect = () => st.releaseKind('effect');
  st.resolveCover = () => st.releaseKind('cover');
  st.resolveEffWait = () => st.releaseKind('effwait');
  st.resolveStaff = () => st.releaseKind('staff');
  st.resolveCutIn = () => st.releaseKind('cutin');
  st.resolveTalk = () => st.releaseKind('talk');
  st.resolveGoal = () => st.releaseKind('goal');
  st.resolveFlashLight = () => st.releaseKind('flashlight');
  // GameScript::EndScript @0x1486bc — the engine's own resume path. It writes
  // strb.w r4(=1),[r0,#0x36d] @0x1486c4 (the net byte) and str.w r4,[r3,#0x1ac]
  // @0x1486ce (the ScriptPlay resume flag the engine reads itself). Reached by
  // IngameMain::NotifyResume via bl @0x17794a and by the NetCB error legs. Setting
  // [eng+0x36d] AND clearing the armed net-family waits releases Save/Run/clear/
  // costume parks — exactly the local release the round-4 gate proved exists.
  st.resolveNet = () => {
    st.eng.netFlag = true; // strb.w 1,[r0,#0x36d] @0x1486c4
    for (const k of ROP6_VM_NET_PARK_KINDS) if (st.ev.busy[k] > 0) st.ev.busy[k] = 0;
  };
  st.setSkip = (v) => { st.ev.skip = v !== false && v !== 0; };
  // [p6-AS step 6] H-CF1b: the talk-cell verbs (loop targets for the router's
  // form-2/7 cells). changeAutoMode ALWAYS toggles (eor @0x15f5a0 — the arg
  // is ignored); openBacklog toggles auto AND opens the backlog UI; the open
  // state lives in backlogOpen (NOT ev.backlog=true — that would clobber the
  // H-CB3 log array). setStaffWord stores the PressStaff speed (fresh bss 0).
  st.changeAutoMode = (_v) => { st.ev.auto = !st.ev.auto; return st.ev.auto; };
  // IngameEvent::StartBacklog @T 0x1b0538: only clears auto when it was ON (never toggles auto ON).
  st.openBacklog = () => { if (st.ev.auto) st.ev.auto = false; st.ev.backlogOpen = true; return true; };
  st.closeBacklog = () => { st.ev.backlogOpen = false; return true; };
  st.setStaffWord = (v) => { st.ev.staffWord = v | 0; return st.ev.staffWord; };

  // ---- [p6-AC] the two VERDICT release verbs (R-verdict.md §4 handoff hunk (1)) ----
  // Thin wrappers over releaseKind mirroring resolveNet @0x1486c4, but the PLAYER
  // earned the verdict first: the census never wires them (ROP6_VM_WAITS keeps
  // qte/minigame null — rop6-vm.test.js pins BOTH halves: these methods
  // exist for the player lane AND the census table stays null).
  // [p6-AS step 5] H-BB3: resolveTalent (kept, below) is the third METHOD but
  // not a verdict release — it is the modeless answer fire; the 'talent' wait
  // kind is retired (nothing arms it, so its release line is a no-op).
  // Each fires the verdict's script EXACTLY like Event::RunEventScript(int,bool)
  // @0x17799c: `adds r3,r5,#1; beq` @0x1779aa — id -1 runs NOTHING (the QTE
  // fall-through @0x1a9bd4 leg / the talent `+1==0` guard @0x15bcb0); else the id
  // drains through RunSavedScriptNum @0x177964 — `cbz r2` @0x177978 on arg2 — ALL
  // three verdict legs pass 0 (QTE Update `bl RunEventScript(+4,0)` @0x1a9bcc-
  // @0x1a9bd4; Talent::QuitSelectState @0x15bcc0; the six MiniGame_* OnDraw
  // pending-slot legs @0x1a148c/@0x1a2f36/@0x1a5950/@0x1a73e8/@0x1a8a76/@0x1a9836),
  // so the fire is the band ADD @0x177990: absolute = scp + [Event+4] — identical
  // to a select answer (SelectAns @0x16468c also passes 0), so the event carries
  // the RELATIVE id and the loop chases it through the SAME lane.
  // QTE destroy-after-run order @0x1a9bd4 (script) -> @0x1a9bd8 (deleting dtor):
  // the fire is recorded BEFORE the kind releases — and the WHOLE kind releases
  // (the singleton is destroyed, `IsActivated @0x1a9b34` goes false for every
  // parked Play_*/Set_TabRushNode, e.g. a tabRush block's op139+5x-op140 group).
  st.verdictRelease = (kind, scp) => {
    if (!Number.isInteger(scp)) return { refusal: `rop6-${kind}-script-not-integer:${String(scp)}` }; // named, parks stay armed
    if (scp + 1 !== 0) { // -1 = run nothing (the @0x1779aa adds/beq sentinel)
      st.events.push({ op: -1, block: st.sc.block, at: st.sc.cursor, k: 'verdict-fire', kind, id: scp });
    }
    if (st.ev.busy[kind] > 0) st.ev.busy[kind] = 0; // destroy-after-run (release the whole kind)
    if (st.refusal && st.refusal.kind === 'seam' && String(st.refusal.name).startsWith(`wait:${kind}`)) st.refusal = null;
    return { fired: scp + 1 === 0 ? null : i32(scp) };
  };
  // MiniGame_QTE::Update @0x1a9b94 on the verdict byte +0xc (`__NoticeResult(i)`
  // = `str r1,[r0,#0xc]; bx lr` @0x1a9ed8): 1 -> RunEventScript([QTE+4]=win) —
  // spec.win; 2 -> the state-2 leg @0x1a9bea-@0x1a9bee runs [QTE+8]=lose —
  // spec.lose. The caller (the loop's model) passes the verdict AND the id it
  // selected; a verdict outside {1,2} is NOTHING the engine ever stores, so it
  // refuses by name without releasing.
  st.resolveQte = (verdict, scp) => {
    if (verdict !== ROP6_VM_QTE_WIN && verdict !== ROP6_VM_QTE_LOSE) {
      return { refusal: `rop6-qte-verdict-invalid:${String(verdict)} (+0xc only 1 win / 2 lose — @0x1a9ed8)` };
    }
    return st.verdictRelease('qte', scp);
  };
  // Talent::QuitSelectState @0x15bc9c: reads the answer byte +0x275 (@0x15bca4),
  // resolves GetSelectScpNum(answer) @0x15a5f8 (the op145 triple +0x38/+0x3c/
  // +0x40 @0x15c78a-@0x15c79a), guards -1 (@0x15bcb0) and runs it @0x15bcc0 —
  // scp comes from the caller's GetSelectScpNum-equivalent (the talent model).
  // [p6-AS step 5] H-BB3: the MODELESS answer fire (BB §2: press -> sprite-end
  // -> SendPingPong(0x31) -> NetCB(0x31) -> QuitSelectState -> triple[answer]).
  // It emits the verdict-fire the loop chases through the band lane; the
  // busy['talent'] release inside verdictRelease is a no-op (the kind is
  // retired — nothing arms it; the script parks are 'talk' motion now).
  // [p6-AS step 6] the modeless fire moves the talent mirror to 5
  // (QuitSelectState @0x15bcc6 tail — unconditional, even the -1 leg; BB §2).
  // A host-garbage (non-integer) scp refuses with NO state change (named, parks
  // stay armed — the device has no counterpart, so the mirror must not move).
  st.resolveTalent = (scp) => { const r = st.verdictRelease('talent', scp); if (!r.refusal) { st.talent.seen = true; st.talent.shadow = 5; st.talent.retryHold = false; } return r; };
  // [p6-AO round 10] the op151 RETRY verb: Talent::QuitGameStart @0x15bc54,
  // the player pressing retry after a talent bad end (bad-end blocks
  // 26357/68357 terminate in op151). Device order: SetState(5,-1) FIRST
  // (@0x15bc54-5e), then the -1-guarded fire (adds r0,r1,#1; beq @0x15bc66-68
  // skips ONLY when [form+0x2ec]==-1), RunEventScript([+0x2ec],0) @0x15bc74
  // (the band ADD @0x177990 — the loop chases the verdict-fire exactly like
  // an answer), then the one-shot `str -1,[r4,#0x2ec]` @0x15bc78-7c (the
  // CALLER clears its [0x2ec] mirror — the loop's talent model). The scp
  // arrives from the caller's mirror (the loop reads model.state.retryScp);
  // a host-garbage (non-integer) scp refuses with NO state change, and a
  // call with no armed hold refuses `rop6-talent-retry-unarmed` (the device
  // has no retry press with no form — fail-closed, never an invented fire).
  // -1 (armed-then-fired) still runs SetState(5) and releases, firing
  // nothing — exactly the beq leg. NEVER auto-called (trap #4).
  st.talentRetryHeld = () => st.talent.retryHold;
  st.talentRetryFire = (scp) => {
    if (!st.talent.retryHold) return { refusal: 'rop6-talent-retry-unarmed (QuitGameStart @0x15bc54 runs only behind an armed op151 retry — no hold, no fire, no state change)' };
    if (!Number.isInteger(scp)) return { refusal: `rop6-talent-script-not-integer:${String(scp)}` };
    const r = st.verdictRelease('talent', scp); // the -1-guarded fire (RunEventScript(scp,0) @0x15bc74)
    st.talent.seen = true;
    st.talent.shadow = 5; // SetState(5,-1) @0x15bc54-5e (order vs the fire is unobservable at the script boundary)
    st.talent.retryHold = false;
    st.resolveTalk(); // the SetState(5) releases the kind (ProcessStart shadow>4 @0x15a68c)
    return r;
  };
  // Minigame: the pending slot the game armed (keypad +0x1c0 @0x1a951c/@0x1a956c,
  // roll +0xf4 @0x1a893e, and the four other games' legs — R §3), consumed by the
  // panel OnDraw through the same RunEventScript @0x17799c.
  st.resolveMinigame = (scp) => st.verdictRelease('minigame', scp);
  // [p6-CT] the TIMER EXPIRY's force-exit (EventTimer::DrawTimer, THEATER:
  // MiniGame_QTE::IsActivated @0x1b5d76 -> ExitForced @0x1b5dcc = virtual
  // delete + slot 0 @0x1ffd64-@0x1ffd78, NO Update/NoticeResult; a live
  // MiniGame_* -> CloseMiniGame @0x1b5dc6 -> KillForced, e.g. Lockpick
  // @0x1f66e8). The owner is gone and NO verdict script runs: the park
  // releases with nothing fired = verdictRelease(kind, -1). Not a verdict.
  st.forceExitVerdict = (kind) => (kind === 'qte' || kind === 'minigame'
    ? st.verdictRelease(kind, -1)
    : { refusal: `rop6-force-exit-kind:${String(kind)} (only the QTE singleton and the MiniGame_* owners are force-exited @0x1b5dcc/@0x1b5dc6)` });
}

function rop6VmBuildField(st) {

  // ---- [p6-AC] the field lanes (the playthrough's map layer; record fields
  // read from @0x1aca08's own legs THIS round, not inherited) ----
  // The port's field state mirrors the two objects the engine reads:
  // - Singleton<Map>::_pInstance @0x9538c0 (the GOT both lanes resolve:
  //   RunMapFirstScript @0x177a34-3a, ChangeMap @0x15f310): +8 map, +0xc sub
  //   (ChangeMap's stores @0x15f318/@0x15f322), +0x18 = the PENDING FIRST-SCRIPT
  //   SLOT the story lane left named: fresh -1 (`Map::Init @0x17629c
  //   str r3(-1),[r0,#0x18]`), consumed by RunMapFirstScript (@0x177a3c read,
  //   @0x177a4e one-shot `str -1`), and the only writer this scan found besides
  //   Init is `Map::SetCurActiveMapIdxByEpiGoalIdx @0x176408`: @0x176424 arms it
  //   from the EpiGoal record table ([mgr+0x3c] + 20*goalIdx, word +8 — a
  //   runtime record lane the port refuses by name; a host may arm it through
  //   loadField({ firstScript })).
  // - the shown field's stSlmData record (blob `slm.png/1_<n>.bin` read in
  //   place): root u32@+0x20 = the script def-offset BAND — Map::ShowField
  //   arms it through Event::SetScriptOffset(band, 0) ONLY while the Event+8
  //   lock byte is clear (@0x177ac4 `ldrb r3,[r0,#8]; cbnz` skip, @0x177ad2
  //   `ldr r1,[r3,#0x20]`, @0x177ad4 `bl #0x176460`, @0x177adc `strb 0,[r0,#8]`
  //   — @0x177ad2-@0x177adc re-read THIS round).
  // - THE TAP: `cSlmObj_Field::__InputProc_Collision @0x1aca08` — CORRECTION
  //   this round from its own bytes: the `ldrsh r5,[obj,#0x14]` @0x1aca14 (pair
  //   with +0x16 @0x1aca18) is the PRESS COORDINATE from the touch record
  //   ([input+0x80] @0x1aca02, accessor vtbl+0x28 @0x1aca0c): r5/r2 are stored
  //   to sp @0x1aca1e/@0x1aca20 for the field's slot-8 hit test @0x1aca22 and
  //   for `__SetTouchEffectParam @0x1ac920` (field, x, y, mode), where they are
  //   coordinate-transformed (`subs r6,r6,cam.x` @0x1ac952, *100 /zoom
  //   `blx #0x770818` @0x1ac95a-@0x1ac96e). The FIRE operand is RELOADED into
  //   r5 at @0x1acab0-@0x1acab8: `blx [child vtbl+0x60]` =
  //   `cSlmObj_EventableBase::GetScriptNumber @0x1ad58d` — `ldr r3,[obj,#4];
  //   ldr r0,[r3,#0x2c]` — the child RECORD's u32@+0x2c — reached only through
  //   `blx [child vtbl+0x5c]` = `IsHasEvent @0x1ad579` (record flags & 0x1000
  //   @0x1ad57c-@0x1ad580 AND the +0x2c value >= 0 — the mvns/lsrs @0x1ad584-86
  //   idiom, trap #1 read with its legs); r5 defaults -1 @0x1aca30 and the fire
  //   gate is `cmp r5,#0; blt` @0x1aca70-@0x1aca72 (negative = no fire, return
  //   0 @0x1ac9c2). The fire itself: `bl #0x17799c` @0x1aca80 with r0 =
  //   Singleton<Event>::_pInstance @0x9538b0 (GOT @0x93d124 — resolved this
  //   round), r1 = r5, r2 = 0 -> RunEventScript(scriptNo, FALSE) -> the band add
  //   @0x177990 -> FireScript @0x13f5b0.
  st.fieldLane = {
    loaded: false,
    fieldNo: null,
    band: null, // record u32@+0x20 (@0x177ad2)
    firstScript: -1, // Map+0x18 (@0x17629c fresh, @0x177a4e cleared)
    objects: [], // eventable children [{uid, scriptNo}] by the getters above
  };
  /** Register the shown field (the loop parses `slm.png/1_<n>.bin` with the
   *  field.js committed reducer + the two cited words). Mirrors Map::ShowField's
   *  ARM step only (the fire is mapFirstScript()): band while unlocked.
   *  [p6-AJ] ShowField does NOT touch Map+0x18 (ChangeMap @0x15f30e-22 stores
   *  +8/+0xc only; the slot is written by Init @0x17629c / the EpiGoal arm
   *  @0x176424 and cleared ONLY by RunMapFirstScript @0x177a4e) — so an
   *  already-armed firstScript SURVIVES the record load; pass firstScript
   *  explicitly (null = leave it). */
  st.loadField = ({ fieldNo = null, band = null, objects = [], firstScript = null } = {}) => {
    if (!Number.isInteger(fieldNo) || fieldNo < 0) return { refusal: `rop6-field-load-bad-map:${String(fieldNo)}` };
    if (band !== null && !Number.isInteger(band)) return { refusal: `rop6-field-load-bad-band:${String(band)}` };
    if (!Array.isArray(objects)) return { refusal: 'rop6-field-load-objects-not-array' };
    for (const o of objects) {
      if (!Number.isInteger(o?.uid) || !Number.isInteger(o?.scriptNo)) return { refusal: `rop6-field-load-bad-object:${JSON.stringify(o)}` };
    }
    if (firstScript !== null && !Number.isInteger(firstScript)) return { refusal: `rop6-field-load-bad-first-script:${String(firstScript)}` };
    st.fieldLane.loaded = true;
    st.ev.backlogOpen = false;
    st.fieldLane.fieldNo = fieldNo;
    st.fieldLane.band = band;
    st.fieldLane.objects = objects.map((o) => ({ uid: o.uid, scriptNo: o.scriptNo }));
    if (firstScript !== null) st.fieldLane.firstScript = i32(firstScript);
    // Map::ShowField @0x177ac4-@0x177adc: the lock byte gates the record arm.
    if (band !== null && !st.gstate.defLocked) {
      st.setDefOffset(band, false); // bl SetScriptOffset(band, 0) @0x177ad4 (@0x176460/@0x176462)
    }
    st.emit({ k: 'field-load', fieldNo, band, objects: st.fieldLane.objects.length, defOffset: st.gstate.defOffset, locked: st.gstate.defLocked });
    return { loaded: true, fieldNo, band };
  };
  /** [p6-AS step 4] Map::ShowSubField's record arm (@0x1764ae-@0x1764c6 —
   *  op235's @0x14a056 leg (r1=1) and op236's @0x149fba leg (r1=0) converge
   *  on it): while UNLOCKED (`ldrb [r0,#8]; cbnz` @0x1764ae-@0x1764b0),
   *  re-arm the CURRENT record's band with lock 0 (`bl SetScriptOffset`
   *  @0x1764be + the redundant `strb 0` @0x1764c6). The +0x50 fallback
   *  record (@0x1764ec) is unmodelled (the port keeps one band): with no
   *  record loaded this is a named no-op, never a throw. */
  st.armSubfieldBand = () => {
    if (!st.fieldLane.loaded || st.fieldLane.band === null) return { armed: false, reason: 'rop6-subfield-no-record' };
    if (st.gstate.defLocked) return { armed: false, reason: 'rop6-subfield-locked' };
    st.setDefOffset(st.fieldLane.band, false);
    return { armed: true, band: st.fieldLane.band };
  };
  /** RunMapFirstScript @0x177a28 — Map::ShowField's tail (`b.w @0x177ae6`): the
   *  slot -1 leg fires `RunEventScript(0, 0)` @0x177a70-@0x177a74 (`movs r1,#0`)
   *  = the def offset ABSOLUTE; a slot >= 0 fires `RunEventScript(slot, 1)`
   *  @0x177a42-@0x177a44 = the RAW armed id (the EpiGoal lane @0x176424 — the
   *  port only sees one through loadField({firstScript})). Either way the slot
   *  clears to -1 @0x177a4e. */
  st.mapFirstScript = () => {
    if (!st.fieldLane.loaded) return { refusal: 'rop6-map-first-no-field (RunMapFirstScript runs on the shown field — call loadField first)' };
    const slot = st.fieldLane.firstScript;
    st.fieldLane.firstScript = -1; // @0x177a4e str -1 (the slot ONLY — [p6-AS step 4]: @0x177a28 stores nothing to +4/+8, so defLocked is never cleared here, exactly like the device)
    const fired = slot + 1 === 0 ? st.gstate.defOffset : slot; // -1 -> 0+defOffset (@0x177a70); else RAW (flag-1 @0x177a42)
    st.emit({ k: 'map-first', fieldNo: st.fieldLane.fieldNo, slot, fired });
    return { fired, via: slot + 1 === 0 ? 'map-first-band' : 'map-first-slot' };
  };
  /** The collision tap — the engine's fire from the object id INWARD (the
   *  screen-tap -> object resolution upstream is the field/screens lane).
   *  objectId = the eventable child's uid (record u16@+0x0e — the key HitTest
   *  @0x1ad6c4-@0x1ad6c6 returns and FindChildObject @0x1ab7b1 indexes by). */
  st.fieldTap = ({ objectId, objects = null } = {}) => {
    if (!Number.isInteger(objectId)) return { refusal: `rop6-field-tap-bad-object:${String(objectId)}` };
    if (!st.fieldLane.loaded) return { refusal: 'rop6-field-tap-no-field (cSlmObj_Field::__InputProc_Collision runs on the shown field — call loadField first)' };
    // [p6-FA] `objects` = the field lane's LIVE eventable list (the loop applies the
    // op122/123/124 runtime state, boot.js liveEventables); absent = the record list.
    const child = (Array.isArray(objects) ? objects : st.fieldLane.objects).find((o) => o.uid === objectId);
    if (!child) return { refusal: `rop6-field-tap-unknown-object:${objectId} (no eventable child with that uid on field ${st.fieldLane.fieldNo})` };
    if (child.scriptNo < 0) return { refusal: `rop6-field-tap-no-event:${objectId} (GetScriptNumber < 0 — the engine's cmp #0; blt @0x1aca70-72 fires nothing)` };
    const fired = i32(child.scriptNo + st.gstate.defOffset); // RunEventScript(scriptNo, 0) @0x1aca80 -> the band add @0x177990
    st.emit({ k: 'field-tap', objectId, scriptNo: child.scriptNo, fired, defOffset: st.gstate.defOffset });
    // scriptId = the id the collision leg hands to RunEventScript (the P6-AD
    // ui contract ROP6_FIELDTAP_CONTRACT; fired = scriptId + band, the id the
    // engine actually executes after the @0x177990 add).
    return { fired, scriptId: fired, scriptNo: child.scriptNo };
  };

  // ---- [p6-AJ] the IngameEvent+4 one-shot byte (the hub re-fire gate) and
  // the Map::SetCurActiveMapIdxByEpiGoalIdx arm lane (the EpiGoal table is
  // SETTLED — see boot.js startEpisode: SET_16, 278 rows x 20B at the
  // GameUtilXls field 0x3c @0x192632 enum 16). ----
  /** Proc's consume (@0x1650e4 ldrsb [X,#4] -> tbb -> @0x165102 strb 0):
   *  returns the byte and clears it. 1 = the field re-show / map-first fire;
   *  2/3/4 = exit transitions (no fire); 0 = idle. */
  st.consumeIngameArm = () => { const a = st.ingame.arm; st.ingame.arm = 0; return a; };
  /** Map+0x18 armed directly (the @0x176424 `str r3,[r0,#0x18]` leg's value;
   *  -1 = the @0x17643c false leg / Map::Init fresh state @0x17629c). */
  st.armMapFirstScript = (value) => {
    if (!Number.isInteger(value)) return { refusal: `rop6-map-first-arm-not-integer:${String(value)}` };
    st.fieldLane.firstScript = i32(value);
    st.emit({ k: 'map-first-arm', slot: st.fieldLane.firstScript });
    return { armed: st.fieldLane.firstScript };
  };
  /** GameSwitch::SetCurEpisodeIdx @0x15079c (`strh r1,[r0,#6]`) — the epi word
   *  SetSwitchClear reads back through the ldrsheq guard @0x1485b4. */
  st.setCurEpisodeIdx = (id) => ({ epiNum: st.defGs.setCurEpisodeIdx(id) });
  /** GameSwitch::GetEpiState @0x152c88 — read-only publish for host screens. */
  st.getEpiState = (id) => st.defGs.getEpiState(id);
}

function rop6VmBuildMenuItems(st) {

  // ---- [p6-AO] THE IN-GAME MENU (IngameGame) — close-mode byte +0x114 ------
  // Re-read THIS round from THIS build. `IngameGame::SetIngameCloseMot(char)
  // @0x15e504` arms the mode ONLY while the byte is -1 (`ldrsb r3,[r0,#0x114];
  // adds #1; beq enter; pop` @0x15e508-@0x15e516) then stores it
  // (@0x15e52a). The ARMS, each a HUD button: `_sgItemBut__OnAction @0x15e69e
  // movs r1,#0`, `_sgBackBut__OnAction @0x15e692 -> 1`, `_sgTalkBut__OnAction
  // @0x15e686 -> 2`, `_sgMenuBut__OnAction @0x15e6b6 -> 4`; and
  // `Event::RunEventScript @0x177a12-@0x177a18` tails SetIngameCloseMot(r0 =
  // the live IngameGame form, 3) whenever a script is freshly armed.
  // `IngameGame::IngameClose @0x15e13c` (mode dispatch on `ldrb [r0,#0x114]`
  // @0x15e140, sxtb @0x15e148):
  //   0 -> bl 0x176f88; tail SetIngameState(2)   @0x15e164-@0x15e16e
  //   1 -> tail Event::RunEventScript([Event+0x10], 0) @0x15e180-@0x15e18e
  //   2 -> tail Event::RunEventScript([GS+0x330], 0)   @0x15e192-@0x15e1a8 (op196's field; T: +0x334 @0x19b5c4)
  //   3 -> tail Event::RunSavedScriptNum()             @0x15e172-@0x15e17c (@0x177964)
  //   other -> bl 0x176f88; tail SetIngameState(4)     @0x15e156-@0x15e160
  // [Event+0x10] (mode 1's word — [p6-AO round 10] the "sole writer"
  // claim is CORRECTED: the sweep missed stage-2): writers are
  // `IngameMain::Init @0x17700a str r2(#-1),[r0,#0x10]` (fresh -1) AND
  // op127's stage-2 @0x14b006-1a (`str r2,[r3,#0x10]`, literal [0x14ba00] =
  // 0xffffd588 -> slot [0x93d124] = Singleton<Event> @0x9538b0 — no other
  // `str [r?,#0x10]` in stage-2 0x149000-0x14c000, scanned this round).
  // Mode 1 fires it (menu button's close path: _sgMenuBut motion-2 end ->
  // CheckCloseMot(1) @0x15e8ce-d0 -> IngameClose @0x15e180-8e), skipping on
  // -1 at the adds/beq @0x1779aa-@0x1779ac.
  st.menu = { mot: -1 }; // [IngameGame+0x114]; the port's closed sentinel is the ONLY value SetIngameCloseMot accepts (@0x15e510); OnConstruct @0x15e3e8 re-stores the build argument per form rebuild — the port's rebuild moment is startBlock (below) and the close itself (single-threaded scene).
  st.openIngameMenu = (mot) => { // SetIngameCloseMot @0x15e504
    if (!Number.isInteger(mot) || mot < -0x80 || mot > 0x7f) return { refusal: `rop6-menu-mot-invalid:${String(mot)} (char lane @0x15e52a strb)` };
    if (st.menu.mot !== -1) return { armed: false, mot: st.menu.mot, why: `rop6-menu-already-open:${st.menu.mot} (adds #1/beq gate @0x15e510-@0x15e516 — the engine NO-OPS)` };
    st.menu.mot = mot;
    st.emit({ k: 'menu-open', mot });
    return { armed: true, mot };
  };
  /** IngameGame::IngameClose @0x15e13c — the dispatch above. Never throws; an
   *  unknown mode takes the @0x15e156 default leg. `fired` = the raw script
   *  number BEFORE the band add (RunEventScript flag 0 adds [Event+4] at
   *  @0x177990 — the LOOP chases it exactly like a verdict-fire). */
  st.closeIngameMenu = () => {
    const mot = st.menu.mot;
    st.menu.mot = -1; // the port's form-rebuild analogue (OnConstruct @0x15e3e8)
    switch (mot) {
      case -1:
        // Never armed: the engine COULD only reach IngameClose through
        // CheckCloseMot @0x15e1b8 (`ldrsb r3,[r0,#0x11c]` @0x15e1c4,
        // `cmp r3,r1` @0x15e1c8, `bne out` @0x15e1ca ([p6-AS]: the salvage
        // cited `cmp r3,#3` — the compare is against the r1 argument, not an
        // immediate) behind the release gate `cmp r3,#2` @0x15e1be) and +0x11c
        // is armed ONLY by SetIngameCloseMot (@0x15e54c/@0x15e556) together
        // with +0x114 — a -1 here is a close of a menu that was never opened.
        // The byte leg would be the @0x15e156 DEFAULT (sxtb -1 matches no case
        // -> SetIngameState(4)); the port's scene has no menu surface to
        // close, so the dispatch is reported, nothing fires. Never throws.
        st.emit({ k: 'menu-close', mode: -1, via: 'default leg @0x15e156 — port scene had no menu armed; nothing fires' });
        return { mode: -1, fired: null, state: null };
      case 0:
        st.emit({ k: 'menu-close', mode: 0, via: 'SetIngameState(2) @0x15e168' });
        return { mode: 0, fired: null, state: 2 };
      case 1: {
        // [p6-AO round 10] [Event+0x10] = op127's word (fresh -1 @0x17700a):
        // RunEventScript(id,0) @0x15e180-8e, skipping on -1 @0x1779aa — the
        // mode-2 mirror (rop6-hud-back-singleton CLOSED).
        const id = st.ev.stores.obj10 ?? -1;
        if (id + 1 === 0) {
          st.emit({ k: 'menu-close', mode: 1, via: 'RunEventScript(-1) skip @0x1779aa', fired: null });
          return { mode: 1, fired: null, state: null };
        }
        st.emit({ k: 'menu-fire', mode: 1, id });
        return { mode: 1, fired: id, state: null };
      }
      case 2: {
        const id = st.defGs.headSeq | 0; // [GS+0x330] @0x15e1a0 (op196's field; T: +0x334 @0x19b5c4)
        if (id + 1 === 0) { // fresh -1 (InitSaveDGameData @0x15356a) -> skip
          st.emit({ k: 'menu-close', mode: 2, via: 'RunEventScript(-1) skip @0x1779aa', fired: null });
          return { mode: 2, fired: null, state: null };
        }
        st.emit({ k: 'menu-fire', mode: 2, id });
        return { mode: 2, fired: id, state: null };
      }
      case 3:
        // RunSavedScriptNum @0x177964: [Event+9] armed -> re-fires [Event+0xc]
        // (raw when [Event+0xa] set @0x177978-@0x17797a, +band @0x177990).
        // The port's scene has no separate saved-script triple — a menu opened
        // and closed mid-block RESUMES the same running block in place. No fire.
        st.emit({ k: 'menu-close', mode: 3, via: 'RunSavedScriptNum @0x177964 — port scene resumes in place' });
        return { mode: 3, fired: null, state: null };
      default:
        st.emit({ k: 'menu-close', mode: mot, via: 'SetIngameState(4) @0x15e15a' });
        return { mode: mot, fired: null, state: 4 };
    }
  };

  // [p6-AS step 7] H-CH2: Item::AddItem(slotA, slotB) @0x14db24 — merge two
  // filled slots. Recipes ride gsState.mergeTables = { s11:{count,stride,
  // rows}, s12:{count,stride,rows} } (the boot seam; absent -> rc -1 + a
  // named refusal, never a throw). Returns { rc, row, mergeScript } with the
  // device's rc domain (-1 unmergeable/no-recipe, 0 result-less/empty-slot,
  // else the insert count); the [0x4b4] mirror (lastMerge) carries the script.
  st.mergeItems = (a, b) => {
    const T = st.gsState.mergeTables ?? null;
    const noTables = { rc: -1, row: -1, mergeScript: -1, refused: 'rop6-merge-no-tables (SET_11/SET_12 ride the boot mergeTables seam — a synthetic session has no recipes)' };
    if (!T || !T.s11 || !T.s12 || !Number.isInteger(T.s11.count) || !Number.isInteger(T.s12.count)
      || !Number.isInteger(T.s11.stride) || !Number.isInteger(T.s12.stride)) return noTables;
    const slotItem = (s) => (Number.isInteger(s) && s >= 0 && s < st.itemSlots.length ? st.itemSlots[s] : -1);
    const ia = slotItem(a);
    const ib = slotItem(b);
    // The empty-slot 0-exits (`beq.w @0x14db3e/@0x14db4c -> @0x14dc82`): NO
    // consume, NO SetItemMergeSwitch, NO [0x4b4] write — the stale mirror
    // survives (unreachable via the guarded UI; modelled exactly anyway).
    if (ia === -1 || ib === -1) return { rc: 0, row: -1, mergeScript: st.lastMerge.script };
    // The (lo,hi) sort (@0x14db56-7c normalizes BOTH the slot pair into
    // (r5,r6) and the item pair into (r7,r8) — re-traced this round).
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const ilo = slotItem(lo);
    const ihi = slotItem(hi);
    // Mergeable: s8 SET_11+0x10 on BOTH sides (`ldrsb @0x14db88/@0x14dba4`;
    // 0 -> the movs r6,#0xff -1 exit @0x14db8e). OOB ids take the -1 leg too
    // (a DELIBERATE safe deviation: the device wild-reads the row, but an
    // OOB id can never equal a recipe's u16 pair, so -1 is the outcome
    // either way).
    const mergeable = (id) => {
      if (id < 0 || id >= T.s11.count) return false;
      const dv = new DataView(T.s11.rows.buffer, T.s11.rows.byteOffset + id * T.s11.stride, T.s11.stride);
      return dv.getInt8(0x10) !== 0;
    };
    if (!mergeable(ilo) || !mergeable(ihi)) return { rc: -1, row: -1, mergeScript: -1 };
    // Recipe scan: GetXlsCount(0xc) rows, stride 16, ldrh pairs in BOTH
    // orders per row (@0x14dbc4 + the swap leg @0x14dc86-8a); first match
    // wins. No match -> -1 (@0x14dbd0 beq fallthrough to @0x14db8e).
    let row = -1;
    for (let r = 0; r < T.s12.count; r += 1) {
      const dv = new DataView(T.s12.rows.buffer, T.s12.rows.byteOffset + r * T.s12.stride, T.s12.stride);
      const x = dv.getUint16(0, true);
      const y = dv.getUint16(2, true);
      if ((x === ilo && y === ihi) || (x === ihi && y === ilo)) { row = r; break; }
    }
    if (row === -1) return { rc: -1, row: -1, mergeScript: -1 };
    const rdv = new DataView(T.s12.rows.buffer, T.s12.rows.byteOffset + row * T.s12.stride, T.s12.stride);
    const results = [rdv.getInt16(4, true), rdv.getInt16(6, true), rdv.getInt16(8, true)];
    const script = rdv.getInt32(0xc, true); // ldr.w @0x14dbf8 (i32: -1 is 0xffffffff)
    // SetItemMergeSwitch(row,1) @0x151320 (@0x14dc06) + its tails (the
    // AddSendDataForServer(kind 6) queue-only marker + AddChallengeCnt(19,1)
    // @0x151194 — both run ONLY when the write landed).
    const sw = st.defGs.setItemMergeSwitch(row, 1);
    if (sw.written) {
      st.challengeModel.addChallengeCnt(19, 1);
      st.emit({ k: 'merge-server-post', row, kind: 6 });
    }
    // Consume hi-then-lo (RemoveSlotIdx @0x14d978 @0x14dc1a-24 with r1=r6
    // then r1=r5; the [slot+6] record-byte clear @0x14dc0c-16 has no port
    // carrier — slots carry ids only).
    st.itemModel.removeSlotIdx(hi);
    st.itemModel.removeSlotIdx(lo);
    // Results: InsertItem per non--1 + the UNCONDITIONAL count++ (@0x14dc62-66
    // backs the increment past the bl — the device counts even a full-slot
    // no-write @0x14dabc, and so does the port).
    let rc = 0;
    for (const res of results) {
      if (res === -1) continue;
      st.itemModel.insertItem(res);
      rc += 1;
    }
    // Merge-pop record + [0x4b4] (AddItemMergePopIdx @0x158c20 @0x14dc70 +
    // `str.w [r5,#0x4b4]` @0x14dc74 — per result, same script each time;
    // the port mirrors the script). The SetState(4) ItemPop show (@0x14dc8c-90)
    // is the UI's (the device calls it even with a NULL form — the port
    // never crashes there; the host shows the popup from the rc>0 leg).
    st.lastMerge.script = script;
    st.lastMerge.row = row;
    st.lastMerge.rc = rc;
    st.emit({ k: 'merge', row, rc, script });
    return { rc, row, mergeScript: script };
  };
}

function rop6VmBuildInventory(st) {
  // [p6-AS step 7] H-CH2: InvenGame::SetState(7) use/pass fire legs — the
  // @0x1596ca-ea guard ([0x477]!=-1 @0x1596ca-d2 AND slot content!=-1
  // @0x1596d4-de) gates the arm ([0x29]=1 @0x1596e2, [0x2a]=slot @0x1596ea);
  // the fire is -1-gated (r2=1 @0x1596be/@0x15973c + bne @0x1596ee skips) and
  // runs RunEventScript(script,0) @0x17799c -> the band add @0x177990.
  // (Guard-fail fires NOTHING here: the device's fallthrough depends on the
  // SetState-entry r2, which is unmapped — `rop6-inven-entry-r2`. The UI's
  // filled-slot gate makes the leg unreachable anyway.)
  st.invenFire = (kind, slot, script, charSlot) => {
    if (!Number.isInteger(slot) || slot < 0 || slot >= 9 || slot >= st.itemSlots.length) {
      return { armed: false, fired: null, note: 'rop6-inven-slot-unfilled (@0x1596ca-ea guard — no arm, no fire)' };
    }
    // [p6-AO round 10 step b] CH handoff: the OnAction-side [Item+0x28]
    // write lands with the fire (device order is OnAction-then-state-7;
    // the port's fire is the only writer, same final bytes). Use:
    // [Item+0x28]=0xff @0x1598cc (UseItem @0x1598b8; s8 -1 = no char).
    // Pass: [Item+0x28]=GetPassCharIndex(N) @0x15985a-62 (PassItem
    // @0x159844; N = the pass slot 0/1 riding the intent; c>1 or a
    // missing char -> -1 = 0xff, exactly the @0x1509a8 function).
    if (kind === 'pass') {
      const ci = st.defGs.getPassCharIndex(charSlot);
      st.itemCursor.a28 = ci < 0 ? 0xff : ci & 0xff;
    } else {
      st.itemCursor.a28 = 0xff;
    }
    st.itemCursor.useFlag = 1;
    st.itemCursor.armedSlot = slot;
    st.emit({ k: 'inven-arm', kind, slot, item: st.itemSlots[slot] });
    if (!Number.isInteger(script) || script === -1) return { armed: true, slot, fired: null };
    const fired = i32(script + st.gstate.defOffset);
    st.emit({ k: 'inven-fire', kind, slot, script, fired });
    return { armed: true, slot, fired };
  };
  st.invenUse = (slot, script) => st.invenFire('use', slot, script); // u32 SET_11[slot]+8 (@0x1596be)
  st.invenPass = (slot, script, charSlot) => st.invenFire('pass', slot, script, charSlot); // u32 SET_11[slot]+0xc (@0x15973c)
  // [p6-AS step 7] H-CH2: InvenGame::AddItem(from,to) @0x1599ee — the inven
  // merge with the caller-side rc dispatch. Guards (got = GetItemGotCnt
  // @0x14de54 @0x1599ea): from/to -1 -> fail+popup (a DELIBERATE safe
  // deviation: the device's SIGNED guards @0x1599ee-fc let -1 slip into a
  // wild [Item+0] read, which most likely misses every recipe -> -1 ->
  // popup anyway); EITHER side >= got OR from==to -> SILENT no-op (the
  // `bne @0x159a66` @0x159a08 / `beq @0x159a66` @0x159a0a-0c exits — the
  // hunk's "fail+popup" for these legs is CORRECTED, bytes win). rc -1 ->
  // the merge-fail OnlyText (row [xls+0x18]+0x34 = SET_07 row 13 @0x159aa2,
  // resolved @0x1922ac @0x159aa4; r1=r2=r8=0 @0x159aa8-aa, r3=1 @0x159aac —
  // bool 1, NOT the hunk's "all r8=0"; owner/cb r8=0 @0x159aae-b2); rc 0 ->
  // the DIRECT fire
  // ([0x4b4] @0x159a2a, +1==0 skips @0x159a2e-30, else RunEventScript @0x17799c
  // with r2=rc=0 @0x159a34-3c — 32/78 shipped recipes, all scripted); rc>0 ->
  // the merge showed ItemPop itself (SetState(4) @0x14dc8c-90 inside
  // Item::AddItem) and the script fires when the UI runs SetState(5)
  // (`cmp r6,#5; beq @0x159426` @0x159392-94 -> the [0x4b4] fire @0x159426-36
  // — the retired `inven-merge-fire-caller`; the port's leg is
  // invenMergePopClose). (The SetState(2) refresh @0x159a8e-92 after rc>0 is
  // the UI module's sequencing, not the loop's.)
  st.invenMerge = (from, to) => {
    const got = st.itemModel.itemGotCount();
    if (from === -1 || to === -1) {
      st.emit({ k: 'merge-popup', row: ROP6_MERGE_FAIL_ROW, via: 'explicit--1 (hunk deviation)' });
      return { rc: -1, row: -1, popup: { row: ROP6_MERGE_FAIL_ROW, short: 0, bool: 1 }, fired: null };
    }
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || !(from < got && to < got) || from === to) {
      return { rc: null, silent: true }; // the @0x159a66 exits (guard-fail + from==to)
    }
    const m = st.mergeItems(from, to);
    if (m.rc === -1) {
      st.emit({ k: 'merge-popup', row: ROP6_MERGE_FAIL_ROW, via: 'merge-rc--1 @0x159a20-24' });
      return { rc: -1, row: -1, popup: { row: ROP6_MERGE_FAIL_ROW, short: 0, bool: 1 }, fired: null, refused: m.refused ?? null };
    }
    if (m.rc === 0) {
      if (m.mergeScript === -1) return { rc: 0, fired: null };
      const fired = i32(m.mergeScript + st.gstate.defOffset);
      st.emit({ k: 'inven-fire', kind: 'merge', from, to, script: m.mergeScript, fired });
      return { rc: 0, row: m.row, fired };
    }
    return { rc: m.rc, row: m.row, popup: { itempop: true }, mergeScript: m.mergeScript, fired: null };
  };
  // [p6-AS step 7] H-CH2: the SetState(5) equivalent — fires the pending
  // [0x4b4] merge script (@0x159426-36: +1==0 skips @0x15942a-2c, else
  // RunEventScript @0x17799c with r2=0). STICKY like the device (a second
  // SetState(5) re-fires until the next merge overwrites [0x4b4]).
  st.invenMergePopClose = () => {
    const s = st.lastMerge.script;
    if (s === -1) return { fired: null };
    const fired = i32(s + st.gstate.defOffset);
    st.emit({ k: 'inven-fire', kind: 'merge-pop', script: s, fired });
    return { fired, script: s };
  };
  // [p6-AS step 7] H-CH2: GoGame -> SetState(7) [0x476]==0 leg —
  // T @0x1aa268-72 ([0x29]=0 @0x1aa26c, [0x2a]=0xff @0x1aa272; O
  // @0x159404-18 — AV52 D3) + SetIngameState(0) (T bl @0x1aa27c).
  // (The state-0 MakeIngameForm scene leg is the host's — the loop has no
  // IngameMain machine; the app treats the close as overlay dismissal.)
  st.invenClose = () => {
    st.itemCursor.useFlag = 0;
    st.itemCursor.armedSlot = 0xff;
    st.emit({ k: 'inven-close' });
    return { closed: true };
  };
}

function rop6VmAssembleTail(st, api) {
Object.assign(api, {
    // [p6-AS step 7] H-CH1: the HUD toggle verb on the session surface (the
    // hunk calls session.setItemUseFlag; the seam copy stays for op parity).
    setItemUseFlag: (button) => st.itemModel.setItemUseFlag(button),
    // [p6-AS step 7] H-CG1: the state-6 cursor leg on the session surface.
    initItemCursor: () => st.itemModel.initItemCursor(),
    // [p6-AS step 7] H-CH3: the Item singleton's native-public methods on
    // the session surface (thin delegates — the UI/host paths call these:
    // gotCnt @0x1599ea, slot lookups; insert/remove stay script-only so
    // tests seed slots through REAL op108/109 blocks, never synthetically).
    useSpecificItem: (idx) => st.itemModel.useSpecificItem(idx),
    slotIdxByItemIdx: (idx) => st.itemModel.slotIdxByItemIdx(idx),
    itemGotCount: () => st.itemModel.itemGotCount(),
    removeSlotIdx: (slot) => st.itemModel.removeSlotIdx(slot),
    fieldState: () => ({
      loaded: st.fieldLane.loaded, fieldNo: st.fieldLane.fieldNo, band: st.fieldLane.band,
      firstScript: st.fieldLane.firstScript, objects: st.fieldLane.objects.map((o) => ({ ...o })),
    }),
    // published state (the scene/UI seam — additive-only changes, record in I-vm.md)
    vmPrintState: () => Object.freeze({
      nameId: st.ev.print.nameId, text: st.ev.print.text, voice: st.ev.print.voice,
      typing: st.ev.print.typing, align: st.ev.print.align, inputMode: st.ev.print.inputMode,
      autoTimer: st.ev.print.autoTimer, popupText: st.ev.print.popup ? st.ev.print.popupText : null,
      backlog: st.ev.backlog.map((e) => Object.freeze({ ...e })),
      // [p6-AS step 6] H-CF1b: the talk-UI mode bits (additive-only).
      skip: st.ev.skip, auto: st.ev.auto, backlogOpen: st.ev.backlogOpen,
    }),
    vmChoiceState: () => Object.freeze({
      id: st.ev.select.id, open: st.ev.select.open, start: st.ev.select.start, defaultBranch: st.ev.select.defaultBranch,
      // [P6-C03] the EventSelect bytes the host mounts / hit-tests / paints by (additive-only):
      // [+0xc] form flag, [+0xd] rows, [+0x14] seconds, [+0x31] highlighted row, [+0x33] confirm lock.
      formFlag: st.ev.select.formFlag, rowCount: st.ev.select.rowCount, seconds: st.ev.select.seconds,
      highlighted: st.ev.select.highlighted, confirmLocked: st.ev.select.confirmLocked, isFirstAnsSel: rop6IsFirstAnsSel(st.ev.select),
      question: st.ev.select.question,
      answers: st.ev.select.answers.map((a, idx) => Object.freeze({ ...a, selectedBefore: st.gsState.getSwitchSelectBef?.(st.ev.select.id, idx) === 1 })),
      answer: st.ev.select.answer ? Object.freeze({ ...st.ev.select.answer }) : null,
    }),
    getSwitchSelectBef: (id, row = null) => (st.gsState.getSwitchSelectBef?.(id, row) ?? -1),
    getSwitchSelectCur: (id, row = null) => (st.gsState.getSwitchSelectCur?.(id, row) ?? -1),
    isFirstAnsSel: () => rop6IsFirstAnsSel(st.ev.select),
    vmFadeState: () => Object.freeze({
      layer0: st.ev.fades[0] ? Object.freeze({ active: true, flag: st.ev.fades[0].flag, level: st.fadeLevel(st.ev.fades[0]), args: [...st.ev.fades[0].args] }) : null,
      layer1: st.ev.fades[1] ? Object.freeze({ active: true, flag: st.ev.fades[1].flag, level: st.fadeLevel(st.ev.fades[1]), args: [...st.ev.fades[1].args] }) : null,
    }),
    defOffsetState: () => ({ ...st.gstate }),
    loadDefOffset: (offset, locked) => {
      if (!Number.isInteger(offset) || typeof locked !== 'boolean') return 'def lane wants {offset:i32, locked:bool}';
      st.gstate.defOffset = i32(offset);
      st.gstate.defLocked = locked;
      return null;
    },
    readVar: (bank, idx) => st.readVar(bank === 'local' ? 1 : 0, idx),
    writeVar: (bank, idx, v) => st.writeVar(bank === 'local' ? 1 : 0, idx, v),
    // [p6-SF2] the script bank save/load pair (cflScript::SaveScpVariable
    // @0x18ec85 / LoadScpVariable @0x18ec4d: 32 x i32 @ [this+0x108]).
    // scriptVarsSave returns a COPY (Int32Array(32)) — the device writes
    // all 32 words on every D save, zeros included. scriptVarsLoad
    // restores verbatim (i32-normalized, the writeVar rule); null resets
    // to the fresh all-zero bank; anything else refuses BY NAME with no
    // state change.
    scriptVarsSave: () => Int32Array.from(st.sc.global),
    scriptVarsLoad: (bank) => {
      st.ev.backlogOpen = false;
      if (bank === null || bank === undefined) { st.sc.global.fill(0); return { loaded: true, fresh: true }; }
      if (!(bank instanceof Int32Array) || bank.length !== ROP6_VM_GLOBAL_SLOTS) return { refusal: `rop6-vars-corrupt:${bank instanceof Int32Array ? bank.length : typeof bank} (LoadScpVariable @0x18ec4d reads 32 x i32 — no state change)` };
      for (let i = 0; i < ROP6_VM_GLOBAL_SLOTS; i += 1) st.sc.global[i] = i32(bank[i]);
      return { loaded: true, slots: ROP6_VM_GLOBAL_SLOTS };
    },
    executed: () => new Map(st.execHist), // op -> dispatch count
    executedBlocks: () => [...st.execBlocks], // [p6-AO round 10] H-AT2: oldest-first executed block ids (ring cap 64)
    gameSwitch: st.defGs,
    gameState: st.gsState,
});
}

function rop6VmAssembleHead(st) {

  return {
    tick: st.tick,
    fireBlock: st.fireBlock,
    pendingBlock: st.pendingBlock,
    enableQueue: st.enableQueue,
    takeEvents: st.takeEvents,
    waits: st.waits,
    state: st.state,
    // release verbs (ROP6_VM_WAITS table maps kinds -> these names)
    advanceText: st.advanceText, clearIdlePrint: () => clearRop6IdlePrint(st.ev, st.waits(), st.emit), resolvePrintPopup: st.resolvePrintPopup, closePopup: st.closePopup, answerChoice: st.answerChoice, timeoutChoice: st.timeoutChoice, releaseChoiceRow: st.releaseChoiceRow, choiceTalkBackEnd: st.choiceTalkBackEnd,
    resolveMono: st.resolveMono, resolveField: st.resolveField, resolveCamera: st.resolveCamera, resolveObj: st.resolveObj, resolveFade: st.resolveFade, stepFades: st.stepFades,
    resolveEffect: st.resolveEffect, resolveCover: st.resolveCover, resolveEffWait: st.resolveEffWait, resolveStaff: st.resolveStaff, resolveCutIn: st.resolveCutIn,
    resolveTalk: st.resolveTalk, resolveGoal: st.resolveGoal, resolveFlashLight: st.resolveFlashLight, resolveNet: st.resolveNet, setSkip: st.setSkip,
    // [p6-AS step 6] H-CF1b: the talk-cell verbs the router calls (play.*).
    changeAutoMode: st.changeAutoMode, openBacklog: st.openBacklog, closeBacklog: st.closeBacklog, setStaffWord: st.setStaffWord,
    // [p6-AC] player-lane verdict releases (ROP6_VM_VERDICT_RELEASES; the census
    // never wires them — see the ROP6_VM_WAITS null-tripwire comment), the
    // [p6-AS step 5] H-BB3 modeless talent fire verb (resolveTalent: QuitSelectState
    // shape — emits the fire, releases no park), + the
    // field lanes (loadField = Map::ShowField's record arm @0x177ac4-@0x177ad4,
    // mapFirstScript = RunMapFirstScript @0x177a28, fieldTap = the collision
    // fire @0x1aca80 from the object id inward).
    resolveQte: st.resolveQte, resolveTalent: st.resolveTalent, resolveMinigame: st.resolveMinigame,
    forceExitVerdict: st.forceExitVerdict, // [p6-CT] the timer expiry's ExitForced/KillForced (release, no fire)
    talentRetryFire: st.talentRetryFire, talentRetryHeld: st.talentRetryHeld, // [p6-AO round 10] the op151 retry verb (QuitGameStart @0x15bc54) + its hold read
    loadField: st.loadField, mapFirstScript: st.mapFirstScript, fieldTap: st.fieldTap, armSubfieldBand: st.armSubfieldBand,
    // [p6-AJ] the IngameEvent+4 one-shot byte (arm @0x15f30c/@0x15f324, consume
    // Proc @0x1650e4-@0x165102) + the EpiGoal arm + the epi lane publishes.
    consumeIngameArm: st.consumeIngameArm, ingameArm: () => st.ingame.arm,
    armMapFirstScript: st.armMapFirstScript, setCurEpisodeIdx: st.setCurEpisodeIdx, getEpiState: st.getEpiState,
    // [p6-AO] the GameSwitch big-goal pointer (GetBigGoalIdxByEpiNum @0x1507d8).
    getBigGoalIdxByEpiNum: (epi) => st.defGs.getBigGoalIdxByEpiNum(epi),
    // [p6-AS] H-AX1: the GameSwitch clear-pool read (GetClearGoalState
    // @0x152458 — guards -> -1, read-only, no auto-win).
    getClearGoalState: (idx) => st.defGs.getClearGoalState(idx),
    // [p6-AS step 6] H-CD2: the mission-lane reads, rounded from the REAL
    // save (defGs — never the op args). setHintReadByGetIdx clears the
    // @0x1ab1 bit (SetHintRead @0x1524f4); the position<->id mapping is the
    // block1952 list (see save.js — the hunk's direct-byte shapes are
    // corrected there).
    getGoalState: (idx) => st.defGs.getGoalState(idx),
    smallGoalSlots: () => st.defGs.smallGoalSlots(),
    hintSlots: () => st.defGs.hintSlots(),
    getHintStateByGetIdx: (gi) => st.defGs.getHintStateByGetIdx(gi),
    getHintNewByGetIdx: (gi) => st.defGs.getHintNewByGetIdx(gi),
    setHintReadByGetIdx: (gi) => st.defGs.setHintReadByGetIdx(gi),
    // [p6-AO] the in-game menu lane (SetIngameCloseMot @0x15e504 / IngameClose
    // @0x15e13c): open arms the mode byte, close dispatches; the loop chases
    // `fired` through the band lane exactly like a verdict-fire.
    openIngameMenu: st.openIngameMenu, closeIngameMenu: st.closeIngameMenu,
    backScript: () => st.ev.stores.obj10 ?? -1, // [p6-AO round 10] [Event+0x10] (fresh -1 @0x17700a; op127's word) — the HUD Back gate
    resetMenu: () => { st.menu.mot = -1; }, // the per-scene form-rebuild analogue (OnConstruct @0x15e3e8)
    menuState: () => ({ mot: st.menu.mot }),
    // [p6-AS step 7] H-CH2: the inventory verbs (InvenGame::SetState @0x15936c
    // use/pass/merge legs + the SetState(5) merge-pop fire @0x159426-36).
    // `fired` ids chase through the band lane exactly like verdict-fires.
    mergeItems: st.mergeItems, invenUse: st.invenUse, invenPass: st.invenPass, invenMerge: st.invenMerge, invenMergePopClose: st.invenMergePopClose, invenClose: st.invenClose,
    // [p6-AS step 7] H-CH3: the live item read (slots prefix + cursor bytes;
    // copies — the UI reads, never writes, the Item singleton).
    itemState: () => ({ slots: [...st.itemSlots], first: [...st.itemFirst], cursor: { ...st.itemCursor }, merge: { ...st.lastMerge },
      // [p6-AO round 10 step b] CH handoff: the pass surface — count =
      // CheckCntExistPassChar @0x150810, chars = s8 GS+0x32068/69 (-1 empty).
      pass: { count: st.defGs.checkCntExistPassChar(), chars: [st.defGs.getPassCharIndex(0), st.defGs.getPassCharIndex(1)] } }),
    // [p6-AO round 10] the inventory save/load pair (Item::SaveInven
    // @0x14def0 / LoadInven @0x14df34, called from SaveDData @0x19be78):
    // 27 bytes = 9 x (i16LE id @0x14df0e + u8 first-flag @0x14df1c).
    // inventorySave returns null when fresh-empty (all slots absent — the
    // envelope key stays absent, the cg precedent); empty slots encode as
    // (-1, 0) (the device may persist stale flags there — write-only, never
    // read: the only [+6] readers are the save itself and filled-slot UI).
    // inventoryLoad restores ids verbatim (strh @0x14df5c) and normalizes
    // flags to (b==1)?1:0 (@0x14df64-6a); null/undefined resets to fresh;
    // corrupt (length != 27) refuses BY NAME with no state change.
    inventorySave: () => {
      if (st.itemSlots.length === 0) return null;
      const out = new Uint8Array(27);
      const dv = new DataView(out.buffer);
      for (let s = 0; s < 9; s += 1) {
        dv.setInt16(s * 3, s < st.itemSlots.length ? st.itemSlots[s] | 0 : -1, true);
        out[s * 3 + 2] = s < st.itemFirst.length && st.itemFirst[s] === 1 ? 1 : 0;
      }
      return out;
    },
    inventoryLoad: (bytes) => {
      st.ev.backlogOpen = false;
      if (bytes === null || bytes === undefined) { st.itemSlots.length = 0; st.itemFirst.length = 0; return { loaded: true, fresh: true }; }
      if (!(bytes instanceof Uint8Array) || bytes.length !== 27) return { refusal: `rop6-inventory-corrupt:${bytes instanceof Uint8Array ? bytes.length : typeof bytes} (Item::LoadInven @0x14df34 reads 9 x 3 bytes — no state change)` };
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      st.itemSlots.length = 0;
      st.itemFirst.length = 0;
      for (let s = 0; s < 9; s += 1) {
        const id = dv.getInt16(s * 3, true); // strh verbatim @0x14df5c
        if (id === -1) break; // GetItemGotCnt stops at the first -1 @0x14de64
        st.itemSlots.push(id);
        st.itemFirst.push(bytes[s * 3 + 2] === 1 ? 1 : 0); // the ==1 normalize @0x14df64-6a
      }
      return { loaded: true, slots: st.itemSlots.length };
    },
  }
}

/**
 * The session. Engine/script/waiter state mirrors the byte layout cited in the
 * header; every observable behaviour carries its pack-6 address in comments.
 */
export function createRoP6Session({ chunks, gameState = null, rng = null, gs = null } = {}) {
  const sessionPatchPolicy = resolveVmPolicy(arguments[0], gs);
  if (!(chunks instanceof Map)) fail('chunks must be a Map<idx,{stream,bank}>');
  if (!chunks.has(1)) fail('chunk 1 (system blocks + range table) is required');
  const st = { chunks, gameState, rng, gs, sessionPatchPolicy };
  rop6VmBuildSetup(st);
  rop6VmBuildItemModel(st);
  rop6VmBuildChallengeState(st);
  rop6VmBuildEventState(st);
  rop6VmBuildCursorStack(st);
  rop6VmBuildCallWait(st);
  rop6VmBuildWaiterPoll(st);
  rop6VmBuildReserved(st);
  rop6VmBuildScriptControl(st);
  rop6VmBuildGameBand(st);
  rop6VmBuildGameQueries(st);
  rop6VmBuildRunState(st);
  rop6VmBuildVerdicts(st);
  rop6VmBuildField(st);
  rop6VmBuildMenuItems(st);
  rop6VmBuildInventory(st);
  const api = rop6VmAssembleHead(st);
  rop6VmAssembleTail(st, api);
  return api;
}
