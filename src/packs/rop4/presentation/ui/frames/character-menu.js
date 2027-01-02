// @ts-check
/**
 * Pack-4 `CharMenu` (frame id 4, UI scene 4): the collection hub - one collected character at a time with the buttons to
 * the keyword (5,7), ending (5,8), mission (5,9), costume (2,17) and profile (2,5) frames. Ported from `CharMenu::*`
 * 0x4faec-0x51090 and replayed against the shipped frame under Unicorn (tools/rop-audit/rop4-notebook-cpu.py scenarios
 * `cm_*`, tests/rop4-parity-notebook-charmenu.test.js).
 *
 * Fields: [0x7c] Menu (SetMenu(1, 1, count) + SetPage(9): one character per page), [0x80] character index (s8), [0x81]
 * collected-character count (GetCountEnableChar(1) 0x9027c), [0x84 + 0x48 * c] twelve tag_Sprite_Resource of the character
 * sprites (loaded lazily by LoadCharSpr 0x502a0), [0x3e4] pressed component (s16), [0x3e8] the character picture
 * (GrpMgr::LoadGbm(0x85a + c), single image df(2138 + c)_0), [0x3ec] BigPopup, [0x3f0] popup shown, [0x3f1..0x3f4] pending
 * collect-bonus popups (CM_CheckCollectBonus 0x4ff4c), [0x3f5] popup state (-1 none, 0 locked profile, 1 bonus), [0x3f6]
 * bonus index.
 *
 * Components of scene 4: 2 (the paper: action 4 slides in, 5 slides out), 3..7 chrome / tab buttons (5 keyword, 6 ending,
 * 7 mission), 8 costume, 9 the character name art (action = character index), 10 / 11 next / previous, 12 the single
 * component drawn last by PostRender, 13 / 14..22 the profile cells (14 + enabled index), 23 back, 0x18..0x20 the nine
 * character slots (UI_InitCharacter 0x50488 / UI_ChangeCharacter 0x5075c).
 */

import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';
import { BigPopup } from '../big-popup.js';
import { spriteResource, spDrawEff } from '../../render/ui-sprite.js';
import { ROP4_CHAR_GBM_IDS, rop4CharSpriteDef } from '../../assets/character-sprites.js';
import { applyRoP4Patch } from '../../../domain/patches/policy.js';

export const CHARMENU_SCENE = 4;
export const CM_SND_BACK = 0x652;
export const CM_SND_TAP = 0x656;
export const CM_PICTURE_BASE = 0x85a; // CM_SetCharIndex: GrpMgr::LoadGbm(0x850 + 10 + c) 0x5024c / 0x50250
export const CM_LOCKED_TEXT = 0x4a; // CM_PopupState(0): InitPop text id 0x4fdd8
export const CM_BONUS_TEXT_NEW = 0xd4; // CM_PopupState(1) 0x4fea4: 0xd4 + bonus id (item not yet owned)
export const CM_BONUS_TEXT_HAVE = 0xd0; // 0x4ff3c: 0xd0 + bonus id (the reward item is already in the bag)
export const CM_BONUS_ITEM = Object.freeze([0xae, 0xaf, 0xb0, 0xb1]); // Item::HaveItem ids 0x4feec / 0x4fef4 / 0x4fee4 / 0x4fe48

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);

/** The records a CharMenu run touches (for the page's preloader): the nine character pictures and both sets of character sprite definitions. */
export function charMenuAssets() {
  const containers = /** @type {any} */ ([]);
  const defs = /** @type {any} */ ([]);
  for (let c = 0; c < 9; c += 1) {
    containers.push(`df${CM_PICTURE_BASE + c}_0`);
    defs.push(rop4CharSpriteDef(c, true), rop4CharSpriteDef(c, false));
    for (let k = 0; k < 4; k += 1) containers.push(`df${ROP4_CHAR_GBM_IDS[c][k]}_0`);
  }
  return { containers, defs };
}

export class CharMenu extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.menu = /** @type {any} */ (null); // [0x7c]
    this.charIdx = 0; // [0x80]
    this.count = 0; // [0x81]
    this.sprites = Array.from({ length: 12 }, () => ({ res: null, frame: { value: 0 } })); // [0x84 + 0x48 c] (+0x14 loaded, +0x40 frame byte)
    this.pressed = 0; // [0x3e4]
    this.picture = /** @type {any} */ (null); // [0x3e8]
    this.popup = /** @type {any} */ (null); // [0x3ec]
    this.popupOn = 0; // [0x3f0]
    this.bonus = [0, 0, 0, 0]; // [0x3f1..0x3f4]
    this.popupState = -1; // [0x3f5]
    this.bonusIdx = 0; // [0x3f6]
  }

  /** CharMenu::Init 0x50ca4. */
  init() {
    const h = this.host;
    if (!this.menu) this.menu = new Menu();
    if (!this.popup) this.popup = new BigPopup(h);
    h.loadTextChunk?.(3); // UtilMgr::UM_LoadMultiTextChunk(3) 0x50cd4
    this.count = h.game.countEnableChar(true); // 0x50ce4: gd[0x1848 + i] list, count s8
    this.menu.setMenu(1, 1, this.count);
    this.menu.setPage(9);
    this.menu.closeMenu();
    if (h.cGVar.f0a !== 0) { // inside a game: the cursor starts on the hero (0x50d1c)
      const hero = s8(h.game.gd.hero);
      for (let i = 0; i < 9; i += 1) if (s8(h.game.charListAt(i)) === hero) { this.menu.setCurSel(i); break; }
    }
    this.cmSetCharIndex(s8(this.menu.getCurSel()));
    if (h.cGVar.f0a === 0) h.fs.loadCostumeData?.(); // FS_LoadCostumeData 0x50eb0 (menu only)
    for (let c = 2; c <= 7; c += 1) this.UI_SetComponentActivated(c, true);
    this.UI_SetComponentAction(4, 1, false);
    if (s8(h.options[10]) === 1) {
      if ((h.cGVar.f7c ?? 0) === 0) { // first entry with the slide option: the paper slides in, the rest follows UI_OnSpriteEndFrame
        this.UI_SetComponentAction(2, 4, false);
        h.cGVar.f7c = 1;
        this.afterOpen(true);
        return;
      }
    }
    this.openNow();
    this.afterOpen(false);
  }

  /** 0x50e0c-0x50e70: the part of Init that runs without the slide (and from UI_OnSpriteEndFrame(2, 4)). */
  openNow() {
    if (this.count > 0) this.UI_SetComponentActivated(8, true);
    this.UI_SetComponentActivated(0x17, true);
    this.UI_SetComponentAction(2, 0, false);
    this.UI_SetComponentAction(0xc, 0, false);
    this.uiInitCharacter(this.count);
    this.cmCheckCollectBonus();
  }

  /** 0x50e74: the tail of Init. */
  afterOpen(/** @type {any} */ slid) {
    void slid;
    if (this.count > 0) this.UI_SetComponentSingle(0xc, true);
    this.pressed = -1; // strh -1,[0x3e4] 0x50e9c
    this.host.cGVar.fc = 4; // strh 4,[cGVar+0xc] 0x50ea4
  }

  free() { // 0x50c28
    this.menu = /** @type {any} */ (null);
    this.popup = /** @type {any} */ (null);
    this.freeCharSpr();
    this.picture = /** @type {any} */ (null);
    this.host.freeTextChunk?.(3); // UM_FreeMultiTextChunk(3) 0x50c9c
  }

  keyPressed() {} // 0x4fb38
  keyReleased() {} // 0x4fb3c

  callFrameFree() { this.freeCharSpr(); this.picture = /** @type {any} */ (null); } // 0x50734

  resume() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(false); } // 0x50a3c
  pause() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(true); } // 0x50a6c
  process() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.checkAndPlaySound?.(); } // 0x50bfc: GameFrame::CheckAndPlaySound

  /** CharMenu::CM_SetCharIndex(i) 0x50200: the character of list slot i and its picture. */
  cmSetCharIndex(/** @type {any} */ i) {
    const h = this.host;
    this.charIdx = h.game.charListAt(i & 0xff) & 0xff; // ldrb [gd + i + 0x1848] 0x5022c
    this.picture = { rec: `df${CM_PICTURE_BASE + s8(this.charIdx)}_0`, child: null }; // GrpMgr::LoadGbm(0x850 + 10 + c) 0x5024c
    const c = h.images.childData(this.picture.rec, 0);
    this.picture.w = c.w; this.picture.h = c.h;
  }

  /** CharMenu::LoadCharSpr(c) 0x502a0: the four sheets of the character's costume (lazy, once). */
  loadCharSpr(/** @type {any} */ c) {
    const h = this.host;
    const slot = this.sprites[c];
    if (!slot || slot.res) return;
    const parts = /** @type {any} */ ([]);
    for (let k = 0; k < 4; k += 1) parts.push(h.game.getCostume(false, c, k)); // GetCostume(0, c, k) 0x502f8
    const defId = rop4CharSpriteDef(c, s8(h.options[0x16 - 0x12]) === 1);
    const res = spriteResource(h.images.def(defId), 0);
    // SP_LoadCharSprite -> SP_LoadCharImage: relative image k is the sheet SP_GetCharGbmIdx(c, k) + costume part k
    res.containers = [0, 1, 2, 3].map((/** @type {any} */ k) => `df${ROP4_CHAR_GBM_IDS[c][k] + (parts[k] & 0xffff)}_0`);
    slot.res = res;
  }

  freeCharSpr() { for (const s of this.sprites) s.res = null; } // CharMenu::FreeCharSpr 0x506d8

  /** CharMenu::UI_InitCharacter(n) 0x50488. */
  uiInitCharacter(/** @type {any} */ n) {
    if (n === 0) return;
    this.loadCharSpr(s8(this.charIdx));
    this.UI_SetComponentActivated(0xd, true);
    const list = this.host.game;
    for (let i = 0; i < 9; i += 1) { // comps 0xe..0x16: every one shown, those whose character is in the list hidden again (0x504e0-0x50568)
      const comp = 0xe + i;
      this.UI_SetComponentActivated(comp, true);
      if (n > 0) {
        let k = 0;
        do {
          const v = list.charListAt(k);
          k += 1;
          if (v === i) this.UI_SetComponentActivated(comp, false);
        } while (n > s8(k));
      }
    }
    this.UI_SetComponentActivated(0x18 + s8(this.charIdx), true);
    if (n > 1) { this.UI_SetComponentActivated(0xa, true); this.UI_SetComponentActivated(0xb, true); }
    this.UI_SetComponentActivated(9, true);
    this.UI_SetComponentAction(9, s8(this.charIdx), false);
  }

  /** CharMenu::UI_ChangeCharacter(c) 0x5075c. */
  uiChangeCharacter(/** @type {any} */ c) {
    this.freeCharSpr();
    this.loadCharSpr(c);
    this.UI_SetComponentAction(9, c, false);
    for (let k = 0x18; k < 0x21; k += 1) this.UI_SetComponentActivated(k, false);
    this.UI_SetComponentActivated(c + 0x18, true);
  }

  /** CharMenu::CM_CheckCollectBonus 0x4ff4c: the pending collection-bonus popups (menu only). */
  cmCheckCollectBonus() {
    const h = this.host;
    if (h.cGVar.f0a !== 0) return;
    h.csvLoad?.([4, 5, 6, 7]);
    for (let slot = 0; slot < 3; slot += 1) { // the first saved slot's DGame is loaded (FS_LoadDGameData(slot, 1) 0x500e4)
      if (h.fs.isExistDGData(slot)) { h.fs.loadDGameData?.(slot, true); break; }
    }
    this.bonus = [0xff, 0xff, 0xff, 0xff]; // memset(this + 0x3f1, 0xff, 4) 0x4fff0
    const r = h.game.checkCollectBonus() & 0xff; // GameData::CheckCollectBonus 0x92b24
    let n = 0;
    if (r & 0x80) { this.bonus[0] = 0; n = 1; }
    if (r & 0x40) { this.bonus[n] = 1; n += 1; }
    if (r & 0x20) { this.bonus[n] = 2; n += 1; }
    if (r & 0x10) { this.bonus[n] = 3; n += 1; }
    if (n > 0) this.cmPopupState(1);
    h.csvFree?.([4, 5, 6, 7]);
  }

  /** CharMenu::CM_PopupState(state) 0x4fd80. */
  cmPopupState(/** @type {any} */ state) {
    const h = this.host;
    this.popupState = state;
    const w = h.screen.w >> 1;
    const hh = h.screen.h >> 1;
    if (state === 0) { // the locked-profile message
      this.popupOn = 1;
      this.popup.initPop(w, hh, 0, -0x1e, CM_LOCKED_TEXT, 1, -1, 0);
    } else if (state === 1) {
      this.popupOn = 1;
      const id = s8(this.bonus[s8(this.bonusIdx)] ?? 0);
      let text = CM_BONUS_TEXT_NEW + id;
      if (id >= 0 && id <= 3 && h.game.haveItem?.(CM_BONUS_ITEM[id])) text = CM_BONUS_TEXT_HAVE + id;
      this.popup.initPop(w, hh, 0, -0x1e, text, 1, -1, 0);
    }
  }

  /** CharMenu::CM_SelectPop(button) 0x500f4. */
  cmSelectPop(/** @type {any} */ btn) {
    const h = this.host;
    if (this.popupState === 0) {
      if (btn === 0) { this.popupOn = 0; this.popup.freePop(); }
    } else if (this.popupState === 1) {
      if (btn !== 0) return;
      this.bonusIdx = (this.bonusIdx + 1) & 0xff;
      const k = s8(this.bonusIdx);
      if (this.bonus[k] === 0xff || k > 3) {
        this.popupOn = 0;
        this.bonusIdx = 0;
        this.popup.freePop();
        h.fs.saveCommonDGameData(); // 0x50180
        h.fs.saveDataType?.(1); // 0x50190
      } else this.cmPopupState(this.popupState);
    }
  }

  /** Restore a released or dragged-off component action (`ROP4-B21` preserves comp 9 banner action). */
  restoreCharCompAction(/** @type {any} */ comp) {
    const action = comp === 9
      && applyRoP4Patch(this.host?.patchPolicy, 'ROP4-B21', 'charMenu.preserveNameBanner', { charIdx: s8(this.charIdx) })
      ? s8(this.charIdx)
      : 0;
    this.UI_SetComponentAction(comp, action, false);
  }

  /** CharMenu::Touch_Proc 0x50268. */
  touchProc() {
    if (!this.popup) return;
    if (this.popupOn === 0 && applyRoP4Patch(this.host?.patchPolicy, 'ROP4-B21', 'charMenu.touchProcPopupGuard', { popupState: this.popupState })) {
      return;
    }
    const r = this.popup.touchProc();
    if (r !== -1) this.cmSelectPop(r);
  }

  /** CharMenu::ClosePage 0x4fbd8 (leaving the frame: the arm of [0x3e4] runs at once, or after the slide-out). */
  closePage() {
    const h = this.host;
    for (const c of [8, 0x17, 0xd]) this.UI_SetComponentActivated(c, false);
    for (const c of [8, 0x17, 0xd]) this.UI_SetComponentAction(c, 0, false);
    for (let c = 0xe; c !== 0x17; c += 1) { this.UI_SetComponentActivated(c, false); this.UI_SetComponentActivated(c + 0xa, false); }
    if (this.count > 1) for (const c of [0xa, 0xb, 9]) this.UI_SetComponentActivated(c, false);
    if (s8(h.options[10]) === 1) { this.UI_SetComponentAction(2, 5, false); return; }
    this.leaveByPressed();
  }

  /** The frame change behind the pressed component (ClosePage 0x4fce4 / UI_OnSpriteEndFrame(2, 5) 0x5061c). */
  leaveByPressed() {
    const h = this.host;
    const p = s16(this.pressed);
    if (p === 0x17) {
      if (h.cGVar.f0a === 0) h.changeFrame(3, 0); else h.changeFrame(3, 2);
    } else if (p === 8) h.changeFrame(2, 0x11);
    else if (p === 0xc || p === 9) h.changeFrame(2, 5);
  }

  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ a) { // 0x505fc
    if (i !== 2) return;
    if (a === 4) {
      if (this.count > 0) this.UI_SetComponentActivated(8, true);
      this.UI_SetComponentActivated(0x17, true);
      this.UI_SetComponentAction(2, 0, false);
      this.UI_SetComponentAction(0xc, 0, false);
      this.uiInitCharacter(this.count);
      this.cmCheckCollectBonus();
    } else if (a === 5) {
      const p = s16(this.pressed);
      // r0 = 2 / r1 = the component index (2) at the tail calls 0x506bc-0x506d4: ChangeFrame(3, 2) / (2, 0x11) / (2, action 5)
      if (p === 0x17) this.host.changeFrame(3, 2);
      else if (p === 8) this.host.changeFrame(2, 0x11);
      else if (p === 0xc || p === 9) this.host.changeFrame(2, 5);
    }
  }

  /** CharMenu::ReturnFrameLoad 0x503fc. */
  returnFrameLoad() {
    this.loadCharSpr(s8(this.charIdx));
    this.cmSetCharIndex(s8(this.menu.getCurSel()));
    this.UI_SetComponentAction(4, 1, false);
    this.UI_SetComponentAction(2, 4, false);
    for (let c = 0x18; c < 0x21; c += 1) this.UI_SetComponentActivated(c, false);
  }

  preRender(/** @type {any} */ g) { // 0x4faec
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
  }

  postRender(/** @type {any} */ g) { // 0x50a9c
    const h = this.host;
    if (this.UI_GetComponentAction(2) === 0 && this.count > 0) {
      const x = this.UI_GetComponentPositionX(9, true);
      const y = this.UI_GetComponentPositionY(9, true);
      g.drawImage(this.picture, x, y, 9); // GrpMgr::DrawImage(g, [0x3e8], x, y, 9)
      const slot = /** @type {any} */ (this.sprites[s8(this.charIdx)]);
      if (slot?.res) {
        const r = slot.res;
        spDrawEff(g, r.def, (/** @type {any} */ child, /** @type {any} */ sub) => h.images.handle(r.containers[child], sub), 0x18, 0, slot.frame, g.width >> 1, g.height, -1, -1, false);
      }
      this.UI_DrawSingleComponent(g, 0xc);
    }
    if (this.popupOn) {
      g.fillRectArgb(0, 0, g.width, g.height, (0x96 << 24) >>> 0); // UM_changeHexColorAlpha(0x96, 0) 0x50bc0
      if (this.popup) {
        this.popup.drawPopup(g); // CM_DrawPopup 0x501b8
        if (this.popup.autoClosePopup() !== -1) this.cmSelectPop(this.popup.autoClosePopup());
      }
    }
  }

  onPressedComponent(/** @type {any} */ i) { // 0x4fb6c
    if (this.popupOn !== 0) return;
    if ((i & 0xffff) > 0x17) return;
    const bit = 1 << (i & 0xffff);
    if (bit & 0x801d00) { // comps 8, 10, 11, 12, 23
      this.UI_SetComponentAction(i, 1, false);
      this.pressed = i;
    } else if (bit & 0x200) this.pressed = 9;
  }

  onDraggedComponent() { // 0x4fb48
    const p = s16(this.pressed);
    if (p === 0) return;
    if (p === -1 && applyRoP4Patch(this.host?.patchPolicy, 'ROP4-B21', 'charMenu.dragPressedGuard', { pressed: p })) return;
    this.restoreCharCompAction(p);
  }

  onReleasedComponent(/** @type {any} */ i) { // 0x507cc
    const h = this.host;
    if (this.popupOn !== 0) return;
    const k = i - 5;
    if (k < 0 || k > 0x12) return; // sub r3,r1,#5 / cmp r3,#0x12 -> the DEFAULT arm 0x50854
    switch (i) {
      case 5: case 6: case 7: // keyword / ending / mission: ChangeFrame(5, 7..9) + the tap sound 0x508a0..0x508cc
        h.changeFrame(5, i + 2);
        h.playSound(CM_SND_TAP, 1, 0);
        h.touchInitAll();
        return;
      case 8: // 0x50848
        if (this.count > 0) {
          this.closePage();
          this.UI_SetComponentAction(8, 0, false);
          h.playSound(CM_SND_BACK, 1, 0);
          h.touchInitAll();
        }
        return;
      case 9: case 12: { // 0x508e8
        const n = h.game.countEnableProfile(s8(this.charIdx)) & 0xff;
        if (n === 0) this.cmPopupState(0); // GetCountEnableProfile == 0: the locked message, no ClosePage (0x50a28)
        else this.closePage();
        this.restoreCharCompAction(i);
        h.playSound(CM_SND_TAP, 1, 0);
        h.touchInitAll();
        return;
      }
      case 10: case 11: // next / previous character 0x5094c / 0x509a8
        this.menu.keyLeftRight(i === 10 ? 8 : 4);
        this.cmSetCharIndex(s8(this.menu.getCurSel()));
        this.uiChangeCharacter(s8(this.charIdx));
        this.UI_SetComponentAction(i, 0, false);
        h.playSound(CM_SND_TAP, 1, 0);
        h.touchInitAll();
        return;
      case 0x17: // back 0x50858
        this.closePage();
        this.UI_SetComponentAction(0x17, 0, false);
        h.cGVar.f7c = 0; // strb 0,[cGVar+0x7c] 0x50890
        h.playSound(CM_SND_BACK, 1, 0);
        h.touchInitAll();
        break;
      default: break; // 13..22: the DEFAULT arm (display-only cells)
    }
  }
}

export function createCharMenu(/** @type {any} */ host, /** @type {any} */ id) { return new CharMenu(host, id); }
