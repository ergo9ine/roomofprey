// @ts-check
/* Rop2 collection-hub adapter — key-handlers module (split from collection-hub.js; the collection-hub.js facade is the public entrypoint). */
import { ROP2_COLLECTION_SELECT, ROP2_COLLECTION_ENDMENU } from '../../../presentation/render/collection.js';
import { ROP2_LEAF_GEOMETRY } from '../../../presentation/render/menu.js';
import { collectionKeyForState } from '../../../application/collection.js';
import { applyRoP2Patch } from '../../../domain/patches/policy.js';
import { MAIN_VIEW_KEY_NUM, runHubNativeKeywordInit } from './shared.js';

/**
 * @typedef {any} Rop2CollectionHubRuntime
 */

/**
 * @param {Rop2CollectionHubRuntime} h
 * @param {string} key
 * @returns {string | null}
 */
export function handleHubKeywordDetailImgKey(h, key) {
  const { state, ctx, kwImgIdx, keywordIds, keywordSwitch, syncDatasets, isThenable, replayKwImgInputs } = h;
  if (state.kwImg !== null) {
    if (key !== '0' && key !== 'CLR') return 'none';
    state.kwImg = null;
    syncDatasets();
    return 'kw-img:close';
  }
  if (key !== '0') return null;
  const img = kwImgIdx();
  const id = keywordIds(state.cat)[state.sel];
  if (img === -1 || !((keywordSwitch(id) | 0) & 0xff)) return 'none';
  const loaded = ctx.kwImage?.(img) ?? null; // GM_LoadImage @0x593f4
  if (isThenable(loaded)) {
    const gen = ++state.kwImgLoadGen;
    state.kwImgPending = img;
    void loaded.then(/** @param {any} pic */ (pic) => {
      if (state.kwImgLoadGen !== gen) return;
      state.kwImgPending = null;
      if (!pic || !state.mounted || state.view !== 'detail' || state.detailKind !== 'keyword' || kwImgIdx() !== img) {
        state.kwImgQueued = [];
        return;
      }
      state.kwImg = img;
      syncDatasets();
      replayKwImgInputs();
    }, () => {
      if (state.kwImgLoadGen !== gen) return;
      state.kwImgPending = null;
      state.kwImgQueued = [];
    });
    return 'kw-img:open';
  }
  state.kwImg = img;
  syncDatasets();
  return 'kw-img:open';
}

/**
 * @param {Rop2CollectionHubRuntime} h
 * @returns {string}
 */
export function handleHubClrKey(h) {
  const { state, backFromDetail, clearSubOwnerTouch, syncDatasets, backToMain, close } = h;
  if (state.view === 'detail') { backFromDetail(); return 'dismiss'; }
  if (state.view === 'profile') {
    clearSubOwnerTouch(); // CharMenu_OnMsgOpen @0x2fbc0 -> MenuFrame_SetElementFunc @0x633c4
    state.sel = state.charSel;
    state.view = 'char';
    syncDatasets();
    return 'dismiss';
  }
  if (state.view !== 'main') { backToMain(); return 'dismiss'; }
  // Collection_KeyPressed @0x751e0: S=0 alone handles CLR; states 1..5 ignore it
  const step = collectionKeyForState(state.stateByte, -16);
  if (step.event === 'clr-startmenu') {
    close();
    return 'dismiss';
  }
  return 'none';
}

/**
 * @param {Rop2CollectionHubRuntime} h
 * @param {string} key
 * @param {boolean} ok
 * @returns {string}
 */
export function handleHubMainViewKey(h, key, ok) {
  const { state, confirmPopup, activateMain, moveClamp, syncDatasets } = h;
  const nativeCode = ok ? -5 : (MAIN_VIEW_KEY_NUM[key] ?? 0);
  const step = collectionKeyForState(state.stateByte, nativeCode);
  if (step.event === 'to-state') return confirmPopup() ? 'popup:confirm' : 'none';
  if (step.event === 'select' && ok) return activateMain();
  if (step.event === 'cursor' && (key === 'up' || key === 'down')) {
    state.cursor = moveClamp(state.cursor + (key === 'up' ? -1 : 1), ROP2_COLLECTION_SELECT.length);
    syncDatasets();
    return 'move';
  }
  return 'none';
}

/**
 * @param {Rop2CollectionHubRuntime} h
 * @param {string} key
 * @param {boolean} ok
 * @returns {string}
 */
export function handleHubKeywordViewKey(h, key, ok) {
  const { state, keywordIds, keywordSwitch, syncDatasets, shiftSel, openDetail } = h;
  const total = keywordIds(state.cat).length;
  const cols = ROP2_LEAF_GEOMETRY.keyword.cols;
  if (!state.gridFocus) {
    if (key === 'left' || key === 'right') {
      state.cat = (state.cat + (key === 'left' ? 3 : 1)) % 4;
      state.sel = 0;
      runHubNativeKeywordInit(state, keywordIds, keywordSwitch, state.cat);
      syncDatasets();
      return 'move';
    }
    if ((ok || key === 'down') && total > 0) {
      state.gridFocus = true;
      syncDatasets();
      return 'move';
    }
    return 'none';
  }
  if (key === 'up' && state.sel <= 7) { // top row + up -> tab mode @0x5ae18
    state.gridFocus = false;
    syncDatasets();
    return 'move';
  }
  if (key === 'up' || key === 'down' || key === 'left' || key === 'right') {
    const res = shiftSel(key, total, cols);
    state.kwSel = state.sel;
    return res;
  }
  if (ok && total > 0) { openDetail('keyword'); return 'detail:open'; } // ungated @0x5ae04
  return 'none';
}

/**
 * @param {Rop2CollectionHubRuntime} h
 * @param {string} key
 * @param {boolean} ok
 * @param {any} opts
 * @returns {string}
 */
export function handleHubCharOrProfileKey(h, key, ok, opts) {
  const { state, ctx, charRoster, profileIds, keywordIds, keywordSwitch, shiftSel, clearParkedTouch, syncDatasets, openDetail } = h;
  if (state.view === 'char') {
    const roster = charRoster();
    if (key === 'up' || key === 'down') return shiftSel(key, Math.max(1, roster.length), 1);
    if (ok && roster.length > 0) {
      clearParkedTouch();
      state.charSel = state.sel;
      state.sel = 0;
      state.view = 'profile';
      syncDatasets();
      return 'profile:open';
    }
    return 'none';
  }
  const roster = charRoster();
  const charId = roster[state.charSel]?.id ?? 0;
  const total = profileIds(charId).length;
  if (key === 'up' || key === 'down' || key === 'left' || key === 'right') {
    const moved = shiftSel(key, total, ROP2_LEAF_GEOMETRY.profile.grid.cols);
    if ((key === 'up' || key === 'down') && total > 0) {
      const policy = opts?.policy ?? ctx.policy;
      if (!applyRoP2Patch(policy, 'ROP2-B16', 'CharInfoMenu_KeyPressed:skip-keyword-init', { key, charId, cat: state.cat })) {
        runHubNativeKeywordInit(state, keywordIds, keywordSwitch, state.cat);
      }
    }
    return moved;
  }
  if (ok && total > 0) { openDetail('profile'); return 'detail:open'; }
  return 'none';
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {string} key
 * @param {any} opts
 * @returns {string | null}
 */
export function handleHubKey(hub, key, opts = null) {
  const { state, queueKwImgInput, shiftSel, openDetail, backFromDetail, turnDetailPage, stepDetailEntry } = hub;
  if (!state.mounted) return null;
  if (state.kwImgPending !== null) return queueKwImgInput({ kind: 'key', key });
  if (state.view === 'detail' && state.detailKind === 'keyword') {
    const imgOutcome = handleHubKeywordDetailImgKey(hub, key);
    if (imgOutcome !== null) return imgOutcome;
  }
  if (key === 'CLR') return handleHubClrKey(hub);
  const ok = key === 'OK' || key === 'Enter';
  if (state.view === 'main') return handleHubMainViewKey(hub, key, ok);
  if (state.view === 'endmenu') {
    if (key === 'up' || key === 'down' || key === 'left' || key === 'right') {
      return shiftSel(key, ROP2_COLLECTION_ENDMENU.total, ROP2_LEAF_GEOMETRY.keyword.cols);
    }
    if (ok) { openDetail('end'); return 'detail:open'; }
    return 'none';
  }
  if (state.view === 'keyword') return handleHubKeywordViewKey(hub, key, ok);
  if (state.view === 'char' || state.view === 'profile') return handleHubCharOrProfileKey(hub, key, ok, opts);
  if (state.view === 'detail') {
    if (ok) { backFromDetail(); return 'back'; }
    if (key === 'up' || key === 'down') return turnDetailPage(key);
    if (key === 'left' || key === 'right') return stepDetailEntry(key);
    return 'none';
  }
  return null;
}
