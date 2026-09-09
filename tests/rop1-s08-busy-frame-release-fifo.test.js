/** S08-R7-01: a physical key-up keeps its FIFO place in the pack-1 busy frame.
 *
 * Native MainActivity.dispatchKeyEvent (DEX 0x3d574 pc0x11..0x19 and
 * 0x3d5c4..0x3d5e2) maps the key with toWipiKey alone, selects event2 for
 * ACTION_DOWN and event3 for ACTION_UP, and queues both through queueKey
 * 0x3d1d4. The GL runnable then enters nativeKeyHandleEvent 0x653f8, takes
 * midas_mutex and calls onHandleEvent -> MainFrame_KeyPressed/KeyReleased.
 * GameFrame_KeyPressed 0x3dc8c stores the first key; GameFrame_KeyReleased
 * 0x3d038..0x3d048 overwrites the same slot with -9999 even when its Process
 * has not run; GameFrame_KeyProcess 0x3d7a0..0x3d7a8 returns for -9999.
 * Therefore DOWN then UP - in that order - must not leave a notebook key.
 *
 * This test drives the actual production busy-frame admission (the
 * `isGuestKey` arrow inside installBusyFrameInput in src/app.js), the actual
 * createBusyFrame FIFO, the actual keyup document listener (release:true) and
 * releaseNativeRoomKey, the actual openNativeMenu/escapeArming pack-1 route,
 * and the real NativeCursorInput key slot. A Ctrl/Alt/Meta/composing UP is
 * the browser-grown case: native has no such guard, so it must stay queued.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createBusyFrame, installBusyFrameInput } from '../src/ui/busy-frame.js';
import { NativeCursorInput, isRoomIdle } from '../src/game/player-actions.js';
import { keyForEvent } from '../src/ui/native-network-menu.js';
import { fnSource, listenerSource } from './helpers/host-input-source.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(child => walk(child, visit));
    else if (value && typeof value === 'object') walk(value, visit);
  }
}
function busyGuestKeySource() {
  const matches = [];
  walk(ast, node => {
    if (node.type === 'Property' && node.key?.name === 'isGuestKey'
      && node.value?.type === 'ArrowFunctionExpression') matches.push(node.value);
  });
  assert.equal(matches.length, 1, 'exactly one production isGuestKey admission');
  return `(${source.slice(matches[0].start, matches[0].end)})`;
}

class InputEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    for (const [key, value] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(key)) {
        Object.defineProperty(this, key, { value });
      }
    }
  }
}

/** Production owner functions evaluated in one vm realm. The session is a
 * real idle shape (real isRoomIdle, real NativeCursorInput key slot); only
 * the gameplay banks behind it are irrelevant to this input path. */
function hostRealm() {
  const input = new NativeCursorInput();
  const session = {
    gamePack: { id: 1 },
    nativeDirectionKeys: input.directionKeys,
    nativeCursorInput: input,
    snapshot: () => ({ error: null, wait: null, queue: [], mapId: 1 }),
  };
  const nativeMenu = { opened: false, isOpen() { return this.opened; } };
  const ctx = {
    GAME_PACK: { id: 1 },
    screen: 'game',
    session,
    halt: null,
    mg: null,
    paused: false,
    secondary: null,
    transferDraft: null,
    request: 7,
    timerRun: { running: true },
    nativeCursorOwner: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    gate: { isCurrent: () => true },
    nativeMenu,
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    notify: () => {},
    unlockAudio: () => {},
    commitNativeMenuOpen: () => true,
    isUnconfirmedChoiceSnapshot: () => false,
    syncChoiceOwner: () => null,
    escapeCancelDecision: () => null,
    isRoomIdle,
    NativeCursorInput,
    keyForEvent,
    pack1InputLive: () => true,
  };
  vm.createContext(ctx);
  vm.runInContext([
    fnSource('keyActionFor'),
    fnSource('isEditableKeyTarget'),
    fnSource('currentNativeCursorOwner'),
    fnSource('openNativeMenu'),
    fnSource('escapeArming'),
    fnSource('releaseNativeRoomKey'),
    `const isGuestKey = ${busyGuestKeySource()};`,
    `const keyupHandler = (${listenerSource('keyup', 'release: true')});`,
  ].join('\n'), ctx);
  return {
    ctx,
    input,
    isGuestKey: event => vm.runInContext('isGuestKey', ctx)(event),
    keyup: event => vm.runInContext('keyupHandler', ctx)(event),
    keydown: () => vm.runInContext('escapeArming()', ctx),
  };
}

function dispatchBusyRound(upInit) {
  const h = hostRealm();
  const delivered = [];
  const reserved = [];
  const owner = new EventTarget();
  owner.defaultView = { KeyboardEvent: InputEvent };
  const frame = createBusyFrame({ ready: () => true });
  installBusyFrameInput({
    owner, frame, isGuestKey: h.isGuestKey, pointerTarget: () => null,
  });
  owner.addEventListener('keydown', () => {
    delivered.push('keydown');
    h.keydown();
    // GameFrame_KeyPressed 0x3dc8c stored the CLR key -16 for the next Process.
    reserved.push(h.input.key?.nativeKey ?? null);
  });
  owner.addEventListener('keyup', event => {
    delivered.push('keyup');
    h.keyup(event);
  });
  const token = frame.begin();
  owner.dispatchEvent(new InputEvent('keydown', { key: 'Escape', code: 'Escape' }));
  assert.deepEqual(delivered, [], 'the busy DOWN waits for the frame');
  owner.dispatchEvent(new InputEvent('keyup', { key: 'Escape', code: 'Escape', ...upInit }));
  // Native queueKey 0x3d1d4 queues the UP behind the DOWN; neither may run
  // before the callback that owns the frame ends.
  assert.deepEqual(delivered, [], 'the busy UP keeps its FIFO place');
  frame.finish(token);
  return { ...h, delivered, reserved };
}

for (const [label, upInit] of [
  ['plain', {}],
  ['Ctrl', { ctrlKey: true }],
  ['Alt', { altKey: true }],
  ['Meta', { metaKey: true }],
  ['composing', { isComposing: true }],
]) {
  test(`S08-R7-01: a ${label} key-up is queued after its DOWN and leaves the notebook key for the next Process`, () => {
    const h = dispatchBusyRound(upInit);
    assert.deepEqual(h.delivered, ['keydown', 'keyup'], 'DOWN then UP, never UP first');
    assert.deepEqual(h.reserved, [-16], 'the queued DOWN stored CLR(-16) before the UP');
    // Approved ROP1-B90 (S05-12): GameFrame_KeyReleased 0x3d048 overwrites the
    // CLR slot with -9999 before GameFrame_KeyProcess 0x3d784 ran, so the APK
    // loses the press; the port keeps it latched for the next Process.
    assert.equal(h.input.key.nativeKey, -16, 'the unprocessed CLR stays latched');
    assert.equal(h.input.directionKeys.currentRawKey, -16);
    // pendingNativeMenuOpen mirrors GameFrame's stored CLR; the next Process
    // still calls GMenuFrame_OnMsgGameMenu because the press was never seen.
    assert.equal(h.ctx.pendingNativeMenuOpen?.tab, 0, 'the reservation survives the UP');
    assert.equal(h.ctx.nativeMenu.opened, false, 'nothing opens before the Process');
  });
}

test('S08-R7-01: Tab stays a browser key, not a queued guest release', () => {
  const h = hostRealm();
  assert.equal(h.isGuestKey(new InputEvent('keyup', { key: 'Tab', code: 'Tab' })), false);
  assert.equal(h.isGuestKey(new InputEvent('keydown', { key: 'Tab', code: 'Tab' })), false);
});
