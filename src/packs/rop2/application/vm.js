// @ts-check
/* GAME-PACK 2 (RoP2) VM interpreter — pack-scoped, reuses the shared engine.
 *
 * `RoP2GameSession extends GameSession`: it keeps every pack-neutral mechanic
 * (the FIFO pump, the tick/wait machine, camera/cursor/focus/animation, the
 * dialogue/popup/select host APIs, map release/entry, the deferred map, the
 * status latch, inventory, the persistent profile) and replaces ONLY the two
 * places RoP2 diverges from RoP1:
 *
 *   1. the condition stream — `evaluateAndQueue` parses with the RoP2 `ff`
 *      func-ref/skip + signed-branch model (`cond.js`) and `evaluateCondition`
 *      implements the reindexed 16 predicate codes (operand widths from the
 *      corrected `CONDITION_WIDTHS_ROP2`);
 *   2. the function stream — `execute` is the 78-opcode `EventMgr_onFunctions
 *      @0x3e9c0` route table. RoP2 renumbered the space, so each op is bound to
 *      its native callee (`dispatch-bodies.txt`); where that callee matches a
 *      RoP1 handler the shared body/behaviour is reused, the divergent ops are
 *      implemented from the RoP2 disasm with the function address cited.
 *
 * The class is honest about phase scope (`.analysis/rop2/PORT_PLAN.md` §5): the
 * opening DRAIN and first-room investigation run faithfully through the VM (the
 * two things this phase proves); the rest of the table is COMPLETE (every one of
 * the 78 opcodes is routed; bytes outside 0..77 take the native default arm —
 * a zero-width one-frame yield, or the `ff xx yy` skip marker) but its
 * per-op wait/visual nuance for text, camera, effect, sprite and minigame ops
 * is refined in the rendering/content phases (P2/P3/P4). The dialogue/popup/
 * select/minigame/gameover waits block on a host response; op21 is NOT one of
 * them (it is a park-and-dispatch of a condition chunk, resumed by `postDrain`,
 * not by the player).
 *
 * Browser-safe: no DOM/Audio/Buffer/process/fs. Composes the pure pack-neutral
 * `createEventVmCore()` (`src/platform/event-vm/vm-core.js`) directly.
 */
import { createEventVmCore } from '../../../platform/event-vm/vm-core.js';
import { applyRoP2Patch } from '../domain/patches/policy.js';
import { createPack2NativeRandom } from '../domain/native-random.js';
import { ROP2_GEOMETRY } from '../domain/opcode.js';
import { parseRoP2ConditionChunk } from '../domain/cond.js';
import { decodeRoP2FunctionBytes, ROP2_SCRIPT_MARKER } from '../domain/scenario.js';
import { hexToBytes, VIEWPORT, MAX_AUTO_STEPS } from '../../../platform/classic/opening.js';
import { createProfile, exportProfile as exportBaseProfile, canStartNewCycle, PROFILE_VERSION, getSwitchEnd } from '../../../platform/classic/profile.js';
import {
  getSwitchChar, setSwitchChar,
  getSwitchEvent, setSwitchEvent,
  getSwitchKeyword, setSwitchKeyword,
  setSwitchQuest,
  setEdgeMap, edgeEventFor, initUseData,
  setUseItemSlot, setUseChar, setSwitchMiniMap,
  createGameState, snapshotState, STATE_VERSION, INVENTORY_MAX_SLOTS,
} from '../../../platform/classic/state.js';
import { minimapAddress } from '../../../platform/classic/minimap.js';
import {
  mapNpcSwitchSlot, NPC_ROWS_PER_MAP, RUN_SAVE_NOT_PERSISTED,
} from '../domain/saves.js';
import {
  extendRoP2State,
  getSwitchSelect, setSwitchSelect,
  getSwitchSitu, setSwitchSitu,
  getSwitchProfile, setSwitchProfile,
  getSwitchPassChar, setSwitchPassChar,
  getSwitchListUpChar, setSwitchListUpChar,
  getSwitchDoor, setSwitchDoor, mapDoorSwitchBase, doorIndexMod100,
  setEachMapSitu,
  CHAR_ROSTER_IDS, DOOR_BANK_CAPACITY as DOOR_SWITCH_BITS,
  ROP2_ITEM_SLOT_COUNT,
  createRoP2CameraFx as createCameraFx, MAP_SHAKE_PATTERN_ROP2,
  getSwitchNpcRow, setSwitchNpcRow, npcSwitchBank, NPC_SWITCH_BYTES,
  nativeGetSwitch1, nativeGetSwitch2,
  SELECT_BANK_CAPACITY, SITU_BANK_CAPACITY,
} from '../domain/state.js';
// Scripted camera / cursor moves (ops 1-8, procCamera states 1/2/10-13/17,
// Cursor_procCursor) — the pure native mirrors, verified against the
// emulated guest (tests/rop2-parity-camera-moves.test.js).
import {
  createCursorBlock, procCameraMove, cursorProcCursor, cursorIsMoving,
  mapSetEvtDirectCamera, mapSetEvtSmoothCamera, mapSetZoomIn, mapSetZoomOut,
  mapSetFlashLight, mapSetFlashLightZoom, cursorMoveDirectX, cursorMoveDirectY,
  cursorSetNextMove, cursorMoveCenter, mapMoveCameraX, mapMoveCameraY,
} from '../domain/camera.js';
import { rop2MapViewRect } from '../domain/cursor.js';
// FROZEN contracts (read-only imports, other jobs own these files):
// the minigame host contract (field names / SUC-FAIL tables / art records)
// and the one select-box row-geometry + countdown-value table. Never re-type
// their numbers; `rop2SelectTimerValue` is the native display/expiry rule.
import {
  OUTCOME as ROP2_MG_OUTCOMES, exitSwitch,
  bgRecord as mgBgRecord, imbRecord as mgImbRecord, roomBackRecord as mgRoomBackRecord,
} from '../domain/minigames/contract.js';
import { ROP2_SELECT, rop2SelectTimerValue } from '../domain/select-rules.js';
import { resolveEffectDrawnFrame, resolveEffectStoredFrame, rop2Change255Alpha } from '../domain/effect-math.js';
import { createRoP2Sky, loadRoP2Sky, freeRoP2Sky, stepRoP2Sky, rop2SkyBusy, rop2SkyHoldByte, rop2SkyIgnoresHash } from '../domain/sky.js';
// Pack-owned option RAM policy (the OptMenu leaf model + its codec live in
// ./options.js + ./saves.js; this session only OWNS the live bytes). Imported
// for construction/validation only — never re-typed here.
import { OPTION_DEFAULTS, createRoP2Options } from '../domain/options.js';

/** @param {any} v @returns {any} */
const toSigned8 = /** @param {any} v @returns {any} */ (v) => (v > 127 ? v - 256 : v);
/** @param {any} lo @param {any} hi @returns {any} */
const toSigned16 = /** @param {any} lo @param {any} hi @returns {any} */ (lo, hi) => {
  const u = (lo & 0xff) | ((hi & 0xff) << 8);
  return u > 32767 ? u - 65536 : u;
};
/**
 * __aeabi_idiv: signed truncation-toward-zero. A zero divisor returns 0 by
 * PORT CONVENTION — no corpus site divides by zero (op54 n ∈ {2,5,10,20},
 * op57 b ∈ {5,10,20,30}, op59 d ∈ {1,2,5,10,20,30,50}, scanned), so the
 * native zero-divisor result is unobserved; and the frozen packs23-opcodes
 * census drives every opcode with ZERO-FILLED operands and forbids any throw
 * outside the `unsupported function opcode` halt. All three use sites are
 * counter-bounded, so step 0 always terminates.
 */
/** @param {any} a @param {any} b @returns {any} */
function nativeIdiv(a, b) {
  if (b === 0) return 0;
  return Math.trunc(a / b);
}
/* UM_ByteToInt32(ptr, 1) @0x75da0: u8[1] | u8[2]<<8 | u8[3]<<16 | s8[4]<<24. */
/** @param {any} operands @returns {any} */
function operandWord32(operands) {
  return (operands[1] | (operands[2] << 8) | (operands[3] << 16) | (toSigned8(operands[4]) << 24)) >>> 0;
}

/* TRIGGER_ENTRY: the native -1 printDir byte (@0x3f950 `strb r0,[r2]` = 0xFF). */
const ROP2_TRIGGER_ENTRY = 255;

/* D8 (`.analysis/rop2/save-seam-faithful.md`): the 32 transient containers the
 *  508-byte native record persists NONE of (`RUN_SAVE_NOT_PERSISTED`, cited
 *  field-by-field to `GameData_SaveGame @0x41750`). A checkpoint must not bake
 *  them (a mid-shake save would resume mid-shake); the loader frame + entry
 *  chunk REBUILD them from the restored banks, exactly like
 *  `GameFrame_changeLoadRes @0x44c2c` + `Map_loadMap @0x60fe4/0x61050`.
 *  `npcSwitches` is on that list too: what persists natively is the RAW
 *  `_switchNPC` bank (`memcpy record+0x90,0xfb @0x418b4`), so the envelope
 *  carries `npcBytes` — and since round 2 that raw bank IS the live store
 *  (the entry replay `_applyLoaderReplays` reads it the way
 *  `GameData_setNpcObjectIdx @0x41d30` does; the container stays empty). */
const RUN_SAVE_TRANSIENT_FIELDS = new Set(RUN_SAVE_NOT_PERSISTED.map(/** @param {any} e @returns {any} */ (e) => e.field));

/* DGI-001: the default generator is the native UM_Random ring
 *  (./native-random.js: 31-word .data table @0x8d4e4, `*front+=*rear`,
 *  out `sum>>>1`, UM_Rand range mapping — inclusive both bounds), so
 *  switch-50 answers, camera shake, mosaic and the Timing/Balance draws
 *  come out in native order; the host may still inject its own via
 *  `new RoP2GameSession({rng})`. */
function defaultRop2Rng() {
  return createPack2NativeRandom();
}

/* MiniGame_Ana_CreateNumber @0x64b34 (persisted store, event bit 50 tail). */
/** @param {any} rand @returns {any} */
function generateAnaAnswerRoP2(rand) {
  const b0 = rand(0, 1);
  const b1 = b0 === 1 ? rand(0, 2) : rand(1, 9);
  return [b0, b1, rand(0, 5), rand(0, 9)];
}

/* MiniGame_Digi_CreateNumber @0x64ca4 -> MiniGame_CreateRanNum @0x64bb8:
 *  three rand(1,9) digits, each RE-ROLLED while it equals any earlier digit
 *  (a rejection sampler, not a pool splice). */
/** @param {any} rand @returns {any} */
function generateDigiAnswerRoP2(rand) {
  /** @type {any[]} */ const digits = [];
  for (let i = 0; i < 3; i += 1) {
    let d = rand(1, 9);
    while (digits.includes(d)) d = rand(1, 9);
    digits.push(d);
  }
  return digits;
}

/*
 * `EventMgr_setTextScript @0x3e3fc` case table (0x25-based jump @0x3e428):
 * which operand byte carries the text id per opcode, the native box mode
 * (`EventMgr_setTextBox @0x3c5a4` r1), the NAME byte slot stored at
 * `_eventManager+0xac` (255 = no name box, @0x3ca04), op39's FACE WORD
 * (op[0]: face = s8%10, name id = the byte, motion = op[1] —
 * `EventMgr_setTextBoxWithFace @0x3e0a8` args from @0x3e520-0x3e584), and the
 * SCROLL byte slot (`+0x78`/`+0x74`, @0x3e4c8/@0x3e5ac). `+5` marks op42
 * whose mode is `s8(operands[0]) + 5` (@0x3e590-0x3e5a4). `closeupSlot`
 * marks op38 whose op[0] is the close-up image id (`ldrb r0,[r4,#0xe]
 * @0x3e4f4` + `mov r1,#1 @0x3e4f0` → loadImage names `ic/IMG_CU_%02d`
 * into em+0x374).
 */
/** @type {any} */
const TEXT_PREP_ROP2 = Object.freeze({
  37: { idSlot: 0, boxMode: 2, scrollSlot: 1 }, // +0x78 = s8(op[1]) @0x3e4d8
  38: { idSlot: 2, boxMode: 0, nameSlot: 1, closeupSlot: 0 }, // +0xac = u8(op[1]) @0x3e504
  39: { idSlot: 2, boxMode: 0, faceWord: 0, motionSlot: 1 }, // @0x3e520 (face = s8(op0)%10)
  41: { idSlot: 0, boxMode: 2, scrollSlot: 1 },
  42: { idSlot: 1, boxMode: '+5', scrollSlot: 2 }, // +0x78 = s8(op[2]) @0x3e5b4
  43: { idSlot: 1, boxMode: 0, nameSlot: 0 }, // +0xac = u8(op[0]) @0x3e5d8
  44: { idSlot: 0, boxMode: 4 },
  45: { idSlot: 0, boxMode: 1 },
});

/*
 * RoP2 item convention (pack-scoped; RoP1's `packed % 100` rule does NOT
 * apply): `EventMgr_onFunctions op32 @0x3f040` loads the token as s8 and
 * calls `Item_insertItem @0x56eb4` (u8 type stored verbatim);
 * `EventMgr_increaseItem @0x3afec` guards `cmp #0xc7` (packed > 199 ignored)
 * and inserts the s8 type; `EventMgr_removeItem @0x3afd8` guards the same
 * and removes every slot of that s8 type. The corpus really uses types
 * outside RoP1's 0..99 (op31 inserts 104 at 89/F12, 26/27/44/49 elsewhere)
 * — they double as cursor-type codes once equipped (Cursor_setItemCursor).
 *
 * [round-2 item 8] The bag holds the UNSIGNED type, as the guest's RAM does:
 * `Item_insertItem @0x56eb4` stores `and r4,r4,#0xff` with `strh`
 * (@0x56ee0/@0x56eec), `Item_isSameTypeItem @0x570e0` reads the slot back
 * with `ldrsh` (0..255) and `Item_removeItemIndex @0x57110` masks its
 * argument to u8 (@0x57118 `and r6,r6,#0xff0000`). Types 128..199 (카드키,
 * 사원용 카드키, the three collection keys, the four 리더기) are +128..+199
 * slots, never the s8 negatives the old port kept (which every `type >= 0`
 * reader — the ItemMenu grid, the catalog lookups — took for an empty slot).
 * `& 0xff` on the read side keeps a legacy s8 bank equivalent.
 */
/** @param {any} g @param {any} packedU8 @returns {any} */
function insertItemRoP2(g, packedU8) {
  const type = packedU8 & 0xff;
  if (g.itemSlots.length >= ROP2_ITEM_SLOT_COUNT) return false;
  g.itemSlots.push(type);
  return true;
}

/** @param {any} g @returns {any} */
function ensurePendingBagPickups(g) {
  if (!Array.isArray(g.pendingBagPickups)) g.pendingBagPickups = [];
  return g.pendingBagPickups;
}

/** @param {any} id @returns {any} */
const isRoP2TimeResetItem = /** @param {any} id @returns {any} */ (id) => Number.isInteger(id) && (id & 0xff) >= 16 && (id & 0xff) <= 51;
/** @param {any} g @param {any} itemId @returns {any} */
const hasPendingBagItem = /** @param {any} g @param {any} itemId @returns {any} */ (g, itemId) => Array.isArray(g?.pendingBagPickups)
  && g.pendingBagPickups.some(/** @param {any} e @returns {any} */ (e) => Number.isInteger(e?.itemId) && (e.itemId & 0xff) === (itemId & 0xff));

/** @param {any} g @param {any} packedU8 @returns {any} */
function removeItemRoP2(g, packedU8) {
  const type = packedU8 & 0xff;
  const before = g.itemSlots.length;
  g.itemSlots = g.itemSlots.filter(/** @param {any} slot @returns {any} */ (slot) => (slot & 0xff) !== type);
  return g.itemSlots.length !== before;
}

/* `Item_haveItem @0x57178` over the u8 bag. */
/** @param {any} g @param {any} typeU8 @returns {any} */
function bagHasType(g, typeU8) {
  return (g.itemSlots ?? []).some(/** @param {any} slot @returns {any} */ (slot) => Number.isInteger(slot) && (slot & 0xff) === typeU8);
}

/* The loaded map's back image index: `Map_getMapBackImgIdx
 *  @0x5d2a0` = s8 [map+4], which `Map_loadMap` stores (@0x60fe8) from
 *  `Map_eventSceneInfo @0x5de70` = SCR_M header byte 3 — the room id, which
 *  also names FILE_M_%02d (@0x61004) and the backdrop IMG_M_%02d
 *  (Map_loadMapImage @0x61040; op47's Map_changeMapImage swaps the image but
 *  never [map+4]). FILE_M's byte 1 (the catalog `imageId`, a pack-1/3 layout
 *  field no RoP2 routine reads) differs for rooms 39..46 (39 → 0, 40..46 →
 *  39..45): it must never key the door/NPC banks, the load-time view or the
 *  minigame backdrop. Test maps without a header fall back to imageId. */
/** @param {any} scene @returns {any} */
function mapBackImgIdxOf(scene) {
  if (!scene) return null;
  const v = Number.isInteger(scene.header?.scene) ? scene.header.scene
    : Number.isInteger(scene.roomId) ? scene.roomId : scene.imageId;
  return Number.isInteger(v) ? toSigned8(v & 0xff) : null;
}

/*
 * The GameData `.bss` the unchecked switch getters address (round-2 item 6).
 * `GameData_getSwitch @0x3fec0` (2-bit) and the 1-bit getSwitchSelect
 * @0x406cc / getSwitchSitu @0x4073c / getSwitchEnd @0x40208 never bound
 * their id: conditions 0/3/5/7/8 with an id past the bank read whatever
 * global the linker placed next to it (addresses/sizes from .dynsym). Each
 * region maps to the port field that holds the same bytes; `null` marks
 * menu scratch arrays the port does not keep as run state
 * (`_enAbledCharIdx/_enAbledProfileIdx/_enAbledKeywordIdx/_countOnChar`, rebuilt
 * by the notebook/char menus on open) — they read their .bss zero; every gap
 * between symbols is alignment padding (0).
 */
export const GAMEDATA_BSS = Object.freeze([
  { addr: 0xa1348, size: 5, name: '_switchSitu', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.situBytes?.[i] },
  { addr: 0xa1350, size: 2, name: '_switchShowHero', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => ((s.game.showHero | 0) >>> (8 * i)) & 0xff },
  { addr: 0xa1354, size: 11, name: '_switchSelect', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.selectBytes?.[i] },
  { addr: 0xa1360, size: 251, name: '_switchNPC', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.npcBytes?.[i] },
  { addr: 0xa145c, size: 3, name: '_switchListUpChar', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.listUpCharBytes?.[i] },
  { addr: 0xa1460, size: 3, name: '_switchPassCharIdx', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.passCharBytes?.[i] },
  { addr: 0xa1464, size: 4, name: '_switchEnd', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.profile?.endings?.[i] },
  { addr: 0xa1468, size: 1, name: '_countOnChar', read: null },
  { addr: 0xa146c, size: 10, name: '_enAbledProfileIdx', read: null },
  { addr: 0xa1478, size: 330, name: '_enAbledKeywordIdx', read: null },
  { addr: 0xa15c4, size: 23, name: '_switchProfile', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.profileSwitchBytes?.[i] },
  { addr: 0xa15dc, size: 42, name: '_switchKeyword', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.keywordBytes?.[i] },
  // `_mapToLoad` s16: EventMgr_initValue @0x3e6f4 parks it at -1; op46 @0x3f098.
  { addr: 0xa1606, size: 2, name: '_mapToLoad', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => ((Number.isInteger(s.pendingMapId) ? s.pendingMapId : -1) >> (8 * i)) & 0xff },
  { addr: 0xa1608, size: 7, name: '_switchEachMapSitu', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.eachMapSituBytes?.[i] },
  // `_useData`: s16 type (strh @0x42010), slot (strb +2 @0x4200c), actor (+3 @0x42018).
  { addr: 0xa1610, size: 4, name: '_useData', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => {
    const type = s.game.useData?.[0] ?? -1;
    if (i < 2) return (type >> (8 * i)) & 0xff;
    return i === 2 ? (s.game.useData?.[1] ?? -1) & 0xff : (s.game.useDataChar ?? 0) & 0xff;
  } },
  { addr: 0xa1614, size: 9, name: '_enAbledCharIdx', read: null },
  { addr: 0xa161e, size: 2, name: '_curMapNum', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => ((s.mapId ?? 0) >> (8 * i)) & 0xff },
  { addr: 0xa1620, size: 3, name: '_switchChar', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.charBytes?.[i] },
  { addr: 0xa1624, size: 1, name: '_switchColl', read: /** @param {any} s @returns {any} */ (s) => s.game.collSwitch },
  { addr: 0xa1628, size: 51, name: '_switchEvent', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.eventBytes?.[i] },
  { addr: 0xa165c, size: 63, name: '_switchDoor', read: /** @param {any} s @param {any} i @returns {any} */ (s, i) => s.game.doorSwitchBytes?.[i] },
]);
const BSS_SWITCH_SITU = 0xa1348;
const BSS_SWITCH_SELECT = 0xa1354;
const BSS_SWITCH_END = 0xa1464;
const BSS_SWITCH_KEYWORD = 0xa15dc;
const BSS_SWITCH_CHAR = 0xa1620;

/** One byte of the GameData .bss as the port holds it (0 = padding / .bss
 *  zero / an unmodelled menu scratch array). */
/** @param {any} session @param {any} addr @returns {any} */
export function rop2GameDataByte(session, addr) {
  for (const r of GAMEDATA_BSS) {
    if (addr >= r.addr && addr < r.addr + r.size) {
      if (r.read === null) return 0;
      const v = r.read(session, addr - r.addr);
      return Number.isInteger(v) ? v & 0xff : 0;
    }
  }
  return 0;
}

/*
 * The 78-opcode route table: real opcode → { w (param bytes), callee, addr
 * (RoP2 @0x3e9c0 case body), route } where `route` documents the RoP1-reuse vs
 * new/deferred disposition. `w` matches `FUNCTION_WIDTHS_ROP2` (asserted at
 * construction). Derived mechanically from `native/dispatch-bodies.txt`.
 */
export const ROP2_FUNCTION_ROUTES = Object.freeze([
  { callee: 'Map_setFocusObject', addr: 0x3eec8, route: 'reuse' },       // 0
  { callee: 'EventMgr_setMovePos', addr: 0x3eebc, route: 'deferred-P2' }, // 1
  { callee: 'EventMgr_setMovePos', addr: 0x3eebc, route: 'deferred-P2' }, // 2
  { callee: 'EventMgr_setMovePos', addr: 0x3eebc, route: 'deferred-P2' }, // 3
  { callee: 'Map_setZoomOut', addr: 0x3ee9c, route: 'deferred-P2' },      // 4
  { callee: 'EventMgr_setParam1', addr: 0x3ee8c, route: 'reuse' },        // 5
  { callee: 'Map_setFlashLightZoom', addr: 0x3ee38, route: 'deferred-P2' },// 6
  { callee: 'EventMgr_setMovePos', addr: 0x3eebc, route: 'deferred-P2' }, // 7
  { callee: 'EventMgr_setMovePos', addr: 0x3eebc, route: 'deferred-P2' }, // 8
  { callee: 'Cursor_moveCenter', addr: 0x3ee28, route: 'reuse' },         // 9
  { callee: 'store[interp+4]', addr: 0x3ee08, route: 'reuse' },           // 10 script-frame latch (transition is op46)
  { callee: 'setEffectImage(freeAll)', addr: 0x3edf4, route: 'deferred-P2' },// 11
  { callee: 'setEffectImage(mot)', addr: 0x3edf4, route: 'deferred-P2' }, // 12
  { callee: 'setEffectImage(load)', addr: 0x3edf4, route: 'deferred-P2' },// 13
  { callee: 'setEffectImage(load2)', addr: 0x3edf4, route: 'deferred-P2' },// 14
  { callee: 'GAMEOVER+setSwitchEndOn', addr: 0x3ed9c, route: 'new' },     // 15 id=arg%100
  { callee: 'GameData_setHeroChar', addr: 0x3ed54, route: 'new' },        // 16
  { callee: 'KeywordMenu_changeListStaus', addr: 0x3ed08, route: 'new' }, // 17
  { callee: 'Map draw-effect ON', addr: 0x3ecc0, route: 'new' },          // 18 strb #1,[+0x3b1] (NOT a minigame request)
  { callee: 'Map draw-effect OFF', addr: 0x3ecb0, route: 'new' },         // 19 strb #0,[+0x3b1] (NOT a generic flag clear)
  { callee: 'MiniGame start', addr: 0x3ec94, route: 'new' },              // 20 id,flag
  { callee: 'dispatch cond chunk N (park)', addr: 0x3ec78, route: 'new' },// 21 checkAndDoEvent(-1,N) — NOT show-text
  { callee: 'setSwitchPassChar(1) roster add', addr: 0x3ec30, route: 'new' },// 22
  { callee: 'setSwitchPassChar(0) roster remove', addr: 0x3efd8, route: 'new' },// 23 — NOT releaseAllFaceData
  { callee: 'SM_ReleaseBgSnd', addr: 0x3efc0, route: 'reuse' },           // 24
  { callee: 'freeSkyImg', addr: 0x3ef98, route: 'deferred-P2' },          // 25
  { callee: 'loadStaff(staffRoll)', addr: 0x3ef8c, route: 'new' },        // 26
  { callee: 'GameData_setTeamIdx', addr: 0x3ef44, route: 'new' },         // 27
  { callee: 'EventMgr_setParam1', addr: 0x3ee8c, route: 'reuse' },        // 28
  { callee: 'globals', addr: 0x3ef08, route: 'reuse' },                   // 29
  { callee: 'EventMgr_setItemScript(remove)', addr: 0x3eef8, route: 'new' },// 30 s8 type
  { callee: 'EventMgr_setItemScript(give)', addr: 0x3eeec, route: 'new' }, // 31 s8 type (≤199)
  { callee: 'Item_insertItem(s8)', addr: 0x3f02c, route: 'new' },         // 32 raw type, no %100
  { callee: 'setObjScript', addr: 0x3f01c, route: 'deferred-P2' },        // 33
  { callee: 'setObjScript', addr: 0x3f01c, route: 'deferred-P2' },        // 34
  { callee: 'setObjScript', addr: 0x3f01c, route: 'deferred-P2' },        // 35
  { callee: 'setObjScript', addr: 0x3f01c, route: 'deferred-P2' },        // 36
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 37
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 38
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 39
  { callee: 'releaseAllFaceData', addr: 0x3f004, route: 'deferred-P2' },  // 40
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 41
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 42
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 43
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 44
  { callee: 'setTextScript', addr: 0x3f010, route: 'deferred-P2' },       // 45
  { callee: '_mapToLoad = u8 token', addr: 0x3f084, route: 'new' },      // 46 SCENE TRANSITION (G1)
  { callee: 'Map_changeMapImage', addr: 0x3f058, route: 'reuse' },        // 47
  { callee: 'GameFrame_loadTitleImg', addr: 0x3ec18, route: 'new' },      // 48
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 49
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 50
  { callee: 'setScreenEffect', addr: 0x3ebf4, route: 'deferred-P2' },     // 51
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 52
  { callee: 'setScreenEffect', addr: 0x3ebf4, route: 'deferred-P2' },     // 53
  { callee: 'setScreenEffect', addr: 0x3ebd4, route: 'deferred-P2' },     // 54
  { callee: 'setScreenEffect', addr: 0x3ebf4, route: 'deferred-P2' },     // 55
  { callee: 'EventMgr_loadOrFreeFocusLine', addr: 0x3eb28, route: 'new' },// 56 (no switch write)
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 57
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 58
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 59
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 60
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 61
  { callee: 'setScreenEffect', addr: 0x3ec04, route: 'deferred-P2' },     // 62
  { callee: 'Map_setUdada', addr: 0x3ebc8, route: 'reuse' },              // 63
  { callee: 'EventMgr_setSelect(8)', addr: 0x3ebb8, route: 'new' },       // 64 choice
  { callee: 'EventMgr_setSelect(6)', addr: 0x3ebb8, route: 'new' },       // 65 choice
  { callee: 'EventMgr_setParam1', addr: 0x3ee8c, route: 'reuse' },        // 66
  { callee: 'EventMgr_setParam1', addr: 0x3ee8c, route: 'reuse' },        // 67
  { callee: 'setSwitch char', addr: 0x3ebac, route: 'new' },              // 68
  { callee: 'setSwitch char idx1', addr: 0x3eb9c, route: 'new' },         // 69
  { callee: 'setSwitch END-UNLOCK', addr: 0x3eb9c, route: 'new' },        // 70 + QuikSave
  { callee: 'setSwitch event', addr: 0x3eb8c, route: 'new' },             // 71 [u16][u8]
  { callee: 'setSwitch keyword', addr: 0x3ebac, route: 'new' },           // 72
  { callee: 'setSwitch keyword silent', addr: 0x3eb9c, route: 'new' },    // 73
  { callee: 'setSwitch PROFILE', addr: 0x3ebac, route: 'new' },           // 74
  { callee: 'setSwitch PROFILE', addr: 0x3eb9c, route: 'new' },           // 75
  { callee: 'setSwitch selectSwitch', addr: 0x3eb8c, route: 'new' },      // 76
  { callee: 'setSwitch situSwitch', addr: 0x3eb64, route: 'new' },        // 77
]);

/* Non-enumerable op70 open-time `_lPlayTime` capture on `session.game` for
 *  `GameData_SaveEndSwitch @0x414d4` (QuikSave_OnMsgOpen(1) @0x45b48 folds
 *  into `_lPlayTime`, and neither EventMgr_Render's PlaytimePause(0) @0x3fcd0
 *  nor MainFrame_GameHide/ShowNotifySM @0x45b70..0x45b90 folds again before
 *  SysMenu_ProcessSave step 2 reads `_lPlayTime` @0x415e0). */
/** @param {any} game @param {any} value @returns {any} */
function setOp70Clock(game, value) {
  if (!game || typeof game !== 'object') return;
  if (value === null || value === undefined) {
    if ('_op70Clock' in game) delete game._op70Clock;
    return;
  }
  Object.defineProperty(game, '_op70Clock', {
    value,
    writable: true,
    configurable: true,
    enumerable: false,
  });
}

/** @param {any} session @param {any} options @returns {any} */
function createRoP2Core(session, options) {
  return createEventVmCore(session, {
    label: 'GameSession',
    viewportRect: VIEWPORT,
    defaultImageDims: { w: 275, h: 206 },
    maxAutoSteps: MAX_AUTO_STEPS,
    newGameMapId: 0,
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
      onTickBeforeWait() {
        if (session.nativeWaitAck && (!session.nativeWaitAckIsCurrent()
          || (session.skipping && session.nativeWaitAck.kind !== 'popup'))) {
          session.cancelNativeWaitAck();
        }
        return null;
      },
      /** @param {any} wait @returns {any} */
      onTickNormalWait(wait) {
        return wait === 'loader';
      },
      /** @param {any} guard @returns {any} */
      shouldYieldOnSkipLoop(guard) {
        // P2-S24-R4-V02: EventMgr_onFunctions case 48 @0x3ec18 returns 0
        // (EventMgr_doInterpreteScript @0x3f174 ends the frame), so a title or
        // yield wait created by this drain's pump belongs to the NEXT EventMgr frame.
        return guard > 1 && (session.wait === 'yield' || session.wait === 'title');
      },
      onSkipDialogue() {
        // Pack 2: a skip-discarded dialogue runs EventMgr_initTextBox
        // (movieSkip @0x3b638), which zeroes MainFrame[0] (@0x3a410).
        session.gameFrameCount = 0;
      },
      shouldKeepDialogueOnSelectResume() {
        return session.dialogue?.closed !== true;
      },
      shouldDeferPumpOnSelectResume() {
        return true;
      },
      /** @param {any} snap @returns {any} */
      onRespondSelectPostFinish(snap) {
        if (session.wait === null) {
          session.dialogue = null;
          session.pump();
          return session.snapshot();
        }
        return snap;
      },
      onSnapshotExtra() {
        return { pendingLoader: session.pendingLoader == null ? null : { ...session.pendingLoader } };
      },
      onSerializeExtra() {
        return { pendingLoader: session.pendingLoader == null ? null : { ...session.pendingLoader } };
      },
    },
  });
}

/** Condition-code handlers for evaluateCondition (code = 254 - byte, 0..15):
 *  module-private dispatch keyed by predicate code; codes outside the
 *  table take the default arm in evaluateCondition (false, never a halt). */
/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond0(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // charSwitchEq(row s8, value s8) — case 0 @0x3f258:
  // `ldrsb r0,[+9]; bl GameData_getSwitchChar @0x3ff28` (getSwitch
  // @0x3fec0 over _switchChar, NO bound) then `ldrsb r3,[+0xa]; cmp`.
  // [round-2 item 6] A row past the 12-row bank reads the next globals
  // (_switchColl, _switchEvent…); a negative row reads the bytes BELOW
  // it (_curMapNum, _useData, _switchEachMapSitu, _switchKeyword…) at
  // the guest's C-division address — never a hard false.
  const row = toSigned8(op[0]);
  const v = row >= 0 && row < 12 ? getSwitchChar(g, row)
    : nativeGetSwitch2(/** @param {any} b @returns {any} */ (b) => rop2GameDataByte(s, BSS_SWITCH_CHAR + b), row);
  return v === toSigned8(op[1]);
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond1(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // cursorTypeEq(u8) — case 1 @0x3f290: Token_getByte then
  // `bl Cursor_getCursorType @0x303b0` + byte compare (@0x3f2ac-0x3f2b0).
  // The cursor TYPE byte domain is {0,1,2}; the corpus gate values are
  // exactly the modes the native setters write. The old `frameFieldEq`
  // name (and the item-type aliasing below it compensated for) came from
  // the OFF-BY-ONE `dispatch-conditions-rop2.txt` (`op 2` = case 1).
  // S05-15: reads liveCursorType (0=inspect, 1=item, 2=foot) published by cursor visual.
  return (s.game.liveCursorType ?? g.cursorType) === (op[0] & 0xff);
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond2(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // defaultSwTriple: three s16 event slots, -1 ignored, else bit must be 1
  const a = toSigned16(op[0], op[1]);
  const b = toSigned16(op[2], op[3]);
  const c = toSigned16(op[4], op[5]);
  for (const id of [a, b, c]) {
    // `EventMgr_onCondDefaultSw @0x3b170`, reached from condition 2 at
    // `@0x3f2c0`, fails on zero and accepts nonzero for each non-sentinel id.
    // The byte load at `0x405dc` in `GameData_getSwitchEvent @0x405b8`
    // reads the bank at index `id >> 3`, shifts at `0x405ec`, and masks with 1
    // at `0x405f0`, so native event switches return one bit.
    // `src/platform/classic/state.js` `getSwitchEvent` via `readBit1` also returns one bit.
    // This differs from the separate 2-bit `GameData_getSwitch @0x3fec0` helper.
    if (id !== -1 && getSwitchEvent(g, id) === 0) return false;
  }
  return true;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond3(s, ctx) {
  const {op} = ctx;
  // endBit(id u8) — case 3 @0x3f2cc: `ldrb r0,[+9]; bl
  // GameData_getSwitchEnd @0x40208` (`ldrb [_switchEnd, id lsr #3]`,
  // no bound): ids 30/31 are the 4-byte bank's top bits and ids 32..255
  // read the globals after it (round-2 item 6), never a hard false.
  return nativeGetSwitch1(/** @param {any} b @returns {any} */ (b) => rop2GameDataByte(s, BSS_SWITCH_END + b), op[0] & 0xff) === 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond4(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // haveItem(u8) — case 4 @0x3f2fc: `ldrb r0,[+9]; b Item_haveItem
  // @0x57178` → Item_isSameTypeItem @0x570e0 `ldrsh slot; cmp r0` — the
  // bag holds the u8 type (Item_insertItem @0x56ee0 `and #0xff`).
  return bagHasType(g, op[0] & 0xff);
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond5(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // keywordSwitchEq(id s8, value s8) — case 5 @0x3f320: `ldrsb
  // r0,[+9]` → GameData_getSwitchKeyword @0x40120 (getSwitch, no bound)
  // `== ldrsb [+0xa]`. ids 0..127 all sit inside the 42-byte bank; a
  // negative id reads below it (_switchProfile…) — never a hard false.
  const id = toSigned8(op[0]);
  const v = id >= 0 ? getSwitchKeyword(g, id)
    : nativeGetSwitch2(/** @param {any} b @returns {any} */ (b) => rop2GameDataByte(s, BSS_SWITCH_KEYWORD + b), id);
  return v === toSigned8(op[1]);
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond6(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // useCharEq(u8 actor) — G7 correction (cond6-determination §1):
  // `EventMgr_onConditions @0x3f1c0` case 6 @0x3f360 reads the item-use
  // ACTOR byte `_useData+3 @0xa1613` (`ldrb r4,[r2,#3]; cmp r0,r4` —
  // unsigned byte compare against the operand), NOT any room/map id;
  // the old `0xa2d1f` room-link was a GOT-anchor mislabel. The actor is
  // player-settable via `GameData_setUseChar @0x400c0` (CharSelMenu OK
  // @0x2ffdc, equip @0x5897c, pass @0x6f8f0) and re-mirrors the hero
  // `_iCurPlayerIdx @0x97fa4` at load (initUseData @0x42018) / op16
  // (setHeroChar @0x400e0 tails initUseChar @0x40090).
  return (g.useDataChar ?? 0) === op[0];
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond7(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // selectSwitchEq(id u8) → 1 — case 7 @0x3f394: Token_getByte
  // → GameData_getSwitchSelect @0x406cc (`ldrb [bank, id lsr #3]`, no
  // bound): ids 88..255 read _switchNPC (round-2 item 6).
  const id = op[0] & 0xff;
  if (id < SELECT_BANK_CAPACITY) return getSwitchSelect(g, id) === 1;
  return nativeGetSwitch1(/** @param {any} b @returns {any} */ (b) => rop2GameDataByte(s, BSS_SWITCH_SELECT + b), id) === 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond8(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // situSwitchEq(id u8) → 1 — case 8 @0x3f3c8 → getSwitchSitu
  // @0x4073c (no bound): ids 40..255 read _switchShowHero,
  // _switchSelect and _switchNPC (round-2 item 6).
  const id = op[0] & 0xff;
  if (id < SITU_BANK_CAPACITY) return getSwitchSitu(g, id) === 1;
  return nativeGetSwitch1(/** @param {any} b @returns {any} */ (b) => rop2GameDataByte(s, BSS_SWITCH_SITU + b), id) === 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond9(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // timerRemain — EventMgr_onConditions case 9 @0x3f218/@0x3f528:
  // TWO independent signed operand bytes, NOT one s16: minutes at
  // _eventManager+9, MODE at +0xa. Timer off (raw limit == 0, the
  // 0x3f234-0x3f250 guard) returns FALSE unconditionally — remaining is
  // never even read, so the old `remaining >= minutes` on a constant 0
  // was both inverted AND missing its off-guard.
  // MODE 0 (the only value in all 50 corpus sites): remain < minutes*60s.
  // MODE != 0 (dead in RoP2, kept for fidelity): remain >= minutes*60s.
  // remainMs is NOT clamped at 0 (native lets it go negative between
  // expiry-detection frames).
  const minutes = toSigned8(op[0]);
  const mode = toSigned8(op[1]);
  const t = g.timer2;
  if (!t || t.limitMs === 0) return false;
  const thresholdMs = minutes * 60000;
  const remainMs = t.limitMs - t.elapsedMs;
  return mode === 0 ? remainMs < thresholdMs : remainMs >= thresholdMs;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond10(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // triggerKindEq(u8) — case 10 @0x3f3fc: Token_getByte then
  // `ldrb r4,[r3]` @0x3f410 with r3 = `_eventManager+0`, the event
  // TRIGGER-KIND byte: sole writer `EventMgr_checkAndDoEvent @0x3f938`
  // (`strb r0,[r2]` @0x3f950 = arg0; observed kinds {0xFF entry, 2 item
  // use}), sole reader this case. The base VM already carries it as
  // `game.triggerType` (dispatchEvent; vm-rop2.js ROP2_TRIGGER_ENTRY =
  // 255 mirrors the @0x3f950 store). Unsigned compare, no operand sign
  // widening. The old `heroCharEq` name came from the OFF-BY-ONE
  // dispatch dump (its `op 10` line is case 9's `GameFrame_Get`).
  return g.triggerType === op[0];
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond11(s, ctx) {
  const {op} = ctx;
  const g = s.game;
  // useItemEq(u8) — case 11 @0x3f428:
  // `bl Cursor_getCursorType @0x303b0; lsl #0x18; cmp r0,#0x1000000`
  // (@0x3f444) gates "an item cursor is armed" (type byte == 1), and the
  // `beq 0x3f570` arm compares `(u8)operand` against `(s16)_useData+0`
  // (`ldrb r0,[r5,#9]; ldrsh r3,[r3]; cmp r0,r3`) — "the player is using
  // item N". Corpus: 297 sites / 62 scenes / operands 0..136 = the item
  // catalogue, not a 3-value cursor enum. The old port aliased
  // cursorType := useData[0] (and case 11 dropped the armed gate); both
  // are removed here — the gate reads the TYPE byte domain {0,1,2}, the
  // compare reads `useData[0]`. S05-15: reads liveCursorType (0=inspect, 1=item, 2=foot).
  if ((s.game.liveCursorType ?? g.cursorType) !== 1) return false;
  return (g.useData[0] & 0xff) === op[0];
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond12(s, ctx) {
  const {op, chunkId} = ctx;
  // setFgiRgbType — case 12 @0x3f454: Token_get(2) then
  // `Map_setFgiRgbType(0,(s8)op0,(s8)op1)` @0x3f478 and `mov r0,#1`:
  // a pure side-effect setter, ALWAYS true (renamed from the misleading
  // `fgiRgbTypeEq`; behaviour was already right). [map+0x25] = the s8
  // byte, [map+0x26] = DM_change255Alpha(s8) (@0x5dcdc/@0x5dce4).
  s.fgiRgb = { blend: op[0] & 0xff, alpha: rop2Change255Alpha(op[1]) };
  s.effects.push({ type: 'fgi', mapId: s.mapId, chunkId, r: op[0], g: op[1] });
  return true;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond13(s, ctx) {
  const {op, chunkId} = ctx;
  const g = s.game;
  // setEdgeMap — EventMgr_onConditions case 13 @0x3f484:
  // Token_get(2); strb r3,[r5,#0x36c] — `_eventManager[0x36c + slot] =
  // eventId` with slot = s8(op[0]) the NATIVE DIRECTION CODE used
  // DIRECTLY (0=UP, 1=DOWN, 2=LEFT, 3=RIGHT; NO ±1 shift — the old
  // `slot-1` store filed the corpus's universal (1,1) declaration under
  // the TOP band). The VM table is edge-keyed edgeMap[edge-1] ↔ native
  // 0x36c+dir, so the store is edgeMap[slot] and the world test calls
  // edgeEventFor/moveEdge with edge = dir+1 (UP=1, DOWN=2, LEFT=3,
  // RIGHT=4). Read by `canMoveMap @0x398e8` (s8 > 0 gate), consumed by
  // `onMsgMoveEdge @0x3f994` (checkAndDoEvent(255, byte@0x36c+dir)).
  // [round-2 item 6] The store is `add r5,r5,s8 slot; strb [r5,#0x36c]`
  // (@0x3f4a8/@0x3f4ac) with NO bound: slots outside 0..3 write the
  // event struct byte 0x36c + slot. The op18 map draw-effect latch the
  // port keeps lives in that window — [+0x3b1] on (slot 69), [+0x3b2]
  // s16 param (slots 70/71), [+0x3b4] s8 kind (slot 72); the other
  // bytes (the +0x370 banner counter included) are interpreter cells
  // the port does not hold as bytes and are journalled only.
  const slot = toSigned8(op[0]);
  const eventId = op[1] & 0xff;
  let written = true;
  if (slot >= 0 && slot <= 3) setEdgeMap(g, slot, eventId);
  else if (slot >= 69 && slot <= 72) s._writeDrawEffectByte(0x36c + slot, eventId);
  else written = false;
  s.effects.push({ type: 'edgeMap', mapId: s.mapId, chunkId, slot, eventId, ...(written ? {} : { unmodelled: 0x36c + slot }) });
  return true;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond14(s, ctx) {
  const {op, node, chunkId} = ctx;
  // doorWH — @0x3f4b4: 3 INDEPENDENT signed bytes
  // (`Token_get(3)` into +9..+0xb), NOT an s16 + u8:
  //   op[0] = door index, s8, effective %100 with C-truncation (@0x3f4e4
  //   magic); op[1] = W → record +0x16; op[2] = H → record +0x18
  //   (`Objects_setDoorWH @0x6d3a4` — store order is H-then-W, the
  //   ARGUMENT order is (idx, W, H); the old port read w=op[2] and never
  //   set h, so every door hotspot was missing (zero-h doors can never
  //   pass Cursor_checkCollision). Always returns true (pure setter).
  //   W/H widen SIGNED here (unlike cond 15's unsigned zone w/h).
  const index = doorIndexMod100(toSigned8(op[0]));
  const w = toSigned8(op[1]);
  const h = toSigned8(op[2]);
  if (index >= 0) {
    const door = s.doorSlot(index, { chunkId, offset: node.offset, opcode: 14 });
    door.w = w;
    door.h = h;
  }
  s.effects.push({ type: 'doorWH', mapId: s.mapId, chunkId, index, w, h });
  return true;
}

/** @param {any} s @param {any} ctx @returns {any} */
function rop2Cond15(s, ctx) {
  const {op, chunkId} = ctx;
  const g = s.game;
  // event zone — EventMgr_setEventZone @0x3b398: x i16LE(op0,1),
  // y i16LE(op2,3), and w/h widen UNSIGNED (`cmp r2,#0 / addlt r2,r2,#0x100`
  // @0x3b3f0 → 0..255), eventId reads SIGNED (ldrsb @0x3b41c). The old
  // port signed w/h and unsigned the id — inverted vs the native.
  const zoneIdx = g.zones.length;
  const show = s.objShow.get(`4:${zoneIdx}`);
  g.zones.push({
    x: toSigned16(op[0], op[1]), y: toSigned16(op[2], op[3]),
    w: op[4] & 0xff, h: op[5] & 0xff, eventId: toSigned8(op[6]),
    enabled: show !== undefined ? show === 1 : true,
  });
  s.effects.push({ type: 'zone', mapId: s.mapId, chunkId, eventId: toSigned8(op[6]) });
  return true;
}

const COND_HANDLERS = [
  rop2Cond0,
  rop2Cond1,
  rop2Cond2,
  rop2Cond3,
  rop2Cond4,
  rop2Cond5,
  rop2Cond6,
  rop2Cond7,
  rop2Cond8,
  rop2Cond9,
  rop2Cond10,
  rop2Cond11,
  rop2Cond12,
  rop2Cond13,
  rop2Cond14,
  rop2Cond15,
];

/** Opcode handlers for execute: module-private dispatch keyed by the
 *  78-opcode route table. Each handler receives (session, ctx) and
 *  returns the native arm result (1 continue / 0 yield). Opcodes
 *  outside the table take the default arm in execute. */
/** @param {any} s @param {any} ctx @returns {any} */
function execOp0(s, ctx) {
  // opcodes 0
  const {operands} = ctx;
  const g = s.game;
  // ---- always continue, record the native side effect ----
  // [vm-parity] ops 0-4/6-8 are NOT continue ops: every arm ends `b
  // #0x3eb4c` (@0x3eee8 op0, @0x3eec4 ops 1/2/3/7/8, @0x3eeb8 op4,
  // @0x3ee88 op6) — the skip-byte epilogue returns 0 while not skipping.
  // tickMovie then parks ops 0-4/6 on the Map_isEffOn arm @0x3dfe4 and
  // ops 7/8 on Cursor_isCursorMoving @0x3df84. The MOVES themselves are
  // camera2.js: EventMgr_setMovePos @0x3b23c decodes x = UM_ByteToInt16
  // (op0,op1), y = (op2,op3), speed = s8 [ev+0x12] (ops 2/3/8 only,
  // @0x3b2ac-0x3b2c0) and branches op1 → Map_setEvtDirectCamera @0x3b328,
  // op2 → Map_setEvtSmoothCamera @0x3b348, op3 → Map_setZoomIn @0x3b368,
  // op7 → Cursor_moveDirectX + Cursor_moveDirectY @0x3b374/@0x3b384,
  // op8 → Cursor_setNextMove(1, …) @0x3b310; op4 → Map_setZoomOut(s8 op0)
  // @0x3eeb4; op6 → Map_setFlashLightZoom(s8 op0 == 1, s8(s8 op1 % 100))
  // @0x3ee84.
  // Map_setFocusObject(kind u8, index s8 — `ldrsb r1,[+0xf]` @0x3eedc)
  // UNMODELLED MOVE (corpus-absent, tests/rop2-zeros): the focus point
  // is Objects_getEvtObjCol/Objects_getAniObjXY (@0x5e4d4/@0x5e5b0);
  // the arm still parks on Map_isEffOn (nothing armed → one frame).
  g.focus = { kind: operands[0], index: operands[1] };
  s.effects.push({ type: 'focus', mapId: s.mapId, kind: operands[0], index: operands[1] });
  if (s.skipping) return 1;
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp1_2_3_7_8(s, ctx) {
  // opcodes 1, 2, 3, 7, 8
  const {op, operands} = ctx;
  // EventMgr_setMovePos
  s.effects.push({ type: 'movePos', mapId: s.mapId, opcode: op, operands });
  const camCtx = s._camCtx();
  const x = toSigned16(operands[0], operands[1]);
  const y = toSigned16(operands[2], operands[3]);
  if (op === 1) mapSetEvtDirectCamera(camCtx, x, y);
  else if (op === 2) mapSetEvtSmoothCamera(camCtx, x, y, toSigned8(operands[4]));
  else if (op === 3) mapSetZoomIn(camCtx, x, y, toSigned8(operands[4]));
  else if (op === 7) { cursorMoveDirectX(camCtx, x); cursorMoveDirectY(camCtx, y); }
  else cursorSetNextMove(camCtx, 1, x, y, toSigned8(operands[4]));
  if (s.skipping) return 1;
  if (op === 7 || op === 8) {
    // Cursor_isCursorMoving arm: op7 never raises [cursor+0x1f], so
    // the next frame is not busy (a one-frame park); op8 walks.
    if (!cursorIsMoving(s.cursorBlock)) {
      s.wait = 'yield';
      return 0;
    }
    return s._parkCursorArm();
  }
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp4_6(s, ctx) {
  // opcodes 4, 6
  const {op, operands} = ctx;
  // Map_setZoomOut
  // Map_setFlashLightZoom
  s.effects.push({ type: 'zoom', mapId: s.mapId, opcode: op, operands });
  if (op === 4) mapSetZoomOut(s._camCtx(), toSigned8(operands[0]));
  else mapSetFlashLightZoom(s._camCtx(), toSigned8(operands[0]) === 1 ? 1 : 0, toSigned8(toSigned8(operands[1]) % 100));
  if (s.skipping) return 1;
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp5_66_67(s, ctx) {
  // opcodes 5, 66, 67
  const {op, operands} = ctx;
  const g = s.game;
  // EventMgr_setParam1 (non-timer subcases)
  // op5 = case 5 @0x3b14c: Map_setFlashLight(byte == 1) @0x5ce64.
  if (op === 5) mapSetFlashLight(s._camCtx(), (operands[0] & 0xff) === 1 ? 1 : 0);
  g.param1 = operands[0]; // native strb r0,[r3,#0xe] BEFORE the branch (@0x3b0d8)
  // Ops 66/67 ARE the audio branch (BGM @0x3b0e4 / SFX @0x3b0ec): the
  // opcode rides the effect so the audio drain feeds the reducer the
  // exact event (op 5 keeps the bare shape - Map_setFlashLight).
  s.effects.push(op === 5
    ? { type: 'param1', mapId: s.mapId, value: operands[0] }
    : { type: 'param1', mapId: s.mapId, opcode: op, value: operands[0] });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp28(s, ctx) {
  // opcodes 28
  const {operands} = ctx;
  const g = s.game;
  // EventMgr_setParam1 case 0x1C @0x3b124 — the CHAPTER TIMER.
  // Native stores the byte to _eventManager+0xe (the port's param1) and
  // THEN acts: minutes = s8(op); >0 → GameFrame_TimerOn @0x43174
  // (limit = minutes*60000 ms @0x3b134 `mov r3,#0xea00; add r3,#0x60;
  // mul`, accum 0, TimerPause(0) = running, HUD loaded);
  // <=0 → GameFrame_TimerOff @0x43224 — but TimerOff is a NO-OP when the
  // HUD image was never loaded (the G+0x44 early return @0x4322c), so an
  // op28[0] on a fresh session changes NOTHING.
  const minutes = toSigned8(operands[0]);
  const t = g.timer2;
  g.param1 = operands[0]; // native strb r0,[r3,#0xe] BEFORE the branch
  if (minutes > 0) {
    s._timerExpiryPaint = null; // ME-3: a live arm supersedes any pending zero paint
    s._roomTimerPaintRemainMs = null;
    s._roomTimerRenderPrechargedMs = 0;
    s._chapterMidFrameOffsetMs = 0;
    s._timerArmGen = (s._timerArmGen | 0) + 1;
    // GameFrame_TimerOn @0x43174: samples clock at 0x4318c, clears
    // elapsed at 0x4319c, then calls TimerPause(0) @0x431a4. If the timer
    // was paused (G+0x28 == 1), TimerPause takes the resume branch @0x430f4,
    // sampling MC_knlCurrentTime again and overwriting start. If unpaused,
    // TimerPause(0) returns immediately without a second clock read.
    const wasPaused = t.paused === true;
    const initialSample = s._sampleWallClockNow();
    const resumeSample = wasPaused ? s._sampleWallClockNow() : null;
    s._lastCallClockAnchors.chapterAt = wasPaused ? resumeSample : initialSample;
    t.limitMs = minutes * 60000;
    t.elapsedMs = 0;
    t.paused = false; // TimerOn tail: TimerPause(0) @0x431a0
    t.loaded = true;
    g.timer = { minutes, running: true };
    s.effects.push({ type: 'timer', mapId: s.mapId, minutes, running: true, limitMs: t.limitMs });
  } else if (t.loaded) {
    s._timerOffRoP2();
    s.effects.push({ type: 'timer', mapId: s.mapId, minutes: 0, running: false, limitMs: 0 });
  } else {
    s.effects.push({ type: 'param1', mapId: s.mapId, value: operands[0], timerNoop: true });
  }
  return 1;
}

/** @param {any} s @param {any} _ctx @returns {any} */
function execOp9(s, _ctx) {
  // opcodes 9
  // Cursor_moveCenter(0) @0x3ee28 (`mov r0,#0`: no inside test)
  cursorMoveCenter(s._camCtx(), 0);
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp10(s, ctx) {
  // opcodes 10
  const {operands} = ctx;
  const g = s.game;
  // EventMgr_onFunctions case 10 @0x3ee08: Token_get(1);
         // `ldrsb r3,[+0xe]; str r3,[struct+4]` — an s8 store into the
         // event struct's +4 word (never a scene identity; the real
         // scene transition is op46 @0x3f084 `_mapToLoad`, G1 closed).
         // The body ends `b #0x3eb4c` (@0x3ee24): the epilogue
         // `ldrb r0,[em,#0x17]; subs; movne r0,#1` (@0x3eb4c-@0x3eb58)
         // returns 0 while the skip byte is clear, 1 while skipping.
   // [vm-parity] The [struct+4] word IS the script DELAY counter, not a
   // one-frame latch: `EventMgr_tickMovie` case 10 @0x3df9c-0x3dfb4
   // (`ldr r2,[ev,#4]; sub r2,#1; str r2,[ev,#4]; cmp r2,#0; bgt busy`)
   // decrements it once per event frame and holds the script while it
   // stays > 0 — op10[N] resumes on the N-th frame (N <= 0: the next
   // frame), exactly the base 'delay' wait. The OK key zeroes it
   // (`EventMgr_KeyPressed @0x3d3f8-0x3d410`: not talk/popup, [ev+4] >
   // 0 → `str #0,[ev,#4]` = the base cutDelay), movieSkip case 10
   // @0x3b5f8 zeroes it under skip (base tickSkipping 'delay'), and
   // initTemp @0x3bcf0 re-arms it to -1 at event end. Corpus operands
   // are frame counts {1,2,5,10,15,20,25,30,35,40,45,50,55} (3567
   // sites), so the old one-frame yield ran every cutscene pause up to
   // 54 frames short.
   g.pendingMap = toSigned8(operands[0]);
   s.effects.push({ type: 'storeInterp4', mapId: s.mapId, value: g.pendingMap });
   if (s.skipping) return 1;
   s.delayTicks = g.pendingMap;
   s.wait = 'delay';
   return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp11_12_13_14(s, ctx) {
  // opcodes 11, 12, 13, 14
  const {op, operands} = ctx;
  // EventMgr_setEffectImage @0x3e8b0
  // (sub-dispatch r3 = opcode - 11, `cmp #3` @0x3e8c4 / @0x3edf4):
  // op11 freeAllSpr (@0x3e9ac), op12 changeMotEvtSpr (@0x3e97c),
  // op13 stopSkip + loadEvtSpr (@0x3e8e0), op14 loadEvtSpr x2 (@0x3e930).
  // WAIT SHAPE: every arm lands in the dispatch epilogue as 0 while not
  // skipping (even op13(c==0)/op14's return-1 takes the bne @0x3eb4c
  // skip-state arm = 0) — a one-frame yield, then tickMovie index
  // 11..14 clears ev[8] and the script resumes (@0x3deb0). No block.
  // STOP-SKIP PROOF: the ONLY stopSkip on this path is op13's (@0x3e8e8);
  // op11/12/14 never clear the flag (@0x3e8b0..0x3e9c0 read end to end).
  if (op === 11) s.freeAllEvtSpr();
  else if (op === 12) s.changeMotEvtSpr(operands[0], operands[1], operands[2]);
  else if (op === 13) {
    s.skipping = false;
    s.loadEvtSpr(operands[0], operands[1], operands[2], operands[3]);
    if (toSigned8(operands[2]) === 0) s.evtSprFlag = 1; // @0x3e918-0x3e978
  } else {
    s.loadEvtSpr(operands[0], operands[1], operands[2], operands[3]);
    s.loadEvtSpr(operands[4], operands[5], operands[6], operands[7]);
    s.evtSprFlag = 1; // @0x3e970
  }
  s.effects.push({ type: 'effectImage', mapId: s.mapId, opcode: op, operands });
  // EventMgr_setEffectImage @0x3e970 returns 1 for op14.
  // onFunctions @0x3edf4 routes to skip epilogue @0x3eb4c (returns 1 when skipping, 0 when not skipping).
  if (op === 14 && s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp16(s, ctx) {
  // opcodes 16
  const {operands} = ctx;
  const g = s.game;
  // GameData_setHeroChar(id = arg % 100) @0x3ed54 → @0x400e0:
            // `strb r0,[_iCurPlayerIdx]; b GameData_initUseChar @0x40090`
            // — the hero write ALWAYS tail-mirrors the item-use actor
            // (_useData+3 := _iCurPlayerIdx), so switching the POV char
            // switches who an item-use is performed as.
  // [round-2 item 6] `ldrsb [+0xe]` @0x3ed68, C-truncating %100
  // (@0x3ed6c-0x3ed84), `lsl/asr #0x18` then `strb`: the stored byte
  // is u8(s8(op) % 100) — operand 200 (s8 -56) stores 200, not 0.
  g.heroChar = (toSigned8(operands[0]) % 100) & 0xff;
  g.useDataChar = g.heroChar;
  s.effects.push({ type: 'heroChar', mapId: s.mapId, id: g.heroChar, useDataChar: g.useDataChar });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp17(s, ctx) {
  // opcodes 17
  const {operands} = ctx;
  const g = s.game;
  // KeywordMenu_changeListStaus
  // [vm-parity] @0x3ed08-0x3ed48: Token_get(2); idx = s8(s8(op0) % 100)
  // (C-truncating 0x51eb851f magic, `lsl/asr #0x18`), val = s8(op1);
  // `bl KeywordMenu_changeListStaus @0x58cec` = `strb r1,[r2,r0]` into
  // `_iKeywordAccessStatus @0xa2c90` (4 bytes; saved by
  // GameData_SaveGame, read by KeywordMenu_drawBg/_KeyPressed/
  // _KeyPressedInTab — the notebook tab gate). The old port only
  // journalled the op, so the notebook access bytes never changed.
  // Corpus: 19 sites, idx 0..2, val 0..2. A bank not yet seeded takes
  // the native new-run value {0,0,0,2} (GameData_initSwitch @0x4094c).
  const idx = doorIndexMod100(toSigned8(operands[0]));
  const value = operands[1] & 0xff; // strb of the s8
  if (!Array.isArray(g.keywordAccessStatus) || g.keywordAccessStatus.length !== 4) {
    g.keywordAccessStatus = [0, 0, 0, 2];
  }
  if (idx >= 0 && idx < 4) g.keywordAccessStatus[idx] = value; // beyond the 4-byte bank: unaddressable
  s.effects.push({ type: 'keywordMenu', mapId: s.mapId, operands, index: idx, value });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp18(s, ctx) {
  // opcodes 18
  const {op, operands} = ctx;
  const g = s.game;
  // MAP DRAW-EFFECT ON @0x3ecc0: `strb #1,[r4,#0x3b1]` raises the
            // per-frame map-effect draw latch; Token_get(1); the arm test
            // is UNSIGNED — `ldrb r3,[+0xe]; lsl #0x18; cmp #0x11000000;
            // bgt @0x3f0b0` — for (u8)op <= 0x11 it arms `mov r1,#0xff;
            // strh r1,[+0x3b2]` = halfword 0x00ff (the reader ldrsh's it
            // back as +255, NOT -1; F4 verifier correction) + `strb op,
            // [+0x3b4]` (kind byte). The > 0x11 arm @0x3f0b0 stores
            // param = min(s8(op), 100) at +0x3b2 and kind 0 at +0x3b4.
            // Continues with `mov r0,r5` @0x3ed00 (never yields). The
            // ONLY reader of +0x3b1 is `EventMgr_Render @0x3fbbc` →
            // `Map_EffdrawMap((s8)[+0x3b4], (s16)[+0x3b2])` (guards:
            // [camera+0x2d] covered/blind or [camera+0x3b] deleted →
            // no draw; marshals blend=kind, alpha=param&0xff through
            // GM_DrawEffectClip @0x4bcc0 — DM frame blend@#0x2c /
            // alpha@#0x30, sweep-room-paint §1.2 — so corpus kind 17 +
            // alpha 255 is the opaque 565-INVERT map redraw; the room
            // painter consumes this via paintMapDrawEffect). Corpus:
            // all 5 op18 operands are exactly 17 — NOT a minigame slot.
  const raw = operands[0] & 0xff;
  let kind;
  let param;
  if (raw <= 0x11) { kind = toSigned8(raw); param = 0x00ff; }
  else { param = Math.min(toSigned8(raw), 100); kind = 0; }
  g.mapDrawEffect = { on: true, kind, param };
  s.effects.push({ type: 'mapDrawEffect', mapId: s.mapId, opcode: op, on: true, kind, param, armed: raw <= 0x11 });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp19(s, ctx) {
  // opcodes 19
  const {op} = ctx;
  const g = s.game;
  // MAP DRAW-EFFECT OFF @0x3ecb0: `strb #0,[r4,#0x3b1]` drops the
            // SAME EventMgr_Render latch — the pair partner of op18, not a
            // generic flag clear. No operand (FUNCTION_WIDTHS_ROP2[19] = 0).
            // F4: the arm continues `b @0x3eb4c` — the epilogue YIELDS one
            // frame while not skipping.
  g.mapDrawEffect = { on: false, kind: 0, param: -1 };
  s.effects.push({ type: 'mapDrawEffect', mapId: s.mapId, opcode: op, on: false });
  if (s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp22(s, ctx) {
  // opcodes 22
  const {op, operands} = ctx;
  const g = s.game;
  // op22[char id s8] — `EventMgr_onFunctions @0x3ec30`:
            // Token_get(1); id = s8(operand) % 100 (&0xff);
            // `bl GameData_setSwitchPassChar @0x40b90(id, 1)` — writes
            // `_switchPassCharIdx @0xa1460` (2-bit, getSwitch @0x3fec0
            // packing). This bank IS the CharSelMenu roster: the menu
            // opens via `ItemPop_select @0x58910 → CharSelMenu_OnMsgOpen
            // @0x2fef8 → CharMenu_init(0,0) @0x2ff0c → getCountEnableChar
            // mode 0 @0x40b18`, which enumerates char ids 0..8 with
            // getSwitchPassChar(id) != 0. It lives in the run banks
            // (survives map loads; only restart/initSwitch clears it).
  const id = toSigned8(operands[0]) % 100;
  if (id >= 0 && id < CHAR_ROSTER_IDS) setSwitchPassChar(g, id, 1);
  s.effects.push({ type: 'passChar', mapId: s.mapId, opcode: op, charId: id });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp23(s, ctx) {
  // opcodes 23
  const {op, operands} = ctx;
  const g = s.game;
  // op23 — `EventMgr_onFunctions @0x3efd8`: Token_get(1); then
            // `mov r1,#0` @0x3effc + `b 0x3ec58` — a branch into CASE 22's
            // tail, reaching `bl GameData_setSwitchPassChar @0x40b90` with
            // value 0. This is the exact INVERSE of op22 (which passes
            // `mov r1,#1` @0x3ec54): REMOVE char id%100 from the roster.
            // The old `releaseAllFaceData` label was the off-column dump
            // (its "op 29 @0x3f004" is the REAL releaseAllFaceData = case
            // 40). Corpus: 72 sites, operands only 0..8 — op22's
            // CHAR_ROSTER_IDS domain (face data has no operand at all).
  const id = toSigned8(operands[0]) % 100;
  if (id >= 0 && id < CHAR_ROSTER_IDS) setSwitchPassChar(g, id, 0);
  s.effects.push({ type: 'passChar', mapId: s.mapId, opcode: op, charId: id, value: 0 });
  return 1;
}

/** @param {any} s @param {any} _ctx @returns {any} */
function execOp24(s, _ctx) {
  // opcodes 24
  const g = s.game;
  // SM_ReleaseBgSnd (no game-state write: the audio policy owns _iBgIdx)
  // The same path banks the [_eventManager+0x45a] byte the post-drain
  // `tickEvent @0x3faa0` reads: when non-zero it OVERWRITES the
  // `setLoadWhat(4)` with `setLoadWhat(5)`. Latched here, consumed by
  // postDrain when it drains a pendingMapId (cleared on every map load,
  // which re-inits the event struct).
  s.ev45a = 1;
  if (g?._op70Clock) g._op70Clock.menuReturn = true;
  s.effects.push({ type: 'bgmStop', mapId: s.mapId });
  // [vm-parity] `mov r0,#0` @0x3efd0 → `b 0x3eb5c`: op24 ALWAYS yields
  // (skip or not); tickMovie case 24 is the not-busy arm @0x3deb0, so
  // the script resumes on the next frame.
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp25(s, ctx) {
  // opcodes 25
  const {op, operands} = ctx;
  // freeSkyImg / loadSkyImg (@0x3ef98 dispatch, @0x3efb0 split):
  // operand != 0 → stopSkip + EventMgr_loadSkyImg (@0x3f0d8);
  // operand == 0 → freeSkyImg, NO skip clear.
  // [vm-parity] BOTH arms end `b #0x3eb4c` (@0x3efbc / @0x3f0e0): the
  // epilogue yields while not skipping. tickMovie case 25 @0x3df50
  // then holds while [ev+0x4e0] (sky loaded) and [ev+0x4e1] != 3 —
  // the four-phase EventMgr_drawSkyImg walk (./sky.js), one step per
  // event render frame; this frame's own render draws phase 0.
  s.effects.push({ type: 'skyImg', mapId: s.mapId, opcode: op, load: operands[0] !== 0 });
  if (operands[0] !== 0) {
    s.skipping = false;
    loadRoP2Sky(s.sky, s.skyHoldByte());
    stepRoP2Sky(s.sky);
    s.skyWait = true;
    s.wait = 'screenFx';
    return 0;
  }
  freeRoP2Sky(s.sky);
  if (s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp26(s, ctx) {
  // opcodes 26
  const {op} = ctx;
  // STAFF ROLL (true-ending credits) — EventMgr_onFunctions
             // case 26 @0x3ef8c: stopSkip + `bl EventMgr_loadStaff
             // @0x3baa4` ONLY, then RETURNS 0 (parks the interpreter).
             // loadStaff arms the busy field `_eventManager[0x4b4] = 1`
             // (0x3bab0; text slot 5 = t/T_S entry 0 @0x3bae0) and the
             // native `EventMgr_tickMovie` case 26 @0x3df10 keeps
             // returning BUSY while `em[0x4b4] != 0`; ONLY
             // `EventMgr_freeStaff @0x3b844` (Text_unloadText(5) +
             // `em[0x4b4] = 0` @0x3b850/0x3b864) releases it — the twin
             // of gameover's slot/0x503/0xFF contract, at RoP2's OWN
             // addresses (RoP3's 0x5c9/0x46120/0x49d48 do NOT carry
             // over). Modelled as wait='credits' (the base tick machine
             // already parks it: vm.js tickNormal/tickSkipping hold the
             // terminal handoff); ONLY resolveCredits() releases it,
             // never a frame yield. Every key/touch while parked is the
             // host's one-frame 15px impulse (`EventMgr_keyStaff
             // @0x395e8`: step := 15, drawStaff resets to 3).
  s.skipping = false;
  s.effects.push({ type: 'staffRoll', mapId: s.mapId, opcode: op });
  s.pendingRequest = { type: 'credits' };
  s.wait = 'credits';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp27(s, ctx) {
  // opcodes 27
  const {operands} = ctx;
  const g = s.game;
  // GameData_setTeamIdx @0x40100 — [round-2 item 6] the arm
  // @0x3ef58-0x3ef80 is op16's: `ldrsb`, C %100, `strb` of the s8.
  g.teamIdx = (toSigned8(operands[0]) % 100) & 0xff;
  s.effects.push({ type: 'teamIdx', mapId: s.mapId, id: g.teamIdx });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp29(s, ctx) {
  // opcodes 29
  const {operands} = ctx;
  const g = s.game;
  // EventMgr_onFunctions case 0x1D @0x3ef08 — the TICK ALARM.
  // Token_get(2): param1 → _iTimerTickTime @0xa132c (MINUTES remaining
  // threshold, s8), param2 → _iTimerTickEvtNum @0xa133c (condition chunk
  // to dispatch when it fires). Written UNCONDITIONALLY (no gating on
  // whether the timer is running). The drawTimer room path (@0x45744,
  // arg 0 only — never mid-minigame) fires it once: remain <=
  // minutes*60000 → disarm both bytes, TimerPause(1), then
  // checkAndDoEvent(255, eventId). See pollTimer().
  const t = g.timer2;
  t.tickAlarmMinutes = toSigned8(operands[0]);
  t.tickAlarmEventId = operands[1] & 0xff;
  s.effects.push({
    type: 'globals', mapId: s.mapId,
    tickAlarmMinutes: t.tickAlarmMinutes, tickAlarmEventId: t.tickAlarmEventId,
  });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp30(s, ctx) {
  // opcodes 30
  const {op, operands} = ctx;
  const g = s.game;
  // EventMgr_setItemScript(op 0x1e) @0x3b050: removeItem(s8
           // type, >199 ignored) + Cursor_setItemCursor(-1, 0) @0x3b078
           // (r0 = mvn(-1), r1 = 0) — the -1 type DISARMS: the cursor
           // mode byte [cursor,#0x12] drops to 0 (the guard clears it
           // for type == -1; nothing stays armed) — then
           // GameData_initUseData @0x41fd0 resets the tuple.
  if (operands[0] <= 199) removeItemRoP2(g, operands[0]);
  s.setItemCursor(-1, 0);
  g.useData = [-1, -1, -1];
  // initUseData @0x42018 re-homes the ACTOR too: _useData+3 := hero.
  g.useDataChar = Number.isInteger(g.heroChar) ? g.heroChar : 0;
  s.effects.push({ type: 'itemScript', mapId: s.mapId, opcode: op, operands });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp31(s, ctx) {
  // opcodes 31
  const {operands} = ctx;
  const g = s.game;
  return s._execOp31Acquire(g, operands[0]);
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp32(s, ctx) {
  // opcodes 32
  const {entry, operands} = ctx;
  const g = s.game;
  return s._execOp32Acquire(g, operands[0], entry);
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp34(s, ctx) {
  // opcodes 34
  const {entry, ins, op, operands} = ctx;
  const g = s.game;
  // EventMgr_setObjScript op34 → DOOR STATE @0x3af10 (jump
            // table base 0x3ae30, cross-checked against
            // FUNCTION_WIDTHS_ROP2[34] = 2): 2 signed operand bytes.
            // op[0] = door index, s8, effective %100 with C-truncation
            // (@0x3af38 magic 0x51EB851F); op[1] = state SELECTOR decoded
            // by `rsbs r1,r1,#1 / movlo r1,#0` = (op[1] === 0) ? 1 : 0
            // (NOT the raw byte). Two writes with the same (index,state):
            // Objects_setDoorState @0x6e3a8 (record +0x0A, tail-calls
            // Cursor_checkObject — a state change re-latches the
            // hotspot; state does NOT gate door hittability in RoP2, it
            // only picks the foot cursor) AND the persistent save bit
            // ((m>49?m-50:m)*10 + index) in _switchDoor (@0x3afa0).
  const index = doorIndexMod100(toSigned8(operands[0]));
  const state = toSigned8(operands[1]) === 0 ? 1 : 0;
  let door = null;
  if (index >= 0) {
    door = s.doorSlot(index, { chunkId: entry.id, offset: ins.offset, opcode: 34 });
    door.state = state;
  }
  // The bank write passes `and r5,r5,#0xff` (@0x3af8c: the u8 of the
  // %100 index) and m = s8 Map_getMapBackImgIdx (@0x3af84) — the ROOM
  // id, not the catalog imageId (mapBackImgIdxOf).
  const m = mapBackImgIdxOf(s.mapsById.get(s.mapId));
  if (Number.isInteger(m)) {
    const bit = mapDoorSwitchBase(m) + (index & 0xff);
    if (bit >= 0 && bit < DOOR_SWITCH_BITS) setSwitchDoor(g, bit, state);
  }
  s.effects.push({ type: 'objScript', mapId: s.mapId, opcode: op, operands, doorIndex: index, doorState: state });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp33(s, ctx) {
  // opcodes 33
  const {op, operands} = ctx;
  const g = s.game;
  // EventMgr_setObjScript @0x3f01c -> @0x3ae40 ->
            // Objects_setMotion @0x6d2b4: kind u8 [0xe], index s8 [0xf],
            // action s8 [0x10] -> desc[0x17], hold s8 [0x11] -> [0x19]
            // (+ [0x1a] := 0); kinds 1/3 only, else return @0x6d2d0.
            // The kind-3 action is the SP_getColX/Y/W/H @0x719e0
            // collision frame the Cursor_checkObject @0x306fc ani phase
            // hit-tests - every sprite pickup consumes its hotspot this
            // way (op33[3,idx,deadAction,0] with an empty
            // collision[action] box). Recorded in game.spriteMotions
            // (RAM: base enterMap clears it, loader default 0) and
            // banked into the raw _switchNPC rows (below). The live
            // desc bytes for the room walk (action + hold + generation)
            // land in game.objMotion for kinds 1 AND 3 (kind 1 is never
            // hit-tested, but Map_drawMap draws its scripted action).
  if (operands.length >= 3) { // always 4 natively (`mov r2,#4` @0x3ae48); defensive only
    const kind = operands[0] & 0xff; // ldrb [0xe]
    const index = toSigned8(operands[1]); // ldrsb [0xf]
    const action = toSigned8(operands[2]); // ldrsb [0x10] -> [0x17]
    // `ldrsb r3,[r4,#0x11]` @0x3ae58 (hold) -> [0x19]: 0 = play once
    // then freeze, 1 = loop (the width table guarantees the 4th byte;
    // a short read falls back to the loader hold, 1 = loop).
    const hold = operands.length >= 4 ? toSigned8(operands[3]) : 1;
    if (kind === 3 && index >= 0) g.spriteMotions[index] = action;
    // Kinds 1/3 only — any other kind returns at @0x6d2d0 unwritten.
    if ((kind === 1 || kind === 3) && index >= 0) s._objSetMotion2(kind, index, action, hold);
    // D1 WRITER: the op33 kind-3 site (`ldrsb [+0xe]; cmp #3` @0x3ae6c)
    // tails `GameData_setSwitchNpc(u8 [0xf], s8 [0x10], s8
    // Map_getMapBackImgIdx)` (@0x3afa4-0x3afc8): row = the ROOM's
    // backdrop slot × 20 + the u8 index, value = the action byte
    // unmasked. [round-2 item 3] The raw bank IS the live store, so
    // every scene drawn on that room shares the row — the native keying
    // (the old per-scene container could not alias them).
    if (kind === 3) {
      const m = mapBackImgIdxOf(s.mapsById.get(s.mapId));
      if (Number.isInteger(m)) {
        const row = mapNpcSwitchSlot(m & 0xff) * NPC_ROWS_PER_MAP + (operands[1] & 0xff);
        setSwitchNpcRow(g, ((row << 16) >> 16), action & 0xff); // s16 row @0x40490
      }
    }
  }
  s.effects.push({ type: 'objScript', mapId: s.mapId, opcode: op, operands });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp35_36(s, ctx) {
  // opcodes 35, 36
  const {op, operands} = ctx;
  // EventMgr_setObjScript (moveXY / show)
  // op36 → Objects_setShow(kind u8 [0xe], index s8 [0xf], [0x10]==1)
  // (@0x3ae14/@0x3aea0): the +0xa byte the painter's draw gate reads.
  if (op === 36 && operands.length >= 3) {
    const kind = operands[0] & 0xff;
    const index = toSigned8(operands[1]);
    const enabled = (operands[2] & 0xff) === 1 ? 1 : 0;
    s.objShow.set(`${kind}:${index}`, enabled);
    if (kind === 4 && index >= 0 && index < s.game.zones.length) {
      s.game.zones[index].enabled = enabled === 1;
    }
  }
  s.effects.push({ type: 'objScript', mapId: s.mapId, opcode: op, operands });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp37_38_39_41_42_43_44_45(s, ctx) {
  // opcodes 37, 38, 39, 41, 42, 43, 44, 45
  const {op, operands} = ctx;
  // EventMgr_setTextScript @0x3e3fc (dispatch @0x3f010): the opcode picks
  // a case of its own 0x25-based jump table (base PC 0x3e434 — ARM jump
  // tables start at PC+8), and the TEXT ID slot differs per case (the
  // last-operand reading lost op37/41/42 their ids — e.g. 116/F0@201
  // op42[3,24,50] shows text 24, box mode 3+5, not 50):
  //   op37 @0x3e4b8: setTextBox(op[0], mode 2); +0xa8=5; op[1] -> scroll
  //   op38 @0x3e4ec: loadImage(u8(op[0]), 1) names ic/IMG_CU_%02d
  //                  into em+0x374 (drawn while the box is up, freed on
  //                  close); +0xac=u8(op[1]) + setPrintPDir(s8(op[1]));
  //                  setTextBox(op[2], 0)
  //   op39 @0x3e520: setTextBoxWithFace(op[2], face=s8(op[0])%10,
  //                  s8(op[0]) -> +0xb3 name id, s8(op[1]) motion @r3);
  //                  +0xac = s8(op[0]) - 100*(s8(op[0])/32)
  //   op41 @0x3e4b8: same as op37
  //   op42 @0x3e588: +0xa8=3; setTextBox(op[1], s8(op[0]) + 5);
  //                  op[2] -> scroll
  //   op43 @0x3e5cc: +0xac=u8(op[0]) + setPrintPDir(s8(op[0]));
  //                  setTextBox(op[1], 0)
  //   op44 @0x3e458: setTextBox(op[0], mode 4); +0xa8=2
  //   op45 @0x3e474: setTextBox(op[0], mode 1); +0xa8=(lcdH-19)/(HEIGHT_HAN+7)
  // The NAME slot byte (0xff = no name box, checked @0x3ca04) drives
  // EventMgr_drawNameBox (0x3b674; ids > 99 take the right-side arm
  // @0x3b764 `cmp #0x64; bhi`); op39's name id is op[0] itself (stored
  // at +0xb3 @0x3e1fc and read @0x3cb6c `ldrb r2,[sl,#0xb3]`).
  // Scroll: op37/41 +0x78 = s8(op[1]), +0x74 = (that == 1) (@0x3e4c8-
  // 0x3e4e8); op42 the same from s8(op[2]) (@0x3e5ac-0x3e5c8). +0x78 > 0
  // makes EventMgr_keyPressedInTextBox @0x3d210 IGNORE the OK key and
  // tickMovie @0x3de58 auto-closes the fully-revealed last page when the
  // byte counts down; +0x74 != 0 routes to the scroll arm @0x3def4. The
  // bytes are published verbatim on dialogue.scroll; the port's OK-tap
  // model stands (the auto page-turn engine of +0x74 boxes is NOT
  // decoded — see .analysis/rop2/sweep-dialogue-select.md; swallowing OK
  // without the engine would strand every scroll script).
  // ASSUMPTION (unchanged): the park on OK is INFERRED (the
  // `EventMgr_tick @0x3f87c` gate `[_eventManager+0x48] != 0` + the
  // setTextScript skip guard `ldrb [+0x17]; bne` @0x3e418 — no direct
  // +0x48 store exists in the EventMgr range). Modelled with the port's
  // EXISTING dialogue machinery — no new mechanism invented here.
  // [vm-parity] Under skip NOTHING is prepared: setTextScript consumes
  // the tokens (getTextScriptToken @0x3e408) and then `ldrb r2,[ev,
  // #0x17]; cmp #0; bne @0x3e470` (@0x3e418-0x3e420) returns before
  // every setTextBox / setTextBoxWithFace — no textbox, no NEW-FACE
  // DSC arm, no name byte; the epilogue then continues (1). The old
  // port built `this.dialogue` anyway and left it standing after the
  // skip ended.
  if (s.skipping) return 1;
  const spec = TEXT_PREP_ROP2[op];
  const textId = operands[spec.idSlot];
  const boxMode = spec.boxMode === '+5' ? toSigned8(operands[0]) + 5 : spec.boxMode;
  // op39 face word: face id = s8(op[0]) truncated %10 (@0x3e564 rsb
  // chain), motion = s8(op[1]) (4th argument, @0x3e570 ldrsb r3) — the
  // RoP1 `face = {a, faceId: a%10, motion, speaker}` convention holds.
  /** @type {any} */ let face = null;
  let profileId = null;
  // Name tag source + side (EventMgr_drawTextFrame @0x3c9e8-0x3ca28 →
  // EventMgr_drawNameBox @0x3b674, r3 = side byte == 1 → LEFT arm,
  // else the right arm x = lcdW-57 @0x3b7a4): op39 reads face slot A
  // (+0xad = 0: name +0xb3, side +0xb1 @0x3cb68), op38/43 the +0xac
  // byte with the EventMgr_setPrintPDir @0x394b0 toggle +0xbd.
  let nameId = null;
  let nameLeft = false;
  if (op === 39) {
    const a = toSigned8(operands[0]);
    const motion = toSigned8(operands[1]);
    profileId = operands[0] & 0xff;
    face = { a, faceId: a % 10, motion, speaker: (a > 100 ? 100 : 0) + ((a % 100) <= 10 ? a % 10 : 10) };
    const slotA = s.setTextBoxWithFace(face.faceId, profileId, motion);
    nameId = slotA.name;
    nameLeft = slotA.side === 1;
    face.side = slotA.side;
    face.slide = slotA.slide;
  } else if (spec.nameSlot !== undefined) {
    const nameByte = operands[spec.nameSlot] & 0xff; // +0xac (255 = none @0x3ca04)
    s.setPrintPDir(toSigned8(nameByte)); // @0x3e50c / @0x3e5e0 (every op38/43, 255 included)
    if (nameByte !== 0xff) {
      profileId = nameByte;
      nameId = nameByte;
      nameLeft = s.printPDir.side === 1;
    }
  }
  const side = nameId === null ? 'none' : nameLeft ? 'left' : 'right';
  const scroll = spec.scrollSlot === undefined ? null
    : { dwell: toSigned8(operands[spec.scrollSlot]), auto: toSigned8(operands[spec.scrollSlot]) === 1 ? 1 : 0 };
  // The op38 close-up image id (u8(op[0]) → ic/IMG_CU_%02d, @0x3e4f0):
  // drawCloseUp paints it while the box is up (Render @0x3fdfc) and
  // initTextBox frees it on close (@0x3a3c0), so it rides the dialogue
  // object and dies with it on every close path (OK/dwell/skip/end).
  const closeupId = spec.closeupSlot === undefined ? null : operands[spec.closeupSlot] & 0xff;
  // Unknown ids are NON-FATAL per pack policy (native getString reads a
  // byte sum past a short bank and the route keeps walking; a halt here
  // would poison the session permanently).
  const rawText = s.mapStringSafe(textId);
  if (rawText === '') s.effects.push({ type: 'textMissing', mapId: s.mapId, textId });
  // `opcode` rides the snapshot so the HOST can re-derive the native
  // per-op page budget (+0xa8: op37/41=5, op42=3, op44=2) and wrap arm
  // (+0xa0 @0x3c5e4-0x3c67c: mode4 -> lcdW-50, op37/41 -> lcdW-40,
  // default -> lcdW-20) exactly like the guest reads +8. `dsc` carries
  // _eventManager+0xbe (the sheet/SKIP/name-tag gate @0x3c858).
  s.dialogue = { rawText, profileId, nameId, nameLeft, mode: boxMode, side, textId, face, scroll, opcode: op, dsc: s.textDsc, closeupId };
  s.effects.push({
    type: 'textbox', mapId: s.mapId, opcode: op, textId, mode: boxMode,
    profileId, faceId: face?.faceId ?? null, scroll,
  });
  s.wait = 'dialogue';
  return 0;
}

/** @param {any} s @param {any} _ctx @returns {any} */
function execOp40(s, _ctx) {
  // opcodes 40
  // EventMgr_releaseAllFaceData @0x3bd60 (dispatch @0x3f004):
         // both face slots take the 0xff template @0x85fd4 (face -1)
  s.releaseFaceSlots();
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp46(s, ctx) {
  // opcodes 46
  const {operands} = ctx;
  // G1 SCENE TRANSITION — EventMgr_onFunctions case 46
            // @0x3f084: `Token_get(1); strh [struct+0xe],
            // [mapToLoad 0xa1606]; mov r0,#0; b epilogue` — ends the
            // event with 0, then `EventMgr_tickEvent @0x3faa0-0x3fab8`
            // reads _mapToLoad >= 0 → `LoadFrame_setLoadWhat(4)` →
            // loader frame `GameFrame_changeLoadRes @0x44c2c`:
            // Map_loadMap(_mapToLoad) + Cursor_initValue +
            // GameFrame_InitValue + GameData_initUseData. The base
            // mirrors that with the RoP1-proven deferred machinery:
            // pendingMapId + a one-tick yield; postDrain enters.
            // The operand is an UNSIGNED byte: the native arm reads it
            // with `ldrb` (@0x3f09c) and zero-extends into the s16
            // `_mapToLoad` store (the op21 dispatch path masks the same
            // way).
  s.pendingMapId = operands[0] & 0xff;
  s.effects.push({ type: 'transition', mapId: s.mapId, targetMapId: operands[0] & 0xff, via: 'op46' });
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} _ctx @returns {any} */
function execOp63(s, _ctx) {
  // opcodes 63
  // Map_setUdada @0x3ebc8 (the real udada op — the route
            // table's old "46/63 pair" was a mislabel of the 0x3f084
            // _mapToLoad store; op46 is the transition; w=0).
            // [vm-parity] `bl Map_setUdada; mov r0,#0` @0x3ebc8-0x3ebcc:
            // op63 ALWAYS returns 0 (never a continue). tickMovie case
            // 63 @0x3dec4 holds while `Map_getUdada() & 0x80 == 0` —
            // the [camera+0x3d] flash counter Map_setUdada @0x5df20
            // zeroes (non-skip only: `ldrb [ev,#0x17]; bne` @0x5df34;
            // + loadEvtSpr(2,0,0,0x12) @0x5df60 and [ev+0x459] := 1)
            // and Map_drawMap @0x5fa28-0x5fa6c walks 0..6 → -1 once per
            // painted frame (stepUdada), freeing EvtSpr id 2 at the end.
            // This frame's own drawMap pass runs right away (v 0 paints
            // nothing), so the script resumes 7 frames later.
  s.effects.push({ type: 'udada', mapId: s.mapId, skipped: s.skipping === true });
  if (s.skipping) {
    s.wait = 'yield'; // setter no-op; [camera+0x3d] stays -1 → not busy
    return 0;
  }
  s.camFx.udada = 0;
  s.loadEvtSpr(2, 0, 0, 0x12);
  s.evtSprFlag = 1;
  s.stepUdada();
  s.wait = 'udada';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp47(s, ctx) {
  // opcodes 47
  const {operands} = ctx;
  const g = s.game;
  // Map_changeMapImage(imageId): raw background swap, no recalc
  // [round-2 item 6] @0x3f06c `ldrsb r0,[+0xe]` then `lsl/asr #0x10`:
  // the id is the SIGNED byte (Map_loadMapImage @0x5dcf4 sprintf's it
  // with "%02d" — operand 200 names mt/IMG_M_-56, never IMG_M_200).
  const imageId = toSigned8(operands[0]);
  g.bgImageId = imageId;
  g.mapInverted = false;
  g.bgInvertCount = 0;
  s.effects.push({ type: 'mapImage', mapId: s.mapId, imageId, resource: `mt/IMG_M_${String(imageId).padStart(2, '0')}` });
  return 1;
}

/** @param {any} s @param {any} _ctx @returns {any} */
function execOp48(s, _ctx) {
  // opcodes 48
  const g = s.game;
  // GameFrame_loadTitleImg — the map-title BANNER, and the ONLY
            // opcode that clears _eventManager+0x370's bit 0x80. Native
            // case body @0x3ec18 writes step 0 (world input OFF: cursor
            // hidden, GameFrame_KeyProc @0x44d78 swallows EVERY key,
            // menu/quick keys included) and RETURNS 0 — parking the
            // interpreter; EventMgr_tickMovie case 48 @0x3df70 keeps
            // blocking until GameFrame_drawTitle @0x43e20 terminates the
            // animation at step 25 (26 render frames; a skip forces -1).
            // (The port's old non-blocking `return 1` was a spec
            // discrepancy settled in _resolved-unknowns [input-gate].)
  g.titleBannerStep = 0;
  s.effects.push({ type: 'titleImg', mapId: s.mapId, bannerStart: true });
  s.wait = 'title';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp53(s, ctx) {
  // opcodes 53
  const {op, operands} = ctx;
  // Map_setMapDelete arm @0x3ac78 (via @0x3ebf4: run + return 1).
  s.setMapDelete(operands[0], operandWord32(operands));
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  return 1; // same-tick continue: never blocks, not even a frame
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp54(s, ctx) {
  // opcodes 54
  const {op, operands} = ctx;
  // Map_setFadeInOUt arm @0x3acac (via @0x3ebd4). op54 CANCELS
  // skip (@0x3ebdc-@0x3ebe8 `movne r2,#0;
  // strbne r2,[em,#0x17]` clears the skip byte BEFORE the @0x3eb4c
  // epilogue reads it, so the return is 0 even under skip. The script
  // then parks on Map_isEffOn for the native 3..21-frame camera-state
  // 16 ramp (tickMovie @0x3dfe4); `screenFx` is the host's established
  // auto-wait lane, while mapFadeWait keeps this owner distinct from
  // EventMgr_procEvt's ptone/mosaic state.
  s.skipping = false;
  s.setMapFadeInOut(operands[0], operands[1], operands[2]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp57(s, ctx) {
  // opcodes 57
  const {op, operands} = ctx;
  // EventMgr_setMosaic arm @0x3ad34 (via @0x3ec04: skip-state
  // epilogue). While skipping the set is instant and the script
  // continues; a==0 clears the level with a one-frame yield; else the
  // script parks on ev[0x4ac] until procEvt finishes (tickMovie @0x3df34).
  s.setMosaic(operands[0], operands[1]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  if (!s.screenFx.active) {
    s.wait = 'yield';
    return 0;
  }
  s.wait = 'screenFx';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp59(s, ctx) {
  // opcodes 59
  const {op, operands} = ctx;
  // EventMgr_setPTone arm @0x3ad5c (via @0x3ec04). While
  // skipping the set is instant and the script continues; otherwise
  // the arm ALWAYS raises busy and the script parks on ev[0x4ac]
  // until procEvt finishes (tickMovie index 59 @0x3df34).
  s.setPTone(operands);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  s.wait = 'screenFx';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp49(s, ctx) {
  // opcodes 49
  const {op, operands} = ctx;
  // Map_setBlind (p2a-screen-effect-ops-unmodelled, F4).
  // `EventMgr_setScreenEffect @0x3aad4` table @0x3aafc idx0 -> arm
  // @0x3ab7c: on = (s8[+0xe]==1), type = s8[+0xf] % 100 (&0xff), tail
  // `b Map_setBlind @0x5c89c` — writes the camera cells [map+0x2d]
  // (covered/blind terminal), [map+0x29] (draw progress), [map+0x27]
  // (ramp count), [map+0x26] (step = type>20 ? 1 : 20/type), [map+0x2c]
  // (eff-on, Map_isEffOn @0x5cfc8) and parks camera state 7 (blind-IN)
  // / 8 (blind-OUT) via Map_setCameraState @0x5c4a8. Script side: the
  // @0x3ec04 arm routes op49 through the @0x3eb4c skip-byte epilogue
  // (0 while not skipping) and tickMovie case 49 @0x3ddf0 parks it on
  // the Map_isEffOn arm @0x3dfe4 until the blind ramp ends.
  s.setBlind(operands[0], operands[1]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp50(s, ctx) {
  // opcodes 50
  const {op, operands} = ctx;
  // Map_setCircleOnOff @0x5cb8c (arm @0x3abc4: on =
  // (s8[+0xe]==1), arg = s8[+0xf]%100 — natively UNREAD by the setter,
  // the iris radius is the constant #0xa written to [map+0x2a]).
  // Non-skip: [map+0x2d] := 0 when on==0, [map+0x2a] := 10,
  // [map+0x29] := 0, [map+0x27] := 10, [map+0x2c] := 1, camera state
  // 14 (on) / 15 (off). Skip: only the [map+0x2d] writes (off clears,
  // on sets — the iris endpoints snap). Epilogue family; tickMovie
  // case 50 @0x3ddf4 = the Map_isEffOn arm @0x3dfe4.
  s.setCircleOnOff(operands[0]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp51(s, ctx) {
  // opcodes 51
  const {op, operands} = ctx;
  // Map_setMapReverse @0x5cc48 (arm @0x3ac0c: on =
  // (s8[+0xe]==1); `ldrb r2,[map+0x36]; cmp r2,r0; strbne r0,[map+0x36]`
  // — write-if-different of the mirror byte. Map_drawMap feeds it to
  // Objects_drawObject @0x6d6b4 (@0x5f32c sprites, @0x5f658 overlays):
  // !=0 draws every object through SP_drawSpriteEff @0x71a20 with p8 =
  // 0x11 -> flip byte 0x11&3 = 1 -> EFFECT_MODE[1] = 8 = H mirror (the
  // normal arm passes action -1 + reverse as extra arg). The ROOM
  // PAINTER mirrors parts when camFx.reverse != 0 (room.js
  // planRoomSprites `reverse` dep). Continue arm @0x3ebf4 (`mov r0,#1`)
  // — op51 does NOT yield. [map+0x36] is cleared by Map_initVar
  // @0x5c42c on every map load.
  s.setMapReverse(operands[0]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp52(s, ctx) {
  // opcodes 52
  const {op, operands} = ctx;
  // cover IN/OUT (arm @0x3ac30: s8[+0xe]==0 -> tail
  // `b Map_SetEffCoverIn @0x5ca2c`, else @0x3add4 ->
  // `b Map_SetEffCoverOut @0x5c988`; BOTH pass r0 = s8[+0x10]%100
  // (ramp count) and r1 = u8[+0xf] (speed/direction byte)). CoverIn
  // clears [map+0x2d] always and NEVER arms under skip (@0x5ca60);
  // CoverOut sets [map+0x2d] under skip (the persistent covered end —
  // pack-1's camera+0x4c twin at pack-2's +0x2d) and otherwise arms
  // camera state 5 with [map+0x2b] = speed and step = idiv(count ->
  // displayed w (+0xc, speed>1) or h (+0xe, speed<=1)). Epilogue
  // family; tickMovie case 52 @0x3ddfc = the Map_isEffOn arm @0x3dfe4.
  s.setCover(operands[0], operands[1], operands[2]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp55(s, ctx) {
  // opcodes 55
  const {op, operands} = ctx;
  // Map_SetEffFlash @0x5cac8 (arm @0x3acdc after the width
  // fix: ONLY [+0xe]/[+0xf] are read — the token @0x3a748 `mov r2,#2`).
  // r0 = s8(op0)%100 &0xff (count), r1 = s8(op1)%100 (mode). Non-skip
  // ONLY (skip = no-op @0x5cae8 bne pop): camera state 3, [map+0x24] =
  // mode, [map+0x27] = count, [map+0x2c] = 1. drawMap @0x5ff34 fills
  // the displayed box [map+8..0xf] with mode color 0=black/1=white/
  // 2=red on EVEN counter frames (@0x5ff38 `tst r3,#1; bne`). Continue
  // arm @0x3ebf4 (`mov r0,#1`) — op55 does NOT yield.
  s.setEffFlash(operands[0], operands[1]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp58(s, ctx) {
  // opcodes 58
  const {op, operands} = ctx;
  // Map_setPinLight @0x5d398 (arm @0x3ad50 — token width 0,
  // the setter reads NO operands: corpus sites are operandless @0x5d3b0
  // non-skip only): [map+0x2c] := 1, [map+0x27] := 0x42 (66 frames),
  // [map+0x29] := 0, Map_loadPinLight @0x5d368 (loads the pinlight art
  // at [camera+0x54]), camera state 20 (drawMap ramp reads progress
  // [map+0x29] @0x5faec). Skip: no-op. The onFunctions arm @0x3ec04
  // FIRST detours @0x3f0f0 EventMgr_stopSkip (op58 is a skip
  // STOP-POINT), then rejoins @0x3ec0c -> setScreenEffect -> epilogue:
  // with skip just cleared the arm ALWAYS returns 0, and tickMovie case
  // 58 @0x3de14 holds it on the Map_isEffOn arm @0x3dfe4 for the
  // 66-frame pinlight ramp.
  s.skipping = false;
  s.setPinLight();
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp60(s, ctx) {
  // opcodes 60
  const {op, operands} = ctx;
  // Map_SetEffShake @0x5df7c (VERIFIER correction: idx11 arm
  // @0x3ada0 `ldrb r0,[+0xe]` -> `b @0x5df7c` — a REAL shake, not the
  // pacing-only stub this file's old comment claimed). Non-skip only
  // (@0x5df98 bne pop): MC_srand(500) @0x7196c, camera state 4,
  // [map+0x27] = u8(op0) frames, [map+0x2c] := 1. procCamera state 4
  // @0x60af0 every frame: UM_Rand(-5,0) -> [map+0x22] (X offset),
  // UM_Rand(-5,5) -> [map+0x23] (Y offset); drawMap adds the two s8
  // bytes to every object origin (@0x5f338/@0x5f664 ldrsb [+0x23],
  // [+0x22]) and the count tail @0x607e4 zeroes both + effOff.
  // Epilogue family; tickMovie case 60 @0x3de1c = the Map_isEffOn arm.
  s.setEffShake(operands[0]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp61(s, ctx) {
  // opcodes 61
  const {op, operands} = ctx;
  // Map_SetEffShakeMove @0x5cb24 (arm @0x3adb8: r0 =
  // u8[+0xe], r1 = u8[+0xf]). Non-skip only (@0x5cb44 bne pop):
  // camera state 19, [map+0x51] := axis (s8: != 0 -> the X-pattern arm
  // @0x60d8c, == 0 -> Y), [map+0x27] := r1*6 frames, [map+0x29] := 0
  // (pattern index), [map+0x2c] := 1. procCamera state 19 @0x6078c:
  // [map+0x22/+0x23] := MAP_SHAKE_PATTERN[@map+0x29] (11 entries
  // -3,-6,-14,-7,-3,0,3,6,14,7,3 @0x8630c), index wraps 0..10,
  // count--; at 0 both offsets := 0 + effOff. Epilogue family;
  // tickMovie case 61 @0x3de20 = the Map_isEffOn arm @0x3dfe4.
  s.setEffShakeMove(operands[0], operands[1]);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp62(s, ctx) {
  // opcodes 62
  const {op, operands} = ctx;
  // Map_setToneAlpha @0x5cd7c (arm @0x3ab34: on =
  // (s8[+0xe]==1), color = UM_ByteToInt32(ev+0xe,1) = words of
  // op[1..4], target = s8(op[5]), duration = s8(op[7]), tail =
  // s8(op[6]) — [sp] arg). Non-skip @0x5cdd8: [map+0x2c] := 1,
  // [map+0x3c] := 1 (tone ACTIVE — also the drawMap paint gate
  // @0x5f954), [map+0x27] := duration (clamped to 2 when target>100,
  // @0x5ce00), [map+0x40] := color word, [map+0x44] := target,
  // [map+0x4f] := tail; on==1: [map+0x3e] := 0, [map+0x3f] (s8 step) :=
  // +target/duration; on==0: [map+0x3e] := target, step := -target/
  // duration; camera state 18 (ramp: [map+0x3e] += step per frame,
  // terminate at 0 count snaps +0x3e to target-or-0 per the s8(step)
  // sign @0x60834). Skip @0x5cdb0: SNAP only — [map+0x3c] := on,
  // [map+0x3e] := on?target:0, color word := on?word:0, [map+0x4f] :=
  // tail; no state. Epilogue family; tickMovie case 62 @0x3de24 = the
  // Map_isEffOn arm @0x3dfe4.
  s.setToneAlpha(operands);
  s.effects.push({ type: 'screenEffect', mapId: s.mapId, opcode: op, operands });
  if (s.skipping) return 1;
  return s._parkCameraArm();
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp56(s, ctx) {
  // opcodes 56
  const {operands} = ctx;
  // EventMgr_onFunctions @0x3ead0 → @0x3eb28: Token_get(1);
            // op[0]==1 → stopSkip + EventMgr_loadFocusLine (@0x3f0e4);
            // else EventMgr_freeFocusLine (@0x3eb48). NO switch write
            // (the situ store is op77 @0x3eb64 — the route comment's
            // "+setSwitchSitu" was a misread; corpus op56 args are 0/1).
            // F4: BOTH paths land in the @0x3eb4c epilogue — the ==1
            // path with skip freshly cleared — so op56 yields one frame
            // while not skipping on both arms (verifier correction).
  if (operands[0] === 1) {
    s.skipping = false; // EventMgr_stopSkip @0x3f0e4
    s.loadFocusLine(); // EventMgr_loadFocusLine @0x3f0e8
  } else {
    s.freeFocusLine(); // EventMgr_freeFocusLine @0x3eb48
  }
  s.effects.push({ type: 'focusLine', mapId: s.mapId, load: operands[0] === 1 });
  if (s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp68_69(s, ctx) {
  // opcodes 68, 69
  const {op, operands} = ctx;
  const g = s.game;
  // ---- switch setters (EventMgr_setSwitch subtypes; apply + continue) ----
  // EventMgr_setSwitch CHAR branch @0x3a908 (ops
            // 0x44/0x45): reads the CURRENT 2-bit row; if
            // s8(value) === current the WHOLE op returns immediately —
            // NO bank write and NO listUpChar mirror (the old port
            // wrote unconditionally). Otherwise setSwitchChar (which
            // mirrors a written 1 into _switchListUpChar when that row
            // is not already 1). POPUP only for op68 AND written value
            // EXACTLY 1: stopSkip + setEvtPopup(1, charId, -1) + sfx.
            // op69 applies the same change guard but never pops.
  const id = toSigned8(operands[0]);
  const value = toSigned8(operands[1]);
  const cur = id >= 0 ? getSwitchChar(g, id) : -1;
  if (id >= 0 && value !== cur) {
    setSwitchChar(g, id, value & 3);
    if (value === 1 && getSwitchListUpChar(g, id) !== 1) setSwitchListUpChar(g, id, 1);
    s.effects.push({ type: 'charReg', mapId: s.mapId, row: id, value });
    if (op === 68 && value === 1) {
      return s._openRoP2Popup(1, { characterRow: id }, { arg: -1 });
    }
  }
  return s._setSwitchReturn(op);
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp71(s, ctx) {
  // opcodes 71
  const {operands} = ctx;
  const g = s.game;
  // event switch [id u16][value s8] — GameData_setSwitchEvent
            // @0x41c14, whose tail @0x41c90 fires the persisted
            // minigame-answer generators exactly when bit 50 latches.
  const id = toSigned16(operands[0], operands[1]);
  const value = toSigned8(operands[2]);
  if (id >= 0) {
    setSwitchEvent(g, id, value);
    if (id === (s.gamePack?.minigames?.answerEventBit ?? 50) && value === 1) {
      s.ensureRop2Answers();
    }
  }
  s.effects.push({ type: 'eventBit', mapId: s.mapId, eventId: id, value, set: value === 1 });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp72_73(s, ctx) {
  // opcodes 72, 73
  const {op, operands} = ctx;
  const g = s.game;
  // EventMgr_setSwitch KEYWORD branch @0x3a8b4+@0x3aa00
            // (ops 0x48/0x49): GUARD 1 — a current row of 2/3 (acquired,
            // possibly read) makes the ENTIRE op a no-op (@0x3a8c8
            // `cmp r0,#0x1000000 / ble`, i.e. cur <= 1 proceeds); the
            // old port wrote anyway and could corrupt a read (3) keyword
            // back to 2. GUARD 2 — s8(value) === current → no write.
            // POPUP only for op72 AND written value EXACTLY 2:
            // stopSkip + setEvtPopup(2, keywordId, -1) + sfx. op73 never
            // pops.
  const id = operands[0] & 0xff; // @0x3a8b8 `ldrb` — UNSIGNED row (0..167)
  const value = toSigned8(operands[1]);
  if (id <= 167) {
    const cur = getSwitchKeyword(g, id);
    if (cur <= 1 && value !== cur) {
      setSwitchKeyword(g, id, value);
      s.effects.push({ type: 'keyword', mapId: s.mapId, id, value });
      if (op === 72 && value === 2) {
        return s._openRoP2Popup(2, { keywordId: id }, { arg: -1 });
      }
    }
  }
  return s._setSwitchReturn(op);
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp74_75(s, ctx) {
  // opcodes 74, 75
  const {op, operands} = ctx;
  const g = s.game;
  // EventMgr_setSwitch PROFILE branch @0x3a9c4 (ops
            // 0x4a/0x4b, ONE operand — no value byte). GUARD: current
            // row > 1 → the whole op is a no-op. Otherwise it writes
            // the hard-coded CONSTANT 2 (`mov r1,#2` @0x3a9e0 — the old
            // port wrote 1, so with the popup live a repeated op74
            // would re-fire forever: 1 <= 1 passes the guard). POPUP for
            // op74: stopSkip + setEvtPopup(3, profileId, -1) + sfx;
            // op75 writes 2 silently.
  const id = toSigned8(operands[0]);
  if (id >= 0 && getSwitchProfile(g, id) <= 1) {
    setSwitchProfile(g, id, 2);
    s.effects.push({ type: 'profileSwitch', mapId: s.mapId, id, value: 2 });
    if (op === 74) {
      return s._openRoP2Popup(3, { profileId: id, characterRow: Math.floor(id / 10) }, { arg: -1 });
    }
  }
  return s._setSwitchReturn(op);
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp76(s, ctx) {
  // opcodes 76
  const {operands} = ctx;
  const g = s.game;
  // selectSwitch (id u8, value s8) → GameData_setSelectSwitch
  setSwitchSelect(g, operands[0], toSigned8(operands[1]));
  s.effects.push({ type: 'selectSwitch', mapId: s.mapId, id: operands[0], value: toSigned8(operands[1]) });
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp77(s, ctx) {
  // opcodes 77
  const {operands} = ctx;
  const g = s.game;
  // EventMgr_onFunctions @0x3eb24 → @0x3eb64: Token_get(2),
            // ldrb id = operands[0], ldrsb value = operands[1],
            // GameData_setSwitchSitu @0x41b8c (bit-packed; 1 → set,
            // else clear). The situ bank feeds cond code 8 gates.
  const situValue = toSigned8(operands[1]);
  setSwitchSitu(g, operands[0], situValue);
  // D3 WRITER: @0x41b8c tails `b setEachSituSwitch(Map_getMapIndex,
  // 1|0)` (@0x41bdc / @0x41c08) — the LAST situ write value per map in
  // the 7-byte _switchEachMapSitu @0xa1608 (bit index = s8 of the scene
  // header byte 3, the port's rop2RoomId = Map_getMapIndex @0x5d204).
  // Room ids past 55 land on a NEGATIVE s8 row natively: unaddressable,
  // skipped (named, not clamped — see state2.setEachMapSitu).
  setEachMapSitu(g, toSigned8(s.rop2RoomId ?? s.mapId), situValue);
  s.effects.push({ type: 'situSwitch', mapId: s.mapId, id: operands[0], value: situValue });
  // [vm-parity] `mov r0,#0` @0x3eb84: op77 ALWAYS yields one frame
  // (tickMovie has no case 77 — `cmp #0x4a` @0x3dd20 → not busy).
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp70(s, ctx) {
  // opcodes 70
  const {op, operands} = ctx;
  const g = s.game;
  // ---- persistent ending unlock (op70 @0x3a964): setSwitchEndOn + quicksave ----
  // GameData_setSwitchEndOn(id) → 4-byte LSB bank +
            // QuikSave_OnMsgOpen(1). EventMgr_stopSkip is called
            // UNCONDITIONALLY first (@0x3a964) — ending unlock is a skip
            // stop-point (a quicksave frame swap, not an _evtNtPopup:
            // no wait='popup' here, the existing quicksavePrompt
            // effect stays the host seam).
  s.skipping = false;
  const endingId = operands[0] & 0xff; // `ldrb r0,[r3,#0xe]` @0x3a96c
  const isNew = s._setSwitchEndOnRoP2(endingId);
  // QuikSave_OnMsgOpen(1) @0x45b08 -> GameFrame_PlaytimePause(1) @0x45b48
  // folds now-anchor into _lPlayTime and sets [gameFrame+0x38]=1; the
  // audio-only MainFrame_GameHide/ShowNotifySM (@0x45b70..0x45b90) and
  // EventMgr_Render's PlaytimePause(0) resume (@0x3fcd0) do not fold
  // again before SysMenu_ProcessSave step 2 reads _lPlayTime (@0x415e0).
  if (!s._playtimePausedByModal) {
    s._accrueOp70PlaytimeTail(g);
  }
  s.effects.push({ type: 'ending', mapId: s.mapId, endingId, unlocked: true, isNew });
  if (isNew) s.effects.push({ type: 'profileSave', mapId: s.mapId, endings: [...s.profile.endings] });
  s.effects.push({ type: 'quicksavePrompt', mapId: s.mapId, endingId });
  return s._setSwitchReturn(op);
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp21(s, ctx) {
  // opcodes 21
  const {operands} = ctx;
  // ---- op21: park + condition-chunk dispatch (auto yield, resumed in
  //      postDrain — NOT a host-response wait and NOT show-text) ----
  // DISPATCH CONDITION CHUNK N (park) @0x3ec78 — NOT show-text.
            // `ldr r3,[r4,r5]; mov r0,r1; mov r2,#1; add r1,r3,#0xe;
            // bl Token_get @0x56598; mov r0,#0; b 0x3eb5c` reads ONE
            // operand byte into `_eventManager+0xe` and RETURNS 0 (no
            // setTextScript/setTextBox on the path — the `SHOW TEXT`
            // label came from the off-column dump; text is shown by ops
            // 37-45). Returning 0 stops `EventMgr_doInterpreteScript
            // @0x3f170`; the next `EventMgr_tickEvent @0x3fa04` samples
            // `ldrsb [+8] @0x3fa24`, `cmp #0x15 @0x3fa30` → `beq`:
            // `bl initTemp @0x3bcbc` (clears the one-shot latch + resets
            // the queue → the parked script tail is DISCARDED), then
            // `ldrb r1,[r5,#0xe] @0x3fa50` (UNSIGNED operand) +
            // `mvn r0,#0 @0x3fa54` → `bl checkAndDoEvent @0x3f938
            // @0x3fa58`, i.e. checkAndDoEvent(-1, (u8)operand): the -1
            // becomes the 0xFF trigger byte (cond-10 triggerKindEq reads
            // it via `strb r0,[r2] @0x3f950`). The `cmp #0x14 @0x3fa28 →
            // MiniGame_LoadMiniGame` arm one compare up is op20, the
            // identical shape the port already ported. So the hand-off
            // resumes from `postDrain`, NEVER inline: the running chunk
            // still owns funcQueue at execute() time, so dispatchEvent
            // there would throw `event busy` (vm.js:1044). Corpus: 112
            // sites / 38 scenes, ALL chunk-final (the park shape);
            // operands are small condition-CHUNK ids, all in-range for
            // their scene.
  s.pendingEventDispatch = operands[0] & 0xff; // ldrb @0x3fa50 — UNSIGNED
  // [vm-parity] The op21 BODY itself touches NO queue (Token_get(1) +
  // mov r0,#0 @0x3ec78-0x3ec8c): the running chunk stays queued
  // through the parked frame. The NEXT tickEvent frame runs `bl
  // initTemp @0x3bcbc` (`bl Queue_reset` @0x3bd04) BEFORE
  // checkAndDoEvent (@0x3fa30 cmp #0x15 → @0x3fa4c → @0x3fa58):
  // reset-then-dispatch. The port mirrors that ordering in
  // tickNormal/tickSkipping — the queue drops when the parked yield is
  // serviced, immediately before the postDrain dispatch — so a
  // hypothetical in-chunk tail or queued follower still never drains.
  s.effects.push({
    type: 'eventDispatch', mapId: s.mapId,
    eventId: s.pendingEventDispatch, trigger: ROP2_TRIGGER_ENTRY,
  });
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp64_65(s, ctx) {
  // opcodes 64, 65
  const {entry, ins, op, operands} = ctx;
  // EventMgr_setSelect @0x3c690 (dispatch @0x3ebb8): `cmp r0,#0x40` —
  // op64 reads 8 tokens and builds 3 bars, op65 reads 6 tokens and
  // builds 2 bars (loop count r6=3/2, labels from operands[2..],
  // @0x3c71c-0x3c74c). Operands[0] is the answer timer in seconds
  // (0 → none, @0x3c7fc: ms = s*1000), operands[1] the body text
  // (setTextBox @0x3c710). The TRAILING operands (one id per option)
  // are the select-switch ids a confirmed choice writes
  // (EventMgr_KeyPressed @0x3d3b4-0x3d3d4 → GameData_setSelectSwitch
  // @0x406f8; corpus pairing: scene 8 C15 gates (14,15) sit exactly at
  // 8/F5 op65[15,19,20,21,14,15] operands[4..5]).
  const choiceCount = op === 64 ? 3 : 2;
  // operand[0] is the answer timer in SECONDS, read SIGNED (@0x3c7fc
  // `lsl #0x18 / asr #0x8`): 0 → untimed (SEL+0x18 := 0xffff, limit
  // -1000), 128..255 → NEGATIVE → also untimed (the old unsigned read
  // would have armed a multi-minute clock), 1..127 → timed (all 25
  // corpus timed selects: exactly 15 → 15000 ms via `mul r0,r2,#0x3e8`
  // @0x3c80c). EventMgr_STimerOn @0x3a484 arms limit/accum/paused; the
  // port clocks it in VM game time (advanceGameTime), and the row
  // geometry/fade/expiry tables come from the FROZEN
  // src/render/rop2/select.js — never re-typed here.
  const timerSeconds = toSigned8(operands[0]);
  const timerTotalSec = timerSeconds;
  const timed = timerTotalSec > 0;
  const bodyTextId = operands[1];
  const labels = operands.slice(2, 2 + choiceCount);
  const selectIds = operands.slice(2 + choiceCount);
  const rawBody = s.mapStringSafe(bodyTextId);
  const options = labels.map(/** @param {any} labelTextId @returns {any} */ (labelTextId) => ({ labelTextId, labelText: s.mapStringSafe(labelTextId), questId: null }));
  s.dialogue = {
    rawText: rawBody, profileId: null, mode: 0, side: 'none',
    textId: bodyTextId, face: null, opcode: op, fromSelect: true, closed: false,
  };
  s.selectGen += 1;
  s._selectMidFrameOffsetMs = 0;
  s._selectRenderPrechargedMs = 0;
  const selectAnchor = timed ? s._sampleWallClockNow() : null;
  s._lastCallClockAnchors.selectAt = selectAnchor;
  const selectId = `select:${s.mapId}:${entry.id}:${ins.offset}:${s.selectGen}`;
  s.select = {
    bodyTextId, options, selectIds, timerSeconds: timerTotalSec,
    timerTotalSec, timerLimitMs: timed ? timerTotalSec * 1000 : -1000,
    timerElapsedMs: 0, timerPaused: false,
    displaySeconds: timed ? timerTotalSec : -1,
    closePhase: 0,
    selected: 0, id: selectId, gen: s.selectGen, opcode: op,
    confirmed: false, confirmedIndex: null, questId: null,
    firstDrawDone: false,
    timerAnchorMs: selectAnchor,
  };
  s.skipping = false; // @0x3ebc0 stopSkip right after setSelect
  s.effects.push({
    type: 'select', mapId: s.mapId, bodyTextId, options, selectIds,
    timerSeconds: timerTotalSec, timerTotalSec, timed,
    selectId, gen: s.selectGen, opcode: op,
  });
  s.wait = 'select';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp20(s, ctx) {
  // opcodes 20
  const {entry, ins, op, operands} = ctx;
  // minigame start (S01-02): `EventMgr_onFunctions @0x3ec94-@0x3ecac`
            // copies the two operands (`Token_get(..., &ev[0xe], 2)` @0x3eca4)
            // and returns 0 (`mov r0,#0; b @0x3eb5c` @0x3eca8-@0x3ecac),
            // leaving [ev+8]==0x14 and the script parked so `EventMgr_tickEvent
            // @0x3fa90-@0x3fa98` returns busy=1 and `EventMgr_Render @0x3fb64`
            // renders the parse frame (`Map_drawMap @0x3fbb8`, `drawFocusLine
            // @0x3fd8c`, `drawEffSprite`). The NEXT callback enters
            // `EventMgr_tickEvent`'s op20 arm (`@0x3fa24 cmp #0x14 -> @0x3fa6c
            // -@0x3fa80`, `_servicePendingMinigame`), handing off BOTH signed
            // operand bytes to `MiniGame_LoadMiniGame @0x67ce0` and running
            // `EventMgr_initTemp @0x3bcbc` before returning 0.
  const slot = toSigned8(operands[0]);
  const backImgIdx = toSigned8(operands[1]); // 255 -> -1
  if (!Number.isInteger(slot) || slot < 0 || slot > 9) {
    s.halt({
      message: `Game(rop2): minigame slot ${slot} outside 0..9 at map ${s.mapId} chunk ${entry.id} offset ${ins.offset}`,
      chunkId: entry.id, offset: ins.offset, opcode: op,
    });
  }
  s.pendingMinigame = { slot, backImgIdx };
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp15(s, ctx) {
  // opcodes 15
  const {operands} = ctx;
  const g = s.game;
  // GAMEOVER @0x3ed9c: id = arg % 100 (quotient discarded),
            // setSwitchEndOn(id) then GameFrame_loadGameOver. The
            // onFunctions body @0x3eda0 calls EventMgr_stopSkip first —
            // a game-over always cancels an in-progress fast-forward.
  s.skipping = false;
  // [round-2 item 6] `ldrsb r3,[r6,#0xe]` @0x3edbc, C-truncating %100
  // (@0x3edc0-0x3edd8), `and r3,#0xff` @0x3eddc: id = u8(s8(op) % 100)
  // — operand 200 (s8 -56) is id 200, not 0.
  const endingId = (toSigned8(operands[0]) % 100) & 0xff;
  // [round-2 item 1] GameData_setSwitchEndOn @0x40c80 itself carries the
  // `cmp r0,#0x19; beq → setClearCnt(1)` tail (@0x40ca4/@0x40cc4), so a
  // GAMEOVER with id 25 raises _iClearCnt exactly like op70's unlock.
  const isNew = s._setSwitchEndOnRoP2(endingId);
  if (isNew) s.effects.push({ type: 'profileSave', mapId: s.mapId, endings: [...s.profile.endings] });
  g.gameOverId = endingId; // freeGameOver derives reset for id in [3,9]
  // Native op15 @0x3ed9c keeps id = arg % 100 ONLY: the quotient is
  // discarded by `strb id,[r6,#0x45e] @0x3ede4` (no reader anywhere).
  s.pendingRequest = { type: 'gameover', id: endingId };
  s.effects.push({ type: 'gameover', mapId: s.mapId, gameOverId: endingId, endingId });
  s.wait = 'gameover';
  return 0;
}

/** @type {any} */
const OP_HANDLERS = {
  0: execOp0,
  1: execOp1_2_3_7_8,
  2: execOp1_2_3_7_8,
  3: execOp1_2_3_7_8,
  4: execOp4_6,
  5: execOp5_66_67,
  6: execOp4_6,
  7: execOp1_2_3_7_8,
  8: execOp1_2_3_7_8,
  9: execOp9,
  10: execOp10,
  11: execOp11_12_13_14,
  12: execOp11_12_13_14,
  13: execOp11_12_13_14,
  14: execOp11_12_13_14,
  15: execOp15,
  16: execOp16,
  17: execOp17,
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
  28: execOp28,
  29: execOp29,
  30: execOp30,
  31: execOp31,
  32: execOp32,
  33: execOp33,
  34: execOp34,
  35: execOp35_36,
  36: execOp35_36,
  37: execOp37_38_39_41_42_43_44_45,
  38: execOp37_38_39_41_42_43_44_45,
  39: execOp37_38_39_41_42_43_44_45,
  40: execOp40,
  41: execOp37_38_39_41_42_43_44_45,
  42: execOp37_38_39_41_42_43_44_45,
  43: execOp37_38_39_41_42_43_44_45,
  44: execOp37_38_39_41_42_43_44_45,
  45: execOp37_38_39_41_42_43_44_45,
  46: execOp46,
  47: execOp47,
  48: execOp48,
  49: execOp49,
  50: execOp50,
  51: execOp51,
  52: execOp52,
  53: execOp53,
  54: execOp54,
  55: execOp55,
  56: execOp56,
  57: execOp57,
  58: execOp58,
  59: execOp59,
  60: execOp60,
  61: execOp61,
  62: execOp62,
  63: execOp63,
  64: execOp64_65,
  65: execOp64_65,
  66: execOp5_66_67,
  67: execOp5_66_67,
  68: execOp68_69,
  69: execOp68_69,
  70: execOp70,
  71: execOp71,
  72: execOp72_73,
  73: execOp72_73,
  74: execOp74_75,
  75: execOp74_75,
  76: execOp76,
  77: execOp77,
};

  /** @param {any} A @param {any} speaking @param {any} frameOdd @returns {any} */
function rop2FaceFrameSlotA(A, speaking, frameOdd) {
    if (A && A.face >= 0 && A.face <= 9) {
      if (speaking) A.motionCur = A.motion;
      else if (A.motionCur % 2 === 1) A.motionCur = A.motion + 1;
      const left = A.side === 1;
      /** @type {any} */ const draw = {
        slot: 'A', face: A.face, enter: A.enter, action: A.motionCur + (left ? 11 : 0),
        dx: A.slide * (left ? -5 : 5), dy: 3 * A.slide, overlay: null, cellStep: false,
      };
      if (A.flag !== 0) A.flag = -1;
      else if (A.slide !== 0) draw.overlay = left ? 11 : 0;
      else A.flag = -1;
      if (A.motionCur % 2 === 1 || frameOdd) {
        draw.cellStep = true;
        if (A.slide > 0) A.slide -= 1;
      }
      return draw;
    }
    return null;
  }

  /** @param {any} B @param {any} frameOdd @returns {any} */
function rop2FaceFrameSlotB(B, frameOdd) {
    if (B && B.face >= 0 && B.face <= 9) {
      let action = B.motion & 0xff;
      if (action & 1) action = (action + 1) & 0xff;
      const left = B.side === 1;
      const draw = {
        slot: 'B', face: B.face, enter: B.enter, action: action + (left ? 11 : 0),
        dx: B.slide * (left ? -5 : 5), dy: 3 * B.slide, overlay: left ? 11 : 0, cellStep: frameOdd,
      };
      if (frameOdd && B.slide <= 1) B.slide += 1;
      return draw;
    }
    return null;
  }

/** @param {any} s @param {any} fx @returns {any} */
function rop2StepCameraFxCountdown(s, fx) {
    switch (fx.state) {
      case 3: // flash (shared ramp; no terminal flag)
        if (s._cameraCountDown()) s._cameraTermin();
        return true;
      case 5: // cover-out: count-- only (the shared @0x60d20 decrement).
        // [round-2 item 4] [map+0x29] is NOT a procCamera cell here: Map_drawMap
        // paints with it and increments it AFTER the paint (@0x601c4-0x601d4),
        // see _drawMapPostPass.
        if (s._cameraCountDown()) s._cameraTermin(1); // @0x60b8c covered
        return true;
      case 6: // cover-in: count-- only (@0x5fe34 paints with [map+0x27])
        if (s._cameraCountDown()) s._cameraTermin(0);
        return true;
      case 7: // blind-in: count-- only; drawMap's post-paint increment
        // (@0x5fe00-0x5fe0c) owns [map+0x29] (_drawMapPostPass).
        if (s._cameraCountDown()) s._cameraTermin(1);
        return true;
      case 8: // blind-out: count-- (@0x5fd70 paints with [map+0x27])
        if (s._cameraCountDown()) s._cameraTermin(0);
        return true;
      default:
        return false;
    }
  }

/** @param {any} s @param {any} fx @returns {any} */
function rop2StepCameraFxRamp(s, fx) {
    switch (fx.state) {
      case 14: // circle-in @0x60994: a frame that starts with [+0x27] <= [+0x29]
        // (`cmp r1,r2; bls` @0x609bc) is the terminal (covered @0x60eb8);
        // otherwise [+0x29]++ — count+1 procCamera frames in all.
        // ORIGINAL-BUG P2-S04-09: Map_procCamera @0x609bc ends circle close at count 10 with radius 100 left, abruptly jumping to covered
        if ((fx.count & 0xff) <= (fx.progress & 0xff)) s._cameraTermin(1);
        else fx.progress = (fx.progress + 1) & 0xff; // @0x609c8
        return true;
      case 15: // circle-out @0x60ab8: [+0x27] == 0 → effOff (@0x60ae0, no
        // decrement); else [+0x27]-- (paint uses [map+0x27] @0x5fc88).
        if ((fx.count & 0xff) === 0) s._cameraTermin();
        else fx.count = (fx.count - 1) & 0xff; // @0x60ae8
        return true;
      case 16: // map fade in/out @0x60924
        return s.stepMapFade();
      case 18: // tone-alpha @0x60d68
        s._stepToneAlpha();
        return true;
      case 20: // pinlight @0x60748: [+0x27] == 0 → effOff (@0x60770, no
        // decrement); else [+0x27]--, [+0x29]++ (the draw ramp @0x60784).
        if ((fx.count & 0xff) === 0) { s._cameraTermin(); return true; }
        fx.count = (fx.count - 1) & 0xff; // @0x6077c
        fx.progress = (fx.progress + 1) & 0xff; // @0x60784
        return true;
      default:
        return false;
    }
  }

/** @param {any} s @param {any} fx @returns {any} */
function rop2StepCameraFxShake(s, fx) {
    switch (fx.state) {
      case 4: { // shake @0x60af0: fresh UM_Rand pair per frame, then the
        // shared count tail @0x607e4 (offsets zero when the 0-frame is read).
        fx.shakeX = s.rng(-5, 0); // UM_Rand(r0=-5, r1=0) @0x60b18
        fx.shakeY = s.rng(-5, 5); // UM_Rand(r0=-5, r1=5) @0x60b2c
        if (s._cameraCountDown()) {
          fx.shakeX = 0; fx.shakeY = 0; // @0x607f8/@0x607fc
          s._cameraTermin();
        }
        return true;
      }
      case 19: { // shake-move @0x6078c: pattern[idx] into the axis cell,
        // idx wraps at >11, then the shared count tail.
        const v = MAP_SHAKE_PATTERN_ROP2[fx.progress & 0xff] ?? 0;
        if (fx.shakeMoveAxis !== 0) fx.shakeX = v; else fx.shakeY = v; // @0x607c8/@0x60da0
        const next = (fx.progress + 1) & 0xff;
        fx.progress = next > 0xb ? 0 : next; // @0x607dc movhi/strbhi (#0xb wrap)
        if (s._cameraCountDown()) {
          fx.shakeX = 0; fx.shakeY = 0; // @0x607f8/@0x607fc
          s._cameraTermin();
        }
        return true;
      }
      default:
        return false;
    }
  }

export class RoP2GameSession {
  /** @type {any} */ _activeWallNowFn;
  /** @type {any} */ _chapterMidFrameOffsetMs;
  /** @type {any} */ _evtSprOrder;
  /** @type {any} */ _evtSprSeq;
  /** @type {any} */ _frameHeadAt;
  /** @type {any} */ _hostWallNowFn;
  /** @type {any} */ _lastCallClockAnchors;
  /** @type {any} */ _lastTimerPollDispatched;
  /** @type {any} */ _lastTimerPollRemainMs;
  /** @type {any} */ _loaderReplay;
  /** @type {any} */ _mainFramePreStepped;
  /** @type {any} */ _minigameResumedTimerThisCall;
  /** @type {any} */ _objMotionGen;
  /** @type {any} */ _playtimeMidFrameOffsetMs;
  /** @type {any} */ _playtimePausedByModal;
  /** @type {any} */ _preSteppedFrameTail;
  /** @type {any} */ _roomTimerPaintRemainMs;
  /** @type {any} */ _roomTimerRenderPrechargedMs;
  /** @type {any} */ _rop2Text;
  /** @type {any} */ _selectMidFrameOffsetMs;
  /** @type {any} */ _selectRenderPrechargedMs;
  /** @type {any} */ _skipDrain;
  /** @type {any} */ _timerArmGen;
  /** @type {any} */ _timerExpiryPaint;
  /** @type {any} */ camFx;
  /** @type {any} */ core;
  /** @type {any} */ cursorBlock;
  /** @type {any} */ cursorItem;
  /** @type {any} */ cursorMoveWait;
  /** @type {any} */ delayTicks;
  /** @type {any} */ dialogue;
  /** @type {any} */ effects;
  /** @type {any} */ endingLayout;
  /** @type {any} */ entrySettle;
  /** @type {any} */ error;
  /** @type {any} */ ev45a;
  /** @type {any} */ evtSpr;
  /** @type {any} */ evtSprCount;
  /** @type {any} */ evtSprFlag;
  /** @type {any} */ evtSprResolver;
  /** @type {any} */ faceEnterGen;
  /** @type {any} */ faceSlots;
  /** @type {any} */ fgiRgb;
  /** @type {any} */ focusLine;
  /** @type {any} */ focusLineResolver;
  /** @type {any} */ funcQueue;
  /** @type {any} */ game;
  /** @type {any} */ gameFrameCount;
  /** @type {any} */ gamePack;
  /** @type {any} */ gameTimeMs;
  /** @type {any} */ imageDims;
  /** @type {any} */ loaderGeneration;
  /** @type {any} */ mapDelete;
  /** @type {any} */ mapFade;
  /** @type {any} */ mapFadeWait;
  /** @type {any} */ mapId;
  /** @type {any} */ mapsById;
  /** @type {any} */ minigameBackImgIdx;
  /** @type {any} */ minigameSlot;
  /** @type {any} */ mosaic;
  /** @type {any} */ nativeWaitAck;
  /** @type {any} */ objShow;
  /** @type {any} */ onSelectCommitKey;
  /** @type {any} */ onSetItemCursor;
  /** @type {any} */ onTimerAlarm;
  /** @type {any} */ op21HandoffFrame;
  /** @type {any} */ patchPolicy;
  /** @type {any} */ pendingEventDispatch;
  /** @type {any} */ pendingLoader;
  /** @type {any} */ pendingMapId;
  /** @type {any} */ pendingMinigame;
  /** @type {any} */ pendingRequest;
  /** @type {any} */ playTimePaused;
  /** @type {any} */ popup;
  /** @type {any} */ printPDir;
  /** @type {any} */ profile;
  /** @type {any} */ ptone;
  /** @type {any} */ rng;
  /** @type {any} */ rop2Options;
  /** @type {any} */ rop2RoomId;
  /** @type {any} */ screenFx;
  /** @type {any} */ scriptGeometry;
  /** @type {any} */ select;
  /** @type {any} */ selectRetiredThisFrame;
  /** @type {any} */ skipping;
  /** @type {any} */ sky;
  /** @type {any} */ skyHoldByte;
  /** @type {any} */ skyWait;
  /** @type {any} */ textDsc;
  /** @type {any} */ textFaceByte;
  /** @type {any} */ wait;

  /** @param {any} [options] */
  constructor(options = {}) {
    this.core = createRoP2Core(this, options); this.resetTransient();
    if (!this.gamePack || this.gamePack.id !== 2) {
      throw new TypeError('RoP2GameSession: requires the RoP2 pack (gamePack.id === 2)');
    }
    this._initRop2CoreFields(options);
    extendRoP2State(this.game);
    this._initRop2SessionFields();
    this._initRop2EffectFields(options);
    this._initHostClockFields();
  }

  /** @param {any} options @returns {any} */
  _initRop2CoreFields(options) {
    // VM-owned game time (ms). The native clocks read MC_knlCurrentTime
    // @0x79b6c (wall-clock); the port advances this ONLY through
    // `tick(deltaMs)` / `advanceGameClock` / `advanceGameTime`, so skip-drive
    // and tick-acceleration move the chapter timer and the select countdown
    // honestly and a QA lane can expire them deterministically.
    this.gameTimeMs = 0;
    this.patchPolicy = options.patchPolicy ?? options.policy ?? null;
    this.onTimerAlarm = typeof options.onTimerAlarm === 'function' ? options.onTimerAlarm : null;
    // ME-3 one-shot: the entry-sampled remain (<= 0) of the render-path poll
    // that expired the chapter timer, painted as 00:00:00 by the next overlay
    // pass (native draws the digits BEFORE the @0x457c0 expiry tail in the
    // SAME drawTimer call). Session-level, never saved: the host consumes it
    // via takeTimerExpiryPaint(); a fresh op28 arm clears it.
    this._timerExpiryPaint = null;
    this._roomTimerPaintRemainMs = null;
    // `_eventManager+0xbe` DSC fade counter: EventMgr_initValue @0x3e70c
    // writes 0 per map load; ONLY the setTextBoxWithFace empty-slot-A arm
    // @0x3e1f8 writes 2 (the first face of an event); every
    // EventMgr_drawTextFrame call decays it by one (@0x3c9ac-0x3c9c0,
    // boot.paintDialogue). It fades the DSC sheet (60-20n %) and the name
    // tag (80-20n %) in — it never gates them (the gate is the mode<=1 flag).
    this.textDsc = 0;
    this.textFaceByte = null; // legacy mirror of face slot A's name byte (+0xb3)
    // Face slots A (+0xae..0xb4) / B (+0xb5..0xbb): {face, motion, motionCur,
    // side, slide, name, flag} or null (face byte -1). Emptied by
    // EventMgr_releaseFaceAll @0x3bc40 (event end @0x3f900, initTemp
    // @0x3bd0c, initValue @0x3e71c) and op40 releaseAllFaceData @0x3bd60.
    this.faceSlots = [null, null];
    // EventMgr_setPrintPDir @0x394b0 state: +0xbc last dir byte, +0xbd side
    // (1 = left tag). EventMgr_resetPrintPDir @0x39500 (-1/-1) runs at every
    // EventMgr_checkAndDoEvent @0x3f954.
    this.printPDir = { last: -1, side: -1 };
    // Synthetic frame index; its bit 0 mirrors MainFrame[0] parity, which
    // gates the select close-phase increment (@0x3dc00 `tst r3,#1`).
    this.gameFrameCount = 0;
    this._playtimePausedByModal = false;
    this.rng = typeof options.rng === 'function' ? options.rng : defaultRop2Rng();
    this.scriptGeometry = ROP2_GEOMETRY;
    // 4-byte / 30-ending persistent profile bank (registry endings layout).
    this.endingLayout = {
      bankBytes: this.gamePack?.endings?.bankBytes ?? 4,
      maxId: this.gamePack?.endings?.maxId ?? 29,
    };
    this.profile = createProfile({}, this.endingLayout);
    this.profile.didAgreeSmsCnt = 0;
    // Pack-owned option RAM — the live `_iOptionSel @0xa1854` mirror (EIGHT
    // bytes, OptMenu_setFirst @0x4681c defaults). Only bytes 0..6 persist
    // ("sob" bytes 0..6, OptMenu_saveFile @0x466b0 `cmp r3,#7`); index 7 is
    // the inert 게임데이터관리 cursor row (RAM-only, never persisted, never
    // applied). Lives HERE and not in src/game/profile.js: that file's
    // 5-option DEFAULT_OPTIONS is RoP1's OptionMenu_FirstSetting @0x5b370
    // shape — correct for RoP1 and byte-frozen — so RoP2 keeps its own
    // vector and exports the persisted 7 itself (exportProfile below).
    // `this.profile.options` stays the untouched RoP1-shaped construction
    // vestige; nothing RoP2 reads options from it.
    this.rop2Options = Array.from(OPTION_DEFAULTS);
  }

  _initRop2SessionFields() {
    // G7: `_iCurPlayerIdx @0x97fa4` is 0 after `GameFrame_newGame @0x45954
    // @0x45974` (strb #0) — the hero/POV char starts at char 0, and the
    // item-use actor `_useData+3` mirrors it (initUseData @0x42018). The
    // old -1 sentinel was an engine invention with no native counterpart.
    this.game.heroChar = 0;
    this.game.useDataChar = 0;
    this.rop2RoomId = null;
    this._rop2Text = null;
    this.minigameSlot = null;
    this.minigameBackImgIdx = null;
    this.pendingMinigame = null;
    // op21 park-and-dispatch latch (@0x3ec78): the condition-chunk id stashed
    // by a yielding op21 and consumed by postDrain (initTemp resets it, so the
    // latch is one-shot).
    this.pendingEventDispatch = null;
    // S01-V01: EventMgr_tickEvent @0x3fa4c-0x3fa68 returns 0 on the frame that
    // services op21 even when checkAndDoEvent (@0x3fa58) ran a child's first
    // batch, so EventMgr_Render @0x3fb60-0x3fb64 skips drawing that frame.
    this.op21HandoffFrame = false;
    // N2 — the [_eventManager+0x45a] byte (banked by op24's SM_ReleaseBgSnd
    // path, read by the post-drain tickEvent for the setLoadWhat 4 -> 5
    // override). Session-side, NOT game state: it is interpreter struct, so
    // it never enters checkpoints/snapshots of the run banks.
    this.ev45a = 0;
    this.pendingLoader = null;
    this.playTimePaused = false; // GameFrame struct +0x38 (GameFrame_PlaytimePause @0x42f98)
    // Event effect layer (opening-cinematic.md): EvtSpr slots (ev+0x3c8/
    // +0x410, loadEvtSpr 0x3e7b4), the 0x459 play latch, the ptone
    // (0x4a4..0x4ae) + mosaic (0x4b1..0x4b3) cells with their busy/kind pair
    // (0x4ac/0x4b0), and the map-side delete (0x3b/0x48) + fade
    // (0x4c/0x4d/0x48/0x2c/0x50/0x27) cells. All interpreter struct:
    // session-side, never checkpointed (native quicksave holds banks only).
    // The resolver answers record-existence + maxFrame per EVT id (boot
    // injects the manifest-backed one); resolver-less sessions fail closed
    // (unloaded slots: counted, never drawn, op12-matchable — the native
    // missing-file shape at 0x3be7c).
    this.evtSpr = [null, null];
    this.evtSprCount = 0; // ev[0x458]: load index / occupancy
    this.evtSprFlag = 0;
  }

  /** @param {any} options @returns {any} */
  _initRop2EffectFields(options) {
    // The op56 focus-line overlay ([ev+0x45f] latch, [ev+0x460] staged
    // handle, [ev+0x4a0] u8 counter; loadFocusLine @0x3bde8 /
    // drawFocusLine @0x3bb84 / freeFocusLine @0x3bc00). Interpreter struct
    // like the EvtSpr slots above: session-side, never checkpointed.
    this.focusLine = { active: false, loaded: false, frame: 0 };
    this.ptone = { on: 0, mode: 0, level: 0, color: 0, target: 0, step: 0, counter: 0 };
    this.mosaic = { level: 0, step: 0, counter: 0 };
    this.screenFx = { kind: 0, active: false };
    this.mapDelete = { on: 0, color: 0 };
    this.mapFade = { level: 255, step: 0, busy: false, dir: 0, param: 0 };
    // op54 uses the camera-effect busy byte but EventMgr_tickMovie owns a
    // distinct blocking site. Keep that ownership separate from procEvt's
    // ptone/mosaic `screenFx` kind while reusing the host's auto-wait lane.
    this.mapFadeWait = false;
    // tickMovie's cursor arm (ops 7/8, Cursor_isCursorMoving @0x3df84) —
    // the same 'screenFx' host lane, a distinct owner.
    this.cursorMoveWait = false;
    // op25 sky ([ev+0x4c0..0x4e3], ./sky.js): tickMovie case 25 @0x3df50 —
    // the same 'screenFx' host lane, a distinct owner. The hold byte is
    // u8(sky-0 height) - u8(live LCD height) (@0x3e2f4-0x3e318): the host
    // resolves it from the staged image + canvas; the default is the
    // 240x400 reference with the staged 240x370 i/IMG_SKY_0 (0xe2).
    this.sky = createRoP2Sky();
    this.skyWait = false;
    this.skyHoldByte = typeof options.skyHoldByte === 'function' ? options.skyHoldByte : () => rop2SkyHoldByte(370, 400, { policy: this.patchPolicy });
    // Objects_setShow @0x6d2a0 (op36 via EventMgr_setObjScript): the
    // record +0xa byte Objects_drawObject tests before drawing kinds 1/3
    // (@0x6d88c / @0x6d708). Keyed `${kind}:${index}`; the loader writes 1
    // for every object, so a map load clears the overrides.
    this.objShow = new Map();
    // Objects_setMotion @0x6d2b4 reset generation (op33): each write bumps
    // it so the room walk can tell a NEW scripted motion (apply hold + reset
    // the frame counter) from a repeat read (advanceMotion owns the state).
    // Session-monotonic on purpose — never reset on map load (RoP3 twin).
    this._objMotionGen = 0;
    // Map_setFgiRgbType @0x5dc98 ([map+0x25] blend, [map+0x26] alpha):
    // Map_setFgi's (1,0,0) reset at the map load (@0x5de24), condition 12's
    // (0, s8 op0, s8 op1) set (@0x3f478 → DM_change255Alpha).
    this.fgiRgb = { blend: 0, alpha: 0xff };
    // RoP2 camera effect block — the [camera+0x22..0x51] cells the op49..62
    // Map_* setters write and `Map_procCamera @0x60698` walks (F4,
    // p2a-screen-effect-ops-unmodelled). Interpreter struct like the cells
    // above: session-side, never checkpointed; the loader frame
    // (`Map_initVar @0x5c41c`) clears state, [0x2d], [0x36], [0x3c].
    this.camFx = createCameraFx();
    // The native cursor block (`_iIDCursor`, Cursor_loadRes @0x322c4): its
    // POSITION half (x/y, the op8 target/step/moving flag, the dead band).
    // Scripted moves (ops 7/8/9, the camera terminals' Cursor_moveCenter(1))
    // move it; the host's world cursor reads and writes the same words
    // (getRoomCursor / setRoomCursor). Re-seeded with the camera on every
    // map load (GameFrame_changeLoadRes → Cursor_initValue @0x3126c).
    this.cursorBlock = createCursorBlock(this.camFx, this.patchPolicy);
    // Cursor's OWN item index `[cursor,#0x16]` (Cursor_setItemCursor @0x3029c,
    // Cursor_getCursorItemIdx @0x30540), independent of `_useData`.
    this.cursorItem = -1;
    this.evtSprResolver = options.evtSprResolver ?? { loadable: () => false, maxFrame: () => -1 };
    // The fixed CCTR pair's record-existence + action-0 maxFrame (boot
    // injects the manifest-backed one); resolver-less sessions fail closed
    // (loads latch but never draw or advance).
    this.focusLineResolver = options.focusLineResolver ?? { loadable: () => false, maxFrame: () => -1 };
  }

  _initHostClockFields() {
    this._evtSprOrder = [0, 0];
    this._evtSprSeq = 0;
    this._mainFramePreStepped = false;
    this._preSteppedFrameTail = 0;
    this._roomTimerRenderPrechargedMs = 0;
    this._playtimeMidFrameOffsetMs = 0;
    this._selectMidFrameOffsetMs = 0;
    this._selectRenderPrechargedMs = 0;
    this._chapterMidFrameOffsetMs = 0;
    this._minigameResumedTimerThisCall = false;
    this._timerArmGen = 0;
    this._activeWallNowFn = null;
    this._hostWallNowFn = null;
    this._lastCallClockAnchors = { playtimeAt: null, selectAt: null, chapterAt: null };
    this.selectRetiredThisFrame = false;
  }

  resetTransient() {
    const retainedPause = this.playTimePaused;
    const retainedOffset = this._playtimeMidFrameOffsetMs;
    this.core.resetTransient();
    // S18-R4-05: preserve process-lifetime pause byte G+0x38 across transient reset
    this.playTimePaused = retainedPause;
    this.pendingMinigame = null;
    this._roomTimerPaintRemainMs = null;
    this._roomTimerRenderPrechargedMs = 0;
    this._playtimeMidFrameOffsetMs = retainedOffset;
    this._selectMidFrameOffsetMs = 0;
    this._selectRenderPrechargedMs = 0;
    this._chapterMidFrameOffsetMs = 0;
    this._minigameResumedTimerThisCall = false;
    this._lastCallClockAnchors = { playtimeAt: null, selectAt: null, chapterAt: null };
    this.selectRetiredThisFrame = false;
  }

  /** The camera2.js context over the live blocks (skip = _eventManager+0x17). */
  _camCtx() {
    return { cam: this.camFx, cur: this.cursorBlock, skip: this.skipping === true, policy: this.patchPolicy };
  }

  /* The LIVE Map camera [camera+0x14]/[+0x16] (Map_getCameraX/Y @0x5d0c4/
   *  @0x5d0e8) — what Map_drawMap paints with and the touch path converts
   *  through. */
  getRoomCamera() {
    return { x: this.camFx.camX, y: this.camFx.camY };
  }

  /* Host write of the live camera (the world cursor's Cursor_moveX/Y dead
   *  band scrolled it): lands through Map_moveCameraX/Y (@0x5c580/@0x5c5e8),
   *  i.e. clamped into [0, maxCam] on a scrolling axis only. */
  /** @param {any} x @param {any} y @returns {any} */
  setRoomCamera(x, y) {
    const cam = this.camFx;
    if (Number.isFinite(x)) mapMoveCameraX(cam, (x | 0) - cam.camX);
    if (Number.isFinite(y)) mapMoveCameraY(cam, (y | 0) - cam.camY);
    return this.getRoomCamera();
  }

  /** The cursor block's position words ([+0xa]/[+0xc]) + the op8 flag. */
  getRoomCursor() {
    const c = this.cursorBlock;
    return { x: c.x, y: c.y, moving: c.moving, recentered: c.recentered === true };
  }

  /* Clear the pending Cursor_moveCenter object-only handoff marker once the
   *  host has applied Cursor_checkObject @0x306fc without Cursor_checkMapEdge. */
  clearRoomCursorRecentered() {
    if (this.cursorBlock) this.cursorBlock.recentered = false;
  }

  /** Host write of the cursor position (a tap / key step already ran the
   *  Cursor_moveX/Y clamps through cursor2.js). */
  /** @param {any} x @param {any} y @returns {any} */
  setRoomCursor(x, y) {
    const c = this.cursorBlock;
    if (Number.isFinite(x)) c.x = ((x | 0) << 16) >> 16;
    if (Number.isFinite(y)) c.y = ((y | 0) << 16) >> 16;
    return this.getRoomCursor();
  }

  /** Track the room (scene.header.scene) the current scene renders. */
  /** @param {any} mapId @returns {any} */
  enterMap(mapId) {
    const scene = this._enterMapResetRunState(mapId);
    this._enterMapResetEffects();
    this._enterMapResetCamera(scene);
    const snap = this.core.enterMap(mapId);
    this._loaderReplay = null; // a map without a chunk-0 evaluation consumed nothing
    return snap;
  }

  /** @param {any} mapId @returns {any} */
  _enterMapResetRunState(mapId) {
    const scene = this.mapsById.get(mapId);
    // `startNewGame`/`resolveGameOver` replace `this.game` with the base
    // createGameState() shape; the RoP2 banks/timer/banner must exist before
    // this loader frame touches them (idempotent).
    extendRoP2State(this.game);
    this.rop2RoomId = scene?.roomId ?? mapId;
    this._rop2Text = null;
    this.pendingLoader = null;
    this.pendingEventDispatch = null; // defensive: a fresh loader frame owns no park
    this.pendingMinigame = null;
    this.op21HandoffFrame = false;
    this.selectRetiredThisFrame = false;
    // SP4: ordinary map entry (LoadFrame_Process loadWhat 4 @0x5b734 ->
    // @0x5b7dc) calls ONLY changeFreeRes/changeLoadRes — no TimerInit, no
    // TimerPause, no rebase. The running chapter clock's duration/elapsed and
    // its pause flag ride the transition untouched, and later cond-9 reads
    // stay consistent because remaining is recomputed, never rebased. (The
    // old remaining→limit rebase + pause belonged to loadTimer @0x431cc,
    // which importCheckpoint mirrors separately.) The two ALARM bytes are the
    // exception — see below.
    // EventMgr_initValue @0x3e708: the map-title banner counter defaults to
    // -1 (world input ENABLED) on every map load.
    this.game.titleBannerStep = -1;
    // EventMgr_initValue @0x3e6f0/@0x3e700: `mvn r1,#0` then `strb r1,[r4]`
    // (r4 = GOT 0x87c = _iTimerTickEvtNum @0xa133c) and `strb r1,[ip]`
    // (ip = GOT 0x510 = _iTimerTickTime @0xa132c, the minutes threshold
    // drawTimer @0x4574c multiplies by 0xea60) write 0xFF to BOTH alarm
    // bytes. Map_loadMap @0x60f60 reaches it through EventMgr_setEventData
    // @0x3fe88 on every scene change (GameFrame_changeLoadRes @0x44c44 and
    // GameFrame_loadRes @0x44d14) BEFORE the new scene's scripts are
    // installed (Interpreter_initialize @0x3feb4), so an op29 armed in the
    // OLD scene is dropped unless the NEW entry chunk arms it again
    // (@0x3ef38/@0x3ef3c is the only in-game arm).
    this.game.timer2.tickAlarmMinutes = -1;
    this.game.timer2.tickAlarmEventId = -1;
    // G1: op46 @0x3f084 writes the native `_mapToLoad` s16 (a1606) and the
    // loader frame enters through here (base postDrain → enterMap mirrors
    // `GameFrame_changeLoadRes @0x44c2c: Map_loadMap(_mapToLoad) +
    // Cursor_initValue + GameFrame_InitValue + GameData_initUseData`).
    // G5 caveat: that loader frame ALSO re-inits the item state — the base
    // resets `cursorType` (Cursor_initValue), and RoP2's changeLoadRes
    // additionally runs `GameData_initUseData @0x41fd0`, so every equip /
    // merge / disassemble-success cursor must be armed AFTER the enter.
    // op10's [eventStruct+4] store stays consumed as a script-frame latch —
    // corpus args 1/2/5..55 are delay-like and never match a scene identity
    // (125/F0 op10[25] must not re-enter room 25).
    this.game.pendingMap = null;
    this.game.useData = [-1, -1, -1];
    this.game.liveCursorType = 0;
    // Cursor_initValue @0x3126c creates a fresh cursor block, so its own item
    // index `[cursor,#0x16]` is -1 on every map load (Cursor_setItemCursor
    // @0x3029c is the only writer). The cell lives on the session like the
    // cursor block itself, not in the persistent GameData banks.
    this.cursorItem = -1;
    // The loader frame re-inits the event struct, so op24's [ev+0x45a]
    // setLoadWhat-override latch dies here (postDrain also consumes it).
    this.ev45a = 0;
    this._playtimePausedByModal = false;
    setOp70Clock(this.game, null);
    // EventMgr_initValue @0x3e70c: `_eventManager+0xbe` (the DSC fade
    // counter) resets to 0 on the map-load frame and releaseFaceAll
    // (@0x3e71c) empties both face slots, so the next op39 takes the
    // empty-slot-A arm (@0x3e1e0) again.
    this.textDsc = 0;
    this.textFaceByte = null;
    this.releaseFaceSlots();
    return scene;
  }

  _enterMapResetEffects() {
    // EventMgr_initValue @0x3e710 zeroes the EvtSpr occupancy ([ev+0x458])
    // on every map load, BEFORE the freeAllSpr tail (@0x3e720) — which then
    // early-returns on the zero count (@0x3e68c/@0x3e694) WITHOUT releasing
    // the handles. So the slot RECORDS (and their live handles) survive the
    // load while the next op13/14 reuses slot 0 (count*0x48 @0x3e844):
    // reset the count alone, never freeAllEvtSpr() here. The focus line is
    // freed outright instead (@0x3e714 bl EventMgr_freeFocusLine).
    this._resetEvtSprOnMapLoad();
    this.freeFocusLine();
    // EventMgr_initValue @0x3e724 frees the op25 sky on the load frame;
    // Objects_loadObject re-shows every object (+0xa := 1); Map_eventSceneInfo
    // → Map_setFgi → Map_setFgiRgbType(1,0,0) (@0x5de24) resets the fgi blend.
    freeRoP2Sky(this.sky);
    this.skyWait = false;
    this.objShow = new Map();
    // Objects_loadObject re-inits every object (loader action 0, hold 1), so
    // the live op33 motion records die on the load frame like the show bytes
    // (the kind-3 ACTION replays from the NPC bank below; holds do not — the
    // replay passes hold 1, exactly like the native setMotion(3, i, bank, 1)).
    this.game.objMotion = Object.create(null);
    this.fgiRgb = { blend: 0, alpha: 0xff };
    // The entry event runs through EventMgr_onMsgMapEvent @0x3fe20 →
    // checkAndDoEvent → resetPrintPDir (@0x3f954).
    this.printPDir = { last: -1, side: -1 };
    // Map_initVar @0x5c41c: every map load clears map-delete and parks the
    // fade level at 0xff (overlay off). The EvtSpr slot RECORDS (ptone,
    // mosaic likewise) survive loads — but their occupancy does not:
    // EventMgr_initValue DOES run on the load path (setEventData @0x3fe88)
    // and zeroes [ev+0x458] (see above).
    this.mapDelete = { on: 0, color: 0 };
    this.mapFade = { level: 255, step: 0, busy: false, dir: 0, param: 0 };
    this.mapFadeWait = false;
    this.cursorMoveWait = false;
  }

  /** @param {any} scene @returns {any} */
  _enterMapResetCamera(scene) {
    // Map_loadMap @0x60fa8 callocs the WHOLE camera block fresh (so the move
    // cells — flashlight, zoom latch, smooth speed — and every ramp cell start
    // at 0) and Map_initVar @0x5c334 seeds the view words + live camera from
    // the map image and writes [+0x3d] := -1, [+0x3c] tone-on, [+0x36]
    // reverse, [+0x3b] delete, [+0x2d] covered := 0 and [+0x4c] := -1
    // (@0x5c41c-0x5c438): a skipped cover-out's covered flag never survives a
    // map change. GameFrame_changeLoadRes then runs Cursor_initValue @0x3126c
    // (dead band + Cursor_moveCenter(0)) — both BEFORE the entry chunk runs.
    // [round-2 item 5] The procCamera STATE is not a block cell: it is the
    // global `_iCameraState @0xa2d18` (Map_setCameraState @0x5c4a8), which no
    // load path writes — Map_initVar's `strh r5,[r3]` @0x5c374 clears the
    // block's own [+0], a different cell. A state still running when the map
    // changes keeps running on the fresh block (the new room's first
    // GameFrame_Render procCamera ends a count-0 ramp at once; a move state
    // can freeze there — tests/fixtures/rop2-parity-vm-residuals, emulated).
    // [round-2] The view is the ROOM's image (IMG_M_[map+4], header byte 3),
    // never the catalog imageId (FILE_M byte 1) — see mapBackImgIdxOf.
    const carriedCameraState = this.camFx?.state ?? 0;
    const backIdx = mapBackImgIdxOf(scene);
    const loadDims = (Number.isInteger(backIdx) ? this.imageDims.get(backIdx) : undefined)
      ?? (scene ? this.imageDims.get(scene.imageId) : undefined);
    const loadView = loadDims ? rop2MapViewRect(loadDims.w, loadDims.h) : null;
    this.camFx = createCameraFx(loadView);
    this.camFx.state = carriedCameraState;
    this.cursorBlock = createCursorBlock(this.camFx, this.patchPolicy);
    // S03-04: Map_loadMap @0x60f60 unconditionally allocates a fresh map block
    // and Objects_loadObject @0x6dbb4 resets object animation cells (desc+0x1a:=0, hold:=1).
    this.loaderGeneration = (this.loaderGeneration ?? 0) + 1;
    // Map_loadMap @0x61050/@0x61054: GameData_setNpcObjectIdx +
    // setDoorObjectIdx replay the banks into the fresh objects BEFORE the
    // entry chunk runs (the base enterMap evaluates chunk 0 right after its
    // own resets — evaluateAndQueue applies this pending replay first).
    this._loaderReplay = { backIdx };
    // G7: `GameData_initUseData @0x42018` (this loader frame) also re-homes
    // the item-use ACTOR on the hero: `ldrb r2,[_iCurPlayerIdx];
    // strb r2,[_useData,#3]`. The actor only leaves the hero through
    // `GameData_setUseChar @0x400d0` (CharSelMenu OK / equip / pass) later in
    // the room.
    this.game.useDataChar = Number.isInteger(this.game.heroChar) ? this.game.heroChar : 0;
  }

  /*
   * The Map_loadMap replays (@0x61050 / @0x61054), run on the fresh objects
   * before the entry chunk:
   *  - `GameData_setNpcObjectIdx @0x41d30`: m = s8 Map_getMapBackImgIdx; m >
   *    50 → nothing (@0x41d48); else every ani object i < Map_getAniObjCnt
   *    (the room's kind-3 sprites) takes `Objects_setMotion(3, i,
   *    s8 getSwitchNpc(base + i), 1)` (@0x41d74-0x41db0) — unwritten rows
   *    replay motion 0, the loader default.
   *  - `GameData_setDoorObjectIdx @0x41ca4`: same guard (@0x41cbc); every
   *    door i takes `Objects_setDoorState(i, getSwitchDoor(base + i) > 0)`.
   */
  _applyLoaderReplays() {
    const pending = this._loaderReplay;
    this._loaderReplay = null;
    if (!pending) return;
    const m = pending.backIdx;
    if (!Number.isInteger(m) || m > 50) return;
    const npcBase = mapNpcSwitchSlot(m & 0xff) * NPC_ROWS_PER_MAP; // getMapSwitchNpc @0x40448
    const aniCount = (this.mapsById.get(this.mapId)?.sprites ?? []).length;
    for (let i = 0; i < aniCount; i += 1) {
      const v = getSwitchNpcRow(this.game, npcBase + i);
      if (v !== 0) this.game.spriteMotions[i] = v;
      else delete this.game.spriteMotions[i]; // motion 0 = the loader default (room.js / hit test)
    }
    const doorBase = mapDoorSwitchBase(m);
    this.game.doors.forEach(/** @param {any} door @param {any} i @returns {any} */ (door, i) => {
      if (doorBase + i < 0 || doorBase + i >= DOOR_SWITCH_BITS) return;
      door.state = getSwitchDoor(this.game, doorBase + i) > 0 ? 1 : 0;
    });
  }

  /*
   * Pack-aware function decode: the native `EventMgr_doInterpreteScript
   * @0x3f120` byte model (`decodeRoP2FunctionBytes`: the 78-op width table,
   * the 3-byte `ff xx yy` marker, zero-width default-arm opcodes 78..254).
   */
  /** @param {any} map @param {any} funcId @returns {any} */
  decodeFunction(map, funcId) {
    const chunk = map?.functions?.chunks?.find(/** @param {any} item @returns {any} */ (item) => item.id === funcId);
    if (chunk === undefined) {
      this.halt({ message: `Game(rop2): missing function chunk ${funcId} for map ${map.id}`, mapId: map.id, chunkId: funcId });
      return [];
    }
    try {
      return decodeRoP2FunctionBytes(hexToBytes(chunk.hex), { mapId: map.id, chunkId: funcId });
    } catch (error) {
      this.halt({
        message: `Game(rop2): function decode failed for map ${map.id} chunk ${funcId}: ${(/** @type {any} */ (error)).message}`,
        mapId: map.id, chunkId: funcId,
        offset: (/** @type {any} */ (error))?.byteOffset ?? null, opcode: (/** @type {any} */ (error))?.opcode ?? null, cause: error,
      });
    }
    return [];
  }

  // ---- condition stream (RoP2 `ff`/signed model) ----

  /** Evaluate one RoP2 condition chunk and append enqueued functions. */
  /** @param {any} map @param {any} chunk @param {any} chunkId @returns {any} */
  evaluateAndQueue(map, chunk, chunkId) {
    // The loader frame's bank replays land before the entry chunk (enterMap).
    if (this._loaderReplay) this._applyLoaderReplays();
    // A new event after a drained queue starts with both face slots empty:
    // EventMgr_tick @0x3f8fc-0x3f900 runs Queue_reset + releaseFaceAll when
    // the queue drains, before the status recheck (@0x3f924 checkEvent).
    if (this.wait === null && Array.isArray(this.funcQueue) && this.funcQueue.length === 0) this.releaseFaceSlots();
    let nodes;
    try {
      const bytes = hexToBytes(chunk.hex);
      const functionCount = map.functions.chunks.length;
      nodes = parseRoP2ConditionChunk(bytes, functionCount, { mapId: map.id, chunkId }, ROP2_GEOMETRY);
    } catch (error) {
      this.halt({
        message: `Game(rop2): condition decode failed for map ${map.id} chunk ${chunkId}: ${(/** @type {any} */ (error)).message}`,
        mapId: map.id, chunkId,
        offset: (/** @type {any} */ (error))?.byteOffset ?? null, opcode: (/** @type {any} */ (error))?.opcode ?? null, cause: error,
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

  /**
   * RoP2 condition predicate (code = 254 - byte, 0..15). Codes 12..15 are the
   * always-true setup commands (fgi / gameFrame word / doorWH / event-zone);
   * the rest compare against run banks / inventory / profile. Operand widths
   * come from the corrected `CONDITION_WIDTHS_ROP2`.
   */
  /** @param {any} node @param {any} chunkId @returns {any} */
  evaluateCondition(node, chunkId) {
    const handler = COND_HANDLERS[node.code];
    if (handler) return handler(this, { op: Array.from(node.operands), node, chunkId });
    // [vm-parity] EventMgr_onConditions @0x3f1cc `cmp r0,#0xf; addls pc`
    // → @0x3f1d4 `b @0x3f250` `mov r0,#0`: every code outside 0..15
    // (cond.js `outOfRange` nodes) is a FALSE predicate, never a halt.
    this.effects.push({ type: 'condOutOfRange', mapId: this.mapId, chunkId, offset: node.offset, code: node.code });
    return false;
  }

  // ---- function stream (78-opcode route table) ----

  /*
   * Execute one RoP2 instruction. Returns 1 to keep pumping in this tick, 0 to
   * yield (a wait owns the queue). The host-response waits block: the text ops
   * 37/38/39/41/42/43/44/45 dialogue, op64/65 select, op20 minigame, op15
   * gameover; op21 returns 0 on an automatic `yield` (park + `postDrain`
   * dispatch of a condition chunk). Every other opcode applies its native-callee
   * side effect (reusing the shared RoP1 helpers) and returns what its native
   * arm returns ([vm-parity]: `mov r0,#1` continue, `mov r0,#0` yield, or the
   * @0x3eb4c skip-byte epilogue); opcodes outside 0..77 take onFunctions'
   * default arm (zero-width, epilogue return), never a halt.
   */
  /** @param {any} entry @param {any} ins @returns {any} */
  execute(entry, ins) {
    const operands = Array.from(ins.operands);
    const diag = { chunkId: entry.id, offset: ins.offset, opcode: ins.opcode };
    const op = ins.opcode;
    const g = this.game;
    entry.pc += 1;
    const handler = OP_HANDLERS[op];
    if (handler) return handler(this, { entry, ins, diag, op, operands, g });
    // [vm-parity] Never a halt. `ff xx yy` (decodeRoP2FunctionBytes) with
    // yy != 0 is doInterpreteScript's skip marker (@0x3f190 `tst r0,
    // #0xff; bne` → back to the loop): onFunctions is NOT called, the
    // script simply continues. Every other opcode outside 0..77 — and
    // `ff xx 00`, which calls onFunctions(-1) (@0x3f194 `beq @0x3f164`,
    // r0 = asr(0xff000000) = -1) — takes onFunctions' default arm:
    // `cmp r0,#0x4d; addls pc` @0x3e9e4 → `b #0x3eb4c` @0x3e9ec, no
    // operand read, the skip-byte epilogue (0 unless skipping), and
    // tickMovie's `cmp r3,#0x4a` @0x3dd20 not-busy arm resumes the script
    // on the next frame. The corpus never reaches this arm.
    if (op === ROP2_SCRIPT_MARKER && (operands[1] ?? 0) !== 0) {
      this.effects.push({ type: 'scriptMarker', mapId: this.mapId, ...diag, operands });
      return 1;
    }
    this.effects.push({ type: 'unknownOpcode', mapId: this.mapId, ...diag });
    if (this.skipping) return 1;
    this.wait = 'yield';
    return 0;
  }

  /*
   * `Objects_setMotion @0x6d2b4` (op33, kinds 1/3): the desc bytes the room
   * walk draws — action s8 at +0x17 (strb @0x6d30c / @0x6d360), hold u8 at
   * +0x19 (strb @0x6d308 / @0x6d35c) — plus a session-monotonic generation so
   * the planner applies the per-write counter reset once: kind 1 zeroes
   * desc+0x1a (@0x6d364, read by Objects_drawObject @0x6d948), while kind 3
   * zeroes _iIDAniSpr[desc.s16[8]].+0x44 when desc.s16[8] < map.s16[0xc]
   * (@0x6d318-@0x6d324, @0x6d37c-@0x6d384 — ORIGINAL-BUG P2-S03-R2-01:
   * Objects_loadObject @0x6e1b4 stores the placement index at desc+8, whereas
   * Objects_drawObject @0x6d728-@0x6d794 scans _iIDAniSpr by resource id).
   * RoP3's `_objSetMotion3` twin; the kind-1 index runs the native flattened
   * default → top → bottom overlay order.
   */
  /** @param {any} kind @param {any} index @param {any} action @param {any} hold @returns {any} */
  _objSetMotion2(kind, index, action, hold) {
    if (index < 0) return;
    const g = this.game;
    if (!g.objMotion) g.objMotion = Object.create(null);
    this._objMotionGen = (this._objMotionGen ?? 0) + 1;
    g.objMotion[`${kind}:${index}`] = { action, hold: hold & 0xff, gen: this._objMotionGen };
  }

  // ---- acquisition popups (EventMgr_setEvtPopup / _evtNtPopup @0xa130c) ----

  /*
   * The four blocking acquisition popups (item 0 / character 1 / keyword 2 /
   * profile 3): stopSkip FIRST (setEvtPopup @0x39da8 refuses to do anything
   * while the skip flag holds), fill the popup record (param -1 for types
   * 1/2/3, the u8 item id for type 0 — the guest's strh'd s8 halfword
   *  reads back u8 through the paint arm's ldrb @0x3a13c/@0x3a148),
   *  SM_PlayEff(0,0), then wait. Dismissal
   * is the base dismissPopup() — the native closeEvtPopup @0x39780 contract
   * (type/id/param := -1). Titles come from the catalogs at paint time
   * (t/T_GM[18+type]); the VM carries type + subject ids only.
   */
  /*
   * [vm-parity] The non-popup return of the EventMgr_setSwitch opcodes
   * (`EventMgr_onFunctions` switch arms @0x3eb8c/@0x3eb9c/@0x3ebac):
   *  - ops 68/72/74 → @0x3ebac `bl setSwitch; b #0x3eb4c`: the skip-byte
   *    epilogue — 0 (a one-frame park; tickMovie cases 68/72/74 @0x3df24
   *    hold only while an _evtNtPopup is up) unless skipping;
   *  - ops 69/70/73/75 → @0x3eb9c `bl setSwitch; mov r0,#0`: ALWAYS 0, even
   *    while skipping (tickMovie: not busy → the next frame resumes);
   *  - ops 71/76 → @0x3eb8c `mov r0,#1`: continue (they never call this).
   * The old port continued (return 1) after every non-popup switch write.
   */
  /** @param {any} op @returns {any} */
  _setSwitchReturn(op) {
    if ((op === 68 || op === 72 || op === 74) && this.skipping) return 1;
    this.wait = 'yield';
    return 0;
  }

  /*
   * `GameData_setSwitchEndOn @0x40c80` (op15 @0x3ede8 / op70 @0x3a970): `orr`
   * bit id&7 into `_switchEnd[id >> 3]` with NO range check (@0x40c9c-0x40cac
   * — ids 30/31 are the 4-byte bank's top bits, ids past 31 land in the menu
   * scratch after it, which the port does not keep), then `cmp r0,#0x19;
   * beq` → `GameData_setClearCnt(1)` (@0x40ca4/@0x40cbc) — for EVERY caller.
   * Returns true when the bit was newly set (the host's persistence cue).
   */
  /** @param {any} id @returns {any} */
  _setSwitchEndOnRoP2(id) {
    let isNew = false;
    const endings = this.profile?.endings;
    if (Array.isArray(endings) && (id >> 3) < endings.length) {
      const mask = 1 << (id & 7);
      isNew = (endings[id >> 3] & mask) === 0;
      endings[id >> 3] = (endings[id >> 3] | mask) & 0xff;
    }
    if (id === 25) this.game.clearCount = 1; // setClearCnt @0x40c44: r0 != 0 → strb 1
    return isNew;
  }

  /* One byte of the op18 draw-effect latch written straight into the event
   *  struct (condition 13's unbounded slot store): [+0x3b1] on (EventMgr_Render
   *  @0x3fbbc `ldrb; cmp #0`), [+0x3b2] s16 param, [+0x3b4] s8 kind. */
  /** @param {any} offset @param {any} byte @returns {any} */
  _writeDrawEffectByte(offset, byte) {
    const cur = this.game.mapDrawEffect ?? { on: false, kind: 0, param: -1 };
    const next = { on: cur.on === true, kind: cur.kind | 0, param: cur.param | 0 };
    if (offset === 0x3b1) next.on = (byte & 0xff) !== 0;
    else if (offset === 0x3b2) next.param = toSigned16(byte, (next.param >> 8) & 0xff);
    else if (offset === 0x3b3) next.param = toSigned16(next.param & 0xff, byte);
    else if (offset === 0x3b4) next.kind = toSigned8(byte & 0xff);
    this.game.mapDrawEffect = next;
  }

  /*
   * [vm-parity] Park on `EventMgr_tickMovie`'s Map_isEffOn arm @0x3dfe4
   * (cases 0-4, 6, 49, 50, 52, 54, 55, 58, 60-62): each event frame
   * `bl Map_isEffOn; beq not-busy; bl Map_procCamera; mov r0,#1` — the
   * camera block steps ONCE and the frame stays busy (even the step that
   * clears [camera+0x2c]); the script resumes on the first frame that
   * starts with Map_isEffOn == 0. Serviced by tick() (the `mapFadeWait`
   * lane of the host's 'screenFx' auto-wait — op54's fade is one of its
   * users, not its only one).
   */
  _parkCameraArm() {
    this.mapFadeWait = true;
    this.cursorMoveWait = false;
    this.wait = 'screenFx';
    return 0;
  }

  /*
   * Park on tickMovie's cursor arm (cases 7/8 @0x3df84): each event frame
   * `bl Cursor_isCursorMoving; beq not-busy; bl Cursor_procCursor; mov
   * r0,#1` — busy through the completing step, resumed the frame after.
   * Under skip, movieSkip @0x3b5e0 runs ONE procCursor when Map_isEffOn
   * ([camera+0x2c], raised by Cursor_setNextMove @0x31c0c) and reports not
   * busy. Same host lane as the camera arm ('screenFx' auto-wait).
   */
  _parkCursorArm() {
    this.cursorMoveWait = true;
    this.mapFadeWait = false;
    this.wait = 'screenFx';
    return 0;
  }

  /** @param {any} type @param {any} fields @param {any} [opts] @returns {any} */
  _openRoP2Popup(type, fields, { arg = -1 } = {}) {
    this.skipping = false; // EventMgr_stopSkip @0x3960c (clears +0x17)
    this.popup = { type, ...fields, arg, title: null, text: null };
    this.effects.push({ type: 'sound', mapId: this.mapId, a: 0, b: 0 }); // SM_PlayEff(0,0)
    this.effects.push({ type: 'popup', mapId: this.mapId, popupType: type, ...fields });
    this.wait = 'popup';
    return 0;
  }

  /** @param {any} g @param {any} packed @returns {any} */
  _execOp31Acquire(g, packed) {
    if (packed > 199) {
      if (this.skipping) return 1;
      this.wait = 'yield';
      return 0;
    }
    const inserted = insertItemRoP2(g, packed);
    const subject = packed & 0xff;
    // Approved ROP2-B18 (S11-R7-01, ROP1-B30 analog): queue full-bag pickups instead of dropping/popping falsely.
    if (!inserted && applyRoP2Patch(this.patchPolicy, 'ROP2-B18', 'EventMgr_increaseItem:queue-full-bag', { mapId: this.mapId, itemId: subject })) {
      ensurePendingBagPickups(g).push({ itemId: subject, via: 'op31', mapId: this.mapId });
      this.effects.push({ type: 'acquire', mapId: this.mapId, packed: subject, inserted: false, deferred: true, via: 'op31' });
      if (this.skipping) return 1;
      this.wait = 'yield';
      return 0;
    }
    this.effects.push({ type: 'acquire', mapId: this.mapId, packed: subject, inserted });
    return this._openRoP2Popup(0, { itemId: subject }, { arg: 0 });
  }

  /** @param {any} g @param {any} operand @param {any} [entry] @returns {any} */
  _execOp32Acquire(g, operand, entry = null) {
    const itemId = operand & 0xff;
    if (this.mapId === 15 && entry?.id === 3 && itemId === 16 && getSwitchEvent(g, 37) !== 0 && hasPendingBagItem(g, 16)
      && applyRoP2Patch(this.patchPolicy, 'ROP2-B18', 'EventMgr_op32:skip-duplicate-pending-16', { mapId: this.mapId, chunkId: entry.id, itemId })) {
      return 1;
    }
    const inserted = insertItemRoP2(g, operand);
    const packed = toSigned8(operand);
    // Approved ROP2-B18 (S11-R7-01): queue op32 acquisitions when the 12-slot bag is full.
    if (!inserted && applyRoP2Patch(this.patchPolicy, 'ROP2-B18', 'EventMgr_op32:queue-full-bag', { mapId: this.mapId, itemId })) {
      ensurePendingBagPickups(g).push({ itemId, via: 'op32', mapId: this.mapId });
      this.effects.push({ type: 'acquire', mapId: this.mapId, packed, inserted: false, deferred: true, via: 'op32' });
      return 1;
    }
    this.effects.push({ type: 'acquire', mapId: this.mapId, packed, inserted });
    return 1;
  }

  /** Approved ROP2-B18 (S11-R7-01, ROP1-B30 analog): deliver queued full-bag pickups when a bag slot opens. */
  deliverPendingPickup() {
    const g = this.game;
    const pending = g?.pendingBagPickups;
    if (!Array.isArray(pending) || pending.length === 0) return false;
    if ((g.itemSlots?.length ?? 0) >= ROP2_ITEM_SLOT_COUNT) return false;
    if (!applyRoP2Patch(this.patchPolicy, 'ROP2-B18', 'RoP2GameSession_deliverPendingPickup:deliver', {
      mapId: this.mapId,
      pendingCount: pending.length,
      itemId: pending[0]?.itemId,
      via: pending[0]?.via,
    })) {
      return false;
    }
    let delivered = false;
    while (pending.length > 0 && (g.itemSlots?.length ?? 0) < ROP2_ITEM_SLOT_COUNT) {
      const next = pending[0];
      const itemId = (next?.itemId ?? 0) & 0xff;
      if (!insertItemRoP2(g, itemId)) break;
      pending.shift();
      delivered = true;
      this.effects.push({
        type: 'acquire',
        mapId: this.mapId,
        packed: itemId,
        inserted: true,
        via: next?.via ?? 'op31',
        delivered: true,
      });
      if (next?.via === 'op31') {
        this._openRoP2Popup(0, { itemId }, { arg: 0 });
        break;
      }
    }
    return delivered;
  }

  /** @param {any} g @returns {any} */
  _accrueOp70PlaytimeTail(g) {
    this._playtimeMidFrameOffsetMs = 0;
    if (typeof this._sampleWallClockNow === 'function') {
      const now = this._sampleWallClockNow();
      const anchor = this._lastCallClockAnchors.playtimeAt;
      if (now !== null && anchor !== null) {
        let tail = Math.floor(now - anchor);
        if (tail < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'EventMgr_op70:clamp-negative-playtime-tail', { mapId: this.mapId, tail })) {
          tail = 0;
        }
        if (tail !== 0) this.accruePlayTime(tail);
      }
    }
    this._playtimePausedByModal = true;
    this._lastCallClockAnchors.playtimeAt = null;
    if (Number.isFinite(g.playTimeMs)) {
      const safePlay = g.playTimeMs < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'EventMgr_op70:floor-negative-playtime', { mapId: this.mapId, playTimeMs: g.playTimeMs })
        ? 0
        : g.playTimeMs;
      setOp70Clock(g, { playTimeMs: safePlay, menuReturn: false });
    }
  }

  // ---- VM-owned chapter clock (GameFrame timer, MC_knlCurrentTime model) ----

  /* GameFrame_TimerOff @0x43224: a NO-OP unless the HUD image is loaded (the
   *  G+0x44 guard @0x4322c); otherwise TimerInit + disarm BOTH alarm bytes
   *  (@0x4324c-0x43260) + destroy the HUD image. */
  _timerOffRoP2() {
    const t = this.game.timer2;
    this._roomTimerPaintRemainMs = null;
    this._roomTimerRenderPrechargedMs = 0;
    this._chapterMidFrameOffsetMs = 0;
    this._lastCallClockAnchors.chapterAt = null;
    if (!t.loaded) return false;
    t.limitMs = 0;
    t.elapsedMs = 0;
    t.paused = false;
    t.loaded = false;
    t.tickAlarmMinutes = -1;
    t.tickAlarmEventId = -1;
    this.game.timer = { minutes: 0, running: false };
    return true;
  }

  /*
   * [round-2 item 7] The D5 `_lPlayTime` fold for a frame the pump does not
   * tick: the gameover presentation (GameFrame_drawGameOver runs inside
   * EventMgr_Render, whose head resumes the clock @0x3fcd0 `PlaytimePause(0)`)
   * keeps the play clock running until QuikSave_OnMsgOpen(1)'s
   * `PlaytimePause(1)` (@0x45b48) folds it for the collection save
   * (GameData_SaveEndSwitch @0x415e0 reads the folded word). The host's
   * gameover adapter owns those frames and reports them here; uncapped during
   * accrual (GameFrame_PlaytimePause @0x42fe8-@0x42ff8; PlaytimeForRank
   * @0x42ad0 caps only at GameData_SaveGame @0x419a0 / SaveEndSwitch @0x415f0).
   */
  /** @param {any} deltaMs @returns {any} */
  accruePlayTime(deltaMs) {
    const g = this.game;
    // ORIGINAL-BUG P2-S18-R4-01 (gated under Approved ROP2-B24): PlaytimePause banks the signed total _lPlayTime + now - anchor (@0x42fe8-@0x42ff8) with no lower bound, so a banked negative total is kept, never reset to zero
    let prior = Number.isFinite(g.playTimeMs) ? g.playTimeMs : 0;
    if (this._playtimePausedByModal) return prior;
    if (!Number.isFinite(deltaMs) || deltaMs === 0) return prior;
    if (deltaMs < 0) {
      // ORIGINAL-BUG P2-S18-R4-04 (gated under Approved ROP2-B24): guest currentTime uses ftime; signed clock rollback during hide decreases elapsed time instead of clamping to zero
      if (applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_PlaytimePause:clamp-negative-delta', { mapId: this.mapId, deltaMs, prior })) {
        g.playTimeMs = Math.max(0, prior);
        return g.playTimeMs;
      }
      g.playTimeMs = prior + deltaMs;
      return g.playTimeMs;
    }
    if (prior < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_PlaytimePause:floor-negative-total', { mapId: this.mapId, prior })) {
      prior = 0;
    }
    const offset = this._playtimeMidFrameOffsetMs > 0 ? this._playtimeMidFrameOffsetMs : 0;
    const skipMs = offset > 0 ? Math.min(deltaMs, offset) : 0;
    this._playtimeMidFrameOffsetMs = offset - skipMs;
    const netMs = deltaMs - skipMs;
    if (netMs <= 0) {
      g.playTimeMs = prior;
      return prior;
    }
    g.playTimeMs = prior + netMs;
    if (this._lastCallClockAnchors?.playtimeAt !== null && Number.isFinite(this._lastCallClockAnchors?.playtimeAt) && netMs > 0) {
      this._lastCallClockAnchors.playtimeAt += netMs;
    }
    return g.playTimeMs;
  }

  /*
   * SP4 poll-free wall charge: the chapter clock runs on EVERY frame unless
   * a pause owner holds it (the 18 TimerPause @0x430c0 callers: OK verbs,
   * '*', select+menu, menu/quicksave/quickmenu, alarm, minigame edges,
   * hide). EventMgr/loader frames accrue but never poll — the drawTimer
   * POLL runs solely where drawTimer is called (idle GameFrame via tick,
   * minigame PLAY via advanceGameClock mode 1). Returns the new word.
   */
  /** @param {any} deltaMs @returns {any} */
  accrueChapterTime(deltaMs) {
    if (!Number.isFinite(deltaMs)) {
      throw new RangeError(`accrueChapterTime: deltaMs must be a finite number, got ${String(deltaMs)}`);
    }
    const t = this.game.timer2;
    if (!t.loaded || t.limitMs <= 0 || t.paused) return t.elapsedMs;
    this._roomTimerPaintRemainMs = null;
    if (deltaMs < 0) {
      // ORIGINAL-BUG P2-S18-R4-04 / P2-S17-R4-03 (gated under Approved ROP2-B24): signed clock rollback during hide decreases chapter elapsed time
      if (applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_TimerPause:clamp-negative-chapter-delta', { mapId: this.mapId, deltaMs, elapsedMs: t.elapsedMs })) {
        t.elapsedMs = Math.max(0, t.elapsedMs);
        return t.elapsedMs;
      }
      t.elapsedMs += deltaMs;
      return t.elapsedMs;
    }
    if (t.elapsedMs < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_TimerPause:floor-negative-chapter', { mapId: this.mapId, elapsedMs: t.elapsedMs })) {
      t.elapsedMs = 0;
    }
    t.elapsedMs += deltaMs;
    if (this._lastCallClockAnchors?.chapterAt !== null && Number.isFinite(this._lastCallClockAnchors?.chapterAt) && deltaMs > 0) {
      this._lastCallClockAnchors.chapterAt += deltaMs;
    }
    return t.elapsedMs;
  }

  /** @param {any} clock @param {any} t @returns {any} */
  _computeTimerPauseExtra(clock, t) {
    if (clock !== null) {
      const sample = typeof clock === 'function' ? clock() : (Number.isFinite(clock) ? clock : 0);
      let extra = Number.isFinite(sample) ? Math.floor(sample) : 0;
      if (extra < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_TimerPause:clamp-negative-extra', { mapId: this.mapId, extra, elapsedMs: t.elapsedMs })) {
        extra = 0;
      }
      return extra;
    }
    if (typeof this._sampleWallClockNow !== 'function') return 0;
    const now = this._sampleWallClockNow();
    const anchor = this._lastCallClockAnchors.chapterAt;
    if (now === null || anchor === null) return 0;
    let extra = Math.floor(now - anchor);
    if (extra < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_TimerPause:clamp-negative-wall-extra', { mapId: this.mapId, extra, elapsedMs: t.elapsedMs })) {
      extra = 0;
    }
    return extra;
  }

  /* GameFrame_TimerPause @0x430c0: arg 1 = freeze, 0 = run; a NO-OP while
   *  the duration is 0 (@0x430cc) or when the flag already holds the wanted
   *  value (@0x430dc). */
  /** @param {any} flag @param {any} [clock] @returns {any} */
  pauseGameTimer(flag, clock = null) {
    const t = this.game.timer2;
    const want = flag === true;
    if (t.limitMs <= 0) return false;
    if (t.paused === want) return false;
    if (want) {
      // ORIGINAL-BUG P2-S01-R5-01 / P2-S02-R5-V02 (gated under Approved ROP2-B24): GameFrame_TimerPause @0x4310c-@0x4311c stores signed elapsed + now - anchor with no zero clamp
      const extra = this._computeTimerPauseExtra(clock, t);
      if (extra !== 0) t.elapsedMs += extra;
      if (t.elapsedMs < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_TimerPause:floor-negative-elapsed', { mapId: this.mapId, elapsedMs: t.elapsedMs })) {
        t.elapsedMs = 0;
      }
    }
    this._roomTimerPaintRemainMs = null;
    this._roomTimerRenderPrechargedMs = 0;
    this._chapterMidFrameOffsetMs = 0;
    this._lastCallClockAnchors.chapterAt = want ? null : this._sampleWallClockNow();
    t.paused = want;
    return true;
  }

  /** @param {any} fn @returns {any} */
  setWallClockNow(fn) {
    this._hostWallNowFn = typeof fn === 'function' ? fn : null;
  }

  _sampleWallClockNow() {
    const fn = typeof this._activeWallNowFn === 'function' ? this._activeWallNowFn : this._hostWallNowFn;
    if (typeof fn !== 'function') return null;
    const v = fn();
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : null;
  }

  lastClockAnchors() {
    return { ...this._lastCallClockAnchors };
  }

  clearRoomTimerRenderPrecharge() {
    this._roomTimerPaintRemainMs = null;
    this._roomTimerRenderPrechargedMs = 0;
    this._chapterMidFrameOffsetMs = 0;
  }

  clearHostClockPrecharges() {
    this._roomTimerPaintRemainMs = null;
    this._roomTimerRenderPrechargedMs = 0;
    this._playtimeMidFrameOffsetMs = 0;
    this._selectMidFrameOffsetMs = 0;
    this._selectRenderPrechargedMs = 0;
    this._chapterMidFrameOffsetMs = 0;
  }

  /** @param {any} offsetMs @returns {any} */
  notePlaytimeMidFrameOffset(offsetMs) {
    this._playtimeMidFrameOffsetMs = Number.isFinite(offsetMs) && offsetMs > 0 ? Math.floor(offsetMs) : 0;
  }

  /** @param {any} offsetMs @returns {any} */
  noteSelectMidFrameOffset(offsetMs) {
    this._selectMidFrameOffsetMs = Number.isFinite(offsetMs) && offsetMs > 0 ? Math.floor(offsetMs) : 0;
  }

  /** @param {any} offsetMs @returns {any} */
  noteChapterMidFrameOffset(offsetMs) {
    this._chapterMidFrameOffsetMs = Number.isFinite(offsetMs) && offsetMs > 0 ? Math.floor(offsetMs) : 0;
  }

  /* GameFrame_PlaytimePause @0x42f98: G[0x38] holds the pause byte (1 =
   *  frozen by a GameFrame-origin GameMenu @0x44ed0 or world QuikSave(0)
   *  @0x44f74/@0x45b48; 0 = running). When arg == 0 (@0x42fc8), native stamps
   *  G[0x30] = MC_knlCurrentTime() without folding into _lPlayTime, so the
   *  first resumed GameFrame_Process (@0x45940) or EventMgr_Render (@0x3fcd0)
   *  after the owner hands back charges 0 ms for the gap since the last owner
   *  frame. */
  /** @param {any} flag @param {any} [clock] @returns {any} */
  pausePlayTime(flag, clock = null) {
    const want = flag === true;
    if (this.playTimePaused === want) return false;
    if (want) {
      if (clock !== null) {
        const sample = typeof clock === 'function' ? clock() : (Number.isFinite(clock) ? clock : 0);
        const extra = Number.isFinite(sample) ? Math.floor(sample) : 0;
        if (extra !== 0) this.accruePlayTime(extra);
      } else if (typeof this._sampleWallClockNow === 'function') {
        const now = this._sampleWallClockNow();
        const anchor = this._lastCallClockAnchors.playtimeAt;
        if (now !== null && anchor !== null) {
          const extra = Math.floor(now - anchor);
          if (extra !== 0) this.accruePlayTime(extra);
        }
      }
    }
    this._playtimeMidFrameOffsetMs = 0;
    this._lastCallClockAnchors.playtimeAt = want ? null : this._sampleWallClockNow();
    this.playTimePaused = want;
    return true;
  }

  /** @param {any} deltaMs @returns {any} */
  _consumeRoomTimerPrecharge(deltaMs) {
    const midOff = this._chapterMidFrameOffsetMs > 0 ? this._chapterMidFrameOffsetMs : 0;
    const skipMid = midOff > 0 ? Math.min(deltaMs, midOff) : 0;
    this._chapterMidFrameOffsetMs = midOff - skipMid;
    const afterMid = deltaMs - skipMid;
    if (this._roomTimerRenderPrechargedMs < 0) this._roomTimerRenderPrechargedMs = 0;
    const precharged = this._roomTimerRenderPrechargedMs > 0 ? this._roomTimerRenderPrechargedMs : 0;
    const consumed = precharged > 0 ? Math.min(afterMid, precharged) : 0;
    this._roomTimerRenderPrechargedMs = precharged - consumed;
    return afterMid - consumed;
  }

  /** @param {any} deltaMs @param {any} mode @param {any} clock @param {any} deferPoll @returns {any} */
  _advanceClockResume(deltaMs, mode, clock, deferPoll) {
    this._minigameResumedTimerThisCall = false;
    this._roomTimerPaintRemainMs = null;
    if (!Number.isFinite(deltaMs) || deltaMs < 0) {
      throw new RangeError(`advanceGameClock: deltaMs must be a finite non-negative number, got ${String(deltaMs)}`);
    }
    if (mode === 1 && deltaMs > 0) this.accruePlayTime(deltaMs);
    const t = this.game.timer2;
    if (t.limitMs === 0) return { done: true, value: null }; // 0x430cc limit guard
    if (mode === 1 && t.paused) {
      if (deferPoll) return { done: true, value: null }; // Process accrual cannot resume the Render-owned chapter clock.
      // DGI-003: MiniGame_Render @0x687f0 TimerPause(0) only stamps wall time
      // into start+0x18 (@0x430f4 bl / @0x430f8 strd) — remain is DERIVED
      // (limit-(banked+now-start)), so the resume frame accrues ~0 and only
      // polls (@0x687f8 fallthrough b drawTimer(1)).
      this.pauseGameTimer(false);
      this._minigameResumedTimerThisCall = true;
      return { done: true, value: this.pollTimer(mode, clock) };
    }
    if (t.paused) return { done: true, value: null }; // 0x43070 freeze (menu/select/popup pauses stand)
    return { done: false };
  }

  /** @param {any} mode @param {any} prePollMs @returns {any} */
  _advanceClockPrePoll(mode, prePollMs) {
    const t = this.game.timer2;
    // S13-V01: in mode 1 (PLAY minigame), GameFrame_drawTimer(1) @0x45108 polls after
    // Process/KeyProc and family render. Charge the pre-poll render span and record it
    // in _roomTimerRenderPrechargedMs so the next frame does not double-charge.
    if (mode === 1) {
      const extra = Number.isFinite(prePollMs) && prePollMs > 0 ? Math.floor(prePollMs) : 0;
      if (extra > 0) {
        t.elapsedMs += extra;
        this._roomTimerRenderPrechargedMs = (this._roomTimerRenderPrechargedMs > 0 ? this._roomTimerRenderPrechargedMs : 0) + extra;
      }
    }
  }

  /*
   * Accrue VM game time onto the chapter timer and run the drawTimer poll,
   * mirroring one native GameFrame Render (accrue wall time → @0x45108).
   * `mode`: 0 = room HUD (alarm eligible), 1 = minigame HUD (alarm suppressed,
   * expiry live — MiniGame_Render @0x6879c/0x687a8 `mov r0,#1 / b @0x45108`).
   * Frame accrual never reads wall time, so skip-drive and tick-acceleration
   * move the clock honestly (and the pause policy —
   * resolved-unknowns [timer-clock-model] — is enforced by the `paused` flag
   * the frame-owner rules maintain: room-idle ticks resume, everything else
   * leaves the flag standing). SP4: event frames accrue through
   * accrueChapterTime (no poll); this entry keeps accrue+poll for the two
   * drawTimer owners only.
   *
   * Mode 1 carries the MiniGame_Render @0x68790-0x687f4 resume edge: an
   * in-play minigame frame (the host only calls with the PLAY popup, i.e.
   * native ctx[+4]==-1 past the @0x6878c popup gate) lifts a paused chapter
   * clock with TimerPause(0) and then falls through to drawTimer(1) in the
   * SAME frame (@0x687f8 `b @0x6879c`) — the resume frame only POLLS:
   * TimerPause(0) stamps wall time (@0x430f4/@0x430f8), it accrues ~0
   * (DGI-003). Mode 0 never resumes: menu, dialogue, select and popup
   * pauses stand until their own owner lifts them.
   *
   * SP3: mode 1 also accrues _lPlayTime — minigame paths own no PlaytimePause
   * caller, so every in-play frame runs it (independent of the chapter: even
   * with the chapter off or paused). Mode 0 leaves playtime to tick().
   */
  /** @param {any} deltaMs @param {any} [mode] @param {any} [clock] @param {any} [opts] @returns {any} */
  advanceGameClock(deltaMs, mode = 0, clock = null, { now = null, prePollMs = 0, deferPoll = false } = {}) {
    const prevWallNowFn = this._activeWallNowFn;
    if (prevWallNowFn === null) {
      const liveSelectAt = this.wait === 'select' && this.select && !this.select.firstDrawDone ? (this.select.timerAnchorMs ?? null) : null;
      this._lastCallClockAnchors = { playtimeAt: null, selectAt: liveSelectAt, chapterAt: null };
    }
    if (typeof now === 'function') this._activeWallNowFn = now;
    try {
      const resumed = this._advanceClockResume(deltaMs, mode, clock, deferPoll);
      if (resumed.done) return resumed.value;
      const netChapterMs = this._consumeRoomTimerPrecharge(deltaMs);
      const t = this.game.timer2;
      if (netChapterMs > 0) t.elapsedMs += netChapterMs;
      this._advanceClockPrePoll(mode, prePollMs);
      return deferPoll ? null : this.pollTimer(mode, clock);
    } finally {
      this._activeWallNowFn = prevWallNowFn;
    }
  }

  /*
   * GameFrame_drawTimer @0x45108 — the ONLY place the native detects the
   * tick alarm and expiry. Remain/elapsed are sampled once at entry
   * (@0x4511c/@0x45124); order inside one call is ALARM first (@0x45744,
   * room path only, arg 0) then EXPIRY (@0x457c0, both paths). The alarm
   * disarms both bytes, PAUSES the timer and dispatches its event with the
   * native trigger (-1/255); expiry writes event bit 44, turns the timer off
   * and dispatches condition chunk 13 with trigger 255 — bit + off happen even
   * when the chunk dispatch is rejected (out-of-range scene, e.g. 111).
   */
  /*
   * S18-06: the room Render's drawTimer poll, invoked AFTER the host ran
   * GameFrame_Process/KeyProc for this frame (GameFrame_Process @0x458b4
   * calls KeyProc at 0x458e4; GameFrame_Render @0x45850 only later reaches
   * drawTimer at 0x45880). tick({deferPoll:true}) does everything else; the
   * host calls this seam once the latched key/menu decision is final.
   */
  /** @param {any} [clock] @param {any} [renderDeltaMs] @param {any} [opts] @returns {any} */
  pollRoomTimer(clock = null, renderDeltaMs = 0, { renderTail = false, allowPaused = false } = {}) {
    const t = this.game.timer2;
    if (!t.loaded || t.limitMs === 0) return null;
    // S21-V03 / S21-R3-REVIEW-01: GameFrame_drawTimer @0x45108 polls the alarm
    // and expiry from the banked remain when TimerPause left the byte set
    // (@0x45124..@0x4513c selects banked [timer+0x20] on the paused arm,
    // reaches the @0x45740 alarm compare, and at @0x457c0/@0x45824 compares the
    // banked remain to the limit without adding wall time from MC_knlCurrentTime).
    // On the paused path we keep the poll but suppress renderDeltaMs accrual and
    // pass a null clock so post-pause wall time cannot fire expiry against a busy
    // dispatch or disarm the remaining room timer.
    const pausedAtEntry = !!t.paused;
    if (pausedAtEntry && !renderTail && !allowPaused) return null;
    // ORIGINAL-BUG P2-S02-R5-V01 (gated under Approved ROP2-B24): GameFrame_drawTimer @0x4511c/@0x457f8..0x45834 uses signed CLOCK_REALTIME samples for both display/alarm and expiry without clamping backward deltas to zero
    const extra = this._pollRoomTimerRenderExtra(pausedAtEntry, renderDeltaMs);
    if (extra !== 0) this._applyRoomTimerElapsed(extra);
    // GameFrame_drawTimer @0x4511c/@0x45120 stores the first-sample remaining
    // time at [sp, #0x68] and uses it for the 8 HUD digit blits (@0x4519c..0x4573c)
    // while sample 2 (@0x45800 -> [sp, #0x50]) drives expiry (@0x457c0..0x45834).
    const firstRemainMs = t.limitMs - t.elapsedMs;
    const capture = { sampledExpiryExtra: 0 };
    const wrappedClock = this._roomTimerWrappedClock(clock, pausedAtEntry, capture);
    const fired = this.pollTimer(0, wrappedClock, { allowSignedExtra: true });
    if (!pausedAtEntry && t.loaded && t.limitMs > 0 && !t.paused && capture.sampledExpiryExtra !== 0) this._applyRoomTimerElapsed(capture.sampledExpiryExtra);
    this._roomTimerPaintRemainMs = t.loaded && t.limitMs > 0 ? firstRemainMs : null;
    return fired;
  }

  /** @param {any} pausedAtEntry @param {any} renderDeltaMs @returns {any} */
  _pollRoomTimerRenderExtra(pausedAtEntry, renderDeltaMs) {
    let extra = !pausedAtEntry && Number.isFinite(renderDeltaMs) ? Math.floor(renderDeltaMs) : 0;
    if (extra < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_drawTimer:clamp-render-delta', { mapId: this.mapId, renderDeltaMs: extra })) {
      extra = 0;
    }
    return extra;
  }

  /** @param {any} extraMs @returns {any} */
  _applyRoomTimerElapsed(extraMs) {
    const t = this.game.timer2;
    t.elapsedMs += extraMs;
    this._roomTimerRenderPrechargedMs = (Number.isFinite(this._roomTimerRenderPrechargedMs) ? this._roomTimerRenderPrechargedMs : 0) + extraMs;
  }

  /** @param {any} clock @param {any} pausedAtEntry @param {any} capture @returns {any} */
  _roomTimerWrappedClock(clock, pausedAtEntry, capture) {
    return pausedAtEntry || clock === null ? null : (() => {
      let callIdx = 0;
      return () => {
        const v = typeof clock === 'function' ? clock() : (Number.isFinite(clock) ? clock : 0);
        let sample = Number.isFinite(v) ? Math.floor(v) : 0;
        if (sample < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_drawTimer:clamp-expiry-sample', { mapId: this.mapId, rawSample: sample })) {
          sample = 0;
        }
        if (callIdx === 0) capture.sampledExpiryExtra = sample;
        callIdx += 1;
        return sample;
      };
    })();
  }

  /** @param {any} [mode] @param {any} [clock] @param {any} [opts] @returns {any} */
  pollTimer(mode = 0, clock = null, { allowSignedExtra = false } = {}) {
    this._lastTimerPollDispatched = false;
    this._lastTimerPollRemainMs = null;
    const t = this.game.timer2;
    if (!t.loaded || t.limitMs === 0) return null; // @0x45140-0x4515c guards
    const remainMs = t.limitMs - t.elapsedMs;
    this._lastTimerPollRemainMs = remainMs;
    const pendingElapsedMs = t.elapsedMs;
    const entryElapsedMs = pendingElapsedMs;
    const sampleExtra = () => {
      if (t.paused) return 0;
      const v = typeof clock === 'function' ? clock() : (Number.isFinite(clock) ? clock : 0);
      const floored = Number.isFinite(v) ? Math.floor(v) : 0;
      if (allowSignedExtra) {
        if (floored < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_drawTimer:clamp-signed-extra', { mapId: this.mapId, extra: floored })) {
          return 0;
        }
        return floored;
      }
      return floored > 0 ? floored : 0;
    };
    const expiryElapsedMs = entryElapsedMs + sampleExtra();
    let fired = null;
    let dispatched = false;
    if (mode === 0 && t.tickAlarmMinutes !== -1 && remainMs < t.tickAlarmMinutes * 60000) {
      const minutes = t.tickAlarmMinutes;
      const eventId = t.tickAlarmEventId;
      fired = 'alarm';
      t.tickAlarmMinutes = -1;
      // ORIGINAL-BUG P2-S02-R5-V02 (gated under Approved ROP2-B24): GameFrame_drawTimer @0x4579c calls TimerPause(1) (@0x43104) for a signed third realtime sample before dispatching the alarm chunk (@0x457b0)
      this.pauseGameTimer(true, clock); // S02-R4-01: GameFrame_TimerPause(1) @0x4579c samples MC_knlCurrentTime @0x43104
      t.tickAlarmEventId = -1; // @0x457bc (KeyReleased cursor-latch drop is presentation-side)
      const rawAlarmRemainMs = t.limitMs - t.elapsedMs;
      const alarmRemainMs = rawAlarmRemainMs < 0
        && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_drawTimer:clamp-alarm-remain', { mapId: this.mapId, alarmRemainMs: rawAlarmRemainMs })
        ? 0
        : rawAlarmRemainMs;
      this.effects.push({ type: 'timerAlarm', mapId: this.mapId, minutes, eventId, remainMs: alarmRemainMs });
      if (Number.isInteger(eventId) && eventId >= 0 && eventId <= 255) {
        if (this.dispatchEvent(ROP2_TRIGGER_ENTRY, eventId)) dispatched = true; // @0x457ac checkAndDoEvent(-1, evt)
      }
      // S05-14: GameFrame_drawTimer @0x457b4..0x457b8 invokes GameFrame_KeyReleased(-5)
      // immediately after dispatching the warning event.
      try {
        this.onTimerAlarm?.({ minutes, eventId, remainMs: alarmRemainMs });
      } catch { /* expected: host onTimerAlarm callback may throw; the timer poll outcome stands */ }
    }
    if (t.limitMs > 0 && expiryElapsedMs >= t.limitMs) {
      // The compare uses the SECOND clock sample (@0x45800) while the digits
      // and alarm used the entry sample; alarm + expiry can both fire in one
      // call. `t.limitMs > 0` re-check: if the alarm chunk itself stopped the
      // timer (no corpus chunk does), the dead timer must not expire.
      // ME-3: the entry-sampled remain (<= 0 here) is the zero frame the
      // native draws BEFORE the @0x457c0 tail in this same call — leave it
      // for the next overlay pass (takeTimerExpiryPaint, exactly once).
      this._timerExpiryPaint = { remainMs };
      if (this._fireRoP2TimerExpiry()) dispatched = true;
      fired = fired === 'alarm' ? 'alarm+expiry' : 'expiry';
    }
    this._lastTimerPollDispatched = dispatched;
    return fired;
  }

  /**
   * ME-3 one-shot consume: the expiring render-path poll's entry-sampled
   * remain ({ remainMs } <= 0, paints as 00:00:00), or null when no expiry
   * is pending paint. Each arm paints at most once; a fresh op28 arm
   * supersedes a pending one (the expiry tail itself runs through TimerOff,
   * which must NOT clear it). Session-level, never saved.
   */
  takeTimerExpiryPaint() {
    const one = this._timerExpiryPaint;
    this._timerExpiryPaint = null;
    return one;
  }

  roomTimerPaintRemainMs() {
    return this._roomTimerPaintRemainMs;
  }

  /* The expiry tail @0x457d4-0x457f4: bit 44 (0x2c) := 1, TimerOff, then
   *  tail-call checkAndDoEvent(-1, 13). Pack constants come from
   *  ROP2_PACK.timer — NEVER RoP1's 110/11. */
  _fireRoP2TimerExpiry() {
    const packTimer = this.gamePack?.timer;
    if (!packTimer) throw new Error('RoP2 timer expiry: pack descriptor has no timer block');
    setSwitchEvent(this.game, packTimer.expiryEventBit, 1);
    this._timerOffRoP2();
    this.effects.push({ type: 'timerExpiry', mapId: this.mapId, eventBit: packTimer.expiryEventBit });
    if (this.pendingMinigame !== null) {
      const slot = this.pendingMinigame.slot;
      this.pendingMinigame = null;
      this.wait = null;
      this.funcQueue = [];
      this.effects.push({ type: 'minigameAbort', mapId: this.mapId, slot, via: 'timerExpiry' });
    }
    if (this.wait === 'minigame') {
      // MiniGame_Render's drawTimer(1) still tail-calls checkAndDoEvent: the
      // expired chapter kills the parked op20 handoff exactly like
      // EventMgr_initTemp @0x3fa78 discards a script tail.
      const slot = this.pendingRequest?.slot ?? null;
      this.pendingRequest = null;
      this.wait = null;
      this.funcQueue = [];
      this.effects.push({ type: 'minigameAbort', mapId: this.mapId, slot, via: 'timerExpiry' });
    }
    return this.dispatchEvent(ROP2_TRIGGER_ENTRY, packTimer.expiryChunk);
  }

  /**
   * QA/host seam (overrides RoP1's fireTimerExpiry, which hard-codes bit 110 /
   * chunk 11): may only fire when the VM's OWN clock has actually reached
   * zero — never as a door-verb façade. Keeps the base room-idle precondition.
   */
  fireTimerExpiry() {
    this.throwIfBlocked();
    if (this.wait !== null || this.funcQueue.length > 0) {
      throw new Error(`fireTimerExpiry: event busy (wait=${this.wait}, queued=${this.funcQueue.length})`);
    }
    const t = this.game.timer2;
    if (!(t.limitMs > 0 && t.elapsedMs >= t.limitMs)) {
      throw new Error(
        `fireTimerExpiry: the VM chapter clock has not reached zero (limitMs=${t.limitMs}, elapsedMs=${t.elapsedMs}); advance it honestly first (tick/advanceGameClock/waitTimer)`,
      );
    }
    return this._fireRoP2TimerExpiry();
  }

  /*
   * EventMgr @0x39570 `_eventManager[0x370]`: world input is accepted only
   * while the map-title banner counter is NEGATIVE (bit 0x80 set,
   * `tst #0x80` @0x44d78). op48 starts the banner (step 0 → every key/tap
   * swallowed, cursor hidden); the drawTitle step edge, movie skip and map
   * load restore -1.
   */
  worldInputEnabled() {
    return (this.game.titleBannerStep | 0) < 0;
  }

  /*
   * RoP2 frame tick. `deltaMs` is the game-time slice this frame moves
   * (default: the synthetic 20 fps pace, 50 ms). The pause policy from
   * _resolved-unknowns [timer-clock-model] is encoded by WHO may accrue:
   * room-idle frames (GameFrame_Process @0x45948 resumes + GameFrame_Render
   * @0x45880 polls) and in-play minigame frames (host-driven
   * advanceGameClock(mode 1), MiniGame_Render @0x687f0/0x687a8) run the
   * chapter clock; dialogue/select/menu/script-fade/map-load frames never
   * touch it. The select countdown ticks on EVENT frames
   * (EventMgr_Render → drawSelect → drawSTimer), i.e. while wait==='select'.
   */
  /** @param {any} [deltaMs] @param {any} [clock] @param {any} [opts] @returns {any} */
  tick(deltaMs = this.gamePack?.timer?.tickMs ?? 50, clock = null, { deferPoll = false, now = null, selectRenderMs = 0, frameHeadAt = this._frameHeadAt ?? 0 } = {}) {
    const prevWallNowFn = this._activeWallNowFn;
    if (prevWallNowFn === null) {
      const liveSelectAt = this.wait === 'select' && this.select && !this.select.firstDrawDone ? (this.select.timerAnchorMs ?? null) : null;
      this._lastCallClockAnchors = { playtimeAt: null, selectAt: liveSelectAt, chapterAt: null };
    }
    if (typeof now === 'function') this._activeWallNowFn = now;
    const prevHead = this._frameHeadAt;
    this._frameHeadAt = Number.isFinite(frameHeadAt) && frameHeadAt > 0 ? frameHeadAt : 0;
    try {
      return this._tickInner(deltaMs, clock, { deferPoll, selectRenderMs, frameHeadAt: this._frameHeadAt });
    } finally {
      this._activeWallNowFn = prevWallNowFn;
      this._frameHeadAt = prevHead;
    }
  }

  /** @param {any} [deltaMs] @param {any} [clock] @param {any} [opts] @returns {any} */
  _tickInner(deltaMs = this.gamePack?.timer?.tickMs ?? 50, clock = null, { deferPoll = false, selectRenderMs = 0, frameHeadAt = this._frameHeadAt ?? 0 } = {}) {
    this.throwIfBlocked();
    this._roomTimerPaintRemainMs = null;
    this.op21HandoffFrame = false;
    this.selectRetiredThisFrame = false;
    const g = this.game;
    const d = Number.isFinite(deltaMs) && deltaMs > 0 ? deltaMs : 0;
    const frameTail = this._tickFrameTail();
    const { resumePausedChapterTimer, resumePausedModalClock, loaderReturnFrame } = this._tickResumeClocks();
    this._tickAccruePlaytime(g, d, loaderReturnFrame, resumePausedModalClock);
    this._tickChapterClock(d, resumePausedChapterTimer);
    this._tickRoomCameraFrame();
    if (this.pendingMinigame !== null) {
      this._servicePendingMinigame();
      this.advanceEvtSprFrame();
      return this.snapshot();
    }
    if (this.wait === 'screenFx') return this._tickScreenFxWait(g);
    if (this.wait === 'udada') {
      const udadaSnap = this._tickUdadaWait();
      if (udadaSnap !== null) return udadaSnap;
    }
    if (this.wait === 'title') return this._tickTitleWait(g);
    if (this.wait === 'loader') return this._tickLoaderWait();
    return this._tickTail(d, frameTail, clock, { deferPoll, selectRenderMs, frameHeadAt });
  }

  _tickFrameTail() {
    let frameTail;
    if (this._mainFramePreStepped) {
      frameTail = this._preSteppedFrameTail;
      this._mainFramePreStepped = false;
    } else {
      frameTail = this.gameFrameCount;
      this.stepMainFrame();
    }
    return frameTail;
  }

  _tickResumeClocks() {
    // D5 world-clock fold: GameFrame_Process @0x45940 accrues _lPlayTime EVERY
    // game frame — the pump's 50 ms slice is that frame (dialogue/popup/fade
    // frames run inside EventMgr_Render's GameFrame walk and accrue too; the
    // menu, quicksave and notify pauses are the @0x44ec4/@0x45b48/@0x43148
    // edges, and the pump stops calling tick() exactly for the menu/terminal
    // owners). The @0x42ad0 clamp folds back into RAM here; the clearCnt==1
    // rank copy @0x419b8/@0x41a50 lives on the save lane (saves.js codec).
    // The importCheckpoint LOAD frame (native LoadFrame_Process @0x5b77c ->
    // GameData_LoadGame + GameFrame_loadRes) owns `entrySettle`: the restored
    // _lPlayTime must stay EXACTLY the saved word — the clock resumes on the
    // first live tick after the load, exactly like timer2's paused re-arm.
    const resumePausedModalClock = this._playtimePausedByModal === true;
    const loaderReturnFrame = this.wait === 'loader' && this.pendingLoader?.kind === 5; // LoadFrame_Process lw5 @0x5b740: no _lPlayTime fold
    const isGameFrame = this.wait === null && this.funcQueue.length === 0 && !this.skipping;
    const resumePausedChapterTimer = isGameFrame && !this.entrySettle && !loaderReturnFrame
      && Boolean(this.game.timer2?.paused && this.game.timer2?.loaded && this.game.timer2?.limitMs > 0);
    if (resumePausedChapterTimer) {
      // S06-V02: GameFrame_Process @0x458b4 tests chapter pause G+0x28 first (@0x458bc)
      // and calls TimerPause(0) @0x4594c before testing playtime pause G+0x38 (@0x458cc).
      this.pauseGameTimer(false);
    }
    if (resumePausedModalClock) {
      this._playtimePausedByModal = false; // EventMgr_Render @0x3fcd0 PlaytimePause(0): re-anchor only
      this._playtimeMidFrameOffsetMs = 0;
      if (!this.entrySettle && !loaderReturnFrame && !this.playTimePaused) {
        this._lastCallClockAnchors.playtimeAt = this._sampleWallClockNow();
      }
    }
    return { resumePausedChapterTimer, resumePausedModalClock, loaderReturnFrame };
  }

  /** @param {any} g @param {any} d @param {any} loaderReturnFrame @param {any} resumePausedModalClock @returns {any} */
  _tickAccruePlaytime(g, d, loaderReturnFrame, resumePausedModalClock) {
    if (!this.entrySettle && !loaderReturnFrame) {
      if (this.playTimePaused) {
        // S18-01: GameFrame_Process @0x458c8-0x458d4 -> @0x45940 (and
        // EventMgr_Render @0x3fb2c -> @0x3fcd0) calls PlaytimePause(0) at the
        // head of the first resumed frame, stamping G[0x30] = now with zero
        // fold into _lPlayTime.
        this.playTimePaused = false;
        this._playtimeMidFrameOffsetMs = 0;
        this._lastCallClockAnchors.playtimeAt = this._sampleWallClockNow();
      } else if (d > 0 && !resumePausedModalClock) {
        const offset = this._playtimeMidFrameOffsetMs > 0 ? this._playtimeMidFrameOffsetMs : 0;
        const skipMs = offset > 0 ? Math.min(d, offset) : 0;
        this._playtimeMidFrameOffsetMs = offset - skipMs;
        const netPlayMs = d - skipMs;
        if (netPlayMs > 0) {
          this._applyTickPlaytime(g, netPlayMs);
        }
      }
    }
  }

  /** @param {any} d @param {any} resumePausedChapterTimer @returns {any} */
  _tickChapterClock(d, resumePausedChapterTimer) {
    // SP4 / S02-V02 / S18-03: the chapter wall clock runs on EVERY frame unless
    // a pause owner holds it — EventMgr/loader frames accrue here (no poll; the
    // drawTimer poll runs only in the idle branch below) and so do SKIPPED
    // frames: EventMgr_KeyPressed' '#' arm @0x3d378-@0x3d398 only sets
    // [em+0x17], movieSkip @0x3b46c never calls GameFrame_TimerPause, and
    // GameFrame_getCurRemainTime @0x43058 derives remain from the live wall
    // time (@0x4308c-@0x430b0), so the real interval of a skip frame is lost
    // from the clock exactly like any other frame. The skip-drive helpers keep
    // their synthetic ticks neutral by passing 0 (see boot.js pumpRoute /
    // tests/headless/rop2-scene-model.mjs pumpMirror), never by dropping real
    // elapsed time here. The load frame needs no gate (loadTimer arrives
    // paused).
    // S11-03: EventMgr_movieSkip @0x3b46c cases 0x1f/0x44/0x48/0x4a (@0x3b50c/
    // @0x3b5a0/@0x3b5b0/@0x3b5b8 -> @0x3b5d4) call EventMgr_stopSkip @0x3960c
    // (clearing only [ev+0x17] @0x39620) and return 0, servicing this frame as
    // an ordinary tickMovie wait.
    if (this.skipping && this._isMovieSkipStopPopup()) {
      this.skipping = false;
    }
    if (d > 0 && !resumePausedChapterTimer) {
      const netChapterMs = this._consumeRoomTimerPrecharge(d);
      if (netChapterMs > 0) {
        this.accrueChapterTime(netChapterMs);
        if (this._frameHeadAt > 0) {
          this._lastCallClockAnchors.chapterAt = this._frameHeadAt;
        }
      }
    }
  }

  _tickRoomCameraFrame() {
    // [vm-parity] `Map_procCamera @0x60698` has exactly three callers:
    // GameFrame_Render @0x45854 (the ROOM-idle frame: every frame), and —
    // on EVENT frames, whose render is EventMgr_Render @0x3fb08 (tickEvent +
    // Map_drawMap, never procCamera) — only EventMgr_tickMovie's Map_isEffOn
    // arm @0x3dff0 and movieSkip's @0x3b650, i.e. while the last opcode's
    // arm is the camera arm (`_parkCameraArm`). A camera effect left running
    // under any other event park (dialogue, delay, select, popup, …) is
    // FROZEN natively; the old unconditional per-tick step ran it through
    // them in parallel.
    const roomFrame = this.wait === null && this.funcQueue.length === 0;
    if (roomFrame && this.camFx.state !== 0) {
      if (this.skipping) this.finishCameraFxInstant();
      else this.stepCameraFx();
    }
    // GameFrame_Render @0x45858: Map_drawMap right after that procCamera —
    // its blind-in / cover-out post-paint step (round-2 item 4).
    if (roomFrame && !this.skipping) this._drawMapPostPass();
  }

  /** @param {any} g @returns {any} */
  _tickScreenFxWait(g) {
    if (this.skyWait) return this._tickScreenFxSky(g);
    if (this.cursorMoveWait && !this.screenFx.active) return this._tickScreenFxCursor(g);
    if (this.mapFadeWait) return this._tickScreenFxMapFade(g);
    return this._tickScreenFxGeneric(g);
  }

  /** @param {any} g @returns {any} */
  _tickScreenFxSky(g) {
    // tickMovie case 25 @0x3df50: busy while [ev+0x4e0] && [ev+0x4e1] != 3,
    // then THIS frame's EventMgr_Render drawSkyImg (@0x3fbd8) walks one
    // step. Under skip movieSkip case 25 (@0x3b4f4 → @0x3b5cc) reports
    // done at once and EventMgr_Render draws nothing (@0x3fb6c).
    if (!this.skipping && rop2SkyBusy(this.sky)) {
      stepRoP2Sky(this.sky);
      this.advanceEvtSprFrame();
      return this.snapshot();
    }
    this.skyWait = false;
    this.wait = null;
    const resumed = this._tickResumeAfterPump(g);
    if (resumed !== null) return resumed;
    stepRoP2Sky(this.sky); // this frame's render: phase 3 keeps sky 1 up
    this.advanceEvtSprFrame();
    return this.snapshot();
  }

  /** @param {any} g @returns {any} */
  _tickScreenFxCursor(g) {
    // tickMovie cases 7/8 @0x3df84-0x3df98: `bl Cursor_isCursorMoving;
    // beq not-busy; bl Cursor_procCursor; mov r0,#1` — the completing
    // step still reports BUSY; the script resumes the frame after. Under
    // skip movieSkip @0x3b5e0-0x3b5f4 runs ONE procCursor (its skip arm
    // lands the move) iff Map_isEffOn, then reports not busy.
    if (!this.skipping && cursorIsMoving(this.cursorBlock)) {
      cursorProcCursor(this._camCtx());
      this.advanceEvtSprFrame();
      return this.snapshot();
    }
    if (this.skipping && this.camFx.effOn) cursorProcCursor(this._camCtx());
    this.cursorMoveWait = false;
    this.wait = null;
    const resumed = this._tickResumeAfterPump(g);
    if (resumed !== null) return resumed;
    this.advanceEvtSprFrame();
    return this.snapshot();
  }

  /** @param {any} g @returns {any} */
  _tickScreenFxMapFade(g) {
    // tickMovie Map_isEffOn arm @0x3dfe4-0x3dff8: `bl Map_isEffOn; cmp
    // r0,#0; beq @0x3deb0` (not busy → EventMgr_tick resumes the script
    // in THIS frame) else `bl Map_procCamera; mov r0,#1` — the step that
    // clears [camera+0x2c] still reports BUSY, so the script resumes on
    // the NEXT frame (the old port resumed on the terminal step's frame).
    // Under skip, movieSkip @0x3b644-0x3b654 runs ONE procCamera (the
    // skip snap arms) and returns 1 → tickMovie @0x3dee4 not busy →
    // the script resumes in the same frame.
    if (this.camFx.effOn && !this.skipping) {
      this.stepCameraFx();
      this.advanceEvtSprFrame();
      return this.snapshot();
    }
    if (this.camFx.effOn) this.finishCameraFxInstant();
    this.mapFadeWait = false;
    this.wait = null;
    const resumed = this._tickResumeAfterPump(g);
    if (resumed !== null) return resumed;
    this.advanceEvtSprFrame();
    return this.snapshot();
  }

  /** @param {any} g @returns {any} */
  _tickScreenFxGeneric(g) {
    // tickMovie @0x3df34 (57/59): one procEvt step per frame while busy;
    // the script does NOT advance on the finishing frame (the arm still
    // returns BUSY), so completion clears the wait WITHOUT a same-tick
    // pump — the next tick resumes.
    if (this.skipping) {
      // movieSkip @0x3b5bc: procEvt's skip arm finishes in ONE call, then
      // the script advances.
      this.finishScreenFxInstant();
      this.wait = null;
      const resumed = this._tickResumeAfterPump(g, true);
      return resumed;
    }
    this.stepScreenFx();
    // The finishing frame is still BUSY (tickMovie returns 1 while the
    // script park lives, @0x3fa3c-0x3fa48), so it must never expose
    // wait===null with a running script: the host publishes 'idle' on
    // wait===null ALONE and a real tap in that one-frame window would hit
    // the world pipeline against a busy EventMgr (native routes it to
    // EventMgr instead — inert). Park the frame on the port's one-frame
    // 'yield': the next tick's tickNormal('yield') clears it and pumps the
    // script, exactly the frame the native tickEvent resumes on.
    if (!this.screenFx.active) this.wait = 'yield';
    this.advanceEvtSprFrame(); // Render-phase: single (effect waits are never talk)
    return this.snapshot();
  }

  /** @param {any} g @param {any} [forceTick] @returns {any} */
  _tickResumeAfterPump(g, forceTick = false) {
    this.pump();
    if (!forceTick && !this.skipping) return null;
    if (this.wait === 'yield' || this.wait === 'title') {
      this.advanceEvtSprFrame();
      return this.snapshot();
    }
    const skippedSnap = this.core.tick();
    if (this.wait !== 'title' && (g.titleBannerStep | 0) >= 0) g.titleBannerStep = -1;
    this.advanceEvtSprFrame();
    return skippedSnap;
  }

  /** @param {any} g @returns {any} */
  _tickTitleWait(g) {
    // GameFrame_drawTitle @0x44060: +1 step per render frame; at step 25
    // (@0x43e20) the banner frees itself and world input returns (-1).
    if (this.skipping) {
      // EventMgr_movieSkip case 48 @0x3b630: skip forces the byte to -1.
      g.titleBannerStep = -1;
      this.effects.push({ type: 'titleDone', mapId: this.mapId, via: 'skip' });
      this.wait = null;
      this.pump();
      this.advanceEvtSprFrame();
      return this.snapshot();
    }
    // [S01-04] Native tickMovie @0x3df70 tests [em+0x370] bit 0x80 BEFORE
    // drawTitle runs. drawTitle @0x43dd4 reads the step, paints frames 0-24,
    // and INCREMENTS at the tail @0x44060. Step 25's computed alpha has the
    // high bit set (@0x43e14), so drawTitle frees the banner and writes
    // step=0xff — but tickMovie already reported busy for that frame.
    // The NEXT frame (26) sees 0xff → high bit set → clears opcode → not
    // busy. At step 25, GameFrame_drawTitle @0x43e14..0x43e28 frees the banner
    // (strb -1 @0x43e24) without painting, but tickMovie already reported
    // busy for that frame. Callback 27 sees step -1 (bit 0x80 set @0x3df78)
    // -> clears opcode @0x3deb0 -> resumes.
    if ((g.titleBannerStep | 0) < 0) {
      // Banner was freed to -1 on the previous callback; tickMovie @0x3df80
      // clears opcode 48 and returns 0 to resume script.
      this.wait = null;
      this.pump();
      this.advanceEvtSprFrame();
      return this.snapshot();
    }
    g.titleBannerStep = (g.titleBannerStep | 0) + 1;
    if ((g.titleBannerStep | 0) > 24) {
      g.titleBannerStep = -1;
      this.effects.push({ type: 'titleDone', mapId: this.mapId });
      this.advanceEvtSprFrame();
      return this.snapshot();
    }
    this.advanceEvtSprFrame();
    return this.snapshot();
  }

  _tickLoaderWait() {
    // [S01-07] Native LoadFrame_Process @0x5b6f8: kind 4/5 runs on the frame
    // AFTER the loader frame was installed. Frame 1 parked on wait: 'loader'
    // while preserving prior display; this frame (Frame 2) processes the
    // destination map load / main menu handoff.
    const loader = this.pendingLoader;
    this.pendingLoader = null;
    this.wait = null;
    if (loader) {
      if (loader.kind === 4) {
        this.effects.push({ type: 'mapLoad', mapId: this.mapId, targetMapId: loader.targetMapId, loadWhat: 4 });
        this.enterMap(loader.targetMapId);
        // S21-03: timerCB @0x68c60 runs MainFrame_Render @0x68c84 right after LoadFrame_Process @0x5b6f8.
        // The newly installed EventMgr owner runs its Render in the same callback (EventMgr_Render @0x3fb08
        // -> EventMgr_tickEvent @0x3fb5c), advancing the entry wait before drawing without an extra MainFrame step.
        this._serviceDestinationEventRender();
      } else if (loader.kind === 5) {
        this.effects.push({ type: 'mapLoad', mapId: this.mapId, targetMapId: null, loadWhat: 5 });
      }
    }
    this.advanceEvtSprFrame();
    return this.snapshot();
  }

  /** @param {any} d @param {any} frameTail @param {any} clock @param {any} opts @returns {any} */
  _tickTail(d, frameTail, clock, { deferPoll, selectRenderMs, frameHeadAt }) {
    const g = this.game;
    let selectClosedThisFrame = false;
    if (this.wait === null && this.funcQueue.length === 0) {
      // Defensive: `_bSkipEvent` is EVENT-frame state (initTemp clears it at
      // the terminus @0x37fbc), so a skip flag on an idle room is unreachable
      // natively; refuse the resume+poll in that state anyway (the frame's
      // chapter accrual above already happened, exactly like any other frame).
      // Otherwise this IS the GameFrame_Render
      // @0x45880 owner: resume edge (@0x45948) then the drawTimer poll.
      if (!this.skipping) {
        this.pauseGameTimer(false); // GameFrame_Process resume edge
        if (!deferPoll) this.pollTimer(0, clock);
      }
    } else if (this.wait === 'select' && d > 0) {
      const live = this.select;
      this.advanceGameTime(d, frameTail, selectRenderMs, frameHeadAt);
      // EventMgr_Render @0x3fb5c calls tickEvent before drawSelect @0x3fc04:
      // drawSelect @0x3d918 cmp #8 closes the selection popup on the render tail.
      // The frame which closes phase 8 still observed an active selection in tickEvent,
      // so the following script opcode executes on the NEXT frame.
      if (this.wait !== 'select' || this.select !== live) {
        selectClosedThisFrame = true;
        this.selectRetiredThisFrame = true;
      }
    }
    let snap = selectClosedThisFrame ? this.snapshot() : this.core.tick();
    if (!this.op21HandoffFrame && this.wait === 'select' && this.select && this.select.timerTotalSec > 0 && !this.select.firstDrawDone) {
      this._drawRoP2SelectTimer(0, { answered: false, renderMs: selectRenderMs, frameHeadAt, creation: true });
      snap = this.snapshot();
    }
    if (this.wait !== 'title' && (g.titleBannerStep | 0) >= 0) g.titleBannerStep = -1;
    this.advanceEvtSprFrame();
    return snap;
  }

  /** @param {any} g @param {any} netPlayMs @returns {any} */
  _applyTickPlaytime(g, netPlayMs) {
    // ORIGINAL-BUG P2-S18-R4-01 (gated under Approved ROP2-B24): resumed frames accrue onto the banked signed total (@0x42fe8-@0x42ff8 has no lower bound)
    let prior = Number.isFinite(g.playTimeMs) ? g.playTimeMs : 0;
    if (prior < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameFrame_Process:floor-negative-playtime', { mapId: this.mapId, prior })) {
      prior = 0;
    }
    g.playTimeMs = prior + netPlayMs;
    if (this._frameHeadAt > 0) {
      this._lastCallClockAnchors.playtimeAt = this._frameHeadAt;
    } else if (this._lastCallClockAnchors.playtimeAt !== null) {
      this._lastCallClockAnchors.playtimeAt += netPlayMs;
    }
  }

  _tickUdadaWait() {
    // [vm-parity] tickMovie case 63 @0x3dec4 at the frame start: `bl
    // Map_getUdada; tst r0,#0x80; bne not-busy` — busy while the
    // [camera+0x3d] counter is >= 0, then this frame's Map_drawMap pass.
    // Approved ROP2-B01 (docs/rop2-original-bug-fixes.md): a skip raised
    // while the counter is still >= 0 ends the flash on this frame. The
    // original hangs there: under skip EventMgr_Render returns before
    // Map_drawMap (@0x3fb6c-0x3fb74), movieSkip's case 63 only returns 0
    // (@0x3b58c), and EventMgr_KeyPressed drops every key while the skip
    // byte holds (@0x3d2b4-0x3d2bc), so the counter never moves again.
    // The port applies drawMap's own skip arm (stepUdada, @0x5fa38-0x5fa4c:
    // counter := 7 → -1, EvtSpr 2 freed @0x5fa78) and paints no flash fill
    // from this frame on (udadaDrawn := -1); the next frame resumes the
    // script with skip still raised. A skip raised before op63 keeps the
    // native setter no-op (Map_setUdada @0x5df34, the op63 case).
    if ((this.camFx.udada | 0) >= 0) {
      if (this.skipping) {
        if (applyRoP2Patch(this.patchPolicy, 'ROP2-B01', 'EventMgr_tickMovie:op63-udada-skip', { mapId: this.mapId, udada: this.camFx.udada })) {
          this.stepUdada();
        }
        // strict-original: native ARM32 hang — EventMgr_Render returns before Map_drawMap under skip (@0x3fb6c..@0x3fb74)
      } else {
        this.stepUdada();
      }
      this.advanceEvtSprFrame();
      return this.snapshot();
    }
    this.wait = null; // not busy → EventMgr_tick resumes in this frame (super.tick pumps)
    return null;
  }

  _serviceDestinationEventRender() {
    if (this.wait === null && this.funcQueue.length === 0) return;
    if (this.wait === 'loader') return;
    if (this.releaseFinishedSprite()) return;
    const g = this.game;
    if (this.wait === 'udada') return this._serviceDestUdada();
    if (this.wait === 'title') return this._serviceDestTitle(g);
    if (this.skipping) {
      this.tickSkipping();
      return;
    }
    if (this.wait === 'screenFx') return this._serviceDestScreenFx(g);
    this.tickNormal();
  }

  _serviceDestUdada() {
    if ((this.camFx.udada | 0) >= 0) {
      this.stepUdada();
      this.advanceEvtSprFrame();
      return;
    }
    this.wait = null;
    this.pump();
    this.advanceEvtSprFrame();
    return;
  }

  /** @param {any} g @returns {any} */
  _serviceDestTitle(g) {
    if (this.skipping) {
      g.titleBannerStep = -1;
      this.effects.push({ type: 'titleDone', mapId: this.mapId, via: 'skip' });
      this.wait = null;
      this.pump();
      this.advanceEvtSprFrame();
      return;
    }
    if ((g.titleBannerStep | 0) < 0) {
      this.wait = null;
      this.pump();
      this.advanceEvtSprFrame();
      return;
    }
    // Native same-callback order: EventMgr_Render @0x3fb5c runs tickEvent
    // (tickMovie @0x3df70-0x3df80 only tests bit 0x80 of the pre-draw byte),
    // then GameFrame_drawTitle @0x3fc1c paints the CURRENT step (read
    // @0x43dd4, wash @0x43e54) and increments only at its tail
    // @0x4405c-0x44060. The port painter (boot renderRoom) consumes the
    // live titleBannerStep after this tick, and the next tick's title arm
    // applies that post-draw +1 before its own paint. So this creation
    // callback must hold the step (op48 left it at 0) and only stay busy:
    // it paints step 0 at 20%, steps 1..24 follow on callbacks 2..25,
    // callback 26 frees while busy, and callback 27 resumes.
    if ((g.titleBannerStep | 0) > 24) {
      // Entry step 25: drawTitle @0x43e14-0x43e24 frees to -1 without
      // painting, but tickMovie already reported busy for this callback.
      g.titleBannerStep = -1;
      this.effects.push({ type: 'titleDone', mapId: this.mapId });
      this.advanceEvtSprFrame();
      return;
    }
    this.advanceEvtSprFrame();
    return;
  }

  /** @param {any} _g @returns {any} */
  _serviceDestScreenFx(_g) {
    if (this.mapFadeWait) {
      if (this.camFx.effOn) {
        this.stepCameraFx();
      } else {
        this.mapFadeWait = false;
        this.wait = null;
        this.pump();
      }
    } else if (this.skyWait) {
      if (!this.skipping && rop2SkyBusy(this.sky)) {
        stepRoP2Sky(this.sky);
      } else {
        this.skyWait = false;
        this.wait = null;
        this.pump();
      }
    } else if (this.cursorMoveWait && !this.screenFx.active) {
      if (!this.skipping && cursorIsMoving(this.cursorBlock)) {
        cursorProcCursor(this._camCtx());
      } else {
        if (this.skipping && this.camFx.effOn) cursorProcCursor(this._camCtx());
        this.cursorMoveWait = false;
        this.wait = null;
        this.pump();
      }
    } else {
      this.stepScreenFx();
      if (!this.screenFx.active) this.wait = 'yield';
    }
    return;
  }


  // ---- event effect layer (EventMgr_setEffectImage 0x3e8b0, setMosaic
  // 0x39630, setPTone 0x39234, procEvt 0x392f4, drawEffSprite 0x3be48,
  // Map_setMapDelete 0x5cc74, Map_setFadeInOUt 0x5ccb0; decode in
  // .analysis/rop2/opening-cinematic.md) ----

  _resetEvtSprOnMapLoad() {
    const hasLive = this.evtSprCount > 0 || this.evtSpr.some(/** @param {any} slot @returns {any} */ (slot) => slot?.loaded === true);
    // Approved ROP2-B22 (S03-R7-01): free active EvtSpr slots before zeroing evtSprCount on map load.
    if (hasLive && applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'EventMgr_initValue:free-evtspr-before-zero', {
      mapId: this.mapId,
      prevCount: this.evtSprCount,
    })) {
      this.freeAllEvtSpr();
      return;
    }
    this.evtSprCount = 0;
  }

  /** @param {any} id @returns {any} */
  _findReusableEvtSprSlot(id) {
    for (let i = 0; i < this.evtSpr.length; i += 1) {
      if (this.evtSpr[i] !== null && this.evtSpr[i].id === id) return i;
    }
    let bestIdx = -1;
    let bestSeq = Infinity;
    for (let i = 0; i < this.evtSpr.length; i += 1) {
      const slot = this.evtSpr[i];
      if (slot !== null && toSigned8(slot.mode) === 2) {
        const seq = this._evtSprOrder[i] ?? i;
        if (seq < bestSeq) {
          bestSeq = seq;
          bestIdx = i;
        }
      }
    }
    return bestIdx;
  }

  /* EventMgr_loadEvtSpr(a,b,c,d) @0x3e7b4: slot bytes + count, max 2 slots. */
  /** @param {any} a @param {any} b @param {any} c @param {any} d @returns {any} */
  loadEvtSpr(a, b, c, d) {
    const id = toSigned8(a);
    let index = this.evtSprCount;
    if (this.evtSprCount > 1) {
      // Approved ROP2-B22 (S03-R7-01): reuse matching id slot or oldest finished mode===2 slot instead of dropping loads.
      index = this._findReusableEvtSprSlot(id);
      if (index < 0 || !applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'EventMgr_loadEvtSpr:reuse-slot-when-full', {
        mapId: this.mapId,
        id,
        slotIndex: index,
      })) {
        return; // `cmp #1 / ble` @0x3e7e8: a third load is ignored
      }
    } else {
      this.evtSprCount = index + 1;
    }
    this.evtSpr[index] = {
      id,
      mot: toSigned8(b),
      mode: toSigned8(c),
      pos: toSigned8(d),
      // S04-V02: SP_loadSprite @0x72440 called by EventMgr_loadEvtSpr @0x3e878
      // unconditionally resets slot+0x44 counter to 0 (@0x72a1c mov r3,#0; strb r3,[r0,#0x38]).
      frame: 0,
      loaded: this.evtSprResolver.loadable(id),
    };
    this._evtSprOrder[index] = ++this._evtSprSeq;
  }

  /* EventMgr_changeMotEvtSpr(a,b,c) @0x391d4: match slot id, rewrite mot/mode. */
  /** @param {any} a @param {any} b @param {any} c @returns {any} */
  changeMotEvtSpr(a, b, c) {
    const id = toSigned8(a);
    for (const slot of this.evtSpr) {
      if (slot !== null && slot.id === id) {
        slot.mot = toSigned8(b);
        slot.frame = 0; // +0x44 reset @0x39208
        slot.mode = toSigned8(c);
      }
    }
  }

  /*
   * EventMgr_freeAllSpr @0x3e678: freeEvtSpr(0/1) release the handles, then
   * ev[0x458] = 0 unconditionally. The slot BYTES (id/mot/mode/pos/frame)
   * are NOT cleared — a later load overwrites all but the frame counter, and
   * op12 matches the stale ids until then. The port keeps the stubs with
   * loaded=false (handle 0: never drawn, never advanced).
   */
  /* EventMgr_freeEvtSprIdx(id) @0x3e744: freeEvtSpr(0/1) for each slot whose
   *  id byte [+0x3cb] matches; freeEvtSpr @0x3e60c releases a live handle and
   *  decrements [ev+0x458] (a handle-less slot is left alone). */
  /** @param {any} id @returns {any} */
  freeEvtSprIdx(id) {
    this.evtSpr = this.evtSpr.map(/** @param {any} slot @returns {any} */ (slot) => {
      if (slot === null || slot.id !== id || !slot.loaded) return slot;
      this.evtSprCount = Math.max(0, this.evtSprCount - 1);
      return { ...slot, loaded: false };
    });
  }

  /* One Map_drawMap udada pass (@0x5f9b0-0x5fa78): v = s8 [camera+0x3d];
   *  v < 0 → nothing; else v+1 (skip → 7, @0x5fa38-0x5fa4c); v > 6 → -1 and
   *  EventMgr_freeEvtSprIdx(2) (@0x5fa64-0x5fa78). The flash fills for
   *  v = 1,2,4,5 (@0x5f9c0 table) are the room painter's to draw. A pass
   *  under skip (only the approved ROP2-B01 step-through reaches one; native
   *  EventMgr_Render paints nothing under skip, @0x3fb6c-0x3fb74) paints no
   *  fill: udadaDrawn := -1, which nothing else resets before the next map
   *  load, so no stale fill outlives the counter. */
  stepUdada() {
    const fx = this.camFx;
    if ((fx.udada | 0) < 0) return false;
    // the @0x5f9c0 flash switch paints this pass's value (nothing under skip)
    fx.udadaDrawn = this.skipping ? -1 : fx.udada;
    let v = (fx.udada + 1) & 0xff;
    if (this.skipping) v = 7;
    if (toSigned8(v) > 6) {
      fx.udada = -1;
      this.freeEvtSprIdx(2);
    } else {
      fx.udada = v;
    }
    return true;
  }

  freeAllEvtSpr() {
    this.evtSpr = this.evtSpr.map(/** @param {any} slot @returns {any} */ (slot) => (slot === null ? null : { ...slot, loaded: false }));
    this.evtSprCount = 0;
    this._evtSprOrder = [0, 0];
  }

  /*
   * EventMgr_loadFocusLine @0x3bde8: latch [ev+0x45f] := 1, stage the CCTR
   * pair when [ev+0x460] is empty, reset the [ev+0x4a0] counter — the reset
   * runs unconditionally (@0x3be2c/30), so a reload restarts the animation.
   */
  loadFocusLine() {
    this.focusLine.active = true;
    this.focusLine.loaded = this.focusLineResolver.loadable();
    this.focusLine.frame = 0;
  }

  /*
   * EventMgr_freeFocusLine @0x3bc00: latch := 0, release the staged handle
   * (the counter byte is untouched).
   */
  freeFocusLine() {
    this.focusLine.active = false;
    this.focusLine.loaded = false;
  }

  /*
   * drawFocusLine's counter advance (@0x3bbe4/0x3bbe8): the draw stores
   * SP_drawSprite's return + 1 — the requested s8 cell, or 0 when it was out
   * of range (resolveEffectStoredFrame). Runs once per event frame (the talk
   * arm rejoins at @0x3fbf8 BEFORE the latch read, so unlike EvtSpr there is
   * no talk double-step).
   * Snapshots the drawn frame BEFORE advancing (native order: draw @0x3bbe0,
   * then store @0x3bbe4 — S04-02).
   */
  stepFocusLine() {
    const st = this.focusLine;
    if (!st.active || st.loaded === false) return;
    const stored = resolveEffectStoredFrame(toSigned8(st.frame), this.focusLineResolver.maxFrame());
    st.drawnFrame = toSigned8(st.frame); // snapshot for the host (S04-02)
    st.frame = (stored + 1) & 0xff;
  }

  /* Map_setMapDelete(on, param) @0x5cc74. */
  /** @param {any} onByte @param {any} param @returns {any} */
  setMapDelete(onByte, param) {
    const on = toSigned8(onByte) === 1 ? 1 : 0;
    const nextColor = on ? param >>> 0 : 0;
    // ORIGINAL-BUG P2-S03-R2-V01 (gated under Approved ROP2-B22): Map_setMapDelete @0x5cc88-0x5cc90 early-returns when [camera+0x3b] already equals on, ignoring a colour change while map-delete is active
    if (this.mapDelete.on === on) {
      if (on === 1 && this.mapDelete.color !== nextColor
        && applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'Map_setMapDelete:update-color-while-on', {
          mapId: this.mapId,
          prevColor: this.mapDelete.color,
          nextColor,
        })) {
        this.mapDelete.color = nextColor;
      }
      return;
    }
    this.mapDelete.on = on;
    this.mapDelete.color = nextColor;
  }

  /* EventMgr_setMosaic(a, b) @0x39630. */
  /** @param {any} aByte @param {any} bByte @returns {any} */
  setMosaic(aByte, bByte) {
    const a = toSigned8(aByte);
    const b = toSigned8(bByte);
    if (this.skipping) {
      if (a === 1) this.mosaic.level = 100;
      else if (a === 2) this.mosaic.level = 2;
      else if (a === 0) this.mosaic.level = 0;
      return;
    }
    if (a === 0) {
      this.mosaic.level = 0;
      return;
    }
    this.mosaic.level = a === 1 ? 2 : 100;
    this.mosaic.counter = b & 0xff;
    let step = nativeIdiv(98, b) & 0xff; // @0x39694
    if (step === 0) step = 1;
    if (a !== 1) step = (0 - step) & 0xff;
    this.mosaic.step = step;
    this.screenFx.kind = 2;
    this.screenFx.active = true;
  }

  /* EventMgr_setPTone(on, color, steps, d, m) @0x39234. operands[0..7]. */
  /** @param {any} operands @returns {any} */
  setPTone(operands) {
    const on = toSigned8(operands[0]) === 1 ? 1 : 0;
    const color = operandWord32(operands);
    const steps = toSigned8(operands[5]);
    const m = toSigned8(operands[6]);
    const d = toSigned8(operands[7]);
    if (this.skipping) {
      this.ptone.on = on;
      this.ptone.mode = m;
      if (on !== 0) {
        this.ptone.level = steps & 0xff;
        // Approved ROP2-B22 (S04-R7-01): store color and target on skipping on!==0 snap.
        if (applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'EventMgr_setPTone:skip-store-color-target', {
          mapId: this.mapId,
          color,
          target: steps & 0xff,
        })) {
          this.ptone.color = color;
          this.ptone.target = steps & 0xff;
        }
      } else {
        this.ptone.color = 0;
        this.ptone.on = 0;
        this.ptone.level = 0;
      }
      return;
    }
    this.ptone.color = color;
    this.ptone.counter = (steps > 100 ? 2 : d) & 0xff; // @0x39288-0x39290
    this.screenFx.kind = 1;
    this.ptone.mode = m;
    this.screenFx.active = true;
    this.ptone.on = 1;
    this.ptone.target = steps & 0xff;
    if (on === 0) {
      this.ptone.level = steps & 0xff;
      this.ptone.step = (0 - nativeIdiv(steps, d)) & 0xff;
    } else {
      this.ptone.level = 0;
      this.ptone.step = nativeIdiv(steps, d) & 0xff;
    }
  }

  /* Map_setFadeInOUt(on, c, n) @0x5ccb0: arm camera state 16. */
  /** @param {any} onByte @param {any} cByte @param {any} nByte @returns {any} */
  setMapFadeInOut(onByte, cByte, nByte) {
    const on = toSigned8(onByte) === 1 ? 1 : 0;
    const c = toSigned8(cByte);
    const n = nByte & 0xff;
    // Fade-in reveals the map immediately under the still-opaque overlay;
    // fade-out keeps it live until the terminal frame hides it.
    if (on === 0) this.mapDelete.on = 0; // @0x5ccdc strbeq r5,[+0x3b]
    this.camFx.reveal = on; // [camera+0x50] `strb r5,[r0,#0x50]` @0x5cce0 — the
    // reveal latch EVERY camera-effect termination re-applies to the
    // map-delete byte (@0x60978 [map+0x3b] := [map+0x50] != 0).
    if (this.skipping) {
      // [round-2 item 4] @0x5cce4-0x5cd08: under the skip byte the setter
      // ONLY snaps the delete flag — `[+0x3b] := (on != 0)` — and returns:
      // no colour write ([+0x48] keeps its value), no level/step, no count,
      // no Map_isEffOn, no camera state. (op54's own arm clears skip first,
      // @0x3ebe4, so no shipped path reaches this; it is the setter's own
      // contract.)
      this.mapDelete.on = on !== 0 ? 1 : 0;
      return;
    }
    // [map+0x48] is ONE cell shared by map-delete and the fade: both draws
    // read it, both setters write it (@0x5cc8c str / @0x5cd38-0x5cd40).
    this.mapDelete.color = c === 0 ? 0 : 0x00ffffff;
    this.mapFade.dir = on;
    this.mapFade.level = on !== 0 ? 100 : 1; // @0x5cd1c-@0x5cd34
    const step = nativeIdiv(100, n) & 0xff;
    this.mapFade.step = on !== 0 ? (0 - step) & 0xff : step;
    this.mapFade.busy = true;
    this.mapFade.param = n;
    this.camFx.count = n; // @0x5cd48 strb r1(n & 0xff),[map+0x27] (the shared ramp cell)
    this.mapFadeWait = true;
    this.camFx.effOn = 1; // [map+0x2c] @0x5cd44 / Map_isEffOn @0x5cfc8
    this.camFx.state = 16; // Map_setCameraState(0x10) @0x5cd0c
  }

  // ---- camera effect layer (p2a-screen-effect-ops-unmodelled, F4) ----
  // `EventMgr_setScreenEffect @0x3aad4` (token pre-read
  // `EventMgr_setScreenEffectToken @0x3a6e0`, table @0x3a6f8) arms the
  // `Map_procCamera @0x60698` state byte (Map_setCameraState @0x5c4a8) and
  // the [camera+0x22..0x51] ramp cells; `Map_drawMap @0x5f0a8` paints them
  // (src/render/rop2/effects.js mirrors of @0x5fd4c/@0x5fe18/@0x5ff34/
  // @0x5fc60/@0x5f954/@0x5f13c) while `Map_isEffOn @0x5cfc8` = [camera+0x2c].
  // [vm-parity] The yielding ops (the @0x3eb4c epilogue family — op51/op53/
  // op55 take the @0x3ebf4 continue arm) park on tickMovie's Map_isEffOn
  // arm (`_parkCameraArm`), which is also the ONLY event-frame caller of
  // procCamera: the ramp runs while the script waits for it, never in
  // parallel with a later park (see tick()).

  /* Map_setBlind @0x5c89c (op49): on = (s8(op0)==1), type = s8(op1)%100. */
  /** @param {any} onByte @param {any} typeByte @returns {any} */
  setBlind(onByte, typeByte) {
    const fx = this.camFx;
    const on = toSigned8(onByte) === 1 ? 1 : 0;
    const type = (toSigned8(typeByte) % 100) & 0xff; // @0x3ab7c rsb chain + `and #0xff`
    if (on === 0) fx.covered = 0; // @0x5c920 (blind-OUT always clears the terminal)
    if (this.skipping) {
      fx.covered = on; // @0x5c8d8 (on) / the same store reached with r0=0 at @0x5c92c
    } else {
      fx.effOn = 1;    // @0x5c934/@0x5c964 strb #1,[map+0x2c]
      fx.state = on === 1 ? 7 : 8; // Map_setCameraState(8) @0x5c938 / (7) @0x5c954
    }
    fx.progress = 0;   // @0x5c8e4 strb r3(0),[map+0x29]
    fx.progressDrawn = null; // no drawMap pass has painted this ramp yet
    fx.count = type;   // @0x5c8e8 [map+0x27]
    fx.step = type > 20 ? 1 : nativeIdiv(20, type); // @0x5c8ec-0x5c900 -> [map+0x26]
  }

  /* Map_setCircleOnOff @0x5cb8c (op50): on = (s8(op0)==1); the %100 arg is
   *  natively unread (iris radius is the constant #0xa at [map+0x2a]). */
  /** @param {any} onByte @returns {any} */
  setCircleOnOff(onByte) {
    const fx = this.camFx;
    const on = toSigned8(onByte) === 1 ? 1 : 0;
    if (on === 0) fx.covered = 0; // @0x5cbac (runs under skip too)
    if (this.skipping) {
      if (on !== 0) fx.covered = 1; // @0x5cc18
      return;
    }
    fx.circleRadius = 10; // @0x5cbd0
    fx.effOn = 1;         // @0x5cbe0
    // Approved ROP2-B22 (S04-09): close iris over 20 steps (step 10 over 200px) so radius reaches 0 instead of snapping black from 100px.
    const closeSteps = (on === 1 && applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'Map_setCircleOnOff:full-close-count', { mapId: this.mapId })) ? 20 : 10;
    fx.count = closeSteps; // @0x5cbf8 (off arm) / @0x5cc34 (on arm)
    if (on === 1) {
      fx.progress = 0;    // @0x5cc30
      fx.state = 14;      // @0x5cc20
    } else {
      fx.state = 15;      // @0x5cbe8
    }
  }

  /* Map_setMapReverse @0x5cc48 (op51): write-if-different of [map+0x36]. */
  /** @param {any} onByte @returns {any} */
  setMapReverse(onByte) {
    const on = toSigned8(onByte) === 1 ? 1 : 0;
    this.camFx.reverse = on; // strbne — same value is a no-op, no observable
    // difference from an unconditional store for a port byte.
    this.effects.push({ type: 'mapReverse', mapId: this.mapId, on });
  }

  /* op52 cover arms: s8(op0)==0 -> Map_SetEffCoverIn @0x5ca2c, else
   *  Map_SetEffCoverOut @0x5c988; BOTH get r0 = s8(op2)%100 (ramp count) and
   *  r1 = u8(op1) (direction byte). CoverIn never arms under skip and always
   *  clears the terminal; CoverOut sets it under skip (the persistent
   *  covered end — pack-1's camera+0x4c twin at pack-2's [camera+0x2d]). */
  /** @param {any} dirByte @param {any} speedByte @param {any} countByte @returns {any} */
  setCover(dirByte, speedByte, countByte) {
    const fx = this.camFx;
    const dir = toSigned8(dirByte);
    const speed = speedByte & 0xff;
    const count = (toSigned8(countByte) % 100) & 0xff; // @0x3ac44-0x3ac68 rsb chain
    if (dir === 0) {
      fx.covered = 0; // @0x5ca54 strb r3(0),[map+0x2d] — unconditional
      if (this.skipping) return; // @0x5ca60
      fx.state = 6;              // @0x5ca6c
    } else {
      if (this.skipping) { fx.covered = 1; return; } // @0x5c9b0-0x5c9c0
      fx.state = 5;                                  // @0x5c9c8
    }
    fx.effOn = 1;    // @0x5c9e4/@0x5ca80
    fx.progress = 0; // @0x5c9e8/@0x5ca84 (r6 = the just-read skip byte)
    fx.progressDrawn = null; // no drawMap pass has painted this ramp yet
    fx.count = count; // @0x5c9ec/@0x5ca88
    fx.coverSpeed = speed; // @0x5c9f0/@0x5ca8c
    // [+0x26] = idiv(dir <= 1 ? showH [+0xe] : showW [+0xc], count) & 0xff
    // (@0x5c9f4-0x5ca18 / @0x5ca90-0x5cab4) over the Map_initVar words.
    fx.step = nativeIdiv(speed <= 1 ? (fx.view?.showH ?? 0) : (fx.view?.showW ?? 0), count) & 0xff;
    // Step: idiv(displayed W (+0xc) | H (+0xe), count) @0x5c9f4-0x5cab8 —
    // the displayed box is live geometry, so the painter derives the step
    // from the show box at paint time (never a baked 240/300). It needs the
    // ARM count for that (the live [+0x27] decrements under cover-in).
    fx.coverArmCount = count;
  }

  /* Map_SetEffFlash @0x5cac8 (op55, token 2 bytes after the width fix):
   *  r0 = s8(op0)%100 &0xff (count), r1 = s8(op1)%100 (mode). NO-OP under
   *  skip (@0x5cae8 bne pop). Camera state 3; drawMap fills the displayed
   *  box on EVEN [map+0x27] frames (@0x5ff38 tst #1). */
  /** @param {any} countByte @param {any} modeByte @returns {any} */
  setEffFlash(countByte, modeByte) {
    if (this.skipping) return;
    const fx = this.camFx;
    fx.flashMode = ((toSigned8(modeByte) % 100) & 0xff); // @0x5cb08 strb r6
    fx.effOn = 1;                                        // @0x5cb0c
    fx.count = (toSigned8(countByte) % 100) & 0xff;      // @0x5cb10
    fx.state = 3;                                        // @0x5caf0
  }

  /* Map_setPinLight @0x5d398 (op58, zero operands): pinlight art load
   *  Map_loadPinLight @0x5d368, count 66, camera state 20. NO-OP under skip
   *  (@0x5d3b4). Script-side the @0x3ec04 arm stopSkips FIRST (@0x3f0f0). */
  setPinLight() {
    if (this.skipping) return; // (stopSkip already ran — unreachable, kept honest)
    const fx = this.camFx;
    fx.effOn = 1;    // @0x5d3cc
    fx.count = 0x42; // @0x5d3d4
    fx.progress = 0; // @0x5d3d8 (r2 = the skip byte, 0 here)
    fx.pinArt = true;
    fx.state = 20;   // @0x5d3e0
  }

  /* Map_SetEffShake @0x5df7c (op60): MC_srand(500) @0x7196c then camera
   *  state 4 for u8(op0) frames; procCamera @0x60af0 every frame:
   *  UM_Rand(-5,0) -> [map+0x22], UM_Rand(-5,5) -> [map+0x23] (the two s8
   *  origin jitters drawMap adds to every object at @0x5f338/@0x5f664).
   *  NO-OP under skip (@0x5df98). The port seeds its own LCG at arm time. */
  /** @param {any} countByte @returns {any} */
  setEffShake(countByte) {
    if (this.skipping) return;
    const fx = this.camFx;
    fx.state = 4;                 // @0x5dfa0
    fx.shakeSeed = 500;           // @0x5dfa8 `mov r0,#0x1f4; bl @0x7196c` — 0x7196c is
    // SM_Vibrator(500 ms) (guest-symbols2), not an RNG seed: UM_Rand keeps its stream
    fx.count = countByte & 0xff;  // @0x5dfc0
    fx.effOn = 1;                 // @0x5dfc4
    // Map_SetEffShake @0x5dfa8-0x5dfac calls SM_Vibrator(500) @0x7196c,
    // which checks option 5 (_isVibrator) and triggers MC_mdaVibrator(50, 500) if ON.
    if ((this.rop2Options?.[5] ?? 1) !== 0) {
      this.effects.push({ type: 'vibrate', ms: 500, mapId: this.mapId });
    }
  }

  /* Map_SetEffShakeMove @0x5cb24 (op61): camera state 19,
   *  [map+0x51] = s8 of u8(op0) (axis: !=0 feeds the X offset arm @0x60d8c),
   *  count = u8(op1)*6 frames, pattern index [map+0x29] := 0. NO-OP under
   *  skip (@0x5cb44). procCamera @0x6078c walks MAP_SHAKE_PATTERN_ROP2. */
  /** @param {any} axisByte @param {any} durByte @returns {any} */
  setEffShakeMove(axisByte, durByte) {
    if (this.skipping) return;
    const fx = this.camFx;
    fx.state = 19; // @0x5cb4c
    fx.shakeMoveAxis = toSigned8(axisByte & 0xff); // @0x5cb74 strb u8
    fx.progress = 0; // @0x5cb6c (r6 = skip byte 0) — pattern index
    fx.count = ((durByte & 0xff) * 6) & 0xff; // @0x5cb58 mul #6 / @0x5cb78
    fx.effOn = 1;    // @0x5cb70
  }

  /* Map_setToneAlpha @0x5cd7c (op62, arm @0x3ab34): on = (s8(op0)==1),
   *  color = operands[1..4] word, target = s8(op5), duration = s8(op7),
   *  tail = s8(op6). See the op62 execute() arm for the cell map. */
  /** @param {any} operands @returns {any} */
  setToneAlpha(operands) {
    const fx = this.camFx;
    const on = toSigned8(operands[0]) === 1 ? 1 : 0;
    const color = operandWord32(operands); // UM_ByteToInt32(ev+0xe,1) @0x3ab54
    const target = toSigned8(operands[5]);
    const tail = toSigned8(operands[6]) & 0xff;
    const duration = toSigned8(operands[7]);
    if (this.skipping) { // @0x5cdb0 snap arm — no ramp, no camera state
      fx.tone.tail = tail;              // @0x5cdc0 [map+0x4f]
      fx.tone.on = on;                  // @0x5cdc4 [map+0x3c]
      fx.tone.alpha = on ? (target & 0xff) : 0; // @0x5cdc8/@0x5cdd0
      if (!on) {
        fx.tone.color = 0;
      } else if (applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'Map_setToneAlpha:skip-store-color-target', {
        mapId: this.mapId,
        color,
        target: target & 0xff,
      })) {
        // Approved ROP2-B22 (S04-R7-01): store color and target on skipping on!==0 snap.
        fx.tone.color = color;
        fx.tone.target = target & 0xff;
      }
      return;
    }
    fx.tone.on = 1;                     // @0x5cdec — ACTIVE for both directions
    fx.count = duration & 0xff;         // @0x5cdf0 [map+0x27]
    fx.effOn = 1;                       // @0x5cdf4
    fx.state = 18;                      // @0x5cdf8 Map_setCameraState(0x12)
    if (target > 100) fx.count = 2;     // @0x5ce00 cmp #100 / movgt r3,#2
    fx.tone.color = color;              // @0x5ce10 str r6,[map+0x40]
    fx.tone.tail = tail;                // @0x5ce14
    fx.tone.target = target & 0xff;     // @0x5ce18 [map+0x44]
    const step = nativeIdiv(target, duration); // @0x5ce28 r0 = r7 (s8 target),
    // r1 = sl (s8 duration, ldrsb [ev+0x15] @0x3ab64) -> idiv(target, duration)
    if (on === 0) {
      fx.tone.alpha = target & 0xff;    // @0x5ce20 [map+0x3e] := r7
      fx.tone.step = (0 - step) & 0xff; // @0x5ce30 rsb / @0x5ce34
    } else {
      fx.tone.alpha = 0;                // @0x5ce40
      fx.tone.step = step & 0xff;       // @0x5ce50
    }
  }

  /* The shared [map+0x27] decrement (`Map_procCamera @0x60d20`/`@0x607e4`):
   *  decrement once per frame and only terminate when the pre-decrement read
   *  was 0 — the ramp spans count+1 frames, exactly like the native. */
  _cameraCountDown() {
    const fx = this.camFx;
    const old = fx.count;
    fx.count = (old - 1) & 0xff;
    return old === 0;
  }

  /* Camera state 18 (`Map_procCamera @0x60808`/@0x60d68): a non-zero
   *  [+0x27] decrements; a zero one is the terminal (@0x60834: step >= 0 →
   *  [+0x3e] := target, else tone-on and alpha := 0; effOff) — and EITHER way
   *  the frame then applies the step (@0x60854-0x60894): alpha += s8 step;
   *  a negative step floors a bit-7 result to 0 (@0x60f38), a positive one
   *  caps at target only while s8(alpha) > s8(target) — so the terminal
   *  frame of a ramp whose step reaches past 127 leaves the wrapped byte. */
  _stepToneAlpha() {
    const t = this.camFx.tone;
    const c = this.camFx.count & 0xff;
    if (c !== 0) {
      this.camFx.count = c - 1; // @0x60d80
    } else {
      if (toSigned8(t.step) >= 0) t.alpha = t.target & 0xff; // @0x6084c
      else { t.on = 0; t.alpha = 0; } // @0x60844/@0x60848
      this._cameraTermin(); // bl Map_setCameraEffOff @0x60850
      // Approved ROP2-B22 (S04-R7-01): return immediately on terminal snap so step is not added again.
      if (applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'Map_procCamera:tone-terminal-early-return', {
        mapId: this.mapId,
        alpha: t.alpha,
        target: t.target,
      })) {
        return;
      }
    }
    const st = t.step & 0xff;
    const a = (st + (t.alpha & 0xff)) & 0xff; // @0x60868
    t.alpha = a;
    if (st & 0x80) {
      if (a & 0x80) t.alpha = 0; // @0x60f38-0x60f44
    } else if (st !== 0 && toSigned8(a) > toSigned8(t.target)) {
      t.alpha = t.target & 0xff; // @0x60880-0x60890
    }
  }

  /* effOff tail (`Map_setCameraEffOff @0x5c4c8`): [map+0x2c] := 0, state 0
   *  (+ the shared-ramp covered write @0x60b74-0x60b90). The @0x60978 reveal
   *  write ([map+0x3b] := [map+0x50] != 0) is NOT part of it: only the
   *  state-16 fade terminals branch through @0x60978 (@0x60734/@0x60740/
   *  fall-through @0x60974) — every other arm ends at @0x6098c or calls
   *  effOff directly (emulated guest: a flash/blind/shake/tone/cover/circle
   *  terminal leaves [map+0x3b] as it found it; finishMapFade applies it). */
  /** @param {any} [coveredSet] @returns {any} */
  _cameraTermin(coveredSet) {
    const fx = this.camFx;
    if (coveredSet !== undefined) fx.covered = coveredSet; // @0x60b7c-0x60b90
    fx.effOn = 0;
    fx.state = 0;
  }

  /* Camera state 16 (`Map_procCamera @0x60924`): advance one op54 frame. */
  stepMapFade() {
    const fade = this.mapFade;
    // [round-2 item 5] No arm-flag gate: the camera state IS the gate. A
    // state 16 carried into a fresh block (Map_initVar [+0x4c] := -1, [+0x4d]
    // = 0) steps -1 + 0 = -1 → the @0x60720 terminal (level 0, delete :=
    // reveal = 0) on its first procCamera, exactly as the emulated guest.
    const step = toSigned8(fade.step);
    fade.level = ((fade.level & 0xff) + step) & 0xff;
    const level = toSigned8(fade.level);
    if (level > 99) {
      this.finishMapFade(100);
    } else if (level < 0) {
      // [map+0x4e] is zero for every op54 dispatch; @0x60720 catches the
      // first negative value after a fade-out reaches level zero.
      this.finishMapFade(0);
    } else if (step === 0) {
      // Native zero-divisor behaviour is unobserved by the corpus, but the
      // state-16 step==0 terminal still has to release Map_isEffOn.
      this.finishMapFade(fade.level & 0xff);
    }
    return true;
  }

  /* State-16 terminal @0x60968-@0x60990: the @0x60978 reveal write
   *  [map+0x3b] := ([map+0x50] != 0) — the fade's map-delete latch. */
  /** @param {any} level @returns {any} */
  finishMapFade(level) {
    this.mapFade.level = level & 0xff;
    this.mapFade.step = 0;
    this.mapFade.busy = false;
    this.mapDelete.on = this.camFx.reveal !== 0 ? 1 : 0; // @0x60978-0x60988
    this._cameraTermin();
  }

  /* State-16 procCamera skip arm @0x60e78: [+0x4c] := (s8 step > 0 ? 100 :
   *  0), then `b @0x6093c` — the ordinary step runs on the snapped level (so
   *  a step >= 28 wraps 100 past 127 and lands on the @0x60720 zero terminal,
   *  emulated guest). */
  finishMapFadeInstant() {
    this.mapFade.level = toSigned8(this.mapFade.step) > 0 ? 100 : 0;
    this.stepMapFade();
  }

  /*
   * One `Map_procCamera @0x60698` pass (every GameFrame render; the port's
   * frame driver is `tick()`). Skip drives the snap arms (procCamera's
   * [em+0x17] detours): terminal cells, offsets zeroed, one call.
   */
  stepCameraFx() {
    const fx = this.camFx;
    if (fx.state === 0) return false;
    if (this.skipping) { this.finishCameraFxInstant(); return true; }
    // The camera-MOVE arms (states 1/2/10/11/12/13/17 — scripted smooth /
    // direct camera, zoom spotlight, flashlight zoom): camera2.js.
    if (procCameraMove(this._camCtx())) return true;
    if (rop2StepCameraFxCountdown(this, fx)) return true;
    if (rop2StepCameraFxRamp(this, fx)) return true;
    return rop2StepCameraFxShake(this, fx);
  }


  /* The skip arms: every running camera effect snaps to its terminal in
   *  one call (procCamera's [em+0x17] != 0 branches @0x60b4c/@0x60cd8/
   *  @0x60d68/@0x60d8c/@0x60e60 and the shared @0x60b74 terminal writes). */
  finishCameraFxInstant() {
    const fx = this.camFx;
    // The move arms have their own [em+0x17] branches (procCamera @0x60ec8
    // state 1, @0x60ef0 states 10/11, @0x60ea0 state 12, @0x608ac state 17;
    // state 2 has none) — one skip-flagged procCamera pass.
    if (procCameraMove({ cam: fx, cur: this.cursorBlock, skip: true, policy: this.patchPolicy })) return;
    switch (fx.state) {
      case 16: this.finishMapFadeInstant(); return;
      case 3: case 5: case 6: case 7: case 8:
        // @0x60b50: [+0x27] := 0 then the shared decrement (→ 0xff) and the
        // covered write (@0x60b74: 6/8 → 0, 5/7 → 1), effOff.
        fx.count = 0xff;
        if (fx.state === 5 || fx.state === 7) this._cameraTermin(1);
        else if (fx.state === 6 || fx.state === 8) this._cameraTermin(0);
        else this._cameraTermin();
        return;
      case 14: // @0x60e60: [+0x29] := [+0x27], then the @0x609bc terminal
        fx.progress = fx.count & 0xff;
        this._cameraTermin(1);
        return;
      case 15: case 20: // @0x60cd8: [+0x27] := 0, effOff
        fx.count = 0;
        this._cameraTermin();
        return;
      case 18: // @0x6081c: [+0x27] := 0, then the terminal + step @0x60834
        fx.count = 0;
        this._stepToneAlpha();
        return;
      case 4: // @0x60dbc: [+0x27] := 0 → one UM_Rand pair (@0x60b18/@0x60b2c)
        // → the @0x607e4 tail: 0xff, offsets zeroed, effOff.
        fx.count = 0;
        this.rng(-5, 0);
        this.rng(-5, 5);
        fx.count = 0xff;
        fx.shakeX = 0; fx.shakeY = 0;
        this._cameraTermin();
        return;
      case 19: { // @0x60da4: [+0x27] := 0 → one pattern step (@0x607a4)
        // → the @0x607e4 tail: 0xff, offsets zeroed, effOff.
        const next = (fx.progress + 1) & 0xff;
        fx.progress = next > 0xb ? 0 : next;
        fx.count = 0xff;
        fx.shakeX = 0; fx.shakeY = 0;
        this._cameraTermin();
        return;
      }
      default: fx.count = 0; this._cameraTermin(); break;
    }
  }

  /*
   * [round-2 item 4] Map_drawMap's post-paint step of the blind-in / cover-out
   * ramps: states 7 and 5 PAINT with [camera+0x29] and only then increment
   * it (@0x5fdf8-0x5fe0c `cmp #7; bne; ldrb [+0x29]; add #1; strb` /
   * @0x601b4-0x601d4 `cmp #5`), behind drawMap's early returns ([+0x3b]
   * deleted @0x5f14c, [+0x2d] covered @0x5f144). Called once per frame whose
   * render runs Map_drawMap (GameFrame_Render @0x45858 after its procCamera;
   * EventMgr_Render @0x3fbb8 after tickEvent — not when the event ended this
   * frame @0x3fb64, nor under the skip byte @0x3fb74, nor for the gameover /
   * staff-roll / minigame renders). `progressDrawn` keeps the value this
   * frame painted for the renderer (the RAM cell already reads +1).
   */
  _drawMapPostPass() {
    const fx = this.camFx;
    const st = toSigned8(fx.state & 0xff);
    if (st !== 5 && st !== 7) return;
    if ((fx.covered | 0) !== 0 || (this.mapDelete?.on | 0) !== 0) return;
    fx.progressDrawn = fx.progress & 0xff;
    fx.progress = (fx.progress + 1) & 0xff;
  }

  /** Renderer view of the camera block (snapshot().camFx). */
  _camFxView() {
    const fx = this.camFx;
    const st = toSigned8(fx.state & 0xff);
    return {
      state: fx.state,
      covered: fx.covered,
      reverse: fx.reverse,
      count: fx.count,
      // States 5/7 paint the pre-increment [+0x29] (see _drawMapPostPass).
      progress: (st === 5 || st === 7) && Number.isInteger(fx.progressDrawn) ? fx.progressDrawn : fx.progress,
      step: fx.step,
      flashMode: fx.flashMode,
      coverSpeed: fx.coverSpeed,
      coverArmCount: fx.coverArmCount ?? null,
      circleRadius: fx.circleRadius,
      effOn: fx.effOn,
      shakeX: fx.shakeX,
      shakeY: fx.shakeY,
      shakeMoveAxis: fx.shakeMoveAxis,
      tone: { ...fx.tone },
      pinArt: fx.pinArt,
      udadaDrawn: fx.udadaDrawn,
      // camera-move cells (camera2.js) + the cursor block position
      camX: fx.camX,
      camY: fx.camY,
      zoomX: fx.zoomX,
      zoomY: fx.zoomY,
      phase: fx.phase,
      zoomHold: fx.zoomHold,
      zoomRadius: fx.zoomRadius,
      flashLight: fx.flashLight,
      flashRadius: fx.flashRadius,
      cursorX: this.cursorBlock?.x ?? 0,
      cursorY: this.cursorBlock?.y ?? 0,
    };
  }

  /*
   * EventMgr_procEvt @0x392f4 (normal arm): one ptone/mosaic frame. Counters
   * are s8-compared (`lsl #0x18 / cmp` @0x39448/@0x39464): values ≥ 128
   * finish immediately, like native (no corpus site).
   */
  stepScreenFx() {
    if (this.screenFx.kind === 1) {
      const p = this.ptone;
      if (toSigned8(p.counter) > 0) {
        p.counter = (p.counter - 1) & 0xff;
        this.stepPtoneLevel(p);
      } else {
        this.finishPtone(p);
        this.stepPtoneLevel(p);
      }
      return;
    }
    if (this.screenFx.kind === 2) {
      const m = this.mosaic;
      if (toSigned8(m.counter) > 0) {
        m.counter = (m.counter - 1) & 0xff;
        this.stepMosaicLevel(m);
      } else {
        this.finishMosaic(m);
        this.stepMosaicLevel(m);
      }
      return;
    }
    this.halt({ message: `Game(rop2): procEvt with screenFx kind ${this.screenFx.kind} at map ${this.mapId}` });
  }

  /* procEvt skip arm: counter 0, snap, clear busy — one call (@0x39334). */
  finishScreenFxInstant() {
    if (this.screenFx.kind === 1) {
      this.ptone.counter = 0;
      this.finishPtone(this.ptone);
      this.stepPtoneLevel(this.ptone);
      return;
    }
    if (this.screenFx.kind === 2) {
      this.mosaic.counter = 0;
      this.finishMosaic(this.mosaic);
      this.stepMosaicLevel(this.mosaic);
      return;
    }
    this.halt({ message: `Game(rop2): skip-finish with screenFx kind ${this.screenFx.kind} at map ${this.mapId}` });
  }

  /* procEvt finish block @0x39348: snap the level, clear kind/busy. */
  /** @param {any} p @returns {any} */
  finishPtone(p) {
    if ((p.step & 0x80) !== 0) {
      p.on = 0;
      p.level = 0;
    } else {
      p.level = p.target & 0xff;
    }
    this.screenFx.kind = 0;
    this.screenFx.active = false;
  }

  /* procEvt ptone step @0x39378: gated add, then signed clamps. */
  /** @param {any} p @returns {any} */
  stepPtoneLevel(p) {
    const sum = toSigned8(p.level) + toSigned8(p.step);
    if (sum >= 0 && sum <= 100) p.level = (p.level + (p.step & 0xff)) & 0xff;
    if ((p.step & 0x80) !== 0) {
      if ((p.level & 0x80) !== 0) p.level = 0; // @0x39480
    } else if ((p.step & 0xff) !== 0 && toSigned8(p.level) > toSigned8(p.target)) {
      p.level = p.target & 0xff; // s8 cap @0x393b4
    }
  }

  /* procEvt finish block @0x393e4: snap the level, clear kind/busy. */
  /** @param {any} m @returns {any} */
  finishMosaic(m) {
    m.level = (m.step & 0x80) !== 0 ? 2 : 100;
    this.screenFx.kind = 0;
    this.screenFx.active = false;
  }

  /* procEvt mosaic step @0x39410: UNGATED add, then clamps. */
  /** @param {any} m @returns {any} */
  stepMosaicLevel(m) {
    m.level = ((m.level & 0xff) + (m.step & 0xff)) & 0xff;
    if ((m.step & 0x80) !== 0) {
      if ((m.level & 0xff) <= 1) m.level = 2; // @0x39498
    } else if ((m.step & 0xff) !== 0 && (m.level & 0xff) > 100) {
      m.level = 100; // UNSIGNED cap @0x39438
    }
  }

  /*
   * drawEffSprite's per-slot advance (@0x3bf44-0x3bfac): store the draw
   * result, bump the counter unless held, complete play-once anims.
   * Snapshots each slot's drawn frame BEFORE advancing so the host can
   * paint the pre-step cell (native order: draw at @0x3bf3c, then store
   * and increment at @0x3bf40-@0x3bf68).
   * pass 0 is the initial pass (@0x3fbe8), pass 1 is the talk pass (@0x3fde0).
   */
  /** @param {any} [pass] @returns {any} */
  stepEvtSprSlots(pass = 0) {
    for (const slot of this.evtSpr) {
      if (slot === null || slot.loaded === false) continue; // handle 0 @0x3be7c
      if (toSigned8(slot.mode) === -1) continue; // hidden @0x3be84
      const max = this.evtSprResolver.maxFrame(slot.id, slot.mot);
      const drawn = resolveEffectDrawnFrame(slot, max);
      if (pass === 0) {
        slot.drawnFrame = drawn; // snapshot for the host to paint (S04-02)
        slot.drawnPasses = [drawn];
      } else {
        if (!slot.drawnPasses) slot.drawnPasses = [slot.drawnFrame ?? drawn];
        slot.drawnPasses[pass] = drawn;
      }
      const stored = resolveEffectStoredFrame(drawn, max);
      slot.frame = stored & 0xff; // strb @0x3bf40
      if (toSigned8(slot.mode) === 2) continue; // hold @0x3bf48
      slot.frame = (slot.frame + 1) & 0xff;
      if (toSigned8(slot.mode) !== 0) continue; // loop @0x3bf70
      if (toSigned8(slot.frame) > max) { // @0x3bf8c-0x3bfac
        slot.mode = 2;
        this.evtSprFlag = 0;
      }
    }
  }

  /*
   * EventMgr_KeyPressed @0x3d29c, the op10 delay arm: OK ('-5'/0x35 via
   * MenuFrame_isOkKey @0x6132c) zeroes [ev+4] ONLY while the op25 sky flag
   * [ev+0x4e0] is 0 (@0x3d404 ldrb/cmp, @0x3d410 strb). While the sky is
   * loaded the key is swallowed: phases 0-2 by the head gate
   * @0x3d2d0-0x3d358, phase 3 by that own check. A tap posts the same OK
   * (EventMgr_checkTouchPoint @0x39b74), so both host arms land here.
   */
  cutDelay() {
    this.throwIfBlocked();
    if (rop2SkyIgnoresHash(this.sky)) return this.snapshot();
    return this.core.cutDelay();
  }

  isTalkState() {
    return (this.wait === 'dialogue' && this.dialogue !== null)
      || (this.wait === 'select' && this.select !== null && this.dialogue?.closed !== true)
      || (this.dialogue !== null && this.dialogue.fromSelect === true && this.dialogue.closed !== true);
  }

  /*
   * Render-phase slot advance: EventMgr_Render draws EvtSpr once per event
   * frame (@0x3fbe8) and a SECOND time while a textbox is up (@0x3fde0 talk
   * arm; talk = dialogue or select bodies, setTextBox @0x3c5d0), and the
   * op56 focus line once (@0x3fd8c — the talk arm rejoins before the latch
   * read, so no talk double-step there). Idle, gameover/credits/minigame
   * (diverted renders), and skip (Render holds) advance zero.
   */
  advanceEvtSprFrame() {
    if (this.skipping) return;
    if (this.op21HandoffFrame) return; // EventMgr_Render @0x3fb64 returns before drawEffSprite
    if (this.wait === null && this.funcQueue.length === 0 && !this.selectRetiredThisFrame) return;
    if (this.wait === 'gameover' || this.wait === 'credits' || this.wait === 'minigame') return;
    // The same gate is EventMgr_Render's Map_drawMap (@0x3fbb8, before the
    // EvtSpr draw @0x3fbe8): its post-paint ramp step lands here.
    this._drawMapPostPass();
    this.stepFocusLine();
    const talk = this.isTalkState();
    this.stepEvtSprSlots(0);
    // ORIGINAL-BUG P2-S03-09 / P2-S04-04 (gated under Approved ROP2-B22): EventMgr_Render @0x3fde0 steps and composites a second effect-sprite pass while in talk state
    if (talk) {
      const hasActiveSlot = this.evtSpr.some(/** @param {any} slot @returns {any} */ (slot) => slot !== null && slot.loaded !== false && toSigned8(slot.mode) !== -1);
      if (!hasActiveSlot || !applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'EventMgr_Render:suppress-talk-evtspr-step', { mapId: this.mapId })) {
        this.stepEvtSprSlots(1);
      }
    }
  }

  /** Dismissal frames Render too: the pump's landing state decides the pass. */
  advanceDialogue() {
    this.op21HandoffFrame = false;
    this.selectRetiredThisFrame = false;
    const snap = this.core.advanceDialogue();
    this.advanceEvtSprFrame();
    return snap;
  }

  dismissPopup() {
    this.throwIfBlocked();
    this.op21HandoffFrame = false;
    this.selectRetiredThisFrame = false;
    if (this.skipping) return this.snapshot();
    if (this.wait !== 'popup') {
      throw new Error(`dismissPopup: not waiting for popup (wait=${this.wait})`);
    }
    this.nativeWaitAck = null;
    this.popup = null;
    this.wait = 'yield';
    this.advanceEvtSprFrame();
    return this.snapshot();
  }

  /** @param {any} index @returns {any} */
  respondSelect(index) {
    this.op21HandoffFrame = false;
    this.selectRetiredThisFrame = false;
    const snap = this.core.respondSelect(index);
    this.advanceEvtSprFrame();
    return snap;
  }

  /*
   * Single normal step for the screenFx wait (tickMovie @0x3df34): the base
   * tickSkipping loop bails here (`return this.tickNormal()`) when a
   * stop-point clears the flag mid-pump and a later op57/59 parks — without
   * this arm the base halts on `unknown wait kind screenFx`. No same-tick
   * pump on completion (the finishing frame still reports busy) and NO
   * slot advance here: advancing is the tick-level frame job (the caller
   * advances once for the unskipped frame).
   */
  tickNormal() {
    // [round-2 item 2] Reached from the base skip drain (tickSkipping's
    // `!this.skipping → tickNormal()`) the opcode that just cleared the skip
    // byte returned 0 inside THIS frame's EventMgr_tick: doInterpreteScript
    // stopped, and tickMovie first services its park on the NEXT frame. The
    // stop-skip opcodes that park on a one-frame 'yield' (op70 @0x3a964 →
    // `mov r0,#0` @0x3eba4; op13/op25-load/op56[1] → the @0x3eb4c epilogue
    // with the byte already clear) therefore resume one frame later — the base
    // tickNormal('yield') would have pumped the tail in the same frame.
    if (this._skipDrain === true) return this.snapshot();
    if (this.pendingMinigame !== null) {
      this._servicePendingMinigame();
      return this.snapshot();
    }
    // [vm-parity] op21's deferred initTemp: a parked yield carrying the
    // condition-chunk dispatch latch drops the queue HERE — serviced on the
    // next event frame, immediately before the postDrain dispatch (tickEvent
    // @0x3fa30 cmp #0x15 → @0x3fa4c bl initTemp → Queue_reset @0x3bd04 →
    // @0x3fa58 checkAndDoEvent). The parked frame itself keeps the queue.
    if (this.wait === 'yield' && this.pendingEventDispatch !== null) this.funcQueue = [];
    if (this.wait === 'screenFx') {
      // This entry is reached when tickSkipping's pump clears skip inside an
      // op54/op58 dispatch (both stopSkip before the @0x3eb4c epilogue).
      // [vm-parity] That opcode ran inside THIS frame's EventMgr_tick; the
      // tickMovie Map_isEffOn arm @0x3dfe4 first services it on the NEXT
      // frame (tick() above), so nothing steps here.
      if (this.mapFadeWait || this.skyWait) return this.snapshot();
      if (this.cursorMoveWait && !this.screenFx.active) return this.snapshot(); // cursor arm: same next-frame rule
      this.stepScreenFx();
      // Same finishing-frame BUSY rule as the tick() arm: never expose
      // wait===null over a running script (host 'idle' misread); the next
      // tick's 'yield' arm clears and pumps.
      if (!this.screenFx.active) this.wait = 'yield';
      return this.snapshot();
    }
    return this.core.tickNormal();
  }

  _isMovieSkipStopPopup() {
    if (this.wait === 'popup') return true;
    if (this.wait !== 'yield') return false;
    const current = this.funcQueue[0];
    const opcode = current?.instructions[current.pc - 1]?.opcode;
    return opcode === 31 || opcode === 68 || opcode === 72 || opcode === 74;
  }

  _servicePendingMinigame() {
    const req = this.pendingMinigame;
    if (req === null) return false;
    this.pendingMinigame = null;
    const { slot, backImgIdx } = req;
    this.minigameSlot = slot;
    this.minigameBackImgIdx = backImgIdx;
    this.pauseGameTimer(true); // MiniGame_LoadMiniGame @0x67cf0/0x67cf4
    // MiniGame_LoadRes @0x688f0: `bl Map_getMapBackImgIdx; lsl/asr #0x18`
    // then sprintf "mt/IMG_M_%02d" — the ROOM's [map+4] (header byte 3),
    // which op47's image swap never rewrites and which differs from the
    // catalog imageId for rooms 39..46 (scene 109 → IMG_M_39, not _00).
    const mapBackImgIdx = mapBackImgIdxOf(this.mapsById.get(this.mapId));
    this.pendingRequest = {
      type: 'minigame', id: slot, slot, backImgIdx,
      originMap: this.mapId, mapBackImgIdx,
      bgRecord: mgBgRecord(slot),
      imbRecord: mgImbRecord(backImgIdx),
      roomBackRecord: Number.isInteger(mapBackImgIdx) ? mgRoomBackRecord(mapBackImgIdx) : null,
    };
    this.effects.push({ type: 'minigame', mapId: this.mapId, minigameId: slot, slot, flag: backImgIdx, backImgIdx });
    // [vm-parity / S21-09 / S01-02] EventMgr_tickEvent @0x3fa24 -> @0x3fa6c-@0x3fa80:
    // @0x3fa74 bl MiniGame_LoadMiniGame @0x67ce0; @0x3fa78 bl EventMgr_initTemp
    // @0x3bcbc — stopScript (@0x3bcc4), initTextBox (@0x3bcc8 -> zeroes MainFrame[0]
    // @0x3a410), clear skip/titleBanner/popup when skipping (@0x3bcf4-@0x3bd00),
    // Queue_reset (@0x3bd04), and releaseFaceAll (@0x3bd0c).
    this.nativeWaitAck = null;
    this.funcQueue = [];
    this.dialogue = null;
    this.popup = null;
    this.select = null;
    this.selectRetiredThisFrame = false;
    this.delayTicks = 0;
    this.gameFrameCount = 0;
    this.pendingLoader = null;
    if (this.skipping) {
      this.skipping = false;
      this.game.titleBannerStep = -1;
    }
    this.releaseFaceSlots();
    this.wait = 'minigame';
    return true;
  }

  /** The base skip drain, flagged so tickNormal knows a stop-skip opcode
   *  parked inside this frame (see tickNormal). */
  tickSkipping() {
    if (this.pendingMinigame !== null) {
      this._servicePendingMinigame();
      return this.snapshot();
    }
    if (!this.skipping) return this.core.tickSkipping();
    // S11-03: EventMgr_movieSkip @0x3b46c jump table @0x3b490 cases 0x1f
    // (@0x3b50c), 0x44 (@0x3b5a0), 0x48 (@0x3b5b0), 0x4a (@0x3b5b8) ->
    // @0x3b5d4 EventMgr_stopSkip @0x3960c + mov r0,#0; EventMgr_tickMovie
    // @0x3dee0 then enters the normal wait switch @0x3df24 with skip clear.
    if (this._isMovieSkipStopPopup()) {
      this.skipping = false;
      return this.tickNormal();
    }
    // [vm-parity] op21's deferred initTemp (see tickNormal): an ENTRY yield
    // carrying the dispatch latch drops the queue before this drain services
    // it. A FRESH op21 yield parked mid-drain is preserved by the base
    // pack-2 guard instead and takes this same path on the next outer call.
    if (this.wait === 'yield' && this.pendingEventDispatch !== null) this.funcQueue = [];
    this._skipDrain = true;
    try {
      return this.core.tickSkipping();
    } finally {
      this._skipDrain = false;
    }
  }

  /* SP4 pause-before-swap: Cursor_doingOkKey pauses ONLY its own outcomes
   *  (hit @0x30e10, edge @0x30e78 — the edge arm lives in moveEdge below),
   *  so only the OK-verb trigger freezes the chapter clock BEFORE the
   *  interpreter takes the frame; the flag then stands for the whole event
   *  and the next room-idle tick resumes it. Scripted ENTRY dispatches
   *  (postDrain, edge transit, situ fallthrough) never pause — and neither
   *  does the '*' situ dispatch itself (its KeyProc @0x44f94 arm pauses at
   *  the host call site instead, rop2IdleSituEvent). */
  /** @param {any} triggerType @param {any} eventId @returns {any} */
  dispatchEvent(triggerType, eventId) {
    if (triggerType === (this.gamePack?.triggers?.ok ?? 2)) this.pauseGameTimer(true);
    if (this.wait === null && this.funcQueue.length === 0) {
      // EventMgr_checkAndDoEvent @0x3f954: resetPrintPDir (-1/-1) before
      // checkEvent; the previous event's queue drain already ran
      // releaseFaceAll (@0x3f900) — both hold for the event starting here.
      this.printPDir = { last: -1, side: -1 };
      this.releaseFaceSlots();
    }
    return this.core.dispatchEvent(triggerType, eventId);
  }

  /* Event end (EventMgr_initTemp @0x3bcbc → initTextBox @0x3bcc8 zeroes
   *  MainFrame[0] @0x3a410, tail → releaseFaceAll @0x3bd0c). An idle drain
   *  ends no event, so the word keeps counting (I5); every real event end
   *  still zeroes it (P2-DLG-04). */
  /** @param {any} [idleDrain] @returns {any} */
  endEventToIdle(idleDrain = false) {
    this.pendingMinigame = null;
    this.selectRetiredThisFrame = false;
    this.core.endEventToIdle();
    if (!idleDrain) this.gameFrameCount = 0;
    this.releaseFaceSlots();
  }

  /* SP4 Cursor_doingOkKey edge path @0x30e78: OK-at-eligible-edge pauses
   *  the chapter clock BEFORE changeMapCursorDir→EventMgr_onMsgMoveEdge
   *  (single-caller chain — every native edge move runs paused). Blocked
   *  edges pause nothing (native [+0x1e]==100 falls through to the type
   *  check, pausing only on a hotspot hit). */
  /** @param {any} edge @returns {any} */
  moveEdge(edge) {
    this.throwIfBlocked();
    if (edgeEventFor(this.game, edge) < 0) return this.core.moveEdge(edge);
    this.pauseGameTimer(true);
    return this.core.moveEdge(edge);
  }

  /* EventMgr_releaseFaceAll @0x3bc40 / releaseAllFaceData @0x3bd60: both
   *  face slots back to face -1. */
  releaseFaceSlots() {
    this.faceSlots = [null, null];
  }

  /* EventMgr_setPrintPDir @0x394b0 (op38 @0x3e50c / op43 @0x3e5e0 with the
   *  s8 name byte): the first call of an event (+0xbc == -1) puts the tag
   *  LEFT (+0xbd = 1); a different byte toggles the side; the same byte
   *  keeps it. */
  /** @param {any} dir @returns {any} */
  setPrintPDir(dir) {
    const st = this.printPDir ?? { last: -1, side: -1 };
    if (st.last === -1) this.printPDir = { last: dir, side: 1 };
    else if (st.last !== dir) this.printPDir = { last: dir, side: st.side - 1 !== 0 ? 1 : 0 };
    return this.printPDir;
  }

  /*
   * EventMgr_setTextBoxWithFace @0x3e0a8 face-slot arms (slot = 7 bytes:
   * face, motion, motionCur, side, slide, name, flag; setNewFace @0x39528
   * writes slide 2, flag 0):
   *  - slot A empty (@0x3e1e0): A := new face, +0xbe := 2 (@0x3e1f8, the
   *    ONLY writer of the DSC fade), name, side 0 (right tag);
   *  - B empty, same face as A (@0x3e1c8): motion only (+ name);
   *  - B empty, new face (@0x3e188): B := A (6 bytes), A := new face,
   *    B.flag 1, name, side 1 (left tag);
   *  - both full, face == A (@0x3e0ec): motion only (name kept);
   *  - both full, face == B (@0x3e210): swap A/B, B.flag 1, A.flag 2,
   *    motion, name;
   *  - both full, new face (@0x3e100): B := A (7 bytes), A := new face,
   *    side = !B.side (@0x3e128-0x3e140), name.
   * Returns slot A.
   */
  /** @param {any} faceId @param {any} name @param {any} motion @returns {any} */
  setTextBoxWithFace(faceId, name, motion) {
    const slots = this.faceSlots ?? [null, null];
    // setNewFace @0x39528 always meets a released sprite (loadFace @0x3e004
    // reloads it: SP struct +0x40 cell back to 0) — `enter` tags that load.
    this.faceEnterGen = (this.faceEnterGen | 0) + 1;
    const enter = this.faceEnterGen;
    const newFace = () => ({ face: faceId, motion, motionCur: motion, side: 0, slide: 2, name, flag: 0, enter });
    let [A, B] = slots;
    if (A === null) {
      A = newFace();
      this.textDsc = 2;
    } else if (B === null) {
      if (A.face === faceId) {
        A = { ...A, motion, motionCur: motion, name };
      } else {
        B = { ...A, flag: 1 };
        A = { ...newFace(), side: 1 };
      }
    } else if (A.face === faceId) {
      A = { ...A, motion, motionCur: motion };
    } else if (B.face === faceId) {
      const oldA = A;
      A = { ...B, motion, motionCur: motion, flag: 2, name };
      B = { ...oldA, flag: 1 };
    } else {
      B = { ...A };
      A = { ...newFace(), side: B.side === 0 ? 1 : 0 };
    }
    this.faceSlots = [A, B];
    this.textFaceByte = A.name;
    return A;
  }

  /*
   * One frame of the op39 face draw (EventMgr_drawText @0x3cd98-0x3d04c,
   * only while +0xac != 0xff and the opcode is 39, @0x3cc2c-0x3cc44), with
   * the face-slot byte writes it makes. Slot A first:
   *  - talking motion (@0x3d0c8-0x3d0f4): A.face == +0xac (s8 op0 % 100)
   *    and the page is typing (+0x88 < +0x8c) and not paused → motionCur =
   *    motion; else an odd motionCur becomes motion+1 (@0x3cdc0/@0x3d0f8);
   *  - draw action motionCur (+11 on the left side, @0x3ce10) at
   *    (CX ± 5*slide, faceY + 3*slide) (@0x3ce14-0x3ce2c);
   *  - flag != 0 → flag = -1 (@0x3ce84); flag 0 while sliding → the action
   *    0/11 overlay (@0x3d050-0x3d0a8); flag 0 at rest → flag = -1;
   *  - odd motionCur or odd MainFrame → cell+1 and slide-1 (@0x3ce90-0x3ceec).
   * Then slot B (@0x3cef0-0x3d04c): action = motion rounded up to even
   * (+11 left), the 0/11 overlay always, odd MainFrame → cell+1 and
   * slide+1 while <= 1 (@0x3d00c-0x3d048).
   * Returns the ordered draw list [{slot, face, action, dx, dy, overlay,
   * cellStep}] — dx/dy relative to (+0xc0 = CX, faceY = CY).
   */
  /** @param {any} [opts] @returns {any} */
  faceFrame({ speaking = false, frameOdd = false } = {}) {
    const [A, B] = this.faceSlots ?? [null, null];
    const draws = [];
    const drawA = rop2FaceFrameSlotA(A, speaking, frameOdd);
    if (drawA) draws.push(drawA);
    const drawB = rop2FaceFrameSlotB(B, frameOdd);
    if (drawB) draws.push(drawB);
    return draws;
  }


  /*
   * Post-drain: op21's park-and-dispatch resumption point (the native
   * `EventMgr_tickEvent @0x3fa58` `checkAndDoEvent(-1, (u8)operand)` that runs
   * AFTER `initTemp @0x3bcbc` discarded the parked tail). `postDrain` fires
   * exactly once the interpreter has drained (base pump: `wait === null &&
   * funcQueue empty`), so by the time the latch is seen the running chunk is
   * gone — dispatchEvent can run WITHOUT the `event busy` throw that an inline
   * call from execute() would hit (vm.js:1044). `endEventToIdle()` is
   * `EventMgr_initTemp` (stop script, clear funcQueue / dialogue / skipping);
   * the base `dispatchEvent` already returns false on a missing chunk (vm.js
   * 1048-1050), matching `0x3fa60 beq 0x3fadc`. Everything else (the status
   * latch recheck, op46's deferred `pendingMapId` load, plain idle) stays the
   * base behaviour — delegated via super.postDrain().
   */
  /** @param {any} [idleDrain] @returns {any} */
  postDrain(idleDrain = false) {
    if (this.pendingEventDispatch !== null) {
      const eventId = this.pendingEventDispatch;
      this.pendingEventDispatch = null;
      this.endEventToIdle(); // initTemp: stop script, clear queue/dialogue/skipping
      if (this.dispatchEvent(ROP2_TRIGGER_ENTRY, eventId)) { // checkAndDoEvent(-1, operand)
        this.op21HandoffFrame = true; // S01-V01: outer tickEvent @0x3fa64 returns 0
      }
      return;
    }
    if (this.pendingMapId !== null && !this.game.statusChanged) {
      // [S01-07] op46's deferred `_mapToLoad` load, read at FULL drain only.
      // `tickEvent @0x3faa0-0x3fab8` reads `_mapToLoad >= 0` into
      // `LoadFrame_setLoadWhat(4)` (or 5 if ev45a != 0), ends the old event,
      // and installs the loader frame (wait: 'loader').
      // Frame 1 installs LoadFrame (wait: 'loader');
      // Frame 2 LoadFrame_Process @0x5b6f8 loads the destination map / main menu.
      const target = this.pendingMapId;
      this.pendingMapId = null;
      this.endEventToIdle();
      const loadWhat = (this.ev45a | 0) !== 0 ? 5 : 4;
      this.ev45a = 0;
      this.wait = 'loader';
      this.pendingLoader = { kind: loadWhat, targetMapId: target, originMapId: this.mapId };
      this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
      return;
    }
    this.core.postDrain(idleDrain);
    // [S01-07] op24 return to main menu (loadWhat 5) without pending map.
    // Frame 1 installs LoadFrame 5; Frame 2 Finalize calls MenuFrame_OnMsgOpen.
    if ((this.ev45a | 0) !== 0 && this.pendingMapId === null
      && this.wait === null && this.funcQueue.length === 0) {
      this.ev45a = 0;
      this.wait = 'loader';
      this.pendingLoader = { kind: 5, targetMapId: null, originMapId: this.mapId };
      this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
    }
  }

  /* RoP2's hotspot trigger is `EventMgr_OnEventMsgOkKey @0x3f9e8 mov r0,#2`
   *  — NOT RoP1's inspect trigger 1. */
  /** @param {any} eventId @returns {any} */
  inspect(eventId) {
    return this.dispatchEvent(this.gamePack?.triggers?.ok ?? 2, eventId);
  }

  // ---- op64/65 select answer countdown (_eventManager+0x398..0x3b0 STimer) ----

  /*
   * Event-frame advance: this is the port of "one EventMgr_Render frame while
   * the select popup owns the screen" (EventMgr_drawSelect @0x3d8fc →
   * EventMgr_drawSTimer @0x3d484, which TICKS the wall clock AND renders it).
   * The countdown accrues ONLY through here, so acceleration drives it
   * honestly. Rules, all cited in select.md:
   *  - untimed selects (timerTotalSec <= 0) never tick;
   *  - paused (menu open, @0x3d334) or skipping (render returns at
   *    @0x3fb6c before drawSTimer) never accrue;
   *  - expiry = the DISPLAYED seconds reaching 0 (modulo rule via the frozen
   *    rop2SelectTimerValue — 15 s commits after 14001 ms, a 60/120 s limit
   *    also commits at the whole-minute edge), and the commit is EXACTLY the
   *    OK-key action: setSwitchSelect(selectIds[cursor], 1) + body-page
   *    advance + the close fade; a timeout starts the fade at phase 2.
   *  - the fade advances on every OTHER frame (MainFrame[0] parity,
   *    @0x3dc00 `tst r3,#1`); at phase 8 the next frame closes the popup and
   *    resumes the script (closeEvtPopup @0x3d91c/@0x39780).
   *  - drawSelect DRAWS the phase and steps it at its TAIL (@0x3dbf8-0x3dc20);
   *    the host paints after this tick, so the previous frame's tail step
   *    lands here, before the head test `cmp #8` (@0x3d91c) — a phase-8
   *    frame is never drawn (it closes: phases 1,1,2,2,…,7,7 then close).
   *    `gameFrameCount` is that MainFrame[0] word (the body box's
   *    initTextBox zeroes it, @0x3a410 — see onSelectCommitKey). It counts
   *    EVERY frame (MainFrame_Process @0x5bf9c, stepMainFrame), not only the
   *    select's: tick() steps it at the frame head and hands the previous
   *    value in as `frameTail`; a direct call steps it here.
   *  - drawSTimer keeps running UNDER the close fade (drawSelect @0x3da88
   *    gates it on the timed word +0x18 alone): the digits count on; only
   *    the expiry commit is gated on +0x1c == 0 (@0x3d734).
   *  - the expiry frame draws the OPEN popup: the head read +0x1c == 0 into
   *    its colours (@0x3dc38) before drawSTimer committed mid-frame
   *    (`select.timeoutFrame`, snapshot `paintPhase` 0).
   */
  /** @param {any} deltaMs @param {any} [frameTail] @param {any} [selectRenderMs] @param {any} [frameHeadAt] @returns {any} */
  advanceGameTime(deltaMs, frameTail = undefined, selectRenderMs = 0, frameHeadAt = this._frameHeadAt ?? 0) {
    if (!Number.isFinite(deltaMs) || deltaMs < 0) {
      throw new RangeError(`advanceGameTime: deltaMs must be a finite non-negative number, got ${String(deltaMs)}`);
    }
    this.gameTimeMs += deltaMs;
    let tail = frameTail; // MainFrame[0] as the previous frame's tail tested it
    if (!Number.isInteger(tail)) {
      tail = this.gameFrameCount;
      this.stepMainFrame();
    }
    const sel = this.select;
    if (this.wait !== 'select' || sel === null) return null;
    sel.timeoutFrame = false; // the expiry frame was drawn; this one reads +0x1c
    if (sel.closePhase >= 1) {
      if (sel.fadeTail === true && sel.closePhase <= 7 && (tail & 1) === 0) sel.closePhase += 1;
      sel.fadeTail = true; // this frame draws the phase; its tail steps next tick
      if (sel.closePhase === ROP2_SELECT.close.closeAt) {
        this.finishSelectResume(sel.id); // @0x3d918 cmp #8 → closeEvtPopup
        return 'closed';
      }
      if (!this.skipping) this._drawRoP2SelectTimer(deltaMs, { answered: true, renderMs: selectRenderMs, frameHeadAt });
      return null;
    }
    if (this.skipping) return null;
    return this._drawRoP2SelectTimer(deltaMs, { answered: false, renderMs: selectRenderMs, frameHeadAt });
  }

  /* EventMgr_drawSelect's timer block @0x3da80-0x3db2c, one drawn frame of a
   *  TIMED select (+0x18 > 0): a paused STimer (the menu's @0x3d330) is
   *  resumed first (@0x3da94-0x3daa4 → STimerPause(0) @0x3dc54; the resumed
   *  base @0x3a298-0x3a2a0 charges this frame nothing), then drawSTimer
   *  @0x3d484 reads the wall clock and draws the digits; its expiry commit
   *  (@0x3d728-0x3d770) needs the answer still open (+0x1c == 0 @0x3d734).
   *  `renderMs` is the S18-R3-02 Render-time sample: drawSTimer's running arm
   *  calls MC_knlCurrentTime at @0x3d798 AFTER EventMgr_Render's Process work,
   *  so the digits/commit read the elapsed at the DRAW, not at the frame head.
   *  The host passes `now(Render) - frameStart`; the sample is banked here and
   *  the next frame's delta consumes it (never charged twice). */
  /** @param {any} delta @param {any} site @param {any} detail @returns {any} */
  _clampSelectWallDelta(delta, site, detail) {
    if (delta < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', site, detail)) {
      return 0;
    }
    return delta;
  }

  /** @param {any} frameHeadAt @returns {any} */
  _selectRenderHead(frameHeadAt) {
    if (Number.isFinite(frameHeadAt) && frameHeadAt > 0) return frameHeadAt;
    if (Number.isFinite(this._frameHeadAt) && this._frameHeadAt > 0) return this._frameHeadAt;
    return 0;
  }

  /** @param {any} sel @param {any} renderMs @returns {any} */
  _selectTimerPausedStep(sel, renderMs) {
    const resumeSample = this._sampleWallClockNow();
    sel.timerPaused = false;
    sel.firstDrawDone = true;
    this._selectMidFrameOffsetMs = 0;
    this._selectRenderPrechargedMs = 0;
    this._lastCallClockAnchors.selectAt = resumeSample;
    sel.timerAnchorMs = resumeSample;

    // EventMgr_drawSTimer @0x3db2c then runs immediately on this frame:
    // samples MC_knlCurrentTime at @0x3d798 for remaining/display and @0x3d7c8 for expiry.
    const sample1 = this._sampleWallClockNow();
    const sample2 = this._sampleWallClockNow();
    const baseElapsed = this._clampSelectWallDelta(sel.timerElapsedMs, 'EventMgr_drawSTimer:floor-negative-elapsed', {
      mapId: this.mapId,
      timerElapsedMs: sel.timerElapsedMs,
    });
    const renderMsFloor = Number.isFinite(renderMs) && renderMs > 0 ? Math.floor(renderMs) : 0;
    // ORIGINAL-BUG P2-S02-R5-01 (gated under Approved ROP2-B24): EventMgr_drawSTimer @0x3d77c-@0x3d7e4 subtracts signed current-time samples from the STimerPause(0) anchor (@0x3a298) with no zero floor
    const raw1 = sample1 !== null && resumeSample !== null ? sample1 - resumeSample : renderMsFloor;
    const raw2 = sample2 !== null && resumeSample !== null ? sample2 - resumeSample : raw1;
    const extra1 = this._clampSelectWallDelta(raw1, 'EventMgr_drawSTimer:clamp-paused-delta', { mapId: this.mapId, delta: raw1 });
    const extra2 = this._clampSelectWallDelta(raw2, 'EventMgr_drawSTimer:clamp-paused-delta-2', { mapId: this.mapId, delta: raw2 });
    return { baseElapsed, extra1, extra2, prechargedMs: extra2, consumedSample: sample2 ?? sample1 ?? resumeSample };
  }

  /** @param {any} sel @param {any} deltaMs @param {any} renderMs @param {any} frameHeadAt @returns {any} */
  _selectTimerCreationStep(sel, deltaMs, renderMs, frameHeadAt) {
    sel.firstDrawDone = true;
    const anchor = sel.timerAnchorMs ?? this._lastCallClockAnchors.selectAt;
    const sample1 = this._sampleWallClockNow();
    const sample2 = this._sampleWallClockNow();
    const renderSample = sample2 ?? sample1;
    const renderMsFloor = Number.isFinite(renderMs) && renderMs > 0 ? Math.floor(renderMs) : 0;
    const head = this._selectRenderHead(frameHeadAt);
    const rawRender1 = sample1 !== null && head > 0 ? sample1 - head : renderMsFloor;
    const rawRender2 = sample2 !== null && head > 0 ? sample2 - head : rawRender1;
    const renderExtra1 = this._clampSelectWallDelta(rawRender1, 'EventMgr_drawSTimer:clamp-creation-render-delta', { mapId: this.mapId, delta: rawRender1 });
    const renderExtra2 = this._clampSelectWallDelta(rawRender2, 'EventMgr_drawSTimer:clamp-creation-render-delta-2', { mapId: this.mapId, delta: rawRender2 });
    const flooredElapsed = this._clampSelectWallDelta(sel.timerElapsedMs, 'EventMgr_drawSTimer:floor-negative-elapsed', {
      mapId: this.mapId,
      timerElapsedMs: sel.timerElapsedMs,
    });

    if (sample1 !== null && anchor !== null) {
      // ORIGINAL-BUG P2-S02-R5-01 (gated under Approved ROP2-B24): EventMgr_drawSTimer @0x3d77c-@0x3d7e4 subtracts signed current-time samples from the STimerOn anchor (@0x3a4a8) with no zero floor
      const raw1 = sample1 - anchor;
      const raw2 = sample2 !== null ? sample2 - anchor : raw1;
      const extra1 = this._clampSelectWallDelta(raw1, 'EventMgr_drawSTimer:clamp-anchor-delta', { mapId: this.mapId, delta: raw1 });
      const extra2 = this._clampSelectWallDelta(raw2, 'EventMgr_drawSTimer:clamp-anchor-delta-2', { mapId: this.mapId, delta: raw2 });
      const creationAnchor = head > 0 ? Math.max(head, anchor) : 0;
      const rawPrecharged = creationAnchor > 0 && renderSample !== null
        ? renderSample - creationAnchor
        : renderExtra2;
      const prechargedMs = this._clampSelectWallDelta(rawPrecharged, 'EventMgr_drawSTimer:clamp-creation-precharge', { mapId: this.mapId, prechargedMs: rawPrecharged });
      return { baseElapsed: flooredElapsed, extra1, extra2, prechargedMs, consumedSample: renderSample ?? anchor };
    }
    const baseElapsed = flooredElapsed + (deltaMs > 0 ? deltaMs : 0);
    return { baseElapsed, extra1: renderExtra1, extra2: renderExtra2, prechargedMs: renderExtra2, consumedSample: renderSample };
  }

  /** @param {any} sel @param {any} deltaMs @param {any} renderMs @param {any} frameHeadAt @returns {any} */
  _selectTimerRunningStep(sel, deltaMs, renderMs, frameHeadAt) {
    // S18-R3-02: EventMgr_drawSTimer @0x3d484 samples MC_knlCurrentTime
    // independently at @0x3d798 for the remaining/display digits and at
    // @0x3d7c8 for the expiry compare.
    const sample1 = this._sampleWallClockNow();
    const sample2 = this._sampleWallClockNow();
    const safeDelta = this._clampSelectWallDelta(deltaMs, 'EventMgr_drawSTimer:clamp-negative-delta', { mapId: this.mapId, deltaMs });
    const offset = this._selectMidFrameOffsetMs > 0 ? this._selectMidFrameOffsetMs : 0;
    const skipMs = offset > 0 ? Math.min(safeDelta, offset) : 0;
    this._selectMidFrameOffsetMs = offset - skipMs;
    const precharged = Number.isFinite(this._selectRenderPrechargedMs) ? this._selectRenderPrechargedMs : 0;
    const headCharge = safeDelta - skipMs;
    const consumed = precharged > 0
      ? Math.min(headCharge, precharged)
      : (precharged < 0 ? precharged : 0);
    this._selectRenderPrechargedMs = 0;
    const flooredElapsed = this._clampSelectWallDelta(sel.timerElapsedMs, 'EventMgr_drawSTimer:floor-negative-elapsed', {
      mapId: this.mapId,
      timerElapsedMs: sel.timerElapsedMs,
    });
    const baseElapsed = flooredElapsed + (headCharge - consumed);

    const head = this._selectRenderHead(frameHeadAt);
    const hasHeadSample = sample1 !== null && head > 0;
    const renderExtra1 = hasHeadSample
      ? sample1 - head
      : (Number.isFinite(renderMs) && renderMs > 0 ? Math.floor(renderMs) : 0);
    const renderExtra2 = sample2 !== null && head > 0 ? sample2 - head : renderExtra1;

    // ORIGINAL-BUG P2-S02-R5-01 (gated under Approved ROP2-B24): EventMgr_drawSTimer @0x3d77c-@0x3d7e4 preserves signed sample-minus-anchor without clamping negative deltas
    const rawExtra1 = hasHeadSample
      ? renderExtra1 - this._selectMidFrameOffsetMs
      : Math.max(0, renderExtra1 - this._selectMidFrameOffsetMs);
    const extra1 = this._clampSelectWallDelta(rawExtra1, 'EventMgr_drawSTimer:clamp-step-delta', { mapId: this.mapId, delta: rawExtra1 });
    const rawExtra2 = (sample2 !== null && head > 0)
      ? renderExtra2 - this._selectMidFrameOffsetMs
      : (hasHeadSample ? extra1 : Math.max(0, renderExtra2 - this._selectMidFrameOffsetMs));
    const extra2 = this._clampSelectWallDelta(rawExtra2, 'EventMgr_drawSTimer:clamp-step-delta-2', { mapId: this.mapId, delta: rawExtra2 });
    const prechargedMs = this._clampSelectWallDelta(renderExtra2, 'EventMgr_drawSTimer:clamp-step-precharge', { mapId: this.mapId, prechargedMs: renderExtra2 });
    return { baseElapsed, extra1, extra2, prechargedMs, consumedSample: sample2 ?? sample1 };
  }

  /** @param {any} deltaMs @param {any} [opts] @returns {any} */
  _drawRoP2SelectTimer(deltaMs, { answered, renderMs = 0, frameHeadAt = this._frameHeadAt ?? 0, creation = false } = {}) {
    const sel = this.select;
    if (!(Number.isInteger(sel.timerTotalSec) && sel.timerTotalSec > 0)) return null;

    let step;
    if (sel.timerPaused === true) {
      step = this._selectTimerPausedStep(sel, renderMs);
    } else if (creation === true || !sel.firstDrawDone) {
      step = this._selectTimerCreationStep(sel, deltaMs, renderMs, frameHeadAt);
    } else {
      step = this._selectTimerRunningStep(sel, deltaMs, renderMs, frameHeadAt);
    }

    const elapsed1 = step.baseElapsed + step.extra1;
    const elapsed2 = step.baseElapsed + step.extra2;
    const limitMs = sel.timerTotalSec * 1000;

    // Native EventMgr_drawSTimer @0x3d484:
    // First read @0x3d798 computes remaining in r6:r7 = limit - elapsed1.
    // Second read @0x3d7c8 computes elapsed in r2:r3 = elapsed2.
    // Only elapsed2 >= limitMs forces display seconds to zero (0x3d500..0x3d520 / 0x3d7ec).
    // Otherwise 0x3d800..0x3d884 derives display seconds from first-read remaining.
    // 0x3d728..0x3d760 commits timeout if and only if display seconds <= 0.
    let displaySeconds;
    if (elapsed2 >= limitMs) {
      displaySeconds = 0;
    } else {
      const remaining1 = limitMs - elapsed1;
      displaySeconds = remaining1 <= 0 ? 0 : Math.floor(((remaining1 % 3600000) % 60000) / 1000);
    }
    const expired = displaySeconds <= 0;

    sel.displaySeconds = displaySeconds;
    sel.timerElapsedMs = elapsed2;
    this._selectRenderPrechargedMs = step.prechargedMs;
    if (step.consumedSample !== null) {
      this._lastCallClockAnchors.selectRenderAt = step.consumedSample;
    }
    if (expired && !answered) {
      this._commitRoP2SelectTimeout();
      return 'timeout';
    }
    return null;
  }

  /** @param {any} sel @param {any} deltaMs @param {any} consumePrecharge @returns {any} */
  _advanceSelectClockNegative(sel, deltaMs, consumePrecharge) {
    // ORIGINAL-BUG P2-S18-R4-04 / P2-S01-R5-01 / P2-S02-R5-01 (gated under Approved ROP2-B24): signed rollback reduces choice elapsed time
    if (!(Number.isInteger(sel.timerTotalSec) && sel.timerTotalSec > 0)) return null;
    if (sel.timerPaused === true) return null;
    if (applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'advanceSelectClock:clamp-negative-delta', {
      mapId: this.mapId,
      deltaMs,
      timerElapsedMs: sel.timerElapsedMs,
    })) {
      if (sel.timerElapsedMs < 0) sel.timerElapsedMs = 0;
      if (sel.firstDrawDone === false && Number.isFinite(sel.timerAnchorMs)) {
        sel.firstDrawDone = true;
        sel.timerAnchorMs = null;
      }
      const { displaySeconds } = rop2SelectTimerValue(sel.timerTotalSec, sel.timerElapsedMs, { policy: this.patchPolicy });
      sel.displaySeconds = displaySeconds;
      return null;
    }
    if (consumePrecharge) {
      const prechargeAdjust = (this._selectMidFrameOffsetMs > 0 ? this._selectMidFrameOffsetMs : 0)
        + (Number.isFinite(this._selectRenderPrechargedMs) ? this._selectRenderPrechargedMs : 0);
      this._selectMidFrameOffsetMs = 0;
      this._selectRenderPrechargedMs = 0;
      sel.timerElapsedMs += deltaMs - prechargeAdjust;
    } else {
      sel.timerElapsedMs += deltaMs;
    }
    if (sel.firstDrawDone === false && Number.isFinite(sel.timerAnchorMs)) {
      sel.firstDrawDone = true;
      sel.timerAnchorMs = null;
    }
    const { displaySeconds } = rop2SelectTimerValue(sel.timerTotalSec, sel.timerElapsedMs, { policy: this.patchPolicy });
    sel.displaySeconds = displaySeconds;
    return null;
  }

  /*
   * MFX-001 wall-only select accrual: EventMgr_drawSTimer @0x3d484 reads
   * MC_knlCurrentTime @0x79b6c (real ms, no frame cap), so a visible stall
   * charges the countdown the full elapsed ms. Same accrual/commit rules as
   * advanceGameTime's timer block — but NO MainFrame step and NO close-fade
   * step: frame-counted state stays slice-owned, only wall time spills over.
   */
  /** @param {any} deltaMs @param {any} [opts] @returns {any} */
  advanceSelectClock(deltaMs, { commit = true, consumePrecharge = false, ...opts } = {}) {
    if (!Number.isFinite(deltaMs)) {
      throw new RangeError(`advanceSelectClock: deltaMs must be a finite number, got ${String(deltaMs)}`);
    }
    const safeGameDelta = this._clampSelectWallDelta(deltaMs, 'advanceSelectClock:clamp-negative-gametime', {
      mapId: this.mapId,
      deltaMs,
    });
    this.gameTimeMs = Math.max(0, this.gameTimeMs + safeGameDelta);
    const sel = this.select;
    if (this.wait !== 'select' || sel === null || this.skipping) return null;
    if (deltaMs < 0) {
      return this._advanceSelectClockNegative(sel, deltaMs, consumePrecharge);
    }
    if (commit) {
      return this._drawRoP2SelectTimer(deltaMs, { answered: sel.closePhase >= 1, ...opts });
    }
    // ORIGINAL-BUG P2-S10-R3-02: EventMgr_OnMsgEvent @0x39bb8 installs sound-only hide/show callbacks, so untimed choices retain hidden wall time in playtime.
    if (!(Number.isInteger(sel.timerTotalSec) && sel.timerTotalSec > 0) || sel.timerPaused === true) return null;
    const baseElapsed = this._clampSelectWallDelta(sel.timerElapsedMs, 'EventMgr_drawSTimer:floor-negative-elapsed', {
      mapId: this.mapId,
      timerElapsedMs: sel.timerElapsedMs,
    });
    if (consumePrecharge) {
      const offset = this._selectMidFrameOffsetMs > 0 ? this._selectMidFrameOffsetMs : 0;
      const skipMs = offset > 0 ? Math.min(deltaMs, offset) : 0;
      this._selectMidFrameOffsetMs = offset - skipMs;
      const precharged = Number.isFinite(this._selectRenderPrechargedMs) ? this._selectRenderPrechargedMs : 0;
      const headCharge = deltaMs - skipMs;
      const consumed = precharged > 0
        ? Math.min(headCharge, precharged)
        : (precharged < 0 ? precharged : 0);
      this._selectRenderPrechargedMs = precharged - consumed;
      sel.timerElapsedMs = baseElapsed + (headCharge - consumed);
    } else {
      sel.timerElapsedMs = baseElapsed + deltaMs;
    }
    if (sel.firstDrawDone === false && Number.isFinite(sel.timerAnchorMs)) {
      sel.firstDrawDone = true;
      sel.timerAnchorMs = null;
    }
    const { displaySeconds } = rop2SelectTimerValue(sel.timerTotalSec, sel.timerElapsedMs, { policy: this.patchPolicy });
    sel.displaySeconds = displaySeconds;
    return null;
  }

  /* MainFrame_Process @0x5bf9c: MainFrame[0] += 1 at every frame head, back
   *  to 0 once the old word passed 1000 (`cmp #0x3e8; …; ble` → str #0). The
   *  host steps it for frames the VM does not tick (menus, quick menu,
   *  QuikSave, minigames). */
  stepMainFrame() {
    const old = this.gameFrameCount | 0;
    this.gameFrameCount = old > 1000 ? 0 : (old + 1) | 0;
    return this.gameFrameCount;
  }

  /* S21-V02: timerCB @0x68c80 runs MainFrame_Process @0x5bf9c before
   *  MainFrame_Render -> EventMgr_Render @0x3fb08 consumes pending touches
   *  (@0x3fcb8-@0x3fcc4). Count the MainFrame step before EventMgr touch
   *  dispatch so initTextBox @0x3a410 zeroes MainFrame[0] after the increment,
   *  without tick() incrementing it a second time on the same slice. */
  preStepMainFrameForEventSlice() {
    this._preSteppedFrameTail = this.gameFrameCount | 0;
    const next = this.stepMainFrame();
    this._mainFramePreStepped = true;
    return next;
  }

  clearPreSteppedMainFrame() {
    this._mainFramePreStepped = false;
  }

  /* @0x3d728-0x3d770: byte-identical to the OK-key commit (@0x3d3a0-0x3d3dc) —
   *  the row the cursor is on (default 0, MenuFrame_setSelMenu @0x6135c),
   *  its select-switch bit := 1, nothing else, no other chunk dispatched. */
  _commitRoP2SelectTimeout() {
    const sel = this.select;
    const index = sel.selected;
    const switchId = sel.selectIds?.[index] ?? null;
    // This frame already drew the question box (drawText @0x3fbec precedes
    // drawSelect) and the popup's open colours (head @0x3dc38): the host
    // paints the expiry frame open (paintPhase 0) — set before the body box
    // takes the OK so its frame view is kept too (boot onSelectCommitKey).
    sel.timeoutFrame = true;
    this.beginSelectConfirm(index, sel.id); // RoP2 override writes setSwitchSelect + selectResult
    // The expiry runs INSIDE this frame's drawSelect (drawSTimer @0x3db2c),
    // so its tail (@0x3dc00) tests MainFrame[0] in the same frame — after the
    // body box took the OK (@0x3d770; a close zeroed the word): 1 → 2 on an
    // even word (the usual case), else 1. That tail step is spent here.
    sel.closePhase = (this.gameFrameCount & 1) === 0 ? ROP2_SELECT.close.timeoutStartsAt : 1;
    sel.fadeTail = false;
    this.effects.push({
      type: 'selectTimeout', mapId: this.mapId, index, switchId, selectId: sel.id,
    });
  }

  /* MenuFrame_keyUpDown @0x616e0 seam: UP -1/'2' → -1, DOWN -2/'8' → +1.
   *  Rejects once the answer is committed (SEL+0x1c != 0 ⇔ closePhase != 0).
   *  MenuFrame_shiftRow @0x615d0 WRAPS (never clamps): first-row UP lands on
   *  the last row (mla @0x61628), last-row DOWN on the first (@0x61670-0x6168c). */
  /** @param {any} delta @returns {any} */
  moveSelectCursor(delta) {
    this.throwIfBlocked();
    if (this.wait !== 'select' || this.select === null) {
      throw new Error(`moveSelectCursor: not waiting for selection (wait=${this.wait})`);
    }
    const sel = this.select;
    if (sel.closePhase !== 0) return { moved: false, answered: true, selected: sel.selected };
    if (!Number.isInteger(delta)) throw new RangeError(`moveSelectCursor: delta must be an integer, got ${String(delta)}`);
    // Single-column script choices (op64 = 3 rows, op65 = 2): modulo the
    // option count — UP at row 0 highlights the last row (@0x6161c-0x61640).
    const count = sel.options.length;
    const next = ((sel.selected + delta) % count + count) % count;
    if (next === sel.selected) return { moved: false, selected: next };
    sel.selected = next;
    this.effects.push({ type: 'selectCursor', mapId: this.mapId, selected: next, selectId: sel.id });
    return { moved: true, selected: next };
  }

  /* EventMgr_checkTouchSelect @0x39ab8-0x39ae0 two-tap: a tap on a
   *  NON-current row moves the highlight only; a tap on the CURRENT row is
   *  the OK key (commit + fade start at phase 1). Answered ⇒ swallowed. */
  /** @param {any} index @returns {any} */
  pickSelectRow(index) {
    this.throwIfBlocked();
    if (this.wait !== 'select' || this.select === null) {
      throw new Error(`pickSelectRow: not waiting for selection (wait=${this.wait})`);
    }
    const sel = this.select;
    if (sel.closePhase !== 0) return { confirmed: false, moved: false, answered: true, closePhase: sel.closePhase };
    if (!Number.isInteger(index) || index < 0 || index >= sel.options.length) {
      throw new RangeError(`pickSelectRow: index ${index} out of range for ${sel.options.length} options`);
    }
    if (index !== sel.selected) {
      sel.selected = index;
      this.effects.push({ type: 'selectCursor', mapId: this.mapId, selected: index, selectId: sel.id });
      return { confirmed: false, moved: true, selected: index };
    }
    const snapshot = this.beginSelectConfirm(index, sel.id);
    return { confirmed: true, moved: false, closePhase: sel.closePhase, snapshot };
  }

  /* The pause EDGE of EventMgr_STimerPause @0x3a25c (pause arm @0x3a2a8-0x3a2cc):
   *  `accum := accum - anchor + MC_knlCurrentTime()` is read at the wall time of
   *  the key that opens the notebook (EventMgr_KeyPressed CLR @0x3d44c-0x3d464,
   *  '7'/'9' @0x3d330-0x3d348), so every ms since the last admitted frame is
   *  kept. The host calls this with that interval right BEFORE
   *  setSelectTimerPaused(true); the already-paused / answered / untimed gates
   *  mirror @0x3a270-0x3a288. Returns whether time was charged. */
  /** @param {any} sinceFrameMs @returns {any} */
  foldSelectTimerWall(sinceFrameMs) {
    const sel = this.select;
    if (this.wait !== 'select' || sel === null) return false;
    if (sel.closePhase !== 0 || sel.timerPaused === true) return false;
    if (!(Number.isInteger(sel.timerTotalSec) && sel.timerTotalSec > 0)) return false;
    // ORIGINAL-BUG P2-S02-R5-01 (gated under Approved ROP2-B24): EventMgr_STimerPause @0x3a2a8-@0x3a2cc folds signed accum + now - anchor with no zero clamp
    if (!Number.isFinite(sinceFrameMs) || sinceFrameMs === 0) return false;
    if (sinceFrameMs < 0 && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'EventMgr_STimerPause:clamp-negative-wall', {
      mapId: this.mapId,
      sinceFrameMs,
      elapsedMs: sel.timerElapsedMs,
    })) {
      sel.timerElapsedMs = Math.max(0, sel.timerElapsedMs);
      return false;
    }
    sel.timerElapsedMs += sinceFrameMs;
    const { displaySeconds } = rop2SelectTimerValue(sel.timerTotalSec, sel.timerElapsedMs, { policy: this.patchPolicy });
    sel.displaySeconds = displaySeconds;
    return true;
  }

  /* The menu-open pause (@0x3d330 STimerPause(1), gated on SEL+0x1c == 0)
   *  and its resume (drawSelect @0x3dc54 / EventMgr_Render @0x3fca0). No
   *  other pause exists: dialogue typing, page turns and screen effects all
   *  keep the countdown running. */
  /** @param {any} flag @returns {any} */
  setSelectTimerPaused(flag) {
    const sel = this.select;
    if (this.wait !== 'select' || sel === null) return false;
    if (sel.closePhase !== 0) return false; // once answered the menu keys no longer pause
    const want = flag === true;
    if (sel.timerPaused !== want) {
      this._selectMidFrameOffsetMs = 0;
      this._selectRenderPrechargedMs = 0;
      this._lastCallClockAnchors.selectAt = want ? null : this._sampleWallClockNow();
    }
    sel.timerPaused = want;
    return true;
  }

  // ---- minigame mount seam (op20 handoff data + persisted answers) ----

  /* GameData_setSwitchEvent tail @0x41c90: latching event bit 50 generates
   *  the persisted Ana/Digi answers ONCE per run (MiniGame_Ana_CreateNumber
   *  @0x64b34 / MiniGame_Digi_CreateNumber @0x64ca4 → CreateRanNum @0x64bb8
   *  rejection sampler). Generated at the SWITCH, never at minigame launch. */
  ensureRop2Answers() {
    const g = this.game;
    g.analogKey0 = generateAnaAnswerRoP2(/** @param {any} lo @param {any} hi @returns {any} */ (lo, hi) => this.rng(lo, hi));
    g.digitKey0 = generateDigiAnswerRoP2(/** @param {any} lo @param {any} hi @returns {any} */ (lo, hi) => this.rng(lo, hi));
    this.effects.push({
      type: 'minigameAnswers', mapId: this.mapId,
      analogKey0: [...g.analogKey0], digitKey0: [...g.digitKey0],
    });
    return true;
  }

  /**
   * The mount ctx the host feeds `createMiniGame(slot, ctx)` from
   * minigames/contract.js (slots 1/3/5 REQUIRE answer, 4/6/8/9 REQUIRE rng;
   * unset stores stay all -1 = native 0xFF cells, which can never match —
   * honest, never fabricated).
   */
  /** @param {any} slot @returns {any} */
  minigameCreateCtx(slot) {
    if (!Number.isInteger(slot) || slot < 0 || slot > 9) {
      throw new RangeError(`minigameCreateCtx: slot ${slot} outside 0..9`);
    }
    const g = this.game;
    // S14-03: EventMgr_drawDnArrow @0x39ec4 samples the live MainFrame[0].
    // MiniGame_LoadMiniGame @0x67ce0 does not touch MainFrame[0], while
    // EventMgr_initTemp @0x3fa78 -> EventMgr_initTextBox @0x3a410 zeroes it
    // on the op20 handoff before the loadWhat-6 loader frame steps 0 -> 1.
    const ctx = /** @type {any} */ ({
      slot, rng: /** @param {any} lo @param {any} hi @returns {any} */ (lo, hi) => this.rng(lo, hi), nowMs: this.gameTimeMs,
      gameFrameCount: this.gameFrameCount | 0,
    });
    if (slot === 1 || slot === 5) ctx.answer = [...g.analogKey0];
    else if (slot === 3) ctx.answer = [...g.digitKey0];
    return ctx;
  }

  /** mapString that never halts (used only for optional select body text). */
  /** @param {any} textId @returns {any} */
  mapStringSafe(textId) {
    const map = this.mapsById.get(this.mapId);
    const entry = map?.strings?.entries?.find(/** @param {any} item @returns {any} */ (item) => item.id === textId);
    return entry ? entry.text : '';
  }

  /*
   * RoP2 equipping an inventory slot mirrors `ItemPop_select @0x58980 →
   * ItemPop_setUseItemMode @0x5888c → Cursor_setItemCursor @0x30280` (via
   * `GameData_changeUseItem @0x4202c` for the merge/disasm tails). The byte
   * layout (the old note here mis-read it): SLOT -> `[cursor,#0x18]`, item
   * TYPE -> `[cursor,#0x16]`, and the cursor TYPE byte `[cursor,#0x12]` (what
   * `Cursor_getCursorType @0x303b0` returns, domain {0 inspect, 1 item-use,
   * 2 give}) receives the CONSTANT 1 — never the item type. The base
   * `setUseItemSlot` already homes `useData[0]/[1]` (the `_useData` {type,
   * slot} the cond-11 compare and the equip re-arm read), so equipping only
   * has to raise the armed flag here; cond 1 (`cursorTypeEq`) and cond 11
   * (`useItemEq`) then read it exactly like native.
   */
  /*
   * Native Cursor_setItemCursor @0x30280:
   * r0 != -1: item != -1 arms cursor (type 1 unconditionally @0x302a4, without resetting motion/cells).
   * r0 == -1: disarm resets live type 1 to 0 (@0x302b4) or savedType 1 to 0 under foot (@0x302d0).
   * Synchronizes authoritative cursor state across game, visual, and host listeners.
   */
  /** @param {any} item @param {any} [char] @returns {any} */
  setItemCursor(item, char = 0) {
    // Cursor_setItemCursor @0x3029c: `strh r0,[cursor,#0x16]` stores the item
    // index ALWAYS (the -1 disarm included); it is the cell
    // Cursor_getCursorItemIdx @0x30540 returns and QuickMenu_OnMsgOpen
    // @0x70974 tests, independent of the _useData tuple.
    this.cursorItem = item !== -1 && item !== null && item !== undefined && item >= 0
      ? (item & 0xffff)
      : -1;
    if (item !== -1 && item !== null && item !== undefined && item >= 0) {
      this.game.cursorType = 1;
      this.game.liveCursorType = 1;
      if (typeof this.onSetItemCursor === 'function') {
        this.onSetItemCursor(item, char);
      }
    } else {
      this.game.cursorType = 0;
      this.game.liveCursorType = 0;
      if (typeof this.onSetItemCursor === 'function') {
        this.onSetItemCursor(-1, char);
      }
    }
  }

  /** @param {any} slot @returns {any} */
  selectUseSlot(slot) {
    this.throwIfBlocked();
    if (this.wait !== null) {
      throw new Error(`selectUseSlot: room busy (wait=${this.wait})`);
    }
    // `ItemPop_select @0x588d0` runs `GameData_initUseData @0x588e8` BEFORE
    // the dispatch: every confirm pre-clears (a failed equip keeps NOTHING
    // armed — the old port preserved the stale arm). The pre-clear stands
    // even when the slot below throws, exactly as native.
    initUseData(this.game);
    this.game.useDataChar = Number.isInteger(this.game.heroChar) ? this.game.heroChar : 0;
    const snap = this.core.selectUseSlot(slot);
    this.setItemCursor(this.game.useData[0], this.game.useDataChar);
    // (Actor already re-homed on the hero above: `ItemPop_select @0x5896c`
    // tails `r0 = _iCurPlayerIdx; bl GameData_setUseChar @0x400c0`. A later
    // `charMenuSelect` — the CharSelMenu OK key — diverts it again;
    // "use item X as char Y" is equip-then-choose-char.)
    this.effects.push({ type: 'cursorType', mapId: this.mapId, cursorType: this.game.cursorType, via: 'useItem', useDataChar: this.game.useDataChar });
    return snap;
  }

  /*
   * G7 — the CharSelMenu roster: `CharSelMenu_OnMsgOpen @0x2fef8` arms the
   * menu with `CharMenu_init(0, 0)` (caret 0, mode 0) and mode 0 routes
   * `getCountEnableChar @0x40a20` to @0x40b18, enumerating char ids 0..8 and
   * admitting every id whose `_switchPassCharIdx @0xa1460` 2-bit row is
   * non-zero (op22 writers). Returns the ids in ascending order — exactly
   * the `_enAbledCharIdx @0xa1614` array the OK key indexes by caret.
   */
  charMenuRoster() {
    const ids = [];
    for (let id = 0; id < CHAR_ROSTER_IDS; id += 1) {
      if (getSwitchPassChar(this.game, id) !== 0) ids.push(id);
    }
    return ids;
  }

  /*
   * G7 — the GameMenu Character leaf roster: `GameMenu_select @0x4748c` arms
   * the leaf with `CharMenu_init(1, 0)` (mode 1) and mode 1 routes
   * `getCountEnableChar @0x40a20` past the `cmp r7,#0 / beq @0x40aa0-0x40aa4`
   * into the `_bInGame`-gated arms: in game each id 0..8 with
   * `GameData_getSwitchChar @0x3ff28 == 1` is counted AND stored
   * (`_countOnChar` + `_enAbledCharIdx @0x40ad8`), `== 2` is stored
   * UNCOUNTED (shared tail @0x40a74 via `bne @0x40ad4`); out of game the
   * same 1/2 rule reads `GameData_getSwitchListUpChar @0x3fef8` (`beq
   * @0x40ab4` into the ListUp block @0x40a54). Returns the stored ids in
   * ascending order — exactly the `_enAbledCharIdx` array the OK key
   * indexes by caret (`CharMenu_KeyPressed @0x2fc54` guards on the stored
   * total, so ==2 rows are listed, just uncounted).
   */
  /** @param {any} [opts] @returns {any} */
  gameMenuCharRoster({ inGame = true } = {}) {
    const ids = [];
    for (let id = 0; id < CHAR_ROSTER_IDS; id += 1) {
      const v = inGame ? getSwitchChar(this.game, id) : getSwitchListUpChar(this.game, id);
      if (v === 1 || v === 2) ids.push(id);
    }
    return ids;
  }

  /*
   * G7 — the CharSelMenu OK key (`CharSelMenu_KeyPressed @0x2ff7c` confirm
   * @0x2ffdc): `r0 = _enAbledCharIdx[caret]`, `bl GameData_setUseChar @0x400c0`
   * (`strb r0,[_useData,#3]`), tail `b ItemPop_setUseItemMode @0x5888c` which
   * re-arms the item cursor from the SAME `_useData` {type,slot} — picking a
   * CHARACTER keeps the equipped item and makes subsequent item-use (and the
   * cond-6 gates reading `_useData+3`) run as that character. Native reaches
   * this menu only while an item is selected for use (`ItemPop_select` case 1
   * @0x58910 opens it for multi-char items), so the facade requires an armed
   * use cursor (`useData[0] >= 0`) and a roster-gated actor id
   * (`getCountEnableChar` mode 0 / `_switchPassCharIdx`, i.e. some reachable
   * op22 wrote it). Requires room idle.
   */
  /** @param {any} charId @returns {any} */
  charMenuSelect(charId) {
    this.throwIfBlocked();
    if (this.wait !== null || this.funcQueue.length > 0) {
      throw new Error(`charMenuSelect: room busy (wait=${this.wait})`);
    }
    if (!Number.isInteger(charId) || charId < 0 || charId >= CHAR_ROSTER_IDS) {
      throw new RangeError(`charMenuSelect: char id ${String(charId)} outside 0..${CHAR_ROSTER_IDS - 1}`);
    }
    if (!(Number.isInteger(this.game.useData?.[0]) && this.game.useData[0] >= 0)) {
      throw new Error('charMenuSelect: no item selected for use (CharSelMenu opens only from ItemPop case 1 @0x58910)');
    }
    if (!this.charMenuRoster().includes(charId)) {
      throw new RangeError(`charMenuSelect: char ${charId} is not roster-enabled (no op22 @0x3ec30 write for it)`);
    }
    this.game.useDataChar = charId;
    this.effects.push({ type: 'useChar', mapId: this.mapId, charId, via: 'charMenu' });
    return this.snapshot();
  }

  /*
   * RoP2 choices (op64/65) are not RoP1 quest-gated picks: the native OK-key
   * handler `EventMgr_KeyPressed @0x3d29c` (confirm branch @0x3d3a0) reads the
   * ACTIVE select's id operand and calls
   * `GameData_setSelectSwitch(selectId, 1)` @0x406f8 — the per-choice id
   * trailing operand (select.selectIds[index]; corpus pairing verified for
   * scenes 0/1/2/3/8/19/38/46/49/57/67/85/92/93/95/96/108/122/126). Nothing
   * else is written: no quest bit, no index into a companion slot. Override
   * the RoP1 base (which commits `setSwitchQuest`).
   */
  /** @param {any} index @param {any} [expectedId] @param {any} [via] @returns {any} */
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
    if (!Number.isInteger(index) || index < 0 || index >= this.select.options.length) {
      throw new RangeError(`beginSelectConfirm: index ${index} out of range for ${this.select.options.length} options`);
    }
    // RoP2: the chosen option's trailing select-switch id gets set to 1
    // (bit-packed bank; a later selectSwitchEq predicate / op76 reads it).
    const selectId = this.select.selectIds?.[index] ?? null;
    if (selectId !== null) setSwitchSelect(this.game, selectId, 1);
    this.effects.push({
      type: 'selectResult', mapId: this.mapId, index,
      switchId: selectId,
      selectId: this.select.id, gen: this.select.gen ?? null,
    });
    this.select.selected = index;
    this.select.confirmed = true;
    this.select.confirmedIndex = index;
    this.select.questId = null;
    // The OK key sets SEL+0x1c = 1 (@0x3d3cc) — the close fade starts at
    // phase 1 and runs to 8 on alternate frames (advanceGameTime owns the
    // drain; respondSelect's synchronous finish still short-circuits it for
    // the legacy QA seams).
    this.select.closePhase = 1;
    this.select.fadeTail = false; // the key lands between frames: no drawn phase yet
    // Both commits end in `b EventMgr_keyPressedInTextBox` (@0x3d3dc key,
    // @0x3d770 expiry): the select BODY box takes the same OK — it types out,
    // turns a page, or closes (initTextBox, which also zeroes MainFrame[0]
    // @0x3a408-0x3a410). The body box lives in the host (boot.js).
    // A tap commit (via.touch) is serviced mid-frame, after this frame's MainFrame_Process
    // step (timerCB @0x68c80 -> EventMgr_Render @0x3fcb8): the boot's initTextBox zero must
    // survive tick()'s head step (see stepMainFrame).
    if (typeof this.onSelectCommitKey === 'function') this.onSelectCommitKey(via);
    return this.snapshot();
  }

  /*
   * RoP2 minigame resolution — `MiniGame_ExitMiniGame @0x67ee8`. Overrides the
   * RoP1 base (which uses the 7-entry `MINIGAME_SUCCESS_FLAGS`/id≤6/id3-never
   * table). RoP2 has 10 slots whose verdict sets its OWN event bit from the
   * byte-verified SUC/FAIL tables of the FROZEN
   * `src/game/rop2/minigames/contract.js` (exitSwitch):
   *   - outcome 'success' → setSwitchEvent(SUC[slot], 1) UNCONDITIONALLY;
   *   - outcome 'failure' → setSwitchEvent(FAIL[slot], 1) unless the entry is
   *     0xFF (the puzzle's CLR exit is exactly this: a failure verdict whose
   *     FAIL[7] = 0xFF latches no bit);
   *   - 'return'/'timeout' are NOT contract outcomes — legacy 'return' picks
   *     must be mapped to 'failure' by the pump before calling in.
   * Then the ORIGIN room reloads through its entry (the room we came from stays
   * live, `_mapToLoad == _curMapNum`), old tail discarded, never auto-succeeded.
   */
  /** @param {any} pack @returns {any} */
  resolveMinigame(pack) {
    this.throwIfBlocked();
    if (this.wait !== 'minigame' || this.pendingRequest === null || this.pendingRequest.type !== 'minigame') {
      throw new Error(`resolveMinigame: not waiting for minigame (wait=${this.wait})`);
    }
    if (pack === null || typeof pack !== 'object') {
      throw new TypeError('resolveMinigame: pack { id, outcome } is required');
    }
    const slot = this.pendingRequest.slot;
    if (!Number.isInteger(pack.id) || pack.id !== slot) {
      throw new RangeError(`resolveMinigame: pack id ${String(pack?.id)} does not match pending slot ${String(slot)}`);
    }
    if (!Number.isInteger(slot) || slot < 0 || slot > 9) {
      throw new RangeError(`resolveMinigame: unsupported minigame slot ${slot}`);
    }
    const outcome = pack.outcome;
    // The frozen contract's outcome vocabulary: 'return' is NOT a native
    // outcome (the puzzle's CLR is a real ExitMiniGame(0) whose FAIL[7] entry
    // is 0xFF, so it latches no bit — it must be reported as 'failure'), and
    // 'timeout' self-resolves inside the family. Hosts/pumps that still carry
    // a legacy 'return' pick must map it to 'failure' BEFORE calling in.
    if (!ROP2_MG_OUTCOMES.includes(outcome)) {
      throw new RangeError(`resolveMinigame: unsupported outcome ${String(outcome)} (contract: ${ROP2_MG_OUTCOMES.join('|')}; 'return' maps to 'failure')`);
    }
    const originMap = this.mapId;
    const verdict = outcome === 'success' ? 1 : 0; // MiniGame_ExitMiniGame r0
    const { bit: flag, set: settable } = exitSwitch(slot, verdict !== 0);
    if (settable && flag !== null && Number.isInteger(flag)) setSwitchEvent(this.game, flag, 1);
    this.pendingRequest = null;
    this.minigameSlot = null;
    this.minigameBackImgIdx = null;
    this.effects.push({ type: 'minigameResult', mapId: originMap, minigameId: slot, slot, outcome, flagSet: flag === null || !settable ? null : flag, originMap });
    this.pauseGameTimer(true); // MiniGame_ExitMiniGame @0x67f24 TimerPause(1)
    // S21-06: MiniGame_ExitMiniGame @0x67f34-0x67f48 copies _curMapNum into
    // _mapToLoad and installs LoadFrame_setLoadWhat(4) @0x5b598 before
    // MiniGame_Finalize @0x67f50. Reloading originMap runs on the NEXT
    // callback in LoadFrame_Process @0x5b6f8 (arm 4 @0x5b7dc -> changeLoadRes).
    this.wait = 'loader';
    this.pendingLoader = { kind: 4, targetMapId: originMap, originMapId: originMap, reason: 'minigame-exit' };
    this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
    return this.snapshot();
  }

  /*
   * `GameFrame_freeGameOver @0x43710`: game-over ids 3..9 ('끝나버린 시간',
   * the timer family) take the TIME-RESET path instead of RoP1's kind table:
   * `GameFrame_initTimeGameOver @0x435ec` clears setSwitchNpc[0..0x13] and
   * setSwitchDoor[0..9] for map slots 7..15, event bits 88..185 and 51..64,
   * removes item types 16..51 and finally TimerOff; then `_mapToLoad := 15`
   * + loader 4 (an ordinary scene re-entry). Event bit 44 (the expiry flag)
   * sits OUTSIDE both cleared ranges — deliberately surviving, write-only.
   *
   * Every other op15 id takes the native else-arm (`bhi skip @0x4376c` over
   * the wipe/loader sequence to the plain `pop` return @0x4378c): no wipe,
   * no loader call, no halt. The modal dismissal already wrote state 4
   * (`strb #4,[em+0x45c] @0x45aec`) and restored the EventMgr handlers
   * (`EventMgr_OnMsgEvent @0x39b9c`), and state 4 runs exactly one black
   * frame (limit 0 @0x43a50) before the teardown — so control returns to
   * the script exactly after op15 (`entry.pc` already advanced past it in
   * `execute`), the same-chunk tail the port resumes with `wait=null` +
   * `pump()` (the RoP3 `resolveCredits` / RoP4 `resolveGameOver` shape).
   * Pack 1's kind0..3 table (`super.resolveGameOver()`) NEVER applies here.
   */
  resolveGameOver() {
    this.throwIfBlocked();
    if (this.wait !== 'gameover' || this.pendingRequest === null || this.pendingRequest.type !== 'gameover') {
      throw new Error(`resolveGameOver: not waiting for game over (wait=${this.wait})`);
    }
    const id = this.pendingRequest.id;
    const resetIds = this.gamePack?.timer?.timeResetGameOverIds ?? [];
    if (Number.isInteger(id) && resetIds.includes(id)) {
      this._applyRoP2TimeGameOverReset();
      this.playTimePaused = false;
      this.pendingRequest = null;
      this.effects.push({ type: 'gameoverResolve', mapId: this.mapId, gameOverId: id, via: 'timeReset' });
      this.enterMap(this.gamePack.timer.timeResetMap);
      return this.snapshot();
    }
    this.pendingRequest = null;
    this.effects.push({ type: 'gameoverResolve', mapId: this.mapId, gameOverId: id, via: 'script-resume' });
    this.wait = null;
    this.pump();
    return this.snapshot();
  }

  _applyRoP2TimeGameOverReset() {
    const g = this.game;
    // @0x435f0-0x43638: setSwitchNpc(row 0..0x13, 0, m = 7..15) — straight
    // into the raw bank (round-2 item 3): rows getMapSwitchNpc(m) + 0..19,
    // i.e. the backdrop slots 7..15 whichever scenes draw on them.
    for (let m = 7; m <= 15; m += 1) {
      const base = mapNpcSwitchSlot(m) * NPC_ROWS_PER_MAP;
      for (let i = 0; i <= 0x13; i += 1) setSwitchNpcRow(g, base + i, 0);
    }
    for (let map = 7; map <= 15; map += 1) {
      const base = mapDoorSwitchBase(map);
      for (let i = 0; i <= 9; i += 1) {
        if (base + i < DOOR_SWITCH_BITS) setSwitchDoor(g, base + i, 0);
      }
    }
    for (let bit = 88; bit <= 185; bit += 1) setSwitchEvent(g, bit, 0);
    for (let bit = 51; bit <= 64; bit += 1) setSwitchEvent(g, bit, 0);
    // @0x436e0-0x43704: r0 is loaded from the PRE-decrement r4, so the
    // Item_removeItemIndex @0x57110 arguments run 51, 50, ..., 16 (the loop
    // exits when the decremented r4 reaches 15) — item TYPES 16..51.
    g.itemSlots = g.itemSlots.filter(/** @param {any} type @returns {any} */ (type) => !isRoP2TimeResetItem(type));
    if (Array.isArray(g.pendingBagPickups) && g.pendingBagPickups.length > 0) {
      const kept = g.pendingBagPickups.filter(/** @param {any} entry @returns {any} */ (entry) => !isRoP2TimeResetItem(entry?.itemId));
      if (kept.length !== g.pendingBagPickups.length
        && applyRoP2Patch(this.patchPolicy, 'ROP2-B18', 'GameFrame_freeGameOver:filter-pending-ch2-items', {
          mapId: this.mapId,
          removed: g.pendingBagPickups.length - kept.length,
        })) {
        g.pendingBagPickups = kept;
      }
    }
    this._timerOffRoP2();
  }

  /*
   * `EventMgr_freeStaff @0x3b844`: Text_unloadText(5) + writes 0 to
   * `_eventManager[0x4b4]`, freeing the slot-26 staff-roll wait parked by
   * op26 (`EventMgr_onFunctions` case 26 @0x3ef8c → `EventMgr_loadStaff
   * @0x3baa4`, busy while `em[0x4b4] != 0` per `EventMgr_tickMovie` case 26
   * @0x3df10). The interpreter resumes the SAME chunk tail: clear the park
   * and keep pumping (the host fires this when its roll reaches the native
   * threshold `floor((16L+395)/3)` @0x3bb44-0x3bb54).
   */
  resolveCredits() {
    this.throwIfBlocked();
    if (this.wait !== 'credits' || this.pendingRequest === null || this.pendingRequest.type !== 'credits') {
      throw new Error(`resolveCredits: not waiting for the staff roll (wait=${this.wait})`);
    }
    this.pendingRequest = null;
    this.effects.push({ type: 'creditsResolve', mapId: this.mapId, via: 'rop2-freestaff' });
    this.wait = null;
    this.pump();
    return this.snapshot();
  }

  /*
   * G5 — the RoP2 item COMBINE (quick-menu merge success).
   * Native chain: `QuickMenu_MergeKey @0x6f99c` confirm @0x6fadc/@0x6fb40 ->
   * `ItemPop_processItemMerge @0x57f4c` (r1=1 QuickMenu mode): matches the
   * partner type against the candidate table built from the HELD item's mix
   * bytes (`ItemPop_setMergedItem @0x57300`, fed by `QuickMenu_setState
   * @0x6eea4@0x6efa0` from `CSV_getByte(2, heldType, s+2)`), removes BOTH
   * inputs (`Item_removeItem @0x56fd4` @0x5804c/@0x58064), inserts result0
   * then result1 (`Item_insertItem @0x56eb4` @0x5807c/@0x5809c — the -1
   * sentinel rows are skipped per @0x58068/@0x5808c), and in QuickMenu mode
   * @0x580bc-@0x580c8 tail-calls `QuickMenu_MergeDisasmSuc @0x6f6f0` with
   * result1 (falling back to result0 when result1 is the -1 sentinel):
   * `Item_getItemSlotNum @0x571d8` -> `Item_getItem @0x56f04` ->
   * @0x6f728 `Cursor_setItemCursor @0x30280` (tail via `Cursor_changeItem
   * @0x31198 -> GameData_changeUseItem @0x4202c`, `strh type,[_useData]`) —
   * the RESULT type arms the item cursor: type -> [cursor+0x16], slot ->
   * [cursor+0x18], mode byte [cursor+0x12] := 1; BLOCKERS.md showed merged types
   * 29/101/133-136 exist nowhere else. `recipe` is the byte-verified
   * content.json row {id,in0,in1,result0,result1} supplied by the host (the
   * session stays data-free); `slotHeld` is the merge-held (cursor/equipped)
   * slot, `recipe.heldMix` (optional) the held item's 3 s8 mix bytes — when
   * given the recipe row must appear in it, the native candidate-table
   * legality (a row no mix byte lists, e.g. recipe 27/133, is menu-dead).
   * Requires room idle.
   */
  /** @param {any} slotHeld @param {any} slotPartner @param {any} recipe @returns {any} */
  combineSlots(slotHeld, slotPartner, recipe) {
    const { typeHeld, typePartner } = this._combineSlotsValidate(slotHeld, slotPartner, recipe);
    this._combineSlotsCheckRecipe(recipe, typeHeld, typePartner);
    const { results, merged } = this._combineSlotsResults(recipe);
    const slots = this.game.itemSlots;
    // U4 — `Item_removeItem @0x56fd4` x2 (@0x5804c/@0x58064): EACH input is
    // consumed by a TYPE scan (first instance of the held type, then first
    // instance of the partner type), never by slot index. (Value-multisets
    // coincide with slot-exact removal — both drop one of each input type —
    // so all 3043 frozen banks are unchanged; this mirrors WHICH copy the
    // native frees.)
    const kept = [...slots];
    const dropFirstOfType = /** @param {any} t @returns {any} */ (t) => {
      const i = kept.indexOf(t);
      if (i >= 0) kept.splice(i, 1);
    };
    dropFirstOfType(typeHeld);
    dropFirstOfType(typePartner);
    const probe = { itemSlots: kept };
    // Native inserts result0 first (@0x5807c, the [6]-column row) and result1
    // second (@0x5809c, the [12]-column row) — each behind its own != -1
    // guard (@0x57fec result0 flag -> [sp,#4] @0x57ffc, r3 read back @0x58068;
    // result1 flag r7 @0x5808c). The earlier pass read the +6/+12 columns the
    // other way round and reversed the pair; the byte order is fixed here.
    for (const t of results) {
      if (!insertItemRoP2(probe, t & 0xff)) throw new Error('combineSlots: inventory full');
    }
    this.game.itemSlots = probe.itemSlots;
    // Native tail `QuickMenu_MergeDisasmSuc @0x6f6f0 -> Cursor_changeItem
    // @0x31198 -> GameData_changeUseItem @0x4202c`: `strh type,[_useData]`,
    // then the arm guard is `cmn r0,#1` = TYPE !== -1 (NOT !== 0 — item type
    // 0 is arming, the old guard dropped it). Cursor_setItemCursor arms the
    // cursor (slot -> [cursor,#0x18], type -> [cursor,#0x16], mode ->
    // [cursor,#0x12] := 1) and the use-data write lands in useData[0]/[1].
    this._armMergedItemCursor(merged, 'merge');
    this.effects.push({
      type: 'combine', mapId: this.mapId, recipeId: recipe.id,
      consumed: [typeHeld, typePartner], result: merged,
    });
    return this.snapshot();
  }

  /** @param {any} slotHeld @param {any} slotPartner @param {any} recipe @returns {any} */
  _combineSlotsValidate(slotHeld, slotPartner, recipe) {
    this.throwIfBlocked();
    if (this.wait !== null || this.funcQueue.length > 0) {
      throw new Error(`combineSlots: room busy (wait=${this.wait})`);
    }
    if (!Number.isInteger(slotHeld) || !Number.isInteger(slotPartner) || slotHeld === slotPartner) {
      throw new RangeError(`combineSlots: two distinct slots required, got ${slotHeld},${slotPartner}`);
    }
    if (!recipe || !Number.isInteger(recipe.id) || !Number.isInteger(recipe.in0) || !Number.isInteger(recipe.in1)) {
      throw new TypeError('combineSlots: recipe row {id,in0,in1,result0} is required');
    }
    const slots = this.game.itemSlots;
    const typeHeld = slots[slotHeld];
    const typePartner = slots[slotPartner];
    if (!Number.isInteger(typeHeld) || !Number.isInteger(typePartner)) {
      throw new RangeError(`combineSlots: empty slot (${slotHeld}=${String(typeHeld)}, ${slotPartner}=${String(typePartner)})`);
    }
    return { typeHeld, typePartner };
  }

  /** @param {any} recipe @param {any} typeHeld @param {any} typePartner @returns {any} */
  _combineSlotsCheckRecipe(recipe, typeHeld, typePartner) {
    // U1 — HELD-single-sided lookup exactly as the table is read. The native
    // candidate table is built from the HELD item's mix bytes ONLY
    // (`ItemPop_setMergedItem @0x57300` loops 3x `CSV_getByte(2,heldType,i+2)`;
    // partner = `getMixedOtherIdx(row,held)` per spec-content). When the host
    // carries that table (`heldMix`, as boot routeMix / the frozen replays /
    // the hub chain always do) the row must be listed AND the pair must match
    // as a set (either order: both items of a live row list it, e.g. recipe 4
    // held 28 + partner 27). Off-menu facades carry no table (the session
    // stays data-free) and fail closed on ORDER: held === in0 first.
    if (recipe.heldMix !== undefined && recipe.heldMix !== null && !Array.isArray(recipe.heldMix)) {
      throw new TypeError('combineSlots: heldMix must be an array of mix bytes');
    }
    if (Array.isArray(recipe.heldMix)) {
      const pairSet = (typeHeld === recipe.in0 && typePartner === recipe.in1)
        || (typeHeld === recipe.in1 && typePartner === recipe.in0);
      if (!pairSet) {
        throw new Error(`combineSlots: recipe ${recipe.id} expects ${recipe.in0}+${recipe.in1}, got ${typeHeld}+${typePartner}`);
      }
      if (!recipe.heldMix.includes(recipe.id)) {
        throw new Error(`combineSlots: recipe ${recipe.id} is not in the held item's mix bytes (menu-dead)`);
      }
    } else if (!(typeHeld === recipe.in0 && typePartner === recipe.in1)) {
      throw new Error(`combineSlots: recipe ${recipe.id} expects ${recipe.in0}+${recipe.in1}, got ${typeHeld}+${typePartner}`);
    }
  }

  /** @param {any} recipe @returns {any} */
  _combineSlotsResults(recipe) {
    const results = [];
    if (Number.isInteger(recipe.result0) && recipe.result0 >= 0) results.push(recipe.result0);
    if (recipe.result1 !== undefined && recipe.result1 !== null) {
      if (Number.isInteger(recipe.result1) && recipe.result1 >= 0) results.push(recipe.result1);
    }
    // @0x580bc `cmp r7,#0 / moveq r6,r8`: the QUICKMENU arm prefers result1
    // and falls back to result0. The full word chain, re-decoded this pass:
    // `ItemData_getMixedResultIdx @0x56ab4` reads CSV table 3 at COLUMN r1+4
    // and the framing base is +2 (every getter: col = byte+2), so r1=0 ->
    // byte 2 = recipe.result0 and r1=1 -> byte 3 = recipe.result1;
    // setMergedItem stores them at _itemMergeIdx[+6/8/10] and [+12/14/16];
    // processItemMerge @0x57fe0 keeps the [6] column in r8 (first insert
    // @0x5807c, notify @0x58084) and @0x57fe4 the [12] column in r6/sl —
    // r6 is what reaches MergeDisasmSuc unless it is the -1 sentinel.
    const merged = Number.isInteger(recipe.result1) && recipe.result1 >= 0
      ? recipe.result1
      : (Number.isInteger(recipe.result0) && recipe.result0 >= 0 ? recipe.result0 : -1);
    // Raw CSV bytes are u8 (134 = 오렌지 리더기); the inventory stores the
    // s8 byte (insertItemRoP2) while `_useData[0]` keeps the u8 low byte that
    // cond 11 (`useItemEq`) compares.
    for (const t of results) {
      if (t > 255) throw new RangeError(`combineSlots: invalid result type ${String(t)}`);
    }
    return { results, merged };
  }

  /** @param {any} armed @param {any} via @returns {any} */
  _armMergedItemCursor(armed, via) {
    if (armed === -1) return;
    const armedSlot = this.game.itemSlots.findIndex(/** @param {any} t @returns {any} */ (t) => (t & 0xff) === (armed & 0xff));
    this.game.useData = [armed, armedSlot, this.game.useData?.[2] ?? -1];
    // U2: re-home the item-use actor on the hero unless the post-insert
    // bag holds exactly one item (the GameData_changeUseItem count guard).
    if (this.game.itemSlots.length !== 1) {
      this.game.useDataChar = Number.isInteger(this.game.heroChar) ? this.game.heroChar : 0;
    }
    this.setItemCursor(armed, this.game.useDataChar);
    this.effects.push({ type: 'cursorType', mapId: this.mapId, cursorType: 1, via });
  }


  /*
   * G5 — the RoP2 item DISASSEMBLE (quick-menu disassemble success).
   * Native: `QuickMenu_Render @0x70bfc@0x70eac` (held item with `disAsm`
   * row >= 0) -> `ItemPop_processItemDisAsm @0x57e4c` (r0 = DI_4 row, r1 =
   * item type, r2 = 1 QuickMenu mode): `ItemData_getCountDisAsm @0x56b74`
   * counts the row's non-negative outputs (cols 2..4 of CSV table 4,
   * `ItemData_getItemIdxDisAsm @0x56b54`, max 3), removes the parent item
   * (`Item_removeItem @0x56fd4` @0x57e80), inserts every output in k order
   * (`Item_insertItem @0x56eb4` loop @0x57e90-@0x57ebc), and because mode!=0
   * branches @0x57ec4 -> @0x57f34 with r5 = the LAST output:
   * `QuickMenu_MergeDisasmSuc @0x6f6f0` -> @0x6f728 `Cursor_setItemCursor
   * @0x30280` — the disassembled item arms the cursor exactly like the merge
   * tail. This is the ONLY writer for item 11 (손잡이 막대, the scene-2 hub
   * door key): DI_4 row 0 turns item 10 (작은 상자, op31-given by 2/F42/
   * 2/F43) into 11. `row` is the byte-verified content.json disassembly row
   * {id,parentItem,outputs} plus the item's `itemDisAsm` byte supplied by
   * the host (the session stays data-free). Requires room idle.
   */
  /** @param {any} slot @param {any} row @returns {any} */
  disassembleSlot(slot, row) {
    const { type, outputs } = this._disassembleSlotValidate(slot, row);
    const slots = this.game.itemSlots;
    // U4 — the parent is consumed by TYPE scan (`Item_removeItem @0x56fd4`
    // @0x57e80), never by slot index (value-identical; mirrors the native).
    const kept = [...slots];
    const dropAt = kept.indexOf(type);
    if (dropAt >= 0) kept.splice(dropAt, 1);
    const probe = { itemSlots: kept };
    for (const t of outputs) {
      if (!insertItemRoP2(probe, t & 0xff)) throw new Error('disassembleSlot: inventory full');
    }
    this.game.itemSlots = probe.itemSlots;
    const armed = outputs[outputs.length - 1]; // @0x57f34 r5 = last inserted output
    // Same native tail as combineSlots: `QuickMenu_MergeDisasmSuc @0x6f6f0 ->
    // Cursor_changeItem @0x31198 -> GameData_changeUseItem @0x4202c`
    // (`strh type,[_useData]`); the guard is `cmn r0,#1` = ARMED !== -1
    // (NOT !== 0 — a type-0 result arms), the cursor mode byte is the
    // CONSTANT 1 (type -> [cursor,#0x16], slot -> [cursor,#0x18]).
    this._armMergedItemCursor(armed, 'disasm');
    this.effects.push({
      type: 'disassemble', mapId: this.mapId, disasmId: row.id,
      consumed: type, outputs: [...outputs],
    });
    // U9 — the @0x57ec8 notify tail (`ItemMenu_setNotifyItem` +
    // `EventMgr_setEvtPopup` + `SM_PlayEff`): journalled as popup + sound.
    // Passive (no park): the QuickMenu success keeps the facade sequential —
    // sibling suites drive back-to-back disassembles with no dismiss between.
    this.effects.push({ type: 'sound', mapId: this.mapId, a: 0, b: 0 });
    this.effects.push({ type: 'popup', mapId: this.mapId, popupType: 0, itemId: armed });
    return this.snapshot();
  }

  /** @param {any} slot @param {any} row @returns {any} */
  _disassembleSlotValidate(slot, row) {
    this.throwIfBlocked();
    if (this.wait !== null || this.funcQueue.length > 0) {
      throw new Error(`disassembleSlot: room busy (wait=${this.wait})`);
    }
    if (!Number.isInteger(slot) || slot < 0) {
      throw new RangeError(`disassembleSlot: bad slot ${String(slot)}`);
    }
    if (!row || !Number.isInteger(row.id) || row.id < 0 || !Array.isArray(row.outputs)) {
      throw new TypeError('disassembleSlot: disasm row {id,parentItem,outputs} is required');
    }
    const slots = this.game.itemSlots;
    const type = slots[slot];
    if (!Number.isInteger(type)) {
      throw new RangeError(`disassembleSlot: empty slot ${slot}`);
    }
    if (row.parentItem !== undefined && row.parentItem !== null && row.parentItem !== type) {
      throw new Error(`disassembleSlot: row ${row.id} belongs to item ${row.parentItem}, not ${type}`);
    }
    if (row.itemDisAsm !== undefined && row.itemDisAsm !== null && row.itemDisAsm !== row.id) {
      throw new Error(`disassembleSlot: item ${type} disAsm byte is ${row.itemDisAsm}, not row ${row.id}`);
    }
    const outputs = row.outputs
      .filter(/** @param {any} o @returns {any} */ (o) => Number.isInteger(o) && o >= -128 && o <= 255)
      .map(/** @param {any} o @returns {any} */ (o) => o & 0xff); // U3 — result bytes are s8 (`CSV_getByte` ldrsb):
      // catalogue items 133..136 arrive either as u8 or as s8-negatives and
      // are valid outputs; `Item_insertItem @0x56eb4` takes the u8 mask.
    if (outputs.length === 0 || outputs.length > 3) {
      throw new RangeError(`disassembleSlot: row ${row.id} has ${outputs.length} outputs (native counts 1..3)`);
    }
    return { type, outputs };
  }


  /*
   * G2 — pack-aware persistent-profile API. The RoP1 base validates through
   * `profile.js` with the 3-byte default layout and THROWS on RoP2's 4-byte
   * bank; every profile entry point here passes `this.endingLayout`
   * (registry game-2 `endings` = { bankBytes: 4, maxId: 29 }). RoP1's
   * profile.js itself stays byte-identical.
   *
   * Options ride SEPARATELY from the shared profile object: the live vector
   * is `this.rop2Options` (the 8-byte `_iOptionSel` mirror above) and the
   * export carries the SEVEN persisted bytes (`cmp r3,#7 @0x466b0`) plus the
   * 4-byte `_switchEnd` bank — exactly what `encodeOptionSave`
   * (src/game/rop2/saves.js) requires. The shared `exportProfile`
   * validator is deliberately NOT used: its `requireOptions` demands
   * RoP1's 5-option shape.
   */
  exportProfile() {
    const endings = this.profile.endings;
    if (!Array.isArray(endings) || endings.length !== this.endingLayout.bankBytes) {
      throw new RangeError(`RoP2 exportProfile: ${this.endingLayout.bankBytes}-byte ending bank required, got ${Array.isArray(endings) ? endings.length : typeof endings}`);
    }
    for (let i = 0; i < endings.length; i += 1) {
      if (!Number.isInteger(endings[i]) || endings[i] < 0 || endings[i] > 255) {
        throw new RangeError(`RoP2 exportProfile: endings[${i}] must be a u8, got ${String(endings[i])}`);
      }
    }
    const options = this.rop2Options.slice(0, 7);
    if (options.length !== 7) {
      throw new RangeError(`RoP2 exportProfile: SEVEN persisted option bytes required (OptMenu_saveFile @0x466b0 cmp r3,#7), got ${options.length}`);
    }
    for (let i = 0; i < options.length; i += 1) {
      if (!Number.isInteger(options[i]) || options[i] < 0 || options[i] > 255) {
        throw new RangeError(`RoP2 exportProfile: options[${i}] must be a u8, got ${String(options[i])}`);
      }
    }
    return {
      version: PROFILE_VERSION,
      endings: [...endings],
      options,
      smsAgreeCount: (this.profile.didAgreeSmsCnt | 0) & 0xff,
      didAgreeSmsCnt: (this.profile.didAgreeSmsCnt | 0) & 0xff,
    };
  }

  /* Live `_iDidAgreeSmsCnt @0xa33cb` (OptMenu_saveFile byte 11). */
  getRoP2SmsAgreeCount() {
    return this.profile.didAgreeSmsCnt;
  }

  /* NetMenu_KeyPressed state-23 OK @0x6d118-0x6d128 increments the byte
   *  (strb wraps at 255); the following OptMenu_saveFile @0x466ec persists
   *  it at sob byte 11. */
  /** @param {any} value @returns {any} */
  setRoP2SmsAgreeCount(value) {
    if (!Number.isInteger(value) || value < 0 || value > 255) {
      throw new RangeError(`RoP2 setRoP2SmsAgreeCount: u8 required, got ${String(value)}`);
    }
    this.profile.didAgreeSmsCnt = value;
    return value;
  }

  /** Live option RAM read (a copy of the 8-byte `_iOptionSel` mirror). */
  getRoP2Options() {
    return [...this.rop2Options];
  }

  /*
   * Install the full 8-byte option RAM vector (validated through the
   * options.js domain: 8 values, per-row OPTION_MAX @0x8d324 tops).
   * Requires room idle like any other live-state write.
   */
  /** @param {any} values @param {any} [opts] @returns {any} */
  setRoP2Options(values, opts = {}) {
    this.throwIfBlocked();
    const allowBusy = opts?.allowBusy === true;
    if (!allowBusy && (this.wait !== null || this.funcQueue.length > 0)) {
      throw new Error(`setRoP2Options: room busy (wait=${this.wait})`);
    }
    const checked = createRoP2Options(Array.from(values)); // throws on length/domain
    this.rop2Options = Array.from(checked.values);
    return this.snapshot();
  }

  /*
   * Install a persisted profile (the saves-adapter `loadProfile` shape:
   * `{ options[7], endings[4], via }`) onto this session — the CONTINUE
   * half of the save round trip. Options overwrite wholesale
   * (OptMenu_ReadFile @0x468c4 applies bytes 0..6 via OptMenu_setValue;
   * byte 7 is never read, so the RAM-only row keeps standing);
   * out-of-domain option bytes THROW (fail closed, like decodeSob —
   * the caller falls back to OptMenu_setFirst defaults). [round-2 item 7]
   * The ending bank is REPLACED, not merged: OptMenu_ReadFile's
   * `memcpy(_switchEnd, buf+7, 4)` (@0x46928-0x46938) overwrites all four
   * bytes, so a bit set in RAM but absent from the record is cleared.
   * Returns `{ options[7], endingsAdded[], endingsRemoved[] }`.
   */
  /** @param {any} data @returns {any} */
  importRoP2Profile(data) {
    if (data === null || typeof data !== 'object') {
      throw new TypeError('importRoP2Profile: profile object required');
    }
    const { options, endings } = data;
    if (!Array.isArray(options) || options.length !== 7) {
      throw new RangeError(`importRoP2Profile: SEVEN persisted option bytes required (OptMenu_saveFile @0x466b0 cmp r3,#7), got ${Array.isArray(options) ? options.length : typeof options}`);
    }
    if (!Array.isArray(endings) || endings.length !== this.endingLayout.bankBytes) {
      throw new RangeError(`importRoP2Profile: ${this.endingLayout.bankBytes}-byte ending bank required, got ${Array.isArray(endings) ? endings.length : typeof endings}`);
    }
    for (const byte of endings) {
      if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
        throw new RangeError(`importRoP2Profile: endings must hold u8 bytes, got ${String(byte)}`);
      }
    }
    // Validate the 7 persisted rows through the options.js domain (row 7
    // keeps its live RAM value — native never reads it back).
    const next = [...this.rop2Options];
    for (let i = 0; i < 7; i += 1) next[i] = options[i];
    const checked = createRoP2Options(next); // throws on out-of-domain
    this.rop2Options = Array.from(checked.values);
    const before = [...this.profile.endings];
    const endingsAdded = [];
    const endingsRemoved = [];
    for (let id = 0; id < 8 * endings.length; id += 1) {
      const was = (before[id >> 3] >>> (id & 7)) & 1;
      const now = (endings[id >> 3] >>> (id & 7)) & 1;
      if (now && !was) endingsAdded.push(id);
      if (was && !now) endingsRemoved.push(id);
    }
    this.profile.endings = endings.map(/** @param {any} b @returns {any} */ (b) => b & 0xff); // memcpy 4 @0x46938
    if (data.smsAgreeCount !== undefined || data.didAgreeSmsCnt !== undefined) {
      this.profile.didAgreeSmsCnt = ((data.smsAgreeCount ?? data.didAgreeSmsCnt) | 0) & 0xff;
    }
    return { options: this.rop2Options.slice(0, 7), endingsAdded, endingsRemoved };
  }

  /* Host/harness query over the 30 real ending ids (fails closed outside
   *  0..29). The SCRIPT read (cond 3) goes through `GameData_getSwitchEnd
   *  @0x40208`'s raw byte view instead, see evaluateCondition case 3. */
  /** @param {any} id @returns {any} */
  hasEnding(id) {
    return getSwitchEnd(this.profile, id, this.endingLayout) === 1;
  }

  canStartNewCycle() {
    return this.hasEnding(1);
  }

  // ---- G6 fast-QA: pack room checkpoint (the game's own save/load seam) ----

  /* Pack-gated inventory cap (U8): native `Item_findBlankSlot @0x56e40`
   *  rejects index > 0xB (`cmp r0,#0xb @0x56e44`) = 12 slots. The shared 15
   *  (`INVENTORY_MAX_SLOTS`, pack 1's `cmp #0xe @0x4a34c`) never applies to
   *  pack 2 — the base check runs first, this tightens to 12. */
  validateRunBanks() {
    this.core.validateRunBanks();
    if (this.game.itemSlots.length > ROP2_ITEM_SLOT_COUNT) {
      throw new RangeError('RoP2GameSession.deserialize: inventory must hold at most 12 slots (Item_findBlankSlot @0x56e40 cmp r0,#0xb)');
    }
  }

  /*
   * Pack-aware room checkpoint. The base `exportCheckpoint`
   * (GameData_SaveGame fields) validates stable room idle and serializes the
   * RoP1-shaped run state; RoP2 additionally owns the select/situ banks, the
   * raw-s8 inventory, heroChar, the timer2 struct, the title-banner gate and
   * the lock keys. D8 (`.analysis/rop2/save-seam-faithful.md`): the envelope
   * is the PERSISTENT half of the live state ONLY — none of the 32 transient
   * containers in `RUN_SAVE_NOT_PERSISTED` ride anymore (native SaveGame
   * @0x41750 stores none of them; the loader frame + entry chunk rebuild them
   * from the banks on load), and `npcSwitches` crosses as the raw 251-byte
   * `_switchNPC` bank (`memcpy record+0x90,0xfb @0x418b4` geometry), exactly
   * what the device saves. Idle/no-pending rules are the base's (a checkpoint
   * only ever lands on a true room-idle stop — never mid-dialogue/select/
   * transition).
   */
  /** @param {any} [opts] @returns {any} */
  exportCheckpoint(opts = {}) {
    // Native record: remaining ms at +0x1E2 (getTimerLimit = limit - accum)
    // and the two alarm bytes at +0x1FA/+0x1FB — the timer AND its pending
    // alarm survive a quicksave. The base already owns the +0x1E2 analogue
    // (`timerRemainingMs`); the alarm bytes ride in rop2.state.timer2 too.
    const t = this.game.timer2;
    const remaining = t.limitMs > 0 ? Math.max(0, t.limitMs - t.elapsedMs) : 0;
    const base = this.core.exportCheckpoint({ timerRemainingMs: remaining, ...opts });
    return {
      ...base,
      pack: 'roomofprey2',
      rop2: {
        roomId: this.rop2RoomId,
        state: this._exportRunState(),
        profileEndings: [...this.profile.endings],
        // The SEVEN persisted option bytes (OptMenu_saveFile @0x466b0
        // `cmp r3,#7`); row 7 is RAM-only and never carried.
        profileOptions: this.rop2Options.slice(0, 7),
        timer: {
          remainingMs: remaining,
          tickAlarmMinutes: t.tickAlarmMinutes,
          tickAlarmEventId: t.tickAlarmEventId,
        },
      },
    };
  }

  /* A pre-round-2 envelope's per-SCENE `npcSwitches` container folded into
   *  the raw bank at the native row of each scene's room
   *  (getMapSwitchNpc(Map_getMapBackImgIdx) + index, @0x40448 / @0x3afac). */
  /** @param {any} container @returns {any} */
  _npcBankFromLegacyContainer(container) {
    /** @type {any} */ const state = { npcBytes: [] };
    for (const [key, rows] of Object.entries(container ?? {})) {
      const m = mapBackImgIdxOf(this.mapsById.get(Number(key)));
      if (!Number.isInteger(m) || !rows || typeof rows !== 'object') continue;
      const base = mapNpcSwitchSlot(m & 0xff) * NPC_ROWS_PER_MAP;
      for (const [index, motion] of Object.entries(rows)) {
        const idx = Number(index);
        if (Number.isInteger(idx) && idx >= 0 && Number.isInteger(motion)) setSwitchNpcRow(state, base + idx, motion & 3);
      }
    }
    return npcSwitchBank(state);
  }

  /* D8 export half: deep clone of the live state MINUS the transient
   *  containers; `npcBytes` is the live raw `_switchNPC` bank at its full
   *  251-byte width (record +0x90, memcpy 0xfb @0x418b4). */
  _exportRunState() {
    const clone = JSON.parse(JSON.stringify(this.game));
    clone.npcBytes = npcSwitchBank(this.game);
    for (const field of RUN_SAVE_TRANSIENT_FIELDS) delete clone[field];
    return clone;
  }

  /* D7/D8 import half: validate fully BEFORE mutating (a rejecting envelope
   *  leaves the live session untouched), overlay the persistent clone onto a
   *  FRESH `createGameState` skeleton (transient keys inside an older,
   *  pre-D8 envelope are IGNORED — the entry rebuild owns them), install
   *  the raw npc bank (the live store) and re-arm timer2 from the saved
   *  remaining BEFORE `enterMap` — the native `LoadFrame_Process @0x5b77c`
   *  order is `GameData_LoadGame(1) @0x5b798` (banks + `loadTimer @0x425f8`)
   *  FIRST, `GameFrame_loadRes` (entry chunk) second. */
  /** @param {any} saved @returns {any} */
  _importRunState(saved) {
    const cloned = JSON.parse(JSON.stringify(saved));
    if (!Array.isArray(cloned.itemSlots)) {
      throw new TypeError('RoP2 importCheckpoint: state missing inventory');
    }
    if (cloned.itemSlots.length > ROP2_ITEM_SLOT_COUNT) {
      throw new RangeError('RoP2 importCheckpoint: inventory must hold at most 12 slots (Item_findBlankSlot @0x56e40 cmp r0,#0xb)');
    }
    /** @type {any} */ const state = createGameState({ clearCount: cloned.clearCount ?? 0 });
    extendRoP2State(state);
    for (const [key, value] of Object.entries(cloned)) {
      if (RUN_SAVE_TRANSIENT_FIELDS.has(key)) continue; // entry rebuild owns these
      state[key] = value;
    }
    if (Array.isArray(cloned.npcBytes) && cloned.npcBytes.length === NPC_SWITCH_BYTES) {
      state.npcBytes = cloned.npcBytes.map(/** @param {any} b @returns {any} */ (b) => b & 0xff); // memcpy-shaped restore @0x42514
    } else if (cloned.npcSwitches && typeof cloned.npcSwitches === 'object') {
      // Legacy pre-D8 envelope: fold its per-scene container into the bank.
      state.npcBytes = this._npcBankFromLegacyContainer(cloned.npcSwitches);
    } else {
      state.npcBytes = [];
    }
    // [round-2 item 8] a pre-round-2 envelope carries the s8 bag: the live
    // bag holds the native u8 type (Item_insertItem @0x56ee0 `and #0xff`).
    state.itemSlots = state.itemSlots.map(/** @param {any} t @returns {any} */ (t) => (Number.isInteger(t) ? t & 0xff : t));
    return state;
  }

  /** Renderer view: the base snapshot plus the RoP2-owned fields the host
   *  painter/HUD needs and that the RoP1 snapshot block cannot carry — the
   *  chapter timer (native GameFrame struct shape + remaining), the map-title
   *  banner gate, and the select countdown state on the `select` block. */
  snapshot() {
    const snap = this.core.snapshot();
    snap.gameFrameCount = this.gameFrameCount | 0;
    // U7 — native `_useData+3` is a SINGLE actor store. The port splits it:
    // `game.useData[2]` is frozen -1 in all 3043 route banks (never written),
    // while the live actor `useDataChar` is what cond 6 reads. The renderer
    // view presents the unified native byte.
    if (Array.isArray(snap.useData) && snap.useData.length === 3) {
      snap.useData[2] = this.game.useDataChar;
    }
    const t = this.game.timer2;
    snap.timer2 = {
      ...t,
      remainingMs: t.limitMs - t.elapsedMs,
    };
    snap.titleBannerStep = this.game.titleBannerStep;
    snap.gameTimeMs = this.gameTimeMs;
    // F4 renderer view of the camera effect block (op49..62) + the op18
    // map draw-effect latch — session-side interpreter struct, never
    // checkpointed; the room painter (boot.js renderRoom, wiring = F4 record
    // hunk) consumes camFx.{state,covered,reverse,count,progress,step,
    // flashMode,coverSpeed,circleRadius,tone,shakeX,shakeY} for the
    // src/render/rop2/effects.js painters.
    snap.camFx = this._camFxView();
    snap.mapDrawEffect = this.game.mapDrawEffect
      ? { ...this.game.mapDrawEffect }
      : { on: false, kind: 0, param: -1 };
    // The live funcQueue ids (`_eventManager` script-owner view): the host
    // publishes 'idle' ONLY on wait===null AND an empty queue, and admits a
    // world tap to the EventMgr owner when the queue is busy (F1/RP7,
    // sweep-room-play DIFFs 1/2 — EventMgr_tickEvent @0x3fa3c keeps the
    // owner BUSY over the finish frame).
    snap.queue = this.funcQueue.map(/** @param {any} entry @returns {any} */ (entry) => entry?.id ?? null);
    snap.op21HandoffFrame = this.op21HandoffFrame === true;
    snap.selectRetiredThisFrame = this.selectRetiredThisFrame === true;
    snap.pendingMinigame = this.pendingMinigame ? { ...this.pendingMinigame } : null;
    if (snap.select !== null && this.select !== null) {
      snap.select = {
        ...snap.select,
        selectIds: [...(this.select.selectIds ?? [])],
        timerTotalSec: this.select.timerTotalSec ?? 0,
        timerLimitMs: this.select.timerLimitMs ?? -1000,
        timerElapsedMs: this.select.timerElapsedMs ?? 0,
        timerPaused: this.select.timerPaused === true,
        displaySeconds: this.select.displaySeconds ?? -1,
        closePhase: this.select.closePhase ?? 0,
        // the phase this frame DRAWS: the expiry frame is still open (@0x3dc38)
        paintPhase: this.select.timeoutFrame === true ? 0 : (this.select.closePhase ?? 0),
      };
    }
    return snap;
  }

  /*
   * Resume a pack checkpoint IN THIS SESSION (the load side of the QA
   * quicksave; mirrors the base importCheckpoint but keeps the RoP2 class
   * and its extended state). D7 fix (`.analysis/rop2/save-seam-faithful.md`):
   * the saved run state is installed FIRST, then the saved room is RE-ENTERED
   * exactly like the native loader order — `LoadFrame_Process @0x5b77c` runs
   * `GameData_LoadGame(1) @0x5b798` (all banks + `GameFrame_loadTimer
   * @0x425f8`, PAUSED) into RAM BEFORE `GameFrame_loadRes` runs the entry
   * chunk, so the entry chunk and the `setDoorObjectIdx/setNpcObjectIdx`
   * replays (`Map_loadMap @0x61050/@0x61054`) rebuild the transient
   * containers FROM THE RESTORED BANKS, never from stale serialized objects.
   * The settle loop consumes waits through the facade until room idle. A
   * checkpoint can therefore only be taken AND resumed at an idle stop; the
   * tail that continues from it replays identically to the walked prefix it
   * replaces (the QA harness re-asserts the saved bank as its first oracle).
   *
   * OWNERSHIP CONTRACT: the envelope is READ, never taken. `data.rop2.state`
   * is deep-cloned on the way in (in `_importRunState`, which also runs the
   * 12-slot U8 check BEFORE any live mutation), so the caller may reuse or
   * free the parsed envelope afterwards — importing one envelope into two
   * sessions (or a retry-after-gameover from the same in-memory save) never
   * aliases: each session owns an independent copy down to `timer2` and the
   * switch banks.
   */
  /** @param {any} state @param {any} timerLoadMs @returns {any} */
  _clampLoadedRunTimers(state, timerLoadMs) {
    // Approved ROP2-B24 (S18-01 4차): floor negative loaded playtime/rank/timer words to >= 0.
    let loadElapsed = Number.isFinite(timerLoadMs) ? Math.trunc(timerLoadMs) : 0;
    const hasNeg = (Number.isFinite(state.playTimeMs) && state.playTimeMs < 0)
      || (Number.isFinite(state.rankTimeMs) && state.rankTimeMs < 0)
      || loadElapsed < 0;
    if (hasNeg && applyRoP2Patch(this.patchPolicy, 'ROP2-B24', 'GameData_LoadGame:floor-negative-timers', {
      playTimeMs: state.playTimeMs ?? 0,
      rankTimeMs: state.rankTimeMs ?? 0,
      timerLoadMs: loadElapsed,
    })) {
      if (Number.isFinite(state.playTimeMs) && state.playTimeMs < 0) state.playTimeMs = 0;
      if (Number.isFinite(state.rankTimeMs) && state.rankTimeMs < 0) state.rankTimeMs = 0;
      if (loadElapsed < 0) loadElapsed = 0;
    }
    return loadElapsed;
  }

  /** @param {any} data @param {any} [opts] @returns {any} */
  importCheckpoint(data, { timerLoadMs = 0 } = {}) {
    const mapId = this._importCheckpointValidate(data);
    const saved = data.rop2.state;
    const state = this._importRunState(saved);
    this._armLoadedCheckpointTimer(state, data, timerLoadMs);
    this.game = state;
    this.effects = [];
    this.playTimePaused = false; // LoadFrame_Process @0x5b77c -> GameFrame_PlaytimeStart @0x43008 clears G[0x38]
    this._timerExpiryPaint = null; // ME-3: the load frame is not a render frame
    this._roomTimerPaintRemainMs = null;
    this._roomTimerRenderPrechargedMs = 0;
    this._playtimeMidFrameOffsetMs = 0;
    this._selectMidFrameOffsetMs = 0;
    this._selectRenderPrechargedMs = 0;
    this._chapterMidFrameOffsetMs = 0;
    this._playtimePausedByModal = false;
    this.enterMap(mapId);
    this._settleImportedEntry(mapId);
    this._finishImportedCheckpoint(data, mapId);
    return this.snapshot();
  }

  /** @param {any} data @returns {any} */
  _importCheckpointValidate(data) {
    this.throwIfBlocked();
    if (this.wait !== null || this.funcQueue.length > 0) {
      throw new Error(`importCheckpoint: room busy (wait=${this.wait}, queued=${this.funcQueue.length})`);
    }
    if (!data || data.pack !== 'roomofprey2' || !data.rop2 || !data.rop2.state) {
      throw new TypeError('RoP2 importCheckpoint: not a roomofprey2 checkpoint');
    }
    if (data.route !== 0 && data.route !== 1) {
      throw new RangeError(`RoP2 importCheckpoint: route must be 0 or 1, got ${data.route}`);
    }
    const mapId = Number(data.mapId);
    if (!Number.isInteger(mapId) || !this.mapsById.has(mapId)) {
      throw new RangeError(`RoP2 importCheckpoint: unknown map ${data.mapId}`);
    }
    const saved = data.rop2.state;
    if (!Array.isArray(saved.eventBytes) || !Array.isArray(saved.itemSlots)) {
      throw new TypeError('RoP2 importCheckpoint: state missing run banks / inventory');
    }
    return mapId;
  }

  /** @param {any} state @param {any} data @param {any} timerLoadMs @returns {any} */
  _armLoadedCheckpointTimer(state, data, timerLoadMs) {
    // `GameData_LoadGame @0x42640` + `GameFrame_loadTimer @0x431cc` (part of
    // LoadGame, i.e. BEFORE loadRes): the saved REMAINING re-arms the clock as
    // a fresh limit and arrives PAUSED (the first room-idle tick resumes it);
    // 0 leaves it off even when the serialised struct still carried the old
    // countdown. The alarm bytes land from the record (+0x1FA/1FB) as part of
    // that state, but the Map_loadMap that the entry below runs is
    // EventMgr_initValue @0x3e6f0/@0x3e700: it writes 0xFF to both, exactly
    // as it does on every scene change, so only an entry-chunk op29 re-arms
    // them natively (GameData_LoadGame restores, loadRes disarms).
    const installed = state.timer2;
    let savedRemaining = 0;
    if (Number.isInteger(data.rop2?.timer?.remainingMs)) {
      savedRemaining = data.rop2.timer.remainingMs;
    } else if (Number.isInteger(data.timerRemainingMs)) {
      savedRemaining = data.timerRemainingMs;
    } else if (installed.limitMs > 0) {
      savedRemaining = Math.max(0, installed.limitMs - installed.elapsedMs);
    }
    installed.limitMs = 0;
    installed.elapsedMs = 0;
    installed.paused = false;
    installed.loaded = false;
    const clampedLoadMs = this._clampLoadedRunTimers(state, timerLoadMs);
    if (savedRemaining > 0) {
      // S18-V01: GameFrame_loadTimer @0x431cc arms the saved remaining, runs
      // TimerOn's image load and banks `pauseSample - onSample` in TimerPause(1)
      // (@0x43108-0x4311c) before the paused clock reaches the next owner.
      installed.limitMs = savedRemaining;
      installed.elapsedMs = clampedLoadMs;
      installed.paused = true;
      installed.loaded = true;
      state.timer = { minutes: Math.floor(savedRemaining / 60000), running: true };
    } else {
      state.timer = { minutes: 0, running: false };
    }
  }

  /** @param {any} mapId @returns {any} */
  _settleImportedEntry(mapId) {
    let guard = 0;
    // The entry drive below IS the native load frame (LoadFrame_Process
    // @0x5b77c: GameData_LoadGame(1) -> GameFrame_loadRes): the restored
    // _lPlayTime is the saved word and must not accrue across it, so the D5
    // world-clock fold in tick() is suppressed for the settle (it resumes on
    // the first live tick after the load — the same rule as timer2's paused
    // re-arm). Without this the checkpoint cannot be a round-trip fixed point
    // (gen-fast-data / #rop2-qs-save both require export->import->export).
    this.entrySettle = true;
    try {
      for (;;) {
        if (guard++ > 9000) throw new Error(`importCheckpoint: entry did not settle at map ${mapId}`);
        if (this.error) {
          const message = this.error.message;
          this.error = null;
          this.wait = null;
          throw new Error(`importCheckpoint: entry halt: ${message}`);
        }
        if (this.wait === 'dialogue') { this.advanceDialogue(); continue; }
        if (this.wait === 'popup') { this.dismissPopup(); continue; }
        if (this.wait === 'select' || this.wait === 'minigame') {
          throw new Error(`importCheckpoint: entry is interactive (wait=${this.wait})`);
        }
        if (this.wait === 'gameover') throw new Error('importCheckpoint: entry reached a gameover');
        if (this.wait === null && this.funcQueue.length === 0) break;
        this.tick();
      }
    } finally {
      this.entrySettle = false;
    }
  }

  /** @param {any} data @param {any} mapId @returns {any} */
  _finishImportedCheckpoint(data, mapId) {
    // The entry chunk rebuilt the transient containers from the installed
    // banks (changeLoadRes caveat: cursor/useData are loader-owned, armed
    // inside enterMap).
    this.rop2RoomId = data.rop2.roomId ?? this.mapsById.get(mapId)?.roomId ?? mapId;
    this._rop2Text = null;
    this.skipping = false;
    this.effects = [];
    if (Array.isArray(data.rop2.profileEndings) && data.rop2.profileEndings.length === this.profile.endings.length) {
      this.profile.endings = [...data.rop2.profileEndings];
    }
    if (Array.isArray(data.rop2.profileOptions) && data.rop2.profileOptions.length === 7) {
      const next = [...this.rop2Options];
      for (let i = 0; i < 7; i += 1) next[i] = data.rop2.profileOptions[i];
      this.rop2Options = Array.from(createRoP2Options(next).values); // domain-checked (@0x8d324)
    }
    this.effects.push({ type: 'checkpointLoad', mapId, route: data.route, pack: 'roomofprey2' });
  }


  // ---- Pack 2 native wait acknowledgement (dialogue / popup types 0..3) ----

  /** @param {any} isCurrentOwner @returns {any} */
  requestDialogueAdvance(isCurrentOwner) { return this.requestNativeWaitAck('dialogue', isCurrentOwner); }
  /** @param {any} isCurrentOwner @returns {any} */
  requestPopupDismiss(isCurrentOwner) { return this.requestNativeWaitAck('popup', isCurrentOwner); }
  hasPendingNativeWaitAck() { return this.nativeWaitAck != null; }

  /** @param {any} kind @param {any} isCurrentOwner @param {any} [service] @returns {any} */
  requestNativeWaitAck(kind, isCurrentOwner, service = null) {
    this.throwIfBlocked();
    if (typeof isCurrentOwner !== 'function') throw new TypeError('Native wait acknowledgement requires an owner guard');
    if (this.skipping || !isCurrentOwner() || this.nativeWaitAck != null) return false;
    if (!['dialogue', 'popup'].includes(kind) || this.wait !== kind || this.select !== null || (/** @type {any} */ (this))[kind] == null) {
      throw new Error(`Native wait acknowledgement: invalid ${kind} owner (wait=${this.wait})`);
    }
    // EventMgr_isNtPopup accepts unsigned 0..3 in Pack 2 (@0x397bc cmp #3).
    if (kind === 'popup' && ![0, 1, 2, 3].includes(this.popup.type)) {
      throw new Error(`Native wait acknowledgement: unsupported popup type ${this.popup.type}`);
    }
    this.nativeWaitAck = { kind, mapId: this.mapId, owner: (/** @type {any} */ (this))[kind], queueHead: this.funcQueue[0], isCurrentOwner, service };
    (/** @type {any} */ (this))[kind] = null;
    return true;
  }

  cancelNativeWaitAck() {
    const ack = this.nativeWaitAck;
    this.nativeWaitAck = null;
    if (ack?.kind === 'popup' && this.mapId === ack.mapId && this.wait === 'popup'
      && this.popup === null && this.funcQueue[0] === ack.queueHead) this.popup = ack.owner;
    if (ack?.kind === 'dialogue' && this.mapId === ack.mapId && this.wait === 'dialogue'
      && this.dialogue === null && this.funcQueue[0] === ack.queueHead) this.dialogue = ack.owner;
  }

  consumeNativeWaitAck() {
    const ack = this.nativeWaitAck;
    if (ack == null) return false;
    if (!this.nativeWaitAckIsCurrent()) { this.cancelNativeWaitAck(); return false; }
    this.nativeWaitAck = null;
    if (ack.kind === 'dialogue') this.dialogue = null;
    this.wait = null;
    this.pump();
    return true;
  }

  nativeWaitAckIsCurrent() {
    const ack = this.nativeWaitAck;
    return ack != null && this.mapId === ack.mapId && this.wait === ack.kind
      && this.funcQueue[0] === ack.queueHead && this.select === null
      && (ack.kind === 'dialogue' ? (this.dialogue === ack.owner || this.dialogue === null) : this.popup === null)
      && ack.isCurrentOwner();
  }

  // ---- core composition delegates (src/platform/event-vm/vm-core.js) ----

  get busy() { return this.core.isBusy(); }
  getProfile() { return this.core.getProfile(); }
  /** @param {any} mapId @returns {any} */
  loadMap(mapId) { return this.core.loadMap(mapId); }
  /** @param {any} opts @returns {any} */
  startNewGame(opts) { return this.core.startNewGame(opts); }
  /** @param {any} flag @returns {any} */
  setSkipEvent(flag) { return this.core.setSkipEvent(flag); }
  isSkipping() { return this.core.isSkipping(); }
  didRender() { return this.core.didRender(); }
  advanceFrame() { return this.didRender(); }
  /** @param {any} expectedId @returns {any} */
  finishSelectResume(expectedId) { return this.core.finishSelectResume(expectedId); }
  /** @param {any} kind @returns {any} */
  returnToMenu(kind) { return this.core.returnToMenu(kind); }
  notifyStatusChanged() { return this.core.notifyStatusChanged(); }
  /** @param {any} index @returns {any} */
  setUseCursorIndex(index) { return this.core.setUseCursorIndex(index); }
  clearUseData() { return this.core.clearUseData(); }
  /** @param {any} charId @returns {any} */
  selectUseChar(charId) { return this.core.selectUseChar(charId); }
  drainEffects() { return this.core.drainEffects(); }
  serialize() { return this.core.serialize(); }
  /** @param {any} data @returns {any} */
  validateWaitPayload(data) { return this.core.validateWaitPayload(data); }
  /** @param {any} map @param {any} mapId @returns {any} */
  initCamera(map, mapId) { return this.core.initCamera(map, mapId); }
  /** @param {any} nodes @param {any} queue @param {any} chunkId @returns {any} */
  evalList(nodes, queue, chunkId) { return this.core.evalList(nodes, queue, chunkId); }
  /** @param {any} eventId @returns {any} */
  eventWouldFire(eventId) { return this.core.eventWouldFire(eventId); }
  /** @param {any} index @param {any} diag @returns {any} */
  doorSlot(index, diag) { return this.core.doorSlot(index, diag); }
  /** @param {any} [startEvent] @param {any} [idleDrain] @returns {any} */
  pump(startEvent, idleDrain) { return this.core.pump(startEvent, idleDrain); }
  releaseFinishedSprite() { return this.core.releaseFinishedSprite(); }
  /** @param {any} force @returns {any} */
  moveCenter(force) { return this.core.moveCenter(force); }
  /** @param {any} textId @param {any} diag @returns {any} */
  mapString(textId, diag) { return this.core.mapString(textId, diag); }
  /** @param {any} info @returns {any} */
  halt(info) { return this.core.halt(info); }
  throwIfBlocked() { return this.core.throwIfBlocked(); }

}

/** Width cross-check between the route table and the opcode geometry. */
/** @param {any} widths @returns {any} */
export function assertRouteWidths(widths) {
  if (widths.length !== ROP2_FUNCTION_ROUTES.length) {
    throw new RangeError(`rop2 route table: ${widths.length} widths vs ${ROP2_FUNCTION_ROUTES.length} routes`);
  }
  return true;
}

export { ROP2_GEOMETRY };
