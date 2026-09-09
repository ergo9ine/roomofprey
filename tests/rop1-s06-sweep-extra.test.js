// S06-sweep extra (pack-1 status-line sweep on L85, after the L83 sweep):
// the no-checkpoint Continue fallback into a fresh start, the title-list
// refresh rebuilds, the transfer-picker Escape cancel and the panel-choice
// answer write no port-only sentence into the aria-live #status line in
// pack 1; packs 2-6 keep theirs.
//
// Native (GameData_LoadGame 0x3be20 -> _mapToLoad = 105: the fallback goes
// straight into loader6/map105 with no text; CharSelMenu_KeyPressed
// 0x2fbb8..0x2fbd4 cancel and EventMgr_KeyPressed select 0x37944..0x37988
// show no text; MainFrame/MenuFrame title reinstall shows no
// announcement): none of these paths emits a message.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadFunctions } from './helpers/host-input-source.js';


const noop = () => {};

// ------------------------------------------------------- title flows
function titleHost(pack, { checkpoint = null, noCheckpoint, checkpointDecision } = {}) {
  const notices = [];
  const events = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    fingerprint: 'fp',
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    titleCheckpoint: checkpoint,
    notify: (message) => notices.push(String(message)),
    nativeTitleContinueOwnsInput: () => false,
    decideNoCheckpointContinue: noCheckpoint,
    decideCheckpointContinue: checkpointDecision,
    reserveNativeTitleContinue: () => events.push('reserve'),
    loadFromSlot: () => events.push('load'),
    enterGame: () => events.push('enter'),
    buildTitleMenu: () => events.push('rebuild'),
    refreshTitleMount: noop,
    showFrameError: () => events.push('frame-error'),
    console: { error: noop },
  });
  loadFunctions(c, ['titleContinueFlow']);
  return { c, notices, events };
}

test('no-checkpoint fallback writes no status sentence in pack 1, keeps it in pack 2', async () => {
  const fallback = () => ({ type: 'fallback-fresh', reason: 'unreadable: denied' });
  const p1 = titleHost(1, { noCheckpoint: fallback });
  await p1.c.titleContinueFlow();
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on the fallback into a fresh start');
  assert.deepEqual(p1.events, ['enter'], 'pack 1 still starts the fresh run');

  const p2 = titleHost(2, { noCheckpoint: fallback });
  await p2.c.titleContinueFlow();
  assert.deepEqual(p2.notices, ['불러오기 실패: unreadable: denied'], 'pack 2 still announces the fallback');
  assert.deepEqual(p2.events, ['enter'], 'pack 2 still starts the fresh run');
});

test('no-checkpoint refresh writes no status sentence in pack 1, keeps it in pack 2', async () => {
  const refresh = () => ({ type: 'refresh', reason: 'new-checkpoint' });
  const p1 = titleHost(1, { noCheckpoint: refresh });
  await p1.c.titleContinueFlow();
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on the title refresh');
  assert.deepEqual(p1.events, ['rebuild'], 'pack 1 still rebuilds the title list');

  const p2 = titleHost(2, { noCheckpoint: refresh });
  await p2.c.titleContinueFlow();
  assert.deepEqual(p2.notices, ['저장 데이터가 변경되어 목록을 새로고침합니다.'], 'pack 2 still announces the refresh');
  assert.deepEqual(p2.events, ['rebuild'], 'pack 2 still rebuilds the title list');
});

test('checkpoint refresh writes no status sentence in pack 1, keeps it in pack 2', async () => {
  const refresh = () => ({ type: 'refresh' });
  const checkpoint = { slot: 'manual:0' };
  const p1 = titleHost(1, { checkpoint, checkpointDecision: refresh });
  await p1.c.titleContinueFlow();
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on the checkpoint refresh');
  assert.deepEqual(p1.events, ['rebuild'], 'pack 1 still rebuilds the title list');

  const p2 = titleHost(2, { checkpoint, checkpointDecision: refresh });
  await p2.c.titleContinueFlow();
  assert.deepEqual(p2.notices, ['저장 데이터가 변경되어 목록을 새로고침합니다.'], 'pack 2 still announces the refresh');
  assert.deepEqual(p2.events, ['rebuild'], 'pack 2 still rebuilds the title list');
});

// ---------------------------------------------- native title continue
function nativeContinueHost(pack, decision) {
  const notices = [];
  const events = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    fingerprint: 'fp',
    titlePaintBusy: false, paintOwner: { busy: () => false },
    lastTick: 900, TITLE_CADENCE_MS: 50,
    nextTickAnchor: (anchor, now) => now,
    pendingNativeTitleContinue: { slot: 'manual:0', checkpoint: { slot: 'manual:0' } },
    nativeTitleContinueOwnsInput: () => true,
    decideCheckpointContinue: () => decision,
    localStorage: { getItem: () => null },
    buildTitleMenu: () => events.push('rebuild'),
    refreshTitleMount: noop, showFrameError: () => events.push('frame-error'),
    notify: (message) => notices.push(String(message)),
    console: { error: noop },
  });
  loadFunctions(c, ['processNativeTitleContinue']);
  return { c, notices, events };
}

test('native title-continue refresh writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = nativeContinueHost(1, { type: 'refresh', reason: 'changed' });
  p1.c.processNativeTitleContinue(1000);
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on the refresh');
  assert.deepEqual(p1.events, ['rebuild'], 'pack 1 still rebuilds the title list');

  const p2 = nativeContinueHost(2, { type: 'refresh', reason: 'changed' });
  p2.c.processNativeTitleContinue(1000);
  assert.deepEqual(p2.notices, ['저장 데이터가 변경되어 목록을 새로고침합니다.'], 'pack 2 still announces the refresh');
  assert.deepEqual(p2.events, ['rebuild'], 'pack 2 still rebuilds the title list');
});

// ------------------------------------------------- transfer cancel
function escapeHost(pack) {
  const notices = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    transferDraft: { slot: 0 },
    session: { gamePack: { id: pack } },
    nativeMenu: { isOpen: () => false },
    lastPanelSig: 'old',
    notify: (message) => notices.push(String(message)),
    syncChrome: noop,
    isRoomIdle: () => true,
  });
  loadFunctions(c, ['escapeArming', 'cancelTransfer']);
  return { c, notices };
}

test('Escape during the transfer picker writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = escapeHost(1);
  p1.c.escapeArming();
  assert.equal(p1.c.transferDraft, null, 'pack 1 still cancels the picker');
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on the cancel');

  const p2 = escapeHost(2);
  p2.c.escapeArming();
  assert.equal(p2.c.transferDraft, null, 'pack 2 still cancels the picker');
  assert.deepEqual(p2.notices, ['전달을 취소했습니다.'], 'pack 2 still announces the cancel');
});

// --------------------------------------------------- panel choice
function choiceHost(pack) {
  const messages = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    session: { gamePack: { id: pack } },
    runAction: (_label, thunk) => thunk(1),
    answerChoice: noop,
    afterResume: (_token, message) => messages.push(message),
  });
  loadFunctions(c, ['chooseOption']);
  return { c, messages };
}

test('panel-choice answer writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = choiceHost(1);
  p1.c.chooseOption(0);
  assert.deepEqual(p1.messages, [null], 'pack 1 passes no sentence to the resume');

  const p2 = choiceHost(2);
  p2.c.chooseOption(0);
  assert.deepEqual(p2.messages, ['선택을 반영했습니다.'], 'pack 2 still announces the answer');
});
