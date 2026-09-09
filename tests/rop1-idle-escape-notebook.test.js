/** CI-01: Pack-1 room-idle Escape/CLR opens notebook tab 0 like the original.
 *
 * Native GameFrame_KeyProcess case 0 (key -16) @0x3d7cc arms 0x3d8f4:
 * TimerPause(1), PlaytimePause(1), then GMenuFrame_OnMsgGameMenu with tab 0
 * and NO arming check, so an armed use tuple survives. Executes the real
 * `escapeArming` source (espree-extracted from `src/app.js`, same sandbox
 * technique as escape-queue-race.test.js) against real idle GameSessions.
 *
 * Pack-1 idle Escape with no transfer draft must take the queued menu path
 * (openNativeMenu(0)); the draft keeps nested-cancel priority; busy rooms
 * refuse; packs 2..6 keep the queued disarm path byte-for-byte.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import { parse } from 'espree';
import { GameSession } from '../src/game/vm.js';
import { GameHaltError } from '../src/game/vm.js';
import { OpeningHaltError } from '../src/game/opening.js';
import { clearUse, isRoomIdle } from '../src/game/player-actions.js';
import { insertItem } from '../src/game/state.js';

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));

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
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`drive: unexpected ${snap.wait}`);
    } else session.tick();
  }
}

function freshIdleSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  return session;
}

function plainIdleSession() {
  const session = freshIdleSession();
  // Approved ROP1-B129: fresh session starts at [-1, -1, -1]; clearUse keeps it empty.
  clearUse(session);
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1]);
  return session;
}

function coldIdleSession() {
  const session = freshIdleSession();
  // Approved ROP1-B129: fresh session starts at [-1, -1, -1].
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1]);
  return session;
}

function zeroArmedSession() {
  const session = plainIdleSession();
  insertItem(session.game, 0);
  session.selectUseSlot(0);
  session.selectUseChar(0);
  assert.deepEqual(session.snapshot().useData, [0, 0, 0]);
  return session;
}

function retainedSession() {
  const session = plainIdleSession();
  insertItem(session.game, 42);
  insertItem(session.game, 43);
  session.selectUseSlot(1);
  session.selectUseChar(0);
  assert.deepEqual(session.snapshot().useData, [43, 1, 0]);
  return session;
}

/** Present a real session as pack 2 to the extracted host code only: the
 * pack gate reads { id: 2 } while every method stays bound to the real
 * pack-1 session, so VM internals behave exactly as constructed. */
function asPack2(session) {
  return new Proxy(session, {
    get(target, prop) {
      if (prop === 'gamePack') return { id: 2 };
      const value = Reflect.get(target, prop);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

function extractedEscapeFunctions() {
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const names = new Set([
    'hasRetainedUseTuple',
    'escapeCancelDecision',
    'escapeArming',
    'cancelTransfer',
    'runAction',
  ]);
  const parts = [];
  for (const node of ast.body) {
    if (node.type === 'FunctionDeclaration' && names.has(node.id.name)) {
      parts.push(source.slice(...node.range));
    } else if (
      node.type === 'ExportNamedDeclaration'
      && node.declaration?.type === 'FunctionDeclaration'
      && names.has(node.declaration.id.name)
    ) {
      parts.push(source.slice(...node.declaration.range));
    }
  }
  assert.equal(parts.length, 5, `expected 5 extracted functions, got ${parts.length}`);
  return parts.join('\n');
}

const functions = extractedEscapeFunctions();

function sandbox(session, { paintBusy = false } = {}) {
  const calls = [];
  let busy = paintBusy;
  const ctx = {
    screen: 'game',
    session,
    halt: null,
    mg: null,
    paused: false,
    transferDraft: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    useCursorArmed: false,
    lastPanelSig: 'old',
    lastSnap: null,
    request: 7,
    pendingActions: [],
    paintOwner: { busy: () => busy },
    minimapController: { isOpen: () => false },
    // Terminal/quicksave/title-return owners stay shut for every case here.
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    quickSaveOwnsInput: () => false,
    nativeTitleReturnOwnsInput: () => false,
    // Notebook ownership read by the extracted runAction/cancelTransfer:
    // the menu stays shut for every escape case here.
    nativeMenu: { isOpen: () => false, snapshot: () => ({ epoch: 0, rev: 0 }) },
    MENU_ACTION_ALLOW: new Set(['use-select', 'transfer', 'char-select', 'combine', 'disassemble']),
    isRoomIdle,
    clearUse,
    OpeningHaltError,
    GameHaltError,
    notify: (message) => calls.push(['notify', message]),
    syncChrome: () => calls.push(['sync']),
    pauseWithBoundary: () => calls.push(['boundary']),
    unlockAudio: () => calls.push(['audio']),
    // Spread into the host realm: literals built inside the vm context
    // carry its Object prototype and fail deepStrictEqual otherwise.
    openNativeMenu: (tab, opts) => { calls.push(['menu', tab, { ...opts }]); return true; },
    setBusy: (value) => { busy = value; },
  };
  vm.createContext(ctx);
  installHostInputState(ctx);
  vm.runInContext(functions, ctx);
  return {
    ctx,
    calls,
    setBusy: ctx.setBusy,
    drain: () => {
      const queued = ctx.pendingActions.splice(0);
      for (const action of queued) action.thunk(7);
      return queued.length;
    },
  };
}

function menuCalls(calls) {
  return calls.filter(([kind]) => kind === 'menu');
}

test('pack-1 idle Escape with nothing armed opens notebook tab 0 (Approved ROP1-B129 cold session)', () => {
  const session = coldIdleSession();
  const seam = sandbox(session);
  vm.runInContext('escapeArming()', seam.ctx);
  assert.deepEqual(menuCalls(seam.calls), [['menu', 0, { keyboard: true }]]);
  assert.equal(seam.ctx.pendingActions.length, 0, 'menu path queues no disarm action');
  assert.ok(!seam.calls.some(([kind]) => kind === 'notify'), 'no toast on the menu path');
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1], 'empty tuple untouched');
});

test('pack-1 idle Escape with a non-empty tuple opens the menu and preserves it', () => {
  const cases = [
    ['armed', retainedSession, [43, 1, 0]],
    ['zero-armed', zeroArmedSession, [0, 0, 0]],
  ];
  for (const [label, makeSession, tuple] of cases) {
    for (const hostArmed of [null, 1]) {
      const session = makeSession();
      const seam = sandbox(session);
      seam.ctx.armedUseSlot = hostArmed;
      vm.runInContext('escapeArming()', seam.ctx);
      assert.deepEqual(menuCalls(seam.calls), [['menu', 0, { keyboard: true }]], label);
      assert.deepEqual(session.snapshot().useData, tuple, `${label}: VM tuple preserved`);
      assert.equal(seam.ctx.armedUseSlot, hostArmed, `${label}: host armed slot preserved`);
      assert.ok(!seam.calls.some(([kind, message]) => kind === 'notify' && message === '선택을 해제했습니다.'), label);
    }
  }
});

test('pack-1 Escape while a transfer draft is open cancels the draft only', () => {
  const session = retainedSession();
  const seam = sandbox(session);
  seam.ctx.transferDraft = { slot: 0 };
  vm.runInContext('escapeArming()', seam.ctx);
  assert.deepEqual(menuCalls(seam.calls), [], 'draft owns the key: no menu');
  assert.deepEqual(seam.ctx.transferDraft, null, 'owning chooser cancelled');
  // S06-sweep extra: CharSelMenu_KeyPressed 0x2fbb8..0x2fbd4 cancel shows
  // no text, so pack 1 posts no port-only sentence (the menu-path cancel
  // was silenced by S12-02 at 12950); packs 2-6 keep it (see the
  // asPack2 seam tests).
  assert.ok(!seam.calls.some(([kind]) => kind === 'notify'), 'pack-1 draft cancel announces nothing');
  assert.deepEqual(session.snapshot().useData, [43, 1, 0], 'draft cancel keeps tuple');
});

test('pack-1 Escape while the room is busy opens no menu and clears nothing', () => {
  const session = plainIdleSession();
  const seam = sandbox(session);
  const liveSnapshot = session.snapshot.bind(session);
  session.snapshot = () => ({ ...liveSnapshot(), wait: 'dialogue' });
  try {
    vm.runInContext('escapeArming()', seam.ctx);
  } finally {
    session.snapshot = liveSnapshot;
  }
  assert.deepEqual(menuCalls(seam.calls), [], 'busy room: no menu');
  assert.equal(seam.ctx.pendingActions.length, 0, 'busy room: nothing queued');
  assert.deepEqual(seam.calls, [], 'busy room: no handler at all');
});

test('packs 2..6 keep the queued disarm path', () => {
  const session = retainedSession();
  const seam = sandbox(asPack2(session), { paintBusy: true });
  vm.runInContext('escapeArming()', seam.ctx);
  assert.deepEqual(menuCalls(seam.calls), [], 'older packs never take the menu path');
  assert.equal(seam.ctx.pendingActions.length, 1, 'disarm still queues during paint');
  seam.setBusy(false);
  assert.equal(seam.drain(), 1);
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1], 'queued disarm still clears');
  assert.ok(seam.calls.some(([kind, message]) => kind === 'notify' && message === '선택을 해제했습니다.'));
});
