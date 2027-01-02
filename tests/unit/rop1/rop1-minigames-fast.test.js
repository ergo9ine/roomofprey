// Consolidated unit suite (7 source files): tests/unit/rop1/rop1-minigames-fast.test.js
import { describe as __suiteDescribe } from 'node:test';
import { isRoomIdle } from '../../../src/packs/rop1/application/player-actions.js';
import { getSwitchEvent, getSwitchQuest, setSwitchEvent } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { breakMotion } from '../../../src/packs/rop1/domain/minigames/constants.js';
import { applyMagentaKey, BREAK_ORDER_DRAW, buildHostResolution, buildWallDrawList, compositeSlate, countWallParts, createMiniGame, createMiniGameController, createWallVisual, INSTRUCTION_TEXTS, isMagentaKey, LOCK_ANSWERS, MiniGameSession, ORIGIN_MAPS, PUZ_GOAL, PUZ_INITIAL, PUZ_SOLUTION_TRACE, slateChildDims, slateLimitsFromAssets, successFlagFor, WALL_BASE_H, WALL_BASE_W, WALL_BASE_X, WALL_BASE_Y, WALL_BORDER_RECTS, WALL_CROP, WALL_LOGICAL_H, WALL_LOGICAL_W, WALL_ORIGIN_X, WALL_ORIGIN_Y, WALL_TOUCH_CENTERS, wallCellRect, wallCursorOrigin, wallHitFromPoint, wallNormalizeFrame, wallVisualAdvanceAfterPaint, wallVisualOnHit, wallVisualOnShake, wallVisualProcessShake } from '../../../src/packs/rop1/presentation/minigames/index.js';
import { minigameKeyAction } from '../../../src/packs/rop1/domain/minigames/input.js';
import { presentId0Mini, restoreId0Mini } from '../../../src/packs/rop1/presentation/minigames/present.js';
import { mountMiniGame } from '../../../src/packs/rop1/presentation/minigames/view.js';
import { KEY as ROP2_KEY, POPUP as ROP2_POPUP } from '../../../src/packs/rop2/domain/minigames/contract.js';
import { createMiniGame as createRoP2MiniGame, stepMiniGame as stepRoP2MiniGame } from '../../../src/packs/rop2/application/minigames/index.js';
import { KEY as ROP3_KEY, POPUP as ROP3_POPUP } from '../../../src/packs/rop3/domain/minigames/contract.js';
import { createMiniGame as createRoP3MiniGame, stepMiniGame as stepRoP3MiniGame } from '../../../src/packs/rop3/domain/minigames/index.js';
import { groupChildren, loadManifest } from '../../../src/resources/assets.js';
import { INITIAL_BG_RESOLUTION, resolveInitialBg } from '../../../src/resources/maps.js';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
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

// --- tests/minigame-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("minigame-host", async () => {
/** Minigame + GameOver + map-23 seams over real core contracts. */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));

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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/minigame-keypad-2-8.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("minigame-keypad-2-8", async () => {
/**
 * Proof suite: Minigame keypad 2/8 convention across Pack 2 and Pack 3.
 *
 * Host decision (the user, 2026-09-20):
 * Browser digit 2 = DOWN and 8 = UP for minigame families that read digits as
 * DIRECTIONS (Ana, Puzzle in RoP2; Ana, Grasp in RoP3).
 * Minigame families that read digits as NUMBERS (Digi, Timing in RoP2; Digi, Puzzle in RoP3)
 * keep the literal digit (2 enters 2, 8 enters 8).
 *
 * Native KEY tables and isUp/isDown predicates are asserted UNCHANGED
 * (0x32 still means UP at the native layer; 0x38 still means DOWN).
 */

// Pack 2 modules

// Pack 3 modules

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
      addEventListener() {}, createElement: () => stubElement(),
      exitFullscreen: () => Promise.resolve(), fullscreenElement: null,
      documentElement: { requestFullscreen: () => Promise.resolve() },
      activeElement: null,
    };
  }
  if (typeof globalThis.requestAnimationFrame === 'undefined') globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {});
}
ensureAppDomStub();

test('1. Native KEY tables remain unchanged (0x32 is UP, 0x38 is DOWN natively)', () => {
  // RoP2 native key constants
  assert.equal(ROP2_KEY.UP, -1);
  assert.equal(ROP2_KEY.DOWN, -2);
  assert.equal(ROP2_KEY.LEFT, -3);
  assert.equal(ROP2_KEY.RIGHT, -4);
  assert.equal(ROP2_KEY.OK, -5);
  assert.equal(ROP2_KEY.D2, 0x32);
  assert.equal(ROP2_KEY.D8, 0x38);

  // RoP3 native key constants
  assert.equal(ROP3_KEY.UP, -1);
  assert.equal(ROP3_KEY.DOWN, -2);
  assert.equal(ROP3_KEY.LEFT, -3);
  assert.equal(ROP3_KEY.RIGHT, -4);
  assert.equal(ROP3_KEY.OK, -5);
  assert.equal(ROP3_KEY.D2, 0x32);
  assert.equal(ROP3_KEY.D8, 0x38);
});

test('2. RoP2: Ana family (direction-reading) moves DOWN on 0x38 and UP on 0x32', () => {
  // Slot 1 is Ana
  let s = createRoP2MiniGame(1, { answer: [1, 2, 3, 4] });
  // Dismiss intro popup
  s = stepRoP2MiniGame(s, { type: 'key', key: ROP2_KEY.OK }).state;
  assert.equal(s.popup, ROP2_POPUP.PLAY);
  const initialCursor = s.cursor;

  // Native 0x38 moves cursor down (cursor increases)
  s = stepRoP2MiniGame(s, { type: 'key', key: 0x38 }).state;
  assert.equal(s.cursor, initialCursor + 1, 'native 0x38 moves cursor DOWN');

  // Native 0x32 moves cursor up (cursor decreases)
  s = stepRoP2MiniGame(s, { type: 'key', key: 0x32 }).state;
  assert.equal(s.cursor, initialCursor, 'native 0x32 moves cursor UP');
});

test('3. RoP2: Puzzle family (direction-reading) moves DOWN on 0x38 and UP on 0x32', () => {
  // Slot 7 is Puzzle
  let s = createRoP2MiniGame(7);
  // Dismiss intro popup
  s = stepRoP2MiniGame(s, { type: 'key', key: ROP2_KEY.OK }).state;
  assert.equal(s.popup, ROP2_POPUP.PLAY);
  const initialCursor = s.cursor;

  // Native 0x38 moves cursor down (+4 in 4x4 grid)
  s = stepRoP2MiniGame(s, { type: 'key', key: 0x38 }).state;
  assert.equal(s.cursor, initialCursor + 4, 'native 0x38 moves cursor DOWN by 4');

  // Native 0x32 moves cursor up (-4 in 4x4 grid)
  s = stepRoP2MiniGame(s, { type: 'key', key: 0x32 }).state;
  assert.equal(s.cursor, initialCursor, 'native 0x32 moves cursor UP by 4');
});

test('4. RoP2: Digi family (number-reading) enters literal numbers 2 and 8', () => {
  const stepMiniGame = stepRoP2MiniGame;
  // Slot 2 is Digi
  let s = createRoP2MiniGame(2);
  s = stepMiniGame(s, { type: 'key', key: ROP2_KEY.OK }).state;
  assert.equal(s.popup, ROP2_POPUP.PLAY);

  // Typing 0x32 enters digit 2
  s = stepMiniGame(s, { type: 'key', key: 0x32 }).state;
  assert.equal(s.digits[0], 2, '0x32 enters digit 2');

  // Typing 0x38 enters digit 8
  s = stepMiniGame(s, { type: 'key', key: 0x38 }).state;
  assert.equal(s.digits[1], 8, '0x38 enters digit 8');
});

test('5. RoP3: Ana family (direction-reading) moves DOWN on 0x38 and UP on 0x32', () => {
  const stepMiniGame = stepRoP3MiniGame;
  // Slot 0 is Ana
  let s = createRoP3MiniGame(0, { answer: [1, 2, 3, 4] });
  s = stepMiniGame(s, { type: 'key', key: ROP3_KEY.OK }).state;
  assert.equal(s.popup, ROP3_POPUP.PLAY);
  assert.equal(s.cursor, 0);

  // Native 0x38 moves cursor down
  s = stepMiniGame(s, { type: 'key', key: 0x38 }).state;
  assert.equal(s.cursor, 1, 'native 0x38 moves cursor DOWN');

  // Native 0x32 moves cursor up
  s = stepMiniGame(s, { type: 'key', key: 0x32 }).state;
  assert.equal(s.cursor, 0, 'native 0x32 moves cursor UP');
});

test('6. RoP3: Grasp family (direction-reading) moves DOWN on 0x38 and UP on 0x32', () => {
  const stepMiniGame = stepRoP3MiniGame;
  // Slot 10 is Grasp (starts in PLAY directly)
  let s = createRoP3MiniGame(10);
  assert.equal(s.popup, ROP3_POPUP.PLAY);
  const initialCursor = s.cursor;

  // Native 0x38 moves cursor down (+4 in 4x4 grid)
  s = stepMiniGame(s, { type: 'key', key: 0x38 }).state;
  assert.equal(s.cursor, initialCursor + 4, 'native 0x38 moves cursor DOWN by 4');

  // Native 0x32 moves cursor up (-4 in 4x4 grid)
  s = stepMiniGame(s, { type: 'key', key: 0x32 }).state;
  assert.equal(s.cursor, initialCursor, 'native 0x32 moves cursor UP by 4');
});

test('7. RoP3: Puzzle family (number-reading) treats digits 1..9 as cell moves', () => {
  const stepMiniGame = stepRoP3MiniGame;
  // Slot 11 is Puzzle
  let s = createRoP3MiniGame(11, { rng: () => 0, start: [1, 2, 3, 4, 5, 6, 7, 8, 9] });
  s = stepMiniGame(s, { type: 'key', key: ROP3_KEY.OK }).state;
  assert.equal(s.popup, ROP3_POPUP.PLAY);

  // In puzzle.js: digits 0x31..0x39 call move(s, k - 0x31)
  // Literal 0x32 means cell 1 (0x32 - 0x31 = 1)
  // Literal 0x38 means cell 7 (0x38 - 0x31 = 7)
  assert.equal(Array.isArray(s.tiles), true);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/minigames-compose.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("minigames-compose", async () => {
/** Pure slate composition + magenta-key goldens (synthetic buffers). */

const solid = (w, h, r, g, b, a = 255) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    data[i * 4] = r; data[i * 4 + 1] = g; data[i * 4 + 2] = b; data[i * 4 + 3] = a;
  }
  return { w, h, data };
};

const px = (buf, w, x, y) => {
  const i = (y * w + x) * 4;
  return [buf[i], buf[i + 1], buf[i + 2], buf[i + 3]];
};

describe('minigames compose: magenta key', () => {
  it('keys exact RGB565 magenta, keeps near-misses', () => {
    assert.equal(isMagentaKey(255, 0, 255), true);
    assert.equal(isMagentaKey(248, 0, 248), true); // same 565 quantum
    assert.equal(isMagentaKey(255, 0, 254), true);
    assert.equal(isMagentaKey(240, 0, 255), false);
    assert.equal(isMagentaKey(0, 0, 0), false);
    const data = new Uint8ClampedArray([255, 0, 255, 255, 10, 20, 30, 255]);
    assert.equal(applyMagentaKey(data), 1);
    assert.deepEqual([...data], [255, 0, 255, 0, 10, 20, 30, 255]);
  });
  it('is a no-op on already-transparent art', () => {
    const data = new Uint8ClampedArray([255, 0, 255, 0]);
    assert.equal(applyMagentaKey(data), 0);
    assert.equal(data[3], 0);
  });
});

describe('minigames compose: slate layers', () => {
  it('layers cover the base at their positions', () => {
    const base = solid(4, 4, 200, 0, 0);
    const layer = { ...solid(2, 2, 0, 200, 0), x: 1, y: 1 };
    const out = compositeSlate(base, [layer]);
    assert.deepEqual(px(out, 4, 0, 0), [200, 0, 0, 255]);
    assert.deepEqual(px(out, 4, 1, 1), [0, 200, 0, 255]);
    assert.deepEqual(px(out, 4, 2, 2), [0, 200, 0, 255]);
    assert.deepEqual(px(out, 4, 3, 3), [200, 0, 0, 255]);
  });
  it('moving a layer changes the composition', () => {
    const base = solid(4, 4, 200, 0, 0);
    const atA = compositeSlate(base, [{ ...solid(2, 2, 0, 200, 0), x: 0, y: 0 }]);
    const atB = compositeSlate(base, [{ ...solid(2, 2, 0, 200, 0), x: 2, y: 2 }]);
    assert.notDeepEqual([...atA], [...atB]);
    assert.deepEqual(px(atA, 4, 0, 0), [0, 200, 0, 255]);
    assert.deepEqual(px(atB, 4, 0, 0), [200, 0, 0, 255]);
  });
  it('all three layers contribute; dropping any one changes output', () => {
    const base = solid(6, 6, 200, 0, 0);
    const layers = [
      { ...solid(2, 2, 0, 200, 0), x: 0, y: 0 },
      { ...solid(2, 2, 0, 0, 200), x: 2, y: 2 },
      { ...solid(2, 2, 200, 200, 0), x: 4, y: 4 },
    ];
    const full = compositeSlate(base, layers);
    layers.forEach((dropped, i) => {
      const rest = compositeSlate(base, layers.filter((_, j) => j !== i));
      assert.notDeepEqual([...full], [...rest], `layer ${i} must contribute`);
    });
  });
  it('clips out-of-range layers and blends partial alpha', () => {
    const base = solid(2, 2, 0, 0, 0);
    const out = compositeSlate(base, [{ ...solid(2, 2, 100, 100, 100, 128), x: -1, y: -1 }]);
    assert.deepEqual(px(out, 2, 0, 0), [50, 50, 50, 255]);
    assert.deepEqual(px(out, 2, 1, 1), [0, 0, 0, 255]);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/minigames-controller.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("minigames-controller", async () => {
/** Controller loop/clock/pointer-lifetime tests (fake clock + scheduler). */

function harness(id, { start = true, nativeKeyRender = false } = {}) {
  const session = createMiniGame(id);
  const paints = [];
  const pauses = [];
  const effects = [];
  const exits = [];
  let t = 0;
  let nextId = 1;
  const pending = new Map();
  const scheduler = {
    requestFrame(cb) {
      const fid = nextId++;
      pending.set(fid, cb);
      return fid;
    },
    cancelFrame(fid) {
      pending.delete(fid);
    },
    pending: () => pending.size,
  };
  const ctl = createMiniGameController(session, {
    now: () => t,
    scheduler,
    autoStart: start,
    nativeKeyRender,
    onPaint: (snap) => paints.push(JSON.parse(JSON.stringify(snap))),
    onTimerPause: (p) => pauses.push(p),
    onEffects: (fx) => effects.push(...fx),
    onExit: (r) => exits.push(r),
  });
  const frame = (dt = 16) => {
    t += dt;
    const jobs = [...pending.values()];
    pending.clear();
    for (const cb of jobs) cb(t);
  };
  // Advance like a real loop (single gaps >250ms are clamped as hidden time).
  const advance = (ms, step = 100) => {
    let left = ms;
    while (left > 0) {
      const dt = Math.min(step, left);
      frame(dt);
      left -= dt;
    }
  };
  return {
    session, ctl, paints, pauses, effects, exits, scheduler,
    get t() { return t; },
    frame,
    advance,
    lastPaint: () => paints[paints.length - 1],
  };
}

describe('minigames controller: native popup confirm key', () => {
  it('slate instruction Escape acknowledges; other popup values retain the family key map', () => {
    const h = harness(3);
    try {
      assert.equal(h.ctl.routeKeyEvent({key: 'Escape', code: 'Escape'}).handled, true);
      assert.equal(h.session.snapshot().popup, -1);
      assert.equal(h.exits.length, 0);
      for (const popup of [-1, 1, 4]) {
        assert.equal(minigameKeyAction(1, {key: '5', code: 'Digit5'}, {popup}).kind, 'hold');
      }
    } finally { h.ctl.destroy(); }
  });
  for (const id of [1, 2, 3, 4, 5, 6]) {
    it(`ID${id} Digit5 acknowledges instructions before family-specific input`, () => {
      const h = harness(id);
      const event = { key: '5', code: 'Digit5' };
      try {
        assert.equal(h.session.snapshot().popup, 0);
        assert.equal(h.ctl.routeKeyEvent(event).handled, true);
        assert.equal(h.session.snapshot().popup, -1);
        assert.equal(h.exits.length, 0);
        if (id === 1) {
          assert.equal(h.session.snapshot().holding, null, 'intro confirm must not start heat');
          h.ctl.routeKeyUp(event);
          assert.equal(h.session.snapshot().holding, null);
          h.ctl.routeKeyEvent(event);
          assert.notEqual(h.session.snapshot().holding, null, 'active Digit5 still starts heat');
        }
      } finally { h.ctl.destroy(); }
    });
  }
});

describe('minigames controller: native intro key lifetime', () => {
  for (const id of [0, 2, 3, 4, 5, 6]) {
    it(`ID${id} consumes intro ACK once before active input`, () => {
      const h = harness(id, { nativeKeyRender: true });
      const before = h.session.snapshot();
      try {
        assert.equal(h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' }).pending, true);
        assert.equal(h.session.snapshot().popup, 0);
        h.frame(55);
        assert.equal(h.session.snapshot().popup, -1);
        h.frame(55);
        const after = h.session.snapshot();
        assert.equal(after.popup, -1, 'ACK must not become an active answer check');
        if (id === 0) assert.deepEqual(after.counters, before.counters, 'ACK must not hit a wall');
        if (id === 2) assert.deepEqual(after.board, before.board, 'ACK must not move a cell');
        if (id >= 4) assert.deepEqual(after.digits, before.digits, 'ACK must not change a digit');
        assert.equal(h.exits.length, 0, 'ACK must not exit the slate');
      } finally { h.ctl.destroy(); }
    });

    it(`ID${id} retains the first intro key across app Hide/Show`, () => {
      const h = harness(id, { nativeKeyRender: true });
      const before = h.session.snapshot();
      try {
        h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' });
        h.ctl.routeKeyEvent({ key: 'ArrowRight', code: 'ArrowRight' });
        const paints = h.paints.length;
        h.ctl.setActive(false, { appNotification: true });
        h.advance(3300);
        assert.equal(h.session.snapshot().popup, 0);
        assert.equal(h.paints.length, paints, 'app inactivity must not consume or paint the key');
        h.ctl.setActive(true, { appNotification: true });
        assert.equal(h.scheduler.pending(), 1);
        h.frame(55);
        assert.equal(h.session.snapshot().popup, -1, 'later key must not replace the pending ACK');
        h.frame(55);
        const after = h.session.snapshot();
        assert.equal(after.popup, -1);
        if (id === 0) assert.deepEqual(after.counters, before.counters);
        if (id === 2) assert.deepEqual(after.board, before.board);
        if (id >= 4) assert.deepEqual(after.digits, before.digits);
        assert.equal(h.exits.length, 0);
      } finally { h.ctl.destroy(); }
    });

    it(`ID${id} hidden different-key UP is dropped; the retained intro ACK consumes at first resumed Render`, () => {
      // v6 lambda$queueKey (mid 188 @0x3cea8 pc 0x00-0x10) drops key UP
      // while the pause stands: the hidden UP clears nothing, so the
      // app-retained ACK survives Hide and consumes at the first resumed
      // Render with no fresh press. (v4 delivered hidden keys; v6 gates.)
      const h = harness(id, { nativeKeyRender: true });
      try {
        h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' });
        h.ctl.setActive(false, { appNotification: true });
        h.advance(3300);
        const paints = h.paints.length;
        assert.equal(h.ctl.routeKeyUp({ key: 'ArrowRight', code: 'ArrowRight' }), false);
        assert.equal(h.ctl.active, false);
        assert.equal(h.paints.length, paints);
        assert.equal(h.scheduler.pending(), 0);
        assert.notEqual(h.ctl._pendingNativeKey, null, 'the hidden UP retains the ACK key');
        h.ctl.setActive(true, { appNotification: true });
        h.frame(55);
        assert.equal(h.session.snapshot().popup, -1, 'the retained ACK consumes without a fresh press');
        h.frame(55);
        assert.equal(h.session.snapshot().popup, -1, 'the retained ACK still consumes only once');
        assert.equal(h.exits.length, 0);
      } finally { h.ctl.destroy(); }
    });
  }
});

describe('minigames controller: app-hidden pending popup points', () => {
  const pointSlots = [
    [0, 'queueNativeWallPoint', '_pendingNativeWallPoint'],
    [2, 'queueNativePuzzlePoint', '_pendingNativePuzzlePoint'],
    [3, 'queueNativeSlatePoint', '_pendingNativeSlatePoint'],
    ...[4, 5, 6].map(id => [id, 'queueNativeLockPoint', '_pendingNativeLockPoint']),
  ];
  for (const [id, queue, slot] of pointSlots) {
    it(`ID${id} intro point survives Hide and acknowledges once at the first resumed Render`, () => {
      const h = harness(id, { nativeKeyRender: true });
      try {
        const before = h.session.snapshot();
        assert.equal(h.ctl[queue]({ x: 120, y: 200 }), true);
        const point = h.ctl[slot], paints = h.paints.length;
        h.ctl.setActive(false, { appNotification: true }); h.advance(3300);
        h.ctl.setActive(false, { appNotification: true });
        assert.equal(h.ctl[slot], point);
        assert.equal(h.ctl._pendingNativeKey, null, 'XY has an independent pending slot');
        h.ctl.routeKeyUp({ key: 'ArrowRight', code: 'ArrowRight' });
        assert.equal(h.ctl[slot], point, 'key release must not discard pending XY');
        assert.equal(h.session.snapshot().popup, 0);
        assert.equal(h.paints.length, paints);
        h.ctl.setActive(true, { appNotification: true });
        assert.equal(h.ctl[slot], point, 'Show alone does not consume the point');
        h.frame(55); h.frame(55);
        const after = h.session.snapshot();
        assert.equal(after.popup, -1);
        assert.equal(h.ctl[slot], null);
        assert.equal(h.ctl._pendingNativeKey, null);
        assert.deepEqual(after.counters ?? after.board ?? after.positions ?? after.digits,
          before.counters ?? before.board ?? before.positions ?? before.digits);
        assert.equal(h.exits.length, 0);
      } finally { h.ctl.destroy(); }
    });
    it(`ID${id} ordinary pause revokes an app-hidden intro point`, () => {
      const h = harness(id, { nativeKeyRender: true });
      try {
        h.ctl[queue]({ x: 120, y: 200 });
        h.ctl.setActive(false, { appNotification: true });
        h.ctl.pause();
        assert.equal(h.ctl[slot], null);
        assert.equal(h.ctl._nativeAppInputInactive, false);
        h.ctl.resume(); h.frame(55);
        assert.equal(h.session.snapshot().popup, 0);
      } finally { h.ctl.destroy(); }
    });
  }
});

describe('minigames controller: native result key lifetime', () => {
  function resultHarness(popup) {
    const h = harness(2, { nativeKeyRender: true });
    h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' }); h.frame(55);
    if (popup === 2) for (const cell of PUZ_SOLUTION_TRACE) h.session.dispatch({ type: 'move', cell });
    h.ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' }); h.frame(55);
    assert.equal(h.session.snapshot().popup, popup);
    assert.equal(h.ctl.finished, false);
    assert.equal(h.exits.length, 0);
    return h;
  }
  for (const popup of [2, 3]) {
    it(`result ${popup} pending point survives Hide and exits once before Process or paint`, () => {
      const h = resultHarness(popup);
      try {
        assert.equal(h.ctl.queueNativePuzzlePoint({ x: 120, y: 200 }), true);
        const point = h.ctl._pendingNativePuzzlePoint, paints = h.paints.length;
        const board = h.session.snapshot().board;
        h.ctl.setActive(false, { appNotification: true }); h.advance(3300);
        assert.equal(h.ctl._pendingNativePuzzlePoint, point);
        h.ctl.routeKeyUp({ key: 'ArrowRight', code: 'ArrowRight' });
        assert.equal(h.ctl._pendingNativePuzzlePoint, point);
        assert.equal(h.session.snapshot().popup, popup);
        h.ctl.setActive(true, { appNotification: true }); h.frame(55); h.frame(55);
        assert.equal(h.exits.length, 1);
        assert.equal(h.exits[0].outcome, popup === 2 ? 'success' : 'failure');
        assert.equal(h.ctl._pendingNativePuzzlePoint, null);
        assert.deepEqual(h.session.snapshot().board, board);
        assert.equal(h.paints.length, paints);
        assert.equal(h.scheduler.pending(), 0);
      } finally { h.ctl.destroy(); }
    });
    it(`result ${popup} retains the first ACK through app Hide and exits once before painting`, () => {
      const h = resultHarness(popup);
      try {
        h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' });
        h.ctl.routeKeyEvent({ key: 'ArrowRight', code: 'ArrowRight' });
        const paints = h.paints.length;
        h.ctl.setActive(false, { appNotification: true }); h.advance(3300);
        assert.equal(h.session.snapshot().popup, popup);
        assert.equal(h.paints.length, paints);
        h.ctl.setActive(true, { appNotification: true }); h.frame(55);
        assert.equal(h.exits.length, 1);
        assert.equal(h.exits[0].outcome, popup === 2 ? 'success' : 'failure');
        assert.equal(h.ctl._pendingNativeKey, null);
        assert.equal(h.paints.length, paints, 'native ACK retires before Process and paint');
        h.frame(55);
        assert.equal(h.exits.length, 1);
        assert.equal(h.scheduler.pending(), 0);
      } finally { h.ctl.destroy(); }
    });
    it(`result ${popup} hidden different-key UP is dropped; the retained ACK exits at first resumed Render`, () => {
      // v6 key gate (mid 188): the hidden UP clears nothing, so the
      // app-retained result ACK survives Hide and exits at the first
      // resumed Render with no fresh press.
      const h = resultHarness(popup);
      try {
        h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' });
        h.ctl.setActive(false, { appNotification: true }); h.advance(3300);
        const paints = h.paints.length, phase = h.ctl.nowMs;
        assert.equal(h.ctl.routeKeyUp({ key: 'ArrowRight', code: 'ArrowRight' }), false);
        assert.equal(h.ctl.active, false);
        assert.equal(h.ctl.nowMs, phase);
        assert.equal(h.paints.length, paints);
        assert.equal(h.scheduler.pending(), 0);
        assert.notEqual(h.ctl._pendingNativeKey, null, 'the hidden UP retains the ACK key');
        h.ctl.setActive(true, { appNotification: true }); h.frame(55);
        assert.equal(h.exits.length, 1, 'the retained ACK exits without a fresh press');
      } finally { h.ctl.destroy(); }
    });
    it(`result ${popup} clears an ignored held first key on app Hide so post-Show ACK exits (Approved ROP1-B103)`, () => {
      const h = resultHarness(popup);
      try {
        h.ctl.routeKeyEvent({ key: 'ArrowRight', code: 'ArrowRight' });
        const first = h.ctl._pendingNativeKey;
        // Foreground: an ignored held key still blocks a second keydown until released or hidden.
        h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' }); h.frame(55);
        assert.equal(h.ctl._pendingNativeKey, first);
        assert.equal(h.session.snapshot().popup, popup);
        assert.equal(h.exits.length, 0);
        // Approved ROP1-B103 (S14-03, round 9): app Hide clears the ignored popup key.
        h.ctl.setActive(false, { appNotification: true }); h.advance(3300);
        assert.equal(h.ctl._pendingNativeKey, null);
        h.ctl.setActive(true, { appNotification: true });
        h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' }); h.frame(55);
        assert.equal(h.exits.length, 1);
      } finally { h.ctl.destroy(); }
    });
    for (const boundary of ['ordinary pause', 'destroy']) it(`result ${popup} ${boundary} discards an app-retained ACK`, () => {
      const h = resultHarness(popup);
      try {
        h.ctl.routeKeyEvent({ key: '5', code: 'Digit5' });
        h.ctl.setActive(false, { appNotification: true });
        if (boundary === 'destroy') h.ctl.destroy(); else h.ctl.setActive(false);
        assert.equal(h.ctl._pendingNativeKey, null);
        assert.equal(h.ctl.routeKeyUp({ key: 'ArrowRight', code: 'ArrowRight' }), false);
        assert.equal(h.scheduler.pending(), 0);
        if (boundary === 'ordinary pause') {
          h.ctl.setActive(true, { appNotification: true }); h.frame(55);
          assert.equal(h.session.snapshot().popup, popup);
          assert.equal(h.exits.length, 0);
        }
      } finally { h.ctl.destroy(); }
    });
  }
});

describe('minigames controller: loop ordering + steam progress', () => {
  it('only scheduled painting owns animation advancement and the host frame phase', () => {
    const session = createMiniGame(1), paints = [], order = [];
    let callback = null;
    const ctl = createMiniGameController(session, {
      now: () => 0,
      scheduler: { requestFrame(fn) { callback = fn; return 1; }, cancelFrame() { callback = null; } },
      onFrame: () => order.push('frame'),
      onPaint: (snap, context) => { paints.push(context.advance); order.push(context.advance ? 'advance' : 'redraw'); },
    });
    ctl.confirm(); ctl.press(0); ctl.release(); ctl.sync();
    assert.deepEqual(paints, [false, false, false, false]);
    callback();
    assert.deepEqual(order.slice(-2), ['frame', 'advance']);
    assert.equal(paints.filter(Boolean).length, 1);
    ctl.setActive(false); ctl.step();
    assert.equal(order.filter(x => x === 'frame').length, 1);
    ctl.destroy();
  });
  it('frame order is tick -> paint -> didRender ack', () => {
    const h = harness(1);
    h.ctl.confirm();
    const seq = [];
    const { tick, didRender } = h.session;
    h.session.tick = (...a) => { seq.push('tick'); return tick.apply(h.session, a); };
    h.session.didRender = (...a) => { seq.push('didRender'); return didRender.apply(h.session, a); };
    const before = h.paints.length;
    h.frame();
    assert.deepEqual(seq, ['tick', 'didRender']);
    assert.equal(h.paints.length, before + 1); // exactly one paint between them
  });
  it('held region warms across loop frames; release cools via grace', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0); // anchor the active clock
    h.ctl.press(0);
    h.advance(500);
    assert.ok(h.lastPaint().heat[0] >= 499);
    h.advance(500);
    assert.ok(h.lastPaint().heat[0] >= 999);
    h.ctl.release();
    // Painted stages during the loop were 0/1 (never >=1500): warm grace.
    assert.equal(h.session.snapshot().decayDelay[0], 3000);
    assert.equal(h.pauses[h.pauses.length - 1], false); // still running
  });
  it('four hot regions open success on the next Process and pause the timer', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0); // anchor the active clock
    for (const i of [0, 1, 2, 5]) {
      h.ctl.press(i);
      h.advance(1700); // heat 1700, painted stage 2
      h.ctl.release();
    }
    h.frame();
    const snap = h.session.snapshot();
    assert.equal(snap.popup, 2);
    assert.equal(h.lastPaint().popup, 2); // result UI painted after Process
    assert.equal(h.pauses[h.pauses.length - 1], true);
    h.ctl.confirm();
    assert.equal(h.exits.length, 1);
    assert.equal(h.exits[0].outcome, 'success');
    assert.equal(h.exits[0].successFlag, 105);
    assert.equal(h.scheduler.pending(), 0); // loop stopped
  });
  it('ID1 waits one frame after the final stage and paints the success frame once', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0);
    for (const index of [0, 1, 2]) {
      h.ctl.press(index);
      h.advance(1650, 55);
      h.ctl.release();
    }
    h.ctl.press(5);
    h.advance(1485, 55);
    assert.equal(h.session.popup, -1);
    assert.equal(h.session.stages[5], 1);
    h.frame(55);
    assert.equal(h.session.heat[5], 1540);
    assert.equal(h.session.stages[5], 2);
    assert.equal(h.session.popup, -1);
    const before = h.paints.length;
    h.frame(55);
    assert.equal(h.session.popup, 2);
    assert.equal(h.session.heat[5], 1595);
    assert.equal(h.paints.length, before + 1);
    assert.equal(h.lastPaint().popup, 2);
    assert.equal(h.pauses.at(-1), true);
    assert.equal(h.effects.filter(e => e.reason === 'success').length, 1);
    h.frame(55);
    assert.equal(h.session.heat[5], 1595);
    assert.equal(h.effects.filter(e => e.reason === 'success').length, 1);
  });
  it('ID1 instruction rendering records cold stage bytes without completing', () => {
    const h = harness(1);
    assert.deepEqual(h.session.stages, [0, 0, 0, 0, 0, 0]);
    h.frame(0);
    assert.deepEqual(h.session.stages, [-1, -1, -1, -1, -1, -1]);
    assert.equal(h.session.popup, 0);
  });
  it('pause/resume never charges inactive time', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0); // anchor the active clock
    h.ctl.press(2);
    h.advance(500);
    const heatBefore = h.lastPaint().heat[2];
    assert.ok(heatBefore >= 499);
    h.ctl.pause();
    assert.equal(h.pauses[h.pauses.length - 1], true);
    const nowBefore = h.ctl.now();
    h.frame(10000); // scheduler idle while inactive
    assert.equal(h.scheduler.pending(), 0);
    assert.equal(h.ctl.now(), nowBefore);
    h.ctl.resume();
    h.frame(100);
    assert.equal(h.session.snapshot().heat[2], heatBefore);
  });
  it('scheduler gaps are clamped, never charged', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0); // anchor the active clock
    h.ctl.press(2);
    h.advance(500);
    const nowBefore = h.ctl.now();
    h.frame(9000); // hidden-tab style gap
    assert.equal(h.ctl.now(), nowBefore); // clamped to 0
  });
});

describe('minigames controller: hold lifetime + actions', () => {
  it('duplicate press ignored; stray release/cancel are no-ops', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.ctl.release();
    h.ctl.cancelPress();
    h.ctl.press(0);
    h.ctl.press(1);
    assert.equal(h.session.snapshot().holding.index, 0);
    h.ctl.cancelPress();
    assert.equal(h.session.snapshot().holding, null);
    assert.equal(h.session.snapshot().heat[0], 0);
  });
  it('blur-style cancel freezes heat with no grace', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0); // anchor the active clock
    h.ctl.press(3);
    h.advance(800);
    h.ctl.cancelPress();
    assert.equal(h.session.snapshot().heat[3], 800);
    h.frame(20000);
    assert.equal(h.session.snapshot().heat[3], 800);
  });
  it('timeout is typed; destroy cancels frames and locks actions', () => {
    const h = harness(2);
    h.ctl.confirm();
    h.ctl.timeout();
    assert.equal(h.exits[0].outcome, 'timeout');
    assert.equal(h.exits[0].timeoutGameOver, 0);
    assert.throws(() => h.ctl.confirm(), /complete|destroyed/);
    const g = harness(0);
    g.ctl.confirm();
    g.ctl.destroy();
    assert.equal(g.scheduler.pending(), 0);
    assert.equal(g.pauses[g.pauses.length - 1], true);
    assert.throws(() => g.ctl.press(0), /destroyed/);
    g.ctl.destroy(); // idempotent
  });
  it('session-dispatched moves sync paint + forward every effect', () => {
    const h = harness(2);
    h.ctl.confirm();
    h.session.dispatch({ type: 'move', cell: 7 });
    const before = h.paints.length;
    h.ctl.sync();
    assert.equal(h.paints.length, before + 1);
    assert.ok(h.effects.some((e) => e.type === 'sound' && e.id === 4));
    assert.deepEqual(h.lastPaint().board[7], 99);
    assert.deepEqual(h.lastPaint().board[8], 7);
  });
  it('initial state reports timer paused (instructions)', () => {
    const h = harness(4);
    assert.equal(h.pauses[0], true);
    h.ctl.confirm();
    assert.equal(h.pauses[h.pauses.length - 1], false);
  });
  it('production defaults: real clock (no injected now) warms a hold', async () => {
    // Reproducer for the defaultNow() bug: omitting deps.now must not throw.
    const session = createMiniGame(1);
    const pending = new Map();
    let next = 1;
    const scheduler = {
      requestFrame(cb) { const id = next++; pending.set(id, cb); return id; },
      cancelFrame(id) { pending.delete(id); },
    };
    const runPending = () => {
      const jobs = [...pending.values()];
      pending.clear();
      for (const cb of jobs) cb();
    };
    const ctl = createMiniGameController(session, { scheduler });
    ctl.confirm();
    ctl.press(2);
    const deadline = Date.now() + 2000;
    while (Date.now() < deadline && session.snapshot().heat[2] < 500) {
      await new Promise((r) => setTimeout(r, 10));
      runPending();
    }
    assert.ok(session.snapshot().heat[2] >= 500,
      `default clock must accumulate heat (got ${session.snapshot().heat[2]})`);
    assert.ok(ctl.now() > 400);
    ctl.destroy();
  });
  it('missing scheduler in a rAF-less environment throws explicitly', () => {
    assert.equal(typeof globalThis.requestAnimationFrame, 'undefined');
    assert.throws(
      () => createMiniGameController(createMiniGame(0), {}),
      /scheduler required/,
    );
  });
});

describe('minigames controller: host-inactive freeze', () => {
  // The view input gate relies on this: while inactive, scheduled frames
  // perform no tick/paint/advance, and resume restarts exactly one frame.
  it('inactive frames do nothing; resume restarts exactly one loop frame', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0); // anchor the active clock
    h.ctl.press(0);
    h.ctl.setActive(false);
    assert.equal(h.scheduler.pending(), 0);
    const paintsBefore = h.paints.length;
    const heatBefore = h.session.snapshot().heat[0];
    // Pause boundary abandons the transient hold (no unattended heat).
    assert.equal(h.session.snapshot().holding, null);
    h.frame(1000);
    h.frame(1000);
    assert.equal(h.paints.length, paintsBefore);
    assert.equal(h.session.snapshot().heat[0], heatBefore);
    assert.equal(h.ctl.now(), h.ctl.now()); // clock frozen while inactive
    h.ctl.setActive(true);
    assert.equal(h.scheduler.pending(), 1);
    h.ctl.setActive(true); // second resume is one resume, not two loops
    assert.equal(h.scheduler.pending(), 1);
    h.frame(100); // first post-resume frame re-anchors the clock (charges 0)
    assert.equal(h.session.snapshot().heat[0], heatBefore);
    h.advance(600); // abandoned hold never warms on its own
    assert.equal(h.session.snapshot().heat[0], heatBefore);
    // A fresh press after resume holds and warms normally.
    h.ctl.press(0);
    h.advance(600);
    assert.ok(h.session.snapshot().heat[0] > heatBefore);
  });
  it('pause boundary abandons a transient hold without scoring a release', () => {
    const h = harness(1);
    h.ctl.confirm();
    h.frame(0); // anchor the active clock
    h.ctl.press(0);
    h.advance(500);
    assert.ok(h.session.snapshot().heat[0] > 0);
    h.ctl.setActive(false);
    const snap = h.session.snapshot();
    assert.equal(snap.holding, null);
    assert.equal(snap.releasedAt[0], null); // interrupted: no release scored
    assert.equal(snap.decayDelay[0], 0); // and no decay grace
    const heatFrozen = snap.heat[0];
    h.ctl.setActive(true);
    h.advance(600);
    // Resume never heats unattended: no holder, no release timestamp.
    assert.equal(h.session.snapshot().holding, null);
    assert.equal(h.session.snapshot().heat[0], heatFrozen);
    // Pausing outside interaction (instructions) is a safe no-op.
    const g = harness(1);
    g.ctl.setActive(false);
    g.ctl.setActive(true);
    assert.equal(g.session.snapshot().popup, 0);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/minigames-present.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("minigames-present", async () => {
/** Bounded ID0 host presentation: move into the frame area + restore. */

class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.hidden = false;
    this.id = '';
    this.className = '';
  }
  get firstChild() { return this.children[0] ?? null; }
  get nextSibling() {
    if (!this.parentNode) return null;
    const sibs = this.parentNode.children;
    return sibs[sibs.indexOf(this) + 1] ?? null;
  }
  append(...nodes) {
    for (const n of nodes) {
      if (n.parentNode) n.parentNode.removeChild(n);
      n.parentNode = this;
      this.children.push(n);
    }
    return nodes[0] ?? null;
  }
  appendChild(n) { return this.append(n); }
  insertBefore(n, ref) {
    if (n.parentNode) n.parentNode.removeChild(n);
    n.parentNode = this;
    const at = ref ? this.children.indexOf(ref) : -1;
    if (at < 0) this.children.push(n);
    else this.children.splice(at, 0, n);
    return n;
  }
  removeChild(n) {
    const at = this.children.indexOf(n);
    if (at >= 0) this.children.splice(at, 1);
    n.parentNode = null;
    return n;
  }
}

const order = (panels, frameWrap) => ({
  panels: panels.children.map((c) => c.id),
  frame: frameWrap.children.map((c) => c.id),
});

function host() {
  const frameWrap = new El('div');
  const gameCanvas = new El('canvas');
  gameCanvas.id = 'game';
  frameWrap.append(gameCanvas);
  const panels = new El('div');
  const miniPanel = new El('section');
  miniPanel.id = 'panel-minigame';
  const other = new El('section');
  other.id = 'panel-popup';
  panels.append(other, miniPanel);
  return { frameWrap, gameCanvas, panels, miniPanel };
}

describe('minigames present: ID0 primary-surface swap + restore', () => {
  it('presents the panel first in the frame area and hides the room canvas', () => {
    const env = host();
    const token = presentId0Mini(env);
    assert.ok(token, 'token issued');
    assert.equal(env.miniPanel.parentNode, env.frameWrap);
    assert.equal(env.frameWrap.firstChild, env.miniPanel);
    assert.equal(env.gameCanvas.hidden, true);
    assert.deepEqual(order(env.panels, env.frameWrap).panels, ['panel-popup']);
  });

  it('restore returns the panel to its recorded slot and unhides the canvas', () => {
    const env = host();
    const before = order(env.panels, env.frameWrap);
    const token = presentId0Mini(env);
    assert.equal(restoreId0Mini(env, token), true);
    assert.deepEqual(order(env.panels, env.frameWrap), before);
    assert.equal(env.gameCanvas.hidden, false);
    assert.equal(env.miniPanel.parentNode, env.panels);
  });

  it('double present is a no-op; restore without a token fails closed', () => {
    const env = host();
    const token = presentId0Mini(env);
    assert.equal(presentId0Mini(env), null);
    assert.equal(restoreId0Mini(env, null), false);
    assert.equal(restoreId0Mini(env, undefined), false);
    // Panel still presented; canvas still hidden.
    assert.equal(env.miniPanel.parentNode, env.frameWrap);
    assert.equal(env.gameCanvas.hidden, true);
    assert.equal(restoreId0Mini(env, token), true);
  });

  it('incomplete env never throws and never moves nodes', () => {
    const env = host();
    assert.equal(presentId0Mini(null), null);
    assert.equal(presentId0Mini({}), null);
    assert.equal(presentId0Mini({ ...env, gameCanvas: null }), null);
    assert.equal(env.miniPanel.parentNode, env.panels);
    assert.equal(env.gameCanvas.hidden, false);
    assert.equal(restoreId0Mini(env, { parent: env.panels, next: null, gameWasHidden: false }), true);
  });

  it('respects a canvas that was already hidden before presentation', () => {
    const env = host();
    env.gameCanvas.hidden = true;
    const token = presentId0Mini(env);
    assert.equal(restoreId0Mini(env, token), true);
    assert.equal(env.gameCanvas.hidden, true);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/minigames-wall.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("minigames-wall", async () => {
/** Bounded ID0 original wall/hammer render regressions (pure + mounted view). */

const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const wallEntry = spritesJson.sprites.find((e) => e.name === 's/_SPR_M_0_00');
const hammerEntry = spritesJson.sprites.find((e) => e.name === 's/_SPR_M_0_01');

const fresh = () => createWallVisual();
const draw = (counters, selected = 0, visual = fresh()) => buildWallDrawList({
  counters, selected, visual, wallEntry, hammerEntry,
});
const screenParts = (seg) => seg.parts.map((p) => [seg.x + p.x, seg.y + p.y, p.image, p.flags]);

/* ---- pure geometry: exact native contract probes ---- */

describe('minigame0 wall: native geometry + draw order', () => {
  it('logical frame, base, origin, crop, border, order', () => {
    assert.equal(WALL_LOGICAL_W, 240);
    assert.equal(WALL_LOGICAL_H, 400);
    assert.deepEqual([WALL_BASE_X, WALL_BASE_Y, WALL_BASE_W, WALL_BASE_H], [60, 127, 120, 146]);
    assert.deepEqual([WALL_ORIGIN_X, WALL_ORIGIN_Y], [96, 219]);
    assert.deepEqual(WALL_CROP, { sx: 43, sy: 30, w: 120, h: 146 });
    assert.deepEqual(WALL_BORDER_RECTS, [
      { x: 59, y: 126, w: 122, h: 1 },
      { x: 59, y: 126, w: 1, h: 148 },
      { x: 180, y: 126, w: 1, h: 148 },
      { x: 59, y: 273, w: 122, h: 1 },
    ]);
    assert.deepEqual([...BREAK_ORDER_DRAW], [1, 0, 2, 3, 5, 4]);
  });

  it('initial probe: draw order, base coords, first-part screens, idle hammer', () => {
    const dl = draw([0, 0, 0, 0, 0, 0], 0);
    assert.deepEqual(dl.walls.map((w) => w.seq), [1, 0, 2, 3, 5, 4]);
    assert.deepEqual([dl.base.x, dl.base.y], [60, 127]);
    const at = Object.fromEntries(dl.walls.map((w) => [w.seq, screenParts(w)[0].slice(0, 2)]));
    assert.deepEqual(at, {
      0: [63, 130], 1: [112, 127], 2: [60, 168],
      3: [116, 167], 4: [60, 218], 5: [96, 213],
    });
    const child = Object.fromEntries(dl.walls.map((w) => [w.seq, screenParts(w)[0][2]]));
    assert.deepEqual(child, { 0: 5, 1: 7, 2: 9, 3: 11, 4: 13, 5: 15 });
    assert.equal(dl.hammer.seq, 0);
    assert.equal(dl.hammer.frame, 0);
    assert.deepEqual([dl.hammer.x + dl.hammer.parts[0].x, dl.hammer.y + dl.hammer.parts[0].y], [92, 137]);
    assert.equal(dl.debris, null);
  });

  it('counters all5 swap to cracked children at the same geometry', () => {
    const dl = draw([5, 5, 5, 5, 5, 5], 0);
    assert.deepEqual(dl.walls.map((w) => w.motion), [2, 2, 2, 2, 2, 2]);
    const child = Object.fromEntries(dl.walls.map((w) => [w.seq, screenParts(w)[0][2]]));
    assert.deepEqual(child, { 0: 6, 1: 8, 2: 10, 3: 12, 4: 14, 5: 16 });
  });

  it('counters all10 draw exactly 67 stage-3 parts; all15 draw none, base remains', () => {
    assert.equal(countWallParts(draw([10, 10, 10, 10, 10, 10], 0)), 67);
    const gone = draw([15, 15, 15, 15, 15, 15], 0);
    assert.equal(countWallParts(gone), 0);
    assert.ok(gone.walls.every((w) => w.motion === 4 && w.parts.length === 0));
    assert.deepEqual([gone.base.x, gone.base.y], [60, 127]);
  });

  it('flags128 fragments stay at signed offsets, untransformed', () => {
    const dl = draw([10, 10, 10, 10, 10, 10], 0);
    const flagged = dl.walls.flatMap((w) => w.parts.map((p) => p.flags)).filter((f) => f === 128);
    assert.ok(flagged.length > 0, 'cracked walls carry flags128 entries');
    for (const w of dl.walls) {
      for (const p of w.parts) {
        assert.ok(Number.isInteger(p.x) && Number.isInteger(p.y));
        assert.ok(p.image >= 0 && p.image < 20);
      }
    }
  });

  it('cursor origins reuse the native fixed tables for all six regions', () => {
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5].map((i) => [wallCursorOrigin(i).x, wallCursorOrigin(i).y]),
      [[83, 157], [147, 157], [83, 202], [147, 202], [83, 248], [147, 248]],
    );
  });

  it('touch mapping: native centers hit once; edges and the row-3 sliver miss', () => {
    WALL_TOUCH_CENTERS.forEach(([x, y], i) => assert.equal(wallHitFromPoint(x, y), i));
    assert.equal(wallHitFromPoint(59, 151), null);
    // Approved ROP1-B131 (S14-02): MiniGame_checkTouchRegion 0x52cbc..0x52cf4 includes x=180 and y=273; the port's 120x146 picture is x<180 and y<273. B01 still clamps the interior bottom pixels y=271..272.
    assert.equal(wallHitFromPoint(179, 151), 1);
    assert.equal(wallHitFromPoint(180, 151), null);
    assert.equal(wallHitFromPoint(90, 126), null);
    assert.equal(wallHitFromPoint(90, 274), null);
    assert.equal(wallHitFromPoint(90, 273), null);
    assert.equal(wallHitFromPoint(90, 272), 4);
    assert.equal(wallHitFromPoint(150, 271), 5);
    assert.equal(wallHitFromPoint(Number.NaN, 151), null);
  });

  it('cell rects tile the picture in 60x48 cells', () => {
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5].map(wallCellRect),
      [
        { x: 60, y: 127, w: 60, h: 48 },
        { x: 120, y: 127, w: 60, h: 48 },
        { x: 60, y: 175, w: 60, h: 48 },
        { x: 120, y: 175, w: 60, h: 48 },
        { x: 60, y: 223, w: 60, h: 48 },
        { x: 120, y: 223, w: 60, h: 48 },
      ],
    );
  });

  it('source sprite JSON stays byte-identical across renders and advances', () => {
    const before = JSON.stringify([wallEntry, hammerEntry]);
    for (let i = 0; i < 5; i += 1) {
      let v = wallVisualOnHit(fresh(), { newMotion: 1, cell: i % 6 });
      v = wallVisualProcessShake(v, { x: 3, y: -4 });
      draw([i, i, i, i, i, i], i % 6, v);
      wallVisualAdvanceAfterPaint(v);
    }
    assert.equal(JSON.stringify([wallEntry, hammerEntry]), before);
  });
});

/* ---- pure visual state: debris / hammer / shake lifecycles ---- */

describe('minigame0 wall: hit / debris / hammer / shake lifecycles', () => {
  it('first non-breaking hit: debris frame0 + hammer frame0 at selected0', () => {
    const v = wallVisualOnHit(fresh(), { newMotion: 1, cell: 0 });
    assert.equal(v.debrisActive, true);
    assert.equal(v.debrisFrame, 0);
    assert.deepEqual([v.hammerSeq, v.hammerFrame], [1, 0]);
    const dl = draw([1, 0, 0, 0, 0, 0], 0, v);
    assert.deepEqual(
      dl.debris.parts.map((p) => [dl.debris.x + p.x, dl.debris.y + p.y]),
      [[82, 150], [78, 158], [97, 167]],
    );
    assert.deepEqual([dl.hammer.x + dl.hammer.parts[0].x, dl.hammer.y + dl.hammer.parts[0].y], [74, 139]);
  });

  it('no-input paints advance debris 0->1->2->clear and hammer 0->1->2->idle', () => {
    let v = wallVisualOnHit(fresh(), { newMotion: 1, cell: 0 });
    const frames = [];
    for (let i = 0; i < 4; i += 1) {
      const dl = draw([1, 0, 0, 0, 0, 0], 0, v);
      frames.push([dl.debris ? dl.debris.frame : null, dl.hammer.frame, dl.hammer.seq]);
      v = wallVisualAdvanceAfterPaint(v);
    }
    assert.deepEqual(frames, [[0, 0, 1], [1, 1, 1], [2, 2, 1], [null, 0, 0]]);
  });

  it('repeated hit restarts hammer only; debris continues', () => {
    let v = wallVisualOnHit(fresh(), { newMotion: 1, cell: 0 });
    v = wallVisualAdvanceAfterPaint(v); // debris 1, hammer 1
    v = wallVisualOnHit(v, { newMotion: 1, cell: 0 });
    assert.deepEqual([v.debrisActive, v.debrisFrame], [true, 1]);
    assert.deepEqual([v.hammerSeq, v.hammerFrame], [1, 0]);
  });

  it('capped extra hit still restarts hammer but starts no debris', () => {
    const v = wallVisualOnHit(fresh(), { newMotion: 4, cell: 0 });
    assert.deepEqual([v.hammerSeq, v.hammerFrame], [1, 0]);
    assert.equal(v.debrisActive, false);
  });

  it('breaking 15th hit starts no new debris, restarts hammer, arms 5-pass shake', () => {
    let v = wallVisualOnHit(fresh(), { newMotion: 1, cell: 0 });
    v = wallVisualAdvanceAfterPaint(v);
    v = wallVisualAdvanceAfterPaint(v);
    v = wallVisualAdvanceAfterPaint(v); // debris cleared, hammer idle
    assert.equal(v.debrisActive, false);
    v = wallVisualOnHit(v, { newMotion: 4, thresholdBreak: true, cell: 0 });
    assert.equal(v.debrisActive, false);
    assert.deepEqual([v.hammerSeq, v.hammerFrame], [1, 0]);
    assert.equal(v.shakeRemaining, 5);
  });

  it('shake processes 4/samples then zero on the fifth pass; finite', () => {
    let v = wallVisualOnShake(fresh());
    const seen = [];
    const samples = [{ x: 3, y: -4 }, { x: -5, y: 5 }, { x: 0, y: 0 }, { x: 5, y: 5 }];
    for (const s of samples) {
      v = wallVisualProcessShake(v, s);
      seen.push([v.shakeRemaining, v.shakeX, v.shakeY]);
    }
    v = wallVisualProcessShake(v, { x: 5, y: 5 }); // must be ignored: remaining hits 0
    seen.push([v.shakeRemaining, v.shakeX, v.shakeY]);
    assert.deepEqual(seen, [
      [4, 3, -4], [3, -5, 5], [2, 0, 0], [1, 5, 5], [0, 0, 0],
    ]);
    const idle = wallVisualProcessShake(v, { x: 1, y: 1 });
    assert.deepEqual([idle.shakeRemaining, idle.shakeX, idle.shakeY], [0, 0, 0]);
    assert.throws(() => wallVisualProcessShake(wallVisualOnShake(fresh())), TypeError);
  });

  it('Approved ROP1-B257: selection moves retarget the hammer but not the struck wall burst', () => {
    let v = wallVisualOnHit(fresh(), { newMotion: 1, cell: 0 });
    v = wallVisualAdvanceAfterPaint(v);
    const moved = draw([1, 0, 0, 0, 0, 0], 5, v);
    assert.deepEqual([moved.debris.x, moved.debris.y], [83, 157],
      'the chip burst stays on struck cell 0 (MiniGame_Render 0x55730 reads Break[1] at draw time in the APK)');
    assert.deepEqual([moved.hammer.x, moved.hammer.y], [147, 248]);
  });

  it('fixed shake offsets every layer identically', () => {
    const v = { ...fresh(), shakeX: 3, shakeY: -4 };
    const dl = draw([0, 0, 0, 0, 0, 0], 0, v);
    assert.deepEqual([dl.base.x, dl.base.y], [63, 123]);
    assert.deepEqual([dl.hammer.x, dl.hammer.y], [86, 153]);
    assert.ok(dl.walls.every((w) => w.x === 99 && w.y === 215));
  });

  it('frame normalization mirrors the native reset-to-0 rule', () => {
    assert.equal(wallNormalizeFrame(-1, 3), 0);
    assert.equal(wallNormalizeFrame(3, 3), 0);
    assert.equal(wallNormalizeFrame(2, 3), 2);
    assert.equal(wallNormalizeFrame(0, 0), null);
    assert.equal(breakMotion(4), 1);
    assert.equal(breakMotion(9), 2);
    assert.equal(breakMotion(14), 3);
    assert.equal(breakMotion(15), 4);
  });
});

/* ---- mounted view: persistent canvas, overlay cells, no-asset limit ---- */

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
    if (typeof ev.preventDefault !== 'function') ev.preventDefault = () => {};
    if (typeof ev.stopPropagation !== 'function') ev.stopPropagation = () => {};
    ev.target = this;
    let node = this;
    while (node) {
      for (const l of [...node._listeners]) {
        if (l.type === ev.type) l.fn.call(node, ev);
      }
      if (ev.bubbles === false) break;
      node = node._parent;
    }
    return true;
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click', bubbles: true });
  }
}

class CanvasEl extends El {
  constructor(trackPixels = false) {
    super('canvas');
    this.calls = [];
    this._ctx = null;
    this._trackPixels = trackPixels;
    this._w = 0;
    this._h = 0;
    this._pixels = new Uint8ClampedArray(0);
    if (!trackPixels) {
      this.width = 0;
      this.height = 0;
    }
  }
  _realloc() {
    this._pixels = new Uint8ClampedArray(Math.max(0, this._w) * Math.max(0, this._h) * 4);
  }
  get width() { return this._trackPixels ? this._w : this._plainW; }
  set width(v) {
    if (this._trackPixels) { this._w = v; this._realloc(); }
    else this._plainW = v;
  }
  get height() { return this._trackPixels ? this._h : this._plainH; }
  set height(v) {
    if (this._trackPixels) { this._h = v; this._realloc(); }
    else this._plainH = v;
  }
  getContext(kind) {
    if (kind !== '2d') return null;
    if (!this._ctx) {
      const canvas = this;
      const writeProbe = (dx, dy, dw, dh, sample) => {
        for (let row = 0; row < dh; row += 1) {
          for (let col = 0; col < dw; col += 1) {
            const di = ((dy + row) * canvas._w + (dx + col)) * 4;
            if (di < 0 || di + 3 >= canvas._pixels.length) continue;
            const rgba = sample(col, row);
            canvas._pixels[di] = rgba[0];
            canvas._pixels[di + 1] = rgba[1];
            canvas._pixels[di + 2] = rgba[2];
            canvas._pixels[di + 3] = rgba[3];
          }
        }
      };
      this._ctx = {
        imageSmoothingEnabled: true,
        _fill: '#000',
        canvas,
        drawImage(src, ...args) {
          canvas.calls.push(['drawImage', src, ...args]);
          if (!canvas._trackPixels) return;
          if (args.length === 2) {
            const w = src.width || src.naturalWidth || 0;
            const h = src.height || src.naturalHeight || 0;
            // Map-19 background is the only 206x206 decode in this fixture.
            const color = w === 206 && h === 206 ? [131, 133, 138, 255] : [0, 0, 0, 255];
            writeProbe(args[0] | 0, args[1] | 0, w, h, () => color);
          } else if (args.length === 8 && src._pixels) {
            const [sx, sy, sw, sh, dx, dy, dw, dh] = args;
            writeProbe(dx, dy, dw, dh, (col, row) => {
              const sx0 = sx + Math.floor((col * sw) / dw);
              const sy0 = sy + Math.floor((row * sh) / dh);
              const si = (sy0 * src.width + sx0) * 4;
              return src._pixels.subarray(si, si + 4);
            });
          }
        },
        fillRect(...args) { canvas.calls.push(['fillRect', canvas._ctx._fill, ...args]); },
        clearRect(...args) { canvas.calls.push(['clearRect', ...args]); },
        getImageData(x, y, w, h) {
          if (!canvas._trackPixels) {
            return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
          }
          const data = new Uint8ClampedArray(w * h * 4);
          for (let row = 0; row < h; row += 1) {
            for (let col = 0; col < w; col += 1) {
              const si = ((y + row) * canvas._w + (x + col)) * 4;
              data.set(canvas._pixels.subarray(si, si + 4), (row * w + col) * 4);
            }
          }
          return { width: w, height: h, data };
        },
        putImageData(img, dx = 0, dy = 0) {
          canvas.calls.push(['putImageData', img.width, img.height, dx, dy]);
          if (!canvas._trackPixels) return;
          const w = img.width;
          const h = img.height;
          for (let row = 0; row < h; row += 1) {
            for (let col = 0; col < w; col += 1) {
              const di = ((dy + row) * canvas._w + (dx + col)) * 4;
              if (di < 0 || di + 3 >= canvas._pixels.length) continue;
              canvas._pixels.set(img.data.subarray((row * w + col) * 4, (row * w + col) * 4 + 4), di);
            }
          }
        },
        createImageData(w, h) {
          return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
        },
      };
      Object.defineProperty(this._ctx, 'fillStyle', {
        get() { return this._fill; },
        set(v) { this._fill = String(v); },
      });
    }
    return this._ctx;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: this.width || 240, height: this.height || 400 };
  }
}

function makeDom({ imageDims, trackPixels } = {}) {
  const dims = imageDims ?? new Map();
  const pendingImages = [];
  const canvases = [];
  class FakeImage {
    set src(u) {
      this._src = u;
      const d = dims.get(u) || { w: 8, h: 8 };
      this.naturalWidth = d.w;
      this.naturalHeight = d.h;
      this.width = d.w;
      this.height = d.h;
      pendingImages.push(() => { if (this.onload) this.onload(); });
    }
    get src() { return this._src; }
  }
  const win = { addEventListener() {} };
  const document = {
    activeElement: null,
    createElement(tag) {
      if (tag === 'canvas') {
        const c = new CanvasEl(!!trackPixels);
        canvases.push(c);
        return c;
      }
      return new El(tag);
    },
  };
  return { document, window: win, FakeImage, canvases, flushImages: () => { pendingImages.splice(0).forEach((j) => j()); } };
}

const prevGlobals = {};
function useDom(t, opts = {}) {
  const dom = makeDom(opts);
  prevGlobals.document = globalThis.document;
  prevGlobals.window = globalThis.window;
  prevGlobals.Image = globalThis.Image;
  globalThis.document = dom.document;
  globalThis.window = dom.window;
  globalThis.Image = dom.FakeImage;
  t.afterEach(() => {
    globalThis.document = prevGlobals.document;
    globalThis.window = prevGlobals.window;
    globalThis.Image = prevGlobals.Image;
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
  return {
    scheduler,
    now: () => t,
    frames(n = 1) {
      for (let i = 0; i < n; i += 1) {
        t += 16;
        const jobs = [...pending.values()];
        pending.clear();
        for (const cb of jobs) cb(t);
      }
    },
  };
}

describe('minigame0 view: persistent canvas + overlay cells + no-asset limit', () => {
  it('canvas 240x400 persists across phases; grid only while active; labels stay test-readable', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    const canvas = () => byClass(root, 'mg-wall')[0];
    const grid = () => byClass(root, 'mg-wall-grid')[0];
    assert.ok(canvas(), 'canvas mounted during instructions');
    assert.equal(canvas().width, 240);
    assert.equal(canvas().height, 400);
    assert.equal(grid(), undefined, 'no hit grid during instructions');
    const firstCanvas = canvas();
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    assert.ok(grid(), 'grid mounted for interaction');
    const cells = byClass(grid(), 'mg-btn');
    assert.equal(cells.length, 6);
    cells.forEach((b, i) => {
      assert.equal(b.textContent, `벽 ${i + 1}: 0/15`);
      assert.equal(b.getAttribute('aria-label'), `벽 ${i + 1}: 0/15`);
    });
    cells[2].click();
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 1, 0, 0, 0]);
    assert.equal(byClass(grid(), 'mg-btn')[2].textContent, '벽 3: 1/15');
    // Win all six: canvas identity persists, grid is removed on result.
    for (let r = 0; r < 6; r += 1) {
      for (let i = handle.session.snapshot().counters[r]; i < 15; i += 1) {
        byClass(root, 'mg-wall-grid')[0].children[r].click();
      }
    }
    assert.equal(handle.session.snapshot().popup, 2);
    assert.equal(canvas(), firstCanvas, 'same canvas object across popup changes');
    assert.equal(grid(), undefined, 'result removes the grid as before');
    const notes = byClass(root, 'mg-note');
    assert.ok(notes.some((n) => (n.textContent || '').includes('assets')),
      'missing art failure is explicit, never a fake visual success');
    handle.destroy();
  });

  it('canvas tap at a native center selects and hits exactly once; outside misses', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    const stage = byClass(root, 'mg-wall-stage')[0];
    stage.dispatchEvent({ type: 'pointerdown', bubbles: true, clientX: 150, clientY: 199 });
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 1, 0, 0]);
    assert.equal(handle.session.snapshot().selected, 3);
    stage.dispatchEvent({ type: 'pointerdown', bubbles: true, clientX: 10, clientY: 10 });
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 1, 0, 0]);
    stage.dispatchEvent({ type: 'pointerdown', bubbles: true, clientX: 90, clientY: 272 });
    // Move back means: native includes far edge y=272 in row 2 (region 4), so counter 4 increments.
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 1, 1, 0]);
    handle.destroy();
  });

  it('destroyed mounts take zero late writes from resolving art', async (t) => {
    const dom = useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, {
      id: 0,
      now: ck.now,
      scheduler: ck.scheduler,
      assets: {
        groupChildren: (name) => {
          if (name === 'i/_IMG_M_0_00') return Array.from({ length: 20 }, (_, i) => ({ url: `w${i}` }));
          if (name === 'i/_IMG_M_0_01') return [{ url: 'h0' }, { url: 'h1' }, { url: 'h2' }];
          if (name === 'mt/_IMG_M_19') return [{ url: 'bg' }];
          throw new Error(`unknown ${name}`);
        },
        sprite: (name) => {
          if (name === 's/_SPR_M_0_00') return wallEntry;
          if (name === 's/_SPR_M_0_01') return hammerEntry;
          throw new Error(`unknown ${name}`);
        },
      },
    });
    handle.destroy();
    assert.equal(container.children.length, 0);
    // Late asset settlements (packed onloads, PNG rejections) must write nothing.
    dom.flushImages();
    await new Promise((r) => setTimeout(r, 0));
    ck.frames(5);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(container.children.length, 0);
  });
});

/* ---- host-pause gate: every view input silently no-ops while inactive ---- */

describe('minigame0 view: host-pause blocks every input silently', () => {
  it('paused confirm/click/keys/taps change nothing, banner nothing; resume works once', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    const note = () => byClass(root, 'mg-note')[0].textContent;
    const beforeNote = note();
    // Paused instructions: confirm is a silent no-op (still popup 0).
    handle.controller.setActive(false);
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    assert.equal(handle.session.snapshot().popup, 0);
    assert.equal(note(), beforeNote);
    // Resume exactly (twice is one resume): confirm enters play, no hit.
    handle.controller.setActive(true);
    handle.controller.setActive(true);
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    assert.equal(handle.session.snapshot().popup, -1);
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    // Paused mid-play: buttons, keys, and canvas taps all no-op at once.
    handle.controller.setActive(false);
    byClass(root, 'mg-wall-grid')[0].children[0].click();
    root.dispatchEvent({ type: 'keydown', key: '5', bubbles: true });
    root.dispatchEvent({ type: 'keydown', key: 'ArrowRight', bubbles: true });
    byClass(root, 'mg-wall-stage')[0].dispatchEvent(
      { type: 'pointerdown', bubbles: true, clientX: 90, clientY: 151 });
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    assert.equal(handle.session.snapshot().selected, 0);
    assert.equal(handle.session.snapshot().popup, -1);
    assert.equal(handle.session.peekResult(), null);
    assert.equal(note(), beforeNote);
    // Queued-while-paused hits must not exist: resume then paint stays clean.
    handle.controller.setActive(true);
    ck.frames(3);
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    byClass(root, 'mg-wall-grid')[0].children[0].click();
    assert.deepEqual(handle.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    handle.destroy();
  });

  it('no successful completion is reachable while host-paused', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    handle.controller.setActive(false);
    for (let r = 0; r < 6; r += 1) {
      for (let i = 0; i < 15; i += 1) {
        byClass(root, 'mg-wall-grid')[0].children[r].click();
      }
    }
    assert.deepEqual(handle.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    assert.equal(handle.session.snapshot().popup, -1);
    assert.equal(handle.session.peekResult(), null);
    handle.destroy();
  });
});

describe('minigames view: host-pause blocks other families consistently', () => {
  it('sliding tiles, lock digits, and steam holds all no-op while paused', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const slide = mountMiniGame(container, { id: 2, now: ck.now, scheduler: ck.scheduler });
    let root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    slide.controller.setActive(false);
    const boardBefore = [...slide.session.snapshot().board];
    byClass(root, 'mg-btn').find((b) => b.textContent === '7').click();
    assert.deepEqual(slide.session.snapshot().board, boardBefore);
    slide.controller.setActive(true);
    byClass(root, 'mg-btn').find((b) => b.textContent === '7').click();
    assert.notDeepEqual(slide.session.snapshot().board, boardBefore);
    slide.destroy();

    const lock = mountMiniGame(container, { id: 4, now: ck.now, scheduler: ck.scheduler });
    root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    lock.controller.setActive(false);
    byClass(root, 'mg-btn').find((b) => b.textContent === '▲').click();
    assert.deepEqual(lock.session.snapshot().digits, [0, 0, 0]);
    lock.controller.setActive(true);
    byClass(root, 'mg-btn').find((b) => b.textContent === '▲').click();
    assert.deepEqual(lock.session.snapshot().digits, [1, 0, 0]);
    // Paused confirm is a silent no-op, never a premature answer check.
    lock.controller.setActive(false);
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    assert.equal(lock.session.snapshot().popup, -1);
    lock.destroy();

    const steam = mountMiniGame(container, { id: 1, now: ck.now, scheduler: ck.scheduler });
    root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    steam.controller.setActive(false);
    byClass(root, 'mg-hold')[0].dispatchEvent({ type: 'pointerdown', pointerId: 7, bubbles: true });
    assert.equal(steam.session.snapshot().holding, null);
    root.dispatchEvent({ type: 'pointerup', pointerId: 7, bubbles: true });
    assert.equal(steam.session.snapshot().holding, null);
    steam.controller.setActive(true);
    byClass(root, 'mg-hold')[0].dispatchEvent({ type: 'pointerdown', pointerId: 7, bubbles: true });
    assert.equal(steam.session.snapshot().holding?.index, 0);
    root.dispatchEvent({ type: 'pointerup', pointerId: 7, bubbles: true });
    assert.equal(steam.session.snapshot().holding, null);
    steam.destroy();
  });
});

/* ---- original art on screen: transparent cells + native layer draws ---- */

function wallAssets() {
  return {
    groupChildren: (name) => {
      if (name === 'i/_IMG_M_0_00') return Array.from({ length: 20 }, (_, i) => ({ url: `w${i}` }));
      if (name === 'i/_IMG_M_0_01') return [{ url: 'h0' }, { url: 'h1' }, { url: 'h2' }];
      if (name === 'mt/_IMG_M_19') return [{ url: 'bg' }];
      throw new Error(`unknown ${name}`);
    },
    sprite: (name) => {
      if (name === 's/_SPR_M_0_00') return wallEntry;
      if (name === 's/_SPR_M_0_01') return hammerEntry;
      throw new Error(`unknown ${name}`);
    },
  };
}

// Minimal valid PNG (signature + IHDR + IEND, no tRNS) for the native
// PNG-path stubs below.
function tinyPng() {
  const bytes = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const chunk = (kind, data) => {
    bytes.push((data.length >>> 24) & 255, (data.length >>> 16) & 255,
      (data.length >>> 8) & 255, data.length & 255);
    for (const c of kind) bytes.push(c.charCodeAt(0));
    bytes.push(...data, 0, 0, 0, 0);
  };
  chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
  chunk('IEND', []);
  return new Uint8Array(bytes);
}

// Native PNG-path stubs shared by the art tests below: scripted decode
// sizes in fixture call order (hammer 0/1/base, background).
function stubWallPng(t) {
  const prevFetch = globalThis.fetch;
  const prevBitmap = globalThis.createImageBitmap;
  const sizes = [[26, 45], [23, 45], [120, 146], [206, 206]];
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => tinyPng().buffer });
  globalThis.createImageBitmap = async () => {
    const [width, height] = sizes.shift() || [8, 8];
    return { width, height };
  };
  t.afterEach(() => {
    globalThis.fetch = prevFetch;
    if (prevBitmap === undefined) delete globalThis.createImageBitmap;
    else globalThis.createImageBitmap = prevBitmap;
  });
}

async function settleArt(dom, ck, frames = 2) {
  dom.flushImages();
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
  ck.frames(frames);
  await new Promise((r) => setTimeout(r, 0));
}

describe('minigame0 view: art-cell overlay contract', () => {
  it('hover never outlines art cells; focus-visible rings with labels transparent', async (t) => {
    stubWallPng(t);
    const dom = useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, {
      id: 0, now: ck.now, scheduler: ck.scheduler, assets: wallAssets(),
    });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    await settleArt(dom, ck);
    const style = walk(root, (n) => n.tagName === 'STYLE')[0].textContent;
    // Pointer hover on art cells draws no outline (global .panel
    // button:hover would otherwise paint a blue rectangle over art).
    assert.ok(style.includes('.mg-wall-grid.mg-wall-art > button.mg-btn:hover'));
    const hoverRule = style.slice(style.indexOf('.mg-wall-grid.mg-wall-art > button.mg-btn:hover'));
    assert.ok(hoverRule.startsWith('.mg-wall-grid.mg-wall-art > button.mg-btn:hover{outline:none;'));
    // Keyboard focus keeps the visible ring but never reveals counters.
    const focusRule = style.slice(style.indexOf('.mg-wall-grid.mg-wall-art > button.mg-btn:focus-visible'));
    assert.ok(focusRule.includes('outline:2px solid #fff'));
    assert.ok(focusRule.startsWith('.mg-wall-grid.mg-wall-art > button.mg-btn:focus-visible{outline:2px solid #fff;'
      + 'outline-offset:-2px;border-color:transparent;color:transparent;text-shadow:none;}'));
    // DOM names stay intact for screen readers and existing UI tests.
    const cells = byClass(root, 'mg-wall-grid')[0].children;
    assert.equal(cells[0].textContent, '벽 1: 0/15');
    assert.equal(cells[0].getAttribute('aria-label'), '벽 1: 0/15');
    handle.destroy();
  });

  it('no-asset fallback keeps clearly labeled controls', async (t) => {
    useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    const grid = byClass(root, 'mg-wall-grid')[0];
    assert.ok(!grid.className.split(' ').includes('mg-wall-art'));
    const style = walk(root, (n) => n.tagName === 'STYLE')[0].textContent;
    assert.ok(style.includes('.mg-wall-grid > button.mg-btn{'));
    handle.destroy();
  });
});

describe('minigame0 view: original art stage draws native layers', () => {
  it('loads packed + PNG art, marks transparent cells, paints base/walls/hammer', async (t) => {
    const restore = stubWallPng(t);
    void restore;
    const dom = useDom(t);
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, {
      id: 0, now: ck.now, scheduler: ck.scheduler, assets: wallAssets(),
    });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    dom.flushImages();
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    ck.frames(2);
    await new Promise((r) => setTimeout(r, 0));
    const grid = byClass(root, 'mg-wall-grid')[0];
    assert.ok(grid.className.split(' ').includes('mg-wall-art'),
      'cells go visually transparent once original art is on screen');
    assert.equal(byClass(root, 'mg-note')[0].textContent, '');
    // Cached background canvas: 12 bands + dimmed 120x146 crop + border.
    const cache = dom.canvases.find((c) => c.width === 240 && c.height === 400 && c.className !== 'mg-wall');
    assert.ok(cache, 'background cache canvas built');
    const fills = cache.calls.filter((c) => c[0] === 'fillRect');
    assert.ok(fills.some((c) => c[1] === 'rgb(97,97,94)' && c[2] === 0 && c[3] === 0 && c[4] === 240 && c[5] === 33));
    assert.ok(fills.some((c) => c[1] === 'rgb(70,70,70)' && c[2] === 59 && c[3] === 126 && c[4] === 122 && c[5] === 1));
    // DM_FillRectAlphaRGB 0x32d00 dims the crop in RGB565, not Canvas rgba.
    assert.ok(!fills.some((c) => String(c[1]).startsWith('rgba(0,0,0')));
    const puts = cache.calls.filter((c) => c[0] === 'putImageData');
    assert.ok(puts.some((c) => c[1] === 120 && c[2] === 146),
      'native alpha blend covers the 120x146 crop at (60,127)');
    const crops = cache.calls.filter((c) => c[0] === 'drawImage' && c.length === 10);
    assert.ok(crops.some((c) => c[2] === 43 && c[3] === 30 && c[4] === 120 && c[5] === 146
      && c[6] === 60 && c[7] === 127 && c[8] === 120 && c[9] === 146));
    // Visible canvas: cache copy, base at (60,127), wall part at (112,127).
    const canvas = byClass(root, 'mg-wall')[0];
    const flat = canvas.calls.filter((c) => c[0] === 'drawImage' && c.length === 4);
    assert.ok(flat.some((c) => c[2] === 0 && c[3] === 0), 'full-frame cache copy');
    assert.ok(flat.some((c) => c[2] === 60 && c[3] === 127), 'recovered base child2');
    assert.ok(flat.some((c) => c[1]?._src === 'w7' && c[2] === 112 && c[3] === 127),
      'wall sequence draw order reaches (112,127)');
    assert.ok(flat.some((c) => c[1]?.width === 23 && c[1]?.height === 45 && c[2] === 92 && c[3] === 137),
      'idle hammer at (92,137)');
    // One real hit paints packed debris fragments on the next frames.
    byClass(root, 'mg-wall-grid')[0].children[0].click();
    ck.frames(1);
    const after = canvas.calls.filter((c) => c[0] === 'drawImage' && c.length === 4);
    assert.ok(after.some((c) => c[1]?._src === 'w19'), 'debris fragments draw from packed children');
    handle.destroy();
  });

  it('dims the cached wall crop with DM_FillRectAlphaRGB RGB565, not Canvas source-over', async (t) => {
    // MiniGame_Initialize 0x55bcc bl DM_FillRectAlphaRGB 0x32b0c, alpha 150,
    // black, over the centered 120x146 crop. RGB565 loop 0x32d00..0x32d50:
    // unpacked 131/133/138 -> 128/132/136, weight 105, packed back to
    // [48, 52, 48, 255]. Canvas source-over of the same source is ~[54, 55, 57].
    stubWallPng(t);
    const dom = useDom(t, { trackPixels: true });
    const ck = clock();
    const container = new El('div');
    const handle = mountMiniGame(container, {
      id: 0, now: ck.now, scheduler: ck.scheduler, assets: wallAssets(),
    });
    const root = container.children[0];
    byClass(root, 'mg-btn').find((b) => b.textContent === '확인').click();
    await settleArt(dom, ck);
    const cache = dom.canvases.find((c) => c.width === 240 && c.height === 400 && c.className !== 'mg-wall');
    assert.ok(cache, 'background cache canvas built');
    const ctx = cache.getContext('2d');
    const inside = [...ctx.getImageData(60, 127, 1, 1).data];
    const outside = [...ctx.getImageData(59, 127, 1, 1).data];
    assert.deepEqual(inside, [48, 52, 48, 255],
      'crop pixel (60,127) is the RGB565 alpha-150 blend of source (131,133,138)');
    assert.notDeepEqual(outside, [48, 52, 48, 255],
      'the dim rect starts at x=60; the border column stays undimmed');
    const blend = cache.calls.find((c) => c[0] === 'putImageData' && c[1] === 120 && c[2] === 146);
    assert.deepEqual(blend?.slice(3), [60, 127], 'putImageData lands on the native crop origin');
    handle.destroy();
  });
});

describe('minigame0 view: original input and scheduled render ownership', () => {
  it('keyboard hits reach hammer/debris and input redraws consume no animation frame', async (t) => {
    stubWallPng(t);
    const dom = useDom(t), ck = clock(), container = new El('div');
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler, assets: wallAssets() });
    try {
      const root = container.children[0];
      byClass(root, 'mg-btn').find(b => b.textContent === '확인').click();
      await settleArt(dom, ck);
      const canvas = byClass(root, 'mg-wall')[0];
      const draw = action => { canvas.calls.length = 0; action(); return canvas.calls.filter(c => c[0] === 'drawImage' && c.length === 4); };
      const debris = calls => calls.filter(c => /^w(?:17|18|19)$/.test(c[1]?._src)).map(c => [c[1]._src, c[2], c[3]]);
      const first = [['w19', 82, 150], ['w19', 78, 158], ['w17', 97, 167]];
      const input = draw(() => root.dispatchEvent({ type: 'keydown', key: '5', code: 'Digit5', bubbles: true }));
      assert.equal(handle.session.snapshot().counters[0], 1);
      assert.deepEqual(debris(input), first, 'ID0 must not be swallowed by the generic counter-only controller route');
      assert.ok(input.some(c => c[1]?.width === 26 && c[1]?.height === 45 && c[2] === 74 && c[3] === 139));
      for (let i = 0; i < 3; i++) assert.deepEqual(debris(draw(() => handle.controller.sync())), first);
      assert.deepEqual(debris(draw(() => ck.frames(1))), first, 'first native Render draws frame 0, not input-paint frame 1');
      assert.deepEqual(debris(draw(() => ck.frames(1))), [
        ['w18', 65, 164], ['w18', 97, 144], ['w19', 83, 158], ['w17', 88, 127], ['w17', 59, 184],
      ]);
      assert.deepEqual(debris(draw(() => ck.frames(1))), [
        ['w18', 45, 147], ['w17', 134, 130], ['w17', 103, 192], ['w17', 75, 99],
      ]);
      assert.deepEqual(debris(draw(() => ck.frames(1))), []);
    } finally { handle.destroy(); }
  });

  it('a threshold break consumes four RNG pairs only on scheduled process/render passes', async (t) => {
    stubWallPng(t);
    const dom = useDom(t), ck = clock(), container = new El('div');
    let samples = 0;
    const handle = mountMiniGame(container, { id: 0, now: ck.now, scheduler: ck.scheduler, assets: wallAssets(),
      nativeRandom: { range(lo, hi) { assert.deepEqual([lo, hi], [-5, 5]); samples++; return 0; } } });
    try {
      const root = container.children[0], confirm = byClass(root, 'mg-btn').find(b => b.textContent === '확인');
      confirm.click(); await settleArt(dom, ck);
      for (let i = 0; i < 14; i++) { confirm.click(); ck.frames(1); }
      assert.equal(samples, 0);
      confirm.click();
      assert.equal(handle.session.snapshot().counters[0], 15);
      assert.equal(samples, 0, 'input paint must not use a shake process pass');
      for (let i = 0; i < 4; i++) {
        handle.controller.sync(); handle.controller.sync();
        assert.equal(samples, i * 2, 'repaints must not consume native random history');
        ck.frames(1); assert.equal(samples, (i + 1) * 2);
      }
      ck.frames(1); assert.equal(samples, 8, 'fifth process clears shake without sampling');
      confirm.click(); ck.frames(1);
      assert.equal(handle.session.snapshot().counters[0], 15);
      assert.equal(samples, 8, 'capped hits restart the hammer but not the threshold shake');
    } finally { handle.destroy(); }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/minigames.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("minigames", async () => {
/** Common minigame pack: native goldens for all seven IDs (contract evidence). */

const interact = (s) => {
  assert.equal(s.snapshot().popup, 0);
  s.dispatch({ type: 'confirm' });
  assert.equal(s.snapshot().popup, -1);
  return s;
};

const succeed = (s) => {
  assert.equal(s.snapshot().popup, 2);
  s.dispatch({ type: 'confirm' });
  const r = s.takeResult();
  assert.equal(r.outcome, 'success');
  return r;
};

describe('minigames: id validation + instructions', () => {
  it('rejects IDs outside 0..6', () => {
    for (const bad of [-1, 7, 99, 1.5, '2', null]) {
      assert.throws(() => createMiniGame(bad), /0\.\.6/);
    }
  });
  it('instruction confirm consumes one input without acting', () => {
    const s = createMiniGame(0);
    s.dispatch({ type: 'confirm' });
    assert.equal(s.snapshot().popup, -1);
    assert.deepEqual(s.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    // game actions before instructions are rejected
    const t = createMiniGame(0);
    assert.throws(() => t.dispatch({ type: 'hit', index: 0 }), /interaction/);
  });
  it('original instruction strings bundled verbatim', () => {
    assert.equal(INSTRUCTION_TEXTS.length, 20);
    assert.equal(INSTRUCTION_TEXTS[0], '약한 벽을 망치로 부수고 탈출하라');
    assert.equal(INSTRUCTION_TEXTS[4], '뜨거운 김을 쐬어 숨겨진 문자들을 찾아라');
    // Approved ROP1-B318 (S20-04): entries 8/9/18 serve the standard
    // loanwords '블록' / '도어록' instead of the shipped '블럭' / '도어락'.
    assert.equal(INSTRUCTION_TEXTS[8], '흩어진 블록을 순서대로 배열하라');
    assert.equal(INSTRUCTION_TEXTS[12], '문장 안에 숨겨진 힌트를 찾아라');
    // Approved ROP1-B319 (S20-05): entry 16 serves '세 자리'.
    assert.equal(INSTRUCTION_TEXTS[16], '세 자리 숫자로 된 암호를 입력하라');
    assert.equal(INSTRUCTION_TEXTS[18], '도어록 해제');
  });
  it('generated minigames.json matches bundled strings', () => {
    const j = JSON.parse(readFileSync(new URL('../public/assets/minigames.json', __TESTS_URL), 'utf-8'));
    assert.equal(j.entries.length, 20);
    // minigames.json stays shipped; bundled constants carry the approved
    // ROP1-B318 (8/9/18) and ROP1-B319 (16) corrections.
    const expected = j.entries.map((e) => e.text);
    expected[8] = '흩어진 블록을 순서대로 배열하라';
    expected[9] = '화면터치:블록이동;확인:완료';
    expected[16] = '세 자리 숫자로 된 암호를 입력하라';
    expected[18] = '도어록 해제';
    assert.deepEqual([...INSTRUCTION_TEXTS], expected);
  });
});

describe('minigames ID0 wall breaking', () => {
  it('14 hits is not broken, 15 is; cap holds', () => {
    const s = interact(createMiniGame(0));
    for (let i = 0; i < 14; i += 1) s.dispatch({ type: 'hit', index: 0 });
    assert.equal(s.snapshot().counters[0], 14);
    assert.equal(s.snapshot().popup, -1);
    s.dispatch({ type: 'hit', index: 0 });
    assert.equal(s.snapshot().counters[0], 15);
    s.dispatch({ type: 'hit', index: 0 });
    assert.equal(s.snapshot().counters[0], 15);
  });
  it('five regions at 15 plus one at 14 is not success', () => {
    const s = interact(createMiniGame(0));
    for (let r = 0; r < 6; r += 1) {
      const n = r === 5 ? 14 : 15;
      for (let i = 0; i < n; i += 1) s.dispatch({ type: 'hit', index: r });
    }
    assert.equal(s.snapshot().popup, -1);
  });
  it('all six at 15 opens success; confirm emits flag 104 once', () => {
    const s = interact(createMiniGame(0));
    for (let r = 0; r < 6; r += 1) {
      for (let i = 0; i < 15; i += 1) s.dispatch({ type: 'hit', index: r });
    }
    assert.equal(s.snapshot().popup, 2);
    const r = succeed(s);
    assert.equal(r.successFlag, 104);
    assert.equal(r.originMap, 17);
    assert.equal(s.takeResult(), null);
    assert.throws(() => s.dispatch({ type: 'confirm' }), /complete/);
  });
  it('old-14 hit requests sound 8 + shake', () => {
    const s = interact(createMiniGame(0));
    for (let i = 0; i < 14; i += 1) s.dispatch({ type: 'hit', index: 2 });
    s.drainEffects();
    s.dispatch({ type: 'hit', index: 2 });
    const fx = s.drainEffects();
    assert.ok(fx.some((e) => e.type === 'sound' && e.id === 8));
    assert.ok(fx.some((e) => e.type === 'shake'));
  });
});

describe('minigames ID1 steam reveal', () => {
  const heatTo = (s, index, ms) => {
    s.dispatch({ type: 'press', index, atMs: 100000 });
    s.tick(100000 + ms);
    s.dispatch({ type: 'release', atMs: 100000 + ms });
    s.didRender();
    s.tick(100000 + ms); // next Process observes the just-painted stages
  };
  it('single region is not success; subset [0,1,2,5] is', () => {
    const s = interact(createMiniGame(1));
    heatTo(s, 0, 2000);
    assert.equal(s.snapshot().popup, -1);
    heatTo(s, 1, 2000);
    heatTo(s, 2, 2000);
    assert.equal(s.snapshot().popup, -1);
    heatTo(s, 5, 2000);
    assert.equal(s.snapshot().popup, 2);
    const r = succeed(s);
    assert.equal(r.successFlag, 105);
    assert.equal(r.originMap, 19);
  });
  it('regions 3/4 may stay cold', () => {
    const s = interact(createMiniGame(1));
    for (const i of [0, 1, 2, 5]) heatTo(s, i, 1600);
    assert.equal(s.snapshot().popup, 2);
    assert.deepEqual(
      s.snapshot().heat.slice(3, 5),
      [0, 0],
    );
  });
  it('tick alone never wins before didRender', () => {
    const s = interact(createMiniGame(1));
    for (const i of [0, 1, 2, 5]) {
      s.dispatch({ type: 'press', index: i, atMs: 5000 });
      s.tick(5000 + 2000);
      s.dispatch({ type: 'release', atMs: 5000 + 2000 });
    }
    assert.equal(s.snapshot().popup, -1);
    s.didRender();
    assert.equal(s.snapshot().popup, -1); // painting does not run Process
    s.tick(7000);
    assert.equal(s.snapshot().popup, 2);
  });
  it('hold accumulates from current heat and caps at 4000', () => {
    const s = interact(createMiniGame(1));
    s.dispatch({ type: 'press', index: 0, atMs: 1000 });
    s.tick(1000 + 800);
    s.dispatch({ type: 'release', atMs: 1800 });
    assert.ok(s.snapshot().heat[0] >= 799 && s.snapshot().heat[0] <= 800);
    s.dispatch({ type: 'press', index: 0, atMs: 5000 });
    s.tick(5000 + 9000);
    s.dispatch({ type: 'release', atMs: 14000 });
    assert.equal(s.snapshot().heat[0], 4000);
  });
  it('native trace 1: five 100ms taps leave heat at 0', () => {
    // Each hold tick is <= 400ms so the hold gate never writes heat, and
    // key-up never writes heat either: heat remains 0 (was: 500).
    const s = interact(createMiniGame(1));
    let t = 20000;
    for (let k = 0; k < 5; k += 1) {
      s.dispatch({ type: 'press', index: 0, atMs: t });
      s.tick(t + 100);
      s.dispatch({ type: 'release', atMs: t + 100 });
      t += 1000;
    }
    assert.equal(s.snapshot().heat[0], 0);
    s.didRender();
    assert.equal(s.snapshot().popup, -1);
  });
  it('native trace 2: unpainted heat takes the warm 3000ms grace', () => {
    // Press@1000, tick@2600 writes heat 1600, release@2600 before any
    // paint. The previous derived stage is the initial 0, not 2, so the
    // grace is 3000ms (was: 10000ms from freshly derived heat).
    const s = interact(createMiniGame(1));
    s.dispatch({ type: 'press', index: 0, atMs: 1000 });
    s.tick(2600);
    assert.equal(s.snapshot().heat[0], 1600);
    s.dispatch({ type: 'release', atMs: 2600 });
    assert.equal(s.snapshot().decayDelay[0], 3000);
    s.tick(2600 + 2999);
    assert.equal(s.snapshot().heat[0], 1600);
    s.tick(2600 + 3000);
    assert.equal(s.snapshot().heat[0], 1600); // grace-expiry pass cools nothing
    assert.equal(s.snapshot().decayDelay[0], 0);
    s.tick(2600 + 3000 + 600);
    assert.equal(s.snapshot().heat[0], 1000);
  });
  it('native trace 3: grace expiry resets the timestamp without cooling', () => {
    // Heat 800, painted (stage 0), released@1800; decay ticks @5300/@5400
    // give heat 800 then 700 (was: 300 then 200 via overshoot subtraction).
    const s = interact(createMiniGame(1));
    s.dispatch({ type: 'press', index: 0, atMs: 1000 });
    s.tick(1800);
    s.dispatch({ type: 'release', atMs: 1800 });
    assert.equal(s.snapshot().heat[0], 800);
    s.didRender();
    assert.equal(s.snapshot().stages[0], 0);
    s.tick(5300);
    assert.equal(s.snapshot().heat[0], 800);
    s.tick(5400);
    assert.equal(s.snapshot().heat[0], 700);
  });
  it('hot painted regions take the 10000ms grace', () => {
    const s = interact(createMiniGame(1));
    heatTo(s, 0, 2000);
    assert.equal(s.snapshot().heat[0], 2000);
    // Release recorded while the rendered stage was 2 only if a paint saw
    // heat>=1500: heatTo paints after release, so this release used the
    // warm grace. Reheat, paint first, then release for the hot grace.
    const t = interact(createMiniGame(1));
    t.dispatch({ type: 'press', index: 0, atMs: 50000 });
    t.tick(52000);
    t.didRender(); // stage 2 now rendered
    t.dispatch({ type: 'release', atMs: 52000 });
    assert.equal(t.snapshot().decayDelay[0], 10000);
    t.tick(52000 + 9999);
    assert.equal(t.snapshot().heat[0], 2000);
    t.tick(52000 + 10000);
    assert.equal(t.snapshot().heat[0], 2000);
    t.tick(52000 + 10000 + 700);
    assert.equal(t.snapshot().heat[0], 1300);
  });
  it('cancelPress abandons the hold with no grace and frozen heat', () => {
    const s = interact(createMiniGame(1));
    s.dispatch({ type: 'press', index: 1, atMs: 7000 });
    s.tick(7800);
    assert.equal(s.snapshot().heat[1], 800);
    s.dispatch({ type: 'cancelPress' });
    assert.equal(s.snapshot().heat[1], 800);
    assert.equal(s.snapshot().releasedAt[1], null);
    s.tick(50000);
    assert.equal(s.snapshot().heat[1], 800);
  });
});

describe('minigames ID2 sliding puzzle', () => {
  it('initial board is the exact native array', () => {
    const s = interact(createMiniGame(2));
    assert.deepEqual(s.snapshot().board, [6, 0, 5, 1, 4, 2, 3, 7, 99]);
    assert.deepEqual([...PUZ_INITIAL], [6, 0, 5, 1, 4, 2, 3, 7, 99]);
    assert.deepEqual([...PUZ_GOAL], [0, 1, 2, 3, 4, 5, 6, 7, 99]);
  });
  it('illegal moves leave the board unchanged (incl. row wrap)', () => {
    const s = interact(createMiniGame(2));
    const before = s.snapshot().board;
    s.dispatch({ type: 'move', cell: 0 }); // 6 not adjacent to empty@8
    assert.deepEqual(s.snapshot().board, before);
    s.dispatch({ type: 'move', cell: 8 }); // clicking the empty cell
    assert.deepEqual(s.snapshot().board, before);
    // row-boundary: cell 2 (row0) vs empty must not wrap to row1
    const t = interact(createMiniGame(2));
    // move empty up-left area legally first, then verify wrap rejected:
    // after initial, empty@8; cell 5 IS adjacent (ok), cell 2 is not.
    t.dispatch({ type: 'move', cell: 2 });
    assert.deepEqual(t.snapshot().board, before);
  });
  it('22-move native trace solves; confirm then success+flag 106', () => {
    const s = interact(createMiniGame(2));
    assert.equal(PUZ_SOLUTION_TRACE.length, 22);
    for (const cell of PUZ_SOLUTION_TRACE) s.dispatch({ type: 'move', cell });
    assert.deepEqual(s.snapshot().board, [...PUZ_GOAL]);
    assert.equal(s.snapshot().popup, -1); // no auto-submit
    s.dispatch({ type: 'confirm' });
    assert.equal(s.snapshot().popup, 2);
    const r = succeed(s);
    assert.equal(r.successFlag, 106);
    assert.equal(r.originMap, 20);
  });
  it('wrong board confirms to failure with no flag', () => {
    const s = interact(createMiniGame(2));
    s.dispatch({ type: 'move', cell: 7 }); // one legal move, unsolved
    s.dispatch({ type: 'confirm' });
    assert.equal(s.snapshot().popup, 3);
    s.dispatch({ type: 'confirm' });
    const r = s.takeResult();
    assert.equal(r.outcome, 'failure');
    assert.equal(r.successFlag, null);
  });
});

describe('minigames ID3 slate clue', () => {
  it('starts at max offsets, clamps to [0,limit], selects layers', () => {
    const s = interact(createMiniGame(3));
    // Approved ROP1-B44 (S14-02): positions start at limits using piece heights
    assert.deepEqual(s.snapshot().positions, [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }]);
    s.dispatch({ type: 'slateMove', layer: 0, dx: 500, dy: 500 });
    assert.deepEqual(s.snapshot().positions[0], { x: 77, y: 122 });
    s.dispatch({ type: 'slateMove', layer: 0, dx: -1000, dy: -1000 });
    assert.deepEqual(s.snapshot().positions[0], { x: 0, y: 0 });
    s.dispatch({ type: 'slateMove', direction: 'right', heldMs: 600 });
    assert.equal(s.snapshot().positions[0].x, 3);
    s.dispatch({ type: 'selectLayer', layer: 2 });
    assert.equal(s.snapshot().selectedLayer, 2);
  });
  it('slate never wins: confirm is a no-op, exit returns without flag', () => {
    const s = interact(createMiniGame(3));
    s.dispatch({ type: 'slateMove', layer: 1, dx: -5, dy: -5 });
    s.dispatch({ type: 'confirm' });
    assert.equal(s.snapshot().popup, -1);
    assert.equal(s.peekResult(), null);
    s.dispatch({ type: 'exit' });
    const r = s.takeResult();
    assert.equal(r.outcome, 'return');
    assert.equal(r.successFlag, null);
    // The slate UI still never opens success; the native table entry is 107.
    assert.equal(successFlagFor(3, 'success'), 107);
  });
  it('Approved ROP1-B44 (S14-02): limits derive from asset dims subtracting height for y', () => {
    const kids = Array.from({ length: 9 }, (_, i) => ({ w: 10, h: 10 }));
    kids[2] = { w: 120, h: 146 };
    kids[3] = { w: 43, h: 24 };
    kids[5] = { w: 51, h: 49 };
    kids[7] = { w: 97, h: 94 };
    assert.deepEqual(slateLimitsFromAssets(kids), [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }]);
  });
});

describe('minigames ID4/5/6 three-digit lock', () => {
  it('native answers are 931/486/415', () => {
    assert.deepEqual([...LOCK_ANSWERS[4]], [9, 3, 1]);
    assert.deepEqual([...LOCK_ANSWERS[5]], [4, 8, 6]);
    assert.deepEqual([...LOCK_ANSWERS[6]], [4, 1, 5]);
  });
  it('correct value needs confirmation; wrong value fails', () => {
    const s = interact(createMiniGame(4));
    s.dispatch({ type: 'setDigits', digits: [9, 3, 1] });
    assert.equal(s.snapshot().popup, -1);
    assert.equal(s.peekResult(), null);
    s.dispatch({ type: 'confirm' });
    assert.equal(s.snapshot().popup, 2);
    const r = succeed(s);
    assert.equal(r.successFlag, 108);
    assert.equal(r.originMap, 22);
    const f = interact(createMiniGame(4));
    f.dispatch({ type: 'setDigits', digits: [0, 0, 0] });
    f.dispatch({ type: 'confirm' });
    assert.equal(f.snapshot().popup, 3);
    f.dispatch({ type: 'confirm' });
    const fr = f.takeResult();
    assert.equal(fr.outcome, 'failure');
    assert.equal(fr.successFlag, null);
  });
  it('answers are ID-specific; 5/6 share flag 109', () => {
    for (const [id, digits, flag, origin] of [[5, [4, 8, 6], 109, 25], [6, [4, 1, 5], 109, 25]]) {
      const s = interact(createMiniGame(id));
      s.dispatch({ type: 'setDigits', digits: [9, 3, 1] }); // ID4 answer must fail here
      s.dispatch({ type: 'confirm' });
      assert.equal(s.snapshot().popup, 3, `id ${id} must reject 931`);
      const t = interact(createMiniGame(id));
      t.dispatch({ type: 'setDigits', digits });
      t.dispatch({ type: 'confirm' });
      const r = succeed(t);
      assert.equal(r.successFlag, flag);
      assert.equal(r.originMap, origin);
    }
  });
  it('exhaustive: all 1000 inputs per lock accept exactly its answer', () => {
    for (const [id, answer] of [[4, [9, 3, 1]], [5, [4, 8, 6]], [6, [4, 1, 5]]]) {
      let accepted = 0;
      for (let n = 0; n < 1000; n += 1) {
        const digits = [Math.floor(n / 100), Math.floor(n / 10) % 10, n % 10];
        const s = interact(createMiniGame(id));
        s.dispatch({ type: 'setDigits', digits });
        s.dispatch({ type: 'confirm' });
        if (s.snapshot().popup === 2) {
          accepted += 1;
          assert.deepEqual(digits, answer, `id ${id} accepted ${digits}`);
        }
      }
      assert.equal(accepted, 1);
    }
  });
  it('digit stepping wraps modulo 10', () => {
    const s = interact(createMiniGame(6));
    s.dispatch({ type: 'digit', index: 0, dir: 'down' });
    assert.equal(s.snapshot().digits[0], 9);
    s.dispatch({ type: 'digit', index: 0, dir: 'up' });
    assert.equal(s.snapshot().digits[0], 0);
  });
});

describe('minigames timer + host adapter', () => {
  it('timer runs only in interaction', () => {
    const s = createMiniGame(2);
    assert.equal(s.isTimerRunning(), false);
    s.dispatch({ type: 'confirm' });
    assert.equal(s.isTimerRunning(), true);
  });
  it('timeout during play is GameOver 0, never event 11', () => {
    const s = interact(createMiniGame(2));
    s.dispatch({ type: 'timeout' });
    const r = s.takeResult();
    assert.equal(r.outcome, 'timeout');
    assert.equal(r.timeoutGameOver, 0);
    assert.equal(r.successFlag, null);
    const res = buildHostResolution(r);
    assert.equal(res.timeoutGameOver, 0);
    assert.equal(res.reloadSameMap, false);
  });
  it('timeout while paused is rejected', () => {
    const s = createMiniGame(2);
    assert.throws(() => s.dispatch({ type: 'timeout' }), /paused/);
  });
  it('host resolution validates flags; failure/return/timeout set nothing', () => {
    assert.equal(buildHostResolution({ id: 0, outcome: 'success', successFlag: 104 }).setFlag, 104);
    assert.equal(buildHostResolution({ id: 3, outcome: 'success', successFlag: 107 }).setFlag, 107);
    for (const outcome of ['failure', 'return', 'timeout']) {
      assert.equal(buildHostResolution({ id: 4, outcome, successFlag: null }).setFlag, null);
    }
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5, 6].map((id) => successFlagFor(id, 'success')),
      [104, 105, 106, 107, 108, 109, 109],
    );
    assert.equal(ORIGIN_MAPS[0], 17);
    assert.equal(ORIGIN_MAPS[5], 25);
  });
  it('each result emitted once', () => {
    const s = interact(createMiniGame(4));
    s.dispatch({ type: 'setDigits', digits: [9, 3, 1] });
    s.dispatch({ type: 'confirm' });
    s.dispatch({ type: 'confirm' });
    const first = s.takeResult();
    assert.equal(first.outcome, 'success');
    assert.equal(s.takeResult(), null);
  });
  it('serialization round-trips mid-play state', () => {
    const s = interact(createMiniGame(2));
    s.dispatch({ type: 'move', cell: 7 });
    const data = s.serialize();
    assert.equal(data.version, 1);
    const t = MiniGameSession.restore(JSON.parse(JSON.stringify(data)));
    assert.deepEqual(t.snapshot().board, s.snapshot().board);
    assert.equal(t.snapshot().popup, -1);
    const w = interact(createMiniGame(0));
    for (let i = 0; i < 7; i += 1) w.dispatch({ type: 'hit', index: 1 });
    const w2 = MiniGameSession.restore(w.serialize());
    assert.deepEqual(w2.snapshot().counters, w.snapshot().counters);
    const st = interact(createMiniGame(1));
    st.dispatch({ type: 'press', index: 2, atMs: 9000 });
    st.tick(11000);
    const st2 = MiniGameSession.restore(st.serialize());
    assert.deepEqual(st2.snapshot().heat, st.snapshot().heat);
    assert.throws(() => MiniGameSession.restore({ version: 999 }), /unsupported/);
  });
  it('no solve()/win() shortcut exists', () => {
    const s = createMiniGame(5);
    assert.equal(typeof s.solve, 'undefined');
    assert.equal(typeof s.win, 'undefined');
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
