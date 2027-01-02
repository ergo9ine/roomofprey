// @ts-check
/**
 * Native notebook paint (first slice, repaired) on the 240x400 logical
 * framebuffer.
 *
 * Pure plan builder + synchronous canvas painter. The painter uses ONLY
 * Renderer primitives (drawAnchored/drawSpriteParts/drawRunText) plus
 * direct ctx rects for the contract's exact fills/borders, with the
 * recovered bitmap font (never CSS/system fonts). All coordinates are
 * logical 240x400 pixels.
 *
 * Native draw order (ItemMenu_Render 0x4b138/13c/174): bag
 * background/description -> cursor marker -> cancel -> action popup.
 * Overview paints the 15-slot preview + nameplate + RTGM6 description
 * with NO leaf cursor. The transfer chooser replaces bag contents while
 * retaining the item tab/title. Popup border spans x76..163/y177..222
 * with a separate shadow line (77,223)..(162,223).
 */
import { NATIVE_MENU, slotPos } from '../ui/native-menu.js';
import { commonNoticeFrame } from './native-common-notice.js';
import { paintNativeAlphaRect } from '../../../../platform/classic/native-alpha.js';
import { layoutText, drawLaidOutPage } from '../../../../platform/classic/text.js';

/**
 * Shared common-notice op (exact text + caller-proven frame width).
 * @param {any} ops
 * @param {any} menu
 * @returns {void}
 */
function pushMenuCommonNotice(ops, menu) {
  if (!menu.notice) return;
  ops.draws.push({
    op: 'common-notice', text: menu.notice, frame: { ...commonNoticeFrame(menu.noticeWidth) },
  });
}

/**
 * Notebook chrome: dimmer, notebook sprite, five tab icons, marker,
 * and the tab title (help secondary uses marker child2 / heading 5).
 * @param {any} ops
 * @param {any} menu
 * @param {any} activeSecondary
 * @returns {void}
 */
function pushMenuHeaderDraws(ops, menu, activeSecondary) {
  const markerChild = activeSecondary ? 2 : (menu.leaf ? 2 : 0);
  const titleChild = activeSecondary?.kind === 'help' ? 5 : menu.tab;
  ops.draws.push({ op: 'dimmer', alpha: NATIVE_MENU.dimmer.alpha });
  ops.draws.push({
    op: 'notebook', sprite: NATIVE_MENU.note.sprite, images: NATIVE_MENU.note.images,
    seq: 0, frame: 0, direction: 1, x: 82, y: 166, parts: 81,
  });
  for (let i = 0; i < 5; i++) {
    ops.draws.push({ op: 'tab-icon', child: i + (i === menu.tab ? 5 : 0), x: 19, y: 101 + 22 * i, anchor: 0x12 });
  }
  ops.draws.push({ op: 'tab-marker', child: markerChild, x: 17, y: 97 + 22 * menu.tab, anchor: 0x11 });
  ops.draws.push({ op: 'tab-title', child: titleChild, x: 179, y: 89, anchor: 0x21 });
}

/**
 * Transfer-chooser rows + scrollbar + cancel (item leaf only).
 * @param {any} ops
 * @param {any} menu
 * @param {any} extra
 * @returns {void}
 */
function pushMenuTransferDraws(ops, menu, extra) {
  const list = Array.isArray(extra.transferList) ? extra.transferList : [];
  const page = list.slice(menu.transferPage * 5, menu.transferPage * 5 + 5);
  page.forEach(/** @type {(entry: any, r: any) => void} */ ((entry, r) => {
    const rowY = 120 + 21 * r;
    ops.draws.push({
      op: 'transfer-row', row: entry.row, profile: entry.profile, index: menu.transferPage * 5 + r,
      nameX: 68, skillX: 128, rowY, selected: (menu.transferPage * 5 + r) === (menu.transferPage * 5 + menu.transferSel),
    });
  }));
  const pages = Math.max(1, Math.ceil(list.length / 5));
  if (pages > 1) {
    ops.draws.push({
      op: 'scrollbar', x: 175, y: 117, len: 88,
      totalPages: pages, currentPage: menu.transferPage + 1,
    });
  }
  // CharSelMenu_Render order: drawBack, CharMenu_drawBg(1), common
  // cancel last. The cancel icon is required in transfer mode too.
  ops.draws.push({ op: 'cancel', child: 9, x: 240, y: 400, anchor: 0x24 });
}

/**
 * Fifteen-slot item bag grid (+ icons). Returns the slots array.
 * @param {any} ops
 * @param {any} menu
 * @param {any} snap
 * @param {any} extra
 * @returns {any}
 */
function pushMenuSlotDraws(ops, menu, snap, extra) {
  const slots = Array.isArray(snap?.inventory) ? snap.inventory : [];
  for (let s = 0; s < 15; s++) {
    const raw = s < slots.length ? slots[s] : -1;
    const empty = raw === null || raw === undefined || raw === -1;
    const p = slotPos(s);
    const mergeSel = extra.mergeFirst === s;
    ops.draws.push({ op: 'slot', slot: s, x: p.x, y: p.y, child: mergeSel ? 5 : 4, anchor: 9 });
    if (!empty) ops.draws.push({ op: 'slot-icon', slot: s, itemType: raw, cx: p.x + 9, cy: p.y + 9, anchor: 0x12 });
  }
  return slots;
}

/**
 * Selected-slot nameplate/name/description/marker/cancel draws.
 * @param {any} ops
 * @param {any} menu
 * @param {any} slots
 * @param {any} extra
 * @returns {void}
 */
function pushMenuSelectedDraws(ops, menu, slots, extra) {
  ops.draws.push({ op: 'nameplate', child: 6, x: 66, y: 209, anchor: 9 });
  const selRaw = menu.bagSel < slots.length ? slots[menu.bagSel] : -1;
  const selEmpty = selRaw === null || selRaw === undefined || selRaw === -1;
  ops.draws.push({
    op: 'name', slot: menu.bagSel, itemType: selEmpty ? null : selRaw,
    cx: 117, y: 214, empty: selEmpty, preview: menu.leaf !== true,
  });
  ops.draws.push({ op: 'desc-frame', ...NATIVE_MENU.descFrame });
  ops.draws.push({
    op: 'desc-text', slot: menu.bagSel, itemType: selEmpty ? null : selRaw,
    overview: menu.leaf !== true, ...NATIVE_MENU.descText,
  });
  // Native order: cursor marker, then cancel, then the action popup.
  if (menu.leaf === true) {
    const p = slotPos(menu.bagSel);
    const mergeSel = extra.mergeFirst === menu.bagSel;
    ops.draws.push({ op: 'slot-marker', slot: menu.bagSel, x: p.x, y: p.y, child: mergeSel ? 2 : 1, anchor: 9 });
  }
  ops.draws.push({ op: 'cancel', child: 9, x: 240, y: 400, anchor: 0x24 });
}

/**
 * Action popup frame + four labels (open leaf only).
 * @param {any} ops
 * @param {any} menu
 * @param {any} extra
 * @returns {void}
 */
function pushMenuPopupDraws(ops, menu, extra) {
  if (!(menu.popupOpen === true && menu.leaf === true)) return;
  ops.draws.push({ op: 'popup-frame', ...NATIVE_MENU.popup });
  for (let i = 0; i < 4; i++) {
    const L = NATIVE_MENU.popupLabels[i];
    ops.draws.push({
      op: 'popup-label', index: i, textId: L.textId, cx: L.cx, top: L.top,
      selected: menu.popupSel === i, disabled: i === 3 && extra.transferDisabled === true,
    });
  }
}

/**
 * Item-tab bag content: slots, selected details, popup, common notice.
 * @param {any} ops
 * @param {any} menu
 * @param {any} snap
 * @param {any} extra
 * @returns {void}
 */
function pushMenuBagDraws(ops, menu, snap, extra) {
  const slots = pushMenuSlotDraws(ops, menu, snap, extra);
  pushMenuSelectedDraws(ops, menu, slots, extra);
  pushMenuPopupDraws(ops, menu, extra);
  // Common notices ride the shared owner/compositor path on every tab
  // (see native-common-notice-contract.md): the op carries the exact
  // text plus its caller-proven frame width (bank/id/kind intent, never
  // guessed from the string). The base painter below skips it; the
  // composed commit paints it LAST above its current owner.
  pushMenuCommonNotice(ops, menu);
}

/**
 * Quit-tab rows (overview) or the plain cancel for other non-item tabs.
 * @param {any} ops
 * @param {any} menu
 * @returns {void}
 */
function pushMenuQuitDraws(ops, menu) {
  if (menu.tab === 4 && menu.leaf !== true) {
    for (let i = 0; i < 4; i++) {
      ops.draws.push({ op: 'quit-row', index: i, textId: NATIVE_MENU.quit.textIds[i], x: 67, y: 120 + 20 * i, selected: false });
    }
    ops.draws.push({ op: 'cancel', child: 9, x: 240, y: 400, anchor: 0x24 });
  } else if (menu.tab !== 0) {
    ops.draws.push({ op: 'cancel', child: 9, x: 240, y: 400, anchor: 0x24 });
  }
}

/**
 * Pure notebook draw plan. Explicit active-secondary presentation
 * (read-only, never mutates logical menu.tab/menu.leaf): any live
 * secondary leaf/detail owns the screen, so overview content stays
 * suppressed. Native GMenuFrame_drawNote(5)/drawNoteBg flag0 uses
 * outer-tab icons/marker position with marker child2 and heading
 * argument5 for Help; other leaves keep the original tab heading.
 * Five tab icons only, never a sixth tab. Future A overview previews
 * must also stay suppressed while this is active.
 * @param {any} menu
 * @param {any} snap
 * @param {any} catalogs
 * @param {any} [extra]
 * @returns {any}
 */
export function describeNativeMenuDraw(menu, snap, catalogs, extra = {}) {
  void catalogs;
  if (!menu?.open) return null;
  const activeSecondary = extra?.activeSecondary ?? null;
  /** @type {any} */
  const ops = {
    kind: 'native-notebook', tab: menu.tab, leaf: menu.leaf, draws: [],
    secondary: activeSecondary ? { active: true, kind: activeSecondary.kind ?? null } : null,
  };
  pushMenuHeaderDraws(ops, menu, activeSecondary);
  if (activeSecondary) {
    ops.draws.push({ op: 'cancel', child: 9, x: 240, y: 400, anchor: 0x24 });
    pushMenuCommonNotice(ops, menu);
    return ops;
  }
  // Transfer chooser rows paint only inside the item leaf:
  // GMenuFrame_OnMsgGameMenu 0x3b2b8 re-Initializes on a tab-icon
  // switch and discards the CharSelMenu owner, so the overview never
  // shows chooser rows.
  if (menu.tab === 0 && menu.leaf === true && extra.transferOpen === true) {
    pushMenuTransferDraws(ops, menu, extra);
  } else if (menu.tab === 0) {
    pushMenuBagDraws(ops, menu, snap, extra);
  }
  pushMenuQuitDraws(ops, menu);
  // Common save/acknowledgement notice path: the exact text (e.g.
  // RTGM29/30 from QuitMenu save) paints on every tab — including tab4 —
  // through the same shared owner/compositor op, never as an invisible
  // queue or a status-only substitute.
  if (menu.notice && menu.tab !== 0) {
    pushMenuCommonNotice(ops, menu);
  }
  return ops;
}

/**
 * @param {any} ops
 * @param {any} name
 * @returns {boolean}
 */
function hasMenuDrawOp(ops, name) {
  for (const d of ops.draws) {
    if (d.op === name) return true;
  }
  return false;
}

/**
 * @param {any} ops
 * @param {any} name
 * @returns {any}
 */
function findMenuDrawOp(ops, name) {
  for (const d of ops.draws) {
    if (d.op === name) return d;
  }
  return undefined;
}

/**
 * @param {any} list
 * @returns {boolean}
 */
function arrayHasNullChild(list) {
  for (const c of list) {
    if (c === null || c === undefined) return true;
  }
  return false;
}

/**
 * @param {any} assets
 * @param {any} name
 * @param {any} min
 * @returns {boolean}
 */
function menuGroupComplete(assets, name, min) {
  const g = assets?.[name];
  if (!Array.isArray(g) || g.length < min) return false;
  return !arrayHasNullChild(g);
}

/**
 * @param {any} missing
 * @param {any} assets
 * @param {any} name
 * @param {any} min
 * @returns {void}
 */
function collectMissingMenuGroup(missing, assets, name, min) {
  if (!menuGroupComplete(assets, name, min)) missing.push(name);
}

/**
 * @param {any} missing
 * @param {any} ops
 * @param {any} assets
 * @returns {void}
 */
function collectMissingMenuIcons(missing, ops, assets) {
  const rmi = assets?.rmi;
  /** @type {any[]} */
  const types = [];
  for (const d of ops.draws) {
    if (d.op === 'slot-icon') types.push(d.itemType);
  }
  if (!Array.isArray(rmi) || types.some(/** @type {(t: any) => boolean} */ ((t) => rmi[t] === null || rmi[t] === undefined))) {
    missing.push('p/RMI');
  }
}

/**
 * Required original art for a plan. Throws a clear diagnostic listing
 * the missing groups; the caller must preserve the previous frame and
 * never report such a menu as painted. Guessed fallback rectangles and
 * silent omissions are not permitted.
 * @param {any} ops
 * @param {any} assets
 * @returns {boolean}
 */
export function validateNativeMenuAssets(ops, assets) {
  if (!ops) throw new TypeError('native-menu paint: ops required');
  /** @type {any[]} */
  const missing = [];
  const needsSlots = hasMenuDrawOp(ops, 'slot');
  const needsIcons = hasMenuDrawOp(ops, 'slot-icon');
  const needsTransfer = hasMenuDrawOp(ops, 'transfer-row');
  const needsPopup = hasMenuDrawOp(ops, 'popup-frame') || hasMenuDrawOp(ops, 'popup-label');
  if (!Array.isArray(assets?.noteImages) || arrayHasNullChild(assets.noteImages)) missing.push('s/RMNO');
  if (!Array.isArray(assets?.noteParts) || assets.noteParts.length !== 81) missing.push('s/RCNO(seq0/dir1,81parts)');
  collectMissingMenuGroup(missing, assets, 'rmni', 10);
  const titleOp = findMenuDrawOp(ops, 'tab-title');
  collectMissingMenuGroup(missing, assets, 'rmnt', (titleOp?.child ?? ops.tab) + 1);
  if (needsSlots || needsPopup || needsTransfer) collectMissingMenuGroup(missing, assets, 'rmgm', 7);
  if (needsIcons) collectMissingMenuIcons(missing, ops, assets);
  if (needsTransfer) collectMissingMenuGroup(missing, assets, 'rmgc', 8);
  collectMissingMenuGroup(missing, assets, 'rpt1', 10);
  if (!hasMenuDrawOp(ops, 'cancel')) missing.push('cancel');
  if (missing.length > 0) {
    throw new Error(`native menu art unavailable: ${missing.join(', ')}`);
  }
  return true;
}

/**
 * Anchored-image draw ops resolve through these asset groups;
 * slot-icon is special (rmi by itemType at cx/cy).
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function paintMenuAnchoredOp(bag, d) {
  if (d.op === 'slot-icon') {
    bag.renderer.drawAnchored(bag.assets.rmi[d.itemType], d.cx, d.cy, d.anchor, 1);
    return;
  }
  const group = /** @type {any} */ (MENU_ANCHORED_GROUPS)[d.op];
  bag.renderer.drawAnchored(bag.assets[group][d.child], d.x, d.y, d.anchor, 1);
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function paintMenuNameOp(bag, d) {
  // GMenuFrame_Render 0x3b4fc calls ItemMenu_drawBg(0) for the
  // overview: drawItemNameBox 0x4ae60 returns after the RMGM[6]
  // plate when the flag is 0 (0x4aea0..0x4aeac), so the preview
  // nameplate stays empty and the name paints in the leaf only.
  if (!d.empty && d.preview !== true && bag.texts.itemName) {
    bag.renderer.drawRunText(bag.texts.itemName(d.itemType), d.cx, d.y, '#fff', 'center');
  }
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function paintMenuDescFrameOp(bag, d) {
  const ctx = bag.ctx;
  if (bag.nativeAlpha) {
    // Pack1 GMenuFrame_drawDscBoxFrame composes black150 on the dimmed surface.
    paintNativeAlphaRect(ctx, d, 150);
  } else {
    ctx.globalAlpha = 150 / 255;
    ctx.fillStyle = '#000';
    ctx.fillRect(d.x, d.y, d.w, d.h);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgb(170,170,170)';
  ctx.lineWidth = 1;
  ctx.strokeRect(d.x + 0.5, d.y + 0.5, d.w - 1, d.h - 1);
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
/**
 * @param {any} d
 * @param {any} t
 * @returns {any}
 */
function resolveMenuDescText(d, t) {
  if (d.overview) return t.bagName ?? '';
  if (d.itemType === null || d.itemType === undefined) return t.emptySlot ?? '';
  return t.itemDsc ? t.itemDsc(d.itemType) : '';
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function paintMenuDescTextOp(bag, d) {
  const { renderer, ctx, assets, texts: t, nativeAlpha } = bag;
  const text = resolveMenuDescText(d, t);
  if (!text || !renderer.font) return;
  if (!nativeAlpha) {
    try { renderer.drawRunText(String(text).slice(0, 64), d.x, d.y, '#fff', 'left'); } catch { /* expected: keep frame */ }
    return;
  }
  // GMenuFrame_drawDscBoxFrameText 0x3abe0..3ac20 passes
  // width218 to HF_DrawText3 / ItemData_DrawText3. The native
  // call draws the full source, including its line controls.
  // The existing nativeAlpha option selects the pack1 painter.
  const raw = String(text);
  const laid = layoutText(raw, {
    font: renderer.font, width: d.w, maxLines: raw.length + 1,
    iconDrawWidths: assets.rpt1.map(/** @type {(art: any) => any} */ ((art) => art.width ?? art.w)),
  });
  drawLaidOutPage(ctx, renderer.font, laid.pages[0], d.x, d.y, {
    drawIcon: /** @type {(iconCtx: any, index: any, ix: any, iy: any) => void} */ ((iconCtx, index, ix, iy) => {
      renderer.drawAnchored(assets.rpt1[index], ix, iy, 9, 1);
    }),
  });
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function paintMenuPopupFrameOp(bag, d) {
  const ctx = bag.ctx;
  ctx.fillStyle = 'rgb(221,223,218)';
  ctx.fillRect(d.x, d.y, d.w, d.h);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1;
  // DM_DrawRectRGB subtracts 1: border x76..163/y177..222.
  ctx.strokeRect(d.x + 0.5, d.y + 0.5, d.w - 1, d.h - 1);
  // Separate shadow line: all 86 inclusive opaque black pixels
  // (77,223)..(162,223) as one exact integer raster, never a
  // half-covered stroked line.
  ctx.fillStyle = '#000';
  ctx.fillRect(
    NATIVE_MENU.popup.shadowFrom, NATIVE_MENU.popup.shadowY,
    NATIVE_MENU.popup.shadowTo - NATIVE_MENU.popup.shadowFrom + 1, 1,
  );
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function paintMenuPopupLabelOp(bag, d) {
  const { renderer, assets, texts: t } = bag;
  const label = t.uiText ? t.uiText(d.textId) : '';
  const color = d.disabled ? 'rgb(117,117,117)' : '#000';
  if (label && renderer.font) {
    try { renderer.drawRunText(label, d.cx, d.top, color, 'center'); } catch { /* expected: keep frame */ }
  }
  if (d.selected) {
    renderer.drawAnchored(assets.rmgm[3], d.cx, d.top + 11, 0x11, 1);
  }
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function paintMenuTransferRowOp(bag, d) {
  const { renderer, assets, texts: t, nativeAlpha } = bag;
  const entry = assets.transferEntries?.[d.index] ?? null;
  const name = entry?.name ?? t.profileName?.(d.profile) ?? '';
  const skill = entry?.skill ?? '';
  // CharMenu_drawBg@2f894: mode1 state2 rows use the native red pen.
  const color = nativeAlpha && entry?.state === 2 ? 'rgb(206,52,33)' : 'rgb(65,65,65)';
  if (renderer.font) {
    try {
      if (name) renderer.drawRunText(String(name), d.nameX, d.rowY, color, 'left');
      if (skill) renderer.drawRunText(String(skill), d.skillX, d.rowY, color, 'left');
    } catch { /* expected: keep frame */ }
  }
  const sexArt = entry?.sexArt ?? null;
  if (sexArt) renderer.drawAnchored(sexArt, 108, d.rowY + 5, 0x24, 1);
  if (d.selected) {
    renderer.drawAnchored(assets.rmgm[3], 86, d.rowY + 10, 0x11, 1);
  }
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function paintMenuQuitRowOp(bag, d) {
  const { renderer, assets, texts: t } = bag;
  const label = t.uiText ? t.uiText(d.textId) : '';
  if (label && renderer.font) {
    try { renderer.drawRunText(label, d.x, d.y, '#000', 'left'); } catch { /* expected: keep frame */ }
  }
  if (d.selected) {
    renderer.drawAnchored(assets.rmgm[3], d.x, d.y + 10, 9, 1);
  }
}

/**
 * @param {any} bag
 * @param {any} d
 * @returns {void}
 */
function paintMenuScrollbarDrawOp(bag, d) {
  paintScrollbar(bag.ctx, d, { nativeInclusiveLines: bag.nativeAlpha });
}

/** Anchored draw-op -> asset group name. */
const MENU_ANCHORED_GROUPS = Object.freeze({
  'tab-icon': 'rmni',
  'tab-marker': 'rmgm',
  'tab-title': 'rmnt',
  cancel: 'rpt1',
  slot: 'rmgm',
  'slot-icon': 'rmi',
  'slot-marker': 'rmgm',
  nameplate: 'rmgm',
});

/** Notebook draw-op dispatch (unlisted ops are skipped by design). */
const MENU_DRAW_PAINTERS = Object.freeze({
  'tab-icon': paintMenuAnchoredOp,
  'tab-marker': paintMenuAnchoredOp,
  'tab-title': paintMenuAnchoredOp,
  cancel: paintMenuAnchoredOp,
  slot: paintMenuAnchoredOp,
  'slot-icon': paintMenuAnchoredOp,
  'slot-marker': paintMenuAnchoredOp,
  nameplate: paintMenuAnchoredOp,
  name: paintMenuNameOp,
  'desc-frame': paintMenuDescFrameOp,
  'desc-text': paintMenuDescTextOp,
  'popup-frame': paintMenuPopupFrameOp,
  'popup-label': paintMenuPopupLabelOp,
  'transfer-row': paintMenuTransferRowOp,
  scrollbar: paintMenuScrollbarDrawOp,
  'quit-row': paintMenuQuitRowOp,
});

/**
 * Notebook backdrop (skipped for the item-only part): dim fill plus
 * the notebook sprite parts.
 * @param {any} bag
 * @returns {void}
 */
function paintMenuBackdrop(bag) {
  const { renderer, ctx, assets, nativeAlpha, part } = bag;
  if (part === 'item') return;
  if (nativeAlpha) {
    // Pack1 GMenuFrame_drawMap: DM_FillRectAlphaRGB black200, /256 at RGB565 precision.
    paintNativeAlphaRect(ctx, { x: 0, y: 0, w: 240, h: 400 }, 200);
  } else {
    ctx.globalAlpha = NATIVE_MENU.dimmer.alpha;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 240, 400);
  }
  ctx.globalAlpha = 1;
  renderer.drawSpriteParts(assets.noteImages, assets.noteParts, 82, 166, 1);
}

/**
 * Synchronous paint of a describeNativeMenuDraw plan. Assets pre-resolved.
 * @param {any} renderer
 * @param {any} ops
 * @param {any} assets
 * @param {any} texts
 * @param {any} input
 * @returns {void}
 */
export function paintNativeMenu(renderer, ops, assets, texts, { nativeAlpha = false, part = 'all' } = {}) {
  if (!['all', 'back', 'item'].includes(part)) throw new RangeError('native-menu paint: unknown part');
  if (!renderer || !ops) throw new TypeError('native-menu paint: renderer/ops required');
  validateNativeMenuAssets(ops, assets);
  const ctx = renderer.ctx;
  const bag = { renderer, ctx, ops, assets, texts: texts ?? {}, nativeAlpha, part };
  ctx.save();
  try {
    paintMenuBackdrop(bag);
    ctx.globalAlpha = 1;
    for (const d of ops.draws) {
      if (d.op === 'dimmer' || d.op === 'notebook') continue;
      const back = d.op === 'tab-icon' || d.op === 'tab-marker' || d.op === 'tab-title';
      if ((part === 'back' && !back) || (part === 'item' && back)) continue;
      // Unlisted ops (dimmer/notebook/common-notice) are skipped in the
      // base pass by design: the composed commit paints the shared
      // common notice LAST above its current owner.
      const handler = /** @type {any} */ (MENU_DRAW_PAINTERS)[d.op];
      if (handler) handler(bag, d);
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Native drawScrollBar 0x3aab8 (one-based currentPage): step =
 * floor(length/totalPages); upper arrow (1,x+2,y-3), lower arrow
 * (2,x+2,y+15+length) in RGB75; white 3xlength track at (x+1,y+7);
 * RGB80 thumb 3xstep at (x+1,y+7+step*(page-1)).
 * @param {any} ctx
 * @param {any} input
 * @param {any} opts
 * @returns {void}
 */
export function paintScrollbar(ctx, { x, y, len, totalPages, currentPage }, { nativeInclusiveLines = false } = {}) {
  const total = Math.max(1, totalPages);
  const page = Math.min(total, Math.max(1, currentPage));
  const step = Math.floor(len / total);
  ctx.strokeStyle = 'rgb(75,75,75)';
  ctx.lineWidth = 1;
  const line = /** @type {(seg: any) => void} */ (([x0, y0, x1, y1]) => {
    if (nativeInclusiveLines) {
      // Pack1 DM_DrawLine includes both integer endpoints, even a single point.
      ctx.fillStyle = 'rgb(75,75,75)';
      ctx.fillRect(x0, y0, x1 - x0 + 1, 1);
    } else {
      ctx.beginPath(); ctx.moveTo(x0 + 0.5, y0 + 0.5); ctx.lineTo(x1 + 0.5, y1 + 0.5); ctx.stroke();
    }
  });
  arrowLines(ctx, 1, x + 2, y - 3).forEach(line);
  arrowLines(ctx, 2, x + 2, y + 15 + len).forEach(line);
  ctx.fillStyle = '#fff';
  ctx.fillRect(x + 1, y + 7, 3, len);
  ctx.fillStyle = 'rgb(80,80,80)';
  ctx.fillRect(x + 1, y + 7 + step * (page - 1), 3, step);
}

/**
 * Native drawArrow 0x3a978 inclusive fork lines for directions 1/2.
 * @param {any} ctx
 * @param {any} direction
 * @param {any} x
 * @param {any} y
 * @returns {any[]}
 */
export function arrowLines(ctx, direction, x, y) {
  void ctx;
  const lines = [];
  for (let k = 0; k <= 2; k++) {
    for (let j = 0; j <= 2; j++) {
      if (direction === 1) lines.push([x - k, y + 2 * k + j, x + k, y + 2 * k + j]);
      else if (direction === 2) lines.push([x - k, y - 2 * k + j, x + k, y - 2 * k + j]);
    }
  }
  return lines;
}
