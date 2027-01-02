// @ts-check
/**
 * Pack-4 (검은방 4) frame host: the `GameImpl` frame manager + `BaseFrame` of the
 * MIDAS-kernel engine, i.e. the machinery every title / menu / options / help /
 * save / HUD frame runs inside. Ported from the shipped routines and replayed
 * against them under Unicorn (tools/rop-audit/rop4-ui-frames-cpu.py ->
 * tests/fixtures/rop4-parity-ui/frames-*.json, tests/rop4-parity-ui-frames.test.js).
 *
 * Frame manager (`cVar` = the [0x270] game-state struct):
 *  - `GameImpl::ChangeFrame(op, idx) 0x97bc8` only STORES the request ([+5] = op,
 *    [+6] = idx); `GameImpl::update 0x9969c` runs `framemgr_proc 0x98788` first
 *    when the graphics were initialised by a first `draw` ([+4], 0x995f4), so a
 *    request made during a frame takes effect at the START of the next update:
 *    op 1 BaseFrame::ChangeFrame 0x49a38 (free every frame on the stack, create),
 *    2 CallFrame 0x4a728 (the running frame frees its UI sprites, the new frame is
 *    pushed over it: [new+0x48] = old), 3 ReturnFrame 0x4a138 (free the top, pop,
 *    reload the lower frame's sprites, vtbl[0x6c] ReturnFrameLoad), 4 TopState
 *    0x49f98 (free everything above the bottom frame, return to it), 5
 *    SetSecondState 0x49aac (stack = [bottom, new]). The request cells are cleared
 *    afterwards ([+5] = 0, [+6] = -1).
 *  - `GameImpl::CreateFrame 0x97f88`: frame object by id, `UICore::setScreenSize`,
 *    the UI scene of the id (table 0x98098: Menu 12, Title 25, Game 0, ... ), then
 *    `UI_InitComponents` (vtbl+0x60) and `Init` (vtbl+0x28).
 *  - `GameImpl::update`: a latched drag / press / release (cVar +0x4c / +0x3c / +0x44
 *    != -1) calls `Touch_Proc` (vtbl+0x48); then `BaseFrame::ProcFrameCount 0x49058`,
 *    `Process` (vtbl+0x30), `UICore::UIProcess` (script-less scenes: nothing).
 *  - `GameImpl::draw 0x995a8`: no frame -> `clearScreen(0xff000000)` 0x97ed8;
 *    else `PreRender` (vtbl+0x34), `UICore::UIRender` of the current core (paints every
 *    activated component), `PostRender` (vtbl+0x38).
 *  - pointers (`appPointerPressed/Released/Dragged 0x99414/0x99270/0x990a8`): the
 *    frame's `Touch_Pressed/Released/Dragged` (BaseFrame 0x48f20/0x48f50/0x48f80 latch
 *    the first sample into cVar) are called, then the UI core is notified AT ONCE
 *    (onPressed/onReleased/onDraggedComponent run inside the input call); a release
 *    clears the drag counter ([+0x39]); the first drag after a press only counts.
 *
 * `services` (the platform seam, every call also appended to `host.requests` in the
 * oracle's format so tests compare them): `now()` ms clock (MC_knlCurrentTime).
 *
 * Pure: no DOM; draws go through a Gfx (render/rop4/uigfx.js).
 */

import { Gfx } from '../render/ui-gfx.js';
import { createUiCore } from './ui-core.js';
import { BigPopup } from './big-popup.js';
import { createEFont, createText } from './ui-text.js';
import { createRoP4Network } from './network.js';
import { applyRoP4Patch } from '../../domain/patches/policy.js';

/** `GameImpl::CreateFrame 0x97f88` second table 0x98098: frame id -> UI scene (-1 none). */
export const ROP4_FRAME_SCENE = Object.freeze([
  12, 25, 0, 3, 4, 5, 6, 7, 8, 9, 13, 14, 14, -1, 10, 11, 17, 18, 20, 19, 16, 16, 16, 22, 21, 21, 23, 15, 14, 26,
]);

/** Frame ids (GameImpl::CreateFrame jump table 0x97fb0). */
export const FRAME = Object.freeze({
  MENU: 0, TITLE: 1, GAME: 2, INVENTORY: 3, CHARMENU: 4, PROFILE: 5, COLLECT_DETAIL: 6, KEYWORD: 7, COL_END: 8, MISSION: 9,
  GAME_START: 10, NEW_LOAD: 11, NEW_LOAD2: 12, QUICK_SAVE: 13, TIMELINE: 14, MINIMAP: 15, COSTUME_BASE: 16, COSTUME_LIST: 17,
  COSTUME_INDIV: 18, COSTUME_BUY: 19, BUY_COLLECTION: 20, COMMUNITY: 23, CONTACT: 24, HELP: 25, MINIGAME_PAGE: 26, OPTION: 27,
  SEL_SAVE_SLOT: 28, REDEEM: 29, POPUP: 30,
});

const s8 = (/** @type {any} */ v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);

/** Frame ids whose object CreateFrame 0x97f88 stores into a cGVar cell (`host.cGVar.frameRef[id]`). */
const REF_FRAMES = new Set([4, 5, 7, 8, 9, 11, 12, 16, 17]);

/**
 * BaseFrame (the C++ base of every frame). Subclasses override the virtual hooks;
 * the `UI_*` component API is the BaseFrame one (bounds-checked wrappers over UICore).
 */
export class BaseFrame {
  constructor(/** @type {any} */ host, /** @type {any} */ id) {
    this.host = host;
    this.id = id;
    this.prev = null; // [+0x48]
    this.ui = createUiCore({ data: host.uiData, sprites: host.sprites, images: host.images, screen: host.screen, handler: this.uiHandler() });
  }

  /** @this {any} */ uiHandler() {
    return {
      onPressedComponent: (/** @type {any} */ i, /** @type {any} */ j) => this.onPressedComponent(i, j),
      onReleasedComponent: (/** @type {any} */ i, /** @type {any} */ j) => this.onReleasedComponent(i, j),
      onDraggedComponent: (/** @type {any} */ i, /** @type {any} */ j) => this.onDraggedComponent(i, j),
      onSpriteEndFrame: (/** @type {any} */ i, /** @type {any} */ a) => this.uiOnSpriteEndFrame(i, a),
    };
  }

  // ---- virtual hooks (vtable slots) -------------------------------------
  /** @this {any} */ init() {} // +0x28
  /** @this {any} */ free() {} // +0x2c
  /** @this {any} */ process() {} // +0x30
  /** @this {any} */ preRender(/** @type {any} */ _g) {} // +0x34
  /** UICore::UIRender of the frame's current scene (GameImpl::draw 0x995a8, between PreRender and PostRender). */
  /** @this {any} */ paintUi(/** @type {any} */ g) { this.ui.paint(g); }
  /** @this {any} */ postRender(/** @type {any} */ _g) {} // +0x38
  /** @this {any} */ keyProc() {} // +0x3c BaseFrame::KeyProc @0x48ee8 (bx lr)
  /** @this {any} */ keyPressed(/** @type {any} */ code) { this.baseKeyPressed(code); } // +0x40
  /** +0x44 BaseFrame::KeyReleased 0x48eec: [cVar+0x20] = -9999, [cVar+0x2c] = 0. */
  /** @this {any} */ keyReleased(/** @type {any} */ _code) { this.host.cVar.keyState = -9999; this.host.cVar.pressTime = 0; }
  /** @this {any} */ touchProc() {} // +0x48
  /** @this {any} */ pause() {} // +0x58
  /** @this {any} */ resume() {} // +0x5c
  /** @this {any} */ uiInitComponents() {} // +0x60
  /** @this {any} */ uiOnSpriteEndFrame(/** @type {any} */ _i, /** @type {any} */ _a) {} // +0x64
  /** @this {any} */ callFrameFree() {} // +0x68
  /** @this {any} */ returnFrameLoad() {} // +0x6c
  /** @this {any} */ onPressedComponent(/** @type {any} */ _i, /** @type {any} */ _j) {} // +0x10
  /** @this {any} */ onReleasedComponent(/** @type {any} */ _i, /** @type {any} */ _j) {} // +0x14
  /** @this {any} */ onDraggedComponent(/** @type {any} */ _i, /** @type {any} */ _j) {} // +0x18

  /** BaseFrame::KeyPressed 0x49b70: the held-key / double-press bookkeeping. */
  /** @this {any} */ baseKeyPressed(/** @type {any} */ code) {
    const c = this.host.cVar;
    if (c.keyState !== -9999) return;
    const now = this.host.now();
    if (now - c.lastKeyTime <= 0xc7 && code === c.lastKey) c.doublePress = 1;
    c.keyState = code;
    c.pressTime = now;
    c.lastKeyTime = now;
    c.lastKey = code;
  }

  // ---- BaseFrame::UI_* ---------------------------------------------------
  /** @this {any} */ UI_CreateUIScene(/** @type {any} */ scene) { this.ui.createScene(scene); } // @0x4a2d0
  /** @this {any} */ UI_GetSceneIndex() { return this.ui.sceneIndex; } // @0x49668
  /** 0x4a94c: switch scenes unless already on it (frees the old scene's sprites, UICore::start). */
  /** @this {any} */ UI_ChangeUIScene(/** @type {any} */ scene) {
    if (this.ui.sceneIndex < 0) { this.ui.createScene(scene); return; }
    if (scene === this.ui.sceneIndex) return;
    this.UI_DestroyUIScene();
    this.ui.createScene(scene);
  }

  /** 0x4a890: every component deactivated / unsingled / reset, sprites freed. */
  /** @this {any} */ UI_DestroyUIScene() {
    for (let i = 0; i < this.ui.size; i += 1) {
      this.ui.setActivated(i, false);
      this.ui.setSingle(i, false);
      this.ui.freeSprite(i);
    }
  }

  /** @this {any} */ inRange(/** @type {any} */ i) { return i <= this.ui.size; } // `cmp idx, size ; ble` @0x4932c-0x49340
  /** @this {any} */ UI_SetComponentActivated(/** @type {any} */ i, /** @type {any} */ on) { if (this.inRange(i)) this.ui.setActivated(i, on); } // @0x493c8
  /** @this {any} */ UI_SetComponentOnlyActivated(/** @type {any} */ i, /** @type {any} */ on) { if (this.inRange(i)) this.ui.setActivatedOnly(i, on); } // @0x49324
  /** @this {any} */ UI_SetComponentAllActivated(/** @type {any} */ on) { for (let i = 0; i < this.ui.size; i += 1) this.ui.setActivated(i, on); } // @0x494dc
  /** @this {any} */ UI_GetComponentActivated(/** @type {any} */ i) { return this.inRange(i) && this.ui.comp(i).activated ? 1 : 0; } // @0x4935c
  /** @this {any} */ UI_SetComponentSingle(/** @type {any} */ i, /** @type {any} */ on) { if (this.inRange(i)) this.ui.setSingle(i, on); } // @0x49584
  /** @this {any} */ UI_SetComponentOnlySingle(/** @type {any} */ i, /** @type {any} */ on) { if (this.inRange(i)) this.ui.setSingleOnly(i, on); } // @0x4954c
  /** @this {any} */ UI_GetComponentSingle(/** @type {any} */ i) { return this.inRange(i) && this.ui.comp(i).single ? 1 : 0; } // @0x49390
  /** @this {any} */ UI_SetComponentAction(/** @type {any} */ i, /** @type {any} */ action, /** @type {any} */ replay) { if (this.inRange(i)) this.ui.setAction(i, action, replay); } // @0x492e4
  /** @this {any} */ UI_GetComponentAction(/** @type {any} */ i) { return this.inRange(i) ? this.ui.comp(i).action : 0; } // @0x492b0
  /** @this {any} */ UI_SetComponentFrame(/** @type {any} */ i, /** @type {any} */ f) { if (i >= 0 && i < this.ui.size) this.ui.comp(i).frame = s8(f); } // @0x49134
  /** @this {any} */ UI_SetComponentSprReplay(/** @type {any} */ i, /** @type {any} */ on) { if (i >= 0 && i < this.ui.size) this.ui.comp(i).sprReplay = !!on; } // @0x49128
  /** @this {any} */ UI_SetComponentSprEndFrm(/** @type {any} */ i, /** @type {any} */ on) { if (i >= 0 && i < this.ui.size) this.ui.comp(i).sprEnd = !!on; } // @0x4911c
  /** @this {any} */ UI_SetComponentCollision(/** @type {any} */ i, /** @type {any} */ on) { if (this.inRange(i)) this.ui.setCollision(i, on); } // @0x49154
  /** @this {any} */ UI_SetComponentPositionX(/** @type {any} */ i, /** @type {any} */ v) { if (this.inRange(i)) this.ui.setPositionX(i, v); } // @0x49200
  /** @this {any} */ UI_SetComponentPositionY(/** @type {any} */ i, /** @type {any} */ v) { if (this.inRange(i)) this.ui.setPositionY(i, v); } // @0x491c8
  /** @this {any} */ UI_GetComponentPositionX(/** @type {any} */ i, /** @type {any} */ abs = true) { return this.inRange(i) ? this.ui.positionX(i, abs) : 0; } // @0x49274
  /** @this {any} */ UI_GetComponentPositionY(/** @type {any} */ i, /** @type {any} */ abs = true) { return this.inRange(i) ? this.ui.positionY(i, abs) : 0; } // @0x49238
  /** @this {any} */ UI_GetComponentSize() { return this.ui.size; } // @0x49118
  /** 0x49964 UI_DrawSingleComponent(g, i). */
  /** @this {any} */ UI_DrawSingleComponent(/** @type {any} */ g, /** @type {any} */ i) { this.ui.drawSingle(i, g); }
}

/**
 * DSPMenu server-save / connect popups (`cGVar[0x110]`; Option comp 7 -> `SetPopup(1)` + `ChangeState(0)`),
 * matching `docs/rop4-original-bug-fixes.md` (`DSPMenu::ChangeState 0x60788`, `DSA_CheckConnectOver 0x60b4c`,
 * `TouchProc 0x60c0c`): state 0 = info (`217`, OK) -> state 1 = confirm (`220`, Yes/No). `"아니오"` closes; `"예"`
 * enters connecting state 2 (`222`, mode 2, touches ignored `0x60c34`) and times out after `60,000 ms` via
 * `host.now()` into native error state `8`/`9` (`233`, OK closes).
 *
 * [P4-G09] `ROP4-D01` + a host offline service (`host.network.offline`): the browser port has no
 * EA DSP server, so `changeState(2/4/6)` lands the SAME native timeout notice (`8`/`9`, string
 * `233`, mode 1) immediately instead of freezing the UI for 60 s. Strict-original and plain
 * hosts (no `offlineService`, e.g. the native-parity fixtures) keep the 60 s hold.
 */
function createDspController(/** @type {any} */ host) {
  /** @type {any} */ const specs = {
    0: [0, -0x41, 217, 1],
    1: [0, -0x37, 220, 0],
    2: [0, 0x2d, 222, 2],
    4: [0, 0x28, 225, 2],
    6: [0, 0x28, 223, 2],
  };
  return {
    popup: 0,
    state: 0,
    pop: null,
    connectAt: null,
    connectType: 0,
    /** @this {any} */ create() {
      const d = host.dsp;
      d.pop = new BigPopup(host);
      d.popup = 0;
      d.state = 0;
      d.connectAt = null;
      d.connectType = 0;
    },
    /** @this {any} */ destroy() {
      const d = host.dsp;
      d.pop = null;
      d.popup = 0;
      d.connectAt = null;
    },
    /** @this {any} */ getPopup() { return host.dsp.popup; },
    /** @this {any} */ setPopup(/** @type {any} */ on) {
      const d = host.dsp;
      d.popup = on ? 1 : 0;
      if (!on) d.connectAt = null;
    },
    /** @this {any} */ changeState(/** @type {any} */ st) {
      const d = host.dsp;
      if (!d.pop) d.pop = new BigPopup(host);
      // [P4-G09] The browser port's offline service has no EA DSP server: with ROP4-D01
      // active (`patched`) a connect request must not hold the player for the native
      // 60,000 ms `checkConnectOver()` window. Land the DSPMenu's own connection-failure
      // notice (state 8 / 9, string 233, mode 1 "확인") immediately instead — the same
      // arm `checkConnectOver` reaches on timeout, never a fabricated server-save success.
      // Strict-original and hosts without an offline service keep the native hold below.
      if ((st === 2 || st === 4 || st === 6) && host.network?.offline
        && applyRoP4Patch(host.patchPolicy, 'ROP4-D01', 'framehost.dspOffline', { state: st })) {
        st = st === 4 ? 8 : 9;
      }
      d.state = st;
      const cx = (host.gfx.width * 0x8000) >>> 16;
      const cy = (host.gfx.height * 0x8000) >>> 16;
      const [dx, dy, textId, mode] = specs[st] ?? [0, -0x1e, 233, 1];
      d.pop.initPop(cx, cy, dx, dy, textId, mode, -1, 0);
      if (st === 2 || st === 4 || st === 6) {
        d.connectType = st === 4 ? 1 : 0;
        d.connectAt = host.now();
      } else {
        d.connectAt = null;
      }
    },
    /** @this {any} */ checkConnectOver() {
      const d = host.dsp;
      if (!d.popup || d.connectAt === null) return false;
      if (d.state !== 2 && d.state !== 4 && d.state !== 6) return false;
      if (host.now() - d.connectAt <= 60_000) return false;
      d.connectAt = null;
      d.changeState(d.connectType !== 0 ? 8 : 9);
      return true;
    },
    /** @this {any} */ touchProc() {
      const d = host.dsp;
      if (!d.pop) return;
      if (d.state === 2 || d.state === 4 || d.state === 6) return;
      const r = d.pop.touchProc();
      if (r === -1) return;
      if (d.state === 0) {
        if (r === 0) d.changeState(1);
        return;
      }
      if (d.state === 1) {
        if (r === 0) d.changeState(2);
        else {
          d.setPopup(false);
          host.frame?.setOptionFrame?.(0);
        }
        return;
      }
      if (r === 0) d.setPopup(false);
    },
    /** @this {any} */ drawPopup(/** @type {any} */ g) {
      const d = host.dsp;
      if (!d.pop) return;
      d.pop.drawPopup(g);
      d.pop.autoClosePopup();
    },
  };
}

function createAudioAndOptionMethods(/** @type {any} */ host) {
  return {
    /** SoundMgr::PlaySound(id, a, b) 0xc9574: the request, then the gating of the sound options and the BGM flag. */
    /** @this {any} */ playSound(/** @type {any} */ id, /** @type {any} */ a, /** @type {any} */ b) {
      host.request('PlaySound', id, a, b);
      const isBg = ((id - 0x63c) & 0xffff) <= 0x15; // IsBGSound @0xc90e0: cmp (id<<16), 0x150000
      const isEff = ((id - 0x652) & 0xffff) <= 0x40;
      if (host.options[1] === 0 && isBg) return;
      if (host.options[2] === 0 && isEff) return;
      if (a === -1 && isBg) host.sound.bgm = 1;
    },
    /** SoundMgr::StopSound() 0xc9570 -> SM_StopBgmSound 0xc9544. */
    /** @this {any} */ stopSound() { host.request('StopSound'); host.sound.bgm = 0; },
    /** SoundMgr::SM_Pause() 0xc93fc. */
    /** @this {any} */ soundPause() { host.request('SM_Pause'); host.sound.paused = 1; },
    /** SoundMgr::SM_Resume() 0xc9380 (under `ROP4-B26`, clears `paused` even when BGM or SFX option is muted). */
    /** @this {any} */ soundResume() {
      host.request('SM_Resume');
      if (host.options[1] !== 0 && host.options[2] !== 0) {
        host.sound.paused = 0;
        return;
      }
      if (host.sound.paused !== 0 && applyRoP4Patch(host.patchPolicy, 'ROP4-B26', 'framehost.soundResumeClearPaused', {
        bgmOpt: host.options[1], sfxOpt: host.options[2],
      })) {
        host.sound.paused = 0;
      }
    },
    /** @this {any} */ isLoopSoundBGM() { return host.sound.bgm; },
    /** @this {any} */ isPauseCheck() { return host.sound.paused; },
    /** @this {any} */ takeRequests() { const r = host.requests; host.requests = []; return r; },

    /** FS_Option_Setting(isInit, idx, val) 0x8cc94: the live effect of option byte `idx` (BGM / SFX preview, vibration pulse, screen rotate, FPS). */
    /** @this {any} */ optionSetting(/** @type {any} */ isInit, /** @type {any} */ idx, /** @type {any} */ val) {
      const k = (idx & 0xff) - 1;
      if (k < 0 || k > 7) return;
      if (k === 0 || k === 1) { if (!isInit && val === 1) host.playSound(0x692, 1, 0); } // @0x8cd90
      else if (k === 2) { if (!isInit && val === 1) host.request('Vibrate', 500); } // @0x8cd30-0x8cd58
      else if (k === 6) { // FS_Option_Lcd_Setting @0x8cc7c -> GrpMgr::UsedRotateFramebuffer
        if (!isInit) {
          if (val === 0) host.request('RotateFramebuffer', 0);
          else if (val === 1) host.request('RotateFramebuffer', 3);
        }
      } else if (k === 7) { // @0x8cd5c: table {15, 20, 30, 40, 50} @0xe6b74, 30 outside 0..4
        const fps = (val & 0xff) <= 4 ? [15, 20, 30, 40, 50][val & 0xff] : 30;
        host.fps = fps;
        host.request('SetMaxFPS', fps);
      }
    },
    /** FS_Option_All_Setting 0x8cdc4: FS_Option_Setting(isInit = 1, i, cVar[0x12 + i]) for the 11 option bytes (boot, and after a stored load). */
    /** @this {any} */ optionAllSetting() { for (let i = 0; i < 11; i += 1) host.optionSetting(true, i, host.options[i]); },
    /** FS_OptSetValue(isInit, idx, val) 0x8ce1c: cVar[0x12 + idx] = val, then FS_Option_Setting. */
    /** @this {any} */ optSetValue(/** @type {any} */ isInit, /** @type {any} */ idx, /** @type {any} */ val) { host.options[idx] = val & 0xff; host.optionSetting(isInit, idx, val); },
    /** FS_SaveOptionData 0x8e398 (the record file is the browser's store; the request is what the frames emit). */
    /** @this {any} */ saveOptionData() { host.request('FS_SaveOptionData'); },
  };
}

function createFrameManagerMethods(/** @type {any} */ host, /** @type {any} */ factories) {
  return {
    /** GameImpl::ChangeFrame(op, idx) 0x97bc8 (static: stores the request). */
    /** @this {any} */ changeFrame(/** @type {any} */ op, /** @type {any} */ idx) {
      host.request('ChangeFrame', s8(op), s8(idx));
      host.cVar.idx = s8(idx);
      host.cVar.op = s8(op);
    },
    /** GameImpl::dynamic_ctor 0x98b50 (via the SDKCanvas ctor): the initial ChangeFrame(1, 1) = TitleFrame (not a logged request). */
    /** @this {any} */ boot() {
      host.cVar.op = 1;
      host.cVar.idx = FRAME.TITLE;
    },
    /** The frame object of an id (GameImpl::CreateFrame 0x97f88). */
    /** @this {any} */ createFrame(/** @type {any} */ id) {
      const make = factories[id];
      if (!make) throw new RangeError(`rop4 framehost: frame ${id} is not ported (GameImpl::CreateFrame @0x97f88)`);
      const f = make(host, id);
      // CreateFrame stores the object of the collection / list frames into the cGVar cells their siblings read (str r8,[cGVar+0xd4..0xf0]
      // @0x9859c NewLoad / @0x986b8 CharMenu 0xd8 / @0x9868c ProfileBase 0xdc / @0x98640 Keyword 0xe0 / @0x98614 ColEnd 0xe4 /
      // @0x985e8 Mission 0xe8 / @0x98510 CostumePageBase 0xec / @0x984e4 CostumePageList 0xf0): before the scene and Init run
      if (REF_FRAMES.has(id)) (host.cGVar.frameRef ??= {})[id] = f;
      const scene = ROP4_FRAME_SCENE[id] ?? -1;
      if (scene >= 0) f.UI_CreateUIScene(scene);
      f.uiInitComponents();
      f.init();
      return f;
    },
    /** @this {any} */ freeFrame(/** @type {any} */ f) { f.free(); },
    /** framemgr_proc 0x98788. */
    /** @this {any} */ framemgrProc() {
      const c = host.cVar;
      if (c.op <= 0) return;
      c.lastIdx = c.idx;
      const idx = c.idx;
      switch (c.op) {
        case 1: host.opChange(idx); break;
        case 2: host.opCall(idx); break;
        case 3: host.opReturn(); break;
        case 4: host.opTop(); break;
        case 5: host.opSecond(idx); break;
        default: break;
      }
      c.op = 0;
      c.idx = -1;
    },
    /** BaseFrame::ChangeFrame 0x49a38. */
    /** @this {any} */ opChange(/** @type {any} */ idx) {
      let f = host.frame;
      while (f) { const prev = f.prev; f.free(); f = prev; }
      const n = host.createFrame(idx);
      n.prev = null;
      host.frame = n;
    },
    /** BaseFrame::CallFrame 0x4a728: the old frame frees its UI sprites and is pushed. */
    /** @this {any} */ opCall(/** @type {any} */ idx) {
      const old = host.frame;
      old.callFrameFree();
      old.ui.freeAllSprites();
      const n = host.createFrame(idx);
      n.prev = old;
      host.frame = n;
    },
    /** BaseFrame::ReturnFrame 0x4a138. */
    /** @this {any} */ opReturn() {
      const top = host.frame;
      if (!top || !top.prev) return;
      const lower = top.prev;
      top.free();
      host.frame = lower;
      lower.ui.reloadSprites();
      lower.returnFrameLoad();
    },
    /** BaseFrame::TopState 0x49f98: drop everything above the bottom frame. */
    /** @this {any} */ opTop() {
      let f = host.frame;
      while (f.prev) { const prev = f.prev; f.free(); f = prev; }
      host.frame = f;
      f.ui.reloadSprites();
      f.returnFrameLoad();
    },
    /** BaseFrame::SetSecondState 0x49aac: stack = [bottom, new]. */
    /** @this {any} */ opSecond(/** @type {any} */ idx) {
      let f = host.frame;
      if (f.prev) {
        while (f.prev) { const prev = f.prev; f.free(); f = prev; }
      }
      const n = host.createFrame(idx);
      n.prev = f;
      host.frame = n;
    },
  };
}

function createLoopAndInputMethods(/** @type {any} */ host, /** @type {any} */ screen, /** @type {any} */ advanceClock) {
  return {
    /** GameImpl::update 0x9969c (one native frame; the caller advances the clock). */
    /** @this {any} */ update() {
      const c = host.cVar;
      if (c.gfxReady) host.framemgrProc();
      const f = host.frame;
      if (!f) return;
      if (c.drag.x !== -1 || c.press.x !== -1 || c.release.x !== -1) f.touchProc();
      // BaseFrame::ProcFrameCount @0x49058
      if (c.procCount < 0) c.procCount = 1;
      else { const was = c.procCount; c.procCount += 1; if (was > 0x3e8) c.procCount = 0; }
      f.process();
    },
    /** GameImpl::draw 0x995a8. Returns the frame's normalized draw list. */
    /** @this {any} */ draw() {
      const g = host.gfx;
      g.reset();
      const c = host.cVar;
      if (!c.gfxReady) c.gfxReady = true;
      const f = host.frame;
      if (!f) host.clearScreen(0xff000000);
      else f.preRender(g);
      if (f) f.paintUi(g);
      if (f) f.postRender(g);
      return g.ops;
    },
    /** GameImpl::clearScreen(color) 0x97ed8. */
    /** @this {any} */ clearScreen(/** @type {any} */ color) {
      const g = host.gfx;
      g.setClip(0, 0, screen.w, screen.h);
      g.setColor(color);
      g.fillRect(0, 0, screen.w, screen.h);
    },
    /** One native frame: advance the synthetic clock by trunc(1000 / applied FPS), update, draw. */
    /** @this {any} */ step() {
      advanceClock(Math.trunc(1000 / host.fps));
      host.update();
      return host.draw();
    },
    /** @this {any} */ pointer(/** @type {any} */ kind, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ flags = 0) {
      const f = host.frame;
      const c = host.cVar;
      if (!f) return;
      if (kind === 'press') {
        if (c.press.x === -1) c.press = { x, y, flags };
        f.ui.notifyTouchPressed(x, y);
      } else if (kind === 'release') {
        if (c.release.x === -1) c.release = { x, y, flags };
        f.ui.notifyTouchReleased(x, y);
        c.dragCount = 0;
      } else if (kind === 'drag') {
        if (c.dragCount > 0) {
          host.touchDragged(x, y);
          f.ui.notifyTouchDragged(x, y);
          if (c.dragCount <= 9) c.dragCount += 1;
        } else c.dragCount += 1;
      } else throw new RangeError(`rop4 framehost: pointer ${kind}`);
    },
    /** BaseFrame::Touch_Dragged 0x48f80 (latches the drag + the drag origin). */
    /** @this {any} */ touchDragged(/** @type {any} */ x, /** @type {any} */ y) {
      const c = host.cVar;
      c.dragFlag = 1;
      if (c.dragStart.x === -1) {
        if (c.dragStart.y === -1) c.dragStart = c.drag.x !== -1 && c.drag.y !== -1 ? { x: c.drag.x, y: c.drag.y } : { x: c.press.x, y: c.press.y };
      }
      c.drag = { x, y };
    },
    /** GameImpl::Touch_InitPressed 0x97d18. */
    /** @this {any} */ touchInitPressed() { host.cVar.press = { x: -1, y: -1, flags: host.cVar.press.flags }; },
    /** GameImpl::Touch_InitTouchAll 0x97d98: the three latches back to -1. */
    /** @this {any} */ touchInitAll() {
      const c = host.cVar;
      c.press = { x: -1, y: -1, flags: c.press.flags };
      c.release = { x: -1, y: -1, flags: c.release.flags };
      c.drag = { x: -1, y: -1 };
      c.dragStart = { x: -1, y: -1 };
    },
    /** @this {any} */ touchIsReleaseState() { return host.cVar.release.x !== -1; }, // @0x97dac: !(~x < 0) = x != -1
    /** @this {any} */ touchIsPressState() { return host.cVar.press.x !== -1; }, // @0x97dd4: the press latch [cVar+0x3c] is armed
    /** GameImpl::Touch_IsInRegion(x, y, rx, ry, rw, rh) 0x97e24: the inclusive rectangle test. */
    /** @this {any} */ touchIsInRegion(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ rx, /** @type {any} */ ry, /** @type {any} */ rw, /** @type {any} */ rh) { return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh; },
    /** @this {any} */ key(/** @type {any} */ kind, /** @type {any} */ code) {
      const f = host.frame;
      if (!f) return;
      if (kind === 'press') f.keyPressed(code);
      else f.keyReleased(code);
    },
  };
}

export function createFrameHost(/** @type {any} */ { data, sprites, images, strings = null, services = {}, factories = {}, screen = { w: 400, h: 240 }, now = null, gfx = null, patchPolicy = null }) {
  let clock = 0;
  /** @type {any} */ const host = {
    uiData: data, sprites, images, strings, screen, services, factories,
    patchPolicy: patchPolicy ?? services.patchPolicy ?? null,
    requests: [],
    efont: createEFont(),
    gfx: gfx ?? new Gfx({ width: screen.w, height: screen.h }),
    text: null,
    frame: null, // cGVar +0x80
    clock: () => clock,
    now: () => (now ? now() : clock),
    cVar: {
      gfxReady: false, // +4
      op: 0, idx: -1, lastIdx: -1, // +5 / +6 / +7
      c8: 0, // +8 (the store frame's "came from" cell, NewLoad @0xba15c)
      f10: 0, slot: 0, // +0x10 (SelSaveSlotFrame::DoSaveSlot: quick-save request), +0x11 (the picked save slot)
      procCount: -1, // +0xc ProcFrameCount
      keyState: -9999, lastKey: -9999, pressTime: 0, lastKeyTime: 0, doublePress: 0, // +0x20 / +0x24 / +0x2c / +0x30 / +0x28
      press: { x: -1, y: -1, flags: 0 }, release: { x: -1, y: -1, flags: 0 }, // +0x3c/+0x40/+0x60, +0x44/+0x48/+0x64
      drag: { x: -1, y: -1 }, dragStart: { x: -1, y: -1 }, dragFlag: 0, // +0x4c/+0x50, +0x54/+0x58, +0x5c
      dragCount: 0, // +0x39
    },
    /** @this {any} */ request(/** @type {any[]} */ ...entry) { host.requests.push(entry); },

    // ---- SoundMgr + FileSystem state -----------------------------------------
    /** cVar +0x12..+0x1c, the 11 option bytes (booted defaults 2,1,1,1,1,1,1,0,2,1,1: FS_Option_All_Setting 0x8cdc4). */
    options: [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1],
    cGVar: { f7d: 0, f0a: 0, f38: 0 }, // the GameImpl static struct cells the frames read / write: +0x7d, +0xa (a GameFrame is alive: set by GameFrame::Init, cleared by Free), +0x38 (0: written once by dynamic_ctor @0x98ba8)
    fps: 30, // SDKConfig::setMaxFPS: dynamic_ctor @0x98b84 sets 40, then the boot option setup applies the speed option (default byte 2 -> 30)
    fs: services.fs ?? null,
    game: services.game ?? null, // GameData seam (frames/gamestart.js documents the calls)
    csv: services.csv ?? null, // CSV row names (frames/newload.js)
    sound: { bgm: 0, paused: 0 }, // [SoundMgr+0x10d] IsLoopSoundBGM @0xc9134, [+0x10e] IsPauseCheck @0xc913c
    dsp: null,
    network: null, // installed below: local answers use the native result boundary
  };
  host.dsp = createDspController(host);
  Object.assign(
    host,
    createAudioAndOptionMethods(host),
    createFrameManagerMethods(host, factories),
    createLoopAndInputMethods(host, screen, (/** @type {any} */ ms) => { clock += ms; }),
  );
  host.text = createText(host.gfx, host.efont);
  host.network = createRoP4Network(host, services.offlineService || null);
  host.pages = services.pages ?? null;
  if (host.pages) {
    host.pages.attach(host);
    host.loadTextChunk = (/** @type {any} */ id) => host.pages.loadTextChunk(id);
    host.freeTextChunk = (/** @type {any} */ id) => host.pages.freeTextChunk(id);
    host.csvLoad = (/** @type {any} */ ids) => ids.map((/** @type {any} */ id) => host.pages.csv(id));
    host.csvFree = (/** @type {any} */ ids) => ids.forEach((/** @type {any} */ id) => host.pages.freeCsv(id));
  }
  return host;
}
