// Approved ROP1-B126 (S12-V01, round 14): grant keyword 64 ("지애의 비밀")
// right after keyword 33 in map 12 chunks 20 and 21 (Muyeol deduction dialogue).
// Native APK: setSwitchKeyword 0x3b7b4 was called only by EventMgr_setSwitch 0x380fc
// (opcode 56 at 0x381d0) and GameOver_initGame 0x3e308; keyword 64 was omitted
// from all shipped map scripts, leaving it forever unacquirable (0/80 never 80/80).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchKeyword, setSwitchKeyword } from '../src/game/state.js';
import { loadCatalogs, getKeywordCategory, getKeywordSubject, getKeywordDsc } from '../src/resources/catalogs.js';
import { buildKeywordEnabledIds, keywordPageCount } from '../src/ui/native-secondary-menu.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));

const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const r of manifest.records) {
  const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
  if (!m) continue;
  const first = (r.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drainToRoomIdle(session, limit = 1000) {
  for (let n = 0; n < limit; n++) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return;
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation' || v.wait === 'title') session.didRender();
    session.tick();
  }
}

function runChunkAndCollectPopups(session, chunkId, limit = 1000) {
  const map12 = mapsJson.maps.find(m => m.id === 12);
  const instructions = session.decodeFunction(map12, chunkId);
  session.funcQueue.push({ id: chunkId, pc: 0, instructions });
  const popups = [];
  for (let n = 0; n < limit; n++) {
    const v = session.snapshot();
    if (v.wait === 'popup') {
      popups.push({ ...v.popup });
      session.dismissPopup();
    } else if (v.wait === 'dialogue') {
      session.advanceDialogue();
    } else if (v.wait === 'select') {
      session.respondSelect(0);
    } else if (v.status !== 'waiting') {
      break;
    } else {
      session.tick();
    }
  }
  return popups;
}

test('Approved ROP1-B126 (S12-V01): map 12 chunks 20 and 21 grant keyword 33 then keyword 64 in order', () => {
  for (const chunkId of [20, 21]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
    session.loadMap(12);
    drainToRoomIdle(session);

    assert.equal(getSwitchKeyword(session.game, 33), 0);
    assert.equal(getSwitchKeyword(session.game, 64), 0);

    const popups = runChunkAndCollectPopups(session, chunkId);
    assert.equal(popups.length, 2, `chunk ${chunkId} must produce exactly 2 popups`);
    assert.equal(popups[0].type, 2);
    assert.equal(popups[0].keywordId, 33, 'first popup must be keyword 33');
    assert.equal(popups[1].type, 2);
    assert.equal(popups[1].keywordId, 64, 'second popup must be keyword 64');

    assert.equal(getSwitchKeyword(session.game, 33), 2, 'keyword 33 must be set to 2');
    assert.equal(getSwitchKeyword(session.game, 64), 2, 'keyword 64 must be set to 2');
  }
});

test('Approved ROP1-B126 (S12-V01): map 12 chunk 22 grants only keyword 33 and leaves keyword 64 unchanged', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(12);
  drainToRoomIdle(session);

  assert.equal(getSwitchKeyword(session.game, 33), 0);
  assert.equal(getSwitchKeyword(session.game, 64), 0);

  const popups = runChunkAndCollectPopups(session, 22);
  assert.equal(popups.length, 1);
  assert.equal(popups[0].keywordId, 33);
  assert.equal(getSwitchKeyword(session.game, 33), 2);
  assert.equal(getSwitchKeyword(session.game, 64), 0, 'chunk 22 must not grant keyword 64');
});

test('Approved ROP1-B126 (S12-V01): repeat grant respects old <= 1 opcode-56 gate', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(12);
  drainToRoomIdle(session);

  // Pre-acquire both keywords (e.g. from previous playthrough/cycle)
  setSwitchKeyword(session.game, 33, 2);
  setSwitchKeyword(session.game, 64, 2);

  const popups = runChunkAndCollectPopups(session, 20);
  assert.equal(popups.length, 0, 'already acquired keywords must not trigger popups');
  assert.equal(getSwitchKeyword(session.game, 33), 2);
  assert.equal(getSwitchKeyword(session.game, 64), 2);
});

test('Approved ROP1-B126 (S12-V01): keyword 64 round-trips in serialize/deserialize and checkpoints', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(12);
  drainToRoomIdle(session);

  setSwitchKeyword(session.game, 64, 2);
  assert.equal(getSwitchKeyword(session.game, 64), 2);

  const serialized = session.serialize();
  const restored = GameSession.deserialize(serialized, { mapsJson, spritesJson, imageDimensions });
  assert.equal(getSwitchKeyword(restored.game, 64), 2);

  const cp = session.exportCheckpoint();
  const restoredCp = GameSession.importCheckpoint(cp, { mapsJson, spritesJson, imageDimensions });
  assert.equal(getSwitchKeyword(restoredCp.game, 64), 2);
});

test('Approved ROP1-B126 (S12-V01): notebook category 1 includes keyword 64 metadata and correct pageCount', () => {
  assert.equal(getKeywordCategory(catalogs, 64), 1);
  assert.equal(getKeywordSubject(catalogs, 64), '지애의 비밀');
  // Approved ROP1-B318 (S20-04) serves '알코올중독' (standard loanword).
  assert.match(getKeywordDsc(catalogs, 64), /알코올중독/);

  // Notebook enabled list with all 80 keywords acquired
  const allStates = Array(80).fill(2);
  const cat1Enabled = buildKeywordEnabledIds(allStates, 1, catalogs);
  assert.ok(cat1Enabled.includes(64), 'keyword 64 must appear in category 1 enabled list');
  assert.equal(cat1Enabled.length, 43, 'category 1 holds 43 total keywords');
  assert.equal(keywordPageCount(cat1Enabled), 2, '25-per-page grid needs exactly 2 pages');
});
