// S15-V03: TitleFrame_KeyPressed 0x5e1e8 ignores the key once MainFrame's
// counter (0x5e1f0..0x5e204) is greater than 9. MainActivity.toWipiKey
// 0x3d634 returns 0 for browser-only aliases, and dispatchKeyEvent 0x3d574
// never queues them. The focused title stage is the other production
// keydown owner (mountNativeTitleMenu). Pack 1 passes pack1DeleteNoticeAnyKey.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createNativeTitleMenu, keyForEvent, mountNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { listenerSource, loadFunctions } from './helpers/host-input-source.js';

function keyDispatchDoc() {
  const doc = {
    activeElement: null,
    createElement(tag) {
      const el = {
        tag,
        tagName: String(tag).toUpperCase(),
        children: [],
        parent: null,
        attrs: {},
        listeners: {},
        textContent: '',
        style: {},
        append(child) { child.parent = el; el.children.push(child); return child; },
        appendChild(child) { return el.append(child); },
        setAttribute(k, v) { el.attrs[k] = String(v); },
        getAttribute(k) { return el.attrs[k] ?? null; },
        addEventListener(kind, fn) { el.listeners[kind] = fn; },
        removeEventListener(kind, fn) { if (el.listeners[kind] === fn) delete el.listeners[kind]; },
        replaceChildren() { el.children.length = 0; },
        removeChild(child) {
          const i = el.children.indexOf(child);
          if (i >= 0) el.children.splice(i, 1);
        },
        get firstChild() { return el.children[0] ?? null; },
        focus() { doc.activeElement = el; },
        dispatchKey(event) {
          let node = el;
          while (node) {
            const fn = node.listeners?.keydown;
            if (typeof fn === 'function') fn(event);
            if (event.cancelBubble === true) break;
            node = node.parent;
          }
        },
      };
      return el;
    },
  };
  return doc;
}

function press(key, code, target) {
  let prevented = false;
  const event = {
    key, code, target, repeat: false,
    ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
    preventDefault() { prevented = true; },
    stopPropagation() { this.cancelBubble = true; },
  };
  target.dispatchKey(event);
  return { event, get prevented() { return prevented; } };
}

function mountedTitle(pack1) {
  const doc = keyDispatchDoc();
  const controller = createNativeTitleMenu({ endings: [], getProcessFrame: () => 100 });
  const intents = [];
  const container = doc.createElement('div');
  const mounted = mountNativeTitleMenu(doc, container, controller, {
    onIntent: intent => intents.push(intent?.type ?? null),
    pack1DeleteNoticeAnyKey: pack1,
  });
  return { controller, intents, mounted, stage: mounted.element };
}

test('S15-V03 focused title stage ignores browser-only aliases', () => {
  // The full-screen title-any button is the focused owner once the stage
  // has focus. Its keydown calls keyForEvent, which maps every non-modifier
  // to 'any', then pressKey. Pack 1 must drop keys toWipiKey would drop.
  const blocked = mountedTitle(true);
  for (const [key, code] of [['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC'],
    ['m', 'KeyM'], ['f', 'KeyF'], ['q', 'KeyQ'], ['Tab', 'Tab'], ['F1', 'F1']]) {
    const hit = press(key, code, blocked.stage);
    assert.equal(hit.prevented, false, `${key} is not consumed`);
    assert.equal(blocked.controller.state.view, 'title', `${key} leaves the splash`);
    assert.deepEqual(blocked.intents, [], `${key} produces no intent`);
  }
  const phone = press('1', 'Digit1', blocked.stage);
  assert.equal(phone.prevented, true, 'digit 1 is a forwarded phone key');
  assert.equal(blocked.controller.state.view, 'main');
  assert.deepEqual(blocked.intents, ['title-dismissed']);
  blocked.mounted.unmount();
});

test('S15-V03 packs 2-6 keep title-stage any-key dismissal', () => {
  const h = mountedTitle(false);
  const hit = press('i', 'KeyI', h.stage);
  assert.equal(hit.prevented, true);
  assert.equal(h.controller.state.view, 'main');
  assert.deepEqual(h.intents, ['title-dismissed']);
  h.mounted.unmount();
});

test('S15-V03 document listener still dismisses the splash on a forwarded digit', () => {
  // 0/1/3/7/9 map to 'any' in keyForEvent and to a real action in
  // keyActionFor. toWipiKey forwards KEYCODE_0..9, so the splash leaves.
  const menu = createNativeTitleMenu({ endings: [], getProcessFrame: () => 100 });
  const intents = [];
  const context = vm.createContext({
    GAME_PACK: { id: 1 }, screen: 'title', titleMenu: menu, splash: null,
    session: null, lastSnap: null, request: 0, lastPanelSig: null,
    pack1InputLive: () => true, nativeTitleReturnOwnsInput: () => false,
    nativeTitleDismissOwnsInput: () => false, nativeTitleContinueOwnsInput: () => false,
    deleteNoticeBodyKeyRoute: () => null,
    keyForEvent, isNativeActivatableTarget: () => false, isEditingTarget: () => false,
    isPhoneKeyEvent,
    unlockAudio() {}, toggleSoundMuted() {}, toggleFullscreen() {},
    rankingOverlay: null, exitOverlay: null, secondary: null,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    refreshTitleMount() {}, syncChrome() {}, syncTitleDestinationMusic() {},
    requestTitlePaint() {}, handleTitleIntent(intent) { intents.push(intent?.type ?? null); return null; },
  });
  loadFunctions(context, ['keyActionFor', 'isEditableKeyTarget', 'dispatchTitleKey']);
  const handle = vm.runInContext(`(${listenerSource('keydown', 'nativeConfirmRepeat')})`, context);
  handle({
    key: '1', code: 'Digit1', target: { tagName: 'BODY' }, cancelable: true, repeat: false,
    ctrlKey: false, altKey: false, metaKey: false, isComposing: false, defaultPrevented: false,
    preventDefault() { this.prevented = true; }, stopPropagation() {},
  });
  assert.deepEqual(intents, ['title-dismissed']);
  assert.equal(menu.state.view, 'main');
});
