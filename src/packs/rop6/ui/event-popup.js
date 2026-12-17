/** Pack-6 (회색도시 2) EventPopup screen (G12): the main-menu event popup's
 * OFFLINE empty state (form 41).
 *
 * The button (`MainMenu::m_sgEventBtn__OnAction @0x190219`) always opens
 * the popup (unless `[MainMenu+0x2e8]` blocks); content is server-fed
 * (`ServerData` banner store +0x378 count / +0x37c records,
 * `GetEventBanner @0x14f298`, web images `@0x19ecb8`). Offline the store
 * is empty (count 0, ptr NULL — `InitEventBanner @0x14f160`), and the
 * device shows EXACTLY this:
 * - `__Init @0x18653d` takes the count<=0 early leg: one `SetDead`
 *   (`@0x1be43c(1)` — a form-flag call, NOT a sound), NO slot fill, NO
 *   page setup, NO arrow arming.
 * - slot draws are NULL-guarded (`OnDraw_BannerSlot @0x1860c4`: image
 *   NULL → return 1, nothing drawn).
 * - slot taps are a 4-byte no-op (`OnKeypress_BannerSlot @0x186198`).
 * - close works (`m_sgCloseBtn__OnAction @0x186070` → `__Disappear
 *   @0x185fec`); back works once faded (`OnProc_BackButton @0x186084`).
 * - arrows keep blob-default visibility (no Show call in the zero leg);
 *   paging wraps (`TransPage @0x1861a0`: <0 → pages-1, >=pages → 0) and
 *   with count 0 can only hide already-empty slots (visually nothing).
 *
 * Provenance: main binary; record `.analysis/rop6/audit/CF-small-surfaces.md`
 * §G12. The slot↔touch join (+0x30 words from the `@0x185d26` loop) is
 * blob-order-inferred, NOT byte-proven (base `OnConstruct @0x13c1a0`
 * literals unread — behaviorally moot offline: NULL draws + no-op taps).
 */

import { parseRoP6Form } from './forms.js';
import { rop6UiFormElements } from './binder.js';
import { formHitAt } from './hittest.js';
import { rop6AdjustFormTree, rop6CloneFormAdjusted } from './summary.js';

/** EventPopup form id (blob 1_40.bin). */
export const ROP6_EVENTPOPUP_FORM = 41;

/** Banner store (`ServerData`): count u32 +0x378, records +0x37c
 *  (12 bytes each: string/int64 payload, `SetEventBannerCnt @0x14f1f0`). */
export const ROP6_EVENTPOPUP_STORE = Object.freeze({ countOff: 0x378, recOff: 0x37c, recStride: 12 });

/** Slots per page (2) and the page count (`ceil(count/2) @0x18655c`). */
export const ROP6_EVENTPOPUP_SLOTS = 2;

/** Form-41 cells (1_40.bin) by blob name. Sprites never hit (no
 *  id-bit14); taps land on the touchable twins, which the running view
 *  shows (showers refused: virtual `Show` calls). */
export const ROP6_EVENTPOPUP_CELLS = Object.freeze({
  bg: 'm_pnlBGLayer',
  title: 'm_pnlTitleArea',
  close: 'm_sgCloseBtn',
  touchClose: 'm_pnlTouch_CloseBtn',
  banner0: 'm_pnlBannerSlot0',
  banner1: 'm_pnlBannerSlot1',
  time0: 'm_pnlBannerSlot0_TimeArea',
  time1: 'm_pnlBannerSlot1_TimeArea',
  slotTouch0: 'm_pnlTouch_BannerSlot0',
  slotTouch1: 'm_pnlTouch_BannerSlot1',
  prev: 'm_sgScrollPrevBtn',
  next: 'm_sgScrollNextBtn',
  touchPrev: 'm_pnlTouch_ScrollPrevBtn',
  touchNext: 'm_pnlTouch_ScrollNextBtn',
  pageArea: 'm_pnlScrollPageArea',
});

/**
 * Running visibility (form 41): all five touch twins authored-hidden
 * (0xc001) and shown while the popup runs — the close twin MUST show or
 * the offline popup is a trap. `SetBannerSlotData` re-hides the slot-5
 * members for empty slots (`Show(0) @0x1862a4`), so online-empty slots
 * route to the banner panels (dead-cell) instead of the twins (no-op).
 */
export const ROP6_EVENTPOPUP_RUNNING_SHOWN = Object.freeze([
  'm_pnlTouch_CloseBtn',
  'm_pnlTouch_ScrollPrevBtn',
  'm_pnlTouch_ScrollNextBtn',
  'm_pnlTouch_BannerSlot0',
  'm_pnlTouch_BannerSlot1',
]);

/** Mount form 41: parse + anchored tree + named elements (+ running visibility). */
export function mountRoP6EventPopup(formBytes, infoBytes, opts = {}) {
  let form;
  try {
    form = parseRoP6Form(formBytes, { formIndex: ROP6_EVENTPOPUP_FORM - 1 });
  } catch (err) {
    return { refusal: `rop6-eventpopup-bad-blob (form 41: ${err?.message ?? err})` };
  }
  let anchored = form;
  let adjusted = null;
  try {
    adjusted = rop6AdjustFormTree(form, formBytes);
    anchored = rop6CloneFormAdjusted(form, adjusted);
  } catch { /* expected: raw rects when the anchored tree is unreadable */ }
  let elements;
  try {
    elements = rop6UiFormElements(formBytes, infoBytes, anchored);
  } catch (err) {
    return { refusal: `rop6-eventpopup-bad-names (form 41: ${err?.message ?? err})` };
  }
  const byName = new Map();
  for (const el of elements) byName.set(el.name, el);
  const shown = opts.blobView ? [] : (opts.shown ?? ROP6_EVENTPOPUP_RUNNING_SHOWN);
  return { formId: ROP6_EVENTPOPUP_FORM, form: anchored, rawForm: form, adjusted, elements, byName, shown: [...shown] };
}

/** Named hit-test (the shared `formHitAt` rule + running visibility). */
export function roP6EventPopupHit(mount, x, y) {
  if (!mount || !mount.form) return { refusal: 'rop6-eventpopup-no-mount (hit needs a mount)' };
  const shownOffsets = new Set(
    (mount.elements || []).filter((el) => (mount.shown || []).includes(el.name)).map((el) => el.offset),
  );
  const opts = {
    idWordOf: (control) => (shownOffsets.has(control.offset)
      ? ((control.idWord >>> 0) & ~0x8000) >>> 0
      : (control.idWord >>> 0)),
  };
  let hit;
  try {
    hit = formHitAt(mount.form, Math.trunc(x), Math.trunc(y), opts);
  } catch (err) {
    return { refusal: `rop6-eventpopup-hit-threw (${err?.message ?? err})` };
  }
  if (!hit || !hit.control) return { hit: null };
  const found = (mount.elements || []).find((el) => el.offset === hit.control.offset);
  if (!found) return { refusal: `rop6-eventpopup-hit-unnamed (form 41 offset ${hit.control.offset})` };
  return { hit: { name: found.name, rect: { ...found.rect }, kind: found.kindName, offset: found.offset } };
}

/**
 * The popup state. `count` = `[ServerData+0x378]` banner count (0 offline).
 * `__Init @0x18653d`: count<=0 → early leg (`SetDead`, no fill); else pages =
 * ceil(count/2), arrows shown iff pages>1, `ChangeCurrentPage(0)`.
 */
export function createRoP6EventPopup({ count = 0 } = {}) {
  const n = count | 0;
  const pages = n > 0 ? ((n & 1) + (n >> 1)) : 0;
  return {
    /** Banner count (`[this+0x134]`). */
    count: n,
    /** Page count (`[this+0x138]`; 0 when count<=0 — never armed). */
    pages,
    /** Current page (`[this+0x13c]`; -1 fresh per ctor `@0x185f5c`). */
    page: -1,
    /** Slot fill: banner index or null (`[slot+0x110]` image NULL). */
    slots: [null, null],
    /** Whether `__Init` took the fill leg (count > 0). */
    filled: n > 0,
    /** Arrows armed visible (pages > 1 leg `@0x186586`)? */
    arrows: pages > 1,
    /** `ChangeCurrentPage(p) @0x186504`: same-page = no-op; else fill
     *  slot0 = 2p, slot1 = 2p+1 (`SetBannerSlotData @0x186230`: idx OOR →
     *  hide the 5 slot members). */
    changePage(p) {
      const page = p | 0;
      if (page === this.page) return { changed: false, page: this.page };
      this.page = page;
      this.slots = [2 * page, 2 * page + 1].map((idx) => (idx >= 0 && idx < this.count ? idx : null));
      return { changed: true, page, slots: [...this.slots] };
    },
    /** `TransPage(p) @0x1861a0`: wrap <0 → pages-1, >=pages → 0. */
    transPage(p) {
      if (this.count <= 0 || this.pages <= 0) return { changed: false, page: this.page };
      let page = p | 0;
      if (page < 0) page = this.pages - 1;
      else if (page >= this.pages) page = 0;
      return this.changePage(page);
    },
    next() {
      return this.transPage(this.page + 1);
    },
    prev() {
      return this.transPage(this.page - 1);
    },
  };
}

/**
 * Route a form-41 tap:
 * - slot twins → {k:'event-slot', slot} — the device handler is a
 *   no-op (`OnKeypress_BannerSlot @0x186198`, 4 bytes), so the intent
 *   carries no effect; the host must NOT navigate. When a twin is
 *   hidden (an online-emptied slot re-hidden by `SetBannerSlotData`
 *   `Show(0) @0x1862a4`), taps MISS outright — the banner/time panels
 *   beneath have no id-bit14, so nothing swallows.
 * - close twin (+ sprite alias) → {k:'event-close'} (`__Disappear @0x185fec`).
 * - arrow twins (+ sprite aliases) → {k:'event-page', ...} (`TransPage` wrap).
 * - anything else display-only → refusal.
 */
export function roP6EventPopupTap(mount, popup, x, y, phase = 'release') {
  const hit = roP6EventPopupHit(mount, x, y);
  if (hit.refusal) return hit;
  if (!hit.hit) return { refusal: `rop6-eventpopup-miss (form 41 tap at ${x},${y} hits nothing)` };
  const C = ROP6_EVENTPOPUP_CELLS;
  const name = hit.hit.name;
  if (name === C.slotTouch0) {
    if (phase !== 'release') return { k: 'event-slot-press', slot: 0 };
    return { k: 'event-slot', slot: 0, noop: true };
  }
  if (name === C.slotTouch1) {
    if (phase !== 'release') return { k: 'event-slot-press', slot: 1 };
    return { k: 'event-slot', slot: 1, noop: true };
  }
  if (name === C.close || name === C.touchClose) {
    if (phase !== 'release') return { k: 'event-close-press' };
    return { k: 'event-close' };
  }
  if (name === C.next || name === C.touchNext) {
    if (phase !== 'release') return { k: 'event-page-press', dir: 1 };
    return { k: 'event-page', dir: 1, ...popup.next() };
  }
  if (name === C.prev || name === C.touchPrev) {
    if (phase !== 'release') return { k: 'event-page-press', dir: -1 };
    return { k: 'event-page', dir: -1, ...popup.prev() };
  }
  return { refusal: `rop6-eventpopup-dead-cell (form 41 '${name}' is display-only)` };
}
