/** Native game-over draw snapshot and phase boundary verification (S17-03).
 *
 * Native binary: `.analysis/rop3/native/guest3.arm32`
 * Function: EventMgr_drawGameOver @0x442a8
 *  - 0x44368-0x443a0: draws state 0 (alpha 100 - 20*counter) BEFORE counter
 *    increment at 0x44328-0x4433c (yields 3 fade-in frames: 100, 80, 60).
 *  - 0x444a4: draws state 1 sprite cell BEFORE storing return+1 at 0x444a8.
 *  - 0x44510-0x4452c: draws state 2 (alpha min(40*counter, 100)) BEFORE
 *    transitioning to state 3 (SAVE_WAIT) and calling QuickSave_OnMsgOpen(1) @0x4452c.
 *
 * Thus, exactly 81 frames are drawn across states 0..2 (3 fade-in, 74 sprite,
 * 4 fade-out), and the QuickSave modal popup is drawn on frame 82 (state 3).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoP3GameOverAdapter } from '../src/ui/rop3/index.js';
import { ROP3_GAMEOVER_STATE } from '../src/render/rop3/gameover.js';

function createHarness() {
  const dataset = {};
  const fakeCtx = {
    save() {},
    restore() {},
    fillRect() {},
    clearRect() {},
    drawImage() {},
    beginPath() {},
    stroke() {},
    fill() {},
    arc() {},
    setTransform() {},
    createImageData: () => ({ data: new Uint8ClampedArray(4) }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData() {},
  };

  const adapter = createRoP3GameOverAdapter({
    ctx: fakeCtx,
    publish: (k, v) => { dataset[k] = v; },
    assets: () => ({
      'i/IMG_GO_GRA': { img: { width: 18, height: 137, px: new Uint8ClampedArray(18 * 137 * 4) } },
      'i/MGR_GOV': { img: { width: 240, height: 400, px: new Uint8ClampedArray(240 * 400 * 4) } },
      's/SPR_GOV': {
        width: 240,
        height: 400,
        actions: [
          { frames: Array.from({ length: 8 }, (_, i) => ({ cell: i, duration: 1 })) },
          { frames: Array.from({ length: 33 }, (_, i) => ({ cell: i, duration: 1 })) },
          { frames: Array.from({ length: 33 }, (_, i) => ({ cell: i, duration: 1 })) },
        ],
      },
    }),
    content: () => ({ textBanks: { 't/T_SYS': { entries: { 0x12: '저장중', 0x13: '저장완료' } } } }),
    session: {
      gameoverId: () => 5,
      gameoverWait: () => ({ release: () => true }),
      gameoverFlushEndings: () => {},
      gameoverResolve: () => {},
      gameoverCollectionSave: () => true,
    },
  });

  return { adapter, dataset };
}

test('S17-03: game-over paints 3 fade-in frames [100, 80, 60] and 4 fade-out frames [0, 40, 80, 100]', () => {
  const { adapter, dataset } = createHarness();
  adapter.mount({ endingId: 5 });

  const frameAudits = [];
  for (let tick = 1; tick <= 85; tick += 1) {
    delete dataset.rop3GameOverModalPaint;
    adapter.tick(50);
    adapter.paint();
    frameAudits.push({
      tick,
      phase: dataset.rop3GameOverPhase,
      frame: Number(dataset.rop3GameOverFrame),
      hasModal: !!dataset.rop3GameOverModalPaint,
      status: adapter.status(),
    });
  }

  const fadeIns = frameAudits.filter((f) => f.phase === 'fade-in');
  assert.equal(fadeIns.length, 3, 'native EventMgr_drawGameOver @0x44368 renders exactly 3 fade-in frames');
  assert.deepEqual(fadeIns.map((f) => f.tick), [1, 2, 3]);
  assert.deepEqual(fadeIns.map((f) => f.frame), [0, 1, 2]);

  const fadeOuts = frameAudits.filter((f) => f.phase === 'fade-out');
  assert.equal(fadeOuts.length, 4, 'native EventMgr_drawGameOver @0x443b4 renders exactly 4 fade-out frames');
  assert.deepEqual(fadeOuts.map((f) => f.tick), [78, 79, 80, 81]);
  assert.deepEqual(fadeOuts.map((f) => f.frame), [77, 78, 79, 80]);

  // Frame 81 (tick 81): draw snapshot is the 4th fade-out frame (alpha 100), modal NOT yet painted
  assert.equal(frameAudits[80].tick, 81);
  assert.equal(frameAudits[80].phase, 'fade-out');
  assert.equal(frameAudits[80].hasModal, false, 'QuickSave modal popup is not painted during the 4th fade-out frame');
  assert.equal(frameAudits[80].status.drawState, ROP3_GAMEOVER_STATE.FADE_OUT);

  // Frame 82 (tick 82): draw snapshot transitions to state 3 (SAVE_WAIT), modal is painted
  assert.equal(frameAudits[81].tick, 82);
  assert.equal(frameAudits[81].phase, 'save-wait');
  assert.equal(frameAudits[81].hasModal, true, 'QuickSave modal popup is painted on the frame after QuickSave_OnMsgOpen');
  assert.equal(frameAudits[81].status.drawState, ROP3_GAMEOVER_STATE.SAVE_WAIT);
});
