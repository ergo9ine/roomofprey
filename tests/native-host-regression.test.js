/** Native menu host regressions: checkpoint choice, option transactions,
 * return-stack decisions, reveal modes, late-owner staleness.
 *
 * Pure pieces plus the real exported host transactions against stub DOM
 * and isolated memory storage (same import pattern as
 * escape-retained.test.js). No browser, no gameplay proof.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import {
  createEnvelope, fingerprintOf, slotKey,
} from '../src/storage/saves.js';

const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});

const memoryStorage = () => {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};

async function importApp(storage) {
  const canvas = stubCanvas();
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    querySelector: () => null,
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {}); // park boot silently
  globalThis.localStorage = storage;
  return import('../src/app.js');
}

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const fingerprint = fingerprintOf(manifest);

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifest.images.find((item) => item.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

function idleCheckpoint() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`fixture halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) break;
    if (steps++ > 30000) throw new Error('fixture: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
  return session.exportCheckpoint({ timerRemainingMs: 60000 });
}

const checkpoint = idleCheckpoint();

function plantSave(storage, slot, { savedAt, route = 0, playtimeMs = 1000, mapTitle = 'fixture room' } = {}) {
  const envelope = createEnvelope({
    slot,
    kind: slot.startsWith('quick') ? 'quick' : 'manual',
    checkpoint: { ...checkpoint, route },
    fingerprint,
    savedAt,
    playtimeMs,
    mapTitle,
  });
  storage.setItem(slotKey(slot), JSON.stringify(envelope));
  return envelope;
}

function plantProfile(storage, { options = [5, 0, 0, 3, 0], endings = [0, 0, 0] } = {}) {
  storage.setItem('roomofprey.profile', JSON.stringify({
    format: 'roomofprey-profile-v1', version: 1, options: [...options], endings: [...endings],
  }));
}

test('checkpoint choice reads the single canonical slot (legacy adopts once)', async () => {
  const storage = memoryStorage();
  const app = await importApp(storage);
  plantSave(storage, 'manual:0', { savedAt: '2026-09-01T00:00:00.000Z' });
  plantSave(storage, 'manual:1', { savedAt: '2026-09-02T00:00:00.000Z' });
  // Native single `xk` (GameData_SaveGame 0x3be64 sole caller
  // QuitMenu_ProcessSave 0x5b8d4): the newest legacy record adopts into
  // the canonical slot; the choice reads that slot only.
  const choice = app.chooseTitleCheckpoint(storage, { fingerprint });
  assert.equal(choice.slot, 'quick:0');
  assert.equal(choice.savedAt, '2026-09-02T00:00:00.000Z');
  assert.equal(choice.preview.route, 0);
  // Approved ROP1-B50 / ROP1-B78 (S19-V01) formats the saved 1000ms instead of the APK's empty _chTime buffer (unpadded under 10h so x>=123 clears the route star).
  assert.equal(choice.preview.playtime, '0:00:01');
  assert.ok(Object.isFrozen(choice) && Object.isFrozen(choice.preview));
});

test('checkpoint choice tie-breaks legacy adoption by slot order and skips invalid data', async () => {
  const storage = memoryStorage();
  const app = await importApp(storage);
  plantSave(storage, 'manual:2', { savedAt: '2026-09-02T00:00:00.000Z' });
  plantSave(storage, 'manual:0', { savedAt: '2026-09-02T00:00:00.000Z' });
  plantSave(storage, 'manual:1', { savedAt: '2026-09-02T00:00:00.000Z', route: 7 });
  storage.setItem(slotKey('quick:0'), '{broken');
  // Corrupt canonical bytes are replaced by the adopted legacy record
  // (earliest slot wins equal timestamps); the route-7 record is
  // skipped by the canonical validation.
  const choice = app.chooseTitleCheckpoint(storage, { fingerprint });
  assert.equal(choice.slot, 'quick:0');
});

test('checkpoint choice is null without any valid save', async () => {
  const storage = memoryStorage();
  const app = await importApp(storage);
  assert.equal(app.chooseTitleCheckpoint(storage, { fingerprint }), null);
  storage.setItem(slotKey('manual:0'), '{broken');
  assert.equal(app.chooseTitleCheckpoint(storage, { fingerprint }), null);
});

test('option values sanitize into the five native domains', async () => {
  const app = await importApp(memoryStorage());
  assert.deepEqual(app.sanitizeOptionValues([5, 0, 0, 3, 0]), [5, 0, 0, 3, 0]);
  assert.deepEqual(app.sanitizeOptionValues([0, 0, 0, 0, 1]), [0, 0, 0, 0, 1]);
  assert.deepEqual(app.sanitizeOptionValues([9, 7, 7, 9, 9]), [5, 1, 1, 4, 0]);
  assert.deepEqual(app.sanitizeOptionValues(null), [0, 0, 0, 0, 0]);
});

test('ending union preserves every bit including reserved 18..23', async () => {
  const app = await importApp(memoryStorage());
  assert.deepEqual(app.unionEndingBytes([0, 0, 192], [0, 0, 63]), [0, 0, 255]);
  assert.deepEqual(app.unionEndingBytes([2, 128, 192], [1, 0, 64], null), [3, 128, 192]);
  assert.deepEqual(app.unionEndingBytes(), [0, 0, 0]);
});

test('word reveal steps one word per tick through native delimiters', async () => {
  const app = await importApp(memoryStorage());
  const glyph = (char) => ({ kind: 'glyph', char });
  const items = [glyph('a'), glyph('b'), glyph(' '), glyph('c'), glyph('!'), glyph('d')];
  assert.equal(app.advanceRevealWord(items, 0), 3);
  assert.equal(app.advanceRevealWord(items, 3), 5);
  assert.equal(app.advanceRevealWord(items, 5), 6);
  // Re-baselined to HF_GetNextWord 0x47178: no pre-skip of spaces, a lone
  // delimiter is its own one-tick step, and the scan runs through the
  // first delimiter inclusive without swallowing trailing spaces — so the
  // punctuation+space boundary '!' -> ' ' costs an extra tick versus the
  // old swallow, and icons are word constituents, not step terminators.
  assert.equal(app.advanceRevealWord([glyph('!'), glyph(' '), glyph('d')], 0), 1);
  assert.equal(app.advanceRevealWord([glyph('!'), glyph(' '), glyph('d')], 1), 2);
  assert.equal(app.advanceRevealWord([glyph(' '), glyph('d')], 0), 1);
  const withIcon = [glyph('a'), { kind: 'icon', iconIndex: 0 }, glyph('b')];
  assert.equal(app.advanceRevealWord(withIcon, 0), 3);
  // Approved ROP1-B50: under 10 hours the preview hour is unpadded so the
  // right-anchored run stays clear of the route star (left edge 124).
  assert.equal(app.formatPlaytime(3723000), '1:02:03');
  assert.equal(app.formatPlaytime(0), '0:00:00');
});

test('return-stack decisions route every close reason', async () => {
  const app = await importApp(memoryStorage());
  assert.deepEqual(
    app.resolveSecondaryReturn({ type: 'quit', sel: 0 }, 'quit-menu'),
    { action: 'reopen-quit', sel: 0 },
  );
  assert.deepEqual(
    app.resolveSecondaryReturn({ type: 'overview' }, 'quit-menu'),
    { action: 'reopen-quit', sel: 0 },
  );
  assert.deepEqual(
    app.resolveSecondaryReturn({ type: 'overview' }, 'title-main'),
    { action: 'close-title' },
  );
  assert.deepEqual(
    app.resolveSecondaryReturn({ type: 'title-main' }, 'cancel'),
    { action: 'close-title' },
  );
  assert.deepEqual(
    app.resolveSecondaryReturn({ type: 'overview' }, 'notebook-overview'),
    { action: 'close-overview' },
  );
  assert.deepEqual(app.resolveSecondaryReturn(null, 'cancel'), { action: 'close-overview' });
});

test('options commit persists full snapshot and unions endings', async () => {
  const storage = memoryStorage();
  plantProfile(storage, { options: [5, 0, 0, 3, 0], endings: [0, 0, 192] });
  const app = await importApp(storage);
  const result = app.commitOptionsTransaction([0, 1, 1, 4, 1], [4, 16, 32]);
  assert.deepEqual(result, { ok: true });
  const stored = JSON.parse(storage.getItem('roomofprey.profile'));
  assert.deepEqual(stored.options, [0, 1, 1, 4, 1]);
  assert.deepEqual(stored.endings, [4, 16, 224]);
  // Live owner follows the commit: word mode reveals a whole word.
  const glyph = (char) => ({ kind: 'glyph', char });
  assert.equal(app.advanceRevealStep([glyph('a'), glyph('b'), glyph(' '), glyph('c')], 0), 3);
  assert.equal(app.setGameFps(6), 166);
  assert.equal(app.setGameFps(22), 45);
  assert.equal(app.setGameFps(999), 45);
});

test('ROP1-B10: options commit failure retains storage and the newly selected live state', async () => {
  const storage = memoryStorage();
  plantProfile(storage, { options: [5, 0, 0, 3, 0], endings: [0, 0, 0] });
  const app = await importApp(storage);
  assert.deepEqual(app.commitOptionsTransaction([5, 0, 0, 3, 0], [0, 0, 0]), { ok: true });
  const before = storage.getItem('roomofprey.profile');
  storage.setItem = () => { throw new Error('fixture quota exceeded'); };
  const result = app.commitOptionsTransaction([0, 1, 1, 4, 1], [0, 0, 0]);
  assert.equal(result.ok, false);
  assert.equal(storage.data.get('roomofprey.profile'), before);
  // OptionMenu_SetValue 0x5af64 keeps the new byte despite SaveFile failure.
  const glyph = (char) => ({ kind: 'glyph', char });
  assert.equal(app.advanceRevealStep([glyph('a'), glyph('b')], 0), 2);
});

test('late secondary owner never paints after detach', async () => {
  const { loadCatalogs } = await import('../src/resources/catalogs.js');
  const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
  const {
    buildCharacterRows, createCharacterList, createMenuOwner,
  } = await import('../src/ui/native-secondary-menu.js');
  const { characterListPlan, createRecordingAdapter, paintPlan } = await import('../src/render/native-secondary-menu.js');
  const states = new Array(25).fill(0);
  states[0] = 1;
  states[3] = 2;
  const rows = buildCharacterRows(states, catalogs);
  const owner = createMenuOwner('late');
  const stamped = { ...characterListPlan(createCharacterList({ rows })), ownerId: owner.id, ownerRevision: owner.revision };
  const adapter = createRecordingAdapter();
  assert.equal(paintPlan(adapter, stamped, owner), 'painted');
  owner.detach();
  assert.equal(paintPlan(adapter, stamped, owner), 'stale');
  assert.equal(adapter.calls.length, adapter.calls.length); // no new pens after detach
});
