// @ts-check
/*
 * Pack-3 host notebook leaves: the HUD MissionMenu / MiniMap sheets and the
 * in-game CharMenu / KeywordMenu / TimeLine / Sys help-quit surfaces.
 *
 * Extracted from `src/packs/rop3/index.js` lines 2053-2946 (Wave 3 Stage
 * 3C-1b, Lane 4/8, additive only). Every ARM `@0x...` provenance comment,
 * every `ORIGINAL-BUG` note and every `canvas.dataset.rop3*` key is preserved
 * verbatim.
 *
 * All mutable host state lives in the canonical `c.state` containers created
 * by `./state.js`; cross-lane methods are looked up dynamically on `c`, so
 * this lane never imports `../index.js` or a sibling lane and can be installed
 * in any order.
 */

import { applyRoP3Patch } from '../domain/patches/policy.js';
import {
  getSwitchCharRop3, getSwitchKeywordRop3, getSwitchMissionRop3, getSwitchProfileRop3,
  rop3MiniMapIdxS8, setSwitchKeywordRop3, setSwitchProfileRop3,
} from '../domain/state.js';
import {
  describeRoP3CharDscNative, describeRoP3CharInfoNative, describeRoP3CharMenuNative,
  describeRoP3KeywordDscNative, describeRoP3KeywordNative, describeRoP3MiniMapNative,
  describeRoP3MissionNative, describeRoP3TimeLineNative,
  nbChangeCmEff, nbCharDscKey, nbCharDscSelect, nbCharDscTap, nbCharInfoKey, nbCharInfoOpen,
  nbCharInfoTap, nbCharKey, nbCharSpriteIds, nbCharTap, nbIsNotShowHeroChar,
  nbKeywordDscKey, nbKeywordDscSelect, nbKeywordDscTap, nbKeywordHoldFrame, nbKeywordKey,
  nbKeywordLatchAfterPress, nbKeywordTap, nbMiniMapKey, nbMiniMapTap, nbMissionKey, nbMissionTap,
  nbTimeLineHoldFrame, nbTimeLineKey, nbTimeLineLatchAfterPress, nbTimeLineTap,
  ROP3_MINIMAP_RES_HOLDERS, ROP3_SHOW_CHAR_IDX, rop3CatalogTextBytes, rop3HfGetWidth,
  rop3NativeWrap, rop3NotebookText, rop3TextByteLen,
} from '../presentation/render/notebook.js';
import {
  isMovableSelect, isMovingPaperMot, rop3HelpKey, rop3HelpPageScroll, rop3HelpTap,
} from '../presentation/render/menu.js';
import { rop3OptTap } from '../presentation/render/option-menu.js';
import { rop3QmTap, ROP3_QM_TD_PAGES } from '../presentation/render/quick-menu.js';
import { leafPagePlan, ROP3_QUITGAME_TAP } from '../presentation/render/secondary.js';
import { rope3LineCount } from '../presentation/render/text.js';
import * as rop3CatNs from '../domain/data/catalogs.js';
import { createYesNo, tapYesNo } from '../presentation/ui/popup.js';
import {
  guardKdscAct15000Pages, ROP3_OPT_TD_PAGE,
  syncRoP3CharTouchPage, syncRoP3KdscTouchPage,
} from './state.js';

/** Touch pages the in-game notebook leaf rows live on, keyed by `nb.view`. */
const NB_TAP_GATE = Object.freeze({
  char: 6, charinfo: 7, chardsc: 8, keyword: 0xd, keyworddsc: 0xe, timeline: 0xd,
});

/** Native tab index of each GameMenu leaf (GameMenu_select strip order). */
const LEAF_SELF_TAB = Object.freeze({ char: 0, keyword: 1, timeline: 2, opt: 3, sys: 4 });

/* ---------------- shared host reads ---------------- */

/**
 * @param {any} c
 * @returns {any}
 */
function notebookPolicy(c) {
  return c.patchPolicy ?? null;
}

/**
 * The host's native wall clock, with the browser monotonic fallback the
 * original closure used for minimal harnesses.
 * @param {any} c
 * @returns {number}
 */
function notebookWallNow(c) {
  return typeof c.rop3WallNow === 'function' ? c.rop3WallNow() : performance.now();
}

/**
 * @param {any} c
 * @returns {any}
 */
function notebookGame(c) {
  return c.rop3.session.game;
}

/**
 * @param {any} c
 * @returns {any}
 */
function notebookShell(c) {
  return c.state.shell.shell;
}

/* ---------------- MissionMenu / MiniMap HUD leaves ---------------- */
// ---- HUD notebook leaves (MissionMenu / MiniMap, src/packs/rop3/presentation/render/notebook.js) ----

/* MissionMenu_KeyPressed @0x86fac / MiniMap_KeyPressed @0x86ccc. */
/**
 * @param {any} c
 * @param {any} key
 * @param {string} via
 * @returns {string}
 */
function rop3NotebookKeyNative(c, key, via) {
  const leaf = notebookShell(c).leaf;
  const d = c.canvas.dataset;
  if (!leaf?.nb) return 'none';
  const paperMoving = isMovingPaperMot(leaf.paper?.paperMot ?? -1);
  const out = leaf.kind === 'mission'
    ? nbMissionKey(leaf.nb, key, { inGame: true, paperMoving })
    : nbMiniMapKey(key, { shown: leaf.nb.shown, paperMoving });
  d.rop3MenuKey = `leaf:${leaf.kind}:${via}:${out}`;
  if (out === 'close') return c.rop3CloseLeaf(`key:${key}`); // GameFrame_SetElementFunc
  if (out === 'move') rop3MissionSync(c, leaf);
  return out;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @returns {void}
 */
function rop3MissionSync(c, leaf) {
  const d = c.canvas.dataset;
  const g = notebookGame(c);
  const cur = leaf.nb.mm.cur;
  leaf.cursor = cur;
  d.rop3LeafTitle = c.rop3ShellCatalog(rop3CatNs.getMissionTitle, cur) ?? d.rop3LeafTitle;
  d.rop3LeafExtra = `cursor:${cur}:bit:${c.rop3SafeSwitch(() => getSwitchMissionRop3(g, cur))}`;
}

/**
 * @param {any} c
 * @param {string} tok
 * @returns {string|null}
 */
function rop3NotebookTextOf(c, tok) {
  return rop3NotebookText(tok, {
    cat: c.state.art.catalogs, fns: rop3CatNs,
    /** @param {any} bank @param {any} id */
    bankText: (bank, id) => c.rop3ShellText(/** @type {any} */ (rop3CatNs.ROP3_TEXT_BANKS)[bank], id),
  });
}

/**
 * Queue a shell / notebook tap until the owner's next Render consumes it.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function rop3DeferNbTap(c, lx, ly) {
  const shellState = c.state.shell;
  const leaf = shellState.shell?.leaf;
  if (leaf?.kind === 'mission' && leaf.nb) {
    const act = typeof c.rop3BankAct === 'function'
      ? c.rop3BankAct('td/T_D_IG', leaf.nb.tdPage, lx, ly)
      : -1;
    shellState.shellPendingTap = act !== -1
      ? { menu: shellState.shell.menu, leaf, gen: leaf.touchGen ?? 0, act, lx, ly }
      : null;
  } else {
    c.state.nb.pendingTap = { lx, ly };
  }
  c.canvas.dataset.rop3MenuTap = `shell:queued:${lx},${ly}`;
  return 'queued';
}

/**
 * MissionMenu_Render / MiniMap_Render: one native frame per 50 ms slice
 * while a HUD-opened notebook leaf owns the element.
 * @param {any} c
 * @param {number} [elapsedMs]
 * @returns {void}
 */
function rop3NotebookSlice(c, elapsedMs = c.state.frame.periodMs) {
  const state = c.state;
  const leaf = state.shell.shell.leaf;
  if (!leaf?.nb || state.shell.shell.menu || state.nb.busy || !state.session.gameStarted || state.mini.active) return;
  if (leaf.kind !== 'mission' && leaf.kind !== 'minimap') return;
  const paintGen = leaf.touchGen ?? 0;
  const isFirst = leaf.firstPaint === true;
  leaf.firstPaint = false;
  state.nb.busy = true;
  if (typeof c.rop3OwnerPaintStart === 'function') c.rop3OwnerPaintStart();
  const describe = notebookSliceDescribe(c, leaf);
  const trackNbPaint = typeof c.rop3TrackActivePaint === 'function' ? c.rop3TrackActivePaint : (/** @param {any} p */ (p) => p);
  trackNbPaint(c.rop3.paintNotebookHud(notebookHudPaintPlan(c, leaf, describe, elapsedMs, isFirst)))
    .then((/** @param {any} r */ (r) => notebookSliceAfterPaint(c, leaf, paintGen, r)))
    .catch((/** @param {any} error */ (error) => { c.canvas.dataset.rop3HostError = String(/** @type {any} */ (error)?.message ?? error); }))
    .finally(() => {
      state.nb.busy = false;
      if (typeof c.rop3OwnerPaintDone === 'function') c.rop3OwnerPaintDone();
    });
}

/**
 * @param {any} c
 * @param {any} leaf
 * @returns {(args: any) => any}
 */
function notebookSliceDescribe(c, leaf) {
  const g = notebookGame(c);
  if (leaf.kind === 'mission') {
    return ({ onPaper, paperMot, maxFrame, lcd }) => describeRoP3MissionNative({
      st: leaf.nb, inGame: true, paperMot, onPaper, maxFrame, lcd,
      /** @param {any} i */
      getSwitch: (i) => c.rop3SafeSwitch(() => getSwitchMissionRop3(g, i)) ?? 0,
    });
  }
  const nb = leaf.nb;
  return ({ onPaper, paperMot, lcd }) => describeRoP3MiniMapNative({
    on: g.isMiniMapOn === 1, idx: nb.idx, paperMot, onPaper, floor: nb.floor, mot: nb.mot, goal: nb.goal, lcd,
  });
}

/**
 * The paint request `boot.paintNotebookHud` consumes for one slice.
 * @param {any} c
 * @param {any} leaf
 * @param {(args: any) => any} describe
 * @param {number} elapsedMs
 * @param {boolean} isFirst
 * @returns {any}
 */
function notebookHudPaintPlan(c, leaf, describe, elapsedMs, isFirst) {
  return {
    describe, paper: leaf.paper,
    /** @param {any} tok */
    text: (tok) => rop3NotebookTextOf(c, tok), cat: c.state.art.catalogs,
    elapsedMs: isFirst ? 0 : elapsedMs,
    stepMainFrame: !isFirst,
    popupText: () => (leaf.nb.popup
      ? c.rop3ShellText(/** @type {any} */ (rop3CatNs.ROP3_TEXT_BANKS)[leaf.nb.popup.bank], leaf.nb.popup.id) ?? ''
      : ''),
    // [P3-C31] MiniMap_loadRes @0x86d54 runs only on the shown arm; on the popup
    // arm both holders stay released (Minimap_freeRes @0x86c8c at the last close)
    // and Gbm_DrawGbmImg/SP_drawSprite draw nothing.
    floor: leaf.kind === 'minimap' && leaf.nb.resLoaded ? leaf.nb.floor : null,
    released: leaf.kind === 'minimap' && !leaf.nb.resLoaded ? ROP3_MINIMAP_RES_HOLDERS : null,
    // [P3-S21-V03] MainFrame_Render @0x6e654 dispatches the CURRENT
    // nBASE_Render; MiniMap_KeyPressed @0x86ccc (0x35/-5/-16 with
    // _isMipimapOn == 0) frees the notice and GameFrame_SetElementFunc
    // @0x503a8 installs GameFrame_Render (@0x5040c/@0x5042c). A closed
    // notice must never resume painting when its first art load lands.
    isCurrent: () => c.state.shell.shell.leaf === leaf && leaf.nb != null,
  };
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} paintGen
 * @param {any} r
 * @returns {void}
 */
function notebookSliceAfterPaint(c, leaf, paintGen, r) {
  if (r?.retired === true) return;
  const shellState = c.state.shell;
  if (shellState.shell.leaf !== leaf) return;
  c.canvas.dataset.rop3LeafPaint = `${leaf.kind}:${leaf.paper.paperMot}:${r.calls.length}`;
  // S12-V04: MissionMenu_Render @0x8784c consumes the stored act
  // after drawing when settled to 17 (0x878f0-0x87904 -> 0x866d4).
  // The stored act belongs to one touch-page generation (stuSetPage @0x90154 ->
  // MainFrame_initTouchPoint @0x6e1d8 -> stuInitActCode): an owner/page change
  // drops it, and an in-flight paint of an older page cannot consume the new act.
  if (shellState.shellPendingTap) consumeShellPendingTap(c, leaf, paintGen);
  else if (c.state.nb.pendingTap) consumeNotebookPendingTap(c, leaf);
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} paintGen
 * @returns {void}
 */
function consumeShellPendingTap(c, leaf, paintGen) {
  const shellState = c.state.shell;
  const tap = shellState.shellPendingTap;
  const curGen = leaf.touchGen ?? 0;
  if (tap.leaf !== leaf || (tap.gen ?? 0) !== curGen) {
    shellState.shellPendingTap = null;
  } else if (paintGen !== curGen) {
    // in-flight paint of an older page: the act stays stored for the next render
  } else {
    shellState.shellPendingTap = null;
    const out = rop3LeafTap(c, tap.lx, tap.ly, tap.act);
    c.canvas.dataset.rop3SoftkeyTap = `${tap.lx},${tap.ly}:shell:${out}`;
    if (out === 'paper-moving' && shellState.shell.leaf === leaf) {
      shellState.shellPendingTap = tap; // the act stays stored
    }
  }
}

/**
 * @param {any} c
 * @param {any} leaf
 * @returns {void}
 */
function consumeNotebookPendingTap(c, leaf) {
  const nbState = c.state.nb;
  const tap = nbState.pendingTap;
  if (leaf.kind === 'mission') {
    if (leaf.paper?.paperMot === 0x11) {
      nbState.pendingTap = null;
      rop3LeafTap(c, tap.lx, tap.ly);
    }
  } else if (leaf.kind === 'minimap') {
    nbState.pendingTap = null;
    rop3LeafTap(c, tap.lx, tap.ly);
  }
}

/* ---------------- in-game notebook leaves inside the GameMenu frame ---------------- */
// ---- in-game notebook leaves inside the GameMenu frame ----

/**
 * @param {any} c
 * @returns {any}
 */
function rop3NbKwCtx(c) {
  const g = notebookGame(c);
  return {
    /** @param {any} id */
    getSwitchKeyword: (id) => c.rop3SafeSwitch(() => getSwitchKeywordRop3(g, id)) ?? 0,
    /** @param {any} id */
    categoryOf: (id) => {
      try {
        return c.state.art.catalogs ? rop3CatNs.getKeywordCategory(c.state.art.catalogs, id) : -1;
      } catch {
        /* expected: absent keyword catalog keeps the category unknown */
        return -1;
      }
    },
  };
}

/**
 * @param {any} c
 * @param {number} ch
 * @returns {any}
 */
function rop3NbNotShow(c, ch) {
  return nbIsNotShowHeroChar(ch, notebookGame(c)?.showCharBytes ?? []);
}

/**
 * @param {any} c
 * @param {number} ch
 * @returns {any}
 */
function rop3NbCharSprite(c, ch) {
  const sw10 = c.rop3SafeSwitch(() => getSwitchCharRop3(notebookGame(c), 10)) ?? 0;
  return nbCharSpriteIds(ch, {
    sw10: (sw10 & 0xff) !== 0, inGame: true,
    /** @param {any} id */
    notShow: (id) => rop3NbNotShow(c, id),
  });
}

/**
 * @param {any} c
 * @param {number} id
 * @returns {number}
 */
function rop3NbProfile(c, id) {
  return c.rop3SafeSwitch(() => getSwitchProfileRop3(notebookGame(c), id)) ?? 0;
}

/**
 * MenuFrame_initPageText's HF_GetLineCount (catalog strings: the native
 * byte walk incl. the byte past the string, rop3NativeWrap).
 * @param {any} c
 * @param {string} tok
 * @param {number} w
 * @returns {number}
 */
function rop3NbLineCount(c, tok, w) {
  const catalogs = c.state.art.catalogs;
  const raw = catalogs ? rop3CatalogTextBytes(catalogs, tok) : null;
  return raw
    ? rop3NativeWrap(raw, w, { policy: notebookPolicy(c) }).pageLineCount
    : rope3LineCount(rop3NotebookTextOf(c, tok) ?? '', w);
}

/**
 * @param {any} c
 * @param {string} tok
 * @returns {number}
 */
function rop3NbTextWidth(c, tok) {
  return rop3HfGetWidth(rop3NotebookTextOf(c, tok) ?? '');
}

/**
 * @param {any} c
 * @param {string} tok
 * @returns {number}
 */
function rop3NbTextLen(c, tok) {
  return rop3TextByteLen(rop3NotebookTextOf(c, tok) ?? '');
}

/**
 * The leaf plan boot.paintGameMenuFrame paints after drawDefaultBg.
 * @param {any} c
 * @param {any} leaf
 * @returns {any}
 */
function rop3NbLeafPlan(c, leaf) {
  const nb = leaf.nb;
  const common = {
    kind: 'nb',
    /** @param {any} tok */
    text: (tok) => rop3NotebookTextOf(c, tok), cat: c.state.art.catalogs,
  };
  const build = NB_LEAF_PLAN_BUILDERS[nb.view];
  return build ? build(c, nb, common) : null;
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {any} common
 * @returns {any}
 */
function nbLeafPlanChar(c, nb, common) {
  const g = notebookGame(c);
  const charCh = nb.char ? nb.char.ids[nb.char.mm.cur] ?? 0 : 0;
  const getSwitchChar = (/** @param {any} ch */ (ch) => c.rop3SafeSwitch(() => getSwitchCharRop3(g, ch)) ?? 0);
  return {
    ...common,
    charSprite: nb.char.ids.length ? rop3NbCharSprite(c, charCh) : null,
    /** @param {any} args */
    describe: ({ paperMot, maxFrame, lcd }) => describeRoP3CharMenuNative({
      st: nb.char, inGame: true, paperMot, getSwitchChar,
      /** @param {any} ch */
      notShow: (ch) => rop3NbNotShow(c, ch), maxFrame, lcd,
    }),
  };
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {any} common
 * @returns {any}
 */
function nbLeafPlanCharInfo(c, nb, common) {
  const g = notebookGame(c);
  const charCh = nb.char ? nb.char.ids[nb.char.mm.cur] ?? 0 : 0;
  const getSwitchChar = (/** @param {any} ch */ (ch) => c.rop3SafeSwitch(() => getSwitchCharRop3(g, ch)) ?? 0);
  return {
    ...common,
    charSprite: rop3NbCharSprite(c, charCh),
    /** @param {any} args */
    describe: ({ paperMot, maxFrame, lcd }) => describeRoP3CharInfoNative({
      st: nb.info, inGame: true, paperMot, charCh, getSwitchChar,
      /** @param {any} id */
      getSwitchProfile: (id) => rop3NbProfile(c, id),
      /** @param {any} ch */
      notShow: (ch) => rop3NbNotShow(c, ch),
      /** @param {any} ch */
      info: (ch) => {
        try {
          const catalogs = c.state.art.catalogs;
          return {
            sex: rop3CatNs.getCharSex(catalogs, ch),
            age: rop3CatNs.getCharAge(catalogs, ch),
            height: rop3CatNs.getCharHeight(catalogs, ch),
          };
        } catch {
          /* expected: absent char catalog keeps the info panel blank */
          return { sex: 0, age: 0, height: 0 };
        }
      },
      /** @param {any} tok */
      textWidth: (tok) => rop3NbTextWidth(c, tok),
      /** @param {any} tok */
      textOf: (tok) => rop3NotebookTextOf(c, tok), maxFrame, lcd,
    }),
  };
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {any} common
 * @returns {any}
 */
function nbLeafPlanCharDsc(c, nb, common) {
  return {
    ...common,
    /** @param {any} args */
    describe: ({ paperMot, lcd }) => describeRoP3CharDscNative({
      info: nb.info, dsc: nb.dsc, inGame: true, paperMot,
      /** @param {any} tok */
      textWidth: (tok) => rop3NbTextWidth(c, tok), lcd,
    }),
  };
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {any} common
 * @returns {any}
 */
function nbLeafPlanKeyword(c, nb, common) {
  const g = notebookGame(c);
  const kc = rop3NbKwCtx(c);
  return {
    ...common,
    /** @param {any} args */
    describe: ({ paperMot, maxFrame, lcd }) => describeRoP3KeywordNative({
      st: nb.kw, inGame: true, paperMot, lcd, policy: notebookPolicy(c),
      getSwitchKeyword: kc.getSwitchKeyword,
      /** @param {any} id */
      roomOf: (id) => {
        try {
          return rop3CatNs.getKeywordRoomIdx(c.state.art.catalogs, id);
        } catch {
          /* expected: absent keyword catalog keeps the room unknown */
          return -1;
        }
      },
      /** @param {any} id */
      charOf: (id) => {
        try {
          return rop3CatNs.getKeywordGetChar(c.state.art.catalogs, id);
        } catch {
          /* expected: absent keyword catalog keeps the char unknown */
          return 0;
        }
      },
      // [P3-C31] KeywordMenu_drawIcon @0x6bba8 / drawBg @0x6c3b8: ldrsb [_iMiniMapIdx]
      miniMapIdx: rop3MiniMapIdxS8(g),
      /** @param {any} tok */
      textWidth: (tok) => rop3NbTextWidth(c, tok),
      /** @param {any} tok */
      textOf: (tok) => rop3NotebookTextOf(c, tok),
      /** @param {any} tok */
      textLen: (tok) => rop3NbTextLen(c, tok), maxFrame,
    }),
  };
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {any} common
 * @returns {any}
 */
function nbLeafPlanKeywordDsc(c, nb, common) {
  const kc = rop3NbKwCtx(c);
  return {
    ...common,
    closeUp: nb.imgShown ? nb.kdsc.img : null,
    /** @param {any} args */
    describe: ({ paperMot, maxFrame, lcd }) => describeRoP3KeywordDscNative({
      kw: nb.kw, dsc: nb.kdsc, inGame: true, paperMot, imgShown: nb.imgShown,
      getSwitchKeyword: kc.getSwitchKeyword,
      /** @param {any} tok */
      textWidth: (tok) => rop3NbTextWidth(c, tok),
      /** @param {any} tok */
      /** @param {any} tok */
      textLen: (tok) => rop3NbTextLen(c, tok), maxFrame, lcd,
    }),
  };
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {any} common
 * @returns {any}
 */
function nbLeafPlanTimeline(c, nb, common) {
  const g = notebookGame(c);
  nb.tl.policy = notebookPolicy(c);
  const data = Array.isArray(g.timelineBytes) ? g.timelineBytes : [];
  return {
    ...common,
    /** @param {any} args */
    describe: ({ paperMot, maxFrame, lcd }) => describeRoP3TimeLineNative({
      // ORIGINAL-BUG P3-S12-R2-02: native guest memory has _iGmUiFrm @0xbcd4c (offset 132) and _iGmPaperSprMot @0xbcd4d (offset 133) adjacent to _iTimeLData (132 bytes)
      st: nb.tl, paperMot, policy: notebookPolicy(c),
      data: Array.from({ length: 134 }, (_, i) => (i === 133 ? paperMot : i === 132 ? 0 : (data[i] ?? 0xff))),
      /** @param {any} ch */
      charOn: (ch) => {
        const i = (ch & 0xff) <= 9 ? ROP3_SHOW_CHAR_IDX[ch & 0xff] : -1;
        return i === -1 ? 0 : (g.timelineCharBytes?.[i] ?? 0) & 0xff;
      },
      /** @param {any} tok */
      textLen: (tok) => rop3NbTextLen(c, tok), maxFrame, lcd,
    }),
  };
}

/**
 * The view transitions the leaves' OnMsgOpen arms make (paper + gmUiState + CMEff).
 * @param {any} c
 * @param {any} leaf
 * @param {string} view
 * @returns {void}
 */
function rop3NbSetView(c, leaf, view) {
  const nb = leaf.nb;
  const menu = notebookShell(c).menu;
  // S12-V03: Every notebook view switch is an OnMsgOpen (CharInfoMenu_OnMsgOpen @0x329c4,
  // CharMenu_OnMsgOpen @0x34064, KeywordMenu_OnMsgOpen @0x6c94c, etc.) that sets a new
  // touch page via stuSetPage @0x9017c -> MainFrame_initTouchPoint @0x6e2bc -> stuInitActCode @0x6e228.
  // Increment touchGen and invalidate rop3ShellPendingTap so a pending tap from the previous view is discarded.
  if (leaf) leaf.touchGen = (leaf.touchGen ?? 0) + 1;
  c.state.shell.shellPendingTap = null;
  const transition = NB_VIEW_TRANSITIONS[view];
  if (transition) view = transition(c, nb, menu);
  nb.view = view;
  c.canvas.dataset.rop3LeafView = view;
}

/**
 * @param {any} menu
 * @param {number} state
 * @returns {void}
 */
function setGmUiState(menu, state) {
  if (!menu) return;
  menu.ui.changeGmUiState(state);
  menu.uiFrom = state;
}

/* CharInfoMenu_OnMsgOpen(1, cur) @0x329c4 */
/**
 * @param {any} c
 * @param {any} nb
 * @param {any} menu
 * @returns {string}
 */
function nbViewCharInfo(c, nb, menu) {
  const paper = menu?.paper;
  const pm = paper?.paperMot;
  nb.info = nbCharInfoOpen({
    ch: nb.char.ids[nb.char.mm.cur] ?? 0,
    /** @param {any} id */
    getSwitchProfile: (id) => rop3NbProfile(c, id),
  });
  nb.info.cm = nb.char.cm;
  nbChangeCmEff(nb.info.cm, 0, 7);
  setGmUiState(menu, 7);
  paper?.changePaperState(pm === 8 ? 3 : 1);
  return 'charinfo';
}

/** CharInfoMenu_OnMsgOpen(0) from CharDscMenu */
/**
 * @param {any} _c
 * @param {any} nb
 * @param {any} menu
 * @returns {string}
 */
function nbViewCharInfoBack(_c, nb, menu) {
  const paper = menu?.paper;
  const pm = paper?.paperMot;
  nbChangeCmEff(nb.info.cm, 0, 7);
  paper?.changePaperState(pm === 8 ? 3 : 1);
  return 'charinfo';
}

/* CharMenu_OnMsgOpen(0) @0x34064 */
/**
 * @param {any} _c
 * @param {any} nb
 * @param {any} menu
 * @returns {string}
 */
function nbViewChar(_c, nb, menu) {
  const paper = menu?.paper;
  const pm = paper?.paperMot;
  paper?.changePaperState(pm === 7 ? 4 : 0);
  setGmUiState(menu, 9);
  nbChangeCmEff(nb.char.cm, 0, 5);
  // @0x34148: stuSetPage(3) then attach 4/5 from the cursor; keyboard
  // moves never re-run this (the stale touch page is reproduced).
  // ORIGINAL-BUG P3-S12-06: native keyboard paging leaves the attached 4/5 touch page stale (only OnMsgOpen / the touch paging arms move it)
  nb.charTouchPage = nb.char.mm.cur >= nb.char.mm.perPage ? 5 : 4;
  return 'char';
}

/* CharDscMenu_OnMsgOpen @0x320e4 */
/**
 * @param {any} c
 * @param {any} nb
 * @param {any} menu
 * @returns {string}
 */
function nbViewCharDsc(c, nb, menu) {
  nb.dsc = rop3NbCharDsc(c, nb);
  menu?.paper?.changePaperState(2);
  return 'chardsc';
}

/* KeywordDscMenu_OnMsgOpen @0x6b6d8 */
/**
 * @param {any} c
 * @param {any} nb
 * @param {any} menu
 * @returns {string}
 */
function nbViewKeywordDsc(c, nb, menu) {
  const paper = menu?.paper;
  nb.kdsc = rop3NbKwDsc(c, nb, null);
  nbChangeCmEff(nb.kw.cm, 0, 7);
  nb.imgShown = false;
  nb.kdscTouchPage = 0xa;
  paper?.changePaperState(0xa);
  setGmUiState(menu, 7);
  return 'keyworddsc';
}

/* KeywordMenu_OnMsgOpen(0) @0x6c94c */
/**
 * @param {any} _c
 * @param {any} nb
 * @param {any} menu
 * @returns {string}
 */
function nbViewKeyword(_c, nb, menu) {
  const paper = menu?.paper;
  const pm = paper?.paperMot;
  paper?.changePaperState(pm === 0xe ? 0xb : 9);
  setGmUiState(menu, 9);
  nbChangeCmEff(nb.kw.cm, 0, 9);
  nbChangeCmEff(nb.kw.cm, 1, 7);
  // KeywordMenu_OnMsgOpen @0x6ca38: stuSetPage(8) (stuClear @0x8fe3c +
  // stuAttachPage @0x9002c) then stuAttachPage(9) — BOTH pages installed.
  nb.kwTouchPages = [8, 9];
  return 'keyword';
}

/**
 * @param {any} c
 * @param {any} nb
 * @returns {any}
 */
function rop3NbCharDsc(c, nb) {
  const g = notebookGame(c);
  const d = nbCharDscSelect({
    info: nb.info, idx: nb.info.mm.cur, inGame: true,
    /** @param {any} tok @param {any} w */
    /** @param {any} tok @param {any} w */
    lineCount: (tok, w) => rop3NbLineCount(c, tok, w),
    scrollMode: c.rop3OptionCells()[7] === 1 ? 1 : 0,
    lcd: { W: 240, H: 400, CX: 120, CY: 200 },
    /** @param {any} id */
    getSwitchProfile: (id) => rop3NbProfile(c, id),
  });
  if (d.read !== null && d.read <= 0x63) {
    try {
      setSwitchProfileRop3(g, d.read, 3);
    } catch {
      /* expected: profile switch bank absent */ // setSwitchProfileRead @0x4cd1c
    }
  }
  return d;
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {any} prevPt
 * @returns {any}
 */
function rop3NbKwDsc(c, nb, prevPt) {
  const g = notebookGame(c);
  const kc = rop3NbKwCtx(c);
  const d = nbKeywordDscSelect({
    kw: nb.kw, idx: nb.kw.mm.cur, inGame: true, getSwitchKeyword: kc.getSwitchKeyword,
    /** @param {any} tok @param {any} w */
    lineCount: (tok, w) => rop3NbLineCount(c, tok, w),
    /** @param {any} id */
    imgOf: (id) => {
      try {
        return rop3CatNs.getKeywordImgIdx(c.state.art.catalogs, id);
      } catch {
        /* expected: absent keyword catalog keeps the image unknown */
        return -1;
      }
    },
    scrollMode: c.rop3OptionCells()[7] === 1 ? 1 : 0,
    lcd: { W: 240, H: 400, CX: 120, CY: 200 }, prevPt,
  });
  if (d.read !== null) {
    try {
      setSwitchKeywordRop3(g, d.read, 3);
    } catch {
      /* expected: keyword switch bank absent */ // setSwitchKeywordRead @0x4cda0
    }
  }
  return d;
}

/**
 * Dataset mirror of the active notebook view (title = the cursor's
 * catalog name/subject, extra = cursor + list facts).
 * @param {any} c
 * @param {any} leaf
 * @returns {void}
 */
function rop3NbPublish(c, leaf) {
  const nb = leaf?.nb;
  if (!nb) return;
  const d = c.canvas.dataset;
  const g = notebookGame(c);
  let title = null;
  let extra = null;
  if (nb.view === 'char' || nb.view === 'charinfo' || nb.view === 'chardsc') {
    const cur = nb.char.mm.cur;
    const ch = nb.char.ids[cur];
    title = ch !== undefined ? c.rop3ShellCatalog(rop3CatNs.getCharName, ch) : null;
    extra = `cursor:${cur}:char:${ch ?? -1}:total:${nb.char.ids.length}:view:${nb.view}`;
    if (nb.view !== 'char' && nb.info) extra += `:info:${nb.info.mm.cur}:profile:${nb.info.ids[nb.info.mm.cur] ?? -1}`;
  } else if (nb.view === 'keyword' || nb.view === 'keyworddsc') {
    const cur = nb.kw.mm.cur;
    const id = nb.kw.ids[cur];
    const sw = id !== undefined ? c.rop3SafeSwitch(() => getSwitchKeywordRop3(g, id)) : null;
    title = sw !== null && sw >= 2 ? c.rop3ShellCatalog(rop3CatNs.getKeywordSubect, id) : null;
    extra = `cursor:${cur}:id:${id ?? -1}:bit:${sw}:total:${nb.kw.ids.length}:cat:${nb.kw.cat}:view:${nb.view}`;
  } else if (nb.view === 'timeline') {
    const t = nb.tl;
    const v = (g.timelineBytes?.[t.charMenu.cur * 33 + t.timeMenu.cur] ?? 0xff) & 0xff;
    title = v !== 0xff ? c.rop3ShellCatalog(rop3CatNs.getTimeLineDsc, v) : null;
    extra = `dsc:${v === 0xff ? -1 : v}:char:${t.charMenu.cur}:time:${t.timeMenu.cur}`;
  }
  if (title !== null) d.rop3LeafTitle = title; else delete d.rop3LeafTitle;
  d.rop3LeafExtra = extra;
  d.rop3LeafView = nb.view;
}

/** The native KeyPressed of the active notebook view. */
/**
 * KeywordMenu / TimeLine key latch (_iKeyCode + _lMouseCTime): set by a
 * keyboard press, cleared by the physical release (KeyReleased
 * 0x6b7ec / 0x53f2c) or a native drop; while set every other key —
 * browser auto-repeat included — is refused like KeyPressed does.
 * @param {any} c
 * @param {number} nowMs
 * @returns {void}
 */
function rop3NbHoldStep(c, nowMs) {
  const hold = c.state.nb.hold;
  const leaf = c.state.shell.shell?.leaf;
  const nb = leaf?.nb;
  if (!hold) return;
  if (!nb) {
    c.state.nb.hold = null;
    return;
  }
  // ORIGINAL-BUG P3-S12-R2-09: Changing notebook tabs does not clear the shared native
  // _iKeyCode latch (KeywordMenu_freeRes @0x6aacc only clears _isInKeyReleasedMenu, and
  // KeywordMenu_OnMsgOpen @0x6c94c never resets _iKeyCode). Retain hold across tab views.
  if (nb.view !== 'keyword' && nb.view !== 'timeline') return;
  if (nb.view === 'keyword') nbHoldKeywordStep(c, leaf, nb, hold, nowMs);
  else nbHoldTimelineStep(c, leaf, nb, hold, nowMs);
  rop3NbPublish(c, leaf);
}

/**
 * One native KeyProc frame over the shared _iKeyCode: the CURRENT
 * notebook owner consumes the latch, not the view that admitted it
 * (KeywordMenu_freeRes 0x6aacc leaves it set; TimeLine_KeyProc reads the
 * same global at 0x59f80). Char* owners install MainFrame_NullKey and have
 * no KeyProc arm, so the latch survives them.
 * @param {any} k
 * @returns {boolean}
 */
function isKeywordRepeatKey(k) {
  return k === -1 || k === -2 || k === -3 || k === -4
    || k === 0x32 || k === 0x34 || k === 0x36 || k === 0x38;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {any} nb
 * @param {any} hold
 * @param {number} nowMs
 * @returns {void}
 */
function nbHoldKeywordStep(c, leaf, nb, hold, nowMs) {
  const k = hold.key;
  if (isKeywordRepeatKey(k)) {
    // KeywordMenu_KeyProc @0x6cfb0: wait for the shared stamp > 0x1f4 ms,
    // then pressUDLRKey(key, 1); repeated direction keeps the latch.
    const latch = nbKeywordHoldFrame(nb.kw, hold, nowMs);
    c.state.nb.hold = latch ? hold : null;
    return;
  }
  c.state.nb.hold = null;
  if (k === -16) {
    if (typeof c.rop3CloseLeaf === 'function') c.rop3CloseLeaf('key:-16');
  } else if ((k === -5 || k === 0x35) && nb.kw.mm.count > 0) {
    rop3NbSetView(c, leaf, 'keyworddsc');
  } else if (k === 0x31 || k === 0x33) {
    if (typeof c.rop3LeafLeftRight === 'function') c.rop3LeafLeftRight(k === 0x31);
  }
  // KeywordMenu_KeyProc @0x6cf88 clears every other code.
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {any} nb
 * @param {any} hold
 * @param {number} nowMs
 * @returns {void}
 */
function nbHoldTimelineStep(c, leaf, nb, hold, nowMs) {
  const k = hold.key;
  if (k === -3 || k === -4 || k === 0x34 || k === 0x36) {
    // TimeLine_KeyProc @0x59fc4/0x5a138: charSetCurPage runs on this frame
    // and the key is cleared at 0x5a0e0, regardless of the 500 ms stamp.
    c.state.nb.hold = null;
    nbTimeLineKey(nb.tl, k, { paperMoving: false, policy: notebookPolicy(c) });
    return;
  }
  if (k === -1 || k === -2 || k === 0x32 || k === 0x38) {
    // TimeLine_KeyProc @0x5a0f4 repeats only after the shared stamp > 500 ms.
    const latch = nbTimeLineHoldFrame(nb.tl, hold, nowMs);
    c.state.nb.hold = latch ? hold : null;
    return;
  }
  c.state.nb.hold = null;
  nbHoldTimelineOneShot(c, leaf, nb, k);
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {any} nb
 * @param {number} k
 * @returns {void}
 */
function nbHoldTimelineOneShot(c, leaf, nb, k) {
  if (k === -16) {
    // @0x5a168: _isTimeQuick == 0 -> DetailMenu_Close @0x5a188; quick
    // sheets tail into GameFrame_SetElementFunc + TimeLine_ReleaseRes.
    if (!notebookShell(c).menu && !nb.tl.quick && typeof c.rop3DetailMenuClose === 'function') {
      c.rop3DetailMenuClose('leaf:timeline:close');
    } else if (typeof c.rop3CloseLeaf === 'function') {
      c.rop3CloseLeaf('key:-16');
    }
    return;
  }
  if ((k === 0x31 || k === 0x33) && !nb.tl.quick) {
    // @0x5a0bc: GameMenu_LeftRight (out of game) / the menu tab strip.
    if (!notebookShell(c).menu && typeof c.rop3GameMenuTabSelect === 'function') {
      c.rop3GameMenuTabSelect(k === 0x33, `timeline:key:${k === 0x33 ? '3' : '1'}`);
    } else if (typeof c.rop3LeafLeftRight === 'function') {
      c.rop3LeafLeftRight(k === 0x31);
    }
    return;
  }
  if (k === 0x39 && nb.tl.quick && typeof c.rop3CloseLeaf === 'function') c.rop3CloseLeaf('key:0x39');
  // The default arm clears every other code at 0x5a0e0.
}

/**
 * @param {any} c
 * @returns {void}
 */
function rop3NbKeyRelease(c) {
  const hold = c.state.nb.hold;
  const leaf = c.state.shell.shell?.leaf;
  const nb = leaf?.nb;
  if (nb?.view === 'keyword') {
    // ORIGINAL-BUG P3-G02 / ROP3-B28: KeywordMenu_KeyReleased @0x6b7ec
    // resets the shared _iKeyCode before the next KeyProc frame, so a
    // <50 ms OK/CLR/1/3 tap was normally discarded. The patched route
    // executes the deferred one-shot exactly once at the release.
    releaseKeywordHold(c, leaf, nb, hold);
  } else {
    if (typeof c.releaseTimelineDeferredHold === 'function') c.releaseTimelineDeferredHold(nb, leaf, hold);
  }
  c.state.nb.hold = null;
  // ORIGINAL-BUG P3-S22-R2-10: TimeLine_KeyReleased @0x53f64 and
  // KeywordMenu_KeyReleased @0x6b824 tail to stuInitActCode @0x8fe18,
  // clearing the shared act slot even when it belongs to another contact;
  // a DOWN queued for this frame's Render is discarded by the release.
  if (typeof c.clearNbPendingOnRelease === 'function') c.clearNbPendingOnRelease();
  else if (nb?.view === 'keyword' || nb?.view === 'timeline') c.state.shell.shellPendingTap = null;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {any} nb
 * @param {any} hold
 * @returns {void}
 */
function releaseKeywordHold(c, leaf, nb, hold) {
  if (!hold?.deferred || typeof nbKeywordHoldFrame !== 'function') return;
  const r = nbKeywordHoldFrame(nb.kw, hold, 0);
  if (r?.action === 'close' && typeof c.rop3CloseLeaf === 'function') c.rop3CloseLeaf(`key:${hold.key}`);
  else if (r?.action === 'tab' && typeof c.rop3LeafLeftRight === 'function') c.rop3LeafLeftRight(hold.key === 0x31);
  else if (r?.action === 'dsc') rop3NbSetView(c, leaf, 'keyworddsc');
}

/**
 * @param {any} c
 * @param {any} key
 * @param {string} via
 * @returns {string}
 */
function rop3NbKey(c, key, via) {
  const shell = notebookShell(c);
  const leaf = shell.leaf;
  const nb = leaf?.nb;
  const d = c.canvas.dataset;
  if (!nb) return 'none';
  if (c.state.nb.hold && (nb.view === 'keyword' || nb.view === 'timeline')) {
    d.rop3MenuKey = `leaf:${leaf.kind}:${nb.view}:${via}:latched`;
    return 'latched';
  }
  const paperMoving = isMovingPaperMot(shell.menu?.paper?.paperMot ?? leaf.paper?.paperMot ?? -1);
  const handler = NB_KEY_HANDLERS[nb.view];
  const out = handler ? handler(c, nb, leaf, key, paperMoving) : 'none';
  d.rop3MenuKey = `leaf:${leaf.kind}:${nb.view}:${via}:${out}`;
  rop3NbPublish(c, leaf);
  if (out === 'close') return c.rop3CloseLeaf(`key:${key}`); // DetailMenu_Close
  if (out === 'tab') return c.rop3LeafLeftRight(key === 0x31);
  return out;
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {any} leaf
 * @param {number} key
 * @param {boolean} paperMoving
 * @returns {string}
 */
function nbKeyChar(c, nb, leaf, key, paperMoving) {
  const out = nbCharKey(nb.char, key, { paperMoving });
  syncRoP3CharTouchPage(nb, null, notebookPolicy(c), out);
  if (out === 'info') rop3NbSetView(c, leaf, 'charinfo');
  return out;
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {any} leaf
 * @param {number} key
 * @param {boolean} paperMoving
 * @returns {string}
 */
function nbKeyCharInfo(c, nb, leaf, key, paperMoving) {
  const out = nbCharInfoKey(nb.info, key, { paperMoving });
  if (out === 'back') rop3NbSetView(c, leaf, 'char');
  if (out === 'dsc') rop3NbSetView(c, leaf, 'chardsc');
  return out;
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {any} leaf
 * @param {number} key
 * @param {boolean} paperMoving
 * @returns {string}
 */
function nbKeyCharDsc(c, nb, leaf, key, paperMoving) {
  const out = nbCharDscKey(nb.info, nb.dsc.pt, key, { paperMoving });
  if (out === 'back') rop3NbSetView(c, leaf, 'charinfo-back');
  if (out === 'leftright') nb.dsc = rop3NbCharDsc(c, nb); // CharDscMenu_DscLeftRight @0x321ac
  return out;
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {any} leaf
 * @param {number} key
 * @param {boolean} paperMoving
 * @returns {string}
 */
function nbKeyKeyword(c, nb, leaf, key, paperMoving) {
  if (isKeywordRepeatKey(key)) {
    const out = nbKeywordKey(nb.kw, key, { paperMoving });
    if (out === 'swallow') return out;
    const latch = nbKeywordLatchAfterPress(nb.kw, key, notebookWallNow(c));
    c.state.nb.hold = latch ? { ...latch, view: 'keyword' } : null;
    return out;
  }
  // S10-08 / S12-06 / S22-09: KeywordMenu_KeyPressed @0x6b958 stores EVERY
  // admitted code (_iKeyCode @0x6b9a0) before its switch. OK/CLR/1/3 are
  // handled by KeywordMenu_KeyProc @0x6cdfc (cancel 0x6cff0, OK 0x6cf6c,
  // tab 0x6d028); unhandled codes are cleared at 0x6cf88.
  if (paperMoving) return 'swallow';
  const now = notebookWallNow(c);
  // ORIGINAL-BUG P3-G02 / ROP3-B28: under the patched policy the
  // one-shot is deferred ('deferred-*') so the physical release can
  // execute it instead of the native clear discarding it. Strict-
  // original keeps the native { key, t0, action } latch.
  const defer = applyRoP3Patch(notebookPolicy(c), 'ROP3-B28', 'index:keywordDeferredRelease', { key, view: 'keyword' });
  let out = nbKeywordKey(nb.kw, key, { paperMoving, defer });
  if (out !== 'swallow') {
    const latch = defer
      ? nbKeywordLatchAfterPress(nb.kw, key, now, out)
      : keywordNativeLatch(nb, key, now);
    c.state.nb.hold = latch ? { ...latch, view: 'keyword' } : null;
    out = 'queued';
  }
  return out;
}

/**
 * The strict-original `{ key, t0, action }` latch KeywordMenu_KeyPressed
 * stores before its KeyProc frame consumes it.
 * @param {any} nb
 * @param {number} key
 * @param {number} now
 * @returns {any}
 */
function keywordNativeLatch(nb, key, now) {
  let action = 'none';
  if (key === -16) action = 'close';
  else if (key === -5 || key === 0x35) action = nb.kw.mm.count > 0 ? 'dsc' : 'none';
  else if (key === 0x31 || key === 0x33) action = nb.kw.inGame ? 'tab' : 'none';
  return { key, t0: now, action };
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {any} leaf
 * @param {number} key
 * @param {boolean} paperMoving
 * @returns {string}
 */
function nbKeyKeywordDsc(c, nb, leaf, key, paperMoving) {
  const kc = rop3NbKwCtx(c);
  const out = nbKeywordDscKey(nb.kw, nb.kdsc, key, {
    paperMoving, imgShown: nb.imgShown, getSwitchKeyword: kc.getSwitchKeyword,
  });
  syncRoP3KdscTouchPage(nb, null, notebookPolicy(c), out);
  // ORIGINAL-BUG P3-S12-15: native KeywordDscMenu_KeyPressed never resets the touch page when keyboard CLR or '0' hides the close-up illustration
  if (out === 'imgclose') nb.imgShown = false;
  if (out === 'img') nb.imgShown = true;
  if (out === 'back') rop3NbSetView(c, leaf, 'keyword');
  if (out === 'leftright') nb.kdsc = rop3NbKwDsc(c, nb, nb.kdsc.pt); // KeywordDscMenu_DscLeftRight @0x6ae8c
  return out;
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {any} leaf
 * @param {number} key
 * @param {boolean} paperMoving
 * @returns {string}
 */
function nbKeyTimeline(c, nb, leaf, key, paperMoving) {
  // ORIGINAL-BUG P3-S06-R2-10: native TimeLine_KeyPressed latches left/right/tab/CLR and executes them only in KeyProc; KeyReleased clears the latch to -9999, discarding short physical presses
  if (key === -1 || key === -2 || key === 0x32 || key === 0x38) {
    return nbKeyTimelineVertical(c, nb, key, paperMoving);
  }
  // S12-06: TimeLine_KeyPressed @0x54180 only executes UP/DOWN immediately;
  // 0x541c8 stores EVERY other admitted code (digit 0 included) and
  // TimeLine_KeyProc @0x59f6c consumes or clears it on the next frame.
  if (typeof c.applyTimelineKey === 'function') return c.applyTimelineKey(nb, leaf, key, paperMoving);
  if (paperMoving) return 'swallow';
  c.state.nb.hold = { key, t0: notebookWallNow(c), view: 'timeline' };
  return 'queued';
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {number} key
 * @param {boolean} paperMoving
 * @returns {string}
 */
function nbKeyTimelineVertical(c, nb, key, paperMoving) {
  const out = nbTimeLineKey(nb.tl, key, { paperMoving, policy: notebookPolicy(c) });
  // S12-01: TimeLine_charSetCurPage and timeSetCurPage move menu cursors;
  // script-owned opening position (TimeLine_setTimeLine @0x522a8) is never
  // overwritten by keyboard or touch navigation.
  // TimeLine_KeyPressed @0x541bc-@0x541f8 latches the live key and
  // mouseCTime for BOTH the keyboard and a touch-injected
  // MainFrame_KeyPressed (checkTouchPoint act 15007): a held touch
  // arrow then repeats through TimeLine_KeyProc @0x59f6c after 500 ms.
  // The pointer/key release clears the latch (TimeLine_KeyReleased).
  if (out !== 'swallow') {
    const latch = nbTimeLineLatchAfterPress(key, notebookWallNow(c), out);
    if (latch) c.state.nb.hold = { ...latch, view: 'timeline' };
    else if (c.state.nb.hold?.view === 'timeline') c.state.nb.hold = null;
  }
  return out;
}

/* ---------------- notebook touch ---------------- */

/**
 * The native checkTouchPoint of the active notebook view (T_D_GM pages).
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @param {number} [storedAct]
 * @returns {string}
 */
function rop3NbTap(c, lx, ly, storedAct = undefined) {
  const shell = notebookShell(c);
  const leaf = shell.leaf;
  const nb = leaf.nb;
  const d = c.canvas.dataset;
  const pm = shell.menu?.paper?.paperMot ?? leaf.paper?.paperMot ?? -1;
  const gate = /** @type {any} */ (NB_TAP_GATE)[nb.view];
  const act = nbTapAct(c, nb, nbTapPages(nb), lx, ly, /** @type {any} */ (storedAct));
  if (pm !== gate) return nbTapWhilePaperMoving(c, leaf, act, lx, ly);
  if (act === -1) {
    d.rop3MenuKey = `leaf:${leaf.kind}:miss`;
    return 'miss';
  }
  const out = nbTapDispatch(c, nb, act);
  nbTapAfterCharPage(c, leaf, nb, act, out);
  d.rop3MenuKey = `leaf:${leaf.kind}:${nb.view}:tap:${act}:${out.kind}`;
  if (out.kind !== 'tab' && out.kind !== 'key') rop3NbPublish(c, leaf);
  if (out.kind === 'tab') return nbTapTab(c, nb, out, act);
  if (out.kind === 'key') return nbTapKey(c, leaf, nb, out, act);
  return `${nb.view}:${out.kind}`;
}

/**
 * The native page set of the current notebook view. The view transitions are
 * OnMsgOpen arms, never a single collapsed page.
 * @param {any} nb
 * @returns {number[]}
 */
function nbTapPages(nb) {
  if (nb.view === 'char') return [3, nb.charTouchPage ?? 4];
  if (nb.view === 'charinfo') return [6];
  if (nb.view === 'chardsc') return [7];
  if (nb.view === 'keyword') return nb.kwTouchPages ?? [8, 9];
  if (nb.view === 'keyworddsc') return [nb.kdscTouchPage ?? 0xa];
  return [0xc, 0xd];
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {number[]} pages
 * @param {number} lx
 * @param {number} ly
 * @param {number} storedAct
 * @returns {number}
 */
function nbTapAct(c, nb, pages, lx, ly, storedAct) {
  if (storedAct !== undefined && storedAct !== -1) return storedAct;
  // ORIGINAL-BUG P3-S07-R2-13: Title-side TimeLine retains td/T_D_MM loaded by MainMenu_loadRes
  // ORIGINAL-BUG P3-S12-R2-V01: Out-of-game timeline reached via options key-3 retains
  // td/T_D_MM (MainMenu_loadRes @0x711dc) because GameMenu_select @0x55c68 calls
  // TimeLine_OnMsgOpen @0x54ef4 without GameMenu_loadRes. TimeLine_checkTouchPoint @0x55fa4
  // interprets those actions over pages 12 and 13 of td/T_D_MM.
  const bank = nbTapBank(c, nb);
  for (const pg of pages) {
    const act = c.rop3BankAct(bank, pg, lx, ly);
    if (act !== -1) return act;
  }
  return -1;
}

/**
 * @param {any} c
 * @param {any} nb
 * @returns {string}
 */
function nbTapBank(c, nb) {
  const fromHost = c.state.session.host?.nbTouchBank?.(nb);
  return fromHost || nbDefaultTouchBank(c, nb);
}

/**
 * @param {any} c
 * @param {any} nb
 * @returns {string}
 */
function nbDefaultTouchBank(c, nb) {
  if (!c.state.session.gameStarted) return 'td/T_D_MM';
  if (!notebookShell(c).menu && !nb.tl?.quick) return 'td/T_D_MM';
  return 'td/T_D_GM';
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} act
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function nbTapWhilePaperMoving(c, leaf, act, lx, ly) {
  const shellState = c.state.shell;
  const d = c.canvas.dataset;
  // MainFrame_PointPress @0x6e464 -> stuOnEvent @0x6e498 stores hit act independently of paper motion.
  // CharMenu_Render @0x33f34, KeywordMenu_Render, TimeLine_Render return without clearing act while paper moves.
  if (act !== -1) {
    shellState.shellPendingTap = { menu: shellState.shell.menu, leaf, gen: leaf.touchGen ?? 0, act, lx, ly };
    d.rop3MenuKey = `leaf:${leaf.kind}:paper-moving`;
    return 'paper-moving';
  }
  shellState.shellPendingTap = null; // stuOnEvent @0x8fd58..0x8fd74 writes -1 to act slot on miss
  d.rop3MenuKey = `leaf:${leaf.kind}:miss`;
  return 'miss';
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {number} act
 * @returns {any}
 */
function nbTapDispatch(c, nb, act) {
  const handler = NB_TAP_HANDLERS[nb.view];
  return handler ? handler(c, nb, act) : nbTimeLineTap(nb.tl, act);
}

/**
 * @param {any} _c
 * @param {any} nb
 * @param {number} act
 * @returns {any}
 */
function nbTapChar(_c, nb, act) {
  return nbCharTap(nb.char, act);
}

/**
 * @param {any} _c
 * @param {any} nb
 * @param {number} act
 * @returns {any}
 */
function nbTapCharInfo(_c, nb, act) {
  return nbCharInfoTap(nb.info, act, true);
}

/**
 * @param {any} _c
 * @param {any} nb
 * @param {number} act
 * @returns {any}
 */
function nbTapCharDsc(_c, nb, act) {
  return nbCharDscTap(act, true);
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {number} act
 * @returns {any}
 */
function nbTapKeyword(c, nb, act) {
  return nbKeywordTap(nb.kw, act, rop3NbKwCtx(c));
}

/**
 * @param {any} _c
 * @param {any} nb
 * @param {number} act
 * @returns {any}
 */
function nbTapKeywordDsc(_c, nb, act) {
  return nbKeywordDscTap(act, true);
}

/**
 * CharMenu_checkTouchPoint 0x33c0c: ONLY the touch paging arms move the
 * attached page (15012 -> detach 4/attach 5 0x33de0, 15013 -> detach
 * 5/attach 4 0x33e18); keyboard navigation leaves it stale.
 * @param {any} c
 * @param {any} leaf
 * @param {any} nb
 * @param {number} act
 * @param {any} out
 * @returns {void}
 */
function nbTapAfterCharPage(c, leaf, nb, act, out) {
  if (nb.view !== 'char' || out.kind !== 'cursor') return;
  const prevCharPage = nb.charTouchPage;
  if (act === 15012) nb.charTouchPage = 5;
  else if (act === 15013) nb.charTouchPage = 4;
  if (nb.charTouchPage === prevCharPage) return;
  leaf.touchGen = (leaf.touchGen ?? 0) + 1;
  c.state.shell.shellPendingTap = null;
}

/**
 * @param {any} c
 * @param {any} nb
 * @param {any} out
 * @param {number} act
 * @returns {string}
 */
function nbTapTab(c, nb, out, act) {
  const d = c.canvas.dataset;
  const shellState = c.state.shell;
  const menu = shellState.shell.menu;
  if (!isMovableSelect(out.tab, c.rop3SelectPopupLive()) || (menu && out.tab === menu.tab)) return 'tab-refused'; // GameMenu_isMovableSelect @0x55ab0
  d.rop3MenuTab = String(out.tab);
  if (!c.state.session.gameStarted || !menu) return c.rop3PreGameSelectTab(out.tab, `tap:${act}`);
  menu.tab = out.tab;
  menu.box.tab = out.tab;
  return c.rop3OpenTabLeaf(out.tab); // GameMenu_select
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {any} nb
 * @param {any} out
 * @param {number} act
 * @returns {string}
 */
function nbTapKey(c, leaf, nb, out, act) {
  if (nb.view === 'keyword' && out.key === -16) return c.rop3CloseLeaf('tap:keyclear'); // KeywordMenu_KeyClear -> DetailMenu_Close
  const wasDsc = nb.view === 'keyworddsc';
  const r = rop3NbKey(c, out.key, `tap:${act}`); // MainFrame_KeyPressed
  if (wasDsc) nbTapKdscPage(c, leaf, nb, act);
  return r;
}

/**
 * KeywordDscMenu_checkTouchPoint 0x6ab08: the stu page is a touch handler
 * side effect only (0x6aba4 IG open, 0x6ac60 IG restore).
 * @param {any} c
 * @param {any} leaf
 * @param {any} nb
 * @param {number} act
 * @returns {void}
 */
function nbTapKdscPage(c, leaf, nb, act) {
  const prevKdscPage = nb.kdscTouchPage;
  if (act === 15007 && nb.imgShown) {
    nb.kdscTouchPage = 0xb;
  } else if (act === 15000) {
    if (!nb.imgShown) nb.kdscTouchPage = 0xa; // @0x6ac60: fires AFTER the CLR, so the keyword list inherits 0xa
    // @0x6ac40-@0x6ac60 runs AFTER the -16 arm returned to
    // KeywordMenu: stuSetPage(0xa) is stuClear @0x8fe3c + attach, so
    // the 8/9 set installed by KeywordMenu_OnMsgOpen is GONE and the
    // list keeps only page 0xa (the icon grid dies with page 9).
    guardKdscAct15000Pages(nb, notebookPolicy(c));
  }
  if (nb.kdscTouchPage === prevKdscPage) return;
  leaf.touchGen = (leaf.touchGen ?? 0) + 1;
  c.state.shell.shellPendingTap = null;
}

/* ---------------- Sys help / quit sub-leaves ---------------- */

/**
 * HelpMenu_KeyPressed 0x59444 in game — the ONE arm for keys and for the 15004/15005/15006 taps
 * (HelpMenu_checkTouchPoint sends them through MainFrame_KeyPressed). Paper moving -> dropped
 * (0x5944c-0x5945c); -16 -> close (0x595a4-0x595e4); -3/-4 page (+setText, scroll 0);
 * -1/-2 MenuFrame_keyPageText 0x77fec (wrapping). [SB-12 hand-off: rop3HelpKey, not a new decode]
 * @param {any} c
 * @param {number} code
 * @param {string} via
 * @returns {string}
 */
function rop3SysHelpKeyNative(c, code, via) {
  const leaf = notebookShell(c).leaf;
  const d = c.canvas.dataset;
  if (!leaf || leaf.kind !== 'sys' || leaf.subLeaf !== 'help') return 'none';
  const h = leaf.help ?? (leaf.help = c.rop3HelpSetText({ page: 0, scroll: 0, lines: 0 }, 0));
  const paperMot = (notebookShell(c).menu?.paper ?? leaf.paper)?.paperMot;
  if (paperMot && isMovingPaperMot(paperMot)) return 'paper-moving';
  if (code === -16) return c.rop3CloseSysHelp(`leaf:sys:help:${via}`);
  const step = c.rop3OptionCells()[7] === 1 ? 6 : 2; // MenuFrame_initPageText @0x7824c
  const lines = c.rop3HelpLines(h.page);
  h.lines = lines;
  h.maxScroll = rop3HelpPageScroll(lines, { step });
  if (h.scroll < 0 || h.scroll > h.maxScroll) h.scroll = Math.max(0, Math.min(h.maxScroll, h.scroll));
  const r = rop3HelpKey(h, code, { lines, step, setText: c.rop3HelpSetText });
  if (r.kind === 'page') {
    d.rop3MenuKey = `leaf:sys:help:page:${h.page}`;
    return `help:page:${h.page}`;
  }
  if (r.kind === 'scroll') {
    d.rop3MenuKey = `leaf:sys:help:scroll:${h.scroll}`;
    return `help:scroll:${h.scroll}`;
  }
  return 'help:none';
}

/* [P3-C50/C51] The Sys sub-leaves own their own td/T_D_GM page — QuitGame_OnMsgOpen @0x52758
 *  stuSetPage(0x18), HelpMenu_OnMsgOpen @0x52d78 stuSetPage(0x17); stuSetPage @0x90154 = stuClear +
 *  attach, so SysMenu's 0x14/0x15 are gone. Their Renders scan only on the settled in-game sheet:
 *  QuitGame_Render @0x56adc / HelpMenu_Render @0x56d80 `_iGmPaperSprMot == 0xe`, then
 *  stuExistActCode -> checkTouchPoint (@0x56c84 / @0x56efc). */
/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function rop3SysSubLeafTap(c, leaf, lx, ly) {
  const d = c.canvas.dataset;
  const sub = leaf.subLeaf;
  const paperMot = (notebookShell(c).menu?.paper ?? leaf.paper)?.paperMot;
  if (paperMot !== 0x0e) {
    d.rop3MenuKey = `leaf:sys:${sub}:paper-moving`;
    return 'paper-moving';
  }
  const plan = leafPagePlan(sub === 'help' ? 'HelpMenu' : 'QuitGame', { inGame: true });
  // ORIGINAL-BUG P3-S07-R2-13: Title-side Quit retains td/T_D_MM loaded by MainMenu_loadRes
  const bank = !c.state.session.gameStarted
    && !applyRoP3Patch(notebookPolicy(c), 'ROP3-B08', 'rop3SysSubLeafTap', { sub })
    ? 'td/T_D_MM' : plan.bank;
  const act = c.rop3BankAct(bank, plan.pages[0], lx, ly);
  if (sub === 'help') return sysHelpTap(c, leaf, act);
  return sysQuitTap(c, leaf, act);
}

/**
 * HelpMenu_checkTouchPoint 0x528d0 in game: 15007..15014 page (0x52968 + setText 0x5296c, same page no-op
 * 0x52964); 15004 -16 (0x529e8), 15005 -2 (0x529f4), 15006 -1 (0x529dc) via MainFrame_KeyPressed.
 * @param {any} c
 * @param {any} leaf
 * @param {number} act
 * @returns {string}
 */
function sysHelpTap(c, leaf, act) {
  const d = c.canvas.dataset;
  const h = leaf.help ?? (leaf.help = c.rop3HelpSetText({ page: 0, scroll: 0, lines: 0 }, 0));
  const r = rop3HelpTap(act, { page: h.page, inGame: true });
  if (r.kind === 'page') {
    c.rop3HelpSetText(h, r.page);
    d.rop3MenuKey = `leaf:sys:help:page:${r.page}`;
    return `help:page:${r.page}`;
  }
  if (r.kind === 'key') return rop3SysHelpKeyNative(c, /** @type {any} */ (r.key), `tap:${act}`);
  d.rop3MenuKey = act === -1 ? 'leaf:sys:help:miss' : `leaf:sys:help:none:${act}`;
  return act === -1 ? 'miss' : 'none';
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} act
 * @returns {string}
 */
function sysQuitTap(c, leaf, act) {
  const d = c.canvas.dataset;
  const tap = ROP3_QUITGAME_TAP[act];
  if (tap === 'cancel') {
    c.rop3CloseSysHelp('leaf:sys:quit:cancel'); // QuitGame_KeyPressed -16 @0x593f8
    return 'quit:cancel';
  }
  if (tap !== 0 && tap !== 1) {
    d.rop3MenuKey = act === -1 ? 'leaf:sys:quit:miss' : `leaf:sys:quit:none:${act}`;
    return act === -1 ? 'miss' : 'none';
  }
  leaf.yesno ??= createYesNo({ isYesNoLSel: 0 });
  const r = tapYesNo(leaf.yesno, tap);
  leaf.yesno = r.answered ? leaf.yesno : r;
  if (r.outcome === 'move') {
    leaf.cm = { action: 2, cell: 0 }; // changeCMCursorEff(0, 2) @0x52434
    d.rop3MenuKey = `leaf:sys:quit:move:${tap}`;
    return `quit:move:${tap}`;
  }
  if (r.answered && r.choice === 0) {
    // QuitGame_KeyPressed -5, _isQuitGame != 0: SM_ReleaseBgSnd + setLoadWhat(5) @0x5942c-@0x59438
    c.rop3StageQuitToMainMenu();
    return 'closed';
  }
  if (r.answered) {
    c.rop3CloseSysHelp('leaf:sys:quit:no'); // @0x5941c-@0x59428
    return 'quit:no';
  }
  return 'none';
}

/* ---------------- leaf input ---------------- */

/**
 * Leaf input: mission grid cursor + minimap dismiss + T_D_GM leaf rows
 * (char/keyword cursor with content, sys resume/save rows, cancel out).
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @param {number} [storedAct]
 * @returns {string}
 */
function rop3LeafTap(c, lx, ly, storedAct = undefined) {
  const leaf = notebookShell(c).leaf;
  if (!leaf) return 'none';
  const handler = LEAF_TAP_HANDLERS[leaf.kind] ?? genericLeafTap;
  return handler(c, leaf, lx, ly, /** @type {any} */ (storedAct));
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} lx
 * @param {number} ly
 * @param {number} storedAct
 * @returns {string}
 */
function leafTapSys(c, leaf, lx, ly, storedAct) {
  if (leaf.subLeaf === 'help' || leaf.subLeaf === 'quit') return rop3SysSubLeafTap(c, leaf, lx, ly);
  if (leaf.subLeaf) return genericLeafTap(c, leaf, lx, ly, storedAct);
  const menu = notebookShell(c).menu;
  if (menu && menu.paper.paperMot !== 0x0d) return sysPaperMovingTap(c, leaf, lx, ly);
  return genericLeafTap(c, leaf, lx, ly, storedAct);
}

/**
 * SysMenu_Render 0x57028 returns before the touch scan unless the
 * sheet is settled at 0x0d, so no System act is consumed mid-motion.
 * Queue the last valid act and its coordinates during moving System paper too;
 * retain it until the render gate opens (MainFrame_PointPress 0x6e464 -> stuOnEvent 0x6e498).
 * @param {any} c
 * @param {any} leaf
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function sysPaperMovingTap(c, leaf, lx, ly) {
  const d = c.canvas.dataset;
  const shellState = c.state.shell;
  // [S08-V01-STALE-ACT] Every press supersedes a retained manual-save
  // point, hit or miss (stuOnEvent @0x8fc5c/@0x8fd58-@0x8fd74): void the
  // older snapshot so the settled render consumes the touch once.
  c.state.session.host?.saves?.supersedePendingTouch?.();
  const res = typeof c.rop3LeafBankAct === 'function' ? c.rop3LeafBankAct('sys', lx, ly) : null;
  if (res && res.act !== -1) {
    shellState.shellPendingTap = { menu: shellState.shell.menu, leaf, gen: leaf.touchGen ?? 0, act: res.act, lx, ly };
    d.rop3MenuKey = 'leaf:sys:paper-moving';
    return 'paper-moving';
  }
  shellState.shellPendingTap = null; // stuOnEvent @0x8fd58..0x8fd74 writes -1 to act slot on miss
  d.rop3MenuKey = 'leaf:sys:miss';
  return 'miss';
}

/**
 * MissionMenu_Render 0x8784c / S12-V04: a tap during paper motion 15 installs
 * the act into the STU slot; the render consumes it when settled to 17.
 * @param {any} c
 * @param {any} leaf
 * @param {number} lx
 * @param {number} ly
 * @param {number} storedAct
 * @returns {string}
 */
function leafTapMission(c, leaf, lx, ly, storedAct) {
  if (!leaf.nb) return genericLeafTap(c, leaf, lx, ly, storedAct);
  const d = c.canvas.dataset;
  // MissionMenu_Render @0x8784c reaches checkTouchPoint @0x866d4 only past
  // the in-game paper gate (0x11 @0x8789c).
  if (leaf.paper?.paperMot !== 0x11) return missionPaperMovingTap(c, leaf, lx, ly);
  const act = storedAct !== undefined ? storedAct : c.rop3BankAct('td/T_D_IG', leaf.nb.tdPage, lx, ly);
  if (act === -1) {
    d.rop3MenuKey = 'leaf:mission:miss';
    return 'miss';
  }
  const out = nbMissionTap(leaf.nb, act);
  if (out.kind === 'cursor') {
    rop3MissionSync(c, leaf);
    d.rop3MenuKey = `leaf:mission:cursor:${out.idx}`;
    return `cursor:${out.idx}`;
  }
  if (out.kind === 'key') return rop3NotebookKeyNative(c, out.key, `tap:${act}`); // MainFrame_KeyPressed
  d.rop3MenuKey = `leaf:mission:${out.kind}`;
  return out.kind;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function missionPaperMovingTap(c, leaf, lx, ly) {
  const d = c.canvas.dataset;
  // S12-V04: A tap during paper motion 15 installs act into STU slot; MissionMenu_Render
  // returns without clearing it, then consumes it at the render tail when settled to 17.
  const act = c.rop3BankAct('td/T_D_IG', leaf.nb.tdPage, lx, ly);
  if (act !== -1) {
    c.state.shell.shellPendingTap = {
      menu: c.state.shell.shell.menu, leaf, gen: leaf.touchGen ?? 0, act, lx, ly,
    };
    d.rop3MenuKey = 'leaf:mission:paper-moving';
    return 'paper-moving';
  }
  c.state.shell.shellPendingTap = null; // stuOnEvent writes -1 on miss
  d.rop3MenuKey = 'leaf:mission:miss';
  return 'miss';
}

/**
 * MiniMap_Render 0x86bd0 tail-calls checkTouchPoint 0x86604 every frame.
 * @param {any} c
 * @param {any} leaf
 * @param {number} lx
 * @param {number} ly
 * @param {number} storedAct
 * @returns {string}
 */
function leafTapMinimap(c, leaf, lx, ly, storedAct) {
  if (!leaf.nb) return genericLeafTap(c, leaf, lx, ly, storedAct);
  const act = c.rop3BankAct('td/T_D_IG', leaf.nb.tdPage, lx, ly);
  const out = nbMiniMapTap(act, { shown: leaf.nb.shown });
  if (out.kind === 'key') return rop3NotebookKeyNative(c, out.key, `tap:${act}`);
  c.canvas.dataset.rop3MenuKey = `leaf:minimap:${out.kind}`;
  return out.kind;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} lx
 * @param {number} ly
 * @param {number} storedAct
 * @returns {string}
 */
function leafTapItem(c, leaf, lx, ly, storedAct) {
  const q = leaf.qm;
  if (!q) return genericLeafTap(c, leaf, lx, ly, storedAct);
  const d = c.canvas.dataset;
  // QuickMenu_Render @0x89bf8 / @0x89c78 runs Quick_checkLoop @0x867e0
  // before the touch read and returns when it consumed a queued carousel
  // step (@0x89c04 / @0x89c80): the >0 arm injects RIGHT, decrements
  // @0x86820 and clears the pending touch via MainFrame_initTouchPoint
  // @0x86824; the <0 arm mirrors it @0x86830-@0x86844. A tap that is
  // pending while `loop` is nonzero is therefore dropped, never acted on.
  if (q.loop !== 0) {
    d.rop3MenuKey = `leaf:item:loop:${q.loop}`;
    return 'loop';
  }
  // QuickMenu_checkTouchPoint @0x87af8 over the T_D_IG pages setState chose.
  // QuickMenu_checkTouchPoint tests EventMgr_isNtPopup before its act-code switch
  // (state 0 at @0x87c04-@0x87c0c, states 1/2 at @0x87b48-@0x87b50) and branches
  // to OK(-5) @0x87ba0. With a result notice open, any tap advances/dismisses it.
  const ctx = c.rop3QmCtx(q);
  if (ctx.nt) return c.rop3QmExec(rop3QmTap(q, -1, ctx), 'tap:notice');
  // stuGetActCode @0x8fdb8: QuickMenu_checkTouchPoint's switch uses the
  // act code stuOnEvent latched on the press, including a latched -1
  // (miss). Only the 2-arg host path scans the pages from the point.
  const hit = itemTapAct(c, q, lx, ly, storedAct);
  if (hit === -1) {
    d.rop3MenuKey = 'leaf:item:miss';
    return 'miss';
  }
  return c.rop3QmExec(rop3QmTap(q, hit, ctx), `tap:${hit}`);
}

/**
 * @param {any} c
 * @param {any} q
 * @param {number} lx
 * @param {number} ly
 * @param {number} storedAct
 * @returns {number}
 */
function itemTapAct(c, q, lx, ly, storedAct) {
  if (storedAct !== undefined) return storedAct;
  for (const p of /** @type {any} */ (ROP3_QM_TD_PAGES)[q.state] ?? []) {
    const hit = c.rop3BankAct('td/T_D_IG', p, lx, ly);
    if (hit !== -1) return hit;
  }
  return -1;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} lx
 * @param {number} ly
 * @param {number} storedAct
 * @returns {string}
 */
function leafTapOpt(c, leaf, lx, ly, storedAct) {
  const menu = notebookShell(c).menu;
  const st = leaf.st;
  if (!st || !menu) return genericLeafTap(c, leaf, lx, ly, storedAct);
  const d = c.canvas.dataset;
  // The *_Render routines tail-call their checkTouchPoint only past the
  // settled-sheet gate (0xd OptMainMenu @0x58bf4, 0xe sub-pages @0x58158).
  if (menu.paper.paperMot !== (st.page === 'main' ? 0x0d : 0x0e)) {
    d.rop3MenuKey = 'leaf:opt:paper-moving';
    return 'paper-moving';
  }
  const pages = st.page === 'main' ? [0x0e, 0x0f] : [/** @type {any} */ (ROP3_OPT_TD_PAGE)[st.page]];
  const hit = optTapAct(c, pages, lx, ly);
  if (hit === -1) {
    d.rop3MenuKey = 'leaf:opt:miss';
    return 'miss';
  }
  const prevPage = st.page;
  const calls = rop3OptTap(st, hit);
  if (st.page !== prevPage) leaf.touchGen = (leaf.touchGen ?? 0) + 1; // stuSetPage @0x90154: the stored act dies with the page
  return c.rop3OptExec(calls, `tap:${hit}`);
}

/**
 * @param {any} c
 * @param {number[]} pages
 * @param {number} lx
 * @param {number} ly
 * @returns {number}
 */
function optTapAct(c, pages, lx, ly) {
  for (const p of pages) {
    const hit = c.rop3BankAct('td/T_D_GM', p, lx, ly);
    if (hit !== -1) return hit;
  }
  return -1;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} lx
 * @param {number} ly
 * @param {number} storedAct
 * @returns {string}
 */
function leafTapNotebook(c, leaf, lx, ly, storedAct) {
  if (!leaf.nb) return genericLeafTap(c, leaf, lx, ly, storedAct);
  return rop3NbTap(c, lx, ly, storedAct);
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} lx
 * @param {number} ly
 * @param {number} storedAct
 * @returns {string}
 */
function genericLeafTap(c, leaf, lx, ly, storedAct) {
  const d = c.canvas.dataset;
  const { act, page } = (storedAct !== undefined && storedAct !== -1)
    ? { act: storedAct, page: 20 }
    : c.rop3LeafBankAct(leaf.kind, lx, ly);
  if (act === -1) {
    d.rop3MenuKey = `leaf:${leaf.kind}:miss`;
    return 'miss';
  }
  if (act === 15004 && !leaf.subLeaf && !leaf.detail) return leafCancel(c, leaf);
  if (isLeafTabAct(c, leaf, act)) return leafTabSelect(c, leaf, act);
  if (leaf.kind === 'char' && act >= 15005 && act <= 15011) return charCursorAct(c, leaf, act, page);
  if (leaf.kind === 'keyword') {
    const keywordOut = keywordLeafAct(c, leaf, act, page);
    if (keywordOut !== null) return keywordOut;
  }
  if (leaf.kind === 'sys') return sysLeafAct(c, leaf, act);
  // OptMainMenu rows (@0x53cb4 dispatch, PC+8 base 0x53cd8): row 0 volume
  // -> SM_SetVolume @0x8a27c store + live apply, rows 1/2 the on/off gates
  // @0x8a09c/@0x8a0bc, the rest the DEFAULT no-op @0x53d40. The audio
  // adapter owns the rows; it persists through the saves options lane.
  d.rop3MenuKey = `leaf:${leaf.kind}:act:${act}`;
  return `act:${act}`;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @returns {string}
 */
function leafCancel(c, leaf) {
  if (leaf.kind === 'sys') return c.rop3CloseSysSheet('leaf:sys:tap:-16'); // DetailMenu_Close @0x59224
  return c.rop3CloseLeaf('key:-16'); // in-game cancel -> back
}

/**
 * Leaf-page tab strip (SysMenu_checkTouchPoint 0x55d38..0x55dc8,
 * OptMainMenu_checkTouchPoint 0x55e68..0x55f90): acts 15000..15003 are
 * the OTHER four tabs in strip order (the leaf's own tab skipped) ->
 * GameMenu_select(tab) 0x55c68 (cursor := tab, gmUiState 5, the tab's
 * leaf OnMsgOpen(1)).
 * CharMenu_checkTouchPoint 0x33d80, KeywordMenu_checkTouchPoint 0x6c7c0
 * and TimeLine_checkTouchPoint 0x561d8 take the same four acts, each
 * gated by GameMenu_isMovableSelect 0x55ab0 before GameMenu_select.
 * @param {any} c
 * @param {any} leaf
 * @param {number} act
 * @returns {boolean}
 */
function isLeafTabAct(c, leaf, act) {
  return Boolean(notebookShell(c).menu) && !leaf.subLeaf && !leaf.detail
    && act >= 15000 && act <= 15003 && /** @type {any} */ (LEAF_SELF_TAB)[leaf.kind] !== undefined;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} act
 * @returns {string}
 */
function leafTabSelect(c, leaf, act) {
  const d = c.canvas.dataset;
  const self = /** @type {any} */ (LEAF_SELF_TAB)[leaf.kind];
  const idx = act - 15000;
  const tab = idx < self ? idx : idx + 1;
  if (self <= 2 && !isMovableSelect(tab, c.rop3SelectPopupLive())) {
    d.rop3MenuKey = `leaf:${leaf.kind}:tab-refused:${tab}`;
    return 'tab-refused';
  }
  const menu = notebookShell(c).menu;
  menu.tab = tab;
  menu.box.tab = tab;
  d.rop3MenuTab = String(tab);
  return c.rop3OpenTabLeaf(tab);
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} act
 * @param {number} page
 * @returns {string}
 */
function charCursorAct(c, leaf, act, page) {
  const d = c.canvas.dataset;
  const idx = act - 15005;
  leaf.cursor = idx;
  d.rop3LeafTitle = c.rop3ShellCatalog(rop3CatNs.getCharName, idx) ?? d.rop3LeafTitle;
  d.rop3LeafExtra = `cursor:${idx}:page:${page}`;
  d.rop3MenuKey = `leaf:char:cursor:${idx}`;
  return `cursor:${idx}`;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} act
 * @param {number} page
 * @returns {string|null}
 */
function keywordLeafAct(c, leaf, act, page) {
  if (leaf.detail) return keywordDetailAct(c, leaf, act, page);
  if (act < 15010 || act > 15030) return null;
  return keywordCursorAct(c, leaf, act);
}

/**
 * [rop3-host-r4]
 * The collection adapter's dscHandlePointer is hub-mount gated; the
 * in-game leaf's keyword detail is a standalone surface (the hub is
 * NOT mounted in-game), so fall back to its pure decoder — the same
 * act table, minus the collection the publish the hub owns.
 * @param {any} c
 * @param {any} leaf
 * @param {number} act
 * @param {number} page
 * @returns {string}
 */
function keywordDetailAct(c, leaf, act, page) {
  const d = c.canvas.dataset;
  const dsc = c.state.session.host.collection;
  const out = (dsc.status?.().mounted ? dsc.dscHandlePointer : dsc.dscTap)
    .call(dsc, 'keywordDsc', act, { inGame: true, isKeyImgShow: false, page });
  if (out?.key === -16) {
    leaf.detail = null;
    d.rop3MenuKey = 'leaf:keyword:detail-close';
    return 'detail-close';
  }
  if (out?.key === -3 || out?.key === -4) {
    const delta = out.key === -3 ? -1 : 1;
    const ids = Array.isArray(leaf.ids) ? leaf.ids : [];
    const next = Math.max(0, Math.min(ids.length - 1, (leaf.cursor ?? 0) + delta));
    leaf.cursor = next;
    const detailId = c.rop3OpenKeywordDetail(leaf, next);
    return `detail:${detailId}`;
  }
  d.rop3MenuKey = `leaf:keyword:detail:${out?.kind ?? 'none'}`;
  return 'detail';
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} act
 * @returns {string}
 */
function keywordCursorAct(c, leaf, act) {
  const d = c.canvas.dataset;
  const ids = Array.isArray(leaf.ids) ? leaf.ids : [];
  const start = Math.floor(leaf.cursor / 21) * 21;
  const idx = act - 15010 + start;
  if (idx < 0 || idx >= ids.length) {
    d.rop3MenuKey = 'leaf:keyword:tail';
    return 'none';
  }
  if (idx !== leaf.cursor) {
    leaf.cursor = idx;
    const id = ids[idx];
    const sw = c.rop3SafeSwitch(() => getSwitchKeywordRop3(notebookGame(c), id));
    const subject = sw !== null && sw >= 2 ? c.rop3ShellCatalog(rop3CatNs.getKeywordSubect, id) : null;
    if (subject !== null) d.rop3LeafTitle = subject;
    d.rop3LeafExtra = `cursor:${idx}:id:${id}:bit:${sw}:total:${ids.length}`;
    d.rop3MenuKey = `leaf:keyword:cursor:${idx}`;
    return `cursor:${idx}`;
  }
  const detailId = c.rop3OpenKeywordDetail(leaf, idx);
  return `detail:${detailId}`;
}

/**
 * SysMenu_checkTouchPoint 0x55d64..0x55e18: a NON-cursor row moves the
 * cursor (+ changeCMCursorEff(0, 0)); the cursor row sends -5.
 * @param {any} c
 * @param {any} leaf
 * @param {number} act
 * @returns {string}
 */
function sysLeafAct(c, leaf, act) {
  const d = c.canvas.dataset;
  if (act >= 15005 && act <= 15008) {
    const r = act - 15005;
    if (r !== (leaf.cursor ?? 0)) {
      leaf.cursor = r;
      leaf.cm = { action: 0, cell: 0 };
      d.rop3MenuKey = `leaf:sys:move:${r}`;
      return `sys:move:${r}`;
    }
    return c.rop3SysActivate(r);
  }
  d.rop3MenuKey = `leaf:sys:act:${act}`; // 15000..15003 GameMenu_select / 15004 key -16 (host routes)
  return `act:${act}`;
}

/* ---------------- out-of-game collection (_bInGame 0) ----------------
 * CollMain_OnMsgOpen @0x8e05c and its leaves (CharMenu / CharInfoMenu /
 * CharDscMenu / KeywordMenu / KeywordDscMenu / MissionMenu / EndingMenu /
 * EndDscMenu) run their native state machines (src/packs/rop3/presentation/render/notebook.js,
 * Unicorn-pinned by tests/rop3-parity-notebook.test.js) over the start
 * menu's paper; rop3CollectionSlice paints one frame per title slice and
 * runs CollMain_Proc (the reward / save popups). */
// The collection surfaces are owned by the sibling collection lane; this lane
// only keeps the provenance banner that the shared extraction range carried.

/* ---------------- dispatch tables ---------------- */

/** @type {Readonly<Record<string, (c: any, nb: any, common: any) => any>>} */
const NB_LEAF_PLAN_BUILDERS = Object.freeze({
  char: nbLeafPlanChar,
  charinfo: nbLeafPlanCharInfo,
  chardsc: nbLeafPlanCharDsc,
  keyword: nbLeafPlanKeyword,
  keyworddsc: nbLeafPlanKeywordDsc,
  timeline: nbLeafPlanTimeline,
});

/** @type {Readonly<Record<string, (c: any, nb: any, menu: any) => string>>} */
const NB_VIEW_TRANSITIONS = Object.freeze({
  charinfo: nbViewCharInfo,
  'charinfo-back': nbViewCharInfoBack,
  char: nbViewChar,
  chardsc: nbViewCharDsc,
  keyworddsc: nbViewKeywordDsc,
  keyword: nbViewKeyword,
});

/** @type {Readonly<Record<string, (c: any, nb: any, leaf: any, key: number, paperMoving: boolean) => string>>} */
const NB_KEY_HANDLERS = Object.freeze({
  char: nbKeyChar,
  charinfo: nbKeyCharInfo,
  chardsc: nbKeyCharDsc,
  keyword: nbKeyKeyword,
  keyworddsc: nbKeyKeywordDsc,
  timeline: nbKeyTimeline,
});

/** @type {Readonly<Record<string, (c: any, nb: any, act: number) => any>>} */
const NB_TAP_HANDLERS = Object.freeze({
  char: nbTapChar,
  charinfo: nbTapCharInfo,
  chardsc: nbTapCharDsc,
  keyword: nbTapKeyword,
  keyworddsc: nbTapKeywordDsc,
});

/** @type {Readonly<Record<string, (c: any, leaf: any, lx: number, ly: number, storedAct: number) => string>>} */
const LEAF_TAP_HANDLERS = Object.freeze({
  sys: leafTapSys,
  mission: leafTapMission,
  minimap: leafTapMinimap,
  item: leafTapItem,
  opt: leafTapOpt,
  char: leafTapNotebook,
  keyword: leafTapNotebook,
  timeline: leafTapNotebook,
});

/* ---------------- installation ---------------- */

/**
 * Install the Pack-3 notebook lane on the host context.
 * @param {any} c
 * @returns {any}
 */
export function createRop3NotebookHost(c) {
  const api = {
    /** @param {any} leaf */
    rop3MissionSync: (leaf) => rop3MissionSync(c, leaf),
    /** @param {any} key @param {any} via */
    rop3NotebookKeyNative: (key, via) => rop3NotebookKeyNative(c, key, via),
    /** @param {any} tok */
    rop3NotebookTextOf: (tok) => rop3NotebookTextOf(c, tok),
    /** @param {any} lx @param {any} ly */
    rop3DeferNbTap: (lx, ly) => rop3DeferNbTap(c, lx, ly),
    /** @param {any} elapsedMs */
    rop3NotebookSlice: (elapsedMs) => rop3NotebookSlice(c, elapsedMs),
    rop3NbKwCtx: () => rop3NbKwCtx(c),
    /** @param {any} ch */
    rop3NbNotShow: (ch) => rop3NbNotShow(c, ch),
    /** @param {any} ch */
    rop3NbCharSprite: (ch) => rop3NbCharSprite(c, ch),
    /** @param {any} id */
    rop3NbProfile: (id) => rop3NbProfile(c, id),
    /** @param {any} tok @param {any} w */
    rop3NbLineCount: (tok, w) => rop3NbLineCount(c, tok, w),
    /** @param {any} leaf */
    rop3NbLeafPlan: (leaf) => rop3NbLeafPlan(c, leaf),
    /** @param {any} leaf @param {any} view */
    rop3NbSetView: (leaf, view) => rop3NbSetView(c, leaf, view),
    /** @param {any} nb */
    rop3NbCharDsc: (nb) => rop3NbCharDsc(c, nb),
    /** @param {any} nb @param {any} prevPt */
    rop3NbKwDsc: (nb, prevPt) => rop3NbKwDsc(c, nb, prevPt),
    /** @param {any} leaf */
    rop3NbPublish: (leaf) => rop3NbPublish(c, leaf),
    /** @param {any} nowMs */
    rop3NbHoldStep: (nowMs) => rop3NbHoldStep(c, nowMs),
    rop3NbKeyRelease: () => rop3NbKeyRelease(c),
    /** @param {any} key @param {any} via */
    rop3NbKey: (key, via) => rop3NbKey(c, key, via),
    /** @param {any} lx @param {any} ly @param {any} storedAct */
    rop3NbTap: (lx, ly, storedAct) => rop3NbTap(c, lx, ly, storedAct),
    /** @param {any} code @param {any} via */
    rop3SysHelpKeyNative: (code, via) => rop3SysHelpKeyNative(c, code, via),
    /** @param {any} leaf @param {any} lx @param {any} ly */
    rop3SysSubLeafTap: (leaf, lx, ly) => rop3SysSubLeafTap(c, leaf, lx, ly),
    /** @param {any} lx @param {any} ly @param {any} storedAct */
    rop3LeafTap: (lx, ly, storedAct) => rop3LeafTap(c, lx, ly, storedAct),
  };
  Object.assign(c, api);
  return api;
}

