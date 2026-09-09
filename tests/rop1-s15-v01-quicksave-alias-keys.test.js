// S15-V01: QuikSave_KeyPressed 0x5b73c..0x5b754 dismisses save step 1 for
// any key that reaches the guest. MainActivity.toWipiKey (classes.dex
// code_off 0x3d634) returns 0 for KEYCODE_I/T/C/M/F (37/48/31/41/34), and
// dispatchKeyEvent 0x3d574 insn 0x19 (if-eqz) sends those to super instead
// of queueKey. This drives the production document keydown listener.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import * as quick from '../src/ui/native-quicksave.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

function host({ pack = 1 } = {}) {
  const acks = [];
  const chrome = [];
  const c = vm.createContext({
    ...quick,
    GAME_PACK: { id: pack },
    document: { activeElement: null },
    session: { gamePack: { id: pack }, snapshot: () => ({ error: null, wait: null, mapId: 1 }) },
    lastSnap: { error: null, wait: null, mapId: 1 },
    screen: 'game', halt: null, paused: false, mg: null, secondary: null,
    request: 7, gate: { isCurrent: token => token === 7 },
    pack1InputLive: () => true, nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    nativeMenu: { isOpen: () => false, snapshot: () => ({ noticeKind: null }) },
    minimapController: { isOpen: () => false }, menuAcquireQueue: [],
    quickSaveState: { phase: quick.QUICKSAVE_PHASE_DONE, nativePack1: pack === 1 },
    frameErrorOwnsGameplay: () => false, keyContextAllows: () => true, isPhoneKeyEvent,
    isOrdinaryPopupAckEvent: () => false, isRoomIdle: () => false,
    isNativeActivatableTarget: () => false, isEditingTarget: () => false,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    ackQuickSave: () => { acks.push('quicksave'); c.quickSaveState = null; return true; },
    unlockAudio() {}, toggleSoundMuted() { chrome.push('sound'); },
    toggleFullscreen() { chrome.push('fullscreen'); },
    lastPanelSig: null, syncChrome() {}, requestMenuPaint() {},
  });
  vm.runInContext(['keyActionFor', 'isEditableKeyTarget', 'quickSaveOwnsInput', 'quickSavePhase']
    .map(name => fnSource(name)).join('\n'), c);
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'nativeConfirmRepeat')})`, c);
  return {
    c, acks, chrome,
    send(key, code, extras = {}) {
      const event = {
        key, code, repeat: false, target: { tagName: 'BODY' }, cancelable: true,
        ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; },
        ...extras,
      };
      keydown(event);
      return event;
    },
  };
}

test('S15-V01 DONE quicksave ignores browser-only aliases and keeps phone keys', () => {
  for (const [key, code] of [['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC'], ['q', 'KeyQ']]) {
    const h = host();
    h.send(key, code);
    assert.deepEqual(h.acks, [], `${key} must not acknowledge`);
    assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE, `${key} leaves the popup`);
    assert.deepEqual(h.chrome, []);
  }
  const mute = host();
  mute.send('m', 'KeyM');
  assert.deepEqual(mute.acks, [], 'M does not acknowledge');
  assert.equal(mute.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE, 'M leaves the popup');
  assert.deepEqual(mute.chrome, ['sound'], 'M still toggles mute');
  const full = host();
  full.send('f', 'KeyF');
  assert.deepEqual(full.acks, [], 'F does not acknowledge');
  assert.equal(full.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_DONE, 'F leaves the popup');
  assert.deepEqual(full.chrome, ['fullscreen'], 'F still toggles fullscreen');
  for (const [key, code] of [['Enter', 'Enter'], ['Escape', 'Escape'], ['ArrowDown', 'ArrowDown'],
    ['5', 'Digit5'], ['#', 'Digit3']]) {
    const h = host();
    h.send(key, code);
    assert.deepEqual(h.acks, ['quicksave'], `${key} acknowledges once`);
    assert.equal(h.c.quickSaveState, null, `${key} closes the popup`);
  }
});

test('S15-V01 packs 2-6 still acknowledge a mapped alias on the DONE popup', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = host({ pack });
    h.send('i', 'KeyI');
    assert.deepEqual(h.acks, ['quicksave'], `pack ${pack} keeps the alias ack`);
  }
});
