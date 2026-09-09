/** S04-05 (round 2) — an input-only repaint (the OK-to-reveal continuation)
 *  must not advance ParticleOnIdle, and every REAL draw samples the actual
 *  clock instead of a frame-period constant.
 *
 *  Native: EventMgr_keyPressedInTextBox @0x48c0c handles the OK key. While the
 *  box is still typing, @0x48c88 `ldr r3,[r4,#0x9c]` / @0x48c8c
 *  `str r3,[r4,#0x98]` jumps the reveal cursor and @0x48c90 returns — no
 *  Render call. MainFrame_KeyPressed @0x6da88 only forwards the key to the
 *  active element (@0x6daa4 pop). ParticleOnIdle @0x85a78 reads
 *  MC_knlCurrentTime @0x85f40 at each REAL draw and subtracts the set's stored
 *  stamp (@0x85f50-@0x85f5c), so the draw that shows the revealed text is the
 *  NEXT timer frame and the key press itself charges nothing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { STAGED, SKIP_NATIVE, word, bootPack3, scene1TitleDone, inspectHotspot10 } from './helpers/rop3-s04-boot.js';
import { createRoP3RepaintHost } from './helpers/rop3-s04-host-repaint.js';
import * as W3 from '../src/game/rop3/world3.js';

test('S04-05 native words: the OK reveal arm only mutates the text cursor', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x48c88), 0xe594309c, 'EventMgr_keyPressedInTextBox @0x48c88 ldr r3,[r4,#0x9c] (page end)');
  assert.equal(word(0x48c8c), 0xe5843098, 'EventMgr_keyPressedInTextBox @0x48c8c str r3,[r4,#0x98] (reveal cursor)');
  assert.equal(word(0x48c90), 0xe8bd8070, 'EventMgr_keyPressedInTextBox @0x48c90 pop {r4,r5,r6,pc}: no Render');
  assert.equal(word(0x6daa4), 0xe8bd8010, 'MainFrame_KeyPressed @0x6daa4 returns after the element forward');
  assert.equal(word(0x85f40), 0xeb003667, 'ParticleOnIdle @0x85f40 bl MC_knlCurrentTime (real clock at every draw)');
});

test('S04-05 the production OK-to-reveal repaint charges no particle ms; the next timed frame charges its own wall ms', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  const host = createRoP3RepaintHost(boot);
  const live = S.dialogue;
  const text = live.rawText;
  const shape = { mode: live.mode ?? 0, opcode: live.opcode ?? null, battleFace: live.battleFace === true, charId: live.charId ?? null };
  // The pump's held-box arm (no counted dwell): one EventMgr_Render per paint,
  // no tick; the first paint after the dispatch is not a held walk.
  const stamp = () => Buffer.from(S._parSets[0].set.hdr.subarray(0x38, 0x40)).readBigInt64LE();
  const heldFrame = (ms) => host.rop3PaintRoomAndDialogue(text, { ...shape, elapsedMs: ms });
  await heldFrame(52);
  await heldFrame(52); // the first HELD EventMgr_Render (ParticleOnIdle stores its stamp)
  const before = { clock: S._particleClockMs, stamp: stamp(), cam: W3.rop3WorldView(S.world3).camX };
  const key = host.rop3AdvanceDialogueTap();
  assert.equal(key, 'reveal', 'the first OK over a typing box is the @0x48c88 reveal, not a page turn/close');
  await host.rop3RepaintAfterTap(); // the host continuation the review flagged
  assert.equal(S._particleClockMs - before.clock, 0,
    'the reveal repaint is input-only: ParticleOnIdle gets no frame period (@0x48c90 has no Render)');
  assert.equal(stamp(), before.stamp, 'the par set keeps the stamp ParticleOnIdle wrote on the last real draw');
  assert.equal(W3.rop3WorldView(S.world3).camX, before.cam, 'the reveal repaint runs no Map_procMovingCamera (@0x4c018)');
  const mfBefore = S._mainFrameCount;
  await heldFrame(52); // the NEXT real EventMgr_Render frame
  assert.equal(S._particleClockMs - before.clock, 52,
    'exactly one 52 ms frame is charged (base: 50 for the key + 52 for the frame = 102)');
  assert.equal(S._mainFrameCount - mfBefore, 1, 'the next timed frame is one MainFrame_Process (@0x6e4d8)');
  assert.equal(stamp(), BigInt(S._particleClockMs), 'ParticleOnIdle @0x85f5c stores the real clock it read (@0x85f40)');
});

test('S04-05 a wired wall clock anchors every real draw, not the passed frame constant', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  let now = 1000;
  S.setParticleWallClock(() => now); // the seam the pack-3 host wires (startRoP3)
  S.tick(52); // first sample: anchors at 1000, +0
  const c0 = S._particleClockMs;
  now = 1052;
  S.tick(999); // a wrong frame constant must not decide the clock
  assert.equal(S._particleClockMs - c0, 52, 'MC_knlCurrentTime @0x85f40 is the actual wall delta (52 ms)');
  now = 1069;
  S.reanchorParticleWallClock(); // GameFrame_ShowNotify: the hidden/resume gap is never charged
  now = 1085;
  S.tick(999);
  assert.equal(S._particleClockMs - c0, 52 + 16, 'after a re-anchor only the visible 16 ms is charged');
});
