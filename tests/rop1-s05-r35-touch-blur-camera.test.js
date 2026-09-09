// S05-01 (round 35): a visible window blur during a touch-triggered camera pan
// must not drop the queued touch key (world-tap OK or HUD softkey).
//
// Native (libroomofprey1.arm32 + classes.dex):
// - GameFrame_checkTouchPoint 0x3c700 stores touch keys via nBASE_KeyPressed:
//   -5 at 0x3c864 (world-tap OK after Cursor_forTouchMoveY/X accept), -16 at
//   0x3c90c and 48/49/51/55/57/42 for HUD softkeys, directly into _iKeyCode.
// - GameFrame_KeyProcess 0x3d784 first reads the key at 0x3d7a0 (ldr r2, [r6])
//   to compare it against the -9999 sentinel (mvn r3, #0x2700; sub r3, #0xe;
//   cmp r2, r3; beq 0x3d954 returns when no key is stored). The camera gate is
//   next: bl getCameraState (0x3d7ac), cmp r0, #0, bne 0x3d954 (0x3d7ac..
//   0x3d7b4). The taken branch jumps straight to the pop-return with no store,
//   so a stored touch key waits across pan ticks, unmodified, and runs when
//   the pan ends (EventMgr_OnEventMsgOkKey / GMenuFrame_OnMsgGameMenu).
// - MainActivity.onWindowFocusChanged (classes.dex 0x3dacc) sends no key
//   event on focus loss; only InputDispatcher's ACTION_UP|FLAG_CANCELED for
//   physically held hardware keys becomes guest event 3 via
//   MainActivity.dispatchKeyEvent (0x3d574) -> GameFrame_KeyReleased 0x3cfe4.
// Port: releasePack1KeysOnVisibleBlur (src/app.js) must synthesize a release
// for a key only when a physically held keyboard key produced it. A
// touch-synthesized key carries no physical code/keyChar, so it and its
// pendingNativeMenuOpen / pendingNativeQuickSave reservation survive the
// blur and run after the pan, exactly like the APK.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeS05Host } from './helpers/s05-input-host.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { createBusyFrame } from '../src/ui/busy-frame.js';
import { describeCursor } from '../src/render/native-cursor.js';
import { hitTestHudBottom } from '../src/render/native-hud.js';
import { viewportGeometry } from '../src/render/viewport.js';
import { inspectAt, isRoomIdle, resolveSceneLayout, movePlayerCursor } from '../src/game/player-actions.js';
import { GameSession } from '../src/game/vm.js';
import { canSaveAt } from '../src/storage/saves.js';

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const map7 = mapsJson.maps.find(m => m.id === 7);
const map0 = mapsJson.maps.find(m => m.id === 0);
const dimsById = new Map(manifest.images.map(i => [i.id, i]));
const map0Dims = Object.fromEntries(manifest.records.flatMap(r => {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(r.name);
  const image = dimsById.get(r.imageIds?.[0]);
  return match && image ? [[Number(match[1]), { w: image.width, h: image.height }]] : [];
}));

/** Real map 7 room-idle host with the real visible-blur host function. */
function makeMap7Host() {
  const h = makeS05Host({ map: map7, imageDimensions: { 7: { w: 350, h: 206 } }, hud: true });
  loadFunctions(h.c, ['keyActionFor', 'isEditableKeyTarget', 'moveSessionCursor',
    'requestQuickSave', 'pendingQuickSaveIsCurrent', 'processQuickSaveOpen', 'quickSaveOwnsInput',
    'releasePack1KeysOnVisibleBlur']);
  h.c.movePlayerCursor = movePlayerCursor;
  const frame = createBusyFrame({ ready: () => h.c.screen !== 'loading' && !h.c.halt });
  h.c.pack1FrameDelivery = frame;
  h.c.document = { hidden: false };
  h.c.appHidden = false;
  h.session.setSkipEvent(true);
  for (let i = 0; i < 10; i++) {
    const snap = h.session.snapshot();
    if (snap.wait === null && snap.queue.length === 0) break;
    h.session.tick();
  }
  return { ...h, frame };
}

/** Real shipped map 0 host drained to room idle, with the production touch
 * queue (queueNativeWorldPoint + consumeNativeWorldPoint) loaded. */
function makeMap0Host() {
  const h = makeS05Host({ map: map0, imageDimensions: map0Dims, hud: true });
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions: map0Dims });
  session.loadMap(0);
  h.session = session;
  Object.assign(h.c, { session, maps: session.mapsById, canSaveAt, hitTestHudBottom,
    viewportGeometry, inspectAt, appHidden: false,
    document: { hidden: false }, timerRemainingMs: () => 10000, requestQuickSavePaint: () => {} });
  loadFunctions(h.c, ['consumeNativeWorldPoint', 'releasePack1KeysOnVisibleBlur', 'keyActionFor',
    'isEditableKeyTarget', 'quickSaveOwnsInput']);
  h.c.pack1FrameDelivery = createBusyFrame({ ready: () => true });
  for (let i = 0; i < 1500 && !isRoomIdle(session.snapshot()); i++) {
    const { wait } = session.snapshot();
    if (wait === 'dialogue') session.advanceDialogue();
    else if (wait === 'popup') session.dismissPopup();
    else if (wait === 'select') session.respondSelect(1);
    else {
      if (wait === 'animation' || wait === 'title') session.didRender();
      session.tick();
    }
  }
  assert.ok(isRoomIdle(h.session.snapshot()), JSON.stringify(h.session.snapshot().wait));
  assert.equal(h.session.snapshot().mapId, 0);
  session.touchMoveTo(40, 73);
  for (let i = 0; i < 20 && session.cursorCameraTarget !== null; i++) session.tick();
  assert.equal(h.session.snapshot().camera.x, 0);
  return h;
}

function tap(h, x, y) {
  assert.ok(h.c.queueNativeWorldPoint({ x, y }));
  h.c.consumeNativeWorldPoint();
}

function visibleBlur(h) {
  h.c.releasePack1KeysOnVisibleBlur({ type: 'blur' });
}

function drainPan(h) {
  let ticks = 0;
  while (h.session.snapshot().cursorCameraTarget !== null) {
    assert.ok(++ticks < 100, 'the camera pan finishes');
    h.step();
  }
  h.step(); // first Process that can accept a still-held key
  return ticks;
}

function completePaint(h) {
  for (let n = 0; n < 12 && h.session.nativeCursorInput.confirmation; n++) {
    const snap = h.session.snapshot();
    const plan = describeCursor(snap, { layout: resolveSceneLayout(map0, snap), spriteDefs: h.c.sprites });
    const receipt = h.c.nativeCursorPaintReceipt({ map: { cursor: plan } }, true);
    h.c.finishNativeCursorPaint(receipt, h.c.request);
  }
}

/** Walk the cursor into the right dead zone: the real VM arms a camera pan. */
function armPan(h) {
  h.session.moveCursorImmediate(250, 103, 'test');
  h.c.moveSessionCursor(1, 0, false, 54);
  h.step();
  assert.notEqual(h.session.snapshot().cursorCameraTarget, null, 'the camera pan is armed');
}

function finishPan(h) {
  drainPan(h);
}

test('S05-01 map 0 world-tap OK (210,170) survives the blur and dispatches event 11 after the 0->35 pan', () => {
  const h = makeMap0Host();
  const seen = [];
  const inspect = h.session.inspect.bind(h.session);
  h.session.inspect = id => { seen.push(id); return inspect(id); };
  tap(h, 210, 170);
  const target = h.session.snapshot().cursorCameraTarget;
  assert.equal(target.x, 35, 'the world tap arms the camera pan 0->35');
  assert.equal(h.session.snapshot().camera.x, 0);
  assert.equal(h.session.nativeCursorInput?.key?.kind, 'ok');
  visibleBlur(h);
  assert.equal(h.session.nativeCursorInput.pendingRelease, false,
    'the touch OK latches no synthetic release');
  assert.equal(h.session.nativeCursorInput?.key?.kind, 'ok',
    'the touch OK stays queued across the blur');
  assert.deepEqual(seen, [], 'nothing dispatched yet');
  drainPan(h);
  assert.ok(h.session.nativeCursorInput.confirmation,
    'the touch OK starts its motion when the pan ends');
  completePaint(h);
  assert.deepEqual(seen, [11], 'event 11 runs after the pan');
});

test('S05-01 HUD MENU tap (215,390) during a pan survives the blur and opens the notebook', () => {
  const h = makeMap0Host();
  h.session.touchMoveTo(210, 73, { axis: 'x' });
  drainPan(h);
  assert.equal(h.session.snapshot().camera.x, 35);
  h.session.touchMoveTo(50, 73, { axis: 'x' });
  assert.equal(h.session.snapshot().cursorCameraTarget.x, 0, 'the reverse pan is armed');
  tap(h, 215, 390);
  assert.equal(h.session.nativeCursorInput?.key?.nativeKey, -16, 'the HUD MENU key is stored');
  const token = h.c.pendingNativeMenuOpen;
  assert.ok(token, 'the menu reservation is pending');
  visibleBlur(h);
  assert.equal(h.session.nativeCursorInput.pendingRelease, false,
    'the touch menu latches no synthetic release');
  assert.equal(h.session.nativeCursorInput?.key?.nativeKey, -16,
    'the touch menu stays queued across the blur');
  assert.equal(h.c.pendingNativeMenuOpen, token,
    'the menu reservation survives the blur');
  drainPan(h);
  assert.equal(h.c.pendingNativeMenuOpen, null);
  assert.equal(h.menu.isOpen(), true, 'the notebook opens when the pan ends');
});

test('S05-01 a held keyboard key on blur is still released during the camera pan', () => {
  const h = makeMap7Host();
  armPan(h);
  // Physically held keyboard OK: the key-down carries its physical code, so
  // the focus-loss ACTION_UP|FLAG_CANCELED must still cancel it.
  h.c.advanceInput(-5, { code: 'Enter', key: 'Enter' });
  assert.equal(h.session.nativeCursorInput?.key?.kind, 'ok');
  assert.equal(h.session.nativeCursorInput?.key?.code, 'Enter');
  visibleBlur(h);
  assert.equal(h.session.nativeCursorInput.pendingRelease, true,
    'the held keyboard OK latches its cancelled release');
  finishPan(h);
  assert.equal(h.menu.isOpen(), false, 'no notebook opens');
  assert.equal(h.session.nativeCursorInput.confirmation, null,
    'the cancelled keyboard OK never starts its motion');
  assert.equal(h.session.nativeCursorInput.key, null);
});

test('S05-01 a held keyboard direction on blur is still released', () => {
  const h = makeMap7Host();
  h.c.moveSessionCursor(1, 0, false, null);
  assert.equal(h.session.nativeCursorInput.directionKeys.currentRawKey, -4);
  assert.equal(h.session.nativeCursorInput.keySeenByProcess, false);
  visibleBlur(h);
  assert.equal(h.session.nativeCursorInput.pendingRelease, true,
    'the unseen idle direction latches its release');
  const xBefore = h.session.snapshot().cursor.x;
  h.step();
  assert.equal(h.session.snapshot().cursor.x, xBefore + 6, 'the latched tap steps once');
  assert.equal(h.session.nativeCursorInput.directionKeys.currentRawKey, null);
});
