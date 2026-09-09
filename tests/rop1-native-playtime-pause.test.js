// Actual app boundary functions, real menu/GO controllers and VM. Controlled
// paint/audio/asset IO only; this is not a native execution or pixel replay.
// Original direct PlaytimePause callers: GameFrame_KeyProcess ordinary menu
// 0x3d900 and quicksave 0x3da24 -> 1, Hide 0x3d774 -> 1, Show 0x3d758 -> 0,
// Process 0x3dddc -> 0, Network_AfterHappyEnd 0x573e8 -> 1 (GO2 only).
// GO3/title return and EventMgr choice reference do not synthesize pause1.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { GameSession } from '../src/game/vm.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { createGate } from '../src/render/scene.js';
import { overviewFullInitialize } from '../src/render/native-menu-overview.js';
import { canSaveAt } from '../src/storage/saves.js';
import * as quick from '../src/ui/native-quicksave.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const declarations = [];
function visit(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'VariableDeclarator') declarations.push(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(visit);
    else if (value?.type) visit(value);
  }
}
visit(ast);
function initializer(name) {
  const found = declarations.filter(node => node.id.name === name);
  assert.equal(found.length, 1, `unique actual declaration: ${name}`);
  return source.slice(...found[0].init.range);
}
const initialPaused = vm.runInNewContext(initializer('retainedNativePlaytimePaused'));
const functions = extractHostFunctions(source, [
  'commitNativeMenuOpen', 'resetOverviewPresentation', 'gameTouchClock',
  'processQuickSaveOpen', 'pendingQuickSaveIsCurrent', 'stampQuickSavePaint',
  'pauseTimer', 'stopTimer', 'resumeTimer', 'shouldResumeTimer', 'timerRemainingMs',
  'backToTitle', 'nativeUseDataForSession', 'ensureGameOverOwner',
  'terminalNoteSessionRef', 'destroyTerminalGo', 'destroyTerminalCredits',
  'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
]).source;
const noop = () => {};

function fixture(pack = 1) {
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } } });
  session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(105); session.drainEffects();
  const gate = createGate(), nativeMenu = createNativeMenu(), notifications = [];
  let resolveAssets;
  const assets = new Promise(resolve => { resolveAssets = resolve; });
  const clearTimeWrites = [];
  const c = vm.createContext({ ...quick, session, gate, nativeMenu, request: gate.issue(),
    GAME_PACK: { id: pack }, screen: 'game', halt: false, paused: false, mg: null, secondary: null,
    choiceOwner: null,
    retainedNativePlaytimePaused: initialPaused, retainedNativePlaytimeAnchor: 0, retainedNativeUseData: [0, 0, 0],
    pendingAppTimerResume: null, pendingCheckpointPlaytimeResume: null,
    PACK1_NATIVE_MAX_RANK_SECONDS: 359999,
    Date: { now: () => 1055 }, performance: { now: () => 1055 },
    timerRun: { running: true, minutes: 10, endsAt: 601000, remainingMs: 600000 },
    timerExpired: false, lastPlaytimeTick: 1000, playtimeMs: 300,
    localStorage: {},
    recordHappyEndClear: (_storage, playtime, options) => {
      const pausedAtRead = c.retainedNativePlaytimePaused;
      const banked = typeof options?.samplePlaytimeMs === 'function' ? options.samplePlaytimeMs() : playtime;
      clearTimeWrites.push({
        pausedAtRead,
        playtime: banked,
        maxRankSeconds: options?.maxRankSeconds,
        nativeRankSlots: options?.nativeRankSlots,
      });
    },
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    quickSaveState: null, quickSaveGen: 0, quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    armedCombineSlot: null, transferDraft: null, canSaveAt, overviewFullInitialize,
    minimapController: { isOpen: () => false, forceClose: noop },
    frameErrorOwnsGameplay: () => false, quickSaveOwnsInput: () => false,
    canvas: { setAttribute: noop }, hideFrameError: noop, syncChrome: noop,
    lastSnap: session.snapshot(), terminalGo: null, terminalCredits: null,
    terminalOccurrence: 0, terminalSessionToken: 0, terminalSessionRef: null,
    createNativeGameOver, sprites: new Map([
      ['s/REC0', { parsed: {} }], ['s/REC1', { parsed: { sequences: [null, { frameCount: 36 }] } }],
    ]), resolveGameOverAssets: () => assets, notify: message => notifications.push(message),
    // Explicit IO fixtures for the real title and lifecycle boundary functions.
    detachChoiceOwner: noop, paintOwner: { reset: noop }, portraits: { reset: noop },
    placedSprites: { reset: noop }, destroyMinigame: noop, closeNativeMenuSilent: noop,
    titleBtn: {}, startBtn: {}, nextBtn: {}, pauseBtn: {}, liveEl: {},
    ensureTrack: noop, buildTitleMenu: noop, titleMenu: null, INSPECT: false,
    bgmHiddenLive: false, audioOwner: { snapshot: () => ({ ok: false, pending: false }), pauseBgm: noop },
  });
  vm.runInContext(functions, c);
  c.onAppHidden = vm.runInContext(`(${initializer('onAppHidden')})`, c);
  c.onAppVisible = vm.runInContext(`(${initializer('onAppVisible')})`, c);
  return { c, notifications, resolveAssets, clearTimeWrites };
}

test('new process starts with the actual native BSS pause0 initializer', () => {
  assert.equal(initialPaused, false);
});

test('ordinary native menu pauses playtime independently of gas running state', () => {
  for (const gasRunning of [false, true]) {
    const { c } = fixture();
    c.timerRun.running = gasRunning;
    assert.equal(c.commitNativeMenuOpen(0, false, false), true);
    assert.equal(c.nativeMenu.isOpen(), true);
    assert.equal(c.retainedNativePlaytimePaused, true);
    assert.equal(c.timerRun.running, false);
  }
});

test('Approved ROP1-B233 (S18-V02): pack1 choice-reference pauses a running clock; a paused one stays paused', () => {
  for (const inherited of [false, true]) {
    for (const [pack, reference] of [[1, true], [2, false], [2, true]]) {
      const { c } = fixture(pack);
      c.retainedNativePlaytimePaused = inherited;
      c.commitNativeMenuOpen(1, reference, false);
      assert.equal(c.nativeMenu.isOpen(), true);
      assert.equal(c.retainedNativePlaytimePaused, pack === 1 && reference ? true : inherited,
        `pack${pack}/reference${reference}`);
    }
  }
});

test('admitted actual quicksave Process pauses; a stale request cannot pause', () => {
  for (const current of [true, false]) {
    const { c } = fixture();
    const owner = { session: c.session, token: c.request, timer: c.timerRun, gen: c.quickSaveGen, mapId: 105 };
    c.pendingNativeQuickSave = owner;
    assert.equal(c.processQuickSaveOpen(current ? c.request : c.request + 1), current);
    assert.equal(c.retainedNativePlaytimePaused, current);
    assert.equal(c.timerRun.running, !current);
    assert.equal(c.quickSaveState?.nativePack1 ?? false, current);
  }
});

test('actual GO owner creation pauses only GO2, not GO0/1/3 or an already-owned GO2', async () => {
  for (const kind of [0, 1, 2, 3]) {
    const { c, notifications, resolveAssets, clearTimeWrites } = fixture();
    // Typed pending request is input to this host boundary, not an earned ending claim.
    c.lastSnap = { ...c.lastSnap, wait: 'gameover', pendingRequest: { type: 'gameover', id: kind } };
    const owner = c.ensureGameOverOwner();
    assert.equal(owner.kind, kind);
    assert.equal(c.retainedNativePlaytimePaused, kind === 2);
    assert.deepEqual(clearTimeWrites, kind === 2
      ? [{ pausedAtRead: false, playtime: 355, maxRankSeconds: 359999, nativeRankSlots: true }]
      : []);
    assert.equal(Boolean(owner.happyEndClearRecorded), kind === 2);
    c.retainedNativePlaytimePaused = false;
    assert.equal(c.ensureGameOverOwner(), owner);
    assert.equal(c.retainedNativePlaytimePaused, false, 'same owner must not replay Network_AfterHappyEnd');
    assert.deepEqual(clearTimeWrites, kind === 2
      ? [{ pausedAtRead: false, playtime: 355, maxRankSeconds: 359999, nativeRankSlots: true }]
      : [], 'same owner must not write the clear time twice');
    resolveAssets({ controlledAssetIO: true });
    assert.equal(await owner.preflight, 'ready');
    assert.deepEqual(notifications, []);
    c.destroyTerminalGo('test-complete');
  }
});

test('other-pack GO2 owner starts do not write the Pack1 happy-end clear record', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const { c, clearTimeWrites } = fixture(pack);
    c.lastSnap = { ...c.lastSnap, wait: 'gameover', pendingRequest: { type: 'gameover', id: 2 } };
    const owner = c.ensureGameOverOwner();
    assert.equal(owner.kind, 2);
    assert.deepEqual(clearTimeWrites, [], `pack ${pack}`);
    c.destroyTerminalGo('test-complete');
  }
});

test('actual scheduled GO3/title return preserves cold0 or warm1 while stopping gas', () => {
  for (const inherited of [false, true]) {
    const { c } = fixture();
    c.retainedNativePlaytimePaused = inherited;
    c.backToTitle({ mainMenu: true, scheduledLoader: true });
    assert.equal(c.screen, 'title');
    assert.equal(c.session, null);
    assert.equal(c.timerRun.running, false);
    assert.equal(c.retainedNativePlaytimePaused, inherited, 'title existence is not pause provenance');
  }
});

test('actual lifecycle Hide/Show changes Pack1 pause1/0 while gas remains modal-gated', () => {
  const { c } = fixture();
  c.onAppHidden();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.timerRun.running, false);
  c.nativeMenu.open(0);
  c.onAppVisible();
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.lastPlaytimeTick, 1055);
  assert.equal(c.timerRun.running, false, 'Show does not release the independent menu-owned gas clock');
  for (const inherited of [false, true]) {
    const other = fixture(2).c;
    other.retainedNativePlaytimePaused = inherited;
    other.onAppHidden(); other.onAppVisible();
    assert.equal(other.retainedNativePlaytimePaused, inherited);
  }
});
