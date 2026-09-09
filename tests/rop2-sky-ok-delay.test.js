/** S04-02 — OK/tap must not cut an op10 delay while the op25 sky is loaded.
 *
 * NATIVE EventMgr_KeyPressed @0x3d29c:
 *   - key head gate @0x3d2d0-0x3d358: [ev+0x4e0] (sky loaded) != 0 and
 *     [ev+0x4e1] (phase) <= 2 -> return, so phases 0-2 swallow EVERY key;
 *   - menu OK arm: MenuFrame_isOkKey @0x6132c accepts -5/0x35, then
 *     @0x3d3f8 `ldr r3,[ev,#4]` (a running op10 delay), `cmp #0; ble ret`;
 *     @0x3d404 `ldrb r3,[ev,#0x4e0]; cmp #0; bne ret` — the delay counter is
 *     zeroed (`str r3,[ev,#4]` @0x3d410) ONLY when the sky flag is 0.
 * A tap posts the same OK (EventMgr_checkTouchPoint @0x39b74), so every host
 * arm funnels into `RoP2GameSession.cutDelay()`.
 *
 * The port used to zero the delay unconditionally; the VM now refuses while
 * `rop2SkyIgnoresHash(this.sky)` (the same loaded flag the '#' arm uses).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';

const op = (opcode, operands = []) => ({ opcode, operands: Uint8Array.from(operands), offset: 0 });

function sessionWith(instructions) {
  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  s.funcQueue = [{ id: 0, pc: 0, instructions }];
  s.pump();
  return s;
}

test('rop2 op10 delay: OK/tap does not cut it while the op25 sky is loaded (S04-02 @0x3d404)', () => {
  // Control: no sky loaded -> the OK arm zeroes the delay (@0x3d3f8-0x3d410).
  const plain = sessionWith([op(10, [40])]);
  assert.equal(plain.wait, 'delay');
  assert.equal(plain.delayTicks, 40);
  plain.cutDelay();
  assert.equal(plain.delayTicks, 0, 'no sky: the OK arm clears [ev+4]');

  // Real arm: op25(1) loads the sky (EventMgr_loadSkyImg @0x3e288); its four
  // phase walk holds the script until phase 3, then op10 runs while the flag
  // [ev+0x4e0] is still 1.
  const s = sessionWith([op(25, [1]), op(10, [30]), op(25, [0]), op(10, [40])]);
  assert.equal(s.wait, 'screenFx', 'op25(1) parks on the sky walk');
  assert.equal(s.sky.loaded, 1);
  let guard = 0;
  while (s.wait !== 'delay' && guard < 2000) {
    s.tick(50);
    guard += 1;
  }
  assert.equal(s.wait, 'delay', 'the script resumes into op10 after the walk');
  assert.equal(s.sky.loaded, 1, '[ev+0x4e0] stays set until op25(0)');
  assert.equal(s.sky.phase, 3, '[ev+0x4e1] terminal phase');
  assert.equal(s.delayTicks, 30);

  // Phase 3: the OK arm refuses (@0x3d404) — a tap or OK key leaves [ev+4].
  s.cutDelay();
  assert.equal(s.delayTicks, 30, 'sky loaded: the delay is not cut');
  // ... and the delay keeps running one count per event frame (tickMovie
  // case 10 @0x3df9c: `ldr r2,[ev,#4]; sub r2,#1`).
  s.tick(50);
  assert.equal(s.delayTicks, 29, 'the scripted delay still runs down');

  // op25(0) -> EventMgr_freeSkyImg clears the flag; the next op10 is cuttable.
  let guard2 = 0;
  while (!(s.wait === 'delay' && s.sky.loaded === 0) && guard2 < 2000) {
    s.tick(50);
    guard2 += 1;
  }
  assert.equal(s.wait, 'delay', 'second op10 delay reached');
  assert.equal(s.sky.loaded, 0, 'op25(0) cleared [ev+0x4e0]');
  assert.equal(s.delayTicks, 40);
  s.cutDelay();
  assert.equal(s.delayTicks, 0, 'sky freed: the OK arm cuts the delay again');
});
