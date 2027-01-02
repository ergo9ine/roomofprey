// @ts-check
/**
 * Pack-4 `Help` (frame id 25, UI scene 21 "21_HELP_CONTACT"): the paged guide behind main-menu row 4.
 * Ported from `Help::*` 0x9eaec-0x9f9a4 and replayed against the shipped frame under Unicorn
 * (tests/rop4-parity-ui-help.test.js, scenarios `help_*`).
 *
 * Fields: [0x7c] Menu (SetMenu(1, 5, 17) + SetPage(5): 17 guide entries, 5 per page, 4 pages), [0x80] the text
 * string (chunk 3), [0x84] pressed component (short), [0x86] "an entry was picked" byte, [0x8a] entry count
 * (17), [0x8c] GbmMergeData of df2131_0 (LoadGbmMerGer 0x853; child 0 is the picture of the last entry).
 *
 * Scene 21 components: 1 panel (actions 9 = open / shown, 0xd = slide-in, 0xe = slide-out), 3 back, 4 / 7 / 8 the
 * page strip (7 previous page, 8 next page), 5 / 6 plain buttons, 9..13 the five entry buttons of the page, 0xe
 * the close button. Pressed art (action 1) for comps {3, 5, 6, 7, 8, 14} (mask 0x41e8, onPressedComponent 0x9eb08).
 *
 *  - Init 0x9f700: Menu, text chunk 3, comps 1 / 2 activated; option byte 10 ([cVar+0x1c]) == 1 -> comp 1 plays the
 *    slide-in (action 0xd; UI_OnSpriteEndFrame 0x9ecc0 then sets action 9, activates 4 / 7 / 8 / 0xe and runs
 *    SetViewList), else action 9, comps 4 / 7 / 8 activated, SetViewList, comp 0xe activated;
 *  - SetViewList 0x9eb4c: the entry buttons 9..13 show the page's entries (page * 5 <= count: all five, else the
 *    remainder), the first one of the page plays action 1 (selected), the others action 0;
 *  - onReleasedComponent 0x9ee34: back / close (3, 14) -> ReturnFrame (after the slide-out when the option byte is 1,
 *    which deactivates comps 3..0xe), 5 / 6 only the click sound, 7 / 8 ChangePage 0x9ed70, 9..13 select the entry
 *    (Menu::SetCurSel, selected art on that button, [0x86] = 1); every arm but 4 and > 14 ends in Touch_InitTouchAll;
 *  - PostRender 0x9f210 (comp 1 in action 9): the entry's title (text 0x6a + entry) and body (0x7c + entry) at
 *    (W/2 - 0x5d, H/2 - 0x1b / H/2 - 4), the last entry instead the text 0x7b and the picture, and the "n/17" counter;
 *  - PreRender 0x9f5f4: opaque black, then a mode-3 blend of 0xff6e685c over the 320 x 240 field.
 */

import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';

export const HELP_SCENE = 21;
export const HELP_MERGER = 'df2131_0'; // LoadGbmMerGer(this+0x8c, 0x853) 0x9f81c
export const HELP_SND_TAP = 1622; // 0x656
export const HELP_SND_ENTER = 1618; // 0x652
export const HELP_COUNT = 17; // 0x9f728
export const HELP_PRESSED_MASK = 0x41e8; // 0x9eb28-0x9eb30

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);

export class Help extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.menu = /** @type {any} */ (null); // [0x7c]
    this.str = /** @type {any} */ (null); // [0x80]
    this.pressed = 0; // [0x84] (ctor 0)
    this.picked = 0; // [0x86]
    this.count = 0; // [0x8a]
    this.mergerLoaded = false; // [0x8c]
  }

  init() { // 0x9f700
    const h = this.host;
    this.count = HELP_COUNT; // strh 0x11 [0x8a] 0x9f734
    this.menu = new Menu();
    this.menu.setMenu(1, 5, HELP_COUNT);
    this.menu.setPage(5);
    this.menu.closeMenu();
    this.UI_SetComponentActivated(1, true);
    this.UI_SetComponentActivated(2, true);
    if (s8(h.options[10]) === 1) { // ldrsb [cVar+0x1c] == 1 0x9f7a8
      this.UI_SetComponentAction(1, 0xd, false);
    } else {
      this.UI_SetComponentAction(1, 9, false);
      this.UI_SetComponentActivated(4, true);
      this.UI_SetComponentActivated(7, true);
      this.UI_SetComponentActivated(8, true);
      this.setViewList();
      this.UI_SetComponentActivated(0xe, true);
    }
    this.mergerLoaded = true; // GrpMgr::LoadGbmMerGer(this+0x8c, 0x853) 0x9f828
    this.picked = 0; // strb 0 [0x86] 0x9f830
  }

  free() { // 0x9f69c
    this.str = /** @type {any} */ (null);
    this.menu = /** @type {any} */ (null);
  }

  callFrameFree() {} // 0x9eae4
  returnFrameLoad() {} // 0x9eae8
  keyPressed() {} // 0x9eadc
  keyReleased() {} // 0x9eae0
  touchProc() {} // 0x9eaec
  process() {} // 0x9f670: cGVar[0xa] -> GameFrame::CheckAndPlaySound() is an empty routine 0x93de0

  /** Help::SetViewList 0x9eb4c. */
  setViewList() {
    const page = this.menu.getCurPage() & 0xffff;
    const total = s16(this.count);
    // page * 5 > count (smulbb 0x9eb6c, bgt 0x9eb78): the last page shows count + 5 - 5 * page entries (0x9ec58), else five
    const n = page * 5 > total ? s8((total + 5 - 5 * page) & 0xff) : 5;
    for (let c = 9; c <= 0xd; c += 1) this.UI_SetComponentActivated(c, false);
    if (n > 0) { // 0x9ecb4-0x9ecb8 (the full page runs the same loop with 5)
      let c = 9;
      let k = 0;
      do {
        this.UI_SetComponentActivated(c, true);
        k = (k + 1) & 0xff;
        this.UI_SetComponentAction(c, 0, false);
        c += 1;
      } while (n > s8(k)); // 0x9ec1c / 0x9ec24
    }
    this.UI_SetComponentAction(9, 1, false); // 0x9ec28-0x9ec3c
  }

  /** Help::ChangePage(dir) 0x9ed70: 7 = next, 8 = previous (wrapping), then SetViewList. */
  changePage(/** @type {any} */ dir) {
    const total = s16(this.count);
    // pages = (total + 4) / 5 via the magic multiply: total / 5 plus one when there is a remainder 0x9ed8c-0x9edb0
    let pages = Math.trunc(total / 5) & 0xff;
    if ((total - Math.trunc(total / 5) * 5) !== 0) pages = (pages + 1) & 0xff;
    const cur = this.menu.getCurPage() & 0xff;
    if (dir === 7) {
      if (s8(pages) <= s8(cur)) this.menu.setCurSel(0); // wrapped past the last page -> first entry
      else this.menu.setCurSel(s16((s8((cur + 1) & 0xff) - 1) * 5)); // next page's first entry
    } else if (dir === 8) {
      const r1 = (cur << 24) > 0x1000000 ? s8((cur - 1) & 0xff) : s8(pages);
      this.menu.setCurSel(s16((r1 - 1) * 5));
    }
    this.setViewList();
  }

  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ a) { // 0x9ecc0
    if (i === 1) {
      if (a === 0xd) {
        this.UI_SetComponentAction(1, 9, false);
        this.UI_SetComponentActivated(4, true);
        this.UI_SetComponentActivated(7, true);
        this.UI_SetComponentActivated(8, true);
        this.setViewList();
        this.UI_SetComponentActivated(0xe, true);
      } else if (a === 0xe) this.host.changeFrame(3, 0);
    } else if (i === 3 && a === 1) this.UI_SetComponentAction(3, 0, false);
  }

  preRender(/** @type {any} */ g) { // 0x9f5f4
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
    g.fillRectBlend(0, 0, 0x140, 0xf0, 3, 0xff6e685c);
  }

  postRender(/** @type {any} */ g) { // 0x9f210
    if (this.UI_GetComponentAction(1) !== 9) return;
    const h = this.host;
    const t = h.text;
    const sel = s16(this.menu.getCurSel());
    const cx = g.width >> 1;
    const cy = g.height >> 1;
    const draw = (/** @type {any} */ id, /** @type {any} */ y, /** @type {any} */ fc = 0x260b00, /** @type {any} */ bc = 0x645a4e) => {
      const str = h.strings.get(id);
      t.drawSDKString(cx - 0x5d, y, 0xc8, str, 0, 0, str.n, 0, fc, bc, 1, 0, 0);
    };
    if (s16(this.count - 1) === sel) { // last entry 0x9f4d4
      draw(0x7b, cy - 0x1b);
      const img = h.images.handle(HELP_MERGER, 0);
      g.drawEffectClip(img, cx, cy + 0x32, img.w, img.h, 0, 0, 100, 100, 0, 0xff, 0, 0, 0x12);
    } else {
      draw(0x6a + sel, cy - 0x1b);
      draw(0x7c + sel, cy - 4, 0x222222, 0x948b7f); // colours 0x9f5e8 / 0x9f5ec
    }
    const text = `${sel + 1}/${s16(this.count)}`; // sprintf("%d") + '/' + sprintf("%d") 0x9f400-0x9f464
    t.setColor(0x260b00);
    t.setOutColor(0x645a4e);
    t.drawOutTextAnchorH(cx + 0x57, cy - 0x19, text, text.length, 2, g.width);
  }

  onPressedComponent(/** @type {any} */ i) { // 0x9eb08
    if (i < 0 || i > 0xe) return;
    if (((1 << i) & HELP_PRESSED_MASK) === 0) return;
    this.UI_SetComponentAction(i, 1, false);
    this.pressed = i;
  }

  onDraggedComponent() { // 0x9eaf0
    if (this.pressed === -1) return;
    this.UI_SetComponentAction(this.pressed, 0, false);
  }

  onReleasedComponent(/** @type {any} */ i) { // 0x9ee34
    const h = this.host;
    const k = i - 3;
    if (k < 0 || k > 0xb) return;
    if (k === 1) return; // comp 4: no arm
    if (k === 0 || k === 0xb) { // comps 3 / 14 0x9ef3c
      if (s8(h.options[10]) === 1) {
        this.UI_SetComponentAction(1, 0xe, false); // slide-out; UI_OnSpriteEndFrame -> ReturnFrame
        for (const c of [4, 5, 6, 7, 8, 9, 0xa, 0xb, 0xc, 0xd, 3, 0xe]) this.UI_SetComponentActivated(c, false);
      } else h.changeFrame(3, 0);
      this.pressed = -1;
      this.UI_SetComponentAction(i, 0, false);
      h.playSound(i !== 0xe ? HELP_SND_TAP : HELP_SND_ENTER, 1, 0);
    } else if (i === 5 || i === 6) {
      this.UI_SetComponentAction(i, 0, false);
      this.pressed = -1;
      h.playSound(HELP_SND_TAP, 1, 0);
    } else if (i === 7 || i === 8) {
      this.changePage(i);
      this.UI_SetComponentAction(i, 0, false);
      this.pressed = -1;
      h.playSound(HELP_SND_ENTER, 1, 0);
    } else { // 9..13 0x9ee8c
      const page = s16(this.menu.getCurPage());
      this.menu.setCurSel(s16((i - 9) + (page - 1) * 5));
      for (let c = 9; c < 0xe; c += 1) this.UI_SetComponentAction(c, 0, false);
      this.UI_SetComponentAction(i, 1, false);
      if (this.picked === 0) this.picked = 1;
      h.playSound(HELP_SND_ENTER, 1, 0);
    }
    h.touchInitAll();
  }
}

export function createHelp(/** @type {any} */ host, /** @type {any} */ id) { return new Help(host, id); }
