// @ts-check
/* Rop2 collection-hub adapter — pointer-handlers module (split from collection-hub.js; the collection-hub.js facade is the public entrypoint). */
import { collectionMainRowAt, collectionEndCellAt, collectionKeywordCellAt, collectionProfileCellAt, collectionDetailTouch, collectionSubtitleTap, rop2TapOutcome } from '../../../presentation/render/collection.js';
import { ROP2_MENU_GEOMETRY, ROP2_LEAF_GEOMETRY } from '../../../presentation/render/menu.js';
import { collectionTouchForState } from '../../../application/collection.js';
import { resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { isHubKeywordCancelTap } from './shared.js';
import { activateHubMain, backHubToMain, confirmHubPopup, queueHubKwImgInput, closeCollectionHub, openHubDetail, turnHubDetailPage, stepHubDetailEntry, backHubFromDetail, isHubSelectClear } from './actions.js';
import { handleHubKey } from './key-handlers.js';

/**
 * @typedef {any} Rop2CollectionHubRuntime
 */

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
export function handleHubMainPointer(hub, lx, ly) {
  const { state, syncDatasets } = hub;
  if (isHubSelectClear(lx, ly)) {
    if (state.stateByte === 0) { closeCollectionHub(hub); return 'dismiss'; }
    return 'none';
  }
  const touch = collectionTouchForState(state.stateByte);
  if (touch === 'ok-synth' && confirmHubPopup(hub)) return 'popup:confirm';
  if (touch !== 'row-scan') return 'none'; // S=4 ignores every tap
  const row = collectionMainRowAt(lx, ly, state.cursor);
  const verdict = rop2TapOutcome(row, state.cursor);
  if (verdict === 'move') { state.cursor = row; syncDatasets(); return 'move'; }
  if (verdict === 'activate') return activateHubMain(hub);
  return 'none';
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
export function handleHubEndmenuPointer(hub, lx, ly) {
  const { state, syncDatasets } = hub;
  // Subtitle first (@0x7344c), selectClear (@0x73440), then ProcessTouchTable two-tap (@0x73474).
  if (isHubSelectClear(lx, ly) || collectionSubtitleTap(lx, ly)) { backHubToMain(hub); return 'dismiss'; }
  const id = collectionEndCellAt(lx, ly);
  if (id < 0) return 'none';
  if (id !== state.sel) { state.sel = id; syncDatasets(); return 'move'; }
  openHubDetail(hub, 'end'); // OK opens EndDsc UNGATED (@0x74404)
  return 'detail:open';
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string | null}
 */
export function handleHubKeywordScrollbarPointer(hub, lx, ly) {
  const { state, syncDatasets, keywordIds } = hub;
  const sb = ROP2_MENU_GEOMETRY.keyword.scrollbar;
  const kw = ROP2_LEAF_GEOMETRY.keyword;
  if (lx >= sb.x - 4 && lx <= sb.x + 6 && ly >= sb.y - 9 && ly <= sb.y + 11) {
    const total = keywordIds(state.cat).length;
    const pages = Math.max(1, Math.ceil(total / kw.perPage));
    if (pages > 1) {
      const page = Math.floor(state.sel / kw.perPage);
      state.sel = page === 0 ? (pages - 1) * kw.perPage : (page - 1) * kw.perPage;
      syncDatasets();
      return 'move';
    }
    return 'none';
  }
  // MenuFrame_touchScrollBar @0x61820 & KeywordMenu_checkTouchPoint @0x5a580 (0x5a640..0x5a7b4):
  // lower arrow [x-4, y-11+len, 10, 20] advances page with modulo wrap
  if (lx >= sb.x - 4 && lx <= sb.x + 6 && ly >= sb.y + sb.len - 11 && ly <= sb.y + sb.len + 9) {
    const total = keywordIds(state.cat).length;
    const pages = Math.max(1, Math.ceil(total / kw.perPage));
    if (pages > 1) {
      const page = Math.floor(state.sel / kw.perPage);
      state.sel = ((page + 1) % pages) * kw.perPage;
      syncDatasets();
      return 'move';
    }
    return 'none';
  }
  return null;
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string | null}
 */
export function handleHubKeywordTabsPointer(hub, lx, ly) {
  const { state, syncDatasets } = hub;
  const tabs = ROP2_MENU_GEOMETRY.keyword.cats;
  for (let i = 0; i < tabs.count; i += 1) {
    const w = i === state.cat ? tabs.wSelected : tabs.wNormal;
    if (lx >= tabs.x + tabs.step * i && lx <= tabs.x + tabs.step * i + w && ly >= tabs.y0 && ly <= tabs.y0 + tabs.h) {
      // KeywordMenu_checkTouchPoint @0x5a778-0x5a784 always writes hit category and calls KeywordMenu_init (sel=0)
      state.cat = i;
      state.sel = 0;
      syncDatasets();
      return 'move';
    }
  }
  return null;
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
export function handleHubKeywordPointer(hub, lx, ly) {
  const { state, syncDatasets, keywordIds } = hub;
  // Cancel band (@0x5a5b4) + subtitle (@0x5a5c8) → KeyClear → hub;
  // scrollbar up-zone → page-up-wrap; tabs switch the type; grid two-tap.
  if (isHubKeywordCancelTap(lx, ly, isHubSelectClear, resolveRoP2PatchPolicy(hub.ctx.policy))) { backHubToMain(hub); return 'dismiss'; }
  if (collectionSubtitleTap(lx, ly)) { backHubToMain(hub); return 'dismiss'; }
  const sbHit = handleHubKeywordScrollbarPointer(hub, lx, ly);
  if (sbHit !== null) return sbHit;
  const tabHit = handleHubKeywordTabsPointer(hub, lx, ly);
  if (tabHit !== null) return tabHit;
  const kw = ROP2_LEAF_GEOMETRY.keyword;
  const total = keywordIds(state.cat).length;
  const page = Math.floor(state.sel / kw.perPage);
  const pos = collectionKeywordCellAt(lx, ly, /** @type {any} */ ({ total, page }));
  if (pos < 0) return 'none';
  if (pos !== state.sel) { state.sel = pos; syncDatasets(); return 'move'; }
  openHubDetail(hub, 'keyword'); // hub opens UNGATED (beq @0x5ae04)
  return 'detail:open';
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
export function handleHubCharPointer(hub, lx, ly) {
  const { state, syncDatasets, charRoster, clearSubOwnerTouch } = hub;
  if (isHubSelectClear(lx, ly) || collectionSubtitleTap(lx, ly)) { backHubToMain(hub); return 'dismiss'; }
  const roster = charRoster();
  const g = ROP2_MENU_GEOMETRY.charRows;
  const per = ROP2_LEAF_GEOMETRY.char.perPage;
  const page = Math.floor(state.sel / per);
  const start = page * per;
  for (let r = 0; r < Math.min(per, roster.length - start); r += 1) {
    const y = g.y0 + g.step * r;
    const global = start + r;
    const selected = global === state.sel;
    const w = selected ? g.wSelected : g.wNormal;
    const x = 120 - (w >> 1);
    if (lx >= x && lx <= x + w && ly >= y && ly <= y + g.h) {
      if (global !== state.sel) { state.sel = global; syncDatasets(); return 'move'; }
      clearSubOwnerTouch(); // CharInfoMenu_OnMsgOpen @0x2f53c -> MenuFrame_SetElementFunc @0x633c4
      state.charSel = global;
      state.sel = 0; // profile grid cursor (CharInfoMenu_Init re-inits)
      state.view = 'profile'; // OK → CharInfo profile page (@0x2f53c)
      syncDatasets();
      return 'profile:open';
    }
  }
  return 'none';
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
export function handleHubProfilePointer(hub, lx, ly) {
  const { state, syncDatasets, clearSubOwnerTouch, charRoster, profileIds } = hub;
  if (isHubSelectClear(lx, ly) || collectionSubtitleTap(lx, ly)) { // selectClear @0x2ec28, selectSubTitle @0x2ec40
    clearSubOwnerTouch(); // CharMenu_OnMsgOpen @0x2fbc0 -> MenuFrame_SetElementFunc @0x633c4
    state.sel = state.charSel;
    state.view = 'char';
    syncDatasets();
    return 'dismiss';
  }
  const roster = charRoster();
  const charId = roster[state.charSel]?.id ?? 0;
  const pf = ROP2_LEAF_GEOMETRY.profile.grid;
  const total = profileIds(charId).length;
  const page = Math.floor(state.sel / pf.perPage);
  const pos = collectionProfileCellAt(lx, ly, /** @type {any} */ ({ total, page }));
  if (pos < 0) return 'none';
  if (pos !== state.sel) { state.sel = pos; syncDatasets(); return 'move'; }
  openHubDetail(hub, 'profile'); // OK → CharDscMenu_OnMsgOpen (@0x2fb48)
  return 'detail:open';
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string | null}
 */
export function handleHubDetailPointer(hub, lx, ly) {
  const { state, kwImgIdx, detailPages } = hub;
  // KeywordDscMenu_checkTouchPoint @0x58dd4: while the illustration
  // stands any tap posts '0'; an illustrated entry's (0,H-14,27,14)
  // corner posts '0' before the page/arrow/subtitle zones.
  if (state.detailKind === 'keyword' && (state.kwImg !== null || (kwImgIdx() !== -1 && lx >= 0 && lx <= 27 && ly >= 386 && ly <= 400))) return handleHubKey(hub, '0');
  if (isHubSelectClear(lx, ly)) { backHubFromDetail(hub); return 'back'; }
  const verdict = collectionDetailTouch(lx, ly, { pages: detailPages() });
  if (verdict === 'page-down') return turnHubDetailPage(hub, 'down');
  if (verdict === 'page-up') return turnHubDetailPage(hub, 'up');
  if (verdict === 'prev-entry') return stepHubDetailEntry(hub, 'left');
  if (verdict === 'next-entry') return stepHubDetailEntry(hub, 'right');
  if (verdict === 'back') { backHubFromDetail(hub); return 'back'; }
  return 'none';
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string | null}
 */
export function handleHubPointer(hub, lx, ly) {
  const { state } = hub;
  if (!state.mounted || !Number.isFinite(lx) || !Number.isFinite(ly)) return null;
  if (state.kwImgPending !== null) {
    // KeywordDscMenu_checkTouchPoint @0x58dd4 while _isKeyImgShow is still 0
    // is delivered after the load returns and posts '0' to the shown image.
    return queueHubKwImgInput(hub, { kind: 'pointer', x: lx, y: ly });
  }
  // MainFrame_setTouchPoint @0x5be18: the signed pending X is tested and a
  // second point is DISCARDED while it is > 0 (@0x5be28-@0x5be30); X <= 0
  // (a normal left-edge contact) is overwritten with the new point. The
  // owner's Render draws first, consumes the point and MainFrame_initTouchPoint
  // @0x5be94 clears it. One accepted point per rendered menu frame.
  if (state.pendingTouchX > 0) return 'none';
  state.pendingTouchX = Math.round(lx);
  state.pendingTouchY = Math.round(ly);
  if (state.view === 'main') return handleHubMainPointer(hub, lx, ly);
  if (state.view === 'endmenu') return handleHubEndmenuPointer(hub, lx, ly);
  if (state.view === 'keyword') return handleHubKeywordPointer(hub, lx, ly);
  if (state.view === 'char') return handleHubCharPointer(hub, lx, ly);
  if (state.view === 'profile') return handleHubProfilePointer(hub, lx, ly);
  if (state.view === 'detail') return handleHubDetailPointer(hub, lx, ly);
  return null;
}
