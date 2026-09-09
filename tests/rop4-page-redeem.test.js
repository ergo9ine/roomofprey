/** Redeem frame 29: expectations reread from the shipped ARM guest, not a page double.
 * Init 0xc7d74, PadKeyInputChar 0xc63f4, PadKeyProc 0xc67e4, DrawKeyMode
 * 0xc69d0, Touch_Proc 0xc7708, Process 0xc7c6c, SelectPop 0xc7654.
 * The real front end constructs the real frame host, network facade and local service.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createFrontEnd } from '../src/ui/rop4/frontend.js';
import { Redeem } from '../src/ui/rop4/frames/redeem.js';
import { FRAME } from '../src/ui/rop4/framehost.js';
import { mirrorEntries } from '../src/ui/rop4/frontmount.js';
import { createRoP4Device } from '../src/ui/rop4/device.js';
import { createCollectServices } from '../src/ui/rop4/collect-device.js';
import { encodeCp949 } from '../src/resources/rop4/cp949enc.js';
import { loadRoP4Cash, loadRoP4CashHave, saveRoP4Cash, saveRoP4Profile } from '../src/game/rop4/save4.js';
import { emptyCommonLanes4, encodeCommon4 } from '../src/game/rop4/common4.js';

const content = JSON.parse(fs.readFileSync(new URL('../public/assets4/content.json', import.meta.url), 'utf8'));
const fetchJson = async path => JSON.parse(fs.readFileSync(new URL(`../public/${path}`, import.meta.url), 'utf8'));
const storageFixture = () => {
  const entries = new Map();
  return {
    entries,
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: key => entries.delete(key),
  };
};

async function runtime({ storage = storageFixture(), caller = FRAME.MENU, slide = 0, common = false } = {}) {
  if (common) assert.equal(saveRoP4Profile(storage, {
    options: [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1],
    endings: new Array(11).fill(0),
    common: encodeCommon4(emptyCommonLanes4()),
  }), true);
  const device = createRoP4Device({ storage, content, encode: encodeCp949 });
  const services = createCollectServices({ device, content, storage: () => storage });
  services.storage = storage;
  const fe = await createFrontEnd({ fetchJson, services });
  fe.host.options[10] = slide;
  fe.start(caller);
  fe.host.cVar.c8 = caller;
  fe.host.changeFrame(2, FRAME.REDEEM);
  settle(fe, FRAME.REDEEM);
  fe.takeRequests();
  return { fe, page: fe.frame, storage, device, services };
}

function settle(fe, id, max = 160) {
  for (let i = 0; i < max && (fe.frame?.id !== id || fe.host.cVar.op !== 0); i += 1) fe.tick();
  assert.equal(fe.frame?.id, id);
  assert.equal(fe.host.cVar.op, 0);
}

function tap(fe, component) {
  const p = fe.rectCenter(component);
  fe.pointer('press', p.x, p.y);
  fe.tick();
  fe.pointer('release', p.x, p.y);
  fe.tick();
}

function dragOff(fe, component) {
  const p = fe.rectCenter(component);
  fe.pointer('press', p.x, p.y);
  fe.tick();
  // GameImpl::appPointerDragged ignores the first move, then UICore disarms it.
  for (let i = 0; i < 2; i += 1) {
    fe.pointer('drag', 0, 239);
    fe.tick();
  }
  fe.pointer('release', p.x, p.y);
  fe.tick();
}

function enterInput(fe) {
  tap(fe, 8);
  assert.equal(fe.frame.inputMode, 1);
}

const keyBit = key => key === 0 ? 0x80 : key === 11 ? 0x20000 : key === 12 ? 0x40000 : 1 << (key + 7);
function finishKeyDraws(fe) {
  for (let i = 0; i < 6 && fe.frame.keyFlash !== -1; i += 1) fe.tick();
  assert.equal(fe.frame.keyFlash, -1);
}
function inputKey(fe, key) {
  finishKeyDraws(fe);
  fe.frame.padKeyProc(keyBit(key));
  fe.tick();
  if (fe.frame.inputMode === 1) finishKeyDraws(fe);
}
function fillCode(fe, digit = 0) {
  for (let i = 0; i < 12; i += 1) {
    inputKey(fe, digit);
    if (i < 11) inputKey(fe, 12);
  }
  assert.equal(fe.frame.index, 11);
  inputKey(fe, 12);
  assert.equal(fe.frame.inputMode, 2);
  assert.equal(fe.frame.popupState, 0);
}

const keyboardDraws = ops => ops.filter(op => op.rec === 'df2167_0');
const networkRequests = requests => requests.filter(r => r[0].startsWith('Network_'));

test('Init uses scene26, native component ids/actions and single back/loading sprites', async () => {
  const { fe, page } = await runtime();
  assert.ok(page instanceof Redeem);
  assert.equal(fe.host.cGVar.redeem, page);
  assert.equal(page.UI_GetSceneIndex(), 26);
  assert.deepEqual(page.ui.comps.flatMap((c, i) => c.activated ? [i] : []), [1, 2, 4, 5, 6, 7, 8, 9, 10, 12]);
  assert.equal(page.UI_GetComponentAction(1), 16);
  assert.equal(page.UI_GetComponentAction(7), 6);
  assert.equal(page.UI_GetComponentAction(12), 1);
  assert.equal(page.UI_GetComponentSingle(3), 1);
  assert.equal(page.UI_GetComponentSingle(11), 1);
  assert.deepEqual([page.UI_GetComponentPositionX(11), page.UI_GetComponentPositionY(11)], [190, 106]);
  assert.equal(page.inputMode, 0);
  assert.equal(page.popupState, -1);
  assert.equal(page.code, '');
  assert.equal(page.connecting, false);
});

test('PostRender draws original instruction ids at the component-relative native positions', async () => {
  const { fe, page } = await runtime();
  const ops = fe.tick();
  const instructions = ops.filter(op => op.op === 'text' && [394, 395].includes(op.id));
  assert.deepEqual(instructions.map(op => [op.id, op.x, op.y, op.w, op.args[3], op.args[4], op.args[5]]), [
    [394, 200, page.UI_GetComponentPositionY(8) + 5, 225, 1, 0xcbc4ba, 0x222222],
    [395, page.UI_GetComponentPositionX(7) + 10, page.UI_GetComponentPositionY(7) + 16, 210, 0, 0xcbc4ba, 0x222222],
  ]);
  assert.equal(keyboardDraws(ops).length, 0);
});

test('input-slot press and actual drag cancellation retain mode0; matching release enters a fresh keypad', async () => {
  const { fe, page } = await runtime();
  const p = fe.rectCenter(8);
  fe.pointer('press', p.x, p.y);
  assert.equal(page.UI_GetComponentAction(8), 2);
  assert.equal(page.inputMode, 0);
  fe.tick();
  for (let i = 0; i < 2; i += 1) {
    fe.pointer('drag', 0, 239);
    fe.tick();
  }
  assert.equal(page.UI_GetComponentAction(8), 0);
  fe.pointer('release', p.x, p.y);
  fe.tick();
  assert.equal(page.inputMode, 0);
  enterInput(fe);
  assert.deepEqual([page.index, page.lastKey, page.tapCount, page.cursorOffset], [0, -1, 0, 0]);
  assert.deepEqual(Array.from(page.chars), new Array(12).fill(0));
  assert.deepEqual(Array.from(page.widths), new Array(12).fill(0));
});

test('DrawKeyMode preserves keyboard, delete, confirm, field and cursor draw order/coordinates', async () => {
  const { fe, page } = await runtime();
  enterInput(fe);
  const ops = keyboardDraws(fe.tick());
  assert.deepEqual(ops.map(op => [op.child, op.x, op.y, op.anchor]), [
    [0, 200, 120, 18], [14, 152, 199, 18], [16, 249, 199, 18],
    // DrawEffectClip/CalcAnchorR turn native anchor9 into centre-anchor18 leaves.
    [13, 203, 43, 18], [18, 125, 43, 18],
  ]);
  page.padKeyInputChar(1);
  page.padKeyInputChar(12);
  assert.equal(page.index, 1);
  const shifted = keyboardDraws(fe.tick());
  assert.ok(shifted.some(op => op.child === 18 && op.x === 133 && op.y === 43));
});

test('PadKeyInputChar follows every native character group and does not advance on a different key', async () => {
  const { fe, page } = await runtime();
  const groups = ['0', '1', 'ABC2', 'DEF3', 'GHI4', 'JKL5', 'MNO6', 'PQRS7', 'TUV8', 'WXYZ9'];
  for (let key = 0; key <= 9; key += 1) {
    enterInput(fe);
    for (const char of groups[key] + groups[key][0]) {
      page.padKeyInputChar(key);
      assert.equal(page.code, char, `native group ${key}`);
      assert.equal(page.index, 0);
    }
    tap(fe, 3);
    assert.equal(page.inputMode, 0);
  }
  enterInput(fe);
  page.padKeyInputChar(2);
  page.padKeyInputChar(3);
  assert.equal(page.code, 'D');
  assert.equal(page.index, 0, 'changing keypad group replaces the current cell');
});

test('native numeric widths survive alphabet replacement; the code draws at eight-pixel cell spacing', async () => {
  const { fe, page } = await runtime();
  enterInput(fe);
  page.padKeyInputChar(1);
  assert.equal(page.widths[0], 3);
  page.padKeyInputChar(2);
  assert.equal(page.code, 'A');
  assert.equal(page.widths[0], 3, 'alphabet arms leave the old width byte untouched');
  assert.equal(page.tapCount, 2, 'first alphabet input preserves the preceding digit tap count when lastKey is -1');
  page.padKeyInputChar(2);
  assert.equal(page.code, 'C');
  page.padKeyInputChar(2);
  assert.equal(page.code, '2');
  assert.equal(page.widths[0], 4);
  page.padKeyInputChar(2);
  assert.equal(page.code, 'A');
  assert.equal(page.widths[0], 4);
  page.padKeyInputChar(12);
  assert.equal(page.cursorOffset, 4);
  page.padKeyInputChar(0);
  const ops = fe.tick().filter(op => op.op === 'text' && op.id === null);
  assert.deepEqual(ops.map(op => [op.x, op.y, op.w, op.enc, op.hex, op.args[2], op.args[3]]), [
    [121, 30, 100, 0x41, '4130', 1, 0], [129, 30, 100, 0x41, '30', 1, 0],
  ]);
  page.padKeyInputChar(12);
  assert.equal(page.cursorOffset, 8);
  page.padKeyInputChar(11);
  assert.equal(page.cursorOffset, 4);
  assert.equal(page.widths[1], 4, 'delete clears the old cell2, retaining the prior cell1');
});

test('multi-tap comparison sign-extends the native byte after repeated zero input', async () => {
  // Native @0xc65e8/0xc6664 compare a signed byte; fresh ARM execution gave C1/129.
  const { fe, page } = await runtime();
  enterInput(fe);
  page.padKeyInputChar(2);
  for (let i = 0; i < 127; i += 1) page.padKeyInputChar(0);
  assert.deepEqual([page.chars[0], page.tapCount, page.lastKey], [0x30, 128, 2]);
  page.padKeyInputChar(2);
  assert.deepEqual([page.chars[0], page.tapCount, page.lastKey], [0xc1, 129, 2]);
  assert.equal(page.widths[0], 4);
});

test('PadKeyProc accepts exact native bits, queues one character and locks for five highlighted draws', async () => {
  const { fe, page } = await runtime();
  enterInput(fe);
  page.padKeyProc(0x200);
  assert.deepEqual([page.keyArt, page.pendingKey, page.keyFlash, page.code], [1, 2, 0, '']);
  let ops = fe.tick();
  assert.equal(page.code, 'A');
  assert.equal(page.pendingKey, -1);
  assert.equal(page.keyFlash, 1);
  assert.ok(keyboardDraws(ops).some(op => op.child === 2));
  page.padKeyProc(0x400);
  assert.equal(page.pendingKey, -1, 'another key is ignored during the render lock');
  for (let draw = 2; draw <= 5; draw += 1) {
    ops = fe.tick();
    assert.equal(page.keyFlash, draw);
    assert.ok(keyboardDraws(ops).some(op => op.child === 2));
    assert.equal(page.code, 'A', 'the queued key is processed only once');
  }
  ops = fe.tick();
  assert.equal(page.keyFlash, -1);
  assert.equal(keyboardDraws(ops).some(op => op.child === 2), false);
  inputKey(fe, 3);
  assert.equal(page.code, 'D');
});

test('keypad press does not type or repeat; release uses original press coordinates even after drag', async () => {
  const { fe, page } = await runtime();
  enterInput(fe);
  fe.pointer('press', 200, 114); // native row0/col1 -> key2
  for (let i = 0; i < 80; i += 1) fe.tick();
  assert.equal(page.code, '');
  for (let i = 0; i < 2; i += 1) {
    fe.pointer('drag', 300, 190);
    fe.tick();
  }
  fe.pointer('release', 300, 190);
  fe.tick();
  assert.equal(page.code, 'A', 'Touch_Proc checks release but reads cVar press.x/press.y');
  finishKeyDraws(fe);
  for (let i = 0; i < 80; i += 1) fe.tick();
  assert.equal(page.code, 'A', 'native has no timeout or held-key auto-repeat');
});

test('keypad strict outer boundaries and asymmetric row/column splits match Touch_Proc', async () => {
  const { fe, page } = await runtime();
  const cases = [
    [131, 114, ''], [271, 114, ''], [200, 99, ''], [200, 213, ''],
    [132, 100, '1'], [181, 114, '1'], [182, 114, 'A'], [230, 114, 'A'], [231, 114, 'D'],
    [200, 128, 'A'], [200, 129, 'J'], [200, 158, 'J'], [200, 159, 'T'],
    [200, 187, 'T'], [200, 188, '0'],
  ];
  for (const [x, y, code] of cases) {
    enterInput(fe);
    fe.pointer('press', x, y);
    fe.tick();
    fe.pointer('release', x, y);
    fe.tick();
    assert.equal(page.code, code, `native keypad (${x},${y})`);
    finishKeyDraws(fe);
    tap(fe, 3);
  }
});

test('delete at index0 is a native no-op; later delete clears the old cell and leaves previous character', async () => {
  const { fe, page } = await runtime();
  enterInput(fe);
  page.padKeyInputChar(2);
  page.padKeyInputChar(11);
  assert.deepEqual([page.index, page.code], [0, 'A']);
  page.padKeyInputChar(12);
  page.padKeyInputChar(3);
  assert.deepEqual([page.index, page.code], [1, 'AD']);
  page.padKeyInputChar(11);
  assert.deepEqual([page.index, page.code], [0, 'A']);
  assert.equal(page.chars[1], 0);
  assert.equal(page.widths[1], 0);
});

test('empty confirm is a no-op; only the populated twelfth cell opens confirmation with full-key art', async () => {
  const { fe, page } = await runtime();
  enterInput(fe);
  inputKey(fe, 12);
  assert.deepEqual([page.index, page.inputMode, page.popupState], [0, 1, -1]);
  for (let i = 0; i < 11; i += 1) {
    inputKey(fe, 0);
    inputKey(fe, 12);
  }
  assert.deepEqual([page.index, page.inputMode], [11, 1]);
  assert.ok(keyboardDraws(fe.tick()).some(op => op.child === 16 && op.x === 249 && op.y === 199));
  inputKey(fe, 12);
  assert.equal(page.inputMode, 1, 'the twelfth cell still must contain a character');
  inputKey(fe, 1);
  assert.equal(page.code, '000000000001');
  assert.ok(keyboardDraws(fe.tick()).some(op => op.child === 19 && op.x === 249 && op.y === 199));
  inputKey(fe, 12);
  assert.deepEqual([page.inputMode, page.popupState, page.pop.mode, page.pop.msg.id, page.pop.d], [2, 0, 0, 385, -50]);
  assert.deepEqual(mirrorEntries(page).map(e => [e.label, e.rect]), [
    ['예', { x: 149, y: 153, w: 48, h: 32 }],
    ['아니오', { x: 212, y: 153, w: 48, h: 32 }],
  ]);
  assert.equal(page.keyFlash, 0, 'the submit draw lock stays0 while mode2 omits DrawKeyMode');
  assert.deepEqual(networkRequests(fe.takeRequests()), []);
});

test('confirmation no returns to normal mode with native popup0 retained and issues no request/grant', async () => {
  const { fe, page, storage } = await runtime();
  enterInput(fe);
  fillCode(fe);
  const before = [...storage.entries];
  page.selectPop(1);
  assert.equal(page.inputMode, 0);
  assert.equal(page.popupState, 0);
  assert.deepEqual(networkRequests(fe.takeRequests()), []);
  assert.deepEqual([...storage.entries], before);
  assert.equal(fe.frame, page);
  enterInput(fe);
  assert.equal(page.code, '', 'starting the next attempt resets the native input cells');
});

test('confirmation buttons cancel after drag off, through the actual BigPopup touch path', async () => {
  const { fe, page } = await runtime();
  enterInput(fe);
  fillCode(fe);
  const x = page.pop.x - 27;
  const y = page.pop.y + 43;
  fe.pointer('press', x, y);
  fe.tick();
  assert.equal(page.pop.motion, 2);
  for (let i = 0; i < 2; i += 1) {
    fe.pointer('drag', 0, 239);
    fe.tick();
  }
  assert.equal(page.pop.motion, 1);
  fe.pointer('release', x, y);
  fe.tick();
  assert.deepEqual([page.inputMode, page.popupState], [2, 0]);
  assert.deepEqual(networkRequests(fe.takeRequests()), []);
});

test('real async coupon reply follows setRedeemCode -> connect6 -> commonReceive(-37) -> popup3; never persists rewards', async () => {
  const storage = storageFixture();
  const have = Array.from({ length: 35 }, (_, i) => i === 9 ? 4 : 0);
  saveRoP4Cash(storage, [2, 1, 1], { have });
  const { fe, page } = await runtime({ storage });
  const before = [...storage.entries];
  for (const digit of [0, 1]) {
    enterInput(fe);
    fillCode(fe, digit);
    fe.takeRequests();
    page.selectPop(0);
    const pending = fe.host.network.pending;
    assert.equal(pending.kind, 6);
    assert.equal(pending.target, page);
    assert.equal(pending.payload.redeemCode, String(digit).repeat(12));
    assert.deepEqual(networkRequests(fe.host.takeRequests()), [
      ['Network_setRedeemCode', String(digit).repeat(12)], ['Network_Connect', 6],
    ]);
    assert.deepEqual([page.inputMode, page.popupState, page.pop.mode, page.connecting], [2, 1, 2, true]);
    assert.equal(page.pop.msg, null);
    assert.deepEqual(mirrorEntries(page), [], 'the waiting modal has no native buttons');
    await Promise.resolve();
    assert.equal(page.popupState, 1, 'the service reply is deferred past microtasks');
    await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(fe.host.network.pending, null);
    assert.deepEqual([page.inputMode, page.popupState, page.popupItem, page.pop.mode], [2, 3, -1, 1]);
    assert.equal(page.connectAt, null);
    assert.equal(page.pop.msg.id, 386);
    assert.deepEqual(mirrorEntries(page).map(e => [e.label, e.rect]), [
      ['확인', { x: 182, y: 150, w: 48, h: 32 }],
    ]);
    const ops = fe.tick();
    const message = ops.find(op => op.op === 'text' && op.id === 386);
    assert.deepEqual([message.x, message.y, message.w, message.args[3]], [200, 95, 200, 1]);
    assert.equal(message.enc, 0, 'native SDKString386 carries UTF-16LE, not a truncated C string');
    assert.equal(message.hex, 'f1b45db818b4c0c920004ac540c7200020c13cbb200054cfdcb485c7c8b2e4b22e002000');
    assert.equal(message.args[2], 18);
    assert.equal(new TextDecoder('utf-16le').decode(Buffer.from(message.hex, 'hex')), '등록되지 않은 선물 코드입니다. ');
    assert.deepEqual(networkRequests(fe.takeRequests()), [['Network_Common_onReceiveData', 6, -37]]);
    assert.deepEqual([...storage.entries], before);
    assert.deepEqual(loadRoP4Cash(storage), [2, 1, 1]);
    assert.deepEqual(loadRoP4CashHave(storage), have);
    const ok = { x: page.pop.x + 6, y: page.pop.y + 40 };
    fe.pointer('press', ok.x, ok.y);
    fe.tick();
    fe.pointer('release', ok.x, ok.y);
    fe.tick();
    assert.deepEqual([page.inputMode, page.popupState], [0, -1]);
  }
  const reloaded = await runtime({ storage });
  assert.deepEqual([...reloaded.storage.entries], before);
  assert.deepEqual(loadRoP4CashHave(reloaded.storage), have);
  assert.equal(fe.takeRequests().some(r => r[0] === 'Network_SuccessRedeem'), false);
});

test('input-mode back cancels after drag, then exits to the same page and preserves the parent', async () => {
  const { fe, page } = await runtime({ caller: FRAME.NEW_LOAD });
  const parent = page.prev;
  enterInput(fe);
  inputKey(fe, 2);
  dragOff(fe, 3);
  assert.equal(page.inputMode, 1);
  assert.equal(fe.frame, page);
  tap(fe, 3);
  assert.equal(page.inputMode, 0);
  assert.equal(fe.frame, page);
  assert.equal(page.prev, parent);
  assert.equal(fe.takeRequests().some(r => r[0] === 'ChangeFrame'), false);
});

for (const slide of [0, 1]) {
  test(`normal close slide=${slide} returns to callers0/11/12 through the native frame stack`, async () => {
    for (const caller of [FRAME.MENU, FRAME.NEW_LOAD, FRAME.NEW_LOAD2]) {
      const { fe, page } = await runtime({ caller, slide });
      const parent = page.prev;
      dragOff(fe, 9);
      assert.equal(fe.frame, page);
      tap(fe, 9);
      if (slide) {
        assert.equal(page.UI_GetComponentAction(1), 14);
        assert.equal(page.UI_GetComponentActivated(9), 0);
      }
      settle(fe, caller);
      assert.equal(fe.frame, parent);
      assert.equal(fe.host.cGVar.redeem, null);
      const requests = fe.takeRequests();
      assert.ok(requests.some(r => r[0] === 'ChangeFrame' && r[1] === 3 && r[2] === caller));
      assert.equal(requests.some(r => r[0] === 'ExternalFrame'), false);
    }
  });
}

test('slot/bonus/episode tabs replace only the second state with native operation5', async () => {
  for (const [component, id] of [[4, 20], [5, 21], [10, 22]]) {
    const { fe, page } = await runtime({ caller: FRAME.NEW_LOAD });
    const parent = page.prev;
    tap(fe, component);
    settle(fe, id);
    assert.equal(fe.frame.prev, parent);
    const requests = fe.takeRequests();
    assert.ok(requests.some(r => r[0] === 'ChangeFrame' && r[1] === 5 && r[2] === id));
    assert.equal(requests.some(r => r[0] === 'ExternalFrame'), false);
  }
});

test('costume tab requires an actual common save; popup11 acknowledges without a frame or grant', async () => {
  const { fe, page, storage } = await runtime();
  const before = [...storage.entries];
  tap(fe, 6);
  assert.equal(fe.frame, page);
  assert.deepEqual([page.inputMode, page.popupState, page.pop.msg.id, page.pop.mode], [0, 11, 396, 1]);
  tap(fe, 9);
  assert.equal(fe.frame, page, 'normal close is gated while native popup11 is shown');
  page.selectPop(0);
  assert.deepEqual([page.inputMode, page.popupState], [0, -1]);
  assert.deepEqual([...storage.entries], before);
  const ready = await runtime({ common: true, caller: FRAME.NEW_LOAD });
  const parent = ready.page.prev;
  tap(ready.fe, 6);
  settle(ready.fe, FRAME.COSTUME_BASE);
  assert.equal(ready.fe.frame.prev, parent);
  assert.ok(ready.fe.takeRequests().some(r => r[0] === 'ChangeFrame' && r[1] === 5 && r[2] === FRAME.COSTUME_BASE));
});
