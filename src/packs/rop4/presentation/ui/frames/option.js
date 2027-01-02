// @ts-check
/**
 * Pack-4 `Option` (frame id 27, UI scene 15 "15_OPTION"): the settings screen behind main-menu row 2 and the in-game
 * system menu. Ported from `Option::*` 0xbdbc4-0xc0000 and replayed against the shipped frame under Unicorn
 * (tests/rop4-parity-ui-option.test.js, scenarios `opt_*`).
 *
 * Fields: [0x7a] pressed component (short, ctor 0), [0x7c] page (s8: 0 main list, 1 sound, 2 vibration, 3 graphic, 4 screen,
 * 5 speed, 6 update, 7 data save), [0x7e] remembered list cursor, [0x80] "a row is selected" byte, [0x81] popup shown,
 * [0x84] the text string, [0x88] BigPopup, [0x8c] / [0x8e] the title / description text ids of the highlighted row,
 * [0x90..0x9a] the working copy of the 11 option bytes (cVar[0x12..0x1c]; 0 level, 1 BGM, 2 SFX, 3 vibration, 4 breathing,
 * 5 particles, 6 map animation, 7 screen flip, 8 speed 0..4, 9 text scroll, 10 menu effect), [0x9b] popup kind (SetUpdateState
 * argument), [0x9c] 0x200 byte message buffer, [0x29c] Menu (3 columns, 2 per row, 6 rows from the title; 2 / 2 / 5 inside
 * a running game: `cGVar[0xa]` is set by GameFrame::Init and cleared by GameFrame::Free).
 *
 *  - Init 0xbfca8: Menu + String + BigPopup, text chunks 3 and 6, comps 1 / 2 activated, comp 0x19 single (replaying
 *    action 0), `[0x80]` = 0; menu effect byte == 1 plays the slide-in (comp 1 action 0xd; UI_OnSpriteEndFrame 0xbedc4 then
 *    SetOptionFrame(0) + action 5), else SetOptionFrame(0) and action 5 at once; inside a game the BGM stops; the DSPMenu object
 *    is created (the server-save popups), SetPopupState(false), OptionDataLoad 0xbdc38;
 *  - SetOptionFrame(page) 0xbe76c deactivates every component of the pages and then activates the page's components and
 *    check marks from the working copy; onPressedComponent 0xbdc90 shows pressed art and the row's title / description;
 *    onReleasedComponent 0xbee4c toggles / steps the working copy and applies the live effects through
 *    FS_Option_Setting 0x8cc94 (BGM / SFX preview sound, vibration pulse, LCD rotate, FPS); leaving a page saves
 *    (OptionDataSave 0xbe70c = FS_OptSetValue x 11 + FS_SaveOptionData), leaving the frame asks to apply (popup kind 0).
 */

import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';
import { BigPopup } from '../big-popup.js';
import { getActiveRoP4PatchPolicy } from '../../../domain/patches/policy.js';

export const OPT_SCENE = 15;
export const OPT_SND_ENTER = 1618; // 0x652
export const OPT_SND_TAP = 1622; // 0x656
export const OPT_ON_SOUND = 0x692;

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);

// Toggle for a 0/1 option byte: rsbs 1 - v; lo -> 0 0xbf2c8 / 0xbef9c.
const optToggle = (/** @type {any} */ v) => (v === 0 ? 1 : 0);

/** SetOptionFrame deactivation order 0xbe780-0xbe8c0 (every component the pages use). */
const PAGE_COMPS = [6, 0x1a, 5, 7, 0x16, 0xc, 0xd, 0xa, 0xe, 0xf, 0x10, 0x11, 0x12, 0x13, 0x14, 0xb, 0x15, 9, 3, 0x1b, 0x1c];

/** SetUpdateState popup table 0xbe31c-0xbe708: kind -> [d, text id, mode] (kind 7 shows the custom text; 10 / 11 share the last row). */
export const UPDATE_POPUPS = Object.freeze({
  0: [-0x28, 0x8e, 0], 1: [-0x28, 0xb5, 1], 2: [-0x28, 0xb6, 0], 3: [-0x28, -1, 2], 4: [-0x28, 0xb7, 1], 5: [-0x28, 0xb8, 1],
  6: [-0x28, 0xb9, 1], 7: [-0x28, -1, 1], 8: [-0x28, 0xba, 1], 9: [-0x28, 0xbb, 1], 10: [-0x41, 0x11a, 0], 11: [-0x41, 0x11a, 0],
});

export class Option extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.pressed = 0; // [0x7a]
    this.page = 0; // [0x7c]
    this.cursor = 0; // [0x7e]
    this.rowOn = 0; // [0x80]
    this.popupOn = 0; // [0x81]
    this.str = /** @type {any} */ (null); // [0x84]
    this.popup = /** @type {any} */ (null); // [0x88]
    this.titleId = 0; // [0x8c]
    this.descId = 0; // [0x8e]
    this.opt = new Array(11).fill(0); // [0x90..0x9a]
    this.kind = 0; // [0x9b]
    this.msg = new Uint8Array(0x200); // [0x9c]
    this.menu = /** @type {any} */ (null); // [0x29c]
  }

  get inGame() { return this.host.cGVar.f0a !== 0; } // cGVar[0xa]

  init() { // 0xbfca8
    const h = this.host;
    if (!this.menu) this.menu = new Menu();
    if (!this.inGame) this.menu.setMenu(3, 2, 6);
    else this.menu.setMenu(2, 2, 5);
    this.menu.closeMenu();
    if (!this.str) this.str = /** @type {any} */ ({});
    if (!this.popup) this.popup = new BigPopup(h);
    this.UI_SetComponentActivated(1, true);
    this.UI_SetComponentActivated(2, true);
    this.UI_SetComponentSingle(0x19, true);
    this.UI_SetComponentAction(0x19, 0, true);
    this.rowOn = 0;
    if (s8(h.options[10]) === 1) this.UI_SetComponentAction(1, 0xd, false);
    else {
      this.setOptionFrame(0);
      this.UI_SetComponentAction(1, 5, false);
    }
    if (this.inGame) h.stopSound();
    h.dsp.create(); // new DSPMenu(); cGVar[0x110] = it; vtbl Init
    this.setPopupState(false);
    this.optionDataLoad();
  }

  free() { // 0xbfbe4
    this.host.dsp.destroy();
    this.str = /** @type {any} */ (null);
    this.menu = /** @type {any} */ (null);
    this.popup = /** @type {any} */ (null);
  }

  callFrameFree() {} // 0xbdc70
  returnFrameLoad() {} // 0xbdc74
  keyPressed() {} // 0xbdc10
  keyReleased() {} // 0xbdc14

  /** 0xbfb30: poll DSPMenu connecting timeout (DSPMenu::DSA_CheckConnectOver 0x60b4c). */
  process() {
    const d = this.host.dsp;
    if (d.getPopup() && (d.state === 2 || d.state === 4 || d.state === 6)) d.checkConnectOver();
  }

  setPopupState(/** @type {any} */ on) { this.popupOn = on ? 1 : 0; } // 0xbdc18
  getPopupState() { return this.popupOn; } // 0xbdc20

  /** Option::OptionDataLoad 0xbdc38: the 11 option bytes of the global record into the working copy. */
  optionDataLoad() {
    for (let i = 0; i < 11; i += 1) this.opt[i] = this.host.options[i] & 0xff;
  }

  /** Option::OptionDataSave 0xbe70c: FS_OptSetValue(true, i, copy[i]) x 11, FS_SaveOptionData. */
  optionDataSave() {
    const h = this.host;
    for (let i = 0; i < 11; i += 1) h.optSetValue(true, i, s8(this.opt[i]));
    h.saveOptionData();
  }

  preRender(/** @type {any} */ g) { // 0xbdbc4
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
  }

  /** Option::SetOptionFrame(page) 0xbe76c. */
  setOptionFrame(/** @type {any} */ page) {
    const o = this.opt;
    for (const c of PAGE_COMPS) this.UI_SetComponentActivated(c, false);
    for (const c of [0xa, 7, 0xc, 0xb, 0xd]) this.UI_SetComponentAction(c, 0, false);
    this.UI_SetComponentActivated(0x1c, false);
    this.UI_SetComponentActivated(0x1d, false);
    const act = (/** @type {any} */ c, /** @type {any} */ on = true) => this.UI_SetComponentActivated(c, on);
    const menu = this.menu;
    switch (page) {
      case 0: // 0xbea78
        act(4); act(5); act(8);
        if (!this.inGame) { act(6); act(0x1a); }
        this.titleId = s16(this.cursor + 0x90);
        this.descId = s16(this.cursor + 0x97);
        if (this.inGame) menu.setMenu(2, 2, 5); else menu.setMenu(3, 2, 6);
        menu.setCurSel(s16(this.cursor));
        break;
      case 1: // 0xbe96c
        act(3); act(7);
        this.UI_SetComponentAction(7, 4, false);
        if (s8(o[1]) !== 0) act(0xe);
        if (s8(o[2]) !== 0) act(0x14);
        this.cursor = menu.getCurSel();
        if (this.host.cGVar.f38 === 0) menu.setMenu(3, 1, 3); // 0xbece4
        else {
          menu.setMenu(2, 1, 2);
          this.UI_SetComponentAction(7, 4, false);
          this.titleId = 0x9f; this.descId = 0xaa;
        }
        menu.closeMenu();
        break;
      case 2: // 0xbeaf8
        act(3); act(0xc);
        this.cursor = menu.getCurSel();
        if (s8(o[3]) !== 0) act(0x13);
        break;
      case 3: // 0xbeb44
        act(3); act(0xa);
        if (s8(o[4]) !== 0) act(0x10);
        if (s8(o[5]) !== 0) act(0x11);
        if (s8(o[6]) !== 0) act(0x12);
        this.cursor = menu.getCurSel();
        menu.setMenu(3, 1, 3);
        menu.closeMenu();
        break;
      case 4: // 0xbebbc
        act(3); act(0xd); act(0x1d);
        this.page = page;
        this.cursor = menu.getCurSel();
        return;
      case 5: // 0xbec00
        act(3); act(0xb); act(0x1b);
        this.UI_SetComponentAction(0x1b, s8(o[8]), false);
        this.cursor = menu.getCurSel();
        menu.setMenu(3, 1, 3);
        menu.closeMenu();
        if (s8(o[9]) === 0) act(0x15);
        if (s8(o[10]) !== 0) act(0xf);
        break;
      case 6: // 0xbec98
        act(3);
        if (this.getPopupState() === 0) {
          this.cursor = menu.getCurSel();
          this.setPopupState(true);
          this.setUpdateState(1, null);
        }
        break;
      case 7: // 0xbea20
        act(3);
        this.cursor = menu.getCurSel();
        this.UI_SetComponentAction(6, 0, false);
        this.host.dsp.setPopup(true);
        this.host.dsp.changeState(0);
        break;
      default: break;
    }
    this.page = s8(page);
  }

  /** Option::StateMenuAction(a) 0xbe05c. */
  stateMenuAction(/** @type {any} */ a) {
    if (a >= 0 && a <= 3) {
      this.UI_SetComponentAction(5, s8(this.menu.getCurSel() + 1), false);
      this.UI_SetComponentAction(0x1a, 0, false);
      this.UI_SetComponentAction(6, 0, false);
      if (a === 3) { this.descId = 0x9b; this.titleId = 0x94; } else { this.descId = a + 0x97; this.titleId = a + 0x90; }
    } else if (a === 4) {
      this.UI_SetComponentAction(0x1a, 0, false);
      this.UI_SetComponentAction(6, 0, false);
      this.UI_SetComponentAction(5, 0, false);
      this.descId = 0x9c; this.titleId = 0x95;
    } else if (a === 5) {
      this.UI_SetComponentAction(6, 0, false);
      this.UI_SetComponentAction(0x1a, 0, false);
      this.UI_SetComponentAction(5, 0, false);
      this.descId = 0x9d; this.titleId = 0x96;
    }
  }

  /** Option::CloseComponent 0xbe1a0. */
  closeComponent() {
    this.UI_SetComponentAction(8, 0, false);
    for (const c of [3, 4, 5, 8, 6, 0x1a, 7, 0x16, 0xc, 0xd, 0xa, 0xe, 0xf, 0x10, 0x11, 0x12, 0x13, 0x14, 0xb, 0x15, 9, 0x1b]) this.UI_SetComponentActivated(c, false);
  }

  /** Option::SetUpdateState(kind, text) 0xbe31c. */
  setUpdateState(/** @type {any} */ kind, /** @type {any} */ text) {
    const h = this.host;
    this.kind = s8(kind);
    if (kind < 0 || kind > 11) return;
    const [d, textId, mode] = /** @type {any} */ (UPDATE_POPUPS)[kind];
    if (kind === 7) { // 0xbe600: the message buffer is cleared and the C string copied (strncpy size = strlen)
      this.msg = new Uint8Array(0x200);
      const b = text ? Array.from(text, (/** @type {any} */ c) => c.charCodeAt(0) & 0xff) : [];
      for (let i = 0; i < b.length && i < 0x200; i += 1) this.msg[i] = b[i];
    }
    const x = (h.gfx.width * 0x8000) >>> 16;
    const y = (h.gfx.height * 0x8000) >>> 16;
    this.popup.initPop(x, y, 0, d, textId, mode, -1, 0);
  }

  touchProc() { // 0xbf7c4
    const h = this.host;
    if (h.dsp.getPopup()) { // DSPMenu vtbl +0x48 Touch_Proc, then Touch_InitTouchAll
      h.dsp.touchProc();
      h.touchInitAll();
      return;
    }
    if (this.getPopupState() && this.popup) {
      const r = this.popup.touchProc();
      if (r !== -1) this.selectPop(r);
    }
  }

  /** Close the frame the way Option::SelectPop kind 0 0xbf57c and the close button do. */
  leave() {
    const h = this.host;
    if (s8(this.opt[10]) === 1) {
      this.closeComponent();
      this.UI_SetComponentAction(1, 0xe, false); // slide-out; UI_OnSpriteEndFrame -> ReturnFrame
    } else if (!this.inGame) h.changeFrame(3, 0);
    else { h.changeFrame(3, 2); h.request('PlayGameBgMusic'); }
  }

  /** Option::SelectPop(result) 0xbf4b4 (result 0 = the first / only button). */
  selectPop(/** @type {any} */ result) {
    const h = this.host;
    const again = () => { this.setPopupState(false); this.stateMenuAction(4); this.setOptionFrame(0); }; // 0xbf51c
    switch (this.kind) {
      case 0:
        if (result === 0) this.optionDataSave();
        else if (s8(this.opt[7]) !== s8(h.options[7])) h.optionSetting(false, 7, s8(h.options[7])); // the stored LCD value comes back
        this.setPopupState(false);
        this.leave();
        break;
      case 1:
        if (result === 0) this.setUpdateState(2, null);
        break;
      case 2:
        if (result !== 0) { again(); break; }
        this.setUpdateState(3, null);
        h.network.patchInit(result);
        h.network.connect(5);
        break;
      case 4: case 5: case 7: case 8:
        if (result !== 0) break;
        this.stateMenuAction(4);
        this.setPopupState(false);
        this.setOptionFrame(0);
        break;
      case 6:
        if (result !== 0) break;
        this.setPopupState(false);
        h.request('Exit', 0); // MC_knlExit 0xdb978 -> AndroidService::exitApp (update finished: the game closes)
        break;
      case 9:
        if (result === 0) this.setPopupState(false);
        break;
      case 10:
        if (result !== 0) { again(); break; }
        this.setUpdateState(1, null);
        break;
      case 11:
        if (result !== 0) { again(); break; }
        this.setPopupState(false);
        h.dsp.setPopup(true);
        h.dsp.changeState(0);
        break;
      default: break;
    }
  }

  /** Network::Patch_Result(code) 0xb5d40, the Option half (patch type 0): the update server's answer as popup kinds. */
  patchResult(/** @type {any} */ code) {
    const kinds = { 0x32: 4, 0x33: 5, 0: 6 };
    const kind = code in kinds ? /** @type {any} */ (kinds)[code] : ((code === 1 || (code >= 0x65 && code <= 0x6b)) ? 8 : null);
    if (kind === null) return;
    this.setPopupState(true);
    this.setUpdateState(kind, null);
  }

  postRender(/** @type {any} */ g) { // 0xbf850
    if (this.UI_GetComponentAction(1) !== 5) return;
    const h = this.host;
    const t = h.text;
    const cx = g.width >> 1;
    const cy = g.height >> 1;
    const draw = (/** @type {any} */ id, /** @type {any} */ y, /** @type {any} */ fc, /** @type {any} */ bc) => {
      const str = h.strings.get(id);
      t.drawSDKString(cx - 0x65, y, 0xc8, str, 0, 0, str.n, 0, fc, bc, 1, 0, 0);
    };
    if (this.rowOn === 0) draw(0x8f, cy + 0x34, 0xcbc4ba, 0x222222);
    else {
      draw(s16(this.titleId), cy + 0x34, 0xcbc4ba, 0x222222);
      draw(s16(this.descId), cy + 0x45, 0x222222, 0x948b7f);
    }
    if (h.dsp.getPopup()) {
      g.fillRectArgb(0, 0, g.width, g.height, 0x96000000);
      h.dsp.drawPopup(g);
      if (!this.getPopupState() && (h.dsp.state === 2 || h.dsp.state === 6)) this.UI_DrawSingleComponent(g, 0x19);
    }
    if (this.getPopupState()) {
      g.fillRectArgb(0, 0, g.width, g.height, 0x96000000); // UM_changeHexColorAlpha(0x96, 0) 0xd2920
      this.drawPopup(g);
    }
  }

  /** Option::DrawPopup 0xbf6dc. */
  drawPopup(/** @type {any} */ g) {
    const h = this.host;
    if (!this.popup) return;
    this.popup.drawPopup(g);
    if (this.kind === 7) {
      h.text.setColor(0x260b00);
      h.text.setOutColor(0x8b8576);
      let n = 0;
      while (n < this.msg.length && this.msg[n] !== 0) n += 1;
      h.text.drawOutTextAnchorH(g.width >> 1, (g.height >> 1) - 0xf, Array.from(this.msg.subarray(0, n)), n, 1, g.width);
    }
    if (this.popup) {
      const r = this.popup.autoClosePopup();
      if (r !== -1) this.selectPop(r);
    }
  }

  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ a) { // 0xbedc4
    if (i !== 1) return;
    if (a === 0xd) {
      this.setOptionFrame(0);
      this.UI_SetComponentAction(1, 5, false);
    } else if (a === 0xe) {
      const h = this.host;
      if (!this.inGame) { h.changeFrame(3, 0); return; }
      h.changeFrame(3, 2);
      const policy = h.patchPolicy ?? getActiveRoP4PatchPolicy();
      if (policy.isEnabled('ROP4-B02')) {
        h.request('PlayGameBgMusic');
        policy.patchFired({
          id: 'ROP4-B02',
          site: 'option.slideOutCloseBgm',
          detail: { inGame: this.inGame, opt10: s8(this.opt[10]) },
        });
      }
    }
  }

  onPressedComponent(/** @type {any} */ i, /** @type {any} */ j) { // 0xbdc90
    if (this.host.dsp.getPopup()) return;
    if (this.getPopupState()) return;
    switch (i - 3) {
      case 0: this.UI_SetComponentAction(3, 1, false); this.pressed = 3; break;
      case 2: // comp 5: the main list row j
        this.UI_SetComponentAction(5, s8(j + 1), false);
        this.setPressedText(s16(j + 0x90), s16(j + 0x97));
        break;
      case 3: this.UI_SetComponentAction(6, 1, false); this.pressed = 6; break;
      case 4: this.pressedSoundRow(j); break; // comp 7: sound page rows
      case 5: this.UI_SetComponentAction(8, 1, false); this.pressed = 8; break;
      case 7: this.pressedGraphicRow(j); break; // comp 10: graphic page
      case 8: this.pressedSpeedRow(j); break; // comp 11: speed page
      case 9: // comp 12: vibration page
        if (this.page !== 2) return;
        this.UI_SetComponentAction(0xc, 1, false); this.setPressedText(0xa1, 0xac);
        break;
      case 10: // comp 13: screen page
        if (this.page !== 4) return;
        this.UI_SetComponentAction(0xd, 1, false); this.setPressedText(0xa5, 0xb0);
        break;
      case 18: // comp 21: the "small" scroll button of the speed page
        if (this.page !== 5) return;
        this.UI_SetComponentAction(0xb, 2, false); this.setPressedText(0xa7, 0xb2);
        break;
      case 23: this.UI_SetComponentAction(0x1a, 1, false); this.pressed = 0x1a; break; // comp 26 update
      default: break;
    }
  }

  setPressedText(/** @type {any} */ a, /** @type {any} */ b) { this.titleId = a; this.descId = b; }

  pressedSoundRow(/** @type {any} */ j) {
    if (this.page !== 1) return;
    if (j === 0 || j === 5) { this.UI_SetComponentAction(7, 5, false); this.setPressedText(0x9f, 0xaa); } else if (j === 1 || j === 4) { this.UI_SetComponentAction(7, 6, false); this.setPressedText(0xa0, 0xab); }
  }

  pressedGraphicRow(/** @type {any} */ j) {
    if (this.page !== 3) return;
    if (j < 0 || j > 5) return;
    const b = 1 << j;
    if (b & 0x24) { this.UI_SetComponentAction(0xa, 3, false); this.setPressedText(0xa4, 0xaf); } else if (b & 0x12) { this.UI_SetComponentAction(0xa, 2, false); this.setPressedText(0xa3, 0xae); } else if (b & 9) { this.UI_SetComponentAction(0xa, 1, false); this.setPressedText(0xa2, 0xad); }
  }

  pressedSpeedRow(/** @type {any} */ j) {
    if (this.page !== 5) return;
    if (j < 0 || j > 6) return;
    const b = 1 << j;
    if (b & 0x42) { this.UI_SetComponentAction(0xb, 3, false); this.setPressedText(0xa8, 0xb3); } else if (b & 0x21) { this.UI_SetComponentAction(0xb, 2, false); this.setPressedText(0xa7, 0xb2); } else if (b & 0x1c) { this.UI_SetComponentAction(0xb, 1, false); this.setPressedText(0xa6, 0xb1); }
  }

  onDraggedComponent() { // 0xbdc78
    if (this.pressed === -1) return;
    this.UI_SetComponentAction(this.pressed, 0, false);
  }

  /** The tail every onReleasedComponent arm shares 0xbef10: forget the pressed component; arms that took the tap clear the touch latches. */
  releaseTail(/** @type {any} */ took) {
    if (this.pressed !== -1) this.pressed = -1;
    if (took) this.host.touchInitAll();
  }

  onReleasedComponent(/** @type {any} */ i, /** @type {any} */ j) { // 0xbee4c
    const h = this.host;
    if (h.dsp.getPopup()) return;
    if (this.getPopupState()) return;
    let took = 0;
    switch (i - 3) {
      case 0: took = this.releaseBackComp(); break; // comp 3: back
      case 2: took = this.releaseListRow(j); break; // comp 5: the list rows
      case 3: // comp 6 (the data-save button, a server feature)
        this.UI_SetComponentAction(6, 0, false);
        h.dsp.setPopup(true);
        h.dsp.changeState(0);
        took = 1;
        break;
      case 4: took = this.releaseSoundPage(j); break; // comp 7: sound page
      case 5: took = this.releaseCloseComp(); break; // comp 8: close
      case 7: // comp 10: graphic page (the check marks)
        if (this.page === 3 && j <= 2) {
          const c = j + 0x10;
          this.UI_SetComponentActivated(c, !this.UI_GetComponentActivated(c));
          this.opt[4 + j] = optToggle(s8(this.opt[4 + j]));
        }
        took = 1;
        break;
      case 8: took = this.releaseSpeedPage(j); break; // comp 11: speed page
      case 9: // comp 12: vibration page
        if (j === 0) {
          this.UI_SetComponentActivated(0x13, !this.UI_GetComponentActivated(0x13));
          this.opt[3] = optToggle(s8(this.opt[3]));
          h.optionSetting(false, 3, s8(this.opt[3]));
        }
        took = 1;
        break;
      case 10: took = 1; break; // comp 13: screen page, no arm
      case 18: // comp 21
        this.opt[9] = 1;
        this.UI_SetComponentActivated(0x15, false);
        took = 1;
        break;
      case 23: // comp 26: update
        this.UI_SetComponentAction(0x1a, 0, false);
        if (this.getPopupState() === 0) {
          this.setPopupState(true);
          this.setUpdateState(1, null);
        }
        took = 0;
        break;
      default: took = 0; break;
    }
    this.releaseTail(took);
  }

  releaseBackComp() {
    this.UI_SetComponentAction(3, 0, false);
    if (this.page === 0) {
      for (const c of [3, 4, 5, 8, 6, 0x1a]) this.UI_SetComponentActivated(c, false);
      this.UI_SetComponentAction(1, 0xe, false);
    } else {
      this.optionDataSave();
      this.setOptionFrame(0);
    }
    this.host.playSound(OPT_SND_TAP, 1, 0);
    return 1;
  }

  releaseListRow(/** @type {any} */ j) {
    if (this.page === 0 && j >= 0 && j <= 4) {
      const cur = s16(this.menu.getCurSel());
      if (j === cur && this.rowOn !== 0) {
        this.menu.setCurSel(j);
        this.setOptionFrame(s8(cur + 1));
      } else {
        this.menu.setCurSel(j);
        this.rowOn = 1;
      }
    }
    this.host.playSound(OPT_SND_ENTER, 1, 0);
    return 1;
  }

  releaseSoundPage(/** @type {any} */ j) {
    const h = this.host;
    const o = this.opt;
    if (this.page !== 1) return 1;
    if (j === 0) {
      this.UI_SetComponentActivated(0xe, !this.UI_GetComponentActivated(0xe));
      o[1] = optToggle(s8(o[1]));
      h.optionSetting(false, 1, s8(o[1]));
    } else if (j === 1) {
      this.UI_SetComponentActivated(0x14, !this.UI_GetComponentActivated(0x14));
      o[2] = s8(o[2]) === 0 ? 1 : 0;
      h.optionSetting(false, 2, s8(o[2]));
    } else if (j === 2) { // volume down (the level byte has no live effect)
      o[0] = s8(o[0]) > 0 ? (o[0] - 1) & 0xff : 4;
      this.UI_SetComponentAction(0x16, s8(o[0]), false);
      h.optionSetting(false, 0, s8(o[0]));
    } else if (j === 3) { // volume up
      o[0] = s8(o[0]) <= 3 ? (o[0] + 1) & 0xff : 0;
      this.UI_SetComponentAction(0x16, s8(o[0]), false);
      h.optionSetting(false, 0, s8(o[0]));
    }
    return 1;
  }

  releaseCloseComp() {
    const h = this.host;
    const o = this.opt;
    if (this.page === 0) {
      this.closeComponent();
      if (s8(o[10]) === 1) this.UI_SetComponentAction(1, 0xe, false);
      else if (!this.inGame) h.changeFrame(3, 0);
      else { h.changeFrame(3, 2); h.request('PlayGameBgMusic'); }
    } else {
      if (this.getPopupState() === 0) {
        this.setPopupState(true);
        this.setUpdateState(0, null);
      }
      this.UI_SetComponentAction(8, 0, false);
    }
    this.rowOn = 0;
    this.host.playSound(OPT_SND_ENTER, 1, 0);
    return 1;
  }

  releaseSpeedPage(/** @type {any} */ j) {
    const o = this.opt;
    if (this.page !== 5) return 1;
    if (j === 0) { // text scroll off
      o[9] = 0;
      this.UI_SetComponentActivated(0x15, true);
    } else if (j === 1) { // menu effect
      o[10] = optToggle(s8(o[10]));
      this.UI_SetComponentActivated(0xf, s8(o[10]) !== 0);
    } else if (j === 2) { // slower (wraps to 4)
      o[8] = s8(o[8]) > 0 ? (o[8] - 1) & 0xff : 4;
      this.UI_SetComponentAction(0x1b, s8(o[8]), false);
    } else if (j === 3) { // faster (wraps to 0)
      o[8] = s8(o[8]) <= 3 ? (o[8] + 1) & 0xff : 0;
      this.UI_SetComponentAction(0x1b, s8(o[8]), false);
    }
    return 1;
  }

}

export function createOption(/** @type {any} */ host, /** @type {any} */ id) { return new Option(host, id); }
