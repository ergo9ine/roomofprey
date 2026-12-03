// Consolidated unit suite (1 source file): tests/unit/rop1/rop1-world-touch-paint.test.js
import { resolve as __suiteResolve } from 'node:path';
import { GameSession } from '../../../src/game/vm.js';
import { hitTestHudBottom } from '../../../src/render/native-hud.js';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRecordingRenderer, makeRoomHost } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');

// Actual app input/Process/Render functions + real VM and Renderer. The room,
// canvas and image decoder are explicit fixtures, not a native/pixel replay.

const root = resolve(__TESTS_DIR, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadRoomModules(root);
const noop = () => {};
const plain = x => JSON.parse(JSON.stringify(x));

function make(appSource = source) {
  const { ctx: c } = makeRoomHost(extractRoomHost(appSource), modules, 230, 206);
  const map = { id: 900, imageId: 0, musicId: 0, sprites: [], doors: [],
    zones: [{ x: 80, y: 100, w: 20, h: 20, eventId: 6 }],
    conditions: { chunks: [{ id: 0, hex: 'fb50006400141406' }, { id: 6, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '0e03' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: modules.spritesJson,
    imageDimensions: { 0: { w: 230, h: 206 } } });
  session.loadMap(900); session.drainEffects();
  const calls = [], paints = [], pending = [];
  let menu = false;
  Object.assign(c, modules.actions, {
    GAME_PACK: session.gamePack,
    hitTestHudBottom,
    beginOverviewMenuRender: () => true,
    session, maps: session.mapsById, lastSnap: session.snapshot(), request: 1,
    nativeCursorOwner: null, pendingActions: [], pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null, pendingNativeTitleReturn: null, pendingNativeQuitSave: null, quickSaveState: null,
    menuRepaintWanted: null, miniLoaderOwner: null, lastGeometry: null, secondary: null,
    gate: { isCurrent: token => token === c.request },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    syncChrome: noop, focusCanvas: noop, paintSessionAcquisitionOverlay: async () => {},
    takeOwnedAction: action => action, nativeMenuArtAvailable: () => true,
    nativeMenu: { isOpen: () => menu, snapshot: () => ({ open: menu }) },
    closeNativeMenuSilent: () => { menu = false; calls.push('menu-close'); },
    // Menu composition is a fixture, but the real renderGame menu branch and
    // successful-room paint remain the owner of the cursor receipt.
    composeMenuFrame: async ({ renderRoom }) => await renderRoom() ? 'painted' : 'stale',
    shouldPauseTimerOnConfirm: (_result, hit) => !!hit,
    pauseTimer: () => calls.push('pause'),
    runAction: (_name, action) => action(c.request),
    pauseWithBoundary: error => { throw error; },
  });
  vm.runInContext(extractHostFunctions(appSource, [
    'createPaintOwner', 'createPlacedSpriteTracker', 'syncPlacedBank', 'renderGame',
    'currentNativeCursorOwner', 'queueNativeWorldPoint', 'consumeNativeWorldPoint',
    'processNativeCursorInput', 'syncNativeCursorMovementMode', 'nativeCursorPaintReceipt', 'finishNativeCursorPaint',
    'confirmAt', 'consumeEntryEffects', 'moveSessionCursor', 'tapUsesItem',
    'resetActorAction', 'cycleItemAction',
    'nativeTitleReturnOwnsInput', 'pendingQuickSaveIsCurrent', 'processQuickSaveOpen', 'processNativeQuitSaveRender',
  ]).source, c);
  c.paintOwner = c.createPaintOwner(); c.placedSprites = c.createPlacedSpriteTracker();
  const rec = makeRecordingRenderer(modules); c.renderer = rec.renderer;
  const originalRender = rec.renderer.render.bind(rec.renderer);
  rec.renderer.render = async scene => {
    const motion = plain(c.session.snapshot().nativeCursorInput?.confirmation ?? null);
    const result = await originalRender(scene);
    paints.push({ motion,
      parts: plain(scene.map?.cursor?.parts ?? null), status: result.status });
    return result;
  };
  const inspect = session.inspect.bind(session);
  session.inspect = id => { calls.push({ inspect: id, frame: c.gameFrame }); return inspect(id); };
  const render = c.renderGame;
  c.renderGame = (...args) => { const promise = render(...args); pending.push(promise); return promise; };
  const flush = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  const step = async () => { c.gameStep(c.request); await flush(); };
  return { c, session, calls, paints, rec, step, flush,
    menu: value => { menu = value; },
    render: async (scheduled = true) => { await c.renderGame(c.request, null, scheduled); await flush(); } };
}

test('numeric OK and pointer OK retain distinct raw keys in the shared room history', () => {
  for (const nativeKey of [53, -5]) {
    const h = make();
    h.c.confirmAt(h.session.snapshot().cursor, nativeKey);
    assert.equal(h.session.nativeDirectionKeys.currentRawKey, nativeKey);
    assert.equal(h.session.nativeDirectionKeys.previousRawKey, nativeKey);
    assert.equal(h.session.nativeCursorInput.key.kind, 'ok');
  }
});

test('raw point moves only on next Render, then four original examine paints dispatch once', async () => {
  const h = make(), initial = h.session.snapshot().cursor;
  assert.equal(h.c.queueNativeWorldPoint({ x: 94, y: 207 }), true);
  assert.deepEqual(h.session.snapshot().cursor, initial);
  assert.equal(h.c.queueNativeWorldPoint({ x: 160, y: 250 }), false);
  await h.render(false);
  assert.deepEqual(h.session.snapshot().cursor, initial);
  await h.step();
  assert.deepEqual([h.session.game.cursor.x, h.session.game.cursor.y], [89, 110]);
  assert.equal(h.session.snapshot().nativeCursorInput.confirmation, null);
  assert.equal(h.calls.length, 0);
  const startFrame = h.c.gameFrame;
  for (let i = 0; i < 4; i++) {
    await h.step();
    assert.equal(h.paints.at(-1).motion.frame, i);
    assert.equal(h.paints.at(-1).parts[0].image, i === 0 ? 0 : 2);
    assert.equal(h.calls.filter(x => x.inspect).length, i === 3 ? 1 : 0);
  }
  assert.equal(h.session.wait, 'delay');
  assert.equal(h.c.gameFrame, startFrame + 4, 'dispatch never resets/injects MainFrame phase');
  assert.deepEqual(h.calls.filter(x => x.inspect).map(x => x.inspect), [6]);
  assert.equal(h.session.nativeCursorInput.pending, false);
  assert.equal(h.session.nativeCursorInput.confirmation, null);
});

test('Y is consumed before an invalid X, and no OK is generated', async () => {
  // Approved ROP1-B89 (S05-06): the port rejects the tap when either axis is outside, before either move.
  const h = make(), beforeX = h.session.game.cursor.x, beforeY = h.session.game.cursor.y;
  h.c.queueNativeWorldPoint({ x: 1, y: 207 }); await h.step();
  assert.equal(h.session.game.cursor.x, beforeX);
  assert.equal(h.session.game.cursor.y, beforeY);
  assert.equal(h.session.nativeCursorInput.pending, false);
  assert.equal(h.session.nativeCursorInput.key, null);
  assert.deepEqual(h.calls, []);
});

test('incidental, stale and hidden-cursor paints cannot advance OK; duplicate OK cannot restart', async () => {
  const h = make(); h.c.confirmAt(h.session.snapshot().cursor); await h.step();
  const before = h.session.snapshot().nativeCursorInput.confirmation;
  h.c.confirmAt(h.session.snapshot().cursor); await h.render(false);
  assert.equal(h.session.snapshot().nativeCursorInput.confirmation.frame, before.frame);
  const real = h.c.renderer.render;
  h.c.renderer.render = async () => ({ status: 'stale' }); await h.step();
  assert.deepEqual(h.session.snapshot().nativeCursorInput.confirmation, before);
  h.c.renderer.render = real;
  h.session.game.cursorVisible = false; h.c.lastSnap = h.session.snapshot(); await h.render();
  assert.deepEqual(h.session.snapshot().nativeCursorInput.confirmation, before);
  h.session.game.cursorVisible = true; h.c.lastSnap = h.session.snapshot(); await h.step();
  assert.equal(h.session.snapshot().nativeCursorInput.confirmation.frame, before.frame + 1);
});

test('map reload and request replacement discard pending point/motion; not a serialized wait', async () => {
  const h = make(); h.c.queueNativeWorldPoint({ x: 94, y: 207 });
  assert.equal(Object.hasOwn(h.session.serialize(), 'nativeCursorInput'), false);
  h.session.loadMap(900); h.session.drainEffects(); h.c.lastSnap = h.session.snapshot();
  assert.equal(h.c.currentNativeCursorOwner(), null);
  assert.equal(h.session.nativeCursorInput.pending, false);
  assert.equal(h.session.nativeCursorInput.confirmation, null);
  h.c.confirmAt(h.session.snapshot().cursor); await h.step();
  h.c.request++;
  assert.equal(h.c.currentNativeCursorOwner(), null);
  assert.equal(h.session.snapshot().nativeCursorInput, null);
});

test('menu room paints finish the existing OK and hand off to the event owner', async () => {
  const h = make(); h.c.queueNativeWorldPoint({ x: 94, y: 207 }); await h.step(); await h.step();
  h.menu(true);
  for (let i = 0; i < 3; i++) await h.render();
  assert.deepEqual(h.calls.filter(x => x.inspect).map(x => x.inspect), [6]);
  assert.ok(h.calls.includes('menu-close'));
  assert.equal(h.session.wait, 'delay');
});

test('directions while OK is active are ignored without a queued action', async () => {
  const h = make(); h.c.confirmAt(h.session.snapshot().cursor); await h.step();
  const before = h.session.snapshot().cursor;
  h.c.moveSessionCursor(1, 0, false);
  assert.deepEqual(h.session.snapshot().cursor, before);
  assert.deepEqual(h.c.pendingActions, []);
});

test('foot uses all eight original cursor frames before the edge event, without hotspot pause', async () => {
  const h = make();
  // Explicit unit-room setup, not an earned route or injected native guest.
  h.session.game.edgeMap[3] = 6;
  h.session.touchMoveTo(215, 100);
  h.c.lastSnap = h.session.snapshot(); h.c.confirmAt(h.c.lastSnap.cursor);
  for (let i = 0; i < 8; i++) {
    await h.step();
    assert.equal(h.paints.at(-1).motion.mode, 'foot');
    assert.equal(h.paints.at(-1).motion.frame, i);
    assert.deepEqual(h.paints.at(-1).parts,
      plain(modules.spriteModule.directionParts(modules.sprites.get('c/_SPR_C_1'), 1, i, 1)));
    assert.equal(h.session.wait, i === 7 ? 'delay' : null);
  }
  assert.equal(h.calls.includes('pause'), false);
});

test('selected item direct image dispatches after exactly one successful paint', async () => {
  const h = make();
  // Deliberately synthetic item selection for the presentation contract.
  h.session.game.itemSlots = [0]; h.session.game.useData = [0, 0, -1];
  h.session.game.useCursorIdx = 0; h.session.setCursorType(1);
  h.c.armedUseSlot = 0; h.c.useCursorArmed = true;
  h.session.touchMoveTo(89, 110); h.c.lastSnap = h.session.snapshot();
  h.c.confirmAt(h.c.lastSnap.cursor);
  assert.equal(h.calls.length, 0);
  await h.step();
  assert.equal(h.paints.at(-1).motion.mode, 'item');
  assert.equal(h.paints.at(-1).motion.frame, 0);
  assert.equal(h.paints.at(-1).parts, null, 'the item is a direct original image, not sprite animation');
  assert.deepEqual(h.calls.filter(x => x.inspect).map(x => x.inspect), [6]);
});

test('stored direction wins over Render-generated touch OK, and keyup releases it', async () => {
  // Approved ROP1-B88 (S05-01): touch OK replaces the stored direction key.
  const h = make(), before = h.session.snapshot().cursor;
  h.c.queueNativeWorldPoint({ x: 94, y: 207 });
  h.c.moveSessionCursor(1, 0, false);
  assert.deepEqual(h.session.snapshot().cursor, before, 'KeyPressed reserves rather than moves');
  await h.step();
  assert.equal(h.session.game.cursor.x, 89);
  assert.equal(h.session.nativeCursorInput.key.kind, 'ok');
  assert.equal(h.session.nativeCursorInput.confirmation, null);
  h.session.nativeCursorInput.releaseKey();
  assert.equal(h.session.nativeCursorInput.pending, true);
  assert.equal(h.session.nativeCursorInput.key.kind, 'ok');
  await h.step();
  assert.deepEqual(h.calls, []);
});

// Approved ROP1-B18 (S05-R4-05): Cursor_changeCursor 0x2fdf0..0x2fe08 resets
// motion only and leaves cursor+0x4d set. The port clears confirmation, so a
// hover paint needs no direction key and the next room tap is accepted.
test('Approved ROP1-B18 (S05-R4-05): key 1 clears the confirmation latch and the next room tap is accepted', async () => {
  const h = make();
  h.c.hitTestHudBottom = hitTestHudBottom;
  h.session.game.itemSlots = [0]; h.session.game.useData = [0, 0, -1];
  h.session.game.useCursorIdx = 0;
  h.c.confirmAt(h.session.snapshot().cursor); await h.step();
  h.c.resetActorAction(); await h.step();
  assert.equal(h.session.nativeCursorInput.confirmation, null);
  assert.equal(h.session.nativeCursorInput.pending, false, 'latched hover has no unfinished Process/paint');
  await h.step();
  assert.equal(h.session.nativeCursorInput.confirmation, null, 'hover paint does not need a direction key');
  assert.equal(h.c.queueNativeWorldPoint({ x: 94, y: 207 }), true);
  await h.step();
  assert.deepEqual([h.session.game.cursor.x, h.session.game.cursor.y], [89, 110]);
  assert.equal(h.session.nativeCursorInput.key?.kind, 'ok', 'the room tap is accepted without a direction key');
});

// Approved ROP1-B262 (S05-01): key 3 during the examine OK motion no longer
// rewrites it to an item use. The APK's Cursor_changeItem 0x30c84 sets cursor
// type 1 without ending the motion, and Cursor_drawCursor 0x30c0c..0x30c44
// dispatches the hotspot as an item use on the next Render; the port ignores
// the cycle while the room OK motion runs, so the examine dispatches at
// frame 3 with cursor type 0 and the hand cursor stays.
test('Approved ROP1-B262 (S05-01): key 3 during the OK motion is ignored and the examine dispatches at frame 3', async () => {
  const h = make();
  h.session.game.itemSlots = [0]; h.session.game.useData = [0, 0, -1];
  h.session.game.useCursorIdx = 0;
  h.session.touchMoveTo(89, 110); h.c.lastSnap = h.session.snapshot();
  h.c.confirmAt(h.c.lastSnap.cursor); await h.step();
  h.c.cycleItemAction(); await h.step();
  assert.equal(h.session.game.cursorType, 0);
  assert.equal(h.paints.at(-1).motion.mode, 'examine');
  assert.equal(h.paints.at(-1).motion.frame, 1);
  assert.equal(h.calls.filter(x => x.inspect).length, 0, 'no dispatch on the key-3 frame');
  await h.step();
  assert.equal(h.paints.at(-1).motion.frame, 2);
  await h.step();
  assert.equal(h.paints.at(-1).motion.frame, 3);
  assert.deepEqual(h.calls.filter(x => x.inspect).map(x => x.inspect), [6]);
  assert.equal(h.session.game.cursorType, 0);
});

test('other packs retain immediate cursor reset/cycle/movement and no native input owner', () => {
  for (const id of [2, 3, 4, 5, 6]) {
    const h = make();
    h.session.gamePack = { ...h.session.gamePack, id };
    h.session.game.itemSlots = [0]; h.session.game.useData = [0, 0, -1];
    h.session.game.useCursorIdx = 0;
    h.c.cycleItemAction(); assert.equal(h.session.game.cursorType, 1);
    h.c.resetActorAction(); assert.equal(h.session.game.cursorType, 0);
    const x = h.session.game.cursor.x;
    h.c.moveSessionCursor(1, 0, false); assert.equal(h.session.game.cursor.x, x + 5);
    assert.equal(h.c.nativeCursorOwner, null);
    assert.equal(Object.hasOwn(h.session.snapshot(), 'nativeCursorInput'), false);
  }
});

test('negative control shortening the app OK motion is rejected by the pre-completion boundary', async () => {
  const needle = "const frameCount = isIcon ? 1 : (mode === 'foot' ? 8 : 4);";
  assert.equal(source.split(needle).length, 2);
  const h = make(source.replace(needle, 'const frameCount = 1;'));
  h.c.queueNativeWorldPoint({ x: 94, y: 207 }); await h.step(); await h.step();
  assert.throws(() => assert.equal(h.session.wait, null), /Expected values/,
    'the actual app mutant wrongly dispatches after one instead of four paints');
  assert.equal(h.session.wait, 'delay');
});
