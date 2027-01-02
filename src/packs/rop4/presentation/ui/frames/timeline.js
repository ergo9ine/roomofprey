// @ts-check
/**
 * Pack-4 `Timeline` (frame id 14, UI scene 10): the in-game story timeline sheet (pushed over the GameFrame by CallFrame(2, 14)) -
 * 33 rows x 5 character columns of unlocked story events, six rows visible at a time. Ported from `Timeline::*` 0xcb278-0xcc90c and
 * replayed against the shipped frame under Unicorn (tools/rop-audit/rop4-notebook-b-cpu.py scenarios `tl_*`,
 * tests/rop4-parity-notebook-timeline.test.js).
 *
 * Fields: [0x7c] Menu (SetMenu(0x21, 5, 0xa5), SetPage(0x1e): cursor = row * 5 + column), [0x80] SDKString (the locked-column label),
 * [0x84] the column -> character map {1, 2, 0, 4, 6}, [0x88] first visible row, [0x8a] the scroll thumb's (component 0x68) base y,
 * [0x8c] first visible slot (= row * 5), [0x8d] the "info shown" flag, [0x8e] the pressed component (s16), [0x90] GbmMergeData
 * (GrpMgr::LoadGbmMerGer(0x84f): the highlight bars), [0x98] the base y of component 0x69.
 *
 * Components of scene 10: 0..7 chrome (single, PreRender), 8 the sheet (action 0xd opens, 0xe closes), 9 / 0xa / 0xb chrome (0xb =
 * page up), 0xc..0x29 an unlocked event cell (30 slots), 0x2a close, 0x2b..0x48 the selected event cell, 0x49 chrome, 0x4a..0x67 an
 * empty slot (action 1 = plain, 0 = selected), 0x68 the scroll thumb, 0x69 page down.
 * `TL_ReplaceComponent 0xcba50` has no caller (no BL, not in the vtable): the key navigation it implemented is dead and not ported.
 */

import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';
import { applyRoP4Patch } from '../../../domain/patches/policy.js';
import { csvRowsOf } from './notebook-text.js';

export const TIMELINE_SCENE = 10;
export const TL_SND_CLOSE = 0x652; // 0xcb928: mov r1,#0x650 / add r1,#2
export const TL_SND_PAGE = 0x656; // 0xcb9b0: mov r1,#0x650 / add r1,#6
export const TL_MERGER = 0x84f; // Init 0xccae4: mov r1,#0x840 / add r1,#0xf -> GrpMgr::LoadGbmMerGer(this + 0x90, 0x84f)
export const TL_TEXT_LOCKED = 0xb; // TL_DrawName 0xcc2d8: SDKUtils::getString(0xb, [this + 0x80])
export const TL_CHAR_OF_TAB = Object.freeze([1, 2, 0, 4, 6]); // Init 0xcc91c-0xcc968
export const TL_TAB_X = Object.freeze([-69, -31, 8, 47, 84]); // s8 table behind GOT+0x4c0 (read with the binary), added to the screen half width
export const TL_COL_FIRST = 0xc;
export const TL_COL_SELECTED = 0x2b;
export const TL_COL_EMPTY = 0x4a;
export const TL_SLOTS = 30;
export const TL_HIGHLIGHT_ALPHA = 0xb4;

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);
const u8 = (/** @type {any} */ v) => v & 0xff;

/** The image containers a Timeline run loads (the merger df2127_0, GrpMgr::LoadGbmMerGer(0x84f)). */
export function timelineAssets() { return { containers: [`df${TL_MERGER}_0`], defs: [] }; }

export class Timeline extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.menu = /** @type {any} */ (null); // [0x7c]
    this.label = /** @type {any} */ (null); // [0x80] SDKString (the string table entry copied by SDKUtils::getString)
    this.tabChar = /** @type {any} */ (null); // [0x84]
    this.page = 0; // [0x88]
    this.thumbY = 0; // [0x8a]
    this.base = 0; // [0x8c]
    this.shown = 0; // [0x8d]
    this.pressed = 0; // [0x8e]
    this.bars = /** @type {any} */ (null); // [0x90]
    this.thumb2Y = 0; // [0x98]
  }

  /** Timeline::Init 0xcc90c. */
  init() {
    this.tabChar = TL_CHAR_OF_TAB.slice();
    this.host.csvLoad?.([8]); // CSVData::LoadCsvData(8) 0xcc970
    this.label = { id: null, enc: 0, n: 0, hex: '' }; // SDKString::SDKString() 0xcc988
    this.menu = new Menu();
    this.menu.setMenu(0x21, 5, 0xa5);
    this.menu.setPage(0x1e);
    this.menu.closeMenu();
    for (let c = 0; c < 8; c += 1) this.UI_SetComponentSingle(c, true);
    this.UI_SetComponentActivated(8, true);
    this.UI_SetComponentAction(8, 0xd, false);
    this.UI_SetComponentActivated(0xa, true);
    this.thumbY = this.UI_GetComponentPositionY(0x68, false) & 0xffff; // strh 0xcca9c
    this.thumb2Y = this.UI_GetComponentPositionY(0x69, false) & 0xffff; // strh 0xccac0
    this.UI_SetComponentPositionY(0x69, s16(this.thumb2Y - 0xd));
    this.shown = 0;
    if (!this.bars) this.bars = { rec: `df${TL_MERGER}_0` }; // GrpMgr::LoadGbmMerGer(this + 0x90, 0x84f) 0xccaf4
  }

  /** Timeline::Free 0xcc848. */
  free() {
    this.UI_SetComponentPositionY(0x68, s16(this.thumbY));
    this.UI_SetComponentPositionY(0x69, s16(this.thumb2Y));
    this.menu = /** @type {any} */ (null);
    this.label = /** @type {any} */ (null);
    this.tabChar = /** @type {any} */ (null);
    this.host.csvFree?.([8]); // CSVData::FreeCsvData(8) 0xcc8e4
    this.bars = /** @type {any} */ (null); // GrpMgr::DestroyGbmMerGer 0xcc8fc
  }

  keyPressed() {} // 0xcb278
  keyReleased() {} // 0xcb27c
  callFrameFree() {} // 0xcb280
  returnFrameLoad() {} // 0xcb284
  touchProc() {} // 0xcb288
  resume() { this.host.game.playTimePause?.(false); } // 0xcc6d4: GameFrame::PlayTimePause(false)
  pause() { this.host.game.playTimePause?.(true); } // 0xcc6f8
  process() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.checkAndPlaySound?.(); } // 0xcc81c

  onPressedComponent(/** @type {any} */ i) { // 0xcb29c
    this.UI_SetComponentAction(i, 1, false);
    this.pressed = s16(i);
  }

  onDraggedComponent() { this.UI_SetComponentAction(s16(this.pressed), 0, false); } // 0xcb28c

  /** The bar image child of the highlight merger: GrpMgr::getGbm(this + 0x90, 0). */
  bar() {
    const c = this.host.images.childData(`df${TL_MERGER}_0`, 0);
    return { rec: `df${TL_MERGER}_0`, child: 0, w: c.w, h: c.h };
  }

  /** Timeline::TL_TimeSetPage 0xcb2bc: the 30 visible slots (cell, selected cell and empty cell components). */
  tlTimeSetPage() {
    const h = this.host;
    this.base = u8(this.page * 5);
    let slot = this.base;
    for (let k = 0; k < TL_SLOTS; k += 1) {
      const comp = TL_COL_SELECTED + k;
      this.UI_SetComponentActivated(comp, false);
      this.UI_SetComponentActivated(comp - 0x1f, false);
      this.UI_SetComponentActivated(comp + 0x1f, false);
      if (h.game.getTimeLineWord(slot) === -1) { // ldrsh [gd + 0x16b8 + 2 slot] == -1 0xcb394
        this.UI_SetComponentActivated(comp + 0x1f, true);
        this.UI_SetComponentAction(comp + 0x1f, 1, false);
      } else this.UI_SetComponentActivated(comp - 0x1f, true);
      slot = u8(slot + 1);
    }
  }

  /** The scroll thumb follows the page: y = base y + 2 * row (0xcb99c / 0xcb4dc). */
  moveThumb(/** @type {any} */ rowTimes2) { this.UI_SetComponentPositionY(0x68, s16(this.thumbY + rowTimes2)); }

  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ a) { // 0xcb3b4
    const h = this.host;
    if (i !== 8) return;
    if (a === 0xe) { h.changeFrame(3, 2); return; } // 0xcb3e0-0xcb3ec
    if (a !== 0xd) return;
    this.UI_SetComponentAction(i, 0, false);
    for (const c of [9, 0xb, 0x68, 0x69, 0x2a, 0x49]) this.UI_SetComponentActivated(c, true);
    const sel = h.game.getTimeLineSelect(); // [gd + 0x187c] column, [gd + 0x187d] row (the saves lane timelineSel4)
    const r6 = u8(sel.row * 5 + sel.col);
    this.menu.setCurSel(r6);
    this.shown = 1;
    if (r6 <= 0xe) this.page = 0;
    else if (r6 <= 0x90) this.page = u8(Math.floor(r6 / 5) - 2); // umull 0xcccccccd >> 2, - 2 0xcb634-0xcb640
    else this.page = 0x1b;
    const cur = s16(this.menu.getCurSel());
    this.moveThumb(2 * Math.trunc(cur / 5));
    this.base = u8(this.page * 5);
    let slot = this.base;
    for (let k = 0; k < TL_SLOTS; k += 1) {
      const c = TL_COL_EMPTY + k;
      const now = s16(this.menu.getCurSel());
      const word = h.game.getTimeLineWord(slot);
      if (slot !== now) {
        if (word === -1) { this.UI_SetComponentActivated(c, true); this.UI_SetComponentAction(c, 1, false); } else { this.UI_SetComponentActivated(c - 0x3e, true); this.UI_SetComponentAction(c - 0x3e, 0, false); }
      } else {
        const sw = h.game.getTimeLineWord(s16(this.menu.getCurSel()));
        const cc = sw === -1 ? c : c - 0x1f;
        this.UI_SetComponentActivated(cc, true);
        this.UI_SetComponentAction(cc, 0, false);
      }
      slot = u8(slot + 1);
    }
  }

  onReleasedComponent(/** @type {any} */ i) { // 0xcb658
    const h = this.host;
    this.resetTimelineSelection(i);
    if (i > 0x48) {
      this.releaseTimelineHigh(i);
      return;
    }
    if (i >= TL_COL_SELECTED) { // the selected event cell 0xcb758
      if (this.shown === 0) this.shown = 1;
      this.UI_SetComponentAction(i, 0, false);
      this.menu.setCurSel(s16(this.base - 0x2b + i));
      h.touchInitAll();
      return;
    }
    if (i > 0x29) { // the close button (0x2a) 0xcb844
      this.releaseTimelineClose();
      return;
    }
    if (i >= 0xc) { // an unlocked event cell 0xcb9d4
      if (this.shown === 0) this.shown = 1;
      this.menu.setCurSel(s16(this.base - 0xc + i));
      this.UI_SetComponentAction(i, 0, false);
      this.UI_SetComponentActivated(i, false);
      this.UI_SetComponentActivated(i + 0x1f, true);
      h.touchInitAll();
      return;
    }
    if (i !== 0xb) return;
    this.UI_SetComponentAction(i, 0, false); // page up 0xcb80c
    this.page = u8(this.page - 6);
    if (s8(this.page) <= 0) this.page = 0;
    this.pageChanged();
  }

  resetTimelineSelection(/** @type {any} */ i) {
    if (i === 0x69 || i === 0xb) return; // 0xcb678-0xcb740: every other press resets the selected cell shown before
    for (let k = 0; k < TL_SLOTS; k += 1) {
      const a = TL_COL_SELECTED + k;
      if (this.UI_GetComponentActivated(a)) {
        if (a !== i) { this.UI_SetComponentActivated(a, false); this.UI_SetComponentActivated(a - 0x1f, true); }
      } else if (this.UI_GetComponentActivated(a + 0x1f) && (this.UI_GetComponentAction(a + 0x1f) & 0xff) === 0) this.UI_SetComponentAction(a + 0x1f, 1, false);
    }
  }

  releaseTimelineHigh(/** @type {any} */ i) {
    const h = this.host;
    if (i < 0x4a) return;
    if (i > 0x67) {
      if (i !== 0x69) return;
      this.UI_SetComponentAction(i, 0, false); // page down 0xcb950
      this.page = u8(this.page + 6);
      if (s8(this.page) > 0x1a) this.page = 0x1b;
      this.pageChanged();
      return;
    }
    this.shown = 0; // an empty slot 0xcb7b4
    this.menu.setCurSel(s16(this.base - 0x4a + i));
    this.UI_SetComponentAction(i, 0, false);
    h.touchInitAll();
  }

  releaseTimelineClose() {
    const h = this.host;
    for (let c = 0xc; c !== 0x2a; c += 1) { this.UI_SetComponentActivated(c, false); this.UI_SetComponentActivated(c + 0x1f, false); this.UI_SetComponentActivated(c + 0x3e, false); }
    for (const c of [9, 0xb, 0x68, 0x69, 0x2a, 0x49]) this.UI_SetComponentActivated(c, false);
    this.UI_SetComponentAction(8, 0xe, false);
    this.UI_SetComponentAction(0x2a, 0, false);
    h.playSound(TL_SND_CLOSE, 1, 0);
    h.touchInitAll();
  }

  /** 0xcb984: after a page move - the new slots, the thumb, the sound (no Touch_InitTouchAll: a tail call into PlaySound). */
  pageChanged() {
    this.tlTimeSetPage();
    this.moveThumb(u8(this.page) << 1);
    this.shown = 0;
    this.host.playSound(TL_SND_PAGE, 1, 0);
  }

  preRender(/** @type {any} */ g) { // 0xcc71c
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
    for (let c = 0; c < 8; c += 1) this.UI_DrawSingleComponent(g, c);
    const full = (g.width !== 0x140 || g.height !== 0xf0)
      && applyRoP4Patch(this.host?.patchPolicy, 'ROP4-B12', 'timeline.preRenderDim', { width: g.width, height: g.height });
    g.fillRectBlend(0, 0, full ? g.width : 0x140, full ? g.height : 0xf0, 3, 0xff6e685c); // 0xcc80c
  }

  /** Timeline::TL_DrawTime 0xcbddc: the six hour labels (rows page .. page + 5) and the highlight bar of the cursor's row. */
  tlDrawTime(/** @type {any} */ g) {
    const h = this.host;
    const t = h.text;
    const cur = s16(this.menu.getCurSel());
    const curRow = Math.trunc(cur / 5);
    const bar = this.bar();
    const page = s8(this.page);
    let r5 = u8(this.page);
    let y = 0x3a;
    let by = 0x42;
    for (let i = 0; i < 6; i += 1) {
      const row = s8(r5);
      const q = Math.trunc(row / 3);
      const m = row - 3 * q;
      const label = m === 0 ? `${String(q + 8).padStart(2, '0')}H` : '.'; // MC_knlSprintk "%02d%s" (hour + 8, "H") / "%s" (".")
      const ty = m === 0 ? y + 4 : y; // 0xcbf34 / 0xcc010
      const on = s16(curRow) === s16(i + page);
      t.setColor(on ? 0xc09c58 : 0xcbc4ba);
      t.setOutColor(0x222222);
      t.drawOutTextAnchorH((g.width >> 1) - 0x5c, ty, label, label.length, 1, g.width);
      if (on) g.drawEffectClip(bar, (g.width >> 1) - 0x5c, by, bar.w, bar.h, 0, 0, 100, 100, 0, TL_HIGHLIGHT_ALPHA, 4, 0, 0x12);
      r5 = u8(r5 + 1);
      y += 0x17;
      by += 0x17;
    }
  }

  /** Timeline::TL_DrawName 0xcc1f0: the five column headers (a locked column draws the string-table label). */
  tlDrawName(/** @type {any} */ g) {
    const h = this.host;
    const t = h.text;
    const bar = this.bar();
    const cur = s16(this.menu.getCurSel());
    const rows = csvRowsOf(h);
    const w2 = g.width >> 1;
    const h2 = g.height >> 1;
    for (let i = 0; i < 5; i += 1) {
      const on = (cur - 5 * Math.trunc(cur / 5)) === i;
      const x = TL_TAB_X[i] + w2;
      if (h.game.getSwitchTimeCharOn(i) === 0) { // GameData::GetSwitchTimeCharOn 0x901fc
        const str = h.strings.get(TL_TEXT_LOCKED); // SDKUtils::getString(0xb, [this + 0x80]) 0xcc2dc
        if (on) g.drawEffectClip(bar, x - 6, h2 - 0x59, bar.w, bar.h, 0, 0, 100, 100, 0, TL_HIGHLIGHT_ALPHA, 4, 0, 9);
        t.drawSDKString(x + 0x10, h2 - 0x51, 0xa0, str, 0, 0, str.n, 1, on ? 0xc09c58 : 0xcbc4ba, 0x222222, on ? 1 : 0, 0, 0);
      } else {
        const name = rows.char ? rows.char(s8(this.tabChar[i])).name : rows.charName(s8(this.tabChar[i])); // [CSVData + 0x1c] + 0x18 * char + 0xc (csvrows4.js `char` / csvrows4-a.js `charName`)
        if (on) {
          g.drawEffectClip(bar, x - 6, h2 - 0x59, bar.w, bar.h, 0, 0, 100, 100, 0, TL_HIGHLIGHT_ALPHA, 4, 0, 9);
          t.setColor(0xc09c58); t.setOutColor(0x222222);
          t.drawOutText(x, h2 - 0x51, name);
        } else {
          t.setColor(0xcbc4ba);
          t.drawText(x, h2 - 0x51, name);
        }
      }
    }
  }

  postRender(/** @type {any} */ g) { // 0xcc59c
    const h = this.host;
    if ((this.UI_GetComponentAction(8) & 0xff) !== 0) return;
    this.tlDrawTime(g);
    this.tlDrawName(g);
    if (this.shown === 0) return;
    const word = h.game.getTimeLineWord(s16(this.menu.getCurSel())); // ldrh [gd + 0x16b8 + 2 cur] 0xcc60c
    if ((word & 0xffff) === 0xffff) return;
    const rows = csvRowsOf(h);
    const t = h.text;
    const row = rows.timeline(word & 0xffff); // [CSVData + 0x44] + 12 * word
    t.setColor(0x222222); t.setOutColor(0xcbc4ba);
    t.drawOutText((g.width >> 1) - 0x64, (g.height >> 1) + 0x4d, rows.room(row.roomIdx).name);
    t.setColor(0x222222); t.setOutColor(0x948b7f);
    t.drawOutText((g.width >> 1) - 0x64, (g.height >> 1) + 0x5d, row.dsc);
  }
}

export function createTimeline(/** @type {any} */ host, /** @type {any} */ id) { return new Timeline(host, id); }
