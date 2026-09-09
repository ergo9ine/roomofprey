import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createNativeCredits } from '../src/ui/native-credits.js';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { shouldInterceptGameAction } from '../src/ui/native-terminal-host.js';
import { loadLinkedText } from '../src/resources/linked-text.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { listenerSource, loadFunctions } from './helpers/host-input-source.js';

const linked = loadLinkedText(JSON.parse(readFileSync(new URL('../public/assets/linked-text.json', import.meta.url), 'utf8')));
const keydown = listenerSource('keydown', 'nativeConfirmRepeat');
function fixture({ pack = 1, gameover = false } = {}) {
  const session = { gamePack: { id: pack } };
  const controller = gameover ? createNativeGameOver({ kind: 0 }) : createNativeCredits({ linked });
  const owner = { controller, sessionRef: session, ready: true, failed: false, retainedPlan: null };
  const c = vm.createContext({
    GAME_PACK: { id: pack }, screen: 'game', session, mg: null,
    terminalCredits: gameover ? null : owner,
    nativeMenu: { isOpen: () => false }, shouldInterceptGameAction,
    pack1InputLive: () => true, nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => true, hasTypedTerminalPending: () => false,
    isPhoneKeyEvent,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
  });
  loadFunctions(c, ['keyActionFor', 'isEditableKeyTarget']);
  const handle = vm.runInContext(`(${keydown})`, c);
  return { c, owner, controller, press(key, repeat = true, code = key) {
    let prevented = 0;
    handle({ key, code, repeat, target: null, cancelable: true, preventDefault() { prevented++; } });
    assert.equal(prevented, 1);
  } };
}

test('S17-02: ARM re-arms step15 for every code and repeat, then restores step3 after drawing', () => {
  // GameOver_StepKeyPress 0x3de74..8c ignores the key and repeat arguments;
  // onHandleEvent 0x56974..90 and MainFrame_KeyPressed 0x4d924 forward them.
  const env = { ...process.env }; delete env.PYTHONPATH;
  const output = execFileSync(process.execPath, ['../../scripts/run-python.mjs', 's17-native-credits.py'],
    { cwd: new URL('helpers/', import.meta.url), env, encoding: 'utf8', timeout: 120000 });
  const { keys } = JSON.parse(output);
  for (const rows of Object.values(keys)) {
    assert.equal(rows.length, 12);
    rows.forEach((row, index) => assert.deepEqual(row,
      { y: 400 - (index + 1) * 15, step: 3, counter: (index + 1) * 5, phase: 0 }));
  }
});

for (const [key, code] of [['ArrowDown', 'ArrowDown'], ['2', 'Digit2'], ['0', 'Digit0'],
  ['Escape', 'Escape'], ['*', 'Digit8'], ['#', 'Digit3'], ['Enter', 'Enter']]) {
  test(`S17-02: the actual host delivers every held ${key} to credits`, () => {
    const h = fixture();
    for (let index = 0; index < 12; index++) {
      h.press(key, index !== 0, code); h.controller.step();
      assert.equal(h.controller.state.y, 400 - (index + 1) * 15);
      assert.equal(h.controller.state.counter, (index + 1) * 5);
      assert.equal(h.controller.state.step, 3);
    }
    h.controller.step();
    assert.equal(h.controller.state.y, 217, 'a frame without another key uses step3');
  });
}

// MainActivity.toWipiKey 0x3d634 maps only BACK, ENTER, 0-9, STAR,
// POUND and DPAD; dispatchKeyEvent 0x3d574 calls queueKey only for a
// nonzero result, so Q/F5/Backspace/Slash/Tab/modifiers never reach
// GameOver_StepKeyPress 0x3de60 (the credits owner).
test('S22-06: unmapped browser keys never reach the credits owner', () => {
  for (const [key, code] of [['q', 'KeyQ'], ['F5', 'F5'], ['Backspace', 'Backspace'],
    ['?', 'Slash'], ['Tab', 'Tab'], ['x', 'KeyX'], ['Shift', 'ShiftLeft'],
    ['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC']]) {
    const h = fixture(), state = h.controller.state;
    h.press(key, false, code);
    assert.deepEqual(h.controller.state, state, `${key} must not arm the credits impulse`);
  }
});

test('S17-02: repeated non-confirm acknowledges only at THE END center, phase2 stays inert', () => {
  // GameOver_StepKeyPress 0x3de90..bc requires phase1/y==resource+0x50.
  const h = fixture();
  while (h.controller.state.phase === 0) { h.press('ArrowDown'); h.controller.step(); }
  h.press('ArrowDown');
  assert.equal(h.controller.state.phase, 1);
  while (h.controller.state.y !== 200) { h.press('ArrowDown'); h.controller.step(); }
  h.press('ArrowDown'); assert.equal(h.controller.state.phase, 2);
  const state = h.controller.state;
  h.press('ArrowDown'); h.press('?');
  assert.equal(h.controller.state, state);
});

test('S17-02: stale, unready and failed credits owners consume keys without advancing', () => {
  for (const change of [h => { h.owner.sessionRef = {}; }, h => { h.owner.ready = false; },
    h => { h.owner.failed = true; }, h => { h.owner.retainedPlan = {}; }]) {
    const h = fixture(), state = h.controller.state; change(h);
    h.press('ArrowDown'); h.press('?'); assert.equal(h.controller.state, state);
  }
});

test('S17-02: game over remains inert and Packs2-6 retain their existing repeat gates', () => {
  const go = fixture({ gameover: true }), state = go.controller.state;
  go.press('ArrowDown'); go.press('?'); assert.equal(go.controller.state, state);
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture({ pack }), state = h.controller.state;
    h.press('ArrowDown'); h.press('?'); assert.equal(h.controller.state, state);
    h.press('ArrowDown', false); h.controller.step(); assert.equal(h.controller.state.y, 385);
  }
});
