// @ts-check
/** Pack-4 standalone MiniGamePage (frame 26, scene 23).
 * Init 0xb3e4c, PostRender 0xb34f0, Process 0xb3d4c, Touch_Proc 0xb33e0.
 * GameStart owns the gift's mission-11 side effect.
 */
import { BaseFrame } from '../frame-controller.js';
import { BigPopup } from '../big-popup.js';
import { initialize as synchroInitialize, NO_RECORD } from '../../../domain/minigames/synchro.js';

const CONTROLS = [3, 4, 5, 7, 8, 9];
const emptyRecord = () => ({ played: false, lastRound: 1, bestRound: 1, lastTimeMs: null, bestTimeMs: null });
const nativeTime = (/** @type {any} */ time) => time === null ? NO_RECORD : time;
const signedRound = (/** @type {any} */ round) => (round << 24) >> 24;

export class MiniGamePage extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) { // 0xb40c8
    super(host, id);
    this.state = 0;
    this.popupFlag = false;
    this.connectFlag = false;
    this.looming = false;
    this.popupStateValue = 0;
    this.pressed = 0;
    this.session = /** @type {any} */ (null);
    this.popup = new BigPopup(host);
    this.destroyed = false;
    this.startRequested = false;
    this.record = this.readRecord();
    this.previousRound = this.record.lastRound;
    this.previousTime = nativeTime(this.record.lastTimeMs);
    this.network = host.network;
  }
  readRecord() { return this.host.pages?.readMiniGameRecord() ?? emptyRecord(); }
  init() { // 0xb3e4c
    for (const chunk of [3, 5]) this.host.loadTextChunk?.(chunk);
    for (const i of [1, 2]) this.UI_SetComponentActivated(i, true);
    this.UI_SetComponentSingle(6, true);
    if (this.host.options[10] === 1) this.UI_SetComponentAction(1, 0xd, false);
    else this.showShell();
    this.sessionReady = this.prepareSession(); // family 5, inGame=0 0xb3e80..88
  }
  async prepareSession() {
    if (!this.host.pages?.launchMiniGame) return null;
    try {
      const session = await this.host.pages.launchMiniGame({
        onState: (/** @type {any} */ state) => { if (!this.destroyed) this.setMiniGameState(state); },
        onRecord: (/** @type {any} */ record) => { if (!this.destroyed) this.record = record; },
        sound: (/** @type {any[]} */ ...args) => this.host.playSound(...args),
      });
      // Dynamic assets can finish after back/close; release that late session.
      if (this.destroyed) { session.free(); session.close(); return null; }
      session.attach(this);
      this.session = session;
      if (this.startRequested) synchroInitialize(session.mg); // 0xb31a0
      return session;
    } catch (error) {
      this.launchError = error;
      this.setMiniGameState(0);
      return null;
    }
  }
  showShell(/** @type {any} */ backAction = 0) {
    this.UI_SetComponentAction(1, 0xc, false);
    this.UI_SetComponentAction(3, backAction, false);
    for (const i of CONTROLS) this.UI_SetComponentActivated(i, true);
  }
  free() {
    this.destroyed = true;
    this.network.cancel(this);
    this.session?.free();
    this.session?.close();
    this.session = /** @type {any} */ (null);
    this.popup.freePop();
    for (const chunk of [3, 5]) this.host.freeTextChunk?.(chunk);
    this.host.cVar.c8 = -1;
    if (this.host.cGVar.minigamePage === this) this.host.cGVar.minigamePage = null;
  }
  callFrameFree() { for (const chunk of [3, 5]) this.host.freeTextChunk?.(chunk); } // 0xb34a0
  returnFrameLoad() { for (const chunk of [3, 5]) this.host.loadTextChunk?.(chunk); } // 0xb3488
  pause() { if (this.connectFlag && this.network.pending) this.network.error(this, 1); } // 0xb34b8 -> Network_Pause
  keyPressed() {} // 0xb2c78
  keyReleased() {} // 0xb2c7c
  touchProc() { // 0xb33e0
    if (this.popupFlag) {
      const result = this.popup.touchProc();
      if (result !== -1) this.selectPop(result);
      this.host.touchInitAll();
    } else if (this.state === 2) this.session?.touchProc();
  }
  process() { // 0xb3d4c
    if (this.state === 2) this.session?.process();
    if (this.connectFlag) this.network.checkConnTime();
  }
  preRender(/** @type {any} */ g) { g.setColor(0xff000000); g.fillRect(0, 0, g.width, g.height); } // 0xb2c2c
  setMiniGameState(/** @type {any} */ state) { this.state = state & 0xff; if (this.state === 0) this.startRequested = false; } // 0xb2c84
  setConnectFlag(/** @type {any} */ on) { this.connectFlag = !!on; } // 0xb2c8c
  getConnectFlag() { return this.connectFlag; } // 0xb2c94
  setPopupFlag(/** @type {any} */ on) { this.popupFlag = !!on; } // 0xb2c9c
  getPopupFlag() { return this.popupFlag; } // 0xb2ca4
  setIsLomming(/** @type {any} */ on) { this.looming = !!on; } // 0xb2cac (native spelling)
  getIsLomming() { return this.looming; } // 0xb2cb4
  popupState(/** @type {any} */ state) { // 0xb2f34
    this.popupStateValue = state;
    if (state !== 0 && state !== 1) return;
    const { w, h } = this.host.screen;
    this.popup.initPop(w >> 1, h >> 1, 0, -30, state === 0 ? 0xf1 : 0xf0, state, -1, 0);
    if (state === 1) this.setConnectFlag(false);
    this.setPopupFlag(true);
  }
  selectPop(/** @type {any} */ button) { // 0xb3280
    if (this.popupStateValue === 0) {
      if (button !== 0) { this.popup.freePop(); this.setPopupFlag(false); return; }
      if (this.connectFlag) return;
      const record = this.readRecord();
      // Native passes a signed byte stage and low signed 32 bits of the time.
      this.network.setMiniData(signedRound(record.lastRound), nativeTime(record.lastTimeMs) | 0, record);
      this.rankRequest = this.network.connect(1, this);
      this.UI_SetComponentSingle(10, true);
      this.UI_SetComponentAction(10, 0, true);
      this.host.cVar.c8 = 26;
      this.setConnectFlag(true);
      const { w, h } = this.host.screen;
      this.popup.initPop(w >> 1, h >> 1, 0, -30, -1, 2, -1, 0);
    } else if (this.popupStateValue === 1) {
      this.host.cVar.c8 = -1;
      if (button === 0) this.setPopupFlag(false);
    }
  }
  getTimeBuf(/** @type {any} */ time) { // 0xb2e08: signed64 /1000, signed16 hours, minimum two digits
    let remainder = BigInt(time);
    const hours = BigInt.asIntN(16, remainder / 3600000n);
    // Native MUL is signed32; the subsequent remainder divisions are unsigned64.
    remainder = BigInt.asIntN(64, remainder - BigInt.asIntN(32, hours * 3600000n));
    const minutes = BigInt.asIntN(16, BigInt.asUintN(64, remainder) / 60000n);
    remainder = BigInt.asIntN(64, remainder - BigInt.asIntN(32, minutes * 60000n));
    const seconds = BigInt.asIntN(16, BigInt.asUintN(64, remainder) / 1000n);
    // UM_ITOA 0xd292c pads nonpositive values with zeros, without a minus sign.
    return [hours, minutes, seconds].map(/** @type {any} */ v => String(v > 0n ? v : 0n).padStart(2, '0')).join(':');
  }
  drawRecords(/** @type {any} */ g) { // menu arm of PostRender 0xb35ac
    const t = this.host.text;
    const cx = g.width >> 1; const cy = g.height >> 1;
    const sdk = (/** @type {any} */ id, /** @type {any} */ x, /** @type {any} */ y) => {
      const str = this.host.strings.get(id);
      t.drawSDKString(x, y, 160, str, 0, 0, str.n, 1, 0x260b00, 0x645a4e, 1, 0, 0);
    };
    sdk(0x51, cx - 70, cy - 50);
    sdk(0x52, cx - 70, cy - 35);
    const record = this.readRecord();
    if (signedRound(this.previousRound) < signedRound(record.lastRound) ||
        (signedRound(this.previousRound) === signedRound(record.lastRound) && this.previousTime > nativeTime(record.lastTimeMs))) {
      this.UI_DrawSingleComponent(g, 6);
    }
    if (!record.played) {
      sdk(0x53, cx + 1, cy - 50);
      sdk(0x53, cx + 1, cy - 35);
      return;
    }
    t.setColor(0x260b00); t.setOutColor(0x645a4e);
    const draw = (/** @type {any} */ value, /** @type {any} */ x, /** @type {any} */ y) => t.drawOutTextAnchorH(x, y, value, value.length, 1, g.width);
    draw(`${signedRound(record.lastRound)} STAGE`, cx + 1, cy - 50);
    draw(`${signedRound(record.bestRound)} STAGE`, cx + 1, cy - 35);
    for (const [round, time, y] of [
      [record.lastRound, record.lastTimeMs, cy - 50], [record.bestRound, record.bestTimeMs, cy - 35],
    ]) {
      if (signedRound(round) <= 14) sdk(0x54, cx + 66, y);
      else draw(this.getTimeBuf(nativeTime(time)), cx + 66, y);
    }
  }
  drawPopup(/** @type {any} */ g) { // 0xb3440
    this.popup.drawPopup(g);
    const result = this.popup.autoClosePopup();
    if (result !== -1) this.selectPop(result);
  }
  postRender(/** @type {any} */ g) { // 0xb34f0: panel gate, menu/game, dim/popup/loading in order
    if (this.UI_GetComponentAction(1) === 0xc) {
      if (this.state === 0) this.drawRecords(g);
      else {
        g.setColor(0xff000000); g.fillRect(0, 0, g.width, g.height);
        this.session?.render(g);
      }
    }
    if (this.popupFlag) {
      g.fillRectArgb(0, 0, g.width, g.height, 0x96000000);
      this.drawPopup(g);
      if (this.connectFlag && this.UI_GetComponentSingle(10)) this.UI_DrawSingleComponent(g, 10);
    }
  }
  returnFromShell() {
    if (this.pressed === 9) this.host.changeFrame(1, 0); // close/home 0xb3118
    else this.host.changeFrame(3, 10); // back 0xb321c
  }
  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ action) { // 0xb2d0c
    if (i === 1 && action === 0xd) this.showShell(1);
    else if (i === 1 && action === 0xe) this.returnFromShell();
    else if (i === 3 && action === 1) this.UI_SetComponentAction(3, 0, false);
  }
  onPressedComponent(/** @type {any} */ i) { // 0xb2ccc
    if (this.popupFlag || (this.state !== 0 && !(this.state === 2 && !this.session && (i === 3 || i === 9)))) return;
    this.pressed = i; this.UI_SetComponentAction(i, 1, false);
  }
  onDraggedComponent() { // 0xb2cbc
    if (this.pressed !== -1) this.UI_SetComponentAction(this.pressed, 0, false);
  }
  onReleasedComponent(/** @type {any} */ i) { // 0xb3048
    // The asynchronous browser loader must leave back/home usable until attached.
    if (this.popupFlag || (this.state !== 0 && !(this.state === 2 && !this.session && (i === 3 || i === 9)))) return;
    if (i === 7) {
      const record = this.readRecord();
      this.previousRound = record.lastRound;
      this.previousTime = nativeTime(record.lastTimeMs);
      this.startRequested = true;
      this.setMiniGameState(2);
      this.UI_SetComponentAction(7, 0, false);
      if (this.session) synchroInitialize(this.session.mg); // 0xb31a0, only body reset
    } else if (i === 8) {
      this.popupState(0);
      this.UI_SetComponentAction(8, 0, false);
    } else if (i === 3 || i === 9) {
      this.startRequested = false;
      this.pressed = i; // [0x80] chooses the completed slide's route 0xb2d3c
      for (const c of CONTROLS) this.UI_SetComponentActivated(c, false);
      if (this.host.options[10] === 1) this.UI_SetComponentAction(1, 0xe, false);
      else this.returnFromShell();
      if (i === 3) this.UI_SetComponentAction(3, 0, false);
    } else return;
    this.host.touchInitAll();
  }
}

export function createMiniGamePage(/** @type {any} */ host, /** @type {any} */ id) {
  const frame = new MiniGamePage(host, id);
  host.cGVar.minigamePage = frame; // CreateFrame 0x983b0: cGVar+0xfc
  return frame;
}
