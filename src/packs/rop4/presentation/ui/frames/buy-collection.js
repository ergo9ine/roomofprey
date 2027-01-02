// @ts-check
/** Pack-4 BuyCollection: frames 20/21/22, UI scene 16 (SAVE SLOT_KEY).
 * Native BuyCollection 0x4b5f8..0x4e178; one class, three catalogues.
 * Billing grants/save belong to Network_SetBuyComp, never to this presenter.
 */
import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';
import { BigPopup } from '../big-popup.js';
import { getActiveRoP4PatchPolicy } from '../../../domain/patches/policy.js';

/** CASH_PRICE 0xf2f18, nine signed shorts. */
export const CASH_PRICE = Object.freeze([
  Object.freeze([500, 800, 1000]),
  Object.freeze([800, 800, 1200]),
  Object.freeze([2000, 2000, 2000]),
]);
const TABS = [4, 5, 25];
const PANELS = [6, 7, 15];
const NAMES = [0x30, 0x3d, 0x44];
const INFO = [0x2f, 0x3c, 0x43];
const DETAIL = [0x33, 0x40, 0x47];
const ROW_Y = [-53, -27, -1]; // 0xe4a88, signed bytes
const PRICE_TEXT = new Map([[400, 0x27], [500, 0x28], [800, 0x29], [1000, 0x2a], [1200, 0x2b], [1500, 0x2c], [2000, 0x2d], [3000, 0x2e]]);
const CONFIRM_TEXT = new Map([[200, 0x103], [300, 0x104], [400, 0x105], [500, 0x106], [800, 0x108], [1000, 0x109], [1200, 0x10a], [1500, 0x10b], [2000, 0x10c], [3000, 0x10d]]);

/** Preserve SDKString encoding; server char* bytes are CP949, adapter strings are UTF-16. */
function messageString(/** @type {any} */ message) {
  if (message?.hex !== undefined) return message;
  let bytes = typeof message === 'string'
    ? Array.from({ length: message.length }, (/** @type {any} */ _, /** @type {any} */ i) => message.charCodeAt(i)).flatMap(/** @type {any} */ n => [n & 255, n >> 8])
    : Array.from(message);
  if (typeof message !== 'string') {
    const nul = bytes.indexOf(0);
    bytes = bytes.slice(0, Math.min(nul < 0 ? bytes.length : nul, 1000)); // GetTextSize 0x7bd94
  }
  return { id: null, enc: typeof message === 'string' ? 0 : 0x41,
    n: typeof message === 'string' ? message.length : bytes.length,
    hex: bytes.map(/** @type {any} */ n => n.toString(16).padStart(2, '0')).join('') };
}

export class BuyCollection extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) { // 0x4e070
    super(host, id);
    this.state = id - 20; // +0x90: slots / bonus / episodes
    this.selectedTab = TABS[this.state]; // +0x91
    this.menu = new Menu(); // +0x8c
    this.popup = new BigPopup(host); // +0x98
    this.popupState = -1; // +0x9c
    this.popupFlag = false;
    this.patchFlag = false; // +0x93, independent of popup state
    this.slotSelected = false; // BaseFrame+0x78
    this.slotFlags = [0, 0, 0]; // native iCheckBuySlot
    this.pressed = -1;
    this.embeddedPopup = false; // +0x92
    this.popupMessage = /** @type {any} */ (null); // +0xa0
    this.price = 0; this.priceText = 0; // +0xa4/+0xa6
    this.retryEpisode = 0; // +0x9d
    this.infoText = /** @type {any} */ (null);
    this.connectAt = /** @type {any} */ (null);
    this.requestKind = /** @type {any} */ (null);
    this.episodeResult = /** @type {any} */ (null);
  }

  init() { // 0x4dd24
    const h = this.host;
    h.loadTextChunk?.(3); h.loadTextChunk?.(6);
    this.menu.setMenu(3, 1, 3); this.menu.closeMenu();
    for (const i of [1, 2, 4]) this.UI_SetComponentActivated(i, true);
    if (h.cVar.c8 !== 11 && h.cVar.c8 !== 12 && !h.cGVar.f0a) {
      for (const i of [5, 6, 25, 27]) this.UI_SetComponentActivated(i, true);
    }
    this.UI_SetComponentSingle(26, true);
    this.UI_SetComponentAction(26, 1, true);
    this.loadingPosition = { x: this.UI_GetComponentPositionX(26, false), y: this.UI_GetComponentPositionY(26, false) };
    this.UI_SetComponentPositionX(26, this.loadingPosition.x - 10);
    this.UI_SetComponentPositionY(26, this.loadingPosition.y + 10);
    this.setBCFState(this.state);
  }

  free() { // 0x4dc54
    this.host.freeTextChunk?.(3); this.host.freeTextChunk?.(6);
    this.popup.freePop(); this.infoText = /** @type {any} */ (null); this.popupMessage = /** @type {any} */ (null);
    if (this.host.cGVar.buyCollection === this) this.host.cGVar.buyCollection = null;
  }
  callFrameFree() { this.host.freeTextChunk?.(3); } // 0x4b76c
  returnFrameLoad() { this.host.loadTextChunk?.(3); } // 0x4b73c
  keyPressed() {} // 0x4b644
  keyReleased() {} // 0x4b648
  preRender(/** @type {any} */ g) { g.setColor(0xff000000); g.fillRect(0, 0, g.width, g.height); } // 0x4b5f8

  setBCFState(/** @type {any} */ state) { // 0x4d610: native layout uses the frame id and selected tab
    if (state >= 0 && state <= 2) {
      if (this.host.options[10] === 1 && !this.host.cGVar.f7d) this.UI_SetComponentAction(1, 13, false);
      else this.showShell();
      for (const i of [18, 19]) {
        this.UI_SetComponentActivated(i, false); this.UI_SetComponentAction(i, 0, false);
      }
    }
    this.state = state & 255;
  }
  getBCFState() { return this.state; } // 0x4b650
  setPopupFlag(/** @type {any} */ on) { this.popupFlag = !!on; } // 0x4b668
  getPopupFlag() { return this.popupFlag; } // 0x4b670

  showShell() {
    this.slotListInit();
    // Native SlotListInit 0x4d230 leaves component 3 inactive; 22 is the catalogue close.
  }

  slotListInit() { // 0x4d230
    for (const i of [4, 5, 6, 25]) this.UI_SetComponentAction(i, 0, false);
    this.UI_SetComponentAction(TABS[this.id - 20], 1, false);
    this.UI_SetComponentAction(1, PANELS[this.id - 20], false);
    for (const i of [7, 9, 10, 11, 14, 15, 16, 22]) this.UI_SetComponentActivated(i, true);
    this.UI_SetComponentSingle(20, false); this.UI_SetComponentSingle(21, false);
    this.slotState();
    // MenuFrame::Get/SetSelectEpisode 0xabd38/0xabd30. During Init, the
    // manager still points to the caller; after the slide it is this.prev.
    if (this.id === 22 && this.host.cVar.c8 === 0) {
      let menuFrame = this.host.frame;
      while (menuFrame && menuFrame.id !== 0) menuFrame = menuFrame.prev;
      if (menuFrame && menuFrame.episode !== -1 && menuFrame.episode !== undefined) {
        if (menuFrame.episode === 3) this.menu.setCurSel(0);
        else if (menuFrame.episode === 4) this.menu.setCurSel(this.host.game?.getBuyItem(2, 0) ? 1 : 2);
        const row = this.menu.cur;
        this.UI_SetComponentAction(9 + row, 1, false);
        this.UI_SetComponentAction(14 + row, 1, false);
        this.setSlotInfo(this.selectedTab, row);
        this.slotSelected = true;
        menuFrame.episode = -1;
      }
    }
  }

  slotState() { // 0x4caf4: availability is separate from purchased bits
    const type = TABS.indexOf(this.selectedTab);
    if (type < 0) return;
    const first = !!this.host.game?.getBuyItem(type, 0);
    const second = !!this.host.game?.getBuyItem(type, 1);
    const count = Number(first) + Number(second);
    if (count === 2) this.slotFlags = [2, 2, 2];
    else if (count === 0) this.slotFlags = type === 1 ? [0, 0, 0] : [0, 1, 0];
    else this.slotFlags = type === 0 || first ? [2, 0, 1] : [0, 2, 1];
    for (let i = 0; i < 3; i += 1) {
      this.UI_SetComponentAction(9 + i, this.slotFlags[i] ? 2 : 0, false);
      this.UI_SetComponentAction(14 + i, this.slotFlags[i] ? 1 : 0, false);
    }
  }

  setSlotInfo(/** @type {any} */ tab, /** @type {any} */ row) { // 0x4c3c4
    const type = TABS.indexOf(tab);
    if (type >= 0) this.infoText = this.host.strings.get(DETAIL[type] + row);
  }

  selectSlot(/** @type {any} */ component) { // 0x4c3f4; release sets +0x78 after this routine
    if (component < 9 || component > 11 || this.slotFlags[component - 9]) return;
    let start = 8;
    while (start <= 12 && !this.UI_GetComponentActivated(start)) start += 1;
    const row = component - start;
    if (this.menu.cur % 3 === row && this.slotSelected) {
      if (this.popupFlag) return;
      if (this.state <= 2) this.setPopupState(0);
      this.setPopupFlag(true);
      this.host.playSound(0x656, 1, 0);
      return;
    }
    this.menu.setCurSel(row);
    this.setSlotInfo(this.selectedTab, this.menu.cur);
    for (let i = 0; i < 3; i += 1) {
      if (this.UI_GetComponentAction(start + i) !== 2) {
        this.UI_SetComponentAction(start + i, 0, false);
        this.UI_SetComponentAction(start + i + 5, 0, false);
      }
    }
    this.UI_SetComponentAction(start + this.menu.cur, 1, false);
    this.UI_SetComponentAction(start + this.menu.cur + 5, 1, false);
    this.host.playSound(0x66a, 1, 0);
  }

  drawSlotText(/** @type {any} */ g) { // 0x4c634: price BEFORE name, SDKString throughout
    const h = this.host; const cx = g.width >> 1; const cy = g.height >> 1;
    for (let i = 0; i < 3; i += 1) {
      const flag = this.slotFlags[i];
      const price = flag === 1 ? 0x36 : flag === 2 ? 0x37 : PRICE_TEXT.get(CASH_PRICE[this.state][i]);
      const fg = flag ? 0x260b00 : 0xcbc4ba; const bg = flag ? 0x645a4e : 0x222222;
      const y = cy + ROW_Y[i];
      this.drawText(cx + 45, y, 200, h.strings.get(price), 1, fg, bg);
      this.drawText(cx - 95, y, 200, h.strings.get(NAMES[this.state] + i), 0, fg, bg);
    }
    const info = this.slotSelected ? this.infoText : h.strings.get(INFO[this.id - 20]);
    if (info) this.drawText(cx - 98, cy + 62, this.slotSelected ? 220 : 200, info, 0, 0xcbc4ba, 0x222222);
  }

  drawText(/** @type {any[]} */ ...args) {
    const [x, y, width, str, mode, fg, bg] = args;
    this.host.text.drawSDKString(x, y, width, str, 0, 0, str.n, mode, fg, bg, 1, 0, 0);
  }

  popupAt(/** @type {any} */ d, /** @type {any} */ text, /** @type {any} */ mode, /** @type {any} */ type = 0) {
    this.popup.initPop(this.host.screen.w >> 1, this.host.screen.h >> 1, 0, d, text, mode, -1, type);
  }

  setPopupState(/** @type {any} */ state, /** @type {any} */ message = null) { // 0x4b7c4; does not change popupFlag
    this.popupState = state;
    switch (state) {
      case 0:
        this.price = CASH_PRICE[this.state]?.[this.menu.cur] ?? this.price;
        this.priceText = CONFIRM_TEXT.get(this.price) ?? this.priceText;
        this.popupAt(-50, this.priceText, 0, 1); break;
      case 1: this.popupAt(-40, -1, 2); break;
      case 2: this.patchFlag = false; this.popupAt(-30, 0x10e, 1); break;
      case 3: this.patchFlag = false; this.popupAt(-40, 0x39, 0); break;
      case 4:
        this.patchFlag = true;
        if (this.menu.cur === 0 || this.menu.cur === 2) this.requestPatch(1);
        else if (this.menu.cur === 1) this.requestPatch(2);
        break;
      case 5: this.popupMessage = message === 0 ? null : message; this.popupAt(-40, -1, 1); break;
      case 6: this.popupAt(-50, 0x3a, 0); break;
      case 7: this.popupAt(-40, 0x3b, 1); break;
      case 8: this.popupAt(-40, 0xcf, 1); break;
      case 9: this.patchFlag = false; this.popupAt(-30, 0x117, 1); break;
      case 10: this.patchFlag = false; this.popupAt(-40, 0x118, 1); break;
      case 11: this.patchFlag = false; this.popupAt(-30, 0x119, 1); break;
      case 12: this.popupAt(-65, 0x11a, 0); break;
      default: break;
    }
  }

  purchaseRequest() { // 0x4c2f4: setters/connect, then connecting art
    if (this.state <= 2) {
      this.requestKind = 2; this.connectAt = this.host.now();
      this.host.network.setCashItem(this.menu.cur + [0, 3, 42][this.state]);
      this.pendingPromise = this.host.network.connect(2, this);
    }
    this.setPopupState(1);
  }

  requestPatch(/** @type {any} */ episode) { // Patch_InitPatchNetwork 0xb66cc then Network_Connect(5)
    this.requestKind = 5; this.connectAt = this.host.now();
    this.host.network.patchInit(episode);
    this.pendingPromise = this.host.network.connect(5, this);
  }

  setBuyComp(/** @type {any} */ item, /** @type {any} */ success, /** @type {any} */ failureState) { // 0x4bd9c; no grants here
    this.connectAt = /** @type {any} */ (null);
    if (!success) this.setPopupState(failureState);
    else if ((item >= 0 && item <= 5) || item === 43) this.setPopupState(2);
    else if (item === 42 || item === 44) this.setPopupState(4);
  }

  episodePatchResult(/** @type {any} */ episode, /** @type {any} */ status, /** @type {any} */ message = null) { // 0x4bec4
    this.episodeResult = { episode, status, message };
    this.connectAt = /** @type {any} */ (null);
    if (status === 0) {
      if (this.menu.cur === 0 || this.menu.cur === 1) this.setPopupState(2);
      else if (this.menu.cur === 2 && episode === 1) this.requestPatch(2);
      else if (this.menu.cur === 2 && episode === 2) this.setPopupState(2);
    } else if (status === 51) this.setPopupState(7);
    else if (status === 1 || status === 101 || (status >= 103 && status <= 107)) {
      this.retryEpisode = episode;
      this.setPopupState(message !== null && message !== 0 ? 5 : 6, message);
    }
  }

  /** PORT_POLICY (ROP4-D02): Patch_Result(50) targets EventMgr natively, not this catalogue.
   * Already bundled content uses the native status0 arm in patched mode; strict-original passes raw status.
   */
  patchResult(/** @type {any} */ status, /** @type {any} */ message = null, /** @type {any} */ episode = 0) {
    this.latestResult = { status, message, episode, alreadyLatest: status === 50 };
    const active = this.host?.patchPolicy ?? getActiveRoP4PatchPolicy();
    const remap = status === 50 && active.isEnabled('ROP4-D02');
    if (remap) active.patchFired({ id: 'ROP4-D02', site: 'buy-collection.patchResult', detail: { episode, status } });
    this.episodePatchResult(episode, remap ? 0 : status, message);
  }

  netFreePopup() { this.popup.freePop(); this.setPopupFlag(false); } // 0x4b7a4

  selectPop(/** @type {any} */ choice) { // 0x4cfa4: state-specific confirmation/acknowledgement
    switch (this.popupState) {
      case 0: case 3:
        if (choice === 0) this.purchaseRequest();
        else if (choice === 1) this.netFreePopup();
        break;
      case 2: if (choice === 0) { this.slotState(); this.netFreePopup(); } break;
      case 5:
        this.patchFlag = false;
        if (choice === 0) { this.popupMessage = /** @type {any} */ (null); this.setPopupState(6); }
        break;
      case 6:
        if (choice === 0) { this.patchFlag = true; this.requestPatch(this.retryEpisode); this.setPopupState(1); }
        else this.netFreePopup();
        break;
      case 7: this.patchFlag = false; if (choice === 0) this.netFreePopup(); break;
      case 8: if (choice === 0) this.netFreePopup(); break;
      case 9: case 10: case 11: this.netFreePopup(); break;
      case 12: if (choice === 0) this.setPopupState(0); else if (choice === 1) this.netFreePopup(); break;
      default: break; // connecting 1 / version check 4 have no button action
    }
  }

  touchProc() { // 0x4d108
    if (!this.popupFlag) return;
    const choice = this.popup.touchProc();
    if (choice !== -1) this.selectPop(choice);
  }

  process() { // 0x4dbd4; deferred local patch replies replace socket packet pumping
    if (this.patchFlag) this.host.network.patchProcess?.();
    if (this.popupState === 1) this.host.network.checkConnTime();
    if (this.host.cGVar.f0a) this.host.game?.checkAndPlaySound?.();
  }

  drawPopup(/** @type {any} */ g) { // 0x4d14c
    this.popup.drawPopup(g);
    if (this.popupMessage !== null) {
      this.host.text.setColor(0xcbc4ba); this.host.text.setOutColor(0x222222);
      this.drawText(g.width >> 1, (g.height >> 1) - 30, g.width, messageString(this.popupMessage), 1, 0xcbc4ba, 0x222222);
    }
    const choice = this.popup.autoClosePopup();
    if (choice !== -1) this.selectPop(choice);
  }

  postRender(/** @type {any} */ g) { // 0x4dadc: list, dimming, modal, then loading sprite
    if (this.state <= 2 && PANELS.includes(this.UI_GetComponentAction(1))) this.drawSlotText(g);
    if (!this.popupFlag) return;
    g.fillRectArgb(0, 0, g.width, g.height, 0x96000000);
    this.drawPopup(g);
    if (this.popupState === 1 || this.patchFlag) this.UI_DrawSingleComponent(g, 26);
  }

  restoreLoadingPosition() {
    if (!this.loadingPosition) return;
    this.UI_SetComponentPositionX(26, this.loadingPosition.x);
    this.UI_SetComponentPositionY(26, this.loadingPosition.y);
  }

  changeTab(/** @type {any} */ component) { // 0x4c134, same-page tab is a no-op
    this.restoreLoadingPosition();
    if (component === 6) {
      if (this.host.fs?.isExistCGData()) {
        this.host.fs.loadCommonDGameData();
        this.selectedTab = 6; this.host.changeFrame(5, 16);
      } else {
        this.setPopupFlag(true); this.setPopupState(8);
        this.UI_SetComponentSingle(20, true); this.UI_SetComponentSingle(21, true);
      }
      return;
    }
    const frame = new Map([[4, 20], [5, 21], [25, 22], [27, 29]]).get(component);
    if (frame === undefined || (component !== 27 && frame === this.id)) return;
    this.selectedTab = component;
    this.host.changeFrame(5, frame);
  }

  checkCostumeMove() { // 0x4bfe0, retained native no-common-record presentation
    if (this.host.fs?.isExistCGData()) {
      this.host.fs.loadCommonDGameData(); this.selectedTab = 6; this.host.changeFrame(5, 16);
    } else {
      this.changeTab(6);
      this.UI_SetComponentAction(1, 8, false);
      for (const i of [4, 5, 25]) this.UI_SetComponentAction(i, 0, false);
      this.UI_SetComponentAction(6, 1, false);
      for (const i of [9, 10, 11, 14, 15, 16]) this.UI_SetComponentCollision(i, false);
    }
  }

  returnToCaller() { // 0x4d720/0x4d820
    const caller = this.host.cVar.c8;
    this.host.changeFrame(3, caller === 11 || caller === 12 ? caller : 0);
  }

  closePage() { // 0x4d6c4: detail return is distinct from catalogue return
    this.restoreLoadingPosition();
    if (this.state > 2) {
      for (let i = 7; i <= 17; i += 1) this.UI_SetComponentActivated(i, false);
      this.UI_SetComponentActivated(3, false); this.UI_SetComponentActivated(22, true);
      const state = TABS.indexOf(this.selectedTab);
      if (state >= 0) this.setBCFState(state);
    } else if (this.host.options[10] === 1) {
      for (const i of [3, 4, 5, 6, 25, 27, 7, 8, 9, 10, 11, 12, 22, 13, 14, 15, 16, 17]) this.UI_SetComponentActivated(i, false);
      this.UI_SetComponentAction(1, 14, false);
    } else this.returnToCaller();
  }

  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ action) { // 0x4d528
    if (i === 1 && action === 13) { this.showShell(); this.host.cGVar.f7d = 1; }
    else if (i === 1 && action === 14) { this.restoreLoadingPosition(); this.returnToCaller(); }
    else if ((i === 1 || i === 3) && action === 1) this.UI_SetComponentAction(3, 0, false);
  }

  onPressedComponent(/** @type {any} */ i) { // 0x4b6c0
    if (this.popupFlag) return;
    this.pressed = i;
    if ([3, 18, 19, 21, 22].includes(i) && (!this.embeddedPopup || i === 21)) this.UI_SetComponentAction(i, 1, false);
  }
  onDraggedComponent() { // 0x4b678
    if (this.pressed !== -1) this.UI_SetComponentAction(this.pressed, 0, false);
    this.pressed = -1;
  }
  onReleasedComponent(/** @type {any} */ i) { // 0x4d9a4: release itself dispatches, no invented press gate
    if (this.popupFlag) return;
    if ([4, 5, 6, 25, 27].includes(i)) {
      this.changeTab(i); this.host.playSound(0x66a, 1, 0);
    } else if (i === 3 || i === 22) {
      this.closePage(); this.UI_SetComponentAction(i, 0, false);
      this.host.cGVar.f7d = 0; this.slotSelected = true;
      this.host.playSound(0x652, 1, 0);
    } else if (i >= 9 && i <= 11) {
      this.selectSlot(i); this.slotSelected = true;
    } else return;
    this.host.touchInitAll();
  }
}

export function createBuyCollection(/** @type {any} */ host, /** @type {any} */ id) {
  const frame = new BuyCollection(host, id);
  host.cGVar.buyCollection = frame; // CreateFrame 0x98438: cGVar+0x118
  return frame;
}
