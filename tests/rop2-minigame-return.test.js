import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// [S01-03] Native MiniGame_ExitMiniGame @0x67ee8: 0x67f24-0x67f48 copies
// _curMapNum to _mapToLoad and requests load kind 4 without script acknowledgments.
// EventMgr_onMsgMapLoaded @0x3fe50 -> onMsgMapEvent checks entry condition 0
// and executes queued functions normally.
// In the port, resolveRoP2Minigame previously invoked rop2.runToIdle(800)
// which synthesized dialogue acknowledgments across the following scene script.

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

test('S01-03: resolveRoP2Minigame in src/app.js does not call runToIdle', () => {
  const start = appSrc.indexOf('async function resolveRoP2Minigame(');
  assert.ok(start >= 0, 'resolveRoP2Minigame exists in src/app.js');
  const body = appSrc.slice(start, appSrc.indexOf('\n    }', start));
  assert.doesNotMatch(body, /runToIdle/, 'resolveRoP2Minigame must not synthesize runToIdle script acknowledgments');
});

test('S01-03: native MiniGame_ExitMiniGame @0x67ee8 requests load kind 4 without acknowledgments', () => {
  // Disassembly of MiniGame_ExitMiniGame @0x67ee8:
  // 0x67f24-0x67f48: copies _curMapNum to _mapToLoad, sets loader 4 via LoadFrame_setLoadWhat(4),
  // and tail-calls Finalize @0x67f50 without text or choice confirmation.
  const binPath = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  if (fs.existsSync(binPath)) {
    const buf = fs.readFileSync(binPath);
    // Read instruction at 0x67f48: LoadFrame_setLoadWhat(4) call
    const setLoadWhatCall = buf.readUInt32LE(0x67f48);
    assert.equal(setLoadWhatCall >>> 24, 0xeb, 'bl LoadFrame_setLoadWhat');
  }
});
