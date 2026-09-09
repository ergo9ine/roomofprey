/** Single native checkpoint slot (R25).
 *
 * Native evidence: one current-run checkpoint `xk` (GameData_SaveGame
 * 0x3be64 sole caller QuitMenu_ProcessSave 0x5b8d4, shared by
 * QuikSave_Render and QuitMenu_Render); fresh confirmation deletes it
 * (NewGameSub_keyPressDelete 0x596fc) so _isFileExist 0x8f968 reports
 * no checkpoint (Continue 'no data', NewGame_SetElementFunc(-1)
 * defaults to row 0).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { loadCatalogs, getCharacterProfile, getProfileName } from '../src/resources/catalogs.js';
import { loadSprites } from '../src/resources/sprites.js';
import {
  QUICK_SLOT,
  RUN_SLOT,
  fingerprintOf,
  saveGame,
  slotKey,
} from '../src/storage/saves.js';
import { planFreshReplacement } from '../src/ui/native-title-transaction.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const fingerprint = fingerprintOf(manifest);
void loadSprites(spritesJson);

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

const characterData = {
  profileOfRow: (rowId) => getCharacterProfile(catalogs, rowId),
  profileName: (id) => getProfileName(catalogs, id),
};

const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});

function memStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
}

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

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
}

function freshIdleSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  return session;
}

test('R25: quicksave then Quit-tab save share one slot; fresh-replace leaves no checkpoint', async () => {
  const storage = memStorage();
  const app = await importApp(storage);
  assert.equal(RUN_SLOT, QUICK_SLOT, 'canonical single xk slot');
  // Quicksave writes the single slot (QuikSave_Render path).
  const quick = freshIdleSession();
  saveGame(storage, QUICK_SLOT, quick, {
    fingerprint, timerRemainingMs: 111, playtimeMs: 222, mapTitle: '5층 시작의 관',
  });
  const quickRaw = storage.getItem(slotKey(QUICK_SLOT));
  assert.ok(typeof quickRaw === 'string');
  // The Quit-tab save (QuitMenu_ProcessSave 0x5b8d4) overwrites the SAME
  // slot instead of a rotating manual slot.
  const manual = freshIdleSession();
  saveGame(storage, QUICK_SLOT, manual, {
    fingerprint, timerRemainingMs: 333, playtimeMs: 444, mapTitle: '5층 시작의 관',
  });
  assert.notEqual(storage.getItem(slotKey(QUICK_SLOT)), quickRaw, 'same slot overwritten');
  assert.equal(storage.getItem(slotKey('manual:0')), null);
  assert.equal(storage.getItem(slotKey('manual:1')), null);
  assert.equal(storage.getItem(slotKey('manual:2')), null);
  // The title sees exactly one checkpoint on the canonical slot.
  const frozen = app.chooseTitleCheckpoint(storage, { fingerprint });
  assert.equal(frozen.slot, QUICK_SLOT);
  assert.equal(frozen.raw, storage.getItem(slotKey(QUICK_SLOT)));
  // Fresh replacement (NewGameSub_keyPressDelete 0x596fc) deletes every
  // run slot: after 삭제완료 no checkpoint remains.
  const plan = await planFreshReplacement({
    frozen,
    storage,
    fingerprint,
    stageFreshSession: () => {
      const staged = new GameSession({
        mapsJson, spritesJson, imageDimensions,
        profile: { format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [0, 0, 0] },
        characterData,
      });
      staged.startNewGame({ route: 0 });
      return staged;
    },
  });
  assert.equal(plan.type, 'ready');
  assert.equal(app.chooseTitleCheckpoint(storage, { fingerprint }), null, 'no checkpoint after 삭제완료');
  assert.equal(storage.getItem(slotKey(QUICK_SLOT)), null);
  // NewGame_SetElementFunc(-1) defaults to row 0 with no checkpoint.
  const menu = createNativeTitleMenu({ hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000 });
  menu.pressKey('ok');
  menu.pressKey('ok');
  assert.equal(menu.state.view, 'new');
  assert.equal(menu.state.newSelected, 0, 'NewGame defaults to 처음부터 (row 0)');
});

test('R25: legacy manual records adopt once into the single slot', async () => {
  const storage = memStorage();
  const app = await importApp(storage);
  const session = freshIdleSession();
  saveGame(storage, 'manual:1', session, {
    fingerprint, timerRemainingMs: 1, playtimeMs: 2, mapTitle: '5층 시작의 관',
  });
  const legacyRaw = storage.getItem(slotKey('manual:1'));
  const frozen = app.chooseTitleCheckpoint(storage, { fingerprint });
  assert.equal(frozen.slot, QUICK_SLOT, 'newest legacy record adopted as the canonical xk');
  assert.equal(frozen.raw, legacyRaw, 'adopted verbatim (exact serialized bytes)');
  assert.equal(storage.getItem(slotKey('manual:1')), null, 'legacy key removed after adoption');
  assert.equal(app.chooseTitleCheckpoint(storage, { fingerprint }).slot, QUICK_SLOT, 'second read is single-slot');
});
