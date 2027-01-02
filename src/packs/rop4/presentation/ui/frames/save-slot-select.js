// @ts-check
/**
 * Pack-4 `SelSaveSlotFrame` (frame id 28, UI scene 14 "14_NEW_LOAD"): the save-slot picker of the in-game system menu.
 * Ported from `SelSaveSlotFrame::*` 0xc8150-0xc9054 and replayed against the shipped frame under Unicorn
 * (tests/rop4-parity-ui-saveslot.test.js, scenarios `ss_*`).
 *
 * Fields: [0x7c] tag_Slot[3] (NewLoad's slot records), [0x80] / [0x84] / [0x88] / [0x8c] / [0x90] SDKStrings (texts 0x22 "play time"
 * label, 0x23 / 0x10 "empty" / "locked" row text, 0x11 overwrite question, 0x1f "yes", 0x20 "no"), [0x94] Menu(3, 1, 3), [0x98]
 * pressed component (short, Init -1), [0x9a] overwrite warning shown, [0x9b] -1, [0x9c] "save once the warning closes".
 *
 *  - Init 0xc8cf8: comp 1 (action 6), rows 4 / 5 / 6 (actions 0 / 2 / 4), comps 2 / 0xb activated, NL_SetSlotData reads the slots;
 *  - rows: press -> pressed art (action 2i - 7), release -> cVar[0x11] = slot; a slot that may be saved (isSaveAbleSlot 0xc84d8: slot 0,
 *    or a bought slot with the purchase flag == 1) opens the warning (SetWarnPop 0xc8390: an empty slot saves at once); an unbought slot
 *    opens the store (ChangeFrame(2, 0x14)) unless its flag is non-zero; comp 0xb leaves (ChangeFrame(3, 2)); comp 3 has no release arm
 *    natively (under `ROP4-B34` patched mode its release leaves exactly like comp 0xb);
 *  - SetWarnPop(true): comp 7 single, action 0 (1 = slide-in when the menu-effect byte cVar[0x1c] == 1), rows' collisions off; the buttons
 *    (9 yes, 10 no, 8 close) become single after the box finished (UI_OnSpriteEndFrame 0xc81fc); yes arms the save (ClosePop ->
 *    DoSaveSlot 0xc8160: cVar[0x10] = 1, ChangeFrame(2, 0xd) QuickSave);
 *  - PostRender 0xc8660: NL_DrawSlotData for the occupied rows, "empty" / "locked" text for the free rows, the warning box with its texts.
 */

import { BaseFrame } from '../frame-controller.js';
import { applyRoP4Patch } from '../../../domain/patches/policy.js';
import { Menu } from '../menu.js';
import { setSlotData, drawSlotData } from './new-load.js';

export const SS_SCENE = 14;

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);

export class SelSaveSlotFrame extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.slots = /** @type {any} */ (null); // [0x7c]
    this.menu = /** @type {any} */ (null); // [0x94]
    this.timeLabel = /** @type {any} */ (null); // [0x80]
    this.str = /** @type {any} */ (null); // [0x84]
    this.question = /** @type {any} */ (null); // [0x88]
    this.yes = /** @type {any} */ (null); // [0x8c]
    this.no = /** @type {any} */ (null); // [0x90]
    this.pressed = 0; // [0x98] (ctor 0, Init -1)
    this.warn = 0; // [0x9a]
    this.kind = 0; // [0x9b]
    this.saveNow = 0; // [0x9c]
  }

  init() { // 0xc8cf8
    const h = this.host;
    this.UI_SetComponentActivated(1, true);
    this.UI_SetComponentAction(1, 6, false);
    this.UI_SetComponentActivated(4, true);
    this.UI_SetComponentActivated(5, true);
    this.UI_SetComponentActivated(6, true);
    this.UI_SetComponentAction(4, 0, false);
    this.UI_SetComponentAction(5, 2, false);
    this.UI_SetComponentAction(6, 4, false);
    this.UI_SetComponentActivated(2, true);
    this.UI_SetComponentActivated(0xb, true);
    if (!this.slots) this.slots = Array.from({ length: 3 }, () => ({ present: 0, p2: 0, p4: 0, ms: 0n, pB: 0 }));
    setSlotData(h, this.slots);
    if (!this.menu) this.menu = new Menu();
    this.menu.setMenu(3, 1, 3);
    this.timeLabel = h.strings.get(0x22);
    this.question = h.strings.get(0x11);
    this.yes = h.strings.get(0x1f);
    this.no = h.strings.get(0x20);
    this.kind = -1;
    this.saveNow = 0;
    this.pressed = -1;
  }

  free() { this.slots = /** @type {any} */ (null); this.menu = /** @type {any} */ (null); } // 0xc8bd8
  returnFrameLoad() { setSlotData(this.host, this.slots); } // 0xc8cd4
  process() {} // 0xc8150
  keyPressed() {} // 0xc8154
  keyReleased() {} // 0xc8158
  touchProc() {} // 0xc815c

  preRender(/** @type {any} */ g) { g.fillRectArgb(0, 0, g.width, g.height, 0xff000000); } // 0xc8ba4: GrpMgr::DrawFillRectAlphaRGB

  /** SelSaveSlotFrame::isSaveAbleSlot(slot) 0xc84d8. */
  isSaveAbleSlot(/** @type {any} */ slot) {
    if (slot === 0) return 1;
    if (slot > 2) return 0;
    return (this.host.game.getBuyItem(0, slot - 1) & 0xff) === 1 ? 1 : 0;
  }

  doSaveSlot() { // 0xc8160
    this.host.cVar.f10 = 1;
    this.host.changeFrame(2, 0xd);
  }

  closePop() { // 0xc818c
    for (const c of [7, 9, 0xa, 8]) this.UI_SetComponentSingle(c, false);
    const save = this.saveNow;
    this.warn = 0;
    this.kind = -1;
    if (save !== 0) {
      this.doSaveSlot();
      this.saveNow = 0;
    }
  }

  setRowCollisions(/** @type {any} */ on) { for (let c = 3; c <= 6; c += 1) this.UI_SetComponentCollision(c, on); }

  /** SelSaveSlotFrame::SetWarnPop(on) 0xc8390. */
  setWarnPop(/** @type {any} */ on) {
    const h = this.host;
    if (on) {
      const slot = s8(h.cVar.slot);
      if (!this.slots[slot].present) { this.doSaveSlot(); return; } // an empty slot saves at once 0xc84a4
      this.warn = 1;
      this.kind = -1;
      this.UI_SetComponentSingle(7, true);
      this.UI_SetComponentAction(7, s8(h.options[10]) === 1 ? 1 : 0, false); // 0xc83e4: slide-in art
      this.setRowCollisions(false);
    } else if (s8(h.options[10]) === 1) {
      this.UI_SetComponentAction(7, 2, false); // slide-out: UI_OnSpriteEndFrame -> ClosePop
      this.setRowCollisions(true);
    } else {
      this.closePop();
      this.setRowCollisions(true);
    }
  }

  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ a) { // 0xc81fc
    if (i === 7) {
      if (a === 0) { this.UI_SetComponentSingle(9, true); this.UI_SetComponentSingle(0xa, true); this.UI_SetComponentSingle(8, true); } else if (a === 1) this.UI_SetComponentAction(7, 0, false);
      else if (a === 2) this.closePop();
    } else if (i === 3 && a === 1) this.UI_SetComponentAction(3, 0, false);
  }

  /** SelSaveSlotFrame::UI_SetDefMot 0xc832c. */
  setDefMot() {
    const c = this.pressed;
    if (c === -1) return;
    if (c - 4 >= 0 && c - 4 <= 2) this.UI_SetComponentAction(c, s8((c - 4) * 2), false);
    else this.UI_SetComponentAction(c, 0, false);
    this.pressed = -1;
  }

  onPressedComponent(/** @type {any} */ i) { // 0xc8280
    if (this.warn) {
      if (i - 8 >= 0 && i - 8 <= 2) { this.pressed = i; this.UI_SetComponentAction(i, 1, false); }
      return;
    }
    if (i === 3) { this.pressed = 3; this.UI_SetComponentAction(3, 3, false); } else if (i >= 4 && i <= 6) { this.pressed = i; this.UI_SetComponentAction(i, s8(2 * i - 7), false); } else if (i === 0xb) { this.pressed = 0xb; this.UI_SetComponentAction(0xb, 1, false); }
  }

  onDraggedComponent(/** @type {any} */ i) { // 0xc8378
    if (i !== -1) return;
    if (this.pressed === -1) return;
    this.setDefMot();
  }

  onReleasedComponent(/** @type {any} */ i) { // 0xc8538
    const h = this.host;
    if (this.pressed !== -1) this.setDefMot();
    if (this.warn) {
      if (i === 9) { this.saveNow = 1; this.setWarnPop(false); h.touchInitAll(); return; }
      if (i === 0xa || i === 8) { this.setWarnPop(false); h.touchInitAll(); }
      return;
    }
    // [ROP4-B34] the bottom Back (comp 3) needs no release arm natively; patched mode returns like comp 0xb.
    if (i === 3 && applyRoP4Patch(h.patchPolicy, 'ROP4-B34', 'saveSlotSelect.bottomBack', { comp: i })) {
      h.changeFrame(3, 2);
      h.touchInitAll();
      return;
    }
    if (i < 4) return;
    if (i <= 6) {
      const slot = i - 4;
      h.cVar.slot = slot;
      if (this.isSaveAbleSlot(slot)) {
        this.menu.setCurSel(slot);
        this.setWarnPop(true);
      } else if (slot > 0 && (h.game.getBuyItem(0, slot - 1) & 0xff) === 0) {
        h.changeFrame(2, 0x14); // the store
        h.touchInitAll();
        return;
      }
      h.touchInitAll();
      return;
    }
    if (i === 0xb) h.changeFrame(3, 2);
    else return;
    h.touchInitAll();
  }

  /** The "empty" / "locked" text of a free row (0xc86bc-0xc88bc). */
  drawFreeSlot(/** @type {any} */ k) {
    const h = this.host;
    const comp = 4 + k;
    const open = k === 0 || (h.game.getBuyItem(0, comp - 5) & 0xff) !== 0;
    const str = h.strings.get(open ? 0x23 : 0x10);
    const x = s16(this.UI_GetComponentPositionX(comp, true));
    const y = s16(this.UI_GetComponentPositionY(comp, true));
    h.text.drawSDKString(x + 0x6e, y + 0x19, 0xa0, str, 0, 0, str.n, 1, 0x222222, 0xcbc4ba, 1, 0, 0);
  }

  postRender(/** @type {any} */ g) { // 0xc8660
    const h = this.host;
    const t = h.text;
    drawSlotData(h, this, this.slots, this.timeLabel);
    for (let k = 0; k < 3; k += 1) if (!this.slots[k].present) this.drawFreeSlot(k);
    if (!this.warn) return;
    for (const c of [7, 9, 0xa]) this.UI_DrawSingleComponent(g, c);
    if (this.UI_GetComponentAction(7) !== 0) return;
    this.UI_DrawSingleComponent(g, 8);
    t.setOutColorType(3);
    const W = g.width;
    t.drawOutTextAnchorHStr(s16(this.UI_GetComponentPositionX(7, true)) + 0x55, s16(this.UI_GetComponentPositionY(7, true)) + 0x1d, this.question, this.question.n, 1, W);
    t.setOutColorType(s16(this.pressed) === 9 ? 2 : 3);
    t.drawOutTextAnchorHStr(s16(this.UI_GetComponentPositionX(9, true)) + 0x1c, s16(this.UI_GetComponentPositionY(9, true)) + 0xf, this.yes, this.yes.n, 1, W);
    t.setOutColorType(s16(this.pressed) === 0xa ? 2 : 3);
    t.drawOutTextAnchorHStr(s16(this.UI_GetComponentPositionX(0xa, true)) + 0x20, s16(this.UI_GetComponentPositionY(0xa, true)) + 0xf, this.no, this.no.n, 1, W);
  }
}

export function createSelSaveSlot(/** @type {any} */ host, /** @type {any} */ id) { return new SelSaveSlotFrame(host, id); }
