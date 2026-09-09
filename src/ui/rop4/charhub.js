/** GAME-PACK 4 (RoP4) CharMenu collection hub (2,4) — shell state + touch.
 *
 *  Companion of `src/render/rop4/charhub.js` (paint plan); this module owns
 *  the hub STATE (page via arrows comps 10/11, selected character) and the
 *  touch resolution of `CharMenu::onReleasedComponent @0x507cc`:
 *  `sub r3,r1,#5 @0x507ec`, `cmp r3,#0x12 @0x507f0`,
 *  `addls pc,pc,r3,lsl#2 @0x507f4` — PC+8 table base 0x507fc, +4 fall-through
 *  slot @0x507f8 is the DEFAULT -> @0x50854 (a plain `ldmfd` return, verified
 *  word e8bd81f0). Slot words re-derived by tests/rop4-charhub-touch.test.js:
 *
 *  | comp | arm | effect |
 *  |---|---|---|
 *  | 5  | @0x508a0 mov r0,#5 / @0x508a4 mov r1,#7 | ChangeFrame(5,7) Keyword (tail @0x508a8) |
 *  | 6  | @0x508d0 arm / mov r1,#8 @0x508d4 | ChangeFrame(5,8) ColEnd gallery |
 *  | 7  | @0x508dc arm / mov r1,#9 @0x508e0 | ChangeFrame(5,9) Mission |
 *  | 8  | @0x50848 arm | ClosePage -> ChangeFrame(2,17) CostumePage @0x4fd64/@0x4fd68 |
 *  | 9,12 | @0x508e8 arm (shared) | bl @0x50904 GetCountEnableProfile @0x908f0: nonzero -> ChangeFrame(2,5) ProfileBase @0x4fd0c/@0x4fd10; ZERO -> CM_PopupState(1) locked popup @0x4fd80 — the READER decides effect-vs-state |
 *  | 10 | @0x5094c arm | `04_c_prop_net`: bl @0xab980(8) @0x50954 + @0x50200 + UI_ChangeCharacter @0x5075c — next |
 *  | 11 | @0x509a8 arm | `04_c_prop_pr`: bl @0xab980(4) @0x509b0 — prev |
 *  | 0xd..0x16 | slots @0x5081c..@0x50840 | -> @0x50854 DEFAULT no-op return (prolist cells are FRAMELESS blob rows — never hittable, and their arms are inert) |
 *  | 0x17 | @0x50858 arm | bl @0x4fbd8: `cmp r1,#0 @0x4fd28` — eq ChangeFrame(3,0) @0x4fd30, ne ChangeFrame(3,2) @0x4fd3c/@0x4fd40; both tails b ChangeFrame @0x97bc8 — verb 3 POP to the title |
 *  | out of 5..23 | @0x507f8 (+4 slot = DEFAULT) | @0x50854 no-op return |
 *
 *  Every sibling/nav target the port lacks lands on a NAMED fail-closed
 *  landing (same shape as `.analysis/rop4/spec-content/title-menu-fix.md`
 *  row placeholders) — never an invented screen. SFX constants 0x652/0x656
 *  (record 1618/1622 = df<1582+36/40>_0) are pinned without claiming which
 *  arm fires them.
 *
 *  Pure: no DOM, no VM import, no fs. titleflow.js owns only the (2,4)
 *  push; this machine mounts under it and pops back to the title.
 */

import { ROP4_CHARHUB_NATIVE, roP4CharSlotPermitted } from '../../render/rop4/charhub.js';

/** The @0x507cc dispatch geometry (PC+8 applied: base = addls + 8). */
export const ROP4_CHARHUB_TOUCH_ROP4 = Object.freeze({
  dispatch: 0x507cc,
  subAddr: 0x507ec, // `sub r3,r1,#5`
  cmpAddr: 0x507f0, // `cmp r3,#0x12` (comps 5..23)
  addlsAddr: 0x507f4,
  tableBase: 0x507fc, // addls + 8
  defaultSlotAddr: 0x507f8, // addls + 4 == DEFAULT
  defaultArm: 0x50854, // ldmfd return (word e8bd81f0)
  inertSlotsRange: Object.freeze([0xd, 0x16]), // in-table comps whose slots branch to the DEFAULT
  changeFrame: 0x97bc8,
  addrs: Object.freeze({
    keywordArm: 0x508a0, keywordMovR1: 0x508a4, keywordTail: 0x508a8,
    galleryArm: 0x508d0, galleryMovR1: 0x508d4,
    missionArm: 0x508dc, missionMovR1: 0x508e0,
    costumeArm: 0x50848, closePage: 0x4fd64, costumeMovR1: 0x4fd68,
    profileArm: 0x508e8, profileReaderCall: 0x50904, profileReader: 0x908f0,
    profilePass: 0x4fd0c, profilePassMovR1: 0x4fd10,
    lockedPopup: 0x4fd80, // CM_PopupState(1) body
    nextArm: 0x5094c, nextMoveCall: 0x50954, prevArm: 0x509a8, prevMoveCall: 0x509b0,
    groupMove: 0xab980, slotPitchFn: 0x50200, changeCharacter: 0x5075c,
    backArm: 0x50858, backHelper: 0x4fbd8, backCmp: 0x4fd28,
    backToMenu: 0x4fd30, backToMenuTail: 0x4fd38, backSecond: 0x4fd3c, backSecondMovR1: 0x4fd40, backSecondTail: 0x4fd48,
  }),
});

/**
 * Landings per hub nav target. SUPERSEDED: every target is a NATIVE frame of the frame host now (src/ui/rop4/frames/charmenu.js leaves
 * through ChangeFrame(5, 7..9) @0x508a0.. / ClosePage -> ChangeFrame(2, 0x11) @0x4fd64 / ChangeFrame(2, 5) @0x506bc, replayed against the
 * shipped CharMenu under Unicorn by tests/rop4-parity-notebook-frames.test.js), so none of them is a placeholder. This legacy hub model is
 * not mounted by the page (src/ui/rop4/frontmount.js runs the frames); it keeps its tap arms for the tests that pin the native arm words.
 */
export const ROP4_CHARHUB_LANDINGS_ROP4 = Object.freeze({
  '5,7': Object.freeze({ landing: 'native-frame', nativeFrame: 'Keyword', module: 'src/ui/rop4/frames/keyword.js' }),
  '5,8': Object.freeze({ landing: 'native-frame', nativeFrame: 'ColEnd', module: 'src/ui/rop4/frames/colend.js' }),
  '5,9': Object.freeze({ landing: 'native-frame', nativeFrame: 'Mission', module: 'src/ui/rop4/frames/mission.js' }),
  '2,17': Object.freeze({ landing: 'native-frame', nativeFrame: 'CostumePageList', module: 'src/ui/rop4/frames/costume.js' }),
  '2,5': Object.freeze({ landing: 'native-frame', nativeFrame: 'ProfileBase', module: 'src/ui/rop4/frames/profilebase.js' }),
});

export const ROP4_CHARHUB_LOCKED_POPUP_ROP4 = Object.freeze({
  popup: 'charhub-profile-locked',
  arm: 'CM_PopupState(1) @0x4fd80 (body e92d40f0 push) — reader @0x50904 bl GetCountEnableProfile @0x908f0 == 0 decides (READER, not a dead button)',
});

/** Table arm for a component id (pure table arithmetic; PC+8 base). */
export function roP4CharHubArmAddr(comp) {
  if (!Number.isInteger(comp)) return null;
  if (comp < 5 || comp > 23) return ROP4_CHARHUB_TOUCH_ROP4.defaultArm; // out of the sub/cmp window -> +4 DEFAULT slot
  return null; // in-window: per-comp arm bodies live in the press table below
}

/**
 * Create the hub machine. `bank` = the 9 `gd+0x1848` bytes (READER input);
 * `charCodes` = host roster for the slot rows (save data, never invented);
 * `profileReader` = port-side counterpart of `GetCountEnableProfile @0x908f0`
 * (default 0 -> native no-profile behaviour: the locked popup, fail-closed).
 */
export function createRoP4CharHub({ bank, charCodes = [], profileReader = () => 0 } = {}) {
  if (!Array.isArray(bank) || bank.length !== ROP4_CHARHUB_NATIVE.slotCount) {
    throw new RangeError('rop4 charhub: createRoP4CharHub needs the 9-byte gd+0x1848 bank (@0x50218/@0x5021c)');
  }
  if (typeof profileReader !== 'function') {
    throw new RangeError('rop4 charhub: profileReader must be a function (GetCountEnableProfile @0x908f0 counterpart)');
  }
  const size = Math.max(1, Math.ceil((Array.isArray(charCodes) ? charCodes.length : 0) / ROP4_CHARHUB_NATIVE.slotCount));
  const slotPage = (idx) => Math.floor(idx / ROP4_CHARHUB_NATIVE.slotCount);
  const permittedAt = (idx) => idx >= 0 && idx < charCodes.length
    && roP4CharSlotPermitted(bank, idx % ROP4_CHARHUB_NATIVE.slotCount);
  const firstPermitted = () => charCodes.map((_, i) => i).find(permittedAt) ?? null;

  const state = {
    page: 0,
    // [this,#0x81] charIdx seeds from GetCountEnableChar(gd,1) @0x9027c — the
    // port fold is "the first permitted slot" (roP4CharEnableCount > 0 gate).
    selection: firstPermitted(),
    popup: null,
    log: [],
  };
  const emit = (rec) => { state.log.push(rec); return Object.freeze(rec); };
  const stepPermitted = (from, dir) => {
    for (let i = from + dir; i >= 0 && i < charCodes.length; i += dir) {
      if (permittedAt(i)) return i;
    }
    return null;
  };

  return Object.freeze({
    snapshot() {
      return Object.freeze({
        page: state.page, selection: state.selection, popup: state.popup,
        enableCount: charCodes.map((_, i) => i).filter(permittedAt).length,
      });
    },

    /**
     * Release on component `comp` (`onReleasedComponent @0x507cc`). Returns a
     * frozen record: action 'nav' (ChangeFrame arms) | 'page' (arrows) |
     * 'locked-popup' | 'back' (verb 3) | 'inert' (table DEFAULT @0x50854).
     */
    press(comp, { fromSecondState = false } = {}) {
      const T = ROP4_CHARHUB_TOUCH_ROP4;
      if (!Number.isInteger(comp)) {
        return emit({ action: 'inert', comp: null, via: `@${T.defaultSlotAddr.toString(16)} +4 slot = DEFAULT -> @${T.defaultArm.toString(16)} (ldmfd return)` });
      }
      if (comp < 5 || comp > 23) {
        return emit({ action: 'inert', comp, via: `sub r3,r1,#5 @${T.subAddr.toString(16)} / cmp r3,#0x12 @${T.cmpAddr.toString(16)} fails -> +4 DEFAULT slot @${T.defaultSlotAddr.toString(16)} -> @${T.defaultArm.toString(16)}` });
      }
      if (comp >= 0xd && comp <= 0x16) {
        return emit({
          action: 'inert', comp, slot: comp - 0xe,
          via: `table slot @${(T.tableBase + (comp - 5) * 4).toString(16)} -> @${T.defaultArm.toString(16)} (prolist cells are frameless blob rows @3711..3911 — display-only)`,
        });
      }
      switch (comp) {
        case 5:
          return emit({ action: 'nav', verb: 5, frame: 5, sub: 7, screen: 'Keyword', ...ROP4_CHARHUB_LANDINGS_ROP4['5,7'], via: `@${T.addrs.keywordArm.toString(16)} mov r0,#5 / @${T.addrs.keywordMovR1.toString(16)} mov r1,#7 -> ChangeFrame(5,7) @${T.addrs.keywordTail.toString(16)}` });
        case 6:
          return emit({ action: 'nav', verb: 5, frame: 5, sub: 8, screen: 'ColEnd', ...ROP4_CHARHUB_LANDINGS_ROP4['5,8'], via: `@${T.addrs.galleryArm.toString(16)} arm / @${T.addrs.galleryMovR1.toString(16)} mov r1,#8 -> ChangeFrame(5,8) @0x508d8` });
        case 7:
          return emit({ action: 'nav', verb: 5, frame: 5, sub: 9, screen: 'Mission', ...ROP4_CHARHUB_LANDINGS_ROP4['5,9'], via: `@${T.addrs.missionArm.toString(16)} arm / @${T.addrs.missionMovR1.toString(16)} mov r1,#9 -> ChangeFrame(5,9) @0x508e4` });
        case 8:
          return emit({ action: 'nav', verb: 2, frame: 2, sub: 17, screen: 'CostumePageBase', ...ROP4_CHARHUB_LANDINGS_ROP4['2,17'], via: `@${T.addrs.costumeArm.toString(16)} arm -> ClosePage @${T.addrs.closePage.toString(16)} mov r0,#2 / @${T.addrs.costumeMovR1.toString(16)} mov r1,#0x11 -> ChangeFrame(2,17)` });
        case 9:
        case 12: {
          const count = profileReader();
          if (!Number.isInteger(count) || count < 0) {
            throw new RangeError(`rop4 charhub: profileReader must return a non-negative int (GetCountEnableProfile @0x908f0), got ${String(count)}`);
          }
          if (count !== 0) {
            return emit({ action: 'nav', verb: 2, frame: 2, sub: 5, screen: 'ProfileBase', ...ROP4_CHARHUB_LANDINGS_ROP4['2,5'], via: `comp ${comp} arm @${T.addrs.profileArm.toString(16)} -> bl @${T.addrs.profileReaderCall.toString(16)} GetCountEnableProfile @${T.addrs.profileReader.toString(16)} = ${count} -> @${T.addrs.profilePass.toString(16)} mov r0,#2 / @${T.addrs.profilePassMovR1.toString(16)} mov r1,#5 -> ChangeFrame(2,5)` });
          }
          state.popup = ROP4_CHARHUB_LOCKED_POPUP_ROP4.popup;
          return emit({
            action: 'locked-popup', popup: state.popup, comp,
            via: `comp ${comp} arm @${T.addrs.profileArm.toString(16)} -> bl @${T.addrs.profileReaderCall.toString(16)} @0x908f0 == 0 -> ${ROP4_CHARHUB_LOCKED_POPUP_ROP4.arm}`,
          });
        }
        case 10:
        case 11: {
          const dir = comp === 10 ? 1 : -1;
          const label = comp === 10 ? 'next' : 'prev';
          const moveAddr = comp === 10 ? T.addrs.nextMoveCall : T.addrs.prevMoveCall;
          const armAddr = comp === 10 ? T.addrs.nextArm : T.addrs.prevArm;
          const from = state.selection ?? -1;
          const next = stepPermitted(from, dir) ?? (from === -1 ? firstPermitted() : null);
          const moved = next !== null && next !== state.selection;
          if (moved) {
            state.selection = next;
            state.page = slotPage(next);
          }
          return emit({
            action: 'page', direction: label, comp, moved,
            page: state.page, selection: state.selection,
            via: `@${armAddr.toString(16)} arm -> bl @${moveAddr.toString(16)} @0xab980(${comp === 10 ? 8 : 4}) + @${T.addrs.slotPitchFn.toString(16)} + UI_ChangeCharacter @${T.addrs.changeCharacter.toString(16)} (roster ${charCodes.length} codes, ${size} page(s) of ${ROP4_CHARHUB_NATIVE.slotCount})`,
          });
        }
        case 0x17:
          return emit({
            action: 'back', verb: 3,
            frame: null, sub: fromSecondState ? 2 : 0,
            changeFrame: [3, fromSecondState ? 2 : 0],
            arms: Object.freeze({
              eq: Object.freeze({ changeFrame: [3, 0], addrs: Object.freeze({ cmp: ROP4_CHARHUB_TOUCH_ROP4.addrs.backCmp, body: ROP4_CHARHUB_TOUCH_ROP4.addrs.backToMenu, tail: ROP4_CHARHUB_TOUCH_ROP4.addrs.backToMenuTail }) }),
              ne: Object.freeze({ changeFrame: [3, 2], addrs: Object.freeze({ body: ROP4_CHARHUB_TOUCH_ROP4.addrs.backSecond, movR1: ROP4_CHARHUB_TOUCH_ROP4.addrs.backSecondMovR1, tail: ROP4_CHARHUB_TOUCH_ROP4.addrs.backSecondTail }) }),
            }),
            lands: 'title (verb 3 ReturnFrame @0x4a138 pops the modal; sub ignored on verb 3)',
            via: `@${ROP4_CHARHUB_TOUCH_ROP4.addrs.backArm.toString(16)} arm -> bl @${ROP4_CHARHUB_TOUCH_ROP4.addrs.backHelper.toString(16)}; cmp r1,#0 @${ROP4_CHARHUB_TOUCH_ROP4.addrs.backCmp.toString(16)} -> (3,0) @${ROP4_CHARHUB_TOUCH_ROP4.addrs.backToMenu.toString(16)} / (3,2) @${ROP4_CHARHUB_TOUCH_ROP4.addrs.backSecond.toString(16)}, tails b ChangeFrame @${ROP4_CHARHUB_TOUCH_ROP4.changeFrame.toString(16)}`,
          });
        default:
          return emit({ action: 'inert', comp, via: `@${(ROP4_CHARHUB_TOUCH_ROP4.tableBase + (comp - 5) * 4).toString(16)} -> @${ROP4_CHARHUB_TOUCH_ROP4.defaultArm.toString(16)} (no decoded body)` });
      }
    },

    /** Dismiss the armed locked popup (the popup is a STATE, not a screen). */
    closePopup() {
      const was = state.popup;
      state.popup = null;
      return emit({ action: 'popup-close', popup: was, via: 'CM_PopupState(0) — the hub popup body mirrors the CM_PopupState(1) arm @0x4fd80' });
    },
  });
}
