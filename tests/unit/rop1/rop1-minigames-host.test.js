// Consolidated unit suite (3 source files): tests/unit/rop1/rop1-minigames-host.test.js
import { describe as __suiteDescribe } from 'node:test';
import { isRoomIdle, movePlayerCursor } from '../../../src/packs/rop1/application/player-actions.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createMiniGame } from '../../../src/packs/rop1/presentation/minigames/index.js';
import { wallKeyAction, wallMove } from '../../../src/packs/rop1/domain/minigames/input.js';
import { mountMiniGame } from '../../../src/packs/rop1/presentation/minigames/view.js';
import { roP2SecondaryKeyCode } from '../../../src/packs/rop2/presentation/ui/secondary.js';
import { cursorDirForKey, ROP3_KEYS } from '../../../src/packs/rop3/presentation/ui/frames.js';
import { createNativeChoice } from '../../../src/packs/rop1/presentation/ui/native-choice.js';
import { createNativeTitleMenu, keyForEvent } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { keyActionFor } from '../../../src/packs/rop1/adapters/input-router.js';
import { secondaryKeyCode } from '../../../src/packs/rop1/adapters/menus-secondary.js';
import { readRop1HostFile } from '../../helpers/rop1-host-test-harness.js';
import { Linter } from 'eslint';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { describe, it } from 'node:test';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/keypad-numpad-convention.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("keypad-numpad-convention", async () => {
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

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));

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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/minigame-handoff-inspector.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("minigame-handoff-inspector", async () => {
/** Minigame-handoff inspector regression (host/VM seam, no browser).
 *
 * Real-browser evidence (.analysis/qa/fresh-ending1-final): the fresh route
 * reached the genuine minigame0 handoff, but `#inspector pre` stayed at the
 * pre-tick `yieldTo` snapshot for 30s because gameStep()'s mount branch
 * returns before renderGame (which owns the inspector refresh) and the
 * frameLoop early-returns while the pack is mounted.
 *
 * Contract under test, via genuine parser ASTs (ESLint Linter, no regex
 * shape claims, no new deps):
 *  1. gameStep()'s `snap.wait === 'minigame'` branch refreshes the
 *     read-only inspector behind the existing INSPECT gate.
 *  2. That branch performs no room advancement or paint acknowledgement:
 *     no session.tick, no didRender, no renderGame.
 *  3. buildInspector() renders the current snapshot (lastSnap).
 * Negative canaries prove the rule is not blind.
 */

const FRAME_LOOP_SRC = readRop1HostFile('src/packs/rop1/adapters/frame-loop.js');
const CHROME_FRAME_SRC = readRop1HostFile('src/packs/rop1/adapters/chrome-frame.js');

function visit(node, cb) {
  if (!node || typeof node.type !== 'string') return;
  cb(node);
  for (const key of Object.keys(node)) {
    if (key === 'parent') continue;
    const child = node[key];
    if (Array.isArray(child)) {
      for (const item of child) visit(item, cb);
    } else if (child && typeof child.type === 'string') {
      visit(child, cb);
    }
  }
}

const isSnapWaitMinigame = (node) => node
  && node.type === 'BinaryExpression'
  && node.operator === '==='
  && ((node.left?.type === 'MemberExpression'
    && node.left.object?.name === 'snap'
    && node.left.property?.name === 'wait'
    && node.right?.value === 'minigame')
    || (node.right?.type === 'MemberExpression'
      && node.right.object?.name === 'snap'
      && node.right.property?.name === 'wait'
      && node.left?.value === 'minigame'));

const testHasMinigame = (node) => {
  if (node?.type === 'LogicalExpression') return isSnapWaitMinigame(node.left) || isSnapWaitMinigame(node.right);
  return isSnapWaitMinigame(node);
};

/**
 * Names a call reaches: a direct callee (`mountMinigame(..)`, `.tick(..)`) or
 * the lane dispatcher form the modular frame loop uses
 * (`callLane(c, 'mountMinigame', ..)`).
 */
function callNames(node) {
  const callee = node.callee;
  if (callee?.type === 'Identifier') {
    const out = [callee.name];
    if (callee.name === 'callLane' || callee.name === 'callApi') {
      for (const arg of node.arguments ?? []) {
        if (arg?.type === 'Literal' && typeof arg.value === 'string') out.push(arg.value);
      }
    }
    return out;
  }
  if (callee?.type === 'MemberExpression' && !callee.computed && callee.property?.name) {
    return [callee.property.name];
  }
  return [];
}

function branchCalls(branch, names) {
  const found = new Set();
  visit(branch, (node) => {
    if (node.type !== 'CallExpression') return;
    for (const name of callNames(node)) if (names.has(name)) found.add(name);
  });
  return found;
}

function branchHasInspectRefresh(branch) {
  let ok = false;
  visit(branch, (node) => {
    if (node.type === 'IfStatement'
      && node.test?.type === 'Identifier'
      && node.test.name === 'INSPECT'
      && branchCalls(node, new Set(['buildInspector'])).has('buildInspector')) {
      ok = true;
    }
  });
  return ok;
}

const handoffRule = {
  meta: {
    schema: [{
      type: 'object',
      properties: { mode: { enum: ['mount', 'inspector'] } },
      additionalProperties: false,
    }],
  },
  create(context) {
    const mode = context.options?.[0]?.mode ?? 'mount';
    return {
      'Program:exit'(program) {
        if (mode === 'inspector') {
          let inspector = null;
          visit(program, (node) => {
            if (node.type === 'FunctionDeclaration' && node.id?.name === 'buildInspector') inspector = node;
          });
          if (!inspector) {
            context.report({ node: program, message: 'handoff: buildInspector() not found' });
            return;
          }
          let readsSnap = false;
          visit(inspector, (node) => {
            if (node.type === 'Identifier' && node.name === 'lastSnap') readsSnap = true;
          });
          if (!readsSnap) {
            context.report({ node: inspector, message: 'handoff: buildInspector() must render the current snapshot' });
          }
          return;
        }
        let mountOwner = null;
        let gameStep = null;
        visit(program, (node) => {
          if (node.type !== 'FunctionDeclaration') return;
          if (node.id?.name === 'handleMinigameWait') mountOwner = node;
          if (node.id?.name === 'gameStep') gameStep = node;
        });
        if (!mountOwner) mountOwner = gameStep;
        if (!mountOwner) {
          context.report({ node: program, message: 'handoff: minigame mount owner not found' });
          return;
        }
        let branch = mountOwner;
        if (mountOwner.id?.name === 'gameStep') {
          branch = null;
          visit(mountOwner, (node) => {
            if (node.type === 'IfStatement' && testHasMinigame(node.test)) branch = node.consequent;
          });
          if (!branch) {
            context.report({ node: mountOwner, message: 'handoff: snap.wait === minigame branch not found' });
            return;
          }
        }
        const calls = branchCalls(branch, new Set(['mountMinigame', 'renderGame', 'tick', 'didRender']));
        if (!calls.has('mountMinigame')) {
          context.report({ node: branch, message: 'handoff: mount branch must mount the pack view' });
        }
        if (!branchHasInspectRefresh(branch)) {
          context.report({ node: branch, message: 'handoff: mount branch must refresh the read-only inspector behind the INSPECT gate' });
        }
        for (const forbidden of ['renderGame', 'tick', 'didRender']) {
          if (calls.has(forbidden)) {
            context.report({ node: branch, message: `handoff: mount branch must not advance or paint the room (${forbidden})` });
          }
        }
      },
    };
  },
};

function lint(code, mode = 'mount') {
  const linter = new Linter();
  return linter.verify(code, {
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    plugins: { handoff: { rules: { seam: handoffRule } } },
    rules: { 'handoff/seam': ['error', { mode }] },
  });
}

test('gameStep minigame branch refreshes the inspector with no room advance', () => {
  assert.deepEqual(lint(FRAME_LOOP_SRC, 'mount').map((m) => m.message), []);
  assert.deepEqual(lint(CHROME_FRAME_SRC, 'inspector').map((m) => m.message), []);
});

test('negative canary: missing refresh is reported', () => {
  const bad = `function gameStep() {
    const snap = session.snapshot();
    if (snap.wait === 'minigame' && !mg) {
      mountMinigame(snap.pendingRequest?.id);
      return;
    }
  }
  function buildInspector() {
    if (!manifest) return;
    render(lastSnap);
  }`;
  const messages = lint(bad).map((m) => m.message);
  assert.ok(messages.some((m) => m.includes('INSPECT gate')), `expected refresh report, got ${JSON.stringify(messages)}`);
});

test('negative canary: room paint in the mount branch is reported', () => {
  const bad = `function gameStep() {
    const snap = session.snapshot();
    if (snap.wait === 'minigame' && !mg) {
      mountMinigame(snap.pendingRequest?.id);
      if (INSPECT) buildInspector();
      renderGame(token);
      return;
    }
  }
  function buildInspector() {
    if (!manifest) return;
    render(lastSnap);
  }`;
  const messages = lint(bad).map((m) => m.message);
  assert.ok(messages.some((m) => m.includes('renderGame')), `expected paint report, got ${JSON.stringify(messages)}`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/minigames-input.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("minigames-input", async () => {
/** Bounded ID0 native input + cancellation regressions (session + view). */

/* ---- session boundary ---- */

const interact = (s) => {
  s.dispatch({ type: 'confirm' });
  assert.equal(s.snapshot().popup, -1);
  return s;
};

describe('minigame0 input: session confirm-hit + exit no-op', () => {
  it('instructions confirm enters play without a wall hit', () => {
    const s = createMiniGame(0);
    s.dispatch({ type: 'confirm' });
    assert.equal(s.snapshot().popup, -1);
    assert.deepEqual(s.snapshot().counters, [0, 0, 0, 0, 0, 0]);
  });

  it('active confirm hits the selected region exactly once', () => {
    const s = interact(createMiniGame(0));
    s.dispatch({ type: 'select', index: 3 });
    s.dispatch({ type: 'confirm' });
    assert.deepEqual(s.snapshot().counters, [0, 0, 0, 1, 0, 0]);
    assert.equal(s.snapshot().selected, 3);
    assert.equal(s.snapshot().popup, -1);
  });

  it('confirm-hit respects the 15 cap and needs all six', () => {
    const s = interact(createMiniGame(0));
    for (let r = 0; r < 6; r += 1) {
      s.dispatch({ type: 'select', index: r });
      for (let i = 0; i < 15; i += 1) s.dispatch({ type: 'confirm' });
    }
    assert.equal(s.snapshot().popup, 2);
    // Extra confirms after success acknowledge once, then complete.
    s.dispatch({ type: 'confirm' });
    assert.equal(s.takeResult().outcome, 'success');
  });

  it('five at 15 plus one at 14 stays in interaction', () => {
    const s = interact(createMiniGame(0));
    for (let r = 0; r < 6; r += 1) {
      const n = r === 5 ? 14 : 15;
      for (let i = 0; i < n; i += 1) s.dispatch({ type: 'hit', index: r });
    }
    assert.equal(s.snapshot().popup, -1);
  });

  it('active exit is a native no-op: no result/counter/timer change', () => {
    const s = interact(createMiniGame(0));
    s.dispatch({ type: 'hit', index: 1 });
    const before = s.snapshot();
    assert.equal(s.isTimerRunning(), true);
    s.dispatch({ type: 'exit' });
    const after = s.snapshot();
    assert.deepEqual(after.counters, before.counters);
    assert.equal(after.popup, -1);
    assert.equal(after.selected, before.selected);
    assert.equal(s.peekResult(), null);
    assert.equal(s.isTimerRunning(), true);
  });

  it('result confirm acknowledges once; exit outside interaction throws', () => {
    const s = interact(createMiniGame(0));
    for (let r = 0; r < 6; r += 1) {
      for (let i = 0; i < 15; i += 1) s.dispatch({ type: 'hit', index: r });
    }
    assert.equal(s.snapshot().popup, 2);
    s.dispatch({ type: 'confirm' });
    assert.equal(s.takeResult().outcome, 'success');
    const t = createMiniGame(0);
    assert.throws(() => t.dispatch({ type: 'exit' }), /interaction/);
  });
});

/* ---- pure key helper ---- */

describe('minigame0 input: wall key mapping + 2x3 bounds', () => {
  it('arrows and 2/4/6/8 map to moves; Enter/Space/5 to confirm; Escape to cancel', () => {
    assert.deepEqual(wallKeyAction({ key: 'ArrowUp' }), { kind: 'move', direction: 'up', allowRepeat: true });
    assert.deepEqual(wallKeyAction({ key: 'ArrowDown' }), { kind: 'move', direction: 'down', allowRepeat: true });
    assert.deepEqual(wallKeyAction({ key: 'ArrowLeft' }), { kind: 'move', direction: 'left', allowRepeat: true });
    // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
    assert.equal(wallKeyAction({ key: '2' }).direction, 'down');
    assert.equal(wallKeyAction({ key: '8' }).direction, 'up');
    assert.equal(wallKeyAction({ key: '4' }).direction, 'left');
    assert.equal(wallKeyAction({ key: '6' }).direction, 'right');
    assert.equal(wallKeyAction({ code: 'Numpad2' }).direction, 'down');
    assert.equal(wallKeyAction({ code: 'Numpad8' }).direction, 'up');
    assert.equal(wallKeyAction({ code: 'Digit5' }).kind, 'confirm');
    assert.equal(wallKeyAction({ key: '5' }).kind, 'confirm');
    assert.equal(wallKeyAction({ key: 'Enter' }).kind, 'confirm');
    assert.equal(wallKeyAction({ key: ' ' }).kind, 'confirm');
    assert.equal(wallKeyAction({ key: 'Escape' }).kind, 'cancel');
  });

  it('2x3 selection clamps with no wrap', () => {
    assert.equal(wallMove(0, 'up'), 0);
    assert.equal(wallMove(0, 'left'), 0);
    assert.equal(wallMove(0, 'right'), 1);
    assert.equal(wallMove(0, 'down'), 2);
    assert.equal(wallMove(1, 'right'), 1);
    assert.equal(wallMove(1, 'down'), 3);
    assert.equal(wallMove(4, 'down'), 4);
    assert.equal(wallMove(5, 'down'), 5);
    assert.equal(wallMove(5, 'right'), 5);
    assert.equal(wallMove(4, 'up'), 2);
    assert.equal(wallMove(3, 'left'), 2);
  });

  it('IME/editable/modifier guards stay typing', () => {
    assert.equal(wallKeyAction({ key: '5', isComposing: true }), null);
    assert.equal(wallKeyAction({ key: '5', ctrlKey: true }), null);
    assert.equal(wallKeyAction({ key: '5', metaKey: true }), null);
    assert.equal(wallKeyAction({ key: '5', altKey: true }), null);
    assert.equal(wallKeyAction({ key: '5', target: { tagName: 'INPUT' } }), null);
    assert.equal(wallKeyAction({ key: '5', target: { tagName: 'TEXTAREA' } }), null);
    assert.equal(wallKeyAction({ key: 'ArrowUp', target: { isContentEditable: true } }), null);
  });
});

/* ---- mounted view keyboard (extended DOM double) ---- */

const docState = { capture: null };

class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.className = '';
    this.textContent = '';
    this.style = {};
    this.children = [];
    this._parent = null;
    this._listeners = [];
    this._attrs = new Map();
    this.disabled = false;
    this.type = '';
    this._html = '';
  }
  get parentNode() { return this._parent; }
  set innerHTML(v) {
    this._html = String(v);
    for (const c of this.children) c._parent = null;
    this.children = [];
  }
  get innerHTML() { return this._html; }
  append(...nodes) {
    for (const n of nodes) {
      n._parent = this;
      this.children.push(n);
    }
  }
  contains(node) {
    if (node === this) return true;
    return (this.children || []).some((c) => c === node || (typeof c.contains === 'function' && c.contains(node)));
  }
  focus() {
    if (globalThis.document) globalThis.document.activeElement = this;
  }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  getAttribute(k) { return this._attrs.get(k) ?? null; }
  addEventListener(type, fn, opts = {}) {
    const rec = { type, fn };
    this._listeners.push(rec);
    const sig = opts?.signal;
    if (sig) {
      if (sig.aborted) this._listeners.splice(this._listeners.indexOf(rec), 1);
      else sig.addEventListener('abort', () => {
        const i = this._listeners.indexOf(rec);
        if (i >= 0) this._listeners.splice(i, 1);
      }, { once: true });
    }
  }
  dispatchEvent(ev) {
    if (typeof ev.preventDefault !== 'function') {
      ev.preventDefault = () => { ev.defaultPrevented = true; };
    }
    if (typeof ev.stopPropagation !== 'function') {
      ev.stopPropagation = () => { ev._stopped = true; };
    }
    let target = this;
    ev.target = target;
    // Document capture first (host-order faithful: app bubble handler was
    // registered before the view, so only view capture can pre-empt it).
    if (ev.bubbles !== false && globalThis.document?.__emitCapture) {
      globalThis.document.__emitCapture(ev);
    }
    if (!ev._stopped) {
      let node = target;
      while (node) {
        for (const l of [...node._listeners]) {
          if (l.type === ev.type) l.fn.call(node, ev);
        }
        if (ev.bubbles === false || ev._stopped) break;
        node = node._parent;
      }
    }
    if (!ev._stopped && ev.bubbles !== false && globalThis.document?.__emitBubble) {
      globalThis.document.__emitBubble(ev);
    }
    return true;
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click', bubbles: true });
  }
}

function makeDom() {
  const docListeners = new Map();
  const document = {
    activeElement: null,
    createElement(tag) { return new El(tag); },
    addEventListener(type, fn, opts = {}) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      const rec = { fn, capture: opts?.capture === true };
      docListeners.get(type).push(rec);
      const sig = opts?.signal;
      if (sig) sig.addEventListener('abort', () => {
        docListeners.set(type, (docListeners.get(type) || []).filter((r) => r !== rec));
      }, { once: true });
    },
    __emitCapture(ev) {
      for (const r of [...(docListeners.get(ev.type) || [])]) {
        if (r.capture) {
          r.fn(ev);
          if (ev._stopped) break;
        }
      }
    },
    __emitBubble(ev) {
      for (const r of [...(docListeners.get(ev.type) || [])]) {
        if (!r.capture) {
          r.fn(ev);
          if (ev._stopped) break;
        }
      }
    },
    __docListenerCount(type) { return (docListeners.get(type) || []).length; },
  };
  const win = { addEventListener() {}, emit() {} };
  return { document, window: win };
}

const prevGlobals = {};
function useDom(t) {
  const dom = makeDom();
  prevGlobals.document = globalThis.document;
  prevGlobals.window = globalThis.window;
  globalThis.document = dom.document;
  globalThis.window = dom.window;
  docState.capture = null;
  t.afterEach(() => {
    globalThis.document = prevGlobals.document;
    globalThis.window = prevGlobals.window;
    docState.capture = null;
  });
  return dom;
}

const walk = (root, pred, out = []) => {
  if (pred(root)) out.push(root);
  for (const c of root.children || []) walk(c, pred, out);
  return out;
};
const byClass = (root, cls) => walk(root, (n) => (n.className || '').split(' ').includes(cls));

function clock() {
  let t = 0;
  const pending = new Map();
  let next = 1;
  const scheduler = {
    requestFrame(cb) { const id = next++; pending.set(id, cb); return id; },
    cancelFrame(id) { pending.delete(id); },
    pending: () => pending.size,
  };
  return { scheduler, now: () => t, advance(ms) { t += ms; } };
}

const key = (k, extra = {}) => ({
  type: 'keydown', key: k, bubbles: true, defaultPrevented: false, ...extra,
});

describe('minigame0 view: native keyboard + cancellation', () => {
  it('instructions Escape/confirm enter play with no hit; exit stays disabled', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    const footer = byClass(root, 'mg-btn').filter((b) => b.textContent === '확인' || b.textContent === '나가기');
    const confirmBtn = footer.find((b) => b.textContent === '확인');
    const exitBtn = footer.find((b) => b.textContent === '나가기');
    assert.equal(exitBtn.disabled, true);
    root.dispatchEvent(key('Escape'));
    assert.equal(handle.session.snapshot().popup, -1);
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    handle.destroy();
  });

  it('active arrows move within bounds, 5/Enter hit once, Escape no-ops running', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    const wallBtns = () => byClass(root, 'mg-btn').filter((b) => (b.textContent || '').startsWith('벽'));
    assert.equal(wallBtns().length, 6);
    // Left at col 0 clamps: selection stays 0, no hit.
    root.dispatchEvent(key('ArrowLeft'));
    assert.equal(handle.session.snapshot().selected, 0);
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    root.dispatchEvent(key('ArrowRight'));
    assert.equal(handle.session.snapshot().selected, 1);
    root.dispatchEvent(key('6')); // right at bound stays 1
    assert.equal(handle.session.snapshot().selected, 1);
    root.dispatchEvent(key('ArrowDown'));
    assert.equal(handle.session.snapshot().selected, 3);
    // Numpad 5 hits selected exactly once.
    root.dispatchEvent(key('5', { code: 'Numpad5' }));
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 1, 0, 0]);
    // Active Escape: no return, still running, counters unchanged.
    const exits = [];
    assert.equal(handle.session.snapshot().popup, -1);
    root.dispatchEvent(key('Escape'));
    assert.equal(handle.session.snapshot().popup, -1);
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 1, 0, 0]);
    assert.equal(handle.session.peekResult(), null);
    assert.equal(handle.session.isTimerRunning(), true);
    assert.deepEqual(exits, []);
    // Active exit button stays disabled and never returns.
    const exitBtn = byClass(root, 'mg-btn').find((b) => b.textContent === '나가기');
    assert.equal(exitBtn.disabled, true);
    exitBtn.click();
    assert.equal(handle.session.peekResult(), null);
    handle.destroy();
  });

  it('focused wall Enter/Space use native activation exactly once (no double)', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    const first = byClass(root, 'mg-btn').find((b) => (b.textContent || '').startsWith('벽 1'));
    // Browser-faithful: keydown on the focused button must not synthesize a
    // hit; the following native click hits exactly once.
    first.dispatchEvent(key('Enter'));
    assert.equal(handle.session.snapshot().counters[0], 0);
    first.click();
    assert.equal(handle.session.snapshot().counters[0], 1);
    first.dispatchEvent(key(' ', { code: 'Space' }));
    assert.equal(handle.session.snapshot().counters[0], 1);
    first.click();
    assert.equal(handle.session.snapshot().counters[0], 2);
    assert.equal(handle.session.snapshot().selected, 0);
    handle.destroy();
  });

  it('modifier/IME/editable keys are ignored; destroy cleans up', async (t) => {
    const dom = useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    assert.equal(dom.document.__docListenerCount('keydown'), 1);
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    root.dispatchEvent(key('5', { ctrlKey: true }));
    root.dispatchEvent(key('ArrowUp', { isComposing: true }));
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    assert.equal(handle.session.snapshot().selected, 0);
    handle.destroy();
    assert.equal(container.children.length, 0);
    assert.equal(dom.document.__docListenerCount('keydown'), 0);
    assert.throws(() => handle.controller.confirm(), /destroyed/);
  });
});

describe('minigame0 view: host-order ownership (app handler registered first)', () => {
  // Faithful to the Pack-1 keyboard router: confirm preventDefaults even while mg exists,
  // then does nothing (screen game + mg). Registered BEFORE mount, bubble.
  const mountHostFirst = (dom) => {
    let hostPrevented = 0;
    dom.document.addEventListener('keydown', (ev) => {
      const k = ev.key ?? '';
      if (k === 'Enter' || k === ' ' || k === '5') {
        ev.preventDefault();
        hostPrevented += 1;
      }
    });
    return () => hostPrevented;
  };

  it('capture owns entry/body confirms before the host bubble handler', async (t) => {
    const dom = useDom(t);
    const hostPrevented = mountHostFirst(dom);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    // Focus outside the panel (body-equivalent): bubble fallback alone
    // would lose to the earlier host preventDefault; capture must win.
    root.dispatchEvent(key('Enter'));
    assert.equal(handle.session.snapshot().popup, -1);
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    root.dispatchEvent(key('5', { code: 'Digit5' }));
    assert.deepEqual(handle.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    assert.equal(hostPrevented(), 0);
    handle.destroy();
  });

  it('non-ID0 families keep legacy local-only keys (no new global capture)', async (t) => {
    const dom = useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 2, now: ck.now, scheduler: ck.scheduler });
    assert.equal(dom.document.__docListenerCount('keydown'), 0);
    handle.destroy();
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
