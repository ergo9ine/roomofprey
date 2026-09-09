/** RoP4 (game pack 4) KEYWORD touch + state — the Keyword frame (5,7)/(2,7)
 *  and its pushed CollectDetail (2,6) page.
 *
 *  Pure host-side controller over the committed lane + served catalogs (the
 *  reader model lives in render/rop4/keyword.js): no DOM, no VM import, no
 *  image handling. Every verb mirrors one native arm of
 *  `Keyword::onReleasedComponent @0xa5b24` (PC+8 table base @0xa5b48, bound
 *  `cmp r3,#0x19` for comps 4..29) and `CollectDetail::onReleasedComponent
 *  @0x54120` (table base @0x5416c, comps 4..15); the host owns mounting, SFX
 *  playback through the `sfx` seam, the frame stack through `changeFrame` and
 *  the READ-MARK write through `markRead`.
 *
 *  Tap table (all addresses `libroomofprey4.arm32`, VA == file offset):
 *  - 4 -> ChangeFrame(5,4) ProfileBase @0xa5c24, SFX 0x656 (1622) @0xa5c4c.
 *  - 5 -> self no-op (@0xa5c18 default arm: KW_SetPressComponentIdx(-1)
 *    @0xa46e4); same inert arm serves comps 8 (box) and 15 (scrollbar).
 *  - 6 -> ChangeFrame(5,8) ColEnd @0xa5c64; 7 -> ChangeFrame(5,9) Mission
 *    @0xa5c70; both share the nav tail @0xa5c2c, SFX 1622.
 *  - 9..12 -> `KW_TabInit @0xa59c0` (arm @0xa5c7c -> @0xa5ce4, SFX 1622):
 *    comp 9 -> tabIdx 3 ALL, 10 -> 0, 11 -> 1, 12 -> 2 (fixture cases);
 *    the tab re-arms the page (`KW_PageSet(0, tabComp) @0xa5a80` -> @0xa53a0,
 *    selection struct @0xab6fc writes @0xa5a4c/@0xa5a94) -> page 1, selection
 *    cleared. THE READER IS THE BANK: every tap recount derives from the live
 *    keywordBytes4 lane (GetCountOpenKeywordType @0x90764), nothing cached.
 *  - 13/14 -> paging through `KW_PageSet @0xa53a0` (@0xa5d08/@0xa5e24 arms,
 *    SFX 1622). NO WRAP, NO CLAMP: the arrows are ACTIVATED iff next is
 *    possible (curPage*12 < max @0xa5484) / prev is possible (curPage > 1
 *    @0xa54a8); an out-of-bound tap lands on a deactivated comp (@0xa54c8/
 *    @0xa54f0) and is refused.
 *  - 16 -> detail open (@0xa5eb4 -> @0xa5efc ChangeFrame(2,6), SFX 1622
 *    @0xa5f30): writes `SetSwitchKeyword(id, 2) @0x90494` @0xa62c4 IFF the
 *    field is 1 — the read mark fires ON DETAIL OPEN, never on a bare select.
 *  - 17..28 -> cells (@0xa5f44 arm): first tap SELECTS (SFX 0x66a = 1642
 *    @0xa60f4/@0xa60f8, KW_SetKeyInfo @0xa60ec, activate comp 16 — no bank
 *    write); second tap on the selected cell opens the detail (read mark
 *    @0xa631c iff field 1, ChangeFrame(2,6) @0xa6214, SFX 1622). Field-3 /
 *    past-total cells paint nothing (KW_PageComponentSet @0xa4bf4) and take
 *    no tap.
 *  - 29 -> close: ChangeFrame(4,0) TopState @0xa5be8 (arm @0xa5bb0; the
 *    in-game alt @0xa6130 targets (4,2)), SFX 0x652 (1618) @0xa5bf8/@0xa5c00.
 *
 *  Detail table (`CollectDetail::onReleasedComponent @0x54120`, NO native
 *  SFX anywhere inside the frame — collectdetail.md §4): zoom gate @0x54140
 *  swallows everything but comp 14 while a picture is up; comps 4..7 nav
 *  (5,4)/(5,7)/(5,8)/(5,9) @0x541d8-@0x542d0; 9/10 share the paging arm
 *  @0x541b4 (body-page walk undecoded — refused by name, never invented);
 *  11 prev / 12 next walk the caller tab's active list with `Menu::MoveCur
 *  @0xab980` (@0x542bc / @0x54268) and CLAMP at the boundaries (no wrap, no
 *  cross-tab); 13 zooms the illustration (PD_LoadPicture @0x540bc, when
 *  df1587_0 row +4 != 0xff); 14 dismisses the zoom (@0x54098) or pops
 *  ChangeFrame(3, caller=7) @0x542e4; 15 closes ChangeFrame(4,2) @0x542a8.
 *  Every (re)open runs PD_SetInfo @0x53558, which fires the read mark
 *  `SetSwitchKeyword(id, 2) @0x90494` @0x53fa8 iff the field is 1 — so the
 *  ids a walk lands on get marked exactly like on the first open.
 *
 *  The bank (the live `keywordBytes4` lane — proved to be the 2-bit
 *  MSB-first gd+0x10b record: GetSwitchKeyword @0x90474 -> Get2BitSwitch
 *  @0x8fe70 fold `bank[id>>2] >>> 2*(3-(id&3)) & 3`, writer @0x8fea8, span
 *  0x33 @0x938e8; save4.js ROP4_SAVED_LANES carries it) is CALLER-OWNED.
 *  The port VM (opcode 114) only ever writes 1 (the read mark 2 is the UI's
 *  own write) — `markRead(id)` is the host seam for `SetSwitchKeyword(id,2)
 *  @0x90494` (wire `setKeywordField4` from inventory4.js). Reads follow the
 *  READER: cell actions + tab counts derive from the bank at plan-build time
 *  (KW_PageComponentSet @0xa4b48 repaints on return: @0xa4d08 action 0 arm).
 */

import {
  buildRoP4KeywordPage,
  buildRoP4KeywordDetail,
  hitRoP4Keyword,
  hitRoP4KeywordDetail,
  getRoP4KeywordSwitch,
  roP4KeywordTabList,
  roP4KeywordCounts,
  ROP4_KW_TAB_BUTTONS,
  ROP4_KW_NAV,
  ROP4_KW_PAGE_COMPS,
  ROP4_KW_DETAIL_COMP,
  ROP4_KW_CELL_SFX,
  ROP4_KW_DETAIL_SFX,
  ROP4_KW_BACK,
  ROP4_KEYWORD_CELLS_PER_PAGE,
  ROP4_KEYWORD_READ_MARK,
  ROP4_KEYWORD_IMAGE_ABSENT,
} from '../../render/rop4/keyword.js';

/** SFX ids of the keyword tap table (0x656=1622 nav/tab/page/detail,
 *  0x66a=1642 cell select, 0x652=1618 close). */
export const ROP4_KEYWORD_SFX = Object.freeze({
  nav: 1622, tab: 1622, page: 1622, detail: ROP4_KW_DETAIL_SFX.id, cell: ROP4_KW_CELL_SFX.select, back: 1618,
});

/** CollectDetail (2,6) tap table (caller=7): nav arms + no native SFX. */
export const ROP4_KEYWORD_DETAIL_NAV = Object.freeze({
  4: Object.freeze({ to: [5, 4], screen: 'ProfileBase', addr: 0x541d8 }),
  5: Object.freeze({ to: [5, 7], screen: 'Keyword', addr: 0x541ec }),
  6: Object.freeze({ to: [5, 8], screen: 'ColEnd', addr: 0x54290 }),
  7: Object.freeze({ to: [5, 9], screen: 'Mission', addr: 0x542d0 }),
});

function isSeam(fn, name) {
  if (fn === undefined || fn === null) return null;
  if (typeof fn !== 'function') throw new TypeError(`rop4 keyword controller: ${name} must be a function (host seam) or absent`);
  return fn;
}

/**
 * Create the keyword machine. `bank` = the live keywordBytes4 lane (READER
 * input, caller-owned); `keywords` = served CSV 5 rows (id/flagA/roomIdx/
 * imgIdx/subject/dsc); `rooms`/`chars` = CSV 9 / CSV 3 rows for the strip
 * room-line; `sfx(id)` / `changeFrame(verb, sub)` / `markRead(id)` = host
 * seams (absent seams still return the record, they just do not play/switch/
 * write). `tab` starts at 3 (ALL) exactly like Keyword::Init @0xa6e44.
 */
export function createRoP4KeywordController({
  bank, keywords, rooms = null, chars = null,
  sfx = null, changeFrame = null, markRead = null, tab = 3,
} = {}) {
  if (!Array.isArray(bank) || bank.length > 0x33) {
    throw new RangeError('rop4 keyword controller: need the live keywordBytes4 lane (<= 0x33 bytes, gd+0x10b record span memset @0x938e8; [] is the fresh-run zero state)');
  }
  if (!Number.isInteger(tab) || tab < 0 || tab > 3) {
    throw new RangeError(`rop4 keyword controller: tab ${String(tab)} outside KW_TabInit modes 0..3 (@0xa59e4 table)`);
  }
  if (!Array.isArray(keywords) || keywords.length !== 200) {
    throw new RangeError('rop4 keyword controller: keywords must be the served 200-row CSV 5 catalog');
  }
  const play = isSeam(sfx, 'sfx');
  const change = isSeam(changeFrame, 'changeFrame');
  const mark = isSeam(markRead, 'markRead');
  const state = { tab, page: 1, selected: null, detail: { open: false, listIndex: null, zoomed: false } };

  const spec = () => ROP4_KW_TAB_BUTTONS.find((t) => t.tab === state.tab);
  const list = () => roP4KeywordTabList(keywords, state.tab); // gd+0x13e fold
  const pageCount = () => Math.max(1, Math.ceil(list().length / ROP4_KEYWORD_CELLS_PER_PAGE));
  const fieldOf = (id) => getRoP4KeywordSwitch(bank, id);

  /** Detail (re)open @0xa5efc/@0xa6214/@0x54264: the READ MARK fires IFF the
   *  field is 1 (@0xa62c4/@0xa631c/PD_SetInfo @0x53fa8); field 0/2/3 keep the
   *  bank untouched. */
  function openDetailAt(listIndex) {
    const ids = list();
    const id = ids[listIndex];
    const field = fieldOf(id);
    const markedRead = field === 1;
    if (markedRead) mark?.(id); // SetSwitchKeyword(id, 2) @0x90494
    state.detail = { open: true, listIndex, zoomed: false };
    return { id, field, markedRead, valueAfter: markedRead ? ROP4_KEYWORD_READ_MARK : field };
  }

  const driver = {
    /** bank-derived scalars — RECOMPUTED every call (@0x90764 is a reader,
     *  not a cache; a bank change is reflected by the next read). */
    counts() {
      return roP4KeywordCounts(bank, list());
    },

    snapshot() {
      return Object.freeze({
        tab: state.tab, tabId: spec().id, page: state.page, pageCount: pageCount(),
        total: list().length, open: driver.counts().open,
        selected: state.selected,
        detail: Object.freeze({ ...state.detail }),
      });
    },

    /** Page plan at the LIVE display size (paint module owns geometry,
     *  reader module owns bank-derived states — nothing cached here). */
    plan(display) {
      return buildRoP4KeywordPage({
        w: display?.w, h: display?.h, bank, keywords, rooms, chars,
        tab: state.tab, page: state.page, selected: state.selected,
      });
    },

    /** Detail plan for the currently open CollectDetail (2,6) page. */
    detailPlan(display) {
      if (!state.detail.open) throw new Error('rop4 keyword controller: detail is not open (open it via comp 16 or a second cell tap)');
      const ids = list();
      const id = ids[state.detail.listIndex];
      return buildRoP4KeywordDetail({
        w: display?.w, h: display?.h,
        row: keywords[id], rooms, chars,
        listIndex: state.detail.listIndex, total: ids.length,
        zoomed: state.detail.zoomed, field: fieldOf(id),
      });
    },

    /** One tap: while the detail is pushed, route the @0x54120 table; else the
     *  @0xa5b24 table. Resolves the comp under (x,y) at the live halves. */
    tap(x, y, display) {
      if (state.detail.open) return driver.tapDetail(x, y, display);
      const hit = hitRoP4Keyword(driver.plan(display), x, y);
      if (!hit) return { action: 'none', hit: null };
      if (hit.kind === 'tab') return driver.tapTab(hit.comp);
      if (hit.kind === 'cell') return driver.tapCell(hit.cell);
      if (hit.kind === 'nav') return driver.tapNav(hit.comp);
      if (hit.kind === 'page') return driver.tapPage(hit.comp);
      if (hit.kind === 'detail') return driver.tapMore();
      if (hit.kind === 'noop') return { action: 'noop', comp: hit.comp, via: 'Keyword default arm @0xa5c18 (box 8 / scrollbar 15 / self 5: no ChangeFrame, no SFX)' };
      return driver.tapBack();
    },

    /** KW_TabInit @0xa59c0: store the tab (comp 9..12 -> tabIdx 3/0/1/2),
     *  re-arm the page (@0xa5a80 -> KW_PageSet(0)), clear the selection,
     *  RECOUNT from the bank, SFX 1622 (@0xa5c7c -> @0xa5ce4 tail). */
    tapTab(comp) {
      const t = ROP4_KW_TAB_BUTTONS.find((x) => x.comp === Number(comp));
      if (!t) throw new RangeError(`tapTab: comp ${String(comp)} outside KW_TabInit buttons 9..12 (@0xa59e4 table)`);
      state.tab = t.tab;
      state.page = 1; // KW_PageSet(0, tabComp) @0xa5a80 (selection struct @0xab6fc re-arms @0xa5a4c/@0xa5a94)
      state.selected = null; // the strip follows the re-armed list
      play?.(t.sfx); // 0x656 @0xa5c4c-style tail
      return {
        action: 'keyword-tab',
        comp: t.comp,
        tab: t.tab,
        tabId: t.id,
        total: list().length, // [frame,#0xa8] via @0x905c4
        open: driver.counts().open, // [frame,#0xaa] via @0x90764 — from THIS bank
        sfx: t.sfx,
        page: state.page,
        via: `Keyword::KW_TabInit @0xa59c0 (comp ${t.comp} slot @0x${(0xa59e4 + (t.comp - 9) * 4).toString(16)} -> body @0x${t.body.toString(16)}, SFX 0x656)`,
      };
    },

    /** Paging comps 13/14 — guarded by the arrow ACTIVATION state (KW_PageSet
     *  @0xa5484/@0xa54a8; deactivated arrows @0xa54c8/@0xa54f0 take no page
     *  step, no wrap): out-of-bound taps are refused records. SFX 1622. */
    tapPage(comp) {
      const dir = Number(comp) === ROP4_KW_PAGE_COMPS.next ? 1
        : Number(comp) === ROP4_KW_PAGE_COMPS.prev ? -1 : null;
      if (dir === null) throw new RangeError(`tapPage: comp ${String(comp)} is not a page comp (13/14)`);
      const pages = pageCount();
      const before = state.page;
      const allowed = dir === 1 ? state.page < pages : state.page > 1;
      if (!allowed) {
        return {
          action: 'page-refused', comp: Number(comp), page: before, pageCount: pages, sfx: null,
          via: dir === 1
            ? 'comp 13 deactivated @0xa54c0/@0xa54cc (curPage*12 >= max @0xa5474) — no wrap'
            : 'comp 14 deactivated @0xa54e4/@0xa54f0 (curPage <= 1 @0xa5498) — no wrap',
        };
      }
      state.page = before + dir; // [frame,#0x88] `strh @0xa54b8`
      play?.(1622); // nav arms @0xa5d08/@0xa5e24 share the 0x656 tail
      return {
        action: 'page', comp: Number(comp), direction: dir === 1 ? 'next' : 'prev',
        page: state.page, pageBefore: before, pageCount: pages, sfx: 1622,
        via: dir === 1 ? 'Keyword comp 13 @0xa5d08 (SetCurSel + KW_SetKeyInfo @0xa5d68 + KW_PageSet @0xa5d84)'
          : 'Keyword comp 14 @0xa5e24 (KW_PageSet @0xa5e94 + KW_SetKeyInfo @0xa5eac)',
      };
    },

    /** Cell tap 17..28 (@0xa5f44): first tap selects (SFX 0x66a @0xa60f8 —
     *  NO bank write); a second tap on the selected cell opens the detail
     *  (read mark @0xa631c iff field 1, ChangeFrame(2,6) @0xa6214, SFX 1622). */
    tapCell(cell) {
      if (!Number.isInteger(cell) || cell < 0 || cell > 11) {
        throw new RangeError(`tapCell: cell ${String(cell)} outside 0..11 (comps 0x11..0x1c)`);
      }
      const ids = list();
      const listIndex = (state.page - 1) * ROP4_KEYWORD_CELLS_PER_PAGE + cell;
      if (listIndex >= ids.length) {
        return { action: 'none', comp: 0x11 + cell, note: 'past-total cell paints nothing (KW_PageComponentSet @0xa53f4-@0xa5420 guard) and takes no tap' };
      }
      const id = ids[listIndex];
      const field = fieldOf(id);
      if (field === 3) {
        return { action: 'none', comp: 0x11 + cell, note: 'field 3 is the UNPAINTED arm (@0xa4bc4 bne @0xa4bf4) — the cell takes no tap' };
      }
      if (state.selected === listIndex) {
        const opened = openDetailAt(listIndex);
        play?.(1622); // SFX 0x656 @0xa620c tail
        change?.(2, 6);
        return {
          action: 'collect-detail', comp: 0x11 + cell, cell, id, listIndex,
          changeFrame: [2, 6], screen: 'CollectDetail',
          fieldBefore: opened.field, markedRead: opened.markedRead, valueAfter: opened.valueAfter,
          sfx: 1622,
          via: 'Keyword 2nd tap on the selected cell: read mark SetSwitchKeyword(id,2) @0xa631c iff field 1 -> ChangeFrame(2,6) @0xa6214 (SFX 0x656 @0xa620c)',
        };
      }
      state.selected = listIndex;
      play?.(ROP4_KW_CELL_SFX.select); // 0x66a = 1642 @0xa60f4/@0xa60f8
      return {
        action: 'keyword-cell', comp: 0x11 + cell, cell, id, listIndex, field,
        selected: listIndex,
        sfx: ROP4_KW_CELL_SFX.select,
        markedRead: false, // a bare select NEVER writes the bank
        via: 'Keyword cell arm @0xa5f44: KW_SetKeyInfo @0xa60ec (SFX 0x66a @0xa60f8) — selection only, no bank write',
      };
    },

    /** comp 16 (04_c_boxmore): open the detail of the SELECTED id (@0xa5eb4
     *  -> ChangeFrame(2,6) @0xa5efc, SFX 0x656 @0xa5f3c, read mark @0xa62c4
     *  iff field 1). No selection -> the strip/info buffers have nothing
     *  (@0xa4fd0 gate family) and the arm does not open. */
    tapMore() {
      if (state.selected === null) {
        return { action: 'none', comp: ROP4_KW_DETAIL_COMP, note: 'no selection — the boxmore arm has no keyword id to open (buffers [frame+0x8c..0x94] stay unbuilt)' };
      }
      const opened = openDetailAt(state.selected);
      play?.(ROP4_KW_DETAIL_SFX.id); // 0x650+6 @0xa5f28/@0xa5f30
      change?.(2, 6);
      return {
        action: 'collect-detail', comp: ROP4_KW_DETAIL_COMP,
        id: opened.id, listIndex: state.selected,
        changeFrame: [2, 6], screen: 'CollectDetail',
        fieldBefore: opened.field, markedRead: opened.markedRead, valueAfter: opened.valueAfter,
        sfx: ROP4_KW_DETAIL_SFX.id,
        via: `Keyword comp 16 @0xa5eb4: read mark SetSwitchKeyword(id,2) @0xa62c4 iff field 1 (was ${opened.field}) -> ChangeFrame(2,6) @0xa5efc (SFX 0x656 @0xa5f3c)`,
      };
    },

    /** Sibling nav comps 4/6/7 (named targets, SFX 1622); comp 5 self no-op. */
    tapNav(comp) {
      const t = ROP4_KW_NAV[Number(comp)];
      if (!t) throw new RangeError(`tapNav: comp ${String(comp)} outside nav 4..7`);
      if (t.noop) return { action: 'noop', comp: Number(comp), via: 'Keyword comp 5 = self (table slot @0xa5c18: KW_SetPressComponentIdx(-1) @0xa46e4, no ChangeFrame/SFX)' };
      play?.(t.sfx); // 0x656
      change?.(t.to[0], t.to[1]);
      return {
        action: 'keyword-nav',
        comp: Number(comp),
        verb: t.to[0],
        frame: t.to[1],
        screen: t.screen,
        sfx: t.sfx,
        via: `Keyword::onReleasedComponent comp ${Number(comp)} -> ChangeFrame(${t.to[0]},${t.to[1]}) @0x${t.addr.toString(16)} (SFX @0x${t.sfxAddr.toString(16)})`,
      };
    },

    /** Close comp 29 -> ChangeFrame(4,0) TopState @0xa5be8, SFX 0x652 @0xa5c00. */
    tapBack() {
      play?.(1618);
      change?.(ROP4_KW_BACK.verb, ROP4_KW_BACK.sub);
      return {
        action: 'back',
        verb: ROP4_KW_BACK.verb,
        sub: ROP4_KW_BACK.sub,
        screen: 'TopState',
        semantics: 'pop-to-root (title-side context; the in-game alt arm @0xa6130 targets (4,2) — named in the paint module)',
        sfx: 1618,
        via: ROP4_KW_BACK.via,
      };
    },

    /* ---------------- detail-page arms (@0x54120, NO native SFX) --------------- */

    tapDetail(x, y, display) {
      if (!state.detail.open) throw new Error('rop4 keyword controller: tapDetail needs an open detail (tap a cell twice or comp 16 first)');
      const hit = hitRoP4KeywordDetail(driver.detailPlan(display), x, y);
      if (!hit) return { action: 'none', hit: null, note: state.detail.zoomed ? 'zoom gate @0x54140: only comp 14 is handled while the picture is up' : null };
      if (hit.kind === 'detail-nav') return driver.detailNav(hit.comp);
      if (hit.kind === 'detail-prev') return driver.detailPrev();
      if (hit.kind === 'detail-next') return driver.detailNext();
      if (hit.kind === 'detail-picture') return driver.detailPicture();
      if (hit.kind === 'detail-back') return driver.detailBack();
      if (hit.kind === 'detail-close') return driver.detailClose();
      return {
        action: 'none', comp: hit.comp,
        note: 'paging comps 9/10 share the arm @0x541b4 (body-page walk UNDECODED) — refused by name, never an invented page step',
      };
    },

    detailNav(comp) {
      const t = ROP4_KEYWORD_DETAIL_NAV[Number(comp)];
      if (!t) throw new RangeError(`detailNav: comp ${String(comp)} outside 4..7 (@0x5416c table)`);
      change?.(t.to[0], t.to[1]);
      return {
        action: 'detail-nav', comp: Number(comp), verb: t.to[0], frame: t.to[1], screen: t.screen, sfx: null,
        via: `CollectDetail comp ${Number(comp)} -> ChangeFrame(${t.to[0]},${t.to[1]}) @0x${t.addr.toString(16)} (no native SFX in @0x54120)`,
      };
    },

    /** comp 11 prev: Menu::MoveCur(-1) @0x542bc through @0xab980 — CLAMPS at
     *  the tab head (no wrap, no cross-tab). Each opened id re-runs
     *  PD_SetInfo: read mark @0x53fa8 iff field 1. No SFX. */
    detailPrev() {
      if (state.detail.listIndex <= 0) {
        return { action: 'detail-refused', direction: 'prev', listIndex: state.detail.listIndex, sfx: null, via: 'comp 11 clamps at the caller tab head (Menu::MoveCur @0xab980 @0x542bc — no wrap, no cross-tab)' };
      }
      const opened = openDetailAt(state.detail.listIndex - 1);
      return {
        action: 'detail-prev', id: opened.id, listIndex: state.detail.listIndex,
        fieldBefore: opened.field, markedRead: opened.markedRead, valueAfter: opened.valueAfter, sfx: null,
        via: 'CollectDetail comp 11: Menu::MoveCur(-1) @0x542bc + PD_SetInfo @0x53558 (read mark @0x53fa8 iff field 1)',
      };
    },

    /** comp 12 next: MoveCur(+1) @0x54268 — CLAMPS at the tab tail. */
    detailNext() {
      const ids = list();
      if (state.detail.listIndex >= ids.length - 1) {
        return { action: 'detail-refused', direction: 'next', listIndex: state.detail.listIndex, sfx: null, via: `comp 12 clamps at the caller tab tail (list total ${ids.length} — no wrap, no cross-tab)` };
      }
      const opened = openDetailAt(state.detail.listIndex + 1);
      return {
        action: 'detail-next', id: opened.id, listIndex: state.detail.listIndex,
        fieldBefore: opened.field, markedRead: opened.markedRead, valueAfter: opened.valueAfter, sfx: null,
        via: 'CollectDetail comp 12: Menu::MoveCur(+1) @0x54268 + PD_SetInfo @0x53558 (read mark @0x53fa8 iff field 1)',
      };
    },

    /** comp 13: zoom the illustration (PD_LoadPicture @0x540bc when df1587_0
     *  +4 != 0xff — the record id is carried, pixels fail closed). */
    detailPicture() {
      const ids = list();
      const row = keywords[ids[state.detail.listIndex]];
      const hasImage = row.imgIdx !== null && row.imgIdx !== undefined && row.imgIdx !== ROP4_KEYWORD_IMAGE_ABSENT;
      if (!hasImage) {
        return { action: 'none', comp: 13, note: `row +4 == ${row.imgIdx === null || row.imgIdx === undefined ? 'null (0xff)' : row.imgIdx} — comp 13 deactivated @0x53fb0` };
      }
      state.detail.zoomed = true;
      return {
        action: 'detail-picture', comp: 13,
        record: `df${531 + row.imgIdx}_0`, sfx: null,
        pixelsFailClosed: true, // LoadGbm @0x540d4 record unstaged — dim 0xbe + centered draw are plan words only
        via: 'CollectDetail comp 13 -> PD_LoadPicture @0x540bc (add #0x210 / add #3 -> LoadGbm(531+imgIdx) @0x540d4)',
      };
    },

    /** comp 14: dismiss the zoom (@0x54098) or pop back ChangeFrame(3, 7). */
    detailBack() {
      if (state.detail.zoomed) {
        state.detail.zoomed = false;
        return { action: 'detail-zoom-close', comp: 14, sfx: null, via: 'zoom open: comp 14 dismisses the picture (PD_FreePicture @0x54098) — the @0x54140 gate keeps it the only handler' };
      }
      state.detail = { open: false, listIndex: null, zoomed: false };
      change?.(3, 7);
      return {
        action: 'detail-back', verb: 3, sub: 7, screen: 'Keyword', sfx: null,
        via: 'CollectDetail comp 14 -> ChangeFrame(3, caller=7) @0x542e4 (pop back to the Keyword frame — repaint follows the reader: the marked id now takes the action 0 arm @0xa4d08)',
      };
    },

    /** comp 15: close -> ChangeFrame(4,2) TopState @0x542a8 (no SFX). */
    detailClose() {
      state.detail = { open: false, listIndex: null, zoomed: false };
      change?.(4, 2);
      return {
        action: 'detail-close', verb: 4, sub: 2, screen: 'TopState', sfx: null,
        via: 'CollectDetail comp 15 -> ChangeFrame(4,2) @0x542a4/@0x542a8',
      };
    },
  };
  return driver;
}
