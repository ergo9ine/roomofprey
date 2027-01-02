// @ts-check
/**
 * Pack-4 `Keyword` (frame id 7, UI scene 7 "04_c_keybg..."): the keyword notebook of the collection - twelve cells per page (2 x 6) over
 * a tab row (ALL / three keyword types), a page arrow pair, the selected keyword's number / name / room line and the achievement gauge.
 * Ported from `Keyword::*` 0xa45e4-0xa7020 and replayed against the shipped frame under Unicorn (tools/rop-audit/rop4-notebook-a-cpu.py
 * scenarios `kw_*`, tests/rop4-parity-notebook-keyword.test.js).
 *
 * Fields: [0x7c] Menu (SetMenu(2, 6, n) + SetPage(12)), [0x84] tab type s8 (0 / 1 / 2 = flagA of the rows, 3 = ALL), [0x85] constant 4,
 * [0x86] tab component, [0x88] current page, [0x8c] / [0x90] / [0x94] the three text buffers of the selected keyword (10 / 20 / 20 bytes:
 * "NN." number, subject, "room/character"), [0x98] a cell is selected (the detail button is up), [0x9c] tab title SDKString, [0xa0] gauge
 * caption, [0xa4] "unknown" text (0xc1), [0xa8] row count of the tab (KW_GetKeyListMaxCount), [0xaa] open keywords of the tab, [0xb2] pressed
 * component (s16), [0xb4] / [0xb8] / [0xbc] gauge images (LoadGbm 0x889 / 0x88a / 0x88b), [0xc0] a cell was tapped, [0xc2] the keyword
 * of the selection has a name, [0xc4] component that closes the page, [0xc6] return index.
 *
 * Components of scene 7: 2 the paper (action 4 / 5 slide, 1 open), 3 chain, 4..7 side buttons (profile / keyword / ending / mission),
 * 8 the box, 9 / 10 / 11 / 12 the tabs (ALL, type 0, 1, 2), 13 / 14 next / previous page, 15 scrollbar art, 16 the detail button
 * ("more"), 17..28 the twelve cells, 29 close.
 *
 * Text buffers: the shipped buffers are `newArrFunc` heap blocks of 10 / 20 / 20 bytes that `strcat` fills without a bound; the longest
 * shipped subject is 17 bytes (the sum "room/character" at most 18), so no buffer overflows with the shipped catalog
 * (tests/rop4-parity-notebook-keyword.test.js proves both bounds) and the buffers are plain byte lists here.
 */

import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';
import { applyRoP4Patch, getActiveRoP4PatchPolicy } from '../../../domain/patches/policy.js';

export const KW_SCENE = 7;
export const KW_SND_BACK = 0x652;
export const KW_SND_TAP = 0x656;
export const KW_SND_CELL = 0x66a;
export const KW_GAUGE_IMG = [0x889, 0x88a, 0x88b]; // GrpMgr::LoadGbm(0x880 + 9 / 0xa / 0xb) 0xa698c
export const KW_TEXT_CHUNK = 3;

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);
const div = (/** @type {any} */ a, /** @type {any} */ b) => (b === 0 ? 0 : Math.trunc(a / b));
const cbytes = (/** @type {any} */ s) => Uint8Array.from(typeof s === 'string' ? Array.from(s, (/** @type {any} */ c) => c.charCodeAt(0) & 0xff) : s);

/** UtilMgr::UM_ITOA(v, digits) 0xd292c: zero padded, non-positive values print as zeros. */
const itoa = (/** @type {any} */ v, /** @type {any} */ digits) => (v > 0 ? String(v).padStart(digits, '0') : '0'.repeat(digits));

/** The records a Keyword run touches (for the page's preloader): the three gauge images. */
export function keywordAssets() {
  return { containers: KW_GAUGE_IMG.map((/** @type {any} */ id) => `df${id}_0`), defs: [] };
}

export class Keyword extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.menu = /** @type {any} */ (null); // [0x7c]
    this.tab = 0; // [0x84]
    this.b85 = 0; // [0x85]
    this.tabComp = 0; // [0x86]
    this.page = 0; // [0x88]
    this.buf8c = /** @type {any} */ ([]); // [0x8c] (newArr 10)
    this.buf90 = /** @type {any} */ ([]); // [0x90] (newArr 20)
    this.buf94 = /** @type {any} */ ([]); // [0x94] (newArr 20)
    this.armed = 0; // [0x98]
    this.title = /** @type {any} */ (null); // [0x9c]
    this.caption = /** @type {any} */ (null); // [0xa0]
    this.unknown = /** @type {any} */ (null); // [0xa4]
    this.total = 0; // [0xa8]
    this.open = 0; // [0xaa]
    this.pressed = -1; // [0xb2] (the constructor stores 0 into [0xb0], [0xb2]; Init stores -1)
    this.gauge = /** @type {any} */ ([null, null, null]); // [0xb4] [0xb8] [0xbc]
    this.tapped = 0; // [0xc0]
    this.known = 0; // [0xc2]
    this.closeComp = 0; // [0xc4]
    this.returnIdx = 0; // [0xc6]
  }

  /** The text-bank SDKString of `id` (SDKUtils::getString 0x77748): { id, enc, n, hex }. */
  getString(/** @type {any} */ id) { return this.host.strings.get(id); }

  /** Keyword::KW_LoadRes 0xa58b4. */
  kwLoadRes() {
    const h = this.host;
    h.loadTextChunk?.(KW_TEXT_CHUNK); // UM_LoadMultiTextChunk(3)
    this.buf8c = /** @type {any} */ ([]); this.buf90 = /** @type {any} */ ([]); this.buf94 = /** @type {any} */ ([]); // newArrFunc(10) / (0x14) / (0x14)
    if (h.cGVar.f0a === 0) h.csvLoad?.([5, 9, 3]); // CSVData::LoadCsvData(5 / 9 / 3) (menu only: a running game has them)
  }

  /** Keyword::KW_FreeRes 0xa686c. */
  kwFreeRes() {
    const h = this.host;
    if (h.cGVar.f0a === 0) h.csvFree?.([5, 9, 3]);
    this.title = /** @type {any} */ (null); this.caption = /** @type {any} */ (null); this.unknown = /** @type {any} */ (null);
    this.buf8c = /** @type {any} */ (null); this.buf90 = /** @type {any} */ (null); this.buf94 = /** @type {any} */ (null);
    h.freeTextChunk?.(KW_TEXT_CHUNK);
    this.kwFreeGageImg();
  }

  kwLoadGageImg() { // 0xa698c
    const h = this.host;
    this.gauge = KW_GAUGE_IMG.map((/** @type {any} */ id) => {
      const rec = `df${id}_0`;
      const c = h.images.childData(rec, 0);
      return { rec, child: null, w: c.w, h: c.h };
    });
  }

  kwFreeGageImg() { this.gauge = /** @type {any} */ ([null, null, null]); } // 0xa6838

  /** Keyword::Init 0xa6d1c. */
  init() {
    const h = this.host;
    this.kwLoadRes();
    if (!this.menu) this.menu = new Menu();
    for (const c of [2, 3, 4, 5, 6, 7]) this.UI_SetComponentActivated(c, true);
    this.UI_SetComponentAction(5, 1, false);
    this.UI_SetComponentAction(2, 1, false);
    for (const c of [0x1d, 8, 0xa, 0xb, 0xc, 0xf, 9]) this.UI_SetComponentActivated(c, true);
    this.UI_SetComponentAction(9, 1, false);
    this.tab = 3; // KW_SetTabIndex(3)
    this.tabComp = 9;
    this.kwTabInit(9);
    this.b85 = 4;
    this.kwSetKeyInfo(s16(this.menu.getCurSel()));
    this.title = this.getString(0xc2);
    this.kwLoadGageImg();
    this.pressed = -1; // KW_SetPressComponentIdx(-1)
    this.tapped = 0;
    this.armed = 0;
    void h;
  }

  free() { // 0xa6ce4
    this.menu = /** @type {any} */ (null);
    this.kwFreeRes();
  }

  keyPressed() {} // 0xa4630
  keyReleased() {} // 0xa4634
  callFrameFree() {} // 0xa6988

  resume() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(false); } // 0xa6c58
  pause() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(true); } // 0xa6c88
  process() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.checkAndPlaySound?.(); } // 0xa6cb8

  /** Keyword::ReturnFrameLoad 0xa69c0. */
  returnFrameLoad() {
    this.kwLoadGageImg();
    this.kwLoadRes();
    this.kwPageSet(true, this.tab);
    this.kwSetKeyInfo(s16(this.menu.getCurSel()));
    this.armed = 1;
    this.UI_SetComponentActivated(0x10, true);
  }

  /** Keyword::KW_GetEnableKeword 0xa5938: the open count of the tab (and, outside a game, the id list of every row of the tab). */
  kwGetEnableKeyword() {
    const g = this.host.game;
    const t = s8(this.tab);
    if (this.host.cGVar.f0a === 0) {
      g.countEnableKeywordType(t); // fills the id list (GetCountAllKeywordType); the count is dropped
      this.open = g.countOpenKeywordType(t);
    } else this.open = g.countEnableKeywordType(t);
  }

  /** Keyword::KW_TabInit(tabComp) 0xa59c0. */
  kwTabInit(/** @type {any} */ comp) {
    const h = this.host;
    const k = (comp & 0xff) - 9;
    if (k >= 0 && k <= 3) {
      const [tab, str] = [[3, 0xc2], [0, 0xc3], [1, 0xc4], [2, 0xc5]][k];
      this.tab = tab;
      if (this.title) this.title = this.getString(str); // getString(id, NULL) allocates a throwaway SDKString
    }
    this.kwGetEnableKeyword();
    const max = h.game.keywordListMax(this.tab); // KW_GetKeyListMaxCount: the cell [0xa8] keeps its value outside 0..3
    if (max !== null) this.total = s16(max);
    this.menu.setMenu(2, 6, h.cGVar.f0a !== 0 ? this.open : this.total);
    this.menu.setPage(0xc);
    this.menu.closeMenu();
    if (!this.title) this.title = { id: null, enc: 0, n: 0, hex: '' }; // new SDKString()
    this.kwPageSet(false, comp);
  }

  /** Keyword::KW_PageSet(refresh, tab) 0xa53a0. */
  kwPageSet(/** @type {any} */ refresh, /** @type {any} */ _tab = undefined) {
    const h = this.host;
    for (let c = 0x11; c !== 0x1d; c += 1) this.UI_SetComponentActivated(c, false);
    const max = h.game.keywordListMax(this.tab); // KW_GetKeyListMaxCount(tab)
    if (max !== null) this.total = s16(max);
    const cur = this.menu.getCurPage();
    const maxSel = this.menu.getMaxSel();
    let r7 = (Math.imul(0xc, s8(cur)) & 0xffff);
    let count = 0xc;
    if (s16(r7) >= s16(maxSel)) count = (maxSel + (0xc - r7)) & 0xff;
    r7 = s16(r7);
    this.kwPageComponentSet(refresh, s8(count));
    this.UI_SetComponentActivated(0xd, false);
    this.UI_SetComponentActivated(0xe, false);
    const c2 = s16(this.menu.getCurPage());
    if (c2 < s16(this.menu.getMaxPage())) {
      this.UI_SetComponentActivated(0xd, true);
      if (s16(this.menu.getCurPage()) > 1) this.UI_SetComponentActivated(0xe, true);
      else this.UI_SetComponentActivated(0xe, false);
    } else {
      this.UI_SetComponentActivated(0xd, false);
      if (s16(this.menu.getCurPage()) > 1) this.UI_SetComponentActivated(0xe, true);
      else this.UI_SetComponentActivated(0xe, false);
    }
    this.page = s16(this.menu.getCurPage());
  }

  /** Keyword::KW_PageComponentSet(refresh, count) 0xa4b48: the action (art) of every cell of the page. */
  kwPageComponentSet(/** @type {any} */ refresh, /** @type {any} */ count) {
    const h = this.host;
    const g = h.game;
    const page = this.menu.getCurPage() & 0xffff;
    const inGame = h.cGVar.f0a !== 0;
    if (count > 0) {
      const base = s16(0xc * (s16(page) - 1));
      for (let i = 0; i < count; i += 1) {
        const id = g.keywordIdAt(i + base);
        const row = g.keywordRow(id);
        const comp = 0x11 + i;
        const sw = g.getSwitchKeyword(id);
        const room = s8(row.b2);
        const flagB = s8(row.b3);
        if (sw === 1) {
          this.UI_SetComponentActivated(comp, true);
          if (!inGame) this.UI_SetComponentAction(comp, 0, false);
          else if (s16(h.cGVar.f4 ?? 0) !== room) this.UI_SetComponentAction(comp, 1, false);
          else if (s8(h.cGVar.f6 ?? 0) !== flagB) this.UI_SetComponentAction(comp, 1, false);
          else this.UI_SetComponentAction(comp, 5, false);
        } else if (sw === 2) {
          this.UI_SetComponentActivated(comp, true);
          if (!inGame || s16(h.cGVar.f4 ?? 0) !== room || s8(h.cGVar.f6 ?? 0) !== flagB) this.UI_SetComponentAction(comp, 0, false);
          else this.UI_SetComponentAction(comp, 4, false);
        } else if (sw === 0) {
          this.UI_SetComponentActivated(comp, true);
          this.UI_SetComponentAction(comp, 8, false);
        }
      }
    }
    if (refresh) { // the selected cell shows its highlighted art (table 0xe6c54)
      const cur = s16(this.menu.getCurSel());
      const comp = 0x11 + (cur - 12 * div(cur, 12));
      const a = this.UI_GetComponentAction(comp) & 0xff;
      this.UI_SetComponentAction(comp, a > 8 ? 0 : [2, 3, 0, 0, 6, 7, 0, 0, 9][a], false);
    }
  }

  /**
   * ALL-tab keyword info resolution (`tab === 3`, `f0a === 0`): preserves ARM32
   * `0xa50e4..0xa5218` leaks/`num(idx)` off-by-1 in `'strict-original'`; under
   * `'ROP4-B03'`, verifies unlock state (`getSwitchKeyword`), keeps locked rows
   * `known = 0`, and formats accurate `1..N` (`id + 1`) numbering.
   */
  kwSetAllTabKeyInfo(/** @type {any} */ idx, /** @type {any} */ num, /** @type {any} */ fin) {
    const h = this.host;
    const g = h.game;
    const policy = h.patchPolicy ?? getActiveRoP4PatchPolicy();
    if (policy.isEnabled('ROP4-B03')) {
      const id = g.keywordIdAt(idx);
      const sw = id >= 0 ? g.getSwitchKeyword(id) : 0;
      const numId = id >= 0 ? id + 1 : idx + 1;
      this.buf8c = num(numId);
      if (sw === 0) {
        this.known = 0;
        if (!this.unknown) this.unknown = this.getString(0xc1);
        policy.patchFired({
          id: 'ROP4-B03',
          site: 'keyword.allTabMask',
          detail: { idx, keywordId: id, locked: true },
        });
        return;
      }
      this.known = 1;
      this.buf90 = [...g.keywordRow(id).subject];
      fin(id);
      if (idx >= this.open) {
        policy.patchFired({
          id: 'ROP4-B03',
          site: 'keyword.allTabMask',
          detail: { idx, keywordId: id, locked: false, fixedNumbering: true },
        });
      }
      return;
    }
    let pos = -1;
    if (this.open > 0) for (let k = 0; k < this.open; k += 1) if (g.keywordIdAt(k) === idx) { pos = k; break; }
    if (pos >= 0) {
      this.buf8c = num(idx + 1);
      this.buf90 = [...g.keywordRow(g.keywordIdAt(pos)).subject];
      this.known = 1;
    } else {
      this.known = 1;
      this.buf8c = num(idx);
      this.buf90 = [...g.keywordRow(idx).subject];
    }
    fin(idx);
  }

  /** Populate category tabs (0..2) with `ROP4-B03` locked-keyword masking when outside a game. */
  kwSetCategoryTabKeyInfo(/** @type {any} */ idx, /** @type {any} */ num, /** @type {any} */ fin) {
    const h = this.host;
    const g = h.game;
    const id = g.keywordIdAt(idx);
    const sw = id >= 0 ? g.getSwitchKeyword(id) : 0;
    if (h.cGVar.f0a === 0 && sw === 0 && applyRoP4Patch(h.patchPolicy, 'ROP4-B03', 'keyword.categoryTabMask', { tab: s8(this.tab), idx, keywordId: id })) {
      this.known = 0;
      this.buf8c = num(id >= 0 ? id + 1 : idx + 1);
      if (!this.unknown) this.unknown = this.getString(0xc1);
      return;
    }
    this.known = 1;
    this.buf8c = num(id + 1);
    this.buf90 = [...g.keywordRow(id).subject];
    fin(id);
  }

  /**
   * Keyword::KW_SetKeyInfo(idx) 0xa4f3c: the number ("NN."), subject and "room/character" strings of the selected cell.
   * Outside a game the ALL tab searches the first `open` slots of the id list for the cell (a cell past them takes the number idx
   * instead of idx + 1 and reads its own row).
   */
  kwSetKeyInfo(/** @type {any} */ idx) {
    const h = this.host;
    const g = h.game;
    this.known = 0;
    if (this.buf8c) this.buf8c = /** @type {any} */ ([]);
    if (this.buf90) this.buf90 = /** @type {any} */ ([]);
    if (this.buf94) this.buf94 = /** @type {any} */ ([]);
    const num = (/** @type {any} */ v) => [...cbytes(itoa(v, 2)), 0x2e];
    const roomLine = (/** @type {any} */ id) => {
      const row = g.keywordRow(id);
      return [...h.services.csvRows.room(s8(row.b2)).name, 0x2f, ...h.services.csvRows.charName(s8(row.b0))];
    };
    const fin = (/** @type {any} */ id) => { this.buf94 = roomLine(id); };
    if (s8(this.tab) !== 3) {
      this.kwSetCategoryTabKeyInfo(idx, num, fin);
      return;
    }
    if (h.cGVar.f0a === 0) {
      this.kwSetAllTabKeyInfo(idx, num, fin);
      return;
    }
    const id = g.keywordIdAt(idx);
    if (id === -1) { // an empty slot: the "unknown" text and a room line read from the row before the table
      if (!this.unknown) this.unknown = this.getString(0xc1);
      else this.unknown = this.getString(0xc1);
      throw new RangeError('rop4 Keyword: KW_SetKeyInfo on an empty id slot reads the row before the CSV table (unreachable: the list never holds -1)');
    }
    this.buf8c = num(id + 1);
    this.buf90 = [...g.keywordRow(id).subject];
    this.known = 1;
    fin(id);
  }

  /** Keyword::KW_SceneOutComponent 0xa49a0. */
  kwSceneOutComponent() {
    for (const c of [0x1d, 8, 0xa, 0xb, 0xc, 0xf, 9, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x10, 0xd, 0xe, 4, 5, 6, 7]) {
      this.UI_SetComponentActivated(c, false);
    }
  }

  preRender(/** @type {any} */ g) { // 0xa45e4
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
  }

  /** Keyword::PostRender 0xa6b24. */
  postRender(/** @type {any} */ g) {
    const t = this.host.text;
    if (s8(this.UI_GetComponentAction(2)) !== 1) return;
    this.kwDrawAchievement(g);
    const w = g.width >> 1;
    const hh = g.height >> 1;
    if (this.armed !== 0) {
      if (this.known !== 0) { this.kwDrawSelectKeyInfo(g); return; }
      if (this.unknown) t.drawSDKString(w - 0x4f, hh + 0x5a, 0xc8, this.unknown, 0, 0, this.unknown.n, 0, 0x645a4e, 0x222222, 1, 0, 0);
    } else if (this.tapped === 0 && this.title) {
      t.drawSDKString(w - 0x56, hh + 0x5a, 0xc8, this.title, 0, 0, this.title.n, 0, 0x645a4e, 0x222222, 1, 0, 0);
    }
  }

  /** Keyword::KW_DrawSelectKeyInfo 0xa6a20. */
  kwDrawSelectKeyInfo(/** @type {any} */ g) {
    const t = this.host.text;
    const w = g.width >> 1;
    const hh = g.height >> 1;
    t.setColor(0x948b7f); t.setOutColor(0x222222);
    t.drawOutText(w - 0x56, hh + 0x5b, this.buf8c);
    t.drawOutText(w - 0x45, hh + 0x5a, this.buf90);
    t.setColor(0x645a4e); t.setOutColor(0x222222);
    t.drawOutTextAnchorH(w + 0x72, hh + 0x5a, this.buf94, this.buf94.length, 2, g.width);
  }

  /** Keyword::KW_DrawAchievement 0xa6348: the gauge (open keywords of the tab / all of them) and its captions. */
  kwDrawAchievement(/** @type {any} */ g) {
    const t = this.host.text;
    const total = this.total & 0xffff;
    if (total !== 0) {
      const pct = div(((this.open & 0xffff) * 100) | 0, s16(total));
      const cols = s16(div(pct * 0xd8, 100));
      for (let i = 0; i < cols; i += 1) {
        const x = this.UI_GetComponentPositionX(8, true);
        const y = this.UI_GetComponentPositionY(8, true);
        const img = i === 0 ? this.gauge[0] : (i === cols - 1 ? this.gauge[2] : this.gauge[1]);
        g.drawImage(img, s16(x) + 0xa + i, s16(y) + 0x1f, 9);
      }
    }
    this.caption = this.getString(0xc0);
    t.setColor(0xcbc4ba); t.setOutColor(0x222222);
    const x8 = s16(this.UI_GetComponentPositionX(8, true));
    const y8 = s16(this.UI_GetComponentPositionY(8, true));
    const pageText = cbytes(`${s16(this.menu.getCurPage())}/${s16(this.menu.getMaxPage())}`);
    t.drawOutTextAnchorH(x8 + 0xe1, y8 + 0x21, pageText, pageText.length, 2, g.width);
    t.drawSDKString(x8 + 0xe1 - 8 * pageText.length, y8 + 0x21, 0xc8, this.caption, 0, 0, this.caption.n, 2, 0x948b7f, 0x222222, 1, 0, 0);
    const countText = cbytes(`  ${s16(this.open)}/${s16(this.total)}`);
    t.setColor(0x948b7f); t.setOutColor(0x222222);
    t.drawOutTextAnchorH((g.width >> 1) - 0x50, (g.height >> 1) - 0x2d, countText, countText.length, 0, g.width);
  }

  /** Keyword::onPressedComponent 0xa4850. */
  onPressedComponent(/** @type {any} */ i) {
    const c = s16(i);
    if (c === 0x10 || c === 0x1d) this.UI_SetComponentAction(c, 1, false);
    else if (c >= 0x11 && c <= 0x1c) {
      const a = this.UI_GetComponentAction(c) & 0xff;
      if (a === 0) this.UI_SetComponentAction(c, 2, false);
      else if (a === 1) this.UI_SetComponentAction(c, 3, false);
      else if (a === 4) this.UI_SetComponentAction(c, 6, false);
      else if (a === 5) this.UI_SetComponentAction(c, 7, false);
      else if (a === 8) this.UI_SetComponentAction(c, 9, false);
    }
    this.pressed = c; // KW_SetPressComponentIdx(i)
  }

  /** Keyword::onDraggedComponent 0xa471c. */
  onDraggedComponent() {
    const p = this.pressed & 0xffff;
    if (p === 0) return;
    const sp = s16(p);
    if (sp < 0x11 || sp > 0x1c) this.UI_SetComponentAction(sp, 0, false);
    else {
      const a = this.UI_GetComponentAction(sp) & 0xff;
      if (a === 2) this.UI_SetComponentAction(sp, 0, false);
      else if (a === 3) this.UI_SetComponentAction(sp, 1, false);
      else if (a === 6) this.UI_SetComponentAction(sp, 4, false);
      else if (a === 7) this.UI_SetComponentAction(sp, 5, false);
      else if (a === 9) this.UI_SetComponentAction(sp, 8, false);
    }
    this.pressed = -1;
  }

  /** The tail every handled release shares (0xa5c30 / 0xa5c50): the tap sound, the pressed cell cleared, the touch latches reset. */
  releaseTail(/** @type {any} */ snd) {
    const h = this.host;
    if (snd !== null) h.playSound(snd, 1, 0);
    this.pressed = -1;
    h.touchInitAll();
  }

  /** Keyword::UI_OnSpriteEndFrame(i, action) 0xa4e48: the paper slid out (action 5): the frame change of the pressed component. */
  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ a) {
    const h = this.host;
    if (i !== 2 || a === 4 || a !== 5) return;
    switch (s16(this.closeComp)) {
      case 4: h.changeFrame(5, 4); break;
      case 6: h.changeFrame(5, 8); break;
      case 7: h.changeFrame(5, 9); break;
      case 0x1d: h.changeFrame(4, h.cGVar.f0a !== 0 ? 2 : 0); break;
      default: break;
    }
  }

  /** Keyword::onReleasedComponent 0xa5b24. */
  onReleasedComponent(/** @type {any} */ i) {
    const h = this.host;
    const c = s16(i);
    const k = c - 4;
    if (k < 0 || k > 0x19) { this.pressed = -1; return; }
    switch (c) {
      case 4: h.changeFrame(5, 4); this.releaseTail(KW_SND_TAP); return;
      case 6: h.changeFrame(5, 8); this.releaseTail(KW_SND_TAP); return;
      case 7: h.changeFrame(5, 9); this.releaseTail(KW_SND_TAP); return;
      case 9: case 10: case 11: case 12: this.tabButton(c); return;
      case 13: this.pageArrow(true); return;
      case 14: this.pageArrow(false); return;
      case 16: this.openDetail(); return;
      case 29: this.closeFrame(); return;
      default:
        if (c >= 17 && c <= 28) { this.cellReleased(c); return; }
        this.pressed = -1; // 5 / 8 / 15 and the rest: the default arm
    }
  }

  tabButton(/** @type {any} */ c) {
    for (let k = 9; k !== 0xd; k += 1) this.UI_SetComponentAction(k, 0, false);
    this.UI_SetComponentAction(s16(this.pressed), 1, false); // KW_GetPressComponentIdx()
    this.menu.setCurSel(0);
    this.kwTabInit(s8(c));
    if (this.armed !== 0) { this.armed = 0; this.UI_SetComponentActivated(0x10, false); }
    if (this.tapped !== 0) this.tapped = 0;
    this.releaseTail(KW_SND_TAP);
  }

  /** The common tail of the page arrows (0xa5d88): the detail button is dropped and both arrows are re-checked. */
  arrowTail() {
    this.armed = 0;
    this.UI_SetComponentActivated(0x10, false);
    const cur = s16(this.menu.getCurPage());
    const max = s16(this.menu.getMaxPage());
    if (cur < max) {
      if (!this.UI_GetComponentActivated(0xd)) this.UI_SetComponentActivated(0xd, true);
    } else if (s16(this.menu.getCurPage()) === s16(this.menu.getMaxPage())) this.UI_SetComponentActivated(0xd, false);
    if (s16(this.menu.getCurPage()) <= 1) {
      if (s16(this.menu.getCurPage()) === 1) this.UI_SetComponentActivated(0xe, false);
    } else if (!this.UI_GetComponentActivated(0xe)) this.UI_SetComponentActivated(0xe, true);
    this.releaseTail(KW_SND_TAP);
  }

  pageArrow(/** @type {any} */ next) {
    if (next) {
      this.UI_SetComponentAction(0xd, 0, false);
      const cur = s16(this.menu.getCurPage());
      const max = s16(this.menu.getMaxPage());
      if (max > s8(cur - 1)) this.menu.setCurSel(s16(Math.imul(0xc, s8(cur)))); // the first cell of the next page
      this.menu.getCurPage();
      this.kwSetKeyInfo(s16(this.menu.getCurSel()));
      this.kwPageSet(false);
      this.arrowTail();
      return;
    }
    this.UI_SetComponentAction(0xe, 0, false);
    const r3 = s8(s16(this.menu.getCurPage()) - 1);
    if (r3 > 0) this.menu.setCurSel(s16(Math.imul(0xc, s8(r3 - 1))));
    this.kwPageSet(false);
    this.kwSetKeyInfo(s16(this.menu.getCurSel()));
    this.arrowTail();
  }

  /** The id of the selected cell (gd+0x138+6+2 cur). */
  selectedId() { return this.host.game.keywordIdAt(s16(this.menu.getCurSel())); }

  /** The "more" button (comp 16): open the CollectDetail page of the selected keyword (0xa5eb4). */
  openDetail() {
    const h = this.host;
    this.UI_SetComponentAction(0x10, 0, false);
    const id = this.selectedId();
    if (h.game.getSwitchKeyword(id) === 1) {
      h.game.setSwitchKeyword(id, 2);
      this.UI_SetComponentAction(0x10, 0, false);
    }
    h.changeFrame(2, 6);
    h.cGVar.fc = 7; // strh 7,[cGVar+0xc]: the caller CollectDetail reads
    this.UI_SetComponentAction(0x10, 0, false);
    this.releaseTail(KW_SND_TAP);
  }

  /** A cell (comps 17..28) released (0xa5f44). */
  cellReleased(/** @type {any} */ c) {
    const h = this.host;
    const cur = s16(this.menu.getCurSel());
    const r8 = c - 0x11;
    if (r8 === cur - 12 * div(cur, 12) && this.armed !== 0) { // the selected cell tapped again: the detail opens
      const id = this.selectedId();
      if (h.game.getSwitchKeyword(id) === 1) {
        h.game.setSwitchKeyword(id, 2);
        this.UI_SetComponentAction(c, 2, false);
      }
      h.changeFrame(2, 6);
      h.cGVar.fc = 7;
      this.returnIdx = id & 0xffff; // strh [gd+0x13e+2cur],[0xc6]
      h.playSound(KW_SND_TAP, 1, 0);
      if (this.tapped === 0) this.tapped = 1;
      this.pressed = -1;
      h.touchInitAll();
      return;
    }
    for (let sl = 0x11; sl !== 0x1d; sl += 1) { // every other cell back to its idle art
      if (sl === c) continue;
      const a = this.UI_GetComponentAction(sl) & 0xff;
      if (a === 2) this.UI_SetComponentAction(sl, 0, false);
      else if (a === 3) this.UI_SetComponentAction(sl, 1, false);
      else if (a === 7) this.UI_SetComponentAction(sl, 5, false);
      else if (a === 6) this.UI_SetComponentAction(sl, 4, false);
      else if (a === 9) this.UI_SetComponentAction(sl, 8, false);
    }
    this.menu.setCurSel(s16(Math.imul(s16(this.menu.getCurPage()) - 1, 0xc) + r8));
    this.kwSetKeyInfo(s16(this.menu.getCurSel()));
    h.playSound(KW_SND_CELL, 1, 0);
    if (this.armed === 0) { this.armed = 1; this.UI_SetComponentActivated(0x10, true); }
    if (this.tapped === 0) this.tapped = 1;
    this.pressed = -1;
    h.touchInitAll();
  }

  /** The close button (comp 29, 0xa5bb0). */
  closeFrame() {
    const h = this.host;
    this.UI_SetComponentAction(0x1d, 0, false);
    if (s8(h.options[10]) === 1) { // the paper slides out first; UI_OnSpriteEndFrame(2, 5) changes the frame
      this.kwSceneOutComponent();
      this.UI_SetComponentAction(2, 5, false);
      this.closeComp = 0x1d;
    } else h.changeFrame(4, h.cGVar.f0a !== 0 ? 2 : 0);
    h.cGVar.f7c = 0; // strb 0,[cGVar+0x7c]
    h.playSound(KW_SND_BACK, 1, 0);
    this.pressed = -1;
    h.touchInitAll();
  }
}

export function createKeyword(/** @type {any} */ host, /** @type {any} */ id) { return new Keyword(host, id); }
