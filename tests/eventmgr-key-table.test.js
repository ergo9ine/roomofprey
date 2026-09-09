/** PKG-C EventMgr key table: '#' skip mapping, ArrowDown routing inputs,
 * minimap idle gate.
 *
 * Native basis: EventMgr_KeyPressed 0x378fc (0x379ac..0x379c4 '#' sets
 * _bSkipEvent; 0x379a4..0x379a8 -2 like OK; 0x379d0..0x379fc OK/-2 zeroes
 * _scriptDelay; 0x37914..0x37920 ignore-everything while skipping),
 * GameFrame_KeyProcess 0x3d784 table 0x3d8b4 -> 0x3da00 ('*' minimap,
 * GameFrame owner only), MiniMap_KeyPressed 0x566d4 (close always).
 * Tests drive the REAL exported app.js seams (no source-string checks).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

const stubCanvas = () => ({
  width: 240, height: 400, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {},
  addEventListener() {}, querySelector: () => null,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const memoryStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};

async function importApp() {
  const canvas = stubCanvas();
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    querySelector: () => null,
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
    activeElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {}); // park boot; helpers need no boot
  globalThis.localStorage = memoryStorage();
  return import('../src/app.js');
}

const keyEvent = (key, code, extra = {}) => ({
  key, code, ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
  target: null, activeElement: null, ...extra,
});
const idleSnap = () => ({ error: null, wait: null, queue: [], skipping: false, popup: null, select: null });
const eventSnap = (wait, extra = {}) => ({
  error: null, wait, queue: [{ id: 1, pc: 0, length: 1 }], skipping: false, popup: null, select: null, ...extra,
});

test("R06 keyActionFor maps '#' (never Digit3) to skip", async () => {
  const app = await importApp();
  // Shift+3 reports key '#' on code Digit3: native EventMgr skip key.
  assert.deepEqual(app.keyActionFor(keyEvent('#', 'Digit3')), { action: 'skip', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('#', 'Numpad3')), { action: 'skip', allowRepeat: false });
  // Plain Digit3 without shift stays item-cycle (never Digit3 confusion).
  assert.deepEqual(app.keyActionFor(keyEvent('3', 'Digit3')), { action: 'cycle-item', allowRepeat: false });
  // '*' minimap mapping is unchanged.
  assert.deepEqual(app.keyActionFor(keyEvent('*', 'Digit8')), { action: 'minimap', allowRepeat: false });
});

test('R06 skip entry predicate: non-select, non-popup event waits only', async () => {
  const app = await importApp();
  assert.equal(app.skipEntryAllows(eventSnap('dialogue')), true);
  assert.equal(app.skipEntryAllows(eventSnap('delay')), true);
  assert.equal(app.skipEntryAllows(eventSnap('animation')), true);
  assert.equal(app.skipEntryAllows(eventSnap('fade')), true);
  assert.equal(app.skipEntryAllows(eventSnap('camera')), true);
  assert.equal(app.skipEntryAllows(eventSnap('title')), true);
  // Select/popup keep their own routes; terminal waits never skip.
  assert.equal(app.skipEntryAllows(eventSnap('select', { select: { id: 1 } })), false);
  assert.equal(app.skipEntryAllows(eventSnap('popup', { popup: { type: 2 } })), false);
  assert.equal(app.skipEntryAllows(eventSnap('minigame')), false);
  assert.equal(app.skipEntryAllows(eventSnap('gameover')), false);
  assert.equal(app.skipEntryAllows(eventSnap('credits')), false);
  // Room idle never skips; held skip never re-enters; errors never enter.
  assert.equal(app.skipEntryAllows(idleSnap()), false);
  assert.equal(app.skipEntryAllows(eventSnap('dialogue', { skipping: true })), false);
  assert.equal(app.skipEntryAllows({ error: new Error('halt'), wait: 'dialogue', queue: [] }), false);
  assert.equal(app.skipEntryAllows(null), false);
});

test('R33 ArrowDown stays mapped to down (Digit2/Numpad2 down, Digit8/Numpad8 up)', async () => {
  const app = await importApp();
  assert.deepEqual(app.keyActionFor(keyEvent('ArrowDown', 'ArrowDown')), { action: 'down', allowRepeat: true });
  assert.deepEqual(app.keyActionFor(keyEvent('ArrowUp', 'ArrowUp')), { action: 'up', allowRepeat: true });
  // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
  // Browser digit '2' maps to down; digit '8' maps to up.
  assert.deepEqual(app.keyActionFor(keyEvent('2', 'Digit2')), { action: 'down', allowRepeat: true });
  assert.deepEqual(app.keyActionFor(keyEvent('2', 'Numpad2')), { action: 'down', allowRepeat: true });
  assert.deepEqual(app.keyActionFor(keyEvent('8', 'Digit8')), { action: 'up', allowRepeat: true });
  assert.deepEqual(app.keyActionFor(keyEvent('8', 'Numpad8')), { action: 'up', allowRepeat: true });
});

test('R34 minimap toggle decision: open needs room idle, close always allowed', async () => {
  const app = await importApp();
  // Ordinary room-idle context opens through the shared entry.
  assert.equal(app.minimapToggleDecision({ inGame: true, idle: true }), true);
  // Dialogue and other event waits stay unopenable (GameFrame-only '*':
  // EventMgr_KeyPressed never matches 0x2a), matching the idle-gated
  // touch *MAP path.
  assert.equal(app.minimapToggleDecision({ inGame: true, idle: false }), false);
  assert.equal(app.minimapToggleDecision({ inGame: true }), false);
  // Close stays always allowed, even over modals (MiniMap_KeyPressed 0x566d4).
  assert.equal(app.minimapToggleDecision({ inGame: true, minimapOpen: true, idle: false }), true);
  assert.equal(
    app.minimapToggleDecision({ inGame: true, minimapOpen: true, transferOpen: true, selecting: true }),
    true,
  );
  // Non-game/minigame never open; chooser/choice selection still block.
  assert.equal(app.minimapToggleDecision({ inGame: false, idle: true }), false);
  assert.equal(app.minimapToggleDecision({ inGame: true, hasMg: true, idle: true }), false);
  assert.equal(app.minimapToggleDecision({ inGame: true, idle: true, transferOpen: true }), false);
  assert.equal(app.minimapToggleDecision({ inGame: true, idle: true, selecting: true }), false);
});

test('skip context: selecting/transfer owners never see the skip action', async () => {
  const app = await importApp();
  assert.equal(app.keyContextAllows('skip', { selecting: true }), false);
  assert.equal(app.keyContextAllows('skip', { transferOpen: true }), false);
  assert.equal(app.keyContextAllows('skip', {}), true);
});
