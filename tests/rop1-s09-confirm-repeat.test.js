import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import { loadLinkedText } from '../src/resources/linked-text.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { isNativeActivatableTarget } from '../src/ui/native-title-menu.js';
import { createNativeCredits } from '../src/ui/native-credits.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { shouldInterceptGameAction } from '../src/ui/native-terminal-host.js';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

const linked = loadLinkedText(JSON.parse(fs.readFileSync(new URL('../public/assets/linked-text.json', import.meta.url), 'utf8')));

function fixture({ pack = 1, credits = false, ...state } = {}) {
  const advances = [];
  const session = { gamePack: { id: pack }, snapshot: () => ({ wait: 'dialogue', dialogue: { rawText: '대사' } }) };
  const controller = createNativeCredits({ linked });
  const context = vm.createContext({
    GAME_PACK: { id: pack }, document: { activeElement: null },
    screen: 'game', session, lastSnap: session.snapshot(), halt: null, paused: false, mg: null,
    nativeTitleReturnOwnsInput: () => false, pack1InputLive: () => true,
    terminalOwnsCanvas: () => credits, hasTypedTerminalPending: () => false,
    terminalCredits: credits ? { controller, ready: true, sessionRef: session, failed: false, retainedPlan: null } : null,
    isPhoneKeyEvent,
    shouldInterceptGameAction, nativeMenu: { isOpen: () => false }, menuAcquireQueue: [],
    minimapController: { isOpen: () => false },
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    isOrdinaryPopupAckEvent: () => false, isRoomIdle: () => false,
    transferDraft: null, isNativeActivatableTarget, unlockAudio() {}, advanceInput: key => advances.push(key),
    ...state,
  });
  vm.runInContext(['keyActionFor', 'isEditableKeyTarget', 'keyContextAllows'].map(name => fnSource(name)).join('\n'), context);
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`, context);
  const send = (key, code, repeat = false, extras = {}) => {
    const event = { key, code, repeat, target: null, cancelable: true,
      preventDefault() { this.defaultPrevented = true; }, ...extras };
    keydown(event);
    return event;
  };
  return { context, controller, advances, send };
}

// onHandleEvent 0x56974..0x56990 forwards every type2 event; the repeat
// count in r2 is never tested. MainFrame_KeyPressed 0x4d924 dispatches to
// EventMgr_KeyPressed 0x378fc -> proceed latch 0x35450 for OK(-5)/53.
for (const [key, code, nativeKey] of [['Enter', 'Enter', -5], [' ', 'Space', -5], ['5', 'Digit5', 53], ['5', 'Numpad5', 53]]) {
  test(`${code} repeats continue to reach dialogue`, () => {
    const h = fixture();
    for (const repeat of [false, true, true]) assert.equal(h.send(key, code, repeat).defaultPrevented, true);
    assert.deepEqual(h.advances, [nativeKey, nativeKey, nativeKey]);
  });

  // GameOver_StepLoad 0x3e200 sets fast step15; StepKeyPress 0x3de80..
  // 0x3de88 copies it into the per-frame impulse for every delivered key.
  test(`${code} repeats replenish the credits fast impulse`, () => {
    const h = fixture({ credits: true });
    for (const repeat of [false, true, true]) {
      h.send(key, code, repeat);
      assert.equal(h.controller.state.step, 15);
      h.controller.step();
      assert.equal(h.controller.state.step, 3);
    }
    assert.deepEqual(h.advances, []);
  });
}

test('other keys retain their repeat routing', () => {
  const dialogue = fixture();
  dialogue.send('ArrowDown', 'ArrowDown', true);
  assert.equal(dialogue.advances.length, 1);
  const credits = fixture({ credits: true });
  // GameOver_StepKeyPress 0x3de80..0x3de88 arms step15 for every forwarded
  // phone key; GameOver_StepDraw 0x3dfd8..0x3e004 restores step3 after
  // each fast draw.
  for (const [key, code] of [['ArrowDown', 'ArrowDown'], ['Escape', 'Escape']]) {
    credits.send(key, code, true);
    assert.equal(credits.controller.state.step, 15);
    credits.controller.step();
    assert.equal(credits.controller.state.step, 3);
  }
  // MainActivity.toWipiKey 0x3d634 returns 0 for KEYCODE_X, so
  // dispatchKeyEvent 0x3d574 never queues it: no credits impulse.
  credits.send('x', 'KeyX', true);
  assert.equal(credits.controller.state.step, 3);
});

test('repeat does not bypass editor, modifier, pause, failed-frame or button guards', () => {
  for (const extras of [{ target: { tagName: 'INPUT' } }, { ctrlKey: true }, { altKey: true }, { isComposing: true }]) {
    const h = fixture();
    h.send('Enter', 'Enter', true, extras);
    assert.deepEqual(h.advances, []);
  }
  const button = fixture({ document: { activeElement: { tagName: 'BUTTON' } } });
  button.send('Enter', 'Enter', true);
  assert.deepEqual(button.advances, []);
  const paused = fixture({ pack1InputLive: () => false });
  paused.send('Enter', 'Enter', true);
  assert.deepEqual(paused.advances, []);
  for (const flag of ['failed', 'retainedPlan']) {
    const h = fixture({ credits: true });
    h.context.terminalCredits[flag] = true;
    h.send('Enter', 'Enter', true);
    assert.equal(h.controller.state.step, 3);
  }
});

test('packs 2 through 6 retain one-shot confirm delivery', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture({ pack });
    h.send('Enter', 'Enter');
    h.send('Enter', 'Enter', true);
    assert.deepEqual(h.advances, [-5]);
    const credits = fixture({ pack, credits: true });
    credits.send('Enter', 'Enter', true);
    assert.equal(credits.controller.state.step, 3);
    // S22-06 is a Pack-1 rule: the shared listener keeps the pre-existing
    // browser any-key impulse for Packs 2-6 (their own hosts own the
    // phone-key mapping and are outside this surface).
    const legacy = fixture({ pack, credits: true });
    legacy.send('x', 'KeyX');
    assert.equal(legacy.controller.state.step, 15);
  }
});

// S22-06: ENTER/SPACE on a focused BUTTON/A make keyActionFor return null
// (the host preserves native activation), but MainActivity.toWipiKey 0x3d634
// still maps KEYCODE_ENTER 66 -> -5 and dispatchKeyEvent 0x3d574 queues it;
// GameOver_StepKeyPress 0x3de60 accepts every delivered key. The unmapped
// credits branch must therefore deliver those forwarded phone keys, repeats
// included, or the original any-key impulse is lost.
test('S22-06 focused button Enter/Space still reaches the credits owner', () => {
  for (const [key, code] of [['Enter', 'Enter'], [' ', 'Space']]) {
    const h = fixture({ credits: true, document: { activeElement: { tagName: 'BUTTON' } } });
    for (const repeat of [false, true, true]) {
      h.send(key, code, repeat);
      assert.equal(h.controller.state.step, 15, `${code} repeat=${repeat} arms step15`);
      h.controller.step();
      assert.equal(h.controller.state.step, 3, `${code} draw restores step3`);
    }
    assert.deepEqual(h.advances, [], 'credits own the focused Enter/Space');
  }
  const guards = fixture({ credits: true, document: { activeElement: { tagName: 'BUTTON' } } });
  for (const [key, code] of [['q', 'KeyQ'], ['F5', 'F5'], ['Backspace', 'Backspace'], ['x', 'KeyX']]) {
    guards.send(key, code);
    assert.equal(guards.controller.state.step, 3, `${key} has no phone key`);
  }
  for (const extra of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true }]) {
    guards.send('Enter', 'Enter', false, extra);
    assert.equal(guards.controller.state.step, 3, `${Object.keys(extra)[0]} chord stays host-owned`);
  }
  guards.send('Enter', 'Enter', false, { target: { tagName: 'INPUT' } });
  assert.equal(guards.controller.state.step, 3, 'editing target stays browser-owned');
});

test('notebook, minigame and quicksave keep their separate repeat guards', () => {
  // ItemMenu_KeyPressed 0x4b228 dispatches each delivered OK immediately.
  const menu = createNativeMenu({ getSnapshot: () => ({ inventory: [0] }) });
  menu.open(0); menu.confirm();
  const notebook = fixture({ nativeMenu: menu, secondary: null, handleMenuEffect() {} });
  notebook.send('5', 'Digit5', true);
  assert.equal(menu.snapshot().popupOpen, true);
  assert.deepEqual(notebook.advances, []);
  for (const state of [
    { mg: {} },
    { quickSaveOwnsInput: () => true, quickSavePhase: () => 'tips' },
  ]) {
    const h = fixture(state);
    h.send('Enter', 'Enter', true);
    assert.deepEqual(h.advances, []);
  }
});
