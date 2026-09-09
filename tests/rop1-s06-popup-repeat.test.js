import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { isOrdinaryPopupAckEvent } from '../src/ui/native-acquisition.js';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

function host(pack, type) {
  const acks = [];
  const snap = { error: null, wait: 'popup', popup: { type }, queue: [] };
  const c = vm.createContext({
    GAME_PACK: { id: pack }, document: { activeElement: null }, screen: 'game',
    session: { gamePack: { id: pack }, snapshot: () => snap }, lastSnap: snap,
    halt: null, paused: false, mg: null, pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false, terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, menuAcquireQueue: [],
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    isOrdinaryPopupAckEvent, keyContextAllows: () => false, isRoomIdle: () => false,
    transferDraft: null, unlockAudio() {}, dismissPopupOfType: value => acks.push(value),
  });
  vm.runInContext(['keyActionFor', 'isEditableKeyTarget'].map(name => fnSource(name)).join('\n'), c);
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`, c);
  return { acks, send(key, repeat, extras = {}) {
    keydown({ key, code: key === '#' ? 'Digit3' : key, repeat,
      target: null, cancelable: true, preventDefault() {}, ...extras });
  } };
}

// onHandleEvent 0x56974..0x56990 dispatches every delivered key-down,
// ignoring repeat count. EventMgr_KeyPressed 0x379a4..0x379e4 accepts
// raw -2 (after textbox ownership ends) and 35 for ordinary popups.
for (const type of [0, 1, 2]) {
  for (const key of ['ArrowDown', '#']) {
    test(`S06-08 ${key} acknowledges popup ${type} on every delivered repeat`, () => {
      const h = host(1, type);
      for (const repeat of [false, true, true]) h.send(key, repeat);
      assert.deepEqual(h.acks, [type, type, type]);
    });
  }
}

test('S06-08 repeats preserve editable/modifier/IME guards and other-pack behavior', () => {
  for (const extras of [{ ctrlKey: true }, { metaKey: true },
    { isComposing: true }, { target: { tagName: 'INPUT' } }, { target: { isContentEditable: true } }]) {
    const h = host(1, 0);
    h.send('#', true, extras);
    assert.deepEqual(h.acks, [], JSON.stringify(extras));
  }
  // S05-02: an AltGr (Ctrl+Alt) or Option (Alt) '#' is the phone # key
  // (dispatchKeyEvent 0x3d574 / toWipiKey 0x3d634) and acknowledges.
  for (const extras of [{ altKey: true }, { ctrlKey: true, altKey: true }]) {
    const h = host(1, 0);
    h.send('#', true, extras);
    assert.deepEqual(h.acks, [0], JSON.stringify(extras));
  }
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = host(pack, 0);
    h.send('#', true);
    assert.deepEqual(h.acks, []);
    h.send('#', false);
    assert.deepEqual(h.acks, [0]);
  }
});
