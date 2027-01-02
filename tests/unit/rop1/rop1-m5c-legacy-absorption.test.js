// M5c contract test: verifies Pack 1 legacy absorption, Classic promotion,
// shared-to-pack elimination, and retained entry/launcher boundaries.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ROP1_PACK } from '../../../src/game/registry.js';
import { MINIGAME_IDS } from '../../../src/packs/rop1/domain/minigames/constants.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import {
  CHECKPOINT_FORMAT,
  saveGame,
  peekSave,
  loadGame,
} from '../../../src/packs/rop1/application/saves.js';
import { planMiniBackgroundDrawList } from '../../../src/packs/rop1/presentation/render/minigame-fb565.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

test('legacy src/minigames, src/render, src/storage/saves.js, and platform minigame-fb565.js are retired', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'src/minigames')), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'src/render')), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'src/storage/saves.js')), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'src/platform/classic/minigame-fb565.js')), false);
});

test('src/game and src/ui contain only shared launcher/shell modules', () => {
  const gameEntries = fs.readdirSync(path.join(ROOT, 'src/game')).sort();
  assert.deepEqual(gameEntries, ['active-pack.js', 'packs', 'registry.js', 'series-list.js']);
  const gamePacks = fs.readdirSync(path.join(ROOT, 'src/game/packs')).sort();
  assert.deepEqual(gamePacks, ['rop1-pack.js', 'rop2-pack.js', 'rop3-pack.js', 'rop4-pack.js']);
  const uiEntries = fs.readdirSync(path.join(ROOT, 'src/ui')).sort();
  assert.deepEqual(uiEntries, ['frame-shell.js', 'game-select.js', 'gesture-gate.js']);
});

test('ROP1_PACK.minigames.ids preserves reference identity with MINIGAME_IDS', () => {
  assert.equal(ROP1_PACK.minigames.ids, MINIGAME_IDS);
  assert.deepEqual([...MINIGAME_IDS], [0, 1, 2, 3, 4, 5, 6]);
});

test('GameSession and saveGame/peekSave/loadGame operate cleanly from src/packs/rop1/application/', () => {
  assert.equal(typeof GameSession, 'function');
  assert.equal(CHECKPOINT_FORMAT, 'roomofprey-checkpoint-v1');
  const map = new Map();
  const storage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
  const fakeSession = {
    gamePack: ROP1_PACK,
    snapshot: () => ({
      error: null,
      wait: null,
      queue: [],
      pendingRequest: null,
      pendingMapId: null,
    }),
    exportCheckpoint: ({ timerRemainingMs }) => ({
      kind: 'room-checkpoint',
      version: 1,
      mapId: 105,
      route: 0,
      timerRemainingMs,
    }),
  };
  const saved = saveGame(storage, 'quick:0', fakeSession, { timerRemainingMs: 1234, playtimeMs: 5678 });
  assert.equal(saved.key, 'roomofprey.save.quick:0');
  const peeked = peekSave(storage, 'quick:0');
  assert.equal(peeked?.ok, true);
  assert.equal(peeked?.envelope?.playtimeMs, 5678);
  assert.equal(typeof loadGame, 'function');
});

test('planMiniBackgroundDrawList executes from src/packs/rop1/presentation/render/minigame-fb565.js', () => {
  const list = planMiniBackgroundDrawList(0, null, null);
  assert.equal(list.schema, 'rop1-draw-list/1');
  assert.equal(list.owner, 'rop1-minigame');
  assert.equal(list.tag, 'mini-background');
  assert.equal(Object.isFrozen(list), true);
  assert.ok(list.ops.length > 0);
});
