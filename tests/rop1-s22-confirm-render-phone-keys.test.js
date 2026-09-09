// S22-06 follow-up: the Pack-1 confirm-render FIFO must carry only keys the
// Android host forwards.
//
// MainActivity.dispatchKeyEvent (classes.dex code_off 0x3d574) calls
// MainActivity.toWipiKey (0x3d634) and queues the key through
// GameSurface.queueKey only for a nonzero result (pc0x11..0x19 =
// 0x3d5a6..0x3d5b4, queue at pc0x20..0x2f = 0x3d5c4..0x3d5e2). toWipiKey
// maps KEYCODE_BACK, KEYCODE_ENTER, KEYCODE_0..9, KEYCODE_STAR,
// KEYCODE_POUND and KEYCODE_DPAD_*/-CENTER; every other code returns 0 and
// falls through to Activity.dispatchKeyEvent (0x3d5b6). The confirm render's
// own FIFO is the Android GL event queue: keys pressed while
// NewGameSub_Render 0x599cc/0x59c58 is running are replayed after that
// Render, and NewGameSub_keyPressDelete 0x596fc consumes the next delivered
// key without inspecting it. A browser-only key must therefore never enter
// the FIFO, or it acknowledges the freshly painted delete notice.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {
  createNativeTitleMenu,
  isEditingTarget,
  isNativeActivatableTarget,
  keyForEvent,
} from '../src/ui/native-title-menu.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { listenerSource, loadFunctions } from './helpers/host-input-source.js';

/**
 * Whole production keydown listener with a real title controller already in
 * the native confirm render (NewGameSub_Render in flight). The pending
 * confirmation point is the real beginConfirmRender entry: it consumes the
 * point, installs the FIFO and returns the start-fresh loader intent.
 */
function confirmRenderFixture() {
  const menu = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '', route: 0 },
    endings: [],
    deferConfirmTouch: true,
    getProcessFrame: () => 100,
  });
  menu.pressKey('any'); // title -> main (TitleFrame_KeyPressed 0x5e1e8)
  menu.pressKey('ok'); // main row 0 -> new
  menu.pressKey('up'); // new row -> 새 게임
  menu.pressKey('ok'); // new -> fresh confirmation
  menu.pressKey('left'); // 아니오 -> 예
  menu.touch(90, 260); // MainFrame_setTouchPoint latches the OK point
  const begin = menu.beginConfirmRender();
  assert.equal(begin?.intent?.type, 'start-fresh', 'fixture enters the fresh confirm render');
  assert.equal(begin.intent.replacesCheckpoint, true);
  assert.equal(menu.isConfirmRenderActive, true);

  const intents = [];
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
    requestTitlePaint() {}, handleTitleIntent(intent) { intents.push(intent?.type ?? null); return null; },
  });
  loadFunctions(context, ['keyActionFor', 'isEditableKeyTarget', 'dispatchTitleKey']);
  const handle = vm.runInContext(`(${listenerSource('keydown', 'nativeConfirmRepeat')})`, context);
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

test('S22-06 confirm-render FIFO never queues browser-only keys', () => {
  const h = confirmRenderFixture();
  for (const [key, code] of [['q', 'KeyQ'], ['F5', 'F5'], ['Backspace', 'Backspace'],
    ['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC'], ['m', 'KeyM'], ['f', 'KeyF']]) {
    const event = h.fire(key, code);
    assert.equal(event.prevented, undefined, `${key} is not consumed`);
    assert.equal(h.menu.isConfirmRenderActive, true, `${key} leaves the render active`);
  }
  assert.deepEqual(h.menu.endConfirmRender(), [],
    'browser-only keys never enter the confirm-render replay');
});

test('S22-06 confirm-render FIFO keeps forwarded phone keys', () => {
  const h = confirmRenderFixture();
  const forwarded = [['ArrowUp', 'ArrowUp'], ['5', 'Digit5'], ['Enter', 'Enter'],
    [' ', 'Space'], ['Escape', 'Escape'], ['*', 'Digit8'], ['#', 'Digit3']];
  for (const [key, code] of forwarded) {
    const event = h.fire(key, code);
    assert.equal(event.prevented, true, `${key} is consumed`);
  }
  const queued = h.menu.endConfirmRender().map(entry => entry.key);
  assert.deepEqual(queued, ['up', 'ok', 'ok', 'ok', 'back', 'any', 'any']);
});
