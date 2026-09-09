// Actual host save functions, VM, menu model, eligibility and checkpoint
// serializer; storage/paint-receipt delivery are explicit controlled I/O.
// Native GameData_SaveGame: rank cap 0x3bf84 -> RAM writeback 0x3bf90 ->
// checkpoint file write 0x3bfb4. This is not an APK or pixel-parity replay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { createGate } from '../src/render/scene.js';
import * as quick from '../src/ui/native-quicksave.js';
import { canSaveAt, QUICK_SLOT, saveGame, slotKey } from '../src/storage/saves.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const source = readFileSync(resolve(import.meta.dirname, '../src/app.js'), 'utf8');
const CAP = 359999000;
const noop = () => {};

function makeSession(pack = 1) {
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } } });
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(105); session.drainEffects(); return session;
}

function fixture(value = CAP + 1, pack = 1) {
  const session = makeSession(pack), nativeMenu = createNativeMenu(), gate = createGate();
  const data = new Map(), writes = [], notices = [], storageAttempts = [], sleepers = [];
  let now = 1000;
  const control = { failStorage: false };
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem(key, text) {
      storageAttempts.push({ key, text, livePlaytime: c.playtimeMs });
      if (control.failStorage) throw new Error('controlled storage failure');
      data.set(key, String(text));
    },
    removeItem: key => data.delete(key),
  };
  const c = vm.createContext({ ...quick, session, nativeMenu, gate, request: gate.issue(),
    GAME_PACK: { id: pack }, QUICK_SLOT, screen: 'game', halt: false, paused: false, mg: null,
    secondary: null, playtimeMs: value, timerRun: { running: false, endsAt: 0, remainingMs: 12345, minutes: 1 },
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null, pendingNativeQuitSave: null,
    quickSaveState: null, quickSaveGen: 3, quickSavePaint: { gen: 3, seq: 0, phase: 0 }, quitSaveGen: 0,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 }, menuRepaintWanted: null,
    localStorage: storage, fingerprint: 'cap-fixture', canSaveAt,
    Date: { now: () => now }, sleepMs: () => new Promise(resolve => sleepers.push(resolve)),
    minimapController: { isOpen: () => false }, frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false }, terminalOwnsCanvas: () => false,
    canvas: { setAttribute: noop }, syncChrome: noop, hideFrameError: noop,
    renderGame: async () => {},
    showFrameError: text => notices.push(text), notify: text => notices.push(text),
    menuUiText: (_id, fallback) => fallback, mapTitleText: () => null,
    saveGame(...args) {
      writes.push({ slot: args[1], session: args[2], options: args[3], livePlaytime: c.playtimeMs });
      return saveGame(...args);
    },
  });
  vm.runInContext(extractHostFunctions(source, [
    'processQuickSaveRender', 'quickSaveIsCurrent', 'quickSaveOwnsInput', 'failQuickSave',
    'quitMenuSave', 'processNativeQuitSaveRender', 'ensureSavingCommit', 'requestMenuPaint', 'saveToSlot',
    'pauseTimer', 'timerRemainingMs', 'resumeTimer', 'shouldResumeTimer',
  ]).source, c);
  // An already persisted prior checkpoint must survive a failed replacement.
  saveGame(storage, QUICK_SLOT, session, { playtimeMs: 700, timerRemainingMs: 12345 });
  saveGame(storage, 'manual:0', session, { playtimeMs: 700, timerRemainingMs: 12345 });
  storageAttempts.length = 0;
  const beforeCheckpoint = storage.getItem(slotKey(QUICK_SLOT));
  const beforeManualCheckpoint = storage.getItem(slotKey('manual:0'));
  function quickReady({ receipt = true, phase = quick.QUICKSAVE_PHASE_SAVING_WRITE } = {}) {
    const owner = { nativePack1: pack === 1, gen: c.quickSaveGen, session: c.session, token: c.request,
      timer: c.timerRun, mapId: 105, remainingMs: 12345, playtimeMs: value,
      openedAt: now, startSeq: 0, phase };
    c.quickSaveState = owner;
    c.quickSavePaint = { gen: owner.gen, seq: receipt ? 1 : 0, phase: quick.QUICKSAVE_PHASE_SAVING_WRITE };
    return owner;
  }
  function beginQuit() {
    nativeMenu.open(4); c.secondary = { kind: 'quit', owner: {} };
    const run = c.quitMenuSave();
    assert.equal(nativeMenu.snapshot().noticeKind, 'save-saving');
    assert.equal(sleepers.length, pack === 1 ? 0 : 1,
      'Pack1 has no wall watchdog; other packs retain their paint waiter');
    return run;
  }
  function releaseQuit({ paint = true, timeout = false } = {}) {
    if (paint) {
      const live = nativeMenu.snapshot();
      c.menuPaintIdentity = { epoch: live.epoch, rev: live.rev, seq: c.menuPaintIdentity.seq + 1 };
    }
    if (timeout) now += 2100;
    assert.equal(sleepers.length, pack === 1 ? 0 : 1);
    if (pack !== 1) sleepers.shift()();
  }
  async function save(route) {
    if (route === 'quick') { quickReady(); c.processQuickSaveRender(c.request); }
    else if (route === 'quit') {
      const run = beginQuit();
      assert.equal(writes.length, 0, 'Quit callback cannot write');
      if (pack === 1) {
        c.processNativeQuitSaveRender(c.request);
        assert.equal(writes.length, 0, 'first Quit Render only opens SAVING');
      }
      releaseQuit(); await run;
      if (pack === 1) {
        assert.equal(writes.length, 0, 'real-paint waiter must not write asynchronously');
        c.processNativeQuitSaveRender(c.request);
      }
    }
    else c.saveToSlot('manual:0');
  }
  return { c, session, nativeMenu, writes, notices, storageAttempts, storage, beforeCheckpoint, beforeManualCheckpoint,
    control, quickReady, beginQuit, releaseQuit, save,
    checkpoint: (route = 'quick') => JSON.parse(storage.getItem(slotKey(route === 'manual' ? 'manual:0' : QUICK_SLOT))) };
}

for (const route of ['quick', 'quit', 'manual']) {
  for (const value of [-9000, CAP - 1, CAP, CAP + 1]) {
    test(`Pack1 ${route} save caps RAM before serialization at playtime ${value}`, async () => {
      const h = fixture(value); await h.save(route); const expected = Math.min(value, CAP);
      assert.equal(h.writes.length, 1);
      assert.equal(h.writes[0].livePlaytime, expected, 'native RAM writeback precedes saveGame/file write');
      assert.equal(h.writes[0].options.playtimeMs, expected);
      assert.equal(h.c.playtimeMs, expected);
      assert.equal(h.storageAttempts.length, 1);
      assert.equal(h.storageAttempts[0].livePlaytime, expected);
      assert.equal(h.checkpoint(route).playtimeMs, expected);
      if (route === 'quick') assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE);
      if (route === 'quit') assert.equal(h.nativeMenu.snapshot().noticeKind, 'save-done');
    });
  }
  test(`Pack1 ${route} failed storage keeps capped RAM but preserves the prior checkpoint`, async () => {
    const h = fixture(); h.control.failStorage = true; await h.save(route);
    assert.equal(h.writes.length, 1);
    assert.equal(h.writes[0].livePlaytime, CAP);
    assert.equal(h.writes[0].options.playtimeMs, CAP);
    assert.equal(h.c.playtimeMs, CAP, 'RAM writeback is not rolled back when the later file write fails');
    assert.equal(h.storageAttempts.length, 1);
    assert.equal(h.storage.getItem(slotKey(QUICK_SLOT)), h.beforeCheckpoint);
    assert.equal(h.storage.getItem(slotKey('manual:0')), h.beforeManualCheckpoint);
    // S24-04: quick/quit notices use the fixed Korean sentence; the manual
    // slot path (no in-frame panel) keeps its truthful exception notice.
    if (route === 'manual') assert.ok(h.notices.some(text => /controlled storage failure/.test(text)));
    else assert.ok(h.notices.some(text => text.includes('저장을 실패했습니다.')));
    assert.equal(h.notices.some(text => text === '저장완료.'), false);
    if (route === 'quick') assert.equal(h.c.quickSaveState, null);
    if (route === 'quit') assert.notEqual(h.nativeMenu.snapshot().noticeKind, 'save-done');
  });
}

for (const options of [
  { receipt: false, phase: quick.QUICKSAVE_PHASE_SAVING_WRITE },
  { receipt: false, phase: quick.QUICKSAVE_PHASE_SAVING_OPEN },
]) test(`Pack1 quicksave phase ${options.phase} without presented SAVING cannot cap RAM early`, () => {
  const h = fixture(); h.quickReady(options); h.c.processQuickSaveRender(h.c.request);
  assert.equal(h.c.playtimeMs, CAP + 1);
  assert.equal(h.writes.length, 0);
  assert.equal(h.storage.getItem(slotKey(QUICK_SLOT)), h.beforeCheckpoint);
});

for (const [name, replace] of [
  ['request', h => { h.c.request = h.c.gate.issue(); }],
  ['session', h => { h.c.session = makeSession(); }],
  ['generation', h => { h.c.quickSaveGen += 1; }],
]) test(`Pack1 stale quicksave ${name} cannot mutate playtime or storage`, () => {
  const h = fixture(); h.quickReady(); replace(h);
  assert.equal(h.c.processQuickSaveRender(h.c.request), false);
  assert.equal(h.c.playtimeMs, CAP + 1);
  assert.equal(h.writes.length, 0);
  assert.equal(h.storage.getItem(slotKey(QUICK_SLOT)), h.beforeCheckpoint);
});

test('Pack1 quit save without a SAVING Render remains pending without capping RAM', async () => {
  const h = fixture(); const run = h.beginQuit();
  assert.equal(h.c.playtimeMs, CAP + 1);
  assert.equal(h.writes.length, 0);
  h.releaseQuit({ paint: false, timeout: true }); await run;
  assert.equal(h.c.pendingNativeQuitSave.phase, 3, 'wall time cannot advance or retire Render state');
  assert.equal(h.c.playtimeMs, CAP + 1);
  assert.equal(h.writes.length, 0);
  assert.equal(h.storage.getItem(slotKey(QUICK_SLOT)), h.beforeCheckpoint);
});

for (const [name, replace] of [
  ['request', h => { h.c.request = h.c.gate.issue(); }],
  ['session', h => { h.c.session = makeSession(); }],
]) test(`Pack1 deferred quit save cannot cap RAM after ${name} replacement`, async () => {
  const h = fixture(); const run = h.beginQuit(); replace(h); h.releaseQuit(); await run;
  assert.equal(h.c.playtimeMs, CAP + 1);
  assert.equal(h.writes.length, 0);
  assert.equal(h.storage.getItem(slotKey(QUICK_SLOT)), h.beforeCheckpoint);
});

test('ineligible Pack1 manual save cannot cap RAM or replace the checkpoint', () => {
  const h = fixture(); h.session.wait = 'dialogue'; h.c.saveToSlot('manual:0');
  assert.equal(h.c.playtimeMs, CAP + 1);
  assert.equal(h.writes.length, 0);
  assert.equal(h.storage.getItem(slotKey(QUICK_SLOT)), h.beforeCheckpoint);
});

for (const pack of [2, 3, 4]) for (const route of ['quit', 'manual']) {
  test(`Pack${pack} ${route} save preserves its legacy uncapped playtime`, async () => {
    const h = fixture(CAP + 1, pack); await h.save(route);
    assert.equal(h.c.playtimeMs, CAP + 1);
    assert.equal(h.writes.length, 1);
    assert.equal(h.writes[0].livePlaytime, CAP + 1);
    assert.equal(h.checkpoint(route).playtimeMs, CAP + 1);
  });
}

test('non-Pack1 quicksave owner is untouched by the Pack1 scheduled render consumer', () => {
  const h = fixture(CAP + 1, 2); const owner = h.quickReady();
  assert.equal(h.c.processQuickSaveRender(h.c.request), true);
  assert.equal(h.c.quickSaveState, owner);
  assert.equal(h.c.playtimeMs, CAP + 1);
  assert.equal(h.writes.length, 0);
});
