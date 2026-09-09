/** S17-17 — the Collection backdrop phase is the process MainFrame word, not
 *  a per-mount menu clock.
 *
 *  Native (libroomofprey2.arm32):
 *   - MainFrame_Process @0x5bf9c steps the one 0..1001 process word on EVERY
 *     frame, whoever owns the render (@0x5bfac-@0x5bfc8).
 *   - GameMenu_drawBack @0x47fd4 reads it: 0x4801c-0x48028 tests bit0 before
 *     stepping _iLineFrm (@0x48384-@0x483a8, 0..99), and 0x48104-0x48144 takes
 *     the same word modulo 3 for the alternating scanline offset.
 *   - Waiting on the title/main menu therefore shifts the phase used by the
 *     next Collection frame; a private per-mount counter cannot.
 *
 *  The adapter drives the real GameMenu_drawBack state through
 *  rop2DrawBackStep and publishes the painted audit. With the live word at
 *  100 (even) the first Collection frame must step _iLineFrm 0 -> 1 and the
 *  wave rows must be the native 131/285/287; the old private counter's first
 *  frame (1, odd) kept _iLineFrm 0 and drew 132/135/255. At 102 the modulo-3
 *  scanline offset is 0 (the private frame 1 gives 1).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { ROP2_DRAW_BACK } from '../src/render/rop2/menu.js';

function makeContent() {
  return {
    endings: [{ id: 0, title: 'e0', outline: 'o0', dsc: 'b0' }],
    keywords: [{ id: 0, category: 0, roomIdx: 0, subject: 'k0', dsc: 'd0' }],
    chars: [{ id: 0, name: 'c0', job: 'j0' }],
    profiles: [],
    textBanks: {},
    keywordById: new Map(),
    charById: new Map(),
    profileById: new Map(),
    itemById: new Map(),
    roomTitleByMap: new Map(),
  };
}

function recordingCtx() {
  const noop = () => {};
  return {
    globalAlpha: 1, fillStyle: '#000000', fills: [], texts: [],
    save: noop, restore: noop, beginPath: noop, rect: noop, fill: noop,
    clip: noop, arc: noop, moveTo: noop, lineTo: noop, closePath: noop,
    setTransform: noop, translate: noop, scale: noop, clearRect: noop, stroke: noop,
    measureText: (t) => ({ width: String(t).length * 6 }),
    fillRect(x, y, w, h) { this.fills.push({ x, y, w, h, style: this.fillStyle }); },
    fillText(text, x, y) { this.texts.push({ text: String(text), x, y, style: this.fillStyle }); },
  };
}

function mountHub(mainFrame) {
  const published = {};
  const game = { itemSlots: [], collSwitch: 0 };
  const hub = createRoP2CollectionHubAdapter({
    ctx: recordingCtx(),
    publish: (k, v) => { published[k] = String(v); },
    content: () => makeContent(),
    assets: () => ({}),
    session: {
      saveGameState: () => game,
      saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
      collectionMainFrame: () => mainFrame.value,
    },
  });
  assert.equal(hub.mount(), true);
  return { hub, published };
}

function resetDrawBack() {
  ROP2_DRAW_BACK.lineFrm = 0;
  ROP2_DRAW_BACK.frame = 0;
  ROP2_DRAW_BACK.sweepY = 0;
}

test('S17-17 Collection backdrop reads the live MainFrame word (GameMenu_drawBack @0x4801c/@0x48104)', () => {
  resetDrawBack();
  const mainFrame = { value: 100 };
  const { hub } = mountHub(mainFrame);
  hub.tick(50);
  const composed = hub.paint();
  assert.ok(composed, 'paint succeeds');
  assert.equal(hub.status().mainFrame, 100, 'the adapter sees the process word, not its mount frame');
  assert.equal(composed.backdrop.lineFrm, 1,
    'move back means 0 (private first frame 1 is odd, so the native even test never steps _iLineFrm)');
  assert.deepEqual(composed.backdrop.audit.wave.ys, [131, 285, 287],
    'move back means [132,135,255] (_iLineFrm 0, the private-clock row)');
  assert.equal(composed.backdrop.audit.scanlines2.offset, 1, '100 % 3 !== 0 -> odd scanline row');

  resetDrawBack();
  const mainFrame102 = { value: 102 };
  const second = mountHub(mainFrame102);
  second.hub.tick(50);
  const painted = second.hub.paint();
  assert.equal(painted.backdrop.audit.scanlines2.offset, 0,
    'move back means 1 (the private frame 1); MainFrame 102 % 3 === 0');
  assert.equal(painted.backdrop.lineFrm, 1, '102 is even -> _iLineFrm 0 -> 1');
});
