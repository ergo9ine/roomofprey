// S01-01: Automatically focused acquisition OK button must deliver native OK
// on Space key-DOWN identically to Enter and Digit5, closing the descriptor
// immediately without waiting for key release, while preventing the browser's
// default button activation.
//
// Native ground truth:
// - EventMgr_KeyPressed 0x378fc:
//   0x37994..0x379a0 recognizes OK (-5 or 53); 0x379d0 checks for an active
//   textbox (isTalkState 0x353c0); 0x379dc..0x379e4 tests isNtPopup (0x35508)
//   and branches through 0x379c8 to EventMgr_closeEvtPopup (0x354dc). This runs
//   entirely in the key-DOWN callback, with no release or key-UP requirement.
// - EventMgr_closeEvtPopup 0x354dc:
//   0x354ec..0x354f8 writes -1 (0xFF) to the descriptor's type (+0x1c), id (+0x1d)
//   and phase (+0x1e) bytes immediately. EventMgr_tickMovie 0x37da4..0x37dac
//   observes isNtPopup false, reaches 0x37d50, clears _lastFuncIndex and returns 0
//   on the following tick without requiring key-UP.
// - onHandleEvent 0x56964:
//   0x56974..0x56990 dispatches event 2 (key-DOWN) to MainFrame_KeyPressed 0x4d924;
//   event 3 (key-UP) dispatches separately to MainFrame_KeyReleased 0x4d94c.
//   EventMgr_OnMsgEvent installs the EventMgr key-DOWN owner and null key-UP callback.
//
// Port rule:
// In Pack 1, when an acquisition popup is active and its transparent OK button
// holds focus, Space and Enter key-DOWN must be routed through keyActionFor
// (nativeMenuConfirm) to advanceInput(-5), closing the descriptor on key-DOWN
// and preventing browser default button activation. Genuine host buttons outside
// the game image retain their own browser activation.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { dismissAcquisition, isRoomIdle } from '../src/game/player-actions.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import {
  acquisitionIdentityOf,
  popupAckStillValid,
  mountNativeAcquisitionLayer,
  describeAcquisitionDraw,
} from '../src/ui/native-acquisition.js';
import { menuDocument } from './helpers/s11-menu-dom.js';
import { fnSource, listenerSource } from './helpers/host-input-source.js';
import { createBusyFrame, installBusyFrameInput } from '../src/ui/busy-frame.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));

class InputEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    this.immediatePropagationStopped = false;
    for (const [key, value] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(key)) {
        Object.defineProperty(this, key, { value });
      }
    }
  }
  stopImmediatePropagation() {
    this.immediatePropagationStopped = true;
  }
}

// ARM32 instruction words at EventMgr_closeEvtPopup (0x354dc):
// 0x354dc: ldr r3, [pc, #0x1c]   -> 0xe59f301c
// 0x354e0: ldr r2, [pc, #0x1c]   -> 0xe59f201c
// 0x354e4: mvn r1, #0            -> 0xe3e01000 (-1)
// 0x354f0: strb r1, [r2, #0x1e]  -> 0xe5c2101e
// 0x354f4: strb r1, [r2, #0x1c]  -> 0xe5c2101c
// 0x354f8: strb r1, [r2, #0x1d]  -> 0xe5c2101d
// 0x354fc: bx lr                 -> 0xe12fff1e
const closeBytes = Buffer.from('1c309fe51c209fe50010e0e303308fe0022093e71e10c2e51c10c2e51d10c2e51eff2fe1', 'hex');

test('S01-01 native ARM words: EventMgr_closeEvtPopup writes -1 to descriptor bytes immediately', () => {
  assert.equal(closeBytes.readUInt32LE(8), 0xe3e01000); // mvn r1, #0 (-1)
  assert.equal(closeBytes.readUInt32LE(20), 0xe5c2101e); // strb r1, [r2, #0x1e]
  assert.equal(closeBytes.readUInt32LE(24), 0xe5c2101c); // strb r1, [r2, #0x1c]
  assert.equal(closeBytes.readUInt32LE(28), 0xe5c2101d); // strb r1, [r2, #0x1d]
  assert.equal(closeBytes.readUInt32LE(32), 0xe12fff1e); // bx lr
});

function map(id, command = []) {
  return {
    id, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command).toString('hex') }] },
    strings: { entries: [{ id: 7, text: 'NEXT BODY' }, { id: 8, text: 'YES' }, { id: 9, text: 'NO' }] },
  };
}

function createHarness(options = 2) {
  const popupType = typeof options === 'number' ? options : (options.popupType ?? 2);
  const isDialogue = typeof options === 'object' && options.isDialogue === true;
  const command = isDialogue
    ? [34, 7, 34, 8]
    : (popupType === 0 ? [23, 0] : popupType === 1 ? [53, 0, 1] : [56, 0, 2]);
  const session = new GameSession({
    mapsJson: { maps: [map(106, [...command, 14, 4]), map(2, [14, 5])] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } },
    nativeRandom: createPack1NativeRandom(),
  });
  session.loadMap(106);

  const { doc, layer: acquireLayer } = menuDocument();
  acquireLayer.isConnected = true;
  acquireLayer.nodeType = 1;

  // Strict DOM Node.prototype.contains behavior: throws TypeError if argument is not a DOM Node
  const originalContains = acquireLayer.contains.bind(acquireLayer);
  acquireLayer.contains = function(node) {
    if (!node || typeof node.nodeType !== 'number') {
      throw new TypeError("Failed to execute 'contains' on 'Node': parameter 1 is not of type 'Node'.");
    }
    return originalContains(node);
  };

  const controlsLayer = doc.createElement('div');
  controlsLayer.nodeType = 1;
  const hostButton = doc.createElement('button');
  hostButton.nodeType = 1;
  hostButton.setAttribute('id', 'btn-host');
  controlsLayer.append(hostButton);

  let okButton = null;
  let mount = null;
  if (!isDialogue) {
    assert.equal(session.snapshot().wait, 'popup');
    assert.equal(session.popup.type, popupType);

    const model = describeAcquisitionDraw({
      type: popupType,
      itemId: popupType === 0 ? 0 : undefined,
      characterRow: popupType === 1 ? 0 : undefined,
      keywordId: popupType === 2 ? 0 : undefined,
      name: popupType === 0 ? 'cutter' : popupType === 1 ? 'ha-eun' : 'keyword2',
      common: popupType === 0 ? 'item' : popupType === 1 ? 'char' : 'keyword',
    });

    mount = mountNativeAcquisitionLayer(doc, acquireLayer, model, {
      onAck: () => {
        c.dismissPopupOfType(popupType);
      },
    });
    okButton = acquireLayer.children[0];
    okButton.nodeType = 1;
    okButton.focus();
    assert.equal(doc.activeElement, okButton);
  } else {
    assert.equal(session.snapshot().wait, 'dialogue');
    acquireLayer.hidden = true;
  }

  const notices = [];
  const errors = [];
  const c = {
    document: doc,
    acquireLayer,
    ensureAcquireLayer: () => acquireLayer,
    GAME_PACK: { id: 1 },
    screen: 'game',
    session,
    catalogs,
    request: 1,
    gate: { isCurrent: token => token === 1 },
    sessionPopupSeq: 0,
    lastSnap: session.snapshot(),
    halt: null,
    paused: false,
    mg: null,
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    menuAcquireQueue: [],
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    isOrdinaryPopupAckEvent: () => false,
    keyContextAllows: () => true,
    isRoomIdle: () => false,
    transferDraft: null,
    paintOwner: { busy: () => false },
    pendingActions: [],
    runAction: (_label, action) => { action(1); },
    acquisitionIdentityOf,
    popupAckStillValid,
    dismissAcquisition,
    notify: (msg) => { notices.push(msg); },
    lastPanelSig: null,
    syncChrome: () => {},
    unlockAudio: () => {},
  };

  vm.createContext(c);
  vm.runInContext([
    fnSource('dismissPopupOfType'),
    fnSource('advanceInput'),
    fnSource('keyActionFor'),
    fnSource('isEditableKeyTarget'),
  ].join('\n'), c);

  const rawKeydown = vm.runInContext(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`, c);
  const keydown = event => {
    try {
      rawKeydown(event);
    } catch (err) {
      errors.push(err);
      throw err;
    }
  };

  const owner = doc.createElement('div');
  owner.nodeType = 1;
  owner.defaultView = { KeyboardEvent: InputEvent };
  owner.dispatchEvent = function(event) {
    const list = [...(this.listeners[event.type] ?? [])];
    for (const l of list) {
      if (event.immediatePropagationStopped) break;
      l(event);
    }
  };

  const frame = createBusyFrame({ ready: () => true });
  installBusyFrameInput({
    owner,
    frame,
    isGuestKey: () => true,
    pointerTarget: () => null,
  });

  owner.addEventListener('keydown', keydown);

  return { session, doc, acquireLayer, okButton, hostButton, c, keydown, mount, owner, frame, errors };
}

test('S01-01 focused acquisition OK button acknowledges on Space key-DOWN without release wait', () => {
  const h = createHarness(2);
  assert.equal(h.session.popup?.type, 2);
  assert.equal(h.session.hasPendingNativeWaitAck(), false);

  const eventSpace = {
    key: ' ', code: 'Space', target: h.okButton, cancelable: true,
    defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
  };

  h.keydown(eventSpace);

  // Must acknowledge immediately on key-DOWN
  assert.equal(eventSpace.defaultPrevented, true, 'Space key-DOWN must call preventDefault to stop browser button activation');
  assert.equal(h.session.popup, null, 'popup descriptor must be cleared on key-DOWN');
  assert.equal(h.session.hasPendingNativeWaitAck(), true, 'native wait ack must be set on key-DOWN');
  assert.equal(h.session.wait, 'popup');

  // Next tick completes the wait and advances to delay without requiring key-UP
  h.session.tick();
  assert.equal(h.session.hasPendingNativeWaitAck(), false);
  assert.equal(h.session.wait, 'delay');
  assert.equal(h.session.delayTicks, 4);
});

test('S01-01 focused acquisition OK button acknowledges Enter and Digit5 on key-DOWN identically', () => {
  for (const key of ['Enter', 'Digit5']) {
    const h = createHarness(2);
    const event = {
      key: key === 'Digit5' ? '5' : 'Enter',
      code: key,
      target: h.okButton,
      cancelable: true,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
    };

    h.keydown(event);

    assert.equal(event.defaultPrevented, true, `${key} key-DOWN must call preventDefault`);
    assert.equal(h.session.popup, null, `${key} must clear popup on key-DOWN`);
    assert.equal(h.session.hasPendingNativeWaitAck(), true, `${key} must arm wait ack on key-DOWN`);

    h.session.tick();
    assert.equal(h.session.hasPendingNativeWaitAck(), false);
    assert.equal(h.session.wait, 'delay');
  }
});

test('S01-01 genuine host buttons outside the game image keep their own activation', () => {
  const h = createHarness(2);
  h.hostButton.focus();
  assert.equal(h.doc.activeElement, h.hostButton);

  for (const [key, code] of [[' ', 'Space'], ['Enter', 'Enter']]) {
    const event = {
      key, code, target: h.hostButton, cancelable: true,
      defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
    };

    h.keydown(event);

    assert.equal(event.defaultPrevented, false, `host button ${key} must not be prevented by game`);
    assert.notEqual(h.session.popup, null, 'host button must not dismiss game popup');
    assert.equal(h.session.hasPendingNativeWaitAck(), false);
  }
});

test('S01-01 held Space repeats are consumed cleanly and do not duplicate dismissal', () => {
  const h = createHarness(2);
  const eventFirst = {
    key: ' ', code: 'Space', target: h.okButton, cancelable: true, repeat: false,
    defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
  };
  h.keydown(eventFirst);
  assert.equal(eventFirst.defaultPrevented, true);
  assert.equal(h.session.hasPendingNativeWaitAck(), true);

  // Repeated key-down while Space is held
  const eventRepeat = {
    key: ' ', code: 'Space', target: h.okButton, cancelable: true, repeat: true,
    defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
  };
  h.keydown(eventRepeat);
  assert.equal(eventRepeat.defaultPrevented, true);
  assert.equal(h.session.hasPendingNativeWaitAck(), true);

  h.session.tick();
  assert.equal(h.session.wait, 'delay');
});

test('S01-01 Space key-DOWN acknowledges all three acquisition types (item 0, char 1, keyword 2)', () => {
  for (const popupType of [0, 1, 2]) {
    const h = createHarness(popupType);
    const eventSpace = {
      key: ' ', code: 'Space', target: h.okButton, cancelable: true,
      defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
    };

    h.keydown(eventSpace);

    assert.equal(eventSpace.defaultPrevented, true);
    assert.equal(h.session.popup, null, `type ${popupType} must clear popup on Space key-DOWN`);
    assert.equal(h.session.hasPendingNativeWaitAck(), true);

    h.session.tick();
    assert.equal(h.session.wait, 'delay');
  }
});

test('S01-01 production busy-frame replay acknowledges acquisition popup on key-DOWN without errors', () => {
  const h = createHarness({ popupType: 2 });
  const token = h.frame.begin();
  h.owner.dispatchEvent(new InputEvent('keydown', {
    key: ' ', code: 'Space', cancelable: true,
  }));
  assert.equal(h.session.popup?.type, 2, 'event is queued while frame is busy');
  assert.equal(h.session.hasPendingNativeWaitAck(), false);

  // Finishing the frame triggers drain() and replays with activeElement = { tagName: '' }
  h.frame.finish(token);
  assert.deepEqual(h.errors, []);
  assert.equal(h.session.popup, null, 'popup must be dismissed on replayed key-DOWN');
  assert.equal(h.session.hasPendingNativeWaitAck(), true, 'wait ack armed');
  h.session.tick();
  assert.equal(h.session.wait, 'delay');
});

test('S01-01 production busy-frame replay in ordinary dialogue does not throw TypeError on non-Node focus sentinel', () => {
  const h = createHarness({ isDialogue: true });
  assert.equal(h.session.snapshot().wait, 'dialogue');
  assert.equal(h.acquireLayer.isConnected, true);
  assert.equal(h.acquireLayer.hidden, true);

  const token = h.frame.begin();
  h.owner.dispatchEvent(new InputEvent('keydown', {
    key: 'Enter', code: 'Enter', cancelable: true,
  }));
  assert.equal(h.session.snapshot().wait, 'dialogue', 'event is queued while frame is busy');

  // Finishing the frame triggers drain() and replays with activeElement = { tagName: '' }
  h.frame.finish(token);
  assert.deepEqual(h.errors, []);
});

test('S01-01 non-DOM replay focus sentinel { tagName: "" } is rejected before acquireLayer.contains', () => {
  const h = createHarness({ isDialogue: true });
  assert.equal(h.acquireLayer.isConnected, true);

  // Deliver a direct event with the replay activeElement sentinel
  const event = {
    key: 'Enter',
    code: 'Enter',
    target: h.owner,
    activeElement: { tagName: '' },
    cancelable: true,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
  };

  assert.doesNotThrow(() => {
    h.keydown(event);
  });
  assert.deepEqual(h.errors, []);
});
