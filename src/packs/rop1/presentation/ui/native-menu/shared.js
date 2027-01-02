// @ts-check

export const NATIVE_MENU = {
  logical: { w: 240, h: 400 },
  note: { sprite: 's/RCNO', images: 's/RMNO', seq: 0, frame: 0, direction: 1, originX: 82, originY: 166 },
  dimmer: { alpha: 200 / 255 },
  tabs: { count: 5, iconX: 19, iconY0: 101, iconStep: 22, markerX: 17, markerY0: 97, titleX: 179, titleY: 89 },
  overviewTabTouch: { x: 4, w: 30, y0: 91, step: 22, h: 22 },
  leafTabTouch: { x: 13, w: 15, y0: 95, step: 22, h: 15 },
  /** Native leaf-strip rectangles (GMenuFrame_checkPointGameMenuIcon 0x3b2c8). */
  leafTabZones: [
    { x: 13, y: 95, w: 15, h: 15 },
    { x: 13, y: 117, w: 15, h: 15 },
    { x: 13, y: 139, w: 15, h: 15 },
    { x: 13, y: 161, w: 15, h: 15 },
    { x: 13, y: 183, w: 15, h: 15 },
  ],
  /** Approved ROP1-B209 (S05-T01): Pack 1 unions the drawn icon art (tabs 2/3). */
  leafTabZonesPack1: [
    { x: 13, y: 95, w: 15, h: 15 },
    { x: 13, y: 117, w: 15, h: 15 },
    { x: 13, y: 138, w: 15, h: 16 },
    { x: 12, y: 161, w: 16, h: 15 },
    { x: 13, y: 183, w: 15, h: 15 },
  ],
  overviewContent: { x: 67, y: 120, w: 130, h: 130 },
  /** Approved ROP1-B216 (S05-T09): per-preview union of the native 130x130
   * note target (GMenuFrame_checkPointGameMenuNote 0x3a914) and the drawn
   * preview edges; null keeps the native rectangle. */
  overviewContentRects: [
    { x: 63, y: 120, w: 134, h: 130 },
    { x: 67, y: 116, w: 130, h: 134 },
    { x: 64, y: 116, w: 133, h: 134 },
    null,
    null,
  ],
  cancelIcon: { record: 'c/RPT1', child: 9, x: 240, y: 400, w: 20, h: 20 },
  cancelTouch: { x: 188, y: 368, w: 50, h: 30 },
  bag: { cols: 5, rows: 3, count: 15, x0: 63, y0: 124, step: 22, touch: 19, nameX: 66, nameY: 209, nameCX: 117, nameCY: 214 },
  descFrame: { x: 1, y: 323, w: 238, h: 57 },
  descText: { x: 11, y: 332, w: 218 },
  popup: { x: 76, y: 177, w: 88, h: 46, cols: 2, rows: 2, shadowFrom: 77, shadowTo: 162, shadowY: 223 },
  // Approved ROP1-B217 (S05-T10): ItemPopupList_checkTouchPoint 0x4ba14
  // tests 26x11 at (85+44c,185+19r), but drawItemPopupList 0x4bc40..0x4bc5c
  // paints the selected p/RMGM[3] 36x6 underline at (98+44c,196+19r) anchor
  // 0x11, i.e. x 80+44c..115+44c, y 196+19r..201+19r. Pack 1 uses the union
  // of the label target and the complete underline; the four popup actions
  // never overlap each other. Packs 2-6 keep the native label rectangles.
  popupLabels: [
    { textId: 7, cx: 98, top: 185, rect: { x: 80, y: 185, w: 36, h: 17 }, nativeRect: { x: 85, y: 185, w: 26, h: 11 } },
    { textId: 8, cx: 142, top: 185, rect: { x: 124, y: 185, w: 36, h: 17 }, nativeRect: { x: 129, y: 185, w: 26, h: 11 } },
    { textId: 9, cx: 98, top: 204, rect: { x: 80, y: 204, w: 36, h: 17 }, nativeRect: { x: 85, y: 204, w: 26, h: 11 } },
    { textId: 10, cx: 142, top: 204, rect: { x: 124, y: 204, w: 36, h: 17 }, nativeRect: { x: 129, y: 204, w: 26, h: 11 } },
  ],
  transfer: { x: 68, y0: 120, step: 21, rowsPerPage: 5, nameX: 68, skillX: 128, sexX: 108, sexDY: 5, underlineX: 86, underlineDY: 10, touchW: 92, touchH: 11, scrollX: 175, scrollY: 117, scrollLen: 88 },
  quit: { x: 67, y0: 120, step: 20, rows: 4, textIds: [0, 1, 2, 3], underlineDY: 10, touchW: 50, touchH: 18 },
  /** Linked-text IDs reused by first-slice notices (t/RTGM bank 0). */
  textIds: {
    emptySlot: 5, bagName: 6,
    disasmOk: 11, combineOk: 12, combineFail: 13,
    combinePick: 14, combineCancel: 15, combineImpossible: 16, disasmImpossible: 17,
  },
};

export function slotPos(/** @type {any} */ slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= 15) throw new RangeError(`native-menu: bad slot ${String(slot)}`);
  return { x: NATIVE_MENU.bag.x0 + 22 * (slot % 5), y: NATIVE_MENU.bag.y0 + 22 * Math.floor(slot / 5) };
}

// Approved ROP1-B136 (S08-01): native MainFrame_isPointInZone 0x4db3c
// accepts both edges; the port uses strict upper bounds so menu zones
// match their drawn art.
export function slotAt(/** @type {any} */ x, /** @type {any} */ y) {
  for (let s = 0; s < 15; s++) {
    const p = slotPos(s);
    if (x >= p.x && x < p.x + NATIVE_MENU.bag.touch && y >= p.y && y < p.y + NATIVE_MENU.bag.touch) return s;
  }
  return -1;
}

// Approved ROP1-B136 (S08-01): strict upper bounds (MainFrame_isPointInZone 0x4db3c).
// Approved ROP1-B217 (S05-T10): Pack 1 uses the composite label/underline
// rectangle; packs 2-6 keep the native 26x11 label rectangle.
export function popupAt(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ packId = null) {
  for (let i = 0; i < 4; i++) {
    const r = packId === 1 ? NATIVE_MENU.popupLabels[i].rect : NATIVE_MENU.popupLabels[i].nativeRect;
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i;
  }
  return -1;
}

// Approved ROP1-B136 (S08-01): strict upper bounds (MainFrame_isPointInZone 0x4db3c).
export function transferRowAt(/** @type {any} */ y, /** @type {any} */ packId = null) {
  for (let r = 0; r < 5; r++) {
    const zone = transferRowZone(r, packId);
    if (y >= zone.y && y < zone.y + zone.h) return r;
  }
  return -1;
}

/**
 * Approved ROP1-B215 (S05-T08) / ROP1-B221 (S05-V01): the transfer chooser
 * uses the same CharMenu_drawChar/CharMenu_drawBg composite as the ordinary
 * character list (sex 5x9 at 108,rowY+5; selected 36x6 underline x68..103 at
 * rowY+10..+15; job label ink to x170). Pack 1: x68..170 (103) by
 * rowY-4..rowY+15 (20). Packs 2-6 keep the native 92x11 row.
 */

export function transferRowZone(/** @type {any} */ r, /** @type {any} */ packId = null) {
  if (!Number.isInteger(r) || r < 0 || r >= 5) throw new RangeError(`native-menu: bad transfer row ${String(r)}`);
  const y = NATIVE_MENU.transfer.y0 + NATIVE_MENU.transfer.step * r;
  if (packId === 1) return Object.freeze({ x: NATIVE_MENU.transfer.x, y: y - 4, w: 103, h: 20 });
  return Object.freeze({ x: NATIVE_MENU.transfer.x, y, w: NATIVE_MENU.transfer.touchW, h: NATIVE_MENU.transfer.touchH });
}

// Approved ROP1-B209 (S05-T01): the leaf strip keeps the native 15x15 zones
// at x13,y95+22t (GMenuFrame_checkPointGameMenuIcon 0x3b2c8 ->
// MainFrame_checkPointSelectList 0x4dd04 13,iconY-6,15,15,22,5), but
// GMenuFrame_drawNoteBg 0x3ade0 centres p/RMNI child2 (10x14) at 19,145 and
// child3 (14x13) at 19,167: the drawn top row y138 of the Keywords icon and
// the drawn left column x12 of the Options icon fall outside. Pack 1 grows
// exactly those two zones to the union with the drawn art (never shrinks);
// tabs 0/1/4 and packs 2-6 keep the native 15x15 strip.
export function leafTabZone(/** @type {any} */ tab, /** @type {any} */ packId = 1) {
  if (!Number.isInteger(tab) || tab < 0 || tab >= 5) throw new RangeError(`native-menu: bad leaf tab ${String(tab)}`);
  const zones = packId === 1 ? NATIVE_MENU.leafTabZonesPack1 : NATIVE_MENU.leafTabZones;
  return zones[tab];
}

// Approved ROP1-B136 (S08-01): strict upper bounds on the leaf strip.
// Shared row remains first-hit; Approved ROP1-B209 (S05-T01) grows the two
// leaf zones named above for Pack 1 only.
export function leafTabAt(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ packId = 1) {
  for (let i = 0; i < 5; i++) {
    const t = leafTabZone(i, packId);
    if (x >= t.x && x < t.x + t.w && y >= t.y && y < t.y + t.h) return i;
  }
  return -1;
}

// Approved ROP1-B136 (S08-01): strict upper bounds; the shared row of two
// adjacent icons now belongs to the next icon (GMenuFrame_checkTouchPoint
// 0x3b368 -> Menu_ProcessTouchMenuList 0x51c64, first hit wins).
// Approved ROP1-B165 (S10-03, Pack 1 only): the choice-reference overview
// paints the ordinary 30x22 icon list and 130x130 preview (GMenuFrame_Render
// 0x3b484) but the APK only tests the 15x15 leaf strip
// (GMenuFrame_checkTouchPoint 0x3b39c..0x3b3e0 -> MainFrame_checkPointSelectList
// 0x4dd04 13,95,15,15,22,5); the improved Pack-1 port accepts the ordinary
// overview tab zones for tabs 1/2. Packs 2-6 keep the old leaf strip.
export function overviewTabAt(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ choiceRef = false, /** @type {any} */ packId = 1) {
  for (let i = 0; i < 5; i++) {
    // GMenuFrame_checkTouchPoint 0x3b39c..0x3b3e0 accepts only rows 1/2
    // during a choice (bag0/options3/quit4 stay locked either way).
    if (choiceRef && i !== 1 && i !== 2) continue;
    const t = choiceRef && packId !== 1 ? NATIVE_MENU.leafTabTouch : NATIVE_MENU.overviewTabTouch;
    if (x >= t.x && x < t.x + t.w && y >= t.y0 + 22 * i && y < t.y0 + 22 * i + t.h) return i;
  }
  return -1;
}

// Approved ROP1-B136 (S08-01): strict upper bounds; MainFrame_checkPointCancel
// 0x4dc94 declares the native 50x30 zone (188,368).
export function inCancel(/** @type {any} */ x, /** @type {any} */ y) {
  const c = NATIVE_MENU.cancelTouch;
  return x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h;
}

// Approved ROP1-B136 (S08-01): strict upper bounds; GMenuFrame_checkPointGameMenuNote
// 0x3a914 declares the native 0x82 x 0x82 note zone.
// Approved ROP1-B147 (S08-01): the APK's unreset note-hit point is handled again by the char tab's scroll halves and moves the tab highlight; the port handles the note hit once.
// Approved ROP1-B216 (S05-T09): the app draws the bag / character / keyword
// previews from origins that reach left of / above the native note target
// (ItemMenu_drawBg 0x4afb0 boxes at 63,124; CharMenu_drawChar sex at 103,116;
// KeywordMenu_drawTab icons at 98,116 and base icons at 66,138). Pack 1
// passes the visible tab and uses the union with those drawn edges; the
// no-argument default keeps the native rectangle for packs 2-6 and for
// callers that do not know the preview tab.
export function overviewContentRect(/** @type {any} */ tab = null) {
  if (Number.isInteger(tab) && tab >= 0 && tab < NATIVE_MENU.overviewContentRects.length) {
    return NATIVE_MENU.overviewContentRects[tab] ?? NATIVE_MENU.overviewContent;
  }
  return NATIVE_MENU.overviewContent;
}

export function inOverviewContent(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ tab = null) {
  const c = overviewContentRect(tab);
  return x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h;
}

/** Native empty slot: trailing -1 sentinels as well as host null holes. */
export function isEmptyType(/** @type {any} */ type) {
  return type === null || type === undefined || type === -1;
}
