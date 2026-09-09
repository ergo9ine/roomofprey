import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { hostContext } from './helpers/s07-host.js';
import {
  QUICK_SLOT, RUN_SLOT, canSaveAt, createEnvelope, loadGame, migrateCheckpointEnvelope,
  migrateLegacyRunSlots, peekSave, saveGame, slotKey, validateEnvelope,
} from '../src/storage/saves.js';
import { loadRank, recordHappyEndClear } from '../src/storage/profile.js';

function fixture() {
  const context = {
    mapsJson: { maps: [{ id: 0, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } },
  };
  const session = new GameSession(context);
  session.loadMap(0); session.drainEffects();
  const data = new Map(), writes = [], notices = [];
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem(key, value) { data.set(key, String(value)); writes.push(key); },
    removeItem: key => data.delete(key),
  };
  const c = hostContext(['frameLoop', 'nextTickAnchor', 'saveToSlot', 'pauseTimer',
    'resumeTimer', 'shouldResumeTimer', 'timerRemainingMs', 'formatPlaytime', 'chooseTitleCheckpoint'], {
    GAME_PACK: { id: 1 }, session, screen: 'game', request: 1,
    gate: { isCurrent: token => token === 1 }, lastSnap: session.snapshot(),
    appHidden: false, paused: false, halt: null, mg: null, secondary: null,
    gameTickMs: 55, lastTick: 1000, lastMenuTick: 1000, lastQuickRetry: 0,
    playtimeMs: 0, lastPlaytimeTick: 10000, retainedNativePlaytimePaused: false,
    timerRun: { running: true, minutes: 1, remainingMs: 60000, endsAt: 61000 },
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    quickSaveState: null, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    processNativeTitleReturn: () => false, requestAnimationFrame() {},
    Date: { now: () => 1000 }, gameTouchClock: () => 1000,
    localStorage: storage, fingerprint: 'signed-save', canSaveAt, saveGame,
    QUICK_SLOT, RUN_SLOT, migrateLegacyRunSlots, peekSave, slotKey,
    mapTitleText: () => 'room', notify: text => notices.push(text), syncChrome() {},
  });
  return { c, session, context, storage, writes, notices };
}

// Approved ROP1-B70 (S18-08) / ROP1-B83 (S21-23): wall rollback never creates negative playtime; signed saves remain readable.
// GameFrame_PlaytimeForRank 0x3c4c0..0x3c4f4 preserves negative s64 values.
// GameData_SaveGame 0x3bf80..0x3bf94 writes that value; LoadGame
// 0x3be00..0x3be14 restores both words without a sign check.
test('Approved ROP1-B70 (S18-08) / ROP1-B83 (S21-23): a wall rollback is clamped, and a signed run time still saves and loads', () => {
  const h = fixture();
  // Approved ROP1-B83: frameLoop adds max(0, monotonic now - anchor).
  // Date.now 1000 is behind lastPlaytimeTick 10000, so the span is negative.
  h.c.frameLoop(1000);
  assert.equal(h.c.playtimeMs, 0);
  h.c.playtimeMs = -9000;
  h.c.saveToSlot('manual:0');
  assert.equal(h.writes.length, 1, h.notices.join('\n'));
  assert.equal(JSON.parse(h.storage.getItem(slotKey('manual:0'))).playtimeMs, -9000);
  assert.equal(peekSave(h.storage, 'manual:0').ok, true);
  const restored = loadGame(h.storage, 'manual:0', h.context);
  assert.equal(restored.playtimeMs, -9000);
  assert.equal(restored.session.snapshot().mapId, 0);
  assert.equal(restored.timerRemainingMs, 60000);
  const chosen = h.c.chooseTitleCheckpoint(h.storage);
  assert.ok(chosen, 'a readable signed checkpoint must remain available to Continue');
  assert.equal(chosen.slot, QUICK_SLOT);
  assert.equal(JSON.parse(chosen.raw).playtimeMs, -9000);

  // Approved ROP1-B52 clamps negative elapsed rank input, while the checkpoint
  // itself still roundtrips the signed value used elsewhere in the original.
  recordHappyEndClear(h.storage, restored.playtimeMs, { nativeRankSlots: true });
  assert.deepEqual(loadRank(h.storage).records, [0, 0, -1, -1]);
});

test('S18-08: checkpoint migration and direct validation preserve signed Pack1 time', () => {
  const h = fixture();
  const envelope = createEnvelope({ slot: QUICK_SLOT, kind: 'quick',
    checkpoint: h.session.exportCheckpoint(), playtimeMs: 1 });
  envelope.playtimeMs = -9000;
  assert.equal(validateEnvelope(envelope).ok, true);
  const migrated = migrateCheckpointEnvelope(envelope);
  assert.equal(migrated.playtimeMs, -9000);
  assert.equal(validateEnvelope(migrated).ok, true);
  for (const value of [NaN, Infinity, -Infinity, 'negative', null]) {
    assert.equal(validateEnvelope({ ...envelope, playtimeMs: value }).ok, false);
    assert.throws(() => createEnvelope({ slot: QUICK_SLOT, kind: 'quick',
      checkpoint: envelope.checkpoint, playtimeMs: value }), TypeError);
  }
  assert.throws(() => saveGame(h.storage, QUICK_SLOT, h.session,
    { playtimeMs: -9000, timerRemainingMs: -1 }), /non-negative/);
});

for (const pack of [2, 3, 4, 5, 6]) test(`Pack${pack} retains unsigned save validation`, () => {
  const h = fixture(); h.session.gamePack = { ...h.session.gamePack, id: pack };
  assert.throws(() => saveGame(h.storage, QUICK_SLOT, h.session, { playtimeMs: -9000 }), /non-negative/);
  const { envelope } = saveGame(h.storage, QUICK_SLOT, h.session, { playtimeMs: 1000 });
  const invalid = { ...envelope, playtimeMs: -9000 };
  assert.equal(validateEnvelope(invalid).ok, false);
  assert.equal(migrateCheckpointEnvelope(invalid).playtimeMs, 0);
  recordHappyEndClear(h.storage, -9000);
  assert.equal(loadRank(h.storage).records[0], 0);
});
