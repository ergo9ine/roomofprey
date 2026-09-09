/** S22-11: QuikSave_Render consumes the pending point AFTER ProcessSave.
 *
 *  QuikSave_OnMsgOpen @0x45b08 installs MainFrame_ElementPointXY, so a tap
 *  during the saving frame is stored by MainFrame_setTouchPoint @0x5be18.
 *  QuikSave_Render @0x465e4 runs SysMenu_ProcessSave @0x465f0 FIRST and only
 *  then tests MainFrame_isTouchState @0x46654 and tail-calls
 *  QuikSave_checkTouchPoint @0x45a78 (OK/key -5). QuikSave_KeyPressed @0x45a8c
 *  acknowledges when the NOW-CURRENT step is 1, so a press received while the
 *  state was 2 acknowledges the completion frame it produced — no extra tap.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { bootRoP2Host } from './helpers/rop2-s22-host.js';

const host = await bootRoP2Host();

test('S22-11 a tap during the saving frame acknowledges the completed save frame', async () => {
  await host.startRunToIdle();
  assert.equal(host.dataset().rop2State, 'idle', 'room-idle GameFrame');

  host.key('0'); // GameFrame_KeyProc '0' -> QuikSave_OnMsgOpen(0): step 3
  await host.pump(1); // one QuikSave_Render: ProcessSave 3 -> 2 (저장중)
  assert.equal(JSON.parse(host.dataset().rop2WorldSave).step, 2, 'the saving frame is showing');
  assert.equal(host.dataset().rop2QuicksaveAck, undefined, 'not acknowledged yet');

  // Press anywhere before the next frame: the point is stored, not gated.
  host.pointer(100, 200);
  assert.equal(host.dataset().rop2SoftkeyTap, '100,200:quicksave:touch-pending',
    'the press is parked through ElementPointXY');
  assert.equal(JSON.parse(host.dataset().rop2WorldSave).step, 2, 'still the saving frame');

  // Next frame: ProcessSave 2 -> 1 + save, THEN the pending point acks step 1.
  await host.pump(1);
  assert.equal(host.dataset().rop2QuicksaveAck, '1',
    'the stored touch acknowledged the newly completed save (QuikSave_KeyPressed @0x45a8c)');
  assert.equal(host.dataset().rop2WorldSave, 'idle', 'the completion popup closed on that same frame');
  assert.equal(host.dataset().rop2Quicksave, 'saved', 'the deferred GameData_SaveGame write ran');
});
