// @ts-check
/*
 * Pack-3 (`검은방 3` / Room of Prey 3) host lane: GameMenu shell, leaves,
 * collection-ready title tabs, System help/quit sub-sheets and the options
 * trace executor.
 *
 * Extracted additively from `src/packs/rop3/index.js` lines 785-1670. The
 * committed host state lives in `c.state` (see `host/state.js`); every
 * cross-lane owner is called dynamically on `c` so a test harness can install
 * stubs after this factory runs. `c.state.session.sessionObj` is the host
 * session seam (`rop3Session`, the banking `pauseRoP3Timers` owner),
 * `c.state.session.host` is the adapter set (`saves` / `audio`), and `c.rop3`
 * is the boot domain object (`session` = the live `RoP3GameSession`,
 * `captureGameMenuSnapshot`, `selectCmEff`) exactly like Pack 2's `c.rop2`.
 *
 * Every ARM `@0x...` provenance comment, `ORIGINAL-BUG` note and
 * `canvas.dataset.rop3*` key is preserved verbatim. There are no imports from
 * `../index.js` or from sibling lane modules.
 */

import { applyRoP3Patch } from '../domain/patches/policy.js';
import {
  incInvenCntRoP3, incTimeLCntRoP3, setMissionSwitchRoP3,
} from '../domain/saves.js';
import {
  getSwitchCharRop3, getSwitchKeywordRop3, getSwitchMissionRop3,
  rop3MiniMapIdxS8, setSwitchKeywordRop3,
} from '../domain/state.js';
import * as ROP3W from '../domain/world.js';
import {
  createGmUiMachine, createPaperMachine, gameMenuActOutcome, gameMenuTabSnap,
  isMovingPaperMot, PAPER_OPEN_MOTIONS, ROP3_GM_TABS, ROP3_GM_TD_PAGES,
  rop3HelpPageScroll, tabStripHitMap,
} from '../presentation/render/menu.js';
import {
  nbCharOpen, nbCountEnableChar, nbKeywordOpen, nbMiniMapOpenNative,
  nbMissionOpen, nbTimeLineOpen,
} from '../presentation/render/notebook.js';
import {
  createRoP3OptState, rop3OptKey, rop3OptOpenMain, ROP3_OPTION_FIRST,
} from '../presentation/render/option-menu.js';
import { rop3QmOpen } from '../presentation/render/quick-menu.js';
import { ROP3_MISSION, ROP3_SYS_ROWS } from '../presentation/render/secondary.js';
import { rope3LineCount } from '../presentation/render/text.js';
import {
  getCharName, getGoalPanel, getKeywordCategory, getKeywordSubect,
  getMissionTitle, getRoP3RoomTitleNative, getTimeLineDsc,
} from '../domain/data/catalogs.js';
import { createYesNo } from '../presentation/ui/popup.js';
import {
  countRop3OptPlayBg, ROP3_CLOSE_PAPER, ROP3_LEAF_NATIVE,
  ROP3_MENU_CLOSE_PAPER, ROP3_TAB_LEAF,
} from './state.js';

/** In-game leaf -> candidate `td/T_D_GM` touch pages (the active stu element). */
const LEAF_PAGE_BANKS = Object.freeze({
  char: Object.freeze([3, 4, 5]),
  keyword: Object.freeze([8, 9]),
  timeline: Object.freeze([0xc, 0xd]),
  opt: Object.freeze([0xe, 0xf]),
  sys: Object.freeze([0x14, 0x15]),
});

/**
 * @param {any} error
 * @returns {string}
 */
function errorText(error) {
  return String(error?.message ?? error);
}

/**
 * @param {any} c
 * @returns {any} the adapter set (`saves` / `audio` / `net`).
 */
function hostOf(c) {
  return c.state.session.host;
}

/**
 * @param {any} c
 * @returns {any} the host session seam (`pauseRoP3Timers` with boundary banking).
 */
function seamOf(c) {
  return c.state.session.sessionObj;
}

/**
 * @param {any} c
 * @returns {any} the live `RoP3GameSession` held by the boot controller.
 */
function vmSessionOf(c) {
  return c.rop3?.session ?? null;
}

/**
 * @param {any} c
 * @returns {any} the live VM game bank, or null before a session mounts.
 */
function gameOf(c) {
  return vmSessionOf(c)?.game ?? null;
}

/**
 * @param {any} c
 * @returns {any} the persistent shell record `{ menu, leaf, collection, titleLeaf, front }`.
 */
function shellOf(c) {
  return c.state.shell.shell;
}

/**
 * @param {any} c
 * @returns {any} the single persistent native `_gameMenu` frame record.
 */
function gameMenuOf(c) {
  return c.state.shell.gameMenu;
}

/**
 * @param {any} c
 * @returns {any} the saves adapter, or null in a minimal harness.
 */
function savesOf(c) {
  return hostOf(c)?.saves ?? null;
}

/**
 * @param {any} c
 * @returns {any} the decoded `td/` touch-layout banks, or null before load.
 */
function layoutsOf(c) {
  return c.state.art.touchLayouts;
}

/**
 * @param {any} c
 * @returns {any} the decoded shell text banks, or null before load.
 */
function contentOf(c) {
  return c.state.art.content;
}

/**
 * @param {any} c
 * @returns {any} the decoded `d/DI_*` catalogs, or null before load.
 */
function catalogsOf(c) {
  return c.state.art.catalogs;
}

/**
 * @param {any} c
 * @returns {any} the served item/recipe/disassembly tables, or null.
 */
function itemDataOf(c) {
  return c.state.art.itemData;
}

/**
 * @param {any} c
 * @param {any} error
 * @returns {void}
 */
function reportHostError(c, error) {
  c.canvas.dataset.rop3HostError = errorText(error);
}

/**
 * @param {any} d
 * @param {any} error
 * @returns {void}
 */
function reportMenuError(d, error) {
  d.rop3MenuError = errorText(error);
}

/**
 * @param {any} c
 * @param {string} bank
 * @param {number|string} id
 * @returns {string|null} the non-empty shell string, else null.
 */
function shellTextOf(c, bank, id) {
  const value = contentOf(c)?.textBanks?.[bank]?.entries?.[id];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/**
 * @param {any} c
 * @param {(catalogs: any, id: any) => any} fn
 * @param {any} id
 * @returns {string|null} the non-empty catalog string, else null.
 */
function shellCatalogOf(c, fn, id) {
  try {
    const catalogs = catalogsOf(c);
    if (!catalogs) return null;
    const value = fn(catalogs, id);
    return typeof value === 'string' && value.length > 0 ? value : null;
  } catch { /* expected: malformed catalog row keeps the shell label empty */ return null; }
}

/**
 * @param {any} c
 * @param {() => any} read
 * @returns {number|null} the live integer switch, else null.
 */
function safeSwitchOf(c, read) {
  try {
    const value = read();
    return Number.isInteger(value) ? value : null;
  } catch { /* expected: switch bank absent in a minimal harness */ return null; }
}

/**
 * Bank act under a logical point (the title adapter's page-4 scan shape).
 * @param {any} c
 * @param {string} bankName
 * @param {number} pageIdx
 * @param {number} lx
 * @param {number} ly
 * @returns {number} the hit act, or -1 on a miss.
 */
function bankActOf(c, bankName, pageIdx, lx, ly) {
  const page = layoutsOf(c)?.[bankName]?.pages?.[pageIdx] ?? null;
  if (!page || !Array.isArray(page.zones)) return -1;
  const ox = page.originX ?? 0;
  const oy = page.originY ?? 0;
  for (const zone of page.zones) {
    if (lx - ox >= zone.x1 && lx - ox < zone.x2 && ly - oy >= zone.y1 && ly - oy < zone.y2) return zone.act;
  }
  return -1;
}

/**
 * First bank hit over several candidate pages (leaf page variants).
 * `bank` is the td/ record the ACTIVE stu element loaded: in-game leaves
 * live on td/T_D_GM, while a System sheet opened from the title keeps the
 * MainMenu_loadRes 0x71280-0x71298 td/T_D_MM bank (S15-05).
 * @param {any} c
 * @param {string} kind
 * @param {number} lx
 * @param {number} ly
 * @param {string} [bank]
 * @returns {{ act: number, page: number }}
 */
function leafBankActOf(c, kind, lx, ly, bank) {
  const pages = /** @type {any} */ (LEAF_PAGE_BANKS)[kind] ?? [];
  const startBank = bank ?? (c.state.session.gameStarted === true ? 'td/T_D_GM' : 'td/T_D_MM');
  // ORIGINAL-BUG P3-S07-R2-13: Title-side TimeLine, System and Quit retain td/T_D_MM loaded by MainMenu_loadRes; out-of-game openers do not rebind the bank to td/T_D_GM
  const remap = startBank === 'td/T_D_MM' && (kind === 'timeline' || kind === 'sys')
    && applyRoP3Patch(c.patchPolicy ?? null, 'ROP3-B08', 'rop3LeafBankAct', { kind });
  const effectiveBank = remap ? 'td/T_D_GM' : startBank;
  for (const page of pages) {
    const act = c.rop3BankAct(effectiveBank, page, lx, ly);
    if (act !== -1) return { act, page };
  }
  return { act: -1, page: -1 };
}

/**
 * @param {any} c
 * @returns {number} the number of live mission switch bits set to 1.
 */
function countMissionSwitchesOf(c) {
  const g = gameOf(c);
  let count = 0;
  for (let id = 0; id < ROP3_MISSION.total; id += 1) {
    if (c.rop3SafeSwitch(() => getSwitchMissionRop3(g, id)) === 1) count += 1;
  }
  return count;
}

/**
 * @param {any} c
 * @returns {number} the first non-negative timeline cursor id, else 0.
 */
function timelineCursorDscOf(c) {
  const bank = gameOf(c)?.timeline;
  if (!Array.isArray(bank)) return 0;
  for (const value of bank) {
    if (Number.isInteger(value) && value >= 0) return value;
  }
  return 0;
}

/**
 * KeywordMenu_init 0x6c564 list build: tab ids ascending out-of-game
 * (getCountAllKeywordType 0x4f4ec); in-game the three accumulating
 * state-tier passes 1,2,3 ids ascending (getCountEnableKeywordType
 * 0x4f634). Category reads getKeywordCategory (d/DI_06 col2), switches
 * read the live 2-bit bank. Missing catalogs => [] (empty Text(1,0x17)).
 * @param {any} c
 * @param {number} category
 * @returns {number[]}
 */
function keywordTabIdsOf(c, category) {
  const catalogs = catalogsOf(c);
  if (!catalogs) return [];
  const out = [];
  for (let id = 0; id < 210; id += 1) {
    try {
      if (getKeywordCategory(catalogs, id) === category) out.push(id);
    } catch { /* expected: keyword rows end at the first missing catalog index */ break; }
  }
  return out;
}

/**
 * @param {any} c
 * @param {number} category
 * @param {boolean} inGame
 * @returns {number[]} tab ids in the native tier order (out-of-game: plain order).
 */
function buildKeywordIdsOf(c, category, inGame) {
  const tabIds = c.rop3KeywordTabIds(category);
  if (!inGame) return tabIds;
  const g = gameOf(c);
  const out = [];
  for (const tier of [1, 2, 3]) {
    for (const id of tabIds) {
      if ((c.rop3SafeSwitch(() => getSwitchKeywordRop3(g, id)) ?? 0) === tier) out.push(id);
    }
  }
  return out;
}

/**
 * KeywordDscMenu confirm landing: no voice in the 320 B path; a state-2
 * note marks READ (=3) on open (selectKeyword 0x6ae68). Returns the id.
 * @param {any} c
 * @param {any} leaf
 * @param {number} idx
 * @returns {number} the opened keyword id.
 */
function openKeywordDetailOf(c, leaf, idx) {
  const g = gameOf(c);
  const id = leaf.ids[idx];
  const sw = c.rop3SafeSwitch(() => getSwitchKeywordRop3(g, id));
  if (sw === 2) {
    try { setSwitchKeywordRop3(g, id, 3); } catch { /* expected: read-mark best-effort */ }
  }
  leaf.detail = { id, idx };
  const d = c.canvas.dataset;
  d.rop3LeafTitle = c.rop3ShellCatalog(getKeywordSubect, id) ?? d.rop3LeafTitle;
  d.rop3LeafExtra = `detail:${id}:read:${sw === 2 ? 3 : sw}`;
  d.rop3MenuKey = `leaf:keyword:detail:${id}`;
  return id;
}

/**
 * Step a paper machine to its settle target and return the trail. The
 * per-cell maxFrame needs the SPR_GM_P record (not in the host bundle),
 * so cells advance one per step; the SETTLE CHAIN is the real
 * PAPER_CHAIN table under test (e.g. 0xf->0x11, 0->6).
 * @param {any} paper
 * @param {number} mot
 * @returns {number[]} the motion/event trail.
 */
function settlePaperOf(paper, mot) {
  paper.changePaperState(mot);
  const trail = [mot];
  for (let i = 0; i < 4 && paper.isMoving(); i += 1) {
    const result = paper.drawPaper(1, () => 0);
    for (const event of result.events) trail.push(event);
    if (result.hidden) break;
  }
  return trail;
}

/**
 * @param {any} c
 * @returns {boolean} true while the parked select a GameMenu was opened over is live.
 */
function selectPopupLiveOf(c) {
  try {
    return vmSessionOf(c)?.wait === 'select';
  } catch { /* expected: no VM session in a minimal harness */ return false; }
}

/**
 * GameMenu_OnMsgOpen 0x59188-0x5919c / MissionMenu_OnMsgOpen
 * 0x87a94-0x87acc / TimeLine_OnMsgOpen 0x54fb8/0x54ff0-0x54ff8:
 * every owner-entry pause picks up the running chapter/R/playtime clocks
 * at the ACTUAL call instant (TimerPause(1)/RTimerPause(1)/
 * PlaytimePause(1) each sample MC_knlCurrentTime inside the pause). The
 * shared seam banks the pump's pending slice plus the input-to-boundary
 * tail once, then freezes the clocks.
 * @param {any} c
 * @returns {any} the seam result, or null when pre-game / unavailable.
 */
function pauseOwnerClocksOf(c) {
  if (c.state.session.gameStarted === false) return null;
  try {
    return seamOf(c)?.pauseRoP3Timers?.(true) ?? null;
  } catch { /* expected: session pause seam optional in minimal harnesses */ return null; }
}

/**
 * @param {any} c
 * @returns {void}
 */
function pauseSessionTimers(c) {
  try {
    seamOf(c)?.pauseRoP3Timers?.(true);
  } catch { /* expected: session pause seam optional in minimal harnesses */ }
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {void}
 */
function playMenuAudio(c, event) {
  try {
    hostOf(c)?.audio?.handle?.(event);
  } catch { /* expected: strict option audio reducer may reject a cue */ }
}

/**
 * [S07-R2-12] Defer a manual save notice whenever the System owner
 * relinquishes the screen.
 * @param {any} c
 * @returns {void}
 */
function deferQuickSaveNotice(c) {
  const popup = savesOf(c)?.quickSavePopup;
  if (popup) popup.deferred = true;
}

/**
 * [rop3-parity-select] EventMgr_KeyPressed 0x49818: the -16 arm over a
 * live select (+0x1c == 0) runs STimerPause(1) before GameMenu_OnMsgOpen.
 * S10-02 / S18-04: bank the running STimer to the actual menu-open
 * timestamp before pausing, including an outstanding first-key start.
 * @param {any} c
 * @returns {void}
 */
function pauseSelectOnMenuOpen(c) {
  try {
    if (vmSessionOf(c)?.wait === 'select') vmSessionOf(c)?.pauseSelectTimer?.(c.rop3WallNow());
  } catch { /* expected: no parked select / optional STimer seam */ }
}

/**
 * @param {any} c
 * @returns {any} the MenuFrame tab box shared by the UI machine.
 */
function createMenuTabBox(c) {
  return {
    /** @returns {number} the persistent _gameMenu cursor tab. */
    get tab() { return gameMenuOf(c).cur; },
    /** @param {number} value */
    set tab(value) { gameMenuOf(c).cur = value; },
  };
}

/**
 * @param {any} c
 * @param {any} box
 * @param {any} ui
 * @param {any} paper
 * @returns {any} the GameMenu_OnMsgOpen shell record.
 */
function createOpenMenuShell(c, box, ui, paper) {
  return {
    /** @returns {number} the persistent _gameMenu cursor tab. */
    get tab() { return gameMenuOf(c).cur; },
    /** @param {number} value */
    set tab(value) { gameMenuOf(c).cur = value; gameMenuOf(c).count = 5; },
    box, ui, paper, snapshot: null, uiFrom: 1, firstPaint: true,
  };
}

/**
 * @param {any} c
 * @param {any} box
 * @param {any} ui
 * @param {any} paper
 * @param {boolean} outOfGame
 * @returns {any} the DetailMenu_Close reopened strip shell record.
 */
function createDetailMenuShell(c, box, ui, paper, outOfGame) {
  return {
    /** @returns {number} the persistent _gameMenu cursor tab. */
    get tab() { return gameMenuOf(c).cur; },
    /** @param {number} value */
    set tab(value) { gameMenuOf(c).cur = value; if (c.state.session.gameStarted) gameMenuOf(c).count = 5; },
    box, ui, paper, snapshot: null, uiFrom: 3, outOfGame,
  };
}

/**
 * The capture draw consumes the real unconsumed wall time since the last
 * pump (0 when the pump just consumed it). The frame lane publishes that
 * remainder on `c.state.frame`; a missing record reads as 0.
 * The capture is a REAL draw at this input instant: ParticleOnIdle
 * 0x85f40 samples MC_knlCurrentTime, so its clock step is the actual
 * unconsumed wall time since the last draw — never a frame-period substitute.
 * @param {any} c
 * @returns {number}
 */
function readRoomWallPendingMs(c) {
  const pending = c.state.frame.roomWallPendingMs;
  return typeof pending === 'number' && Number.isFinite(pending) ? Math.floor(pending) : 0;
}

/**
 * GameMenu_OnMsgOpen 0x59108: Map_drawMap(0) (0x59160) then
 * DM_BoxBlurLCD(canvas, 2) (0x59174) — the snapshot every in-game menu
 * frame restores (MC_grpCopyFrameBuffer 0x55b38).
 * @param {any} c
 * @param {number} elapsedMs
 * @returns {any} the boot capture promise / ImageData.
 */
function captureMenuSnapshot(c, elapsedMs) {
  if (typeof c.rop3?.captureGameMenuSnapshot !== 'function') {
    throw new Error('rop3 menus shell: boot.captureGameMenuSnapshot is not installed');
  }
  return c.rop3.captureGameMenuSnapshot({ elapsedMs });
}

/**
 * @param {any} c
 * @param {any} latch
 * @param {boolean} ownsLatch
 * @returns {void}
 */
function finishMenuOpen(c, latch, ownsLatch) {
  try {
    c.rop3PauseOwnerClocks();
  } finally {
    latch._hostMenuOpenPending = false;
    if (ownsLatch) latch._hostFrameInFlight = false;
  }
}

/**
 * @param {any} c
 * @param {any} menuRef
 * @param {any} snapshot
 * @returns {void}
 */
function applyMenuSnapshot(c, menuRef, snapshot) {
  menuRef.snapshot = snapshot;
  if (c.state.shell.shell.menu === menuRef && menuRef.firstPaint) c.rop3GameMenuSlice();
}

/**
 * GameMenu_OnMsgOpen 0x59108 host tail: the ONLY changeGmUiState(1) call
 * site, paper starts hidden, then the 6-frame open animation to state 3.
 * @param {any} c
 * @returns {any} the native open outcome.
 */
function prepareGameMenuOpen(c) {
  const strip = tabStripHitMap(layoutsOf(c)?.['td/T_D_GM'] ?? null);
  if (strip.length !== 5 || ROP3_GM_TABS.length !== 5) {
    throw new Error(`rop3 menu: T_D_GM page 0 is not the 5-tab strip (${strip.length} zones)`);
  }
  const gm = gameMenuOf(c);
  gm.cur = 0; gm.count = 5; // MenuFrame_setMenu(&_gameMenu, 5, 1, 0, 0) @0x5914c
  const box = createMenuTabBox(c);
  // 메뉴 속도 (_iOptionSel[8], the Speed page row 2) routes both machines' fast path.
  /** @type {any} */
  const ui = createGmUiMachine(/** @type {any} */ ({
    tab: () => box.tab,
    skipAnim: () => c.rop3OptionCells()[8] === 1, // GameMenu_changeGmUiSprMot @0x55388: the select-popup strip art (+0x11 / +0x0f)
    selectPopup: () => c.rop3SelectPopupLive(),
  }));
  /** @type {any} */
  const paper = createPaperMachine(/** @type {any} */ ({ skipAnim: () => c.rop3OptionCells()[8] === 1 }));
  ui.changeGmUiState(1);
  paper.changePaperState(-1);
  // The 6-frame open animation runs one native frame per 50 ms slice
  // (rop3GameMenuSlice); the frame backdrop is Map_drawMap(0) blurred
  // by DM_BoxBlurLCD(2) (@0x59160/@0x59174), captured once here.
  shellOf(c).menu = createOpenMenuShell(c, box, ui, paper);
  return { menuRef: shellOf(c).menu, ui, menuPend: readRoomWallPendingMs(c) };
}

/**
 * GameMenu_OnMsgOpen 0x59160/0x59174 runs the capture draw + blur
 * INSIDE the key event, and only then TimerPause 0x5918c, RTimerPause
 * 0x59194 and PlaytimePause 0x5919c each sample the clock. The
 * port's capture is asynchronous, so the single-threaded native order
 * is kept by holding the frame latch (the same one timerCB's whole
 * frame uses) until the capture finished and the pauses ran: no pump
 * slice may consume the interval in between.
 * @param {any} c
 * @param {any} menuRef
 * @param {number} menuPend
 * @param {any} d
 * @returns {void}
 */
function scheduleMenuCapture(c, menuRef, menuPend, d) {
  const openLatch = vmSessionOf(c);
  if (!openLatch) throw new Error('rop3 menus shell: VM session is not installed');
  const ownsLatch = openLatch._hostFrameInFlight !== true;
  if (ownsLatch) openLatch._hostFrameInFlight = true;
  // The latch is only owned by this call when no timerCB frame was
  // already running; this flag keeps a frame that finishes in between
  // from admitting its successor until the capture and the three
  // native pauses have run.
  openLatch._hostMenuOpenPending = true;
  /** @returns {void} */
  const finish = () => finishMenuOpen(c, openLatch, ownsLatch);
  let capture;
  try {
    capture = captureMenuSnapshot(c, menuPend);
  } catch (error) {
    openLatch._hostMenuOpenPending = false;
    if (ownsLatch) openLatch._hostFrameInFlight = false;
    throw error;
  }
  Promise.resolve(capture)
    .then((snap) => applyMenuSnapshot(c, menuRef, snap))
    .catch((error) => reportMenuError(d, error))
    .finally(finish);
}

/**
 * @param {any} c
 * @returns {any} `'open'` / `'open-failed'`.
 */
function openGameMenuOf(c) {
  const d = c.canvas.dataset;
  pauseSelectOnMenuOpen(c);
  try {
    const opening = prepareGameMenuOpen(c);
    scheduleMenuCapture(c, opening.menuRef, opening.menuPend, d);
    // GameMenu_OnMsgOpen @0x59188-@0x5919c: after the capture draw,
    // TimerPause(1)/RTimerPause(1)/PlaytimePause(1) bank through the
    // actual owner-entry instant and freeze the clocks (finish).
    d.rop3Menu = 'open';
    d.rop3MenuTab = '0';
    d.rop3MenuUi = `1->${opening.ui.gmUiState}:anim`;
    d.rop3MenuPaper = '-1:hidden';
    return 'open';
  } catch (error) {
    // expected: a failed capture draw / strip validation reports open-failed
    reportMenuError(d, error);
    return 'open-failed';
  }
}

/**
 * [rop3-host-r4]
 * GameMenu_KeyPressed -16 0x565a8: changeGmUiState(2) — the 5-frame
 * close (wash 40-5*frm, strip close motion) runs in rop3GameMenuSlice and
 * its 'closed' event (changeGmUiFrm 0x56894 -> GameMenu_Close) finishes
 * the close. Without a painted frame (no snapshot yet) it closes at once.
 * @param {any} c
 * @param {string} via
 * @returns {string} the close outcome.
 */
function fadeCloseGameMenuOf(c, via) {
  const menu = shellOf(c).menu;
  if (!menu) return 'none';
  // GameMenu_KeyPressed -16 @0x56508: state 2 refuses the close.
  if (menu.ui.gmUiState === 2) return 'refuse:state2';
  if (menu.closing) return 'closing';
  if (!menu.snapshot && !menu.outOfGame) return c.rop3CloseGameMenu(via);
  menu.closing = via;
  menu.uiFrom = 2;
  menu.ui.changeGmUiState(2);
  const d = c.canvas.dataset;
  d.rop3Menu = 'closing';
  d.rop3MenuUi = '2->2:anim';
  d.rop3MenuKey = via;
  return 'closing';
}

/**
 * @param {any} c
 * @returns {void}
 */
function repaintRoomAfterClose(c) {
  void c.rop3RenderRoomWithBand({ advance: false }).catch((/** @param {any} error */ (error) => reportHostError(c, error)));
}

/**
 * GameMenu_Close 0x56724 host owner.
 * @param {any} c
 * @param {string} via
 * @returns {string} `'closed'`.
 */
function closeGameMenuOf(c, via) {
  const shell = shellOf(c);
  const d = c.canvas.dataset;
  deferQuickSaveNotice(c);
  // [P3-S10-08] GameMenu_Close @0x56724 splits on EventMgr_isSelectPopup
  // @0x41a30 ([em+0x18] == 4 and the select timer byte [em+0x1a] == -1 or
  // > 0): a parked select takes @0x56748 -> EventMgr_OnMsgEvent @0x41f54,
  // NEVER GameFrame_SetElementFunc, and that path's @0x41fd8-@0x41fe0
  // resets the check sprite: MenuFrame_changeCMCursorEff(0, 9) @0x77258
  // (motion 9, cell 0). The select surface keeps its motion-8 cell from
  // an UP/DOWN otherwise (boot drawSelectCMEff only resets on a new id).
  // S12-08 / S18-V01: GameMenu_Close @0x56724-@0x56748 splits on
  // EventMgr_isSelectPopup @0x41a30: a live select popup branches directly
  // to EventMgr_OnMsgEvent @0x41f54 without calling
  // GameFrame_SetElementFunc @0x503a8, preserving the 20 fps / 50 ms
  // cadence and skipping situ/item-event rearm.
  if (c.rop3SelectPopupLive()) c.rop3?.selectCmEff?.(9);
  else c.rop3GameFrameSetElement(); // GameMenu_Close -> GameFrame_SetElementFunc @0x503a8
  const wasOpt = shell.leaf?.kind === 'opt' && shell.leaf.st?.page === 'snd';
  const hadMenu = !!shell.menu;
  shell.menu = null;
  if (hadMenu && c.state.session.gameStarted) repaintRoomAfterClose(c);
  shell.leaf = null;
  if (wasOpt) playMenuAudio(c, { type: 'menu', menu: 'options', phase: 'close' });
  // A completed manual-save notice belongs to the SysMenu element; once
  // the GameMenu closes there is no native owner left to draw or key it.
  // (A still-pending write keeps its popup so reopening SysMenu resumes.)
  try {
    const status = savesOf(c)?.status?.();
    if (status && status.quickSaveState === 0 && status.saveStep === 1) savesOf(c)?.dismiss?.();
  } catch { /* expected: the saves adapter is optional in minimal harnesses */ }
  d.rop3Menu = 'closed';
  d.rop3Leaf = 'closed';
  d.rop3MenuKey = via;
  return 'closed';
}

/**
 * DetailMenu_Close 0x59224 for the in-game System main sheet. Settled
 * motions 6/0xd/0x11 run GameMenu_OnMsgOpen(tab, 0) and changeGmUiState(3)
 * (0x59258..0x59270); every arm then GameMenu_closePaperMot 0x521f8
 * (0xd -> 0xc, 0xe -> 0xb, 6 -> 5, 7 -> 4, 8 -> 3).
 * @param {any} c
 * @param {string} via
 * @returns {string}
 */
function closeSysSheetOf(c, via) {
  return c.rop3CloseLeaf(via);
}

/**
 * @param {any} c
 * @param {string} via
 * @returns {string} `'closed-leaf'`.
 */
function closeLeafOf(c, via) {
  const shell = shellOf(c);
  const d = c.canvas.dataset;
  deferQuickSaveNotice(c);
  const wasOpt = shell.leaf?.kind === 'opt' && shell.leaf.st?.page === 'snd';
  const menu = shell.menu;
  if (menu) {
    // DetailMenu_Close @0x59224: a settled in-menu sheet (paper 6/13/17)
    // re-runs GameMenu_OnMsgOpen(curTab,0) @0x59258-68, sets UI3
    // @0x5926c-70, then closes the paper through GameMenu_closePaperMot.
    // The native machine has no persistent "closing" flag; a selection
    // that interrupted UI2 must not keep the menu stuck closed.
    menu.closing = null;
    const pm = menu.paper?.paperMot;
    if (pm === 6 || pm === 13 || pm === 17) {
      menu.ui.changeGmUiState(3);
      menu.uiFrom = 3;
      d.rop3MenuUi = `3->${menu.ui.gmUiState}:leaf-close`;
    }
    const closeMot = /** @type {any} */ (ROP3_MENU_CLOSE_PAPER)[pm];
    if (closeMot !== undefined) {
      menu.paper.changePaperState(closeMot);
      d.rop3MenuPaper = `${closeMot}:closing`;
    }
  }
  // MissionMenu / MiniMap close through GameFrame_SetElementFunc @0x503a8,
  // whose Cursor_setShow(1) @0x503c4 shows the world cursor again.
  const toRoom = !!(shell.leaf?.nb && !shell.menu && c.state.session.gameStarted);
  if (toRoom) {
    try { ROP3W.cursorSetShow(vmSessionOf(c)?.world3, 1); } catch { /* expected: no world loaded */ }
    // [P3-C23] MiniMap_KeyPressed @0x86d20-@0x86d28 / MissionMenu_KeyPressed
    // @0x87154 tail into SetElementFunc (situation re-arm @0x50488; the frame
    // rate and item-event halves are no-ops here).
    c.rop3GameFrameSetElement();
  }
  // [P3-C43] every QuickMenu exit ends in GameFrame_SetElementFunc @0x503a8 -> Cursor_setShow(1)
  // @0x503c0-@0x503c4 (QuickMenu_Close @0x87ee4, PassKey @0x8938c, InvenKey @0x899dc,
  // KeyPressed @0x89b60, Item_setUseItemMode @0x69cd0): the bag never leaves the cursor hidden.
  if (shell.leaf?.kind === 'item') {
    shell.leaf.touchCoords = null;
    shell.leaf.touchAct = -1;
    try { ROP3W.cursorSetShow(vmSessionOf(c)?.world3, 1); } catch { /* expected: no world loaded */ }
  }
  c.state.qm.pendingTap = null;
  c.state.nb.pendingTap = null;
  shell.leaf = null;
  c.state.shell.shellPendingTap = null;
  if (wasOpt) playMenuAudio(c, { type: 'menu', menu: 'options', phase: 'close' });
  d.rop3Leaf = 'closed';
  d.rop3MenuKey = via;
  // [P3-C23] the close runs in the leaf's Process phase; MainFrame_Render
  // @0x6e654 then renders the NEW element (GameFrame_Render) the same frame.
  if (toRoom) repaintRoomAfterClose(c);
  return 'closed-leaf';
}

/**
 * QuickMenu_OnMsgOpen 0x89de0..0x89df4 returns before ANY mutation
 * when the live cursor is hidden or type 2, including the open counter.
 * @param {any} c
 * @returns {boolean}
 */
function isItemLeafGated(c) {
  const cur = vmSessionOf(c)?.world3?.cur;
  return !cur?.[ROP3W.CUR.SHOW] || cur[ROP3W.CUR.TYPE] === 2;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @returns {{ title: string|null, extra: string }}
 */
function openMissionLeaf(c, leaf) {
  pauseSessionTimers(c);
  leaf.firstPaint = true;
  const g = gameOf(c);
  const title = c.rop3ShellCatalog(getMissionTitle, 0);
  const extra = `cursor:0:bit:${c.rop3SafeSwitch(() => getSwitchMissionRop3(g, 0))}:open:${c.rop3CountMissionSwitches()}/${ROP3_MISSION.total}`;
  // MissionMenu_OnMsgOpen(1) @0x87998 (in game): Init (setMenu(3,5,20) +
  // setPage(15)), _iOpenMission, CMEff (0,0xf)/(1,0x11), paper 0xf.
  leaf.nb = nbMissionOpen({
    /** @param {any} i */
    getSwitch: (i) => c.rop3SafeSwitch(() => getSwitchMissionRop3(g, i)) ?? 0,
    inGame: true,
  });
  leaf.paper = createPaperMachine(/** @type {any} */ ({ skipAnim: () => c.rop3OptionCells()[8] === 1 }));
  leaf.paper.changePaperState(leaf.nb.paperOpen);
  try { ROP3W.cursorSetShow(vmSessionOf(c)?.world3, 0); } catch { /* expected: no world loaded */ } // Cursor_setShow(0) @0x87ac4
  return { title, extra };
}

/**
 * @param {any} c
 * @param {number} goalIdx
 * @returns {string|null} the goal panel label, dashes marker or null.
 */
function readMiniMapGoalLabel(c, goalIdx) {
  try {
    const catalogs = catalogsOf(c);
    const panel = catalogs ? getGoalPanel(catalogs, goalIdx) : null;
    if (!panel) return null;
    return panel.placeholder ? `dashes:${/** @type {any} */ (panel.dashes).length}` : String(panel.title);
  } catch { /* expected: goal panel row absent from the catalog */ return null; }
}

/**
 * @param {any} c
 * @param {any} leaf
 * @returns {{ title: string|null, extra: string }}
 */
function openMiniMapLeaf(c, leaf) {
  pauseSessionTimers(c);
  leaf.firstPaint = true;
  const g = gameOf(c);
  // [P3-C31] MiniMap_OnMsgOpen(1) @0x86e04 reads the SIGNED room index
  // (`ldrsb [_iMiniMapIdx]` @0x86e94), never the minigame slot.
  const idx = rop3MiniMapIdxS8(g);
  const goalIdx = Number.isInteger(g.goalIdx) ? g.goalIdx : -1;
  // Shown/popup, the stale-unless-shown floor/mot twin, MiniMap_loadRes
  // (resLoaded) and the _switchMiniMap visit stamp (idx <= 0x2a,
  // @0x86f4c..@0x86f78: a first visit sets the bit; all of 0..42 but 35 ->
  // setMissionSwitch(15, 1)); paper 0xf on both arms (@0x86e1c).
  const open = nbMiniMapOpenNative({
    on: g.isMiniMapOn === 1, idx, mn: c.state.session.mnMap,
    visit: Array.isArray(g.miniMapBytes) ? g.miniMapBytes : null,
  });
  if (open.award15) { try { setMissionSwitchRoP3(g, 15, 1); } catch { /* expected: mission switch bank absent */ } }
  const title = c.rop3ShellCatalog(getRoP3RoomTitleNative, idx); // drawMinimap @0x869c0: ItemData_getRoomTitle(s8 idx)
  const goal = readMiniMapGoalLabel(c, goalIdx);
  const extra = `miniIdx:${idx}:floor:${open.floor}:mot:${open.mot}:goal:${goal ?? 'none'}`;
  leaf.nb = { ...open, goal: goalIdx };
  leaf.paper = createPaperMachine(/** @type {any} */ ({ skipAnim: () => c.rop3OptionCells()[8] === 1 }));
  leaf.paper.changePaperState(open.paperOpen);
  try { ROP3W.cursorSetShow(vmSessionOf(c)?.world3, 0); } catch { /* expected: no world loaded */ } // Cursor_setShow(0) @0x86e78
  return { title, extra };
}

/**
 * @param {any} c
 * @param {any} leaf
 * @returns {{ title: string|null, extra: null }}
 */
function openCharLeaf(c, leaf) {
  const g = gameOf(c);
  const title = c.rop3ShellCatalog(getCharName, 0);
  // CharMenu_OnMsgOpen(1) @0x34064: init(1) over the live switch bank.
  const { ids } = nbCountEnableChar(1, /** @type {any} */ ({
    inGame: true,
    /** @param {any} i */
    getSwitchChar: (i) => c.rop3SafeSwitch(() => getSwitchCharRop3(g, i)) ?? 0,
  }));
  const char = nbCharOpen({ ids, inGame: true });
  // CharMenu_OnMsgOpen(1) @0x34148: stuSetPage(3) + attach 4/5 from the cursor.
  leaf.nb = { view: 'char', char, charTouchPage: char.mm.cur >= char.mm.perPage ? 5 : 4 };
  return { title, extra: null };
}

/**
 * @param {any} c
 * @param {any} leaf
 * @returns {{ title: string|null, extra: string }}
 */
function openKeywordLeaf(c, leaf) {
  const g = gameOf(c);
  // KeywordMenu_OnMsgOpen(1) @0x6c94c: runtime-built _enAbledKeywordIdx
  // @0xb2d84 (in-game: enabled-only tiers; out-of-game leaves never open
  // here — the collection view owns that list). setMenu(3,7)+setPage(21).
  leaf.category = 0;
  leaf.ids = c.rop3BuildKeywordIds(0, true);
  leaf.cursor = 0;
  const firstId = leaf.ids[0];
  const firstSw = firstId !== undefined ? c.rop3SafeSwitch(() => getSwitchKeywordRop3(g, firstId)) : null;
  const title = firstSw !== null && firstSw >= 2 && firstId !== undefined
    ? c.rop3ShellCatalog(getKeywordSubect, firstId)
    : null;
  const extra = `cursor:0:total:${leaf.ids.length}:bit:${firstSw}`;
  leaf.nb = {
    view: 'keyword',
    kw: nbKeywordOpen({ inGame: true, ...c.rop3NbKwCtx() }),
    imgShown: false,
    kwTouchPages: [8, 9],
  };
  return { title, extra };
}

/**
 * @param {any} c
 * @param {any} g
 * @returns {void}
 */
function maybePauseTitleTimeline(c, g) {
  const clock = c.state.frame.playClock;
  if (!g || c.state.session.gameStarted !== false) return;
  if (typeof clock !== 'object' || clock === null || clock.paused !== 0) return;
  c.rop3PauseForTitleTimeline(g);
}

/**
 * @param {any} c
 * @param {any} leaf
 * @returns {{ title: string|null, extra: string }}
 */
function openTimelineLeaf(c, leaf) {
  const g = gameOf(c);
  if (g) incTimeLCntRoP3(g); // TimeLine_OnMsgOpen @0x54f08, before Init
  const dscId = c.rop3TimelineCursorDsc();
  const title = c.rop3ShellCatalog(getTimeLineDsc, dscId);
  const extra = `dsc:${dscId}`;
  // TimeLine_OnMsgOpen(0, 1) @0x54ef4 (menu): Init over _iTimeChar/TimeCurIdx.
  leaf.nb = {
    view: 'timeline',
    tl: nbTimeLineOpen({ quick: false, charCurIdx: g?.timeCharCurIdx | 0, timeCurIdx: g?.timeTimeCurIdx | 0 }),
  };
  leaf.paper = createPaperMachine(/** @type {any} */ ({
    inGame: () => c.state.session.gameStarted,
    skipAnim: () => c.rop3OptionCells()[8] === 1,
  }));
  leaf.paper.changePaperState(9); // TimeLine_OnMsgOpen @0x54fac: GameMenu_changePaperState(9)
  maybePauseTitleTimeline(c, g);
  return { title, extra };
}

/**
 * @param {any} c
 * @param {any} leaf
 * @returns {{ title: string|null, extra: string }}
 */
function openSysLeaf(c, leaf) {
  const title = c.rop3ShellText('t/T_GM', 0);
  const extra = `rows:${ROP3_SYS_ROWS.length}`;
  // SysMenu_OnMsgOpen @0x555e8-@0x555f4 zeroes _iQuickSaveState and
  // _iSaveStep on EVERY entry: a notice parked by the CLR bypass is
  // cancelled, never resumed.
  try { savesOf(c)?.sysMenuOpen?.(); } catch { /* expected: adapter without saves */ }
  leaf.paper = createPaperMachine(/** @type {any} */ ({
    inGame: () => c.state.session.gameStarted,
    skipAnim: () => c.rop3OptionCells()[8] === 1,
  }));
  leaf.paper.changePaperState(9); // SysMenu_OnMsgOpen @0x55698
  leaf.cursor = 0;
  leaf.cm = { action: 1, cell: 0 };
  return { title, extra };
}

/**
 * T_D_GM pages the sub-pages set (stuSetPage: OptSndMenu 0x53bd4 0x11 —
 * the on/off page —, OptGrpMenu 0x52fe8 0x12, OptSpdMenu 0x52eb0 0x13).
 * Canonical constant: `ROP3_OPT_TD_PAGE` in `./state.js`.
 * @param {any} c
 * @param {any} leaf
 * @returns {{ title: string|null, extra: string }}
 */
function openOptLeaf(c, leaf) {
  // OptMainMenu_OnMsgOpen(1) @0x557a8: setMenu(4) + synch + CMEff (0,1)
  // and (1, 2*sel[9]+0xf). The BGM release belongs to the Sound page
  // (OptSndMenu_OnMsgOpen @0x53ab8), not this navigation page.
  const st = Object.assign(
    createRoP3OptState({ sel: c.rop3OptionCells(), inGame: true }),
    { policy: c.patchPolicy ?? null },
  );
  st.sel = c.rop3OptionCells();
  rop3OptOpenMain(st, true); // paper 9 + gmUiState 5 ride rop3OpenTabLeaf
  leaf.st = st;
  return { title: c.rop3ShellText('t/T_GM', 0), extra: 'rows:4' };
}

/**
 * Consume one QuickMenu_OnMsgOpen trace call.
 * @param {any} c
 * @param {string} name
 * @param {any} arg
 * @returns {void}
 */
function applyItemOpenCall(c, name, arg) {
  if (name === 'GameData_incInvenCnt') incInvenCntRoP3(gameOf(c));
  // [P3-C43] QuickMenu_OnMsgOpen @0x89e3c-@0x89e40: Cursor_setShow(0) — the bag hides the room cursor
  else if (name === 'Cursor_setShow') {
    try { ROP3W.cursorSetShow(vmSessionOf(c)?.world3, arg); } catch { /* expected: no world loaded */ }
  } else if (name === 'GameFrame_TimerPause' || name === 'GameFrame_RTimerPause' || name === 'RTimerPause') {
    pauseSessionTimers(c);
  }
}

/**
 * @param {any} c
 * @param {any} q
 * @returns {string|null}
 */
function readItemLeafTitle(c, q) {
  if (!(q.sel >= 0 && q.bag[q.sel] !== -1)) return null;
  const item = itemDataOf(c)?.itemById?.get(q.bag[q.sel]);
  return item?.name ?? null;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @returns {{ title: string|null, extra: string }}
 */
function openItemLeaf(c, leaf) {
  // QuickMenu (HUD '3' 0x33): QuickMenu_OnMsgOpen(1, 1) @0x89dbc — the
  // native eight-state machine (src/packs/rop3/presentation/render/quick-menu.js) over the
  // _bag words (16 slots, -1 empty); the open selection is the LAST item.
  const g = gameOf(c);
  const bag = Array.isArray(g.itemSlots) ? g.itemSlots : [];
  leaf.bag = [...bag];
  leaf.armedSlot = null;
  const q = c.rop3QmFresh();
  c.state.qm.itemEventOccur = false; // QuickMenu_OnMsgOpen @0x89ecc
  const calls = rop3QmOpen(q, 1, 1, c.rop3QmCtx(q));
  // Consume the counter trace only where OnMsgOpen's a0!=0 arm emits it (@0x89ea0) and the Cursor_setShow(0) of @0x89e40; repaint, key and close traces never increment it.
  for (const [name, arg] of calls) applyItemOpenCall(c, name, arg);
  leaf.qm = q;
  leaf.cursor = q.sel;
  // QuickMenu_initFrame @0x87e64 zeroes the MainFrame frame counter
  // inside the room Process; the SAME frame's Render still reads 0.
  vmSessionOf(c)?.resetMainFrameCount?.();
  q.firstPaint = true;
  c.rop3QmCapture();
  return { title: readItemLeafTitle(c, q), extra: `cursor:${q.sel}:bag:${bag.length}` };
}

/**
 * @param {any} c
 * @param {string} kind
 * @param {string|null} title
 * @param {string|null} extra
 * @returns {void}
 */
function publishLeafOpen(c, kind, title, extra) {
  const shell = shellOf(c);
  const d = c.canvas.dataset;
  const native = /** @type {any} */ (ROP3_LEAF_NATIVE)[kind] ?? null;
  const mot = native && /** @type {any} */ (PAPER_OPEN_MOTIONS)[native] !== undefined ? /** @type {any} */ (PAPER_OPEN_MOTIONS)[native] : -1;
  const trail = mot === -1 ? ['hidden'] : c.rop3SettlePaper(createPaperMachine({}), mot);
  d.rop3Leaf = kind;
  if (title !== null) d.rop3LeafTitle = title;
  else delete d.rop3LeafTitle;
  if (extra !== null) d.rop3LeafExtra = extra;
  else delete d.rop3LeafExtra;
  d.rop3LeafPaper = trail.join('>');
  if (shell.leaf.nb && (kind === 'char' || kind === 'keyword' || kind === 'timeline')) c.rop3NbPublish(shell.leaf);
  // MissionMenu_OnMsgOpen @0x87a94/@0x87a9c/@0x87acc and
  // TimeLine_OnMsgOpen @0x54fb8/@0x54ff0-@0x54ff8 pause at the actual
  // owner-entry call, not on the next pump's delayed playtime slice.
  if (kind === 'mission' || kind === 'timeline') c.rop3PauseOwnerClocks();
}

/**
 * Open one in-game leaf with its real content (catalog strings + live VM
 * switch bits + the paper open/settle motion for its native surface).
 * @param {any} c
 * @param {string} kind
 * @param {{ fromMenu?: boolean }} [options]
 * @returns {string} `'gated'` or `'leaf:<kind>'`.
 */
function openLeafOf(c, kind, options) {
  const fromMenu = options?.fromMenu === true;
  const shell = shellOf(c);
  if (kind === 'item' && isItemLeafGated(c)) return 'gated';
  shell.leaf = { kind, cursor: 0, fromMenu, touchGen: 0 };
  c.state.shell.shellPendingTap = null;
  const opener = /** @type {any} */ (LEAF_OPENERS)[kind];
  const result = opener ? opener(c, shell.leaf) : { title: null, extra: null };
  publishLeafOpen(c, kind, result.title, result.extra);
  return `leaf:${kind}`;
}

/**
 * @param {any} c
 * @returns {string}
 */
function preGameCharTab(c) {
  c.rop3OpenCollection(false);
  c.rop3CollSetView('CharMenu', true);
  return 'title-opt:char';
}

/**
 * @param {any} c
 * @returns {string}
 */
function preGameKeywordTab(c) {
  c.rop3OpenCollection(false);
  c.rop3CollSetView('KeywordMenu', true);
  return 'title-opt:keyword';
}

/**
 * @param {any} c
 * @returns {string}
 */
function preGameTimelineTab(c) {
  c.rop3OpenLeaf('timeline', { fromMenu: false });
  return 'title-opt:timeline';
}

/**
 * @param {any} c
 * @returns {string}
 */
function preGameOptTab(c) {
  c.rop3OpenTitleLeaf('opt');
  return 'title-opt:opt';
}

/**
 * @param {any} c
 * @returns {string}
 */
function preGameSysTab(c) {
  c.rop3OpenLeaf('sys', { fromMenu: false });
  return 'title-opt:sys';
}

/** Start-menu tab index -> out-of-game surface. */
const PREGAME_TAB_ACTIONS = Object.freeze({
  0: preGameCharTab,
  1: preGameKeywordTab,
  2: preGameTimelineTab,
  3: preGameOptTab,
  4: preGameSysTab,
});

/**
 * @param {any} c
 * @param {number} tab
 * @param {string} via
 * @returns {string}
 */
function preGameSelectTabOf(c, tab, via) {
  if (tab === 1 && !c.state.session.collResLoaded) {
    // ORIGINAL-BUG P3-S07-R2-09: Cold options tab shortcut to KeywordMenu bypasses CollMain_loadRes; CSV_getByte @0x6a6b8 fails on unloaded _pItemData[6] (DI_06)
    if (applyRoP3Patch(c.patchPolicy ?? null, 'ROP3-B03', 'rop3PreGameSelectTab', { tab, via })) {
      c.state.session.collResLoaded = true;
    } else {
      const error = new TypeError('CSV_getByte: unloaded _pItemData[6] (DI_06)');
      c.rop3HaltNativeFault(error);
      throw error;
    }
  }
  const shell = shellOf(c);
  if (shell.titleLeaf) c.rop3CloseTitleLeaf(`title-opt:${via}`);
  if (shell.leaf) c.rop3CloseLeaf(`leaf:${via}`);
  shell.menu = null;
  gameMenuOf(c).cur = tab;
  const action = /** @type {any} */ (PREGAME_TAB_ACTIONS)[tab];
  return action ? action(c) : 'none';
}

/**
 * Same-tab key -5: the tab's leaf opens (every leaf restarts the paper).
 * @param {any} c
 * @param {number} tab
 * @returns {string}
 */
function openTabLeafOf(c, tab) {
  c.clearRop3NotebookHold();
  const kind = ROP3_TAB_LEAF[tab] ?? null;
  const d = c.canvas.dataset;
  if (!kind) {
    d.rop3MenuKey = `none:tab${tab}`;
    return 'none';
  }
  gameMenuOf(c).cur = tab;
  if (!c.state.session.gameStarted) {
    return c.rop3PreGameSelectTab(tab, 'open');
  }
  const menu = shellOf(c).menu;
  // GameMenu_select @0x55c88 accepts OK in UI2 and changes to UI5: the
  // close interrupt supersedes the pending close (no persistent flag).
  if (menu) { menu.closing = null; menu.ui.changeGmUiState(5); menu.uiFrom = 5; }
  const out = c.rop3OpenLeaf(kind, { fromMenu: true });
  if (menu) {
    const native = /** @type {any} */ (ROP3_LEAF_NATIVE)[kind];
    const mot = /** @type {any} */ (PAPER_OPEN_MOTIONS)[native];
    menu.paper.changePaperState(mot);
    d.rop3MenuPaper = `${mot}:restart`;
  }
  d.rop3MenuKey = `tab:${tab}:${out}`;
  return out;
}

/**
 * GameMenu_checkTouchPoint 0x565d8 host side: pages 0/1/2 (GameMenu_OnMsgOpen 0x591dc-0x591f8)
 * through the committed outcome table (cursor moves to state 4, same-tab or 15007 emits -5,
 * 15005/15006 close with -16).
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {string}
 */
function gameMenuTapOf(c, lx, ly) {
  const d = c.canvas.dataset;
  const menu = shellOf(c).menu;
  if (!menu) return 'none';
  let act = -1; // first hit over the attached pages, in attach order (stu walk)
  for (const page of ROP3_GM_TD_PAGES) {
    act = c.rop3BankAct('td/T_D_GM', page, lx, ly);
    if (act !== -1) break;
  }
  if (act === -1) {
    d.rop3MenuKey = 'miss';
    return 'miss';
  }
  const out = gameMenuActOutcome(act, /** @type {any} */ ({
    state: menu.ui.gmUiState,
    selectPopup: c.rop3SelectPopupLive(),
    currentTab: menu.tab,
  })); // GameMenu_checkTouchPoint @0x5664c-@0x56664: acts > 15002 dropped over a select
  if (out.kind === 'drop') {
    d.rop3MenuKey = `drop:${act}`;
    return 'drop';
  }
  if (out.kind === 'cursor') {
    menu.tab = out.tab;
    menu.box.tab = out.tab;
    menu.ui.changeGmUiState(out.state); // state 4: 3 native frames (rop3GameMenuSlice)
    menu.uiFrom = 4;
    d.rop3MenuTab = String(menu.tab);
    d.rop3MenuUi = `4->${menu.ui.gmUiState}:anim`;
    d.rop3MenuKey = `tab:${menu.tab}`;
    return `tab:${menu.tab}`;
  }
  if (out.kind === 'key' && out.key === -5) return c.rop3OpenTabLeaf(menu.tab);
  if (out.kind === 'key' && out.key === -16) return c.rop3FadeCloseGameMenu('key:-16');
  d.rop3MenuKey = `none:${act}`;
  return 'none';
}

/**
 * GameMenu_KeyPressed LEFT/RIGHT arm 0x56548-0x565a4: refused while the menu closes (gmUiState 2,
 * 0x56550-0x56558), MenuFrame_keyLeftRight over the five tabs (0x5656c), [U-GM] the select-popup
 * snap 3 -> 0 / 4 -> 2 (0x56570-0x56598), then changeGmUiState(4) (0x5659c-0x565a4).
 * @param {any} c
 * @param {boolean} goRight
 * @returns {string}
 */
function gameMenuLeftRightOf(c, goRight) {
  const d = c.canvas.dataset;
  const menu = shellOf(c).menu;
  const gm = gameMenuOf(c);
  if (!menu) return 'none';
  if (menu.ui.gmUiState === 2) {
    d.rop3MenuKey = 'refuse:state2';
    return 'refuse:state2';
  }
  if (menu.outOfGame && gm.count === 0) {
    // ORIGINAL-BUG P3-S07-19: uninitialised _gameMenu.count (0) causes __aeabi_idiv0 in MenuFrame_shiftCurSel3 @0x772e8, storing cur +- 1 unbounded without range check
    const next = gm.cur + (goRight ? 1 : -1);
    menu.tab = next;
    menu.box.tab = next;
    gm.cur = next;
    menu.ui.changeGmUiState(4);
    menu.uiFrom = 4;
    d.rop3MenuUi = '4->4:anim';
    d.rop3MenuTab = String(next);
    d.rop3MenuKey = `tab:${next}`;
    return `tab:${next}`;
  }
  const next = gameMenuTabSnap((gm.cur + (goRight ? 1 : 4)) % 5, c.rop3SelectPopupLive());
  menu.tab = next;
  menu.box.tab = next;
  gm.cur = next;
  menu.ui.changeGmUiState(4); // 3 native frames (rop3GameMenuSlice)
  menu.uiFrom = 4;
  d.rop3MenuUi = '4->4:anim';
  d.rop3MenuTab = String(next);
  d.rop3MenuKey = `tab:${next}`;
  return `tab:${next}`;
}

/**
 * GameMenu_LeftRight 0x56318 (CharMenu / KeywordMenu / TimeLine / SysMenu '1'/'3' and the
 * OptMainMenu trace): MenuFrame_keyLeftRight 0x56348, [U-GM] the select-popup snap
 * (0x5634c-0x56380), then GameMenu_select(cursor) 0x56390.
 * @param {any} c
 * @param {boolean} goLeft
 * @returns {string}
 */
function leafLeftRightOf(c, goLeft) {
  const menu = shellOf(c).menu;
  if (!menu) return 'none';
  return c.rop3LeafSelectTab(gameMenuTabSnap((menu.tab + (goLeft ? 4 : 1)) % 5, c.rop3SelectPopupLive()));
}

/**
 * [rop3-host-r4]
 * SysMenu_select 0x5674c for the cursor row (tap on the cursor row, or OK).
 * @param {any} c
 * @param {number} r
 * @returns {string}
 */
function sysActivateOf(c, r) {
  const d = c.canvas.dataset;
  /** @type {any} */
  const row = ROP3_SYS_ROWS[r] ?? null;
  d.rop3MenuKey = `leaf:sys:row:${row?.action ?? r}`;
  if (row?.action === 'resume') {
    // [S07-R2-12] Defer manual save notice whenever SysMenu relinquishes ownership
    deferQuickSaveNotice(c);
    // ORIGINAL-BUG P3-S07-19: pre-game SysMenu_select row 0 calls GameMenu_Close -> GameFrame_SetElementFunc with no game world loaded
    if (!c.state.session.gameStarted
      && applyRoP3Patch(c.patchPolicy ?? null, 'ROP3-B02', 'rop3SysActivate:resume')) {
      shellOf(c).leaf = null;
      shellOf(c).menu = null;
      return 'sys:resume:blocked-pregame';
    }
    return c.rop3CloseGameMenu('sys:resume');
  }
  if (row?.action === 'save') {
    // SysMenu_select row 1 @0x56774: step 0 opens (the machine's mode-0
    // gate + 0x10 prompt); a nonzero _iSaveStep re-select closes the
    // standing notice (@0x567d4 -> @0x56800-@0x5680c) and 2/3/4 do
    // nothing. A manual notice is not modal for the System key owner.
    if (!c.state.session.gameStarted
      && applyRoP3Patch(c.patchPolicy ?? null, 'ROP3-B02', 'rop3SysActivate:save')) {
      return 'sys:save:blocked-pregame';
    }
    const saves = savesOf(c);
    if (saves?.quickSavePopup) {
      saves.handleKey('OK');
      return 'sys:save';
    }
    c.requestRoP3QuickSave({ mode: 0 }); // SysMenu_select row 1 @0x56774: the machine's mode 0 owns the _isNoSave gate and the 0x10 prompt
    // ORIGINAL-BUG P3-S07-19: pre-game SysMenu_select row 1 runs SysMenu_ProcessSave -> GameData_saveType(0) without _bInGame check, overwriting stored save data with live pre-game globals
    return 'sys:save';
  }
  // HelpMenu / QuitGame Yes/No (t/T_SYS 0/1) through the owned surfaces.
  if (row?.action === 'help') {
    // [S07-R2-12] Defer manual save notice when leaving SysMenu for Help
    deferQuickSaveNotice(c);
    if (!c.state.session.gameStarted) {
      // ORIGINAL-BUG P3-S07-19: pre-game SysMenu_select row 2 calls HelpMenu_OnMsgOpen(1) with _bInGame==0, opening out-of-game Help (paper 0xf, stu page 0x14), and CLR calls MainMenu_OnMsgOpen(0) returning to title main menu
      shellOf(c).leaf = null;
      return c.rop3OpenTitleLeaf('help');
    }
    return c.mountRoP3SysHelp();
  }
  if (row?.action === 'quit') {
    // [S07-R2-12] Defer manual save notice when leaving SysMenu for Quit
    deferQuickSaveNotice(c);
    return c.mountRoP3SysQuitAsk();
  }
  return `sys:${row?.action ?? 'none'}`;
}

/**
 * [P3-C27 A-01] HelpMenu_setText 0x527fc -> MenuFrame_initPageText 0x781ac:
 * Text_getText(2, page + 1) 0x52848 wrapped at width 0xc6 (0x528a4) via
 * HF_GetLineCount 0x782ec -> _pageText.lines 0x782f0, _pageText.scroll := 0
 * 0x78250, _pageText.maxScroll 0x7826c-0x7828c (step 6 when _iOptionSel[7]==1
 * else 2 0x7824c-0x78264). Synchronous on open and every key/tap page change.
 * @param {any} c
 * @param {number} page
 * @returns {number}
 */
function helpLinesOf(c, page) {
  const text = c.rop3ShellText('t/T_HELP_Android', (page & 7) + 1);
  return text ? rope3LineCount(text, 0xc6) : 0;
}

/**
 * @param {any} c
 * @param {any} h
 * @param {number} [page]
 * @returns {any} the updated help record.
 */
function helpSetTextOf(c, h, page) {
  const current = page ?? h?.page ?? 0;
  const next = ((current % 8) + 8) % 8;
  const step = c.rop3OptionCells()[7] === 1 ? 6 : 2;
  const lines = c.rop3HelpLines(next);
  h.page = next;
  h.scroll = 0;
  h.lines = lines;
  h.maxScroll = rop3HelpPageScroll(lines, { step });
  return h;
}

/**
 * SysMenu_select row 2 0x567b8: HelpMenu_OnMsgOpen(1) 0x52cdc (paper
 * 0xa 0x52d08, 8 pages, page 0 text) + changeGmUiState(7) 0x567c8.
 * @param {any} c
 * @returns {string} `'subleaf:help'`.
 */
function mountSysHelpOf(c) {
  deferQuickSaveNotice(c);
  const shell = shellOf(c);
  const leaf = shell.leaf;
  if (leaf) {
    leaf.subLeaf = 'help'; // the SysMenu cursor survives (SysMenu_OnMsgOpen(0) on return)
    leaf.touchGen = (leaf.touchGen ?? 0) + 1; // HelpMenu_OnMsgOpen(1) @0x52d78 -> stuSetPage(0x17) @0x90154 clears the stored act
    leaf.help = c.rop3HelpSetText({ page: 0, scroll: 0, lines: 0 }, 0);
  }
  const menu = shell.menu;
  if (menu) { menu.paper.changePaperState(0x0a); menu.ui.changeGmUiState(7); menu.uiFrom = 7; }
  else if (leaf?.paper) { leaf.paper.changePaperState(0x0a); }
  const d = c.canvas.dataset;
  d.rop3SysSub = 'help';
  d.rop3MenuKey = 'leaf:sys:help';
  return 'subleaf:help';
}

/**
 * HelpMenu_KeyPressed -16 0x595e4: DetailMenu_Close 0x59224 ->
 * GameMenu_closePaperMot 0x521f8 (0xe -> 0xb, settling back to the
 * SysMenu sheet 0xd) then SysMenu_OnMsgOpen(0) 0x555cc (state 9,
 * changeCMCursorEff(0, 1)).
 * @param {any} c
 * @param {string} via
 * @returns {string} `'help:close'`.
 */
function closeSysHelpOf(c, via) {
  const shell = shellOf(c);
  const leaf = shell.leaf;
  const menu = shell.menu;
  savesOf(c)?.resetQuickSave?.(); // SysMenu_OnMsgOpen @0x555f0-0x555f4: _iSaveStep=_iQuickSaveState=0
  if (leaf) {
    leaf.subLeaf = null;
    leaf.help = null;
    leaf.cm = { action: 1, cell: 0 };
    leaf.touchGen = (leaf.touchGen ?? 0) + 1;
  }
  if (menu) {
    const next = /** @type {any} */ (ROP3_CLOSE_PAPER)[menu.paper.paperMot];
    if (next !== undefined) menu.paper.changePaperState(next);
    menu.ui.changeGmUiState(9); menu.uiFrom = 9;
  } else if (leaf?.paper) {
    const next = /** @type {any} */ (ROP3_CLOSE_PAPER)[leaf.paper.paperMot];
    if (next !== undefined) leaf.paper.changePaperState(next);
  }
  const d = c.canvas.dataset;
  d.rop3SysSub = 'none';
  d.rop3MenuKey = via;
  return 'help:close';
}

/**
 * ORIGINAL-BUG P3-S07-19: DetailMenu_Close 0x59224 returns to GameMenu strip
 * and GameMenu_Close 0x5671c calls GameFrame_SetElementFunc with no game
 * world loaded
 * @param {any} c
 * @param {string} via
 * @returns {string} `'menu:open'`.
 */
function detailMenuCloseOf(c, via) {
  const gm = gameMenuOf(c);
  const cur = gm.cur;
  const box = createMenuTabBox(c);
  /** @type {any} */
  const ui = createGmUiMachine(/** @type {any} */ ({
    tab: () => box.tab,
    skipAnim: () => c.rop3OptionCells()[8] === 1,
    selectPopup: () => false,
  }));
  /** @type {any} */
  const paper = createPaperMachine(/** @type {any} */ ({
    inGame: () => c.state.session.gameStarted,
    skipAnim: () => c.rop3OptionCells()[8] === 1,
  }));
  ui.changeGmUiState(3); // GameMenu_changeGmUiState(3) @0x59270
  const prevMot = shellOf(c).leaf?.paper?.paperMot ?? 0xd;
  const closeMot = /** @type {any} */ (ROP3_CLOSE_PAPER)[prevMot] ?? 0x0c;
  paper.changePaperState(closeMot); // GameMenu_closePaperMot @0x521f8
  const shell = shellOf(c);
  shell.leaf = null;
  shell.menu = createDetailMenuShell(c, box, ui, paper, !c.state.session.gameStarted);
  const d = c.canvas.dataset;
  d.rop3Leaf = 'closed';
  d.rop3Menu = 'open';
  d.rop3MenuTab = String(cur);
  d.rop3MenuKey = via;
  return 'menu:open';
}

/**
 * SysMenu_select row 3 0x567a8: QuitGame_OnMsgOpen 0x526e8 (_isYesNoLSel
 * := 0 — 아니오 under the cursor — changeCMCursorEff(0, 3), paper 0xa)
 * + changeGmUiState(7).
 * @param {any} c
 * @returns {string} `'subleaf:quit'`.
 */
function mountSysQuitAskOf(c) {
  deferQuickSaveNotice(c);
  const shell = shellOf(c);
  const leaf = shell.leaf;
  if (leaf) {
    leaf.subLeaf = 'quit';
    leaf.touchGen = (leaf.touchGen ?? 0) + 1; // QuitGame_OnMsgOpen @0x526e8 re-pages the stu element: the stored act is cleared
    leaf.yesno = createYesNo({ isYesNoLSel: 0 });
    leaf.cm = { action: 3, cell: 0 };
  }
  const menu = shell.menu;
  if (menu) { menu.paper.changePaperState(0x0a); menu.ui.changeGmUiState(7); menu.uiFrom = 7; }
  else if (leaf?.paper) { leaf.paper.changePaperState(0x0a); }
  const d = c.canvas.dataset;
  d.rop3SysSub = 'quit';
  d.rop3MenuKey = 'leaf:sys:quit';
  return 'subleaf:quit';
}

/**
 * GameData_loadOptData 0x4dbac: the "o_g" cells (or the migrated lane /
 * setFirst), each run through OptMainMenu_setValue — cells 0..2 land on
 * the audio adapter silently, cell 6 is the stored default fps.
 * @param {any} c
 * @returns {number[]} the live ten-cell option bank.
 */
function optionCellsOf(c) {
  if (!c.state.shell.optCells) {
    let cells = [...ROP3_OPTION_FIRST];
    try {
      const loaded = savesOf(c)?.loadOptData?.();
      if (loaded && Array.isArray(loaded.sel) && loaded.sel.length === 10) {
        cells = [...loaded.sel];
        c.state.shell.optSms = loaded.didAgreeSmsCnt ?? 0;
      }
    } catch { /* expected: option storage absent, factory cells stay */ }
    c.state.shell.optCells = cells;
    try {
      hostOf(c)?.audio?.adoptOptionCells?.({
        volumeLevel: cells[0] ? 5 : 0,
        bgmEnabled: cells[1] !== 0,
        sfxEnabled: cells[2] !== 0,
      });
    } catch { /* expected: audio adapter best-effort */ }
  }
  return c.state.shell.optCells;
}

/**
 * @param {any} c
 * @param {number} tab
 * @returns {string}
 */
function leafSelectTabOf(c, tab) {
  gameMenuOf(c).cur = tab;
  if (c.state.session.gameStarted) gameMenuOf(c).count = 5;
  const menu = shellOf(c).menu;
  if (!menu) return 'none';
  menu.tab = tab;
  menu.box.tab = tab;
  c.canvas.dataset.rop3MenuTab = String(tab);
  return c.rop3OpenTabLeaf(tab);
}

/**
 * @param {any} c
 * @param {string} name
 * @param {any} arg
 * @param {number} duplicateCount
 * @returns {boolean} true when the call was an audio/cue trace.
 */
function optTraceAudio(c, name, arg, duplicateCount) {
  /** @param {any} event @returns {void} */
  const audio = (event) => playMenuAudio(c, event);
  switch (name) {
    case 'res_freeBGMSound':
      audio({ type: 'menu', menu: 'options', phase: 'open' });
      return true;
    case 'SM_StopSound':
      try { hostOf(c)?.audio?.stopSound?.(); } catch { /* expected: stop-sound adapter seam optional */ } // -> StopBgmSound @0x8a3c8
      return true;
    case 'SM_PlayBg':
      // ORIGINAL-BUG P3-S16-R2-04: OptSndMenu_KeyPressed @0x59d70 and @0x59c00 both execute SM_PlayBg on Back in-game; do not coalesce.
      audio({ type: 'menu', menu: 'options', phase: 'close', duplicateCount });
      return true;
    // On/off volume (row 0): the cell is 0/1; the Java-side level of the
    // on state is outside the guest, so ON keeps the adapter's full level.
    case 'SM_SetVolume':
      audio({ type: 'options', row: 0, value: arg ? 5 : 0 });
      return true;
    case 'SM_SetPlayBGM':
      audio({ type: 'options', row: 1, value: arg });
      return true;
    case 'SM_SetPlayEff':
      audio({ type: 'options', row: 2, value: arg });
      return true;
    case 'SM_Vibrator':
      if (c.rop3OptionCells()[9]) {
        try { globalThis.navigator?.vibrate?.(arg); } catch { /* expected: no vibrator */ }
      }
      return true;
    default:
      return false;
  }
}

/**
 * @param {any} c
 * @param {any} d
 * @param {string} name
 * @param {any} arg
 * @returns {boolean} true when the call was a save/fps trace.
 */
function optTraceSave(c, d, name, arg) {
  switch (name) {
    case 'MyTimer_changeDefaultFps':
      d.rop3OptionFps = String(arg);
      return true;
    case 'GameData_saveType':
      // OptMainMenu_ifChangeThenSave @0x533d4 -> GameData_saveType(4)
      // @0x4f17c -> GameData_saveOptData @0x4e228: the 11-byte "o_g".
      try { savesOf(c)?.saveOptData?.({ sel: c.rop3OptionCells(), didAgreeSmsCnt: c.state.shell.optSms }); } catch { /* expected: option storage absent */ }
      return true;
    default:
      return false;
  }
}

/**
 * @param {any} menu
 * @param {string} name
 * @param {any} arg
 * @returns {boolean} true when the call was a paper/UI-state trace.
 */
function optTracePaper(menu, name, arg) {
  switch (name) {
    case 'GameMenu_changePaperState':
      if (menu) menu.paper.changePaperState(arg);
      return true;
    case 'GameMenu_changeGmUiState':
      if (menu) { menu.ui.changeGmUiState(arg); menu.uiFrom = arg; }
      return true;
    case 'GameMenu_closePaperMot': {
      const next = menu ? /** @type {any} */ (ROP3_CLOSE_PAPER)[menu.paper.paperMot] : undefined;
      if (next !== undefined) menu.paper.changePaperState(next);
      return true;
    }
    default:
      return false;
  }
}

/**
 * @param {any} shell
 * @param {any} d
 * @returns {void}
 */
function publishOptState(shell, d) {
  const st = shell.leaf?.kind === 'opt' ? shell.leaf.st : null;
  if (!st) return;
  d.rop3OptPage = st.page;
  d.rop3OptCursor = String(st.cur[st.page]);
  d.rop3OptSel = st.sel.join(',');
}

/**
 * @param {any} c
 * @param {any[]} calls
 * @param {string} via
 * @returns {string} the resulting owner key.
 */
function optExecOf(c, calls, via) {
  const d = c.canvas.dataset;
  const duplicateCount = countRop3OptPlayBg(calls);
  let out = `opt:${via}`;
  for (const [name, arg] of calls) {
    if (optTraceAudio(c, name, arg, duplicateCount)) continue;
    if (optTraceSave(c, d, name, arg)) continue;
    if (optTracePaper(shellOf(c).menu, name, arg)) continue;
    if (name === 'GameMenu_OnMsgOpen') { out = c.rop3CloseLeaf(`leaf:opt:${via}`); continue; } // DetailMenu_Close back to the strip
    if (name === 'GameMenu_LeftRight') {
      const menu = shellOf(c).menu;
      if (menu) return c.rop3LeafLeftRight(arg === 0x31); // GameMenu_LeftRight @0x56318
      continue;
    }
    // ORIGINAL-BUG P3-S15-08: OptMainMenu_checkTouchPoint @0x55f04/@0x55f90 switches the tab without OptMainMenu_outMenu, so it never saves
    if (name === 'GameMenu_select') return c.rop3OptTabSelect(arg);
    if (name === 'MainFrame_KeyPressed') return c.rop3OptKeyNative(arg, `${via}>key:${arg}`);
  }
  publishOptState(shellOf(c), d);
  d.rop3MenuKey = `leaf:opt:${via}`;
  return out;
}

/**
 * @param {any} c
 * @param {number} arg
 * @returns {string}
 */
function optTabSelectOf(c, arg) {
  if (applyRoP3Patch(c.patchPolicy ?? null, 'ROP3-B07', 'rop3OptExec:tabSave', { tab: arg })) {
    try { savesOf(c)?.saveOptData?.({ sel: c.rop3OptionCells(), didAgreeSmsCnt: c.state.shell.optSms }); } catch { /* expected: option storage absent */ }
  }
  return c.rop3LeafSelectTab(arg);
}

/**
 * @param {any} c
 * @param {number} key
 * @param {string} via
 * @returns {string}
 */
function optKeyNativeOf(c, key, via) {
  const shell = shellOf(c);
  const leaf = shell.leaf?.kind === 'opt' ? shell.leaf : null;
  const st = leaf ? leaf.st : null;
  const menu = shell.menu;
  if (!st || !menu) return 'none';
  const prevPage = st.page;
  const calls = rop3OptKey(st, key, /** @type {any} */ ({
    paperMot: menu.paper.paperMot,
    isMoving: isMovingPaperMot,
    policy: c.patchPolicy ?? null,
  }));
  // stuSetPage @0x90154 -> MainFrame_ElementPointXY @0x6e298 -> MainFrame_initTouchPoint @0x6e1d8 -> stuInitActCode: an Options page change drops the stored act (a new touch-page generation)
  if (st.page !== prevPage) leaf.touchGen = (leaf.touchGen ?? 0) + 1;
  return c.rop3OptExec(calls, via);
}

/** In-game leaf kind -> content builder used by `rop3OpenLeaf`. */
const LEAF_OPENERS = Object.freeze({
  mission: openMissionLeaf,
  minimap: openMiniMapLeaf,
  char: openCharLeaf,
  keyword: openKeywordLeaf,
  timeline: openTimelineLeaf,
  sys: openSysLeaf,
  opt: openOptLeaf,
  item: openItemLeaf,
});

/**
 * Install the Pack-3 menus-shell lane on the shared host context.
 * @param {any} c
 * @returns {any} the installed API (also assigned onto `c`).
 */
export function createRop3MenusShellHost(c) {
  if (!c?.state) throw new Error('createRop3MenusShellHost: host context state is required');
  const api = {
    /** @param {string} bank @param {number|string} id @returns {string|null} */
    rop3ShellText: (bank, id) => shellTextOf(c, bank, id),
    /** @param {(catalogs: any, id: any) => any} fn @param {any} id @returns {string|null} */
    rop3ShellCatalog: (fn, id) => shellCatalogOf(c, fn, id),
    /** @param {() => any} read @returns {number|null} */
    rop3SafeSwitch: (read) => safeSwitchOf(c, read),
    /** @param {string} bankName @param {number} pageIdx @param {number} lx @param {number} ly @returns {number} */
    rop3BankAct: (bankName, pageIdx, lx, ly) => bankActOf(c, bankName, pageIdx, lx, ly),
    /** @param {string} kind @param {number} lx @param {number} ly @param {string} [bank] @returns {{ act: number, page: number }} */
    rop3LeafBankAct: (kind, lx, ly, bank) => leafBankActOf(c, kind, lx, ly, bank),
    /** @returns {number} */
    rop3CountMissionSwitches: () => countMissionSwitchesOf(c),
    /** @returns {number} */
    rop3TimelineCursorDsc: () => timelineCursorDscOf(c),
    /** @param {number} category @returns {number[]} */
    rop3KeywordTabIds: (category) => keywordTabIdsOf(c, category),
    /** @param {number} category @param {boolean} inGame @returns {number[]} */
    rop3BuildKeywordIds: (category, inGame) => buildKeywordIdsOf(c, category, inGame),
    /** @param {any} leaf @param {number} idx @returns {number} */
    rop3OpenKeywordDetail: (leaf, idx) => openKeywordDetailOf(c, leaf, idx),
    /** @param {any} paper @param {number} mot @returns {number[]} */
    rop3SettlePaper: (paper, mot) => settlePaperOf(paper, mot),
    /** @returns {boolean} */
    rop3SelectPopupLive: () => selectPopupLiveOf(c),
    /** @returns {any} */
    rop3PauseOwnerClocks: () => pauseOwnerClocksOf(c),
    /** @returns {any} */
    rop3OpenGameMenu: () => openGameMenuOf(c),
    /** @param {string} via @returns {string} */
    rop3FadeCloseGameMenu: (via) => fadeCloseGameMenuOf(c, via),
    /** @param {string} [via] @returns {string} */
    rop3CloseGameMenu: (via = 'close') => closeGameMenuOf(c, via),
    /** @param {string} via @returns {string} */
    rop3CloseSysSheet: (via) => closeSysSheetOf(c, via),
    /** @param {string} [via] @returns {string} */
    rop3CloseLeaf: (via = 'close') => closeLeafOf(c, via),
    /** @param {string} kind @param {{ fromMenu?: boolean }} [options] @returns {string} */
    rop3OpenLeaf: (kind, options) => openLeafOf(c, kind, options),
    /** @param {number} tab @param {string} via @returns {string} */
    rop3PreGameSelectTab: (tab, via) => preGameSelectTabOf(c, tab, via),
    /** @param {number} tab @returns {string} */
    rop3OpenTabLeaf: (tab) => openTabLeafOf(c, tab),
    /** @param {number} lx @param {number} ly @returns {string} */
    rop3GameMenuTap: (lx, ly) => gameMenuTapOf(c, lx, ly),
    /** @param {boolean} goRight @returns {string} */
    rop3GameMenuLeftRight: (goRight) => gameMenuLeftRightOf(c, goRight),
    /** @param {boolean} goLeft @returns {string} */
    rop3LeafLeftRight: (goLeft) => leafLeftRightOf(c, goLeft),
    /** @param {number} r @returns {string} */
    rop3SysActivate: (r) => sysActivateOf(c, r),
    /** @param {number} page @returns {number} */
    rop3HelpLines: (page) => helpLinesOf(c, page),
    /** @param {any} h @param {number} [page] @returns {any} */
    rop3HelpSetText: (h, page) => helpSetTextOf(c, h, page),
    /** @returns {string} */
    mountRoP3SysHelp: () => mountSysHelpOf(c),
    /** @param {string} via @returns {string} */
    rop3CloseSysHelp: (via) => closeSysHelpOf(c, via),
    /** @param {string} [via] @returns {string} */
    rop3DetailMenuClose: (via = 'close') => detailMenuCloseOf(c, via),
    /** @returns {string} */
    mountRoP3SysQuitAsk: () => mountSysQuitAskOf(c),
    /** @returns {number[]} */
    rop3OptionCells: () => optionCellsOf(c),
    /** @param {number} tab @returns {string} */
    rop3LeafSelectTab: (tab) => leafSelectTabOf(c, tab),
    /** @param {any[]} calls @param {string} via @returns {string} */
    rop3OptExec: (calls, via) => optExecOf(c, calls, via),
    /** @param {number} arg @returns {string} */
    rop3OptTabSelect: (arg) => optTabSelectOf(c, arg),
    /** @param {number} key @param {string} via @returns {string} */
    rop3OptKeyNative: (key, via) => optKeyNativeOf(c, key, via),
  };
  Object.assign(c, api);
  return api;
}
