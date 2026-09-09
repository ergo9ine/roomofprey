/**
 * Proof suite: Pack 1 keypad 2 / 8 direction agreement with modern PC numpad convention.
 *
 * Host decision (the user, 2026-09-20):
 * On the web port the digit keys follow the MODERN numpad layout 789 / 456 / 123
 * (2 = DOWN, 8 = UP), not the Korean feature-phone keypad 123 / 456 / 789 that the
 * native game was written for (where 2 = up).
 *
 * Native basis (.analysis/rop4/native/libroomofprey1.arm32):
 * - Native ARM32 binary tables (phone keypad layout):
 *     0x3d8d4: key '2' (0x32) -> 0x3d9dc: mov r0, #1; bl Cursor_MoveAndCheck (0x3162c) [UP in native]
 *     0x3d8ec: key '8' (0x38) -> 0x3d9c8: mov r0, #2; bl Cursor_MoveAndCheck (0x3162c) [DOWN in native]
 *     0x3d808: ArrowUp (-1)  -> 0x3d9dc: mov r0, #1; bl Cursor_MoveAndCheck (0x3162c)
 *     0x3d804: ArrowDown (-2)-> 0x3d9c8: mov r0, #2; bl Cursor_MoveAndCheck (0x3162c)
 * - Cursor_MoveAndCheck (0x3162c):
 *     direction 1: mvn r0, #4 (-5) -> Cursor_moveY(-5) (0x30e3c)
 *     direction 2: mov r0, #5 (+5) -> Cursor_moveY(+5) (0x30e3c)
 * - EventMgr_KeyPressed (0x378fc) & key_UpDown (0x515f0) & 0x51570:
 *     key '2' (0x32) & ArrowUp (-1)  -> mvn r1, #2 (-3) -> (selection + count - 1) % count
 *     key '8' (0x38) & ArrowDown (-2)-> mvn r1, #3 (-4) -> (selection + 1) % count
 * - MenuFrame_KeyPressed (0x51fdc): routes '2' and '8' to key_UpDown (0x515f0).
 * - MiniGame_KeyProc (0x542ac, table 0x54598):
 *     key '2' (0x32) -> branch to 0x548e4 (row - 1, UP)
 *     key '8' (0x38) -> branch to 0x54908 (row + 1, DOWN)
 *
 * Port rule:
 * The swap happens exactly once, where a browser event becomes an action.
 * Browser '2' / 'Digit2' / 'Numpad2' maps to DOWN (same as ArrowDown).
 * Browser '8' / 'Digit8' / 'Numpad8' maps to UP (same as ArrowUp).
 * Internal native codes keep their original semantics (secondaryKeyCode('up') === 2, -1 === up, -2 === down).
 *
 * Move-back-means:
 * Reverting this to 2 = UP and 8 = DOWN would restore the legacy Korean feature-phone
 * keypad layout (123 top, 789 bottom) at the expense of confusing modern PC users
 * who expect standard PC numpad 789 top, 123 bottom (2 = DOWN, 8 = UP).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { GameSession, playerMoveStep } from '../src/game/vm.js';
import { movePlayerCursor, isRoomIdle } from '../src/game/player-actions.js';
import { createNativeChoice } from '../src/ui/native-choice.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { wallKeyAction, wallMove } from '../src/minigames/input.js';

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
const { keyActionFor } = await import('../src/app.js');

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

/* ---------------- 1. Game Screen Cursor Movement ---------------- */

test('1. Key 2 moves cursor to larger screen y (down), key 8 to smaller y (up) in game screen', () => {
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  // Browser '2' maps to action 'down' (delta +5 y), '8' maps to action 'up' (delta -5 y).
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(0);
  driveIdle(session);

  const initialSnap = session.snapshot();
  const initialWorldY = initialSnap.cursor.y;
  const initialScreenY = initialSnap.cursor.y - initialSnap.camera.y;

  // Key 2 mapped action: 'down' -> dirX: 0, dirY: +1
  const action2 = keyActionFor({ key: '2', code: 'Digit2', target: null });
  assert.equal(action2.action, 'down', 'key 2 maps to down');
  const after2 = movePlayerCursor(session, session.snapshot(), 0, 1);
  const worldY2 = after2.snapshot.cursor.y;
  const screenY2 = after2.snapshot.cursor.y - after2.snapshot.camera.y;

  assert.equal(worldY2, initialWorldY + 5, 'key 2 increases world y by 5 (moves DOWN)');
  assert.equal(screenY2, initialScreenY + 5, 'key 2 increases screen y by 5 (moves DOWN)');

  // Key 8 mapped action: 'up' -> dirX: 0, dirY: -1
  const action8 = keyActionFor({ key: '8', code: 'Digit8', target: null });
  assert.equal(action8.action, 'up', 'key 8 maps to up');
  const after8 = movePlayerCursor(session, session.snapshot(), 0, -1);
  const worldY8 = after8.snapshot.cursor.y;
  const screenY8 = after8.snapshot.cursor.y - after8.snapshot.camera.y;

  assert.equal(worldY8, worldY2 - 5, 'key 8 decreases world y by 5 (moves UP)');
  assert.equal(screenY8, screenY2 - 5, 'key 8 decreases screen y by 5 (moves UP)');
});

/* ---------------- 2. Choice List Navigation ---------------- */

test('2. Choice list: row index increases on 2, decreases on 8', () => {
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  // Browser '2' advances selection down ((selection + 1) % count), '8' steps selection up.
  const choice = createNativeChoice({
    id: 'choice-test',
    opcode: 50,
    labels: ['Row 0', 'Row 1', 'Row 2'],
    W: 240,
    H: 400,
  });

  assert.equal(choice.snapshot().selection, 0, 'initial selection starts at 0');

  // Key 2 advances selection (0 -> 1)
  const step2 = choice.handleKey('2');
  assert.equal(step2.selection, 1, 'key 2 advances selection index to 1 (down)');

  // Key 2 advances selection (1 -> 2)
  const step2b = choice.handleKey('2');
  assert.equal(step2b.selection, 2, 'key 2 advances selection index to 2 (down)');

  // Key 8 decreases selection (2 -> 1)
  const step8 = choice.handleKey('8');
  assert.equal(step8.selection, 1, 'key 8 decreases selection index to 1 (up)');

  // Key 8 decreases selection (1 -> 0)
  const step8b = choice.handleKey('8');
  assert.equal(step8b.selection, 0, 'key 8 decreases selection index to 0 (up)');

  // Key 8 wraps around from 0 to last row (0 -> 2)
  const step8wrap = choice.handleKey('8');
  assert.equal(step8wrap.selection, 2, 'key 8 wraps from row 0 to last row (index decreases modulo count)');
});

/* ---------------- 3. Title Menu Selection ---------------- */

test('3. Title menu: selection changes as expected on 2 and 8', () => {
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  // Browser '2' advances selection (down, +1), '8' steps back (up, -1).
  const title = createNativeTitleMenu({ endings: [0, 0, 0] });
  title.skipTitleGate();
  title.pressKey('any'); // advance from splash to main

  assert.equal(title.state.view, 'main');
  assert.equal(title.state.mainSelected, 0, 'initial title mainSelected is 0');

  // Key 2 advances selection: 0 -> 1 (New Game -> Load Game)
  const t2 = title.pressKey('2');
  assert.equal(t2.next.mainSelected, 1, 'key 2 advances title selection to 1 (down)');

  // Key 2 advances selection: 1 -> 2 (Load Game -> Special)
  const t2b = title.pressKey('2');
  assert.equal(t2b.next.mainSelected, 2, 'key 2 advances title selection to 2 (down)');

  // Key 8 decreases selection: 2 -> 1 (Special -> Load Game)
  const t8 = title.pressKey('8');
  assert.equal(t8.next.mainSelected, 1, 'key 8 decreases title selection to 1 (up)');

  // Key 8 decreases selection: 1 -> 0 (Load Game -> New Game)
  const t8b = title.pressKey('8');
  assert.equal(t8b.next.mainSelected, 0, 'key 8 decreases title selection to 0 (up)');

  // Key 8 wraps around from 0 to 4 (New Game -> Exit)
  const t8wrap = title.pressKey('8');
  assert.equal(t8wrap.next.mainSelected, 4, 'key 8 wraps title selection 0 -> 4');
});

/* ---------------- 4. Camera-Scroll Case at Map Edge ---------------- */

test('4. Camera-scroll case at map edge matches native direction', () => {
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  const view = {
    dims: { w: 240, h: 600 },
    displayed: { w: 240, h: 400 },
    maxscroll: { x: 0, y: 200 },
  };

  // Test bottom deadzone scroll on key 2 (dirY = +1, DOWN):
  // When cursor is at screen Y = 385 (> 400 - 20 = 380), camera must follow DOWN by +5.
  const atBottomDeadzone = {
    cursor: { x: 120, y: 385 },
    camera: { x: 0, y: 0 },
  };
  const stepDown = playerMoveStep(atBottomDeadzone.cursor, atBottomDeadzone.camera, view, 0, 1, 5);
  assert.equal(stepDown.cursor.y, 390, 'cursor moves down by 5 on key 2');
  assert.equal(stepDown.camera.y, 5, 'camera scrolls down by 5 past bottom deadzone (0x30ef4 parity)');

  // Test top deadzone scroll on key 8 (dirY = -1, UP):
  // When cursor is at screen Y = 15 (< 20), camera must follow UP by -5.
  const atTopDeadzone = {
    cursor: { x: 120, y: 115 },
    camera: { x: 0, y: 100 }, // screen y = 15 < 20
  };
  const stepUp = playerMoveStep(atTopDeadzone.cursor, atTopDeadzone.camera, view, 0, -1, 5);
  assert.equal(stepUp.cursor.y, 110, 'cursor moves up by 5 on key 8');
  assert.equal(stepUp.camera.y, 95, 'camera scrolls up by 5 past top deadzone (0x30ef4 parity)');

  // Test map edge clamp: camera cannot scroll below 0 or above maxscroll.y
  const atTopEdge = {
    cursor: { x: 120, y: 10 },
    camera: { x: 0, y: 0 },
  };
  const stepTopClamp = playerMoveStep(atTopEdge.cursor, atTopEdge.camera, view, 0, -1, 5);
  assert.equal(stepTopClamp.cursor.y, 5, 'cursor clamps near edge');
  assert.equal(stepTopClamp.camera.y, 0, 'camera clamps at 0');
});

/* ---------------- 5. ArrowUp/ArrowDown Agree with 2/8 ---------------- */

test('5. ArrowUp/ArrowDown agree with 8/2 across all contexts (modern numpad)', () => {
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  // Context A: app.js keyActionFor
  const act2 = keyActionFor({ key: '2', code: 'Digit2', target: null });
  const actDown = keyActionFor({ key: 'ArrowDown', code: 'ArrowDown', target: null });
  assert.deepEqual(act2, actDown, 'key 2 and ArrowDown agree in keyActionFor (down)');

  const act8 = keyActionFor({ key: '8', code: 'Digit8', target: null });
  const actUp = keyActionFor({ key: 'ArrowUp', code: 'ArrowUp', target: null });
  assert.deepEqual(act8, actUp, 'key 8 and ArrowUp agree in keyActionFor (up)');

  // Context B: choice list
  const cA = createNativeChoice({ id: 'cA', opcode: 51, labels: ['A', 'B'] });
  const cB = createNativeChoice({ id: 'cB', opcode: 51, labels: ['A', 'B'] });
  assert.equal(cA.handleKey('2').selection, cB.handleKey('ArrowDown').selection, 'key 2 and ArrowDown agree on choice');
  assert.equal(cA.handleKey('8').selection, cB.handleKey('ArrowUp').selection, 'key 8 and ArrowUp agree on choice');

  // Context C: title menu
  const tA = createNativeTitleMenu({ endings: [0, 0, 0] });
  const tB = createNativeTitleMenu({ endings: [0, 0, 0] });
  tA.skipTitleGate(); tA.pressKey('any');
  tB.skipTitleGate(); tB.pressKey('any');
  assert.equal(tA.pressKey('2').next.mainSelected, tB.pressKey('ArrowDown').next.mainSelected, 'key 2 and ArrowDown agree on title');
  assert.equal(tA.pressKey('8').next.mainSelected, tB.pressKey('ArrowUp').next.mainSelected, 'key 8 and ArrowUp agree on title');

  // Context D: minigame input
  const mg2 = wallKeyAction({ key: '2', code: 'Digit2' });
  const mgDown = wallKeyAction({ key: 'ArrowDown', code: 'ArrowDown' });
  assert.deepEqual(mg2, mgDown, 'key 2 and ArrowDown agree in minigame input (down)');

  const mg8 = wallKeyAction({ key: '8', code: 'Digit8' });
  const mgUp = wallKeyAction({ key: 'ArrowUp', code: 'ArrowUp' });
  assert.deepEqual(mg8, mgUp, 'key 8 and ArrowUp agree in minigame input (up)');

  // Context E: minigame wallMove
  assert.equal(wallMove(2, 'up'), 0, 'wallMove up from cell 2 goes to row 0 (cell 0)');
  assert.equal(wallMove(0, 'down'), 2, 'wallMove down from cell 0 goes to row 1 (cell 2)');
});
