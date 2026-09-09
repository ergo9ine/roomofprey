/** [P3-S21-V02] The acquisition-popup arrow blinks on the ONE global MainFrame word.
 *
 *  Native: EventMgr_drawDnArrow @0x42204 reads MainFrame_Get()[0] at
 *  @0x42214-@0x4221c, computes the signed remainder 10 at @0x42220-@0x42238 and
 *  draws GUI17/18 only while remainder <= 4 (@0x4223c-@0x42244). MainFrame_Process
 *  @0x6e4d8 increments that word every timer frame (@0x6e4e8 compares the OLD
 *  count with 1000, @0x6e4ec-@0x6e4f0 increments, @0x6e4fc-@0x6e504 writes 0
 *  only for old > 1000, so the cycle includes 1000,1001,0). A popup held across
 *  the wrap therefore shows a 7-frame visible run (1000,1001,0,1,2,3,4).
 *
 *  The test drives the production rop3Pump/rop3GameSlice popup arm over the
 *  shipped scene-0 opening (first choice -> profile 10 acquisition, op102) and
 *  records the frameNo the production paintAcquisition call receives.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { sliceHost, driveSession } from './helpers/rop3-s21-r2-host.js';
import { appFunctions } from './helpers/rop3-s21-r2-source.js';

test('S21-V02: the popup arrow follows the shared MainFrame word through the 1001->0 wrap', async () => {
  const frames = [];
  const h = await sliceHost({
    scene: 0,
    ctxExtra: {
      rop3Content: null,
      getRoP3ItemName: 0, getCharName: 0, getKeywordSubect: 0, getProfileSubect: 0,
    },
  });
  vm.runInContext(appFunctions(['rop3MainFrameWord']), h.c);
  const s = h.s;
  s.dialogueRevealProbe = () => true;
  s.dialogueRevealStep = () => {};
  driveSession(s, (x) => x.wait === 'popup' && x.popup !== null);
  // The shipped first choice's profile-10 acquisition notice.
  assert.equal(s.popup?.type, 3);
  assert.equal(s.popup?.profileId, 10);
  h.c.rop3.paintAcquisition = (p, names, options = {}) => { frames.push(options.frameNo); return null; };
  s._mainFrameCount = 999; // the next MainFrame_Process produces 1000
  let ts = 1000;
  for (let i = 0; i < 12; i += 1) { ts += 50; await h.pump(ts); }
  assert.deepEqual(frames.slice(0, 8), [1000, 1001, 0, 1, 2, 3, 4, 5],
    'EventMgr_drawDnArrow reads the shared MainFrame word, including the 1001->0 wrap');
  const visible = frames.map((f) => Number.isFinite(f) && (Math.trunc(f) % 10) <= 4);
  let best = 0; let run = 0;
  for (const v of visible) { run = v ? run + 1 : 0; best = Math.max(best, run); }
  assert.equal(best, 7, 'the wrap yields the native 7-frame visible run (350 ms)');
});
