// @ts-check
/**
 * Pack-4 `TitleFrame` (frame id 1, UI scene 25 "title"): boot logo -> splash ->
 * "touch to start" -> MenuFrame. Ported from the shipped routines (symbol @address)
 * and replayed against them under Unicorn (tests/rop4-parity-ui-frames.test.js,
 * scenario `title_flow`).
 *
 * State machine (`[this+0x79]`, a signed byte). `TitleFrame::Init 0xce2d0` loads text
 * chunk 5 and calls `SetState(1)`; `SetNextState 0xcd69c` advances: 1 -> 0x14 -> 6
 * (state 0x14 runs `LoadDataFile 0xccc84` = FS_LoadOptionData + FS_Option_All_Setting + ...
 * on the way); in state 6 a tap makes comp 0 play action 2 and `UI_OnSpriteEndFrame
 * 0xcda88` (action 2 finished) -> SetNextState -> `ChangeFrame(1, 0)` (MenuFrame).
 * `SetState` is only ever called from Init (state 1) and SetNextState (xrefs: 12 call
 * sites, immediates 1, 4, 5, 6, 0xc, 0x14, 0x16, 0x17), so the states 2 / 3 / 4 / 5 / 7 /
 * 8 / 0xc / 0x15 / 0x16 / 0x17 (terms popups, DSP / network checks, SMS accept) have no
 * incoming edge in the offline build: SetNextState(1) -> 0x14, (0x14) -> 6 and nothing
 * else leads anywhere. They are not ported; reaching one throws.
 *
 *  - state 1 (0xcd028 sprite load: def 2198, images 2197 via SP_LoadSpriteRes 0xcb094):
 *    PostRender 0xcddd8 draws SP_DrawSprite_Res(res, action 0, sub 0, frame [0xbc],
 *    W/2, H/2, anchor 0x12, -1, -1), then [0xbc]++ and, once [0xbc] >= SP_GetMaxFrame,
 *    SetNextState (0xcde30-0xcde60 / 0xce0b4);
 *  - state 0x14 (0xcd224: merger df2128 = GrpMgr::LoadGbmMerGer(this+0xc4, 0x850), [0x1e8]
 *    = MC_knlCurrentTime): PostRender 0xce01c stores the time in [0x1f0], draws child 1
 *    at (W, 0, anchor 0xc) and child 0 at (W - 2 - (s8)width(child 1), 0), and goes on
 *    after more than 3000 ms (0xce0f0-0xce100); a touch release after 2000 ms
 *    (IsAvailableKeyState 0xcd544) skips ahead;
 *  - state 6 (0xcd1d4: [0xcc] = 0, scene 25 (UI_ChangeUIScene unless already there), comp 0
 *    activated, [0x1e8] = now): PostRender 0xcdcd4 once comp 0 plays action 1: a counter
 *    [0xcc] (byte, wraps) > 9 draws the version text "v.1.0.9" (rodata 0xe4b18, white) at
 *    (W - 0x28, H - 0xf) and, within 3000 ms of the state's start, child 0 of df2128 at
 *    (W - 2, 0, 0xc) (setting the counter back to 10); Process 0xce1a8 starts the title BGM
 *    once ([0xcd] = 1 from the constructor 0xce460 -> SoundMgr::PlaySound(0x63c = 1596, -1, 0)
 *    0xce264);
 *  - PreRender 0xce118: opaque black fill for states {1,2,3,4,6,7,8,16,21,22,23}, white for
 *    state 0x14 (bit tests against 0xe011de / 0x100000), through
 *    GrpMgr::DrawFillRectAlphaRGB(0, 0, W, H, 0xff000000 | 0xffffffff);
 *  - Touch_Proc 0xcdb34: a latched release in an available state calls SetNextState; the
 *    latches are cleared (GameImpl::Touch_InitTouchAll 0x97d98); key and component handlers
 *    are empty overrides (0xccc70-0xccc80).
 */

import { BaseFrame } from '../frame-controller.js';
import { spriteResource, spDrawEff, spMaxFrame } from '../../render/ui-sprite.js';

export const TITLE_DEF = 2198; // 0x896 0xcd038
export const TITLE_IMG = 2197; // 0x895 0xcd03c
export const TITLE_SPLASH = 'df2128_0'; // LoadGbmMerGer(this+0xc4, 0x850) 0xcd228
export const TITLE_SCENE = 25; // 0x19 0xcd1f8
export const TITLE_BGM = 1596; // 0x63c 0xce24c
export const TITLE_VERSION = 'v.1.0.9'; // rodata 0xe4b18
/** Records the frame draws (preload list for the browser host). */
export const TITLE_CONTAINERS = ['df2197_0', 'df2128_0', 'df1944_0'];
export const TITLE_DEFS = [2198];

const STATE_BLACK = 0xe011de; // 0xce138
const STATE_WHITE = 0x100000; // 0xce178

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);

export class TitleFrame extends BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    super(host, id);
    this.state = -1; // [0x79]
    this.res = /** @type {any} */ (null); // tag_Sprite_Resource at +0x7c
    this.spriteFrame = { value: 0 }; // [0xbc]
    this.splash = /** @type {any} */ (null); // GbmMergeData at +0xc4 (container name once loaded)
    this.counter = 0; // [0xcc]
    this.bgmPending = 1; // [0xcd] (constructor 0xce460)
    this.startTime = 0; // [0x1e8]
    this.nowTime = 0; // [0x1f0]
    this.text = host.text;
  }

  init() { // 0xce2d0
    this.setState(1);
  }

  free() {
    this.freeState();
  }

  /** TitleFrame::FreeState 0xcccdc for the states that can occur. */
  freeState() {
    switch (this.state) {
      case 1: this.res = /** @type {any} */ (null); break; // SP_FreeAll(+0x7c) 0xccdbc
      case 6: // 0xccdd4: comp 0 deactivated, df2128 merger destroyed
        this.UI_SetComponentActivated(0, false);
        this.splash = /** @type {any} */ (null);
        break;
      default: break; // -1 and 0x14: nothing
    }
  }

  setState(/** @type {any} */ next) { // TitleFrame::SetState(state, force = false) 0xcce84
    this.freeState();
    switch (next) {
      case 1: {
        const { images } = this.host;
        this.res = spriteResource(images.def(TITLE_DEF), TITLE_IMG);
        break;
      }
      case 0x14:
        this.splash = TITLE_SPLASH;
        this.startTime = this.host.now();
        break;
      case 6:
        this.counter = 0;
        if (this.UI_GetSceneIndex() !== TITLE_SCENE) this.UI_ChangeUIScene(TITLE_SCENE);
        this.UI_SetComponentActivated(0, true);
        this.startTime = this.host.now();
        break;
      default:
        throw new RangeError(`rop4 TitleFrame: state ${next} has no incoming edge in the offline build (SetNextState 0xcd69c)`);
    }
    this.state = next;
  }

  /** TitleFrame::SetNextState 0xcd69c. */
  setNextState() {
    switch (this.state) {
      case 1: this.setState(0x14); break;
      case 0x14: this.loadDataFile(); this.setState(6); break;
      case 6: {
        const a = this.UI_GetComponentAction(0);
        if (a === 1) this.UI_SetComponentAction(0, 2, false); // 0xcd900
        else if (a === 2) this.host.changeFrame(1, 0); // 0xcd838
        break;
      }
      default: throw new RangeError(`rop4 TitleFrame: SetNextState in state ${this.state} is not ported`);
    }
  }

  /** TitleFrame::LoadDataFile 0xccc84: the option / cash / patch / episode data of the device. */
  loadDataFile() {
    if (typeof this.host.services.loadDataFile === 'function') this.host.services.loadDataFile();
  }

  /** TitleFrame::IsAvailableKeyState 0xcd544. */
  isAvailableKeyState() {
    switch (this.state) {
      case 1: return false;
      case 0x14: return this.nowTime - this.startTime > 2000;
      case 6: return this.UI_GetComponentAction(0) !== 0;
      default: return true;
    }
  }

  uiOnSpriteEndFrame(/** @type {any} */ i, /** @type {any} */ action) { // 0xcda88
    if (this.state !== 6 || i !== 0) return;
    if (action === 0) this.UI_SetComponentAction(0, 1, true);
    else if (action === 2) this.setNextState();
  }

  process() { // 0xce1a8
    if (this.state === 6 && this.bgmPending) {
      this.host.playSound(TITLE_BGM, -1, 0);
      this.bgmPending = 0;
    }
  }

  touchProc() { // 0xcdb34 (states 1, 6, 0x14)
    const skip = this.state === 6 && this.UI_GetComponentAction(0) !== 1; // 0xcdc20
    if (!skip && this.host.touchIsReleaseState() && this.isAvailableKeyState()) this.setNextState();
    this.host.touchInitAll();
  }

  keyPressed() {} // 0xccc70
  keyReleased() {} // 0xccc74
  onPressedComponent() {} // 0xccc78
  onReleasedComponent() {} // 0xccc7c
  onDraggedComponent() {} // 0xccc80

  preRender(/** @type {any} */ g) { // 0xce118
    if (this.state > 0x17 || this.state < 0) return;
    const bit = 1 << this.state;
    if ((STATE_BLACK & bit) !== 0) g.fillRectArgb(0, 0, g.width, g.height, 0xff000000);
    else if ((STATE_WHITE & bit) !== 0) g.fillRectArgb(0, 0, g.width, g.height, 0xffffffff);
  }

  postRender(/** @type {any} */ g) { // 0xcdc4c
    const { images } = this.host;
    const W = g.width;
    const H = g.height;
    if (this.state === 1) {
      const r = this.res;
      spDrawEff(g, r.def, (/** @type {any} */ child, /** @type {any} */ idx) => images.handle(r.containers[child], idx), 0, 0, this.spriteFrame, W >> 1, H >> 1, -1, -1, false);
      this.spriteFrame.value = s8(this.spriteFrame.value + 1);
      if (this.spriteFrame.value >= spMaxFrame(r.def, 0, 0)) this.setNextState();
    } else if (this.state === 0x14) {
      const now = this.host.now();
      this.nowTime = now;
      if (this.splash) {
        const img1 = images.handle(this.splash, 1);
        g.drawImage(img1, W, 0, 0xc);
        const w1 = s8(img1.w);
        g.drawImage(images.handle(this.splash, 0), W - 2 - w1, 0, 0xc);
      }
      if (now - this.startTime > 3000) this.setNextState();
    } else if (this.state === 6) {
      if (!this.splash) return;
      if (this.UI_GetComponentAction(0) !== 1) return;
      this.counter = (this.counter + 1) & 0xff;
      if (s8(this.counter) <= 9) return;
      this.text.setColor(0x00ffffff);
      this.text.drawText(W - 0x28, H - 0xf, TITLE_VERSION);
      const now = this.host.now();
      const elapsed = now - this.startTime;
      this.nowTime = now;
      if (elapsed > 3000) return;
      g.drawImage(images.handle(this.splash, 0), W - 2, 0, 0xc);
      this.counter = 10;
    }
  }
}

export function createTitleFrame(/** @type {any} */ host, /** @type {any} */ id) { return new TitleFrame(host, id); }
