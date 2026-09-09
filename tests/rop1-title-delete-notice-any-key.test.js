import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {
  createNativeTitleMenu,
  isEditingTarget,
  isNativeActivatableTarget,
  keyForEvent,
} from '../src/ui/native-title-menu.js';
import { listenerSource, loadFunctions } from './helpers/host-input-source.js';

// The base revision has no phone-key gate module; its listener does not
// reference one, so the fallback is inert there.
let isPhoneKeyEvent = () => false;
try {
  ({ isPhoneKeyEvent } = await import('../src/ui/native-phone-keys.js'));
} catch { /* base revision */ }

const storage = new Map();
const element = () => ({
  hidden: false,
  disabled: false,
  textContent: '',
  innerHTML: '',
  style: {},
  addEventListener() {},
  removeEventListener() {},
  append() {},
  click() {},
  setAttribute() {},
  removeAttribute() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const canvas = () => ({
  width: 0,
  height: 0,
  addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});

globalThis.location = { search: '', href: 'http://127.0.0.1/' };
globalThis.document = {
  getElementById: (id) => (id === 'game' ? canvas() : element()),
  querySelector: () => null,
  addEventListener() {},
  createElement: (tag) => (tag === 'canvas' ? canvas() : element()),
  exitFullscreen: () => Promise.resolve(),
  documentElement: { requestFullscreen: () => Promise.resolve() },
  fullscreenElement: null,
};
globalThis.requestAnimationFrame = () => 0;
globalThis.fetch = () => new Promise(() => {});
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
};

const app = await import('../src/app.js');

function keyEvent(key, target, extra = {}) {
  return {
    key,
    target,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    isComposing: false,
    defaultPrevented: false,
    repeat: false,
    ...extra,
  };
}

test('Pack 1 delete notice acknowledges only the phone keys the Android host forwards', () => {
  const body = { tagName: 'BODY' };
  // MainActivity.toWipiKey 0x3d634 / dispatchKeyEvent 0x3d574 deliver
  // BACK, ENTER, 0-9, STAR, POUND and DPAD to NewGameSub_KeyPressed
  // 0x59fac; its NewGameSub_keyPressDelete 0x596fc consumes the next key
  // without reading it.
  for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'Enter', ' ', 'Escape', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '#']) {
    assert.equal(app.deleteNoticeBodyKeyRoute(keyEvent(key, body), 'delete-notice', true), 'ack', key);
  }
  // toWipiKey returns 0 for these: dispatchKeyEvent falls through to
  // Activity.dispatchKeyEvent, so no guest owner can see them.
  for (const key of ['q', 'F5', 'Backspace', 'Tab', 'Delete', 'm', 'f', 'i', 't', 'c']) {
    assert.equal(app.deleteNoticeBodyKeyRoute(keyEvent(key, body), 'delete-notice', true), null, key);
  }
  assert.equal(app.deleteNoticeBodyKeyRoute(keyEvent('1', body), 'delete-notice'), 'ack', 'existing narrow key set remains available');
  assert.equal(app.deleteNoticeBodyKeyRoute(keyEvent('q', body), 'delete-notice'), null, 'other packs keep the narrow key set');

  const input = { tagName: 'INPUT' };
  const button = { tagName: 'BUTTON' };
  for (const event of [
    keyEvent('5', body, { ctrlKey: true }),
    keyEvent('5', body, { altKey: true }),
    keyEvent('5', body, { metaKey: true }),
    keyEvent('5', body, { isComposing: true }),
    keyEvent('5', body, { defaultPrevented: true }),
    keyEvent('5', body, { repeat: true }),
    keyEvent('5', input),
    keyEvent('Enter', button),
    keyEvent(' ', button),
    keyEvent('Shift', body),
  ]) {
    assert.equal(app.deleteNoticeBodyKeyRoute(event, 'delete-notice', true), null, `${event.key} guard`);
  }

  assert.equal(app.deleteNoticeBodyKeyRoute(keyEvent('5', body), 'main', true), null);
  assert.equal(app.deleteNoticeBodyKeyRoute(keyEvent('5', body), 'confirm', true), null);
});

const titleKeydown = listenerSource('keydown', 'nativeConfirmRepeat');

/** Whole production keydown listener + real title owner + real dispatcher. */
function titleFixture({ notice = false } = {}) {
  const menu = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '', route: 0 },
    endings: [],
    deferConfirmTouch: true,
    getProcessFrame: () => 100,
  });
  if (notice) {
    menu.showDeleteNotice('삭제완료');
    menu.armDeleteNotice();
  }
  const intents = [];
  const context = vm.createContext({
    GAME_PACK: { id: 1 }, screen: 'title', titleMenu: menu, splash: null,
    session: null, lastSnap: null, request: 0, lastPanelSig: null,
    pack1InputLive: () => true, nativeTitleReturnOwnsInput: () => false,
    nativeTitleDismissOwnsInput: () => false, nativeTitleContinueOwnsInput: () => false,
    deleteNoticeBodyKeyRoute: app.deleteNoticeBodyKeyRoute,
    keyForEvent, isNativeActivatableTarget, isEditingTarget, isPhoneKeyEvent,
    unlockAudio() {}, toggleSoundMuted() {}, toggleFullscreen() {},
    rankingOverlay: null, exitOverlay: null, secondary: null,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    refreshTitleMount() {}, syncChrome() {}, syncTitleDestinationMusic() {},
    requestTitlePaint() {}, handleTitleIntent(intent) { intents.push(intent?.type ?? null); return null; },
  });
  loadFunctions(context, ['keyActionFor', 'isEditableKeyTarget', 'dispatchTitleKey']);
  const handle = vm.runInContext(`(${titleKeydown})`, context);
  const fire = (key, code) => {
    const event = {
      key, code, target: { tagName: 'BODY' }, cancelable: true,
      ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
      defaultPrevented: false, repeat: false,
      preventDefault() { this.prevented = true; }, stopPropagation() {},
    };
    handle(event);
    return event;
  };
  return { menu, intents, fire };
}

test('S22-06: browser-only mapped keys never acknowledge the armed delete notice', () => {
  // MainActivity.toWipiKey 0x3d634 returns zero for Android key codes that
  // do not exist on the phone keypad; dispatchKeyEvent 0x3d574 then falls
  // through to Activity.dispatchKeyEvent, so the guest never sees them.
  // The host I/T/C/M/F shortcuts are browser conveniences with no phone
  // code: they must not reach NewGameSub_KeyPressed 0x59fac, whose first
  // call NewGameSub_keyPressDelete 0x596fc consumes the next delivered key
  // (there is no key test inside it). This drives the production keydown
  // listener and the real title controller, not a copy of the decision.
  const h = titleFixture({ notice: true });
  for (const [key, code] of [['q', 'KeyQ'], ['F5', 'F5'], ['Backspace', 'Backspace'],
    ['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC'], ['m', 'KeyM'], ['f', 'KeyF']]) {
    h.fire(key, code);
    assert.deepEqual(h.intents, [], `${key} must not acknowledge the notice`);
    assert.equal(h.menu.state.view, 'delete-notice', `${key} leaves the notice armed`);
  }
  // Forwarded phone keys still hit the delete helper and produce exactly
  // one acknowledgement intent each.
  for (const [key, code] of [['ArrowUp', 'ArrowUp'], ['5', 'Digit5'], ['Enter', 'Enter'],
    [' ', 'Space'], ['Escape', 'Escape'], ['*', 'Digit8'], ['#', 'Digit3']]) {
    h.intents.length = 0;
    h.fire(key, code);
    assert.deepEqual(h.intents, ['ack-fresh-delete'], `${key} acknowledges once`);
  }
});

test('S15-V03 plain title ignores browser-only aliases and keeps forwarded phone keys', () => {
  // TitleFrame_KeyPressed 0x5e1e8 ignores the key value once the counter
  // at 0x5e1f0..0x5e204 is past 9, but MainActivity.toWipiKey 0x3d634
  // returns 0 for I/T/C and dispatchKeyEvent 0x3d574 never queues them.
  // The production document listener must not treat those aliases as the
  // splash's any-key. A forwarded phone key still dismisses.
  for (const [key, code] of [['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC']]) {
    const h = titleFixture();
    h.fire(key, code);
    assert.deepEqual(h.intents, [], `${key} must not dismiss the splash`);
    assert.equal(h.menu.state.view, 'title', `${key} leaves the splash up`);
  }
  const phone = titleFixture();
  phone.fire('Enter', 'Enter');
  assert.deepEqual(phone.intents, ['title-dismissed'], 'Enter still dismisses the splash');
  assert.equal(phone.menu.state.view, 'main');
});
