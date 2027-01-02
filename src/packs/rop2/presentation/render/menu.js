// @ts-check
/* RoP2 (game pack 2) NATIVE game-menu painter — the notebook the guest
 *  binary draws for `GameMenu_Render 0x49918` and its leaves.
 *
 * Pure plan + paint, no DOM: `describeRoP2MenuDraw` freezes the exact op list
 * the native draw order would produce, `validateRoP2MenuAssets` fails closed
 * when any raster is missing, `paintRoP2Menu` replays the plan. Every number
 * is cited to an address in assets/guest/libroomofprey2.arm32 (symbols
 * .analysis/rop2/native/guest-symbols2.json); leaf geometry re-verified
 * against the binary by the leaves pass (frames .data/.bss + disasm).
 *
 * Native draw order per leaf (steps 25 of the leaves spec):
 *   Item: drawBack -> sub-title -> drawBg(grid cells, name box, dsc) ->
 *     CURSOR (ItemMenu_Render, only when the popup is closed) -> popup ->
 *     cancel band/label.
 *   Keyword: drawBack -> sub-title -> up-pill tabs -> drawBg(cells art ->
 *     category tab strip -> page scrollbar -> footer modes) -> cancel.
 *   Char list: drawBack -> sub-title -> up pills -> drawBg(row pills +
 *     centred texts + scrollbar) -> cancel.  OK opens the PROFILE page
 *     (CharMenu_KeyPressed 0x2fc74 -> CharInfoMenu_OnMsgOpen 0x2f53c).
 *   Profile: band, portrait, label strips + separators, sex icon, field
 *     texts, profile grid, footer box + numbered title, cancel.
 *   Minimap: frame, room title, 5 floor buttons, cancel, THEN highlight
 *     rect + floor map sprite (skipped when _cSprMiniMap[0]==0 or floor==5,
 *     MiniMap_Render 0x497fc..0x49820).
 *
 * Text banks (the leaves pass fix): GameMenu_LoadRes 0x4a1e0 loads t/T_GM as
 * bank 1 and MenuFrame_LoadMenuRes 0x63b64 loads t/T_MAINM as bank 4, so
 * Text_getText(1,n)=T_GM[n], Text_getText(4,n)=T_MAINM[n]. The old port routed
 * every leaf id through T_GM; T_MAINM[19] '미입수 키워드' (keyword unseen label,
 * KeywordMenu_drawBg 0x5a220 / KeywordDscMenu_drawText 0x5966c) now reads bank 4.
 *
 * HEIGHT_HAN (spec UNKNOWN) resolved: .bss @0x8d18ec takes its runtime value
 * from the HF_Initialize rows argument (onStartApp 0x2e6cc/0x2e6e4 push #0xb,
 * stored @0x52e48) = 11 = ROPE2_NATIVE_METRICS.koreanRows, so the keyword
 * footer category line sits at 355 + 11 + 5 = 371.
 * Minimap rect tables (spec UNKNOWN) resolved: int16 arrays read out of .data
 * at 0x8d344/0x8d390/0x8d3dc/0x8d428 (37 rooms + 0 terminator) and the
 * _iMapIdx floor-boundary bytes {6,13,20,29,36} at 0x8d474.
 *
 * ALPHA DOMAINS (.analysis/rop2/spec-port/_alpha-scales.md): every raster
 * alpha in this file flows through the shared guard src/render/rop2/
 * alpha-domains.js. Percent-domain values (DM_FillRectAlphaRGB @0x33d14 /
 * FillRoundRectRGB @0x36fb8 / the MenuFrame sel-rect/popup/edge helpers) live
 * in `*Pct` fields (integers 0..100 — 0x50 PERCENT = 80%, NOT 0x50/0xff);
 * byte-domain values (GM_DrawEffect @0x4bee8) live in `*255` fields. The
 * backdrop is DM_FillRectBlendingRGB @0x33a68 blend-MODE 3 (not an alpha at
 * all) followed by 1px white scanlines every 3px at PERCENT 10.
 */

export {
  ROP2_MENU_LCD,
  ROP2_MENU_BANKS,
  ROP2_TEXT_BANK_TGM,
  ROP2_TEXT_BANK_TMAINM,
  ROP2_MENU_GEOMETRY,
  ROP2_LEAF_GEOMETRY,
} from './menu/geometry.js';
export {
  rop2Text,
  rop2MenuText,
  hfWidth,
  hfAnchorX,
  createMenuElement,
  setMenuPage,
  menuCurPage,
  menuStartIdx,
  menuEntriesOnPage,
  menuLinePerPage,
  menuMaxLine,
  menuShiftRow,
  menuShiftCurSel,
} from './menu/element.js';
export { rop2DscFurniture, dscPages } from './menu/profile-dsc-leaf.js';
export { rop2HelpPageLines } from './menu/net-help-leaf.js';
export {
  createRoP2DrawBackState,
  ROP2_DRAW_BACK,
  rop2DrawBackOpen,
  rop2DrawBackStep,
  rop2DrawBackDraws,
  describeRoP2MenuDraw,
  ROP2_TAB_KEYS,
  ROP2_TAB_COUNT,
  ROP2_MENU_BOTTOM,
  rop2MenuBandAudit,
} from './menu/describe.js';
export { validateRoP2MenuAssets } from './menu/validate.js';
export { paintRoP2MenuSelRect, paintRoP2BackdropBlend565 } from './menu/paint-context.js';
export { paintRoP2Menu } from './menu/paint-ops-b.js';
