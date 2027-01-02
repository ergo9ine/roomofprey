// @ts-check
/* RoP2 host ADAPTER — COLLECTION HUB (the out-of-game Collection screen).
 *
 *  Native shell (words pinned in tests/rop2-collection-faithful.test.js +
 *  tests/rop2-hub-children-faithful.test.js, decoded in
 *  .analysis/rop2/sweep-collection.md): `Collection_OnMsgOpen @0x742b8` /
 *  `Collection_Render @0x744c0` / `Collection_KeyPressed @0x751e0` /
 *  `Collection_checkTouchPoint @0x73ba4` / `Collection_select @0x7442c`
 *  (cursor 0 → EndMenu S=9, 1 → CharMenu S=7, 2 → KeywordMenu S=8) /
 *  `Collection_Proc @0x7491c` (ONE 130/131/132 insert per cycle + the S=4 →
 *  SaveGame → S=5 edge). Entry is StartMenu row 3 only; the children are the
 *  shared notebook routines in hub chrome (mode byte 0).
 *
 *  Views here mirror the native states: 'main' (S=0..5) → 'endmenu' (S=9) /
 *  'char' (S=7) / 'keyword' (S=8 list) → 'profile' (S=7b CharInfo page) /
 *  'detail' (EndDsc S=9d / KeywordDsc S=8d / CharDsc S=7c paged text). Plans
 *  come from src/render/rop2/collection.js (native geometry + hit tests +
 *  draw ops, painted by `paintRoP2CollectionPlan` with the host art bundle);
 *  grid cursors move through the SHARED MenuFrame shifters
 *  (`menuShiftRow`/`menuShiftCurSel` — the same routines drive the notebook).
 *  Counts + the open-grant come from src/game/rop2/collection.js.
 *
 *  Close paths: CLR on main closes the hub (native: back to StartMenu);
 *  children CLR → main with the cursor PRESERVED (native
 *  Collection_OnMsgOpen(0) skips MenuFrame_setMenu via the beq @0x742e8);
 *  detail/profile CLR/OK → parent list with the cursor PRESERVED (all four
 *  back edges pass r0=0 = no re-init). Only the initial mount resets the
 *  cursor to 0 (the r0 != 0 setMenu path @0x74300).
 *
 *  ctx.session SEAM (all optional, guarded — the same objects saves.js uses):
 *   saveGameState()    -> the live `game` (char/keyword/profile banks,
 *                         itemSlots, showHero)
 *   saveProfileState() -> { endings: [4 bytes] } — the persistent ending bank
 *   saveRun()          -> persist run + item like GameData_SaveGame on the
 *                         Proc S=4 edge (saveRequested clears on success)
 *
 *  Fail closed: mount REFUSES (returns false, publishes rop2CollectionError)
 *  when the content catalog is missing — a hub over no catalog must never
 *  paint. A missing session only degrades the counts/gates/grants, never the
 *  rows. EMPTY lists (zero counts) are valid native states (header + no
 *  pills), not errors.
 *
 *  Dataset keys: rop2CollectionView (main|endmenu|char|profile|keyword|detail|
 *  closed), rop2CollectionRows (JSON of the visible row labels),
 *  rop2CollectionTitle (cursor row title), rop2CollectionDetail (JSON detail
 *  body incl. page/pages), rop2CollectionPaint (composed draw-plan audit incl.
 *  the host backdrop/subtitle/cancel layers), rop2CollectionError.
 */
import {
  ROP2_COLLECTION_SELECT,
  ROP2_COLLECTION_ENDMENU,
  collectionMainRowAt, collectionEndCellAt, collectionKeywordCellAt,
  collectionProfileCellAt, collectionDetailTouch, collectionSubtitleTap,
  collectionPortraitAction,
  describeRoP2CollectionDraw, paintRoP2CollectionPlan, roP2TapOutcome,
} from '../../presentation/render/collection.js';
import {
  ROP2_MENU_GEOMETRY, ROP2_LEAF_GEOMETRY, menuShiftRow, menuShiftCurSel, dscPages,
  ROP2_DRAW_BACK, rop2DrawBackStep,
} from '../../presentation/render/menu.js';
import { enabledKeywordIds, enabledProfileIds } from '../../domain/data/catalogs.js';
import {
  countOpenEndings, countOpenProfiles, countOpenKeywords,
  collectionOpenState, collectionSelectTarget, collectionTouchForState,
  collectionProcTick, collectionKeyForState, grantNextCollectionReward,
  markKeywordReadOpen, markProfileReadOpen,
} from '../../application/collection.js';
import { getSwitchKeyword } from '../../../../platform/classic/state.js';
import { getSwitchProfile, getSwitchListUpChar, CHAR_ROSTER_IDS } from '../../domain/state.js';
import { makeFrameClock } from '../../../../platform/primitives/frame-clock.js';
import { makePublisher, callSeam, clientPointer, jsonCap, bankText } from '../../../../platform/shell/surface-contract.js';
import { getRoP2FrameSliceMs } from '../../domain/cadence.js';
import { paintRoP2HostBackdrop, paintRoP2HostCancel, paintRoP2HostSubTitle, getSubtitleState } from './backdrop.js';
import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import { dmFillRectAlphaRGB, dmFillRectRGB } from '../../presentation/render/prim565.js';
import { ROP2_SAVE_POPUP } from '../../presentation/render/secondary.js';
import { blitRop2Image } from '../../presentation/render/index.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

/**
 * @typedef {any} RoP2CollectionHubCtx
 * @typedef {any} RoP2CollectionHubState
 * @typedef {any} RoP2CollectionHubRuntime
 * @typedef {{ color: string }} RoP2CollectionHfPen
 */

/**
 * @param {any} content
 * @param {string} bankName
 * @param {any} id
 * @returns {string | null}
 */
function hubBankText(content, bankName, id) {
  return bankText(content, bankName, /** @type {any} */ (id));
}

/**
 * @param {any} g
 * @param {any} result
 * @param {any} state
 * @param {any} policy
 * @returns {boolean}
 */
function deferBagFullHubReward(g, result, state, policy) {
  if (!result.granted || result.granted.inserted !== false) return false;
  if (!applyRoP2Patch(policy, 'ROP2-B19', 'Collection_Proc:defer-bag-full-reward', { kind: result.granted.kind, bit: result.granted.bit })) {
    return false;
  }
  if (Number.isInteger(result.granted.bit)) {
    g.collSwitch = (g.collSwitch ?? 0) & ~(1 << result.granted.bit);
  }
  state.lastGrant = null;
  state.stateByte = 0;
  state.reward = null;
  return true;
}

/**
 * @param {any} session
 * @param {any} g
 * @returns {boolean}
 */
function hubHasNoActiveRun(session, g) {
  if (!g) return true;
  if (typeof session?.hasRun === 'function') return session.hasRun() === false;
  if (typeof session?.hasRun === 'boolean') return session.hasRun === false;
  if (typeof session?.titleHasSave === 'function') return session.titleHasSave() === false;
  return false;
}

/**
 * @param {number} lx
 * @param {number} ly
 * @param {any} isClear
 * @param {any} policy
 * @returns {boolean}
 */
function isHubKeywordCancelTap(lx, ly, isClear, policy) {
  if (ly >= 391) return true;
  if (!isClear(lx, ly)) return false;
  return applyRoP2Patch(policy, 'ROP2-B20', 'KeywordMenu_checkTouchPoint:cancel-corner', { x: lx, y: ly });
}

/**
 * @param {any} state
 * @param {any} policy
 * @returns {void}
 */
function syncKeywordRenderFocus(state, policy) {
  if (!state.gridFocus && applyRoP2Patch(policy, 'ROP2-B20', 'KeywordMenu_Render:preserve-kwtab-focus', { gridFocus: state.gridFocus })) {
    return;
  }
  state.gridFocus = true;
}

/**
 * @param {RoP2CollectionHfPen} hfPen
 * @param {any} auditPen
 * @param {any} policy
 * @returns {void}
 */
function applyHubRenderBoundaryPen(hfPen, auditPen, policy) {
  if (typeof auditPen !== 'string') return;
  if (auditPen !== '#ffffff' && applyRoP2Patch(policy, 'ROP2-B21', 'Collection_Render:reset-global-pen-boundary', { auditPen })) {
    hfPen.color = '#ffffff';
    return;
  }
  hfPen.color = auditPen;
}

/* M_SUB subtitle action per hub view (_iSubTitleIndex writers: Collection
 *  main 6 @0x742e0, endmenu 9 @0x74460, char 7 @0x744a0, keyword 8 @0x74484;
 *  the detail/profile Opens rewrite nothing, so the parent action stays). */
const HUB_SUBTITLE = Object.freeze({ main: 6, endmenu: 9, char: 7, keyword: 8, profile: 7, detail: 6 });

/* Verified content.json fallbacks (bankText misses degrade, never throw). */
const FALLBACK = Object.freeze({
  labels: ['엔딩 리스트', '캐릭터 파일', '키워드 파일'],
  heading: '달성도',
  slash: '/',
  msg: '확인할 컬렉션 항목을;선택하십시오.',
  kwLocked: '미입수 키워드',
  endLocked: '미입수 엔딩',
  rewardLine: '아이템 입수',
  saving: '저장중',
  saved: '저장완료',
});

/**
 * @param {any} content
 * @param {string} section
 * @returns {any[]}
 */
function sectionRows(content, section) {
  if (section === 'endings') {
    return [...(content?.endings ?? [])].sort((a, b) => a.id - b.id)
      .map((r) => ({ title: String(r.title ?? ''), body: String(r.dsc ?? ''), subject: String(r.outline ?? '') }));
  }
  if (section === 'keywords') {
    return [...(content?.keywords ?? [])].sort((a, b) => a.id - b.id)
      .map((r) => ({ title: String(r.subject ?? r.name ?? ''), body: String(r.dsc ?? '') }));
  }
  return [...(content?.chars ?? [])].sort((a, b) => a.id - b.id)
    .map((r) => ({ title: String(r.name ?? ''), body: String(r.job ?? '') }));
}

/* Persistent ending bit per id (getSwitchEnd @0x40208: LSB-first 1-bit rows). */
/**
 * @param {any} endings
 * @param {number} id
 * @returns {boolean}
 */
function endingOpenAt(endings, id) {
  const bytes = Array.isArray(endings) ? endings : [];
  return ((((bytes[id >> 3] ?? 0) >>> (id & 7)) & 1) === 1);
}

/**
 * @param {any} session
 * @returns {any}
 */
function liveCounts(session) {
  try {
    const game = callSeam(session, 'saveGameState');
    const profile = callSeam(session, 'saveProfileState');
    const endings = profile && Array.isArray(profile.endings) ? profile.endings : [];
    return {
      endOpen: countOpenEndings(endings),
      profileOpen: game ? countOpenProfiles(game) : 0,
      keywordOpen: game ? countOpenKeywords(game) : 0,
      endings,
      game,
    };
  } catch {
    return { endOpen: 0, profileOpen: 0, keywordOpen: 0, endings: [], game: null };
  }
}

/** @type {Record<string, number>} */
const MAIN_VIEW_KEY_NUM = Object.freeze({ up: -1, down: -2 });

/**
 * @param {any} state
 * @param {any} keywordIds
 * @param {any} keywordSwitch
 * @param {number} cat
 * @returns {any}
 */
function runHubNativeKeywordInit(state, keywordIds, keywordSwitch, cat = state.cat) {
  let openCount = 0;
  for (const id of keywordIds(cat)) {
    if ((keywordSwitch(id) | 0) !== 0) openCount += 1;
  }
  state.keyOpenCnt = openCount;
  state.kwList = keywordIds(cat);
  state.kwSel = 0;
  return state.kwList;
}

/**
 * @param {RoP2CollectionHubRuntime} h
 * @param {string} key
 * @returns {string | null}
 */
function handleHubKeywordDetailImgKey(h, key) {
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
 * @param {RoP2CollectionHubRuntime} h
 * @returns {string}
 */
function handleHubClrKey(h) {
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
 * @param {RoP2CollectionHubRuntime} h
 * @param {string} key
 * @param {boolean} ok
 * @returns {string}
 */
function handleHubMainViewKey(h, key, ok) {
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
 * @param {RoP2CollectionHubRuntime} h
 * @param {string} key
 * @param {boolean} ok
 * @returns {string}
 */
function handleHubKeywordViewKey(h, key, ok) {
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
 * @param {RoP2CollectionHubRuntime} h
 * @param {string} key
 * @param {boolean} ok
 * @param {any} opts
 * @returns {string}
 */
function handleHubCharOrProfileKey(h, key, ok, opts) {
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
 * @param {RoP2CollectionHubRuntime} h
 * @param {number} dtMs
 * @returns {void}
 */
function advanceHubFrameClock(h, dtMs) {
  const { ctx, frames, state, exactGlobalFrame, currentGlobalFrame } = h;
  let livePeriod = getRoP2FrameSliceMs();
  if (typeof ctx.gameplayCadence === 'function') livePeriod = ctx.gameplayCadence();
  else if (Number.isFinite(ctx.gameTickMs) && ctx.gameTickMs > 0 && ctx.gameTickMs !== 50) livePeriod = ctx.gameTickMs;
  const customCadence = livePeriod !== 50;
  const prevTickMs = frames.tickMs;
  if (customCadence) frames.tickMs = livePeriod;
  try {
    frames.advance(dtMs, /** @param {number} frameIndex */ (frameIndex) => {
      const live = callSeam(ctx.session, 'collectionMainFrame');
      if (Number.isInteger(live)) state.mainFrame = live | 0;
      else if (ctx.frameClock || ctx.frames) state.mainFrame = frameIndex;
      else if (exactGlobalFrame() !== null) state.mainFrame = currentGlobalFrame();
      else state.mainFrame = (state.mainFrame | 0) + 1;
      state.pendingTouchX = -1; // MainFrame_initTouchPoint @0x5be94
      state.pendingTouchY = -1;
      rop2DrawBackStep(ROP2_DRAW_BACK, undefined, state.mainFrame);
    });
  } finally {
    if (customCadence) frames.tickMs = prevTickMs;
  }
}

/**
 * @param {any} open
 * @param {any} subtitleState
 * @returns {any}
 */
function createCollectionHubState(open, subtitleState) {
  return {
    mounted: false,
    view: 'closed', // main | endmenu | char | profile | keyword | detail | closed
    stateByte: open.state, // native S (0/1/2/3/4/5 on main; 7/8/9 on children)
    cursor: 0, // main-view cursor (section index 0..2)
    sel: 0, // list/grid cursor (global entry index; doubles as the detail entry)
    cat: 0, // keyword tab 0..3
    gridFocus: true, // keyword list (true) vs tab-strip (false) focus
    charSel: 0, keyOpenCnt: 0, kwSel: 0, kwList: null, // roster index + native KeywordMenu state
    detailKind: null, // 'end' | 'keyword' | 'profile' (detail view only)
    detailPage: 0, // dsc page (initPageText re-inits to 0 on every entry step)
    popup: '', // Text(4,14) list-state message (setPopupMsg(4,14,80) at open)
    reward: null, // { iconIdx, name, line } while S=1/2/3
    popupText: '', // Text(0,14/15) while S=4/5
    saveRequested: false, // Proc S=4 edge asked for SaveGame; clears once the wired saveRun seam confirms it
    lastGrant: null,
    kwImg: null, // _isKeyImgShow+1: the shown ic/IMG_CU_%02d index (KeywordDsc '0')
    kwImgPending: null, // in-flight KeywordDscMenu_loadKeywordImg @0x593b8 before _isKeyImgShow=1 @0x5aff4
    kwImgQueued: [], // input delivered by the GL FIFO after the synchronous load @0x593f4 returns
    kwImgLoadGen: 0,
    get subCell() { return subtitleState.cell; },
    set subCell(val) { subtitleState.cell = val % 16; },
    mainFrame: 0, // the live MainFrame word the backdrop/dn-arrow phase reads (GameMenu_drawBack @0x4801c / EventMgr_drawDnArrow @0x39ed4)
    pendingTouchX: -1,
    pendingTouchY: -1,
  };
}

/**
 * @param {RoP2CollectionHubRuntime} h
 * @param {any} policy
 * @returns {void}
 */
function stepHubMainProc(h, policy) {
  const { state, runProcGrant, persistRewardSave, content } = h;
  if (state.view !== 'main') return;
  if (state.stateByte === 0) { runProcGrant(); return; }
  if (state.stateByte !== 4) return;
  const step = collectionProcTick(4);
  state.stateByte = step.state;
  state.saveRequested = state.saveRequested || step.saved;
  // Approved ROP2-B02: capture persistRewardSave() and swap popup text on failure
  const saveOk = step.saved ? persistRewardSave() : true;
  if (step.saved && saveOk) state.saveRequested = false;
  if (step.state === 5) {
    const showFailure = !saveOk
      && applyRoP2Patch(policy, 'ROP2-B02', 'Collection_Proc:save-write-failure', { state: step.state, saved: step.saved });
    state.popupText = showFailure
      ? ROP2_SAVE_POPUP.failTexts.normal
      : (hubBankText(content(), 't/T_SYS', 15) ?? FALLBACK.saved);
  }
}

/**
 * @param {RoP2CollectionHubCtx} ctx
 * @returns {RoP2CollectionHubRuntime}
 */
function createCollectionHubRuntime(ctx) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {number | null}
 */
function exactHubGlobalFrame(hub) {
  const { ctx } = hub;
  if (typeof ctx.globalFrame === 'function') return ctx.globalFrame() | 0;
  if (typeof ctx.globalFrame === 'number') return ctx.globalFrame | 0;
  if (typeof ctx.session?.gameFrameCount === 'function') return ctx.session.gameFrameCount() | 0;
  if (typeof ctx.session?.gameFrameCount === 'number') return ctx.session.gameFrameCount | 0;
  if (typeof ctx.session?.gameoverFrameCount === 'function') return ctx.session.gameoverFrameCount() | 0;
  return null;
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {number}
 */
function currentHubGlobalFrame(hub) {
  const { frames, exactGlobalFrame } = hub;
  return exactGlobalFrame() ?? frames.frames;
}

/* The word GameMenu_drawBack @0x4801c reads for THIS paint: the live
 *  process MainFrame seam first, then a host-supplied global clock, then
 *  the last stepped value. */
/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {number}
 */
function liveHubMainFrame(hub) {
  const { ctx, state, exactGlobalFrame } = hub;
  const live = callSeam(ctx.session, 'collectionMainFrame');
  if (Number.isInteger(live)) return live | 0;
  const gf = exactGlobalFrame();
  return gf !== null ? gf : (state.mainFrame | 0);
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {any}
 */
function hubContent(hub) {
  const { ctx } = hub;
  return ctx.content?.() ?? null;
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {any}
 */
function hubGame(hub) {
  const { ctx } = hub;
  try {
    return callSeam(ctx.session, 'saveGameState') ?? null;
  } catch {
    return null;
  }
}

/* Native hub rows are the FIXED bank strings Text(4,15/16/17) (r7=0xf
 *  @0x745f8, +1/row @0x746c8) — never count strings. */
/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {string[]}
 */
function hubMainLabels(hub) {
  const { content } = hub;
  const c = content();
  return [15, 16, 17].map((id, i) => hubBankText(c, 't/T_MAINM', id) ?? FALLBACK.labels[i]);
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {string}
 */
function hubMainHeading(hub) {
  const { content } = hub;
  return hubBankText(content(), 't/T_MAINM', 13) ?? FALLBACK.heading;
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} cat
 * @returns {any[]}
 */
function hubKeywordIds(hub, cat) {
  const { content } = hub;
  return enabledKeywordIds(content(), cat, null); // hub lists countAll (no predicate)
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} charId
 * @returns {any[]}
 */
function hubProfileIds(hub, charId) {
  const { content, game } = hub;
  const g = game();
  if (!g) return enabledProfileIds(content(), charId, null);
  try {
    getSwitchProfile(g, 0);
  } catch {
    return enabledProfileIds(content(), charId, null); // bank absent: all listed (degraded)
  }
  const gateFn = /** @param {number} id */ (id) => {
    try {
      return getSwitchProfile(g, id) !== 0;
    } catch {
      return false;
    }
  };
  return enabledProfileIds(content(), charId, /** @type {any} */ (gateFn));
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} id
 * @returns {number}
 */
function hubKeywordSwitch(hub, id) {
  const { game } = hub;
  const g = game();
  if (!g) return 0;
  try {
    const v = getSwitchKeyword(g, id);
    return Number.isInteger(v) ? v : 0;
  } catch {
    return 0;
  }
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} cat
 * @returns {number}
 */
function hubKeywordAccess(hub, cat) {
  const { game } = hub;
  const g = game();
  if (g && Array.isArray(g.keywordAccessStatus) && Number.isInteger(g.keywordAccessStatus[cat])) {
    return g.keywordAccessStatus[cat] & 0xff;
  }
  return cat === 3 ? 2 : 0;
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} id
 * @returns {number}
 */
function hubProfileSwitch(hub, id) {
  const { game } = hub;
  const g = game();
  if (!g) return 0;
  try {
    const v = getSwitchProfile(g, id);
    return Number.isInteger(v) ? v : 0;
  } catch {
    return 0;
  }
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} charId
 * @returns {number}
 */
function hubShowHero(hub, charId) {
  const { game } = hub;
  const g = game();
  const v = g ? g.showHero : undefined;
  if (v === undefined) return 1; // absent bank degrades to shown (normal portraits)
  // GameData_getSwitchShowHero @0x40be8: char 0 is low byte, char 4 is high byte
  if (charId === 0) return v & 0xff;
  if (charId === 4) return (v >> 8) & 0xff;
  return 1;
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {void}
 */
function clearHubTouchLatch(hub) {
  const { state } = hub;
  state.pendingTouchX = -1;
  state.pendingTouchY = -1;
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {void}
 */
function clearHubSubOwnerTouch(hub) {
  const { ctx, clearTouchLatch } = hub;
  clearTouchLatch();
  try { ctx.onClearTouchPoint?.(); } catch { /* expected: optional hook */ }
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {void}
 */
function clearHubParkedTouch(hub) {
  const { clearSubOwnerTouch } = hub;
  clearSubOwnerTouch();
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {string}
 */
function activateHubMain(hub) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {void}
 */
function backHubToMain(hub) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {any[]}
 */
function hubEndCells(hub) {
  const { ctx, content } = hub;
  const c = content();
  const rows = sectionRows(c, 'endings').slice(0, 30);
  const { endings } = liveCounts(ctx.session);
  while (rows.length < 30) rows.push({ title: '', body: '', subject: '' });
  return rows.map((r, id) => ({
    title: r.title, body: r.body, subject: r.subject, open: endingOpenAt(endings, id),
    // EndMenu_drawBg paints through KeywordMenu_drawIcon @0x73788, whose
    // same-room test (signed room == Map_getMapIndex @0x59b64) reads -1 out
    // of game (moveq/subeq @0x5d21c-0x5d220): no shipped room byte (0..41)
    // ever equals it, so hub cells always take the grey arm, never gold.
    sameRoom: c?.keywords?.[id]?.roomIdx === -1,
  }));
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {any[]}
 */
function hubCharRoster(hub) {
  const { content, game } = hub;
  const c = content();
  const chars = [...(c?.chars ?? [])].sort((a, b) => a.id - b.id);
  const g = game();
  if (!g) return chars; // no session: all listed (degraded, never empty)
  let gate = null;
  try {
    getSwitchListUpChar(g, 0);
    gate = /** @param {number} id */ (id) => {
      try {
        const v = getSwitchListUpChar(g, id);
        return v === 1 || v === 2;
      } catch {
        return false;
      }
    };
  } catch {
    gate = null; // bank absent: all listed (degraded)
  }
  // Enabled-only rows: GameData_getCountEnableChar(1) @0x40a20 OUT OF GAME.
  // The mode-1 gate reads _bInGame (GOT slot 0x1dc → @0xa2d24, ldrb/cmp/beq
  // @0x40aa8-0x40ab4 — the same byte Map_getMapIndex reads), so the title
  // hub always takes the ListUpChar arm over ids 0..8 (cmp r4,#9 @0x40a98)
  // admitting values {1,2} (cmp #1 @0x40a6c / cmp #2 @0x40a74; CharMenu_init
  // lists the return count @0x2fec0, so value-2 rows ARE listed). Cleared
  // CharSwitch rows stay listed while their ListUp latch holds 1/2; catalog
  // id 9+ is never enumerated. A zero bank lists NOTHING (valid native
  // state); unknown chars are unlisted, not greyed.
  if (!gate) return chars;
  return chars.filter((r) => Number.isInteger(r.id) && r.id >= 0 && r.id < CHAR_ROSTER_IDS && gate(r.id));
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {string}
 */
function hubCurrentDetailBody(hub) {
  const { state, endCells, content, keywordIds, charRoster, profileIds } = hub;
  if (state.detailKind === 'end') {
    const cell = endCells()[state.sel] ?? null;
    return cell ? cell.body : '';
  }
  if (state.detailKind === 'keyword') {
    const c = content();
    const id = keywordIds(state.cat)[state.sel];
    return String(c?.keywordById?.get(id)?.dsc ?? '');
  }
  if (state.detailKind === 'profile') {
    const c = content();
    const roster = charRoster();
    const charId = roster[state.charSel]?.id ?? 0;
    const id = profileIds(charId)[state.sel];
    return String(c?.profileById?.get(id)?.dsc ?? '');
  }
  return '';
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {number}
 */
function hubDetailPages(hub) {
  const { currentDetailBody } = hub;
  const laid = dscPages({ dsc: currentDetailBody() });
  return Math.max(1, laid.length);
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {any}
 */
function hubCurrentDetail(hub) {
  const { state, endCells, content, keywordIds, keywordSwitch, charRoster, profileIds, profileSwitch } = hub;
  if (state.detailKind === 'end') {
    const cell = endCells()[state.sel] ?? null;
    if (!cell) return null;
    const sw = cell.open ? 1 : 0;
    return {
      title: cell.title, body: cell.body, subject: cell.subject, sw,
      number: state.sel, kind: 'end',
    };
  }
  if (state.detailKind === 'keyword') {
    const c = content();
    const ids = keywordIds(state.cat);
    const id = ids[state.sel];
    const row = id === undefined ? null : c?.keywordById?.get(id) ?? null;
    if (!row) return null;
    return {
      title: String(row.subject ?? ''), body: String(row.dsc ?? ''), sw: keywordSwitch(id),
      number: state.sel, kind: 'keyword', // drawTitle number = list position (ldrb [element])
    };
  }
  if (state.detailKind === 'profile') {
    const c = content();
    const roster = charRoster();
    const charId = roster[state.charSel]?.id ?? 0;
    const id = profileIds(charId)[state.sel];
    const row = id === undefined ? null : c?.profileById?.get(id) ?? null;
    if (!row) return null;
    return {
      title: String(row.subject ?? ''), body: String(row.dsc ?? ''), sw: profileSwitch(id),
      number: state.sel, kind: 'profile',
    };
  }
  return null;
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {any[]}
 */
function hubVisibleRows(hub) {
  const { state, mainLabels, endCells, charRoster, content, profileIds, keywordIds, currentDetail } = hub;
  if (state.view === 'main') return mainLabels();
  if (state.view === 'endmenu') return endCells().map(/** @param {any} c @param {number} i */ (c, i) => `#${i} ${c.title}`);
  if (state.view === 'char') return charRoster().map(/** @param {any} r */ (r) => String(r.name ?? ''));
  if (state.view === 'profile') {
    const c = content();
    const roster = charRoster();
    const charId = roster[state.charSel]?.id ?? 0;
    return profileIds(charId).map(/** @param {number} id */ (id) => String(c?.profileById?.get(id)?.subject ?? `#${id}`));
  }
  if (state.view === 'keyword') {
    const c = content();
    return keywordIds(state.cat).map(/** @param {number} id */ (id) => String(c?.keywordById?.get(id)?.subject ?? `#${id}`));
  }
  if (state.view === 'detail') {
    const d = currentDetail();
    return d ? [d.title] : [];
  }
  return [];
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {string}
 */
function hubCursorTitle(hub) {
  const { state, mainLabels, endCells, content, charRoster, visibleRows } = hub;
  if (state.view === 'main') return mainLabels()[state.cursor] ?? '';
  if (state.view === 'endmenu') {
    const cell = endCells()[state.sel];
    if (!cell) return '';
    // The footer titles locked cells with Text(4,20) — the dataset mirrors
    // what the player reads.
    return cell.open ? cell.title : (hubBankText(content(), 't/T_MAINM', 20) ?? FALLBACK.endLocked);
  }
  if (state.view === 'char') return charRoster()[state.sel]?.name ?? '';
  if (state.view === 'profile' || state.view === 'keyword') {
    return visibleRows()[state.sel] ?? '';
  }
  if (state.view === 'detail') return visibleRows()[0] ?? '';
  return '';
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {void}
 */
function syncHubDatasets(hub) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {any}
 */
function runHubProcGrant(hub) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {boolean}
 */
function persistHubRewardSave(hub) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {boolean}
 */
function confirmHubPopup(hub) {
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

/**
 * @param {any} value
 * @returns {boolean}
 */
function isHubThenable(value) {
  return value !== null && (typeof value === 'object' || typeof value === 'function') && typeof value.then === 'function';
}

/* KeywordDscMenu_KeyPressed @0x5af10 runs the synchronous
 *  KeywordDscMenu_loadKeywordImg @0x593b8 (0x593f4 GM_LoadImage) before it
 *  sets _isKeyImgShow at 0x5aff0-0x5aff4. A key/touch that arrives during
 *  that load waits on the GL thread FIFO and executes only after the shown
 *  flag is set; queue it here and replay it against that resulting owner. */
/**
 * @param {RoP2CollectionHubRuntime} hub
 * @param {any} entry
 * @returns {string}
 */
function queueHubKwImgInput(hub, entry) {
  const { state } = hub;
  state.kwImgQueued.push(entry);
  return 'kw-img:queued';
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {void}
 */
function replayHubKwImgInputs(hub) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {void}
 */
function cancelHubKwImgLoad(hub) {
  const { state } = hub;
  const hadPending = state.kwImgPending !== null;
  state.kwImg = null;
  state.kwImgPending = null;
  state.kwImgLoadGen += 1;
  if (hadPending) state.kwImgQueued = [];
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {boolean}
 */
function closeCollectionHub(hub) {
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

/* Detail entry totals (the list element each DscLeftRight steps). */
/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {number}
 */
function hubDetailTotal(hub) {
  const { state, keywordIds, charRoster, profileIds } = hub;
  if (state.detailKind === 'end') return ROP2_COLLECTION_ENDMENU.total;
  if (state.detailKind === 'keyword') return keywordIds(state.cat).length;
  if (state.detailKind === 'profile') {
    const roster = charRoster();
    return profileIds(roster[state.charSel]?.id ?? 0).length;
  }
  return 0;
}

/* Open the detail for the current list cursor (page reset + read mark —
 *  selectKeyword/selectInfo re-read on every open AND every entry step). */
/**
 * @param {RoP2CollectionHubRuntime} hub
 * @param {string} kind
 * @returns {void}
 */
function openHubDetail(hub, kind) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {boolean}
 */
function applyHubReadMark(hub) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @param {string} dir
 * @returns {string}
 */
function turnHubDetailPage(hub, dir) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @param {string} dir
 * @returns {string}
 */
function stepHubDetailEntry(hub, dir) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {void}
 */
function backHubFromDetail(hub) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @param {string} key
 * @param {number} total
 * @param {number} cols
 * @returns {string}
 */
function shiftHubSel(hub, key, total, cols) {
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
function isHubSelectClear(lx, ly) {
  // MenuFrame_selectClear @0x61c28: bottom strip (0,391,240,9) or corner (190,370,50,30)
  return (lx >= 0 && lx <= 240 && ly >= 391 && ly <= 400) ||
         (lx >= 190 && lx <= 240 && ly >= 370 && ly <= 400);
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleHubMainPointer(hub, lx, ly) {
  const { state, syncDatasets } = hub;
  if (isHubSelectClear(lx, ly)) {
    if (state.stateByte === 0) { closeCollectionHub(hub); return 'dismiss'; }
    return 'none';
  }
  const touch = collectionTouchForState(state.stateByte);
  if (touch === 'ok-synth' && confirmHubPopup(hub)) return 'popup:confirm';
  if (touch !== 'row-scan') return 'none'; // S=4 ignores every tap
  const row = collectionMainRowAt(lx, ly, state.cursor);
  const verdict = roP2TapOutcome(row, state.cursor);
  if (verdict === 'move') { state.cursor = row; syncDatasets(); return 'move'; }
  if (verdict === 'activate') return activateHubMain(hub);
  return 'none';
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleHubEndmenuPointer(hub, lx, ly) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string | null}
 */
function handleHubKeywordScrollbarPointer(hub, lx, ly) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string | null}
 */
function handleHubKeywordTabsPointer(hub, lx, ly) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleHubKeywordPointer(hub, lx, ly) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleHubCharPointer(hub, lx, ly) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleHubProfilePointer(hub, lx, ly) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string | null}
 */
function handleHubDetailPointer(hub, lx, ly) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} lx
 * @param {number} ly
 * @returns {string | null}
 */
function handleHubPointer(hub, lx, ly) {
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

/**
 * @param {number} next
 * @param {number} total
 * @returns {number}
 */
function moveHubClamp(next, total) {
  if (total <= 0) return 0;
  return ((next % total) + total) % total;
}

/* _keyDscIdx+1 (ItemData_getKeywordImgIdx @0x58f00): -1 = none. */
/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {number}
 */
function hubKwImgIdx(hub) {
  const { state, keywordIds, content } = hub;
  if (state.view !== 'detail' || state.detailKind !== 'keyword') return -1;
  const id = keywordIds(state.cat)[state.sel];
  const row = id === undefined ? null : content()?.keywordById?.get(id) ?? null;
  return Number.isInteger(row?.imgIdx) ? row.imgIdx : -1;
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @param {string} key
 * @param {any} opts
 * @returns {string | null}
 */
function handleHubKey(hub, key, opts = null) {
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

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {string}
 */
function hubHeaderText(hub) {
  const { mainHeading } = hub;
  // The bare Text(4,13) label — describe appends " n/total" ("%s %d%s%d").
  return mainHeading();
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {number}
 */
function hubHeaderOpen(hub) {
  const { state, ctx } = hub;
  const counts = liveCounts(ctx.session);
  if (state.view === 'endmenu') return counts.endOpen;
  if (state.view === 'char') return counts.profileOpen;
  if (state.view === 'keyword') return counts.keywordOpen;
  return 0;
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @param {any} counts
 * @returns {any}
 */
function buildHubPaintLeaf(hub, counts) {
  const { state, ctx, hfPen, mainHeading, mainLabels, headerText, endCells, headerOpen, syncDatasets, keywordSwitch, keywordAccess, charRoster, profileSwitch, showHero, liveMainFrame, currentDetail, detailTotal, detailPages, content } = hub;
  if (state.view === 'main') {
    const percent = Math.floor((100 * (counts.endOpen + counts.profileOpen + counts.keywordOpen)) / 285);
    return describeRoP2CollectionDraw({
      view: 'main', heading: mainHeading(), rows: mainLabels(), sel: state.cursor,
      percent, popup: state.popup, popupState: state.stateByte,
      reward: state.reward, popupText: state.popupText, tick: liveMainFrame(),
    });
  }
  if (state.view === 'endmenu') {
    return describeRoP2CollectionDraw({
      view: 'endmenu', heading: headerText(), cells: endCells(), sel: state.sel,
      openTotal: headerOpen(), lockedLabel: hubBankText(content(), 't/T_MAINM', 20) ?? FALLBACK.endLocked,
    });
  }
  if (state.view === 'keyword') {
    // ORIGINAL-BUG P2-S12-01: KeywordMenu_Render @0x5a84c-0x5a858 unconditionally clears _keyWordTab before rendering, forcing grid focus.
    syncKeywordRenderFocus(state, resolveRoP2PatchPolicy(ctx.policy));
    syncDatasets();
    return describeRoP2CollectionDraw({
      view: 'keyword', heading: headerText(), openTotal: headerOpen(), cat: state.cat, sel: state.sel,
      gridFocus: state.gridFocus, content: content(), kwSwitch: /** @param {number} id */ (id) => keywordSwitch(id),
      kwAccess: /** @param {number} catId */ (catId) => keywordAccess(catId), mapIndex: -1, policy: ctx.policy,
    });
  }
  if (state.view === 'char') {
    const roster = charRoster();
    return describeRoP2CollectionDraw({
      view: 'char', heading: headerText(), openTotal: headerOpen(),
      cells: roster.map(/** @param {any} r */ (r) => ({ name: String(r.name ?? ''), job: String(r.job ?? '') })),
      sel: Math.min(state.sel, Math.max(0, roster.length - 1)),
    });
  }
  if (state.view === 'profile') {
    const roster = charRoster();
    const charId = roster[state.charSel]?.id ?? 0;
    return describeRoP2CollectionDraw({
      view: 'profile', charId, sel: state.sel, content: content(),
      profileSwitch: /** @param {number} id */ (id) => profileSwitch(id),
      charAction: collectionPortraitAction(charId, { showHero: showHero(charId) }), tick: liveMainFrame(),
    });
  }
  if (state.view === 'detail') {
    const d = currentDetail();
    if (!d) throw new Error('detail opened with no entry (fail closed)');
    const locked = (state.detailKind === 'end' && d.sw === 0) || (state.detailKind === 'keyword' && d.sw < 2);
    const pages = locked ? 1 : detailPages();
    const tgm = ROP2_MENU_GEOMETRY.tgm;
    return describeRoP2CollectionDraw({
      view: 'detail', dscKind: state.detailKind, listTotal: detailTotal(),
      detail: { number: d.number, title: d.title, subject: d.subject, body: d.body, sw: d.sw },
      page: state.detailPage, pages,
      // ORIGINAL-BUG P2-S07-R4-V02: CharDscMenu_drawText @0x2e90c calls KeywordMenu_drawTitle @0x2e960 before HF_SetColor(0xffffff) @0x2e968
      headingColor: (state.detailKind === 'profile' && ctx.hfPen && typeof ctx.hfPen === 'object') ? ctx.hfPen.color : null,
      lockedLabel: state.detailKind === 'end' ? (hubBankText(content(), 't/T_MAINM', 20) ?? FALLBACK.endLocked) : (hubBankText(content(), 't/T_MAINM', 19) ?? FALLBACK.kwLocked),
      labels: {
        locked: hubBankText(content(), 't/T_MAINM', 19) ?? FALLBACK.kwLocked,
        kwHeardTitle: hubBankText(content(), 't/T_GM', tgm.lockedKeyword) ?? FALLBACK.kwLocked,
        kwHeardLine: hubBankText(content(), 't/T_GM', 29) ?? FALLBACK.kwLocked,
      },
      activePen: hfPen.color, policy: ctx.policy,
    });
  }
  return null;
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {number}
 */
function hubSubtitleAction(hub) {
  const { state } = hub;
  if (state.view === 'detail') {
    if (state.detailKind === 'keyword') return 8;
    return state.detailKind === 'profile' ? 7 : 9;
  }
  return (/** @type {any} */ (HUB_SUBTITLE))[state.view] ?? 6;
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @param {any} leaf
 * @param {any} assets
 * @param {number} subAction
 * @param {number} subCell
 * @returns {any}
 */
function paintHubLeafLayers(hub, leaf, assets, subAction, subCell) {
  const { ctx, state } = hub;
  if (state.view === 'profile') {
    // S07-15: CharInfoMenu_Render @0x2f438 draws CharInfoMenu_drawBg @0x2f440
    // (including SP_drawSprite portrait @0x2ef94) before GameMenu_drawSubMenuTitle
    // @0x2f444 so M_SUB covers tall CH_01/05/07/08 top pixels.
    const audit = paintRoP2CollectionPlan(ctx.ctx, leaf, assets);
    const subtitle = paintRoP2HostSubTitle(ctx.ctx, assets, subAction, subCell);
    return { subtitle, audit };
  }
  const subtitle = paintRoP2HostSubTitle(ctx.ctx, assets, subAction, subCell);
  const audit = paintRoP2CollectionPlan(ctx.ctx, leaf, assets);
  return { subtitle, audit };
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @param {any} [opts]
 * @returns {any}
 */
function paintCollectionHub(hub, { scheduled = true } = {}) {
  const { state, ctx, publish, hfPen, subtitleState, liveMainFrame, paintKwImage, paintKwImageHint } = hub;
  if (!state.mounted || !ctx.ctx) return null;
  try {
    const counts = liveCounts(ctx.session);
    // Read-only proof/observation mirror (no gameplay input): the native
    // hub header counts; used to prove the 90-profile reward gate before
    // Collection_Proc inserts 131. Dataset-only: no gameplay, save, grant
    // or condition path reads rop2CollectionCounts.
    publish('rop2CollectionCounts', jsonCap({
      endOpen: counts.endOpen, profileOpen: counts.profileOpen, keywordOpen: counts.keywordOpen,
      endings: [...counts.endings],
    }, 500));
    const assets = ctx.assets?.() ?? {};
    const backdrop = paintRoP2HostBackdrop(ctx.ctx, assets, ROP2_DRAW_BACK, false, liveMainFrame());
    const leaf = buildHubPaintLeaf(hub, counts);
    if (!leaf) return null;
    // Native hub frames repaint drawBack + subtitle + rows + cancel EVERY
    // frame (Collection_Render @0x744c0 family) so no depth ghosts: the
    // collection plan carries those layers as markers only.
    const subAction = hubSubtitleAction(hub);
    const subCell = subtitleState.cell | 0;
    state.subCell = subCell;
    subtitleState.cell = (subCell + 1) % 16;
    const { subtitle, audit } = paintHubLeafLayers(hub, leaf, assets, subAction, subCell);
    if (typeof audit?.pen === 'string') {
      // ORIGINAL-BUG P2-S07-R4-02: Collection_Render @0x7467c leaves unselected row 2 grey (0x4c4c4c) in process HF pen for unrendered ResReQ Saved body
      // ORIGINAL-BUG P2-S12-R4-02: Collection_Render @0x744c0 and children write process-wide _fontColor, inherited across unpainted transitions
      applyHubRenderBoundaryPen(hfPen, audit.pen, resolveRoP2PatchPolicy(ctx.policy));
    }
    const kwImg = state.view === 'detail' && state.detailKind === 'keyword' ? paintKwImage() : null;
    const cancel = paintRoP2HostCancel(ctx.ctx, assets);
    if (kwImg) paintKwImageHint(assets, kwImg.shown);
    const composed = { ...audit, backdrop, subtitle, cancel, saveRequested: state.saveRequested, pen: hfPen.color };
    publish('rop2CollectionPaint', jsonCap(composed, 4000));
    publish('rop2CollectionError', '');
    return composed;
  } catch (error) {
    publish('rop2CollectionError', String((/** @type {any} */ (error))?.message ?? error));
    return null;
  } finally {
    // The rendered frame consumes the pending point (EndMenu_Render draws,
    // then checkTouchPoint, then MainFrame_initTouchPoint @0x5be94).
    if (scheduled) {
      state.pendingTouchX = -1; // MainFrame_initTouchPoint @0x5be94
      state.pendingTouchY = -1;
    }
  }
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {boolean}
 */
function mountCollectionHub(hub) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @param {number} dtMs
 * @param {any} globalFrame
 * @param {any} opts
 * @returns {any}
 */
function tickCollectionHub(hub, dtMs, globalFrame = undefined, opts = null) {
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
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {any}
 */
function hubStatus(hub) {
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

/* Back cascade (mirrors the CLR key): detail/profile → parent list,
 *  children → hub, main → close. */
/* KeywordDscMenu_Render @0x59984: PERCENT-80 black wash, the image at
 *  (CX-w/2, CY-h/2), a 3px 0x262e21 0x77 frame at -3. */
/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {any}
 */
function paintHubKwImage(hub) {
  const { kwImgIdx, state, keywordIds, keywordSwitch, ctx, isThenable } = hub;
  const img = kwImgIdx();
  const id = keywordIds(state.cat)[state.sel];
  if (state.kwImg === null || state.kwImgPending !== null) {
    return img !== -1 && ((keywordSwitch(id) | 0) & 0xff) ? { shown: false } : null;
  }
  const rawPic = ctx.kwImage?.(state.kwImg) ?? null;
  const pic = isThenable(rawPic) ? null : rawPic;
  dmFillRectAlphaRGB(ctx.ctx, 0, 0, 240, 400, 0x50, 0);
  if (pic) {
    const x = 120 - (pic.width >> 1);
    const y = 200 - (pic.height >> 1);
    blitRop2Image(ctx.ctx, pic, x, y);
    for (const [rx, ry, rw, rh] of [[x - 3, y - 3, 0x77, 3], [x - 3, y - 3, 3, 0x77], [x - 3 + 0x74, y - 3, 3, 0x77], [x - 3, y - 3 + 0x74, 0x77, 3]]) dmFillRectRGB(ctx.ctx, rx, ry, rw, rh, 0x262e21);
  }
  return { shown: true };
}

/* After drawCancel (@0x5985c/@0x59904): CMENU 11 (17,H-2), 12|13 (0,H-2),
 *  11 again, anchor 0xc. */
/**
 * @param {RoP2CollectionHubRuntime} hub
 * @param {any} assets
 * @param {boolean} shown
 * @returns {void}
 */
function paintHubKwImageHint(hub, assets, shown) {
  const { ctx } = hub;
  const bank = assets?.banks?.CMENU ?? null;
  if (!bank) return;
  for (const [child, x] of [[11, 17], [shown ? 13 : 12, 0], [11, 17]]) {
    const im = bank[child];
    if (!im) continue;
    const [ax, ay] = applyAnchor(x, 398, im.width, im.height, 0xc);
    blitRop2Image(ctx.ctx, im, ax, ay);
  }
}

/**
 * @param {RoP2CollectionHubRuntime} hub
 * @returns {boolean}
 */
function dismissCollectionHub(hub) {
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

/**
 * @param {RoP2CollectionHubCtx} [ctx]
 * @returns {any}
 */
export function createRoP2CollectionHubAdapter(ctx = {}) {
  const hub = createCollectionHubRuntime(ctx);
  return Object.freeze({
    surface: 'collection-hub',
    /** @returns {boolean} */
    mount: () => mountCollectionHub(hub),
    /** @param {number} dtMs @param {any} [globalFrame] @param {any} [opts] @returns {any} */
    tick: (dtMs, globalFrame, opts) => tickCollectionHub(hub, dtMs, globalFrame, opts),
    /** @param {any} [opts] @returns {any} */
    paint: (opts) => paintCollectionHub(hub, opts),
    /** @param {number} lx @param {number} ly @returns {string | null} */
    handlePointer: (lx, ly) => handleHubPointer(hub, lx, ly),
    /** @returns {any} */
    handleClientPointer: clientPointer(ctx, /** @param {number} lx @param {number} ly */ (lx, ly) => handleHubPointer(hub, lx, ly)),
    /** @param {string} key @param {any} [opts] @returns {string | null} */
    handleKey: (key, opts) => handleHubKey(hub, key, opts),
    hfPen: hub.hfPen,
    /** @returns {void} */
    clearTouchLatch: () => clearHubTouchLatch(hub),
    /** @returns {boolean} */
    dismiss: () => dismissCollectionHub(hub),
    /** @returns {boolean} */
    unmount: () => closeCollectionHub(hub),
    /** @returns {any} */
    status: () => hubStatus(hub),
    /** @returns {any} */
    liveCounts: () => liveCounts(hub.ctx.session),
  });
}
