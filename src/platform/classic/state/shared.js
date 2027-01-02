// @ts-check
/** Game-state constants and factory (leaf). */

export const STATE_VERSION = 1;

/**
 * Native inventory capacity (Item slots, 0xff-terminated save array).
 * Removal compacts toward the front; there are no stable holes.
 */
export const INVENTORY_MAX_SLOTS = 15;

/**
 * Fresh persistent state; transient script/queue state lives in vm.js.
 * @param {any} [opts]
 */
export function createGameState(opts = {}) {
  const { clearCount = 0 } = opts;
  if (!Number.isInteger(clearCount)) {
    throw new TypeError('createGameState: clearCount must be an integer');
  }
  return {
    version: STATE_VERSION,
    clearCount,
    triggerType: 255,
    eventBytes: [],
    underBytes: [],
    charBytes: [],
    questBytes: [],
    keywordBytes: [],
    minimapBytes: [],
    /** Compact inventory item-type slots (dense, never holes). */
    itemSlots: [],
    /** [selectedItemType, inventorySlot, selectedCharacter], -1 = none. */
    useData: [-1, -1, -1],
    cursorType: 0,
    cursorVisible: true,
    cursorDefSpd: 5,
    cursorFastSpd: 9,
    useCursorIdx: -1,
    /** Map-space cursor position. */
    cursor: { x: 0, y: 0 },
    /** Edge slot -> event id mapping (condition 0); -1 = unmapped. */
    edgeMap: [-1, -1, -1, -1],
    /** Doors of the current map (rebuilt on map load). */
    doors: [],
    /** Event zones of the current map (rebuilt on map load). */
    zones: [],
    /** "kind:index" -> { x, y } world-coordinate overrides (opcode 31). */
    objPos: Object.create(null),
    /** "kind:index" -> boolean visibility (opcode 33). */
    objShow: Object.create(null),
    /** Sprite index -> motion (opcode 30). */
    spriteMotions: Object.create(null),
    /** mapId -> { spriteIndex: motion } NPC persistence (opcode 30). */
    npcSwitches: Object.create(null),
    /** Selected BGM byte; 255 = stopped/disabled (condition 1). */
    selectedBgm: 255,
    bgmId: null,
    bgmEnabled: 1,
    /** { minutes, running } in game minutes; countdown is host-owned. */
    timer: { minutes: 0, running: false },
    /** Signed map-title frame counter; null when no title is showing. */
    titleCounter: null,
    flashlight: false,
    mapInverted: false,
    /** Cumulative opcode-27 inversion ops since the current background
     *  loaded (native framebuffer mutation count; exact replay ops). */
    bgInvertCount: 0,
    /** Raw background image id override (condition 4 / opcode 26). */
    bgImageId: null,
    /** Focus object { kind, index } or null (opcodes 0/4). */
    focus: null,
    /** Focus move request { direct, x, y } or null (opcode 3). */
    focusMove: null,
    /** Map blind { mode, type } or null (opcode 41). */
    blind: null,
    /** Map cover { inward, type, speed } or null (opcode 45). */
    cover: null,
    /** Persistent "screen stays covered" flag (native camera+0x4c): set by a
     *  skipped CoverOut/BlindOut, cleared by any CoverIn/BlindIn; survives
     *  map loads (drawMap 0x4f7a8 returns early while set). */
    covered: false,
    /** Map flash { param } or null (opcode 48). */
    flash: null,
    /** Screen shake { count, callsLeft, seed } or null (opcode 49). */
    shake: null,
    /** Colored alpha { direction, r, g, b, tail, alpha, dx } (opcode 44). */
    screenAlpha: null,
    /** Status-change latch for condition-chunk-1 recheck; never auto-set. */
    statusChanged: false,
  };
}

// ---- validation ----
