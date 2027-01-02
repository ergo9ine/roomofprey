// @ts-check
/**
 * Shared persistent game state for the generic VM (GameSession).
 *
 * Pure browser-safe module: no DOM, Audio, Buffer, process, or fs. All
 * containers are plain arrays/objects of numbers; every accessor validates
 * its inputs and throws TypeError/RangeError on malformed use instead of
 * reproducing native out-of-bounds memory access.
 *
 * Native packing (see .analysis/opencode/full-vm-conditions.md):
 * - Event, under and minimap banks are 1-bit LSB-first:
 *   byte[id>>3] >>> (id&7) & 1. Setters set iff value === 1 else clear.
 * - Char-info, quest and keyword banks are 2-bit MSB-first:
 *   byte[id>>2] >>> (6-2*(id&3)) & 3.
 * - `_useData` is three signed bytes [selectedItemType, inventorySlot,
 *   selectedCharacter]; initUseData sets all three to -1 (native 0xff).
 * - `_cntClear` is a signed byte; condition 7 compares it signed.
 *
 *  Implementation is split under `./state/`; this facade re-exports the
 *  original public names unchanged.
 */
export { INVENTORY_MAX_SLOTS, STATE_VERSION, createGameState } from './state/shared.js';
export { condDefaultSw, condUnderSw, edgeEventFor, getSwitchChar, getSwitchEvent, getSwitchKeyword, getSwitchMiniMap, getSwitchQuest, getSwitchUnder, setEdgeMap, setSwitchChar, setSwitchEvent, setSwitchKeyword, setSwitchMiniMap, setSwitchQuest, setSwitchUnder } from './state/switches.js';
export { changeNextUseItem, haveItem, initOtherUser, initUseData, insertItem, readNpcSwitch, removeItemAll, removeItemAt, setUseChar, setUseItemSlot, writeNpcSwitch } from './state/items.js';
export { restoreState, snapshotState } from './state/clone.js';
