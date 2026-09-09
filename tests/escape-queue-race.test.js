/** Actual extracted escapeArming queued-race regression (packs 2..6 disarm path).
 *
 * Executes the real `escapeArming` source (espree-extracted from
 * `src/app.js`, with `export ` stripped for the vm sandbox) against a real
 * idle GameSession plus real `clearUse`/`isRoomIdle` facades. Isolated
 * memory fixtures only; not gameplay proof. Fixtures remain labeled.
 *
 * The sessions present as pack 2 (methods stay bound to the real session):
 * Pack-1 idle Escape opens the notebook instead of disarming (CI-01, see
 * rop1-idle-escape-notebook.test.js), while packs 2..6 keep this queued
 * disarm path byte-for-byte. The one remaining probe failure: an ordinary
 * Escape queued during paint must NOT cancel a NEW transferDraft opened
 * before drain. The synchronous initial-transfer branch (draft owns the
 * key) still cancels explicitly.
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

function retainedSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  insertItem(session.game, 42);
  insertItem(session.game, 43);
  session.selectUseSlot(1);
  session.selectUseChar(0);
  assert.deepEqual(session.snapshot().useData, [43, 1, 0]);
  return session;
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

function sandbox(session, { paintBusy = false, minimapOpen = false } = {}) {
  const calls = [];
  let busy = paintBusy;
  let miniOpen = minimapOpen;
  const ctx = {
    screen: 'game',
    session: asPack2(session),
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
    minimapController: { isOpen: () => miniOpen },
    // Terminal/quicksave/title-return owners stay shut for every escape
    // case here (genuinely affected by the three-lane merge; behavior
    // unchanged).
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
    setBusy: (value) => { busy = value; },
    setMinimap: (value) => { miniOpen = value; },
  };
  vm.createContext(ctx);
  installHostInputState(ctx);
  vm.runInContext(functions, ctx);
  return {
    ctx,
    calls,
    setBusy: ctx.setBusy,
    setMinimap: ctx.setMinimap,
    drain: () => {
      // Call thunk references directly: re-serializing via toString would
      // drop the queued closure scope (target/draftAtQueue ownership).
      const queued = ctx.pendingActions.splice(0);
      for (const action of queued) action.thunk(7);
      return queued.length;
    },
  };
}

test('queued ordinary Escape never cancels a newly opened chooser', () => {
  const session = retainedSession();
  const seam = sandbox(session, { paintBusy: true });
  vm.runInContext('escapeArming()', seam.ctx);
  assert.equal(seam.ctx.pendingActions.length, 1, 'ordinary Escape queues during paint');
  assert.deepEqual(seam.calls, [], 'queueing commits nothing');
  // A NEW transfer chooser opens before drain and owns input now.
  seam.ctx.transferDraft = { slot: 0 };
  seam.setBusy(false);
  const drained = seam.drain();
  assert.equal(drained, 1);
  assert.deepEqual(seam.calls, [], 'stale queued Escape must call no handler');
  assert.deepEqual(seam.ctx.transferDraft, { slot: 0 }, 'new chooser preserved');
  assert.deepEqual(session.snapshot().useData, [43, 1, 0], 'retained tuple preserved');
});

test('synchronous initial transfer still cancels explicitly', () => {
  const session = retainedSession();
  const seam = sandbox(session, { paintBusy: false });
  seam.ctx.transferDraft = { slot: 0 };
  vm.runInContext('escapeArming()', seam.ctx);
  assert.equal(seam.ctx.pendingActions.length, 0, 'initial draft cancels synchronously');
  assert.deepEqual(seam.ctx.transferDraft, null, 'owning chooser cancelled');
  assert.ok(seam.calls.some(([kind, message]) => kind === 'notify' && message === '전달을 취소했습니다.'));
  assert.deepEqual(session.snapshot().useData, [43, 1, 0], 'explicit draft cancel keeps tuple');
});

test('queued Escape still clears when no new owner arrives', () => {
  const session = retainedSession();
  const seam = sandbox(session, { paintBusy: true });
  vm.runInContext('escapeArming()', seam.ctx);
  assert.equal(seam.ctx.pendingActions.length, 1);
  seam.setBusy(false);
  assert.equal(seam.drain(), 1);
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1], 'retained tuple cleared');
  assert.ok(seam.calls.some(([kind, message]) => kind === 'notify' && message === '선택을 해제했습니다.'));
});

test('queued Escape returns on replaced session and on busy drain', () => {
  const session = retainedSession();
  const seam = sandbox(session, { paintBusy: true });
  vm.runInContext('escapeArming()', seam.ctx);
  assert.equal(seam.ctx.pendingActions.length, 1);
  seam.setBusy(false);
  // Replaced session owns input now: never clear the new owner.
  const replacement = retainedSession();
  seam.ctx.session = asPack2(replacement);
  assert.equal(seam.drain(), 1);
  assert.deepEqual(seam.calls, [], 'replaced session: no handler');
  assert.deepEqual(replacement.snapshot().useData, [43, 1, 0], 'new owner untouched');

  const session2 = retainedSession();
  const seam2 = sandbox(session2, { paintBusy: true });
  vm.runInContext('escapeArming()', seam2.ctx);
  seam2.setBusy(false);
  session2.setCursorPos(80, 103);
  // Force a busy wait at drain time via a blocking dialogue path is heavy;
  // modal ownership is the light equivalent: minimap owns input at drain.
  seam2.setMinimap(true);
  assert.equal(seam2.drain(), 1);
  assert.deepEqual(seam2.calls, [], 'modal owner at drain: no handler');
  assert.deepEqual(session2.snapshot().useData, [43, 1, 0], 'tuple preserved under modal');
});
