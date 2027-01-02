// @ts-check
/**
 * Pack-4 `ColEnd` (frame id 8, UI scene 8): the ending collection of the notebook (CharMenu tab 6): the 40 endings in four tabs,
 * twelve per page with a gauge. Ported from `ColEnd::*` 0xd2b34-0xd5200 and replayed against the shipped frame under Unicorn
 * (tools/rop-audit/rop4-notebook-b-cpu.py scenarios `ce_*`, tests/rop4-parity-notebook-colend.test.js). The structure is the Mission
 * frame's (frames/mission.js) over the ending switches instead of the mission bits.
 *
 * Fields: [0x7c] Menu, [0x80] list of the tab's ending ids (40 signed bytes, -1 filled), [0x84] tab index (the tab buttons 9 / 0xa /
 * 0xb / 0xc select 3 (all), 0, 1, 2), [0x86] list length (s16), [0x88] unlocked count, [0x8c] / [0x90] / [0x94] gauge images (head, fill, tail),
 * [0x98] pressed component (s16), [0x9a] total of the tab, [0x9c] index text ("NN."), [0xa0] title text, [0xa4] character name (the
 * ending's category row of Set_CharData), [0xa8] info flag, [0xaa] label-hidden flag, [0xac] / [0xb0] SDKStrings, [0xb4] last page.
 *
 * Components of scene 8: 2 the paper (action 2 open, 5 slides out), 3..7 chrome / hub buttons (4 hub, 5 keyword, 7 mission), 8 the gauge
 * box, 9..0xc the four tabs, 0xd next page, 0xe previous page, 0xf chrome, 0x10 the detail button, 0x11..0x1c the twelve ending cells
 * (action 1 new, 0 seen, 4 locked, 2 / 3 / 5 pressed), 0x1d back.
 * `CE_MoveCur 0xd3ecc`, `CE_MovePage 0xd2dc8` (its only other user) and `CE_GetEnableEnding 0xd2b88` have no caller (no BL, not in the
 * vtable; the key handlers are empty): dead, not ported.
 */

import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';
import { applyRoP4Patch } from '../../../domain/patches/policy.js';
import { umItoa } from './new-load.js';
import { csvRowsOf } from './notebook-text.js';
import { drawGauge } from './mission.js';

export const COLEND_SCENE = 8;
export const CE_SND_BACK = 0x652;
export const CE_SND_TAP = 0x656;
export const CE_SND_CELL = 0x66a;
export const CE_GAUGE_IMG = 0x889;
export const CE_PAGE_SIZE = 12;
export const CE_TAB_OF_COMP = Object.freeze({ 9: 3, 0xa: 0, 0xb: 1, 0xc: 2 }); // CE_TabInit 0xd4228: jump table 0xd4240 (index tab - 9): CE_SetTabIndex(3 0xd4314 / 0 0xd42fc / 1 0xd42e4 / 2 0xd4250)
export const CE_TAB_TEXT = Object.freeze({ 9: 0xc6, 0xa: 0xc7, 0xb: 0xc8, 0xc: 0xc9 }); // SDKUtils::getString ids of the tab label (0xd4320 / 0xd430c / 0xd42f0 / 0xd4258)
export const CE_PRESSED_ACTION = Object.freeze([2, 3, 0, 1, 5, 4]); // byte table 0xe7d5c (CE_PageComponentSet 0xd30e0)
export const CE_TEXT_PAGE = 0xc0;

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);
const u8 = (/** @type {any} */ v) => v & 0xff;
const cstrOf = (/** @type {any} */ s) => Uint8Array.from(s, (/** @type {any} */ c) => c.charCodeAt(0) & 0xff);
const emptyString = () => ({ id: null, enc: 0, n: 0, hex: '' });

/** The image containers a ColEnd run loads: the three gauge images (df2185_0 .. df2187_0). */
export function colEndAssets() { return { containers: [0, 1, 2].map((/** @type {any} */ k) => `df${CE_GAUGE_IMG + k}_0`), defs: [] }; }

export class ColEnd extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.menu = /** @type {any} */ (null); // [0x7c]
    this.list = /** @type {any} */ (null); // [0x80]
    this.tabIdx = 0; // [0x84]
    this.count = 0; // [0x86]
    this.unlocked = 0; // [0x88]
    this.gaugeHead = /** @type {any} */ (null); // [0x8c]
    this.gaugeFill = /** @type {any} */ (null); // [0x90]
    this.gaugeTail = /** @type {any} */ (null); // [0x94]
    this.pressed = 0; // [0x98]
    this.total = 0; // [0x9a]
    this.idText = /** @type {any} */ (null); // [0x9c]
    this.titleText = /** @type {any} */ (null); // [0xa0]
    this.nameText = /** @type {any} */ (null); // [0xa4]
    this.info = 0; // [0xa8]
    this.hidden = 0; // [0xaa]
    this.known = 1;
    this.str1 = /** @type {any} */ (null); // [0xac]
    this.str2 = /** @type {any} */ (null); // [0xb0]
    this.lastPage = 0; // [0xb4]
  }

  /** ColEnd::Init 0xd4e50. */
  init() {
    const h = this.host;
    for (const c of [2, 3, 4, 5, 6, 7, 8, 9, 0xa, 0xb, 0xc, 0xf, 0x1d]) this.UI_SetComponentActivated(c, true);
    this.UI_SetComponentAction(2, 2, false);
    this.UI_SetComponentAction(6, 1, false);
    this.UI_SetComponentAction(9, 1, false);
    h.loadTextChunk?.(3); // UM_LoadMultiTextChunk(3) 0xd4f64
    this.list = new Array(0x28).fill(0);
    if (!this.menu) this.menu = new Menu();
    this.str1 = emptyString(); // [0xac] / [0xb0]
    this.str2 = emptyString();
    h.csvLoad?.([6]); // CSVData::LoadCsvData(6) 0xd4fd0
    if (h.cGVar.f0a === 0) h.csvLoad?.([3]); // 0xd4fe8 (the room / character tables are the game's)
    this.ceTabInit(9);
    this.ceLoadGageImg();
    this.pressed = -1; // CE_SetPressComponentIdx(-1) 0xd5008
    this.titleText = new Uint8Array(0); this.idText = '';
    this.ceSetMissionInfo(s16(this.menu.getCurSel()));
    this.hidden = 0; this.info = 0; // 0xd5044-0xd504c
  }

  /** ColEnd::Free 0xd4d44. */
  free() {
    const h = this.host;
    this.str1 = /** @type {any} */ (null); this.str2 = /** @type {any} */ (null);
    this.ceFreeGageImg();
    this.titleText = /** @type {any} */ (null); this.idText = /** @type {any} */ (null); this.list = /** @type {any} */ (null); this.menu = /** @type {any} */ (null);
    h.csvFree?.([6]); // 0xd4e20
    if (h.cGVar.f0a === 0) h.csvFree?.([3]); // 0xd4e38
    h.freeTextChunk?.(3); // tail UM_FreeMultiTextChunk(3) 0xd4e44
  }

  /** 0xd411c: the frame under a pushed one frees its gauge, strings and text. */
  callFrameFree() {
    const h = this.host;
    this.ceFreeGageImg();
    this.str1 = /** @type {any} */ (null); this.str2 = /** @type {any} */ (null);
    this.titleText = /** @type {any} */ (null); this.idText = /** @type {any} */ (null);
    this.info = 0; // strb 0,[0xa8] 0xd41ac
    h.freeTextChunk?.(3);
    h.csvFree?.([6]);
    if (h.cGVar.f0a === 0) h.csvFree?.([3]);
  }

  /** ColEnd::ReturnFrameLoad 0xd3da0. */
  returnFrameLoad() {
    const h = this.host;
    this.titleText = new Uint8Array(0);
    this.idText = '';
    this.str1 = emptyString(); this.str2 = emptyString();
    h.loadTextChunk?.(3);
    h.csvLoad?.([6]);
    if (h.cGVar.f0a === 0) h.csvLoad?.([3]);
    this.count = 0; this.total = 0;
    this.count = s16(s8(this.ceGetAttainmentCnt(this.tabIdx))); // 0xd3e54-0xd3e64
    this.cePageSet(true, this.tabIdx);
    this.ceSetMissionInfo(s16(this.menu.getCurSel()));
    this.info = 1; // mov r3,#1 / strb r3,[r4,#0xa8] 0xd3e98: the info panel is shown after the detail page returns
  }

  keyPressed() {} // 0xd2b80
  keyReleased() {} // 0xd2b84
  resume() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(false); } // 0xd4cb8
  pause() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(true); } // 0xd4ce8
  process() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.checkAndPlaySound?.(); } // 0xd4d18

  // ---- the accessors the sibling frames call through cGVar+0xe4 (CollectDetail::Init 0x54b04 / PD_SetInfo 0x538fc read `menu` [0x7c], `list` [0x80]) ----
  ceSetPressComponentIdx(/** @type {any} */ i) { this.pressed = s16(i); } // 0xd2b94
  ceGetPressComponentIdx() { return s16(this.pressed); } // 0xd2b9c
  ceSetTabIndex(/** @type {any} */ t) { this.tabIdx = t & 0xff; } // 0xd2ba4
  ceGetTabIndex() { return s8(this.tabIdx); } // 0xd2bac
  ceGetAttainment() { return s16(this.count); } // 0xd2bb4 (the list length CollectDetail pages over)

  /** ColEnd::CE_LoadGageImg 0xd41f4: GrpMgr::LoadGbm(0x889 / 0x88a / 0x88b). */
  ceLoadGageImg() {
    const one = (/** @type {any} */ id) => { const rec = `df${id}_0`; const c = this.host.images.childData(rec, 0); return { rec, child: null, w: c.w, h: c.h }; };
    this.gaugeHead = one(CE_GAUGE_IMG);
    this.gaugeFill = one(CE_GAUGE_IMG + 1);
    this.gaugeTail = one(CE_GAUGE_IMG + 2);
  }

  /** ColEnd::CE_FreeGageImg 0xd40e8: the shipped body is the LoadGbm(0x889 / 0x88a / 0x88b) of CE_LoadGageImg (nothing is destroyed), so the gauge survives CallFrame. */
  ceFreeGageImg() { this.ceLoadGageImg(); }

  /**
   * ColEnd::CE_GetAttainmentCnt(tab) 0xd31bc: builds the tab's ending list (signed ids) and counts the unlocked ones / the total.
   * Tabs 0 / 1 list the endings of type 0 / 1, tab 2 types 2 and 3, tab 3 all 40; in a game (cGVar[0xa]) only the unlocked endings are
   * listed, in the menu all of them. Returns the list length (s8).
   */
  ceGetAttainmentCnt(/** @type {any} */ tab) {
    const h = this.host;
    const rows = csvRowsOf(h);
    this.unlocked = 0;
    if (this.list) this.list.fill(-1);
    if (tab > 3 || tab < 0) return 0; // jump table 0xd31fc / default 0xd3448
    const inGame = h.cGVar.f0a !== 0;
    let n = 0;
    for (let i = 0; i < 0x28; i += 1) {
      const row = rows.ending(i);
      const type = s8(row.type ?? row.b0); // csvrows4.js {type, category}; csvrows4-a.js {b0, b1}: the same two bytes
      const match = tab === 3 ? true : (tab === 2 ? (type === 2 || type === 3) : type === tab);
      if (!match) continue;
      const on = h.game.getSwitchEnd(i) & 0xff;
      if (on) this.unlocked = (this.unlocked + 1) & 0xffff;
      if (!inGame || on) { this.list[u8(n)] = i; n = u8(n + 1); }
      this.total = (this.total + 1) & 0xffff;
    }
    return s8(n);
  }

  /** ColEnd::CE_TabInit(tab) 0xd4228. */
  ceTabInit(/** @type {any} */ tab) {
    const h = this.host;
    if (tab >= 9 && tab <= 0xc) {
      this.tabIdx = /** @type {any} */ (CE_TAB_OF_COMP)[tab]; // CE_SetTabIndex 0xd2ba4
      this.str1 = h.strings.get(/** @type {any} */ (CE_TAB_TEXT)[tab]); // SDKUtils::getString(id, [0xac])
    }
    this.count = 0; this.total = 0;
    this.count = s16(s8(this.ceGetAttainmentCnt(s8(this.tabIdx))));
    this.menu.setMenu(2, 6, this.count);
    this.menu.setPage(12);
    this.menu.closeMenu();
    this.cePageSet(false, s8(this.tabIdx));
  }

  /** ColEnd::CE_PageSet(b, tab) 0xd3114: the cells of the current page (all reset first). */
  cePageSet(/** @type {any} */ b, /** @type {any} */ tab) {
    void tab;
    for (let c = 0x11; c < 0x1d; c += 1) { this.UI_SetComponentActivated(c, false); this.UI_SetComponentAction(c, 0, false); }
    const page = s8(this.menu.getCurPage());
    const first = s16(((CE_PAGE_SIZE * page) << 16) >> 16);
    let n = CE_PAGE_SIZE;
    if (first >= s16(this.count)) n = u8(s16(this.count) + CE_PAGE_SIZE - first);
    this.cePageComponentSet(b, s8(n));
    this.lastPage = this.menu.getCurPage() & 0xffff;
  }

  /** ColEnd::CE_PageComponentSet(b, n) 0xd2eb0. */
  cePageComponentSet(/** @type {any} */ b, /** @type {any} */ n) {
    const h = this.host;
    const page = this.menu.getCurPage() & 0xffff;
    if (n > 0) {
      let k = s16((s16(page) - 1) * CE_PAGE_SIZE);
      for (let i = 0; s16(i) < n; i += 1) {
        const comp = 0x11 + i;
        this.UI_SetComponentActivated(comp, true);
        const id = s8(this.list[k]);
        const sw = h.game.getSwitchEnd(id);
        if (sw === 1) this.UI_SetComponentAction(comp, 1, false);
        else if (h.game.getSwitchEnd(id) === 2) this.UI_SetComponentAction(comp, 0, false);
        else this.UI_SetComponentAction(comp, 4, false);
        k += 1;
      }
    }
    const cur = this.menu.getCurPage() & 0xffff;
    if (cur < this.menu.getMaxPage()) this.UI_SetComponentActivated(0xd, true); else this.UI_SetComponentActivated(0xd, false);
    this.UI_SetComponentActivated(0xe, s16(this.menu.getCurPage()) > 1);
    if (b) {
      const comp = 0x11 + (s16(this.menu.getCurSel()) % CE_PAGE_SIZE);
      const a = this.UI_GetComponentAction(comp) & 0xff;
      this.UI_SetComponentAction(comp, a > 5 ? 0 : s8(CE_PRESSED_ACTION[a]), false);
    }
  }

  /** ColEnd::CE_SetMissionInfo(idx) 0xd3ca4: the "NN." text, title and character name of list[idx] (nothing for an empty tab). */
  ceSetMissionInfo(/** @type {any} */ idx) {
    const h = this.host;
    if (s16(this.count) <= 0) return;
    const id = s8(this.list[idx]);
    const sw = h.game.getSwitchEnd(id);
    if (sw === 0 && applyRoP4Patch(h.patchPolicy, 'ROP4-B04', 'colEnd.lockedEndingMask', { endingId: id, tab: s8(this.tabIdx) })) {
      this.known = 0;
      this.idText = '';
      this.titleText = new Uint8Array(0);
      this.nameText = new Uint8Array(0);
      return;
    }
    this.known = 1;
    const rows = csvRowsOf(h);
    this.idText = `${umItoa(id + 1, 2)}.`; // UM_ITOA(id + 1, 2, [0x9c]) + '.'
    const row = rows.ending(id);
    this.titleText = row.title; // strcpy([0xa0], [CSVData + 0x30] + 0x18 id + 4)
    const category = s8(row.category ?? row.b1);
    this.nameText = rows.char ? rows.char(category).name : rows.charName(category); // [0xa4] = [CSVData + 0x1c] + 0x18 category + 0xc
  }

  /** The hub buttons: ChangeFrame + the tap sound + the press reset. */
  tail(/** @type {any} */ sound = CE_SND_TAP) {
    const h = this.host;
    h.playSound(sound, 1, 0);
    this.pressed = -1;
    h.touchInitAll();
  }

  onPressedComponent(/** @type {any} */ i) { // 0xd2cb0
    this.pressed = s16(i); // CE_SetPressComponentIdx(i) 0xd2cbc
    const u = s16(i);
    if (u > 0x1d) return;
    const bit = (1 << u) >>> 0;
    if ((bit & 0x20017e00) !== 0) { this.UI_SetComponentAction(i, 1, false); return; }
    if ((bit & 0x1ffe0000) === 0) return;
    const a = s8(this.UI_GetComponentAction(i));
    if (a === 1) this.UI_SetComponentAction(i, 3, false);
    else if (a === 4) this.UI_SetComponentAction(i, 5, false);
    else if (a === 0) this.UI_SetComponentAction(i, 2, false);
  }

  onDraggedComponent() { // 0xd2bbc
    const p = s16(this.pressed);
    if (p !== -1) {
      let reset = true;
      if (p > 0x10 && p <= 0x1c) {
        const a = s8(this.UI_GetComponentAction(p));
        if (a === 3) { this.UI_SetComponentAction(p, 1, false); reset = false; } else if (a === 5) { this.UI_SetComponentAction(p, 4, false); reset = false; } else if (a !== 2) reset = false;
      }
      if (reset) this.UI_SetComponentAction(p, 0, false);
    }
    this.pressed = -1;
  }

  /** The page count of the list: ceil(count / 12) as the shipped (unsigned byte) arithmetic. */
  pages() {
    const c = s16(this.count);
    let n = u8(Math.trunc(c / CE_PAGE_SIZE));
    if (c - CE_PAGE_SIZE * Math.trunc(c / CE_PAGE_SIZE) !== 0) n = u8(n + 1);
    return n;
  }

  /** 0xd44e8: the tap sound, the press reset, Touch_InitTouchAll. */
  finish() { this.tail(); }

  /** The arrow bookkeeping of the page buttons (0xd449c-0xd44d4 for the previous page, 0xd46f8-0xd4860 for the next page). */
  onReleasedComponent(/** @type {any} */ i) { // 0xd432c
    const h = this.host;
    switch (i) {
      case 4: h.changeFrame(5, 4); this.finish(); return;
      case 5: h.changeFrame(5, 7); this.finish(); return;
      case 6: this.finish(); return;
      case 7: h.changeFrame(5, 9); this.finish(); return;
      case 9: case 0xa: case 0xb: case 0xc: // a tab 0xd45b0
        for (let c = 9; c !== 0xd; c += 1) this.UI_SetComponentAction(c, 0, false);
        this.UI_SetComponentAction(s16(this.pressed), 1, false);
        this.ceTabInit(s8(i));
        if (this.info !== 0) { this.info = 0; this.UI_SetComponentActivated(0x10, false); }
        this.finish();
        return;
      case 0xe: this.prevPage(); return; // 0xd43b8
      case 0xd: this.nextPage(); return; // 0xd4634
      case 0x10: // the detail button 0xd4744
        this.UI_SetComponentAction(0x10, 0, false);
        h.changeFrame(2, 6);
        this.info = 0;
        h.playSound(CE_SND_TAP, 1, 0);
        h.cGVar.fc = 8; // strh 8,[cGVar+0xc] 0xd4784
        this.pressed = -1; h.touchInitAll();
        return;
      case 0x1d: // back 0xd451c
        if (s8(h.options[10]) === 1) {
          for (let c = 8; c <= 0x1d; c += 1) this.UI_SetComponentActivated(c, false);
          for (const c of [4, 5, 6, 7]) this.UI_SetComponentActivated(c, false);
          this.UI_SetComponentAction(2, 5, false);
        } else if (h.cGVar.f0a !== 0) h.changeFrame(4, 2);
        else h.changeFrame(4, 0);
        h.playSound(CE_SND_BACK, 1, 0);
        h.cGVar.f7c = 0; // strb 0,[cGVar+0x7c] 0xd4568
        this.pressed = -1;
        h.touchInitAll();
        return;
      default:
        if (i >= 0x11 && i <= 0x1c) { this.releaseCell(i); return; }
        this.pressed = -1; // 0xd4574
    }
  }

  /** 0xd43b8: the previous-page button. */
  prevPage() {
    const pages = this.pages();
    const p = u8(this.menu.getCurPage() - 1);
    if (s8(p) > 0) this.menu.setCurSel(s16(CE_PAGE_SIZE * s8(u8(p - 1))));
    this.cePageSet(false, s8(this.tabIdx));
    this.ceSetMissionInfo(s16(this.menu.getCurSel()));
    this.info = 0;
    this.UI_SetComponentActivated(0x10, false);
    const np = s8(pages);
    const cur = s16(this.menu.getCurPage());
    if (np > cur) { if (!this.UI_GetComponentActivated(0xd)) this.UI_SetComponentActivated(0xd, true); } // 0xd49f0
    else if (np === cur) this.UI_SetComponentActivated(0xd, false); // 0xd4c4c
    const cur2 = s16(this.menu.getCurPage()); // 0xd44ac
    if (cur2 > 1) { if (!this.UI_GetComponentActivated(0xe)) this.UI_SetComponentActivated(0xe, true); } // 0xd4878
    else if (cur2 === 1) this.UI_SetComponentActivated(0xe, false); // 0xd4c24
    this.UI_SetComponentAction(0xe, 0, false); // 0xd44e4
    this.finish();
  }

  /** 0xd4634: the next-page button. */
  nextPage() {
    const pages = this.pages();
    const p = u8(this.menu.getCurPage() - 1);
    if (s8(pages) > s8(p)) this.menu.setCurSel(s16(CE_PAGE_SIZE * s8(u8(p + 1))));
    this.menu.getCurPage();
    this.cePageSet(false, s8(this.tabIdx));
    this.ceSetMissionInfo(s16(this.menu.getCurSel()));
    this.info = 0;
    this.UI_SetComponentActivated(0x10, false);
    const np = s8(pages);
    if (np > s16(this.menu.getCurPage())) { if (!this.UI_GetComponentActivated(0xd)) this.UI_SetComponentActivated(0xd, true); } // 0xd49c8
    else if (np === s16(this.menu.getCurPage())) this.UI_SetComponentActivated(0xd, false); // 0xd4c38
    // 0xd4708
    if (s16(this.menu.getCurPage()) > 1) {
      if (!this.UI_GetComponentActivated(0xe)) { this.UI_SetComponentActivated(0xe, true); this.UI_SetComponentAction(0xd, 0, false); this.finish(); return; }
    }
    if (s16(this.menu.getCurPage()) === 1) this.UI_SetComponentActivated(0xe, false); // 0xd484c -> 0xd4c10
    this.UI_SetComponentAction(0xd, 0, false); // 0xd4860
    this.finish();
  }

  /** 0xd4790: an ending cell was released. */
  releaseCell(/** @type {any} */ i) {
    const h = this.host;
    const want = i - 0x11;
    const cur = s16(this.menu.getCurSel());
    if (want === cur % CE_PAGE_SIZE && this.info !== 0) { // the cursor's cell again 0xd48b0
      const id = s8(this.list[cur]);
      if (h.game.getSwitchEnd(id) === 1) { // a new ending is marked seen (0xd4c60)
        h.game.setSwitchEnd(id, 2);
        this.UI_SetComponentAction(i, 2, false);
      }
      h.changeFrame(2, 6); // 0xd48fc
      h.playSound(CE_SND_TAP, 1, 0);
      h.cGVar.fc = 8; // strh 8,[cGVar+0xc] 0xd4924
    } else {
      for (let k = 0; k !== CE_PAGE_SIZE; k += 1) {
        const comp = 0x11 + k;
        if (comp === i) continue;
        const a = s8(this.UI_GetComponentAction(comp));
        if (a === 2) this.UI_SetComponentAction(comp, 0, false);
        else if (a === 3) this.UI_SetComponentAction(comp, 1, false);
        else if (a === 5) this.UI_SetComponentAction(comp, 4, false);
      }
      this.menu.setCurSel(s16((s16(this.menu.getCurPage()) - 1) * CE_PAGE_SIZE + want)); // 0xd4960
      this.ceSetMissionInfo(s16(this.menu.getCurSel()));
      h.playSound(CE_SND_CELL, 1, 0);
    }
    if (this.info === 0) { this.info = 1; this.UI_SetComponentActivated(0x10, true); } // 0xd492c
    this.pressed = -1;
    h.touchInitAll();
  }

  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ a) { // 0xd2d84
    if (i !== 2 || a === 4 || a !== 5) return;
    const h = this.host;
    h.changeFrame(4, h.cGVar.f0a === 0 ? 0 : i);
  }

  preRender(/** @type {any} */ g) { // 0xd2b34
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
  }

  /** ColEnd::CE_DrawAchievement 0xd3600: the gauge (unlocked * 100 / total percent of 216 px, none for an empty tab) and the two counters. */
  ceDrawAchievement(/** @type {any} */ g) {
    const h = this.host;
    const t = h.text;
    if (s16(this.total) !== 0) {
      const pct = Math.trunc(((this.unlocked & 0xffff) * 100) / s16(this.total));
      drawGauge(this, g, s16(Math.trunc((pct * 0xd8) / 100)));
    }
    const pageTxt = `${s16(this.menu.getCurPage())}/${s16(this.menu.getMaxPage())}`;
    const x0 = s16(this.UI_GetComponentPositionX(8, true) & 0xffff);
    const y0 = s16(this.UI_GetComponentPositionY(8, true) & 0xffff);
    t.drawOutTextAnchorH(x0 + 0xe1, y0 + 0x21, pageTxt, pageTxt.length, 2, g.width);
    const label = h.strings.get(CE_TEXT_PAGE);
    this.str2 = label;
    t.drawSDKString(x0 - 8 * pageTxt.length + 0xe1, y0 + 0x21, 0xc8, label, 0, 0, label.n, 2, 0x948b7f, 0x222222, 1, 0, 0);
    const cnt = `${s16(this.unlocked)}/${s16(this.total)}`;
    t.setColor(0x948b7f); t.setOutColor(0x222222);
    t.drawOutTextAnchorH((g.width >> 1) - 0x50, (g.height >> 1) - 0x2d, cnt, cnt.length, 0, g.width);
  }

  /** ColEnd::CE_DrawMissionInfo 0xd3ac8: the selected ending's number, title and character name. */
  ceDrawMissionInfo(/** @type {any} */ g) {
    const t = this.host.text;
    t.setColor(0x948b7f); t.setOutColor(0x222222);
    if (this.known === 0) {
      const s = this.host.strings.get(0xca);
      t.drawSDKString((g.width >> 1) - 0x56, (g.height >> 1) + 0x5a, 0xc8, s, 0, 0, s.n, 0, 0x948b7f, 0x222222, 1, 0, 0);
      return;
    }
    t.drawOutText((g.width >> 1) - 0x56, (g.height >> 1) + 0x5b, cstrOf(this.idText));
    t.drawOutText((g.width >> 1) - 0x45, (g.height >> 1) + 0x5a, this.titleText);
    t.drawOutTextAnchorH((g.width >> 1) + 0x78, (g.height >> 1) + 0x5a, this.nameText, this.nameText.length, 2, g.width);
  }

  postRender(/** @type {any} */ g) { // 0xd3bac
    const h = this.host;
    if (s8(this.UI_GetComponentAction(2)) !== 2) return;
    this.ceDrawAchievement(g);
    if (this.info !== 0) { this.ceDrawMissionInfo(g); return; }
    if (this.hidden !== 0) return;
    const s = this.str1;
    h.text.drawSDKString((g.width >> 1) - 0x56, (g.height >> 1) + 0x5a, 0xc8, s, 0, 0, s.n, 0, 0x645a4e, 0x222222, 1, 0, 0);
  }
}

export function createColEnd(/** @type {any} */ host, /** @type {any} */ id) { return new ColEnd(host, id); }
