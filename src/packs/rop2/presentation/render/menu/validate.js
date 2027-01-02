// @ts-check
/* RoP2 menu — split module: validate.js. See ../menu.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} MenuDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} MenuPlan - a describeRoP2MenuDraw result.
 * @typedef {Record<string, any>} MenuAssets - banks/sprites/spriteImages/font surfaces for paintRoP2Menu.
 * @typedef {Record<string, any>} MenuContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} MenuSnapshot - session snapshot (inventory, mapId, gameFrameCount).
 * @typedef {Record<string, any>} MenuExtra - optional VM-side leaf state.
 * @typedef {Record<string, any>} MenuState - the live UI-model menu snapshot (open/tab/sel/...).
 */

import { ROP2_LEAF_GEOMETRY } from './geometry.js';
/** Fail closed if any raster/sprite the plan needs is missing (mirrors the
 *  RoP1 validateNativeMenuAssets gate; leaves spec step 26). */
/**
 * Shared asset-gate state: the missing list plus the need/has closures.
 * @param {Record<string, any>} state
 * @returns {void}
 */
function collectMissingMenuTabIconAssets(state) {
  const { need, has } = state;
  if (has('tab-icon', 'up-tab-icon')) {
    for (let i = 0; i < 12; i += 1) need('GMEM', 1 + i, 15, 13);
    need('GMEM', 4, 15, 13);
  }
}

/**
 * Item leaf art: CMENU 2 (19x19 glow), 3 (21x21 selected cell), 4 (6x7
 * cursor) at the cited sizes, the 5x5 empty placeholder, and every IMG_I
 * child.
 * @param {Record<string, any>} state
 * @returns {void}
 */
function collectMissingItemLeafAssets(state) {
  const { need, has, tabOps } = state;
  if (!has('cell', 'cell-sel-art', 'cell-cursor', 'merge-glow', 'slot-icon')) return;
  need('CMENU', 2, 19, 19); need('CMENU', 3, 21, 21); need('CMENU', 4, 6, 7);
  for (const d of tabOps) {
    if (d.kind === 'slot-icon') {
      if (d.bank === 'I') need('I', d.child);
      else need('GMEM', d.child, 5, 5);
    }
  }
}

/**
 * Keyword leaf art: 17x7 badges, 12x14/13x17 icons, 14x13/16x15 tabs, cursor.
 * @param {Record<string, any>} state
 * @returns {void}
 */
function collectMissingKeywordLeafAssets(state) {
  const { need, has } = state;
  if (!has('kw-rect', 'kw-icon', 'kw-badge', 'kw-tab', 'kw-cursor', 'kw-tab-cursor')) return;
  need('CMENU', 4, 6, 7); need('CMENU', 9, 17, 7); need('CMENU', 10, 17, 7);
  need('CMENU', 14, 12, 14); need('CMENU', 15, 13, 17);
  need('CMENU', 18, 14, 13); need('CMENU', 19, 16, 15);
  need('GMEM', 0, 5, 5);
}

/**
 * Profile leaf art: label strips, sex icons, grid art + the per-character
 * sprite pair the plan references (never a DOM/text fallback).
 * @param {Record<string, any>} state
 * @returns {void}
 */
function collectMissingProfileLeafAssets(state) {
  const { assets, missing, need, has, tabOps } = state;
  if (!has('ci-label', 'ci-icon', 'ci-grid-icon', 'ci-portrait')) return;
  need('GMEM', 13, 29, 5); need('GMEM', 14, 22, 5); need('GMEM', 15, 14, 5); need('GMEM', 16, 25, 5); need('GMEM', 17, 13, 5);
  for (const d of tabOps) {
    if (d.kind === 'ci-icon') need('CMENU', d.child, 5, 9);
    if (d.kind === 'ci-grid-icon') { const sel = d.child === ROP2_LEAF_GEOMETRY.profile.grid.childSelected; need('CMENU', d.child, sel ? 16 : 14, sel ? 15 : 13); }
    if (d.kind === 'ci-grid-badge') need('CMENU', d.child, 17, 7);
    if (d.kind === 'ci-cursor') need('CMENU', 4, 6, 7);
    if (d.kind === 'ci-portrait') {
      if (!assets?.sprites?.[d.sprite]) missing.push(`sprite s/SPR_${d.sprite}`);
      if (!assets?.spriteImages?.[d.sprite]) missing.push(`sprite images i/IMG_${d.sprite}`);
    }
  }
}

/**
 * Keyword detail page furniture: arrows 8x13, group separator 9x14, dots 5x5.
 * @param {Record<string, any>} state
 * @returns {void}
 */
function collectMissingDscAssets(state) {
  const { need, has } = state;
  if (!has('dsc-arrow', 'dsc-dot', 'dsc-dot-sep')) return;
  need('CMENU', 21, 8, 13); need('CMENU', 22, 8, 13); need('CMENU', 16, 9, 14); need('GMEM', 0, 5, 5);
}

/**
 * OptMenu arrows (CMENU 23/24 5x7, OptMenu_Render 0x493e0/0x49408) and the
 * HelpMenu section-tab glyphs CMENU 16/17, 9x14 (HelpMenu_Render 0x48708
 * mov r1,#0x11 plain / 0x48720 #0x10 selected).
 * @param {Record<string, any>} state
 * @returns {void}
 */
function collectMissingOptHelpAssets(state) {
  const { need, has } = state;
  if (has('opt-arrow')) {
    need('CMENU', 23, 5, 7); need('CMENU', 24, 5, 7);
  }
  if (has('help-tab')) {
    need('CMENU', 16, 9, 14); need('CMENU', 17, 9, 14);
  }
}

/**
 * Sprite records the plan references (sprite-anchor/sprite ops, the title
 * motion and sub-title sprites).
 * @param {Record<string, any>} state
 * @returns {void}
 */
function collectMissingMenuSpriteAssets(state) {
  const { assets, missing, has, tabOps } = state;
  for (const d of tabOps) {
    if (d.kind === 'sprite-anchor' && !assets?.sprites?.[d.sprite]) missing.push(`sprite s/SPR_${d.sprite}`);
    if (d.kind === 'sprite') {
      if (!assets?.sprites?.[d.sprite]) missing.push(`sprite s/SPR_${d.sprite}`);
      if (!Array.isArray(assets?.spriteImages?.[d.sprite]) || assets.spriteImages[d.sprite].length === 0) missing.push(`sprite images i/IMG_${d.sprite}`);
    }
  }
  if (has('title-motion', 'sub-title')) {
    if (!assets?.sprites?.GM_T) missing.push('sprite s/SPR_GM_T');
    if (!assets?.spriteImages?.GM_T) missing.push('sprite images i/IMG_GM_T');
    if (tabOps.some((/** @type {any} */ d) => d.kind === 'sub-title' && d.sprite === 'M_SUB') && !assets?.sprites?.M_SUB) missing.push('sprite s/SPR_M_SUB');
  }
}

/**
 * @param {MenuPlan} ops the frozen draw plan
 * @param {MenuAssets} assets banks/sprites/spriteImages/font surfaces
 * @returns {boolean} true when every referenced raster exists
 */
export function validateRoP2MenuAssets(ops, assets) {
  /** @type {string[]} */ const missing = [];
  /**
   * @param {string} name
   * @param {number | null} [child]
   * @param {number | null} [w]
   * @param {number | null} [h]
   * @returns {void}
   */
  const need = (name, child = null, w = null, h = null) => {
    const bank = assets?.banks?.[name];
    if (!Array.isArray(bank) || bank.length === 0) { missing.push(`bank ${name}`); return; }
    if (child !== null) {
      const img = bank[child];
      if (!img) missing.push(`${name}[${child}]`);
      else if ((w && img.width !== w) || (h && img.height !== h)) missing.push(`${name}[${child}] size ${img.width}x${img.height} != ${w}x${h}`);
    }
  };
  need('CMENU', 0, 123, 127); need('CMENU', 1, 125, 119); need('CMENU', 6, 18, 5);
  need('GMEM', 18, 9, 11); need('GMEM', 19, 9, 11);
  /** @type {MenuDrawOp[]} */ const tabOps = ops?.draws ?? [];
  const kinds = new Set(tabOps.map((d) => d.kind));
  /**
   * @param {...string} names
   * @returns {boolean}
   */
  const has = (...names) => names.some((n) => kinds.has(n));
  const state = { assets, missing, need, has, tabOps };
  collectMissingMenuTabIconAssets(state);
  collectMissingItemLeafAssets(state);
  collectMissingKeywordLeafAssets(state);
  collectMissingProfileLeafAssets(state);
  collectMissingDscAssets(state);
  collectMissingOptHelpAssets(state);
  collectMissingMenuSpriteAssets(state);
  if (!assets?.font) missing.push('hf-font');
  // NetMenu_Render states 5/7/8/20/23/24 draw no Cancel at all (see the
  // suppressCancel note above); requiring the ops there fails the whole
  // notebook paint and leaves the bare room under an invisible modal menu.
  if (ops?.suppressCancel !== true && !tabOps.some((/** @type {any} */ d) => d.kind === 'cancel-band' || d.kind === 'cancel-label')) missing.push('cancel ops');
  if (missing.length) throw new Error(`rop2 native menu art unavailable: ${missing.join(', ')}`);
  return true;
}
