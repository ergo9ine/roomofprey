/** RoP4 (game pack 4) SAVE FRAME touch + state — SelSaveSlotFrame (2,28).
 *
 *  Pure host-side controller over the committed plan (render/rop4/savemenu.js
 *  + the save4.js slot trio): no DOM, no VM import, no image handling. Every
 *  verb mirrors one arm of `onReleasedComponent @0xc8538` /
 *  `onPressedComponent @0xc8280` (PC+8 press table base @0xc82bc); the host
 *  owns storage (save4.js `saveRoP4Slot`), the QuickSave (2,13) busy paint
 *  and the frame stack.
 *
 *  Tap table (all addresses `libroomofprey4.arm32`):
 *  - Popup active ([+0x9a] @0xc8538 head): btn_ok (comp 9) -> [+0x9c] := 1
 *    (@0xc8600/@0xc8604) + SetWarnPop(false) (@0xc8610) -> ClosePop @0xc818c
 *    sees [+0x9c]==1 -> DoSaveSlot @0xc81f0; btn_no (comp 10) / 00_c_popclos
 *    (comp 8) -> SetWarnPop(false) with [+0x9c]==0 -> dismiss, no save.
 *  - Popup down: slot comps 4..6 -> isSaveAbleSlot @0xc84d8 — unbought (1/2,
 *    CheckBuyItem @0x91404 false @0xc8510) -> ChangeFrame(2,20) SHOP @0xc85f4
 *    (frame NOT built in-port: STATE carried, paint fails closed by name);
 *    saveable + occupied -> SetWarnPop(true) @0xc8390 @0xc864c (overwrite);
 *    saveable + empty -> DoSaveSlot @0xc8160 (@0xc84a8 b-tail).
 *  - Close comp 11 -> ChangeFrame(3,2) @0xc862c (ReturnFrame pops to
 *    GameFrame — state 4, the system menu).
 *  - Comp 3 (04_c_back): press arm @0xc8314 sets action 3; @0xc8538 ships no
 *    resolved release arm for it (audit §3.2 lists 4..11 only) -> the port
 *    parks the tap honestly (noop record), it does NOT invent a back.
 *
 *  The QuickSave (2,13) handoff (DoSaveSlot: mode 1 `mov ip,#1 @0xc8168`,
 *  ChangeFrame(2,13) @0xc8180 -> ProcessSave @0xc5da8) is carried on every
 *  save record; when the host supplies the `saveSlot(slot)` seam it runs the
 *  save4.js write + the busy dialog in the same tap (tap-driven host).
 */

import {
  buildRoP4SaveSlotsPage,
  hitRoP4SaveSlots,
  roP4SaveSlotSaveable,
  ROP4_QUICKSAVE_HANDOFF_ROP4,
  ROP4_SAVE_TEXT_IDS_ROP4,
} from '../../render/rop4/savemenu.js';

/** Dispatch words for the save-frame taps (the tap publication). */
export const ROP4_SAVEMENU_DISPATCH = Object.freeze({
  save: 'save-menu:save',
  warn: 'save-menu:warn-popup',
  dismiss: 'save-menu:popup-dismiss',
  close: 'save-menu:close',
  shop: 'save:unbuilt-shop-2-20',
  noop: 'menu:character-menu-inert',
  miss: 'parked:save-menu',
});

function isSeam(fn, name) {
  if (fn === undefined || fn === null) return null;
  if (typeof fn !== 'function') throw new TypeError(`rop4 save-menu controller: ${name} must be a function (host seam) or absent`);
  return fn;
}

/**
 * Create the (2,28) machine. `slots` = the save-store rows (save4.js
 * `listRoP4Slots` — THE READER decides occupancy), `gates` = `{slotBuy}`
 * from the live purchase bytes, `table10`/`bank` serve the line texts,
 * `saveSlot(slot)` persists through save4.js, `sfx(id)` is the sound seam.
 */
export function createRoP4SaveSlotsController({
  slots = [], table10 = null, bank = null, gates = null, playTimeMs = null,
  saveSlot = null, sfx = null, changeFrame = null,
} = {}) {
  const persist = isSeam(saveSlot, 'saveSlot');
  const play = isSeam(sfx, 'sfx');
  const change = isSeam(changeFrame, 'changeFrame');
  let popupSlot = null; // [+0x9a] when set (the armed overwrite slot)
  let confirmedFlag = false; // [+0x9c]

  const driver = {
    plan(display) {
      return buildRoP4SaveSlotsPage({
        w: display?.w, h: display?.h, slots, table10, bank, playTimeMs, gates, popupSlot,
      });
    },

    snapshot() {
      return Object.freeze({ popupSlot, confirmed: confirmedFlag });
    },

    /** One tap at the live halves. */
    tap(x, y, display) {
      const plan = driver.plan(display);
      const hit = hitRoP4SaveSlots(plan, x, y);
      if (!hit) return { action: 'miss', dispatch: ROP4_SAVEMENU_DISPATCH.miss, hit: null };
      if (hit.kind === 'popup') return driver.tapPopup(hit.comp);
      if (hit.kind === 'slot') return driver.tapSlot(hit.slot);
      if (hit.kind === 'close') return driver.tapClose();
      return {
        action: 'noop', comp: hit.comp,
        dispatch: ROP4_SAVEMENU_DISPATCH.noop,
        via: 'comp 3 press arm @0xc8314 sets action 3; no resolved release arm in @0xc8538 (audit §3.2) — parked, never an invented back',
      };
    },

    /** Slot comps 4..6 (@0xc8538, popup down). */
    tapSlot(slot) {
      if (!roP4SaveSlotSaveable(slot, gates)) {
        change?.(2, 20); // native fires the Shop frame @0xc85f4
        return {
          action: 'shop',
          slot,
          changeFrame: [2, 20],
          dispatch: ROP4_SAVEMENU_DISPATCH.shop,
          paintFailClosed: 'Shop (2,20) has no port frame (no shop build exists) — the STATE transition is carried, nothing paints',
          via: 'isSaveAbleSlot false (CheckBuyItem @0x91404 @0xc8510: CashData gd+0x1845 b5 / gd+0x1847 b7 @0x9143c/@0x91454) -> ChangeFrame(2,20) @0xc85f4',
        };
      }
      const record = slots[slot] ?? null;
      if (record && record.present) {
        popupSlot = slot;
        confirmedFlag = false;
        return {
          action: 'warn-popup',
          slot,
          popupSlot: slot,
          yesNoTextIds: Object.freeze({ yes: ROP4_SAVE_TEXT_IDS_ROP4.yes, no: ROP4_SAVE_TEXT_IDS_ROP4.no }),
          via: 'occupied slot -> SetWarnPop(true) @0xc8390 @0xc864c ([+0x9a] flag; yes/no labels t_ko 31/32, button art wire 102/103)',
        };
      }
      return driver.doSaveSlot(slot, { confirmed: false });
    },

    /** Popup comps 9 (ok) / 10 (no) / 8 (popclos). */
    tapPopup(comp) {
      if (comp === 9) {
        confirmedFlag = true; // strb r3,[r5,#0x9c] @0xc8604
        const record = driver.doSaveSlot(popupSlot, { confirmed: true });
        popupSlot = null;
        return record;
      }
      if (comp === 10 || comp === 8) {
        popupSlot = null;
        confirmedFlag = false;
        return {
          action: 'popup-dismiss',
          comp,
          saved: false,
          dispatch: ROP4_SAVEMENU_DISPATCH.dismiss,
          via: comp === 10
            ? 'btn_no -> SetWarnPop(false) with [+0x9c]==0 (ClosePop @0xc818c does NOT call DoSaveSlot)'
            : '00_c_popclos -> SetWarnPop(false) with [+0x9c]==0',
        };
      }
      return { action: 'miss', dispatch: ROP4_SAVEMENU_DISPATCH.miss, comp };
    },

    /** DoSaveSlot @0xc8160: mode 1 + ChangeFrame(2,13) (QuickSave @0xc5da8). */
    doSaveSlot(slot, { confirmed }) {
      const wrote = persist ? persist(slot) === true : null;
      change?.(2, 13);
      return {
        action: 'save',
        slot,
        confirmed,
        mode: ROP4_QUICKSAVE_HANDOFF_ROP4.mode,
        changeFrame: [...ROP4_QUICKSAVE_HANDOFF_ROP4.changeFrame],
        handoff: ROP4_QUICKSAVE_HANDOFF_ROP4,
        wrote,
        dispatch: ROP4_SAVEMENU_DISPATCH.save,
        via: confirmed
          ? 'btn_ok [+0x9c]:=1 @0xc8604 -> SetWarnPop(false) @0xc8610 -> ClosePop @0xc818c -> DoSaveSlot @0xc8160 @0xc81f0'
          : 'empty saveable slot -> DoSaveSlot @0xc8160 (@0xc84a8)',
      };
    },

    /** Close comp 11 -> ChangeFrame(3,2) @0xc862c (pop to GameFrame state 4). */
    tapClose() {
      change?.(3, 2);
      return {
        action: 'close',
        comp: 11,
        changeFrame: [3, 2],
        dispatch: ROP4_SAVEMENU_DISPATCH.close,
        via: '00_c_close release -> ChangeFrame(3,2) @0xc862c (ReturnFrame @0x4a138 pops to the caller GameFrame — the (2,28) push was @0x97258)',
      };
    },
  };
  return driver;
}
