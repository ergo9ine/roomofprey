// @ts-check
/* Extracted from ../quick-menu.js; see that facade for the native citations. Behaviour unchanged. */
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import { processItemDisAsm, setState } from './actions.js';
import { keyPressed } from './keys.js';
import { touch } from './touch.js';
import { ROP2_QM_STATE, itemAt, quickPolicy, s8 } from './shared.js';
/**
 * @typedef {Record<string, any>} QuickMenuState
 * @typedef {Record<string, any>} QuickMenuOut
 * @typedef {Record<string, any>} QuickMenuWorld
 * @typedef {Record<string, any>} QuickMenuContent
 * @typedef {{ invenAt: (mark: number) => any, cmdAt: (label: number, type: number) => any }} QuickRenderHelpers
 */

/* One MainFrame tick: MainFrame_Process @0x5bf9c advances the frame word,
 *  then QuickMenu_Render @0x70bfc runs (the fade, the deferred command,
 *  Quick_checkLoop). Returns { draws, left?, sfx?, bag? }. */
/**
 * @param {QuickMenuState} st
 * @returns {QuickMenuOut}
 */
export function rop2QuickMenuFrame(st) {
  /** @type {QuickMenuOut} */
  const out = { draws: [] };
  if (!st.open) return out;
  st.frame = st.frame > 1000 ? 0 : st.frame + 1;
  render(st, out);
  out.mainFrameInit = st.mainFrameInit === true;
  st.mainFrameInit = false;
  return out;
}

/* QuickMenu_Render @0x70bfc at the element's CURRENT MainFrame word, with
 *  no MainFrame_Process increment. QuickMenu_OnMsgOpen @0x7090c runs inside
 *  GameFrame_Process and its QuickMenu_setState(mode,1) @0x709e0 calls
 *  QuickMenu_initFrame @0x6ee78, which zeroes MainFrame[0] (@0x5bf94); the
 *  SAME timer callback's MainFrame_Render @0x5b80c then calls this render at
 *  counter 0. The fade byte q[4] is 1 there, so 0x70ce4..0x70cf4 computes
 *  u8(frame*30+40) = 40 (alpha 40 @0x70eec) — the first panel is drawn on
 *  the activation callback, before the next Process reaches counter 1. */
/**
 * @param {QuickMenuState} st
 * @returns {QuickMenuOut}
 */
export function rop2QuickMenuRender(st) {
  /** @type {QuickMenuOut} */
  const out = { draws: [] };
  if (!st.open) return out;
  render(st, out);
  return out;
}

/**
 * @param {QuickMenuState} st
 * @param {number} alpha
 * @param {number} y0
 * @param {QuickMenuOut} out
 * @param {QuickRenderHelpers} helpers
 * @returns {boolean}
 */
function renderQuickState0(st, alpha, y0, out, helpers) {
  const { invenAt, cmdAt } = helpers;
  const d = out.draws;
  const sel = st.menu.sel;
  drawMainBack(st, d, alpha, y0, 0);
  invenAt(-2);
  cmdAt(sel === 0 ? 3 : sel === 1 ? 2 : 4, itemAt(st, st.q[1])); // @0x70dd8
  drawMain(st, d, alpha);
  if (st.q[7] !== 0) { // @0x70e74: the confirmed command runs here
    if (sel === 1) setState(st, 2, 0); // @0x71090
    else if (sel === 2 && (st.countOnChar > 0 || !applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'QuickMenu_Render:guard-pass-empty-roster', { countOnChar: st.countOnChar }))) {
      setState(st, 3, 0); // @0x71080
    } else if (sel === 0) processItemDisAsm(st, st.qh[0], st.q[1], out); // @0x70eac
    st.q[7] = 0; // @0x70eb8
    return true; // @0x70ebc: no cancel strip, no loop, no touch this frame
  }
  if (st.notifyItem !== null) d.push(['evt', alpha === 0x5a ? 0x3c : alpha]); // @0x70c8c
  return false;
}

/**
 * @param {QuickMenuState} st
 * @param {QuickMenuOut} out
 * @returns {void}
 */
function render(st, out) {
  const d = out.draws;
  const { cx, cy } = st.lcd;
  const alpha = st.q[4] !== 0 ? (st.frame * 30 + 40) & 0xff : 0x5a; // @0x70ce4
  const s = st.q[5];
  const y0 = s === 1 ? cy - 0x10 : cy - 0x27; // @0x70d14 / @0x70c44
  const sl = s === 1 ? 6 : 0x1d;
  d.push(['map']); // Map_drawMap @0x70c50
  const invenAt = (/** @type {number} */ mark) => drawInven(st, d, cx - 0x5e, y0 + sl + 2, alpha, mark);
  const cmdAt = (/** @type {number} */ label, /** @type {number} */ type) => drawCommandLine(st, d, alpha, y0 + sl + 0x18, label, type);
  switch (s) {
    case 0:
      if (renderQuickState0(st, alpha, y0, out, { invenAt, cmdAt })) return;
      break;
    case 1:
      drawMainBack(st, d, alpha, y0, itemAt(st, st.q[1]) === -1 ? -1 : 3); // @0x70ed8
      invenAt(-2);
      cmdAt(1, itemAt(st, st.q[1]));
      break;
    case 2:
      drawMainBack(st, d, alpha, y0, 0);
      drawMergeItem(st, d, alpha);
      invenAt(st.q[3]);
      cmdAt(2, itemAt(st, st.q[0]));
      if (st.notifyItem !== null) d.push(['evt', alpha]); // @0x70ff0
      break;
    case 3:
      d.push(['rrect', cx - 0x54, cy - 0x5b, 0xa7, 0x9e, 4, alpha, 0]); // @0x71030
      drawPass(st, d, alpha);
      drawCommandLine(st, d, alpha, cy + 0x43, 4, itemAt(st, st.q[1])); // @0x71078
      break;
    case 4:
    case 5:
      drawMainBack(st, d, alpha, y0, 0);
      invenAt(-2);
      // ORIGINAL-BUG P2-S06-R2-04: states 4 and 5 share one arm at 0x70d3c
      // that passes command index 3 (mov r2,#3 @0x70da8) to
      // QuickMenu_drawCommandLine @0x70db4 even for a failed COMBINATION
      // (state 4), so the line reads T_GM[3] 분해 instead of T_GM[2] 조합
      // (the successful merge arm passes 2 at 0x70fd4).
      cmdAt(
        s === ROP2_QM_STATE.errMerge && applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'QuickMenu_Render:err-merge-cmd-icon', { state: s }) ? 2 : 3,
        itemAt(st, st.q[1]),
      );
      drawMain(st, d, alpha);
      drawError(st, d, alpha);
      break;
    default:
  }
  if (st.q[4] !== 0 && st.frame > 1) st.q[4] = 0; // @0x70d2c
  d.push(['cancel']); // GameMenu_drawCancel @0x70cac
  // Quick_checkLoop @0x6e8f4: one scroll step per frame, and the pending
  // point is dropped (MainFrame_initTouchPoint @0x6e938/@0x6e958).
  if (st.loop > 0) { keyPressed(st, -4, out); st.loop = s8(st.loop - 1); st.touch = [-1, -1]; return; }
  if (st.loop < 0) { keyPressed(st, -3, out); st.loop = s8(st.loop + 1); st.touch = [-1, -1]; return; }
  if (st.touch[0] >= 0) { // MainFrame_isTouchState @0x70cc4 → checkTouchPoint @0x70cd8
    const [x, y] = st.touch;
    st.touch = [-1, -1]; // MainFrame_initTouchPoint @0x6e990, taken up front: a close posted by this very dispatch hands nothing on
    touch(st, x, y, out);
  }
}

/* QuickMenu_drawMainBack @0x7040c. */
/**
 * @param {QuickMenuState} st
 * @param {any[]} d
 * @param {number} alpha
 * @param {number} y
 * @param {number} dir
 * @returns {void}
 */
function drawMainBack(st, d, alpha, y, dir) {
  const { cx, w } = st.lcd;
  const sb = st.q[5] === 1 ? 6 : 0x1d;
  d.push(['arect', cx - 0x2e, y, 0x5d, 1, alpha, 0]);
  d.push(['arect', cx - 0x2f, y + 1, 0x5e, sb, alpha, 0]);
  if (dir !== -1) d.push(['arrow', cx - 4, y + 2, dir]); // @0x704cc
  d.push(['arect', 0, y + sb, w, 0x2a, alpha, 0]);
}

/* QuickMenu_drawInven @0x6f40c: nine cells (the centre one lit), nine
 *  icons around the cursor (Quick getItemIdx @0x6e3f4: a negative slot
 *  wraps by +11, not 12), the merge mark on `mark`; a pending slide latch
 *  shifts the icon row 10px for one frame and clears. */
/**
 * @param {QuickMenuState} st
 * @param {any[]} d
 * @param {any} x0
 * @param {number} y
 * @param {number} alpha
 * @param {number} mark
 * @returns {void}
 */
function drawInven(st, d, x0, y, alpha, mark) {
  for (let k = 1; k <= 9; k += 1) d.push(['rrect', x0 + 0x15 * (k - 1), y, 0x14, 0x14, 4, alpha, k === 5 ? 0x7a7d6d : 0x1e2217]);
  const slide = st.q[6];
  const xs = slide === 0 ? x0 : slide === -1 ? x0 - 10 : x0 + 10;
  let off = slide === 0 ? -4 : -5;
  const dim = alpha <= 0x1d ? 0 : (alpha - 0x1e) & 0xff;
  for (let k = 0; k < 9; k += 1, off += 1) {
    const slot = quickItemIdx(st, off);
    const ix = xs + 0x15 * k + 10;
    d.push(['icon2', ix, y + 10, itemAt(st, slot), k === 4 ? alpha : dim]);
    if (slot === mark) d.push(['effect', ['_cCMImage', 2], ix, y + 10, 16, 0, 100, 100, 0, 200, 5, 18]); // @0x6f5f4
  }
  if (st.q[6] !== 0) st.q[6] = 0; // @0x6f69c
}

/* QuickMenu_getItemIdx @0x6e3f4. */
/**
 * @param {QuickMenuState} st
 * @param {number} off
 * @returns {number}
 */
function quickItemIdx(st, off) {
  const base = st.q[5] === 2 ? st.q[0] : st.q[1];
  const b = st.q[6] === -1 || st.q[6] === 1 ? base + 1 : base;
  let r = (b + off) & 0xff;
  // ORIGINAL-BUG P2-S11-19: QuickMenu_getItemIdx adds 11 to negative relative index, omitting slot 11
  if (s8(r) < 0) {
    const wrapDelta = applyRoP2Patch(st.policy, 'ROP2-B13', 'QuickMenu_getItemIdx:mod12-wrap', { raw: s8(r) })
      ? 0xc
      : 0xb;
    r = (r + wrapDelta) & 0xff;
  } else if (s8(r) > 0xb) r = (r - 0xc) & 0xff;
  return s8(r);
}

/* QuickMenu_drawMain @0x6fe90: the command cells (GUI 6+k / 9+k lit). */
/**
 * @param {QuickMenuState} st
 * @param {any[]} d
 * @param {number} alpha
 * @returns {void}
 */
function drawMain(st, d, alpha) {
  const { cx, cy } = st.lcd;
  const y = cy - 0x1e;
  let x = cx - 0x1f;
  const total = st.menu.total;
  for (let k = 0; k < total; k += 1, x += 0x15) {
    let child;
    if (st.menu.sel === k) {
      if (st.q[7] !== 0) d.push(['rrect', x, y, 0x14, 0x14, 4, alpha, 0xc6c6c6]);
      else d.push(['rline', x, y, 0x14, 0x14, 0x151611, 0x9a9d8d, alpha]); // drawSelRoundRect @0x6ee3c
      child = 9 + k;
    } else {
      d.push(['rrect', x, y, 0x14, 0x14, 4, alpha, 0x1e2217]);
      child = 6 + k;
    }
    d.push(['img', '_cGUIImage', child, x + 10, y + 10, 0x12]);
  }
  if (total === 3) return; // @0x70064
  d.push(['rrect', x, y, 0x14, 0x14, 4, alpha, 0x1e2217]); // the missing 전달 cell
  d.push(['img', '_cGMImage', 0, x + 10, y + 10, 0x12]);
}

/* QuickMenu_drawCommandLine @0x70514. */
/**
 * @param {QuickMenuState} st
 * @param {any[]} d
 * @param {number} alpha
 * @param {number} y
 * @param {number} label
 * @param {number} type
 * @returns {void}
 */
function drawCommandLine(st, d, alpha, y, label, type) {
  const { cx, w } = st.lcd;
  d.push(['arect', 0, y, w, 1, alpha, 0x1e2217]);
  d.push(['arect', 0, y + 1, w, 0xe, alpha, 0x2a3425]);
  d.push(['arect', 0, y + 0xf, w, 1, alpha, 0x1e2217]);
  d.push(['rrect', cx - 0x54, y + 2, 0x1a, 0xc, 4, alpha, 0x0e110c]);
  d.push(['arect', cx - 0x36, y + 2, 0x6c, 0xc, alpha, 0x0e110c]);
  d.push(['rrect', cx + 0x3a, y + 2, 0x1a, 0xc, 4, alpha, 0x0e110c]);
  const s = st.q[5];
  if (s !== 0 && s !== 4 && s !== 5) { // @0x7064c
    d.push(['arrow', cx - 0x34, y + 4, 1]);
    d.push(['arrow', cx + 0x30, y + 4, 2]);
  }
  d.push(['color', 0x618152]);
  d.push(['text', cx - 0x47, y + 3, `T:1:${label}`, 1000, 1]);
  d.push(['text', cx + 0x47, y + 3, 'T:1:34', 1000, 1]); // T_GM[0x22]
  d.push(['color', 0xcea32d]); // drawItemName @0x6f368
  if (type !== -1) d.push(['dtext', cx, y + 3, `N:${type}`, 1]);
  else d.push(['text', cx, y + 3, 'T:1:0', 1000, 1]);
}

/* QuickMenu_drawError @0x7027c: the red-bordered band + GUI child 15. */
/**
 * @param {QuickMenuState} st
 * @param {any[]} d
 * @param {number} alpha
 * @returns {void}
 */
function drawError(st, d, alpha) {
  const { cx, cy, w } = st.lcd;
  d.push(['arect', 0, cy - 3, w, 1, alpha, 0]);
  d.push(['arect', 0, cy - 2, w, 1, alpha, 0x663f00]);
  d.push(['arect', 0, cy - 1, w, 1, alpha, 0]);
  d.push(['arect', 0, cy, w, 9, alpha, 0xb1947e]);
  d.push(['arect', 0, cy + 9, w, 1, alpha, 0]);
  d.push(['arect', 0, cy + 10, w, 1, alpha, 0x663f00]);
  d.push(['arect', 0, cy + 11, w, 1, alpha, 0]);
  d.push(['img', '_cGUIImage', 0xf, cx, cy + 4, 0x12]);
}

/* QuickMenu_drawMergeItem @0x700fc: held + partner over the command cells. */
/**
 * @param {QuickMenuState} st
 * @param {any[]} d
 * @param {number} alpha
 * @returns {void}
 */
function drawMergeItem(st, d, alpha) {
  const { cx, cy } = st.lcd;
  const y = cy - 0x1e;
  let x = cx - 0x1f;
  const slotCount = st.menu.total !== 3 && applyRoP2Patch(quickPolicy(st), 'ROP2-B18', 'QuickMenu_drawMergeItem:fixed-3-slots', { total: st.menu.total })
    ? 3
    : st.menu.total;
  for (let k = 0; k < slotCount; k += 1, x += 0x15) {
    d.push(['rrect', x, y, 0x14, 0x14, 4, alpha, 0x7b7e6e]);
    if (k === 1) d.push(['img', '_cGUIImage', 0xa, x + 10, y + 10, 0x12]);
    else if (k === 2) d.push(['icon2', x + 10, y + 10, st.qh[2], alpha]);
    else if (k === 0) d.push(['icon2', x + 10, y + 10, st.qh[1], alpha]);
  }
}

/* QuickMenu_drawPass @0x6f138: the 8-row character list. */
/**
 * @param {QuickMenuState} st
 * @param {any[]} d
 * @param {number} alpha
 * @returns {void}
 */
function drawPass(st, d, alpha) {
  const { cx, cy } = st.lcd;
  let y = cy - 0x56;
  let k = 0;
  for (; k < st.countOnChar && k < 8; k += 1, y += 0x13) {
    let color;
    if (st.q[0] === k) { d.push(['selrect', cx - 0x46 - 7, y, 0x9a, 0x10, 9, 1]); color = 0xffffff; } else { d.push(['selrect', cx - 0x46, y, 0x8c, 0x10, 9, 0]); color = 0x7e8174; }
    d.push(['color', color]);
    const id = s8(st.roster[k] ?? 0);
    d.push(['dtext', cx - 0x22, y + 3, `C:${id}`, 1]);
    d.push(['dtext', cx + 0x25, y + 3, `J:${id}`, 1]);
  }
  for (; k < 8; k += 1, y += 0x13) {
    d.push(['selrect', cx - 0x46, y, 0x8c, 0x10, 9, 0]);
    d.push(['arect', cx - 0x25, y + 7, 8, 2, alpha, 0x7e8174]);
    d.push(['arect', cx + 0x23, y + 7, 8, 2, alpha, 0x7e8174]);
  }
}
