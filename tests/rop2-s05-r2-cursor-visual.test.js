/** Pack 2 round-2 surface S05 (world cursor and input) — cursor visuals.
 *
 * S05-01: Cursor_moveX/Y always tail-call Cursor_checkMapEdge @0x30c7c then
 * Cursor_checkObject @0x306fc (moveX @0x316f4/@0x316fc, moveY @0x313a8/
 * @0x313b0). With no eligible edge checkMapEdge stores 100 in cursor[+0x1e]
 * and tail-calls Cursor_setBeforeCursor @0x30424 (@0x30d04-@0x30d18), which
 * puts the saved examine cursor back. The door arm of Cursor_checkObject
 * (@0x30ba8 image==-1 → @0x30bfc state!=0 → @0x30c08) then calls
 * Cursor_changeFootCursor @0x30108 again, which saves the restored type
 * (@0x30140), runs Cursor_setCursorMot(2,0,0) (@0x3015c: bank-1 cell 0,
 * motion 0), zeroes _iPlayMotCnt (@0x30178) and clears _isFastMotionSet
 * (@0x3017c-@0x30180). Every move that ends on an open door therefore
 * restarts the foot cursor's cell/counter even when the cursor was already
 * showing the foot cursor.
 *
 * The assertions drive the production boot cursor setter (setRoomCursor with
 * the 'refresh' verb) over the shipped pack-2 assets, including the real
 * Cursor_drawCursor cell walk (advanceRoomTick).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'acorn';

import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { createRoP2KeyLatch, ROP2_NOKEY, rop2GameFrameKeyPressed } from '../src/ui/rop2/keylatch.js';
import { ROP2_KEY } from '../src/ui/rop2/keys.js';
import {
  ROP2_EDGE_NONE, ROP2_EVENT_NONE, ROP2_TRIGGER_ENTRY, ROP2_TRIGGER_OK,
  cursorRefreshRoP2, cursorHandoffRescanRoP2, hitTestRoP2, resolveWorldTapRoP2,
} from '../src/game/rop2/cursor2.js';
import { spriteResourceNames } from '../src/render/rop2/room.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** Extract a top-level host function declaration from src/app.js. */
function hostFunction(name) {
  const ast = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  assert.ok(found, `${name} parses`);
  return APP_SOURCE.slice(found.start, found.end);
}

/** Execute the production rop2IdleCursorReset (and its real
 *  rop2PublishRoomCursor → boot.setRoomCursor refresh path) against a real
 *  boot. */
function idleCursorReset(boot, nav, dataset, latch = null) {
  const scope = {
    rop2WorldNavStale: () => false,
    rop2WorldNav: nav,
    rop2: {
      session: boot.session,
      roomCursorVisual: boot.roomCursorVisual,
      toggleRoomCursorType: boot.toggleRoomCursorType,
      setRoomCursorType: boot.setRoomCursorType,
      setRoomCursor: boot.setRoomCursor,
    },
    rop2KeyLatch: latch,
    cursorRefreshRoP2,
    rop2WorldData: () => ({ doors: [], objects: [], zones: [], edgeMap: [] }),
    rop2PublishNavCursor: () => {},
    rop2RepaintAfterTap: async () => {},
    canvas: { dataset },
    ROP2_EDGE_NONE,
  };
  const publishBody = hostFunction('rop2PublishRoomCursor');
  const body = hostFunction('rop2IdleCursorReset');
  return new Function('scope', `with (scope) {
    ${publishBody}
    ${body}
    return rop2IdleCursorReset;
  }`)(scope)();
}

/** Build an executor for src/app.js's GameFrame_Process first-draw rescan block. */
function makeFirstDrawHost(boot, latch) {
  const firstDrawIdx = APP_SOURCE.indexOf('if (rop2FirstDrawPending && animSnap.wait === null');
  assert.ok(firstDrawIdx > 0, 'src/app.js contains the first-draw rescan block');
  let firstDrawDepth = 0;
  let firstDrawEnd = -1;
  for (let i = firstDrawIdx; i < APP_SOURCE.length; i += 1) {
    if (APP_SOURCE[i] === '{') firstDrawDepth += 1;
    else if (APP_SOURCE[i] === '}') {
      firstDrawDepth -= 1;
      if (firstDrawDepth === 0) { firstDrawEnd = i + 1; break; }
    }
  }
  const firstDrawSrc = APP_SOURCE.slice(firstDrawIdx, firstDrawEnd).trim();
  const pubSrc = hostFunction('rop2PublishRoomCursor');
  const objSrc = hostFunction('rop2WorldObjects');
  const dataSrc = hostFunction('rop2WorldData');
  return new Function(
    'rop2', 'rop2KeyLatch', 'cursorHandoffRescanRoP2', 'ROP2_EVENT_NONE', 'spriteResourceNames', 'parseSpriteRecord',
    `
    let rop2WorldAni = null;
    const rop2SpriteDefCache = new Map();
    ${pubSrc}
    ${objSrc}
    ${dataSrc}
    return function runFirstDraw(rop2WorldNav) {
      let rop2FirstDrawPending = true;
      const animSnap = { wait: rop2.session.wait, queue: rop2.session.funcQueue };
      const eventFrameDrained = false;
      ${firstDrawSrc}
      return { rop2FirstDrawPending, rop2WorldNav };
    };
    `,
  )(boot, latch, cursorHandoffRescanRoP2, ROP2_EVENT_NONE, spriteResourceNames, parseSpriteRecord);
}

/** Execute src/app.js's production rop2IdlePressOk and handleRoP2WorldTap against boot. */
function makeWorldInputHost(boot, nav, dataset, latch) {
  const pubSrc = hostFunction('rop2PublishRoomCursor');
  const objSrc = hostFunction('rop2WorldObjects');
  const dataSrc = hostFunction('rop2WorldData');
  const pressSrc = hostFunction('rop2IdlePressOk');
  const tapSrc = hostFunction('handleRoP2WorldTap');
  const scope = {
    rop2: boot,
    rop2KeyLatch: latch,
    rop2WorldNav: nav,
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2WorldOkLatch: null,
    rop2WorldOkSeq: 0,
    rop2WorldOkPending: null,
    rop2WorldAni: null,
    rop2SpriteDefCache: new Map(),
    rop2WorldCameraState: () => 0,
    rop2PublishWorldGate: () => {},
    rop2PublishRoomCamera: () => {},
    rop2PublishNavCursor: () => {},
    rop2RepaintAfterTap: async () => {},
    rop2GameFrameKeyPressed,
    resolveWorldTapRoP2,
    hitTestRoP2,
    spriteResourceNames,
    parseSpriteRecord,
    ROP2_EDGE_NONE,
    ROP2_EVENT_NONE,
    ROP2_TRIGGER_ENTRY,
    ROP2_TRIGGER_OK,
    ROP2_NOKEY,
    ROP2_KEY,
    canvas: { dataset },
    performance,
  };
  return new Function('scope', `with (scope) {
    ${pubSrc}
    ${objSrc}
    ${dataSrc}
    ${pressSrc}
    ${tapSrc}
    return {
      pressOk: () => rop2IdlePressOk(),
      tap: (lx, ly) => handleRoP2WorldTap(lx, ly),
      pendingOk: () => rop2WorldOkPending,
    };
  }`)(scope);
}

async function bootPack2() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP2Boot({ renderer, fetchJson: async (name) => readJson(path.join(ASSETS, name)), href: 'http://localhost/?game=2' });
}

function settle(session, limit = 6000) {
  for (let n = 0; n < limit && !(session.wait === null && session.funcQueue.length === 0); n += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

test('S05-01: a move that ends on an open door restores then re-applies the foot cursor', async () => {
  const boot = await bootPack2();
  const session = boot.session;
  boot.enterScene(1);
  settle(session);
  const sceneId = session.mapId;
  assert.equal(sceneId, 1, 'scene 1 is the room under test');
  const latch = createRoP2KeyLatch();
  const doors = [{ state: 1 }]; // open door: Cursor_checkObject @0x30bfc picks the foot art

  boot.setRoomCursor({ sceneId, x: 125, y: 200, verb: 'init' });
  const enter = boot.setRoomCursor({
    sceneId, x: 125, y: 200, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 0 } }, doors, keyLatch: latch,
  });
  assert.equal(enter.visual.type, 2, 'the open door shows the foot cursor');

  // Let Cursor_drawCursor walk the bank-1 cells (half rate @0x31098): after two
  // frames the foot cell is 1 and _iPlayMotCnt is 2.
  assert.equal(boot.roomCursorShown(), true, 'idle room: the cursor is drawn');
  boot.advanceRoomTick();
  boot.advanceRoomTick();
  const walking = boot.roomCursorVisual();
  assert.deepEqual([walking.cells[1], walking.halfToggle], [1, 2], 'the foot animation advanced');

  // One more move inside the same open door: the native checkMapEdge restore
  // (@0x30d18) + checkObject foot re-apply (@0x30c08) restarts the animation.
  latch.fastMotion = true; // leave the held-move latch armed
  const moved = boot.setRoomCursor({
    sceneId, x: 126, y: 200, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 0 } }, doors, keyLatch: latch,
  });
  assert.equal(moved.visual.type, 2, 'still the foot cursor');
  assert.equal(moved.visual.cells[1], 0, 'Cursor_setCursorMot(2,0,0) @0x3015c resets the bank-1 cell');
  assert.equal(moved.visual.halfToggle, 0, '_iPlayMotCnt @0x30178 := 0');
  assert.equal(moved.visual.motion, 0, '@0x3015c motion 0');
  assert.equal(latch.fastMotion, false, '_isFastMotionSet @0x3017c-@0x30180 cleared');

  // The animation restarts from cell 0 on the next drawn frame.
  boot.advanceRoomTick();
  const restarted = boot.roomCursorVisual();
  assert.equal(restarted.halfToggle, 1, 'the restarted animation counts from zero');
});

test('S05-01: GameFrame_Process first-draw rescan preserves door-0 foot state and OK motion, and restores past missed doors', async () => {
  // GameFrame_Process @0x458b4 -> @0x458f8 firstDraw -> @0x45910 bl Cursor_checkObject @0x306fc:
  // unlike Cursor_moveX/Y, the first-draw rescan runs Cursor_checkObject ALONE
  // (no Cursor_checkMapEdge @0x30c7c). Cursor_setBeforeCursor @0x30424 runs at
  // @0x308a8 only after each MISSED door in the door loop (@0x307ac-@0x308bc).
  // 1) Shipped scene 0, door 0 at (58,58,19,51) opened (SCR_M_00 fn 6 op34 [0,0]):
  //    door 0 hits with 0 prior misses -> cell, halfToggle, fastMotion and an
  //    in-flight foot OK motion all survive the first-draw rescan.
  const boot0 = await bootPack2();
  boot0.enterScene(0);
  settle(boot0.session);
  boot0.session.game.doors[0].state = 1;
  const latch0 = createRoP2KeyLatch();
  const runFirstDraw0 = makeFirstDrawHost(boot0, latch0);

  boot0.setRoomCursor({ sceneId: 0, x: 65, y: 75, verb: 'init' });
  boot0.setRoomCursor({
    sceneId: 0, x: 65, y: 75, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 0, latched: true, eventId: 4 } },
    doors: boot0.session.game.doors, keyLatch: latch0,
  });
  boot0.advanceRoomTick();
  boot0.advanceRoomTick();
  latch0.fastMotion = true;
  assert.deepEqual([boot0.roomCursorVisual().cells[1], boot0.roomCursorVisual().halfToggle], [1, 2]);

  const nav0 = {
    mapId: 0,
    cursor: { x: 65, y: 75, edgeDir: ROP2_EDGE_NONE, eventId: 4, lastDir: 0 },
    camera: { x: 0, y: 0 },
    hover: { kind: 'door', index: 0, latched: true, eventId: 4 },
  };
  assert.equal(runFirstDraw0(nav0).rop2FirstDrawPending, false, 'rescan ran');
  const afterWalkRescan = boot0.roomCursorVisual();
  assert.equal(afterWalkRescan.type, 2, 'door 0 stays foot cursor');
  assert.deepEqual([afterWalkRescan.cells[1], afterWalkRescan.halfToggle], [1, 2],
    'door 0 rescan keeps bank-1 cell and _iPlayMotCnt');
  assert.equal(latch0.fastMotion, true, 'door 0 rescan keeps _isFastMotionSet');

  // Start a foot OK press on door 0, then trigger a first-draw rescan mid-animation:
  // Cursor_doingOkKey must still fire when the foot OK animation finishes.
  boot0.setRoomCursor({ sceneId: 0, x: 65, y: 75, verb: 'press' });
  boot0.advanceRoomTick();
  assert.deepEqual([boot0.roomCursorVisual().motion, boot0.roomCursorVisual().okLatch], [1, 1]);
  runFirstDraw0(nav0);
  const afterOkRescan = boot0.roomCursorVisual();
  assert.deepEqual([afterOkRescan.motion, afterOkRescan.okLatch], [1, 1],
    'door 0 rescan preserves in-flight foot OK motion and +0x21 latch');
  let footOkDone = false;
  for (let frame = 0; frame < 30 && !footOkDone; frame += 1) {
    boot0.advanceRoomTick();
    footOkDone = boot0.takeRoomCursorOkDone();
  }
  assert.equal(footOkDone, true, 'foot OK animation still dispatches Cursor_doingOkKey');

  // 2) Shipped scene 126 opens doors 0 (108,74,21,31) and 2 (177,62,28,74) on entry:
  //    hovering open door 2 misses doors 0 and 1 first (@0x308a8 Cursor_setBeforeCursor),
  //    so the rescan restores then re-applies foot at @0x30c08.
  const boot126 = await bootPack2();
  boot126.enterScene(126);
  settle(boot126.session);
  const latch126 = createRoP2KeyLatch();
  const runFirstDraw126 = makeFirstDrawHost(boot126, latch126);

  boot126.setRoomCursor({ sceneId: 126, x: 185, y: 85, verb: 'init' });
  boot126.setRoomCursor({
    sceneId: 126, x: 185, y: 85, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 2, latched: true, eventId: 4 } },
    doors: boot126.session.game.doors, keyLatch: latch126,
  });
  boot126.advanceRoomTick();
  boot126.advanceRoomTick();
  latch126.fastMotion = true;
  assert.deepEqual([boot126.roomCursorVisual().cells[1], boot126.roomCursorVisual().halfToggle], [1, 2]);

  const nav126 = {
    mapId: 126,
    cursor: { x: 185, y: 85, edgeDir: ROP2_EDGE_NONE, eventId: 4, lastDir: 0 },
    camera: { x: 0, y: 0 },
    hover: { kind: 'door', index: 2, latched: true, eventId: 4 },
  };
  runFirstDraw126(nav126);
  const afterDoor2Rescan = boot126.roomCursorVisual();
  assert.equal(afterDoor2Rescan.type, 2, 'door 2 stays foot cursor');
  assert.deepEqual([afterDoor2Rescan.cells[1], afterDoor2Rescan.halfToggle], [0, 0],
    'missed doors 0..1 restore first, so door 2 re-applies foot from cell 0 / halfToggle 0');
  assert.equal(latch126.fastMotion, false, 'door 2 re-apply clears _isFastMotionSet');
});

test('S05-02: the 1 key with no equipped item leaves the examine animation and its OK latch running', async () => {
  const boot = await bootPack2();
  const session = boot.session;
  boot.enterScene(0);
  settle(session);
  const sceneId = session.mapId;
  const g = session.game;
  assert.equal(g.useData[0], -1, 'nothing equipped after the shipped scene-0 intro');

  // Cursor_pressOkKey @0x30c2c on an inspectable hotspot: motion 1 (the
  // 4-frame examine animation) and cursor[+0x21] := 1 (@0x30c60/@0x30c6c).
  const latch = createRoP2KeyLatch();
  boot.setRoomCursor({ sceneId, x: 120, y: 120, verb: 'init' });
  boot.setRoomCursor({
    sceneId, x: 120, y: 120, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'zone', index: 0, latched: true } }, doors: [], keyLatch: latch,
  });
  boot.setRoomCursor({ sceneId, x: 120, y: 120, verb: 'press' });
  const pressed = boot.roomCursorVisual();
  assert.deepEqual([pressed.motion, pressed.okLatch], [1, 1], 'the examine animation is running');

  // GameFrame_KeyProc '1' @0x44f50: GameData_initUseChar then
  // Cursor_changeCursor(0) @0x30198. item index -1 chooses divisor 1
  // (@0x301c8-@0x301d4), stores type 0 and returns at @0x301f4 without
  // Cursor_setCursorMot.
  const nav = {
    mapId: sceneId, block: session.camFx,
    view: { mapW: 240, mapH: 400, showX: 0, showY: 50, showW: 240, showH: 300, camX: 0, camY: 50, maxCamX: 0, maxCamY: 100, scrollX: 0, scrollY: 1 },
    cursor: { type: 0, x: 120, y: 120, edgeDir: ROP2_EDGE_NONE, lastDir: 0 },
    camera: { x: 0, y: 50 },
    hover: { kind: 'zone', index: 0, latched: true },
  };
  const dataset = {};
  assert.equal(idleCursorReset(boot, nav, dataset), 'world:cursor-reset:latch', 'the hover survives the toggle');
  const afterKey1 = boot.roomCursorVisual();
  assert.equal(afterKey1.type, 0, 'the type byte is still the examine cursor');
  assert.equal(afterKey1.motion, 1, 'Cursor_setCursorMot is skipped: the examine animation keeps running');
  assert.equal(afterKey1.okLatch, 1, 'cursor[+0x21] survives the no-item toggle');
  assert.equal(g.useData[0], -1, 'nothing became equipped');

  // The running animation reaches its last cell: Cursor_drawCursor calls
  // Cursor_doingOkKey (@0x31124), which clears the latch and returns to idle.
  let okDone = false;
  for (let frame = 0; frame < 6 && !okDone; frame += 1) {
    boot.advanceRoomTick();
    okDone = boot.takeRoomCursorOkDone();
  }
  assert.equal(okDone, true, 'the examine animation still dispatches on its last drawn frame');
  assert.equal(boot.roomCursorVisual().motion, 0, 'Cursor_doingOkKey returns the cursor to idle');
  assert.equal(boot.roomCursorVisual().okLatch, 0, 'and clears the OK latch');
});

test('S05-06: a retained-item 1-key toggle keeps the cancelled examine OK latch', async () => {
  const boot = await bootPack2();
  const session = boot.session;
  boot.enterScene(1);
  settle(session);
  const sceneId = session.mapId;
  const g = session.game;
  const latch = createRoP2KeyLatch();

  // Cursor_setItemCursor @0x30280 through the production setter: a retained
  // equipped item and the item cursor (type 1).
  boot.setRoomCursor({ sceneId, x: 120, y: 200, verb: 'init' });
  boot.setRoomCursorItem(5, 0);
  assert.equal(g.useData[0], 5, 'item 5 is equipped');
  assert.equal(boot.roomCursorVisual().type, 1, 'the item cursor is selected');

  const nav = {
    mapId: sceneId, block: session.camFx,
    view: { mapW: 240, mapH: 400, showX: 0, showY: 50, showW: 240, showH: 300, camX: 0, camY: 50, maxCamX: 0, maxCamY: 100, scrollX: 0, scrollY: 1 },
    cursor: { type: 1, x: 120, y: 200, edgeDir: ROP2_EDGE_NONE, lastDir: 0 },
    camera: { x: 0, y: 50 },
    hover: null,
  };
  const dataset = {};
  // First '1': Cursor_changeCursor @0x301f8-0x30208 runs
  // Cursor_setCursorMot(0,0,0), back to the hand cursor with the item kept.
  idleCursorReset(boot, nav, dataset, latch);
  nav.cursor = { ...boot.roomCursorVisual(), x: 120, y: 200, edgeDir: ROP2_EDGE_NONE };
  assert.equal(boot.roomCursorVisual().type, 0, 'hand cursor selected');
  assert.equal(g.useData[0], 5, 'the item stays equipped');

  // Start the 4-frame examine animation (Cursor_pressOkKey @0x30c2c).
  boot.setRoomCursor({ sceneId, x: 120, y: 200, verb: 'press' });
  assert.deepEqual([boot.roomCursorVisual().motion, boot.roomCursorVisual().okLatch], [1, 1]);

  // '1' during the animation: item != -1 reaches Cursor_setCursorMot(type,0,0)
  // (@0x301f8-@0x30208), which cancels the motion but never writes +0x21.
  idleCursorReset(boot, nav, dataset, latch);
  const afterKey1 = boot.roomCursorVisual();
  assert.equal(afterKey1.type, 1, 'the toggle switches to the item cursor');
  assert.equal(afterKey1.motion, 0, 'Cursor_setCursorMot cancels the examine animation');
  // ORIGINAL-BUG P2-S05-R2-06: the cancelled animation leaves +0x21 set.
  assert.equal(afterKey1.okLatch, 1, 'cursor[+0x21] survives (the original bug)');

  // Cursor_pressOkKey @0x30c44-@0x30c4c returns on any nonzero +0x21: the OK
  // key stays dead, and no Cursor_doingOkKey frame can dispatch.
  for (let frame = 0; frame < 8; frame += 1) {
    boot.advanceRoomTick();
    assert.equal(boot.takeRoomCursorOkDone(), false, 'no OK motion means no dispatch');
  }
  boot.setRoomCursor({ sceneId, x: 120, y: 200, verb: 'press' });
  assert.deepEqual([boot.roomCursorVisual().motion, boot.roomCursorVisual().okLatch], [0, 1],
    'the following OK is refused by the stale latch');

  // GameFrame_Process first-draw rescan (@0x458f8 -> @0x45910 bl Cursor_checkObject @0x306fc,
  // e.g. returning from menu / quicksave / event drain) never writes cursor[+0x21],
  // so the stale OK latch MUST survive the rescan and keep rop2IdlePressOk dead.
  const runFirstDraw = makeFirstDrawHost(boot, latch);
  const inputHost = makeWorldInputHost(boot, nav, dataset, latch);
  assert.equal(runFirstDraw(nav).rop2FirstDrawPending, false, 'first-draw rescan ran');
  assert.equal(boot.roomCursorVisual().okLatch, 1,
    'Cursor_checkObject @0x306fc first-draw rescan preserves the stale +0x21 OK latch');
  assert.equal(await inputHost.pressOk(), 'world:ok-latched',
    'Cursor_pressOkKey @0x30c44-@0x30c4c still refuses OK after the first-draw rescan');
  assert.equal(inputHost.pendingOk(), null, 'no pending OK action armed while +0x21 is set');
  assert.deepEqual([boot.roomCursorVisual().motion, boot.roomCursorVisual().okLatch], [0, 1]);

  // Cursor_forTouchMoveY @0x31618-@0x31634 clears a stale +0x21 BEFORE its Y-band
  // test (@0x31638), so even an outside-show-rect tap clears the stale latch.
  assert.equal(await inputHost.tap(120, 10), 'world:consume-outside-map');
  assert.equal(boot.roomCursorVisual().okLatch, 0,
    'Cursor_forTouchMoveY clears stale +0x21 even when Y misses showY');

  // Re-create the stale latch once more and verify a movement refresh clears it too
  // (Cursor_moveAndCheck @0x31cb8-@0x31cd4), re-enabling OK presses.
  idleCursorReset(boot, nav, dataset, latch); // back to type 0 with item 5 retained
  nav.cursor = { ...boot.roomCursorVisual(), x: 120, y: 200, edgeDir: ROP2_EDGE_NONE };
  boot.setRoomCursor({ sceneId, x: 120, y: 200, verb: 'press' });
  idleCursorReset(boot, nav, dataset, latch);
  assert.deepEqual([boot.roomCursorVisual().motion, boot.roomCursorVisual().okLatch], [0, 1]);
  boot.setRoomCursor({
    sceneId, x: 125, y: 200, verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: null } }, doors: [], keyLatch: latch,
  });
  assert.equal(boot.roomCursorVisual().okLatch, 0, 'a movement refresh clears the stale latch');
  assert.notEqual(await inputHost.pressOk(), 'world:ok-latched', 'OK key works again once cleared');
  assert.deepEqual([boot.roomCursorVisual().motion, boot.roomCursorVisual().okLatch], [1, 1]);
});
