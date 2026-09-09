// Pack 1 host phone-key admission and the title-menu routing of the same key.
//
// MainActivity.toWipiKey (classes.dex code_item 0x3d634) maps KEYCODE_5 (12)
// to ASCII '5' (0x35) and KEYCODE_DPAD_CENTER (23) / KEYCODE_ENTER (66) to
// -5. MenuFrame_KeyPressed 0x51fdc confirms on ASCII '5' (0x51ff0 -> 0x5203c
// -> MenuFrame_select 0x51f54); its row 0 enters NewGame_SetElementFunc
// (0x51f8c -> 0x59ed4). The browser numpad is the host stand-in for the phone
// digit keys (host decision: PC numpad direction 2 = DOWN, 8 = UP), so a
// physical Numpad5 with NumLock off (Chromium key='Clear', code='Numpad5')
// must reach the menu as the same phone '5', not as the title-only wildcard.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {
  createNativeTitleMenu,
  mountNativeTitleMenu,
  keyForEvent,
  isEditingTarget,
  isNativeActivatableTarget,
} from '../src/ui/native-title-menu.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { listenerSource, loadFunctions } from './helpers/host-input-source.js';
import { menuDocument } from './helpers/s07-dom.js';

const NUMPAD5_NUMLOCK_OFF = { key: 'Clear', code: 'Numpad5', location: 3 };
const SHIFT_DIGIT8_STAR = { key: '*', code: 'Digit8', shiftKey: true };
const SHIFT_DIGIT3_POUND = { key: '#', code: 'Digit3', shiftKey: true };

function mounted(pack1CodeKeys) {
  const doc = menuDocument();
  const container = doc.createElement('div');
  const controller = createNativeTitleMenu({ endings: [0, 0, 0] });
  controller.skipTitleGate();
  controller.pressKey('ok'); // title -> main (row 0 selected)
  const mount = mountNativeTitleMenu(doc, container, controller, { pack1CodeKeys });
  return { controller, mount, stage: container.children[0] };
}

test('S07-R8-02: the phone-key gate and the title router agree on Numpad5', () => {
  // MainActivity.dispatchKeyEvent 0x3d574 queues exactly the keys toWipiKey
  // accepts; the port's phone-key gate is the same admission boundary.
  assert.equal(isPhoneKeyEvent(NUMPAD5_NUMLOCK_OFF), true);
  assert.equal(keyForEvent(NUMPAD5_NUMLOCK_OFF, true), 'ok',
    'pack 1 normalizes the physical numpad code to the phone digit 5');
  assert.equal(keyForEvent(NUMPAD5_NUMLOCK_OFF), 'any',
    'packs 2-6 keep the event.key-only mapping');
  // MainActivity.toWipiKey 0x3d634 maps KEYCODE_STAR (17) -> 0x2a ('*') and
  // KEYCODE_POUND (18) -> 0x23 ('#'); MenuFrame_KeyPressed 0x51fdc ignores
  // both (0x52008). Shift+8 on Digit8 must stay the '*' wildcard, never 'up'.
  assert.equal(keyForEvent(SHIFT_DIGIT8_STAR, true), 'any',
    'typed star on Digit8 stays the wildcard, never UP');
  assert.equal(keyForEvent(SHIFT_DIGIT3_POUND, true), 'any',
    'typed pound on Digit3 stays the wildcard');
});

test('S07-R8-02: Numpad5 with NumLock off confirms main row 0 and the New-game row 0', () => {
  const h = mounted(true);
  try {
    assert.equal(h.controller.state.view, 'main');
    const first = h.stage.fire('keydown', { ...NUMPAD5_NUMLOCK_OFF });
    assert.equal(first.defaultPrevented, true);
    assert.equal(h.controller.state.view, 'new', 'row 0 opens the New-game submenu');
    const second = h.stage.fire('keydown', { ...NUMPAD5_NUMLOCK_OFF });
    assert.equal(second.defaultPrevented, true);
    assert.equal(h.controller.state.view, 'confirm', 'row 0 opens its confirmation');
  } finally {
    h.mount.unmount();
  }
});

test('S07-R8-02: numpad 8/2 keep the approved PC direction and 4/6 stay lateral', () => {
  const h = mounted(true);
  try {
    h.stage.fire('keydown', { key: 'ArrowUp', code: 'Numpad8', location: 3 });
    assert.equal(h.controller.state.mainSelected, 4, 'numpad 8 is UP');
    h.stage.fire('keydown', { key: 'ArrowDown', code: 'Numpad2', location: 3 });
    assert.equal(h.controller.state.mainSelected, 0, 'numpad 2 is DOWN');
    h.stage.fire('keydown', { key: 'ArrowLeft', code: 'Numpad4', location: 3 });
    assert.equal(h.controller.state.mainSelected, 0, 'left is ignored in main');
    h.stage.fire('keydown', { key: 'ArrowRight', code: 'Numpad6', location: 3 });
    assert.equal(h.controller.state.mainSelected, 0, 'right is ignored in main');
  } finally {
    h.mount.unmount();
  }
});

test('S07-R8-02: packs 2-6 keep the wildcard for a NumLock-off Numpad5', () => {
  const h = mounted(false);
  try {
    const event = h.stage.fire('keydown', { ...NUMPAD5_NUMLOCK_OFF });
    assert.equal(event.defaultPrevented, false);
    assert.equal(h.controller.state.view, 'main');
    assert.equal(h.controller.state.mainSelected, 0);
  } finally {
    h.mount.unmount();
  }
});

test('S07-R8-02: Shift+8 (*) stays inert in title main and body-focus keydown confirms Numpad5', () => {
  const h = mounted(true);
  try {
    const starStage = h.stage.fire('keydown', { ...SHIFT_DIGIT8_STAR });
    assert.equal(starStage.defaultPrevented, false);
    assert.equal(h.controller.state.view, 'main');
    assert.equal(h.controller.state.mainSelected, 0, 'Shift+8 does not move selection 0 -> 4 on stage');
  } finally {
    h.mount.unmount();
  }

  // Production src/app.js body-focus title keydown route (app.js:18355).
  const menu = createNativeTitleMenu({ endings: [0, 0, 0] });
  menu.skipTitleGate();
  menu.pressKey('ok'); // title -> main (row 0)
  const context = vm.createContext({
    GAME_PACK: { id: 1 }, screen: 'title', titleMenu: menu, splash: null,
    session: null, lastSnap: null, request: 0, lastPanelSig: null,
    pack1InputLive: () => true, nativeTitleReturnOwnsInput: () => false,
    nativeTitleDismissOwnsInput: () => false, nativeTitleContinueOwnsInput: () => false,
    deleteNoticeBodyKeyRoute: () => null,
    keyForEvent, isNativeActivatableTarget, isEditingTarget, isPhoneKeyEvent,
    unlockAudio() {}, toggleSoundMuted() {}, toggleFullscreen() {},
    rankingOverlay: null, exitOverlay: null, secondary: null,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    refreshTitleMount() {}, syncChrome() {}, syncTitleDestinationMusic() {},
    requestTitlePaint() {}, handleTitleIntent() { return null; },
  });
  loadFunctions(context, ['keyActionFor', 'isEditableKeyTarget', 'dispatchTitleKey']);
  const handle = vm.runInContext(`(${listenerSource('keydown', 'nativeConfirmRepeat')})`, context);
  const fireBody = (spec) => {
    const event = {
      ...spec, target: { tagName: 'BODY' }, cancelable: true,
      ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
      defaultPrevented: false, repeat: false,
      preventDefault() { this.prevented = true; }, stopPropagation() {},
    };
    handle(event);
    return event;
  };

  fireBody(SHIFT_DIGIT8_STAR);
  assert.equal(menu.state.view, 'main');
  assert.equal(menu.state.mainSelected, 0, 'Shift+8 on body leaves main selection at 0');

  const first = fireBody(NUMPAD5_NUMLOCK_OFF);
  assert.equal(first.prevented, true);
  assert.equal(menu.state.view, 'new', 'body-focus Numpad5 confirms main row 0 -> new');
  const second = fireBody(NUMPAD5_NUMLOCK_OFF);
  assert.equal(second.prevented, true);
  assert.equal(menu.state.view, 'confirm', 'body-focus Numpad5 confirms new row 0 -> confirm');
});
