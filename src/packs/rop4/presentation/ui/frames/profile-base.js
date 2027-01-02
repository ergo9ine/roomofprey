// @ts-check
/**
 * Pack-4 `ProfileBase` (frame id 5, UI scene 5 "5_COLLEC_PRO02": the character profile list): the portrait of the character picked in the
 * CharMenu hub, ten profile cells (2 x 5) and the selected profile's "NN.subject" / room lines. Ported from `ProfileBase::*` 0xc3840-0xc48e4
 * (ctor 0xc48e4) and replayed against the shipped frame under Unicorn (tools/rop-audit/rop4-notebook-a-cpu.py scenarios `pf_*`,
 * tests/rop4-parity-notebook-profile.test.js). Both CharMenu buttons that lead here (comps 9 and 12, CharMenu::onReleasedComponent
 * 0x508e8) call the same `ChangeFrame(2, 5)`; the profile detail page is the CollectDetail frame (caller 5, frames/collectdetail.js).
 *
 * Fields: [0x7a] pressed component (s16, -1 none), [0x7c] press state byte (1 / 3 on a cell, -1), [0x7d] profile count of the character,
 * [0x7e] a cell was selected (the "more" button is up), [0x7f] PB_SetSelectProfile (comp - 9; read by nobody), [0x80] / [0x84] the portrait
 * images (LoadGbm 0x85a + c / 0x863 + c), [0x88] the character, [0x89] the 20-byte "NN." + subject line, [0xa0] the room name of the
 * selected profile (a pointer into the CSV), [0xa4] Menu (SetMenu(2, 5, n)).
 *
 * Components of scene 5: 2 / 3 paper and chain, 4..7 side buttons (profile / keyword / ending / mission), 8 the profile panel,
 * 9 the portrait, 10 the list background, 11..20 the ten profile cells, 21 the "more" button (opens CollectDetail), 22 back, 23 close.
 * `PF_SetInfo 0xc39a8` and `PB_GetSelectProfile 0xc38ac` have no callers in the shipped code and are not ported.
 */

import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';
import { applyRoP4Patch } from '../../../domain/patches/policy.js';

export const PF_SCENE = 5;
export const PF_PORTRAIT_A = 0x85a; // PF_LoadCharProfileImg: GrpMgr::LoadGbm(0x850 + 0xa + c) 0xc40d0
export const PF_PORTRAIT_B = 0x863; // GrpMgr::LoadGbm(0x860 + 3 + c) 0xc40f0

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);
const cbytes = (/** @type {any} */ s) => Array.from(s, (/** @type {any} */ c) => c.charCodeAt(0) & 0xff);
const itoa2 = (/** @type {any} */ v) => (v > 0 ? String(v).padStart(2, '0') : '00'); // MC_knlSprintk "%02d." keeps negative numbers, see titleLine

/** The records a ProfileBase run touches (for the page's preloader): the nine portrait pairs. */
export function profileAssets() {
  const containers = /** @type {any} */ ([]);
  for (let c = 0; c < 9; c += 1) containers.push(`df${PF_PORTRAIT_A + c}_0`, `df${PF_PORTRAIT_B + c}_0`);
  return { containers, defs: [] };
}

export class ProfileBase extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.pressed = 0; // [0x7a]
    this.pressState = 0; // [0x7c]
    this.count = 0; // [0x7d]
    this.selected = 0; // [0x7e]
    this.selectProfile = 0; // [0x7f]
    this.imgA = /** @type {any} */ (null); // [0x80]
    this.imgB = /** @type {any} */ (null); // [0x84]
    this.charIdx = 0; // [0x88]
    this.line = /** @type {any} */ ([]); // [0x89] (0x14 bytes)
    this.room = /** @type {any} */ (null); // [0xa0]
    this.menu = /** @type {any} */ (null); // [0xa4]
  }

  /** CharMenu::CM_GetCharIndex() through the cGVar cell CreateFrame filled (0x98688 str r8,[cGVar+0xd8]). */
  cmCharIndex() {
    const cm = this.host.cGVar.frameRef?.[4];
    if (!cm) throw new RangeError('rop4 ProfileBase: no CharMenu was ever created (cGVar[0xd8] is NULL: the native reads the ELF header)');
    return s8(cm.charIdx);
  }

  /** The profile id of list slot i (gd+0x2e6+2i, filled by GetCountEnableProfile). */
  idAt(/** @type {any} */ i) { return this.host.game.profileIdAt(i); }

  /** The "%02d." + subject line and the room pointer of the selected profile (Init 0xc4668-0xc4734, ReturnFrameLoad 0xc41a4-0xc4270, the cell tap 0xc3c98-0xc3d7c). */
  setLine(/** @type {any} */ charIdx) {
    const h = this.host;
    const id = this.idAt(s16(this.menu.getCurSel()));
    const row = h.services.csvRows.profile(id);
    const n = id - 10 * charIdx + 1;
    this.line = [...cbytes(`${n < 0 ? String(n) : itoa2(n)}.`), ...row.subject];
    this.room = h.services.csvRows.room(s8(row.b1)).name;
  }

  /** ProfileBase::PF_LoadCharProfileImg 0xc4088. */
  pfLoadCharProfileImg() {
    const h = this.host;
    const ci = s8(this.charIdx);
    const img = (/** @type {any} */ id) => { const rec = `df${id}_0`; const c = h.images.childData(rec, 0); return { rec, child: null, w: c.w, h: c.h }; };
    this.imgA = img(PF_PORTRAIT_A + ci);
    this.imgB = img(PF_PORTRAIT_B + ci);
  }

  pfFreeCharProfileImg() { this.imgA = /** @type {any} */ (null); this.imgB = /** @type {any} */ (null); } // 0xc404c

  /** ProfileBase::Init 0xc446c. */
  init() {
    const h = this.host;
    if (!this.menu) this.menu = new Menu();
    for (const c of [2, 3, 4, 5, 6, 7]) this.UI_SetComponentActivated(c, true);
    this.UI_SetComponentAction(4, 1, false);
    this.UI_SetComponentActivated(8, true);
    this.UI_SetComponentActivated(9, true);
    this.charIdx = this.cmCharIndex(); // PF_SetCharIndex(CM_GetCharIndex())
    this.pfLoadCharProfileImg();
    this.UI_SetComponentActivated(0xa, true);
    this.count = h.game.countEnableProfile(s8(this.cmCharIndex())) & 0xff;
    if (s8(this.count) > 0) {
      for (let k = 0; k < s8(this.count); k += 1) {
        const comp = 0xb + k;
        this.UI_SetComponentActivated(comp, true);
        const sw = h.game.getSwitchProfile(s8(this.idAt(k)));
        if (sw === 1) this.UI_SetComponentAction(comp, 2, false);
        else if (sw === 2) this.UI_SetComponentAction(comp, 0, false);
      }
    }
    if (h.cGVar.f0a === 0) h.csvLoad?.([4, 9]);
    if (s8(this.count) > 0) this.setLine(s8(this.charIdx));
    this.menu.setMenu(2, 5, s8(this.count));
    this.menu.closeMenu();
    this.UI_SetComponentActivated(0x16, true);
    this.UI_SetComponentSingle(0x17, true);
    this.selected = 0;
    this.pressState = -1;
    this.pressed = -1;
  }

  free() { // 0xc43f4
    const h = this.host;
    if (h.cGVar.f0a === 0) h.csvFree?.([4, 9]);
    this.menu = /** @type {any} */ (null);
    this.pfFreeCharProfileImg();
  }

  keyPressed() {} // 0xc388c
  keyReleased() {} // 0xc3890

  resume() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(false); } // 0xc4104
  pause() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(true); } // 0xc4134
  process() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.checkAndPlaySound?.(); } // 0xc43c8

  /** ProfileBase::CallFrameFree 0xc4284 (the menu build keeps the CSV loaded only while the frame is on top). */
  callFrameFree() {
    const h = this.host;
    if (h.cGVar.f0a !== 0) return;
    h.csvFree?.([4, 9]);
    this.line = /** @type {any} */ ([]);
    this.room = /** @type {any} */ (null);
  }

  /** ProfileBase::ReturnFrameLoad 0xc4164: the CSV and the selected profile's lines are rebuilt (menu only unless ROP4-B23). */
  returnFrameLoad() {
    const h = this.host;
    if (h.cGVar.f0a !== 0) {
      if (s8(this.count) > 0 && applyRoP4Patch(h.patchPolicy, 'ROP4-B23', 'profileBase.inGameReturnRefresh', { charIdx: s8(this.charIdx) })) {
        this.setLine(this.cmCharIndex());
      }
      return;
    }
    h.csvLoad?.([4, 9]);
    this.setLine(this.cmCharIndex());
  }

  preRender(/** @type {any} */ g) { // 0xc3840
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
  }

  /** ProfileBase::PostRender 0xc42e0. */
  postRender(/** @type {any} */ g) {
    const t = this.host.text;
    if (s8(this.count) !== 0 && this.selected !== 0) {
      t.setColor(0x260b00); t.setOutColor(0x645a4e);
      t.drawOutText((g.width >> 1) + 0x37, (g.height >> 1) + 0x14, this.line);
      t.setColor(0x222222); t.setOutColor(0x948b7f);
      t.drawOutText((g.width >> 1) + 0x37, (g.height >> 1) + 0x28, this.room);
    }
    this.pfDrawCharProfileImg(g);
    this.UI_DrawSingleComponent(g, 0x17);
  }

  /** ProfileBase::PF_DrawCharProfileImg 0xc3f9c. */
  pfDrawCharProfileImg(/** @type {any} */ g) {
    g.drawImage(this.imgB, this.UI_GetComponentPositionX(9, true), this.UI_GetComponentPositionY(9, true), 9);
    g.drawImage(this.imgA, this.UI_GetComponentPositionX(8, true), this.UI_GetComponentPositionY(8, true), 9);
  }

  /** ProfileBase::onPressedComponent 0xc38e8. */
  onPressedComponent(/** @type {any} */ i) {
    const c = s16(i);
    if (c >= 0xb && c <= 0x14) {
      const a = this.UI_GetComponentAction(c) & 0xff;
      if (a === 0) { this.pressState = 1; this.UI_SetComponentAction(c, 1, false); } else if (a === 2) { this.pressState = 3; this.UI_SetComponentAction(c, 3, false); }
      this.selectProfile = s8(c - 9); // PB_SetSelectProfile
      this.pressed = c;
    } else if (c >= 0x15 && c <= 0x17) {
      this.UI_SetComponentAction(c, 1, false);
      this.pressed = c;
    } else this.pressed = c;
  }

  /** ProfileBase::onDraggedComponent 0xc38b4. */
  onDraggedComponent() {
    const p = s16(this.pressed);
    if (p === 0) return;
    const h = this.host;
    if (p === -1 && applyRoP4Patch(h.patchPolicy, 'ROP4-B23', 'profileBase.dragPressedGuard', { pressed: p })) return;
    const isUnreadCell = p >= 0xb && p <= 0x14 && h.game.getSwitchProfile(s8(this.idAt(p - 0xb))) === 1;
    const restAction = isUnreadCell
      && applyRoP4Patch(h.patchPolicy, 'ROP4-B23', 'profileBase.preserveNewDragBadge', { comp: p })
      ? 2
      : 0;
    this.UI_SetComponentAction(p, restAction, false);
    this.pressed = -1;
  }

  /** ProfileBase::onReleasedComponent 0xc3b98. */
  onReleasedComponent(/** @type {any} */ i) {
    const h = this.host;
    if (s16(this.pressed) === -1) return;
    const c = s16(i);
    const k = c - 5;
    if (k < 0 || k > 0x12) { this.pressState = -1; return; }
    if (c >= 5 && c <= 7) {
      h.changeFrame(5, c + 2);
      this.pressState = -1;
      h.touchInitAll();
    } else if (c >= 0xb && c <= 0x14) this.cellReleased(c);
    else if (c === 0x15) {
      if (h.game.getSwitchProfile(s8(this.idAt(s16(this.menu.getCurSel())))) !== 0) {
        h.game.setSwitchProfile(s8(this.idAt(s16(this.menu.getCurSel()))), 1);
        this.UI_SetComponentAction(0x15, 0, false);
      }
      h.cGVar.fc = 5;
      h.changeFrame(2, 6);
      this.pressState = -1;
      h.touchInitAll();
    } else if (c === 0x16) {
      h.changeFrame(3, 4);
      this.UI_SetComponentAction(0x16, 0, false);
      this.pressState = -1;
      h.touchInitAll();
    } else if (c === 0x17) {
      h.changeFrame(4, 2);
      this.UI_SetComponentAction(0x17, 0, false);
      this.pressState = -1;
      h.touchInitAll();
    } else this.pressState = -1; // comps 8 / 9 / 10: the default arm
  }

  /** A profile cell (comps 11..20) released (0xc3c60). */
  cellReleased(/** @type {any} */ c) {
    const h = this.host;
    const cur = s16(this.menu.getCurSel());
    const n = s8(this.count);
    const rem = cur - n * Math.trunc(cur / n); // __aeabi_idivmod(cur, count)
    if (rem === c - 0xb) { // the selected cell tapped again
      if (this.selected === 0) {
        this.selected = 1;
        this.UI_SetComponentActivated(0x15, true);
      } else {
        const id = s8(this.idAt(s16(this.menu.getCurSel())));
        if ((h.game.getSwitchProfile(id) & 0xff) !== 0) {
          h.game.setSwitchProfile(id, 1);
          this.UI_SetComponentAction(c, 1, false);
        }
        h.changeFrame(2, 6);
        h.cGVar.fc = 5;
      }
    } else {
      this.menu.setCurSel(c - 0xb);
      this.setLine(this.cmCharIndex());
      for (let k = 0; k < 10; k += 1) {
        const comp = k + 0xb;
        if (comp === c) continue;
        const a = this.UI_GetComponentAction(comp) & 0xff;
        if (a === 1) this.UI_SetComponentAction(comp, 0, false);
        else if (a === 3) this.UI_SetComponentAction(comp, 2, false);
      }
      if (this.selected === 0) {
        this.selected = 1;
        this.UI_SetComponentActivated(0x15, true);
      }
    }
    this.pressState = -1;
    h.touchInitAll();
  }
}

export function createProfileBase(/** @type {any} */ host, /** @type {any} */ id) { return new ProfileBase(host, id); }
