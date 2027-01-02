// @ts-check
/* Rop2 collection-hub adapter — lifecycle module (split from collection-hub.js; the collection-hub.js facade is the public entrypoint). */
import { ROP2_DRAW_BACK } from '../../../presentation/render/menu.js';
import { collectionOpenState } from '../../../application/collection.js';
import { makeFrameClock } from '../../../../../platform/primitives/frame-clock.js';
import { makePublisher, callSeam } from '../../../../../platform/shell/surface-contract.js';
import { getSubtitleState } from '.././backdrop.js';
import { hubBankText, FALLBACK, sectionRows, liveCounts, isHubThenable, moveHubClamp } from './shared.js';
import { advanceHubFrameClock, createCollectionHubState, stepHubMainProc } from './state.js';
import { exactHubGlobalFrame, currentHubGlobalFrame, liveHubMainFrame, hubContent, hubGame, hubMainLabels, hubMainHeading, hubKeywordIds, hubProfileIds, hubKeywordSwitch, hubKeywordAccess, hubProfileSwitch, hubShowHero, hubEndCells, hubCharRoster, hubCurrentDetailBody, hubDetailPages, hubCurrentDetail, hubVisibleRows, hubCursorTitle, hubDetailTotal, hubKwImgIdx, hubHeaderText, hubHeaderOpen } from './data.js';
import { clearHubTouchLatch, clearHubSubOwnerTouch, clearHubParkedTouch, activateHubMain, backHubToMain, syncHubDatasets, runHubProcGrant, persistHubRewardSave, confirmHubPopup, queueHubKwImgInput, replayHubKwImgInputs, cancelHubKwImgLoad, closeCollectionHub, openHubDetail, applyHubReadMark, turnHubDetailPage, stepHubDetailEntry, backHubFromDetail, shiftHubSel, isHubSelectClear } from './actions.js';
import { handleHubKey } from './key-handlers.js';
import { handleHubPointer } from './pointer-handlers.js';
import { buildHubPaintLeaf, paintCollectionHub, paintHubKwImage, paintHubKwImageHint } from './paint.js';

/**
 * @typedef {any} Rop2CollectionHubCtx
 * @typedef {any} Rop2CollectionHubRuntime
 */

/**
 * @param {Rop2CollectionHubCtx} ctx
 * @returns {Rop2CollectionHubRuntime}
 */
export function createCollectionHubRuntime(ctx) {
  const publish = makePublisher(ctx);
  const hfPen = (ctx.hfPen && typeof ctx.hfPen === 'object') ? ctx.hfPen : { color: '#ffffff' };
  if (typeof hfPen.color !== 'string') hfPen.color = '#ffffff';
  const frames = ctx.frameClock ?? ctx.frames ?? makeFrameClock(ctx, { fixed: true });
  const subtitleState = getSubtitleState(ctx);
  const open = collectionOpenState();
  const state = createCollectionHubState(open, subtitleState);
  /** @type {any} */
  const hub = { ctx, publish, hfPen, frames, subtitleState, state };
  hub.exactGlobalFrame = () => exactHubGlobalFrame(hub);
  hub.currentGlobalFrame = () => currentHubGlobalFrame(hub);
  hub.liveMainFrame = () => liveHubMainFrame(hub);
  hub.content = () => hubContent(hub);
  hub.game = () => hubGame(hub);
  hub.mainLabels = () => hubMainLabels(hub);
  hub.mainHeading = () => hubMainHeading(hub);
  hub.keywordIds = /** @param {number} cat */ (cat) => hubKeywordIds(hub, cat);
  hub.profileIds = /** @param {number} charId */ (charId) => hubProfileIds(hub, charId);
  hub.keywordSwitch = /** @param {number} id */ (id) => hubKeywordSwitch(hub, id);
  hub.keywordAccess = /** @param {number} cat */ (cat) => hubKeywordAccess(hub, cat);
  hub.profileSwitch = /** @param {number} id */ (id) => hubProfileSwitch(hub, id);
  hub.showHero = /** @param {number} charId */ (charId) => hubShowHero(hub, charId);
  hub.clearTouchLatch = () => clearHubTouchLatch(hub);
  hub.clearSubOwnerTouch = () => clearHubSubOwnerTouch(hub);
  hub.clearParkedTouch = () => clearHubParkedTouch(hub);
  hub.activateMain = () => activateHubMain(hub);
  hub.backToMain = () => backHubToMain(hub);
  hub.endCells = () => hubEndCells(hub);
  hub.charRoster = () => hubCharRoster(hub);
  hub.currentDetailBody = () => hubCurrentDetailBody(hub);
  hub.detailPages = () => hubDetailPages(hub);
  hub.currentDetail = () => hubCurrentDetail(hub);
  hub.visibleRows = () => hubVisibleRows(hub);
  hub.cursorTitle = () => hubCursorTitle(hub);
  hub.syncDatasets = () => syncHubDatasets(hub);
  hub.runProcGrant = () => runHubProcGrant(hub);
  hub.persistRewardSave = () => persistHubRewardSave(hub);
  hub.confirmPopup = () => confirmHubPopup(hub);
  hub.isThenable = isHubThenable;
  hub.queueKwImgInput = /** @param {any} entry */ (entry) => queueHubKwImgInput(hub, entry);
  hub.replayKwImgInputs = () => replayHubKwImgInputs(hub);
  hub.cancelKwImgLoad = () => cancelHubKwImgLoad(hub);
  hub.close = () => closeCollectionHub(hub);
  hub.detailTotal = () => hubDetailTotal(hub);
  hub.openDetail = /** @param {string} kind */ (kind) => openHubDetail(hub, kind);
  hub.applyReadMark = () => applyHubReadMark(hub);
  hub.turnDetailPage = /** @param {string} dir */ (dir) => turnHubDetailPage(hub, dir);
  hub.stepDetailEntry = /** @param {string} dir */ (dir) => stepHubDetailEntry(hub, dir);
  hub.backFromDetail = () => backHubFromDetail(hub);
  hub.shiftSel = /** @param {string} key @param {number} total @param {number} cols */ (key, total, cols) => shiftHubSel(hub, key, total, cols);
  hub.isSelectClear = isHubSelectClear;
  hub.handlePointer = /** @param {number} lx @param {number} ly */ (lx, ly) => handleHubPointer(hub, lx, ly);
  hub.moveClamp = moveHubClamp;
  hub.kwImgIdx = () => hubKwImgIdx(hub);
  hub.handleKey = /** @param {string} key @param {any} opts */ (key, opts) => handleHubKey(hub, key, opts);
  hub.headerText = () => hubHeaderText(hub);
  hub.headerOpen = () => hubHeaderOpen(hub);
  hub.buildHubPaintLeaf = /** @param {any} counts */ (counts) => buildHubPaintLeaf(hub, counts);
  hub.paintKwImage = () => paintHubKwImage(hub);
  hub.paintKwImageHint = /** @param {any} assets @param {boolean} shown */ (assets, shown) => paintHubKwImageHint(hub, assets, shown);
  hub.mount = () => mountCollectionHub(hub);
  hub.tick = /** @param {number} dtMs @param {any} globalFrame @param {any} opts */ (dtMs, globalFrame, opts) => tickCollectionHub(hub, dtMs, globalFrame, opts);
  hub.paint = /** @param {any} opts */ (opts) => paintCollectionHub(hub, opts);
  hub.dismiss = () => dismissCollectionHub(hub);
  hub.status = () => hubStatus(hub);
  return hub;
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {boolean}
 */
export function mountCollectionHub(hub) {
  const { state, publish, content, cancelKwImgLoad, ctx, exactGlobalFrame, syncDatasets } = hub;
  if (state.mounted) return false;
  try { ctx.onClearTouchPoint?.(); } catch { /* expected: optional touch-clear hook; a refusal must not block close/mount */ }
  const c = content();
  const sections = ['endings', 'keywords', 'chars'].map((s) => sectionRows(c, s));
  if (!c || sections.some((rows) => rows.length === 0) || !Array.isArray(c.profiles)) {
    publish('rop2CollectionError',
      'rop2 collection hub: content.json catalog missing (endings/keywords/chars/profiles required — hub refuses, nothing relaxed)');
    return false;
  }
  state.mounted = true;
  state.view = 'main';
  state.stateByte = 0;
  state.cursor = 0;
  state.sel = 0;
  state.cat = 0;
  state.gridFocus = true;
  state.charSel = 0;
  state.keyOpenCnt = 0;
  state.kwSel = 0;
  state.kwList = null;
  state.detailKind = null;
  state.detailPage = 0;
  state.popup = hubBankText(c, 't/T_MAINM', 14) ?? FALLBACK.msg; // setPopupMsg(4,14,80)
  state.reward = null;
  state.popupText = '';
  state.saveRequested = false;
  state.lastGrant = null;
  cancelKwImgLoad();
  // Native Collection_SetElementFunc @0x72f98 replaces the MainFrame render/
  // process callbacks: StartMenu_Render no longer runs while Collection owns
  // the screen.  Signal the title adapter to suspend its per-frame drawBack
  // step and subtitle cell advance so shared state advances exactly once.
  if (ctx && typeof ctx === 'object') ctx.collectionMounted = true;
  const liveFrame = callSeam(ctx.session, 'collectionMainFrame');
  state.mainFrame = Number.isInteger(liveFrame) ? (liveFrame | 0) : (exactGlobalFrame() ?? (ROP2_DRAW_BACK.frame | 0));
  state.pendingTouchX = -1; // MainFrame_initTouchPoint @0x5be94
  state.pendingTouchY = -1;
  publish('rop2CollectionError', '');
  syncDatasets();
  return true;
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @param {number} dtMs
 * @param {any} globalFrame
 * @param {any} opts
 * @returns {any}
 */
export function tickCollectionHub(hub, dtMs, globalFrame = undefined, opts = null) {
  const { state, ctx, currentGlobalFrame } = hub;
  if (!state.mounted || ctx?.collectionActivationPending) return null;
  // GameMenu_drawBack @0x47fd4 sources:
  // - MainFrame_Process @0x5bf9c steps the 0..1001 process word on every
  //   frame, whoever owns the render (@0x5bfac-@0x5bfc8).
  // - GameMenu_drawBack @0x47fd4 reads it: 0x4801c-0x48028 tests bit0 before
  //   stepping _iLineFrm (@0x48384-@0x483a8, 0..99), and 0x48104-0x48144 takes
  //   the same word modulo 3 for the alternating scanline offset.
  // - Waiting on the title/main menu therefore shifts the phase used by the
  //   next Collection frame; a private per-mount counter cannot.
  advanceHubFrameClock(hub, dtMs);
  const policy = opts?.policy ?? (globalFrame && typeof globalFrame === 'object' ? globalFrame.policy : undefined) ?? ctx.policy;
  stepHubMainProc(hub, policy);
  return { tick: currentGlobalFrame(), state: state.stateByte };
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {any}
 */
export function hubStatus(hub) {
  const { state, ctx, liveMainFrame } = hub;
  const counts = liveCounts(ctx.session);
  return {
    mounted: state.mounted,
    view: state.view,
    cursor: state.cursor,
    state: state.stateByte,
    stateByte: state.stateByte,
    sel: state.sel,
    cat: state.cat,
    gridFocus: state.gridFocus,
    charSel: state.charSel,
    keyOpenCnt: state.keyOpenCnt,
    kwSel: state.kwSel,
    kwList: Array.isArray(state.kwList) ? [...state.kwList] : null,
    detailKind: state.detailKind,
    detailPage: state.detailPage,
    kwImg: state.kwImg,
    artPending: state.kwImgPending !== null,
    granted: state.lastGrant && state.lastGrant.granted ? [state.lastGrant.granted.type] : [],
    counts: { endOpen: counts.endOpen, profileOpen: counts.profileOpen, keywordOpen: counts.keywordOpen },
    lastGrant: state.lastGrant,
    saveRequested: state.saveRequested,
    subCell: state.subCell,
    tick: liveMainFrame(),
    mainFrame: state.mainFrame,
    touchPending: state.pendingTouchX > 0,
    pendingTouch: state.pendingTouchX >= 0 ? { x: state.pendingTouchX, y: state.pendingTouchY } : null,
  };
}

/**
 * @param {Rop2CollectionHubRuntime} hub
 * @returns {boolean}
 */
export function dismissCollectionHub(hub) {
  const { state, backFromDetail, clearSubOwnerTouch, syncDatasets, backToMain, close } = hub;
  if (!state.mounted) return false;
  if (state.view === 'detail') { backFromDetail(); return true; }
  if (state.view === 'profile') {
    clearSubOwnerTouch(); // CharMenu_OnMsgOpen @0x2fbc0 -> MenuFrame_SetElementFunc @0x633c4
    state.sel = state.charSel;
    state.view = 'char';
    syncDatasets();
    return true;
  }
  if (state.view !== 'main') { backToMain(); return true; }
  return close();
}
