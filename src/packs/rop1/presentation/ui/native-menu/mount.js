// @ts-check
import { scrollBarHalfRects } from '../native-secondary-menu.js';
import { logicalPointForEvent } from '../native-overlay-scale.js';
import { NATIVE_MENU, slotPos, transferRowZone, leafTabZone, overviewContentRect } from './shared.js';

// A menu Render replaces its buttons while a physical press can still be held.
const menuPressedPoints = new WeakMap();

const menuPressClicks = new WeakMap();

const coveredInertContainers = new WeakSet();

export function menuPressClickGuard(/** @type {any} */ doc) {
  let gesture = menuPressClicks.get(doc);
  if (gesture) return gesture;
  gesture = { armed: false, pointerId: null };
  menuPressClicks.set(doc, gesture);
  // ElementPointXY 0x4df7c -> PointElementAt 0x4da00 installs
  // NullPoint 0x4d97c on release, including after CharSel CLR 0x2fbb8
  // replaced the owner. The browser click can target a new bag/overview
  // button, so keep this guard on the document across all remounts.
  doc.addEventListener?.('pointerdown', () => { gesture.armed = false; }, true);
  doc.addEventListener?.('pointercancel', (/** @type {any} */ ev) => {
    if (ev.pointerId === gesture.pointerId) gesture.armed = false;
  }, true);
  doc.addEventListener?.('click', (/** @type {any} */ ev) => {
    if (!gesture.armed || !(ev.detail > 0 || ev.pointerType)) return;
    if (ev.pointerId >= 0 && gesture.pointerId >= 0 && ev.pointerId !== gesture.pointerId) return;
    gesture.armed = false;
    ev.preventDefault();
    ev.stopImmediatePropagation();
  }, true);
  return gesture;
}

function menuMountPct(/** @type {any} */ v, /** @type {any} */ base) {
  return `${(v / base) * 100}%`;
}

function menuMountPlace(/** @type {any} */ el, /** @type {any} */ rect) {
  el.style.position = 'absolute';
  el.style.left = menuMountPct(rect.x, 240);
  el.style.top = menuMountPct(rect.y, 400);
  el.style.width = menuMountPct(rect.w, 240);
  el.style.height = menuMountPct(rect.h, 400);
}

function menuMountFrameErrorVisible(/** @type {any} */ doc, /** @type {any} */ container) {
  const frameErrorEl = doc.getElementById?.('frame-error') ?? null;
  return Boolean(
    frameErrorEl && frameErrorEl.hidden === false
    && ('inert' in container || frameErrorEl.querySelector?.('[data-frame-error-retry]')),
  );
}

function menuMountBlurActive(/** @type {any} */ ctx, /** @type {any} */ covered) {
  const { doc, container } = ctx;
  if (!covered || !doc.activeElement || container.contains?.(doc.activeElement) !== true) return;
  const prevActive = doc.activeElement;
  try { prevActive.blur?.(); } catch { /* expected: blur/inert toggle is best-effort on stubbed or detached hosts */ }
  if (doc.activeElement === prevActive) {
    try { doc.activeElement = doc.body ?? null; } catch { /* expected: real Document activeElement is getter-only */ }
  }
}

function menuMountSetInert(/** @type {any} */ container, /** @type {any} */ frameErrorVisible) {
  if (!coveredInertContainers.delete(container) || frameErrorVisible) return;
  try { if (container.inert) container.inert = false; } catch { /* expected: blur/inert toggle is best-effort on stubbed or detached hosts */ }
}

function menuMountClosed(/** @type {any} */ ctx, /** @type {any} */ frameErrorVisible) {
  const { container } = ctx;
  container.hidden = true;
  menuMountSetInert(container, frameErrorVisible);
  container.setAttribute('aria-hidden', 'true');
}

function menuMountCovered(/** @type {any} */ ctx, /** @type {any} */ flags) {
  const { container } = ctx;
  const { covered, frameErrorVisible } = flags;
  if (covered) {
    container.hidden = true;
    coveredInertContainers.add(container);
    try { container.inert = true; } catch { /* expected: blur/inert toggle is best-effort on stubbed or detached hosts */ }
    container.setAttribute('aria-hidden', 'true');
    return;
  }
  container.hidden = false;
  menuMountSetInert(container, frameErrorVisible);
  container.removeAttribute('aria-hidden');
}

function menuMountHeading(/** @type {any} */ ctx) {
  if (ctx.pack1Mount) return;
  const scaleNote = ctx.doc.createElement('p');
  scaleNote.textContent = ctx.menu.leaf ? '원작 수첩 메뉴: 아이템 가방.' : '원작 수첩 메뉴: 개요.';
  scaleNote.setAttribute('data-menu', 'menu-heading');
  scaleNote.setAttribute('class', 'visually-hidden');
  ctx.container.append(scaleNote);
}

function menuMountSlotName(/** @type {any} */ ctx, /** @type {any} */ s) {
  const entry = ctx.slots.find((/** @type {any} */ e) => e && e.slot === s) ?? null;
  if (entry && typeof entry.name === 'string' && entry.name.length > 0) return entry.name;
  return null;
}

function menuMountTabName(/** @type {any} */ t) {
  return ['아이템 가방', '인물 파일', '키워드 파일', '환경설정', '게임 메뉴'][t] ?? `탭 ${t}`;
}

function menuMountNativePressKey(/** @type {any} */ action) {
  if (action === 'cancel') return 'cancel';
  if (action === 'transfer-scroll-up') return 'up';
  if (action === 'transfer-scroll-down') return 'down';
  return 'confirm';
}

function menuMountBtnPointerDown(/** @type {any} */ ctx, /** @type {any} */ b, /** @type {any} */ ev) {
  const { h, pressedPoints, pressClick, container } = ctx;
  if (ev.button > 0 || b.disabled) return;
  const id = ev.pointerId ?? 1;
  pressedPoints.delete(id);
  // Approved ROP1-B85 (S10-R3-02): the APK hits CharSel and notebook buttons with a fractional margin past a truncated draw; the port uses the shared float point.
  const nativePress = h.pressOnPointerDown === true;
  let point = null;
  if (typeof h.onPointDown === 'function' || nativePress) {
    point = h.pointForEvent ? h.pointForEvent(ev) : logicalPointForEvent(ev, container);
  }
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
  const accepted = h.onPointDown?.(point) === true;
  if (!accepted && nativePress) h.onPoint?.(point);
  if (!accepted && !nativePress) return;
  pressedPoints.add(id);
  ev.preventDefault();
  ev.stopPropagation();
  if (pressClick) {
    pressClick.armed = true;
    pressClick.pointerId = ev.pointerId;
  }
}

function menuMountBtnClick(/** @type {any} */ ctx, /** @type {any} */ info, /** @type {any} */ ev) {
  const { h, pressedPoints, container } = ctx;
  const { attrs, onClick } = info;
  ev.stopPropagation();
  const pointerId = ev.pointerId ?? pressedPoints.values().next().value;
  if ((ev.detail > 0 || ev.pointerType) && pressedPoints.delete(pointerId)) return;
  if (h.pressOnPointerDown === true) {
    ev.preventDefault();
    // Null release must not turn into a second point, including after
    // a Render remounted the control while the finger was still held.
    if (ev.detail > 0 || ev.pointerType) return;
    h.onKey?.(menuMountNativePressKey(attrs['data-menu-action']));
    return;
  }
  const point = typeof h.onPoint === 'function' ? logicalPointForEvent(ev, container) : null;
  if (point && h.onPoint(point) === true) return;
  onClick?.(ev);
}

function menuMountBtn(/** @type {any} */ ctx, /** @type {any} */ attrs, /** @type {any} */ label, /** @type {any} */ onClick) {
  const b = ctx.doc.createElement('button');
  b.type = 'button';
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    b.setAttribute(k, String(v));
  }
  // Transparent control: accessible name only, never visible text.
  b.textContent = '';
  if (label) b.setAttribute('aria-label', label);
  // MainFrame_ElementPointXY 0x4df7c delivers the reference press too.
  b.addEventListener('pointerdown', (/** @type {any} */ ev) => menuMountBtnPointerDown(ctx, b, ev));
  b.addEventListener('pointercancel', (/** @type {any} */ ev) => { ctx.pressedPoints.delete(ev.pointerId ?? 1); });
  b.addEventListener('click', (/** @type {any} */ ev) => menuMountBtnClick(ctx, { attrs, onClick }, ev));
  return b;
}

function menuMountFocusSel(/** @type {any} */ ctx) {
  const { menu, h } = ctx;
  if (menu.notice) return 'button[data-menu-action="notice-ok"]';
  if (h.isTransfer?.()) return `button[data-menu-action="transfer-row"][data-index="${menu.transferPage * 5 + menu.transferSel}"]`;
  if (menu.popupOpen) return `button[data-menu-action="popup"][data-index="${menu.popupSel}"]`;
  if (!menu.leaf) return `button[data-menu-action="tab"][data-tab="${menu.tab}"]`;
  return `button[data-menu-action="slot"][data-slot="${menu.bagSel}"]`;
}

function menuMountTabButton(/** @type {any} */ ctx, /** @type {any} */ t, /** @type {any} */ rect) {
  const { menu, h } = ctx;
  // Choice reference overview: icons outside 1/2 mount inert
  // (disabled + aria-disabled) so pointer/DOM cannot reach bag0,
  // options3 or quit4; focus policy skips disabled controls.
  const refLocked = menu.choiceRef === true && t !== 1 && t !== 2;
  const attrs = {
    'data-menu-action': 'tab', 'data-tab': String(t), 'aria-pressed': String(t === menu.tab),
    ...(refLocked ? { 'aria-disabled': 'true' } : {}),
  };
  const b = menuMountBtn(ctx, attrs, menuMountTabName(t), () => h.onTab?.(t));
  if (refLocked) b.disabled = true;
  menuMountPlace(b, rect);
  ctx.container.append(b);
}

function menuMountOverviewConfirm(/** @type {any} */ ctx) {
  const { menu, h, pack1Mount } = ctx;
  if (menu.choiceRef === true && !pack1Mount) return;
  // S10-V01: GMenuFrame_Render 0x3b484 draws no NAME/heading sentence; preview text (e.g. Options labels 0x3b528 -> 0x5aca4/0x5acbc) is drawn within that same render before the common cancel painter (0x3b4e0); the Pack-1 overview confirm target is named with the selected tab (packs 2-6 unchanged).
  const go = menuMountBtn(ctx, { 'data-menu-action': 'overview-confirm' },
    pack1Mount ? menuMountTabName(menu.tab) : '선택 탭 열기', () => h.onConfirm?.());
  // Approved ROP1-B216 (S05-T09): Pack 1 mounts the preview's composite
  // target; packs 2-6 keep the native 130x130 note rectangle.
  menuMountPlace(go, pack1Mount ? overviewContentRect(menu.tab) : NATIVE_MENU.overviewContent);
  ctx.container.append(go);
}

function menuMountOverviewTabs(/** @type {any} */ ctx) {
  const { menu, pack1Mount } = ctx;
  const touch = menu.choiceRef === true && !pack1Mount ? NATIVE_MENU.leafTabTouch : NATIVE_MENU.overviewTabTouch;
  for (let t = 0; t < 5; t++) {
    // Approved ROP1-B165 (S10-03, Pack 1 only): the choice-reference
    // overview paints the ordinary 30x22 icon list (GMenuFrame_Render
    // 0x3b484), so Pack-1 tabs 1/2 now mount that ordinary hit zone instead
    // of the 15x15 leaf strip; packs 2-6 keep the leaf strip.
    menuMountTabButton(ctx, t, { x: touch.x, y: touch.y0 + 22 * t, w: touch.w, h: touch.h });
  }
  // Approved ROP1-B165 (S10-03, Pack 1 only): the APK's choice branch never
  // tests the 130x130 preview page (GMenuFrame_checkTouchPoint
  // 0x3b39c..0x3b3e0 skips GMenuFrame_checkPointGameMenuNote), so a page tap
  // is dead; the improved Pack-1 port mounts the ordinary overview-confirm
  // target for tabs 1/2 too.
  menuMountOverviewConfirm(ctx);
}

function menuMountLeafTabs(/** @type {any} */ ctx) {
  // Leaf tab icons stay mounted only while no action popup owns input:
  // ItemMenu_checkTouchPoint 0x4ab74 routes substate 1 straight to
  // ItemPopupList_checkTouchPoint 0x4b93c, so tab taps are inert until
  // the popup closes (slot buttons mount disabled alongside).
  if (ctx.menu.popupOpen) return;
  for (let t = 0; t < 5; t++) {
    // Approved ROP1-B209 (S05-T01): Pack 1 mounts the grown Keywords and
    // Options leaf zones; packs 2-6 keep the native 15x15 strip.
    menuMountTabButton(ctx, t, leafTabZone(t, ctx.pack1Mount ? 1 : 2));
  }
}

function menuMountTabs(/** @type {any} */ ctx) {
  // Overview tab rows are always present (native tab touch list); leaf
  // tab icons use the smaller leaf hit zones. Exactly one set mounts so
  // the full overlay never swallows native tab clicks twice.
  if (!ctx.menu.leaf) menuMountOverviewTabs(ctx);
  else menuMountLeafTabs(ctx);
}

function menuMountTransferScroll(/** @type {any} */ ctx, /** @type {any} */ list) {
  const { menu, h, pack1Mount } = ctx;
  if (Math.max(1, Math.ceil(list.length / 5)) <= 1) return;
  const cur = menu.transferPage * 5 + menu.transferSel;
  // Approved ROP1-B210 (S05-T03): the mounted transfer halves must be the
  // same geometry as the canvas router (app.js transferTouchAt) and the
  // drawn bar: CharMenu_getScrollBarY 0x2f5e0 returns _lcdG[0x50]-0x53
  // (117 at 240x400) and CharMenu_drawBg 0x2f8ec..0x2f90c paints
  // drawScrollBar(175,117,pages,page,88), whose drawArrow direction-2 box
  // extends to y222. Pack 1 passes the drawn origin so the lower half
  // covers the complete painted arrow; packs 2-6 keep the native half.
  const halves = scrollBarHalfRects(NATIVE_MENU.transfer.scrollX, NATIVE_MENU.transfer.scrollY,
    NATIVE_MENU.transfer.scrollLen, /** @type {any} */ (pack1Mount ? NATIVE_MENU.transfer.scrollY : null));
  const up = menuMountBtn(ctx, { 'data-menu-action': 'transfer-scroll-up' }, '이전 받는 사람',
    () => h.onTransferRow?.((cur - 1 + list.length) % list.length, { x: halves.up.x + Math.floor(halves.up.w / 2), y: halves.up.y + Math.floor(halves.up.h / 2) }));
  menuMountPlace(up, halves.up);
  ctx.container.append(up);
  const down = menuMountBtn(ctx, { 'data-menu-action': 'transfer-scroll-down' }, '다음 받는 사람',
    () => h.onTransferRow?.((cur + 1) % list.length, { x: halves.down.x + Math.floor(halves.down.w / 2), y: halves.down.y + Math.floor(halves.down.h / 2) }));
  menuMountPlace(down, halves.down);
  ctx.container.append(down);
}

function menuMountTransfer(/** @type {any} */ ctx) {
  const { menu, h, pack1Mount } = ctx;
  const list = h.listRecipients?.() ?? [];
  const page = list.slice(menu.transferPage * 5, menu.transferPage * 5 + 5);
  for (let r = 0; r < page.length; r++) {
    const entry = page[r];
    const b = menuMountBtn(ctx, { 'data-menu-action': 'transfer-row', 'data-row': String(entry.row), 'data-index': String(menu.transferPage * 5 + r) },
      `${entry.name}`, () => h.onTransferRow?.(menu.transferPage * 5 + r, { x: 114, y: 125 + 21 * r }));
    menuMountPlace(b, transferRowZone(r, pack1Mount ? 1 : 2));
    ctx.container.append(b);
  }
  // Approved ROP1-B105 (S12-V01, round 9): the APK dispatches CharMenu scrollbar touch halves even when pageCount <= 1; the port mounts and dispatches them only when pageCount > 1.
  menuMountTransferScroll(ctx, list);
}

function menuMountSlots(/** @type {any} */ ctx) {
  const { menu, h, pack1Mount } = ctx;
  for (let s = 0; s < 15; s++) {
    const name = menuMountSlotName(ctx, s);
    // S08-01: ItemMenu_drawBg 0x4af40 draws only the slot icon (ItemData_DrawItemIcon)
    // and the selected item name — never a slot number or an empty-slot sentence.
    // Pack 1 names a filled slot with the drawn item name only and gives an
    // empty slot no accessible name; packs 2-6 keep the indexed labels.
    let label = name;
    if (!pack1Mount) label = name === null ? `빈슬롯 ${s}` : `슬롯 ${s}: ${name}`;
    const b = menuMountBtn(ctx, { 'data-menu-action': 'slot', 'data-slot': String(s), 'aria-pressed': String(s === menu.bagSel) },
      label, () => h.onSlot?.(s));
    if (menu.popupOpen) b.disabled = true;
    const p = slotPos(s);
    menuMountPlace(b, { x: p.x, y: p.y, w: 19, h: 19 });
    ctx.container.append(b);
  }
}

function menuMountPopup(/** @type {any} */ ctx) {
  const { h, pack1Mount } = ctx;
  const labels = ['사용', '조합', '분해', '전달'];
  for (let i = 0; i < 4; i++) {
    /** @type {any} */
    const attrs = { 'data-menu-action': 'popup', 'data-index': String(i) };
    if (i === 3 && h.transferDisabled?.() === true) attrs['aria-disabled'] = 'true';
    const b = menuMountBtn(ctx, attrs, labels[i], () => h.onPopup?.(i));
    // Approved ROP1-B217 (S05-T10): the mounted Pack-1 action button is the
    // same label/underline union; packs 2-6 keep the native label rect.
    menuMountPlace(b, pack1Mount ? NATIVE_MENU.popupLabels[i].rect : NATIVE_MENU.popupLabels[i].nativeRect);
    ctx.container.append(b);
  }
}

function menuMountLeafBody(/** @type {any} */ ctx) {
  const { menu, h } = ctx;
  if (menu.leaf && h.isTransfer?.()) {
    menuMountTransfer(ctx);
    return;
  }
  if (menu.leaf && !h.isTransfer?.()) {
    menuMountSlots(ctx);
    if (menu.popupOpen) menuMountPopup(ctx);
  }
}

function menuMountNotice(/** @type {any} */ ctx) {
  if (!ctx.menu.notice) return;
  const { menu, h, doc, container } = ctx;
  // Genuine topmost semantic control over the exact common frame
  // (host supplies noticeFrame; fallback is the save 80x27 frame).
  // It acknowledges only while a notice is pending: a stale detached
  // click after the notice cleared stays inert instead of confirming
  // the newly uncovered selection.
  const frame = menu.noticeFrame ?? { x: 80, y: 186, w: 80, h: 27 };
  const ok = menuMountBtn(ctx, { 'data-menu-action': 'notice-ok' }, '확인', () => {
    if (typeof h.onNoticeOk === 'function') h.onNoticeOk();
    else h.onConfirm?.();
  });
  menuMountPlace(ok, frame);
  container.append(ok);
  const p = doc.createElement('p');
  p.setAttribute('data-menu', 'notice');
  p.setAttribute('class', 'visually-hidden');
  p.textContent = menu.notice;
  container.append(p);
}

function menuMountCancel(/** @type {any} */ ctx) {
  if (!ctx.menu.open) return;
  const cancel = menuMountBtn(ctx, { 'data-menu-action': 'cancel' }, '취소', () => ctx.h.onCancel?.());
  menuMountPlace(cancel, { x: 188, y: 368, w: 50, h: 30 });
  ctx.container.append(cancel);
}

function menuMountFocus(/** @type {any} */ ctx, /** @type {any} */ flags) {
  const { covered, frameErrorVisible } = flags;
  const { container, doc, h } = ctx;
  if (covered || frameErrorVisible || container.inert === true || h.autoFocus === false) return null;
  let focused = null;
  try {
    const el = container.querySelector(flags.focusSel);
    if (el && typeof el.focus === 'function' && !el.disabled) {
      el.focus({ preventScroll: true });
      const active = doc.activeElement ?? (typeof document !== 'undefined' ? document.activeElement : null);
      if (!active || active === el) focused = flags.focusSel;
    }
  } catch { focused = null; }
  return focused;
}

/**
 * Positioned accessible interaction layer over the rendered affordances.
 *
 * Controls are visually transparent: they never cover original art with
 * HTML text or fills. Accurate accessible names ride on aria-labels tied
 * to the visible original item/action/recipient art; keyboard focus is a
 * transparent outline ring. Inactive pages are hidden/inert, the frame
 * container itself is pointer-transparent so only real affordance hit
 * rectangles intercept, and no offscreen duplicates exist.
 */

export function mountNativeMenuLayer(/** @type {any} */ doc, /** @type {any} */ container, /** @type {any} */ menu, /** @type {any} */ snap, /** @type {any} */ catalogs, /** @type {any} */ handlers = {}) {
  if (!doc || !container) throw new TypeError('native-menu: document/container required');
  const covered = handlers?.covered === true;
  const frameErrorVisible = menuMountFrameErrorVisible(doc, container);
  menuMountBlurActive({ doc, container }, covered);
  while (container.firstChild) container.removeChild(container.firstChild);
  if (!menu?.open) {
    menuMountClosed({ container }, frameErrorVisible);
    return { focused: null };
  }
  menuMountCovered({ container }, { covered, frameErrorVisible });
  // Approved ROP1-B165 (S10-03, Pack 1 only): the host states whether this
  // menu is Pack 1; direct component mounts default to the improved Pack-1
  // surface. Packs 2-6 keep the APK's leaf strip mount.
  const pack1Mount = typeof handlers.pack1 === 'function' ? handlers.pack1() === true : true;
  container.setAttribute('data-menu', 'native-notebook');
  container.setAttribute('role', 'dialog');
  // S10-V01: GMenuFrame_Render 0x3b484 draws no NAME/heading sentence; preview text (e.g. Options labels 0x3b528 -> 0x5aca4/0x5acbc) is drawn within that same render before the common cancel painter (0x3b4e0), so the Pack-1 dialog carries no port-only name (packs 2-6 unchanged).
  if (pack1Mount) container.removeAttribute('aria-label');
  else container.setAttribute('aria-label', '원작 수첩 메뉴');
  const pressedPoints = menuPressedPoints.get(container) ?? new Set();
  menuPressedPoints.set(container, pressedPoints);
  const ctx = {
    doc, container, menu, snap, catalogs, h: handlers, handlers, pack1Mount, pressedPoints,
    pressClick: handlers.pressOnPointerDown === true ? menuPressClickGuard(doc) : null,
    slots: typeof handlers.listSlots === 'function' ? handlers.listSlots() ?? [] : [],
  };
  // Screen-reader-only note: the canvas already owns the visible content.
  // S10-V01: GMenuFrame_Render 0x3b484 draws no NAME/heading sentence; preview text (e.g. Options labels 0x3b528 -> 0x5aca4/0x5acbc) is drawn within that same render before the common cancel painter (0x3b4e0); Pack 1 drops the port-only heading (packs 2-6 unchanged).
  menuMountHeading(ctx);
  const focusSel = menuMountFocusSel(ctx);
  menuMountTabs(ctx);
  menuMountLeafBody(ctx);
  menuMountNotice(ctx);
  menuMountCancel(ctx);
  // Focus policy: the active native selection owns focus. A disabled
  // 전달 entry stays focused and activatable: it carries aria-disabled
  // so Enter/Space takes the single owner path (confirm -> transfer-
  // disabled no-op) instead of diverting to another action or moving
  // the native selection. The visible disabled cue is the grey canvas
  // label; the DOM control itself stays transparent.
  // Truthful focus report: only claim restoration when the active
  // element really is the intended control.
  return { focused: menuMountFocus(ctx, { covered, frameErrorVisible, focusSel }) };
}
