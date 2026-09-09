/** S02-V01 / S02-REVIEW2-01: QuikSave completion presentation survives room repaints.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - QuikSave_Render @0x465e4:
 *     0x465f0: bl SysMenu_ProcessSave @0x46514 (step 2 -> 1, writes save, sets T_SYS[15] popup)
 *     0x46674: bl GameFrame_Render @0x45850 (renders room underlay)
 *     0x46648: bl MenuFrame_DrawFrame @0x62520 (draws popup frame)
 *     0x46650: bl MenuFrame_drawPopupOnlyMsg @0x62f58 (draws completion message)
 *     0x46654: bl MainFrame_isTouchState @0x5bf60 (checks touch AFTER room and popup draw)
 *     0x46670: b QuikSave_checkTouchPoint @0x45a78
 *   - QuikSave_checkTouchPoint @0x45a78:
 *     0x45a7c: mvn r0, #4 (-5 OK key)
 *     0x45a80: bl MainFrame_KeyPressed @0x5b834 -> QuikSave_KeyPressed @0x45a8c
 *     0x45a88: b MainFrame_initTouchPoint @0x5be94
 *   - QuikSave_KeyPressed @0x45a8c:
 *     0x45ad4: b MenuFrame_keyPressPopupMsg @0x614b4
 *     0x45ad8: bl GameFrame_SetElementFunc @0x432f4
 *
 *  The completion frame always ends with T_SYS[15] over the room, including when
 *  a tap parked during the saving frame acknowledges it. In the port, when an
 *  animated room repaint runs during the completion callback (rop2RepaintAfterTap /
 *  rop2RepaintChain), it clears the canvas and redraws the room. The retained
 *  completion presentation must survive through every room repaint of the callback
 *  and only expire on the next callback or new save, so the presented screen
 *  faithfully displays T_SYS[15] over the room on both animation phases.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { bootRoP2Host } from './helpers/rop2-s22-host.js';

const host = await bootRoP2Host();
const visual = [];
let frame = 0;

host.canvas.dataset = new Proxy(host.canvas.dataset, {
  set(target, key, value) {
    if (key === 'rop2WorldSavePaint') {
      visual.push({ frame, operation: 'popup', id: JSON.parse(value).id });
    }
    target[key] = value;
    return true;
  },
});

const context = host.canvas.context2d;
const originalFill = context.fillRect.bind(context);
context.fillRect = (...args) => {
  if (args[0] === 0 && args[1] === 0 && args[2] === 240 && args[3] === 400) {
    visual.push({ frame, operation: 'clear' });
  }
  originalFill(...args);
};

const pump = async () => {
  frame += 1;
  await host.pump(1);
};

function getPresentedId(frameNum) {
  const v = visual.filter((e) => e.frame === frameNum);
  const popupIndex = v.findLastIndex((e) => e.operation === 'popup');
  const clearIndex = v.findLastIndex((e) => e.operation === 'clear');
  return popupIndex >= 0 && (clearIndex < 0 || popupIndex > clearIndex) ? v[popupIndex].id : null;
}

test('S02-V01 / S02-REVIEW2-01: retained quicksave completion popup survives room animation repaint across phases', async () => {
  await host.startRunToIdle();
  assert.equal(host.dataset().rop2State, 'idle');
  visual.length = 0;

  // --- Phase 0 (room animation clear occurs on saving frame) ---
  // Frame 1: saving frame (step 2, T_SYS[14] "저장중")
  host.key('0');
  await pump();
  assert.equal(JSON.parse(host.dataset().rop2WorldSave).step, 2);
  assert.equal(JSON.parse(host.dataset().rop2WorldSave).id, 14);

  // Park tap during saving frame
  host.pointer(100, 200);

  // Frame 2: completion frame (save written, touch acked, T_SYS[15] "저장완료")
  await pump();
  assert.equal(host.dataset().rop2WorldSave, 'idle', 'live modal closed to idle');
  assert.equal(getPresentedId(2), 15, 'Phase 0 completion frame presents T_SYS[15]');

  // Frame 3: post-completion idle frame (popup must expire and not paint)
  await pump();
  assert.equal(getPresentedId(3), null, 'Phase 0 post-completion frame paints no popup');

  // --- Phase 1 (room animation clear occurs on completion frame) ---
  // Frame 4: saving frame (step 2, T_SYS[14] "저장중")
  host.key('0');
  await pump();
  assert.equal(JSON.parse(host.dataset().rop2WorldSave).step, 2);
  assert.equal(JSON.parse(host.dataset().rop2WorldSave).id, 14);

  // Park tap during saving frame
  host.pointer(100, 200);

  // Frame 5: completion frame with room repaint clear
  await pump();
  assert.equal(host.dataset().rop2WorldSave, 'idle', 'live modal closed to idle');

  const v5 = visual.filter((e) => e.frame === 5);
  const clear5Index = v5.findLastIndex((e) => e.operation === 'clear');
  const popup5Index = v5.findLastIndex((e) => e.operation === 'popup');
  assert.ok(clear5Index >= 0, 'Phase 1 completion frame triggers room repaint clear');
  assert.ok(popup5Index > clear5Index, 'Phase 1 completion popup repainted after room clear');
  assert.equal(getPresentedId(5), 15, 'Phase 1 completion frame presents T_SYS[15]');

  // Frame 6: post-completion idle frame
  await pump();
  assert.equal(getPresentedId(6), null, 'Phase 1 post-completion frame paints no popup');

  const presentedSequence = [1, 2, 3, 4, 5].map(getPresentedId);
  assert.deepEqual(presentedSequence, [14, 15, null, 14, 15], 'presented popup sequence across both save phases');
});
