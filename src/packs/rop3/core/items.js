// @ts-check
/* GAME-PACK 3 (RoP3) item drivers — the I1 pipeline (USE / MERGE / DISASM / TRANSFER).
 *
 * Native words (fixture `tests/fixtures/rop3-itemuse-gameover-faithful/
 * native-words.json`; EVERY `bl` target below re-verified against
 * `.analysis/rop3/native/guest3.arm32` in the build session — byte-exact):
 *   USE  = `GameData_changeUseItem @0x4f6d4` (bag count `bl @0x69584 @0x4f6e0`,
 *          `strh r4,[r2] @0x4f6fc`, useChar re-mirror `strb r3,[r2,#3] @0x4f710`
 *          when the bag is non-empty, `cmp r4,#0 @0x4f714`, fallback
 *          `bl @0x4f678 @0x4f72c`, else tail `b @0x35a68 @0x4f728`)
 *        -> `Item_setUseItemMode @0x69ca8` (`ldrsb r1,[useData,#2] @0x69cbc`,
 *          `ldrsh r0,[useData] @0x69cc0`, `bl @0x35a68 @0x69ccc`,
 *          `bl @0x503a8 @0x69cd0`, `mov r0,#1 @0x69cd4` + visible `b @0x34fe8`)
 *        -> script trigger 2 (`OnMsgEventOkKey`) + the cond-12 gate
 *          (`Cursor_getCursorType==1` else FALSE without touching `_useData`;
 *          s16 `_useData+0` == op @0x4ba3c). NO TABLE.
 *   MERGE PROVISIONAL `@0x69e7c`: 4-halfword pair check
 *          (`@0x69e98/@0x69eac/@0x69ec0/@0x69ed4` — offsets +0/+2/+4/+6, the
 *          HELD item's four `Item_setMergedItem @0x6a04c` mix slots),
 *          `removeItemAt @0x695dc` x2 (`bl @0x69f60/@0x69f78`), presence-gated
 *          inserts (`bl @0x69510 @0x69f8c` + `@0x69fb0`), notify
 *          (`bl @0x87d94 @0x69fcc`), popup tail (`bl @0x69ce8 @0x69f98/@0x69ff0`
 *          — `strb (r0-1)` @0x69d0c + `bl @0x42014 setEvtPopup @0x69d10` +
 *          `b @0x8a4b8 @0x69d20`), m0 tail (`mov r0,#0 @0x69fd4`,
 *          `bl @0x4eda4 @0x69fe4`).
 *   DISASM PROVISIONAL `@0x69dd4`: negative item -> fail notice sink
 *          (`mov r0,#5 @0x69e6c; b @0x87ef0 @0x69e78`), mixCount
 *          (`bl @0x6a830 @0x69de4`, col1/col2 present-count — 1..2 outputs),
 *          insert loop (`bl @0x6a810 @0x69e18` + `bl @0x69510 @0x69e28`) with
 *          the insert return IGNORED (full-bag outputs drop silently — pack-1
 *          D3 shape), notify (`bl @0x87d94 @0x69e3c`), popup tail
 *          (`bl @0x69ce8 @0x69e58`), m1 tail (`mov r0,#1 @0x69e5c`,
 *          `bl @0x4eda4 @0x69e68`).
 *   TRANSFER = `QuickMenu_PassKey @0x89364`: `bl @0x4cb18 GameData_setUseChar
 *          @0x89364` + `bl @0x69ca8 setUseItemMode @0x89368` + m2
 *          (`mov r0,#2 @0x8936c; mov r1,#1 @0x89370; bl @0x4eda4 @0x89374`);
 *          fail sink `mov r0,#0; b @0x87ef0 @0x89390-0x8939c`.
 *
 * READER decides effect-vs-state: a solved combine lands the result TYPE(s) in
 * the bag via `Item_insertItem` (cond-5 `haveItem` + cond-12 + the m0/m1/m2
 * mission bits are the readers), a use writes `_useData+0`/cursor type
 * (+0x12:=1 @0x35ab0) that cond 12 reads, a transfer writes `_useData+3`
 * (@0x4f710 mirror / setUseChar) that cond 7 reads. Port cells with NO port
 * reader (cursor +0x16 itemId / +0x18 slot / +0x22 visible, `useData+2` mode
 * VALUE beyond its loader init) are NOT invented. [P3-C11] The cursor legs now
 * write the LIVE world3 block (session.world3) when present; game.cursorType
 * mirrors its TYPE byte, and the pure-game path keeps the journalled effects.
 *
 * FAIL-CLOSED (named, never defaulted) — every OPEN question of the note:
 *   - pair lookup uses only the HELD item's ordered mix slots. The native
 *     other-input rule is in0===held ? in1 : in0 (@0x6a7d8), in either order;
 *   - merge/disasm CONSUME SCAN: removals are slot-exact `removeItemAt`
 *     (args provisional: highest slot first so the @0x69630 shift-down loop
 *     cannot perturb the second index);
 *   - merge insert-FULL disposition: unreachable while both removals precede
 *     the inserts, but a full-bag insert here THROWS (only the DISASM loop is
 *     pinned return-ignored at @0x69e28);
 *   - fail-notice ids at @0x87ef0: r0=5 (disasm, @0x69e6c) and r0=0 (pass,
 *     @0x89390) are pinned; a merge-fail notice arm is UNLOCATED — no merge
 *     notice is emitted, only the pair check declining;
 *   - MergeDisasmSuc @0x87d94 selects the FIRST slot of the last output and
 *     arms it. A missing/signed-negative result retains sel=-1; the native
 *     bag[-1] read is contained by a journalled cursor downgrade, no USE arm;
 *   - the item-leaf confirm ENTRY dispatch (8-state machine @0x89b6c is a
 *     STATE machine, not the action dispatch): the SHELL key/row mapping lives
 *     in src/app.js + src/ui/rop3/menu.js, labelled as shell convenience there.
 *
 * NOT pack 1's or pack 2's drivers: three different mechanisms — nothing here
 * imports the sibling item paths.
 */
import { setMissionSwitchRoP3 } from './saves.js'; // [rop3-parity-lifecycle] native GameData_setMissionSwitch (push + cascade)
import { applyRoP3Patch } from './patches/policy.js';
import * as W3 from './world.js'; // [P3-C11] the live cursor block is the single cursor owner

/* Bag cap is owned by vm-rop3.js (`ROP3_ITEM_SLOT_COUNT` == findBlank
 *  `cmp r0,#0xf @0x694a0`); the drivers take it as a parameter so this
 *  module never duplicates the native word. */
/**
 * @param {any} cap
 */
function requireCap(cap) {
  if (!Number.isInteger(cap) || cap <= 0) {
    throw new TypeError(`rop3 items: bag cap must be a positive integer, got ${String(cap)}`);
  }
  return cap;
}

/**
 * @param {any} session
 */
function requireGame(session) {
  const game = session?.game;
  if (!game || !Array.isArray(game.itemSlots)) {
    throw new TypeError('rop3 items: session.game.itemSlots is required');
  }
  if (!Array.isArray(game.useData) || game.useData.length < 2) game.useData = [-1, -1];
  return game;
}

/* Room-idle gate: the native confirms run from the menu owner, never
 *  mid-drain (the @0x89b6c machine refuses while the interpreter owns the
 *  frame; the port fails closed on the aggregate wait/queue). */
/**
 * @param {any} session
 * @param {any} name
 */
function requireIdle(session, name) {
  session.throwIfBlocked();
  if (session.wait !== null || (session.funcQueue?.length ?? 0) > 0) {
    throw new Error(`${name}: room busy (wait=${session.wait})`);
  }
}

/**
 * @param {any} game
 */
function heroOf(game) {
  return Number.isInteger(game.heroChar) ? game.heroChar : 0;
}

// ---- bag primitives (Item_insertItem @0x69510 / findBlank @0x6949c / removeItemAt @0x695dc) ----

/* `findBlank @0x6949c`: `cmp r0,#0xf @0x694a0` (16 slots), out-of-range ->
 *  -1 (`mov r0,#0xff000000 @0x694fc`). The port bag is dense (the native
 *  @0x69630 shift-down keeps it packed), so the blank is the tail iff the
 *  bag is short of the cap. */
/* One item-get notice per merge/disassembly result, in insert order: the
 *  first opens now (Item_setNotifyItem @0x69ce8 -> setEvtPopup(0, 0, item) +
 *  SM_PlayEff), the rest wait in session.roP3ItemNotices until each OK
 *  (QuickMenu_KeyPressed @0x89ab8 -> Item_checkGetItemList @0x69d2c). */
/**
 * @param {any} session
 * @param {any} items
 */
function openItemNotices(session, items) {
  const list = items.filter(/** @param {any} t */ (t) => Number.isInteger(t) && t >= 0);
  if (list.length === 0) return;
  session.roP3ItemNotices = list.slice(1);
  session._openRoP3Popup(0, { itemId: list[0] }, { arg: 0 });
}

/**
 * @param {any} game
 * @param {any} cap
 */
export function findBlankRoP3(game, cap) {
  requireCap(cap);
  if (!Array.isArray(game.itemSlots)) throw new TypeError('rop3 items: game.itemSlots is required');
  return game.itemSlots.length < cap ? game.itemSlots.length : -1;
}

/* `Item_insertItem @0x69510`: findBlank (`bl @0x6951c`), full -> SILENT
 *  return 0 (`bmi @0x69550`), u8 catalog mask (`and r4,r4,#0xff @0x6953c`),
 *  halfword store (`strh @0x69548`). Returns true when stored, false when the
 *  bag is full — the CALLER decides whether that is fatal: the DISASM loop
 *  ignores it (`@0x69e28`), every other caller fails closed. */
/**
 * @param {any} game
 * @param {any} type
 * @param {any} cap
 */
export function insertItemRoP3(game, type, cap) {
  if (!Number.isInteger(type)) {
    throw new TypeError(`rop3 insertItem: item type must be an integer, got ${String(type)}`);
  }
  if (findBlankRoP3(game, cap) < 0) return false;
  game.itemSlots.push(type & 0xff);
  return true;
}

/* `removeItemAt @0x695dc`: slot bound (`cmp r0,#0xe @0x695e0; bgt #0x69670 ->
 *  @0x6965c strh -1,[r3,#0x1e]` cleanly clears slot 15 without shifting; for
 *  0..14 the halfword shift-down loop `@0x69630-0x69644` == port `splice` and
 *  clears slot 15). Native signed `bgt` omits `< 0` (`S11-K01`); the port keeps
 *  the `0..len-1` `RangeError` safety guard. Returns the removed TYPE. */
/**
 * @param {any} game
 * @param {any} slot
 */
export function removeItemAtRoP3(game, slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= game.itemSlots.length) {
    throw new RangeError(`rop3 removeItemAt @0x695dc: slot ${String(slot)} outside 0..${game.itemSlots.length - 1}`);
  }
  return game.itemSlots.splice(slot, 1)[0];
}

/* `GetCountAll @0x69584` (the bag-count read at `@0x4f6e0` and `@0x35a8c`). */
/**
 * @param {any} game
 */
export function getCountAllRoP3(game) {
  return game.itemSlots.length;
}

// ---- arm chain (initUseData @0x4f678 / changeUseItem @0x4f6d4 / setUseItemMode @0x69ca8) ----

/* `GameData_initUseData @0x4f678`: armed check (`ldrsh +0` `cmp #0`
 *  @0x4f68c/0x4f690) -> ARMED-ONLY `setItemCursor(-1,-1)` (@0x4f698/0x4f6a0,
 *  the downgrade arm clears a type-1 cursor); tuple := -1,-1 (`mvn r2,#0;
 *  strb [r3,#2] @0x4f6b4; strh [r3] @0x4f6b8`); hero mirror
 *  (`strb [useData,#3] @0x4f6c0`). Pure state; the session drivers journal the
 *  cursor leg the native performs. */
/**
 * @param {any} game
 */
export function initUseDataRoP3(game) {
  const armed = (game.useData[0] ?? -1) >= 0;
  if (armed && game.cursorType === 1) game.cursorType = 0; // @0x35ae8 downgrade
  game.useData = [-1, -1];
  game.useDataChar = heroOf(game);
  return armed ? 'disarmed' : 'cleared';
}

/* `GameData_changeUseItem @0x4f6d4`: count (`bl @0x69584 @0x4f6e0`),
 *  `strh id->[useData+0] @0x4f6fc`, useChar re-mirror unless the u8 bag
 *  count is exactly 1 (`cmp r0,#0x1000000 @0x4f6f8; beq`, `strb r3,[r2,#3] @0x4f710`), `cmp id,#0 @0x4f714`: negative ->
 *  `bl @0x4f678 initUseData @0x4f72c` ('cleared'); else the setItemCursor
 *  tail `b @0x35a68 @0x4f728`, whose OWN count re-read (@0x35a8c) arms type
 *  ENUM:=1 (`strb [r3,#0x12] @0x35ab0)` or downgrades 1->0 on an empty bag
 *  (@0x35ab8/@0x35ae8 — the type-2 +0x1a arm @0x35ad4 has no port cell and is
 *  NEVER touched). Returns 'armed' / 'cleared' / 'downgraded'. */
/**
 * @param {any} game
 * @param {any} type
 */
export function changeUseItemRoP3(game, type) {
  if (!Number.isInteger(type)) {
    throw new TypeError(`rop3 changeUseItem @0x4f6d4: item id must be an integer, got ${String(type)}`);
  }
  const count = getCountAllRoP3(game);
  game.useData[0] = type;
  // `lsl r0,r0,#0x18; cmp r0,#0x1000000 @0x4f6f8; beq @0x4f700`: the hero is
  // copied into the using-character byte (strb [useData,#3] @0x4f710)
  // whenever the u8 bag count is NOT 1 — an EMPTY bag copies it too.
  if ((count & 0xff) !== 1) game.useDataChar = heroOf(game);
  if (type < 0) {
    initUseDataRoP3(game);
    return 'cleared';
  }
  if (count > 0) {
    game.cursorType = 1;
    return 'armed';
  }
  if (game.cursorType === 1) game.cursorType = 0;
  return 'downgraded';
}

/* `Item_setUseItemMode @0x69ca8`: reads BOTH use cells (`ldrsb
 *  [useData,#2] @0x69cbc` mode, `ldrsh [useData] @0x69cc0` id), `setItemCursor`
 *  (`bl @0x35a68 @0x69ccc` — same ENUM/empty-downgrade arms as @0x4f728),
 *  `SetElementFunc` (`bl @0x503a8 @0x69cd0`) and visible `mov r0,#1 @0x69cd4`
 *  + `b @0x34fe8` (`strb [cursor,#0x22] @0x34ffc`). The port owns no
 *  element-func/visible cells, so both legs are journalled only. */
/**
 * @param {any} session
 * @param {any} via
 */
export function setUseItemModeRoP3(session, via) {
  const game = requireGame(session);
  const mode = game.useData[1];
  const id = game.useData[0];
  const count = getCountAllRoP3(game);
  let cursor = 'downgraded';
  if (id >= 0 && count > 0) {
    game.cursorType = 1; // @0x35ab0 ENUM := 1
    cursor = 'armed';
  } else if (game.cursorType === 1) {
    game.cursorType = 0; // @0x35ae8 downgrade (id==-1 or empty bag, @0x35ab8)
  }
  // [P3-C11] @0x69ccc Cursor_setItemCursor(id, mode) + @0x69cdc Cursor_setShow(1)
  // on the LIVE block; game.cursorType mirrors its TYPE byte.
  if (session.world3) {
    W3.cursorSetItemCursor(session.world3, id, mode);
    W3.cursorSetShow(session.world3, 1);
    game.cursorType = session.world3.cur[W3.CUR.TYPE] & 0xff;
    cursor = game.cursorType === 1 ? 'armed' : 'downgraded';
  }
  session.effects.push({
    type: 'useItemMode', mapId: session.mapId, itemId: id, mode,
    cursorType: game.cursorType, cursor, elementFunc: true, visible: true, via,
  });
  return session.snapshot();
}

// ---- the four drivers ----

/* QuickMenu_MergeDisasmSuc @0x87d94: first-slot lookup @0x697fc, then
 *  setItemCursor + changeItem (@0x36174 -> changeUseItem, TYPE:=1).
 *  This runs before the result notice owns the frame; it must not run the
 *  ordinary USE driver's setUseItemMode/SetElementFunc/visibility tail.
 *  Native sel=-1 reads bag[-1] (unmodelled adjacent memory). Keep that
 *  selection, record it, and downgrade the cursor without inventing an arm. */
/**
 * @param {any} session
 * @param {any} result
 */
function selectItemResultRoP3(session, result) {
  const game = session.game;
  const selection = result < 0 ? -1 : game.itemSlots.indexOf(result);
  const item = selection < 0 ? -1 : game.itemSlots[selection];
  if (session.world3) W3.cursorSetItemCursor(session.world3, item, selection);
  if (selection < 0) {
    if (game.cursorType === 1) game.cursorType = 0;
    session.effects.push({ type: 'itemResultUnavailable', mapId: session.mapId, result, selection, via: 'MergeDisasmSuc@0x87d94:bag[-1]' });
    return selection;
  }
  changeUseItemRoP3(game, item); // count==1 keeps the previous using character
  if (session.world3) {
    W3.cursorSetItemCursor(session.world3, item, selection);
    session.world3.cur[W3.CUR.TYPE] = 1; // Cursor_changeItem @0x3619c
  }
  game.cursorType = 1;
  return selection;
}

/* USE: the item-leaf confirm on a slot — `changeUseItem @0x4f6d4` arm +
 *  `setUseItemMode @0x69ca8` cursor; NO table, NO popup. The script trigger 2
 *  (`inspect`/OnMsgEventOkKey) + the cond-12 gate downstream are what the arm
 *  enables. */
/**
 * @param {any} session
 * @param {any} slot
 * @param {any} cap
 */
export function useItemSlotRoP3(session, slot, cap) {
  requireIdle(session, 'useItemSlot @0x4f6d4');
  const game = requireGame(session);
  requireCap(cap);
  if (!Number.isInteger(slot) || slot < 0 || slot >= game.itemSlots.length) {
    throw new RangeError(`rop3 USE changeUseItem @0x4f6d4: slot ${String(slot)} outside 0..${game.itemSlots.length - 1}`);
  }
  const type = game.itemSlots[slot];
  if (!Number.isInteger(type)) {
    throw new Error(`rop3 USE changeUseItem @0x4f6d4: slot ${slot} is empty`);
  }
  changeUseItemRoP3(game, type);
  setUseItemModeRoP3(session, 'use');
  // [P3-C11] Cursor_changeItem @0x36174 tail on the live block: ITEM=type, SLOT=slot, TYPE:=1.
  if (session.world3) {
    W3.cursorSetItemCursor(session.world3, type, slot);
    session.world3.cur[W3.CUR.TYPE] = 1;
    game.cursorType = 1;
  }
  session.effects.push({ type: 'useItem', mapId: session.mapId, slot, itemId: type, via: 'leaf-confirm' });
  return session.snapshot();
}

/* MERGE (assignment PROVISIONAL `@0x69e7c`). `rows` = the HELD item's four
 *  mix-slot recipe rows (`Item_setMergedItem @0x6a04c` 4-mix-byte items; the
 *  4-halfword pair check @0x69e98/@0x69eac/@0x69ec0/@0x69ed4 walks them in
 *  slot order) — each {in0,in1,results[]} or null for an absent slot.
 *  getMixedOtherIdx @0x6a7d8 returns in1 if in0==held, otherwise in0; the
 *  first partner match wins, without consulting the partner's mix slots.
 *  A missing/empty rows array throws (blank path
 *  fails closed). On no-match: nothing is removed, no notice is published
 *  (merge-fail sink @0x87ef0 UNLOCATED) — returns {merged:false}.
 *  Removals are slot-exact `removeItemAt` @0x695dc x2, HIGHEST slot first so
 *  the @0x69630 shift-down never perturbs the second index (consume-scan
 *  disposition OPEN). Inserts @0x69f8c/@0x69fb0 are presence-gated by the
 *  results filter; a full-bag insert THROWS here (only @0x69e28 is pinned
 *  return-ignored). Notify @0x87d94 + popup tail @0x69ce8 (item acquisition,
 *  `strb (r0-1)` @0x69d0c -> type 0) + m0 tail `setMissionSwitch(0,1)`. */
/**
 * @param {any} session
 * @param {any} slotHeld
 * @param {any} slotPartner
 * @param {any} rows
 * @param {any} cap
 */
export function mergePairRoP3(session, slotHeld, slotPartner, rows, cap) {
  requireIdle(session, 'mergePair @0x69e7c');
  const game = requireGame(session);
  requireCap(cap);
  for (const [label, slot] of [['held', slotHeld], ['partner', slotPartner]]) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= game.itemSlots.length) {
      throw new RangeError(`rop3 MERGE @0x69e7c: ${label} slot ${String(slot)} outside 0..${game.itemSlots.length - 1}`);
    }
  }
  if (slotHeld === slotPartner) {
    throw new RangeError(`rop3 MERGE @0x69e7c: two distinct slots required, got ${slotHeld},${slotPartner}`);
  }
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 4) {
    throw new TypeError('rop3 MERGE @0x69e7c: the held item\'s mix-slot rows (<=4) are required (pair table unlocated — a blank path fails closed)');
  }
  const typeHeld = game.itemSlots[slotHeld];
  const typePartner = game.itemSlots[slotPartner];
  if (!Number.isInteger(typeHeld) || !Number.isInteger(typePartner)) {
    throw new Error(`rop3 MERGE @0x69e7c: empty slot (${slotHeld}=${String(typeHeld)}, ${slotPartner}=${String(typePartner)})`);
  }
  let row = null;
  for (const r of rows) { // @0x6a7d8 other-input rule, then @0x69e98..0x69ed4
    if (r && (r.in0 === typeHeld ? r.in1 : r.in0) === typePartner) { row = r; break; }
  }
  if (!row) return { merged: false, held: typeHeld, partner: typePartner };
  if (!Array.isArray(row.results)) {
    throw new TypeError('rop3 MERGE @0x69e7c: matched row results[] required (insert order/count OPEN — a blank path fails closed)');
  }
  const outputs = row.results.filter(/** @param {any} t */ (t) => Number.isInteger(t) && t >= 0);
  // @0x69f18..0x69f30: a matched slot with both results -1 takes the same
  // state-4 failure sink, before consuming either input or awarding m0.
  if (outputs.length === 0) return { merged: false, held: typeHeld, partner: typePartner };
  removeItemAtRoP3(game, Math.max(slotHeld, slotPartner));
  removeItemAtRoP3(game, Math.min(slotHeld, slotPartner));
  for (const t of outputs) {
    if (!insertItemRoP3(game, t, cap)) {
      throw new Error(`rop3 MERGE @0x69f8c insert: bag full inserting ${t} (merge insert-full disposition unpinned — failing closed, only @0x69e28 ignores the return)`);
    }
  }
  const primary = outputs.length > 0 ? outputs[outputs.length - 1] : -1;
  const selection = selectItemResultRoP3(session, primary);
  session.effects.push({ type: 'itemNotify', mapId: session.mapId, notice: 'merge', via: '@0x87d94' });
  setMissionSwitchRoP3(game, 0, 1); // m0 tail `mov r0,#0 @0x69fd4` + `bl @0x4eda4 @0x69fe4`
  session.effects.push({ type: 'missionSwitch', mapId: session.mapId, id: 0, value: 1, via: 'merge-m0' });
  session.effects.push({
    type: 'combine', mapId: session.mapId, consumed: [typeHeld, typePartner], result: primary, via: 'merge-69e7c',
  });
  // Item_setNotifyItem(1, result0) @0x69f98, result1 parked in _iMixedItem
  // @0x69fc4 (or notified at once when result0 is absent, @0x69ff0); the next
  // OK runs Item_checkGetItemList @0x69d2c -> the second notice.
  openItemNotices(session, outputs);
  return { merged: true, held: typeHeld, partner: typePartner, result: primary, selection, snapshot: session.snapshot() };
}

/** ROP3-B27 full-bag guard: only a full two-output bag can lose an item.  @param {any} session @param {any} game @param {any} slot @param {any} row @param {any} cap @param {any} options*/
function isFullBagDisasmBlocked(session, game, slot, row, cap, options) {
  if (game.itemSlots.length - 1 + row.outputs.length <= cap) return false;
  return applyRoP3Patch(options?.policy ?? session?.patchPolicy ?? null, 'ROP3-B27', 'items:disassembleFullBag', { slot, len: game.itemSlots.length, outputs: row.outputs.length });
}

/* DISASSEMBLE (assignment PROVISIONAL `@0x69dd4`). `row` = {id, outputs[]}
 *  (optionally parentItem) from the ITEM's `disAsm` table index — a missing
 *  row throws (the mixCount @0x6a830 source is host data; a blank path fails
 *  closed). Negative item -> fail notice sink (r0=5, @0x69e6c-@0x69e78) and
 *  NOTHING else. Parent consume is slot-exact (consume scan OPEN — the
 *  confirmed slot is the only proven index). The insert loop @0x69e18/@0x69e28
 *  IGNORES the insert return: full-bag outputs drop silently (pack-1 D3
 *  shape). Notify @0x87d94 + popup tail @0x69ce8 + m1 `setMissionSwitch(1,1)`
 *  (@0x69e5c/@0x69e68). mixCount counts col1/col2 -> 1..2 outputs. */
/**
 * @param {any} session
 * @param {any} slot
 * @param {any} row
 * @param {any} cap
 * @param {any} options
 */
export function disassembleSlotRoP3(session, slot, row, cap, options = {}) {
  requireIdle(session, 'disassembleSlot @0x69dd4');
  const game = requireGame(session);
  requireCap(cap);
  if (!Number.isInteger(slot) || slot < 0 || slot >= game.itemSlots.length) {
    throw new RangeError(`rop3 DISASM @0x69dd4: slot ${String(slot)} outside 0..${game.itemSlots.length - 1}`);
  }
  if (!row || !Number.isInteger(row.id) || row.id < 0 || !Array.isArray(row.outputs)) {
    throw new TypeError('rop3 DISASM @0x69dd4: disasm row {id,outputs[]} is required (mixCount @0x6a830 source — a blank path fails closed)');
  }
  const type = game.itemSlots[slot];
  if (type < 0 || !Number.isInteger(type)) {
    // @0x69dd8 subs + @0x69e6c fail sink (notice id 5 pinned; RTGM mapping OPEN)
    session.effects.push({ type: 'itemNotice', mapId: session.mapId, notice: 5, via: '@0x87ef0-fail-sink' });
    return { disassembled: false, notice: 5, snapshot: session.snapshot() };
  }
  if (row.parentItem !== undefined && row.parentItem !== null && row.parentItem !== type) {
    throw new Error(`rop3 DISASM @0x69dd4: row ${row.id} belongs to item ${row.parentItem}, not ${type}`);
  }
  const outputs = row.outputs.filter(/** @param {any} t */ (t) => Number.isInteger(t) && t >= 0);
  if (outputs.length < 1 || outputs.length > 2) {
    throw new RangeError(`rop3 DISASM @0x69dd4: row ${row.id} has ${outputs.length} present outputs (mixCount @0x6a830 counts col1/col2 — 1..2)`);
  }
  if (isFullBagDisasmBlocked(session, game, slot, row, cap, options)) {
    return { disassembled: false, notice: 5, outputs: [], fullBag: true, slots: game.itemSlots.slice(), snapshot: session.snapshot() };
  }
  removeItemAtRoP3(game, slot);
  for (const t of outputs) {
    insertItemRoP3(game, t, cap); // return IGNORED per @0x69e28: full-bag drops silent
  }
  // getItemIdxDisAsm @0x6a824/0x6a828 returns s8, unlike the u8 insertion
  // and popup draw. Preserve -125/-110 for rows producing 131/146, and the
  // last output even when a full bag silently dropped that insertion.
  const primary = (outputs[outputs.length - 1] << 24) >> 24;
  const selection = selectItemResultRoP3(session, primary);
  session.effects.push({ type: 'itemNotify', mapId: session.mapId, notice: 'disasm', via: '@0x87d94' });
  setMissionSwitchRoP3(game, 1, 1); // m1 tail `mov r0,#1 @0x69e5c` + `bl @0x4eda4 @0x69e68`
  session.effects.push({ type: 'missionSwitch', mapId: session.mapId, id: 1, value: 1, via: 'disasm-m1' });
  session.effects.push({
    type: 'disassemble', mapId: session.mapId, disasmId: row.id,
    consumed: type, outputs: outputs.map(/** @param {any} t */ (t) => t & 0xff), via: 'disasm-69dd4',
  });
  // Item_setNotifyItem(count, output0) @0x69e58: _cntGetItem = count-1; each OK
  // then notifies output[count - remain] (Item_checkGetItemList @0x69d60-0x69d98).
  openItemNotices(session, outputs);
  return { disassembled: true, consumed: type, outputs, result: primary, selection, snapshot: session.snapshot() };
}

/* TRANSFER = `QuickMenu_PassKey @0x89364`: `setUseChar` (`bl @0x4cb18`),
 *  `setUseItemMode` (`bl @0x69ca8 @0x89368`), m2 item-pass (`mov r0,#2 +
 *  bl @0x4eda4 @0x8936c-@0x89374`). Disarmed takes the fail sink
 *  (`mov r0,#0; b @0x87ef0 @0x89390-@0x8939c`): notice 0, NO char write, NO
 *  setUseItemMode, NO m2. The disarmed GUARD itself is inferred at the sink
 *  (the branch test is not in the words) — PROVISIONAL, and it fails closed. */
/**
 * @param {any} session
 * @param {any} charId
 */
export function transferPassKeyRoP3(session, charId) {
  requireIdle(session, 'transferPassKey @0x89364');
  const game = requireGame(session);
  if (!Number.isInteger(charId) || charId < -128 || charId > 127) {
    throw new RangeError(`rop3 TRANSFER PassKey @0x89364: expected signed actor id -128..127, got ${String(charId)}`);
  }
  if (!Number.isInteger(game.useData[0]) || game.useData[0] < 0) {
    session.effects.push({ type: 'itemNotice', mapId: session.mapId, notice: 0, via: '@0x87ef0-fail-sink' });
    return { transferred: false, notice: 0, snapshot: session.snapshot() };
  }
  game.useDataChar = charId; // GameData_setUseChar @0x4cb18 (cond-7's cell)
  session.effects.push({ type: 'useChar', mapId: session.mapId, charId, via: 'passkey' });
  setUseItemModeRoP3(session, 'passkey');
  setMissionSwitchRoP3(game, 2, 1); // m2 @0x8936c-@0x89374
  session.effects.push({ type: 'missionSwitch', mapId: session.mapId, id: 2, value: 1, via: 'passkey-m2' });
  return { transferred: true, charId, snapshot: session.snapshot() };
}
