import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const actual = extractHostFunctions(source, [
  'ensureGameOverOwner',
]).source;

// TitleFrame_Finalize 0x5e1bc and GameOver_Finalize 0x3e3ac only call SS_Free.
// GameOver_load 0x3e6b4 / GameOver_drawSky 0x3ecc8 reuse the sprite struct and
// inherit whatever frame counter was left in the title/sky sprite field.
// Approved ROP1-B72 (S18-21): port initializes skyFrameREM2 to 0 on gameover entry
// and removes the inherited titleFrame pass-through.
test('ROP1-B72: createNativeGameOver initializes skyFrameREM2 to 0 regardless of options', () => {
  for (const retained of [0, 2, 7, 8, 40]) {
    const c = createNativeGameOver({ kind: 2, rec1MaxFrames: 8, initialSkyFrameREM2: retained });
    assert.equal(c.state.skyFrameREM2, 0, `skyFrameREM2 must be 0 instead of retained ${retained}`);
    const first = c.step();
    assert.equal(first.display.skyFrameREM2, 0, 'first display frame must start at 0');
    assert.equal(c.state.skyFrameREM2, 1);
  }
});

test('ROP1-B72: production ensureGameOverOwner resets skyFrameREM2 to 0 across title frames', () => {
  for (const retainedTitleFrame of [1, 7, 12]) {
    const c = vm.createContext({
      GAME_PACK: { id: 1 },
      screen: 'game',
      halt: null,
      terminalGo: null,
      terminalSessionToken: 1,
      terminalOccurrence: 0,
      lastSnap: { wait: 'gameover', mapId: 0, pendingRequest: { type: 'gameover', id: 2 } },
      session: { snapshot: () => ({ wait: 'gameover', mapId: 0, pendingRequest: { type: 'gameover', id: 2 } }) },
      request: 1,
      gate: { isCurrent: () => true },
      sprites: new Map(),
      titleFrame: retainedTitleFrame,
      createNativeGameOver,
      retainedNativePlaytimePaused: false,
      playtimeMs: 0,
      lastPlaytimeTick: 1000,
      gameTouchClock: () => 1000,
      paintOwner: { markOwnerDirty: () => {} },
      ensureGameOverLoadedMap: () => {},
      terminalNoteSessionRef: () => {},
      terminalCredits: null,
      destroyTerminalGo: () => {},
      notify: () => {},
    });
    vm.runInContext(actual, c);
    const owner = c.ensureGameOverOwner({ loaderProcess: false });
    assert.equal(
      owner?.controller?.state?.skyFrameREM2,
      0,
      `production ending owner must reset sky frame to 0, not inherit titleFrame ${retainedTitleFrame}`,
    );
  }
});
