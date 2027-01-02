// @ts-check
/**
 * Pack-4 `Inventory` (frame id 3, UI scene 3): the in-game item bag - eight cells a page over the 16-slot bag, the disassemble / merge /
 * pass-to-character buttons, the item-get notice, the two-tap "take this item" rule and the close animation.  Ported from `Inventory::*`
 * 0xa1090-0xa3a30 (the Item bag 0xa3aac-0xa45a4 and the EvtPopup notice 0x7e904 are src/game/rop4/itemobj4.js) and replayed against the
 * shipped frame under Unicorn (tools/rop-audit/rop4-inventory-cpu.py -> tests/fixtures/rop4-parity-inventory/inv-*.json,
 * tests/rop4-parity-inventory.test.js).  GameFrame::SelectMenu(1) opens it with CallFrame(2, 3); CloseInven 0xa196c returns (ChangeFrame(3, 2)).
 *
 * Cells: [+0x79] the open animation finished, [+0x7a] state (0 list, 1 detail (unused), 2 merge partner pick, 3 pass-to-character,
 * 4 cannot disassemble, 5 cannot merge, 6 nobody to pass to, 7 fewer than two items), [+0x7b] an item is picked (list), [+0x7c] a partner
 * is picked (merge), [+0x7e] / [+0x80] / [+0x82] / [+0x84] s16 merge cells (first item, -1, disassemble row, first slot), [+0x86] s8 the
 * pass characters (GetCountEnableChar(0)), [+0x87] the bag changed, [+0x88] / [+0x8c] / [+0x90] Menu (bag / partner / pass characters),
 * [+0x94] message, [+0x98] header (SDKString), [+0x9c] pass-character picture, [+0xa0] s16 pressed component.
 *
 * Components of scene 3: 0 / 28 slide pieces, 1 the three buttons (frame 0 disassemble, 1 merge, 2 pass), 2 the eight item cells (frame
 * j), 3 pass-character box, 5 / 6 the pass-character arrows, 7 chrome, 14 close tab, 15..22 cell highlights (single), 23 / 24 popup
 * (single), 25 the close button, 26 / 27 next / previous page, 29..36 merge first-pick marks, 37.. one mark per pass character.
 *
 * Seam `host.inv` (src/game/rop4/invseam4.js `createInvSeam`): item, evt, cursor, gd, cg.e ([_cGVar+0xe], the bag-changed flag
 * GameFrame::Process 0x9678c turns into the scene's event 2), timerPause / insTimerPause / pausePlayTime, checkEventValue, view()
 * (GameFrame [+0x80] / [+0x8c]); `host.game.countEnableChar(0)` / `charListAt(i)` are the GameData readers, `host.gf.setMissionSwitch(i, v)` the HUD seam's.
 */

import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';
import { drawItemIcon } from './collection-popup.js';
import { applyRoP4Patch } from '../../../domain/patches/policy.js';

export const INV_SCENE = 3;
export const INV_SND_BACK = 0x652;
export const INV_SND_TAP = 0x656;
export const INV_SND_PRESS = 0x66a;
export const INV_CHAR_BASE = 0x86c; // ChangePassCharImage: GrpMgr::LoadGbm(0x860 + 0xc + char) 0xa1c98
export const INV_STR_ITEM_HEADER = 9;
export const INV_STR_MERGE_HEADER = 10;
/** state -> UI string id of the message (SetInvenState 0xa27e8: 4 -> 0, 6 -> 2, 5 -> 3, 7 -> 1). */
export const INV_MESSAGE = Object.freeze({ 4: 0, 5: 3, 6: 2, 7: 1 });

/** The records the frame draws beyond its scene arts (for the page's preloader): the nine pass-character pictures. */
export function inventoryAssets() {
  const containers = /** @type {any} */ ([]);
  for (let c = 0; c < 9; c += 1) containers.push(`df${INV_CHAR_BASE + c}_0`);
  return { containers, defs: [] };
}

/** A freshly allocated SDKString (SDKString::SDKString 0x760d8): flag 0, no characters. */
const EMPTY_STRING = Object.freeze({ id: null, enc: 0, n: 0, hex: '' });

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);
/** C `x % 8` on a signed 16-bit value (the sign-corrected `and 7` the compiler emits). */
const mod8 = (/** @type {any} */ v) => { const s = v < 0 ? 7 : 0; return ((s + v) & 7) - s; };

export class Inventory extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    if (!host.inv) throw new RangeError('rop4 Inventory: host.inv (the Item / Cursor / GameData seam) is missing');
    this.S = host.inv;
    this.S.frame = this; // [_cGVar+0xc4]
    this.anim = 0; // [+0x79]
    this.state = 0; // [+0x7a]
    this.sel = 0; // [+0x7b]
    this.msel = 0; // [+0x7c]
    this.c7e = 0; this.c80 = 0; this.c82 = 0; this.c84 = 0; // [+0x7e] / [+0x80] / [+0x82] / [+0x84]
    this.nch = 0; // [+0x86]
    this.mod = 0; // [+0x87]
    this.menu0 = /** @type {any} */ (null); this.menu1 = /** @type {any} */ (null); this.menu2 = /** @type {any} */ (null); // [+0x88] / [+0x8c] / [+0x90]
    this.str94 = /** @type {any} */ (null); this.str98 = /** @type {any} */ (null); // [+0x94] / [+0x98]
    this.img = /** @type {any} */ (null); // [+0x9c]
    this.pressed = 0; // [+0xa0] (the constructor stores 0, Init -1)
  }

  get slide() { return s8(this.host.options[10]) === 1; } // [cVar+0x1c]

  // ---- Init / Free ------------------------------------------------------------------------------------------------------------
  /** Inventory::UI_InitComponents 0xa1458. */
  uiInitComponents() {
    for (const c of [2, 1, 7, 0, 0x1c]) this.UI_SetComponentActivated(c, true);
    if (!this.slide) {
      this.UI_SetComponentAction(2, 0, false);
      this.UI_SetComponentAction(1, 0, false);
      this.UI_SetComponentAction(7, 1, false);
      return;
    }
    this.UI_SetComponentAction(2, 1, false);
    this.UI_SetComponentAction(1, 1, false);
    this.UI_SetComponentAction(7, 1, false);
    this.UI_SetComponentAction(0, 1, false);
    this.UI_SetComponentAction(0x1c, 1, false);
  }

  /** Inventory::Init 0xa3844. */
  init() {
    const S = this.S;
    if (!this.menu0) this.menu0 = new Menu();
    S.item.initTemp();
    S.cg.e = 0;
    S.timerPause(true);
    S.insTimerPause(true);
    this.anim = 0;
    this.nch = s8(this.host.game.countEnableChar(0));
    this.mod = 0;
    S.cursor.setShow(false);
    this.setInvenState(0, 1, 0);
    this.pressed = -1;
  }

  /** Inventory::Free 0xa3784 (the menus and strings are deleted; the picture is freed by CloseInven). */
  free() {
    this.menu0 = /** @type {any} */ (null); this.menu1 = /** @type {any} */ (null); this.menu2 = /** @type {any} */ (null);
    this.str94 = /** @type {any} */ (null); this.str98 = /** @type {any} */ (null);
    if (this.S.frame === this) this.S.frame = null;
  }

  /** Inventory::Pause 0xa1ed0 / Resume 0xa1e9c. */
  pause() { this.S.stopSound(); this.S.pausePlayTime(true); }
  resume() {
    this.host.request('PlayGameBgMusic'); // GameFrame::PlayGameBgMusic 0x945ec: the last BGM request again
    const bgm = this.S.playGameBgMusic();
    if (bgm >= 0) this.host.playSound(0x63c + bgm, -1, 0);
    this.S.pausePlayTime(false);
  }

  keyPressed() {} // Inventory::KeyPressed 0xa108c: bx lr
  keyReleased() {} // 0xa1090

  // ---- accessors the Item object calls (the Inventory half of Item::Process*) --------------------------------------------------
  getSelectedItem() { return this.menu0.getCurSel(); } // 0xa109c
  getSelectedItemIdx() { return this.S.item.getItem(this.menu0.getCurSel()); } // 0xa10a4
  getMergeCurItemSel() { return this.menu1.getCurSel(); } // 0xa1094
  uiSetPopupSingle(/** @type {any} */ b) { this.UI_SetPopupSingle(b); }

  /** Inventory::SetDisassemble 0xa1178. */
  setDisassemble() {
    const S = this.S;
    S.item.setInvenSelItemIdx();
    this.c82 = s8(S.item.tables.itemRow(this.getSelectedItemIdx()).type);
  }

  /** Inventory::ChangeItemOccurEvt(item, slot) 0xa11c4 = Cursor::ChangeItem. */
  changeItemOccurEvt(/** @type {any} */ item, /** @type {any} */ slot) { this.S.cursor.changeItem(item, slot); }

  // ---- Menu helpers -------------------------------------------------------------------------------------------------------------
  /** Inventory::SetInvenMergeMenu 0xa10e0. */
  setInvenMergeMenu() {
    if (!this.menu1) this.menu1 = new Menu();
    this.menu1.setMenu(2, 4, this.S.item.getCountAll());
    this.menu1.setPage(8);
    this.menu1.setCurSel(this.menu0.getCurSel());
  }

  /** Inventory::ResetInvenItemCount 0xa2c18. */
  resetInvenItemCount() {
    if (s8(this.state) === 2) this.setInvenState(0, 0, 1);
    const n = this.S.item.getCountAll();
    this.menu0.setMenu(2, 4, n);
    this.menu0.setPage(8);
    this.menu0.setCurSel(s16(this.S.item.getCountAll() - 1));
  }

  /** Inventory::MergeDisassembleSuc(merge, id) 0xa2cb0. */
  mergeDisassembleSuc(/** @type {any} */ merge, /** @type {any} */ _id) {
    this.host.gf.setMissionSwitch(merge ? 1 : 2, 1); // GameData::SetMissionSwitch (the HUD seam: the in-game mission cards follow)
    this.resetInvenItemCount();
    this.S.cg.e = 1;
    this.mod = 1;
  }

  /** Inventory::RunMerge 0xa2d20. */
  runMerge() {
    if (this.menu1.getCurSel() !== this.menu0.getCurSel()) this.S.item.processItemMerge(this.S.item.getItem(this.menu1.getCurSel()));
    else this.setInvenState(5, 0, 1);
  }

  // ---- state ------------------------------------------------------------------------------------------------------------------------
  /** Inventory::SetInvenState(state, open, flag) 0xa26d4. */
  setInvenState(/** @type {any} */ state, /** @type {any} */ open, /** @type {any} */ flag0) {
    let st = s8(state);
    if (st === 3 && s8(this.nch) <= 0) st = 6; // nobody to pass the item to
    this.leaveInvenState(s8(this.state));
    this.state = st;
    const [sb, flag] = this.invenSlotAndFlag(open, flag0);
    this.applyInvenState(sb, flag);
    this.finishInvenState(open);
  }

  leaveInvenState(/** @type {any} */ old) {
    if (old === 2) {
      this.UI_SetComponentActivated(0x1d + mod8(this.menu0.getCurSel()), false);
      return;
    }
    if (old !== 3) return;
    this.UI_SetComponentActivated(1, true);
    this.UI_SetComponentActivated(old, false);
    let n = s8(this.nch);
    if (n > 0) {
      if (n !== 1) {
        this.UI_SetComponentActivated(5, false);
        this.UI_SetComponentActivated(6, false);
        n = s8(this.nch);
      }
      if (n > 0) for (let i = 0; i < n; i += 1) this.UI_SetComponentActivated(0x25 + i, false);
    }
  }

  invenSlotAndFlag(/** @type {any} */ open, /** @type {any} */ flag0) {
    const S = this.S;
    let flag = flag0;
    let sb;
    if (open) {
      this.resetInvenItemCount();
      if (S.cursor.getCursorType() === 1) {
        this.menu0.setCurSel(S.cursor.getCursorSlot());
        sb = S.item.getItemSlotNum(S.cursor.getCursorItemIdx()) & 0xffff;
        this.UI_SetComponentAction(1, 3, false); // `mov r1, sl` with sl = the cursor type 1 (0xa2b60)
        flag = 1; // `mov r8, sl` 0xa2b7c: the held item is the picked one
      } else sb = S.cursor.getCursorItemIdx() & 0xffff;
      if (!this.str94) this.str94 = EMPTY_STRING; // 0xa2750: the two SDKStrings are allocated on the first open
      if (!this.str98) this.str98 = EMPTY_STRING;
    } else {
      sb = S.item.getItem(this.menu0.getCurSel()) & 0xffff;
    }
    return [sb, flag];
  }

  applyInvenState(/** @type {any} */ sb, /** @type {any} */ flag) {
    const S = this.S;
    const h = this.host;
    switch (this.state) {
      case 0:
        this.sel = flag ? 1 : 0;
        this.str98 = h.strings.get(INV_STR_ITEM_HEADER);
        break;
      case 1:
        S.item.setInvenSelItemIdx();
        this.c82 = s8(S.item.tables.itemRow(s16(sb)).type);
        break;
      case 2:
        this.msel = flag ? 1 : 0;
        this.setInvenMergeMenu();
        S.item.setInvenSelItemIdx();
        this.c84 = this.menu0.getCurSel();
        this.c7e = this.S.item.getItem(this.menu0.getCurSel()) & 0xffff;
        this.c80 = -1;
        S.item.setMergedItem(s16(this.c7e));
        this.str98 = h.strings.get(INV_STR_MERGE_HEADER);
        break;
      case 3: {
        if (!this.menu2) this.menu2 = new Menu();
        const n = s8(this.nch);
        this.menu2.setMenu(n, 1, n);
        this.menu2.setPage(1);
        this.changePassCharImage();
        break;
      }
      case 4: case 5: case 6: case 7:
        this.str94 = h.strings.get(INV_MESSAGE[this.state]);
        break;
      default: break;
    }
  }

  finishInvenState(/** @type {any} */ open) {
    switch (this.state) {
      case 0:
        if (!open) {
          this.UI_SetInvenSelMotion();
          if (this.sel) this.UI_SetComponentAction(1, 3, false); else this.UI_SetComponentAction(1, 0, false);
        }
        return;
      case 2:
        if (!open) this.UI_SetMergeSelMotion();
        this.UI_SetComponentAction(1, 7, false);
        return;
      case 3: {
        this.UI_SetComponentAction(1, 0, false);
        this.UI_SetComponentActivated(3, true);
        const n = s8(this.nch);
        if (n <= 0) return;
        for (let i = 0; i < n; i += 1) this.UI_SetComponentActivated(0x25 + i, true);
        if (n > 1) { this.UI_SetComponentActivated(5, true); this.UI_SetComponentActivated(6, true); }
        this.UI_SetPassCharMotion();
        return;
      }
      case 4: case 5: case 6: case 7:
        this.UI_SetPopupSingle(true);
        break;
      default: // 1 (and anything else): nothing
    }
  }

  // ---- motions ----------------------------------------------------------------------------------------------------------------------
  /** Inventory::UI_SetDefMot 0xa11e4. */
  uiSetDefMot() {
    const p = s16(this.pressed);
    if (p === 1) {
      const st = s8(this.state);
      if (st === 0) this.UI_SetComponentAction(1, 3, false);
      else if (st === 2) this.UI_SetComponentAction(1, this.msel ? 8 : 7, false);
    } else this.UI_SetComponentAction(p, 0, false);
    this.pressed = -1;
  }

  /** Inventory::UI_SetPassCharMotion 0xa1278. */
  UI_SetPassCharMotion() {
    const g = this.host.game;
    const c = g.charListAt(this.menu2.getCurSel()) & 0xff;
    this.UI_SetComponentAction(3, s8((c << 1) & 0xff), false); // `lsl r2,#25 ; asr r2,#24`
    const n = s8(this.nch);
    for (let i = 0; i < n; i += 1) this.UI_SetComponentAction(0x25 + i, 0, false);
    this.UI_SetComponentAction(0x25 + this.menu2.getCurSel(), 1, false);
  }

  /** Inventory::UI_SetInvenSelMotion 0xa133c. */
  UI_SetInvenSelMotion() {
    for (let c = 0xf; c < 0x17; c += 1) this.UI_SetComponentSingle(c, false);
    if (!this.sel) { this.UI_SetComponentAction(1, 0, false); return; }
    const cur = this.menu0.getCurSel();
    if (cur === -1) return;
    this.UI_SetComponentSingle(0xf + mod8(cur), true);
  }

  /** Inventory::UI_SetMergeSelMotion 0xa1578. */
  UI_SetMergeSelMotion() {
    const same = this.menu0.getCurPage() === this.menu1.getCurPage();
    this.UI_SetComponentActivated(0x1d + mod8(this.menu0.getCurSel()), same);
    for (let c = 0xf; c < 0x17; c += 1) this.UI_SetComponentSingle(c, false);
    if (!this.msel) return;
    this.UI_SetComponentAction(1, 8, false);
    if (!this.msel) return;
    const cur = this.menu1.getCurSel();
    if (cur === -1) return;
    this.UI_SetComponentSingle(0xf + mod8(cur), true);
  }

  /** Inventory::UI_SetPrevNextButton 0xa13dc. */
  UI_SetPrevNextButton() {
    const on = this.S.item.getCountAll() > 8;
    this.UI_SetComponentActivated(0x1a, on);
    this.UI_SetComponentActivated(0x1b, on);
  }

  /** Inventory::UI_SetPopupSingle(on) 0xa2dac. */
  UI_SetPopupSingle(/** @type {any} */ on) {
    if (!this.slide) {
      this.UI_SetComponentSingle(0x17, on);
      this.UI_SetComponentSingle(0x18, on);
      if (!on) this.setInvenState(0, 0, 1);
      return;
    }
    if (on) {
      this.UI_SetComponentSingle(0x17, true);
      this.UI_SetComponentAction(0x17, 1, false);
    } else this.UI_SetComponentAction(0x17, 2, false);
  }

  /** Inventory::SetCloseInvenMot 0xa1a4c. */
  setCloseInvenMot() {
    this.UI_SetComponentActivated(0x19, false);
    for (let c = 0xf; c < 0x17; c += 1) {
      this.UI_SetComponentSingle(c, false);
      this.UI_SetComponentActivated(c + 0xe, false);
    }
    const n = s8(this.nch);
    for (let i = 0; i < n; i += 1) this.UI_SetComponentActivated(0x25 + i, false);
    for (const c of [5, 6, 0x1a, 0x1b]) this.UI_SetComponentActivated(c, false);
    if (!this.slide) { this.closeInven(); return; }
    this.UI_SetComponentAction(2, 2, false);
    this.UI_SetComponentAction(1, 2, false);
    this.UI_SetComponentAction(0, 2, false);
    this.UI_SetComponentAction(0x1c, 2, false);
  }

  /** Inventory::CloseInven 0xa196c: ReturnFrame; the GameFrame under us takes its item cursor buttons back. */
  closeInven() {
    const S = this.S;
    this.host.changeFrame(3, 2);
    this.freePassCharImage();
    const type = S.cursor.getCursorType();
    const hud = this.prev;
    if (type !== 1) {
      hud?.UI_SetComponentSingle(0xe, false);
      S.cursor.setShow(true);
      return;
    }
    hud?.UI_SetComponentSingle(6, false);
    const hero = S.gd.isHero();
    hud?.UI_SetComponentOnlyActivated(0xe, true);
    hud?.UI_SetComponentAction(0xe, hero ? 1 : 0, false);
    S.cursor.setShow(true);
  }

  freePassCharImage() { this.img = /** @type {any} */ (null); } // 0xa1948: GrpMgr::DestroyGbm, [+0x9c] = 0

  /** Inventory::ChangePassCharImage 0xa1c5c: the picture of the character the pass cursor is on. */
  changePassCharImage() {
    this.freePassCharImage();
    const c = this.host.game.charListAt(this.menu2.getCurSel()) & 0xff;
    const rec = `df${INV_CHAR_BASE + c}_0`;
    const cd = this.host.images.childData(rec, 0);
    this.img = { rec, child: null, w: cd.w, h: cd.h };
  }

  /** Inventory::CompPassChar 0xa1ba8: pass the picked item to the character under the pass cursor. */
  compPassChar() {
    const S = this.S;
    this.host.gf.setMissionSwitch(3, 1);
    S.cursor.changeItem(S.item.getItem(this.menu0.getCurSel()), this.menu0.getCurSel());
    S.gd.setUseChar(s8(this.host.game.charListAt(this.menu2.getCurSel())));
    S.cg.e = 1;
    this.setCloseInvenMot();
  }

  /** Inventory::SelNextPrevButton(dir) 0xa1cb4. */
  selNextPrevButton(/** @type {any} */ dir) {
    const S = this.S;
    const st = s8(this.state);
    const page = (/** @type {any} */ m) => m.getCurPage();
    if (st === 0) {
      this.sel = 0;
      const m = this.menu0;
      if (dir === 0) {
        if (S.item.getCountAll() > (page(m) << 3)) m.setCurSel(s16(page(m) << 3)); else m.setCurSel(dir);
      } else if (page(m) > 1) m.setCurSel(s16((page(m) << 3) - 16)); else m.setCurSel(s16((m.getMaxPage() << 3) - 8));
      this.UI_SetInvenSelMotion();
    } else if (st === 2) {
      this.msel = 0;
      const m = this.menu1;
      if (dir !== 0) {
        if (page(m) > 1) m.setCurSel(s16((page(m) << 3) - 16)); else m.setCurSel(s16((m.getMaxPage() << 3) - 8));
      } else if (S.item.getCountAll() > (page(m) << 3)) m.setCurSel(s16(page(m) << 3)); else m.setCurSel(dir);
      this.UI_SetMergeSelMotion();
    }
  }

  /** Inventory::SelectButton(j) 0xa30f8: the three buttons of component 1. */
  selectButton(/** @type {any} */ j) {
    const S = this.S;
    if (j === 1) {
      if (this.menu0.getMaxSel() > 1) this.setInvenState(2, 0, 0); else this.setInvenState(7, 0, 0);
    } else if (j === 2) this.setInvenState(3, 0, 1);
    else if (j === 0) {
      this.setDisassemble();
      S.item.processItemDisassemble(s16(this.c82), this.menu0.getCurSel());
    }
    this.host.playSound(INV_SND_PRESS, 1, 0);
  }

  // ---- input ------------------------------------------------------------------------------------------------------------------------
  /** Inventory::onPressedComponent 0xa168c. */
  onPressedComponent(/** @type {any} */ i, /** @type {any} */ j) {
    const h = this.host;
    const S = this.S;
    const blocked = () => { const st = s8(this.state); return st === 7 || st === 4 || st === 5 || st === 6; };
    switch (i) {
      case 1: {
        if (s8(this.state) === 0) {
          if (S.evt.isEvtPopup() || !this.sel) return;
          this.pressed = 1;
          this.UI_SetComponentAction(1, s8(j + 4), false);
        } else if (s8(this.state) === 2) {
          this.pressed = 1;
          this.UI_SetComponentAction(1, this.msel ? 10 : 9, false);
        }
        return;
      }
      case 5: case 6:
        if (S.evt.isEvtPopup() || blocked()) return;
        this.pressed = i;
        this.UI_SetComponentAction(i, 1, false);
        return;
      case 0x19:
        if (S.evt.isEvtPopup()) return;
        this.pressed = 0x19;
        this.UI_SetComponentAction(0x19, 1, false);
        h.playSound(INV_SND_BACK, 1, 0);
        return;
      case 0x1a: case 0x1b:
        if (S.evt.isEvtPopup() || blocked() || s8(this.state) === 3) return;
        this.pressed = i;
        this.UI_SetComponentAction(i, 1, false);
        return;
      case 0x1c:
        if (!S.evt.isEvtPopup() && !blocked()) {
          this.pressed = 0x1c;
          this.UI_SetComponentAction(0x1c, 3, false);
        }
        h.playSound(INV_SND_TAP, 1, 0);
        break;
      default:
    }
  }

  onDraggedComponent(/** @type {any} */ i) { // 0xa1260
    if (i === -1 && s16(this.pressed) !== -1) this.uiSetDefMot();
  }

  /** Inventory::onReleasedComponent 0xa31e4. */
  onReleasedComponent(/** @type {any} */ i, /** @type {any} */ j) {
    const h = this.host;
    const S = this.S;
    if (s16(this.pressed) !== -1) this.uiSetDefMot();
    if (this.UI_GetSceneIndex() !== INV_SCENE) return;
    const popup = S.evt.isEvtPopup();
    if (!popup && i === 0x19) { // the close button (the bag of the item cursor stays armed)
      this.releaseCloseButton();
      return;
    }
    const st = s8(this.state);
    if (st === 2) { this.releaseMerge(i, j, popup); return; }
    if (st === 3) { this.releasePass(i); return; }
    if (st !== 0 || popup) return;
    if (i === 0x1c) { // the cancel tab
      this.setCloseInvenMot();
      if (this.mod) {
        S.gd.initUseData();
        S.cursor.changeHandCursor();
      }
      h.touchInitAll();
      return;
    }
    switch (i) {
      case 1:
        if ((j === 0 || j === 1 || j === 2) && this.sel) { this.selectButton(j); h.touchInitAll(); }
        return;
      case 2:
        this.releaseItemCell(j);
        return;
      case 14: this.setCloseInvenMot(); h.touchInitAll(); return;
      case 26: this.selNextPrevButton(0); h.touchInitAll(); return;
      case 27: this.selNextPrevButton(1); h.touchInitAll(); break;
      default:
    }
  }

  releaseCloseButton() {
    const h = this.host;
    const S = this.S;
    if (this.menu0.getMaxSel() > 0 && S.cursor.getCursorType() === 1) {
      const cur = this.menu0.getCurSel();
      if (S.cursor.getCursorItemIdx() === S.item.getItem(cur)) this.changeItemOccurEvt(S.item.getItem(cur), cur);
    }
    if (S.cg.e !== 0) S.cursor.changeHandCursor();
    this.setCloseInvenMot();
    h.touchInitAll();
  }

  releaseItemCell(/** @type {any} */ j) {
    const h = this.host;
    const S = this.S;
    const cell = j & 0xffff;
    if (cell > 7) return;
    if (this.sel && cell === mod8(this.menu0.getCurSel())) { // the second tap on the picked item takes it
      const cur = this.menu0.getCurSel();
      this.changeItemOccurEvt(S.item.getItem(cur), cur);
      this.setCloseInvenMot();
      h.playSound(INV_SND_BACK, 1, 0);
      h.touchInitAll();
      return;
    }
    if (this.menu0.setCurSel(s16(((this.menu0.getCurPage() << 3) - 8) + cell))) {
      this.sel = 1;
      this.UI_SetComponentAction(1, 3, false);
      this.UI_SetInvenSelMotion();
    }
    h.playSound(INV_SND_BACK, 1, 0);
    h.touchInitAll();
  }

  releaseMerge(/** @type {any} */ i, /** @type {any} */ j, /** @type {any} */ popup) {
    const h = this.host;
    if (popup) return;
    if (i === 0x1c) { this.setInvenState(0, 0, 1); h.touchInitAll(); return; }
    switch (i) {
      case 1:
        if (j === 1) {
          if (!this.msel && applyRoP4Patch(h.patchPolicy, 'ROP4-B24', 'inventory.mergeRequiresSecondPick', {
            menu0: this.menu0.getCurSel(), menu1: this.menu1.getCurSel(),
          })) {
            return;
          }
          this.runMerge();
          h.touchInitAll();
        }
        return;
      case 2: {
        const cell = j & 0xffff;
        if (cell > 7) return;
        if (this.msel && cell === mod8(this.menu1.getCurSel())) { this.runMerge(); h.touchInitAll(); return; }
        const slot = s16(((this.menu1.getCurPage() << 3) - 8) + cell);
        if (slot === this.menu0.getCurSel()) { this.setInvenState(0, 0, 1); h.touchInitAll(); return; }
        if (this.menu1.setCurSel(slot)) {
          this.msel = 1;
          this.UI_SetMergeSelMotion();
        }
        h.touchInitAll();
        return;
      }
      case 26: this.selNextPrevButton(0); h.touchInitAll(); return;
      case 27: this.selNextPrevButton(1); h.touchInitAll(); break;
      default:
    }
  }

  releasePass(/** @type {any} */ i) {
    const h = this.host;
    if (i === 5 || i === 6) {
      this.menu2.keyLeftRight(i === 5 ? 8 : 4);
      this.UI_SetPassCharMotion();
      this.changePassCharImage();
      h.touchInitAll();
    } else if (i === 3) {
      h.touchInitAll();
      this.compPassChar();
      h.touchInitAll();
    } else if (i === 0x1c) this.setInvenState(0, 0, 1);
  }

  /** Inventory::UI_OnSpriteEndFrame(comp, action) 0xa2f28. */
  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ a) {
    if (this.UI_GetSceneIndex() !== INV_SCENE) return;
    const slide = this.slide;
    if (i === 0x17) {
      if (!slide) return;
      if (a === 1) {
        this.UI_SetComponentAction(i, 0, false);
        this.UI_SetComponentSingle(0x18, true);
      } else if (a === 2) {
        this.UI_SetComponentSingle(i, false);
        this.UI_SetComponentSingle(0x18, false);
        this.setInvenState(0, 0, 1);
      }
      return;
    }
    if (i === 0x1c) {
      if (slide && a === 1) this.UI_SetComponentAction(i, 0, false);
      return;
    }
    if (i !== 2) return;
    if (this.anim === 0 && a === (slide ? 1 : 0)) { // the paper finished sliding in
      this.UI_SetComponentAction(2, 0, false);
      this.UI_SetComponentActivated(0x19, true);
      this.UI_SetInvenSelMotion();
      if (this.S.item.getCountAll() > 8) {
        this.UI_SetComponentActivated(0x1a, true);
        this.UI_SetComponentActivated(0x1b, true);
      }
      this.anim = 1;
      return;
    }
    if (slide && a === 2) this.closeInven(); // the paper finished sliding out
  }

  /** Inventory::Touch_Proc 0xa2e5c. */
  touchProc() {
    const h = this.host;
    const S = this.S;
    if (!h.touchIsReleaseState()) return;
    if (!S.evt.isEvtPopup()) {
      const st = s8(this.state);
      if (st >= 4 && st <= 7) this.UI_SetPopupSingle(false);
      h.touchInitAll();
      return;
    }
    if (S.item.checkGetItemList() !== 0) { h.touchInitAll(); return; } // the next notice
    S.evt.closeEvtPopup();
    if (s8(this.state) === 0) {
      if (S.checkEventValue(-1, 2)) { // the scene has an event for the new bag: leave
        this.UI_SetPopupSingle(false);
        this.setCloseInvenMot();
      } else {
        this.UI_SetPopupSingle(false);
        this.UI_SetPrevNextButton();
      }
    }
    h.touchInitAll();
  }

  process() {} // Inventory::Process 0xa26b4: GameFrame::CheckAndPlaySound 0x93de0 (bx lr)

  // ---- drawing ----------------------------------------------------------------------------------------------------------------------
  preRender(/** @type {any} */ g) { // 0xa266c
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
  }

  /** Inventory::PostRender 0xa1f04. */
  postRender(/** @type {any} */ g) {
    const S = this.S;
    const st = s8(this.state);
    const count = S.item.getCountAll();
    const menu = st === 2 ? this.menu1 : this.menu0;
    const first = (menu.getCurPage() << 3) - 8;
    if (this.UI_GetComponentAction(2) !== 0) return; // the paper is sliding: only the components drew
    this.drawItemGrid(g, count, first);
    for (let c = 0xf; c < 0x17; c += 1) this.UI_DrawSingleComponent(g, c);
    const view = S.view();
    if (st === 3) {
      if (this.img) g.drawEffect(this.img, (g.width >> 1) - 0x47, view.y + 0xae, 100, 100, 0, 0xff, 0, 0, 9);
      return;
    }
    this.drawPickedItem(g);
    this.postRenderState(g, view);
  }

  drawItemGrid(/** @type {any} */ g, /** @type {any} */ count, /** @type {any} */ first) {
    const h = this.host;
    const S = this.S;
    for (let k = 0; k < 8; k += 1) {
      const slot = first + k;
      if (!(count > slot)) break;
      const x = this.UI_GetComponentPositionX(0xf + k, true);
      const y = this.UI_GetComponentPositionY(0xf + k, true);
      drawItemIcon(h, g, x + 0x15, y + (k < 4 ? 0x14 : 0xf), S.item.getItem(slot), 0xff);
    }
  }

  drawPickedItem(/** @type {any} */ g) {
    const S = this.S;
    const { text } = this.host;
    const st = s8(this.state);
    const menu = st === 2 ? this.menu1 : this.menu0;
    const cur = menu.getCurSel();
    const flag = st === 2 ? this.msel : this.sel;
    if (cur !== -1 && flag) { // the picked item: name and description
      const item = S.item.getItem(cur);
      if (item !== -1) {
        const row = S.item.tables.itemRow(item);
        text.setOutColorType(3);
        text.drawOutText((g.width >> 1) - 0x64, 0xae, row.name);
        text.drawText4((g.width >> 1) - 0x64, 0xbe, 0xaf, row.desc, 0, 0, row.desc.length, 0, 0xb4aca1, -1, 0, 0, 0);
      }
    }
  }

  postRenderState(/** @type {any} */ g, /** @type {any} */ view) {
    const h = this.host;
    const S = this.S;
    const { text } = h;
    const st = s8(this.state);
    switch (st) {
      case 0:
        if (this.UI_GetComponentSingle(0x17)) { this.UI_DrawSingleComponent(g, 0x17); this.UI_DrawSingleComponent(g, 0x18); }
        if (S.evt.isEvtPopup() && this.UI_GetComponentAction(0x17) === 0) this.drawEvtPopup(g);
        if (this.sel) return;
        if (this.menu0.getMaxSel() <= 0) return;
        this.drawHeader(g, view);
        return;
      case 2: {
        const icon = (/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ id, /** @type {any} */ alpha) => drawItemIcon(h, g, x, y, id, alpha);
        icon((g.width >> 1) - 0x4a, (g.height >> 1) + 0x20, S.item.getItem(this.menu0.getCurSel()), 0xff);
        if (!this.msel) this.drawHeader(g, view);
        else if (this.menu0.getCurSel() !== this.menu1.getCurSel()) {
          icon((g.width >> 1) + 0x2c, (g.height >> 1) + 0x22, S.item.getItem(this.menu1.getCurSel()), 0xff);
        } else this.drawHeader(g, view);
        if (!S.evt.isEvtPopup()) return;
        this.UI_DrawSingleComponent(g, 0x17);
        this.UI_DrawSingleComponent(g, 0x18);
        if (this.UI_GetComponentAction(0x17) !== 0) return;
        this.drawEvtPopup(g);
        return;
      }
      case 4: case 5: case 6: case 7: {
        this.UI_DrawSingleComponent(g, 0x17);
        this.UI_DrawSingleComponent(g, 0x18);
        if (this.UI_GetComponentAction(0x17) !== 0) return;
        const x = this.UI_GetComponentPositionX(0x17, true);
        text.drawSDKString(x + 0x55, (g.height >> 1) - 0xf, 0x8c, this.str94, 0, 0, this.str94.n, 1, 0x948b7f, -1, 0, 0, 0);
        break;
      }
      default:
    }
  }

  /** The header string [+0x98] at (w/2 - 0x14, h/2 + 0x48), width GameFrame[+0x8c] (0xa21a0-0xa2208). */
  drawHeader(/** @type {any} */ g, /** @type {any} */ view) {
    this.host.text.drawSDKString((g.width >> 1) - 0x14, (g.height >> 1) + 0x48, view.w, this.str98, 0, 0, this.str98.n, 1, 0x948b7f, -1, 0, 0, 0);
  }

  /** EvtPopup::DrawEvtPopup 0x7e940: the item icon, the header (string 4) and the item name. */
  drawEvtPopup(/** @type {any} */ g) {
    const h = this.host;
    const e = this.S.evt;
    if (e.kind !== 0) return;
    const { text, strings } = h;
    drawItemIcon(h, g, (g.width >> 1) - 0x41, e.y + 0x14, e.item & 0xff, 0xff);
    const name = this.S.item.tables.itemRow(e.item & 0xff).name;
    const head = strings.get(4);
    text.drawSDKString(g.width >> 1, e.y, 0x8c, head, 0, 0, head.n, 1, 0x948b7f, 0x222222, 1, 0, 0);
    text.setColor(0x948b7f);
    text.drawTextAnchorH(g.width >> 1, e.y + 0x16, name, name.length, 1, g.width);
  }
}

export function createInventory(/** @type {any} */ host, /** @type {any} */ id) { return new Inventory(host, id); }
