/** S04-V01 — an asynchronous camera move keeps running behind a held
 *  dialogue box.
 *
 *  Native: EventMgr_Render @0x4bfe4 calls Map_isCameraMoving @0x4c018; a
 *  nonzero result at @0x4c020 branches to @0x4c250, which calls
 *  Map_procMovingCamera @0x76604 and then EventMgr_tickEvent @0x4bed4 — the
 *  held-text BUSY result does not gate the camera step. On arrival
 *  Map_procMovingCamera clears cam+0x7a (@0x7666c), recentres the cursor and
 *  calls curScrCheck. The step belongs to RENDER frames only: an input-only
 *  repaint (EventMgr_keyPressedInTextBox @0x48c88-@0x48c90) replays the last
 *  camera and the next timer frame services the move once.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import * as W3 from '../src/game/rop3/world3.js';
import { createRoP3RepaintHost } from './helpers/rop3-s04-host-repaint.js';
import { STAGED, SKIP_NATIVE, word, bootPack3, scene1TitleDone, inspectHotspot10 } from './helpers/rop3-s04-boot.js';

test('S04-V01 native words: EventMgr_Render handles the moving camera before tickEvent', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x4c018), 0xeb0099bf, 'EventMgr_Render @0x4c018 bl Map_isCameraMoving');
  assert.equal(word(0x4c020), 0x1a00008a, 'EventMgr_Render @0x4c020 bne the moving-camera branch');
  assert.equal(word(0x4c250), 0xeb00a8eb, 'EventMgr_Render @0x4c250 bl Map_procMovingCamera');
  assert.equal(word(0x4c254), 0xeaffff72, 'EventMgr_Render @0x4c254 b EventMgr_tickEvent');
  assert.equal(word(0x7666c), 0xe3a03000, 'Map_procMovingCamera @0x7666c mov r3,#0 (arrival)');
  assert.equal(word(0x76670), 0xe5c2307a, 'Map_procMovingCamera @0x76670 strb r3,[r2,#0x7a] (clears moving)');
});

test('S04-V01 held dialogue keeps Map_procMovingCamera running (@0x4c018/@0x4c250)', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  const view = () => ({ x: W3.rop3WorldView(S.world3).camX, moving: W3.mapIsCameraMoving(S.world3) });
  assert.deepEqual(view(), { x: 20, moving: 1 }, 'op3 target (271,143,speed 5) leaves the camera at Map_initVar X20');
  const xs = [];
  for (let i = 0; i < 4; i += 1) { await boot.renderRoom({ animate: true, elapsedMs: 52 }); xs.push(view()); }
  assert.deepEqual(xs.map((v) => v.x), [20, 30, 40, 40], 'Map_procMovingCamera moves 10 px per held EventMgr_Render');
  assert.deepEqual(xs.map((v) => v.moving), [1, 1, 1, 0], 'arrival clears the moving flag (@0x7666c)');
});

test('S04-V01 an input-only repaint replays the camera; the next timed frame services Map_procMovingCamera', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  const host = createRoP3RepaintHost(boot);
  const live = S.dialogue;
  const shape = { mode: live.mode ?? 0, opcode: live.opcode ?? null, battleFace: live.battleFace === true, charId: live.charId ?? null };
  const view = () => ({ x: W3.rop3WorldView(S.world3).camX, moving: W3.mapIsCameraMoving(S.world3) });
  await host.rop3PaintRoomAndDialogue(live.rawText, { ...shape, elapsedMs: 52 }); // the first paint after the dispatch tick
  assert.deepEqual(view(), { x: 20, moving: 1 }, 'the dispatch frame left the moving camera at X20');
  assert.equal(host.rop3AdvanceDialogueTap(), 'reveal', 'the OK reveals the typing box (@0x48c88), it does not advance the frame');
  await host.rop3RepaintAfterTap();
  assert.deepEqual(view(), { x: 20, moving: 1 },
    'the input-only repaint runs no Map_procMovingCamera (keyPressedInTextBox @0x48c90 has no Render)');
  await host.rop3PaintRoomAndDialogue(live.rawText, { ...shape, elapsedMs: 52 }); // the next timer frame
  assert.deepEqual(view(), { x: 30, moving: 1 }, 'one real EventMgr_Render moves the camera once (base: X40 at the key instant)');
});
