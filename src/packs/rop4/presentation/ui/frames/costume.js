// @ts-check
/**
 * Pack-4 costume pages: `CostumePageList` (frame id 17, UI scene 18), `CostumePageIndividually` (18, scene 20) and `CostumePageBase`
 * (16, scene 17: the in-game character picker that calls the list). Ported from `CostumePageBase::*` 0x58368-0x59310,
 * `CostumePageList::*` 0x5ccb4-0x5e240 and `CostumePageIndividually::*` 0x5b50c-0x5ccb4 and replayed against the shipped frames under
 * Unicorn (tools/rop-audit/rop4-notebook-c-cpu.py scenarios `cl_*` / `ci_*` / `cb_*`, tests/rop4-parity-notebook-costume.test.js). The
 * purchase page (19, `CostumePageBuy`) is frames/costume-buy.js.
 *
 * The costume value protocol (decoded from the three classes; the old costume4.js folded it as "undecoded"):
 *  - a character carries FOUR parts k = 0..3 = the four sprite sheets of `SP_GetCharGbmIdx(c, k)`; the sheet shown is
 *    `SP_GetCharGbmIdx(c, k) + value(k)` where value(k) is the part's costume number 0..5 (`SP_LoadCharSprite` 0xcb014);
 *  - the list page keeps the four numbers of the character it shows in cells [this+0x755..0x758] (0xff = not read yet:
 *    CPL_LoadCharSpr 0x5d95c fills each from `GameData::GetCostume(false, c, k)`); a set button (comps 7..11 = sets 1..5) that is
 *    fully unlocked (GetHaveCostume(c, set, 4)) writes the set number to the cells of parts 1..3 (0x5d8c8-0x5d8ec); the default
 *    button zeroes them (0x5d810); a partly unlocked set opens CostumePageIndividually, a set with none of parts 1..3 the purchase
 *    page; the Apply button (comp 0x20) stores the cells with `CPL_ChangeCostume` 0x5d190 (SetUserCostume parts 0..3, mission 6
 *    for any non-default equip, then QuickSave);
 *  - GetHaveCostume(c, set, part) is the unlock bit c * 30 + set * 6 + part (part 4 = "the whole set", parts 1..3 = the pieces).
 */

import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';
import { spriteResource, spDrawEff } from '../../render/ui-sprite.js';
import { ROP4_CHAR_GBM_IDS, rop4CharSpriteDef } from '../../assets/character-sprites.js';

export const COSTUME_SND_BACK = 0x652; // PlaySound(0x650 + 2)
export const COSTUME_SND_TAP = 0x656; // PlaySound(0x650 + 6)
export const COSTUME_SND_PICK = 0x66a; // CostumePageIndividually 0x5c6b8: 0x660 + 0xa
export const COSTUME_PICTURE_BASE = 0x85a; // CP_SetCharIndex: GrpMgr::LoadGbm(0x850 + 0xa + c) 0x58bb8
export const COSTUME_LIST_FRAME = 0x11;
export const COSTUME_INDIV_FRAME = 0x12;
export const COSTUME_BUY_FRAME = 0x13;
const TEXT_FG = 0xcbc4ba;
const TEXT_BG = 0x222222;
const TEXT_FG_DIM = 0x948b7f;

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);

/** The records a costume page run touches (for the page's preloader): the character sheets / definitions and the base page picture. */
export function costumeAssets() {
  const containers = /** @type {any} */ ([]);
  const defs = /** @type {any} */ ([]);
  for (let c = 0; c < 9; c += 1) {
    containers.push(`df${COSTUME_PICTURE_BASE + c}_0`);
    defs.push(rop4CharSpriteDef(c, true), rop4CharSpriteDef(c, false));
    for (let k = 0; k < 4; k += 1) {
      // sheet k with the costume numbers 0..6 (value 6 = the dummy part of the event switch 107)
      for (let v = 0; v < (k === 0 ? 1 : 7); v += 1) containers.push(`df${ROP4_CHAR_GBM_IDS[c][k] + v}_0`);
    }
  }
  return { containers, defs };
}

/** A sprite slot (tag_Sprite_Resource at this + base + 0x48 * i): `res` once loaded, the frame byte (+0x40) survives a free. */
const newSlots = () => Array.from({ length: 12 }, () => ({ res: null, frame: { value: 0 } }));

/**
 * SpriteMgr::SP_LoadCharSprite(slot, SP_GetCharSprIdx(c), sheet0..3) 0xcb014: the character definition with the four sheets
 * `SP_GetCharGbmIdx(c, k) + values[k]` (16-bit sums, as the `short` arguments).
 */
function loadCharSprite(/** @type {any} */ h, /** @type {any} */ slot, /** @type {any} */ c, /** @type {any} */ values) {
  const defId = rop4CharSpriteDef(c, s8(h.options[0x16 - 0x12]) === 1);
  const res = spriteResource(h.images.def(defId), 0);
  res.containers = [0, 1, 2, 3].map((/** @type {any} */ k) => `df${(ROP4_CHAR_GBM_IDS[c][k] + values[k]) & 0xffff}_0`);
  slot.res = res;
}

/** SpriteMgr::SP_DrawSprite_Res(g, res, 0x18, 0, frame, x, y, 0x22, -1, -1) of the character sprite (centred on the screen's bottom). */
function drawCharSprite(/** @type {any} */ h, /** @type {any} */ g, /** @type {any} */ slot, /** @type {any} */ x, /** @type {any} */ y) {
  const r = slot.res;
  if (!r) return;
  spDrawEff(g, r.def, (/** @type {any} */ child, /** @type {any} */ sub) => h.images.handle(r.containers[child], sub), 0x18, 0, slot.frame, x, y, -1, -1, false);
}

/** The newest frame of the stack with `pred` ([cGVar+0xd8] CharMenu, [cGVar+0xf0] the list page: the object pointers CreateFrame keeps). */
function findFrame(/** @type {any} */ h, /** @type {any} */ pred) {
  for (let f = h.frame; f; f = f.prev) if (pred(f)) return f;
  return null;
}

/** The CSV 12 row text bytes (CSVData::Set_Costume 0x4e554: +4 .. +0x10 = four C strings) of the row (c, k). */
function costumeText(/** @type {any} */ h, /** @type {any} */ row, /** @type {any} */ field) {
  return h.services.costumeRows.text(row, field);
}

/** Base pre/post chrome shared by the three pages: the frame is cleared to black (0x58724 / 0x5d11c / 0x5bcc4). */
function blackFill(/** @type {any} */ g) {
  g.setColor(0xff000000);
  g.fillRect(0, 0, g.width, g.height);
}

export class CostumePageBase extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.menu = /** @type {any} */ (null); // [0x7c]
    this.picture = /** @type {any} */ (null); // [0x80]
    this.sprites = newSlots(); // [0x84 + 0x48 i]
    this.pressed = 0; // [0x3e6] s16
    this.charIdx = 0; // [0x3e4]
    this.count = 0; // [0x3e5]
  }

  cpGetCharIndex() { return s8(this.charIdx); } // 0x58368

  /** CostumePageBase::Init 0x58f48. */
  init() {
    const h = this.host;
    this.count = h.game.countEnableChar(true) & 0xff;
    if (!this.menu) this.menu = new Menu();
    this.menu.setMenu(1, 1, s8(this.count));
    this.menu.setPage(9);
    if (h.cGVar.f0a !== 0) {
      const cm = findFrame(h, (/** @type {any} */ f) => typeof f.cmSetCharIndex === 'function');
      this.menu.setCurSel(cm.menu.getCurSel()); // [[cGVar+0xd8] + 0x7c]->GetCurSel() 0x58fbc
      this.UI_SetComponentActivated(1, true);
    } else {
      this.menu.closeMenu();
      this.UI_SetComponentActivated(1, true);
    }
    if (h.cGVar.f0a === 0) { // 0x590c8: the menu run loads its own components and the costume record
      for (const c of [4, 5, 0x21, 0x22]) this.UI_SetComponentSingle(c, true);
      h.fs.loadCostumeData?.(); // FS_LoadCostumeData 0x8d3e0
    }
    this.UI_SetComponentSingle(6, true);
    this.UI_SetComponentAction(6, 1, false); // 0x59004-0x59014
    this.UI_SetComponentActivated(2, true);
    if (s8(h.options[10]) === 1 && h.cGVar.f7d === 0) { // 0x59030-0x59130: the paper slides in, UI_OnSpriteEndFrame(1, 0xd) does the rest
      this.UI_SetComponentAction(1, 0xd, false);
      return;
    }
    this.cpSetCharIndex(this.menu.getCurSel());
    this.cpInitCharacter(s8(this.count));
    this.UI_SetComponentAction(1, 8, false);
    this.UI_SetComponentActivated(0x1d, true);
    this.UI_SetComponentSingle(0x20, true);
  }

  free() { // 0x58ef8
    this.menu = /** @type {any} */ (null);
    this.cpFreeCharSpr();
    this.picture = /** @type {any} */ (null);
  }

  keyPressed() {} // 0x58378
  keyReleased() {} // 0x5837c

  uiInitComponents() {} // 0x58380

  resume() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(false); } // 0x58558
  pause() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(true); } // 0x58588
  process() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.checkAndPlaySound?.(); } // 0x5876c
  preRender(/** @type {any} */ g) { blackFill(g); } // 0x58724

  callFrameFree() { this.cpFreeCharSpr(); this.picture = /** @type {any} */ (null); } // 0x587e0

  cpFreeCharSpr() { for (const s of this.sprites) s.res = null; } // 0x58798

  /** CostumePageBase::CP_SetCharIndex(i) 0x58b64: the list byte of slot i and its picture. */
  cpSetCharIndex(/** @type {any} */ i) {
    const h = this.host;
    this.charIdx = h.game.charListAt(i & 0xff) & 0xff; // ldrb [gd + i + 0x1848] 0x58b90
    this.picture = { rec: `df${COSTUME_PICTURE_BASE + s8(this.charIdx)}_0`, child: null }; // GrpMgr::LoadGbm(0x850 + 0xa + c) 0x58bc0
    const c = h.images.childData(this.picture.rec, 0);
    this.picture.w = c.w; this.picture.h = c.h;
  }

  /**
   * CostumePageBase::CP_LoadCharSpr(c) 0x58808: part k = the equipped value, or (0) the EVENT value of the picker's current character
   * (GetEventCostume(gd, CP_GetCharIndex(), k) 0x58894: the index of the page, not `c`).
   */
  cpLoadCharSpr(/** @type {any} */ c) {
    const h = this.host;
    const values = [0, 1, 2, 3].map((/** @type {any} */ k) => {
      const user = h.game.getUserCostume(c, k) & 0xff;
      return user !== 0 ? s8(user) : s8(h.game.getEventCostume(this.cpGetCharIndex(), k));
    });
    loadCharSprite(h, this.sprites[c], c, values);
  }

  /** CostumePageBase::CP_ChangeCharSpr(c) 0x589b4. */
  cpChangeCharSpr(/** @type {any} */ c) {
    this.cpFreeCharSpr();
    this.cpLoadCharSpr(c);
    for (let k = 0x12; k !== 0x1b; k += 1) this.UI_SetComponentActivated(k, false);
    this.UI_SetComponentActivated(c + 0x12, true);
  }

  /** CostumePageBase::CP_InitCharacter(n) 0x58a10. */
  cpInitCharacter(/** @type {any} */ n) {
    if (n === 0) return;
    const h = this.host;
    this.cpLoadCharSpr(this.cpGetCharIndex());
    this.UI_SetComponentActivated(8, true);
    for (let i = 0; i < 9; i += 1) {
      const comp = 9 + i;
      this.UI_SetComponentActivated(comp, true);
      if (n > 0) {
        let k = 0;
        do {
          const v = h.game.charListAt(k);
          k += 1;
          if (v === i) this.UI_SetComponentActivated(comp, false);
        } while (n > s8(k));
      }
    }
    this.UI_SetComponentActivated(this.cpGetCharIndex() + 0x12, true);
    this.UI_SetComponentActivated(7, true);
    if (n > 1) { this.UI_SetComponentActivated(0x1b, true); this.UI_SetComponentActivated(0x1c, true); }
  }

  /** CostumePageBase::ClosePage 0x58430. */
  closePage() {
    const h = this.host;
    if (s8(h.options[10]) === 1) {
      this.UI_SetComponentAction(1, 0xe, false);
    } else if (h.cGVar.f0a !== 0) h.changeFrame(4, 2);
    else h.changeFrame(3, 0);
    for (const [c, on] of [[8, false], [0x1d, false]]) this.UI_SetComponentActivated(c, on);
    this.UI_SetComponentSingle(0x20, false);
    for (let c = 9; c !== 0x12; c += 1) { this.UI_SetComponentActivated(c, false); this.UI_SetComponentActivated(c + 9, false); }
    this.UI_SetComponentActivated(7, false);
    if (s8(this.count) > 0) { this.UI_SetComponentActivated(0x1b, false); this.UI_SetComponentActivated(0x1c, false); }
  }

  /** CostumePageBase::UI_OnSpriteEndFrame 0x58bd4 (comp 1: action 0xd = the paper opened, 0xe = it closed). */
  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ a) {
    const h = this.host;
    if (i !== 1) return;
    if (a === 0xd) {
      this.cpSetCharIndex(this.menu.getCurSel());
      this.cpInitCharacter(s8(this.count));
      this.UI_SetComponentAction(1, 8, false);
      this.UI_SetComponentActivated(0x1d, true);
      this.UI_SetComponentSingle(0x20, true);
    } else if (a === 0xe) {
      const p = s16(this.pressed);
      if (p === 3) h.changeFrame(3, h.cGVar.f0a !== 0 ? 4 : 0);
      else if (p === 0x1d) { if (h.cGVar.f0a !== 0) h.changeFrame(4, 2); else h.changeFrame(3, 0); }
    }
  }

  returnFrameLoad() { // 0x58eac
    this.cpSetCharIndex(this.menu.getCurSel());
    this.cpInitCharacter(s8(this.count));
    this.UI_SetComponentAction(6, 1, false);
  }

  postRender(/** @type {any} */ g) { // 0x585b8
    const h = this.host;
    if (this.UI_GetComponentAction(1) === 8) {
      const x = this.UI_GetComponentPositionX(7, true);
      const y = this.UI_GetComponentPositionY(7, true);
      g.drawImage(this.picture, x - 0xf, y, 9); // GrpMgr::DrawImage(g, [0x80], posX(7) - 0xf, posY(7), 9) 0x5869c
      drawCharSprite(h, g, this.sprites[this.cpGetCharIndex()], (g.width >> 1) - 0x19, g.height);
      this.UI_DrawSingleComponent(g, 0x20);
    }
    for (const c of [4, 5, 0x21, 6, 0x22]) this.UI_DrawSingleComponent(g, c);
  }

  onPressedComponent(/** @type {any} */ i) { // 0x583c0
    if (i - 3 < 0 || i - 3 > 0x1f) return;
    const bit = 1 << (i - 3);
    if (bit & 0x27000001) { // comps 3, 0x1b, 0x1c, 0x1d, 0x20
      this.UI_SetComponentAction(i, 1, false);
      this.pressed = i;
    } else if (bit & 0xc000000e) this.pressed = i; // comps 4, 5, 6, 0x21, 0x22
  }

  onDraggedComponent() { // 0x58384
    if (this.pressed === 0) return;
    this.UI_SetComponentAction(s16(this.pressed), 0, false);
    this.pressed = -1;
  }

  /** CostumePageBase::onReleasedComponent 0x58ce4. */
  onReleasedComponent(/** @type {any} */ i) {
    const h = this.host;
    const k = i - 3;
    let touch = 0; // r6
    let resetPressed = true;
    if (k >= 0 && k <= 0x1f) {
      switch (k) {
        case 0: case 0x1a: this.closePage(); touch = 1; resetPressed = false; break; // comps 3 / 0x1d: the page closes
        case 1: h.changeFrame(5, 0x14); touch = 1; break;
        case 2: h.changeFrame(5, 0x15); touch = 1; break;
        case 3: touch = 1; break;
        case 4: case 0x1d: // comps 7 / 0x20: the list of the shown character
          h.changeFrame(2, COSTUME_LIST_FRAME);
          this.UI_SetComponentAction(i, 0, false);
          touch = 1;
          break;
        case 0x18: case 0x19: // next / previous character
          this.menu.keyLeftRight(k === 0x18 ? 8 : 4);
          this.cpSetCharIndex(this.menu.getCurSel());
          this.cpChangeCharSpr(this.cpGetCharIndex());
          touch = 1;
          break;
        case 0x1e: h.changeFrame(5, 0x16); touch = 1; break;
        case 0x1f: h.changeFrame(5, 0x1d); touch = 1; break;
        default: touch = 0; break;
      }
    }
    if (touch === 0 && (i === 0x1d || i === 3)) resetPressed = false;
    if (i === 4 || i === 5 || i === 0x20 || i === 6) resetPressed = false;
    if (resetPressed) {
      const p = s16(this.pressed);
      if (p >= 0) { this.UI_SetComponentAction(p, 0, false); this.pressed = -1; }
    }
    if (touch !== 0) h.touchInitAll();
  }
}

export class CostumePageList extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.menu = /** @type {any} */ (null); // [0x3e8]
    this.sprites = newSlots(); // [0x3ec + 0x48 i]
    this.pressed = 0; // [0x74c] s16
    this.str = /** @type {any} */ (null); // [0x750] SDKString
    this.nowChar = 0; // [0x754]
    this.cells = [0, 0, 0, 0]; // [0x755..0x758]
  }

  cplGetNowChar() { return s8(this.nowChar); } // 0x5ccc4

  /** CostumePageList::Init 0x5dd38. */
  init() {
    const h = this.host;
    this.str = true;
    h.csvLoad?.([12]);
    if (!this.menu) this.menu = new Menu();
    this.menu.setMenu(6, 1, 6);
    this.menu.closeMenu();
    this.pressed = -1;
    this.cells = [0xff, 0xff, 0xff, 0xff];
    this.UI_SetComponentActivated(1, true);
    this.UI_SetComponentActivated(2, true);
    this.UI_SetComponentActivated(6, true);
    for (const c of [7, 8, 9, 0xa, 0xb, 0xc, 3, 0xd]) this.UI_SetComponentSingle(c, true);
    this.UI_SetComponentActivated(0x21, true);
    this.UI_SetComponentActivated(0xe, true);
    this.UI_SetComponentActivated(0x22, true);
    this.UI_SetComponentAction(6, 1, false);
    this.UI_SetComponentAction(1, 8, false);
    this.UI_SetComponentSingle(0x20, true);
    this.UI_SetComponentCollision(0x20, true);
    for (let c = 0xe; c !== 0x1d; c += 1) this.UI_SetComponentSingle(c, true);
    this.cplInitCharacter();
    this.markOwned(5);
  }

  /**
   * The unlock marks of the sets 1..n (0x5df28-0x5dfd8 Init, 0x5dbfc-0x5dc7c ReturnFrameLoad): set s owns the three single
   * components 0x10 + 3 (s - 1) - 2 .. + 0 = part 3, 2, 1: action 1 where GetHaveCostume(c, s, part).
   */
  markOwned(/** @type {any} */ n) {
    const h = this.host;
    const c = this.cplGetNowChar();
    for (let s = 1, r7 = 0x10; s <= n; s += 1, r7 += 3) {
      if (h.game.getHaveCostume(c, s, 3)) this.UI_SetComponentAction(r7 - 2, 1, false);
      if (h.game.getHaveCostume(c, s, 2)) this.UI_SetComponentAction(r7 - 1, 1, false);
      if (h.game.getHaveCostume(c, s, 1)) this.UI_SetComponentAction(r7, 1, false);
    }
  }

  free() { // 0x5dcb8
    this.menu = /** @type {any} */ (null);
    this.str = /** @type {any} */ (null);
    this.cplFreeCharSpr();
    this.host.csvFree?.([12]);
  }

  keyPressed() {} // 0x5ccbc
  keyReleased() {} // 0x5ccc0
  uiInitComponents() {} // 0x5ccd4

  resume() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(false); } // 0x5cda4
  pause() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(true); } // 0x5cdd4
  process() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.checkAndPlaySound?.(); } // 0x5d164
  preRender(/** @type {any} */ g) { blackFill(g); } // 0x5d11c

  callFrameFree() { this.cplFreeCharSpr(); this.host.csvFree?.([12]); } // 0x5d38c

  cplFreeCharSpr() { for (const s of this.sprites) s.res = null; } // 0x5d344

  /** CostumePageList::CPL_InitCharacter 0x5dab8: the page's character = the picker's / the hub's current one. */
  cplInitCharacter() {
    const h = this.host;
    const menuFrame = findFrame(h, (/** @type {any} */ f) => f.rowSel !== undefined && f.episode !== undefined);
    if (menuFrame && s8(menuFrame.rowSel) === 3) { // [[cGVar+0xbc] + 0x7b] == 3 0x5dad8: the picker page (cGVar+0xec)
      const base = findFrame(h, (/** @type {any} */ f) => f instanceof CostumePageBase) ?? h.cGVar.costumeBase;
      this.nowChar = base.cpGetCharIndex() & 0xff;
    } else {
      const cm = findFrame(h, (/** @type {any} */ f) => typeof f.cmSetCharIndex === 'function'); // [cGVar+0xd8] CM_GetCharIndex 0x4fb40
      this.nowChar = s8(cm.charIdx) & 0xff;
    }
    this.cplLoadCharSpr(this.cplGetNowChar());
  }

  /** CostumePageList::CPL_LoadCharSpr(c) 0x5d95c. */
  cplLoadCharSpr(/** @type {any} */ c) {
    const h = this.host;
    for (let k = 0; k < 4; k += 1) if (this.cells[k] === 0xff) this.cells[k] = h.game.getCostume(false, c, k) & 0xff; // 0x5da8c
    loadCharSprite(h, this.sprites[c], c, this.cells.map(s8));
  }

  /** CostumePageList::CPL_ChangeCharSpr(c, a, b, d) 0x5d3bc: sheet 0 plain, sheets 1..3 + (d, b, a). */
  cplChangeCharSpr(/** @type {any} */ c, /** @type {any} */ a, /** @type {any} */ b, /** @type {any} */ d) {
    const h = this.host;
    this.cplFreeCharSpr();
    loadCharSprite(h, this.sprites[c], c, [0, d, b, a]);
  }

  /** CostumePageList::CPL_ChangeCostume 0x5d190: equip the four cells of the page's character. */
  cplChangeCostume() {
    const h = this.host;
    const [c0, c1, c2, c3] = this.cells;
    const c = this.cplGetNowChar();
    const nondefault = (c0 | c1 | c2 | c3) !== 0;
    if (nondefault) {
      if (c !== 0) h.game.setMissionSwitch(6, 1); // 0x5d2d4
      else if ((c0 | c1 | c2) !== 0 || c3 !== 6) h.game.setMissionSwitch(6, 1); // 0x5d2dc-0x5d308
    }
    h.game.setUserCostume(c, 0, c0);
    h.game.setUserCostume(c, 1, c1);
    h.game.setUserCostume(c, 2, c2);
    h.game.setUserCostume(c, 3, c === 0 && c3 === 6 ? 0 : c3); // 0x5d24c-0x5d330: character 0 never stores the dummy 6
    h.cVar.f10 = 4; // strb 4,[cVar+0x10] 0x5d2a4
    h.changeFrame(2, 0xd); // QuickSave
  }

  /** CostumePageList::UI_OnSpriteEndFrame = CostumePageBase's 0x58bd4 (the list has no paper-out arm that is reachable). */
  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ a) {
    const h = this.host;
    if (i !== 1) return;
    if (a === 0xe) {
      const p = s16(this.pressed);
      if (p === 3) h.changeFrame(3, h.cGVar.f0a !== 0 ? 4 : 0);
      else if (p === 0x1d) { if (h.cGVar.f0a !== 0) h.changeFrame(4, 2); else h.changeFrame(3, 0); }
    }
  }

  /** CostumePageList::ReturnFrameLoad 0x5db38 (back from the per-part page / the purchase page). */
  returnFrameLoad() {
    this.host.csvLoad?.([12]);
    this.UI_SetComponentAction(1, 8, false);
    this.markOwned(6);
    this.cplInitCharacter();
  }

  postRender(/** @type {any} */ g) { // 0x5ce04
    const h = this.host;
    const act = this.UI_GetComponentAction(1);
    if (act !== 8) return;
    drawCharSprite(h, g, this.sprites[this.cplGetNowChar()], g.width >> 1, g.height);
    for (const c of [0x20, 3, 7, act, 9, 0xa, 0xb, 0xc, 0xd]) this.UI_DrawSingleComponent(g, c);
    for (let c = 0xe; c !== 0x1d; c += 1) if (this.UI_GetComponentSingle(c)) this.UI_DrawSingleComponent(g, c);
    const base = this.cplGetNowChar() * 6;
    for (let k = 1; k <= 5; k += 1) { // the five set names: rows 6 * c + k of CSV 12
      h.text.setColor(TEXT_FG);
      h.text.setOutColor(TEXT_BG);
      const name = costumeText(h, base + k, 1);
      h.text.drawOutTextAnchorH((g.width >> 1) - 0x67, (g.height >> 1) - 0x5f + 0x19 * k, name, name.length, 0, g.width);
    }
    const str = h.strings.get(0x1d);
    h.text.drawSDKString((g.width >> 1) - 0x67, (g.height >> 1) + 0x37, 0xa0, str, 0, 0, str.n, 0, TEXT_FG, TEXT_BG, 1, 0, 0);
  }

  onPressedComponent(/** @type {any} */ i) { // 0x5cd40
    const k = i - 3;
    if (k < 0 || k > 0x1f) return;
    if ((1 << k) & 0xa00007f1) { // comps 3, 7..13, 0x20, 0x22
      this.UI_SetComponentAction(i, 1, false);
      this.pressed = i;
    }
  }

  onDraggedComponent() { // 0x5ccd8
    const p = s16(this.pressed);
    if (p < 0) return;
    const k = (this.pressed & 0xffff) - 3;
    if (k < 0 || k > 0x1f || !((1 << k) & 0xa00007f1)) return;
    this.UI_SetComponentAction(p, 0, false);
    this.pressed = -1;
  }

  /** CostumePageList::onReleasedComponent 0x5d508. */
  onReleasedComponent(/** @type {any} */ i) {
    const h = this.host;
    const k = i - 3;
    let touch = 0; // r1 at the tail 0x5d5f0
    if (k >= 0 && k <= 0x1f) {
      switch (i) {
        case 3: // back 0x5d5b0
          h.changeFrame(3, 0x10);
          this.UI_SetComponentAction(3, 0, false);
          h.playSound(COSTUME_SND_BACK, 1, 0);
          break;
        case 7: case 8: case 9: case 10: case 11:
          this.setButton(i);
          touch = 1;
          break;
        case 12: // set06 0x5d7c8: the per-part page
          h.changeFrame(2, COSTUME_INDIV_FRAME);
          this.UI_SetComponentAction(0xc, 0, false);
          h.playSound(COSTUME_SND_TAP, 1, 0);
          touch = 1;
          break;
        case 13: // default 0x5d810
          this.cells[3] = 0; this.cells[2] = 0; this.cells[1] = 0;
          this.cplChangeCharSpr(this.cplGetNowChar(), 0, 0, 0);
          this.UI_SetComponentAction(0xd, 0, false);
          h.playSound(COSTUME_SND_BACK, 1, 0);
          touch = 1;
          break;
        case 0x20: // apply 0x5d898
          this.cplChangeCostume();
          this.UI_SetComponentAction(0x20, 0, false);
          h.playSound(COSTUME_SND_BACK, 1, 0);
          touch = 1;
          break;
        case 0x22: // home 0x5d628
          h.changeFrame(4, h.cGVar.f0a === 0 ? 0 : 2);
          this.UI_SetComponentAction(0x22, 0, false);
          h.playSound(COSTUME_SND_BACK, 1, 0);
          touch = 1;
          break;
        default: break;
      }
    }
    if (s16(this.pressed) > 0) this.pressed = -1;
    if (touch !== 0) h.touchInitAll();
  }

  /** The set buttons (comps 7..11 = sets 1..5) 0x5d680. */
  setButton(/** @type {any} */ i) {
    const h = this.host;
    this.menu.setCurSel(i - 7);
    const c = this.cplGetNowChar();
    const set = s8(this.menu.getCurSel() + 1);
    let missing = 0;
    if (h.game.getHaveCostume(c, set, 4)) { // the whole set is unlocked: its number goes to parts 1..3 0x5d8c8
      const v = (this.menu.getCurSel() + 1) & 0xff;
      this.cells[1] = v; this.cells[3] = v; this.cells[2] = v;
      this.cplChangeCharSpr(c, s8(this.cells[3]), s8(this.cells[2]), s8(this.cells[1]));
    } else {
      for (let part = 3; part >= 1; part -= 1) if (!h.game.getHaveCostume(c, set, part)) missing += 1; // 0x5d72c
      if (missing === 3) { // nothing of the set: the purchase page
        h.cVar.c8 = 0x11;
        h.changeFrame(2, COSTUME_BUY_FRAME);
      } else h.changeFrame(2, COSTUME_INDIV_FRAME); // some parts: the per-part page
    }
    this.UI_SetComponentAction(i, 0, false);
    h.playSound(COSTUME_SND_TAP, 1, 0);
  }
}

export class CostumePageIndividually extends CostumePageList {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id); // CostumePageList::CostumePageList() 0x5e19c: the object layout of the list page, then its own cells
    this.menu = /** @type {any} */ (null); // [0x75c]
    this.slots = newSlots(); // [0x764 + 0x48 i]
    this.pressed = 0; // [0xac4]
    this.charIdx = 0; // [0xac6]
    this.tab = 0; // [0xac7]
    this.chosen = 0; // [0xac8]
    this.list = host.cGVar.costumeList; // [cGVar+0xf0]: the list page this page was called over
  }

  cpiGetNowChar() { return s8(this.charIdx); } // 0x5b514
  cpiGetTabIdx() { return s8(this.tab); } // 0x5b524

  free() { // 0x5c800
    this.menu = /** @type {any} */ (null);
    this.cpiFreeCharSpr();
    this.host.csvFree?.([12]);
  }
  keyPressed() {} // 0x5b50c
  keyReleased() {} // 0x5b510
  uiInitComponents() {} // 0x5b534
  preRender(/** @type {any} */ g) { blackFill(g); } // 0x5bcc4
  resume() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(false); } // 0x5b810
  pause() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(true); } // 0x5b840
  process() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.checkAndPlaySound?.(); } // 0x5bd0c

  callFrameFree() { this.cpiFreeCharSpr(); this.host.csvFree?.([12]); } // 0x5c348
  cpiFreeCharSpr() { for (const s of this.slots) s.res = null; } // 0x5c2f8

  /** CostumePageIndividually::Init 0x5c880. */
  init() {
    const h = this.host;
    const list = this.list;
    h.csvLoad?.([12]);
    for (const c of [1, 2, 6, 0x15]) this.UI_SetComponentActivated(c, true);
    this.UI_SetComponentAction(6, 1, false);
    this.UI_SetComponentAction(1, 8, false);
    for (const c of [3, 7, 8]) this.UI_SetComponentSingle(c, true);
    this.UI_SetComponentAction(8, 1, false); // 0x5c960: the first tab (part 3) highlighted
    const c = list.cplGetNowChar();
    for (let s = 0; s < 6; s += 1) { // the part-3 items the character owns (0x5c9c0-0x5ca64)
      const have = h.game.getHaveCostume(c, s, 3);
      if (have || s === 0) this.UI_SetComponentSingle(9 + s, true);
      if (s8(list.cells[3]) === s) this.UI_SetComponentSingle(0xf + s, true);
    }
    if (!this.menu) this.menu = new Menu();
    this.menu.setMenu(3, 3, 6);
    this.menu.setCurSel(s8(list.cells[3]));
    this.cpiLoadCharSpr(list.cplGetNowChar());
    this.tab = 3;
    this.charIdx = list.cplGetNowChar() & 0xff;
  }

  /** CPI_LoadCharSpr(c) 0x5be68: the list page's four cells. */
  cpiLoadCharSpr(/** @type {any} */ c) {
    loadCharSprite(this.host, this.slots[c], c, this.list.cells.map(s8));
  }

  /** CPI_ReturnLoadCharacter(c) 0x5bfcc: as above with the current menu choice for the open tab. */
  cpiReturnLoadCharacter(/** @type {any} */ c) {
    const v = this.list.cells.map(s8);
    const cur = this.menu.getCurSel();
    const tab = this.cpiGetTabIdx();
    if (tab === 2) v[2] = cur; else if (tab === 3) v[3] = cur; else if (tab === 1) v[1] = cur;
    loadCharSprite(this.host, this.slots[c], c, v);
  }

  /** CPI_ChangeCostume(c, tab, sel) 0x5c3a4: preview of one part. */
  cpiChangeCostume(/** @type {any} */ c, /** @type {any} */ tab, /** @type {any} */ sel) {
    this.cpiFreeCharSpr();
    const v = this.list.cells.map(s8);
    v[tab] = sel;
    loadCharSprite(this.host, this.slots[c], c, v);
  }

  /** CPI_ChangeTab 0x5b66c: which items / marks the open tab shows. */
  cpiChangeTab() {
    const h = this.host;
    const c = this.cpiGetNowChar();
    const tab = this.cpiGetTabIdx();
    for (let s = 0; s < 6; s += 1) {
      this.UI_SetComponentSingle(9 + s, false);
      this.UI_SetComponentSingle(15 + s, false);
      if (h.game.getHaveCostume(c, s, tab)) this.UI_SetComponentSingle(9 + s, true);
      else if (s === 0) this.UI_SetComponentSingle(9, true);
      if (s8(this.list.cells[tab]) === s) this.UI_SetComponentSingle(15 + s, true); // 0x5b69c / 0x5b758 + 0x5b788
    }
    this.menu.setCurSel(s8(this.list.cells[tab]));
    h.playSound(COSTUME_SND_TAP, 1, 0);
  }

  /** CPI_SetCheckComponent 0x5b5a0. */
  cpiSetCheckComponent() {
    for (let c = 0xf; c !== 0x15; c += 1) this.UI_SetComponentSingle(c, false);
    this.UI_SetComponentSingle(0xf + this.menu.getCurSel(), true);
  }

  /** CPI_ClosePage 0x5bd38. */
  cpiClosePage() {
    const h = this.host;
    this.UI_SetComponentAction(1, 0xe, false);
    for (const c of [3, 7, 8]) this.UI_SetComponentSingle(c, false);
    this.UI_SetComponentActivated(0x15, false);
    for (let s = 0; s < 6; s += 1) {
      this.UI_SetComponentActivated(9 + s, false);
      this.UI_SetComponentActivated(15 + s, false);
      if (h.game.getHaveCostume(this.cpiGetNowChar(), s, this.cpiGetTabIdx())) this.UI_SetComponentActivated(9 + s, true);
    }
  }

  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ a) { // 0x5b538
    const h = this.host;
    if (i !== 1 || a === 0xd || a !== 0xe) return;
    const p = s16(this.pressed);
    if (p === 3) h.changeFrame(3, 0x11);
    else if (p === 0x15) h.changeFrame(4, 2);
  }

  /** CostumePageIndividually::ReturnFrameLoad 0x5c16c (back from the purchase page). */
  returnFrameLoad() {
    const h = this.host;
    h.csvLoad?.([12]);
    const c = this.cpiGetNowChar();
    const tab = this.cpiGetTabIdx();
    for (let s = 0; s < 6; s += 1) {
      this.UI_SetComponentSingle(9 + s, false);
      this.UI_SetComponentSingle(15 + s, false);
      if (h.game.getHaveCostume(c, s, tab) || s === 0) this.UI_SetComponentSingle(9 + s, true);
      if (this.menu.getCurSel() === s) this.UI_SetComponentSingle(15 + s, true);
    }
    this.cpiReturnLoadCharacter(this.list.cplGetNowChar());
  }

  postRender(/** @type {any} */ g) { // 0x5b870
    const h = this.host;
    const act = this.UI_GetComponentAction(1);
    if (act !== 8) return;
    drawCharSprite(h, g, this.slots[this.cpiGetNowChar()], g.width >> 1, g.height);
    for (const c of [7, act, 3]) this.UI_DrawSingleComponent(g, c);
    for (let r = 9; r !== 0xf; r += 1) {
      if (this.UI_GetComponentSingle(r)) this.UI_DrawSingleComponent(g, r);
      if (this.UI_GetComponentSingle(r + 6)) this.UI_DrawSingleComponent(g, r + 6);
    }
    const title = h.strings.get(0x1d);
    h.text.setColor(TEXT_FG);
    h.text.setOutColor(TEXT_BG);
    h.text.drawSDKString((g.width >> 1) - 0x67, (g.height >> 1) - 0x46, 0xa0, title, 0, 0, title.n, 0, TEXT_FG_DIM, TEXT_BG, 1, 0, 0);
    const tab = this.cpiGetTabIdx();
    const row = this.cpiGetNowChar() * 6 + this.menu.getCurSel();
    const field = /** @type {any} */ ({ 1: 2, 2: 3, 3: 4 })[tab] ?? null; // +8 / +0xc / +0x10 (any other tab reads an unset local)
    const name = costumeText(h, row, field);
    h.text.drawOutTextAnchorH((g.width >> 1) - 0x37, (g.height >> 1) + 0x40, name, name.length, 1, g.width);
    if (this.UI_GetComponentSingle(0xf + this.menu.getCurSel()) && this.UI_GetComponentSingle(9 + this.menu.getCurSel())) {
      const have = h.strings.get(0x1c);
      h.text.setColor(TEXT_FG_DIM);
      h.text.setOutColor(TEXT_BG);
      h.text.drawSDKString((g.width >> 1) - 0x37, (g.height >> 1) + 0x54, 0xa0, have, 0, 0, have.n, 1, TEXT_FG_DIM, TEXT_BG, 1, 0, 0);
    }
  }

  onPressedComponent(/** @type {any} */ i) { // 0x5b5f8
    if (i !== 3 && i !== 0x15) return;
    this.UI_SetComponentAction(i, 1, false);
    this.pressed = i;
    this.host.playSound(COSTUME_SND_BACK, 1, 0);
  }

  onDraggedComponent() { // 0x5b580
    const p = s16(this.pressed);
    if (p === -1) return;
    this.UI_SetComponentAction(p, 0, false);
  }

  /** CostumePageIndividually::onReleasedComponent 0x5c510. */
  onReleasedComponent(/** @type {any} */ i, /** @type {any} */ j = undefined) {
    const h = this.host;
    if (i === 8) {
      if (j >= 0 && j <= 8) {
        if (j <= 2) { // the three tabs 0x5c6e4
          this.chosen = 0;
          this.tab = j === 0 ? 3 : j === 1 ? 2 : 1;
          this.UI_SetComponentAction(8, j + 1, false);
          this.cpiChangeTab();
        } else this.chooseItem(j);
      } else return; // no arm for j > 8
    } else if (i === 0x15) h.changeFrame(4, 2);
    else if (i === 3) h.changeFrame(3, 0x11);
    else return;
    h.touchInitAll();
  }

  /** The six item cells (rectangles 3..8 of comp 8) 0x5c594. */
  chooseItem(/** @type {any} */ j) {
    const h = this.host;
    const c = this.cpiGetNowChar();
    const tab = this.cpiGetTabIdx();
    const cur = this.menu.getCurSel();
    const curMod = cur - 6 * Math.trunc(cur / 6); // 0x5c59c-0x5c5bc: the magic-number remainder
    if (j - 3 === curMod && this.chosen !== 0) { // the highlighted cell again 0x5c738
      if (j === 3) return;
      if (!h.game.getHaveCostume(c, this.menu.getCurSel(), tab)) { // not unlocked: the purchase page
        h.cVar.c8 = 0x12;
        h.changeFrame(2, COSTUME_BUY_FRAME);
        h.playSound(COSTUME_SND_TAP, 1, 0);
      }
      this.markChosen();
      return;
    }
    this.menu.setCurSel(j - 3); // 0x5c5cc
    this.cpiChangeCostume(c, tab, this.menu.getCurSel());
    for (let k = 0xf; k !== 0x15; k += 1) this.UI_SetComponentSingle(k, false);
    this.UI_SetComponentSingle(0xf + this.menu.getCurSel(), true);
    if (h.game.getHaveCostume(c, this.menu.getCurSel(), tab)) this.list.cells[tab] = this.menu.getCurSel() & 0xff; // 0x5c7cc
    else if (j === 3) this.list.cells[tab] = 0; // 0x5c69c
    h.playSound(COSTUME_SND_PICK, 1, 0);
    this.markChosen();
  }

  markChosen() { if (this.chosen === 0) this.chosen = 1; } // 0x5c6d4
}

/** GameImpl::CreateFrame 0x97f88 stores each new page object in the cGVar cells the pages read: +0xec base, +0xf0 list, +0xf4 per-part. */
export function createCostumePageBase(/** @type {any} */ host, /** @type {any} */ id) {
  const f = new CostumePageBase(host, id);
  host.cGVar.costumeBase = f; // 0x98510
  return f;
}
export function createCostumePageList(/** @type {any} */ host, /** @type {any} */ id) {
  const f = new CostumePageList(host, id);
  host.cGVar.costumeList = f; // 0x984e4
  return f;
}
export function createCostumePageIndividually(/** @type {any} */ host, /** @type {any} */ id) {
  const f = new CostumePageIndividually(host, id);
  host.cGVar.costumeIndiv = f; // 0x984b4
  return f;
}
