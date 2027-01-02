// @ts-check
/**
 * Pack-4 `MiniGame` (class at libroomofprey4.arm32 0xac7d8-0xb2c2c, 0x358 bytes): the in-story minigame object
 * `EventMgr::TickEvent 0x8935c` news (op 34) and the per-frame entry points `EventMgr::Process 0x8acd8`
 * (MiniGame_Process), `EventMgr::PreRender 0x8ab48` (MiniGame_Render), `EventMgr::Touch_Proc 0x89124`
 * (MiniGame_checkTouchPoint), `EventMgr::onReleasedComponent 0x86480` (MiniGame::onReleasedComponent).
 *
 * Every routine is ported 1:1 from the shipped ARM words and replayed against them under Unicorn
 * (tools/rop-audit/rop4-minigame-cpu.py -> tests/fixtures/rop4-parity-minigames/*.json,
 * tests/rop4-parity-minigames.test.js): the object is the native flat layout (mem.js), so the whole 0x358-byte
 * object is compared per frame, together with the draw leaves, sounds, RNG calls and verdict calls.
 *
 * The slot table (MiniGame_Initialize 0xb26d0, jump table 0xb2714): idx 0,1 BlockPuzzle, 2,3 MicroScope,
 * 4 DoorBlock, 5,6 Synchro, 7,8,9 KeyPad, 10 Lock.  Physical keys never reach a body: EventMgr::KeyReleased
 * 0x8634c tail-calls MiniGame_KeyProc 0xac7d8 (`bx lr`) and EventMgr::KeyPressed 0x847c8 only feeds the QTE,
 * so every input is a touch (MiniGame_checkTouchPoint 0xb1cf4 inlines the touch zones and calls the
 * KeyProc of the bodies with synthetic key bits).
 *
 * `env` = the platform seam: rand(lo, hi) (UtilMgr::UM_Rand 0xd286c), now() (GameImpl::getAppTime 0x97f68),
 * playSound(id, a, b) (SoundMgr::PlaySound 0xc9574), getSwitchEvent(id) (GameData::GetSwitchEvent 0x90428),
 * finishMiniGame(win) (EventMgr::FinishMiniGame 0x89810), cvar (the _cVar touch latches), inGame (_cGVar+0xa),
 * centre {x, y} (GameFrame +0x84 / +0x88), screen {w, h}, gbm(resId, i), sprites, popup, save.
 */
import { Mem, OBJ_SIZE, s8, s16 } from '../../domain/minigames/memory.js';
import * as block from '../../domain/minigames/block-puzzle.js';
import * as micro from '../../domain/minigames/microscope.js';
import * as door from '../../domain/minigames/door-block.js';
import * as synchro from '../../domain/minigames/synchro.js';
import * as keypad from '../../domain/minigames/keypad.js';
import * as lock from '../../domain/minigames/lock.js';

/** MiniGame_LoadRes 0xb262c: idx -> GbmMergeData resource id (0x870 + n; jump table 0xb264c). */
export const GBM_RES = Object.freeze([0x876, 0x876, 0x87a, 0x87a, 0x878, 0x875, 0x875, 0x877, 0x877, 0x877, 0x879]);

/** Native offsets (`this + n`) shared by the core and the bodies. */
export const O = Object.freeze({
  IDX: 0x0, MODE: 0xc, DONE: 0xd, LATCH: 0xe, GBM: 0x10, POP: 0x18, TLEN: 0x20, TSTART: 0x28, TELAPSED: 0x30, TPAUSED: 0x38,
  POPUP: 0x34c, POPUP_ON: 0x350,
});

export class MiniGame4 {
  /**
   * @param {any} env
   */
  constructor(env) {
    this.env = env;
    this.m = new Mem(OBJ_SIZE);
    this.gbmImgs = null; // GbmMergeData [+0x10] image array (LoadGbmMerGer)
    this.gbmRes = 0;
    this.sp = new Map(); // sprite resource offset -> loaded handle
    this.construct();
  }

  /** MiniGame::MiniGame() 0xb2924. */
  construct() {
    const m = this.m;
    m.b.fill(0);
    m.w32(0x0, 0xffffffff);
    m.w32(0x30, 0xffffffff); m.w32(0x34, 0xffffffff); // strd -1 0xb29fc
    m.w8(0x18, 0xff);
    m.w32(0x20, 0xffffffff); m.w32(0x24, 0xffffffff);
    this.popup = this.env.newPopup ? this.env.newPopup() : null; // BigPopup (0x64 bytes) 0xb2a34
    m.w8(0x350, 0);
  }

  get idx() { return this.m.s16(0); }

  // ---------------------------------------------------------------- SpriteMgr resources (tag_Sprite_Resource, 0x48 bytes)
  /** SpriteMgr::SP_InitAll 0xca9f8: the resource block is zeroed ([+0x44] and the first 0x44 bytes). */
  /**
   * @param {any} off
   * @returns {any}
   */
  spInitAll(off) { this.m.fill(off, 0x48, 0); this.sp.delete(off); }

  /** SpriteMgr::SP_LoadSpriteRes 0xcb094 (loads once: `ldr r5,[r1,#0x44]; cmp r5,#0; bne`). */
  /**
   * @param {any} off
   * @param {any} defId
   * @param {any} imgId
   * @returns {any}
   */
  spLoad(off, defId, imgId) {
    if (this.sp.has(off)) return;
    this.sp.set(off, this.env.spLoad(off, defId, imgId));
  }

  /** SpriteMgr::SP_FreeAll 0xca93c. */
  /**
   * @param {any} off
   * @returns {any}
   */
  spFreeAll(off) { this.sp.delete(off); if (this.env.spFree) this.env.spFree(off); }

  /** SpriteMgr::SP_GetMaxFrame 0xc993c on a loaded resource (0 when the resource is not loaded). */
  /**
   * @param {any} off
   * @param {any} action
   * @param {any} sub
   * @returns {any}
   */
  spMaxFrame(off, action, sub) {
    const h = this.sp.get(off);
    if (!h) return 0;
    return this.env.spMaxFrame(h, action, sub);
  }

  /** SpriteMgr::SP_DrawSprite_Res 0xca404 (frame byte at `frameOff` in the object). */
  /**
   * @param {any[]} args
   * @returns {any}
   */
  spDraw(...args) {
    const [g, off, action, sub, frameOff, x, y, anchor, sA, sB] = args;
    const h = this.sp.get(off);
    if (!h) return;
    const m = this.m;
    const frameRef = { get value() { return m.s8(frameOff); }, set value(v) { m.w8(frameOff, v); } };
    this.env.spDrawRes(g, h, action, sub, frameRef, x, y, anchor, sA, sB);
  }

  /** SpriteMgr::SP_DrawSprite 0xca4bc (plain: no override shorts). */
  /**
   * @param {any[]} args
   * @returns {any}
   */
  spDrawPlain(...args) {
    const [g, off, action, sub, frameOff, x, y, anchor] = args;
    const h = this.sp.get(off);
    if (!h) return;
    const m = this.m;
    const frameRef = { get value() { return m.s8(frameOff); }, set value(v) { m.w8(frameOff, v); } };
    this.env.spDrawPlain(g, h, action, sub, frameRef, x, y, anchor);
  }

  /** The centre cells as native 32-bit ints ([GameFrame+0x84] / [+0x88]). */
  centre32() {
    const c = this.env.centre();
    return { x: c.x | 0, y: c.y | 0 };
  }

  /** The pad centre of the touch arms / KeyPad / DoorBlock renderers: the GameFrame centre in game, else half the screen. */
  padCentre() {
    if (this.env.inGame) return this.centre32();
    const s = this.env.screen;
    return { x: s.w >> 1, y: s.h >> 1 };
  }

  /** The NUL-terminated C string at `off` of the object. */
  /**
   * @param {any} off
   * @returns {any}
   */
  cString(off) {
    const out = [];
    for (let i = off; i < this.m.b.length && this.m.b[i] !== 0; i += 1) out.push(this.m.b[i]);
    return out;
  }

  // ---------------------------------------------------------------- GrpMgr::getGbm 0x9ad80
  /** getGbm(this+0x10, i): null when the merger is not loaded or i is out of [0, count). */
  /**
   * @param {any} i
   * @returns {any}
   */
  gbm(i) {
    if (!this.gbmImgs) return null;
    if (!(i >= 0 && this.gbmImgs.length > i)) return null;
    return this.gbmImgs[i];
  }

  /** The `ldrh [GameFrame+0x84/0x88]` pair the renderers read (sign-extended halves). */
  centre() {
    const c = this.env.centre();
    return { x: s16(c.x), y: s16(c.y) };
  }

  // ---------------------------------------------------------------- Initialize 0xb26d0
  /**
   * @param {any} idx
   * @param {any} str
   * @returns {any}
   */
  initialize(idx, str) {
    const m = this.m;
    const env = this.env;
    m.w8(0xc, env.inGame ? env.inGame : 0); // [this+0xc] = _cGVar[0xa]
    m.w32(0, idx); // MiniGame_SetGameIdx: `str r1,[r0]`
    const i = s16(idx);
    switch (i) {
      case 0: case 1: block.initialize(this); break;
      case 2: case 3: micro.initialize(this); break;
      case 4: door.initialize(this); break;
      case 5: case 6: synchro.initialize(this); break;
      case 7: case 8: keypad.initialize(this, str); break;
      case 9: // 0xb2820: the answer follows the 800 / 801 / 802 switch chain
        if (env.getSwitchEvent(0x320) !== 0) keypad.initialize(this, keypad.SWITCH_ANSWERS[0]);
        else if (env.getSwitchEvent(0x321) !== 0) keypad.initialize(this, keypad.SWITCH_ANSWERS[1]);
        else if (env.getSwitchEvent(0x322) !== 0) keypad.initialize(this, keypad.SWITCH_ANSWERS[2]);
        break;
      case 10: lock.initialize(this, str); break;
      default: break;
    }
    this.loadRes();
    this.setPop(i === 5 ? -1 : 0);
  }

  /** MiniGame_LoadRes 0xb262c: GrpMgr::LoadGbmMerGer(this+0x10, 0x870 + n). */
  loadRes() {
    const i = this.idx;
    if (this.gbmImgs) return; // LoadGbmMerGer: `ldr r3,[r0]; cmp r3,#0; beq load`
    const res = GBM_RES[i];
    this.gbmRes = res;
    this.gbmImgs = this.env.gbmLoad(res);
    this.m.w16(0x14, this.gbmImgs.length); // GbmMergeData [+4] = the image count (the pointer cell [+0] is a host address)
  }

  // ---------------------------------------------------------------- timers
  /** MiniGame_TimerPause 0xafad4. */
  /**
   * @param {any} b
   * @returns {any}
   */
  timerPause(b) {
    const m = this.m;
    const hi = m.s32(0x24);
    if (!(hi > 0)) {
      if (hi !== 0) return;
      if (m.u32(0x20) === 0) return; // `ldr r3,[r0,#0x20]; cmp r3,#0; beq`
    }
    if (m.u8(0x38) === (b ? 1 : 0) && m.u8(0x38) === (b & 0xff)) return;
    const bv = b & 0xff;
    if (m.u8(0x38) === bv) return;
    m.w8(0x38, bv);
    if (bv === 0) {
      const now = this.env.now();
      m.w32(0x2c, 0);
      m.w32(0x28, now);
    } else {
      const now = this.env.now();
      m.w64(0x30, m.s64(0x30) - m.s64(0x28) + /** @type {any} */ (BigInt(now >>> 0)));
    }
  }

  /** MiniGame_TimerSet 0xafb7c. */
  /**
   * @param {any} v
   * @returns {any}
   */
  timerSet(v) {
    const m = this.m;
    m.w64(0x20, v);
    m.w32(0x28, this.env.now());
    m.w32(0x30, 0); m.w32(0x34, 0);
    m.w8(0x38, 0);
    m.w32(0x2c, 0);
    this.timerPause(1);
  }

  /** MiniGame_SetPop 0xafb4c. */
  /**
   * @param {any} p
   * @returns {any}
   */
  setPop(p) {
    const m = this.m;
    if (m.s8(0x18) === s8(p)) return;
    if (s8(p) !== -1) this.timerPause(1);
    m.w8(0x18, p);
  }

  /** MiniGame_SelectPop 0xb092c (the Synchro record popup's answer). */
  /**
   * @param {any} sel
   * @returns {any}
   */
  selectPop(sel) {
    if (sel !== 0) return;
    const m = this.m;
    if (this.popup) this.popup.freePop();
    m.w8(0x48, 0);
    m.w8(0x4b, 0);
    synchro.newGame(this);
    if (this.env.pageSetMiniGameState) this.env.pageSetMiniGameState(0);
    m.w8(0x350, 0);
  }

  /** MiniGame_DrawPopup 0xb0980. */
  /**
   * @param {any} g
   * @returns {any}
   */
  drawPopup(g) {
    if (!this.popup) return;
    this.popup.drawPopup(g);
    const r = this.popup.autoClosePopup();
    if (s8(r) !== -1) this.selectPop(s8(r));
  }

  // ---------------------------------------------------------------- MiniGame::onReleasedComponent 0xafbb8
  /**
   * The HUD back button (UI component 0x13, shown by EventMgr::SetDefBack 0x7f424) gives the game up: unless the
   * EventMgr menu gate [ev+0x7c4] is > 0 (signed byte), SoundMgr::PlaySound(0x656) and FinishMiniGame(false).
   */
  /**
   * @param {any} comp
   * @returns {any}
   */
  onReleasedComponent(comp) {
    if ((comp << 16) >> 16 !== 0x13) return;
    if (s8(this.env.menuGate ? this.env.menuGate() : 0) > 0) return;
    this.env.playSound(0x656, 1, 0);
    this.env.finishMiniGame(0);
  }

  // ---------------------------------------------------------------- Result 0xafc1c
  /** MiniGame_Result(idx, win): latches [this+0xe] once, then EventMgr::FinishMiniGame(win). */
  /**
   * @param {any} idx
   * @param {any} win
   * @returns {any}
   */
  result(idx, win) {
    const m = this.m;
    if (m.u8(0xe) !== 0) return;
    m.w8(0xe, 1);
    this.env.finishMiniGame(win ? 1 : 0);
  }

  // ---------------------------------------------------------------- per-frame
  /** MiniGame_Process 0xb0818. */
  process() {
    switch (this.idx) {
      case 0: case 1: block.process(this); break;
      case 2: case 3: micro.process(this); break;
      case 4: door.process(this); break;
      case 5: case 6: synchro.process(this); break;
      case 7: case 8: case 9: keypad.process(this); break;
      case 10: lock.process(this); break;
      default: break;
    }
  }

  /** MiniGame_Render 0xb1c40. */
  /**
   * @param {any} g
   * @returns {any}
   */
  render(g) {
    switch (this.idx) {
      case 0: case 1: block.render(this, g); break;
      case 2: case 3: micro.render(this, g); break;
      case 4: door.render(this, g); break;
      case 5: case 6: synchro.render(this, g); break;
      case 7: case 8: case 9: keypad.render(this, g); break;
      case 10: lock.render(this, g); break;
      default: break;
    }
  }

  /** MiniGame_Finalize 0xb08b0 (the destructor body). */
  finalize() {
    switch (this.idx) {
      case 2: case 3: micro.finalize(this); break;
      case 4: door.finalize(this); break;
      case 10: lock.finalize(this); break;
      default: break;
    }
  }

  // ---------------------------------------------------------------- touch: MiniGame_checkTouchPoint 0xb1cf4
  checkTouchPoint() {
    const m = this.m;
    if (m.u8(0x350) !== 0) {
      if (!this.popup) return;
      const r = this.popup.touchProc();
      if (s8(r) === -1) return;
      this.selectPop(s8(r));
      return;
    }
    if (m.u8(0xd) !== 0) return;
    switch (this.idx) {
      case 0: case 1: block.touch(this); break;
      case 2: case 3: micro.touch(this); break;
      case 4: door.touch(this); break;
      case 5: case 6: synchro.touch(this); break;
      case 7: case 8: case 9: keypad.touch(this); break;
      case 10: lock.touch(this); break;
      default: break;
    }
  }

  /** The `_cVar` touch cells the zones read (GameImpl::Touch_* 0x97dac..). */
  get touch() { return this.env.touch; }
}
