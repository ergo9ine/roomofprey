/** S01-03 — Game-over and staff-roll completion resume the script on the following game frame.
 *
 *  Native rule (guest3.arm32):
 *    EventMgr_Render @0x4c024 calls tickEvent before drawing.
 *    EventMgr_drawStaff @0x46150 (0x4631c-0x4633c) frees staff (+0x5c9 := 0) only after
 *    drawing the final roll frame. tickMovie(op30) @0x4a024-0x4a034 keeps waiting until
 *    +0x5c9 is zero on the next frame: frame 899 draws/frees, retains op30; frame 900
 *    first executes the next script opcode (op13 delay).
 *    EventMgr_drawGameOver @0x442a8 state 4 renders the final black/free frame and frees
 *    gameover (+0x503 := 0xff) during Render-tail draw; tickMovie(op18) keeps interpreter parked.
 *    Continuation first runs on the following EventMgr frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoP3CreditsAdapter, createRoP3GameOverAdapter } from '../src/ui/rop3/index.js';
import { ROP3_GAMEOVER_STATE } from '../src/render/rop3/gameover.js';

function createMockCtx() {
  return {
    save() {}, restore() {}, fillRect() {}, clearRect() {}, drawImage() {},
    beginPath() {}, stroke() {}, fill() {}, arc() {}, setTransform() {},
    createImageData: () => ({ data: new Uint8ClampedArray(4) }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData() {},
  };
}

test('S01-03: credits completion renders final roll frame before resolving script on next frame', () => {
  const events = [];
  const fakeCtx = createMockCtx();
  const text = 'Line 0;Line 1;Line 2;Line 3;Line 4;Line 5';

  const adapter = createRoP3CreditsAdapter({
    ctx: fakeCtx,
    content: () => ({ textBanks: { 't/T_S': { entries: { 0: text } } } }),
    assets: () => ({
      font: {
        font: {},
        layout: () => ({ pages: [{ lines: Array.from({ length: 6 }, (_, i) => ({ text: `L${i}`, width: 50, lineIndex: i })) }] }),
        drawPage() {},
      },
    }),
    session: {
      creditsWait: () => ({ release: () => true }),
      creditsResolve: () => events.push('creditsResolve'),
      creditsFinished: () => events.push('creditsFinished'),
    },
  });

  adapter.mount({ text });

  // Tick 163 frames to reach the final roll (free) frame
  for (let f = 0; f < 163; f += 1) adapter.tick(50);

  // Frame 162 is the final roll frame:
  // At base, events was populated on the final roll frame (premature).
  // Under native rule, events is empty on the final roll frame, paint() draws that frame,
  // and events is only populated on the FOLLOWING tick (frame 163).
  assert.equal(events.length, 0, 'creditsResolve must not be called during the final roll frame tick');
  assert.equal(adapter.status().freed, false, 'status().freed is false on the final roll frame');
  assert.ok(adapter.paint(), 'final roll frame is painted');

  // Next frame (163): script continuation is resolved
  adapter.tick(50);
  assert.deepEqual(events, ['creditsResolve', 'creditsFinished'], 'resolved on the following frame');
  assert.equal(adapter.status().freed, true, 'status().freed is true after continuation resumes');
});

test('S01-03: game-over completion renders final black frame before resolving script on next frame', () => {
  const events = [];
  const fakeCtx = createMockCtx();
  const content = { textBanks: { 't/T_SYS': { entries: { 0x12: '저장중', 0x13: '저장완료' } } } };

  const adapter = createRoP3GameOverAdapter({
    ctx: fakeCtx,
    content: () => content,
    assets: () => ({
      'i/IMG_GO_GRA': { img: { width: 18, height: 137, px: new Uint8ClampedArray(18 * 137 * 4) } },
      'i/MGR_GOV': { img: { width: 240, height: 400, px: new Uint8ClampedArray(240 * 400 * 4) } },
      's/SPR_GOV': {
        width: 240, height: 400,
        actions: [
          { frames: Array.from({ length: 8 }, (_, i) => ({ cell: i, duration: 1 })) },
          { frames: Array.from({ length: 33 }, (_, i) => ({ cell: i, duration: 1 })) },
          { frames: Array.from({ length: 33 }, (_, i) => ({ cell: i, duration: 1 })) },
        ],
      },
    }),
    session: {
      gameoverId: () => 5,
      gameoverWait: () => ({ release: () => true }),
      gameoverFlushEndings: () => events.push('flush'),
      gameoverResolve: () => events.push('resolve'),
      gameoverCollectionSave: () => true,
    },
  });

  adapter.mount({ endingId: 5 });
  for (let f = 0; f < 81; f += 1) adapter.tick(50);
  assert.equal(adapter.status().state, ROP3_GAMEOVER_STATE.SAVE_WAIT);

  // Complete collection save modal: step 3 -> 2 -> 1
  for (let f = 0; f < 3; f += 1) adapter.tick(50);
  assert.equal(adapter.status().saveDone, true);

  // Step-1 acknowledgement: writes em+0x503 = 4
  assert.equal(adapter.handleKey('OK'), 'accepted');

  // Next tick is the FREE frame (state 4, final black frame):
  adapter.tick(50);

  // Native rule: free frame must NOT resolve immediately in this tick; it must render the black frame
  assert.equal(adapter.status().freed, false, 'status().freed is false on the final black frame');
  assert.deepEqual(events, [], 'teardown must not resolve during the final black frame tick');
  assert.ok(adapter.paint(), 'final black frame is painted');

  // Next frame: script continuation is resolved
  adapter.tick(50);
  assert.deepEqual(events, ['flush', 'resolve'], 'resolved on the following frame');
  assert.equal(adapter.status().freed, true, 'status().freed is true after continuation resumes');
});
