// @ts-check
/* RoP3 MINIGAME CONTRACT — frozen facts, every number byte-verified against
 *  `.analysis/rop3/native/guest3.arm32` (evidence: `.analysis/rop3/spec-minigames/
 *  evidence/disasm-minigames3.txt`, banks read with elftools over the ELF).
 *
 *  THE ID SET IS PINNED FROM THE DISPATCH TABLES THEMSELVES, never from prose.
 *  Five ARM `addls pc, pc, rN, lsl #2` switches index by `_iCurMiniIdx` (s8 byte
 *  at GOT 0xa6a88 → 0xbe424). The jump-table trap (PORT_PLAN §4.1): a table
 *  reached from `addls` at A starts at A+8; the word at A+4 is the OUT-OF-RANGE
 *  DEFAULT, not case 0. All five tables re-read from the disassembly line by
 *  line (this port, 2026-09-15), entries 0..15 + default:
 *
 *    CheckSucFail  MiniGame_CheckSucFail @0x7b2f4: addls @0x7b310, default
 *      @0x7b314 → 0x7b38c (bare return 1), table @0x7b318:
 *      [ana 0x7b394, ret1, light 0x7b3f4, light, digi 0x7b490, digi,
 *       gauge 0x7b430 ×4, grasp 0x7b458, puzzle 0x7b358, ret1, ana ×3]
 *    KeyProc       MiniGame_KeyProc @0x7d774: addls @0x7d7d4, default @0x7d7d8
 *      → 0x7d8b4 (clear _iKeyCode=NOKEY, consume), table @0x7d7dc:
 *      [ana 0x7da6c, cal 0x7da50, light 0x7da48 ×2, digi 0x7d81c ×2,
 *       consume 0x7d8b4 ×2, release 0x7da20 ×2, grasp 0x7d914, puzzle 0x7d8e4,
 *       rule 0x7d8c8, ana ×3]
 *    Render        MiniGame_Render @0x7dd98: addls @0x7df74, default @0x7df78 →
 *      0x7dfc0 (skip), table @0x7df7c (thunks):
 *      [ana, cal, light ×2, digi ×2, press ×2, release ×2, grasp, puzzle,
 *       rule 0x7dfbc, ana ×3]
 *    Initialize    MiniGame_Initialize @0x7e0e8: addls @0x7e15c, default
 *      @0x7e160 → 0x7e20c, table @0x7e164:
 *      [0x7e258, 0x7e2fc, 0x7e314 ×2, 0x7e3cc ×2, 0x7e1a4 ×4, 0x7e454,
 *       0x7e4a8, 0x7e240, 0x7e258 ×3]
 *    Touch         MiniGame_checkTouchPoint @0x7d0f0: addls @0x7d130, default
 *      @0x7d134 → 0x7d1d0 (no-op), table @0x7d138:
 *      [0x7d230, 0x7d274, 0x7d288 ×2, 0x7d178 ×2, 0x7d2d0 ×2, 0x7d1d0 ×2,
 *       0x7d1ec, 0x7d2e4, 0x7d274, 0x7d230 ×3]
 *
 *  KNOWN-GOOD ANCHORS that settle the numbering (independent of the tables):
 *   a) MiniGame_LoadMiniGame @0x7d068 `cmp r0,#0xc / cmpne r0,#1` skips the
 *      Timer+RTimer pause ONLY for ids {1,12} — exactly the two CheckSucFail
 *      entries that are bare `b 0x7b38c` return-1 (the display-only peek
 *      games). Two different mechanisms, same set.
 *   b) MiniGame_KeyPressed @0x7d720 `ldrb / sub r2,#6 / cmp r2,#1 / bls
 *      #0x7d6cc` fast-routes ONLY ids {6,7} straight into Press_KeyProc —
 *      and only ids 6/7 have KeyProc = plain-consume + gauge CheckSucFail.
 *   c) MiniGame_Finalize @0x7d444 `tst r2,#0x3cc` releases the ctx+0x48
 *      MGR_TIMER gbm ONLY for ids {2,3,6,7,8,9}; `sub r3,#6 / cmp r3,#3 / bls`
 *      releases the button sprite ONLY for ids {6..9}. Both masks agree with
 *      the TimerSet branches inside the Initialize table.
 *
 *  The per-slot outcome bits are byte arrays, not jump tables — read directly:
 *      MINIGAME_SUC @0xa8114  = 51 ff 52 53 54 56 58 60 62 64 66 67 ff 69 71 73
 *      MINIGAME_FAIL @0xa8124 = ff ff ff ff 55 57 59 61 63 65 ff ff ff 70 72 74
 *  ExitMiniGame @0x7d538: r0≠0 → table SUC (literal 0x7d54c), r0==0 → table
 *  FAIL (0x7d5ac jumps back into 0x7d558 with the FAIL pointer); `ldrsb r0,
 *  [r2,r3]` indexed by _iCurMiniIdx, `cmn r0,#1 / beq skip` — 0xff latches
 *  NOTHING; success writes only its own bit and NEVER auto-succeeds.
 */

/* ------------------------------------------------------------------ keys -- */

/** Virtual key codes — identical to the RoP2 pack (spec-minigames README §Key
 *  codes): negatives are the d-pad/OK/CLR functions, printables are keypad
 *  chars; the handlers accept both forms via `cmn rN,#k / cmpne rN,#pad`. */
export const KEY = Object.freeze({
  UP: -1, DOWN: -2, LEFT: -3, RIGHT: -4, OK: -5, CLR: -16,
  STAR: 0x2a, HASH: 0x23,
  D0: 0x30, D1: 0x31, D2: 0x32, D3: 0x33, D4: 0x34,
  D5: 0x35, D6: 0x36, D7: 0x37, D8: 0x38, D9: 0x39,
});

/* `_iKeyCode` (GOT 0xa6a88-page → 0xbcbb8) empty sentinel —
 *  KeyProc @0x7d780 `mvn r3,#0x2700 / sub r3,r3,#0xe` = 0xFFFFD8F1 (−9999). */
export const NOKEY = 0xFFFFD8F1 | 0;

/* The popup gate alphabet (MiniGame_PopKeyProc @0x7d5d4): intro 0x7d600 and
 *  result 0x7d65c both test `cmn r0,#5 / cmpne r0,#0x35`; the non-OK paths lead
 *  to the CLR test (`cmn r0,#0x10`). Everything else is silently consumed. */
/**
 * @param {any} k
 */
export function isGateKey(k) {
  return k === KEY.OK || k === 0x35 || k === KEY.CLR;
}

/* ---------------------------------------------------------------- popup --- */

/* ctx[+0x04] popup byte (MiniGame_SetPop @0x7b268): −1 playing, 0 intro,
 *  1 success, 2 failure (0x7b2c8 `strb r4,[r3,#4]` + the −1/0/1/2 branches
 *  0x7b290..0x7b2d8). SetPop(0|1|2) pauses RTimer/Timer (0x7b2a4..0x7b2b4) and
 *  the ctx timer (MiniGame_TimerPause @0x790f8); SetPop(1|2) tail-calls
 *  SM_PlayEff(0,0) = snd/S_EFF_00 (0x7b2dc..0x7b2e8); SetPop(−1) is silent. */
/** @type {any} */
export const POPUP = Object.freeze({
  PLAY: 'play', INTRO: 'intro', SUCCESS: 'success', FAILURE: 'failure',
});
export const POPUP_VALUE = Object.freeze({ play: -1, intro: 0, success: 1, failure: 2 });
export const SFX_RESULT = 'snd/S_EFF_00';

/* ------------------------------------------------------ outcome switches -- */

/* Byte-exact @0xa8114 / @0xa8124 (0xff = no bit — slot 1 and 12 are peeks,
 *  slot 5 is never launched: op23 id histogram 0..4,6..15). */
export const SUC_SWITCH = Object.freeze([51, 0xff, 52, 53, 54, 56, 58, 60, 62, 64, 66, 67, 0xff, 69, 71, 73]);
export const FAIL_SWITCH = Object.freeze([0xff, 0xff, 0xff, 0xff, 55, 57, 59, 61, 63, 65, 0xff, 0xff, 0xff, 70, 72, 74]);
export const MINIGAME_MAX_ID = 15;

/** What ExitMiniGame writes for a verdict: {bit, set}; set=false for 0xff.  @param {any} slot @param {any} success*/
export function exitSwitch(slot, success) {
  if (!Number.isInteger(slot) || slot < 0 || slot > MINIGAME_MAX_ID) {
    throw new RangeError(`rop3 contract: slot ${slot} out of range 0..${MINIGAME_MAX_ID}`);
  }
  const raw = (success ? SUC_SWITCH : FAIL_SWITCH)[slot];
  return { bit: raw === 0xff ? null : raw, set: raw !== 0xff };
}

/** Same vocabulary the VM seam takes: `resolveMinigame({ id, outcome })`.
 *  'give-up' CLR paths are REAL ExitMiniGame(0) calls, reported 'failure'
 *  (their FAIL byte is 0xff on those slots so nothing latches). */
export const OUTCOME = Object.freeze(['success', 'failure']);

/* ------------------------------------------------------- dial answer data - */

/* `_iAnalogKey @0xa8134` — the 4 RANDOM dial bytes for slot 0; .data init
 *  FF FF FF FF = unset; regenerated by MiniGame_Ana_CreateNumber @0x7a194
 *  when GameData_setSwitchEvent(50,1) fires (@0x4ef6c tail). Unset answers
 *  FAIL CLOSED here: create() refuses to fabricate them (same discipline as
 *  the RoP2 pack — answers are persisted store data, not launch-time noise). */
export const ANALOG_KEY_UNSET = Object.freeze([0xff, 0xff, 0xff, 0xff]);

/* `_iAnalogKey_0 @0xa8138` (12 B = 3 static codes): slot 13 {2,4,6,9},
 *  14 {7,6,2,5}, 15 {2,5,4,7} (read @0x7e258 non-zero branch). */
export const STATIC_ANALOG_CODES = Object.freeze({
  13: Object.freeze([2, 4, 6, 9]),
  14: Object.freeze([7, 6, 2, 5]),
  15: Object.freeze([2, 5, 4, 7]),
});

/* Dial cell mapping inside CheckSucFail @0x7b394: digit d lives at cell
 *  (d+9) % 10 (0-based) of the 10-cell grid — the smull/asr magic at
 *  0x7b3c0..0x7b3d0 resolves exactly to mod 10; cells live at gState[1+i]. */
/**
 * @param {any} digit
 */
export const dialCell = (digit) => ((digit + 9) % 10);

/* ----------------------------------------------------------- puzzle banks - */

/* `GRASP_ARRAY @0xa050c` — the 16-tile anagram target permutation. */
export const GRASP_ARRAY = Object.freeze([0, 4, 5, 6, 1, 2, 7, 13, 9, 10, 12, 15, 11, 14, 3, 8]);

/* `UNIT_GROUP @0xa04b4` — 4 rows × 6 unit ids; rows 0/1 → slot 2
 *  (variant=UM_Rand(0,1)), rows 2/3 → slot 3 (UM_Rand(2,3)). */
export const UNIT_GROUP = Object.freeze([
  Object.freeze([0, 1, 15, 3, 4, 5]),
  Object.freeze([6, 1, 3, 7, 8, 5]),
  Object.freeze([9, 10, 11, 12, 1, 13]),
  Object.freeze([14, 15, 16, 9, 2, 8]),
]);

/* `PUZ_UNIT @0xa03a4` — 17 unit stamps × 16 bulb flags (0/1), XORed into
 *  gState[6..0xf] by MiniGame_Light_pressSelect @0x7c960 (`eor` loop 0x7c9b8). */
export const PUZ_UNIT = Object.freeze([
  Object.freeze([1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1]),
  Object.freeze([0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0]),
  Object.freeze([0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0]),
  Object.freeze([0, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0, 0]),
  Object.freeze([0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0]),
  Object.freeze([0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0]),
  Object.freeze([1, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1]),
  Object.freeze([0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0]),
  Object.freeze([0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0]),
  Object.freeze([1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1]),
  Object.freeze([0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0]),
  Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1]),
  Object.freeze([0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]),
  Object.freeze([0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0]),
  Object.freeze([0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0]),
  Object.freeze([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]),
  Object.freeze([0, 0, 1, 1, 0, 0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0]),
]);

/* `PUZ_GROUP @0xa04cc` — 8-puzzle starts, 9 tiles, 99 = blank; SEVEN rows
 *  (63 bytes before GRASP_ARRAY @0xa050c), Initialize @0x7e4a8 draws the row
 *  with UM_Rand(0,6) (0x7e4b0 `mov r1,#6`). */
export const PUZ_GROUP = Object.freeze([
  Object.freeze([5, 6, 0, 4, 7, 3, 1, 2, 99]),
  Object.freeze([2, 0, 1, 7, 4, 5, 3, 6, 99]),
  Object.freeze([3, 5, 6, 4, 7, 1, 0, 2, 99]),
  Object.freeze([4, 3, 1, 0, 7, 6, 5, 2, 99]),
  Object.freeze([4, 3, 5, 2, 7, 0, 6, 1, 99]),
  Object.freeze([4, 1, 7, 3, 5, 6, 0, 2, 99]),
  Object.freeze([4, 3, 5, 7, 1, 2, 0, 6, 99]),
]);
export const PUZZLE_BLANK = 99;

/* MiniGame_Grasp_getRealImgIdx @0x78d30 — tile VALUE → art frame remap.
 *  Identity for ≤2; 3..15 → the 13-row table (native has duplicate rows;
 *  reproduced verbatim), default 6. */
const GRASP_REAL_IMG = Object.freeze([1, 3, 4, 2, 5, 6, 7, 3, 8, 9, 6, 10, 11]);
/**
 * @param {any} value
 */
export function graspRealImgIdx(value) {
  if (value <= 2) return value;
  return GRASP_REAL_IMG[value - 3] ?? value; // default arm 0x78d44 `b 0x78d80` = bx lr (value itself)
}

/* ------------------------------------------------------- timing constants - */

/* MiniGame_TimerSet @0x79180 / TimerPause @0x790f8 — u64 ctx+0x50 duration,
 *  +0x58 start stamp, +0x60 accum, +0x68 paused. TimerSet ENDS PAUSED (the
 *  first popup close starts the countdown via PopKeyProc 0x7d6b0). The RoP2
 *  model is byte-identical, so `createCtxTimer` is REUSED verbatim from
 *  src/game/rop2/minigames/timer.js. */
export const TIMER_DURATION_MS = Object.freeze({ 6: 0x2710, 7: 0x1f40, 8: 0x2710, 9: 0x1f40 }); // 10000/8000 (Initialize 0x7e1a4/0x7e550/0x7e584)
export const TIMED_SLOTS = Object.freeze([6, 7, 8, 9]);
/* ids that do NOT pause the room clock (LoadMiniGame @0x7d068 cmp #0xc/#1). */
export const NO_TIMER_PAUSE_IDS = Object.freeze([1, 12]);

/* Press (mash) family — frame-counted gauge, cited to the disassembly:
 *  - OK adds gState[+3] (6 for slot 6 @0x7e568, 4 for slot 7) per PRESS —
 *    presses arrive IMMEDIATELY via MiniGame_KeyPressed @0x7d720 (slots 6/7
 *    bypass the _iKeyCode queue); MiniGame_Press_KeyProc @0x7d6cc.
 *  - MiniGame_Press_gagePlus @0x7b684: gauge is an S8 byte; negative result
 *    clamps to 0 and RETURNS (0x7b6b0..0x7b6b8); >100 clamps to 100 and
 *    tail-calls CheckSucFail (0x7b6bc..0x7b6cc).
 *  - CheckSucFail @0x7b430: gauge == 100 → SetPop(1) (0x7b440→0x7b420);
 *    ANYTHING else → SetPop(2) (0x7b448).
 *  - Decay lives in the RENDERER (MiniGame_Press_Release_draw @0x7b6d8,
 *    playing branch 0x7bc4c): gState[+1] counts DOWN one per frame from 8;
 *    on wrap it reloads 8 and calls gagePlus(−3) (0x7bc68..0x7bc74). So the
 *    gauge is FRAME-COUNTED, the countdown is WALL CLOCK. */
export const PRESS_STEP = Object.freeze({ 6: 6, 7: 4 });
export const PRESS_DECAY = 3;          // −3 per window
export const PRESS_DECAY_FRAMES = 8;   // gState[+1] init 8 @0x7e1a4 tail
export const RELEASE_STEP = 3;         // +3 per HELD frame (Release_Render @0x7c120 head 0x7c15c)
export const GAUGE_MAX = 100;

/* Digi echo family (renderer-driven, FRAME ticks — no wall clock):
 *  phases [gState+0]: 0 idle(4 fr) → 1 prompt(4 fr) → 2 playback
 *  (5 fr per digit, index gState+2, until > len) → 3 input (KeyProc @0x7d81c
 *  gate `ldrsb [st]; cmp #3` @0x7d82c). Tick rules: @0x7c4d4 (phase 2:
 *  advance at tick>4) and @0x7c520 (phases 0/1: advance at tick>3).
 *  len = DIGI_LEN_BASE + round (StartNew @0x7a4ec: round [st+0x12]++ then
 *  [st+0x10]=base+round, base 3 for slot 4 / 5 for slot 5 — `cmp r5,#4 /
 *  moveq r4,#3 / movne r4,#5` @0x7a540).
 *  Cmd digits: CreateRanNum @0x7a384 via Digi_CreateNumber @0x7a488(dst, 0,
 *  len, lo=0, hi=11) — UM_Rand(0,11) INCLUSIVE with adjacent-duplicate
 *  REJECTION re-rolls (loop 0x7a45c..0x7a484), each consuming rng.
 *  Verdict fires from the RENDERER tail (0x7c7dc: pos [st+0x11] >= len
 *  [st+0x10] → CheckSucFail @0x7b490): byte-wise cmd-vs-input compare;
 *  all equal AND round [st+0x12] > 1 → SetPop(1), else StartNew; any
 *  mismatch → SetPop(2). So THREE clean echoes (len base, base+1, base+2).
 *  NOTE: the slot docs' "CLR during play → Exit(0)" is REFUTED by the
 *  handler chain @0x7d81c — CLR fails the digit tests and returns without
 *  clearing; Digi's only fail path is the mismatch popup. */
export const DIGI_LEN_BASE = Object.freeze({ 4: 3, 5: 5 });
export const DIGI_WIN_ROUND = 1;               // [st+0x12] > 1 → win (0x7b4f0)
export const DIGI_PLAYBACK_FRAMES_PER_DIGIT = 5; // tick > 4 (0x7c4e4)
export const DIGI_PHASE_TRANSITION_FRAMES = 4;   // tick > 3 (0x7c530)
export const DIGI_DIGIT_HI = 11;                 // CreateRanNum hi arg (0x7a4c8 mov ip,#0xb)
/* pad char → digit value map (KeyProc @0x7d848..0x7d894):
 *  '1'..'9'→0..8, '*'(0x2a)→9, '0'(0x30)→10, '#'(0x23)→11. */
/**
 * @param {any} key
 */
export function digiDigitOf(key) {
  if (key >= 0x31 && key <= 0x39) return key - 0x31;
  if (key === 0x2a) return 9;
  if (key === 0x30) return 10;
  if (key === 0x23) return 11;
  return null;
}

/* Light bulb family: attempts [gState+0x17] = 5 (Initialize @0x7e314,
 *  @0x7e194 line of the slot-02 doc); pressSelect decrements BEFORE the XOR
 *  stamp (0x7c97c..0x7c98c). Verdict @0x7b3f4: all 16 flags ≠ 0 → SetPop(1);
 *  else attempts ≤ 0 → SetPop(2); else continue. KEY MAP from the real
 *  KeyProc table (PC+8 of the addls @0x7ca20; key+5 index — the slot doc's
 *  alias list was wrong AND the first pass read RIGHT/DOWN backwards):
 *    pressSelect ← OK(−5), '5'               (entries 0, 0x3a → 0x7cb30)
 *    combo +1    ← RIGHT(−4), '6'            (entries 1, 0x3b → 0x7cb1c → 0x77324)
 *    combo −1    ← LEFT(−3), '4'             (entries 2, 0x39 → 0x7cb1c → 0x77304)
 *    consumed    ← DOWN(−2) + everything else (0x7cb18 pop {r4,pc})
 *  shiftCurSel3 cycles combo 0..5 (MenuFrame_shiftCurSel3 @0x772e8, arg 6). */
export const LIGHT_ATTEMPTS = 5;
export const LIGHT_COMBOS = 6;

/* -------------------------------------------------- input events & state --- */

/* The events a slot accepts (RoP2 pack shape plus the release edge the hold
 *  game needs):
 *    { type:'key', key }                  — virtual key DOWN (touch injects keys)
 *    { type:'keyup', key }                — key RELEASE (MiniGame_KeyReleased
 *                                           @0x78ce8 clears _lMouseCTime +
 *                                           _iKeyCode — only Release slots use it)
 *    { type:'tick', nowMs, frames }       — wall-clock advance for frames
 *  A tick drives the FRAME-COUNTED rules (digi phases, press/release decay,
 *  grasp swap application) AND the WALL-CLOCK countdowns (ctx timer remaining
 *  from nowMs). nowMs is authoritative for timers; frames is the honest count.
 *  Exactly one key per frame is latched natively (MiniGame_KeyPressed
 *  @0x7d720 writes _iKeyCode only when it is NOKEY). */
export const INPUT_EVENT_TYPES = Object.freeze(['key', 'tick']);

/**
 * @param {any} input
 */
export function normalizeInput(input) {
  if (typeof input === 'number') return { type: 'key', key: input };
  if (input && typeof input === 'object' && input.type === 'key' && typeof input.key === 'number') return input;
  if (input && typeof input === 'object' && input.type === 'keyup' && typeof input.key === 'number') return input;
  if (input && typeof input === 'object' && input.type === 'tick') {
    return { type: 'tick', nowMs: Number.isFinite(input.nowMs) ? input.nowMs : 0, frames: Number.isInteger(input.frames) && input.frames > 0 ? input.frames : 1 };
  }
  if (input && typeof input === 'object' && typeof input.nowMs === 'number') {
    return { type: 'tick', nowMs: input.nowMs, frames: Number.isInteger(input.frames) && input.frames > 0 ? input.frames : 1 };
  }
  return null; // unrecognized → consumed with no effect (KeyProc NOKEY path)
}

export const STEP_RESULT_FIELDS = Object.freeze(['state', 'done', 'success']);
export const FAMILY_METHODS = Object.freeze(['create', 'stepPlay', 'render', 'dispose']);

/* Per-slot state sizes (LoadRes calloc table @0x7e730 region; 0 = no gState). */
export const STATE_CALLOC = Object.freeze([13, 0, 26, 26, 28, 28, 72, 72, 72, 72, 19, 10, 0, 13, 13, 13]);

/** DrawPopUp T base (README §DrawPopUp: base = 3→10, 5→20, 7→30, 9→40,
 *  {13,14,15}→0, else slot×5). */
export const T_MINI_BASE = Object.freeze([0, 5, 10, 10, 20, 20, 30, 30, 40, 40, 50, 55, 60, 0, 0, 0]);

/* Background art `i/MGR_MINI_%02d` variant per slot (LoadRes art table
 *  @0x7e62c: slots 3→02, 5→04, 7/8/9→06, 13/14/15→00). */
export const ART_VARIANT = Object.freeze([0, 1, 2, 2, 4, 4, 6, 6, 6, 6, 10, 11, 12, 0, 0, 0]);
/**
 * @param {any} n
 */
const pad2 = (n) => String(n).padStart(2, '0');
/**
 * @param {any} slot
 */
export function artRecord(slot) { return `i/MGR_MINI_${pad2(ART_VARIANT[slot])}`; }
export function popArtRecord() { return 'i/MGR_MINI_POP'; }
/**
 * @param {any} backImgIdx
 */
export function imbRecord(backImgIdx) { return backImgIdx === -1 ? null : `i/IMG_MINI_B_${pad2(backImgIdx)}`; } // ctx+0x18 — GM_LoadImage @0x7e7xx path; bank rows 00/01/04/11
export const MGR_TIMER_RECORD = 'i/MGR_TIMER';   // ctx+0x48, slots {2,3,6,7,8,9} (Finalize mask 0x3cc @0x7d4a0)
export const PRESS_SPRITE_RECORD = 's/SPR_MINI_06_1'; // gState+4, slots {6..9} (SP_loadSpResS @0x7e7fc — %02d fed from bg variant ⇒ 06_1)
export const BATTLE_RECORD = 'i/MGR_BATTLE';     // _cBattleImg @0xbca74 (battleStart Gbm_CreateGbmData @0x4a118)

/* Screen + band alpha facts for the painter (MiniGame_Render @0x7dd98):
 *  black fill; room backdrop ctx+0x30 (y = Map_getShowY when backIdx≠−1);
 *  `DM_FillRectAlphaRGB(0,0,w,60, 0x12)` — PERCENT domain (guard:
 *  src/render/rop3/alpha-domains.js), 18%; the intro popup art draws with
 *  GM_DrawEffect alpha 0x5a — BYTE domain. */
export const MINIGAME_SCREEN = Object.freeze({ W: 240, H: 400, DEFAULT_OX: 120, DEFAULT_OY: 200 });
/* (ox,oy) = _lcdG @0xbc1d4 s16[+0x48]/s16[+0x4a] — the constant screen centre
 *  (240/2, 400/2), the same single-writer origin as RoP2's DM_Initialize; the
 *  imb centring (240−w)/2 is the ANCHOR, not a per-slot origin (README §4). */
export const MINIGAME_ORIGIN = Object.freeze({ ox: 120, oy: 200, cite: '_lcdG+0x48/+0x4a, W=240 H=400 @0xbc1d4+0x4c/0x4e' });
export const TOP_BAND = Object.freeze({ x: 0, y: 0, w: 240, h: 60, alphaPct: 0x12 }); // 18 PERCENT
export const POPUP_ART_ALPHA_255 = 0x5a; // byte domain (drawPopImg @0x7a570)
export const RENDER_ORDER = Object.freeze([
  'black-fill', 'room-backdrop', 'top-band-0x12pct', 'hud', 'imb-backdrop', 'slot-content', 'popup-or-timer',
]);

/* --------------------------------------------------------- draw-command --- */

export const DRAW_OPS = Object.freeze([
  'fillRect', 'rect', 'roundRect', 'image', 'imageClip', 'effectImage', 'effectClip',
  'sprite', 'cursor', 'brackets', 'tint', 'timerStrip', 'pressFlash',
  'blackFill', 'roomBack', 'band', 'hud', 'imb', 'roomTimer', 'popup',
]);

/** Flat state envelope every slot keeps (index.js + painter read popup /
 *  done / success / timer / frames directly); family array fields clone deep. */
export const STATE_FIELDS = Object.freeze(['slot', 'family', 'popup', 'done', 'success', 'timer', 'sfx', 'exit', 'nowMs', 'frames']);

/** @type {any} */
export const FAMILY_ARRAY_FIELDS = Object.freeze({
  Ana: ['code', 'cells'], Digi: ['cmd', 'input'], Light: ['units', 'bulbs'],
  Grasp: ['tiles'], Puzzle: ['tiles'], Peek: ['answer'], Press: [], Release: [],
});

/**
 * @param {any} s
 */
export function cloneState(s) {
  const c = { ...s, timer: s.timer };
  for (const f of FAMILY_ARRAY_FIELDS[s.family] || []) if (Array.isArray(c[f])) c[f] = c[f].slice();
  return c;
}

/* Intent setters the families call from stepPlay (never `done` — the index
 *  gate owns that). SetPop(0|1|2) pauses the ctx timer (RoP3 @0x7b2b4) and
 *  SetPop(1|2) arms the result SFX (@0x7b2dc tail SM_PlayEff(0,0) @0x8a4b8);
 *  SetPop(−1) is silent and does NOT resume the timer (the intro gate resumes
 *  slots 6..9 explicitly at @0x7d6b0). */
/**
 * @param {any} s
 * @param {any} name
 */
export function setPopup(s, name) {
  if (!POPUP[name.toUpperCase()]) throw new RangeError(`rop3 contract: unknown popup ${name}`);
  s.popup = name;
  if (name === POPUP.SUCCESS || name === POPUP.FAILURE) {
    if (s.timer && !s.timer.paused) s.timer.pause(s.nowMs);
    s.sfx = SFX_RESULT;
  }
}
/** Direct MiniGame_ExitMiniGame(r0) without a popup (peek games' CLR).  @param {any} s @param {any} success*/
export function setExit(s, success) { s.exit = { success: !!success }; }

/* ----------------------------------------------------------- guard errors - */

import { PackError } from '../../../../platform/primitives/errors.js';

/**
 * @param {any} slot
 * @param {any} field
 */
function rop3AnswerRequiredError(slot, field) {
  return new PackError(
    'ROP3_ANSWER_REQUIRED',
    `rop3-minigame: slot ${slot} requires ctx.${field} — the dial answer is persisted _iAnalogKey data (@0xa8134, generated at setSwitchEvent(50,1) → MiniGame_Ana_CreateNumber @0x7a194), never fabricated at launch`,
    { pack: 'rop3', props: { slot, field } },
  );
}

/**
 * @param {any} slot
 * @param {any} why
 */
function rop3RngRequiredError(slot, why) {
  return new PackError(
    'ROP3_RNG_REQUIRED',
    `rop3-minigame: slot ${slot} requires ctx.rng — inclusive integer rng(lo,hi) mirroring UM_Rand @0x8f698 (${why})`,
    { pack: 'rop3', props: { slot } },
  );
}

/** create() ctx required-ness, cited per family above.  @param {any} slot @param {any} ctx*/
export function validateCreateCtx(slot, ctx) {
  if (slot === 0 && !Array.isArray(ctx.answer)) throw rop3AnswerRequiredError(0, 'answer (_iAnalogKey)');
  if (slot === 1 && !Array.isArray(ctx.answer)) throw rop3AnswerRequiredError(1, 'answer (_iAnalogKey — the calendar renders the same code)');
  if ([4, 5].includes(slot) && typeof ctx.rng !== 'function') throw rop3RngRequiredError(slot, 'CreateRanNum digit rolls @0x7a384');
  if ([2, 3].includes(slot) && typeof ctx.rng !== 'function') throw rop3RngRequiredError(slot, 'variant draw @0x7e518');
  if (slot === 11 && !Array.isArray(ctx.start) && typeof ctx.rng !== 'function') throw rop3RngRequiredError(11, 'PUZ_GROUP row draw @0x7e4a8');
}

/* ------------------------------------------------------------- geometry --- */

/* .data geometry tables, s16, offsets relative to (ox,oy) = _lcdG+0x48/+0x4a
 *  (=120,200; W=240 H=400 @0xbc1d4+0x4c/+0x4e):
 *  _iAnalog_X @0xa8144, _iAnalog_SelX @0xa8148, _iAnalog_Y @0xa814e (raw dump
 *  0xa8144..0xa8168: −38,14 | −72,64,−28 | 0,49,79,109,139,168,203 |
 *  −23,−11 | −64,−82 | 23,3,24 — the dial is x=X[i/5] (2 cols), y=Y[i%5]
 *  (5 rows), the SUBMIT frame sits at SelX[2]/Y[5]+4; the 0xa815c..0xa8168
 *  terms drive the calendar layout (see peek.js),
 *  _iLight_X @0xa816c, _iLight_Y @0xa8178, _iDigit_X @0xa8184, _iDigit_Y @0xa818c. */
export const GEO = Object.freeze({
  // Native tables (2026-10-01 parity pass; tests/rop3-parity-minigames pins the words):
  analogX: Object.freeze([-38, 14]),                     // _iAnalog_X @0xa8144
  analogSelX: Object.freeze([-72, 64, -28]),             // _iAnalog_SelX @0xa8148 (cursor/submit X)
  analogY: Object.freeze([49, 79, 109, 139, 168, 203]),  // _iAnalog_Y @0xa8150 (GOT+0xc80) — no 0 pad; + Map_getDPY
  lightX: Object.freeze([-60, -31, 0, 27, -71]),         // _iLight_X @0xa816c ([i&3]; [4] = combo panel)
  lightY: Object.freeze([-65, -37, -10, 18, 67]),        // _iLight_Y @0xa8178 ([i>>2]; [4] = combo panel)
  digitX: Object.freeze([-61, -20, 20, -40]),            // _iDigit_X @0xa8184
  digitY: Object.freeze([-78, -39, 1, 39, -91]),         // _iDigit_Y @0xa818c
  gaugeBarW: 0x9d,
  calStripX0: -11,                                       // _iMonth_X[1] @0xa815e (ones / byte0==0 slice)
  calStripX1: -23,                                       // _iMonth_X[0] @0xa815c (tens slice when byte0 != 0)
  calStripY: -64,                                        // _iMonth_Y @0xa8160
  calSliceW: 12,
  calDayFirstX: -82,
  calDayGapX: 23,
  calDayFirstY: 3,
  calDayGapY: 24,
});

/** RoP3-side manifest numbers (`.analysis/rop3/assets/manifest.json`) —
 *  [w,h] per child index, validator fails closed against these. NEVER open
 *  the rasters. */
export const ART_CHILD_SIZES = Object.freeze({
  'i/MGR_MINI_00': Object.freeze([Object.freeze([29, 24]), Object.freeze([16, 12])]),
  'i/MGR_MINI_01': Object.freeze([Object.freeze([26, 27]), Object.freeze([120, 18])]),
  'i/MGR_MINI_02': Object.freeze([Object.freeze([120, 124]), Object.freeze([33, 32]), Object.freeze([3, 3]), Object.freeze([3, 3])]),
  'i/MGR_MINI_04': Object.freeze([Object.freeze([40, 43]), Object.freeze([76, 12])]),
  'i/MGR_MINI_06': Object.freeze([Object.freeze([15, 20]), Object.freeze([12, 20]), Object.freeze([28, 19]), Object.freeze([69, 19]), Object.freeze([272, 16])]),
  'i/MGR_MINI_06_1': Object.freeze([Object.freeze([32, 19]), Object.freeze([22, 14]), Object.freeze([22, 13]), Object.freeze([21, 18])]),
  'i/MGR_MINI_10': Object.freeze([
    ...Array.from({ length: 12 }, () => Object.freeze([28, 28])),
    ...Array.from({ length: 13 }, () => Object.freeze([23, 22])),
    Object.freeze([23, 21]), Object.freeze([23, 22]), Object.freeze([23, 22]),
    Object.freeze([163, 69]), // child 28: the header drawn by Grasp_Render @0x7cc20
  ]),
  'i/MGR_MINI_11': Object.freeze(Array.from({ length: 8 }, () => Object.freeze([45, 45]))),
  'i/MGR_MINI_12': Object.freeze([Object.freeze([117, 162])]),
  'i/MGR_MINI_POP': Object.freeze([Object.freeze([7, 72]), Object.freeze([113, 7])]),
  'i/MGR_TIMER': Object.freeze([Object.freeze([50, 21]), Object.freeze([99, 14])]),
  // _cGUIImage (GameFrame gbm): Calendar/Rule/Grasp/Puzzle draw child 0x1c
  // (touch build; 5 on keypad phones) at (W,H) anchor 0x24.
  'i/MGR_GUI': Object.freeze([[20, 16], [15, 18], [17, 19], [12, 22], [8, 17], [42, 18], [42, 18], [42, 18], [42, 18], [37, 14], [41, 18],
    [135, 25], [115, 25], [105, 25], [14, 17], [25, 13], [77, 22], [9, 5], [15, 8], [12, 19], [15, 18], [72, 25], [120, 30],
    [8, 11], [8, 11], [8, 11], [8, 11], [42, 18], [42, 18], [42, 18], [42, 18]].map(/** @param {any} c */ (c) => Object.freeze(c))),
  'i/MGR_BATTLE': Object.freeze([Object.freeze([74, 83]), Object.freeze([23, 65])]),
});

/* --------------------------------------------------------- touch zones ---- */

/* Popup-up tap = inject OK (checkTouchPoint @0x7d0f0 preamble: ctx+4 ≠ −1 →
 *  any tap injects −5). Play-phase injection is per-slot (table @0x7d138,
 *  README §Touch injection) and the touch zones themselves live in
 *  td/T_D_MG — the host maps screen regions to the inject KEYS listed here. */
export const TOUCH_POPUP_KEY = KEY.OK;
