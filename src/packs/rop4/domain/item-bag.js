// @ts-check
/**
 * Pack-4 `Item` object (`_cGVar +0xb8`, class `Item` 0xa3aac-0xa45a4) and the `EvtPopup` item-get notice (`_cGVar +0x8c`,
 * 0x7e904-0x7ec40): the bag the in-game Inventory frame (src/ui/rop4/frames/inventory.js) works on.  Ported routine by routine and
 * replayed against the shipped ones under Unicorn (tools/rop-audit/rop4-inventory-cpu.py -> tests/fixtures/rop4-parity-inventory/,
 * tests/rop4-parity-inventory.test.js).
 *
 * Item cells: temp words at +0 .. +0x1e (InitTemp 0xa3aac: +0 .. +6 zero, +8 .. +0x1e = -1): +0 s16 the picked slot, +2 s16 the number
 * of merge partners (0xffff = none), +4 s16 the picked item's disassemble row (row byte +4), +8 .. +0xe the four partner ids,
 * +0x10 .. +0x16 the four first results, +0x18 .. +0x1e the four second results; +0x28 s8 (-1, never written), +0x2a s16 the parked second
 * merge result (-1), +0x2c s8 the notices still to show after the one on screen, +0x2e the 16 s16 slots (-1 = free).
 *
 * CSV tables ([_cGVar +0xa8] = CSVData: +0x24 item rows of 16 bytes (bytes 0..3 merge recipe indices, +4 disassemble row, +8 / +0xc name /
 * description char*), +0x28 merge rows of 8 bytes (in0 / in1 / result0 / result1 s16), +0x2c disassemble rows of 6 bytes (3 s16)) come
 * through `tables`: { itemRow(id) -> { mix:[4], type, name:Uint8Array, desc:Uint8Array }, mergeRow(i) -> [a, b, r0, r1], disRow(i) -> [x, y, z] }.
 *
 * The bag storage is `bag` = { get(i), set(i, v) } over the 16 cells: a plain Int16Array wrapper for tests, a view over the VM's compact
 * `game.itemSlots` in the page (`itemSlotsBag`).  Calls into the other native objects go through `ctx`:
 *   ctx.inv()        the live Inventory frame (`[_cGVar+0xc4]`): MergeDisassembleSuc / UI_SetPopupSingle / SetInvenState
 *   ctx.evt          the EvtPopup
 *   ctx.cursor       the Cursor (InitItemCursor 0x5f514)
 *   ctx.playSound(id, a, b)
 */

export const ITEM_SLOTS = 16;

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

/** A bag of 16 s16 cells over a plain array (-1 = free). */
/**
 * @param {any} cells
 * @returns {any}
 */
export function arrayBag(cells = new Array(ITEM_SLOTS).fill(-1)) {
  return { cells, get: (/** @type {any} */ i) => cells[i], set: (/** @type {any} */ i, /** @type {any} */ v) => { cells[i] = s16(v); } };
}

/** The bag as a view over the VM's compact `game.itemSlots` (ids of the held items; the native bag is compacted by RemoveItem 0xa3bf0). */
/**
 * @param {any} game
 * @returns {any}
 */
export function itemSlotsBag(game) {
  const slots = () => (Array.isArray(game.itemSlots) ? game.itemSlots : (game.itemSlots = []));
  return {
    /**
     * @param {any} i
     * @returns {any}
     */
    get(i) { const a = slots(); return i >= 0 && i < a.length ? a[i] : -1; },
    /**
     * @param {any} i
     * @param {any} v
     * @returns {any}
     */
    set(i, v) {
      const a = slots();
      const val = s16(v);
      if (val === -1) { if (i < a.length) a.length = i; return; } // a free cell ends the compact prefix
      if (i < a.length) a[i] = val & 0xff; else if (i === a.length && i < ITEM_SLOTS) a.push(val & 0xff);
    },
  };
}

export class Item4 {
  /** @param {any} o */
  constructor({ bag, tables, ctx }) {
    this.bag = bag;
    this.tables = tables;
    this.ctx = ctx;
    this.temp = new Int16Array(16); // +0 .. +0x1e
    this.b2a = -1; // [+0x2a]
    this.b2c = 0; // [+0x2c]
    this.initTemp();
  }

  /** Item::InitTemp 0xa3aac. */
  initTemp() {
    this.temp.fill(-1);
    this.temp[0] = 0; this.temp[1] = 0; this.temp[2] = 0; this.temp[3] = 0;
  }

  /** Item::CreateItemBag(n) 0xa3ae4: the first n cells free. */
  /**
   * @param {any} n
   * @returns {any}
   */
  createItemBag(n) { for (let i = 0; i < n; i += 1) this.bag.set(i, -1); }

  /** Item::FindBlankSlot(from) 0xa3b14: the first free cell at or after `from` (< 16), -1 when none. */
  /**
   * @param {any} from
   * @returns {any}
   */
  findBlankSlot(from) {
    let i = from;
    if (i > 0xf) return -1;
    for (; i < ITEM_SLOTS; i += 1) if (this.bag.get(i) === -1) return s8(i);
    return -1;
  }

  /** Item::InsertItem(id) 0xa3b74: the id's low byte in the first free cell; 0 when the bag is full. */
  /**
   * @param {any} id
   * @returns {any}
   */
  insertItem(id) {
    const slot = this.findBlankSlot(0);
    if (slot < 0) return 0;
    this.bag.set(slot, id & 0xff);
    return 1;
  }

  /**
   * @param {any} i
   * @returns {any}
   */
  getItem(i) { return this.bag.get(i); } // 0xa3ba8: the raw s16 cell

  /** Item::GetCountAll 0xa3bb4: the cells before the first free one (at most 16). */
  getCountAll() {
    let n = 0;
    while (n < ITEM_SLOTS && this.bag.get(n) !== -1) n += 1;
    return s8(n);
  }

  /** Item::RemoveItem(slot) 0xa3bf0: the tail shifts down over the cell, the last cell frees. */
  /**
   * @param {any} slot
   * @returns {any}
   */
  removeItem(slot) {
    let i = slot;
    if (i <= 0xe) {
      const next = this.bag.get(i + 1);
      this.bag.set(i, next);
      if (next !== -1) {
        for (i += 1; i <= 0xe; i += 1) {
          const v = this.bag.get(i + 1);
          this.bag.set(i, v);
          if (v === -1) return;
        }
      } else return;
    }
    this.bag.set(0xf, -1);
  }

  /**
   * @param {any} id
   * @param {any} slot
   * @returns {any}
   */
  isSameTypeItem(id, slot) { return this.bag.get(slot) === s16(id) ? 1 : 0; } // 0xa3c6c

  /** Item::HaveItem(id) 0xa3d00: presence among the counted cells. */
  /**
   * @param {any} id
   * @returns {any}
   */
  haveItem(id) {
    const n = this.getCountAll();
    for (let i = 0; i < n; i += 1) if (this.isSameTypeItem(id, i)) return 1;
    return 0;
  }

  /** Item::GetItemSlotNum(id) 0xa3eb0: the first cell holding the id, -1 when none. */
  /**
   * @param {any} id
   * @returns {any}
   */
  getItemSlotNum(id) {
    const n = this.getCountAll();
    for (let i = 0; i < n; i += 1) if (this.isSameTypeItem(id, i)) return s8(i);
    return -1;
  }

  /** Item::GetCountDisassemble(row) 0xa3d68: 1 + (second output present) + (third output present). */
  /**
   * @param {any} row
   * @returns {any}
   */
  getCountDisassemble(row) {
    const r = this.tables.disRow(row);
    return (r[1] < 0 ? 1 : 2) + (r[2] >= 0 ? 1 : 0);
  }

  /** Item::GetMixedOtherIdx(row, id) 0xa3db0: the other ingredient of merge row `row` (the first one when `id` is not the first). */
  /**
   * @param {any} row
   * @param {any} id
   * @returns {any}
   */
  getMixedOtherIdx(row, id) {
    const r = this.tables.mergeRow(s16(row));
    return s16(r[0]) === s16(id) ? s16(r[1]) : s16(r[0]);
  }

  /** Item::SetMergedItem(id) 0xa3df4: the partner / result words of the four recipes of item `id`. */
  /**
   * @param {any} id
   * @returns {any}
   */
  setMergedItem(id) {
    const t = this.temp;
    const row = this.tables.itemRow(id);
    let n = 0;
    for (let k = 0; k < 4; k += 1) {
      const m = s16(s8(row.mix[k]));
      if (m < 0) { t[4 + k] = -1; continue; }
      t[4 + k] = this.getMixedOtherIdx(m, id);
      n += 1;
      const mr = this.tables.mergeRow(m);
      t[8 + k] = s16(mr[2]);
      t[12 + k] = s16(mr[3]);
    }
    t[1] = n === 0 ? -1 : n; // strh 0xffff
  }

  /** Item::SetInvenSelectItemIndex 0xa43f0 / SetInvenSelItemIdx 0xa4448 (identical bodies): the picked slot and the picked item's disassemble row. */
  setInvenSelItemIdx() {
    const inv = this.ctx.inv();
    this.temp[0] = s16(inv.getSelectedItem());
    this.temp[2] = s16(s8(this.tables.itemRow(inv.getSelectedItemIdx()).type));
  }

  /** Item::SetNotifyItem(n, id) 0xa3fe4: `n - 1` more notices after this one; the item-get popup, SE 0x652, InitItemCursor. */
  /**
   * @param {any} n
   * @param {any} id
   * @returns {any}
   */
  setNotifyItem(n, id) {
    this.b2c = s8(n - 1);
    this.ctx.evt.setEvtPopup(0, 0, id);
    this.ctx.playSound(0x652, 1, 0);
    this.ctx.cursor.initItemCursor();
  }

  /** Item::CheckGetItemList 0xa4040: the next queued notice (a parked second merge result, then the remaining disassemble outputs). */
  checkGetItemList() {
    if (this.b2a >= 0) {
      this.setNotifyItem(1, this.b2a);
      this.b2a = -1;
      return 1;
    }
    if (this.b2c > 0) {
      const row = this.temp[2];
      const total = s8(this.getCountDisassemble(row));
      const n = this.b2c;
      const id = s16(this.tables.disRow(row)[s16(total - n)] ?? 0);
      this.setNotifyItem(n, id);
      return 1;
    }
    return 0;
  }

  /** Item::ProcessItemDisassemble(row, slot) 0xa40e8. */
  /**
   * @param {any} row
   * @param {any} slot
   * @returns {any}
   */
  processItemDisassemble(row, slot) {
    const inv = this.ctx.inv();
    if (row < 0) { inv.setInvenState(4, 0, 1); return; }
    const count = s8(this.getCountDisassemble(row));
    this.removeItem(slot);
    const out = this.tables.disRow(row);
    let last = 0;
    for (let k = 0; k < count; k += 1) { last = out[k]; this.insertItem(last); }
    inv.mergeDisassembleSuc(0, last);
    inv.uiSetPopupSingle(1);
    this.setNotifyItem(count, out[0]);
  }

  /** Item::ProcessItemMerge(id) 0xa4208: `id` is the second pick; the first pick's four recipes were cached by SetMergedItem. */
  /**
   * @param {any} id
   * @returns {any}
   */
  processItemMerge(id) {
    const inv = this.ctx.inv();
    const t = this.temp;
    let k = -1;
    for (let j = 0; j < 4; j += 1) if (t[4 + j] === s16(id)) { k = j; break; }
    if (k < 0) { inv.setInvenState(5, 0, 1); return; }
    const r0 = t[8 + k];
    const r1 = t[12 + k];
    const has0 = r0 !== -1;
    const has1 = r1 !== -1;
    if (!has0 && !has1) { inv.setInvenState(5, 0, 1); return; }
    const second = inv.getMergeCurItemSel();
    const first = t[0] & 0xffff;
    if (s16(second) < s16(first)) { this.removeItem(s16(first)); this.removeItem(s16(second)); } else { this.removeItem(s16(second)); this.removeItem(s16(first)); }
    inv.uiSetPopupSingle(1);
    if (has0) {
      this.insertItem(r0);
      this.setNotifyItem(1, r0);
    }
    if (has1) {
      this.insertItem(r1);
      if (!has0) this.setNotifyItem(1, r1);
      else this.b2a = r1;
      inv.mergeDisassembleSuc(1, r1);
    } else inv.mergeDisassembleSuc(1, r0);
  }
}

/** The item-get notice (`EvtPopup`, a `Menu` with its own cells): kind [+0x16] (0 = item notice, 1 = select popup), [+0x18] the item, [+0x14] y. */
export class EvtPopup4 {
  /** @param {any} o */
  constructor({ camera, skipping, log = () => {} }) {
    this.camera = camera;
    this.skipping = skipping;
    this.log = log;
    this.reset();
    this.y = 0; // [+0x14]
    this.c12 = 0; // [+0x12]
  }

  reset() {
    this.str = 0; // [+0x20] the SDKString allocated by the first SetEvtPopup, freed by CloseEvtPopup
    this.kind = -1; // [+0x16]
    this.k2 = -1; // [+0x17]
    this.item = -1; // [+0x18] s16
  }

  /** EvtPopup::IsEvtPopup 0x7e904: kind 0 only. */
  isEvtPopup() { return this.kind === 0 ? 1 : 0; }

  /** EvtPopup::CloseEvtPopup 0x7ea84. */
  closeEvtPopup() {
    this.log('CloseEvtPopup');
    this.reset();
  }

  /** EvtPopup::SetEvtPopup(kind, k2, item) 0x7eac8: ignored while the script skips (EventMgr +0x7c5). */
  /**
   * @param {any} kind
   * @param {any} k2
   * @param {any} item
   * @returns {any}
   */
  setEvtPopup(kind, k2, item) {
    this.log('SetEvtPopup', s8(kind), s8(k2), s16(item));
    if (this.skipping()) return;
    this.kind = s8(kind);
    this.k2 = s8(k2);
    this.item = s16(item);
    this.c12 = 0;
    this.str = 1;
    const cam = this.camera();
    this.y = s16((cam.y & 0xffff) - 0x1d + (s16(cam.h) >> 1));
  }
}
