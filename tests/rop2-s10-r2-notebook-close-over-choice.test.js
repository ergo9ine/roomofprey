/** Pack-2 S10-01 (round 2): a notebook closed over a pending choice keeps the live frame rate.
 *
 * Native ELF libroomofprey2.arm32:
 *  - GameMenu_Close @0x49940: `bl EventMgr_isSelectPopup` @0x49964, `bne 0x49980`
 *    @0x4996c. A nonzero result tails EventMgr_OnMsgEvent @0x39b9c (0x49984);
 *    only the zero arm reaches GameFrame_SetElementFunc @0x432f4 (`b` @0x4997c).
 *  - GameFrame_SetElementFunc @0x432f4: its `bl MyTimer_setFrameRateDefault`
 *    @0x43304 is the only caller of that setter, so a close over a pending
 *    choice never reinstalls the saved gameplay rate.
 *  - EventMgr_isSelectPopup @0x397d8: [em+0x16] == 4 and [em+0x18] == -1 / > 0.
 *  - MyTimer_setTimer @0x68c04 (via MainFrame_ShowNotify @0x5c078) leaves the
 *    live period at the 20 fps menu rate (MyTimer_setFrameRateMenu @0x68b4c).
 *
 * The test drives the production close sites of src/app.js (the keyboard
 * notebook listener and rop2MenuTouchFrame) with the real notebook model and
 * the real cadence module.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { rop2BrowserKeyIntent } from '../src/ui/rop2/keys.js';
import {
  getRoP2FrameSliceMs, setRoP2DefaultFrameSliceMs, installRoP2DefaultFrameRate,
  installRoP2MenuFrameRate, setRoP2NetworkCadence,
} from '../src/game/rop2/cadence.js';

const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function extractFunction(src, name) {
  const asyncStart = src.indexOf(`async function ${name}(`);
  const start = asyncStart >= 0 ? asyncStart : src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} not found in app.js`);
  let depth = 0;
  for (let i = src.indexOf('{', start); i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`${name} is not closed`);
}

/** The keydown listener of the open notebook (queues the key, drains the queue). */
function extractNotebookKeyListener(src) {
  const marker = 'rop2MenuKeyConsumed = true;';
  const at = src.indexOf(marker);
  assert.ok(at >= 0, 'notebook key listener not found');
  const addEvt = src.lastIndexOf("document.addEventListener('keydown'", at);
  const arrow = src.indexOf('(event) => {', addEvt);
  let depth = 0;
  for (let i = src.indexOf('{', arrow); i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(arrow, i + 1);
    }
  }
  throw new Error('notebook key listener is not closed');
}

function makeHost() {
  const audio = [];
  const menu = createRoP2NativeMenu({});
  const sandbox = {
    canvas: { dataset: {} },
    rop2Menu: menu,
    rop2GameStarted: true,
    rop2SoftkeyStarted: true,
    rop2MenuKeyConsumed: false,
    rop2MenuTouchBusy: false,
    rop2MenuTapDraining: false,
    rop2MenuTapQueue: [],
    rop2InputLive: () => true,
    rop2BrowserKeyIntent,
    executeRoP2MenuIntent: async () => {},
    renderRoP2MenuFrame: async () => {},
    installRoP2DefaultFrameRate,
    rop2Host: { audio: { noteGesture() {}, handle: (e) => audio.push(e) } },
    document: { addEventListener() {} },
  };
  vm.runInNewContext(
    `${extractFunction(appSrc, 'rop2MenuTouchFrame')}
    ${extractFunction(appSrc, 'drainRoP2MenuTapQueue')}
    this.rop2MenuTouchFrame = rop2MenuTouchFrame;
    this.keyListener = ${extractNotebookKeyListener(appSrc)};`,
    sandbox,
  );
  return {
    menu, audio, sandbox,
    async key(key) {
      sandbox.keyListener({ key, preventDefault() {} });
      while (sandbox.rop2MenuTapQueue.length || sandbox.rop2MenuTapDraining) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    },
    touch: (x, y) => sandbox.rop2MenuTouchFrame(x, y),
  };
}

/** The state after a hide/show: ShowNotify left the 20 fps menu rate; the saved speed is 7 fps. */
function stageStuckRate() {
  setRoP2NetworkCadence(false);
  setRoP2DefaultFrameSliceMs(142);
  installRoP2MenuFrameRate();
  assert.equal(getRoP2FrameSliceMs(), 50, 'ShowNotify -> MyTimer_setTimer leaves 50 ms');
}

function resetCadence() {
  setRoP2NetworkCadence(false);
  setRoP2DefaultFrameSliceMs(50);
  installRoP2DefaultFrameRate();
}

const CANCEL_TAP = [200, 372]; // GameMenu cancel zone: closes the root notebook
const gameFrameCalls = (h) => h.audio.filter((e) => e.type === 'gameFrameSetElement').length;

test('S10-01: keyboard close over a pending choice keeps the live 50 ms (GameMenu_Close @0x4996c)', async () => {
  try {
    const h = makeHost();
    stageStuckRate();
    h.menu.open(-1, { selectPopup: true });
    await h.key('Escape');
    assert.equal(h.menu.isOpen(), false, 'the notebook closed');
    assert.equal(getRoP2FrameSliceMs(), 50, 'EventMgr_isSelectPopup != 0 -> no GameFrame_SetElementFunc, period stays 50');
    assert.equal(gameFrameCalls(h), 0, 'GameFrame_SetElementFunc side effects are not run');
  } finally { resetCadence(); }
});

test('S10-01: touch close over a pending choice keeps the live 50 ms (GameMenu_Close @0x4996c)', async () => {
  try {
    const h = makeHost();
    stageStuckRate();
    h.menu.open(-1, { selectPopup: true });
    await h.touch(...CANCEL_TAP);
    assert.equal(h.menu.isOpen(), false, 'the notebook closed');
    assert.equal(getRoP2FrameSliceMs(), 50, 'the choice keeps running at the post-ShowNotify 50 ms');
    assert.equal(gameFrameCalls(h), 0);
  } finally { resetCadence(); }
});

test('S10-01: a close without a pending choice still reinstalls the saved rate (@0x4997c -> @0x43304)', async () => {
  try {
    const hk = makeHost();
    stageStuckRate();
    hk.menu.open(-1);
    await hk.key('Escape');
    assert.equal(hk.menu.isOpen(), false);
    assert.equal(getRoP2FrameSliceMs(), 142, 'keyboard close: GameFrame_SetElementFunc -> setFrameRateDefault');
    assert.equal(gameFrameCalls(hk), 1);

    const ht = makeHost();
    stageStuckRate();
    ht.menu.open(-1);
    await ht.touch(...CANCEL_TAP);
    assert.equal(ht.menu.isOpen(), false);
    assert.equal(getRoP2FrameSliceMs(), 142, 'touch close: same install');
    assert.equal(gameFrameCalls(ht), 1);
  } finally { resetCadence(); }
});
