// @ts-check
import { applyRoP4Patch } from './patches/policy.js';

/** GAME-PACK 4 (RoP4) - the per-frame Cursor routines that act on the 0x120-byte cursor block: the draw-side
 *  state machines (`Cursor::DrawCursor 0x5e7d8`, `Cursor::DrawEffect 0x5e6a0`), `Cursor::ProcCursor 0x5f418`
 *  (-> `DoingOkKey 0x5f38c`), `Cursor::PressOkKey 0x5f178`. Pure: the cells are the native bytes; callers inject
 *  the callees the routines reach.
 *
 *  Replayed against the ORIGINAL ARM routines under Unicorn on a real cursor object (Cursor::LoadRes 0x60508 loaded
 *  through the shipped sprite loaders) by tests/rop4-parity-room-cursor.test.js (tools/rop-audit/rop4-cursor-cpu.py ->
 *  tests/fixtures/rop4-parity-room/cursor-frame-vectors.json): the cells, the callee log, the SP_DrawSprite calls and
 *  the RGB565 surface after every step.
 *
 *  What the shipped cursor really draws (the port used to paint the first child of df1876 as a "reticle"):
 *   - the HAND (type 0) and ITEM (type 1, SetItemCursor 0x5f0e4) cursors draw NOTHING (`DrawCursor` has no SP_DrawSprite call
 *     for them: only the idle / motion frame counters advance; the held item's icon is GameFrame::PostRender's
 *     Item::DrawItemIcon 0x96508);
 *   - the FOOT cursor (type 2: the arrow ChangeFootCursor 0x5e2e8 puts up at an armed map edge) draws its sprite (cell
 *     halfword `[+0x14] == 0x0102`: type 2, sub 1 = PressOkKey's press animation, 0x5e870-0x5e87c; slot 1, action = sub) at
 *     `view + shake + cursor - cur` (0x5e9b0-0x5e9cc) and `ProcCursor` waits for that animation before the edge move;
 *   - the tap RIPPLE (`DrawEffect`, called from GameFrame::PostRender 0x962e8 every frame) draws the effect sprite
 *     (slot 2, action = style `[+0x104]`) at the PARKED point `[+0x106]/[+0x108]` while its frame cell `[+0xfc]` is
 *     >= 0, and ends it (`0xff`) at the sprite's last frame.
 *
 *  env: { maxFrame(slot, action, sub) -> s8 (SpriteMgr::SP_GetMaxFrame 0xc993c over the cursor's slot resource),
 *         drawSprite({ slot, action, dir, frame, x, y }) -> new frame byte | undefined (SP_DrawSprite 0xca4bc),
 *         onOkKey(id) (EventMgr::OnEventMsgOkKey 0x8a428), onMoveEdge(dir) (EventMgr::OnMsgMoveEdge 0x897d4),
 *         checkObject() (Cursor::CheckObject 0x5ea0c), okCounter { get(), set(v) } (gd+0x192d),
 *         mission(id, v) (GameData::SetMissionSwitch 0x92a48) }
 */
import { CUR4, cu8, cs8, cu16, cw8, cw16, setCursorMot4 } from './cursor-move.js';

/**
 * @param {any} v
 * @returns {any}
 */
const S8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
/**
 * @param {any} v
 * @returns {any}
 */
const S16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;

/** Frame-counter cell of a sprite slot: `[cursor + 0x48 * slot + 0x6c]` (slot 2 = the effect, `+0xfc`). */
/**
 * @param {any} slot
 * @returns {any}
 */
export const cursorFrameCell4 = (slot) => 0x6c + 0x48 * slot;
/** The slot a cursor type draws / counts with (`subeq r6,r3,#1` 0x5e830: type 1 (item) and type 2 (foot) share slot 1). */
/**
 * @param {any} type
 * @returns {any}
 */
export const cursorSlot4 = (type) => (type === 2 ? 1 : type & 0xff);

/** `Cursor::DoingOkKey 0x5f38c`. */
/**
 * @param {any} c
 * @param {any} env
 * @returns {any}
 */
export function doingOkKey4(c, env) {
  if (cu8(c, CUR4.gate) !== 0x64) { // GetCurCanMoveEdge 0x5e5b8: [+0x22] != 100
    // ChangeMapCursorDir 0x5f358: OnMsgMoveEdge(s8 [+0x22]) unless the gate reads 100
    env.onMoveEdge(cs8(c, CUR4.gate));
  } else {
    const evt = cu16(c, CUR4.evt);
    if (S16(evt) !== -1) env.onOkKey(evt & 0xff); // 0x5f3a8-0x5f3c8
  }
  setCursorMot4(c, 0x64, 0, 0);
  cw8(c, CUR4.latch, 0);
}

/** `Cursor::ProcCursor 0x5f418`: the OK press dispatches from here, one `GameFrame::Process` after PressOkKey. */
/**
 * @param {any} c
 * @param {any} env
 * @returns {any}
 */
export function procCursor4(c, env) {
  const type = cu8(c, CUR4.type);
  if (S8(type) === 1) { // 0x5f470: the foot cursor dispatches as soon as its press latch is armed
    if (cu8(c, CUR4.mot) === 1) doingOkKey4(c, env);
    return;
  }
  if (cu8(c, CUR4.mot) !== 1) return; // 0x5f450
  if (type !== 2) { doingOkKey4(c, env); return; } // 0x5f45c -> 0x5f464
  // the FOOT cursor (type 2): wait until its press animation (sprite slot 1, action = sub, sub = [+0x16]) reached its last frame
  const maxf = env.maxFrame(1, cu8(c, CUR4.mot), cs8(c, CUR4.motB)); // 0x5f4a8
  if (cs8(c, cursorFrameCell4(1)) >= S8(maxf)) doingOkKey4(c, env); // 0x5f4b8 bge -> 0x5f464
}

/** `Cursor::PressOkKey 0x5f178`. */
/**
 * @param {any} c
 * @param {any} env
 * @returns {any}
 */
export function pressOkKey4(c, env) {
  if (cu8(c, CUR4.latch) !== 0) return; // 0x5f190
  const n = (env.okCounter.get() + 1) & 0xff; // gd+0x192d 0x5f198-0x5f1bc
  if (S8(n) > 0x63) { env.okCounter.set(0x64); env.mission(9, 1); } else env.okCounter.set(n);
  env.checkObject(); // 0x5f1c8
  setCursorMot4(c, 0x64, 1, 0); // 0x5f1dc
  cw8(c, CUR4.latch, 1);
  if (cu8(c, CUR4.type) <= 1) { // 0x5f1f0 bls
    cw8(c, 0xfc, 0);
    cw16(c, 0x106, cu16(c, CUR4.x));
    cw16(c, 0x108, cu16(c, CUR4.y));
    cw8(c, 0x104, cu8(c, CUR4.style) === 0 ? 0 : 1);
  }
}

/** `Cursor::DrawCursor 0x5e7d8` (called from Map::DrawMap 0xaa70c): the foot cursor's press sprite + the frame counters.
 *  `fx` = the camera cells (shakeX / shakeY / viewX / viewY / curX / curY). */
/**
 * @param {any} c
 * @param {any} fx
 * @param {any} env
 * @returns {any}
 */
export function drawCursor4(c, fx, env) {
  if (cu8(c, CUR4.draw) === 0) return; // 0x5e7f4
  const type = cu8(c, CUR4.type);
  const sub = cu8(c, CUR4.mot);
  const dir = cu8(c, CUR4.motB);
  const slot = cursorSlot4(type);
  let r8 = sub;
  if (type !== 2 && cu8(c, CUR4.style) !== 0) r8 = (sub + 4) & 0xff; // 0x5e860-0x5e86c
  if (cu16(c, CUR4.type) === 0x102) { // foot cursor, press animation: type 2, sub 1 (0x5e870-0x5e87c)
    const x = S16(S16(fx.viewX) + S8(fx.shakeX) + S16(cu16(c, CUR4.x)) - S16(fx.curX));
    const y = S16(S16(fx.viewY) + S8(fx.shakeY) + S16(cu16(c, CUR4.y)) - S16(fx.curY));
    const cell = cursorFrameCell4(slot);
    const frame = env.drawSprite({ slot, action: S8(r8), dir: S8(dir), frame: cs8(c, cell), x, y });
    if (frame !== undefined) cw8(c, cell, frame);
  }
  if (cu8(c, CUR4.mot) === 3) { // 0x5e888: the end motion returns to the idle motion at its last frame
    const maxf = env.maxFrame(slot, 3, cs8(c, CUR4.motB)); // 0x5e900
    if (!(cs8(c, cursorFrameCell4(slot)) < S8(maxf))) setCursorMot4(c, 0x64, 0, 0); // 0x5e914-0x5e928
  }
  // 0x5e890: type 2, or the plain sub-2 motion, animates at half rate ([+0x28] toggles, odd draws skip the advance)
  if (cu8(c, CUR4.type) === 2 || (r8 & 0xff) === 2) {
    const t = (cu8(c, 0x28) + 1) & 0xff;
    cw8(c, 0x28, t);
    if (t & 1) return;
  }
  const cell = cursorFrameCell4(slot);
  if (cell < c.length) c[cell] = (c[cell] + 1) & 0xff; // 0x5e8b4-0x5e8d0
}

/** `Cursor::DrawEffect 0x5e6a0` (GameFrame::PostRender 0x962e8): the tap ripple at the parked point. `mapCur` = the camera
 *  position the last Map::DrawMapImg stored (`[map+0x7c/+0x7e]` 0xa9320/0xa932c); `effectLoaded` = `[cursor+0xd0] != 0`. */
/**
 * @param {any} c
 * @param {any} fx
 * @param {any} mapCur
 * @param {any} env
 * @param {any} effectLoaded
 * @param {any} opts
 * @returns {any}
 */
export function drawEffect4(c, fx, mapCur, env, effectLoaded = true, opts = {}) {
  if (!effectLoaded) return; // 0x5e6f8
  if (cs8(c, 0xfc) < 0) return; // 0x5e700
  const x = S16(S16(cu16(c, 0x106)) + S16(fx.viewX) + S8(fx.shakeX) - S16(mapCur.x));
  const y = S16(S16(cu16(c, 0x108)) + S16(fx.viewY) + S8(fx.shakeY) - S16(mapCur.y));
  const action = S8(cu8(c, 0x104));
  const frame = env.drawSprite({ slot: 2, action, dir: 0, frame: cs8(c, 0xfc), x, y });
  if (frame !== undefined) cw8(c, 0xfc, frame);
  cw8(c, 0xfc, (cu8(c, 0xfc) + 1) & 0xff); // 0x5e78c
  const motB = cs8(c, CUR4.motB);
  const subDir = motB !== 0 && applyRoP4Patch(opts?.patchPolicy ?? env?.patchPolicy, 'ROP4-B09', 'cursor.drawEffectDir', { action, motB }) ? 0 : motB;
  const maxf = env.maxFrame(2, S8(cu8(c, 0x104)), subDir); // 0x5e7b0
  if (cs8(c, 0xfc) >= S8(maxf)) cw8(c, 0xfc, 0xff); // 0x5e7bc-0x5e7c4
}
