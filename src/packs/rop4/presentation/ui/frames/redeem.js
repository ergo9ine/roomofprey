// @ts-check
/** Pack-4 Redeem (frame29 / scene26), from the original ARM guest.
 * Init 0xc7d74, PostRender 0xc7950, Touch_Proc 0xc7708, Process 0xc7c6c.
 * The browser's deferred local -37 reply takes the native invalid-code arm;
 * this page never awards a coupon reward.
 */
import { BaseFrame } from '../frame-controller.js';
import { BigPopup } from '../big-popup.js';

export const REDEEM_CONTAINERS = Object.freeze(['df2167_0']); // Init 0xc7f74

// PadKeyProc 0xc67e4: input bit, key number, pressed image index.
const PAD_KEYS = new Map([
  [0x80, [0, 10]], [0x100, [1, 0]], [0x200, [2, 1]],
  [0x400, [3, 2]], [0x800, [4, 3]], [0x1000, [5, 4]],
  [0x2000, [6, 5]], [0x4000, [7, 6]], [0x8000, [8, 7]],
  [0x10000, [9, 8]], [0x20000, [11, 9]], [0x40000, [12, 11]],
]);
const KEY_X = [-69, -19, 30]; // signed bytes 0xe7c88
const KEY_Y = [-21, 8, 38, 67];
const ACTIVE = [1, 2, 9, 4, 5, 6, 10, 8, 7, 12];
// TouchKey mask by key number 1..12 (index 0 unused): key<=9 -> 1<<(key+7), 10 -> 0x20000, 11 -> 0x80, 12 -> 0x40000.
const REDEEM_KEY_MASKS = Object.freeze([0, 0x100, 0x200, 0x400, 0x800, 0x1000, 0x2000, 0x4000, 0x8000, 0x10000, 0x20000, 0x80, 0x40000]);

/**
 * [P4-G06] Normalize a physical keyboard event into a Redeem keypad action:
 * a literal uppercase char (`0-9`/`A-Z`), `'backspace'` or `'enter'`, or
 * null when the key is not a keypad key. `code` covers shifted digits and
 * the numeric keypad (`Digit5` / `Numpad5` / `NumpadEnter`).
 *
 * @param {string} key `KeyboardEvent.key` @param {string|null} [code]
 * @returns {string|null}
 */
export function redeemPhysicalChar(key, /** @type {any} */ code = null) {
  if (key === 'Backspace') return 'backspace';
  if (key === 'Enter' || code === 'Enter' || code === 'NumpadEnter') return 'enter';
  if (typeof key === 'string' && key.length === 1 && /^[0-9A-Z]$/i.test(key)) return key.toUpperCase();
  if (typeof code === 'string') {
    const digit = /^(?:Digit|Numpad)([0-9])$/.exec(code);
    if (digit) return digit[1];
  }
  return null;
}

export class Redeem extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) { // 0xc8028
    super(host, id);
    this.popupState = -1;
    this.popupItem = -1;
    this.inputMode = 0; // +0xa5: catalogue / keypad / popup screen
    this.pressed = -1; // +0x7a, only the input slot records a pressed component
    this.chars = new Uint8Array(12); // +0x88, exactly12 code bytes
    this.widths = new Uint8Array(12); // +0x94, original digit-width bookkeeping
    this.index = 0; // +0xa0: current character, rather than string length
    this.tapCount = 0; // +0xa1
    this.cursorOffset = 0; // +0xa2
    this.lastKey = -1; // +0xa4
    this.keyFlash = -1; // +0x84: five pressed draws, sixth draw unlocks
    this.keyArt = -1; // +0x86
    this.pendingKey = -1; // +0x87
    this.connecting = false; // +0xac
    this.connectAt = /** @type {any} */ (null);
    this.pop = new BigPopup(host);
  }

  get code() {
    const end = this.chars.indexOf(0);
    return String.fromCharCode(...this.chars.subarray(0, end < 0 ? 12 : end));
  }

  init() { // 0xc7d74: panel action16 even when slides are enabled
    this.host.loadTextChunk?.(8);
    for (const i of ACTIVE) this.UI_SetComponentActivated(i, true);
    this.UI_SetComponentAction(1, 16, false);
    this.UI_SetComponentAction(7, 6, false);
    this.UI_SetComponentSingle(11, true);
    this.UI_SetComponentAction(11, 0, true);
    this.UI_SetComponentPositionX(11, this.UI_GetComponentPositionX(11, false) - 10);
    this.UI_SetComponentPositionY(11, this.UI_GetComponentPositionY(11, false) + 10);
    this.UI_SetComponentAction(12, 1, false);
    this.UI_SetComponentSingle(3, true);
  }

  free() { // 0xc7d10; cached immutable strings/images belong to the shared host
    this.pop.freePop();
    this.host.freeTextChunk?.(8);
    if (this.host.cGVar.redeem === this) this.host.cGVar.redeem = null;
  }

  preRender(/** @type {any} */ g) { // 0xc63a0
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
  }

  padKeyInputChar(/** @type {any} */ key) { // 0xc63f4: no timed commit or key-repeat path
    const at = this.index;
    if (key === 11) {
      if (at > 0) {
        this.index -= 1;
        this.chars[at] = 0;
        this.widths[at] = 0;
        this.tapCount = 0;
      }
    } else if (key === 12) {
      if (at <= 10 && this.chars[at] !== 0) {
        this.index += 1;
        this.tapCount = 0;
      }
    } else if (key === 0 || key === 1) {
      this.chars[at] = 0x30 + key;
      this.widths[at] = key === 0 ? 4 : 3;
      this.tapCount = (this.tapCount + 1) & 0xff;
    } else if (key >= 2 && key <= 9) {
      if (this.lastKey !== key) {
        if (this.lastKey !== -1) this.tapCount = 0;
        this.lastKey = key;
        this.chars[at] = key * 3 + (key > 7 ? 0x3c : 0x3b);
        this.tapCount = (this.tapCount + 1) & 0xff;
      } else if ((this.tapCount << 24 >> 24) > (key === 7 || key === 9 ? 3 : 2)) {
        this.chars[at] = 0x30 + key;
        this.widths[at] = 4;
        this.tapCount = 0;
      } else {
        this.chars[at] = key * 3 + this.tapCount + (key > 7 ? 0x3c : 0x3b);
        this.tapCount = (this.tapCount + 1) & 0xff;
      }
      // Alphabet arms deliberately leave the previous width byte untouched.
    }
    this.pendingKey = -1;
    this.cursorOffset = this.widths.subarray(0, this.index).reduce((/** @type {any} */ a, /** @type {any} */ b) => a + b, 0);
  }

  /** [P4-G06] Type one literal character into the keypad at the cursor slot and advance (physical keyboards type text, they do not multi-tap). */
  typePhysicalChar(/** @type {any} */ ch) {
    const at = this.index;
    if (at < 0 || at > 11) return false;
    this.chars[at] = ch.charCodeAt(0);
    this.widths[at] = ch === '1' ? 3 : 4;
    this.lastKey = -1;
    this.tapCount = 0;
    this.pendingKey = -1;
    if (at < 11) this.index = at + 1;
    this.cursorOffset = this.widths.subarray(0, this.index).reduce((/** @type {any} */ a, /** @type {any} */ b) => a + b, 0);
    return true;
  }

  /** [P4-G06] Physical Backspace: delete the char before the cursor (literal-entry semantics; the pad's key 11 only retreats the cursor). */
  physicalBackspace() {
    if (this.index > 0) {
      this.index -= 1;
      this.chars[this.index] = 0;
      this.widths[this.index] = 0;
    }
    this.tapCount = 0;
    this.lastKey = -1;
    this.pendingKey = -1;
    this.cursorOffset = this.widths.subarray(0, this.index).reduce((/** @type {any} */ a, /** @type {any} */ b) => a + b, 0);
    return true;
  }

  /** [P4-G06] Physical Enter: at a full last slot it submits like pad key 12 in `process()`; otherwise it commits/advances like key 12. */
  physicalEnter() {
    if (this.index === 11 && this.chars[11] !== 0) {
      this.inputMode = 2;
      this.pendingKey = -1;
      this.cursorOffset = 0;
      this.setPopupState(0, -1);
      return true;
    }
    this.padKeyInputChar(12);
    return true;
  }

  /**
   * [P4-G06] Feed one physical keyboard key into the keypad input state.
   * Consumed (returns true) only in keypad mode (`inputMode === 1`) for
   * `0-9` / `A-Z` / `a-z` / `Backspace` / `Enter`; every other key — and
   * every key outside keypad mode — is left to the normal controls.
   * @param {string} key @param {string|null} [code] @returns {boolean}
   */
  physicalKey(key, /** @type {any} */ code = null) {
    if (this.inputMode !== 1) return false;
    const act = redeemPhysicalChar(key, code);
    if (act === null) return false;
    if (act === 'backspace') return this.physicalBackspace();
    if (act === 'enter') return this.physicalEnter();
    return this.typePhysicalChar(act);
  }

  padKeyProc(/** @type {any} */ bit) { // 0xc67e4: rendering releases the lock
    if (this.keyFlash !== -1) return;
    const key = PAD_KEYS.get(bit);
    if (key) [this.pendingKey, this.keyArt] = key;
    this.keyFlash = 0;
    if (this.pendingKey <= 9) this.host.playSound(0x680, 1, 0);
    else if (this.pendingKey === 11) this.host.playSound(0x68b, 1, 0);
    else if (this.pendingKey === 12) this.host.playSound(0x68a, 1, 0);
  }

  process() { // 0xc7c6c
    if (this.inputMode === 2 && this.connecting) this.host.network.checkConnTime();
    if (this.inputMode !== 1 || this.pendingKey === -1) return;
    if (this.index === 11 && this.chars[11] !== 0 && this.pendingKey === 12) {
      this.inputMode = 2;
      this.pendingKey = -1;
      this.cursorOffset = 0;
      this.setPopupState(0, -1);
    } else this.padKeyInputChar(this.pendingKey);
  }

  touchProc() { // 0xc7708: release gate, using the latched PRESS coordinates
    const h = this.host;
    const c = h.cVar;
    if (this.inputMode === 1 && c.release.x >= 0) {
      if (this.keyFlash !== -1) return;
      this.touchKeyPress(h.gfx.width >> 1, h.gfx.height >> 1, c.press.x, c.press.y);
      h.touchInitAll();
      return;
    }
    if (this.inputMode !== 2 && this.popupState !== 11) return;
    const result = this.pop.touchProc();
    if (result !== -1) this.selectPop(result);
  }

  touchKeyPress(/** @type {any} */ cx, /** @type {any} */ cy, /** @type {any} */ x, /** @type {any} */ y) {
    if (!(x > cx - 69 && x < cx + 71 && y > cy - 21 && y < cy + 93)) return;
    const col = (x > cx + 30 ? 1 : 0) + (x > cx - 19 ? 1 : 0);
    const row = (y > cy + 67 ? 1 : 0) + (y > cy + 38 ? 1 : 0) + (y > cy + 8 ? 1 : 0);
    const key = row * 3 + col + 1;
    this.padKeyProc(REDEEM_KEY_MASKS[key]);
  }

  setPopupState(/** @type {any} */ state, /** @type {any} */ item = -1) { // 0xc6f58, Common_onReceiveData(-37) calls this
    this.popupState = state;
    this.popupItem = item;
    if (state < 0 || state > 11) return;
    this.connecting = state === 1;
    let text = 383 + state;
    if (state === 0) text = 385;
    else if (state === 1) text = -1;
    else if (state === 2) text = 322 + item;
    else if (state === 11) text = 396;
    const mode = state === 0 ? 0 : state === 1 ? 2 : 1;
    this.pop.initPop(this.host.gfx.width >> 1, this.host.gfx.height >> 1,
      0, state <= 1 ? -50 : -25, text, mode, -1, 0);
  }

  selectPop(/** @type {any} */ index) { // 0xc7654: request order matters; facade results are deferred
    if (this.popupState === 0) {
      if (index === 0) {
        this.host.network.setRedeemCode(this.code);
        this.host.network.connect(6);
        this.setPopupState(1, -1);
        this.connectAt = this.host.now();
      } else if (index === 1) this.inputMode = 0;
    } else if (this.popupState >= 2 && this.popupState <= 11 && index === 0) {
      this.pop.freePop();
      this.popupState = -1;
      this.inputMode = 0;
    }
  }

  drawPopup(/** @type {any} */ g) { // 0xc7908
    this.pop.drawPopup(g);
    const result = this.pop.autoClosePopup();
    if (result !== -1) this.selectPop(result);
  }

  drawKeyMode(/** @type {any} */ g) { // 0xc69d0
    const h = this.host;
    const cx = g.width >> 1; const cy = g.height >> 1;
    const image = (/** @type {any} */ child, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ anchor = 0x12) => {
      g.drawEffect(h.images.handle('df2167_0', child), x, y, 100, 100, 0, 255, 0, 0, anchor);
    };
    g.setColor(0xff000000);
    g.fillRect(0, 0, g.width, g.height);
    image(0, cx, cy);
    image(14, cx - 48, cy + 79);
    const full = this.index === 11 && this.chars[11] !== 0;
    image(full ? 19 : 16, cx + 49, cy + 79);
    if (this.keyFlash > 4 || this.keyFlash === -1) this.keyFlash = -1;
    else {
      this.keyFlash += 1;
      if (this.keyArt === 9) image(15, cx - 48, cy + 79);
      else if (this.keyArt === 11) image(full ? 20 : 17, cx + 49, cy + 79);
      else image(this.keyArt + 1, cx + KEY_X[this.keyArt % 3], cy + KEY_Y[Math.trunc(this.keyArt / 3)], 9);
    }
    image(13, cx - 86, cy - 100, 9);
    h.text.setColor(0);
    if (this.index === 0 && this.chars[0] !== 0) {
      h.text.drawTextAnchorH(cx - 79, cy - 90, this.code, this.code.length, 9, g.width);
    } else {
      for (let i = 0; i <= this.index; i += 1) {
        if (this.chars[i] === 0) continue;
        h.text.drawText4(cx - 79 + i * 8, cy - 90, 100, this.code.slice(i),
          0, 0, 1, 0, h.efont.fcolor, h.efont.bcolor, 0, 0, 0);
      }
    }
    image(18, cx - 79 + this.index * 8, cy - 78, 9);
  }

  postRender(/** @type {any} */ g) { // 0xc7950
    if (this.inputMode === 1) {
      this.drawKeyMode(g);
      this.UI_DrawSingleComponent(g, 3);
    } else if (this.inputMode === 2) {
      g.setColor(0xff000000);
      g.fillRect(0, 0, g.width, g.height);
      this.drawPopup(g);
      if (this.connecting) this.UI_DrawSingleComponent(g, 11);
      if (this.popupState === 2) this.drawString(321, g.width >> 1, (g.height >> 1) - 8, 225, 1, 0x260b00, 0x8b8576);
    } else if (this.inputMode === 0 && this.UI_GetComponentAction(1) === 16) {
      this.drawString(394, g.width >> 1, this.UI_GetComponentPositionY(8) + 5, 225, 1);
      this.drawString(395, this.UI_GetComponentPositionX(7) + 10, this.UI_GetComponentPositionY(7) + 16, 210, 0);
      if (this.popupState === 11) {
        g.fillRectArgb(0, 0, g.width, g.height, 0x96000000);
        this.drawPopup(g);
      }
    }
  }

  drawString(/** @type {any[]} */ ...args) {
    const [id, x, y, width, mode, fg = 0xcbc4ba, bg = 0x222222] = args;
    const str = this.host.strings.get(id);
    this.host.text.drawSDKString(x, y, width, str, 0, 0, str.n, mode, fg, bg, 1, 0, 0);
  }

  returnToCaller() {
    const caller = this.host.cVar.c8;
    this.host.changeFrame(3, caller === 11 || caller === 12 ? caller : 0);
  }

  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ action) { // 0xc66e4
    if (i === 1 && action === 14) this.returnToCaller();
  }

  onPressedComponent(/** @type {any} */ i) { // 0xc6764
    if (this.popupState === 11) return;
    if (this.inputMode === 1 || this.inputMode === 2) {
      if (this.inputMode === 1 && i === 3) this.UI_SetComponentAction(3, 1, false);
    } else if (i === 8) {
      this.UI_SetComponentAction(8, 2, false);
      this.pressed = 8;
    } else if (i === 9) this.UI_SetComponentAction(9, 1, false);
  }

  onDraggedComponent() { // 0xc6738
    if (this.pressed !== -1) this.UI_SetComponentAction(this.pressed, 0, false);
    this.pressed = -1;
  }

  onReleasedComponent(/** @type {any} */ i) { // 0xc731c
    const h = this.host;
    if (this.popupState === 11) return;
    if (this.inputMode === 1 || this.inputMode === 2) {
      if (this.inputMode === 1 && i === 3) {
        h.playSound(0x656, 1, 0);
        this.UI_SetComponentAction(3, 0, false);
        this.inputMode = 0;
      }
      return;
    }
    if (i < 4 || i > 12 || i === 7 || i === 11) return;
    if (i === 8) {
      this.UI_SetComponentAction(8, 0, false);
      this.inputMode = 1;
      this.index = 0; this.tapCount = 0; this.cursorOffset = 0; this.lastKey = -1;
      this.chars.fill(0); this.widths.fill(0);
    } else if (i === 9) {
      this.UI_SetComponentAction(9, 0, false);
      if (h.options[10] === 1) {
        this.UI_SetComponentAction(1, 14, false);
        for (const j of [9, 4, 5, 6, 10, 8, 7, 12]) this.UI_SetComponentActivated(j, false);
        this.UI_SetComponentSingle(11, false);
        this.UI_SetComponentPositionX(11, this.UI_GetComponentPositionX(11, false) + 10);
        this.UI_SetComponentPositionY(11, this.UI_GetComponentPositionY(11, false) - 10);
        this.UI_SetComponentSingle(3, false);
      } else this.returnToCaller();
      h.playSound(0x652, 1, 0);
    } else if (i === 6) {
      if (h.fs?.isExistCGData?.()) {
        h.fs.loadCommonDGameData();
        h.changeFrame(5, 16);
      } else {
        this.setPopupState(11, -1);
        h.playSound(0x66a, 1, 0);
      }
    } else {
      if (i !== 12) h.changeFrame(5, i === 4 ? 20 : i === 5 ? 21 : 22);
      h.playSound(0x66a, 1, 0);
    }
    h.touchInitAll();
  }
}

export function createRedeem(/** @type {any} */ host, /** @type {any} */ id) {
  const frame = new Redeem(host, id);
  host.cGVar.redeem = frame; // CreateFrame 0x98338: cGVar+0x11c
  return frame;
}
