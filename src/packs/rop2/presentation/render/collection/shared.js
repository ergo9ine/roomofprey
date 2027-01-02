// @ts-check
/* RoP2 collection — split module: shared.js. See ../collection.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} CollectionDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} CollectionPlan - a describeRoP2CollectionDraw result.
 * @typedef {Record<string, any>} CollectionAssets - banks/sprites/spriteImages/font surfaces for paintRoP2CollectionPlan.
 * @typedef {Record<string, any>} CollectionContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} CollectionPaintState - paintRoP2CollectionPlan state.
 */

import { rop2TapOutcome } from '../title.js';
import { ROP2_LEAF_GEOMETRY } from '../menu.js';
/**
 * Keyword cell background colour (0x59b4c..0x59bc0 colour table).
 * @param {any} kw ROP2_LEAF_GEOMETRY.keyword
 * @param {boolean} selected
 * @param {boolean} sameRoom
 * @param {boolean} gridFocus
 * @returns {string}
 */
function collectionGridCellRgb(kw, selected, sameRoom, gridFocus) {
  if (!gridFocus) {
    if (sameRoom) return kw.colors.stripSame;
    return kw.colors.stripNormal;
  }
  if (sameRoom) {
    if (selected) return kw.colors.gridSelSame;
    return kw.colors.gridSame;
  }
  if (selected) return kw.colors.gridSel;
  return kw.colors.gridNormal;
}

/**
 * Appends the per-cell ops for one opts record (see the exported wrapper).
 * @param {{x:number,y:number,sw:number,selected:boolean,sameRoom:boolean,gridFocus:boolean,out:CollectionDrawOp[]}} o
 * @returns {void}
 */
function pushCollectionGridCellDraws(o) {
  const { x, y, sw, selected, sameRoom, gridFocus, out } = o;
  const kw = ROP2_LEAF_GEOMETRY.keyword;
  const rgb = collectionGridCellRgb(kw, selected, sameRoom, gridFocus);
  out.push({ kind: 'kw-rect', x: x + kw.rect.dx, y: y + kw.rect.dy, size: kw.rect.size, radius: kw.rect.radius, alphaPct: kw.rect.alphaPct, rgb });
  if (sw === 0) {
    out.push({ kind: 'kw-icon', bank: kw.icons.unacquired.bank, child: kw.icons.unacquired.child, x: x + kw.icons.unacquired.dx, y: y + kw.icons.unacquired.dy, anchor: 9 });
  } else {
    // KeywordMenu_drawIcon @0x59bc4: when gridFocus == 0, every nonzero switch uses CMENU 14
    /** @type {number} */ let child = kw.icons.childOther;
    if (!gridFocus) child = 14;
    else if (selected) child = kw.icons.childSelected;
    else if (sw === 1) child = kw.icons.childSw1;
    out.push({ kind: 'kw-icon', bank: 'CMENU', child, x, y, anchor: 9 });
  }
  if (sw === 2) {
    // 0x59c04..0x59c2c: badge 9 if selected & gridFocus, else badge 10
    const badge = (gridFocus && selected) ? kw.icons.badgeSel : kw.icons.badgeNormal;
    out.push({ kind: 'kw-badge', bank: 'CMENU', child: badge, x: x + kw.icons.badgeDx, y: y + kw.icons.badgeDy, anchor: 9 });
  }
  if (selected && gridFocus) out.push({ kind: 'kw-cursor', bank: 'CMENU', child: kw.icons.cursor, x: x + kw.icons.cursorDx, y: y + kw.icons.cursorDy, anchor: 9 });
}

/* KeywordMenu_drawIcon @0x59b18 per-cell art (mirrors menu.js
 *  keywordCellArt EXACTLY — same consts, same op shapes): roundRect bg tinted
 *  by sameRoom/selection/focus, GMEM-0 dot for sw0, CMENU 14/15 otherwise,
 *  CMENU 9/10 badge for sw2, CMENU-4 cursor when selected+gridFocus. Appends
 *  to `out`; `sw` is the native switch value (endings pass 3/0). */
/**
 * @param {...any} args (x, y, sw, selected, sameRoom, gridFocus, out)
 *   positionally, or one opts object {x, y, sw, selected, sameRoom,
 *   gridFocus, out}
 * @returns {void}
 */
function collectionGridCellDraws(...args) {
  const o = args.length === 1 && args[0] !== null && typeof args[0] === 'object'
    ? args[0]
    : { x: args[0], y: args[1], sw: args[2], selected: args[3], sameRoom: args[4], gridFocus: args[5], out: args[6] };
  pushCollectionGridCellDraws(o);
}

export { rop2TapOutcome };

/**
 * @param {any} cond
 * @param {string} msg
 * @returns {void}
 */
function requirePlan(cond, msg) {
  if (!cond) throw new Error(`rop2 collection plan: ${msg}`);
}

/* Compose the "%s %d%s" header (@0x86698) from a label + percent. */
/**
 * @param {string} label
 * @param {number|null|undefined} [percent]
 * @returns {string}
 */
function collectionHeaderText(label, percent) {
  if (percent === null || percent === undefined) return String(label);
  return `${label} ${percent}%`;
}

export { requirePlan, collectionHeaderText, collectionGridCellDraws };
