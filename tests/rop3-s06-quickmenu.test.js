/** S06 — QuickMenu_KeyPressed @0x89a4c notice tails and touch bands. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { rop3QmKey, rop3QmTap, rop3QmSetState } from '../src/render/rop3/quickmenu.js';
import { planRoomSprites3 } from '../src/render/rop3/room.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { makeCanvas, manifest, readJson, ROOT } from './helpers/rop3-s06-assets.js';

function bagQ(bag, sel, state = 1) {
  return {
    bag: [...bag, ...new Array(16 - bag.length).fill(-1)],
    sel, state, cur0: sel, held6: sel, anim: 0, count4: bag.length,
    menuCur: 0, passCur: 0, chars: 0, cm: [[7, 0], [5, 0]], disasm: -1,
  };
}

test('S06-06: the last result notice re-arms the bag tail, not the transient -1', () => {
  const q = bagQ([132, 136], -1, 1);
  const calls = rop3QmKey(q, -5, { nt: true, checkGetItemList: () => 0 });
  const cursor = calls.find((c) => c[0] === 'Cursor_setItemCursor');
  assert.deepEqual(cursor, ['Cursor_setItemCursor', 136, 1],
    'QuickMenu_KeyPressed @0x89b18-@0x89b54 uses Item_getItem(count-1) regardless of sel');
  assert.ok(calls.some((c) => c[0] === 'EventMgr_closeEvtPopup'));
  assert.ok(calls.some((c) => c[0] === 'GameFrame_SetElementFunc'));
});

test('S06-07: a raw notice tap (act -1) still advances the popup', () => {
  const q = bagQ([132, 136], 1, 1);
  const calls = rop3QmTap(q, -1, { nt: true });
  assert.deepEqual(calls, [['MainFrame_KeyPressed', -5]],
    'QuickMenu_checkTouchPoint @0x87b48/0x87c04 tests EventMgr_isNtPopup BEFORE the act range');
});

test('S06-08: QuickMenu and live room share MainFrame counter @0x6e4c4', () => {
  // QuickMenu_initFrame @0x87e64 zeroes MainFrame counter and sets q.frame = 0.
  const q = bagQ([132, 136], 0, 1);
  q.frame = 4;
  q.firstPaint = false;
  const calls = [];
  rop3QmSetState(q, 1, true, null, calls);
  assert.equal(q.frame, 0, 'full setState resets q.frame to 0');
  assert.equal(q.firstPaint, true, 'full setState resets q.firstPaint');
  // MainFrame_InitFrame @0x6e4c4 is internal to the native initFrame call; the
  // port applies the reset when the bag frame is painted (session._mainFrameCount
  // = q.frame), so no synthetic call is appended to the native call list.
  assert.ok(!calls.some((c) => c[0] === 'QuickMenu_initFrame'), 'no synthetic initFrame call entry');

  // Objects_drawObject @0x83c1c: kind-1 overlay advances on even frame count ((counter & 1) === 0).
  const wire = Uint8Array.from([
    0x00, 0x01, 0x01, 0x03, // flags/table, 1 action, 1 dir, 3 cells
    0x01, 0x00, 0x00, 0x00, 0x00, // cell 0
    0x01, 0x00, 0x00, 0x00, 0x00, // cell 1
    0x01, 0x00, 0x00, 0x00, 0x00, // cell 2
  ]);
  const room = {
    imageResources: [0, 1],
    sprites: [],
    objects: { default: [], top: [{ offset: 0, resourceIndex: 1, x: 0, y: 0 }], bottom: [] },
  };
  const deps = (frameCount, motionStates) => ({
    parseDefinition: () => wire,
    containerChildren: () => [{ width: 10, height: 10 }],
    motionStates, advance: true, frameCount,
  });

  const states = new Map();
  const cellAt = (frameCount) => planRoomSprites3(room, deps(frameCount, states))[0]?.drawnCell;

  // Opening frame 0: frameCount = 0 (even) -> draws cell 0 and advances
  assert.equal(cellAt(q.frame), 0, 'opening frame 0 draws initial cell 0');

  // Following frame 1: frameCount = 1 (odd) -> draws cell 1, holds (gateOpen false)
  q.frame = 1;
  assert.equal(cellAt(q.frame), 1, 'following frame 1 draws cell 1 and holds');

  // Frame 2 without reset: would advance. But full setState resets counter to 0!
  rop3QmSetState(q, 1, true, null, calls);
  assert.equal(q.frame, 0, 'reset sets q.frame back to 0');
  assert.equal(cellAt(q.frame), 1, 'frame 0 draws current cell 1 and advances to 2');
  q.frame = 1;
  assert.equal(cellAt(q.frame), 2, 'subsequent frame 1 draws cell 2 and holds');
});

/** Real pack-3 boot on blank art buffers: the room/scene data is the shipped
 *  one, so the kind-1 object in the first room is the shipped visible one. */
function bootRenderer() {
  const dims = new Map(manifest().images.map((img) => [img.src, { width: img.width, height: img.height }]));
  const ctx = makeCanvas(240, 400);
  return {
    ctx,
    async loadImage(src) {
      const d = dims.get(src) ?? { width: 240, height: 320 };
      return { width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
}

async function firstRoomBoot() {
  const boot = await createRoP3Boot({
    renderer: bootRenderer(),
    fetchJson: async (name) => readJson(path.join(ROOT, 'public', 'assets3', name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const s = boot.session;
  boot.enterScene(1);
  for (let guard = 0; guard < 8000; guard += 1) {
    if (s.wait === 'dialogue' && !((s.dialogue?.dwell ?? 0) > 0)) { s.advanceDialogue(); continue; }
    if (s.wait === 'closeUp') { s.releaseCloseUp(); s.tick(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === 'popup') { s.dismissPopup(); continue; }
    if (s.wait === null && s.funcQueue.length === 0) break;
    s.tick(50);
  }
  s.tick(50);
  return { boot, s };
}

test('S06-08b: the production bag painter drives the live room at the shared MainFrame counter @0x6e4c4', async () => {
  const { boot, s } = await firstRoomBoot();
  const firstRoomOps = s.world3Frame ?? [];
  assert.ok(firstRoomOps.some((o) => o.op === 'object' && o.kind === 1),
    'the shipped first room carries the visible kind-1 overlay whose cell gate reads MainFrame_Get @0x83c1c');
  const q = {
    bag: Array(16).fill(-1), state: 1, sel: 0, cur0: 0, count4: 0, held6: 0, init8: 0, anim: 0, disasm: -1,
    mergeItem: -1, partner: -1, menuCur: 0, chars: 0, passCur: 0, frame: 0, loop: 0, cursorItem: -1,
    cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster: [],
  };
  const paint = () => boot.paintQuickMenu({
    q, snapshot: null, elapsedMs: 0,
    text: () => '', itemName: () => '', itemDsc: () => '', charAt: () => -1, charName: () => '', charJob: () => '',
  });
  // Opening frame: QuickMenu_initFrame @0x87e64 zeroes MainFrame, and the SAME
  // frame's Render (Map_drawMap @0x89b80) reads 0, so the kind-1 overlay at
  // 0x83c1c takes the even-count arm and advances after drawing.
  s._mainFrameCount = 7; // a live-room value that must not leak into the bag frame
  q.frame = 0; q.firstPaint = true;
  await paint();
  assert.equal(s._mainFrameCount, 0, 'opening bag frame 0 is the room draw MainFrame counter');
  // Following frame: MainFrame_Process @0x6e4d8 counts to 1; the odd gate holds.
  q.frame = 1; q.firstPaint = false;
  await paint();
  assert.equal(s._mainFrameCount, 1, 'next bag frame 1 is the room draw MainFrame counter');
  // A later full setState emits QuickMenu_initFrame and resets the shared word.
  const calls = [];
  rop3QmSetState(q, 1, true, null, calls);
  assert.equal(q.frame, 0, 'QuickMenu_initFrame resets the bag frame');
  await paint();
  assert.equal(s._mainFrameCount, 0, 'full setState restarts the shared MainFrame counter at 0');
});
