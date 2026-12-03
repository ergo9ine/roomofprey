// Consolidated unit suite (1 source file): tests/unit/rop1/rop1-item-menu-render-input.test.js
import { resolve as __suiteResolve } from 'node:path';
import { describeNativeMenuDraw } from '../../../src/render/native-menu.js';
import { createNativeMenu, inCancel, inOverviewContent, menuQueueEntryValid, overviewTabAt, popupAt, resolveMenuAction, slotAt } from '../../../src/ui/native-menu.js';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { installHostInputState } from '../../helpers/host-input-source.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');

// Production ItemMenu helpers and model under explicit recording doubles.
// Covers input ordering and paint ownership, not whole-game or pixel parity.

const root = resolve(__TESTS_DIR, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const hostSource = extractHostFunctions(source, [
  'createPaintOwner', 'runAction', 'takeOwnedAction', 'runItemMenuEffectAction',
  'handleMenuEffect', 'applyMenuUseSlot', 'closeNativeMenu', 'clearMenuDrafts',
  'requestMenuPaint', 'stampMenuPaintIdentity', 'itemMenuOwnsPoint',
  'queueItemMenuPoint', 'itemMenuRenderPoint', 'itemMenuAcquireAfterPoint',
  'charSelRenderPoint', 'charSelOwnsPoint',
  'handleNativeMenuPointer', 'commitMenuComposition',
  'ackFocusedItemNoticeEnter', 'isEditableKeyTarget',
]).source;
const noop = () => {};
const plain = value => JSON.parse(JSON.stringify(value));

function make({ popup = false, popupSel = 0 } = {}) {
  const c = vm.createContext({});
  const trace = [], notices = [], attrs = {};
  const session = { gamePack: { id: 1 }, useData: null,
    snapshot: () => ({ mapId: 22, inventory: [13, 4], wait: null }) };
  const menu = createNativeMenu({ getSnapshot: () => c.session.snapshot(),
    allowIngredientReselect: () => c.session.gamePack?.id === 1,
    getTransferRecipients: () => [{ row: 0, profile: 1 }], transferDraft: () => c.transferDraft });
  Object.assign(c, { session, nativeMenu: menu, request: 1, screen: 'game',
    halt: false, paused: false, mg: null, secondary: null, transferDraft: null,
    pendingItemMenuPoint: null, admittedItemMenuRender: null, pendingActions: [],
    pendingCharSelPoint: null, admittedCharSelRender: null,
    armedUseSlot: null, armedCombineSlot: null, useCursorArmed: false,
    menuAcquireQueue: [], menuAcquireGen: 0, menuRepaintWanted: null,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    nativeMenuLayer: { setAttribute: (key, value) => { attrs[key] = value; },
      querySelector: selector => selector === 'button[data-menu-action="notice-ok"]' ? c.noticeControl : null },
    document: { activeElement: null }, noticeControl: null,
    lastSnap: session.snapshot(), lastPanelSig: null, catalogs: null,
    GAME_PACK: { id: 1 }, MENU_ACTION_ALLOW: new Set(['use-select', 'transfer', 'char-select', 'combine', 'disassemble']),
    gate: { isCurrent: token => token === c.request }, minimapController: { isOpen: () => false },
    nativeTitleReturnOwnsInput: () => false, quickSaveOwnsInput: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    OpeningHaltError: class extends Error {}, GameHaltError: class extends Error {},
    notify: text => notices.push(text), syncChrome: noop,
    pauseWithBoundary: error => { throw error; },
    closeSecondary: () => { c.secondary = null; }, retireAcquireMount: noop,
    focusCanvas: noop, isRoomIdle: () => true, audioOwner: { markNativeRoomReturn: noop },
    timerRun: { running: false, remainingMs: 12345 }, lastMenuTick: 1000,
    MENU_CADENCE_MS: 50, gameTickMs: 55, Date: { now: () => 1000 },
    pickUseSlot: (owner, slot) => { owner.useData = ['use', slot]; trace.push({ event: 'use', slot }); },
    inspectItem: (_owner, slot) => ({ name: `item${slot}` }),
    openTransferSlot: (owner, slot) => { owner.useData = ['transfer', slot, -1]; trace.push({ event: 'transfer', slot }); },
    menuUiText: (_id, fallback) => fallback, menuTransferDisabled: () => false,
    resolveMenuAction, menuQueueEntryValid, slotAt, popupAt, inCancel, overviewTabAt, inOverviewContent,
    describeNativeMenuDraw,
    paintNativeMenu: (_renderer, ops, _assets, _texts, opts) => trace.push({ event: 'paint', part: opts.part ?? 'all', ops }),
    commitSecondaryRenderPoint: point => assert.equal(point, null),
    renderer: { invalidate: () => trace.push({ event: 'invalidate' }),
      present: () => trace.push({ event: 'present' }) },
  });
  installHostInputState(c);
  vm.runInContext(hostSource, c);
  c.paintOwner = c.createPaintOwner();
  menu.open(0); menu.confirm();
  if (popup) { menu.confirm(); if (popupSel !== 0) menu.touchPopup(popupSel); }
  const prepared = () => {
    const snap = menu.snapshot();
    return { epoch: snap.epoch, rev: snap.rev, tab: snap.tab,
      acquireGen: c.menuAcquireGen, acquireHead: null, acquire: null,
      secondary: c.secondary, notice: null, ops: describeNativeMenuDraw(snap, session.snapshot(), null),
      assets: {}, texts: {} };
  };
  const commit = (plan = prepared(), scheduled = true) => {
    assert.equal(c.paintOwner.begin(c.request), true);
    try { return c.commitMenuComposition(plan, c.request, scheduled); }
    finally { c.paintOwner.finish(c.request); }
  };
  return { c, menu, session, trace, notices, attrs, prepared, commit };
}

test('queued point waits for the scheduled commit and is consumed once', () => {
  const h = make(), plan = h.prepared();
  assert.equal(h.c.queueItemMenuPoint({ x: 90, y: 133 }), true); // slot1
  assert.equal(h.menu.snapshot().bagSel, 0);
  assert.equal(h.trace.length, 0, 'input alone neither paints nor selects');
  assert.equal(h.commit(plan, false), 'painted');
  assert.equal(h.menu.snapshot().bagSel, 0);
  assert.equal(h.c.pendingItemMenuPoint.x, 90, 'incidental commit cannot spend the point');
  h.trace.length = 0;
  assert.equal(h.commit(plan), 'painted');
  assert.equal(h.menu.snapshot().bagSel, 1);
  assert.equal(h.menu.snapshot().popupOpen, false);
  assert.equal(h.c.pendingItemMenuPoint, null);
  assert.equal(h.c.admittedItemMenuRender, null);
  assert.equal(h.c.menuPaintIdentity.rev, h.menu.snapshot().rev);
  assert.equal(h.commit(), 'painted');
  assert.equal(h.menu.snapshot().popupOpen, false, 'later Render does not turn selection into a second tap');
});

test('Approved ROP1-B20 (S06-07): negative X is overwriteable and X=0 locks even an outside hit', () => {
  const negative = make();
  negative.c.queueItemMenuPoint({ x: -8, y: 133 });
  negative.c.queueItemMenuPoint({ x: 10, y: 10 });
  negative.c.queueItemMenuPoint({ x: 90, y: 133 });
  assert.equal(negative.c.pendingItemMenuPoint.x, 10);
  assert.equal(negative.c.pendingItemMenuPoint.y, 10);
  assert.equal(negative.commit(), 'painted');
  assert.equal(negative.menu.snapshot().bagSel, 0, 'outside first positive point prevents later valid-slot selection');
  assert.equal(negative.c.pendingItemMenuPoint, null);
  const locked = make();
  locked.c.queueItemMenuPoint({ x: 0, y: 133 });
  locked.c.queueItemMenuPoint({ x: 10, y: 10 });
  locked.c.queueItemMenuPoint({ x: 90, y: 133 });
  assert.equal(locked.c.pendingItemMenuPoint.x, 0);
  assert.equal(locked.c.pendingItemMenuPoint.y, 133);
  assert.equal(locked.commit(), 'painted');
  assert.equal(locked.menu.snapshot().bagSel, 0, 'the locked X=0 point prevents later valid-slot selection');
  assert.equal(locked.c.pendingItemMenuPoint, null);
  const idleNegative = make(); idleNegative.c.queueItemMenuPoint({ x: -8, y: 133 });
  assert.equal(idleNegative.commit(), 'painted');
  assert.equal(idleNegative.c.pendingItemMenuPoint.x, -8, 'negative X is not a consumable touch');
  const idleZero = make(); idleZero.c.queueItemMenuPoint({ x: 0, y: 133 });
  assert.equal(idleZero.commit(), 'painted');
  assert.equal(idleZero.c.pendingItemMenuPoint, null, 'zero X is consumable, even with no matching hit');
});

test('queued slot touch then Enter opens the current slot popup before Render; old revision is stale', () => {
  const h = make(), old = h.prepared();
  h.c.queueItemMenuPoint({ x: 90, y: 133 });
  h.c.handleMenuEffect(h.menu.confirm()); // app Enter seam
  assert.equal(h.menu.snapshot().bagSel, 0);
  assert.equal(h.menu.snapshot().popupOpen, true);
  assert.equal(h.trace.length, 0);
  assert.equal(h.commit(old), 'stale');
  assert.equal(h.trace.length, 0, 'old preflight paints nothing and stamps no receipt');
  assert.equal(h.c.menuPaintIdentity.seq, 0);
  assert.equal(h.c.pendingItemMenuPoint.x, 90);
  assert.equal(h.commit(), 'painted');
  assert.equal(h.menu.snapshot().bagSel, 0);
  assert.equal(h.menu.snapshot().popupOpen, true, 'stored bag-coordinate is interpreted by the now-live popup');
  assert.equal(h.c.pendingItemMenuPoint, null);
});

test('keyboard selection precedes the queued point: same-slot touch opens its popup at Render', () => {
  const h = make(), old = h.prepared();
  h.c.queueItemMenuPoint({ x: 90, y: 133 });
  h.menu.move('right'); h.c.requestMenuPaint(h.c.request); // app arrow seam
  assert.equal(h.menu.snapshot().bagSel, 1);
  assert.equal(h.menu.snapshot().popupOpen, false);
  assert.equal(h.commit(old), 'stale');
  assert.equal(h.commit(), 'painted');
  assert.equal(h.menu.snapshot().bagSel, 1);
  assert.equal(h.menu.snapshot().popupOpen, true, 'point confirms the keyboard-selected slot, rather than only selecting it');
});

test('admitted USE executes once inside its busy Render and the retiring picture cannot certify GameFrame', () => {
  const h = make({ popup: true }), old = h.prepared();
  h.c.queueItemMenuPoint({ x: 98, y: 190 });
  assert.equal(h.commit(old), 'painted');
  assert.deepEqual(h.trace.filter(x => x.event === 'use'), [{ event: 'use', slot: 0 }]);
  assert.ok(h.trace.findIndex(x => x.event === 'use') < h.trace.findIndex(x => x.event === 'present'));
  assert.equal(h.c.pendingActions.length, 0, 'admitted Render effect must not wait for a later generic drain');
  assert.equal(h.menu.isOpen(), false);
  assert.deepEqual(h.session.useData, ['use', 0]);
  assert.equal(h.c.armedUseSlot, 0); assert.equal(h.c.useCursorArmed, true);
  assert.equal(h.c.pendingItemMenuPoint, null); assert.equal(h.c.admittedItemMenuRender, null);
  assert.equal(h.attrs['data-paint-epoch'], '-1');
  assert.equal(h.attrs['data-paint-rev'], '-1');
  assert.notEqual(h.c.menuPaintIdentity.epoch, h.menu.snapshot().epoch);
  assert.equal(h.commit(old), 'stale');
  assert.equal(h.trace.filter(x => x.event === 'use').length, 1);
});

test('admitted TRANSFER keeps the entered ItemMenu picture but cannot certify its new CharSel owner', () => {
  const h = make({ popup: true, popupSel: 3 }), old = h.prepared();
  h.c.queueItemMenuPoint({ x: 142, y: 208 });
  assert.equal(h.commit(old), 'painted');
  assert.deepEqual(h.trace.filter(x => x.event === 'transfer'), [{ event: 'transfer', slot: 0 }]);
  assert.deepEqual(plain(h.c.transferDraft), { slot: 0 });
  assert.deepEqual(h.session.useData, ['transfer', 0, -1]);
  assert.equal(h.c.itemMenuOwnsPoint(), false);
  assert.equal(h.c.pendingActions.length, 0);
  assert.equal(h.menu.snapshot().epoch, old.epoch, 'departure can occur without an epoch change');
  assert.notEqual(h.menu.snapshot().rev, old.rev);
  assert.equal(h.c.menuPaintIdentity.epoch, -1);
  assert.equal(h.c.menuPaintIdentity.rev, -1);
  assert.equal(h.attrs['data-paint-rev'], '-1');
  const body = h.trace.find(x => x.event === 'paint' && x.part === 'item').ops;
  assert.equal(body.leaf, true);
  assert.ok(body.draws.some(x => x.op === 'popup-frame'), 'entered callback retains its popup after transfer installation');
  assert.equal(h.commit(old), 'stale');
  assert.equal(h.trace.filter(x => x.event === 'transfer').length, 1);
});

// ItemPopupList_select 0x4b7f4..0x4b804 commits Use in the key callback.
test('keyboard USE commits during pending paint and retires its old composition', () => {
  const h = make({ popup: true }), old = h.prepared();
  h.c.queueItemMenuPoint({ x: 98, y: 190 });
  assert.equal(h.c.paintOwner.begin(1), true);
  h.c.handleMenuEffect(h.menu.confirm());
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.pendingActions.length, 0);
  assert.deepEqual(h.session.useData, ['use', 0]);
  assert.equal(h.c.paintOwner.busy(), true);
  assert.equal(h.c.commitMenuComposition(old, 1, true), 'stale');
  assert.equal(h.c.pendingItemMenuPoint, null);
  h.c.paintOwner.finish(1);
  assert.equal(h.trace.filter(x => x.event === 'use').length, 1);

  // Other deferred menu intents still use the exact epoch/revision guard.
  const stale = make({ popup: true });
  stale.c.paintOwner.begin(1);
  stale.c.runAction('use-select', () => stale.trace.push({ event: 'use' }), { menuOwned: true });
  const [staleEntry] = stale.c.pendingActions;
  assert.equal(staleEntry.menuOwned, true);
  assert.equal(staleEntry.session, stale.session);
  assert.equal(stale.c.takeOwnedAction(staleEntry), staleEntry);
  stale.menu.close(false); stale.menu.open(0); stale.menu.confirm();
  assert.equal(stale.c.takeOwnedAction(staleEntry), null, 'close/reopen cannot deliver old USE to the new bag');
  assert.equal(stale.trace.length, 0);
  assert.equal(stale.menu.isOpen(), true);
  stale.c.paintOwner.finish(1);
});

test('a lookalike Render context cannot bypass the generic busy queue or mutate the menu', () => {
  const h = make({ popup: true }); let effects = 0;
  const admitted = { request: 1, session: h.session, epoch: h.menu.snapshot().epoch };
  h.c.admittedItemMenuRender = admitted;
  h.c.paintOwner.begin(1);
  h.c.runItemMenuEffectAction('use-select', () => { effects++; }, { ...admitted });
  assert.equal(effects, 0);
  assert.equal(h.c.pendingActions.length, 0);
  assert.equal(h.menu.isOpen(), true);
  h.c.admittedItemMenuRender = null; h.c.paintOwner.finish(1);
});

function focusedNotice(h, extra = {}) {
  h.menu.showNotice('조합 취소!', 'leaf', 'general', 80);
  const target = { tagName: 'BUTTON', isConnected: true, disabled: false };
  h.c.noticeControl = target; h.c.document.activeElement = target;
  return { key: 'Enter', code: 'Enter', target, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; }, ...extra };
}

test('focused notice Enter clears logical state once before Render and retains the complete picture', () => {
  const h = make(), event = focusedNotice(h);
  h.menu.setBagSel(1);
  const old = h.prepared();
  assert.equal(h.c.ackFocusedItemNoticeEnter(event), true);
  assert.equal(event.defaultPrevented, true, 'no browser click queues a point');
  assert.equal(h.menu.snapshot().notice, null);
  assert.equal(h.menu.snapshot().noticeKind, null);
  assert.equal(h.menu.snapshot().noticeWidth, null);
  assert.equal(h.menu.snapshot().bagSel, 1);
  assert.equal(h.menu.snapshot().popupOpen, false);
  assert.equal(h.c.pendingItemMenuPoint, null);
  assert.equal(h.trace.length, 0, 'keyboard ACK neither paints nor presents');
  assert.equal(h.c.ackFocusedItemNoticeEnter(event), false, 'same prevented key cannot acknowledge twice');
  assert.equal(h.c.ackFocusedItemNoticeEnter({ ...event, defaultPrevented: false }), false,
    'retired notice control cannot confirm the uncovered item');
  assert.equal(h.commit(old), 'stale');
  assert.equal(h.trace.length, 0, 'old notice revision cannot paint after its logical ACK');
  assert.equal(h.commit(), 'painted');
  assert.equal(h.trace.filter(x => x.event === 'present').length, 1);
});

test('ordinary notice point stays queued until its scheduled Render', () => {
  const h = make(); focusedNotice(h); const old = h.prepared();
  h.c.queueItemMenuPoint({ x: 120, y: 199 });
  assert.equal(h.menu.snapshot().notice, '조합 취소!');
  assert.equal(h.trace.length, 0);
  assert.equal(h.commit(old, false), 'painted');
  assert.equal(h.menu.snapshot().notice, '조합 취소!', 'incidental paint cannot spend a point');
  assert.equal(h.c.pendingItemMenuPoint.x, 120);
  assert.equal(h.commit(old), 'painted');
  assert.equal(h.menu.snapshot().notice, null);
  assert.equal(h.c.pendingItemMenuPoint, null);
  assert.equal(h.menu.snapshot().popupOpen, false);
});

test('focused general-notice exception preserves input and current-control guards', () => {
  const ignored = [
    { defaultPrevented: true }, { ctrlKey: true }, { altKey: true },
    { metaKey: true }, { isComposing: true }, { key: ' ', code: 'Space' },
  ];
  for (const extra of ignored) {
    const h = make(), event = focusedNotice(h, extra);
    assert.equal(h.c.ackFocusedItemNoticeEnter(event), false, JSON.stringify(extra));
    assert.equal(h.menu.snapshot().notice, '조합 취소!');
    assert.equal(h.c.pendingItemMenuPoint, null);
    assert.equal(h.trace.length, 0);
  }
  for (const mutate of [
    (h, e) => { e.target.isContentEditable = true; },
    (h, e) => { e.target.isConnected = false; },
    (h, e) => { e.target.disabled = true; },
    (h) => { h.c.document.activeElement = null; },
    (h) => { h.c.noticeControl = { tagName: 'BUTTON', isConnected: true }; },
    (h) => { h.c.gate.isCurrent = () => false; },
    (h) => { h.session.gamePack.id = 2; },
    (h) => { h.c.minimapController.isOpen = () => true; },
    (h) => { h.c.menuAcquireQueue.push({}); },
  ]) {
    const h = make(), event = focusedNotice(h); mutate(h, event);
    assert.equal(h.c.ackFocusedItemNoticeEnter(event), false);
    assert.equal(h.menu.snapshot().notice, '조합 취소!');
    assert.equal(event.defaultPrevented, false);
  }
  const repeat = make(), repeated = focusedNotice(repeat, { repeat: true });
  assert.equal(repeat.c.ackFocusedItemNoticeEnter(repeated), true);
  assert.equal(repeated.defaultPrevented, true, 'repeat cannot become a browser click');
  // ItemMenu_KeyPressed 0x4b230 -> keyPressPopupMsg 0x51754..0x5176c:
  // every delivered OK closes the notice, including repeated Enter.
  assert.equal(repeat.menu.snapshot().notice, null);
  assert.equal(repeat.c.pendingItemMenuPoint, null);
  assert.equal(repeat.c.ackFocusedItemNoticeEnter({ ...repeated, defaultPrevented: false }), false);
  for (const kind of ['combine-instruction', 'save-saving', 'save-done']) {
    const h = make(), event = focusedNotice(h);
    h.menu.showNotice('other notice', 'leaf', kind, kind === 'combine-instruction' ? 116 : 80);
    assert.equal(h.c.ackFocusedItemNoticeEnter(event), false, kind);
    assert.equal(event.defaultPrevented, false);
  }
});

function focusedCombine(h, extra = {}) {
  // C-03 reproducer: slots 0+1 occupied (harness snapshot inventory
  // [13,4]), COMBINE armed on slot 1 with the cursor reset to 0, the
  // combine instruction visible, and its OK button focused.
  h.c.armedCombineSlot = 1;
  h.menu.syncExternal({ mergeFirst: 1, transferOpen: false });
  h.menu.setBagSel(0);
  h.menu.showNotice('조합템을 선택하세요.', 'leaf', 'combine-instruction', 116);
  const target = { tagName: 'BUTTON', isConnected: true, disabled: false };
  h.c.noticeControl = target; h.c.document.activeElement = target;
  return { key: 'Enter', code: 'Enter', target, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; }, ...extra };
}

function withCombineEnter(h) {
  // Fails before the fix: the Pack1 focused-combine seam does not exist.
  vm.runInContext(extractHostFunctions(source,
    ['ackFocusedCombineInstructionEnter', 'setMenuAcquireQueue']).source, h.c);
  return h;
}

function stubCombineDrain(h) {
  h.c.combineItems = (sess, cats, first, second) => {
    h.trace.push({ event: 'combine', first, second });
    return { result: 99, resultName: '합성검' };
  };
  h.c.catalogs = {};
  h.c.clearMenuTuple = (owner) => { owner.useData = null; };
  h.c.syncPlacedBank = noop;
  return h;
}

test('Approved ROP1-B128 (S11-01, round 14): focused combine-instruction Enter acks instruction without dispatching merge', () => {
  const h = stubCombineDrain(withCombineEnter(make())), event = focusedCombine(h);
  assert.equal(h.c.ackFocusedCombineInstructionEnter(event), true);
  assert.equal(event.defaultPrevented, true, 'no browser click queues a point');
  assert.equal(h.menu.snapshot().notice, null, 'first confirm acks the instruction');
  assert.deepEqual(h.trace.filter(x => x.event === 'combine'), [],
    'Approved ROP1-B128: confirm only acks the instruction and does not dispatch merge');
  assert.equal(h.menu.snapshot().mergeFirst, 1, 'merge remains armed on slot 1');
  assert.equal(h.c.armedCombineSlot, 1);
  assert.deepEqual(plain(h.c.menuAcquireQueue), []);
  assert.equal(h.c.pendingItemMenuPoint, null, 'the key path never queues a touch point');
  assert.equal(h.c.ackFocusedCombineInstructionEnter({ ...event, defaultPrevented: false }), false,
    'retired notice control cannot dispatch a second merge');
  assert.equal(h.trace.filter(x => x.event === 'combine').length, 0);
});

test('focused combine-instruction exception preserves input and current-control guards', () => {
  const ignored = [
    { defaultPrevented: true }, { ctrlKey: true }, { altKey: true },
    { metaKey: true }, { isComposing: true }, { key: ' ', code: 'Space' },
  ];
  for (const extra of ignored) {
    const h = withCombineEnter(make()), event = focusedCombine(h, extra);
    assert.equal(h.c.ackFocusedCombineInstructionEnter(event), false, JSON.stringify(extra));
    assert.equal(h.menu.snapshot().notice, '조합템을 선택하세요.');
    assert.equal(h.c.pendingItemMenuPoint, null);
    assert.equal(h.trace.length, 0);
  }
  for (const mutate of [
    (h, e) => { e.target.isContentEditable = true; },
    (h, e) => { e.target.isConnected = false; },
    (h, e) => { e.target.disabled = true; },
    (h) => { h.c.document.activeElement = null; },
    (h) => { h.c.noticeControl = { tagName: 'BUTTON', isConnected: true }; },
    (h) => { h.c.gate.isCurrent = () => false; },
    (h) => { h.session.gamePack.id = 2; },
    (h) => { h.c.minimapController.isOpen = () => true; },
    (h) => { h.c.menuAcquireQueue.push({}); },
  ]) {
    const h = withCombineEnter(make()), event = focusedCombine(h); mutate(h, event);
    assert.equal(h.c.ackFocusedCombineInstructionEnter(event), false);
    assert.equal(h.menu.snapshot().notice, '조합템을 선택하세요.');
    assert.equal(event.defaultPrevented, false);
  }
  const repeat = stubCombineDrain(withCombineEnter(make())), repeated = focusedCombine(repeat, { repeat: true });
  assert.equal(repeat.c.ackFocusedCombineInstructionEnter(repeated), true);
  assert.equal(repeated.defaultPrevented, true, 'repeat cannot become a browser click');
  // Approved ROP1-B128 (S11-01, round 14): Enter only acks the notice without dispatching merge.
  assert.equal(repeat.menu.snapshot().notice, null);
  assert.deepEqual(repeat.trace.filter(x => x.event === 'combine'), []);
  assert.equal(repeat.menu.snapshot().mergeFirst, 1);
  assert.deepEqual(plain(repeat.c.menuAcquireQueue), []);
  assert.equal(repeat.c.pendingItemMenuPoint, null);
  for (const [kind, width] of [['general', 80], ['save-saving', 80], ['save-done', 80]]) {
    const h = withCombineEnter(make()), event = focusedCombine(h);
    h.menu.showNotice('other notice', 'leaf', kind, width);
    assert.equal(h.c.ackFocusedCombineInstructionEnter(event), false, kind);
    assert.equal(event.defaultPrevented, false);
  }
});

test('combine-instruction frame-center tap stays dismiss-only (faithful touch result)', () => {
  const h = stubCombineDrain(make()); focusedCombine(h); const old = h.prepared();
  h.c.setMenuAcquireQueue = (entries) => { h.c.menuAcquireQueue = entries; h.c.menuAcquireGen += 1; };
  // Genuine pointer tap on the instruction: onNoticeOk queues the
  // frame-center point; the same touch then finds no slot (bag ends
  // y=187) so no merge is attempted. Any dispatch would record trace.
  h.c.queueItemMenuPoint({ x: 120, y: 199 });
  assert.equal(h.menu.snapshot().notice, '조합템을 선택하세요.');
  assert.equal(h.commit(old), 'painted');
  assert.equal(h.menu.snapshot().notice, null);
  assert.equal(h.menu.snapshot().bagSel, 0, 'no slot under the frame center');
  assert.equal(h.menu.snapshot().mergeFirst, 1, 'merge stays armed');
  assert.equal(h.c.armedCombineSlot, 1);
  assert.equal(h.c.pendingActions.length, 0, 'no merge dispatch from a tap');
  assert.equal(h.trace.filter(x => x.event === 'combine').length, 0);
  assert.equal(h.c.pendingItemMenuPoint, null);
});
