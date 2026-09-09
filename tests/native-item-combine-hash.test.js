/** C2 raw native '#' ingress for the armed combine instruction.
 *
 * The prior repair classified only mapped actions, but `keyActionFor`
 * deliberately leaves '#' unmapped while ASCII35 is a delivered native
 * keypad key: the state2 wrapper (0x4b228..4b2a8) closes the instruction
 * for it before the merge selector ignores it. These tests drive the
 * REAL exported `combineInstructionHashKeyRoute` used by the document
 * dispatch BEFORE its mapped-null loss, applied to a REAL
 * `createNativeMenu` owner. No invented game-source success.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createNativeMenu } from '../src/ui/native-menu.js';

const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const memoryStorage = () => {
  const data = new Map();
  return {
    data,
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
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {}); // park boot; pure helpers need no boot
  globalThis.localStorage = memoryStorage();
  return import('../src/app.js');
}

const bodyTarget = () => ({ tagName: 'BODY' });
const canvasTarget = () => ({ tagName: 'CANVAS' });
const focusedNoticeTarget = () => ({ tagName: 'BUTTON' });
const hashEvent = (target, extra = {}) => ({
  key: '#', code: 'Digit3',
  ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
  defaultPrevented: false, repeat: false, target, activeElement: target,
  ...extra,
});

function openCombineFixture({ armed = 0, sel = 0 } = {}) {
  const inventory = [1, 2];
  const menu = createNativeMenu({ getSnapshot: () => ({ inventory }) });
  menu.open(0);
  menu.confirm();
  menu.syncExternal({ mergeFirst: armed, transferOpen: false });
  menu.setBagSel(sel);
  menu.showNotice('조합템을 선택하세요.', 'leaf', 'combine-instruction', 116);
  return menu;
}

test("global mapping routes '#' to skip (EventMgr_KeyPressed 0x379ac..0x379c4)", async () => {
  const app = await importApp();
  // '#' maps by event.key only (never Digit3 item-cycle); Numpad3 same.
  assert.deepEqual(app.keyActionFor(hashEvent(bodyTarget())), { action: 'skip', allowRepeat: false });
  assert.deepEqual(app.keyActionFor({ ...hashEvent(bodyTarget()), code: 'Numpad3' }), { action: 'skip', allowRepeat: false });
  // The mapped skip action still single-acks the armed combine
  // instruction (state2 wrapper 0x4b228..4b2a8 closes the instruction for
  // every delivered native key): 'ack-once' -> exactly one dismiss.
  assert.equal(app.itemNoticeKeyDecision('combine-instruction', 'skip'), 'ack-once');
  const menu = openCombineFixture({ armed: 0, sel: 0 });
  assert.equal(menu.snapshot().noticeKind, 'combine-instruction');
  assert.equal(menu.confirm().effect, 'dismiss-notice');
  assert.equal(menu.snapshot().notice, null);
  assert.notEqual(menu.confirm().effect, 'dismiss-notice', 'single ack only');
  // The narrow route exists on the new source (absent before this repair).
  assert.equal(typeof app.combineInstructionHashKeyRoute, 'function');
});

test("BODY/canvas and focused-notice '#' ack the armed instruction exactly once", async () => {
  const app = await importApp();
  for (const target of [bodyTarget(), canvasTarget(), focusedNoticeTarget()]) {
    const menu = openCombineFixture({ armed: 0, sel: 0 });
    const before = menu.snapshot();
    assert.equal(before.noticeKind, 'combine-instruction');
    const decision = app.combineInstructionHashKeyRoute(hashEvent(target), {
      noticeKind: menu.snapshot().noticeKind,
      acquireQueued: false,
      minimapOpen: false,
    });
    assert.equal(decision, 'ack', `target ${target.tagName}`);
    // The adapter performs the single confirm: notice clears, merge stays
    // armed, owner/selection retained, no second action from the one key.
    assert.equal(menu.confirm().effect, 'dismiss-notice');
    const after = menu.snapshot();
    assert.equal(after.notice, null);
    assert.equal(after.noticeKind, null);
    assert.equal(after.tab, 0);
    assert.equal(after.leaf, true);
    assert.equal(after.bagSel, 0);
    assert.equal(after.mergeFirst, 0);
    assert.notEqual(menu.confirm().effect, 'dismiss-notice', 'single ack only');
  }
});

test('wrong view never acks: general/save/none stay null', async () => {
  const app = await importApp();
  const ev = hashEvent(bodyTarget());
  assert.equal(app.combineInstructionHashKeyRoute(ev, { noticeKind: 'general' }), null);
  assert.equal(app.combineInstructionHashKeyRoute(ev, { noticeKind: 'save-saving' }), null);
  assert.equal(app.combineInstructionHashKeyRoute(ev, { noticeKind: 'save-done' }), null);
  assert.equal(app.combineInstructionHashKeyRoute(ev, { noticeKind: null }), null);
  // A real general-notice owner is therefore retained by '#'.
  const menu = createNativeMenu({ getSnapshot: () => ({ inventory: [1, 2] }) });
  menu.open(0);
  menu.confirm();
  menu.showNotice('분해불가능', 'leaf', 'general', 80);
  assert.equal(app.combineInstructionHashKeyRoute(ev, { noticeKind: menu.snapshot().noticeKind }), null);
  assert.equal(menu.snapshot().notice, '분해불가능');
});

test('acquisition queue and minimap keep priority over raw hash', async () => {
  const app = await importApp();
  const menu = openCombineFixture({ armed: 0, sel: 0 });
  const ev = hashEvent(bodyTarget());
  const ctx = { noticeKind: menu.snapshot().noticeKind };
  assert.equal(app.combineInstructionHashKeyRoute(ev, { ...ctx, acquireQueued: true }), null);
  assert.equal(app.combineInstructionHashKeyRoute(ev, { ...ctx, minimapOpen: true }), null);
  // Gated out, the owner is untouched.
  assert.equal(menu.snapshot().notice, '조합템을 선택하세요.');
});

test('guards preserved: modified/editable/composing/repeat/defaultPrevented never ack', async () => {
  const app = await importApp();
  const menu = openCombineFixture({ armed: 0, sel: 0 });
  const ctx = { noticeKind: menu.snapshot().noticeKind };
  // S05-02 (fix round 2): dispatchKeyEvent (DEX 0x3d574) never reads meta
  // state, so an AltGr (Ctrl+Alt) or Option (Alt) '#' is the phone # key
  // and acks; Ctrl-only and Meta chords stay host-owned. Alt+NumpadSubtract
  // (key '-') is not '#' and must not ack; plain NumpadSubtract still acks.
  assert.equal(app.combineInstructionHashKeyRoute(hashEvent(bodyTarget(), { altKey: true }), ctx), 'ack');
  assert.equal(app.combineInstructionHashKeyRoute(hashEvent(bodyTarget(), { ctrlKey: true, altKey: true }), ctx), 'ack');
  const altSub = { ...hashEvent(bodyTarget(), { altKey: true }), key: '-', code: 'NumpadSubtract' };
  const ctrlAltSub = { ...hashEvent(bodyTarget(), { ctrlKey: true, altKey: true }), key: '-', code: 'NumpadSubtract' };
  assert.equal(app.combineInstructionHashKeyRoute(altSub, ctx), null);
  assert.equal(app.combineInstructionHashKeyRoute(ctrlAltSub, ctx), null);
  assert.equal(app.combineInstructionHashKeyRoute({ ...hashEvent(bodyTarget()), key: '-', code: 'NumpadSubtract' }, ctx), 'ack');
  const negatives = [
    hashEvent(bodyTarget(), { ctrlKey: true }),
    hashEvent(bodyTarget(), { metaKey: true }),
    hashEvent(bodyTarget(), { isComposing: true }),
    hashEvent(bodyTarget(), { repeat: true }),
    hashEvent(bodyTarget(), { defaultPrevented: true }),
    hashEvent({ tagName: 'INPUT' }),
    hashEvent({ tagName: 'TEXTAREA' }),
    hashEvent({ tagName: 'SELECT' }),
    hashEvent({ tagName: 'DIV', isContentEditable: true }),
  ];
  for (const ev of negatives) {
    assert.equal(app.combineInstructionHashKeyRoute(ev, ctx), null, JSON.stringify({ key: ev.key, target: ev.target }));
  }
  assert.equal(menu.snapshot().notice, '조합템을 선택하세요.');
  // Non-hash keys never take this route, even while armed.
  for (const key of ['a', 'Enter', ' ', '5', '*', '7']) {
    assert.equal(app.combineInstructionHashKeyRoute({ ...hashEvent(bodyTarget()), key }, ctx), null, key);
  }
});

test('dispatch pins: hash route precedes mapped-null loss and acks once without leaks', async () => {
  const app = await importApp();
  void app;
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const nullReturn = source.indexOf('if (!mapped) {');
  assert.ok(nullReturn >= 0, 'unmapped guard block present');
  const routeAt = source.indexOf('combineInstructionHashKeyRoute(event,', nullReturn);
  assert.ok(routeAt > nullReturn, 'hash route lives inside the unmapped guard');
  const block = source.slice(routeAt, routeAt + 700);
  assert.match(block, /noticeKind: nativeMenu\.snapshot\(\)\.noticeKind/);
  assert.match(block, /acquireQueued: menuAcquireQueue\.length > 0/);
  assert.match(block, /minimapOpen: minimapController\.isOpen\(\)/);
  assert.match(block, /handleMenuEffect\(nativeMenu\.confirm\(\)\)/);
  // Exactly one confirm in the raw route: no second action, no cycle-item
  // fallthrough (Digit3), no tab/save/gameplay call.
  const confirms = block.match(/nativeMenu\.confirm\(\)/g) ?? [];
  assert.equal(confirms.length, 1, 'raw hash performs exactly one acknowledgment');
  assert.ok(!block.includes('cycle-item'), 'no item-cycle leak');
  assert.ok(!block.includes('touchTab'), 'no tab leak');
});
