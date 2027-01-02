// @ts-check
/**
 * Pack-4 `Mission` (frame id 9, UI scene 9): the mission list of the collection (CharMenu tab 7, or the in-game notebook): 24 missions
 * in three group tabs plus the "all" tab, twelve per page with an attainment gauge. Ported from `Mission::*` 0x51144-0x53330 and
 * replayed against the shipped frame under Unicorn (tools/rop-audit/rop4-notebook-b-cpu.py scenarios `ms_*`,
 * tests/rop4-parity-notebook-mission.test.js).
 *
 * Fields: [0x7c] Menu, [0x80] pressed component (s16, -1 none), [0x84] / [0x88] / [0x8c] gauge images (GrpMgr::LoadGbm(0x889 / 0x88a /
 * 0x88b): head cap, fill strip, tail cap), [0x90] entry count (s16), [0x92] attained count (s8), [0x98] info flag (a mission is
 * selected), [0x9c] index text ("NN."), [0xa0] title text, [0xa8] / [0xac] SDKStrings, [0xb0] description-hidden flag, [0xb2] tab
 * (0 all, 1..3 group 0..2), [0xb4] last page, [0xb6] page move direction.
 *
 * Components of scene 9: 2 the paper (action 3 open, 5 slides out), 3..7 chrome / hub buttons (4 hub, 5 keyword, 6 ending), 8 the
 * gauge box, 9 / 0xa / 0xb / 0x1f the four tabs, 0xc next page, 0xd previous page, 0xf the detail button, 0x10..0x1b the twelve
 * mission cells (action 1 attained, 4 locked, 3 / 5 pressed), 0x1c back, 0xe / 0x1c chrome.
 * `CM_MoveCompotnent 0x519f4` and `CM_MoveTab 0x52618` have no caller (no BL, not in the vtable; the key handlers are empty): dead.
 */

import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';
import { umItoa } from './new-load.js';
import { csvRowsOf } from './notebook-text.js';
import { applyRoP4Patch } from '../../../domain/patches/policy.js';

export const MISSION_SCENE = 9;
export const MS_SND_BACK = 0x652;
export const MS_SND_TAP = 0x656;
export const MS_SND_CELL = 0x66a; // 0x52350: mov r1,#0x660 / add r1,#0xa
export const MS_GAUGE_IMG = 0x889; // CM_LoadGageImg 0x52d24: mov r5,#0x880 / add #9, #0xa, #0xb
export const MS_PAGE_SIZE = 12;
export const MS_TABS = Object.freeze([9, 0xa, 0xb, 0x1f]); // CM_TabInit(tab): [0xb2] = index of the tab in this list
export const MS_PRESSED_ACTION = Object.freeze([2, 3, 0, 3, 5, 4]); // byte table 0xe4a90 (CM_PageComponentSet 0x5194c): action of the selected cell by its current action
export const MS_TEXT_TAB = 0xcb; // PostRender 0x52b80: getString(0xcb + tab)
export const MS_TEXT_GROUP = 0xcc; // CM_SetMissionInfo 0x515ac: getString(0xcc + group)
export const MS_TEXT_PAGE = 0xc0; // CM_DrawAchievement 0x52950

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);
const u8 = (/** @type {any} */ v) => v & 0xff;
const cstrOf = (/** @type {any} */ s) => Uint8Array.from(s, (/** @type {any} */ c) => c.charCodeAt(0) & 0xff);

/** The image containers a Mission run loads: the three gauge images (df2185_0 .. df2187_0). */
export function missionAssets() { return { containers: [0, 1, 2].map((/** @type {any} */ k) => `df${MS_GAUGE_IMG + k}_0`), defs: [] }; }

/** The gauge geometry shared by Mission / ColEnd / Keyword (src/render/rop4/achievement.js): the head, `budget - 2` strips and the tail. */
export function drawGauge(/** @type {any} */ frame, /** @type {any} */ g, /** @type {any} */ budget) {
  const heads = [frame.gaugeHead, frame.gaugeFill, frame.gaugeTail];
  let x = 0xa;
  for (let i = 0; i < budget; i += 1) {
    const img = i === 0 ? heads[0] : (i === budget - 1 ? heads[2] : heads[1]);
    const px = s16(frame.UI_GetComponentPositionX(8, true) & 0xffff);
    const py = s16(frame.UI_GetComponentPositionY(8, true) & 0xffff);
    g.drawImage(img, s16(px + x), py + 0x1f, 9);
    x += 1;
  }
}

export class Mission extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.menu = /** @type {any} */ (null); // [0x7c]
    this.pressed = 0; // [0x80]
    this.gaugeHead = /** @type {any} */ (null); // [0x84]
    this.gaugeFill = /** @type {any} */ (null); // [0x88]
    this.gaugeTail = /** @type {any} */ (null); // [0x8c]
    this.count = 0; // [0x90]
    this.attained = 0; // [0x92]
    this.info = 0; // [0x98]
    this.idText = /** @type {any} */ (null); // [0x9c]
    this.titleText = /** @type {any} */ (null); // [0xa0]
    this.str1 = /** @type {any} */ (null); // [0xa8]
    this.str2 = /** @type {any} */ (null); // [0xac]
    this.hidden = 0; // [0xb0]
    this.tab = 0; // [0xb2]
    this.lastPage = 0; // [0xb4]
    this.dir = 0; // [0xb6]
  }

  /** Mission::Init 0x52fa8. */
  init() {
    const h = this.host;
    for (const c of [2, 3, 4, 5, 6, 7, 8, 9, 0xe, 0x1c, 0xa, 0xb, 0x1f]) this.UI_SetComponentActivated(c, true);
    if (h.cGVar.f0a !== 0) this.UI_SetComponentActivated(4, true); // 0x531ac
    if (!this.menu) this.menu = new Menu(); // 0x531c0
    h.loadTextChunk?.(3); // UtilMgr::UM_LoadMultiTextChunk(3) 0x530b4
    this.str1 = { id: null, enc: 0, n: 0, hex: '' }; // [0xa8] / [0xac]: SDKString::SDKString()
    this.str2 = { id: null, enc: 0, n: 0, hex: '' };
    this.cmTabInit(9);
    this.UI_SetComponentAction(2, 3, false);
    this.UI_SetComponentAction(9, 1, false);
    this.UI_SetComponentAction(7, 1, false);
    this.cmLoadGageImg();
    this.pressed = -1; // CM_SetPressComponentIdx(-1) 0x53148
    if (h.cGVar.f0a === 0) h.csvLoad?.([7]); // CSVData::LoadCsvData(7) 0x53164
    this.idText = '';
    this.titleText = /** @type {any} */ (null);
    this.cmSetMissionInfo(s16(this.menu.getCurSel()));
    this.info = 0; // 0x5319c-0x531a4
    this.hidden = 0;
    this.tab = 0;
  }

  /** Mission::Free 0x52ea4. */
  free() {
    const h = this.host;
    h.freeTextChunk?.(3); // UM_FreeMultiTextChunk(3) 0x52eb0
    this.str1 = /** @type {any} */ (null); this.str2 = /** @type {any} */ (null);
    this.cmFreeGageImg();
    this.menu = /** @type {any} */ (null);
    if (h.cGVar.f0a === 0) h.csvFree?.([7]); // CSVData::FreeCsvData(7) 0x52f98
    this.idText = /** @type {any} */ (null); this.titleText = /** @type {any} */ (null);
  }

  /** 0x52c5c: the frame under a pushed one frees its text and gauge (CallFrame). */
  callFrameFree() {
    const h = this.host;
    h.freeTextChunk?.(3);
    this.cmFreeGageImg();
    if (h.cGVar.f0a === 0) h.csvFree?.([7]);
    this.str1 = /** @type {any} */ (null); this.str2 = /** @type {any} */ (null); this.idText = /** @type {any} */ (null); this.titleText = /** @type {any} */ (null);
  }

  /** Mission::ReturnFrameLoad 0x52d58. */
  returnFrameLoad() {
    const h = this.host;
    h.loadTextChunk?.(3);
    this.str1 = { id: null, enc: 0, n: 0, hex: '' };
    this.str2 = { id: null, enc: 0, n: 0, hex: '' };
    this.idText = ''; this.titleText = /** @type {any} */ (null);
    this.cmLoadGageImg();
    if (h.cGVar.f0a === 0) h.csvLoad?.([7]);
    this.cmPageSet(true);
    this.cmSetMissionInfo(s16(this.menu.getCurSel()));
  }

  keyPressed() {} // 0x51190
  keyReleased() {} // 0x51194
  touchProc() {} // 0x511b0
  resume() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(false); } // 0x52e18
  pause() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(true); } // 0x52e48
  process() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.checkAndPlaySound?.(); } // 0x52e78

  // ---- the accessors the sibling frames call through cGVar+0xe8 (CollectDetail::Init 0x54a64 reads CM_GetListCount, PD_SetInfo 0x537e0 the `menu` [0x7c]) ----
  cmSetPressComponentIdx(/** @type {any} */ i) { this.pressed = s16(i); } // 0x51198
  cmGetPressComponentIdx() { return s16(this.pressed); } // 0x511a0
  cmGetListCount() { return s16(this.count); } // 0x511a8

  /** Mission::CM_LoadGageImg 0x52d24: GrpMgr::LoadGbm(0x889 / 0x88a / 0x88b), single images. */
  cmLoadGageImg() {
    const one = (/** @type {any} */ id) => { const rec = `df${id}_0`; const c = this.host.images.childData(rec, 0); return { rec, child: null, w: c.w, h: c.h }; };
    this.gaugeHead = one(MS_GAUGE_IMG);
    this.gaugeFill = one(MS_GAUGE_IMG + 1);
    this.gaugeTail = one(MS_GAUGE_IMG + 2);
  }

  cmFreeGageImg() { this.gaugeHead = /** @type {any} */ (null); this.gaugeFill = /** @type {any} */ (null); this.gaugeTail = /** @type {any} */ (null); } // 0x52c28

  /** Mission::CM_GetAttainmentCnt(tab) 0x51bc0: the list of the tab and how many of its missions are attained. */
  cmGetAttainmentCnt(/** @type {any} */ tab) {
    const h = this.host;
    const groupOf = (/** @type {any} */ i) => csvRowsOf(h).mission(i).group;
    const level = /** @type {any} */ ({ 9: 3, 10: 0, 11: 1, 0x1f: 2 })[tab]; // jump table 0x51be0 (index tab - 9)
    if (level !== undefined) this.count = s16(h.game.getCountEnableMissionLevel(level, groupOf));
    this.attained = 0;
    for (let i = 0; s16(this.count) > i; i += 1) {
      if (h.game.getMissionSwitch(h.game.missionListAt(i)) !== 0) this.attained = u8(this.attained + 1);
    }
  }

  /** Mission::CM_TabInit(tab) 0x51d0c. */
  cmTabInit(/** @type {any} */ tab) {
    this.cmGetAttainmentCnt(tab);
    this.menu.setMenu(2, 6, this.count);
    this.menu.setPage(12);
    this.menu.closeMenu();
    for (const c of MS_TABS) this.UI_SetComponentAction(c, 0, false);
    const k = MS_TABS.indexOf(tab);
    if (k >= 0) { this.tab = k; this.UI_SetComponentAction(MS_TABS[k], 1, false); } // 0x51e00-0x51e80
    this.cmPageSet(false);
  }

  /** Mission::CM_PageSet(b) 0x51990: the number of entries of the current page, then the cells. */
  cmPageSet(/** @type {any} */ b) {
    const page = s8(this.menu.getCurPage());
    const first = s16((MS_PAGE_SIZE * page) & 0xffff);
    let n = MS_PAGE_SIZE;
    if (first >= s16(this.count)) n = u8(s16(this.count) + MS_PAGE_SIZE - first);
    this.cmPageComponentSet(b, s8(n));
    this.lastPage = this.menu.getCurPage() & 0xffff;
  }

  /** Mission::CM_PageComponentSet(b, n) 0x5171c. */
  cmPageComponentSet(/** @type {any} */ b, /** @type {any} */ n) {
    const h = this.host;
    const page = this.menu.getCurPage() & 0xffff;
    for (let c = 0x10; c < 0x1c; c += 1) this.UI_SetComponentActivated(c, false);
    this.UI_SetComponentActivated(0xc, page < this.menu.getMaxPage());
    this.UI_SetComponentActivated(0xd, s16(this.menu.getCurPage()) !== 1);
    if (n > 0) {
      const base = s16((s16(page) - 1) * MS_PAGE_SIZE);
      for (let i = 0; s16(i) < n; i += 1) {
        const comp = 0x10 + i;
        const id = h.game.missionListAt(s16(i + base));
        this.UI_SetComponentActivated(comp, true);
        this.UI_SetComponentAction(comp, h.game.getMissionSwitch(id) !== 0 ? 1 : 4, false);
      }
    }
    if (b) { // 0x518fc: the cursor's cell takes the selected look
      const comp = 0x10 + (s16(this.menu.getCurSel()) % MS_PAGE_SIZE);
      const a = this.UI_GetComponentAction(comp) & 0xff;
      this.UI_SetComponentAction(comp, a > 5 ? 0 : s8(MS_PRESSED_ACTION[a]), false);
    }
  }

  /** Mission::CM_MovePage 0x515c0: the cells of the page the cursor moved to (the mission id is `cursor + i`, as the shipped code does). */
  cmMovePage() {
    const h = this.host;
    for (let c = 0x10; c < 0x1c; c += 1) this.UI_SetComponentActivated(c, false);
    const page = s16(this.menu.getCurPage());
    const first = s8((MS_PAGE_SIZE * page) & 0xffff);
    let n;
    if (s16(this.count) > first) n = 12;
    else { n = s16(s16(this.count) + MS_PAGE_SIZE - first); if (n <= 0) return; }
    for (let i = 0; i < n; i += 1) {
      const comp = 0x10 + i;
      const on = h.game.getMissionSwitch(s16(this.menu.getCurSel() + i)) !== 0;
      this.UI_SetComponentActivated(comp, true);
      this.UI_SetComponentAction(comp, on ? 1 : 4, false);
    }
  }

  /** Mission::CM_SetMissionInfo(idx) 0x514a8: the "NN." text, the title and the group label of mission list[idx]. */
  cmSetMissionInfo(/** @type {any} */ idx) {
    const h = this.host;
    const id = h.game.missionListAt(idx);
    const row = csvRowsOf(h).mission(id);
    this.idText = `${umItoa(id + 1, 2)}.`; // UM_ITOA(id + 1, 2, [0x9c]) + '.'
    this.titleText = row.title; // strcpy([0xa0], [CSVData + 0x40] + 12 * id)
    this.str2 = h.strings.get(MS_TEXT_GROUP + s8(row.group)); // SDKUtils::getString(0xcc + group, [0xac]) 0x515b4
  }

  /** 0x52d58 / the mission frame's hub buttons: ChangeFrame + the tap sound + the press reset. */
  leave(/** @type {any} */ op, /** @type {any} */ idx) {
    const h = this.host;
    h.changeFrame(op, idx);
    h.playSound(MS_SND_TAP, 1, 0);
    this.pressed = -1;
    h.touchInitAll();
  }

  onPressedComponent(/** @type {any} */ i) { // 0x512a8
    const u = i & 0xffff;
    if (u <= 0x1f) {
      const bit = (1 << u) >>> 0;
      if ((bit & 0x9000be00) !== 0) { this.UI_SetComponentAction(i, 1, false); this.pressed = s16(i); return; }
      if ((bit & 0x0fff0000) !== 0) {
        const a = s8(this.UI_GetComponentAction(i));
        if (a === 1) this.UI_SetComponentAction(i, 3, false);
        else if (a === 4) this.UI_SetComponentAction(i, 5, false);
      }
    }
    this.pressed = s16(i);
  }

  onDraggedComponent() { // 0x511b4
    const p = s16(this.pressed);
    if (p !== -1) {
      let reset = true;
      if (p > 0xf && p <= 0x1b) {
        const a = s8(this.UI_GetComponentAction(p));
        if (a === 3) { this.UI_SetComponentAction(p, 1, false); reset = false; } else if (a === 5) { this.UI_SetComponentAction(p, 4, false); reset = false; } else if (a !== 2) reset = false;
      }
      if (reset) this.UI_SetComponentAction(p, 0, false);
    }
    this.pressed = -1; // CM_SetPressComponentIdx(-1) 0x51208
  }

  /** The detail button / the cell pressed again: CallFrame(CollectDetail) with the page the detail returns to (cGVar[0xc] = 9). */
  openDetail() {
    const h = this.host;
    h.changeFrame(2, 6);
    h.cGVar.fc = 9; // strh 9,[cGVar+0xc] 0x523d4
  }

  onReleasedComponent(/** @type {any} */ i) { // 0x51e84
    const h = this.host;
    switch (i) {
      case 4: this.leave(5, 4); return; // 0x51fdc (the hub frame by SetSecondState)
      case 5: this.leave(5, 7); return; // keyword 0x5201c
      case 6: this.leave(5, 8); return; // ending 0x5202c
      case 9: case 0xa: case 0xb: case 0x1f: // a tab 0x5203c
        this.cmTabInit(s8(i));
        this.UI_SetComponentActivated(0xf, false);
        if (this.hidden !== 0) this.hidden = 0;
        if (this.info !== 0) this.info = 0;
        this.UI_SetComponentAction(s16(this.pressed), 1, false);
        this.pressed = -1;
        h.playSound(MS_SND_TAP, 1, 0);
        h.touchInitAll();
        return;
      case 0xc: { // next page 0x5209c
        if (MS_PAGE_SIZE * s16(this.menu.getCurPage()) > 0x17) this.menu.setCurSel(0);
        else this.menu.setCurSel(s16((MS_PAGE_SIZE * (this.menu.getCurPage() & 0xffff)) & 0xffff));
        this.UI_SetComponentActivated(0xc, false);
        this.UI_SetComponentActivated(0xd, true);
        this.cmMovePage();
        this.cmSetMissionInfo(s16(this.menu.getCurSel()));
        this.UI_SetComponentAction(0xc, 0, false);
        this.info = 0;
        this.UI_SetComponentActivated(0xf, false);
        h.playSound(MS_SND_TAP, 1, 0);
        this.pressed = -1;
        h.touchInitAll();
        return;
      }
      case 0xd: { // previous page 0x52158
        if (s16(this.menu.getCurPage()) > 1) this.menu.setCurSel(s16(MS_PAGE_SIZE * (this.menu.getCurPage() & 0xffff) - 0x18));
        else this.menu.setCurSel(s16(MS_PAGE_SIZE * (this.menu.getMaxPage() - 1)));
        this.cmMovePage();
        this.cmSetMissionInfo(s16(this.menu.getCurSel()));
        this.UI_SetComponentAction(0xd, 0, false);
        this.info = 0;
        this.UI_SetComponentActivated(0xf, false);
        this.UI_SetComponentActivated(0xc, true);
        this.UI_SetComponentActivated(0xd, false);
        h.playSound(MS_SND_TAP, 1, 0);
        this.pressed = -1;
        h.touchInitAll();
        return;
      }
      case 0xf: // 0x51f8c
        if (this.info !== 0) this.openDetail();
        this.UI_SetComponentAction(0xf, 0, false);
        h.playSound(MS_SND_TAP, 1, 0);
        this.pressed = -1;
        return;
      case 0x1c: // back 0x51f18
        this.UI_SetComponentAction(s16(this.pressed), 0, false);
        if (s8(h.options[10]) === 1) { // the paper slides out first (0x5244c-0x525fc)
          for (let c = 8; c <= 0x1c; c += 1) this.UI_SetComponentActivated(c, false);
          for (const c of [0x1f, 4, 5, 6, 7]) this.UI_SetComponentActivated(c, false);
          this.UI_SetComponentAction(2, 5, false);
        } else if (h.cGVar.f0a !== 0) h.changeFrame(4, 2);
        else h.changeFrame(4, 0);
        h.playSound(MS_SND_BACK, 1, 0);
        h.cGVar.f7c = 0; // strb 0,[cGVar+0x7c] 0x51f80
        this.pressed = -1;
        h.touchInitAll();
        return;
      default:
        if (i >= 0x10 && i <= 0x1b) { this.releaseCell(i); return; }
        this.pressed = -1; // 0x51fcc
    }
  }

  /** 0x52208: a mission cell was released. */
  releaseCell(/** @type {any} */ i) {
    const h = this.host;
    const want = i - 0x10;
    if (want === s16(this.menu.getCurSel()) % MS_PAGE_SIZE && this.info !== 0) { // the selected cell again: its detail
      this.openDetail();
      h.playSound(MS_SND_TAP, 1, 0);
    } else {
      for (let c = 0x10; c !== 0x1c; c += 1) {
        if (c === i) continue;
        const a = s8(this.UI_GetComponentAction(c));
        if (a === 3) this.UI_SetComponentAction(c, 1, false);
        else if (a === 2 || a === 5) this.UI_SetComponentAction(c, 4, false);
      }
      this.menu.setCurSel(s16((s16(this.menu.getCurPage()) - 1) * MS_PAGE_SIZE + want));
      this.cmSetMissionInfo(s16(this.menu.getCurSel()));
      h.playSound(MS_SND_CELL, 1, 0);
      if (this.info === 0) { this.info = 1; this.UI_SetComponentActivated(0xf, true); }
    }
    if (this.info !== 0 && this.hidden === 0) this.hidden = 1; // 0x52378
    this.pressed = -1;
    h.touchInitAll();
  }

  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ a) { // 0x51354
    if (i !== 2 || a === 4 || a !== 5) return;
    const h = this.host;
    h.changeFrame(4, h.cGVar.f0a === 0 ? 0 : i);
  }

  preRender(/** @type {any} */ g) { // 0x51144
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
  }

  /** Mission::CM_DrawAchievement 0x5265c: the gauge (attained * 100 / 24 percent of 216 px) and the two counters. */
  cmDrawAchievement(/** @type {any} */ g) {
    const h = this.host;
    const t = h.text;
    const total = s16(this.count);
    const denom = total > 0 && total !== 24
      && applyRoP4Patch(h.patchPolicy, 'ROP4-B22', 'mission.gaugeDenom', { tab: this.tab, count: total, attained: s8(this.attained) })
      ? total
      : 24;
    const pct = Math.trunc((s8(this.attained) * 100) / denom);
    const budget = s16(Math.trunc((pct * 0xd8) / 100));
    drawGauge(this, g, budget);
    const page = s16(this.menu.getCurPage());
    const pageTxt = `${page}/${s16(this.menu.getMaxPage())}`; // MC_knlSprintk("%d") + '/' + "%d"
    const x0 = s16(this.UI_GetComponentPositionX(8, true) & 0xffff);
    const y0 = s16(this.UI_GetComponentPositionY(8, true) & 0xffff);
    t.drawOutTextAnchorH(x0 + 0xe1, y0 + 0x21, pageTxt, pageTxt.length, 2, g.width);
    const label = h.strings.get(MS_TEXT_PAGE); // SDKUtils::getString(0xc0, [0xa8]) 0x52958
    this.str1 = label;
    t.drawSDKString(x0 - 8 * pageTxt.length + 0xe1, y0 + 0x21, 0xc8, label, 0, 0, label.n, 2, 0x948b7f, 0x222222, 1, 0, 0);
    const attTxt = `${s8(this.attained)}/${s16(this.count)}`;
    t.setColor(0x948b7f); t.setOutColor(0x222222);
    t.drawOutTextAnchorH((g.width >> 1) - 0x50, (g.height >> 1) - 0x2d, attTxt, attTxt.length, 0, g.width);
  }

  /** Mission::CM_DrawMissionInfo 0x51398: the selected mission's number, title and group label. */
  cmDrawMissionInfo(/** @type {any} */ g) {
    const h = this.host;
    const t = h.text;
    t.setColor(0x948b7f); t.setOutColor(0x222222);
    t.drawOutText((g.width >> 1) - 0x56, (g.height >> 1) + 0x5b, cstrOf(this.idText));
    t.drawOutText((g.width >> 1) - 0x45, (g.height >> 1) + 0x5a, this.titleText);
    const s = this.str2;
    t.drawSDKString((g.width >> 1) + 0x78, (g.height >> 1) + 0x5a, 0xc8, s, 0, 0, s.n, 2, 0x948b7f, 0x222222, 1, 0, 0);
  }

  postRender(/** @type {any} */ g) { // 0x52b20
    const h = this.host;
    if (s8(this.UI_GetComponentAction(2)) !== 3) return;
    this.cmDrawAchievement(g);
    if (this.info !== 0) { this.cmDrawMissionInfo(g); return; }
    if (this.hidden !== 0) return;
    const s = h.strings.get(MS_TEXT_TAB + s8(this.tab)); // getString(0xcb + tab, [0xa8])
    this.str1 = s;
    h.text.drawSDKString((g.width >> 1) - 0x56, (g.height >> 1) + 0x5a, 0xc8, s, 0, 0, s.n, 0, 0x645a4e, 0x222222, 1, 0, 0);
  }
}

export function createMission(/** @type {any} */ host, /** @type {any} */ id) { return new Mission(host, id); }
