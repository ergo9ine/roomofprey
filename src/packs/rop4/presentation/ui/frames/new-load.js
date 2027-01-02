// @ts-check
/**
 * Pack-4 `NewLoad` (frame ids 11 = new game and 12 = continue, UI scene 14): the save-slot picker behind
 * GameStart. Ported from `NewLoad::*` 0xb9424-0xbafa0 and replayed against the shipped frame under Unicorn
 * (tests/rop4-parity-ui-frames.test.js, scenarios `nl_*`).
 *
 * Scene 14 components: 1 header (action 3 = new game, 4 = continue), 2 background, 3 back (ReturnFrame),
 * 4 / 5 / 6 the three slot rows (idle actions 0 / 2 / 4, pressed 1 / 3 / 5), 7 / 8 / 9 / 10 the overwrite
 * confirmation (7 frame, 8 close, 9 yes, 10 no; single, so their collision rectangles stay live while the
 * popup is hidden: a tap on the invisible buttons still runs their handlers), 0xb back to the main menu.
 *
 * Fields: [0x79] -1, [0x7a] popup shown, [0x7e] pressed component (short), [0x80] tag_Slot[3] (24 bytes each:
 * +0 present, +2 room index s16, +4 character index, +8 play time ms int64, +0x10 level), [0x84] / [0x88] the
 * text strings (chunk 3; [0x88] = string 0x22, the "play time" label), [0x8c] Menu(3, 1, 3), [0xa2] mode
 * (= the frame id being created, cVar[7]: 11 / 12).
 *
 *  - UI_InitComponents 0xba9b8: comps 1, 2, 3, 0xb activated, comp 1 action 3 / 4 by the frame id, comps 2 / 3
 *    action 0, collisions of 3..6 on;
 *  - Init 0xbaac4: NL_SetSlotData 0xb98dc reads every slot's header (FS_isExistDGData, the decrypted DGame
 *    record's first bytes and the 9 byte KGame record), comps 4..6 activated with actions 0 / 2 / 4, comps 7..10
 *    single;
 *  - slot tap (comp 4 / 5 / 6 release 0xb9f3c): menu cursor = slot; with no DGame file on the device the K and
 *    Common records are re-initialised; slots 2 / 3 need the purchase (GameData::GetBuyItem(0, slot - 1)),
 *    otherwise the store is requested (cVar[8] = 0xb, ChangeFrame(2, 0x14)); NL_UseSlot 0xb9ad4: an occupied
 *    slot in new-game mode asks for the overwrite confirmation, otherwise FS_LoadDataType(mode, slot) (0 = new,
 *    1 = continue; an empty slot always starts anew), GameData::InsertBonusItemInInventory and
 *    ChangeFrame(1, 2) (GameFrame);
 *  - NL_DrawSlotData 0xb9448 prints per occupied slot: the room name (CSV 9 row), "<character name>  l  HH:MM:SS
 *    l  level + 1" and the play-time label; PostRender 0xba1dc adds "empty" / "locked" texts for the free slots and the
 *    popup (dim, comps 7..10, message 0x50, labels 0x1f / 0x20).
 *
 * Seam (the frame only calls these): `host.fs`: isExistDGData(slot), loadSlotData(slot) -> the 0x46 decrypted
 * bytes, loadSlotKData(slot) -> the 9 decrypted bytes, loadDataType(mode, slot), initKGameData(),
 * initCommonDGameData(); `host.game`: getBuyItem(type, n), insertBonusItemInInventory(); `host.csv`:
 * roomName(i) (CSV 9, 12 byte rows, name at +4), charName(i) (CSV 3, 24 byte rows, name at +0xc), C strings.
 */

import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';
import { applyRoP4Patch } from '../../../domain/patches/policy.js';

export const NL_SCENE = 14;
export const NL_SND_TAP = 1622; // 0x656
export const NL_SND_ENTER = 1618; // 0x652
export const NL_SEP = [0x20, 0x20, 0x6c, 0x20, 0x20]; // rodata 0xe7460 "  l  " (6 bytes copied with the NUL)

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);

/** UtilMgr::UM_ITOA(v, digits) 0xd292c: zero padded; a value <= 0 prints `digits` zeros. */
export function umItoa(/** @type {any} */ v, /** @type {any} */ digits) {
  if (v > 0) return String(v).padStart(digits, '0');
  return '0'.repeat(digits);
}

const le16 = (/** @type {any} */ b, /** @type {any} */ i) => s16(b[i] | (b[i + 1] << 8)); // UM_ByteToInt16 0xd2818
const le64 = (/** @type {any} */ b, /** @type {any} */ i) => {
  let v = 0n;
  for (let k = 7; k >= 0; k -= 1) v = (v << 8n) | BigInt(b[i + k]);
  return BigInt.asIntN(64, v); // UM_ByteToInt64 0xd279c
};
const i32 = (/** @type {any} */ v) => Number(BigInt.asIntN(32, v));

/** The play time text "HH:MM:SS" of NL_DrawSlotData 0xb963c-0xb9768 (64-bit ms -> s16 hours / minutes / seconds). */
export function playTimeText(/** @type {any} */ ms) {
  const HOUR = 3600000n;
  const MIN = 60000n;
  const hours = s16(Number(BigInt.asIntN(32, ms / HOUR))); // __aeabi_ldivmod 0xe1b60 (signed)
  const rem1 = ms - BigInt(i32(BigInt(hours) * HOUR)); // mul low word, sign-extended (sbc ... asr #31)
  const u = (/** @type {any} */ v) => BigInt.asUintN(64, v);
  const minutes = s16(Number(BigInt.asIntN(32, u(rem1) / MIN))); // __aeabi_uldivmod 0xe1b7c
  const rem2 = rem1 - BigInt(i32(BigInt(minutes) * MIN));
  const seconds = s16(Number(BigInt.asIntN(32, u(rem2) / 1000n)));
  return `${umItoa(hours, 2)}:${umItoa(minutes, 2)}:${umItoa(seconds, 2)}`;
}

const bytesOf = (/** @type {any} */ s) => (typeof s === 'string' ? Array.from(s, (/** @type {any} */ c) => c.charCodeAt(0) & 0xff) : Array.from(s));

/** NL_SetSlotData(tag_Slot*) 0xb98dc (`this` is unused: SelSaveSlotFrame calls it on the NewLoad pointer cGVar[0xd4]). */
export function setSlotData(/** @type {any} */ h, /** @type {any} */ slots) {
  const fs = h.fs;
  for (let k = 0; k < 3; k += 1) {
    const sl = slots[k];
    if (!fs.isExistDGData(k)) { sl.present = 0; continue; }
    const buf = fs.loadSlotData(k);
    const kb = fs.loadSlotKData(k);
    sl.present = 1;
    sl.p2 = le16(buf, 0);
    sl.p4 = buf[2];
    sl.ms = le64(kb, 0);
    sl.pB = buf[0xb];
  }
}

/** NL_DrawSlotData(g, frame, slots, label) 0xb9448: the rows of the occupied slots, positioned by `frame`'s components 4..6. */
export function drawSlotData(/** @type {any} */ h, /** @type {any} */ frame, /** @type {any} */ slots, /** @type {any} */ timeLabel) {
  const t = h.text;
  const W = h.gfx.width;
  for (let k = 0; k < 3; k += 1) {
    const sl = slots[k];
    if (!sl.present) continue;
    const comp = 4 + k;
    t.setOutColorType(2);
    let x = s16(frame.UI_GetComponentPositionX(comp, true));
    let y = s16(frame.UI_GetComponentPositionY(comp, true));
    t.drawOutText(x + 0x5a, y + 0xf, h.csv.roomName(sl.p2));
    const buf = [...bytesOf(h.csv.charName(s8(sl.p4))), ...NL_SEP, ...bytesOf(playTimeText(sl.ms)), ...NL_SEP, ...bytesOf(umItoa(s8(sl.pB) + 1, 1))];
    t.setOutColorType(0);
    x = s16(frame.UI_GetComponentPositionX(comp, true));
    y = s16(frame.UI_GetComponentPositionY(comp, true));
    t.drawOutTextAnchorH(x + 0xa5, y + 0x21, buf, buf.length, 2, W);
    t.drawSDKString(x + 0xa7, y + 0x20, 0xa0, timeLabel, 0, 0, timeLabel.n, 0, 0x260b00, 0x645a4e, 1, 0, 0);
  }
}

export class NewLoad extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.state = 0; // [0x79] (Init: -1)
    this.popup = 0; // [0x7a]
    this.pressed = 0; // [0x7e]
    this.slots = /** @type {any} */ (null); // [0x80]
    this.mode = 0; // [0xa2]
    this.menu = new Menu(); // [0x8c]
  }

  uiInitComponents() { // 0xba9b8
    const h = this.host;
    this.UI_SetComponentActivated(1, true);
    this.UI_SetComponentActivated(2, true);
    this.UI_SetComponentActivated(3, true);
    this.UI_SetComponentActivated(0xb, true);
    const idx = s8(h.cVar.idx);
    if (idx === 0xb) this.UI_SetComponentAction(1, 3, false);
    else if (idx === 0xc) this.UI_SetComponentAction(1, 4, false);
    this.UI_SetComponentAction(2, 0, false);
    this.UI_SetComponentAction(3, 0, false);
    this.setRowCollisions(true);
  }

  setRowCollisions(/** @type {any} */ on) {
    for (let c = 3; c <= 6; c += 1) this.UI_SetComponentCollision(c, on);
  }

  init() { // 0xbaac4
    const h = this.host;
    this.timeLabel = h.strings.get(0x22); // [0x88]
    this.pressed = -1;
    this.state = -1;
    this.mode = s8(h.cVar.lastIdx); // [0xa2] = cVar[7]
    this.menu.setMenu(3, 1, 3);
    this.menu.closeMenu();
    if (!this.slots) this.slots = Array.from({ length: 3 }, () => ({ present: 0, p2: 0, p4: 0, ms: 0n, pB: 0 }));
    this.setSlotData();
    for (let k = 0; k < 3; k += 1) {
      this.UI_SetComponentActivated(4 + k, true);
      this.UI_SetComponentAction(4 + k, s8(2 * k), false);
    }
    for (let c = 7; c <= 10; c += 1) this.UI_SetComponentSingle(c, true);
    this.pressed = -1;
  }

  /** NL_SetSlotData 0xb98dc. */
  setSlotData() { setSlotData(this.host, this.slots); }

  free() { this.setRowCollisions(true); } // 0xb9a8c
  callFrameFree() {} // 0xba1a4 (text chunk 3 and its string)
  returnFrameLoad() {} // 0xba174 (the string is allocated again)
  process() {} // 0xb9428
  keyPressed() {} // 0xb942c
  keyReleased() {} // 0xb9430
  keyProc() {} // 0xb9434
  uiOnSpriteEndFrame() {} // 0xb943c

  touchProc() { // 0xb9cd0
    const h = this.host;
    if (h.touchIsReleaseState() && this.popup) h.touchInitAll();
  }

  /** NL_PopupOnOff(on) 0xb99f8. */
  popupOnOff(/** @type {any} */ on) {
    this.popup = on ? 1 : 0;
    this.setRowCollisions(!on);
  }

  preRender(/** @type {any} */ g) { // 0xba93c
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
    g.fillRectBlend(0, 0, 0x140, 0xf0, 3, 0xff6e685c);
  }

  /** Guard hidden overwrite-popup components (8..10) while popup === 0 (`ROP4-B16`). */
  isHiddenPopupComp(/** @type {any} */ i) {
    return !this.popup && (i === 8 || i === 9 || i === 10);
  }

  onPressedComponent(/** @type {any} */ i) { // 0xb9d88
    if (this.popup && i !== 0xa && i !== 9) return;
    if (this.isHiddenPopupComp(i) && applyRoP4Patch(this.host?.patchPolicy, 'ROP4-B16', 'new-load.hiddenPopupGuard', { comp: i, mode: this.mode })) {
      return;
    }
    switch (i) {
      case 3: case 9: case 0xa: case 0xb: this.UI_SetComponentAction(i, 1, false); this.pressed = i; break;
      case 4: this.UI_SetComponentAction(4, 1, false); this.pressed = 4; break;
      case 5: this.UI_SetComponentAction(5, 3, false); this.pressed = 5; break;
      case 6: this.UI_SetComponentAction(6, 5, false); this.pressed = 6; break;
      default: break;
    }
  }

  onDraggedComponent() { // 0xb9d00
    if (this.pressed === -1) return;
    if (((this.pressed - 4) & 0xffff) <= 2) {
      this.UI_SetComponentAction(4, 0, false);
      this.UI_SetComponentAction(5, 2, false);
      this.UI_SetComponentAction(6, 4, false);
    } else this.UI_SetComponentAction(this.pressed, 0, false);
    this.pressed = -1;
  }

  /** NL_UseSlot(k) 0xb9ad4. */
  useSlot(/** @type {any} */ k) {
    const h = this.host;
    const present = this.slots[k].present;
    if (present) {
      if (this.mode === 0xb) { if (!this.popup) this.popupOnOff(true); return; }
      if (this.mode !== 0xc) return;
      h.fs.loadDataType(1, s8(this.menu.getCurSel()));
    } else {
      if (this.mode !== 0xb && this.mode !== 0xc) return;
      h.fs.loadDataType(0, s8(this.menu.getCurSel()));
    }
    h.game.insertBonusItemInInventory();
    h.changeFrame(1, 2);
  }

  onReleasedComponent(/** @type {any} */ i) { // 0xb9e60
    const h = this.host;
    if (this.popup && i !== 9 && i !== 8 && i !== 0xa) return;
    if (this.isHiddenPopupComp(i) && applyRoP4Patch(h.patchPolicy, 'ROP4-B16', 'new-load.hiddenPopupGuard', { comp: i, mode: this.mode })) {
      return;
    }
    let touch = 0;
    switch (i) {
      case 3: // back (ReturnFrame)
        this.UI_SetComponentAction(3, 0, false);
        h.changeFrame(3, 0xa);
        h.playSound(NL_SND_TAP, 1, 0);
        touch = 1;
        break;
      case 4: case 5: case 6: { // 0xb9f3c
        const k = i - 4;
        this.UI_SetComponentAction(i, s8(2 * k), false);
        this.menu.setCurSel(k);
        let any = false;
        for (let s = 0; s < 3 && !any; s += 1) any = !!h.fs.isExistDGData(s);
        if (!any) { h.fs.initKGameData(); h.fs.initCommonDGameData(); }
        if (i === 4 || (h.game.getBuyItem(0, s16(this.menu.getCurSel() - 1)) & 0xff) !== 0) this.useSlot(k);
        else { h.cVar.c8 = 0xb; h.changeFrame(2, 0x14); } // 0xba148
        h.playSound(NL_SND_TAP, 1, 0);
        touch = 1;
        break;
      }
      case 8: // 0xba01c
        this.popupOnOff(false);
        this.UI_SetComponentAction(8, 0, false);
        h.playSound(NL_SND_ENTER, 1, 0);
        break;
      case 9: // 0xba0d8: overwrite confirmed
        h.fs.loadDataType(0, s8(this.menu.getCurSel()));
        h.game.insertBonusItemInInventory();
        h.changeFrame(1, 2);
        this.UI_SetComponentAction(9, 0, false);
        h.playSound(NL_SND_TAP, 1, 0);
        break;
      case 0xa: // 0xb9ed4
        this.popupOnOff(false);
        this.UI_SetComponentAction(0xa, 0, false);
        h.playSound(NL_SND_TAP, 1, 0);
        break;
      case 0xb: // 0xba0ac
        this.UI_SetComponentAction(0xb, 0, false);
        h.changeFrame(1, 0);
        h.playSound(NL_SND_ENTER, 1, 0);
        touch = 1;
        break;
      default: break;
    }
    if (this.pressed !== -1) this.pressed = -1; // 0xb9f18
    if (touch) h.touchInitAll();
  }

  /** NL_DrawSlotData 0xb9448. */
  drawSlotData() { drawSlotData(this.host, this, this.slots, this.timeLabel); }

  /** The "empty slot" / "locked slot" text of a free row (0xba22c-0xba500). */
  drawFreeSlot(/** @type {any} */ k) {
    const h = this.host;
    const comp = 4 + k;
    const open = k === 0 || (h.game.getBuyItem(0, s16(comp - 5)) & 0xff) !== 0;
    const str = h.strings.get(open ? 0x23 : 0x4f);
    const x = s16(this.UI_GetComponentPositionX(comp, true));
    const y = s16(this.UI_GetComponentPositionY(comp, true));
    h.text.drawSDKString(x + 0x6e, y + 0x19, 0xa0, str, 0, 0, str.n, 1, 0x222222, 0xcbc4ba, 1, 0, 0);
  }

  postRender(/** @type {any} */ g) { // 0xba1dc
    const h = this.host;
    const t = h.text;
    this.drawSlotData();
    for (let k = 0; k < 3; k += 1) if (!this.slots[k].present) this.drawFreeSlot(k);
    if (!this.popup) return;
    g.fillRectArgb(0, 0, g.width, g.height, ((0x96 << 24) | 0) >>> 0); // UM_changeHexColorAlpha(0x96, 0)
    for (let c = 7; c <= 10; c += 1) this.UI_DrawSingleComponent(g, c);
    const msg = h.strings.get(0x50);
    t.setColor(0x260b00);
    t.setOutColor(0x645a4e);
    t.drawSDKString(s16(this.UI_GetComponentPositionX(7, true)) + 0x55, s16(this.UI_GetComponentPositionY(7, true)) + 0x14, 0xa0, msg, 0, 0, msg.n, 1, 0x948b7f, 0x222222, 1, 0, 0);
    const yes = h.strings.get(0x1f);
    const yesDown = this.UI_GetComponentAction(9) !== 0;
    t.drawSDKString(s16(this.UI_GetComponentPositionX(9, true)) + 0x1c, s16(this.UI_GetComponentPositionY(9, true)) + 0xf, 0xa0, yes, 0, 0, yes.n, 1,
      yesDown ? 0x222222 : 0x948b7f, yesDown ? 0xcbc4ba : 0x222222, 1, 0, 0);
    const no = h.strings.get(0x20);
    const noDown = this.UI_GetComponentAction(0xa) !== 0;
    t.drawSDKString(s16(this.UI_GetComponentPositionX(0xa, true)) + 0x20, s16(this.UI_GetComponentPositionY(0xa, true)) + 0xf, 0xa0, no, 0, 0, no.n, 1,
      noDown ? 0x222222 : 0x948b7f, noDown ? 0xcbc4ba : 0x222222, 1, 0, 0);
  }
}

export function createNewLoad(/** @type {any} */ host, /** @type {any} */ id) { return new NewLoad(host, id); }
