/** Retained-selection Escape: actual-host decision + clearUse facade.
 *
 * Fixtures drive a real GameSession to idle and arm real use tuples; they
 * are regression scaffolding, not gameplay proof. Covers the genuine
 * blocker shape (retained useData [43,1,0] with host armed fields null),
 * the ordinary armed case, the empty no-op, busy-wait gating, and
 * transfer-cancel priority. Route oracle and mini-return behavior are
 * unchanged: only explicit Escape clears, via clearUse.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import {
  clearUse,
  isRoomIdle,
  resetUseActor,
} from '../src/game/player-actions.js';
import { insertItem } from '../src/game/state.js';

const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
async function importApp() {
  const canvas = stubCanvas();
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {}); // park boot silently
  return import('../src/app.js');
}
const { escapeCancelDecision, hasRetainedUseTuple } = await importApp();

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

function idleSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  return session;
}

test('tuple predicate: only [-1,-1,-1] is empty', () => {
  assert.equal(hasRetainedUseTuple([-1, -1, -1]), false);
  assert.equal(hasRetainedUseTuple([43, 1, 0]), true);
  assert.equal(hasRetainedUseTuple([1, 0, -1]), true);
  assert.equal(hasRetainedUseTuple([-1, -1, 0]), true);
  assert.equal(hasRetainedUseTuple(null), false);
  assert.equal(hasRetainedUseTuple([0, 0]), false);
});

test('retained tuple with null host fields is Escape-clearable and clears via facade', () => {
  const session = idleSession();
  insertItem(session.game, 42);
  insertItem(session.game, 43);
  session.selectUseSlot(1);
  session.selectUseChar(0);
  assert.deepEqual(session.snapshot().useData, [43, 1, 0]);
  // Blocker shape: host transient fields were cleared by item dispatch,
  // the native VM tuple legitimately remains.
  const decision = escapeCancelDecision({
    transferOpen: false,
    idle: isRoomIdle(session.snapshot()),
    armedUseSlot: null,
    armedCombineSlot: null,
    useData: session.snapshot().useData,
  });
  assert.equal(decision, 'clear');
  clearUse(session);
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1]);
});

test('ordinary armed host slot is Escape-clearable', () => {
  const session = idleSession();
  insertItem(session.game, 5);
  session.selectUseSlot(0);
  const snap = session.snapshot();
  assert.ok(isRoomIdle(snap));
  assert.equal(escapeCancelDecision({
    transferOpen: false,
    idle: true,
    armedUseSlot: 0,
    armedCombineSlot: null,
    useData: snap.useData,
  }), 'clear');
  clearUse(session);
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1]);
});

test('empty selection is an Escape no-op', () => {
  const session = idleSession();
  session.clearUseData();
  assert.deepEqual(session.snapshot().useData, [-1, -1, -1]);
  assert.equal(escapeCancelDecision({
    transferOpen: false,
    idle: true,
    armedUseSlot: null,
    armedCombineSlot: null,
    useData: session.snapshot().useData,
  }), null);
});

test('busy waits gate Escape even with a retained tuple', () => {
  for (const idle of [false]) {
    assert.equal(escapeCancelDecision({
      transferOpen: false, idle, armedUseSlot: null, armedCombineSlot: null, useData: [43, 1, 0],
    }), null);
    assert.equal(escapeCancelDecision({
      transferOpen: false, idle, armedUseSlot: 1, armedCombineSlot: null, useData: [43, 1, 0],
    }), null);
  }
  // Key-1 actor reset is a separate path: it keeps type/slot, unlike Escape.
  const session = idleSession();
  insertItem(session.game, 43);
  session.selectUseSlot(0);
  session.selectUseChar(2);
  resetUseActor(session);
  assert.deepEqual(session.snapshot().useData, [43, 0, -1]);
});

test('transfer draft keeps nested-cancel priority over any tuple', () => {
  assert.equal(escapeCancelDecision({
    transferOpen: true, idle: true, armedUseSlot: null, armedCombineSlot: null, useData: [43, 1, 0],
  }), 'transfer-cancel');
  assert.equal(escapeCancelDecision({
    transferOpen: true, idle: false, armedUseSlot: 1, armedCombineSlot: null, useData: [43, 1, 0],
  }), 'transfer-cancel');
});
