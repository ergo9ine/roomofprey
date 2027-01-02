// @ts-check
/* Extracted from ../quick-menu.js; see that facade for the native citations. Behaviour unchanged. */
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import { inZone } from '../item-menu.js';
import { keyPressed } from './keys.js';
import { bagByte, itemAt, quickPolicy, s16 } from './shared.js';
/**
 * @typedef {Record<string, any>} QuickMenuState
 * @typedef {Record<string, any>} QuickMenuOut
 * @typedef {Record<string, any>} QuickMenuWorld
 * @typedef {Record<string, any>} QuickMenuContent
 * @typedef {{ invenAt: (mark: number) => any, cmdAt: (label: number, type: number) => any }} QuickRenderHelpers
 */

/* QuickMenu_checkLeftRight @0x6e7e8. */
/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @param {QuickMenuOut} out
 * @returns {boolean}
 */
function checkLeftRight(st, x, y, out) {
  const { cx, cy } = st.lcd;
  const ry = st.q[5] === 3 ? cy + 0x43 : cy + 0xe;
  if (inZone(x, y, cx - 0x38, ry, 0xe, 0xe)) { keyPressed(st, -3, out); return true; }
  if (inZone(x, y, cx + 0x2a, ry, 0xe, 0xe)) { keyPressed(st, -4, out); return true; }
  return false;
}

/* QuickMenu_checkOkMenu @0x6e72c. */
/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
function checkOkMenu(st, x, y) {
  const { cx, cy } = st.lcd;
  return inZone(x, y, cx + 0x3a, st.q[5] === 3 ? cy + 0x45 : cy + 0x10, 0x1a, 0xc);
}

/* QuickMenu_checkEtcSpace @0x6e4ec: the dead band around the panel. */
/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
function checkEtcSpace(st, x, y) {
  const { cx, cy, w } = st.lcd;
  const s = st.q[5];
  if (s < 0 || s > 3) return false;
  if (s === 3) {
    const top = cy - 0x5b;
    return inZone(x, y, 0, 0, w, top) || inZone(x, y, 0, top, cx - 0x54, 0x9e)
      || inZone(x, y, cx + 0x53, top, cx - 0x54, 0x9e) || inZone(x, y, 0, cy + 0x52, w, top);
  }
  const top = s === 1 ? cy - 0x1e : cy - 0x27;
  const side = s === 1 ? 0xb : 0x1d;
  return inZone(x, y, 0, 0, w, top) || inZone(x, y, 0, cy + 0x20, w, cy - 0x29)
    || inZone(x, y, 0, top, cx - 0x2f, side) || inZone(x, y, cx + 0x2f, top, cx - 0x2f, side);
}

/* MainFrame_setTouchPoint @0x5be18: a tap (logical LCD coords) is parked
 *  in `_tPointX/_tPointY` — ignored while one is still pending (x > 0) — and
 *  the NEXT QuickMenu_Render hands it to checkTouchPoint (@0x70cd8, gated by
 *  MainFrame_isTouchState @0x5bf60 = tPointX >= 0). A frame spent on a touch
 *  scroll step drops it (Quick_checkLoop → MainFrame_initTouchPoint). */
/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @param {any} [opts]
 * @returns {boolean}
 */
export function rop2QuickMenuTap(st, x, y, opts = null) {
  if (!st.open) return false;
  if (st.touch[0] > 0) return false;
  if (st.touch[0] === 0 && applyRoP2Patch(quickPolicy(st, opts), 'ROP2-B17', 'MainFrame_setTouchPoint:reject-zero-x-overwrite', { touchX: st.touch[0] })) {
    return false;
  }
  st.touch = [s16(x), s16(y)];
  return true;
}

/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @param {QuickMenuOut} out
 * @param {(k: number) => any} post
 * @returns {void}
 */
function touchInvenOrMerge(st, x, y, out, post) {
  const { cx, cy } = st.lcd;
  if (checkOkMenu(st, x, y)) { post(-5); return; }
  if (checkLeftRight(st, x, y, out)) return;
  for (let k = 1; k <= 9; k += 1) { // @0x6ea80 (r5=1 @0x6ea50; the ble @0x6eac8 falls through only past k=9, so all nine drawn cells are zones)
    if (!inZone(x, y, cx - 0x5e + 0x15 * (k - 1), cy - 8, 0x14, 0x14)) continue;
    if (k === 5) post(-5); // @0x6ed2c
    else st.loop = k - 5; // @0x6eac0 strb _iQuickLoopCnt
  }
  if (st.q[5] === 1 && inZone(x, y, cx - 0x2f, cy - 0x1e, 0x5e, 0x13)) {
    const byteItem = bagByte(st, st.q[1]);
    const hwItem = itemAt(st, st.q[1]);
    const useHw = (byteItem !== -1) !== (hwItem !== -1)
      && applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'QuickMenu_checkTouchPoint:halfword-item-check', { slot: st.q[1], byteItem, hwItem });
    if ((useHw ? hwItem : byteItem) !== -1) post(-1); // @0x6ed5c
  }
  if (inZone(x, y, cx - 0x2f, cy - 0x28, 0x5e, 8)) post(-16); // @0x6eae0
}

/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @param {(k: number) => any} post
 * @returns {void}
 */
function touchMainCmd(st, x, y, post) {
  const { cx, cy } = st.lcd;
  if (checkOkMenu(st, x, y)) { post(-5); return; }
  if (inZone(x, y, cx - 0x2f, cy - 0x27, 0x5e, 6)) post(-2); // @0x6ec54
  const limit = st.menu.total !== 3 && applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'QuickMenu_checkTouchPoint:cmd-total-bound', { total: st.menu.total })
    ? st.menu.total
    : 3;
  for (let k = 0; k < limit; k += 1) { // @0x6ecd0
    if (!inZone(x, y, cx - 0x1f + 0x15 * k, cy - 0x1e, 0x14, 0x14)) continue;
    if ((st.menu.sel & 0xff) !== k) st.menu.sel = k; // @0x6ed04
    else post(-5); // @0x6ed50
  }
}

/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @param {QuickMenuOut} out
 * @param {(k: number) => any} post
 * @returns {void}
 */
function touchPassList(st, x, y, out, post) {
  const { cx, cy } = st.lcd;
  if (checkOkMenu(st, x, y)) { post(-5); return; }
  if (checkLeftRight(st, x, y, out)) return;
  for (let k = 0; k < 8; k += 1) { // @0x6ebc8
    if (!inZone(x, y, cx - 0x46, cy - 0x56 + 0x13 * k, 0x8c, 0x10) || st.countOnChar <= k) continue;
    if (st.q[0] !== k) st.q[0] = k; // @0x6ec18
    else post(-5); // @0x6ec24
  }
}

/**
 * @param {QuickMenuState} st
 * @param {number} x
 * @param {number} y
 * @param {QuickMenuOut} out
 * @returns {void}
 */
export function touch(st, x, y, out) {
  const { w, h } = st.lcd;
  const post = (/** @type {number} */ k) => { if (st.open) keyPressed(st, k, out); };
  if (inZone(x, y, 0, h - 9, w, 9) || inZone(x, y, w - 0x32, h - 0x1e, 0x32, 0x1e)) { post(-16); return; } // MenuFrame_selectClear @0x61c28
  if (checkEtcSpace(st, x, y) || st.notifyItem !== null) { post(-16); return; } // @0x6e994/@0x6e9a0
  const s = st.q[5];
  if (s === 1 || s === 2) { touchInvenOrMerge(st, x, y, out, post); return; }
  if (s === 0) { touchMainCmd(st, x, y, post); return; }
  if (s === 3) { touchPassList(st, x, y, out, post); return; }
  if (s === 4 || s === 5) post(-5); // @0x6eb44
}

/* --------------------------------------------------------------- render */
