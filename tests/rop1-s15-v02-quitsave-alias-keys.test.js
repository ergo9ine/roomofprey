// S15-V02: QuitMenu_KeyPressed 0x5bc08 calls QuitMenu_KeyPressForSave
// 0x5ba1c first. At save step 1 (0x5ba34 cmp #1, beq 0x5ba50) it calls
// QuitMenu_Select(1) 0x5b958, which at 0x5b9fc..0x5ba08 runs
// keyPressPopupMsg(-5) and stores step 0. The key value is never read.
// MainActivity.toWipiKey 0x3d634 returns 0 for I/T/C, so those aliases
// never reach the guest. This drives the production document keydown
// listener and the real notebook confirm().
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

function host({ pack = 1 } = {}) {
  const menu = createNativeMenu({
    isPack1: () => pack === 1,
    getSnapshot: () => ({ inventory: [] }),
  });
  menu.open(4);
  menu.showNotice('저장완료', 'leaf', 'save-done', 80);
  const chrome = [];
  const effects = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    document: { activeElement: null },
    session: { gamePack: { id: pack }, snapshot: () => ({ error: null, wait: null, mapId: 1 }) },
    lastSnap: { error: null, wait: null, mapId: 1 },
    screen: 'game', halt: null, paused: false, mg: null, secondary: null,
    request: 7,
    pack1InputLive: () => true, nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    nativeMenu: menu, minimapController: { isOpen: () => false }, menuAcquireQueue: [],
    quickSaveState: null,
    frameErrorOwnsGameplay: () => false, isPhoneKeyEvent,
    isOrdinaryPopupAckEvent: () => false, isRoomIdle: () => false,
    isNativeActivatableTarget: () => false, isEditingTarget: () => false,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    handleMenuEffect: effect => effects.push(effect?.effect ?? null),
    unlockAudio() {}, toggleSoundMuted() { chrome.push('sound'); },
    toggleFullscreen() { chrome.push('fullscreen'); },
    lastPanelSig: null, syncChrome() {}, requestMenuPaint() {},
  });
  vm.runInContext(['keyActionFor', 'isEditableKeyTarget', 'isAcquisitionConfirmEvent',
    'quickSaveOwnsInput', 'quickSavePhase', 'combineInstructionHashKeyRoute',
    'itemNoticeKeyDecision'].map(name => fnSource(name)).join('\n'), c);
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'nativeConfirmRepeat')})`, c);
  return {
    c, menu, chrome, effects,
    send(key, code) {
      keydown({
        key, code, repeat: false, target: { tagName: 'BODY' }, cancelable: true,
        ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; },
      });
    },
  };
}

test('S15-V02 quit save-done ignores browser-only aliases and keeps phone keys', () => {
  for (const [key, code] of [['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC'], ['q', 'KeyQ']]) {
    const h = host();
    h.send(key, code);
    assert.equal(h.menu.snapshot().noticeKind, 'save-done', `${key} leaves the notice`);
    assert.deepEqual(h.effects, [], `${key} does not confirm`);
    assert.deepEqual(h.chrome, []);
  }
  const mute = host();
  mute.send('m', 'KeyM');
  assert.equal(mute.menu.snapshot().noticeKind, 'save-done', 'M leaves the notice');
  assert.deepEqual(mute.chrome, ['sound']);
  const full = host();
  full.send('f', 'KeyF');
  assert.equal(full.menu.snapshot().noticeKind, 'save-done', 'F leaves the notice');
  assert.deepEqual(full.chrome, ['fullscreen']);
  for (const [key, code] of [['Enter', 'Enter'], ['Escape', 'Escape'], ['ArrowDown', 'ArrowDown'],
    ['5', 'Digit5'], ['#', 'Digit3']]) {
    const h = host();
    h.send(key, code);
    assert.equal(h.menu.snapshot().noticeKind, null, `${key} dismisses the notice`);
    assert.deepEqual(h.effects, ['dismiss-notice'], `${key} confirms once`);
  }
});

test('S15-V02 packs 2-6 still dismiss save-done on a mapped alias', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = host({ pack });
    h.send('i', 'KeyI');
    assert.equal(h.menu.snapshot().noticeKind, null, `pack ${pack} keeps the alias ack`);
  }
});
