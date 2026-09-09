import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createNativeMenu } from '../src/ui/native-menu.js';
import * as quick from '../src/ui/native-quicksave.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

function host(kind, { pack = 1, focused = false, phase = quick.QUICKSAVE_PHASE_DONE } = {}) {
  const menu = createNativeMenu({ getSnapshot: () => ({ inventory: [1, 2] }) });
  if (kind !== 'quicksave') {
    menu.open(0); menu.confirm();
    if (kind === 'combine-instruction') menu.syncExternal({ mergeFirst: 0, transferOpen: false });
    if (kind !== 'acquisition') menu.showNotice('notice', 'leaf', kind, 80);
  }
  const target = focused ? { tagName: 'BUTTON', isConnected: true } : null;
  const snap = { error: null, wait: null, queue: [], mapId: 1 };
  const acks = [], effects = [];
  const c = vm.createContext({ ...quick,
    GAME_PACK: { id: pack }, document: { activeElement: target },
    session: { gamePack: { id: pack }, snapshot: () => snap }, lastSnap: snap,
    screen: 'game', halt: null, paused: false, mg: null, secondary: null,
    transferDraft: null, request: 7, gate: { isCurrent: token => token === 7 },
    pack1InputLive: () => true, nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    nativeMenu: menu, nativeMenuLayer: { querySelector: () => target },
    minimapController: { isOpen: () => false }, menuAcquireQueue: kind === 'acquisition' ? [{ itemId: 1 }] : [],
    quickSaveState: kind === 'quicksave' ? { phase, nativePack1: pack === 1 } : null,
    frameErrorOwnsGameplay: () => false, keyContextAllows: () => true,
    isPhoneKeyEvent,
    isOrdinaryPopupAckEvent: () => false, isRoomIdle: () => false,
    isNativeActivatableTarget: value => value?.tagName === 'BUTTON',
    handleMenuEffect: effect => effects.push(effect),
    ackMenuAcquire: () => { acks.push('acquisition'); c.menuAcquireQueue = []; },
    ackQuickSave: () => { acks.push('quicksave'); c.quickSaveState = null; },
    unlockAudio() {}, lastPanelSig: null, syncChrome() {}, requestMenuPaint() {},
  });
  vm.runInContext(['keyActionFor', 'isEditableKeyTarget', 'isAcquisitionConfirmEvent',
    'itemMenuOwnsPoint', 'ackFocusedItemNoticeEnter', 'ackFocusedCombineInstructionEnter',
    'quickSaveOwnsInput', 'quickSavePhase', 'combineInstructionHashKeyRoute',
    'itemNoticeKeyDecision'].map(name => fnSource(name)).join('\n'), c);
  c.isEditingTarget = c.isEditableKeyTarget;
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`, c);
  return { c, menu, acks, effects, send(key, repeat = true, extras = {}) {
    keydown({ key, code: /^\d$/.test(key) ? `Digit${key}` : key === ' ' ? 'Space' : key,
      repeat, target, cancelable: true, preventDefault() { this.defaultPrevented = true; }, ...extras });
  } };
}

// ItemMenu_KeyPressed 0x4b228 calls keyPressPopupMsg 0x51734 for each
// delivered key. General notices accept raw -5/53, and menu acquisition
// 0x4b2ac..0x4b2cc accepts the same OKs, without a repeat gate.
for (const kind of ['general', 'acquisition']) {
  for (const key of ['Enter', ' ', '5']) {
    test(`S06-09 repeated ${JSON.stringify(key)} acknowledges ${kind}`, () => {
      const h = host(kind); h.send(key);
      if (kind === 'general') assert.equal(h.menu.snapshot().noticeKind, null);
      else assert.deepEqual(h.acks, ['acquisition']);
    });
  }
  test(`S06-09 repeated cancel does not acknowledge ${kind}`, () => {
    const h = host(kind); h.send('Escape');
    if (kind === 'general') assert.equal(h.menu.snapshot().noticeKind, 'general');
    assert.deepEqual(h.acks, []);
  });
}

// ItemMenu_KeyPressed state2 forces -5 at 0x4b25c..0x4b260, then sends
// the original key to the merge selector. QuikSave_KeyPressed state1
// 0x5b73c..0x5b754 restores GameFrame and forces -5 for ANY delivered key.
for (const kind of ['combine-instruction', 'quicksave']) {
  for (const key of ['Enter', ' ', '5', 'Escape', '#', 'ArrowDown', '7', '0']) {
    test(`S06-09 repeated ${JSON.stringify(key)} acknowledges ${kind}`, () => {
      const h = host(kind); h.send(key);
      if (kind === 'quicksave') assert.deepEqual(h.acks, ['quicksave']);
      else assert.equal(h.menu.snapshot().noticeKind, null);
    });
  }
}

// Approved ROP1-B128 (S11-01, round 14): the APK's state2 wrapper
// ItemMenu_KeyPressed 0x4b25c..0x4b260 forces -5 for the combine
// instruction and then sends the same key on to keyPressed_SelectMerger,
// selecting slot 0 immediately. The port correction acknowledges the
// instruction exactly once and leaves the merge selection to the next
// input, so both focused notices now produce one acknowledgment effect.
for (const kind of ['general', 'combine-instruction']) {
  test(`S06-09 focused ${kind} OK receives repeated Enter exactly once`, () => {
    const h = host(kind, { focused: true });
    h.send('Enter');
    assert.equal(h.menu.snapshot().noticeKind, null);
    assert.equal(h.effects.length, 1, `${kind}: the focused Enter produces one effect`);
    assert.equal(h.effects[0]?.effect, 'dismiss-notice',
      `${kind}: the single effect is the acknowledgement`);
    assert.equal(h.effects.filter(effect => effect?.effect === 'combine-confirm').length, 0,
      `${kind}: no merge selection runs while dismissing`);
  });
}

test('S06-09 saving phases, editor/modifier guards and other packs remain unchanged', () => {
  for (const phase of [quick.QUICKSAVE_PHASE_SAVING_OPEN, quick.QUICKSAVE_PHASE_SAVING_WRITE]) {
    for (const key of ['Enter', '5', 'Escape', '#']) {
      const h = host('quicksave', { phase }); h.send(key);
      assert.deepEqual(h.acks, []);
    }
  }
  for (const kind of ['general', 'combine-instruction', 'quicksave']) {
    for (const extras of [{ ctrlKey: true }, { isComposing: true }, { target: { tagName: 'INPUT' } }]) {
      const h = host(kind); h.send('5', true, extras);
      assert.deepEqual(h.acks, []);
      if (kind !== 'quicksave') assert.equal(h.menu.snapshot().noticeKind, kind);
    }
  }
  for (const pack of [2, 3, 4, 5, 6]) {
    for (const kind of ['general', 'combine-instruction', 'quicksave', 'acquisition']) {
      const h = host(kind, { pack }); h.send('Enter');
      assert.deepEqual(h.acks, []);
      if (kind !== 'quicksave' && kind !== 'acquisition') assert.equal(h.menu.snapshot().noticeKind, kind);
    }
  }
});

// MainActivity.dispatchKeyEvent 0x3d574 queues only a key whose toWipiKey
// 0x3d634 result is nonzero; ItemMenu_KeyPressed 0x4b228 closes an armed
// combine instruction through keyPressPopupMsg(-5) 0x4b25c for such a key.
// The browser I/T/C aliases have no Android phone code, so the APK never
// delivers them and they must not acknowledge the notice.
test("S05-10 browser tab aliases do not acknowledge the armed combine instruction", () => {
  for (const [key, code] of [["i", "KeyI"], ["t", "KeyT"], ["c", "KeyC"]]) {
    const h = host("combine-instruction");
    h.send(key, false, { code });
    assert.equal(h.menu.snapshot().noticeKind, "combine-instruction", `${key} leaves the instruction armed`);
    assert.equal(h.menu.snapshot().notice, "notice");
    assert.deepEqual(h.effects.filter(effect => effect?.effect === "dismiss-notice"), []);
  }
  // Forwarded phone keys still close it exactly once.
  for (const [key, code] of [["5", "Digit5"], ["Enter", "Enter"], ["7", "Digit7"], ["#", "Digit3"]]) {
    const h = host("combine-instruction");
    h.send(key, false, { code });
    assert.equal(h.menu.snapshot().noticeKind, null, `${key} acknowledges`);
  }
});
