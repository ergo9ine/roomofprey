// Approved ROP1-B123 (S18-03): the APK stamps accepted direction downs and
// samples holds with _ZN18MIDASKernelManager11currentTimeEv 0x690b8 (ftime ->
// CLOCK_REALTIME): GameFrame_KeyPressed 0x3dc84/0x3dc9c/0x3dce8..0x3dd44 admits
// a matching DOWN when the signed gap is <=199 (including a negative gap after a
// backward correction), and Cursor_MoveAndCheck 0x31878/0x31a44/0x31a74 uses a
// 500 ms hold threshold on the same wall clock. The approved port correction
// stamps every accepted DOWN, the direction hold and the '#' history entry from
// one monotonic clock and requires 0 <= gap <= 199.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { NativeCursorInput, isRoomIdle, movePlayerCursor, resolveSceneLayout } from '../src/game/player-actions.js';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK } from '../src/game/registry.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { describeCursor } from '../src/render/native-cursor.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const actual = extractHostFunctions(source, [
  'currentNativeCursorOwner', 'gameTouchClock', 'moveSessionCursor', 'processNativeCursorInput',
  'syncNativeCursorMovementMode', 'releaseNativeRoomKey',
]).source;

function makeSession() {
  const context = {
    mapsJson: { maps: [{ id: 0, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } },
  };
  const session = new GameSession(context, { gamePack: ROP1_PACK });
  session.loadMap(0);
  session.drainEffects();
  return session;
}

function make() {
  let mono = 100000;
  let wall = 100000;
  const session = makeSession();
  const c = vm.createContext({
    session, screen: 'game', request: 7, nativeCursorOwner: null, GAME_PACK: { id: 1 },
    NativeCursorInput, isRoomIdle, movePlayerCursor, resolveSceneLayout, describeCursor,
    paused: false, halt: null, mg: null,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null, lastSnap: session.snapshot(),
    Date: { now: () => wall },
    gameTouchClock: () => mono,
    performance: { now: () => mono },
    gate: { isCurrent: token => token === c.request },
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, pack1InputLive: () => true,
  });
  vm.runInContext(actual, c);
  return {
    c, session,
    at(m, w) { mono = m; wall = w; },
    cursorX: () => session.snapshot().cursor.x,
  };
}

test('ROP1-B123: a backward wall correction does not turn a 300 ms gap into a double tap', () => {
  const h = make(), c = h.c;
  const startX = h.cursorX();
  h.at(100000, 100000);
  c.moveSessionCursor(1, 0, false);
  c.releaseNativeRoomKey('right');
  // 300 real milliseconds later the OS corrects the wall clock backward 1 s.
  h.at(100300, 99300);
  c.moveSessionCursor(1, 0, false);
  c.processNativeCursorInput();
  // The APK would accept gap -700 as a double (GameFrame_KeyPressed 0x3dd34
  // accepts any negative high word) and move 40px; the approved port keeps 6.
  assert.equal(h.cursorX() - startX, 6, 'monotonic gap 300 is not a 199 ms double tap');
  assert.equal(h.session.nativeCursorInput.directionKeys.pendingDouble, false);
});

test('ROP1-B123: a forward wall correction does not accelerate a 100 ms hold to 9px', () => {
  const h = make(), c = h.c;
  const startX = h.cursorX();
  h.at(100000, 100000);
  c.moveSessionCursor(1, 0, false);
  // 100 real milliseconds of holding, spanning a +1 s automatic correction.
  h.at(100100, 101100);
  c.processNativeCursorInput();
  // Cursor_MoveAndCheck 0x31878/0x31a44 would see a 1100 ms wall hold and
  // install motion2/step 9; the approved port still sees 100 ms and moves 6.
  assert.equal(h.cursorX() - startX, 6, 'monotonic hold 100 <= 500 keeps the slow 6px step');
  assert.equal(h.session.nativeCursorInput.directionKeys.fastMotionSet, false);
});
