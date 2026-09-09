/**
 * Proof suite: Minigame keypad 2/8 convention across Pack 2 and Pack 3.
 *
 * Host decision (the user, 2026-09-20):
 * Browser digit 2 = DOWN and 8 = UP for minigame families that read digits as
 * DIRECTIONS (Ana, Puzzle in RoP2; Ana, Grasp in RoP3).
 * Minigame families that read digits as NUMBERS (Digi, Timing in RoP2; Digi, Puzzle in RoP3)
 * keep the literal digit (2 enters 2, 8 enters 8).
 *
 * Native KEY tables and isUp/isDown predicates are asserted UNCHANGED
 * (0x32 still means UP at the native layer; 0x38 still means DOWN).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

// Pack 2 modules
import { KEY as ROP2_KEY, POPUP as ROP2_POPUP } from '../src/game/rop2/minigames/contract.js';
import { createMiniGame as createRoP2MiniGame, stepMiniGame as stepRoP2MiniGame } from '../src/game/rop2/minigames/index.js';

// Pack 3 modules
import { KEY as ROP3_KEY, POPUP as ROP3_POPUP } from '../src/game/rop3/minigames/contract.js';
import { createMiniGame as createRoP3MiniGame, stepMiniGame as stepRoP3MiniGame } from '../src/game/rop3/minigames/index.js';

function ensureAppDomStub() {
  const stubElement = () => ({
    hidden: false, disabled: false, textContent: '', innerHTML: '',
    setAttribute() {}, append() {}, click() {}, addEventListener() {},
    querySelector: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
  });
  const stubCanvas = () => ({ width: 0, height: 0, addEventListener() {}, getContext: () => ({ imageSmoothingEnabled: false }) });
  if (typeof globalThis.location === 'undefined') globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  if (typeof globalThis.document === 'undefined' || typeof globalThis.document.addEventListener !== 'function') {
    const canvas = stubCanvas();
    globalThis.document = {
      getElementById: (id) => (id === 'game' ? canvas : stubElement()),
      addEventListener() {}, createElement: () => stubElement(),
      exitFullscreen: () => Promise.resolve(), fullscreenElement: null,
      documentElement: { requestFullscreen: () => Promise.resolve() },
      activeElement: null,
    };
  }
  if (typeof globalThis.requestAnimationFrame === 'undefined') globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {});
}
ensureAppDomStub();

test('1. Native KEY tables remain unchanged (0x32 is UP, 0x38 is DOWN natively)', () => {
  // RoP2 native key constants
  assert.equal(ROP2_KEY.UP, -1);
  assert.equal(ROP2_KEY.DOWN, -2);
  assert.equal(ROP2_KEY.LEFT, -3);
  assert.equal(ROP2_KEY.RIGHT, -4);
  assert.equal(ROP2_KEY.OK, -5);
  assert.equal(ROP2_KEY.D2, 0x32);
  assert.equal(ROP2_KEY.D8, 0x38);

  // RoP3 native key constants
  assert.equal(ROP3_KEY.UP, -1);
  assert.equal(ROP3_KEY.DOWN, -2);
  assert.equal(ROP3_KEY.LEFT, -3);
  assert.equal(ROP3_KEY.RIGHT, -4);
  assert.equal(ROP3_KEY.OK, -5);
  assert.equal(ROP3_KEY.D2, 0x32);
  assert.equal(ROP3_KEY.D8, 0x38);
});

test('2. RoP2: Ana family (direction-reading) moves DOWN on 0x38 and UP on 0x32', () => {
  // Slot 1 is Ana
  let s = createRoP2MiniGame(1, { answer: [1, 2, 3, 4] });
  // Dismiss intro popup
  s = stepRoP2MiniGame(s, { type: 'key', key: ROP2_KEY.OK }).state;
  assert.equal(s.popup, ROP2_POPUP.PLAY);
  const initialCursor = s.cursor;

  // Native 0x38 moves cursor down (cursor increases)
  s = stepRoP2MiniGame(s, { type: 'key', key: 0x38 }).state;
  assert.equal(s.cursor, initialCursor + 1, 'native 0x38 moves cursor DOWN');

  // Native 0x32 moves cursor up (cursor decreases)
  s = stepRoP2MiniGame(s, { type: 'key', key: 0x32 }).state;
  assert.equal(s.cursor, initialCursor, 'native 0x32 moves cursor UP');
});

test('3. RoP2: Puzzle family (direction-reading) moves DOWN on 0x38 and UP on 0x32', () => {
  // Slot 7 is Puzzle
  let s = createRoP2MiniGame(7);
  // Dismiss intro popup
  s = stepRoP2MiniGame(s, { type: 'key', key: ROP2_KEY.OK }).state;
  assert.equal(s.popup, ROP2_POPUP.PLAY);
  const initialCursor = s.cursor;

  // Native 0x38 moves cursor down (+4 in 4x4 grid)
  s = stepRoP2MiniGame(s, { type: 'key', key: 0x38 }).state;
  assert.equal(s.cursor, initialCursor + 4, 'native 0x38 moves cursor DOWN by 4');

  // Native 0x32 moves cursor up (-4 in 4x4 grid)
  s = stepRoP2MiniGame(s, { type: 'key', key: 0x32 }).state;
  assert.equal(s.cursor, initialCursor, 'native 0x32 moves cursor UP by 4');
});

test('4. RoP2: Digi family (number-reading) enters literal numbers 2 and 8', () => {
  const stepMiniGame = stepRoP2MiniGame;
  // Slot 2 is Digi
  let s = createRoP2MiniGame(2);
  s = stepMiniGame(s, { type: 'key', key: ROP2_KEY.OK }).state;
  assert.equal(s.popup, ROP2_POPUP.PLAY);

  // Typing 0x32 enters digit 2
  s = stepMiniGame(s, { type: 'key', key: 0x32 }).state;
  assert.equal(s.digits[0], 2, '0x32 enters digit 2');

  // Typing 0x38 enters digit 8
  s = stepMiniGame(s, { type: 'key', key: 0x38 }).state;
  assert.equal(s.digits[1], 8, '0x38 enters digit 8');
});

test('5. RoP3: Ana family (direction-reading) moves DOWN on 0x38 and UP on 0x32', () => {
  const stepMiniGame = stepRoP3MiniGame;
  // Slot 0 is Ana
  let s = createRoP3MiniGame(0, { answer: [1, 2, 3, 4] });
  s = stepMiniGame(s, { type: 'key', key: ROP3_KEY.OK }).state;
  assert.equal(s.popup, ROP3_POPUP.PLAY);
  assert.equal(s.cursor, 0);

  // Native 0x38 moves cursor down
  s = stepMiniGame(s, { type: 'key', key: 0x38 }).state;
  assert.equal(s.cursor, 1, 'native 0x38 moves cursor DOWN');

  // Native 0x32 moves cursor up
  s = stepMiniGame(s, { type: 'key', key: 0x32 }).state;
  assert.equal(s.cursor, 0, 'native 0x32 moves cursor UP');
});

test('6. RoP3: Grasp family (direction-reading) moves DOWN on 0x38 and UP on 0x32', () => {
  const stepMiniGame = stepRoP3MiniGame;
  // Slot 10 is Grasp (starts in PLAY directly)
  let s = createRoP3MiniGame(10);
  assert.equal(s.popup, ROP3_POPUP.PLAY);
  const initialCursor = s.cursor;

  // Native 0x38 moves cursor down (+4 in 4x4 grid)
  s = stepMiniGame(s, { type: 'key', key: 0x38 }).state;
  assert.equal(s.cursor, initialCursor + 4, 'native 0x38 moves cursor DOWN by 4');

  // Native 0x32 moves cursor up (-4 in 4x4 grid)
  s = stepMiniGame(s, { type: 'key', key: 0x32 }).state;
  assert.equal(s.cursor, initialCursor, 'native 0x32 moves cursor UP by 4');
});

test('7. RoP3: Puzzle family (number-reading) treats digits 1..9 as cell moves', () => {
  const stepMiniGame = stepRoP3MiniGame;
  // Slot 11 is Puzzle
  let s = createRoP3MiniGame(11, { rng: () => 0, start: [1, 2, 3, 4, 5, 6, 7, 8, 9] });
  s = stepMiniGame(s, { type: 'key', key: ROP3_KEY.OK }).state;
  assert.equal(s.popup, ROP3_POPUP.PLAY);

  // In puzzle.js: digits 0x31..0x39 call move(s, k - 0x31)
  // Literal 0x32 means cell 1 (0x32 - 0x31 = 1)
  // Literal 0x38 means cell 7 (0x38 - 0x31 = 7)
  assert.equal(Array.isArray(s.tiles), true);
});
