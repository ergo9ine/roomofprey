// @ts-check
/**
 * RoP4 QTE host of the event frame: binds the shipped `QTE` object (src/game/rop4/qte4.js, replayed against libroomofprey4.arm32
 * under Unicorn by tests/rop4-parity-qte.test.js) to an EventMgrUi (src/ui/rop4/eventmgr.js), with the same call sites the native
 * EventMgr has:
 *   op 38 (case 0x8b6e4): StopSkip 0x7e72c, `new QTE(view x, y, w, h)` 0xc5788 (the camera view struct `+0xa / +0xc / +0xe / +0x10`),
 *     QTE::init 0xc55cc with the six operand bytes (x%, y%, kind, aux, da, db), `[em+0xba] := 1`;
 *   EventMgr::Process 0x8acd8 (GameImpl::update): QTE::proc 0xc5560 then getProcEvtNum 0xc49d0; a finished prompt (low byte != 0xff)
 *     resumes the game timer (GameData::TimerPause(1) 0x8ad7c), FreeQTE 0x8482c and dispatches CheckAndDoEvent(-1, event);
 *   EventMgr::Touch_Proc 0x89124: QTE::Touch_Proc 0xc5154; EventMgr::KeyPressed 0x847c8: QTE::keyPressed 0xc5068 (not while the skip
 *     flag is up); EventMgr::PostRender 0x8a464: QTE::draw 0xc4a7c.
 *
 * `em.sinks`: rand(lo, hi) (UtilMgr::UM_Rand), timerPaused() (GameData +0x18b8), timerPause(b) (GameData::TimerPause 0x91cd8).
 */
import { Qte4 } from '../../application/qte.js';
import { Mem } from '../../domain/minigames/memory.js';
import { spriteResource, spDrawEff, spMaxFrame } from '../render/ui-sprite.js';

/** The EventMgr::KeyPressed masks (SDKCanvas::translateCode 0xe4bb4: wipi code -> mask): digits 0x80 << d, the direction keys, OK. */
export const QTE_KEYS = Object.freeze({
  up: 0x1, down: 0x2, left: 0x4, right: 0x8, ok: 0x10, star: 0x20000, pound: 0x40000,
  digit: (/** @type {any} */ d) => 0x80 << d,
});

export function createQteHost(/** @type {any} */ em) {
  /** @type {any} */ let q = null;
  const gameData = new Mem(0x2000);
  const frameRect = () => { // GameFrame +0x7c / +0x80 / +0x8c / +0x90 (GameFrame::InitValue @0x968c8)
    const lcd = em.lcd;
    return { x: 0, y: 0, w: lcd.w - 0x28, h: lcd.h };
  };
  const cVar = () => em.frame.host.cVar;
  const sinks = () => em.sinks ?? {};
  const env = {
    /** @this {any} */ get touch() { return cVar(); },
    patchPolicy: em.patchPolicy ?? null,
    gameData,
    rand: (/** @type {any} */ lo, /** @type {any} */ hi) => (sinks().rand ? sinks().rand(lo, hi) : lo),
    frameRect,
    timerPause: (/** @type {any} */ b) => sinks().timerPause?.(b & 0xff),
    spLoad: (/** @type {any} */ _off, /** @type {any} */ defId, /** @type {any} */ imgId) => spriteResource(em.env.def(defId), imgId),
    spFree: () => {},
    spMaxFrame: (/** @type {any} */ h, /** @type {any} */ action, /** @type {any} */ sub) => spMaxFrame(h.def, action, sub),
    spDrawRes: (/** @type {any[]} */ ...args) => {
      const [g, h, action, sub, frameRef, x, y, _anchor, sA, sB] = args;
      spDrawEff(g, h.def, (/** @type {any} */ child, /** @type {any} */ idx) => em.env.container(h.containers[child], idx), action, sub, frameRef, x, y, sA, sB, false);
    },
    touchIsPressState: () => cVar().press.x >= 0,
    touchIsReleaseState: () => cVar().release.x >= 0,
    touchInitAll: () => em.frame.host.touchInitAll(),
  };
  return {
    /** @this {any} */ get active() { return q !== null; },
    /** @this {any} */ get obj() { return q; },
    /** The op 38 case 0x8b6e4 (`tok` = the six operand bytes, signed on use). */
    /** @this {any} */ start(/** @type {any} */ tok) {
      em.skipping = false; // StopSkip @0x7e72c
      const v = em.view;
      q = new Qte4(env, v.viewX, v.viewY, v.viewW, v.viewH);
      const s8 = (/** @type {any} */ n) => ((n & 0xff) << 24) >> 24;
      q.init(s8(tok[0]), s8(tok[1]), s8(tok[2]), s8(tok[3]), s8(tok[4]), s8(tok[5]));
    },
    /** EventMgr::Process 0x8acd8, the QTE arm: returns { win, event } when the prompt finished, else null. */
    /** @this {any} */ process() {
      if (q === null) return null;
      gameData.w8(0x18b8, sinks().timerPaused?.() ? 1 : 0);
      const ret = q.proc() & 0xff;
      const event = q.getProcEvtNum();
      if (ret === 0xff) return null;
      sinks().timerPause?.(1); // @0x8ad7c: GameData::TimerPause(1)
      q.free(); // FreeQTE @0x8482c
      q = null;
      return { win: ret !== 0, event };
    },
    /** FreeQTE 0x8482c without a verdict (the DrawTimer DUR arm 0x92908): ~QTE 0xc5720 + delete, [em+0xba] := 0 / [em+0xbc] := 0. */
    /** @this {any} */ release() {
      if (q === null) return false;
      q.free();
      q = null;
      return true;
    },
    /** EventMgr::Touch_Proc 0x89124 -> QTE::Touch_Proc 0xc5154 (it clears the latches itself). */
    /** @this {any} */ touchProc() { if (q !== null) q.touchProc(); },
    /** EventMgr::KeyPressed 0x847c8. */
    /** @this {any} */ keyPressed(/** @type {any} */ key) { if (q !== null && !em.skipping) q.keyPressed(key); },
    /** EventMgr::PostRender: QTE::draw 0xc4a7c. */
    /** @this {any} */ draw(/** @type {any} */ g) { if (q !== null) q.draw(g); },
  };
}
