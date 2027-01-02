// @ts-check
/**
 * Pack-4 `MenuFrame` (frame id 0, UI scene 12 "12_MAIN"): the main menu behind "touch to start".
 * Ported from `MenuFrame::*` 0xabce4-0xac7d8 and replayed against the shipped frame under
 * Unicorn (tests/rop4-parity-ui-frames.test.js, scenario `menu_*`).
 *
 * Scene 12 components: 0 `bg` (the seven menu rows: its collision frames j = 0..6 are the rows,
 * its sprite action j + 1 is the pressed art), 1 `01_m_bg`, 2 `03_i_btn_back`, 3 / 4
 * `down_chapter2/3` (episode download buttons), 5 / 6 `00_c_popb` / `00_c_popclos` (single).
 *
 *  - Init 0xac4fc: comp 0 activated, comps 5 / 6 single, `Menu` helper SetMenu(7, 1, 7) +
 *    CloseMenu, text chunk 3, state [+0x79] = 1 (SetMFState(0) 0xabd48), episode -1, comps 3 / 4
 *    activated, BigPopup allocated, then BGM: not looping -> PlaySound(1596, -1, 0); looping and
 *    paused -> SM_Resume (0xac5e0-0xac62c);
 *  - onPressedComponent 0xac02c (no popup, state 1): comp 0 -> action = row + 1 (replay = 0),
 *    [+0x7b] = row, pressed comp [+0x84] = 0; comps 3 / 4 -> action 1; any other comp is only
 *    remembered; onDraggedComponent 0xac000 puts the pressed comp back to action 0;
 *  - onReleasedComponent 0xac248: comp 0 -> SelectMenu(row) 0xac0b4; comps 3 / 4 -> action 0 +
 *    GoEpisode (ChangeFrame(2, 0x16) + episode = comp); every path then stops (or pauses, unless
 *    [+0x7b] is 0 / 2) the BGM and plays SoundMgr 1622 once;
 *  - SelectMenu rows: 0 -> ChangeFrame(1, 10) (GameStart); 1 -> CG data present ? (Common record
 *    load, cash data load, ChangeFrame(2, 4)) : popup kind 1 + comp 0 collision off; 2 ->
 *    ChangeFrame(2, 27) (Option); 3 -> ChangeFrame(2, 20) (store); 4 -> [+0x7b] = 4, ChangeFrame(2, 25)
 *    (Help); 5 -> ChangeFrame(2, 24) (Contact); 6 -> [+0x7b] = 6, ChangeFrame(2, 23) (Community);
 *  - CANCEL (0x80000) with state 1 and no popup opens the quit popup (kind 0, text 234);
 *    SelectPop 0xabea8: kind 0 Yes -> MC_knlExit(0), No -> close + comp 0 collision on; kind 1
 *    OK -> close, SM_Resume, PlaySound 1622;
 *  - ReturnFrameLoad 0xac360: text chunk 3 again, paused -> SM_Resume else PlaySound(1596, -1, 0).
 */

import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';
import { BigPopup, POPUP_CONTAINERS, POPUP_DEFS } from '../big-popup.js';

export const MENU_SCENE = 12;
export const MENU_BGM = 1596;
export const MENU_TAP_SND = 1622;
export const MENU_CONTAINERS = ['df1925_0', 'df1926_0', 'df1927_0', 'df1929_0', 'df1930_0', ...POPUP_CONTAINERS];
export const MENU_DEFS = [...POPUP_DEFS];

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);

export class MenuFrame extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.mfState = -1; // [0x79]
    this.rowSel = -1; // [0x7b]
    this.menu = /** @type {any} */ (null); // [0x7c]
    this.pressedComp = 0; // [0x84]
    this.episode = 0; // [0x86]
    this.popup = /** @type {any} */ (null); // [0x88]
    this.popupOn = 0; // [0x8c]
    this.popupKind = 0; // [0x8d]
  }

  init() { // 0xac4fc
    this.UI_SetComponentActivated(0, true);
    this.UI_SetComponentSingle(5, true);
    this.UI_SetComponentSingle(6, true);
    this.menu = new Menu();
    this.menu.setMenu(7, 1, 7);
    this.menu.closeMenu();
    this.mfState = 1; // SetMFState(0) 0xabd48
    this.episode = -1; // SetSelectEpisode(-1)
    this.UI_SetComponentActivated(3, true);
    this.UI_SetComponentActivated(4, true);
    if (!this.popup) this.popup = new BigPopup(this.host);
    this.startBgm();
  }

  /** 0xac5e0-0xac62c: join or start the menu BGM. */
  startBgm() {
    const h = this.host;
    if (!h.isLoopSoundBGM()) h.playSound(MENU_BGM, -1, 0);
    else if (h.isPauseCheck()) h.soundResume();
  }

  free() { // 0xac47c
    this.menu = /** @type {any} */ (null);
    this.popup = /** @type {any} */ (null);
  }

  callFrameFree() {} // 0xac3dc: text chunk 3 freed (no visible state)

  returnFrameLoad() { // 0xac360
    const h = this.host;
    if (h.isPauseCheck()) h.soundResume();
    else h.playSound(MENU_BGM, -1, 0);
  }

  uiInitComponents() {} // 0xabcdc
  process() {} // 0xabce0
  keyReleased() {} // 0xabd40
  keyProc() {} // 0xabd44
  uiOnSpriteEndFrame() {} // 0xabd58

  preRender(/** @type {any} */ g) { // 0xabce4
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
  }

  postRender(/** @type {any} */ g) { // 0xac414
    if (!this.popupOn) return;
    g.fillRectArgb(0, 0, g.width, g.height, ((0x96 << 24) | 0) >>> 0); // UM_changeHexColorAlpha(0x96, 0) 0xd2920
    this.drawPopup(g);
  }

  drawPopup(/** @type {any} */ g) { // 0xabf90
    if (!this.popup) return;
    this.popup.drawPopup(g);
    const r = this.popup.autoClosePopup();
    if (r !== -1) this.selectPop(r);
  }

  /** MenuFrame::InitPopupState(kind) 0xabd6c. */
  initPopupState(/** @type {any} */ kind) {
    this.popupKind = kind;
    const g = this.host.gfx;
    const w2 = (g.width * 0x8000) >>> 16;
    const h2 = (g.height * 0x8000) >>> 16;
    if (kind === 0) this.popup.initPop(w2, h2, kind, -0x14, 0xea, kind, -1, kind);
    else if (kind === 1) this.popup.initPop(w2, h2, 0, -0x1e, 0xcf, kind, -1, 0); // mvn lr,#0x1d = -30 0xabe08
  }

  keyPressed(/** @type {any} */ code) { // 0xabe4c
    if (this.mfState !== 1) return;
    if (this.popupOn) return;
    if (code !== 0x80000) return;
    this.popupOn = 1;
    this.initPopupState(0);
  }

  touchProc() { // 0xac204
    if (this.popupOn && this.popup) {
      const r = this.popup.touchProc();
      if (r !== -1) this.selectPop(r);
    }
  }

  /** MenuFrame::SelectPop(result) 0xabea8. */
  selectPop(/** @type {any} */ result) {
    if (!this.popupOn) return;
    const kind = this.popupKind;
    if (kind === 0) {
      if (result === 0) { // yes: quit
        this.popupOn = 0;
        this.popup.freePop();
        this.host.request('Exit', 0);
      } else { // no
        this.popupOn = 0;
        this.popup.freePop();
        this.UI_SetComponentCollision(0, true);
      }
    } else if (kind === 1 && result === 0) {
      this.UI_SetComponentCollision(0, true);
      this.popupOn = 0;
      this.popup.freePop();
      this.host.soundResume();
      this.host.playSound(MENU_TAP_SND, 1, 0);
    }
  }

  onPressedComponent(/** @type {any} */ i, /** @type {any} */ j) { // 0xac02c
    if (this.popupOn || this.mfState !== 1) return;
    if (i === 0) {
      this.UI_SetComponentAction(i, s8(j + 1), false);
      this.rowSel = j & 0xff;
      this.pressedComp = i;
    } else if (i === 3 || i === 4) {
      this.UI_SetComponentAction(i, this.mfState, false);
      this.pressedComp = i;
    } else this.pressedComp = i;
  }

  onDraggedComponent() { // 0xac000
    if (this.pressedComp === -1) return;
    this.UI_SetComponentAction(this.pressedComp, 0, false);
    this.pressedComp = -1;
  }

  onReleasedComponent(/** @type {any} */ i, /** @type {any} */ j) { // 0xac248
    if (this.popupOn) return;
    const h = this.host;
    let consumed = 0;
    if (i === 0) {
      this.selectMenu(s8(j));
      consumed = 1;
    } else if (i === 3 || i === 4) {
      this.UI_SetComponentAction(i, 0, false);
      this.goEpisode(i);
      this.rowSel = 3; // [[cGVar+0xbc] + 0x7b] = 3 0xac350: cGVar+0xbc is this MenuFrame (CreateFrame stores it)
      consumed = 1;
    }
    if (this.rowSel === 0 || this.rowSel === 2) h.stopSound(); // 0xac29c-0xac2a4
    else h.soundPause(); // 0xac310-0xac318
    h.playSound(MENU_TAP_SND, 1, 0);
    if (this.pressedComp !== -1) this.pressedComp = -1;
    if (consumed) h.touchInitAll();
  }

  goEpisode(/** @type {any} */ i) { // 0xabfd8
    this.host.changeFrame(2, 0x16);
    this.episode = s16(i);
  }

  /** MenuFrame::SelectMenu(row) 0xac0b4. */
  selectMenu(/** @type {any} */ row) {
    const h = this.host;
    switch (row) {
      case 0: h.changeFrame(1, 10); break;
      case 1:
        if (h.fs.isExistCGData()) { // 0xac120
          h.fs.loadCommonDGameData(); // 0xac130
          if (h.fs.isExistCashData()) h.fs.loadCashData(); // 0xac138-0xac1c8
          h.changeFrame(2, 4);
        } else {
          this.popupOn = 1; // SetPopupState(true) 0xac1d8
          this.initPopupState(1);
          this.UI_SetComponentCollision(0, false);
        }
        break;
      case 2: h.changeFrame(2, 0x1b); break;
      case 3: h.cGVar.f7d = 0; h.changeFrame(2, 0x14); break; // [cGVar+0x7d] = 0 0xac170
      case 4: this.rowSel = 4; h.changeFrame(2, 0x19); break;
      case 5: h.changeFrame(2, 0x18); break;
      case 6: this.rowSel = 6; h.changeFrame(2, 0x17); break;
      default: return; // 0xac0ec
    }
    this.UI_SetComponentAction(0, 0, false); // 0xac0fc / 0xac178
  }
}

export function createMenuFrame(/** @type {any} */ host, /** @type {any} */ id) { return new MenuFrame(host, id); }
