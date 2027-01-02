// @ts-check
/* RoP2 (game pack 2) in-game ITEM leaf — the native `ItemMenu_*` /
 *  `ItemPop_*` / `Item_*` state machine and the CharSelMenu transfer picker,
 *  instruction for instruction (libroomofprey2.arm32). Pure: the functions
 *  mutate the menu owner's state object and return a verdict; the host runs
 *  the bag verbs the verdict names. Golden vectors: the Unicorn run of the
 *  real code in tests/fixtures/rop2-parity-items-menus/itemmenu-vectors.json
 *  (tools/rop-audit/rop2-itemmenu-cpu.py).
 *
 *  Native globals mirrored on the owner state:
 *   sel          _itemMenu[0]            (6x2 grid, total 12 — ItemMenu_init @0x58850)
 *   itemState    _itemMenuState 0..4     (0 browse, 1 ItemPop, 2 merge pick,
 *                                          3 merge failed, 4 disassembly refused)
 *   popupSel     _itemPopup[0]           (1 row x 4 cols — initItemPopupList @0x57760)
 *   popupSlot    _itemPopupEnable[0]     (the slot the ItemPop opened on)
 *   mergeCount   _itemPopupEnable[1]     (setMergedItem @0x573b4)
 *   popupDisAsm  _itemPopupEnable[2]     (ItemData_getDisAsmIdx @0x57708)
 *   transferFlag _itemPopupEnable[3]     (-2 when no passable char @0x57748)
 *   mergeIdx     _itemMergeIdx[9]        (partner / result0 / result1 x 3)
 *   warningText  _iWarningText           (6 after a merge, -1 once the notify closes)
 *   cntGetItem   _cntGetItem, mixedItem _iMixedItem, notifyItem = the open
 *                _evtNtPopup type-0 param (null = closed)
 *   charSel/charTotal  _charMenu[0]/[1] while the CharSelMenu picker owns keys.
 *
 *  Key codes are the native ones (MenuFrame_isOkKey @0x6132c: -5/'5';
 *  isCancelKey @0x61340: -16; UP -1/'2', DOWN -2/'8', LEFT -3/'4', RIGHT
 *  -4/'6'; digits 0x30..0x39, '*' 0x2a, '#' 0x23).
 */

/**
 * Decomposition: implementation lives in `./item-menu/` submodules; this
 * facade is the canonical public entrypoint and re-exports the exact
 * original public names (signatures and behaviour unchanged).
 */

export {
  ITEM_BAG_SLOTS, countAll, getCountDisAsm, getDisAsmIdx, getItemIdxDisAsm, getMixIdx,
  getMixedOtherIdx, getMixedResultIdx, inZone, insertItem, itemGet, keyLeftRight,
  keyUpDown, nativeBag, removeItem, shiftCurSel3, shiftRow,
} from './item-menu/shared.js';
export { itemLeafInit } from './item-menu/actions.js';
export { itemLeafKey, itemLeafTouch } from './item-menu/input.js';
