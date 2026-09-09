/**
 * Proof suite: Modern PC numpad convention (2 = DOWN, 8 = UP) across all packs.
 *
 * Host decision (the user, 2026-09-20):
 * On the web port the digit keys follow the MODERN numpad layout 789 / 456 / 123
 * (2 = DOWN, 8 = UP), not the Korean feature-phone keypad 123 / 456 / 789 that the
 * native game was written for (where 2 = up).
 *
 * Requirements proven:
 * 1. For each pack's browser boundary:
 *    - KeyboardEvent {key:'2', code:'Digit2'} and {code:'Numpad2'} produce the same action as ArrowDown.
 *    - KeyboardEvent {key:'8', code:'Digit8'} and {code:'Numpad8'} produce the same action as ArrowUp.
 *    - 4 / 6 remain unchanged (LEFT / RIGHT).
 * 2. Pack 1 game cursor moves +5 y on '2' (DOWN).
 * 3. Pack 1 choice list row index increases on '2'.
 * 4. Internal native codes still mean what the native says (secondaryKeyCode('up') === 2, -1 === up, -2 === down).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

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
      addEventListener() {}, createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
      exitFullscreen: () => Promise.resolve(), fullscreenElement: null,
      documentElement: { requestFullscreen: () => Promise.resolve() },
      activeElement: null,
    };
  }
  if (typeof globalThis.requestAnimationFrame === 'undefined') globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {});
}
ensureAppDomStub();

const { keyActionFor, secondaryKeyCode } = await import('../src/app.js');
import { wallKeyAction } from '../src/minigames/input.js';
import { createNativeChoice } from '../src/ui/native-choice.js';
import { createNativeTitleMenu, keyForEvent } from '../src/ui/native-title-menu.js';
import { roP2SecondaryKeyCode } from '../src/ui/rop2/secondary.js';
import { ROP3_KEYS, cursorDirForKey } from '../src/ui/rop3/frames.js';
import { GameSession } from '../src/game/vm.js';
import { movePlayerCursor, isRoomIdle } from '../src/game/player-actions.js';

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: first.width, h: first.height };
}

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    switch (snap.wait) {
      case 'dialogue':
        session.advanceDialogue();
        break;
      case 'popup':
        session.dismissPopup();
        break;
      case 'animation':
      case 'title':
        session.didRender();
        session.tick();
        break;
      default:
        session.tick();
        break;
    }
  }
}

/* ---------------- 1. Pack 1 Browser Boundary ---------------- */

test('Pack 1: keyActionFor digit 2 / 8 map to down / up matching ArrowDown / ArrowUp', () => {
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  const downArrow = keyActionFor({ key: 'ArrowDown', code: 'ArrowDown', target: null });
  const upArrow = keyActionFor({ key: 'ArrowUp', code: 'ArrowUp', target: null });

  // '2', 'Digit2', 'Numpad2' -> DOWN
  assert.deepEqual(keyActionFor({ key: '2', code: 'Digit2', target: null }), downArrow);
  assert.deepEqual(keyActionFor({ key: '2', code: 'Numpad2', target: null }), downArrow);
  assert.deepEqual(keyActionFor({ key: '2', code: '', target: null }), downArrow);
  assert.equal(keyActionFor({ key: '2', code: 'Digit2', target: null }).action, 'down');

  // '8', 'Digit8', 'Numpad8' -> UP
  assert.deepEqual(keyActionFor({ key: '8', code: 'Digit8', target: null }), upArrow);
  assert.deepEqual(keyActionFor({ key: '8', code: 'Numpad8', target: null }), upArrow);
  assert.deepEqual(keyActionFor({ key: '8', code: '', target: null }), upArrow);
  assert.equal(keyActionFor({ key: '8', code: 'Digit8', target: null }).action, 'up');

  // 4 and 6 unchanged (LEFT and RIGHT)
  const leftArrow = keyActionFor({ key: 'ArrowLeft', code: 'ArrowLeft', target: null });
  const rightArrow = keyActionFor({ key: 'ArrowRight', code: 'ArrowRight', target: null });
  assert.deepEqual(keyActionFor({ key: '4', code: 'Digit4', target: null }), leftArrow);
  assert.deepEqual(keyActionFor({ key: '4', code: 'Numpad4', target: null }), leftArrow);
  assert.deepEqual(keyActionFor({ key: '6', code: 'Digit6', target: null }), rightArrow);
  assert.deepEqual(keyActionFor({ key: '6', code: 'Numpad6', target: null }), rightArrow);
});

test('Pack 1 Minigames: wallKeyAction digit 2 / 8 map to down / up matching arrows', () => {
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  const downArrow = wallKeyAction({ key: 'ArrowDown', code: 'ArrowDown' });
  const upArrow = wallKeyAction({ key: 'ArrowUp', code: 'ArrowUp' });

  assert.deepEqual(wallKeyAction({ key: '2', code: 'Digit2' }), downArrow);
  assert.deepEqual(wallKeyAction({ key: '2', code: 'Numpad2' }), downArrow);
  assert.deepEqual(wallKeyAction({ key: '8', code: 'Digit8' }), upArrow);
  assert.deepEqual(wallKeyAction({ key: '8', code: 'Numpad8' }), upArrow);

  assert.equal(wallKeyAction({ key: '4', code: 'Digit4' }).direction, 'left');
  assert.equal(wallKeyAction({ key: '6', code: 'Digit6' }).direction, 'right');
});

test('Pack 1 Title Menu: keyForEvent and pressKey follow PC numpad convention', () => {
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  assert.equal(keyForEvent({ key: '2', code: 'Digit2' }), 'down');
  assert.equal(keyForEvent({ key: '8', code: 'Digit8' }), 'up');
  assert.equal(keyForEvent('2'), 'down');
  assert.equal(keyForEvent('8'), 'up');
  assert.equal(keyForEvent(2), 'down');
  assert.equal(keyForEvent(8), 'up');
  assert.equal(keyForEvent('4'), 'left');
  assert.equal(keyForEvent('6'), 'right');

  const title = createNativeTitleMenu({ endings: [0, 0, 0] });
  title.skipTitleGate();
  title.pressKey('any'); // to main

  assert.equal(title.state.mainSelected, 0);
  const step2 = title.pressKey('2');
  assert.equal(step2.next.mainSelected, 1, 'title selection advances down on 2');
  const step8 = title.pressKey('8');
  assert.equal(step8.next.mainSelected, 0, 'title selection steps up on 8');
});

/* ---------------- 2. Pack 1 Game Cursor Movement ---------------- */

test('Pack 1: game cursor moves +5 y on 2 (down), -5 y on 8 (up)', () => {
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(0);
  driveIdle(session);

  const initialY = session.snapshot().cursor.y;
  const action2 = keyActionFor({ key: '2', code: 'Digit2', target: null });
  assert.equal(action2.action, 'down');

  const after2 = movePlayerCursor(session, session.snapshot(), 0, 1);
  assert.equal(after2.snapshot.cursor.y, initialY + 5, 'cursor moves +5 y on 2');

  const action8 = keyActionFor({ key: '8', code: 'Digit8', target: null });
  assert.equal(action8.action, 'up');

  const after8 = movePlayerCursor(session, session.snapshot(), 0, -1);
  assert.equal(after8.snapshot.cursor.y, initialY, 'cursor moves -5 y on 8');
});

/* ---------------- 3. Pack 1 Choice List Row Index ---------------- */

test('Pack 1: choice list row index increases on 2, decreases on 8', () => {
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  const choice = createNativeChoice({
    id: 'choice-proof',
    opcode: 50,
    labels: ['Row 0', 'Row 1', 'Row 2'],
    W: 240,
    H: 400,
  });

  assert.equal(choice.snapshot().selection, 0);
  const step1 = choice.handleKey('2');
  assert.equal(step1.selection, 1, 'choice list row index increases 0 -> 1 on 2');

  const step2 = choice.handleKey('2');
  assert.equal(step2.selection, 2, 'choice list row index increases 1 -> 2 on 2');

  const step3 = choice.handleKey('8');
  assert.equal(step3.selection, 1, 'choice list row index decreases 2 -> 1 on 8');

  // keyCode 50 ('2') and 56 ('8')
  const stepDownCode = choice.handleKey(50);
  assert.equal(stepDownCode.selection, 2, 'keyCode 50 advances selection down');

  const stepUpCode = choice.handleKey(56);
  assert.equal(stepUpCode.selection, 1, 'keyCode 56 decreases selection up');
});

/* ---------------- 4. Native Internal Codes Kept Untouched ---------------- */

test('Internal native codes preserve native semantics untouched', () => {
  // Pack 1 secondaryKeyCode: native key codes where 'up' === 2, 'down' === 8
  assert.equal(secondaryKeyCode('up'), 2, 'native secondaryKeyCode up is 2');
  assert.equal(secondaryKeyCode('down'), 8, 'native secondaryKeyCode down is 8');
  assert.equal(secondaryKeyCode('left'), 4, 'native secondaryKeyCode left is 4');
  assert.equal(secondaryKeyCode('right'), 6, 'native secondaryKeyCode right is 6');

  // Native -1 / -2 in choice list: -1 is native ArrowUp, -2 is native ArrowDown
  const choice = createNativeChoice({ id: 'c-native', opcode: 51, labels: ['A', 'B'], W: 240, H: 400 });
  assert.equal(choice.snapshot().selection, 0);
  choice.handleKey(-1); // native up wraps 0 -> 1
  assert.equal(choice.snapshot().selection, 1, 'native key code -1 is UP');
  choice.handleKey(-2); // native down wraps 1 -> 0
  assert.equal(choice.snapshot().selection, 0, 'native key code -2 is DOWN');

  // Pack 2 roP2SecondaryKeyCode: internal native table (-1 / 0x32 UP, -2 / 0x38 DOWN)
  assert.equal(roP2SecondaryKeyCode(-1), 'up');
  assert.equal(roP2SecondaryKeyCode(0x32), 'up');
  assert.equal(roP2SecondaryKeyCode(-2), 'down');
  assert.equal(roP2SecondaryKeyCode(0x38), 'down');

  // Pack 3 ROP3_KEYS & cursorDirForKey: internal native tables
  assert.equal(ROP3_KEYS.UP, -1);
  assert.equal(ROP3_KEYS.UP_ALT, 0x32);
  assert.equal(ROP3_KEYS.DOWN, -2);
  assert.equal(ROP3_KEYS.DOWN_ALT, 0x38);
  assert.equal(cursorDirForKey(-1), 0, 'native key -1 maps to ROP3_CURSOR_DIR.UP (0)');
  assert.equal(cursorDirForKey(0x32), 0, 'native ASCII 0x32 maps to ROP3_CURSOR_DIR.UP (0)');
  assert.equal(cursorDirForKey(-2), 1, 'native key -2 maps to ROP3_CURSOR_DIR.DOWN (1)');
  assert.equal(cursorDirForKey(0x38), 1, 'native ASCII 0x38 maps to ROP3_CURSOR_DIR.DOWN (1)');
});
