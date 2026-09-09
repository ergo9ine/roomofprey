/** S11-05 — an item cursor confirmation dispatches its event inside the
 *  GameFrame render pass; the new EventMgr layer is painted on the NEXT
 *  native render, not in the confirming frame.
 *
 *  Native: `MainFrame_Render @0x5b80c` loads the installed render callback
 *  once (0x5b81c-0x5b824) and calls it; it never re-enters a replacement
 *  callback installed during that call. `GameFrame_Render @0x45850` draws
 *  Map_drawMap @0x5f0a8 (whose Cursor_drawCursor @0x30eb8 draws the item icon
 *  at 0x3113c and, motion 1, calls Cursor_doingOkKey @0x30dd4 at 0x31170),
 *  then drawUI @0x42b0c and the rest of the room HUD. The event dispatched by
 *  Cursor_doingOkKey (EventMgr_OnEventMsgOkKey @0x3f9e8) installs the
 *  EventMgr renderer for the following MainFrame_Render.
 *
 *  The port dispatched and repainted in the same slice. These tests drive the
 *  production rop2RunWorldOkDone / rop2RepaintNow / syncRoP2SurfaceTransitions
 *  functions extracted from src/app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { createRoP2Boot } from '../src/game/rop2/boot.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

function extractFunctions(names) {
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && names.includes(node.id?.name)) {
      found.set(node.id.name, SOURCE.slice(node.start, node.end));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) if (!found.has(name)) throw new Error(`missing ${name} in src/app.js`);
  return [...found.values()].join('\n');
}

test('guest words: the GameFrame render dispatches during its own pass', () => {
  assert.equal(u32(0x5b81c), 0xe7923003, 'MainFrame_Render loads the installed render slot');
  assert.equal(u32(0x5b824), 0xe593f000, 'and tail-calls exactly that callback');
  assert.equal(branchTarget(0x45858), 0x5f0a8, 'GameFrame_Render draws Map_drawMap first');
  assert.equal(branchTarget(0x4585c), 0x42b0c, 'then drawUI');
  assert.equal(branchTarget(0x3113c), 0x56794, 'Cursor_drawCursor draws the item icon');
  assert.equal(branchTarget(0x31170), 0x30dd4, 'and calls Cursor_doingOkKey for motion 1');
});

function repaintEnv(flag) {
  const calls = { rooms: [], dialogue: 0, overlays: 0, timer: [], ptone: 0 };
  const snap = {
    error: null, mapId: 0, wait: 'dialogue', dialogue: { rawText: '관찰했다.' }, queue: [], skipping: false,
  };
  const scope = {
    rop2RenderOwnedEventPending: flag,
    rop2GameStarted: true,
    rop2Mini: null,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2: {
      session: { snapshot: () => snap },
      renderRoom: async (options) => {
        calls.rooms.push(options);
        return { spritesDrawn: 0, partsDrawn: 0, mapId: 0, bgW: 240, bgH: 400, mapDeleted: false, mapFade: null, camFx: null, fx: null, cellsAdvanced: false };
      },
      ensureDialogueArt: async () => {},
      paintDialogue: () => { calls.dialogue += 1; return { pageIndex: 0, pageCount: 1, hasMore: false }; },
      paintPTone: () => { calls.ptone += 1; },
    },
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2Host: { select: { invalidate() {} } },
    publishRoP2BandAudit() {},
    syncRoP2DialoguePaging() {},
    paintRoP2Overlays() { calls.overlays += 1; },
    paintRoP2RoomTimerHud(force) { calls.timer.push(force === true); },
    canvas: { dataset: {} },
    renderRoP2MenuFrame: async () => {},
  };
  const run = new Function('scope', `with (scope) {
    ${extractFunctions(['rop2RepaintNow'])}
    return rop2RepaintNow;
  }`)(scope);
  return { calls, scope, run };
}

test('S11-05: the confirming repaint keeps the GameFrame layer and defers the event layer', async () => {
  const env = repaintEnv(true);
  await env.run();
  assert.equal(env.calls.rooms.length, 1);
  assert.equal(env.calls.rooms[0].frameOwnerHold, true, 'the room/HUD/icon GameFrame pass still runs');
  assert.equal(env.calls.dialogue, 0, 'no new dialogue paint in the confirming slice');
  assert.equal(env.calls.overlays, 0, 'no acquisition/select overlay paint either');
  assert.deepEqual(env.calls.timer, [true], 'the GameFrame drawTimer tail still runs');
  assert.equal(env.calls.ptone, 0, 'EventMgr ptone waits for the next render');
});

test('S11-05: the next render paints the installed EventMgr layer normally', async () => {
  const env = repaintEnv(false);
  await env.run();
  assert.equal(env.calls.rooms[0].frameOwnerHold, false);
  assert.equal(env.calls.dialogue, 1, 'the dialogue is painted on the following render');
  assert.equal(env.calls.overlays, 1);
  assert.equal(env.calls.timer.length, 0, 'the timer rides paintRoP2Overlays');
  assert.equal(env.calls.ptone, 1);
});

test('S11-05: syncRoP2SurfaceTransitions holds the wait transition for one frame', () => {
  const calls = { repaint: 0, published: 0 };
  const scope = {
    rop2GameStarted: true,
    rop2PrevWait: null,
    rop2RenderOwnedEventPending: true,
    rop2Mini: null,
    rop2SessionTickedThisSlice: false,
    rop2: { session: { snapshot: () => ({ error: null, wait: 'dialogue', skipping: false }) } },
    rop2RepaintAfterTap: () => { calls.repaint += 1; return Promise.resolve(); },
    rop2PublishWaitState: () => { calls.published += 1; },
  };
  const sync = new Function('scope', `with (scope) {
    ${extractFunctions(['syncRoP2SurfaceTransitions'])}
    return syncRoP2SurfaceTransitions;
  }`)(scope);
  sync();
  assert.equal(scope.rop2PrevWait, null, 'the transition is not classified in the confirming slice');
  assert.equal(calls.repaint, 0);
  scope.rop2RenderOwnedEventPending = false;
  sync();
  assert.equal(scope.rop2PrevWait, 'dialogue', 'the next slice sees the new wait');
  assert.equal(calls.repaint, 1, 'and repaints it exactly once');
});

test('S11-05: rop2RunWorldOkDone marks the render-owned dispatch', async () => {
  const calls = { dispatch: 0, drain: 0 };
  const session = {
    mapId: 0,
    camFx: null,
    game: { liveCursorType: 0 },
    effects: [],
    dispatchEvent() { calls.dispatch += 1; return true; },
  };
  const scope = {
    rop2RenderOwnedEventPending: false,
    rop2WorldOkPending: { okSeq: 7, mapId: 0, block: null, type: 'hotspot', kind: 'hotspot', trigger: 2, eventId: 1, verbLabel: 'v' },
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2: { session, roomCursorVisual: () => ({ type: 1 }), noteSpaceFlash() {} },
    rop2DrainWorldDispatch: async () => { calls.drain += 1; },
    canvas: { dataset: {} },
  };
  const run = new Function('scope', `with (scope) {
    ${extractFunctions(['rop2RunWorldOkDone'])}
    return rop2RunWorldOkDone;
  }`)(scope);
  run();
  assert.equal(scope.rop2RenderOwnedEventPending, true, 'the dispatch is flagged as render-phase');
  assert.equal(calls.dispatch, 1, 'the event is still dispatched immediately');
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(calls.drain, 1);
});

test('guest words: GameFrame_drawGameBotUI @0x44bb0 draws band + MENU unconditionally and skips the 5 quick icons only on isSelectPopup', () => {
  assert.equal(branchTarget(0x45860), 0x44bb0, 'GameFrame_Render calls GameFrame_drawGameBotUI right after drawUI');
  assert.equal(branchTarget(0x44bcc), 0x397d8, 'GameFrame_drawGameBotUI queries EventMgr_isSelectPopup');
  assert.equal(branchTarget(0x44be0), 0x44c0c, 'bne skips kind-1 quick icons only when isSelectPopup != 0');
  assert.equal(branchTarget(0x44c08), 0x44424, 'drawUIBack(..., 1) draws the 5 quick icons');
  assert.equal(branchTarget(0x44c20), 0x44424, 'tail drawUIBack(0, H-9, 2) unconditionally draws the alpha band + MENU label');
});

async function bootPack2Recorder() {
  const assetsDir = path.join(ROOT, 'public', 'assets2');
  assert.ok(fs.existsSync(path.join(assetsDir, 'manifest.json')), 'assets2 must be staged');
  const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const manifestJson = readJson(path.join(assetsDir, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const spaceRec = manifestJson.records.find((r) => r.name === 'i/IMG_SPACE');
  const spaceSrc = manifestJson.images.find((i) => i.id === spaceRec.imageIds[0]).src;
  const guiRec = manifestJson.records.find((r) => r.name === 'i/IMG_GUI');
  const quickSrcs = new Set([0, 1, 2, 3, 4].map((idx) => manifestJson.images.find((i) => i.id === guiRec.imageIds[idx])?.src).filter(Boolean));
  const menuSrc = manifestJson.images.find((i) => i.id === guiRec.imageIds[12])?.src;
  const bandGuiSrcs = new Set([...quickSrcs, menuSrc].filter(Boolean));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() { ops.push(['save']); }, restore() { ops.push(['restore']); },
    translate: (x, y) => ops.push(['translate', x, y]), scale: (x, y) => ops.push(['scale', x, y]),
    beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    drawImage(img, x, y) { ops.push(['drawImage', img?.__id ?? 'img', x, y, this.globalAlpha]); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (d, x, y) => ops.push(['putImageData', x, y, d.width, d.height]),
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (n) => readJson(path.join(assetsDir, n)),
    href: 'http://localhost/?game=2',
  });
  return { boot, ops, spaceSrc, quickSrcs, menuSrc, bandGuiSrcs };
}

function settleToIdle(s) {
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
}

test('S11-05: real createRoP2Boot renderRoom({ frameOwnerHold: true }) paints the bottom softkey band + 5 quick icons + MENU on event waits and skips only the 5 icons on select', async () => {
  const { boot, ops, spaceSrc, quickSrcs, menuSrc, bandGuiSrcs } = await bootPack2Recorder();
  const s = boot.session;
  boot.enterScene(94);
  settleToIdle(s);

  // Control: idle GameFrame paints 2 strips, 5 quick icons + MENU (6 band GUI blits), and 1 band fill at y=391
  ops.length = 0;
  const idle = await boot.renderRoom({ gameFrame: true, ptone: false });
  assert.equal(idle.hudBand.owner, 'idle');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && o[1] === spaceSrc).length, 2, 'idle paints 2 IMG_SPACE strips');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && bandGuiSrcs.has(o[1])).length, 6, 'idle paints 5 quick icons + MENU label');
  assert.equal(ops.filter((o) => o[0] === 'putImageData' && o[2] === 391 && o[3] === 240 && o[4] === 9).length, 1, 'idle paints bottom alpha band');

  // Dispatch a hotspot OK that installs a live dialogue wait (simulating Cursor_doingOkKey @0x31170)
  assert.equal(s.inspect(4), true);
  assert.equal(s.wait, 'dialogue');

  // Held confirming GameFrame pass: must still paint the full GameFrame_drawGameBotUI layer
  ops.length = 0;
  const held = await boot.renderRoom({ gameFrame: true, ptone: false, frameOwnerHold: true });
  assert.equal(held.drawUI?.skipped, false, 'held frame paints drawUI');
  assert.equal(held.hudBand.owner, 'idle', 'held frame keeps GameFrame_drawGameBotUI idle owner');
  assert.equal(held.hudBand.icons.length, 5, 'held frame plans all 5 quick icons');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && o[1] === spaceSrc).length, 2, 'held frame paints 2 IMG_SPACE strips');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && bandGuiSrcs.has(o[1])).length, 6, 'held frame paints 5 quick icons + MENU label');
  assert.equal(ops.filter((o) => o[0] === 'putImageData' && o[2] === 391 && o[3] === 240 && o[4] === 9).length, 1, 'held frame paints bottom alpha band');

  // Following EventMgr pass (frameOwnerHold: false) on the same dialogue wait omits the GameFrame band/icons
  ops.length = 0;
  const eventPass = await boot.renderRoom({ gameFrame: true, ptone: false, frameOwnerHold: false });
  assert.equal(eventPass.drawUI, null);
  assert.equal(eventPass.hudBand.owner, 'event-skip');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && bandGuiSrcs.has(o[1])).length, 0, 'EventMgr room pass paints no quick icons or MENU label');
  assert.equal(ops.filter((o) => o[0] === 'putImageData' && o[2] === 391 && o[3] === 240 && o[4] === 9).length, 0, 'EventMgr room pass paints no GameFrame band');

  // QuickMenu (gameFrame: false) never paints GameFrame chrome even if frameOwnerHold is passed
  ops.length = 0;
  const qmPass = await boot.renderRoom({ gameFrame: false, ptone: false, frameOwnerHold: true });
  assert.equal(qmPass.drawUI, null);
  assert.equal(qmPass.hudBand.owner, 'quickmenu-none');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && bandGuiSrcs.has(o[1])).length, 0);
  assert.equal(ops.filter((o) => o[0] === 'putImageData' && o[2] === 391 && o[3] === 240 && o[4] === 9).length, 0);

  // Select wait: GameFrame_drawGameBotUI @0x44bcc..0x44be0 skips the 5 quick icons when isSelectPopup != 0,
  // while @0x44c0c..0x44c20 still paints the alpha band + MENU label on the held GameFrame pass
  settleToIdle(s);
  boot.enterScene(0);
  settleToIdle(s);
  assert.equal(s.inspect(1), true);
  for (let n = 0; n < 2000 && s.wait !== 'select'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select');
  ops.length = 0;
  const selectHeld = await boot.renderRoom({ gameFrame: true, ptone: false, frameOwnerHold: true });
  assert.equal(selectHeld.hudBand.owner, 'select-menu');
  assert.equal(selectHeld.hudBand.icons.length, 0, 'isSelectPopup skips the 5 quick icons');
  assert.equal(selectHeld.hudBand.painted, 'room');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && quickSrcs.has(o[1])).length, 0, 'no quick icons painted on select');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && o[1] === menuSrc).length, 1, 'MENU label still painted');
  assert.equal(ops.filter((o) => o[0] === 'putImageData' && o[2] === 391 && o[3] === 240 && o[4] === 9).length, 1, 'bottom alpha band still painted');
});

test('S11-05: rop2PaintFrame defers acquisition/select overlays during the confirming GameFrame slice', () => {
  const calls = { overlays: 0, timer: [] };
  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2Host: {
      gameover: { status: () => ({ mounted: false, running: false }) },
      credits: { status: () => ({ mounted: false, running: false }) },
    },
    rop2Mini: null,
    rop2GameStarted: true,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2RenderOwnedEventPending: true,
    paintRoP2Overlays() { calls.overlays += 1; },
    paintRoP2RoomTimerHud(force) { calls.timer.push(force === true); },
  };
  const paintFrame = new Function('scope', `with (scope) {
    ${extractFunctions(['rop2PaintFrame'])}
    return rop2PaintFrame;
  }`)(scope);
  paintFrame({ scheduled: true });
  assert.equal(calls.overlays, 0, 'confirming slice does not paint acquisition/select overlays before rop2RepaintChain');
  assert.deepEqual(calls.timer, [true], 'confirming slice keeps GameFrame_drawTimer(0)');

  scope.rop2RenderOwnedEventPending = false;
  paintFrame({ scheduled: true });
  assert.equal(calls.overlays, 1, 'next slice paints EventMgr overlays normally');
});
