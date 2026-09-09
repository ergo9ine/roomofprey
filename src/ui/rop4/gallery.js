/** RoP4 (game pack 4) COLLEC GALLERY touch + state — the ColEnd frame (5,8).
 *
 *  Pure host-side controller over the committed model (collection.js) and
 *  paint plan (render/gallery.js): no DOM, no VM import, no image handling.
 *  Every verb mirrors one native touch arm; the host owns mounting, SFX
 *  playback and the frame stack.
 *
 *  Native contract (`ColEnd::onReleasedComponent` family):
 *  - Tab buttons comps 9..12 -> `CE_TabInit @0xd4228` (`sub r1,#9 @0xd4228`,
 *    `cmp #3 @0xd4234`, PC+8 table @0xd4240): 9 -> tab 3 all (title string
 *    198), 10 -> tab 0 deaths32 (199), 11 -> tab 1 clears4 (200), 12 -> tab 2
 *    special4 (201); the 198..201 values are `getString @0x77748` STRING ids,
 *    not SFX. Every tab release plays SFX 1622 (0x656) at
 *    `ColEnd::onReleasedComponent @0xd44ec`. Re-filter restarts the page (the
 *    native reload runs `CE_GetAttainmentCnt @0xd31bc` + `CE_PageComponentSet
 *    @0xd2eb0`, @0xd4284).
 *  - Cell tap (comps 0x11..0x1c): the value-1 gate `@0xd48f4` writes
 *    `SetSwitchEnd(id,2) @0x92f7c` at `@0xd4c8c` (seen-transition, through
 *    the model), then the tap `ChangeFrame(2,6)` -> CollectDetail (`@0xd4904`,
 *    `mov r1,#6 @0xd4900`) — the tap returns the LIVE detail route
 *    (`detail`: ending id + the caller tab's active list + the live bank for
 *    `createRoP4CollectDetailController`); paint lives in
 *    render/rop4/collectdetail.js, touch in ui/rop4/collectdetail.js.
 *  - Sibling nav comps 4 -> ProfileBase (5,4) @0xd4588, 5 -> Keyword (5,7)
 *    @0xd4598, 7 -> Mission (5,9) @0xd45a8; comp 6 is the self no-op.
 *  - Page comps 0xd next / 0xe prev over the filtered-unlocked list.
 *  - Back comp 0x1d -> `ChangeFrame(4,0)` TopState @0xd4544/@0xd4548 — the
 *    gallery pops to the title root, exactly like the native shell.
 *
 *  The bank (`endingBank`, the live 11-byte gd+0x100 record) is caller-owned;
 *  writes go through collection.js `setRoP4EndSwitch` (Set2BitSwitch @0x8fe70
 *  arithmetic, id guard @0x92f84). Reads follow the READER (`GetSwitchEnd`
 *  via `getRoP4EndSwitch`) — nothing else decides membership or cell art.
 */

import {
  buildRoP4GalleryPage,
  hitRoP4Gallery,
  ROP4_CE_TAB_BUTTONS,
  ROP4_GALLERY_NAV,
  ROP4_GALLERY_PAGE_COMPS,
} from '../../render/rop4/gallery.js';
import { getRoP4EndSwitch, setRoP4EndSwitch } from '../../render/rop4/collection.js';

export function createRoP4GalleryController({ model, endingBank, tab = 3 } = {}) {
  if (!model || model.kind !== 'rop4-collection') {
    throw new Error('rop4 gallery controller: model must be a buildRoP4CollectionModel result');
  }
  if (!Array.isArray(endingBank)) {
    throw new Error('rop4 gallery controller: endingBank (live 11-byte gd+0x100 record) required');
  }
  if (!Number.isInteger(tab) || tab < 0 || tab > 3) {
    throw new RangeError(`rop4 gallery controller: tab ${String(tab)} outside CE_TabInit modes 0..3`);
  }
  const state = { tab, page: 0 };

  function tabList() {
    const members = model.tabs[state.tab].members;
    const list = [];
    for (const id of members) {
      if (getRoP4EndSwitch(endingBank, id) !== 0) list.push(id); // membership iff != 0 (@0xd3244)
    }
    return list;
  }

  function pageCount() {
    return Math.max(1, Math.ceil(tabList().length / 12));
  }

  const driver = {
    snapshot() {
      return Object.freeze({ tab: state.tab, page: state.page, pageCount: pageCount() });
    },

    /** Page plan at the LIVE display size (paint module owns geometry). */
    plan(display) {
      return buildRoP4GalleryPage({ model, endingBank, tab: state.tab, page: state.page, display });
    },

    /** One tap: resolve the comp under (x,y) at the live size, then dispatch. */
    tap(x, y, display) {
      const hit = hitRoP4Gallery(driver.plan(display), x, y);
      if (!hit) return { action: 'none', hit: null };
      if (hit.kind === 'tab') return driver.tapTab(hit.button);
      if (hit.kind === 'cell') return driver.tapCell(hit.cell);
      if (hit.kind === 'nav') return driver.tapNav(hit.comp);
      if (hit.kind === 'page') return driver.tapPage(hit.comp);
      return driver.tapBack();
    },

    /** CE_TabInit @0xd4228: button 9..12 -> tab modes 3/0/1/2; title strings
     *  198..201 and tab-release SFX 1622 at `@0xd44ec` (@0xd4504 PlaySound). */
    tapTab(button) {
      const spec = ROP4_CE_TAB_BUTTONS.find((t) => t.button === Number(button));
      if (!spec) throw new RangeError(`tapTab: button ${String(button)} outside CE_TabInit 9..12`);
      state.tab = spec.tab;
      state.page = 0; // re-filter restarts the page (CE_TabInit reload @0xd4284)
      return {
        action: 'gallery-tab',
        tab: spec.tab,
        tabId: spec.id,
        button: spec.button,
        sfx: spec.sfx,
        stringId: spec.stringId,
        filter: spec.filter,
        via: `ColEnd::CE_TabInit @0xd4228 (body @0x${spec.body.toString(16)}, title string @0x${spec.sfxAddr.toString(16)}) + ColEnd::onReleasedComponent @0xd44ec (SFX 1622)`,
      };
    },

    /** Cell tap: seen-write iff value == 1 (@0xd48f4 -> @0xd4c8c), then the
     *  CollectDetail (2,6) open (@0xd4904) — the tap returns the LIVE detail
     *  route (ending id + caller tab's active list + live bank) for
     *  `createRoP4CollectDetailController` (ui/rop4/collectdetail.js); paint
     *  is render/rop4/collectdetail.js. */
    tapCell(cell) {
      if (!Number.isInteger(cell) || cell < 0 || cell > 11) {
        throw new RangeError(`tapCell: cell ${String(cell)} outside 0..11 (comps 0x11..0x1c)`);
      }
      const listIndex = state.page * 12 + cell;
      const list = tabList();
      const id = listIndex < list.length ? list[listIndex] : null;
      if (id === null) {
        return { action: 'none', comp: 0x11 + cell, note: 'hidden cell sprite arm (@0xd2e64) — locked/absent cells take no tap' };
      }
      const value = getRoP4EndSwitch(endingBank, id);
      const markedSeen = value === 1; // tap gate @0xd48f4: only 1 -> 2
      if (markedSeen) setRoP4EndSwitch(endingBank, id, 2); // @0xd4c8c (SetSwitchEnd @0x92f7c)
      const members = model.tabs[state.tab].members; // the ACTIVE tab list (prev/next clamp to it)
      return {
        action: 'collect-detail',
        changeFrame: [2, 6],
        screen: 'CollectDetail',
        id,
        valueBefore: value,
        valueAfter: getRoP4EndSwitch(endingBank, id),
        markedSeen,
        sfx: null, // no CE tab SFX on the detail arm; the @0x54120 detail table adds no SFX either
        via: 'ColEnd cell tap: gate @0xd48f4 (==1), seen write @0xd4c8c, ChangeFrame(2,6) @0xd4904',
        detail: {
          changeFrame: [2, 6],
          screen: 'CollectDetail',
          caller: 8,
          endingId: id,
          list: members,
          listIndex: members.indexOf(id),
          tab: state.tab,
          page: state.page,
          bank: endingBank, // the LIVE gd+0x100 record (shared ref — the detail reads + seen-writes it)
          via: 'CollectDetail::Init arm 3 [ColEnd+0x86] via CE_GetAttainment @0xd2bb4 -> [this+0xe2] @0x54b10, PD_SetInfo @0x53558 (paint render/rop4/collectdetail.js, touch ui/rop4/collectdetail.js)',
        },
      };
    },

    /** Sibling nav comps 4/5/7 (named targets); comp 6 self no-op. */
    tapNav(comp) {
      const spec = ROP4_GALLERY_NAV[Number(comp)];
      if (!spec) throw new RangeError(`tapNav: comp ${String(comp)} outside nav 4..7`);
      if (spec.noop) return { action: 'noop', comp: Number(comp), via: 'ColEnd comp 6 = self (no ChangeFrame arm)' };
      return {
        action: 'gallery-nav',
        comp: Number(comp),
        verb: spec.to[0],
        frame: spec.to[1],
        screen: spec.screen,
        via: `ColEnd::onReleasedComponent comp ${Number(comp)} -> ChangeFrame(${spec.to[0]},${spec.to[1]}) @0x${spec.addr.toString(16)}`,
      };
    },

    /** Page comps 0xd/0xe: no wrap, no clamp — fail closed out of range. */
    tapPage(comp) {
      const dir = Number(comp) === ROP4_GALLERY_PAGE_COMPS.next ? 1
        : Number(comp) === ROP4_GALLERY_PAGE_COMPS.prev ? -1 : null;
      if (dir === null) throw new RangeError(`tapPage: comp ${String(comp)} is not a page comp (0xd/0xe)`);
      const next = state.page + dir;
      if (next < 0 || next >= pageCount()) {
        return { action: 'page-refused', comp: Number(comp), page: state.page, pageCount: pageCount(), via: 'host page bound (no wrap; native page lives in [this,#0x7c] via @0xab750)' };
      }
      state.page = next;
      return { action: 'page', comp: Number(comp), page: next, pageCount: pageCount() };
    },

    /** Back comp 0x1d -> verb 4 TopState(4,0) @0xd4544/@0xd4548 (to the title). */
    tapBack() {
      return {
        action: 'back',
        verb: 4,
        sub: 0,
        semantics: 'pop-to-root',
        via: 'ColEnd back comp 0x1d: ChangeFrame(4,0) TopState @0xd4548 (mov r0,#4 @0xd4544)',
      };
    },
  };
  return driver;
}
