// @ts-check
/**
 * Pack-4 `CostumePageBuy` (frame id 19, UI scene 19): the purchase page the costume list (a set with none of parts 1..3 unlocked,
 * cVar+8 = 0x11) and the per-part page (an unowned part, cVar+8 = 0x12) open. Ported from `CostumePageBuy::*` 0x59310-0x5b4a0 and replayed
 * against the shipped frame under Unicorn (tools/rop-audit/rop4-notebook-c-cpu.py scenarios `cb_*`, tests/rop4-parity-notebook-costume.test.js).
 *
 * Fields: [0x3e8] scratch SDKString, [0x3ec] 1 = a whole set is bought / 0 = one part, [0x3ed] set index, [0x3ee] character,
 * [0x3f0] pressed component (s16), [0x3f4] BigPopup, [0x3f8] popup state, [0x3f9] popup flag, [0x3fa] count of the set's missing parts
 * (parts 3, 2, 1 in that order), [0x3fb] index of the part being bought, [0x3fc..0x3fe] their part ids, [0x400] the detail text.
 *
 * The confirm button issues the shipped request pair -
 * `Network::Network_setCashItem(4 * c + 6 + part)` and `Network::Network_Connect(2)` (an in-app billing request, `MX_mtxRequest`
 * 0xb8418) - through `host.network` and waits in popup state 1. The browser's user-approved local service replies asynchronously
 * through MTX_Result_CB and SetBuyPopupState(2), so purchaseDone grants and saves exactly the original selection. The v6 APK has no
 * offline reply. A native no-reply harness still takes the 30 s connection timeout of
 * `Network::Network_checkConnTime` 0xb8ea8 -> `Network_Error` 0xb8468 -> `SetBuyPopupState(3)` 0xb866c (the "purchase failed" popup,
 * OK returns to the costume pages). Every state arm (0..8) is ported and Unicorn-driven by direct calls (`cb*_state*`), the error exit
 * by `cb_neterror` (the native Network_Error) and `cb_timeout` (the native poll over 1200 frames).
 */

import { BaseFrame } from '../frame-controller.js';
import { BigPopup } from '../big-popup.js';
import { COSTUME_LIST_FRAME } from './costume.js';

/** CASH_COSTUME 0xf2f2c: the price in cash of part 0 (the whole set) / 1 / 2 / 3. */
export const CASH_COSTUME = Object.freeze([1000, 500, 200, 300]);

const TEXT_FG = 0xcbc4ba;
const TEXT_BG = 0x222222;
const TEXT_FG_DIM = 0x948b7f;
const CONNECT_TIMEOUT_MS = 0x7530; // Network_checkConnTime 0xb8f14: 30 s

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);

export class CostumePageBuy extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.str = /** @type {any} */ (null); // [0x3e8]
    this.isSet = 0; // [0x3ec]
    this.set = 0; // [0x3ed]
    this.chr = 0; // [0x3ee]
    this.pressed = 0; // [0x3f0]
    this.popup = /** @type {any} */ (null); // [0x3f4]
    this.state = 0; // [0x3f8]
    this.popupFlag = 0; // [0x3f9]
    this.nMissing = 0; // [0x3fa]
    this.idx = 0; // [0x3fb]
    this.missing = [0, 0, 0]; // [0x3fc..0x3fe]
    this.b3ff = 0; // [0x3ff]
    this.text = /** @type {any} */ (null); // [0x400] a CP949 byte string
    this.connectAt = /** @type {any} */ (null); // [net+0xa0]: when the pending purchase request went out (ms)
  }

  uiInitComponents() { this.pressed = -1; } // 0x59318
  keyPressed() {} // 0x59310
  keyReleased() {} // 0x59314
  uiOnSpriteEndFrame() {} // 0x59328
  setPopupFlag(/** @type {any} */ on) { this.popupFlag = on ? 1 : 0; } // 0x5932c
  getPopupFlag() { return this.popupFlag; } // 0x59334
  preRender(/** @type {any} */ g) { g.setColor(0xff000000); g.fillRect(0, 0, g.width, g.height); } // 0x5af08

  /** CostumePageBuy::Init 0x5b038. */
  init() {
    const h = this.host;
    this.str = true;
    if (!this.popup) this.popup = new BigPopup(h);
    h.csvLoad?.([12]);
    h.loadTextChunk?.(6); // UtilMgr::UM_LoadMultiTextChunk(6) 0x5b088
    for (const c of [1, 2, 6]) this.UI_SetComponentActivated(c, true);
    this.UI_SetComponentAction(6, 1, false);
    this.UI_SetComponentAction(1, 8, false);
    for (const c of [7, 8, 0xc, 0xd, 0xe]) this.UI_SetComponentActivated(c, true);
    this.UI_SetComponentSingle(0x12, true);
    this.UI_SetComponentAction(0x12, 0, true);
    this.UI_SetComponentPositionX(0x12, this.UI_GetComponentPositionX(0x12, false));
    this.UI_SetComponentAction(0xc, 0, false);
    const from = s8(h.cVar.c8); // cVar+8: who opened the page
    if (from === 0x11) { // the list page: the set button the player pressed (menu selection + 1) of its character
      const list = h.cGVar.costumeList;
      this.set = ((list.menu.getCurSel() & 0xffff) + 1) & 0xff;
      this.chr = list.cplGetNowChar() & 0xff;
      this.isSet = 1;
      for (const c of [9, 0xa, 0xb]) this.UI_SetComponentActivated(c, true);
    } else if (from === 0x12) { // the per-part page: its highlighted item and character
      const ind = h.cGVar.costumeIndiv;
      this.set = ind.menu.getCurSel() & 0xff;
      this.chr = ind.cpiGetNowChar() & 0xff;
      this.isSet = 0;
    }
    if (this.isSet !== 0) { // 0x5b1ac: the owned parts of the set are shown
      const c = s8(this.chr);
      const set = s8(this.set);
      if (h.game.getHaveCostume(c, set, 3)) this.UI_SetComponentAction(9, 1, false);
      if (h.game.getHaveCostume(c, set, 2)) this.UI_SetComponentAction(0xa, 1, false);
      if (h.game.getHaveCostume(c, set, 1)) this.UI_SetComponentAction(0xb, 1, false);
    }
    this.nMissing = 0; this.idx = 0; this.b3ff = 0;
    this.missing = [0xff, 0xff, 0xff];
    this.text = /** @type {any} */ (null);
    this.setPopupFlag(false);
  }

  free() { // 0x5afb8
    this.str = /** @type {any} */ (null);
    this.popup = /** @type {any} */ (null);
    const h = this.host;
    h.csvFree?.([12]);
    h.freeTextChunk?.(6); // UM_FreeMultiTextChunk(6) 0x5b02c
  }

  resume() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(false); } // 0x5aaa8
  pause() { // 0x5aad8 (Network_Pause 0xb8e78 is a no-op for the cash server: NetCashCheck's table 0xe6d48 is zero)
    const h = this.host;
    if (h.cGVar.f0a !== 0) h.game.playTimePause?.(true);
  }
  process() { // 0x5af50
    const h = this.host;
    if (h.cGVar.f0a !== 0) h.game.checkAndPlaySound?.();
    if (this.getPopupFlag() && this.state === 1) this.checkConnTime();
  }

  /**
   * Network::Network_checkConnTime 0xb8ea8 (the page's Process while the "connecting" popup is up): a request the server has not answered
   * for 0x7530 ms (30 s, 0xb8f14) is a Network_Error. This is the original no-reply fallback; the local service clears connectAt before
   * delivering its successful native callback. With no service attached the page takes that
   * error exit: Network_Error 0xb8468 for the cash server (type 3) on this frame (cVar+7 == 0x13) = SetBuyPopupState(3) 0xb866c.
   */
  checkConnTime() {
    if (this.connectAt === null) return;
    if (this.host.now() - this.connectAt > CONNECT_TIMEOUT_MS) this.networkError();
  }

  /** Network::Network_Error 0xb8468 -> CostumePageBuy::SetBuyPopupState(3) 0xb8670-0xb867c. */
  networkError() {
    this.connectAt = /** @type {any} */ (null);
    this.setBuyPopupState(3);
  }

  touchProc() { // 0x5a8c4
    if (!this.getPopupFlag() || !this.popup) return;
    const r = this.popup.touchProc();
    if (r !== -1) this.selectPop(r);
  }

  /** The price popup text id for a total price in cash (0x59444-0x59b9c; 0 for a price no shipped arm names). */
  static priceText(/** @type {any} */ price) {
    switch (price) {
      case 200: return 0x103;
      case 300: return 0x104;
      case 500: return 0x106;
      case 700: return 0x107;
      case 800: return 0x108;
      case 1000: return 0x109;
      default: return 0;
    }
  }

  /** CSV 12 row (6 * character + set) text of field `f` (+8 / +0xc / +0x10 = the part names) as the detail line 0x59d5c. */
  rowText(/** @type {any} */ field) {
    return this.host.services.costumeRows.text(s8(this.chr) * 6 + s8(this.set), field);
  }

  popupAt(/** @type {any} */ d, /** @type {any} */ textId, /** @type {any} */ mode, /** @type {any} */ g, /** @type {any} */ type) {
    const h = this.host;
    this.popup.initPop(h.screen.w >> 1, h.screen.h >> 1, 0, d, textId, mode, g, type);
  }

  /** CostumePageBuy::SetBuyPopupState(state) 0x5933c. */
  setBuyPopupState(/** @type {any} */ state) {
    const h = this.host;
    this.state = state & 0xff;
    const c = s8(this.chr);
    const set = s8(this.set);
    switch (state) {
      case 0: { // the price question
        let textId;
        if (this.isSet === 0) { // one part: the price of the open tab 0x59894
          const tab = h.cGVar.costumeIndiv.cpiGetTabIdx();
          textId = CostumePageBuy.priceText(CASH_COSTUME[tab] ?? 0);
        } else { // a whole set: the missing parts 3, 2, 1 and their prices 0x59390-0x5943c
          this.nMissing = 0;
          this.missing = [0xff, 0xff, 0xff];
          this.text = /** @type {any} */ (null);
          let price = 0;
          for (let part = 3; part >= 1; part -= 1) {
            if (!h.game.getHaveCostume(c, set, part)) {
              this.missing[s8(this.nMissing)] = part;
              this.nMissing = (this.nMissing + 1) & 0xff;
              price = (price + CASH_COSTUME[part]) & 0xffff;
            }
          }
          textId = this.nMissing === 3 ? 0x109 : CostumePageBuy.priceText(s16(price));
        }
        this.popupAt(-0x32, textId, 0, -1, 1);
        break;
      }
      case 1: this.popupAt(-0x32, -1, 2, -1, 0); break; // the "connecting" popup, no text 0x59534
      case 2: this.purchaseDone(); break;
      case 3: this.purchaseNext(); break;
      case 4: break;
      case 5: this.popupAt(-0x1e, 0x117, 1, -1, 0); break; // 0x597fc
      case 6: this.popupAt(-0x28, 0x118, 1, -1, 0); break; // 0x59830
      case 7: this.popupAt(-0x1e, 0x119, 1, -1, 0); break; // 0x594cc
      case 8: this.popupAt(-0x41, 0x11a, 0, -1, 0); break; // 0x59798
      default: break;
    }
  }

  /** State 2 0x59594: the purchase went through. */
  purchaseDone() {
    const h = this.host;
    const c = s8(this.chr);
    const set = s8(this.set);
    const saved = () => {
      h.fs.saveDataType?.(2); // FS_SaveDataType(2) 0x59640
    };
    if (this.isSet === 0) { // one part 0x599f8
      const tab = h.cGVar.costumeIndiv.cpiGetTabIdx();
      h.game.setHaveCostume(c, set, tab, 1);
      h.cGVar.costumeList.cells[tab] = this.set;
      let part = 1;
      for (;;) { // all three parts owned -> the whole set bit (part 4)
        const have = h.game.getHaveCostume(c, set, part);
        part += 1;
        if (!have) break;
        if (part === 4) { h.game.setHaveCostume(c, set, part, 1); break; }
      }
      saved();
      this.popupAt(-0x14, 0x10e, 1, -1, 0);
      return;
    }
    if (this.nMissing === 3) { // the whole set 0x59ba0
      h.game.setHaveCostume(c, set, 1, 1);
      h.game.setHaveCostume(c, set, 2, 1);
      h.game.setHaveCostume(c, set, 3, 1);
      h.game.setHaveCostume(c, set, 4, 1);
      const list = h.cGVar.costumeList;
      list.cells[1] = this.set; list.cells[2] = this.set; list.cells[3] = this.set;
      saved();
      this.popupAt(-0x14, 0x10e, 1, -1, 0);
      return;
    }
    // some parts: one purchase per missing part 0x595b4
    const part = s8(this.missing[s8(this.idx)]);
    h.game.setHaveCostume(c, set, part, 1);
    h.cGVar.costumeList.cells[part] = this.set;
    this.idx = (this.idx + 1) & 0xff;
    if (this.idx === this.nMissing) { // the last one: SetHaveCostume(part 4, bool = the COUNT r6 0x598f8) - 2 clears the bit (SetBitSwitch tests == 1)
      h.game.setHaveCostume(c, set, 4, this.nMissing);
      saved();
      this.popupAt(-0x14, 0x10e, this.nMissing, -1, 0); // `str r6,[sp,#8]` 0x59960: the mode is the count (2 = a message-only popup)
    } else { // the next part: the next purchase request
      saved();
      this.requestPurchase(4 * s8(this.chr) + 6 + this.missing[s8(this.idx)]);
    }
  }

  /** State 3 0x59688: the purchase did not go through / the next part's confirmation. */
  purchaseNext() {
    const h = this.host;
    if (this.isSet === 0) { this.popupAt(-0x32, 0x10f, 1, -1, 0); return; } // 0x59994
    const n = s8(this.nMissing);
    if (n === 3) { this.popupAt(-0x32, 0x10f, 1, -1, 0); return; } // 0x59cd8
    if (n === 1) { this.popupAt(-0x32, 0x10f, 1, -1, 0); return; } // 0x59b2c (mode = the count 1)
    if (n === 2) {
      if (s8(this.idx) === 0) { this.popupAt(-0x32, 0x10f, 1, -1, 0); return; } // 0x59994
      this.popupAt(-0x46, 0x110, 1, -1, 0); // 0x596c8
      const part = s8(this.missing[s8(this.idx)]);
      if (part === 2) this.text = this.rowText(3); // +0xc
      else if (part === 3) this.text = this.rowText(4); // +0x10
      else if (part === 1) this.text = this.rowText(2); // +8
      void h;
    }
  }

  /** Network::Network_setCashItem(item) + Network_Connect(2), answered by the host's local result adapter. */
  requestPurchase(/** @type {any} */ item) {
    const h = this.host;
    h.network.setCashItem?.(s8(item));
    h.network.connect(2);
    this.connectAt = h.now(); // Network_NetCon 0xb8368: MC_knlCurrentTime stamped into [net+0xa0]
  }

  /** CostumePageBuy::SelectPop(button) 0x59db4. */
  selectPop(/** @type {any} */ btn) {
    const h = this.host;
    const st = this.state;
    if (st > 8) return;
    if ((1 << st) & 0xec) { // states 2, 3, 5, 6, 7: any answer closes the page
      if (btn !== 0) return;
      h.changeFrame(3, COSTUME_LIST_FRAME);
      return;
    }
    if (st === 8) { // 0x59e84
      if (btn !== 0) h.changeFrame(3, COSTUME_LIST_FRAME);
      else this.setBuyPopupState(0);
      return;
    }
    if (st === 0) {
      if (btn !== 0) { h.changeFrame(3, COSTUME_LIST_FRAME); return; }
      this.setBuyPopupState(1);
      if (this.isSet === 0) { // 0x59eb4
        this.requestPurchase(((this.chr << 2) & 0xff) + 6 + h.cGVar.costumeIndiv.cpiGetTabIdx());
      } else if (this.nMissing === 3) this.requestPurchase(((this.chr << 2) + 6) & 0xff); // the whole set 0x59e94
      else this.requestPurchase(4 * this.chr + 6 + this.missing[s8(this.idx)]); // 0x59e3c
    }
  }

  postRender(/** @type {any} */ g) { // 0x5ab44
    const h = this.host;
    if (this.UI_GetComponentAction(1) !== 8) return;
    if (this.isSet === 0) this.drawEachCostume(g); else this.drawBuyCostumeSet(g);
    if (this.getPopupFlag()) {
      g.fillRectArgb(0, 0, g.width, g.height, (0x96 << 24) >>> 0); // UM_changeHexColorAlpha(0x96, 0) 0x5abb0
      this.drawPopup(g);
      if (this.state === 1) this.UI_DrawSingleComponent(g, 0x12);
      return;
    }
    const t = h.text;
    const w2 = g.width >> 1;
    const h2 = g.height >> 1;
    const s1e = h.strings.get(0x1e);
    t.drawSDKString(w2 + 3, h2 + 0x2a, 0xa0, s1e, 0, 0, s1e.n, 1, TEXT_BG, TEXT_FG_DIM, 1, 0, 0);
    const yes = h.strings.get(0x1f);
    if (this.UI_GetComponentAction(0xc) & 0xff) t.drawSDKString(w2 - 0x1f, h2 + 0x58, 0xa0, yes, 0, 0, yes.n, 0, TEXT_BG, TEXT_FG, 1, 0, 0);
    else t.drawSDKString(w2 - 0x1f, h2 + 0x58, 0xa0, yes, 0, 0, yes.n, 0, TEXT_FG_DIM, TEXT_BG, 1, 0, 0);
    const no = h.strings.get(0x20);
    if (this.UI_GetComponentAction(0xd) & 0xff) t.drawSDKString(w2 + 0x27, h2 + 0x58, 0xa0, no, 0, 0, no.n, 1, TEXT_BG, TEXT_FG, 1, 0, 0);
    else t.drawSDKString(w2 + 0x27, h2 + 0x58, 0xa0, no, 0, 0, no.n, 1, TEXT_FG_DIM, TEXT_BG, 1, 0, 0);
    this.UI_DrawSingleComponent(g, 3);
  }

  /** CostumePageBuy::DrawPopup 0x59ef0. */
  drawPopup(/** @type {any} */ g) {
    const h = this.host;
    if (!this.popup) return;
    this.popup.drawPopup(g);
    if (this.state === 3 && this.text) {
      h.text.setColor(TEXT_FG);
      h.text.setOutColor(TEXT_BG);
      h.text.drawOutTextAnchorH(g.width >> 1, (g.height >> 1) + 0xd, this.text, this.text.length, 1, g.width);
    }
    const r = this.popup.autoClosePopup();
    if (r !== -1) this.selectPop(r);
  }

  /** CostumePageBuy::DrawEachCostume 0x5a618 (one part: the item's name and the part name). */
  drawEachCostume(/** @type {any} */ g) {
    const h = this.host;
    const t = h.text;
    const w2 = g.width >> 1;
    const h2 = g.height >> 1;
    const title = h.strings.get(0x1d);
    t.drawSDKString(w2 - 0x67, h2 - 0x46, 0xa0, title, 0, 0, title.n, 0, TEXT_FG, TEXT_BG, 1, 0, 0);
    const ind = h.cGVar.costumeIndiv;
    const tab = ind.cpiGetTabIdx();
    const row = (ind.cpiGetNowChar() & 0xff) * 6 + ind.menu.getCurSel();
    // tab 1: +8 / id 0x28, tab 3: +0x10 / id 0x26, tab 2: +0xc / id 0x25 (anything else: unset locals of the shipped code)
    const partInfo = /** @type {any} */ ({ 1: [2, 0x28], 3: [4, 0x26], 2: [3, 0x25] })[tab];
    const field = partInfo ? partInfo[0] : 2;
    const sid = partInfo ? partInfo[1] : 0x25;
    const name = h.services.costumeRows.text(row, field);
    t.setColor(TEXT_BG);
    t.setOutColor(TEXT_FG);
    t.drawOutTextAnchorH(w2 - 0x46, h2 - 2, name, name.length, 0, g.width);
    const part = h.strings.get(sid);
    t.drawSDKString(w2 + 0x31, h2 - 2, 0xa0, part, 0, 0, part.n, 1, TEXT_BG, TEXT_FG, 1, 0, 0);
  }

  /** CostumePageBuy::DrawBuyCostumeSet 0x59fe4 (a set: its name, the three part names and the owned marks). */
  drawBuyCostumeSet(/** @type {any} */ g) {
    const h = this.host;
    const t = h.text;
    const rows = h.services.costumeRows;
    const w2 = g.width >> 1;
    const h2 = g.height >> 1;
    const c = s8(this.chr);
    const set = s8(this.set);
    const row = c * 6 + set;
    const setName = rows.text(row, 1);
    t.setColor(TEXT_FG);
    t.setOutColor(TEXT_BG);
    t.drawOutTextAnchorH(w2 - 0x67, h2 - 0x46, setName, setName.length, 0, g.width);
    // part 3 (head: +0x10) at y -0x18, part 2 (accessory: +0xc) at y -2, part 1 (body: +8) at y +0x13: the part name, then its mark
    // (string 0x24 when owned, else 0x26 / 0x25 / 0x28 for part 3 / 2 / 1) 0x5a0e0-0x5a600
    for (const [p, field, y, missing] of [[3, 4, -0x18, 0x26], [2, 3, -2, 0x25], [1, 2, 0x13, 0x28]]) {
      const name = rows.text(row, field);
      t.setColor(TEXT_FG);
      t.setOutColor(TEXT_BG);
      t.drawOutTextAnchorH(w2 - 0x46, h2 + y, name, name.length, 0, g.width);
      const have = h.game.getHaveCostume(c, set, p);
      const m = h.strings.get(have ? 0x24 : missing);
      t.drawSDKString(w2 + 0x31, h2 + y, 0xa0, m, 0, 0, m.n, 1, TEXT_BG, have ? TEXT_FG_DIM : TEXT_FG, 1, 0, 0);
    }
  }

  onPressedComponent(/** @type {any} */ i) { // 0x5a938
    if (this.getPopupFlag()) return;
    if (i < 0 || i > 0xe) return;
    if ((1 << i) & 0x7008) { // comps 3, 12, 13, 14
      this.UI_SetComponentAction(i, 1, false);
      this.pressed = i;
    }
  }

  onDraggedComponent() { // 0x5a908
    const p = s16(this.pressed);
    if (p === -1) return;
    this.UI_SetComponentAction(p, 0, false);
    this.pressed = -1;
  }

  /** CostumePageBuy::onReleasedComponent 0x5a994. */
  onReleasedComponent(/** @type {any} */ i) {
    const h = this.host;
    if (this.getPopupFlag() !== 0) return;
    const k = i - 3;
    let touch = 0;
    if (k >= 0 && k <= 11) {
      if (k === 0 || k === 10) { // comps 3 / 13: back to the costume list
        this.UI_SetComponentAction(i, 0, false);
        h.changeFrame(3, COSTUME_LIST_FRAME);
        touch = 1;
      } else if (k === 9) { // comp 12: the buy button
        this.setPopupFlag(true);
        this.setBuyPopupState(0);
        this.UI_SetComponentActivated(0xc, false);
        this.UI_SetComponentActivated(0xd, false);
        touch = 1;
      } else if (k === 11) { // comp 14: home
        this.UI_SetComponentAction(0xe, 0, false);
        h.changeFrame(4, 2);
        touch = 1;
      }
    }
    if (s16(this.pressed) !== -1) this.pressed = -1;
    if (touch !== 0) h.touchInitAll();
  }
}

export function createCostumePageBuy(/** @type {any} */ host, /** @type {any} */ id) {
  const f = new CostumePageBuy(host, id);
  host.cGVar.costumeBuy = f; // 0x98484 (cGVar+0xf8)
  return f;
}
