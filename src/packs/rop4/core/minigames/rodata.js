// @ts-check
/**
 * Pack-4 minigame rodata, dumped from libroomofprey4.arm32 (the `.rodata` block at 0xe6c74 every minigame routine
 * addresses through one pc-relative base; `tools/rop-audit/rop4-minigame-cpu.py --rodata` re-dumps and asserts it).
 */
/** The 0x100 bytes at 0xe6c74 (every minigame routine addresses them through one base). */
const BYTES = Object.freeze([162, 225, 32, 0, 149, 212, 19, 0, 8, 3, 6, 3, 9, 8, 5, 6, 2, 3, 1, 5, 2, 0, 5, 1, 6, 3, 4, 7, 8, 0, 2, 5, 1, 6, 3, 4, 7, 8, 1, 3, 6, 5, 7, 2, 4, 8, 0, 4, 3, 0, 7, 1, 5, 8, 2, 6, 2, 4, 3, 1, 6, 8, 0, 7, 5, 5, 4, 2, 1, 8, 3, 7, 6, 0, 1, 6, 2, 7, 4, 3, 5, 8, 0, 2, 3, 6, 1, 0, 8, 4, 5, 7, 0, 3, 5, 1, 4, 6, 7, 2, 8, 1, 6, 2, 5, 7, 3, 4, 8, 0, 0, 0, 214, 216, 220, 0, 7, 8, 23, 0, 187, 237, 30, 0, 235, 8, 38, 67, 225, 13, 61, 220, 12, 60, 221, 13, 60, 0, 0, 0, 236, 236, 236, 25, 25, 25, 71, 70, 70, 0, 0, 0, 206, 253, 48, 207, 255, 47, 207, 254, 47, 0, 0, 0, 224, 224, 224, 13, 13, 13, 58, 58, 58, 0, 0, 0, 0, 0, 0, 0, 56, 51, 54, 51, 0, 0, 0, 0, 57, 56, 53, 54, 0, 0, 0, 0, 50, 51, 49, 53, 0, 0, 0, 0, 32, 83, 84, 65, 71, 69, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 67, 50, 48, 48, 51, 49, 55, 51, 0, 0, 0, 0, 0, 0, 0, 0, 67, 50, 48, 48, 51, 49, 55, 50, 0, 0, 0, 0, 0, 0, 0, 0, 67, 50, 48, 48]);

/** Signed byte at `addr` of the 0xe6c74 block (an out-of-block read is the native out-of-table read: 0 here). */
/**
 * @param {any} addr
 * @returns {any}
 */
export const rodS8 = (addr) => { const v = BYTES[addr - 0xe6c74]; return v === undefined ? 0 : (v << 24) >> 24; };

export const ROD = Object.freeze({
  /** 0xe6c74 / 0xe6c78: BlockPuzzleRender x offsets (by board column a) / y offsets (by row b). */
  blockX: Object.freeze([-94, -31, 32]),
  blockY: Object.freeze([-107, -44, 19]),
  /** 0xe6c7c: MicroScope pattern bytes, 4 per variant (MicroScopeInitialize 0xae06c copies 4 bytes at +0x2ed). */
  microPatterns: Object.freeze([Object.freeze([8, 3, 6, 3]), Object.freeze([9, 8, 5, 6]), Object.freeze([2, 3, 1, 5])]),
  /** 0xe6c88: 10 start boards of 9 cells (BlockPuzzleInitialize 0xaea2c). */
  blockBoards: Object.freeze([2, 0, 5, 1, 6, 3, 4, 7, 8, 0, 2, 5, 1, 6, 3, 4, 7, 8, 1, 3, 6, 5, 7, 2, 4, 8, 0, 4, 3, 0, 7, 1, 5, 8, 2, 6, 2, 4, 3, 1, 6, 8, 0, 7, 5, 5, 4, 2, 1, 8, 3, 7, 6, 0, 1, 6, 2, 7, 4, 3, 5, 8, 0, 2, 3, 6, 1, 0, 8, 4, 5, 7, 0, 3, 5, 1, 4, 6, 7, 2, 8, 1, 6, 2, 5, 7, 3, 4, 8, 0]),
  /** 0xe6ce4 / 0xe6ce8: DoorBlockRender window-shape x / y offsets by window type. */
  doorX: Object.freeze([-42, -40, -36]),
  doorY: Object.freeze([7, 8, 23]),
  /** 0xe6cec / 0xe6cf0: KeyPadRender key-highlight x offsets by column / y offsets by row. */
  keypadX: Object.freeze([-69, -19, 30]),
  keypadY: Object.freeze([-21, 8, 38, 67]),
  /** 0xe6d28 / 0xe6d30 / 0xe6d38: the KeyPad switch answers (idx 9; 800 / 801 / 802). */
  keypadAnswers: Object.freeze(['8363', '9856', '2315']),
});
