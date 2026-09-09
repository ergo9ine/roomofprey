/** S06 host proofs: the real ?game=3 app driven through the committed
 *  DOM/canvas stubs (tests/helpers/rop3-s06-host.js). Each test names the
 *  native owner whose frame/output it observes. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootToRoom } from './helpers/rop3-s06-host.js';
import { decodeTouchLayout } from '../src/resources/rop3/touch-layout.js';
import { readJson, ROOT } from './helpers/rop3-s06-assets.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import path from 'node:path';

let room = null;
test('boot the real pack-3 host into the first room', async () => {
  room = await bootToRoom();
  assert.ok(room, 'host booted');
  assert.ok(Number.isInteger(Number(room.canvas.dataset.rop3Map)), 'in a map');
});

const key = (k) => room.doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
const press = async (k) => {
  key(k);
  await room.flushFrames(1);
  room.doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
};
async function openMenu() {
  await press('Escape');
  await room.flushFrames(24);
  assert.equal(room.canvas.dataset.rop3Menu, 'open', 'GameMenu_OnMsgOpen @0x59108');
}
async function selectTab(tab) {
  for (let i = 0; i < tab; i += 1) { key('ArrowRight'); await room.flushFrames(8); }
}
async function openLeaf() {
  await press('Enter');
  await room.flushFrames(40);
  assert.ok(['char', 'keyword', 'timeline', 'opt', 'sys'].includes(room.canvas.dataset.rop3Leaf), 'a GameMenu leaf owns the element');
}
async function resetShell() {
  for (let i = 0; i < 6; i += 1) {
    const leaf = room.canvas.dataset.rop3Leaf;
    const menu = room.canvas.dataset.rop3Menu;
    if (leaf !== undefined && leaf !== 'closed') { await press('Escape'); await room.flushFrames(40); continue; }
    if (menu === 'open' || menu === 'closing') { await press('Escape'); await room.flushFrames(40); continue; }
    return;
  }
}

test('S06-17: interrupting the close and returning leaves no stale closing flag', async () => {
  await openMenu();
  assert.equal(room.canvas.dataset.rop3MenuTab, '0');
  await press('Escape'); // CLR -> UI2 close
  await room.flushFrames(1);
  assert.equal(room.canvas.dataset.rop3Menu, 'closing');
  key('Enter'); // OK in UI2 selects the current tab (GameMenu_KeyPressed @0x56520-@0x5652c)
  await room.flushFrames(40);
  assert.equal(room.canvas.dataset.rop3Leaf, 'char', 'the close was interrupted by the char leaf');
  await press('Escape'); // DetailMenu_Close
  await room.flushFrames(30);
  await press('Escape'); // must start a NEW close, not hit a stale flag
  await room.flushFrames(1);
  assert.equal(room.canvas.dataset.rop3Menu, 'closing', 'the second CLR drives UI2 again');
  await room.flushFrames(40);
  assert.equal(room.canvas.dataset.rop3Menu, 'closed', 'the menu really closes');
});

test('S06-18: closing a settled in-menu leaf restores UI3 and closes the paper (6->5)', async () => {
  await openMenu();
  await openLeaf();
  await room.flushFrames(30); // let the char paper settle at 6
  const before = room.canvas.dataset.rop3MenuPaper ?? '';
  await press('Escape'); // CLR on the char leaf -> DetailMenu_Close @0x59224
  await room.flushFrames(2);
  assert.match(String(room.canvas.dataset.rop3MenuUi), /^3->/, 'GameMenu_OnMsgOpen + changeGmUiState(3) @0x59258-70');
  assert.match(String(room.canvas.dataset.rop3MenuPaper), /^5:/, `GameMenu_closePaperMot 6->5 @0x521f8 (was ${before})`);
  assert.equal(room.canvas.dataset.rop3Leaf, 'closed');
});

test('S06-12: an op62 banner frame paints no room HUD band or clock strip', () => {
  const banners = room.samples.filter((s) => typeof s.title === 'string' && s.title.startsWith('banner:'));
  assert.ok(banners.length > 0, 'the opening script ran at least one op62 banner frame');
  const painted = banners.filter((s) => s.title !== 'banner:off');
  assert.ok(painted.length > 0, 'banner states 0..20 were painted');
  for (const s of painted) {
    assert.equal(s.hud, 'band:suppressed:title', `banner frame ${s.title}: EventMgr_Render owns the frame (no drawGameBotUI)`);
    assert.equal(s.clock, 'strip:suppressed:title', `banner frame ${s.title}: no GameFrame_drawTimer on the EventMgr frame`);
  }
});

test('S06-03: a HUD key held through cursor motion executes when the gate opens', async () => {
  await resetShell();
  key('Enter');
  await room.flushFrames(1);
  room.doc.dispatch('keyup', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  // Enter held across 1 frame enters Cursor mot == 1, which closes the KeyProc gate
  const cur = JSON.parse(room.canvas.dataset.rop3WorldCursor ?? '{}');
  assert.equal(cur.mot, 1, 'cursor in motion');
  key('3'); // pressed while Cursor_getCursorMot()==1 -> GameFrame_KeyPressed latches it
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:pending:0x33', 'key 3 queued behind closed gate');
  await room.flushFrames(30);
  assert.equal(room.canvas.dataset.rop3Leaf, 'item', 'the latched key runs from the per-frame GameFrame_KeyProc once the gate opens');
  key('3');
  await room.flushFrames(8);
  room.doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(4);
  await resetShell();
});

test('S06-03: GameFrame_KeyReleased @0x511fc clears latch so a key released before gate opens does not fire', async () => {
  await resetShell();
  key('Enter');
  await room.flushFrames(1);
  room.doc.dispatch('keyup', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  // Cursor mot == 1 closes the gate. Press and release '3' while the gate is closed.
  const cur = JSON.parse(room.canvas.dataset.rop3WorldCursor ?? '{}');
  assert.equal(cur.mot, 1, 'cursor in motion');
  key('3');
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:pending:0x33');
  room.doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  // The keyup synchronously clears the latch (_iKeyCode = -9999 @0x511fc).
  // When cursor motion finishes and gate reopens, the bag must NOT open.
  await room.flushFrames(31);
  assert.notEqual(room.canvas.dataset.rop3Leaf, 'item', 'bag never opened because release cleared latch');
  await resetShell();
});

test('S06-03: CLR/-16 respects latch: ArrowUp held rejects Escape and 3 queued rejects Escape', async () => {
  await resetShell();
  // Probe E: ArrowUp held (latch occupied -> key rejected @0x50584)
  key('ArrowUp');
  key('Escape');
  assert.notEqual(room.canvas.dataset.rop3Menu, 'open', 'Escape rejected while ArrowUp occupies latch @0x50584');
  room.doc.dispatch('keyup', { key: 'ArrowUp', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(2);
  await resetShell();

  // Probe E2: 3 queued while gate closed, then Escape in same frame
  key('Enter');
  await room.flushFrames(1);
  room.doc.dispatch('keyup', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  key('3'); // queued
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:pending:0x33');
  key('Escape'); // rejected while 3 occupies latch
  assert.notEqual(room.canvas.dataset.rop3Menu, 'open', 'Escape rejected while 3 occupies latch');
  await room.flushFrames(31);
  await resetShell();
});

test('S06-03: CLR/-16 queues when gate is closed and HUD tap bypasses key latch', async () => {
  await resetShell();
  const tapSoftkey = () => { room.canvas.fire('pointerdown', 210, 385); room.canvas.fire('pointerup', 210, 385); };
  // Native rule (MainFrame_PointPress @0x6e464): HUD taps bypass the key latch and queue via touch path
  key('ArrowUp');
  tapSoftkey();
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:0x-10:queued', 'HUD tap queues via touch path bypassing key latch');
  room.doc.dispatch('keyup', { key: 'ArrowUp', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(2);
  assert.equal(room.canvas.dataset.rop3Menu, 'open', 'GameMenu opens after keyup and frames');
  await resetShell();

  // Gate closed: tapSoftkey (-16) queues and opens GameMenu after gate reopens
  key('Enter');
  await room.flushFrames(1);
  room.doc.dispatch('keyup', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  tapSoftkey();
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:0x-10:queued', 'act 15005 queued behind closed gate');
  assert.notEqual(room.canvas.dataset.rop3Menu, 'open', 'GameMenu not opened yet');
  await room.flushFrames(31);
  assert.equal(room.canvas.dataset.rop3Menu, 'open', 'GameMenu opens once gate opens');
  await resetShell();
});

test('S06-03: GameFrame_KeyPressed keeps ONE latch — a second press is rejected and the first still runs', () => {
  // Real VM latch/KeyProc owner (the host hudKey seam delegates to it).
  const map = { id: 92, sceneId: 92, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, hex: '' }] }, functions: { count: 0, chunks: [] }, strings: { entries: [] } };
  const s = new RoP3GameSession({ maps: [map], sprites: [], imageIds: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(92);
  const fired = [];
  s.world3HudKey = (k) => fired.push(k);
  s.game.titleBannerStep = 0; // banner gate closed (@0x50f18: bit 7 clear)
  assert.equal(s.world3KeyDown(0x33, 0), true, 'KeyPressed(3) latches the free word');
  assert.equal(s.world3KeyDown(-1, 10), false, 'KeyPressed(UP) is rejected while the one latch is occupied @0x50584');
  assert.equal(s._world3KeyProc(), false, 'the closed banner gate keeps the latch (@0x50f20 pop without the consume store)');
  assert.equal(s._world3Key, 0x33, 'the queued 3 survives the rejected UP and the blocked frame');
  s.game.titleBannerStep = -1; // banner gate opens
  assert.equal(s._world3KeyProc(), true, 'the next KeyProc runs the retained key');
  assert.deepEqual(fired, [0x33], 'the bag shortcut (0x33) is the key that fires, not UP');
});

test('S06-03: with an open gate, KeyPressed(1) latches and rejects a second key before the tick', async () => {
  await resetShell();
  key('1');
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:pending:0x31', 'key 1 latched in pending state');
  key('ArrowUp');
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:pending:0x31', 'ArrowUp is rejected while latch is occupied @0x50584');
  await room.flushFrames(2);
  assert.equal(room.canvas.dataset.rop3MenuKey, 'hud:0x31:world:cursor-reset:open', 'latch cleared after KeyProc runs key 1 @0x5112c');
  await resetShell();
});

test('S06-03b: an idle HUD shortcut keydown only latches and dispatches on next frame process', async () => {
  await resetShell();
  delete room.canvas.dataset.rop3QmFrame; // a stale frame from an earlier bag is not this bag's first ink
  key('3');
  // GameFrame_KeyPressed @0x50554 only latches the shortcut into _world3Key;
  // immediately after keydown, leaf is not yet opened before GameFrame_Process runs.
  assert.notEqual(room.canvas.dataset.rop3Leaf, 'item', 'keydown only latches shortcut; leaf not open yet');
  // The next GameFrame_Process runs KeyProc @0x50ed8 and arms the leaf; the
  // bag's first ink is frame 0 (QuickMenu_initFrame reset + firstPaint) once
  // the host's asynchronous room snapshot capture resolves.
  let firstBagFrame = null;
  for (let i = 0; i < 8 && firstBagFrame === null; i += 1) {
    await room.flushFrames(1);
    if (room.canvas.dataset.rop3QmFrame !== undefined) firstBagFrame = room.canvas.dataset.rop3QmFrame;
  }
  try {
    assert.equal(room.canvas.dataset.rop3Leaf, 'item', 'leaf open on next GameFrame_Process');
    assert.equal(firstBagFrame, '0', 'first painted bag frame is 0 (QuickMenu_initFrame @0x87e64 resets word inside Process)');
  } finally {
    // Close bag
    key('3');
    await room.flushFrames(8);
    room.doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
    await room.flushFrames(4);
    await resetShell();
  }
});

test('S06-08: keys 7/9 stay inside the open bag', async () => {
  await resetShell();
  key('3');
  await room.flushFrames(10);
  assert.equal(room.canvas.dataset.rop3Leaf, 'item');
  await press('7');
  await room.flushFrames(6);
  assert.equal(room.canvas.dataset.rop3Leaf, 'item', 'QuickMenu_InvenKey @0x897fc has no 0x37 arm');
  await press('9');
  await room.flushFrames(6);
  assert.equal(room.canvas.dataset.rop3Leaf, 'item', 'nor a 0x39 arm');
  key('3');
  await room.flushFrames(6);
  room.doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(4);
});

test('S06-10: the first painted bag frame is frame 0 (slide-in y = -103)', async () => {
  await resetShell();
  delete room.canvas.dataset.rop3QmFrame;
  key('3');
  let first = null;
  for (let i = 0; i < 25 && first === null; i += 1) {
    await room.flushFrames(1);
    first = room.canvas.dataset.rop3QmFrame ?? null;
  }
  try {
    assert.equal(first, '0', 'QuickMenu_Render reads the reset frame 0 on first paint (QuickMenu_initFrame @0x87e64)');
  } finally {
    key('3');
    await room.flushFrames(8);
    room.doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
    await room.flushFrames(4);
    await resetShell();
  }
});

test('S06-19: CLR leaves the manual-save notice, and the next SysMenu entry cancels it', async () => {
  await resetShell();
  await openMenu();
  await selectTab(4);
  await press('Enter'); // SysMenu leaf
  await room.flushFrames(40);
  assert.equal(room.canvas.dataset.rop3Leaf, 'sys');
  key('ArrowDown'); await room.flushFrames(4);
  await press('Enter'); // Save row 1 -> SysMenu_select @0x56774 starts the save
  await room.flushFrames(0);
  assert.equal(room.canvas.dataset.rop3Quicksave, 'saving');
  await press('Escape'); // SysMenu_KeyPressed -16 @0x59760 tail-calls DetailMenu_Close
  await room.flushFrames(1);
  assert.equal(room.canvas.dataset.rop3Leaf, 'closed', 'the save message is not modal for CLR');
  await room.flushFrames(12);
  assert.equal(room.canvas.dataset.rop3Quicksave, 'saving', 'SysMenu_ProcessSave does not run with the leaf closed (write deferred)');
  await press('Enter'); // reopen the sys leaf -> SysMenu_OnMsgOpen @0x555e8 zeroes step/state
  await room.flushFrames(60);
  assert.equal(room.canvas.dataset.rop3Quicksave, 'idle',
    'SysMenu_OnMsgOpen @0x555e8-@0x555f4 cancels the parked notice; the deferred write never resumes');
  assert.equal(room.canvas.dataset.rop3MenuPopup, 'closed', 'the notice does not survive the entry');
  await press('Escape');
  await room.flushFrames(30);
  await press('Escape');
  await room.flushFrames(30);
  await resetShell();
});

function gmZone(act) {
  const rec = readJson(path.join(ROOT, 'public', 'assets3', 'shell-records.json')).records['td/T_D_GM'];
  const layout = decodeTouchLayout(Uint8Array.from(rec.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), { name: 'td/T_D_GM' });
  for (const pg of [0x0c, 0x0d]) {
    const page = layout.pages[pg];
    const z = page?.zones?.find((zn) => zn.act === act);
    if (z) return { x: Math.round((z.absX1 + z.absX2) / 2), y: Math.round((z.absY1 + z.absY2) / 2) };
  }
  return null;
}

test('S06-24: holding the timeline touch arrow repeats after 500 ms', async () => {
  await resetShell();
  await openMenu();
  await selectTab(2);
  await press('Enter');
  await room.flushFrames(80);
  assert.equal(room.canvas.dataset.rop3Leaf, 'timeline');
  const down = gmZone(15007);
  assert.ok(down, 'T_D_GM page 12/13 supplies the DOWN arrow');
  room.canvas.fire('pointerdown', down.x, down.y);
  room.canvas.fire('pointerup', down.x, down.y);
  await room.flushFrames(4);
  const start = Number(/time:(-?\d+)/.exec(room.canvas.dataset.rop3LeafExtra ?? '')?.[1]);
  assert.ok(Number.isInteger(start), 'the first tap publishes the live row');
  const realNow = Date.now;
  const baseNow = Date.now();
  let fakeNow = baseNow;
  Date.now = () => fakeNow;
  try {
    room.canvas.fire('pointerdown', down.x, down.y);
    for (let i = 0; i < 20; i += 1) { fakeNow += 100; await room.flushFrames(1); }
    const held = Number(/time:(-?\d+)/.exec(room.canvas.dataset.rop3LeafExtra ?? '')?.[1]);
    room.canvas.fire('pointerup', down.x, down.y);
    await room.flushFrames(4);
    assert.ok(held >= start + 2, `TimeLine_KeyProc @0x59f6c repeats after 500 ms (start ${start}, held ${held})`);
  } finally {
    const elapsedFake = fakeNow - baseNow;
    Date.now = () => realNow() + elapsedFake; // keep advancing with the frame wall clock
  }
  await press('Escape');
  await room.flushFrames(30);
  await press('Escape');
  await room.flushFrames(40);
});

test('S06-26: backgrounding over the bag keeps counting playtime', async () => {
  await resetShell();
  key('3');
  await room.flushFrames(10);
  assert.equal(room.canvas.dataset.rop3Leaf, 'item');
  const before = Number(room.canvas.dataset.rop3PlayTimeMs ?? 0);
  const realNow = Date.now;
  const startNow = Date.now();
  let fake = startNow;
  Date.now = () => fake;
  try {
    room.doc.hidden = true;
    room.doc.dispatch('visibilitychange', {});
    fake += 10000;
    room.doc.hidden = false;
    room.doc.dispatch('visibilitychange', {});
  } finally {
    const elapsedFake = fake - startNow;
    Date.now = () => realNow() + elapsedFake; // keep advancing with the frame wall clock
  }
  // Native rule (classes.dex queueKey m188 @0x3cea8 / resume-on-GL m205 @0x3d254):
  // key input is dropped while guestPaused until the first resumed GL frame.
  await room.flushFrames(2);
  key('3'); // close the bag
  await room.flushFrames(6);
  room.doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(4);
  await press('Escape'); // open the menu -> PlaytimePause(1) folds the run
  await room.flushFrames(20);
  const after = Number(room.canvas.dataset.rop3PlayTimeMs ?? 0);
  assert.ok(after - before >= 9000, `hidden bag interval counted (before ${before}, after ${after})`);
  await press('Escape');
  await room.flushFrames(30);
});

test('S06-09: phone key 0 dismisses a QuickMenu failure page', async () => {
  await resetShell();
  key('3');
  await room.flushFrames(12);
  assert.equal(room.canvas.dataset.rop3Leaf, 'item');
  key('ArrowDown'); room.doc.dispatch('keyup', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(4);
  key('ArrowLeft'); room.doc.dispatch('keyup', { key: 'ArrowLeft', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(4);
  await press('Enter'); // disassemble a row-less item -> setState(5,0) @0x69e6c
  await room.flushFrames(8);
  assert.equal(room.canvas.dataset.rop3QmState, '5', 'the failure page owns the frame');
  await press('0'); // QuickMenu_KeyPressed @0x89a74: state5 -> setState(0,0), key value ignored
  await room.flushFrames(6);
  assert.equal(room.canvas.dataset.rop3QmState, '0', 'any phone key dismisses the failure page');
  await press('3');
  await room.flushFrames(8);
  room.doc.dispatch('keyup', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  await room.flushFrames(4);
  await resetShell();
});
