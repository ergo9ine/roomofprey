/** S24-03: the map-load status announcement never names a cutscene map.
 * Native Map_drawMapTitle 0x4f65c (opcode 28, EvetMgr_drawMapTitle 0x35dd0)
 * is the only map-title draw; no function chunk of maps 100..118 has
 * opcode 28, so the floor-field developer labels ('주환사망' on map 101,
 * ...) are never drawn or spoken. The pack-1 status line has no
 * map-load announcement at all (no sentence, no fallback); it names a
 * room only with the drawn banner text, on the tick snap.titleCounter
 * first becomes >= 1 (the `title` effect of opcode 28).
 *
 * This test drives a real GameSession (fresh new game through drainEffects
 * plus the production map-change/banner blocks extracted from src/app.js
 * with the shipped maps) and the drainEffects `case 'mapLoad'` handler.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fnSource } from './helpers/host-input-source.js';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK } from '../src/game/registry.js';
import { isRoomIdle } from '../src/game/player-actions.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function bracedBody(source, bodyStart) {
  let depth = 0;
  for (let i = bodyStart; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(bodyStart, i + 1);
    }
  }
  throw new Error('unbalanced body');
}

function extractBlock(source, marker) {
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `host source contains block: ${marker}`);
  const open = source.indexOf('{', start);
  assert.ok(open > start, 'block opens');
  return source.slice(start, open) + bracedBody(source, open);
}

const maps = new Map(
  JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8')).maps
    .map((m) => [m.id, m]),
);

// The map-change block is the production `if (snap.mapId !== lastMapId ...)`.
const mapBlock = extractBlock(appSource, "if (snap.mapId !== lastMapId && gate.isCurrent(token)) {");
const bannerIfStart = appSource.indexOf("  // S24-03: announce the banner where");
assert.ok(bannerIfStart >= 0, 'banner comment found');
const bannerGateMarker = "if (session.gamePack?.id === 1 && gate.isCurrent(token)) {";
const bannerGateIdx = appSource.indexOf(bannerGateMarker, bannerIfStart);
assert.ok(bannerGateIdx >= 0, 'banner gate found');
const bannerBlock = extractBlock(appSource.slice(bannerGateIdx), bannerGateMarker);
const titleFn = fnSource('mapTitleText');

// The production drainEffects `case 'mapLoad':` handler (pack-1 gated).
const mapLoadIdx = appSource.indexOf("case 'mapLoad':");
assert.ok(mapLoadIdx >= 0, 'mapLoad case found');
const mapLoadBreak = appSource.indexOf('break;', mapLoadIdx);
assert.ok(mapLoadBreak > mapLoadIdx, 'mapLoad break found');
const mapLoadCase = appSource.slice(mapLoadIdx, mapLoadBreak + 'break;'.length);
assert.match(mapLoadCase, /gamePack\?\.\id !== 1/, 'mapLoad is pack-1 gated');
// Strip the switch label for embedding inside a `for` over drained effects.
const mapLoadBody = mapLoadCase.replace(/^case 'mapLoad':/, '').replace(/break;\s*$/, '');

function runProduction({ snap, effects = [], packId = 1, state }) {
  const notices = [];
  const factory = new Function(
    'snap', 'effects', 'lastMapId', 'gate', 'token', 'nativeDialogueServiced',
    'session', 'notify', 'maps', 'lastTitleMapId', 'lastTitleCounter',
    `
    var pageIndex = 0;
    var revealShown = 0;
    ${titleFn}
    for (const effect of effects) {
      if (effect.type === 'mapLoad') {
        ${mapLoadBody}
      }
    }
    ${mapBlock}
    ${bannerBlock}
    return { lastMapId, lastTitleMapId, lastTitleCounter, pageIndex, revealShown };
    `,
  );
  const out = factory(
    snap, effects, state.lastMapId, { isCurrent: () => true }, 1, true,
    { gamePack: { id: packId } }, (text) => notices.push(text), maps,
    state.lastTitleMapId, state.lastTitleCounter,
  );
  return { notices, out };
}

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

function freshGame() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  return session;
}

function advanceOne(session, snap) {
  switch (snap.wait) {
    case 'dialogue': session.advanceDialogue(); break;
    case 'popup': session.dismissPopup(); break;
    case 'animation': case 'title': session.didRender(); session.tick(); break;
    case 'select': throw new Error('unexpected blocking choice on opening path');
    case 'minigame': case 'gameover': throw new Error(`unexpected ${snap.wait} handoff`);
    default: session.tick(); break;
  }
}

describe('S24-03 map-load status labels', () => {
  it('loading maps 100..118 produces no #status write through drainEffects', () => {
    for (let id = 100; id <= 118; id += 1) {
      const session = new GameSession({ mapsJson, spritesJson, imageDimensions, gamePack: ROP1_PACK });
      session.loadMap(id);
      assert.equal(session.snapshot().mapId, id, `loaded map ${id}`);
      const snap = session.snapshot();
      assert.equal(snap.titleCounter, null, `map ${id} has no banner counter`);
      const effects = session.drainEffects();
      const state = { lastMapId: 0, lastTitleMapId: 0, lastTitleCounter: null };
      const { notices } = runProduction({ snap, effects, packId: 1, state });
      assert.equal(notices.length, 0, `map ${id} loads silently (no mapLoad write, no banner)`);
    }
  });

  it('a cutscene map (101) announces nothing on load', () => {
    const map = maps.get(101);
    assert.equal(map.floor, '주환사망');
    assert.equal(map.name, '');
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, gamePack: ROP1_PACK });
    session.loadMap(101);
    const snap = session.snapshot();
    const effects = session.drainEffects();
    const { notices } = runProduction({ snap, effects, packId: 1, state: { lastMapId: 2, lastTitleMapId: 2, lastTitleCounter: null } });
    assert.equal(notices.length, 0, 'no map-load announcement at all for pack 1');
  });

  it('driving a real GameSession to map 0: no write on the map-change tick, [시작의 관] on the first banner tick', () => {
    const session = freshGame();
    let state = { lastMapId: null, lastTitleMapId: null, lastTitleCounter: null };
    const log = [];
    let steps = 0;
    for (;;) {
      const snap = session.snapshot();
      if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
      const effects = session.drainEffects();
      const { notices, out } = runProduction({ snap, effects, packId: 1, state });
      state = { lastMapId: out.lastMapId, lastTitleMapId: out.lastTitleMapId, lastTitleCounter: out.lastTitleCounter };
      log.push({ mapId: snap.mapId, wait: snap.wait, titleCounter: snap.titleCounter, notices, effectTypes: effects.map(e => e.type) });
      assert.ok(!notices.includes('맵을 이동합니다…'), `pack 1 never writes the map-load line (map ${snap.mapId})`);
      if (snap.mapId >= 100 && snap.mapId <= 118) {
        assert.equal(notices.length, 0, `cutscene map ${snap.mapId} is silent`);
      }
      if (isRoomIdle(snap)) break;
      if (steps++ > 30000) throw new Error('drive budget exceeded');
      advanceOne(session, snap);
    }
    assert.equal(session.snapshot().mapId, 0, 'reached map 0');
    const map0Entries = log.filter(e => e.mapId === 0);
    assert.ok(map0Entries.length > 0, 'saw map 0 snaps');
    const mapChangeEntry = map0Entries[0];
    assert.equal(mapChangeEntry.notices.length, 0, 'entering map 0 produces no write on the map-change tick');
    const bannerEntries = map0Entries.filter(e => Number.isInteger(e.titleCounter) && e.titleCounter >= 1);
    assert.ok(bannerEntries.length >= 1, 'saw a real banner counter on map 0');
    assert.deepEqual(bannerEntries[0].notices, ['시작의 관'], 'first banner tick announces exactly the drawn banner text');
    const bannerAnnounces = map0Entries.filter(e => e.notices.includes('시작의 관'));
    assert.equal(bannerAnnounces.length, 1, 'the banner is announced only once per banner');
  });

  it('opcode 28 re-arm on the same map (counter rises) is a fresh banner', () => {
    const session = freshGame();
    let state = { lastMapId: null, lastTitleMapId: null, lastTitleCounter: null };
    let bannerSnap = null;
    let steps = 0;
    for (;;) {
      const snap = session.snapshot();
      if (snap.error) throw new Error(snap.error.message);
      const effects = session.drainEffects();
      const { out } = runProduction({ snap, effects, packId: 1, state });
      state = { lastMapId: out.lastMapId, lastTitleMapId: out.lastTitleMapId, lastTitleCounter: out.lastTitleCounter };
      if (snap.mapId === 0 && Number.isInteger(snap.titleCounter) && snap.titleCounter >= 1 && bannerSnap === null) {
        bannerSnap = snap;
        break;
      }
      if (isRoomIdle(snap)) break;
      if (steps++ > 30000) throw new Error('drive budget exceeded');
      advanceOne(session, snap);
    }
    assert.ok(bannerSnap, 'captured a real map-0 banner snap');
    const rising = runProduction({ snap: bannerSnap, packId: 1, state: { lastMapId: 0, lastTitleMapId: 0, lastTitleCounter: 5 } });
    assert.deepEqual(rising.notices, ['시작의 관'], 'a rising counter re-announces on the same map');
    const stillRunning = runProduction({ snap: { ...bannerSnap, titleCounter: 10 }, packId: 1, state: { lastMapId: 0, lastTitleMapId: 0, lastTitleCounter: 24 } });
    assert.equal(stillRunning.notices.length, 0, 'a still-running banner (counter falls) stays silent');
    const again = runProduction({ snap: bannerSnap, packId: 1, state: { lastMapId: 0, lastTitleMapId: 0, lastTitleCounter: 24 } });
    assert.equal(again.notices.length, 0, 'the same counter is silent');
  });

  it('packs 2-6 keep the previous map-load line', () => {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, gamePack: ROP1_PACK });
    session.loadMap(2);
    const snap = session.snapshot();
    const effects = [{ type: 'mapLoad', mapId: 2 }];
    const { notices } = runProduction({ snap, effects, packId: 2, state: { lastMapId: 0, lastTitleMapId: 0, lastTitleCounter: null } });
    assert.ok(notices.some(n => n === '맵을 이동합니다…'), 'pack 2 keeps the mapLoad line');
    assert.ok(notices.some(n => /탐색 중:/.test(n)), 'pack 2 keeps the previous map-change line');
  });

  it('swapSession syncs the banner suppressor (source pin)', () => {
    const swapIdx = appSource.indexOf('function swapSession');
    assert.ok(swapIdx >= 0, 'swapSession found');
    const swapBody = appSource.slice(swapIdx, swapIdx + 4000);
    assert.match(swapBody, /lastTitleMapId = snap\.mapId/, 'swapSession syncs lastTitleMapId');
    assert.match(swapBody, /lastTitleCounter = snap\.titleCounter/, 'swapSession syncs lastTitleCounter');
    assert.match(appSource, /snap\.titleCounter <= lastTitleCounter/, 're-arm needs a rising counter');
  });
});
