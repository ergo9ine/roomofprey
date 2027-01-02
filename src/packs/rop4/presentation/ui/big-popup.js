// @ts-check
/**
 * Pack-4 `BigPopup` (the modal message box every frame embeds: TitleFrame, MenuFrame, Option,
 * NewLoad, SelSaveSlotFrame, GameStart ...), ported from `BigPopup::*` 0x4aaac-0x4b5f8 and
 * replayed against the shipped frames under Unicorn (tests/rop4-parity-ui-frames.test.js: the
 * popup-bearing scenarios).
 *
 * Object (0x62 bytes): +0 type byte (the 9th InitPop argument), +1 mode s8 (0 = two buttons,
 * 1 = one button that auto-confirms, 2 = message only, 3 = two buttons, wide), +2 / +4 centre
 * x / y, +6 / +8 text offsets, +0xa motion s8 (the sprite action), +0xb counter, +0xc message
 * SDKString, +0x10 / +0x14 button labels, +0x18 tag_Sprite_Resource (def 2137 = 0x859, images
 * 2126 = 0x84e; frame byte +0x58), +0x60 "just opened" flag, +0x61 constant 0xff.
 *
 *  - InitPop 0x4b2bc: stores the geometry, mode and type, loads the sprite resource on first use,
 *    fetches the message (text id `e`; -1 frees it) and the labels (text ids 0x1f "예" / 0x20
 *    "아니오" for modes 0 and 3, 0x21 "OK" for mode 1, none for mode 2), then SetMotion(1, 6, 0, 8
 *    for mode 0, 1, 2 / other, 3) = the sprite action that shows the right buttons;
 *  - DrawPopup 0x4ae90: the first draw plays SoundMgr::PlaySound(0x652 = 1618, 1, 0) (+0x60
 *    cleared), then SP_DrawSprite_Res(res, action = motion, frame +0x58, x, y), the message
 *    (DrawSDKString centred at (x + c, y + d), width 0xc8 or 0x104 in mode 3, colour 0x260b00 on
 *    0x8b8576, outlined) and the labels (pressed / normal colour pairs), result -1;
 *  - Touch_Proc 0x4abec: press -> SetMotion(pressed art) when a button is hit (CheckTouchPosition
 *    0x4aae4), release -> PlaySound(0x656 = 1622, 1, ...) and the button index (0 / 1) as the
 *    result, drag off the button -> SetMotion(idle art); every branch ends in Touch_InitTouchAll;
 *  - AutoClosePopup 0x4aab0 returns -1 unconditionally (it only counts [+0xb]).
 */

import { spriteResource, spDrawEff } from '../render/ui-sprite.js';

export const POPUP_DEF = 2137; // 0x859 @0x4b48c
export const POPUP_IMG = 2126; // 0x84e @0x4b490
export const POPUP_OPEN_SND = 1618; // 0x652 @0x4b1c0
export const POPUP_TAP_SND = 1622; // 0x656 @0x4ade0
export const POPUP_STR_YES = 0x1f;
export const POPUP_STR_NO = 0x20;
export const POPUP_STR_OK = 0x21;
export const POPUP_CONTAINERS = [`df${POPUP_IMG}_0`];
export const POPUP_DEFS = [POPUP_DEF];

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
const s16 = (/** @type {any} */ v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);

/** GameImpl::Touch_IsInRegion 0x97e24: inclusive on both edges. */
export function touchIsInRegion(/** @type {any} */ px, /** @type {any} */ py, /** @type {any} */ rx, /** @type {any} */ ry, /** @type {any} */ w, /** @type {any} */ h) {
  return px >= rx && px <= rx + w && py >= ry && py <= ry + h;
}

/** Pressed-button sprite motion per `${mode}:${pos}` (Touch_Proc press arm). */
const PRESS_MOTION = Object.freeze({ '0:0': 2, '0:1': 3, '3:0': 9, '3:1': 10, '1:0': 7 });
/** Release outcomes per `${mode}:${pos}:${motion}`: result plus the arm's side effect (tap sound / timer reset). */
const RELEASE_RULES = Object.freeze({
  '0:0:2': { result: 0, sound: true },
  '0:1:3': { result: 1, sound: true },
  '3:0:9': { result: 0, timer: true },
  '3:1:10': { result: 1 },
  '1:0:7': { result: 0, timer: true },
});
/** Idle sprite motion per mode (the drag-off arm); unlisted modes idle at 0. */
const IDLE_MOTION = Object.freeze({ 0: 1, 1: 6, 3: 8 });

function popupReleaseResult(/** @type {any} */ popup, /** @type {any} */ pos) {
  const rule = (/** @type {any} */ (RELEASE_RULES))[`${popup.mode}:${pos}:${popup.motion}`];
  if (!rule) return 0xff;
  if (rule.sound) popup.host.playSound(POPUP_TAP_SND, 1, 0);
  if (rule.timer) popup.timer = 0xff;
  return rule.result;
}

export class BigPopup {
  constructor(/** @type {any} */ host) {
    this.host = host;
    this.type = 0; // [0]
    this.mode = 0; // [1]
    this.x = 0; this.y = 0; this.c = 0; this.d = 0; // [2] [4] [6] [8]
    this.motion = 0; // [0xa]
    this.timer = 0xff; // [0xb]
    this.msg = null; // [0xc]
    this.label1 = null; // [0x10]
    this.label2 = null; // [0x14]
    this.res = null; // [0x18] (sprite resource once loaded)
    this.frame = { value: 0 }; // [0x58]
    this.fresh = 1; // [0x60]
    this.keep = 0; // [0x61]
  }

  /** BigPopup::InitPop(x, y, c, d, textId, mode, g, type) 0x4b2bc. */
  /** @this {any} */ initPop(/** @type {any[]} */ ...args) {
    const [x, y, c, d, textId, mode, _g, type] = args;
    const { images, strings } = this.host;
    this.x = s16(x); this.y = s16(y); this.c = s16(c); this.d = s16(d);
    this.mode = s8(mode);
    this.type = type & 0xff;
    if (!this.res) this.res = spriteResource(images.def(POPUP_DEF), POPUP_IMG); // @0x4b480
    if (s16(textId) === -1) this.msg = null; // @0x4b420
    else this.msg = strings.get(s16(textId));
    const m = this.mode;
    if (m === 2) { // @0x4b3b0: both labels freed
      this.label1 = null; this.label2 = null;
      this.keep = 0xff;
      this.setMotion(0);
    } else if (m === 0 || m === 3) {
      this.label1 = strings.get(POPUP_STR_YES);
      this.label2 = strings.get(POPUP_STR_NO);
      this.keep = 0xff;
      this.setMotion(m === 0 ? 1 : 8);
    } else { // modes 1 and the rest: label 2 freed
      this.label2 = null;
      if (m === 1) {
        this.label1 = strings.get(POPUP_STR_OK);
        this.timer = 0; // @0x4b454
        this.keep = 0xff;
        this.setMotion(6);
      } else {
        this.keep = 0xff;
        this.setMotion(0);
      }
    }
    this.fresh = 1; // @0x4b3a0
  }

  /** BigPopup::SetMotion(m) 0x4aad4. */
  /** @this {any} */ setMotion(/** @type {any} */ m) {
    this.frame.value = 0;
    this.motion = s8(m);
  }

  /** BigPopup::AutoClosePopup 0x4aab0. */
  /** @this {any} */ autoClosePopup() {
    if (this.mode === 1 && this.timer !== 0xff) this.timer += 1;
    return -1;
  }

  /** BigPopup::CheckTouchPosition(x, y) 0x4aae4: 0 / 1 = button, 0xff = none. */
  /** @this {any} */ checkTouchPosition(/** @type {any} */ px, /** @type {any} */ py) {
    const m = this.mode;
    if (m === 0 || m === 3) {
      if (touchIsInRegion(px, py, s16(this.x - 0x33), s16(this.y + 0x21), 0x30, 0x20)) return 0;
      if (touchIsInRegion(px, py, s16(this.x + 0xc), s16(this.y + 0x21), 0x30, 0x20)) return 1;
      return 0xff;
    }
    if (m === 1) {
      return touchIsInRegion(px, py, s16(this.x - 0x12), s16(this.y + 0x1e), 0x30, 0x20) ? 0 : 0xff;
    }
    return 0xff;
  }

  /** BigPopup::Touch_Proc 0x4abec -> s8 result (-1 none, 0 / 1 button released). */
  /** @this {any} */ touchProc() {
    const h = this.host;
    const c = h.cVar;
    const m = this.mode;
    let r6 = 0xff;
    if (c.press.x !== -1) { // Touch_IsPressState @0x97dd4
      const pos = this.checkTouchPosition(c.press.x, c.press.y);
      const motion = (/** @type {any} */ (PRESS_MOTION))[`${m}:${pos}`];
      if (motion !== undefined) this.setMotion(motion); // press arms @0x4ad24-0x4adb0 / @0x4ae54-0x4ae70 / @0x4ad94 by mode+pos
      h.touchInitPressed(); // @0x97d18
    }
    if (c.release.x !== -1) { // Touch_IsReleaseState
      const pos = this.checkTouchPosition(c.release.x, c.release.y);
      r6 = popupReleaseResult(this, pos);
      h.touchInitAll();
    }
    if (c.drag.x !== -1) { // Touch_IsMoveState @0x97dfc
      const idle = (/** @type {any} */ (IDLE_MOTION))[m] ?? 0;
      if (this.motion !== idle) {
        const pos = this.checkTouchPosition(c.drag.x, c.drag.y);
        if (pos === 0xff) this.setMotion(idle);
        h.touchInitAll();
      }
    }
    return s8(r6);
  }

  /** BigPopup::DrawPopup(g) 0x4ae90 -> -1. */
  /** @this {any} */ drawPopup(/** @type {any} */ g) {
    const h = this.host;
    const { images } = h;
    if (this.fresh) { this.fresh = 0; h.playSound(POPUP_OPEN_SND, 1, 0); }
    const r = this.res;
    spDrawEff(g, r.def, (/** @type {any} */ child, /** @type {any} */ idx) => images.handle(r.containers[child], idx), this.motion, 0, this.frame, this.x, this.y, -1, -1, false);
    this.frame.value = (this.frame.value + 1) & 0xff;
    const t = h.text;
    if (this.msg) {
      t.drawSDKString(this.x + this.c, this.y + this.d, this.mode === 3 ? 0x104 : 0xc8, this.msg, 0, 0, this.msg.n, 1, 0x260b00, 0x8b8576, 1, 0, 0);
    }
    const m = this.mode;
    if (m === 2) return -1;
    if (m === 0 || m === 3) {
      const pressed1 = m === 0 ? 2 : 9;
      let x1 = s16(this.x - 0x1b);
      const y1 = s16(this.y + 0x2b);
      if (this.type !== 0) {
        x1 = s16(x1 + 4); // `add r6,r6,#4` @0x4b1ec: the image AND the first label (back at @0x4b038 with the shifted r6) sit 4 px right
        g.drawImage(images.handle(this.res.containers[0], 5), x1 - 0x15, y1 + 1, 9); // @0x4b1e0
      }
      let f1 = 0x260b00; let b1 = 0x645a4e;
      if (this.motion === pressed1) { f1 = 0x222222; b1 = 0x948b7f; }
      x1 = s16(x1);
      t.drawSDKString(x1, y1, 0x30, this.label1, 0, 0, this.label1.n, 1, f1, b1, 1, 0, 0);
      const pressed2 = m === 0 ? 3 : 0xa;
      let f2 = 0x260b00; let b2 = 0x645a4e;
      if (this.motion === pressed2) { f2 = 0x222222; b2 = 0x948b7f; }
      t.drawSDKString(this.x + 0x24, this.y + 0x2b, 0x30, this.label2, 0, 0, this.label2.n, 1, f2, b2, 1, 0, 0);
      return -1;
    }
    // modes 1 and the rest: the single label
    const pressed = this.motion === 7;
    const f = pressed ? 0x645a4e : 0x260b00;
    const b = pressed ? 0x260b00 : 0x645a4e;
    t.drawSDKString(this.x + 6, this.y + 0x28, 0x30, this.label1, 0, 0, this.label1.n, 1, f, b, 1, 0, 0);
    return -1;
  }

  /** BigPopup::FreePop 0x4b238. */
  /** @this {any} */ freePop() {
    this.timer = 0xff;
    this.res = null;
    this.msg = null;
  }
}
