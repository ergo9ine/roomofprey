/** RoP4 (game pack 4) ENDINGS detail touch + state — CollectDetail (2,6) for
 *  a ColEnd caller (caller frame 8).
 *
 *  Pure host-side controller over the committed bank (collection.js) and paint
 *  plan (render/collectdetail.js): no DOM, no VM import, no image handling.
 *  Every verb mirrors one native arm of `CollectDetail::onReleasedComponent
 *  @0x54120` (PC+8 table base @0x5416c, bound `cmp r6,#0xb` for comps 4..15);
 *  the host owns mounting and the frame stack through `changeFrame`.
 *
 *  Tap table (all addresses `libroomofprey4.arm32`, VA == file offset; NO
 *  native SFX anywhere inside the frame — collectdetail.md §4):
 *  - Zoom gate @0x54140 (`cmp r1,#0xe`): while the picture is up ([this+0x94]
 *    == 1), ONLY comp 14 is handled (dismisses the zoom via PD_FreePicture
 *    @0x54098); every other tap is swallowed.
 *  - 4/5/6/7 -> ChangeFrame(5,4)/(5,7)/(5,8)/(5,9) @0x541d8-@0x542d0
 *    (ProfileBase/Keyword/ColEnd/Mission).
 *  - 8 -> inert (@0x54200 default arm: no ChangeFrame).
 *  - 9/10 share the paging arm @0x541b4 (body-page walk undecoded — refused
 *    by name, never an invented page step).
 *  - 11 prev / 12 next: `Menu::MoveCur ∓1 @0xab980` (@0x542bc/@0x54268) +
 *    `PD_SetInfo @0x53558` — walk the caller tab's ACTIVE list (the gallery
 *    tab members, locked-inclusive like the keyword gd+0x13e list) and CLAMP
 *    at the boundaries (no wrap, no cross-tab).
 *  - 13 -> the picture (PD_LoadPicture @0x540bc semantics: LoadGbm(531+tail)
 *    @0x540d4, zoom flag @0x540dc; for the ColEnd caller the native hands the
 *    tailU16 to the fullscreen frame (2,2) @0x54308..@0x5431c — that frame is
 *    UNDECODED, so the port raises the (2,6)-local zoom: dim + centered
 *    picture + the @0x54140 gate). Gated on art (comp 13 hidden @0x53fb0
 *    when locked or tailU16 == -1).
 *  - 14 -> dismiss the zoom, else ChangeFrame(3, caller=8) pop back to the
 *    ColEnd gallery @0x542e4 (same tab/page; the repaint follows the reader).
 *  - 15 -> ChangeFrame(4,2) TopState @0x542a4/@0x542a8.
 *
 *  Every (re)open runs PD_SetInfo, which fires the seen-write
 *  `SetSwitchEnd(id,2) @0x92f7c` @0x5397c IFF the switch is 1 — through the
 *  collection model's writer, on the caller-owned live bank. The gallery cell
 *  tap already wrote 2 (@0xd4c8c) before the open, so the open usually sees 2
 *  (no double-write); direct opens and prev/next landings still mark exactly
 *  like the native. THE READER IS THE BANK: the gallery repaints from the
 *  same live record (GetSwitchEnd @0x90458) — nothing cached across the open.
 */

import {
  buildRoP4CollectDetail,
  hitRoP4CollectDetail,
  ROP4_COLLECTDETAIL_NAV,
} from '../../render/rop4/collectdetail.js';
import { getRoP4EndSwitch, setRoP4EndSwitch, ROP4_ENDING_MAX_ID } from '../../render/rop4/collection.js';

function isSeam(fn, name) {
  if (fn === undefined || fn === null) return null;
  if (typeof fn !== 'function') throw new TypeError(`rop4 collectdetail controller: ${name} must be a function (host seam) or absent`);
  return fn;
}

/**
 * Create the endings detail machine. `bank` = the live 11-byte gd+0x100
 * record (READER input + the seen-write target, caller-owned — the gallery
 * passes its own live bank straight through); `endings`/`chars` = served CSV
 * 6 / CSV 3 rows; `list` = the gallery's ACTIVE tab list (tab members in row
 * order — prev/next clamp to it); `endingId` = the id to open (Init arm 3:
 * [ColEnd+0x86] via CE_GetAttainment @0xd2bb4 -> [this+0xe2]); `caller` = 8
 * (ColEnd); `tab`/`page` = the gallery context the back-pop returns to;
 * `changeFrame(verb, sub)` = host seam (absent still returns the record).
 * Construction IS the open: PD_SetInfo runs and the seen-write fires iff 1.
 */
export function createRoP4CollectDetailController({
  bank, endings, chars, list, endingId, caller = 8, tab = null, page = null, changeFrame = null,
} = {}) {
  if (!Array.isArray(bank) || bank.length !== 11) {
    throw new RangeError('rop4 collectdetail controller: need the live 11-byte gd+0x100 bank (FS_SaveCommonDGameData len 0xB @0x8e2c4)');
  }
  if (!Array.isArray(endings) || endings.length !== 40) {
    throw new RangeError('rop4 collectdetail controller: endings must be the served 40-row CSV 6 catalog');
  }
  if (!Array.isArray(chars) || chars.length === 0) {
    throw new RangeError('rop4 collectdetail controller: chars must be the served CSV 3 rows (table2 locked copy)');
  }
  if (!Array.isArray(list) || list.length === 0) {
    throw new RangeError('rop4 collectdetail controller: need the gallery active tab list (non-empty id array)');
  }
  if (!Number.isInteger(endingId) || endingId < 0 || endingId > ROP4_ENDING_MAX_ID || !list.includes(endingId)) {
    throw new RangeError(`rop4 collectdetail controller: ending ${String(endingId)} is not in the caller tab list (clamp to the tab, no wrap, no cross-tab)`);
  }
  if (caller !== 8) {
    throw new RangeError(`rop4 collectdetail controller: caller ${String(caller)} is not ColEnd 8 (Init arm 3 @0x54a30 -> @0x54af0)`);
  }
  const change = isSeam(changeFrame, 'changeFrame');
  const tables = { endings, chars };
  const state = { listIndex: list.indexOf(endingId), zoomed: false, open: true };

  /** PD_SetInfo @0x53558 on (re)open: the seen-write `SetSwitchEnd(id,2)
   *  @0x92f7c` @0x5397c fires IFF the switch is 1; 0/2/3 keep the bank. */
  function openDetailAt(listIndex) {
    const id = list[listIndex];
    const field = getRoP4EndSwitch(bank, id);
    const markedSeen = field === 1;
    if (markedSeen) setRoP4EndSwitch(bank, id, 2); // @0x5397c through the model's writer
    state.listIndex = listIndex;
    state.zoomed = false;
    state.open = true;
    return { id, field, markedSeen, valueAfter: markedSeen ? 2 : field };
  }

  const opened = openDetailAt(state.listIndex); // construction IS the open (@0x54e88/@0x54954/@0x53558)

  const driver = {
    /** The open outcome (PD_SetInfo evidence: field before, seen-write iff 1). */
    opened() {
      return Object.freeze({ ...opened });
    },

    snapshot() {
      const id = list[state.listIndex];
      return Object.freeze({
        caller, tab, page,
        endingId: id,
        listIndex: state.listIndex,
        total: list.length,
        zoomed: state.zoomed,
        open: state.open,
        field: getRoP4EndSwitch(bank, id), // live READER read, never cached
        unlocked: getRoP4EndSwitch(bank, id) !== 0,
      });
    },

    /** Detail plan at the LIVE display size (paint module owns geometry,
     *  reader module owns the bank-derived lock state — nothing cached). */
    detailPlan(display) {
      if (!state.open) throw new Error('rop4 collectdetail controller: detail is not open');
      return buildRoP4CollectDetail({
        w: display?.w, h: display?.h,
        endingId: list[state.listIndex], bank, tables, list, zoomed: state.zoomed,
      });
    },

    /** One tap: resolve the comp under (x,y) at the live halves, then the
     *  @0x54120 table (the zoom gate swallows everything but comp 14). */
    tap(x, y, display) {
      const hit = hitRoP4CollectDetail(driver.detailPlan(display), x, y);
      if (!hit) {
        return {
          action: 'none', hit: null, sfx: null,
          note: state.zoomed ? 'zoom gate @0x54140: only comp 14 is handled while the picture is up' : null,
        };
      }
      if (hit.kind === 'detail-nav') return driver.detailNav(hit.comp);
      if (hit.kind === 'detail-prev') return driver.detailPrev();
      if (hit.kind === 'detail-next') return driver.detailNext();
      if (hit.kind === 'detail-picture') return driver.detailPicture();
      if (hit.kind === 'detail-back') return driver.detailBack();
      if (hit.kind === 'detail-close') return driver.detailClose();
      return {
        action: 'none', comp: hit.comp, sfx: null,
        note: 'paging comps 9/10 share the arm @0x541b4 (body-page walk UNDECODED) — refused by name, never an invented page step',
      };
    },

    /** Sibling nav comps 4..7 (named targets @0x541d8-@0x542d0, no SFX). */
    detailNav(comp) {
      const t = ROP4_COLLECTDETAIL_NAV[Number(comp)];
      if (!t) throw new RangeError(`detailNav: comp ${String(comp)} outside 4..7 (@0x5416c table)`);
      change?.(t.to[0], t.to[1]);
      return {
        action: 'detail-nav', comp: Number(comp), verb: t.to[0], frame: t.to[1], screen: t.screen, sfx: null,
        via: `CollectDetail comp ${Number(comp)} -> ChangeFrame(${t.to[0]},${t.to[1]}) @0x${t.addr.toString(16)} (no native SFX in @0x54120)`,
      };
    },

    /** comp 11 prev: Menu::MoveCur(-1) @0x542bc through @0xab980 — CLAMPS at
     *  the tab head (no wrap, no cross-tab). Each opened id re-runs
     *  PD_SetInfo: seen-write @0x5397c iff 1. No SFX. */
    detailPrev() {
      if (state.listIndex <= 0) {
        return { action: 'detail-refused', direction: 'prev', listIndex: state.listIndex, sfx: null, via: 'comp 11 clamps at the caller tab head (Menu::MoveCur @0xab980 @0x542bc — no wrap, no cross-tab)' };
      }
      const res = openDetailAt(state.listIndex - 1);
      return {
        action: 'detail-prev', id: res.id, listIndex: state.listIndex,
        fieldBefore: res.field, markedSeen: res.markedSeen, valueAfter: res.valueAfter, sfx: null,
        via: 'CollectDetail comp 11: Menu::MoveCur(-1) @0x542bc + PD_SetInfo @0x53558 (seen-write SetSwitchEnd(id,2) @0x5397c iff 1)',
      };
    },

    /** comp 12 next: MoveCur(+1) @0x54268 — CLAMPS at the tab tail. */
    detailNext() {
      if (state.listIndex >= list.length - 1) {
        return { action: 'detail-refused', direction: 'next', listIndex: state.listIndex, sfx: null, via: `comp 12 clamps at the caller tab tail (list total ${list.length} — no wrap, no cross-tab)` };
      }
      const res = openDetailAt(state.listIndex + 1);
      return {
        action: 'detail-next', id: res.id, listIndex: state.listIndex,
        fieldBefore: res.field, markedSeen: res.markedSeen, valueAfter: res.valueAfter, sfx: null,
        via: 'CollectDetail comp 12: Menu::MoveCur(+1) @0x54268 + PD_SetInfo @0x53558 (seen-write SetSwitchEnd(id,2) @0x5397c iff 1)',
      };
    },

    /** comp 13: raise the zoom (PD_LoadPicture @0x540bc semantics —
     *  LoadGbm(531+tailU16) @0x540d4, flag @0x540dc; gated on art: locked or
     *  tailU16 == -1 keeps comp 13 hidden @0x53fb0). No SFX. */
    detailPicture() {
      const plan = driver.detailPlan({ w: 400, h: 240 });
      if (!plan.image.compActive) {
        return { action: 'none', comp: 13, sfx: null, note: `no art (tailU16 ${plan.image.tailU16}, ${plan.unlocked ? 'tailU16 == -1' : 'locked'}) — comp 13 hidden @0x53fb0` };
      }
      state.zoomed = true;
      return {
        action: 'detail-picture', comp: 13,
        record: plan.image.record, sfx: null,
        via: 'CollectDetail comp 13 -> PD_LoadPicture @0x540bc (add #0x210 / add #3 -> LoadGbm(531+tailU16) @0x540d4, zoom flag @0x540dc; ColEnd hands the tail to (2,2) @0x54308..@0x5431c — that frame is undecoded, the port raises the (2,6)-local zoom)',
      };
    },

    /** comp 14: dismiss the zoom (@0x54098) or pop ChangeFrame(3, 8) back to
     *  the gallery (same tab/page — the host repaints the gallery ctl, whose
     *  reader sees the seen-writes). No SFX. */
    detailBack() {
      if (state.zoomed) {
        state.zoomed = false;
        return { action: 'detail-zoom-close', comp: 14, sfx: null, via: 'zoom open: comp 14 dismisses the picture (PD_FreePicture @0x54098) — the @0x54140 gate keeps it the only handler' };
      }
      state.open = false;
      change?.(3, caller);
      return {
        action: 'detail-back', verb: 3, sub: caller, screen: 'ColEnd', tab, page, sfx: null,
        via: 'CollectDetail comp 14 -> ChangeFrame(3, caller=8) @0x542e4 (pop back to the ColEnd gallery — repaint follows the reader: marked ids now paint state 0 @0xd2eb0)',
      };
    },

    /** comp 15: close -> ChangeFrame(4,2) TopState @0x542a8 (no SFX). */
    detailClose() {
      state.open = false;
      change?.(4, 2);
      return {
        action: 'detail-close', verb: 4, sub: 2, screen: 'TopState', sfx: null,
        via: 'CollectDetail comp 15 -> ChangeFrame(4,2) @0x542a4/@0x542a8',
      };
    },
  };
  return driver;
}
