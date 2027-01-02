// QA-06 regression: real Pack-1 storage failures reach exactly one
// diagnostics sink (the port's non-presenting diagnostic-only report, a
// legacy logError stub, or the console fallback only when no sink exists)
// with safe detail, while the player UI keeps its fixed localized
// sentence and retry/continue recovery.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isRoomIdle } from '../../../src/packs/rop1/application/player-actions.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { STRICT_ORIGINAL_POLICY } from '../../../src/packs/rop1/domain/patches/policy.js';
import { createRop1SessionHost } from '../../../src/packs/rop1/adapters/session.js';
import { buildDiagPort } from '../../../src/runtime/browser-ports.js';
import { installRop1OptionsSavesLane } from '../../../src/packs/rop1/adapters/options-saves.js';
import { installRop1RoomPaintLane } from '../../../src/packs/rop1/adapters/room-paint.js';
import { createRop1HostContextBase } from '../../../src/packs/rop1/adapters/state.js';
import { QUICKSAVE_PHASE_DONE, QUICKSAVE_PHASE_SAVING_WRITE } from '../../../src/packs/rop1/presentation/ui/native-quick-save.js';
import { fingerprintOf, QUICK_SLOT, saveGame, slotKey } from '../../../src/packs/rop1/application/saves.js';

const manifest = JSON.parse(readFileSync(new URL('../../../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(readFileSync(new URL('../../../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../../../public/assets/sprites.json', import.meta.url), 'utf8'));
const fingerprint = fingerprintOf(manifest);

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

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

function makeStorage() {
  const data = new Map();
  const storage = {
    data,
    writeArmed: false,
    readArmed: false,
    getItem(key) {
      if (storage.readArmed && String(key) === slotKey(QUICK_SLOT)) {
        throw new Error('fixture storage read fault');
      }
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      if (storage.writeArmed && String(key) === slotKey(QUICK_SLOT)) {
        throw new Error('fixture storage fault');
      }
      data.set(String(key), String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
  };
  return storage;
}

async function withConsoleCapture(fn) {
  const original = globalThis.console.error;
  const calls = [];
  globalThis.console.error = (...args) => { calls.push(args); };
  try {
    const result = await fn();
    return { result, calls };
  } finally {
    globalThis.console.error = original;
  }
}

function makeHost({ inspect = false, patchPolicy = null, withSession = true, screen = 'game' } = {}) {
  const storage = makeStorage();
  const diagReports = [];
  const notices = [];
  const frameErrors = [];
  const menuNotices = [];
  const canvasAttrs = [];
  let menuAcks = 0;
  const menuState = { open: false };
  const c = createRop1HostContextBase(patchPolicy ? { patchPolicy } : {});
  c.inspect = inspect;
  c.ports.storage = storage;
  c.ports.diag = {
    inspect,
    reportError(error, token, options) {
      diagReports.push({ error, token, options });
    },
  };
  c.dom.canvas = {
    setAttribute(key, value) { canvasAttrs.push([key, value]); },
    focus() {},
  };
  c.nativeMenu = {
    isOpen: () => menuState.open,
    snapshot: () => ({ epoch: 7, rev: 3, noticeKind: null }),
    showNotice: (...args) => { menuNotices.push(args); },
    ackNotice: () => { menuAcks += 1; },
  };
  c.minimapController = { isOpen: () => false };
  installRop1OptionsSavesLane(c);
  c.api.notify = (message) => { notices.push(String(message)); };
  c.api.showFrameError = (message, options) => {
    frameErrors.push({ message: String(message), options });
    return true;
  };
  c.api.hideFrameError = () => true;
  c.api.syncChrome = () => {};
  const token = c.gate.issue();
  c.state.session.request = token;
  c.state.screen.screen = screen;
  let session = null;
  if (withSession) {
    session = freshIdleSession();
    c.state.session.session = session;
  }
  return {
    c,
    storage,
    diagReports,
    notices,
    frameErrors,
    menuNotices,
    canvasAttrs,
    menuState,
    token,
    session,
    get menuAcks() { return menuAcks; },
  };
}

function seedPriorCheckpoint(h) {
  saveGame(h.storage, QUICK_SLOT, h.session, {
    fingerprint,
    timerRemainingMs: 60000,
    playtimeMs: 111,
    mapTitle: 'seed checkpoint',
  });
  return h.storage.data.get(slotKey(QUICK_SLOT));
}

function armQuickOwner(h, playtimeMs = 1000) {
  const { c } = h;
  const state = c.state;
  const owner = {
    session: state.session.session,
    token: h.token,
    timer: state.timers.timerRun,
    mapId: state.session.session.snapshot().mapId,
    gen: state.quicksave.quickSaveGen,
    nativePack1: true,
    phase: QUICKSAVE_PHASE_SAVING_WRITE,
    remainingMs: 60000,
    playtimeMs,
    openedAt: 0,
    startSeq: 0,
    pendingTouch: false,
  };
  state.quicksave.quickSaveState = owner;
  state.quicksave.quickSavePaint = {
    gen: owner.gen,
    seq: 1,
    phase: QUICKSAVE_PHASE_SAVING_WRITE,
  };
  return owner;
}

function assertSafeSingleReport(h, consoleCalls, messagePattern) {
  assert.equal(h.diagReports.length, 1, 'diag reportError called exactly once');
  const report = h.diagReports[0];
  assert.equal(report.token, undefined, 'no (stale) gate token is passed to diagnostics');
  assert.deepEqual(report.options, { diagnosticOnly: true }, 'non-presenting diagnostic-only opt-in');
  const detail = report.error;
  assert.equal(detail.name, 'Error');
  assert.match(detail.message, messagePattern);
  assert.equal(detail.stack, undefined, 'diagnostic detail carries no stack');
  assert.equal(consoleCalls.length, 0, 'injected diag is the only sink; pack must not also print');
  const uiText = JSON.stringify({ notices: h.notices, frameErrors: h.frameErrors });
  assert.doesNotMatch(uiText, /fixture storage/, 'raw fault stays out of the player UI');
}

for (const inspect of [false, true]) {
  test(`QA-06 quicksave storage fault reports once with safe detail (inspect=${inspect}), then retry succeeds`, async () => {
    const h = makeHost({ inspect });
    const priorBytes = seedPriorCheckpoint(h);
    h.storage.writeArmed = true;
    const owner = armQuickOwner(h);
    const failed = await withConsoleCapture(() => h.c.api.processQuickSaveRender(h.token));
    assert.equal(failed.result, false, 'faulted quicksave render reports failure');
    assertSafeSingleReport(h, failed.calls, /fixture storage fault/);
    assert.deepEqual(h.notices, ['저장을 실패했습니다.']);
    assert.deepEqual(h.frameErrors, [{
      message: '저장을 실패했습니다.',
      options: { retryAction: 'resave', showContinue: true },
    }]);
    assert.equal(h.c.state.quicksave.quickSaveState, null, 'failed quicksave owner retired');
    assert.deepEqual(h.canvasAttrs.at(-1), ['data-quicksave-phase', '0']);
    assert.equal(h.storage.data.get(slotKey(QUICK_SLOT)), priorBytes, 'prior checkpoint bytes intact');

    h.storage.writeArmed = false;
    const retryOwner = armQuickOwner(h, 222);
    const retried = await withConsoleCapture(() => h.c.api.processQuickSaveRender(h.token));
    assert.equal(retried.result, true, 'retry after disarming writes successfully');
    assert.equal(retryOwner.phase, QUICKSAVE_PHASE_DONE);
    assert.equal(retried.calls.length, 0, 'successful retry emits no console error');
    assert.equal(h.diagReports.length, 1, 'successful retry emits no new diag report');
    assert.notEqual(h.storage.data.get(slotKey(QUICK_SLOT)), priorBytes, 'retry wrote new checkpoint bytes');
    assert.ok(owner !== retryOwner);
  });
}

test('QA-06 legacy injected logError diag is honored when reportError is absent', async () => {
  const h = makeHost({});
  const legacy = [];
  h.c.ports.diag = { logError: (error) => { legacy.push(error); } };
  seedPriorCheckpoint(h);
  h.storage.writeArmed = true;
  armQuickOwner(h);
  const failed = await withConsoleCapture(() => h.c.api.processQuickSaveRender(h.token));
  assert.equal(failed.result, false);
  assert.equal(legacy.length, 1, 'legacy diag observes the failure exactly once');
  assert.match(legacy[0].message, /fixture storage fault/);
  assert.equal(legacy[0].stack, undefined);
  assert.equal(failed.calls.length, 0, 'legacy diag is the only sink; pack must not also print');
  assert.deepEqual(h.notices, ['저장을 실패했습니다.']);
});

test('QA-06 without any diag sink the console fallback is the single sink', async () => {
  const h = makeHost({});
  h.c.ports.diag = undefined;
  seedPriorCheckpoint(h);
  h.storage.writeArmed = true;
  armQuickOwner(h);
  const failed = await withConsoleCapture(() => h.c.api.processQuickSaveRender(h.token));
  assert.equal(failed.result, false);
  assert.equal(h.diagReports.length, 0);
  assert.equal(failed.calls.length, 1, 'console fallback emits exactly once when no sink exists');
  const detail = failed.calls[0][0];
  assert.match(String(detail), /fixture storage fault/);
  assert.equal(detail.stack, undefined, 'fallback detail carries no stack');
  assert.deepEqual(h.notices, ['저장을 실패했습니다.']);
});

test('QA-06 quit-tab storage fault reports once and keeps resave-quit recovery', async () => {
  const h = makeHost({});
  const priorBytes = seedPriorCheckpoint(h);
  const quitOwner = {};
  h.menuState.open = true;
  h.c.state.secondary.secondary = { kind: 'quit', owner: quitOwner };
  h.storage.writeArmed = true;
  const failed = await withConsoleCapture(async () => {
    await h.c.api.quitMenuSave();
    assert.equal(h.c.state.quicksave.pendingNativeQuitSave.phase, 3);
    assert.equal(h.c.api.processNativeQuitSaveRender(h.token), true, 'first render presents saving only');
    const pending = h.c.state.quicksave.pendingNativeQuitSave;
    h.c.state.menu.menuPaintIdentity = { epoch: 7, rev: 3, seq: pending.startSeq + 1 };
    return h.c.api.processNativeQuitSaveRender(h.token);
  });
  assert.equal(failed.result, true, 'quit render consumed the failed commit once');
  assertSafeSingleReport(h, failed.calls, /fixture storage fault/);
  assert.deepEqual(h.notices, ['저장을 실패했습니다.']);
  assert.deepEqual(h.frameErrors, [{
    message: '저장을 실패했습니다.',
    options: { retryAction: 'resave-quit', showContinue: true },
  }]);
  assert.equal(h.menuAcks, 1, 'saving notice retired on failure');
  assert.equal(h.storage.data.get(slotKey(QUICK_SLOT)), priorBytes, 'prior checkpoint bytes intact');
});

test('QA-06 strict-original quit fault still reports once and shows completion only', async () => {
  const h = makeHost({ patchPolicy: STRICT_ORIGINAL_POLICY });
  seedPriorCheckpoint(h);
  const quitOwner = {};
  h.menuState.open = true;
  h.c.state.secondary.secondary = { kind: 'quit', owner: quitOwner };
  h.storage.writeArmed = true;
  const failed = await withConsoleCapture(async () => {
    await h.c.api.quitMenuSave();
    h.c.api.processNativeQuitSaveRender(h.token);
    const pending = h.c.state.quicksave.pendingNativeQuitSave;
    h.c.state.menu.menuPaintIdentity = { epoch: 7, rev: 3, seq: pending.startSeq + 1 };
    return h.c.api.processNativeQuitSaveRender(h.token);
  });
  assert.equal(failed.result, true);
  assertSafeSingleReport(h, failed.calls, /fixture storage fault/);
  assert.deepEqual(h.frameErrors, [], 'strict-original shows no frame-error recovery surface');
  assert.deepEqual(h.notices, ['저장 완료']);
  assert.ok(h.menuNotices.some((args) => args[0] === '저장 완료'), 'strict-original completion notice shown');
});

test('QA-06 load storage fault reports once and keeps dismiss recovery', async () => {
  const h = makeHost({ withSession: false, screen: 'title' });
  h.storage.readArmed = true;
  const failed = await withConsoleCapture(() => h.c.api.loadFromSlot(QUICK_SLOT));
  assertSafeSingleReport(h, failed.calls, /fixture storage read fault/);
  assert.deepEqual(h.notices, ['불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.']);
  assert.deepEqual(h.frameErrors, [{
    message: '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.',
    options: { retryAction: 'dismiss', showContinue: true },
  }]);
});

test('QA-06 hostile getter storage fault falls back safely and recovery still presents', async () => {
  const h = makeHost({ withSession: false, screen: 'title' });
  const hostile = {};
  Object.defineProperties(hostile, {
    message: { get() { throw new Error('getter SECRET-MESSAGE'); } },
    name: { get() { throw new Error('getter SECRET-NAME'); } },
  });
  const originalGetItem = h.storage.getItem;
  h.storage.getItem = (key) => {
    if (String(key) === slotKey(QUICK_SLOT)) throw hostile;
    return originalGetItem(key);
  };
  const failed = await withConsoleCapture(() => h.c.api.loadFromSlot(QUICK_SLOT));
  assert.equal(failed.calls.length, 0, 'injected diag sink remains the only sink');
  assert.equal(h.diagReports.length, 1);
  assert.equal(h.diagReports[0].error.message, 'Unknown error', 'hostile message getter falls back to safe category');
  assert.equal(h.diagReports[0].error.name, 'Error', 'hostile name getter falls back to safe category');
  assert.doesNotMatch(JSON.stringify(h.diagReports[0].error.message + h.diagReports[0].error.name), /SECRET/);
  assert.deepEqual(h.notices, ['불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.']);
  assert.deepEqual(h.frameErrors, [{
    message: '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.',
    options: { retryAction: 'dismiss', showContinue: true },
  }]);
});

test('QA-06 embedded serialized save JSON in fault message never reaches diagnostics or UI', async () => {
  const h = makeHost({});
  const priorBytes = seedPriorCheckpoint(h);
  const originalSetItem = h.storage.setItem;
  h.storage.setItem = (key, value) => {
    if (String(key) === slotKey(QUICK_SLOT)) {
      throw new Error(`write blew up ${JSON.stringify({ envelope: 'SECRET-SAVE-JSON', checkpoint: { secret: 'SECRET2' } })}`);
    }
    return originalSetItem(key, value);
  };
  armQuickOwner(h);
  const failed = await withConsoleCapture(() => h.c.api.processQuickSaveRender(h.token));
  assert.equal(failed.result, false);
  assert.equal(h.diagReports.length, 1);
  assert.match(h.diagReports[0].error.message, /storage write failed, prior checkpoint kept: write blew up$/);
  assert.doesNotMatch(h.diagReports[0].error.message, /SECRET/, 'serialized save content is scrubbed');
  assert.doesNotMatch(JSON.stringify(h.notices) + JSON.stringify(h.frameErrors), /SECRET/);
  assert.equal(h.storage.data.get(slotKey(QUICK_SLOT)), priorBytes, 'prior checkpoint bytes intact');
});

test('QA-06 multi-line stack detail in fault message is dropped to the first line', async () => {
  const h = makeHost({ withSession: false, screen: 'title' });
  const originalGetItem = h.storage.getItem;
  h.storage.getItem = (key) => {
    if (String(key) === slotKey(QUICK_SLOT)) {
      throw new Error('read fault boom\n    at SECRET-FRAME (save.js:10:5)\nError: nested SECRET');
    }
    return originalGetItem(key);
  };
  const failed = await withConsoleCapture(() => h.c.api.loadFromSlot(QUICK_SLOT));
  assert.equal(h.diagReports.length, 1);
  assert.equal(h.diagReports[0].error.message, 'read fault boom');
  assert.doesNotMatch(h.diagReports[0].error.message, /SECRET-FRAME|\n/, 'no stack frames or newlines in detail');
  assert.deepEqual(h.notices, ['불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.']);
});

test('QA-06 throwing diag sink is swallowed and player recovery still presents', async () => {
  const h = makeHost({});
  h.c.ports.diag = {
    reportError() { throw new Error('sink SECRET boom'); },
  };
  seedPriorCheckpoint(h);
  h.storage.writeArmed = true;
  armQuickOwner(h);
  const failed = await withConsoleCapture(() => h.c.api.processQuickSaveRender(h.token));
  assert.equal(failed.result, false, 'recovery path completes despite throwing sink');
  assert.equal(failed.calls.length, 0, 'throwing sink is not followed by a console dual-output');
  assert.deepEqual(h.notices, ['저장을 실패했습니다.']);
  assert.deepEqual(h.frameErrors, [{
    message: '저장을 실패했습니다.',
    options: { retryAction: 'resave', showContinue: true },
  }]);
});

function makeFakeDiagDom() {
  const retry = { dataset: {}, hidden: false, textContent: '', addEventListener() {} };
  const continueBtn = { hidden: true, dataset: {}, addEventListener() {} };
  const textNode = { textContent: 'original panel text' };
  const frameEl = {
    hidden: true,
    querySelector(selector) {
      if (selector === '[data-frame-error-text]') return textNode;
      if (selector === '[data-frame-error-retry]') return retry;
      if (selector === '[data-frame-error-continue]') return continueBtn;
      return null;
    },
  };
  const statusEl = { textContent: 'before status' };
  const doc = { getElementById: () => null, querySelector: () => null };
  const dom = {
    canvas: null,
    ctx: null,
    statusEl,
    liveEl: null,
    frameWrap: null,
    frameErrorEl: frameEl,
    startBtn: null,
    newcycleBtn: null,
    inspectorEl: null,
  };
  return { retry, continueBtn, textNode, frameEl, statusEl, doc, dom };
}

function makeBrowserDiag(fake) {
  return buildDiagPort({
    win: {},
    doc: fake.doc,
    dom: fake.dom,
    gate: { isCurrent: (token) => token === 7 },
    options: {},
  });
}

test('QA-06 browser diagnosticOnly report logs once without presenting or touching retry', async () => {
  const fake = makeFakeDiagDom();
  const diag = makeBrowserDiag(fake);
  const payloadError = {
    name: 'Error',
    message: 'bounded fault',
    payload: 'SECRET-SAVE-DATA',
    toString() { return 'SECRET-TOSTRING'; },
  };
  const logged = await withConsoleCapture(() => {
    diag.reportError(payloadError, undefined, { diagnosticOnly: true });
  });
  assert.equal(logged.calls.length, 1, 'exactly one console message');
  assert.equal(typeof logged.calls[0][0], 'string', 'console detail is a bounded string, not an object');
  assert.equal(logged.calls[0][0], 'bounded fault');
  assert.doesNotMatch(String(logged.calls[0][0]), /SECRET/, 'error payloads are never stringified');
  assert.equal(fake.statusEl.textContent, 'before status', 'status untouched');
  assert.equal(fake.frameEl.hidden, true, 'frame-error untouched');
  assert.equal(fake.textNode.textContent, 'original panel text', 'panel text untouched');
  assert.equal(fake.retry.dataset.bound, undefined, 'retry control untouched');
  assert.equal(fake.continueBtn.hidden, true, 'continue control untouched');

  const messageless = await withConsoleCapture(() => {
    diag.reportError({ toString: () => 'SECRET-TOSTRING' }, undefined, { diagnosticOnly: true });
  });
  assert.equal(messageless.calls.length, 1);
  assert.doesNotMatch(String(messageless.calls[0][0]), /SECRET/, 'arbitrary objects are never stringified');
});

test('QA-06 browser diagnosticOnly scrubs serialized, stack, and hostile detail', async () => {
  const fake = makeFakeDiagDom();
  const diag = makeBrowserDiag(fake);
  const hostile = {};
  Object.defineProperty(hostile, 'message', { get() { throw new Error('getter SECRET'); } });
  const cases = [
    [hostile, 'Unknown error'],
    [new Error(JSON.stringify({ secret: 'SECRET-SAVE-JSON' })), 'Unknown error'],
    [new Error('browser fault\n    at SECRET-FRAME (save.js:1:1)'), 'browser fault'],
    [new Error('prefix fault {"secret":"SECRET"}'), 'prefix fault'],
  ];
  for (const [error, expected] of cases) {
    const logged = await withConsoleCapture(() => {
      diag.reportError(error, undefined, { diagnosticOnly: true });
    });
    assert.equal(logged.calls.length, 1);
    assert.equal(logged.calls[0][0], expected);
    assert.doesNotMatch(String(logged.calls[0][0]), /SECRET/);
  }
  assert.equal(fake.statusEl.textContent, 'before status');
  assert.equal(fake.frameEl.hidden, true);
  assert.equal(fake.retry.dataset.bound, undefined);
});

test('QA-06 browser diagnosticOnly report honors the gate token and no stale token logs', async () => {
  const fake = makeFakeDiagDom();
  const diag = makeBrowserDiag(fake);
  const stale = await withConsoleCapture(() => {
    diag.reportError(new Error('stale fault'), 999, { diagnosticOnly: true });
  });
  assert.equal(stale.calls.length, 0, 'stale token suppresses the diagnostic-only log');
  const fresh = await withConsoleCapture(() => {
    diag.reportError(new Error('fresh fault'), 7, { diagnosticOnly: true });
  });
  assert.equal(fresh.calls.length, 1, 'current token logs once');
  assert.match(String(fresh.calls[0][0]), /fresh fault/);
  assert.equal(fake.statusEl.textContent, 'before status');
  assert.equal(fake.frameEl.hidden, true);
});

test('QA-06 browser generic reportError still presents unchanged', async () => {
  const fake = makeFakeDiagDom();
  const diag = makeBrowserDiag(fake);
  const logged = await withConsoleCapture(() => {
    diag.reportError(new Error('generic boom'));
  });
  assert.equal(logged.calls.length, 0, 'generic reporting does not console-log');
  assert.match(fake.statusEl.textContent, /오류가 발생했습니다: generic boom/);
  assert.equal(fake.frameEl.hidden, false, 'generic reporting still presents the frame error');
  assert.match(fake.textNode.textContent, /generic boom/);
  assert.equal(fake.retry.dataset.bound, '1', 'generic reporting still binds its reload retry');
});

function makeSyntheticProfileSaveSession() {
  const map = {
    id: 900,
    imageId: 0,
    doors: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '3600' }] },
    strings: { entries: [] },
  };
  const session = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  session.loadMap(900);
  return session;
}

async function withGlobalLocalStorage(storage, fn) {
  const had = Object.prototype.hasOwnProperty.call(globalThis, 'localStorage');
  const previous = globalThis.localStorage;
  globalThis.localStorage = storage;
  try {
    return await fn();
  } finally {
    if (had) globalThis.localStorage = previous;
    else delete globalThis.localStorage;
  }
}

function makeProfileSaveHost(storage) {
  const fake = makeFakeDiagDom();
  fake.statusEl.textContent = '';
  const diag = makeBrowserDiag(fake);
  const c = createRop1HostContextBase({});
  c.ports.diag = diag;
  installRop1RoomPaintLane(c);
  const token = c.gate.issue();
  const session = makeSyntheticProfileSaveSession();
  c.state.session.session = session;
  const effects = session.drainEffects();
  assert.ok(effects.some((effect) => effect.type === 'profileSave'),
    'real VM ending unlock emits a profileSave effect');
  return { c, token, session, effects, fake };
}

test('QA-06 failed VM profileSave effect reports one scrubbed diagnostic and leaves status blank', async () => {
  let writes = 0;
  let throwFault = null;
  const storage = {
    getItem: () => null,
    setItem: () => {
      writes += 1;
      throw throwFault;
    },
    removeItem: () => {},
  };
  await withGlobalLocalStorage(storage, async () => {
    const h = makeProfileSaveHost(storage);
    const before = h.session.snapshot();
    throwFault = new Error('Quota exceeded\n    at SECRET-FRAME (profile.js:185:5)\n{"endings":[1,0,0],"secret":"SECRET"}');
    const logged = await withConsoleCapture(() => {
      h.c.api.processEffects(h.effects, h.token);
    });
    assert.equal(writes, 1, 'single profile write attempt, no retry');
    assert.equal(logged.calls.length, 1, 'exactly one diagnostic console message');
    const detail = logged.calls[0][0];
    assert.equal(typeof detail, 'string', 'diagnostic is a bounded string');
    assert.equal(detail, 'Quota exceeded', 'human-readable reason survives; stack and serialized data drop');
    assert.doesNotMatch(String(detail), /SECRET|\n/, 'no stack or payload escapes');
    assert.equal(h.fake.statusEl.textContent, '', 'pack-1 profile-save failure leaves #status blank');
    assert.equal(h.fake.frameEl.hidden, true, 'no frame-error surface');
    assert.equal(h.fake.textNode.textContent, 'original panel text', 'frame-error text untouched');
    assert.equal(h.fake.retry.dataset.bound, undefined, 'retry control untouched');
    assert.equal(h.session.snapshot().mapId, before.mapId, 'gameplay session unchanged');
    assert.equal(h.session.wait, before.wait, 'gameplay wait unchanged');
  });
});

test('QA-06 hostile getter on VM profileSave failure falls back safely with blank status', async () => {
  let writes = 0;
  let throwFault = null;
  const storage = {
    getItem: () => null,
    setItem: () => {
      writes += 1;
      throw throwFault;
    },
    removeItem: () => {},
  };
  await withGlobalLocalStorage(storage, async () => {
    const h = makeProfileSaveHost(storage);
    throwFault = {};
    Object.defineProperties(throwFault, {
      message: { get() { throw new Error('getter SECRET'); } },
      name: { get() { throw new Error('getter SECRET'); } },
    });
    const logged = await withConsoleCapture(() => {
      h.c.api.processEffects(h.effects, h.token);
    });
    assert.equal(writes, 1, 'single write attempt despite hostile error getters');
    assert.equal(logged.calls.length, 1);
    assert.equal(logged.calls[0][0], 'Unknown error', 'hostile getter falls back to safe category');
    assert.doesNotMatch(String(logged.calls[0][0]), /SECRET/);
    assert.equal(h.fake.statusEl.textContent, '', '#status stays blank');
    assert.equal(h.fake.frameEl.hidden, true, 'no frame-error surface');
  });
});

test('QA-06 successful VM profileSave effect writes once with no diagnostic and blank status', async () => {
  const stored = new Map();
  let writes = 0;
  const storage = {
    getItem: (key) => (stored.has(key) ? stored.get(key) : null),
    setItem: (key, value) => {
      writes += 1;
      stored.set(String(key), String(value));
    },
    removeItem: (key) => { stored.delete(key); },
  };
  await withGlobalLocalStorage(storage, async () => {
    const h = makeProfileSaveHost(storage);
    const logged = await withConsoleCapture(() => {
      h.c.api.processEffects(h.effects, h.token);
    });
    assert.equal(writes, 1, 'one profile write');
    assert.equal(logged.calls.length, 0, 'successful profile save emits no diagnostic');
    assert.equal(h.fake.statusEl.textContent, '', 'pack-1 profile save leaves #status blank');
    assert.equal(h.fake.frameEl.hidden, true, 'no frame-error surface');
    const saved = JSON.parse(stored.get('roomofprey.profile'));
    assert.deepEqual(saved.endings, [1, 0, 0], 'new ending persisted through the real write');
  });
});

test('QA-06 session host leaves the injected diag port identity untouched', () => {
  const fake = makeFakeDiagDom();
  const realDiag = makeBrowserDiag(fake);
  const ports = { diag: realDiag };
  const host = createRop1SessionHost(ports, {});
  try {
    assert.equal(ports.diag, realDiag, 'session must not replace or wrap the caller diag port');
    assert.equal(Object.isFrozen(realDiag), true);
  } finally {
    host.dispose();
  }
});
