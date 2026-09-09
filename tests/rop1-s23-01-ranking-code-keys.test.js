// S23-01: the Pack-1 ranking menu must accept the physical phone keys that
// the Android host forwards, not only the browser's typed event.key.
//
// Native ground truth (libroomofprey1.arm32, re-derived):
// - MainActivity.toWipiKey (classes.dex code_item 0x3d634) forwards
//   KEYCODE_4/5/6 as WIPI ASCII '4'/'5'/'6' (0x34/0x35/0x36),
//   KEYCODE_DPAD_LEFT/RIGHT as -3/-4, KEYCODE_ENTER/DPAD_CENTER as -5 and
//   KEYCODE_BACK as -16 to every guest owner.
// - NetMenu_KeyPressed 0x5939c: page 0 at 0x593f4..0x593fc accepts -5 and
//   0x35 -> NetMenu_ChangeNetState(1) 0x58254. Pages 1/2 at
//   0x5946c..0x5948c accept -3/0x34 and -4/0x36 to toggle _iNetworkSel
//   0x8f960, and -5/0x35 at 0x594a4..0x594a8 / 0x594e4..0x5950c calls
//   Network_Rank_Use 0x57648 (sel 0) or MenuFrame_SetElementFunc 0x51ee4
//   (sel 1).
// - MenuFrame_KeyPressed 0x51fdc -> 0x51ff0 compares ASCII '5' and enters
//   NetMenu_OnMsgOpen(0) 0x586f8 from main row 3.
// A browser numeric keypad with NumLock off reports key 'Clear' for Numpad5,
// and a non-US layout types '(' on Digit5; both still carry the physical
// phone key. Packs 2-6 keep the event.key-only mapping.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {
  createNativeNetworkMenu,
  mountNativeNetworkMenu,
  keyForEvent,
} from '../src/ui/native-network-menu.js';
import {
  isEditingTarget,
  isNativeActivatableTarget,
  keyForEvent as titleKeyForEvent,
} from '../src/ui/native-title-menu.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { listenerSource, loadFunctions } from './helpers/host-input-source.js';
import { menuDocument, button } from './helpers/s07-dom.js';

const NUMPAD5_NUMLOCK_OFF = { key: 'Clear', code: 'Numpad5', location: 3 };
const AZERTY_DIGIT5 = { key: '(', code: 'Digit5' };
const AZERTY_DIGIT4 = { key: "'", code: 'Digit4' };
const AZERTY_DIGIT6 = { key: '-', code: 'Digit6' };
const CODE_ONLY_LEFT = { key: 'Unidentified', code: 'ArrowLeft' };
const CODE_ONLY_RIGHT = { key: 'Unidentified', code: 'ArrowRight' };
const CODE_ONLY_ESCAPE = { key: 'Unidentified', code: 'Escape' };

test('S23-01: Pack-1 ranking keyForEvent normalizes physical Digit/Numpad codes', () => {
  // MainActivity.dispatchKeyEvent 0x3d574 queues exactly the nonzero
  // toWipiKey 0x3d634 results, so the phone-key gate and the ranking router
  // must agree on the same physical keys.
  assert.equal(isPhoneKeyEvent(NUMPAD5_NUMLOCK_OFF), true);
  assert.equal(keyForEvent(NUMPAD5_NUMLOCK_OFF, true), 'ok',
    'Numpad5 with NumLock off is the phone digit 5');
  assert.equal(keyForEvent(AZERTY_DIGIT5, true), 'ok',
    'unshifted AZERTY Digit5 is the phone digit 5');
  assert.equal(keyForEvent(AZERTY_DIGIT4, true), 'left',
    'the phone digit 4 toggles _iNetworkSel (0x5946c..0x59470)');
  assert.equal(keyForEvent(AZERTY_DIGIT6, true), 'right',
    'the phone digit 6 toggles _iNetworkSel (0x59478..0x5947c)');
  assert.equal(keyForEvent(CODE_ONLY_LEFT, true), 'left');
  assert.equal(keyForEvent(CODE_ONLY_RIGHT, true), 'right');
  assert.equal(keyForEvent(CODE_ONLY_ESCAPE, true), 'back');

  // KEYCODE_STAR ('*') and KEYCODE_POUND ('#') are separate native keys;
  // Shift+8 on Digit8 and Shift+3 on Digit3 must not become digits.
  assert.equal(keyForEvent({ key: '*', code: 'Digit8', shiftKey: true }, true), null);
  assert.equal(keyForEvent({ key: '#', code: 'Digit3', shiftKey: true }, true), null);

  // Packs 2-6 keep the event.key-only mapping.
  for (const event of [NUMPAD5_NUMLOCK_OFF, AZERTY_DIGIT5, AZERTY_DIGIT4,
    AZERTY_DIGIT6, CODE_ONLY_LEFT, CODE_ONLY_RIGHT, CODE_ONLY_ESCAPE]) {
    assert.equal(keyForEvent(event, false), null);
  }
  assert.equal(keyForEvent({ key: '5', code: 'Numpad5' }), 'ok',
    'NumLock-on numpad 5 already typed the phone digit');
  assert.equal(keyForEvent({ key: 'Escape', code: 'Escape' }), 'back');
});

function mounted(packId) {
  const doc = menuDocument();
  const root = doc.createElement('div');
  const intents = [];
  const controller = createNativeNetworkMenu({ packId });
  const mount = mountNativeNetworkMenu(doc, root, controller, {
    onIntent: (intent) => intents.push(intent),
  });
  return { doc, root, intents, controller, mount };
}

test('S23-01: mounted Pack-1 ranking stage runs pages 0/1 from Clear/Numpad5 and AZERTY digits', () => {
  const h = mounted(1);
  try {
    const first = h.mount.element.fire('keydown', { ...NUMPAD5_NUMLOCK_OFF });
    assert.equal(first.defaultPrevented, true);
    assert.equal(h.controller.state.netState, 1, 'Numpad5 advances summary page 0 -> consent page 1');
    assert.equal(h.controller.state.sel, 0);

    const right = h.mount.element.fire('keydown', { ...AZERTY_DIGIT6 });
    assert.equal(right.defaultPrevented, true);
    assert.equal(h.controller.state.sel, 1, 'AZERTY Digit6 selects No (0x59478)');
    const left = h.mount.element.fire('keydown', { ...AZERTY_DIGIT4 });
    assert.equal(left.defaultPrevented, true);
    assert.equal(h.controller.state.sel, 0, 'AZERTY Digit4 selects Yes (0x5946c)');

    const codeOnlyRight = h.mount.element.fire('keydown', { ...CODE_ONLY_RIGHT });
    assert.equal(codeOnlyRight.defaultPrevented, true);
    assert.equal(h.controller.state.sel, 1);
    const codeOnlyLeft = h.mount.element.fire('keydown', { ...CODE_ONLY_LEFT });
    assert.equal(codeOnlyLeft.defaultPrevented, true);
    assert.equal(h.controller.state.sel, 0);

    const confirmYes = h.mount.element.fire('keydown', { ...AZERTY_DIGIT5 });
    assert.equal(confirmYes.defaultPrevented, true);
    assert.equal(h.controller.state.netState, 3, 'sel 0 confirm runs Network_Rank_Use (0x594a8)');

    // Shift+8 / Shift+3 are the native wildcard keys, never digits.
    for (const event of [{ key: '*', code: 'Digit8', shiftKey: true },
      { key: '#', code: 'Digit3', shiftKey: true }]) {
      const before = h.controller.state;
      const ev = h.mount.element.fire('keydown', event);
      assert.equal(ev.defaultPrevented, false);
      assert.equal(h.controller.state, before);
    }
  } finally {
    h.mount.unmount();
  }

  const no = mounted(1);
  try {
    no.mount.element.fire('keydown', { ...NUMPAD5_NUMLOCK_OFF });
    no.mount.element.fire('keydown', { ...AZERTY_DIGIT6 });
    assert.equal(no.controller.state.sel, 1);
    no.mount.element.fire('keydown', { ...NUMPAD5_NUMLOCK_OFF });
    assert.equal(no.controller.state.netState, 1, 'sel 1 confirm returns to main, not connecting');
    assert.deepEqual(no.intents.at(-1), {
      type: 'return-main', selection: 3, restoreBgm: 8, reason: 'select-no',
    });
  } finally {
    no.mount.unmount();
  }

  const back = mounted(1);
  try {
    const ev = back.mount.element.fire('keydown', { ...CODE_ONLY_ESCAPE });
    assert.equal(ev.defaultPrevented, true);
    assert.deepEqual(back.intents.at(-1), {
      type: 'return-main', selection: 3, restoreBgm: 8, reason: 'cancel',
    });
  } finally {
    back.mount.unmount();
  }

  // Packs 2-6 keep their event.key-only mount mapping.
  for (const packId of [2, 3, 4, 5, 6]) {
    const other = mounted(packId);
    try {
      const ev = other.mount.element.fire('keydown', { ...NUMPAD5_NUMLOCK_OFF });
      assert.equal(ev.defaultPrevented, false);
      assert.equal(other.controller.state.netState, 0);
      assert.equal(other.controller.state.sel, 0);
    } finally {
      other.mount.unmount();
    }
  }
});

// The real app.js document keydown owner, its real keyActionFor gate and the
// real routeRankingKey function (extracted from the production source).
function appRankingKeyHarness(packId = 1) {
  const doc = menuDocument();
  const layer = doc.createElement('div');
  const controller = createNativeNetworkMenu({ packId, deferTouch: packId === 1 });
  const tracks = [];
  const overlay = { controller, layer, token: 7, painted: false, mount: null };
  overlay.mount = mountNativeNetworkMenu(doc, layer, controller, {
    isSuspended: () => context.rankingOverlay !== overlay,
  });
  button(overlay.mount.element, 'network-ok').focus();

  const context = vm.createContext({
    document: doc,
    GAME_PACK: { id: packId },
    screen: 'title',
    titleMenu: { state: { view: 'main' } },
    splash: null,
    session: null,
    lastSnap: null,
    request: 7,
    lastPanelSig: 'sig',
    gate: { isCurrent: (token) => token === 7 },
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    nativeTitleDismissOwnsInput: () => false,
    nativeTitleContinueOwnsInput: () => false,
    deleteNoticeBodyKeyRoute: () => null,
    keyForEvent: titleKeyForEvent,
    rankingKeyForEvent: keyForEvent,
    isNativeActivatableTarget,
    isEditingTarget,
    isPhoneKeyEvent,
    unlockAudio() {},
    toggleSoundMuted() {},
    toggleFullscreen() {},
    rankingOverlay: overlay,
    exitOverlay: null,
    secondary: null,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    ensureTrack: (...args) => tracks.push(args),
    paintRankingOverlay() {},
    refreshTitleMount() {},
    syncChrome() {},
    syncTitleDestinationMusic() {},
    requestTitlePaint() {},
    focusTitleSelection() {},
    handleTitleIntent() { return null; },
  });
  loadFunctions(context, ['keyActionFor', 'isEditableKeyTarget', 'routeRankingKey', 'dispatchTitleKey']);
  const handleKeyDown = vm.runInContext(`(${listenerSource('keydown', 'nativeConfirmRepeat')})`, context);

  const dispatchDocKey = (init) => {
    const event = {
      key: 'Enter',
      code: 'Enter',
      target: doc.activeElement,
      cancelable: true,
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      isComposing: false,
      defaultPrevented: false,
      repeat: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.stopped = true; },
      ...init,
    };
    handleKeyDown(event);
    return event;
  };

  return { doc, controller, overlay, context, tracks, dispatchDocKey };
}

test('S23-01: app document keydown router forwards Pack-1 Clear/Numpad5 and AZERTY digits to the ranking owner', () => {
  const h = appRankingKeyHarness(1);
  const first = h.dispatchDocKey({ ...NUMPAD5_NUMLOCK_OFF });
  assert.equal(first.defaultPrevented, true);
  assert.equal(h.controller.state.netState, 1, 'page 0 -> 1 through the real document router');
  assert.equal(h.controller.state.sel, 0);

  if (h.overlay.mount.element) button(h.overlay.mount.element, 'network-opt-0').focus();
  const selectNo = h.dispatchDocKey({ ...AZERTY_DIGIT6 });
  assert.equal(selectNo.defaultPrevented, true);
  assert.equal(h.controller.state.sel, 1);
  const selectYes = h.dispatchDocKey({ ...AZERTY_DIGIT4 });
  assert.equal(selectYes.defaultPrevented, true);
  assert.equal(h.controller.state.sel, 0);

  const confirmYes = h.dispatchDocKey({ ...AZERTY_DIGIT5 });
  assert.equal(confirmYes.defaultPrevented, true);
  assert.equal(h.controller.state.netState, 3, 'sel 0 confirm selects connecting page 3');

  const hNo = appRankingKeyHarness(1);
  hNo.dispatchDocKey({ ...NUMPAD5_NUMLOCK_OFF });
  hNo.dispatchDocKey({ ...AZERTY_DIGIT6 });
  assert.equal(hNo.controller.state.sel, 1);
  hNo.dispatchDocKey({ ...NUMPAD5_NUMLOCK_OFF });
  assert.equal(hNo.context.rankingOverlay, null, 'sel 1 confirm returns to main');
  assert.equal(hNo.tracks.length, 1);
  assert.equal(hNo.tracks[0][0], 'bgm:8');

  const hBack = appRankingKeyHarness(1);
  const back = hBack.dispatchDocKey({ ...CODE_ONLY_ESCAPE });
  assert.equal(back.defaultPrevented, true);
  assert.equal(hBack.context.rankingOverlay, null);

  // Packs 2-6 keep their event.key-only document mapping.
  for (const packId of [2, 3, 4, 5, 6]) {
    const other = appRankingKeyHarness(packId);
    other.dispatchDocKey({ ...NUMPAD5_NUMLOCK_OFF });
    assert.equal(other.controller.state.netState, 0);
    assert.equal(other.controller.state.sel, 0);
    other.overlay.mount.unmount();
  }
});