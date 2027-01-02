// @ts-check
/**
 * Pack-4 `CollectDetail` (frame id 6, UI scene 6 "04_c_detailbg..."): the detail page of one collection entry - a keyword (caller 7), a profile
 * (caller 5), an ending (caller 8) or a mission (caller 9), pushed over its list frame with `ChangeFrame(2, 6)` after the caller stored its id
 * into cGVar[0xc] (`strh n,[cGVar+0xc]`). Ported from `CollectDetail::*` 0x53390-0x54f5c (ctor 0x54f5c / 0x54e88) and replayed against the
 * shipped frame under Unicorn (tools/rop-audit/rop4-notebook-a-cpu.py scenarios `cd_*`, tests/rop4-parity-notebook-detail.test.js).
 *
 * The page walks the CALLER's list: it keeps no entry of its own, it reads the selected id through the caller frame object CreateFrame stored
 * in cGVar (`host.cGVar.frameRef`: ProfileBase 5 [cGVar+0xdc], Keyword 7 [+0xe0], ColEnd 8 [+0xe4], Mission 9 [+0xe8]) and moves the caller's own
 * Menu with `Menu::KeyLeftRight` (comps 11 / 12 = next / previous entry) - the caller shows the entry it was left on when the page closes.
 * The ending and mission callers are other frames' objects: `ColEnd` exposes `menu`, `list` (the s8 ending ids, [this+0x80]) and
 * `count` ([0x86], CE_GetAttainment 0xd2bb4), `Mission` exposes `menu` and `count` ([0x90], CM_GetListCount 0x511a8); the mission id list is
 * GameData gd+0x167e (`game.missionListAt`).
 *
 * Fields: [0x7a] Menu (SetMenu(1, 1, [0xe2])), [0x90] zoomed picture, [0x94] a picture is zoomed, [0x96] return-frame byte (never written
 * after the constructor), [0x98] the 50-byte "NN.subject" title line, [0xcc] / [0xd0] C strings (room / character line and the body text),
 * [0xd4] mission group byte, [0xd8] header SDKString, [0xdc] mission description is shown, [0xdd] the entry is known, [0xde] picture index,
 * [0xe0] ending replay scene (s16), [0xe2] entries of the caller's list, [0xe4] pressed component (s16, the constructor stores 0).
 *
 * Components of scene 6: 2 paper, 3 chain, 4..7 side buttons (profile / keyword / ending / mission; the caller's own is lit), 8 title
 * background, 9 / 10 left / right body-page arrows (inert: the page has a single body), 11 / 12 next / previous entry, 13 the picture button
 * (a keyword / profile picture is zoomed, an ending replay is started), 14 back (and the single component of the zoomed picture), 15 close.
 */

import { BaseFrame } from '../frame-controller.js';
import { Menu } from '../menu.js';
import { applyRoP4Patch, getActiveRoP4PatchPolicy } from '../../../domain/patches/policy.js';
import { drawOutText3, drawOutText2 } from './notebook-text.js';

export const CD_SCENE = 6;
export const CD_PICTURE_BASE = 0x213; // PD_LoadPicture: GrpMgr::LoadGbm(idx + 0x210 + 3) 0x540cc

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);
const cbytes = (/** @type {any} */ s) => Array.from(s, (/** @type {any} */ c) => c.charCodeAt(0) & 0xff);
/** MC_knlSprintk(buf, "%02d." / "%03d.", n): the number zero padded to the width (a negative number keeps its sign inside the width). */
const numLine = (/** @type {any} */ n, /** @type {any} */ width) => `${n < 0 ? `-${String(-n).padStart(width - 1, '0')}` : String(n).padStart(width, '0')}.`;

/** The records a CollectDetail run touches (for the page's preloader): every picture index a keyword / profile row names. */
export function detailAssets(/** @type {any} */ content) {
  const idx = new Set();
  for (const k of content?.keywords ?? []) if (k.imgIdx !== null && k.imgIdx !== undefined && k.imgIdx >= 0) idx.add(k.imgIdx);
  for (const p of content?.profiles ?? []) if (p.reserved !== null && p.reserved !== undefined && p.reserved >= 0) idx.add(p.reserved);
  return { containers: [...idx].map((/** @type {any} */ i) => `df${CD_PICTURE_BASE + i}_0`), defs: [] };
}

export class CollectDetail extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.menu = new Menu(); // [0x7a] (the constructor builds it in place)
    this.picture = /** @type {any} */ (null); // [0x90]
    this.zoom = 0; // [0x94]
    this.retFrame = 0; // [0x96]
    this.title = /** @type {any} */ ([]); // [0x98] (0x32 bytes)
    this.line = /** @type {any} */ (null); // [0xcc]
    this.body = /** @type {any} */ (null); // [0xd0]
    this.group = 0; // [0xd4]
    this.header = /** @type {any} */ (null); // [0xd8]
    this.descShown = 0; // [0xdc]
    this.known = 0; // [0xdd]
    this.picIdx = 0; // [0xde]
    this.endScene = 0; // [0xe0]
    this.count = 0; // [0xe2]
    this.pressed = 0; // [0xe4]
  }

  caller() { return s16(this.host.cGVar.fc ?? 0); } // [cGVar+0xc]
  getString(/** @type {any} */ id) { return this.host.strings.get(id); }
  newHeader() { return { id: null, enc: 0, n: 0, hex: '' }; } // new SDKString()
  ref(/** @type {any} */ id) {
    const f = this.host.cGVar.frameRef?.[id];
    if (!f) throw new RangeError(`rop4 CollectDetail: the caller frame ${id} was never created (cGVar frame cell is NULL)`);
    return f;
  }

  /** CollectDetail::Init 0x54954. */
  init() {
    const h = this.host;
    const g = h.game;
    this.known = 0;
    for (const c of [2, 3, 4, 5, 6, 7, 8, 0xf]) this.UI_SetComponentActivated(c, true);
    this.UI_SetComponentSingle(0xe, true);
    if (h.cGVar.f0a === 0) h.csvLoad?.([4, 9]);
    const caller = this.caller();
    switch (caller) {
      case 9: {
        this.header = this.newHeader();
        h.loadTextChunk?.(3);
        this.count = s16(this.ref(9).count); // Mission::CM_GetListCount 0x511a8
        this.UI_SetComponentAction(2, 3, false);
        this.UI_SetComponentAction(7, 1, false);
        if (h.cGVar.f0a === 0) h.csvLoad?.([7]);
        break;
      }
      case 8: {
        if (!this.header) this.header = this.newHeader();
        this.count = s16(this.ref(8).count); // ColEnd::CE_GetAttainment 0xd2bb4
        this.UI_SetComponentAction(2, 2, false);
        this.UI_SetComponentAction(6, 1, false);
        h.csvLoad?.([6]);
        if (h.cGVar.f0a === 0) h.csvLoad?.([3]);
        h.loadTextChunk?.(3);
        break;
      }
      case 7: {
        if (!this.header) this.header = this.newHeader();
        this.count = h.cGVar.f0a !== 0 ? s16(this.ref(7).open) : s16(this.ref(7).total);
        this.UI_SetComponentAction(2, 1, false);
        this.UI_SetComponentAction(5, 1, false);
        if (h.cGVar.f0a === 0) h.csvLoad?.([5, 9, 3]);
        h.loadTextChunk?.(3);
        break;
      }
      case 5: {
        this.count = s8(g.countEnableProfile(s8(this.ref(4).charIdx)));
        this.UI_SetComponentAction(2, 0, false);
        this.UI_SetComponentAction(4, 1, false);
        break;
      }
      default: break;
    }
    this.menu.setMenu(1, 1, this.count);
    this.menu.setPage(1);
    this.menu.closeMenu();
    this.pdSetInfo(caller, -1);
  }

  /** CollectDetail::Free 0x5482c. */
  free() {
    const h = this.host;
    if (h.cGVar.f0a === 0) h.csvFree?.([4, 9]);
    this.line = /** @type {any} */ (null);
    this.body = /** @type {any} */ (null);
    const caller = this.caller();
    if (h.cGVar.f0a === 0) {
      if (caller === 7) h.csvFree?.([9, 3, 5]);
      else if (caller === 8) h.csvFree?.([6, 3]);
      else if (caller === 9) h.csvLoad?.([7]); // the shipped Free LoadCsvData(7)s here (0x54910)
    } else if (caller === 8) h.csvFree?.([6]);
  }

  keyPressed() {} // 0x533dc
  keyReleased() {} // 0x533e0
  callFrameFree() {} // 0x533e4

  resume() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(false); } // 0x5432c
  pause() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.playTimePause?.(true); } // 0x5435c
  process() { const h = this.host; if (h.cGVar.f0a !== 0) h.game.checkAndPlaySound?.(); } // 0x54800

  /** CollectDetail::Touch_Proc 0x540e8: a release anywhere closes the zoomed picture. */
  touchProc() {
    if (this.host.touchIsReleaseState() && this.zoom !== 0) { this.zoom = 0; this.pdFreePicture(); }
  }

  pdFreePicture() { this.picture = /** @type {any} */ (null); } // 0x54098

  /** CollectDetail::PD_LoadPicture(idx) 0x540bc. */
  pdLoadPicture(/** @type {any} */ idx) {
    const h = this.host;
    this.pdFreePicture();
    const rec = `df${CD_PICTURE_BASE + s8(idx)}_0`;
    const c = h.images.childData(rec, 0);
    this.picture = { rec, child: null, w: c.w, h: c.h };
    this.zoom = 1;
  }

  /** CollectDetail::ReturnFrameLoad 0x533e8: only an ending page (caller 8) refreshes its lines. */
  returnFrameLoad() {
    const h = this.host;
    if (this.caller() !== 8) return;
    const ce = this.ref(8);
    const rows = h.services.csvRows;
    if (h.cGVar.f0a === 0) h.csvLoad?.([3]);
    const eid = s8(ce.list[s16(ce.menu.getCurSel())]);
    this.title = [...cbytes(numLine(eid + 1, 2)), ...rows.ending(eid).title]; // sprintk rewrites the head of the buffer, strcat appends
    this.line = rows.charName(s8(rows.ending(eid).b1));
  }

  /** The "NN." + text title line (the buffer is memset first by PD_SetInfo; ReturnFrameLoad rewrites its head only). */
  setTitle(/** @type {any} */ n, /** @type {any} */ width, /** @type {any} */ text) { this.title = [...cbytes(numLine(n, width)), ...text]; }

  /** Mask locked keyword fields (`ROP4-B04`), keeping ARM32 leak in `'strict-original'`. */
  applyLockedKeywordMask(/** @type {any} */ tab, /** @type {any} */ keywordId) {
    const h = this.host;
    this.header = this.getString(0xc1);
    this.body = /** @type {any} */ (null);
    this.known = 0;
    const policy = h.patchPolicy ?? getActiveRoP4PatchPolicy();
    if (!policy.isEnabled('ROP4-B04')) return;
    this.title = /** @type {any} */ ([]);
    this.line = /** @type {any} */ (null);
    policy.patchFired({
      id: 'ROP4-B04',
      site: 'collectDetail.lockedMask',
      detail: { tab, keywordId, f0a: h.cGVar.f0a },
    });
  }

  /** CollectDetail::PD_SetInfo keyword case (`caller === 7`) 0x53c7c..0x54084. */
  pdSetKeywordInfo(/** @type {any} */ button, /** @type {any} */ picture) {
    const h = this.host;
    const g = h.game;
    const rows = h.services.csvRows;
    const kw = this.ref(7);
    if (button === 0xb) kw.menu.keyLeftRight(8);
    else if (button === 0xc) kw.menu.keyLeftRight(4);
    const sel = s16(kw.menu.getCurSel());
    const id = g.keywordIdAt(sel);
    if (g.getSwitchKeyword(id) === 1) g.setSwitchKeyword(id, 2);
    // A second tap on a list cell can already have marked this item as read.
    if (g.getSwitchKeyword(id) === 2) g.persistCollectionRead?.('keyword', id);
    kw.returnIdx = g.keywordIdAt(s16(kw.menu.getCurSel())); // KW_SetReturnCurIdx
    const sel1 = s16(kw.menu.getCurSel());
    const tab = s8(kw.tab);
    const width = (/** @type {any} */ idx) => (idx > 0x63 ? 3 : 2);
    const fill = (/** @type {any} */ lid, /** @type {any} */ idx) => {
      const row = g.keywordRow(lid);
      this.setTitle(lid + 1, width(idx), row.subject);
      this.line = rows.room(s8(row.b2)).name;
      this.body = row.desc;
      return row;
    };
    if (tab === 3 && h.cGVar.f0a === 0) {
      let found = -1;
      for (let k = 0; k < s16(kw.total); k += 1) if (g.keywordIdAt(k) === sel1) { found = k; break; }
      if (found < 0) return sel1;
      // the number comes from the cell index, the row from the list slot that holds it (0x53fc0 / 0x53fdc)
      const row = g.keywordRow(g.keywordIdAt(found));
      this.setTitle(sel1 + 1, width(sel1), row.subject);
      this.line = rows.room(s8(row.b2)).name;
      this.body = row.desc;
      const kid = g.keywordIdAt(sel1);
      if (g.getSwitchKeyword(kid) === 0) { this.applyLockedKeywordMask(tab, kid); return sel1; }
      this.known = 1;
      picture(row.b4);
      return sel1;
    }
    const lid = g.keywordIdAt(sel1);
    if (tab === 3 && lid === -1) return sel1;
    const row = fill(lid, sel1);
    if (tab !== 3 && g.getSwitchKeyword(lid) === 0) { this.applyLockedKeywordMask(tab, lid); return sel1; }
    this.known = 1;
    picture(row.b4);
    return sel1;
  }

  pdAdvanceMenu(/** @type {any} */ frame, /** @type {any} */ button) {
    if (button === 0xb) frame.menu.keyLeftRight(8);
    else if (button === 0xc) frame.menu.keyLeftRight(4);
  }

  pdUpdateArrows(/** @type {any} */ fp) {
    this.UI_SetComponentActivated(0xb, this.count - 1 > fp);
    this.UI_SetComponentActivated(0xc, fp > 0);
  }

  pdSetPictureButton(/** @type {any} */ b4) {
    if (b4 === 0xff) this.UI_SetComponentActivated(0xd, false);
    else { this.picIdx = b4; this.UI_SetComponentActivated(0xd, true); }
  }

  pdSetMissionInfo(/** @type {any} */ button) {
    const g = this.host.game;
    const rows = this.host.services.csvRows;
    this.descShown = 0;
    const ms = this.ref(9);
    this.pdAdvanceMenu(ms, button);
    const mid = g.missionListAt(s16(ms.menu.getCurSel()));
    const row = rows.mission(mid);
    this.setTitle(mid + 1, 2, row.title);
    this.group = row.group;
    if (g.getMissionSwitch(mid) !== 0 || s8(this.group) <= 0) { this.descShown = 1; this.body = row.desc; } else this.descShown = 0;
    return s16(ms.menu.getCurSel());
  }

  pdSetEndingInfo(/** @type {any} */ button) {
    const h = this.host;
    const g = h.game;
    const rows = h.services.csvRows;
    const ce = this.ref(8);
    this.endScene = -1;
    this.pdAdvanceMenu(ce, button);
    const eid = s8(ce.list[s16(ce.menu.getCurSel())]);
    const sw = g.getSwitchEnd(eid);
    this.known = 1;
    if (sw === 0) this.known = 0;
    else if (sw === 1) g.setSwitchEnd(eid, 2);
    if (sw === 1 || sw === 2) g.persistCollectionRead?.('endings', eid);
    const e2 = s8(ce.list[s16(ce.menu.getCurSel())]);
    const fp = s16(ce.menu.getCurSel());
    const row = rows.ending(e2);
    this.setTitle(e2 + 1, 2, row.title);
    this.line = rows.charName(s8(row.b1));
    if (this.known === 0) {
      if (applyRoP4Patch(h.patchPolicy, 'ROP4-B04', 'collectDetail.lockedEndingMask', { endingId: e2 })) {
        this.title = /** @type {any} */ ([]);
        this.line = /** @type {any} */ (null);
      }
      this.header = this.getString(0xca);
      return fp;
    }
    this.body = row.desc;
    if (h.cGVar.f0a !== 0) return fp;
    if (s16(row.scene) === -1) this.UI_SetComponentActivated(0xd, false);
    else { this.endScene = s16(row.scene); this.UI_SetComponentActivated(0xd, true); }
    return fp;
  }

  pdSetProfileInfo(/** @type {any} */ button) {
    const g = this.host.game;
    const rows = this.host.services.csvRows;
    const pf = this.ref(5);
    this.pdAdvanceMenu(pf, button);
    for (let k = 0; k < this.count; k += 1) { // the profile frame below keeps its cells in step
      const sw = g.getSwitchProfile(s8(g.profileIdAt(k)));
      if (sw === 1) pf.UI_SetComponentAction(0xb + k, 2, false);
      else if (sw === 2) pf.UI_SetComponentAction(0xb + k, 0, false);
    }
    const sel = s16(pf.menu.getCurSel());
    const pid = g.profileIdAt(sel);
    const sw = g.getSwitchProfile(s8(pid));
    if (sw === 1) {
      g.setSwitchProfile(s8(pid), 2);
      g.persistCollectionRead?.('profile', s8(pid));
      pf.UI_SetComponentAction(sel + 0xb, 1, false);
    }
    const sel2 = s16(pf.menu.getCurSel());
    const id = g.profileIdAt(sel2);
    const row = rows.profile(id);
    this.setTitle(id - 10 * s8(pf.charIdx) + 1, 2, row.subject);
    this.line = rows.room(s8(row.b1)).name;
    this.body = row.desc;
    if (s8(row.pic) === -1) this.UI_SetComponentActivated(0xd, false);
    else { this.picIdx = row.pic; this.UI_SetComponentActivated(0xd, true); }
    return sel2;
  }

  /** CollectDetail::PD_SetInfo(caller, button) 0x53558: fills the page of the caller's selected entry (button 0xb / 0xc: next / previous). */
  pdSetInfo(/** @type {any} */ caller, /** @type {any} */ button) {
    this.known = 0;
    this.title = /** @type {any} */ ([]);
    this.line = /** @type {any} */ (null);
    this.body = /** @type {any} */ (null);
    this.UI_SetComponentActivated(0xd, false);
    let fp = 0;
    switch (caller) {
      case 7: fp = this.pdSetKeywordInfo(button, (/** @type {any} */ b4) => this.pdSetPictureButton(b4)); break;
      case 9: fp = this.pdSetMissionInfo(button); break;
      case 8: fp = this.pdSetEndingInfo(button); break;
      case 5: fp = this.pdSetProfileInfo(button); break;
      default: break;
    }
    this.pdUpdateArrows(fp);
  }

  preRender(/** @type {any} */ g) { // 0x53390
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
  }

  /** CollectDetail::PostRender 0x5438c. */
  postRender(/** @type {any} */ g) {
    const h = this.host;
    const t = h.text;
    const w = g.width >> 1;
    const hh = g.height >> 1;
    const caller = this.caller();
    const policy = h.patchPolicy ?? getActiveRoP4PatchPolicy();
    const hideLockedDetail = (caller === 7 || caller === 8) && this.known === 0 && policy.isEnabled('ROP4-B04');
    if (!hideLockedDetail) {
      t.setColor(0x222222); t.setOutColor(0xcbc4ba);
      drawOutText3(h, w + 0x18, hh - 0x3e, this.title, 0, 0, this.title.length, 1);
    }
    if (caller !== 9 && !hideLockedDetail) {
      t.setColor(0x260b00); t.setOutColor(0x645a4e);
      if (this.line) t.drawOutText(w - 0x4c, hh - 0x1b, this.line);
    }
    t.setColor(0x222222); t.setOutColor(0x948b7f);
    const body = () => {
      if (this.body) drawOutText2(h, w - 0x4c, hh - 5, 0xdc, this.body, this.body.length);
    };
    const head = (/** @type {any} */ id, /** @type {any} */ y, /** @type {any} */ fc, /** @type {any} */ bc) => {
      this.header = this.getString(id);
      t.drawSDKString(w - 0x4c, y, 0xdc, this.header, 0, 0, this.header.n, 0, fc, bc, 1, 0, 0);
    };
    if (caller === 9) {
      if (this.descShown !== 0 && this.body) {
        head(s8(this.group) + 0xbc, hh - 0x1b, 0x260b00, 0x645a4e);
        body();
      } else {
        head(s8(this.group) + 0xbc, hh - 0x1b, 0x260b00, 0x645a4e);
        head(0xbf, hh - 5, 0x222222, 0x948b7f);
      }
    } else {
      if ((caller === 7 || caller === 8) && this.known === 0 && this.header) {
        t.drawSDKString(w - 0x4c, hh - 5, 0xdc, this.header, 0, 0, this.header.n, 0, 0x260b00, 0x645a4e, 1, 0, 0);
      }
      body();
    }
    if (this.zoom !== 0) {
      g.fillRectArgb(0, 0, g.width, g.height, (0xbe << 24) >>> 0); // UM_changeHexColorAlpha(0xbe, 0) 0x54514
      g.drawImage(this.picture, w + 0x19, hh, 0x12);
    }
    this.UI_DrawSingleComponent(g, 0xe);
  }

  /** CollectDetail::onPressedComponent 0x5350c. */
  onPressedComponent(/** @type {any} */ i) {
    const c = s16(i);
    if (c < 9 || c > 15) return;
    if (this.zoom !== 0 && c !== 0xe) return;
    this.UI_SetComponentAction(c, 1, false);
    this.pressed = c;
  }

  /** CollectDetail::onDraggedComponent 0x534f4. */
  onDraggedComponent() {
    if (s16(this.pressed) === -1) return;
    this.UI_SetComponentAction(s16(this.pressed), 0, false);
  }

  /** CollectDetail::onReleasedComponent 0x54120. */
  onReleasedComponent(/** @type {any} */ i) {
    const h = this.host;
    const c = s16(i);
    if (this.zoom !== 0) {
      if (c !== 0xe) return;
      this.UI_SetComponentAction(c, 0, false);
    } else if (c >= 9 && c <= 15) this.UI_SetComponentAction(c, 0, false);
    let r4 = 1;
    switch (c) {
      case 4: h.changeFrame(5, 4); break;
      case 5: h.changeFrame(5, 7); break;
      case 6: h.changeFrame(5, 8); break;
      case 7: h.changeFrame(5, 9); break;
      case 9: case 10: break;
      case 11: this.menu.keyLeftRight(8); this.pdSetInfo(this.caller(), 0xb); break;
      case 12: this.menu.keyLeftRight(4); this.pdSetInfo(this.caller(), 0xc); break;
      case 13: {
        const caller = this.caller();
        if (caller === 7 || caller === 5) this.pdLoadPicture(this.picIdx);
        else if (caller === 8 && h.cGVar.f0a === 0) {
          h.cGVar.f2 = this.endScene & 0xffff; // strh [0xe0],[cGVar+2]
          h.cGVar.f0f = 1; // strb 1,[cGVar+0xf]
          h.changeFrame(2, 2);
        }
        break;
      }
      case 14:
        if (this.zoom !== 0) { this.zoom = 0; this.pdFreePicture(); } else h.changeFrame(3, s8(this.retFrame));
        break;
      case 15: h.changeFrame(4, 2); break;
      default: r4 = 0; // comp 8 and the rest
    }
    if (s16(this.pressed) !== -1) this.pressed = -1;
    if (r4) h.touchInitAll();
  }
}

export function createCollectDetail(/** @type {any} */ host, /** @type {any} */ id) { return new CollectDetail(host, id); }
