import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeGameOver } from '../src/ui/native-gameover.js';

// Approved ROP1-B72 (S18-21): TitleFrame_Finalize0x5e1bc / GameOver_Finalize0x3e3f8
// only call SS_Free without clearing frame fields; port resets skyFrameREM2 to 0 on entry.
test('Approved ROP1-B72 (S18-21): happy-ending REM2 always starts at frame 0', () => {
  for (const retained of [0, 2, 7, 8, 40]) {
    const c = createNativeGameOver({ kind: 2, rec1MaxFrames: 8, initialSkyFrameREM2: retained });
    assert.equal(c.state.skyFrameREM2, 0);
    const first = c.step();
    assert.equal(first.display.skyFrameREM2, 0);
    assert.equal(c.state.skyFrameREM2, 1);
    assert.equal(c.state.skyFrameREM1, 0);
  }
});

test('unseeded and non-sky owners retain their previous initialization', () => {
  for (let kind = 0; kind < 4; kind += 1) {
    assert.equal(createNativeGameOver({ kind }).state.skyFrameREM2, 0);
    if (kind !== 2) assert.equal(createNativeGameOver({ kind, initialSkyFrameREM2: 7 }).state.skyFrameREM2, 0);
  }
});
