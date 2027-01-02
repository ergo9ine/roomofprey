// @ts-check
/* RoP2 menu — split module: describe.js. See ../menu.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} MenuDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} MenuPlan - a describeRoP2MenuDraw result.
 * @typedef {Record<string, any>} MenuAssets - banks/sprites/spriteImages/font surfaces for paintRoP2Menu.
 * @typedef {Record<string, any>} MenuContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} MenuSnapshot - session snapshot (inventory, mapId, gameFrameCount).
 * @typedef {Record<string, any>} MenuExtra - optional VM-side leaf state.
 * @typedef {Record<string, any>} MenuState - the live UI-model menu snapshot (open/tab/sel/...).
 */

import { rop2Change255Alpha } from '../../../domain/effect-math.js';

import {
  charDscLeafDraws,
  keywordDscImgHint,
  profileLeafDraws,
  keywordDscLeafDraws,
  charLeafDraws,
} from './profile-dsc-leaf.js';
import {
  mapLeafDraws,
  mapOverlayDraws,
  savePopupDraws,
  sysLeafDraws,
  resolveMiniMapState,
  optMenuLeafDraws,
  quitConfirmDraws,
} from './map-sys-leaf.js';
import { netManageDraws, helpDraws } from './net-help-leaf.js';
import { ROP2_MENU_GEOMETRY, ROP2_MENU_LCD } from './geometry.js';
import { itemLeafDraws } from './item-leaf.js';
import { keywordLeafDraws } from './keyword-leaf.js';
/**
 * Freeze the draw plan for one frame.
 *
 * @param menu snapshot from the UI model ({open, tab, overview, sel, cat, kwTab, sub,
 *   subSel, charId, dscIdx, dscSel, popupOpen, popupSel, mergeFirst, notice,
 *   anim}). `tab` is the native GameMenu elem[0] leaf index 0..5
 *   (GameMenu_OnMsgOpen at 0x49ff4 writes elem[1]=6 at 0x4a040 in every path);
 *   `overview` is the installed root element (OnMsgOpen(-1) -> elem[0]=0 +
 *   GameMenu_SetElementFunc at 0x45ce4 — the root is NOT a 7th tab).
 * @param snap session snapshot (inventory: raw item slot types, native
 *   Item_getItem 0x56f04 semantics: -1/empty).
 * @param content loadRoP2Content() index (items/keywords/chars/textBanks).
 * @param extra VM-side leaf state, all optional with faithful degradations:
 *   rosterIds (charMenuRoster order = _enAbledCharIdx), seen (Set of keyword
 *   ids already surfaced), kwSwitch / profileSwitch (function|Map id -> the
 *   native 0..3 switch value), kwEnabled / profileEnabled (predicate),
 *   kwAccess (array[4]), inGame, charSwitch, charAction, mapIndex (current
 *   Map_getMapIndex), miniMapIdx, floor, titleMapIdx, mapSprite, miniMapAction.
 */
/** The GameMenu_drawBack process globals — ONE set per process: _iSlowLineY
 *  (sweepY), _iLineFrm (lineFrm) and the MainFrame frame word the even-frame
 *  step and the scanline flicker read (frame). extern_init zeroes all three. */
/**
 * @returns {{sweepY: number, lineFrm: number, frame: number}}
 */
export function createRoP2DrawBackState() {
  const g = ROP2_MENU_GEOMETRY;
  return { sweepY: g.sweep.initY, lineFrm: 0, frame: 0 };
}

/** The live globals every drawBack surface shares (title sub-menus, the title
 *  OptMenu overlay, the Collection hub, the in-game notebook). */
export const ROP2_DRAW_BACK = createRoP2DrawBackState();

/* GameMenu_OnMsgOpen @0x4a020: `_iSlowLineY = _lcdG.H` on every IN-GAME open
 *  (the title sub-menus do not pass through it). */
/**
 * @param {{sweepY: number, lineFrm: number, frame: number}} [state]
 * @param {number} [lcdH]
 * @returns {{sweepY: number, lineFrm: number, frame: number}}
 */
export function rop2DrawBackOpen(state = ROP2_DRAW_BACK, lcdH = ROP2_MENU_LCD.H) {
  state.sweepY = lcdH;
  return state;
}

/** One native frame of GameMenu_drawBack's state arm (0x47fe8..0x48018 then
 *  0x48384..0x483ac): the sweep moves first, then the even-frame _iLineFrm
 *  step. Call it once per NATIVE frame (50 ms) while a drawBack surface owns
 *  the screen — never per display repaint. */
/**
 * @param {{sweepY: number, lineFrm: number, frame: number}} [state]
 * @param {number} [lcdH]
 * @param {number | null} [frameCount]
 * @returns {{sweepY: number, lineFrm: number, frame: number}}
 */
export function rop2DrawBackStep(state = ROP2_DRAW_BACK, lcdH = ROP2_MENU_LCD.H, frameCount = null) {
  const g = ROP2_MENU_GEOMETRY;
  if (frameCount !== null && frameCount !== undefined) {
    state.frame = frameCount | 0;
  } else {
    // MainFrame_Process @0x5bfa4-0x5bfc8: wraps > 1000 -> 0
    state.frame = state.frame > 1000 ? 0 : (state.frame + 1) | 0;
  }
  state.sweepY = state.sweepY < g.sweep.resetBelow ? lcdH : state.sweepY + g.sweep.step;
  if ((state.frame & 1) === 0) state.lineFrm = state.lineFrm <= g.waveLines.wrapAt ? state.lineFrm + 1 : 0;
  return state;
}

/* The complete GameMenu_drawBack op list in native order: blend, 3px
 *  scanlines, 2px flicker scanlines, sweep bands, wave lines, covers. The
 *  BASE (MenuFrame_drawBack / Map_drawMap, @0x48034..0x48048) is the owning
 *  host's, painted before these.
 *  Native GameMenu_drawBack @0x48034 branches on _bInGame: in-game Map_drawMap
 *  uses 0x3b5e41 (@0x483dc), while no-game MenuFrame_drawBack uses 0x555f57 (@0x483f8). */
/**
 * @param {{sweepY: number, lineFrm: number, frame: number}} [state]
 * @param {number | null} [frameCount]
 * @param {boolean} [inGame]
 * @returns {MenuDrawOp[]}
 */
export function rop2DrawBackDraws(state = ROP2_DRAW_BACK, frameCount = null, inGame = true) {
  const g = ROP2_MENU_GEOMETRY;
  const wl = g.waveLines;
  const frame = (frameCount !== null && frameCount !== undefined) ? (frameCount | 0) : state.frame;
  const blend = inGame ? g.backdrop : g.backdropTitle;
  /** @type {MenuDrawOp[]} */ const draws = [
    { kind: 'backdrop-blend', ...blend },
    { kind: 'backdrop-scanlines', ...g.scanlines },
    { kind: 'backdrop-scanlines2', ...g.scanlines2, offset: frame % 3 !== 0 ? 1 : 0 },
    { kind: 'backdrop-sweep', x: g.sweep.x, w: g.sweep.w, rgb: g.sweep.rgb, alphaPct: g.sweep.alphaPct, y: state.sweepY, bands: g.sweep.bands },
    { kind: 'backdrop-wave', x: wl.x, w: wl.w, h: wl.h, rgb: wl.rgb, alphaPct: wl.alphaPct, lineFrm: state.lineFrm, ys: wl.tables.map((t) => wl.cy + t[state.lineFrm % wl.period]) },
  ];
  for (const cover of g.covers) draws.push({ kind: 'cover', bank: 'CMENU', ...cover });
  return draws;
}

/**
 * @param {MenuState} menu
 * @param {any} g
 * @param {number} cursor
 * @param {number} tab
 * @param {number} anim
 * @returns {MenuDrawOp[]}
 */
function menuOverviewDraws(menu, g, cursor, tab, anim) {
  /** @type {MenuDrawOp[]} */ const draws = [
    { kind: 'title-motion', sprite: 'GM_T', action: tab, cell: anim, anchor: g.titleMotion },
    { kind: 'strip', ...g.strip },
  ];
  for (let e = 0; e < g.stripEdges.count; e += 1) {
    draws.push({ kind: 'strip-edge', y: g.stripEdges.above - e, color: g.stripEdges.colors[e], alphaPct: g.stripEdges.alphaPct });
    draws.push({ kind: 'strip-edge', y: g.stripEdges.below + e, color: g.stripEdges.colors[e], alphaPct: g.stripEdges.alphaPct });
  }
  for (let i = 0; i < g.tabIcons.count; i += 1) {
    const x = g.tabIcons.x0 + g.tabIcons.step * i;
    const selected = i === cursor;
    /** @type {MenuDrawOp} */ const icon = { kind: 'tab-icon', bank: 'GMEM', child: selected ? g.tabIcons.childSelected(i) : g.tabIcons.childNormal(i), x, y: g.tabIcons.y };
    if (menu.selectPopup === true && i !== 1 && i !== 2) icon.alpha255 = rop2Change255Alpha(0x28);
    draws.push(icon);
    if (selected) draws.push({ kind: 'tab-mark', bank: 'CMENU', child: g.tabCurrentMark.child, x: x + g.tabCurrentMark.dx, y: g.tabIcons.y + g.tabCurrentMark.dy });
  }
  return draws;
}

/**
 * @param {boolean} overview
 * @param {string} tabKey
 * @param {MenuSnapshot} snap
 * @param {MenuExtra} extra
 * @returns {any}
 */
function resolveMenuMapExtra(overview, tabKey, snap, extra) {
  if (overview || tabKey !== 'map') return extra;
  return { ...extra, miniMapIdx: resolveMiniMapState(snap, extra).rawIdx };
}

/**
 * The strip/pill cursor and installed leaf: elem[0] is the STRIP/PILL
 * cursor; the leaf BODY renders from the installed element
 * (SelectTouchMenuList at 0x61bfc moves elem[0] first and GameMenu_select
 * swaps the element only on the equal second tap, so a mid-pair
 * screenshot shows the old leaf with the new pill marked). The overview
 * is the GameMenu root element (OnMsgOpen(-1)), NOT tab 0: tab 0 is the
 * item leaf (GameMenu_select elem 0 -> ItemMenu at 0x47480).
 * @param {MenuState} menu
 * @returns {Record<string, any>}
 */
function resolveMenuTabState(menu) {
  const cursor = Number.isInteger(menu.tab) ? menu.tab : 0;
  const tab = Number.isInteger(menu.installed) ? menu.installed : cursor;
  const overview = menu.overview === true;
  const anim = Math.max(0, menu.anim | 0);
  let sub = null;
  if (tab === 1 && (menu.sub === 'char-info' || menu.sub === 'char-dsc')) sub = menu.sub;
  else if (tab === 2 && menu.sub === 'keyword-dsc') sub = 'keyword-dsc';
  let tabKey = 'main';
  if (!overview) {
    if (sub !== null) tabKey = sub;
    else if (ROP2_TAB_KEYS[tab] !== undefined) tabKey = ROP2_TAB_KEYS[tab];
  }
  return { cursor, tab, overview, anim, sub, tabKey };
}

/**
 * The leaf up-pill chrome (GameMenu_drawUpSel at 0x47de0, called by the six
 * LEAF renders only): CharInfoMenu_Render at 0x2f438 and
 * KeywordDscMenu_Render at 0x5980c never draw the pill, CharMenu_Render
 * skips it for a short-menu leaf (`GameMenu_getQuick; bne`
 * at 0x2fd1c-0x2fd2c) and for the CharSelMenu transfer picker (at 0x2fd30,
 * _isCharMenu == 0); ItemMenu_Render at 0x58810 calls it from the browse
 * state (0) ONLY — the ItemPop, merge-pick and failure bands hide the
 * pill (at 0x586f8 / at 0x58818 / at 0x58828 / at 0x58794). Sys and NetMenu
 * replacements suppress it too (see describeRoP2MenuDraw).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushMenuUpChrome(draws, ctx) {
  const { menu, g, cursor, tabKey, sub, sysModal, netActive } = ctx;
  const itemBusy = tabKey === 'item' && (menu.itemState ?? (menu.popupOpen ? 1 : 0)) !== 0;
  const upSel = !sub && !(tabKey === 'char' && (menu.quick === true || menu.transferMode === true)) && !itemBusy && !sysModal && !netActive;
  if (!upSel) return;
  draws.push({ kind: 'up-pill', ...g.upPill });
  // drawUpSel @0x47de0 selects ONLY by swapping the icon child (0x47f64
  // moveq r7,#7 / 0x47f68 movne r7,#1, then +i): no current-tab mark blit
  // exists anywhere in the leaf chrome (child 4 is drawn by drawTitleIcon
  // @0x47d6c, the OVERVIEW function only — the old port copied the strip's
  // mark onto the pill and floated it at y -7).
  for (let i = 0; i < g.upTabIcons.count; i += 1) {
    const x = g.upTabIcons.x0 + g.upTabIcons.step * i;
    const selected = i === cursor; // elem[0] cursor, not the installed leaf
    /** @type {MenuDrawOp} */ const icon = { kind: 'up-tab-icon', bank: 'GMEM', child: selected ? g.upTabIcons.childSelected(i) : g.upTabIcons.childNormal(i), x, y: g.upTabIcons.y };
    // Over a select popup leaves other than 1/2 blit through DM_DrawEffect
    // at DM_change255Alpha(0x32) (@0x47f6c-0x47f30).
    if (menu.selectPopup === true && i !== 1 && i !== 2) icon.alpha255 = rop2Change255Alpha(0x32);
    draws.push(icon);
  }
}

/**
 * The installed leaf body (no title motion on a leaf: GameMenu_drawTitleIcon
 * at 0x47a9c has ONE caller, GameMenu_Render at 0x49920 — the root.
 * ItemMenu_Render at 0x586d8-0x586e4 is drawBack + drawSubMenuTitle + drawBg).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {void}
 */
function pushMenuLeafBody(draws, ctx) {
  const { menu, snap, content, g, extra, tabKey, mapExtra, sysModal, netActive, cursor, anim } = ctx;
  if (tabKey === 'item') { draws.push(...itemLeafDraws(menu, snap, content, g)); return; }
  if (tabKey === 'char') { draws.push(...charLeafDraws(menu, snap, content, g, extra)); return; }
  if (tabKey === 'char-info') {
    draws.push(...profileLeafDraws(menu, snap, content, g, extra));
    // CharInfoMenu_Render @0x2f438 calls CharInfoMenu_drawBg @0x2f440 before
    // GameMenu_drawSubMenuTitle @0x46e28 (@0x2f444) so SPR_GM_T covers tall portraits.
    draws.push({ kind: 'sub-title', sprite: 'GM_T', action: cursor, cell: anim, anchor: g.subTitle });
    return;
  }
  if (tabKey === 'keyword') { draws.push(...keywordLeafDraws(menu, snap, content, g, extra)); return; }
  if (tabKey === 'keyword-dsc') { draws.push(...keywordDscLeafDraws(menu, snap, content, g, extra)); return; }
  if (tabKey === 'char-dsc') { draws.push(...charDscLeafDraws(menu, content, extra)); return; }
  if (tabKey === 'map') { draws.push(...mapLeafDraws(menu, snap, content, g, mapExtra)); return; }
  if (tabKey === 'opt' && !netActive) { draws.push(...optMenuLeafDraws(menu, content, extra)); return; }
  if (tabKey === 'sys' && !sysModal) draws.push(...sysLeafDraws(menu, content, g));
}

/**
 * Whether a sys modal (QuitGame/HelpMenu) replaces the sys element
 * (installed via MainFrame_ElementAt at 0x45c2c/at 0x461d0): their renders
 * call drawBack + drawSubMenuTitle + overlay + drawCancel, never
 * drawUpSel or the SysMenu row renderer — so while a sys modal is active
 * the leaf up-pill/icons and the sys leaf rows are suppressed (the save
 * popup stays a genuine SysMenu_Render-tail overlay).
 * @param {MenuState} menu
 * @param {string} tabKey
 * @returns {boolean}
 */
function resolveMenuSysModal(menu, tabKey) {
  if (tabKey !== 'sys') return false;
  if (menu.quitConfirm?.v === 0 || menu.quitConfirm?.v === 1) return true;
  return menu.help != null;
}

/**
 * Notice, cancel band, map overlay and keyword-image hint — everything
 * after the modal overlays. Returns the suppressCancel flag the asset
 * gate reads (NetMenu_Render at 0x6b9e0 reaches drawCancel only for states
 * 4 and 6; see describeRoP2MenuDraw).
 * @param {MenuDrawOp[]} draws
 * @param {Record<string, any>} ctx
 * @returns {boolean}
 */
function pushMenuTailDraws(draws, ctx) {
  const { menu, snap, content, g, extra, overview, tabKey, sub, netActive, mapExtra } = ctx;
  if (menu.notice) draws.push({ kind: 'notice', text: String(menu.notice.text ?? ''), frame: { x: 40, y: 236, w: 160, h: 30 }, alphaPct: 90 });
  const suppressCancel = netActive && (menu.netmanage?.netState !== 4 && menu.netmanage?.netState !== 6);
  if (!suppressCancel) {
    draws.push({ kind: 'cancel-band', ...g.cancel.band });
    draws.push({ kind: 'cancel-label', bank: 'CMENU', ...g.cancel.label });
  }
  if (!overview && tabKey === 'map') {
    draws.push(...mapOverlayDraws(menu, snap, content, g, mapExtra));
  }
  if (!overview && sub === 'keyword-dsc') draws.push(...keywordDscImgHint(menu, content, extra));
  return suppressCancel;
}

/**
 * @param {MenuState} menu
 * @param {MenuSnapshot} snap
 * @param {MenuContent} content
 * @param {MenuExtra} [extra]
 * @returns {MenuPlan | null}
 */
export function describeRoP2MenuDraw(menu, snap, content, extra = {}) {
  if (!menu?.open) return null;
  const g = ROP2_MENU_GEOMETRY;
  const state = resolveMenuTabState(menu);
  const { cursor, tab, overview, sub, tabKey, anim } = state;
  const mapExtra = resolveMenuMapExtra(overview, tabKey, snap, extra);
  // QuitGame/HelpMenu REPLACE the sys element (installed via
  // MainFrame_ElementAt @0x45c2c/@0x461d0): their renders call drawBack
  // + drawSubMenuTitle + overlay + drawCancel, never drawUpSel or the
  // SysMenu row renderer — so while a sys modal is active the leaf
  // up-pill/icons and the sys leaf rows are suppressed (the save popup
  // stays a genuine SysMenu_Render-tail overlay).
  const sysModal = resolveMenuSysModal(menu, tabKey);
  // Likewise the NetMenu REPLACES the OptMenu element (OnStateMsgOpen
  // @0x476ac): states 4/6/20/23 suppress the opt rows/chrome too, plus
  // the sub-title strip, which they never draw.
  const netActive = tabKey === 'opt' && menu.netmanage != null;
  /** @type {MenuDrawOp[]} */ const draws = [];

  // GameMenu_drawBack @0x47fd4 in full (extra.back = a caller-owned state for
  // proofs; the live surfaces share ROP2_DRAW_BACK, the native globals).
  const globalFrame = extra.globalFrame ?? snap?.gameFrameCount;
  draws.push(...rop2DrawBackDraws(extra.back ?? ROP2_DRAW_BACK, globalFrame, extra.inGame ?? true));
  // drawSubMenuTitle @0x46ebc in-game: SPR_GM_T action = _gameMenu[0]
  // (`ldrsb r2,[r2]` @0x46ed8) — the pill cursor, which the CharSelMenu
  // transfer picker never moves off the item leaf (CharSelMenu_OnMsgOpen
  // @0x2fef8 writes no _gameMenu byte).
  // NetMenu states 4/6/20/23 never call drawSubMenuTitle (F-01).
  if (!overview && !netActive && tabKey !== 'char-info') draws.push({ kind: 'sub-title', sprite: 'GM_T', action: cursor, cell: anim, anchor: g.subTitle });

  if (overview) {
    draws.push(...menuOverviewDraws(menu, g, cursor, tab, anim));
  } else {
    pushMenuUpChrome(draws, { menu, g, cursor, tabKey, sub, sysModal, netActive });
    pushMenuLeafBody(draws, { menu, snap, content, g, extra, tabKey, mapExtra, sysModal, netActive, cursor, anim });
  }

  // The two-phase save popup paints over the leaf (SysMenu_Render @0x49be0
  // tail); the QuitGame 예/아니오 confirm and the HelpMenu REPLACE the sys
  // element instead (SM-01: their leaf rows/chrome are suppressed above).
  draws.push(...savePopupDraws(menu, content));
  draws.push(...quitConfirmDraws(menu, content));
  draws.push(...helpDraws(menu, content));
  draws.push(...netManageDraws(menu, content, extra));

  const suppressCancel = pushMenuTailDraws(draws, { menu, snap, content, g, extra, overview, tabKey, sub, netActive, mapExtra });

  return {
    kind: 'rop2-native-menu', tab, tabKey, sub, draws, anim,
    // NetMenu_Render @0x6b9e0 reaches the five GameMenu_drawCancel call
    // sites (0x6bc9c, 0x6be18, 0x6bf84, 0x6c324, 0x6c4a4) only for its
    // states 4 (@0x6bf54) and 6 (@0x6bf30 -> 0x6be18); the arms for 5
    // (0x6bf38), 7 (0x6bf14), 8 (0x6bf0c), 20 (0x6bda8), 23 (0x6bd50) and
    // 24 (0x6bcc0) end in drawOkCancel/drawOk/drawBox and branch back at
    // 0x6bca0 without a Cancel. The asset gate reads this flag instead of
    // requiring cancel ops that the owner deliberately does not draw.
    suppressCancel,
    leafMeta: {
      tabKey, sub, overview, sel: menu.sel | 0, cat: menu.cat | 0, kwTab: menu.kwTab | 0,
      subSel: menu.subSel | 0, dscSel: menu.dscSel | 0, popupOpen: Boolean(menu.popupOpen),
      saveStep: menu.saveStep | 0,
      quitConfirm: menu.quitConfirm ? { v: menu.quitConfirm.v | 0 } : null,
      help: menu.help ? { section: menu.help.section | 0, page: menu.help.page | 0 } : null,
    },
  };
}

/* Tab order (GameMenu_select @0x47438 case table, PC+8 = 0x4744c: elem -1 ->
 *  overview root via GameMenu_SetElementFunc @0x45ce4, elem 0..5 -> the six
 *  leaves below; elem 4 -> OptMenu_OnMsgOpen(1,0) @0x46d60, elem 5 ->
 *  SysMenu_OnMsgOpen @0x46204). The overview is NOT a 7th entry — it is the
 *  root element reached with OnMsgOpen(-1) (both native callers pass -1:
 *  mvn r0,#0 @0x3d45c EventMgr, @0x45048 KeyProc). */
export const ROP2_TAB_KEYS = Object.freeze(['item', 'char', 'keyword', 'map', 'opt', 'sys']);
export const ROP2_TAB_COUNT = 6; // GameMenu_OnMsgOpen @0x49ff4 strb #6 elem[1] @0x4a040 in EVERY path (mov r3,#6 @0x4a03c)

/** Bottom-band ownership while the menu owns the screen.
 *
 * The native frame dispatcher runs EXACTLY ONE element's Render callback:
 * `MainFrame_Render 0x5b80c` tail-calls `ldr pc,[r3]` on the single GOT slot
 * (base+0x968 = 0x8c6c0) that `MainFrame_ElementAt 0x5b980` overwrites. The
 * HUD band painters (quick-row icons, band fill, MENU child 12) are ONLY ever
 * called from `GameFrame_Render 0x45850` (drawUI 0x4585c, drawGameBotUI
 * 0x45860, drawUIBack 0x45874 -> drawQuickIcon 0x44324, MENU label 0x444c4),
 * i.e. while the GAMEFRAME element is current (`GameFrame_SetElementFunc
 * 0x432f4` registers it; GameMenu_Close 0x49940 tails straight back to it at
 * 0x4997c). `GameMenu_OnMsgOpen 0x4a01c` swaps in GameMenu_Render 0x49918,
 * and no menu Render (GameMenu/ItemMenu/CharMenu/KeywordMenu/OptMenu/
 * MiniMap/Quick/...) calls drawUIBack/drawGameBotUI/drawQuickIcon at all —
 * the ONLY call sites are GameFrame_Render, GameFrame_drawGameBotUI 0x44c08
 * and the EventMgr frame (EventMgr_drawTextFrame 0x3ca38 -> drawGameBotUI).
 * What occupies the bottom band in the menu state is the menu's own
 * `GameMenu_drawCancel 0x4738c`: band fill (0, 400-9, 240, 9) rgb 0x0E110C
 * alpha 0x50 (0x473ac..0x473d4) + IMG_CMENU child 6 ('BACK') at
 * (240-0xa, 400-5) anchor 0x24 -> box (212,390) (0x473d8..0x473fc). The rest
 * of the strip is bare letterbox black (ROP2_HUD_LETTERBOX_BANDS[1] =
 * (0,350,240,50); every room background is 220px tall inside the 52..348
 * viewport, so nothing else reaches y>=350).
 *
 * Therefore the port must NOT keep the idle HUD band pixels alive under the
 * translucent cancel band: the menu frame erases the bottom letterbox strip
 * and paints ONLY the cancel band + BACK label.
 */
export const ROP2_MENU_BOTTOM = Object.freeze({
  owner: 'menu', // dataset.rop2Band owner while a menu element holds the screen
  eraseBottom: Object.freeze({ x: 0, y: 350, w: 240, h: 50 }), // letterbox band; kills GameFrame band UI (fill + quick icons + MENU label)
  band: Object.freeze({ x: 0, y: 391, w: 240, h: 9 }), // drawCancel 0x473ac..0x473d4
  cancelLabel: Object.freeze({ child: 6, x: 212, y: 390, w: 18, h: 5 }), // 0x473d8..0x473fc (Gbm IMG_CMENU, anchor 0x24)
});

/** Honest band-ownership audit: while the menu is open the HUD band has NO
 *  idle label and NO quick-row icons (native single-owner dispatch above). */
/**
 * @param {boolean} menuOpen
 * @param {any} roomBandAudit
 * @returns {any}
 */
export function rop2MenuBandAudit(menuOpen, roomBandAudit) {
  if (!menuOpen) return roomBandAudit ?? null;
  return Object.freeze({
    owner: ROP2_MENU_BOTTOM.owner,
    band: { x: ROP2_MENU_BOTTOM.band.x, y: ROP2_MENU_BOTTOM.band.y, w: ROP2_MENU_BOTTOM.band.w, h: ROP2_MENU_BOTTOM.band.h },
    cancelLabel: { ...ROP2_MENU_BOTTOM.cancelLabel },
  });
}
