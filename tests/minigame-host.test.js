/** Minigame + GameOver + map-23 seams over real core contracts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent, getSwitchQuest, setSwitchEvent } from '../src/game/state.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import {
  MiniGameSession,
  ORIGIN_MAPS,
  buildHostResolution,
  slateChildDims,
  slateLimitsFromAssets,
  successFlagFor,
} from '../src/minigames/index.js';
import { groupChildren, loadManifest } from '../src/resources/assets.js';
import { INITIAL_BG_RESOLUTION, resolveInitialBg } from '../src/resources/maps.js';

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
imageDimensions[23] = { ...imageDimensions[18] }; // native initial resolution

const synthMap = ({ id = 900, conds = ['01'], funcs = ['0e01'], imageId = 0, strings = [] } = {}) => ({
  id,
  imageId,
  doors: [],
  conditions: { chunks: conds.map((hex, i) => ({ id: i, hex })) },
  functions: { chunks: funcs.map((hex, i) => ({ id: i, hex })) },
  strings: { entries: strings.map(([textId, text]) => ({ id: textId, text })) },
});

function drive(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else if (snap.wait === 'select') throw new Error('drive: unexpected choice');
    else session.tick();
  }
}

test('initial background table resolves 8/9/23 before geometry', () => {
  assert.deepEqual(resolveInitialBg(8), { raw: 12, flipH: true, flipV: false });
  assert.deepEqual(resolveInitialBg(9), { raw: 11, flipH: true, flipV: false });
  assert.deepEqual(resolveInitialBg(23), { raw: 18, flipH: true, flipV: true });
  assert.deepEqual(resolveInitialBg(0), { raw: 0, flipH: false, flipV: false });
  assert.deepEqual(resolveInitialBg(18), { raw: 18, flipH: false, flipV: false });
  assert.deepEqual(INITIAL_BG_RESOLUTION[23], { raw: 18, flipH: true, flipV: true });
});

test('map 23 default entry reaches idle on raw-18 geometry', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  drive(session);
  const entered = session.loadMap(23);
  void entered;
  const snap = drive(session);
  assert.equal(snap.mapId, 23);
  assert.ok(isRoomIdle(snap));
  // Displayed rectangle (32,97,176,206), scroll zero per viewport rules.
  assert.deepEqual([snap.camera.x, snap.camera.y], [0, 0]);
  assert.equal(snap.doors.length, 1);
  assert.equal(snap.doors[0].eventId, 2);
});

test('map 23 door event 2 enters map 20', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  drive(session);
  session.loadMap(23);
  drive(session);
  assert.equal(session.inspect(2), true);
  const snap = drive(session);
  assert.equal(snap.mapId, 20);
});

test('atomic minigame handoff: entry, interactive trigger, reward, tail-discard', () => {
  // Guarded fixture: entry chunk 0 runs an observable marker (event bit
  // 5) and settles idle; the minigame fires only via interactive inspect
  // on chunk 1. A sentinel bit-6 write sits after the minigame opcode in
  // the same function so tail-discard is observable: it must never run.
  // Reloading the origin therefore re-runs entry instead of looping back
  // into the minigame or resuming the old tail.
  const mk = (miniId) => new GameSession({
    mapsJson: {
      maps: [synthMap({
        id: 900,
        conds: ['00', '01'],
        funcs: ['370501', `13${miniId.toString(16).padStart(2, '0')}370601`],
      })],
    },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  // Original entry flow: marker runs, room settles idle, no minigame yet.
  const ret = mk(2);
  ret.loadMap(900);
  assert.ok(isRoomIdle(ret.snapshot()));
  assert.equal(getSwitchEvent(ret.game, 5), 1);
  // Interactive trigger: inspect dispatches chunk 1 into the minigame wait.
  assert.equal(ret.inspect(1), true);
  ret.tick();
  assert.equal(ret.snapshot().wait, 'loader');
  assert.equal(ret.snapshot().pendingRequest, null);
  ret.tick();
  assert.equal(ret.snapshot().wait, 'minigame');
  assert.equal(ret.snapshot().pendingRequest.id, 2);
  // Clear the entry marker and drain stale effects first, so the
  // post-resolve assertions prove a genuinely new entry run.
  setSwitchEvent(ret.game, 5, 0);
  assert.deepEqual(ret.drainEffects().map((effect) => effect.type).filter((t) => t === 'mapEnter'), ['mapEnter']);
  // Return: the mini Render retires into loader7; the next outer Process
  // re-runs origin entry (reward flow), with the old tail discarded.
  ret.resolveMinigame({ id: 2, outcome: 'return' });
  assert.equal(ret.snapshot().wait, 'loader');
  assert.deepEqual(ret.pendingLoader, { kind: 7, reason: 'minigame-exit', originMapId: 900, targetMapId: 900 });
  assert.equal(getSwitchEvent(ret.game, 5), 0, 'ACK has not executed origin entry');
  ret.tick();
  const reentered = ret.snapshot();
  assert.ok(isRoomIdle(reentered));
  assert.equal(reentered.mapId, 900);
  assert.deepEqual(reentered.queue, []);
  assert.equal(getSwitchEvent(ret.game, 5), 1); // entry marker re-ran
  assert.equal(getSwitchEvent(ret.game, 6), 0); // sentinel tail discarded
  const types = ret.drainEffects().map((effect) => effect.type);
  assert.ok(types.includes('minigameResult'));
  assert.ok(types.includes('mapEnter')); // NEW mapEnter from reentry
  // Success: only the native bit for the id, entry re-ran, tail gone.
  const win = mk(0);
  win.loadMap(900);
  assert.equal(win.inspect(1), true);
  win.tick();
  assert.equal(win.snapshot().wait, 'loader');
  win.tick();
  setSwitchEvent(win.game, 5, 0);
  win.drainEffects();
  win.resolveMinigame({ id: 0, outcome: 'success' });
  assert.equal(getSwitchEvent(win.game, 104), 1);
  assert.equal(getSwitchEvent(win.game, 105), 0);
  assert.equal(win.snapshot().wait, 'loader');
  assert.equal(getSwitchEvent(win.game, 5), 0, 'success flag is written before origin reload');
  win.tick();
  assert.ok(isRoomIdle(win.snapshot()));
  assert.equal(getSwitchEvent(win.game, 5), 1);
  assert.equal(getSwitchEvent(win.game, 6), 0); // sentinel tail discarded
  assert.ok(win.drainEffects().map((effect) => effect.type).includes('mapEnter'));
  // ID3 success latches the native SUC[3]=107 through the shared writer
  // (the slate UI itself never opens success popup 2); id/outcome mismatch
  // still rejected.
  const slate = mk(3);
  slate.loadMap(900);
  assert.equal(slate.inspect(1), true);
  slate.tick();
  assert.equal(slate.snapshot().wait, 'loader');
  slate.tick();
  assert.throws(() => slate.resolveMinigame({ id: 0, outcome: 'return' }), Error);
  assert.throws(() => slate.resolveMinigame({ id: 3, outcome: 'cheat' }), Error);
  slate.resolveMinigame({ id: 3, outcome: 'success' });
  assert.equal(getSwitchEvent(slate.game, 107), 1, 'ID3 success bit 107 latched');
});

test('minigame timeout raises GameOver 0; resolve enters map 16', () => {
  const session = new GameSession({
    mapsJson: { maps: [synthMap({ id: 900, conds: ['01'], funcs: ['', '1301'] }), ...mapsJson.maps] },
    spritesJson,
    imageDimensions,
  });
  session.loadMap(900);
  session.tick();
  assert.equal(session.snapshot().wait, 'loader');
  session.tick();
  assert.equal(session.snapshot().wait, 'minigame');
  session.resolveMinigame({ id: 1, outcome: 'timeout' });
  const over = session.snapshot();
  assert.equal(over.wait, 'gameover');
  assert.equal(over.pendingRequest.id, 0);
  assert.equal(getSwitchEvent(session.game, 110), 1);
  session.resolveGameOver();
  // d6e3840b2: GameOver_end reserves loader7; only the next outer tick
  // (LoadFrame_Process) enters the retry map.
  assert.equal(session.snapshot().wait, 'loader');
  session.tick();
  assert.equal(session.snapshot().mapId, 16);
});

test('gameover kind 3 returns to menu without saving or unlocking', () => {
  const session = new GameSession({
    mapsJson: { maps: [synthMap({ id: 900, conds: ['01'], funcs: ['', '1203'] }), ...mapsJson.maps] },
    spritesJson,
    imageDimensions,
  });
  session.loadMap(900);
  session.tick();
  assert.equal(session.snapshot().wait, 'gameover');
  session.resolveGameOver();
  // d6e3840b2: kind 3 reserves loader5; the next Process installs the menu.
  assert.equal(session.snapshot().wait, 'loader');
  session.tick();
  const menu = session.snapshot();
  assert.equal(menu.mapId, null);
  assert.deepEqual(menu.queue, []);
});

test('host resolution maps every id and outcome honestly', () => {
  assert.deepEqual(ORIGIN_MAPS, { 0: 17, 1: 19, 2: 20, 3: 22, 4: 22, 5: 25, 6: 25 });
  const flags = [104, 105, 106, 107, 108, 109, 109];
  for (let id = 0; id <= 6; id++) {
    assert.equal(successFlagFor(id, 'success'), flags[id]);
    const success = buildHostResolution({ id, outcome: 'success' });
    assert.equal(success.setFlag, flags[id]);
    assert.equal(success.originMap, ORIGIN_MAPS[id]);
    assert.equal(success.timeoutGameOver, id === 3 ? null : null);
  }
  const timeout = buildHostResolution({ id: 2, outcome: 'timeout' });
  assert.equal(timeout.timeoutGameOver, 0);
  assert.equal(timeout.reloadSameMap, false);
  assert.throws(() => buildHostResolution({ id: 7, outcome: 'success' }), RangeError);
});

test('slate limits derive from real i/_IMG_M_3 child dimensions', () => {
  const record = manifest.records.find((r) => r.name === 'i/_IMG_M_3');
  const byId = new Map(manifest.images.map((image) => [image.id, image]));
  const children = record.imageIds.map((id) => byId.get(id));
  assert.equal(children.length, 9);
  const limits = slateLimitsFromAssets(children.map((image) => ({ w: image.width, h: image.height })));
  // Approved ROP1-B44 (S14-02): y uses piece height (122, 97, 52)
  assert.deepEqual(limits, [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }]);
});

test('kind-0 retry via core keeps unrelated progress', () => {
  const session = new GameSession({
    mapsJson: { maps: [synthMap({ id: 900, conds: ['01'], funcs: ['', '1200'] }), ...mapsJson.maps] },
    spritesJson,
    imageDimensions,
  });
  session.loadMap(900);
  session.tick();
  assert.equal(session.snapshot().wait, 'gameover');
  session.resolveGameOver();
  // d6e3840b2: loader7 owns map 16 initialization on the next outer tick.
  assert.equal(session.snapshot().wait, 'loader');
  session.tick();
  const snap = session.snapshot();
  assert.equal(snap.mapId, 16);
  assert.equal(getSwitchQuest(session.game, 0), 0);
});

test('host slate path uses real manifest dimensions in exact child order', () => {
  // The exact dependency chain the app now executes (no remapping here):
  // groupChildren -> slateChildDims -> slateLimitsFromAssets.
  const loaded = loadManifest(manifest, { base: '/' });
  const record = manifest.records.find((r) => r.name === 'i/_IMG_M_3');
  const children = groupChildren(loaded, 'i/_IMG_M_3');
  assert.equal(children.length, 9);
  assert.deepEqual(children.map((image) => image.id), record.imageIds);
  for (const image of children) {
    assert.ok(image.src.startsWith('/'), `site-base URI preserved (${image.src.slice(0, 24)})`);
  }
  const dims = slateChildDims(children);
  assert.deepEqual(dims[2], { w: 120, h: 146 });
  assert.deepEqual([dims[3].w, dims[5].w, dims[7].w], [43, 51, 97]);
  const limits = slateLimitsFromAssets(dims);
  assert.deepEqual(limits, [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }]);
});

test('host slate limits start MiniGameSession id3 with no startup throw', () => {
  const loaded = loadManifest(manifest, { base: '/' });
  const limits = slateLimitsFromAssets(slateChildDims(groupChildren(loaded, 'i/_IMG_M_3')));
  const session = new MiniGameSession({ id: 3, slateLimits: limits });
  const snap = session.snapshot();
  assert.equal(snap.popup, 0);
  assert.deepEqual(snap.limits, [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }]);
  assert.deepEqual(snap.positions, [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }]);
  assert.equal(snap.selectedLayer, 0);
});

test('slateChildDims rejects malformed dimensions with descriptive errors', () => {
  // The actual old host bug shape: dimension-stripped view bindings.
  const stripped = Array.from({ length: 9 }, () => ({ url: '/assets/x.png', format: 'rgb565-indexed' }));
  assert.throws(() => slateChildDims(stripped), /slate child 0 needs non-negative integer dimensions/);
  assert.throws(() => slateChildDims([{ w: 1, h: 1 }]), /slate children dims required \(9\)/);
  assert.throws(() => slateChildDims('nope'), /slate children dims required \(9\)/);
  const nonInteger = Array.from({ length: 9 }, () => ({ w: 120, h: 146 }));
  nonInteger[5] = { w: 51.5, h: 49 };
  assert.throws(() => slateChildDims(nonInteger), /slate child 5 needs non-negative integer dimensions/);
  const negative = Array.from({ length: 9 }, () => ({ w: 120, h: 146 }));
  negative[3] = { w: -1, h: 24 };
  assert.throws(() => slateChildDims(negative), /slate child 3 needs non-negative integer dimensions/);
  const hole = Array.from({ length: 9 }, () => ({ w: 120, h: 146 }));
  hole[7] = null;
  assert.throws(() => slateChildDims(hole), /slate child 7 needs non-negative integer dimensions/);
});

test('session slate validation still rejects non-integer limits', () => {
  assert.throws(() => new MiniGameSession({ id: 3, slateLimits: [{ x: NaN, y: 103 }, { x: 69, y: 95 }, { x: 23, y: 49 }] }), /slateLimits\[0\] must be non-negative integer/);
  assert.throws(() => new MiniGameSession({ id: 3, slateLimits: [{ x: 77, y: 103 }] }), /slateLimits must be 3x/);
});
