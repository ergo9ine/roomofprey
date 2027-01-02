// @ts-check
/* RoP2 menu — split module: item-leaf.js. See ../menu.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} MenuDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} MenuPlan - a describeRoP2MenuDraw result.
 * @typedef {Record<string, any>} MenuAssets - banks/sprites/spriteImages/font surfaces for paintRoP2Menu.
 * @typedef {Record<string, any>} MenuContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} MenuSnapshot - session snapshot (inventory, mapId, gameFrameCount).
 * @typedef {Record<string, any>} MenuExtra - optional VM-side leaf state.
 * @typedef {Record<string, any>} MenuState - the live UI-model menu snapshot (open/tab/sel/...).
 */

import { rop2MenuText, itemSlotType } from './element.js';
import { ROP2_LEAF_GEOMETRY } from './geometry.js';
/**
 * ItemMenu browse state: an explicit itemState wins, else popupOpen stands
 * for the ItemPop (1), else a merge pick stands (2), else browse (0).
 * @param {MenuState} menu
 * @returns {number}
 */
function resolveItemLeafState(menu) {
  if (menu.itemState !== undefined && menu.itemState !== null) return menu.itemState;
  if (menu.popupOpen) return 1;
  if (menu.mergeFirst !== null && menu.mergeFirst !== undefined) return 2;
  return 0;
}

/**
 * ItemPop_drawWarningText at 0x57440 (the ItemMenu_Render state switch
 * at 0x58774): state 2 -> T_GM[9], 3 -> T_GM[7], 4 -> T_GM[13], state 0 with
 * _iWarningText != -1 -> T_GM[_iWarningText] (6 after a merge).
 * @param {MenuState} menu
 * @param {number} itemState
 * @returns {number | null}
 */
function resolveItemWarningId(menu, itemState) {
  if (itemState === 2) return 9;
  if (itemState === 3) return 7;
  if (itemState === 4) return 13;
  if (itemState === 0 && Number.isInteger(menu.warningText) && menu.warningText !== -1) return menu.warningText;
  return null;
}

/**
 * Shared context for the item-leaf section builders.
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g ROP2_MENU_GEOMETRY
 * @returns {Record<string, any>}
 */
function createItemLeafContext(menu, snap, content, g) {
  const slots = Array.isArray(snap?.inventory) ? snap.inventory : [];
  // _itemMenu[0] as the guest holds it: the cursor may stand on slot 12
  // after a two-result merge (ItemMenu_KeyPressed @0x58b18 add #1) — it is
  // drawn one row below the grid and selects no cell.
  const sel = Number.isInteger(menu.sel) ? menu.sel : 0;
  // drawItemNameBox @0x58358 / drawDscBox @0x582bc read Item_getItem(_itemMenu[0]).
  let cur = -1;
  if (Number.isInteger(menu.curItemType)) cur = menu.curItemType;
  else if (sel >= 0 && sel < slots.length) cur = itemSlotType(slots[sel]);
  const curItem = cur >= 0 ? content?.itemById?.get(cur) : null;
  return {
    menu, content, g, slots, sel, cur, curItem,
    itemState: resolveItemLeafState(menu),
    grid: g.grid,
    item: ROP2_LEAF_GEOMETRY.item,
  };
}

/**
 * The fixed 12-slot 6x2 grid cells (ItemMenu_drawBg 0x583e8).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushItemGridCells(draws, ctx) {
  const { menu, content, slots, sel, itemState, grid, item } = ctx;
  for (let n = 0; n < item.slots; n += 1) {
    const col = n % grid.cols;
    const row = Math.floor(n / grid.cols);
    const x = grid.x0 + col * grid.step; // 53, 77, 101, 125, 149, 173
    const y = grid.y0 + row * grid.step; // 129, 153
    const selected = n === sel;
    if (selected) draws.push({ kind: 'cell-sel-art', bank: 'CMENU', child: grid.frameChild, x, y, anchor: 9 }); // 0x58648 REPLACES the rect
    else draws.push({ kind: 'cell', x, y, size: grid.cell, radius: grid.radius, rgb: grid.cellRgb, alphaPct: grid.cellAlphaPct }); // 0x584f4
    const alphaPct = selected ? item.icon.alphaSelectedPct : item.icon.alphaNormalPct; // 0x58524 #0x32 / 0x58668 #0x64
    const type = n < slots.length ? itemSlotType(slots[n]) : -1;
    if (type >= 0) {
      // ItemData_DrawItemIcon @0x567b8: Gbm child = the item TYPE itself.
      draws.push({ kind: 'slot-icon', bank: 'I', child: content?.itemById?.get(type)?.iconIdx ?? type, cx: x + item.icon.dx, cy: y + item.icon.dy, anchor: item.icon.anchor, alphaPct }); // 0x58548 Item_DrawItemIcon2 (alphaPct is the native percent; DM_change255Alpha @0x34b04 converts)
    } else {
      draws.push({ kind: 'slot-icon', bank: 'GMEM', child: item.empty.child, cx: x + item.icon.dx, cy: y + item.icon.dy, anchor: item.icon.anchor, alphaPct }); // empty: 0x579c0 _cGMImage child 0
    }
    // ItemPop_isSelectedMergeItem @0x5723c: state 2 AND the ItemPop slot.
    if (itemState === 2 && menu.mergeFirst === n) draws.push({ kind: 'merge-glow', bank: 'CMENU', child: grid.mergeChild, x, y, anchor: 9, alpha255: 0xc8 }); // 0x58584..0x585fc GM_DrawEffect BYTE (0xc8=200 is itself proof: percent slots never exceed 100)
  }
}

/**
 * Name plate + description box for the cursor item.
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushItemNamePlate(draws, ctx) {
  const { content, g, curItem } = ctx;
  draws.push({ kind: 'name-plate', ...g.nameBox, text: curItem ? curItem.name : rop2MenuText(content, g.tgm.emptySlot) }); // 0x58304; empty -> T_GM[0]
  draws.push({ kind: 'dsc-box', y: g.dscBox.y }); // drawItemDscBox(346) 0x58694
  if (curItem?.dsc) draws.push({ kind: 'desc', x: ROP2_LEAF_GEOMETRY.dscBox.textX, y: g.dscBox.y + ROP2_LEAF_GEOMETRY.dscBox.textYOffset, width: ROP2_LEAF_GEOMETRY.dscBox.textWidth, color: '#ffffff', text: curItem.dsc }); // drawDscBoxFrameText(0,346,dsc,1)
}

/**
 * The single selection cursor (ItemMenu_Render at 0x58700), hidden while the
 * popup stands (state 1).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushItemCursor(draws, ctx) {
  const { grid, itemState, sel } = ctx;
  if (itemState === 1) return;
  // ItemMenu_Render @0x58730..0x5875c: smull 0x2aaaaaab = sel / 6 (C), sel % 6.
  const row = Math.trunc(sel / grid.cols);
  const col = sel - row * grid.cols;
  draws.push({ kind: 'cell-cursor', bank: 'CMENU', child: grid.cursorChild, x: grid.x0 + ROP2_LEAF_GEOMETRY.item.cursor.dx + grid.step * col, y: grid.y0 + ROP2_LEAF_GEOMETRY.item.cursor.dy + grid.step * row, anchor: 9 }); // ItemMenu_Render 0x58758/0x5875c
}

/**
 * The ItemPop action band (drawItemPopup 0x574c0), state 1 only.
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushItemPopup(draws, ctx) {
  const { menu, content, g, itemState } = ctx;
  if (itemState !== 1) return;
  draws.push({ kind: 'popup-frame', x: 0, y: g.popup.y, w: g.popup.frameW, h: g.popup.frameH, alphaPct: 0x64, mode: 2, edge: g.popup.edge, body: g.popup.body });
  const labels = [g.tgm.use, g.tgm.combine, g.tgm.disassemble, g.tgm.transfer];
  for (let i = 0; i < 4; i += 1) {
    const colX = i * g.popup.colW;
    // drawItemPopup @0x5754c: the dead transfer column is tested FIRST —
    // grey 0x2f2f2f, no cursor box (@0x575cc..0x575e0).
    if (i === 3 && menu.transferDisabled) {
      draws.push({ kind: 'popup-label', x: g.popup.textX0 + colX, y: g.popup.textY, text: rop2MenuText(content, labels[i]), color: '#2f2f2f' });
      continue;
    }
    const selected = i === menu.popupSel;
    if (selected) draws.push({ kind: 'popup-cursor', x: g.popup.labelX + colX, y: g.popup.cursorY, w: g.popup.boxW, h: g.popup.boxH, rgb: '#7b7e6e', alphaPct: 0x64 }); // 0x5762c: (elem.x-2+29i, elem.y+3)
    draws.push({ kind: 'popup-label', x: g.popup.textX0 + colX, y: g.popup.textY, text: rop2MenuText(content, labels[i]), color: selected ? '#ffffff' : '#6e6e6e' }); // 0x57554: left-anchored at elem.x + 29i
  }
}

/**
 * The warning band (ItemPop_drawWarningText at 0x57440): the band is
 * drawBackLine at 0x573e8 = drawPopupFrame_XYWH(0, popup.y, W, 0x18, mode 2,
 * 0x3c); the text is centred at (CX, popup.y + 8) in the current colour.
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushItemWarning(draws, ctx) {
  const { menu, content, g, itemState } = ctx;
  const warning = resolveItemWarningId(menu, itemState);
  if (warning === null) return;
  draws.push({ kind: 'popup-frame', x: 0, y: g.popup.y, w: g.popup.frameW, h: 0x18, alphaPct: 0x3c, mode: 2, edge: g.popup.edge, body: g.popup.body, band: 'warning' });
  draws.push({ kind: 'text', text: rop2MenuText(content, warning), x: 120, y: g.popup.y + 8, anchor: 1, color: '#ffffff', band: 'warning' });
}

/** ItemMenu_drawBg 0x583e8 + ItemMenu_Render 0x58700: fixed 12-slot 6x2 grid,
 *  NO paging; per-cell bg, centre-anchored icon, single cursor.
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {any} g ROP2_MENU_GEOMETRY
 * @returns {MenuDrawOp[]}
 */
function itemLeafDraws(menu, snap, content, g) {
  const ctx = createItemLeafContext(menu, snap, content, g);
  /** @type {MenuDrawOp[]} */ const draws = [];
  pushItemGridCells(draws, ctx);
  pushItemNamePlate(draws, ctx);
  pushItemCursor(draws, ctx);
  pushItemPopup(draws, ctx);
  pushItemWarning(draws, ctx);
  // EventMgr_drawEvtPopup(0x3c) @0x587b0 while the item notify stands (type
  // 0, param = the item): painted by the host with the acquisition plan.
  if (Number.isInteger(menu.notifyItem)) draws.push({ kind: 'evt-popup', type: 0, itemId: menu.notifyItem & 0xff, alphaPct: 0x3c });
  return draws;
}

export { itemLeafDraws };
