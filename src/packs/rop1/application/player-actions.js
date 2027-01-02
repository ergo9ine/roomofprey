// @ts-check
/**
 * Typed player-action facade over GameSession.
 *
 * The generic VM (src/game/vm.js) owns script execution and persistent
 * state; this module owns NOTHING but validated player-menu operations:
 * hit testing, inventory inspect/use/combine/disassemble, explicit item
 * 전달 (transferItemTo + useTransferredItemOn), item-cursor cycle/reset,
 * acquisition dismissal, choice response, edge probing, native
 * deadzone-follow player movement, character selection, and unlocked
 * character/keyword views. All state mutation goes through
 * public core APIs (`src/packs/rop1/application/vm.js`, `src/platform/classic/state.js`) — never a
 * second inventory representation or direct bank writes.
 *
 * Native rules applied here (see .analysis/opencode/*-contract.md):
 * - Inspect/confirm dispatches trigger type 1 with the object's event id
 *   (OnEventMsgOkKey 0x394e8); edges dispatch trigger 255 with the
 *   edge-mapped event id; only room-idle sessions accept dispatch.
 * - Inventory is the native compact store (15 slots, no holes); selected
 *   item TYPE (useData[0]) and inventory SLOT (useData[1]) stay distinct.
 *   Item-use requires cursor type 1 (condition 14). Removal never
 *   adjusts useData (opcodes 12/13 reset it explicitly).
 * - Combinations resolve through the ORIGINALLY SELECTED item's RDI0
 *   mixCode -> recipe ids (negative: 0 recipes; 0..99: 1; >99: 2 via
 *   floor(code/10) and code%10); reciprocal membership is NOT required
 *   (recipe 7: 55 selected + 52 produces 56). Removal shifts toward the
 *   front via the shared helper; disassembly reads RDI3 slots 0..2 with
 *   the signed -1 sentinel. The fourth RDI2 byte is preserved and never
 *   treated as a prerequisite.
 * - Scene layout (render + hit test) shares one resolver: kind5 sprite
 *   positions/visibility/current motion, kind4 door geometry, kind6 zone
 *   rects; out-of-range kind/index entries are skipped, never
 *   reinterpreted across kinds.
 * - Acquisitions dismiss the matching popup type (0 item / 1 character /
 *   2 keyword) and surface exact catalog text; never invented labels.
 * - Characters/keywords views surface only native unlocked states
 *   (char value 1, keyword value 2); anything else stays hidden.
 *
 * Browser-safe: no DOM, Audio, Buffer, process, or fs.
 */

export { INVENTORY_CAPACITY, SPRITE_HIT_RADIUS, POPUP_ITEM, POPUP_CHAR, POPUP_KEYWORD, isRoomIdle, nativeCursorRawKey, ROOM_EDGE_BAND, ROOM_EDGE_PRIORITY, eligibleRoomEdge } from './player-actions/shared.js';
export { NativeCursorInput } from './player-actions/native-cursor-input.js';
export { resolveSceneLayout, hitTest, mapSpriteName, spriteCollisionRect } from './player-actions/scene-layout.js';
export { checkNativeCursorContact } from './player-actions/native-contact.js';
export { inspectAt, listInventory, inspectItem, pickUseSlot, useItemOn, clearMenuTuple, savePopupArmedTuple, restorePopupArmedTuple, discardPopupArmedTuple, armCombineSlot, openTransferSlot, transferItemTo, useTransferredItemOn, cycleUseItem, resetUseActor, movePlayerCursor, clearUse, selectUseCharacter } from './player-actions/inventory.js';
export { tryRoomEdge, recipeCountForMixCode, recipeIdForMixCode, recipesForItem, findRecipe, combinableWith, combineItems, disassemblyFor, disassembleItem, dismissAcquisition, choiceOptions, answerChoice, unlockedCharacters, characterFileEntries, unlockedKeywords, markKeywordRead } from './player-actions/recipes.js';
