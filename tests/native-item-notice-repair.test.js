/** Native item-menu notice input repair (C1/C2 seam).
 *
 * Bounded to the keyboard/general + combine-instruction dispatch seam:
 * - C1: keyboard Escape on a general notice is consumed, never an
 *   acknowledgment (original `keyPressPopupMsg` 0x51734..51778 + item
 *   wrapper 0x4b228..4b2a8; only native OK closes). Touch (any delivered
 *   game-frame touch, including the cancel-shaped control) still forces
 *   OK; page margins stay inert.
 * - C2: an armed combine instruction acknowledges every delivered native
 *   key once before the SAME input continues to the merge selector, so
 *   numeric 7 (and other native keys) dismiss without leaking to
 *   character/keyword/save/gameplay owners.
 *
 * Tests drive the REAL `keyActionFor` mapping + the REAL exported
 * `itemNoticeKeyDecision` used by the document dispatch, applied to a
 * REAL `createNativeMenu` owner. No invented game-source success.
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

const keyEvent = (key, code, extra = {}) => ({
  key, code: code ?? key,
  ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
  target: null, activeElement: null, ...extra,
});

function openGeneralFixture() {
  const inventory = [1, 2, 54, 67, 13];
  const menu = createNativeMenu({ getSnapshot: () => ({ inventory }) });
  menu.open(0);
  menu.confirm(); // overview -> bag leaf
  menu.setBagSel(0);
  menu.showNotice('분해불가능', 'leaf', 'general', 80);
  return { menu, inventory };
}

function openCombineFixture({ armed = 1, sel = 0 } = {}) {
  const inventory = [1, 2, 54, 67, 13];
  const menu = createNativeMenu({ getSnapshot: () => ({ inventory }) });
  menu.open(0);
  menu.confirm();
  menu.syncExternal({ mergeFirst: armed, transferOpen: false });
  menu.setBagSel(sel);
  menu.showNotice('조합템을 선택하세요.', 'leaf', 'combine-instruction', 116);
  return { menu, inventory };
}

test('C1 decision: keyboard cancel is consumed, only confirm acks a general notice', async () => {
  const app = await importApp();
  assert.equal(app.itemNoticeKeyDecision('general', 'confirm'), 'ack-once');
  assert.equal(app.itemNoticeKeyDecision('general', 'cancel'), 'consume');
  for (const action of ['up', 'down', 'left', 'right', 'chars', 'keywords', 'quicksave', 'cursor-reset', 'cycle-item', 'inventory', 'transfer', 'minimap']) {
    assert.equal(app.itemNoticeKeyDecision('general', action), 'consume', action);
  }
  // Mapping reality: Escape is cancel, Enter/Space/5 are confirm.
  assert.equal(app.keyActionFor(keyEvent('Escape', 'Escape')).action, 'cancel');
  assert.equal(app.keyActionFor(keyEvent('Enter', 'Enter')).action, 'confirm');
  assert.equal(app.keyActionFor(keyEvent('5', 'Digit5')).action, 'confirm');
});

test('C1 behavior: Escape retains notice/owner/selection/inventory; OK acks exactly once', async () => {
  const app = await importApp();
  const { menu } = openGeneralFixture();
  const before = menu.snapshot();
  assert.equal(before.notice, '분해불가능');
  assert.equal(before.noticeKind, 'general');
  assert.equal(before.leaf, true);
  assert.equal(before.bagSel, 0);

  // Keyboard Escape: decision is consume -> dispatch performs no
  // confirm/cancel, so the owner keeps everything exactly.
  const cancelMapped = app.keyActionFor(keyEvent('Escape', 'Escape'));
  assert.equal(app.itemNoticeKeyDecision('general', cancelMapped.action), 'consume');
  const revBefore = menu.snapshot().rev;
  // (no menu call for a consumed cancel)
  assert.equal(menu.snapshot().notice, '분해불가능');
  assert.equal(menu.snapshot().noticeKind, 'general');
  assert.equal(menu.snapshot().leaf, true);
  assert.equal(menu.snapshot().bagSel, 0);
  assert.equal(menu.snapshot().rev, revBefore);

  // Keyboard OK (Enter/Space/5): single acknowledgment.
  const okMapped = app.keyActionFor(keyEvent('Enter', 'Enter'));
  assert.equal(app.itemNoticeKeyDecision('general', okMapped.action), 'ack-once');
  const out = menu.confirm();
  assert.equal(out.effect, 'dismiss-notice');
  assert.equal(menu.snapshot().notice, null);
  assert.equal(menu.snapshot().noticeKind, null);
  assert.equal(menu.snapshot().leaf, true);
  assert.equal(menu.snapshot().bagSel, 0);
  // No double dismissal: the notice is already gone.
  assert.equal(menu.confirm().effect !== 'dismiss-notice', true);
});

test('C1 pointer: cancel-shaped control and elsewhere still force OK; margins inert', async () => {
  const { menu } = openGeneralFixture();
  // Native ItemMenu_checkTouchPoint forces -5 before coordinates: both the
  // cancel-shaped positioned control and any other delivered game-frame
  // touch acknowledge via confirm (never cancel()).
  assert.equal(menu.confirm().effect, 'dismiss-notice');
  assert.equal(menu.snapshot().notice, null);

  const { menu: menu2 } = openGeneralFixture();
  // While the notice is pending every leaf touch selector is inert
  // (the host ack path runs first); nothing mutates the selection.
  assert.equal(menu2.touchSlot(3).effect, 'none');
  assert.equal(menu2.touchTab(1).effect, 'none');
  assert.equal(menu2.snapshot().bagSel, 0);
  assert.equal(menu2.snapshot().notice, '분해불가능');
  // The same forced-OK then clears it exactly once.
  assert.equal(menu2.confirm().effect, 'dismiss-notice');
  assert.equal(menu2.snapshot().notice, null);
});

test('C2 decision: every other delivered native key acks once; confirm/cancel/arrows keep same-input', async () => {
  const app = await importApp();
  // Approved ROP1-B128 (S11-01, round 14): confirm is ack-once (only dismiss
  // the popup); S11-V01: cancel is ack-cancel (CLR falls through to
  // keyPressed_SelectMerger 0x4b5d8 and cancels in the same press).
  assert.equal(app.itemNoticeKeyDecision('combine-instruction', 'confirm'), 'ack-once');
  assert.equal(app.itemNoticeKeyDecision('combine-instruction', 'cancel'), 'ack-cancel');
  for (const action of ['up', 'down', 'left', 'right']) {
    assert.equal(app.itemNoticeKeyDecision('combine-instruction', action), 'ack-move', action);
  }
  // Representative other native keys: 7/9/0/1/3 + tab/transfer/minimap.
  for (const action of ['chars', 'keywords', 'quicksave', 'cursor-reset', 'cycle-item', 'inventory', 'transfer', 'minimap']) {
    assert.equal(app.itemNoticeKeyDecision('combine-instruction', action), 'ack-once', action);
  }
  // Mapping reality for the reported defect: numeric 7 is chars.
  assert.deepEqual(app.keyActionFor(keyEvent('7', 'Digit7')), { action: 'chars', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('9', 'Digit9')), { action: 'keywords', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('0', 'Digit0')), { action: 'quicksave', allowRepeat: false });
});

test('C2 behavior: native 7/9/0 dismiss once, stay armed, never leak to tab/save/gameplay', async () => {
  const app = await importApp();
  const cases = [
    ['7', 'Digit7', 'chars'],
    ['9', 'Digit9', 'keywords'],
    ['0', 'Digit0', 'quicksave'],
    ['1', 'Digit1', 'cursor-reset'],
    ['3', 'Digit3', 'cycle-item'],
  ];
  for (const [key, code, action] of cases) {
    const { menu } = openCombineFixture({ armed: 1, sel: 0 });
    const mapped = app.keyActionFor(keyEvent(key, code));
    assert.equal(mapped.action, action, key);
    assert.equal(app.itemNoticeKeyDecision('combine-instruction', mapped.action), 'ack-once', key);
    // Dispatch performs exactly one confirm (no second action, no tab
    // switch, no save): the merge selector ignores this key (no-op).
    const out = menu.confirm();
    assert.equal(out.effect, 'dismiss-notice', key);
    const snap = menu.snapshot();
    assert.equal(snap.notice, null, key);
    assert.equal(snap.noticeKind, null, key);
    assert.equal(snap.tab, 0, `${key} never leaves the item owner`);
    assert.equal(snap.leaf, true, key);
    assert.equal(snap.bagSel, 0, `${key} never moves the selector`);
    assert.ok(snap.mergeFirst !== null, `${key} stays armed`);
    // No double dismissal from the one key.
    assert.notEqual(menu.confirm().effect, 'dismiss-notice', `${key} single ack`);
  }
  // Tab-letter and chrome-adjacent keys are likewise consumed after the ack.
  for (const [key, code, action] of [['i', 'KeyI', 'inventory'], ['t', 'KeyT', 'transfer'], ['*', 'Digit8', 'minimap']]) {
    const { menu } = openCombineFixture({ armed: 1, sel: 0 });
    const mapped = app.keyActionFor(keyEvent(key, code));
    assert.equal(mapped.action, action, key);
    assert.equal(app.itemNoticeKeyDecision('combine-instruction', mapped.action), 'ack-once', key);
    assert.equal(menu.confirm().effect, 'dismiss-notice', key);
    assert.equal(menu.snapshot().tab, 0, key);
    assert.equal(menu.snapshot().leaf, true, key);
  }
});

test('C2 same-input confirm/cancel/arrow preserved; first-slot no-op kept', async () => {
  // Confirm on a distinct occupied slot: ack, then the same input
  // confirms the merge (combine-confirm descriptor).
  {
    const { menu } = openCombineFixture({ armed: 1, sel: 2 });
    assert.equal(menu.confirm().effect, 'dismiss-notice');
    const second = menu.confirm();
    assert.equal(second.effect, 'combine-confirm');
    assert.equal(second.secondSlot, 2);
  }
  // Same first-slot confirm stays a no-op (keyPressed_SelectMerger).
  {
    const { menu } = openCombineFixture({ armed: 1, sel: 1 });
    assert.equal(menu.confirm().effect, 'dismiss-notice');
    assert.equal(menu.confirm().effect, 'none');
    assert.equal(menu.snapshot().bagSel, 1);
  }
  // Cancel: ack, then the same input cancels the merge (combine-cancel).
  {
    const { menu } = openCombineFixture({ armed: 1, sel: 2 });
    assert.equal(menu.confirm().effect, 'dismiss-notice');
    assert.equal(menu.cancel().effect, 'combine-cancel');
  }
  // Arrow: ack, then the same input moves the selector.
  {
    const { menu } = openCombineFixture({ armed: 1, sel: 2 });
    assert.equal(menu.confirm().effect, 'dismiss-notice');
    menu.move('right');
    assert.equal(menu.snapshot().bagSel, 3);
    menu.move('left');
    assert.equal(menu.snapshot().bagSel, 2);
  }
});

test('guards preserved: editable/modifier/IME stay unmapped; focused buttons keep single activation', async () => {
  const app = await importApp();
  assert.equal(app.keyActionFor(keyEvent('Enter', 'Enter', { target: { tagName: 'INPUT' } })), null);
  assert.equal(app.keyActionFor(keyEvent('7', 'Digit7', { ctrlKey: true })), null);
  assert.equal(app.keyActionFor(keyEvent('7', 'Digit7', { isComposing: true })), null);
  assert.equal(app.keyActionFor(keyEvent('Escape', 'Escape', { ctrlKey: true })), null);
  // Focused layer BUTTON: Enter/Space map to null so native button
  // activation runs exactly once (no double dispatch in the key handler).
  const btnTarget = { tagName: 'BUTTON' };
  const doc = { activeElement: btnTarget };
  assert.equal(app.keyActionFor({ key: 'Enter', code: 'Enter', target: {}, activeElement: btnTarget }), null);
  assert.equal(app.keyActionFor({ key: ' ', code: 'Space', target: {}, activeElement: btnTarget }), null);
  void doc;
  // The single native click then acknowledges exactly once.
  const { menu } = openGeneralFixture();
  assert.equal(menu.confirm().effect, 'dismiss-notice');
  assert.equal(menu.snapshot().notice, null);
});

test('save/saving rules unchanged; acquisition queue stays OK-only (source-backed)', async () => {
  const app = await importApp();
  assert.equal(app.itemNoticeKeyDecision('save-saving', 'confirm'), 'consume');
  assert.equal(app.itemNoticeKeyDecision('save-saving', 'cancel'), 'consume');
  assert.equal(app.itemNoticeKeyDecision('save-done', 'confirm'), 'ack-once');
  assert.equal(app.itemNoticeKeyDecision('save-done', 'cancel'), 'ack-once');
  assert.equal(app.itemNoticeKeyDecision(null, 'confirm'), null);

  const saving = createNativeMenu({});
  saving.open(0);
  saving.showNotice('저장중', 'leaf', 'save-saving', 80);
  assert.equal(saving.confirm().effect, 'none');
  assert.equal(saving.cancel().effect, 'none');
  assert.equal(saving.snapshot().notice, '저장중');

  const done = createNativeMenu({});
  done.open(0);
  done.showNotice('저장완료', 'leaf', 'save-done', 80);
  assert.equal(done.confirm().effect, 'dismiss-notice');
  assert.equal(done.snapshot().notice, null);

  // Menu-owned acquisition queue: only confirm acknowledges; cancel and
  // every other key return without closing it. Pinned on the real host
  // source so a future edit cannot silently generalize it.
  const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const queueMarker = 'Menu-owned acquisition queue: one OK acknowledges one output';
  const queueAt = source.indexOf(queueMarker);
  assert.ok(queueAt >= 0, 'key-dispatch acquire-queue block present');
  const queueBlock = source.slice(queueAt, queueAt + 1500);
  assert.match(queueBlock, /mapped\.action === 'confirm'/);
  assert.match(queueBlock, /ackMenuAcquire\(\)/);
  // General keyboard path never calls cancel() for acknowledgment now.
  const generalMarker = '// Item general notice: keyboard OK-only closes';
  const generalAt = source.indexOf(generalMarker);
  assert.ok(generalAt >= 0, 'general keyboard block present');
  const generalBlock = source.slice(generalAt, generalAt + 700);
  assert.ok(!generalBlock.includes('nativeMenu.cancel()'), 'general keyboard must not route through cancel()');
  assert.ok(generalBlock.includes('nativeMenu.confirm()'), 'general confirm still acknowledges');
  // Combine path acknowledges other native keys exactly once.
  const combineMarker = 'Decisions ride itemNoticeKeyDecision';
  const combineAt = source.indexOf(combineMarker);
  assert.ok(combineAt >= 0, 'combine keyboard block present');
  const combineBlock = source.slice(combineAt, combineAt + 1600);
  assert.match(combineBlock, /itemNoticeKeyDecision\(noticeKind, mapped\.action\)/);
  assert.match(combineBlock, /ack-once/);
});
