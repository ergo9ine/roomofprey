/** GAME-PACK 4 (RoP4) opcode geometry — the 121-opcode function space + 19 cond codes.
 *
 * Every width here is native-evidence, not invented. Function widths were read
 * from `libroomofprey4.arm32` `EventMgr::onFunction @0x8add8` (121 cases,
 * maxop 0x78; dispatch `cmp r6,#0x78 @0x8ae08` + `addls pc,pc,r6,lsl #2
 * @0x8ae0c`, live table base PC+8 = 0x8ae14, out-of-range DEFAULT in the
 * addls+4 slot @0x8ae10 targeting 0x8b000) plus the per-family token-reader
 * immediates below, then proven by a full-corpus exact-EOF walk: 3920/3920
 * Band-B (df172..343) + 1400/1400 Band-C (df344..482) function chunks consume
 * exactly to chunk end under this table (no per-chunk exemptions).
 *
 * Condition widths were read from `EventMgr::onCondition @0x8ba6c` (19 cases,
 * `cmp r1,#0x12 @0x8ba84` + `addls @0x8ba88`, base 0x8ba90, default @0x8ba8c
 * -> 0x8bb00, which is ALSO case 15's target: code 15 is hard-wired FALSE)
 * and proven by a grammar-aware walk of all 3894 cond chunks (2867 B + 1027 C)
 * to exact EOF.
 *
 * The one load-bearing subtlety this table corrects (found by re-deriving
 * every width from the guest instead of trusting the recon draft): the draft
 * had op8=1/op29=1/op103=0 and the corpus walk STILL passed 5319/5320,
 * because a wrong width inside a chunk can accidentally re-sync (df173 func#3:
 * op103's 8 true operand bytes `01 1f 32 82 00 64 03 02` re-parse as op1/op0
 * hallucinations and still hit EOF). Native reads are ground truth here:
 * op8 `mov r1,#2 @0x8b560`, op29 = SetParam1 0x1d arm `mov r1,#3 @0x8872c`,
 * op103 = SetScreenEffectToken slot k=21 `mov r1,#8 @0x87fb8`.
 *
 * These arrays are the game-4 sibling of `src/game/rop2/opcode.js`'s frozen
 * tables; pure constants so the corpus parity test can read them without
 * importing the VM (docs/MULTI_GAME.md cycle guard).
 */

/** RoP4 function opcodes are bytes 0..120 (121-op space). */
export const FUNCTION_OPCODE_MAX_ROP4 = 120;

/** RoP4 condition predicate codes are 0..18. */
export const CONDITION_CODE_MAX_ROP4 = 18;

/**
 * Exact function-opcode parameter byte lengths, indices 0..120.
 *
 * Native source per opcode (R = runtime table byte, D = direct
 * `mov r1,#N; bl GetFuncByteToken @0x874a4`, S = sub-dispatch slot):
 * - 0-5,9-12: SetMovePos @0x88a74 reading table @0xe6b5c =
 *   `03 03 05 05 05 03 00 00 00 04 02 05 03` (bytes read from the guest; ops
 *   6/7/8 route elsewhere). Single token call in the 1100B extent.
 * - 6: D @0x8b5ac (N=1). 7,29,44,108,109: SetParam1 @0x88708 —
 *   op==0x2c||0x1d -> N=3 @0x8872c else N=1 @0x88758.
 * - 8: D @0x8b558 (N=2). 13,15: SetCursorType @0x888ac (N=2 @0x888c0).
 * - 14: 0 (MoveCenter @0x8b524, no token call).
 * - 16,65: D @0x8b27c (N=1). 17: 0 (@0x8b020). 18-21: SetEffectImage @0x87a0c
 *   slots (op-0x12): 18 -> @0x87af4 no call = 0; 19 -> @0x87ad0 N=3;
 *   20 -> @0x87a38 N=4; 21 -> @0x87a84 N=8.
 * - 22: D @0x8b1a8 (N=3). 23: 0 (@0x8b17c). 24: D @0x8b238 (N=5).
 * - 25: D @0x8b214 (N=1). 26: 0 (GameOver @0x8b1fc, argless).
 * - 27: 0 (@0x8b1dc). 28: D @0x8b4f8 (N=1). 30: D @0x8b900 (N=3).
 * - 31: D @0x8b8b8 (N=1). 32: 0 (SetMovePos op>12 arm @0x88a98).
 * - 33: D @0x8b84c (N=1). 34: D @0x8b814 (N=4). 35: D @0x8b7fc (N=1).
 * - 36: D @0x8b7c0 (N=1). 37: D @0x8b788 (N=2). 38: D @0x8b6e4 (N=6, QTE).
 * - 39: 0 (@0x8b6d8, tails to @0x8b1e4). 41: LoadRouteSelect @0x87774 (N=1).
 * - 42: D @0x8b674 (N=1). 43: 0 (@0x8b65c). 45: D @0x8b5f0 (N=3).
 * - 46: D @0x8b0e0 (N=3). 47,48: SetItemScript @0x88674
 *   (id 0x2f/0x30 arms, both N=1 @0x88698/@0x886d0). 49: D @0x8b0b4 (N=1).
 * - 50-54: SetObjScript @0x884d8 slots (op-0x32): 50 -> @0x88510 N=4;
 *   51 -> @0x88584 N=2; 52 -> @0x885b4 N=2; 53 -> @0x885e4 N=6;
 *   54 -> @0x88544 N=3.
 * - 55-79 (minus 59,60,65,68,76,77): GetTextScriptToken @0x88430 slots
 *   (op-0x37, base @0x88440, default @0x884d4 = 0): 55:3 56:4 57:5 58:7 61:2
 *   62:0 63:3 64:2 66:3 67:3 69:3 70:2 71:2 72:3 73:2 74:2 75:5 78:1 79:2.
 *   SetTextScript @0x89ec8 extent (1500B) makes no other stream call.
 * - 59: D @0x8b028 (N=1, BattleEnd). 60: D @0x8b3c0 (N=5, BattleStart).
 * - 68: 0 (@0x8b3b0). 76: 0 (@0x8b39c). 77: D @0x8b35c (N=1).
 * - 80: D @0x8b32c (N=2). 81: 0 (@0x8b314).
 * - 82-103 (minus 93): SetScreenEffectToken @0x87f50 slots (op-0x52, base
 *   @0x87f60, default @0x87fe8 = 0): 82:2 83:1 84:2 85:3 86:3 87:3 88:1 89:3
 *   90:5 91:3 92:2 94:1 95:2 96:4 97:8 98:1 99:5 100:8 101:1 102:2 103:8.
 *   SetScreenEffect @0x87fec extent (1092B) has no other stream call.
 * - 93: D @0x8b440 (N=1, own handler; never reaches the token table whose
 *   slot k=11 reads 0).
 * - 104-107: SetSelect @0x874e4 arithmetic `N = (op>0x6b ? 2 : 4) +
 *   (op==0x68||op==0x6a ? 3 : 2)` -> 104:5 105:4 106:7 107:6. Single token
 *   call in the 656B extent (@0x87570).
 * - 40,110-120: SetSwitch @0x87b00 tiers (1104B extent holds exactly the 4
 *   tier-1 fetches, nothing else): tier-1 (numbers 0x6e..0x78):
 *   110:3 (@0x87cf8) 111:1 (@0x87d04) 112:3 114:3 115-via-0x73:1 116:2
 *   (@0x87b50) 117:2 118:3 120:4 (@0x87cac); tier-2-direct 40:0 (slot 0 ->
 *   @0x87d34, no read). 113: D @0x8b494 (N=1, no SetSwitch call).
 * - 119: D @0x8b12c (N=2).
 */
export const FUNCTION_WIDTHS_ROP4 = Object.freeze([
  3, 3, 5, 5, 5, 3, 1, 1, 2, 4,
  2, 5, 3, 2, 0, 2, 1, 0, 0, 3,
  4, 8, 3, 0, 5, 1, 0, 0, 1, 3,
  3, 1, 0, 1, 4, 1, 1, 2, 6, 0,
  0, 1, 1, 0, 3, 3, 3, 1, 1, 1,
  4, 2, 2, 6, 3, 3, 4, 5, 7, 1,
  5, 2, 0, 3, 2, 1, 3, 3, 0, 3,
  2, 2, 3, 2, 2, 5, 0, 1, 1, 2,
  2, 0, 2, 1, 2, 3, 3, 3, 1, 3,
  5, 3, 2, 1, 1, 2, 4, 8, 1, 5,
  8, 1, 2, 8, 5, 4, 7, 6, 1, 1,
  3, 1, 3, 1, 3, 1, 2, 2, 3, 2,
  4,
]);

/**
 * Function-opcode SEMANTICS for the load-bearing cases (verified against
 * `EventMgr::onFunction @0x8add8` case bodies + whole-corpus operand-domain
 * fingerprints; opcode.js carries geometry, this is the naming note).
 * - 26 `gameOverArgless`: @0x8b1fc calls `EventMgr::LoadGameOver @0x80f6c`
 *   with no operand read — the ending id is NOT in the op (75 corpus sites,
 *   all width-0).
 * - 34 `minigameLaunch`: @0x8b814 width 4 (31 sites).
 * - 38 `qteInit`: @0x8b6e4 width 6, `QTE::init` (125 sites).
 * - 41 `routeSelect`: @0x8b6bc width 1, `EventMgr::LoadRouteSelect @0x87774`.
 * - 59/60 `battleEnd`/`battleStart`: widths 1/5 (11/5 sites).
 * - 111 `endingUnlock`: SetSwitch number 0x6f -> @0x87e9c
 *   (`SetSwitch#5=1` -> `SetSwitchEndOn(u8 id)` -> auto-quicksave tail, 124
 *   sites with ending-id-domain operands).
 * - 15 `hardFalse` (condition): case 15 @0x8bb00 IS the out-of-range default
 *   epilogue (`mov r0,#0`), encoded 190 times, always false.
 * - 0 `getBuyItem` (condition): genuinely new RoP4 predicate
 *   (`GameData::GetBuyItem`, 6 sites, domain {1,2}).
 */
export const FUNCTION_SEMANTICS_ROP4 = Object.freeze({
  26: 'gameOverArgless',
  34: 'minigameLaunch',
  38: 'qteInit',
  41: 'routeSelect',
  59: 'battleEnd',
  60: 'battleStart',
  111: 'endingUnlock',
});

/**
 * Exact condition-code parameter byte lengths, indices 0..18.
 *
 * Native source per code (`EventMgr::onCondition @0x8ba6c`,
 * `mov r1,#N; bl GetCondByteToken @0x88d0c` unless noted):
 * - 0:1 (@0x8bbc4). 1:2 (@0x8bc04). 2:1 (@0x8bc38). 3:6 (OnCondDefaultSw
 *   @0x88d4c: N=6 @0x88d5c, then UM_ByteToInt16 on fetched memory only).
 * - 4:0 (@0x8bc78 reads `gctx+0xf`, no operand). 5:1 (@0x8bc88).
 * - 6:1 (@0x8bcb8). 7:2 (@0x8bcdc). 8:3 (@0x8bd18). 9:1 (@0x8bd44).
 * - 10:2 (@0x8bd78). 11:1 (@0x8bdb0). 12:2 (@0x8bde0, timer gate + fetched
 *   memory only). 13:1 (@0x8be44). 14:1 (@0x8badc).
 * - 15:0 (shares the default epilogue @0x8bb00: always false).
 * - 16:6 = 2 (GetCondByteToken @0x8bb0c) + 4 (`Token::getNextInt @0xa06b4`
 *   with fixed `mov r2,#4 @0xa06c8`; getNextCutom @0xa0660 advances exactly
 *   r2). Zero corpus sites, so this width is native-only.
 * - 17:4 (@0x8bb54). 18:2 (@0x8bb88).
 */
export const CONDITION_WIDTHS_ROP4 = Object.freeze([
  1, 2, 1, 6, 0, 1, 1, 2, 3, 1,
  2, 1, 2, 1, 1, 0, 6, 4, 2,
]);

/** Native predicate names by RoP4 code (case-body callee @onCondition arms). */
export const CONDITION_NAMES_ROP4 = Object.freeze([
  'getBuyItem', 'charSwitchEq', 'cursorTypeEq', 'defaultSwTriple', 'contextFlag',
  'endBit', 'haveItem', 'keywordSwitchEq', 'checkParamValue', 'contextByte',
  'selectSwitchEq', 'situSwitchEq', 'timerRemain', 'eventFlag', 'useItemEq',
  'hardFalse', 'setBgiType', 'setFgiRgbType', 'setEdgeMap',
]);

/**
 * Game-4 decode geometry, shaped for `script.js` `normalizeGeometry`: the
 * 121-opcode function space and the 19-code condition family. Bank framing
 * (per-scene `[w0][w1][w2][map:4]` prelude, banks at offset 7, u8 vs u16le
 * chunk lengths, NUL-inclusive text) is consumed from each scene header, not
 * from this shared table — see `src/game/rop4/scenario.js`.
 */
export const ROP4_GEOMETRY = Object.freeze({
  functionOpcodeMax: FUNCTION_OPCODE_MAX_ROP4,
  functionWidths: FUNCTION_WIDTHS_ROP4,
  conditionCodeMax: CONDITION_CODE_MAX_ROP4,
  conditionWidths: CONDITION_WIDTHS_ROP4,
  branchCountSigned: true,
  nulInclusiveStrings: true,
});
