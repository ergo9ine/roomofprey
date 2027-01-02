// @ts-check
/**
 * Pack 4 in-story episode purchase presenter (P4-C24).
 * NATIVE: SetEpBuyPop 0x89224, ChangeEpBuyPopState 0x7fb24,
 * SelectEpBuyPop 0x88f7c, StartEPPurchase 0x7fa68, StartEPDownload 0x7fac8,
 * RunEpBuyEvent 0x88f1c, DrawEpBuyPop 0x8907c.
 * PORT POLICY: the local service replies to MTX and answers patch checks with
 * Patch_Result(50), already latest. The APK itself never answers offline.
 * Cash grants/persistence belong to the network result adapter, not this UI.
 */

import { BigPopup } from './big-popup.js';

const CANCEL_STATES = new Set([1, 2, 4, 5, 6, 7, 8]);

export class EpisodeBuy4 {
  constructor(/** @type {any} */ host, /** @type {any} */ session) {
    this.host = host;
    this.session = session;
    this.pending = null;
    this.popup = null;
    this.stage = null;
    this.purchased = false;
    this.loading = false;
    this.loadingSavedX = null;
  }

  /** @this {any} */ gameFrame() {
    const gf = this.host?.frame;
    if (!gf || typeof gf.UI_SetComponentSingle !== 'function') return null;
    return gf;
  }

  /** @this {any} */ setLoading(/** @type {any} */ on) {
    this.loading = on;
    const gf = this.gameFrame();
    if (!gf) return;
    if (!on) {
      try { gf.UI_SetComponentSingle(0, false); } catch { /* expected: best-effort GameFrame component call */ }
      try { gf.UI_SetComponentAction(0, 0, true); } catch { /* expected: best-effort GameFrame component call */ }
      if (this.loadingSavedX !== null) {
        try { gf.UI_SetComponentPositionX(0, this.loadingSavedX); } catch { /* expected: best-effort GameFrame component call */ }
        this.loadingSavedX = null;
      }
      return;
    }
    try {
      if (this.loadingSavedX === null) this.loadingSavedX = gf.UI_GetComponentPositionX(0, false);
      gf.UI_SetComponentAction(0, 0, true);
      gf.UI_SetComponentPositionX(0, -30); // @0x7ff1c
      gf.UI_SetComponentSingle(0, true); // @0x7ff0c
    } catch { /* expected: best-effort GameFrame component call */ }
  }

  /** @this {any} */ get active() {
    return this.pending !== null && this.session.epBuy4 === this.pending && this.session.wait === 'episodebuy';
  }

  /** @this {any} */ get state() { return this.pending?.state ?? 0; }

  /** @this {any} */ open() {
    if (this.session.wait !== 'episodebuy' || !this.session.epBuy4) return false;
    if (this.active) return true;
    this.pending = this.session.epBuy4;
    this.popup = new BigPopup(this.host);
    this.stage = null;
    this.purchased = false;
    this.changeState(1);
    return true;
  }

  /** ChangeEpBuyPopState's reachable purchase/check states and original text ids. */
  /** @this {any} */ changeState(/** @type {any} */ state) {
    if (!this.active) return false;
    const index = Math.max(0, this.pending.part - 1);
    const values = (/** @type {any} */ ({
      1: [-45, 0x111 + index, 0, 0],
      2: [-45, 0x113 + index, 0, 0],
      3: [-30, 0x116, 1, 0],
      4: [-30, 0x39, 0, 0],
      5: [-50, 0x3a, 0, 0],
      6: [-30, 0x115, 0, 0],
      7: [-40, 0x3b, 1, 0],
      8: [-60, 0x10c, 0, 1],
      9: [-50, -1, 2, 0],
    }))[state];
    if (!values) throw new RangeError(`rop4 EpisodeBuy4: unknown ChangeEpBuyPopState ${state}`);
    // After StartEPPurchase, the native state-6 error uses state 5 instead.
    if (state === 6 && this.purchased) return this.changeState(5);
    const [dy, text, mode, type] = values;
    this.setLoading(false); // prologue @0x7fb84 disables GameFrame single0 for every state
    this.pending.state = state;
    this.session.game.cam22Busy4 = state;
    // ChangeEpBuyPopState @0x7fb24 centres on the Camera viewport, not the LCD.
    const fx = this.session?.game?.cameraFx4;
    const hasView = fx && Number.isFinite(fx.viewW) && Number.isFinite(fx.viewH) && fx.viewW > 0 && fx.viewH > 0;
    const cx = hasView ? (fx.viewX + (fx.viewW >> 1)) : (this.host.screen.w >> 1);
    const cy = hasView ? (fx.viewY + (fx.viewH >> 1)) : (this.host.screen.h >> 1);
    this.popup.initPop(cx, cy, 0, dy, text, mode, -1, type);
    if (state === 9) this.setLoading(true);
    return true;
  }

  /** @this {any} */ selectPop(/** @type {any} */ choice) {
    if (!this.active) return false;
    if (choice === 1 && CANCEL_STATES.has(this.state)) return this.finish(false);
    if (choice !== 0) return false;
    switch (this.state) {
      case 1: return this.changeState(8);
      case 8:
      case 4:
        this.changeState(9);
        this.purchased = true; // native EventMgr +0x7bc means a purchase was requested
        this.stage = 'purchase';
        this.host.network.setCashItem(this.pending.part > 0 ? 41 + this.pending.part : 42);
        this.host.network.connect(2, this);
        return true;
      case 2:
      case 5:
      case 6:
        return this.startDownload();
      case 3: return this.finish(true);
      case 7: return this.finish(false);
      default: return false;
    }
  }

  /** @this {any} */ startDownload() {
    if (!this.active) return false;
    this.changeState(9);
    this.stage = 'download';
    this.host.network.requestEPDownload(this.pending.part > 0 ? this.pending.part : 1);
    this.host.network.connect(5, this);
    return true;
  }

  /** MTX_Result_CB success has already run SetSwitchBuyComp/FS_SaveCashData. */
  /** @this {any} */ nativeResultMTX(/** @type {any} */ result, /** @type {any} */ error) {
    if (!this.active || this.stage !== 'purchase') return false;
    this.stage = null;
    return error === -9 || result === 0 ? this.startDownload() : this.changeState(4);
  }

  /** Patch_Result(50) and successful patch both enter native popup state 3. */
  /** @this {any} */ patchResult(/** @type {any} */ status, /** @type {any} */ _message, /** @type {any} */ episode) {
    return this.episodePatchResult(episode, status);
  }

  /** Patch_Result(50) and successful patch both enter native popup state 3. */
  /** @this {any} */ episodePatchResult(/** @type {any} */ episode, /** @type {any} */ status) {
    if (!this.active || this.stage !== 'download' || episode !== Math.max(1, this.pending.part)) return false;
    this.stage = null;
    if (status === 0 || status === 50) return this.changeState(3);
    if (status === 51) return this.changeState(7);
    return this.changeState(6);
  }

  /** @this {any} */ networkError() {
    if (!this.active || this.stage === null) return false;
    const state = this.stage === 'purchase' ? 4 : 6;
    this.stage = null;
    return this.changeState(state);
  }

  /** @this {any} */ back() { return this.selectPop(1); }

  /** @this {any} */ finish(/** @type {any} */ success) {
    if (!this.active) return false;
    this.setLoading(false);
    const resolved = this.session.resolveEpisodeBuy4(success);
    this.pending = null;
    this.popup = null;
    this.stage = null;
    return resolved;
  }

  /** @this {any} */ touchProc() {
    if (!this.active) return;
    const choice = this.popup.touchProc();
    if (choice !== -1) this.selectPop(choice);
  }

  /** @this {any} */ draw(/** @type {any} */ g) {
    if (!this.active) return;
    this.popup.drawPopup(g);
    // DrawEpBuyPop @0x890b4 draws GameFrame single0 after the popup, before AutoClose.
    const gf = this.gameFrame();
    if (this.pending.state === 9 && this.loading && gf && typeof gf.UI_GetComponentSingle === 'function') {
      try {
        if (gf.UI_GetComponentSingle(0)) gf.UI_DrawSingleComponent(g, 0);
      } catch { /* expected: best-effort GameFrame component call */ }
    }
    this.popup.autoClosePopup();
  }
}
