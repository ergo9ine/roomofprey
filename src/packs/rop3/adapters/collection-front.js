// @ts-check
/*
 * Pack-3 (`검은방 3` / Room of Prey 3) out-of-game collection, title-leaf and
 * front-surface host lane.
 *
 * Extracted verbatim from `src/packs/rop3/index.js` lines 2947-4067 (Wave 3
 * Stage 3C-1b, Lane 5/8, ADDITIVE ONLY: the local copies stay in `index.js`
 * until the follow-up cutover). The lane owns the `_bInGame 0` shell tops:
 *
 *  - CollMain (`CollMain_OnMsgOpen @0x8e05c`) and its Char / Keyword / Mission /
 *    Ending leaves, painted one frame per slice by `rop3CollectionSlice`
 *    (CollMain_Proc reward / save popups included);
 *  - the title Help / Options leaf (`[P3-C27]`, `MainMenu_selMain @0x70f3c`
 *    rows 1/2) and its deferred Render-tail touch act;
 *  - the pre-game TimeLine / SysMenu leaves the GameMenu strip opens out of
 *    game (`td/T_D_MM` bank);
 *  - `[SB-19]` the P3-C28/C29 front surfaces plus NetMenu close routing.
 *
 * Every ARM `@0x...` provenance comment, `ORIGINAL-BUG` note and
 * `canvas.dataset.rop3*` key is preserved verbatim from the source block. All
 * mutable host state lives in the canonical `c.state.*` containers declared by
 * `./state.js`; every cross-lane method is called dynamically on `c` so this
 * lane never imports `../index.js` or a sibling lane.
 */

import {
  createPaperMachine, isMovingPaperMot, rop3HelpKey, rop3HelpPageScroll, rop3HelpTap,
  ROP3_HELP_TD_PAGE_OUT, describeRoP3SysLeaf, describeRoP3QuitLeaf, describeRoP3HelpLeaf,
} from '../presentation/render/menu.js';
import {
  ROP3_OPT_TD_PAGES_OUT, createRoP3OptState, rop3OptKey, rop3OptOpenMain, rop3OptTap,
} from '../presentation/render/option-menu.js';
import {
  nbCharDscKey, nbCharDscSelect, nbCharDscTap,
  nbCharInfoKey, nbCharInfoOpen, nbCharInfoTap,
  nbCharKey, nbCharOpen, nbCharSpriteIds, nbCharTap, nbChangeCmEff,
  nbCollCreate, nbCollKey, nbCollOpen, nbCollProc, nbCollTap,
  nbCountEnableChar,
  nbEndDscKey, nbEndDscSelect, nbEndDscTap,
  nbEndingKey, nbEndingOpen, nbEndingTap,
  nbKeywordDscKey, nbKeywordDscSelect, nbKeywordDscTap,
  nbKeywordHoldFrame, nbKeywordKey, nbKeywordLatchAfterPress, nbKeywordOpen, nbKeywordTap,
  nbMissionKey, nbMissionOpen, nbMissionTap,
  rop3HfGetWidth, rop3TextByteLen,
  describeRoP3CharDscNative, describeRoP3CharInfoNative, describeRoP3CharMenuNative,
  describeRoP3CollMainNative, describeRoP3EndDscNative, describeRoP3EndingNative,
  describeRoP3KeywordDscNative, describeRoP3KeywordNative, describeRoP3MissionNative,
} from '../presentation/render/notebook.js';
import {
  getSwitchCharRop3, getSwitchKeywordRop3, getSwitchMissionRop3, getSwitchProfileRop3,
  setSwitchKeywordRop3, setSwitchProfileRop3, rop3MiniMapIdxS8,
} from '../domain/state.js';
import { setMissionSwitchRoP3 } from '../domain/saves.js';
import { applyRoP3Patch } from '../domain/patches/policy.js';
import { createYesNo } from '../presentation/ui/popup.js';
import {
  getCharAge, getCharHeight, getCharName, getCharSex, getEndSection, getEndTitle,
  getKeywordGetChar, getKeywordImgIdx, getKeywordRoomIdx, getKeywordSubect, getMissionTitle,
} from '../domain/data/catalogs.js';
import {
  ROP3_COLL_LCD, ROP3_COLL_VIEWS, ROP3_NB_NATIVE_KEY, ROP3_OPT_NATIVE_KEY,
  countRop3OptPlayBg, handleBlockedSaveTouch, syncRoP3CharTouchPage, syncRoP3KdscTouchPage,
} from './state.js';

/**
 * Bind a `c`-first lane helper to the shared host context so the installed
 * surface keeps the native host signature (Pack-2 lane install shape).
 * @param {any} c
 * @param {(c: any, ...args: any[]) => any} fn
 * @returns {(...args: any[]) => any}
 */
function bindHost(c, fn) {
  return (...args) => fn(c, ...args);
}

/**
 * The live shell container (`c.state.shell.shell`).
 * @param {any} c
 * @returns {any}
 */
function shellOf(c) {
  return c.state.shell.shell;
}

/**
 * The live RoP3 host adapters (`session.host`).
 * @param {any} c
 * @returns {any}
 */
function hostOf(c) {
  return c.state.session.host;
}

/**
 * The live canvas dataset bag.
 * @param {any} c
 * @returns {any}
 */
function datasetOf(c) {
  return c.canvas.dataset;
}

/**
 * `rop3NbTextWidth` (`render/notebook.js` HF width over the notebook text).
 * @param {any} c
 * @param {any} tok
 * @returns {number}
 */
function nbTextWidth(c, tok) {
  return rop3HfGetWidth(c.rop3NotebookTextOf(tok) ?? '');
}

/**
 * `rop3NbTextLen` (native byte length of the notebook text).
 * @param {any} c
 * @param {any} tok
 * @returns {number}
 */
function nbTextLen(c, tok) {
  return rop3TextByteLen(c.rop3NotebookTextOf(tok) ?? '');
}

/* ---------------- out-of-game collection (_bInGame 0) ----------------
 * CollMain_OnMsgOpen @0x8e05c and its leaves (CharMenu / CharInfoMenu /
 * CharDscMenu / KeywordMenu / KeywordDscMenu / MissionMenu / EndingMenu /
 * EndDscMenu) run their native state machines (src/packs/rop3/presentation/render/notebook.js,
 * Unicorn-pinned by tests/rop3-parity-notebook.test.js) over the start
 * menu's paper; rop3CollectionSlice paints one frame per title slice and
 * runs CollMain_Proc (the reward / save popups). */

/**
 * `GameData switch banks` 2-bit read used by the collection list-up/view bits.
 * @param {any} bytes
 * @param {number} id
 * @returns {number}
 */
function rop3CollBits2(bytes, id) { return ((bytes?.[id >> 2] ?? 0) >> ((3 - (id & 3)) * 2)) & 3; }

/**
 * The four GameData open counters CollMain_checkCompPercent reads.
 * @param {any} c
 * @returns {{ charCnt: number, keyCnt: number, endCnt: number, missionCnt: number }}
 */
function rop3CollCounts(c) {
  const game = c.rop3.session.game;
  const profile = c.rop3.session.profile ?? {};
  const count = /** @param {any} n @param {any} hit @returns {any} */ (n, hit) => {
    let total = 0;
    for (let i = 0; i < n; i += 1) if (hit(i)) total += 1;
    return total;
  };
  return {
    charCnt: count(100, /** @param {any} i @returns {any} */ (i) => (c.rop3SafeSwitch(() => getSwitchProfileRop3(game, i)) ?? 0) !== 0),
    keyCnt: count(210, /** @param {any} i @returns {any} */ (i) => (c.rop3SafeSwitch(() => getSwitchKeywordRop3(game, i)) ?? 0) !== 0),
    endCnt: count(30, /** @param {any} i @returns {any} */ (i) => (((profile.endings?.[i >> 3] ?? 0) >> (i & 7)) & 1) !== 0),
    missionCnt: count(20, /** @param {any} i @returns {any} */ (i) => (c.rop3SafeSwitch(() => getSwitchMissionRop3(game, i)) ?? 0) !== 0),
  };
}

/**
 * The comp-percent context CollMain_checkCompPercent receives at open.
 * @param {any} c
 * @param {any} cs
 * @returns {any}
 */
function rop3CollCompCtx(c, cs) {
  const game = c.rop3.session.game;
  return {
    ...rop3CollCounts(c),
    collItem: /** @param {any} k @returns {any} */ (k) => (cs.cashRec.collItem[k] ?? 0) & 1,
    mission: /** @param {any} i @returns {any} */ (i) => c.rop3SafeSwitch(() => getSwitchMissionRop3(game, i)) ?? 0,
  };
}

/**
 * Persistent list-up switch bit for a collection character slot.
 * @param {any} c
 * @param {number} ch
 * @returns {number}
 */
function rop3CollListUp(c, ch) { return rop3CollBits2(c.rop3.session.game?.listUpCharBytes, ch); }

/**
 * Collection character sprite pair.
 * @param {any} c
 * @param {number} ch
 * @returns {any}
 */
function rop3CollCharSprite(c, ch) {
  // ORIGINAL-BUG P3-S07-22: CharMenu_loadSprite reads current-run switch 10 instead of persistent list-up switch 10
  const usePersistent = applyRoP3Patch(c.patchPolicy, 'ROP3-B20', 'rop3CollCharSprite', { ch });
  const sw10 = usePersistent
    ? (rop3CollListUp(c, 10) ?? 0)
    : (c.rop3SafeSwitch(() => getSwitchCharRop3(c.rop3.session.game, 10)) ?? 0);
  return nbCharSpriteIds(ch, { sw10: (sw10 & 0xff) !== 0, inGame: false, notShow: c.rop3NbNotShow });
}

/**
 * Publish the collection dataset keys for the active view.
 * @param {any} c
 * @returns {void}
 */
function rop3CollPublish(c) {
  const cs = shellOf(c).collection;
  const d = datasetOf(c);
  if (!cs) return;
  d.rop3CollectionView = cs.view;
  d.rop3CollectionState = String(cs.coll.state);
  d.rop3CollectionCursor = String(cs.coll.mm.cur);
  d.rop3CollectionPct = String(cs.coll.pct);
  publishCollTitle(c, cs, d);
}

/**
 * The per-view title/section mirror of `rop3CollPublish`.
 * @param {any} c
 * @param {any} cs
 * @param {any} d
 * @returns {void}
 */
function publishCollTitle(c, cs, d) {
  if (cs.view === 'ending' || cs.view === 'enddsc') {
    const cur = cs.end.mm.cur;
    const t = rop3CollectionTitleFor(c, 'ending', cur);
    if (t !== null) d.rop3CollectionTitle = t;
    const section = c.rop3SafeSwitch(() => getEndSection(c.state.art.catalogs, cur));
    const label = section !== null ? c.rop3ShellText('t/T_MAINM', 0x14 + section) : null;
    if (label !== null) d.rop3CollectionSection = label;
  } else if (cs.view === 'MissionMenu') {
    const t = rop3CollectionTitleFor(c, 'MissionMenu', cs.mission.mm.cur);
    if (t !== null) d.rop3CollectionTitle = t;
  } else if (cs.view === 'CharMenu' || cs.view === 'charinfo' || cs.view === 'chardsc') {
    const ch = cs.char.ids[cs.char.mm.cur];
    const t = ch !== undefined ? rop3CollectionTitleFor(c, 'CharMenu', ch) : null;
    if (t !== null) d.rop3CollectionTitle = t;
  } else if (cs.view === 'KeywordMenu' || cs.view === 'keyworddsc') {
    const t = rop3CollectionTitleFor(c, 'KeywordMenu', cs.kw.mm.cur, cs.kw.ids);
    if (t !== null) d.rop3CollectionTitle = t; else delete d.rop3CollectionTitle;
  }
}

/**
 * StartMenu_select row 2 -> CollMain_OnMsgOpen(1).
 * @param {any} c
 * @param {boolean} [fresh]
 * @returns {string}
 */
function rop3OpenCollection(c, fresh = true) {
  const session = c.state.session;
  const slot = c.state.shell;
  if (fresh) session.collResLoaded = true;
  // StartMenu_select row 2 -> CollMain_OnMsgOpen(1) @0x8e05c: when r0 != 0
  // (fresh === true), calls GameData_loadItemData @0x8e084 (loading it_e into
  // live _bag) + CollMain_loadRes + setMenu(4, 1, 4) + checkCompPercent(1).
  // CollMain_OnMsgOpen(0) (fresh === false) and cold KeywordMenu/CharMenu
  // opens read live globals without calling loadKGameData or loadItemData.
  slot.collTapPending = null;
  // CollMain_initGlobal @0x8bac4: the flags + counters live for the process
  slot.collGlobals ??= nbCollCreate({ cold: true });
  const host = hostOf(c);
  const cashRec = (() => {
    try { return host.saves.loadCashData(); } catch {
      return { cash: [0, 0, 0, 0, 0], collItem: [0, 0, 0, 0], readFailed: true };
    }
  })();
  let bag = Array.isArray(c.rop3.session?.game?.itemSlots) ? [...c.rop3.session.game.itemSlots] : [];
  if (fresh) {
    try {
      const saved = host.saves.peekStoredRun();
      if (saved?.readFailed) cashRec.readFailed = true;
      else bag = [...(saved?.item?.itemSlots ?? [])];
    } catch { cashRec.readFailed = true; }
    if (!cashRec.readFailed && c.rop3.session?.game) c.rop3.session.game.itemSlots = [...bag];
  }
  // [P3-S21-13] `gen` is the collection view generation: every view change
  // invalidates an in-flight paint (the native resource load completes
  // before the element is installed, so a retired page never repaints).
  const cs = { view: 'main', gen: 0, coll: slot.collGlobals, cashRec, bag, imgShown: false };
  shellOf(c).collection = cs;
  if (fresh) nbCollOpen(cs.coll, true, rop3CollCompCtx(c, cs));
  else nbCollOpen(cs.coll, false, null);
  host.collection.mount();
  const d = datasetOf(c);
  const rows = [0xd, 0xe, 0xf, 0x10].map(/** @param {any} id @returns {any} */ (id) => c.rop3ShellText('t/T_MAINM', id));
  d.rop3CollectionRows = JSON.stringify(rows);
  d.rop3MenuKey = 'collection:open';
  rop3CollPublish(c);
  return 'collection:open';
}

/**
 * CollMain_freeRes + StartMenu_OnMsgOpen(0) close path.
 * @param {any} c
 * @param {string} [via]
 * @returns {string}
 */
function rop3CloseCollection(c, via = 'close') {
  const session = c.state.session;
  const slot = c.state.shell;
  session.collResLoaded = false;
  slot.collHold = null;
  // CollMain_freeRes @0x8dd2c + StartMenu_OnMsgOpen(0) @0x8efd4: paper straight to 0x11, CMEff(0, 1).
  slot.collTapPending = null;
  shellOf(c).collection = null;
  try { hostOf(c).collection.unmount(); } catch { /* expected: collection surface already down */ }
  try { c.rop3.openStartMenu?.(false, { skipAnim: () => c.rop3OptionCells()[8] === 1 }); } catch {
    /* expected: start menu repaints anyway */
  }
  try { hostOf(c).title?.returnToStartMenu?.(); } catch { /* expected: unit doubles without returnToStartMenu */ }
  const d = datasetOf(c);
  d.rop3CollectionView = 'closed';
  d.rop3MenuKey = via;
  return 'collection:closed';
}

/* ---------------- [P3-C27] out-of-game Help / Options (_bInGame 0) ----------------
 * MainMenu_selMain @0x70f3c rows 1/2 (@0x70f8c-@0x70f98): HelpMenu_OnMsgOpen(1) @0x52cdc and
 * OptMainMenu_OnMsgOpen(1) @0x557a8 over the main-menu frame: paper 0xf (@0x52d6c / @0x558c4),
 * touch on td/T_D_MM (help 0x14; options 0x15/0x17/0x18/0x19), -16 back to MainMenu_OnMsgOpen(0)
 * (@0x595c0 / OptMainMenu_KeyPressed). No SoundMgr call on either open: the main-menu BGM keeps
 * playing; only the Sound page releases / restores it (Step 3's loaded latch). */

/**
 * MainMenu_selMain rows 1/2 -> HelpMenu_OnMsgOpen(1) / OptMainMenu_OnMsgOpen(1).
 * @param {any} c
 * @param {string} kind
 * @returns {string}
 */
function rop3OpenTitleLeaf(c, kind) {
  const host = hostOf(c);
  if (host.saves?.quickSavePopup) host.saves.quickSavePopup.deferred = true;
  const d = datasetOf(c);
  d.rop3Leaf = 'closed';
  // GameMenu_changePaperState @0x52198 reads _iOptionSel[8] (menu speed) in and out of game
  const paper = createPaperMachine({ inGame: () => false, skipAnim: () => c.rop3OptionCells()[8] === 1 });
  let mainSel = 0;
  try { mainSel = host.title.status()?.menuSel ?? 0; } catch { /* expected: unit doubles without title status */ mainSel = 0; }
  /** @type {any} */ const leaf = { kind, paper, mainSel };
  shellOf(c).titleLeaf = leaf;
  c.state.shell.titleLeafPendingTap = null;
  if (kind === 'help') {
    paper.changePaperState(0x0f); // HelpMenu_OnMsgOpen @0x52d6c/@0x52d70 (_bInGame 0)
    leaf.help = c.rop3HelpSetText({ page: 0, scroll: 0, lines: 0 }, 0); // setMenu(_helpMenu, 8, 1, 8) @0x52da4 + HelpMenu_setText(0) @0x52dac
  } else {
    const st = /** @type {any} */ (createRoP3OptState({ sel: c.rop3OptionCells(), inGame: false }));
    st.policy = c.patchPolicy ?? null;
    st.sel = c.rop3OptionCells(); // the live _iOptionSel cells (shared with the in-game leaf)
    leaf.st = st;
    rop3TitleOptExec(c, rop3OptOpenMain(st, true), 'open'); // setMenu(5) @0x558b0, paper 0xf @0x558c4, CMEff (0,1)/(1,2*sel[9]+0xf)
  }
  d.rop3TitleLeaf = kind;
  d.rop3MenuKey = `title-leaf:${kind}:open`;
  return `title-leaf:${kind}`;
}

/**
 * MainMenu_OnMsgOpen(0) 0x71308: setSelMot(curSel*2) 0x7131c + stuSetPage(3) — the cursor
 * survives, no initVal, no audio.
 * @param {any} c
 * @param {string} via
 * @returns {string}
 */
function rop3CloseTitleLeaf(c, via) {
  shellOf(c).titleLeaf = null;
  c.state.shell.titleLeafPendingTap = null; // stuSetPage(3) @0x71328 clears pending act (stuClear @0x8fe3c)
  try { c.rop3.resetMainMenu(); } catch { /* expected: the next main-menu frame re-runs setSelMot anyway */ }
  const d = datasetOf(c);
  d.rop3TitleLeaf = 'closed';
  d.rop3MenuKey = via;
  return 'title-leaf:closed';
}

/**
 * GameMenu_LeftRight from a leaf key (persistent pre-game tab strip).
 * @param {any} c
 * @param {boolean} goRight
 * @param {string} via
 * @returns {string}
 */
function rop3GameMenuTabSelect(c, goRight, via) {
  const gameMenu = c.state.shell.gameMenu;
  // ORIGINAL-BUG P3-S07-19: OptMainMenu_KeyPressed / TimeLine_KeyProc dispatches key 1/3 to GameMenu_LeftRight without _bInGame check, cycling persistent _gameMenu tabs
  if (!c.state.session.gameStarted && applyRoP3Patch(c.patchPolicy, 'ROP3-B02', 'rop3GameMenuTabSelect', { goRight, via })) {
    return 'refuse';
  }
  if (gameMenu.count === 0) {
    gameMenu.cur += (goRight ? 1 : -1);
  } else {
    gameMenu.cur = (gameMenu.cur + (goRight ? 1 : gameMenu.count - 1)) % gameMenu.count;
  }
  if (gameMenu.cur < 0 || gameMenu.cur > 4) {
    // GameMenu_select @0x55c68 unsigned cmp rejects < 0 or > 4; leave current screen active
    return 'refuse';
  }
  return c.rop3PreGameSelectTab(gameMenu.cur, via);
}

/**
 * One native call from the out-of-game OptMainMenu trace.
 * @param {any} c
 * @param {any[]} call
 * @param {any} ctx
 * @returns {boolean} true when the trace stops here
 */
function applyTitleOptCall(c, call, ctx) {
  if (applyTitleOptMedia(c, call, ctx)) return false;
  return applyTitleOptNav(c, call, ctx);
}

/**
 * Audio / digitizer / fps / options-save arms of one trace call.
 * @param {any} c
 * @param {any[]} call
 * @param {any} ctx
 * @returns {boolean} true when the call was one of this group's arms
 */
function applyTitleOptMedia(c, call, ctx) {
  const [name, arg] = call;
  const d = ctx.dataset;
  switch (name) {
    case 'res_freeBGMSound':
      emitTitleOptAudio(c, { type: 'menu', menu: 'options', phase: 'open' }); // OptSndMenu_OnMsgOpen @0x53ab8
      return true;
    case 'SM_StopSound':
      try { hostOf(c).audio.stopSound?.(); } catch { /* expected: audio adapter best-effort */ }
      return true;
    // ORIGINAL-BUG P3-S16-R2-04: OptSndMenu_KeyPressed @0x59d70 and @0x59c00 both execute SM_PlayBg on Back in-game; do not coalesce.
    case 'SM_PlayBg':
      emitTitleOptAudio(c, { type: 'menu', menu: 'options', phase: 'close', duplicateCount: ctx.duplicateCount }); // @0x59c00
      return true;
    case 'SM_SetVolume':
      emitTitleOptAudio(c, { type: 'options', row: 0, value: arg ? 5 : 0 });
      return true;
    case 'SM_SetPlayBGM':
      emitTitleOptAudio(c, { type: 'options', row: 1, value: arg });
      return true;
    case 'SM_SetPlayEff':
      emitTitleOptAudio(c, { type: 'options', row: 2, value: arg });
      return true;
    case 'SM_Vibrator':
      if (c.rop3OptionCells()[9]) {
        try { globalThis.navigator?.vibrate?.(arg); } catch { /* expected: no vibrator in the browser */ }
      }
      return true;
    case 'MyTimer_changeDefaultFps':
      d.rop3OptionFps = String(arg);
      return true;
    // OptMainMenu_ifChangeThenSave @0x533d4 -> saveType(4) -> "o_g"
    case 'GameData_saveType':
      try { hostOf(c).saves.saveOptData?.({ sel: c.rop3OptionCells(), didAgreeSmsCnt: c.state.shell.optSms }); } catch {
        /* expected: options storage best-effort */
      }
      return true;
  }
  return false;
}

/**
 * Paper / menu-navigation / front-surface arms of one trace call.
 * @param {any} c
 * @param {any[]} call
 * @param {any} ctx
 * @returns {boolean} true when the trace stops here
 */
function applyTitleOptNav(c, call, ctx) {
  const [name, arg, arg2] = call;
  switch (name) {
    case 'GameMenu_changePaperState':
      ctx.leaf.paper.changePaperState(arg);
      return false;
    case 'MainMenu_OnMsgOpen':
      ctx.out = rop3CloseTitleLeaf(c, `title-opt:${ctx.via}`); // -16 out of game
      return true;
    case 'NetMenu_setConnType':
      ctx.netConn = arg;
      return false;
    case 'NetMenu_changeNetState': // @0x5578c-@0x55798
      ctx.out = rop3OpenFrontNet(c, { conn: ctx.netConn ?? 7, init: arg, state: arg2 });
      return true;
    case 'GameMenu_LeftRight': {
      const res = rop3GameMenuTabSelect(c, arg === 0x33, ctx.via);
      if (res === 'refuse') {
        ctx.publish = false;
        return true;
      }
      ctx.out = res;
      return true;
    }
    case 'MainFrame_KeyPressed':
      ctx.out = rop3TitleLeafKeyNative(c, arg, `${ctx.via}>key:${arg}`);
      ctx.publish = false;
      return true;
  }
  return false;
}

/**
 * Forward one title-Options audio event through the host adapter.
 * @param {any} c
 * @param {any} event
 * @returns {void}
 */
function emitTitleOptAudio(c, event) {
  try { hostOf(c).audio.handle(event); } catch { /* expected: reducer ignores unknown audio */ }
}

/**
 * Publish the title-Options page/cursor/sel dataset keys plus the trace key.
 * @param {any} c
 * @param {string} out
 * @returns {void}
 */
function publishTitleOptState(c, out) {
  const shell = shellOf(c);
  const d = datasetOf(c);
  const st = shell.titleLeaf?.kind === 'opt' ? shell.titleLeaf.st : null;
  if (st) {
    d.rop3OptPage = st.page;
    d.rop3OptCursor = String(st.cur[st.page]);
    d.rop3OptSel = st.sel.join(',');
  }
  d.rop3MenuKey = out;
}

/**
 * The out-of-game OptMainMenu trace executor (rop3OptExec's arms minus the GameMenu strip).
 * @param {any} c
 * @param {any[]} calls
 * @param {string} via
 * @returns {string}
 */
function rop3TitleOptExec(c, calls, via) {
  const leaf = shellOf(c).titleLeaf;
  if (!leaf || leaf.kind !== 'opt') return 'none';
  const ctx = {
    via, leaf, out: `title-opt:${via}`, netConn: null, publish: true,
    duplicateCount: countRop3OptPlayBg(calls), dataset: datasetOf(c),
  };
  for (const call of calls) {
    if (applyTitleOptCall(c, call, ctx)) break;
  }
  if (ctx.publish) publishTitleOptState(c, ctx.out);
  return ctx.out;
}

/**
 * HelpMenu key arm of the open title leaf (HelpMenu_setText 0x527fc preserves the pending act).
 * @param {any} c
 * @param {any} leaf
 * @param {number} code
 * @returns {string}
 */
function titleHelpKey(c, leaf, code) {
  const step = c.rop3OptionCells()[7] === 1 ? 6 : 2;
  const lines = c.rop3HelpLines(leaf.help.page);
  leaf.help.lines = lines;
  leaf.help.maxScroll = rop3HelpPageScroll(lines, { step });
  if (leaf.help.scroll < 0 || leaf.help.scroll > leaf.help.maxScroll) {
    leaf.help.scroll = Math.max(0, Math.min(leaf.help.maxScroll, leaf.help.scroll));
  }
  const r = rop3HelpKey(leaf.help, code, { lines: leaf.help.lines, step, setText: c.rop3HelpSetText });
  datasetOf(c).rop3HelpPage = `${leaf.help.page}:${leaf.help.scroll}`;
  return `title-help:${r.kind}`;
}

/**
 * One native key code on the open title leaf (HelpMenu_KeyPressed 0x59444 / the OptMenu handlers).
 * @param {any} c
 * @param {any} code
 * @param {string} via
 * @returns {string}
 */
function rop3TitleLeafKeyNative(c, code, via) {
  const leaf = shellOf(c).titleLeaf;
  if (!leaf) return 'none';
  // Only Options changes stu pages; HelpMenu_setText @0x527fc preserves the pending act.
  const prevPage = leaf.kind === 'opt' ? leaf.st?.page : undefined;
  let res;
  if (leaf.kind === 'opt') {
    res = rop3TitleOptExec(c, rop3OptKey(leaf.st, code, {
      paperMot: leaf.paper.paperMot, isMoving: isMovingPaperMot, policy: c.patchPolicy ?? null,
    }), via);
  } else if (isMovingPaperMot(leaf.paper.paperMot)) {
    return 'paper-moving'; // @0x5944c-@0x5945c
  } else if (code === -16) {
    return rop3CloseTitleLeaf(c, `title-help:${via}`); // HelpMenu_freeRes @0x595a4; _bInGame 0 -> @0x595c0
  } else {
    res = titleHelpKey(c, leaf, code);
  }
  const curPage = leaf.kind === 'opt' ? leaf.st?.page : undefined;
  if (curPage !== prevPage) {
    c.state.shell.titleLeafPendingTap = null;
  }
  return res;
}

/**
 * Browser key name -> native code on the open title leaf.
 * @param {any} c
 * @param {string} mapped
 * @returns {string}
 */
function rop3TitleLeafKey(c, mapped) {
  const code = (/** @type {any} */ (ROP3_OPT_NATIVE_KEY))[mapped]; // up -1, down -2, left -3, right -4, OK -5, CLR -16
  if (!Number.isInteger(code)) return 'none';
  return rop3TitleLeafKeyNative(c, code, `key:${mapped}`);
}

/**
 * Title-leaf tap over its td/T_D_MM page.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @param {number} [storedAct]
 * @returns {string}
 */
function rop3TitleLeafTap(c, lx, ly, storedAct = undefined) {
  const leaf = shellOf(c).titleLeaf;
  const d = datasetOf(c);
  if (!leaf) return 'none';
  const prevPage = leaf.kind === 'opt' ? leaf.st?.page : undefined;
  const mot = leaf.paper.paperMot;
  let out;
  if (leaf.kind === 'help') {
    if (mot !== 0x11) return 'paper-moving'; // HelpMenu_Render gate @0x56d88 before the scan @0x56efc
    const act = storedAct !== undefined && storedAct !== -1
      ? storedAct
      : (typeof c.rop3BankAct === 'function' ? c.rop3BankAct('td/T_D_MM', ROP3_HELP_TD_PAGE_OUT, lx, ly) : -1);
    const r = rop3HelpTap(act, { page: leaf.help.page, inGame: false });
    if (r.kind === 'page') {
      c.rop3HelpSetText(leaf.help, r.page);
      d.rop3HelpPage = `${r.page}:0`;
      out = `title-help:page:${r.page}`;
    } else if (r.kind === 'key') out = rop3TitleLeafKeyNative(c, r.key, `tap:${act}`);
    else out = act === -1 ? 'miss' : 'none';
  } else {
    const st = leaf.st;
    if (st.page === 'main' && mot !== 0x11) return 'paper-moving'; // OptMainMenu_Render gate (out of game 0x11); sub-pages scan ungated
    const act = storedAct !== undefined && storedAct !== -1
      ? storedAct
      : (typeof c.rop3BankAct === 'function' && typeof ROP3_OPT_TD_PAGES_OUT !== 'undefined'
        ? c.rop3BankAct('td/T_D_MM', ROP3_OPT_TD_PAGES_OUT[st.page], lx, ly)
        : -1);
    if (act === -1) { d.rop3MenuKey = 'title-opt:miss'; return 'miss'; }
    out = rop3TitleOptExec(c, rop3OptTap(st, act), `tap:${act}`);
  }
  const curPage = leaf.kind === 'opt' ? leaf.st?.page : undefined;
  if (curPage !== prevPage) {
    c.state.shell.titleLeafPendingTap = null;
  }
  return out;
}

// MainFrame_PointPress @0x6e464 stores ONE act in the stu slot
// (stuOnEvent @0x6e498); the owner's Render draws, then stuExistActCode +
// checkTouchPoint consume it (stuInitTouchPoint @0x8fe18 clears it). The
// pending slot has native page/owner lifecycle: cleared on stuSetPage
// (0x90154) / element changes and menu close, with the press act resolved
// at press time.
/**
 * Queue a title-leaf tap for the Render tail (stuOnEvent 0x8fc5c shape).
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function rop3DeferTitleLeafTap(c, lx, ly) {
  const leaf = shellOf(c).titleLeaf;
  let act = -1;
  try {
    if (leaf?.kind === 'help') {
      act = c.rop3BankAct('td/T_D_MM', ROP3_HELP_TD_PAGE_OUT, lx, ly);
    } else if (leaf?.kind === 'opt' && leaf.st) {
      act = c.rop3BankAct('td/T_D_MM', ROP3_OPT_TD_PAGES_OUT[leaf.st.page], lx, ly);
    }
  } catch {
    /* expected: touch bank unavailable keeps the miss act */
    act = -1;
  }
  const page = leaf?.kind === 'opt' ? leaf.st?.page : undefined;
  c.state.shell.titleLeafPendingTap = { owner: leaf, page, act, lx, ly };
  datasetOf(c).rop3MenuTap = `title-leaf:queued:${lx},${ly}`;
  return 'queued';
}

/**
 * Clamp the help scroll into [0, maxScroll].
 * @param {any} leaf
 * @returns {boolean} true when the scroll was clamped
 */
function clampTitleHelpScroll(leaf) {
  if (leaf.help.scroll >= 0 && leaf.help.scroll <= leaf.help.maxScroll) return false;
  leaf.help.scroll = Math.max(0, Math.min(leaf.help.maxScroll, leaf.help.scroll));
  return true;
}

/**
 * MenuFrame_initPageText page recompute for the Help leaf.
 * @param {any} c
 * @param {any} leaf
 * @param {number} step
 * @param {boolean} stamp
 * @returns {void}
 */
function applyTitleHelpPages(c, leaf, step, stamp) {
  const lines = c.rop3HelpLines(leaf.help.page);
  leaf.help.lines = lines;
  leaf.help.maxScroll = rop3HelpPageScroll(lines, { step });
  if (clampTitleHelpScroll(leaf) && stamp) datasetOf(c).rop3HelpPage = `${leaf.help.page}:${leaf.help.scroll}`;
}

/**
 * Apply the painter-reported Help line count after a title-leaf frame.
 * @param {any} c
 * @param {any} leaf
 * @param {number} lines
 * @param {number} step
 * @returns {void}
 */
function applyPaintedHelpLines(c, leaf, lines, step) {
  leaf.help.lines = lines;
  leaf.help.maxScroll = rop3HelpPageScroll(lines, { step });
  if (clampTitleHelpScroll(leaf)) datasetOf(c).rop3HelpPage = `${leaf.help.page}:${leaf.help.scroll}`;
}

/**
 * The title-leaf paint plan boot.paintTitleLeafFrame expects.
 * @param {any} c
 * @param {any} leaf
 * @param {number} step
 * @returns {any}
 */
function titleLeafPlan(c, leaf, step) {
  if (leaf.kind === 'help') {
    return {
      kind: 'help', page: leaf.help.page, scroll: leaf.help.scroll,
      title: c.rop3ShellText('t/T_HELP_Android', 0) ?? '',
      pageText: c.rop3ShellText('t/T_HELP_Android', leaf.help.page + 1) ?? '',
      step,
    };
  }
  return { kind: 'opt', st: leaf.st, text: /** @param {any} id @returns {any} */ (id) => c.rop3ShellText('t/T_SYS', id) ?? '' };
}

/**
 * Consume the queued title-leaf act after a painted frame (Render tail).
 * @param {any} c
 * @param {any} leaf
 * @param {any} paintPage
 * @returns {void}
 */
function consumeTitleLeafPendingTap(c, leaf, paintPage) {
  const slot = c.state.shell;
  const curPage = leaf.kind === 'opt' ? leaf.st?.page : undefined;
  const pending = slot.titleLeafPendingTap;
  if (pending && pending.owner === leaf && pending.page !== curPage) {
    slot.titleLeafPendingTap = null;
  }
  const tap = slot.titleLeafPendingTap;
  if (!tap || tap.owner !== leaf || shellOf(c).titleLeaf !== leaf) return;
  if (tap.page !== paintPage || curPage !== paintPage) return;
  // Render tail: the owner draws first, then consumes the stored act.
  // Old in-flight paints cannot consume a new page's act (stuSetPage @0x90154).
  slot.titleLeafPendingTap = null;
  const out = rop3TitleLeafTap(c, tap.lx, tap.ly, tap.act);
  datasetOf(c).rop3TitleLeafTap = `${tap.lx},${tap.ly}:${out}`;
  if (out === 'paper-moving' && shellOf(c).titleLeaf === leaf) slot.titleLeafPendingTap = tap; // the act stays stored
}

/**
 * One title-leaf paint frame (owner draws, then the Render tail consumes the act).
 * @param {any} c
 * @param {any} leaf
 * @param {any} plan
 * @param {any} paintPage
 * @returns {Promise<any>}
 */
function paintTitleLeaf(c, leaf, plan, paintPage) {
  const slot = c.state.shell;
  return (async () => {
    try {
      const r = await c.rop3.paintTitleLeafFrame({ leaf: plan, paper: leaf.paper, mainSel: leaf.mainSel });
      if (shellOf(c).titleLeaf !== leaf) return;
      if (leaf.kind === 'help' && leaf.help.page === plan.page && Number.isInteger(r?.helpLines)) {
        applyPaintedHelpLines(c, leaf, r.helpLines, plan.step);
      }
      datasetOf(c).rop3TitleLeafPaint = `${leaf.kind}:${r?.paperMot}`;
      consumeTitleLeafPendingTap(c, leaf, paintPage);
    } catch (error) {
      /* expected: a failed title-leaf paint reports through the dataset */
      datasetOf(c).rop3TitleLeafError = String((/** @type {any} */ (error))?.message ?? error);
    } finally {
      slot.titleLeafBusy = false;
      slot.titleLeafPending = null;
    }
  })();
}

/**
 * The title Help / Options owner slice: one native frame per 50 ms tick.
 * @param {any} c
 * @returns {Promise<any>}
 */
async function rop3TitleLeafSlice(c) {
  const slot = c.state.shell;
  const leaf = shellOf(c).titleLeaf;
  if (!leaf) return undefined;
  if (slot.titleLeafBusy || slot.titleLeafPending) return slot.titleLeafPending;
  slot.titleLeafBusy = true;
  const step = c.rop3OptionCells()[7] === 1 ? 6 : 2; // MenuFrame_initPageText @0x7824c: 스크롤 (_iOptionSel[7])
  if (leaf.kind === 'help') applyTitleHelpPages(c, leaf, step, true);
  const paintPage = leaf.kind === 'opt' ? leaf.st?.page : undefined;
  slot.titleLeafPending = paintTitleLeaf(c, leaf, titleLeafPlan(c, leaf, step), paintPage);
  return slot.titleLeafPending;
}

/**
 * Consume the stored GameMenu act after the pre-game TimeLine frame.
 * @param {any} c
 * @param {any} leaf
 * @param {number} paintGen
 * @param {any} r
 * @returns {void}
 */
function consumeShellPendingTap(c, leaf, paintGen, r) {
  datasetOf(c).rop3LeafPaint = `${leaf.kind}:${r.paperMot}`;
  const slot = c.state.shell;
  if (shellOf(c).leaf !== leaf || !slot.shellPendingTap) return;
  const curGen = leaf.touchGen ?? 0;
  if (slot.shellPendingTap.menu !== shellOf(c).menu || slot.shellPendingTap.leaf !== leaf || (slot.shellPendingTap.gen ?? 0) !== curGen) {
    slot.shellPendingTap = null;
  } else if (paintGen === curGen) {
    const tap = slot.shellPendingTap;
    slot.shellPendingTap = null;
    const out = c.rop3LeafTap(tap.lx, tap.ly, tap.act);
    datasetOf(c).rop3SoftkeyTap = `${tap.lx},${tap.ly}:shell:${out}`;
    if (out === 'paper-moving' && shellOf(c).leaf === leaf) slot.shellPendingTap = tap;
  }
}

/**
 * One pre-game TimeLine paint frame.
 * @param {any} c
 * @param {any} leaf
 * @param {any} plan
 * @param {number} paintGen
 * @returns {Promise<any>}
 */
function paintPreGameTimeLine(c, leaf, plan, paintGen) {
  const slot = c.state.shell;
  // S12-V02: TimeLine_Render @0x58fa0 calls GameMenu_drawDefaultBg @0x58fc4 before
  // reading paper motion 13 @0x58fd4, so the frame advancing motion 9 to 13 draws content immediately.
  return c.rop3.paintCollectionFrame({
    paper: leaf.paper,
    advanceDefaultBg: true,
    describe: /** @param {any} __opts @returns {any} */ (__opts) => {
  const { maxFrame, lcd, gui16 } = __opts;
      const paperMot = leaf.paper ? leaf.paper.paperMot : 0xd;
      return plan.describe({ paperMot, maxFrame, lcd, gui16 });
    },
    text: c.rop3NotebookTextOf, cat: c.state.art.catalogs, mainSel: 2,
  })
    .then(/** @param {any} r @returns {any} */ (r) => { consumeShellPendingTap(c, leaf, paintGen, r); })
    .catch(/** @param {any} error @returns {any} */ (error) => { datasetOf(c).rop3LeafError = String((/** @type {any} */ (error))?.message ?? error); })
    .finally(() => { slot.preGameTimeLineBusy = false; });
}

/**
 * The out-of-game TimeLine owner slice.
 * @param {any} c
 * @param {any} __opts
 * @returns {Promise<any> | undefined}
 */
function rop3PreGameTimeLineSlice(c, __opts) {
  const { holdStepped = false } = __opts ?? {};
  const slot = c.state.shell;
  const leaf = shellOf(c).leaf;
  if (!leaf || leaf.kind !== 'timeline' || slot.preGameTimeLineBusy) return undefined;
  slot.preGameTimeLineBusy = true;
  // In rop3GameSlice, rop3NbHoldStep runs before owner dispatch (timerCB
  // Process @0x7ea68 before Render @0x7ea6c) and passes holdStepped: true.
  // Direct slice callers still run rop3NbHoldStep here.
  if (!holdStepped && typeof c.rop3NbHoldStep === 'function') {
    c.rop3NbHoldStep(typeof c.rop3WallNow === 'function' ? c.rop3WallNow() : performance.now());
  }
  const liveLeaf = shellOf(c).leaf;
  if (liveLeaf !== leaf || !liveLeaf || liveLeaf.kind !== 'timeline') {
    slot.preGameTimeLineBusy = false;
    return undefined;
  }
  const paintGen = liveLeaf.touchGen ?? 0;
  const plan = c.rop3NbLeafPlan(liveLeaf);
  const trackPaint = typeof c.rop3TrackActivePaint === 'function' ? c.rop3TrackActivePaint : /** @param {any} p @returns {any} */ (p) => p;
  return trackPaint(paintPreGameTimeLine(c, liveLeaf, plan, paintGen));
}

/**
 * Quit-leaf draws of the pre-game System frame.
 * @param {any} c
 * @param {any} leaf
 * @param {any[]} calls
 * @param {any} drawCtx
 * @returns {void}
 */
function appendQuitLeafDraws(c, leaf, calls, drawCtx) {
  leaf.cm ??= { action: 3, cell: 0 };
  const q = describeRoP3QuitLeaf({
    paperMot: drawCtx.paperMot,
    yesSel: leaf.yesno.isYesNoLSel ? 1 : 0,
    body: c.rop3ShellText('t/T_GM', 6) ?? '',
    yes: c.rop3ShellText('t/T_SYS', 0) ?? '',
    no: c.rop3ShellText('t/T_SYS', 1) ?? '',
    cm: leaf.cm,
    maxFrame: drawCtx.maxFrame, lcd: drawCtx.lcd,
  });
  leaf.cm = q.cm;
  calls.push(...q.draws);
}

/**
 * Help-leaf draws of the pre-game System frame.
 * @param {any} c
 * @param {any} leaf
 * @param {any[]} calls
 * @param {any} drawCtx
 * @returns {void}
 */
function appendHelpLeafDraws(c, leaf, calls, drawCtx) {
  const step = c.rop3OptionCells()[7] === 1 ? 6 : 2;
  const lines = c.rop3HelpLines(leaf.help.page);
  leaf.help.lines = lines;
  leaf.help.maxScroll = rop3HelpPageScroll(lines, { step });
  if (leaf.help.scroll < 0 || leaf.help.scroll > leaf.help.maxScroll) {
    leaf.help.scroll = Math.max(0, Math.min(leaf.help.maxScroll, leaf.help.scroll));
  }
  calls.push(...describeRoP3HelpLeaf({
    paperMot: drawCtx.paperMot,
    page: leaf.help.page,
    scroll: leaf.help.scroll,
    title: c.rop3ShellText('t/T_HELP_Android', 0) ?? '',
    pageText: c.rop3ShellText('t/T_HELP_Android', leaf.help.page + 1) ?? '',
    lineCount: lines,
    step,
    lcd: drawCtx.lcd,
    inGame: true,
  }));
}

/**
 * SysMenu cursor rows of the pre-game System frame.
 * @param {any} c
 * @param {any} leaf
 * @param {any[]} calls
 * @param {any} drawCtx
 * @returns {void}
 */
function appendSysLeafDraws(c, leaf, calls, drawCtx) {
  const popup = hostOf(c).saves.quickSavePopup;
  const s = describeRoP3SysLeaf({
    paperMot: drawCtx.paperMot,
    curSel: leaf.cursor ?? 0,
    labels: [0, 1, 2, 3].map(/** @param {any} i @returns {any} */ (i) => c.rop3ShellText('t/T_GM', i) ?? ''),
    cm: leaf.cm,
    saving: popup ? { text: popup.text ?? '' } : null,
    maxFrame: drawCtx.maxFrame, lcd: drawCtx.lcd,
  });
  leaf.cm = s.cm;
  calls.push(...s.draws);
}

/**
 * The draw-call list of one pre-game System frame.
 * @param {any} c
 * @param {any} leaf
 * @param {any} frameCtx
 * @returns {any[]}
 */
function preGameSysCalls(c, leaf, frameCtx) {
  const calls = [['GameMenu_drawDefaultBg']];
  const paperMot = leaf.paper ? leaf.paper.paperMot : 0xd;
  if (leaf.subLeaf === 'quit' && leaf.yesno) {
    appendQuitLeafDraws(c, leaf, calls, { paperMot, maxFrame: frameCtx.maxFrame, lcd: frameCtx.lcd });
  } else if (leaf.subLeaf === 'help' && leaf.help) {
    appendHelpLeafDraws(c, leaf, calls, { paperMot, lcd: frameCtx.lcd });
  } else {
    appendSysLeafDraws(c, leaf, calls, { paperMot, maxFrame: frameCtx.maxFrame, lcd: frameCtx.lcd });
  }
  return calls;
}

/**
 * One pre-game System paint frame.
 * @param {any} c
 * @param {any} leaf
 * @returns {Promise<any>}
 */
function paintPreGameSys(c, leaf) {
  const slot = c.state.shell;
  return c.rop3.paintCollectionFrame({
    paper: leaf.paper,
    describe: /** @param {any} __opts @returns {any} */ (__opts) => { const { maxFrame, lcd } = __opts; return preGameSysCalls(c, leaf, { maxFrame, lcd }); },
    text: c.rop3NotebookTextOf, cat: c.state.art.catalogs, mainSel: 2,
  })
    .then(/** @param {any} r @returns {any} */ (r) => { datasetOf(c).rop3LeafPaint = `${leaf.kind}:${r.paperMot}`; })
    .catch(/** @param {any} error @returns {any} */ (error) => { datasetOf(c).rop3LeafError = String((/** @type {any} */ (error))?.message ?? error); })
    .finally(() => { slot.preGameSysBusy = false; });
}

/**
 * The out-of-game SysMenu owner slice.
 * @param {any} c
 * @returns {Promise<any> | undefined}
 */
function rop3PreGameSysSlice(c) {
  const slot = c.state.shell;
  const leaf = shellOf(c).leaf;
  if (!leaf || leaf.kind !== 'sys' || slot.preGameSysBusy) return undefined;
  slot.preGameSysBusy = true;
  leaf.cm ??= { action: 1, cell: 0 };
  const trackPaint = typeof c.rop3TrackActivePaint === 'function' ? c.rop3TrackActivePaint : /** @param {any} p @returns {any} */ (p) => p;
  return trackPaint(paintPreGameSys(c, leaf));
}

/**
 * One pre-game TimeLine key (TimeLine_KeyPressed/KeyProc owner).
 * @param {any} c
 * @param {string} mapped
 * @returns {string}
 */
function rop3PreGameTimeLineKey(c, mapped) {
  const leaf = shellOf(c).leaf;
  if (!leaf || leaf.kind !== 'timeline') return 'none';
  // S12-06: the out-of-game owner is still TimeLine_KeyPressed/KeyProc: every
  // admitted key is latched at 0x541c8 and 1/3/CLR only act when the Proc
  // consumes them at 0x5a0bc/0x5a168 (a release before Proc cancels them).
  return `leaf:${c.rop3NbKey((/** @type {any} */ (ROP3_NB_NATIVE_KEY))[mapped] ?? -9999, `key:${mapped}`)}`;
}

/**
 * Scripted collection save key arm (QuickSave_KeyPressed 0x53020).
 * @param {any} c
 * @param {string} mapped
 * @returns {string | null}
 */
function preGameQuickSaveKey(c, mapped) {
  const saves = hostOf(c).saves;
  const popup = saves?.quickSavePopup;
  const saveState = popup ? (saves.status?.().quickSaveState ?? 1) : null;
  if (!popup || saveState === 0) return null;
  // Scripted collection save: QuickSave_KeyPressed @0x53020 owns every
  // key (step 1 closes on any key; steps 2/3 swallow).
  const r = saves.handleKey(mapped);
  const verdict = `quicksave:${r?.closed === true ? 'close' : (r?.step ?? 'none')}`;
  datasetOf(c).rop3MenuKey = verdict;
  return verdict;
}

/**
 * QuitGame Yes/No key arm of the pre-game System leaf.
 * @param {any} c
 * @param {any} leaf
 * @param {string} mapped
 * @returns {string}
 */
function preGameQuitKey(c, leaf, mapped) {
  if (mapped === 'left' || mapped === 'right') {
    leaf.yesno ??= createYesNo({ isYesNoLSel: 0 });
    leaf.yesno.isYesNoLSel = leaf.yesno.isYesNoLSel ? 0 : 1;
    leaf.cm = { action: 2, cell: 0 };
    datasetOf(c).rop3MenuKey = `leaf:sys:quit:move:${leaf.yesno.isYesNoLSel ? 0 : 1}`;
    return `quit:move:${leaf.yesno.isYesNoLSel ? 0 : 1}`;
  }
  if (mapped === 'OK' || mapped === 'Enter') {
    if (leaf.yesno?.isYesNoLSel === 1) {
      c.rop3StageQuitToMainMenu();
      return 'closed';
    }
    return c.rop3CloseSysHelp('leaf:sys:quit:no');
  }
  if (mapped === 'CLR' || mapped === 'Escape') {
    return c.rop3CloseSysHelp('leaf:sys:quit:cancel');
  }
  return 'none';
}

/**
 * Help sub-leaf key arm of the pre-game System leaf.
 * @param {any} c
 * @param {string} mapped
 * @returns {string}
 */
function preGameHelpKey(c, mapped) {
  const code = { CLR: -16, Escape: -16, up: -1, down: -2, left: -3, right: -4 }[mapped] ?? 0;
  if (code !== 0) return c.rop3SysHelpKeyNative(code, `key:${mapped}`);
  return 'none';
}

/**
 * SysMenu cursor key arm of the pre-game System leaf.
 * @param {any} c
 * @param {any} leaf
 * @param {string} mapped
 * @returns {string}
 */
function preGameSysMenuKey(c, leaf, mapped) {
  // SysMenu_KeyPressed @0x59600 table @0x5962c..0x5974c routes UD, 1/3 and CLR
  // without testing _iSaveStep: manual save notice is non-modal for keyboard navigation.
  const modalVerdict = typeof c.rop3MaybeModalPreGameSysKey === 'function' ? c.rop3MaybeModalPreGameSysKey(mapped) : null;
  if (modalVerdict) return modalVerdict;
  if (mapped === 'up' || mapped === 'down') {
    const next = ((leaf.cursor ?? 0) + (mapped === 'up' ? 3 : 1)) % 4;
    leaf.cursor = next;
    leaf.cm = { action: 0, cell: 0 };
    datasetOf(c).rop3MenuKey = `leaf:sys:cursor:${next}`;
    return `cursor:${next}`;
  }
  if (mapped === '1' || mapped === '3') {
    // ORIGINAL-BUG P3-S07-R2-12: SysMenu_KeyPressed @0x59754 routes 1/3 to GameMenu_LeftRight without testing _iSaveStep; manual save notice is non-modal and parked on exit
    // ORIGINAL-BUG P3-S15-R2-01: SysMenu_KeyPressed @0x59730/@0x59738
    // routes digits 1/3 to GameMenu_LeftRight @0x56318 with no _iSaveStep
    // guard, so a standing manual-save notice does not stop tab changes.
    if (hostOf(c).saves?.quickSavePopup) {
      hostOf(c).saves.quickSavePopup.deferred = true;
    }
    const res = rop3GameMenuTabSelect(c, mapped === '3', `sys:key:${mapped}`);
    if (res !== 'refuse') return res;
  }
  if (mapped === 'CLR' || mapped === 'Escape') {
    // ORIGINAL-BUG P3-S07-R2-12: SysMenu_KeyPressed @0x59760-64 routes CLR to DetailMenu_Close without testing _iSaveStep; manual save notice is non-modal and parked on exit
    if (hostOf(c).saves?.quickSavePopup) {
      hostOf(c).saves.quickSavePopup.deferred = true;
    }
    return c.rop3DetailMenuClose('leaf:sys:close');
  }
  if (mapped === 'OK' || mapped === 'Enter') {
    // ORIGINAL-BUG P3-S15-R2-01: SysMenu_KeyPressed @0x59768 loads
    // _sysMenu.curSel and tail-calls SysMenu_select @0x5674c; with step 1
    // the Save row closes the notice, but after DOWN the hidden cursor can
    // select Help (@0x567b8) while _iSaveStep stays 1.
    return c.rop3SysActivate(leaf.cursor ?? 0);
  }
  return 'none';
}

/**
 * One pre-game System key (SysMenu_KeyPressed table).
 * @param {any} c
 * @param {string} mapped
 * @returns {string}
 */
function rop3PreGameSysKey(c, mapped) {
  const leaf = shellOf(c).leaf;
  if (!leaf || leaf.kind !== 'sys') return 'none';
  const quick = preGameQuickSaveKey(c, mapped);
  if (quick !== null) return quick;
  if (isMovingPaperMot(leaf.paper?.paperMot)) {
    datasetOf(c).rop3MenuKey = 'leaf:sys:paper-moving';
    return 'paper-moving';
  }
  if (leaf.subLeaf === 'quit') return preGameQuitKey(c, leaf, mapped);
  if (leaf.subLeaf === 'help') return preGameHelpKey(c, mapped);
  return preGameSysMenuKey(c, leaf, mapped);
}

/**
 * Scripted collection save tap arm of the pre-game System leaf.
 * @param {any} c
 * @param {any} leaf
 * @param {number} lx
 * @param {number} ly
 * @returns {string | null}
 */
function preGameQuickSaveTap(c, leaf, lx, ly) {
  const saves = hostOf(c).saves;
  if (!saves?.quickSavePopup || saves.quickSavePopup.deferred || leaf.subLeaf) return null;
  if (saves.saveStep === 4) return handleBlockedSaveTouch(saves, c.patchPolicy ?? null);
  // SysMenu_checkTouchPoint @0x55cf8 accepts the point at step 1 and
  // injects -5 (@0x55dd0-@0x55e18) -> SysMenu_select(curSel); at steps
  // 3/2 MainFrame_setTouchPoint @0x6e0f4 keeps the point latched for the
  // render that reaches step 1 (SysMenu_Render @0x5700c runs ProcessSave
  // @0x5703c BEFORE the scan @0x571b0).
  const saveState = saves.status?.().quickSaveState;
  const r = saveState === 0 && saves.saveStep === 1
    ? { consumed: true, closed: c.rop3SysActivate(leaf.cursor ?? 0) !== 'none' }
    : saves.tap();
  const v = `quicksave:${r?.closed === true ? 'ok-close' : (r?.consumed === true ? `ok-hold:${r.step}` : 'none')}`;
  datasetOf(c).rop3SoftkeyTap = `${lx},${ly}:${v}`;
  return v;
}

/**
 * SysMenu cursor-row tap arm of the pre-game System leaf.
 * @param {any} c
 * @param {any} leaf
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function preGameSysMenuTap(c, leaf, lx, ly) {
  // ORIGINAL-BUG P3-S15-R2-05: MainMenu_loadRes @0x71280-0x71298 loaded
  // td/T_D_MM and GameMenu_LeftRight/GameMenu_select @0x55cac open SysMenu
  // without reloading a touch bank; SysMenu_OnMsgOpen @0x5565c-@0x55670
  // sets/attaches pages 0x14/0x15 in that SAME bank. The out-of-game
  // System sheet therefore scans the title T_D_MM rects, not T_D_GM.
  const { act } = c.rop3LeafBankAct('sys', lx, ly, 'td/T_D_MM');
  if (act === -1) {
    datasetOf(c).rop3MenuKey = 'leaf:sys:miss';
    return 'miss';
  }
  if (act === 15004) {
    return c.rop3DetailMenuClose('leaf:sys:close');
  }
  if (act >= 15000 && act <= 15003) {
    return c.rop3PreGameSelectTab(act - 15000, `tap:${act}`);
  }
  if (act >= 15005 && act <= 15008) {
    const r = act - 15005;
    if (r !== (leaf.cursor ?? 0)) {
      leaf.cursor = r;
      leaf.cm = { action: 0, cell: 0 };
      datasetOf(c).rop3MenuKey = `leaf:sys:cursor:${r}`;
      return `cursor:${r}`;
    }
    return c.rop3SysActivate(r);
  }
  datasetOf(c).rop3MenuKey = `leaf:sys:act:${act}`;
  return `act:${act}`;
}

/**
 * One pre-game System tap.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function rop3PreGameSysTap(c, lx, ly) {
  const leaf = shellOf(c).leaf;
  if (!leaf || leaf.kind !== 'sys') return 'none';
  const quick = preGameQuickSaveTap(c, leaf, lx, ly);
  if (quick !== null) return quick;
  // [S08-V01-STALE-ACT] Every press supersedes a retained manual-save
  // point (stuOnEvent @0x8fc5c overwrites the live act on every press):
  // void the older snapshot so the touch is consumed once.
  hostOf(c)?.saves?.supersedePendingTouch?.();
  if (isMovingPaperMot(leaf.paper?.paperMot)) return 'paper-moving';
  if (leaf.subLeaf) return c.rop3SysSubLeafTap(leaf, lx, ly);
  return preGameSysMenuTap(c, leaf, lx, ly);
}

/**
 * Modal manual-save gate in front of the pre-game System keys.
 * @param {any} c
 * @param {string} mapped
 * @returns {string | null}
 */
function rop3MaybeModalPreGameSysKey(c, mapped) {
  const saves = hostOf(c).saves;
  if (!saves?.quickSavePopup || saves.quickSavePopup.deferred) return null;
  if (!applyRoP3Patch(c.patchPolicy, 'ROP3-B04', 'rop3PreGameSysKey', { mapped })) return null;
  return rop3HandleModalManualSaveKey(c, mapped);
}

/**
 * ROP3-B04 modal verdict for the pre-game System keys.
 * @param {any} c
 * @param {string} mapped
 * @returns {string}
 */
function rop3HandleModalManualSaveKey(c, mapped) {
  const step = hostOf(c).saves?.saveStep ?? 0;
  if (step === 3 || step === 2) return `quicksave:modal-busy:${step}`;
  if (mapped === 'OK' || mapped === 'Enter' || mapped === 'CLR' || mapped === 'Escape') {
    const r = hostOf(c).saves.handleKey('OK');
    return `quicksave:modal-close:${r?.closed === true ? 'ok' : step}`;
  }
  return `quicksave:modal-hold:${step}`;
}

/**
 * A retained manual tap is the -5 from SysMenu_checkTouchPoint 0x55e14,
 * consumed after SysMenu_ProcessSave 0x5703c. SysMenu_KeyPressed loads
 * the current row: Save closes the notice, Help (0x567b8) opens and
 * leaves _iSaveStep at 1.
 * @param {any} c
 * @returns {void}
 */
function rop3BindManualSaveTouch(c) {
  const machine = hostOf(c)?.saves?.quickSave;
  if (!machine) return;
  machine.onManualRetain = () => manualRetainVerdict(c);
}

/**
 * The manual-save retain verdict for the active element.
 * @param {any} c
 * @returns {{ closed: boolean, step: number }}
 */
function manualRetainVerdict(c) {
  const saves = hostOf(c).saves;
  const leaf = shellOf(c).leaf;
  if (leaf && leaf.kind === 'sys' && !leaf.subLeaf) {
    c.rop3SysActivate(leaf.cursor ?? 0);
    const step = saves.saveStep;
    return { closed: step === 0 || !saves.quickSavePopup, step };
  }
  // SysMenu_checkTouchPoint @0x55cf8 (-5 -> SysMenu_select @0x5674c) only
  // runs from SysMenu_Render @0x5700c. With another owner on the frame
  // that -5 does not exist, so a retained manual point must never fall
  // back to the System OK and close the parked notice (it is cleared
  // when the active owner dispatches its own touch instead).
  return { closed: false, step: saves.saveStep };
}

/* ---------------- [SB-19] P3-C28/C29 front surfaces + NetMenu (D1 local service) ---------------- */
/**
 * [SB-19] Open an out-of-game front surface.
 * @param {any} c
 * @param {string} target
 * @param {any} __opts
 * @returns {any}
 */
function rop3OpenFront(c, target, __opts) {
  const { full = 1 } = __opts ?? {};
  if (c.state.session.gameStarted) return 'front:in-game'; // every front surface is out of game
  shellOf(c).front = { from: null, returnLeaf: null };
  const r = hostOf(c).front.open(target, full);
  datasetOf(c).rop3MenuKey = `front:${target}:open`;
  return r;
}

/**
 * OptMainMenu_select row 4 0x55788-0x55798 -> NetMenu state.
 * @param {any} c
 * @param {any} __opts
 * @returns {string}
 */
function rop3OpenFrontNet(c, __opts) {
  const { conn, init, state } = __opts;
  shellOf(c).front = { from: 'optmain', returnLeaf: shellOf(c).titleLeaf };
  shellOf(c).titleLeaf = null;
  datasetOf(c).rop3TitleLeaf = 'closed';
  hostOf(c).front.enterNet({ conn, init, state });
  datasetOf(c).rop3OptNet = `conn${conn}:state${state}`;
  return 'title-opt:net';
}

/**
 * Close the active front surface and route its return target.
 * @param {any} c
 * @param {string} to
 * @param {number} [arg]
 * @returns {void}
 */
function rop3CloseFront(c, to, arg = 0) {
  // requestRank commits survey answers only when a submission succeeds.
  const slot = c.state.shell;
  const fr = shellOf(c).front;
  shellOf(c).front = null;
  datasetOf(c).rop3MenuKey = `front:exit:${to}:${arg}`;
  if (to === 'startmenu') { hostOf(c).title.returnToStartMenu(); return; }
  if (to === 'optmain' && fr?.returnLeaf?.kind === 'opt') {
    // NetMenu_dspClear @0x82468 -> OptMainMenu_OnMsgOpen(0)
    shellOf(c).titleLeaf = fr.returnLeaf;
    datasetOf(c).rop3TitleLeaf = 'opt';
    slot.titleLeafPendingTap = null;
    if (typeof c.restoreCloseFrontBgm === 'function') c.restoreCloseFrontBgm();
    rop3TitleOptExec(c, rop3OptOpenMain(fr.returnLeaf.st, false), 'net-back');
    return;
  }
  if (to === 'exit') datasetOf(c).rop3NetExit = String(arg); // MC_knlExit(0x1b): a browser cannot exit; the main menu stands in (unreachable offline: DSP success only)
  hostOf(c).title.returnToMainMenu({ full: to === 'exit' ? 1 : (arg | 0) });
}

/**
 * One front-surface paint frame.
 * @param {any} c
 * @param {any} plan
 * @param {number} mainSel
 * @returns {Promise<any>}
 */
function paintFront(c, plan, mainSel) {
  const slot = c.state.shell;
  return (async () => {
    try {
      const frontOwner = shellOf(c).front;
      const r = await c.rop3.paintFrontFrame({
        describe: plan.describe, mode: plan.mode, text: c.rop3NotebookTextOf, cat: c.state.art.catalogs, mainSel,
        // CollMain_loadRes @0x8dc98 is synchronous in CashMain_OnMsgOpen @0x6fbfc,
        // before the element install @0x6fc8c. The arrow is read only by the
        // painter, after describe, so a mock front without frameToken stays at 0.
        ownerToken: () => (shellOf(c).front === frontOwner
          ? (typeof hostOf(c).front.frameToken === 'function' ? hostOf(c).front.frameToken() : 0)
          : null),
      });
      if (!r?.dropped) datasetOf(c).rop3FrontPaint = `${plan.surface}:${r?.paperMot}`;
    } catch (error) {
      /* expected: a failed front-surface paint reports through the dataset */
      datasetOf(c).rop3FrontError = String((/** @type {any} */ (error))?.message ?? error);
    } finally {
      slot.frontPending = null;
    }
  })();
}

/**
 * The front-surface owner slice.
 * @param {any} c
 * @returns {Promise<any>}
 */
async function rop3FrontSlice(c) {
  const slot = c.state.shell;
  if (!shellOf(c).front) return;
  if (slot.frontPending) return slot.frontPending;
  const plan = hostOf(c).front.frame();
  if (!plan) return;
  let mainSel = 0;
  try { mainSel = hostOf(c).title.status()?.menuSel ?? 0; } catch { /* expected: unit doubles without title status */ mainSel = 0; }
  slot.frontPending = paintFront(c, plan, mainSel);
  return slot.frontPending;
}

/**
 * The catalog title of one collection view cursor.
 * @param {any} c
 * @param {string} view
 * @param {number} cursor
 * @param {any} [ids]
 * @returns {string | null}
 */
function rop3CollectionTitleFor(c, view, cursor, ids = null) {
  if (view === 'ending') return c.rop3ShellCatalog(getEndTitle, cursor);
  if (view === 'CharMenu') return c.rop3ShellCatalog(getCharName, cursor);
  if (view === 'KeywordMenu') {
    const id = Array.isArray(ids) ? ids[cursor] : cursor;
    if (id === undefined) return null;
    const sw = c.rop3SafeSwitch(() => getSwitchKeywordRop3(c.rop3.session.game, id));
    if (sw !== null && sw < 2) return null;
    return c.rop3ShellCatalog(getKeywordSubect, id);
  }
  if (view === 'MissionMenu') return c.rop3ShellCatalog(getMissionTitle, cursor);
  return null;
}

/**
 * The active element's attached touch page (the one checkTouchPoint
 * scans). Kept next to the OnMsgOpen arms so a pending pointer act can be
 * bound to the page it was resolved against.
 * @param {any} cs
 * @returns {number | undefined}
 */
function rop3CollTouchPage(cs) {
  return (/** @type {any} */ ({ main: 9, CharMenu: cs.charTouchPage ?? 0x10, charinfo: 0x12, chardsc: 0x13, KeywordMenu: 0xa,
    keyworddsc: cs.kdscTouchPage ?? 0xb, MissionMenu: 0xf, ending: 0xd, enddsc: 0xe }))[cs.view];
}

/**
 * CharMenu_OnMsgOpen 0x34110-0x34144 (fresh open or cursor re-entry).
 * @param {any} c
 * @param {any} cs
 * @param {any} viewCtx
 * @returns {void}
 */
function setCollViewChar(c, cs, viewCtx) {
  if (viewCtx.fresh) {
    const { ids } = nbCountEnableChar(1, { inGame: false, getListUpChar: /** @param {any} ch @returns {any} */ (ch) => rop3CollListUp(c, ch) });
    cs.char = nbCharOpen({ ids, inGame: false });
  } else nbChangeCmEff(cs.char.cm, 0, 5);
  // CharMenu_OnMsgOpen @0x34110-@0x34144: the collection page is
  // stuSetPage(0x10) or 0x11 from the cursor AT OPEN; keyboard moves
  // never re-run it (the stale touch page is reproduced).
  // ORIGINAL-BUG P3-S12-06: native keyboard paging leaves the 0x10/0x11 touch page stale (only OnMsgOpen / the touch paging arms move it)
  cs.charTouchPage = cs.char.mm.cur >= cs.char.mm.perPage ? 0x11 : 0x10;
}

/**
 * CharInfoMenu_OnMsgOpen arm of the collection leaves.
 * @param {any} c
 * @param {any} cs
 * @param {any} viewCtx
 * @returns {void}
 */
function setCollViewCharInfo(c, cs, viewCtx) {
  if (viewCtx.fresh) {
    cs.info = nbCharInfoOpen({ ch: cs.char.ids[cs.char.mm.cur] ?? 0, getSwitchProfile: c.rop3NbProfile });
    cs.info.cm = cs.char.cm;
  }
  nbChangeCmEff(cs.char.cm, 0, 7);
}

/**
 * CharDscMenu_OnMsgOpen arm of the collection leaves.
 * @param {any} c
 * @param {any} cs
 * @returns {void}
 */
function setCollViewCharDsc(c, cs) {
  const d = nbCharDscSelect({
    info: cs.info, idx: cs.info.mm.cur, inGame: false, lineCount: c.rop3NbLineCount,
    scrollMode: c.rop3OptionCells()[7] === 1 ? 1 : 0, lcd: ROP3_COLL_LCD, getSwitchProfile: c.rop3NbProfile,
  });
  if (d.read !== null && d.read <= 0x63) {
    try { setSwitchProfileRop3(c.rop3.session.game, d.read, 3); } catch { /* expected: profile bank absent */ }
  }
  cs.dsc = d;
}

/**
 * KeywordMenu_OnMsgOpen arm of the collection leaves.
 * @param {any} c
 * @param {any} cs
 * @param {any} viewCtx
 * @returns {void}
 */
function setCollViewKeyword(c, cs, viewCtx) {
  if (viewCtx.fresh) cs.kw = nbKeywordOpen({ inGame: false, ...viewCtx.kc });
  else { nbChangeCmEff(cs.kw.cm, 0, 9); nbChangeCmEff(cs.kw.cm, 1, 7); }
  // the list's tab + total mirror (setMenu(3, 7, getCountAllKeywordType) @0x6c564)
  datasetOf(c).rop3CollectionAct = `KeywordMenu:tab:${cs.kw.cat}:total:${cs.kw.ids.length}`;
}

/**
 * KeywordDscMenu_OnMsgOpen arm of the collection leaves.
 * @param {any} c
 * @param {any} cs
 * @returns {void}
 */
function setCollViewKeywordDsc(c, cs) {
  cs.kdsc = rop3CollKwDsc(c, cs, null);
  nbChangeCmEff(cs.kw.cm, 0, 7);
  cs.imgShown = false;
  cs.kdscTouchPage = 0xb;
}

/**
 * EndingMenu_OnMsgOpen / EndDscMenu_OnMsgOpen arms of the collection leaves.
 * @param {any} c
 * @param {any} cs
 * @param {string} view
 * @param {any} viewCtx
 * @returns {void}
 */
function setCollViewEnding(c, cs, view, viewCtx) {
  if (view === 'ending') {
    cs.end = nbEndingOpen(cs.end ?? {}, viewCtx.fresh);
    return;
  }
  nbChangeCmEff(cs.end.cm, 1, 7);
  cs.end.pt = rop3CollEndDsc(c, cs, cs.end.mm.cur, null);
}

/**
 * The OnMsgOpen arms the collection leaves make out of game.
 * @param {any} c
 * @param {any} cs
 * @param {string} view
 * @param {any} viewCtx
 * @returns {void}
 */
function openCollView(c, cs, view, viewCtx) {
  switch (view) {
    case 'main':
      nbCollOpen(cs.coll, false, null); // CollMain_OnMsgOpen(0)
      return;
    case 'CharMenu':
      setCollViewChar(c, cs, viewCtx);
      return;
    case 'charinfo':
      setCollViewCharInfo(c, cs, viewCtx);
      return;
    case 'chardsc':
      setCollViewCharDsc(c, cs);
      return;
    case 'KeywordMenu':
      setCollViewKeyword(c, cs, viewCtx);
      return;
    case 'keyworddsc':
      setCollViewKeywordDsc(c, cs);
      return;
    case 'MissionMenu':
      cs.mission = nbMissionOpen({ getSwitch: /** @param {any} i @returns {any} */ (i) => c.rop3SafeSwitch(() => getSwitchMissionRop3(viewCtx.game, i)) ?? 0, inGame: false });
      return;
    case 'ending':
    case 'enddsc':
      setCollViewEnding(c, cs, view, viewCtx);
      return;
    default:
      return;
  }
}

/**
 * The OnMsgOpen arms the collection leaves make out of game.
 * @param {any} c
 * @param {string} view
 * @param {boolean} [fresh]
 * @param {boolean} [keepTap]
 * @returns {string}
 */
function rop3CollSetView(c, view, fresh = true, keepTap = false) {
  const slot = c.state.shell;
  slot.collHold = null;
  if (!keepTap) slot.collTapPending = null; // stuSetPage / initTouchPoint: the old act is dead
  const cs = shellOf(c).collection;
  const game = c.rop3.session.game;
  const kc = c.rop3NbKwCtx();
  openCollView(c, cs, view, { fresh, game, kc });
  cs.view = view;
  cs.gen = (cs.gen | 0) + 1; // [P3-S21-13] invalidate any in-flight view paint
  rop3CollPublish(c);
  return `collection:${view}:open`;
}

/**
 * KeywordDscMenu selection (keywords + illustration index).
 * @param {any} c
 * @param {any} cs
 * @param {any} prevPt
 * @returns {any}
 */
function rop3CollKwDsc(c, cs, prevPt) {
  const kc = c.rop3NbKwCtx();
  const d = nbKeywordDscSelect({
    kw: cs.kw, idx: cs.kw.mm.cur, inGame: false, getSwitchKeyword: kc.getSwitchKeyword, lineCount: c.rop3NbLineCount,
    imgOf: /** @param {any} id @returns {any} */ (id) => {
      try { return getKeywordImgIdx(c.state.art.catalogs, id); } catch { /* expected: unloaded catalog has no illustration */ return -1; }
    },
    scrollMode: c.rop3OptionCells()[7] === 1 ? 1 : 0, lcd: ROP3_COLL_LCD, prevPt,
  });
  if (d.read !== null) {
    try { setSwitchKeywordRop3(c.rop3.session.game, d.read, 3); } catch { /* expected: keyword bank absent */ }
  }
  return d;
}

/**
 * Ending switch bit (persistent profile endings).
 * @param {any} c
 * @param {number} i
 * @returns {number}
 */
function rop3CollEndOn(c, i) {
  const p = c.rop3.session.profile ?? {};
  return ((p.endings?.[(i & 0xff) >> 3] ?? 0) >> (i & 7)) & 1;
}

/**
 * EndDscMenu selection (scroll + reselect source).
 * @param {any} c
 * @param {any} _cs
 * @param {number} idx
 * @param {any} prevPt
 * @returns {any}
 */
function rop3CollEndDsc(c, _cs, idx, prevPt) {
  return nbEndDscSelect({
    idx, getSwitchEnd: /** @param {any} i @returns {any} */ (i) => rop3CollEndOn(c, i), lineCount: c.rop3NbLineCount,
    scrollMode: c.rop3OptionCells()[7] === 1 ? 1 : 0, lcd: ROP3_COLL_LCD, prevPt,
  });
}

/**
 * Resolve the pending/action latch of the collection KeywordMenu hold.
 * @param {any} c
 * @param {any} cs
 * @param {any} hold
 * @returns {void}
 */
function collHoldKeywordAction(c, cs, hold) {
  const slot = c.state.shell;
  const k = hold.key;
  slot.collHold = null;
  if (k === -16 || hold.action === 'close') rop3CollSetView(c, 'main');
  else if (((k === -5 || k === 0x35) && cs.kw.mm.count > 0) || hold.action === 'dsc') rop3CollSetView(c, 'keyworddsc');
  rop3CollPublish(c);
}

/**
 * KeywordMenu_KeyProc 0x6cdfc latch action.
 * @param {any} c
 * @param {any} latch
 * @returns {void}
 */
function collHoldKeywordLatch(c, latch) {
  c.state.shell.collHold = null;
  if (latch.action === 'close') rop3CollSetView(c, 'main');
  else if (latch.action === 'dsc') rop3CollSetView(c, 'keyworddsc');
}

/**
 * Per-frame hold step of the collection KeywordMenu latch.
 * @param {any} c
 * @param {number} nowMs
 * @returns {void}
 */
function rop3CollHoldStep(c, nowMs) {
  const slot = c.state.shell;
  const hold = slot.collHold;
  const cs = shellOf(c).collection;
  if (!hold) return;
  if (!cs || cs.view !== hold.view) { slot.collHold = null; return; }
  if (hold.view !== 'KeywordMenu' || !cs.kw) return;
  if (hold.pending || hold.action) {
    collHoldKeywordAction(c, cs, hold);
    return;
  }
  const prevCur = cs.kw.mm.cur;
  const latch = nbKeywordHoldFrame(cs.kw, hold, nowMs);
  if (latch && latch.action) {
    // KeywordMenu_KeyProc @0x6cdfc: CLR 0x6cff0 -> back to the collection
    // strip; OK 0x6cf6c -> KeywordDscMenu_OnMsgOpen. The key clears.
    collHoldKeywordLatch(c, latch);
    return;
  }
  if (cs.kw.mm.cur !== prevCur) {
    datasetOf(c).rop3CollectionAct = `KeywordMenu:cursor:${cs.kw.mm.cur}`;
  }
  slot.collHold = latch ? hold : null;
  rop3CollPublish(c);
}

/**
 * Key release of the collection element (KeywordMenu latch + pending act).
 * @param {any} c
 * @returns {void}
 */
function rop3CollKeyRelease(c) {
  const slot = c.state.shell;
  const hold = slot.collHold;
  const cs = shellOf(c).collection;
  // ORIGINAL-BUG P3-G02 / ROP3-B28: KeywordMenu_KeyReleased @0x6b7ec
  // discards a short collection OK/CLR before the next Proc frame; the
  // patched route answers the deferred one-shot exactly once here.
  if (hold?.deferred && cs?.view === 'KeywordMenu') {
    const r = nbKeywordHoldFrame(cs.kw, hold, 0);
    if (r?.action === 'close') rop3CollSetView(c, 'main');
    else if (r?.action === 'dsc') rop3CollSetView(c, 'keyworddsc');
  }
  slot.collHold = null;
  // ORIGINAL-BUG P3-S22-R2-10: KeywordMenu_KeyReleased @0x6b824 clears
  // the shared stu act (stuInitActCode @0x8fe18) of a queued second contact.
  if (typeof c.clearCollPendingOnRelease === 'function') c.clearCollPendingOnRelease();
  else if (shellOf(c).collection?.view === 'KeywordMenu') slot.collTapPending = null;
}

/**
 * CollMain key arm.
 * @param {any} c
 * @param {any} cs
 * @param {number} key
 * @param {any} keyCtx
 * @returns {any}
 */
function collKeyMain(c, cs, key, keyCtx) {
  const d = datasetOf(c);
  const out = nbCollKey(cs.coll, key, { paperMoving: keyCtx.paperMoving });
  if (out === 'select') {
    const view = (/** @type {any} */ (ROP3_COLL_VIEWS))[cs.coll.mm.cur];
    d.rop3CollectionAct = `key:-5:${15001 + cs.coll.mm.cur}`;
    rop3CollSetView(c, view, true);
  } else if (out === 'close') {
    return { out, close: true };
  } else if (out === 'move') d.rop3CollectionAct = `move:${15001 + cs.coll.mm.cur}`;
  return { out };
}

/**
 * CharMenu key arm.
 * @param {any} c
 * @param {any} cs
 * @param {number} key
 * @param {any} keyCtx
 * @returns {any}
 */
function collKeyChar(c, cs, key, keyCtx) {
  const d = datasetOf(c);
  const out = nbCharKey(cs.char, key, { paperMoving: keyCtx.paperMoving });
  syncRoP3CharTouchPage(null, cs, c.patchPolicy ?? null, out);
  if (out === 'move') d.rop3CollectionAct = `CharMenu:cursor:${cs.char.mm.cur}`;
  if (out === 'close') rop3CollSetView(c, 'main');
  if (out === 'info') rop3CollSetView(c, 'charinfo', true);
  return { out };
}

/**
 * CharInfoMenu key arm.
 * @param {any} c
 * @param {any} cs
 * @param {number} key
 * @param {any} keyCtx
 * @returns {any}
 */
function collKeyCharInfo(c, cs, key, keyCtx) {
  const out = nbCharInfoKey(cs.info, key, { paperMoving: keyCtx.paperMoving });
  if (out === 'back') rop3CollSetView(c, 'CharMenu', false);
  if (out === 'dsc') rop3CollSetView(c, 'chardsc');
  return { out };
}

/**
 * CharDscMenu key arm.
 * @param {any} c
 * @param {any} cs
 * @param {number} key
 * @param {any} keyCtx
 * @returns {any}
 */
function collKeyCharDsc(c, cs, key, keyCtx) {
  const out = nbCharDscKey(cs.info, cs.dsc.pt, key, { paperMoving: keyCtx.paperMoving });
  if (out === 'back') rop3CollSetView(c, 'charinfo', false);
  if (out === 'leftright') rop3CollSetView(c, 'chardsc', false, true);
  return { out };
}

/**
 * Direction/digit codes of KeywordMenu_KeyPressed.
 * @param {number} key
 * @returns {boolean}
 */
function isCollKeywordDirection(key) {
  return key === -1 || key === -2 || key === -3 || key === -4
    || key === 0x32 || key === 0x34 || key === 0x36 || key === 0x38;
}

/**
 * KeywordMenu_KeyPressed latch stamp (SAME MC_knlCurrentTime the Proc compares).
 * @param {any} c
 * @param {any} cs
 * @param {number} key
 * @returns {void}
 */
function latchCollKeywordPress(c, cs, key) {
  // KeywordMenu_KeyPressed stamps the SAME MC_knlCurrentTime the
  // KeywordMenu_KeyProc hold frame compares against (> 500 ms): the
  // collection slice samples rop3WallNow, so the latch must too.
  const latch = nbKeywordLatchAfterPress(cs.kw, key, typeof c.rop3WallNow === 'function' ? c.rop3WallNow() : performance.now());
  c.state.shell.collHold = latch ? { ...latch, view: 'KeywordMenu' } : null;
}

/**
 * ROP3-B28 deferred-one-shot gate of the collection KeywordMenu.
 * @param {any} c
 * @param {number} key
 * @returns {boolean}
 */
function collKeywordDeferEnabled(c, key) {
  return applyRoP3Patch(c.patchPolicy, 'ROP3-B28', 'index:keywordDeferredRelease', { key, view: 'KeywordMenu' });
}

/**
 * Queue an unhandled KeywordMenu code for the KeyProc latch.
 * @param {any} c
 * @param {any} cs
 * @param {number} key
 * @returns {any}
 */
function queueCollKeywordKey(c, cs, key) {
  const now = typeof c.rop3WallNow === 'function' ? c.rop3WallNow() : performance.now();
  // ORIGINAL-BUG P3-G02 / ROP3-B28: the patched collection route
  // shares the same deferred one-shot latch as the in-game menu.
  const defer = collKeywordDeferEnabled(c, key);
  const out = defer ? nbKeywordKey(cs.kw, key, { paperMoving: false, defer: true }) : 'none';
  const latch = defer
    ? nbKeywordLatchAfterPress(cs.kw, key, now, out)
    : { key, t0: now, view: 'KeywordMenu', pending: true };
  c.state.shell.collHold = latch ? { ...latch, view: 'KeywordMenu' } : null;
  return { out: 'queued' };
}

/**
 * KeywordMenu key arm.
 * @param {any} c
 * @param {any} cs
 * @param {number} key
 * @param {any} keyCtx
 * @returns {any}
 */
function collKeyKeyword(c, cs, key, keyCtx) {
  if (isCollKeywordDirection(key)) {
    const out = nbKeywordKey(cs.kw, key, { paperMoving: keyCtx.paperMoving });
    if (out === 'move') datasetOf(c).rop3CollectionAct = `KeywordMenu:cursor:${cs.kw.mm.cur}`;
    if (out !== 'swallow') latchCollKeywordPress(c, cs, key);
    return { out };
  }
  // S07-R2-07 / S12-06 / S22-09: KeywordMenu_KeyPressed @0x6b958 stores EVERY
  // admitted code (_iKeyCode @0x6b9a0) before its switch, independent of _bInGame.
  // OK/CLR/1/3 are handled by KeywordMenu_KeyProc @0x6cdfc; unhandled
  // codes are cleared at 0x6cf88.
  if (keyCtx.paperMoving) return { out: 'swallow' };
  return queueCollKeywordKey(c, cs, key);
}

/**
 * KeywordDscMenu key arm.
 * @param {any} c
 * @param {any} cs
 * @param {number} key
 * @param {any} keyCtx
 * @returns {any}
 */
function collKeyKeywordDsc(c, cs, key, keyCtx) {
  const kc = c.rop3NbKwCtx();
  const out = nbKeywordDscKey(cs.kw, cs.kdsc, key, { paperMoving: keyCtx.paperMoving, imgShown: cs.imgShown, getSwitchKeyword: kc.getSwitchKeyword });
  syncRoP3KdscTouchPage(null, cs, c.patchPolicy ?? null, out);
  // ORIGINAL-BUG P3-S12-15: native KeywordDscMenu_KeyPressed never resets the touch page when keyboard CLR or '0' hides the close-up illustration
  if (out === 'imgclose') cs.imgShown = false;
  if (out === 'img') cs.imgShown = true;
  if (out === 'back') rop3CollSetView(c, 'KeywordMenu', false);
  if (out === 'leftright') cs.kdsc = rop3CollKwDsc(c, cs, cs.kdsc.pt);
  return { out };
}

/**
 * MissionMenu key arm.
 * @param {any} c
 * @param {any} cs
 * @param {number} key
 * @param {any} keyCtx
 * @returns {any}
 */
function collKeyMission(c, cs, key, keyCtx) {
  const out = nbMissionKey(cs.mission, key, { inGame: false, paperMoving: keyCtx.paperMoving });
  if (out === 'close') rop3CollSetView(c, 'main');
  return { out };
}

/**
 * EndingMenu key arm.
 * @param {any} c
 * @param {any} cs
 * @param {number} key
 * @param {any} keyCtx
 * @returns {any}
 */
function collKeyEnding(c, cs, key, keyCtx) {
  const out = nbEndingKey(cs.end, key, { paperMoving: keyCtx.paperMoving });
  if (out === 'back') rop3CollSetView(c, 'main');
  if (out === 'detail') rop3CollSetView(c, 'enddsc');
  if (out === 'move') datasetOf(c).rop3CollectionAct = `gallery:${cs.end.mm.cur}`;
  return { out };
}

/**
 * EndDscMenu key arm.
 * @param {any} c
 * @param {any} cs
 * @param {number} key
 * @param {any} keyCtx
 * @returns {any}
 */
function collKeyEndDsc(c, cs, key, keyCtx) {
  const out = nbEndDscKey(cs.end, key, {
    paperMoving: keyCtx.paperMoving,
    reselect: /** @param {any} i @returns {any} */ (i) => { cs.end.pt = rop3CollEndDsc(c, cs, i, cs.end.pt); },
  });
  if (out === 'back') rop3CollSetView(c, 'ending', false);
  return { out };
}

/**
 * One native key into the active collection element.
 * @param {any} c
 * @param {number} key
 * @param {string} via
 * @returns {string}
 */
function rop3CollKey(c, key, via) {
  const cs = shellOf(c).collection;
  const d = datasetOf(c);
  if (!cs) return 'none';
  if (c.state.shell.collHold && cs.view === 'KeywordMenu') {
    d.rop3MenuKey = `collection:${cs.view}:${via}:latched`;
    return 'latched';
  }
  const paperMoving = isMovingPaperMot(c.rop3.startPaperMot?.() ?? 0x11); // the start menu's paper (GameMenu_isMovingPaperMot)
  const view = cs.view;
  const result = ((/** @type {any} */ (COLL_KEY_HANDLERS))[view] ?? collKeyNone)(c, cs, key, { paperMoving });
  if (result.close) return rop3CloseCollection(c, `collection:${via}:close`);
  d.rop3MenuKey = `collection:${view}:${via}:${result.out}`;
  rop3CollPublish(c);
  return result.out;
}

/**
 * CollMain tap arm.
 * @param {any} c
 * @param {any} cs
 * @param {number} act
 * @returns {any}
 */
function collTapMain(c, cs, act) {
  const out = nbCollTap(cs.coll, act);
  if (out.kind === 'cursor') datasetOf(c).rop3CollectionAct = `move:${act}`;
  return out;
}

/**
 * CharMenu tap arm.
 * @param {any} c
 * @param {any} cs
 * @param {number} act
 * @returns {any}
 */
function collTapChar(c, cs, act) {
  const d = datasetOf(c);
  const out = nbCharTap(cs.char, act);
  if (out.kind === 'cursor') {
    d.rop3CollectionAct = `CharMenu:cursor:${cs.char.mm.cur}`;
    // CharMenu_checkTouchPoint @0x33c0c, out-of-game arms: next 15008 ->
    // stuSetPage(0x11) @0x33e0c, previous 15009 -> stuSetPage(0x10) @0x33d30.
    if (act === 15008) cs.charTouchPage = 0x11;
    else if (act === 15009) cs.charTouchPage = 0x10;
  }
  return out;
}

/**
 * CharInfoMenu tap arm.
 * @param {any} c
 * @param {any} cs
 * @param {number} act
 * @returns {any}
 */
function collTapCharInfo(c, cs, act) {
  return nbCharInfoTap(cs.info, act, false);
}

/**
 * CharDscMenu tap arm.
 * @param {any} c
 * @param {any} _cs
 * @param {number} act
 * @returns {any}
 */
function collTapCharDsc(c, _cs, act) {
  return nbCharDscTap(act, false);
}

/**
 * KeywordMenu tap arm.
 * @param {any} c
 * @param {any} cs
 * @param {number} act
 * @returns {any}
 */
function collTapKeyword(c, cs, act) {
  const d = datasetOf(c);
  const out = nbKeywordTap(cs.kw, act, c.rop3NbKwCtx());
  if (out.kind === 'cursor') d.rop3CollectionAct = `KeywordMenu:cursor:${cs.kw.mm.cur}`;
  if (out.kind === 'category') d.rop3CollectionAct = `KeywordMenu:tab:${cs.kw.cat}:total:${cs.kw.ids.length}`;
  return out;
}

/**
 * KeywordDscMenu tap arm.
 * @param {any} c
 * @param {any} _cs
 * @param {number} act
 * @returns {any}
 */
function collTapKeywordDsc(c, _cs, act) {
  return nbKeywordDscTap(act, false);
}

/**
 * MissionMenu tap arm.
 * @param {any} c
 * @param {any} cs
 * @param {number} act
 * @returns {any}
 */
function collTapMission(c, cs, act) {
  return nbMissionTap(cs.mission, act);
}

/**
 * EndingMenu tap arm.
 * @param {any} c
 * @param {any} cs
 * @param {number} act
 * @returns {any}
 */
function collTapEnding(c, cs, act) {
  const out = nbEndingTap(cs.end, act);
  if (out.kind === 'cursor') datasetOf(c).rop3CollectionAct = `gallery:${out.idx}`;
  return out;
}

/**
 * EndDscMenu tap arm (the collection tap fallback).
 * @param {any} c
 * @param {any} _cs
 * @param {number} act
 * @returns {any}
 */
function collTapEndDsc(c, _cs, act) {
  return nbEndDscTap(act);
}

/**
 * Unknown-view key fallback (the native element's unmapped arm).
 * @param {any} _c
 * @param {any} _cs
 * @param {any} _key
 * @param {any} _keyCtx
 * @returns {any}
 */
function collKeyNone(_c, _cs, _key, _keyCtx) {
  return { out: 'none' };
}

/**
 * The tap action of one collection view (falls back to EndDscMenu arms).
 * @param {any} c
 * @param {any} cs
 * @param {number} act
 * @returns {any}
 */
function collectionTapAction(c, cs, act) {
  return ((/** @type {any} */ (COLL_TAP_HANDLERS))[cs.view] ?? collTapEndDsc)(c, cs, act);
}

/**
 * Key result of a collection tap that produced a native key.
 * @param {any} c
 * @param {any} cs
 * @param {string} v
 * @param {number} act
 * @param {any} out
 * @returns {string}
 */
function collTapKeyResult(c, cs, v, act, out) {
  if (v === 'KeywordMenu' && out.key === -16) return `${v}:${rop3CollSetView(c, 'main')}`; // KeywordMenu_KeyClear
  const r = `${v}:${rop3CollKey(c, out.key, `tap:${act}`)}`;
  if (v === 'keyworddsc') {
    // KeywordDscMenu_checkTouchPoint @0x6ab08: page 0xc only on the
    // out-of-game touch-open (@0x6ac18/0x6ac34), 0xb restored by the
    // outside-image arm only while stuGetPage() is still 0xc (@0x6ab7c).
    if (act === 15003 && cs.imgShown) cs.kdscTouchPage = 0xc;
    else if (act === 15000 && !cs.imgShown && cs.view === 'keyworddsc' && cs.kdscTouchPage === 0xc) cs.kdscTouchPage = 0xb;
  }
  return r;
}

/**
 * One collection tap: the active element's checkTouchPoint over its
 * T_D_MM page (Render runs it after the paper gate).
 *
 * A browser pointer event lands between frames: stuOnEvent resolves the
 * act from the attached pages at event time (0x8fc5c stores the zone act
 * at stu_info+0x10), and every element/page reset invalidates it
 * (MainFrame_initTouchPoint 0x6e1d8 -> stuInitActCode 0x8fe18). Queue
 * the point with its originating view + page; a reset before the frame
 * tail drops it.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleRoP3CollectionTap(c, lx, ly) {
  const cs = shellOf(c).collection;
  if (!cs) return 'none';
  // CharMenu_Render @0x33f34 draws first (drawBg @0x33fbc) and calls
  // checkTouchPoint only at @0x33fec; every collection Render does the
  // same. A browser pointer event lands BETWEEN frames, so the native
  // transition must run only after the frame that drew the pre-touch
  // state: queue it and let rop3CollectionSlice apply it after its paint.
  c.state.shell.collTapPending = { cs, lx, ly, view: cs.view, page: rop3CollTouchPage(cs) };
  return 'queued';
}

/**
 * Apply one collection tap now (the Render-tail consumer).
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function handleRoP3CollectionTapNow(c, lx, ly) {
  const cs = shellOf(c).collection;
  const d = datasetOf(c);
  if (!cs) return 'none';
  const v = cs.view;
  const page = rop3CollTouchPage(cs);
  const act = c.rop3BankAct('td/T_D_MM', page, lx, ly);
  if (act === -1) return 'miss';
  const out = collectionTapAction(c, cs, act);
  rop3CollPublish(c);
  if (out.kind === 'key') return collTapKeyResult(c, cs, v, act, out);
  d.rop3MenuKey = `collection:${v}:tap:${act}:${out.kind}`;
  return `${v}:${out.kind}`;
}

/**
 * CollMain_Proc effect application (item / mission / collItem / cash / save).
 * @param {any} c
 * @param {any} cs
 * @param {any} game
 * @param {any[]} effects
 * @returns {void}
 */
function applyCollEffects(c, cs, game, effects) {
  // The popup and save are separate frames. Keep grants pending until both
  // records commit, so no partial item or mission notification can escape.
  if (effects[0][0] === 'save') {
    cs.coll.saveFailed = !saveCollReward(c, cs, game);
    cs.pendingReward = null;
  } else {
    cs.pendingReward = effects;
    cs.coll.saveFailed = false;
  }
  datasetOf(c).rop3CollectionProc = JSON.stringify(effects);
  rop3CollPublish(c);
}

/** @param {any} c @param {any} cs @param {any} game */
function saveCollReward(c, cs, game) {
  if (cs.cashRec.readFailed || !cs.pendingReward) return false;
  const itemSlots = [...cs.bag];
  const cash = [...cs.cashRec.cash];
  const collItem = [...cs.cashRec.collItem];
  const missions = game.swMissionBytes;
  const log = game.missionPushLog;
  try {
    game.swMissionBytes = [...missions];
    game.missionPushLog = [...(log ?? [])];
    for (const [k, x] of cs.pendingReward) {
      if (k === 'item' && itemSlots.length < 16) itemSlots.push(x & 0xff);
      if (k === 'mission') setMissionSwitchRoP3(game, x, 1);
      if (k === 'collItem') collItem[x] = 1;
      if (k === 'cash') {
        cash[x] = 2;
        if (x === 1 || x === 2) { cash[3] = 2; cash[4] = 2; }
      }
    }
    if (hostOf(c).saves.saveCollectionReward({ itemSlots, cash, collItem })) {
      cs.bag = itemSlots;
      game.itemSlots = [...itemSlots];
      cs.cashRec.cash = cash;
      cs.cashRec.collItem = collItem;
      return true;
    }
  } catch (error) { datasetOf(c).rop3SaveError = String(error); }
  game.swMissionBytes = missions;
  game.missionPushLog = log;
  return false;
}

/**
 * Character info record of the collection CharInfoMenu.
 * @param {any} c
 * @param {number} ch
 * @returns {{ sex: number, age: number, height: number }}
 */
function collCharInfo(c, ch) {
  try {
    return {
      sex: getCharSex(c.state.art.catalogs, ch),
      age: getCharAge(c.state.art.catalogs, ch),
      height: getCharHeight(c.state.art.catalogs, ch),
    };
  } catch {
    /* expected: unloaded catalog yields the zeroed info record */
    return { sex: 0, age: 0, height: 0 };
  }
}

/**
 * Keyword room index (missing catalog row -> -1).
 * @param {any} c
 * @param {number} id
 * @returns {number}
 */
function collKeywordRoom(c, id) {
  try { return getKeywordRoomIdx(c.state.art.catalogs, id); } catch { /* expected: unloaded catalog has no room row */ return -1; }
}

/**
 * Keyword char index (missing catalog row -> 0).
 * @param {any} c
 * @param {number} id
 * @returns {number}
 */
function collKeywordChar(c, id) {
  try { return getKeywordGetChar(c.state.art.catalogs, id); } catch { /* expected: unloaded catalog has no char row */ return 0; }
}

/**
 * The describe callback of one collection view.
 * @param {any} c
 * @param {any} cs
 * @param {any} viewCtx
 * @returns {(frame: any) => any[]}
 */
function collDescribeForView(c, cs, viewCtx) {
  const { view, coll, kc, game, charCh } = viewCtx;
  switch (view) {
    case 'main':
      return ({ paperMot, maxFrame, lcd, gui16 }) => describeRoP3CollMainNative({
        coll, paperMot, textOf: c.rop3NotebookTextOf, maxFrame, lcd, gui16,
      });
    case 'CharMenu':
      return ({ paperMot, maxFrame, lcd }) => describeRoP3CharMenuNative({
        st: cs.char, inGame: false, paperMot, getSwitchChar: /** @param {any} ch @returns {any} */ (ch) => rop3CollListUp(c, ch),
        notShow: c.rop3NbNotShow, charCnt: coll.cnt.char, maxFrame, lcd,
      });
    case 'charinfo':
      return ({ paperMot, maxFrame, lcd }) => describeRoP3CharInfoNative({
        st: cs.info, inGame: false, paperMot, charCh, getSwitchChar: /** @param {any} ch @returns {any} */ (ch) => rop3CollListUp(c, ch),
        getSwitchProfile: c.rop3NbProfile, notShow: c.rop3NbNotShow, info: /** @param {any} ch @returns {any} */ (ch) => collCharInfo(c, ch),
        textWidth: /** @param {any} tok @returns {any} */ (tok) => nbTextWidth(c, tok), textOf: c.rop3NotebookTextOf, maxFrame, lcd,
      });
    case 'chardsc':
      return ({ paperMot, lcd }) => describeRoP3CharDscNative({
        info: cs.info, dsc: cs.dsc, inGame: false, paperMot, textWidth: /** @param {any} tok @returns {any} */ (tok) => nbTextWidth(c, tok), lcd,
      });
    case 'KeywordMenu':
      return ({ paperMot, maxFrame, lcd }) => describeRoP3KeywordNative({
        st: cs.kw, inGame: false, paperMot, lcd, policy: c.patchPolicy ?? null,
        getSwitchKeyword: kc.getSwitchKeyword, keyCnt: coll.cnt.key,
        roomOf: /** @param {any} id @returns {any} */ (id) => collKeywordRoom(c, id),
        charOf: /** @param {any} id @returns {any} */ (id) => collKeywordChar(c, id),
        // [P3-C31] KeywordMenu_drawIcon @0x6bba8 / drawBg @0x6c3b8: ldrsb [_iMiniMapIdx]
        miniMapIdx: rop3MiniMapIdxS8(game), textWidth: /** @param {any} tok @returns {any} */ (tok) => nbTextWidth(c, tok),
        textOf: c.rop3NotebookTextOf, textLen: /** @param {any} tok @returns {any} */ (tok) => nbTextLen(c, tok), maxFrame,
      });
    case 'keyworddsc':
      return ({ paperMot, maxFrame, lcd }) => describeRoP3KeywordDscNative({
        kw: cs.kw, dsc: cs.kdsc, inGame: false, paperMot, imgShown: cs.imgShown,
        getSwitchKeyword: kc.getSwitchKeyword, textWidth: /** @param {any} tok @returns {any} */ (tok) => nbTextWidth(c, tok),
        textLen: /** @param {any} tok @returns {any} */ (tok) => nbTextLen(c, tok), maxFrame, lcd,
      });
    case 'MissionMenu':
      return ({ paperMot, maxFrame, lcd }) => describeRoP3MissionNative({
        st: cs.mission, inGame: false, paperMot,
        getSwitch: /** @param {any} i @returns {any} */ (i) => c.rop3SafeSwitch(() => getSwitchMissionRop3(game, i)) ?? 0, maxFrame, lcd,
      });
    case 'ending':
      return ({ paperMot, maxFrame, lcd }) => describeRoP3EndingNative({
        st: cs.end, paperMot, getSwitchEnd: /** @param {any} i @returns {any} */ (i) => rop3CollEndOn(c, i), endCnt: coll.cnt.end,
        section: /** @param {any} i @returns {any} */ (i) => c.rop3SafeSwitch(() => getEndSection(c.state.art.catalogs, i)) ?? 0,
        textOf: c.rop3NotebookTextOf, textWidth: /** @param {any} tok @returns {any} */ (tok) => nbTextWidth(c, tok), maxFrame, lcd,
      });
    default:
      return ({ paperMot, maxFrame, lcd }) => describeRoP3EndDscNative({
        st: cs.end, paperMot, getSwitchEnd: /** @param {any} i @returns {any} */ (i) => rop3CollEndOn(c, i), textOf: c.rop3NotebookTextOf,
        textWidth: /** @param {any} tok @returns {any} */ (tok) => nbTextWidth(c, tok), maxFrame, lcd,
      });
  }
}

/**
 * The describe callback of the active collection view.
 * @param {any} c
 * @param {any} cs
 * @returns {(frame: any) => any[]}
 */
function collDescribeFor(c, cs) {
  const view = cs.view;
  const kc = c.rop3NbKwCtx();
  const game = c.rop3.session.game;
  const charCh = cs.char ? cs.char.ids[cs.char.mm.cur] ?? 0 : 0;
  return collDescribeForView(c, cs, { view, coll: cs.coll, kc, game, charCh });
}

/**
 * The character sprite of the active collection view, when it has one.
 * @param {any} c
 * @param {any} cs
 * @returns {any}
 */
function collSpriteFor(c, cs) {
  const view = cs.view;
  if (view !== 'CharMenu' && view !== 'charinfo') return null;
  const charCh = cs.char ? cs.char.ids[cs.char.mm.cur] ?? 0 : 0;
  if (view === 'CharMenu' && !cs.char.ids.length) return null;
  return rop3CollCharSprite(c, charCh);
}

/**
 * Consume the queued collection tap after the painted frame.
 * @param {any} c
 * @param {any} cs
 * @returns {void}
 */
function consumeCollPendingTap(c, cs) {
  const slot = c.state.shell;
  const pending = slot.collTapPending;
  slot.collTapPending = null;
  if (!pending || pending.cs !== cs || shellOf(c).collection !== cs || cs.view !== pending.view) return;
  if (rop3CollTouchPage(cs) !== pending.page) return;
  // Render's tail: the frame above drew the pre-touch state; the
  // queued checkTouchPoint transition runs now, so the NEXT 50 ms
  // frame is the first one to show it (@0x33fbc drawBg before
  // @0x33fec CharMenu_checkTouchPoint).
  handleRoP3CollectionTapNow(c, pending.lx, pending.ly);
}

/**
 * One collection paint frame (retirable by the view generation).
 * @param {any} c
 * @param {any} cs
 * @param {any} plan
 * @returns {Promise<any>}
 */
function paintCollection(c, cs, plan) {
  const slot = c.state.shell;
  return (async () => {
    try {
      const trackCollPaint = typeof c.rop3TrackActivePaint === 'function' ? c.rop3TrackActivePaint : /** @param {any} p @returns {any} */ (p) => p;
      const paintPromise = c.rop3.paintCollectionFrame({
        describe: plan.describe, text: c.rop3NotebookTextOf, cat: c.state.art.catalogs, mainSel: plan.mainSel, charSprite: plan.charSprite,
        closeUp: cs.view === 'keyworddsc' && cs.imgShown ? cs.kdsc.img : null,
        // [P3-S21-13] the frame is retired if the collection closed or changed
        // view while its art/icon promises were still pending.
        isCurrent: () => shellOf(c).collection === cs && (cs.gen | 0) === plan.gen,
      });
      trackCollPaint(paintPromise);
      const r = await paintPromise;
      if (r?.retired) return;
      if (shellOf(c).collection === cs && (cs.gen | 0) === plan.gen) {
        datasetOf(c).rop3CollectionPaint = `${cs.view}:${r?.paperMot}:${r?.calls?.length ?? 0}`;
        if (plan.charSprite) datasetOf(c).rop3CollectionCharSprite = `${plan.charSprite.spr}:${plan.charSprite.img}`;
      }
    } catch (error) {
      /* expected: a failed collection paint reports through the dataset */
      datasetOf(c).rop3CollectionError = String((/** @type {any} */ (error))?.message ?? error);
    } finally {
      slot.collPending = null;
      if (typeof c.rop3OwnerPaintDone === 'function') c.rop3OwnerPaintDone();
      consumeCollPendingTap(c, cs);
    }
  })();
}

/**
 * CollMain_Proc 0x8da30 (the hub's per-frame proc) — the reward /
 * save popups — then one native frame of the active element.
 * @param {any} c
 * @returns {Promise<any>}
 */
async function rop3CollectionSlice(c) {
  const cs = shellOf(c).collection;
  if (!cs) return;
  const slot = c.state.shell;
  if (slot.collPending) return slot.collPending;
  rop3CollHoldStep(c, typeof c.rop3WallNow === 'function' ? c.rop3WallNow() : performance.now());
  const game = c.rop3.session.game;
  if (cs.view === 'main') {
    const effects = nbCollProc(cs.coll, {
      haveItem: /** @param {any} id @returns {any} */ (id) => cs.bag.includes(id),
      bagCount: cs.bag.filter(/** @param {any} x @returns {any} */ (x) => x >= 0).length,
      policy: c.patchPolicy ?? null,
    });
    if (effects.length) applyCollEffects(c, cs, game, effects);
  }
  const describe = collDescribeFor(c, cs);
  const charSprite = collSpriteFor(c, cs);
  let mainSel = 0;
  try { mainSel = hostOf(c).title.status?.()?.menuSel ?? 0; } catch { /* expected: unit doubles without title status */ mainSel = 0; }
  const gen = cs.gen | 0;
  if (typeof c.rop3OwnerPaintStart === 'function') c.rop3OwnerPaintStart();
  slot.collPending = paintCollection(c, cs, { describe, charSprite, mainSel, gen });
  return slot.collPending;
}

/** View -> native key handler of the collection element. */
const COLL_KEY_HANDLERS = Object.freeze({
  main: collKeyMain,
  CharMenu: collKeyChar,
  charinfo: collKeyCharInfo,
  chardsc: collKeyCharDsc,
  KeywordMenu: collKeyKeyword,
  keyworddsc: collKeyKeywordDsc,
  MissionMenu: collKeyMission,
  ending: collKeyEnding,
  enddsc: collKeyEndDsc,
});

/** View -> native tap handler of the collection element. */
const COLL_TAP_HANDLERS = Object.freeze({
  main: collTapMain,
  CharMenu: collTapChar,
  charinfo: collTapCharInfo,
  chardsc: collTapCharDsc,
  KeywordMenu: collTapKeyword,
  keyworddsc: collTapKeywordDsc,
  MissionMenu: collTapMission,
  ending: collTapEnding,
  enddsc: collTapEndDsc,
});

/**
 * Install the Pack-3 out-of-game collection / title-leaf / front-surface lane
 * on the shared host context and return its installed surface.
 * @param {any} c
 * @returns {any}
 */
export function createRop3CollectionFrontHost(c) {
  const api = {
    rop3CollBits2,
    rop3CollTouchPage,
    rop3CollCounts: bindHost(c, rop3CollCounts),
    rop3CollCompCtx: bindHost(c, rop3CollCompCtx),
    rop3CollListUp: bindHost(c, rop3CollListUp),
    rop3CollCharSprite: bindHost(c, rop3CollCharSprite),
    rop3CollPublish: bindHost(c, rop3CollPublish),
    rop3OpenCollection: bindHost(c, rop3OpenCollection),
    rop3CloseCollection: bindHost(c, rop3CloseCollection),
    rop3OpenTitleLeaf: bindHost(c, rop3OpenTitleLeaf),
    rop3CloseTitleLeaf: bindHost(c, rop3CloseTitleLeaf),
    rop3GameMenuTabSelect: bindHost(c, rop3GameMenuTabSelect),
    rop3TitleOptExec: bindHost(c, rop3TitleOptExec),
    rop3TitleLeafKeyNative: bindHost(c, rop3TitleLeafKeyNative),
    rop3TitleLeafKey: bindHost(c, rop3TitleLeafKey),
    rop3TitleLeafTap: bindHost(c, rop3TitleLeafTap),
    rop3DeferTitleLeafTap: bindHost(c, rop3DeferTitleLeafTap),
    rop3TitleLeafSlice: bindHost(c, rop3TitleLeafSlice),
    rop3PreGameTimeLineSlice: bindHost(c, rop3PreGameTimeLineSlice),
    rop3PreGameSysSlice: bindHost(c, rop3PreGameSysSlice),
    rop3PreGameTimeLineKey: bindHost(c, rop3PreGameTimeLineKey),
    rop3PreGameSysKey: bindHost(c, rop3PreGameSysKey),
    rop3PreGameSysTap: bindHost(c, rop3PreGameSysTap),
    rop3MaybeModalPreGameSysKey: bindHost(c, rop3MaybeModalPreGameSysKey),
    rop3HandleModalManualSaveKey: bindHost(c, rop3HandleModalManualSaveKey),
    rop3BindManualSaveTouch: bindHost(c, rop3BindManualSaveTouch),
    rop3OpenFront: bindHost(c, rop3OpenFront),
    rop3OpenFrontNet: bindHost(c, rop3OpenFrontNet),
    rop3CloseFront: bindHost(c, rop3CloseFront),
    rop3FrontSlice: bindHost(c, rop3FrontSlice),
    rop3CollectionTitleFor: bindHost(c, rop3CollectionTitleFor),
    rop3CollSetView: bindHost(c, rop3CollSetView),
    rop3CollKwDsc: bindHost(c, rop3CollKwDsc),
    rop3CollEndOn: bindHost(c, rop3CollEndOn),
    rop3CollEndDsc: bindHost(c, rop3CollEndDsc),
    rop3CollHoldStep: bindHost(c, rop3CollHoldStep),
    rop3CollKeyRelease: bindHost(c, rop3CollKeyRelease),
    rop3CollKey: bindHost(c, rop3CollKey),
    handleRoP3CollectionTap: bindHost(c, handleRoP3CollectionTap),
    handleRoP3CollectionTapNow: bindHost(c, handleRoP3CollectionTapNow),
    rop3CollectionSlice: bindHost(c, rop3CollectionSlice),
  };
  Object.assign(c, api);
  return api;
}
