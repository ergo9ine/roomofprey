// @ts-check
/** Pack-4 Community23 / scene22. Native Community 0x55030..0x57750.
 * The shared local service supplies actual records; absent native rows stay blank.
 */
import { BaseFrame } from '../frame-controller.js';
import { BigPopup } from '../big-popup.js';
import { Menu } from '../menu.js';
import { NO_RECORD } from '../../../domain/minigames/synchro.js';

const s8 = (/** @type {any} */ v) => (v & 0xff) << 24 >> 24;
const NO_MINI_TIME = 359999000; // native Network mini sentinel

// User-supplied names and the local-service notice retain SDKString encoding.
function sdkString(/** @type {any} */ value) {
  const str = String(value);
  let hex = '';
  for (let i = 0; i < str.length; i += 1) {
    const c = str.charCodeAt(i);
    hex += (c & 255).toString(16).padStart(2, '0') + (c >>> 8).toString(16).padStart(2, '0');
  }
  return { id: null, enc: 0, n: str.length, hex };
}

export class Community extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) { // 0x576f8
    super(host, id);
    this.state = 0;
    this.popupFlag = false;
    this.backScreenFlag = false;
    this.connecting = false;
    this.popupState = 0;
    this.selected = false; // native +0x78, independent of Menu.cur
    this.pressed = -1;
    this.menu = new Menu();
    this.pop = new BigPopup(host);
    this.ranks = /** @type {any} */ ({ mini: [], total: [] });
    this.submitted = /** @type {any} */ ({ mini: null, total: null });
  }
  init() { // 0x57470
    this.menu.setMenu(1, 2, 2);
    this.menu.setPage(2);
    this.menu.closeMenu();
    for (const chunk of [3, 5, 6]) this.host.loadTextChunk?.(chunk);
    for (const i of [1, 2]) this.UI_SetComponentActivated(i, true);
    for (const i of [11, 12, 13, 15, 14]) this.UI_SetComponentSingle(i, true);
    this.UI_SetComponentAction(14, 0, true);
    for (const board of ['mini', 'total']) this.rankFeed(board, this.host.localRanks?.[board] ?? []);
    if (this.host.cVar.c8 === 26) {
      this.submitted.mini = this.host.network.rankingSubmission('mini');
      this.UI_SetComponentAction(1, 11, false);
      this.UI_SetComponentAction(3, 0, false); // 0x57610: native mini entry leaves 10 inactive
      this.setCommunityState(2);
    } else if (this.host.options[10] === 1) this.UI_SetComponentAction(1, 13, false);
    else this.showShell();
  }
  showShell() { this.UI_SetComponentAction(1, 11, false); this.setCommunityState(0); }
  free() { // 0x57404
    this.host.network.cancel(this);
    this.pop.freePop();
    for (const chunk of [3, 5, 6]) this.host.freeTextChunk?.(chunk);
    if (this.host.cGVar.community === this) this.host.cGVar.community = null;
  }
  keyPressed() {} // 0x5507c
  keyReleased() {} // 0x55080
  preRender(/** @type {any} */ g) { g.setColor(0xff000000); g.fillRect(0, 0, g.width, g.height); } // 0x55030
  setCommunityState(/** @type {any} */ state) { // 0x552cc: panel motion is independent
    this.state = s8(state);
    if (state === 0) {
      for (const i of [4, 5, 10]) this.UI_SetComponentActivated(i, true);
      for (const i of [3, 6, 7, 8, 9]) this.UI_SetComponentActivated(i, false);
      this.UI_SetComponentAction(5, 9, false);
    } else if (state === 1 || state === 2) {
      this.selected = false;
      this.UI_SetComponentActivated(5, false);
      for (const i of [3, 4, 6, 7, 8, 9]) this.UI_SetComponentActivated(i, true);
      this.UI_SetComponentActivated(9, this.ownRecord(state === 1 ? 'total' : 'mini') !== -1);
      this.UI_SetComponentAction(7, state - 1, false);
      this.UI_SetComponentAction(6, state - 1, false);
    } else if (state === 3 || state === 4) this.selected = false;
  }
  setPopupState(/** @type {any} */ on) { this.popupFlag = !!on; } // 0x5508c
  getPopupState() { return this.popupFlag; } // 0x55094
  setBackScreenFlag(/** @type {any} */ on) { this.backScreenFlag = !!on; } // 0x55140
  rankFeed(/** @type {any} */ board, /** @type {any} */ rows) {
    this.ranks[board] = rows.map((/** @type {any} */ row) => ({ ...row }));
    if (this.state === (board === 'total' ? 1 : 2)) this.UI_SetComponentActivated(9, this.ownRecord(board) !== -1);
  }
  setConnectState(/** @type {any} */ state) { // callback 0xb8e5c calls SetPopupState 0x5508c
    this.connectState = state;
    this.setPopupState(state);
  }
  rankConnectFailPopup() { // 0x55250: does not open the +0x88 popup gate
    this.rankFailed = true;
    this.connecting = false;
    this.openPopup(2, 240, 1, -30);
  }
  openPopup(/** @type {any} */ state, /** @type {any} */ textId, /** @type {any} */ mode, /** @type {any} */ dy) {
    this.popupState = state;
    const { width, height } = this.host.gfx;
    this.pop.initPop(width >> 1, height >> 1, 0, dy, textId, mode, -1, 0);
    // Native text241 (0x55c7c/0x55894) is kept verbatim; only server results are local.
  }
  touchProc() { // 0x55ebc
    if (!this.popupFlag) return;
    const result = this.pop.touchProc();
    if (result !== -1) this.selectPop(result);
  }
  process() { // 0x573bc
    if (this.popupFlag && this.connecting) this.host.network.checkConnTime();
  }
  resume() { // 0x554dc
    this.setPopupState(false);
    if (this.state === 3 || this.state === 4) this.setCommunityState(0);
  }
  totalRecord() { // SelectPop 0x55a10..0x55b1c / CompareSlot 0x5509c
    const h = this.host;
    h.fs?.loadCommonDGameData?.();
    let best = /** @type {any} */ (null);
    for (let slot = 0; slot < 3; slot += 1) {
      if (!h.fs?.isExistDGData?.(slot)) continue;
      h.fs.loadSlotData(slot);
      const k = h.fs.loadSlotKData(slot);
      if (k.length < 9) continue;
      let ms = 0n;
      for (let i = 7; i >= 0; i -= 1) ms = (ms << 8n) | BigInt(k[i]);
      const record = { playTimeMs: Number(BigInt.asIntN(64, ms)), allClear: s8(k[8]) };
      if (!Number.isSafeInteger(record.playTimeMs) || record.playTimeMs < 0 || record.allClear < 0) continue;
      if (!best || record.allClear > best.allClear
        || (record.allClear === best.allClear && record.playTimeMs < best.playTimeMs)) best = record;
    }
    if (!best) return null; // do not record native initialization sentinels as scores
    // 0x55e70..0x55e7c reads gd+0x192a, the Common record's completion byte.
    return { ...best, completion: s8(h.services.commonRecord()[0]) };
  }
  requestBoard() { // SelectPop 0x55cdc..0x55da0
    const h = this.host;
    const board = this.state === 1 ? 'total' : 'mini';
    h.network.clearRankingSubmission(board);
    let record = /** @type {any} */ (null);
    if (board === 'total') {
      record = this.totalRecord();
      if (record) h.network.setMyData(record.playTimeMs, record.completion, record.allClear);
    } else {
      const mini = h.pages?.readMiniGameRecord?.();
      if (mini?.played) {
        record = { round: mini.lastRound };
        if (mini.lastTimeMs !== null) record.timeMs = mini.lastTimeMs;
        h.network.setMiniData(record.round, record.timeMs ?? NO_RECORD, mini);
      }
    }
    this.submitted[board] = record;
    this.UI_SetComponentActivated(9, this.ownRecord(board) !== -1);
    this.openPopup(1, -1, 2, -40);
    this.setPopupState(true);
    this.connecting = true;
    this.connectAt = h.now();
    this.pendingReply = h.network.connect(board === 'total' ? 0 : 1, this);
  }
  selectPop(/** @type {any} */ button) { // 0x559c8
    if (this.connecting) return;
    if (this.popupState === 0) {
      if (button === 0) this.openPopup(1, 241, 0, -40);
    } else if (this.popupState === 1) {
      if (button !== 0) this.setPopupState(false);
      else { this.setCommunityState(this.menu.getCurSel() + 1); this.requestBoard(); }
    } else if (this.popupState === 2 && button === 0) {
      this.setPopupState(false);
      this.setCommunityState(0);
      this.pop.freePop();
    } else if (this.popupState === 3) {
      if (button === 0) this.openPopup(this.menu.getCurSel() ? 1 : 0,
        this.menu.getCurSel() ? 241 : 98, this.menu.getCurSel() ? 0 : 1,
        this.menu.getCurSel() ? -40 : -30);
      else { this.setPopupState(false); this.setCommunityState(0); this.pop.freePop(); }
    }
  }
  closePage() {
    if (this.host.options[10] === 1) {
      for (const i of [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15]) this.UI_SetComponentActivated(i, false);
      this.UI_SetComponentAction(1, 14, false);
    } else this.host.changeFrame(3, 0); // 0x55644
  }
  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ action) { // 0x5546c
    if (i === 1 && action === 13) this.showShell();
    else if (i === 1 && action === 14) this.host.changeFrame(3, 0);
    else if (i === 3 && action === 1) this.UI_SetComponentAction(3, 0, false);
  }
  onPressedComponent(/** @type {any} */ i, /** @type {any} */ j = 0) { // 0x55168
    if (this.popupFlag) return;
    if (i === 3 || i === 10) this.UI_SetComponentAction(i, 1, false);
    else if (i === 5 && j <= 1) this.UI_SetComponentAction(5,
      j + (j === this.menu.getCurSel() && this.selected ? 12 : 10), false);
    this.pressed = i;
  }
  onDraggedComponent() { // 0x55148
    if (this.pressed === 3 || this.pressed === 10) this.UI_SetComponentAction(this.pressed, 0, false);
  }
  onReleasedComponent(/** @type {any} */ i, /** @type {any} */ j = 0) { // 0x554f8
    if (this.popupFlag) return;
    let sound = 0x652;
    if (i === 5) {
      if (j > 1) { this.pressed = -1; this.host.touchInitAll(); return; }
      const cur = this.menu.getCurSel();
      if (j === cur && this.selected) {
        this.UI_SetComponentAction(5, cur + 10, false);
        this.setPopupState(true);
        this.connecting = false;
        this.openPopup(cur === 0 ? 0 : 1, cur === 0 ? 98 : 241, cur === 0 ? 1 : 0, cur === 0 ? -30 : -40);
      } else if (j <= 1) {
        this.menu.setCurSel(j);
        this.UI_SetComponentAction(5, j + 10, false);
        if (this.state === 0) this.selected = true;
      }
    } else if (i === 3) {
      this.UI_SetComponentAction(3, 0, false);
      if (this.host.cVar.c8 === 26) { this.host.changeFrame(3, 26); this.host.cVar.c8 = -1; }
      else if (this.state !== 0) this.setCommunityState(0);
      else this.host.changeFrame(3, 0);
      sound = 0x656;
    } else if (i === 10) { this.UI_SetComponentAction(10, 0, false); this.closePage(); }
    else { this.pressed = -1; return; }
    this.pressed = -1;
    this.host.playSound(sound, 1, 0);
    this.host.touchInitAll();
  }
  drawString(/** @type {any[]} */ ...args) {
    const [id, x, y, w, mode = 1, fg = 0x222222, bg = 0xcbc4ba] = args;
    const str = this.host.strings.get(id);
    this.host.text.drawSDKString(x, y, w, str, 0, 0, str.n, mode, fg, bg, 1, 0, 0);
  }
  drawValue(/** @type {any} */ value, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ mode = 1, /** @type {any} */ fg = 0x260b00, /** @type {any} */ bg = 0x645a4e) {
    const valueText = String(value);
    if (/^[\x20-\x7e]*$/.test(valueText)) {
      this.host.text.setColor(fg);
      this.host.text.setOutColor(bg);
      this.host.text.drawOutTextAnchorH(x, y, valueText, valueText.length, mode, this.host.gfx.width);
      return;
    }
    const str = sdkString(value);
    this.host.text.drawSDKString(x, y, this.host.gfx.width, str, 0, 0, str.n, mode, fg, bg, 1, 0, 0);
  }
  getRankTime(/** @type {any} */ ms) { // 0x558d0, UM_ITOA 0xd292c; no hundredths
    const sec = Math.trunc(ms / 1000);
    return [Math.trunc(sec / 3600), Math.trunc(sec / 60) % 60, sec % 60]
      .map(/** @type {any} */ v => String(Math.max(0, v)).padStart(2, '0')).join(':');
  }
  ownRecord(/** @type {any} */ board) {
    const own = this.submitted[board];
    if (!own) return -1;
    const fields = board === 'mini' ? ['round', 'timeMs'] : ['playTimeMs', 'completion', 'allClear'];
    return this.ranks[board].findIndex((/** @type {any} */ row) => fields.every((/** @type {any} */ field) => row[field] === own[field]));
  }
  drawMiniGameRank(/** @type {any} */ g) { // 0x55f3c: top3 and own index0; no native scrolling
    const cx = g.width >> 1; const cy = g.height >> 1;
    const drawRecord = (/** @type {any} */ row, /** @type {any} */ stageX, /** @type {any} */ y, /** @type {any} */ timeY, /** @type {any} */ mark) => {
      if (row.round > 14) this.UI_DrawSingleComponent(g, mark);
      else this.drawValue(`${row.round} Stage`, stageX, y);
      if (row.timeMs == null || row.timeMs === NO_MINI_TIME) this.drawString(99, cx + 68, timeY, 160, 1, 0x260b00, 0x645a4e);
      else this.drawValue(this.getRankTime(row.timeMs), cx + 68, timeY);
    };
    this.ranks.mini.slice(0, 3).forEach((/** @type {any} */ row, /** @type {any} */ i) => {
      const y = cy - 27 + i * 20;
      this.drawString(93 + i, cx - 71, y, 160);
      if (row.name) this.drawValue(row.name, cx - 28, y);
      drawRecord(row, cx + 18, y, cy - 27 + i * 19, 11 + i);
    });
    const index = this.ownRecord('mini');
    if (index !== -1) {
      this.drawValue(index + 1, cx - 65, cy + 65, 2, 0x222222, 0xcbc4ba);
      this.drawString(96, cx - 55, cy + 64, 160);
      const row = this.ranks.mini[index];
      if (row.round === 15) this.UI_DrawSingleComponent(g, 15); // own gate ==15
      else this.drawValue(`${row.round} Stage`, cx + 5, cy + 64);
      if (row.timeMs == null || row.timeMs === NO_MINI_TIME) this.drawString(99, cx + 68, cy + 64, 160, 1, 0x260b00, 0x645a4e);
      else this.drawValue(this.getRankTime(row.timeMs), cx + 68, cy + 64);
    }
  }
  drawTotalRank(/** @type {any} */ g) { // 0x567a4; Network_setMyData 0xb4a70 gates valid time
    const cx = g.width >> 1; const cy = g.height >> 1;
    const drawRecord = (/** @type {any} */ row, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ own = false) => {
      if (Number.isFinite(row.completion)) this.drawValue(`${row.completion}%`, x, y);
      if (row.allClear === 1 && Number.isFinite(row.playTimeMs)) this.drawValue(this.getRankTime(row.playTimeMs), cx + 68, y);
      else this.drawString(97, cx + (own ? 66 : 68), y, 160, 1, 0x260b00, 0x645a4e);
    };
    this.ranks.total.slice(0, 3).forEach((/** @type {any} */ row, /** @type {any} */ i) => {
      const y = cy - 27 + i * 20;
      this.drawString(93 + i, cx - 71, y, 160);
      if (row.name) this.drawValue(row.name, cx - 28, y);
      drawRecord(row, cx + 16, y);
    });
    const index = this.ownRecord('total');
    if (index !== -1) {
      this.drawValue(index + 1, cx - 55, cy + 64, 2, 0x222222, 0xcbc4ba);
      this.drawString(96, cx - 50, cy + 63, 160, 0);
      drawRecord(this.ranks.total[index], cx + 10, cy + 64, true);
    }
  }
  postRender(/** @type {any} */ g) { // 0x5718c: no body text over the slide animation
    if (this.UI_GetComponentAction(1) !== 11) return;
    if (this.state === 1) this.drawTotalRank(g);
    else if (this.state === 2) this.drawMiniGameRank(g);
    else if (this.state === 0) this.drawString(this.selected ? 89 + this.menu.getCurSel() : 88,
      (g.width >> 1) - 105, (g.height >> 1) + (this.selected ? 58 : 54), 225, 0, 0xcbc4ba, 0x222222);
    if (this.popupFlag) {
      g.fillRectArgb(0, 0, g.width, g.height, 0x96000000);
      this.pop.drawPopup(g);
      const result = this.pop.autoClosePopup();
      if (result !== -1) this.selectPop(result);
      if (this.connecting) this.UI_DrawSingleComponent(g, 14);
    }
  }
}

export function createCommunity(/** @type {any} */ host, /** @type {any} */ id) {
  const frame = new Community(host, id);
  host.cGVar.community = frame; // CreateFrame 0x9841c: cGVar+0x104
  return frame;
}
