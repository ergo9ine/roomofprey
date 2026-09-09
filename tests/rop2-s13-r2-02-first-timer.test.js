/** S13-R2-02: MainFrame_ShowNotify @0x5c048 runs the element show callback and
 *  then MyTimer_setTimer @0x68c04, which arms the FIRST resumed callback with a
 *  10 ms delay (CUSTOM_extSetTimer r2=10 @0x68c34..0x68c44) before @0x68c50
 *  selects the 50 ms period for the following re-arms; timerLoop @0x80a48
 *  admits a timer when now+10 > deadline (@0x80a98..0x80aa8). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHost, pumpAt, drive } from './helpers/rop2-s13-r2-host.js';

test('S13-R2-02: the first frame after ShowNotify is armed with the 10 ms MyTimer_setTimer delay (@0x68c34..0x68c44), then 50 ms', async () => {
  const h = await makeHost(4);
  h.setNow(1000);
  await h.mount();
  await drive(h, [[1000], [1050], [1100]]);
  h.setNow(1120);
  h.onHide();
  h.setNow(2000);
  h.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  const admitted = await h.sandbox.rop2FrameOwnerOnce(2000);
  assert.equal(admitted, false, 'resumed host frame at arm ms is not admitted');
  assert.equal(h.sandbox.rop2FrameDue, 2010, 'first callback deadline = show + 10 ms');
  assert.equal(h.sandbox.getRoP2FrameSliceMs(), 50, 'the following cadence is the forced 50 ms period');
  const slicesBefore = h.getMini().slices;
  const clockBefore = h.getMini().clockMs;
  await pumpAt(h, 2001); // now+10 > 2010: timerLoop @0x80a98 admits it
  assert.equal(h.getMini().slices, slicesBefore + 1, 'the first resumed frame is eligible 1 ms after the show');
  assert.equal(h.getMini().clockMs - clockBefore, 1, 'its interval is sampled from the show instant');
  assert.ok(h.sandbox.rop2FrameDue >= 2001 + 10, 'the next timer is the ordinary re-arm');
});
