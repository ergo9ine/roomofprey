// @ts-check
import { NATIVE_MENU, slotPos, isEmptyType } from './shared.js';

/**
 * Side-effect-free tab-availability query over a menu snapshot (same
 * choice-reference rule as the owner above, for host checks that only
 * hold a snapshot): forbidden tabs 0/3/4 in an open reference menu.
 */
export function choiceTabAvailable(/** @type {any} */ menuSnap, /** @type {any} */ tab) {
  if (!menuSnap || menuSnap.open !== true) return true;
  if (menuSnap.choiceRef !== true) return true;
  return tab === 1 || tab === 2;
}

/**
 * Pure render plan: exact asset child/anchor/label vectors for the
 * first slice. Never touches canvas/DOM; the painter consumes it.
 * `extra` carries host-resolved { transferList, transferDisabled,
 * transferOpen, mergeFirst } so the plan stays snapshot-pure.
 */

export function buildNativeMenuPlan(/** @type {any} */ menuSnap, /** @type {any} */ snap, /** @type {any} */ catalogs, /** @type {any} */ extra = {}) {
  if (!menuSnap?.open) return null;
  const slots = Array.isArray(snap?.inventory) ? snap.inventory : [];
  const transferOpen = extra.transferOpen === true;
  const list = Array.isArray(extra.transferList) ? extra.transferList : [];
  /** @type {any} */
  const plan = {
    tab: menuSnap.tab,
    leaf: menuSnap.leaf,
    overview: menuSnap.leaf !== true,
    bagSel: menuSnap.bagSel,
    popupOpen: menuSnap.popupOpen === true && !transferOpen,
    popupSel: menuSnap.popupSel,
    mergeFirst: extra.mergeFirst ?? null,
    transferPage: menuSnap.transferPage,
    transferSel: menuSnap.transferSel,
    transferOpen,
    transferDisabled: extra.transferDisabled === true,
    transferTotal: list.length,
    transferPages: Math.max(1, Math.ceil(list.length / 5)),
    notice: menuSnap.notice,
    slots: [],
    transfer: null,
    quit: menuSnap.tab === 4 && menuSnap.leaf !== true
      ? { rows: NATIVE_MENU.quit.textIds.map((/** @type {any} */ textId, /** @type {any} */ index) => ({ index, textId })) }
      : null,
  };
  if (menuSnap.tab === 0 && !transferOpen) {
    for (let s = 0; s < 15; s++) {
      const type = s < slots.length ? slots[s] : -1;
      plan.slots.push({
        slot: s, ...slotPos(s),
        type: isEmptyType(type) ? null : type,
        occupied: !isEmptyType(type),
      });
    }
  }
  if (transferOpen) {
    plan.transfer = {
      page: menuSnap.transferPage,
      sel: menuSnap.transferSel,
      rows: list.slice(menuSnap.transferPage * 5, menuSnap.transferPage * 5 + 5).map((/** @type {any} */ entry, /** @type {any} */ r) => ({
        row: entry.row,
        profile: entry.profile,
        index: menuSnap.transferPage * 5 + r,
        rowY: NATIVE_MENU.transfer.y0 + 21 * r,
        selected: (menuSnap.transferPage * 5 + r) === (menuSnap.transferPage * 5 + menuSnap.transferSel),
      })),
    };
  }
  return plan;
}
