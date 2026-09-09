/**
 * Proof suite: Pack-1 Host Input, Minigame Keypad 2/8 Gap, and Saves Hunks (Job J1).
 *
 * Audited IDs:
 * 1. The pack-2 / pack-3 MINIGAME 2/8 gap (Ana, Puzzle, Grasp vs Digi, Timing).
 * 2. cursor-input:
 *    - direction-key-repeat-rate & fast-step-shift-vs-hold (hold acceleration)
 *    - cursor-hidden-move-gate (cursorShow 0 gate)
 * 3. items-inventory host keys:
 *    - key1-cursor-type-toggle (toggle 1 <-> 0 when item armed)
 *    - key3-cycle-preserve-arm (preserve item when cursorType is 0)
 * 4. minigame keyboard:
 *    - steam-keyboard-hold-missing (key hold for dryer heat)
 *    - slate-keyboard-move-missing (slate moves & layer selects)
 *    - lock-numeric-key-aliases-dead (2/8/4/6 for doorlock)
 *    - puzzle-number-keys-missing (1..9 for 3x3 puzzle cells)
 *    - lock-arrow-column-wraps (key side: clamp without wrap)
 * 5. saves hunks:
 *    - recordHappyEndClear / loadRank / clearTime
 *    - loadFromSlot map-105 fallback
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  cycleUseItem,
  resetUseActor,
  movePlayerCursor,
  isRoomIdle,
} from '../src/game/player-actions.js';
import { GameSession } from '../src/game/vm.js';
import {
  createMiniGame,
  createMiniGameController,
} from '../src/minigames/index.js';
import {
  wallKeyAction,
  wallMove,
  steamKeyAction,
  puzzleKeyAction,
  slateKeyAction,
  lockKeyAction,
  minigameKeyAction,
} from '../src/minigames/input.js';
import {
  loadRank,
  storeRank,
  recordHappyEndClear,
  RANK_KEY,
} from '../src/storage/profile.js';
import {
  loadGame,
  NATIVE_FALLBACK_MAP_ID,
} from '../src/storage/saves.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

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

/* ---------------- 1. Key 1 Cursor Type Toggle ---------------- */

test('key1-cursor-type-toggle: resetUseActor cycles cursorType mod 2 when item armed', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(0);
  driveIdle(session);

  // Arm an item in useData
  session.game.useData[0] = 5; // item type 5
  session.game.useCursorIdx = 0; // slot 0
  session.setCursorType(1); // item-use mode
  assert.equal(session.game.cursorType, 1);

  // Press 1 (resetUseActor): toggles 1 -> 0
  resetUseActor(session);
  assert.equal(session.game.cursorType, 0, 'first press toggles cursorType from 1 to 0');
  assert.equal(session.game.useData[0], 5, 'item selection preserved');

  // Press 1 again (resetUseActor): toggles 0 -> 1 (mod 2 cycle @0x2fdd0)
  resetUseActor(session);
  assert.equal(session.game.cursorType, 1, 'second press toggles cursorType from 0 back to 1');
  assert.equal(session.game.useData[0], 5, 'item selection still preserved');

  // When no item is armed (useData[0] === -1): N = 1, forces 0
  session.game.useData[0] = -1;
  resetUseActor(session);
  assert.equal(session.game.cursorType, 0, 'with no item, cursorType stays 0');
});

/* ---------------- 2. Key 3 Cycle Preserve Arm ---------------- */

test('key3-cycle-preserve-arm: cycleUseItem preserves item when cursorType is 0', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(0);
  driveIdle(session);

  // Put two items in itemSlots
  session.game.itemSlots.push(10);
  session.game.itemSlots.push(20);
  session.game.useData[0] = 10;
  session.game.useData[1] = 0;
  session.game.useCursorIdx = 0;
  session.setCursorType(0); // dropped to inspect mode via key 1

  // Press 3 (cycleUseItem): flag = 1 (@0x30cc0), returns 1 immediately, preserving slot 0
  const result = cycleUseItem(session);
  assert.equal(result.slot, 0, 'preserves slot 0');
  assert.equal(result.type, 10, 'preserves item 10');
  assert.equal(result.preserved, true, 'flagged as preserved');
  assert.equal(session.game.cursorType, 1, 're-arms cursorType to 1');

  // Subsequent press 3 while cursorType === 1: advances to slot 1
  const result2 = cycleUseItem(session);
  assert.equal(result2.slot, 1, 'advances to slot 1');
  assert.equal(result2.type, 20, 'advances to item 20');
});

/* ---------------- 3. Cursor Hidden Move Gate ---------------- */

test('cursor-hidden-move-gate: movePlayerCursor is gated when cursorVisible is false', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(0);
  driveIdle(session);

  const initialY = session.snapshot().cursor.y;

  // Normal move: succeeds
  movePlayerCursor(session, session.snapshot(), 0, 1);
  assert.equal(session.snapshot().cursor.y, initialY + 5);

  // Hide cursor (Cursor_setCursorShow @0x30228 -> 0)
  session.game.cursorVisible = false;

  // Move while hidden: Cursor_MoveAndCheck @0x31644 bails immediately
  const result = movePlayerCursor(session, session.snapshot(), 0, 1);
  assert.equal(result.snapshot.cursor.y, initialY + 5, 'cursor does NOT move while hidden');
  assert.equal(session.snapshot().cursor.y, initialY + 5, 'session cursor unchanged');
});

/* ---------------- 4. Minigame Keyboard: Steam / Dryer ---------------- */

test('steam-keyboard-hold-missing: steamKeyAction and controller heat hold', () => {
  assert.equal(steamKeyAction({ key: '5' }).kind, 'hold');
  assert.equal(steamKeyAction({ key: 'Enter' }).kind, 'hold');
  assert.equal(steamKeyAction({ key: ' ' }).kind, 'hold');
  assert.equal(steamKeyAction({ key: '2' }).direction, 'down');
  assert.equal(steamKeyAction({ key: '8' }).direction, 'up');
  assert.equal(steamKeyAction({ key: '4' }).direction, 'left');
  assert.equal(steamKeyAction({ key: '6' }).direction, 'right');

  // Test controller routing for steam (ID 1)
  const session = createMiniGame(1);
  let t = 0;
  const ctl = createMiniGameController(session, {
    now: () => t,
    scheduler: { requestFrame: () => 1, cancelFrame: () => {} },
    autoStart: false,
  });

  // Dismiss intro popup
  ctl.confirm();
  assert.equal(session.snapshot().popup, -1);

  // Route keydown '5': starts press on selected cell
  const resDown = ctl.routeKeyEvent({ key: '5' });
  assert.equal(resDown.handled, true);
  assert.notEqual(session.snapshot().holding, null, 'press armed by keydown');

  // Route keyup '5': releases hold
  const resUp = ctl.routeKeyUp({ key: '5' });
  assert.equal(resUp, true);
  assert.equal(session.snapshot().holding, null, 'hold released by keyup');

  ctl.destroy();
});

/* ---------------- 5. Minigame Keyboard: Slate ---------------- */

test('slate-keyboard-move-missing: slateKeyAction and controller slateMove & layer selection', () => {
  assert.equal(slateKeyAction({ key: '2' }).direction, 'down');
  assert.equal(slateKeyAction({ key: '8' }).direction, 'up');
  assert.equal(slateKeyAction({ key: '4' }).direction, 'left');
  assert.equal(slateKeyAction({ key: '6' }).direction, 'right');
  assert.equal(slateKeyAction({ key: '*' }).layer, 0);
  assert.equal(slateKeyAction({ key: '0' }).layer, 1);
  assert.equal(slateKeyAction({ key: '#' }).layer, 2);
  assert.equal(slateKeyAction({ key: 'Escape' }).kind, 'exit');

  // Test controller routing for slate (ID 3)
  const session = createMiniGame(3);
  let t = 0;
  const ctl = createMiniGameController(session, {
    now: () => t,
    scheduler: { requestFrame: () => 1, cancelFrame: () => {} },
    autoStart: false,
  });

  ctl.confirm(); // dismiss intro
  assert.equal(session.snapshot().popup, -1);

  const pos0 = { ...session.snapshot().positions[0] };
  ctl.routeKeyEvent({ key: 'ArrowUp' });
  assert.ok(session.snapshot().positions[0].y < pos0.y, 'ArrowUp moves selected layer up (from bottom limit)');

  ctl.routeKeyEvent({ key: '0' });
  assert.equal(session.snapshot().selectedLayer, 1, 'key 0 selects layer 1');

  ctl.routeKeyEvent({ key: '#' });
  assert.equal(session.snapshot().selectedLayer, 2, 'key # selects layer 2');

  ctl.routeKeyEvent({ key: '*' });
  assert.equal(session.snapshot().selectedLayer, 0, 'key * selects layer 0');

  ctl.destroy();
});

/* ---------------- 6. Minigame Keyboard: Lock ---------------- */

test('lock-numeric-key-aliases-dead & lock-arrow-column-wraps: 2/8/4/6 and clamped columns', () => {
  // ArrowLeft / '4' clamps without wrapping
  assert.equal(lockKeyAction({ key: 'ArrowLeft' }, 0).index, 0, 'Left at col 0 stays 0');
  assert.equal(lockKeyAction({ key: '4' }, 0).index, 0, 'key 4 at col 0 stays 0');
  assert.equal(lockKeyAction({ key: 'ArrowRight' }, 0).index, 1, 'Right at col 0 goes to 1');
  assert.equal(lockKeyAction({ key: '6' }, 2).index, 2, 'key 6 at col 2 stays 2 (NO WRAP)');

  // 2 and 8 are digit adjustments
  assert.equal(lockKeyAction({ key: '2' }).dir, 'down');
  assert.equal(lockKeyAction({ key: '8' }).dir, 'up');

  // Test controller routing for lock (ID 4)
  const session = createMiniGame(4);
  let t = 0;
  const ctl = createMiniGameController(session, {
    now: () => t,
    scheduler: { requestFrame: () => 1, cancelFrame: () => {} },
    autoStart: false,
  });

  ctl.confirm();
  assert.equal(session.snapshot().popup, -1);

  // Left at col 0 clamps
  ctl.routeKeyEvent({ key: 'ArrowLeft' });
  assert.equal(session.snapshot().selectedDigit, 0, 'col 0 clamps on left');

  // 6 moves to col 1
  ctl.routeKeyEvent({ key: '6' });
  assert.equal(session.snapshot().selectedDigit, 1, 'key 6 moves to col 1');

  // 6 moves to col 2
  ctl.routeKeyEvent({ key: '6' });
  assert.equal(session.snapshot().selectedDigit, 2, 'key 6 moves to col 2');

  // 6 at col 2 stays 2
  ctl.routeKeyEvent({ key: '6' });
  assert.equal(session.snapshot().selectedDigit, 2, 'key 6 at col 2 clamps (no wrap)');

  // 8 steps digit on col 2
  const dBefore = session.snapshot().digits[2];
  ctl.routeKeyEvent({ key: '8' });
  assert.notEqual(session.snapshot().digits[2], dBefore, 'key 8 steps digit');

  ctl.destroy();
});

/* ---------------- 7. Minigame Keyboard: Puzzle ---------------- */

test('puzzle-number-keys: 1..9 address board cells by PC-numpad position', () => {
  // S24-06: 7/8/9 top row, 4/5/6 middle, 1/2/3 bottom (native '1'..'9' stay
  // cells 0..8 in MiniGame_KeyProc 0x548bc; the browser adapter flips).
  for (let i = 1; i <= 9; i += 1) {
    const row = Math.floor((i - 1) / 3), col = (i - 1) % 3;
    assert.equal(puzzleKeyAction({ key: String(i) }).cell, (2 - row) * 3 + col);
  }

  // Test controller routing for puzzle (ID 2)
  const session = createMiniGame(2);
  let t = 0;
  const ctl = createMiniGameController(session, {
    now: () => t,
    scheduler: { requestFrame: () => 1, cancelFrame: () => {} },
    autoStart: false,
  });

  ctl.confirm(); // dismiss intro
  assert.equal(session.snapshot().popup, -1);

  // Find cell adjacent to empty (PUZ_EMPTY is 99)
  const empty = session.snapshot().board.indexOf(99);
  // An adjacent cell: if empty is 8, 7 is adjacent
  const adj = empty === 8 ? 7 : (empty === 0 ? 1 : empty - 1);
  // S24-06: the digit addressing a cell is flipped under the PC numpad rule.
  const key = String(((2 - Math.floor(adj / 3)) * 3 + (adj % 3)) + 1);
  const valAtAdj = session.snapshot().board[adj];

  ctl.routeKeyEvent({ key });
  assert.equal(session.snapshot().board[empty], valAtAdj, 'cell moved into empty spot');

  ctl.destroy();
});

/* ---------------- 8. Saves: Ranking Record & Fallback ---------------- */

test('saves: recordHappyEndClear stores rank and loadGame falls back to map 105', () => {
  const storage = createMemoryStorage();

  // Initially rank file does not exist
  const initialRank = loadRank(storage);
  assert.equal(initialRank.isRankFileExist, false);

  // Record clear time: 125000 ms -> 125 seconds
  recordHappyEndClear(storage, 125000);
  const rank = loadRank(storage);
  assert.equal(rank.isRankFileExist, true);
  assert.equal(rank.records[0], 125);
  assert.equal(rank.records[1], 125); // best rank

  // Load from empty/corrupt slot with fallbackToNewGame: true
  const restored = loadGame(storage, 'manual:0', {
    mapsJson,
    spritesJson,
    imageDimensions,
  }, { fallbackToNewGame: true });

  assert.equal(restored.fallback, true);
  assert.equal(restored.mapId, NATIVE_FALLBACK_MAP_ID);
  assert.equal(restored.mapId, 105);
});
