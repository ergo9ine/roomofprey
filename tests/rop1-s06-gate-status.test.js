/**
 * S06 sweep extras (pack-1 status-line sweep): the advanceInput button
 * hints, the locked new-cycle refusal and the minimap-owned ignored
 * inputs write no port-only sentence into the aria-live #status line
 * in pack 1; packs 2-6 keep theirs.
 *
 * Native (EventMgr_KeyPressed 0x378fc returns silently for the
 * select/gameover/credits waits, select 0x37940 ble to 0x37920;
 * NewGameSub_KeyPressed new-cycle bit gate 0x5a254..0x5a264 -> 0x5a15c
 * silent return; minimap-owned keys are ignored by the minimap owner):
 * none of these paths emits text.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadFunctions } from './helpers/host-input-source.js';

const noop = () => {};

// ------------------------------------------------------------------ hints
function advanceHost(pack, wait) {
  const notices = [];
  const session = {
    gamePack: { id: pack },
    snapshot: () => ({ wait, error: null, mapId: 105, select: wait === 'select' ? { id: 1 } : null, dialogue: null }),
    hasPendingNativeWaitAck: () => false,
  };
  const c = vm.createContext({
    GAME_PACK: { id: pack }, request: 1,
    session, screen: 'game', halt: null, paused: false, mg: null,
    quickSaveOwnsInput: () => false,
    nativeMenu: { isOpen: () => false },
    paintOwner: { busy: () => false },
    isRoomIdle: () => false,
    notify: (message) => notices.push(String(message)),
    runAction: () => { throw new Error('no runAction on a panel wait'); },
    syncChrome: noop,
  });
  loadFunctions(c, ['advanceInput']);
  return { c, notices };
}

const HINTS = [
  ['select', '선택지에서 직접 고르세요.'],
  ['minigame', '미니게임을 진행하세요.'],
  ['gameover', '게임 오버 확인 버튼으로 계속하세요.'],
  ['credits', '크레딧 메뉴 버튼으로 계속하세요.'],
];

test('advanceInput panel hints write no status sentence in pack 1, keep them in pack 2', () => {
  for (const [wait, sentence] of HINTS) {
    const p1 = advanceHost(1, wait);
    p1.c.advanceInput();
    assert.deepEqual(p1.notices, [], `pack 1 stays silent on the ${wait} wait`);

    const p2 = advanceHost(2, wait);
    p2.c.advanceInput();
    assert.deepEqual(p2.notices, [sentence], `pack 2 still hints on the ${wait} wait`);
  }
});

// ------------------------------------------------------------- new cycle
function newCycleHost(pack) {
  const notices = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    currentProfileSafe: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    canStartNewCycle: () => false,
    enterGame: () => { throw new Error('locked new-cycle never enters'); },
    notify: (message) => notices.push(String(message)),
  });
  loadFunctions(c, ['titleNewCycleFlow']);
  return { c, notices };
}

test('locked new-cycle writes no status sentence in pack 1, keeps it in pack 2', async () => {
  const p1 = newCycleHost(1);
  await p1.c.titleNewCycleFlow();
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing to a locked new cycle');

  const p2 = newCycleHost(2);
  await p2.c.titleNewCycleFlow();
  assert.deepEqual(p2.notices, ['2주차 시작은 엔딩 1 해금이 필요합니다.'], 'pack 2 still refuses with a sentence');
});

// ------------------------------------------------------------- minimap
function minimapHost(pack, target) {
  const notices = [];
  const session = { gamePack: { id: pack }, snapshot: () => ({ mapId: 105, wait: null }) };
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    screen: 'game', session, halt: null, mg: null,
    quickSaveOwnsInput: () => false,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => true },
    notify: (message) => notices.push(String(message)),
  });
  loadFunctions(c, [target]);
  return { c, notices };
}

test('notebook open with the minimap up writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = minimapHost(1, 'openNativeMenu');
  assert.equal(p1.c.openNativeMenu(0), false);
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing to an ignored notebook input');

  const p2 = minimapHost(2, 'openNativeMenu');
  assert.equal(p2.c.openNativeMenu(0), false);
  assert.deepEqual(p2.notices, ['미니맵을 먼저 닫으세요.'], 'pack 2 still explains the refusal');
});

test('quicksave with the minimap up writes no status sentence in pack 1, keeps it in pack 2', async () => {
  const p1 = minimapHost(1, 'requestQuickSave');
  await p1.c.requestQuickSave();
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing to an ignored quicksave input');

  const p2 = minimapHost(2, 'requestQuickSave');
  await p2.c.requestQuickSave();
  assert.deepEqual(p2.notices, ['미니맵을 먼저 닫으세요.'], 'pack 2 still explains the refusal');
});
