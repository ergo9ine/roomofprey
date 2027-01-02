// @ts-check
/**
 * Pack-4 Contact (frame 24, scene 21), from the v6 ARM32 guest.
 * Constructor 0x58290, Init 0x580cc, PostRender 0x57d2c, Touch_Proc 0x57a98.
 */
import { BaseFrame } from '../frame-controller.js';
import { BigPopup } from '../big-popup.js';
import { prepareImage } from '../../render/ui565.js';

export const CONTACT_CONTAINERS = Object.freeze(['df2129_0', 'df2130_0']); // Init LoadGbmMerGer(0x851/0x852)

/** ChangeGammaPal 0x9c5d0: gamma 6 subtracts 51 from the source palette's expanded channels. */
function pressedRuns(/** @type {any} */ child) {
  const clamp = (/** @type {any} */ n) => Math.max(0, Math.min(255, n));
  const palette = child.palette.map((/** @type {any} */ p) => {
    if (p === 0xf81f) return p;
    const r = clamp(((p & 0xf800) >> 8) - 51);
    const g = clamp(((p & 0x7e0) >> 3) - 51);
    const b = clamp(((p << 3) & 255) - 51);
    const v = ((r << 8) & 0xf800) | ((g << 3) & 0x7e0) | (b >> 3);
    return v === 0xf81f ? 0x821 : v;
  });
  const img = prepareImage({ ...child, palette });
  const runs = /** @type {any} */ ([]);
  for (let y = 0; y < img.h; y += 1) {
    for (let x = 0; x < img.w;) {
      const at = y * img.w + x;
      if (!img.opaque[at]) { x += 1; continue; }
      const color = img.words[at];
      const start = x++;
      while (x < img.w && img.opaque[y * img.w + x] && img.words[y * img.w + x] === color) x += 1;
      runs.push([start, y, x - start, ((color & 0xf800) << 8) | ((color & 0x7e0) << 5) | ((color & 31) << 3)]);
    }
  }
  return runs;
}

export class Contact extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.pressed = 0; // +0x80
    this.popupState = -1;
    this.popupType = 0; // +0x91: call-popup visibility, cleared by SelectPop
    this.popup = /** @type {any} */ (null);
    this.termsPressed = false;
    this.privacyPressed = false;
    this.linkGamma = [5, 5];
    this.linkRuns = /** @type {any} */ (null);
  }
  init() { // 0x580cc
    this.host.loadTextChunk?.(3);
    this.popup = new BigPopup(this.host);
    this.contactArt = this.host.images.handle(CONTACT_CONTAINERS[0], 0);
    this.linkArt = [0, 1].map(/** @type {any} */ i => this.host.images.handle(CONTACT_CONTAINERS[1], i));
    this.linkRuns = [0, 1].map(/** @type {any} */ i => pressedRuns(this.host.images.childData(CONTACT_CONTAINERS[1], i)));
    this.privacyPushState(false);
    this.termsPushState(false);
    for (const i of [1, 2]) this.UI_SetComponentActivated(i, true);
    if (this.host.options[10] === 1) this.UI_SetComponentAction(1, 0xd, false);
    else this.showShell();
  }
  showShell() {
    this.UI_SetComponentAction(1, 0xa, false);
    this.UI_SetComponentActivated(0xe, true); // 0x580cc/0x57888: native activates 14 only
  }
  free() { // 0x58060: cached image containers remain owned by the shared bank
    this.popup = /** @type {any} */ (null);
    this.contactArt = /** @type {any} */ (null);
    this.linkArt = /** @type {any} */ (null);
    this.linkRuns = /** @type {any} */ (null);
    this.host.freeTextChunk?.(3);
    if (this.host.cGVar.contact === this) this.host.cGVar.contact = null;
  }
  keyPressed() {} // 0x577b4
  keyReleased() {} // 0x577b8
  process() {} // 0x577b0: no polling, timers or server request
  termsTouchCheck(/** @type {any} */ x, /** @type {any} */ y) { // 0x57978: deliberately asymmetric inclusive/exclusive edges
    const cx = this.host.screen.w >> 1, cy = this.host.screen.h >> 1;
    return x >= cx - 103 && x < cx - 16 && y > cy + 57 && y <= cy + 92;
  }
  privacyTouchCheck(/** @type {any} */ x, /** @type {any} */ y) { // 0x579dc
    const cx = this.host.screen.w >> 1, cy = this.host.screen.h >> 1;
    return x > cx + 25 && x <= cx + 111 && y > cy + 57 && y <= cy + 93;
  }
  touchProc() { // 0x57a98: native release checks the retained PRESS coordinates
    const h = this.host, c = h.cVar;
    if (h.touchIsPressState()) {
      if (this.privacyTouchCheck(c.press.x, c.press.y)) this.privacyPushState(true);
      else if (this.termsTouchCheck(c.press.x, c.press.y)) this.termsPushState(true);
    }
    if (h.touchIsReleaseState()) {
      if (this.privacyTouchCheck(c.press.x, c.press.y)) this.openPrivacyURL();
      else if (this.termsTouchCheck(c.press.x, c.press.y)) this.openTermsURL();
      h.touchInitAll();
    }
    if (c.drag.x !== -1) {
      if (this.privacyPressed) { this.privacyPushState(false); h.touchInitAll(); }
      if (this.termsPressed) { this.termsPushState(false); h.touchInitAll(); }
    }
  }
  drawLink(/** @type {any} */ g, /** @type {any} */ child, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ pressed) {
    g.drawImage(this.linkArt[child], x, y, 9);
    // The shared painter caches immutable images. Raster runs reproduce the palette change
    // locally, without changing its bank or adding a new graphics hook. Native gamma is set
    // AFTER drawing, so pressed/released colours take effect on the following draw.
    if (this.linkGamma[child] === 6) {
      const color = g.color;
      for (const [rx, ry, w, rgb] of this.linkRuns[child]) {
        g.setColor(rgb); g.fillRect(x + rx, y + ry, w, 1);
      }
      g.setColor(color);
    }
    this.linkGamma[child] = pressed ? 6 : 5;
  }
  postRender(/** @type {any} */ g) { // 0x57d2c
    if (this.UI_GetComponentAction(1) !== 10) return;
    const h = this.host, t = h.text, cx = g.width >> 1, cy = g.height >> 1;
    t.setColor(0x222222); t.setOutColor(0xcbc4ba);
    t.drawOutTextAnchorH(cx, cy - 85, 'v.1.0.9', 7, 1, g.width); // original ASCII 0xe4b18
    for (const [id, y] of [[0x65, cy - 70], [0x66, cy - 5]]) {
      const str = h.strings.get(id); // SDKString encoding/bytes are retained
      t.drawSDKString(cx, y, 220, str, 0, 0, str.n, 1, 0x260b00, 0x645a4e, 0, 0, 0);
    }
    this.drawLink(g, 0, cx + 25, cy + 57, this.privacyPressed);
    this.drawLink(g, 1, cx - 104, cy + 57, this.termsPressed);
    g.drawImage(this.contactArt, cx, cy + 100, 18);
  }
  preRender(/** @type {any} */ g) { // 0x57fe4
    g.setColor(0xff000000); g.fillRect(0, 0, g.width, g.height);
    g.fillRectBlend(0, 0, 0x140, 0xf0, 3, 0xff6e685c);
  }
  termsPushState(/** @type {any} */ on) { this.termsPressed = !!on; } // 0x577c4
  privacyPushState(/** @type {any} */ on) { this.privacyPressed = !!on; } // 0x577bc
  openTermsURL() { this.termsPushState(false); return this.host.services.pages.openTerms(); } // 0x57a40
  openPrivacyURL() { this.privacyPushState(false); return this.host.services.pages.openPrivacy(); } // 0x57a6c
  /** 0x57bd4 -> MC_phnCallPlace 0xdb358, phone bytes 0xe4b08.
   * Browser adaptation: no-op (-1, the platform's unavailable-service result), never Network_Connect.
   * The v6 page has no touch control calling SetPopupState/DrawPopup; keep that native reachability.
   */
  callConnect() { return -1; }
  setPopupState(/** @type {any} */ state, /** @type {any} */ _type) { // 0x57c6c: second argument unused; does not set +0x91
    this.popupState = (state << 24) >> 24;
    if (state === 0) this.popup.initPop(this.host.screen.w >> 1, this.host.screen.h >> 1, 0, -30, 0x69, 0, -1, 0);
  }
  selectPop(/** @type {any} */ index) { // 0x57c28
    if (this.popupState !== 0) return;
    if (index === 0) { this.callConnect(); this.popupType = 0; }
    else if (index === 1 && this.popupType !== 0) this.popupType = 0;
  }
  drawPopup(/** @type {any} */ g) { // 0x57ce4: retained native routine; not called by PostRender in v6
    if (!this.popup) return;
    this.popup.drawPopup(g);
    const result = this.popup.autoClosePopup();
    if (result !== -1) this.selectPop(result);
  }
  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ action) { // 0x57830
    if (i === 1 && action === 0xd) this.showShell();
    else if (i === 1 && action === 0xe) this.host.changeFrame(3, 0);
    else if (i === 3 && action === 1) this.UI_SetComponentAction(3, 0, false);
  }
  onPressedComponent(/** @type {any} */ i) { // 0x577f4
    if (i !== 3 && i !== 0xe) return;
    this.pressed = i; this.UI_SetComponentAction(i, 1, false);
  }
  onDraggedComponent() { // 0x577dc
    if (this.pressed !== -1) this.UI_SetComponentAction(this.pressed, 0, false);
  }
  onReleasedComponent(/** @type {any} */ i) { // 0x578a8
    if (i !== 3 && i !== 0xe) return;
    if (this.host.options[10] === 1) {
      for (const c of [3, 0xe]) this.UI_SetComponentActivated(c, false);
      this.UI_SetComponentAction(1, 0xe, false);
    } else this.host.changeFrame(3, 0);
    this.UI_SetComponentAction(i, 0, false);
    this.pressed = -1;
    this.host.playSound(0x652, 1, 0);
    this.host.touchInitAll();
  }
}

export function createContact(/** @type {any} */ host, /** @type {any} */ id) {
  const frame = new Contact(host, id);
  host.cGVar.contact = frame;
  return frame;
}
