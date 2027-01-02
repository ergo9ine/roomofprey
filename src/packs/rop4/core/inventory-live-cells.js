// @ts-check
/**
 * The live cells of the Inventory frame's seam (src/game/rop4/invseam4.js `createInvSeam`) over a running pack-4 game (the VM's `game`
 * object, read at call time through `getGame`): the bag is the VM's compact `itemSlots` (the native RemoveItem compacts it), the use item /
 * use char / hero are `useData[0]` / `contextByte` / `heroChar`, and the Cursor's type / item / slot are `cursorType` / `cursorItem4` /
 * `cursorSlot4`; the foot arrow ([Cursor+0x1c], type 2) and the draw gate ([Cursor+0x24]) live in the world cursor block (`getBlock`, the
 * `Cursor` struct bytes of src/game/rop4/cursormove4.js).  Used by the page (src/app.js) and by the replay of the corridor tests.
 */
import { itemSlotsBag } from './item-bag.js';
import { CUR4 } from './cursor-move.js';

/**
 * @param {any} getGame
 * @param {any} getBlock
 * @returns {any}
 */
export function createLiveInvCells(getGame, getBlock = () => null) {
  const g = () => getGame() ?? null;
  const blk = () => getBlock() ?? null;
  const footType = () => { const b = blk(); return b !== null && ((b[CUR4.type] << 24) >> 24) === 2; };
  const bag = {
    /**
     * @param {any} i
     * @returns {any}
     */
    get: (i) => { const game = g(); return game ? itemSlotsBag(game).get(i) : -1; },
    /**
     * @param {any} i
     * @param {any} v
     * @returns {any}
     */
    set: (i, v) => { const game = g(); if (game) itemSlotsBag(game).set(i, v); },
  };
  const cursorCells = {
    get type() { return footType() ? 2 : ((g()?.cursorType ?? 0) & 0xff); },
    /**
     * @param {any} v
     * @returns {any}
     */
    set type(v) {
      const game = g();
      if (game) game.cursorType = v & 0xff;
      if (footType()) blk()[CUR4.type] = v & 0xff; // the one native cell [Cursor+0x14]
    },
    get item() { const game = g(); return Number.isInteger(game?.cursorItem4) ? game.cursorItem4 : (game?.useData?.[0] ?? -1); },
    /**
     * @param {any} v
     * @returns {any}
     */
    set item(v) { const game = g(); if (game) game.cursorItem4 = v; },
    get slot() { return g()?.cursorSlot4 ?? 0; },
    /**
     * @param {any} v
     * @returns {any}
     */
    set slot(v) { const game = g(); if (game) game.cursorSlot4 = v; },
    get show() { const b = blk(); return b === null || b[CUR4.draw] !== 0 ? 1 : 0; },
    /**
     * @param {any} v
     * @returns {any}
     */
    set show(v) { const b = blk(); if (b !== null) b[CUR4.draw] = v ? 1 : 0; },
    get footPrev() { const b = blk(); return b === null ? 0x64 : b[CUR4.footPrev]; },
    /**
     * @param {any} v
     * @returns {any}
     */
    set footPrev(v) { const b = blk(); if (b !== null) b[CUR4.footPrev] = v & 0xff; },
  };
  const gdCells = {
    get useItem() { return g()?.useData?.[0] ?? -1; },
    /**
     * @param {any} v
     * @returns {any}
     */
    set useItem(v) { const game = g(); if (game) { if (!Array.isArray(game.useData)) game.useData = [-1, -1, -1]; game.useData[0] = v; } },
    get useChar() { const game = g(); return game ? (game.contextByte ?? game.heroChar ?? 0) : 0; },
    /**
     * @param {any} v
     * @returns {any}
     */
    set useChar(v) { const game = g(); if (game) game.contextByte = v; },
    get hero() { return g()?.heroChar ?? 0; },
    /**
     * @param {any} _v
     * @returns {any}
     */
    set hero(_v) { /* GameData [+0] is the VM's heroChar: SetHeroChar is not an Inventory call */ },
    get b54() { return -1; },
    /**
     * @param {any} _v
     * @returns {any}
     */
    set b54(_v) { /* [gd+0x1854]: not read by any port cell */ },
  };
  return { bag, cursorCells, gdCells };
}
