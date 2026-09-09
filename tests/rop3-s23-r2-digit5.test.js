/** [P3-S23-V01] Out-of-game front surfaces receive browser digit 5 as 0x35.
 *
 *  toWipiKey (classes.dex code_item 0x3d634) maps KEYCODE_5 (12) to 0x35 and
 *  KEYCODE_ENTER (66) / KEYCODE_DPAD_CENTER (23) to -5. NetMenu_KeyPressed
 *  state 30 @0x83234 accepts -5 or 0x31 only; 0x35 falls through to the
 *  return @0x82f04, so digit 5 must not start the DSP "게임데이터관리" flow.
 *  GameFrame_KeyProc sends both -5 (@0x50f70) and 0x35 (@0x51058) to @0x511a8,
 *  so the in-room OK alias is unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { hostContext, listenerSource, exprSource } from './helpers/host-input-source.js';
import { createRoP3FrontAdapter } from '../src/ui/rop3/index.js';
import { createPaperMachine } from '../src/render/rop3/menu.js';

function dspFront() {
  let kg = false;
  const paper = createPaperMachine({ inGame: () => false });
  const front = createRoP3FrontAdapter({
    publish() {},
    session: { frontPaper: () => paper, frontKgExists: () => kg, frontExit() {} },
    now: () => 0,
  }, {});
  front.mount();
  return { front, setKg: (v) => { kg = v; }, paper };
}

function keyHarness(front, { started = false } = {}) {
  const room = [];
  const context = hostContext(3, {
    rop3GameStarted: started,
    rop3Shell: { front: {}, menu: null, leaf: null },
    rop3Host: {
      front,
      audio: { noteGesture() {} },
      saves: { quickSavePopup: false },
      title: {},
      menu: { status: () => ({ popup: false }), handleKey() { return 'menu'; } },
    },
    rop3: { session: { snapshot: () => ({ error: null, wait: null, skipping: false }), funcQueue: [] } },
    rop3Mini: null,
    rop3RoomIdleKeySync: (mapped) => { room.push(mapped); return 'room'; },
    isEditableKeyTarget: () => false,
  });
  vm.runInContext(`const ROP3_OPT_NATIVE_KEY = (${exprSource('ROP3_OPT_NATIVE_KEY')});`, context);
  const source = listenerSource('keydown', 'rop3Host.audio.noteGesture');
  const fire = (key) => {
    context.canvas.dataset.rop3SoftkeyTap = '';
    context.canvas.dataset.rop3HostError = '';
    const event = { key, target: {}, preventDefault() { event.prevented = true; }, stopPropagation() {} };
    vm.runInContext(`(${source})`, context)(event);
    return {
      tap: context.canvas.dataset.rop3SoftkeyTap,
      error: context.canvas.dataset.rop3HostError,
      prevented: event.prevented === true,
    };
  };
  return { fire, room };
}

function enterDsp(front, kgSetter, kg) {
  kgSetter(kg);
  front.enterNet({ conn: 7, init: 1, state: 0x1e });
  assert.equal(front.status().netState, 30);
}

test('front digit 5 is native 0x35 and does not activate NetMenu state 30', () => {
  const { front, setKg } = dspFront();
  const { fire } = keyHarness(front);
  enterDsp(front, setKg, false);
  const digit = fire('5');
  assert.equal(digit.error, '');
  assert.equal(digit.tap, 'key:OK:front:ignore');
  assert.equal(front.status().netState, 30, 'KEYCODE_5 must not take the @0x83234 OK arm');
  enterDsp(front, setKg, true);
  const digitKg = fire('5');
  assert.equal(digitKg.tap, 'key:OK:front:ignore');
  assert.equal(front.status().netState, 30, '0x35 stays ignored when KG data exists; it must not enter state 31');
});

test('front Enter and Space stay -5 on NetMenu state 30', () => {
  const { front, setKg } = dspFront();
  const { fire } = keyHarness(front);
  enterDsp(front, setKg, false);
  const enter = fire('Enter');
  assert.equal(enter.error, '');
  assert.equal(enter.tap, 'key:OK:front:state');
  assert.equal(front.status().netState, 32, 'Enter is KEYCODE_ENTER -> -5, KG absent -> state 32');
  enterDsp(front, setKg, false);
  const space = fire(' ');
  assert.equal(space.tap, 'key:OK:front:state');
  assert.equal(front.status().netState, 32, 'Space stays the DPAD_CENTER / -5 alias');
  enterDsp(front, setKg, true);
  fire('Enter');
  assert.equal(front.status().netState, 31, 'Enter with KG data still takes the -5 arm to state 31');
});

test('front digit 5 still confirms CashMain, and directions stay the numpad aliases', () => {
  const { front } = dspFront();
  front.open('cash', 1);
  const { fire } = keyHarness(front);
  const up = fire('ArrowUp');
  assert.equal(up.error, '');
  assert.equal(up.tap, 'key:up:front:move');
  assert.equal(front.status().surface, 'cash');
  const digit = fire('5');
  assert.equal(digit.tap, 'key:OK:front:net');
  assert.equal(front.status().surface, 'net');
  assert.equal(front.status().netState, 9, 'CashMain_KeyPressed @0x70260 accepts 0x35 as OK');
});

test('in-room digit 5 stays the OK alias and does not reach the front adapter', () => {
  const { front, setKg } = dspFront();
  enterDsp(front, setKg, false);
  const { fire, room } = keyHarness(front, { started: true });
  const digit = fire('5');
  assert.equal(digit.error, '');
  assert.equal(digit.tap, 'key:OK:room');
  assert.deepEqual(room, ['OK']);
  assert.equal(front.status().netState, 30, 'GameFrame_KeyProc keeps digit 5 on the OK arm @0x511a8');
});
