/** RoP4 (game pack 4) TIMELINE touch + state — the Timeline frame (2,14).
 *
 *  Pure host-side controller over the committed model (game/rop4/timeline4.js)
 *  and the paint plan (render/rop4/timeline.js): no DOM, no VM import, no
 *  image handling. Every verb mirrors one arm of
 *  `Timeline::onReleasedComponent @0xcb658`; the host owns mounting, SFX
 *  playback through the `sfx` seam and the frame POP through `back`.
 *
 *  Native contract (all `libroomofprey4.arm32`):
 *  - Paging comp 11 `05_time_scroll` (@0xcb804/@0xcb80c): page register
 *    [this,#0x88] `sub r3,r3,#6 @0xcb824`, clamp 0 (`movle r3,#0 @0xcb838`);
 *    comp 105 `05_time_scroll03` (@0xcb948/@0xcb968): `add #6`, clamp 27
 *    (`movgt r3,#0x1b @0xcb97c`). Both share the tail @0xcb984: re-derive the
 *    bands via `TL_TimeSetPage @0xcb2bc`, CLEAR the detail flag
 *    (`strb r3=0,[this,#0x8d] @0xcb9c0`), play SFX 0x650+6 = 1622
 *    (@0xcb92c-family `mov r1,#0x650 / add r1,#6 @0xcb9b4`, `bl @0xc9574`).
 *    comp 104 (`05_time_scroll02`, 0x68) has NO arm (> 0x67 and != 0x69 ->
 *    return @0xcb7a8): the scrollbar thumb is not a button.
 *  - Row selection: the 30 data cells comps 43..72 (i01..i30 — the spec's
 *    "comps 43..72 select a row and set [this,#0x8d] := 1", arm @0xcb758:
 *    `moveq r3,#1 / strbeq @0xcb76c` then `Menu::SetCurSel @0xab6fc` with
 *    sel = (comp-43) + [this,#0x8c] = (page+slot)*5 + col @0xcb784-@0xcb794);
 *    the 30 locked cells comps 12..41 (n01..n30, arm @0xcb9d4 — same sel
 *    write with bandBase 12 @0xcb9e4, flag set @0xcb9f8, then the n cell
 *    deactivates and its i twin activates @0xcba28/@0xcba3c); the 30 marker
 *    cells comps 74..103 (dot1..dot30, arm @0xcb7ac: `strb r4=0,[this,#0x8d]
 *    @0xcb7bc` clears the detail, sel = (comp-74) + page*5 @0xcb7c0-@0xcb7d4).
 *    WHICH band answers follows the READER (TL_TimeSetPage @0xcb2bc:
 *    `ldrsh` the bank word, `cmn #1 @0xcb58c` -> locked activates the dot
 *    @0xcb2e8, unlocked activates the data cell @0xcb594; the touch pre-loop
 *    @0xcb6cc only dispatches activated comps). The drawn tab is sel%5
 *    (TL_DrawName `smull`/mod-5 @0xcc248-@0xcc270), so every tap moves the
 *    tab exactly like the native highlight.
 *  - Tab lock: `GetSwitchTimeCharOn @0x901fc` (gd+0x58+tab == 0 -> locked).
 *    The native has no separate tab button — the tab is the tapped cell's
 *    column; the PORT's explicit tab affordances (the host button row and
 *    the column header strip `tap()` maps onto) REFUSE a locked tab, per the
 *    spec's "a tab is unlocked iff ..." rule.
 *  - Close: the spec's "comp 41" is the `cmp r7,#0x29 @0xcb7f0` dispatch
 *    bound; the arm with the spec's effects runs at r7 == 0x2a = 42
 *    (`00_c_close`): bands + scrolls + comp 73 deactivated @0xcb844-@0xcb8d8,
 *    `UI_SetComponentAction(8, 0xe)` @0xcb900/@0xcb90c (state 0xe), SFX
 *    0x650+2 = 1618 @0xcb92c/@0xcb940. Close is the ONLY exit — the pushed
 *    frame pops through the host (`back` seam; verb 3 ReturnFrame POP
 *    @0x4a138 per titleflow ROP4_VERBS).
 */

import {
  buildRoP4TimelinePage,
  hitRoP4Timeline,
  ROP4_TIMELINE_TOUCH,
  ROP4_TIMELINE_LAYOUT,
} from '../../render/rop4/timeline.js';
import {
  isTimeCharOn,
  getTimeLineCharIdx,
  getTimeLineData,
  clampTimelinePage,
  ROP4_TIMELINE_LOCKED,
} from '../../game/rop4/timeline4.js';

/** SFX ids (arm cites in the header; the host plays them through `sfx`). */
export const ROP4_TIMELINE_SFX = Object.freeze({
  page: ROP4_TIMELINE_TOUCH.sfx.page,   // 1622 (df1622_0 staged audio) @0xcb92c/@0xcb9bc
  close: ROP4_TIMELINE_TOUCH.sfx.close, // 1618 (df1618_0 staged audio) @0xcb928/@0xcb940
  cell: null,                           // no SFX arm on the 12..72 bands (dispatch tail b @0x97d98 plays none)
});

function isSeam(fn, name) {
  if (fn === undefined || fn === null) return null;
  if (typeof fn !== 'function') throw new TypeError(`rop4 timeline controller: ${name} must be a function (host seam) or absent`);
  return fn;
}

/**
 * Create the timeline machine over the CALLER-OWNED banks: `bank` (the
 * 165-word gd+0x16b8 table — the same memory the checkpoint banks as
 * `passChar4`; the VM DIFF in timeline-build.md §4 routes op120 writes into
 * it) and `switches` (the 5 gd+0x58 tab bytes; the op28 DIFF routes
 * SetHeroChar's SetSwitchTimeCharOn @0x9019c tail into them). Reads follow
 * the READER — every lock, every row state, the detail box derive from the
 * banks at plan-build time, never from a cache. `timeline`/`rooms`/`chars`
 * = served catalog rows (content.json arrays; absent -> text fails closed
 * by name inside the plan).
 */
export function createRoP4TimelineController({ bank, switches, sfx = null, back = null, timeline = null, rooms = null, chars = null, tab = 0, page = 0 } = {}) {
  if (!Array.isArray(bank) || bank.length !== 165) {
    throw new RangeError(`rop4 timeline controller: need the 165-word gd+0x16b8 bank (@0x90fc0 fill size), got ${Array.isArray(bank) ? bank.length : typeof bank}`);
  }
  if (!Array.isArray(switches) || switches.length !== 5) {
    throw new RangeError(`rop4 timeline controller: need the 5 gd+0x58..0x5c switch bytes, got ${Array.isArray(switches) ? switches.length : typeof switches}`);
  }
  if (!Number.isInteger(tab) || tab < 0 || tab > 4) {
    throw new RangeError(`rop4 timeline controller: tab ${String(tab)} outside 0..4 (@0x9011c)`);
  }
  if (!Number.isInteger(page) || page < 0 || page > ROP4_TIMELINE_LAYOUT.pageMax) {
    throw new RangeError(`rop4 timeline controller: page ${String(page)} outside [this,#0x88] clamps 0..27 (@0xcb838/@0xcb97c)`);
  }
  const play = isSeam(sfx, 'sfx');
  const pop = isSeam(back, 'back');
  const state = { tab, page, sel: null, detail: false }; // [this,#0x7c] / [this,#0x8d]

  const specFor = (sel) => {
    if (sel === null) return null;
    const value = bank[sel] | 0;
    const row = Math.trunc(sel / 5);
    const col = sel % 5;
    return { sel, row, col, value, locked: value === ROP4_TIMELINE_LOCKED };
  };

  const driver = {
    snapshot() {
      return Object.freeze({
        tab: state.tab, charId: getTimeLineCharIdx(state.tab),
        page: state.page, sel: state.sel, detail: state.detail,
        selected: specFor(state.sel),
      });
    },

    /** Page plan at the LIVE display size (paint module owns geometry). */
    plan(display) {
      return buildRoP4TimelinePage({
        w: display?.w, h: display?.h, bank, switches,
        tab: state.tab, page: state.page,
        selected: state.detail && state.sel !== null ? state.sel : null,
        timeline, rooms, chars,
      });
    },

    /** One tap: resolve the comp under (x,y) at the live halves, then dispatch. */
    tap(x, y, display) {
      const hit = hitRoP4Timeline(driver.plan(display), x, y);
      if (!hit) return { action: 'none', hit: null };
      if (hit.kind === 'tab') return driver.tapTab(hit.tab);
      if (hit.kind === 'cell') return driver.tapCell(hit.slot, hit.col);
      if (hit.kind === 'page') return driver.tapPage(hit.comp);
      return driver.tapClose();
    },

    /** Explicit tab select. A locked tab REFUSES (`GetSwitchTimeCharOn
     *  @0x901fc` byte == 0 — the spec's unlock rule; the native greys the
     *  name via the @0xcc234/@0xcc274 arms instead of routing a tap). */
    tapTab(tab) {
      if (!Number.isInteger(tab) || tab < 0 || tab > 4) {
        throw new RangeError(`tapTab: tab ${String(tab)} outside 0..4 (@0x9011c)`);
      }
      if (!isTimeCharOn(switches, tab)) {
        return {
          action: 'tab-refused',
          tab,
          charId: getTimeLineCharIdx(tab),
          locked: true,
          sfx: null,
          via: `GetSwitchTimeCharOn @0x901fc: [gd+0x58+${tab}] == 0 -> tab ${tab} locked (writer SetSwitchTimeCharOn @0x9019c only via SetHeroChar op28 @0x901d8)`,
        };
      }
      state.tab = tab; // the drawn tab follows sel%5 natively (@0xcc264); the explicit move keeps sel in step
      if (state.sel !== null && state.sel % 5 !== tab) {
        const row = Math.trunc(state.sel / 5);
        state.sel = row * 5 + tab; // keep (row, col) coherent with the new tab
      }
      return {
        action: 'timeline-tab',
        tab,
        charId: getTimeLineCharIdx(tab),
        sel: state.sel,
        sfx: ROP4_TIMELINE_SFX.cell,
        via: `tab ${tab} -> char ${getTimeLineCharIdx(tab)} (GetTimeLineCharIdx @0x9011c); drawn tab = sel%5 (TL_DrawName mod-5 @0xcc248-@0xcc270)`,
      };
    },

    /** Paging comps 11/105: +/-6 with the exact clamps, detail flag cleared,
     *  SFX 1622 on the shared tail. */
    tapPage(comp) {
      const dir = Number(comp) === ROP4_TIMELINE_TOUCH.pageDownComp ? 1
        : Number(comp) === ROP4_TIMELINE_TOUCH.pageUpComp ? -1 : null;
      if (dir === null) throw new RangeError(`tapPage: comp ${String(comp)} is not a paging comp (11/105; 104/73 take no arm)`);
      const before = state.page;
      state.page = clampTimelinePage(state.page + 6 * dir); // @0xcb824/@0xcb968 + @0xcb838/@0xcb97c
      state.detail = false; // strb r3=0,[this,#0x8d] @0xcb9c0
      play?.(1622); // 0x650+6 @0xcb9b4 -> bl @0xc9574 @0xcb9d0 (up path @0xcb9bc via the shared tail @0xcb984)
      return {
        action: 'page',
        comp: Number(comp),
        direction: dir === 1 ? 'down' : 'up',
        page: state.page,
        pageBefore: before,
        clamped: state.page === before || state.page === 0 || state.page === 27,
        sfx: 1622,
        via: dir === 1
          ? 'Timeline comp 105 arm @0xcb948: add r3,#6 @0xcb968, movgt r3,#0x1b @0xcb97c, tail TL_TimeSetPage @0xcb2bc @0xcb988, detail clear @0xcb9c0, SFX @0xcb9b4'
          : 'Timeline comp 11 arm @0xcb80c: sub r3,#6 @0xcb824, movle r3,#0 @0xcb838, tail @0xcb984 (shared SFX 1622 + TL_TimeSetPage)',
      };
    },

    /** Cell tap: the READER picks the arm — the bank word says whether this
     *  cell answers as DOT (locked: sel write, detail flag := 0, @0xcb7ac
     *  arm — and PostRender @0xcc614 draws no box for -1 anyway) or as the
     *  DATA CELL (event known: sel write, [this,#0x8d] := 1, @0xcb758 arm).
     *  sel := (page+slot)*5 + col — the native word index (@0xab6fc write
     *  through @0xcb794/@0xcb7d4); the drawn tab follows sel%5. */
    tapCell(slot, col) {
      if (!Number.isInteger(slot) || slot < 0 || slot >= ROP4_TIMELINE_TOUCH.slotsPerPage) {
        throw new RangeError(`tapCell: slot ${String(slot)} outside 0..5 (30 comps per band = 6 slots x 5 cols, @0xcb6e4 loop bound #0x1e)`);
      }
      if (!Number.isInteger(col) || col < 0 || col > 4) {
        throw new RangeError(`tapCell: col ${String(col)} outside 0..4 (5 character columns @0xcc914)`);
      }
      const row = state.page + slot;
      if (row >= 33) {
        return { action: 'none', slot, col, note: 'slot past row 32 — no bank word, no arm' };
      }
      const sel = row * 5 + col;
      const value = getTimeLineData(bank, row, col);
      state.sel = sel; // SetCurSel @0xab6fc @0xcb794/@0xcb7d4/@0xcba04
      state.tab = sel % 5; // the drawn tab is sel%5 (TL_DrawName @0xcc264)
      const locked = value === ROP4_TIMELINE_LOCKED;
      state.detail = !locked; // @0xcb9f4 moveq #1 (data cell) vs @0xcb7bc strb 0 (dot arm)
      const bandComp = locked ? ROP4_TIMELINE_TOUCH.dotFirst + slot * 5 + col : ROP4_TIMELINE_TOUCH.iBandFirst + slot * 5 + col;
      const record = {
        action: locked ? 'timeline-cell-locked' : 'timeline-cell',
        comp: bandComp,
        slot, col, row, sel,
        value,
        tab: state.tab,
        charId: getTimeLineCharIdx(state.tab),
        detail: state.detail,
        detailShown: !locked, // PostRender @0xcc614: word -1 draws no box even with the flag
        sfx: ROP4_TIMELINE_SFX.cell,
        via: locked
          ? 'dot arm @0xcb7ac: strb #0,[this,#0x8d] @0xcb7bc, sel = (comp-74)+page*5 @0xcb7c0-@0xcb7d4 (word -1 -> PostRender @0xcc614 draws no box)'
          : 'data-cell arm @0xcb758: [this,#0x8d] moveq #1 @0xcb768-@0xcb76c, sel = (comp-43)+page*5 @0xcb784-@0xcb794 (SetCurSel @0xab6fc)',
      };
      if (!locked) {
        const event = Array.isArray(timeline) ? timeline.find((r) => r && r.id === value) ?? null : null;
        record.event = event ? Object.freeze({ ...event }) : null;
        const roomName = event && Array.isArray(rooms) ? rooms.find((r) => r && r.id === event.roomIdx)?.name ?? null : null;
        record.line1 = Object.freeze({ text: roomName, x: null, y: null, note: roomName === null ? 'fail closed by name (served rooms row not supplied) — see the plan detail lines for the live anchors' : 'room name via the proven join @0xcc64c/@0xcc658/@0xcc664' });
        record.line2 = Object.freeze({ text: event?.dsc ?? null, note: 'event dsc @0xcc6a8 (Set_TimeLine row +4)' });
      }
      return record;
    },

    /** Close (the spec's "comp 41" = the 0xcb7f0 bound; the arm fires at 42):
     *  hide bands + state 0xe on comp 8 + SFX 1618, then the host POP. */
    tapClose() {
      state.detail = false; // the bands are deactivated (@0xcb844 loop) — nothing draws
      play?.(1618); // 0x652 @0xcb92c -> bl @0xc9574 @0xcb940
      pop?.(); // the host pops the PUSHed (2,14) (verb 3 ReturnFrame @0x4a138 semantics live in titleflow ROP4_VERBS)
      return {
        action: 'back',
        state: ROP4_TIMELINE_TOUCH.close.state, // 0xe (UI_SetComponentAction(8, 0xe) @0xcb900/@0xcb90c)
        comp: ROP4_TIMELINE_TOUCH.close.comp, // 42 (00_c_close); specComp 41 is the cmp #0x29 @0xcb7f0 bound
        specComp: ROP4_TIMELINE_TOUCH.close.specComp,
        sfx: 1618,
        via: ROP4_TIMELINE_TOUCH.close.via,
      };
    },
  };
  return driver;
}
