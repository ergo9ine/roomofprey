// @ts-check
/**
 * The cells of the native objects the in-game Inventory frame (src/ui/rop4/frames/inventory.js) reaches besides the Item bag
 * (src/game/rop4/itemobj4.js): the `Cursor` item cells and the `GameData` use cells.  Ported from `Cursor::ChangeItem 0x5f4d8`,
 * `Cursor::SetItemCursor 0x5f0e4`, `Cursor::InitItemCursor 0x5f514`, `Cursor::ChangeHandCursor 0x5e348`,
 * `GameData::ChangeUseItem 0x93790`, `GameData::InitUseData 0x9371c`, `GameData::SetUseChar 0x90234`,
 * `GameData::GetCurUserIsHero 0x90214` and replayed under Unicorn (tools/rop-audit/rop4-inventory-cpu.py).
 *
 * Cursor cells: [+0x14] type (0 hand, 1 item, 2 foot arrow), [+0x18] s16 the item it holds, [+0x1a] s16 the bag slot, [+0x1c] the type the
 * foot arrow came from (0x64 none), [+0x24] the draw gate.  GameData cells: [gd+0] hero char, [+0x1852] s16 use item, [+0x1854] s8, [+0x1855] s8 use char.
 *
 * `createInvSeam` builds the `host.inv` object of the frame from live cells (`cursor`, `gd` plain objects the page backs with the VM state)
 * and the Item / EvtPopup objects; every native call the oracle logs (TimerPause, CursorSetShow, ...) is recorded through `log`.
 */

import { Item4, EvtPopup4, arrayBag } from './item-bag.js';

/**
 * @param {any} v
 * @returns {any}
 */
const s16 = (v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);
/**
 * @param {any} v
 * @returns {any}
 */
const s8 = (v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);

export class Cursor4 {
  /** @param {any} o  cells = { type, item, slot, show, footPrev } (live: the page's cursor block) */
  constructor({ cells, item, gd, log = () => {} }) {
    this.c = cells;
    this.itemObj = item;
    this.gd = gd;
    this.log = log;
  }

  getCursorType() { return s8(this.c.type); } // 0x5e5a8
  getCursorItemIdx() { return s16(this.c.item); } // 0x5e680
  getCursorSlot() { return s16(this.c.slot); } // 0x5e688
  /**
   * @param {any} b
   * @returns {any}
   */
  setShow(b) { this.log('CursorSetShow', s8(b ? 1 : 0)); this.c.show = b ? 1 : 0; } // 0x5e3fc

  /** Cursor::ChangeHandCursor 0x5e348: no item, the hand (SetCursorMot(0, 0, 0) stores the type). */
  changeHandCursor() {
    this.log('ChangeHandCursor');
    this.c.item = -1;
    this.c.type = 0;
  }

  /** Cursor::SetItemCursor(item, slot) 0x5f0e4. */
  /**
   * @param {any} item
   * @param {any} slot
   * @returns {any}
   */
  setItemCursor(item, slot) {
    const c = this.c;
    c.item = s16(item);
    if (this.itemObj().getCountAll() > 0 && s16(item) !== -1) { // `lsl r0,#24 ; cmp r0,#0 ; ble` / `cmn r5,#1`
      c.slot = s16(slot);
      c.type = 1;
      return;
    }
    if (s8(c.type) === 1) c.type = 0; // 0x5f164
    else if (s8(c.type) === 2 && (c.footPrev & 0xff) === 1) c.footPrev = 0; // 0x5f158
  }

  /** Cursor::ChangeItem(item, slot) 0x5f4d8: nothing for -1; GameData::ChangeUseItem then the item type. */
  /**
   * @param {any} item
   * @param {any} slot
   * @returns {any}
   */
  changeItem(item, slot) {
    this.log('CursorChangeItem', s16(item), s16(slot));
    if (s16(item) === -1) return;
    this.gd.changeUseItem(s16(item), s16(slot));
    this.c.type = 1;
  }

  /** Cursor::InitItemCursor 0x5f514: the hand again when the bag lost the item the cursor holds. */
  initItemCursor() {
    if (this.itemObj().haveItem(s16(this.c.item))) return;
    this.changeHandCursor();
  }
}

export class GameUse {
  /** @param {any} o  cells = { hero, useItem, b54, useChar } */
  constructor({ cells, item, cursor, log = () => {} }) {
    this.c = cells;
    this.itemObj = item;
    this.cursorObj = cursor;
    this.log = log;
  }

  /** GameData::GetCurUserIsHero 0x90214. */
  isHero() { return s8(this.c.useChar) === s8(this.c.hero) ? 1 : 0; }

  /** GameData::SetUseChar(c) 0x90234. */
  /**
   * @param {any} c
   * @returns {any}
   */
  setUseChar(c) { this.log('SetUseChar', s8(c)); this.c.useChar = s8(c); }

  /** GameData::InitUseData 0x9371c. */
  initUseData() {
    this.log('InitUseData');
    if (s16(this.c.useItem) >= 0) this.cursorObj().setItemCursor(-1, -1);
    this.c.b54 = -1;
    this.c.useChar = s8(this.c.hero);
    this.c.useItem = -1;
  }

  /** GameData::ChangeUseItem(item, slot) 0x93790. */
  /**
   * @param {any} item
   * @param {any} slot
   * @returns {any}
   */
  changeUseItem(item, slot) {
    const count = this.itemObj().getCountAll();
    this.c.useItem = s16(item);
    if (count !== 1) this.c.useChar = s8(this.c.hero);
    if (s16(item) < 0) this.initUseData();
    this.cursorObj().setItemCursor(item, slot);
  }
}

/**
 * The `host.inv` seam of the Inventory frame.
 * @param {any} o
 * CSV tables (itemobj4.js)
 * the bag cells ({get, set}; default a fresh array of 16 free cells)
 * live Cursor cells; live GameData use cells
 * { x, y, w, h } (Camera +0xa / +0xc / +0xe / +0x10)
 * EventMgr +0x7c5
 * logs the native calls (name, ...args)
 *
 * page effects: timerPause(b), insTimerPause(b), pausePlayTime(b), checkEventValue(trigger, ev) -> 0 / 1, playGameBgMusic() -> bgm id or -1, stopSound()
 */
export function createInvSeam({ tables, bag = arrayBag(), cursorCells, gdCells, camera, skipping = () => false, log = () => {}, playSound, hooks = {} }) {
  /** @type {any} */
  const seam = { cg: { e: 0 }, log };
  seam.evt = new EvtPopup4({ camera, skipping, log });
  seam.gd = new GameUse({ cells: gdCells, item: () => seam.item, cursor: () => seam.cursor, log });
  seam.cursor = new Cursor4({ cells: cursorCells, item: () => seam.item, gd: seam.gd, log });
  seam.item = new Item4({ bag, tables, ctx: { inv: () => seam.frame, evt: seam.evt, cursor: seam.cursor, playSound } });
  seam.frame = null; // [_cGVar+0xc4]: the live Inventory frame (set by its Init)
  seam.timerPause = (/** @type {any} */ b) => { log('TimerPause', b ? 1 : 0); hooks.timerPause?.(b); };
  seam.insTimerPause = (/** @type {any} */ b) => { log('InsTimerPause', b ? 1 : 0); hooks.insTimerPause?.(b); };
  seam.pausePlayTime = (/** @type {any} */ b) => { log('PausePlayTime', b ? 1 : 0); hooks.pausePlayTime?.(b); };
  seam.checkEventValue = (/** @type {any} */ trigger, /** @type {any} */ ev) => { log('CheckEventValue', trigger, ev); return hooks.checkEventValue ? (hooks.checkEventValue(trigger, ev) ? 1 : 0) : 0; };
  seam.playGameBgMusic = () => (hooks.playGameBgMusic ? hooks.playGameBgMusic() : -1);
  seam.stopSound = () => hooks.stopSound?.();
  seam.view = () => hooks.view?.() ?? { y: 0, w: 360 }; // GameFrame [+0x80] / [+0x8c] (InitValue 0x968c8: 0, screen width - 0x28)
  return seam;
}
