/** RoP4 (game pack 4) PROFILE touch + state — ProfileBase (2,5)/(5,4).
 *
 *  Pure host-side controller over the persisted profileBytes4 lane + served
 *  catalogs (the reader model lives in render/rop4/profile.js): no DOM, no
 *  VM import, no image handling. Every verb mirrors one native arm of
 *  `ProfileBase::onReleasedComponent @0xc3b98` (PC+8 table base @0xc3bc8,
 *  bound `cmp r3,#0x12` for comps 5..23, DEFAULT @0xc3c18); the host owns
 *  mounting through the `changeFrame` seam. There is NO `sfx` seam: the
 *  whole-ProfileBase-extent sweep (0xc3800..0xc4a00, any-Rd 0x650/0x660
 *  bases) finds ZERO SFX immediates — unlike Keyword (@0xa5c4c), Mission
 *  (@0x51ff0) and CostumePageList (@0x5d5d4 et al.), this frame plays NO
 *  SFX, so every record carries `sfx: null` with the sweep as its `via`.
 *
 *  Tap table (all addresses `libroomofprey4.arm32`, VA == file offset):
 *  - 5 -> ChangeFrame(5,7) Keyword @0xc3c24; 6 -> ChangeFrame(5,8) ColEnd
 *    @0xc3c40; 7 -> ChangeFrame(5,9) Mission @0xc3c50 (all SFX-free).
 *  - 8/9/10 (art anchors + list panel) -> DEFAULT @0xc3c18 (resets
 *    [this,#0x7c] = -1) — framed but armless, reported as `noop`.
 *  - 11..20 -> item select (`sub r3,comp,#11`, `Menu::SetCurSel @0xc3c60`).
 *    First tap SELECTS (no bank write — there is no profile writer in the
 *    touch table; op117 owns the bank); there is NO second-tap-opens arm
 *    (unlike Keyword) — the (2,6) push lives ONLY in comp 21, so a second
 *    tap on the selected item re-reports the selection, never a push.
 *  - 21 (04_c_more02) -> @0xc3de0: checks `GetSwitchProfile(selected
 *    profileId) @0x908d0 @0xc3e08`; iff unlocked -> ChangeFrame(2,6)
 *    CollectDetail @0xc3e1c. Locked (or no selection) -> the arm does not
 *    push; the port reports `detail-refused` (fail-closed, no invented
 *    transition). The (2,6) paint REUSES the keyword job's
 *    `buildRoP4KeywordDetail` (profile rows are shape-compatible: the
 *    builder reads id/roomIdx/subject/dsc; profiles carry no imgIdx so
 *    comp 13 deactivates, the 0xff-arm @0x53fb0 equivalent). DISCLOSED:
 *    the reused plan's `caller: 7` / back `(3,7)` wording is the KEYWORD
 *    frame's (CollectDetail's own return-marker protocol is the
 *    collectdetail job's); the tap record carries the native (2,6)
 *    transition, the plan carries the reused paint.
 *  - 22 -> back ChangeFrame(3,4) CharMenu hub @0xc3e30; 23 -> close
 *    ChangeFrame(4,2) TopState @0x4a2d0-family @0xc3e54.
 *
 *  Detail-internal taps (prev/next/zoom/back/close inside (2,6)) are OUT OF
 *  SCOPE here (the collectdetail job owns CollectDetail interactions) and
 *  are NOT duplicated from the keyword controller: this controller opens
 *  the detail and serves its plan; the host frame stack owns the pop.
 *
 *  The bank (the live `profileBytes4` lane — proved to be the 2-bit
 *  MSB-first gd+0x2ce record, same worker @0x8fe70 as keyword gd+0x10b;
 *  save4.js ROP4_SAVED_LANES carries it) is CALLER-OWNED. Reads follow the
 *  READER: item states + the enabled count derive from the bank at
 *  plan-build time, never from a cache.
 */

import {
  buildRoP4ProfilePage,
  hitRoP4Profile,
  getRoP4ProfileSwitch,
  getRoP4CountEnableProfile,
  ROP4_PROFILE_NAV,
  ROP4_PROFILE_DETAIL,
  ROP4_PROFILE_BACK,
  ROP4_PROFILE_CLOSE,
  ROP4_PROFILE_ITEMS_PER_CHAR,
  ROP4_PROFILE_CHAR_COUNT,
} from '../../render/rop4/profile.js';
import { buildRoP4KeywordDetail } from '../../render/rop4/keyword.js';

/** Profile SFX table: the frame plays NOTHING (extent sweep, see header). */
export const ROP4_PROFILE_SFX = Object.freeze({
  nav: null, item: null, detail: null, back: null, close: null,
  via: 'whole-ProfileBase-extent sweep 0xc3800..0xc4a00: no 0x650/0x660-base SFX immediate (any Rd) — cf. Keyword SFX @0xa5c4c / Mission @0x51ff0 / CostumePageList @0x5d5d4',
});

function isSeam(fn, name) {
  if (fn === undefined || fn === null) return null;
  if (typeof fn !== 'function') throw new TypeError(`rop4 profile controller: ${name} must be a function (host seam) or absent`);
  return fn;
}

/**
 * Create the profile machine. `bank` = the live profileBytes4 lane (READER
 * input, caller-owned); `charIndex` = the CharMenu selection (CM_GetCharIndex
 * @0x4fb40 counterpart); `tables` = served CSV 4/9 rows; `changeFrame(verb,
 * sub)` = host seam (absent seam still returns the record, just does not
 * switch). No `sfx` seam exists — the frame is silent (see header).
 */
export function createRoP4ProfileController({ bank, charIndex, tables, changeFrame = null } = {}) {
  if (!Array.isArray(bank)) {
    throw new RangeError('rop4 profile controller: need the live profileBytes4 lane (<= 23 B, gd+0x2ce record span; [] is the fresh-run zero state)');
  }
  if (!Number.isInteger(charIndex) || charIndex < 0 || charIndex >= ROP4_PROFILE_CHAR_COUNT) {
    throw new RangeError(`rop4 profile controller: charIndex ${String(charIndex)} outside 0..${ROP4_PROFILE_CHAR_COUNT - 1} (CM_GetCharIndex @0x4fb40)`);
  }
  const change = isSeam(changeFrame, 'changeFrame');
  const state = { selected: null };

  const profileIdOf = (item) => charIndex * ROP4_PROFILE_ITEMS_PER_CHAR + item;
  const fieldOf = (id) => getRoP4ProfileSwitch(bank, id);

  const driver = {
    /** [this,#0x7d] mirror — RECOMPUTED from the bank every call (@0x908f0
     *  is a reader, not a cache; a bank change is reflected by the next
     *  read). Also the CharMenu gate value (bl @0x50904). */
    enabled() {
      return getRoP4CountEnableProfile(bank, charIndex);
    },

    snapshot() {
      const en = driver.enabled();
      return Object.freeze({
        charIndex, selected: state.selected,
        enabledCount: en.count, enabledIds: en.ids,
        selectable: state.selected !== null,
      });
    },

    /** Page plan at the LIVE display size (paint module owns geometry,
     *  reader module owns bank-derived states — nothing cached here). */
    plan(display) {
      return buildRoP4ProfilePage({
        w: display?.w, h: display?.h, charIndex, bank, tables, selected: state.selected,
      });
    },

    /** Detail plan for the SELECTED item's CollectDetail (2,6) page —
     *  REUSES the keyword job's detail builder (no duplicate). Throws
     *  unless an unlocked item is selected (the @0xc3e08 gate). */
    detailPlan(display) {
      if (state.selected === null) throw new Error('rop4 profile controller: detail needs a selected item (tap an item cell 11..20 first)');
      const profileId = profileIdOf(state.selected);
      const field = fieldOf(profileId);
      if (field === 0) throw new Error(`rop4 profile controller: profile ${profileId} is locked (GetSwitchProfile @0xc3e08 == 0 — the arm does not push)`);
      const row = tables.profiles[profileId] ?? null;
      if (!row) throw new Error(`rop4 profile controller: CSV 4 row ${profileId} past the served 80-row table — fails closed by name, no invented detail`);
      return buildRoP4KeywordDetail({
        w: display?.w, h: display?.h,
        row: { ...row, imgIdx: null }, // profiles carry no imgIdx: comp 13 deactivates (the 0xff arm @0x53fb0)
        rooms: tables.rooms, chars: null,
        listIndex: state.selected, total: ROP4_PROFILE_ITEMS_PER_CHAR,
        zoomed: false, field,
      });
    },

    /** One tap: resolve the comp under (x,y) at the live halves, then dispatch. */
    tap(x, y, display) {
      const hit = hitRoP4Profile(driver.plan(display), x, y);
      if (!hit) return { action: 'none', hit: null };
      if (hit.kind === 'item') return driver.tapItem(hit.item);
      if (hit.kind === 'nav') return driver.tapNav(hit.comp);
      if (hit.kind === 'detail') return driver.tapMore();
      if (hit.kind === 'back') return driver.tapBack();
      if (hit.kind === 'close') return driver.tapClose();
      return { action: 'noop', comp: hit.comp, sfx: null, via: `ProfileBase slot @0x${(0xc3bc8 + (hit.comp - 5) * 4).toString(16)} -> DEFAULT @0xc3c18 (resets [this,#0x7c] = -1; framed but armless)` };
    },

    /** Item tap 11..20 (@0xc3c60): SELECT (Menu::SetCurSel — no bank write,
     *  no SFX). A second tap on the selected item re-reports the selection:
     *  the native table has NO second-tap-opens arm (the (2,6) push lives
     *  only in comp 21 @0xc3de0), so none is invented. */
    tapItem(item) {
      if (!Number.isInteger(item) || item < 0 || item >= ROP4_PROFILE_ITEMS_PER_CHAR) {
        throw new RangeError(`tapItem: item ${String(item)} outside 0..${ROP4_PROFILE_ITEMS_PER_CHAR - 1} (comps 11..20)`);
      }
      state.selected = item;
      const profileId = profileIdOf(item);
      const field = fieldOf(profileId);
      return {
        action: 'profile-item',
        comp: 11 + item, item, profileId, field,
        unlocked: field !== 0,
        selected: item,
        sfx: null,
        markedWrite: false, // selection NEVER writes the bank (no writer in the touch table)
        via: `ProfileBase item arm @0xc3c60 (sub r3,comp,#11; Menu::SetCurSel) — selection only, SFX-free per the extent sweep`,
      };
    },

    /** comp 21 (04_c_more02): the @0xc3e08 gate — unlocked selection opens
     *  CollectDetail (2,6) (paint via the reused keyword detail builder);
     *  locked/no selection is refused (the arm does not push). No SFX. */
    tapMore() {
      if (state.selected === null) {
        return {
          action: 'detail-refused', comp: ROP4_PROFILE_DETAIL.comp, sfx: null,
          note: 'no selection — the @0xc3de0 arm has no profile id to gate on (no push)',
        };
      }
      const profileId = profileIdOf(state.selected);
      const field = fieldOf(profileId);
      if (field === 0) {
        return {
          action: 'detail-refused', comp: ROP4_PROFILE_DETAIL.comp,
          item: state.selected, profileId, field, sfx: null,
          via: 'ProfileBase comp 21 @0xc3de0: GetSwitchProfile @0x908d0 @0xc3e08 == 0 — the arm does not push (SFX-free)',
        };
      }
      change?.(ROP4_PROFILE_DETAIL.verb, ROP4_PROFILE_DETAIL.sub);
      return {
        action: 'collect-detail', comp: ROP4_PROFILE_DETAIL.comp,
        item: state.selected, profileId, field,
        changeFrame: [ROP4_PROFILE_DETAIL.verb, ROP4_PROFILE_DETAIL.sub],
        screen: ROP4_PROFILE_DETAIL.screen,
        sfx: null,
        detailVia: 'buildRoP4KeywordDetail (REUSED from render/rop4/keyword.js — caller-7/back-(3,7) wording is the keyword frame\'s, disclosed)',
        via: `ProfileBase comp 21 @0xc3de0: GetSwitchProfile(${profileId}) @0xc3e08 = ${field} != 0 -> ChangeFrame(2,6) @0xc3e1c (SFX-free)`,
      };
    },

    /** Sibling nav comps 5/6/7 (named targets, SFX-free). */
    tapNav(comp) {
      const t = ROP4_PROFILE_NAV[Number(comp)];
      if (!t) throw new RangeError(`tapNav: comp ${String(comp)} outside nav 5..7`);
      change?.(t.to[0], t.to[1]);
      return {
        action: 'profile-nav',
        comp: Number(comp),
        verb: t.to[0],
        frame: t.to[1],
        screen: t.screen,
        sfx: null,
        via: `ProfileBase::onReleasedComponent comp ${Number(comp)} -> ChangeFrame(${t.to[0]},${t.to[1]}) @0x${t.addr.toString(16)} (SFX-free per the extent sweep)`,
      };
    },

    /** Back comp 22 -> ChangeFrame(3,4) CharMenu hub @0xc3e30 (SFX-free). */
    tapBack() {
      change?.(ROP4_PROFILE_BACK.verb, ROP4_PROFILE_BACK.sub);
      return {
        action: 'back',
        verb: ROP4_PROFILE_BACK.verb,
        sub: ROP4_PROFILE_BACK.sub,
        screen: ROP4_PROFILE_BACK.screen,
        sfx: null,
        via: ROP4_PROFILE_BACK.via,
      };
    },

    /** Close comp 23 -> ChangeFrame(4,2) TopState @0xc3e54 (SFX-free). */
    tapClose() {
      change?.(ROP4_PROFILE_CLOSE.verb, ROP4_PROFILE_CLOSE.sub);
      return {
        action: 'close',
        verb: ROP4_PROFILE_CLOSE.verb,
        sub: ROP4_PROFILE_CLOSE.sub,
        screen: ROP4_PROFILE_CLOSE.screen,
        sfx: null,
        via: ROP4_PROFILE_CLOSE.via,
      };
    },
  };
  return driver;
}
