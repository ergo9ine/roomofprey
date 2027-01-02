// @ts-check
/* GAME-PACK 4 (RoP4) VM interpreter — pack-scoped, reuses the shared engine.
 *
 * `RoP4GameSession` composes the pure pack-neutral `createEventVmCore()`
 * (`src/platform/event-vm/vm-core.js`) directly: shared pack-neutral mechanics
 * (FIFO pump, tick/wait machine, host seams, map release/entry, inventory,
 * persistent profile) live in `vm-core.js` and every RoP4 divergence lives here.
 *
 * Native ground (all `libroomofprey4.arm32`, re-derived for this port):
 * - dispatch `EventMgr::onFunction @0x8add8`: `cmp r6,#0x78 @0x8ae08` +
 *   `addls pc,pc,r6,lsl #2 @0x8ae0c`, table base PC+8 = 0x8ae14, out-of-range
 *   DEFAULT in the addls+4 slot @0x8ae10 (-> 0x8b000: `ldrb r5,[+0x7c5]`, no
 *   other effect; op32's slot @0x8aff8 clears `[evmgr+#0x790]` and FALLS INTO it). Every case body ends `mov r5,#1` (CONTINUE, keep pumping) or
 *   `ldrb r5,[evmgr+#0x7c5]` (YIELD the skip flag: 0 normally parks, 1 while
 *   fast-forwarding keeps pumping) or `mov r5,#0` (UNCONDITIONAL yield).
 * - wait key: `strh opcode,[evmgr+#0xc8] @0x8ade8` on EVERY dispatch;
 *   `EventMgr::TickMovie @0x86ac8` reads it (`ldrh [evmgr+#0xc8] @0x86ae4`,
 *   `cmp #0x75` + `addls`, 118 cases). DEFAULT @0x86d30 releases immediately
 *   (latch := -1, return 0). Return convention: 0 = release/advance the
 *   script, 1 = stay parked (BUSY); terminus @0x86e10 / @0x86dd0 return 1.
 * - skip flag `[evmgr+#0x7c5]`: cleared inline by stop-point ops (e.g. op91
 *   @0x8b46c `strbne`), read as the onFunction yield value, and bypasses the
 *   wait table at TickMovie entry (`ldrb; bne #0x86d54 @0x86ac8`).
 * - counted wait `[evmgr+#0xc4]`: armed by op16/65 (`str [evmgr+#0xc4] @0x8b27c`),
 *   decremented per TickMovie frame with release at <= 0 (`@0x87104`).
 * - gameover busy byte `[evmgr+#0x141]`: TickMovie case 26 @0x870c0 stays BUSY
 *   (via @0x86d88) while it != 0xff, releases at 0xff (via @0x86d30).
 * - palette-tone busy byte `[evmgr+#0x764]`: armed to 1 by op97's
 *   `EventMgr::SetPTone @0x7de60` (slot @0x88070) with a `+0x765` countdown
 *   of s8 token byte 7 (2 when s8 token byte 5 > 100); TickMovie case
 *   97 @0x86f10 holds while it != 0, and its hold tail @0x86e68 pumps
 *   `EventMgr::ProcEvt @0x7e0e0` once per frame, whose mode-1 arm @0x7e42c
 *   decrements the countdown and clears the busy byte once it reads <= 0 —
 *   the next TickMovie then releases. Parked ticks = countdown + 1, release
 *   on the following tick; skipping releases via MovieSkip @0x869f4.
  * - op35's unconditional hold: case @0x8b7fc yields r5 = 0 and TickMovie
  *   case 35 targets @0x86d88 directly (a branch with no cell read — never
  *   self-releases); only MovieSkip case 35 @0x86968 (skip pressed) frees it.
 *   * - battle-busy byte `[evmgr+#0x320]`: op60/BattleStart case @0x8b3c0 arms 0
 *   (`strb @0x834b8` in `@0x83320`, which also stores s8 token byte 4 to
 *   save-backed param cell 0 `strb @0x833a0` and s16 byte 0 to `+0x3b0`)
 *   and TickMovie case 60 @0x86e2c holds while it reads <= 1 (release past
 *   it); op59/BattleEnd `@0x898ac` writes 4 (release for a parked 60) with
 *   its own transient TickMovie-59 `@0x86fa0` window {4,5}. A raised skip
 *   flag releases the hold in the intro states (MovieSkip case 60 @0x86a64:
 *   `+0x320 <= 1` -> 1; `skipBattle`) — the host
 *   `resolveBattle(outcome)` verdict models the engine verdict paths
 *   (`+0x320 := 2/3/5/0xff @0x897bc/@0x89e50/@0x897ac/@0x89758`). The
 *   fifth park contract on this pack (after op97's countdown, op81's bare
 *   hold, op41's route park, op22's camera-busy).
 * - staff-busy byte `[evmgr+#0x77c]`: op43/credits case @0x8b65c StopSkips
 *   then `LoadStaff @0x83630` arms 1 (`strb @0x83650`) and yields the skip
 *   flag; TickMovie case 43 @0x870b0 holds while it reads != 0 (release at
 *   0). The clearer is Draw-side `FreeStaff @0x7ff90` (`+0x77c := 0
 *   @0x7ffbc`, the DrawStaff @0x81e2c completion tail `b @0x7ff90 @0x82068`)
 *   modelled by the host `resolveCredits()`; skipping releases WITHOUT
 *   clearing (MovieSkip slot 43 @0x86824 -> the @0x86968 instant-release,
 *   same word as slot 35 — a skip-release, not the @0x8697c stay arm).
 *   The SIXTH park contract, on op81's bare-hold shape (host-completed,
 *   skip-released; no countdown, no route dispatch, no gameover byte).
 *   RoP2's slot-26 `EventMgr_freeStaff @0x3b844` / RoP3's slot-30 `@0x46120`
 *   credits contracts do not apply: pack 4 keys waits by opcode.
 * - screen-gate byte `[evmgr+#0x776]`: op95's SetScreenEffect slot k=13
 *   tail `@0x7e790` stores u8 token byte 1; TickMovie case 95 `@0x86e4c`
 *   holds while `+0x764 != 0 AND s8(+0x776) > 0` (release at busy 0 or gate
 *   <= 0) and pumps `ProcEvt @0x7e0e0` per held frame. The mode-2 block
 *   `@0x7e198` zeroes the gate (`@0x7e1b4`) with Draw-side ramp
 *   bookkeeping — touching neither the shared busy/mode cells (they stay
 *   2 past the release) nor the `+0x765` countdown — so the park is always
 *   the dispatch tick plus exactly one held tick. Skipping releases via
 *   MovieSkip @0x869f4 (one ProcEvt pump, then release).
 *
 * This deliberately does NOT copy RoP2's (`_eventManager[0x4b4]` slot 26,
 * freed by `EventMgr_freeStaff @0x3b844`) or RoP3's (slot 30 / 0x5c9) wait
 * slots: RoP4's latch is the +0xc8 halfword and its busy bytes are +0xc4 /
 * +0x141 / +0x764 / +0x7c5, each read above from its own guest.
 *
 * SCOPE (honest wave-2 + select + hub-audio + char-switch + hub-tail + ending-gates + tier2 + showtitle/zoom + routeselect + objscript + conds78 + greedyhead + lastmile + flashreverse + greedy2 + wall371922 + battle86 + entryhalts + switch116117 + timer44 + effect21 + blind82 + costume24 + frame23 + creditstaff + screen95 + tail65 + tail131329): 106 of
 * the 121 function ops and 17 of the 19 cond
 * codes are implemented — the wave-1 entry/entry-event set, the SetTextScript
 * text/dialogue family (every op in 55-79 that displays a scene-bank string,
 * each with its string-id operand cited to the guest), the SetSelect
 * choice family (ops 104-107, each with its option/switch/timer layout cited),
 *   and the hub-entry audio/hero neighbours (ops 7/28/108/109, each cited to
 *   its `EventMgr::SetParam1 @0x88708` arm or `GameData::SetHeroChar @0x901d8`)
 *   plus the char-switch pair (op110 `SetSwitch @0x87b00` number 0x6e writing
 *   the gd+2 2-bit bank read back by cond 1 `charSwitchEq @0x8bc04`),
 *   plus the hub-163 tail: op97's palette-tone wait (SetPTone @0x7de60,
 *   TickMovie @0x86f10, ProcEvt @0x7e0e0), op33's menu-flag triple
 *   (gd+0x1878..0x187a, read by SelectMenu @0x9727c), op35's skip-only hold,
 *   the camera screen effects op89 (CoverIn/Out @0xa7d64/@0xa7e14), op91
 *   (FadeInOut @0xa7608) and op101 (EffShake @0xa81f8) — collapsed
 *   record-and-continue exactly like the ops 0-5 camera-busy precedent
 *   (Camera::IsEffOn @0x87194 is render-side, unmodelled) — and op112's
 *   event-bit write (SetSwitch number 0x70 -> @0x87d48 -> @0x90434).
 * Everything else FAILS CLOSED: `halt()` with the opcode AND its native case address (the full
 * 121-entry jump table is frozen below, extracted from 0x8ae14..0x8aff4), so
 * an unimplemented op stops loudly instead of silently skipping. Native
 * unknown-op behaviour (bytes 0x79..0xfe, DEFAULT @0x8b000: no token, no call,
 * return the skip flag) IS emulated since the rop4-parity-vm audit: it has no
 * side effect to pretend (see the `default:` arm of `execute`).
 *
 * Browser-safe: no DOM/Audio/Buffer/process/fs. RoP1/RoP2/RoP3, vm.js,
 * registry.js, app.js and the committed RoP4 decoders are untouched.
 */
import { createEventVmCore } from '../../../platform/event-vm/vm-core.js';
import { ROP4_GEOMETRY, FUNCTION_WIDTHS_ROP4 } from '../domain/opcode.js';
import { parseRoP4ConditionChunk } from '../domain/cond.js';
import { applyRoP4Patch, getActiveRoP4PatchPolicy } from '../domain/patches/policy.js';
import { decodeFunctionChunk } from '../../../platform/classic/script.js';
import { hexToBytes, VIEWPORT, MAX_AUTO_STEPS } from '../../../platform/classic/opening.js';
import {
  createProfile, exportProfile as exportBaseProfile, canStartNewCycle,
  getSwitchEnd, mergeProfileEndings, PROFILE_VERSION,
} from '../../../platform/classic/profile.js';
import {
  createGameState, snapshotState, STATE_VERSION, INVENTORY_MAX_SLOTS,
  getSwitchEvent, setSwitchEvent, setEdgeMap, edgeEventFor,
  setSwitchQuest, setUseItemSlot, setUseChar, initUseData, setSwitchMiniMap,
} from '../../../platform/classic/state.js';
import { minimapAddress } from '../../../platform/classic/minimap.js';
import {
  createObjects4, objectIndex4, objectBitsFor4, objectAutoSet4, applyObjShow4, applyObjMotion4, applyDoorBit4,
} from '../domain/object-state.js';
import { launchMinigame, QteSession, KEYPAD_SWITCH_ANSWERS } from './minigames/session-runner.js';
import {
  hasItem4,
  gainItem4,
  removeItemAll4,
  selectItem4,
  deselectItem4,
  useItemSlot4,
  keywordField4,
  applyKeywordOp4,
  serializeItemBag4,
  installItemBag4,
  ROP4_ITEM_SLOT_COUNT,
  ROP4_KEYWORD_COUNT,
} from '../domain/inventory.js';
import { umRand4 } from '../domain/rng.js';
import {
  extendRoP4State,
  getSwitchSelect4,
  setSwitchSelect4,
  getSwitchSitu4,
  setSwitchSitu4,
  setSwitchSituB4,
  getSwitchChar4,
  setSwitchChar4,
  getSwitchCharMirror4,
  setSwitchCharMirror4,
  getSwitchPassChar4,
  setSwitchPassChar4,
  getParamValue4,
  setParamValue4,
  getSwitchProfile4,
  setSwitchProfile4,
  ROP4_PROFILE_SWITCH_GUARD,
  ROP4_PARAM_CELL_COUNT,
  setObjSwitch4,
  setObjMotion4,
  objLaneOpen4,
  ROP4_OBJ_SWITCH_LANES,
  ROP4_OBJ_MOTION_LANES,
  setMenuFlags4,
  ROP4_EVENT_SWITCH_GUARD,
  ROP4_EVENT_BANK_BYTES,
  ROP4_KEYWORD_SWITCH_GUARD,
  ROP4_PASSCHAR_CELL_COUNT,
  ROP4_ENDING_LAYOUT,
  ROP4_COLANI_DEFAULT_ON_KEY,
  createRoP4CameraFx,
  createRoP4InsTimer,
  createRoP4InsTimerB,
  createRoP4KGame,
  checkSituSwOn4,
} from '../domain/state.js';
import {
  ROP4_TIMER4,
} from '../domain/timer.js';
import * as clk4 from '../domain/clock.js';
import * as cam4 from '../domain/camera.js';
import {
  createCursorBlock4, cursorInitValue4, moveDirectX4, moveDirectY4, moveCenter4,
} from '../domain/cursor-move.js';
import { setNextMove4, procEvtCursor4, isCursorMoving4 } from '../domain/cursor-script.js';
import * as evt4 from '../domain/event-effects.js';
import { rop4BgDims } from '../domain/data/bg-dimensions.js';
import * as common4 from '../domain/common-record.js';
import * as bonus4 from '../domain/bonus.js';
import { setTimeCharOn as setTimeCharOn4 } from '../domain/timeline.js';
import { getCostume4, changeEventCostume4, ROP4_COSTUME_SWITCH } from '../domain/costume.js';

const s8 = /** @param {any} v @returns {any} */ (v) => (v > 127 ? v - 256 : v);
const u8 = /** @param {any} v @returns {any} */ (v) => v & 0xff;
/* UM_ByteToInt16 @0xd2818: little-endian, sign-extended from bit 15. */
const s16 = /** @param {any} lo @param {any} hi @returns {any} */ (lo, hi) => {
  const word = (lo & 0xff) | ((hi & 0xff) << 8);
  return word > 32767 ? word - 65536 : word;
};

const BY_ID_CACHE = new WeakMap();
/** @param {any} list @param {any} id @returns {any} */ function findById(list, id) {
  if (!Array.isArray(list)) return undefined;
  let cached = BY_ID_CACHE.get(list);
  if (!cached || cached.len !== list.length) {
    const map = new Map();
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      if (item !== undefined && item !== null && !map.has(item.id)) {
        map.set(item.id, item);
      }
    }
    cached = { len: list.length, map };
    BY_ID_CACHE.set(list, cached);
  }
  return cached.map.get(id);
}

/*
 * RoP4 wait slots derived from its own guest (TickMovie @0x86ac8 +
 * onFunction @0x8add8). Deliberately NOT RoP2's 0x4b4/slot-26 or RoP3's
 * 0x5c9/slot-30.
 */
export const ROP4_WAIT_SLOTS = Object.freeze({
  /* Latched opcode: the TickMovie wait key (`strh @0x8ade8` / `ldrh @0x86ae4`). */
  latch: 0xc8,
  /* Skip/fast-forward flag (yield value + TickMovie bypass `@0x86ac8`). */
  skip: 0x7c5,
  /* Counted-wait counter (op16/65 arm `@0x8b27c`, TickMovie `@0x87104`). */
  frameCounter: 0xc4,
  /* Title-busy byte (op81 arms `@0x7e854`, TickMovie case 81 `@0x86fb4`: busy while != 0xff). */
  showTitleBusy: 0x18c,
  /* Gameover busy byte (TickMovie case 26 `@0x870c0`: busy while != 0xff). */
  gameOverBusy: 0x141,
  /* Palette-tone busy byte (op97/100 arm `@0x7de60/@0x7df98`, TickMovie `@0x86f10`: busy while != 0). */
  toneBusy: 0x764,
  /* Palette-tone countdown (ProcEvt mode-1 arm `@0x7e42c` decrements per pump). */
  toneCounter: 0x765,
  /* Palette-tone mode (`@0x7e0e0` dispatch: 1 = PTone/STone countdown). */
  toneMode: 0x768,
  /* Battle-busy byte (op60 arms `@0x83320`, TickMovie case 60 `@0x86e2c`: hold while <= 1). */
  battleBusy: 0x320,
  /* Staff-busy byte (op43 arms 1 via `LoadStaff @0x83630`, TickMovie case 43 `@0x870b0`: hold while != 0). */
  staffBusy: 0x77c,
  /* Screen-gate byte (op95 stores u8 token byte 1 `@0x7e790`, TickMovie case 95 `@0x86e4c`: hold while s8 > 0). */
  screenGate: 0x776,
});

/*
 * Select-switch write guard (`cmp r1,#0x190; bxhs lr @0x90a08-14` in
 * `GameData::SetSelectSwitch @0x90a04`): answer commits at
 * `(groupBase<<2)+index` silently drop at/above this bound natively; the
 * port replicates the drop as an observable unlatched `selectResult`.
 */
export const ROP4_SELECT_SWITCH_GUARD = 0x190;

/*
 * Mission-switch write guard (`lsl r3,r5,#0x10; cmp r3,#0x170000; bhi
 * @0x92b00` in `GameData::SetMissionSwitch @0x92a48`): ids above 23 take the
 * `@0x92b00` pop-return = native silent drop; the port replicates the drop
 * as an observable unwritten `missionSwitch` effect (corpus max id is 18:
 * zero guard sites).
 */
export const ROP4_MISSION_SWITCH_GUARD = 23;

/*
 * `s16[evm+0x394]` last-writer markers (the ops-20/21 X0 base, read
 * `@0x81218`). The cell is display-derived (`[disp+0xa]`, `[disp+0xe]`,
 * `disp = [glob+#0x98]`, device-queried `nativeInitDisplay @0xdbf34`), so
 * the VM banks WHICH formula the last writer stored — never a pixel
 * integer — and the paint hook resolves it against the LIVE display
 * halves (`src/render/rop4/effect-sprites.js` `evm394LiveBase`, same
 * paint-arg -> canvas -> registry chain as every other origin). Protocol
 * mirror: `EVM394_*` in effect-sprites.js (identical strings; the
 * renderer test pins the equality so the two cannot drift). Full
 * writer map + PC+8 notes: `.analysis/rop4/spec-content/evm394-model.md`.
 * `undefined` (no writer ran yet) is fail-closed: the hook names
 * `s16[evm+0x394] @0x81218`, never a guessed origin.
 */
export const ROP4_EVM394_CENTRE = 'centre';
export const ROP4_EVM394_CENTRE_FACE = 'centreFace';

/*
 * Block-puzzle pattern table (90 bytes at `@0xe6c88`, 10 rows of 9):
 * `UM_Rand(0,9) @0xd286c`, `row = rand*9`, board copy `this+0xe9+ip+3k`.
 * Dumped from the guest into
 * `tests/fixtures/rop4-minigames/blockpuzzle-patterns.json` (10/10 rows
 * verified permutations of 0..8); embedded here so op34 can deal launch
 * rows without a fixture import (the ROP4_ROUTE_TABLE precedent: native
 * data embedded as a frozen const). Row selection stays host-random
 * (`Math.random`, the UM_Rand analogue — nondeterminism disclosed, never
 * asserted in tests).
 */
export const ROP4_BLOCK_PATTERNS = Object.freeze([
  Object.freeze([2, 0, 5, 1, 6, 3, 4, 7, 8]),
  Object.freeze([0, 2, 5, 1, 6, 3, 4, 7, 8]),
  Object.freeze([1, 3, 6, 5, 7, 2, 4, 8, 0]),
  Object.freeze([4, 3, 0, 7, 1, 5, 8, 2, 6]),
  Object.freeze([2, 4, 3, 1, 6, 8, 0, 7, 5]),
  Object.freeze([5, 4, 2, 1, 8, 3, 7, 6, 0]),
  Object.freeze([1, 6, 2, 7, 4, 3, 5, 8, 0]),
  Object.freeze([2, 3, 6, 1, 0, 8, 4, 5, 7]),
  Object.freeze([0, 3, 5, 1, 4, 6, 7, 2, 8]),
  Object.freeze([1, 6, 2, 5, 7, 3, 4, 8, 0]),
]);

/*
 * The 121-opcode route table: native case-body address per opcode, extracted
 * from the onFunction jump table (0x8ae14 + op*4, 0x8ae14..0x8aff4). `impl`
 * marks the wave-1 implemented set; every other opcode halts with its case
 * address named. Widths are asserted against FUNCTION_WIDTHS_ROP4.
 */
const CASE_ADDRS = [
  0x8b5d8, 0x8b010, 0x8b5d8, 0x8b010, 0x8b5d8, 0x8b5d8, 0x8b5ac, 0x8b594, 0x8b558, 0x8b5d8,
  0x8b5d8, 0x8b5d8, 0x8b5d8, 0x8b540, 0x8b524, 0x8b540, 0x8b27c, 0x8b020, 0x8b15c, 0x8b15c,
  0x8b15c, 0x8b15c, 0x8b1a8, 0x8b17c, 0x8b238, 0x8b214, 0x8b1fc, 0x8b1dc, 0x8b4f8, 0x8b594,
  0x8b900, 0x8b8b8, 0x8aff8, 0x8b84c, 0x8b814, 0x8b7fc, 0x8b7c0, 0x8b788, 0x8b6e4, 0x8b6d8,
  0x8b770, 0x8b6bc, 0x8b674, 0x8b65c, 0x8b594, 0x8b5f0, 0x8b0e0, 0x8b09c, 0x8b084, 0x8b0b4,
  0x8b06c, 0x8b06c, 0x8b06c, 0x8b06c, 0x8b06c, 0x8b04c, 0x8b04c, 0x8b04c, 0x8b04c, 0x8b028,
  0x8b3c0, 0x8b04c, 0x8b04c, 0x8b04c, 0x8b04c, 0x8b27c, 0x8b04c, 0x8b04c, 0x8b3b0, 0x8b04c,
  0x8b04c, 0x8b04c, 0x8b04c, 0x8b04c, 0x8b04c, 0x8b04c, 0x8b39c, 0x8b35c, 0x8b04c, 0x8b04c,
  0x8b32c, 0x8b314, 0x8b2fc, 0x8b2fc, 0x8b2fc, 0x8b2fc, 0x8b2fc, 0x8b2fc, 0x8b2e4, 0x8b2fc,
  0x8b2e4, 0x8b46c, 0x8b2fc, 0x8b440, 0x8b2fc, 0x8b2fc, 0x8b2fc, 0x8b2fc, 0x8b2fc, 0x8b2fc,
  0x8b2fc, 0x8b2fc, 0x8b2fc, 0x8b2fc, 0x8b420, 0x8b420, 0x8b420, 0x8b420, 0x8b594, 0x8b594,
  0x8b3fc, 0x8b770, 0x8b4c8, 0x8b494, 0x8b3fc, 0x8b4e0, 0x8b770, 0x8b3fc, 0x8b4c8, 0x8b12c,
  0x8b770,
];

/*
 * `EventMgr::FreeShowTitle @0x80a28` cell effects: `+0x18d := 0` then
 * `ChangeStateShowTitle(evmgr, -1)` sets `+0x18c := 0xff` (the TickMovie-81
 * release value). Draw teardown (`@0xca93c`) is presentation-side.
 */
/** @param {any} g @returns {any} */ function g_freeShowTitle4(g) {
  g.showTitleBusy4 = 0xff;
}

/*
 * [P4-C27] Byte 0 of the 75 rows of the CSV room table (`CSVData::Set_Room @0x4e794`, 12-byte rows at `[[_cGVar+0xa8]+0x3c]`): the
 * room's episode, the input of `GetShowTitleMotionEs @0x7e7fc`. Read from the shipped game's memory under unicorn (B-S10 design,
 * Appendix B) and equal to `content.json` `rooms[i].episode` (tests/rop4-showtitle.test.js pins both).
 */
export const ROP4_ROOM_EPISODES = Object.freeze([
  7, 7, 5, 5, 2, 4, 2, 1, 0, 1, 7, 6, 6, 5, 5, 4, 5, 5, 4, 5, 4, 3, 3, 3, 2, 7, 6, 4, 4, 4, 3, 3, 3, 2, 1, 1, 2, 0,
  7, 7, 7, 6, 6, 6, 5, 5, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1, 1, 0, 6, 5, 4, 3, 0, 1, 6, 3, 0, 6, 6, 6, 4, 2,
]);

/*
 * [P4-C27] Sequence counts of sub 0 of the 25 actions of the title-card sprite df1536_0 (LoadShowTitle's `SP_LoadSpriteRes(+0x190,
 * def 0x600, image 0x5dc)` @0x8108c): `SP_GetMaxFrame @0xc993c` = count - 1. Action 0 opens the card, then three actions per episode
 * motion (in, the name, out). Pinned against the staged definition by tests/rop4-showtitle.test.js.
 */
export const ROP4_SHOWTITLE_SEQS = Object.freeze([4, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3]);

/* [P4-C27] `EventMgr::GetShowTitleMotionEs(entry) @0x7e7fc`: the room's episode byte b (`ldrb` @0x7e81c); 0 -> 0x16 (`moveq` @0x7e828),
 *  else s8(3 * (s8(b) - 1) + 1) (@0x7e82c-@0x7e844). */
/** @param {any} entry @returns {any} */ export function rop4ShowTitleMotion(entry) {
  const b = ROP4_ROOM_EPISODES[entry] & 0xff;
  if (b === 0) return 0x16;
  const v = (3 * (((b << 24) >> 24) - 1) + 1) & 0xff;
  return v >= 0x80 ? v - 0x100 : v;
}

/* [P4-C27] `SP_GetMaxFrame @0xc993c` over df1536_0 sub 0: s8(count - 1); an action the definition does not hold reads count 0 -> -1. */
/** @param {any} action @returns {any} */ function showTitleMaxFrame4(action) {
  const v = ((ROP4_SHOWTITLE_SEQS[action] ?? 0) - 1) & 0xff;
  return v >= 0x80 ? v - 0x100 : v;
}

/*
 * [P4-C29] Sequence counts of sub 0 of every action of the 36 event-sprite definitions df1527_0 .. df1562_0: row t0 is definition
 * 1527 + t0 (LoadEvtSpr @0x81100: def `t0 + 0x5f7` @0x81154 / @0x81158, image `t0 + 0x5d3` @0x81150 / @0x8115c). `SP_GetMaxFrame
 * @0xc993c` = s8(count - 1) over `[[spr+0x10] + 0x14 * action + sub]` (@0xc9948-@0xc995c). Pinned against the staged definitions and
 * against the original's SP_GetActionCnt / SP_GetMaxFrame under unicorn by tests/rop4-draw-effsprite.test.js.
 */
export const ROP4_EVTSPR_SEQS = Object.freeze([
  Object.freeze([1, 19]), // 0: df1527_0
  Object.freeze([2, 2, 2, 2]), // 1: df1528_0
  Object.freeze([5]), // 2: df1529_0
  Object.freeze([1, 10, 10]), // 3: df1530_0
  Object.freeze([4, 4, 4, 4]), // 4: df1531_0
  Object.freeze([4, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3]), // 5: df1532_0
  Object.freeze([36, 1, 1, 1, 39, 39]), // 6: df1533_0
  Object.freeze([19, 19, 19, 19, 1]), // 7: df1534_0
  Object.freeze([7, 16, 40, 5]), // 8: df1535_0
  Object.freeze([4, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3, 2, 10, 3]), // 9: df1536_0
  Object.freeze([1, 26, 1, 4, 13, 1]), // 10: df1537_0
  Object.freeze([11]), // 11: df1538_0
  Object.freeze([25, 1, 25]), // 12: df1539_0
  Object.freeze([25, 1, 25]), // 13: df1540_0
  Object.freeze([11]), // 14: df1541_0
  Object.freeze([25, 1, 25]), // 15: df1542_0
  Object.freeze([10]), // 16: df1543_0
  Object.freeze([25, 1, 25]), // 17: df1544_0
  Object.freeze([10]), // 18: df1545_0
  Object.freeze([1]), // 19: df1546_0
  Object.freeze([1]), // 20: df1547_0
  Object.freeze([3, 1, 3]), // 21: df1548_0
  Object.freeze([1, 1, 1]), // 22: df1549_0
  Object.freeze([1, 1, 1, 1]), // 23: df1550_0
  Object.freeze([1]), // 24: df1551_0
  Object.freeze([1, 1, 1, 1, 1, 1, 1]), // 25: df1552_0
  Object.freeze([1, 34, 1, 5, 5, 5, 11, 5, 5]), // 26: df1553_0
  Object.freeze([9, 5, 5, 5, 7, 7]), // 27: df1554_0
  Object.freeze([1]), // 28: df1555_0
  Object.freeze([30]), // 29: df1556_0
  Object.freeze([30]), // 30: df1557_0
  Object.freeze([5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5]), // 31: df1558_0
  Object.freeze([5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5]), // 32: df1559_0
  Object.freeze([5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5]), // 33: df1560_0
  Object.freeze([5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5]), // 34: df1561_0
  Object.freeze([5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 5, 1, 5, 8, 1, 8, 1, 8]), // 35: df1562_0
]);

/* [P4-C29] `SP_GetMaxFrame(spr, action, 0) @0xc993c` of event sprite `sprite` (row t0 of ROP4_EVTSPR_SEQS): s8(count - 1); an action
 *  the definition does not hold reads count 0 -> -1 (no shipped op names one: the census in tests/rop4-draw-effsprite.test.js). */
/** @param {any} sprite @param {any} action @returns {any} */ export function rop4EvtSprMaxFrame(sprite, action) {
  const v = ((ROP4_EVTSPR_SEQS[sprite]?.[action] ?? 0) - 1) & 0xff;
  return v >= 0x80 ? v - 0x100 : v;
}

/*
 * [P4-C29] The EventMgr's two event-sprite slots (stride 0x4c from +0x7c8) and their count `[+0x860]`. Per slot, the bytes as stored:
 * `action` +0x7c8 / +0x814, `type` +0x7c9 / +0x815 (0 play once, 1 loop, 2 hold the last frame, 0xff hidden), `pos` +0x7ca / +0x816 (the
 * position case t3), `id` +0x7cb / +0x817 (t0: ChangeMotEvtSpr's key), `frame` +0x80c / +0x858; `loaded` = the resource's merger
 * `[+0x810]` / `[+0x85c]` != 0; `sprite` = the t0 whose resource (def 0x5f7 + t0, image 0x5d3 + t0) a FRESH load put in the slot
 * (SP_LoadSpriteRes @0xcb094 keeps an already loaded resource, @0xcb098-@0xcb0b0).
 */
/** @returns {any} */ export function createEvtSpr4() {
  const slot = () => ({ loaded: false, sprite: 0, id: 0, action: 0, type: 0, pos: 0, frame: 0 });
  return { count: 0, slots: [slot(), slot()] };
}

/*
 * The 22-row route table: native rows built at runtime by `CSVData::Set_RouteSel
 * @0x4e220` from CSV group 11 (asset df1593), transposed (`native T[3g+k] =
 * csv[6k+g]`). Count = non-`-1` bytes among row bytes [0..2]
 * (`LoadRouteSelect @0x877E0-83C`); answer k dispatches event T[15+k]
 * (commit `DrawPostRouteSelect @0x82140-54` writes `[evmgr+#0x2CB]`, consumed
 * by TickEvent latch-`0x29` `@0x893F0-41C` as `CheckAndDoEvent(0xFF, s8)`).
 * Answer domain (count, dsts — cond events 1..8 corpus-wide); entry CSV
 * switch#/value/condA/condB effects are UNKNOWN (commit path calls
 * presentation only) — no bank write is invented.
 */
export const ROP4_ROUTE_TABLE = Object.freeze([
  Object.freeze({ count: 1, dsts: Object.freeze([1]) }), // 0
  Object.freeze({ count: 1, dsts: Object.freeze([2]) }), // 1
  Object.freeze({ count: 1, dsts: Object.freeze([3]) }), // 2
  Object.freeze({ count: 1, dsts: Object.freeze([1]) }), // 3
  Object.freeze({ count: 1, dsts: Object.freeze([3]) }), // 4
  Object.freeze({ count: 2, dsts: Object.freeze([4, 5]) }), // 5
  Object.freeze({ count: 1, dsts: Object.freeze([6]) }), // 6
  Object.freeze({ count: 1, dsts: Object.freeze([5]) }), // 7
  Object.freeze({ count: 1, dsts: Object.freeze([4]) }), // 8
  Object.freeze({ count: 1, dsts: Object.freeze([1]) }), // 9
  Object.freeze({ count: 2, dsts: Object.freeze([2, 3]) }), // 10
  Object.freeze({ count: 1, dsts: Object.freeze([3]) }), // 11
  Object.freeze({ count: 1, dsts: Object.freeze([2]) }), // 12
  Object.freeze({ count: 3, dsts: Object.freeze([4, 5, 6]) }), // 13
  Object.freeze({ count: 2, dsts: Object.freeze([5, 6]) }), // 14
  Object.freeze({ count: 2, dsts: Object.freeze([4, 5]) }), // 15
  Object.freeze({ count: 2, dsts: Object.freeze([4, 6]) }), // 16
  Object.freeze({ count: 1, dsts: Object.freeze([6]) }), // 17
  Object.freeze({ count: 1, dsts: Object.freeze([5]) }), // 18
  Object.freeze({ count: 1, dsts: Object.freeze([4]) }), // 19
  Object.freeze({ count: 1, dsts: Object.freeze([7]) }), // 20
  Object.freeze({ count: 1, dsts: Object.freeze([8]) }), // 21
]);

/* Wave-2 + select + hub-audio + char-switch + hub-tail + creditstaff + screen95 implemented opcodes. */
const IMPLEMENTED_OPS = new Set([
  0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12,
  13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49,
  50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 63, 64,
  65, 66, 67, 68, 69, 71, 72, 73, 74, 75, 76, 77,
   78, 79, 80, 81, 82, 88, 89, 90, 91, 92, 93, 94, 95, 97, 101, 102, 103,
    104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120,
]);
export const ROP4_FUNCTION_ROUTES = Object.freeze(
  CASE_ADDRS.map(/** @param {any} addr @param {any} op @returns {any} */ (addr, op) => Object.freeze({
    op,
    addr,
    route: IMPLEMENTED_OPS.has(op) ? 'run' : 'fail-closed',
  })),
);

/** @param {any} widths @returns {any} */ export function assertRoP4RouteWidths(widths = FUNCTION_WIDTHS_ROP4) {
  if (widths.length !== ROP4_FUNCTION_ROUTES.length) {
    throw new RangeError(`rop4 route table: ${widths.length} widths vs ${ROP4_FUNCTION_ROUTES.length} routes`);
  }
  for (let op = 0; op < widths.length; op += 1) {
    if (!Number.isInteger(widths[op]) || widths[op] < 0) {
      throw new RangeError(`rop4 route table: bad width for op ${op}`);
    }
  }
  return true;
}

/* `EventMgr::MovieSkip @0x86758` table (@0x86778, indexed by the latch) slot
 *  @0x86950: the camera-effect latches whose skip pumps ProcCamera once and
 *  releases. */
const MOVIESKIP_CAMERA_LATCHES4 = new Set([0, 2, 4, 5, 6, 8, 84, 87, 89, 91, 92, 99, 101, 102, 103]);

/* Native onCondition case addresses (@0x8ba90 + code*4) for citations. */
const COND_CASE_ADDRS = Object.freeze([
  0x8bbc4, 0x8bc04, 0x8bc38, 0x8bc68, 0x8bc78, 0x8bc88, 0x8bcb8, 0x8bcdc, 0x8bd18, 0x8bd44,
  0x8bd78, 0x8bdb0, 0x8bde0, 0x8be44, 0x8badc, 0x8bb00, 0x8bb0c, 0x8bb54, 0x8bb88,
]);

/** @param {any} _session @param {any} g @param {any} op @returns {any} */ function evalCondBuyItem(_session, g, op) {
  // cond 0 getBuyItem, case @0x8bbc4: GetBuyItem(gd, 2, op-1) @0x8bbdc =
  // GetBitSwitch(gd+0x1847, op-1): bit (op-1)&7 of byte (op-1)>>3, LSB first.
  const id = u8(op[0]);
  if (id === 0) return false;
  const idx = id - 1;
  if (idx > 1) return false;
  return g.buyItems[idx] === 1;
}

/** @param {any} session @param {any} g @param {any} op @param {any} node @param {any} chunkId @returns {any} */ function evalCondCharSwitch(session, g, op, node, chunkId) {
  // cond 1 charSwitchEq, case @0x8bc04: u8(op1) vs the s8 2-bit field
  // GetSwitchChar4(g, s8(op0)) reads. Negative ids halt (unmodelled).
  const id = s8(op[0]);
  if (id < 0) {
    session.halt({
      message: `Game(rop4): cond 1 char id ${id} is negative (native floor-maps, unmodelled) at map ${session.mapId} chunk ${chunkId} offset ${node.offset}`,
      chunkId, offset: node.offset, opcode: 1,
    });
    return false;
  }
  return u8(op[1]) === getSwitchChar4(g, id);
}

/** @param {any} session @param {any} _g @param {any} op @param {any} node @param {any} chunkId @returns {any} */ function evalCondDefaultSwTriple(session, _g, op, node, chunkId) {
  // cond 3 defaultSwTriple, case @0x8bc68 tail-calls OnCondDefaultSw
  // @0x88d4c: three s16-LE ids; -1 skipped, others must read non-zero.
  const ids = [s16(op[0], op[1]), s16(op[2], op[3]), s16(op[4], op[5])];
  // Room 103 C7 repeats the rod test at +56, hiding F5 even after F4 set 847.
  if (session.mapId === 103 && chunkId === 7 && node.offset === 56 &&
      ids[0] === 848 && ids[1] === -1 && ids[2] === -1 &&
      applyRoP4Patch(session.patchPolicy, 'ROP4-B39', 'vm.roomCondition', { mapId: 103, from: 848, to: 847 })) {
    ids[0] = 847;
  }
  for (const id of ids) {
    if (id === -1) continue;
    if (session.switchEventBit4(id, node, chunkId) === 0) return false;
  }
  return true;
}

/** @param {any} session @param {any} _g @param {any} op @returns {any} */ function evalCondEndBit(session, _g, op) {
  // cond 5 endBit, case @0x8bc88: s8(GetEndBit(id)) > 0 (call @0x90458).
  const id = u8(op[0]);
  if (id > session.endingLayout.maxId) return false;
  return getSwitchEnd(session.profile, id, session.endingLayout) > 0;
}

/** @param {any} _s @param {any} g @param {any} op @returns {any} */ function evalCondKeywordSwitch(_s, g, op) {
  // cond 7 keywordSwitchEq, case @0x8bcdc: field via keywordField4;
  // pol 1|2 -> field !== 0, any other pol -> field === 0.
  const id = u8(op[0]);
  const pol = u8(op[1]);
  const field = keywordField4(g, id);
  if (pol === 1 || pol === 2) return field !== 0;
  return field === 0;
}

/** @param {any} session @param {any} g @param {any} op @param {any} node @param {any} chunkId @returns {any} */ function evalCondParamValue(session, g, op, node, chunkId) {
  // cond 8 checkParamValue, case @0x8bd18 tail-calls @0x909a4: mode 0 ->
  // mem < threshold, else mem >= threshold. Negative ids halt.
  const id = s8(op[0]);
  if (id < 0) {
    session.halt({
      message: `Game(rop4): cond 8 param id ${id} is negative (native floor-maps, unmodelled) at map ${session.mapId} chunk ${chunkId} offset ${node.offset}`,
      chunkId, offset: node.offset, opcode: 8,
    });
    return false;
  }
  const threshold = s8(op[1]);
  const mode = s8(op[2]);
  const mem = getParamValue4(g, id);
  if (mode === 0) return mem < threshold;
  return mem >= threshold;
}

/** @param {any} session @param {any} g @param {any} op @returns {any} */ function evalCondTimerRemain(session, g, op) {
  // cond 12 timerRemain, case @0x8bde0: armed timer required, else false;
  // mode 0 -> threshold > remain, else threshold <= remain.
  const t = g.insTimer4;
  if (!t || typeof t !== 'object' || !(t.accMs > 0)) return false;
  const remain = clk4.curRemain(session.clock4(), Number.isFinite(session.nowMs4) ? session.nowMs4 : 0);
  const threshold = u8(op[0]) * 1000;
  return u8(op[1]) === 0 ? threshold > remain : threshold <= remain;
}

/** @param {any} session @param {any} g @param {any} op @param {any} node @param {any} chunkId @returns {any} */ function evalCondSetEdgeMap(session, g, op, node, chunkId) {
  // cond 18 setEdgeMap, case @0x8bb88: store verbatim, always true;
  // slot > 3 halts. Every evaluation sets mapSetBack4 = (slot === 1).
  const slot = u8(op[0]);
  const eventId = u8(op[1]);
  if (slot > 3) {
    session.halt({
      message: `Game(rop4): cond 18 edge slot ${slot} outside 0..3 at map ${session.mapId} chunk ${chunkId} offset ${node.offset}`,
      chunkId, offset: node.offset, opcode: 18,
    });
    return false;
  }
  setEdgeMap(g, slot, eventId);
  g.mapSetBack4 = slot === 1 ? 1 : 0;
  session.effects.push({ type: 'edgeMap', mapId: session.mapId, chunkId, slot, eventId });
  return true;
}

/** @param {any} session @param {any} node @param {any} chunkId @returns {any} */ function evalCondUnsupported(session, node, chunkId) {
  const addr = node.code >= 0 && node.code < COND_CASE_ADDRS.length
    ? ` (native case @0x${COND_CASE_ADDRS[node.code].toString(16)})` : '';
  session.halt({
    message: `Game(rop4): unsupported condition code ${node.code}${addr} at map ${session.mapId} chunk ${chunkId} offset ${node.offset}`,
    chunkId, offset: node.offset, opcode: node.code,
  });
  return false;
}

const ROP4_COND_EVALUATORS = Object.freeze({
  0: evalCondBuyItem,
  1: evalCondCharSwitch,
  2: /** @param {any} _s @param {any} g @param {any} op @returns {any} */ (_s, g, op) => (g.cursorType & 0xff) === (op[0] & 0xff),
  3: evalCondDefaultSwTriple,
  4: /** @param {any} _s @param {any} g @returns {any} */ (_s, g) => g.contextFlag !== 0,
  5: evalCondEndBit,
  6: /** @param {any} _s @param {any} g @param {any} op @returns {any} */ (_s, g, op) => hasItem4(g, op[0] & 0xff),
  7: evalCondKeywordSwitch,
  8: evalCondParamValue,
  9: /** @param {any} _s @param {any} g @param {any} op @returns {any} */ (_s, g, op) => (op[0] & 0xff) === g.contextByte,
  10: /** @param {any} _s @param {any} g @param {any} op @returns {any} */ (_s, g, op) => getSwitchSelect4(g, (u8(op[1]) + (u8(op[0]) << 2)) | 0) === 1,
  11: /** @param {any} _s @param {any} g @param {any} op @returns {any} */ (_s, g, op) => getSwitchSitu4(g, op[0] & 0xff) === 1,
  12: evalCondTimerRemain,
  13: /** @param {any} _s @param {any} g @param {any} op @returns {any} */ (_s, g, op) => u8(op[0]) === s8(g.triggerType ?? 0),
  14: /** @param {any} _s @param {any} g @param {any} op @returns {any} */ (_s, g, op) => (g.cursorType & 0xff) === 1 && (op[0] & 0xff) === (g.useData[0] | 0),
  15: () => false,
  18: evalCondSetEdgeMap,
});

/** @param {any} v @param {any} label @returns {any} */ function checkpointU8(v, label) {
  if (!Number.isInteger(v) || v < 0 || v > 255) throw new RangeError(`importRoP4Checkpoint: ${label} must be a u8, got ${String(v)}`);
  return v;
}

/** @param {any} arr @param {any} label @param {any} maxLen @returns {any} */ function checkpointBytes(arr, label, maxLen = null) {
  if (!Array.isArray(arr)) throw new TypeError(`importRoP4Checkpoint: ${label} must be a byte array`);
  if (maxLen !== null && arr.length > maxLen) {
    throw new RangeError(`importRoP4Checkpoint: ${label} holds ${arr.length} bytes, past the ${maxLen}-byte record width`);
  }
  return arr.map(/** @param {any} v @returns {any} */ (v) => checkpointU8(v, label));
}

/** @param {any} session @param {any} data @returns {any} */ function assertCheckpointPreconditions(session, data) {
  session.throwIfBlocked();
  if (data === null || typeof data !== 'object' || data.kind !== 'room-checkpoint-rop4' || data.version !== 1) {
    throw new TypeError(`importRoP4Checkpoint: unsupported checkpoint ${data?.kind ?? 'missing'} v${data?.version ?? 'missing'}`);
  }
  if (session.wait !== null || session.funcQueue.length > 0) {
    throw new Error(`importRoP4Checkpoint: room busy (wait=${session.wait}, queued=${session.funcQueue.length})`);
  }
  if (session.pendingRequest !== null || session.pendingMapId !== null) {
    throw new Error('importRoP4Checkpoint: pending handoff or transition in flight');
  }
  if (!session.mapsById.has(data.mapId)) {
    throw new RangeError(`importRoP4Checkpoint: unknown map ${data.mapId}`);
  }
}

/** @param {any} g @param {any} data @returns {any} */ function importCheckpointCoreBanks(g, data) {
  g.eventBytes = checkpointBytes(data.eventBytes ?? [], 'eventBytes');
  g.situBytes4 = checkpointBytes(data.situBytes4 ?? [], 'situBytes4');
  g.situBBytes4 = checkpointBytes(data.situBBytes ?? [], 'situBBytes', 0x17);
  g.charBytes4 = checkpointBytes(data.charBytes4 ?? [], 'charBytes4');
  g.charMirrorBytes4 = checkpointBytes(data.charMirrorBytes4 ?? [], 'charMirrorBytes4');
  g.keywordBytes4 = checkpointBytes(data.keywordBytes4 ?? [], 'keywordBytes4', 0x33);
  g.profileBytes4 = checkpointBytes(data.profileBytes4 ?? [], 'profileBytes4', 0x17);
  if (!Array.isArray(data.paramBytes4) || data.paramBytes4.length !== ROP4_PARAM_CELL_COUNT) {
    throw new TypeError(`importRoP4Checkpoint: paramBytes4 must hold exactly ${ROP4_PARAM_CELL_COUNT} cells`);
  }
  g.paramBytes4 = data.paramBytes4.map(/** @param {any} v @returns {any} */ (v) => {
    if (!Number.isInteger(v) || v < -128 || v > 255) {
      throw new RangeError(`importRoP4Checkpoint: paramBytes4 cell must be an s8/u8 byte, got ${String(v)}`);
    }
    return v;
  });
  if (!Array.isArray(data.menuBytes) || data.menuBytes.length !== 4) {
    throw new TypeError('importRoP4Checkpoint: menuBytes must hold the 4-lane tail gd+0x1878..0x187B');
  }
  g.menuFlags4 = data.menuBytes.slice(0, 3).map(/** @param {any} v @returns {any} */ (v) => checkpointU8(v, 'menuBytes'));
  g.menuByte4 = checkpointU8(data.menuBytes[3], 'menuBytes[3]');
  g.saveByte4 = checkpointU8(data.saveByte4, 'saveByte4');
  g.showTitleBusy4 = checkpointU8(data.showTitleBusy4, 'showTitleBusy4');
}

/** @param {any} data @param {any} key @returns {any} */ function importCheckpointObjectMap(data, key) {
  if (!Array.isArray(data[key])) throw new TypeError(`importRoP4Checkpoint: ${key} must be an entry array`);
  return new Map(data[key].map(/** @param {any} ctx @returns {any} */ ([k, v]) => {
    if (typeof k !== 'string') throw new TypeError(`importRoP4Checkpoint: ${key} key must be a string`);
    return [k, checkpointU8(v, `${key}[${k}]`)];
  }));
}

/** @param {any} g @param {any} data @returns {any} */ function importCheckpointTailLanes(g, data) {
  if (data.passCharBytes4 === undefined) {
    g.passCharBytes4 = [];
  } else {
    if (!Array.isArray(data.passCharBytes4) || data.passCharBytes4.length !== 3) {
      throw new TypeError('importRoP4Checkpoint: passCharBytes4 must hold exactly the 3-byte record lane (+0x58..+0x5A)');
    }
    g.passCharBytes4 = data.passCharBytes4.map(/** @param {any} v @returns {any} */ (v) => checkpointU8(v, 'passCharBytes4'));
  }
  if (data.itemSlots === undefined) {
    g.itemSlots = [];
  } else {
    installItemBag4(g, data.itemSlots, 'itemSlots');
  }
  g.timeSwitches4 = [0, 1, 2, 3, 4].map(/** @param {any} i @returns {any} */ (i) => (Array.isArray(data.timeSwitches4) && data.timeSwitches4[i] === 1 ? 1 : 0));
  g.timelineSel4 = [0, 1].map(/** @param {any} i @returns {any} */ (i) => (Array.isArray(data.timelineSel4) ? checkpointU8(data.timelineSel4[i] ?? 0, 'timelineSel4') : 0));
  if (!Number.isInteger(data.timerLatch4)) throw new TypeError('importRoP4Checkpoint: timerLatch4 must be an integer');
  g.timerLatch4 = data.timerLatch4;
  for (const key of ['objSwitch4', 'objMotion4']) {
    g[key] = importCheckpointObjectMap(data, key);
  }
  if (!Array.isArray(data.passChar4) || data.passChar4.length !== ROP4_PASSCHAR_CELL_COUNT) {
    throw new TypeError(`importRoP4Checkpoint: passChar4 must hold exactly ${ROP4_PASSCHAR_CELL_COUNT} s16 cells`);
  }
  g.passChar4 = data.passChar4.map(/** @param {any} v @returns {any} */ (v) => {
    if (!Number.isInteger(v) || v < -32768 || v > 32767) {
      throw new RangeError(`importRoP4Checkpoint: passChar4 cell must be an s16, got ${String(v)}`);
    }
    return v;
  });
  g.eventCostume4 = Array.from({ length: 36 }, /** @param {any} _ @param {any} i @returns {any} */ (_, i) => (Array.isArray(data.eventCostume4) ? checkpointU8(data.eventCostume4[i] ?? 0, 'eventCostume4') : 0));
  g.opaqueDGameBytes = checkpointBytes(data.opaqueDGameBytes ?? [], 'opaqueDGame');
  g.opaqueCommonBytes = checkpointBytes(data.opaqueCommonBytes ?? [], 'opaqueCommon');
}

/* Thrown by RoP4GameSession.tickSkipping to end the frame once a pump parks a fresh wait. */
const TICK_SKIP_STOP4 = { skipFrameEnd: true };

const ROP4_EXTRA_WAITS = Object.freeze(['tone', 'hold', 'route', 'showTitle']);

/** @param {any} session @param {any} options @returns {any} */ function createRoP4Core(session, options) {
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
      createProfile,
      exportProfile: exportBaseProfile,
      canStartNewCycle,
      getSwitchEnd,
    },
    hooks: {
      /** @param {any} data @param {any} need @returns {any} */ onValidateWaitPayload(data, need) {
        if (data.wait === 'tone') {
          need(
            Number.isInteger(data.game?.toneLeft4)
            && Number.isInteger(data.game?.toneBusy4)
            && Number.isInteger(data.game?.toneMode4),
            'tone wait without tone cells',
          );
        } else if (data.wait === 'showTitle') {
          need(Number.isInteger(data.game?.showTitleBusy4), 'showTitle wait without title-busy cell');
        }
      },
    },
  });
}

/* Extracted tickFrame wait arms + minigameLaunchData families (strict
 * complexity zero-out): module-level handlers keep the class methods thin
 * while preserving the exact wait order / launch semantics. */

const TICK_FRAME_CONTINUE4 = Object.freeze({ tickFrameContinue: true });

/** @param {any} session @returns {any} */
function tickFrameBattleCheck4(session) {
  if (session.wait !== 'battleCheck') return TICK_FRAME_CONTINUE4;
  // MovieSkip latch 25 releases either way; the normal arm releases at 0.
  if (session.skipping && session.game.battleCheckHold4 !== 0) {
    session.game.battleCheckHold4 = 0;
    session.effects.push({ type: 'battleCheckFree', mapId: session.mapId, via: 'MovieSkip@0x869ec' });
  }
  if (session.game.battleCheckHold4 === 0) {
    session.wait = null;
    session.pump();
  }
  return session.snapshot();
}

/** @param {any} session @returns {any} */
function tickFramePendingGoto4(session) {
  if (session.rop4PendingGoto === null || session.rop4PendingGoto === undefined) return TICK_FRAME_CONTINUE4;
  while (session.funcQueue.length > 0) {
    const head = session.funcQueue[0];
    if (head.pc < head.instructions.length) break;
    session.funcQueue.shift();
  }
  if (session.funcQueue.length === 0 && (session.wait === null || session.wait === 'yield')) {
    const eventId = session.rop4PendingGoto;
    session.rop4PendingGoto = null;
    session.wait = null;
    session.dispatchDynamicEvent(255, eventId, { initNewTemp: true });
    return session.snapshot();
  }
  return TICK_FRAME_CONTINUE4;
}

/** @param {any} session @returns {any} */
function tickFrameShowTitle4(session) {
  if (session.wait !== 'showTitle') return TICK_FRAME_CONTINUE4;
  if (session.skipping) {
    session.freeShowTitle4();
    session.wait = null;
    return session.core.tick();
  }
  if ((session.game.showTitleBusy4 & 0xff) !== 0xff) return session.snapshot();
  session.wait = null;
  return session.core.tick();
}

/** @param {any} session @returns {any} */
function tickFrameSnapshot4(session) {
  return session.snapshot();
}

/** @param {any} session @returns {any} */
function tickFrameCutin4(session) {
  if (session.wait !== 'cutin') return TICK_FRAME_CONTINUE4;
  if (session.skipping) {
    session.effects.push({ type: 'cutinFree', mapId: session.mapId, opcode: 64, via: 'MovieSkip' });
    session.initTextBox4();
    session.cutin = null;
    session.wait = null;
    return session.core.tick();
  }
  return session.tickCutin();
}

/** @param {any} session @returns {any} */
function tickFrameTone4(session) {
  if (session.wait !== 'tone') return TICK_FRAME_CONTINUE4;
  if (session.skipping) {
    if (session.game.toneBusy4 !== 0) evt4.evtProcEvt4(session.game.evtFx4, true);
    session.wait = null;
    return session.core.tick();
  }
  return session.tickTone();
}

/** @param {any} session @returns {any} */
function tickFrameHold4(session) {
  if (session.wait !== 'hold') return TICK_FRAME_CONTINUE4;
  if (session.skipping) {
    session.wait = null;
    return session.core.tick();
  }
  return session.snapshot();
}

/** @param {any} session @returns {any} */
function tickFrameCredits4(session) {
  if (session.wait !== 'credits') return TICK_FRAME_CONTINUE4;
  if (session.skipping) {
    session.wait = null;
    return session.core.tick();
  }
  return session.snapshot();
}

/** @param {any} session @returns {any} */
function tickFrameScreen4(session) {
  if (session.wait !== 'screen') return TICK_FRAME_CONTINUE4;
  if (session.skipping) {
    if (session.game.toneBusy4 !== 0) evt4.evtProcEvt4(session.game.evtFx4, true);
    session.wait = null;
    return session.core.tick();
  }
  return session.tickScreen();
}

/** @param {any} session @returns {any} */
function tickFrameBattle4(session) {
  if (session.wait !== 'battle') return TICK_FRAME_CONTINUE4;
  if (session.skipping && (session.game.battleBusy4 & 0xff) <= 1) return session.skipBattle();
  return session.snapshot();
}

const TICK_FRAME_WAIT_HANDLERS4 = Object.freeze(Object.assign(Object.create(null), {
  showTitle: tickFrameShowTitle4,
  route: tickFrameSnapshot4,
  quicksave: tickFrameSnapshot4,
  episodebuy: tickFrameSnapshot4,
  cutin: tickFrameCutin4,
  minigame: tickFrameSnapshot4,
  qte: tickFrameSnapshot4,
  tone: tickFrameTone4,
  hold: tickFrameHold4,
  credits: tickFrameCredits4,
  screen: tickFrameScreen4,
  battle: tickFrameBattle4,
}));

/** @param {any} session @returns {any} */
function minigameBlockLaunch4(session) {
  return { row: [...ROP4_BLOCK_PATTERNS[session._randIn4(0, ROP4_BLOCK_PATTERNS.length - 1)]] };
}

/** @param {any} g @returns {any} */
function minigameMicroscopeVariant4(g) {
  if (getSwitchEvent(g, 800) !== 0) return 0;
  if (getSwitchEvent(g, 801) !== 0) return 1;
  if (getSwitchEvent(g, 802) !== 0) return 2;
  return 0;
}

/** @param {any} session @param {any} _prompt @returns {any} */
function minigameMicroscopeLaunch4(session, _prompt) {
  return { variant: minigameMicroscopeVariant4(session.game) };
}

/** @param {any} session @returns {any} */
function minigameDoorBlockLaunch4(session) {
  const pick = /** @param {any} n @returns {any} */ (n) => session._randIn4(0, n - 1);
  return { window: [0, 1, 2].map(() => ({ type: pick(3), orient: pick(2) })) };
}

/** @param {any} session @param {any} need @returns {any} */
function minigameSynchroLaunch4(session, need) {
  /** @type {any} */
  const answer = [];
  while (answer.length < need) {
    const d = session._randIn4(1, 9);
    if (answer.length > 0 && answer[answer.length - 1] === d) continue;
    answer.push(d);
  }
  return { answer };
}

/** @param {any} session @returns {any} */
function minigameSynchro12Launch4(session) {
  return minigameSynchroLaunch4(session, 12);
}

/** @param {any} session @returns {any} */
function minigameSynchro30Launch4(session) {
  return minigameSynchroLaunch4(session, 30);
}

/** @param {any} g @returns {any} */
function minigameKeypadAnswer4(g) {
  if (getSwitchEvent(g, 800) !== 0) return KEYPAD_SWITCH_ANSWERS[0];
  if (getSwitchEvent(g, 801) !== 0) return KEYPAD_SWITCH_ANSWERS[1];
  return KEYPAD_SWITCH_ANSWERS[2];
}

/** @param {any} session @param {any} _prompt @returns {any} */
function minigameKeypadLaunch4(session, _prompt) {
  return { answer: minigameKeypadAnswer4(session.game) };
}

const MINIGAME_LAUNCH_HANDLERS4 = Object.freeze(Object.assign(Object.create(null), {
  0: minigameBlockLaunch4,
  1: minigameBlockLaunch4,
  2: minigameMicroscopeLaunch4,
  3: minigameMicroscopeLaunch4,
  4: minigameDoorBlockLaunch4,
  5: minigameSynchro12Launch4,
  6: minigameSynchro30Launch4,
  7: /** @param {any} _session @param {any} _prompt @returns {any} */ (_session, _prompt) => ({ answer: 'TWOTEN' }),
  8: /** @param {any} _session @param {any} prompt @returns {any} */ (_session, prompt) => ({ answer: prompt }),
  9: minigameKeypadLaunch4,
  10: /** @param {any} _session @param {any} prompt @returns {any} */ (_session, prompt) => ({ password: prompt }),
}));

export class RoP4GameSession {
  /** @this {any} @param {any} options */ constructor(options = {}) {
    this.core = createRoP4Core(this, options);
    this.resetTransient();
    if (!this.gamePack || this.gamePack.id !== 4) {
      throw new TypeError('RoP4GameSession: requires the RoP4 pack (gamePack.id === 4)');
    }
    this.scriptGeometry = ROP4_GEOMETRY;
    this.patchPolicy = options.patchPolicy ?? options.policy ?? null;
    this.vibrate4 = typeof options.vibrate === 'function' ? options.vibrate : null;
    this.endingLayout = { ...ROP4_ENDING_LAYOUT };
    this.profile = createProfile({}, this.endingLayout);
    extendRoP4State(this.game);
    this.game.heroChar = 0;
    this.game.useDataChar = 0;
    this.rop4RoomId = null;
    this.route = null;
    this.rop4PendingGoto = null;
    // In-game stopwatch timer (op44/45/46 family, `GameData::TimerOn @0x92964`
    // / `DrawTimer @0x92214`). `nowMs4` is the host-injected wall clock (the
    // `currentTime @0x97f68` equivalent) — NEVER read here (`Date.now()` is
    // never called in the VM); null until the host threads a clock into
    // `tick(nowMs)`. `timerShow4` mirrors the native show byte [gd+0x18b9]
    // (`@0x9228c`); the native save-persists it (strb @0x8ea80), the port's
    // lane is run-state only (disclosed gap) — `baseMs` carries the arm stamp
    // instead (see timer4.js).
    this.nowMs4 = null;
    this.timerShow4 = 0;
    // [rop4-parity-saves] host hold: set while a host overlay (system menu,
    // inventory, notebook, quicksave popup ...) owns the frame — natively those
    // frames pause the timers (`GameFrame::SelectMenu` `@0x972ec/@0x972f8`,
    // `Inventory::Init` `@0xa3880/@0xa388c`, `QuickSave::Init` `@0xc6124`).
    this.timerHold4 = false;
    // [P4-C05] Set by `finishMiniGameTimerPause4` (a FinishMiniGame taken INSIDE the current tick: the pump's `hostProcess`
    // hook, or a DrawTimer arm) and cleared by `tick`. That frame's closing gate applies pauses only: natively the clocks
    // resume in the NEXT frame's state-3 GameFrame::Process (`AllTimerPause(0) @0x96850`), never in the commit frame.
    this.finishPauseInFrame4 = false;
    this.playClockStarted4 = false;
    // Host opt-in: park op42 at the QuickSave frame (`wait === 'quicksave'`)
    // instead of the one-frame yield (the VM-only harnesses keep the yield).
    this.hostQuickSave4 = false;
    this.quickSave4 = null;
    // Opt-in presenter for SetEpBuyPop @0x89224. VM-only parity fixtures keep
    // their recorded one-frame yield; the browser holds the native busy byte.
    this.hostEpisodeBuy4 = false;
    this.epBuy4 = null;
    this.epBuyPart4 = 0;
    // [P4-C08] EventMgr +0xb8, the title-return flag: op39 stores 1 (`strb r3,[r4,#0xb8]` @0x8b6dc, all 98 corpus sites).
    // Readers: the end-of-script tail of TickEvent (`ldrb @0x89480` -> ChangeFrame(1, 0) @0x895e8-0x895f0, see postDrain)
    // and CurScrCheck @0x88e64 (the camera-stop callback). Cleared ONLY by the EventMgr constructors (@0x8c024 / @0x8c500)
    // and every scene load (InitValue @0x8737c). Run-state: no save lane holds it.
    this.titleFlag4 = 0;
    // [P4-C10] EventMgr +0x328, the caption-plate flag: op77 stores 1 (`strb r3,[r4,#0x328]` @0x8b370), op76 stores 0
    // (`strb r5,[r4,#0x328]` @0x8b3a0) and the EventMgr constructors zero it (@0x8c15c / @0x8c638); no other code writes it
    // (InitTextBox @0x8579c does not), so only op76 clears it. Its readers are the text machine's (textbox4.js `f328`: SetTextBox's wrap
    // @0x8066c, SetCurLineLength's whole page @0x84978, KeyPressedInTextBox's swallow @0x858dc). No shipped chunk opens another box
    // while it is set (every op77 is closed by an op76 of its own chunk, only ops 16 / 77 / 91 / 97 between: the census in
    // tests/rop4-parity-vm.test.js), so the event frame's boxes never read it.
    this.f328_4 = 0;
    // [P4-C10] The op77 caption plate: the EventMgr text box `SetTextBox(token0, 2)` that op77 raises and EventMgr::PostRender ->
    // DrawText (@0x8a674-0x8a688) draws every frame while it is up, `{ textId, hex, mapId }`; null once an InitTextBox ran
    // (`initTextBox4`) or another display op replaced the box (`showText4`). boot.js paints it.
    this.plate4 = null;
    // [P4-G01] The live op75 icon bank (`SetIconImg @0x8024c`: at most 3 entries
    // `{child, x, y}` while the count cell +0x7b2 is <= 2; `FreeIconImg` on
    // RemoveUI(0x4e) zeroes it). boot.js paints this bank (falling back to the
    // effect queue for synthetic harnesses); it is cleared on dialogue advance,
    // scene load and transient reset so icons never linger across dialogues.
    this.icons75 = [];
    this.cutin = null;
    this.minigame = null;
    this.qte = null;
    this.qtePendingProc4 = false;
    // Live gameover-overlay counters mirroring the EventMgr cells op26 arms
    // (`+0x143` column := 0 `@0x80fa8`, `+0x184` frame := 0 `@0x809e0`,
    // `+0x141` busy := 0 `@0x809e4`): transient, never save data. Null
    // outside the op26 hold; `resolveGameOver` models the FreeGameOver
    // release (`+0x141 := 0xFF @0x809b8`, column cleared `@0x809bc`).
    this.gameoverHold = null;
    // [P4-C27] op81's title card, run-state like `cutin` (never save data): the EventMgr cells LoadShowTitle @0x81058 arms besides the
    // busy byte `game.showTitleBusy4` (+0x18c): action +0x18d, frame +0x1d0, motion +0x18e and the room row `[_cGVar+4]` it names.
    // `showTitleDraw4` is the Draw of the CURRENT frame ({ action, frame, motion, entry, text }: set by drawShowTitle4 at the end of a
    // tick, null when the frame drew no card); boot.js paints it.
    this.showTitle4 = null;
    this.showTitleDraw4 = null;
    // [P4-C29] the event sprites of ops 20 / 21 (LoadEvtSpr @0x81100), op19 (ChangeMotEvtSpr @0x7de24) and op18 (FreeAllSpr @0x80d10),
    // run-state like `cutin` (never save data). `evtSprDraw4` is the CURRENT frame's DrawEffSprite (@0x837d4) record (drawEffSprite4,
    // run by `tick`; null when the frame drew none): boot.js / the event frame paint it. `battleText4` is EventMgr +0x319, DrawEffSprite's
    // gate (@0x8aadc-@0x8aae4): 1 from op58's SetTextBox_BattleTwo (@0x89c38) until SetSelect of ops 104 / 105 (@0x8754c), ReleaseBattle
    // (@0x80ca8: BattleEnd, InitTemp) or InitValue (@0x87394).
    this.evtSpr4 = createEvtSpr4();
    this.evtSprDraw4 = null;
    this.battleText4 = 0;
  }

  /* Track the scene the current bank renders; ensure pack banks exist. */
  /** @this {any} @param {any} mapId @returns {any} */ enterMap(mapId) {
    extendRoP4State(this.game);
    // every scene load (Scene::LoadScene @0xab4bc) builds fresh Objects, Particles included (Particle::CreateFrom @0xc1768): the host
    // rebuilds its particle layer whenever this serial moves, even for a reload of the scene already on screen
    this.mapLoads4 = ((this.mapLoads4 | 0) + 1) | 0;
    this.rop4RoomId = mapId;
    if (Array.isArray(this.icons75)) this.icons75.length = 0; // [P4-G01] icons never cross a scene load
    // op119's situ-B selector = the CURRENT scene's A-band map file id
    // (`Map::GetMapFileIdx @0xa70d8` reads `[gctx+0x94]+0xa` — the map-record
    // byte 3 the boot stage carries as `map.mapFile`, boot.js:639).
    // `SetEachSituSwitch @0x93578` then writes the per-map bit of
    // gd+0x376 the same way `GameData::CheckSituSwOn @0x935d4` (tail-called
    // by `Scene::ObjectAutoSet @0xa7c0c`) reads it back. Maps without a
    // staged id (synthetic banks) keep the previous cell (default 0).
    const mf = this.mapsById.get(mapId)?.mapFile;
    if (Number.isInteger(mf) && mf >= 0 && mf <= 0xff) this.game.situSelect4 = mf;
    // [p4-H10] V2-A4: `Scene::ObjectAutoSet @0xa7ba0` runs at every scene load
    // (`bl @0xa7ba0 @0xab570` in `Scene::LoadScene`) and tail-calls
    // `GameData::CheckSituSwOn @0x935d4` → `GetEachSituSwitch(gd+0x376,
    // GetMapFileIdx() @0xa70d8) @0x90aa8` → `b GameFrame::SetSituDraw @0x93e1c`.
    // In-port the map-file index is `situSelect4` (set above), so the situ-B
    // bit at that index enables the situation balloon (GameFrame component 4).
    this.game.situDrawOn4 = checkSituSwOn4(this.game);
    this.effects.push({
      type: 'situDraw', mapId, on: this.game.situDrawOn4,
      via: 'ObjectAutoSet @0xa7ba0 -> CheckSituSwOn @0x935d4 -> SetSituDraw @0x93e1c',
    });
    // `Scene::InitVar @0xa7a04` camera resets (map load): +0xf4/+0xcc := 0,
    // +0xe8 := -1, +0xd3 (fade dark)/+0xc2 (COVERED)/+0xd4 (tone
    // active)/+0xc6 (cursor busy) := 0 — the covered flag never leaks
    // across a map (the pack-1 `camera+0x4c` / pack-2 `Map_initVar +0x76`
    // precedent, pack-4 words `strb r3,[r2,#0xc2] @0xa7b2c` +
    // `strb r3,[r2,#0xc6] @0xa7b34`). state/effOn/count intentionally
    // SURVIVE (InitVar writes none of them).
    const fx = this.game.cameraFx4;
    if (fx && typeof fx === 'object') {
      fx.covered = 0;
      fx.cursorBusy = 0;
      fx.fadeDark = 0;
      fx.toneActive = 0;
      fx.mapDelete = 0;
      fx.fire = 0;
      fx.fadePct = 0xff;
      // `Scene::InitVar @0xa7a04` camera geometry (frame 400-0x28 wide, the photo
      // centred or scrolling): the room photo's size comes from the scene header's
      // background id (`LoadMapImage @0xaac30`, size table src/resources/rop4/bgdims.js).
      const bg = this.mapsById.get(mapId)?.bg;
      if (Number.isInteger(bg)) {
        const dims = rop4BgDims(bg);
        cam4.initCameraVar4(fx, { lcdW: 400, lcdH: 240, imgW: dims.w, imgH: dims.h });
        // `GameFrame::ChangeLoadRes @0x96964-0x9696c`: `Scene::LoadScene` (InitVar, above) THEN
        // `Cursor::InitValue @0x5f02c` (centre, gate cells, the busy byte [+0x23] := 0). The VM owns the
        // cursor block the scripted moves (ops 9..12) run on; a host world cursor adopts it through
        // `session.cursorSession4` (blk / env / world.map()).
        this.cursorMap4 = { imgW: dims.w, imgH: dims.h };
        if (this.cursorSession4?.blk) {
          cursorInitValue4(this.cursorSession4.blk, fx, this.cursorSession4.env);
        } else {
          this.cursorBlk4 = createCursorBlock4();
          cursorInitValue4(this.cursorBlk4, fx, this.cursorEnv4());
        }
      } else {
        this.cursorBlk4 = null;
        this.cursorMap4 = null;
      }
      fx.mapReverse = 0;
    }
    this.game.grayScale4 = 0;
    this.qtePendingProc4 = false;
    // [p4-room] `Scene::LoadScene @0xab4bc` -> `Scene::ObjectAutoSet @0xa7ba0`: the colAni /
    // ncolAni object records (show + motion from the GameData bit arrays at `mapFile *
    // stride + index`), kept live for the op50/54 writers and the room paint.
    this.objects4 = this.buildObjects4(mapId);
    // The scene-init bulk clear (`mov r5,#0 @0x8bfc8`-extent writes the
    // event-manager transient cells): the battle-check hold byte +0xf7 and
    // op22's camera-busy +0x7ba go back to 0 with the rest of them.
    this.game.battleCheckHold4 = 0;
    this.game.cam22Busy4 = 0;
    this.epBuy4 = null;
    // [P4-C08] `Scene::LoadScene @0xab568 -> EventMgr::SetEventData @0x8a448 -> InitValue`: `strb 0,[ev+0xb8]` @0x8737c, before
    // the destination's entry script runs (super.enterMap pumps it). A port-side reload also drops a pending title request.
    this.titleFlag4 = 0;
    if (this.pendingRequest?.type === 'titleReturn') this.pendingRequest = null;
    // [P4-C10] the same InitValue @0x87350 calls InitTextBox (`bl @0x8579c` @0x873cc): a plate never survives a scene load
    this.initTextBox4();
    // [p4-vm] `GameFrame::ChangeLoadRes @0x96944` (every scene load: `bl
    // Scene::LoadScene @0x96964`, `Cursor::InitValue @0x5f02c`, `GameFrame::
    // InitValue @0x968c8`, then the tail `b GameData::InitUseData @0x9371c`
    // @0x96980; `LoadGameRes @0x96b54` runs the same call at @0x96c10): the
    // use-item cell `[gd+0x1852] := -1` (`strh @0x93780`), `[gd+0x1854] :=
    // 0xff`, the use-char/context byte `[gd+0x1855] := [gd+0]` (= the hero
    // char, `strb ip,[r4,r2] @0x9377c`), and — when an item was armed
    // (`cmp [gd+0x1852],#0; blt @0x93758` @0x93730-0x93740) —
    // `Cursor::SetItemCursor(-1,-1) @0x93754`, which drops the item cursor.
    // The old port kept the armed item and the use-char across room changes.
    // `Cursor::InitValue @0x5f02c` (@0x96968, BEFORE InitUseData) ends in
    // `SetCursorMot(0,0,0) @0x5f09c` whose `strb r1,[r0,#0x14] @0x5e258`
    // stores the cursor type := 0 UNCONDITIONALLY (hand cursor), so the
    // guarded `SetItemCursor` arm below it is moot: every scene load leaves
    // type 0 (real Cursor::InitValue under unicorn, rop4-vm-cpu.py ops2).
    this.game.cursorType = 0;
    deselectItem4(this.game); // `[gd+0x1852] := -1` @0x93780, `[gd+0x1855] := [gd]` @0x9377c
    // `Scene::LoadScene @0xab4bc` -> `EventMgr::SetEventData @0x8a434` -> `EventMgr::InitValue @0x87350`:
    // the pTone / sTone `on` bytes (`strb [+0x75c]` @0x87388, `strb [+0x769]` @0x8738c) clear at every scene
    // load; the mosaic block (+0x774), its state (+0x768) and the tone alphas are NOT touched.
    this.game.evtFx4.w8(evt4.EVTFX4.P_ON, 0);
    this.game.evtFx4.w8(evt4.EVTFX4.S_ON, 0);
    // [P4-C29] `Scene::FreeScene` -> `EventMgr::ReleaseRes @0x81c98` -> FreeAllSpr (@0x81cb8; `bl` @0xaaa48) frees the old scene's event
    // sprites; then SetEventData's InitValue zeroes the count (`strb [+0x860]` @0x87380) and the battle-text byte (`strb [+0x319]` @0x87394)
    this.freeAllSpr4();
    if (this.evtSpr4) this.evtSpr4.count = 0;
    this.battleText4 = 0;
    return this.core.enterMap(mapId);
  }

  /* The object runtime for `mapId` (null for synthetic banks without object tables). The
   *  GameData read arrays are the absolute-bit banks `objSwitch4` / `objMotion4`. */
  /** @this {any} @param {any} mapId @returns {any} */ buildObjects4(mapId) {
    const map = this.mapsById.get(mapId);
    const tables = map?.objects;
    if (!tables || !Number.isInteger(map.mapFile)) return null;
    const g = this.game;
    const mf = map.mapFile;
    // ObjectAutoSet @0xa7ba0: `[cGVar+0xf] != 0` skips every loader; the SetColAniObjIdx family
    // also stop at `mapFile > 0xb4` (@0x9349c / @0x933a4)
    const on = (g.contextFlag | 0) === 0 && mf <= 0xb4;
    return createObjects4({
      colAni: tables.colAni, ncolAni: tables.ncolAni, counts: tables.counts,
      bits: on ? objectBitsFor4(g, mf) : /** @type {any} */ (null),
    });
  }

  /* `Objects::SetEvtDoorState @0xbc078` / `SetEvtDoorExist @0xbbf8c`: every door of the current
   *  map with event id `id` gets `value` in the persistence bank at `mapFile * 10 + doorIndex`
   *  (lane 0x14b6 state / 0x1598 exist; guard `<= 0x707`). */
  /** @this {any} @param {any} ctx @returns {any} */ writeDoorBits4({ op, operands, id, value, base, label, via }) {
    const map = this.mapsById.get(this.mapId);
    let matched;
    if (map?.objects) {
      matched = applyDoorBit4(this.game, map.objects, map.mapFile ?? 0, base, id, value).length;
    } else { // synthetic banks: operand keyed
      matched = 1;
      if (objLaneOpen4(ROP4_OBJ_SWITCH_LANES, base, id)) setObjSwitch4(this.game, base, id, value);
    }
    this.effects.push({
      type: 'objScript', mapId: this.mapId, opcode: op, operands,
      kind: 4, id, [label]: value, matched, ...(matched === 0 ? { skipped: true } : {}), via,
    });
  }

  /* `GetEventObjectIndex @0xbb68c` over the CURRENT map's tables (-1: no such object). */
  /** @this {any} @param {any} kind @param {any} evt @returns {any} */ objectIndexOf4(kind, evt) {
    const tables = this.mapsById.get(this.mapId)?.objects;
    return tables ? objectIndex4(tables, kind, evt) : -1;
  }

  /** @this {any} @param {any} map @param {any} funcId @returns {any} */ decodeFunction(map, funcId) {
    const chunk = findById(map?.functions?.chunks, funcId);
    if (chunk === undefined) {
      this.halt({ message: `Game(rop4): missing function chunk ${funcId} for map ${map.id}`, mapId: map.id, chunkId: funcId });
      return [];
    }
    // Interpreter::doEvent @0x9fc94: the queued token is a copy of the bank's member token (pos 0..end, @0x9fc4c) and
    // Scripts::getToken @0x9fa74 returns NULL for an empty chunk (start == end), leaving the copy as it was, so a queued EMPTY
    // function chunk runs the WHOLE function bank (every chunk's bytes from byte 0): only the developer minigame-test scene 64
    // (function chunks 2 and 3) has one.
    const hex = chunk.hex === '' ? map.functions.chunks.map(/** @param {any} item @returns {any} */ (item) => item.hex).join('') : chunk.hex;
    try {
      return decodeFunctionChunk(hexToBytes(hex), { mapId: map.id, chunkId: funcId }, /** @type {any} */ (ROP4_GEOMETRY));
    } catch (error) {
      this.halt({
        message: `Game(rop4): function decode failed for map ${map.id} chunk ${funcId}: ${(/** @type {any} */ (error)).message}`,
        mapId: map.id, chunkId: funcId,
        offset: (/** @type {any} */ (error))?.byteOffset ?? null, opcode: (/** @type {any} */ (error))?.opcode ?? null, cause: error,
      });
    }
    return [];
  }

  // ---- condition stream (RoP4 signed-ff model + 19-code predicates) ----

  /* Evaluate one RoP4 condition chunk and append enqueued functions. */
  /** @this {any} @param {any} map @param {any} chunk @param {any} chunkId @returns {any} */ evaluateAndQueue(map, chunk, chunkId) {
    let nodes;
    try {
      const bytes = hexToBytes(chunk.hex);
      const functionCount = map.functions.chunks.length;
      nodes = parseRoP4ConditionChunk(
        bytes,
        functionCount,
        { mapId: map.id, chunkId, policy: this.patchPolicy ?? getActiveRoP4PatchPolicy() },
        ROP4_GEOMETRY,
      );
    } catch (error) {
      this.halt({
        message: `Game(rop4): condition decode failed for map ${map.id} chunk ${chunkId}: ${(/** @type {any} */ (error)).message}`,
        mapId: map.id, chunkId,
        offset: (/** @type {any} */ (error))?.byteOffset ?? null, opcode: (/** @type {any} */ (error))?.opcode ?? null, cause: error,
      });
    }
    /** @type {any} */ const refs = [];
    this.evalList(nodes, refs, chunkId);
    const appended = [];
    for (const ref of refs) {
      appended.push({ id: ref.id, pc: 0, instructions: this.decodeFunction(map, ref.id) });
    }
    this.funcQueue.push(...appended);
    return appended;
  }

  /*
   * RoP4 condition predicates (code = 254 - byte, 0..18; dispatch
   * `EventMgr::onCondition @0x8ba6c`, `cmp r1,#0x12 @0x8ba84` + `addls
   * @0x8ba88`, table @0x8ba90). Implemented codes cite their case body;
   * codes 16/17 halt (fail closed, case address named): zero corpus sites,
   * always-true map-reload effects `@0xaab80/@0xaabf8` via `@0xaaa90`
   * (presentation only). Codes 12 (timerRemain) and 13 (eventTrigger) are
   * implemented and replayed against the real onCondition (condfuzz vectors).
   * Code 1 (charSwitchEq @0x8bc04) is implemented despite zero sites: it
   * is op110's read-back path, covered synthetically in rop4-switch.test.js.
   */
  /** @this {any} @param {any} node @param {any} chunkId @returns {any} */ evaluateCondition(node, chunkId) {
    const op = Array.from(node.operands);
    const fn = Object.hasOwn(ROP4_COND_EVALUATORS, node.code) ? (/** @type {any} */ (ROP4_COND_EVALUATORS))[node.code] : null;
    if (!fn) return evalCondUnsupported(this, node, chunkId);
    return fn(this, this.game, op, node, chunkId);
  }

  /*
   * `GameData::GetSwitchEvent(id) @0x90428` = `add r1,r0,#0x5d; b GetBitSwitch @0x8fefc`, with NO
   * bounds check (only the writer `SetSwitchEvent @0x90434` drops ids > 0x513, `bxgt lr @0x90444`):
   * bit `id & 7` (LSB first, `asr r0,r0,r3 @0x8ff20`) of the RAW GameData byte `gd + 0x5d + (id >> 3)`
   * (`ldrb r0,[r1,r0,asr #3] @0x8ff10`). On the port's lanes:
   *  - ids 0..1303 = gd+0x5d..0xff, the event bank (`eventBytes`, ROP4_EVENT_BANK_BYTES); 1300..1303
   *    are the high nibble of its last byte, which no writer reaches (always 0 in play);
   *  - ids 1304..1391 = gd+0x100..0x10a, the profile ENDING bank (`GetSwitchEnd @0x90458`, 2-bit fields
   *    MSB first `@0x8fe70`): raw bit `id - 1304` of `profile.endings`. The shipped id 1310 (banks
   *    467/469 C0, maps 295/297) is byte 0 bit 6 = the LOW bit of ending 0's field: 1 at field 1 (op111
   *    `SetSwitchEndOn @0x93020`, a new ending) or 3, 0 at field 0 or 2 (ColEnd @0xd4c74 / CollectDetail
   *    @0x53964 mark an opened ending 2). NOT `getSwitchEnd(...) > 0`.
   *  - anything else: ids >= 1392 read the keyword bank gd+0x10b and beyond; negative ids other than -1
   *    truncate toward zero (-2..-7 read gd+0x5d with an out-of-range shift, multiples of -8 read bit 0
   *    of bytes below gd+0x5d). Unmodelled and with no shipped site (corpus max 1310): halt instead of
   *    inventing a neighbour value.
   * Pinned against the real onCondition / DoEvent in tests/rop4-parity-vm.test.js (cond 3 alias tests).
   */
  /** @this {any} @param {any} id @param {any} node @param {any} chunkId @returns {any} */ switchEventBit4(id, node, chunkId) {
    const eventBits = ROP4_EVENT_BANK_BYTES * 8;
    if (id >= 0 && id < eventBits) return getSwitchEvent(this.game, id);
    const bit = id - eventBits;
    if (bit >= 0 && bit < this.endingLayout.bankBytes * 8) {
      if (id > ROP4_EVENT_SWITCH_GUARD && applyRoP4Patch(this.patchPolicy, 'ROP4-B08', 'vm.switchEventOob', { id, mapId: this.mapId, chunkId })) {
        return 0;
      }
      return ((this.profile.endings[bit >> 3] ?? 0) >>> (bit & 7)) & 1;
    }
    this.halt({
      message: `Game(rop4): cond 3 event id ${id} is outside the event + ending banks (ids 0..1391 = gd+0x5d..0x10a; native GetBitSwitch reads neighbouring GameData or truncates a negative id toward zero, unmodelled) at map ${this.mapId} chunk ${chunkId} offset ${node.offset}`,
      chunkId, offset: node.offset, opcode: 3,
    });
    return 0;
  }

  // ---- function stream (121-opcode route table; 104 run, rest fail closed) ----

  /*
   * RoP4 dialogue display (SetTextScript @0x89ec8 family, case @0x8b04c).
   * The string id operand is per-op (cited at each call site); the bytes are
   * the scene-local bank's NUL-terminated CP949 entry fetched through
   * `Interpreter::Strings::getString @0xa00c8` (id in r1) — read here via the
   * shared `mapString` seam, which halts on an out-of-range id instead of
   * showing a neighbouring string.
   *
   * Wait model (derived from the RoP4 guest, not ported): every displaying
   * op yields the skip flag (`ldrb r5,[evmgr+#0x7c5] @0x8b064`) and its
   * TickMovie case (55-58 -> @0x86e88/@0x86f20, 61/63/66/67/69/71-74/78 ->
   * @0x86f20/@0x86fc4) funnels to the BUSY terminus (@0x86e10/@0x86dd0,
   * return 1 = stay parked) until the UI-side idle release (@0x86d30). No
   * case carries a frame-count auto-release (unlike op16/65's @0x87104
   * counter or op64's @0x86da4 counter), and no VM-visible page budget
   * exists — paging, if any, lives inside TickTextBox @0x84a50 / IsTalkState
   * @0x7e6c4 UI state. The port parks the shared `dialogue` wait (tick stays
   * parked, `advanceDialogue()` releases — never auto-advances). While
   * skipping, SetTextScript discards the text inline (`ldrb/bne @0x89f20 ->
   * @0x8a008`) so the port records the effect and keeps pumping.
   */
  /** @this {any} @param {any} op @param {any} operands @param {any} textId @param {any} mode @param {any} diag @returns {any} */ showText4(op, operands, textId, mode, diag) {
    const rawText = this.mapString(textId, diag);
    const map = this.mapsById.get(this.mapId);
    const bankEntry = findById(map?.strings?.entries, textId);
    if (this.skipping) {
      this.dialogue = null;
      if (Array.isArray(this.icons75)) this.icons75.length = 0; // [P4-G01] a discarded (skipped) box shows no icons
      this.effects.push({ type: 'dialogue', mapId: this.mapId, opcode: op, operands, textId, mode, via: 'skip' });
      return 1;
    }
    // [P4-C10] the display ops write the one EventMgr text box (SetTextBox: `str r0,[r4,#0x330]` @0x8060c, the id `strh` @0x80630):
    // an op77 plate still up is replaced, never drawn beside the new box (no shipped chunk shows a box inside a plate window)
    this.plate4 = null;
    this.dialogue = { rawText, profileId: null, mode, side: 'none', textId, face: null };
    this.effects.push({
      type: 'dialogue', mapId: this.mapId, opcode: op, operands, textId, mode, rawText,
      hex: bankEntry?.hex ?? null,
    });
    this.wait = 'dialogue';
    return 0;
  }

  /*
   * Per-family launch data for op34 (`MiniGame::Initialize @0xb26d0`
   * needs per-slot material the script does not carry; the census pins
   * each source). Device-random sources stay random here (`Math.random`,
   * the `UM_Rand @0xd286c` analogue — nondeterminism disclosed, never
   * asserted): block rows deal from the embedded 90-byte pattern table
   * (`@0xe6c88`), DoorBlock windows roll 3x{type 0..2, orient 0..1},
   * Synchro answers roll adjacent-different digits 1..9 (12 for cap-3,
   * 30 for cap-5+record — the 3+4+5 / 3+4+5+6+7 round lengths plus
   * slack). Script/bank-determined sources are exact: MicroScope variant
   * from the event 800/801/802 chain (first set wins, else 0), KeyPad-7
   * `TWOTEN`, KeyPad-8 the string operand verbatim, KeyPad-9 the
   * 800/801-selected fixed answer (`KEYPAD_SWITCH_ANSWERS`), Lock-10 the
   * string operand as the password (shape-checked by the host
   * constructor — a bad site halts at the op34 call site).
   */
  /** @this {any} @param {any} gameIdx @param {any} prompt @returns {any} */ minigameLaunchData(gameIdx, prompt) {
    const fn = Number.isInteger(gameIdx) && Object.hasOwn(MINIGAME_LAUNCH_HANDLERS4, gameIdx)
      ? MINIGAME_LAUNCH_HANDLERS4[gameIdx]
      : null;
    if (!fn) return {};
    return fn(this, prompt);
  }

  /*
   * RoP4 choice box (SetSelect @0x874e4, case @0x8b420: StopSkip @0x7e72c
   * first, then the select build, yield the skip flag after).
   *
   * Width arithmetic (`cmp r7,#1 @0x8751c` + `movls sl,#4 @0x87520` prefix
   * iff op is 0x6a/0x6b; `mov r1,#2 @0x87548` otherwise; `sb` = 3 iff op is
   * 0x68/0x6a (`moveq sb,#2/movne sb,#3 @0x87514/18`); `add r1,r1,sb @0x87564`
   * into the single GetFuncByteToken @0x874a4 @0x87570):
   * - 104 (0x68), N=5: [timer, opt0, opt1, opt2, base] — 3 bars, no question.
   * - 105 (0x69), N=4: [timer, opt0, opt1, base] — 2 bars, no question.
   * - 106 (0x6a), N=7: [timer, stimMode, question, opt0, opt1, opt2, base] —
   *   3 bars plus a SetTextBox(question, 0) body (`bls @0x876d8 @0x875bc`
   *   block: STimerOn-with-flag @0x876f0, SetTextBox(token[2], 0) @0x87724).
   * - 107 (0x6b), N=6: [timer, stimMode, question, opt0, opt1, base] —
   *   2 bars plus the question body.
   *
   * Bar count is `sb` (SetSelMenu @0xab6d4 maxsel; cursor `< sb` per
   * SetCurSel @0xab6fc; DrawSelect @0x85f54 draws `sb` bars): 3 for 104/106,
   * 2 for 105/107. Corpus-confirmed: no cond-10 test ever addresses slot
   * `sb` (k=3 for 104/106 groups, k=2 for 105/107 groups — zero sites).
   *
   * There are NO per-option trailing switch ids (unlike RoP2's select):
   * the single trailing byte is the switch GROUP BASE. Open clears
   * (MakeSelectedData @0x90a2c: `((base<<2)&0xff)+k`, k=0..3, 1 -> 2;
   * the open base reads token[2+r3] with the sl-adjusted index @0x87574-84,
   * which is token[last] on all four paths); answer k latches
   * `(base<<2)+k := 1` (SetSelectOkKey @0x85990: token[base+MaxSel] with
   * base 1 (104/105) / 3 (106/107) @0x859c0, plus GetCurSel @0xab740, write
   * via SetSelectSwitch @0x90a04); cond 10 tests `(base<<2)+k == 1`
   * (@0x8bd78-8a8, `cmp #0x1000000` after `lsl #0x18`). Corpus proof:
   * 38/38 tested groups equal 4×their site's last byte (the one orphan,
   * scene 7 C11 group 54, has no writer and reads false).
   *
   * Timer is byte 0, UNSIGNED seconds, 0 = untimed (popup+0x18 := 0xFFFF,
   * STimer ms := -1000 @0x8759c-ac; else seconds and seconds×1000). Corpus
   * domain is {0, 10, 20} — RoP2's signed/128..255 untimed rule is NOT
   * ported. The countdown belongs to the choice box, not to this park
   * (src/game/rop4/select4.js on the event frame): SetSelect pauses the
   * clock (STimerPause(1) @0x875d4 / @0x876fc), the first highlighted bar
   * starts it (DrawSelect @0x85f9c-@0x85fb4), and when it runs out the box
   * answers the highlighted bar (DrawSTimer @0x85b10-@0x85b28 ->
   * SetSelectOkKey @0x85f10); an untouched box never runs out. That answer
   * reaches the VM like a tap (commitSelect4, then releaseSelect4 at
   * CloseEvtPopup): TickMovie case 104-107 @0x86f68 holds while
   * IsSelectPopup @0x7e914, so ticks alone never release the park.
   *
   * Native tails differ cosmetically (final jump table @0x87628: 104/105 ->
   * UI_SetComponentSingle @0x49584, 106/107 -> UI_SetComponentActivated
   * @0x493c8, component 15/16/17/18 by the [0x741] mode byte) — UI ids,
   * not option counts; the port parks the shared `select` wait on all four.
   * Like every selecting op, StopSkip clears fast-forward and the box parks
   * even while skipping (no SetTextScript-style skip discard).
   */
  /** @this {any} @param {any} entry @param {any} ins @param {any} op @param {any} operands @returns {any} */ runSelect4(entry, ins, op, operands) {
    const diag = { chunkId: entry.id, offset: ins.offset, opcode: op };
    // [P4-C29] SetSelect @0x874e4: (op - 0x6a) & 0xffff > 1 (ops 104 / 105) -> +0x31a := 1, +0x319 := 0 (@0x8753c-@0x8754c)
    if (op === 104 || op === 105) this.battleText4 = 0;
    const withText = op === 106 || op === 107;
    const optionCount = (op === 104 || op === 106) ? 3 : 2;
    const base = withText ? 3 : 1;
    const last = operands.length - 1;
    const timerSec = u8(operands[0]);
    const groupBase = u8(operands[last]);
    const map = this.mapsById.get(this.mapId);
    const bankEntry = /** @param {any} id @returns {any} */ (id) => findById(map?.strings?.entries, id) ?? null;
    const readText = /** @param {any} textId @returns {any} */ (textId) => {
      const rawText = this.mapString(textId, diag);
      return { textId, rawText, hex: bankEntry(textId)?.hex ?? null };
    };
    const options = [];
    for (let k = 0; k < optionCount; k += 1) {
      const text = readText(u8(operands[base + k]));
      options.push({
        index: k, textId: text.textId, rawText: text.rawText, hex: text.hex,
        switchIndex: (groupBase << 2) + k,
      });
    }
    const question = withText ? readText(u8(operands[2])) : null;
    // MakeSelectedData @0x90a2c at open: clear stale latches 1 -> 2 over
    // ((base<<2)&0xff)+k, k = 0..3 (mask replicated exactly).
    const cleared = [];
    for (let k = 0; k < 4; k += 1) {
      const idx = ((groupBase << 2) & 0xff) + k;
      if (getSwitchSelect4(this.game, idx) === 1) {
        setSwitchSelect4(this.game, idx, 2);
        cleared.push(idx);
      }
    }
    // StopSkip @0x7e72c: selecting ends fast-forward; the box then parks.
    this.skipping = false;
    this.selectGen += 1;
    this.select = {
      id: `rop4-select-${this.selectGen}`,
      opcode: op, chunkId: entry.id, offset: ins.offset,
      options, groupBase, timerSec, question,
      stimMode: withText ? (u8(operands[1]) === 1 ? 1 : 0) : null,
      selected: null, confirmed: false,
    };
    this.effects.push({
      type: 'select', mapId: this.mapId, opcode: op, chunkId: entry.id, offset: ins.offset,
      selectId: this.select.id,
      options: options.map(/** @param {any} o @returns {any} */ (o) => ({
        index: o.index, textId: o.textId, rawText: o.rawText, hex: o.hex, switchIndex: o.switchIndex,
      })),
      groupBase, timerSec, question, cleared,
    });
    this.wait = 'select';
    return 0;
  }

  /*
   * Commit one RoP4 answer (SetSelectOkKey @0x85990, reached from
   * KeyPressedInTextBox @0x85874): switch `(base<<2)+index := 1` via
   * SetSelectSwitch @0x90a04, then the popup tears down and TickMovie
   * @0x86f68 releases. The index has NO &0xff mask (s16 add of GetCurSel);
   * `>= 0x190` replicates the native guard drop (`bxhs lr @0x90a10`) as an
   * observable unlatched result — never a silent no-op, never a neighbour
   * write. Out-of-range bar indices throw (SetCurSel @0xab6fc rejects
   * cursor >= maxsel the same way).
   */
  /** @this {any} @param {any} index @param {any} expectedId @returns {any} */ commitSelect4(index, expectedId) {
    this.throwIfBlocked();
    if (this.skipping) return null;
    if (this.wait !== 'select' || this.select === null) {
      throw new Error(`commitSelect4: not waiting for selection (wait=${this.wait})`);
    }
    if (expectedId !== undefined && expectedId !== null && expectedId !== this.select.id) {
      throw new Error(`commitSelect4: stale choice id ${String(expectedId)} (live ${String(this.select.id)})`);
    }
    if (this.select.confirmed === true) {
      throw new Error('commitSelect4: choice already confirmed');
    }
    if (!Number.isInteger(index) || index < 0 || index >= this.select.options.length) {
      throw new RangeError(`commitSelect4: index ${index} out of range for ${this.select.options.length} options`);
    }
    const switchIndex = (this.select.groupBase << 2) + index;
    let latched = false;
    if (switchIndex < ROP4_SELECT_SWITCH_GUARD) {
      setSwitchSelect4(this.game, switchIndex, 1);
      latched = true;
    }
    this.effects.push({
      type: 'selectResult', mapId: this.mapId, selectId: this.select.id,
      index, switchIndex, groupBase: this.select.groupBase, latched,
    });
    this.select.selected = index;
    this.select.confirmed = true;
    return { index, switchIndex, latched, selectId: this.select.id };
  }

  /* Release a committed RoP4 choice and resume the queue (OkKey teardown). */
  /** @this {any} @param {any} expectedId @returns {any} */ releaseSelect4(expectedId) {
    this.throwIfBlocked();
    if (this.wait !== 'select' || this.select === null) {
      throw new Error(`releaseSelect4: not waiting for selection (wait=${this.wait})`);
    }
    if (typeof expectedId !== 'string' || expectedId.length === 0) {
      throw new TypeError('releaseSelect4: select id required');
    }
    if (expectedId !== this.select.id) {
      throw new Error(`releaseSelect4: stale choice id ${String(expectedId)} (live ${String(this.select.id)})`);
    }
    if (this.select.confirmed !== true) {
      throw new Error('releaseSelect4: choice not confirmed');
    }
    const finished = { index: this.select.selected, switchIndex: (this.select.groupBase << 2) + this.select.selected, selectId: this.select.id };
    this.select = null;
    this.wait = null;
    this.effects.push({ type: 'selectResume', mapId: this.mapId, ...finished });
    this.pump();
    return this.snapshot();
  }

  /*
   * Host answers a RoP4 blocking choice by bar index: commits the
   * `(base<<2)+index` select switch and resumes synchronously (native
   * SetSelectOkKey commits inside the key handler; no RoP1 quest switch,
   * no paint countdown — the RoP1 two-phase shape is kept only through
   * beginSelectConfirm/finishSelectResume for host compatibility).
   */
  /** @this {any} @param {any} index @returns {any} */ respondSelect(index) {
    const committed = this.commitSelect4(index, this.select?.id ?? null);
    if (committed === null) return this.snapshot();
    return this.releaseSelect4(committed.selectId);
  }

  /*
   * RoP4 begin-phase: validate + latch the select switch, retain the wait
   * (no pump). RoP1's quest-bit write is the WRONG home — this writes the
   * 2-bit select bank exactly like SetSelectOkKey @0x85990.
   */
  /** @this {any} @param {any} index @param {any} expectedId @returns {any} */ beginSelectConfirm(index, expectedId = undefined) {
    const committed = this.commitSelect4(index, expectedId ?? this.select?.id ?? null);
    if (committed === null) return this.snapshot();
    return this.snapshot();
  }

  /*
   * RoP4 finish-phase: requires the same pending identity + confirmed
   * state, releases the wait and pumps once.
   */
  /** @this {any} @param {any} expectedId @returns {any} */ finishSelectResume(expectedId) {
    return this.releaseSelect4(expectedId);
  }

  /*
   * Shared dynamic-dispatch helper: `CheckAndDoEvent(trigger, event) @0x88eb8`
   * -> `DoEvent @0xa0010` (cond bank `+0x18`) -> `TickEvent @0x8935C`.
   * Trigger table (10 CheckAndDoEvent sites, 7 `bl` + 3 `b`): trigger 2 is
   * the tap only (`OnEventMsgOkKey @0x8a428`, placement evtIdx passthrough);
   * trigger 0xFF is everything dynamic (route answers, op35 tails, QTE /
   * minigame / timer results, fixed polls). The SOLE trigger reader is cond
   * 13 (`ldrsb [token+0xc0] @0x8be44`), which has ZERO corpus sites — so
   * trigger values are script-invisible and `dispatchEvent(255, id)` is exact.
   * Miss semantics are the native silent no-op (DoEvent misses events
   * 0x80..0xFE via getToken < 0; the 0xFF byte skips; an absent chunk
   * enqueues nothing): return false, never halt. Requires room idle like
   * dispatchEvent (null wait, empty queue) — callers guarantee it.
   */
  /** @this {any} @param {any} trigger @param {any} eventId @param {any} [ctx] @returns {any} */ dispatchDynamicEvent(trigger, eventId, { initNewTemp = false } = {}) {
    if (!Number.isInteger(eventId)) {
      throw new TypeError(`dispatchDynamicEvent: eventId must be an integer, got ${eventId}`);
    }
    if (eventId < 0 || eventId === 0xff) return false;
    // TickEvent's deferred latch arms (0x23 op35 goto, 0x29 route answer, 0x2d
    // op45 timer result: `@0x893f0`-`@0x89434`) call `EventMgr::InitNewTemp
    // @0x89424` BEFORE `CheckAndDoEvent`: StopScript, InitTextBox, latch := -1
    // and the skip flag cleared (`ldrb [+0x7c5]; strbne 0` @0x872b0-0x872c0,
    // `[+0x750] := 0xff`) — a fast-forward set while the op35 parked does not
    // carry into the dispatched chunk (real TickEvent under unicorn: op16[5]
    // after an op35 goto with the skip flag set at frame 0 still counts 5
    // frames). The QTE / minigame verdict dispatches do not take this arm.
    if (initNewTemp) {
      this.skipping = false;
      this.initTextBox4(); // [P4-C10] InitNewTemp's `bl InitTextBox` @0x872d8: a plate the parked script left up closes
    }
    return this.dispatchEvent(trigger, eventId);
  }

  /*
   * Host answers a parked RoP4 route menu by bar index (`DrawPostRouteSelect
   * @0x820A4` on `+0x1D8==2` writes `[evmgr+#0x2CB] := row[15+cursor]`; the
   * TickEvent latch-`0x29` arm `@0x893F0-41C` consumes it as
   * `CheckAndDoEvent(0xFF, s8)`). The answer dispatches synchronously through
   * the shared dynamic helper (miss = silent no-op, `SetCurSel @0xab6fc`
   * clamps cursor `< maxsel`: unaddressable bars throw). Unlike selects
   * 104-107, NO select-switch bank is latched — a route answer is a
   * park-and-dispatch one-shot router, not state.
   */
  /** @this {any} @param {any} index @returns {any} */ respondRoute(index) {
    this.throwIfBlocked();
    if (this.wait !== 'route' || this.route === null) {
      throw new Error(`respondRoute: not waiting for route menu (wait=${this.wait})`);
    }
    const { routeId, count, dsts } = this.route;
    if (!Number.isInteger(index) || index < 0 || index >= count) {
      throw new RangeError(`respondRoute: index ${index} out of range for ${count} option${count === 1 ? '' : 's'} (route ${routeId}, SetCurSel @0xab6fc rejects cursor >= maxsel)`);
    }
    const eventId = dsts[index];
    this.route = null;
    this.wait = null;
    this.effects.push({
      type: 'routeResult', mapId: this.mapId, routeId, index, eventId, trigger: 255,
    });
    // The parked chunk is spent (op41 sites are chunk-final: the pump stopped
    // at the route wait with pc at end, exactly the entries pump() itself
    // would shift on its next pass). Drain them so the answer dispatches into
    // an idle room like the native TickEvent arm does after FreeRouteSelect.
    while (this.funcQueue.length > 0) {
      const head = this.funcQueue[0];
      if (head.pc < head.instructions.length) break;
      this.funcQueue.shift();
    }
    this.dispatchDynamicEvent(255, eventId, { initNewTemp: true });
    // The answer resolves synchronously: a terminal one-frame yield left by
    // the dispatched chunk (op80's `mov r5,#0` with its TickMovie-DEFAULT
    // release) is settled here — the host answer already consumed the
    // interaction frame. Genuine mid-chunk parks (dialogue/select/yieldTo
    // with live queue entries) are preserved untouched.
    if (this.wait === 'yield' && this.funcQueue.every(/** @param {any} entry @returns {any} */ (entry) => entry.pc >= entry.instructions.length)) {
      this.wait = null;
    }
    return this.snapshot();
  }

  /*
   * RoP4 frame pump. The shared tick machine halts on unknown waits, so the
   * pack waits it cannot name are serviced here before delegating:
   * - `showTitle` (op81): `TickMovie @0x86fb4` holds while `+0x18c != 0xff` and releases (@0x86d30) once the card's last Draw
   *   freed it; the Draw is the frame's PostRender share, run at the end of `tick` (drawShowTitle4: 19 frames) [P4-C27];
   *   skipping takes the MovieSkip @0x86a0c release path (`FreeShowTitle @0x80a28`).
   * - `route` (op41): `TickMovie` case 41 `@0x86d7c` holds until the host
   *   answers (`+0x1D8==0xFF` via `FreeRouteSelect @0x81B4C` after a
   *   dispatch hit) — ticks stay parked, no skip release, no auto-answer
   *   (the timed-expiry path is UNKNOWN).
   * - (`itemPopup` is gone: ops 48 / 110 / 114 / 117 queue a free-running GameFrame collect card and yield one frame - TickMovie
   *   case 48 `@0x871d0` polls EvtPopup::IsEvtPopup `@0x7e904`, false for them; see op48 and tests/rop4-parity-ui-hud2.test.js.)
   * - dynamic tails (op35/op45-expiry): the deferred `CheckAndDoEvent`
   *   fires on the next tick through the shared helper, then the pump
   *   continues (miss = silent no-op).
   * - `tone` (op97): one `ProcEvt @0x7e0e0` mode-1 step per tick (see
   *   tickTone); skipping takes the MovieSkip @0x869f4 release path.
   * - `hold` (op35): `TickMovie @0x86d88` unconditional HOLD — ticks stay
   *   parked; skipping takes the MovieSkip @0x86968 release path.
   * - `cutin` (op64): flag `+0x358` hold (skip releases: MovieSkip @0x86448
   *   clears the flag) or frame-counted `+0x35c` auto-free (`FreeCloseImage
   *   @0x81c7c`, then release); the count ignores skip (`@0x86e20` stays BUSY).
    * - `minigame` (op34): `TickMovie` case 34 `@0x8716c` holds while the
    *   lifecycle `[ev+#0xf4]` reads 0/1 (live) and releases at 2 (freed after
    *   the verdict); skipping does NOT release — `MovieSkip` forwards a live
    *   minigame into `MiniGame` `@0xafbb8` via `@0x86600` (stays parked; the
    *   latch-34 `@0x8697c` release only fires with no live session). Ticks
    *   stay parked; the host `resolveMinigame(bool)` verdict (or a
    *   MicroScope throw for display-only sessions) ends the wait. The clock
    *   can end it too: a DrawTimer expiry while this wait lives force-LOSES
    *   through `finish(false)` -> d9 (tickTimer4 ->
    *   forceLosePendingMinigame, `clock-expiry-forces-minigame-lose`): d9 runs
    *   to its first park, the arm's stopScript kills that chunk, and the arm's
    *   own event queues behind the park that survives it [P4-C06].
    * - `camera` (ops 0,2,4,5,6,82,89,91,92,101,102,103 — H1
    *   `camera-effect-ops-collapse`): TickMovie `@0x87194` holds while
    *   `Camera::IsEffOn [cam+0xc1] != 0`, clearing the skip byte first and
    *   pumping `Camera::ProcCamera` ONCE per frame. The `b @0xa85d8 @0x9688c`
    *   tail is `GameFrame::Process` STATE 3 only (the idle room); an event runs
    *   in state 2 (`CheckAndDoEvent @0x88f08`), so a script frame never pumps
    *   twice and the machine does not ramp under script beats that are not
    *   parked on it (`EventMgr::Process` only walks `ProcMovingCamera`).
    *   `tickCamera` mirrors the hold; a skip RELEASES the park through
    *   MovieSkip's camera slot (@0x86950: one ProcCamera pump, return 1) except
    *   latch 82 (default slot).
    * - `battleCheck` (op25): TickMovie `@0x870d0` holds while
    *   `[evmgr+#0xf7] != 0` — cleared ONLY Draw-side (`@0x80a18`),
    *   minigame-side, or bulk init — host `resolveBattleCheck()` releases
    *   (the resolveCredits shape; H3 wires the teardown, H1 record hunk).
    * - `qte` (op38): `TickMovie` case 38 `@0x8715c` holds while the active
    *   flag `[ev+#0xba]` != 0 and releases at 0; skipping does NOT release it
    *   (MovieSkip latch 38 is the default slot `@0x8697c`). Ticks stay parked;
    *   the host `resolveQte(win)` verdict (`tapInWindow` + `finish` on win,
    *   `finish` on lose — the two `[+0x6e] := 1` writers `@0xc501c/@0xc5408`
    *   vs the init-0 fail path) dispatches and releases. [P4-C07] A zero clock
    *   expiry keeps the park and queues event 3 behind it
    *   (`timerGameOverQueued4`); a DUR fire frees it (`fireTimerDurThreshold`).
    * - `battle` (op60): `TickMovie` case 60 `@0x86e2c` holds while
    *   `[evmgr+#0x320]` reads <= 1 and releases past it (op60 arms 0,
    *   op59 writes 4, the engine verdict table writes 2/3/5/0xff).
    *   Ticks stay parked and a raised skip flag releases only the intro states
    *   (MovieSkip case 60 `@0x86a64`, `skipBattle`); the host `resolveBattle(outcome)`
    *   verdict (a value > 1, mirroring the native release comparison)
    *   ends the wait. Op59's own `{4,5}` TickMovie-59 window is
    *   engine-teardown pacing with unaudited timing — collapsed (op59
    *   records and continues; the verdict tail `@0x88eb8` runs
    *   synchronously inside its case).
    * - `credits` (op43): `TickMovie` case 43 `@0x870b0` holds while
    *   `[evmgr+#0x77c]` reads != 0 and releases at 0 (op43 arms 1 via
    *   `LoadStaff @0x83630`). Ticks stay parked and the wait NEVER
    *   self-releases; skipping takes the MovieSkip slot-43 `@0x86968`
    *   instant-release (no cell clear); the host `resolveCredits()`
    *   verdict (the Draw-side `FreeStaff @0x7ff90` completion clear)
    *   ends the wait. Op81's bare-hold contract, new cell.
    * - `screen` (op95 with token byte 0 != 0): `TickMovie` case 95
    *   `@0x86e4c` holds while `+0x764 != 0 AND s8(+0x776) > 0`, pumping
    *   `ProcEvt @0x7e0e0` once per frame; the mode-2 block `@0x7e198`
    *   zeroes the `+0x776` gate (`@0x7e1b4`) with Draw-side ramp
    *   bookkeeping, touching neither busy/mode nor the `+0x765`
    *   countdown — so the park is always the dispatch tick plus exactly
    *   one held tick. Ticks stay parked; skipping takes the MovieSkip
    *   slot-95 `@0x869f4` path (one pump, then release). Op97's
    *   ProcEvt-countdown FAMILY (same pump-per-frame shape, same shared
    *   busy/mode cells) with op95's own `+0x776` gate deciding the hold;
    *   token byte 0 == 0 clears the shared tone cells and takes an exact
    *   one-frame `yield` instead (no park).
   * All release paths mirror the native RemoveUI + resume (clear the wait
   * and pump); the skip drain itself stays shared (super.tick re-enters the
   * native MovieSkip loop shape).
   */
  /*
   * One per-frame step of the in-game stopwatch (`GameData::GetCurRemainTime
   * @0x91c44` read from the `DrawTimer @0x92214` PostRender slot, called per
   * frame at `bl @0x92214 @0x9653c`). NO-OP unless the host has injected a
   * clock (`nowMs4`) and the op44/op45/op46 timer is armed (`runFlag === 1`,
   * `accMs > 0`). Two native dispatch arms (re-read this pass):
   * 1. DUR THRESHOLD (`@0x92298-0x92390`): `durSs [gd+0x189a] != -1` and
   *    live `remaining <= durSs*1000` (smulbb `@0x922b4`, compares
   *    `@0x922c4/0x928f8`): `TimerPause(1) @0x91cd8 @0x922d8` (folds the
   *    running span and pauses: the pause byte [gd+0x18b8] reads 0 while the
   *    clock runs), then the sub-arms (`@0x922dc`: a live minigame ->
   *    `forceLosePendingMinigame`; else a live QTE `[evmgr+0xba]` -> the REAL
   *    `FreeQTE @0x8482c @0x92908`), then `CheckAndDoEvent(-1,
   *    s8[gd+0x189c]) @0x92314` WITHOUT TimerOff; on a dispatch hit both cells
   *    are consumed to -1 (`@0x92358-0x92370`) unless the dispatched chunk
   *    programmed a durSs the frame's remaining still exceeds (`@0x92320-0x92354`);
   *    `GameFrame::KeyReleased(-5) @0x9238c` closes the arm (not modelled yet: a deferred hand-off item).
   *    Port: the idle-room and QTE arms defer the dispatch one tick
   *    (`rop4PendingGoto`) and consume at fire time; the minigame arm queues it
   *    natively (`durDispatchQueued4`).
   * 2. ZERO (`@0x92854` with `durSs == -1`, `remaining <= 0`): a live minigame
   *    -> `forceLosePendingMinigame` (FinishMiniGame(false) + stopScript, then
   *    `b TimerGameOver @0x9288c`); a live QTE (the sb = 0 leg @0x8a748 has no
   *    QTE sub-arm here) -> `timerGameOverQueued4`; else `TimerGameOver
   *    @0x921d8`: `TimerOff @0x92044` (durSs := -1, expiryEvt := 0xff — plus
   *    runFlag := 0, accMs := 0 and `timerShow4 := 0`, the paint does NOT
   *    linger), `EventMgr::StopScript @0x847e8` (a bare `b @0x9fbbc`), then
   *    defers `CheckAndDoEvent(-1, 3) @0x88eb8` to the next tick through the
   *    shared dynamic tail (`rop4PendingGoto = 3`, trigger 0xff), exactly
   *    the op45 expiry idiom.
   * `timerLatch4` records the fired dispatch event (3) so the zero handoff
   * can never re-fire; a fresh op44 arm clears it to -1.
   * @returns true when a handoff ran this frame.
   */
  /** @this {any} @returns {any} */ tickTimer4() {
    const g = this.game;
    const t = g?.insTimer4;
    if (!t || typeof t !== 'object') return false;
    if (t.runFlag !== 1 || !(t.accMs > 0)) return false; // @0x92238 acc!=0 gate
    if (!Number.isFinite(this.nowMs4)) return false; // no clock: frozen (never a guessed tick)
    // DrawTimer (the only reader of the expiry arms) is drawn by
    // `GameFrame::PostRender` state 3 (`bl @0x92214 @0x9653c`) and the
    // minigame / QTE draw sites only: never while a script runs (state 2).
    if (!this.timerRunning4()) return false;
    // Never clobber another deferred tail (op35 goto / op45 expiry / the
    // sibling ins-timer B): the handoff fires on the next frame instead.
    if (this.rop4PendingGoto !== null && this.rop4PendingGoto !== undefined) return false;
    const clock = this.clock4();
    const remaining = clk4.curRemain(clock, this.nowMs4);
    if (t.durSs !== -1) {
      // Arm 1: the durSs threshold (`cmn #0x10000; beq @0x92854` at
      // @0x922a8 falls through for every durSs != -1, INCLUDING 0 — the
      // 34 durSs==0 sites simply coincide with the zero arm's condition).
      if (!(remaining <= t.durSs * ROP4_TIMER4.durMsDivisor)) return false;
      return this.fireTimerDurThreshold(t);
    }
    // Arm 2: the zero handoff.
    if (remaining > 0) return false;
    if (g.timerLatch4 === ROP4_TIMER4.expiryEvent) return false; // exactly once
    g.timerLatch4 = ROP4_TIMER4.expiryEvent;
    if (this.minigame !== null && this.minigame !== undefined) {
      return this.forceLosePendingMinigame(t, { via: 'drawTimerZeroHandoff' });
    }
    // [P4-C07 qte-002] The QTE leg (EventMgr::PostRender sb = 0 @0x8a748) has no QTE sub-arm on the zero path: TimerGameOver
    // kills the op38 chunk while the QTE object and its latch-38 park live on, and event 3 queues behind them.
    if (this.wait === 'qte' && this.qte !== null && this.qte !== undefined) return this.timerGameOverQueued4('qte');
    // @0x921d8 -> TimerOff @0x92044 (+ StopScript @0x847e8).
    clk4.timerOff(clock);
    this.syncTimerArmed4();
    this.stopScript4('timerGameOver');
    this.effects.push({
      type: 'timerExpiry', mapId: this.mapId, via: 'drawTimerHandoff',
      expired: true, event: ROP4_TIMER4.expiryEvent,
      draw: ROP4_TIMER4.native.draw, handoff: ROP4_TIMER4.native.handoff,
      stopScript: ROP4_TIMER4.native.stopScript,
    });
    this.rop4PendingGoto = ROP4_TIMER4.expiryEvent;
    this.wait = 'yield';
    return true;
  }

  /*
   * The native cell view over the banked timers (see `clock4.js`): chapter
   * (`insTimer4`), ins-timer (`insTimerB4`) and play-time (`kgame4`) cells in
   * ONE object so `allTimerPause` and the vector-verified routines run on
   * the live banks. Rebuilt per use (the banks are replaced on import /
   * new game).
   */
  /** @this {any} @returns {any} */ clock4() {
    const g = this.game;
    return clk4.composeClockViews(
      clk4.chapterClockView(g.insTimer4, { get: () => this.timerShow4, set: /** @param {any} v @returns {any} */ (v) => { this.timerShow4 = v ? 1 : 0; } }),
      clk4.insClockView(g.insTimerB4),
      clk4.playClockView(g.kgame4),
    );
  }

  /* `runFlag` = armed marker (limit > 0) of the chapter bank after any native cell op. */
  /** @this {any} @returns {any} */ syncTimerArmed4() {
    const t = this.game?.insTimer4;
    if (t && typeof t === 'object') t.runFlag = t.accMs > 0 ? 1 : 0;
  }

  /*
   * GameFrame state 3 (map idle) / minigame / QTE = the frames where the
   * chapter timer RUNS: `GameFrame::Process @0x9678c` state 3 calls
   * `AllTimerPause(0) @0x96850`; the minigame start `@0x89548` and
   * `QTE::proc @0xc55ac` resume it; `SetGFState(2) @0x96e74` (every event
   * script), `SelectMenu @0x972ec`, `Inventory::Init @0xa3880`,
   * `QuickSave::Init @0xc6124` pause it. A host overlay raises `timerHold4`.
   */
  /** @this {any} @returns {any} */ timerRunning4() {
    if (this.timerHold4) return false;
    if (this.wait === 'minigame') return true;
    if (this.wait === 'qte') return !this.qtePendingProc4;
    return this.wait === null && (this.funcQueue?.length ?? 0) === 0
      && (this.rop4PendingGoto === null || this.rop4PendingGoto === undefined)
      && (this.pendingRequest === null || this.pendingRequest === undefined)
      && (this.pendingMapId === null || this.pendingMapId === undefined);
  }

  /*
   * Apply the frame state to the pause cells (the per-frame effect of
   * `AllTimerPause(0)` / `SetGFState(2)`): chapter timer runs in state 3 +
   * minigame + QTE, the ins timer only in state 3 (`ProcInsTimer` is a
   * `GameFrame::PreRender` state-3 call only, `bl @0x9672c`).
   * `resume: false` applies the pauses only: the closing gate of a frame whose
   * FinishMiniGame paused the clocks (`finishPauseInFrame4`, see `tick`).
   */
  /** @this {any} @param {any} [ctx] @returns {any} */ applyTimerGate4({ resume = true } = {}) {
    const now = this.nowMs4;
    if (!Number.isFinite(now)) return;
    const g = this.game;
    if (!g?.insTimer4 || !g?.insTimerB4) return;
    // Legacy / hand-built ins-timer banks (armed, running, no stamp): stamp at
    // the first frame with a clock. Native InsTimerOn always stamps at the arm.
    const b = g.insTimerB4;
    if (b.runFlag !== 0 && b.stampMs === null && !b.paused) b.stampMs = now;
    const clock = this.clock4();
    const run = this.timerRunning4();
    const idle = run && this.wait !== 'minigame' && this.wait !== 'qte';
    if (!run) clk4.timerPause(clock, 1, now);
    else if (resume) clk4.timerPause(clock, 0, now);
    if (!idle) clk4.insTimerPause(clock, 1, now);
    else if (resume) clk4.insTimerPause(clock, 0, now);
    // Play time (gd+0x1890): `StartPlayTime` at the run start (FS_LoadDataType
    // `@0x8fd58/@0x8fd78/@0x8fddc`), RESUMED by `EventMgr::PreRender @0x8ab54`
    // (event state) and `AllTimerPause(0)` (state 3), PAUSED by every sub-frame
    // (`CharMenu::Pause` ... `GameFrame::PlayTimePause @0x95eac`), the system
    // menu and QuickSave (`AllTimerPause(1)`): it runs whenever no host
    // overlay owns the frame, scripts included.
    if (this.playClockStarted4) clk4.playPause(clock, (this.timerHold4 || this.wait === 'quicksave') ? 1 : 0, now);
  }

  /*
   * Resume after the QuickSave popup (`QuickQuit @0xc59ac` -> `ChangeFrame(3,
   * 2)` back to the GameFrame). Mode 5 (checkpoint saved): the script
   * continues exactly where op42 left it. Mode 6 (checkpoint reload): the
   * remaining ops of the chunk are DROPPED — `FS_LoadEventData` + the
   * `SetGFState(1)` map reload (`QuickSave::ProcessSave @0xc5eb8-0xc5ec4`)
   * replaces the script state — and the saved record (when one exists)
   * is installed first. Returns the snapshot.
   */
  /** @this {any} @param {any} [ctx] @returns {any} */ resolveQuickSave4({ record = null } = {}) {
    if (this.wait !== 'quicksave' || !this.quickSave4) throw new Error('resolveQuickSave4: not parked at the QuickSave frame');
    const { mode } = this.quickSave4;
    this.quickSave4 = null;
    if (mode === 6) {
      this.wait = null;
      this.funcQueue = [];
      if (record) return this.importRoP4SlotEvent(record);
      // No checkpoint file: LoadSlotEventData returns early (`beq @0x8d8c0`) but
      // SetGFState(1) still reloads the CURRENT map.
      this.effects.push({ type: 'slotEventLoad', mapId: this.mapId, missing: true });
      this.enterMap(this.mapId);
      return this.snapshot();
    }
    this.wait = null;
    return this.snapshot();
  }

  /*
   * `GameData::StartPlayTime @0x91a60`: stamp + PausePlayTime(1). The run
   * (new game, continue) calls it once; the clock then follows the frame gate.
   */
  /** @this {any} @returns {any} */ startPlayTime4() {
    if (!this.game.kgame4 || typeof this.game.kgame4 !== 'object') this.game.kgame4 = createRoP4KGame();
    clk4.playStart(this.clock4(), Number.isFinite(this.nowMs4) ? this.nowMs4 : 0);
    this.playClockStarted4 = true;
  }

  /*
   * The folded play time (`FS_SaveSGameData @0x8ef00` -> `PausePlayTime(1)
   * @0x8ef54` then the stored u64): the live segment is added and the 100 h
   * cap applied; the clock stays PAUSED until the next frame gate resumes it.
   */
  /** @this {any} @returns {any} */ playTimeFolded4() {
    const kg = this.game?.kgame4;
    if (!kg || typeof kg !== 'object') return 0;
    if (this.playClockStarted4 && Number.isFinite(this.nowMs4)) clk4.playPause(this.clock4(), 1, this.nowMs4);
    return Number.isFinite(kg.playTimeMs) && kg.playTimeMs >= 0 ? Math.min(kg.playTimeMs, clk4.ROP4_PLAYTIME_CAP_MS) : 0;
  }

  /* Live chapter-timer remaining ms (`GetCurRemainTime @0x91c44`). */
  /** @this {any} @param {any} now @returns {any} */ timerRemain4(now = this.nowMs4) {
    const t = this.game?.insTimer4;
    if (!t || !Number.isFinite(now)) return null;
    return clk4.curRemain(this.clock4(), now);
  }

  /*
   * The DrawTimer DUR-THRESHOLD fire (`@0x92298-0x92370`). The programmed
   * expiry event is `s8[gd+0x189c]` — every shipped op46 programs 3 (all 49
   * sites, verifier correction), so early and zero dispatches carry the same
   * id; the divergence is the early fire + no-teardown. `TimerPause(1)
   * @0x922d8` folds and pauses the running clock: the port applies it through
   * the frame's closing gate (the deferred tail parks the room), or through
   * FinishMiniGame's own pause on the minigame sub-arm.
   */
  /** @this {any} @param {any} t @returns {any} */ fireTimerDurThreshold(t) {
    // [p4-H10] V2-A1: the plain durSs arm fires the programmed event through
    // CheckAndDoEvent @0x88eb8 (@0x922fc) with NO StopScript — the native
    // fall-through `@0x92318/@0x92358 strb -1[gd+0x189c]/@0x92370 strh
    // -1[gd+0x189a]` keeps the running script alive. Only the two sub-arms
    // stop it: the minigame `@0x92914 mov r1,#0; bl @0x89810; bl @0x9fbbc`
    // (handled by the early-return forceLosePendingMinigame below) and the QTE
    // `@0x92908 bl @0x8482c` = FreeQTE, whose head `@0x84834 bl @0x847e8`
    // (EventMgr::StopScript, tail `b @0x9fbbc`) stops it. A plain "X seconds
    // left → fire event, keep the clock" chapter beat must NOT kill the
    // in-flight room script; it queues the deferred tail (rop4PendingGoto +
    // wait 'yield', the op45 idiom) and lets funcQueue drain first. The ZERO
    // handoff (@0x921d8 TimerGameOver, `@0x921f4 bl @0x847e8`) still stops.
    if (this.minigame !== null && this.minigame !== undefined) {
      return this.forceLosePendingMinigame(t, { via: 'drawTimerDurThreshold' });
    }
    // [P4-A14] DrawTimer samples the live remaining time (@0x92258) before the event: capture it
    // once here, before the ROP4-B14 timerOff below resets the clock the audit record reads.
    const remainingBefore = this.timerRemain4();
    const qteArm = this.qte !== null && this.qte !== undefined;
    if (qteArm) {
      // The REAL FreeQTE @0x8482c (@0x92908): StopScript + free the QTE
      // object (ev+0xbc/0xba). The port drops the session and its park.
      this.qte = null;
      this.qtePendingProc4 = false;
      this.wait = null;
    }
    const event = s8(t.expiryEvt);
    const durBefore = t.durSs;
    // Consume durSs AND the event cell (`@0x92358-0x92370` strh -1 / strb -1):
    // the early fire happens exactly once per op46 program.
    t.durSs = -1;
    t.expiryEvt = 0xff;
    if (durBefore === 0 && applyRoP4Patch(this.patchPolicy, 'ROP4-B14', 'vm.drawTimerDurZeroOff', { mapId: this.mapId, event })) {
      clk4.timerOff(this.clock4());
      this.syncTimerArmed4();
    }
    this.effects.push({
      type: 'timerExpiry', mapId: this.mapId, via: 'drawTimerDurThreshold',
      durSs: durBefore, remainingMs: remainingBefore,
      expired: true, event, durCompare: ROP4_TIMER4.native.durCompare,
      fire: ROP4_TIMER4.native.durFire, consume: ROP4_TIMER4.native.durConsume,
      keepScript: !qteArm,
    });
    if (qteArm) this.stopScript4('timerDurThresholdQte');
    this.rop4PendingGoto = event;
    this.wait = 'yield';
    return true;
  }

  /*
   * The DrawTimer arms that meet a LIVE minigame (sb = 1: `EventMgr::PostRender` @0x8a898, behind `[ev+0xf4] == 1`
   * @0x8a640). Zero arm `@0x928c4-0x928e0`, then `b TimerGameOver @0x9288c`; DUR arm `@0x92914-0x92930` (after its own
   * `TimerPause(1)` @0x922d8), then `b @0x922e8`: the QTE check (`ldrb [ev+0xba]` @0x922f0 -> FreeQTE @0x92908, not
   * modelled, see `durDispatchQueued4`), `CheckAndDoEvent(-1, s8[gd+0x189c])` @0x92314 and the consume @0x92320-0x92370.
   * Both arms open with `FinishMiniGame(false) @0x89810`: `TimerPause(1)` @0x89840, `FreeMiniGame` @0x89848 (`[ev+0xf0] :=
   * 0`, `[ev+0xf4] := 2`), `StopScript` @0x89850 (the op34 chunk) and `CheckAndDoEvent(-1, d9)` @0x8986c, whose TickEvent
   * releases the op34 park and runs the d9 chunk to its first park; then `Interpreter::stopScript` @0x928dc / @0x9292c frees
   * that chunk (the CURRENT token only) while its park survives. Unicorn on the shipped banks (B-S03 design §1.5): scenes
   * 154 (zero) and 83 (DUR) run d9's op109(34) and park on op16(10); event 3's f2 waits behind the dead counter (9 after the
   * frame) and starts at the 9th TickEvent. A session
   * whose verdict already latched (`finish` returns null: FinishMiniGame's freed arm @0x89884, TimerPause(1) + FreeMiniGame,
   * no dispatch) runs the arm all the same.
   * @returns true (the arm ran).
   */
  /** @this {any} @param {any} t @param {any} ctx @returns {any} */ forceLosePendingMinigame(t, { via }) {
    const zero = via === 'drawTimerZeroHandoff';
    const remainingBefore = this.timerRemain4(); // [sp+0x30]: GetCurRemainTime @0x92258, read before any arm
    const session = this.minigame;
    this.finishMiniGameTimerPause4(); // TimerPause(1) @0x89840 (freed arm @0x89894)
    const dispatch = session.finish(false); // the [this+0xe] latch: null when the verdict already latched
    this.minigame = null; // FreeMiniGame @0x84864: [ev+0xf0] := 0, [ev+0xf4] := 2
    this.effects.push({
      type: 'timerExpiry', mapId: this.mapId, via, expired: true,
      event: dispatch?.event ?? null, minigameForcedLose: true, gameIdx: session.gameIdx,
      finishMiniGame: ROP4_TIMER4.native.minigameLose,
    });
    if (dispatch !== null) {
      this.effects.push({
        type: 'minigameVerdict', mapId: this.mapId, gameIdx: session.gameIdx,
        win: false, event: dispatch.event, trigger: dispatch.trigger, via: 'DrawTimerExpiry',
      });
      this.interpreterStopScript4('finishMiniGame'); // StopScript @0x89850: the op34 chunk
      this.checkAndDoEvent4(dispatch.trigger, dispatch.event); // @0x8986c: d9 runs to its first park
    }
    this.interpreterStopScript4('drawTimerStopScript'); // Interpreter::stopScript @0x928dc / @0x9292c
    const out = zero
      ? this.timerGameOverQueued4('minigame') // b TimerGameOver @0x9288c
      : this.durDispatchQueued4(t, remainingBefore, 'minigame'); // b @0x922e8
    // Neither CheckAndDoEvent hit (no TickEvent ran): the dead op34 park releases on the next frame's TickMovie case 34
    // (@0x8716c, [ev+0xf4] == 2) with nothing queued; release it now (unreachable in the shipped data).
    if (this.wait === 'minigame') this.wait = null;
    return out;
  }

  /*
   * `Interpreter::stopScript @0x9fbbc` — frees the interpreter's running
   * script chain (`[interp+0x3c]`, @0x9fbd0/@0x9fbd8). Port shape: the
   * running queue dies and any script-owned park goes with it (the
   * minigame/qte sessions are cleared by their own arms BEFORE this, and
   * dialogue/cutin/route/credits/select waits are interpreter state).
   */
  /** @this {any} @param {any} via @returns {any} */ stopScript4(via) {
    if (this.funcQueue.length > 0 || this.wait !== null) {
      this.effects.push({ type: 'scriptStopped', mapId: this.mapId, via });
    }
    this.funcQueue = [];
    this.cutin = null;
    this.route = null;
    this.gameoverHold = null;
    this.pendingRequest = null;
    this.wait = null;
  }

  /*
   * `Interpreter::stopScript @0x9fbbc` (`EventMgr::StopScript @0x847e8` is a bare `b @0x9fbbc`): frees the CURRENT token
   * `[interp+0x3c]` only (`Token::release @0x9fb9c`, then `str 0,[+0x3c]` @0x9fbd8). The token queue `[interp+0x38]` and the
   * EventMgr park latch `[ev+0xc8]` with its TickMovie hold (the op16 counter `[ev+0xc4]`, the QTE object, a text box ...)
   * survive: the next TickEvent services that park before `Interpreter::tick @0xa0300` may pop the queue. Port: the current
   * token is the STARTED head of `funcQueue` (`execute` bumps pc first; a chunk queued behind a park reads pc 0); `wait` and
   * the park state stay. (`stopScript4` is the older shape that also releases the park.)
   * @returns true when a running chunk was dropped.
   */
  /** @this {any} @param {any} via @returns {any} */ interpreterStopScript4(via) {
    const head = this.funcQueue[0];
    if (head === undefined || !(head.pc > 0)) return false; // no current token: @0x9fbcc frees nothing
    this.funcQueue.shift();
    this.effects.push({ type: 'scriptStopped', mapId: this.mapId, via, chunkId: head.id, park: this.wait });
    return true;
  }

  /*
   * `EventMgr::CheckAndDoEvent(signed char, short) @0x88eb8` as the clock and verdict continuations call it, right after a
   * StopScript (FinishMiniGame, TimerGameOver, the DUR dispatch, FreeQTE): `strb trigger,[ev+0xc0]` @0x88ebc FIRST (it
   * stands even when DoEvent refuses or misses), then `Interpreter::DoEvent @0xa0010`, which refuses while a token is
   * current (`[+0x3c] != 0`, @0xa0014-0xa0034), misses an event the condition bank does not hold (`Scripts::getToken @0x9fa74` -> null), and otherwise evaluates the condition NOW
   * and APPENDS its function chunks to the queue (`Interpreter::doEvent @0x9fc94`, push @0x9fea0-0x9fec0), behind any chunk
   * already queued; its result is "the queue is non-empty" (@0xa0068-0xa0078). On a hit `TickEvent @0x8935c` runs once
   * (`bl @0x88ee4`, see `tickParkOnce4`). Unlike `dispatchDynamicEvent` it does not need an idle room.
   * @returns true on a hit (CheckAndDoEvent's r0), false on a refusal or a miss.
   */
  /** @this {any} @param {any} trigger @param {any} eventId @returns {any} */ checkAndDoEvent4(trigger, eventId) {
    this.game.triggerType = trigger & 0xff; // strb r1,[r0,#0xc0] @0x88ebc, before `bl Interpreter::DoEvent` @0x88ec8
    while (this.funcQueue.length > 0) { // a finished token is no longer current (pump()'s own head rule)
      const head = this.funcQueue[0];
      if (head.pc < head.instructions.length) break;
      this.funcQueue.shift();
    }
    if (this.funcQueue[0]?.pc > 0) return false; // DoEvent: a token is current (@0xa0014-0xa0034)
    if (!Number.isInteger(eventId) || eventId < 0) return false; // getToken: index < 0 (@0x9fa88)
    const map = this.mapsById.get(this.mapId);
    const chunk = findById(map?.conditions?.chunks, eventId);
    if (chunk === undefined) return false; // getToken: no such condition chunk (@0x9fa98)
    this.evaluateAndQueue(map, chunk, eventId);
    if (this.funcQueue.length === 0) return false; // DoEvent's r0: queue count > 0 (@0xa0070-0xa0078)
    this.tickParkOnce4();
    return true;
  }

  /*
   * The one `TickEvent @0x8935c` a CheckAndDoEvent runs (`bl @0x88ee4`): TickMovie (@0x893d8) services the park latch first,
   * and only a release lets `Interpreter::tick @0xa0300` pop the queue (port: `pump(true)`):
   * - no park, or a one-frame yield (TickMovie DEFAULT @0x86d30): release;
   * - `delay` (op16 / op65, TickMovie @0x87104): `[ev+0xc4] -= 1`, hold while it stays > 0;
   * - `minigame` (op34, TickMovie case 34 @0x8716c): release once FreeMiniGame wrote `[ev+0xf4] = 2` (no session);
   * - `qte` (op38, TickMovie case 38 @0x8715c): hold while the QTE object lives (`[ev+0xba] != 0`);
   * - `cutin` (op64, TickMovie case 64 @0x86da4): the key hold `+0x358` holds; else `+0x35c` counts one frame and releases at <= 0
   *   (`FreeCloseImage` @0x87268), so the queued chunk runs inside the call (unicorn, scene 6 F13: after `Interpreter::stopScript`,
   *   `CheckAndDoEvent(-1, 2)` over a parked 64(1,5) at +0x35c 4 leaves 3 and holds; at 1 it releases and runs event 2's op63) [P4-C30];
   * - `showTitle` (op81, TickMovie case 81 @0x86fb4): hold while `+0x18c != 0xff`, else release, so the queued chunk runs inside the
   *   call (unicorn, B-S10 Appendix B H / I: CheckAndDoEvent(-1, 2) over a card mid-way holds and the card draws on to its end; after
   *   its last Draw the pass releases and event 2's op16 runs in the call) [P4-C27];
   * - any other park holds this pass (no clock or verdict continuation in the shipped data stops a script parked on one;
   *   the next frame's tick services it).
   */
  /** @this {any} @returns {any} */ tickParkOnce4() {
    switch (this.wait) {
      case null:
      case 'yield':
        break;
      case 'delay':
        this.delayTicks -= 1;
        if (this.delayTicks > 0) return;
        this.delayTicks = 0;
        break;
      case 'minigame':
        if (this.minigame !== null && this.minigame !== undefined) return;
        break;
      case 'qte':
        if (this.qte !== null && this.qte !== undefined) return;
        break;
      case 'cutin': { // [P4-C30] TickMovie case 64 @0x86da4 (tickCutin's frame; as for the other parks here, MovieSkip is not modelled)
        const c = this.cutin;
        if (c) {
          if ((c.flag | 0) !== 0) return; // `bne @0x86d88` @0x86dac: the key hold
          c.left = (c.left | 0) - 1; // @0x86db0-@0x86dbc
          if (c.left > 0) return; // `ble @0x87268` @0x86dc0
          this.effects.push({ type: 'cutinFree', mapId: this.mapId, opcode: 64, via: 'FreeCloseImage' }); // @0x8726c
          this.cutin = null;
        }
        break;
      }
      case 'showTitle': // [P4-C27] TickMovie case 81 @0x86fb4
        if ((this.game.showTitleBusy4 & 0xff) !== 0xff) return;
        break;
      default:
        return;
    }
    this.wait = null;
    this.pump(true);
  }

  /*
   * `GameData::TimerGameOver @0x921d8` when its dispatch queues behind a park that outlived the stopped script (the forced
   * minigame loss after its second stopScript; the zero arm over a live QTE): `TimerOff @0x92044` (@0x921e0),
   * `EventMgr::StopScript` @0x921f4, then the tail `CheckAndDoEvent(-1, 3)` @0x92208 runs at once: event 3's chunks queue
   * behind the park and start when it releases (unicorn: the dead op16(10) of scene 154's d9 holds them 9 frames; scene 151's
   * live kind-3 QTE holds them to its verdict). The idle-room arm keeps `tickTimer4`'s deferred tail.
   */
  /** @this {any} @param {any} after @returns {any} */ timerGameOverQueued4(after) {
    clk4.timerOff(this.clock4());
    this.syncTimerArmed4();
    this.interpreterStopScript4('timerGameOver');
    this.effects.push({
      type: 'timerExpiry', mapId: this.mapId, via: 'drawTimerHandoff',
      expired: true, event: ROP4_TIMER4.expiryEvent,
      draw: ROP4_TIMER4.native.draw, handoff: ROP4_TIMER4.native.handoff,
      stopScript: ROP4_TIMER4.native.stopScript, after, park: this.wait,
    });
    this.checkAndDoEvent4(255, ROP4_TIMER4.expiryEvent);
    return true;
  }

  /*
   * The DUR arm's dispatch tail (`b @0x922e8`) after the minigame sub-arm. Its QTE check (`ldrb [ev+0xba]` @0x922f0 ->
   * FreeQTE @0x92908) is not modelled: only the d9 prefix that FinishMiniGame just ran could have started a QTE, and no
   * d8 / d9 chunk behind the 31 shipped op34 sites contains an op38. Then `CheckAndDoEvent(-1, s8[gd+0x189c])` @0x92314,
   * and, on a HIT only (`beq @0x9231c`), the consume @0x92358-0x92370, which re-reads durSs (`@0x92328`: the dispatched
   * chunk may have programmed a new one) and keeps a positive one that the frame's remaining (read before the dispatch,
   * `[sp+0x30]`) still exceeds (`bgt @0x92350`). `GameFrame::KeyReleased(-5) @0x9238c` is not modelled yet (a deferred
   * hand-off item shared by every DUR arm).
   */
  /** @this {any} @param {any} t @param {any} remainingBefore @param {any} after @returns {any} */ durDispatchQueued4(t, remainingBefore, after) {
    const event = s8(t.expiryEvt);
    const fx = {
      type: 'timerExpiry', mapId: this.mapId, via: 'drawTimerDurThreshold',
      durSs: t.durSs, remainingMs: remainingBefore, expired: true, event,
      durCompare: ROP4_TIMER4.native.durCompare, fire: ROP4_TIMER4.native.durFire, consume: ROP4_TIMER4.native.durConsume,
      keepScript: false, after, park: this.wait, hit: false, consumed: false,
    };
    this.effects.push(fx);
    fx.hit = this.checkAndDoEvent4(255, event);
    if (fx.hit) {
      const d = t.durSs; // re-read @0x92328
      if (!(d > 0) || !(remainingBefore > d * ROP4_TIMER4.durMsDivisor)) {
        t.durSs = -1; // strh -1,[gd+0x189a] @0x92370
        t.expiryEvt = 0xff; // strb -1,[gd+0x189c] @0x9236c
        fx.consumed = true;
      }
    }
    return true;
  }

  /* RunEpBuyEvent @0x88f1c: FreeEpBuyPop, StopScript, then t1 on success or t2 on cancel. */
  /** @this {any} @param {any} success @returns {any} */ resolveEpisodeBuy4(success) {
    const pending = this.epBuy4;
    if (this.wait !== 'episodebuy' || !pending) return false;
    const eventId = success ? pending.event : pending.cancelEvent;
    this.epBuy4 = null;
    this.game.cam22Busy4 = 0;
    this.epBuyPart4 = pending.part; // RunEpBuyEvent @0x88f3c writes cGVar+6 before either event.
    this.stopScript4('RunEpBuyEvent');
    // The original decline functions (scene 48 F2 `91(1,0,5) 39`, scene 89 F1 `39`) end with op39: its +0xb8 flag takes
    // TickEvent's end-of-script arm to the title menu like every other op39 (titleFlag4 / postDrain, P4-C08).
    this.effects.push({
      type: 'eventGoto', mapId: pending.mapId, opcode: 22, operands: pending.operands,
      eventId, trigger: 255, via: 'RunEpBuyEvent', part: pending.part, success: !!success,
    });
    this.rop4PendingGoto = eventId;
    this.wait = 'yield';
    return true;
  }

  /*
   * [P4-C08] The end of a script: `TickEvent @0x8935c` found nothing left to run (`Interpreter::tick @0xa0300` returned 0,
   * @0x89454-0x8945c). Natively the tail is `Camera::IsCameraMoving @0x8946c` (moving -> return 1 @0x89474: asked again next
   * frame), `InitTemp @0x8947c`, then `ldrb [ev+0xb8] @0x89480; bne @0x89488` -> `ChangeFrame(1, r8 = 0) @0x895e8-0x895f0` and
   * return 0. The +0xb8 arm comes BEFORE the replay return (+0xb9, @0x8948c) and the scene load (`[_cGVar+2] > 0 ->
   * SetGFState(1)`, @0x89498-0x894b0) and runs neither of them nor ChangeGameState: the EventMgr is finished (no token, empty
   * queue, latch -1) while the GameFrame stays in its event state until the frame manager frees it on the next update
   * (`GameImpl::update @0x99754 -> framemgr_proc` kind 1 @0x98818 -> `BaseFrame::ChangeFrame(0) @0x49a38` -> MenuFrame).
   * Port: the room-idle shape (wait null, queue empty) plus the GameFrame's pending request `pendingRequest = { type:
   * 'titleReturn', mapId, due }`, which keeps the clocks paused (timerRunning4), refuses dispatches and checkpoints and stops
   * tickFrame. Unicorn V-A..V-E (B-S04 design §1.5).
   * `idleDrain` (a tick that found the room idle) is a state-3 frame, where `GameFrame::PreRender` never calls
   * `EventMgr::PreRender` (@0x96610-0x96624): no TickEvent reads the flag there, and neither do TickEvent's latch-arm misses
   * (`@0x8943c -> @0x89588`: InitTemp + ChangeGameState, unicorn V-G); the flag then waits for the next script end.
   */
  /** @this {any} @param {any} idleDrain @returns {any} */ postDrain(idleDrain = false) {
    if (this.pendingRequest?.type === 'titleReturn') return; // already requested: the GameFrame runs nothing more
    if (this.titleFlag4 === 0 || idleDrain) {
      this.core.postDrain(idleDrain);
      return;
    }
    // Interpreter::tick returned 0. InitTemp (@0x8947c) and the +0xb8 arm run in the frame the camera check
    // (@0x89468-0x89474) reads idle, which is this one unless the camera still moves: titleReturnDue4 owns both.
    this.pendingRequest = { type: 'titleReturn', mapId: this.mapId, due: false };
    this.titleReturnDue4();
  }

  /*
   * [P4-C08] The pending title request becomes the ChangeFrame(1, 0) of its frame once the camera is idle:
   * `Camera::IsCameraMoving @0xa79cc` reads [cam+0xc6] (`cursorBusy`); while it is set TickEvent returns 1 at @0x89474,
   * BEFORE `InitTemp @0x8947c` (the textbox, faces and skip byte stay as they are), and `EventMgr::Process @0x8ad00` walks
   * ProcMovingCamera, whose stop calls `CurScrCheck @0x88e1c` -> InitTemp + the same ChangeFrame(1, 0) @0x88ea0 (unicorn V-C:
   * no InitTemp in frames 1-3, `InitTemp` + `ChangeFrame(1, 0)` in frame 4; V-H). Called at the boundary and after every
   * tick's camera step.
   */
  /** @this {any} @returns {any} */ titleReturnDue4() {
    const req = this.pendingRequest;
    if (req?.type !== 'titleReturn' || req.due) return;
    if ((this.game.cameraFx4?.cursorBusy ?? 0) !== 0) return; // TickEvent returns 1 @0x89474: no InitTemp, no request
    this.endEventToIdle(); // InitTemp @0x8947c: the event-end resets (queue, textbox, select, skip byte)
    req.due = true;
    this.effects.push({ type: 'titleReturn', mapId: req.mapId, frame: 1, id: 0, via: 'TickEvent@0x89480 -> ChangeFrame(1,0) @0x895f0' });
  }

  /*
   * [P4-C08] No event dispatches while the GameFrame's ChangeFrame(1, 0) is pending: the request is made in this frame's
   * PreRender and the next `GameImpl::update` runs `framemgr_proc` (@0x99754) before any input of that frame reaches a frame.
   */
  /** @this {any} @param {any} triggerType @param {any} eventId @returns {any} */ dispatchEvent(triggerType, eventId) {
    if (this.pendingRequest?.type === 'titleReturn') return false;
    return this.core.dispatchEvent(triggerType, eventId);
  }

  /*
   * [P4-C10] The VM half of `EventMgr::InitTextBox @0x8579c`: the text box closes (`strh -1,[+0x32a]` @0x857ec, the string pointer
   * +0x330 := 0 @0x85810) and an op77 plate with it. +0x328 is not written there (only op76 clears the flag). The UI half (FreeCloseImage,
   * the talker cells, UI component 0) is the event frame's (`initTextBoxUi`, src/ui/rop4/eventmgr.js). The VM's callers: op76 (@0x8b3a8),
   * InitTemp (@0x87310, `endEventToIdle`), InitNewTemp (@0x872d8, `dispatchDynamicEvent`), InitValue (@0x873cc, `enterMap`).
   */
  /** @this {any} @returns {any} */ initTextBox4() {
    this.plate4 = null;
  }

  /* [P4-C10] `EventMgr::InitTemp @0x87300` (the script end: TickEvent @0x8947c / @0x8958c, CurScrCheck @0x88e44, SelectEpBuyPop
   *  @0x89068) runs InitTextBox (@0x87310): a plate the script left up ends with it; then the shared event-end resets. */
  /** @this {any} @param {any} args @returns {any} */ endEventToIdle(...args) {
    this.initTextBox4();
    // [P4-C29] the script end: InitTemp's tail `b ReleaseBattle` (@0x8734c -> `strb 0,[+0x319]` @0x80ca8), then ChangeGameState's ReleaseRes
    // (@0x84820 -> FreeAllSpr @0x81cb8) in the same frame (TickEvent @0x8958c-@0x89594) or the next (@0x894c0): either way no frame draws
    // in between (TickEvent answers 0). The original under unicorn: FreeAllSpr in the frame the script ends (B-S11 design §1.5 C..H).
    this.battleText4 = 0;
    this.freeAllSpr4();
    return this.core.endEventToIdle(...args);
  }

  /*
   * One per-frame step of the SECOND ins-timer (`GameData::ProcInsTimer
   * @0x91e4c`, sole caller `bl @0x9672c` in `GameFrame::PreRender` behind
   * the `[gd+0x1929] != 0` gate `@0x96720-28` — re-derived with an own B/BL
   * sweep, the helper `xref` misses it). Elapsed (64-bit ms): the
   * wall-clock arm (`@0x91f04-38`, taken while the CHAPTER flag
   * `[gd+0x18b8] == 0` — in-port that cell is `insTimer4.runFlag`, which
   * TimerOn ends at 1 and TimerOff returns to 0) computes
   * `acc - stamp + now()`; the acc arm (`@0x91e8c`, chapter flag set — an
   * op44-armed stopwatch freezes the ins-timer exactly like the native)
   * compares the raw acc. At `limit <= elapsed` (`@0x91e94-0x91f44`):
   * `CheckAndDoEvent(-1, s8[event]) @0x88eb8 @0x91edc` +
   * `InsTimerOff @0x91564 @0x91ee4` (full init zero, runFlag := 0, event :=
   * 0xff — consumed ONCE, dispatch hit or miss). The dispatch rides the
   * shared deferred tail (the tickTimer4/op45 idiom); the OFF is applied at
   * fire. Scene 102's F14 `29(20,0,3)` arms the 20 s beat whose F5 expiry
   * (dialogue 19/20, `112(61,3,1)` bit 829, `113(12)`) never fired in the
   * old port (H1 `op29-expiry-never-fires`).
   * @returns true when the expiry fired this frame.
   */
  /** @this {any} @returns {any} */ tickInsTimerB4() {
    const g = this.game;
    const t = g?.insTimerB4;
    if (!t || typeof t !== 'object') return false;
    if (t.runFlag === 0) return false; // @0x96720-28 gate
    if (!(t.limitMs > 0)) return false;
    if (!Number.isFinite(this.nowMs4)) return false; // frozen without a clock
    // `ProcInsTimer` is a GameFrame::PreRender state-3 call (`bl @0x9672c`):
    // never while a script runs, a menu is open or a minigame/QTE is live.
    if (!this.timerRunning4() || this.wait === 'minigame' || this.wait === 'qte') return false;
    // Never clobber another deferred tail (op35 / DrawTimer arms / a second
    // ins-timer fire): retry on the next frame.
    if (this.rop4PendingGoto !== null && this.rop4PendingGoto !== undefined) return false;
    const clock = this.clock4();
    const fired = clk4.procInsTimer(clock, this.nowMs4, { patchPolicy: this.patchPolicy });
    if (fired === null) return false;
    t.stampMs = null; // InsTimerOff zeroed the stamp (port: unstamped)
    const event = fired.event;
    this.effects.push({
      type: 'insTimerExpiry', mapId: this.mapId, via: 'procInsTimer',
      event, expired: true, pro: '@0x91e4c', check: '@0x91edc', off: '@0x91564',
    });
    this.rop4PendingGoto = event;
    this.wait = 'yield';
    return true;
  }

  /*
   * `GameData::TimerPause(1) @0x91cd8` as `EventMgr::FinishMiniGame @0x89810` calls it (live arm `bl @0x89840`, freed arm
   * `bl @0x89894`), BEFORE FreeMiniGame / StopScript / the d8/d9 CheckAndDoEvent: the chapter clock folds its running span and
   * pauses at the commit frame's clock. The chapter clock only: both arms call 0x91cd8, never InsTimerPause @0x91b28.
   * A disarmed clock (limit 0) is the native no-op (@0x91cec-0x91d84). No clock yet: frozen (the applyTimerGate4 guard).
   * [P4-C05] It also marks the frame (`finishPauseInFrame4`): no later gate of this tick resumes the clocks; the next
   * frame's opening gate does (AllTimerPause(0) @0x96850 is a state-3 GameFrame::Process call). This is exact as long as
   * no op34 launches in the commit frame: a d8 / d9 script that reaches op34 before it parks is launched by that frame's
   * PreRender TickEvent, whose TimerPause(0) @0x89548 resumes the chapter clock at once, and the hold resumes it one frame
   * late (as the old order did). No shipped d8 / d9 event runs an op34.
   */
  /** @this {any} @returns {any} */ finishMiniGameTimerPause4() {
    this.finishPauseInFrame4 = true;
    const now = this.nowMs4;
    if (!Number.isFinite(now)) return;
    const g = this.game;
    if (!g?.insTimer4 || !g?.insTimerB4) return;
    clk4.timerPause(this.clock4(), 1, now);
  }

  /*
   * `GameData::TimerPause(1)` of the QTE verdict arm (`EventMgr::Process` `bl @0x8ad7c`, before FreeQTE @0x8ad84 and the
   * CheckAndDoEvent @0x8ad98): the same chapter-clock fold and frame hold as FinishMiniGame's.
   */
  /** @this {any} @returns {any} */ qteVerdictTimerPause4() {
    this.finishMiniGameTimerPause4();
  }

  /* AllTimerPause(1)-style fold of the chapter + ins timers before a save record is read. */
  /** @this {any} @returns {any} */ foldTimersForSave4() {
    const now = this.nowMs4;
    if (!Number.isFinite(now)) return;
    const g = this.game;
    if (!g?.insTimer4 || !g?.insTimerB4) return;
    const clock = this.clock4();
    clk4.timerPause(clock, 1, now);
    clk4.insTimerPause(clock, 1, now);
  }

  /*
   * The chapter-timer record (DGame `[+0xe]` show, `[+0xf]` u64 =
   * `GetTimerLimit @0x914d0` = limit - elapsed, `[+0x37]` dur s16, `[+0x39]`
   * evt: `FS_SaveDGameData @0x8ebe8-0x8ec5c`): the REMAINING time, never the
   * raw stamps (the clock domain does not survive a reload).
   */
  /** @this {any} @returns {any} */ timerRecord4() {
    const g = this.game;
    const t = g?.insTimer4;
    if (!t || typeof t !== 'object') return null;
    const remaining = Math.max(0, clk4.timerLimit(this.clock4()));
    return {
      accMs: remaining, baseMs: 0, runFlag: remaining > 0 ? 1 : 0, durSs: t.durSs, expiryEvt: t.expiryEvt,
      elapsedMs: 0, paused: remaining > 0 ? 1 : 0, show: this.timerShow4 ? 1 : 0,
    };
  }

  /* `FS_LoadDGameData @0x8da14`: `TimerOn(limit, show)` then dur / evt (re-armed PAUSED). */
  /** @this {any} @param {any} rec @returns {any} */ installTimerRecord4(rec) {
    const g = this.game;
    g.insTimer4 = createRoP4InsTimer();
    this.timerShow4 = 0;
    if (rec === null || rec === undefined) return;
    if (typeof rec !== 'object') throw new TypeError('importRoP4Checkpoint: insTimer4 must be an object or null');
    for (const key of ['accMs', 'durSs', 'expiryEvt']) {
      if (!Number.isInteger(rec[key])) throw new RangeError(`importRoP4Checkpoint: insTimer4.${key} must be an integer, got ${String(rec[key])}`);
    }
    const show = rec.show === 1 ? 1 : 0;
    clk4.timerOn(this.clock4(), Math.max(0, rec.accMs), show, Number.isFinite(this.nowMs4) ? this.nowMs4 : 0);
    g.insTimer4.durSs = rec.durSs;
    g.insTimer4.expiryEvt = rec.expiryEvt & 0xff;
    this.syncTimerArmed4();
  }

  /*
   * The checkpoint view of the armed ins-timer B (the DGame remaining-u64
   * lane `@0x8ec88/@0x8ec94` + event byte `@0x8ecb8`): the saved u64 is the
   * REMAINING time (verifier correction) — `GetInsTimerLimit @0x915a0`
   * hands the save side the remaining, and the load re-arms
   * (`InsTimerOn @0x91bd8` from `@0x8d8ec`/`@0x8ddc0`) with it, so Continue
   * keeps the countdown. With no live clock at export the remaining rides
   * the limit minus the frozen acc (the wall leg is unknown — disclosed).
   */
  /** @this {any} @returns {any} */ insTimerB4Record() {
    const g = this.game;
    const t = g?.insTimerB4;
    if (!t || typeof t !== 'object') return null;
    // `GetInsTimerLimit @0x915a0` = limit - elapsed of the last fold: the save
    // runs inside QuickSave (AllTimerPause(1) @0xc6124 folded the live segment).
    const remaining = Math.max(0, clk4.insTimerLimit(this.clock4()));
    return { runFlag: t.runFlag, eventId: t.eventId, remainingMs: remaining };
  }

  /* Restore side of the ins-timer B lane (the load's `InsTimerOn(remaining)`). */
  /** @this {any} @param {any} rec @returns {any} */ installInsTimerB4Record(rec) {
    const t = createRoP4InsTimerB();
    if (rec === null || rec === undefined) {
      this.game.insTimerB4 = t;
      return;
    }
    if (typeof rec !== 'object') throw new TypeError('importRoP4Checkpoint: insTimerB4 must be an object or null');
    for (const key of ['runFlag', 'eventId', 'remainingMs']) {
      if (!Number.isInteger(rec[key])) {
        throw new RangeError(`importRoP4Checkpoint: insTimerB4.${key} must be an integer, got ${String(rec[key])}`);
      }
    }
    if (rec.runFlag < 0 || rec.runFlag > 255) throw new RangeError('importRoP4Checkpoint: insTimerB4.runFlag must be a u8');
    if (rec.eventId < -128 || rec.eventId > 255) throw new RangeError('importRoP4Checkpoint: insTimerB4.eventId outside s8/u8');
    if (rec.remainingMs < 0) throw new RangeError('importRoP4Checkpoint: insTimerB4.remainingMs must be >= 0 (the saved u64 is the REMAINING time)');
    this.game.insTimerB4 = t;
    // FS_LoadDGameData `@0x8d8ec/@0x8ddc0`: the load re-arms with InsTimerOn
    // (paused, like every arm) iff the saved remaining is non-zero.
    if (rec.remainingMs > 0) {
      clk4.insTimerOn(this.clock4(), rec.remainingMs, rec.eventId & 0xff, Number.isFinite(this.nowMs4) ? this.nowMs4 : 0);
      if (!Number.isFinite(this.nowMs4)) t.stampMs = null; // stamped by the first running frame
    }
  }

  /*
   * [p4-H10] V2-D1: the KGame record (FS_SaveSGameData @0x8ef00): play-time u64
   * `gd+0x1890` + id-36 all-clear byte `gd+0x192E`. The play time is captured
   * as-is (native folds it via `PausePlayTime @0x919ac` first; no in-port
   * play-time pump yet → it round-trips unchanged). Fail-closed on any domain
   * breach — never a guessed byte.
   */
  /** @this {any} @returns {any} */ kgame4Record() {
    const kg = this.game?.kgame4;
    if (!kg || typeof kg !== 'object') return { playTimeMs: 0, allClear192E: 0 };
    return {
      playTimeMs: this.playTimeFolded4(),
      allClear192E: (kg.allClear192E === 1) ? 1 : 0,
    };
  }

  /* Restore side of the KGame lane (FS_LoadKGameData @0x8f820 strd + strb). */
  /** @this {any} @param {any} rec @returns {any} */ installKGame4Record(rec) {
    const kg = createRoP4KGame();
    if (rec === null || rec === undefined) {
      this.game.kgame4 = kg; // the FS_InitKGameData @0x8f748 zero install
      return;
    }
    if (typeof rec !== 'object') throw new TypeError('importRoP4Checkpoint: kgame4 must be an object or null');
    const { playTimeMs, allClear192E } = rec;
    if (!Number.isFinite(playTimeMs) || playTimeMs < 0) {
      throw new RangeError(`importRoP4Checkpoint: kgame4.playTimeMs must be a non-negative ms u64, got ${String(playTimeMs)}`);
    }
    if (!Number.isInteger(allClear192E) || allClear192E < 0 || allClear192E > 255) {
      throw new RangeError(`importRoP4Checkpoint: kgame4.allClear192E must be a u8 (gd+0x192E), got ${String(allClear192E)}`);
    }
    kg.playTimeMs = playTimeMs;
    kg.allClear192E = allClear192E;
    this.game.kgame4 = kg;
  }

  /*
   * One per-frame step of the `[gctx+0x98]` camera machine (the
   * `Camera::ProcCamera @0xa85d8` state dispatch `ldrb [cam]; sub #1;
   * cmp #0x14; addls @0xa85f4-608`). The engine runs it from the TickMovie
   * hold arms (@0x87194 `bl @0x871c4`, one pump per parked frame; @0x86ab4
   * MovieSkip) and from the `GameFrame::Process` STATE-3 tail (`b @0xa85d8
   * @0x9688c`, the idle room only) — so `tick()` calls it once per idle-room
   * frame and `tickCamera` once per parked frame, never both (an event is
   * state 2). States the script ops can arm
   * are stepped exactly (per-state cites in state4.js); the X/Y walk cells
   * (+0x16..+0x1c) are RENDER-SIDE positions the VM never holds — the move
   * arms therefore walk a zero delta, which is the native's own arrival
   * shape (@0xa8b9c `orrs`==0 / @0xa8714 zero-delta), and H2's paint walks
   * the visual ramp (hunk in the H1 record; H1 `camera-effect-ops-collapse`).
   * @returns true when a non-idle state was stepped.
   */
  /** @this {any} @param {any} [ctx] @returns {any} */ stepCameraFx4({ moving = true } = {}) {
    const fx = this.game.cameraFx4;
    if (!fx || typeof fx !== 'object') return false;
    const env = this.cameraEnv4();
    if (moving) this.stepMovingCamera4();
    if (fx.state === 0) return false;
    cam4.procCamera4(fx, env); // the verified transcription (src/game/rop4/camera4.js)
    return true;
  }

  /*
   * `EventMgr::Process @0x8ad00-0x8ad40` (GameFrame::Process state 2, i.e. every
   * frame of an event): a cursor-driven camera move (`[cam+0xc6]`, ops 1/3) is
   * walked by `Camera::ProcMovingCamera @0xa84e0` — independent of the
   * ProcCamera tail, which only state 3 runs.
   */
  /** @this {any} @returns {any} */ stepMovingCamera4() {
    const fx = this.game.cameraFx4;
    if (!fx || typeof fx !== 'object') return;
    if (fx.cursorBusy !== 0) cam4.procMovingCamera4(fx, this.cameraEnv4());
  }

  /* The host effects `Camera::ProcCamera` and the camera setters reach through
   *  other native objects (see camera4.js): the skip byte, the RNG, the cursor
   *  re-centre (`Cursor::MoveCenter @0x5efb4`, the flag-1 arm only moves a cursor
   *  that left the map) and `EventMgr::CurScrCheck @0x88e1c`. */
  /** @this {any} @returns {any} */ cameraEnv4() {
    const vm = this;
    return {
      /** @this {any} @returns {any} */ get skip() { return vm.skipping === true; },
      rand: /** @param {any} lo @param {any} hi @returns {any} */ (lo, hi) => vm._randIn4(lo, hi),
      moveCenter: /** @param {any} flag @returns {any} */ (flag) => {
        const cw = vm.cursorWorld4(); // the camera's own `Cursor::MoveCenter(flag)` calls act on the live cursor
        if (cw) moveCenter4(cw.c, cw.fx, cw.env, flag ? 1 : 0);
        vm.effects.push({ type: 'moveCenter', mapId: vm.mapId, flag, via: 'camera' });
      },
      curScrCheck: () => { vm.effects.push({ type: 'curScrCheck', mapId: vm.mapId }); },
      vibrate: /** @param {any} ms @returns {any} */ (ms) => { vm.vibrate4?.(ms); },
      // [P4-C28] the cover wipe's slot [cam+0x28] (def 0x5f8 = df1528_0, image 0x5d4 = df1492_0; SetEffCoverIn @0xa7da0-@0xa7db8,
      // SetEffCoverOut @0xa7e50-@0xa7e68). SpriteMgr::SP_LoadSpriteRes @0xcb094 returns at once while the slot's merger [+0x44] =
      // [cam+0x6c] is set (`ldr r5,[r1,#0x44]` / `beq` @0xcb098-@0xcb0b0); a fresh load runs SP_LoadSprite @0xcaad0, whose tail zeroes
      // the slot's frame byte [+0x40] = [cam+0x68] (`strb r3(0),[r5,#0x40]` @0xcad28). `coverLoaded` is that merger (a host cell beside
      // CAM4_CELLS); the boot paint draws the slot from its own copy of the art (render/rop4/roompaint.js roomSpriteRes4).
      loadCoverSprite: () => {
        const fx = vm.game.cameraFx4;
        if (!fx || fx.coverLoaded === 1) return;
        fx.coverLoaded = 1;
        fx.coverFrame = 0;
      },
      // ProcCamera's countdown terminus `b SpriteMgr::SP_FreeAll(cam+0x28)` (@0xa89a8-@0xa89b0): @0xca8d4 clears the merger
      // (`str r3(0),[r5,#0x44]` @0xca934); the frame byte stays
      freeCoverSprite: () => {
        const fx = vm.game.cameraFx4;
        if (fx) fx.coverLoaded = 0;
      },
    };
  }

  /* The cursor env the `Cursor::` routines call out to (cursormove4.js contract). */
  /** @this {any} @returns {any} */ cursorEnv4() {
    const vm = this;
    return {
      canMoveMap: /** @param {any} d @returns {any} */ (d) => (d >= 0 && d <= 3 && s8(vm.game.edgeMap?.[d] ?? 0) > 0 ? 1 : 0), // EventMgr::CanMoveMap @0x7ddd8
      appTime: () => (Number.isFinite(vm.nowMs4) ? vm.nowMs4 >>> 0 : 0),
      checkObject: () => { if (typeof vm.cursorCheck4 === 'function') vm.cursorCheck4(); }, // Cursor::CheckObject @0x5ea0c
      screen: { w: 400, h: 240 },
      cvar: { jump: 0, hold: 0 },
    };
  }

  /* The live cursor the script ops move: the host world session's block when one is adopted
   *  (`session.cursorSession4`), else the block the VM built at the scene load. Null without a room. */
  /** @this {any} @returns {any} */ cursorWorld4() {
    const fx = this.game.cameraFx4;
    const hs = this.cursorSession4;
    if (hs && hs.blk && this.cursorMap4) return { c: hs.blk, fx, map: this.cursorMap4, env: hs.env };
    if (this.cursorBlk4 && this.cursorMap4) return { c: this.cursorBlk4, fx, map: this.cursorMap4, env: this.cursorEnv4() };
    return null;
  }

  /* `EventMgr::SetMovePos @0x88a74` target: ops {0,1,5,10,12} name an event
   *  object (kind s8 t0, event id u8 t1 -> `Objects::GetEvtObjectGetX/Y @0xbb85c/
   *  @0xbb944`), the others carry an s16 coordinate pair (`UM_ByteToInt16` of
   *  t0..t1 / t2..t3). The object centre comes from the host table
   *  (`session.objectPos4(kind, evtId)`, boot.js); absent -> the origin. */
  /** @this {any} @param {any} op @param {any} operands @returns {any} */ movePosTarget4(op, operands) {
    if (op === 0 || op === 1 || op === 5 || op === 10 || op === 12) {
      const at = typeof this.objectPos4 === 'function' ? this.objectPos4(s8(operands[0]), u8(operands[1])) : null;
      return at ?? { x: 0, y: 0 };
    }
    const w16 = /** @param {any} lo @param {any} hi @returns {any} */ (lo, hi) => ((u8(lo) | (u8(hi) << 8)) << 16) >> 16;
    return { x: w16(operands[0], operands[1]), y: w16(operands[2], operands[3]) };
  }

  /* UM_Rand @0xd286c analogue (inclusive both bounds), host-seeded like
   *  the ROP4_BLOCK_PATTERNS deal (non-determinism disclosed, never
   *  asserted): `session.rng4 = (lo, hi) => int` overrides for proofs. */
  /** @this {any} @param {any} lo @param {any} hi @returns {any} */ _randIn4(lo, hi) {
    if (typeof this.rng4 === 'function') return this.rng4(lo, hi);
    return umRand4(lo, hi);
  }

  /*
   * The shared non-skip servicing (vm.js `tickNormal`) reached with a pack-4 camera / cursor wait: tickSkipping falls through to it when
   * an op clears the skip flag and parks (e.g. op 91 / op 82 after StopSkip), and the shared `progressCamera` / `progressCursor` are the
   * RoP1-3 models (they halt on a pack-4 camera: "camera wait with no camera target"). TickMovie @0x87194 / @0x87120 is tickCamera /
   * tickCursor4.
   */
  /** @this {any} @returns {any} */ tickNormal() {
    if (this.wait === 'camera') return this.tickCamera();
    if (this.wait === 'cursor') return this.tickCursor4();
    // [P4-C08] the shared skip loop ends in tickNormal: its idle pump must not run postDrain's scene load under the request
    if (this.pendingRequest?.type === 'titleReturn') return this.snapshot();
    return this.core.tickNormal();
  }

  /*
   * Skip fast-forward, one MovieSkip/TickMovie release per frame (Interpreter::doScript @0xa014c exits at @0xa0184 when the op
   * returned 0, so the op after a hard yield runs on the NEXT frame; real EventMgr under unicorn: op16(10),op33,op17.. with skip
   * set gives op17 one frame after op33). The shared drain keeps looping inside one tick, which would release a yield created in
   * that same loop; stop at the first pump that parks a new wait. Only a pump ending with wait === null (event terminus / chained
   * event) keeps draining.
   */
  /** @this {any} @returns {any} */ tickSkipping() {
    const pump = this.pump;
    const STOP = TICK_SKIP_STOP4;
    let depth = 0; // only the drain's own pump ends the frame; a pump nested inside an op (a chained dispatch) must finish
    this.pump = /** @param {any} args @returns {any} */ (...args) => {
      depth += 1;
      try { pump.apply(this, args); } finally { depth -= 1; }
      if (depth === 0 && this.wait !== null) throw STOP;
    };
    try {
      return this.core.tickSkipping();
    } catch (e) {
      if (e === STOP) return this.snapshot();
      throw e;
    } finally {
      delete this.pump;
    }
  }

  /* TickMovie @0x87194 (IsEffOn) / @0x87120 (IsCursorMoving) hold arms for
   *  the parked camera ops: effOn==0 (and no cursor busy) -> @0x86df0
   *  release (latch := -1, @0x86d30 resume); else clear the skip byte
   *  (@0x871ac-871b8 `strbne`) and pump once (@0x871c4) — the only pump of the
   *  parked frame (the @0x9688c tail is GameFrame::Process state 3, not an
   *  event frame). A skip flag takes MovieSkip first (@0x86d54): its camera
   *  slot (@0x86950) pumps once while IsEffOn and RELEASES (return 1). */
  /** @this {any} @returns {any} */ tickCamera() {
    const fx = this.game.cameraFx4;
    // `TickMovie @0x86ac8`: skip flag set -> `bl MovieSkip @0x86d54`; a nonzero
    // return releases (`RemoveUI`, latch := -1, TickMovie returns 0 so the
    // script runs on in the same frame). The camera-effect latches
    // {0,2,4,5,6,8,84,87,89,91,92,99,101,102,103} land on MovieSkip
    // @0x86950: ONE `Camera::ProcCamera @0x86ab4` pump while IsEffOn, then
    // `mov r0,#1` — a skip RELEASES the park at once (the effect keeps
    // running; native TickMovie vectors, 380 corpus camera ops). Latch 82
    // (SetBlind) is the default slot (@0x8697c, return 0): the normal hold arm
    // below, which eats the skip flag.
    if (this.skipping && MOVIESKIP_CAMERA_LATCHES4.has(this.latch4)) {
      if (fx && fx.effOn !== 0) this.stepCameraFx4({ moving: false });
      this.wait = null;
      this.pump();
      return this.snapshot();
    }
    if (!fx || fx.effOn === 0) {
      this.wait = null;
      this.pump();
      return this.snapshot();
    }
    this.skipping = false;
    this.stepCameraFx4({ moving: false }); // the hold arm pumps ProcCamera only (@0x871c4)
    return this.snapshot();
  }

  /*
   * `EventMgr::TickMovie` for the scripted cursor moves (ops 11 / 12, wait `cursor`). A skip flag takes
   * `MovieSkip` first (@0x86d54; slot @0x869ac for ops 9..12): `Camera::IsEffOn` -> ONE
   * `Cursor::ProcEvtCursor @0x869c8` with the skip byte SET (the glide jumps to its target, busy := 0,
   * effOn := 0) and a nonzero return RELEASES the park (TickMovie returns 0, the script runs on in the
   * same frame). Otherwise the hold arm @0x87120: `Cursor::IsCursorMoving @0x5e3e8` false -> release
   * (@0x86df0); true -> clear the skip byte, ONE `ProcEvtCursor @0x87150` per frame, hold.
   */
  /** @this {any} @returns {any} */ tickCursor4() {
    const cw = this.cursorWorld4();
    if (!cw) { this.wait = null; this.pump(); return this.snapshot(); }
    if (this.skipping) {
      if (cw.fx.effOn !== 0) procEvtCursor4(cw.c, cw.fx, cw.map, cw.env, true);
      this.wait = null;
      this.pump();
      return this.snapshot();
    }
    if (!isCursorMoving4(cw.c)) {
      this.wait = null;
      this.pump();
      return this.snapshot();
    }
    procEvtCursor4(cw.c, cw.fx, cw.map, cw.env, false);
    return this.snapshot();
  }

  /*
   * Host clears op25's battle-check hold (`[evmgr+#0xf7]`). Natively the
   * byte is armed by `@0x80fbc` (`strb 1`) and cleared ONLY Draw-side
   * (`@0x80a18` teardown), minigame-side (`@0xad6ac+`), or by bulk init —
   * there is NO script clearer, so TickMovie-25 `@0x870d0` holds until the
   * engine is done with the compare card. This verb mirrors the Draw
   * teardown (the `resolveCredits` shape); `tick()` parks honestly.
   */
  /** @this {any} @returns {any} */ resolveBattleCheck() {
    this.throwIfBlocked();
    if (this.wait !== 'battleCheck') {
      throw new Error(`resolveBattleCheck: not waiting for the battle check (wait=${this.wait})`);
    }
    this.game.battleCheckHold4 = 0;
    this.effects.push({ type: 'battleCheckFree', mapId: this.mapId, via: '@0x80a18' });
    this.wait = null;
    this.pump();
    return this.snapshot();
  }

  /*
   * Renderer view (H1 `camera-effect-ops-collapse`): the live camera
   * machine published for H2's paint (the pack-2 `snapshot().camFx`
   * precedent). Presentation reads it EVERY frame; the VM steps it (see
   * stepCameraFx4). Never checkpointed (no record lane — the camera object
   * is `[gctx+0x98]`, run-state).
   */
  /** @this {any} @returns {any} */ snapshot() {
    const snap = this.core.snapshot();
    snap.cameraFx4 = { ...this.game.cameraFx4 };
    return snap;
  }

  /*
   * New game = a fresh EventMgr (the `EventMgr` C1/C2 constructors
   * `@0x8bfd4`/`@0x8c4b0` bulk-clear the pending cells: +0xea := -1,
   * +0xc0/cc/d0/d4 := 0 ...). `resetTransient` (the `startNewGame` path,
   * vm.js:445) clears every pack-4 session-level field, and the fresh
   * `game` (createGameState + extendRoP4State defaults) replaces the banks
   * — so no previous run's pending goto / route / minigame / qte / cutin /
   * gameover hold / camera ramp / clocks survive a restart (H1
   * `restart-keeps-pack4-session-fields`; no pack-4 caller of startNewGame
   * exists today — this makes the restart correct when H3 wires one).
   */
  /** @this {any} @returns {any} */ resetTransient() {
    this.core.resetTransient();
    this.epBuy4 = null;
    this.titleFlag4 = 0; // [P4-C08] a fresh EventMgr: `strb 0,[ev+0xb8]` @0x8c024 / @0x8c500 (super cleared pendingRequest)
    this.f328_4 = 0; // [P4-C10] the constructors zero +0x328 (@0x8c15c / @0x8c638) and the text box is closed
    this.plate4 = null;
    if (Array.isArray(this.icons75)) this.icons75.length = 0; // [P4-G01] a fresh EventMgr holds no icons
    this.epBuyPart4 = 0;
    this.rop4PendingGoto = null;
    this.route = null;
    this.minigame = null;
    this.qte = null;
    this.qtePendingProc4 = false;
    this.cutin = null;
    this.gameoverHold = null;
    this.showTitle4 = null; // [P4-C27]
    this.showTitleDraw4 = null;
    this.evtSpr4 = createEvtSpr4(); // [P4-C29] a fresh EventMgr: no slot loaded, count 0 (constructors), +0x319 = 0
    this.evtSprDraw4 = null;
    this.battleText4 = 0;
    this.nowMs4 = null;
    this.timerShow4 = 0;
    this.game.grayScale4 = 0;
  }

  /** @this {any} @param {any} args @returns {any} */ startNewGame(...args) {
    const snap = this.core.startNewGame(...args);
    // The fresh `game` carries default banks; pin the run-local cells the
    // C1/C2 shape re-inits (timerLatch4 + the camera machine + the
    // ins-timers) so a restart inside a one-tick pending window cannot
    // dispatch the OLD run's event id into the new map-105 cond bank.
    this.game.timerLatch4 = -1;
    this.game.cameraFx4 = createRoP4CameraFx();
    this.game.insTimer4 = null;
    this.game.insTimerB4 = null;
    this.game.battleCheckHold4 = 0;
    this.game.cam22Busy4 = 0;
    this.game.grayScale4 = 0;
    extendRoP4State(this.game);
    return snap;
  }

  /*
   * One native frame. `SDKMIDlet::run @0x741c0` calls `GameImpl::update` (`ldr pc,[r3,#0xc]` @0x74230 ->
   * `GameFrame::Process @0x9678c`) and only then `SDKCanvas::paint` (@0x74254 -> `GameImpl::draw @0x995a8` -> PreRender /
   * PostRender). `hostProcess` is the host's share of THIS frame's Process: the mounted MiniGame (`EventMgr::Process
   * @0x8acd8` -> `MiniGame_Process @0xb0818`, `bl @0x8adac`), whose Result commits `FinishMiniGame @0x89810` inside that
   * same Process. It runs after the frame-start gate (the state the frame began in) and before `tickFrame`, i.e. before
   * the TickEvent lanes and the DrawTimer arms (`EventMgr::PostRender` sb = 1 @0x8a898 behind the `[ev+0xf4] == 1` gate
   * @0x8a640; `GameFrame::PostRender` state 3 @0x9653c): a Result in the expiry frame wins, and the forced-lose arm never
   * sees the freed object.
   */
  /** @this {any} @param {any} nowMs @param {any} [ctx] @returns {any} */ tick(nowMs, { hostProcess = null } = {}) {
    // Host-injected wall clock (the `MIDASKernelManager::currentTime @0x97f68`
    // equivalent). Never `Date.now()` here; an absent clock leaves the timer
    // frozen (existing no-clock unit tests stay bit-identical).
    if (Number.isFinite(nowMs)) this.nowMs4 = nowMs;
    this.throwIfBlocked();
    this.showTitleDraw4 = null; // [P4-C27] this frame has drawn no title card yet (drawShowTitle4 below)
    this.evtSprDraw4 = null; // [P4-C29] nor an event sprite (drawEffSprite4 below)
    // `QTE::proc @0xc55ac` runs in EventMgr::Process (before PostRender/TickEvent) on the frame AFTER
    // op38 constructed the QTE, unpausing the chapter timer [gd+0x18b8] then rather than in the op38 frame.
    if (this.wait === 'qte' && this.qtePendingProc4) this.qtePendingProc4 = false;
    // [rop4-parity-saves] `GameFrame::Process` runs `AllTimerPause(0)` only
    // in state 3 (`@0x96850`); an event script (state 2) paused the timers
    // at `SetGFState(2) @0x96e74`: resolve the frame state BEFORE the
    // frame's expiry arms (they live in the state-3 draw).
    this.applyTimerGate4();
    // The tail `b Camera::ProcCamera @0xa85d8` at @0x9688c belongs to
    // `GameFrame::Process @0x9678c` STATE 3 only (`ldrsb [+0x99]; cmp #3;
    // beq @0x96830` ... `@0x9688c`): state 2 (an event script, SetGFState(2)
    // @0x88f08/@0x96e58) runs `EventMgr::Process` and returns (@0x967dc-0x967f8),
    // so a script frame ramps the camera only through the TickMovie hold arm
    // (@0x871c4, tickCamera) — never twice per frame. The state is the one at
    // the START of the frame (Process runs before the PreRender/TickEvent that
    // may end the event).
    const roomIdle = this.timerRunning4() && this.wait !== 'minigame' && this.wait !== 'qte';
    // [P4-C05] Only a FinishMiniGame of THIS frame holds the closing gate (a commit made between ticks: the miniTap /
    // miniPump seams, the VM-only harnesses, resumes at this tick's opening gate exactly as before).
    this.finishPauseInFrame4 = false;
    if (typeof hostProcess === 'function') hostProcess();
    // [P4-C05] MiniGame_Result @0xafc1c latches [this+0xe] and immediately tail-calls FinishMiniGame @0x89810 (@0xafc48)
    // in the Process phase, before PostRender's DrawTimer arms (@0x8a640 skips sb = 1 when [ev+0xf4] == 2). In VM-only use
    // (no mounted presenter's hostProcess hook), a gameplay-latched dispatch on the parked session commits its Finish here.
    if (this.wait === 'minigame' && this.minigame?.dispatches?.length > 0) {
      this.resolveMinigame(this.minigame.dispatches[0].bool);
    }
    const out = this.tickFrame();
    if (roomIdle) this.stepCameraFx4();
    else this.stepMovingCamera4();
    // [P4-C08] a pending title request waits for the camera: the frame the moving camera stops is the frame of the request
    // (EventMgr::Process @0x8ad00 steps the camera before PreRender's TickEvent asks Camera::IsCameraMoving @0x8946c).
    if (this.pendingRequest?.type === 'titleReturn') this.titleReturnDue4();
    // [P4-C29] the frame's EventMgr::PreRender after its TickEvent: DrawScreenEffect (@0x8abfc) -> DrawEffSprite @0x837d4
    this.drawEffSprite4();
    // [P4-C27] the frame's EventMgr::PostRender (@0x8a464, after PreRender's TickEvent): DrawShowTitle @0x8a540 while a card is up
    this.drawShowTitle4();
    // A script that finished inside this tick leaves state 2 next frame:
    // the timers are not charged for the script's own frames. [P4-C05] A FinishMiniGame of this frame keeps its
    // TimerPause(1) @0x89840: pauses only (AllTimerPause(0) @0x96850 is the next frame's state-3 Process).
    this.applyTimerGate4({ resume: !this.finishPauseInFrame4 });
    this.finishPauseInFrame4 = false;
    return out;
  }

  /** @this {any} @returns {any} */ tickFrame() {
    // [P4-C08] ChangeFrame(1, 0) pending: no event, clock or park runs again.
    if (this.pendingRequest?.type === 'titleReturn') return this.snapshot();
    if (this.releaseFinishedSprite()) return this.snapshot();
    if (this.tickTimer4()) return this.snapshot();
    if (this.tickInsTimerB4()) return this.snapshot();
    const battleCheck = tickFrameBattleCheck4(this);
    if (battleCheck !== TICK_FRAME_CONTINUE4) return battleCheck;
    // Camera / cursor waits precede the deferred pending-goto tail, exactly
    // as the native TickEvent-before-TickMovie order in PreRender.
    if (this.wait === 'camera') return this.tickCamera();
    if (this.wait === 'cursor') return this.tickCursor4();
    const pendingGoto = tickFramePendingGoto4(this);
    if (pendingGoto !== TICK_FRAME_CONTINUE4) return pendingGoto;
    const handler = TICK_FRAME_WAIT_HANDLERS4[this.wait];
    if (handler) return handler(this);
    return this.core.tick();
  }

  /*
   * One TickMovie frame while parked on op97's palette tone (TickMovie case 97 @0x86f10): busy `+0x764 == 0`
   * releases (@0x86d30); otherwise the hold tail @0x86e68 eats the skip byte, pumps `EventMgr::ProcEvt @0x7e0e0`
   * once (src/game/rop4/evtfx4.js - the alpha ramp +0x75e walks, the terminal frame clears +0x764/+0x768) and
   * HOLDs. The park lasts `count + 1` pumps for a ramp that has not hit its terminal arm yet.
   */
  /** @this {any} @returns {any} */ tickTone() {
    // TickMovie case 97 @0x86f10: busy `+0x764 == 0` releases (@0x86d30); else the hold tail @0x86e68 eats the
    // skip byte (`strbne 0,[+0x7c5]`), pumps ProcEvt once (@0x86e7c) and HOLDs.
    if (this.game.toneBusy4 === 0) {
      this.wait = null;
      this.pump();
      return this.snapshot();
    }
    this.skipping = false;
    evt4.evtProcEvt4(this.game.evtFx4, false);
    return this.snapshot();
  }

  /*
   * One TickMovie hold-tail pump (@0x86e68-0x86e7c) for the op95 mosaic park: eat the skip byte, one ProcEvt.
   */
  /** @this {any} @returns {any} */ tickScreenPump() {
    // the hold tail @0x86e68-0x86e7c: eat the skip byte, one ProcEvt (the mosaic arm @0x7e1a8)
    this.skipping = false;
    evt4.evtProcEvt4(this.game.evtFx4, false);
  }

  /*
   * One TickMovie frame while parked on op95's mosaic (SetMosaic token0 != 0). `TickMovie` case 95
   * `@0x86e4c`: busy `+0x764 == 0` releases (@0x86d30); gate `s8(+0x776) <= 0` releases the same way;
   * otherwise the hold tail @0x86e68 pumps ProcEvt once and HOLDs. ProcEvt's mosaic arm (`@0x7e1a8`,
   * src/game/rop4/evtfx4.js) zeroes the gate ONLY while skipping (`strbne @0x7e1b4`); a normal pump
   * decrements it by one and steps the block size - so the park lasts exactly `gate` pumps.
   */
  /** @this {any} @returns {any} */ tickScreen() {
    const g = this.game;
    if (g.toneBusy4 === 0 || s8(g.screenGate4) <= 0) {
      this.wait = null;
      this.pump();
    } else {
      this.tickScreenPump();
    }
    return this.snapshot();
  }

  /*
   * One TickMovie frame while parked on op64's cut-in timer. Replicates the
   * native state machine exactly (addresses per transition):
   * - flag `+0x358` != 0: `TickMovie @0x86da4` -> `@0x86d88` HOLD (stay
   *   parked; the skip-eat there is approximated by the tick() skip-release
   *   above, exactly like committed `hold`).
   * - flag == 0: `+0x35c` decrements per frame (`@0x86da4`); <= 0 ->
   *   `@0x87268` (`FreeCloseImage @0x81c7c`, then `@0x86df0` -> `@0x86d30`
   *   release) — free effect + release on the SAME tick. Parked ticks == the
   *   operand exactly. Skip during the count -> `@0x86e20` (still BUSY), so
   *   the count ignores skipping. Natively the flag/counter writes also come
   *   from op72's tail @0x8a220, but latch 72 routes to @0x86f20 and never
   *   polls them (dead writes — op72 needs no change).
   */
  /** @this {any} @returns {any} */ tickCutin() {
    const c = this.cutin || { flag: 0, left: 0 };
    if ((c.flag | 0) !== 0) {
      if (this.skipping) {
        this.cutin = null;
        this.wait = null;
        return this.core.tick();
      }
      return this.snapshot();
    }
    c.left = (c.left | 0) - 1;
    if (c.left > 0) return this.snapshot();
    this.effects.push({ type: 'cutinFree', mapId: this.mapId, opcode: 64, via: 'FreeCloseImage' });
    this.cutin = null;
    this.wait = null;
    this.pump();
    return this.snapshot();
  }

  /*
   * [P4-C30] An OK key let go over the cut-in's key hold: `EventMgr::KeyReleased @0x861f0` -> IsOkKey @0x86304 (0x10 / 0x1000) -> no
   * box up (IsTalkState @0x863dc false) -> @0x86438: on latch 0x40 / 0x46 with `+0x358` set, `strb r0(0),[r4,#0x358]` @0x86454 (a
   * counted cut-in ignores the key: `beq` @0x86450). The next TickMovie-64 frame counts `+0x35c` 0 -> -1 and releases (@0x86db0-@0x86dc0
   * -> @0x87268): under unicorn the release and the next op run in the frame whose update read the key. The host's keyup lane and the
   * event frame's touches call this between frames (app.js).
   * @returns true when a hold was let go.
   */
  /** @this {any} @returns {any} */ cutinKey4() {
    if (this.wait !== 'cutin' || !this.cutin || (this.cutin.flag | 0) === 0) return false;
    this.cutin.flag = 0;
    return true;
  }

  /*
   * [P4-C29] `EventMgr::LoadEvtSpr(t0, t1, t2, t3) @0x81100` (op20 @0x87a68, op21 @0x87aa4 / @0x87ac0): nothing when s8 `[+0x860]` > 1
   * (`cmp sl,#1` @0x8111c, `ble` @0x81130: a third load is dropped whole, unicorn §1.5 K). Slot = the count. `SP_LoadSpriteRes(+0x7cc +
   * 0x4c * slot, def 0x5f7 + t0, image 0x5d3 + t0)` @0x81178 loads only an EMPTY slot (`[res+0x44] != 0` returns, @0xcb098-@0xcb0b0); a
   * fresh load's SP_LoadSprite stores the frame byte `[res+0x40] := 0` (@0xcad28). Then the bytes: action t1 (@0x81184), pos t3
   * (@0x81188), id t0 (@0x8118c), type t2 (@0x81190), and count + 1 (@0x81194-@0x8119c).
   */
  /** @this {any} @param {any} t0 @param {any} t1 @param {any} t2 @param {any} t3 @returns {any} */ loadEvtSpr4(t0, t1, t2, t3) {
    const es = this.evtSpr4;
    if (!es) return;
    const n = ((es.count & 0xff) << 24) >> 24;
    // n < 0 needs a FreeEvtSpr below a zero count, i.e. InitValue's count reset over loaded slots: no port path (enterMap frees first)
    if (n > 1 || n < 0) return;
    const slot = es.slots[n];
    if (!slot.loaded) {
      slot.loaded = true;
      slot.sprite = ((t0 & 0xff) << 24) >> 24;
      slot.frame = 0;
    }
    slot.action = t1 & 0xff;
    slot.pos = t3 & 0xff;
    slot.id = t0 & 0xff;
    slot.type = t2 & 0xff;
    es.count = (es.count + 1) & 0xff;
  }

  /* [P4-C29] `EventMgr::FreeEvtSpr(k) @0x80cb4`: a loaded slot's resource goes (`SP_FreeAll` @0x80cf4 zeroes `[res+0x44]`) and the
   *  count drops (@0x80cf8-@0x80d00); its bytes stay. */
  /** @this {any} @param {any} k @returns {any} */ freeEvtSpr4(k) {
    const es = this.evtSpr4;
    if (!es || !es.slots[k].loaded) return;
    es.slots[k].loaded = false;
    es.count = (es.count - 1) & 0xff;
  }

  /* [P4-C29] `EventMgr::FreeAllSpr @0x80d10` (op18 @0x87af4, ReleaseRes @0x81cb8): nothing while `[+0x860]` == 0 (@0x80d14-@0x80d20);
   *  else FreeEvtSpr(0), FreeEvtSpr(1) and the count := 0 (@0x80d3c). */
  /** @this {any} @returns {any} */ freeAllSpr4() {
    const es = this.evtSpr4;
    if (!es || (es.count & 0xff) === 0) return;
    this.freeEvtSpr4(0);
    this.freeEvtSpr4(1);
    es.count = 0;
  }

  /* [P4-C29] `EventMgr::ChangeMotEvtSpr(t0, t1, t2) @0x7de24` (op19 @0x87ae8): every slot whose id byte equals s8 t0 (loaded or not)
   *  takes action t1, type t2 and frame 0 (slot 0 @0x7de2c-@0x7de40, slot 1 @0x7de48-@0x7de58). */
  /** @this {any} @param {any} t0 @param {any} t1 @param {any} t2 @returns {any} */ changeMotEvtSpr4(t0, t1, t2) {
    const es = this.evtSpr4;
    if (!es) return;
    const b8 = /** @param {any} v @returns {any} */ (v) => ((v & 0xff) << 24) >> 24;
    for (const slot of es.slots) {
      if (b8(t0) !== b8(slot.id)) continue;
      slot.action = t1 & 0xff;
      slot.type = t2 & 0xff;
      slot.frame = 0;
    }
  }

  /*
   * [P4-C29] `EventMgr::DrawEffSprite @0x837d4` as the frame's `EventMgr::PreRender` runs it (`bl DrawScreenEffect` @0x8abfc, whose
   * body is `b @0x837d4` @0x83b54; the only caller). PreRender reaches it in every frame a script runs - not only the cut-in ops (unicorn:
   * the op16 frames draw, §1.5 C / D) - unless: TickEvent answered 0 (`strb r0,[+0xbb]` @0x8a960, `beq` @0x8a964: no script), the skip
   * byte is up (@0x8a968-@0x8a970), a game-over roll is up (`[+0x141] != 0xff` @0x8a9ac-@0x8a9b4), the staff roll is up (`[+0x77c]`
   * @0x8a9b8-@0x8a9c0), a route select is up (`[+0x1d8] != 0xff` @0x8a9c4-@0x8a9cc), or a battle text box holds `[+0x319]`
   * (@0x8aadc-@0x8aae4). Per slot k = 0, 1 (`cmp r5,#2` @0x839a8): nothing unless loaded (@0x83810-@0x83818) and type != 0xff
   * (@0x8381c-@0x83828); the drawn frame is the action's last (SP_GetMaxFrame @0x83a08) for type 2 (@0x838a4), else the frame byte,
   * reset to 0 when past the last (@0x838d0-@0x838e4); `SP_DrawSprite(spr, action, 0, &frame, x, y, 0x12)` @0x83944 (recorded with the
   * position case; the painter computes x / y from the live camera view, effect-sprites.js evtSprPos4). Then, unless type 2
   * (@0x83948-@0x83950): frame += 1 (@0x83954-@0x83964); a type-0 slot past its last frame turns 2 (@0x8398c-@0x8399c; its
   * `[+0x788] := 0` @0x839a0 only feeds MovieSkip-20 / 21, whose ops release either way). The skip arm @0x839bc is unreachable from
   * PreRender. @returns the frame's draws in slot order, or null when it drew none.
   */
  /** @this {any} @returns {any} */ drawEffSprite4() {
    const es = this.evtSpr4;
    if (!es) return null;
    if ((this.wait === null || this.wait === undefined) && this.funcQueue.length === 0) return null; // [+0xbb] == 0 @0x8a964
    if (this.skipping) return null; // @0x8a968
    if (this.gameoverHold) return null; // [+0x141] != 0xff @0x8a9b4
    if ((this.game.staffBusy4 | 0) !== 0) return null; // [+0x77c] @0x8a9c0
    if (this.route) return null; // [+0x1d8] != 0xff @0x8a9cc
    if ((this.battleText4 | 0) !== 0) return null; // [+0x319] @0x8aae4
    const b8 = /** @param {any} v @returns {any} */ (v) => ((v & 0xff) << 24) >> 24;
    const draws = [];
    for (let k = 0; k < 2; k += 1) {
      const slot = es.slots[k];
      if (!slot.loaded || (slot.type & 0xff) === 0xff) continue;
      const action = b8(slot.action);
      const max = rop4EvtSprMaxFrame(slot.sprite, action);
      let frame;
      if ((slot.type & 0xff) === 2) {
        frame = max;
      } else {
        if (b8(slot.frame) > max) slot.frame = 0;
        frame = b8(slot.frame);
      }
      draws.push({ slot: k, sprite: slot.sprite, action, frame, pos: b8(slot.pos) });
      if (b8(slot.type) === 2) continue;
      slot.frame = (slot.frame + 1) & 0xff;
      if (b8(slot.type) !== 0) continue;
      if (b8(slot.frame) > max) slot.type = 2;
    }
    this.evtSprDraw4 = draws.length > 0 ? draws : null;
    return this.evtSprDraw4;
  }

  /* [P4-C27] `EventMgr::FreeShowTitle @0x80a28`: the sprite resource goes (`SP_FreeAll @0xca93c` @0x80a48, the host's), `+0x18d := 0`
   *  @0x80a58, then `ChangeStateShowTitle(-1)` @0x80a60: `+0x1d0 := 0` @0x7e858, `+0x18c := 0xff` @0x7e85c (the TickMovie-81 release). */
  /** @this {any} @returns {any} */ freeShowTitle4() {
    g_freeShowTitle4(this.game);
    if (this.showTitle4) {
      this.showTitle4.action = 0;
      this.showTitle4.frame = 0;
    }
  }

  /*
   * [P4-C27] `EventMgr::DrawShowTitle @0x8290c` as the frame's `EventMgr::PostRender` runs it (`bl` @0x8a540, only while `+0x18c !=
   * 0xff`, @0x8a52c-@0x8a534). PostRender returns before it when this frame's TickEvent answered 0 (`strb r0,[+0xbb]` @0x8a960, read
   * @0x8a468: no script ran) or the skip byte is up (@0x8a488). Phases 0 and 1 draw (`cmp #0x1000000; bhi` @0x8291c-@0x8292c):
   * `SP_DrawSprite_Res(+0x190, action +0x18d, sub 0, &+0x1d0, viewX, viewY + viewH, 0x12, -1, -1)` @0x82990, recorded in
   * `showTitleDraw4` for the host paint with `text` = (action == motion + 1) (@0x829b0-@0x829c0 -> SetColor / DrawText @0x82a7c-
   * @0x82ac0). Then the step: frame += 1 (@0x829ac-@0x829bc); while s8(frame) <= SP_GetMaxFrame(action, 0) (@0x829d8-@0x829e4) that is
   * all; past it phase 0 takes action := motion with ChangeStateShowTitle(1) (frame 0, phase 1; @0x82a00-@0x82a10), phase 1 frees the
   * card once motion + 1 < action (`blt` @0x82a38 -> FreeShowTitle @0x82a78), else action += 1, frame := 0 (@0x82a3c-@0x82a48).
   * Actions 0 (4 frames), m (2), m + 1 (10, the name), m + 2 (3): 19 Draws; the last one frees the card and the next frame's
   * TickMovie-81 releases (unicorn: the opening's op81 draws f364..f382 and its script ends in f383).
   * @returns the frame's Draw record, or null when the frame drew no card.
   */
  /** @this {any} @returns {any} */ drawShowTitle4() {
    const g = this.game;
    const st = this.showTitle4;
    const phase = g.showTitleBusy4 & 0xff;
    if (phase === 0xff || st === null || st === undefined) return null; // @0x8a52c-@0x8a534
    if (this.skipping) return null; // @0x8a488
    if ((this.wait === null || this.wait === undefined) && this.funcQueue.length === 0) return null; // [+0xbb] == 0 @0x8a468
    if (phase > 1) return null; // `bhi` @0x8292c -> @0x82a54: no draw and no state change (only 0 / 1 / 0xff are ever written)
    const s8Byte = /** @param {any} v @returns {any} */ (v) => ((v & 0xff) << 24) >> 24;
    const action = s8Byte(st.action);
    const frame = s8Byte(st.frame);
    const motion = s8Byte(st.motion);
    this.showTitleDraw4 = { action, frame, motion, entry: st.entry, text: motion + 1 === action };
    st.frame = (st.frame + 1) & 0xff; // @0x829ac-@0x829bc
    if (s8Byte(st.frame) <= showTitleMaxFrame4(action)) return this.showTitleDraw4; // `ble` @0x829e4
    if (phase === 0) { // @0x82a00-@0x82a10
      st.action = st.motion & 0xff;
      st.frame = 0;
      g.showTitleBusy4 = 1;
    } else if (motion + 1 < action) { // `blt` @0x82a38
      this.freeShowTitle4(); // @0x82a78
    } else { // @0x82a3c-@0x82a48
      st.action = (st.action + 1) & 0xff;
      st.frame = 0;
    }
    return this.showTitleDraw4;
  }

  /*
   * HARNESS SEAM (no live path calls it): releases op81's card at once, as if its last Draw had run (FreeShowTitle @0x80a28, then the
   * TickMovie-81 release @0x86d30). `runToIdle` and the live pump walk the card frame by frame instead (`tick` -> drawShowTitle4:
   * 19 Draws, the release in the 20th frame) [P4-C27]; the scripted VM harnesses keep this shortcut.
   */
  /** @this {any} @returns {any} */ advanceShowTitle() {
    this.throwIfBlocked();
    if (this.wait !== 'showTitle') {
      throw new Error(`advanceShowTitle: not waiting for showTitle (wait=${this.wait})`);
    }
    this.freeShowTitle4();
    this.showTitleDraw4 = null;
    this.wait = null;
    this.pump();
    return this.snapshot();
  }

  /*
   * Native cell re-tap USE arm (@0xa370c-@0xa3758):
   * Re-tapping an armed held item slot arms [gd+0x1852] := id and cursorType := 1.
   */
  /** @this {any} @param {any} slot @returns {any} */ useItemSlot(slot) {
    this.throwIfBlocked();
    const res = useItemSlot4(this.game, slot);
    if (res.used) {
      this.effects.push({
        type: 'cursorType', mapId: this.mapId,
        selected: true, item: res.item, via: 'useItemSlotReTap',
      });
    }
    return res;
  }

  /*
   * Host resolves op60's battle (models the engine verdict paths that move
   * `[evmgr+#0x320]` past the `TickMovie` case-60 release comparison
   * `> 1 @0x86e2c`: `+0x320 := 2 @0x897bc`, `3 @0x89e50`, `5 @0x897ac`,
   * `0xff @0x89758`). Values 0/1 stay parked, exactly like the native arm
   * (op60 arms 0, op59's transient 4/5 still holds under TickMovie-59).
   * Never auto-resolves: the battle runtime is the host's event frame (src/game/rop4/battle4.js, replayed against the
   * shipped code under Unicorn), so no tick releases this wait on its own while the intro runs; a raised skip flag releases
   * it in the intro states (`skipBattle`, MovieSkip case 60 `@0x86a64`).
   */
  /** @this {any} @param {any} outcome @returns {any} */ resolveBattle(outcome) {
    this.throwIfBlocked();
    if (this.wait !== 'battle') {
      throw new Error(`resolveBattle: not waiting for battle (wait=${this.wait})`);
    }
    if (!Number.isInteger(outcome) || outcome < 0 || outcome > 255) {
      throw new RangeError(`resolveBattle: outcome ${String(outcome)} outside u8 (native +0x320 byte domain)`);
    }
    this.game.battleBusy4 = outcome & 0xff;
    this.effects.push({ type: 'battleEnd', mapId: this.mapId, outcome: outcome & 0xff, via: 'resolveBattle' });
    if ((outcome & 0xff) <= 1) return this.snapshot();
    this.wait = null;
    this.pump();
    return this.snapshot();
  }

  /*
   * MovieSkip case 60 (`@0x86a64`, jump table `@0x86778 + 4 * 60`; `@0x8697c` is the stay arm of ops 22 / 44 / 59 / 68 ...,
   * NOT of 60): while the skip flag is raised and the busy byte `[evmgr+#0x320]` is still in the intro states (`<= 1`)
   * the op 60 hold releases (`ldrb r0,[+0x320]; cmp #1; movls r0,#1`), later states stay parked. The busy byte itself is
   * left as it is (the intro keeps running on the frame): the park just ends.
   */
  /** @this {any} @returns {any} */ skipBattle() {
    this.throwIfBlocked();
    if (this.wait !== 'battle') {
      throw new Error(`skipBattle: not waiting for battle (wait=${this.wait})`);
    }
    this.effects.push({ type: 'battleSkip', mapId: this.mapId, via: 'MovieSkip@0x86a64' });
    this.wait = null;
    this.pump();
    return this.snapshot();
  }

  /*
   * Host resolves op43's credits roll (models the Draw-side completion
   * `FreeStaff @0x7ff90`, which stores `[evmgr+#0x77c] := 0 @0x7ffbc` — the
   * `TickMovie` case-43 `@0x870b0` release word — as the `DrawStaff @0x81e2c`
   * completion tail `b @0x7ff90 @0x82068`). Requires the `credits` wait
   * (throws otherwise, like the sibling verbs); clears the park and keeps
   * pumping the SAME chunk (`bank:455:F0` scripts `[..., 43, ..., 72,
   * 111(35), 39]`, so op111 then runs live). Never auto-resolves: the
   * roll runtime is Draw-side, so no tick releases this wait on its own;
   * skipping releases it instead (MovieSkip slot 43 `@0x86968` — the
   * op81-bare-hold contract, unlike battle/minigame/qte).
   */
  /** @this {any} @returns {any} */ resolveCredits() {
    this.throwIfBlocked();
    if (this.wait !== 'credits') {
      throw new Error(`resolveCredits: not waiting for credits (wait=${this.wait})`);
    }
    this.game.staffBusy4 = 0;
    this.effects.push({ type: 'creditsFree', mapId: this.mapId, opcode: 43, via: 'FreeStaff' });
    this.wait = null;
    this.pump();
    return this.snapshot();
  }

  /*
   * Pack-aware room checkpoint (DGameData @0x8d90c/@0x8eb30 + CommonDGameData
   * @0x8d4a4/@0x8e26c regions, JSON-safe except the operand-keyed object
   * maps, which ride as entry arrays). Room-idle only (same contract as the
   * base exportCheckpoint: wait === null, empty queue, no pending handoff).
   * Banks the record does not persist (select +0x309, buyItems, context*)
   * are EXCLUDED — a checkpoint round-trip resets them exactly like a
   * native save/load does. Unknown-but-persisted regions ride opaque
   * (opaqueDGameBytes/opaqueCommonBytes); decoded sibling banks excluded
   * from the opaque blob (objscript/keyword/param/menu-4th/situ-B/profile lanes
   * all ride decoded). Every lane the seven diffs add is carried: situ-B,
   * menu 4th byte, save byte (op113 gd+0x187E), showTitle busy, ins-timer words + latch, obj maps,
   * profile bank (op117 gd+0x2ce), pass-char s16 block (op40 gd+0x16B8).
   * H1 closes four more native-persisted lanes the old export dropped:
   * `itemSlots` (the 32-byte Item record — `FS_SaveItemData @0x8e7f0`,
   * called for real at `bl @0x8e7f0 @0x8efdc`; reinstalled by `FS_LoadItemData
   * @0x8f6a0` at load step 4 `@0x8fdb8`; the 16 x s16 cells with -1 free
   * markers, `Item::SaveData @0xa4528`/`LoadData @0xa44e0`), `heroChar`
   * (DGame +0x02 `@0x8ebb8/@0x8ebc4` save, `strb [gd] @0x8d9bc` load),
   * `passCharBytes4` (DGame +0x58 len 3, `@0x8ece8-ff` save /
   * `@0x8db08-1c` load — the gd+0x05..07 2-bit pass-char bank op37 writes
   * and op13's `GetCountEnableChar @0x9027c` reads), and `insTimerB4` (the
   * DGame remaining-u64 + event byte `@0x8ec88-0x8ecb8` with the
   * load-side `InsTimerOn` re-arm `@0x8d8ec/@0x8ddc0`). The KGame record
   * (`kgame4`) persists per-slot play time (`[gd+0x1890]`) and all-clear
   * flag (`[gd+0x192E]`): saved via `FS_SaveSGameData @0x8ef00` (symbol is a
   * misnomer; called by `FS_SaveGameData @0x8efe8` & `FS_SaveDataType(4)
   * @0x8f0a0`) and restored via `FS_LoadKGameData @0x8f820`.
   */
  /** @this {any} @returns {any} */ exportRoP4Checkpoint() {
    this.throwIfBlocked();
    if (this.wait !== null || this.funcQueue.length > 0) {
      throw new Error(`exportRoP4Checkpoint: room not idle (wait=${this.wait}, queued=${this.funcQueue.length})`);
    }
    if (this.pendingRequest !== null || this.pendingMapId !== null) {
      throw new Error('exportRoP4Checkpoint: pending handoff or transition in flight');
    }
    const g = this.game;
    // QuickSave::Init `AllTimerPause(1) @0xc6124` ran before every save: the
    // live segments are folded into the elapsed cells the record reads.
    this.foldTimersForSave4();
    const u8Checked = /** @param {any} v @param {any} label @returns {any} */ (v, label) => {
      if (!Number.isInteger(v) || v < 0 || v > 255) throw new RangeError(`exportRoP4Checkpoint: ${label} must be a u8, got ${String(v)}`);
      return v;
    };
    const bytes = /** @param {any} arr @param {any} label @returns {any} */ (arr, label) => {
      if (!Array.isArray(arr)) throw new TypeError(`exportRoP4Checkpoint: ${label} must be a byte array`);
      return arr.map(/** @param {any} v @returns {any} */ (v) => u8Checked(v, label));
    };
    const entriesOf = /** @param {any} map @param {any} label @returns {any} */ (map, label) => {
      if (!(map instanceof Map)) throw new TypeError(`exportRoP4Checkpoint: ${label} must be a Map`);
      return [...map.entries()].map(/** @param {any} ctx @returns {any} */ ([k, v]) => {
        if (typeof k !== 'string') throw new TypeError(`exportRoP4Checkpoint: ${label} key must be a string`);
        return [k, u8Checked(v, `${label}[${k}]`)];
      });
    };
    if (!Array.isArray(g.menuFlags4) || g.menuFlags4.length !== 3) {
      throw new TypeError('exportRoP4Checkpoint: menuFlags4 must be the 3-lane triple');
    }
    return {
      version: 1,
      kind: 'room-checkpoint-rop4',
      mapId: this.mapId,
      eventBytes: bytes(g.eventBytes ?? [], 'eventBytes'),
      situBytes4: bytes(g.situBytes4 ?? [], 'situBytes4'),
      situBBytes: bytes(g.situBBytes4 ?? [], 'situBBytes'), // gd+0x376 raw (SlotEvent+0x02/DGame+0x106)
      charBytes4: bytes(g.charBytes4 ?? [], 'charBytes4'),
      charMirrorBytes4: bytes(g.charMirrorBytes4 ?? [], 'charMirrorBytes4'),
      keywordBytes4: bytes(g.keywordBytes4 ?? [], 'keywordBytes4'),
      profileBytes4: bytes(g.profileBytes4 ?? [], 'profileBytes4'), // gd+0x2ce raw (90 2-bit ids -> 23 B)
      paramBytes4: (() => {
        const arr = g.paramBytes4 ?? [];
        if (!Array.isArray(arr) || arr.length !== ROP4_PARAM_CELL_COUNT) {
          throw new TypeError(`exportRoP4Checkpoint: paramBytes4 must hold exactly ${ROP4_PARAM_CELL_COUNT} s8 cells`);
        }
        return arr.map(/** @param {any} v @returns {any} */ (v) => {
          if (!Number.isInteger(v) || v < -128 || v > 255) {
            throw new RangeError(`exportRoP4Checkpoint: paramBytes4 cell must be an s8/u8 byte, got ${String(v)}`);
          }
          return v;
        });
      })(),
      endings: [...this.profile.endings],
      menuBytes: [...g.menuFlags4.map(/** @param {any} v @returns {any} */ (v) => u8Checked(v, 'menuBytes')), u8Checked(g.menuByte4, 'menuBytes[3]')], // gd+0x1878..0x187B tail DGame+0x157D..0x1580
      saveByte4: u8Checked(g.saveByte4, 'saveByte4'), // gd+0x187E (op113 writer; DGame lane restored @0x8da8c-8aa4)
      showTitleBusy4: u8Checked(g.showTitleBusy4, 'showTitleBusy4'),
      insTimer4: this.timerRecord4(), // DGame remaining-u64 @+0xf (GetTimerLimit @0x914d0) + show @+0xe + dur @+0x37 + evt @+0x39
      insTimerB4: this.insTimerB4Record(), // DGame remaining-u64 @+0x3d + event byte @+0x45 (@0x8ec88/@0x8ecb8)
      heroChar: u8Checked(g.heroChar, 'heroChar'), // DGame +0x02 (gd+0, `SetHeroChar @0x901d8`)
      // [P4-A10] cGVar+6, the chosen episode part (DGame +0xb): `RunEpBuyEvent @0x88f3c` writes
      // it, `FS_SaveDGameData @0x8ebb0..8ebc8` stores it, `FS_LoadDGameData @0x8d9c0..8d9c4`
      // restores it (the scene-48 EP2/EP3 choice, op22 parts 1/2).
      epBuyPart4: u8Checked(this.epBuyPart4, 'epBuyPart4'),
      // [p4-H10] V2-D1: the KGame record (gd+0x1890 play-time u64 + gd+0x192E
      // id-36 all-clear byte). Per-slot run record = `FS_SaveSGameData @0x8ef00`
      // save / `FS_LoadKGameData @0x8f820` load (the save side the V2 audit
      // called UNKNOWN; re-derived, see state4.js createRoP4KGame cites).
      kgame4: this.kgame4Record(),
      passCharBytes4: (() => {
        // DGame +0x58 len 3 (gd+0x05/06/07, `@0x8ece8`): the op37 2-bit bank.
        const arr = g.passCharBytes4 ?? [];
        if (!Array.isArray(arr) || arr.length > 3) {
          throw new TypeError(`exportRoP4Checkpoint: passCharBytes4 exceeds the 3-byte record lane (+0x58..+0x5A), got ${Array.isArray(arr) ? arr.length : typeof arr}`);
        }
        return [0, 1, 2].map(/** @param {any} i @returns {any} */ (i) => u8Checked(arr[i] ?? 0, 'passCharBytes4'));
      })(),
      itemSlots: (() => {
        const cells = serializeItemBag4(g); // 16 x s16 (held ids then -1 padding)
        return cells.map(/** @param {any} v @returns {any} */ (v) => {
          if (!Number.isInteger(v) || v < -1 || v > 255) {
            throw new RangeError(`exportRoP4Checkpoint: itemSlots cell must be -1 or a u8 id, got ${String(v)}`);
          }
          return v;
        });
      })(),
      timerLatch4: (() => {
        if (!Number.isInteger(g.timerLatch4)) throw new TypeError('exportRoP4Checkpoint: timerLatch4 must be an integer');
        return g.timerLatch4;
      })(),
      objSwitch4: entriesOf(g.objSwitch4 ?? new Map(), 'objSwitch4'),
      objMotion4: entriesOf(g.objMotion4 ?? new Map(), 'objMotion4'),
      // DGame +0x1554..+0x1558 (gd+0x58..0x5c): the five Timeline tab switches (`SetSwitchTimeCharOn @0x9019c`, op28);
      // the load restores them as `== 1` booleans (`@0x8dc68-0x8dcfc`).
      timeSwitches4: (() => {
        const arr = Array.isArray(g.timeSwitches4) ? g.timeSwitches4 : [];
        return [0, 1, 2, 3, 4].map(/** @param {any} i @returns {any} */ (i) => (arr[i] === 1 ? 1 : 0));
      })(),
      // DGame gd+0x187c / gd+0x187d (`SetTimeLineSelect @0x90f8c`): raw bytes, the Timeline cursor's start cell.
      timelineSel4: (() => {
        const arr = Array.isArray(g.timelineSel4) ? g.timelineSel4 : [0, 0];
        return [u8Checked(arr[0] ?? 0, 'timelineSel4'), u8Checked(arr[1] ?? 0, 'timelineSel4')];
      })(),
      passChar4: (() => {
        const arr = g.passChar4 ?? [];
        if (!Array.isArray(arr) || arr.length !== ROP4_PASSCHAR_CELL_COUNT) {
          throw new TypeError(`exportRoP4Checkpoint: passChar4 must hold exactly ${ROP4_PASSCHAR_CELL_COUNT} s16 cells`);
        }
        return arr.map(/** @param {any} v @returns {any} */ (v) => {
          if (!Number.isInteger(v) || v < -32768 || v > 32767) {
            throw new RangeError(`exportRoP4Checkpoint: passChar4 cell must be an s16, got ${String(v)}`);
          }
          return v;
        });
      })(),
      // DGame +0x1559 len 36 (gd+8..0x2b): the event costume bank op24 writes (`FS_SaveDGameData @0x8eb30`, raw bytes; the mode bytes
      // gd+0x187f+c are in no record).
      eventCostume4: (() => {
        const arr = Array.isArray(g.eventCostume4) ? g.eventCostume4 : [];
        return Array.from({ length: 36 }, /** @param {any} _ @param {any} i @returns {any} */ (_, i) => u8Checked(arr[i] ?? 0, 'eventCostume4'));
      })(),
      opaqueDGameBytes: bytes(g.opaqueDGameBytes ?? [], 'opaqueDGame'),
      opaqueCommonBytes: bytes(g.opaqueCommonBytes ?? [], 'opaqueCommon'),
    };
  }

  /*
   * Restore an exportRoP4Checkpoint payload: room idle required (throws
   * `room busy (wait=…)` otherwise, RoP2 precedent), known mapId
   * (decode-or-throw), every bank restored wholesale (native full-restore
   * semantics — NO merge), endings bits-on-only merge (a continue never
   * relocks), then the entry chunk runs to settle (entry rebuilds every
   * run-local container from the restored banks). Fail closed on any lane:
   * u8 domain per byte, exact param length 15, keyword length within the
   * 0x33 record width, endings against the 11-byte native record width
   * (NOT the shared-profile 5-byte shape).
   */
  /** @this {any} @param {any} data @returns {any} */ importRoP4Checkpoint(data) {
    assertCheckpointPreconditions(this, data);
    const g = this.game;
    importCheckpointCoreBanks(g, data);
    this.installTimerRecord4(data.insTimer4 === undefined ? null : data.insTimer4);
    this.installInsTimerB4Record(data.insTimerB4 === undefined ? null : data.insTimerB4);
    // [p4-H10] V2-D1: restore the KGame record (FS_LoadKGameData @0x8f820 →
    // strd [gd+0x1890] + strb [gd+0x192E]). A legacy record without the lane
    // re-defaults both (the FS_InitKGameData @0x8f748 zero install on a read
    // miss, `beq @0x8f8cc` → `bl @0x8f748`).
    this.installKGame4Record(data.kgame4 === undefined ? null : data.kgame4);
    // FS_LoadDataType(1) ends with `GameData::StartPlayTime @0x8fddc`.
    this.startPlayTime4();
    // DGame +0x02 (gd+0 hero byte, load `strb [gd] @0x8d9bc`): s8 view (the
    // port cell keeps op28's signed form; the record byte is unsigned).
    g.heroChar = s8(checkpointU8(data.heroChar === undefined ? 0 : data.heroChar, 'heroChar'));
    // DGame +0xb (cGVar+6 episode part, load @0x8d9c0..8d9c4): a legacy v1 record without
    // the lane is the zero install (byte 0) — never the importing session's live part.
    this.epBuyPart4 = data.epBuyPart4 === undefined ? 0 : checkpointU8(data.epBuyPart4, 'epBuyPart4');
    importCheckpointTailLanes(g, data);
    extendRoP4State(g);
    mergeProfileEndings(this.profile, { endings: data.endings }, this.endingLayout);
    this.route = null;
    this.rop4PendingGoto = null;
    this.effects.push({ type: 'checkpointLoad', mapId: data.mapId });
    this.enterMap(data.mapId);
    return this.snapshot();
  }

  /*
   * The SLOT-EVENT record — the chapter CHECKPOINT (`FS_SaveSlotEventData
   * @0x8e870`, written by `QuickSave::ProcessSave` mode 5 = op42(0) via
   * `FS_SaveDataType(5) @0x8f028 -> @0x8f084`; re-installed by
   * `FS_LoadEventData @0x8d904 -> FS_LoadSlotEventData @0x8d600`, mode 6 =
   * op42(nonzero)). It is NOT the DGame record: exactly these banks —
   * map (`_cGVar+0`, `@0x8e8ec`), situ `gd+0x36e` x8 (`@0x8ed..`/`@0x8e8f4`),
   * situ-B `gd+0x376` x0x17, event bits `gd+0x5d` x0xa3, the six object
   * show/state lanes + the two motion lanes (`gd+0x38d/0x550/0xc59/0xd3b/
   * 0x10c0/0x1131/0x14b6/0x1598`), the 15 param cells `gd+0x2fa`, the Item
   * record, the 165 pass-char halfwords `gd+0x16b8`, the chapter timer
   * (show byte `[+0x18b9]`, `GetTimerLimit @0x914d0` = limit - elapsed,
   * dur `[+0x189a]`, evt `[+0x189c]`) and the ins-timer
   * (`GetInsTimerLimit @0x915a0`, evt `[+0x190c]`). Keyword / profile /
   * ending / char / hero / select / menu banks are NOT in it (they live in
   * the Common and DGame records) so a checkpoint reload never revokes them.
   * Room-idle gate like the checkpoint export; the timers are folded first
   * (QuickSave::Init `AllTimerPause(1) @0xc6124`).
   */
  /** @this {any} @returns {any} */ exportRoP4SlotEvent() {
    this.throwIfBlocked();
    const g = this.game;
    const now = Number.isFinite(this.nowMs4) ? this.nowMs4 : 0;
    const clock = this.clock4();
    clk4.timerPause(clock, 1, now);
    clk4.insTimerPause(clock, 1, now);
    const bytes = /** @param {any} arr @param {any} label @returns {any} */ (arr, label) => {
      if (!Array.isArray(arr)) throw new TypeError(`exportRoP4SlotEvent: ${label} must be a byte array`);
      return arr.map(/** @param {any} v @returns {any} */ (v) => {
        if (!Number.isInteger(v) || v < 0 || v > 255) throw new RangeError(`exportRoP4SlotEvent: ${label} must hold u8 bytes, got ${String(v)}`);
        return v;
      });
    };
    const entries = /** @param {any} map @param {any} label @returns {any} */ (map, label) => {
      if (!(map instanceof Map)) throw new TypeError(`exportRoP4SlotEvent: ${label} must be a Map`);
      return [...map.entries()].map(/** @param {any} ctx @returns {any} */ ([k, v]) => [k, v]);
    };
    return {
      version: 1,
      kind: 'slot-event-rop4',
      mapId: this.mapId,
      eventBytes: bytes(g.eventBytes ?? [], 'eventBytes'),
      situBytes4: bytes(g.situBytes4 ?? [], 'situBytes4'),
      situBBytes: bytes(g.situBBytes4 ?? [], 'situBBytes'),
      paramBytes4: [...(g.paramBytes4 ?? [])],
      objSwitch4: entries(g.objSwitch4 ?? new Map(), 'objSwitch4'),
      objMotion4: entries(g.objMotion4 ?? new Map(), 'objMotion4'),
      itemSlots: serializeItemBag4(g),
      passChar4: [...(g.passChar4 ?? [])],
      timer: {
        show: this.timerShow4 ? 1 : 0,
        limitMs: Math.max(0, clk4.timerLimit(clock)),
        durSs: g.insTimer4?.durSs ?? -1,
        expiryEvt: (g.insTimer4?.expiryEvt ?? 0xff) & 0xff,
      },
      insTimer: {
        limitMs: Math.max(0, clk4.insTimerLimit(clock)),
        eventId: g.insTimerB4?.eventId ?? -1,
      },
    };
  }

  /*
   * `FS_LoadSlotEventData @0x8d600`: install the checkpoint lanes (and ONLY
   * those), re-arm the chapter timer (`TimerOn(limit, show) @0x8d86c`, then
   * dur / evt `@0x8d888/@0x8d8a4`) and, iff the saved ins-timer is non-zero,
   * `InsTimerOn @0x8d8ec` (a zero ins-timer record leaves the live one
   * untouched — there is no InsTimerOff on that path), then re-enter the
   * map (`SetGFState(1)` reload, `QuickSave::ProcessSave @0xc5ec4`).
   * A missing record is the caller's no-op (`beq @0x8d8c0` early return);
   * the reload still re-enters the CURRENT map.
   */
  /** @this {any} @param {any} rec @returns {any} */ importRoP4SlotEvent(rec) {
    this.throwIfBlocked();
    if (rec === null || typeof rec !== 'object' || rec.kind !== 'slot-event-rop4' || rec.version !== 1) {
      throw new TypeError(`importRoP4SlotEvent: unsupported record ${rec?.kind ?? 'missing'} v${rec?.version ?? 'missing'}`);
    }
    if (!this.mapsById.has(rec.mapId)) throw new RangeError(`importRoP4SlotEvent: unknown map ${rec.mapId}`);
    const u8c = /** @param {any} v @param {any} label @returns {any} */ (v, label) => {
      if (!Number.isInteger(v) || v < 0 || v > 255) throw new RangeError(`importRoP4SlotEvent: ${label} must be a u8, got ${String(v)}`);
      return v;
    };
    const bytes = /** @param {any} arr @param {any} label @param {any} maxLen @returns {any} */ (arr, label, maxLen = null) => {
      if (!Array.isArray(arr)) throw new TypeError(`importRoP4SlotEvent: ${label} must be a byte array`);
      if (maxLen !== null && arr.length > maxLen) throw new RangeError(`importRoP4SlotEvent: ${label} holds ${arr.length} bytes, past ${maxLen}`);
      return arr.map(/** @param {any} v @returns {any} */ (v) => u8c(v, label));
    };
    if (!Array.isArray(rec.paramBytes4) || rec.paramBytes4.length !== ROP4_PARAM_CELL_COUNT) {
      throw new TypeError(`importRoP4SlotEvent: paramBytes4 must hold exactly ${ROP4_PARAM_CELL_COUNT} cells`);
    }
    if (!Array.isArray(rec.passChar4) || rec.passChar4.length !== ROP4_PASSCHAR_CELL_COUNT) {
      throw new TypeError(`importRoP4SlotEvent: passChar4 must hold exactly ${ROP4_PASSCHAR_CELL_COUNT} s16 cells`);
    }
    const toMap = /** @param {any} arr @param {any} label @returns {any} */ (arr, label) => {
      if (!Array.isArray(arr)) throw new TypeError(`importRoP4SlotEvent: ${label} must be an entry array`);
      return new Map(arr.map(/** @param {any} ctx @returns {any} */ ([k, v]) => {
        if (typeof k !== 'string') throw new TypeError(`importRoP4SlotEvent: ${label} key must be a string`);
        return [k, u8c(v, `${label}[${k}]`)];
      }));
    };
    const g = this.game;
    g.eventBytes = bytes(rec.eventBytes ?? [], 'eventBytes');
    g.situBytes4 = bytes(rec.situBytes4 ?? [], 'situBytes4');
    g.situBBytes4 = bytes(rec.situBBytes ?? [], 'situBBytes', 0x17);
    g.paramBytes4 = rec.paramBytes4.map(/** @param {any} v @returns {any} */ (v) => {
      if (!Number.isInteger(v) || v < -128 || v > 255) throw new RangeError(`importRoP4SlotEvent: paramBytes4 cell must be an s8/u8 byte, got ${String(v)}`);
      return v;
    });
    g.objSwitch4 = toMap(rec.objSwitch4, 'objSwitch4');
    g.objMotion4 = toMap(rec.objMotion4, 'objMotion4');
    installItemBag4(g, rec.itemSlots ?? [], 'itemSlots');
    g.passChar4 = rec.passChar4.map(/** @param {any} v @returns {any} */ (v) => {
      if (!Number.isInteger(v) || v < -32768 || v > 32767) throw new RangeError(`importRoP4SlotEvent: passChar4 cell must be an s16, got ${String(v)}`);
      return v;
    });
    const now = Number.isFinite(this.nowMs4) ? this.nowMs4 : 0;
    const clock = this.clock4();
    const tm = rec.timer ?? { show: 0, limitMs: 0, durSs: -1, expiryEvt: 0xff };
    // `strb show==1 -> [+0x18b9]` then TimerOn(limit, show) (re-arms PAUSED).
    clk4.timerOn(clock, tm.limitMs, tm.show === 1 ? 1 : 0, now);
    g.insTimer4.durSs = tm.durSs;
    g.insTimer4.expiryEvt = tm.expiryEvt & 0xff;
    this.syncTimerArmed4();
    g.timerLatch4 = -1;
    const it = rec.insTimer ?? { limitMs: 0, eventId: -1 };
    if (it.limitMs > 0) {
      clk4.insTimerOn(clock, it.limitMs, it.eventId & 0xff, now);
      if (!Number.isFinite(this.nowMs4)) g.insTimerB4.stampMs = null;
    }
    extendRoP4State(g);
    this.route = null;
    this.rop4PendingGoto = null;
    this.effects.push({ type: 'slotEventLoad', mapId: rec.mapId });
    this.funcQueue = [];
    this.wait = null;
    this.enterMap(rec.mapId);
    return this.snapshot();
  }

  /*
   * Validated JSON-safe profile export for host persistence: 11 ending
   * bytes (Common+0x01 `@0x8e2c4` memcpy len 0xB) and the live option row.
   * The shared exportProfile validator is NOT used (its 5-byte-ending
   * shape is RoP1's — same reason RoP2 bypasses it).
   */
  /** @this {any} @returns {any} */ exportRoP4Profile() {
    this.throwIfBlocked();
    return {
      version: PROFILE_VERSION,
      endings: [...this.profile.endings],
      options: [...this.profile.options],
      // [rop4-parity-saves] the global Common record (cdg_h) — every lane the native writes.
      common: this.exportRoP4Common(),
    };
  }

  /*
   * The COMMON record image (`FS_SaveCommonDGameData @0x8e26c`, 0x6a bytes) of the live lanes.
   * Layout + vector proof in src/game/rop4/common4.js.
   */
  /** @this {any} @returns {any} */ exportRoP4Common() {
    const g = this.game;
    return common4.encodeCommon4({
      compPercent: g.compPercent4,
      endings: this.profile.endings,
      mission: g.missionBytes4,
      charMirror: g.charMirrorBytes4,
      profile: g.profileBytes4,
      keyword: g.keywordBytes4,
      miniMap: g.miniMapBytes4,
      counters: g.counterBytes4,
    });
  }

  /*
   * `FS_LoadCommonDGameData @0x8d4a4`: overwrite every Common lane from the record (memcpy / strh /
   * strb — NO merge: the global file is the truth, `FS_LoadDataType` mode 1 calls it AFTER the DGame
   * record). The ending bank is the profile's 11-byte bank.
   */
  /** @this {any} @param {any} record @returns {any} */ installRoP4Common(record) {
    this.throwIfBlocked();
    const lanes = common4.decodeCommon4(record);
    const g = this.game;
    this.profile.endings.splice(0, this.profile.endings.length, ...lanes.endings);
    g.missionBytes4 = [...lanes.mission];
    g.charMirrorBytes4 = [...lanes.charMirror];
    g.profileBytes4 = [...lanes.profile];
    g.keywordBytes4 = [...lanes.keyword];
    g.miniMapBytes4 = [...lanes.miniMap];
    g.compPercent4 = lanes.compPercent;
    g.counterBytes4 = [...lanes.counters];
    return this;
  }

  /* `FS_InitCommonDGameData @0x8ced0`: every Common lane back to zero (the all-clear byte is KGame's). */
  /** @this {any} @returns {any} */ initRoP4Common() {
    this.throwIfBlocked();
    return this.installRoP4Common(new Array(common4.ROP4_COMMON_RECORD_BYTES).fill(0));
  }

  /*
   * The New Game tail of `FS_InitDGameData @0x8f8e8`: after the DGame lanes are zeroed it draws
   * `UM_Rand(0, 2) @0x8fbac` (`mov r0,#0; mov r1,#2 @0x8fb70-0x8fb74`) and latches ONE of the event
   * switches 0x320 / 0x321 / 0x322 (`SetSwitchEvent @0x8fc1c/@0x8fc34/@0x8fc48`): scene 43's cond 6 and
   * the MicroScope / KeyPad-9 launch data read it. Only the New Game path calls it (Continue loads the
   * DGame record instead). Uses `umRand4` by default, or an optional injected RNG (`(lo, hi) => int`
   * like `umRand4`, or 0-arg `() => float` in `[0, 1)`).
   */
  /** @this {any} @param {any} rand @returns {any} */ initNewGame4(rand = null) {
    let r;
    if (typeof rand === 'function') {
      r = rand.length >= 2 ? rand(0, 2) : Math.min(2, Math.max(0, Math.floor(rand() * 3)));
    } else {
      r = this._randIn4(0, 2);
    }
    setSwitchEvent(this.game, 0x320 + r, 1);
    // FS_InitDGameData @0x8f8e8 `memset(gd + 0x38d, 0xff, 0x1c3)` (`@0x8fa88-0x8faa0`):
    // a New Game turns EVERY colAni show bit ON (unlike GameData::InitGameData @0x93810,
    // which leaves 0x38d at 0 — the parity vm/boot shape `extendRoP4State` still models).
    // The lane is modelled compactly by the marker entry inside the existing objSwitch4
    // Map (a ROP4_SAVED_LANES member), so no lane key is added and every explicit
    // `0x38d:<bit>` script write still wins (getObjSwitch4 checks it first). The memset
    // rewrites the whole lane, so earlier explicit hides are cleared here.
    const bank = this.game.objSwitch4;
    for (const key of [...bank.keys()]) if (key.startsWith('0x38d:')) bank.delete(key);
    bank.set(ROP4_COLANI_DEFAULT_ON_KEY, 1);
    // `Scene::ObjectAutoSet @0xa7ba0` loads the live colAni / ncolAni records from the
    // GameData bits at every scene load, i.e. AFTER FS_InitDGameData on the New Game path.
    // When a scene is already materialised (a test/host that built Objects before this
    // call), refresh its records from the freshly initialised bits.
    const map = this.mapsById?.get?.(this.mapId);
    if (this.objects4 && map && Number.isInteger(map.mapFile)
      && (this.game.contextFlag | 0) === 0 && map.mapFile <= 0xb4) {
      objectAutoSet4(this.objects4, objectBitsFor4(this.game, map.mapFile));
    }
    // FS_InitDGameData @0x8f8e8 also zeroes gd+2..0x2b: the event costume bank (Unicorn: tests/rop4-parity-notebook-costume-save); the mode
    // bytes gd+0x187f.. are in none of the Init functions (a New Game keeps them)
    this.game.eventCostume4.fill(0);
    return r;
  }

  /*
   * The Cash record's three buy bytes (`FS_SaveCashData @0x8e5e4`): `gd+0x1845` (extra save slots),
   * `gd+0x1846` (bonus-granted flags), `gd+0x1847` (the two cond-0 flags of scene 0 = `buyItems`).
   */
  /** @this {any} @returns {any} */ cashBytes4() {
    const g = this.game;
    return [(g.buyFlagCash4 ?? 0) & 0xff, (g.buyBonus4 ?? 0) & 0xff,
      (g.buyItems?.[0] === 1 ? 1 : 0) | (g.buyItems?.[1] === 1 ? 2 : 0)];
  }

  /*
   * `FS_LoadCashData @0x8e6c4`: install the three buy bytes from the stored Cash record, or — when the file is
   * missing — the default install (`FS_InitCashData @0x8cfe0` + `SetBuyItem(2, 0, 1) @0x8e7d0`: bit 0 of
   * `gd+0x1847` set on every fresh device, so scene 0's gate takes F1 -> scene 48). `FS_LoadDataType`
   * calls it for New Game `@0x8fd4c` and Continue `@0x8fdc8`, `TitleFrame::LoadDataFile @0xcccac` at boot.
   * Returns true when the default was installed (the caller then persists it, `@0x8e7d8`).
   */
  /** @this {any} @param {any} bytes @param {any} have @returns {any} */ installCash4(bytes = null, have = null) {
    const g = this.game;
    const fresh = !Array.isArray(bytes) || bytes.length < 3;
    const cash = fresh ? bonus4.defaultCash4() : bytes.slice(0, 3).map(/** @param {any} v @returns {any} */ (v) => v & 0xff);
    g.buyFlagCash4 = cash[0];
    g.buyBonus4 = cash[1];
    g.buyItems = [cash[2] & 1, (cash[2] >> 1) & 1];
    // The 35 unlock bytes gd+0x1802 ride the same record (`@0x8e77c`; FS_InitCashData @0x8d014 zeroes them): a call that hands none keeps
    // the live bank (the bonus / collect paths re-install their three bytes without touching it), a fresh install zeroes it
    if (Array.isArray(have) || fresh) {
      for (let i = 0; i < 35; i += 1) g.costumeHave4[i] = Array.isArray(have) ? (have[i] ?? 0) & 0xff : 0;
    }
    return fresh;
  }

  /* The Cash record's 35 costume unlock bytes (gd+0x1802..0x1824; `GetHaveCostume @0x9136c` bits). */
  /** @this {any} @returns {any} */ cashHave4() { return this.game.costumeHave4.slice(0, 35); }

  /* `FS_SaveCostumeData @0x8e0c0`: the 36-byte equip bank gd+0x2c. */
  /** @this {any} @returns {any} */ costumeBytes4() { return this.game.costumeEquip4.slice(0, 36); }

  /* `FS_LoadCostumeData @0x8d3e0`: the stored equip bank, or (no file) `FS_InitCostumeData @0x8ce88`: zero. In place. */
  /** @this {any} @param {any} bytes @returns {any} */ installCostume4(bytes = null) {
    const g = this.game;
    for (let i = 0; i < 36; i += 1) g.costumeEquip4[i] = Array.isArray(bytes) ? (bytes[i] ?? 0) & 0xff : 0;
  }

  /*
   * `CharMenu::CM_CheckCollectBonus @0x4ff4c` -> `GameData::CheckCollectBonus @0x92b24` (title-side, the
   * in-game flag clear): awards missions 20 / 21 / 22 (+23) for a complete profile / keyword / ending
   * collection. Returns `{ bits, popups }` (the s8 award set the char menu turns into its popup list).
   */
  /** @this {any} @returns {any} */ checkCollectBonus4() {
    const g = this.game;
    /** @type {any} */ const popups = [];
    const cash = this.cashBytes4();
    const state = {
      profile: g.profileBytes4, keyword: g.keywordBytes4, ending: this.profile.endings, mission: g.missionBytes4,
      kwCount: ROP4_KEYWORD_COUNT, endCount: 40, cash, inGame: this.inGame4 !== false, popups,
    };
    const bits = bonus4.checkCollectBonus4(state, { patchPolicy: this.patchPolicy });
    this.installCash4(cash);
    for (const [kind, ident] of popups) {
      if (!Array.isArray(this.collectPopups4)) this.collectPopups4 = [];
      this.collectPopups4.push({ kind, id: ident });
    }
    return { bits, popups };
  }

  /*
   * `GameData::InsertBonusItemInInventory @0x91618` (`NewLoad::NL_UseSlot`, after `FS_LoadDataType`): the bonus
   * items 174..177 for the completed collections. `save` is `FS_SaveDataType(1) @0x8f028` (the Cash record);
   * returns the number of saves it requested.
   */
  /** @this {any} @param {any} save @returns {any} */ insertBonusItemInInventory4(save = () => {}) {
    const g = this.game;
    const cash = this.cashBytes4();
    const n = bonus4.insertBonusItems4({
      mission: g.missionBytes4, cash, game: g, save: () => { this.installCash4(cash); save(this.cashBytes4()); },
    });
    this.installCash4(cash);
    return n;
  }

  /*
   * `GameData::GetCostume(b, c, k) @0x9110c` over the session's costume banks (costume4.js; 20800 seeded native calls): `b` true = the
   * in-game reader EventMgr::LoadFace @0x82e10 / LoadRouteChr @0x82ae0 use (mode byte gd+0x187f+c == 2 reads the event bank, event switch
   * 107 gives character 0 part 3 the dummy 6), false = the hub / page reader (CharMenu::LoadCharSpr, CPL_LoadCharSpr). Returns the s8
   * costume number added to `SP_GetCharGbmIdx(c, k)`.
   */
  /** @this {any} @param {any} b @param {any} c @param {any} k @returns {any} */ getCostume4(b, c, k) {
    const g = this.game;
    return getCostume4(g, b, c, k, common4.getBit4(g.eventBytes ?? [], ROP4_COSTUME_SWITCH) !== 0);
  }

  /* The env reader of the event frame: `GetCostume(true, c, k)` (LoadFace / LoadRouteChr). */
  /** @this {any} @param {any} k @param {any} c @returns {any} */ costume4(k, c) { return this.getCostume4(true, c, k); }

  /* `GameFrame::SetCollectPopup(kind, id) @0x95d6c`: the card the HUD frame (frames/collectpopup.js) shows; the host drains `collectPopups4`. */
  /** @this {any} @param {any} kind @param {any} id @returns {any} */ queueCollect4(kind, id) {
    if (!Array.isArray(this.collectPopups4)) this.collectPopups4 = [];
    this.collectPopups4.push({ kind, id });
  }

  /*
   * `GameData::SetMissionSwitch(id, value) @0x92a48` over the Common mission bank (bits at gd+0x167a).
   * Returns the collect popups it queued (`[4, id]` each, iff the in-game flag `[_cGVar+0xa]` is set);
   * they are also appended to `this.collectPopups4` for the host's popup painter to drain.
   */
  /** @this {any} @param {any} id @param {any} value @returns {any} */ setMissionSwitch4(id, value = 1) {
    const popups = common4.setMissionSwitch4(this.game.missionBytes4, id, value, { inGame: this.inGame4 !== false });
    if (popups.length > 0) {
      if (!Array.isArray(this.collectPopups4)) this.collectPopups4 = [];
      for (const [kind, ident] of popups) this.collectPopups4.push({ kind, id: ident });
    }
    return popups;
  }

  /* `GameData::SetMiniMapSwitch(id, value) @0x92dfc` (`MiniMap::Init @0xb4804` stamps the opened room). */
  /** @this {any} @param {any} id @param {any} value @returns {any} */ setMiniMapSwitch4(id, value = 1) {
    const g = this.game;
    const out = common4.setMiniMapSwitch4(g.miniMapBytes4, g.missionBytes4, id, value, { inGame: this.inGame4 !== false });
    if (out.popups.length > 0) {
      if (!Array.isArray(this.collectPopups4)) this.collectPopups4 = [];
      for (const [kind, ident] of out.popups) this.collectPopups4.push({ kind, id: ident });
    }
    return out;
  }

  /*
   * One of the three Common counter lanes (gd+0x192b..d): `+1` as a u8, saturate at `cap`, and the
   * mission award fires AT the saturating increment (`cmp r1,#cap-1<<24; bgt`: > cap-1 -> store cap,
   * `SetMissionSwitch(mission,1)`). `spec` is `ROP4_COUNTER_MENU|SAVE|OK` from common4.js.
   */
  /** @this {any} @param {any} spec @returns {any} */ bumpCounter4(spec) {
    const g = this.game;
    const next = (g.counterBytes4[spec.index] + 1) & 0xff;
    // the native compares the u8 as a SIGNED byte (`lsl #0x18` + `cmp` + `bgt`): bytes >= 0x80 wrap negative
    const signed = next >= 0x80 ? next - 256 : next;
    if (signed > spec.cap - 1) {
      g.counterBytes4[spec.index] = spec.cap;
      this.setMissionSwitch4(spec.mission, 1);
    } else {
      g.counterBytes4[spec.index] = next;
    }
    return g.counterBytes4[spec.index];
  }

  /*
   * Validated profile import: options overwrite wholesale after domain
   * validation; endings merge bits-on-only (a continue never relocks).
   * A stored Common record (`data.common`, 106 bytes) overlays EVERY Common lane afterwards
   * (the native Continue order: DGame record first, Common record last). Returns the newly
   * unlocked ending ids.
   */
  /** @this {any} @param {any} data @returns {any} */ importRoP4Profile(data) {
    this.throwIfBlocked();
    if (data === null || typeof data !== 'object' || data.version !== PROFILE_VERSION) {
      throw new TypeError(`importRoP4Profile: unsupported profile version ${data?.version ?? 'missing'}`);
    }
    if (!Array.isArray(data.options) || data.options.some(/** @param {any} v @returns {any} */ (v) => !Number.isInteger(v))) {
      throw new TypeError('importRoP4Profile: options must be an integer array');
    }
    const added = mergeProfileEndings(this.profile, { endings: data.endings }, this.endingLayout);
    this.profile.options = [...data.options];
    if (data.common !== undefined && data.common !== null) {
      const before = [...this.profile.endings];
      this.installRoP4Common(data.common);
      const lanes = this.profile.endings;
      for (let id = 0; id <= this.endingLayout.maxId; id += 1) {
        const was = (before[id >> 2] >>> (2 * (3 - (id & 3)))) & 3;
        const now = (lanes[id >> 2] >>> (2 * (3 - (id & 3)))) & 3;
        if (was === 0 && now !== 0 && !added.includes(id)) added.push(id);
      }
    }
    return added;
  }

  /*
   * Execute one RoP4 instruction. Returns 1 to keep pumping in this tick, 0
   * to yield (a wait owns the queue). Return behaviour per op is native:
   * `mov r5,#1` bodies continue; `ldrb r5,[evmgr+#0x7c5]` / `mov r5,#0`
   * bodies yield (one-frame `yield` waits release on the next tick via the
   * TickMovie DEFAULT @0x86d30; longer waits park on named waits). Unknown
   * opcodes halt with their case address — never skip.
   */
  /*
   * `EventMgr::BattleEnd @0x898ac` tail (`@0x89900-0x89928`): `StopScript
   * @0x847e8` (Interpreter::stopScript @0x9fbbc releases the CURRENT token
   * `[interp+0x3c]` — the rest of this chunk is abandoned; the pending-token
   * queue `[interp+0x38]` is untouched), `ReleaseBattle @0x80c88` (which
   * finishes the teardown: `[+0x320] := 0xff @0x80ca0`, so the {4,5} window
   * never survives the call), then `CheckAndDoEvent(-1, s8(result))
   * @0x88eb8` — event number = the result, trigger 0xFF. DoEvent runs the
   * event's condition chunk and appends its functions BEHIND anything
   * already queued; the inner TickEvent starts them in this very frame (the
   * pump continues into them). Misses (event >= count, empty chunk,
   * negative) are silent. Callers: op59 (`@0x8b040`) and the gauge-win arm of
   * CalcBattleParam (`@0x89bc0`, result 20, reached from op58).
   */
  /** @this {any} @param {any} entry @param {any} result @returns {any} */ battleEndTail4(entry, result) {
    const g = this.game;
    g.battleBusy4 = 0xff; // ReleaseBattle @0x80ca0
    this.battleText4 = 0; // [P4-C29] ReleaseBattle @0x80ca8
    g.battleId4 = -1; // ReleaseBattle -> ReleaseAllFaceData @0x80bc8 puts the -1 template into the face slots (+0x3b0 = op25's compare cell)
    entry.pc = entry.instructions.length; // StopScript: abandon the chunk
    if (result >= 0) {
      const map = this.mapsById.get(this.mapId);
      const chunk = findById(map?.conditions?.chunks, result);
      if (chunk !== undefined) {
        g.triggerType = 255; // CheckAndDoEvent `strb r1,[ev+#0xc0]` = -1
        const queued = this.evaluateAndQueue(map, chunk, result);
        // `CheckAndDoEvent @0x88eb8` runs `TickEvent` right after a successful
        // DoEvent (@0x88ee4): the dispatched event executes NOW, inside the
        // BattleEnd call, not on the next frame (real BattleEnd under unicorn:
        // the result chunk's first ops run at the op59 frame). The pump is
        // re-entrant: this entry is already spent (StopScript), so it runs the
        // appended entries and the usual drain/idle lifecycle.
        if (queued.length > 0) this.pump();
      }
    }
  }

  /** @this {any} @param {any} entry @param {any} ins @returns {any} */ execute(entry, ins) {
    const operands = Array.from(ins.operands);
    const diag = { chunkId: entry.id, offset: ins.offset, opcode: ins.opcode };
    const op = ins.opcode;
    const g = this.game;
    entry.pc += 1;
    // `EventMgr::onFunction @0x8add8` stores the opcode in the TickMovie latch
    // (`strh op,[evmgr+#0xc8]`) on EVERY call: TickMovie/MovieSkip classify the
    // wait by it.
    this.latch4 = op;

    repairBonusDreamDoor4(this, entry, ins, operands);
    const handler = OPCODE_HANDLERS[op] ?? execOpDefault;
    const result = handler.call(this, { entry, ins, operands, diag, op, g });
    if (entry.pc === entry.instructions?.length) markRoomInspection(this, entry, ins, operands);
    return result;
  }

  // ---- RoP1-shared seams that are the WRONG home for RoP4 ----
  //
  // Each override fails closed with a named error instead of inheriting
  // RoP1 semantics (the RoP3 `selectUseChar` -> `useDataChar` lesson).
  // (Minigame/QTE verdicts are MAPPED — resolveMinigame/resolveQte above;
  // gameover resolution is MAPPED below — resolveGameOver.)

  /* RoP4 gameover resolution: the host answers the op26 overlay hold.
   *
   * Native path (address per semantic):
   * - Hold: op26 body `@0x8b1fc` -> `LoadGameOver @0x80f6c` (sole `bl`
   *   caller `@0x8b208` binary-wide; argless — there are NO kinds, so this
   *   verb takes no verdict/kind argument) arms busy `[evmgr+#0x141] := 0`
   *   (`@0x809e4`, mode r1 = 0 `@0x80fa0`) with column `+0x143` := 0
   *   (`@0x80fa8`) and frame `+0x184` := 0 (`@0x809e0`).
   * - Pump (host/render side, NOT stepped here): `DrawGameOver @0x81864`
   *   paints column `[+0x143]` (0..3) via `SP_DrawSprite_Res @0xca404`,
   *   bumps frame per call (`@0x81904`), rolls the column past
   *   `SP_GetMaxFrame @0xc993c` (`bl @0x81914`; roll `@0x81920-938`).
   * - Release: column > 3 tails to `FreeGameOver @0x809a0` (`b @0x809a0`
   *   `@0x8196c`/`@0x819a4`), which stores `0xFF` to `+0x141` (`@0x809b8`)
   *   and clears `+0x143` (`@0x809bc`); `TickMovie` case 26 `@0x870c0`
   *   (`ldrb @0x870c0; cmp #0xff @0x870c4`) releases on exactly that word.
   *   The only other `+0x141` writer binary-wide is the mode store itself
   *   (`@0x809e4`); the mode-2 immediate-free arm (`b @0x809a0 @0x809ec`)
   *   is unreachable from LoadGameOver.
   * - Continue: the SAME chunk resumes — every death chunk scripts its
   *   op111 unlock next (`[..., 26, 111(id), 72, 72, 42(1)]`), so unlike
   *   RoP3's reload (`enterMap`) and unlike verdict dispatches (minigame/
   *   QTE via `CheckAndDoEvent`), this clears the park and keeps pumping
   *   (the RoP3 `resolveCredits` shape: `FreeStaff` then same-chunk tail).
   *
   * Port: requires the `gameover` wait (throws otherwise, like the sibling
   * verbs); models the FreeGameOver release on `gameoverHold`, emits the
   * `gameoverResolve` effect, clears the park, pumps the chunk (op111 then
   * runs live: `ending` + `profileSave` + `quicksavePrompt`), and returns
   * the snapshot. The column/frame pump itself stays host-driven through
   * `advanceGameOver` (`src/render/rop4/endingscreen.js`); skipping never
   * auto-releases (host-gated waits park honestly).
   */
  /** @this {any} @returns {any} */ resolveGameOver() {
    this.throwIfBlocked();
    if (this.wait !== 'gameover' || this.pendingRequest === null || this.pendingRequest.type !== 'gameover') {
      throw new Error(`resolveGameOver: not waiting for game over (wait=${this.wait})`);
    }
    if (this.gameoverHold !== null) {
      this.gameoverHold.busy = 0xff;
      this.gameoverHold.column = 0;
    }
    this.pendingRequest = null;
    this.effects.push({ type: 'gameoverResolve', mapId: this.mapId, via: 'FreeGameOver' });
    this.wait = null;
    this.pump();
    return this.snapshot();
  }

  /*
   * Host resolves the live minigame verdict (`MiniGame::Result @0xafc1c` ->
   * `FinishMiniGame @0x89810` -> `CheckAndDoEvent(ev, -1, N) @0x88eb8` with
   * trigger -1/0xFF: FinishMiniGame's `TimerPause(1) @0x89840` runs first
   * (chapter clock only), then FreeMiniGame / StopScript; WIN routes to d8 (`ev+0xf5 @0x8986c`), LOSE to d9
   * (`ev+0xf6 @0x89880`) — d8 is WIN and d9 is LOSE, the opposite of the
   * recon labels). `session.resolve(bool)` latches exactly once and writes
   * no bank; the returned dispatch feeds the shared dynamic helper (miss =
   * silent no-op). A second resolve is a silent no-op (the native `bxne lr`
   * latch guard). Resolving a display-only MicroScope session throws the
   * host module's no-verdict error (fail-closed host misuse — the scenario
   * clock that ends MicroScope is op22, unimplemented). Requires the
   * `minigame` wait like respondRoute requires `route`.
   *
   * Result/Finish split (gameplay-latched sessions): native gameplay verdicts
   * fire DURING play — every family injector auto-fires `Result` (block
   * `moveTile -> processTick`, DoorBlock submit, Synchro cap/miss drain,
   * Lock turn, KeyPad attempt), latching `[this+0xe] @0xafc1c` — and the
   * script-side commit is the SEPARATE `FinishMiniGame @0x89810` step, which
   * samples the latched bool (never a second Result). So when the parked
   * session already carries its one-shot TRANSITION (`dispatches[0]`, sampled
   * synchronously with the latching play — the QTE `@0x8ad60`-before-`@0x8ad80`
   * shape), this method performs Finish: it commits the latched dispatch
   * instead of re-resolving (a re-resolve would hit the `bxne lr` guard and
   * no-op, parking the VM forever). The passed bool must equal the latched
   * bool — a mismatch is caller misuse and halts; there is no second bool in
   * the native. The host guard itself is untouched: `resolveCount` stays 1.
   */
  /** @this {any} @param {any} win @returns {any} */ resolveMinigame(win) {
    this.throwIfBlocked();
    if (this.wait !== 'minigame' || this.minigame === null) {
      throw new Error(`resolveMinigame: not waiting for minigame verdict (wait=${this.wait})`);
    }
    const session = this.minigame;
    // Finish half for a gameplay-latched session (Result @0xafc1c already
    // fired during play): sample the latched TRANSITION, never post-hoc.
    let dispatch = null;
    if (session.dispatches.length > 0) {
      dispatch = session.dispatches[0];
      if ((win === true) !== dispatch.bool) {
        throw new Error(`resolveMinigame: host bool ${win} contradicts gameplay-latched verdict ${dispatch.bool} (MiniGame::Result @0xafc1c latch [this+0xe]; FinishMiniGame @0x89810 samples the latch via @0x8986c/@0x89880, takes no second bool) at map ${this.mapId}`);
      }
    } else {
      dispatch = session.resolve(win);
    }
    if (dispatch === null) return this.snapshot();
    this.finishMiniGameTimerPause4(); // FinishMiniGame @0x89840: TimerPause(1) first, then FreeMiniGame @0x89848 / StopScript @0x89850 / CheckAndDoEvent
    this.effects.push({
      type: 'minigameVerdict', mapId: this.mapId, gameIdx: session.gameIdx,
      win: dispatch.bool, event: dispatch.event, trigger: dispatch.trigger,
    });
    this.minigame = null;
    this.wait = null;
    while (this.funcQueue.length > 0) {
      const head = this.funcQueue[0];
      if (head.pc < head.instructions.length) break;
      this.funcQueue.shift();
    }
    this.dispatchDynamicEvent(dispatch.trigger, dispatch.event);
    if (this.wait === 'yield' && this.funcQueue.every(/** @param {any} entry @returns {any} */ (entry) => entry.pc >= entry.instructions.length)) {
      this.wait = null;
    }
    return this.snapshot();
  }

  /*
   * Host resolves the live QTE verdict (`EventMgr::Process @0x8acd8`: `QTE::proc @0xc5560` low byte != 0xff = finished,
   * `getProcEvtNum @0xc49d0`, then `TimerPause(1)` @0x8ad7c, `FreeQTE @0x8482c` @0x8ad84 and `CheckAndDoEvent(-1, N)`
   * @0x8ad98; polled BEFORE the minigame each frame `@0x8ad50` vs `@0x8ada8`). The port is host-driven: `win === true` takes
   * the in-window tap resolve (`strbls [+0x6e] @0xc5408`, one of the two `[+0x6e] := 1` writers alongside the mash saturate
   * `@0xc501c`); anything else leaves the init-0 fail path (timeout/fail). `finish()` samples `flag ? winEvt(da) :
   * loseEvt(db)` exactly once and writes no bank. [P4-C07] FreeQTE's StopScript frees only a still-current op38 chunk, and
   * the dispatch APPENDS: event 3, queued here by a zero clock expiry during the prompt (`timerGameOverQueued4`), runs first
   * and da / db after it (unicorn scene 151). Requires the `qte` wait.
   */
  /** @this {any} @param {any} win @returns {any} */ resolveQte(win) {
    this.throwIfBlocked();
    if (this.wait !== 'qte' || this.qte === null) {
      throw new Error(`resolveQte: not waiting for QTE verdict (wait=${this.wait})`);
    }
    const session = this.qte;
    if (win === true) session.tapInWindow();
    const dispatch = session.finish();
    if (dispatch === null) return this.snapshot();
    this.qteVerdictTimerPause4(); // TimerPause(1) @0x8ad7c
    this.effects.push({
      type: 'qteVerdict', mapId: this.mapId, kind: session.kind,
      win: dispatch.bool, event: dispatch.event, trigger: dispatch.trigger,
    });
    this.qte = null; // FreeQTE @0x8482c: [ev+0xba] := 0 @0x84858, [ev+0xbc] := 0 @0x8485c
    this.qtePendingProc4 = false;
    this.interpreterStopScript4('freeQte'); // FreeQTE's head StopScript @0x84834
    if (!this.checkAndDoEvent4(dispatch.trigger, dispatch.event) && this.wait === 'qte') {
      // DoEvent missed: CheckAndDoEvent returns at @0x88edc and runs no TickEvent inside Process. The dead latch-38 park
      // is released by the frame's own PreRender TickEvent (@0x8a958; TickMovie case 38 @0x8715c at [ev+0xba] == 0), and
      // that same pass lets Interpreter::tick pop what the clock queued. So only the park goes here: the queue waits for
      // the tick's own pass (tickFrame -> tickNormal's pump), inside the verdict frame when this runs as the tick's
      // hostProcess, on the next tick when the verdict lands between ticks (unicorn V3b, B-S03 design §1.5). Unreachable in
      // the shipped data: the only missing da / db is system bank 378 f11 db 17, not a timed QTE scene.
      this.wait = null;
    }
    if (this.wait === 'yield' && this.funcQueue.every(/** @param {any} entry @returns {any} */ (entry) => entry.pc >= entry.instructions.length)) {
      this.wait = null;
    }
    return this.snapshot();
  }

  /* RoP4 timer expiry routing is unmapped (no expiry bit/chunk audited). */
  /** @this {any} @returns {any} */ fireTimerExpiry() {
    this.throwIfBlocked();
    this.halt({ message: `Game(rop4): timer expiry routing unmapped at map ${this.mapId}` });
  }

  // ---- core composition delegates (src/platform/event-vm/vm-core.js) ----

  /** @this {any} @returns {any} */ get busy() { return this.core.isBusy(); }
  /** @this {any} @returns {any} */ getProfile() { return this.core.getProfile(); }
  /** @this {any} @returns {any} */ exportProfile() { return this.core.exportProfile(); }
  /** @this {any} @returns {any} */ canStartNewCycle() { return this.core.canStartNewCycle(); }
  /** @this {any} @param {any} id @returns {any} */ hasEnding(id) { return this.core.hasEnding(id); }
  /** @this {any} @param {any} mapId @returns {any} */ loadMap(mapId) { return this.core.loadMap(mapId); }
  /** @this {any} @param {any} flag @returns {any} */ setSkipEvent(flag) { return this.core.setSkipEvent(flag); }
  /** @this {any} @returns {any} */ isSkipping() { return this.core.isSkipping(); }
  /** @this {any} @returns {any} */ cutDelay() { return this.core.cutDelay(); }
  /** @this {any} @returns {any} */ didRender() { return this.core.didRender(); }
  /** @this {any} @returns {any} */ advanceFrame() { return this.didRender(); }
  /** @this {any} @returns {any} */ advanceDialogue() {
    // [P4-G01] turning the dialogue page releases the op78 box
    // (`RemoveUI(0x4e)` -> `FreeIconImg @0x800e4`): the live icon bank dies
    // with the page, BEFORE the core pumps on (the next chunk's op75s, if
    // any, refill it for the next box). Icons never linger across dialogues.
    if (this.wait === 'dialogue' && Array.isArray(this.icons75)) this.icons75.length = 0;
    return this.core.advanceDialogue();
  }
  /** @this {any} @returns {any} */ dismissPopup() { return this.core.dismissPopup(); }
  /** @this {any} @param {any} kind @returns {any} */ returnToMenu(kind) { return this.core.returnToMenu(kind); }
  /** @this {any} @param {any} eventId @returns {any} */ inspect(eventId) { return this.core.inspect(eventId); }
  /** @this {any} @param {any} edge @returns {any} */ moveEdge(edge) { return this.core.moveEdge(edge); }
  /** @this {any} @returns {any} */ notifyStatusChanged() { return this.core.notifyStatusChanged(); }
  /** @this {any} @param {any} slot @returns {any} */ selectUseSlot(slot) { return this.core.selectUseSlot(slot); }
  /** @this {any} @param {any} index @returns {any} */ setUseCursorIndex(index) { return this.core.setUseCursorIndex(index); }
  /** @this {any} @returns {any} */ clearUseData() { return this.core.clearUseData(); }
  /** @this {any} @param {any} charId @returns {any} */ selectUseChar(charId) { return this.core.selectUseChar(charId); }
  /** @this {any} @returns {any} */ drainEffects() { return this.core.drainEffects(); }
  /** @this {any} @returns {any} */ serialize() { return this.core.serialize(); }
  /** @this {any} @returns {any} */ validateRunBanks() {
    const g = this.game;
    const checkU8Array = /** @param {any} arr @param {any} name @returns {any} */ (arr, name) => {
      if (!Array.isArray(arr)) throw new TypeError(`GameSession.deserialize: ${name} must be an array`);
      for (const byte of arr) {
        if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
          throw new RangeError(`GameSession.deserialize: ${name} must hold u8 bytes`);
        }
      }
    };
    for (const key of ['eventBytes', 'underBytes', 'charBytes', 'questBytes', 'keywordBytes', 'minimapBytes']) {
      checkU8Array(g[key], key);
    }
    for (const key of [
      'selectBytes4', 'situBytes4', 'situBBytes4', 'charBytes4', 'charMirrorBytes4',
      'keywordBytes4', 'profileBytes4', 'missionBytes4', 'miniMapBytes4', 'passCharBytes4',
      'eventCostume4', 'costumeEquip4', 'costumeHave4', 'eventCostumeMode4',
      'menuFlags4', 'counterBytes4', 'timeSwitches4', 'buyItems',
    ]) {
      if (g[key] !== undefined) checkU8Array(g[key], key);
    }
    if (!Array.isArray(g.itemSlots) || g.itemSlots.length > ROP4_ITEM_SLOT_COUNT) {
      throw new RangeError(`GameSession.deserialize: inventory must hold at most ${ROP4_ITEM_SLOT_COUNT} slots`);
    }
    for (const itemId of g.itemSlots) {
      if (!Number.isInteger(itemId) || itemId < 0 || itemId > 181) {
        throw new RangeError(`GameSession.deserialize: inventory item ${itemId} outside 0..181`);
      }
    }
    if (!Array.isArray(g.useData) || g.useData.length !== 3) {
      throw new TypeError('GameSession.deserialize: useData must be a 3-tuple');
    }
    if (!Number.isInteger(g.bgInvertCount) || g.bgInvertCount < 0) {
      throw new RangeError('GameSession.deserialize: bgInvertCount must be an integer >= 0');
    }
    if (typeof g.mapInverted !== 'boolean' || g.mapInverted !== (g.bgInvertCount > 0)) {
      throw new RangeError('GameSession.deserialize: mapInverted must equal (bgInvertCount > 0)');
    }
    if (g.paramBytes4 !== undefined) {
      if (!Array.isArray(g.paramBytes4) || g.paramBytes4.length !== ROP4_PARAM_CELL_COUNT) {
        throw new RangeError(`GameSession.deserialize: paramBytes4 must hold ${ROP4_PARAM_CELL_COUNT} s8 cells`);
      }
      for (const v of g.paramBytes4) {
        if (!Number.isInteger(v) || v < -128 || v > 127) {
          throw new RangeError('GameSession.deserialize: paramBytes4 must hold s8 values');
        }
      }
    }
  }
  /** @this {any} @param {any} data @returns {any} */ validateWaitPayload(data) { return this.core.validateWaitPayload(data, ROP4_EXTRA_WAITS); }
  /** @this {any} @param {any} opts @returns {any} */ exportCheckpoint(opts) { return this.core.exportCheckpoint(opts); }
  /** @this {any} @param {any} map @param {any} mapId @returns {any} */ initCamera(map, mapId) { return this.core.initCamera(map, mapId); }
  /** @this {any} @param {any} nodes @param {any} queue @param {any} chunkId @returns {any} */ evalList(nodes, queue, chunkId) { return this.core.evalList(nodes, queue, chunkId); }
  /** @this {any} @param {any} eventId @returns {any} */ eventWouldFire(eventId) { return this.core.eventWouldFire(eventId); }
  /** @this {any} @param {any} index @param {any} diag @returns {any} */ doorSlot(index, diag) { return this.core.doorSlot(index, diag); }
  /** @this {any} @param {any} startEvent @param {any} idleDrain @returns {any} */ pump(startEvent, idleDrain) { return this.core.pump(startEvent, idleDrain); }
  /** @this {any} @returns {any} */ releaseFinishedSprite() { return this.core.releaseFinishedSprite(); }
  /** @this {any} @param {any} force @returns {any} */ moveCenter(force) { return this.core.moveCenter(force); }
  /** @this {any} @param {any} textId @param {any} diag @returns {any} */ mapString(textId, diag) { return this.core.mapString(textId, diag); }
  /** @this {any} @param {any} info @returns {any} */ halt(info) { return this.core.halt(info); }
  /** @this {any} @returns {any} */ throwIfBlocked() { return this.core.throwIfBlocked(); }
}

// The shipped return conditions have no matching write. Restrict the repair
// to the exact final command of each first inspection. Preserve its normal
// text, timer cost and result, and leave the decoded bytecode unchanged.
const ROOM_INSPECTIONS = {
  113: { chunk: 13, offset: 18, op: 73, args: [255, 67], bit: 882, rule: 'ROP4-B40' }, // drawer
  147: { chunk: 11, offset: 33, op: 45, args: [5, 0, 0], bit: 1061, rule: 'ROP4-B41' }, // red light
  151: { chunk: 10, offset: 7, op: 66, args: [6, 4, 99], bit: 1067, rule: 'ROP4-B42' }, // rusty box
};

/** @param {any} session @param {any} entry @param {any} ins @param {any} operands @returns {any} */ function markRoomInspection(session, entry, ins, operands) {
  const site = (/** @type {any} */ (ROOM_INSPECTIONS))[session.mapId];
  if (!site || site.chunk !== entry.id || site.offset !== ins.offset || site.op !== ins.opcode) return;
  if (operands.length !== site.args.length || !site.args.every(/** @param {any} v @param {any} i @returns {any} */ (v, i) => operands[i] === v)) return;
  if (applyRoP4Patch(session.patchPolicy, site.rule, 'vm.roomInspection', { mapId: session.mapId, id: site.bit })) {
    setSwitchEvent(session.game, site.bit, 1);
  }
}

// [ROP4-B43] Room 297 (system bank asset 469) bonus dream: with E305 on, C8/F22
// and C9/F24 are byte copies of C7/F20 apart from the op80 transition to M296.
// Restore each door's own camera object, cover direction and counter from the
// E305-off twins F21/F23. `execute` hands this helper its operand copy, so the
// decoded instructions and assets stay untouched; op109/op80 are never matched.
const BONUS_DREAM_DOORS = {
  22: { door: 8, coverKind: 0 },
  24: { door: 9, coverKind: 3 },
};

/** @param {any} session @param {any} entry @param {any} ins @param {any} operands @returns {any} */ function repairBonusDreamDoor4(session, entry, ins, operands) {
  if (session.mapId !== 297) return;
  const site = (/** @type {any} */ (BONUS_DREAM_DOORS))[entry?.id];
  if (!site) return;
  if (ins.opcode === 1 && ins.offset === 2 && operands.length === 3 &&
      operands[0] === 1 && operands[1] === 7 && operands[2] === 2 &&
      applyRoP4Patch(session.patchPolicy, 'ROP4-B43', 'vm.bonusDreamDoor',
        { mapId: 297, chunkId: entry.id, door: site.door, opcode: 1, offset: 2, from: 7, to: site.door })) {
    operands[1] = site.door;
  } else if (ins.opcode === 89 && ins.offset === 6 && operands.length === 3 &&
      operands[0] === 1 && operands[1] === 1 && operands[2] === 2 &&
      applyRoP4Patch(session.patchPolicy, 'ROP4-B43', 'vm.bonusDreamDoor',
        { mapId: 297, chunkId: entry.id, door: site.door, opcode: 89, offset: 6, from: 1, to: site.coverKind })) {
    operands[1] = site.coverKind;
  } else if (ins.opcode === 116 && ins.offset === 10 && operands.length === 2 &&
      operands[0] === 7 && operands[1] === 1 &&
      applyRoP4Patch(session.patchPolicy, 'ROP4-B43', 'vm.bonusDreamDoor',
        { mapId: 297, chunkId: entry.id, door: site.door, opcode: 116, offset: 10, from: 7, to: site.door })) {
    operands[0] = site.door;
  }
}

// ---- RoP4 EventMgr::onFunction O(1) opcode dispatch table (@0x8add8) ----

const OBJ_SHOW_BASE_BY_KIND = Object.freeze({ 1: 0x38d, 2: 0xc59, 3: 0x1131, 5: 0x10c0 });

/** @this {any} @param {any} ctx @returns {any} */ function execOp0_2_4_5({ operands, op, g }) {
  // EventMgr::SetMovePos @0x88a74 (case @0x8b5d8: epilogue
  // `ldrb r5,[evmgr+#0x7c5]` YIELD; TickMovie 0/2/4/5 -> @0x87194, the
  // IsEffOn park). H1 `camera-effect-ops-collapse`: the park is
  // MODELLED (wait 'camera', tickCamera mirrors @0x87194 frame-for-
  // frame); the per-op SetMovePos arm table `@0x88b30 + op*4`
  // (`cmp r4,#0xc; addls @0x88b28`) — with the H1 slot-PRE re-read:
  // ops {0,1,5,10,12} take the token head @0x88ae0 (flag r3 =
  // [+0xd8] = t2 @0x88b1c); ops {2,3,4,6..11} take @0x88c08, which
  // REWRITES r3 from the 5th token — `(r7-2)<<16 <= 0x10000` (r7 =
  // the op u16-view @0x88a80: ops 2/3) → `ldrbls r3,[r6,#0xda]`
  // @0x88c48, and op4 → `cmp r4,#4; ldrbeq r3,[r6,#0xda]` @0x88c50-58
  // — before rejoining the table @0x88b24. Widths settle the alias:
  // op0/op5 are w3 (t2), op2/op4 are w5 (t4 = the flag byte; the
  // coordinate pair lives in t0..t3).
  // - op0/2 -> slot @0x88b64: s8(flag)==1 -> `SetEvtDirectCamera
  //   @0xa811c` (case @0xa8188 stores state 2 + [+0xc1] := 1
  //   @0xa81a4, delta [+0x1a/1c] from the object XY), else
  //   `SetEvtSmoothCamera @0xa8250` arg5=0 -> `SetSmoothCamera
  //   @0xa7298` (state 1 @0xa72a0) + [+0xc1] := 1 @0xa8348, speed
  //   mode [+0xc5] table @0xa82c4 (flag=2 -> 20, flag=5 -> 10,
  //   flag=10 -> 5, flag=20/21 -> 2, else unchanged; corpus op0 t2
  //   {1,2,5,10}, op2 t4 {1,2,5,10}). Skipping @0xa82bc: the delta
  //   is applied synchronously and NOTHING is armed -> continue.
  // - op4/5 -> slot @0x88ba4 -> `SetZoomIn @0xa8014` (state 9
  //   @0xa80cc, count [+0xbc] := 2 @0xa80c4, phase [+0xbd] := 0,
  //   move flag [+0xc7] := r3 (@0xa80c0; op4 = t4, op5 = t2 — the
  //   corpus values are {5} and {2,5}), [+0xc1] := 1 @0xa8088; skip
  //   @0xa80d0 applies the delta and never arms). The pump
  //   (@0xa8bd4, state 9 of the @0xa8604 table): s8(count) <= 0 skips
  //   the decrement (@0xa8bf4-0xa8bf8 ble @0xa8d1c); a decrement
  //   landing on 0 re-arms count := phase==0 ? u8[+0xc7] : 2
  //   (@0xa8c10-0xc24) and advances phase iff s8(phase) <= 1
  //   (@0xa8c30-0xc3c); a phase of 2 raises [+0xc3] (the "zoom
  //   arrived" flag) + SetCameraEffOff @0xa8d98-0xa8dc8 — the ramp
  //   holds `flag` frames between its two 2-pump walks (every corpus
  //   flag is small: with an s8<=0 flag the native busy-returns
  //   forever — @0xa8684 `pop` — which is why no shipped site is
  //   >127). The VM parks the native 2 + flag + 2 pump frames.
  // The +0x16..+0x1c position cells are RENDER-side (camera/object
  // XY): the VM banks zero deltas, which is the native's own arrival
  // shape (@0xa8b9c `orrs`==0 -> effOff; @0xa8c4c applies the zero
  // delta) — the walk frames belong to H2's paint (H1 record hunk).
  // Effect ORDER stays exact (the same-tick `movePos` journal every
  // route pin reads).
  this.effects.push({ type: 'movePos', mapId: this.mapId, opcode: op, operands });
  {
    // [p4-room] the setters run natively INCLUDING their skip arms (the
    // delta is applied synchronously and nothing is armed) — camera4.js
    // transcribes them against the original ARM code, with the real camera
    // position cells (scroll rooms) and the target from the object table.
    const fx = g.cameraFx4;
    const flag = s8(op === 0 || op === 5 ? operands[2] : operands[4]);
    const at = this.movePosTarget4(op, operands);
    const env = this.cameraEnv4();
    if (op === 0 || op === 2) {
      // @0x88b64: s8(flag) == 1 -> SetEvtDirectCamera @0xa811c, else
      // SetEvtSmoothCamera @0xa8250 (arg5 = 0)
      if (flag === 1) cam4.setEvtDirectCamera4(fx, env, at.x, at.y);
      else cam4.setEvtSmoothCamera4(fx, env, at.x, at.y, flag, false);
    } else {
      cam4.setZoomIn4(fx, env, at.x, at.y, flag); // @0x88ba4 -> SetZoomIn @0xa8014
    }
  }
  if (this.skipping) return 1; // epilogue reads the skip flag: continue
  this.wait = 'camera';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp1_3({ operands, op, g }) {
  // SetMovePos via case @0x8b010 — `mov r5,#1 @0x8b020` CONTINUE (the
  // epilogue never reads the skip flag, TickMovie is never consulted
  // for the dispatch; its slot @0x86dd8 only answers a FOREIGN park).
  // The arm table routes 1/3 to @0x88c8c: `SetEvtSmoothCamera` arg5=1
  // -> [+0xc6] := 1 (IsCursorMoving) + `SetNextMovingCameraXY
  // @0xa7190`; skip @0xa837c applies the delta directly. H1: the
  // camera cell is banked (H2/H3 read it); the cursor walk is the
  // room-cursor runtime (H3's cursor4 lane), so the VM keeps
  // CONTINUE — exactly native (these ops never yield).
  this.effects.push({ type: 'movePos', mapId: this.mapId, opcode: op, operands });
  {
    // SetEvtSmoothCamera(x, y, flag, true) @0x88c8c: skip applies the delta,
    // else `cursorBusy` := 1 + SetNextMovingCameraXY (walked by ProcMovingCamera)
    const flag = s8(op === 1 ? operands[2] : operands[4]);
    const at = this.movePosTarget4(op, operands);
    cam4.setEvtSmoothCamera4(g.cameraFx4, this.cameraEnv4(), at.x, at.y, flag, true);
  }
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp9_10({ operands, op }) {
  // SetMovePos slot @0x88c5c (op9: `Cursor::MoveDirectX(x) @0x6004a8` then the tail
  // `MoveDirectY(y) @0x5f878`, x/y = the s16 pairs t0..t1 / t2..t3) / @0x88cc0-@0x88cd4 (op10: the
  // same pair read from the event object `Objects::GetEvtObjectGetX/Y @0xbb85c/@0xbb944`, kind s8 t0,
  // event u8 t1): an INSTANT cursor placement (cursormove4.js moveDirectX4/Y4, flag 0: the inner-box
  // scroll arms may move the camera). The case epilogue yields the skip flag; TickMovie 9/10 ->
  // @0x87120 reads `IsCursorMoving` (the busy byte [+0x23], untouched here) = false -> release next
  // frame: an exact one-frame `yield` (continue while skipping).
  this.effects.push({ type: 'movePos', mapId: this.mapId, opcode: op, operands });
  {
    const cw = this.cursorWorld4();
    if (cw) {
      const at = this.movePosTarget4(op, operands);
      moveDirectX4(cw.c, cw.fx, cw.map, cw.env, at.x);
      moveDirectY4(cw.c, cw.fx, cw.map, cw.env, at.y);
    }
  }
  if (this.skipping) return 1;
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp11_12({ operands, op }) {
  // SetMovePos slot @0x88bd4: `Cursor::SetNextMove(cursor, 1, x, y, s8 dur) @0x5fc90` (@0x88c00; op11
  // x/y = the s16 pairs t0..t3 and dur = t4 (@0x88c08 `ldrbls r3,[r6,#0xda]`), op12 x/y = the event
  // object (kind s8 t0, event u8 t1) and dur = t2 (@0x88b1c `ldrbne r3,[r6,#0xd8]`)). The call arms the
  // busy byte [+0x23] := 1 and the glide (cursorscript4.js); the case epilogue yields the skip flag
  // (continue while skipping, where SetNextMove already jumped to the target). TickMovie 11/12 ->
  // @0x87120 holds while IsCursorMoving, ProcEvtCursor once per held frame; MovieSkip slot @0x869ac
  // pumps it with the skip byte set (instant arrival) and RELEASES — see tickCursor4. No corpus site
  // for op11, five for op12 (scenes 113 x3, 116, 117).
  this.effects.push({ type: 'movePos', mapId: this.mapId, opcode: op, operands });
  {
    const cw = this.cursorWorld4();
    if (cw) {
      const at = this.movePosTarget4(op, operands);
      const dur = s8(op === 12 ? operands[2] : operands[4]);
      setNextMove4(cw.c, cw.fx, cw.map, cw.env, at.x, at.y, dur, this.skipping);
      if (this.skipping) return 1;
      this.wait = 'cursor';
      return 0;
    }
  }
  if (this.skipping) return 1;
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp6({ operands, op, g }) {
  // Camera::SetZoomOut @0xa7434 via case @0x8b5ac
  // (`GetFuncByteToken(1) @0x874a4`, `ldrsb r1,[evmgr+#0xd6] @0x8b5c0`,
  // epilogue `ldrb r5,[evmgr+#0x7c5]` YIELD @0x8b5d0). The callee's
  // skip no-op arm (`[cam+#0xc3] := 0 @0xa7464`, RETURN — nothing
  // armed, continue) and radius sub-dispatch (`SetRadius @0xa73a8`
  // r0=cam, r1=GOT-obj — presentation; corpus ids 0/1 land in the
  // default arms, still consumed). Non-skip arms state 10
  // (`mov r1,#0xa; bl SetCameraState @0xa7484`) with [+0xc8] := u8(id)
  // @0xa7470, [+0xbc] := 0 @0xa7474, [+0xc3] := 0 @0xa7478, [+0xc1] :=
  // 1 @0xa748c. TickMovie case 6 -> @0x87194 (pinned): H1 models the
  // park (stepCameraFx4 state 10 walks +0xbc one step per frame to
  // s8(+0xc8), terminus +0xc3 := 0 + effOff @0xa8a7c-88) — a zoomId
  // of n parks n+1 frames, 0 parks one (release on the next tick).
  // Corpus: 515 sites, s8 domain {0:1, 1:126, 2:1, 5:387}.
  const zoomId = s8(operands[0]);
  this.effects.push({ type: 'zoomOut', mapId: this.mapId, opcode: op, operands, zoomId, via: 'SetZoomOut' });
  cam4.setZoomOut4(g.cameraFx4, this.cameraEnv4(), zoomId); // skip arm: zoomBusy := 0 @0xa7464
  if (this.skipping) return 1;
  this.wait = 'camera';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp7({ operands, op, g }) {
  // Camera::SetFlashLight @0xa78fc via `EventMgr::SetParam1
  // @0x88708` (case @0x8b594: the 1-byte `GetFuncByteToken @0x874a4`
  // path @0x88758, then `cmp r4,#7; beq @0x8884c`): the token byte is
  // compared to 1 (`cmp r1,#1; movne r1,#0; moveq r1,#1 @0x88858-60`)
  // and the flag goes to the camera object (`ldr r0,[r3,#0x98]`), a
  // host-side object no cond code or TickMovie arm reads back. The
  // shared case epilogue does `mov r5,#1 @0x8b5a4` (CONTINUE), so
  // TickMovie is never consulted: record the presentation effect and
  // keep pumping. 33 corpus sites, domain {0,1}.
  const on = u8(operands[0]) === 1;
  this.effects.push({ type: 'flashLight', mapId: this.mapId, opcode: op, operands, on, via: 'SetFlashLight' });
  cam4.setFlashLight4(g.cameraFx4, on); // [cam+0xc4] := on, radius 0x3c (@0xa78fc)
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp14({ op }) {
  // MoveCenter @0x8b524 (`mov r5,#1` continue).
  this.moveCenter();
  { // `Cursor::MoveCenter(false) @0x5efb4` (@0x8b538: r1 = 0): the unconditional recentre
    const cw = this.cursorWorld4();
    if (cw) moveCenter4(cw.c, cw.fx, cw.env, 0);
  }
  this.effects.push({ type: 'moveCenter', mapId: this.mapId, opcode: op });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp13({ operands, op, g }) {
  // Char+item use (`EventMgr::SetCursorType @0x888ac` op13 arm
  // via case @0x8b540, width 2, `mov r1,r6` = opcode, `mov r5,#1`
  // CONTINUE; TickMovie case 13 -> DEFAULT @0x86d30, pinned
  // 0x86b30 -> 0x86d30). The callee IS opcode-keyed (`mov r6,r1
  // @0x888b8`): after the shared porch (r8 = first of the 16 item
  // slots holding u8(token1) via `Item::GetItem @0xa3ba8`, or 0xff),
  // `cmp r6,#0xd @0x88900` sends op13 (and only op13) down the
  // `@0x88924` arm — op15's select/deselect shape does NOT transfer.
  // The arm rebuilds the enable-char list inline
  // (`GetCountEnableChar(gd, 0) @0x9027c`, the SOLE r1=0 caller
  // binary-wide: `mov r1,#0 @0x88928`): ids 0..8 (`cmp r4,#9
  // @0x902ec`) with a nonzero `GetSwitchPassChar @0x90034`
  // (2-bit `Get2BitSwitch(gd+5, id) @0x8fe70`) field, MINUS the
  // heroChar id (`cmp r3,[gd+0] / beq skip @0x902a8-2b0` — [gd+0] is
  // the hero cell `SetHeroChar @0x901d8` stores `@0x901e0`).
  // Guards, each a native silent return (`pop` at `@0x88914/@0x88994`,
  // zero writes of any kind): count <= 0 (`ble @0x88940`); u8(token0)
  // absent from the list (scan `@0x88950-90`, r6 = position index,
  // bounded by count); s8(porch) == -1 i.e. item unheld (`cmn r8,#1 /
  // beq @0x88a14-18`). Else all three cells move: `Item::GetItem(r8)
  // @0xa3ba8` + `Cursor::ChangeItem @0x5f4d8` (which is op15's exact
  // `@0x93790` use-item store + `[cursorobj+0x14] := 1` pair),
  // `GameData::SetUseChar @0x90234` (`strb r1,[gd+0x1855]`, r1 =
  // s8(list[pos]) == u8(token0) by search construction `@0x88a58`),
  // and the `Item::SetUseItemMode @0xa3f90` tail (presentation-side
  // `SetItemCursor @0x5f0e4` + `SetShow @0x5e3fc`, no bank). READERS
  // (all conds, all live): `[gd+0x1852]` use-item <- cond 14
  // `useItemEq @0x8be64`; `[cursorobj+0x14]` cursor-type <- cond 2
  // `cursorTypeEq @0x8bc38` (via `@0x5e5a8`); `[gd+0x1855]` use-char
  // <- cond 9 `contextByteEq @0x8bd44` (the run-only contextByte lane;
  // op28's mirror is the other writer). Banked STATE through the
  // inventory model (`selectItem4`, the one owner of the held set and
  // the use-item cell) + the contextByte lane. Corpus: 1 site, scene
  // 3 F4 `13(5,12)` — char 5 (op37's `37(5,1)` in F6/F18 writes the
  // pass-char bank it searches), item 12 (op48's `48(12)` gains in
  // F7/F18, op15's `15(1,12)` select sits in F7).
  const charId = u8(operands[0]);
  const item = u8(operands[1]);
  const enabled = [];
  for (let id = 0; id <= 8; id += 1) {
    if (id === (g.heroChar | 0)) continue; // @0x902a8-2b0 hero skip
    if (getSwitchPassChar4(g, id) !== 0) enabled.push(id);
  }
  const noWrite = /** @param {any} reason @returns {any} */ (reason) => {
    this.effects.push({
      type: 'cursorType', mapId: this.mapId, opcode: op, operands,
      selected: false, applied: false, reason, via: 'SetCursorType13noop',
    });
    return 1;
  };
  if (enabled.length === 0) return noWrite('no-enabled-char'); // ble @0x88940
  if (!enabled.includes(charId)) return noWrite('char-not-enabled');
  if (!hasItem4(g, item)) return noWrite('item-unheld'); // cmn/beq @0x88a14-18
  const { selected } = selectItem4(g, item); // @0x93790 + @0x5f4d8
  g.contextByte = charId; // SetUseChar @0x90234 -> [gd+0x1855]
  // Item::SetUseItemMode @0xa3f90 (@0x88a68) re-runs SetItemCursor(cursor, [gd+0x1852], s8 [gd+0x1854]) @0xa3fc8: the slot
  // cell [Cursor+0x1a] ends as the s8 [gd+0x1854], which InitUseData @0x93774 leaves at -1 and nothing here writes.
  if (selected) g.cursorSlot4 = -1;
  this.effects.push({
    type: 'cursorType', mapId: this.mapId, opcode: op, operands,
    selected, item, charId, applied: true, via: 'SetCursorType13select',
  });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp15({ operands, op, g }) {
  // Cursor-type select/deselect (`EventMgr::SetCursorType
  // @0x888ac` via case @0x8b540, width 2, `mov r1,r6` = opcode,
  // `mov r5,#1` CONTINUE; TickMovie case 15 -> DEFAULT @0x86d30).
  // The porch scans the 16 item halfword slots (`@0xa3ba8` over
  // `[0xb8obj+0x2e]`, `@0x888d4-8fc`): r8 = first slot holding
  // u8(token1), or 0xff when no slot does. Both arms converge at
  // `@0x88998`, keyed on u8(token0):
  // - token0 == 0 (deselect, 96/99 corpus sites): `@0x9371c(gd)`
  //   clears the use-item cell (`[gd+0x1852] := -1`, the s16 cell
  //   cond 14 `useItemEq @0x8be64` reads) and re-mirrors
  //   `[gd+0x1855] := [gd+0]` (=== heroChar, the exact value op28
  //   already maintains: a no-op in-port); the `[gd+0x1854] := 0xff`
  //   and cursor-object `+0x1c/+0x1d/+0x18` bytes have no cond reader
  //   (effect-class). [p4-H8] CORRECTION (was "cursor TYPE untouched"):
  //   the @0x9371c guard arm calls `Cursor::SetItemCursor @0x5f0e4
  //   (cursor,-1,-1)` and the `@0x5f164` arm clears `[cursor+0x14]` to
  //   0 — the s8 byte cond 2 `cursorTypeEq @0x8bc38` reads via
  //   `@0x5e5a8`. The clear is guarded by the armed use cell (`blt
  //   @0x93758`), exactly as implemented below.
  // - token0 != 0 (select, 3/99 sites): r8 == -1 (no slot holds the
  //   item) -> `@0x88914` return, NO write of any kind; else
  //   `@0x93790` stores the slot content to `[gd+0x1852]` (=== the
  //   item, by construction) and `@0x5f4d8` stores
  //   `[cursorobj+0x14] := 1` (iff content != -1, always true here).
  // Banked STATE through the inventory model (`./inventory4.js`, the
  // one owner of the held set and the use-item cell): both cells have
  // cond readers. Corpus (1,12)/(1,146)/(1,112) are item ids in the
  // cond-6 1..180 domain.
  if (u8(operands[0]) === 0) {
    // [p4-H8] same tail as op47's: `@0x88998` token0==0 lands
    // `bl #0x9371c` (`cmp [gd+0x1852],#0; blt @0x93758` — the cursor
    // unlock `Cursor::SetItemCursor @0x5f0e4 -> @0x5f164
    // [cursor+0x14] := 0` fires ONLY when the cell was armed), then the
    // cell/mirror stores run unconditionally.
    // [rop4-parity-vm] the tail after InitUseData is `Cursor::DefTypeBefCursor`
    // + `Cursor::ChangeHandCursor @0x889b4-0x889c0` -> `SetCursorMot(0,0,0)
    // @0x5e250`: `strb r1,[r0,#0x14] @0x5e258` stores the cursor type := 0
    // for EVERY type (not only the armed type 1: real op15 under unicorn,
    // types 1/2/3 -> 0 with or without an armed item).
    g.cursorType = 0;
    deselectItem4(g); // @0x9371c(gd): `[gd+0x1852] := -1`, `[gd+0x1855] := [gd]`
    this.effects.push({
      type: 'cursorType', mapId: this.mapId, opcode: op, operands,
      selected: false, via: 'SetCursorType15deselect',
    });
    return 1;
  }
  const item = u8(operands[1]);
  const { selected: found } = selectItem4(g, item);
  this.effects.push({
    type: 'cursorType', mapId: this.mapId, opcode: op, operands,
    selected: found, item, via: 'SetCursorType15select',
  });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp16({ operands, g }) {
  // Counted wait @0x8b27c: token byte -> `[evmgr+#0xc4]`
  // (word store, unconditional), yield the skip flag; TickMovie case
  // 16 @0x87104 decrements per frame and releases at <= 0. Modelled on
  // the port's exact `delay` wait (skip keeps pumping, like native).
  const frames = u8(operands[0]);
  g.frameDelay4 = frames;
  this.effects.push({ type: 'frameDelay', mapId: this.mapId, frames });
  if (frames > 0 && !this.skipping) {
    this.delayTicks = frames;
    this.wait = 'delay';
    return 0;
  }
  return 1;
}

/** @returns {any} */ function execOp17() {
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp65({ operands, op, g }) {
  // Counted wait @0x8b27c: op16's twin (same case word
  // 0x8b27c at slot 0x8ae14+65*4 = 0x8af18, same width-1 `mov r1,#1`
  // token read per opcode.js). The handler does not branch on the
  // opcode: token byte -> `[evmgr+#0xc4]` (word store, unconditional),
  // yield the skip flag; TickMovie case 65 shares the @0x87104
  // decrement loop (release at <= 0). Modelled on the port's exact
  // `delay` wait like op16 (skip keeps pumping). READER: the tick
  // machine (delayTicks) — STATE with a park, not an effect. Corpus:
  // 1 site, scene 74 F2 `65(5)` (5-frame beat between the op89/
  // dialogue chain and the op108 audio tail).
  const frames = u8(operands[0]);
  g.frameDelay4 = frames;
  this.effects.push({ type: 'frameDelay', mapId: this.mapId, opcode: op, frames });
  if (frames > 0 && !this.skipping) {
    this.delayTicks = frames;
    this.wait = 'delay';
    return 0;
  }
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp18({ operands, op }) {
  // @0x8b15c (width 0, shared SetEffectImage @0x87a0c entry):
  // slot 0 @0x87af4: `bl FreeAllSpr @0x80d10` (returns 0) ->
  // `mov r5,#0` UNCONDITIONAL yield; TickMovie case 18 -> DEFAULT
  // @0x86d30 (release next frame): exact one-frame `yield`, even while
  // skipping (no StopSkip, no skip check on the path). 203 corpus
  // sites, argless. No cond, no TickMovie arm, no switch bank reads
  // back (reader sweep §3): an effect, banked no pixel.
  this.freeAllSpr4(); // [P4-C29] the VM owns the slots now (vm-rop4 drawEffSprite4); the effect stays for the audit trail
  this.effects.push({ type: 'effectImage', mapId: this.mapId, opcode: op, operands, freed: true, via: 'FreeAllSpr' });
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp19({ operands, op }) {
  // @0x8b15c (width 3, shared SetEffectImage @0x87a0c entry):
  // slot 1 @0x87ad0: `GetFuncByteToken(3) @0x874a4`, then
  // `bl @0x7de24(s8 t0, s8 t1, s8 t2)` (ldrsb @0x87adc-4) which returns
  // 0 -> `mov r5,#0` UNCONDITIONAL yield (no StopSkip on this slot, so
  // the skip flag passes through untouched). The callee patches the
  // live sprite-slot table `LoadEvtSpr @0x81100` builds (stride 0x4c
  // from base ev+0x7c8, id byte at +3, slot count `[ev+#0x860]`):
  // iff s8(t0) == [ev+#0x7cb] (slot 0 id): `[ev+#0x80c] := 0`,
  // `[ev+#0x7c8] := t1`, `[ev+#0x7c9] := t2`; iff s8(t0) == [ev+#0x817]
  // (slot 1 id): `[ev+#0x814] := t1`, `[ev+#0x858] := 0`,
  // `[ev+#0x815] := t2` (@0x7de24-5c, both arms conditional).
  // READER SWEEP (whole-binary ARM scan, ev-base immediates): the only
  // writers of 0x7c8/0x7c9/0x80c/0x814/0x815/0x858 are @0x7de24 and the
  // LoadEvtSpr slot alloc; NO VM reader — no cond body (@0x8bbc4..
  // @0x8bb88), no TickMovie arm (@0x86ac8..), no TickEvent latch arm,
  // no onFunction case, no save round-trip. `FreeEvtSpr @0x80d44`
  // reads only the id keys (0x7cb/0x817), never the patched bytes;
  // consumption is render-side. An effect, banked no pixel (the op20
  // precedent exactly). TickMovie case 19 -> DEFAULT @0x86d30
  // (pinned): exact one-frame `yield`. Corpus: 223 sites; scene-bank
  // domain t0 {0..27}, t1 {0..8}, t2 {0,1} (always slot-param pairs
  // after an op20 load, e.g. scene 86 chunk 0 `20(3,0,0,4)` then
  // `19(3,1,0) 19(3,2,0)` ahead of the op105 select).
  this.effects.push({
    type: 'effectImage', mapId: this.mapId, opcode: op, operands,
    slot: s8(operands[0]), a: s8(operands[1]), b: s8(operands[2]),
    via: 'SetEffectImage19',
  });
  this.changeMotEvtSpr4(operands[0], operands[1], operands[2]); // [P4-C29] ChangeMotEvtSpr @0x7de24 (@0x87ae8): DrawEffSprite reads it
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp20({ operands, op }) {
  // @0x8b15c (width 4, shared SetEffectImage @0x87a0c entry):
  // slot 2 @0x87a38: StopSkip @0x7e72c, 4 token bytes,
  // `LoadEvtSpr @0x81100(s8 t0, s8 t1, s8 t2, stack s8 t3)`; iff
  // u8(t2) ([ev+#0xd8]) == 0: `[ev+#0x788] := 1` (@0x87ac8) and return
  // 1 -> DEFAULT epilogue @0x8b000, else return 0 -> `mov r5,#0`.
  // Because the slot ALWAYS StopSkips first, the skip flag is 0 at
  // EITHER epilogue: both paths collapse to an exact one-frame `yield`
  // (TickMovie case 20 -> DEFAULT @0x86d30). The flag bit is kept in
  // the effect for the audit trail (151/188 corpus sites take it).
  // Reader sweep §3: render-side/dead-code only — an effect.
  const flag = u8(operands[2]) === 0;
  this.effects.push({
    type: 'effectImage', mapId: this.mapId, opcode: op, operands,
    image: u8(operands[0]), flag, via: 'LoadEvtSpr',
  });
  this.loadEvtSpr4(operands[0], operands[1], operands[2], operands[3]); // [P4-C29] LoadEvtSpr @0x81100 (@0x87a68)
  this.skipping = false; // StopSkip @0x7e72c (slot @0x87a38): [evmgr+0x7c5] := 0 on every variant
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp21({ operands, op }) {
  // @0x8b15c (width 8, shared SetEffectImage @0x87a0c entry):
  // slot 3 @0x87a84: `GetFuncByteToken(8) @0x874a4`, then TWO
  // `LoadEvtSpr @0x81100` calls — (s8 t0, s8 t1, s8 t2, stack s8 t3)
  // and (s8 t4, s8 t5, s8 t6, stack s8 t7) (@0x87a8c-87ac0) — then
  // `[ev+#0x788] := 1` and return 1 (@0x87ac4-8, the same store
  // op20's t2==0 arm takes). Case epilogue `cmp r0,#0; bne @0x8b000`:
  // ALWAYS the DEFAULT skip-flag yield (the +0x790 clear lives in
  // op32's @0x8aff8 case, not on this path). No StopSkip anywhere, so
  // skipping collapses to continue (the op114 collapse). TickMovie
  // case 21 -> DEFAULT @0x86d30 (same table region as 18/19/20).
  // Reader sweep: the +0x788 write is op20's pinned sweep (sole
  // VM-executed reader @0x869e4 sits in the zero-caller query fn
  // @0x86760; the sprite-slot alloc has no cond/TickMovie/op reader
  // — the op19 sweep). An effect, banked no pixel. No park on any of
  // the four contracts (no countdown, no +0x18c hold, no route, no
  // gameover cell) — and no resemblance to RoP2's op21
  // park-and-dispatch: same number, unrelated opcode. Corpus: 18
  // sites (system 456 F0 carries 8 of them).
  this.effects.push({
    type: 'effectImage', mapId: this.mapId, opcode: op, operands,
    slot: s8(operands[0]), a: s8(operands[1]), b: s8(operands[2]),
    slot2: s8(operands[4]), a2: s8(operands[5]), b2: s8(operands[6]),
    via: 'SetEffectImage21',
  });
  // [P4-C29] LoadEvtSpr @0x81100 twice (@0x87aa4, @0x87ac0), also while skipping (unicorn §1.5 L)
  this.loadEvtSpr4(operands[0], operands[1], operands[2], operands[3]);
  this.loadEvtSpr4(operands[4], operands[5], operands[6], operands[7]);
  if (this.skipping) return 1; // DEFAULT @0x8b000 yields the skip flag
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp22({ operands, op, g }) {
  // Camera work (case @0x8b1a8, width 3): `StopSkip @0x7e72c`,
  // `GetFuncByteToken(3) @0x874a4`, `bl @0x89224(s8 t0, u8 t1, u8 t2)`,
  // yield `ldrb r5,[evmgr+#0x7c5]` -> @0x8b004. The callee stores the
  // camera block `[ev+#0x7b8] := u16(t2)`, `[ev+#0x7b6] := u16(t1)`,
  // `[ev+#0x7ba] := 0xff`, `[ev+#0x7bc] := 0`, `[ev+#0x7b4] := s8(t0)`,
  // `[ev+#0x7bb] := 0` (@0x8924c-6c), then dispatches the camera object
  // (`[ev+#0x7c0] == 0` alloc path @0x89334, s8(t0) == 0 -> @0x88f1c
  // with r1 = 1, else the `@0x91404`-verdict tail to @0x88f1c/@0x7fb24
  // with r1 = 1). `TickMovie` case 22 @0x870e0 (pinned) holds while
  // `[ev+#0x7ba] != 0` and releases at 0 — a FOURTH park contract
  // (camera-busy, engine-released: the @0x88f1c path synchronously
  // clears 0x7ba via @0x7ffcc/@0x7ffd8; completion clears it elsewhere),
  // unlike op97's ProcEvt countdown, op81's bare host hold, and op41's
  // host-answered route park. No cond body, no TickEvent latch arm, no
  // save round-trip. Host opt-in presents the unbought modal and keeps
  // the busy park until RunEpBuyEvent; bare VM fixtures retain their
  // recorded effect and one-frame yield. Corpus: 5 sites — scene 48
  // chunks 8/9/10 `22(0,3,6) 22(1,4,6) 22(2,5,6)` (the F3 wall,
  // alongside op19) and scene 89 chunk 0 `22(2,1,2)`.
  this.skipping = false;
  this.effects.push({
    type: 'cameraEffect', mapId: this.mapId, opcode: op, operands,
    mode: s8(operands[0]), a: u8(operands[1]), b: u8(operands[2]),
    via: 'CameraWork22',
  });
  // @0x89224 stores busy := 0xff. Bought/part-0 dispatch clears it
  // synchronously through RunEpBuyEvent/FreeEpBuyPop; unbought changes
  // it to popup state 1 (@0x7fc58), holding TickMovie-22 @0x870e0.
  g.cam22Busy4 = 0xff; // @0x89264 arm
  g.cam22Busy4 = 0;    // bought/default VM-only path; the host unbought branch restores state 1 below
  // [rop4-parity-saves] op22 IS `EventMgr::SetEpBuyPop(s8 part, short ev, short ev2) @0x89224` (the part-select box
  // of scene 48 / the episode purchase popup of scene 89): part 0 (`cmp r6,#0 / beq @0x89304` @0x89274) and a
  // BOUGHT part (`GetBuyItem(2, part-1) @0x892dc`, the cond-0 bit of gd+0x1847) go to `RunEpBuyEvent(true)
  // @0x88f1c` = `StopScript` + `CheckAndDoEvent(-1, [+0x7b6] = u16(t1)) @0x88f70` — the chosen part's event
  // (scene 48: events 3 / 4 / 5 -> the F3 / F4 / F5 start chunks, op80 -> 163 / 46 / 177); an unbought part opens
  // the purchase popup (`ChangeEpBuyPopState(1) @0x89320`). The browser opt-in holds that modal;
  // VM-only fixtures retain the recorded effect. The latch rides op35's tail event-goto.
  {
    const epPart = s8(operands[0]);
    const epEvent = u8(operands[1]);
    const idx = epPart - 1;
    const bought = epPart === 0 || (idx >= 0 && idx <= 1 && g.buyItems?.[idx] === 1);
    this.effects[this.effects.length - 1].epBuy = { part: epPart, event: epEvent, bought };
    if (bought) {
      this.epBuyPart4 = epPart;
      this.stopScript4('RunEpBuyEvent');
      this.effects.push({
        type: 'eventGoto', mapId: this.mapId, opcode: op, operands,
        eventId: epEvent, trigger: 255, via: 'RunEpBuyEvent',
      });
      this.rop4PendingGoto = epEvent;
    } else if (this.hostEpisodeBuy4) {
      this.epBuy4 = {
        part: epPart, event: epEvent, cancelEvent: u8(operands[2]), state: 1,
        mapId: this.mapId, operands: [...operands],
      };
      g.cam22Busy4 = 1; // ChangeEpBuyPopState @0x7fc58
      this.wait = 'episodebuy';
      return 0;
    }
  }
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp23({ operands, op }) {
  // @0x8b17c (width 0): `StopSkip @0x7e72c`, then
  // `[_cVar+#0x10] := 2` + `GameImpl::ChangeFrame @0x97bc8`(2, 0xd):
  // `[_cVar+5] := 2`, `[_cVar+6] := 13. `mov r5,#0` unconditional
  // yield; TickMovie case 23 -> DEFAULT @0x86d30 (pinned: table entry
  // @0x86b58 is a branch-to-@0x86d30): exact one-frame `yield`. The
  // SAME callee + register shape as op42 (@0x8b674 zero-arm stores 5,
  // nonzero-arm 6; here the slot byte is the constant 2): readers are
  // host-side only (QuickSave::Init @0xc6070 for +0x10,
  // GameImpl::framemgr_proc @0x987a0 for +5/+6 — the op42 audit).
  // Effect, no bank, no park. Corpus: 1 site (scene 20 F22, argless).
  this.skipping = false;
  this.effects.push({
    type: 'frameMode', mapId: this.mapId, opcode: op, operands,
    slot: 2, frame: 2, sub: 13, via: 'ChangeFrame',
  });
  if (this.hostQuickSave4 === true) {
    // [rop4-parity-saves] `ChangeFrame(2, 0xd)` with `[_cVar+0x10] := 2` hands the frame to
    // QuickSave mode 2 (`FS_SaveDataType(3)`: the Common record + the KGame record), exactly like
    // op42's modes 5 / 6: the script is suspended until `QuickQuit` returns to the GameFrame.
    this.quickSave4 = { mode: 2, via: 'op23' };
    this.wait = 'quicksave';
    return 0;
  }
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp24({ operands, op, g }) {
  // `GameData::ChangeEventCostume @0x91040` via case @0x8b238
  // (width 5): `GetFuncByteToken(5) @0x874a4`, then the 6-arg call
  // (g90, s8 t0, s8 t1, s8 t2, stack s8 t3, stack s8 t4) with
  // `mov r5,#0` UNCONDITIONAL yield; TickMovie case 24 -> DEFAULT
  // @0x86d30 (pinned: table entry @0x86b5c): exact one-frame `yield`.
  // The callee stores the mode byte `[g90+t0+0x187f] := s8(t1)` and,
  // unless t1 == 1, the payload triple via `@0x91000` (u8-masked t2 /
  // t3 / t4 to `[g90+t0*4+{9,10,11}]`); t1 == 1 reads the UI-owned
  // +0x2c bank first (`@0x91030`, written by CostumePageList UI
  // `@0x5d190`-extent) then writes the same triple. [rop4-parity-notebook-c]
  // The VM now BANKS all of it (costume4.js `changeEventCostume4`: the
  // event bank gd+8 / mode bytes gd+0x187f, replayed against 400 native
  // calls) and the readers (`getCostume4`, `RoP4GameSession.costume4`)
  // resolve the sprite sheets of LoadFace / LoadRouteChr through them.
  // READER SWEEP (whole `.text` B/BL scan): `@0x91040`'s SOLE caller
  // is this case (`@0x8b274`); the bank readers are `GameData::
  // GetCostume @0x9110c` (callers: CharMenu::LoadCharSpr @0x502a0,
  // CostumePageList::CPL_LoadCharSpr @0x5d95c, EventMgr::LoadRouteChr
  // @0x82ae0, EventMgr::LoadFace @0x82e10 — all sprite-loading) plus
  // the CostumePage UI arms (`CP_LoadCharSpr @0x58808`,
  // `CPL_ChangeCostume @0x5d190`). NO cond body (@0x8bbc4..@0x8bb88),
  // NO TickMovie arm, NO other op reads either bank back: render-side
  // costume selection only (the effect is still logged, operands verbatim). No park on
  // any contract; no zero-site divergent branch (t1 domain is {1,2}:
  // both the t1 == 1 copy arm, 5 sites, and the direct arm live).
  // The callee indexes `gd + c + 0x187f` / `gd + c * 4 + part + 8` with the raw s8 character: a script character outside 0..8
  // would write past the 9-character banks into the neighbouring GameData cells (no shipped script does; dropped here).
  if (s8(operands[0]) >= 0 && s8(operands[0]) <= 8) changeEventCostume4(g, s8(operands[0]), s8(operands[1]), operands[2], operands[3], operands[4]);
  this.effects.push({
    type: 'costume', mapId: this.mapId, opcode: op, operands,
    slot: s8(operands[0]), mode: s8(operands[1]),
    a: s8(operands[2]), b: s8(operands[3]), c: s8(operands[4]),
    via: 'ChangeEventCostume',
  });
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp25({ operands, op, g }) {
  // Battle-id check (`@0x80fbc` via case @0x8b214, width 1):
  // `GetFuncByteToken(1) @0x874a4`, `ldrsb r1,[evmgr+#0xd6]`, then
  // `bl @0x80fbc`. The callee no-ops when s8(operand) > 8 (`cmp r1,#8;
  // bgt @0x80fe4` — corpus operands are {0,1,8}-shaped, so 8 executes
  // and 9+ would not) and when the skip flag is set (`ldrb +0x7c5;
  // bne` — fast-forward skips the compare AND the busy arm); else it
  // latches `[evmgr+#0xf7] := 1`, copies the operand-indexed sprite
  // row (`@0xcb094` over `[evmgr+#0xf8]`), and stores the compare
  // `[evmgr+#0x140] := ([evmgr+#0x3b0] == s8 operand)` (`ldrsh
  // @0x81018` — the one script-side reader of op60's byte 0), then two
  // presentation sound tails (`@0x49584` r1 = 5/6). The case epilogue
  // yields the skip flag, and TickMovie case 25 `@0x870d0` holds while
  // `+0xf7 != 0` — cleared only Draw-side (`@0x80a18` teardown),
  // minigame-side (`@0xad6ac+`), or by bulk init: NO script clearer,
  // and the decision cell `+0x140` is read only by presentation
  // scene-setup (`ldrb @0x81a08`, called from `@0x8a730`'s engine arm).
  // READER SWEEP (TickMovie arms `@0x86ac8..@0x87270` + all 19 cond
  // bodies `@0x8bbc4..@0x8bb88`): no cond, no TickMovie arm besides
  // its own, no script op reads `+0x140`/`+0xf7` back. Same DISCLOSED
  // COLLAPSE as op22/camera ops: record the check and continue in the
  // same tick (compare ORDER exact, Draw pacing not). No bank, no
  // park. Corpus: 63 sites over scenes {26,86,157}.
  const raw = s8(operands[0]);
  if (raw > 8 || this.skipping) {
    this.effects.push({
      type: 'battleCheck', mapId: this.mapId, opcode: op, operands,
      applied: false, reason: raw > 8 ? 'operand-guard' : 'skip',
      via: 'op25',
    });
    return 1;
  }
  const match = (g.battleId4 | 0) === raw ? 1 : 0;
  this.effects.push({
    type: 'battleCheck', mapId: this.mapId, opcode: op, operands,
    applied: true, battleId: g.battleId4 | 0, match, via: 'op25',
  });
  // H1 `camera-effect-ops-collapse`: `@0x80fbc` latches [+0xf7] := 1
  // (sprite row copy @0xcb094 + the `+0x140 := (battleId == s8 op)`
  // compare, both banked) and TickMovie-25 `@0x870d0` HOLDS while it
  // reads != 0 (@0x86d88 — the skip byte is eaten at the terminus, so
  // holding is honest). The byte clears ONLY Draw-side (`@0x80a18`
  // teardown), minigame-side (`@0xad6ac+`) or by bulk init — no script
  // clearer — so the park ends at the host's `resolveBattleCheck()`
  // verb (the resolveCredits shape; hunk for H3 in the H1 record).
  // Corpus: 63 sites over the three op60 battle scenes {26,86,157}
  // (P4-D `battle-wait-never-mounted` owns the same scenes).
  g.battleCheckHold4 = 1;
  this.wait = 'battleCheck';
  return 0;
}

/** @this {any} @returns {any} */ function execOp26() {
  // GameOver @0x8b1fc: `LoadGameOver @0x80f6c`, argless (the
  // ending id is NOT in the op — 75 corpus sites, all width-0), yield
  // the skip flag. TickMovie case 26 @0x870c0 stays BUSY (via @0x86d88)
  // while `[evmgr+#0x141]` != 0xff (`ldrb @0x870c0; cmp #0xff
  // @0x870c4; bne HOLD`). Parked as the typed gameover wait; the hold
  // cells are mirrored on `this.gameoverHold` (column `+0x143` := 0
  // `@0x80fa8`, frame `+0x184` := 0 `@0x809e0`, busy `+0x141` := mode 0
  // `@0x809e4` via the `@0x809d8` tail with r1 = 0 `@0x80fa0`) and the
  // clearing writer is `FreeGameOver @0x809a0` (busy := 0xFF `@0x809b8`
  // = the TickMovie-26 release, column cleared `@0x809bc`), reached
  // from the `DrawGameOver @0x81864` column>3 tails (`b @0x809a0`
  // `@0x8196c`/`@0x819a4`) — see resolveGameOver below, which models
  // exactly that release and resumes the same chunk.
  // NO-KIND finding: `bl @0x80f6c` has exactly one caller binary-wide
  // (`@0x8b208`, inside this op26 body) and takes no kind operand —
  // r0 is the EventMgr only, the sprite binding is fixed immediates
  // (def `0x5ff` `@0x80f84/90`, image `0x5db` `@0x80f88/98` via
  // `SP_LoadSpriteRes @0xcb094`), and the `@0x809d8` mode-2 arm (which
  // would tail straight to FreeGameOver via `b @0x809a0 @0x809ec`) is
  // unreachable from LoadGameOver (r1 is always 0 there). RoP2's
  // `interp+0x45e` / `%100` quotient routing is gone (coverage.md §4:
  // "Gameover carries no id/kind at all"), so the pending id stays
  // null and every death-shaped chunk carries its scripted op111 next.
  this.gameoverHold = { column: 0, frame: 0, busy: 0x00 };
  this.effects.push({ type: 'gameover', mapId: this.mapId, via: 'op26' });
  this.pendingRequest = { type: 'gameover', id: null };
  this.skipping = false; // StopSkip @0x7e72c at @0x8b200, before LoadGameOver
  this.wait = 'gameover';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp27({ operands, op }) {
  // @0x8b1dc (width 0): `mov r3,#1; strb [evmgr+#0xb9]`,
  // tail @0x8b1e4: `ldr r0,[GOT-obj+#0xb0]` (sound manager) ->
  // `SoundMgr::StopSound @0xc9570`, `mov r5,#0` unconditional yield.
  // TickMovie case 27 -> DEFAULT @0x86d30 (release next frame): exact
  // one-frame `yield`. The +0xb9 cell IS read back (TickEvent @0x8948c
  // reroutes the pump through ChangeFrame(3,6) @0x895d4 while set, which
  // also clears the context byte `[ctx+#0xf] := 0` — always 0 in-port:
  // the clear is its only in-guest writer), but by engine-pump code
  // only: no cond, no TickMovie arm, no switch bank — an effect,
  // banked no pixel. (op39 stores the adjacent +0xb8 with the same
  // StopSound tail and one-frame yield; that cell IS banked, as
  // titleFlag4, and read by postDrain at the script end, P4-C08.)
  // 51 corpus sites, argless.
  this.effects.push({
    type: 'soundStop', mapId: this.mapId, opcode: op, operands,
    flagByte: 0xb9, via: 'StopSound',
  });
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp33({ operands, op, g }) {
  // @0x8b84c: `GetFuncByteToken(1) @0x874a4`, kind switch on
  // the u8 token byte. Kinds write the game-data menu triple
  // gd+0x1878/0x1879/0x187a (read by `GameFrame::SelectMenu @0x9727c`
  // menu gating, round-tripped by FS_Load/SaveDGameData): kind 0 ->
  // [1,1,1] @0x8b970, kind 1 -> [0,1,1] @0x8b9e8 (r5 itself lands in
  // the two set cells), kind 2 -> [0,1,0] @0x8ba24, kind 3 -> [0,0,0]
  // @0x8b880. Every arm falls to the @0x8b004 epilogue with r5 = 0
  // (unconditional yield); TickMovie case 33 -> DEFAULT @0x86d30
  // (pinned) releases on the next tick: exact one-frame `yield`.
  // Corpus domain is exactly {0,1,2,3} (149 sites); kind > 3 takes
  // @0x8b174 (`mov r5,#0`: no write, same one-frame yield).
  const kind = u8(operands[0]);
  const table = { 0: [1, 1, 1], 1: [0, 1, 1], 2: [0, 1, 0], 3: [0, 0, 0] };
  const triple = (/** @type {any} */ (table))[kind] ?? null;
  if (triple !== null) setMenuFlags4(g, triple);
  this.effects.push({
    type: 'menuFlags', mapId: this.mapId, opcode: op, operands,
    kind, wrote: triple !== null, flags: triple === null ? [...g.menuFlags4] : [...triple],
    via: 'op33kind',
  });
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp34({ entry, ins, operands, diag, op }) {
  // Minigame launch (`MiniGame::Result` verdict contract,
  // case @0x8b814, width 4): `StopSkip @0x7e72c`, `[ev+#0xf4] := 0`,
  // `GetFuncByteToken(4) @0x874a4`, `[ev+#0xf5] := u8(d8)`,
  // `[ev+#0xf6] := u8(d9)`, `mov r5,r6` (= 0) unconditional yield.
  // `TickEvent @0x8935c` (pending latch 0x22, f4 == 0) constructs the
  // 0x358B MiniGame object, resolves the string token via
  // `getString @0xa00c8`, calls `MiniGame::Initialize @0xb26d0`,
  // sets f4 = 1 and pairs `TimerPause(0) @0x91cd8` (the pause pairing
  // is clock-side with no VM reader: banked nothing). While f4 == 1,
  // `EventMgr::Process @0x8acd8` ticks `MiniGame::Process @0xb0818`
  // every frame (`@0x8ada8`); after the verdict `FreeMiniGame` sets
  // f4 = 2. `TickMovie` case 34 `@0x8716c` holds while f4 <= 1 and
  // releases at 2: the `minigame` park (same wait class as route/qte/
  // showTitle — host-resolved, skip does NOT release: `MovieSkip`
  // forwards a live minigame into `MiniGame @0xafbb8` via `@0x86600`).
  // The port constructs inline at dispatch (the native one-frame
  // deferral is unobservable: no host runs between dispatch and the
  // park) and parks immediately.
  // Operands `[gameIdx, strTok, d8, d9]`; d8 is WIN and d9 is LOSE
  // (`FinishMiniGame @0x89810`: bool-1 -> f5 <- d8 `@0x8986c`,
  // bool-0 -> f6 <- d9 `@0x89880` — the opposite of the recon
  // failEvt/sucEvt labels). Verdicts write NO bank (`@0x89810-0x898a0`
  // holds zero stores); the dispatch re-enters `CheckAndDoEvent` with
  // trigger 0xFF via resolveMinigame below. Corpus: 31 sites, all 11
  // gameIdx values live, strTok 18..107.
  this.skipping = false;
  const gameIdx = u8(operands[0]);
  const textId = u8(operands[1]);
  const winEvt = u8(operands[2]);
  const loseEvt = u8(operands[3]);
  const prompt = this.mapString(textId, diag);
  let session;
  try {
    session = launchMinigame({
      gameIdx, prompt, winEvt, loseEvt,
      data: this.minigameLaunchData(gameIdx, prompt),
    });
  } catch (error) {
    this.halt({
      message: `Game(rop4): op34 gameIdx ${gameIdx} launch rejected (${(/** @type {any} */ (error)).message}) at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 0;
  }
  this.minigame = session;
  this.effects.push({
    type: 'minigameLaunch', mapId: this.mapId, opcode: op, operands,
    gameIdx, textId, prompt, winEvt, loseEvt, via: 'MiniGameInitialize',
  });
  this.wait = 'minigame';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp35({ operands, op }) {
  // @0x8b7fc: `GetFuncByteToken(1) @0x874a4`, then `mov r5,#0`
  // unconditional yield. The operand is a TAIL EVENT-GOTO, not a hold:
  // TickEvent's latch-`0x23` arm (`@0x893F0 -> @0x894CC -> @0x89420`,
  // driven per-frame by `PreRender @0x8a958`) dispatches
  // `CheckAndDoEvent(0xFF, s8(operand))` on the next frame; events
  // `0x80..0xFE` miss in DoEvent (getToken < 0) and the 0xFF byte
  // skips. All 311 corpus sites are chunk-final with operands 1..34
  // (zero 0xFF), so the latch always survives to the next PreRender.
  // The TickMovie-35 `@0x86d88` hold fires ONLY for operand 0xFF
  // (native-only: zero corpus sites) — kept exactly there. The port
  // defers the dispatch to the next tick (pendingGoto) rather than
  // running it inline: a mid-chunk op35 dispatches after the drain,
  // observably different only where no corpus site exists. No StopSkip
  // on this path (the latch arm has no skip check): op35 chains even
  // while skipping.
  const eventId = s8(operands[0]);
  if (eventId === -1) {
    this.effects.push({ type: 'reservedHold', mapId: this.mapId, opcode: op, operands, via: 'op35' });
    this.wait = 'hold';
    return 0;
  }
  this.effects.push({
    type: 'eventGoto', mapId: this.mapId, opcode: op, operands,
    eventId, trigger: 255, via: 'CheckAndDoEvent',
  });
  this.rop4PendingGoto = eventId;
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp36({ operands, op, g }) {
  // @0x8b7c0 (width 1): `GetFuncByteToken(1) @0x874a4`,
  // `gd+0x187B := (u8t0 != 0)` (`subs r1,r1,#0; movne r1,#1`
  // @0x8b7e0-4, game-data obj via GOT `[r7+GOT]+0x90`), `mov r5,#1`
  // CONTINUE; TickMovie case 36 -> DEFAULT @0x86d30 (release next
  // frame). The cell IS read back (@0x971e4 menu/UI gate, @0xc59e4/
  // @0xc5fdc/@0xc60e4 flag checks, save round-trip @0x8dd98): banked
  // STATE in menuByte4, exactly like op33's triple. No park — no
  // countdown (unlike op97), no hold cell (unlike op81's +0x18c).
  // Corpus domain is exactly {0,1} over all 148 sites, but the native
  // `subs/movne` normalizes ANY nonzero byte to 1: replicate that.
  const value = u8(operands[0]) !== 0 ? 1 : 0;
  g.menuByte4 = value;
  this.effects.push({
    type: 'menuByte', mapId: this.mapId, opcode: op, operands,
    value, via: 'op36',
  });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp37({ operands, op, g }) {
  // @0x8b788 (width 2): `GetFuncByteToken(2) @0x874a4`, then
  // `bl @0x900bc(obj, u8(t0), u8(t1) != 0)` where obj = `[gd+0x90]`
  // (same GOT literal @0x8ba64 as op36), `mov r5,#1` CONTINUE;
  // TickMovie case 37 -> DEFAULT @0x86d30 (pinned) is never consulted.
  // The callee ALWAYS runs `BitSet @0x8fea8(obj, obj+5, t0, flag)`:
  // bitfield byte `[obj+5+t0/4]` bit `((3-t0%4)*2) := flag`; then iff
  // flag == 1 and s16(t0) != -1 it tails to @0x90080, which stores
  // `[obj+0x53+t0] := 1` iff 0 <= t0 <= 4 (r5 is preserved across the
  // call, so the CONTINUE survives). No StopSkip on this path.
  // READER SWEEP: the `[obj+0x53+t0]` reader @0x90058 has ZERO refs
  // anywhere (no bl, no b); the 2-bit gd+5 bank IS read back — by
  // op13's `SetCursorType @0x888ac` arm (`GetCountEnableChar(gd, 0)
  // @0x9027c` over ids 0..8, mapped with the tail131329 landing) — so
  // the BitSet write below is banked STATE in passCharBytes4
  // (`setSwitchPassChar4`, ids 0..8; above-8 halts: native has NO
  // guard here and would write neighbour bytes (unmodelled), so the
  // port fails closed like cond 1's negative-id halt — stricter than
  // native, never fires in-corpus (t0 max is 7)), while the
  // +0x53 store stays effect-class (no reader). The bit-test fns
  // @0x8fefc/@0x8ff2c read
  // ev+0x36e/0x376/0x38d bitfields (the select system), never obj+5;
  // no cond body, no TickMovie/TickEvent arm, no save round-trip reads
  // obj+5/obj+0x53 back (save transport is sibling-owned; the bank is
  // run-state in-port, disclosed). An effect + one banked bit, no
  // pixel (the op108/op109
  // fire-and-forget precedent). DEVICE GLOSS UNKNOWN: the bits sit
  // BGM-adjacent in the corpus (scene 53 chunk 3 `37(4,1) 37(2,1)
  // 37(1,1) 37(5,0)` immediately before `108(19)`), which suggests an
  // audio-channel flag — NOT asserted. Corpus: 119 sites; scene-bank
  // domain t0 {0..7}, t1 {0,1}.
  const index = u8(operands[0]);
  const on = u8(operands[1]) !== 0;
  setSwitchPassChar4(g, index, on ? 1 : 0); // BitSet @0x8fea8(obj, obj+5)
  this.effects.push({
    type: 'bitFlag', mapId: this.mapId, opcode: op, operands,
    index, on, via: 'op37',
  });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp38({ operands, op }) {
  // QTE launch (`QTE::init`, case @0x8b6e4, width 6):
  // `StopSkip @0x7e72c`, `new 0x74 + QTE::C1 @0xc5788` (screen rect
  // from the camera object `[gctx+0x98]+0xa/+0xc/+0xe/+0x10`),
  // stored at `[ev+#0xbc]` with the active flag `[ev+#0xba] := 1`,
  // `GetFuncByteToken(6) @0x874a4`, `QTE::init @0xc55cc` with
  // `(x = s8(d6), y = s8(d7), kind = s8(d8), aux = s8(d9),
  // A = s8(da), B = s8(db))`, then the skip-flag yield. `[+0x5b] <-
  // da`, `[+0x5c] <- db`, `[+0x6e] := 0` at `@0xc5690/@0xc5694/
  // @0xc56a8`. `TickMovie` case 38 `@0x8715c` holds while
  // `[ev+#0xba] != 0` and releases at 0: the `qte` park (same wait
  // class as minigame/route/showTitle — host-resolved; skipping
  // takes the `MovieSkip` latch-38 `@0x8697c` release path).
  // `EventMgr::Process @0x8acd8` polls `QTE::proc @0xc5560` BEFORE
  // the minigame tick (`@0x8ad50` vs `@0x8ada8`); on finish
  // (`low byte != 0xff @0x8ad64`) `getProcEvtNum @0xc49d0` samples
  // `[+0x6e] != 0` (WIN) -> `[+0x5b]` = da (`ldrbne @0xc49d8`) else
  // (LOSE/timeout) -> `[+0x5c]` = db (`ldrbeq @0xc49dc`) — WIN routes
  // to operand 4 and LOSE to operand 5, the opposite of the recon
  // evtFail/evtSucc labels — then `TimerPause(1)`, `FreeQTE @0x8482c`
  // and `CheckAndDoEvent(ev, -1, N) @0x88eb8`. The `[+0x6e] := 1`
  // writers are the mash-gauge saturate (`@0xc501c` phase 2) and the
  // in-window tap resolve (`strbls @0xc5408`); the win/lose sprites
  // (`0x55` vs `0x56 @0xc4eb8-4ed4`) corroborate the polarity. The
  // verdict arm holds zero stores: no bank. Corpus: 125 sites, kinds
  // 0..7 all live, da 1..32, db 0,2..33. The port is host-driven (no
  // per-frame proc — the input sibling owns polling): resolveQte
  // below samples the same cells.
  this.skipping = false;
  const qte = new QteSession();
  qte.start({
    xPct: s8(operands[0]),
    yPct: s8(operands[1]),
    kind: s8(operands[2]),
    aux: s8(operands[3]),
    winEvt: u8(operands[4]),
    loseEvt: u8(operands[5]),
  });
  this.qte = qte;
  this.qtePendingProc4 = true;
  this.effects.push({
    type: 'qteStart', mapId: this.mapId, opcode: op, operands,
    xPct: qte.xPct, yPct: qte.yPct, kind: qte.kind, aux: qte.aux,
    winEvt: qte.winEvt, loseEvt: qte.loseEvt, via: 'QTEInit',
  });
  this.wait = 'qte';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp39({ operands, op }) {
  // @0x8b6d8 (width 0): `mov r3,#1; strb [evmgr+#0xb8]`,
  // tail @0x8b1e4: `ldr r0,[GOT-obj+#0xb0]` (sound manager) ->
  // `SoundMgr::StopSound @0xc9570`, `mov r5,#0` unconditional yield.
  // TickMovie case 39 -> DEFAULT @0x86d30 (release next frame): exact
  // one-frame `yield`. The +0xb8 cell IS read back: TickEvent's end-of-script arm (@0x89480) requests ChangeFrame(1, r8 = 0)
  // @0x895e8 while it is set. Banked as `titleFlag4` and read by postDrain (P4-C08); no cond, no TickMovie arm reads it.
  this.effects.push({ type: 'soundStop', mapId: this.mapId, opcode: op, operands, via: 'StopSound' });
  this.titleFlag4 = 1; // strb r3,[r4,#0xb8] @0x8b6dc: every op39, not only the episode-decline ones
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp40({ operands, op, g }) {
  // Pass-char s16-block clear (`SetSwitch @0x87b00` number 0x28
  // = op 40 via case @0x8b770: `mov r1,r6; bl SetSwitch @0x87b00`,
  // width 0 — the case fetches nothing). Tier-2 slot 0 @0x87d34
  // (`sub r6,#0x28; cmp #0x50` dispatch @0x87b58-60) loads
  // `[global+0x90]` and tails (`b @0x90fc0`, the slot's SOLE
  // binary-wide caller) to the fill loop: `mvn ip,#0` + 165 `strh`
  // stores of -1 stepping r2 by 2 to 0x14A (`cmp r2,#0x14a
  // @0x90fe0`, 330 bytes at gd+0x16B8 — the save "len 330" is BYTES,
  // 165 s16 cells, matching the SlotEvent "+0x14A block" label).
  // Then `mov r5,#0` unconditional yield; TickMovie case 40 ->
  // DEFAULT @0x86d30 (table @0x86afc+40*4, pinned): exact one-frame
  // `yield`, no park on any of the four contracts (no ProcEvt arm,
  // no +0x18c hold, no route, no +0x141 gameover cell).
  // READER SWEEP (base-derivation, not a glance — direct imm cannot
  // encode 0x16B8): all 14 `+#0x1680` users binary-wide classified —
  // 8 are FS_Save/Load round-trip (@0x8cf94/@0x8d5a8/@0x8d804/
  // @0x8dc54/@0x8e330/@0x8ea54/@0x8ee1c/@0x8fb5c), this slot's own
  // @0x90fd0, the gd+0x167A bit-switch getter @0x90f64, the gd+0x16AE
  // neighbour-bank writer @0x92e00 (`bl @0x8ff2c` bit shape, 10 bytes
  // ABUTTING this block), the DGame zero-fill init @0x93abc, and 2
  // Draw reads (@0xcb5dc/@0xcc604, presentation-side). No cond body
  // (all 19 `@0x8bbc4..@0x8bb88`), no TickMovie arm, no op case reads
  // the block back. Banked STATE anyway: save-persisted (DGame
  // +0x140A and SlotEvent +VAR, 330 B) with an exact bulk-clear
  // writer — the op113/saveByte4 precedent. `passChar4`, 165 s16,
  // default 0 (zero-filled DGame base); op40 is the sole script
  // writer. Corpus: 3 sites, argless.
  g.passChar4 = new Array(ROP4_PASSCHAR_CELL_COUNT).fill(-1);
  // `@0x90fec-0x90ff4`: the fill ends `b SetTimeLineSelect(0,0) @0x90f8c`
  // (`strb r2,[gd+0x187d]` / `strb r1,[gd+0x187c]`): the timeline select
  // cells go back to 0 (unicorn state-differential).
  g.timelineSel4 = [0, 0];
  this.effects.push({
    type: 'passCharClear', mapId: this.mapId, opcode: op, operands,
    cells: ROP4_PASSCHAR_CELL_COUNT, value: -1, via: 'SetSwitch28',
  });
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp41({ entry, ins, operands, diag, op }) {
  // `EventMgr::LoadRouteSelect @0x87774` via case @0x8b6bc
  // (width 1, the route id u8; the case body fetches the byte itself
  // via `GetFuncByteToken @0x874a4 @0x87788-8C`). `StopSkip @0x7e72c`
  // ends fast-forward (select precedent), then LoadRouteSelect latches
  // the route id (`[evmgr+#0x26c]`), the option count (`+0x26D` =
  // non-`-1` bytes among row bytes [0..2]) and the answer cell reset
  // (`+0x2CB := 0xFF` via `LoadRouteChr @0x82AE0`), and yields the
  // cleared skip flag. The port parks the `route` wait over the frozen
  // 22-row table (CSV group 11, asset df1593, transposed): the host
  // `respondRoute(index)` commits bar k, which TickEvent's latch-`0x29`
  // arm (`@0x893F0-41C`) consumes as `CheckAndDoEvent(0xFF, s8(dst))`.
  // NO select-switch bank is written (no SetSelectSwitch/
  // MakeSelectedData anywhere on the route path) — op41 is NOT one of
  // the selects 104-107. Corpus domain is exactly 0..21 (22 sites);
  // out-of-range ids halt (native row pointer unmodelled).
  this.skipping = false;
  const routeId = u8(operands[0]);
  const row = ROP4_ROUTE_TABLE[routeId];
  if (row === undefined) {
    this.halt({
      message: `Game(rop4): op41 route id ${routeId} outside the 22-row table 0..21 (LoadRouteSelect @0x87774 row pointer unmodelled) at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 0;
  }
  this.route = { routeId, count: row.count, dsts: [...row.dsts] };
  this.effects.push({
    type: 'routeMenu', mapId: this.mapId, opcode: op, operands,
    routeId, count: row.count, dsts: [...row.dsts], via: 'LoadRouteSelect',
  });
  this.wait = 'route';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp42({ operands, op }) {
  // @0x8b674 (width 1): `GetFuncByteToken(1) @0x874a4`,
  // StopSkip @0x7e72c, then token u8==0 -> [_cVar+#0x10] := 5 (@0x8b6a4)
  // else 6 (@0x8b95c; every nonzero takes this arm natively), then
  // `GameImpl::ChangeFrame @0x97bc8`(2, 0xd): [_cVar+5] := 2,
  // [_cVar+6] := 13. `mov r5,#0` unconditional yield; TickMovie case
  // 42 -> DEFAULT @0x86d30: exact one-frame `yield`. Readers are
  // host-side only (QuickSave::Init @0xc6070 for +0x10,
  // GameImpl::framemgr_proc @0x987a0 for +5/+6): effect, no bank.
  // Corpus domain is exactly {0,1} (55 sites); nonzero is slot 6.
  const slot = u8(operands[0]) === 0 ? 5 : 6;
  this.skipping = false;
  this.effects.push({
    type: 'frameMode', mapId: this.mapId, opcode: op, operands,
    slot, frame: 2, sub: 13, via: 'ChangeFrame',
  });
  if (this.hostQuickSave4 === true) {
    // [rop4-parity-saves] `GameImpl::ChangeFrame(2, 0xd)` hands the frame to
    // QuickSave (`QuickSave::Init @0xc6058`, mode = `[_cVar+0x10]` 5 / 6):
    // the GameFrame (and its script) is suspended until the popup quits
    // (`QuickSave::QuickQuit @0xc59ac` -> `ChangeFrame(3, 2)`). The host
    // owns the checkpoint save / reload + the popup; it resumes with
    // `resolveQuickSave4`.
    this.quickSave4 = { mode: slot, via: 'op42' };
    this.wait = 'quicksave';
    return 0;
  }
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp43({ operands, op, g }) {
  // Credits roll (case @0x8b65c, width 0, argless): `StopSkip
  // @0x7e72c` (`bl @0x8b660`), then `bl EventMgr::LoadStaff @0x83630`
  // (`@0x8b668`) which arms the staff-busy byte `[evmgr+#0x77c] := 1`
  // (`mov r3,#1; strb @0x83650`), then yield the skip flag (`ldrb
  // r5,[evmgr+#0x7c5] @0x8b66c`, `b @0x8b004 @0x8b670`). TickMovie
  // case 43 @0x870b0 (table @0x86afc+43*4, pinned) holds while
  // `+0x77c != 0` (`ldrb @0x870b0; cmp #0 @0x870b4; beq RELEASE
  // @0x86d30 @0x870b8, else HOLD @0x86d88 @0x870bc`) and releases at
  // 0. The clearer is Draw-side `FreeStaff @0x7ff90` (`+0x77c := 0
  // @0x7ffbc`, the DrawStaff @0x81e2c completion tail `b @0x7ff90
  // @0x82068`) — modelled by the host `resolveCredits()` below, the
  // same shape as op81's bare hold (host-completed, no countdown, no
  // route dispatch, no gameover byte). Skipping releases WITHOUT
  // clearing (MovieSkip slot 43 @0x86824 -> @0x86968 `mov r0,#1`,
  // the same instant-release word as slot 35 — a skip-release, NOT
  // the @0x8697c stay arm battle/minigame/qte take).
  // READER SWEEP: `+0x77c` writers binary-wide are LoadStaff's arm
  // (@0x83650), FreeStaff's clear (@0x7ffbc) and scene-init bulk
  // clears (@0x8c38c/@0x8c868); readers are TickMovie-43 (@0x870b0),
  // the skip-key latch poll (@0x862a4, fast-forward gating — the
  // KeyStaff @0x7e720 impulse, presentation-side) and the TickEvent
  // pre-dispatch poll (@0x8a9b8). No cond body (@0x8bbc4..@0x8bb88),
  // no other TickMovie arm, no op, no save lane reads it back: the
  // park cell is banked STATE (staffBusy4) exactly like battleBusy4.
  // Corpus: exactly 2 sites, both argless — `bank:455:F0` (paired
  // in-chunk with ending-35 unlock `[..., 43, ..., 72, 111(35), 39]`)
  // and `bank:456:F0` (mid-slideshow; unlock `111(36)` lives in F1).
  // The roll fires ONLY where the script puts op43: never per-ending
  // (that would be RoP2's shape, refuted by the corpus), and RoP2's
  // slot-26 (`EventMgr_freeStaff @0x3b844`) / RoP3's slot-30
  // (`@0x46120`) credits contracts are NOT ported (pack 4 keys waits
  // by opcode, and neither offset matches `+0x77c`).
  this.skipping = false;
  g.staffBusy4 = 1;
  this.effects.push({
    type: 'credits', mapId: this.mapId, opcode: op, operands,
    via: 'LoadStaff',
  });
  this.wait = 'credits';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp44({ operands, op, g }) {
  // Ins-timer program (`EventMgr::SetParam1 @0x88708` 0x2c arm
  // @0x88768 via case @0x8b594, width 3): value = s16 LE token0..1
  // (`UM_ByteToInt16 @0xd2818`), show = (u8(token2) == 1).
  // value <= 0 (`ble @0x8888c`): tail the GameData ins-timer stop
  // `@0x92044` — durSs [+0x189a] := -1, expiryEvt [+0x189c] := 0xff
  // (plus the Draw-teardown `@0xca93c` presentation tail).
  // value > 0: `bl @0x92964(obj, show, value*1000 ms, sign, stack
  // show)` — `@0x92044` init first (durSs := -1), then accMs
  // [+0x18a0/+0x18a4] := value*1000, +0x18a8 := now, base [+0x18b0]
  // rebased, expiryEvt := 0, `SetRunFlag @0x91cd8(gd, 0 then 1)` so
  // runFlag [+0x18b8] := 1, show [+0x18b9] := show; iff show: the
  // `@0xcb094` sprite copy + [+0x18fc] := 0 + `@0x9ea64` UI tail (all
  // three render/UI-side). The shared case epilogue is
  // `mov r5,#1 @0x8b5a4` CONTINUE — the latch is never armed, so
  // TickMovie-45's hold (which polls the ev+0xea latch, not gd cells)
  // cannot engage: NO park on any of the four contracts (no ProcEvt
  // countdown, no +0x18c hold, no route, no +0x141 gameover cell).
  // Read back by cond 12 (`timerRemain @0x8bde0` over acc-hi) with the
  // op45/op46 bank mates: banked STATE in insTimer4 (accMs, runFlag,
  // durSs, expiryEvt). The per-frame consumer `@0x92214` of
  // +0x18b9/+0x18fc IS now modelled (`tickTimer4` below + the
  // `src/render/rop4/timerhud.js` paint): the wall clock is injected by
  // the host (`this.nowMs4`), `startTimer4` folds the native arm-time
  // [gd+0x18a8] into `baseMs` (so no new save lane), and the show byte
  // rides `this.timerShow4` (run-state; native save-persists it via
  // `strb @0x8ea80` — disclosed gap). Corpus: 93 sites, values
  // {0:47, 10..180}, show {0:57, 1:36}; the value-0 stop arm is live
  // (47 sites), not native-only.
  const value = s16(operands[0], operands[1]);
  const show = u8(operands[2]) === 1;
  const t = g.insTimer4;
  if (value <= 0) {
    // `ble @0x8888c` -> tail `b TimerOff @0x888a0`: the FULL native stop —
    // TimerInit zero (limit/stamp/elapsed/show/pause) + dur := -1,
    // evt := 0xff (`@0x92044`), pinned by the Unicorn vectors.
    clk4.timerOff(this.clock4());
    this.syncTimerArmed4();
    this.effects.push({
      type: 'timerStop', mapId: this.mapId, opcode: op, operands,
      value, via: 'op44stop',
    });
    return 1;
  }
  // `bl @0x92964 TimerOn`: TimerOff first, limit := value*1000, stamp :=
  // currentTime, show byte, then TimerPause(0) + TimerPause(1) — the
  // timer is ARMED PAUSED (`applyTimerGate4` runs it in state 3). The
  // fired-once latch re-arms with the fresh program.
  clk4.timerOn(this.clock4(), value * 1000, show ? 1 : 0, Number.isFinite(this.nowMs4) ? this.nowMs4 : 0);
  this.syncTimerArmed4();
  g.timerLatch4 = -1;
  this.effects.push({
    type: 'timerProgram', mapId: this.mapId, opcode: op, operands,
    value, show, accMs: t.accMs, via: 'op44program',
  });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp45({ operands, op, g }) {
  // Ins-timer add/consume (`GameData::TimerTimePlus @0x920a0`)
  // via the porch `@0x8b5f0` (width 3: `[s16lo, s16hi, scale]`):
  // amount = s16 LE, k = (u8(scale)==0 ? 0xff : 1), delta =
  // s8((amount*k) & 0xff) (native `lsl24/asr24` wrap — the mask is
  // load-bearing: single-subtract s8 breaks every amount != 1).
  // Scale 0 = consume (156 corpus sites, negative delta), scale 1 =
  // add (5 top-up sites). `TimerTimePlus @0x920a0` adds
  // delta*1000 ms to the 64-bit acc at gd+0x18a0/+0x18a4 and reports
  // 0xff (still running or idle) / 0 (consumed to zero with a
  // programmed duration: dispatch path) / 1 (consumed with dur -1:
  // fixed event 3). The case stores ret&0xff to `[evmgr+#0xea]`
  // (`@0x8b648`) and CONTINUES iff ret == 0xff, else YIELDS; the
  // TickMovie-45 `@0x870a0` hold + TickEvent latch-`0x2d` `@0x89554`
  // dispatch run on the following frames (a dispatch-consumed latch:
  // NEITHER op97's countdown NOR op81's open-ended hold). The port
  // banks the acc/runFlag/dur/expiry cells (cond 12's future read
  // path) and defers the expiry dispatch to the next tick through the
  // shared dynamic helper. Corpus amounts {1,2,3,5,10,20,30}.
  const amount = s16(operands[0], operands[1]);
  const delta = s8((amount * (u8(operands[2]) === 0 ? 0xff : 1)) & 0xff);
  const t = g.insTimer4;
  const clock = this.clock4();
  // `TimerTimePlus @0x920a0` on the live cells (vector-verified in
  // clock4.js): entry gate limit > 0; a consume that reaches the limit
  // CLAMPS it to 0 (never a negative sum); dur == -1 -> TimerOff + ret
  // 1, else TimerPause(1) + `vtable+0x44(-5)` + ret 0; otherwise 0xff.
  const evtBefore = clock.evt;
  const plus = clk4.timePlus(clock, delta, Number.isFinite(this.nowMs4) ? this.nowMs4 : 0);
  this.syncTimerArmed4();
  const ret = plus.ret === -1 ? 0xff : plus.ret;
  g.timerLatch4 = ret === 0xff ? -1 : ret; // strb ret&0xff; s8 view
  if (ret === 0xff) {
    this.effects.push({ type: 'timerTimePlus', mapId: this.mapId, opcode: op, operands, delta, accMs: t.accMs });
    return 1;
  }
  if (ret === 1) {
    this.effects.push({ type: 'timerStop', mapId: this.mapId, opcode: op, operands });
  } else {
    this.effects.push({ type: 'timerExpiredUI', mapId: this.mapId, opcode: op, operands, via: '@0x92148(-5)' });
  }
  // Expiry: YIELD one frame; the TickEvent latch-0x2d @0x89554
  // dispatch runs on the next tick (CheckAndDoEvent(-1, event) +
  // latch clear -> release) via the shared helper.
  let event;
  if (ret === 1) { event = 3; } // @0x89560-68 fixed-event arm
  else {
    // `@0x8959c`: r6 := u8[gd+0x189c] is read BEFORE `InitTimerTick
    // @0x91500` normalises (dur <= 0 -> evt := 0xff, dur := -1), so the
    // dispatched event is the PROGRAMMED one even for durSs == 0 (the 34
    // op46(0, _, 3) sites); the old port dispatched the normalised 0xff.
    event = evtBefore;
    clk4.initTimerTick(clock);
  }
  this.effects.push({ type: 'timerExpiry', mapId: this.mapId, opcode: op, operands, delta, expired: true, event });
  this.rop4PendingGoto = event;
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp46({ operands, op, g }) {
  // Ins-timer duration program (case @0x8b0e0, width 3:
  // `GetFuncByteToken(3) @0x874a4`, `durSs [gd+0x189a] := s16 LE
  // token0..1` (`UM_ByteToInt16 @0xd2818` over `r4+0xd6 @0x8b0f4`,
  // `strh [gd+0x189a] @0x8b11c`), `expiryEvt [gd+0x189c] :=
  // u8(token2)` (`ldrb [r4+0xd8] / strb @0x8b120-24`), `mov r5,#1`
  // CONTINUE (`b @0x8b004`). No skip read, no latch arm, no hold
  // cell — TickMovie is never consulted (the op44 CONTINUE
  // precedent); TickMovie case 46 -> DEFAULT @0x86d30 anyway
  // (table @0x86afc+46*4, pinned). No park on any of the four
  // contracts. Read back by cond 12 (`timerRemain @0x8bde0`, the
  // acc-hi + expiryEvt normalizer path) with the op44/op45 bank
  // mates: banked STATE in insTimer4 (durSs, expiryEvt cells
  // pre-exist). Corpus: 49 sites (47 reachable), s16
  // {0:34, 1:7, 10, 15, 20, 30, 40, 45} with hi always 0,
  // expiryEvt always 3. The value-0 arm is live (34 sites store
  // durSs := 0) — NOT the @0x92044 stop pattern: op46 has no `ble`,
  // it stores unconditionally, so no branch is native-only.
  const durSs = s16(operands[0], operands[1]);
  const expiryEvt = u8(operands[2]);
  const t = g.insTimer4;
  t.durSs = durSs;
  t.expiryEvt = expiryEvt;
  this.effects.push({
    type: 'timerDuration', mapId: this.mapId, opcode: op, operands,
    durSs, expiryEvt, via: 'op46duration',
  });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp47({ operands, op, g }) {
  // Item-remove (`EventMgr::SetItemScript` id 0x2f @0x88698)
  // via case `@0x8b09c` (width 1: `[item]`): `GetFuncByteToken(1)`,
  // `@0x835cc(u8 item)` tails to `@0xa3c84`, which scans the 16
  // halfword slots at `[0xb8obj+0x2e]` top-down and compacts out
  // EVERY slot holding the item (`@0xa3c6c` match test +
  // `@0xa3bf0` memmove) — the same slots cond 6 `haveItem @0x8bcb8`
  // reads via `@0xa3d00 -> @0xa3c6c`: banked STATE in the shared
  // itemSlots seam (filter-all is exact for haveItem). Then the
  // `@0x886a8` tail (`@0x5f0e4` UI call, effect-class) and
  // `@0x9371c(gd)` (clears the use-item cell `[gd+0x1852] := -1`,
  // re-mirrors `[gd+0x1855] := [gd+0]` === heroChar — a no-op
  // in-port, exactly as in op15's deselect arm). `mov r5,#1`
  // CONTINUE — no park, no yield (the op48 asymmetry is native:
  // sibling op48 `@0x8b084` YIELDS). Corpus: 246 sites, items 1..173.
  // Routed through the inventory model (`removeItemAll4` +
  // `deselectItem4` in `./inventory4.js`); the effect shape is pinned.
  // [p4-H8] the @0x9371c tail is NOT cursor-neutral: `GameData::
  // InitUseData @0x9371c` reads the s16 use cell BEFORE clearing
  // (`ldrsh r2,[r0,#0x1852] @0x93724`, `cmp r2,#0; blt @0x93758`), and
  // when it held an item it calls `Cursor::SetItemCursor @0x5f0e4
  // (cursor, -1, -1)`, whose `@0x5f134` arm tests `[cursor+0x14]` and
  // the `== 1` case lands `mov r3,#0; strb r3,[r4,#0x14] @0x5f164-168` —
  // the USE-MODE CURSOR unlocks to 0. Without this the scene-1 door C11
  // arm0 `cursorTypeEq(1) -> F51` steals the F30 -> 22 leg after any
  // item use (the map-1 wall H7 recorded); the walk-side comment in
  // `inventory4.js deselectItem4` predates this derivation.
  const item = u8(operands[0]);
  const removed = removeItemAll4(g, item);
  // [rop4-parity-vm] `@0x886c0` calls `Cursor::SetItemCursor(-1, 0)`
  // UNCONDITIONALLY before InitUseData (real op47 under unicorn: type 1 -> 0
  // whether or not the use cell was armed): `@0x5f134` arm, `[+0x14]==1`
  // -> `@0x5f164` `strb 0`. Types 2/3 are left alone (`@0x5f154`).
  if ((g.cursorType & 0xff) === 1) g.cursorType = 0;
  deselectItem4(g);
  this.effects.push({
    type: 'itemRemove', mapId: this.mapId, opcode: op, operands,
    item, removed, via: 'SetItemScript2f',
  });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp48({ operands, op, g }) {
  // case 48: Item-get popup (`EventMgr::SetItemScript` id 0x30 @0x886d0)
  // via case `@0x8b084` (width 1: `[item]`): `@0x835f4 -> @0xa3b74`
  // stores the u8 item id in the first free of the 16 halfword slots
  // at `[0xb8obj+0x2e]` (`@0xa3b14` allocator, -1 = free), `@0x95d6c`
  // appends the get-list entry + raises the popup flags (effect-class:
  // no script reader), then `StopSkip @0x7e72c`; the op returns the skip byte it just cleared (0) = one yielded frame.
  // [rop4-parity-ui] The card is NOT a modal and NOTHING plays a sound here: `SetItemScript(0x30) @0x886d0` is
  // IncreaseItem (@0x835f4: InsertItem + StopSkip) + `SetCollectPopup @0x886fc`, TickMovie case 48 `@0x871d0`
  // releases on its first tick (it polls EvtPopup::IsEvtPopup @0x7e904, true only for an EvtPopup of kind 0, which no
  // item / keyword / profile op raises - Item::SetNotifyItem @0xa3fe4, the only SetEvtPopup caller, is reached from
  // CheckGetItemList / ProcessItemMerge / ProcessItemDisassemble only), and the real op ran under Unicorn: the op word
  // [+0xc8] is -1 after the first update, no SoundMgr::PlaySound is requested, and the card animates by itself in
  // GameFrame::PostRender (tests/rop4-parity-ui-hud2.test.js `collect_*`). The pre-audit port parked the script until a
  // host "dismiss" and invented SFX 1618.
  // Read back by cond 6 haveItem (`@0x8bcb8 ->
  // @0xa3d00 -> @0xa3c6c` over the same slots): banked STATE in the
  // shared itemSlots seam (cond 6 reads ONLY itemSlots - no native
  // mirror is kept; the 15-vs-16 shared-vs-native cap is flagged
  // UNKNOWN for the save owner). Corpus: 202 sites, items 1..180.
  // (Sibling op47 `@0x8b09c` CONTINUES; op48 YIELDS - native asymmetry.)
  // Routed through the inventory model (`gainItem4` in
  // `./inventory4.js`, the one owner of the held set); the effect
  // shape is pinned. A full 16-slot bag drops the write
  // (`stored: false`, FindBlankSlot miss `@0xa3b68`); the popup is still queued.
  const item = u8(operands[0]);
  const { slot, stored } = gainItem4(g, item);
  this.effects.push({
    type: 'itemGet', mapId: this.mapId, opcode: op, operands,
    item, slot, banked: stored, via: 'SetItemScript30', collectKind: 0,
  });
  this.queueCollect4(0, item); // SetCollectPopup(0, id) @0x886fc (unconditional, even for a full bag)
  this.skipping = false; // StopSkip @0x7e72c (IncreaseItem @0x83624), then `ldrb r5,[+0x7c5]` reads 0
  this.wait = 'yield';
  return 0; // TickMovie-48 @0x871d0 releases on its first tick
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp49({ operands, op, g }) {
  // InsertItem direct (case @0x8b0b4, width 1):
  // `GetFuncByteToken(1) @0x874a4`, `ldrb r1,[evmgr+#0xd6]` (u8
  // item), `mov r5,#1` preset (@0x8b0cc), load `[0xb8obj]` and tail
  // `bl Item::Store @0xa3b74` (@0x8b0d8), return via @0x8b004 with
  // r5 = 1 = CONTINUE. The store is the SAME @0xa3b74 op48's caller
  // @0x835f4 uses (first-free of the 16 +0x2e halfword slots;
  // FindBlankSlot miss @0xa3b68 returns 0 = drop, `movmi r0,#0
  // @0xa3b9c`), and the return is discarded here too (r0 ignored —
  // the @0x8361c `mov r0,r4` shape on op48's path). What op49 does
  // NOT share is op48's wrapper: NO StopSkip (@0x7e72c) and NO popup
  // tail (`b @0x95d6c @0x886fc` lives in SetItemScript 0x30 @0x886d0,
  // which op49 never enters — @0x95d6c callers binary-wide are
  // @0x87df4/@0x87e98/@0x87f40/@0x886fc/@0x92b14). So a full bag
  // drops AND continues (no park, no popup — the settled op48
  // full-bag park belongs to op48's wrapper, not to the store);
  // TickMovie case 49 -> DEFAULT @0x86d30 (release) is never even
  // consulted. Read back by cond 6 haveItem (@0x8bcb8 ->
  // @0xa3d00 -> @0xa3c6c over the same slots): banked STATE through
  // the inventory model (`gainItem4` in `./inventory4.js`, the one
  // owner of the held set). Corpus: 22 sites, items
  // {8,9,63,142,48,154,15,57,101,161,170,111,134,135} (the 1..180
  // item domain); swap pairs with op47 (scene 151 F4 `47(111)
  // 49(170)` / F34 `47(170) 49(111)`, scene 2 F42, scene 39 F31,
  // scene 43 F24).
  const item = u8(operands[0]);
  const { slot, stored } = gainItem4(g, item);
  this.effects.push({
    type: 'itemGet', mapId: this.mapId, opcode: op, operands,
    item, slot, banked: stored, via: 'InsertItemDirect',
  });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp50({ entry, ins, operands, diag, op, g }) {
  // `Objects::SetEvtObjectSetMotion @0xbca88` via
  // `EventMgr::SetObjScript @0x884d8` slot 0 (`@0x88510`,
  // `GetFuncByteToken(4)`): N=4 `[kind u8, id u8, motA u8, motB u8]`.
  // Guard `kind-1 <= 1` (`@0xbca98`) admits kinds {1,2} only (colAni
  // Objects+8 / ncolAni Objects+0xc); other kinds record a skip and
  // continue. Live `SetMotion @0xbb3bc` (`[rec+0x19]:=0`,
  // `[rec+0x16]:=motA`, `[rec+0x18]:=motB`) is draw-path only
  // (read at `@0xbc240`); the PORT banks the motA shadow nibble:
  // kind1 -> gd+0x550, kind2 -> gd+0xd3b (motB live-only). Case
  // `@0x8b06c` does `mov r5,#1` CONTINUE; TickMovie 50-54 all hit
  // DEFAULT `@0x86d30`. Corpus kinds are exactly {1,2} (1628 sites).
  const kind = u8(operands[0]);
  const id = u8(operands[1]);
  const motA = u8(operands[2]);
  const motB = u8(operands[3]);
  if (kind !== 1 && kind !== 2) {
    this.effects.push({
      type: 'objScript', mapId: this.mapId, opcode: op, operands,
      kind, id, motA, motB, skipped: true, via: 'SetObjScript50',
    });
    return 1;
  }
  const base = kind === 1 ? 0x550 : 0xd3b;
  if (motA > 15) {
    this.halt({
      message: `Game(rop4): op50 motA ${motA} outside the 4-bit nibble 0..15 at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 1;
  }
  // [p4-room] `Objects::SetEvtObjectSetMotion @0xbca88`: the event id is resolved to a
  // record index (`GetEventObjectIndex @0xbb68c`; none -> return, nothing written), the live
  // `SetMotion @0xbb3bc` runs, then `GameData::SetSwitch{,N}ColAniObjMot(idx, motA, mapFile)`
  // writes the nibble at the ABSOLUTE index `mapFile * stride + idx` (stride 20 / 10).
  const mapRec = this.mapsById.get(this.mapId);
  let rec;
  if (mapRec?.objects) {
    rec = applyObjMotion4(g, mapRec.objects, this.objects4, mapRec.mapFile ?? 0, kind, id, motA, motB);
  } else { // synthetic banks without object tables: operand keyed
    rec = id;
    if (objLaneOpen4(ROP4_OBJ_MOTION_LANES, base, id)) setObjMotion4(g, base, id, motA);
  }
  this.effects.push({
    type: 'objScript', mapId: this.mapId, opcode: op, operands,
    kind, id, motA, motB, ...(rec < 0 ? { skipped: true } : {}), via: 'SetObjScript50',
  });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp51({ operands, op }) {
  // `Objects::SetEvtDoorState @0xbc078` via SetObjScript
  // slot 1 (`@0x88584`, N=2 `[doorEvtIdx u8, invState u8]`).
  // Polarity is INVERTED in ARM (`rsbs r2,r2,#1 @0x8859c`):
  // state = token1==0 ? 1 : 0. Live `SetDoorState @0xbb224`
  // (`[rec+0x0a]:=state`) is draw-only (door hit-test gates on
  // +0x1a, not +0x0a); the port banks the persistence bit
  // `SetSwitchDoor @0x90dac` (1-bit gd+0x14b6, guard bit <= 0x707).
  // Corpus: 391 sites, doors {6..19}, inv {0,1}. CONTINUE, no park.
  const id = u8(operands[0]);
  const state = u8(operands[1]) === 0 ? 1 : 0;
  // [p4-room] `SetEvtDoorState @0xbc078`: EVERY door whose event id matches (loop over
  // `[map+3]` doors) gets the live state and the bit `0x14b6 + mapFile * 10 + doorIndex`.
  this.writeDoorBits4({ op, operands, id, value: state, base: 0x14b6, label: 'state', via: 'SetObjScript51' });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp52({ operands, op }) {
  // `Objects::SetEvtDoorExist @0xbbf8c` via SetObjScript
  // slot 2 (`@0x885b4`, N=2 `[doorEvtIdx u8, exist u8]`):
  // exist = (token1 != 0) (`subs/movne @0x885cc`). Live
  // `SetDoorExist @0xbb228` (`[rec+0x1a]:=exist`) gates the
  // hit-tester (`CheckObject @0x5ebac`) — banked STATE — plus the
  // persistence bit `SetSwitchDoorExist @0x90e10` (gd+0x1598,
  // guard <= 0x707). Corpus: 5 sites. CONTINUE, no park.
  const id = u8(operands[0]);
  const exist = u8(operands[1]) !== 0 ? 1 : 0;
  this.writeDoorBits4({ op, operands, id, value: exist, base: 0x1598, label: 'exist', via: 'SetObjScript52' });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp53({ operands, op }) {
  // `Objects::SetEvtObjectSetXY @0xbb810` via SetObjScript
  // slot 3 (`@0x885e4`, N=6 `[kind u8, id s8, x s16, y s16]`):
  // x = s16(d8,d9), y = s16(da,db) via `UM_ByteToInt16 @0xd2818`.
  // Live-only reposition (`SetXY @0xbb45c`): NO GameData write.
  // Zero corpus sites: native-shape-only, synthetic tests only.
  // CONTINUE, no park.
  const kind = u8(operands[0]);
  const id = s8(operands[1]);
  const x = s16(operands[2], operands[3]);
  const y = s16(operands[4], operands[5]);
  this.effects.push({
    type: 'objScript', mapId: this.mapId, opcode: op, operands,
    kind, id, x, y, via: 'SetObjScript53',
  });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp54({ operands, op, g }) {
  // `Objects::SetEvtObjectSetShow @0xbc82c` via SetObjScript
  // slot 4 (`@0x88544`, N=3 `[kind u8, id u8, show u8]`).
  // kind==4 takes the door-state path (`@0x88640` = SetEvtDoorState
  // with state = (token2==1); zero corpus sites — doors are driven
  // by op51 instead). Else live `SetShow @0xbb3f4`
  // (`[rec+0x0a]:=show`; zone/colAni show gate the hit-tester
  // `@0x5ed54/@0x5ec14`, par show is draw-only) plus the per-kind
  // persistence bit: k1 -> `SetSwitchColAniObj @0x90adc`
  // (gd+0x38d, stride 20, guard bit < 0xe10); k2 ->
  // `SetSwitchNColAniObj @0x90bc8` (gd+0xc59, stride 10, guard
  // <= 0x707); k5 -> `SetSwitchParObj @0x90cb4` (gd+0x10c0,
  // stride 5, guard < 0x384); k3 -> `SetSwitchZoneObj @0x90d28`
  // (gd+0x1131, stride 40, guard <= 0x1c1f). Show-bit value:
  // `SetBitSwitch @0x8ff2c` stores (v==1)?1:0. Corpus kinds
  // {1,2,3,5} (92 sites; kind 4 dead in data). CONTINUE, no park.
  const kind = u8(operands[0]);
  const id = u8(operands[1]);
  if (kind === 4) {
    const state = u8(operands[2]) === 1 ? 1 : 0;
    this.writeDoorBits4({ op, operands, id, value: state, base: 0x14b6, label: 'state', via: 'SetObjScript54door' });
    return 1;
  }
  const show = u8(operands[2]) === 1 ? 1 : 0;
  const base = (/** @type {any} */ (OBJ_SHOW_BASE_BY_KIND))[kind] ?? null;
  if (base === null) {
    this.effects.push({
      type: 'objScript', mapId: this.mapId, opcode: op, operands,
      kind, id, show, skipped: true, via: 'SetObjScript54',
    });
    return 1;
  }
  // [p4-room] `SetEvtObjectSetShow @0xbc82c`: kinds 1/2/5 resolve the record index
  // (`GetEventObjectIndex`, -1 -> return), kind 3 loops EVERY zone whose event id matches
  // (@0xbc8f0-0xbc95c); live show + the bit at `mapFile * stride + index`.
  const mapRec = this.mapsById.get(this.mapId);
  let matched;
  if (mapRec?.objects) {
    matched = applyObjShow4(g, mapRec.objects, this.objects4, mapRec.mapFile ?? 0, kind, id, show).length;
  } else { // synthetic banks without object tables: operand keyed
    matched = 1;
    if (objLaneOpen4(ROP4_OBJ_SWITCH_LANES, base, id)) setObjSwitch4(g, base, id, show);
  }
  this.effects.push({
    type: 'objScript', mapId: this.mapId, opcode: op, operands,
    kind, id, show, matched, ...(matched === 0 ? { skipped: true } : {}), via: 'SetObjScript54',
  });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp28({ operands, op, g }) {
  // GameData::SetHeroChar @0x901d8 via case @0x8b4f8
  // (`GetFuncByteToken(1) @0x874a4`, `ldrsb r1,[evmgr+#0xd6] @0x8b50c`,
  // `mov r5,#1 @0x8b510` CONTINUE, call with the game-data object
  // `ldr r0,[r3,#0x90]`). The callee stores the byte at gd+0 and
  // tail-calls `GameData::InitUseChar @0x90020`, which mirrors it to
  // gd+0x1855 (`ldrb r2,[r0]; strb r2,[r0+#0x1855] @0x90020-2c`) — the
  // exact cell cond 9 compares (`ldrsb [g+0x90]+0x1855 @0x8bd44`), so
  // both banks move together here. Other writers of gd+0x1855 are
  // op13's `SetUseChar @0x90234` (the char+item use arm — the second
  // writer, mapped with the tail131329 landing) and no others known.
  // TickMovie is never consulted (CONTINUE). 22 corpus sites, domain
  // {0,1,2,4,6}.
  const charId = s8(operands[0]);
  g.heroChar = charId;
  g.contextByte = charId;
  // The tail `b SetSwitchTimeCharOn @0x901f8 -> @0x9019c` (Unicorn: tests/rop4-parity-saves-lanes.test.js): the
  // Timeline tab byte `gd+0x58 + GetCharTimeLineIdx(char)` goes to 1 for chars 1 / 2 / 0 / 4 / 6 (tabs 0..4).
  if (!Array.isArray(g.timeSwitches4) || g.timeSwitches4.length !== 5) g.timeSwitches4 = [0, 0, 0, 0, 0];
  setTimeCharOn4(g.timeSwitches4, charId);
  this.effects.push({ type: 'heroChar', mapId: this.mapId, opcode: op, operands, charId, via: 'SetHeroChar' });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp29({ operands, op, g }) {
  // Second ins-timer program (`EventMgr::SetParam1 @0x88708`
  // 0x1d arm `@0x887c8` via case @0x8b594, width 3 — the SAME case
  // word and `mov r1,#3 @0x8872c` token read as op44's 0x2c arm, but
  // a different callee pair, so op44's show-flag shape does NOT
  // transfer). Operands: value = s16 LE token0..1
  // (`UM_ByteToInt16 @0xd2818 @0x887d0`, the op44 `@0x88770`
  // precedent); expiry event = s8 token2 (`ldrsb [r6+#0xd8]
  // @0x887f4`, the op35 s8-event convention — NOT op44's u8==1 show
  // flag, and NOT a param/item/keyword id: the namesake `SetParam1`
  // never stores the gd+0x2fa param bank (writers.json sweep), and
  // the value takes op44's identical `smulbb value,#0x3e8 @0x887ec`
  // seconds-to-ms shape). value <= 0 (`ble @0x887e0`): tail
  // `GameData::InsTimerOff @0x91564` — full `InsTimerInit @0x91528`
  // zero, then runFlag [gd+0x1929] := 0 (`@0x9157c`), event
  // [gd+0x190c] := 0xff (`mvn/strb @0x91584-88`, i.e. s8 -1).
  // value > 0: `GameData::InsTimerOn @0x91bd8(gd, ..., limit lo/hi =
  // value*1000, ..., stack event)` — limit [gd+0x1910] := value*1000
  // 64-bit (`strd @0x91be8`), runFlag := 1 (`@0x91bf4`), stamp
  // [gd+0x1918] := `currentTime @0x97f68` (`bl @0x91bfc`, `str
  // @0x91c08`), acc [gd+0x1920] := 0 (`strd @0x91c28`), event := s8
  // third (`strb r7 @0x91c2c`), tailing `InsTimerPause(gd, 0)
  // @0x91c30` + `b InsTimerPause(gd, 1) @0x91c40` (the fold at equal
  // stamps is a no-op; the self-pause flag [gd+0x1928] rides 1 and no
  // in-corpus op un-pauses it — the live-chapter arm of ProcInsTimer
  // counts wall-clock `acc - stamp + now` regardless). Shared case
  // epilogue `mov r5,#1 @0x8b5a4` CONTINUE; TickMovie case 29 ->
  // DEFAULT @0x86d30 (pinned 0x86b70 -> 0x86d30): NO park on any
  // contract. READER: `ProcInsTimer @0x91e4c` (sole `bl` caller
  // `@0x9672c`, per-frame from GameFrame::PreRender, wall-clock
  // `@0x97f68`): gates on runFlag (`@0x91e54-70`), compares the
  // 64-bit limit, and on expiry calls `CheckAndDoEvent(-1,
  // s16(event)) @0x88eb8 @0x91edc` — the third operand IS the expiry
  // event id — then `InsTimerOff` `@0x91ee4`. No cond body, no
  // TickMovie arm, no other op reads the block back (the only
  // script-side adjuster is op30's `InsTimerTimePlus @0x91f54`
  // `@0x8b954`, zero corpus sites; `GetInsTimerLimit @0x915a0`
  // callers `@0x8eac4/@0x8ec88` are save-side; `GetInsTimerPause
  // @0x91590` has zero callers). H1 `op29-expiry-never-fires`: the
  // dispatch now FIRES in-port via `tickInsTimerB4` (clock-injected
  // like `tickTimer4`; a no-clock session stays frozen) and the block
  // rides the checkpoint's `insTimerB4` remaining-u64 lane. Corpus: 1
  // site, scene 102 F14 `29(20,0,3)` — 20 s × 1000, expiry event 3,
  // mid-chain before the op112 write; F5 (~20 s later: dialogue 19/20,
  // `112(61,3,1)` bit 829, `113(12)`) now lands.
  const value = s16(operands[0], operands[1]);
  const event = s8(operands[2]);
  const t = g.insTimerB4;
  const clock = this.clock4();
  if (value <= 0) {
    // `InsTimerOff @0x91564`: InsTimerInit zero + armed := 0, event := 0xff.
    clk4.insTimerOff(clock);
    t.stampMs = null; // InsTimerInit zeroed the stamp (port: unstamped)
    this.effects.push({
      type: 'timerStop', mapId: this.mapId, opcode: op, operands,
      value, via: 'op29stop',
    });
    return 1;
  }
  // `InsTimerOn @0x91bd8`: limit, armed, stamp, elapsed := 0, event, then
  // InsTimerPause(0) + (1): ARMED PAUSED (state 3 runs it).
  clk4.insTimerOn(clock, value * 1000, event, Number.isFinite(this.nowMs4) ? this.nowMs4 : 0);
  if (!Number.isFinite(this.nowMs4)) t.stampMs = null; // no clock yet: stamped by the first running frame
  this.effects.push({
    type: 'timerProgram', mapId: this.mapId, opcode: op, operands,
    value, event, limitMs: t.limitMs, via: 'op29program',
  });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp55_56_57({ operands, diag, op }) {
  // SetPrintAlphaLine @0x807c8 via slot @0x8a308 (case @0x8b04c ->
  // SetTextScript @0x89ec8). GetTextScriptToken widths 3/4/5; the
  // string id is token byte 2 (`ldrb r1,[evmgr+#0xd8]` for the
  // getString @0xa00c8 call @0x80820-0x80834). Displays + parks
  // (TickMovie cases 55-57 -> @0x86e88, BUSY via @0x86e10/@0x86dd0
  // until the UI-side idle release @0x86d30).
  return this.showText4(op, operands, u8(operands[2]), null, diag);
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp58({ entry, operands, diag, op, g }) {
  // SetTextBox_BattleTwo @0x89bd4 via slot @0x8a314 (op58 jumps there
  // directly, `cmp r6,#0x3a; beq @0x89ee8`). Width 7; the string id is
  // token byte 5 (caller @0x8a314 marshals t0..t6 to r1/r2/r3/stack and
  // BattleTwo reads fp from [sp+#0x38] = t5 @0x89c48, then
  // SetTextBox(fp, 0x0a) @0x89ea4). Displays + parks (TickMovie case
  // 58 -> @0x86f20, BUSY until idle release).
  // evm+0x394 writer (mirrors `str r7,[r4+#0x394] @0x89c34`, reached
  // via `bl @0x89bd4 @0x8a340`): r7 = s16[disp+0xa]+(s16[disp+0xe]
  // asr #1) (`ldrsh sl,[r0+#0xa] @0x89c08`, `ldrsh r7,[r0+#0xe]
  // @0x89c0c`, `add r7,sl,r7,asr #1 @0x89c1c` — the `sl` there is
  // register r10, a display half, not stack). The op58 `beq @0x8a314`
  // sits BEFORE the skip check (`ldrb +0x7c5 @0x89f20`), and neither
  // the slot nor BattleTwo reads the skip flag, so the store runs
  // even while skipping: mark unconditionally (PC+8 applied to both
  // branch targets above).
  g.evm394 = ROP4_EVM394_CENTRE;
  this.battleText4 = 1; // [P4-C29] SetTextBox_BattleTwo @0x89c38: `strb lr(1),[r4,#0x319]`, unconditional like the +0x394 store
  // BattleTwo @0x89d14-0x89d60: a nonzero token 0 (`strb r1,[+0x31f]; cmp r1,#0`) shakes the room, `Camera::SetEffShake(camera, 4)`
  // @0xa81f8 (the camera's own skip check inside), whatever the speaker side (+0x31d == 2 jumps straight to the call).
  if (s8(operands[0]) !== 0) cam4.setEffShake4(g.cameraFx4, this.cameraEnv4(), 4);
  // [p4-vm] `EventMgr::CalcBattleParam @0x89b44` runs from BattleTwo
  // (`bl @0x89b44 @0x89d6c`, delta = s8 token byte 6 `ldrsb r8,[sp,#0x3c]
  // @0x89c4c`) BEFORE the text box: the battle gauge is param cell 0
  // (`gd+0x2fa`, set to the stage by op60): `t = s8(cell) + delta`;
  // t < 0 -> cell := 0 (@0x89b9c, no event); t > 10 -> cell := 10
  // (@0x89b74-78); else cell := t. Reaching 10 (exact or clamped) runs
  // `SetMissionSwitch(12, 1) @0x89bb4` then `BattleEnd(20) @0x89bc0`
  // (event 20, chunk abandoned) and returns 1 — BattleTwo then returns
  // WITHOUT showing the text (@0x89d70-78). The Unicorn vectors
  // (gd+0x2fa after every corpus op58) pin the cell arithmetic.
  const delta = s8(operands[6]);
  const cell = getParamValue4(g, 0) + delta;
  let gaugeWin = false;
  if (cell < 0) {
    setParamValue4(g, 0, 0);
  } else if (cell > 10) {
    setParamValue4(g, 0, 10);
    gaugeWin = true;
  } else {
    setParamValue4(g, 0, cell);
    gaugeWin = cell === 10;
  }
  if (gaugeWin) {
    this.setMissionSwitch4(12, 1); // SetMissionSwitch(12,1) @0x89bb4 over the Common bank
    this.effects.push({
      type: 'missionSwitch', mapId: this.mapId, opcode: op, operands,
      id: 12, value: 1, wrote: true, via: 'CalcBattleParam',
    });
    this.effects.push({
      type: 'battleTeardown', mapId: this.mapId, opcode: op, operands,
      result: 20, applied: !this.skipping, via: 'CalcBattleParam',
    });
    this.battleEndTail4(entry, 20);
    // The text-op case epilogue returns the skip flag `ldrb r5,[evmgr+
    // #0x7c5]` even when BattleTwo returned early (real op58 under
    // unicorn: gauge win -> ret 0 unless skipping): a one-frame yield.
    // The flag is read AFTER the nested dispatch (its end clears it) and a
    // wait the dispatched event parked on belongs to that event's last op.
    if (this.wait !== null) return 0;
    if (this.skipping) return 1;
    this.wait = 'yield';
    return 0;
  }
  return this.showText4(op, operands, u8(operands[5]), 10, diag);
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp59({ entry, operands, op, g }) {
  // BattleEnd (`@0x898ac` via case @0x8b028, width 1):
  // `GetFuncByteToken(1) @0x874a4`, `ldrsb r1,[evmgr+#0xd6]`, then
  // `bl @0x898ac`. The callee ALWAYS stores the result
  // (`strb s8(op0),[evmgr+#0x321] @0x898c0`, read only by the
  // battle-verdict table `@0x89768/@0x89910` — engine-internal, no
  // bank) and latches `strh 59,[evmgr+#0xc8] @0x898c4`; the teardown
  // stores (`+0x3a6/+0x3bc := 4, +0x31d := 2, +0x31f := 0xff,
  // `+0x31b := 5, +0x320 := 4 @0x898dc-fc`) run ONLY when the skip
  // flag is clear (`ldrb +0x7c5; bne @0x89900` — fast-forward keeps
  // the busy byte it had). The verdict tail (`@0x847e8`, `@0x80c88`,
  // `@0x88eb8` with the sign-extended result) runs synchronously in
  // the case either way; the fixture-established verdict finding
  // holds (those tails store NOTHING to a script bank). The case
  // epilogue yields the skip flag; TickMovie case 59 `@0x86fa0`
  // holds only while `+0x320` reads 4/5 — the engine-teardown window
  // with unaudited timing — so the port takes the DISCLOSED COLLAPSE
  // (record + continue, like op22): no park of its own. Writing
  // `+0x320 := 4` is what releases a `battle`-parked op60 natively;
  // in-VM a parked pump cannot dispatch a second chunk, so op59
  // never observes a live `battle` wait (no cross-chunk release is
  // invented). Corpus: 11 sites, operands {1,4,5,9,10,35}.
  const result = s8(operands[0]);
  if (!this.skipping) g.battleBusy4 = 4;
  this.effects.push({
    type: 'battleTeardown', mapId: this.mapId, opcode: op, operands,
    result, applied: !this.skipping, via: 'BattleEnd',
  });
  // [p4-vm] BattleEnd @0x898ac tail (@0x89900-0x89928) — see battleEndTail4.
  this.battleEndTail4(entry, result);
  // Case epilogue `ldrb r5,[evmgr+#0x7c5] @0x8b044` = the skip flag:
  // yield one frame unless skipping (TickMovie-59 @0x86fa0 holds only
  // while `+0x320` reads 4/5 and ReleaseBattle just stored 0xff there).
  // Real op59 under unicorn: ret 0 (skip clear) / 1 (skip set).
  // The flag is read AFTER the nested CheckAndDoEvent (the dispatched event's
  // end clears it: real op59 [5]/[1]/[4] under skip -> ret 0 where the
  // result chunk exists, ret 1 where it does not), and a wait the dispatched
  // event parked on is that event's last op's.
  if (this.wait !== null) return 0;
  if (this.skipping) return 1;
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp60({ operands, op, g }) {
  // BattleStart (`@0x83320` via case @0x8b3c0, width 5):
  // `GetFuncByteToken(5) @0x874a4` (`mov r1,#5 @0x8b3c8`), the five
  // s8 token bytes marshal to `(r1, r2, r3, stack, stack)` =
  // `([r4+#0xd6..#0xda])`, `bl @0x83320`, then the skip-flag yield.
  // The callee latches `[evmgr+#0x318] := 1`, zeroes the battle
  // struct halfwords (`+0x3a8/+0x3aa/+0x3be/+0x3c0`), stores byte 0
  // -> `[evmgr+#0x3b0]` (the id op25 compares), byte 1 -> `+0x3b2` /
  // `+0x3b4` and byte 3 -> `+0x39e` (sign-munged `@0x83430-80`: live
  // battle-formation handles, presentation-side — recorded raw, not
  // banked), byte 2 -> `+0x39a`, byte 4 -> save-backed param cell 0
  // (`strb @0x833a0` — the only script-op writer of cell 0 (op116
  // `SetParamValue` writes cells 1..14, never 0);
  // zero cond-8 corpus sites read cell 0, pinned), and arms
  // `[evmgr+#0x320] := 0` (`strb @0x834b8` — the HOLD value for
  // TickMovie case 60 `@0x86e2c`). No skip early-out anywhere in the
  // extent: banks move even while fast-forwarding (then the yield
  // value 1 keeps pumping instead of parking — mirrored below).
  // Park contract (checked, the fifth on this pack): `battle` — ticks
  // stay parked, skip releases only the intro states (@0x86a64), host `resolveBattle` ends it.
  // Corpus: 5 sites — scene:26:F42 [0,8,1,1,4], scene:86:F0
  // [8,6,0,8,5], scene:157:F1/F2 [8,6,0,8,8], scene:157:F3
  // [8,4,0,8,8] (param[0] values {4,5,8}).
  // evm+0x394 writer (mirrors `str r2,[r4+#0x394] @0x83400` in
  // BattleStart `@0x83320`, reached via `bl @0x83320 @0x8b3f0` from
  // case @0x8b3c0): r2 = s16[disp+0xa]+(s16[disp+0xe] asr #1)
  // (`ldrsh r0,[r3+#0xe] @0x833ec`, `ldrsh r1,[r3+#0xa] @0x833f0`,
  // `add r2,r1,r0,asr #1 @0x833fc`). Gated on the OLD battle id:
  // `ldrsh [r4+#0x3b0] @0x833c8`, `cmn #1 @0x833cc`, `beq @0x83540`
  // skips the store when `[0x3B0] == -1` (the tracked `battleId4`);
  // the gate is read BEFORE `@0x8341c` overwrites the id, so capture
  // first. No skip early-out anywhere in the extent, so this marks
  // even while fast-forwarding (PC+8 applied to both targets).
  // (The `[0x3B1]` high byte has no modelled writer — ctor-zero —
  // so the native s16 gate is vacuous in-port and this literal s8
  // `-1` refusal only ever fails closed, never guesses; corpus ids
  // {0,8} always mark. See evm394-model.md.)
  const battleId = s8(operands[0]);
  const stage = s8(operands[4]);
  g.battleId4 = battleId;
  g.battleBusy4 = 0;
  // `cmn r3,#1 ; beq @0x83540` (@0x833cc) only decides whether LoadFace(a) runs first: BOTH arms reach @0x833d4 and the
  // `str r2,[r4,#0x394]` @0x83400 store (proved frame by frame under Unicorn, tests/rop4-parity-battle.test.js `start` steps
  // from the -1 boot state): the mark is unconditional.
  g.evm394 = ROP4_EVM394_CENTRE;
  setParamValue4(g, 0, stage);
  this.effects.push({
    type: 'battleStart', mapId: this.mapId, opcode: op, operands,
    battleId, stage, via: 'BattleStart',
  });
  if (this.skipping) return 1;
  this.wait = 'battle';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp61_71({ operands, diag, op }) {
  // Shared slot @0x8a2d4: `SetTextBox(token0, 2) @0x805e4` — the string
  // id is token byte 0. The park gate @0x89fd0 separates them: op71's
  // bit is in 0x459 so it takes the @0x8a118 park path, op61's is not
  // so SetTextScript returns — BUT TickMovie cases 61/71 both route to
  // @0x86f20, which parks while the textbox is busy. Effective
  // behaviour is identical: the script does not proceed past a
  // displaying op until the text is done. Both park `dialogue`.
  return this.showText4(op, operands, u8(operands[0]), 2, diag);
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp63({ operands, diag, op }) {
  // Slot @0x8a284 (non-0x45 arm): LoadCutInImage(token0) @0x81de4,
  // SetPrintPDir, then `SetTextBox(token2, 0)` — id is token byte 2.
  // Op63's bit is in the @0x89fd0 0x459 mask -> @0x8a118 park path;
  // TickMovie case 63 -> @0x86fc4 (BUSY until idle).
  return this.showText4(op, operands, u8(operands[2]), 0, diag);
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp64({ operands, op }) {
  // @0x8b04c (width 2) -> SetTextScript @0x89ec8 -> token
  // slot 9 @0x884cc (2 bytes) -> op-dispatch slot 9 -> arm @0x89fa0
  // (op 0x40 != 0x46): `LoadCutInImage @0x81de4(u8 t0)`; counter
  // +0x35c := u8(t1), and iff t1 == 1: counter := 0 AND flag +0x358
  // := 1 (else flag := 0 @0x8a2fc). While skipping, @0x89f20 bypasses
  // the arm entirely (true no-op); the case epilogue yields the skip
  // flag. TickMovie case 64 -> @0x86da4 parks (see tickCutin): the
  // 4th wait contract on this pack (`cutin`). Corpus t1 is {5,10,40}
  // (the t1 == 1 hold has zero sites); t0 is the cut-in image id.
  if (this.skipping) {
    this.effects.push({
      type: 'cutinShow', mapId: this.mapId, opcode: op, operands,
      image: u8(operands[0]), frames: u8(operands[1]), via: 'skip',
    });
    return 1;
  }
  const frames = u8(operands[1]);
  // [P4-C30] the picture id and the operand ride the park: the event frame draws LoadCutInImage's picture (+0x74c =
  // df(0x257 + t0)_0, @0x81df4-@0x81e00) while this park counts it (app.js rop4EventWanted -> eventmgr.js startVmCutin)
  this.cutin = { flag: frames === 1 ? 1 : 0, left: frames === 1 ? 0 : frames, image: u8(operands[0]), frames };
  this.effects.push({
    type: 'cutinShow', mapId: this.mapId, opcode: op, operands,
    image: u8(operands[0]), frames, via: 'LoadCutInImage',
  });
  this.wait = 'cutin';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp66({ operands, diag, op }) {
  // Slot @0x8a3b8 (op66 == 0x42 arm of @0x8a244): GetRealCharImgIdx +
  // SetTextBoxWithFace @0x8301c, which tail-calls SetTextBox(r8, 0)
  // (@0x83138) with r8 = token byte 2 — id is token byte 2 (corpus
  // adjacency confirms: op73 (255,N) is routinely followed by op66
  // (1,*,N+1)). Parks via the @0x89fd0 bit + TickMovie case 66 ->
  // @0x86fc4.
  // evm+0x394 FAIL-CLOSED (no mark): SetTextBoxWithFace's store
  // (`str r3,[r4+#0x394] @0x83134`, r3 = s16[disp+0xa]+(s16[disp+0xe]
  // asr #1) @0x83128-30, reached via `bl @0x8301c @0x8a3e0`) is
  // conditional on cells the port does not bank — `[0x3a0] != 2`
  // (`beq @0x83288 @0x8304c`), `s16[0x39A] != -1` (`beq @0x832ac
  // @0x83060`), `[0x39A] != face` (`beq @0x832ec @0x83080`) —
  // and skipped outright when `s16[0x3B0] == -1` (`beq @0x83144
  // @0x83078`) or `[0x3B0] == face` (`beq @0x831bc @0x83088`).
  // Whether the store executes is unsourcable, so op66 writes no
  // marker; a sprite at the centre here would be placed by guess.
  // (PC+8 applied.)
  return this.showText4(op, operands, u8(operands[2]), 0, diag);
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp67({ operands, diag, op, g }) {
  // Slot @0x8a244 (non-0x42 arm): GetRealCharImgIdx(token2) @0x7e554 +
  // SetTextBoxCenterFace @0x82f70, which tail-calls SetTextBox(token2,
  // 0) (@0x83010-0x83018) — id is token byte 2 (corpus domain: token
  // 0/1 fixed per site, token 2 varies). TickMovie case 67 -> @0x86fc4.
  // evm+0x394 writer (mirrors `str r3,[r0+#0x394] @0x7e5b4` in
  // SetCenterFace `@0x7e590`, reached via `bl @0x7e590 @0x83004`
  // inside SetTextBoxCenterFace `@0x82f70`, itself reached via
  // `bl @0x82f70 @0x8a27c`): r3 = s16[disp+0xa]-0x4b+(s16[disp+0xe]
  // asr #1) (`ldrsh r1,[r3+#0xa] @0x7e5a4`, `ldrsh r2,[r3+#0xe]
  // @0x7e5a8`, `sub r3,r1,#0x4b @0x7e5ac`, `add r3,r3,r2,asr #1
  // @0x7e5b0`). Straight-line from the @0x82f70 entry to the store
  // (the @0x82f98 beq only skips the @0x80a9c/@0x7e5c4 calls and
  // rejoins at @0x82fb8, which flows into @0x83004). Token-dispatched
  // AFTER the skip check (`ldrb +0x7c5; bne @0x8a008 @0x89f20-28`),
  // so while skipping the store never runs: mark only off-skip.
  // (PC+8 applied to every target above.)
  if (!this.skipping) g.evm394 = ROP4_EVM394_CENTRE_FACE;
  return this.showText4(op, operands, u8(operands[2]), 0, diag);
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp68({ op, g }) {
  // @0x8b3b0 (width 0, no token call): `mov r0,r4;
  // bl @0x80bc8; mov r5,#1` CONTINUE. The callee stops the two live
  // effect handles at evmgr+0x39A/+0x3B0 (via @0x80b80 -> @0xca93c,
  // id guard <= 0xb) and restores both slot templates (11-halfword
  // copy @0x7e5ec). TickMovie case 68 -> DEFAULT @0x86d30 (release
  // next frame); MovieSkip 68 -> @0x8697c. The written slots are evmgr
  // scratch read only by @0x80bc8 itself: no cond, no TickMovie arm,
  // no switch bank reads back — an effect, banks nothing.
  this.effects.push({ type: 'effectSlots', mapId: this.mapId, opcode: op, operands: [], via: 'op68' });
  g.battleId4 = -1; // the slot template restore also resets +0x3b0 (the cell op25 compares), see Battle4.releaseAllFaceData
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp69({ operands, diag, op }) {
  // Slot @0x8a3a8 (op69 == 0x45 arm of @0x8a284): LoadCloseImage @0x81e08
  // then rejoins the display tail @0x8a298 -> SetTextBox(token2, 0) —
  // id is token byte 2 (corpus pairs (59,255,40),(60,255,41): the tail
  // reads token2 exactly as op63's arm does). TickMovie case 69 ->
  // @0x86fc4.
  return this.showText4(op, operands, u8(operands[2]), 0, diag);
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp72({ operands, diag, op }) {
  // Slot @0x8a204: `SetTextBox(token1, token0+5)` (`add r2,r2,#5
  // @0x8a210`) — id is token byte 1 (corpus domain: token 1 varies,
  // token 0/2 fixed). No SetTextScript-level park (`b @0x8a008`) but
  // TickMovie case 72 -> @0x86f20 parks while talk-active: effective
  // `dialogue` park.
  return this.showText4(op, operands, u8(operands[1]), u8(operands[0]) + 5, diag);
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp73({ operands, diag, op }) {
  // Slot @0x8a0f0: `[0x398] := token0`, SetPrintPDir(token0) @0x7e620,
  // `SetTextBox(token1, 0)` — id is token byte 1 (corpus shape is
  // overwhelmingly (255,N)). Falls directly into the @0x8a118 park
  // path (with the [0x398]==0xff early-return escape @0x8a150, which
  // the TickMovie case 73 -> @0x86fc4 poll-park covers: the script
  // still does not proceed until the textbox idles). `dialogue` park.
  return this.showText4(op, operands, u8(operands[1]), 0, diag);
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp74({ operands, diag, op }) {
  // Slot @0x8a010 (op74 == 0x4a arm of case @0x8b04c, `beq @0x8b9dc`):
  // `SetTextPopup(token0, token1, 4) @0x80540` — id is token byte 0
  // (stored to the [0x32a] id slot exactly as SetTextBox stores r1).
  // Parks via @0x8a024 (bit 0x800 in the @0x89fd0 gate) + TickMovie
  // case 74 -> @0x86fc4.
  // [p4-vm] onFunction case @0x8b04c `cmp r6,#0x4a @0x8b04c; beq @0x8b9dc`
  // runs `StopSkip @0x7e72c` BEFORE SetTextScript (`@0x8b9dc-0x8b9e4`),
  // and SetTextScript routes 0x4a to @0x8a010 BEFORE the skip check
  // (`cmp r6,#0x4a; beq @0x8a010 @0x89f18-1c` precedes `ldrb +0x7c5;
  // bne @0x8a008 @0x89f20-28`): the popup is ALWAYS shown, the skip flag
  // is cleared and the epilogue (`ldrb r5,[+0x7c5]`) yields. The Unicorn
  // vectors (rop4-parity-vm ops-vectors) give ret1 == 0 for all 46
  // corpus sites; the old port discarded the popup and continued.
  this.skipping = false;
  return this.showText4(op, operands, u8(operands[0]), null, diag);
}

/*
 * Decode an op75 operand row: the native 5-byte form
 * `[child, xLo, xHi, yLo, yHi]` (two `UM_ByteToInt16 @0xd2818` decodes),
 * plus the legacy synthetic 3-element `[child, x, y]` harness form.
 * Returns `{ child, x, y }` or null when the row is not decodable.
 */
/** @param {any} operands @returns {any} */ function decodeIcon75Operands(operands) {
  if (!Array.isArray(operands) || !Number.isInteger(operands[0])) return null;
  if (operands.length >= 5 && operands.slice(1, 5).every(/** @param {any} v @returns {any} */ (v) => Number.isInteger(v))) {
    return { child: operands[0], x: s16(operands[1], operands[2]), y: s16(operands[3], operands[4]) };
  }
  if (operands.length === 3 && Number.isInteger(operands[1]) && Number.isInteger(operands[2])) {
    return { child: operands[0], x: operands[1], y: operands[2] };
  }
  return null;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp75({ operands, op }) {
  // Slot @0x8a0a4: two UM_ByteToInt16 decodes + u8 id tail-call
  // SetIconImg @0x8024c — an ICON image op, not a text display (shares
  // the @0x8b04c case but shows no string). No park in the body;
  // TickMovie case 75 -> DEFAULT @0x86d30 (release next frame): exact
  // one-frame yield.
  this.effects.push({ type: 'iconImage', mapId: this.mapId, opcode: op, operands });
  // [P4-G01] the live 3-slot bank (`cmp [+0x7b2],#2; bgt` drop @0x80290):
  // boot.js paints THIS bank; the append-only effect above is the record.
  const decoded = decodeIcon75Operands(operands);
  if (decoded && Array.isArray(this.icons75) && this.icons75.length <= 2) {
    this.icons75.push({ ...decoded, mapId: this.mapId });
  }
  // [p4-vm] SetTextScript returns at @0x89f20-28 while skipping (the skip
  // check precedes every arm but 0x4a/0x4f), then the case epilogue
  // `ldrb r5,[+0x7c5] @0x8b064` yields the skip flag: CONTINUE while
  // skipping (Unicorn ret1 == 1 over all 19 corpus sites), one-frame
  // yield otherwise.
  if (this.skipping) return 1;
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp76({ op }) {
  // [P4-C10] Case @0x8b39c: `mov r5,#0; strb r5,[r4,#0x328]` @0x8b39c-0x8b3a0 (the plate flag := 0), `bl InitTextBox` @0x8b3a8
  // (the box closes: `strh -1,[+0x32a]` @0x857ec), `b @0x8b004` with r5 = 0: a one-frame yield whatever the skip flag. TickMovie
  // case 76 is the DEFAULT @0x86d30 and MovieSkip's slot 76 is not handled (@0x8697c), so it releases next frame either way
  // (unicorn: op76 in the skip frame f31, op97 in f32). RemoveUI(0x4c) is the no-op slot @0x80170 -> @0x80224.
  this.f328_4 = 0;
  this.initTextBox4();
  this.effects.push({ type: 'plate', mapId: this.mapId, opcode: op, textId: null, up: false });
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp77({ operands, op }) {
  // [P4-C10] Case @0x8b35c, the caption plate: GetFuncByteToken(1) @0x8b368 (token byte 0 -> [+0xd6]), `strb 1,[r4,#0x328]`
  // @0x8b36c-0x8b370, SetTextBox([+0xd6], 2) @0x8b374-0x8b380, `str 5,[r4,#0x354]` @0x8b384-0x8b388, SetCurLineLength @0x8b390
  // (with the flag: the whole page at once), then `ldrb r5,[r4,#0x7c5]` @0x8b394: continue while skipping, a one-frame yield
  // otherwise. No skip check guards the box (PostRender draws nothing while skipping, @0x8a488). TickMovie case 77 is the
  // DEFAULT @0x86d30 whose RemoveUI(0x4d) is the no-op slot @0x80174 -> @0x80224: the op releases next frame and the box STAYS
  // up, drawn every frame (PostRender -> DrawText @0x8a674-0x8a688) until op76 or another InitTextBox (unicorn, scene 163 F0:
  // string 0 in f12, string 1 from f13 to f97, op76 in f98). A string the bank does not hold raises no box
  // (Strings::getString @0xa00c8 answers null at @0xa00d4 / @0xa00e0; SetTextBox then sets +0x32a := -1 @0x80614 -> @0x8073c);
  // the flag is set all the same.
  const textId = u8(operands[0]);
  const entry = findById(this.mapsById.get(this.mapId)?.strings?.entries, textId);
  this.f328_4 = 1;
  this.plate4 = typeof entry?.hex === 'string' ? { textId, hex: entry.hex, mapId: this.mapId } : null;
  this.effects.push({ type: 'plate', mapId: this.mapId, opcode: op, textId, up: this.plate4 !== null });
  if (this.skipping) return 1;
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp78({ operands, diag, op }) {
  // Slot @0x8a1c8: metrics via getGraphics @0x97c1c, then
  // `SetTextBox(token0, 1)` — id is token byte 0. No
  // SetTextScript-level park (`b @0x8a008`) but TickMovie case 78 ->
  // @0x86fc4 parks while talk-active: effective `dialogue` park.
  return this.showText4(op, operands, u8(operands[0]), 1, diag);
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp79({ operands, op }) {
  // Slot @0x8a078: line/paging params only (`[0x36a] := token1`,
  // `[0x368] := token0 != 0`, `[0x36c] := token1`) — shows no string.
  // TickMovie case 79 -> DEFAULT @0x86d30: exact one-frame yield.
  // (The only SetTextScript op exempt from the @0x89f20 skip-early-out,
  // `cmp r6,#0x4f; beq @0x89f2c` — params always apply.)
  this.effects.push({ type: 'textParams', mapId: this.mapId, opcode: op, operands });
  // [p4-vm] the params apply even while skipping (@0x89f10-14 bypass),
  // but the case epilogue is the skip-flag yield `ldrb r5,[+0x7c5]
  // @0x8b064`: CONTINUE while skipping (Unicorn ret1 == 1, 10 sites).
  if (this.skipping) return 1;
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp80({ entry, ins, operands, diag }) {
  // @0x8b32c: THE SCENE TRANSITION (RoP2 op46 @0x3f084 /
  // RoP3 op61 @0x4af40 analogue — same deferred-`_mapToLoad` shape,
  // different number AND width: 2 token bytes -> `UM_ByteToInt16
  // @0xd2818`, `strh [GOT+0x328]+2`. That cell is exactly what
  // `GameFrame::ChangeLoadRes @0x96944` reads (`ldrsh r1,[r4,#2]` from
  // the same GOT+0x328 struct) into `Scene::LoadScene @0xab4bc`, whose
  // `add r0,r8,#0xac` makes the operand a scene/bank index v loading
  // asset 172+v. The onFunction extent holds no other `strh [.., #2]`
  // to that struct (full-extent audit: the only other `strh` is op46's
  // register-offset game-data store @0x8b11c), so op80 is the SOLE
  // writer — a single opcode, not a family. `mov r5,#0` yield;
  // TickMovie case 80 -> DEFAULT @0x86d30 (release next frame), then
  // the base postDrain consumes `pendingMapId` exactly like RoP2/RoP3.
  const value = s16(operands[0], operands[1]);
  if (value < 0 || value > 310) {
    this.halt({
      message: `Game(rop4): op80 transition target ${value} outside the 311-bank space 0..310 at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 0;
  }
  this.pendingMapId = value;
  this.effects.push({ type: 'transition', mapId: this.mapId, targetMapId: value, via: 'op80' });
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp81({ entry, ins, operands, diag, op, g }) {
  // EventMgr::LoadShowTitle @0x81058 via case @0x8b314 (width 0:
  // no token read — the input is the scene-header entry-node cell
  // `[_cGVar+4]`, writer `Map::LoadSceneInfo @0xab48c`). `StopSkip
  // @0x7e72c` clears fast-forward first (select-op precedent), then
  // LoadShowTitle: `ChangeStateShowTitle(evmgr, 0) @0x7e854`
  // (`+0x1d0 := 0`, `+0x18c := 0`), presentation UI build `@0xcb094`
  // (unmodelled), `+0x18d := 0 @0x81094`, motion
  // `GetShowTitleMotionEs(entry) @0x7e7fc` (`mul 12 @0x7e810`, empty
  // row -> 0x16 `@0x7e828`, else 3*(b-1)+1) to `+0x18e @0x810a4` over
  // byte 0 of the CSV room row (ROP4_ROOM_EPISODES, rop4ShowTitleMotion) [P4-C27].
  // The epilogue yields the just-cleared skip flag; TickMovie case 81
  // -> @0x86fb4 (pinned) holds while `+0x18c != 0xff` — a DIFFERENT
  // park from op97's `+0x764`. Parked as the `showTitle` wait until the
  // card's last Draw frees it (drawShowTitle4, the 19th frame) or a skip
  // does (MovieSkip case 81 -> @0x86a0c) [P4-C27].
  // 434 corpus sites, all bare 0x51 (no operand domain exists).
  this.skipping = false;
  const map = this.mapsById.get(this.mapId);
  const nodeId = Number.isInteger(map?.entry) ? map.entry : 0;
  if (nodeId < 0 || nodeId > 74) {
    this.halt({
      message: `Game(rop4): op81 entry ${nodeId} outside the audited node rows 0..74 (GetShowTitleMotionEs @0x7e7fc reads OOB) at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 0;
  }
  g.showTitleBusy4 = 0; // ChangeStateShowTitle(0) @0x81068: +0x18c := 0 @0x7e85c, +0x1d0 := 0 @0x7e858
  const motion = rop4ShowTitleMotion(nodeId); // GetShowTitleMotionEs @0x810a0 -> +0x18e @0x810a4
  // [P4-C27] +0x18d := 0 @0x81094: the card starts at action 0, frame 0, over the row `[_cGVar+4]` (@0x81098)
  this.showTitle4 = { action: 0, frame: 0, motion, entry: nodeId };
  this.effects.push({
    type: 'showTitle', mapId: this.mapId, opcode: op, operands,
    entry: nodeId, motion, via: 'LoadShowTitle',
  });
  this.wait = 'showTitle';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp82({ operands, op, g }) {
  // `Camera::SetBlind(flag, arg) @0xa749c` via SetScreenEffect
  // slot @0x88380 (op 82 = 82+0, width 2; case @0x8b2fc yields the skip
  // flag, no StopSkip): `cmp r1,#1; movne/mov eq` normalizes u8(token0)
  // to (token0 != 0), camera object `[ev+#0x98]`, tail `b @0xa749c`
  // (flag, u8(token1)) — the slot's SOLE caller binary-wide (whole
  // `.text` B/BL sweep: only `@0x883a8`). H1 models the machine:
  // flag==0 (+0xc2 := 0 @0xa750c) non-skip arms state 8 (+0xc1 := 1
  // @0xa7528, `mov r1,#8 @0xa752c`), skipping falls through WITHOUT
  // arming; flag!=0 non-skip arms state 7 (@0xa7538-44), skipping
  // stores `[+0xc2] := 1` @0xa74cc-48 and keeps the shared tail. Both
  // converge at @0xa74d8: `[+0xbe] := 0`, `[+0xbc] := u8(t1)`,
  // `[+0xbb] := t1 > 0x14 ? 1 : __aeabi_idiv(20, t1) & 0xff`
  // (@0xa74e8/@0xe09dc@0xa74f8 — the blind ramp step, H2-side).
  // TickMovie case 82 -> @0x87194 (pinned @0x86c44): the IsEffOn park
  // (stepCameraFx4 states 7/8, terminus writes `covered`, @0xa897c-90).
  // Corpus: 4 sites over 2 reachable chunks (scene 24 F14 + scene 102
  // F38, each `82(1,2) 82(0,1)` — both flag arms live).
  const blind = u8(operands[0]) !== 0;
  this.effects.push({
    type: 'screenEffect', mapId: this.mapId, opcode: op, operands,
    blind, arg: u8(operands[1]), via: 'SetBlind',
  });
  {
    cam4.setBlind4(g.cameraFx4, this.cameraEnv4(), blind, u8(operands[1])); // @0xa749c (verified, camera4.js)
    if (this.skipping) return 1;           // epilogue reads the skip flag
    this.wait = 'camera';
    return 0;
  }
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp88({ operands, op, g }) {
  // SetScreenEffect slot @0x882f4 (op 88 = 82+6, width 1):
  // `Camera::SetMapReverse(flag = (u8(token0) == 1)) @0xa78c8` on the
  // camera object (`ldr r0,[r3,#0x98]`). Case @0x8b2e4 does
  // `mov r5,#1` CONTINUE (pinned) — TickMovie is never consulted for
  // this op (and TickMovie case 88 targets DEFAULT @0x86d30 release
  // anyway, pinned). Whole-binary B/BL sweep: the op88 arm is the SOLE
  // caller of SetMapReverse; the only Camera::IsEffOn @0xa79c4 callers
  // are engine-internal TickMovie/MovieSkip poll arms (@0x8695c/
  // @0x869b8/@0x86e94/@0x86f2c/@0x87194) — no cond, no TickMovie
  // decision, no switch bank reads the effect back. EFFECT, no bank,
  // no park (op90 fire-and-forget precedent). Corpus: 14 sites, token0
  // in {0,1} (both arms covered).
  const reverse = u8(operands[0]) === 1;
  this.effects.push({
    type: 'screenEffect', mapId: this.mapId, opcode: op, operands,
    reverse, via: 'SetMapReverse',
  });
  cam4.setMapReverse4(g.cameraFx4, reverse); // [cam+0xcc] (the room photo draws through blend mode 0x11)
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp89({ operands, op, g }) {
  // SetScreenEffect slot @0x882c8 (op 89 = 82+7, width 3):
  // `u8(token0) != 0` -> `Camera::SetEffCoverOut @0xa7e14` (@0x883ec)
  // else `Camera::SetEffCoverIn @0xa7d64` (@0x882f0), each (u8 token2,
  // u8 token1) on the camera object (`ldr r0,[r3,#0x98]`). The shared
  // @0x8b2fc epilogue yields the skip flag, and TickMovie case 89 ->
  // @0x87194 (pinned): H1 MODELS the park (the finding's class — the
  // old DISCLOSED COLLAPSE let the following op80 cut a wipe mid-
  // ramp). Setters (cells per @0xa7d64/@0xa7e14): CoverIn stores
  // [+0xc2] := 0 FIRST (@0xa7d80), then skipping RETURNS (@0xa7d98 —
  // nothing else armed: the wipe-out cover-in is already done); non-
  // skip loads the wipe art (SP_LoadSpriteRes def 0x5f8/img 0x5d4 into
  // [cam+0x28] — H2's atlas), arms state 6 (`mov r1,#6 @0xa7dc0`),
  // [+0xc1] := 1, [+0xbe] := 0, [+0xbc] := u8(t2) (count), [+0xc0] :=
  // u8(t1) (kind), [+0xbb] := the display-derived step (H2 resolves
  // against the live LCD half — the VM banks no pixel, the same rule
  // as evm394). CoverOut: skip writes [+0xc2] := 1 (@0xa7e44-48) and
  // returns; non-skip arms state 5 + the same envelope. The terminus
  // @0xa897c-90 lands `covered` per state (6 -> 0, 5 -> 1) after the
  // countdown. Corpus: 879 sites, token0 in {0,1} (both arms live).
  const coverOut = u8(operands[0]) !== 0;
  this.effects.push({
    type: 'screenEffect', mapId: this.mapId, opcode: op, operands,
    cover: coverOut ? 'out' : 'in',
    via: coverOut ? 'SetEffCoverOut' : 'SetEffCoverIn',
  });
  {
    const fx = g.cameraFx4;
    // SetEffCoverOut @0xa7e14 / SetEffCoverIn @0xa7d64 (verified, camera4.js):
    // (count = t2, kind = t1); the wipe art slot is loaded host-side.
    cam4.setEffCover4(fx, this.cameraEnv4(), coverOut, u8(operands[1]), u8(operands[2]));
    if (this.skipping) return 1;       // epilogue `ldrb r5,[+0x7c5]`
    this.wait = 'camera';
    return 0;
  }
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp90({ operands, op, g }) {
  // SetScreenEffect(op, stream) @0x87fec via @0x8b2e4,
  // `mov r5,#1` CONTINUE — the fire-and-forget arm (sibling @0x8b2fc
  // yields). TickMovie is never consulted for this op.
  this.effects.push({ type: 'screenEffect', mapId: this.mapId, opcode: op, operands });
  {
    // `Camera::SetMapDelete(flag = (u8(t0) == 1), int colour) @0xa78d8` (case
    // @0x88290: `UM_ByteToInt32(tokens + 0xd6, 1)` = t1..t4 little-endian). It
    // latches [cam+0xd3] (the dark latch `Map::DrawMap` clears the whole
    // surface with, skipping the room) and the colour [+0xe4]; 877 corpus sites.
    const color = ((u8(operands[1]) | (u8(operands[2]) << 8) | (u8(operands[3]) << 16)
      | (u8(operands[4]) << 24)) >>> 0);
    cam4.setMapDelete4(g.cameraFx4, u8(operands[0]) === 1, color);
  }
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp108({ operands, op }) {
  // EventMgr::SetPlayBg @0x83558 via `EventMgr::SetParam1
  // @0x88708` (case @0x8b594: the 1-byte path @0x88758, then
  // `cmp r4,#0x6c; beq @0x88838`, which does `ldrsb r1,[evmgr+#0xd6]`
  // and tails to SetPlayBg). The callee stores the id at its BGM
  // struct (`strb r1,[r0,#7] @0x83570`) and plays: id == 100 restores
  // the default (`@0x835ac` re-reads a host field into [r0,#7], then
  // falls through), id < 0 stops (`@0x835a0` tails to the stop entry
  // `@0xc9570`), else `PlaySound(soundMgr, id+0x63c, -1, 0) @0xc9574`
  // (`add r1,#0x63c @0x83580-88`, `mvn r2,#0`, `mov r3,#0`). The BGM
  // struct is a host audio object: no cond code, switch bank, or
  // TickMovie arm reads it back (the 100-restore reads a sibling host
  // field, not script state), so the port records the presentation
  // effect and banks no pixel. The shared case epilogue does
  // `mov r5,#1 @0x8b5a4` (CONTINUE): TickMovie is never consulted.
  // 1462 corpus sites: 534× -1 (stop), ids 0..21 otherwise (100 has
  // zero sites — the restore arm is native-only). The hub-163 entry
  // opens `6cff` = stop, then `6c06` = play 6.
  const bgmId = s8(operands[0]);
  const mode = bgmId === 100 ? 'restore' : bgmId < 0 ? 'stop' : 'play';
  this.effects.push({ type: 'bgm', mapId: this.mapId, opcode: op, operands, bgmId, mode, via: 'SetPlayBg' });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp109({ operands, op }) {
  // SoundMgr::PlaySound @0xc9574 via `EventMgr::SetParam1
  // @0x88708` (case @0x8b594: the 1-byte path @0x88758, then
  // `cmp r4,#0x6d; beq @0x8880c`: `ldrb r1,[evmgr+#0xd6]`,
  // `r1 += 0x650; r1 += 2` = u8(byte)+0x652, `ldr r0,[r3,#0xb0]` =
  // the sound manager, `mov r3,#0`, tail-call PlaySound). A
  // fire-and-forget effect id in a different namespace from BGM
  // (0x652 base vs 0x63c), EVENT, ITEM and SELECT ids. Same
  // `mov r5,#1 @0x8b5a4` CONTINUE: TickMovie never consulted.
  // 4966 corpus sites over 61 distinct byte values (0..63).
  const soundId = u8(operands[0]) + 0x652;
  this.effects.push({ type: 'sound', mapId: this.mapId, opcode: op, operands, soundId, via: 'PlaySound' });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp91({ operands, op, g }) {
  // @0x8b46c (width 3): StopSkip consume FIRST (`ldrb r3,
  // [evmgr+#0x7c5]; strbne r3=0` — fast-forward ends here, exactly as
  // the select ops' StopSkip), then `SetScreenEffect(91)` with the
  // opcode as r1 (`mov r1,#0x5b; bl @0x87fec` — the 3 operand bytes
  // ride the token buffer filled by `SetScreenEffectToken @0x87f50`):
  // slot 9 @0x8825c -> `Camera::SetFadeInOut @0xa7608`
  // (r1 = (u8(token0) == 1), r2 = s8(token1), r3 = s8(token2), stack
  // 0). Always fires — no skip early-out (the skip arm still writes
  // the direction latch, see below). H1 models the machine: non-skip
  // arms state 13 (`mov r1,#0xd @0xa7660`) with [+0xec] := dir,
  // [+0xd3] := 0 when dir==0, [+0xe8] := dir!=0 ? 100 : 1 (start
  // pct @0xa766c-78), [+0xe4] word := s8(t1)==0 ? 0xff000000 :
  // 0x00ffffff (colour @0xa7680-8c — H2 reads the raw word), [+0xc1]
  // := 1, [+0xbc] := u8(t2), [+0xe9] rate := ±(100 / t2) (`__aeabi_idiv
  // @0xe09dc @0xa76a0`, NEGATED for fade-in @0xa76b0), [+0xea] := 0
  // (stack stop). SKIP (@0xa764c-58): [+0xd3] := dir?1:0 and RETURN —
  // no state, no busy (the fade lands instantly). TickMovie case 91
  // -> @0x87194 (pinned) — the park steps the pct walk to its
  // terminus (stepCameraFx4 state 13). Corpus: 3249 sites.
  this.skipping = false; // StopSkip consume first (@0x8b470-80)
  const fade = u8(operands[0]) === 1; // in (true) / out
  this.effects.push({
    type: 'screenEffect', mapId: this.mapId, opcode: op, operands,
    fade, arg1: s8(operands[1]), arg2: s8(operands[2]),
    via: 'SetFadeInOut',
  });
  {
    // StopSkip @0x8b470-80 CLEARED the skip byte one step earlier, so
    // the callee's @0xa7644 read is ALWAYS 0: op91 arms the fade (and
    // the just-cleared epilogue flag YIELDS then TickMovie-91 parks)
    // on every dispatch, skipping or not (the skip arm @0xa764c-58 is
    // dead for this caller). Verified setter: camera4.js setFadeInOut4.
    cam4.setFadeInOut4(g.cameraFx4, this.cameraEnv4(), fade, s8(operands[1]), s8(operands[2]), 0);
  }
  this.wait = 'camera';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp92({ operands, op, g }) {
  // SetScreenEffect slot @0x8823c (op 92 = 82+10, width 2):
  // `Camera::SetEffFlash(u8(token0), s8(token1)) @0xa7554` on the
  // camera object (`ldr r0,[r3,#0x98]`). Case @0x8b2fc yields the skip
  // flag (pinned); TickMovie case 92 -> @0x87194 (pinned) parks on
  // `Camera::IsEffOn @0xa79c4`. H1 models the machine: non-skip ONLY
  // (@0xa7580 bne -> RETURN, skip never arms) stores state 3
  // (`mov r1,#3 @0xa7584`), flash mode [+0xba] := s8(t1) @0xa7590,
  // busy [+0xc1] := 1 @0xa7594, count [+0xbc] := u8(t0) @0xa7598 — the
  // shared countdown terminus (@0xa8950/@0xa8d28, no `covered` write
  // for state 3). Whole-binary B/BL sweep: the op92 arm is the SOLE
  // caller of SetEffFlash. Corpus: 42 sites, token0 in {2,5}, token1
  // in {0,1}.
  this.effects.push({
    type: 'screenEffect', mapId: this.mapId, opcode: op, operands,
    flash: u8(operands[0]), arg1: s8(operands[1]),
    via: 'SetEffFlash',
  });
  cam4.setEffFlash4(g.cameraFx4, this.cameraEnv4(), u8(operands[0]), u8(operands[1])); // @0xa7554
  if (this.skipping) return 1; // @0xa7580 (no cells) + skip-flag epilogue
  this.wait = 'camera';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp93({ operands, op }) {
  // @0x8b440 (width 1): `GetFuncByteToken(1) @0x874a4`,
  // `cmp #1; beq @0x8b9c4`. Token==1 arm: StopSkip @0x7e72c +
  // `EventMgr::LoadFocusLine @0x810b4` ([evmgr+#0x2ce] := 0 @0x810d0).
  // Else arm: `EventMgr::FreeFocusLine @0x80a6c` (:= 0xff @0x80a84).
  // Both yield the skip flag; TickMovie case 93 -> DEFAULT @0x86d30.
  // Exact shape: the load arm StopSkips (always a one-frame yield);
  // the free arm keeps pumping while skipping, else one-frame yield.
  // The +0x2ce cell IS read back (PostRender @0x8a544, render-side
  // branch): an effect, banked no pixel. Corpus {0:405, 1:400}.
  const load = u8(operands[0]) === 1;
  if (load) this.skipping = false;
  this.effects.push({
    type: 'focusLine', mapId: this.mapId, opcode: op, operands,
    load, via: load ? 'LoadFocusLine' : 'FreeFocusLine',
  });
  if (!load && this.skipping) return 1;
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp94({ operands, op, g }) {
  // SetScreenEffect slot k=12 @0x88220 (op 94 = 82+12,
  // width 1; case @0x8b2fc: `mov r1,r6; bl SetScreenEffect @0x87fec`,
  // yield the skip flag; NO StopSkip on this slot): `ldrb
  // r1,[ev+#0xd6]`, `subs/movne` normalize to (u8t0 != 0)
  // (@0x88228-2c), tail `b @0x803b4`, which loads the camera-side
  // object ([r2+#0x98] shape, same family as the op102 slot's camera
  // load) and tails to @0xaace8(flag) — fanning to @0xa9778/@0xa972c/
  // @0xaac78 (object+0x94 UI arms) and @0xbcb50 (object+0xa4).
  // Sole-call chain binary-wide (each callee's ONLY B/BL caller:
  // @0x88220 <- @0x803b4 <- @0xaace8). TickMovie case 94 ->
  // DEFAULT @0x86d30 (pinned: table entry @0x86c74 is a
  // branch-to-@0x86d30): exact one-frame `yield`, even while
  // skipping (no StopSkip consumed; the TickMovie-entry skip bypass
  // @0x86ac8 releases). READER SWEEP: the written object bytes are
  // UI/render-side (tails to the @0x9ce6c/@0x9c6b8 UI dispatch, no
  // evmgr latch/skip/counter cell and no gamedata bank immediate
  // anywhere in the four callees); no cond body (@0x8bbc4..@0x8bb88),
  // no TickMovie arm besides its own DEFAULT, no switch bank reads
  // the flag back. An effect, banked no pixel (the op93-free/op119
  // one-frame-yield precedent). Corpus: 20 sites, token0 {0:5, 1:15}
  // (effect-sequencing between fades/tones/covers, e.g. scene 39 F4,
  // scene 155 F0 `94(1)`).
  const flag = u8(operands[0]) !== 0;
  g.grayScale4 = flag ? 1 : 0;
  this.effects.push({
    type: 'screenEffect', mapId: this.mapId, opcode: op, operands,
    flag, via: 'op94fx',
  });
  if (this.skipping) return 1;
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp95({ operands, op, g }) {
  // Screen-effect tail (SetScreenEffect slot k=13 @0x88208,
  // op 95 = 82+13, width 2; case @0x8b2fc: shared token fetch
  // `SetScreenEffectToken @0x87f50` (`mov r1,#2 @0x87fc0`, slot word
  // @0x87f94 -> @0x87fc0, pinned) yielding the skip flag after
  // (no StopSkip on this path). Handler @0x88208 loads u8 token
  // bytes (`ldrb r1,[ev+#0xd6]`, `ldrb r2,[ev+#0xd7]`) and tails
  // `b @0x7e738 @0x8821c`, which dispatches on u8(token0):
  // - a == 0 (@0x7e768, skip and non-skip alike): state +0x768, block +0x774 and busy +0x764 := 0.
  // - skipping: a == 1 -> +0x774 := 0x64, a == 2 -> +0x774 := 0x1e, nothing else (then continue).
  // - idle, a != 0: +0x774 := (a == 1 ? 0x1e : 0x64), gate +0x776 := b, step +0x775 :=
  //   ±max(1, 70 / b) (negated unless a == 1), state +0x768 := 2, busy +0x764 := 1; the case yields the
  //   skip flag and TickMovie-95 (@0x86e4c) holds while busy != 0 AND s8(+0x776) > 0, pumping ProcEvt
  //   once per frame (MovieSkip-95 @0x869f4: one pump with the skip byte set, then release).
  //   Corpus: (1,10)x3, (1,5)x1, (0,5)x2, (0,1)x2 - scenes 19/27/53/57.
  // [rop4-parity-room] The whole tail is the verified lane (src/game/rop4/evtfx4.js, tools/rop-audit/
  // rop4-evtfx-cpu.py): `EventMgr::SetMosaic @0x7e738(a = s8 t0, b = s8 t1)` writes the mosaic block
  // size +0x774 (30 in / 100 out; 0x64 / 0x1e while skipping), the frame gate +0x776 := b, the step
  // +0x775 := ±(70 / b, min 1), the ProcEvt state +0x768 := 2 and the busy latch +0x764 := 1 (the old
  // port stored busy := 2 and mode-2 gate-zeroing — refuted: `strbne @0x7e1b4` zeroes the gate only
  // while skipping, so the park lasts `b` pumps). Draw side: PostRender @0x8a5e4 ProdLcdMosaic.
  const a = s8(operands[0]);
  const b = s8(operands[1]);
  const skip = this.skipping;
  evt4.evtSetMosaic4(g.evtFx4, skip, a, b);
  this.effects.push({
    type: 'screenTone', mapId: this.mapId, opcode: op, operands,
    mode: u8(operands[0]), gate: u8(operands[1]), rate: g.evtFx4.r8(evt4.EVTFX4.M_LEVEL), cleared: a === 0,
    via: skip ? 'skip' : (a === 0 ? 'op95clear' : 'op95arm'),
    ...(skip || a === 0 ? null : { busy: 1, toneMode: 2 }),
  });
  if (skip) return 1;
  // a == 0, or a closed gate (s8 b <= 0): TickMovie-95 releases on the very next frame without a pump -
  // exactly a one-frame yield.
  this.wait = a === 0 || b <= 0 ? 'yield' : 'screen';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp97({ operands, op, g }) {
  // `EventMgr::SetPTone @0x7de60` via slot @0x88070 (op 97 =
  // 82+15, width 8; case @0x8b2fc, pinned) after the shared
  // `SetScreenEffectToken @0x87f50` fetch. Tokens: flag r1 =
  // (u8(token0) == 1) (`cmp r1,#1; movne/mov eq @0x88090-98`), r2 =
  // `UM_ByteToInt32(token0, 1) @0xd2778` (stored as a word at
  // +0x760 — drawn by the Tone renderer, never read by any
  // park/release decision), r3 = s8(token5) (the 100-target),
  // stack s8(token6) -> +0x75d and s8(token7) -> the +0x765
  // countdown. Non-skip arm @0x7deb4: `+0x764 := 1` (busy),
  // `+0x768 := 1` (mode), `+0x765 := s8(token7)` — forced to 2 when
  // s8(token5) > 100 (`cmp r3,#0x64; movgt/strbgt @0x7deb4-c8`;
  // zero corpus sites: every site arms 100). The case epilogue yields
  // the skip flag; TickMovie case 97 -> @0x86f10 (pinned) holds while
  // `+0x764 != 0`, pumping `ProcEvt @0x7e0e0` from its hold tail
  // @0x86e68 once per frame; ProcEvt's mode-1 arm @0x7e42c decrements
  // `+0x765` per pump and clears `+0x764/+0x768` once it reads <= 0
  // (@0x7e2c4 -> @0x7e2d4/@0x7e4cc -> @0x7e2ec), so the NEXT TickMovie
  // releases (@0x86f10 beq @0x86d30). Parked ticks = countdown + 1
  // with the release observed on the following tick; skipping
  // releases on the next tick (MovieSkip case 97 -> @0x869f4 returns
  // nonzero, pinned), and the dispatch-time skip arm @0x7de7c sets no
  // busy byte (record + continue, like SetTextScript's skip discard).
  // Corpus: 645 sites, flag in {0,1}, target always 100, countdown in
  // {1,2,5,10,20,30,40}.
  // [rop4-parity-room] the lane (src/game/rop4/evtfx4.js, verified against the ARM code): SetPTone
  // @0x7de60(on = (t0 == 1), colour = UM_ByteToInt32(t1..t4), a = s8 t5, b = s8 t7, mode = s8 t6)
  // arms state 1 with the per-frame step +0x767 := ±(a / b); every TickMovie hold pumps ProcEvt, which
  // walks the alpha cell +0x75e and clears busy +0x764 at the terminal frame.
  const flag = u8(operands[0]) === 1;
  const target = s8(operands[5]);
  const countdown = target > 100 ? 2 : s8(operands[7]);
  const colour = ((u8(operands[1]) | (u8(operands[2]) << 8) | (u8(operands[3]) << 16)
    | (u8(operands[4]) << 24)) >>> 0);
  const skip97 = this.skipping;
  evt4.evtSetPTone4(g.evtFx4, skip97, flag ? 1 : 0, colour, target, s8(operands[7]), s8(operands[6]));
  if (skip97) {
    this.effects.push({
      type: 'paletteTone', mapId: this.mapId, opcode: op, operands,
      flag, target, countdown, via: 'skip',
    });
    return 1;
  }
  this.effects.push({
    type: 'paletteTone', mapId: this.mapId, opcode: op, operands,
    flag, target, countdown, via: 'SetPTone',
  });
  this.wait = 'tone';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp101({ operands, op, g }) {
  // SetScreenEffect slot @0x8811c (op 101 = 82+19, width 1):
  // `Camera::SetEffShake(u8(token0)) @0xa81f8` on the camera object.
  // Same @0x8b2fc skip-flag epilogue and @0x87194 IsEffOn park
  // (pinned) as op89. H1 models the machine: non-skip ONLY (@0xa8220
  // bne -> RETURN, skip never arms) stores state 4 (`mov r1,#4
  // @0xa8224`), the vibrate cue `bl @0xc969c(r0=[g+0xb0], 0x1f4)`
  // @0xa8230 (device-side — H3's audio lane, journal note only),
  // count [+0xbc] := u8(t0) @0xa823c and busy [+0xc1] := 1 @0xa8240;
  // the state-4 pump draws FRESH UM_Rand(-5,5) (@0xd286c inclusive,
  // `mvn r0,#4; mov r1,#5`) into [+0xb8]/[+0xb9] EVERY frame and runs
  // the shared countdown terminus (offsets snap to 0 + effOff). Corpus:
  // 1734 sites, bytes {2,5,10,20}.
  const strength = u8(operands[0]);
  this.effects.push({
    type: 'screenEffect', mapId: this.mapId, opcode: op, operands,
    strength, via: 'SetEffShake',
  });
  cam4.setEffShake4(g.cameraFx4, this.cameraEnv4(), strength); // @0xa81f8
  if (this.skipping) return 1; // @0xa8220 (no cells) + skip-flag epilogue
  this.wait = 'camera';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp102({ operands, op, g }) {
  // `Camera::SetEffShakeMove @0xa75a8` via SetScreenEffect
  // slot k=20 @0x880fc (op 102 = 82+20, width 2; case @0x8b2fc yields
  // the skip flag, no StopSkip): `ldrb r1 = u8(t0), r2 = u8(t1)`,
  // camera object `[ev+#0x98]`, tail `b @0xa75a8` (the slot's SOLE
  // caller binary-wide). Non-skip ONLY (@0xa75d0 bne pop — the skip
  // dispatch writes nothing at all): state 0x11=17 (`mov r1,#0x11
  // @0xa75d8`), [+0xbe] := skip byte (0) @0xa75ec, [+0xc1] := 1
  // @0xa75f0, axis [+0xed] := u8(t0) @0xa75f4, frames [+0xbc] :=
  // `mul #6, u8(t1)` @0xa75e4 — the @0xe6c68 pattern walk (stepCameraFx4
  // state 17: 12 s8 [-3,-6,-14,-7,-3,0,3,6,14,7,3,0], index 0..11
  // wrap @0xa8750-6c, onto X when +0xed != 0 @0xa8dcc else Y
  // @0xa873c, snap 0-terminus @0xa8788). TickMovie case 102 ->
  // @0x87194 (pinned: table entry @0x86c94 branches there). Corpus:
  // 18 sites, t0 {0,1}, t1 always 2 (e.g. scene 63 F0 `102(0,2)`).
  const a = u8(operands[0]);
  const b = u8(operands[1]);
  this.effects.push({
    type: 'screenEffect', mapId: this.mapId, opcode: op, operands,
    a, b, applied: !this.skipping, via: 'op102fx', // journal id kept (rop4-entryhalts pin)
  });
  cam4.setEffShakeMove4(g.cameraFx4, this.cameraEnv4(), a, b); // @0xa75a8
  if (this.skipping) return 1; // @0xa75d0 (no cells) + skip-flag epilogue
  this.wait = 'camera';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp103({ operands, op, g }) {
  // `Camera::SetToneAlpha @0xa76c8` via token slot k=21
  // @0x87fb8 (`mov r1,#8`, width 8): flag = (u8t0 == 1), int32 =
  // UM_ByteToInt32(t1..t4) @0xd2778, s8t5/s8t6/s8t7, camera object
  // [[global]+0x98], `bl @0xa76c8`. Case @0x8b2fc yields the skip flag
  // (no StopSkip); TickMovie case 103 -> @0x87194 (Camera::IsEffOn
  // @0xa79c4 poll-park, shared with op89/91/92/101/102); MovieSkip 103
  // -> @0x86950. H1 models the machine (the pack-2 F4 tone-op class):
  // SKIP @0xa7704 SNAPS [+0xd4] := flag, [+0xeb] := s8(t6),
  // [+0xdc] := color, [+0xd6] := flag ? target : 0 and RETURNS (no
  // busy, no state — the tone lands); NON-SKIP [@0xa7724] arms
  // [+0xd4] := 1, [+0xc1] := 1, count [+0xbc] := s8(t7) duration —
  // FORCED to 2 when s8(t5) > 100 (`@0xa773c-44`, the op97 SetPTone
  // clamp twin) — [+0xdc] := color, [+0xeb] := s8(t6), [+0xe0] :=
  // u8(t5); out (flag==0): cur [+0xd6] := target, step [+0xd8] :=
  // -(target/dur) (@0xa7760-74); in: cur := 0, step := +target/dur
  // (`__aeabi_idiv @0xe09dc`; dur==0 -> step 0 `@0xa7764/@0xa778c`) —
  // state 15 (`mov r1,#0xf @0xa7734`). The terminus snap (count
  // exhaustion or skip @0xa89d4) clears toneActive + cur when the step
  // is negative (fade-out over) or snaps cur to the target when
  // positive, then SetCameraEffOff. Render-side only beyond the park:
  // the drawn ramp reads the cells (H2). Corpus: 398 sites, t0 {0,1},
  // t4 always 0 (24-bit int payload), t5 never > 100.
  const flag = u8(operands[0]) === 1;
  const effectInt = ((u8(operands[1]) | (u8(operands[2]) << 8)
    | (u8(operands[3]) << 16) | (u8(operands[4]) << 24)) >>> 0);
  const target = s8(operands[5]);
  const arg6 = s8(operands[6]);
  const arg7 = s8(operands[7]);
  this.effects.push({
    type: 'screenEffect', mapId: this.mapId, opcode: op, operands,
    flag, effectInt, target, arg6, arg7, via: 'op103fx',
  });
  {
    // SetToneAlpha @0xa76c8 (verified, camera4.js): blend byte = s8(t6), duration = s8(t7)
    cam4.setToneAlpha4(g.cameraFx4, this.cameraEnv4(), flag, effectInt, target, arg6, arg7);
    if (this.skipping) return 1;                  // no state, skip-flag epilogue CONTINUE
  }
  this.wait = 'camera';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp104_105_106_107({ entry, ins, operands, op }) {
  return this.runSelect4(entry, ins, op, operands);
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp110({ entry, ins, operands, diag, op, g }) {
  // SetSwitch number 0x6e -> @0x87e30 (case @0x8b3fc, width 3:
  // `mov r1,#3; bl GetFuncByteToken @0x874a4` from the @0x87cf8 tier
  // fetch). Operands [op0, op1, op2]: the switch id is s8(op1)
  // (`ldrsb r1,[evmgr+#0xd7]`), the value u8(op2) (`ldrb [#+0xd8]`).
  // Worker @0x87e30: read `@0x90244` = `Get2BitSwitch(gd+2, s8(op1))`
  // (2-bit MSB-first `@0x8fe70`, sign-extended); compared `u8(op2) vs
  // s8(field)` — EQUAL releases at @0x87d30 with no write and no
  // popup on every flag. Else `@0x903c8` writes
  // `Set2BitSwitch(gd+2, s8(op1), u8(op2))` unless `s8(op1) > 8`
  // (signed `ble` guard: silent native drop, port halt — corpus 0..8),
  // mirrors through `@0x903ac` iff `s8(op2) == 1` and the gd+0x50
  // mirror (`@0x90260`) is not already 1. THEN (@0x87e68): token0==1
  // and token2==1 -> StopSkip `@0x7e72c` @0x87e84 + TAIL
  // `pop; b SetCollectPopup @0x95d6c(r0=[g]+0xc0, r1=3, id)` @0x87e88
  // — the kind-3 "new character" card (the op48/op114/op117 popup
  // family); token0==1 and token2==0 releases with the write. The old
  // port HALTED on ANY token0 != 0 claiming the DEFAULT @0x8b000
  // routing — REFUTED (H1 `op110-flag1-halt`, all 3 corpus [1,*,1]
  // sites live in system bank 372 chunk 4). Case epilogue @0x8b40c:
  // flag==0 -> `mov r5,#0` UNCONDITIONAL yield (the op114 flag0 twin;
  // even while skipping); flag!=0 -> the `ldrb r5,[+0x7c5]` skip-flag
  // read at @0x8b000 (CONTINUE while skipping, else the one-frame
  // yield — the [evmgr+#0x790] clear at @0x8aff8 is op32's slot,
  // unreachable from here). TickMovie-110 @0x870f0: `cmp [token0],#1;
  // beq @0x871ec` — flag==1 parks on the op48 UI-dismiss cell
  // (MovieSkip @0x86970 -> @0x86a30 releases it, the op114/48 twin);
  // flag!=1 releases via @0x86d30. What `[0,1,1]` selects: char-switch
  // id 1 := 1 in the gd+2 bank, read back by cond 1 (charSwitchEq
  // @0x8bc04). The popup's PAINT is H2's itempopup lane and its MOUNT
  // is H3's (park opcode 110 -> kind 3 card) — hunks in the H1 record.
  const flag = u8(operands[0]);
  const id = s8(operands[1]);
  const value = u8(operands[2]);
  if (id < 0 || id > 8) {
    this.halt({
      message: `Game(rop4): op110 char id ${id} outside the audited 0..8 writer guard (@0x903c8) at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 0;
  }
  if (value > 3) {
    this.halt({
      message: `Game(rop4): op110 value ${value} outside the 2-bit field 0..3 at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 0;
  }
  const before = getSwitchChar4(g, id);
  let wrote = false;
  let mirrored = false;
  if (before !== value) {
    setSwitchChar4(g, id, value);
    wrote = true;
    if (value === 1 && getSwitchCharMirror4(g, id) !== 1) {
      setSwitchCharMirror4(g, id, value);
      mirrored = true;
    }
  }
  const popupFired = flag === 1 && value === 1 && wrote; // @0x87e6c/@0x87e78 gates (equal-field released early @0x87e50)
  this.effects.push({
    type: 'charSwitch', mapId: this.mapId, opcode: op, operands,
    id, value, before, wrote, mirrored, popupFired,
    collectKind: popupFired ? 3 : null, // `mov r1,#3 @0x87e90` (SetCollectPopup @0x95d6c)
    via: 'SetSwitch6e',
  });
  if (popupFired) {
    // StopSkip @0x87e84 + the @0x95d6c kind-3 tail (a free-running card, see op48): the op yields one frame
    // (the skip byte it returns was just cleared).
    this.queueCollect4(3, id);
    this.skipping = false;
    this.wait = 'yield';
    return 0;
  }
  if (flag !== 0) {
    if (this.skipping) return 1; // @0x8b000 skip-flag read: CONTINUE
    this.wait = 'yield';
    return 0;
  }
  this.wait = 'yield'; // @0x8b418 `mov r5,#0` unconditional
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp111({ entry, ins, operands, diag, g }) {
  // SetSwitch number 0x6f -> @0x87e9c (`SetSwitchEndOn(u8 id)`
  // -> auto-quicksave tail; 124 sites with ending-id-domain operands),
  // case @0x8b770, `mov r5,#0` yield; TickMovie case 111 -> DEFAULT
  // @0x86d30 (release next frame). Operand is the ENDING id — a
  // different namespace from EVENT/ITEM/SELECT ids; out-of-range ids
  // halt rather than unlock a neighbouring bit.
  const endingId = u8(operands[0]);
  if (endingId > this.endingLayout.maxId) {
    this.halt({
      message: `Game(rop4): op111 ending id ${endingId} outside 0..${this.endingLayout.maxId} at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 0;
  }
  // [rop4-parity-saves] The native op111 body (`EventMgr::SetSwitch @0x87e9c`) is, in order:
  // `SetMissionSwitch(5,1) @0x87eb0` (every ending sets mission 5), `StopSkip @0x87eb8`, then
  // `SetSwitchEndOn(id) @0x87ec4` = `SetSwitchEnd(id,1) @0x92f7c`, which writes the 2-bit field
  // UNCONDITIONALLY (a re-reached ending re-latches 2 -> 1; `isNew` below is only the port's
  // "was locked" report — the old shared setSwitchEndOn bailed on an unlocked field, RoP1's rule),
  // stamps the all-clear byte for id 36 and, when all 40 fields are non-zero, sets mission 22
  // (vector-verified, tests/fixtures/rop4-parity-saves/common-vectors.json).
  this.setMissionSwitch4(common4.ROP4_MISSION_ENDING_SEEN, 1);
  this.skipping = false; // StopSkip @0x87eb8
  const previous = getSwitchEnd(this.profile, endingId, this.endingLayout);
  const wasLocked = previous === 0;
  const endSet = common4.setSwitchEnd4(this.profile.endings, this.game.missionBytes4, endingId, 1, { inGame: this.inGame4 !== false });
  // Preserve the phone's unlock side effects, including id 36 and mission 22.
  if (previous === 2 && applyRoP4Patch(this.patchPolicy, 'ROP4-B36', 'vm.repeatEnding', { endingId })) {
    common4.set2Bit4(this.profile.endings, endingId, 2);
  }
  for (const [kind, ident] of endSet.popups) {
    if (!Array.isArray(this.collectPopups4)) this.collectPopups4 = [];
    this.collectPopups4.push({ kind, id: ident });
  }
  const isNew = wasLocked;
  // [p4-H10] V2-D1/V2-A2: `SetSwitchEnd @0x92fbc-@0x92fc4` — id 36
  // (0x24) unlocks ALSO stamp `gd+0x192E := 1` (`moveq r3,#0x1900 +
  // addeq #0x2e; strbeq #1,[gd,r3]`, iff value==1 AND id==0x24). The
  // KGame byte now rides the `kgame4` checkpoint lane (FS_SaveSGameData
  // @0x8ef00 save / FS_LoadKGameData @0x8f820 load), so an id-36 unlock
  // survives Continue the way the phone keeps it.
  if (endingId === 36) g.kgame4.allClear192E = 1;
  this.effects.push({ type: 'ending', mapId: this.mapId, endingId, unlocked: true, isNew });
  if (isNew) this.effects.push({ type: 'profileSave', mapId: this.mapId, endings: [...this.profile.endings] });
  this.effects.push({ type: 'quicksavePrompt', mapId: this.mapId, endingId });
  if (this.hostQuickSave4 === true) {
    // [rop4-parity-saves] `[_cVar+0x10] := 2 @0x87edc` + `ChangeFrame(2,0xd) @0x87ee4` (the tail of
    // the op111 body): QuickSave mode 2 writes the Common + KGame records, THEN the script resumes.
    this.quickSave4 = { mode: 2, via: 'op111', endingId };
    this.wait = 'quicksave';
    return 0;
  }
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp112({ entry, ins, operands, diag, op, g }) {
  // SetSwitch number 0x70 (case @0x8b4c8, width 3: `mov r2,r5;
  // mov r0,r4; mov r1,r6; bl SetSwitch @0x87b00`, then `mov r5,#1`
  // CONTINUE — TickMovie is never consulted, and case 112 -> DEFAULT
  // @0x86d30 (pinned) would release anyway). The fetch tier @0x87cf8
  // reads 3 bytes; the second dispatch @0x87b58 routes number 0x70 to
  // the worker @0x87d48 (pinned): id = `UM_ByteToInt16(token0,token1)
  // @0xd2818`; s16 -1 skips the write (`cmn r1,#1; beq @0x87d30` —
  // zero corpus sites); else `SetBitSwitch(gd+0x5d, id, u8(s8(token2)))
  // @0x90434`, whose guard drops id > 0x513 (`bxgt lr`; corpus
  // 16..1229, so the drop arm is native-only) and whose bit rule is
  // exactly `bit := (value == 1)` (`cmp r3,#1 @0x8ff3c` in @0x8ff2c =
  // the shared setSwitchEvent shape). Read back by cond 3
  // (`OnCondDefaultSw @0x88d4c` over the same gd+0x5d cells, and past
  // them: see switchEventBit4).
  let id = s16(operands[0], operands[1]);
  const value = u8(operands[2]);
  // Room 69 borrowed room 38's F0 marker. C0 tests its own visit bit.
  if (this.mapId === 69 && entry.id === 0 && id === 538 && value === 1 &&
      applyRoP4Patch(this.patchPolicy, 'ROP4-B37', 'vm.roomEvent', { mapId: 69, from: id, to: 646 })) {
    id = 646;
  }
  // F11 in room 98 reused the door in room 24, including its switch.
  if (this.mapId === 98 && entry.id === 11 && id === 92 && value === 1 &&
      applyRoP4Patch(this.patchPolicy, 'ROP4-B38', 'vm.roomEvent', { mapId: 98, from: id, to: 819 })) {
    id = 819;
  }
  if (id === -1) {
    this.effects.push({
      type: 'eventSwitch', mapId: this.mapId, opcode: op, operands,
      id, value, wrote: false, via: 'SetSwitch70',
    });
    return 1;
  }
  if (id < 0) {
    this.halt({
      message: `Game(rop4): op112 event id ${id} is negative (native floor-maps, unmodelled) at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 1;
  }
  if (id > ROP4_EVENT_SWITCH_GUARD) {
    this.halt({
      message: `Game(rop4): op112 event id ${id} above the native <= 0x513 writer guard (@0x90434) at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 1;
  }
  setSwitchEvent(g, id, value);
  this.effects.push({
    type: 'eventSwitch', mapId: this.mapId, opcode: op, operands,
    id, value, wrote: true, via: 'SetSwitch70',
  });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp113({ operands, op, g }) {
  // Lone save-flag store (case @0x8b494, width 1:
  // `GetFuncByteToken(1) @0x874a4`, `gd+0x187E := u8(token0)` via
  // `mov r3,#0x1840 + add #0x3e @0x8b4ac-b4`, `mov r5,#0`
  // unconditional yield; TickMovie case 113 -> DEFAULT @0x86d30).
  // READER SWEEP (struct-level): all 83 `mov *,#0x1840` sites
  // classified — the only `add #0x3e` users are this writer, the
  // `FS_LoadDGameData @0x8da8c/@0x8da9c` round-trip and the `@0xb43c8`
  // constant use (mla, never dereferenced); the `@0xcb464/@0xcb470`
  // reads touch neighbours 0x187C/0x187D only. No cond, no TickMovie
  // arm, no op reads gd+0x187E back. Banked STATE anyway (persistent
  // gd byte with an exact save round-trip — the op119-situB
  // precedent): `saveByte4`, u8, default 0. Corpus: 295 sites.
  const flag = u8(operands[0]);
  g.saveByte4 = flag;
  this.effects.push({
    type: 'saveByte', mapId: this.mapId, opcode: op, operands,
    value: flag, via: 'op113',
  });
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp114({ entry, ins, operands, diag, op, g }) {
  // Keyword write + popup (`SetSwitch` number 0x72 via the
  // shared trampoline case @0x8b3fc, width 3 — same prologue/
  // epilogue as op110: `mov r1,r6; bl SetSwitch @0x87b00`, then
  // token0 != 0 -> native DEFAULT `@0x8b000`, else `mov r5,#0`).
  // Tier-1 slot 4 (`@0x87cf8`: fetch 3, `@0x87b58`) -> tier-2 slot
  // 74 (`@0x87c90`) -> worker `@0x87d7c`: id = u8(token1), value =
  // u8(token2); `cur = s8(GetSwitchKeyword(gd+0x10b, id) @0x90474)`;
  // cur > 0 -> return (no write, no tail); cur == value -> return;
  // else `SetSwitchKeyword @0x90494` (guard id > 199: `bxhi lr`
  // silent drop — corpus max is 199, zero guard sites, so the port
  // halts above it exactly like op110's `<= 8` guard); then iff
  // token0 == 1 AND token2 == 1: `StopSkip @0x7e72c` + `@0x95d6c`
  // (the op48 popup tail with r1 = 2: appends (2, id) to the get-list
  // and raises the popup flags — effect-class, no script reader).
  // Read back by cond 7 (`keywordSwitchEq @0x8bcdc` over the same
  // gd+0x10b bank): banked STATE in keywordBytes4. Routed through the
  // inventory model (`applyKeywordOp4` in `./inventory4.js`, the one
  // owner of the keyword bank); the effect shape is pinned. Corpus: 267
  // sites, byte2 ALWAYS 1, byte0 == 1 on 232/267 (all of which are
  // [1,*,1] and fire the popup tail when the write lands).
  // Park contract (checked, the op48 twin): flag == 1 + popup fired
  // -> `ldrb r5,[skip]` (cleared by StopSkip) + TickMovie-114
  // `@0x871ec` polling the `@0x7e904` UI-dismiss cell = the
  // host-dismissed `itemPopup` wait (skip releases via MovieSkip-114
  // `@0x86970 -> @0x86a30`, exactly like MovieSkip-48). No popup
  // (flag == 0, or an early-return skip) -> unconditional one-frame
  // `yield` (flag == 0 takes the case `mov r5,#0`; early-return flag
  // == 1 takes DEFAULT + the UI poll, which releases immediately
  // in-port: no popup of ours can be un-dismissed while we run).
  // The DEFAULT `@0x8b000` `[ev+#0x790] := 0` clear is
  // presentation-side (sole reader `@0x8a9f0` gates draw code — no
  // cond/TickMovie/switch reader): recorded, banked nothing (the
  // op20-DEFAULT precedent).
  const flag = u8(operands[0]);
  const id = u8(operands[1]);
  const value = u8(operands[2]);
  if (id > ROP4_KEYWORD_SWITCH_GUARD) {
    this.halt({
      message: `Game(rop4): op114 keyword id ${id} above the native <= 199 writer guard (@0x90494) at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 1;
  }
  if (value > 3) {
    this.halt({
      message: `Game(rop4): op114 value ${value} outside the 2-bit field 0..3 at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 1;
  }
  const before = keywordField4(g, id);
  const { wrote, popupFired } = applyKeywordOp4(g, flag, id, value);
  this.effects.push({
    type: 'keywordSwitch', mapId: this.mapId, opcode: op, operands,
    id, value, before, wrote, popupFired, via: 'SetSwitch72',
  });
  if (popupFired) { // StopSkip @0x87e84-class tail + SetCollectPopup(2, id) @0x87e98: a free-running card (see op48)
    this.queueCollect4(2, id);
    this.skipping = false;
    this.wait = 'yield'; // TickMovie-114 @0x871ec releases on its first tick (IsEvtPopup @0x7e904 is false)
    return 0;
  }
  // [p4-vm] shared trampoline @0x8b3fc-0x8b41c: `ldrb r3,[+0xd6]; cmp
  // r3,#0; bne @0x8b000 (skip-flag yield); mov r5,#0 @0x8b418` — token0 ==
  // 0 is an UNCONDITIONAL yield even while skipping (Unicorn ret1 == 0
  // for [0,*,*]; the old port continued under skip for every flag).
  if (flag !== 0 && this.skipping) return 1;
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp115({ operands, op }) {
  // SetSwitch number 0x73 -> tier-1 @0x87d04 (case @0x8b4e0,
  // width 1: `mov r1,#0x73; bl SetSwitch @0x87b00`, 1 token byte) ->
  // tier-2 slot 75 @0x87c94 -> worker @0x87df8: id = u8 operand,
  // tail `GameData::SetMissionSwitch @0x92a48(id, 1)`. Ids above 23
  // take the `@0x92b00` pop-return (native silent drop, replicated as
  // wrote:false; corpus max is 18: zero guard sites). Skip-flag yield
  // (`ldrb r5,[ev+#0x7c5]`); TickMovie case 115 -> DEFAULT @0x86d30.
  // Reader sweep §3: mission-UI/GameData-internal only — an effect,
  // banked no pixel. scene:23:F1 = [10].
  const id = u8(operands[0]);
  const wrote = id <= ROP4_MISSION_SWITCH_GUARD;
  this.setMissionSwitch4(id, 1); // the Common mission bank (@0x92a48; ids > 23 drop inside)
  this.effects.push({
    type: 'missionSwitch', mapId: this.mapId, opcode: op, operands,
    id, value: 1, wrote, via: 'SetMissionSwitch',
  });
  if (this.skipping) return 1;
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp116({ entry, ins, operands, diag, op, g }) {
  // SetSwitch number 0x74 -> `GameData::SetParamValue @0x92ef8`
  // (case @0x8b770, width 2: the @0x87b50 tier fetch, tier-2 slot
  // 0x4c `@0x87c98` -> worker `@0x87e14`: `ldrsb r2=[t1], ldrsb
  // r1=[t0]`, tail `b @0x92ef8(gd, s8(t0), s8(t1))`, then `mov r5,#0`
  // unconditional yield; TickMovie case 116 -> DEFAULT @0x86d30
  // (pinned: table slot @0x86ccc branches to @0x86d30): exact
  // one-frame `yield`, even while skipping (no StopSkip on the path
  // — the op120 precedent on the same case).
  // `SetParamValue(gd, id, delta)`: `cell[id] += delta` over the
  // g90+0x2fa s8 bank (`cmn r4,#0xa` / `mvnlt r2,#9` low clamp to
  // -10 on the true sum; else the u8-modulo store with a `movgt
  // r2,#0xa` high clamp to 10), then iff s8(cell 0) > 9 tails to
  // `SetMissionSwitch(12, 1) @0x92a48` (mission-UI only — an effect,
  // the op115 precedent, banked nothing). Read back by cond 8
  // (`checkParamValue @0x8bd18` -> `CheckParamValue @0x909a4` over
  // the same g90+0x2fa cells): banked STATE in paramBytes4.
  // Negative ids floor-map natively (unmodelled): halt; ids past
  // the 15-cell extent touch unaudited struct: halt. Corpus: 75
  // sites, ids {1,3,6,7,8,9}, deltas +1 (70) and scene-91 id-1
  // {+4,-1,-2,+1,+2} — zero guard sites either way.
  const id = s8(operands[0]);
  const delta = s8(operands[1]);
  if (id < 0 || id >= ROP4_PARAM_CELL_COUNT) {
    this.halt({
      message: `Game(rop4): op116 param id ${id} outside the audited 0..${ROP4_PARAM_CELL_COUNT - 1} cell extent (SetParamValue @0x92ef8 floor-maps/past-extent unmodelled) at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 0;
  }
  const before = getParamValue4(g, id);
  let stored;
  if (before + delta < -10) {
    stored = -10;
  } else {
    const wrapped = (before + delta) & 0xff;
    stored = wrapped >= 0x80 ? wrapped - 256 : wrapped;
    if (stored > 10) stored = 10;
  }
  setParamValue4(g, id, stored);
  this.effects.push({
    type: 'paramAdd', mapId: this.mapId, opcode: op, operands,
    id, delta, before, after: stored, via: 'SetParamValue',
  });
  if (getParamValue4(g, 0) > 9) {
    this.setMissionSwitch4(12, 1); // SetMissionSwitch(12,1) @0x92f70 over the Common bank
    this.effects.push({
      type: 'missionSwitch', mapId: this.mapId, opcode: op, operands,
      id: 12, value: 1, wrote: true, via: 'SetParamValueTail',
    });
  }
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp117({ entry, ins, operands, diag, op, g }) {
  // SetSwitch number 0x75 -> worker @0x87d10 (case @0x8b3fc,
  // width 2: the @0x87b50 tier fetch, tier-2 slot 0x4d `@0x87c9c`).
  // Operands [t0, t1]: `cur = s8(GetSwitchProfile(gd+0x2ce, s8(t1))
  // @0x908d0)`; cur > 0 -> return (no write, no popup — the `ble
  // @0x87d2c` falls through to the write path iff cur <= 0). Else
  // `SetSwitchProfile @0x90984(gd, s8(t1), 1)` (guard u8 id > 0x59:
  // `bxgt lr` silent drop — corpus t1 max is 79: zero guard sites,
  // port halts above it like op110's `<= 8` guard; negative s8 ids
  // floor-map natively: halt), then iff u8(t0) == 1: `StopSkip
  // @0x7e72c` + `SetCollectPopup @0x95d6c(obj, kind 1, u8(t1))` (the
  // op110/op114 popup-tail shape with kind 1: appends (1, id) to the
  // get-list and raises the popup flags — effect-class, no script
  // reader). Case epilogue: t0 != 0 -> native DEFAULT @0x8b000
  // (yields the skip flag — continue while skipping; the op114
  // precedent collapses the DEFAULT path, banked nothing); t0 == 0
  // -> `mov r5,#0` one-frame yield (zero corpus sites). TickMovie
  // case 117 -> @0x870f0 (pinned: table slot @0x86cd0 branches
  // there, shared with 110/114): t0 != 1 -> DEFAULT @0x86d30
  // release; t0 == 1 -> @0x871ec UI-dismiss poll = the
  // host-dismissed `itemPopup` wait (skip releases via MovieSkip-117
  // @0x86970 -> @0x86a30, exactly like MovieSkip-114/48). Corpus: 80
  // sites, t0 ALWAYS 1, t1 0..79 (every site parks on its first
  // visit per id, yields on repeat visits once the field reads 1).
  // Read back in-VM by op117's own test (plus UI-only readers:
  // GetCountEnableProfile @0x908f0 via CharMenu/CollectDetail/
  // ProfileBase, and the CollectDetail/ProfileBase toggles): banked
  // STATE in profileBytes4 (the keywordBytes4 precedent — the park
  // decision depends on the field, so the op108 "no reader"
  // reasoning does NOT apply).
  const flag = u8(operands[0]);
  const id = s8(operands[1]);
  if (id < 0 || id > ROP4_PROFILE_SWITCH_GUARD) {
    this.halt({
      message: `Game(rop4): op117 profile id ${id} outside the audited 0..${ROP4_PROFILE_SWITCH_GUARD} writer guard (SetSwitchProfile @0x90984 floor-maps/drops unmodelled) at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 0;
  }
  const before = getSwitchProfile4(g, id);
  let wrote = false;
  if (before <= 0) {
    setSwitchProfile4(g, id, 1);
    wrote = true;
  }
  const popupFired = wrote && flag === 1;
  this.effects.push({
    type: 'profileSwitch', mapId: this.mapId, opcode: op, operands,
    id, value: 1, before, wrote, popupFired, via: 'SetSwitch75',
  });
  if (popupFired) { // SetCollectPopup(1, id) @0x87f40: a free-running card (see op48)
    this.queueCollect4(1, id);
    this.skipping = false;
    this.wait = 'yield'; // TickMovie-117 @0x871ec releases on its first tick
    return 0;
  }
  if (flag !== 0 && this.skipping) return 1; // SetSwitch75 only yields skip when flag !== 0
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp118({ entry, ins, operands, diag, op, g }) {
  // SetSwitch number 0x76 -> worker @0x87ee8 (case @0x8b4c8,
  // width 3: tier-1 @0x87cf8 fetch, tier-2 slot 0x4e @0x87ca0).
  // Operands [t0, t1, t2]: index = u8(t1) + (u8(t0)<<2)
  // (`add r1,r1,r0,lsl #2 @0x87efc`), value = s8(t2), tail
  // `GameData::SetSelectSwitch @0x90a04` -> `Set2BitSwitch @0x8fea8`.
  // Guard idx >= 0x190 is a native silent drop (`bxhs lr @0x90a10`,
  // replicated as wrote:false like commitSelect4's latched:false;
  // corpus max index is 221: zero guard sites). Values above 3 would
  // spill past the native field (`orr @0x8feec` unmasked): halt,
  // exactly like op110 (corpus t2 is {0,1}). Read back by cond 10
  // (`selectSwitchEq @0x8bd78` over the same bank): banked STATE in
  // selectBytes4. Epilogue `mov r5,#1 @0x8b4d8` CONTINUE: no wait.
  const index = (u8(operands[1]) + (u8(operands[0]) << 2)) | 0;
  const value = u8(operands[2]);
  if (value > 3) {
    this.halt({
      message: `Game(rop4): op118 value ${value} outside the 2-bit field 0..3 at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 1;
  }
  let wrote = false;
  if (index < ROP4_SELECT_SWITCH_GUARD) {
    setSwitchSelect4(g, index, value);
    wrote = true;
  }
  this.effects.push({
    type: 'selectWrite', mapId: this.mapId, opcode: op, operands,
    index, value, wrote, via: 'SetSwitch76',
  });
  return 1;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp120({ entry, ins, operands, diag, op, g }) {
  // SetSwitch number 0x78 -> @0x87cac (case @0x8b770,
  // width 4, NO tier-2: the arm reads 4 bytes and tails straight to
  // `GameData::SetTimeLineData @0x90fa4` (+ its `SetTimeLineSelect
  // @0x90f8c` tail). [p4-vm] CORRECTED against the Unicorn vectors: the
  // arm decodes row = s8(d6) / col = s8(d7) (`ldrb r6,[+0xd6]; ldrb
  // r5,[+0xd7]` @0x87cc4-c8) and the VALUE = `UM_ByteToInt16(&d6, 2)`
  // @0x87cd0 = the s16 of token bytes 2..3 (d8,d9 — NOT bytes 0..1, and
  // they are not dead). `SetTimeLineData @0x90fa4` stores that s16 at
  // `gd + ((5*col + row + 0xB5C) << 1)` = the op40-cleared block
  // (gd+0x16B8, 165 s16 cells, cell = 5*col + row, no bounds guard), and
  // `SetTimeLineSelect @0x90f8c` stores token0 (`row` here = the sheet
  // COLUMN, 0..4, the +1 term, gd+0x187C) and token1 (`col` here = the
  // sheet ROW, 3..32, the x5 term, gd+0x187D) (`strb @0x90f9c/@0x90f98`).
  // NAMING: `row` / `col` here (and in the `timelineData` effect, pinned
  // by tests/rop4-lastmile.test.js) are this arm's historical labels;
  // `timelineSel4` keeps the raw DGame byte order [gd+0x187c, gd+0x187d]
  // and the frame-facing reader collect4.getTimeLineSelect maps it to
  // `{ row: [1], col: [0] }`. `mov r5,#0`
  // UNCONDITIONAL yield (no StopSkip on the path — yields even while
  // skipping); TickMovie case 120 -> DEFAULT @0x86d30: exact one-frame
  // `yield`. The block is save-persisted (DGame +0x140A), so the cell
  // lands in the passChar4 lane. Corpus: 260 unique sites, row {0..4},
  // col {3..32}: every cell is in range; out-of-range cells would write
  // the neighbouring bank natively (unmodelled -> halt, fail closed).
  const row = s8(operands[0]);
  const col = s8(operands[1]);
  const value = s16(operands[2], operands[3]);
  const cell = col * 5 + row;
  if (cell < 0 || cell >= ROP4_PASSCHAR_CELL_COUNT) {
    this.halt({
      message: `Game(rop4): op120 timeline cell ${cell} (row ${row}, col ${col}) outside the 165-cell block gd+0x16B8 (native writes the neighbouring bank, unmodelled) at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
      ...diag,
    });
    return 0;
  }
  g.passChar4[cell] = value;
  g.timelineSel4 = [row & 0xff, col & 0xff]; // SetTimeLineSelect: [gd+0x187c] := token0 @0x90f9c, [gd+0x187d] := token1 @0x90f98 (raw DGame order)
  this.effects.push({
    type: 'timelineData', mapId: this.mapId, opcode: op, operands,
    row, col, value, index: cell + 0xB5C, via: 'SetTimeLineData',
  });
  this.wait = 'yield';
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOp119({ operands, op, g }) {
  // `GameData::SetSwitchSitu @0x93620` via case `@0x8b12c`
  // (width 2: `[id u8, flag u8]`; `ldrb id=[+0xD6]`, `ldrsb
  // flag=[+0xD7]`, `bl @0x93620`). Guard `(u8(id)<<16) <= 0x3b0000`
  // (`@0x9362c`), i.e. id <= 59, else return with NO write
  // (replicated as wrote:false, never silent). Then
  // `@0x8ff2c(gd+0x36e, id, u8(flag))` (LSB-first bit bank;
  // u8(flag)==1 -> OR set, else BIC clear — the SAME gd+0x36e bank
  // cond 11 `situSwitchEq @0x8bdb0` reads via `GetSwitchSitu @0x90a88`:
  // a cond reader EXISTS, so this is banked situ STATE, not an
  // effect-only "costume" write). Second arm `@0x93578`
  // (`SetEachSituSwitch`: sel = s16 host byte `@0xa70d8`, guard sel <=
  // 0xb3 `@0x93580`, else no second write) stores the same flag at
  // `@0x8ff2c(gd+0x376, sel)` — banked as situBBytes4. The `@0x93e1c`
  // GameFrame tail updates the current HUD even without a map change.
  // `mov r5,#0` unconditional yield; TickMovie-119 is out of range
  // (> 0x75) so DEFAULT `@0x86d30` releases next frame: exact
  // one-frame `yield`. Corpus: 166 sites, ids {0..12,30,32..42,46,47}
  // (max 47 — every site passes the guard), flag {0:121, 1:45}.
  const charId = u8(operands[0]);
  const set = u8(operands[1]) === 1;
  if (charId > 59) {
    this.effects.push({
      type: 'situSwitch', mapId: this.mapId, opcode: op, operands,
      charId, set, wrote: false, via: 'SetSwitchSitu',
    });
    this.wait = 'yield';
    return 0;
  }
  setSwitchSitu4(g, charId, set ? 1 : 0); // @0x8ff2c(gd+0x36e) LSB-first
  const sel = g.situSelect4 & 0xff;
  let selWrote = false;
  if (sel <= 0xb3) {
    setSwitchSituB4(g, sel, set ? 1 : 0); // @0x93578/@0x8ff2c(gd+0x376)
    g.situDrawOn4 = set ? 1 : 0; // SetEachSituSwitch @0x935c8 -> SetSituDraw @0x93e1c
    selWrote = true;
  }
  this.effects.push({
    type: 'situSwitch', mapId: this.mapId, opcode: op, operands,
    charId, set, sel, wrote: true, selWrote, via: 'SetSwitchSitu',
  });
  this.wait = 'yield'; // mov r5,#0 + TickMovie-119 DEFAULT @0x86d30
  return 0;
}

/** @this {any} @param {any} ctx @returns {any} */ function execOpDefault({ entry, ins, diag, op }) {
  // [rop4-parity-vm] EventMgr::onFunction DEFAULT arm @0x8b000 (`cmp r6,#0x78 @0x8ae08`
  // + `addls pc,pc,r6,lsl #2 @0x8ae0c` + `b 0x8b000 @0x8ae10`): the opcode is the
  // sign-extended script byte (Interpreter::doScript @0xa01b0 `lsl r8,r0,#24` ...
  // `asr r1,r8,#24`), so bytes 0x79..0xfe all miss the table. The arm reads NO
  // token and calls nothing: `ldrb r5,[evmgr+#0x7c5]` (@0x8b000) = the skip flag is
  // the return value (one-frame yield, or continue while skipping); the latch
  // `strh r1,[evmgr+#0xc8]` (@0x8ade8) still holds the byte, which TickMovie
  // (@0x86af0 `cmp r3,#0x75` + `addls`, miss -> @0x86d30) releases next frame.
  // Byte 0xff never reaches onFunction: doScript @0xa01b4 `cmp r8,#0xff000000`
  // takes the Interpreter string-message arm (@0xa01c0) instead — not an op.
  if (op > 120 && op < 255) {
    if (this.skipping) return 1;
    this.wait = 'yield';
    return 0;
  }
  const route = op >= 0 && op < ROP4_FUNCTION_ROUTES.length ? ROP4_FUNCTION_ROUTES[op] : null;
  const addr = route ? ` (native case @0x${route.addr.toString(16)})` : '';
  this.halt({
    message: `Game(rop4): unsupported function opcode ${op}${addr} at map ${this.mapId} chunk ${entry.id} offset ${ins.offset}`,
    ...diag,
  });
  return 0;
}

const OPCODE_HANDLERS = Object.freeze(Object.assign(Object.create(null), {
  0: execOp0_2_4_5,
  2: execOp0_2_4_5,
  4: execOp0_2_4_5,
  5: execOp0_2_4_5,
  1: execOp1_3,
  3: execOp1_3,
  9: execOp9_10,
  10: execOp9_10,
  11: execOp11_12,
  12: execOp11_12,
  6: execOp6,
  7: execOp7,
  14: execOp14,
  13: execOp13,
  15: execOp15,
  16: execOp16,
  17: execOp17,
  65: execOp65,
  18: execOp18,
  19: execOp19,
  20: execOp20,
  21: execOp21,
  22: execOp22,
  23: execOp23,
  24: execOp24,
  25: execOp25,
  26: execOp26,
  27: execOp27,
  33: execOp33,
  34: execOp34,
  35: execOp35,
  36: execOp36,
  37: execOp37,
  38: execOp38,
  39: execOp39,
  40: execOp40,
  41: execOp41,
  42: execOp42,
  43: execOp43,
  44: execOp44,
  45: execOp45,
  46: execOp46,
  47: execOp47,
  48: execOp48,
  49: execOp49,
  50: execOp50,
  51: execOp51,
  52: execOp52,
  53: execOp53,
  54: execOp54,
  28: execOp28,
  29: execOp29,
  55: execOp55_56_57,
  56: execOp55_56_57,
  57: execOp55_56_57,
  58: execOp58,
  59: execOp59,
  60: execOp60,
  61: execOp61_71,
  71: execOp61_71,
  63: execOp63,
  64: execOp64,
  66: execOp66,
  67: execOp67,
  68: execOp68,
  69: execOp69,
  72: execOp72,
  73: execOp73,
  74: execOp74,
  75: execOp75,
  76: execOp76,
  77: execOp77,
  78: execOp78,
  79: execOp79,
  80: execOp80,
  81: execOp81,
  82: execOp82,
  88: execOp88,
  89: execOp89,
  90: execOp90,
  108: execOp108,
  109: execOp109,
  91: execOp91,
  92: execOp92,
  93: execOp93,
  94: execOp94,
  95: execOp95,
  97: execOp97,
  101: execOp101,
  102: execOp102,
  103: execOp103,
  104: execOp104_105_106_107,
  105: execOp104_105_106_107,
  106: execOp104_105_106_107,
  107: execOp104_105_106_107,
  110: execOp110,
  111: execOp111,
  112: execOp112,
  113: execOp113,
  114: execOp114,
  115: execOp115,
  116: execOp116,
  117: execOp117,
  118: execOp118,
  120: execOp120,
  119: execOp119,
}));
