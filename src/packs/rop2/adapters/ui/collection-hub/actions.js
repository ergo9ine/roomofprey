// @ts-check
/* Rop2 collection-hub adapter — actions module (split from collection-hub.js; the collection-hub.js facade is the public entrypoint). */
import { menuShiftRow, menuShiftCurSel } from '../../../presentation/render/menu.js';
import { collectionSelectTarget, grantNextCollectionReward, markKeywordReadOpen, markProfileReadOpen } from '../../../application/collection.js';
import { callSeam, jsonCap } from '../../../../../platform/shell/surface-contract.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { hubBankText, deferBagFullHubReward, hubHasNoActiveRun, FALLBACK, runHubNativeKeywordInit } from './shared.js';

/**
 * @typedef {any} Rop2CollectionHubRuntime
 */

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {void}
 */
export function clearHubTouchLatch(hub) {
  const { state } = hub;
  state.pendingTouchX = -1;
  state.pendingTouchY = -1;
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {void}
 */
export function clearHubSubOwnerTouch(hub) {
  const { ctx, clearTouchLatch } = hub;
  clearTouchLatch();
  try { ctx.onClearTouchPoint?.(); } catch { /* expected: optional hook */ }
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {void}
 */
export function clearHubParkedTouch(hub) {
  const { clearSubOwnerTouch } = hub;
  clearSubOwnerTouch();
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {string}
 */
export function activateHubMain(hub) {
  const { state, clearSubOwnerTouch, keywordIds, keywordSwitch, syncDatasets } = hub;
  const target = collectionSelectTarget(state.cursor);
  if (!target) return 'none';
  clearSubOwnerTouch(); // MenuFrame_SetElementFunc @0x633c4 -> MainFrame_ElementPointXY @0x5bec8
  state.stateByte = target.state;
  if (target.menu === 'endmenu') { state.view = 'endmenu'; state.sel = 0; }
  else if (target.menu === 'char') { state.view = 'char'; state.sel = 0; }
  else { state.view = 'keyword'; state.sel = 0; state.cat = 0; state.gridFocus = true; runHubNativeKeywordInit(state, keywordIds, keywordSwitch, 0); }
  syncDatasets();
  return `${state.view}:open`;
}

/* Back to the hub list: native re-runs Collection_OnMsgOpen(0) (fresh S=0
 *  via the strb pair @0x742e0/@0x742e4) but the beq @0x742e8 SKIPS
 *  MenuFrame_setMenu @0x74300, so the parent cursor is PRESERVED — only the
 *  initial mount takes the re-init path. */
/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {void}
 */
export function backHubToMain(hub) {
  const { state, clearSubOwnerTouch, syncDatasets } = hub;
  clearSubOwnerTouch(); // Collection_OnMsgOpen @0x742cc -> MenuFrame_SetElementFunc @0x633c4
  state.view = 'main';
  state.stateByte = 0;
  state.sel = 0;
  state.detailKind = null;
  state.reward = null;
  state.popupText = '';
  syncDatasets();
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {void}
 */
export function syncHubDatasets(hub) {
  const { publish, state, visibleRows, cursorTitle, currentDetail, detailPages } = hub;
  publish('rop2CollectionView', state.view);
  publish('rop2CollectionRows', jsonCap(visibleRows(), 4000));
  publish('rop2CollectionTitle', cursorTitle());
  if (state.view === 'detail') {
    const d = currentDetail();
    publish('rop2CollectionDetail', jsonCap(
      d ? { title: d.title, body: d.body, kind: d.kind, page: state.detailPage, pages: detailPages() } : null, 2000,
    ));
  } else {
    publish('rop2CollectionDetail', '');
  }
}

/* Native Collection_Proc delivery, ONE reward per tick while S=0 (the
 *  screen runs its Proc every frame it is open @0x7491c). */
/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {any}
 */
export function runHubProcGrant(hub) {
  const { game, ctx, state, content } = hub;
  try {
    const g = game();
    if (!g || !Array.isArray(g.itemSlots)) return null;
    const profile = callSeam(ctx.session, 'saveProfileState');
    const endings = profile && Array.isArray(profile.endings) ? profile.endings : undefined;
    const result = grantNextCollectionReward(g, /** @type {any} */ ({ endings, policy: ctx.policy }));
    if (!result.granted) return null;
    if (deferBagFullHubReward(g, result, state, resolveRoP2PatchPolicy(ctx.policy))) return null;
    state.lastGrant = result;
    state.stateByte = result.state;
    const item = content()?.itemById?.get(result.granted.type);
    state.reward = {
      iconIdx: Number.isInteger(item?.iconIdx) ? item.iconIdx : result.granted.type,
      name: String(item?.name ?? ''),
      line: hubBankText(content(), 't/T_MAINM', 31) ?? FALLBACK.rewardLine,
    };
    return result;
  } catch {
    return null;
  }
}

/* The Proc S=4 save edge: native calls GameData_SaveGame (run record +
 *  item record incl. collSwitch — bl @0x74998 → @0x41750, which tails
 *  GameData_SaveItemData @0x41a28). Runs the wired session saveRun seam
 *  once; true only when the adapter confirms the write. Absent/failing
 *  seams keep the saveRequested flag as the pending-request audit. */
/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {boolean}
 */
export function persistHubRewardSave(hub) {
  const { ctx, game } = hub;
  try {
    const noRun = hubHasNoActiveRun(ctx.session, game());
    if (noRun && typeof ctx.session?.saveItemRecord === 'function'
      && applyRoP2Patch(resolveRoP2PatchPolicy(ctx.policy), 'ROP2-B19', 'Collection_Proc:save-ia-only-no-run')) {
      return Boolean(callSeam(ctx.session, 'saveItemRecord'));
    }
    return Boolean(callSeam(ctx.session, 'saveRun'));
  } catch {
    return false;
  }
}

/* Popup confirm shared by the OK key and any-tap (KeyPressed S=1/2/3 →
 *  S=4 @0x752e8 / S=5 → S=0 @0x752fc; touch S=1/2/3/5 any-tap OK @0x73bf0;
 *  S=4 ignores everything — Proc advances it). */
/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {boolean}
 */
export function confirmHubPopup(hub) {
  const { state, content, syncDatasets } = hub;
  if (state.view !== 'main') return false;
  if (state.stateByte === 1 || state.stateByte === 2 || state.stateByte === 3) {
    state.stateByte = 4;
    state.reward = null;
    state.popupText = hubBankText(content(), 't/T_SYS', 14) ?? FALLBACK.saving;
    syncDatasets();
    return true;
  }
  if (state.stateByte === 5) {
    state.stateByte = 0;
    state.popupText = '';
    syncDatasets();
    return true;
  }
  return false;
}

/* KeywordDscMenu_KeyPressed @0x5af10 runs the synchronous
 *  KeywordDscMenu_loadKeywordImg @0x593b8 (0x593f4 GM_LoadImage) before it
 *  sets _isKeyImgShow at 0x5aff0-0x5aff4. A key/touch that arrives during
 *  that load waits on the GL thread FIFO and executes only after the shown
 *  flag is set; queue it here and replay it against that resulting owner. */
/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {any} entry
 * @returns {string}
 */
export function queueHubKwImgInput(hub, entry) {
  const { state } = hub;
  state.kwImgQueued.push(entry);
  return 'kw-img:queued';
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {void}
 */
export function replayHubKwImgInputs(hub) {
  const { state, handleKey, handlePointer } = hub;
  if (state.kwImgPending !== null) return;
  while (state.kwImgQueued.length > 0) {
    const entry = state.kwImgQueued.shift();
    if (entry.kind === 'key') handleKey(entry.key);
    else handlePointer(entry.x, entry.y);
    // A replayed '0' cannot start a second load while the shown image owns
    // the key handler; keep the guard for a changed owner that does.
    if (state.kwImgPending !== null) return;
  }
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {void}
 */
export function cancelHubKwImgLoad(hub) {
  const { state } = hub;
  const hadPending = state.kwImgPending !== null;
  state.kwImg = null;
  state.kwImgPending = null;
  state.kwImgLoadGen += 1;
  if (hadPending) state.kwImgQueued = [];
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {boolean}
 */
export function closeCollectionHub(hub) {
  const { ctx, state, cancelKwImgLoad, publish } = hub;
  try { ctx.onClearTouchPoint?.(); } catch { /* expected: optional touch-clear hook; a refusal must not block close/mount */ }
  state.mounted = false;
  state.view = 'closed';
  state.stateByte = 0;
  cancelKwImgLoad();
  // Restore the title adapter's per-frame drawBack/subtitle ownership: native
  // StartMenu_SetElementFunc re-installs its callbacks on Collection close.
  if (ctx && typeof ctx === 'object') ctx.collectionMounted = false;
  publish('rop2CollectionView', 'closed');
  publish('rop2CollectionRows', '');
  publish('rop2CollectionTitle', '');
  publish('rop2CollectionDetail', '');
  return true;
}

/* Open the detail for the current list cursor (page reset + read mark —
 *  selectKeyword/selectInfo re-read on every open AND every entry step). */
/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {string} kind
 * @returns {void}
 */
export function openHubDetail(hub, kind) {
  const { clearSubOwnerTouch, cancelKwImgLoad, state, applyReadMark, syncDatasets } = hub;
  clearSubOwnerTouch(); // EndDsc/KeywordDsc/CharDsc_OnMsgOpen -> MenuFrame_SetElementFunc @0x633c4
  cancelKwImgLoad();
  state.detailKind = kind;
  state.view = 'detail';
  state.detailPage = 0;
  applyReadMark();
  syncDatasets();
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {boolean}
 */
export function applyHubReadMark(hub) {
  const { game, state, keywordIds, charRoster, profileIds } = hub;
  try {
    const g = game();
    if (!g) return false;
    if (state.detailKind === 'keyword') {
      const id = keywordIds(state.cat)[state.sel];
      return id === undefined ? false : markKeywordReadOpen(g, id);
    }
    if (state.detailKind === 'profile') {
      const roster = charRoster();
      const id = profileIds(roster[state.charSel]?.id ?? 0)[state.sel];
      return id === undefined ? false : markProfileReadOpen(g, id);
    }
  } catch {
    return false;
  }
  return false; // EndDsc has NO mark
}

/* Page turn with native wrap (keyPageText @0x61dd4: up wraps to last,
 *  down wraps to 0). */
/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {string} dir
 * @returns {string}
 */
export function turnHubDetailPage(hub, dir) {
  const { detailPages, state, syncDatasets } = hub;
  const pages = detailPages();
  if (pages <= 1) return 'none';
  state.detailPage = dir === 'up'
    ? (state.detailPage - 1 + pages) % pages
    : (state.detailPage + 1) % pages;
  syncDatasets();
  return 'move';
}

/* Entry step with wrap + page reset + re-read mark (DscLeftRight @0x58fc4 /
 *  EndDsc @0x735fc: shiftCurSel then selectKeyword re-reads). */
/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {string} dir
 * @returns {string}
 */
export function stepHubDetailEntry(hub, dir) {
  const { detailTotal, state, applyReadMark, syncDatasets } = hub;
  const total = detailTotal();
  if (total <= 0) return 'none';
  state.sel = dir === 'left' ? (state.sel - 1 + total) % total : (state.sel + 1) % total;
  state.detailPage = 0;
  applyReadMark();
  syncDatasets();
  return 'move';
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {void}
 */
export function backHubFromDetail(hub) {
  const { clearSubOwnerTouch, cancelKwImgLoad, state, syncDatasets } = hub;
  clearSubOwnerTouch(); // parent OnMsgOpen(0) -> MenuFrame_SetElementFunc @0x633c4
  cancelKwImgLoad();
  if (state.detailKind === 'profile') state.view = 'profile';
  else if (state.detailKind === 'keyword') state.view = 'keyword';
  else state.view = 'endmenu';
  state.detailKind = null;
  syncDatasets();
}

/* Grid cursor step through the shared MenuFrame shifters (keyUpDownRow
 *  @0x61690 / keyLeftRight @0x612f4 via shiftRow @0x615d0 / shiftCurSel3
 *  @0x6126c — the same routines drive the notebook grids). */
/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {string} key
 * @param {number} total
 * @param {number} cols
 * @returns {string}
 */
export function shiftHubSel(hub, key, total, cols) {
  const { state, syncDatasets } = hub;
  const elem = { sel: state.sel, total: Math.max(0, total), cols };
  if (key === 'up') menuShiftRow(elem, 'up');
  else if (key === 'down') menuShiftRow(elem, 'down');
  else if (key === 'left') menuShiftCurSel(elem, 'left');
  else if (key === 'right') menuShiftCurSel(elem, 'right');
  state.sel = elem.sel;
  syncDatasets();
  return 'move';
}

/**
 * @param {number} lx
 * @param {number} ly
 * @returns {boolean}
 */
export function isHubSelectClear(lx, ly) {
  // MenuFrame_selectClear @0x61c28: bottom strip (0,391,240,9) or corner (190,370,50,30)
  return (lx >= 0 && lx <= 240 && ly >= 391 && ly <= 400) ||
         (lx >= 190 && lx <= 240 && ly >= 370 && ly <= 400);
}
