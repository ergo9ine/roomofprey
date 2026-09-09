/* SUPERSEDED (kept only for the tests that pin its native arm words): the costume pages are the native frames of the frame host now -
 * src/ui/rop4/frames/costume.js (CostumePageBase / List / Individually) and costume-buy.js (CostumePageBuy), replayed frame by frame
 * against the shipped classes under Unicorn (tests/rop4-parity-notebook-costume*.test.js) and mounted by src/ui/rop4/frontmount.js.
 * Nothing in the page imports this module; do not wire it. */
/** RoP4 (game pack 4) COSTUME touch + state — CostumePageList (2,17).
 *
 *  Pure host-side controller over the costume banks + served catalog (the
 *  reader model lives in render/rop4/costume.js + game/rop4/costume4.js):
 *  no DOM, no VM import, no image handling. Every verb mirrors one native
 *  arm of `CostumePageList::onReleasedComponent @0x5d508` (PC+8 table base
 *  @0x5d530, bound `cmp r3,#0x1f` for comps 3..34, DEFAULT @0x5d5f0); the
 *  host owns mounting, SFX playback through the `sfx` seam, the frame stack
 *  through `changeFrame`, and the mission-6 set through `missionSwitch`.
 *
 *  Tap table (all addresses `libroomofprey4.arm32`, VA == file offset;
 *  every slot 3..34 re-verified by branch-target sweep):
 *  - 3 (04_c_back) -> ChangeFrame(3,16) CostumePageBase @0x5d5b0, SFX 0x652
 *    (1618) @0x5d5d4 (`mov r1,#0x650; add r1,#2`).
 *  - 4/5/6 (menu tabs) -> DEFAULT @0x5d5f0 — INERT (framed but armless).
 *  - 7..11 (set01..05) -> set select @0x5d680 (`sub r1,r1,#7` -> setIdx
 *    0..4 -> slots 1..5), SFX 0x656 (1622) @0x5d7b8/@0x5d7c0. The arm
 *    have-checks (GetHaveCostume, e.g. @0x5d6dc) for DISPLAY; the port
 *    selects unconditionally and SHOWS locked/unlocked from the bank — no
 *    invented gate (the equip path @0x5d898 -> @0x5d190 is unconditional).
 *  - 12 (set06) -> ChangeFrame(2,18) @0x5d7c8 (NOT a select — `mov r1,#0x12;
 *    mov r0,#2; bl ChangeFrame @0x97bc8`), SFX 0x656 @0x5d7e8/@0x5d7ec.
 *    Frame 18 has no port module: the nav record carries the native
 *    transition, paint fails closed BY NAME.
 *  - 13 (default) -> @0x5d810 (zeroes selection cells #0x756..#0x758),
 *    SFX 0x652 @0x5d874/@0x5d878.
 *  - 14..31 (set_on badges) + 33 (hfb) -> DEFAULT @0x5d5f0 — display-only.
 *  - 32 (changed / EQUIP) -> @0x5d898 -> `CPL_ChangeCostume @0x5d190`
 *    (the 4 part writes + mission-6 gate paths), SFX 0x652 @0x5d8b0/
 *    @0x5d8b4. Port: `equipRoP4CostumeSet` writes the 4 bytes at
 *    gd+0x2c+charIdx*4+part through costume4.js; mission 6 is reported
 *    through the `missionSwitch` seam IFF any written part != 0 (the
 *    decoded head-gate predicate @0x5d1a8/@0x5d1b4 — an all-default equip
 *    writes but reports nothing). NO synchronous ChangeFrame: the (2,13)
 *    quicksave setup @0x5d290-@0x5d2a8 stores fields and returns (no bl) —
 *    the port reports it as armed data, never an invented transition.
 *    No selection -> `equip-refused` (fail-closed: the port cannot prove
 *    the ctor @0x5e100 cell values, so it never writes unasked).
 *  - 34 (00_c_close) -> ChangeFrame(4,2) TopState @0x5d628, SFX 0x652
 *    @0x5d660.
 *
 *  The banks (the 35 B gd+0x1802 have record + the 36 B gd+0x2c equip bank)
 *  are CALLER-OWNED. Reads follow the READER: row/badge states + the
 *  equipped markers derive from the banks at plan-build time, never from a
 *  cache. Effect vs. state is decided by the READER: the equip is a WRITE
 *  (route/face readers @0x82b2c/@0x82e6c via GetCostume @0x9110c) and the
 *  mission-6 set is an unbanked `missionSwitch` effect (the op115 /
 *  mission-build precedent).
 */

import {
  buildRoP4CostumePage,
  hitRoP4Costume,
  ROP4_COSTUME_SET_BUTTONS,
  ROP4_COSTUME_SET06,
  ROP4_COSTUME_DEFAULT,
  ROP4_COSTUME_EQUIP,
  ROP4_COSTUME_BACK,
  ROP4_COSTUME_CLOSE,
} from '../../render/rop4/costume.js';
import {
  equipRoP4CostumeSet,
  roP4CostumeSlotParts,
  ROP4_COSTUME_CHAR_COUNT,
  ROP4_COSTUME_HAVE_BYTES,
  ROP4_COSTUME_EQUIP_BYTES,
  ROP4_COSTUME_SLOT_COUNT,
  ROP4_COSTUME_MISSION_ID,
} from '../../game/rop4/costume4.js';

/** SFX ids of the costume tap table (every site re-pinned by sweep). */
export const ROP4_COSTUME_SFX = Object.freeze({
  set: 1622, // 0x656 @0x5d7b8/@0x5d7c0 (select arm @0x5d680 tail)
  set06: 1622, // 0x656 @0x5d7e8/@0x5d7ec (comp-12 arm)
  default: 1618, // 0x652 @0x5d874/@0x5d878 (comp-13 arm)
  equip: ROP4_COSTUME_EQUIP.sfx, // 0x652 @0x5d8b0/@0x5d8b4
  back: ROP4_COSTUME_BACK.sfx, // 0x652 @0x5d5d4
  close: ROP4_COSTUME_CLOSE.sfx, // 0x652 @0x5d660
});

function isSeam(fn, name) {
  if (fn === undefined || fn === null) return null;
  if (typeof fn !== 'function') throw new TypeError(`rop4 costume controller: ${name} must be a function (host seam) or absent`);
  return fn;
}

/**
 * Create the costume machine. `haveBank` = the 35-byte gd+0x1802 have record
 * (READER input, caller-owned); `equipBank` = the 36-byte gd+0x2c equip bank
 * (READER input + equip-write target, caller-owned); `charIndex` = the
 * CharMenu selection; `tables` = served CSV 12 rows; `sfx(id)` /
 * `changeFrame(verb, sub)` / `missionSwitch(id, value)` = host seams
 * (absent seams still return the record, they just do not play/switch/
 * report). `missionSwitch` is the host seam for `SetMissionSwitch(6,1)
 * @0x92a48` (the `missionSwitch` effect shape — unbanked, op115 precedent).
 */
export function createRoP4CostumeController({
  haveBank, equipBank, charIndex, tables,
  sfx = null, changeFrame = null, missionSwitch = null,
} = {}) {
  if (!Array.isArray(haveBank) || haveBank.length !== ROP4_COSTUME_HAVE_BYTES) {
    throw new RangeError(`rop4 costume controller: need the ${ROP4_COSTUME_HAVE_BYTES}-byte gd+0x1802 have record (mov r2,#0x23 @0x8d014/@0x8e77c)`);
  }
  if (!Array.isArray(equipBank) || equipBank.length !== ROP4_COSTUME_EQUIP_BYTES) {
    throw new RangeError(`rop4 costume controller: need the ${ROP4_COSTUME_EQUIP_BYTES}-byte gd+0x2c equip bank (9x4 u8 @0x91020)`);
  }
  if (!Number.isInteger(charIndex) || charIndex < 0 || charIndex >= ROP4_COSTUME_CHAR_COUNT) {
    throw new RangeError(`rop4 costume controller: charIndex ${String(charIndex)} outside 0..${ROP4_COSTUME_CHAR_COUNT - 1} (CM_GetCharIndex @0x4fb40)`);
  }
  const play = isSeam(sfx, 'sfx');
  const change = isSeam(changeFrame, 'changeFrame');
  const mission = isSeam(missionSwitch, 'missionSwitch');
  const state = { selected: null };

  const driver = {
    snapshot() {
      return Object.freeze({
        charIndex,
        selected: state.selected,
        equipped: Object.freeze([0, 1, 2, 3].map((p) => equipBank[charIndex * 4 + p])),
      });
    },

    /** Page plan at the LIVE display size (paint module owns geometry,
     *  reader modules own bank-derived states — nothing cached here). */
    plan(display) {
      return buildRoP4CostumePage({
        w: display?.w, h: display?.h, charIndex, haveBank, equipBank, tables, selected: state.selected,
      });
    },

    /** One tap: resolve the comp under (x,y) at the live halves, then dispatch. */
    tap(x, y, display) {
      const hit = hitRoP4Costume(driver.plan(display), x, y);
      if (!hit) return { action: 'none', hit: null };
      if (hit.kind === 'set') return driver.tapSet(hit.comp);
      if (hit.kind === 'set06') return driver.tapSet06();
      if (hit.kind === 'default') return driver.tapDefault();
      if (hit.kind === 'equip') return driver.tapEquip();
      if (hit.kind === 'back') return driver.tapBack();
      if (hit.kind === 'close') return driver.tapClose();
      return { action: 'noop', comp: hit.comp, sfx: null, via: `CostumePageList slot @0x${(0x5d530 + (hit.comp - 3) * 4).toString(16)} -> DEFAULT @0x5d5f0 (in-window but armless: menu tabs 4/5/6, badges 14..31, hfb 33)` };
    },

    /** Set tap 7..11 (@0x5d680): SELECT setIdx -> slot (SFX 0x656). No
     *  have-gate (the native select + equip paths are unconditional; the
     *  rows SHOW locked/unlocked from the bank instead). */
    tapSet(comp) {
      const t = ROP4_COSTUME_SET_BUTTONS.find((x) => x.comp === Number(comp));
      if (!t) throw new RangeError(`tapSet: comp ${String(comp)} outside set buttons 7..11 (@0x5d680; comp 12 is the (2,18) nav, not a select)`);
      state.selected = t.slot;
      play?.(t.sfx);
      return {
        action: 'costume-set',
        comp: t.comp, setIdx: t.setIdx, slot: t.slot,
        selected: t.slot,
        sfx: t.sfx,
        via: `CostumePageList comp ${t.comp} @0x5d680 (sub r1,r1,#7 -> setIdx ${t.setIdx}; SFX 0x656 @0x5d7b8/@0x5d7c0)`,
      };
    },

    /** comp 12 (set06): ChangeFrame(2,18) @0x5d7c8, SFX 0x656. Frame 18 has
     *  no port module — the record carries the native transition, paint
     *  fails closed BY NAME (no invented screen). */
    tapSet06() {
      play?.(ROP4_COSTUME_SET06.sfx);
      change?.(ROP4_COSTUME_SET06.verb, ROP4_COSTUME_SET06.sub);
      return {
        action: 'costume-set06',
        comp: ROP4_COSTUME_SET06.comp,
        verb: ROP4_COSTUME_SET06.verb,
        frame: ROP4_COSTUME_SET06.sub,
        changeFrame: [ROP4_COSTUME_SET06.verb, ROP4_COSTUME_SET06.sub],
        screen: 'frame-18',
        landing: ROP4_COSTUME_SET06.landing,
        absentInPort: ROP4_COSTUME_SET06.absentInPort,
        sfx: ROP4_COSTUME_SET06.sfx,
        via: ROP4_COSTUME_SET06.via,
      };
    },

    /** comp 13 (default): select slot 0 (SFX 0x652). The cells zero out
     *  (@0x5d814-@0x5d81c), so equipping it writes [0,0,0,0] — the
     *  all-default path that skips mission 6. */
    tapDefault() {
      state.selected = ROP4_COSTUME_DEFAULT.slot;
      play?.(ROP4_COSTUME_DEFAULT.sfx);
      return {
        action: 'costume-default',
        comp: ROP4_COSTUME_DEFAULT.comp, slot: 0,
        selected: 0,
        sfx: ROP4_COSTUME_DEFAULT.sfx,
        via: `CostumePageList comp 13 @0x5d810 (${ROP4_COSTUME_DEFAULT.via}; SFX 0x652 @0x5d874/@0x5d878)`,
      };
    },

    /** comp 32 (changed / EQUIP): the write extent through costume4.js —
     *  4 bytes at gd+0x2c+charIdx*4+part, SFX 0x652. Mission 6 is reported
     *  through the `missionSwitch` seam IFF any written part != 0 (the
     *  decoded @0x5d1a8/@0x5d1b4 predicate). No selection -> refused
     *  (fail-closed: never writes unasked). No ChangeFrame (the (2,13)
     *  quicksave setup @0x5d290-@0x5d2a8 stores fields and returns). */
    tapEquip() {
      if (state.selected === null) {
        return {
          action: 'equip-refused', comp: ROP4_COSTUME_EQUIP.comp, sfx: null,
          note: 'no selection — the port cannot prove the ctor @0x5e100 cell values, so it never writes unasked (fail-closed; the native cells are always defined)',
        };
      }
      const parts = roP4CostumeSlotParts(state.selected);
      const before = [0, 1, 2, 3].map((p) => equipBank[charIndex * 4 + p]);
      const { mission6 } = equipRoP4CostumeSet(equipBank, charIndex, parts);
      play?.(ROP4_COSTUME_EQUIP.sfx);
      if (mission6) mission?.(ROP4_COSTUME_MISSION_ID, 1); // SetMissionSwitch(6,1) @0x92a48
      return {
        action: 'equip',
        comp: ROP4_COSTUME_EQUIP.comp,
        slot: state.selected,
        charIndex,
        parts: Object.freeze([...parts]),
        bankOffset: charIndex * 4, // gd+0x2c + charIdx*4 + part (@0x91020)
        before: Object.freeze([...before]),
        after: Object.freeze([0, 1, 2, 3].map((p) => equipBank[charIndex * 4 + p])),
        mission6,
        missionEffect: mission6
          ? Object.freeze({ type: 'missionSwitch', id: ROP4_COSTUME_MISSION_ID, value: 1, via: 'CPL_ChangeCostume' })
          : null,
        quicksaveArmed: Object.freeze({ changeFrame: [2, 13], via: 'field setup @0x5d290-@0x5d2a8 (mov r0,#2; mov r1,#0xd @0x5d2a0; stores + return — NO synchronous ChangeFrame)' }),
        sfx: ROP4_COSTUME_EQUIP.sfx,
        via: `CostumePageList comp 32 @0x5d898 -> CPL_ChangeCostume @0x5d190 (SetUserCostume x4 @0x5d1e8-@0x5d28c; mission-6 ${mission6 ? 'SET (non-default parts)' : 'SKIPPED (all-default main path @0x5d260-@0x5d2a8)'}; SFX 0x652 @0x5d8b0/@0x5d8b4)`,
      };
    },

    /** Back comp 3 -> ChangeFrame(3,16) CostumePageBase @0x5d5b0, SFX 0x652. */
    tapBack() {
      play?.(ROP4_COSTUME_BACK.sfx);
      change?.(ROP4_COSTUME_BACK.verb, ROP4_COSTUME_BACK.sub);
      return {
        action: 'back',
        verb: ROP4_COSTUME_BACK.verb,
        sub: ROP4_COSTUME_BACK.sub,
        screen: ROP4_COSTUME_BACK.screen,
        sfx: ROP4_COSTUME_BACK.sfx,
        via: ROP4_COSTUME_BACK.via,
      };
    },

    /** Close comp 34 -> ChangeFrame(4,2) TopState @0x5d628, SFX 0x652. */
    tapClose() {
      play?.(ROP4_COSTUME_CLOSE.sfx);
      change?.(ROP4_COSTUME_CLOSE.verb, ROP4_COSTUME_CLOSE.sub);
      return {
        action: 'close',
        verb: ROP4_COSTUME_CLOSE.verb,
        sub: ROP4_COSTUME_CLOSE.sub,
        screen: ROP4_COSTUME_CLOSE.screen,
        sfx: ROP4_COSTUME_CLOSE.sfx,
        via: ROP4_COSTUME_CLOSE.via,
      };
    },
  };
  return driver;
}
