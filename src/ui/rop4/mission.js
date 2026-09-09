/** RoP4 (game pack 4) MISSION touch + state — the Mission frame (5,9)/(2,9).
 *
 *  Pure host-side controller over the committed bank + catalog (reader
 *  model in render/rop4/mission.js): no DOM, no VM import, no image handling.
 *  Every verb mirrors one native arm of `Mission::onReleasedComponent @0x51e84`
 *  (PC+8 table @0x51ea8, bound `cmp r3,#0x1b`); the host owns mounting, SFX
 *  playback through the `sfx` seam and the frame stack through `changeFrame`.
 *
 *  Tap table (all addresses `libroomofprey4.arm32`, VA == file offset):
 *  - Tab buttons 9/10/11/31 -> `CM_TabInit @0x51d0c` (`sub r5,#9 / cmp #0x16
 *    @0x51d90-@0x51d98`): store tab 0/1/2/3 to `[frame,#0xb2]`
 *    (@0x51e6c/@0x51e50/@0x51e30/@0x51e04), recount `[frame,#0x92]` through
 *    `CM_GetAttainmentCnt @0x51bc0` — THE READER IS THE BANK (gd+0x167a):
 *    every tab tap re-derives the count from the live bank, nothing is cached
 *    across a bank change. Page re-arms to 1 (@0xab6d4/@0xab71c/@0xab6f0);
 *    the tap tail @0x52098 -> @0x51fe8 plays SFX 0x656 (1622) @0x51ff0; the
 *    arm clears the detail flag (@0x52078 strbne 0,[r4,#0x98]) and the
 *    selection flag (@0x52068 [frame,#0xb0] -> 0).
 *  - Paging 12 next (@0x5209c) / 13 prev (@0x52158) -> `CM_MovePage @0x515c0`
 *    (cell deactivate loop @0x515f0, repaint): the page struct [frame,#0x7c]
 *    moves through `SetPage @0xab6fc` whose guard `ldrsh r3,[r0,#2]; cmp r3,r1;
 *    bxle` @0xab700 refuses a start past the tab total — a single-page tab
 *    CANNOT page (clamp); with two pages next from the last wraps to page 1
 *    (@0x520bc `SetPage(0)`), prev from page 1 wraps to the last page
 *    (@0x52168 `cmp <= 1` -> @0x52418 `SetPage(12*(max-1))`). Both arms clear
 *    the detail flag (`strb r6=0,[r4,#0x98]` @0x52120/@0x521e0) and share the
 *    SFX tail @0x52138/@0x5213c -> 0x656 (1622).
 *  - Detail toggle 15 (@0x51f8c): flips the `[frame,#0x98]` detail popup flag
 *    (mission-frame.md §1/§3); with the flag already up the native also fires
 *    ChangeFrame(2,6) CollectDetail @0x523f8 with the return marker
 *    `strh #9,[g,#0xc]` @0x52410 (CollectDetail's paint words are unresolved
 *    per hub-faithful.md — its paint FAILS CLOSED BY NAME, `PD_SetInfo @0x5397c`).
 *    SFX 0x656 (1622) @0x51fb4/@0x51fb8.
 *  - Cells 16..27 (@0x52208): toggle the selected cell (previous -> action 1/4
 *    back from 3, @0x522b0; tapped -> CM_SetMissionInfo @0x514a8 through the
 *    page-struct list index @0x52314-@0x52348), SFX 0x66a (1642)
 *    @0x52350/@0x52354. Deactivated past-total cells take no tap
 *    (`UI_SetComponentActivated(0)` @0x51754/@0x5176c). With detail up, a
 *    second tap on the selected cell opens CollectDetail (2,6) @0x5239c.
 *  - Sibling nav 4 -> (5,4) ProfileBase @0x51fdc, 5 -> (5,7) Keyword @0x5201c,
 *    6 -> (5,8) ColEnd @0x5202c (tail SFX 0x656 = 1622 @0x51ff0); comp 7 is
 *    the self no-op (@0x51eb4 -> @0x51fcc).
 *  - Back/close 28 (0x1c): ChangeFrame(4,0) TopState @0x51f5c, SFX 0x652
 *    (1618) @0x51f74. Context arms @0x5238c (4,2) / @0x5244c exist for the
 *    in-game caller; the title-side mount takes the (4,0) path the spec names.
 *
 *  The bank (the live 3-byte gd+0x167a record) is CALLER-OWNED — the VM
 *  exposes no banked mission lane (SetMissionSwitch @0x92a48 rides as an
 *  unbanked `missionSwitch` effect, vm-rop4.js @0x92a70 guard `id <= 23`),
 *  and save4.js exports no mission checkpoint lane; the host passes the bank
 *  in (see .analysis/rop4/spec-content/mission-build.md §5 for where the app
 *  gets it). Reads follow the READER (`GetMissionSwitch @0x90f50` ->
 *  `GetBitSwitch @0x8fefc`): the +0x92 count and every cell state derive
 *  from the bank at plan-build time, never from a cache.
 */

import {
  buildRoP4MissionPage,
  hitRoP4Mission,
  roP4MissionTabList,
  roP4MissionAttainment,
  getRoP4MissionSwitch,
  ROP4_CM_TAB_BUTTONS,
  ROP4_MISSION_NAV,
  ROP4_MISSION_PAGE_COMPS,
  ROP4_MISSION_BACK,
  ROP4_MISSION_CELLS_PER_PAGE,
  ROP4_MISSION_CELL_SFX,
  ROP4_MISSION_BANK_BYTES,
} from '../../render/rop4/mission.js';

/** Nav SFX (mission-frame.md §4: nav 0x656=1622 @0x51fee/@0x51ff0, back 0x652=1618 @0x51f74). */
export const ROP4_MISSION_SFX = Object.freeze({
  nav: 1622, tab: 1622, page: 1622, detail: 1622, cell: ROP4_MISSION_CELL_SFX.id, back: 1618,
});

/** CollectDetail (2,6) paint verdict (same fail-closed word as the gallery):
 *  the tap still carries the native STATE transition. */
export const ROP4_MISSION_DETAIL_FAIL_CLOSED = Object.freeze({
  screen: 'CollectDetail',
  changeFrame: Object.freeze([2, 6]),
  paint: 'FAIL CLOSED by name: CollectDetail::PD_SetInfo @0x5397c paint words are not resolved in .analysis/rop4/spec-content/hub-faithful.md (locked-copy branch UNKNOWN) — the port has no detail renderer; the tap still carries the native STATE transition @0x523f8/@0x523a8 with the return marker strh #9,[g,#0xc] @0x52410.',
});

function isSeam(fn, name) {
  if (fn === undefined || fn === null) return null;
  if (typeof fn !== 'function') throw new TypeError(`rop4 mission controller: ${name} must be a function (host seam) or absent`);
  return fn;
}

/**
 * Create the mission machine. `bank` = the live 3-byte gd+0x167a record
 * (READER input, caller-owned); `missions` = catalog rows ({id, group}) for
 * the gd+0x167e id list; `sfx(id)` / `changeFrame(verb, sub)` = host seams
 * (absent seams still return the record, they just do not play/switch).
 */
export function createRoP4MissionController({ bank, missions = null, sfx = null, changeFrame = null, tab = 0 } = {}) {
  if (!Array.isArray(bank) || bank.length !== ROP4_MISSION_BANK_BYTES) {
    throw new RangeError(`rop4 mission controller: need the live ${ROP4_MISSION_BANK_BYTES}-byte gd+0x167a bank (24-bit switch record, @0x90f54/@0x90f58)`);
  }
  for (const b of bank) {
    if (!Number.isInteger(b) || b < 0 || b > 255) throw new RangeError('rop4 mission controller: gd+0x167a bytes must be u8');
  }
  if (!Number.isInteger(tab) || tab < 0 || tab > 3) {
    throw new RangeError(`rop4 mission controller: tab ${String(tab)} outside CM_TabInit modes 0..3`);
  }
  const play = isSeam(sfx, 'sfx');
  const change = isSeam(changeFrame, 'changeFrame');
  const state = { tab, page: 1, detail: false, selected: null };

  const spec = () => ROP4_CM_TAB_BUTTONS.find((t) => t.tab === state.tab);
  const list = () => roP4MissionTabList(missions, state.tab); // gd+0x167e fold
  const pageCount = () => Math.max(1, Math.ceil(list().length / ROP4_MISSION_CELLS_PER_PAGE));

  const driver = {
    /** [frame,#0x92] mirror — RECOMPUTED from the bank every call (@0x51bc0
     *  is the only writer; a bank change is reflected by the next read). */
    attained() {
      return roP4MissionAttainment(bank, list());
    },

    snapshot() {
      return Object.freeze({
        tab: state.tab, tabId: spec().id, page: state.page, pageCount: pageCount(),
        total: list().length, attained: driver.attained(), detail: state.detail, selected: state.selected,
      });
    },

    /** Page plan at the LIVE display size (paint module owns geometry,
     *  reader module owns bank-derived states — nothing cached here). */
    plan(display) {
      return buildRoP4MissionPage({
        w: display?.w, h: display?.h, bank, missions,
        tab: state.tab, page: state.page, detail: state.detail, selected: state.selected,
      });
    },

    /** One tap: resolve the comp under (x,y) at the live halves {w,h}, then dispatch. */
    tap(x, y, display) {
      const hit = hitRoP4Mission(driver.plan(display), x, y);
      if (!hit) return { action: 'none', hit: null };
      if (hit.kind === 'tab') return driver.tapTab(hit.comp);
      if (hit.kind === 'cell') return driver.tapCell(hit.cell);
      if (hit.kind === 'nav') return driver.tapNav(hit.comp);
      if (hit.kind === 'page') return driver.tapPage(hit.comp);
      if (hit.kind === 'detail') return driver.tapDetail();
      return driver.tapBack();
    },

    /** CM_TabInit @0x51d0c: store the tab, re-arm the page, RECOUNT from the
     *  bank, clear detail + selection, SFX 1622 on the shared tail @0x51ff0. */
    tapTab(comp) {
      const spec2 = ROP4_CM_TAB_BUTTONS.find((t) => t.comp === Number(comp));
      if (!spec2) throw new RangeError(`tapTab: comp ${String(comp)} outside CM_TabInit buttons 9/10/11/31`);
      state.tab = spec2.tab;
      state.page = 1; // page struct re-armed by @0xab6d4/@0xab71c/@0xab6f0
      state.detail = false; // @0x52074-@0x52078 clear [frame,#0x98]
      state.selected = null; // @0x52064-@0x52068 clear [frame,#0xb0]
      play?.(spec2.sfx);
      return {
        action: 'mission-tab',
        tab: spec2.tab,
        tabId: spec2.id,
        comp: spec2.comp,
        total: spec2.total,
        attained: driver.attained(), // +0x92 recomputed through CM_GetAttainmentCnt @0x51bc0 — from THIS bank
        page: state.page,
        sfx: spec2.sfx,
        via: `Mission::CM_TabInit @0x51d0c (tab -> [frame,#0xb2] @0x${spec2.tabAddr.toString(16)}; recount @0x51bc0; tail SFX @0x51ff0)`,
      };
    },

    /** Page comps 12/13: clamp/wrap exactly as CM_MovePage's arms do
     *  (@0xab700 guard, @0x520bc wrap, @0x52418 last-page jump). */
    tapPage(comp) {
      const dir = Number(comp) === ROP4_MISSION_PAGE_COMPS.next ? 1
        : Number(comp) === ROP4_MISSION_PAGE_COMPS.prev ? -1 : null;
      if (dir === null) throw new RangeError(`tapPage: comp ${String(comp)} is not a page comp (12/13)`);
      const pages = pageCount();
      const before = state.page;
      let moved;
      if (dir === 1) {
        moved = pages === 1 ? 1 : (state.page < pages ? state.page + 1 : 1); // @0xab700 clamp; @0x520bc last->1
      } else {
        moved = pages === 1 ? 1 : (state.page > 1 ? state.page - 1 : pages); // @0x52168 <=1 -> @0x52418 last
      }
      state.page = moved;
      state.detail = false; // strb #0,[r4,#0x98] @0x52120 / @0x521e0
      play?.(1622); // SFX tail @0x52138/@0x5213c (0x650+6)
      return {
        action: 'page',
        comp: Number(comp),
        direction: dir === 1 ? 'next' : 'prev',
        page: moved,
        pageBefore: before,
        pageCount: pages,
        sfx: 1622,
        via: dir === 1
          ? 'Mission comp 12 @0x5209c: @0xab750 page, @0xab6fc guarded set, CM_MovePage @0x515c0 @0x520ec'
          : 'Mission comp 13 @0x52158: <=1 -> @0x52418 (SetPage last), else step back, CM_MovePage @0x521a0',
      };
    },

    /** Detail toggle comp 15: flips [frame,#0x98]; an already-open flag also
     *  carries the native CollectDetail (2,6) STATE (@0x523f8). SFX 1622. */
    tapDetail() {
      const before = state.detail;
      state.detail = !before; // [frame,#0x98] flip (mission-frame.md §1/§3)
      play?.(1622); // @0x51fb4 add r1,#6 (0x656)
      const record = {
        action: 'mission-detail',
        comp: 15,
        detailBefore: before,
        detail: state.detail,
        sfx: 1622,
        via: 'Mission comp 15 arm @0x51f8c ([frame,#0x98] flag; SFX tail @0x51fb4)',
      };
      if (before) {
        record.collectDetail = Object.freeze({
          changeFrame: [2, 6],
          screen: 'CollectDetail',
          returnMarker: 'strh #9,[g,#0xc] @0x52410',
          via: 'already-open path @0x523f8 ChangeFrame(2,6)',
          paintFailClosed: ROP4_MISSION_DETAIL_FAIL_CLOSED,
        });
        change?.(2, 6);
      }
      return record;
    },

    /** Cell tap 16..27 (@0x52208): toggle the selection + CM_SetMissionInfo
     *  @0x514a8; SFX 1642 (@0x52354). Past-total cells are deactivated
     *  (@0x51754/@0x5176c) and take no tap. Selected+detail -> CollectDetail. */
    tapCell(cell) {
      if (!Number.isInteger(cell) || cell < 0 || cell > 11) {
        throw new RangeError(`tapCell: cell ${String(cell)} outside 0..11 (comps 16..27, mov r5,#0x10 @0x517f8)`);
      }
      const ids = list();
      const listIndex = (state.page - 1) * ROP4_MISSION_CELLS_PER_PAGE + cell;
      if (listIndex >= ids.length) {
        return { action: 'none', comp: 16 + cell, note: 'deactivated past-total cell (@0x51754/@0x5176c UI_SetComponentActivated 0) takes no tap' };
      }
      const id = ids[listIndex];
      play?.(ROP4_MISSION_CELL_SFX.id); // 1642 @0x52350/@0x52354
      const achieved = getRoP4MissionSwitch(bank, id) !== 0;
      if (state.selected === listIndex) {
        if (state.detail) {
          // @0x5239c: second tap on the selected cell with detail up opens CollectDetail
          change?.(2, 6);
          state.selected = null; // the native resets the comp action (@0x522c8 -> 4)
          return {
            action: 'collect-detail',
            cell, comp: 16 + cell, id,
            changeFrame: [2, 6],
            screen: 'CollectDetail',
            sfx: ROP4_MISSION_CELL_SFX.id,
            via: 'Mission cell arm @0x5239c: ChangeFrame(2,6) @0x523a8, SFX tail @0x523c4',
            paintFailClosed: ROP4_MISSION_DETAIL_FAIL_CLOSED,
          };
        }
        state.selected = null; // deselect: action 2/5 -> 4 (@0x5224c-@0x522d0)
        return {
          action: 'mission-cell-unselect',
          cell, comp: 16 + cell, id, achieved,
          sfx: ROP4_MISSION_CELL_SFX.id,
          via: 'Mission cell arm: tapped cell already selected -> UI_SetComponentAction(comp,4) @0x522c8 (deselect)',
        };
      }
      state.selected = listIndex; // @0x52314-@0x52330 SetPage(tapped index) + @0x514a8 CM_SetMissionInfo
      return {
        action: 'mission-cell',
        cell,
        comp: 16 + cell,
        id,
        listIndex,
        achieved,
        selected: listIndex,
        sfx: ROP4_MISSION_CELL_SFX.id,
        via: 'Mission cell tap @0x52208: CM_SetMissionInfo @0x514a8 (title/dsc from the catalog row, gd+0x167e id), SFX 0x66a @0x52354',
      };
    },

    /** Sibling nav comps 4/5/6 (named targets, SFX 1622); comp 7 self no-op. */
    tapNav(comp) {
      const spec2 = ROP4_MISSION_NAV[Number(comp)];
      if (!spec2) throw new RangeError(`tapNav: comp ${String(comp)} outside nav 4..7`);
      if (spec2.noop) return { action: 'noop', comp: Number(comp), via: 'Mission comp 7 = self (table slot @0x51eb4 -> @0x51fcc, no ChangeFrame/SFX arm)' };
      play?.(spec2.sfx); // 0x656 @0x51ff0
      change?.(spec2.to[0], spec2.to[1]);
      return {
        action: 'mission-nav',
        comp: Number(comp),
        verb: spec2.to[0],
        frame: spec2.to[1],
        screen: spec2.screen,
        sfx: spec2.sfx,
        via: `Mission::onReleasedComponent comp ${Number(comp)} -> ChangeFrame(${spec2.to[0]},${spec2.to[1]}) @0x${spec2.addr.toString(16)} (SFX @0x51ff0)`,
      };
    },

    /** Close comp 28 -> ChangeFrame(4,0) TopState @0x51f5c, SFX 1618 @0x51f74. */
    tapBack() {
      play?.(1618);
      change?.(ROP4_MISSION_BACK.verb, ROP4_MISSION_BACK.sub);
      return {
        action: 'back',
        verb: ROP4_MISSION_BACK.verb,
        sub: ROP4_MISSION_BACK.sub,
        screen: 'TopState',
        semantics: 'pop-to-root (title-side context; in-game alt arms @0x5238c (4,2)/@0x5244c named in the paint module)',
        sfx: 1618,
        via: ROP4_MISSION_BACK.via,
      };
    },
  };
  return driver;
}
