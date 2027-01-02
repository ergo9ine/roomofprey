// @ts-check
/**
 * Pack-4 `GameStart` (frame id 10, UI scene 13): the "new game / continue / extra / delete data" screen
 * behind the main menu's first row. Ported from `GameStart::*` 0x99770-0x9ad0c and replayed against the
 * shipped frame under Unicorn (tests/rop4-parity-ui-frames.test.js, scenarios `gs_*`).
 *
 * Scene 13 components: 1 progress panel (action 0xd = slide in, 2 = shown, 0xe = slide out; the percent bar
 * and number are drawn on top by PostRender), 2 (always on), 3 the four rows (collision frames j = 0..3:
 * new game / continue / extra / delete data; actions 1..4 = row j + 1 pressed, 5 = extra row greyed out,
 * 6 / 7 / 8 = rows 0 / 1 / 3 pressed with the greyed extra row), 4 / 9 back buttons (4 with the slide, 9
 * silent), 5 / 6 / 7 / 8 the "delete all data?" popup (5 backdrop, 6 close, 7 yes, 8 no; drawn single).
 *
 * Fields: [0x79] state (0 = rows, 1 = delete popup), [0x7a] chosen row, [0x7b] completion percent, [0x7c]
 * "leaving through the back button", [0x80] pressed component, [0x84] / [0x98] the bar / percent-sign
 * mergers (df2184 = 0x888, df2132 = 0x854), [0x8c] Menu(2, 2, 4), [0x90] the text string (chunk 3),
 * [0x94] "extra row disabled" (GetSwitchKeyword(0x2d) <= 0).
 *
 *  - Init 0x9a9c0: Menu, comps 1 / 2 activated; a Common record on the device is loaded and SetCompPercent
 *    0x99fb0 counts the progress; with the option byte cVar[0x1c] == 1 the panel slides in (comp 1 action
 *    0xd) and comps 3 / 9 wait for UI_OnSpriteEndFrame 0x99a8c, otherwise they activate at once and the
 *    panel is shown (action 2); [0x94] follows keyword switch 0x2d; comps 5..8 single; text chunk 3;
 *  - onPressedComponent 0x99828 / onDraggedComponent 0x997d8 / onReleasedComponent 0x99bb8 (state 0: rows
 *    -> GS_MoveSceneCheck 0x99910, back -> ChangeFrame(1, 0); state 1: 7 = wipe the progress marks and every
 *    save file, 6 / 8 = close) end every handled release with SoundMgr 0x652 / 0x656;
 *  - GS_MoveSceneCheck(row): 0 -> NewLoad (2, 11), 1 -> (2, 12), 2 -> SetMissionSwitch(0xb, 1) + (2, 0x1a),
 *    3 -> the delete popup (collisions of 3 / 4 / 9 off); with the slide option the frame change waits for the
 *    panel's slide-out (action 0xe) to end;
 *  - PostRender 0x9a290 (only with the panel shown): the bar (df2184 child 0 clipped to percent of its
 *    width, child 1 as the end cap), the percent number (EFont::DrawTextAnchorH) and the sign (df2132 child 0);
 *    state 1 adds the dim, comps 5..8 and the three texts.
 *
 * GameData / FileSystem seam (the frame only calls these; src/app.js wires them to the save lanes):
 *  `host.fs`: isExistCGData, loadCommonDGameData, removeAllDFile, removeAllKFile, removeCommonDGameData.
 *  `host.game`: countEnableKeywordType(t), keywordId(i), getSwitchKeyword(id), setSwitchKeyword(id, v),
 *  getSwitchEnd(i), setSwitchEnd(i, v), countEnableMissionLevel(t), missionId(i), getMissionSwitch(id),
 *  setMissionSwitch(id, v), countEnableChar(b), countOpenKeywordType(t), storeCompletion(pct) (gd + 0x192a,
 *  then FS_SaveCommonDGameData).
 */

import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';
import { applyRoP4Patch } from '../../../domain/patches/policy.js';

export const GS_SCENE = 13;
export const GS_BAR = 'df2184_0'; // LoadGbmMerGer(this+0x84, 0x888) 0x9ab1c
export const GS_SIGN = 'df2132_0'; // LoadGbmMerGer(this+0x98, 0x854) 0x9ab38
export const GS_SND_ENTER = 1618; // 0x652
export const GS_SND_TAP = 1622; // 0x656
export const GS_CONTAINERS = [GS_BAR, GS_SIGN];

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);
const u16 = (/** @type {any} */ v) => v & 0xffff;

export class GameStart extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.state = 0; // [0x79]
    this.target = 0; // [0x7a]
    this.percent = 0; // [0x7b]
    this.leaving = 0; // [0x7c]
    this.pressed = 0; // [0x80] (short; the constructor leaves 0, Init sets -1)
    this.bar = /** @type {any} */ (null); // [0x84]
    this.sign = /** @type {any} */ (null); // [0x98]
    this.menu = /** @type {any} */ (null); // [0x8c]
    this.noKeyword = 0; // [0x94]
  }

  /** The option byte cVar[0x1c] (the 11th of the option record). */
  get slide() { return s8(this.host.options[10]) === 1; }

  init() { // 0x9a9c0
    const h = this.host;
    if (!this.menu) this.menu = new Menu();
    this.menu.setMenu(2, 2, 4);
    this.menu.closeMenu();
    this.UI_SetComponentActivated(1, true);
    this.UI_SetComponentActivated(2, true);
    if (h.fs.isExistCGData()) { // 0x9aa24
      h.fs.loadCommonDGameData();
      this.setCompPercent();
    } else this.percent = 0;
    if (this.slide) { // 0x9aa54 -> 0x9abb4
      this.UI_SetComponentAction(1, 0xd, false);
    } else {
      this.UI_SetComponentActivated(3, true);
      this.UI_SetComponentActivated(9, true);
      this.UI_SetComponentAction(1, 2, false);
      this.updateExtraRow();
    }
    this.UI_SetComponentSingle(5, true);
    this.UI_SetComponentSingle(6, true);
    this.UI_SetComponentSingle(7, true);
    this.UI_SetComponentSingle(8, true);
    this.bar = GS_BAR;
    this.sign = GS_SIGN;
    this.state = 0;
    this.pressed = -1;
    // [0x7d] = 0, [0x7c] = 0
    this.leaving = 0;
  }

  /** 0x9aa94-0x9aac4 / 0x99b30-0x99b64: the extra row follows keyword switch 0x2d. */
  updateExtraRow() {
    const g = this.host.game;
    g.countEnableKeywordType(3); // result unused (the native calls it for its side-free count)
    if (s8(g.getSwitchKeyword(0x2d)) > 0) {
      this.noKeyword = 0;
      this.UI_SetComponentAction(3, 0, false);
    } else {
      this.noKeyword = 1;
      this.UI_SetComponentAction(3, 5, false);
    }
  }

  free() { // 0x9a918
    this.menu = /** @type {any} */ (null);
    this.bar = /** @type {any} */ (null);
    this.sign = /** @type {any} */ (null);
  }

  callFrameFree() {} // 0x9a258 (text chunk 3 and its string)

  returnFrameLoad() { // 0x9a1a0
    if (this.slide) {
      this.UI_SetComponentAction(1, 0xd, false);
    } else {
      this.UI_SetComponentAction(1, 2, false);
      this.UI_SetComponentAction(3, this.noKeyword ? 5 : 0, false);
    }
  }

  // empty overrides (0x9976c, 0x99770, 0x99774, 0x997c4-0x997d4)
  uiInitComponents() {}
  process() {}
  keyPressed() {}
  keyReleased() {}
  keyProc() {}
  touchProc() {}

  /** GameStart::SetCompPercent 0x99fb0: the completion percent of the profile. */
  setCompPercent() {
    const g = this.host.game;
    const kw = s16(g.countEnableKeywordType(3));
    const ml = s16(g.countEnableMissionLevel(3));
    const ch = s8(g.countEnableChar(1));
    const total = u16(u16(kw) + u16(ml) + 0x31);
    let done = u16(g.countOpenKeywordType(3) + ch);
    for (let k = 0; k < 40; k += 1) if ((g.getSwitchEnd(k) & 0xff) !== 0) done = u16(done + 1);
    const n = s16(g.countEnableMissionLevel(3));
    for (let i = 0; i < n; i += 1) if (g.getMissionSwitch(g.missionId(i)) !== 0) done = u16(done + 1);
    const pct = Math.trunc((s16(done) * 100) / s16(total)); // __divsi3
    this.percent = s8(pct & 0xff);
    g.storeCompletion(pct & 0xff);
  }

  preRender(/** @type {any} */ g) { // 0x99778
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
  }

  onPressedComponent(/** @type {any} */ i, /** @type {any} */ j) { // 0x99828
    if (this.state === 0) {
      if (i === 4 || i === 9) {
        this.UI_SetComponentAction(i, 1, false);
        this.pressed = i;
      } else if (i === 3) {
        if (!this.noKeyword) this.UI_SetComponentAction(3, s8(j + 1), false);
        else if (j === 1) this.UI_SetComponentAction(3, 7, false);
        else if (j === 3) this.UI_SetComponentAction(3, 8, false);
        else if (j === 0) this.UI_SetComponentAction(3, 6, false);
        this.pressed = 3;
      }
    } else if (this.state === 1) {
      if (i >= 6 && i <= 8) {
        this.UI_SetComponentAction(i, 1, false);
        this.pressed = i;
      }
    }
  }

  onDraggedComponent() { // 0x997d8
    if (this.pressed === -1) return;
    const idle = this.pressed === 3 && this.noKeyword ? 5 : 0;
    this.UI_SetComponentAction(this.pressed, idle, false);
    this.pressed = -1;
  }

  /** GS_MoveSceneCheck 0x99910. */
  moveSceneCheck(/** @type {any} */ row) {
    const h = this.host;
    this.target = row & 0xff;
    switch (row) {
      case 0: this.goTo(2, 0xb); break;
      case 1: this.goTo(2, 0xc); break;
      case 2:
        h.game.setMissionSwitch(0xb, 1); // 0x99988
        this.goTo(2, 0x1a);
        break;
      case 3:
        this.state = 1; // 0x99940
        this.UI_SetComponentCollision(3, false);
        this.UI_SetComponentCollision(4, false);
        this.UI_SetComponentCollision(9, false);
        break;
      default: break;
    }
  }

  /** The shared tail of rows 0..2: the slide option parks the request behind the panel's slide-out. */
  goTo(/** @type {any} */ op, /** @type {any} */ idx) {
    if (this.slide) { // 0x99a00
      this.UI_SetComponentActivated(3, false);
      this.UI_SetComponentActivated(9, false);
      this.UI_SetComponentAction(1, 0xe, false);
    } else this.host.changeFrame(op, idx);
  }

  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ action) { // 0x99a8c
    if (i !== 1) return;
    if (action === 0xd) {
      this.UI_SetComponentAction(1, 2, false);
      this.UI_SetComponentActivated(3, true);
      this.UI_SetComponentActivated(9, true);
      this.updateExtraRow();
    } else if (action === 0xe) {
      if (this.leaving) { this.host.changeFrame(1, 0); return; }
      switch (s8(this.target)) {
        case 0: this.host.changeFrame(2, 0xb); break;
        case 1: this.host.changeFrame(2, 0xc); break;
        case 2: this.host.changeFrame(2, 0x1a); break;
        default: break;
      }
    }
  }

  onReleasedComponent(/** @type {any} */ i, /** @type {any} */ j) { // 0x99bb8
    const h = this.host;
    if (this.state === 0) {
      this.releaseAtIntroState(i, j);
      return;
    }
    if (this.state !== 1) return;
    let again;
    let sound = GS_SND_TAP;
    if (i === 7) { // 0x99d58
      this.deleteAll();
      again = 1;
    } else {
      again = i === 8 || i === 6 ? 1 : 0;
      if (again) this.state = 0; // 0x99cec
      if (i === 6) sound = GS_SND_ENTER; // 0x99ea4
    }
    h.playSound(sound, 1, 0); // 0x99c2c / 0x99c40
    this.UI_SetComponentCollision(3, true);
    this.UI_SetComponentCollision(4, true);
    this.UI_SetComponentCollision(9, true);
    this.UI_SetComponentAction(i, 0, false);
    if (again) h.touchInitAll();
  }

  releaseAtIntroState(/** @type {any} */ i, /** @type {any} */ j) {
    const h = this.host;
    if (i === 4 || i === 9) { // 0x99ca0
      if (this.slide) { // 0x99f68
        this.UI_SetComponentActivated(3, false);
        this.UI_SetComponentActivated(9, false);
        this.UI_SetComponentAction(1, 0xe, false);
        this.leaving = 1;
      } else h.changeFrame(1, 0);
      h.playSound(i === 9 ? GS_SND_ENTER : GS_SND_TAP, 1, 0);
      h.touchInitAll();
      return;
    }
    if (i !== 3) return; // 0x99cfc
    if (j >= 0 && j <= 3) {
      if (j === 2 && this.noKeyword) { // 0x99ec8
        this.UI_SetComponentAction(3, 5, false);
      } else {
        this.menu.setCurSel(j);
        this.moveSceneCheck(j);
        this.UI_SetComponentAction(3, this.noKeyword ? 5 : 0, false);
      }
    }
    h.playSound(GS_SND_ENTER, 1, 0);
    h.touchInitAll();
  }

  /** "Delete all data" confirmed (0x99d58-0x99e9c): marks keep their seen state, every save file goes. */
  deleteAll() {
    const h = this.host;
    const g = h.game;
    const n = s16(g.countEnableKeywordType(3));
    for (let k = 0; k < n; k += 1) {
      const id = g.keywordId(k);
      if (s8(g.getSwitchKeyword(id)) === 1) g.setSwitchKeyword(id, 2);
    }
    for (let k = 0; k < 40; k += 1) if (s8(g.getSwitchEnd(k)) === 1) g.setSwitchEnd(k, 2);
    h.fs.removeAllDFile();
    h.fs.removeAllKFile();
    h.fs.removeCommonDGameData();
    this.state = 0;
    this.percent = 0;
    if (applyRoP4Patch(h.patchPolicy, 'ROP4-B25', 'gameStart.deleteAllRefreshExtra', { prevNoKeyword: this.noKeyword })) {
      this.updateExtraRow();
    }
  }

  postRender(/** @type {any} */ g) { // 0x9a290
    const h = this.host;
    if (this.UI_GetComponentAction(1) !== 2) return;
    const { images, text, strings } = h;
    const W = g.width;
    const H = g.height;
    const bar0 = images.handle(this.bar, 0);
    const w1 = Math.trunc((s8(this.percent) * bar0.w) / 100);
    g.drawEffectClip(bar0, (W >> 1) - 0x6a, (H >> 1) - 0x4f, w1, bar0.h, 0, 0, 100, 100, 0, 0xff, 0, 0, 9);
    const bar1 = images.handle(this.bar, 1);
    g.drawEffectClip(bar1, (W >> 1) - 0x6f - (bar1.w >> 1) + w1, (H >> 1) - 0x50, bar1.w, bar1.h, 0, 0, 100, 100, 0, 0xff, 0, 0, 9);
    text.setColor(0x00ffffff);
    const num = String(s8(this.percent));
    text.drawTextAnchorH((W >> 1) + 0x3c, (H >> 1) - 0x48, num, num.length, 2, W);
    const sign = images.handle(this.sign, 0);
    g.drawEffectClip(sign, (W >> 1) + 0x3e, (H >> 1) - 0x48, sign.w, sign.h, 0, 0, 100, 100, 0, 0xff, 0, 0, 9);
    if (this.state !== 1) return;
    g.fillRectBlend(0, 0, W, H, 3, 0xff6e685c);
    this.UI_DrawSingleComponent(g, 5);
    this.UI_DrawSingleComponent(g, 6);
    this.UI_DrawSingleComponent(g, 7);
    this.UI_DrawSingleComponent(g, 8);
    const msg = strings.get(0x4e);
    text.setColor(0x260b00);
    text.setOutColor(0x645a4e);
    text.drawSDKString(s16(this.UI_GetComponentPositionX(5, true)) + 0x55, s16(this.UI_GetComponentPositionY(5, true)) + 0x14, 0xa0, msg, 0, 0, msg.n, 1, 0xcbc4ba, 0x222222, 1, 0, 0);
    const yes = strings.get(0x1f);
    const yesDown = this.UI_GetComponentAction(7) !== 0;
    text.drawSDKString(s16(this.UI_GetComponentPositionX(7, true)) + 0x1e, s16(this.UI_GetComponentPositionY(7, true)) + 0xf, 0xa0, yes, 0, 0, yes.n, 1,
      yesDown ? 0x222222 : 0x948b7f, yesDown ? 0x948b7f : 0x222222, 1, 0, 0);
    const no = strings.get(0x20);
    const noDown = this.UI_GetComponentAction(8) !== 0;
    text.drawSDKString(s16(this.UI_GetComponentPositionX(8, true)) + 0x1e, s16(this.UI_GetComponentPositionY(8, true)) + 0xf, 0xa0, no, 0, 0, no.n, 1,
      noDown ? 0x222222 : 0x948b7f, noDown ? 0x948b7f : 0x222222, 1, 0, 0);
  }
}

export function createGameStart(/** @type {any} */ host, /** @type {any} */ id) { return new GameStart(host, id); }
