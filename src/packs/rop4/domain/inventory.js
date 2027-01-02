// @ts-check
/** GAME-PACK 4 (RoP4) inventory + keyword model: what the player holds and knows.
 *
 * Pack-scoped sibling of `state4.js` so every other game file is untouched.
 * Imports no renderer. Operates on the live run-state object `g` (the same
 * `game` the VM banks: `g.itemSlots`, `g.useData`, `g.cursorType`,
 * `g.keywordBytes4`) — storage stays where it is, this module owns the
 * native rules for reading and mutating it.
 *
 * ITEM MODEL (all `libroomofprey4.arm32`, re-read for this port):
 * - Held set: 16 halfword slots at `[inventoryObj+0x2e]`, `-1` = free.
 *   Capacity 16: `Item::CreateItem 0xa3b0c` (`mov r1,#0x10`) sizes the bag;
 *   `Item::FindBlankSlot 0xa3b14` scans `cmp r1,#0xf` and returns -1
 *   (`0xa3b68`: `mov r0,#0xff000000; asr`) when no slot holds -1.
 * - Query: cond 6 `haveItem 0x8bcb8` (`ldrb r1,[r5,#0xcc]` = u8 item id)
 *   tail-calls `Item::HaveItem 0xa3d00`, which counts the bag
 *   (`GetCountAll 0xa3bb4`: slots until the first -1) and tests each slot
 *   via `0xa3c6c` (`ldrsh [obj+i*2+#0x2e] == u8(item)`): PRESENCE, not
 *   count — duplicates collapse to true.
 * - Gain: op48 (`SetItemScript` id 0x30 `0x886d0` -> `0x835f4 ->
 *   0xa3b74`) stores the u8 id in the first free slot (`0xa3b14`
 *   allocator). The allocator never tests HaveItem: duplicates are stored
 *   (op47 below removes ALL copies, which is only meaningful with dupes).
 *   A full bag has no free slot (FindBlankSlot miss); what op48 does then
 *   is UNKNOWN — the model drops the write and reports `stored: false`.
 * - Loss: YES, items can be lost. Op47 (`SetItemScript` id 0x2f `0x88698`
 *   -> `0x835cc` -> `0xa3c84`) compacts out EVERY slot holding the item
 *   (`0xa3bf0` memmove); `Item::RemoveItem 0xa3bf0` /
 *   `Item::RemoveItemIndex 0xa3c84` are the named removers and
 *   `Item::ProcessItem` (Disassemble/Merge, `0xa3bf0` call inside
 *   `0xa4208`) consumes components. Using an item never consumes it:
 *   op15's select arm (`0x888ac` -> `0x93790`) only arms the use-item
 *   cell, and op47's tail (`0x9371c`) clears that cell without touching
 *   the slots beyond the named removal.
 * - Use-item cell: s16 at `gd+0x1852`, `-1` = none. Read by cond 14
 *   `useItemEq 0x8be64` (`ldrsh [gd+0x1852]` vs u8 operand, gated on
 *   cursor-type 1). Written inline by op15 (`0x93790` select store,
 *   `0x9371c` deselect clear) and op47 (`0x9371c` clear). The named
 *   setter `GameData::ChangeUseItem 0x937cc` writes `gd+0x1852` but has
 *   ZERO callers binary-wide (spec-port conditions.md writer table), so it
 *   belongs here only as the documented shape (`setUseItem4`); no script
 *   path reaches it.
 * - Port note: the shared seam keeps a compact array (held ids only, no
 *   -1 sentinels) while the native keeps 16 fixed halfwords; the model
 *   enforces the native cap 16 here (the shared `INVENTORY_MAX_SLOTS` 15
 *   is RoP1's and is NOT consulted on this path).
 *
 * KEYWORD MODEL (same binary):
 * - Bank: 200 entries of 2 bits, MSB-first, at `gd+0x10b` (`Get2BitSwitch
 *   0x8fe70`: byte `bank[idx>>2]`, shift `2*(3-(idx&3))`, `and #3`).
 *   Record width 0x33 (51 bytes = 204 fields) at Common+0x2A
 *   (`0x8e320`/`0x8d598`); writer guard id <= 199
 *   (`SetSwitchKeyword 0x90494`: `cmp #0xc70000; bxhi lr`).
 * - Four states 0..3. The script distinguishes only ZERO vs NONZERO:
 *   cond 7 `keywordSwitchEq 0x8bcdc` takes the `0x8be88` arm (true iff
 *   field != 0) when u8(op1) is 1 or 2, else the `rsbs/movlo` arm (true
 *   iff field == 0). Corpus op1 is always 1, so every authored test is
 *   "known?" with values 2/3 indistinguishable from 1.
 * - State names (port labels; the native stores bare field values):
 *   0 = unknown (init `memset(gd+0x10b,0,0x33) 0x938e8`), 1 = known (the
 *   ONLY value any script site writes — op114 byte2 is 1 on all 267 corpus
 *   sites), 2/3 = reserved (storable through this model, unreadable apart
 *   by any cond: no writer and no distinguishing reader exist).
 * - Writer: op114 (`SetSwitch` number 0x72 -> `0x87d7c`): skip when the
 *   current field > 0 or equals the value (`beq 0x87d30` shape), else
 *   `SetSwitchKeyword 0x90494`; popup tail (`StopSkip 0x7e72c` +
 *   `0x95d6c`) iff flag == 1 and value == 1.
 *
 * Browser-safe: no DOM/Audio/Buffer/process/fs.
 */

export const ROP4_ITEM_SLOT_COUNT = 16;
export const ROP4_ITEM_FREE = -1;
/** Catalog bound (data, not a native guard): 182 items, sparse u8 1..180. */
export const ROP4_ITEM_ID_MIN = 1;
export const ROP4_ITEM_ID_MAX = 180;

/** Keyword bank: 200 ids (writer guard `<= 199 0x90494`). */
export const ROP4_KEYWORD_ID_MAX = 199;
export const ROP4_KEYWORD_COUNT = 200;
/** Common-record span holding the bank (Common+0x2A, 0x33 bytes). */
export const ROP4_KEYWORD_RECORD_BYTES = 0x33;

/**
 * The four keyword states. Only the zero/nonzero split is script-visible
 * (cond 7 `0x8bcdc`); 2/3 are storable but indistinguishable from 1.
 */
export const ROP4_KEYWORD_STATES = Object.freeze({
  UNKNOWN: 0,
  KNOWN: 1,
  RESERVED_2: 2,
  RESERVED_3: 3,
});

/**
 * @param {any} id
 * @param {any} label
 * @returns {any}
 */
function requireU8(id, label) {
  if (!Number.isInteger(id) || id < 0 || id > 255) {
    throw new RangeError(`rop4 ${label}: id ${id} outside the u8 native domain (ldrb 0x8bcb8 / 0x8bcf4)`);
  }
  return id;
}

/**
 * @param {any} id
 * @returns {any}
 */
function requireKeywordId(id) {
  requireU8(id, 'keyword');
  if (id > ROP4_KEYWORD_ID_MAX) {
    throw new RangeError(`rop4 keyword: id ${id} above the native <= 199 writer guard (0x90494)`);
  }
  return id;
}

/**
 * @param {any} value
 * @returns {any}
 */
function requireKeywordValue(value) {
  if (!Number.isInteger(value) || value < 0 || value > 3) {
    throw new RangeError(`rop4 keyword: value ${value} outside 0..3 (2-bit field 0x8fe70)`);
  }
  return value;
}

/** 2-bit MSB-first field read (`Get2BitSwitch 0x8fe70` shape). */
/**
 * @param {any} bank
 * @param {any} id
 * @returns {any}
 */
function keywordFieldGet(bank, id) {
  return (((bank[id >> 2] ?? 0) >>> (2 * (3 - (id & 3)))) & 3);
}

/** 2-bit MSB-first field write (`Set2BitSwitch 0x8fea8` shape). */
/**
 * @param {any} bank
 * @param {any} id
 * @param {any} value
 * @returns {any}
 */
function keywordFieldSet(bank, id, value) {
  const index = id >> 2;
  const shift = 2 * (3 - (id & 3));
  for (let i = bank.length; i <= index; i += 1) bank[i] = 0;
  bank[index] = ((bank[index] & ~(3 << shift)) | ((value & 3) << shift)) & 0xff;
}

/**
 * cond 6 `haveItem 0xa3d00`: true iff any slot holds the u8 id
 * (`0xa3c6c` ldrsh compare). Duplicates collapse; out-of-held reads false.
 */
/**
 * @param {any} game
 * @param {any} id
 * @returns {any}
 */
export function hasItem4(game, id) {
  requireU8(id, 'haveItem');
  const slots = game?.itemSlots ?? [];
  return slots.some((/** @type {any} */ slot) => slot === id);
}

/**
 * op48 gain (`0xa3b74` via the `0xa3b14` first-free allocator): appends
 * the u8 id unless the 16 native slots are full, in which case the write
 * drops (FindBlankSlot miss `0xa3b68`; the op48-full popup path is
 * UNKNOWN, so the caller still parks — flagged at the call site).
 */
/**
 * @param {any} game
 * @param {any} id
 * @returns {any}
 */
export function gainItem4(game, id) {
  requireU8(id, 'gainItem');
  if (!Array.isArray(game.itemSlots)) game.itemSlots = [];
  if (game.itemSlots.length >= ROP4_ITEM_SLOT_COUNT) {
    return { slot: -1, stored: false };
  }
  game.itemSlots.push(id);
  return { slot: game.itemSlots.length - 1, stored: true };
}

/**
 * op47 loss (`0x835cc` -> `0xa3c84` + `0xa3bf0` memmove): compacts out
 * EVERY slot holding the id. Returns the removed count (0 = native no-op).
 */
/**
 * @param {any} game
 * @param {any} id
 * @returns {any}
 */
export function removeItemAll4(game, id) {
  requireU8(id, 'removeItem');
  if (!Array.isArray(game.itemSlots)) game.itemSlots = [];
  const before = game.itemSlots.length;
  game.itemSlots = game.itemSlots.filter((/** @type {any} */ slot) => slot !== id);
  return before - game.itemSlots.length;
}

/**
 * Indexed loss (`Item::RemoveItemIndex 0xa3c84` shape): clears the single
 * slot at `index`. Throws out of range (no neighbouring slot is touched).
 */
/**
 * @param {any} game
 * @param {any} index
 * @returns {any}
 */
export function removeItemAt4(game, index) {
  if (!Array.isArray(game.itemSlots)) game.itemSlots = [];
  if (!Number.isInteger(index) || index < 0 || index >= game.itemSlots.length) {
    throw new RangeError(`rop4 removeItemAt: slot ${index} out of range for ${game.itemSlots.length} held`);
  }
  const [id] = game.itemSlots.splice(index, 1);
  return id;
}

/** cond 14 cell read: the s16 use-item id at `gd+0x1852` (`-1` = none). */
/**
 * @param {any} game
 * @returns {any}
 */
export function getUseItem4(game) {
  return game?.useData?.[0] ?? -1;
}

/**
 * Direct use-item store (`GameData::ChangeUseItem 0x937cc` shape: writes
 * `gd+0x1852`). ZERO native callers — documented here so the cell has one
 * named setter; script paths use selectItem4/deselectItem4 instead.
 */
/**
 * @param {any} game
 * @param {any} id
 * @returns {any}
 */
export function setUseItem4(game, id) {
  if (!Number.isInteger(id) || id < -1 || id > 255) {
    throw new RangeError(`rop4 useItem: id ${id} outside -1..255 (s16 cell, u8-sourced 0x8be64)`);
  }
  if (!Array.isArray(game.useData)) game.useData = [-1, -1, -1];
  game.useData[0] = id;
  return id;
}

/**
 * `GameData::InitUseData 0x9371c` (op15 deselect 0x889a4, op47 tail
 * 0x886cc, every scene load 0x96980): the s16 use-item cell
 * `[gd+0x1852] := -1` (0x93780) AND the use-char/context byte
 * `[gd+0x1855] := [gd+0]` = the hero char (`ldrb ip,[r4]` ... `strb ip,[r4,r2]`
 * 0x9375c/0x9377c). The context byte is NOT always the hero already:
 * op13's SetUseChar 0x90234 stores the chosen char there, and this call is
 * what puts it back (unicorn state-differential, rop4-vm-cpu.py ops2). The
 * cursor-type side effects (SetItemCursor / ChangeHandCursor) are the callers'.
 */
/**
 * @param {any} game
 * @returns {any}
 */
export function deselectItem4(game) {
  const out = setUseItem4(game, -1);
  game.contextByte = ((game.heroChar | 0) << 24) >> 24;
  game.cursorItem4 = -1; // Cursor::SetItemCursor(-1, -1) 0x93754: the cursor's own item cell [+0x18] (cursortype4.js)
  return out;
}

/**
 * op15 select arm (`SetCursorType 0x888ac`): with no slot holding the id
 * the native `0x88914` returns with NO write of any kind (`selected:
 * false`); else `0x93790` stores the id to `gd+0x1852` and `0x5f4d8`
 * stores cursor-type 1. Never consumes: the slot keeps the item.
 */
/**
 * @param {any} game
 * @param {any} id
 * @param {any} slot
 * @returns {any}
 */
export function selectItem4(game, id, slot = null) {
  requireU8(id, 'selectItem');
  if (!hasItem4(game, id)) return { selected: false };
  // `Cursor::ChangeItem(item, slot) 0x5f4d8` -> `GameData::ChangeUseItem(item, slot) 0x93790` -> `Cursor::SetItemCursor(item, slot)
  // 0x5f0e4`, whose `strh r6,[r4,#0x1a]` 0x5f128 is the Cursor's slot cell (read back by Inventory::SetInvenState 0xa2b24 ->
  // Menu::SetCurSel(GetCursorSlot 0x5e688)). SetCursorType 0x888ac passes the FIRST bag cell holding the id (r8).
  game.cursorSlot4 = Number.isInteger(slot) ? slot : game.itemSlots.indexOf(id);
  setUseItem4(game, id);
  // `GameData::ChangeUseItem 0x93790` (called by Cursor::ChangeItem 0x5f4fc;
  // the setUseItem4 note above is wrong, it HAS a caller): `Item::GetCountAll
  // 0x937b4`, `cmp r0,#0x1000000` — when the bag does NOT hold exactly one
  // item the use-char byte is re-mirrored `[gd+0x1855] := [gd+0]` (hero,
  // `ldrbne r2,[r5]` / `strbne r2,[r5,#0x1855]` 0x937c8-0x937d8) before the
  // use cell is stored (unicorn state-differential, op15 select).
  if (game.itemSlots.length !== 1) game.contextByte = ((game.heroChar | 0) << 24) >> 24;
  game.cursorType = 1;
  game.cursorItem4 = id; // Cursor::ChangeItem 0x5f4d8 stores the item in the cursor's own cell [+0x18] too
  return { selected: true, item: id };
}

/** Keyword field read (`GetSwitchKeyword 0x90474` over `gd+0x10b`). */
/**
 * @param {any} game
 * @param {any} id
 * @returns {any}
 */
export function keywordField4(game, id) {
  requireKeywordId(id);
  return keywordFieldGet(game?.keywordBytes4 ?? [], id);
}

/** Keyword field write (`SetSwitchKeyword 0x90494`, guard <= 199). */
/**
 * @param {any} game
 * @param {any} id
 * @param {any} value
 * @returns {any}
 */
export function setKeywordField4(game, id, value) {
  requireKeywordId(id);
  requireKeywordValue(value);
  if (!Array.isArray(game.keywordBytes4)) game.keywordBytes4 = [];
  keywordFieldSet(game.keywordBytes4, id, value);
}

/**
 * The `0x8be88` predicate shape cond 7 uses for op1 in {1,2}: true iff
 * the field is nonzero. Values 1/2/3 are indistinguishable here.
 */
/**
 * @param {any} game
 * @param {any} id
 * @returns {any}
 */
export function keywordKnown4(game, id) {
  return keywordField4(game, id) !== 0;
}

/**
 * Full op114 decision (`SetSwitch` number 0x72 -> `0x87d7c`): skip (no
 * write, no popup) when the current field is already nonzero or already
 * equals the value; else write through the `<= 199` guard and fire the
 * popup tail iff flag == 1 and value == 1 (`StopSkip 0x7e72c` + `0x95d6c`).
 */
/**
 * @param {any} game
 * @param {any} flag
 * @param {any} id
 * @param {any} value
 * @returns {any}
 */
export function applyKeywordOp4(game, flag, id, value) {
  requireKeywordId(id);
  requireKeywordValue(value);
  const before = keywordField4(game, id);
  if (before > 0 || before === value) {
    return { before, wrote: false, popupFired: false };
  }
  setKeywordField4(game, id, value);
  const popupFired = flag === 1 && value === 1;
  return { before, wrote: true, popupFired };
}

/**
 * Native cell re-tap USE arm (0xa370c-0xa3758):
 * Re-tapping the armed slot retrieves Item::GetItem 0xa3ba8,
 * calls Inventory::ChangeItemOccurEvt 0xa11c4 -> Cursor::ChangeItem 0x5f4d8,
 * writing [gd+0x1852] := id (0x93790) and [cursor+0x14] := 1 (0x5f504).
 */
/**
 * @param {any} game
 * @param {any} slot
 * @returns {any}
 */
export function useItemSlot4(game, slot) {
  if (!Array.isArray(game?.itemSlots)) return { used: false };
  if (!Number.isInteger(slot) || slot < 0 || slot >= game.itemSlots.length) {
    return { used: false };
  }
  const id = game.itemSlots[slot];
  const res = selectItem4(game, id, slot);
  return { used: res.selected, item: id, se: 0x652 };
}

/**
 * The three CSV tables behind native combine/verbs
 * ([mgr+0xa8]+0x24/28/2c; content-loaded RAM, never baked). Served
 * in-port by `public/assets4/content.json` (csv0/1/2 df1582_0/83/84):
 * itemdata rows (16 B, indexed by item id; bytes 0..3 = merge recipe
 * indices, byte +4 = disassemble target) as items[].mix/disAsm,
 * mergedata rows (8 B = in0/in1/result0/result1 u16) as recipes[],
 * disasstable rows (6 B = 3 x s16 outputs) as disassembly[].
 */
export const ROP4_MISSING_MERGE_TABLES = Object.freeze([
  'CSVData+0x24 (itemdata records)',
  'CSVData+0x28 (mergedata 8B rows)',
  'CSVData+0x2c (disasstable 6x s16)',
]);

/**
 * @param {any} st
 * @returns {any}
 */
function findMergeRecipe(st) {
  const { items, recipes, firstId, secondId } = st;
  const firstItem = items[firstId];
  for (let k = 0; k < 4; k += 1) {
    const mixIdx = firstItem.mix[k];
    if (mixIdx === undefined || mixIdx < 0) continue;
    const rec = recipes[mixIdx];
    if (!rec) continue;
    const partnerKey = (rec.in0 === firstId) ? rec.in1 : ((rec.in1 === firstId) ? rec.in0 : -1);
    if (partnerKey === secondId) return rec;
  }
  return null;
}

/**
 * Native Item::ProcessItemMerge 0xa4208:
 * - Matches second pick's item id against the FIRST pick's 4 cached partner keys only
 *   (0xa420c/18/30/44/58) — ONE-SIDED, order-dependent.
 * - Same slot on both menus: fail state 5 (0xa2d48/8c).
 * - Miss: fail state 5 (0xa4268).
 * - Success: two Item::RemoveItem 0xa3bf0 by slot index: MAX first, then MIN
 *   (0xa42ec-0xa4340, memmove order load-bearing).
 * - Insert result 0 into first blank slot (0xa4368) + SetNotifyItem 0xa3fe4
 *   (op48-shape acquisition, SE 0x652).
 * - Second result parked at [item+0x2a] (0xa43a4).
 */
/**
 * @param {any} game
 * @param {any} firstSlot
 * @param {any} secondSlot
 * @param {any} arg3
 * @returns {any}
 */
export function processItemMerge4(game, firstSlot, secondSlot, { items = [], recipes = [] } = {}) {
  if (!Array.isArray(game?.itemSlots)) return { merged: false, state: 5, reason: 'no-slots' };
  const count = game.itemSlots.length;
  if (!Number.isInteger(firstSlot) || firstSlot < 0 || firstSlot >= count ||
      !Number.isInteger(secondSlot) || secondSlot < 0 || secondSlot >= count) {
    return { merged: false, state: 5, reason: 'out-of-range' };
  }
  // RunMerge 0xa2d48: same slot on both menus -> fail state 5
  if (firstSlot === secondSlot) {
    return { merged: false, state: 5, reason: 'same-slot' };
  }
  const firstId = game.itemSlots[firstSlot];
  const secondId = game.itemSlots[secondSlot];
  const firstItem = items[firstId];
  if (!firstItem || !Array.isArray(firstItem.mix)) {
    return { merged: false, state: 5, reason: 'no-mix-data' };
  }
  // One-sided match against first pick's 4 keys (0xa420c-58)
  const matchedRecipe = findMergeRecipe({ items, recipes, firstId, secondId });
  if (!matchedRecipe) {
    return { merged: false, state: 5, reason: 'no-partner-match' };
  }
  // RemoveItem max-then-min by slot index (0xa42ec-0xa4340)
  const maxSlot = Math.max(firstSlot, secondSlot);
  const minSlot = Math.min(firstSlot, secondSlot);
  const removedMax = removeItemAt4(game, maxSlot);
  const removedMin = removeItemAt4(game, minSlot);

  // Insert result 0
  const res0 = matchedRecipe.result0;
  gainItem4(game, res0);
  const res1 = (matchedRecipe.result1 !== null && matchedRecipe.result1 !== undefined && matchedRecipe.result1 !== -1)
    ? matchedRecipe.result1 : null;
  if (res1 !== null) {
    gainItem4(game, res1);
    game.pendingResult = res1; // [item+0x2a]
  }
  return {
    merged: true,
    state: 1,
    removed: [maxSlot, minSlot],
    removedItems: [removedMax, removedMin],
    inserted: [res0, ...(res1 !== null ? [res1] : [])],
    notify: res0,
    pendingResult: res1,
    se: 0x652,
  };
}

/**
 * Native Item::ProcessItemDisassemble 0xa40e8 (verb 0, btn 0 0xa3144):
 * - Gate: target = s8(itemdata[id]+4) (`ldrsb 0xa11b0` via
 *   `SetDisassemble 0xa1178` into `[inv+0x82] 0xa11b4`); target < 0
 *   (`subs/blt 0xa40f0/0xa4104`) -> fail state 4, NO write of any kind.
 * - Count: `GetCountDisassemble 0xa3d68` over the disasstable row
 *   (`[mgr+0xa8]+0x2c`, row width 6 = 3 x s16 `0xa3d7c/0xa3d84`):
 *   `1 + (s16[row+2]>=0) + (s16[row+4]>=0)` — always 1..3. The
 *   served `disassembly[].outputs` IS that leading run (staged
 *   exact-EOF); the native counter is documented, not re-run.
 * - `RemoveItem(slot) 0xa3bf0 0xa4120` consumes the CURSOR SLOT
 *   (packed memmove); then `count` x `InsertItem 0xa3b74 0xa4168`
 *   of the row's s16s (first blank = bag end; the native IGNORES
 *   the full-bag return, so a full bag drops the rest silently —
 *   reported per-output here as `stored: false`).
 * - Tail: `MergeDisassembleSuc(0) 0xa2cb0` (mission switch 2,
 *   `ResetInvenItemCount`, `[mgr+0xe]/[inv+0x87] := 1`),
 *   `UI_SetPopupSingle(1)` + `SetNotifyItem(count, first) 0xa3fe4`
 *   (SE 0x652). Ends in state 0, frame OPEN (no close call).
 *
 * `items` is the served catalog (indexed by id, `disAsm` = the +4
 * column), `disassembly` the served rows (`outputs` = leading run).
 * Returns `{disassembled, state}` (4 on gate fail) plus
 * `{removed, removedItem, inserted, stored, notify, se, mission}`
 * on success. `mission: 2` is REPORTED, never applied: the VM owns
 * the `missionSwitch` effect (vm-rop4.js DIFF).
 */
/**
 * @param {any} game
 * @param {any} slot
 * @param {any} arg2
 * @returns {any}
 */
export function processItemDisassemble4(game, slot, { items = [], disassembly = [] } = {}) {
  /**
   * @param {any} reason
   * @returns {any}
   */
  const fail = (reason) => ({ disassembled: false, state: 4, reason });
  if (!Array.isArray(game?.itemSlots)) return fail('no-slots');
  const count = game.itemSlots.length;
  if (!Number.isInteger(slot) || slot < 0 || slot >= count) {
    return fail('out-of-range');
  }
  const id = game.itemSlots[slot];
  const target = items[id]?.disAsm;
  if (!Number.isInteger(target) || target < 0) {
    return fail('no-disassemble-target');
  }
  const row = disassembly[target];
  if (!row || !Array.isArray(row.outputs)) {
    return fail('no-disassemble-row');
  }
  const removedItem = removeItemAt4(game, slot);
  const inserted = [];
  const stored = [];
  for (const out of row.outputs) {
    const res = gainItem4(game, out);
    inserted.push(out);
    stored.push(res.stored);
  }
  return {
    disassembled: true,
    state: 0,
    removed: slot,
    removedItem,
    inserted,
    stored,
    notify: inserted.length > 0 ? inserted[0] : null,
    notifyCount: inserted.length,
    se: 0x652,
    mission: 2,
  };
}

/**
 * The 16-cell ITEM RECORD (native `Item::SaveData 0xa4528` /
 * `Item::LoadData 0xa44e0`, copied by `FS_SaveItemData 0x8e7f0` — real
 * save call at `bl 0x8e7f0 0x8efdc` inside `FS_SaveGameData`, reinstalled
 * at load step 4 `0x8fdb8` "installs inventory bag" — `FS_LoadItemData
 * 0x8f6a0`): 0x20 bytes = 16 x s16 halfwords (`ldrsh r0,[r5,#0x2e]`,
 * encode `bl 0xd283c`, `cmp r4,#0x20`, stride `add r5,#2`). Cell value =
 * the held u8 id; -1 = free (`Item::FindBlankSlot 0xa3b14` scans `#0xf`
 * for -1, miss `0xa3b68`). The port keeps the bag COMPACTED (`itemSlots`,
 * no sentinels — GetCountAll 0xa3bb4 counts "slots until the first -1", so
 * the compacted prefix is the full native truth). Export = held ids then
 * -1 padding to 16; install = the prefix before the first -1 (a native bag
 * is compacted by the `0xa3bf0` memmove compactor after every removal — a
 * hole after a live id cannot exist natively, so the port fails closed on
 * one).
 */
export const ROP4_ITEM_RECORD_CELLS = 16; // `cmp r4,#0x20` / 0x20 bytes

/**
 * @param {any} game
 * @returns {any}
 */
export function serializeItemBag4(game) {
  const held = Array.isArray(game?.itemSlots) ? game.itemSlots : [];
  if (held.length > ROP4_ITEM_RECORD_CELLS) {
    throw new RangeError(`rop4 item bag: ${held.length} held exceeds the native 16-slot bag (0xa3b0c mov r1,#0x10)`);
  }
  const cells = held.slice();
  while (cells.length < ROP4_ITEM_RECORD_CELLS) cells.push(ROP4_ITEM_FREE);
  return cells;
}

/**
 * @param {any} game
 * @param {any} cells
 * @param {any} label
 * @returns {any}
 */
export function installItemBag4(game, cells, label = 'itemSlots') {
  if (!Array.isArray(cells) || cells.length !== ROP4_ITEM_RECORD_CELLS) {
    throw new RangeError(`rop4 item bag: ${label} must hold exactly ${ROP4_ITEM_RECORD_CELLS} s16 cells (the 0x20-byte record), got ${Array.isArray(cells) ? cells.length : typeof cells}`);
  }
  const held = [];
  for (let i = 0; i < cells.length; i += 1) {
    const v = cells[i];
    if (!Number.isInteger(v) || v < -1 || v > 255) {
      throw new RangeError(`rop4 item bag: ${label}[${i}] = ${String(v)} outside -1/0..255 (s16 cell, u8 ids via ldrsh 0xa453c)`);
    }
    if (v === ROP4_ITEM_FREE) {
      // free slot: the rest of the record is free too (compaction 0xa3bf0)
      for (let j = i + 1; j < cells.length; j += 1) {
        if (cells[j] !== ROP4_ITEM_FREE) {
          throw new RangeError(`rop4 item bag: ${label}[${j}] = ${cells[j]} after a free cell (native bag is compacted by the 0xa3bf0 memmove — holes are malformed)`);
        }
      }
      break;
    }
    held.push(v);
  }
  game.itemSlots = held;
  return held.length;
}

/** Use-char cell read: the s8 recipient id at `gd+0x1855` (default 0). */
/**
 * @param {any} game
 * @returns {any}
 */
export function getUseChar4(game) {
  const v = game?.contextByte;
  return Number.isInteger(v) ? v : 0;
}

/**
 * Direct use-char store (`GameData::SetUseChar 0x90234` shape:
 * `strb r1,[gd+0x1855] 0x9023c`). Written by the pass verb
 * (`CompPassChar 0xa1ba8` with the carousel recipient) and op13;
 * read by cond 9 `contextByteEq 0x8bd44`. Char ids are 0..8 (the
 * 9 served chars); anything else fails closed here (the native
 * value always comes from the gd+0x1848[] enabled compaction).
 */
/**
 * @param {any} game
 * @param {any} id
 * @returns {any}
 */
export function setUseChar4(game, id) {
  if (!Number.isInteger(id) || id < 0 || id > 8) {
    throw new RangeError(`rop4 useChar: id ${id} outside 0..8 (s8 enabled-char compaction 0x902d8-0x902e0)`);
  }
  game.contextByte = id;
  return id;
}
