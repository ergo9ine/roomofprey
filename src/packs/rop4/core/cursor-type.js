// @ts-check
/** Pack-4 cursor TYPE cells the in-game HUD changes: `Cursor::ChangeCursor(bool) 0x5e360` (GameFrame::ChangeCursorType 0x949b8, the hand /
 *  item switch of the side bar comps 6 / 7), `Cursor::ChangeHandCursor 0x5e348` (SetDeliveryUI 0x94924 drops an item the bag lost),
 *  `Cursor::IsItemCursor 0x5e404`, `Cursor::GetCursorItemIdx 0x5e680`.  Replayed against the shipped routines under Unicorn
 *  (tools/rop-audit/rop4-ui-hud2-cpu.py `item_*` -> tests/rop4-parity-ui-hud2.test.js).
 *
 *  Cells of the Cursor object: [+0x14] type (0 hand, 1 item, 2 foot / map edge arrow), [+0x18] s16 the item the cursor holds (-1 none;
 *  a SEPARATE cell from GameData's use item [gd+0x1852]), [+0x1c] the type the foot arrow came from (0x64 = none), [+0x24] the draw
 *  gate (Cursor::SetShow).  Pure over `c = { type, item, show, footPrev }`.
 */

/** Cursor::IsItemCursor 0x5e404: type 1, or the foot arrow raised over an item cursor ([+0x1c] == 1). */
/**
 * @param {any} c
 * @returns {any}
 */
export function isItemCursor4(c) {
  if (c.type === 1) return true;
  return c.type === 2 && c.footPrev === 1;
}

/** Cursor::ChangeCursor(dir) 0x5e360: hand <-> item (a modulus of 2 only while the cursor holds an item), ignored while hidden or on the foot arrow. */
/**
 * @param {any} c
 * @param {any} dir
 * @returns {any}
 */
export function changeCursor4(c, dir = false) {
  if (!c.show || c.type === 2) return c;
  const m = c.item === -1 ? 1 : 2; // 0x5e388 / 0x5e38c
  c.type = dir ? ((c.type + 1) & 0xff) % m : (((c.type - 1 + m) % m) + m) % m; // 0x5e398 / 0x5e3d4 (idivmod, a non-negative sum)
  return c;
}

/** Cursor::ChangeHandCursor 0x5e348: the cursor forgets its item and becomes the hand (SetCursorMot(0, 0, 0) stores the type). */
/**
 * @param {any} c
 * @returns {any}
 */
export function changeHandCursor4(c) {
  c.item = -1;
  c.type = 0;
  return c;
}
