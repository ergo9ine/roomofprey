// @ts-check
/**
 * Pack-4 `GameFrame` HUD (frame id 2, UI scene 0): the side bar of buttons of the room (state 3), the system menu (state 4) and
 * the menu lock popup. Ported from `GameFrame::*` 0x93d7c-0x97954 (the UI half of the class: the room, the cursor, the camera and
 * the event manager are other modules; their cells reach this frame through the `host.gf` seam) and replayed against the shipped
 * frame under Unicorn (tools/rop-audit/rop4-ui-hud-cpu.py -> tests/fixtures/rop4-parity-ui/hud-*.json, tests/rop4-parity-ui-hud.test.js).
 *
 * GameFrame cells: [+0x94] hold counter (s8), [+0x95] quick-save phase, [+0x96] quick-save hold counter, [+0x99] GF state (0 load,
 * 1 change, 2 event, 3 room, 4 system menu), [+0x9a] pressed component (s16, -1 none), [+0xa9] menu lock popup shown, [+0xd0] delivery
 * UI shown, [+0xd4] lock popup text, [+0xd8] system menu header text, [+0xdc] Menu(2, 2, 4) (the system menu cursor, -1 at load),
 * [+0xe0] lock popup frame counter.
 *
 *  - SetGFState 0x96d00: 2 pauses the timers (Cursor hidden); 3 re-enters the room (pressed := -1, Cursor shown + CheckObject,
 *    UI scene 0, UI_SetFullScreenPosition(0), comps 5 and 7..12 single, 6 single unless an item is held, SetDeliveryUI, comp 4 follows
 *    the delivery flag); 4 opens the system menu (header text 0xd, comp 13 activated with the slide-in action 1 when option byte 10
 *    [cVar+0x1c] is 1, comp 5 action 1, comp 12 collision off, comp 17 single with action 1 / 0);
 *  - PostRender 0x96294: state 3 -> UI_DrawSubMenu 0x94b88 (single comps 5, 6, 8..12; the activated comps are painted by the UI
 *    interpreter before) and, with no item held, UI_DrawChangeIcon (comp 7); state 4 -> comps 5 and 17, then the header text at
 *    (X13 + 0x2e, centre y + 0x32) while comp 13 is neither sliding in (action 1) nor out (action 2); a lock popup draws last;
 *  - onPressedComponent 0x94628: state 3 comp 4 -> action 2, 6 / 7 -> both actions 1, 8..12 -> action 1, every press plays 0x652;
 *    state 4 comp 17 -> action 3, comp 13 row j <= 3 -> Menu cursor moves to j (art 3 + j) or, on the cursor row, art 7 + j;
 *  - onReleasedComponent 0x974c8: state 3 comps 4..12 -> SelectMenu(k) (the gate of GameData cells below); state 4 comp 17 ->
 *    UI_SetDefMot + SelectSystemMenu(4) + 0x656 + PlayGameBgMusic; comp 13 -> SelectSystemMenu(row) only past art 6 (a cursor-row
 *    second tap), else the 0x652 click;
 *  - UI_SetDefMot 0x947ac, UI_OnSpriteEndFrame 0x96ff8 (slide-in / slide-out ends), SelectSystemMenu 0x97128 (Save gate
 *    [gd+0x187b], Option (2,27), Help (2,25), Title StopSound + (1,0), Back), SetMenuLockPop 0x95228 / DrawMenuLockPop 0x950ec
 *    (30 frames) / FreeMenuLockPop 0x94bec, Touch_Proc 0x94ca8 (the lock popup is dismissed by any release).
 *
 * Seam `host.gf` (the cells of the other native modules): see `createGfSeam` in tests/helpers/rop4-hud-host.js for the doubles the
 * tests replay and src/ui/rop4/hudhost.js for the page's. Calls: cGByte(off) / cGSet(off, v) (the GameImpl statics [cG+9], [cG+0xf]),
 * gd(off) / gdSet(off, v) (GameData bytes), cursor.{isItemCursor, itemIdx, setShow, checkObject, changeCursorType, changeHandCursor},
 * timerPause / insTimerPause / allTimerPause, camera() = { x, y, w, h } (Camera +0xa / +0xc / +0xe / +0x10), isHero(), haveItem(i),
 * miniMapGate() (CSV 1 row byte of the current map), setMissionSwitch(i, v), playGameBgMusic() -> bgm id or -1, stopSound().
 */

import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';
import { spriteResource, spDrawEff } from '../../render/ui-sprite.js';
import { CollectPopup, drawItemIcon, CP_CONTAINERS, CP_DEFS } from './collection-popup.js';

export { CP_CONTAINERS, CP_DEFS };
export const GH_TIMER_DEF = 0x855; // GameData::TimerOn 0x929f8: SP_LoadSpriteRes(gd + 0x18bc, 0x855, 0x847)
export const GH_TIMER_IMG = 0x847;
export const GH_TIMER_STRIP = 'df2120_0'; // GrpMgr::LoadGbmMerGer(gd + 0x1904, 0x848) 0x92a30
/** Records the HUD frame draws beyond its scene (preload list for the browser host): the stopwatch art, the item icons, the collect popup. */
export const GH_CONTAINERS = Object.freeze(['df2119_0', GH_TIMER_STRIP, ...CP_CONTAINERS]);
export const GH_DEFS = Object.freeze([GH_TIMER_DEF, ...CP_DEFS]);
export const GH_QSAVE_COMP = 0x10; // the quick-save ring (UI scene 0 comp 16)
export const GH_QSAVE_HOLD = 0x19; // [+0x96] once the hold is long enough (> 0x18 frames)

export const GH_SND_HOVER = 0x652; // 1618
export const GH_SND_BACK = 0x656; // 1622
export const GH_STR_SYSTEM_MENU = 0xd; // the header of the system menu
export const GH_STR_LOCK = 0xc; // '사용 불가능 메뉴' (SetMenuLockPop(true))
export const GH_STR_LOCK_SAVE = 0x15; // '저장 불가능' (SetMenuLockPop(false))
export const GH_LOCK_FRAMES = 0x1e;
const GD_MENU_ITEM = 0x1840 + 0x39; // [gd+0x1879] timeline menu gate
const GD_MENU_CHAR = 0x1840 + 0x38; // [gd+0x1878] character menu gate
const GD_MENU_MAP = 0x1840 + 0x3a; // [gd+0x187a] minimap gate
const GD_MENU_SAVE = 0x1840 + 0x3b; // [gd+0x187b] save gate
const GD_TIMELINE_COUNT = 0x1900 + 0x2b; // [gd+0x192b]
const GD_USE_CHAR = 0x1840 + 0x15; // [gd+0x1855]: the use-char (GameData::InitUseChar 0x90020 copies the hero [gd+0] there)

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);

/** The digits of GameData::DrawTimer 0x923f0-0x92520: remain (ms, < 0 reads as 0) -> minutes / seconds / centiseconds (hours stripped). */
export function timerParts(/** @type {any} */ remain) {
  let t = remain < 0 ? 0 : remain;
  const h = s16(Math.trunc(t / 3600000)); // 0x36ee80
  t -= 3600000 * h;
  const m = s16(Math.trunc(t / 60000)); // 0xea60
  t -= 60000 * m;
  const sec = s16(Math.trunc(t / 1000));
  t -= 1000 * sec;
  if (t < 0) t = 0;
  const cs = Math.trunc(t / 10);
  const tens = (/** @type {any} */ v) => Math.trunc(v / 10);
  return { m10: tens(m), m1: m - 10 * tens(m), s10: tens(sec), s1: sec - 10 * tens(sec), c10: tens(cs), c1: cs - 10 * tens(cs) };
}

export class GameHud extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.state = 0; // [+0x99]
    this.pressed = 0; // [+0x9a] (the ctor stores 0; SetGFState(3) -1)
    this.lock = 0; // [+0xa9]
    this.lockCount = 0; // [+0xe0]
    this.lockStr = /** @type {any} */ (null); // [+0xd4]
    this.hdrStr = /** @type {any} */ (null); // [+0xd8]
    this.hold = 0; // [+0x94]
    this.quit = 0; // [+0x95]
    this.qhold = 0; // [+0x96]
    this.delivery = 0; // [+0xd0]
    this.sysMenu = new Menu(); // [+0xdc]
    this.collect = new CollectPopup(host); // [+0xac..+0xc8, +0xe8, +0x128..+0x130, +0x184]: the collect popup channels
    this.timerRes = /** @type {any} */ (null); // tag_Sprite_Resource of the stopwatch at gd + 0x18bc
    this.timerFrame = { value: 0 }; // [gd + 0x18fc]
  }

  get gf() { return this.host.gf; }
  get slide() { return s8(this.host.options[10]) === 1; } // [cVar+0x1c]

  init() { // GameFrame::Init 0x97720: SetGFState(0)
    this.state = 0;
    this.sysMenu.setMenu(2, 2, 4); // LoadGameRes 0x96be8
    this.sysMenu.setCurSel(-1);
    this.collect.init(); // InitCollectPopup 0x9779c
    this.host.cGVar.f0a = 1; // [_cGVar+0xa] := 1 0x9773c: a GameFrame is alive (the option / help / save frames read it)
    // the game itself (EventMgr, Cursor, Map, Camera, the VM) is the page's: creating the frame asks it to boot
    if (this.host.cVar.announceGame !== false) this.host.request('ExternalFrame', this.id);
  }

  free() { this.host.cGVar.f0a = 0; } // GameFrame::Free 0x96b00: [_cGVar+0xa] := 0

  /** The room is not idle (an event frame / a surface owns the screen): the HUD draws and takes no input (GF state 2). */
  holdState() { this.state = 2; this.pressed = -1; this.hold = 8; } // SetDefSkip -> SetNonKeyFrm 0x93de4 (+0x94 := 8) at every script op

  /** ReturnFrameLoad 0x94980: back from a frame pushed over the room (state 3: the delivery icon again). */
  returnFrameLoad() {
    if (this.state === 3) { this.setDeliveryUI(); this.gf.cGSet(9, 1); }
  }

  /** BaseFrame::UI_SetComponentPositionHor / Ver 0x49190 / 0x49158: the width / height percent bytes of the component. */
  UI_SetComponentPositionHor(/** @type {any} */ i, /** @type {any} */ v) { if (this.inRange(i)) this.ui.comp(i).wp = v & 0xff; }
  UI_SetComponentPositionVer(/** @type {any} */ i, /** @type {any} */ v) { if (this.inRange(i)) this.ui.comp(i).hp = v & 0xff; }

  /** GameFrame::InitValue 0x968c8: the view centre ([+0x84] / [+0x88]) and width ([+0x8c] = screen width - 0x28; the HUD side bar). */
  centre() {
    const w = this.host.screen.w - 0x28;
    return { x: w >> 1, y: this.host.screen.h >> 1, w };
  }

  // ---- state machine -----------------------------------------------------
  /** GameFrame::SetGFState(state) 0x96d00. */
  setGFState(/** @type {any} */ state) {
    const gf = this.gf;
    switch (state) {
      case 2: // 0x96e58
        gf.cursor.setShow(false);
        gf.timerPause(true);
        gf.insTimerPause(true);
        break;
      case 3: // 0x96e88
        this.pressed = -1;
        gf.cGSet(9, 1);
        gf.cursor.setShow(true);
        gf.cursor.checkObject();
        this.UI_ChangeUIScene(0);
        this.setFullScreenPosition(0);
        this.UI_SetComponentSingle(5, true);
        this.UI_SetComponentAction(5, 0, false);
        this.UI_SetComponentCollision(12, true);
        if (!gf.cursor.isItemCursor()) this.UI_SetComponentSingle(6, true); // 0x96f90
        for (let k = 7; k <= 12; k += 1) this.UI_SetComponentSingle(k, true);
        this.setDeliveryUI();
        this.syncSituButton();
        break;
      case 4: // 0x96d3c
        gf.cGSet(9, 0);
        this.hdrStr = this.host.strings.get(GH_STR_SYSTEM_MENU); // SDKUtils::getString(0xd, [+0xd8]) 0x96d60
        gf.cursor.setShow(false);
        this.UI_SetComponentActivated(13, true);
        this.UI_SetComponentAction(13, this.slide ? 1 : 0, false);
        this.UI_SetComponentAction(5, 1, false);
        this.UI_SetComponentCollision(12, false);
        this.UI_SetComponentSingle(17, true);
        this.UI_SetComponentAction(17, this.slide ? 1 : 0, false);
        break;
      default: break; // 0 / 1: LoadGameRes / ChangeFreeRes + ChangeLoadRes (the page's loader)
    }
    this.state = state;
  }

  /** GameFrame::UI_SetFullScreenPosition(0) 0x93e7c: the delivery icon (4), the 0xe and 0x10 icons follow the room view. */
  setFullScreenPosition(/** @type {any} */ mode) {
    if (mode !== 0) return;
    const cam = this.gf.camera();
    const place = (/** @type {any} */ i, /** @type {any} */ x, /** @type {any} */ y) => {
      this.UI_SetComponentPositionHor(i, 0);
      this.UI_SetComponentPositionVer(i, 0);
      this.UI_SetComponentPositionX(i, x);
      this.UI_SetComponentPositionY(i, y);
    };
    place(4, cam.x + 6, cam.y + cam.h - 0x23);
    place(0xe, cam.x + 6, cam.y + 5);
    place(0x10, cam.x + 6, cam.y + 0x1b);
  }

  /** SetGFState(3) 0x96f4c: the situation balloon opens scene event 4. */
  syncSituButton() {
    this.UI_SetComponentActivated(4, Boolean(this.delivery));
    if (this.delivery) this.UI_SetComponentAction(4, 0, false);
  }

  /** GameFrame::SetDeliveryUI 0x94884. */
  setDeliveryUI() {
    const gf = this.gf;
    if (!gf.cursor.isItemCursor()) { // 0x948a8
      this.UI_SetComponentSingle(6, true);
      this.UI_SetComponentActivated(0xe, false);
      return;
    }
    if (gf.haveItem(gf.cursor.itemIdx())) { // 0x948d8
      this.UI_SetComponentSingle(6, false);
      if (!gf.isHero()) {
        this.UI_SetComponentActivated(0xe, true);
        this.UI_SetComponentAction(0xe, 0, false);
      } else {
        this.UI_SetComponentActivated(0xe, true);
        this.UI_SetComponentAction(0xe, 1, false);
      }
      return;
    }
    gf.cursor.changeHandCursor(); // 0x94924
    this.UI_SetComponentSingle(6, true);
    this.UI_SetComponentActivated(0xe, false);
  }

  // ---- drawing -----------------------------------------------------------
  preRender() {} // the room (Map::DrawMap) and the letterbox fills belong to the room painter

  /** State 2 (a script runs): the screen belongs to the event frame (EventMgr UI scenes), the HUD only keeps its collect popup alive. */
  paintUi(/** @type {any} */ g) { if (this.state !== 2) this.ui.paint(g); }

  postRender(/** @type {any} */ g) { // GameFrame::PostRender 0x96294 (the UI half; EventMgr::PostRender / DrawDefSingle of state 2 and Cursor::DrawEffect are the page's)
    const gf = this.gf;
    if (this.state === 3) {
      // 0x96514: the name of the user the player controls when that is not the hero (0x96544), then the stopwatch (0x9653c: both arms reach it)
      if (!gf.isHero()) this.drawUserName();
      this.drawTimer(g);
    } else if (this.state === 4) {
      // 0x963bc: the header while comp 13 is neither sliding in (1) nor out (2)
      const a13 = this.UI_GetComponentAction(13);
      if (a13 !== 1 && a13 !== 2 && this.hdrStr) {
        const x = this.UI_GetComponentPositionX(13, true);
        const c = this.centre();
        this.host.text.drawSDKString(s16(x) + 0x2e, c.y + 0x32, 0x96, this.hdrStr, 0, 0, this.hdrStr.n, 0, 0x222222, 0x948b7f, 1, 0, 0);
      }
    }
    this.collect.draw(g); // GameFrame::DrawCollectPopup 0x962f4 (every state)
    if (this.state === 4) {
      this.UI_DrawSingleComponent(g, 5); // 0x9635c
      this.UI_DrawSingleComponent(g, 17);
    } else if (this.state === 3) {
      this.drawSubMenu(g); // 0x94b88
      if (gf.cursor.isItemCursor()) { // 0x9649c: the held item over comp 6
        const x = s16(this.UI_GetComponentPositionX(6, true));
        const y = s16(this.UI_GetComponentPositionY(6, true));
        drawItemIcon(this.host, g, x + 0x16, y + 0xf, gf.cursor.itemIdx(), 0xff);
      }
      this.UI_DrawSingleComponent(g, 7); // UI_DrawChangeIcon 0x94b64 (always)
    }
    if (this.lock) this.drawMenuLockPop(g);
  }

  /** The player is not the hero (use char != [gd+0], op 13 / pass): the character name at comp 14 + (0x24, 0xb) (0x96544-0x965b8). */
  drawUserName() {
    const name = this.gf.useCharName?.();
    if (!name) return;
    const text = this.host.text;
    text.setColor(0x222222); // EFont::SetColor 0x96570
    text.setOutColor(0xcbc4ba); // EFont::SetOutColor 0x9657c
    text.drawOutText(s16(this.UI_GetComponentPositionX(0xe, true)) + 0x24, 0xb, name); // EFont::DrawOutText 0x965b4
  }

  /**
   * GameData::DrawTimer(g, false) 0x92214, the part that draws (the expiry arms are the clock's: timer4.js): nothing while the limit
   * [gd+0x18a0] is 0 or the show byte [gd+0x18b9] is 0; else the stopwatch sprite (def 2133) at (centre x - 0x1c, 1) and the eight digit
   * clips of df2120 (MM:SS.CC; the hours are stripped) at base (centre x - 0x1a, 6) with the +7 nudges after the colon and the dot.
   * `host.gf.timerHud()` = { limit: nonzero, show, remain: signed ms }.
   */
  drawTimer(/** @type {any} */ g) {
    const t = this.gf.timerHud?.();
    if (!t || !t.limit || !t.show) return;
    const { images } = this.host;
    if (!this.timerRes) this.timerRes = spriteResource(images.def(GH_TIMER_DEF), GH_TIMER_IMG);
    const r = this.timerRes;
    const c = this.centre();
    spDrawEff(g, r.def, (/** @type {any} */ child, /** @type {any} */ idx) => images.handle(r.containers[child], idx), 0, 0, this.timerFrame, c.x - 0x1c, 1, -1, -1, false); // 0x923ec
    const p = timerParts(t.remain);
    const strip = images.handle(GH_TIMER_STRIP, 0);
    const cell = Math.trunc(strip.w / 12); // 0x9251c
    const x0 = c.x - 0x1a;
    const glyphs = [[p.m10, 0, 0], [p.m1, 1, 0], [10, 2, 0], [p.s10, 2, 7], [p.s1, 3, 7], [11, 4, 7], [p.c10, 4, 14], [p.c1, 5, 14]];
    for (const [digit, cellIndex, nudge] of glyphs) g.drawImageClip(strip, x0 + cellIndex * cell + nudge, 6, cell, strip.h, cell * digit, 0, 9);
  }

  /** GameFrame::UI_DrawSubMenu 0x94b88: comps 5, 6, then 8..12. */
  drawSubMenu(/** @type {any} */ g) {
    this.UI_DrawSingleComponent(g, 5);
    this.UI_DrawSingleComponent(g, 6);
    for (let k = 8; k <= 12; k += 1) this.UI_DrawSingleComponent(g, k);
  }

  /** GameFrame::DrawMenuLockPop 0x950ec. */
  drawMenuLockPop(/** @type {any} */ g) {
    if (this.UI_GetSceneIndex() === 0) { this.UI_DrawSingleComponent(g, 0); this.UI_DrawSingleComponent(g, 1); }
    const c = this.centre();
    const str = this.lockStr;
    if (str) this.host.text.drawSDKString(c.x, c.y - 0x11, c.w, str, 0, 0, str.n, 1, 0x948b7f, -1, 0, 0, 0);
    this.lockCount = (this.lockCount + 1) & 0xff;
    if (s8(this.lockCount) > GH_LOCK_FRAMES) this.freeMenuLockPop();
  }

  /** GameFrame::SetMenuLockPop(menu) 0x95228: the 'locked' popup (text 0xc for a side bar arm; 0x15 '저장 불가능' for the Save row, arg false). */
  setMenuLockPop(/** @type {any} */ menu) {
    this.lockCount = 0;
    this.lock = 1;
    if (this.UI_GetSceneIndex() === 0) { this.UI_SetComponentSingle(0, true); this.UI_SetComponentSingle(1, true); }
    this.lockStr = this.host.strings.get(menu ? GH_STR_LOCK : GH_STR_LOCK_SAVE);
  }

  /** GameFrame::FreeMenuLockPop 0x94bec. */
  freeMenuLockPop() {
    this.lock = 0;
    if (this.UI_GetSceneIndex() === 0) { this.UI_SetComponentSingle(0, false); this.UI_SetComponentSingle(1, false); }
    this.lockStr = /** @type {any} */ (null);
  }

  // ---- input -------------------------------------------------------------
  onPressedComponent(/** @type {any} */ i, /** @type {any} */ j) { // 0x94628
    if (this.lock) return;
    const h = this.host;
    if (this.state === 3) {
      const k = i - 4;
      if (k >= 0 && k <= 8) {
        if (k === 0) { this.pressed = 4; this.UI_SetComponentAction(4, 2, false); } else if (k === 2 || k === 3) { // comps 6 / 7
          this.pressed = 7;
          this.UI_SetComponentAction(7, 1, false);
          this.UI_SetComponentAction(6, 1, false);
        } else if (k >= 4) { this.pressed = i; this.UI_SetComponentAction(i, 1, false); }
      }
      h.playSound(GH_SND_HOVER, 1, 0); // 0x946c8
    } else if (this.state === 4) {
      if (i === 0x11) { this.pressed = i; this.UI_SetComponentAction(i, 3, false); } else if (i === 0xd && j >= 0 && j <= 3) {
        this.pressed = i;
        const cur = s16(this.sysMenu.getCurSel());
        if (j === cur) this.UI_SetComponentAction(0xd, j + 7, false);
        else { this.sysMenu.setCurSel(j); this.UI_SetComponentAction(0xd, j + 3, false); }
      }
    }
  }

  onDraggedComponent(/** @type {any} */ i) { // 0x949f8: states 3 / 4 only, and only the UICore "left the pressed component" call (i == -1)
    if ((this.state === 3 || this.state === 4) && i === -1 && this.pressed !== -1) this.setDefMot();
  }

  /** GameFrame::UI_SetDefMot 0x947ac. */
  setDefMot() {
    if (this.pressed === -1) return;
    const p = this.pressed;
    if (this.state === 3) {
      if (p === 6 || p === 7) { this.UI_SetComponentAction(7, 0, false); this.UI_SetComponentAction(6, 0, false); } else this.UI_SetComponentAction(p, 0, false);
    } else if (this.state === 4) {
      const a = this.UI_GetComponentAction(p); // 0x947e0: the cursor / pressed arts 7 + j fall back to 3 + j
      if (a > 6) this.UI_SetComponentAction(p, a - 4, false);
      if (this.pressed === 0x11) this.UI_SetComponentAction(0x11, 0, false);
    }
    this.pressed = -1;
  }

  onReleasedComponent(/** @type {any} */ i, /** @type {any} */ j) { // 0x974c8
    if (this.lock) return;
    const h = this.host;
    if (this.pressed !== -1 && this.state !== 4) this.setDefMot(); // 0x974f8 (state 4 keeps the pressed art until its arm)
    if (this.state === 4) {
      if (i === 0xd) {
        if (this.UI_GetComponentAction(0xd) > 6) { // 0x976b8
          this.setDefMot();
          this.selectSystemMenu(s8(j));
        }
        h.playSound(GH_SND_HOVER, 1, 0);
        h.touchInitAll();
      } else if (i === 0x11) { // 0x975a0
        this.setDefMot();
        this.selectSystemMenu(4);
        h.playSound(GH_SND_BACK, 1, 0);
        const bgm = this.gf.playGameBgMusic();
        if (bgm >= 0) h.playSound(0x63c + bgm, -1, 0);
        h.touchInitAll();
      }
      return;
    }
    if (this.state !== 3) return;
    const k = i - 4;
    if (k < 0 || k > 8) return;
    // 4 -> 5, 6 / 7 -> 0, 8 -> 1, 9 -> 2, 10 -> 3, 11 -> 4, 12 -> (6, 1)
    const arm = [[5, 0], null, [0, 0], [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [6, 1]][k];
    if (arm === null) return;
    if (this.selectMenu(arm[0], arm[1])) {
      this.qhold = 0; // strh 0,[+0x96] 0x97630
      h.touchInitAll();
    }
  }

  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ a) { // 0x96ff8
    if (this.state === 4) {
      if (i === 0xd) {
        if (a === 1) this.UI_SetComponentAction(0xd, 0, false);
        else if (a === 2) { this.UI_SetComponentActivated(0xd, false); this.setGFState(3); }
      } else if (i === 0x11 && a === 1) this.UI_SetComponentAction(0x11, 0, false);
    } else if (this.state === 3) {
      if (i === 4) {
        if (a === 0) this.UI_SetComponentAction(4, 1, true);
      } else if (i === GH_QSAVE_COMP) { // 0x97070: the quick-save ring ends its hold (0) and its fill (2) animations
        if (a === 0) { this.quit = 1; this.UI_SetComponentAction(GH_QSAVE_COMP, 2, false); } else if (a === 2) {
          this.qhold = 0;
          this.quit = 2;
          this.UI_SetComponentAction(GH_QSAVE_COMP, 0, false);
          this.host.cVar.f10 = 0; // [_cVar+0x10] := 0: QuickSave mode 0 (the playing slot) 0x970b0
          this.host.changeFrame(2, 0xd); // 0x970b8
        }
      }
    }
  }

  /** GameFrame::ChangeCursorType 0x949b8: GameData::InitUseChar (the hero is the use-char again), Cursor::ChangeCursor(false), SetDeliveryUI. */
  changeCursorType() {
    const gf = this.gf;
    gf.gdSet(GD_USE_CHAR, gf.gd(0)); // 0x90020: [gd+0x1855] := [gd+0]
    gf.cursor.changeCursor(false); // 0x5e360
    this.setDeliveryUI();
  }

  /** GameFrame::Process 0x9678c (the HUD half): state 3 counts the non-key frames down; state 2 skips the collect popup while the script skips. */
  process() {
    // 0x967b0-0x96820: the Inventory raised [_cGVar+0xe] (the bag changed): it is cleared and EventMgr::CheckAndDoEvent(-1, 2) runs the scene's event 2
    const inv = this.host.inv;
    if (inv && inv.cg.e !== 0) {
      inv.cg.e = 0;
      this.gf.checkAndDoEvent(-1, 2);
    }
    if (this.state === 3) {
      if (s8(this.hold) > 0) this.hold = (this.hold - 1) & 0xff; // 0x96854-0x96868
    } else if (this.state === 2 && this.gf.skipping?.()) this.collect.skip(); // 0x967f4 -> SkipCollectPopup 0x953f4
  }

  /** GameFrame::InitSaveFrame 0x93e64: the quick-save ring is cancelled. */
  initSaveFrame() {
    this.quit = 0;
    this.qhold = 0;
    this.UI_SetComponentActivated(GH_QSAVE_COMP, false);
  }

  /** GameFrame::Touch_Proc's lift in state 3 (`Touch_IsReleaseState 0x94d20` -> 0x94dac-0x94dc8): with the ring held to the full
   *  count ([+0x96] == 0x19, its fill still running) InitSaveFrame cancels it and the room release arms do NOT run. The page owns
   *  the room arms (cursor4) and closes the latches itself (Touch_InitTouchAll 0x94dc8 / 0x94d84). True when the hold was cancelled. */
  liftCancelsHold() {
    if (this.state !== 3 || s16(this.qhold) !== GH_QSAVE_HOLD) return false;
    this.initSaveFrame();
    return true;
  }

  /** QuickSave::Touch_Proc 0xc5ae4-0xc5b10, the QuickSave frame over this one: in mode 0 the ring's own finger ([+0x95] == 2) only
   *  steps [+0x95] to 3 (no QuickQuit). True when the lift was swallowed. */
  quickSaveLiftSwallowed(/** @type {any} */ mode) {
    if (mode !== 0 || this.quit !== 2) return false;
    this.quit = 3;
    return true;
  }

  /** QuickSave::NormalSave_Free 0xc5964: [+0x95] := 0 (`strbne` 0xc5980); in mode 0 the ring, comp 16, is switched off
   *  (`mov r1,#0x10; b UI_SetComponentActivated` 0xc5998-0xc599c, r2 = 0). */
  normalSaveFree(/** @type {any} */ mode) {
    this.quit = 0;
    if (mode === 0) this.UI_SetComponentActivated(GH_QSAVE_COMP, false);
  }

  /** GameFrame::SelectSystemMenu(row) 0x97128. */
  selectSystemMenu(/** @type {any} */ row) {
    const gf = this.gf;
    const h = this.host;
    if (row < 0) return;
    const freeHeader = () => { this.hdrStr = /** @type {any} */ (null); };
    switch (row) {
      case 0: // Save
        if (gf.gd(GD_MENU_SAVE) === 0) h.changeFrame(2, 0x1c); // SelSaveSlotFrame
        else this.setMenuLockPop(false);
        return;
      case 1: // Option
        h.changeFrame(2, 0x1b);
        gf.cGSet(9, 0);
        return;
      case 2: // Help
        h.changeFrame(2, 0x19);
        return;
      case 3: // Title
        gf.stopSound();
        h.changeFrame(1, 0);
        freeHeader();
        return;
      case 4: // Back
        if (this.slide) this.UI_SetComponentAction(0xd, 2, false); // slide out (UI_OnSpriteEndFrame(13, 2) closes)
        else { this.UI_SetComponentActivated(0xd, false); this.setGFState(3); }
        freeHeader();
        break;
      default: break;
    }
  }

  /** GameFrame::SelectMenu(idx, flag) 0x9727c: the side bar arms; returns 1 when the tap is consumed. */
  selectMenu(/** @type {any} */ idx, /** @type {any} */ flag) {
    const gf = this.gf;
    const h = this.host;
    const lockTap = () => { this.setMenuLockPop(true); return 1; };
    const cgLocked = () => gf.cGByte(0xf) !== 0;
    switch (idx) {
      case 0: // the hand / item cursor switch (comps 6 / 7)
        this.changeCursorType();
        gf.timerPause(true);
        gf.insTimerPause(true);
        return 1;
      case 1: // inventory
        if (cgLocked()) return lockTap();
        h.changeFrame(2, 3);
        gf.cGSet(9, 0);
        return 1;
      case 2: // character menu
        if (gf.gd(GD_MENU_CHAR) !== 0 || cgLocked()) return lockTap();
        h.changeFrame(2, 4);
        gf.cGSet(9, 0);
        return 1;
      case 3: { // timeline (0x973ec)
        if (gf.gd(GD_MENU_ITEM) !== 0 || cgLocked()) return lockTap();
        let n = (gf.gd(GD_TIMELINE_COUNT) + 1) & 0xff;
        if (s8(n) > 0x1d) { n = 0x1e; gf.gdSet(GD_TIMELINE_COUNT, n); gf.setMissionSwitch(7, 1); } else gf.gdSet(GD_TIMELINE_COUNT, n);
        h.changeFrame(2, 0xe);
        gf.cGSet(9, 0);
        return 1;
      }
      case 4: // minimap (0x97364)
        if (gf.gd(GD_MENU_MAP) !== 0 || cgLocked()) return lockTap();
        if (gf.miniMapGate() === 0) return lockTap();
        h.changeFrame(2, 0xf);
        gf.cGSet(9, 0);
        return 1;
      case 5: // delivery
        if (!this.delivery) return 0;
        gf.checkAndDoEvent(-1, 4);
        return 1;
      case 6: // the system menu
        if (flag !== 0 && s8(this.hold) > 0) return 0; // 0x972c4
        if (cgLocked()) return lockTap();
        gf.stopSound();
        gf.allTimerPause(true);
        this.setGFState(4);
        return 1;
      default: return 0;
    }
  }

  touchProc() { // GameFrame::Touch_Proc 0x94ca8 (the HUD part; the room cursor / camera gestures are the page's)
    const h = this.host;
    if (this.lock && h.touchIsReleaseState()) {
      this.freeMenuLockPop();
      h.touchInitAll();
      return;
    }
    if (this.state !== 3) return;
    if (this.pressed !== -1) h.touchInitAll(); // 0x94d10
    if (h.touchIsPressState()) { // 0x94dcc: a finger held inside the ring of comp 16 charges the quick save
      const r = this.ui.collisionRect(GH_QSAVE_COMP, 0);
      const p = h.cVar.press;
      if (h.touchIsInRegion(p.x, p.y, r.x, r.y, r.w, r.h) && this.quit === 0) { // 0x94e5c / 0x94e68
        this.qhold = (this.qhold + 1) & 0xffff;
        if (s16(this.qhold) > 0x18) { // 0x94e8c
          this.qhold = GH_QSAVE_HOLD;
          this.UI_SetComponentActivated(GH_QSAVE_COMP, true);
          this.UI_SetComponentAction(GH_QSAVE_COMP, 0, false);
        }
      }
    }
    if (h.touchIsReleaseState()) { // 0x94d20 / 0x94dac: a long hold is cancelled by the release; any other release ends the gesture
      if (s16(this.qhold) === GH_QSAVE_HOLD) this.initSaveFrame();
      h.touchInitAll(); // the world arm (0x94d84 / 0x94f08) clears the latches the same way
    }
  }

  keyPressed() {} // state 4 has no key handler (GameFrame::KeyPressed 0x9619c: states 2 / 3 only)
  keyReleased() { if (this.pressed !== -1) this.setDefMot(); if (this.state > 1 && this.lock) this.freeMenuLockPop(); } // 0x9610c
}

export function createGameHud(/** @type {any} */ host, /** @type {any} */ id) { return new GameHud(host, id); }
