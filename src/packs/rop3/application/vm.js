// @ts-check
/* GAME-PACK 3 (RoP3) VM — EventMgr_onFunctions @0x4ac58 (107 opcodes) +
 *  EventMgr_onConditions @0x4b54c (19 corrected codes) + the runtime machine
 *  of `.analysis/rop3/spec-port/{opcodes,conditions,vm-runtime}.md`.
 *
 * `RoP3GameSession` composes the pure pack-neutral `createEventVmCore()`
 * (`src/platform/event-vm/vm-core.js`) directly: shared pack-neutral mechanics
 * (FIFO pump, wait/skip policy, door/zone slots, host-response seams) live in
 * `vm-core.js`, and every Pack 3 divergence lives here (zero Pack 1 imports).
 * The RoP1 constants this class replaces: the inspect trigger (RoP1
 * 1 -> RoP3 2, EventMgr_OnEventMsgOkKey `mov r0,#2`), the timer-expiry bit
 * (RoP1 110 -> RoP3 44 = 0x2C, GameFrame_TimerGameOver @0x502e8), the
 * expiry chunk (RoP1 11 -> RoP3 3), the minute unit (RoP2's 60000 -> RoP3's
 * **1000 ms/SECONDS**, cond-10 @0x4b838 `mov r4,#0x3e8` + op31/op33 arming),
 * the postDrain chunk-1 status recheck (RoP3's `_eventManager[0x50]` latch is
 * a PROVEN DEAD BRANCH, vm-runtime step 19 — not implemented), and the
 * game-over/minigame resolution tables (no RoP1 kind table, no id-3-never-
 * success rule).
 *
 * REUSE HONESTY (opcodes.md step 24, ~70% of the opcode layer is "RoP2 with
 * different numbers"):
 *   REUSED RoP2 handler bodies (imported or mirrored verbatim, renumbered):
 *     state2.js `doorIndexMod100` (imported); vm-rop2.js cases 68/69 (op
 *     93/94 char switch change-guard), 72/73 (op 99/100 keyword guards),
 *     74/75 (op 102/103 profile write-2), 76 (op 104 select switch), 77 (op
 *     105 situ), 46 (op 61 deferred map), 15 (op 18 gameover flow shape),
 *     70 (op 95 unlock+quicksave shape), 31 (op 37 acquire-popup), 30 (op
 *     36 remove+initUseData), 32 (op 38 raw insert), 16 (op 19 heroChar +
 *     useChar re-mirror), 22 (op 26 passChar), 24 (op 28 release-bg +
 *     interp[0x502]), 26 (op 30 staff stop-point), 64/65 (ops 87..90 select
 *     machine), 20/18 (op 23 two-stage request merged), 21+TEXT_PREP (text
 *     ops — RoP3 MERGES prepare+show: RoP2's separate SHOW-TEXT op21 is
 *     gone), the _openRoP2Popup shape, the select confirm/closePhase rules,
 *     and the clock accrual-through-one-door policy (advanceGameClock is the
 *     ONLY timer writer).
 *   GENUINELY NEW here (no RoP2 counterpart): op18's ItemData_getEndSection
 *     cascade, op95's QuickSave_OnMsgOpen(1) tail, op25's QuickSave_setNoSave
 *     (the special-route flag only the SysMenu save row reads), op24
 *     deferred-event, the 3-byte 0xFF function-stream escape, the wait-KIND
 *     table keyed on the yielding opcode (tickMovie @0x49D7C), the
 *     two-timer cond-10 selector (frame+0x58), setCharHp (98) + auto-mission
 *     0xb, setMissionSwitch (101), TimeLine (106), MiniMap goal idx (97),
 *     isMiniMapOn (22), removePassChar twin (27), the battle pair 46/47 with
 *     text boxes 44/45, setEvtEffSeeTime/WrapTime (29/35), the 8-byte tone
 *     screen-effect decodes, and the RUNTIME OPERAND-SOURCE GUARD.
 */
import { createEventVmCore } from '../../../platform/event-vm/vm-core.js';
import {
  createGameState, snapshotState, STATE_VERSION, INVENTORY_MAX_SLOTS,
  setSwitchQuest, setUseItemSlot, setUseChar, initUseData, edgeEventFor, setSwitchMiniMap,
} from '../../../platform/classic/state.js';
import { minimapAddress } from '../../../platform/classic/minimap.js';
import { setMissionSwitchRoP3 } from '../domain/saves.js';
import { createProfile, exportProfile as validateProfile, canStartNewCycle, getSwitchEnd } from '../../../platform/classic/profile.js';
import { hexToBytes, VIEWPORT, MAX_AUTO_STEPS } from '../../../platform/classic/opening.js';
import {
  ROP3_GEOMETRY,
  decodeRoP3FunctionChunk,
} from '../domain/opcode.js';
import { parseRoP3ConditionChunk, flattenCondNodes } from '../domain/cond.js';
import { ROP3_CAPACITIES } from '../domain/cond-sources.js';
import { OperandSource, computeCondFingerprints } from '../domain/cond-probe.js';
import {
  extendRoP3State, createOperandBindings,
  doorIndexMod100, setEndBitOn,
  roP3AnalogKeyFromRng, // [p3-G1]
  setRoP3SaveBankByte, rop3SwitchBankId, // [p3-G1]
  createRoP3EvtSpr, rop3LoadEvtSpr, rop3ChangeMotEvtSpr, rop3FreeAllEvtSpr, // [P3-C05]
  rop3DrawEffSpriteFrame, rop3EvtSprView, // [P3-C05]
} from '../domain/state.js';
import * as W3 from '../domain/world.js'; // [rop3-parity-room] native camera + cursor blocks
import { hudTapKey } from '../domain/hud-input.js'; // GameFrame_checkTouchPoint @0x4f808 zone classification
import { ROP3_HUD_ACT_TO_KEY } from '../domain/data/hud-descriptor.js';
import { rop3STimerSeconds } from '../domain/select-timer.js'; // [rop3-parity-select] drawSTimer seconds
import { rop3ClockStripRead } from '../domain/clock-strip.js'; // GameFrame_drawTimer paint snapshot
import { rop3BattleStart, rop3BattleEnd, rop3BattleSolo, rop3BattleTwo, rop3BattleSelectOpen } from '../domain/battle-state.js'; // [rop3-parity-faces] the argument battle
import * as EVF from '../domain/event-effects.js'; // [rop3-parity-room] EventMgr tone / mosaic cells
import * as EVT3 from '../domain/event-layers.js'; // EventMgr resource layers (focus line / gradation / event particles)
import * as PAR from '../domain/particles.js'; // [rop3-parity-room] the cursor particle set (p/P_CUR)
import { parObjNames } from '../domain/data/sprites.js'; // [P3-C10] the po/ trio by (po, spr)
import {
  createRoP3FaceState, rop3FaceSetWithFace, rop3FaceSetCenter, rop3FaceReleaseAll, rop3FaceReleaseAllData,
} from '../domain/face-state.js'; // [rop3-parity-faces] the op49/50 face slots
import {
  useItemSlotRoP3, mergePairRoP3, disassembleSlotRoP3, transferPassKeyRoP3, setUseItemModeRoP3,
  changeUseItemRoP3,
} from '../domain/items.js';
import {
  exportRoP3Checkpoint as exportCheckpoint3,
  importRoP3Checkpoint as importCheckpoint3,
} from '../domain/checkpoint.js';
import { isRoP3PatchEnabled, fireRoP3Patch, applyRoP3Patch } from '../domain/patches/policy.js';

/** @param {any} v */
const s8 = (v) => (v > 127 ? v - 256 : v);
/** @param {any} v */
const u8 = (v) => v & 0xff;
/* UM_ByteToInt16 @0x8f5dc: little-endian, sign-extended from bit 15. */
/** @param {any} lo @param {any} hi */
const i16 = (lo, hi) => {
  const u = u8(lo) | (u8(hi) << 8);
  return u > 32767 ? u - 65536 : u;
};
/* UM_ByteToInt32 @0x8f53c: b0 | b1<<8 | b2<<16 | (s8)b3<<24. */
/** @param {any} b0 @param {any} b1 @param {any} b2 @param {any} b3 */
const i32 = (b0, b1, b2, b3) => (u8(b0) | (u8(b1) << 8) | (u8(b2) << 16) | (u8(b3) << 24)) | 0;
/** C-truncating %100 on an s8 value (the 0x51EB851F smull / asr#5 idiom). */
const mod100 = doorIndexMod100;
/** @param {any} v */
const clamp0_50 = (v) => (v < 0 ? 0 : v > 0x32 ? 0x32 : v); // GameData_setCharHp @0x4effc clamp

/* UM_Random @0x8f608 cold .data: the 31-word additive state table at
 *  [0xa8234,0xa82b0) plus the two saved cursors at 0xa82b0 (= index 3) and
 *  0xa82b4 (= index 0). 0x8f638 adds the two 32-bit words (wrapping),
 *  0x8f63c stores the sum back at the first cursor, 0x8f644 returns sum>>>1;
 *  0x8f640-0x8f678 advance both cursors by one word and wrap them at the
 *  table end. There is no seed call in the ELF (no UM_srand symbol): the
 *  guest sequence starts from this static image. */
const ROP3_UM_RANDOM_STATE = Object.freeze([
  0x9a319039, 0x32d9c024, 0x9b663182, 0x5da1f342, 0xde3b81e0, 0xdf0a6fb5,
  0xf103bc02, 0x48f340fb, 0x7449e56b, 0xbeb1dbb0, 0xab5c5918, 0x946554fd,
  0x8c2e680f, 0xeb3d799f, 0xb11ee0b7, 0x2d436b86, 0xda672e2a, 0x1588ca88,
  0xe369735d, 0x904f35f7, 0xd7158fd6, 0x6fa6f051, 0x616e6b96, 0xac94efdc,
  0x36413f93, 0xc622c298, 0xf5a42ab8, 0x8a88d77b, 0xf5ad9d0e, 0x8999220b,
  0x27fb47b9,
]);

/* UM_Rand @0x8f698 default: the APK's additive generator over the cold
 *  state (inclusive on both bounds). UM_Random's logical >>1 already keeps
 *  the value in 0..0x7fffffff, so UM_Abs (0x8f68c) is a no-op and the
 *  inclusive interval is `lo + value % (hi - lo + 1)` (the 0x9bad0 remainder
 *  helper). Used by MiniGame_Ana_CreateNumber @0x7a194 (the slot-0 dial
 *  answer) and EventMgr_randCurSeeTime @0x44558 (the op35 clock scramble). */
function defaultRoP3Rng() {
  const state = ROP3_UM_RANDOM_STATE.slice();
  let a = 3;
  let b = 0;
  return /** @param {any} lo @param {any} hi */ (lo, hi) => {
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || hi < lo) {
      throw new RangeError(`rop3 rng: invalid inclusive range ${lo}..${hi}`);
    }
    const sum = (state[a] + state[b]) >>> 0;
    state[a] = sum;
    const value = sum >>> 1;
    a += 1;
    b += 1;
    if (a === state.length) a = 0;
    if (b === state.length) b = 0;
    return lo + (value % (hi - lo + 1));
  };
}

// ---- RoP3 pack constants (OVERRIDE every RoP1 vm.js constant) ----

/** EventMgr_checkAndDoEvent trigger bytes; the ONLY two values in the binary
 *  (0xFF generic system-driven, 2 = OnEventMsgOkKey). Cond code 11 reads the
 *  stored byte at _eventManager+0. */
export const ROP3_TRIGGER_GENERIC = 255;
export const ROP3_TRIGGER_OKKEY = 2;
/** Reserved condition-chunk entry points (vm-runtime steps 4/5/25). */
export const ROP3_CHUNKS = Object.freeze({
  MAP_ENTER: 0,        // EventMgr_onMsgMapEvent (cursor hidden, setPlayBg, zones, pars)
  SET_ELEMENT_FUNC: 2, // GameFrame_SetElementFunc re-entry
  TIMER_GAME_OVER: 3,  // GameFrame_TimerGameOver terminus
  KEY_PROC: 4,         // GameFrame_KeyProc branch @0x511d8
});
/** Chapter-timer expiry: event bit 0x2C=44, then chunk 3 with trigger 0xFF.
 *  NEVER RoP1's 110/11 (vm.js constants are not read by this class). */
export const ROP3_TIMER_EVENT_BIT = 0x2c;
export const ROP3_TIMER_EXPIRY_CHUNK = 3;
/** op31/op33/op34 + cond-10: the script unit is SECONDS (0x3e8), NOT RoP2's
 *  minutes (0xea60). conditions.md step 14 / vm-runtime step 23. */
export const ROP3_MS_PER_SECOND = 1000;
/** Synthetic room frame pace (20 fps bridge timer, same as RoP2). */
export const ROP3_TICK_MS = 50;
/* MiniGame_LoadMiniGame @0x7d068: ids 1 and 0xC(=12) run WITHOUT pausing
 *  the countdowns; every other id pauses Timer AND RTimer. */
export const ROP3_MINIGAMES_NO_TIMER_PAUSE = Object.freeze([1, 12]);
/* RoP3 live bag cap: 16 slots — findBlank `cmp r0,#0xf @0x694a0` (callee of
 *  `Item_insertItem @0x69510` via `bl @0x6951c`), and the "it_e" record
 *  carries 16 s16 (`Item_getSaveData @0x6a160` `cmp r4,#0x20` loop). NOT
 *  RoP1's shared `INVENTORY_MAX_SLOTS` 15 — op37/op38 both read THIS. */
export const ROP3_ITEM_SLOT_COUNT = 16;

/* GameData_setSwitchEndOn @0x4f458 cascade sections (d/DI_05 column 2 via
 *  ItemData_getEndSection @0x6a730 — the section column is proven data in
 *  public/assets3/content.json endings[].section; the host injects it). */
/** @param {any} session @param {any} id */
function endSectionOf(session, id) {
  const src = session.endSections;
  if (typeof src === 'function') return src(id);
  if (Array.isArray(src)) return src[id];
  return undefined;
}

// The two successful panel sequences share scene 82, condition 7. The
// shipped f4 2c 01 tests an s8 of 44. Do not widen the bytecode globally.
/** @param {any} session @param {any} chunkId @param {any} seconds @param {any} mode @param {any} rOn */
function timerThresholdSeconds(session, chunkId, seconds, mode, rOn) {
  if (session.mapId === 82 && chunkId === 7 && rOn !== 0 && seconds === 44 && mode === 1
    && applyRoP3Patch(session.patchPolicy, 'ROP3-B33', 'vm:floor4Panel', { seconds, threshold: 300 })) {
    return 300;
  }
  return seconds;
}

/** @param {any} hp @param {any} policy */
function reachedAffinityGoal(hp, policy) {
  if (hp[0] >= 5) return true;
  const index = hp.findIndex(/** @param {any} value */ (value) => value >= 5);
  return index !== -1 && applyRoP3Patch(policy, 'ROP3-B34', 'vm:affinity', { index, hp: hp[index] });
}

/*
 * tickMovie @0x49D7C wait-KIND table (vm-runtime steps 14/15), keyed on the
 * opcode that yielded (_eventManager[8]). This is DATA (the spec's "port the
 * table verbatim rather than hand-listing waits"); ROP3_BLOCKING_WAITS then
 * freezes which kinds this port actually blocks on (step 18's rule: honour
 * the waits with a real external clear; the skip-gated one-frame yields of
 * class (b)/(h)/(i)/(j)/(l) visuals are rendered-phase pacing, same
 * disposition the RoP2 port took for its deferred-P2 routes).
 */
export const ROP3_WAIT_KINDS = Object.freeze({
  none: new Set([6, 10, 11, 12, 14, 15, 16, 17, 19, 20, 21, 22, 23, 25, 26, 27, 28, 29, 31, 32, 33, 34, 36, 38, 39, 40, 41, 42, 43, 46, 47, 51, 58, 59, 61, 64, 69, 71, 74, 75, 76, 78, 81, 91, 92, 94, 95, 96, 97, 98, 100, 101]),
  mapEffect: new Set([0, 1, 3, 4, 5, 7, 63, 65, 68, 70, 72, 73, 79, 82, 84, 85, 86]), // while Map_isEffOn
  cameraMove: new Set([2]), // while Map_isCameraMoving
  cursorMove: new Set([8, 9]), // while Cursor_isCursorMoving
  dialogueCounted: new Set([44, 45, 48, 54, 55]),
  dialoguePlain: new Set([49, 50, 52, 56, 57, 60]),
  acquisitionPopup: new Set([37, 93, 99, 102]), // while isNtPopup()
  eventEffect: new Set([66, 67, 77, 80, 83]), // while _eventManager[0x5b8]
  staffRoll: new Set([30]), // while _eventManager[0x5c9]
  seeTime: new Set([35]), // while _eventManager[0x5d4] != 0xff
  gameover: new Set([18]), // while _eventManager[0x503] != 0xff
  closeUpHold: new Set([53]), // [0x7c]/counter [0x80]
  frameDelay: new Set([13]), // decrement _eventManager[4] per frame
  select: new Set([87, 88, 89, 90]), // while isSelectPopup()
  titleBanner: new Set([62]), // until _eventManager[0x41c] goes negative
});
/** The waits THIS wave blocks on (real external clears). */
/* [rop3-parity-room] Screen-effect opcodes whose setters are Map_* camera
 *  routines (EventMgr_setScreenEffect @0x451ec jump table) — they run on the
 *  world3 camera block; 64/66/67/74-78/80/83 stay EventMgr-side. */
/* GameFrame_KeyProc @0x50f3c jump table: the Cursor_moveAndCheck arms
 *  (-1/'2' up 0, -2/'8' down 1, -3/'4' left 2, -4/'6' right 3). */
export const ROP3_WORLD3_DIR_KEYS = Object.freeze({ [-1]: 0, [-2]: 1, [-3]: 2, [-4]: 3, 0x32: 0, 0x38: 1, 0x34: 2, 0x36: 3 });
export const ROP3_WORLD3_FX_OPS = new Set([63, 65, 68, 69, 70, 71, 72, 73, 79, 81, 82, 84, 85, 86]);
export const ROP3_BLOCKING_WAITS = Object.freeze(['dialogue', 'popup', 'select', 'gameover', 'delay', 'title', 'minigame', 'yield', 'screenFx']);

/* `EventMgr_getRealCharImgIdx @0x41590` (called from the op49/op50 arms at
 *  @0x4a800 / @0x4a714): the face PORTRAIT image index (see the body). */
/** @param {any} charId */
export function rop3ShowCharArrayIdx(charId) {
  // [rop3-parity-vm] GameData_getShowCharArrayIdx @0x4c740: `and r2,r0,#0xff;
  // cmp r2,#9; movhi r0,#0xff` else the s8 table @0x9fec4 = {0,-1,1,-1,2,-1,
  // -1,-1,-1,3}. The two setters (@0x4c7b4 / @0x4c870) also refuse idx > 3.
  const SHOW_CHAR_ARRAY_IDX = [0, -1, 1, -1, 2, -1, -1, -1, -1, 3];
  const id = (Number(charId) | 0) & 0xff;
  if (id > 9) return -1;
  const idx = SHOW_CHAR_ARRAY_IDX[id];
  return idx >= 0 && idx <= 3 ? idx : -1;
}

/** @param {any} charId */
export function rop3RealCharImgIdx(charId) {
  // [rop3-parity-faces] @0x41590: u8 c > 200 -> c+0x38, > 100 -> c-100,
  // > 50 -> c-50, then s8 % 12 (NOT a bare % 12: 101 -> face 1, 203 -> 3).
  let c = (Number(charId) | 0) & 0xff;
  if (c > 0xc8) c = (c + 0x38) & 0xff;
  else if (c > 0x64) c -= 0x64;
  else if (c > 0x32) c -= 0x32;
  return (((c << 24) >> 24) % 12);
}

/* [P3-C23] `Map_getMapFileIdx @0x72620` over a ROOM byte. `Map_eventSceneInfo
 *  @0x722c8/@0x722e0` stores SCR header byte 3 (`header.room`, never the scene
 *  id) at map+4; the getter reads it signed (@0x7264c-@0x72654) and folds
 *  values > 0x63 to (r % 100) + 0x1c (`cmp #0x63` @0x72658, /100 magic
 *  @0x726a0, `add r0,r0,#0x1c` @0x72684): rooms 100..121 land on 28..49,
 *  after the 28 first-set rooms. Unicorn: 0->0, 5->5, 27->27, 99->99,
 *  100->28, 105->33, 121->49, 127->55. */
/** @param {any} room */
export function rop3MapGetMapFileIdx(room) {
  const r = s8(room & 0xff);
  if (r <= 0x63) return r;
  return s8(((r % 100) + 0x1c) & 0xff);
}

/* Native per-frame duration of a screen-effect wait (tickMovie @0x49d7c).
 *  The two multi-frame classes are (b) the map effect, which busy-spins while
 *  `Map_isEffOn` (+0x75) and steps `Map_procCamera` once per frame, and (h)
 *  the event effect, which busy-spins while `_eventManager[0x5b8]` and steps
 *  `EventMgr_procEvt`. Each setter stores its native frame count (the value
 *  the ramp decrements), read here straight from the disassembly — never
 *  invented. Opcodes with no modelled count return 1: the port's one-frame
 *  yield already holds the BUSY frame, so no fake idle is possible. */
/** @param {any} op @param {any} operands */
export function rop3ScreenEffectFrames(op, operands = []) {
  const o = operands;
  // Note: `_executeScreenEffect` dispatches `ROP3_WORLD3_FX_OPS` and `_evtFxWait`
  // before reaching `L3170`; the remaining arms below are retained for unit-test pins.
  switch (op) {
    // (b) map effect — frame count in map+0x70 (procCamera decrement)
    case 68: return s8(u8(o[2]));                        // Map_changeToneAlpha @0x72100 (steps)
    case 70: return u8(o[2]) % 100;                      // SetEffCoverIn @0x7417c (+0x70 = pct, map-effect-waits)
    case 72: return s8(u8(o[2]));                        // Map_setFadeInOUt @0x71eec (n = b2)
    case 73: return u8(o[0]);                            // Map_SetEffFlash @0x71d08 (+0x70 = count, map-effect-waits)
    case 79: return 0x42;                                // Map_setPinLight @0x72848 (66)
    // (h) event effect — counter in the effect struct (procEvt @0x41140
    //      ramps the alpha by a*b/100 per frame to target a → 100/b frames).
    case 66:
    case 67: {                                           // changePTone/STone single ramp (from,to,steps)
      const steps = s8(u8(o[2]));                        // @0x40fd8 +0x5b9 = b2 (steps), step = (to-from)*b2/100
      return steps > 0 ? Math.max(1, Math.trunc(100 / steps)) : 1;
    }
    case 80:
    case 83: {                                           // setPTone/setSTone ramp = 100/b frames (b=1 → 5 s)
      const b = s8(u8(o[7]));                            // @0x40f5c step = a*b/100, target a
      return b > 0 ? Math.max(1, Math.trunc(100 / b)) : 1;
    }
    default: return 1; // one-frame pacing (64 blur / 76 grey are class none: EventMgr_setBlur / setGrayScale, rop3OffscreenStep; 69 reverse, 71 delete, 74..78, 81..82)
  }
}

/* [P3-C06] The offscreen mode byte [em+0x5f8] under EventMgr_setBlur
 *  @0x42808 (want 1) / EventMgr_setGrayScale @0x42748 (want 2). ON (b0 != 0)
 *  only from mode 0 (s8 ldrb/asrs @0x42824-@0x4282c / @0x42768-@0x42770,
 *  beq): mode := want (@0x42858 / @0x427a4) and the capture fires
 *  (DM_makeOffScreenBuffer @0x3bf6c, Map_drawMap(0) @0x42864 / @0x427b0,
 *  then DM_BoxBlurLCD(lcd, 1) @0x4287c / DM_GrayLcd @0x427c0 +
 *  MC_grpCopyFrameBuffer @0x427f4). OFF only when the byte equals want
 *  (cmp #1 @0x42844 / cmp #2 @0x4278c): EventMgr_freeOffscreen @0x42724
 *  (mode := 0 @0x42738, DM_releaseOffScreenBuffer @0x4273c). Anything else
 *  returns untouched — the other effect's byte is never crossed. */
/** @param {any} mode @param {any} want @param {any} on */
export function rop3OffscreenStep(mode, want, on) {
  const m = mode & 0xff;
  if (on) return m === 0 ? { mode: want, capture: true, free: false } : { mode: m, capture: false, free: false };
  return m === want ? { mode: 0, capture: false, free: true } : { mode: m, capture: false, free: false };
}

/* Skip stop-points (opcodes.md step 21), narrowed to the native stopSkip
 *  census (skip-stop-list-too-broad, [p3-G1]): EventMgr_onFunctions clears the
 *  skip byte ONLY at op16 (inside setEffectImage @0x4ab80), op18 @0x4b310,
 *  op29/35 @0x4b114, op30 @0x4b100, op79 @0x4b480 (UNCONDITIONAL), the select
 *  family 87..90 @0x4aee0, plus the op72 inline byte clear @0x4af34. The screen
 *  -effect setters merely READ em+0x17 to finalize instantly and KEEP skipping,
 *  so they must NOT end the fast-forward. op74 (@0x4b46c) clears only when
 *  b0==1, handled in its own arm. */
export const ROP3_SKIP_STOP_OPS = Object.freeze([16, 18, 29, 30, 35, 72, 79, 87, 88, 89, 90]);

/**
 * One-line route table: opcode -> native callee (dispatcher case address from
 * opcodes.md step 5). Purely documentary; asserted against the geometry by
 * `assertRoP3RouteWidths`.
 */
export const ROP3_FUNCTION_ROUTES = Object.freeze([
  { callee: 'Map_setFocusObject', addr: 0x4b424, route: 'reuse:RoP2 op0 (DEAD)' },                 // 0
  { callee: 'Map_setEvtDirectCamera', addr: 0x45fbc, route: 'reuse:RoP2 movePos' },                 // 1
  { callee: 'Map_setEvtSmoothCamera(flag0)', addr: 0x45fd4, route: 'reuse' },                        // 2
  { callee: 'Map_setEvtSmoothCamera(flag1)', addr: 0x45fd4, route: 'reuse' },                        // 3
  { callee: 'Map_setZoomIn', addr: 0x45ffc, route: 'new-in-family' },                                // 4
  { callee: 'Map_setZoomOut', addr: 0x4b3e8, route: 'reuse:RoP2 op4' },                              // 5
  { callee: 'Map_setFlashLight', addr: 0x4b3d8, route: 'reuse:RoP2 op5' },                           // 6
  { callee: 'Map_setFlashLightZoom', addr: 0x4b384, route: 'reuse:RoP2 op6' },                       // 7
  { callee: 'Cursor_moveDirectX/Y', addr: 0x4601c, route: 'reuse:RoP2 op7' },                        // 8
  { callee: 'Cursor_setNextMove', addr: 0x45f98, route: 'reuse:RoP2 op8' },                          // 9
  { callee: 'EventMgr_setCursorType', addr: 0x4b374, route: 'adapt' },                               // 10
  { callee: 'Cursor_moveCenter', addr: 0x4b364, route: 'reuse:RoP2 op9' },                           // 11
  { callee: 'EventMgr_setCursorType(2)', addr: 0x4b374, route: 'adapt' },                            // 12
  { callee: 'store s8 -> [evmgr+4]; yield N frames', addr: 0x4b2ec, route: 'adapt:RoP2 op10' },      // 13
  { callee: 'EventMgr_freeAllSpr', addr: 0x4b2d4, route: 'reuse:RoP2 op11' },                        // 14
  { callee: 'EventMgr_changeMotEvtSpr', addr: 0x4b2d4, route: 'reuse:RoP2 op12' },                   // 15
  { callee: 'stopSkip+EventMgr_loadEvtSpr', addr: 0x4b2d4, route: 'reuse:RoP2 op13' },               // 16
  { callee: 'loadEvtSpr TWICE', addr: 0x4b2d4, route: 'reuse:RoP2 op14 (also w8)' },                 // 17
  { callee: 'GAMEOVER+setSwitchEndOn cascade', addr: 0x4b30c, route: 'adapt:RoP2 op15 + NEW' },      // 18
  { callee: 'GameData_setHeroChar', addr: 0x4b28c, route: 'reuse:RoP2 op16' },                       // 19
  { callee: 'Map_EffdrawMap latch on ([em+0x452]=1, +0x454 alpha, +0x456 effect; Render @0x4c2bc -> Map_EffdrawMap @0x74bb0)', addr: 0x4b248, route: 'adapt (RoP2 op18 twin)' }, // 20
  { callee: 'Map_EffdrawMap latch off ([em+0x452]=0)', addr: 0x4b238, route: 'adapt (RoP2 op19 twin)' },                         // 21
  { callee: '*_isMipimapOn = (b0==1)', addr: 0x4b200, route: 'new' },                                // 22
  { callee: 'MINIGAME REQUEST (id,backImg)', addr: 0x4b1e4, route: 'adapt:RoP2 op18+20 merged' },    // 23
  { callee: 'DEFERRED EVENT', addr: 0x4b1c8, route: 'new' },                                         // 24
  { callee: 'QuickSave_setNoSave(1)', addr: 0x4b1b8, route: 'new' },                                 // 25
  { callee: 'setSwitchPassChar(id,1)', addr: 0x4b18c, route: 'reuse:RoP2 op22' },                    // 26
  { callee: 'setSwitchPassChar(id,0)', addr: 0x4b144, route: 'new (clear twin)' },                   // 27
  { callee: 'interp[0x502]=1 + SM_ReleaseBgSnd', addr: 0x4b12c, route: 'reuse:RoP2 op24' },          // 28
  { callee: 'setEvtEffSeeTime(u8,s8,s8)', addr: 0x4b10c, route: 'new' },                             // 29
  { callee: 'stopSkip + loadStaff', addr: 0x4b100, route: 'reuse:RoP2 op26' },                       // 30
  { callee: 'chapter timer (SECONDS)', addr: 0x4b0ac, route: 'adapt:RoP2 op28 unit 60000->1000' },   // 31
  { callee: 'TimerTimePlus(s16 secs, sign)', addr: 0x4b0ac, route: 'adapt' },                        // 32
  { callee: 'RTimerOn/Off (SECONDS)', addr: 0x4b064, route: 'new:second timer' },                    // 33
  { callee: 'tick alarm (secs, chunkId)', addr: 0x4b064, route: 'adapt:RoP2 op29 was w2, now w3' },  // 34
  { callee: 'setEvtEffWrapTime(s8 x4)', addr: 0x4b10c, route: 'new' },                                // 35
  { callee: 'removeItem + cursor clear + initUseData', addr: 0x4b054, route: 'reuse:RoP2 op30' },     // 36
  { callee: 'increaseItem BLOCKING popup', addr: 0x4b048, route: 'reuse:RoP2 op31' },                // 37
  { callee: 'Item_insertItem((s16)(s8))', addr: 0x4b01c, route: 'reuse:RoP2 op32' },                 // 38
  { callee: 'Objects_setMotion + kind1→GameData_setSwitchTopObjMot @0x4d1e4 (tail b @0x4580c)', addr: 0x4b00c, route: 'reuse:RoP2 op33' },  // 39
  { callee: 'setObjScript → Objects_setDoorState @0x84c4c + GameData_setSwitchDoor @0x4d3b4', addr: 0x4b00c, route: 'adapt' },  // 40
  { callee: 'Objects_setDoorExist(b0%100, b1!=0) + GameData_setSwitchDoorExist @0x4d42c', addr: 0x4b00c, route: 'reuse:RoP2 op34' },        // 41
  { callee: 'Objects_moveXY', addr: 0x4b00c, route: 'reuse:RoP2 op35 (DEAD)' },                      // 42
  { callee: 'Objects_setShow', addr: 0x4b00c, route: 'reuse:RoP2 op36' },                             // 43
  { callee: 'setTextBox_BattleTwo', addr: 0x4a650, route: 'new' },                                   // 44
  { callee: 'setTextBox_BattleSolo', addr: 0x4a690, route: 'new' },                                   // 45
  { callee: 'battleEnd (Gbm_Release)', addr: 0x48a78, route: 'new' },                                 // 46
  { callee: 'battleStart (Gbm_Create)', addr: 0x4a0ec, route: 'new' },                                // 47
  { callee: 'setTextBox mode2 line5', addr: 0x4a6c0, route: 'adapt' },                               // 48
  { callee: 'setTextBoxWithFace', addr: 0x4a7fc, route: 'adapt:RoP2 text family' },                   // 49
  { callee: 'setTextBoxCenterFace', addr: 0x4a710, route: 'adapt' },                                  // 50
  { callee: 'releaseAllFaceData', addr: 0x4afb8, route: 'reuse:RoP2 op40' },                          // 51
  { callee: 'closeImage+PDir+textbox', addr: 0x4a738, route: 'adapt' },                               // 52
  { callee: 'closeImage + hold counter', addr: 0x4a5d4, route: 'adapt' },                             // 53
  { callee: '= op48 body', addr: 0x4a6c0, route: 'adapt' },                                           // 54
  { callee: 'textbox mode (s8 b0)+5, line3', addr: 0x4a770, route: 'adapt (gameover text op)' },     // 55
  { callee: 'PDir+textbox mode0', addr: 0x4a7ac, route: 'adapt (8179 uses)' },                       // 56
  { callee: 'setTextPopup(b0,b1,4)', addr: 0x4a7dc, route: 'adapt' },                                 // 57
  { callee: 'initTextBox (interp[0xbc]=0)', addr: 0x4afa4, route: 'adapt' },                          // 58
  { callee: 'setTextBox(b0,2) line5 no-wait', addr: 0x4af6c, route: 'adapt' },                        // 59
  { callee: 'full-screen text', addr: 0x4a608, route: 'adapt' },                                      // 60
  { callee: 'DEFERRED MAP _mapToLoad', addr: 0x4af40, route: 'reuse:RoP2 op46 machinery' },          // 61
  { callee: 'title banner (interp[0x41c]=0)', addr: 0x4afc4, route: 'reuse:RoP2 op48' },             // 62
  { callee: 'setScreenEffect(63..86)', addr: 0x4ae34, route: 'reuse ~13 of 24 renderers' },          // 63
  { callee: 'setScreenEffect', addr: 0x4ae34, route: 'reuse' },                                       // 64
  { callee: 'setScreenEffect', addr: 0x4ae34, route: 'reuse' },                                       // 65
  { callee: 'EventMgr_changePTone (NEW)', addr: 0x4ae34, route: 'new' },                              // 66
  { callee: 'EventMgr_changeSTone (NEW)', addr: 0x4ae34, route: 'new' },                              // 67
  { callee: 'Map_changeToneAlpha', addr: 0x4ae34, route: 'adapt' },                                    // 68
  { callee: 'Map_setMapReverse', addr: 0x4afd8, route: 'reuse' },                                      // 69
  { callee: 'SetEffCoverIn/Out', addr: 0x4ae34, route: 'reuse' },                                      // 70
  { callee: 'Map_setMapDelete (int32)', addr: 0x4afd8, route: 'adapt' },                               // 71
  { callee: 'Map_setFadeInOUt (+inline skip clear)', addr: 0x4af20, route: 'adapt:RoP2 fade' },       // 72
  { callee: 'SetEffFlash', addr: 0x4ae34, route: 'reuse' },                                            // 73
  { callee: 'own dispatcher (stopSkip when b0==1)', addr: 0x4aef8, route: 'adapt' },                   // 74
  { callee: 'load/freeGradation', addr: 0x4ae34, route: 'reuse' },                                     // 75
  { callee: 'setGrayScale', addr: 0x4ae34, route: 'reuse' },                                           // 76
  { callee: 'setMosaic (NEW group h)', addr: 0x4ae34, route: 'new' },                                  // 77
  { callee: 'load/freeParEff (NEW)', addr: 0x4ae34, route: 'new' },                                    // 78
  { callee: 'Map_setPinLight (0 operands)', addr: 0x4ae34, route: 'adapt' },                           // 79
  { callee: 'setPTone (8-byte tone)', addr: 0x4ae34, route: 'new' },                                   // 80
  { callee: 'Map_setFireEffect', addr: 0x4ae34, route: 'reuse' },                                      // 81
  { callee: 'Map_setEffScroll (NEW)', addr: 0x4ae34, route: 'new' },                                   // 82
  { callee: 'setSTone (8-byte tone)', addr: 0x4ae34, route: 'new' },                                   // 83
  { callee: 'SetEffShake', addr: 0x4ae34, route: 'reuse' },                                            // 84
  { callee: 'SetEffShakeMove', addr: 0x4ae34, route: 'reuse' },                                        // 85
  { callee: 'Map_setToneAlpha (8-byte tone)', addr: 0x4ae34, route: 'new' },                           // 86
  { callee: 'select 3-bar w5', addr: 0x4aed8, route: 'adapt:RoP2 op64' },                              // 87
  { callee: 'select 2-bar w4', addr: 0x4aed8, route: 'adapt:RoP2 op65' },                              // 88
  { callee: 'select 3-bar+style w7', addr: 0x4aed8, route: 'adapt' },                                  // 89
  { callee: 'select 2-bar+style w6', addr: 0x4aed8, route: 'adapt' },                                  // 90
  { callee: 'EventMgr_setPlayBg((s8)b0)', addr: 0x4b3d8, route: 'reuse:RoP2 audio' },                 // 91
  { callee: 'SM_PlayEff((s8)b0,0)', addr: 0x4b3d8, route: 'reuse:RoP2 audio' },                       // 92
  { callee: 'setSwitch CHAR + popup', addr: 0x4aecc, route: 'reuse:RoP2 op68' },                       // 93
  { callee: 'setSwitch CHAR silent', addr: 0x4aebc, route: 'reuse:RoP2 op69' },                        // 94
  { callee: 'END-UNLOCK + QuickSave_OnMsgOpen(1)', addr: 0x4aebc, route: 'reuse:RoP2 op70 + NEW tail' }, // 95
  { callee: 'setSwitchEvent(i16,s8) skip(-1)', addr: 0x4aeac, route: 'adapt:RoP2 op71' },             // 96
  { callee: 'MiniMap_setGoalIdx', addr: 0x4ae88, route: 'new' },                                       // 97
  { callee: 'GameData_setCharHp (+auto mission 0xb)', addr: 0x4aebc, route: 'new' },                   // 98
  { callee: 'setSwitch KEYWORD + popup', addr: 0x4aecc, route: 'reuse:RoP2 op72' },                    // 99
  { callee: 'setSwitch KEYWORD silent (DEAD)', addr: 0x4aebc, route: 'reuse:RoP2 op73' },              // 100
  { callee: 'GameData_setMissionSwitch(s8,1)', addr: 0x4aecc, route: 'new' },                          // 101
  { callee: 'setSwitch PROFILE + popup', addr: 0x4aecc, route: 'reuse:RoP2 op74' },                    // 102
  { callee: 'setSwitch PROFILE silent', addr: 0x4aebc, route: 'reuse:RoP2 op75' },                     // 103
  { callee: 'setSelectSwitch((b0*4+b1)&0xff, s8)', addr: 0x4aeac, route: 'reshaped:RoP2 op76' },       // 104
  { callee: 'setSwitchSitu(u8, s8)', addr: 0x4ae60, route: 'reuse:RoP2 op77' },                        // 105
  { callee: 'TimeLine_setTimeLineData(s8,s8,u8)', addr: 0x4aebc, route: 'new' },                       // 106
]);

/** @param {any} widths */
export function assertRoP3RouteWidths(widths = ROP3_GEOMETRY.functionWidths) {
  if (widths.length !== ROP3_FUNCTION_ROUTES.length) {
    throw new RangeError(`rop3 route table: ${widths.length} widths vs ${ROP3_FUNCTION_ROUTES.length} routes`);
  }
  return true;
}

/** @param {any} session @param {any} options */
function createRoP3Core(session, options) {
  const endingLayout = { bankBytes: 4, maxId: 29 };
  return createEventVmCore(session, {
    label: 'GameSession',
    viewportRect: VIEWPORT,
    defaultImageDims: { w: 275, h: 206 },
    maxAutoSteps: MAX_AUTO_STEPS,
    newGameMapId: 105,
    options,
    state: {
      createGameState,
      snapshotState,
      stateVersion: STATE_VERSION,
      inventoryMaxSlots: INVENTORY_MAX_SLOTS,
      setSwitchQuest,
      setUseItemSlot,
      setUseChar,
      initUseData,
      edgeEventFor,
      setSwitchMiniMap,
      minimapAddress,
    },
    profile: {
      /** @param {any} p */
      createProfile: (p) => (/** @type {any} */ (createProfile))(p ?? {}, endingLayout),
      /** @param {any} p */
      exportProfile: (p) => (/** @type {any} */ (validateProfile))(p, endingLayout),
      canStartNewCycle,
      getSwitchEnd,
    },
    hooks: {
      /** @param {any} guard */
      shouldYieldOnSkipLoop(guard) {
        // RoP3 [P3-C45]: EventMgr_doInterpreteScript returns on a handler's 0
        // whatever the skip byte (@0x4b500), so a newly parked yield ends the frame.
        return guard > 1 && session.wait === 'yield';
      },
      onSkipDialogue() {
        // Pack 3: EventMgr_movieSkip @0x49b78 bl EventMgr_initTextBox @0x48b8c;
        // battle text (op44/45) branches to @0x49b6c without initTextBox.
        if (session._battleMovieSkip === true) {
          session._battleMovieSkip = false;
          session.drawBattleMovieSkip?.();
          return;
        }
        const isBattle = session.dialogue?.battleFace === true
          || session.dialogue?.opcode === 44
          || session.dialogue?.opcode === 45;
        if (!isBattle) session._initTextBoxClock?.();
        session._rop3DialogueClosed = false;
      },
    },
  });
}

/* Map screen-effect opcode handlers for _executeMapEffect3 (op -> native
 * Map_* setter in world.js). Each handler takes (session, operands). */
/** @param {any} o @param {any} i */
function mapFxByte(o, i) { return s8(u8(o[i])); }
/** @param {any} v */
function mapFxMod100(v) { return (v % 100) & 0xff; }

const ROP3_MAP_EFFECT_HANDLERS = Object.freeze({
  /** @param {any} s @param {any} o */
  63: (s, o) => { W3.mapSetBlind(s.world3, mapFxByte(o, 0) === 1 ? 1 : 0, mapFxMod100(mapFxByte(o, 1))); }, // DEAD
  /** @param {any} s @param {any} o */
  65: (s, o) => { W3.mapSetCircleOnOff(s.world3, mapFxByte(o, 0) === 1 ? 1 : 0); }, // DEAD
  /** @param {any} s @param {any} o */
  68: (s, o) => { W3.mapChangeToneAlpha(s.world3, mapFxByte(o, 0), mapFxByte(o, 1), mapFxByte(o, 2)); },
  /** @param {any} s @param {any} o */
  69: (s, o) => { s.game.mapInverted = mapFxByte(o, 0) === 1; W3.mapSetMapReverse(s.world3, s.game.mapInverted ? 1 : 0); },
  /** @param {any} s @param {any} o */
  70: (s, o) => {
    if (mapFxByte(o, 0) === 0) W3.mapSetEffCoverIn(s.world3, mapFxMod100(mapFxByte(o, 2)), u8(o[1]));
    else W3.mapSetEffCoverOut(s.world3, mapFxMod100(mapFxByte(o, 2)), u8(o[1]));
  },
  /** @param {any} s @param {any} o */
  71: (s, o) => { W3.mapSetMapDelete(s.world3, mapFxByte(o, 0) === 1 ? 1 : 0, i32(o[1], o[2], o[3], o[4])); },
  /** @param {any} s @param {any} o */
  72: (s, o) => { W3.mapSetFadeInOut(s.world3, mapFxByte(o, 0) === 1 ? 1 : 0, mapFxByte(o, 1), mapFxByte(o, 2), 0); },
  /** @param {any} s @param {any} o */
  73: (s, o) => { W3.mapSetEffFlash(s.world3, mapFxMod100(mapFxByte(o, 0)), s8(mapFxMod100(mapFxByte(o, 1)))); },
  /** @param {any} s */
  79: (s) => { W3.mapSetPinLight(s.world3); },
  /** @param {any} s @param {any} o */
  81: (s, o) => { s.game.fireOn = mapFxByte(o, 0) !== 0; W3.mapSetFireEffect(s.world3, s.game.fireOn ? 1 : 0); },
  /** @param {any} s @param {any} o */
  82: (s, o) => { W3.mapSetEffScroll(s.world3, i16(o[0], o[1]), i16(o[2], o[3]), mapFxByte(o, 4)); },
  /** @param {any} s @param {any} o */
  84: (s, o) => { W3.mapSetEffShake(s.world3, u8(o[0])); s.game.shake = { count: u8(o[0]) }; },
  /** @param {any} s @param {any} o */
  85: (s, o) => { W3.mapSetEffShakeMove(s.world3, u8(o[0]), u8(o[1])); },
  /** @param {any} s @param {any} o */
  86: (s, o) => { W3.mapSetToneAlpha(s.world3, mapFxByte(o, 0) === 1 ? 1 : 0, i32(o[1], o[2], o[3], o[4]), mapFxByte(o, 5), mapFxByte(o, 7), mapFxByte(o, 6)); },
});

/* Declarative opcode dispatch for execute(): op -> handler(session, op, operands, diag, entry).
 * Ops 93..106 fall through to _executeSwitch in execute() itself. */
const ROP3_OPCODE_HANDLERS = Object.freeze({
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  0: (s, op, o, d) => s._opFocus(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  1: (s, op, o, d) => s._opMovePos(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  2: (s, op, o, d) => s._opMovePos(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  3: (s, op, o, d) => s._opMovePos(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  4: (s, op, o, d) => s._opMovePos(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  5: (s, op, o, d) => s._opZoomOut(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  6: (s, op, o, d) => s._opFlashLight(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  7: (s, op, o, d) => s._opFlashZoom(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  8: (s, op, o, d) => s._opMovePos(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  9: (s, op, o, d) => s._opMovePos(op, o, d),
  /** @param {any} s @param {any} op @param {any} o */
  10: (s, op, o) => s._roP3SetCursorType(op, o),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  11: (s, op, o, d) => s._opMoveCenter(op, o, d),
  /** @param {any} s @param {any} op @param {any} o */
  12: (s, op, o) => s._roP3SetCursorType(op, o),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  13: (s, op, o, d) => s._opFrameDelay(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  14: (s, op, o, d) => s._opFreeAllSpr(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  15: (s, op, o, d) => s._opChangeMotSpr(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  16: (s, op, o, d) => s._opLoadEvtSpr(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  17: (s, op, o, d) => s._opLoadEvtSprTwice(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  18: (s, op, o, d) => s._opGameOver(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  19: (s, op, o, d) => s._opHeroChar(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  20: (s, op, o, d) => s._opEffDrawOn(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  21: (s, op, o, d) => s._opEffDrawOff(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  22: (s, op, o, d) => s._opMiniMapOn(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  23: (s, op, o, d) => s._opMinigameReq(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  24: (s, op, o, d) => s._opDeferredEvent(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  25: (s, op, o, d) => s._opNoSave(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  26: (s, op, o, d) => s._opPassCharSet(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  27: (s, op, o, d) => s._opPassCharClear(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  28: (s, op, o, d) => s._opLeaveToScene(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  29: (s, op, o, d) => s._opSeeTime(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  30: (s, op, o, d) => s._opStaffRoll(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  31: (s, op, o, d) => s._opTimerOn(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  32: (s, op, o, d) => s._opTimerPlus(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  33: (s, op, o, d) => s._opRTimer(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  34: (s, op, o, d) => s._opTimerAlarm(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  35: (s, op, o, d) => s._opEvtWrapTime(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  36: (s, op, o, d) => s._opItemScriptRemove(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  37: (s, op, o, d) => s._opAcquireItem(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  38: (s, op, o, d) => s._opInsertItem(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  39: (s, op, o, d) => s._opObjMotion(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  40: (s, op, o, d) => s._executeDoorStateOp(o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  41: (s, op, o, d) => s._opDoorExist(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  42: (s, op, o, d) => s._opObjMove(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  43: (s, op, o, d) => s._opObjShow(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  44: (s, op, o, d) => s._executeBattle(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  45: (s, op, o, d) => s._executeBattle(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  46: (s, op, o, d) => s._executeBattle(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  47: (s, op, o, d) => s._executeBattle(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  48: (s, op, o, d) => s._executeText(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  49: (s, op, o, d) => s._executeText(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  50: (s, op, o, d) => s._executeText(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  51: (s, op, o, d) => s._opReleaseFaceData(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  52: (s, op, o, d) => s._executeText(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  53: (s, op, o, d) => s._executeText(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  54: (s, op, o, d) => s._executeText(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  55: (s, op, o, d) => s._executeText(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  56: (s, op, o, d) => s._executeText(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  57: (s, op, o, d) => s._executeText(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  58: (s, op, o, d) => s._opInitTextBox(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  59: (s, op, o, d) => s._executeText(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  60: (s, op, o, d) => s._executeText(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  61: (s, op, o, d) => s._opDeferredMap(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  62: (s, op, o, d) => s._opTitleBanner(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  63: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  64: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  65: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  66: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  67: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  68: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  69: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  70: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  71: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  72: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  73: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  74: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  75: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  76: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  77: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  78: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  79: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  80: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  81: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  82: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  83: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  84: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  85: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  86: (s, op, o, d) => s._executeScreenEffect(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d @param {any} e */
  87: (s, op, o, d, e) => s._executeSelect(op, o, e, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d @param {any} e */
  88: (s, op, o, d, e) => s._executeSelect(op, o, e, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d @param {any} e */
  89: (s, op, o, d, e) => s._executeSelect(op, o, e, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d @param {any} e */
  90: (s, op, o, d, e) => s._executeSelect(op, o, e, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  91: (s, op, o, d) => s._opPlayBg(op, o, d),
  /** @param {any} s @param {any} op @param {any} o @param {any} d */
  92: (s, op, o, d) => s._opPlayEff(op, o, d),
});

export class RoP3GameSession {
  /** @this {any} @param {any} options */
  constructor(options = {}) {
    this.core = createRoP3Core(this, options);
    this.resetTransient();
    if (!this.gamePack || this.gamePack.id !== 3) {
      throw new TypeError('RoP3GameSession: requires the RoP3 pack (gamePack.id === 3)');
    }
    // [rop3-parity-faces] _eventManager +0xbf..+0xd0 / +0xd8 / +0x40c face
    // slots (src/render/rop3/faces.js). +0xd8 is kept CX-relative (cx 0): the
    // painter adds the live lcd CX.
    this.faces3 = createRoP3FaceState();
    this.gameTimeMs = 0;
    this.gameFrameCount = 0;
    this.eventCleanupState = 0xff;
    this._rop3Loader = null; // LoadFrame_setLoadWhat(4) request awaiting its loader frame
    this.scriptGeometry = ROP3_GEOMETRY;
    // 30 endings, 4-byte LSB bank (d/DI_05 30 rows, guard id <= 0x1d).
    this.endingLayout = { bankBytes: 4, maxId: 29 };
    this.profile = createProfile(options.profile ?? {}, this.endingLayout);
    // d/DI_05 section column (content.json endings[].section) injected by the
    // host — the ONLY way the op18/op95 cascade becomes data-driven exactly
    // like native ItemData_getEndSection. Absent => cascade skipped, never
    // silently invented.
    this.endSections = options.endSections ?? null;
    // Host-supplied catalog limits for the parse-time operand-domain guard
    // ({ itemCount, poCount }); without them those two domain kinds are
    // SKIPPED (never a silent pass).
    this.condDomainLimits = options.domains ?? null;
    extendRoP3State(this.game);
    this.game.heroChar = 0;   // _iCurPlayerIdx := 0 after new game
    this.game.useDataChar = 0; // _useData+3 mirrors the hero (initUseData)
    // [P3-C46] op59's VM-held automatic textbox — the EventMgr text id [em+0x86]
    // while no dialogue wait owns it: { textId, rawText, mode: 2, opcode: 59 } | null.
    this.autoText = null;
    this._rop3Stage = null;   // op23/24 next-frame stages
    // EventMgr_Render's tickEvent result for THIS frame: an op24 chain whose
    // [em+0x74] battle-text byte is 0 makes tickEvent return 0, and Render
    // returns at @0x4c02c/@0x4c248 before ANY draw (map, text, effects,
    // mosaic). The host reads `lastFrameNoDraw` after tick() to keep the
    // previously presented canvas for that one guest frame.
    this._eventTickNoDraw = false;
    this.lastFrameNoDraw = false;
    // [P3-C05] _eventManager +0x470/+0x500/+0x501: the two effect-sprite slots
    // (state3 createRoP3EvtSpr), this frame's drawEffSprite draw list (boot
    // replays it; null = Render drew no EvtSpr pass) and a tick() counter that
    // tells boot whether a paint had a VM frame before it (held frames).
    this.evtSpr = createRoP3EvtSpr();
    this.evtSprFrame = null;
    this._tickSeq = 0;
    this._skipDrain = false;
    this._dialogueRetirePending = false;
    // [P3-C06] _eventManager +0x5f8, the offscreen mode byte (0 off, 1 blur
    // EventMgr_setBlur @0x42808, 2 grey EventMgr_setGrayScale @0x42748), and the
    // capture its on-arm took: { seq, kind, frame } = the Map_drawMap(0) op list
    // boot paints and post-processes ONCE (null while off). Session RAM, never
    // serialized (saves happen at idle; every map load clears it).
    this.offscreenMode = 0;
    this.offscreenLoad = null;
    this._offscreenSeq = 0;
    this.seeTimeFrame = null; // [P3-C07] this frame's drawEvtEffSeeTime bytes (null = no clock drawn)
    // [P3-C10] the cond-18 par objects of the current map, index = g.parObjs index:
    // { x, y, po, spr, config, definition, container, set (_cParSetID @0xbea5c),
    // frame (the _cSprPar @0xbe904 cell's +0x40 byte) } (particle3 parObjMake). Map RAM,
    // never serialized (the entry chunk rebuilds it). `_parFirstDraw` = GameFrame +4
    // (GameFrame_SetFirstDraw @0x50338, consumed @0x51ec0-@0x51f1c).
    this._parSets = [];
    this._parFirstDraw = false;
    // MainFrame_setTouchPoint @0x6e0f4 pending world point (one slot; X==0 is
    // replaceable, X>0 refuses the replacement) and the last consumed point.
    // stuOnEvent @0x8fc5c act latch ([stu+0x10], initTouchPoint/stuInitActCode @0x8fe18 sets -1).
    this._world3PendingTouch = null;
    this._world3PendingAct = -1;
    this.world3LastTouch = null;
    // [P3-C08] _eventManager +0x452 (u8 latch) / +0x454 (s16 alpha) / +0x456 (s8 effect):
    // the Map_EffdrawMap latch of ops 20/21. Process RAM: EventMgr_initGlobal's memset
    // (@0x4c4f8, 0x648 B) zeroes it once; no map release, initValue, initTemp or new-game
    // path writes these bytes (writers: op20 @0x4b25c/@0x4b280/@0x4b284/@0x4b45c/@0x4b464,
    // op21 @0x4b240). Never serialized. `world3EffFrame` = this frame's Map_EffdrawMap op
    // list (null = not drawn this frame).
    this.effDraw = { on: 0, alpha: 0, effect: 0 };
    this.world3EffFrame = null;
    // Event-effect / map-effect ramp park (tickMovie @0x49d7c classes (b)/(h)):
    // the opcode that yielded and the remaining native frames.
    this.screenFx = { kind: 0, frames: 0 };
    // [p3-G1] The live Map screen-effect cell mirror (fx-visuals-never-painted)
    // and the per-frame ramp that `Map_procCamera @0x768f8` advances. The
    // renderer reads `snapshot().mapFx`; both reset on enterMap (RAM, never
    // persisted). `rng` drives MiniGame_Ana_CreateNumber @0x7a194.
    this.rng = typeof options.rng === 'function' ? options.rng : defaultRoP3Rng();
    this.evtFx = EVF.createEvtFx(); // _eventManager +0x5a0..+0x5cf (tone / mosaic)
    // EventMgr's resource layers ([em+0x506]/[em+0x508]/[em+0x548] the focus
    // line, [em+0x54c..+0x5ae] the gradation, [em+0x5f9..+0x646] the event
    // particle effect). EventMgr_initGlobal's memset starts them cleared and
    // EventMgr_releaseRes frees them on every map load; never serialized.
    this.evtLayers = EVT3.createEvtLayers3();
    // [rop3-parity-room] the native `_iIDCamera` / `_iIDCursor` blocks + the
    // `_iCameraState` global (src/game/rop3/world3.js, Unicorn-verified).
    this.world3 = W3.createRoP3World({ env: this._world3Env() });
    this.patchPolicy = options.policy ?? null;
    if (this.patchPolicy) this.world3.policy = this.patchPolicy;
    if (this.evtFx) this.evtFx.policy = this.patchPolicy ?? null;
    this._curTypeMirror = 0; // [P3-C11] last reconciled cursor TYPE (fresh block is type 0)
    this.world3Hooks = options.world3Hooks ?? {};
    this.closeUpLoad = null; // [P3-C22] the live _imgCloseUp load (EventMgr_loadCloseImage @0x4a4ac): { seq, image, frame }
    // [P3-C23] GameFrame situation banner twin: _isSituOn @0xbcbbc (GOT+0x7a0;
    // set to 0 at process start by GameFrame_initGlobal @0x52048 and written by
    // every setSituDraw @0x5036c, so each setSituDraw(0) clears it; never reset
    // at new game) and the GameFrame bytes [gf+7] mode (0 hidden / 1 sliding /
    // 2 parked) / [gf+8] slide count (gf = mainFrame+8 @0x4fc84; mainFrame
    // @0xbf1b0 is .bss, so a fresh process is 0/0/0). Process RAM: never
    // serialized and NOT reset by resetRoP3Run — every Map_loadMap re-derives
    // it (checkSituSwOn @0x771c0).
    this.gameFrameSitu = { on: 0, mode: 0, count: 0 };
    this._situLoadFrame = false; // a map load completed since the last tick head (situView)
    this._situMidDrawFrame = false; // a GameFrame_Render Map_drawMap(1) dispatched an event mid-draw (@0x51e0c -> @0x51e14)
    this.srcTraceSink = null;
    this._rebuildSrc();
  }

  /** Guard part B: rebuild the address-tagged accessor (state object identity
   *  changes on startNewGame/checkpoint installs). 
 * @this {any}
 */
  _rebuildSrc() {
    const bindings = createOperandBindings(this.game, this.profile, {
      /** @param {any} i */
      doorSlot: (i) => this.doorSlot(i, { opcode: 'cond16' }),
    });
    this.src = new OperandSource(bindings, { record: true });
    if (this.srcTraceSink) this.src.startTrace(this.srcTraceSink);
    return this.src;
  }

  /** @this {any} */
  startCondTrace() {
    this.srcTraceSink = [];
    this.src.startTrace(this.srcTraceSink);
    return this.srcTraceSink;
  }

  /** @this {any} */
  stopCondTrace() {
    const sink = this.src.stopTrace();
    this.srcTraceSink = null;
    return sink;
  }

  /* An OK on an item-get notice: Item_checkGetItemList @0x69d2c opens the
   *  next queued merge/disassembly result (items3 openItemNotices) instead
   *  of closing; the last one closes as before. */
  /** @this {any} */
  dismissPopup() {
    const next = Array.isArray(this.roP3ItemNotices) && this.wait === 'popup' && !this.skipping ? this.roP3ItemNotices.shift() : undefined;
    if (Number.isInteger(next)) {
      this._openRoP3Popup(0, { itemId: next }, { arg: 0 });
      return this.snapshot();
    }
    this.roP3ItemNotices = [];
    this.throwIfBlocked();
    if (this.skipping) return this.snapshot();
    if (this.wait !== 'popup') {
      throw new Error(`dismissPopup: not waiting for popup (wait=${this.wait})`);
    }
    if (this.popup === null) return this.snapshot(); // already acknowledged this frame
    // EventMgr_KeyPressed @0x497c4-@0x497fc only runs EventMgr_closeEvtPopup
    // @0x419ec-@0x419f4: the descriptor fields become -1, so
    // EventMgr_isNtPopup @0x41a14 is already false. The SCRIPT token/queue is
    // retained and tickMovie @0x49ff8-@0x4a000 ends the event on the NEXT
    // EventMgr_Render frame, where the interpreter pumps. Never pump here:
    // that ran the next op (acquire/sound/next popup) inside the
    // acknowledgement, before any frame.
    this.popup = null;
    this.wait = null;
    this._popupAckedSeq = this._tickSeq | 0;
    this._popupRetirePending = true;
    return this.snapshot();
  }

  /* The EventMgr frame after a notice OK: tickMovie @0x49ff8-@0x4a000 sees
   *  the closed descriptor and ends the event; the interpreter pump belongs to
   *  THIS frame. Host pumps call it at the frame head (never inside the key
   *  event); a direct VM tick runs it from _tickRoP3Core. */
  /** @this {any} */
  retireAckedPopup() {
    if (this._popupRetirePending !== true) return false;
    this._popupRetirePending = false;
    if (this.wait !== null) return false; // a new wait claimed the frame
    this.pump();
    return true;
  }

  /* True when a notice OK acknowledged the popup during the current logical
   *  frame (EventMgr_KeyPressed @0x497c4 has no interpreter tick). */
  /** @this {any} */
  popupAckedThisFrame() {
    return (this._popupAckedSeq | 0) === (this._tickSeq | 0);
  }

  /** A new host slice is the next EventMgr logical frame.  @this {any} */
  clearPopupAckFrame() {
    this._popupAckedSeq = -1;
  }

  /* QuickSave_KeyPressed @0x530a8-@0x530b0 sets [em+0x503] := 4 and calls
   *  EventMgr_OnMsgEvent @0x41f54. The next EventMgr_Render @0x4bfe4 ticks the
   *  script (@0x4c024), detects +0x503 != 0xff (@0x4c040), and branches to
   *  drawGameOver @0x4c270 -> @0x442a8, which fills the complete 240x400 LCD
   *  black, resets state to 0xff via freeGameOver @0x43568, and skips dialogue/room paint. */
  /** @this {any} @param {any} state */
  onMsgEvent(state = 4) {
    this.eventCleanupState = state & 0xff;
    this.pauseRoP3Timers(true);
    this._world3PendingTouch = null;
    this._world3PendingAct = -1;
  }

  /* EventMgr_initTextBox @0x48b8c zeroes the global MainFrame counter every
   *  time it runs (@0x48bd4 `bl MainFrame_Get`, @0x48bdc `str 0,[r0]`). Its
   *  seven call sites (xref): keyPressedInTextBox 0x48c84, movieSkip 0x49b78,
   *  initNewTemp 0x49c70, initTemp 0x49c8c, tickMovie 0x49f6c, initValue
   *  0x4a990 (map load) and op58 0x4afb0. drawSelect @0x493f8-@0x49420 reads
   *  that same word for the close-fade parity, so every port path modelling a
   *  native initTextBox runs this reset. */
  /** @this {any} */
  _initTextBoxClock() {
    this._mainFrameCount = 0;
  }

  /* Event end: EventMgr_initTemp @0x49cc8 / EventMgr_tick @0x4bdd8 also run
   *  EventMgr_releaseFaceAll @0x43618 ([rop3-parity-faces]). `idleDrain` is an
   *  ALREADY-IDLE tick (vm.js pump's flag): no event ended, so natively no
   *  EventMgr_initTemp/initTextBox runs — in particular MainFrame_Process's
   *  counter is NOT zeroed (Map_drawBgi @0x72fe4 keeps walking it). */
  /** @this {any} @param {any} idleDrain */
  endEventToIdle(idleDrain = false) {
    this.core.endEventToIdle();
    if (idleDrain === true) return;
    if (this.faces3) rop3FaceReleaseAll(this.faces3);
    // initTemp @0x49c8c -> initTextBox: the MainFrame counter restarts (boot's evt clock)
    this.textBoxInitSeq = (this.textBoxInitSeq | 0) + 1;
    this._initTextBoxClock(); // initTextBox @0x49c8c -> MainFrame_Get()[0] := 0 @0x48bdc
    // [P3-C45] initTemp @0x49cac strb -1,[em+8]: no op23/op24 latch outlives the event.
    this._rop3Stage = null;
    this.autoText = null; // initTemp @0x49c8c
  }

  // ---- map lifecycle (RoP3 framing: scene-keyed maps; empty banks load
  //      without an entry dispatch, checkEvent's bounds rule rejects id 0) ----

  /** @this {any} @param {any} mapId */
  enterMap(mapId) {
    const map = this.mapsById.get(mapId);
    this.autoText = null; // Map_loadMap -> setEventData @0x4c4a0 -> initValue tail initTextBox @0x4a990
    this._initTextBoxClock(); // initTextBox @0x4a990 -> MainFrame_Get()[0] := 0
    extendRoP3State(this.game);
    this._stampMiniMapIdx(map); // [P3-C31] Map_loadMap @0x77140 -> Map_eventSceneInfo, before any entry event
    // Loader-frame object re-init (Objects_loadObject rebuilds every sprite
    // descriptor from the room core): the kind-3 collision action byte
    // ([record+0x17], written by Objects_setMotion @0x836ec) is RAM, NOT a
    // saved bank (only the kind-1 _switchTopObjMot bank ships in dg_u) — so a
    // new map starts every sprite at loader action 0.
    this.game.spriteMotions = {};
    this.screenFx = { kind: 0, frames: 0 };
    // [rop3-parity-room] EventMgr_initValue @0x4a940 (Map_loadMap ->
    // setEventData) clears ONLY the pTone/sTone on bytes (+0x5af @0x4a984,
    // +0x5bd @0x4a964); the ramp/mosaic cells carry. The Map_* camera cells
    // are world3 (fresh calloc in Map_loadMap; the _iCameraState global
    // carries across, see _world3LoadMap).
    if (!this.evtFx) this.evtFx = EVF.createEvtFx();
    EVF.evtFxInitValue(this.evtFx);
    // [rop3-parity-vm] Map_loadMap -> EventMgr_setEventData -> initValue ->
    // releaseRes @0x4a910 -> freeEvtEffSeeTime: the see-time clock is off.
    if (this.game.seeTime) this.game.seeTime.state = 0xff;
    // [P3-C05] every map load frees the slots: LoadFrame_Process @0x6d974 ->
    // GameFrame_changeFreeRes -> Map_releaseMap @0x77240 -> EventMgr_releaseRes
    // -> freeAllSpr @0x4a904, then Map_loadMap -> setEventData @0x771a8 ->
    // initValue zeroes the count (@0x4a97c). The stale slot bytes stay.
    rop3FreeAllEvtSpr(this.evtSpr);
    this.evtSpr.count = 0;
    this.evtSprFrame = null;
    // [P3-C06] the same EventMgr_releaseRes @0x4a8f0 opens with freeOffscreen
    // (bl @0x4a8f4: [em+0x5f8] := 0 @0x42738, DM_releaseOffScreenBuffer @0x4273c).
    this.offscreenMode = 0;
    this.offscreenLoad = null;
    this.seeTimeFrame = null; // [P3-C07] releaseRes -> freeEvtEffSeeTime @0x4a910 (state 0xff above)
    // [S03-06] EventMgr_releaseRes @0x4a8f0 also frees the op-74/75/78
    // resource layers (freeGradation @0x4a908, freeFocusLine @0x4a90c,
    // freeParEff @0x4a914): every map load drops the latch and the cell.
    EVT3.evtReleaseLayers3(this.evtLayers);
    // [P3-C10] Map_releaseMap @0x77234 -> Objects_releaseObjects -> Objects_releasePar
    // @0x84bac (ParticleClose, SP_releaseSpResS) for every par of the old map;
    // GameFrame_changeLoadRes @0x50d68 -> GameFrame_InitValue -> b SetFirstDraw @0x5068c.
    this._parSets = [];
    this._parFirstDraw = true;
    this.world3EffFrame = null; // [P3-C08] the op list only: the +0x452 latch survives a map load (releaseRes never writes it)
    this._world3LoadMap(map);
    // Map_loadMap -> EventMgr_setEventData -> initValue @0x4a990 tail-calls
    // EventMgr_initTextBox @0x48b8c, which zeroes MAINFRAME[0] (@0x48bdc); the
    // reset at the top of this method models that same site.
    // [P3-C23] Map_loadMap @0x771c0: GameData_checkSituSwOn re-derives the
    // banner from the NEW room's each-situ bit, before any entry event can run
    // op105; the frame that finishes this load renders GameFrame (situView).
    if (map) this._situCheckSwOn(map, mapId);
    this._situLoadFrame = true;
    this._situMidDrawFrame = false;
    this._rebuildSrc();
    if (map) {
      // GameData_initUseData @0x4f678 at every loader frame: id/mode := -1,
      // actor re-homes on the hero.
      this.game.useData = [-1, -1];
      this.game.useDataChar = Number.isInteger(this.game.heroChar) ? this.game.heroChar : 0;
      this._syncCursorTypeFromWorld(true); // [P3-C11] Cursor_initValue @0x37200 re-homed the live TYPE (setCursorMot(0,0,0) @0x37278); the world owns it at map load — a stale game mirror must never re-arm TYPE=1 with ITEM cleared [SB-04 mfix A-02]
      this.game.pendingMap = null;
      this.game.parObjs = [];
      if (!Number.isInteger(this.game.titleBannerStep)) this.game.titleBannerStep = -1;
      const entryCount = map?.conditions?.count ?? map?.conditions?.chunks?.length ?? 0;
      if (entryCount === 0) {
        // Zero-count bank: checkEvent's bounds rule rejects chunk 0, so the
        // base's hard "missing entry chunk" halt must not fire — perform the
        // base's RELEASE reset (edgeMap/doors/zones/camera/transients) with
        // NO entry dispatch and no pump.
        const empty = this._enterEmptyScene(map, mapId);
        this._replayDoorBanks(); this._replayZoneParBanks(); // [SB-17 U-Z1] (no zones/pars: a no-op, native order)
        // [P3-C23] onMsgMapEvent's checkAndDoEvent(-1,0) returned 0 (no entry
        // event) -> EventMgr_onMsgMapLoaded tail-calls SetElementFunc @0x4c480.
        this.situReenter();
        // [P3-S21-07] GameFrame_SetElementFunc @0x503b8 is the sole caller of
        // MyTimer_setFrameRateDefault @0x7e914 (@0x503b8-@0x503bc): the load
        // frame that entered with NO event owns the GameFrame and applies the
        // configured default period. An entry event keeps the 20 fps menu timer.
        this._elementEnterSeq = (this._elementEnterSeq | 0) + 1;
        return empty;
      }
    }
    const snap = this.core.enterMap(mapId);
    // game.doors was just rebuilt from the map data; re-apply the persisted dg_u
    // switch banks so a script-opened door stays open / a hidden object stays
    // hidden across a re-entry (obj-door-banks-never-written).
    this._replayDoorBanks();
    this._replayZoneParBanks(); // [SB-17 U-Z1] onMsgMapEvent @0x4c450/@0x4c454, after the entry checkAndDoEvent
    return snap;
  }

  /* [P3-C31] Map_eventSceneInfo @0x722c0, its SCR[5] half. Map_loadMap calls it
   *  @0x77140, before EventMgr_setEventData @0x771a8, the dg_u bank replays
   *  @0x771ac-@0x771bc and checkSituSwOn @0x771c0, so the byte is in place before
   *  any entry event: `ldr r1,[pc,#0x28]` @0x722fc (GOT+0x834, literal @0x7232c)
   *  -> `ldrb r1,[r0,#5]` @0x72304 -> `strb r1,[r3]` @0x72308 into _iMiniMapIdx
   *  @0xbe365. The RAW byte: 255 is the signed -1 the readers see. A VM map
   *  without the SCR header (synthetic test maps) has no byte to stamp: the
   *  cell is left as it was, nothing is invented. */
  /** @this {any} @param {any} map */
  _stampMiniMapIdx(map) {
    const b5 = map?.header?.b5;
    if (Number.isInteger(b5)) this.game.miniMapIdx = b5 & 0xff;
  }

  /** [rop3-parity-room] The callees world3.js reaches outside the camera and
   *  cursor blocks. Host-owned ones (sprite frame counts, the OK/edge
   *  dispatch, the key clock) come through `this.world3Hooks`. 
 * @this {any}
 */
  _world3Env() {
    /** @param {any} name @param {any} fallback */
    const hook = (name, fallback) => /** @param {...any} a */ (...a) => {
      const fn = this.world3Hooks?.[name];
      return typeof fn === 'function' ? fn(...a) : fallback(...a);
    };
    return {
      skip: () => this.skipping === true, // _eventManager+0x17
      /** @param {any} lo @param {any} hi */
      rand: (lo, hi) => this.rng(lo, hi), // UM_Rand @0x8f698
      /** @param {any} dir */
      canMoveMap: (dir) => { // EventMgr_canMoveMap @0x41bc0: s8 edgeMap[dir] > 0
        const raw = this.game.edgeMap?.[dir];
        return Number.isInteger(raw) && s8(raw & 0xff) > 0;
      },
      objects: hook('objects', () => this._world3Objects()),
      // EventMgr_curScrCheck @0x49cd4 returns at once while a script token
      // is live ([em+0x34] != 0 @0x49cec) — every call that can reach it
      // while the script still runs (Map_setEvtSmoothCamera @0x749e8, the
      // procCamera +0x7a terminals @0x76ccc/@0x76e90). Its only effective
      // arm, the finished-script camera landing (procMovingCamera
      // @0x76680/@0x766b4 -> initTemp + _mapToLoad tail), is the postDrain
      // cameraTail hold released on the same frame (+0x7a == 0).
      curScrCheck: hook('curScrCheck', () => {}),
      // Map_loadBgi/Fgi GM_LoadImage sizes (the host knows the staged art),
      // the fgi sprite cell count, and the MainFrame counter the bgi/fgi
      // ribbons walk on (even frames, @0x72fe4 / @0x73a94).
      loadImage: hook('loadImage', () => null),
      loadFgiSprite: hook('loadFgiSprite', () => {}),
      fgiMaxFrame: hook('fgiMaxFrame', () => 0),
      frameCount: () => this._mainFrameCount | 0,
      /** @param {any} pct */
      change255Alpha: (pct) => Math.trunc((W3.rop3S16(pct) * 255) / 100) & 0xff, // DM_change255Alpha @0x3a074 (smulbb)
      // EventMgr_OnEventMsgOkKey @0x4beb8 / EventMgr_onMsgMoveEdge @0x4be64
      // fire inside Map_drawMap's Cursor_drawCursor (GameFrame_Render) and
      // tail into EventMgr_checkAndDoEvent @0x4be10, which runs checkEvent
      // AND the event's FIRST tickEvent right there (@0x4be3c), switching
      // the element (EventMgr_OnMsgEvent @0x4be50) only if it keeps running.
      // So the script runs mid-draw, before the rest of Map_drawMap (the
      // particle ParticleOnIdle @0x763cc follows the cursor @0x7633c).
      /** @param {any} id */
      okKey: (id) => { this._world3Pending = { kind: 'ok', id: id & 0xff }; this._world3DispatchInDraw(); },
      /** @param {any} dir */
      moveEdge: (dir) => { this._world3Pending = { kind: 'edge', dir: dir & 0xff }; this._world3DispatchInDraw(); },
      timerPause: () => this.pauseRoP3Timers(true),
      // Cursor_pressOkKey @0x35be8 ParticleGenerate(_pSetIDCursor, x, y,
      // Cursor_drawParticle, 0) / Map_drawMap @0x763cc ParticleOnIdle.
      /** @param {any} x @param {any} y */
      particle: (x, y) => { const set = this._cursorParticles(); if (set) PAR.particleGenerate(this._particleEnv(null), set, x, y, 0); },
      /** @param {any} push */
      particleIdle: (push) => { const set = this._cursorParticles(); if (set) PAR.particleOnIdle(this._particleEnv(push), set); },
      // [P3-C10] Objects_drawObject's kind-5 arm for par i (Map_drawMap @0x75858/@0x758b0,
      // Map_EffdrawMap @0x751c0): the show gate, ParticleOnIdle, the draws, the regenerate.
      /** @param {any} i @param {any} x @param {any} y @param {any} effect @param {any} push @param {any} opts */
      parObject: (i, x, y, effect, push, opts) => this._drawParObj(i, x, y, effect, push, opts),
      miscFxEnabled: () => ((typeof this.world3Hooks?.drawOptions === 'function' ? this.world3Hooks.drawOptions() : {})?.parObjects ?? 1) !== 0,
      itemCount: hook('itemCount', () => (Array.isArray(this.game.itemSlots) ? this.game.itemSlots.length : 0)),
      changeUseItem: hook('changeUseItem', /** @param {any} id */ (id) => { changeUseItemRoP3(this.game, id); this._syncCursorTypeFromWorld(); }),
      initUseChar: hook('initUseChar', () => this._initUseChar()),
      now: hook('now', () => 0),
      scrollMaxFrame: hook('scrollMaxFrame', () => 0),
      cursorMaxFrame: hook('cursorMaxFrame', () => 0),
      vibrate: hook('vibrate', () => {}),
      coverImgH: hook('coverImgH', () => 0), // SP_getResSImgH(s/SPR_COVER)
      coverDrawn: hook('coverDrawn', /** @param {any} a @param {any} f */ (a, f) => f), // SP_drawSprite clamp (s/SPR_COVER)
      scrollDrawn: hook('scrollDrawn', /** @param {any} a @param {any} f */ (a, f) => f), // SP_drawSprite clamp (s/SPR_SCROLL)
      loadPinLight: () => {}, freePinLight: () => {}, loadSpr: () => {}, releaseSpr: () => {},
    };
  }

  /* [P3-C11] GameData_initUseChar @0x4c52c: useData+3 := hero. Item untouched. */
  /** @this {any} */
  _initUseChar() {
    const g = this.game;
    g.useDataChar = Number.isInteger(g.heroChar) ? g.heroChar : 0;
    return g.useDataChar;
  }

  /** [P3-C11] world3.cur is the single cursor owner; game.cursorType is its mirror for cond-1/12.
   *  Reconcile by last-writer: a live-block move (foot/item arm) adopts into the
   *  mirror; a direct mirror write (legacy seams/tests) adopts into the block. 
 * @param {any} forceWorld
 * @this {any}
 */
  _syncCursorTypeFromWorld(forceWorld = false) {
    if (!this.world3) return this.game.cursorType;
    const w = this.world3.cur[W3.CUR.TYPE] & 0xff;
    const gval = (Number.isInteger(this.game.cursorType) ? this.game.cursorType : 0) & 0xff;
    const mirror = this._curTypeMirror;
    if (!forceWorld && mirror !== undefined && gval !== mirror && w === mirror) {
      this.world3.cur[W3.CUR.TYPE] = gval; // external mirror write wins this once
      this._curTypeMirror = gval;
      return gval;
    }
    this.game.cursorType = w;
    this._curTypeMirror = w;
    return w;
  }

  // ---- [P3-C23] the situation banner (GameFrame [gf+7]/[gf+8] + _isSituOn) ----

  /* GameFrame_setSituDraw @0x5034c: `strb on,[_isSituOn]` @0x5036c; on == 0
   *  -> [7]=0, [8]=9 (@0x50374-@0x5037c); else [8]=9 ONLY when [7] != 0
   *  (@0x50384-@0x50390 — arming a hidden banner keeps its count), [7]=1. */
  /** @this {any} @param {any} on */
  _situSetDraw(on) {
    const s = this.gameFrameSitu;
    s.on = on & 0xff;
    if (s.on === 0) { s.mode = 0; s.count = 9; return; }
    if (s.mode !== 0) s.count = 9;
    s.mode = 1;
  }

  /* GameFrame_checkSitu @0x50690 — one GameFrame_Process frame (@0x51eb4 /
   *  touch @0x51edc, right after KeyProc + checkUITime): mode 1 parks at count
   *  0, else decrements and parks on reaching 0 (@0x506b4-@0x506e4). Mode 2's
   *  [gf+0x69] counter (@0x506f4-@0x50708) has no reader (its only other
   *  writer is checkUITime @0x50500): not twinned. */
  /** @this {any} */
  _situCheck() {
    const s = this.gameFrameSitu;
    if (s.mode !== 1) return;
    if (s.count !== 0) s.count = (s.count - 1) & 0xff;
    if (s.count === 0) s.mode = 2;
  }

  /* [U1] Map_getMapFileIdx @0x72620 for the LOADED scene: the room byte
   *  Map_eventSceneInfo stores at map+4 (@0x722c8/@0x722e0), folded by
   *  rop3MapGetMapFileIdx. Every per-room dg_u bank accessor indexes by it — the
   *  seven setObjScript writers (@0x457f0..@0x45a14) and the Map_loadMap replays
   *  (@0x771ac-@0x771bc) — never by the scene id. */
  /** @this {any} */
  _mapFileIdx() {
    return this._situFileIdx(this.mapsById.get(this.mapId), this.mapId);
  }

  /** Map_getMapFileIdx for `map`: the ROOM byte (scene-keyed VM maps carry
   *  roomId = SCR[3]; a synthetic test map without one falls back to its id). 
 * @param {any} map
 * @param {any} mapId
 * @this {any}
 */
  _situFileIdx(map, mapId) {
    const room = Number.isInteger(map?.roomId) ? map.roomId
      : (Number.isInteger(map?.header?.room) ? map.header.room : mapId);
    return rop3MapGetMapFileIdx(room);
  }

  /* GameData_checkSituSwOn @0x4f43c (Map_loadMap @0x771c0):
   *  setSituDraw(getEachSituSwitch(Map_getMapFileIdx())). */
  /** @this {any} @param {any} map @param {any} mapId */
  _situCheckSwOn(map, mapId) {
    const f = this._situFileIdx(map, mapId);
    this._situSetDraw(f < 0 ? 0 : bankGet1(this.game.eachMapSituBytes, f));
  }

  /* GameData_setEachSituSwitch @0x4f374(idx, on): idx > 0x36 returns before
   *  the bank AND the banner (@0x4f378/@0x4f388); else setBitSwitch(
   *  _switchEachMapSitu, idx, on & 0xff) @0x4f3a0 and the tail
   *  setSituDraw(on == 1 ? 1 : 0) @0x4f3a4-@0x4f3c0. idx < 0 only happens
   *  when !_bInGame (@0x72638), which op105 can never reach. */
  /** @this {any} @param {any} idx @param {any} on */
  _situSetEachSwitch(idx, on) {
    if (idx < 0 || idx > 0x36) return;
    bankSet1(this.game.eachMapSituBytes, idx, on === 1 ? 1 : 0);
    this._situSetDraw(on === 1 ? 1 : 0);
  }

  /* GameFrame_SetElementFunc @0x503c8-@0x503f0 / @0x50484-@0x50488: while
   *  _isSituOn the GameFrame element's return restarts the slide. VM callers:
   *  postDrain (tickEvent @0x4bf60/@0x4bfc8/@0x4bfd0, curScrCheck @0x49d34)
   *  and the empty-scene load (onMsgMapLoaded @0x4c480). Host callers:
   *  rop3GameFrameSetElement (GameMenu_Close @0x56740, QuickMenu_Close
   *  @0x87ee4 + the bag's SetElementFunc traces) and the notebook-leaf close
   *  (MiniMap @0x86d28 / MissionMenu @0x87154). */
  /** @this {any} */
  situReenter() {
    // GameFrame_SetElementFunc @0x503d8-@0x503e8 writes -9999 into the
    // GameFrame key latch (_iKeyCode, `mvn r3,#0x2700; sub r3,#0xe`) BEFORE
    // the element returns: a HUD key or direction latched during an event/press
    // animation cannot survive into the next room frame. An empty-space OK that
    // ends without an owner change never runs SetElementFunc, so its buffered
    // key stays (the @0x50f20 retain).
    this._world3Key = null;
    this._parFirstDraw = true; // [P3-C10] SetElementFunc @0x503b0 -> GameFrame_SetFirstDraw ([gf+4] := 1 @0x50344)
    if (this.gameFrameSitu.on !== 0) this._situSetDraw(1);
    this._world3Key = null; // GameFrame_SetElementFunc @0x503d8..0x503e8 sets _iKeyCode = -9999
    return this.situView();
  }

  /* Read-only view for the painter. `gameFrame`: the strip may be drawn now —
   *  drawGameSituation's ONLY caller is GameFrame_Render @0x51e14, so the
   *  active element must be GameFrame_Render: either the room is idle on a
   *  GameFrame frame (tick head found the room idle, or a map load just
   *  completed in the Process phase via LoadFrame_Finalize -> SetElementFunc),
   *  or GameFrame_Render's own Map_drawMap(1) @0x51e0c just dispatched a
   *  cursor OK/edge event mid-draw (OnMsgEvent swaps the element for the NEXT
   *  frame, while the active GameFrame_Render stack still finishes @0x51e10-
   *  @0x51e54; a synchronous direct dispatch outside Map_drawMap clears this). */
  /** @this {any} */
  situView() {
    const s = this.gameFrameSitu;
    const idleGameFrame = this.wait === null && this.funcQueue.length === 0
      && (this._frameWasEvent !== true || this._situLoadFrame === true);
    return Object.freeze({
      on: s.on, mode: s.mode, count: s.count,
      gameFrame: this.error === null && (idleGameFrame || this._situMidDrawFrame === true),
    });
  }

  /* [P3-C23] GameFrame_KeyProc key 0x2a (table slot @0x5102c -> @0x5106c).
   *  KeyProc entry gates = world3KeyGate (Map_getCameraState @0x50f00, banner
   *  bit 7 @0x50f18, Cursor_getCursorMot != 1 @0x50f28; a gated key is not
   *  consumed natively — the host drops it, like the 0x31 arm). Then
   *  TimerPause(1) @0x51070 + RTimerPause(1) @0x51078 and `ldrb [_isSituOn]`
   *  @0x51084 -> EventMgr_checkAndDoEvent(-1, 4) @0x511d8-@0x511e0. The CALLER
   *  banks the running wall interval first (TimerPause(1)'s accrual
   *  @0x5011c-@0x50138). Returns { verdict, fired }. */
  /** @this {any} */
  situKey() {
    if (this.error !== null) return { verdict: 'blocked', fired: false };
    if (this.wait !== null || this.funcQueue.length > 0) return { verdict: 'busy', fired: false };
    const gate = this.world3KeyGate();
    if (!gate.open) return { verdict: `gated:${gate.reason}`, fired: false };
    this.pauseRoP3Timers(true);
    if (this.gameFrameSitu.on === 0) return { verdict: 'off', fired: false };
    const fired = this.dispatchReserved(ROP3_CHUNKS.KEY_PROC) === true;
    return { verdict: fired ? 'chunk4' : 'nofire', fired };
  }

  /* [P3-C11] Cursor_setItemCursor @0x35a68 on the live block + mirror. */
  /** @this {any} @param {any} item @param {any} slot */
  _liveSetItemCursor(item, slot) {
    if (this.world3) W3.cursorSetItemCursor(this.world3, item, slot);
    return this._syncCursorTypeFromWorld(true);
  }

  /* [P3-C11] Cursor_changeHandCursor @0x361ac: initUseChar + ITEM:=-1 + setCursorMot(0,0,0). */
  /** @this {any} */
  _liveChangeHandCursor() {
    if (this.world3) W3.cursorChangeHandCursor(this.world3);
    else this._initUseChar();
    return this._syncCursorTypeFromWorld(true);
  }

  /* [P3-C11] Cursor_changeItem @0x36174: changeUseItem + TYPE:=1 on the live block. */
  /** @this {any} @param {any} item @param {any} slot */
  _liveChangeItem(item, slot) {
    if (!Number.isInteger(item) || item === -1) return false;
    changeUseItemRoP3(this.game, item);
    if (this.world3) {
      W3.cursorSetItemCursor(this.world3, item, slot);
      this.world3.cur[W3.CUR.TYPE] = 1; // @0x3619c (changeItem forces type 1 after changeUseItem)
    }
    this._syncCursorTypeFromWorld(true);
    return true;
  }

  /* [P3-C11] GameFrame_KeyProc '1' @0x5112c full seam: initUseChar + Cursor_changeCursor(0).
   *  changeCursor(0) with ITEM armed cycles TYPE 1->0 (n=2); with ITEM -1 it is a no-op (n=1).
   *  The host gates this behind the room-key gate; the VM seam itself is gate-free like KeyProc's arm. */
  /** @this {any} */
  rop3IdleCursorReset() {
    this._initUseChar();
    if (this.world3) W3.cursorChangeCursor(this.world3, 0);
    this._syncCursorTypeFromWorld(true);
    return this.world3 ? W3.rop3WorldView(this.world3).cursor : null;
  }

  /* Cursor_checkObject @0x354c8's three lists: doors (_cDoorObj: x,y +
   *  cond-16 w/h, img = resource -1, state, exist, event byte), the kind-3
   *  sprite objects (host-derived collision boxes, `world3Hooks.norObjects`)
   *  and the event zones. */
  /** @this {any} */
  _world3Objects() {
    const g = this.game;
    const doors = (g.doors ?? []).map(/** @param {any} d */ (d) => ({
      col: [d.x | 0, d.y | 0, d.w | 0, d.h | 0], exist: d.exist === false ? 0 : 1,
      img: Number.isInteger(d.imageIndex) ? d.imageIndex : -1, state: d.state | 0, event: (d.eventId ?? 0) | 0,
    }));
    const norFn = this.world3Hooks?.norObjects;
    const nors = (typeof norFn === 'function' ? norFn() : []).map(/** @param {any} o */ (o) => ({
      col: [(o.x + o.rect.x) | 0, (o.y + o.rect.y) | 0, o.rect.w | 0, o.rect.h | 0],
      show: o.enabled === false ? 0 : 1, event: (o.eventId ?? 0xfc19) | 0,
    }));
    const zones = (g.zones ?? []).map(/** @param {any} z */ (z) => ({
      col: [z.x | 0, z.y | 0, z.w | 0, z.h | 0], show: z.enabled === false ? 0 : 1, event: (z.eventId ?? 0) | 0,
    }));
    return { doors, nors, zones };
  }

  /* GameFrame_checkTouchPoint @0x4f808 (world stage) for an idle-room tap at
   *  a LOGICAL point: Cursor_forTouchMoveY (moves Y even when X then misses)
   *  then Cursor_forTouchMoveX; both inside -> nBASE_KeyPressed(-5)
   *  (GameFrame_KeyPressed latches only an EMPTY _iKeyCode @0x50584) and the
   *  same frame's GameFrame_KeyProc (@0x51ed4). Returns the touch outcome; the
   *  OK press itself animates and dispatches on later frames
   *  (Cursor_drawCursor @0x35fe8 -> Cursor_doingOkKey). */
  /** @this {any} @param {any} tx @param {any} ty */
  world3Touch(tx, ty) {
    this._world3SyncShow(); // GameFrame_checkTouchPoint runs after SetElementFunc @0x503c4
    // ORIGINAL-BUG P3-S05-10: MainFrame_PointPress overwrites stu act on every press, but setTouchPoint rejects only X>0, creating an act-vs-coordinate desync.
    // MainFrame_PointPress @0x6e464:
    // 1) stuOnEvent(0x13,x,y) @0x6e498 overwrites stu act code at [stu+0x10] on EVERY press
    //    (HUD act, or -1 on a miss @0x8fda4/@0x8fd74; unchanged when no HUD bank is attached @0x8fca4-0x8fcac).
    const pendingEarly = this._world3PendingTouch;
    if (pendingEarly && W3.rop3S16(pendingEarly.x) > 0 && applyRoP3Patch(this.patchPolicy, 'ROP3-B26', 'vm:world3TouchRejectSync', { tx, ty })) {
      return { inside: true, pressed: false, queued: false, gate: this.world3KeyGate() };
    }
    const hud = typeof this.world3Hooks?.hudTouch === 'function' ? this.world3Hooks.hudTouch() : null;
    if (hud) {
      const r = hudTapKey(hud, tx, ty);
      // ORIGINAL-BUG P3-S22-R2-05: stuOnEvent overwrites the act on every DOWN, including one whose X setTouchPoint rejected
      this._world3PendingAct = r.act;
    }
    // 2) MainFrame_setTouchPoint @0x6e0f4 stores ONE pending coordinate and rejects a
    //    replacement only while the pending signed X > 0 (@0x6e118-@0x6e120).
    const pending = this._world3PendingTouch;
    if (pending && W3.rop3S16(pending.x) > 0) {
      return { inside: true, pressed: false, queued: false, gate: this.world3KeyGate() };
    }
    this._world3PendingTouch = { x: tx | 0, y: ty | 0 };
    return {
      inside: null, pressed: false, queued: true, gate: this.world3KeyGate(),
    };
  }

  /* GameFrame_Process @0x51e94 runs GameFrame_checkTouchPoint @0x4f808 when
   *  MainFrame_isTouchState (pending X >= 0, @0x6e198) OR stuExistActCode (act != -1, @0x8fdd8).
   *  checkTouchPoint reads stuGetActCode @0x8fdb8 (@0x4f82c):
   *  - act == -1: cursor path on the pending coordinate (Cursor_forTouchMoveY @0x36520,
   *    Cursor_forTouchMoveX @0x3714c, MainFrame_KeyPressed(-5)).
   *  - act in {15000..15003,15005,15006}: MainFrame_KeyPressed(table key) (15004 inert).
   *  - other acts: inert.
   *  Finally MainFrame_initTouchPoint @0x6e1d8 clears both slots (tail-calls stuInitActCode @0x8fe18). */
  /** @this {any} */
  _world3ConsumePendingTouch() {
    const pending = this._world3PendingTouch;
    const act = this._world3PendingAct ?? -1;
    if (!pending && act === -1) return null;
    this._world3PendingTouch = null;
    this._world3PendingAct = -1;
    this._world3SyncShow();
    if (act !== -1) return this._world3ConsumeHudTouch(act, pending);
    if (pending) return this._world3ConsumeCursorTouch(pending);
    return null;
  }

  /** @this {any} @param {any} pending */
  _world3PendingXY(pending) {
    return pending ? { x: pending.x, y: pending.y } : { x: -1, y: -1 };
  }

  /** @this {any} @param {any} act @param {any} pending */
  _world3ConsumeHudTouch(act, pending) {
    const { x, y } = this._world3PendingXY(pending);
    const key = Object.prototype.hasOwnProperty.call(ROP3_HUD_ACT_TO_KEY, act)
      ? (/** @type {any} */ (ROP3_HUD_ACT_TO_KEY))[act] : null;
    if (key !== null && key !== undefined) {
      const nowFn = this.world3Hooks?.now;
      this.world3KeyDown(key, typeof nowFn === 'function' ? nowFn() : 0);
      this.world3LastTouch = { x, y, seq: (this.world3LastTouch?.seq ?? 0) + 1, hudKey: key };
      return { inside: false, x, y, hudKey: key };
    }
    return { inside: false, x, y, inert: true };
  }

  /** @this {any} @param {any} pending */
  _world3ConsumeCursorTouch(pending) {
    const inside = W3.cursorForTouchMoveY(this.world3, pending.y) && W3.cursorForTouchMoveX(this.world3, pending.x);
    if (!inside) return { inside: false };
    const nowFn = this.world3Hooks?.now;
    this.world3KeyDown(-5, typeof nowFn === 'function' ? nowFn() : 0);
    this.world3LastTouch = { x: pending.x, y: pending.y, seq: (this.world3LastTouch?.seq ?? 0) + 1 };
    return { inside: true, x: pending.x, y: pending.y };
  }

  /* Cursor_setShow: EventMgr_OnMsgEvent @0x41f60 / onMsgMapEvent @0x4c424
   *  hide the cursor for the event, GameFrame_SetElementFunc @0x503c4 shows
   *  it again the moment the room element returns (same frame the event
   *  ends, so a key/tap right after the drain sees it shown). */
  /** @this {any} */
  _world3SyncShow() {
    const roomIdle = this.wait === null && this.funcQueue.length === 0;
    if (roomIdle !== this._world3WasIdle) W3.cursorSetShow(this.world3, roomIdle ? 1 : 0);
    this._world3WasIdle = roomIdle;
    return roomIdle;
  }

  /* GameFrame_KeyPressed @0x50554(key): latches only an EMPTY _iKeyCode,
   *  stamps _lMouseCTime = now; a direction key pressed again within 199 ms
   *  (`cmp sl,#0xc7` @0x50648) of the same key sets _isDoubleClick. Native
   *  codes: -1 up, -2 down, -3 left, -4 right, -5 OK (2/8/4/6/5 alias). */
  /** @this {any} @param {any} key @param {any} nowMs @param {any} compareMs */
  world3KeyDown(key, nowMs = 0, compareMs = nowMs) {
    if (this._world3Key !== null && this._world3Key !== undefined) return false;
    const w = this.world3;
    w.mouseCTime = nowMs;
    this._world3Key = key;
    const dir = (/** @type {any} */ (ROP3_WORLD3_DIR_KEYS))[key];
    if (dir === undefined) {
      this._world3BKey = key;
      this._world3BeforeClick = nowMs;
      return true;
    }
    // GameFrame_KeyPressed @0x50594 stores the hold stamp (sample 1), then
    // samples currentTime AGAIN at 0x505ac for the 199 ms compare
    // (`cmp sl,#0xc7` @0x50648); the saved previous-click stamp is sample 1
    // (@0x505d4-@0x505e8). The 1 ms between the two calls can cross 199/200.
    const diff = compareMs - (this._world3BeforeClick ?? 0);
    if (diff <= 0xc7 && this._world3BKey === key) w.isDoubleClick = 1;
    this._world3BKey = key;
    this._world3BeforeClick = nowMs;
    return true;
  }

  /* GameFrame_KeyReleased @0x511fc. */
  /** @this {any} */
  world3KeyUp() {
    const w = this.world3;
    if (w.cur[W3.CUR.MOT] === 2) W3.cursorSetStandbyMot(w);
    if (w.isFastMotionSet !== 0) w.isFastMotionSet = 0;
    w.mouseCTime = 0;
    if (w.cur[W3.CUR.SAVED_MOT] === 2) W3.cursorDefMotBefCursor(w);
    if (w.isDoubleClick !== 0 && applyRoP3Patch(this.patchPolicy, 'ROP3-B26', 'vm:world3KeyUpClearDoubleClick', {})) w.isDoubleClick = 0;
    this._world3Key = null;
  }

  /* GameFrame_KeyProc @0x50ed8 gate: latched key, Map_getCameraState()==0
   *  (@0x50f00), _eventManager+0x41c bit 7 (@0x50f18), Cursor_getCursorMot
   *  != 1 (@0x50f24). */
  /** @this {any} */
  world3KeyGate() {
    const banner = (Number.isInteger(this.game.titleBannerStep) ? this.game.titleBannerStep : -1) & 0xff;
    if (W3.mapGetCameraState(this.world3) !== 0) return { open: false, reason: 'camera' };
    if ((banner & 0x80) === 0) return { open: false, reason: 'banner' };
    if (this.world3.cur[W3.CUR.MOT] === 1) return { open: false, reason: 'cursor-motion' };
    return { open: true, reason: null };
  }

  /* One GameFrame_KeyProc pass over the latched key (-5 = OK ->
   *  Cursor_pressOkKey @0x511a8; direction keys -> Cursor_moveAndCheck). A
   *  closed gate KEEPS the latch (pop without the -9999 store @0x50f20). */
  /** @this {any} */
  _world3KeyProc() {
    const key = this._world3Key;
    if (key === null || key === undefined) return false;
    // GameFrame_KeyProc only runs with the room element current, i.e. after
    // GameFrame_SetElementFunc @0x503c4 already re-showed the cursor.
    this._world3SyncShow();
    if (!this.world3KeyGate().open) return false;
    const dir = (/** @type {any} */ (ROP3_WORLD3_DIR_KEYS))[key];
    if (key === -5 || key === 0x35) {
      W3.cursorPressOkKey(this.world3);
      if (typeof this.world3CursorMoved === 'function') this.world3CursorMoved();
    } else if (dir !== undefined) {
      W3.cursorMoveAndCheck(this.world3, dir);
      if (typeof this.world3CursorMoved === 'function') this.world3CursorMoved();
    } else {
      // GameFrame_KeyProc's remaining switch arms (0x31/0x33/0x37/0x39/0x2a/
      // -16): the host owns their side effects and is called only AFTER the
      // acceptance gate above opened (the latch is the one _iKeyCode word).
      this._world3KeyProcHudArm(key);
    }
    // a held direction key stays latched while _lMouseCTime != 0 (@0x510a4)
    if (dir === undefined || this.world3.mouseCTime === 0) this._world3Key = null;
    return true;
  }

  /** The non-direction arms of GameFrame_KeyProc (0x31/0x33/0x37/0x39/0x2a/-16):
   *  the host HUD/menu side effects after the acceptance gate opened. 
 * @param {any} key
 * @this {any}
 */
  _world3KeyProcHudArm(key) {
    // ORIGINAL-BUG P3-S05-R2-V02: GameFrame_KeyProc @0x51108/@0x51110 pauses timers on key 0x33 BEFORE QuickMenu_OnMsgOpen @0x5111c
    const wasPaused = this.game.timer2?.paused === true || this.game.rTimer?.paused === true;
    if (key === 0x33) this.pauseRoP3Timers(true);
    if (typeof this.world3HudKey === 'function') this.world3HudKey(key);
    const arm = this.world3Hooks?.keyArm;
    let armResult;
    if (typeof arm === 'function') armResult = arm(key);
    if (armResult === 'item' || armResult === 'mission' || armResult === 'minimap' || armResult === 'gamemenu' || armResult === true) {
      this._hudMenuOpen = true;
    }
    if (key === 0x33 && typeof arm === 'function' && armResult !== 'item' && armResult !== true && !wasPaused && applyRoP3Patch(this.patchPolicy, 'ROP3-B26', 'vm:key33EdgePause', {})) {
      this.pauseRoP3Timers(false);
    }
  }

  /** checkAndDoEvent from inside this frame's Map_drawMap (see okKey). Only
   *  the live VM draw dispatches (peekDrawMap stubs okKey/moveEdge). 
 * @this {any}
 */
  _world3DispatchInDraw() {
    if (!this._world3InDraw) return; // outside the frame's draw: taken at the next tick head
    const success = this._world3TakeDispatch();
    if (success && (this.wait !== null || this.funcQueue.length > 0)) {
      this._world3DispatchedInDraw = true;
    }
  }

  /** The event a drawn OK press / edge raised (dispatched immediately when
   *  raised inside the frame's Map_drawMap; a press raised outside it is
   *  taken at the next tick head). 
 * @this {any}
 */
  _world3TakeDispatch() {
    const p = this._world3Pending;
    if (!p) return false;
    this._world3Pending = null;
    const mapBefore = this.mapId;
    const effectsBefore = this.effects.length;
    let dispatched;
    let verb;
    if (p.kind === 'ok') {
      verb = `dispatchEvent(2,${p.id})`;
      dispatched = this.dispatchEvent(2, p.id);
    } else {
      verb = `moveEdge(${p.dir + 1}):255`;
      dispatched = this.moveEdge(p.dir + 1);
    }
    const success = Boolean(dispatched === true || dispatched?.dispatched === true);
    this.world3LastDispatch = {
      seq: (this.world3LastDispatch?.seq ?? 0) + 1, kind: p.kind, verb,
      trigger: p.kind === 'ok' ? 2 : 255, eventId: p.kind === 'ok' ? p.id : (this.game.edgeMap?.[p.dir] ?? -1) & 0xff,
      dir: p.kind === 'edge' ? p.dir : null, dispatched: success,
      mapBefore, effectsBefore,
    };
    return success;
  }

  /* Map_loadMap @0x770c0 (fresh camera block + Map_initVar @0x71600 over the
   *  room image size) then GameFrame_changeLoadRes's Cursor_initValue
   *  @0x37200. `_iCameraState` survives (a separate global). */
  /** @this {any} @param {any} map */
  _world3LoadMap(map) {
    const dims = map ? this.imageDims?.get?.(map.imageId) : null;
    if (!dims) return;
    W3.mapLoad(this.world3, dims.w, dims.h);
    const banner = Number.isInteger(this.game.titleBannerStep) ? this.game.titleBannerStep : -1;
    // Cursor_initValue @0x372d8-@0x372fc reads GameData_getCashSwitch(0)
    // @0x4cf68 (the c_d switch-0 cell GameData_setCashSwitch writes @0x4f1a4)
    // and sets _isCursorAllert when the signed byte is 1. The host supplies
    // the live persisted lane through world3Hooks.cashSwitch0; 0 (the
    // calloc'd/fresh bank) when no hook is installed.
    const cashFn = this.world3Hooks?.cashSwitch0 ?? this.world3Hooks?.cashSwitch;
    const cashSwitch0 = typeof cashFn === 'function' ? cashFn() : 0;
    W3.cursorInitValue(this.world3, banner & 0xff, Number.isInteger(cashSwitch0) ? cashSwitch0 : 0);
    if (this.evtFx) this.evtFx.policy = this.patchPolicy ?? null;
  }

  /* _pSetIDCursor: Cursor_loadRes @0x374c8 opens "p/P_CUR" once
   *  (ParticleOpen @0x86080); the host hands the record bytes
   *  (world3Hooks.particleRes). Persists across maps. */
  /** @this {any} */
  _cursorParticles() {
    if (this._parSet !== undefined) return this._parSet;
    const res = typeof this.world3Hooks?.particleRes === 'function' ? this.world3Hooks.particleRes() : null;
    this._parSet = res ? PAR.particleOpen(res) : null;
    this._parFrames = [0, 0];
    return this._parSet;
  }

  /* The particle callees: UM_Rand (the session stream), MC_knlCurrentTime
   *  (the VM frame clock, ms) and Cursor_drawParticle @0x35310 — the emitter's
   *  _sprCursorPar sprite through SP_drawSpriteEffSimple (frame clamped to the
   *  cell count and written back, then +1). */
  /** @this {any} @param {any} push */
  _particleEnv(push) {
    return {
      /** @param {any} lo @param {any} hi */
      rand: (lo, hi) => this.rng(lo, hi),
      now: () => BigInt(this._particleClockMs ?? 0),
      policy: this.patchPolicy ?? null,
      /** @param {any} e @param {any} x @param {any} y @param {any} alpha */
      draw: (e, x, y, alpha) => {
        if (!push) return;
        const max = typeof this.world3Hooks?.particleMaxFrame === 'function' ? W3.rop3S8(this.world3Hooks.particleMaxFrame(e)) : 0;
        const f = W3.rop3S8(this._parFrames[e] ?? 0);
        const drawn = f > max || f < 0 ? 0 : f;
        push({ op: 'particle', emitter: e, frame: drawn, x, y, alpha });
        this._parFrames[e] = (drawn + 1) & 0xff;
      },
    };
  }

  /* [P3-C10] Objects_makeParObj @0x840c8 (cond 18, EventMgr_onConditions @0x4ba08):
   *  show [rec+0xa] := 1 (@0x8410c), the config by `po` and the sprite pair by `spr`
   *  (parObjNames), the set + its first burst (particle3 parObjMake: UM_Rand draws).
   *  The config bytes come from the host (world3Hooks.parObjRes(name) -> Uint8Array |
   *  null); without them the par has no set and never draws (fail closed). */
  /** @this {any} @param {any} index @param {any} x @param {any} y @param {any} po @param {any} spr */
  _makeParObj(index, x, y, po, spr) {
    const names = parObjNames(po, spr);
    const res = typeof this.world3Hooks?.parObjRes === 'function' ? this.world3Hooks.parObjRes(names.config) : null;
    const rec = PAR.parObjMake(this._parObjEnv(), res, x, y);
    Object.assign(rec, { po, spr }, names);
    this._parSets[index] = rec;
    this.game.objShow = this.game.objShow ?? Object.create(null);
    this.game.objShow[`5:${index}`] = true; // strb #1,[rec,#0xa] @0x8410c
  }

  /** UM_Rand (the session stream) and MC_knlCurrentTime (the VM frame clock, ms) for the par sets.  @this {any} */
  _parObjEnv() {
    /** @param {any} lo @param {any} hi */
    return { rand: /** @param {any} lo @param {any} hi */ (lo, hi) => this.rng(lo, hi), now: () => BigInt(this._particleClockMs ?? 0), policy: this.patchPolicy ?? null };
  }

  /* [P3-C10] Objects_drawObject's kind-5 arm @0x83e18-@0x83ec8 for par `index` (the
   *  option[5] gate @0x83e20 is world3's opts.parObjects): show [rec+0xa] @0x83e3c
   *  (g.objShow['5:i']: makeParObj, op43 kind 5 and the entry replay write it), the set
   *  @0x83e74, then particle3 parObjDraw; one { op:'parParticle' } per draw. */
  /** @this {any} @param {any} index @param {any} ox @param {any} oy @param {any} effect @param {any} push @param {any} opts */
  _drawParObj(index, ox, oy, effect, push, opts) {
    if (this.game.objShow?.[`5:${index}`] === false) return;
    const rec = this._parSets?.[index];
    if (!rec || !rec.set) return;
    const mf = this.world3Hooks?.parMaxFrame; // SP_getMaxFrame @0x8a930 (motion 0, dir 0)
    const maxFrame = typeof mf === 'function' ? mf(rec.definition) : 0;
    const hold = opts === true || opts?.hold === true;
    PAR.parObjDraw(this._parObjEnv(), rec, { ox, oy, effect, maxFrame, hold },
      /** @param {any} d */ (d) => push({ op: 'parParticle', idx: index, definition: rec.definition, container: rec.container, ...d }));
  }

  /* [P3-C10] GameFrame_Process @0x51ec0-@0x51f1c: on the first GameFrame frame after
   *  GameFrame_SetFirstDraw (@0x50338: every SetElementFunc @0x503b0, every map load
   *  @0x5068c) Objects_makeParTimeReset @0x51f00 resets every par set's clock
   *  (ParticleTimeReset @0x850a0), then [gf+4] := 0 @0x51f1c. */
  /** @this {any} @param {any} limitMs */
  _shouldExpireTimerTimePlus(limitMs) {
    if (limitMs < 0) return true;
    if (limitMs === 0 && isRoP3PatchEnabled('ROP3-B14', this.patchPolicy)) {
      fireRoP3Patch('ROP3-B14', 'RoP3GameSession.op32', { limitMs }, this.patchPolicy);
      return true;
    }
    return false;
  }

  /** @this {any} */
  _parFirstDrawReset() {
    if (!this._parFirstDraw) return;
    this._parFirstDraw = false;
    // GameFrame_Process @0x51efc: Cursor_checkObject runs BEFORE the particle
    // reset @0x51f00 and the [gf+4] clear @0x51f1c, so the first room frame
    // after SetElementFunc re-resolves the hover event / foot cursor.
    const armed = this.world3?.cur?.[W3.CUR.ARMED] ?? 0;
    const skipArmed = armed !== 0 && isRoP3PatchEnabled('ROP3-B13', this.patchPolicy);
    if (skipArmed) fireRoP3Patch('ROP3-B13', 'RoP3GameSession._parFirstDrawReset', { armed }, this.patchPolicy);
    if (this.wait === null && this.funcQueue.length === 0 && !skipArmed) W3.cursorCheckObject(this.world3);
    for (const rec of this._parSets ?? []) if (rec) PAR.particleTimeReset(rec.set);
  }

  /* tickMovie @0x4a008 class of ops 66/67/77/80/83: the script waits
   *  (onFunctions epilogue r5 = skip byte) while _eventManager+0x5b8 is set,
   *  EventMgr_procEvt stepping each frame. */
  /** @this {any} @param {any} op */
  _evtFxWait(op) {
    if (this.skipping) return 1;
    this.screenFx = { kind: op, frames: 0, evtFx: true };
    this.wait = 'screenFx';
    return 0;
  }

  /* The onFunctions epilogue @0x4ae44 for a map/cursor op: keep interpreting
   *  while skipping, else park on the op's tickMovie class (world3
   *  rop3MapWaitPoll), polled from the next frame. */
  /** @this {any} @param {any} op */
  _world3Wait(op) {
    if (this.skipping) return 1;
    this.screenFx = { kind: op, frames: 0, world3: true };
    this.wait = 'screenFx';
    return 0;
  }

  /* [p3-G1] Twin of `GameData_setDoorObjectExist @0x4e9c8` +
   *  `GameData_setDoorObjectIdx @0x4ea54` (both `bl`'d from Map_loadMap
   *  +0xf8/+0xfc at every entry): for EVERY door i of the freshly rebuilt
   *  `game.doors`, state = (_switchDoor[fileIdx*10+i] ? 1 : 0) and exist =
   *  (_switchDoorExist[fileIdx*10+i] ? 1 : 0) — unconditional overwrites (the
   *  map's own door bytes never win), skipped entirely when
   *  `Map_getMapFileIdx() > 0x37` (@0x4e9e0/@0x4ea6c `cmp r0,#0x37; ble` / pop)
   *  or the door count is 0. The new-game fill is EXIST all-1 / STATE all-0
   *  (initDGameData 0xFF memsets @0x4d9f0/@0x4d9e4), so untouched doors enter
   *  existing and closed. */
  /** @this {any} */
  _replayDoorBanks() {
    const g = this.game;
    const doors = g.doors ?? [];
    if (doors.length === 0) return;
    const f = this._mapFileIdx();
    if (f > 0x37) return;
    const base = (f > 0x36 ? f - 0x2d : f) * 10; // getMapSwitchDoor @0x4d390
    for (let i = 0; i < doors.length; i += 1) {
      const door = doors[i];
      if (!door) continue;
      const id = base + i;
      if (id > 0x225) break; // the setSwitchDoor guard cap (0x224+1 @0x4d3d4)
      door.state = bankGet1(g.doorBytes, id) ? 1 : 0; // Objects_setDoorState(i, r1>0?1:0)
      door.exist = bankGet1(g.doorExistBytes, id) !== 0; // Objects_setDoorExist(i, 0/1)
    }
  }

  /* [SB-17 U-Z1] EventMgr_onMsgMapEvent @0x4c41c, after checkAndDoEvent(-1, 0) @0x4c430
   *  (the entry chunk's conditions made the zones/pars; its first frame already ran):
   *  GameData_setZoneObjectIdx @0x4eae0 (bl @0x4c450) then setParObjectIdx @0x4eb6c
   *  (bl @0x4c454). Each returns when Map_getMapFileIdx() > 0x37 (`cmp r0,#0x37`
   *  @0x4eaf8), else for i < [map+9] (@0x725ec) / [map+0xa] (@0x72610):
   *  Objects_setShow(4|5, i, bit > 0) (@0x4eb50 / @0x4ebdc), bit = getBitSwitch(
   *  _switchZoneObj / _switchParObj, base + i), base = (f > 0x36 ? f - 0x2d : f) * 22 / * 5
   *  (@0x4d2f4 / @0x4d25c). Objects_setShow writes the record's +0xa (@0x8368c): the
   *  zone byte Cursor_checkObject's zone loop reads (z.enabled, pool @0x35a64) and the par
   *  byte the kind-5 arm reads (g.objShow['5:i']). Unconditional; new-game fill 0xff. */
  /** @this {any} */
  _replayZoneParBanks() {
    const g = this.game;
    const f = this._mapFileIdx();
    if (f > 0x37) return;
    const base = f > 0x36 ? f - 0x2d : f;
    g.objShow = g.objShow ?? Object.create(null);
    const zones = g.zones ?? [];
    for (let i = 0; i < zones.length; i += 1) {
      const shown = bankGet1(g.zoneObjBytes, base * 22 + i) > 0;
      g.objShow[`4:${i}`] = shown;
      if (zones[i]) zones[i].enabled = shown;
    }
    const pars = g.parObjs ?? [];
    for (let i = 0; i < pars.length; i += 1) g.objShow[`5:${i}`] = bankGet1(g.parObjBytes, base * 5 + i) > 0;
  }

  /* GameData_setSwitchDoor @0x4d3b4: tail `b GameData_setBitSwitch @0x4c6a4` on
   *  the 69-byte _switchDoor cell — `value==1 sets the bit, else clears it`
   *  (`cmp r2,#1; beq set` @0x4c6b4/@0x4c6c4). Cell id via the file-index base. */
  /** @this {any} @param {any} index @param {any} open */
  _setDoorSwitchBit(index, open) {
    const id = rop3SwitchBankId(this._mapFileIdx(), index, 10, 0x225);
    if (id >= 0) bankSet1(this.game.doorBytes, id, open ? 1 : 0);
  }

  /* GameData_setSwitchDoorExist @0x4d42c: same setBitSwitch tail on _switchDoorExist. */
  /** @this {any} @param {any} index @param {any} exist */
  _setDoorExistSwitchBit(index, exist) {
    const id = rop3SwitchBankId(this._mapFileIdx(), index, 10, 0x225);
    if (id >= 0) bankSet1(this.game.doorExistBytes, id, exist ? 1 : 0);
  }

  /** Loader-frame release for a scene whose condition bank is empty (the
   *  seven 10-byte SCR_M records): reset like `EventMgr_setEvent`'s release
   *  half, dispatch nothing. 
 * @param {any} map
 * @param {any} mapId
 * @this {any}
 */
  _enterEmptyScene(map, mapId) {
    this.mapId = mapId;
    this.game.edgeMap = [-1, -1, -1, -1]; // EventMgr_initEdgeMap @0x41c04 (0xFF = -1)
    this.funcQueue = [];
    this.wait = null;
    this.yieldTo = null;
    this.delayTicks = 0;
    this.dialogue = null;
    this.popup = null;
    this.select = null;
    this.pendingMapId = null;
    this.effectImage = null;
    this.effectSprite = null;
    this.skipping = false;
    this.game.doors = (map.doors ?? []).map(/** @param {any} door */ (door) => ({
      x: door.x, y: door.y, eventId: door.eventId ?? null,
      imageIndex: door.resourceIndex === 0 ? -1 : door.resourceIndex,
      w: 0, h: 0, state: 0, unconfigured: false,
    }));
    this.game.zones = [];
    this.game.focus = null;
    this.initCamera(map, mapId);
    this.effects.push({ type: 'mapEnter', mapId, imageId: map.imageId, entrySkipped: true });
    return this.snapshot();
  }

  /* [rop3-parity-room] Map_loadMap's object half: Objects_loadObject
   *  @0x84334 rebuilds every kind-1/kind-3 record (show [+0xa] = 1 @0x845e8 /
   *  @0x8496c, action 0, frame 0, hold 1), then Map_loadMap @0x771ac-0x771b4
   *  replays the dg_u banks BEFORE the entry event (all three skip when
   *  Map_getMapFileIdx() > 0x37):
   *    GameData_setTopObjectIdx @0x4ed18: i < Map_getTopObjCnt (rec+6):
   *      Objects_setTopShow(i, _switchTopObj bit > 0) (getBitSwitch);
   *    GameData_setTopObjMot @0x4ebf8: i < Map_getNorObjCnt (rec+8 — the
   *      NOR count, a native quirk) and i != 10: Objects_setMotion(1, i,
   *      _switchTopObjMot[base10+i], 1);
   *    GameData_setNorObjectIdx @0x4ec90: i < Map_getNorObjCnt:
   *      Objects_setMotion(3, i, _switchNorObj[base20+i], 1).
   *  Runs from initCamera so both enter paths (entry dispatch / empty bank)
   *  get it after their release and before any script. */
  /** @this {any} @param {any} map @param {any} mapId */
  initCamera(map, mapId) {
    this.core.initCamera(map, mapId);
    this._loadObjects3(map);
  }

  /** @this {any} @param {any} map */
  _loadObjects3(map) {
    const g = this.game;
    g.objShow = Object.create(null);
    g.spriteMotions = {};
    g.topObjMot = [];
    g.objMotion = Object.create(null);
    // Objects_loadObject @0x84334 allocates the 0x48-stride sprite-resource
    // table from the map's spriteResources list (u16 id at slot+0, kind-3
    // frame byte at slot+0x44) and every map load rebuilds it at frame 0
    // (calloc @0x94834, ids stored at @0x84794). The table is RAM, never a
    // save lane; `_loadObjects3` runs from initCamera on every map entry.
    const ids = Array.isArray(map?.spriteResources) ? map.spriteResources.slice() : [];
    const placementResourceIds = (map?.sprites ?? []).map(/** @param {any} sp */ (sp) => sp?.resourceId ?? null);
    g.spritePool = { ids, cells: new Array(ids.length).fill(0), placementResourceIds };
    const f = this._mapFileIdx();
    if (!map || f > 0x37) return;
    const topCnt = ['default', 'bottom', 'top'].reduce((n, k) => n + (map.objects?.[k]?.length ?? 0), 0);
    const norCnt = (map.sprites ?? []).length;
    const fb = f > 0x36 ? f - 0x2d : f;
    for (let i = 0; i < topCnt; i += 1) g.objShow[`1:${i}`] = bankGet1(g.topObjBytes, fb * 10 + i) > 0;
    for (let i = 0; i < norCnt && i !== 10; i += 1) {
      this._objSetMotion3(1, i, s8(bankGet2(g.topObjMotBytes ?? [], fb * 10 + i)), 1, topCnt);
    }
    for (let i = 0; i < norCnt; i += 1) this._objSetMotion3(3, i, s8(bankGet2(g.norObjBytes ?? [], fb * 20 + i)), 1, norCnt);
  }

  /* Objects_setMotion @0x83694(kind, idx, action, hold): [+0x17] = action,
   *  [+0x19] = hold, frame [+0x1a] = 0 and — kind 3 only — the sprite pool
   *  slot numbered by the PLACEMENT ordinal is cleared: 0x836f8 `ldrsh
   *  r3,[desc+8]`, 0x836fc `ldrsh r2,[map+0xe]` (the spriteResources count),
   *  0x83700/0x83704 `cmp/bgt`, 0x8375c `mla r0,#0x48,r3,pool`,
   *  0x83764 `strb #0,[r0,#0x44]`. ORIGINAL-BUG P3-S03-01: the draw path
   *  resolves the slot by RESOURCE ID (Objects_drawObject @0x83ce8-@0x83d34),
   *  so a reset can miss the selected resource and hit an unrelated one.
   *  `gen` lets the room painter see the hold/action reset. Indices past the
   *  loaded table are native out-of-bounds writes and are not modelled. */
  /** @this {any} @param {any} kind @param {any} index @param {any} action @param {any} hold @param {any} count */
  _objSetMotion3(kind, index, action, hold, count = Infinity) {
    if (index < 0 || index >= count) return;
    const g = this.game;
    g.objMotion = g.objMotion ?? Object.create(null);
    this._objMotionGen = (this._objMotionGen ?? 0) + 1;
    g.objMotion[`${kind}:${index}`] = { action, hold: hold & 0xff, gen: this._objMotionGen };
    if (kind === 3) {
      // ORIGINAL-BUG P3-S03-01: the reset clears slot[placement index], not the slot of the resource the placement draws.
      const pool = g.spritePool;
      if (pool && applyRoP3Patch(this.patchPolicy, 'ROP3-B30', 'vm:objSetMotion3PoolById', { index })) {
        const rid = pool.placementResourceIds?.[index] ?? null;
        const slot = Number.isInteger(rid) ? pool.ids.indexOf(rid) : index;
        if (slot >= 0 && slot < pool.cells.length) pool.cells[slot] = 0;
      } else if (pool && index < pool.ids.length) pool.cells[index] = 0;
    }
    if (kind === 1) { g.topObjMot = g.topObjMot ?? []; g.topObjMot[index] = action; } else { g.spriteMotions = g.spriteMotions ?? {}; g.spriteMotions[index] = action; }
  }

  /* Session reader for one placement's LIVE kind-3 collision action
   *  (Objects_getEvtObjCol @0x83800 reads the record byte [record+0x17]).
   *  Default 0 = the loader action; a sprite never touched by op39 kind 3
   *  rests there, and enterMap clears the RAM map back to it. */
  /** @this {any} @param {any} index */
  spriteMotion(index) {
    if (!Number.isInteger(index)) return 0;
    const action = this.game.spriteMotions?.[index];
    return Number.isInteger(action) ? action : 0;
  }

  /** @this {any} @param {any} args */
  startNewGame(...args) {
    const snap = this.core.startNewGame(...args);
    extendRoP3State(this.game);
    // GameData_initDGameData @0x4d8b0 `bl #0x7a194` (MiniGame_Ana_CreateNumber):
    // the slot-0 dial answer is generated at NEW GAME, not only by the op96 id-50
    // tail — so a fresh run always carries a real key (ana-random-key-never-generated
    // + the initDGameData verdict correction; the REFUTED FF-sentinel sibling means
    // there is NO unset sentinel: the key exists from new-game on).
    this.game.analogKey0 = roP3AnalogKeyFromRng(/** @param {any} lo @param {any} hi */ (lo, hi) => this.rng(lo, hi));
    this._rebuildSrc();
    return snap;
  }

  /** @this {any} @param {any} map @param {any} funcId */
  decodeFunction(map, funcId) {
    const chunk = map?.functions?.chunks?.find(/** @param {any} item */ (item) => item.id === funcId);
    if (chunk === undefined) {
      this.halt({ message: `Game(rop3): missing function chunk ${funcId} for map ${map.id}`, mapId: map.id, chunkId: funcId });
      return [];
    }
    try {
      return decodeRoP3FunctionChunk(hexToBytes(chunk.hex), { mapId: map.id, chunkId: funcId }, ROP3_GEOMETRY);
    } catch (error) {
      const errAny = /** @type {any} */ (error);
      this.halt({
        message: `Game(rop3): function decode failed for map ${map.id} chunk ${funcId}: ${errAny.message}`,
        mapId: map.id, chunkId: funcId,
        offset: errAny?.byteOffset ?? null, opcode: errAny?.opcode ?? null, cause: error,
      });
    }
    return [];
  }

  // ---- condition stream: RoP3 strict parser + guarded interpreter ----

  /** @this {any} @param {any} map @param {any} chunk @param {any} chunkId */
  evaluateAndQueue(map, chunk, chunkId) {
    let nodes;
    try {
      const bytes = hexToBytes(chunk.hex);
      const functionCount = map.functions.chunks.length;
      nodes = parseRoP3ConditionChunk(bytes, functionCount, { mapId: map.id, chunkId }, ROP3_GEOMETRY,
        { domains: this.condDomainLimits });
    } catch (error) {
      const errAny = /** @type {any} */ (error);
      this.halt({
        message: `Game(rop3): condition decode failed for map ${map.id} chunk ${chunkId}: ${errAny.message}`,
        mapId: map.id, chunkId,
        offset: errAny?.byteOffset ?? null, opcode: errAny?.opcode ?? null, cause: error,
      });
    }
    /** @type {any[]} */ const refs = [];
    this.evalList(nodes, refs, chunkId);
    const appended = [];
    for (const ref of refs) {
      appended.push({ id: ref.id, pc: 0, instructions: this.decodeFunction(map, ref.id) });
    }
    this.funcQueue.push(...appended);
    return appended;
  }

  /*
   * The 19 CORRECTED RoP3 predicates (conditions.md steps 4..22). Guard
   * part C wraps every evaluation: all predicate state access goes through
   * `this.src.read/write` (never `this.game.<field>` directly), the recorded
   * absolute addresses are asserted against the frozen COND_SOURCES table
   * (throws CondSourceMismatch — never warns), and the evaluation is traced
   * when a trace is active. The four relabels are the reason:
   *   code 7  = item-use ACTOR (_useData+3 @0xbcad3), NOT a map id
   *   code 11 = event TRIGGER-KIND (_eventManager+0 @0xbc3e0), NOT hero
   *   code 12 = cursorType==1 && _useData s16 item id == op, NOT a global word
   *   code 15 = EDGE MAP setter (_eventManager[0x418+dir] @0xbc7f8), NOT a
   *             frame byte
   */
  /** @this {any} @param {any} node @param {any} chunkId */
  evaluateCondition(node, chunkId) {
    const op = Array.from(node.operands);
    const src = this.src;
    const g = this.game;
    src.beginEval({ mapId: this.mapId, chunkId, byteOffset: node.offset, code: node.code, operands: op });
    this._syncCursorTypeFromWorld(); // [P3-C11] cond-1/12 read the LIVE cursor TYPE (foot/item arms move it)
    let result = false;
    switch (node.code) {
      case 0: { // charSwitchEq(row s8, value s8) — 2-bit MSB-first bank
        const row = s8(op[0]);
        const value = s8(op[1]);
        if (row < 0 || row > 15) {
          src.guardReject(`char row ${row} out of 0..15 (native reads out of bounds)`);
          result = false;
        } else {
          result = src.read('switchChar', { index: row, elemSize: 1, signed: false }) === value;
        }
        break;
      }
      case 1: // cursorTypeEq: low-byte compare BOTH sides (native shl#24 idiom)
        result = (op[0] & 0xff) === (src.read('cursorType', { elemSize: 1, signed: true }) & 0xff);
        break;
      case 2: result = this._matchEventSwitches(op); break;
      case 3: { // endBit(id s8 -> s16): 4-byte LSB-first profile bank; id > 31 -> false
        const id = s8(op[0]);
        if (id < 0 || id > 31) {
          src.guardReject(`ending id ${id} out of 0..31`);
          result = false;
        } else {
          result = src.read('switchEnd', { index: id, elemSize: 1, signed: false }) === 1;
        }
        break;
      }
      case 4: result = this._matchCharacterHealth(op); break;
      case 5: { // haveItem(itemId u8 — UNSIGNED operand; native ldrb both packs)
        const itemId = op[0] & 0xff;
        result = false;
        for (let i = 0; i < g.itemSlots.length; i += 1) {
          if (src.read('bag', { index: i, elemSize: 2, signed: true }) === itemId) {
            result = true;
            break;
          }
        }
        break;
      }
      case 6: { // keywordSwitchEq(id s8, value s8)
        const id = s8(op[0]);
        const value = s8(op[1]);
        if (id < 0 || id > 211) {
          src.guardReject(`keyword id ${id} out of 0..211`);
          result = false;
        } else {
          result = src.read('switchKeyword', { index: id, elemSize: 1, signed: false }) === value;
        }
        break;
      }
      case 7: // useCharEq(actor u8) — the RELABELLED code (item-use ACTOR, _useData+3)
        result = (op[0] & 0xff) === (src.read('useChar', { elemSize: 1, signed: false }) & 0xff);
        break;
      case 8: { // selectSwitchEq(group u8, choice u8): index = (op1 + (op0<<2)) & 0xff, must be EXACTLY 1
        const index = (op[1] + (op[0] << 2)) & 0xff;
        result = src.read('switchSelect', { index, elemSize: 1, signed: false }) === 1;
        break;
      }
      case 9: { // situSwitchEq(id u8) == 1
        const id = op[0] & 0xff;
        if (id >= ROP3_CAPACITIES.switchSitu) {
          src.guardReject(`situ id ${id} out of 0..63`);
          result = false;
        } else {
          result = src.read('switchSitu', { index: id, elemSize: 1, signed: false }) === 1;
        }
        break;
      }
      case 10: result = this._matchTimer(op, chunkId); break;
      case 11: // eventKindEq(kind u8) — the RELABELLED code: _eventManager+0 trigger byte
        result = (op[0] & 0xff) === (src.read('eventKind', { elemSize: 1, signed: false }) & 0xff);
        break;
      case 12: { // useItemIdEq(itemId u8) — RELABELLED: cursorType==1 AND _useData s16 == op
        const cursorType = src.read('cursorType', { elemSize: 1, signed: true });
        if ((cursorType & 0xff) !== 1) {
          result = false; // gate failed: the _useData read NEVER happens
        } else {
          result = src.read('useItemId', { elemSize: 2, signed: true }) === (op[0] & 0xff);
        }
        break;
      }
      default: result = this._applyMapCondition(node, op, chunkId);
    }
    src.endEval(result);
    return result;
  }

  // defaultSwTriple uses three signed event IDs. Preserve the native short circuit and read order.
  /** @this {any} @param {any} op */
  _matchEventSwitches(op) {
    const src = this.src;
    const ids = [i16(op[0], op[1]), i16(op[2], op[3]), i16(op[4], op[5])];
    for (const id of ids) {
      if (id === -1) continue;
      if (id < 0 || id >= ROP3_CAPACITIES.switchEvent) {
        src.guardReject(`event id ${id} out of 0..751`);
        return false;
      }
      if (src.read('switchEvent', { index: id, elemSize: 1, signed: false }) !== 1) return false;
    }
    return true;
  }

  /** @this {any} @param {any} op */
  _matchCharacterHealth(op) {
    const src = this.src;
    const idx = s8(op[0]);
    const threshold = s8(op[1]);
    const mode = s8(op[2]);
    if (idx < 0 || idx > 4) {
      src.guardReject(`charHp index ${idx} out of 0..4`);
      return false;
    }
    const hp = src.read('charHp', { index: idx, elemSize: 1, signed: false });
    return mode === 0 ? hp < threshold : hp >= threshold;
  }

  // timerRemain compares seconds against the timer selected by frame+0x58.
  /** @this {any} @param {any} op @param {any} chunkId */
  _matchTimer(op, chunkId) {
    const src = this.src;
    const seconds = s8(op[0]);
    const mode = s8(op[1]);
    const rOn = src.read('rTimerOn', { elemSize: 1, signed: false });
    let limit;
    let remaining;
    if (rOn !== 0) {
      limit = src.read('rTimerLimit', { elemSize: 8, signed: true });
      if (limit === 0) return false; // off-guard: remaining is NEVER read
      remaining = src.read('rTimerRemaining', { elemSize: 8, signed: true });
    } else {
      limit = src.read('timerLimit', { elemSize: 8, signed: true });
      if (limit === 0) return false;
      remaining = src.read('timerRemaining', { elemSize: 8, signed: true });
    }
    const thresholdMs = timerThresholdSeconds(this, chunkId, seconds, mode, rOn) * ROP3_MS_PER_SECOND;
    return mode === 0 ? remaining < thresholdMs : remaining >= thresholdMs;
  }

  // Codes 13–18 set map data during condition evaluation.
  /** @this {any} @param {any} node @param {any} op @param {any} chunkId */
  _applyMapCondition(node, op, chunkId) {
    const src = this.src;
    const g = this.game;
    let result = false;
    switch (node.code) {
      case 13: { // setBgiType(bgiIdx s8, scrollMode s8, tint s32 LE) — side effect, always true
        const idx = s8(op[0]);
        const mode = s8(op[1]);
        const tint = i32(op[2], op[3], op[4], op[5]);
        src.write('mapObj', { elemSize: 1 }, {
          bgi: { idx, mode, tint, file: `bgi/IMG_BGI_${String((idx + 256) % 256).padStart(2, '0')}` },
        });
        this.effects.push({ type: 'bgiType', mapId: this.mapId, chunkId, idx, mode, tint });
        W3.mapSetBgiType(this.world3, idx, mode, tint); // [rop3-parity-room] Map_setBgiType @0x73704
        result = true;
        break;
      }
      case 14: { // setFgiRgbType(a s8, b s8, c s8, pct s8) — always true; map+0x2d = pct*255/100
        const a = s8(op[0]);
        const b = s8(op[1]);
        const c = s8(op[2]);
        const pct = s8(op[3]);
        const alpha = Math.trunc((pct * 255) / 100) & 0xff; // DM_change255Alpha @0x3a074
        src.write('mapObj', { elemSize: 1 }, { fgi: { a, b, c, pct, alpha } });
        this.effects.push({ type: 'fgiType', mapId: this.mapId, chunkId, a, b, c, pct, alpha });
        W3.mapSetFgiRgbType(this.world3, a, b, c, pct); // [rop3-parity-room] Map_setFgiRgbType @0x74134
        result = true;
        break;
      }
      case 15: { // setEdgeMap(dir s8, eventId u8) — EDGE MAP setter, always true. NATIVE
                 // direction code DIRECT (no ±1 shift): 0=UP,1=DOWN,2=LEFT,3=RIGHT.
        const slot = s8(op[0]);
        const eventId = op[1] & 0xff;
        if (slot >= 0 && slot <= 3) {
          src.write('edgeMap', { index: slot, elemSize: 1 }, eventId);
        } else {
          src.guardReject(`edge slot ${slot} outside 0..3 (native corrupts neighbouring _eventManager bytes)`);
        }
        this.effects.push({ type: 'edgeMap', mapId: this.mapId, chunkId, slot, eventId });
        result = true;
        break;
      }
      case 16: { // doorWH(index s8 %100, W u8, H u8) — UNSIGNED vs RoP2. Always true.
        const index = mod100(s8(op[0]));
        const w = op[1] & 0xff;
        const h = op[2] & 0xff;
        if (index >= 0 && index < ROP3_CAPACITIES.doorRecs) {
          src.write('doorRec', { index, elemSize: 2 }, { w, h });
        } else {
          src.guardReject(`door index ${index} outside 0..9`);
        }
        this.effects.push({ type: 'doorWH', mapId: this.mapId, chunkId, index, w, h });
        result = true;
        break;
      }
      case 17: { // makeEventZone(x i16, y i16, w u8, h u8, eventId s8) — x s16 LE(op0,1),
                 // y s16 LE(op2,3); w/h widen UNSIGNED, id SIGNED. Always true.
        const x = i16(op[0], op[1]);
        const y = i16(op[2], op[3]);
        const w = op[4] & 0xff;
        const h = op[5] & 0xff;
        const eventId = s8(op[6]);
        const index = g.zones.length;
        if (index < ROP3_CAPACITIES.zoneRecs) {
          src.write('zoneRec', { index, elemSize: 1 }, { x, y, w, h, eventId });
        } else {
          src.guardReject(`zone table full (${index} > 21 records)`);
        }
        this.effects.push({ type: 'zone', mapId: this.mapId, chunkId, eventId });
        result = true;
        break;
      }
      case 18: { // makeParObj(particleSet s8, spriteSet s8, x i16 LE, y i16 LE) — NEW. Always true.
        const po = s8(op[0]);
        const spr = s8(op[1]);
        const x = i16(op[2], op[3]);
        const y = i16(op[4], op[5]);
        const index = g.parObjs.length;
        if (index < ROP3_CAPACITIES.parRecs) {
          src.write('parRec', { index, elemSize: 1 }, { x, y, po, spr });
          this._makeParObj(index, x, y, po, spr); // Objects_makeParObj @0x840c8 (bl @0x4ba08)
        } else {
          src.guardReject(`par table full (${index} > 4 records)`);
        }
        this.effects.push({ type: 'parObj', mapId: this.mapId, chunkId, x, y, po, spr });
        result = true;
        break;
      }
      default:
        this.halt({
          message: `Game(rop3): unsupported condition code ${node.code} at map ${this.mapId} chunk ${chunkId} offset ${node.offset}`,
          chunkId, offset: node.offset, opcode: node.code,
        });
        result = false;
    }
    return result;
  }

  // ---- event dispatch (vm-runtime steps 1..5) ----

  /** checkAndDoEvent: store the trigger byte at _eventManager[0] (cond 11's
   *  source) BEFORE dispatch; both countdowns pause while an event owns the
   *  frame (step 26). The BASE bounds rule already implements the proven
   *  accepts-only `0 <= id < N`, never clamps contract (chunk lookup; -1 and
   *  >= N return false). 
 * @param {any} triggerType
 * @param {any} eventId
 * @this {any}
 */
  dispatchEvent(triggerType, eventId) {
    if (this.wait !== null || this.funcQueue.length > 0) {
      throw new Error(`dispatchEvent: event busy (wait=${this.wait}, queued=${this.funcQueue.length})`);
    }
    if (!Number.isInteger(triggerType) || triggerType < 0 || triggerType > 255) {
      throw new RangeError(`dispatchEvent: triggerType must be a u8, got ${triggerType}`);
    }
    if (!Number.isInteger(eventId)) {
      throw new TypeError(`dispatchEvent: eventId must be an integer, got ${eventId}`);
    }
    // EventMgr_checkAndDoEvent @0x4be10: stores trigger byte into _eventManager+0 (@0x4be24)
    // before checkEvent @0x4bc80. On missing/empty condition, returns 0 at 0x4be38, but
    // eventKind remains latched.
    this.game.eventKind = u8(triggerType);
    this.game.triggerType = triggerType;
    if (eventId < 0) return false;
    const map = this.mapsById.get(this.mapId);
    if (!map) return false;
    const chunk = map.conditions?.chunks?.find(/** @param {any} item */ (item) => item.id === eventId);
    if (!chunk) return false;

    // EventMgr_checkAndDoEvent @0x4be10: checkEvent @0x4bc80 returns 0 on missing/empty condition,
    // returning at 0x4be38 before tickEvent or OnMsgEvent. TimerPause(1)/RTimerPause(1) run only
    // on a successful still-running event dispatch (@0x4be50).
    const queued = this.evaluateAndQueue(map, chunk, eventId);
    if (queued.length === 0) return false;

    if (!this._world3InDraw) this._situMidDrawFrame = false;
    this._bankRoP3TickSlice();
    this.pump(true);
    if (this.wait !== null || this.funcQueue.length > 0) {
      this.pauseRoP3Timers(true);
    }
    this._seeTimeFrameEnd(); // the dispatch frame's EventMgr_Render draw
    return true;
  }

  /** Bank this tick's wall slice onto the running clocks exactly once. The
   *  frame is sampled at its head (GameFrame_Process -> the clocks are read
   *  at the event-entry/key instant); a dispatch later in the same frame
   *  collects the slice already banked, never a second copy. Outside a tick
   *  (host seams) the pending slice belongs to the next tick. 
 * @this {any}
 */
  _bankRoP3TickSlice() {
    if (this._rop3TickBanked === true) return;
    this._rop3TickBanked = true;
    const d = this._rop3TickDelta;
    if (Number.isFinite(d) && d !== 0 && this.skipping !== true) this.bankRoP3Timers(d);
  }

  /** RoP3's hotspot verb carries trigger 2 (OnEventMsgOkKey), NOT RoP1's 1.  @param {any} eventId @this {any} */
  inspect(eventId) {
    return this.dispatchEvent(ROP3_TRIGGER_OKKEY, eventId);
  }

  /** Reserved-entry helper: onMsgMapEvent/KeyProc/timer-over all use 0xFF.  @param {any} eventId @this {any} */
  dispatchReserved(eventId) {
    return this.dispatchEvent(ROP3_TRIGGER_GENERIC, eventId);
  }

  /* Player picks the item-use ACTOR (GameData_setUseChar @0x4cb18,
   *  `strb r0,[_useData,#3]` = absolute byte 0xbcad3, conditions.md step 11).
   *  The base `GameSession.selectUseChar` writes RoP1's third tuple byte
   *  `useData[2]` — a field NO RoP3 reader consults (RoP3 keeps a 2-tuple
   *  `useData` = [itemId, mode] plus the split-out `useDataChar`, mirroring
   *  the native 4-byte `_useData @0xbcad0` struct whose +3 byte cond-7
   *  (@0x4b72c `ldrb r3,[r3,#3]`) compares). Routing the write there would be
   *  an orphan no-op, so this override stores the SAME validated s8 actor id
   *  into `useDataChar` — the field cond-7 actually reads — with the SAME
   *  facade contract (range, effect shape) as the base. The fix lives here,
   *  not in shared `src/platform/event-vm/vm-core.js`, because the 3-tuple write IS correct
   *  for RoP1 (cond 9 reads `useData[2]` there); moving it would change
   *  RoP1/RoP2 behaviour. Native player caller: QuickMenu_PassKey @0x89364;
   *  script callers: ops 10/12 (EventMgr_setCursorType @0x45eb4 tail). */
  /** @this {any} @param {any} charId */
  selectUseChar(charId) {
    this.throwIfBlocked();
    if (!Number.isInteger(charId) || charId < -128 || charId > 127) {
      throw new RangeError(`selectUseChar: expected signed actor id -128..127, got ${charId}`);
    }
    this.game.useDataChar = charId;
    this.effects.push({ type: 'useChar', mapId: this.mapId, charId });
    return this.snapshot();
  }

  // ---- item drivers (I1 pipeline, src/game/rop3/items3.js) ----
  //
  // The QuickMenu/ItemMenu confirm entries: the leaf's OK on a slot arms USE
  // (`changeUseItem @0x4f6d4` + `setUseItemMode @0x69ca8`); merge, disassemble
  // and transfer take their pair rows / disasm row / actor id from the caller
  // (those native tables are unlocated — a blank path fails closed INSIDE the
  // drivers, never here). The world hotspot verb (trigger 2 `inspect`) and the
  // cond-12/cond-7 gates downstream are what these arms enable; the m0/m1/m2
  // tails write exactly what cond 5 / cond 12 and the mission readers consult.

  /** USE confirm: leaf OK on a slot -> armed item cursor (no table, no popup).  @param {any} slot @this {any} */
  confirmItemUseSlot(slot) {
    const snap = useItemSlotRoP3(this, slot, ROP3_ITEM_SLOT_COUNT);
    this._syncCursorTypeFromWorld(true); // [SB-04 mfix A-02] the driver wrote the live block + game mirror; reconcile _curTypeMirror so a later world reset is not read as an external mirror write
    return snap;
  }

  /* MERGE confirm (PROVISIONAL `@0x69e7c`): held item's mix-slot rows required. */
  /** @this {any} @param {any} slotHeld @param {any} slotPartner @param {any} rows */
  confirmItemMerge(slotHeld, slotPartner, rows) {
    return mergePairRoP3(this, slotHeld, slotPartner, rows, ROP3_ITEM_SLOT_COUNT);
  }

  /* DISASSEMBLE confirm (PROVISIONAL `@0x69dd4`): row {id,outputs[]} required. */
  /** @this {any} @param {any} slot @param {any} row */
  confirmItemDisassemble(slot, row) {
    return disassembleSlotRoP3(this, slot, row, ROP3_ITEM_SLOT_COUNT);
  }

  /* [rop3-parity-title-menu] Cursor_setItemCursor(item, slot) @0x35a68 (the
   *  QuickMenu exits @0x89b54 / @0x89a3c): a real item with a non-empty bag
   *  arms the item cursor (+0x12 := 1 @0x35ab0, slot +0x18); otherwise an item
   *  cursor drops back to the hand (+0x12 := 0 @0x35aec). [P3-C11] Writes the
   *  LIVE world3 block (its readers: drawCursor, cond-1/12 via the mirror);
   *  useData is untouched (no changeUseItem). */
  /** @this {any} @param {any} item @param {any} slot */
  setItemCursor(item, slot) {
    return this._liveSetItemCursor(item, slot);
  }

  /* [P3-C11] Cursor_changeHandCursor @0x361ac seam for the QuickMenu cancel arm. */
  /** @this {any} */
  changeHandCursor() {
    return this._liveChangeHandCursor();
  }

  /* [P3-C11] GameData_initUseChar @0x4c52c seam (bag-OK-empty arm @0x89a20 keeps the item tuple). */
  /** @this {any} */
  initUseChar() {
    return this._initUseChar();
  }

  /* TRANSFER confirm (`QuickMenu_PassKey @0x89364`): disarmed fails closed. */
  /** @this {any} @param {any} charId */
  confirmItemTransfer(charId) {
    const out = transferPassKeyRoP3(this, charId);
    this._syncCursorTypeFromWorld(true); // [SB-04 mfix A-02] setUseItemMode wrote the live block + game mirror; reconcile _curTypeMirror
    return out;
  }

  /* [SB-04 mfix A-04] Cursor_setCursorMot @0x34e20 seam (bag-OK-empty @0x89a30
   *  calls it (0,0,0)): TYPE/MOT/DIR + the bank's sprFrame reset on the LIVE
   *  block, then the game mirror reconciles — never a TYPE-only poke. */
  /** @this {any} @param {any} type @param {any} mot @param {any} dir */
  setCursorMot(type, mot, dir) {
    if (this.world3) W3.cursorSetCursorMot(this.world3, type, mot, dir);
    return this._syncCursorTypeFromWorld(true);
  }

  /** vm-runtime step 19: RoP3's status latch (_eventManager[0x50]) is a DEAD
   *  branch — nothing ever stores non-zero — so the base's chunk-1 recheck
   *  must NOT run. Deferred map load (op61 / _mapToLoad >= 0 → loadWhat 4,
   *  + loadWhat 5 when op28 set interp[0x502]) then room idle. `idleDrain`
   *  is the shared pump's flag (vm.js tickNormal: an already-idle tick that
   *  drained nothing) — it ends no event, so it runs no SetElementFunc. 
 * @param {any} idleDrain
 * @this {any}
 */
  postDrain(idleDrain = false) {
    // [rop3-parity-vm] EventMgr_tickEvent @0x4bf6c-0x4bf80: a finished script
    // (EventMgr_tick == 0) is STILL BUSY while Map_isCameraMoving (the op3
    // moving camera EventMgr_Render @0x4c250 keeps stepping); the event ends
    // when Map_procMovingCamera lands it and EventMgr_curScrCheck @0x49cd4
    // (no script token) runs the same initTemp / _mapToLoad tail.
    if (this.world3 && W3.mapIsCameraMoving(this.world3)) {
      this.screenFx = { kind: -2, frames: 0, cameraTail: true };
      this.wait = 'screenFx';
      return;
    }
    if (this.pendingMapId !== null) {
      const target = this.pendingMapId;
      this.pendingMapId = null;
      this.endEventToIdle();
      this.effects.push({ type: 'mapLoad', mapId: this.mapId, targetMapId: target, loadWhat: 4 });
      if (this.game.leaveToScene !== 0) {
        this._roP3LeaveIssued = true;
        this.effects.push({ type: 'sceneResources', mapId: this.mapId, loadWhat: 5 });
      }
      // EventMgr_tickEvent @0x4bf90-@0x4bfa0 only REQUESTS the loader
      // (LoadFrame_setLoadWhat(4) @0x6d750); it neither loads the map nor runs
      // the destination entry. LoadFrame_Process @0x6d8cc performs the swap on
      // a later frame (GameFrame_changeFreeRes/changeLoadRes @0x6d974-@0x6d978)
      // and its Finalize @0x6d894 dispatches EventMgr_onMsgMapLoaded @0x4c468
      // (entry checkAndDoEvent) before SetElementFunc. The current map and its
      // state stay live until that frame.
      this._rop3Loader = { kind: 4, reason: 'event-map', targetMapId: target };
      this.wait = 'loader';
      return;
    }
    this.endEventToIdle(idleDrain);
    // [P3-C23] EventMgr_tickEvent @0x4bfd0 (and @0x4bf60 / @0x4bfc8,
    // curScrCheck @0x49d34): a finished event runs GameFrame_SetElementFunc,
    // whose @0x50488 arm restarts the situation slide. An already-idle tick
    // (idleDrain) ends nothing and must NOT restart it.
    if (idleDrain !== true) {
      this.situReenter();
      // [P3-S21-07] The same EventMgr_tickEvent @0x4bf60/@0x4bfc8/@0x4bfd0
      // completion calls GameFrame_SetElementFunc @0x503b8, the sole caller of
      // MyTimer_setFrameRateDefault @0x7e914: the event-to-room handoff
      // re-applies the configured default rate (also after a resume forced the
      // 20 fps menu rate). An idle re-drain is not an element entry.
      this._elementEnterSeq = (this._elementEnterSeq | 0) + 1;
    }
    // [rop3-parity-lifecycle] EventMgr_tickEvent @0x4bfd0: a finished script
    // with `_mapToLoad < 0` runs GameFrame_SetElementFunc and branches BACK to
    // the [em+0x502] test @0x4bfa4 -> LoadFrame_setLoadWhat(5) @0x4bfb8 (MAIN
    // MENU). Every op28 in the pack is a script's LAST op (26 ending/death
    // tails), so the hand-off fires once per latch (the frame is gone after
    // lw5 natively; _roP3LeaveIssued keeps idle re-drains from re-raising it).
    if (this.game.leaveToScene !== 0 && !this._roP3LeaveIssued) {
      this._roP3LeaveIssued = true;
      this.effects.push({ type: 'sceneResources', mapId: this.mapId, loadWhat: 5 });
    }
  }

  /* [rop3-parity-lifecycle] A fresh run's RAM, exactly the native run-start
   *  chain: `GameData_initDGameData @0x4d87c` (frame flags, timers, map 0,
   *  hero 0, tick alarm -1, goal -1, every dg bank at its init fill, the
   *  @0x4d8b0 MiniGame_Ana_CreateNumber key), `GameData_initKGameData
   *  @0x4d5dc` (clearCnt/counters 0, every kg bank 0, _lPlayTime 0,
   *  _lRankTime = 0x15752618) and `EventMgr_initValue` (@0x4a980 strb #0
   *  [em+0x502]). The persistent ending bits live in `profile` (the port's
   *  kg_h endings owner) and are NOT touched here — the host wipes them only
   *  on the mode-0/3 paths. Any parked wait is discarded with the old run
   *  (LoadFrame lw5 releases the GameFrame/EventMgr wholesale). */
  /** @this {any} */
  resetRoP3Run() {
    this.effects = [];
    this.game = createGameState({ clearCount: 0 });
    this.resetTransient();
    this._rop3Loader = null;
    extendRoP3State(this.game);
    this.game.heroChar = 0;
    this.game.useDataChar = 0;
    this.game.rankTimeMs = 0x15752618; // initKGameData @0x4d6f8/@0x4d708
    this.game.analogKey0 = roP3AnalogKeyFromRng(/** @param {any} lo @param {any} hi */ (lo, hi) => this.rng(lo, hi));
    this.autoText = null;
    this._rop3Stage = null;
    this.screenFx = { kind: 0, frames: 0 };
    this.evtFx = EVF.createEvtFx(); // _eventManager +0x5a0..+0x5cf (tone / mosaic)
    if (this.evtFx) this.evtFx.policy = this.patchPolicy ?? null;
    this.evtLayers = EVT3.createEvtLayers3(); // released resource layers (releaseRes @0x4a8f0)
    this.closeUpLoad = null; // [P3-C22] transient, never serialized
    // [P3-C05] a run starts from a released GameFrame (LoadFrame @0x6d984 /
    // the map release above): no live slot; the stale bytes stay (process RAM).
    rop3FreeAllEvtSpr(this.evtSpr);
    this.evtSprFrame = null;
    // [P3-C06] a run starts from a released GameFrame (releaseRes @0x4a8f4)
    this.offscreenMode = 0;
    this.offscreenLoad = null;
    this.seeTimeFrame = null; // [P3-C07] releaseRes -> freeEvtEffSeeTime @0x4a910 (state 0xff above)
    this.pendingMapId = null;
    this._parSets = []; // [P3-C10] a released GameFrame holds no par set
    this._parFirstDraw = false;
    this.world3EffFrame = null; // [P3-C08] (effDraw is process RAM: not reset)
    this._roP3LeaveIssued = false;
    this.game.timerFlag29 = 0; // initDGameData @0x4d88c
    this._rebuildSrc();
    return this.game;
  }

  // ---- function stream: 107 opcodes ----

  /** Execute one instruction. Returns 1 = keep pumping this frame, 0 = the
   *  wait owns the queue (resume next opcode next frame). Unknown opcode ->
   *  halt, never skip. 
 * @param {any} entry
 * @param {any} ins
 * @this {any}
 */
  execute(entry, ins) {
    const op = ins.opcode;
    const operands = Array.from(ins.operands ?? []);
    const diag = { chunkId: entry.id, offset: ins.offset, opcode: op };
    const g = this.game;
    entry.pc += 1;
    if (op === -1) {
      if (ins.escape === true) {
        // doInterpreteScript @0x4b50c 3-byte escape (native inert at the
        // default handler; zero corpus occurrences under the frozen table).
        this.effects.push({ type: 'funcEscape', mapId: this.mapId, opcode: -1, operands });
        // [rop3-parity-vm] doInterpreteScript @0x4b50c-0x4b520: the SECOND
        // escape byte is tested (`tst r0,#0xff` after two Token_getByte);
        // zero -> onFunctions(-1) -> out-of-range default -> skip epilogue
        // @0x4ae44 (ev[8] := -1, a one-frame yield unless skipping); non-zero
        // -> straight on to the next opcode.
        if ((operands[1] ?? 0) === 0) { g.latchedOpcode = -1; return this._skipEpilogue(); }
        return 1;
      }
      this.halt({ message: `Game(rop3): malformed instruction at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`, ...diag });
      return 0;
    }
    if (op > 106) {
      // [rop3-parity-vm] onFunctions default arm @0x4ac84: ev[8] := the byte
      // (strb @0x4ac74; tickMovie reads it signed -> class none), no
      // operands, skip epilogue @0x4ae44 — a one-frame yield unless skipping.
      g.latchedOpcode = s8(op);
      this.effects.push({ type: 'funcOutOfRange', mapId: this.mapId, opcode: op });
      return this._skipEpilogue();
    }
    if (ROP3_SKIP_STOP_OPS.includes(op) || op === 72) this.skipping = false; // EventMgr_stopSkip
    g.latchedOpcode = op; // interp+8 — the wait key for tickMovie
    const handler = (/** @type {any} */ (ROP3_OPCODE_HANDLERS))[op];
    if (handler) return handler(this, op, operands, diag, entry);
    return this._executeSwitch(op, operands, diag);
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opFocus(op, operands, _diag) {
    const g = this.game;
    // Not modelled (Objects_getEvtObjCol focus); still parks on the
    // tickMovie 'eff' class like every map op (epilogue @0x4ae44).
    g.focus = { kind: u8(operands[0]), index: s8(operands[1]) };
    this.effects.push({ type: 'focus', mapId: this.mapId, kind: u8(operands[0]), index: s8(operands[1]) });
    return this._world3Wait(op);
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opMovePos(op, operands, _diag) {
    // [rop3-parity-room] x/y = UM_ByteToInt16 (@0x45f20/@0x45f34); the
    // extra byte is the UNSIGNED em+0x12 (`ldrb` @0x45f64) passed as s8.
    const x = i16(operands[0], operands[1]);
    const y = i16(operands[2], operands[3]);
    const extra = s8(u8(operands[4]));
    const w = this.world3;
    if (op === 1) W3.mapSetEvtDirectCamera(w, x, y);
    else if (op === 2 || op === 3) W3.mapSetEvtSmoothCamera(w, x, y, extra, op === 3 ? 1 : 0);
    else if (op === 4) W3.mapSetZoomIn(w, x, y, extra);
    else if (op === 8) { W3.cursorMoveDirectX(w, x); W3.cursorMoveDirectY(w, y); }
    else W3.cursorSetNextMove(w, 1, x, y, extra);
    this.effects.push({
      type: op === 8 ? 'cursorDirect' : op === 9 ? 'cursorNextMove' : 'movePos', mapId: this.mapId, opcode: op,
      x, y, extra: op === 1 || op === 8 ? null : extra, flag: op === 2 ? 0 : op === 3 ? 1 : null,
    });
    return op === 3 ? 1 : this._world3Wait(op);
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opZoomOut(op, operands, _diag) {
    W3.mapSetZoomOut(this.world3, s8(u8(operands[0])));
    this.effects.push({ type: 'zoomOut', mapId: this.mapId, value: u8(operands[0]) });
    return this._world3Wait(op);
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opFlashLight(op, operands, _diag) {
    const g = this.game;
    g.flashlight = s8(u8(operands[0])) === 1;
    W3.mapSetFlashLight(this.world3, g.flashlight ? 1 : 0);
    this.effects.push({ type: 'flashLight', mapId: this.mapId, on: g.flashlight });
    return 1;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opFlashZoom(op, operands, _diag) {
            // the %100 is on the SIGNED byte (`ldrsb r3,[r6,#0xf]` @0x4b398)
    const zoom = s8(((s8(u8(operands[1])) % 100) + 256) & 0xff);
    const on = s8(u8(operands[0])) === 1;
    W3.mapSetFlashLightZoom(this.world3, on ? 1 : 0, zoom);
    this.effects.push({ type: 'flashZoom', mapId: this.mapId, on, zoom });
    return this._world3Wait(op);
  }

  /** @this {any} @param {any} _op @param {any} _operands @param {any} _diag */
  _opMoveCenter(_op, _operands, _diag) {
    W3.cursorMoveCenter(this.world3, 0);
    this.moveCenter();
    return 1;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opFrameDelay(op, operands, _diag) {
    const g = this.game;
             // step 15 (m): tickMovie decrements the s32 per frame,
             // releases <= 0). 4373 corpus uses — the pacing op.
    const n = s8(operands[0]);
    g.frameDelay = n;
    this.effects.push({ type: 'frameDelay', mapId: this.mapId, frames: n });
    if (n > 0 && !this.skipping) {
      this.delayTicks = n;
      this.wait = 'delay';
      return 0;
    }
    // [rop3-parity-vm] arm @0x4b2ec ends `b 0x4ae44` (skip epilogue):
    // n <= 0 still yields one frame (tickMovie @0x4a08c: [em+4]-1 <= 0
    // -> not busy the next frame).
    return this._skipEpilogue();

  // ================= effect images (14..17) =================
  // [rop3-parity-vm] EventMgr_setEffectImage @0x4ab48 return -> the
  // onFunctions arm @0x4b2dc-0x4b2e8: `cmp r0,#0; moveq r5,r0; bne
  // 0x4ae44 (skip epilogue); b 0x4ae54`. op14 (freeAllSpr @0x4ac48) and
  // op15 (changeMotEvtSpr @0x4ac3c) return 0 -> ALWAYS a one-frame yield
  // (tickMovie class none). op16 stopSkip's (@0x4ab80) first, so both of
  // its exits yield (b2!=0 -> 0 @0x4abbc; b2==0 -> [em+0x501]=1 and 1 ->
  // epilogue with the skip byte already 0). op17 sets [em+0x501]=1
  // (@0x4ac0c) and takes the skip epilogue (yield unless skipping).
  }

  /** @this {any} @param {any} op @param {any} _operands @param {any} _diag */
  _opFreeAllSpr(op, _operands, _diag) {
    rop3FreeAllEvtSpr(this.evtSpr);
    this.effects.push({ type: 'effectImage', mapId: this.mapId, opcode: op, freeAll: true });
    return this._yieldFrame();
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opChangeMotSpr(op, operands, _diag) {
    rop3ChangeMotEvtSpr(this.evtSpr, operands[0], operands[1], operands[2]);
    this.effects.push({ type: 'effectImage', mapId: this.mapId, opcode: op, operands });
    return this._yieldFrame();
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opLoadEvtSpr(op, operands, _diag) {
    this._loadEvtSpr(operands.slice(0, 4));
    this.effects.push({ type: 'effectImage', mapId: this.mapId, opcode: op, operands });
    if (s8(operands[2]) === 0) this.evtSpr.flag = 1; // [em+0x501] = 1 @0x4ac0c (b2 == 0, @0x4abb8)
    return this._yieldFrame();
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opLoadEvtSprTwice(op, operands, _diag) {
    this._loadEvtSpr(operands.slice(0, 4));
    this._loadEvtSpr(operands.slice(4, 8));
    this.effects.push({ type: 'effectImage', mapId: this.mapId, opcode: op, operands });
    this.evtSpr.flag = 1; // @0x4ac08-@0x4ac0c
    return this._skipEpilogue();

  // ================= gameover (18) — the full op18 contract =================
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opGameOver(op, operands, _diag) {
    const g = this.game;
    // stopSkip (done above) -> Token_get(1) -> id = arg %100 (quotient
    // discarded; all 53 corpus args < 100) -> interp[0x505] = id (no
    // reader anywhere — the id selects no per-kind gameover) ->
    // GameData_setSwitchEndOn(id) WITH the ItemData_getEndSection
    // cascade -> EventMgr_loadGameOver -> yield (0x4ae44 class).
    const raw = u8(operands[0]);
    const endingId = raw % 100;
    g.gameOverId = endingId;
    this.effects.push({ type: 'gameover', mapId: this.mapId, gameOverId: endingId, interp505: endingId });
    this._unlockEnding(endingId, { via: 'op18' });
    this.pendingRequest = { type: 'gameover', id: endingId };
    this.wait = 'gameover';
    return 0;

  // ================= hero / roster (19, 26, 27) =================
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opHeroChar(op, operands, _diag) {
    const g = this.game;
    // [rop3-parity-vm] arm @0x4b28c: `ldrsb r3,[em,#0xe]` + the signed
    // smull %100 ladder (@0x4b2a0-0x4b2c8, C truncation, s8 result);
    // GameData_setHeroChar @0x4c8bc strb's _iCurPlayerIdx, initUseChar
    // @0x4c8d8 mirrors it into _useData+3, then the tail
    // GameData_setSwitchTimeCharOn @0x4c870 raises _switchTimeLineChar
    // [ShowCharArrayIdx(id)] (table @0x9fec4 {0:0,2:1,4:2,9:3}).
    g.heroChar = (s8(operands[0]) % 100) & 0xff;
    g.useDataChar = g.heroChar; // GameData_initUseChar @0x4c52c mirrors _iCurPlayerIdx
    const tIdx = rop3ShowCharArrayIdx(g.heroChar);
    if (tIdx >= 0) setRoP3SaveBankByte(g, 'timelineCharBytes', tIdx, 1);
    this.effects.push({ type: 'heroChar', mapId: this.mapId, id: g.heroChar, useDataChar: g.useDataChar });
    return 1;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opEffDrawOn(op, operands, _diag) {
             // (`lsl #24; cmp #0x11000000; bgt` @0x4b268-@0x4b270) -> @0x4b448: [em+0x454] :=
             // min(s8 b0, 100) (@0x4b454-@0x4b45c), [em+0x456] := 0 (@0x4b464); else [em+0x454] :=
             // 0x00ff (@0x4b27c/@0x4b280), [em+0x456] := b0 (@0x4b284). r5 = 1 (@0x4b24c): never
             // yields. EventMgr_Render redraws while it is set (@0x4c298-@0x4c2bc). Corpus: 4 sites,
             // all b0 = 17 (63/3, 65/5, 76/2, 86/2), each closed by op21 in its chunk.
    const b = u8(operands[0]);
    this.effDraw = s8(b) > 0x11 ? { on: 1, alpha: Math.min(s8(b), 100), effect: 0 } : { on: 1, alpha: 0x00ff, effect: b };
    this.effects.push({ type: 'effDraw', mapId: this.mapId, on: true, effect: s8(this.effDraw.effect), alpha: this.effDraw.alpha });
    return 1;
  }

  /** @this {any} @param {any} _op @param {any} _operands @param {any} _diag */
  _opEffDrawOff(_op, _operands, _diag) {
    this.effDraw = { ...this.effDraw, on: 0 };
    this.effects.push({ type: 'effDraw', mapId: this.mapId, on: false });
    // [rop3-parity-vm] arm @0x4b238 ends `b 0x4ae44`: skip epilogue.
    return this._skipEpilogue();
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opMiniMapOn(op, operands, _diag) {
    const g = this.game;
    g.isMiniMapOn = u8(operands[0]) === 1 ? 1 : 0;
    this.effects.push({ type: 'minimapOn', mapId: this.mapId, on: g.isMiniMapOn === 1 });
    return this._yieldFrame();
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opMinigameReq(op, operands, _diag) {
    const g = this.game;
             // return 0; NEXT tickEvent runs MiniGame_LoadMiniGame and
             // initTemp. Two-stage exactly like RoP2's op18/20 pair, merged.
    g.miniReq = { id: s8(operands[0]), backImgIdx: s8(operands[1]) };
    this._rop3Stage = { kind: 'minigame', id: s8(operands[0]), backImgIdx: s8(operands[1]) };
    this.effects.push({ type: 'minigameRequest', mapId: this.mapId, id: g.miniReq.id, backImgIdx: g.miniReq.backImgIdx });
    return this._yieldFrame();
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opDeferredEvent(op, operands, _diag) {
             // initNewTemp + checkAndDoEvent(0xFF, u8 id) — a tail
             // dispatch into another condition chunk. 254 sites, 29 ids.
    this._rop3Stage = { kind: 'event', id: u8(operands[0]) };
    this.effects.push({ type: 'deferredEvent', mapId: this.mapId, eventId: u8(operands[0]) });
    return this._yieldFrame();
  }

  /** @this {any} @param {any} _op @param {any} _operands @param {any} _diag */
  _opNoSave(_op, _operands, _diag) {
    const g = this.game;
    // _isNoSave @0xbcc1c := 1, the special-route flag. Its ONLY reader is the
    // manual save (SysMenu_select row 1 @0x5677c -> the 0x14 refusal); op95's
    // QuickSave_OnMsgOpen(1) never reads it. Cleared only by GameFrame_loadRes
    // @0x50e80 at LoadFrame lw3 (boot.js enterScene) — never by a door, op61
    // or a minigame exit (lw4 GameFrame_changeLoadRes @0x50d48).
    g.noSave = true;
    this.effects.push({ type: 'noSave', mapId: this.mapId });
    return 1;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opPassCharSet(op, operands, _diag) {
    const g = this.game;
    const id = s8(operands[0]) % 100;
    if (id >= 0 && id < ROP3_CAPACITIES.passChar) {
      const bank = g.passCharBytes;
      bankSet2(bank, id, 1);
    }
    // [rop3-parity-vm] GameData_setSwitchPassChar @0x4c800 tail: value 1
    // AND ShowCharArrayIdx(id) != -1 (@0x4c834-0x4c864) ->
    // GameData_setSwitchShowCharOn @0x4c7b4: _switchShowChar[idx] = 1.
    const sIdx = rop3ShowCharArrayIdx(id);
    if (sIdx >= 0) setRoP3SaveBankByte(g, 'showCharBytes', sIdx, 1);
    this.effects.push({ type: 'passChar', mapId: this.mapId, charId: id, value: 1 });
    return 1;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opPassCharClear(op, operands, _diag) {
    const g = this.game;
    const id = s8(operands[0]) % 100;
    if (id >= 0 && id < ROP3_CAPACITIES.passChar) {
      bankSet2(g.passCharBytes, id, 0);
    }
    this.effects.push({ type: 'passChar', mapId: this.mapId, charId: id, value: 0 });
    return 1;

  // ================= wait latches / minimap / misc (20..25, 28) =================
  }

  /** @this {any} @param {any} _op @param {any} _operands @param {any} _diag */
  _opLeaveToScene(_op, _operands, _diag) {
    const g = this.game;
    // case 28: native op 28 @0x4b12c writes ONLY interp[0x502] (=1) and calls
    // SM_ReleaseBgSnd @0x8a410; it does NOT touch the BGM gate
    // (_isOnOffBg @0xbf2ec). No g.bgmEnabled write (stray, deleted; the
    // gate lives in the audio policy, never game state).
    g.leaveToScene = 1;
    this.effects.push({ type: 'bgmStop', mapId: this.mapId });
    return this._yieldFrame();

  // ================= deferred ops (23, 24, 61) =================
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opSeeTime(op, operands, _diag) {
    // [rop3-parity-vm] @0x42ae4: b0 == 0 -> [em+0x5d4] = 0xff (free);
    // else 5d6 = b1, 5d7 = b2, 5d5 = 0, 5d4 = 0 (the clock face).
    const st = this._seeTime();
    if (u8(operands[0]) === 0) st.state = 0xff;
    else { st.hour = u8(operands[1]); st.min = u8(operands[2]); st.counter = 0; st.state = 0; }
    this.effects.push({ type: 'evtEffSeeTime', mapId: this.mapId, a: u8(operands[0]), b: s8(operands[1]), c: s8(operands[2]) });
    return this._yieldFrame(); // epilogue after stopSkip; tickMovie class 29 = none
  }

  /** @this {any} @param {any} _op @param {any} _operands @param {any} _diag */
  _opStaffRoll(_op, _operands, _diag) {
    // stopSkip (done above) -> EventMgr_loadStaff @0x46120: arms the
    // slot-30 staff-roll wait (tickMovie @0x49d48 slot 30 is BUSY while
    // _eventManager[0x5c9] != 0; freeStaff @0x46120 writes 0). The
    // interpreter parks on wait='credits' with a pending staff-roll
    // request — the twin of the op18 gameover park (slot 18, freed only
    // when freeGameOver writes 0xFF to em[0x503]). ONLY resolveCredits()
    // releases it, never a frame yield.
    this.effects.push({ type: 'staffRoll', mapId: this.mapId });
    this.pendingRequest = { type: 'credits' };
    this.wait = 'credits';
    return 0;

  // ================= timers (31..34) — unit is SECONDS =================
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opTimerOn(op, operands, _diag) {
    const g = this.game;
    const secs = i16(operands[0], operands[1]);
    const style = u8(operands[2]);
    // the cell stores the FLAG, not the raw operand (GameFrame_TimerOn
    // @0x501a8 strb [r4,#0x29] of the arg the op31 handler normalized:
    // `cmp r2,#1 / movne r2,#0 / moveq r2,#1 @0x45ba8-@0x45bb0`) — the
    // drawTimer paint gate @0x5131c sees style==1 only.
    if (secs > 0) this._roP3TimerOn(g.timer2, secs * ROP3_MS_PER_SECOND, style === 1 ? 1 : 0);
    else this._roP3TimerOff(g.timer2);
    this.effects.push({ type: 'timer', mapId: this.mapId, seconds: secs, style, limitMs: g.timer2.limitMs });
    return 1;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opTimerPlus(op, operands, _diag) {
    const g = this.game;
             // GameFrame_TimerTimePlus @0x51d2c touches the CHAPTER limit
             // ONLY (@0x51d40 ldrd / @0x51d64 strd — the +0x58 selector
             // gates just the pause); the tail runs ONLY on a STRICTLY
             // negative result (@0x51d6c blt — exact 0 pops silent). Tick
             // disarmed -> TimerGameOver (@0x51d84 beq -> @0x51df0 b
             // @0x502e8); tick armed -> pause the SELECTED clock +
             // intact dispatch + disarm-iff-post-tick<=0 (TimePlus's own
             // hit rule @0x51dbc-0xd0, no threshold compare).
    const secs = i16(operands[0], operands[1]);
    const sign = u8(operands[2]);
    const delta = s8(u8(secs * (sign !== 0 ? 1 : -1)));
    const c = g.timer2;
    c.limitMs += delta * ROP3_MS_PER_SECOND;
    this.effects.push({ type: 'timerPlus', mapId: this.mapId, deltaSeconds: delta, limitMs: c.limitMs });
    // ORIGINAL-BUG P3-S02-R2-V02: GameFrame_TimerTimePlus @0x51d60 tests only high word; exact zero returns at 0x51d70 without expiry, and GameFrame_drawTimer @0x513f4 treats limit 0 as stopped.
    if (this._shouldExpireTimerTimePlus(c.limitMs)) {
      if (g.tickTimeS === -1) this._fireRoP3TimerExpiry();
      else this._fireTimerAlarm(g.rTimerOn ? g.rTimer : g.timer2, { rearm: 'timeplus' });
    }
    return 1;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opRTimer(op, operands, _diag) {
    const g = this.game;
             // frame+0x58 selector, RTimerOff clears it. The stop arm
             // splits on the score flag (@0x45bf8 ble -> @0x45c60 moveq
             // r0,#0 for secs==0 / @0x45c64 movne r0,#1 for secs<0) and
             // NEVER takes the cell-zeroing _roP3TimerOff path.
    const secs = i16(operands[0], operands[1]);
    if (secs > 0) {
      this._roP3TimerOn(g.rTimer, secs * ROP3_MS_PER_SECOND, 0);
      g.rTimerOn = true;
    } else {
      this._roP3RTimerOff(secs < 0);
    }
    this.effects.push({ type: 'rTimer', mapId: this.mapId, seconds: secs, limitMs: g.rTimer.limitMs, on: g.rTimerOn });
    return 1;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opTimerAlarm(op, operands, _diag) {
    const g = this.game;
             // SECONDS, _iTimerTickEvtNum = u8 chunk id; written
             // unconditionally (drawTimer @0x51334 consumes it).
    g.tickTimeS = i16(operands[0], operands[1]);
    g.tickEvtNum = u8(operands[2]);
    this.effects.push({ type: 'timerAlarmArm', mapId: this.mapId, seconds: g.tickTimeS, eventId: g.tickEvtNum });
    return 1;

  // ================= items (36..38) =================
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opEvtWrapTime(op, operands, _diag) {
    // [rop3-parity-vm] @0x42a74: 5d4 = 10, 5d5 = 0, 5d6/5d7 = a/b,
    // 5f6/5f7 = c/d (the landing time), 5d8 = 3. tickMovie class 35
    // @0x4a038 holds the script while 5d4 != 0xff; drawEvtEffSeeTime
    // walks 10 -> 11 -> 12 -> free (139 event frames, Unicorn-verified).
    const st = this._seeTime();
    st.state = 10; st.counter = 0;
    st.hour = u8(operands[0]); st.min = u8(operands[1]);
    st.toHour = u8(operands[2]); st.toMin = u8(operands[3]);
    st.sec = 3;
    this.effects.push({ type: 'evtEffWrapTime', mapId: this.mapId, args: operands.map(s8) });
    if (this.skipping) return 1;
    this.screenFx = { kind: 35, frames: 0, seeTime: true };
    this.wait = 'screenFx';
    return 0;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opItemScriptRemove(op, operands, _diag) {
    const g = this.game;
    // [rop3-parity-vm] EventMgr_removeItem @0x45a40 `cmp r0,#0xc7; bxhi lr`
    // (ids > 199 remove nothing) -> Item_removeItemIndex @0x6972c (u8 id,
    // every matching slot 15..0); Cursor_setItemCursor(-1,0) @0x45ae0
    // only DOWNGRADES a type-1 cursor (@0x35ac4-0x35aec; type 2 keeps its
    // type); then GameData_initUseData @0x4f678.
    const type = u8(operands[0]);
    if (type <= 0xc7) g.itemSlots = g.itemSlots.filter(/** @param {any} slot */ (slot) => slot !== type);
    this._liveSetItemCursor(-1, 0); // Cursor_setItemCursor(-1,0) @0x45ae0 (downgrade only)
    g.useData = [-1, -1];
    g.useDataChar = Number.isInteger(g.heroChar) ? g.heroChar : 0;
    this.effects.push({ type: 'itemScript', mapId: this.mapId, opcode: op, item: type });
    return 1;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opAcquireItem(op, operands, _diag) {
    const g = this.game;
             // popup even when it fails (RoP2 op31 disposition reused).
    const packed = u8(operands[0]);
    // [rop3-parity-vm] EventMgr_increaseItem @0x45a54 `cmp r0,#0xc7; bls`:
    // an id > 199 inserts nothing, opens NO popup and plays nothing; the
    // arm then takes the skip epilogue (@0x4b050 b 0x4ae44).
    if (packed > 0xc7) return this._skipEpilogue();
    const inserted = g.itemSlots.length < ROP3_ITEM_SLOT_COUNT ? (g.itemSlots.push(packed), true) : false;
    this.effects.push({ type: 'acquire', mapId: this.mapId, item: packed, inserted, via: 'op37' });
    return this._openRoP3Popup(0, { itemId: packed }, { arg: packed });
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opInsertItem(op, operands, _diag) {
    const g = this.game;
    // [rop3-parity-vm] the arm passes (s16)(s8)b0 (@0x4b030-0x4b03c) but
    // Item_insertItem @0x69510 stores `and r4,r4,#0xff` (@0x6953c): the
    // bag holds the UNSIGNED id (146 stays 146, never -110 — cond 5's
    // haveItem and op36's removal compare the u8).
    const type = u8(operands[0]);
    const before = g.itemSlots.length;
    if (before < ROP3_ITEM_SLOT_COUNT) g.itemSlots.push(type);
    this.effects.push({ type: 'acquire', mapId: this.mapId, item: type, inserted: g.itemSlots.length !== before });
    return 1;

  // ================= objects (39..43) — dg_u switch banks (obj-door-banks-never-written) =================
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opObjMotion(op, operands, _diag) {
    const g = this.game;
             // + the dispatcher's tail bank writes (@0x457a8 width-4 case):
    this.effects.push({ type: 'objScript', mapId: this.mapId, opcode: op, operands });
    const kind = u8(operands[0]);
    const index = s8(u8(operands[1]));
    const action = s8(u8(operands[2]));
    // [rop3-parity-room] Objects_setMotion(b0, s8 b1, s8 b2, s8 b3) @0x457d0:
    // the hold byte + frame resets the room painter animates from.
    if (kind === 1 || kind === 3) this._objSetMotion3(kind, index, action, s8(u8(operands[3] ?? 0)));
    if (kind === 1) { // kind1 -> tail b GameData_setSwitchTopObjMot @0x4d1e4
                     // (arm @0x457e8: r0 = u8(b1), value s8(b2); 2-bit
                     // setSwitch @0x4c620, id = fileIdx*10 + u8(b1), cap 0x225)
      g.topObjMot = g.topObjMot ?? [];
      g.topObjMot[u8(operands[1])] = action;
      const motId = rop3SwitchBankId(this._mapFileIdx(), u8(operands[1]), 10, 0x225);
      if (motId >= 0) bankSet2(g.topObjMotBytes, motId, action);
    } else if (kind === 3 && index >= 0) {
      // Objects_setMotion @0x83694 kind-3 branch: `strb r2,[record,#0x17]`
      // @0x836ec writes the collision-action byte the tap resolver reads
      // (Objects_getEvtObjCol @0x83800 kind 3 -> ldrsb [record,#0x17]).
      g.spriteMotions = g.spriteMotions ?? {};
      g.spriteMotions[index] = action;
      // kind3 -> arm @0x459bc tail b GameData_setSwitchNorObj @0x4d0d0:
      // 2-bit setSwitch, id = fileIdx*20 + u8(b1) (getMapSwitchNorObj
      // @0x4d0ac mov #0x14), cap 0x440+0xb @0x4d0f0.
      const norId = rop3SwitchBankId(this._mapFileIdx(), u8(operands[1]), 20, 0x44b);
      if (norId >= 0) bankSet2(g.norObjBytes, norId, action);
    }
    return 1;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} diag */
  _opDoorExist(op, operands, diag) {
             // GameData_setSwitchDoorExist @0x4d42c (_switchDoorExist bit at
             // fileIdx*10 + index; the value is already 0/1 via
             // `subs r1,r1,#0; movne r1,#1` @0x458dc-e0).
    const index = mod100(u8(operands[0]));
    const exist = u8(operands[1]) !== 0;
    if (index >= 0) {
      const door = this.doorSlot(index, diag);
      door.state = door.state ?? 0;
      door.exist = exist;
      this._setDoorExistSwitchBit(index, exist);
    }
    this.effects.push({ type: 'doorExist', mapId: this.mapId, index, exist });
    return 1;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opObjMove(op, operands, _diag) {
    this.effects.push({ type: 'objMove', mapId: this.mapId, opcode: op, operands });
    return 1;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opObjShow(op, operands, _diag) {
    const g = this.game;
             // r0 = ldrb b0, r1 = ldrsb b1 @0x45770-74) + the kind switch on
             // ldrsb b0 @0x45788: kind1 -> tail b GameData_setSwitchTopObj
             // @0x4d16c (arm @0x459e4, cap 0x224+1), kind4 -> @0x4d318 zone
             // (arm @0x45a0c, cap 0x4b0+9, base ×22 @0x4d300), kind5 ->
             // @0x4d27c par (arm @0x45994, cap 0x110+2, base ×5 @0x4d26c).
             // EVERY OTHER kind just pops @0x457a4 — NO _switchNorObj write
             // (the nor bank belongs to op39's action, @0x459bc). The op
             // ALSO writes the live g.objShow the host tap resolver reads
             // (app.js rop3WorldObjects `3:${i}`) — previously a total no-op,
             // and the zone record's show (z.enabled) for kind 4.
    const kind = u8(operands[0]);
    const index = s8(u8(operands[1]));
    const show = u8(operands[2]) === 1;
    const key = `${kind}:${index}`;
    g.objShow = g.objShow ?? Object.create(null);
    g.objShow[key] = show;
    if (kind === 1) {
      const id = rop3SwitchBankId(this._mapFileIdx(), u8(operands[1]), 10, 0x225);
      if (id >= 0) bankSet1(g.topObjBytes, id, show ? 1 : 0);
    } else if (kind === 4) {
      if (index >= 0 && g.zones?.[index]) g.zones[index].enabled = show; // Objects_setShow(4) @0x45770 -> _cEvtZone +0xa (@0x8368c), the byte Cursor_checkObject's zone loop reads
      const id = rop3SwitchBankId(this._mapFileIdx(), u8(operands[1]), 22, 0x4b0 + 9);
      if (id >= 0) bankSet1(g.zoneObjBytes, id, show ? 1 : 0);
    } else if (kind === 5) {
      const id = rop3SwitchBankId(this._mapFileIdx(), u8(operands[1]), 5, 0x110 + 2);
      if (id >= 0) bankSet1(g.parObjBytes, id, show ? 1 : 0);
    }
    this.effects.push({ type: 'objShow', mapId: this.mapId, opcode: op, operands, key, kind, index, show });
    return 1;

  // ================= battle (44..47) — NEW family =================
  }

  /** @this {any} @param {any} op @param {any} _operands @param {any} _diag */
  _opReleaseFaceData(op, _operands, _diag) {
    rop3FaceReleaseAllData(this.faces3); // @0x436e0 (via EventMgr_onFunctions @0x4afb8)
    this.effects.push({ type: 'faceData', mapId: this.mapId, opcode: op });
    return 1;
  }

  /** @this {any} @param {any} _op @param {any} _operands @param {any} _diag */
  _opInitTextBox(_op, _operands, _diag) {
    const g = this.game;
    g.textAuto = 0;
    this.autoText = null; // [P3-C46] initTextBox @0x4afb0: [em+0x86] := -1 (@0x48bb4)
    this._initTextBoxClock(); // initTextBox @0x4afb0 -> MainFrame_Get()[0] := 0
    this.effects.push({ type: 'initTextBox', mapId: this.mapId });
    return this._yieldFrame();

  // ================= title banner (62) =================
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opDeferredMap(op, operands, _diag) {
             // RoP2's op46 deferred machinery reused verbatim (pending
             // map + one-tick yield + postDrain enter).
    this.pendingMapId = u8(operands[0]);
    this.effects.push({ type: 'transition', mapId: this.mapId, targetMapId: this.pendingMapId, via: 'op61' });
    return this._yieldFrame();

  // ================= event effects (29, 35) =================
  }

  /** @this {any} @param {any} _op @param {any} _operands @param {any} _diag */
  _opTitleBanner(_op, _operands, _diag) {
    const g = this.game;
             // interpreter (RoP2-proven), until the byte goes negative.
    // GameFrame_loadTitleImg @0x4fbe0: DM_makeOffScreenBuffer @0x4fc1c,
    // Map_drawMap(0) @0x4fc20/@0x4fc24 (a REAL draw: par idles + the
    // draw-side cell steps), DM_BoxBlurLCD(lcd,1) @0x4fc38, THEN the state
    // byte ([em+0x41d] @0x4fc58). The event frame's own Map_drawMap
    // @0x4c294 is a second draw in the same frame.
    this.extraRoomDraw(0);
    g.titleBannerStep = 0;
    this.effects.push({ type: 'titleImg', mapId: this.mapId, bannerStart: true });
    this.wait = 'title';
    return 0;

  // ================= screen effects (63..86) =================
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opPlayBg(op, operands, _diag) {
    const g = this.game;
    const bgm = s8(u8(operands[0]));
    g.bgmId = bgm;
    g.bgmEnabled = bgm >= 0 ? 1 : 0;
    g.selectedBgm = bgm >= 0 ? bgm : 255;
    this.effects.push({ type: 'bgm', mapId: this.mapId, bgm, release: bgm < 0 });
    return 1;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opPlayEff(op, operands, _diag) {
    this.effects.push({ type: 'sound', mapId: this.mapId, a: s8(u8(operands[0])), b: 0 });
    return 1;

  // ================= setSwitch family (93..106) =================
  }

  /* [rop3-parity-vm] EventMgr_keyPressedInTextBox @0x48c20-0x48c2c: an OK
   *  is IGNORED while the dwell counter [em+0x80] > 0 (counted boxes). */
  /** @this {any} */
  advanceDialogue() {
    if (this.wait === 'dialogue' && this.dialogue && Number.isInteger(this.dialogue.dwell)
      && this.dialogue.dwell > 0 && !this.skipping) {
      return this.snapshot();
    }
    this.throwIfBlocked();
    if (this.skipping) return this.core.advanceDialogue();
    if (this.wait !== 'dialogue') {
      if (this.wait === null && this.dialogue === null && this._dialogueRetirePending === true) {
        return this.snapshot();
      }
      throw new Error(`advanceDialogue: not waiting for dialogue (wait=${this.wait})`);
    }
    if (this.select !== null) {
      throw new Error('advanceDialogue: select popup owns its body text; call respondSelect');
    }
    // EventMgr_keyPressedInTextBox @0x48c0c: when the fully revealed final page
    // is acknowledged, 0x48c68-0x48c84 tail-calls initTextBox @0x48b8c, clearing
    // textId/cursors and resetting MainFrame. It does NOT pump or interpret the
    // next action inside the key callback.
    // Script resumes on the next EventMgr_tickEvent @0x4bed4 frame when tickMovie
    // finds the cleared textbox.
    this.nativeWaitAck = null;
    this.dialogue = null;
    this.wait = null;
    this._initTextBoxClock();
    this._dialogueRetirePending = true;
    return this.snapshot();
  }

  /* The EventMgr frame after a dialogue OK: tickMovie @0x4bf08 finds the
   *  cleared textbox (textId -1) and @0x4bf6c runs EventMgr_tick; the interpreter
   *  pump belongs to THIS frame. Host slices call it at the frame head (never inside
   *  the key event); a direct VM tick runs it from _tickRoP3Core. */
  /** @this {any} */
  retireAckedDialogue() {
    if (this._dialogueRetirePending !== true) return false;
    this._dialogueRetirePending = false;
    if (this.wait !== null) return false;
    this._dialogueRetiredThisFrame = true;
    this.pump();
    return true;
  }

  /* EventMgr_keyPressedInTextBox @0x48c68-@0x48ccc. A fully read box
   *  tail-calls initTextBox @0x48b8c, or initBattleTextBox @0x48b10 when
   *  [em+0x74] is set (@0x48c70 bne @0x48cc8). Neither calls the interpreter.
   *  The next EventMgr_tickEvent (@0x4bf08 tickMovie, @0x4bf6c EventMgr_tick)
   *  dispatches the following instruction. Direct advanceDialogue stays
   *  immediate for headless drains. */
  /** @this {any} */
  acknowledgeDialogueClose() {
    this.throwIfBlocked();
    if (this.skipping) return this.snapshot();
    if (this.wait !== 'dialogue' || this.dialogue === null) return this.snapshot();
    if (this.select !== null) {
      throw new Error('acknowledgeDialogueClose: select popup owns its body text; call respondSelect');
    }
    this.dialogue = null;
    this._rop3DialogueClosed = true;
    this._initTextBoxClock(); // initTextBox @0x48bdc / initBattleTextBox @0x48b5c
    return this.snapshot();
  }

  /** True while the closing OK has cleared the box and the next tick still
   *  owns the dispatch. Keys in that gap see a dialogue wait with no text. 
 * @this {any}
 */
  dialogueClosePending() {
    return this._rop3DialogueClosed === true && this.wait === 'dialogue'
      && this.dialogue === null && this.skipping !== true;
  }

  /* [rop3-parity-vm] EventMgr_KeyPressed OK arm @0x497dc-0x497f4 for the op53
   *  close-up hold: clears [em+0x7c]; the NEXT frame's tickMovie (@0x4a070)
   *  frees the image and the script resumes. */
  /** @this {any} */
  releaseCloseUp() {
    this.throwIfBlocked();
    if (this.skipping) return this.snapshot();
    if (this.wait !== 'closeUp') throw new Error(`releaseCloseUp: not waiting on a close-up (wait=${this.wait})`);
    this.game.closeUpOn = 0;
    return this.snapshot();
  }

  /** Always-yield (r5=0) epilogue: one honest frame of pacing, nothing
   *  external clears it (tickNormal 'yield'). 
 * @this {any}
 */
  _yieldFrame() {
    this.wait = 'yield';
    return 0;
  }

  /* The shared onFunctions epilogue @0x4ae44-0x4ae50 (`ldrb r5,[em,#0x17];
   *  subs r5,r5,#0; movne r5,#1`): returns 1 (keep interpreting) only while
   *  the skip byte is set, else 0 — a one-frame yield whose next-frame
   *  tickMovie class (none for every caller of this helper) resumes it. */
  /* [rop3-parity-vm] EventMgr_setCursorType @0x45d4c, verbatim. Slot search
   *  @0x45d74-0x45da0: the first bag slot 0..15 whose s16 Item_getItem equals
   *  (s16)(s8)b1 (an empty slot reads -1), else -1.
   *   op12 b0==0 (@0x45e2c): Cursor_defTypeBefCursor + Cursor_changeHandCursor
   *     @0x361ac — GameData_initUseChar (useChar := hero), cursor item -1,
   *     Cursor_setCursorMot(0) (type 0). _useData+0 is NOT touched.
   *   op12 b0==1 (@0x45e48): slot found -> Cursor_changeItem(item, slot)
   *     @0x36174 (GameData_changeUseItem @0x4f6d4 + type 1).
   *   op10 (@0x45dc8): GameData_getCountEnableChar(0) @0x4c98c — the pass-
   *     char roster 0..9 minus the hero; s8 b0 must be listed AND the item
   *     found: changeItem, GameData_setUseChar(b0) @0x4cb18, then
   *     Item_setUseItemMode @0x69ca8. Any other case changes nothing. */
  /** @this {any} @param {any} op @param {any} operands */
  _roP3SetCursorType(op, operands) {
    const g = this.game;
    const b0 = s8(operands[0]);
    const want = s8(operands[1]);
    let slot = -1;
    for (let i = 0; i < 16; i += 1) {
      const item = i < g.itemSlots.length ? g.itemSlots[i] : -1;
      if (item === want) { slot = i; break; }
    }
    const hero = Number.isInteger(g.heroChar) ? g.heroChar : 0;
    const changeItem = () => {
      const item = slot < g.itemSlots.length ? g.itemSlots[slot] : -1;
      if (item === -1) return false; // Cursor_changeItem @0x3617c cmn r0,#1
      return this._liveChangeItem(item, slot); // changeUseItem @0x4f6d4 + setItemCursor + @0x3619c
    };
    let action = 'none';
    if (op === 12) {
      if (b0 === 0) {
        if (this.world3) W3.cursorDefTypeBefCursor(this.world3); // @0x45e3c
        this._liveChangeHandCursor(); // @0x361ac: initUseChar + ITEM:=-1 + setCursorMot(0,0,0); _useData+0 untouched
        action = 'hand';
      } else if (b0 === 1 && slot !== -1) {
        if (changeItem()) action = 'item';
      }
    } else {
      const enabled = [];
      for (let id = 0; id < 10; id += 1) {
        if (id === (hero & 0xff)) continue;
        if (bankGet2(g.passCharBytes ?? [], id) !== 0) enabled.push(id);
      }
      if (enabled.length > 0 && enabled.includes(b0) && slot !== -1) {
        changeItem();
        g.useDataChar = b0; // GameData_setUseChar @0x45eb4
        this.effects.push({ type: 'cursorType', mapId: this.mapId, op, action: 'useChar', cursorType: g.cursorType, useDataChar: g.useDataChar });
        setUseItemModeRoP3(this, 'op10');
        this._syncCursorTypeFromWorld(true); // [SB-04 mfix A-02] mode wrote the live block + game mirror
        return 1;
      }
    }
    this.effects.push({ type: 'cursorType', mapId: this.mapId, op, action, cursorType: g.cursorType, useDataChar: g.useDataChar });
    return 1;
  }

  /** @this {any} */
  _skipEpilogue() {
    if (this.skipping) return 1;
    return this._yieldFrame();
  }

  // ---- battle pair 44/45/46/47 (NEW) ----

  /* EventMgr_setObjScript op 40 @0x45810 -> Objects_setDoorState + GameData_setSwitchDoor. */
  /** @this {any} @param {any} operands @param {any} diag */
  _executeDoorStateOp(operands, diag) {
    const index = mod100(s8(operands[0])); // smull ladder @0x45838-@0x45850
    const rawState = s8(u8(operands[1])); // @0x45834 ldrsb r1,[r4,#0xf]
    const state = (rawState >= 0 && rawState <= 1) ? 1 - rawState : 0; // @0x45848 rsbs/movlo
    if (index >= 0) {
      const door = this.doorSlot(index, diag);
      door.state = state;
      this._setDoorSwitchBit(index, state === 1); // setBitSwitch: value==1
    }
    this.effects.push({ type: 'doorState', mapId: this.mapId, index, state, via: 'op40' });
    return 1;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} diag */
  _executeBattle(op, operands, diag) {
    const g = this.game;
    switch (op) {
      case 47: { // EventMgr_battleStart @0x4a0ec — releaseAllFaceData; create
                 // Gbm data; interp[0x76]=-1 (active UI kind) and the battle
                 // slots clear. Non-blocking (r5=1).
        rop3BattleStart(this.faces3); // @0x4a0ec (releaseAllFaceData @0x4a0f4 + the +0x76.. bytes)
        g.battle = { active: true, faces: [], uiKind: -1 };
        this.effects.push({ type: 'battleStart', mapId: this.mapId });
        return 1;
      }
      case 46: { // EventMgr_battleEnd @0x48a78
        rop3BattleEnd(this.faces3); // @0x48a78
        g.battle = null;
        this.effects.push({ type: 'battleEnd', mapId: this.mapId });
        return 1;
      }
      case 44: { // setTextBox_BattleTwo(s8 x7, u8 textId) @0x4a650 — NEW text
                 // box; last operand is the text id (arg roles otherwise
                 // unproven — documented). Blocking dialogue wait (group e).
                 // mode 9 (@0x4a2c0) with the two battle faces present =>
                 // wrap 116 (`mov r3,#0x74 @0x41da8`); [0xb8]=3.
        const textId = u8(operands[7]);
        const o44 = operands.map(s8);
        // cx 0: +0xd8 is kept CX-RELATIVE (native stores ldrsh _lcdG+0x48 + DX); boot.paintFaces adds lcdW>>1
        const set44 = rop3BattleTwo(this.faces3, { a: o44[0], b: o44[1], c: o44[2], d: o44[3], e: o44[4], f: o44[5], g: o44[6], cx: 0 });
        return this._roP3ShowText(textId, {
          // [rop3-parity-faces] the 0x74 wrap only while +0xc7/+0xd0 (setTextBox @0x41d5c)
          opcode: op, mode: 9, battle: 'two', battleFace: set44.narrow, raw: operands.slice(0, 7).map(s8),
        }, diag);
      }
      case 45: { // setTextBox_BattleSolo(s8 x5, u8 textId) @0x4a690 — mode 10
                 // (@0x4a158), no battle-face arm => wrap lcdW-60; [0xb8]=2.
        const textId = u8(operands[5]);
        // cx 0: +0xd8 is kept CX-RELATIVE (native stores ldrsh _lcdG+0x48 + DX); boot.paintFaces adds lcdW>>1
        { const o = operands.map(s8); rop3BattleSolo(this.faces3, { a: o[0], b: o[1], c: o[2], d: o[3], e: o[4], cx: 0 }); }
        return this._roP3ShowText(textId, {
          opcode: op, mode: 10, battle: 'solo', raw: operands.slice(0, 5).map(s8),
        }, diag);
      }
      default:
        return this.halt({ message: `Game(rop3): battle case ${op} unreachable`, ...diag }), 0;
    }
  }

  // ---- merged prepare+show text machine (48..60) ----

  /** @this {any} @param {any} op @param {any} operands @param {any} diag */
  _executeText(op, operands, diag) {
    // EventMgr_setTextScript @0x4a548: 0x4a554 consumes operands first, then for
    // non-battle ops (exemption at 0x4a55c-0x4a56c is only op44/45), 0x4a570-0x4a580
    // tests _eventManager+0x17 and returns immediately (@0x4a600) during skip before
    // any face, textbox, print-direction or close-up setters execute. Op59 is dispatched
    // separately in native (@0x4af6c).
    if (this.skipping && op !== 59) return 1;
    const g = this.game;
    switch (op) {
      case 48: case 54: { // setTextBox(u8 textId, mode 2); [0xb8]=5 (5-line
                 // box); hold = s8 b1: 1 means [0x7c]=1/[0x80]=0 (close-up
                 // pair flag, opcodes.md step 8).
        if (s8(operands[1]) === 1) { g.closeUpOn = 1; g.closeUpHold = 0; }
        else { g.closeUpOn = 0; g.closeUpHold = s8(operands[1]); }
        g.textLines = 5;
        // [rop3-parity-vm] counted textbox (tickMovie class @0x49f18): b1 != 1
        // leaves [em+0x7c]=0 and [em+0x80]=s8 b1 (@0x4a6d4-0x4a6f0) — the box
        // closes ITSELF once fully revealed + the dwell drains, taps ignored
        // while [0x80] > 0 (EventMgr_keyPressedInTextBox @0x48c28).
        return this._roP3ShowText(u8(operands[0]), {
          opcode: op, mode: 2, dwell: s8(operands[1]) === 1 ? null : s8(operands[1]),
        }, diag);
      }
      case 49: // setTextBoxWithFace @0x43c04 — textId = u8 op[2] (@0x4a7fc); face =
               // EventMgr_getRealCharImgIdx(op[0]) @0x41590 (@0x4a800);
               // motion = s8 op[1] (@0x4a804); charId/nameId = s8 op[0] (@0x4a80c).
        // cx 0: +0xd8 is kept CX-RELATIVE (native stores ldrsh _lcdG+0x48 + DX); boot.paintFaces adds lcdW>>1
        rop3FaceSetWithFace(this.faces3, { face: rop3RealCharImgIdx(u8(operands[0])), raw: s8(operands[0]), motion: s8(operands[1]), cx: 0 });
        return this._roP3ShowText(u8(operands[2]), {
          opcode: op, mode: 0, charId: s8(operands[0]), side: s8(operands[1]),
          face: { a: s8(operands[0]), faceId: rop3RealCharImgIdx(u8(operands[0])), motion: s8(operands[1]), charId: s8(operands[0]) },
        }, diag);
      case 50: // setTextBoxCenterFace @0x43b74 — same four args (centre flag)
        // cx 0: +0xd8 is kept CX-RELATIVE (native stores ldrsh _lcdG+0x48 + DX); boot.paintFaces adds lcdW>>1
        rop3FaceSetCenter(this.faces3, { face: rop3RealCharImgIdx(u8(operands[0])), raw: s8(operands[0]), motion: s8(operands[1]), cx: 0 });
        return this._roP3ShowText(u8(operands[2]), {
          opcode: op, mode: 0, center: true, charId: s8(operands[0]), side: s8(operands[1]),
          face: { a: s8(operands[0]), faceId: rop3RealCharImgIdx(u8(operands[0])), motion: s8(operands[1]), charId: s8(operands[0]) },
        }, diag);
      case 52: { // loadCloseImage(u8 b0); [0xbd]=u8 b1; setPrintPDir((s8)b1); setTextBox(u8 b2, 0)
        g.printPDir = s8(operands[1]);
        g.closeImage = u8(operands[0]);
        this.effects.push({ type: 'closeImage', mapId: this.mapId, image: u8(operands[0]), dir: g.printPDir });
        // [P3-C22] native order: loadCloseImage @0x4a744 BEFORE setTextBox @0x4a76c.
        if (!this.skipping) this._loadCloseImage(u8(operands[0]));
        return this._roP3ShowText(u8(operands[2]), { opcode: op, mode: 0 }, diag);
      }
      case 53: { // close-up HOLD (tickMovie group l): loadCloseImage(u8 b0);
                 // [0x80] = s8 b1 counter; releases when the counter drains.
        // [rop3-parity-vm] setTextScript @0x4a548 does NOTHING while skipping
        // (@0x4a57c bne @0x4a600) and the arm takes the skip epilogue.
        if (this.skipping) return 1;
        g.closeImage = u8(operands[0]);
        this.effects.push({ type: 'closeImage', mapId: this.mapId, image: u8(operands[0]), hold: true });
        // [P3-C22] native loadCloseImage @0x4a5e0 runs BEFORE the [0x80] store @0x4a5ec.
        this._loadCloseImage(u8(operands[0]));
        const hold = s8(operands[1]);
        if (hold === 1) {
          // @0x4a5f4: [em+0x7c]=1, [em+0x80]=0 -> tickMovie class @0x4a060 is
          // BUSY until EventMgr_KeyPressed's OK arm (@0x497dc-0x497f4: no
          // popup, no textbox, ev[8]==53) clears [0x7c]; the next frame
          // drains [0x80] (0-1 <= 0), frees the image and resumes.
          g.closeUpOn = 1;
          this.wait = 'closeUp';
          return 0;
        }
        g.closeUpOn = 0;
        if (hold > 0) {
          this.delayTicks = hold;
          this.wait = 'delay';
          return 0;
        }
        return this._yieldFrame(); // [0x80] <= 0: one yield frame, then free + resume
      }
      case 55: { // the gameover-text op (follows 53/53 op18 sites): [0xb8]=3;
                 // setTextBox(u8 b1, mode=(s8 b0)+5); [0x80]=s8 b2
        g.textLines = 3;
        // [rop3-parity-vm] @0x4a798-0x4a7a4: [em+0x80]=s8 b2; 1 -> tap box
        // ([0x7c]=1), else the counted self-closing box (as op48/54).
        return this._roP3ShowText(u8(operands[1]), {
          opcode: op, mode: s8(operands[0]) + 5, dwell: s8(operands[2]) === 1 ? null : s8(operands[2]),
        }, diag);
      }
      case 56: { // the most common opcode (8179): [0xbd]=u8 b0; setPrintPDir;
                 // setTextBox(u8 b1, mode 0)
        g.printPDir = s8(u8(operands[0]));
        return this._roP3ShowText(u8(operands[1]), { opcode: op, mode: 0 }, diag);
      }
      case 57: // setTextPopup(u8 b0, u8 b1, 4) — a TEXT popup: dialogue wait
               // (+0x86 = title b0, +0x88 = body b1 — src/render/rop3/acquire.js)
        return this._roP3ShowText(u8(operands[1]), {
          opcode: op, mode: 4, popupText: u8(operands[0]), popupTitle: this._roP3PrepareText(u8(operands[0]), 4).rawText,
        }, diag);
      case 59: { // EventMgr_onFunctions @0x4af6c: [em+0xbc]=1 (@0x4af84), setTextBox(u8 b0, 2)
                 // (@0x4af90), [em+0xb8]=5 (@0x4af98), setCurLineLength (@0x4af9c), skip epilogue.
        g.textAuto = 1;
        g.textLines = 5;
        const prepared = this._roP3PrepareText(u8(operands[0]), 2);
        // [P3-C46] setTextBox stores the text id (@0x41c9c) isTalkState reads (@0x417a4):
        // the box is LIVE without any wait, EventMgr_Render draws it on every event frame
        // (@0x4c15c -> drawText @0x4c284) until an initTextBox. A fresh object per op59
        // (boot keys its textbox cache on identity).
        this.autoText = { textId: prepared.textId, rawText: prepared.rawText, mode: 2, opcode: 59 };
        this.effects.push({ type: 'textPrepare', mapId: this.mapId, ...prepared });
        return this._skipEpilogue(); // [rop3-parity-vm] arm @0x4af6c ends `b 0x4ae44`
      }
      case 60: // full-screen text: setTextBox(u8 b0, 1); line count from screen height
        return this._roP3ShowText(u8(operands[0]), { opcode: op, mode: 1, fullScreen: true }, diag);
      default:
        return this.halt({ message: `Game(rop3): text case ${op} unreachable`, ...diag }), 0;
    }
  }

  /** @this {any} @param {any} textId @param {any} mode */
  _roP3PrepareText(textId, mode) {
    let rawText = this.mapStringSafe(textId);
    if (this.mapId === 21 && textId === 10 && rawText === '{배드엔딩5& [철의 세례]'
      && applyRoP3Patch(this.patchPolicy, 'ROP3-B35', 'vm:endingHeading', { mapId: 21, textId })) {
      rawText = '{배드엔딩& [철의 세례]';
    }
    if (rawText === '') this.effects.push({ type: 'textMissing', mapId: this.mapId, textId });
    return { textId, mode, rawText };
  }

  /** MERGED prepare+show (RoP2's separate SHOW-TEXT op21 is GONE): every
   *  blocking text op both fills and presents the box, then yields on the
   *  dialogue wait unless fast-forwarding. Ops 44/45 are exempt from the
   *  early-out natively; every OTHER text op returns immediately while
   *  skipping (opcodes.md step 8) — the stop-point ops cleared `skipping`
   *  before we get here, so the exemption only matters for the CONT text
   *  prep (op59) and the skip-drive pace. 
 * @param {any} textId
 * @param {any} extras
 * @param {any} diag
 * @this {any}
 */
  _roP3ShowText(textId, extras, diag) {
    this.autoText = null; // a new setTextBox replaces the single EventMgr textbox ([em+0x86] @0x41c9c)
    // initBattleTextBox @0x48b54..0x48b5c also stores 0 into the MainFrame
    // counter; the boot evtClock resets on a textBoxInitSeq change (S09-13).
    if (extras.battle) this.textBoxInitSeq = (this.textBoxInitSeq | 0) + 1;
    const prepared = this._roP3PrepareText(textId, extras.mode ?? 0);
    this.dialogue = {
      rawText: prepared.rawText, profileId: null, mode: prepared.mode, side: extras.side ?? 'none',
      textId: prepared.textId, charId: extras.charId ?? null,
      battleFace: extras.battleFace === true,
      face: extras.face ?? null, opcode: extras.opcode,
      popupTitle: typeof extras.popupTitle === 'string' ? extras.popupTitle : null, // op57 title (+0x86)
      // [rop3-parity-vm] [em+0x80] dwell of a counted box (null = tap box).
      dwell: Number.isInteger(extras.dwell) ? extras.dwell : null,
    };
    this.effects.push({ type: 'textbox', mapId: this.mapId, textId, mode: prepared.mode, ...pick(extras, ['opcode', 'mode', 'center', 'battle', 'popupText', 'fullScreen', 'raw']) });
    if (this.skipping) return 1;
    this.wait = 'dialogue';
    return 0;
  }

  // ---- screen effects 63..86 (opcodes.md step 7 widths AND semantics) ----

  /**
   * Screen effects 63..86. The Map_* setters (ROP3_WORLD3_FX_OPS) go to
   * _executeMapEffect3 / world3.js; the rest stay here. The journal push
   * (`effects.push`) feeds the host audio/classify lanes; the EventMgr tone /
   * mosaic ops (66/67/77/80/83) write the native `this.evtFx` cells
   * (evtfx3.js) and park on tickMovie's +0x5b8 class (`_evtFxWait`).
   
 * @param {any} op
 * @param {any} operands
 * @this {any}
 */
  _executeScreenEffect(op, operands) {
    if (ROP3_WORLD3_FX_OPS.has(op)) return this._executeMapEffect3(op, operands);
    const g = this.game;
    const o = operands;
    if (this.evtFx) this.evtFx.policy = this.patchPolicy ?? null;
    switch (op) {
      case 64: // slot 1 @0x45680: setBlur(s8 b0 != 0) @0x4569c (ldrsb @0x45688, movne #1 @0x45690)
        this.effects.push({ type: 'blur', on: u8(o[0]) !== 0 });
        this._setOffscreen(1, u8(o[0]) !== 0);
        break;
      case 66: // EventMgr_changePTone @0x40f94(from, to, steps) — handler @0x45618
        this.effects.push({ type: 'pToneChange', from: s8(o[0]), to: s8(o[1]), steps: s8(o[2]) });
        EVF.evtChangePTone(this.evtFx, this.skipping === true, s8(o[0]), s8(o[1]), s8(o[2]));
        return this._evtFxWait(op);
      case 67: // EventMgr_changeSTone @0x410cc(from, to, steps) — handler @0x455f8
        this.effects.push({ type: 'sToneChange', from: s8(o[0]), to: s8(o[1]), steps: s8(o[2]) });
        EVF.evtChangeSTone(this.evtFx, this.skipping === true, s8(o[0]), s8(o[1]), s8(o[2]));
        return this._evtFxWait(op);
      // ops 63/65/68-73/79/81/82/84-86 never reach here: the Map_* setters
      // live in _executeMapEffect3 (world3.js, the native _iIDCamera block).
      case 74: // EventMgr_onFunctions @0x4aef8 -> EventMgr_setScreenEffect slice 0x45438:
               // b0 == 1 -> EventMgr_stopSkip + EventMgr_loadFocusLine @0x4b46c-@0x4b470;
               // any other operand -> EventMgr_freeFocusLine @0x4af18
               // (@0x435d4). The stop-skip half already lives here.
        if (u8(o[0]) === 1) { this.skipping = false; EVT3.evtLoadFocusLine3(this.evtLayers); }
        else EVT3.evtFreeFocusLine3(this.evtLayers);
        this.effects.push({ type: 'evtPopTimer', value: u8(o[0]) });
        break;
      case 75: {
        g.gradationA = u8(o[0]) !== 0;
        g.gradationB = u8(o[1]) !== 0;
        // EventMgr_setScreenEffect's op-75 slice @0x45494: b0 -> em+0x54d
        // (mode, @0x454b8), b1 -> em+0x54c (on, @0x454bc); b1 == 0 ->
        // EventMgr_freeGradation @0x43594 (@0x456f4), else loadGradation
        // @0x43988 (@0x454cc). renderRoom paints the layer.
        EVT3.evtSetGradation3(this.evtLayers, u8(o[0]), u8(o[1]));
        this.effects.push({ type: u8(o[1]) !== 0 ? 'gradationLoad' : 'gradationFree', a: g.gradationA, b: g.gradationB });
        break;
      }
      case 76: // slot 13 @0x45474: setGrayScale(s8 b0 != 0) @0x45490
        this.effects.push({ type: 'grayScale', on: u8(o[0]) !== 0 });
        this._setOffscreen(2, u8(o[0]) !== 0);
        break;
      case 77: // EventMgr_setMosaic @0x418a0(s8 b0, s8 b1) — handler @0x45458
        this.effects.push({ type: 'mosaic', a: s8(o[0]), b: s8(o[1]) });
        EVF.evtSetMosaic(this.evtFx, this.skipping === true, s8(o[0]), s8(o[1]));
        return this._evtFxWait(op);
      case 78: {
        // EventMgr_setScreenEffect slice @0x45438: b0 == 1 ->
        // EventMgr_loadParEff(b1 po, b2 spr, b3 position) @0x45700, any other
        // value -> EventMgr_freeParEff @0x45454. The event particles are
        // painted by EventMgr_Render (@0x4c360 @0x43488); renderRoom owns it.
        const pos = s8(o[3]);
        if (u8(o[0]) === 1) {
          const names = parObjNames(u8(o[1]), u8(o[2]));
          const res = typeof this.world3Hooks?.parObjRes === 'function' ? this.world3Hooks.parObjRes(names.config) : null;
          EVT3.evtLoadParEff3(this.evtLayers, {
            pos,
            lcdW: this.world3.lcdW,
            lcdH: this.world3.lcdH,
            res,
            definition: names.definition,
            container: names.container,
            env: this._parObjEnv(),
          });
          this.effects.push({ type: 'parEffLoad', a: s8(o[1]), b: s8(o[2]), c: pos });
        } else {
          EVT3.evtFreeParEff3(this.evtLayers);
          this.effects.push({ type: 'parEffFree', a: s8(o[1]), b: s8(o[2]), c: pos });
        }
        break;
      }
      case 80: // EventMgr_setPTone @0x40ed4(b0 == 1, i32 b1..b4, a = s8 b5, b = s8 b7, mode = s8 b6) — @0x45274
        this.effects.push({ type: 'pTone', on: s8(o[0]) === 1, color: i32(o[1], o[2], o[3], o[4]), a: s8(o[5]), stack: s8(o[6]), b: s8(o[7]) });
        EVF.evtSetPTone(this.evtFx, this.skipping === true, s8(o[0]) === 1 ? 1 : 0, i32(o[1], o[2], o[3], o[4]) >>> 0, s8(o[5]), s8(o[7]), s8(o[6]));
        return this._evtFxWait(op);
      case 83: // EventMgr_setSTone @0x41008, same decode — handler @0x4537c
        this.effects.push({ type: 'sTone', on: s8(o[0]) === 1, color: i32(o[1], o[2], o[3], o[4]), a: s8(o[5]), stack: s8(o[6]), b: s8(o[7]) });
        EVF.evtSetSTone(this.evtFx, this.skipping === true, s8(o[0]) === 1 ? 1 : 0, i32(o[1], o[2], o[3], o[4]) >>> 0, s8(o[5]), s8(o[7]), s8(o[6]));
        return this._evtFxWait(op);
      default: break;
    }
    // tickMovie @0x49d7c classes (b)/(h): the multi-frame ramps busy-spin for
    // their native frame count, so the room must never publish idle while one
    // lives. A count of 1 keeps the existing one-frame yield (already BUSY for
    // that frame); a longer count parks on 'screenFx' and is burned down by
    // tick() (which also steps the mapFx ramp each frame); the finishing frame
    // is BUSY and parks on the one-frame 'yield'.
    const frames = rop3ScreenEffectFrames(op, o);
    if (!this.skipping && frames > 1) {
      this.screenFx = { kind: op, frames };
      this.wait = 'screenFx';
      return 0;
    }
    // [P3-C45] The 63..86 arm is `bl EventMgr_setScreenEffect` @0x4ae40 then the
    // SKIP epilogue @0x4ae44 (r5 = skip byte): while fast-forwarding it keeps
    // interpreting. op74 b0==1 already cleared the skip byte above (@0x4b46c),
    // so it still yields one frame, as natively.
    return this._skipEpilogue();
  }

  /* [rop3-parity-room] The Map_* screen effects, decoded exactly as
   *  EventMgr_setScreenEffect @0x451ec does (signed `ldrsb` bytes, `% 100` on
   *  the SIGNED byte via the 0x51eb851f smull) into the native setters of
   *  world3.js. Epilogue: ops 69/71 continue (r5=1 @0x4afe0); op72 clears the
   *  skip byte first (@0x4af34); op79 runs EventMgr_stopSkip (@0x4b480); every
   *  other op parks on its tickMovie class (wait unless skipping, @0x4ae44). */
  /** @this {any} @param {any} op @param {any} o */
  _executeMapEffect3(op, o) {
    const handler = (/** @type {any} */ (ROP3_MAP_EFFECT_HANDLERS))[op];
    if (handler) handler(this, o);
    const type = (/** @type {any} */ ({
      63: 'blind', 65: 'circle', 68: 'toneAlpha', 69: 'mapReverse', 70: mapFxByte(o, 0) === 0 ? 'coverIn' : 'coverOut', 71: 'mapDelete',
      72: 'fadeInOut', 73: 'flash', 79: 'pinLight', 81: 'fire', 82: 'scroll', 84: 'shake', 85: 'shakeMove', 86: 'toneAlphaFull',
    }))[op];
    this.effects.push({ type, op, operands: Array.from(o ?? []) });
    if (op === 69 || op === 71) return 1;
    return this._world3Wait(op);
  }

  /** Renderer view of the live Map effect cells (snapshot().mapFx).  @this {any} */
  _mapFxView() {
    // [rop3-parity-room] the Map_* cells are the native camera block
    // (world3); `eventTone` is the EventMgr-side pTone/sTone ramp lane.
    const v = W3.rop3WorldView(this.world3);
    return {
      state: v.cameraState, effOn: v.effOn, count: v.count, covered: v.covered,
      coverKind: v.coverKind, coverProgress: v.progress,
      mapDelete: v.mapDelete, deleteColor: v.deleteColor >>> 0,
      fade: { on: this.world3.cam[W3.CAM.FADE_ON], level: v.fadeLevel, step: s8(this.world3.cam[W3.CAM.FADE_STEP]), color: v.deleteColor >>> 0 },
      tone: { on: v.toneOn, color: v.toneColor >>> 0, alpha: v.toneAlpha, target: v.toneTarget, mode: v.toneMode },
      eventTone: { // the EventMgr tone / mosaic cells (evtfx3.js)
        pOn: this.evtFx.r8(EVF.EVTFX.P_ON), pAlpha: this.evtFx.r8(EVF.EVTFX.P_ALPHA),
        sOn: this.evtFx.r8(EVF.EVTFX.S_ON), sAlpha: this.evtFx.r8(EVF.EVTFX.S_ALPHA),
        mosaic: W3.rop3S8(this.evtFx.r8(EVF.EVTFX.M_LEVEL)), latch: this.evtFx.r8(EVF.EVTFX.LATCH),
      },
      flash: { mode: v.flashMode },
      shakeX: v.shakeX, shakeY: v.shakeY, fire: v.fire, reverse: v.reverse,
      camX: v.camX, camY: v.camY, world: v,
    };
  }

  /** Base snapshot + the RoP3 map-effect view (the room painter's contract).  @this {any} */
  snapshot() {
    const snap = this.core.snapshot();
    snap.mapFx = this._mapFxView();
    snap.autoText = this.autoText === null ? null : { ...this.autoText };
    snap.evtSpr = rop3EvtSprView(this.evtSpr); // [P3-C05]
    snap.evtSprFrame = this.evtSprFrame === null ? null : this.evtSprFrame.map(/** @param {any} d */ (d) => ({ ...d }));
    snap.offscreen = { mode: this.offscreenMode & 0xff, seq: this.offscreenLoad?.seq ?? null }; // [P3-C06]
    snap.seeTimeFrame = this.seeTimeFrame === null ? null : { ...this.seeTimeFrame }; // [P3-C07]
    snap.effDraw = { on: this.effDraw.on & 0xff, effect: s8(this.effDraw.effect & 0xff), alpha: W3.rop3S16(this.effDraw.alpha) }; // [P3-C08]
    snap.eventCleanupState = this.eventCleanupState;
    return snap;
  }


  // ---- select 87..90 (vm-runtime steps 29..32; RoP2 op64/65 machine) ----

  /** @this {any} @param {any} op @param {any} operands @param {any} entry */
  _executeSelect(op, operands, entry) {
    const rows = op === 87 || op === 89 ? 3 : 2;
    const wide = op === 89 || op === 90; // base 4 + rows vs base 2 + rows
    const o = operands;
    const secs = s8(u8(o[0]));
    let labelAt = 1;
    let style = null;
    let promptTextId = null;
    if (wide) {
      style = u8(o[1]);
      promptTextId = u8(o[2]);
      labelAt = 3;
    }
    const labels = o.slice(labelAt, labelAt + rows);
    const switchBase = u8(o[o.length - 1]); // Gamedata_makeSelectedData index
    const timed = secs > 0 && !(wide && u8(o[0]) === 0xff);
    const bodyTextId = wide ? promptTextId : null;
    if (wide) {
      this.autoText = null; // setSelect @0x43368 setTextBox(op[2], 0)
      const prepared = this._roP3PrepareText(promptTextId, 0);
      this.dialogue = { rawText: prepared.rawText, profileId: null, mode: 0, side: 'none', textId: promptTextId, face: null };
    }
    // EventMgr_setSelect @0x43168 reads the last operand (the selection group)
    // and @0x4316c calls Gamedata_makeSelectedData @0x4eea4 BEFORE the popup is
    // presented: each of the four slots (group*4+i)&0xff whose old value is
    // EXACTLY 1 becomes 2 (@0x4eec0 cmp #1 / @0x4eee4 GameData_setSelectSwitch
    // (slot,2)); values 0, 2 and 3 are retained. So a reopened choice demotes
    // its previous answer and cond 8 (@0x4b778 ldr == 1) no longer matches it.
    for (let i = 0; i < 4; i += 1) {
      const oldSlot = (switchBase * 4 + i) & 0xff;
      if (bankGet2(this.game.swSelectBytes, oldSlot) === 1) this._setSelectSwitch(oldSlot, 2, 'select-open');
    }
    // [rop3-parity-faces] setSelect @0x43118: ops 87/88 latch the battle select
    // (+0x75 -> EventMgr_drawBattleSelect) and re-anchor the faces (+0xd8).
    // cx 0: +0xd8 is kept CX-RELATIVE (native stores ldrsh _lcdG+0x48 + DX); boot.paintFaces adds lcdW>>1
    if (!wide) rop3BattleSelectOpen(this.faces3, { cx: 0 });
    this.selectGen += 1;
    const id = `select:${this.mapId}:${entry.id}:${this.selectGen}`;
    this.select = {
      opcode: op, rows, id, gen: this.selectGen,
      bodyTextId,
      options: labels.map(/** @param {any} labelTextId */ (labelTextId) => ({ labelTextId, labelText: this.mapStringSafe(labelTextId), questId: null })),
      switchBase,
      timerSeconds: timed ? secs : -1,
      timerTotalSec: timed ? secs : -1,
      timerLimitMs: timed ? secs * ROP3_MS_PER_SECOND : -1000,
      timerElapsedMs: 0,
      // [rop3-parity-select] setSelect @0x431b4/@0x43338 arms the STimer PAUSED;
      // drawSelect @0x493c0-0x49478 resumes it on the first frame the cursor
      // sits on a row (cursor != row count). +0x451 show: ops 89/90 operand 1
      // == 1 (@0x4331c); ops 87/88 run the clock unshown (@0x431a8 r2 = 0).
      timerPaused: true,
      // [S14-04] EventMgr_STimerPause(0) @0x4288c stores MC_knlCurrentTime
      // into the 64-bit start (@0x428c8-0x428d0) when the first key selects a
      // row; the frame that follows charges only the key-to-frame interval.
      // null for every other resume path (drawSelect @0x493c0).
      timerPendingStartMs: null,
      timerShow: wide && u8(o[1]) === 1 ? 1 : 0,
      displaySeconds: timed ? secs : -1,
      closePhase: 0,
      // [rop3-parity-select] EventMgr_setSelect @0x4328c-0x43298 opens with the
      // cursor = ROW COUNT: no row highlighted until a tap / up-down lands one.
      selected: rows, confirmed: false, confirmedIndex: null, questId: null,
    };
    this.effects.push({
      type: 'select', mapId: this.mapId, opcode: op, rows, options: this.select.options,
      switchBase, timerSeconds: this.select.timerSeconds, style,
      selectId: id, gen: this.select.gen,
    });
    this.wait = 'select';
    return 0;
  }

  /** RoP3 select commit: the chosen row writes the select switch
   *  (switchBase*4 + choice) & 0xff := 1 (the cond-8 group/choice layout —
   *  Gamedata_makeSelectedData + EventMgr_KeyPressed pair). Overrides the
   *  RoP1 quest-switch base. 
 * @param {any} index
 * @param {any} expectedId
 * @param {any} via
 * @this {any}
 */
  beginSelectConfirm(index, expectedId = undefined, via = {}) {
    this.throwIfBlocked();
    if (this.skipping) return this.snapshot();
    if (this.wait !== 'select' || this.select === null) {
      throw new Error(`beginSelectConfirm: not waiting for selection (wait=${this.wait})`);
    }
    if (expectedId !== undefined && expectedId !== null && expectedId !== this.select.id) {
      throw new Error(`beginSelectConfirm: stale choice id ${String(expectedId)} (live ${String(this.select.id)})`);
    }
    if (this.select.confirmed === true) throw new Error('beginSelectConfirm: choice already confirmed');
    // index == rows is the "none" cursor: only the STimer expiry commits it
    // (drawSTimer -> setSelectOkKey @0x48cdc writes switchBase*4 + cursor).
    if (!Number.isInteger(index) || index < 0 || index > this.select.options.length) {
      throw new RangeError(`beginSelectConfirm: index ${index} out of range for ${this.select.options.length} options`);
    }
    const switchIdx = (this.select.switchBase * 4 + index) & 0xff;
    this._setSelectSwitch(switchIdx, 1, 'select-commit');
    this.effects.push({
      type: 'selectResult', mapId: this.mapId, index,
      switchId: switchIdx, selectId: this.select.id, gen: this.select.gen ?? null,
    });
    this.select.selected = index;
    this.select.confirmed = true;
    this.select.confirmedIndex = index;
    this.select.questId = null;
    this.select.closePhase = 1; // native close fade starts (RoP2 rule reused)
    // [S10-05] EventMgr_setSelectOkKey @0x48d3c-@0x48d54: after the +0x1c
    // close-phase bump (0x48d24-0x48d30) and the setSelectSwitch write
    // (0x48d38), ops 89/90 (sub r3,#0x59; cmp #1; bls) TAIL-CALL
    // EventMgr_keyPressedInTextBox @0x48c0c with the question's own box.
    // That machine is boot-owned, so the host installs the ONE live OK verb;
    // its 'close' arm is initTextBox @0x48b8c (text id -1 @0x48bb4, MainFrame[0]
    // := 0 @0x48bdc), which drops the prompt and resets the guest counter
    // before the row fade finishes.
    if (this.select.opcode === 89 || this.select.opcode === 90) {
      const ok = typeof this.selectPromptOkKey === 'function'
        ? this.selectPromptOkKey()
        : (typeof this.selectOkTextAction === 'function' ? this.selectOkTextAction() : null);
      if (ok === 'close') {
        this.dialogue = null; // initTextBox: [em+0x86] := -1
        this.gameFrameCount = via?.touch === true ? -1 : 0; // initTextBox @0x48bdc: str r5, [r0] (MainFrame counter = 0; touch polled in Process after counter++)
        this._mainFrameCount = via?.touch === true ? -1 : 0;
      }
    }
    return this.snapshot();
  }

  /** keyPressedInTextBox contract for a wide (op89/90) prompt at confirm:
   *  closeInitTextBox only when the whole string is revealed and the [em+0x80]
   *  dwell is spent. 
 * @this {any}
 */
  _selectPromptClosesOnConfirm() {
    const sel = this.select;
    if (!sel || (sel.opcode !== 89 && sel.opcode !== 90) || this.dialogue === null) return false;
    if (Number.isInteger(this.dialogue.dwell) && this.dialogue.dwell > 0) return false; // @0x48c28 pop
    const probe = typeof this.dialogueRevealProbe === 'function' ? this.dialogueRevealProbe : null;
    return probe ? probe() !== false : true;
  }

  // ---- setSwitch family 93..106 (opcodes.md step 10) ----

  /* GameData_setSelectSwitch @0x4ee54: the 2-bit bank write plus the
   *  (0x9e, 1) -> mission 13 tail (@0x4ee7c-0x4ee98). Both live writers —
   *  the select commit (EventMgr_setSelectOkKey @0x48d38) and op104
   *  (@0x4500c) — route through here. (Gamedata_makeSelectedData's value-2
   *  open-transition writes take the plain return: no mission arm.) */
  /** @this {any} @param {any} index @param {any} value @param {any} via */
  _setSelectSwitch(index, value, via) {
    bankSet2(this.game.swSelectBytes, index, value);
    if (index === 0x9e && value === 1) {
      setMissionSwitchRoP3(this.game, 0xd, 1);
      this.effects.push({ type: 'missionSwitch', mapId: this.mapId, id: 0xd, value: 1, via });
    }
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} diag */
  _executeSwitch(op, operands, diag) {
    const g = this.game;
    const o = operands;
    switch (op) {
      case 93: case 94: return this._changeCharacterSwitch(op, o);
      case 95: return this._opQuickSaveUnlock(op, operands, diag);
      case 96: return this._opEventSwitch(op, operands, diag);
      case 97: return this._opMiniMapGoal(op, operands, diag);
      case 98: return this._opCharHp(op, operands, diag);
      case 99: case 100: return this._changeKeywordSwitch(op, o);
      default: return this._executeNotebookSwitch(op, o, diag);
    }
  }


  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opQuickSaveUnlock(op, operands, _diag) {
    const o = operands;
    // table slot @0x44f68 -> @0x450a0: bl EventMgr_stopSkip @0x4187c; ldrb r0,
    // [interp,#0xe] @0x450a8; bl GameData_setSwitchEndOn @0x4f458 (the op18
    // cascade); mov r0,#1 @0x450b0; b QuickSave_OnMsgOpen @0x450b8. No flag is
    // read on this path: OnMsgOpen(1) @0x53184-@0x531ac stores step 3, shows
    // 0x12@0x50 and pauses (@0x53124-@0x53138) unconditionally, and its Render /
    // KeyPressed read _isNoSave only while _iQuickSaveState == 0. A route that
    // ran op25 gets the very same collection save.
    const endingId = u8(o[0]);
    this.skipping = false; // [rop3-parity-vm] EventMgr_stopSkip @0x450a0 heads the op95 arm
    const unlocked = this._unlockEnding(endingId, { via: 'op95' });
    this.pauseRoP3Timers(true); // QuickSave_OnMsgOpen @0x53124-@0x53138: TimerPause/RTimerPause/PlaytimePause(1)
    this.effects.push({ type: 'quicksavePrompt', mapId: this.mapId, endingId, msg: 0x12, arg: 0x50 });
    if (unlocked) {
      this.effects.push({ type: 'profileSave', mapId: this.mapId, endings: [...this.profile.endings] });
  }
  return this._yieldFrame();
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opEventSwitch(op, operands, _diag) {
    const o = operands;
      const g = this.game;
    // when the i16 == -1 (opcodes.md step 10; NOT TimeLine — PORT_PLAN was
    // wrong). Native tail @0x4ef3c-0x4ef70: `cmp r4,#0x32; cmpeq r5,#1;
    // beq 0x4ef6c; bl MiniGame_Ana_CreateNumber @0x7a194` — the id-50 set
    // re-generates the slot-0 dial answer (ana-random-key-never-generated).
    const id = i16(o[0], o[1]);
    const value = s8(o[2]);
    if (id !== -1) {
      if (id >= 0 && id < ROP3_CAPACITIES.switchEvent) {
        bankSet1(g.swEventBytes, id, value);
      } else {
        this.effects.push({ type: 'eventBitRejected', mapId: this.mapId, eventId: id });
      }
      this.effects.push({ type: 'eventBit', mapId: this.mapId, eventId: id, value, set: value === 1 });
      if (id === 50 && value === 1) {
        g.analogKey0 = roP3AnalogKeyFromRng(/** @param {any} lo @param {any} hi */ (lo, hi) => this.rng(lo, hi));
        this.effects.push({ type: 'analogKey', mapId: this.mapId, key: [...g.analogKey0], via: 'op96' });
      }
      // GameData_setSwitchEvent tail @0x4ef48-0x4ef68: id == 202 AND
      // value EXACTLY 1 (r6 = (r5 == 1) @0x4ef24-0x4ef2c, not value & 1)
      // completes mission 12. Only op96 can pass 202 (TimerGameOver
      // passes 44, ExitMiniGame an s8 table value).
      if (id === 202 && value === 1) {
        setMissionSwitchRoP3(g, 0xc, 1);
        this.effects.push({ type: 'missionSwitch', mapId: this.mapId, id: 0xc, value: 1, via: 'op96-id202' });
      }
  }
  return 1;
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opMiniMapGoal(op, operands, _diag) {
    const o = operands;
      const g = this.game;
    g.goalIdx = s8(o[0]);
    this.effects.push({ type: 'goalIdx', mapId: this.mapId, goalIdx: g.goalIdx });
    return this._yieldFrame();
  }

  /** @this {any} @param {any} op @param {any} operands @param {any} _diag */
  _opCharHp(op, operands, _diag) {
    const o = operands;
      const g = this.game;
    // [0,0x32]. GameData_setCharHp @0x4effc checks only character 0.
    // B34 applies the mission description to all five characters.
    const idx = s8(o[0]);
    const delta = s8(o[1]);
    if (idx >= 0 && idx < ROP3_CAPACITIES.charHp) {
      g.charHp[idx] = clamp0_50(g.charHp[idx] + delta);
      if (reachedAffinityGoal(g.charHp, this.patchPolicy)) {
        setMissionSwitchRoP3(g, 0xb, 1); // [rop3-parity-lifecycle] GameData_setMissionSwitch (push + 19-all cascade)
        this.effects.push({ type: 'missionSwitch', mapId: this.mapId, id: 0xb, value: 1, via: 'op98-charHp' });
      }
  }
  this.effects.push({ type: 'charHp', mapId: this.mapId, idx, delta, hp: idx >= 0 && idx < 5 ? g.charHp[idx] : null });
  return this._yieldFrame();
  }
  /** @this {any} @param {any} op @param {any} o */
  _changeCharacterSwitch(op, o) {
    const g = this.game;
    // Ops 93/94 mirror the RoP2 switch. Only a change to value 1 on op93 opens the popup.
    const id = s8(o[0]);
    const value = s8(o[1]);
    if (id >= 0 && id < ROP3_CAPACITIES.switchChar && bankGet2(g.swCharBytes, id) !== value) {
      bankSet2(g.swCharBytes, id, value & 3);
      this.effects.push({ type: 'charReg', mapId: this.mapId, row: id, value });
      // GameData_setSwitchChar tails @0x4efb0-0x4eff0 (mutually
      // exclusive, both behind the id <= 0xb setter guard @0x4ef80):
      // value 1 mirrors into _switchListUpChar when that row is not
      // already 1 (getSwitchListUpChar @0x4c95c guard); value 2
      // completes mission 3. Shipped op93/94 ids never exceed 10.
      if (id <= 11 && value === 1 && bankGet2(g.listUpCharBytes, id) !== 1) {
        bankSet2(g.listUpCharBytes, id, 1);
      } else if (id <= 11 && value === 2) {
        setMissionSwitchRoP3(g, 3, 1);
        this.effects.push({ type: 'missionSwitch', mapId: this.mapId, id: 3, value: 1, via: `op${op}-char` });
      }
      if (op === 93 && value === 1) {
        return this._openRoP3Popup(1, { characterRow: id }, { arg: -1 });
      }
    }
    return op === 94 ? this._yieldFrame() : this._skipEpilogue(); // [rop3-parity-vm] 93 -> @0x4aecc epilogue
  }

  /** @this {any} @param {any} op @param {any} o */
  _changeKeywordSwitch(op, o) {
    const g = this.game;
    // mirrored: current > 1 aborts, value === current aborts; popup ONLY
    // for 99 and ONLY when the written value is 2.
    const id = u8(o[0]);
    const value = s8(o[1]);
    if (id < ROP3_CAPACITIES.switchKeyword) {
      const cur = bankGet2(g.swKeywordBytes, id);
      if (cur <= 1 && value !== cur) {
        bankSet2(g.swKeywordBytes, id, value);
        this.effects.push({ type: 'keyword', mapId: this.mapId, id, value });
        if (op === 99 && value === 2) {
          return this._openRoP3Popup(2, { keywordId: id }, { arg: -1 });
        }
      }
    }
    return op === 100 ? this._yieldFrame() : this._skipEpilogue(); // [rop3-parity-vm] 99 -> @0x4aecc epilogue
  }

  /** @this {any} @param {any} op @param {any} o @param {any} diag */
  _executeNotebookSwitch(op, o, diag) {
    const g = this.game;
    switch (op) {
      case 101: { // GameData_setMissionSwitch(s8 id, 1) — NEW
        const id = s8(o[0]);
        if (id >= 0 && id < ROP3_CAPACITIES.switchMission) {
          setMissionSwitchRoP3(g, id, 1); // [rop3-parity-lifecycle] GameData_setMissionSwitch @0x4eda4
        }
        this.effects.push({ type: 'missionSwitch', mapId: this.mapId, id, value: 1 });
        return this._skipEpilogue(); // [rop3-parity-vm] op101 -> setSwitch arm @0x4aecc (b 0x4ae44)
      }
      case 102: case 103: { // PROFILE [id s8] — ONE byte, writes the CONSTANT
        // 2; current > 1 aborts; popup ONLY for 102. RoP2 op74/75 mirrored.
        const id = s8(o[0]);
        if (id >= 0 && id < ROP3_CAPACITIES.profile && bankGet2(g.swProfileBytes, id) <= 1) {
          bankSet2(g.swProfileBytes, id, 2);
          this.effects.push({ type: 'profileSwitch', mapId: this.mapId, id, value: 2 });
          if (op === 102) {
            return this._openRoP3Popup(3, { profileId: id, characterRow: Math.floor(id / 10) }, { arg: -1 });
          }
        }
        return op === 103 ? this._yieldFrame() : this._skipEpilogue(); // [rop3-parity-vm] 102 -> @0x4aecc epilogue
      }
      case 104: { // setSelectSwitch(index=(u8 b0 * 4 + u8 b1)&0xff, s8 value)
        const index = (u8(o[0]) * 4 + u8(o[1])) & 0xff;
        this._setSelectSwitch(index, s8(o[2]), 'op104');
        this.effects.push({ type: 'selectSwitch', mapId: this.mapId, index, value: s8(o[2]) });
        return 1;
      }
      case 105: { // GameData_setSwitchSitu @0x4f3cc — op arm @0x4ae74-@0x4ae80 (u8 id, s8 value, r5=0: one-frame yield)
        const id = u8(o[0]);
        const value = s8(o[1]);
        if (id <= 0x3b) { // [P3-C23] cmp r0,#0x3b; bls @0x4f3d0/@0x4f3e0 — ids 60..255 touch NOTHING
          bankSet1(g.swSituBytes, id, value); // setBitSwitch @0x4f3f8: value == 1 sets, anything else clears
          // @0x4f3fc-@0x4f430: setEachSituSwitch(Map_getMapFileIdx() of the ROOM, value == 1 ? 1 : 0)
          this._situSetEachSwitch(this._situFileIdx(this.mapsById.get(this.mapId), this.mapId), value === 1 ? 1 : 0);
        }
        this.effects.push({ type: 'situSwitch', mapId: this.mapId, id, value });
        return this._yieldFrame();
      }
      case 106: { // TimeLine_setTimeLineData(s8 charIdx, s8 evtIdx, u8 data) —
                  // also writes the dg_u _iTimeLData cell: strb r2,[base +
                  // charIdx*33 + evtIdx] @0x522f4 (132 B, 0xFF empties).
        const charIdx = s8(o[0]);
        const evtIdx = s8(o[1]);
        const data = u8(o[2]);
        g.timeline.push({ charIdx, evtIdx, data });
        if (charIdx >= 0 && charIdx < 4 && evtIdx >= 0 && evtIdx < 33) {
          setRoP3SaveBankByte(g, 'timelineBytes', charIdx * 33 + evtIdx, data);
        }
        // @0x522fc tail-calls TimeLine_setTimeLine @0x522a8: the same two s8
        // operands are stored unconditionally as the current character/event
        // selections (0x522bc/0x522c4 -> .bss 0xbcbe0/0xbcbe1). TimeLine_Init
        // @0x54e00 reads those two bytes as the opening selection.
        g.timeCharCurIdx = charIdx & 0xff;
        g.timeTimeCurIdx = evtIdx & 0xff;
        this.effects.push({ type: 'timeLine', mapId: this.mapId, charIdx, evtIdx, data });
        return this._yieldFrame();
      }
      default:
        this.halt({
          message: `Game(rop3): unsupported function opcode ${op} at map ${this.mapId} chunk ${diag.chunkId} offset ${diag.offset}`,
          ...diag,
        });
        return 0;
    }
  }

  // ---- ending unlock cascade (GameData_setSwitchEndOn @0x4f458) ----

  /** Guard id <= 0x1d; bit-set in the 4-byte LSB bank; then the data-driven
   *  ItemData_getEndSection cascade: section 0 -> setMissionSwitch(4,1),
   *  1 -> setMissionSwitch(5,1), 2 -> setMissionSwitch(0xE,1) THEN
   *  setClearCnt(1), >= 3 -> bank bit only. Returns true when newly set. 
 * @param {any} endingId
 * @param {any} opts
 * @this {any}
 */
  _unlockEnding(endingId, opts) {
    const { via } = opts;
    const g = this.game;
    if (!(Number.isInteger(endingId) && endingId >= 0 && endingId <= 0x1d)) {
      this.effects.push({ type: 'endingRejected', mapId: this.mapId, endingId, via });
      return false;
    }
    const isNew = setEndBitOn(this.profile, endingId);
    const section = endSectionOf(this, endingId);
    /** @type {any} */ const effects = { type: 'ending', mapId: this.mapId, endingId, unlocked: true, isNew, via, section: section ?? null };
    if (section === 0) {
      setMissionSwitchRoP3(g, 4, 1); // setSwitchEndOn -> setMissionSwitch @0x4f4b8..@0x4f4e0
      effects.mission = 4;
    } else if (section === 1) {
      setMissionSwitchRoP3(g, 5, 1); // setSwitchEndOn -> setMissionSwitch @0x4f4b8..@0x4f4e0
      effects.mission = 5;
    } else if (section === 2) {
      setMissionSwitchRoP3(g, 0xe, 1); // setSwitchEndOn -> setMissionSwitch @0x4f4b8..@0x4f4e0
      g.clearCount = 1;
      effects.mission = 0xe;
      effects.clearCnt = 1;
    }
    this.effects.push(effects);
    return isNew;
  }

  /** Unlock without death via the op95 route — exposed for the cascade test.  @param {any} endingId @this {any} */
  unlockEnding(endingId) {
    return this._unlockEnding(endingId, { via: 'host' });
  }

  // ---- acquisition popups (_evtNtPopup @0xbca28, vm-runtime steps 27/28) ----

  /** stopSkip FIRST (the native setEvtPopup refuses while skipping), fill the
   *  one 32-byte popup record, SM_PlayEff(0,0), then wait until dismissal
   *  (isNtPopup: type 0..3). Types: 0 item, 1 character, 2 keyword,
   *  3 profile; 4 is select; -1 closed. RoP2's _openRoP2Popup shape reused. 
 * @param {any} type
 * @param {any} fields
 * @this {any}
 */
  _openRoP3Popup(type, fields, { arg = -1 } = {}) {
    this.skipping = false;
    this.popup = { type, ...fields, arg, title: null, text: null };
    // D-1: the native cue is ONE SM_PlayEff(0,0) — op 93/99/102
    // (@0x450bc/@0x44f98/@0x45010) and op 37 (@0x45a94) each emit exactly one
    // effect. The `sound` effect IS that play; the `popup`/`acquire` effects
    // are host surfaces and carry no SFX (boot.js no longer maps them).
    this.effects.push({ type: 'sound', mapId: this.mapId, a: 0, b: 0 });
    this.effects.push({ type: 'popup', mapId: this.mapId, popupType: type, ...fields });
    this.wait = 'popup';
    return 0;
  }

  // ---- the three countdowns (vm-runtime step 22) ----

  /* GameFrame_TimerOn @0x50224 shape: limit, accum 0, armed PAUSED (the
   *  TimerPause(0)-then-(1) tail arms without running; the first room-idle
   *  tick resumes — RoP2's hard-won clock policy preserved verbatim). */
  /** @this {any} @param {any} t @param {any} limitMs @param {any} style */
  _roP3TimerOn(t, limitMs, style) {
    // [rop3-parity-lifecycle] GameFrame+0x29: TimerOn stores its style byte
    // (@0x501d8), RTimerOn stores 1 (@0x4fe90); only initDGameData (@0x4d88c)
    // and loadDGameData (@0x4df00) rewrite it — TimerOff/TimerInit never do,
    // so the saved dg_u+0x00 flag is this sticky byte.
    this.game.timerFlag29 = t === this.game.rTimer ? 1 : (u8(style) !== 0 ? 1 : 0);
    // GameFrame_TimerOn @0x501c4 stores the start, then the
    // TimerPause(0)/TimerPause(1) pair re-samples at @0x50110-@0x50114 and
    // @0x50120-@0x50138: the interval between those calls is already
    // accumulated. RTimerOn @0x4fe5c has the same two-sample sequence.
    const armSample = this._wallSample();
    const pauseSample = this._wallSample();
    t.limitMs = limitMs;
    t.elapsedMs = armSample !== null && pauseSample !== null ? pauseSample - armSample : 0;
    t._pollGapMs = 0; // the fresh bank holds no drawTimer sample gap yet
    t.paused = true;
    t.loaded = true;
    t.style = style;
  }

  /* GameFrame_TimerOff: TimerInit zeroes the cells UNCONDITIONALLY
   *  (@0x50224 strd +0x20/+0x10/+0x18 — even when nothing was loaded) and
   *  the tick pair disarms unconditionally (@0x502c4/@0x502c8). Returns
   *  whether the clock had been loaded. */
  /** @this {any} @param {any} t */
  _roP3TimerOff(t) {
    const wasLoaded = t.loaded === true;
    t.limitMs = 0;
    t.elapsedMs = 0;
    t._pollGapMs = 0;
    t.paused = true;
    t.loaded = false;
    if (t === this.game.timer2) {
      this.game.tickTimeS = -1;
      this.game.tickEvtNum = -1;
    }
    return wasLoaded;
  }

  /* The TimerPause(1)/RTimerPause(1) banking arm (GameFrame_TimerPause
   *  @0x5011c-0x50138, R twin @0x4fe24-0x4fe40), for pause owners that commit
   *  through a fresh wall sample: sample MC_knlCurrentTime, accrue the sliver
   *  since refMs on top of the stored draw gap, and retire the gap — the
   *  stored elapsedMs is the durable bank now, and save/rank/HUD readers
   *  must see it whole, not minus the gap. */
  /** @this {any} @param {any} t @param {any} refMs */
  _commitRoP3PauseSample(t, refMs) {
    const pauseSample = this._wallSample();
    if (pauseSample !== null && refMs !== null) t.elapsedMs += pauseSample - refMs;
    if (Number.isFinite(t._pollGapMs) && t._pollGapMs !== 0) t._pollGapMs = 0;
  }

  /* GameFrame_RTimerOff @0x4ff78: Pause(1) banks, then the score flag
   *  splits — flag 0 zeroes the +0x50 rank word (@0x4ff9c, +0x4a UNTOUCHED),
   *  flag 1 writes +0x4a = 1 (@0x4ffc0) and +0x50 = getRTimerLimit
   *  (limit-accum REMAINING, @0x4ffd0) — then RTimerInit(0) PRESERVES the R
   *  cells (@0x4fee4 beq skips the zeroing) and the +0x58 selector goes off.
   *  The tick pair is never touched here. The port freezes the preserved
   *  cells (paused + unloaded): the native +0x48 = 0 left by Init(0) only
   *  gates wall accrual, which the port's explicit elapsedMs has no form
   *  of, so nothing may accrue or poll R again until the next RTimerOn. */
  /** @this {any} @param {any} scoreFlag */
  _roP3RTimerOff(scoreFlag) {
    const g = this.game;
    const t = g.rTimer;
    if (scoreFlag) {
      g.rankFlag = 1;
      // RTimerOff banks through RTimerPause(1) BEFORE reading (@0x4ff84):
      // the pause takes its OWN wall sample (@0x4fe28) and banks now - start
      // (@0x4fe40), so +0x50 is limit - BANK (@0x4ffd0) with the draw's gap
      // committed, not dropped. Already-paused (or limit-gated) R returns
      // before the banking arm (@0x4fe08/@0x4fe48): the bank stays
      // elapsed-minus-gap. Read the reference BEFORE sampling: _wallSample
      // restamps _lastWallMs.
      if (t.limitMs > 0 && t.paused !== true) {
        const refMs = Number.isFinite(this._lastWallMs) ? this._lastWallMs : null;
        this._commitRoP3PauseSample(t, refMs);
      }
      const gap = Number.isFinite(t._pollGapMs) ? t._pollGapMs : 0;
      g.rankFrameTimeMs = t.limitMs - (t.elapsedMs - gap);
    } else {
      g.rankFrameTimeMs = 0;
    }
    t.paused = true;
    t.loaded = false;
    g.rTimerOn = false;
  }

  /* Pause BOTH chapter and R timers while an event/menu/quicksave owns the
   *  frame (step 26 pause points); resume(0) from room-idle ticks and from
   *  every minigame PLAY frame (MiniGame_Render forces them running). The
   *  limit guard mirrors the native Pause proceed rule (limit-hi == 0 AND
   *  limit-lo != 0, @0x50140-0x5014c / @0x4fe48-0x4fe54 — a negative chapter
   *  limit never pauses); R additionally needs its +0x49 loaded byte, so a
   *  stopped R (cells preserved by RTimerInit(0)) stays frozen. */
  /** @this {any} @param {any} flag */
  pauseRoP3Timers(flag) {
    const want = flag === true;
    const c = this.game.timer2;
    if (c.limitMs > 0 && c.paused !== want) c.paused = want;
    const r = this.game.rTimer;
    if (r.loaded && r.limitMs > 0 && r.paused !== want) r.paused = want;
    return want;
  }

  /** Whether a HUD menu or leaf (bag, mission, minimap, gamemenu) was opened
   *  by this frame's KeyProc or is currently open in the host. 
 * @this {any}
 */
  isHudMenuOpen() {
    if (typeof this.world3Hooks?.isMenuOpen === 'function') {
      if (this.world3Hooks.isMenuOpen() === true) return true;
    }
    return this._hudMenuOpen === true;
  }

  /* The banking half of TimerPause(1)/RTimerPause(1) (GameFrame_TimerPause
   *  @0x500dc: accum += now - start, @0x5011c-0x50138; R twin @0x4fe24-0x4fe40):
   *  accrue a running interval onto every eligible clock WITHOUT resuming
   *  and WITHOUT polling. A clock already paused banks NOTHING — the native
   *  paused-byte compare (@0x500fc) returns at @0x50100 before the banking
   *  arm, so MiniGame_SetPop/ExitMiniGame on a load-paused clock (a result
   *  before the first PLAY render) accrues zero, and QuickSave_OnMsgOpen's
   *  bank only ever collects genuinely running time. Eligibility mirrors
   *  advanceGameClock's accrual doors (chapter limit != 0, R loaded). */
  /** @this {any} @param {any} deltaMs */
  bankRoP3Timers(deltaMs) {
    if (!Number.isFinite(deltaMs)) {
      throw new RangeError(`bankRoP3Timers: deltaMs must be a finite number, got ${String(deltaMs)}`);
    }
    const g = this.game;
    for (const which of ['chapter', 'r']) {
      const t = which === 'r' ? g.rTimer : g.timer2;
      if (which === 'r' ? !t.loaded : t.limitMs === 0) continue;
      if (t.paused) continue; // @0x500fc beq @0x50100: paused banks nothing
      // GameFrame_drawTimer evaluates bank + (currentTime - start) into a
      // STACK temporary (@0x51c94-0x51ca4, R twin @0x51c68-0x51c90) and never
      // writes the bank back: the draw's sample gap is not bankable. The
      // port holds it inside elapsedMs between polls (the 51/101 observable),
      // so drop the stored gap before the durable accrual lands — otherwise
      // the pause bank charges the last draw twice (76 / 59924, not 75 /
      // 59925). After this call elapsedMs is the pure bank again.
      const prev = Number.isFinite(t._pollGapMs) ? t._pollGapMs : 0;
      if (prev !== 0) t.elapsedMs -= prev;
      t._pollGapMs = 0;
      if (deltaMs !== 0) t.elapsedMs += deltaMs;
    }
    return null;
  }

  /* Accrue VM game time onto every armed clock and run the drawTimer poll
   *  (the only timer writer in the room path). Mid-minigame (wait
   *  'minigame') the frame is MiniGame_Render's: it FORCES the GameFrame
   *  clocks running every PLAY frame (chapter TimerPause(0) @0x7dfe0/
   *  @0x7dfe4 -> @0x500dc, RTimerPause(0) @0x7e054 -> @0x4fde4, behind the
   *  ctx+4==-1 popup gate @0x7dfc8-@0x7dfd0 — the host only calls with the
   *  slot's PLAY popup up) and then tail-calls drawTimer(1) (@0x7dfe8 mov
   *  r0,#1; @0x7dff4 b -> @0x5129c). Pack 3's own arg gate (@0x512a4 str
   *  r0,[sp,#0x68]; @0x51328 ldr fp,[sp,#0x68]; @0x5132c cmp fp,#0; @0x51330
   *  bne @0x513ec) sits ABOVE the alarm block (@0x51334) and the expiry
   *  engine (@0x51348 beq @0x51c34 -> @0x51ce8 b @0x502e8), both of which
   *  have no other entry (@0x51334 fall-through-only, @0x51c34 only from
   *  @0x51348): the in-minigame poll accrues and NEVER fires alarm or
   *  expiry. Expiry converts on the first room-idle drawTimer(0) poll after
   *  exit — the @0x51ccc limit-vs-elapsed compare is the only detector. */
  /** @this {any} @param {any} deltaMs */
  advanceGameClock(deltaMs) {
    if (!Number.isFinite(deltaMs)) {
      throw new RangeError(`advanceGameClock: deltaMs must be a finite number, got ${String(deltaMs)}`);
    }
    const g = this.game;
    if (this.wait === 'minigame') {
      // MiniGame_Render resumes AFTER the slot renderer. TimerPause(0)
      // restamps a paused clock's anchor (@0x50114), so only an already
      // running clock owns this interval. The first PLAY frame after load
      // or a result popup merely resumes; drawTimer(1) never polls.
      this.bankRoP3Timers(deltaMs);
      // The native gate resumes CHAPTER first (@0x7dfdc -> @0x7dfe4),
      // returning through drawTimer(1); R is checked only when chapter
      // was already running (@0x7e044 -> @0x7e054). Both load-paused
      // clocks therefore re-anchor on separate PLAY renders.
      if (g.timer2.limitMs > 0 && g.timer2.paused) g.timer2.paused = false;
      else if (g.rTimer.loaded && g.rTimer.limitMs > 0 && g.rTimer.paused) g.rTimer.paused = false;
      return null; // drawTimer(1): past the @0x51330 gate — accrue, never poll
    }
    if (deltaMs === 0) return null;
    let fired = null;
    for (const which of ['chapter', 'r']) {
      const t = which === 'r' ? g.rTimer : g.timer2;
      // Both running clocks accrue (wall time runs for both); the SELECTED
      // clock alone is polled. Chapter gates on limit != 0 (@0x513f4), R on
      // its +0x49 loaded byte (@0x512c4 — a stopped R keeps its cells but
      // never accrues or polls again).
      if (which === 'r' ? !t.loaded : t.limitMs === 0) continue;
      if (t.paused) continue;
      t.elapsedMs += deltaMs;
      const r = this._pollRoP3Timer(which, t);
      if (r) fired = fired ? `${fired}+${r}` : r;
    }
    return fired;
  }

  /* GameFrame_drawTimer @0x51334: ONE event per poll over the SELECTED
   *  clock only (@0x51c34). The tick-armed state is snapshotted at entry:
   *  armed -> the alarm arm (remaining < secs*1000 trips) and RETURN
   *  (@0x51cc8 -> @0x513d8, never falls into expiry); disarmed at entry ->
   *  the expiry arm (@0x51348 beq @0x51c34 -> @0x51ce8 b TimerGameOver).
   *  Expiry shares _fireRoP3TimerExpiry for both clocks (native
   *  TimerGameOver always runs the CHAPTER TimerOff @0x502f8, even for R). */
  /** @this {any} @param {any} which @param {any} t */
  _pollRoP3Timer(which, t) {
    const g = this.game;
    const selected = g.rTimerOn ? 'r' : 'chapter';
    if (which !== selected) return null;
    // GameFrame_drawTimer @0x512e0 first calls getCurRemainTime, whose
    // MC_knlCurrentTime sample is @0x500b0; the later elapsed/expiry compare
    // independently samples again at @0x51c9c. The interval between the two
    // calls counts for the expiry check (the alarm threshold keeps the first
    // remaining value).
    const remainSample = this._wallSample();
    const expirySample = this._wallSample();
    // drawTimer @0x51c94-0x51ca4 (R twin @0x51c68-0x51c90) evaluates
    // bank + (currentTime - start) at the SECOND sample (strd [sp,#0x70])
    // without writing the bank back, so each poll observes the wall gap
    // between the two samples exactly once. The port's elapsedMs IS that
    // per-poll elapsed observable (its bank accrues host slices, not wall),
    // so the current poll's sample gap lands in elapsedMs by REPLACING the
    // previous poll's gap: stacking it would charge the first poll's gap
    // again on every later poll (51 then 102 instead of the native 51 then
    // 101), and dropping it would lose wall time the native compare
    // charges (50 then 100).
    let remaining = t.limitMs - t.elapsedMs;
    let elapsedForExpiry = t.elapsedMs;
    if (remainSample !== null && expirySample !== null && t.paused !== true) {
      const gap = expirySample - remainSample;
      const prev = Number.isFinite(t._pollGapMs) ? t._pollGapMs : 0;
      t.elapsedMs += gap - prev;
      t._pollGapMs = gap;
      // The alarm threshold keeps the FIRST sample's remaining
      // (getCurRemainTime @0x500b0-0x500cc: limit + start - accum - now1).
      remaining = t.limitMs - (t.elapsedMs - gap);
      elapsedForExpiry = t.elapsedMs;
    }
    if (g.tickTimeS !== -1) {
      if (remaining < g.tickTimeS * ROP3_MS_PER_SECOND) {
        return this._fireTimerAlarm(t, { staleRemainingMs: remaining, rearm: 'poll', expirySample });
      }
      return null;
    }
    const gated = which === 'r' ? t.loaded : t.limitMs !== 0;
    if (gated && elapsedForExpiry >= t.limitMs) {
      this._fireRoP3TimerExpiry();
      return 'expiry';
    }
    return null;
  }

  /* The drawTimer alarm block (@0x51368-0xd4) and the TimePlus armed tail
   *  (@0x51d88-0xd0) share this shape: pause the given (selected) clock,
   *  dispatch with the pair INTACT, and disarm ONLY on a successful hit.
   *  A miss (falsy dispatch — including busy, which native checkAndDoEvent
   *  reports as 0, never a throw) keeps the pair armed AND the clock held
   *  paused, so the next room-idle poll retries (@0x51394 beq). A hit
   *  re-reads the pair the handler may have re-armed via op34: tick <= 0
   *  disarms both (@0x513a8 / @0x51dc4), otherwise the poll arm keeps the
   *  re-arm iff the STALE remaining still clears the new threshold
   *  (@0x513c0 bgt keep, equality consumes) while the TimePlus arm keeps
   *  unconditionally (its strble/strhle pair has no threshold compare). */
  /** @this {any} @param {any} t */
  _fireTimerAlarm(t, { staleRemainingMs = null, rearm = 'poll', expirySample = null } = {}) {
    const g = this.game;
    if (g.tickTimeS === -1) return null;
    const evt = g.tickEvtNum;
    // Pause(1) limit guard (limit-hi > 0, or hi == 0 with lo != 0 —
    // @0x50140-0x5014c / @0x4fe48-0x4fe54): a non-positive limit never
    // pauses. An already-paused clock returns before the banking arm
    // (@0x500fc / @0x4fe04), sampling nothing and banking nothing.
    if (t.limitMs > 0 && t.paused !== true) {
      t.paused = true;
      if (rearm === 'poll' && expirySample !== null) {
        // The drawTimer alarm block calls TimerPause(1) (@0x51ca8-0x51cac
        // chapter / @0x51374-0x51378 R), which takes the THIRD wall sample
        // (@0x50120 / @0x4fe28) and banks now - start (@0x50138 / @0x4fe40):
        // the draw's gap is committed, not transient. Commit the sliver
        // since the second sample and retire the gap.
        this._commitRoP3PauseSample(t, expirySample);
      } else {
        // The TimerTimePlus tail (@0x51d9c / @0x51de4) pauses with no poll
        // in flight: the stored gap (if any) is a stale draw temporary
        // whose wall interval the host slices already cover, so retire it
        // without a fresh wall sliver (reader values unchanged).
        const prev = Number.isFinite(t._pollGapMs) ? t._pollGapMs : 0;
        if (prev !== 0) {
          t.elapsedMs -= prev;
          t._pollGapMs = 0;
        }
      }
    }
    this.effects.push({ type: 'timerAlarm', mapId: this.mapId, eventId: evt });
    // Native checkAndDoEvent stores the trigger latch FIRST (strb @0x4be24),
    // before the busy/miss check — so even a busy miss leaves em[0] = 0xFF.
    g.eventKind = ROP3_TRIGGER_GENERIC;
    let fired = false;
    try {
      fired = this.dispatchEvent(ROP3_TRIGGER_GENERIC, evt);
    } catch (err) {
      if (!/event busy/.test((/** @type {any} */ (err))?.message ?? '')) throw err;
      fired = false;
    }
    // GameFrame_drawTimer @0x5138c dispatches the alarm and BOTH exits (miss
    // @0x51394 beq and the consumed path @0x513d8) converge on `mvn r0,#4`
    // then the tail `b GameFrame_KeyReleased @0x511fc`: the held direction,
    // the 64-bit mouse-hold anchor and the fast-motion latch are cleared even
    // when the alarm is silent. TimerTimePlus has the same tail at
    // @0x51dd4-@0x51ddc (both share `_fireTimerAlarm`).
    if (this.world3) this.world3KeyUp();
    if (!fired) return 'alarm-silent';
    if (g.tickTimeS <= 0) {
      g.tickTimeS = -1;
      g.tickEvtNum = -1;
      return 'alarm';
    }
    if (rearm === 'poll' && staleRemainingMs !== null
        && !(staleRemainingMs > g.tickTimeS * ROP3_MS_PER_SECOND)) {
      g.tickTimeS = -1;
      g.tickEvtNum = -1;
    }
    return 'alarm';
  }

  /** @this {any} */
  _fireRoP3TimerExpiry() {
    bankSet1(this.game.swEventBytes, ROP3_TIMER_EVENT_BIT, 1);
    this._roP3TimerOff(this.game.timer2);
    this.effects.push({ type: 'timerExpiry', mapId: this.mapId, eventBit: ROP3_TIMER_EVENT_BIT });
    // Native TimerGameOver tail-branches to checkAndDoEvent, which returns
    // 0/1 and never throws — including while an event owns the frame (the
    // op32-inside-event tail reaches here with the script still running, so
    // busy is a MISS here exactly as in _fireTimerAlarm, one-shot). The
    // trigger latch stores first (@0x4be24), even on that miss.
    this.game.eventKind = ROP3_TRIGGER_GENERIC;
    try {
      return this.dispatchEvent(ROP3_TRIGGER_GENERIC, ROP3_TIMER_EXPIRY_CHUNK);
    } catch (err) {
      if (!/event busy/.test((/** @type {any} */ (err))?.message ?? '')) throw err;
      return false;
    }
  }

  /** QA/host seam (overrides RoP1's bit-110/chunk-11 fireTimerExpiry): the
   *  VM's own clock must have reached zero first. 
 * @this {any}
 */
  fireTimerExpiry() {
    this.throwIfBlocked();
    if (this.wait !== null || this.funcQueue.length > 0) {
      throw new Error(`fireTimerExpiry: event busy (wait=${this.wait}, queued=${this.funcQueue.length})`);
    }
    const t = this.game.timer2;
    if (!(t.limitMs > 0 && t.elapsedMs >= t.limitMs)) {
      throw new Error(
        `fireTimerExpiry: the RoP3 chapter clock has not reached zero (limitMs=${t.limitMs}, elapsedMs=${t.elapsedMs}); advance it honestly first`,
      );
    }
    return this._fireRoP3TimerExpiry();
  }

  // ---- frame loop: deferred stages, banner, honest clock accrual ----

  /* One render frame: the interpreter frame, then EventMgr_Render's
   *  drawScreenEffect -> drawEvtEffSeeTime step (@0x4c28c/@0x4c340, after
   *  tickEvent) while the event still owns the frame. */
  /** @this {any} @param {any} deltaMs @param {any} nowMs */
  tick(deltaMs = ROP3_TICK_MS, nowMs = null) {
    this._tickSeq = (this._tickSeq | 0) + 1; // [P3-C05] boot's held-frame test (heldRenderFrame)
    this._world3DrawDeferred = false;
    this.world3EffFrame = null; // [P3-C08] drawn again below only on a live-map event frame
    this._frameWasEvent = false;
    this._eventTickNoDraw = false;
    this.lastFrameNoDraw = false;
    this._tickRoP3(deltaMs, nowMs);
    // [S19-26] EventMgr_tickEvent @0x4bf38..@0x4bf44 returns ONLY the battle
    // byte [em+0x74] on the op24 arm, and EventMgr_Render @0x4c024-@0x4c02c
    // returns at @0x4c248 when it is 0 — before Map_drawMap/drawText/effects.
    const eventTickNoDraw = this._eventTickNoDraw === true;
    this.lastFrameNoDraw = eventTickNoDraw;
    if (this._world3DrawDeferred) {
      this._world3DrawDeferred = false;
      // [P3-C06] EventMgr_Render @0x4c080-@0x4c08c reads [em+0x5f8] AFTER tickEvent:
      // 0 -> Map_drawMap(0) @0x4c294; else drawOffScreen @0x4c090 replaces it, so the
      // live map, its per-draw cells and its particle UM_Rand draws do not run.
      if (!eventTickNoDraw && this._eventRendersFrame() && (this.offscreenMode & 0xff) === 0) {
        this._world3DrawMap(0);
        this._world3EffdrawFrame(); // [P3-C08] @0x4c298-@0x4c2bc, the same live-map branch (H-2)
      }
    }
    // EventMgr_Render's screen-effect + mosaic tail: only on a frame the
    // EventMgr element rendered (a GameFrame_Render frame that dispatched an
    // event mid-draw does not reach them). drawScreenEffect @0x44ed0 =
    // drawEffSprite (@0x44ed4) THEN drawEvtEffSeeTime (@0x44edc). The op24
    // no-draw frame never reaches them either (@0x4c02c).
    if (this._frameWasEvent && !eventTickNoDraw) {
      this._effSpriteFrameEnd(); // [P3-C05]
      this._seeTimeFrameEnd();
      this._mosaicFrameEnd();
    } else {
      this.world3Mosaic = null;
      this.evtSprFrame = null; // [P3-C05] GameFrame_Render never draws EvtSpr
      this.seeTimeFrame = null; // [P3-C07] nor the clock
    }
    return this.snapshot();
  }

  /* [P3-C22] EventMgr_loadCloseImage @0x4a4ac (op52 @0x4a744, op53 @0x4a5e0):
   *  freeCloseImage @0x4a4d8, GM_LoadImage(_imgCloseUp, "ic/IMG_CU_%02d")
   *  @0x4a4ec, Gbm_CreateGbmData(_cCloseUpFrame, "ic/MGR_CU") @0x4a500,
   *  DM_makeOffScreenBuffer @0x4a504, Map_drawMap(0) @0x4a50c,
   *  DM_BoxBlurLCD(lcd, 1) @0x4a520. The Map_drawMap is a REAL draw (it steps
   *  the per-draw cells like the frame's own); its op list is what the host
   *  blurs into the snapshot. Never runs under skip (setTextScript returns at
   *  @0x4a580). A fresh object per load: the host keys its snapshot cache on
   *  object identity. */
  /** @this {any} @param {any} image */
  _loadCloseImage(image) {
    this._world3DrawMap(0);
    this.closeUpLoad = { seq: (this.closeUpLoad?.seq ?? 0) + 1, image: image & 0xff, frame: this.world3Frame };
  }

  /* [P3-C06] EventMgr_setBlur / setGrayScale (rop3OffscreenStep). The capture's
   *  Map_drawMap(0) (@0x42864 / @0x427b0) is a REAL draw — it steps the per-draw
   *  cells, as _loadCloseImage's does — and its op list is what boot paints and
   *  post-processes ONCE. Runs under skip too (neither setter reads [em+0x17]). */
  /** @this {any} @param {any} want @param {any} on */
  _setOffscreen(want, on) {
    const r = rop3OffscreenStep(this.offscreenMode, want, on);
    this.offscreenMode = r.mode;
    if (r.capture) {
      this._world3DrawMap(0);
      this._offscreenSeq = (this._offscreenSeq | 0) + 1;
      this.offscreenLoad = { seq: this._offscreenSeq, kind: want, frame: this.world3Frame };
    }
    if (r.free) this.offscreenLoad = null;
    return r;
  }

  /** Map_drawMap 0x751f4 for this frame (see _tickRoP3). Nest-safe: a native
   *  OK press inside GameFrame_Render's Map_drawMap(1) can dispatch an event
   *  whose first op is 52, which nests Map_drawMap(0) (0x4a50c); the outer
   *  in-draw flag must survive (@see _world3DispatchInDraw). 
 * @param {any} drawCursor
 * @this {any}
 */
  _world3DrawMap(drawCursor) {
    const outer = this._world3InDraw === true;
    this._world3InDraw = true;
    try {
      this._world3DrawMapInner(drawCursor);
    } finally {
      this._world3InDraw = outer;
    }
  }

  /** @this {any} @param {any} drawCursor */
  _world3DrawMapInner(drawCursor) {
    const drawOpts = typeof this.world3Hooks?.drawOptions === 'function' ? this.world3Hooks.drawOptions() : {};
    let particles = this._cursorParticles() ? 1 : 0;
    if (particles !== 0 && (drawOpts?.parObjects ?? 1) === 0 && applyRoP3Patch(this.patchPolicy, 'ROP3-B30', 'vm:drawMapParticleGate', drawOpts)) particles = 0;
    this.world3Frame = W3.mapDrawMap(this.world3, drawCursor,
      typeof this.world3Hooks?.drawLists === 'function' ? this.world3Hooks.drawLists() : {},
      // _iOptionSel[3]/[4] (fgi / bgi layers): OptMainMenu_setFirst @0x53d90/
      // @0x53d9c defaults both to 1; the host may override from the profile.
      // ORIGINAL-BUG P3-S08-10: Map_drawMap @0x758f0 gates the cursor particle set only on its pointer, not option cell 5
      { fgiOption: 1, bgiOption: 1, particles, ...(drawOpts ?? {}) });
  }

  /* [P3-C08] EventMgr_Render @0x4c298-@0x4c2bc: `ldrb [em+0x452]; beq` then
   *  Map_EffdrawMap(s8 [em+0x456], s16 [em+0x454]) right after Map_drawMap(0) @0x4c294,
   *  on the live-map branch only (offscreen byte 0 @0x4c08c). Same lists/options as the
   *  frame's Map_drawMap; the par walk re-runs the kind-5 sims (env.parObject). */
  /** @this {any} */
  _world3EffdrawFrame() {
    this.world3EffFrame = null;
    if ((this.effDraw.on & 0xff) === 0) return;
    const lists = typeof this.world3Hooks?.drawLists === 'function' ? this.world3Hooks.drawLists() : {};
    const opts = { fgiOption: 1, bgiOption: 1, ...(typeof this.world3Hooks?.drawOptions === 'function' ? this.world3Hooks.drawOptions() : {}) };
    this.world3EffFrame = W3.mapEffdrawMap(this.world3, s8(this.effDraw.effect & 0xff), W3.rop3S16(this.effDraw.alpha), lists, opts);
  }

  /* EventMgr_Render @0x4bfd8 draws past its tickEvent only while the event
   *  keeps the frame (tickEvent != 0 @0x4c02c), the skip byte +0x17 is clear
   *  (@0x4c034) and neither the staff (+0x503 @0x4c044) nor the gameover
   *  (+0x5c9 @0x4c050) arm owns it; a running minigame is another element. */
  /** @this {any} */
  _eventRendersFrame() {
    if (this.error) return false;
    if (this.wait === null && this.funcQueue.length === 0) return false;
    return !(this.skipping || this.wait === 'gameover' || this.wait === 'credits' || this.wait === 'minigame');
  }

  /* [P3-C05] EventMgr_loadEvtSpr @0x4aa10 against the live LCD (the _400
   *  sprite rule reads [lcd+0x4e] @0x4aa80) and the host's art (the container
   *  Gbm_CreateImage @0x4aad8 loads; unknown -> loaded). */
  /** @this {any} @param {any} bytes */
  _loadEvtSpr(bytes) {
    const loadable = this.world3Hooks?.evtSprLoadable;
    return rop3LoadEvtSpr(this.evtSpr, bytes, {
      lcdH: this.world3.lcdH,
      /** @param {any} name @param {any} container */
      loadable: (name, container) => (typeof loadable === 'function' ? loadable(name, container) === true : true),
    });
  }

  /* [P3-C05] drawScreenEffect -> EventMgr_drawEffSprite @0x43e90 on a frame
   *  EventMgr_Render draws (§ _eventRendersFrame: tickEvent != 0, skip byte
   *  clear @0x4c034, no staff/gameover arm): one walk (rop3DrawEffSpriteFrame),
   *  `evtSprFrame` = that frame's draw list for the painter. */
  /** @this {any} */
  _effSpriteFrameEnd() {
    this.evtSprFrame = null;
    if (!this._eventRendersFrame()) return;
    const hook = this.world3Hooks?.evtSprMaxFrame;
    this.evtSprFrame = rop3DrawEffSpriteFrame(this.evtSpr, {
      lcdW: this.world3.lcdW,
      lcdH: this.world3.lcdH,
      /** @param {any} name @param {any} motion */
      maxFrame: (name, motion) => {
        const n = typeof hook === 'function' ? hook(name, motion) : -1; // SP_getMaxFrame @0x8a930
        return Number.isInteger(n) ? n : -1;
      },
    });
  }

  /* [S03-06] EventMgr_drawFocusLine @0x43e14, its state half: the boot paints
   *  s/SPR_CCTR (action 0, dir 0, the s8 cell at [em+0x548]) at the LCD centre
   *  and calls this with SP_drawSprite's returned frame; the native stores
   *  returned + 1 back into +0x548 (@0x43e74-@0x43e78). Called once per
   *  EventMgr_Render, so the cell advances one per event frame. */
  /** @this {any} @param {any} drawnCell */
  stepFocusLine3(drawnCell) {
    return EVT3.evtStepFocusLine3(this.evtLayers, drawnCell);
  }

  /* [S03-02] EventMgr_drawParEff @0x43488: one ParticleOnIdle frame on the
   *  op-78 set (plus the re-burst when it ran dry), pushing one
   *  { frame, x, y, alpha } per emitter-0 particle draw; the shared cell
   *  [em+0x63c] advances per draw (@0x4346c-@0x43474). */
  /** @this {any} @param {any} maxFrame @param {any} push */
  drawEventParEff3(maxFrame, push) {
    return EVT3.evtDrawParEff3(this.evtLayers, this._parObjEnv(), { maxFrame, push });
  }

  /* MC_knlCurrentTime seam for ParticleOnIdle @0x85a78: the native idle walk
   *  samples the real millisecond clock at every draw (@0x85f40) and subtracts
   *  the set's stored stamp (@0x85f50-@0x85f5c). The host wires the native
   *  integer wall clock (ftime/CLOCK_REALTIME), so an input-only repaint, a
   *  capture draw or an extra draw inside one native frame is anchored to the
   *  ACTUAL time since the previous real draw, never to a frame-period
   *  constant, and never charged twice. Deterministic ticks (tests / a host
   *  without the seam) keep using the explicit `elapsedMs` delta. */
  /** @this {any} @param {any} now */
  setParticleWallClock(now) {
    this._particleWallNow = typeof now === 'function' ? now : null;
    this._particleWallAt = null;
  }

  /* MC_knlCurrentTime seam for the timer call boundaries (GameFrame_TimerOn
   *  @0x501c4/@0x50120, drawTimer @0x500b0/@0x51c9c). The native functions
   *  sample ftime individually, so the interval spent between the calls is
   *  real elapsed time. Deterministic tests/hosts without the seam keep the
   *  explicit slice delta only. */
  /** @this {any} @param {any} now */
  setWallClock(now) {
    this._wallNow = typeof now === 'function' ? now : null;
  }

  /** @this {any} */
  _wallSample() {
    if (typeof this._wallNow !== 'function') return null;
    try {
      const value = this._wallNow();
      if (!Number.isFinite(value)) return null;
      // The pause-sample owners (TimerPause(1)/RTimerPause(1)) bank now -
      // start through their OWN sample; the port commits the wall sliver
      // since the previous sample, so remember it here, at the single funnel.
      this._lastWallMs = Math.trunc(value);
      return this._lastWallMs;
    } catch { return null; }
  }

  /* Re-anchor the MC_knlCurrentTime sample (GameFrame_ShowNotify @0x50180:
   *  a backgrounded/resumed frame charges no hidden wall time). */
  /** @this {any} */
  reanchorParticleWallClock() {
    if (typeof this._particleWallNow !== 'function') return;
    let now = null;
    try { now = this._particleWallNow(); } catch { now = null; }
    this._particleWallAt = Number.isFinite(now) ? Math.trunc(now) : null;
  }

  /* The MC_knlCurrentTime advance for one REAL draw: the wall delta from the
   *  previous draw when the host clock is wired, else the explicit delta.
   *  ParticleOnIdle takes TWO samples per draw: @0x85f40 computes
   *  now - stamp (a SIGNED 64-bit delta; a rollback goes negative and does not
   *  advance particle age, but does reduce the emitter accumulator), then
   *  @0x85ab8 samples again and stores that second value as the next stamp.
   *  MC_knlCurrentTime returns integer milliseconds, so no fraction carries
   *  across draws.
   *  ORIGINAL-BUG P3-S18-R2-07: the original particle elapsed time uses the non-monotonic wall clock, so a clock correction jumps or rewinds particles. */
  /** @this {any} @param {any} deltaMs */
  _particleAdvanceMs(deltaMs) {
    if (typeof this._particleWallNow !== 'function') {
      return Number.isFinite(deltaMs) ? Math.trunc(deltaMs) : 0;
    }
    let nowA = null;
    try { nowA = this._particleWallNow(); } catch { nowA = null; }
    if (!Number.isFinite(nowA)) return 0;
    const prev = Number.isFinite(this._particleWallAt) ? Math.trunc(this._particleWallAt) : null;
    if (prev === null) {
      // Stamp 0 (ParticleOnIdle @0x85aa8 takes the no-delta arm and only
      // stores the current sample at @0x85ab8).
      let first = null;
      try { first = this._particleWallNow(); } catch { first = null; }
      this._particleWallAt = Number.isFinite(first) ? Math.trunc(first) : Math.trunc(nowA);
      return 0;
    }
    const dt = Math.trunc(nowA) - prev;
    let nowB = null;
    try { nowB = this._particleWallNow(); } catch { nowB = null; }
    this._particleWallAt = Number.isFinite(nowB) ? Math.trunc(nowB) : Math.trunc(nowA);
    if (dt < 0 && applyRoP3Patch(this.patchPolicy, 'ROP3-B24', 'vm:particleAdvanceMs', { dt })) return 0;
    return dt;
  }

  /* [P3-C05] One EventMgr_Render on a frame the host does not tick because
   *  the PLAYER owns the wait — an OK-held text box (no dwell) or an event
   *  popup. Natively tickMovie holds (BUSY -> tickEvent 1), so Render still
   *  walks drawScreenEffect once (@0x4c28c / @0x4c340): drawEffSprite then
   *  drawEvtEffSeeTime (@0x44ed4 / @0x44edc) — and its last layer, the
   *  DM_ProdLcdMosaic UM_Rand samples (@0x4c244). boot.renderRoom calls this on
   *  an animated paint that no tick() preceded. [SB-16 H-1] Same order as tick().
   *  Returns whether a walk ran.
   *  `elapsedMs` is the MC_knlCurrentTime delta since the previous VM frame
   *  (EventMgr_Render @0x4bfe4 has no frame-length fixup: ParticleOnIdle
   *  @0x85f40-@0x85f5c subtracts the set's stored 64-bit stamp from the real
   *  clock; the host passes the pump slice's wall ms, or the wired wall clock
   *  above anchors it). */
  /** @this {any} @param {any} elapsedMs */
  heldRenderFrame(elapsedMs = ROP3_TICK_MS) {
    const held = (this.wait === 'dialogue' && this.dialogue !== null && !Number.isInteger(this.dialogue.dwell))
      || this.wait === 'popup';
    if (!held || this.skipping || this.error) return false;
    // [SB-17 H-3] a held frame is a whole native frame: MainFrame_Process @0x6e4d8 (counter
    // + 1, 0 once the old value passed 1000) and the wall clock MC_knlCurrentTime advance
    // (one pump step), then EventMgr_Render: Map_drawMap(0) @0x4c294 on the live-map branch
    // (offscreen byte 0 @0x4c08c) steps the scroll sprite +0xc8, the cover +0x72 and the
    // cursor/par particle sims; the Map_EffdrawMap redraw @0x4c2bc rides the same branch
    // (H-2); then drawScreenEffect and the mosaic (SB-15/16), tick()'s order.
    const dt = this._particleAdvanceMs(elapsedMs);
    this._hudMenuOpen = false;
    this.mainFrameProcess();
    this._particleClockMs = (this._particleClockMs ?? 0) + dt;
    // EventMgr_Render @0x4c018 -> Map_isCameraMoving @0x7271c; nonzero at
    // 0x4c020 branches to Map_procMovingCamera @0x76604 BEFORE EventMgr_tickEvent
    // @0x4bed4, independently of the held-text BUSY result.
    if (W3.mapIsCameraMoving(this.world3)) W3.mapProcMovingCamera(this.world3);
    if (this._eventRendersFrame() && (this.offscreenMode & 0xff) === 0) {
      this._world3DrawMap(0);
      this._world3EffdrawFrame();
    } else this.world3EffFrame = null;
    this._effSpriteFrameEnd();
    this._seeTimeFrameEnd();
    this._mosaicFrameEnd();
    return true;
  }

  /* One Menu-surface room frame: the menu Renders call Map_drawMap(0)
   *  unconditionally (QuickMenu_Render @0x89b78-@0x89b80, MiniMap_Render
   *  @0x86bdc-@0x86be4, MissionMenu_Render @0x87870-@0x87874) after the
   *  frame's MainFrame_Process @0x6e4d8. The draw is REAL: it idles the
   *  ambient par sets (Objects_drawObject kind-5 @0x83e8c -> ParticleOnIdle
   *  @0x85a78, MC_knlCurrentTime deltas) and the cursor-particle lane
   *  (@0x758f0/0x763cc), and the host replays its op list with hold 0 so the
   *  kept kind-1/kind-3 cells step (@0x83c1c-@0x83c48 / @0x83d94-@0x83dd0).
   *  `elapsedMs` is the wall delta; `stepMainFrame` follows the native
   *  MainFrame_Process on a menu frame (capture draws inside an existing
   *  frame pass false). */
  /** @this {any} */
  menuRenderFrame({ drawCursor = 0, elapsedMs = ROP3_TICK_MS, stepMainFrame = true } = {}) {
    if (this.error) return null;
    const dt = this._particleAdvanceMs(elapsedMs);
    if (stepMainFrame) this._mainFrameCount = (this._mainFrameCount | 0) > 0x3e8 ? 0 : (this._mainFrameCount | 0) + 1;
    this._particleClockMs = (this._particleClockMs ?? 0) + dt;
    this._world3DrawMap(drawCursor);
    return this.world3Frame;
  }

  /* QuickMenu_initFrame @0x87e64 -> MainFrame_InitFrame @0x6e4c4 zeroes counter. */
  /** @this {any} */
  resetMainFrameCount() {
    this._mainFrameCount = 0;
  }

  /* One extra Map_drawMap(drawCursor) INSIDE the current native frame
   *  (GameFrame_loadTitleImg @0x4fc20-@0x4fc24 before its blur @0x4fc38;
   *  GameMenu_OnMsgOpen @0x5915c-@0x59160). The op list is recorded so the
   *  host can step the draw-side object cells (hold 0 advances kind-3;
   *  kind-1 at the live MainFrame parity) even though only the frame's own
   *  draw is painted. */
  /** @this {any} @param {any} drawCursor */
  extraRoomDraw(drawCursor = 0) {
    if (this.error || !this.world3) return null;
    this._world3DrawMap(drawCursor);
    const q = Array.isArray(this.world3ExtraFrames) ? this.world3ExtraFrames : (this.world3ExtraFrames = []);
    q.push(this.world3Frame);
    if (q.length > 8) q.splice(0, q.length - 8);
    return this.world3Frame;
  }

  /** Consume the recorded extra draws (boot renderRoom steps their cells once).  @this {any} */
  takeRoomExtraFrames() {
    const q = Array.isArray(this.world3ExtraFrames) ? this.world3ExtraFrames : [];
    this.world3ExtraFrames = [];
    return q;
  }

  /* [rop3-parity-room] EventMgr_Render's LAST layer, DM_ProdLcdMosaic
   *  @0x4c244 (x 0, y 0, the LCD w/h, block = s8 em+0x5c6 > 0): it runs in
   *  the same frame right after EventMgr_tickEvent (@0x4c024) whenever the
   *  event keeps the frame (tickEvent != 0 @0x4c02c, skip byte +0x17 == 0
   *  @0x4c034, no staff/gameover arm @0x4c044/@0x4c050) — and draws its two
   *  UM_Rand samples there (sx then sy, @0x3f1b4/@0x3f1cc; range 0..rem-1, or
   *  0..block>>2 when the size divides). The draws are taken HERE, once per
   *  VM frame, so the session stream advances exactly as native whether or
   *  not the host paints; the painter replays `world3Mosaic`. */
  /** @this {any} */
  _mosaicFrameEnd() {
    this.world3Mosaic = null;
    if (!this.evtFx || !this._eventRendersFrame()) return;
    const ops = EVF.evtMosaicOps(this.evtFx, this.world3.lcdW, this.world3.lcdH);
    if (ops.length === 0) return;
    this.world3Mosaic = ops.map((op) => {
      const rw = op.w % op.block;
      const rh = op.h % op.block;
      const sx = this.rng(0, rw > 0 ? rw - 1 : op.block >> 2);
      const sy = this.rng(0, rh > 0 ? rh - 1 : op.block >> 2);
      return { ...op, rands: [sx, sy] };
    });
  }

  /* [rop3-parity-vm] _eventManager+0x5d4.. (the "see time" clock cells):
   *  state 5d4 (0xff = off; EventMgr_releaseRes @0x4a910 at every map load),
   *  counter 5d5, hour/min/sec 5d6/5d7/5d8, landing hour/min 5f6/5f7. */
  /** @this {any} */
  _seeTime() {
    const g = this.game;
    if (!g.seeTime || typeof g.seeTime !== 'object') {
      g.seeTime = { state: 0xff, counter: 0, hour: 0, min: 0, sec: 0, toHour: 0, toMin: 0 };
    }
    return g.seeTime;
  }

  /* EventMgr_drawEvtEffSeeTime @0x445a8 state walk — and records `seeTimeFrame`, the bytes the draw reads (boot paints them, effects.js rop3SeeTimeDraws). Runs at the end of an event frame that EventMgr_Render
   *  draws: the event still owns the frame, no skip (@0x4c034), no gameover
   *  / staff roll (@0x4c040/@0x4c04c). */
  /** @this {any} */
  _seeTimeFrameEnd() {
    this.seeTimeFrame = null; // [P3-C07]
    if (this.error) return;
    const st = this.game?.seeTime;
    if (!st || st.state === 0xff) return;
    if (this.wait === null && this.funcQueue.length === 0) return;
    if (this.skipping || this.wait === 'gameover' || this.wait === 'credits') return;
    const s = s8(st.state);
    // pre-draw arms @0x44638 (jump on the state)
    if (s === 10) {
      if (st.counter !== 0 && s8(st.counter) % 12 === 0) st.sec = Math.max(s8(st.sec) - 1, 0) & 0xff; // @0x44e98
    } else if (s === 11) {
      st.hour = this.rng(0, 12) & 0xff; // EventMgr_randCurSeeTime @0x44558
      st.min = this.rng(0, 59) & 0xff;
      st.sec = this.rng(0, 59) & 0xff;
    } else if (s === 12) {
      if (st.counter === 0) { st.sec = 0; st.hour = st.toHour; st.min = st.toMin; } // @0x44688
      else if (s8(st.counter) % 12 === 0) st.sec = Math.min(s8(st.sec) + 1, 3) & 0xff; // @0x44e54
    }
    // [P3-C07] the bytes the eight GM_DrawEffectClip calls (@0x447b4..@0x44c00) and the
    // state-10..12 DM_FillRectRGB @0x44d24 read: AFTER the pre-draw arm above, BEFORE the
    // post-draw counter below. boot paints them through rop3SeeTimeDraws.
    this.seeTimeFrame = { state: st.state & 0xff, hour: st.hour & 0xff, min: st.min & 0xff, sec: st.sec & 0xff };
    // post-draw counter @0x44c04-0x44cec
    if (s > 9) {
      if (s > 12) return;
      const threshold = [48, 40, 48][(s % 10)]; // [sp+0x6c..0x6e] = 0x30,0x28,0x30
      st.counter = (st.counter + 1) & 0xff;
      if (threshold >= s8(st.counter)) return;
      st.counter = 0;
      st.state = (st.state + 1) & 0xff;
      if (st.state === 13) st.state = 0xff; // freeEvtEffSeeTime @0x44cec
      return;
    }
    if (s > 1) return;
    st.counter = (st.counter + 1) & 0xff;
    if (s8(st.counter) > 12) { st.state = (st.state + 1) & 0xff; st.counter = 0; }
  }

  /** @this {any} @param {any} deltaMs @param {any} nowMs */
  _tickRoP3(deltaMs = ROP3_TICK_MS, nowMs = null) {
    this.throwIfBlocked();
    try {
      return this._tickRoP3Core(deltaMs, nowMs);
    } finally {
      // GameFrame_SetElementFunc @0x503c4 shows the cursor the SAME frame the
      // room element returns: EventMgr_tickEvent calls it on the event-done
      // path (@0x4bf60 / @0x4bfc8 / @0x4bfd0) and it runs Cursor_setShow(1)
      // @0x34ffc (writes cur+0x22). The tick-head _world3SyncShow below reads
      // the wait BEFORE this frame's interpreter step, so an event/op62 tail
      // that ends mid-frame left SHOW at 0 for one extra frame (the first idle
      // after a continue rejected an immediate HUD tap). Re-sync the final
      // state so the frame that reaches room idle publishes it already shown.
      if (this.world3) this._world3SyncShow();
    }
  }

  /* MainFrame_Process @0x6e4d8: the ONE global frame word MainFrame_Get()
   *  returns (`bl @0x84df8` then `[r0] += 1`, back to 0 once the old value
   *  passed 1000: `cmp r3,#0x3e8; ble` @0x6e4e8-@0x6e504). Every native owner
   *  (GameFrame/EventMgr renders and the QuickMenu/CollMain pages) reads this
   *  same cell; QuickMenu_initFrame @0x87e6c (full bag open) and the
   *  Item_processItemMerge success tail @0x69fd0 reset it through
   *  MainFrame_InitFrame @0x6e4c8-@0x6e4d0. */
  /** @this {any} */
  mainFrameProcess() {
    this._mainFrameCount = (this._mainFrameCount | 0) > 0x3e8 ? 0 : (this._mainFrameCount | 0) + 1;
    return this._mainFrameCount | 0;
  }

  /** MainFrame_Process alias for host element drivers.  @this {any} */
  stepMainFrame() {
    return this.mainFrameProcess();
  }

  /* MainFrame_InitFrame @0x6e4c4: `bl MainFrame_Get; mov r3,#0; str r3,[r0]`
   *  (@0x6e4c8-@0x6e4d0). */
  /** @this {any} */
  mainFrameReset() {
    this._mainFrameCount = 0;
    return 0;
  }

  /* [P3-S21-07] Monotone count of GameFrame_SetElementFunc entries: the
   *  event-completion handoff (@0x4bf60/@0x4bfc8/@0x4bfd0) and a map load
   *  with no entry event (@0x4c480). The host applies MyTimer's configured
   *  default period only on a NEW entry. */
  /** @this {any} */
  elementEnterSeq() {
    return this._elementEnterSeq | 0;
  }

  /** The select tail of _tickRoP3Core: advance the STimer clock for this frame
   *  and report whether the select closed this frame (the finished close fade),
   *  leaving the plain `select` wait behind. 
 * @param {any} dBank
 * @param {any} nowMs
 * @this {any}
 */
  _tickRoP3AdvanceSelect(dBank, nowMs) {
    const live = this.select;
    this.advanceGameTime(dBank, nowMs);
    return this.wait !== 'select' || this.select !== live;
  }

  /** @this {any} @param {any} deltaMs @param {any} nowMs */
  _tickRoP3Core(deltaMs = ROP3_TICK_MS, nowMs = null) {
    const head = this._tickRoP3Head(deltaMs);
    if (head.early) return head.early;
    const roomSnap = this._tickRoP3RoomDraw(head);
    if (roomSnap) return roomSnap;
    const waitSnap = this._tickRoP3Waits(head);
    if (waitSnap) return waitSnap;
    return this._tickRoP3Tail(head, nowMs);
  }

  /** @this {any} @param {any} loaderFrame */
  _tickRoomInputGate(loaderFrame) {
    return loaderFrame === null && this.wait === null && this.funcQueue.length === 0;
  }

  /** @this {any} @param {any} deltaMs */
  _tickRoP3Head(deltaMs) {
    // MC_knlCurrentTime is a signed integer wall clock: a backward wall step
    // reduces elapsed time in the native getCurRemainTime arithmetic. Clock
    // deltas stay signed; frame counters and the draw still advance once.
    const dBank = Number.isFinite(deltaMs) ? Math.trunc(deltaMs) : 0;
    const d = dBank > 0 ? dBank : 0;
    // The clocks are sampled ONCE per frame at its head (GameFrame_Process
    // runs KeyProc right after the wall clock is read), so a key/tap that
    // dispatches an event in this frame banks the slice all the way to the
    // EventMgr_OnMsgEvent @0x41f54 pause instant. Clock accrual no longer
    // waits for the room-idle tail.
    this._rop3TickDelta = dBank;
    this._rop3TickBanked = false;
    if (this.wait !== 'minigame') this._bankRoP3TickSlice();
    else this._rop3TickBanked = true; // MiniGame_Render owns the clock: advanceGameClock banks it
    this._situLoadFrame = false; // [P3-C23] a new VM frame: the load frame (if any) was the previous one
    this._situMidDrawFrame = false; // [P3-C23] mid-draw GameFrame_Render ownership lasted for that frame only
    // [rop3-parity-room] the per-frame camera calls of the two renders: room
    // idle -> GameFrame_Render @0x51e04 Map_procCamera every frame; inside an
    // event -> EventMgr_Render @0x4c018 Map_procMovingCamera while
    // Map_isCameraMoving (procCamera itself only runs from tickMovie's class
    // poll there).
    // MainFrame_Process @0x6e4d8: counter + 1, back to 0 once the old value
    // passed 1000 (`cmp r3,#0x3e8; ble` @0x6e4e8-0x6e504)
    this._hudMenuOpen = false;
    this.mainFrameProcess();
    this._particleClockMs = (this._particleClockMs ?? 0) + (typeof this._particleAdvanceMs === 'function' ? this._particleAdvanceMs(dBank) : dBank); // MC_knlCurrentTime for ParticleOnIdle
    // EventMgr_tickMovie @0x49ff8-@0x4a000: the frame after a notice OK sees
    // the closed descriptor (isNtPopup 0) and resumes the script. Must run at
    // the frame head, before this frame's wait machine/draw.
    if (this._popupRetirePending === true) this.retireAckedPopup();
    // EventMgr_tickMovie @0x4bf08: the frame after a dialogue OK sees
    // textId -1 and EventMgr_tick @0x4bf6c resumes the script.
    let dialogueRetiredThisFrame = this._dialogueRetiredThisFrame === true;
    if (this._dialogueRetirePending === true) {
      dialogueRetiredThisFrame = Boolean(this.retireAckedDialogue()) || dialogueRetiredThisFrame;
    }
    this._dialogueRetiredThisFrame = false;
    const loaderFrame = this.wait === 'loader' && this._rop3Loader ? this._rop3Loader : null;
    if (loaderFrame !== null) {
      // LoadFrame_Process @0x6d8cc -> Finalize @0x6d894: this frame swaps the
      // loaded map (GameFrame_changeFreeRes/changeLoadRes @0x6d974-@0x6d978)
      // and dispatches EventMgr_onMsgMapLoaded @0x4c468, which runs the
      // destination condition chunk 0 and its first tick before
      // GameFrame_SetElementFunc. LoadFrame is the active element, so NO
      // GameFrame_Process/input pass runs here. timerCB @0x7ea68/@0x7ea6c
      // then calls MainFrame_Render in the SAME frame: the freshly installed
      // destination element draws (EventMgr_Render or GameFrame_Render), so
      // fall through to the render/wait section below.
      this._rop3Loader = null;
      this._world3Pending = null; // the load frame owns the frame; no room input
      this.wait = null;
      this.enterMap(loaderFrame.targetMapId);
    }
    const dispatchedThisFrame = this._world3Pending
      ? (Boolean(this._world3TakeDispatch()) && (this.wait !== null || this.funcQueue.length > 0))
      : false;
    // GameFrame_Process @0x51e94 consumes MainFrame's pending touch BEFORE
    // KeyProc (@0x51ed0 -> @0x4f808 then @0x50ed8).
    if (this._tickRoomInputGate(loaderFrame)) this._world3ConsumePendingTouch();
    if (this._tickRoomInputGate(loaderFrame)) this._world3KeyProc(); // GameFrame_Process
    // [P3-C23] GameFrame_Process @0x51eb0/@0x51eb4 (touch @0x51ed8/@0x51edc):
    // checkUITime then checkSitu right after KeyProc, every GameFrame frame.
    if (this._tickRoomInputGate(loaderFrame)) this._situCheck();
    // [P3-C10] GameFrame_Process @0x51ec0-@0x51f1c (after checkSitu): the first-draw par clock reset
    // ORIGINAL-BUG P3-S05-R2-07: GameFrame_Process first-draw checkObject @0x51efc runs after KeyProc, cancelling active confirm motion while leaving ARMED set
    if (this._tickRoomInputGate(loaderFrame)) this._parFirstDrawReset();
    if (this._tickRoomInputGate(loaderFrame) && this.isHudMenuOpen()) {
      // GameFrame_KeyProc @0x50ed8: HUD 3/7/9/-16 opens a menu and replaces
      // nBASE_Process / nBASE_Render. Clocks stay paused (TimerPause @0x500dc /
      // RTimerPause @0x4fde4); GameFrame_Render and its drawTimer(0) @0x51e30
      // are not called on this frame.
      this.pauseRoP3Timers(true);
      return { early: this.snapshot() };
    }
    return { dBank, d, loaderFrame, dispatchedThisFrame, dialogueRetiredThisFrame, early: null };
  }

  /** @this {any} @param {any} head */
  _tickRoP3RoomDraw(head) {
    const { dispatchedThisFrame, dialogueRetiredThisFrame } = head;
    const roomIdle = this._world3SyncShow();
    if (roomIdle) W3.mapProcCamera(this.world3);
    else if (W3.mapIsCameraMoving(this.world3)) W3.mapProcMovingCamera(this.world3);
    // ... and their Map_drawMap @0x751f4 (GameFrame_Render passes 1 = draw the
    // cursor, EventMgr_Render 0): the draw itself advances native state (the
    // scroll sprite frame +0xc8, the cover/blind progress +0x72, the cursor
    // press animation that dispatches the OK event, the particle UM_Rand
    // draws), so it runs once per VM frame even headless; the host paints the
    // recorded op list. EventMgr_Render draws the map only AFTER
    // EventMgr_tickEvent (@0x4c024 -> @0x4c294), and not at all on a frame
    // the event ends / skips / hands to the staff or gameover arm — so an
    // event frame's draw is taken at the frame end (tick()).
    this._frameWasEvent = !roomIdle;
    if (roomIdle) {
      this._world3DispatchedInDraw = false;
      this._world3DrawMap(1);
      // GameFrame_Render's frame: an OK/edge event dispatched inside the draw
      // already ran its first tickEvent there (@0x4be3c); its next tick is the
      // NEXT frame's EventMgr_Render. The active GameFrame_Render still
      // finishes its HUD draws (@0x51e10-@0x51e54) on this frame.
      if (this._world3DispatchedInDraw) {
        this._world3DispatchedInDraw = false;
        this._situMidDrawFrame = true;
        return this.snapshot();
      }
    } else this._world3DrawDeferred = true;
    // the dispatched event already ran its first frame (tickEvent) above
    if (dispatchedThisFrame) return this.snapshot();
    // [P3-S01-V01] Dialogue retirement at frame head was this frame's sole script poll
    // (EventMgr_tickEvent @0x4bf08 -> 0x4bf6c). A newly opened wait must not be polled
    // or decremented until the following frame.
    if (dialogueRetiredThisFrame && this.wait !== null) return this.snapshot();
    return null;
  }

  /** @this {any} */
  _tickWaitCloseUp() {
    if (this.wait === 'closeUp') {
      // [rop3-parity-vm] op53 hold: movieSkip case 53 (@0x49b78 initTextBox,
      // return 1) releases it under skip; otherwise only releaseCloseUp().
      if (this.skipping) {
        this.game.closeUpOn = 0;
        this.wait = null;
        this.pump();
        return this.snapshot();
      }
      if (this.game.closeUpOn === 0) {
        this.wait = null; // tickMovie @0x4a070: [0x80]-1 <= 0 -> free, resume
        this.pump();
      }
      return this.snapshot();
    }
    // keyPressedInTextBox @0x48c84/@0x48ccc cleared the box on the previous
    // key. This frame's tickEvent (@0x4bf08/@0x4bf6c) dispatches the next
    // instruction and returns before drawSelect's timer arm.
    return null;
  }

  /** @this {any} */
  _tickWaitDialogueClosed() {
    if (this.wait === 'dialogue' && this._rop3DialogueClosed === true && !this.skipping) {
      this._rop3DialogueClosed = false;
      this.dialogue = null;
      this.wait = null;
      this.pump();
      return this.snapshot();
    }
    return null;
  }

  /** @this {any} */
  _tickWaitDialogueDwell() {
    if (this.wait === 'dialogue' && this.dialogue && Number.isInteger(this.dialogue.dwell) && !this.skipping) {
      // [rop3-parity-vm] counted textbox, tickMovie @0x49f18-0x49f6c: while
      // the box talks, once the WHOLE text is revealed (+0x98 + +0x90 >=
      // +0x94) [em+0x80] -= 1 per frame; BUSY while > 0, else initTextBox
      // and the script resumes THIS frame. The reveal is the host typewriter
      // (boot installs `dialogueRevealProbe`); without one the reveal is
      // taken as complete (headless).
      const step = typeof this.dialogueRevealStep === 'function' ? this.dialogueRevealStep : null;
      if (step) step(); // tickTextBox @0x49f34 runs before the +0x98 test @0x49f40
      const probe = typeof this.dialogueRevealProbe === 'function' ? this.dialogueRevealProbe : null;
      const revealed = probe ? probe() !== false : true;
      let dwell = this.dialogue.dwell;
      if (revealed) dwell -= 1;
      this.dialogue.dwell = dwell;
      if (dwell > 0) return this.snapshot();
      this.dialogue = null;
      this._initTextBoxClock(); // tickMovie @0x49f6c -> initTextBox @0x48b8c
      this.wait = null;
      this.pump();
      return this.snapshot();
    }
    return null;
  }

  /** @this {any} @param {any} head */
  _tickWaitTitle(head) {
    const { loaderFrame } = head;
    if (this.wait === 'title') {
      // GameFrame_drawTitle: +1 per render frame, ends at 25; skip forces -1.
      const g = this.game;
      if (this.skipping) {
        g.titleBannerStep = -1;
        this.effects.push({ type: 'titleDone', mapId: this.mapId, via: 'skip' });
        this.wait = null;
        this.pump();
        return this.snapshot();
      }
      // [rop3-parity-vm] tickMovie class @0x49f84 (`tst [em+0x41c],#0x80`)
      // reads the byte the PREVIOUS frame's GameFrame_drawTitle left: busy
      // while >= 0. drawTitle @0x4f978 (EventMgr_Render @0x4c1a0, after
      // tickEvent) draws v then increments while v <= 20 (`cmp r2,#0x14`
      // @0x4f9a8), and at v = 21 frees the art and stores -1 (@0x4fa34-3c).
      // op62's own frame draws v=0, so the byte is -1 after frame 21 and the
      // script resumes on frame 22 (the old port's > 24 held 3 extra frames).
      if ((g.titleBannerStep | 0) < 0) {
        g.titleBannerStep = -1;
        this.effects.push({ type: 'titleDone', mapId: this.mapId });
        this.wait = null;
        this.pump();
        return this.snapshot();
      }
      // LoadFrame_Finalize @0x6d894 ran the entry script (chunk 0, op62:
      // titleBannerStep := 0) and the same frame's Render drew v=0.
      // GameFrame_drawTitle @0x4f978 increments AFTER the draw (@0x4fa24),
      // so the load frame ends with titleBannerStep = 0; the next frame advances it.
      if (loaderFrame !== null) return this.snapshot();
      g.titleBannerStep = (g.titleBannerStep | 0) + 1;
      if (g.titleBannerStep > 20) g.titleBannerStep = -1;
      return this.snapshot();
    }
    return null;
  }

  /** @this {any} */
  _tickScreenFxSeeTime() {
    if (this.wait === 'screenFx' && this.screenFx?.seeTime) {
      // [rop3-parity-vm] tickMovie class 35 @0x4a038: busy while [em+0x5d4]
      // != 0xff; under skip movieSkip @0x49b9c frees the clock and releases.
      const st = this._seeTime();
      if (this.skipping) st.state = 0xff;
      if (st.state !== 0xff) return this.snapshot();
      this.screenFx = { kind: 0, frames: 0 };
      this.wait = null;
      this.pump();
      return this.snapshot();
    }
    return null;
  }

  /** @this {any} */
  _tickScreenFxCameraTail() {
    if (this.wait === 'screenFx' && this.screenFx?.cameraTail) {
      // [rop3-parity-vm] the post-script moving-camera hold (postDrain): this
      // frame's EventMgr_Render step ran at the tick head; once the camera
      // lands the event ends in the SAME frame (curScrCheck @0x49cd4).
      if (W3.mapIsCameraMoving(this.world3)) return this.snapshot();
      this.screenFx = { kind: 0, frames: 0 };
      this.wait = null;
      this.postDrain();
      return this.snapshot();
    }
    return null;
  }

  /** @this {any} */
  _tickScreenFxEvtFx() {
    if (this.wait === 'screenFx' && this.screenFx?.evtFx) {
      // [rop3-parity-room] tickMovie @0x4a008: latch clear -> the script
      // resumes this frame; else EventMgr_procEvt @0x41140 and BUSY (movieSkip
      // @0x49bf4 runs the same step under skip).
      if (this.evtFx.r8(EVF.EVTFX.LATCH) !== 0) {
        EVF.evtProcEvt(this.evtFx, this.skipping === true, this.patchPolicy ?? null);
        return this.snapshot();
      }
      this.screenFx = { kind: 0, frames: 0 };
      this.wait = null;
      this.pump();
      return this.snapshot();
    }
    return null;
  }

  /** @this {any} */
  _tickScreenFxWorld3() {
    if (this.wait === 'screenFx' && this.screenFx?.world3) {
      // [rop3-parity-room] tickMovie @0x49d48 map/cursor class poll (world3
      // rop3MapWaitPoll): BUSY parks the frame; a release resumes the script
      // in the SAME frame (tickEvent @0x4bf0c -> EventMgr_tick).
      if (W3.rop3MapWaitPoll(this.world3, this.screenFx.kind, this.skipping === true)) return this.snapshot();
      this.screenFx = { kind: 0, frames: 0 };
      this.wait = null;
      this.pump();
      return this.snapshot();
    }
    return null;
  }

  /** @this {any} */
  _tickScreenFxRamp() {
    if (this.wait === 'screenFx') {
      // tickMovie @0x49d7c classes (b)/(h): one native ramp frame per tick.
      // Map_procCamera @0x768f8 / EventMgr_procEvt @0x41140 step the live Map
      // effect cells (cover/fade/tone/flash/shake ramps) once per render frame,
      // so the ramp is visible mid-way AND the BUSY hold equals the ramp length.
      // The frame that reaches 0 is the FINISHING frame — tickMovie still
      // returns BUSY (mov r0,#1 @0x4a01c for (h); the unconditional BUSY after
      // Map_procCamera @0x49fd4 for (b)) — so park it on the port's one-frame
      // 'yield': the host never publishes idle over the live script and the
      // next tick resumes exactly the native frame.
      if (this.skipping) {
        this.screenFx = { kind: 0, frames: 0 };
        this.wait = null;
        this.pump();
        return this.snapshot();
      }
      // the ramp cells themselves stepped at the tick head (procCamera parity);
      // here the INTERPRETER hold burns down one frame.
      if (this.screenFx.frames > 0) {
        this.screenFx.frames -= 1;
        return this.snapshot();
      }
      this.screenFx = { kind: 0, frames: 0 };
      this.wait = 'yield';
      return this.snapshot();
    }
    return null;
  }

  /** @this {any} */
  _tickWaitYield() {
    if (this.wait === 'yield') {
      // tickEvent's next-frame interception order: op23 minigame launch and
      // op24 deferred dispatch run BEFORE the wait machine (step 16).
      this.wait = null;
      this._runDeferredStage();
      if (this.wait === null) this.pump();
      return this.snapshot();
    }
    return null;
  }

  /** @this {any} @param {any} head */
  _tickRoP3Waits(head) {
    return this._tickWaitCloseUp()
      ?? this._tickWaitDialogueClosed()
      ?? this._tickWaitDialogueDwell()
      ?? this._tickWaitTitle(head)
      ?? this._tickScreenFxSeeTime()
      ?? this._tickScreenFxCameraTail()
      ?? this._tickScreenFxEvtFx()
      ?? this._tickScreenFxWorld3()
      ?? this._tickScreenFxRamp()
      ?? this._tickWaitYield();
  }

  /** @this {any} @param {any} head @param {any} nowMs */
  _tickRoP3Tail(head, nowMs) {
    const { dBank, d, loaderFrame, dialogueRetiredThisFrame } = head;
    let selectClosedThisFrame = false;
    // An idle destination only renders: LoadFrame_Process is not an extra
    // GameFrame_Process, so a load frame must not unpause or bank the clocks.
    // However, GameFrame_Render (@0x51e00) runs at the end of the frame (timerCB
    // calls MainFrame_Process then MainFrame_Render) and calls drawTimer(0)
    // (@0x51e2c/@0x51e30), which polls expiry/alarms even on the load frame.
    if (this.wait === null && this.funcQueue.length === 0 && !this.skipping) {
      // GameFrame_Process resume edge: TimerPause(0) @0x50114 RESTAMPS the
      // anchor, so the resume frame itself accrues nothing — but its
      // drawTimer(0) still POLLS (alarm/expiry convert on this frame, not
      // the next). The frame's slice was already banked at the tick head.
      const g = this.game;
      if (loaderFrame === null) {
        this.pauseRoP3Timers(false); // room-idle resume (GameFrame_Process @0x50074 path)
      }
      // GameFrame_drawTimer @0x5129c paints the strip BEFORE the alarm block
      // at 0x51334/0x5138c dispatches its event. Snapshot the paint state at
      // the same sample the poll uses so an alarm script's TimerOff @0x50294
      // cannot erase the last visible sub-second frame (S18-13).
      try {
        const read = rop3ClockStripRead(g, null);
        this.timerHudFrame = { ...read, tickSeq: this._tickSeq };
      } catch { /* expected: clock-strip paint snapshot is best-effort */ this.timerHudFrame = null; }
      if (d !== 0) {
        for (const which of ['chapter', 'r']) {
          const t = which === 'r' ? g.rTimer : g.timer2;
          if (which === 'r' ? !t.loaded : t.limitMs === 0) continue;
          this._pollRoP3Timer(which, t);
        }
      }
    } else if (this.wait === 'select' && dBank !== 0) {
      // drawSelect @0x49424-0x49470 runs in EventMgr_Render AFTER this frame's
      // tickEvent: the finished close fade only frees the box (closeEvtPopup
      // @0x49450) and returns. The script resumed by finishSelectResume must
      // not have its first wait serviced again by this same frame's tickEvent
      // (super.tick) — that consumed an op24/op61 'yield' and dropped the
      // latched deferred stage (_rop3Stage, run only by the next frame's
      // 'yield' arm above).
      selectClosedThisFrame = this._tickRoP3AdvanceSelect(dBank, nowMs);
    }
    const snap = (selectClosedThisFrame || dialogueRetiredThisFrame) ? this.snapshot() : this.core.tick();
    if (this.wait !== 'title' && Number.isInteger(this.game.titleBannerStep) && this.game.titleBannerStep >= 0) {
      this.game.titleBannerStep = -1;
    }
    return snap;
  }

  /*
   * S09-V01 — Native EventMgr_KeyPressed @0x49760-@0x49868: '#' during battle text
   * (em+0x74 != 0) runs initBattleTextBox @0x48b10 at key time, which zeroes
   * MainFrame[0] (@0x48b54-@0x48b5c), advances textBoxInitSeq, resets dwell to -1,
   * and notifies the boot host.
   * S14-03 — initBattleTextBox @0x48b34 also stores textId -1 and keeps +0x9c; the
   * opcode-44/45 movieSkip arm then draws the final battle face (@0x49b6c drawText).
   */
  /** @this {any} @param {any} flag */
  setSkipEvent(flag) {
    if (flag === true) {
      const isBattle = Boolean(this.faces3?.bt?.e74)
        || (this.dialogue && (this.dialogue.battleFace === true || this.dialogue.opcode === 44 || this.dialogue.opcode === 45));
      if (isBattle) {
        // EventMgr_initBattleTextBox @0x48b34: textId (+0x86) := -1.
        if (this.dialogue) this.dialogue.textId = -1;
        this.mainFrameReset();
        this._initTextBoxClock();
        this.textBoxInitSeq = (this.textBoxInitSeq | 0) + 1;
        if (this.dialogue) this.dialogue.dwell = -1;
        this._onInitBattleTextBox?.();
        // Opcodes 44/45 do not take the movieSkip initTextBox @0x49b78 arm:
        // their table entries draw the final battle face at @0x49b6c.
        const op = this.dialogue?.opcode;
        if (this.wait === 'dialogue' && this.dialogue && this.faces3?.bt?.e74 && (op === 44 || op === 45)) {
          this._battleMovieSkip = true;
          this.prepareBattleSkip?.();
        }
      }
    }
    return this.core.setSkipEvent(flag);
  }

  /* [U-S1] A skip drain whose pump runs a stop-skip op (EventMgr_stopSkip
   *  @0x4187c, strb 0,[em+0x17] @0x41890) must not service the wait that op
   *  parks in the same frame: the op returns 0 (doInterpreteScript @0x4b500-
   *  @0x4b508), Render draws the frame, and the NEXT frame's tickMovie
   *  (@0x4bf08; skip test @0x49d5c-@0x49d64 now 0) services it. The shared
   *  base answers `!this.skipping` with tickNormal() in the same tick
   *  (vm.js:728-:734); inside its own drain Pack 3 returns a bare snapshot
   *  instead (the RoP2 twin: vm-rop2.js:3631-:3643 with :3604). */
  /** @this {any} */
  tickSkipping() {
    if (!this.skipping) return this.core.tickSkipping();
    this._skipDrain = true;
    try {
      return this.core.tickSkipping();
    } finally {
      this._skipDrain = false;
    }
  }

  /*
   * [p3-G1] Single normal step for the screenFx wait (tickMovie @0x49d7c
   * classes (b)/(h)). The base tickSkipping loop bails to `tickNormal()` the
   * moment a stop-point (op16/18/72/79/87..90) clears the skip flag mid-pump
   * and a later 63..86 parks a multi-frame ramp; without this arm the base
   * halts on `unknown wait kind screenFx` (the same trap RoP2 arms at
   * vm-rop2.js:2542). The ramp cells already advanced at THIS frame's tick()
   * head (the procCamera @0x768f8 / procEvt @0x41140 parity block), so only the
   * interpreter hold burns down here; the finishing frame still reports BUSY
   * (@0x4a01c / after Map_procCamera @0x49fd4), so it parks on the one-frame
   * 'yield' instead of pumping in the same tick.
   * [U-S1] Inside a skip drain it now returns at once; the screenFx arms below
   * stay as the halt guard for any other caller.
   */
  /** @this {any} */
  tickNormal() {
    // [U-S1] reached from the skip drain's `!this.skipping` branch: the park
    // belongs to the next frame's tick head (_tickRoP3Core's wait arms).
    if (this._skipDrain === true) return this.snapshot();
    if (this.wait === 'screenFx' && this.screenFx?.evtFx) {
      // [rop3-parity-room] tickMovie @0x4a008: latch clear -> the script
      // resumes this frame; else EventMgr_procEvt @0x41140 and BUSY (movieSkip
      // @0x49bf4 runs the same step under skip).
      if (this.evtFx.r8(EVF.EVTFX.LATCH) !== 0) {
        EVF.evtProcEvt(this.evtFx, this.skipping === true, this.patchPolicy ?? null);
        return this.snapshot();
      }
      this.screenFx = { kind: 0, frames: 0 };
      this.wait = null;
      this.pump();
      return this.snapshot();
    }
    if (this.wait === 'screenFx' && this.screenFx?.world3) {
      // [rop3-parity-room] tickMovie @0x49d48 map/cursor class poll (world3
      // rop3MapWaitPoll): BUSY parks the frame; a release resumes the script
      // in the SAME frame (tickEvent @0x4bf0c -> EventMgr_tick).
      if (W3.rop3MapWaitPoll(this.world3, this.screenFx.kind, this.skipping === true)) return this.snapshot();
      this.screenFx = { kind: 0, frames: 0 };
      this.wait = null;
      this.pump();
      return this.snapshot();
    }
    if (this.wait === 'screenFx') {
      if (this.skipping) {
        this.screenFx = { kind: 0, frames: 0 };
        this.wait = null;
        this.pump();
        return this.snapshot();
      }
      if (this.screenFx.frames > 0) {
        this.screenFx.frames -= 1;
        return this.snapshot();
      }
      this.screenFx = { kind: 0, frames: 0 };
      this.wait = 'yield';
      return this.snapshot();
    }
    return this.core.tickNormal();
  }

  /** @this {any} */
  _runDeferredStage() {
    const stage = this._rop3Stage;
    this._rop3Stage = null;
    if (stage === null || stage === undefined) return;
    const g = this.game;
    // [P3-C45] EventMgr_tickEvent @0x4bef4-@0x4bf04 keys the hand-off on the LAST
    // executed opcode byte [em+8] (onFunctions strb @0x4ac74): 0x17 -> minigame,
    // 0x18 -> event. A stage whose opcode is no longer latched is dead.
    if (g.latchedOpcode !== (stage.kind === 'minigame' ? 23 : 24)) return;
    this.autoText = null; // initTemp @0x49c8c (minigame) / initNewTemp @0x49c70|@0x49c2c (event)
    if (stage.kind === 'minigame') {
      // MiniGame_LoadMiniGame @0x4bf50 then EventMgr_initTemp @0x4bf54: initTemp
      // clears a set skip byte and the title byte (@0x49cb8 strbne -1,[em+0x41c];
      // @0x49cbc strbne 0,[em+0x17]) — the fast-forward never reaches the minigame.
      if (this.skipping) {
        this.skipping = false;
        g.titleBannerStep = -1;
      }
      // MiniGame_LoadMiniGame @0x7d068 + EventMgr_initTemp: the request TEARS
      // DOWN the event (not a resumable wait) and hands off to load frame 6.
      g.miniIdx = stage.id; // _iCurMiniIdx @0xbe424 (LoadMiniGame strb @0x7d0a8): the SLOT, never _iMiniMapIdx @0xbe365
      g.backImgIdx = stage.backImgIdx; // -1 = keep current background (inferred)
      if (!ROP3_MINIGAMES_NO_TIMER_PAUSE.includes(stage.id)) this.pauseRoP3Timers(true);
      this.funcQueue = [];
      this.dialogue = null;
      this.popup = null;
      this.select = null;
      this._initTextBoxClock(); // EventMgr_initTemp @0x49c8c -> initTextBox @0x48b8c
      this.pendingRequest = { type: 'minigame', id: stage.id, slot: stage.id, backImgIdx: stage.backImgIdx, originMap: this.mapId, loadWhat: 6 };
      this.effects.push({ type: 'minigame', mapId: this.mapId, minigameId: stage.id, backImgIdx: stage.backImgIdx, via: 'op23' });
      this.wait = 'minigame';
      return;
    }
    if (stage.kind === 'event') {
      // initNewTemp + checkAndDoEvent(-1, u8 id): a tail dispatch.
      // EventMgr_initNewTemp @0x49c50-0x49c64 clears the skip latch when set
      // ([em+0x41c] := -1, [em+0x17] := 0), so the chained event plays at
      // normal speed even when skip was armed before the op24 tick.
      if (this.skipping) {
        this.skipping = false;
        this.game.titleBannerStep = -1;
      }
      this.funcQueue = [];
      this.dialogue = null;
      this.popup = null;
      this.select = null;
      this._initTextBoxClock(); // initNewTemp @0x49c70 -> initTextBox -> MainFrame_Get()[0] := 0
      this.dispatchEvent(ROP3_TRIGGER_GENERIC, stage.id);
      // EventMgr_tickEvent opcode-0x18 arm @0x4bf1c-@0x4bf44: after
      // initNewTemp + checkAndDoEvent(-1,id) the ONLY thing it returns is
      // [em+0x74] (ldrb @0x4bf38 / subs+movne @0x4bf3c-0x4bf40), so a
      // nonbattle chain returns 0 whatever the new event parked and
      // EventMgr_Render stops at @0x4c248 for this guest frame.
      this._eventTickNoDraw = !(this.faces3?.bt?.e74);
    }
  }

  /** Event-frame advance for the SELECT answer countdown (drawSelect ->
   *  drawSTimer ticks the wall clock). Same rules as the RoP2 port minus its
   *  modulo display table: expiry = the armed seconds elapse; timeout commits
   *  exactly the OK-key action on the row under the cursor. 
 * @param {any} deltaMs
 * @param {any} nowMs
 * @this {any}
 */
  advanceGameTime(deltaMs, nowMs = null) {
    if (!Number.isFinite(deltaMs)) {
      throw new RangeError(`advanceGameTime: deltaMs must be a finite number, got ${String(deltaMs)}`);
    }
    // MC_knlCurrentTime is signed: a backward wall step lengthens the native
    // getCurRemainTime remainder. The frame count still advances once.
    let gameDelta = deltaMs;
    if (gameDelta < 0 && applyRoP3Patch(this.patchPolicy, 'ROP3-B24', 'vm:selectTimerMonotonic', { add: gameDelta })) gameDelta = 0;
    this.gameTimeMs += gameDelta;
    this.gameFrameCount = (this.gameFrameCount + 1) | 0;
    const sel = this.select;
    if (this.wait !== 'select' || sel === null) return null;
    if (sel.closePhase >= 8) return this._advanceSelectClosed(sel);
    const closing = sel.closePhase >= 1;
    if (closing && sel.closePhase <= 7 && ((this._mainFrameCount & 1) === 0)) sel.closePhase += 1;
    if (this.skipping && !closing) return null;
    if (sel.timerTotalSec > 0) {
      const timedOut = this._advanceSelectTimer(sel, closing, gameDelta, nowMs);
      if (timedOut) return timedOut;
    }
    return null;
  }

  /** @this {any} @param {any} sel */
  _advanceSelectClosed(sel) {
    // EventMgr_drawSelect @0x491f8-0x49200: with close phase 8 at DRAW ENTRY
    // the frame only frees the popup — @0x49450 `bl EventMgr_closeEvtPopup`
    // @0x419d8 stores -1 into the popup type bytes (+0x1a halfword, +0x18,
    // +0x19) and clears the battle-select latch @0x4945c-@0x49468, then
    // returns. EventMgr_tickMovie's isSelectPopup poll @0x4a0a8 ran BEFORE
    // this draw, so the frame is still BUSY; the interpreter resumes on the
    // following event tick (@0x4a0b0 beq -> the movie class frees). The
    // phase itself is not rewritten (it stays 8).
    if (sel.released !== true) {
      sel.released = true;
      // drawSelect @0x49454-@0x49468: the release draw loads the battle
      // block and clears the +0x75 battle-select latch before returning.
      if (this.faces3?.bt) this.faces3.bt.e75 = 0;
      return 'released';
    }
    return this.finishSelectResume(sel.id), 'closed';
  }

  /** @this {any} @param {any} sel @param {any} closing @param {any} gameDelta @param {any} nowMs */
  _advanceSelectTimer(sel, closing, gameDelta, nowMs) {
    // drawSelect @0x493c0: a paused clock resumes (elapsed kept) once the
    // cursor is on a row; then drawSTimer @0x48d64 reads FLOOR seconds of
    // the remaining ms and expires below one second (rop3STimerSeconds,
    // Unicorn-replayed in tests/rop3-parity-select.test.js).
    if (sel.timerPaused === true) {
      sel.timerPendingStartMs = null;
      if (!closing && sel.selected !== sel.options.length) {
        sel.timerPaused = false;
        sel.timerLastSampleMs = Number.isFinite(nowMs) ? nowMs : null;
        sel.timerDrawAtMs = sel.timerLastSampleMs;
      }
    } else {
      this._advanceSelectTimerClock(sel, gameDelta, nowMs);
    }
    sel.displaySeconds = rop3STimerSeconds(sel.timerLimitMs, sel.timerElapsedMs);
    // EventMgr_setSelectOkKey @0x48cdc only increments closePhase; it never
    // pauses STimer, and drawSelect/drawSTimer keep reading the running wall
    // clock through fade phases 1..7. The automatic confirmation is gated
    // on closePhase==0 (@0x48e88-@0x48e94), so the fade still counts down
    // but can never commit a second answer.
    // ORIGINAL-BUG P3-S18-05: the original expires on the DISPLAYED whole
    // seconds (floor), so it confirms with up to 999 ms still remaining.
    if (!closing && ((sel.displaySeconds << 16) >> 16) <= 0) {
      this.beginSelectConfirm(sel.selected, sel.id); // timeout == OK on the cursor row
      // drawSelect tail @0x493f4-0x4941c: drawSTimer (which confirmed) returns, then MainFrame_Get()[0]
      // (the ONE global word MainFrame_Process steps and initTextBox zeroes) decides the phase 1 -> 2 step.
      if ((this._mainFrameCount & 1) === 0) sel.closePhase = 2;
      this.effects.push({ type: 'selectTimeout', mapId: this.mapId, index: sel.selected, switchId: (sel.switchBase * 4 + sel.selected) & 0xff, selectId: sel.id });
      return 'timeout';
    }
    return null;
  }

  /* The running-STimer accrual of advanceGameTime (drawSelect @0x493c0 /
   *  drawSTimer @0x48ec0-@0x48f18) while the clock is live. */
  /** @this {any} @param {any} sel @param {any} gameDelta @param {any} nowMs */
  _advanceSelectTimerClock(sel, gameDelta, nowMs) {
    // S10-01 / S18-03: EventMgr_drawSTimer @0x48ec0-0x48f18 samples
    // MC_knlCurrentTime and accrues bank + now - start from the CURRENT
    // draw, never the pump-to-pump slice interval. The first draw after
    // the key-event resume (EventMgr_STimerPause(0) @0x4288c timestamps
    // the key, [S14-04]) charges the full key-to-draw tail; later draws
    // charge the full signed draw-to-draw interval. deltaMs survives only
    // as the fallback when no wall sample or STimer anchor is known
    // (deterministic/headless ticks).
    let add = gameDelta;
    const prevSample = Number.isFinite(sel.timerLastSampleMs) ? sel.timerLastSampleMs : sel.timerDrawAtMs;
    if (Number.isFinite(sel.timerPendingStartMs)) {
      if (Number.isFinite(nowMs)) add = nowMs - sel.timerPendingStartMs;
      sel.timerPendingStartMs = null;
    } else if (Number.isFinite(nowMs) && Number.isFinite(prevSample)) {
      add = nowMs - prevSample;
    }
    if (add < 0 && applyRoP3Patch(this.patchPolicy, 'ROP3-B24', 'vm:selectTimerMonotonic', { add })) add = 0;
    sel.timerElapsedMs += add;
    sel.timerLastSampleMs = Number.isFinite(nowMs) ? nowMs : null;
    sel.timerDrawAtMs = sel.timerLastSampleMs;
  }

  /* EventMgr_KeyPressed @0x49804-0x4981c: the right softkey over a live
   *  select (+0x1c == 0) pauses the STimer before the GameMenu opens; the
   *  first drawSelect frame with a row under the cursor resumes it
   *  (@0x493c0-0x49478, advanceGameTime).
   *  S10-02 / S18-03: EventMgr_STimerPause(1) @0x4288c banks elapsed accum += (now - start) @0x428f0-0x42900.
   */
  /** @this {any} @param {any} nowMs @param {any} sinceMs */
  pauseSelectTimer(nowMs = null, sinceMs = null) {
    const sel = this.select;
    if (this.wait !== 'select' || !sel || sel.closePhase !== 0 || !(sel.timerTotalSec > 0)) return false;
    if (sel.timerPaused === true) return false;
    let tail = 0;
    const prevSample = Number.isFinite(sel.timerLastSampleMs) ? sel.timerLastSampleMs : sel.timerDrawAtMs;
    if (Number.isFinite(nowMs)) {
      // S10-01 / S18-03: the pause banks the full signed tail from the STimer's
      // own start/sample (EventMgr_STimerPause(1) @0x428f0-0x42900 is plain
      // 64-bit subs/adds with no clamp), never the latest browser pump.
      if (Number.isFinite(sel.timerPendingStartMs)) {
        tail = nowMs - sel.timerPendingStartMs;
      } else if (Number.isFinite(prevSample)) {
        tail = nowMs - prevSample;
      }
    } else if (Number.isFinite(sinceMs) && sinceMs > 0) {
      tail = sinceMs;
    }
    if (tail < 0 && applyRoP3Patch(this.patchPolicy, 'ROP3-B24', 'vm:selectTimerMonotonic', { tail })) tail = 0;
    sel.timerElapsedMs += tail;
    sel.displaySeconds = rop3STimerSeconds(sel.timerLimitMs, sel.timerElapsedMs);
    sel.timerPaused = true;
    sel.timerPendingStartMs = null;
    sel.timerLastSampleMs = null;
    sel.timerDrawAtMs = null;
    return true;
  }

  /* The STimer wall advance for one draw: a key-resumed clock charges only
   *  key-to-draw (STimerPause(0) @0x428c8 stores the key sample; drawSTimer
   *  @0x48ec0 samples again), otherwise the frame's slice. Shared by the
   *  first paint preview (drawSelect @0x491e0) and advanceGameTime so both
   *  read the same draw sample. */
  /** @this {any} @param {any} deltaMs @param {any} nowMs */
  selectDrawAdvanceMs(deltaMs, nowMs = null) {
    const sel = this.select;
    if (this.wait !== 'select' || !sel || !(sel.timerTotalSec > 0) || sel.timerPaused === true) return 0;
    const d = Number.isFinite(deltaMs) ? deltaMs : 0;
    // drawSTimer @0x48ec0-0x48f18 computes bank + (currentTime - start) with
    // signed 64-bit arithmetic and no cap by the pump interval: the draw
    // charges the whole wall interval since the key sample (STimerPause(0)
    // @0x428c8), or since the previous draw sample, including any work done
    // after the pump sampled its own delta.
    const anchor = Number.isFinite(sel.timerPendingStartMs) ? sel.timerPendingStartMs : sel.timerDrawAtMs;
    let result = d;
    if (Number.isFinite(anchor) && Number.isFinite(nowMs)) result = nowMs - anchor;
    if (result < 0 && applyRoP3Patch(this.patchPolicy, 'ROP3-B24', 'vm:selectTimerMonotonic', { add: result })) result = 0;
    return result;
  }

  /* EventMgr_KeyPressed @0x49850-@0x49860: the first UP/DOWN on the "none"
   *  cursor stores row 0 (@0x4984c) and, while the STimer is paused, calls
   *  EventMgr_STimerPause(0) @0x4288c AT THE KEY EVENT. That path stores
   *  MC_knlCurrentTime as the start (@0x428c8-0x428d0), so the next draw
   *  includes the key-to-frame interval. Other resumes stay draw-time
   *  (drawSelect @0x493c0). */
  /** @this {any} @param {any} nowMs */
  startSelectTimerAt(nowMs) {
    const sel = this.select;
    if (this.wait !== 'select' || !sel || sel.closePhase !== 0 || !(sel.timerTotalSec > 0)) return false;
    if (sel.timerPaused !== true) return false;
    if (!Number.isFinite(nowMs)) return false;
    sel.timerPaused = false;
    sel.timerPendingStartMs = nowMs;
    sel.timerLastSampleMs = nowMs;
    sel.timerDrawAtMs = nowMs; // the key sample is the pause bank's anchor too
    return true;
  }

  /* STimer keeps running while hidden under an event/menu owner (MainFrame_GameHideNotifySM @0x6e568 / EventMgr_OnMsgEvent @0x41f8c).
   *  S10-01-R3: that installed SM pair is audio-only (0x6e584 -> SM_StopSound
   *  @0x8a438, 0x6e554 -> SM_PlayBg @0x8a564). Show never samples, banks or
   *  confirms the STimer: a running clock that already has a wall
   *  start/sample keeps that anchor and the returning drawSTimer
   *  @0x48ec0-0x48f18 charges bank + now - start in one step. An anchor-less
   *  clock (deterministic/headless callers) keeps the manual-delta fallback. */
  /** @this {any} @param {any} deltaMs */
  advanceSelectTimer(deltaMs) {
    const sel = this.select;
    if (this.wait !== 'select' || !sel || !(sel.timerTotalSec > 0) || sel.timerPaused === true) return null;
    if (!Number.isFinite(deltaMs)) throw new RangeError('advanceSelectTimer: deltaMs must be finite');
    // The native show callback leaves the STimer start (+0x440) and bank
    // (+0x448) untouched; charging here would commit before the draw polls.
    if (Number.isFinite(sel.timerPendingStartMs) || Number.isFinite(sel.timerLastSampleMs) || Number.isFinite(sel.timerDrawAtMs)) return null;
    // Fallback for an anchor-less clock: no draw owns the wall interval, so
    // bank the caller's gap. A show callback is still no drawSelect: do not
    // resume a paused STimer (@0x49478) or advance game-frame/close parity.
    // MainFrame_GameShowNotifySM @0x6e534 (installed by EventMgr_OnMsgEvent @0x41f9c) only
    // checks _bInGame and calls SM_PlayBg(1); MainFrame_ShowNotify @0x6e594-@0x6e5c4 then
    // invokes it and schedules the timer. Neither polls the STimer nor confirms: the banked
    // hidden time is consumed by the next drawSelect -> EventMgr_drawSTimer @0x48e88-@0x48ea4
    // (advanceGameTime: draw rows at the live phase, THEN confirm + the MainFrame parity step;
    // KeyPressed @0x496d0 still accepts a direction while closePhase is 0).
    let elapsed = deltaMs;
    if (elapsed < 0 && applyRoP3Patch(this.patchPolicy, 'ROP3-B24', 'vm:selectTimerMonotonic', { add: elapsed })) elapsed = 0;
    sel.timerElapsedMs += elapsed;
    sel.displaySeconds = rop3STimerSeconds(sel.timerLimitMs, sel.timerElapsedMs);
    sel.timerDrawAtMs = null;
    // MainFrame_GameShowNotifySM only replays the sound; the expiry is
    // confirmed by the NEXT EventMgr_drawSTimer (@0x48e88 closePhase==0),
    // never by the show callback itself (S18-05).
    return null;
  }

  /* EventMgr_STimerPause(0) @0x4288c: flag 0 clears the paused byte and
   *  restamps the native start cell (the elapsed value is kept). */
  /** @this {any} */
  resumeSelectTimer() {
    const sel = this.select;
    if (!sel || sel.timerTotalSec <= 0) return false;
    if (sel.timerPaused !== true) return false;
    sel.timerPaused = false;
    return true;
  }

  /* MC_knlCurrentTime twin for a wall interval the frame loop never saw (the
   *  activity-hidden gap). Particles keep their wall anchor through hide/show
   *  (GameFrame_ShowNotify @0x50154 does not reset them), so the hidden ms
   *  belong to their age (S18-V01). Other clocks never use this seam. */
  /** @this {any} @param {any} deltaMs */
  advanceParticleClock(deltaMs) {
    if (!Number.isFinite(deltaMs)) {
      throw new RangeError(`advanceParticleClock: deltaMs must be a finite number, got ${String(deltaMs)}`);
    }
    // ParticleOnIdle @0x85f40-@0x85f5c samples MC_knlCurrentTime (@0x938e4)
    // only when a draw runs and subtracts the set's stored 64-bit stamp
    // (@0x85ac4); neither HideNotify (@0x6e5f4/@0x50180/@0x6e568) nor
    // ShowNotify (@0x6e594/@0x50154/@0x6e534) touches the particle clock.
    // When the live draw clock is wired, keep it as the sole owner and defer
    // accrual to the returning draw so pump-derived hide/show intervals cannot
    // skew a delayed draw sample; retain explicit manual deltas only for the
    // fallback.
    if (typeof this._particleWallNow === 'function') {
      return this._particleClockMs ?? 0;
    }
    const d = Math.trunc(deltaMs);
    this._particleClockMs = (this._particleClockMs ?? 0) + d;
    return this._particleClockMs;
  }

  /* MenuFrame_keyUpDown @0x77970 seam (EventMgr_KeyPressed @0x496c8-0x49724:
   *  UP -1/'2' -> shiftRow(-3), DOWN -2/'8' -> shiftRow(-4)). Rejects once the
   *  answer is committed (popup+0x1c != 0 @0x496d0 <=> closePhase != 0).
   *  MenuFrame_shiftRow @0x7784c WRAPS on the select popup (cols +5 = 1:
   *  setSelect `mov r2,#1` @0x43264 -> setSelMenu `strb r2,[r4,#5]` @0x7740c):
   *  UP on row 0 lands cols*(maxLine-1)+cursor = the last row (@0x778a4-0x778c4),
   *  DOWN on the last row lands cursor+cols*(1-maxLine) = 0 (@0x77900-0x77918).
   *  The "none" cursor (= rows) never reaches shiftRow natively — KeyPressed
   *  stores row 0 first (@0x49848-0x4984c); the adapter sends delta = -rows for
   *  that, and a tap's delta = row - cursor lands the tapped row exactly
   *  (checkTouchSelect strhne @0x41f10: target in range, so modulo == the store). */
  /** @this {any} @param {any} delta */
  moveSelectCursor(delta) {
    this.throwIfBlocked();
    if (this.wait !== 'select' || this.select === null) {
      throw new Error(`moveSelectCursor: not waiting for selection (wait=${this.wait})`);
    }
    const sel = this.select;
    if (sel.closePhase !== 0) return { moved: false, answered: true, selected: sel.selected };
    if (!Number.isInteger(delta)) throw new RangeError(`moveSelectCursor: delta must be an integer, got ${String(delta)}`);
    const count = sel.options.length;
    const next = ((sel.selected + delta) % count + count) % count;
    if (next === sel.selected) return { moved: false, selected: next };
    sel.selected = next;
    this.effects.push({ type: 'selectCursor', mapId: this.mapId, selected: next, selectId: sel.id });
    return { moved: true, selected: next };
  }

  // ---- terminal handoffs (RoP3 tables, NOT RoP1's) ----

  /* RoP3 has no per-id gameover KIND (interp[0x505] has no reader anywhere —
   *  all post-death variation is scripted in the site tails). Release is the
   *  save-modal KeyPressed @0x53020 half (em+0x503 := 4 @0x530ac + OnMsgEvent
   *  @0x41f54): state 4 -> EventMgr_freeGameOver @0x43548 is a PURE teardown —
   *  mvn r2,#0 / strb 0xFF @0x43564-0x43568, two resource frees @0x4356c/
   *  @0x43578, `b @0x967f8` (generic helper, NOT a loader): NO setLoadWhat,
   *  NO map load anywhere in the path — and EventMgr_initTimeGameOver @0x4194c
   *  is `bx lr` (no timer rewind, no pack-2-style map-15 reset). So on
   *  dismissal the interpreter RESUMES the parked chunk tail after op18 in
   *  the SAME scene: clear the park (pendingRequest, wait — the 0xFF idle
   *  sentinel of em+0x503) and pump; touch NOTHING else. The former
   *  enterMap-reload (G1) discarded the tail, replayed the scene entry and
   *  re-fired the entry op18 — a second death. */
  /** @this {any} */
  resolveGameOver() {
    this.throwIfBlocked();
    if (this.wait !== 'gameover' || this.pendingRequest === null || this.pendingRequest.type !== 'gameover') {
      throw new Error(`resolveGameOver: not waiting for game over (wait=${this.wait})`);
    }
    const id = this.pendingRequest.id;
    this.pendingRequest = null;
    this.effects.push({ type: 'gameoverResolve', mapId: this.mapId, gameOverId: id, via: 'freeGameOver' });
    this.wait = null;
    this.pump();
    return this.snapshot();
  }

  /* EventMgr_freeStaff @0x46120: writes 0 to _eventManager[0x5c9], freeing
   *  the slot-30 staff-roll wait parked by op30. Unlike the gameover handoff
   *  (which re-enters the scene fresh), the interpreter resumes the SAME
   *  chunk tail: clear the park and keep pumping. */
  /** @this {any} */
  resolveCredits() {
    this.throwIfBlocked();
    if (this.wait !== 'credits' || this.pendingRequest === null || this.pendingRequest.type !== 'credits') {
      throw new Error(`resolveCredits: not waiting for the staff roll (wait=${this.wait})`);
    }
    this.pendingRequest = null;
    this.effects.push({ type: 'creditsResolve', mapId: this.mapId, via: 'rop3-freestaff' });
    this.wait = null;
    this.pump();
    return this.snapshot();
  }

  /* MiniGame_ExitMiniGame for the 16 RoP3 slots: the verdict latches the
   *  slot's OWN bit from the registry-frozen SUC/FAIL tables (0xff entries
   *  latch nothing — id 5 is never requested by script); then the ORIGIN
   *  scene re-enters and the parked tail is discarded (initTemp).
   *  [P3-C31] Neither ExitMiniGame @0x7d538 nor Finalize @0x7d444 stores
   *  _iCurMiniIdx/_iBackImgIdx; their only writers are MiniGame_initGlobal
   *  @0x78ca4/@0x78cb8 (-1, process start) and LoadMiniGame @0x7d0a8/@0x7d0b0.
   *  Both keep the last launch. */
  /** @this {any} @param {any} pack */
  resolveMinigame(pack) {
    this.throwIfBlocked();
    if (this.wait !== 'minigame' || this.pendingRequest === null || this.pendingRequest.type !== 'minigame') {
      throw new Error(`resolveMinigame: not waiting for minigame (wait=${this.wait})`);
    }
    if (pack === null || typeof pack !== 'object') throw new TypeError('resolveMinigame: pack { id, outcome } is required');
    const slot = this.pendingRequest.slot;
    if (!Number.isInteger(pack.id) || pack.id !== slot) {
      throw new RangeError(`resolveMinigame: pack id ${String(pack?.id)} does not match pending slot ${String(slot)}`);
    }
    const maxId = this.gamePack?.minigames?.maxId ?? 15;
    if (slot < 0 || slot > maxId) throw new RangeError(`resolveMinigame: unsupported minigame slot ${slot}`);
    if (pack.outcome !== 'success' && pack.outcome !== 'failure') {
      throw new RangeError(`resolveMinigame: unsupported outcome ${String(pack.outcome)} (rop3: success|failure)`);
    }
    const tables = pack.outcome === 'success' ? this.gamePack.minigames.successSwitches : this.gamePack.minigames.failureSwitches;
    const bit = tables?.[slot] ?? 0xff;
    const originMap = this.mapId;
    if (bit !== 0xff && Number.isInteger(bit)) {
      bankSet1(this.game.swEventBytes, bit, 1);
    }
    this.pendingRequest = null;
    this.effects.push({
      type: 'minigameResult', mapId: originMap, minigameId: slot, outcome: pack.outcome,
      flagSet: bit === 0xff ? null : bit, originMap,
    });
    // MiniGame_ExitMiniGame @0x7d598-@0x7d5a8 copies the origin map id and
    // calls LoadFrame_setLoadWhat(4) (@0x6d750), then tail-branches to
    // MiniGame_Finalize @0x7d444: the exit only REQUESTS the loader. The
    // origin room is re-entered by the following LoadFrame_Process/Finalize
    // frame, whose Finalize runs the entry chunk and whose Render draws it.
    this._rop3Loader = { kind: 4, reason: 'minigame-return', targetMapId: originMap };
    this.wait = 'loader';
    return this.snapshot();
  }

  // ---- misc host seams ----

  /** @this {any} @param {any} textId */
  mapStringSafe(textId) {
    const map = this.mapsById.get(this.mapId);
    const entry = map?.strings?.entries?.find(/** @param {any} item */ (item) => item.id === textId);
    return entry ? entry.text : '';
  }

  /** True while the map-title banner holds world input (step 21 of
   *  vm-runtime's [0x41c] gate). 
 * @this {any}
 */
  worldInputEnabled() {
    return (this.game.titleBannerStep | 0) < 0;
  }

  /** G2-shaped pack-aware profile export: the RoP1 base validates through
   *  profile.js with the 3-byte default layout and would reject RoP3's
   *  4-byte bank; every profile entry passes this.endingLayout. 
 * @this {any}
 */
  exportProfile() {
    return validateProfile(this.profile, this.endingLayout);
  }

  /**
   * Pack-3 aware room checkpoint (D9): the kg_h + dg_u + it_e lanes
   * (ROP3_SAVED_LANES), never the RoP1-shaped base payload (15 slots,
   * 0..99 domain) and never a transient container. Delegates to
   * checkpoint3.js (banks installed BEFORE the map enter on import).
   
 * @this {any}
 */
  exportRoP3Checkpoint() {
    return exportCheckpoint3(this);
  }

  /** Resume an exportRoP3Checkpoint payload in this session (D9).  @param {any} data @this {any} */
  importRoP3Checkpoint(data) {
    return importCheckpoint3(this, data);
  }

  /** @this {any} @param {any} id */
  hasEnding(id) {
    return ((this.profile.endings[id >> 3] ?? 0) >>> (id & 7)) & 1;
  }

  /** Corpus fingerprint helper used by the guard tests (parses every cond
   *  chunk of a scenario and folds the flattened nodes). 
 * @param {any} scenario
 * @param {any} parseOptions
 * @this {any}
 */
  static corpusCondFingerprint(scenario, parseOptions = {}) {
    /** @type {any[]} */ const nodes = [];
    for (const scene of scenario.byScene.values()) {
      const functionCount = scene.functions?.chunks?.length ?? 0;
      for (const chunk of scene.conditions?.chunks ?? []) {
        const bytes = hexToBytes(chunk.hex);
        if (bytes.length === 0) continue;
        flattenCondNodes(parseRoP3ConditionChunk(bytes, functionCount, { mapId: scene.id, chunkId: chunk.id }, ROP3_GEOMETRY, parseOptions)).forEach(/** @param {any} n */ (n) => nodes.push(n));
      }
    }
    return computeCondFingerprints(nodes);
  }

  // ---- core composition delegates (src/platform/event-vm/vm-core.js) ----

  /** @this {any} */
  get busy() { return this.core.isBusy(); }
  /** @this {any} */
  getProfile() { return this.core.getProfile(); }
  /** @this {any} */
  canStartNewCycle() { return this.core.canStartNewCycle(); }
  /** @this {any} */
  resetTransient() { return this.core.resetTransient(); }
  /** @this {any} @param {any} mapId */
  loadMap(mapId) { return this.core.loadMap(mapId); }
  /** @this {any} */
  isSkipping() { return this.core.isSkipping(); }
  /** @this {any} */
  cutDelay() { return this.core.cutDelay(); }
  /** @this {any} */
  didRender() { return this.core.didRender(); }
  /** @this {any} */
  advanceFrame() { return this.didRender(); }
  /** @this {any} @param {any} expectedId */
  finishSelectResume(expectedId) { return this.core.finishSelectResume(expectedId); }
  /** @this {any} @param {any} index */
  respondSelect(index) { return this.core.respondSelect(index); }
  /** @this {any} @param {any} kind */
  returnToMenu(kind) { return this.core.returnToMenu(kind); }
  /** @this {any} @param {any} edge */
  moveEdge(edge) { return this.core.moveEdge(edge); }
  /** @this {any} */
  notifyStatusChanged() { return this.core.notifyStatusChanged(); }
  /** @this {any} @param {any} slot */
  selectUseSlot(slot) { return this.core.selectUseSlot(slot); }
  /** @this {any} @param {any} index */
  setUseCursorIndex(index) { return this.core.setUseCursorIndex(index); }
  /** @this {any} */
  clearUseData() { return this.core.clearUseData(); }
  /** @this {any} */
  drainEffects() { return this.core.drainEffects(); }
  /** @this {any} */
  serialize() { return this.core.serialize(); }
  /** @this {any} */
  validateRunBanks() { return this.core.validateRunBanks(); }
  /** @this {any} @param {any} data */
  validateWaitPayload(data) { return this.core.validateWaitPayload(data); }
  /** @this {any} @param {any} opts */
  exportCheckpoint(opts) { return this.core.exportCheckpoint(opts); }
  /** @this {any} @param {any} nodes @param {any} queue @param {any} chunkId */
  evalList(nodes, queue, chunkId) { return this.core.evalList(nodes, queue, chunkId); }
  /** @this {any} @param {any} eventId */
  eventWouldFire(eventId) { return this.core.eventWouldFire(eventId); }
  /** @this {any} @param {any} index @param {any} diag */
  doorSlot(index, diag) { return this.core.doorSlot(index, diag); }
  /** @this {any} @param {any} startEvent @param {any} idleDrain */
  pump(startEvent, idleDrain) { return this.core.pump(startEvent, idleDrain); }
  /** @this {any} */
  releaseFinishedSprite() { return this.core.releaseFinishedSprite(); }
  /** @this {any} @param {any} force */
  moveCenter(force) { return this.core.moveCenter(force); }
  /** @this {any} @param {any} textId @param {any} diag */
  mapString(textId, diag) { return this.core.mapString(textId, diag); }
  /** @this {any} @param {any} info */
  halt(info) { return this.core.halt(info); }
  /** @this {any} */
  throwIfBlocked() { return this.core.throwIfBlocked(); }
}

// ---- 2-bit MSB-first / 1-bit LSB-first raw bank writers for the opcode
//      layer (the CONDITION layer uses the guarded accessor instead; opcode
//      writes are not operand-source-checked because they are statement
//      effects the probe's frozen table does not gate) ----

/** @param {any} bank @param {any} id */
function bankGet2(bank, id) {
  const byte = bank[id >> 2] ?? 0;
  return (byte >>> ((3 - (id & 3)) * 2)) & 3;
}

/** @param {any} bank @param {any} id @param {any} value */
function bankSet2(bank, id, value) {
  const index = id >> 2;
  const shift = (3 - (id & 3)) * 2;
  for (let i = bank.length; i <= index; i += 1) bank[i] = 0;
  bank[index] = (bank[index] & ~(3 << shift) | ((value & 3) << shift)) & 0xff;
}

/** @param {any} bank @param {any} id @param {any} value */
function bankSet1(bank, id, value) {
  const index = id >> 3;
  const mask = 1 << (id & 7);
  for (let i = bank.length; i <= index; i += 1) bank[i] = 0;
  bank[index] = value === 1 ? (bank[index] | mask) & 0xff : (bank[index] & ~mask) & 0xff;
}

/** @param {any} bank @param {any} id */
function bankGet1(bank, id) {
  const byte = bank?.[id >> 3] ?? 0;
  return (byte >>> (id & 7)) & 1;
}

/** @param {any} obj @param {any} keys */
function pick(obj, keys) {
  /** @type {Record<string, any>} */ const out = {};
  for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
}

export { ROP3_GEOMETRY };
