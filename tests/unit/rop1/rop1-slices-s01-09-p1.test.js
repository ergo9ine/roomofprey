// Consolidated unit suite (19 source files): tests/unit/rop1/rop1-slices-s01-09-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { cursorCollisionRect } from '../../../src/packs/rop1/domain/cursor-geometry.js';
import { createPack1NativeRandom } from '../../../src/packs/rop1/domain/native-random.js';
import { checkNativeCursorContact, eligibleRoomEdge, hitTest, isRoomIdle, NativeCursorInput, pickUseSlot, resolveSceneLayout, tryRoomEdge } from '../../../src/packs/rop1/application/player-actions.js';
import { createProfile, getSwitchEnd, importProfile } from '../../../src/platform/classic/profile.js';
import { getGamePack, ROP1_PACK } from '../../../src/game/registry.js';
import { decodeFunctionChunk } from '../../../src/platform/classic/script.js';
import { getSwitchEvent, getSwitchKeyword, readNpcSwitch, setSwitchEvent, setSwitchQuest } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { invertCountForSnapshot } from '../../../src/platform/classic/background.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { describeCursor } from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import * as cursorModule from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { hitTestHudBottom, planHudForSnapshot, ROP1_HUD_DESCRIPTOR } from '../../../src/platform/classic/native-hud.js';
import { describeNativeMenuDraw, paintNativeMenu } from '../../../src/packs/rop1/presentation/render/native-menu.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import * as rendererModule from '../../helpers/legacy-canvas2d-renderer.js';
import { dialogueLayout, effectImagePlacement, exactIconAdvances, overlayForSnapshot, STANDARD_BORDER, STANDARD_FILL_ALPHA } from '../../../src/platform/classic/scene.js';
import { layoutText } from '../../../src/platform/classic/text.js';
import { viewportGeometry } from '../../../src/platform/classic/viewport.js';
import { bgmAudio, groupChildren, loadManifest, singleImage } from '../../../src/resources/assets.js';
import { getCharacterProfile, getProfileName, loadCatalogs } from '../../../src/resources/catalogs.js';
import * as catalogModule from '../../../src/resources/catalogs.js';
import { backgroundName, loadMaps, resolveInitialBg } from '../../../src/resources/maps.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { createBusyFrame, installBusyFrameInput } from '../../../src/packs/rop1/presentation/ui/busy-frame.js';
import { createGestureGate, installHostGestureBoundary, observeHostLayout } from '../../../src/ui/gesture-gate.js';
import { createNativeMenu } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { isPhoneKeyEvent } from '../../../src/packs/rop1/presentation/ui/native-phone-keys.js';
import * as quick from '../../../src/packs/rop1/presentation/ui/native-quick-save.js';
import { installRop1AudioLane } from '../../../src/packs/rop1/adapters/audio.js';
import { installRop1OptionsSavesLane } from '../../../src/packs/rop1/adapters/options-saves.js';
import { eventZoneTapDecision, skipEntryAllows } from '../../../src/packs/rop1/adapters/world-input.js';
import { loadDialogueChoiceModules, makeDialogueChoiceHost } from '../../../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { catalogCharacterData, makeRecordingRenderer, makeRoomHost } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { createRop1HostContext, settle } from '../../helpers/rop1-host-test-harness.js';
import { makeS05Host } from '../../helpers/s05-input-host.js';
import { miniHost } from '../../helpers/s21-mini-host.js';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop1-s01-01-held-skip-drain.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s01-01-held-skip-drain", async () => {
// S01-01 review (round 2): a SKIP accepted in the frame of the OK that
// closes a held (Approved ROP1-B30) acquisition popup must not freeze the
// game. The r25-S01 head admitted the SKIP soft key for every closed
// pack-1 popup (src/app.js eventZoneTapDecision), but the VM's B227 arm
// in src/game/vm.js tickSkipping only acknowledged a closed popup after
// opcodes 23/24/53/56, so a held popup (opened before its opcode 23 with
// the PC unmoved, or at room idle with an empty queue) left
// wait='popup', popup=null, skipping=true and the ACK pending on every
// later tick: the frame held, keys dropped, taps consumed.
//
// Native basis (libroomofprey1.arm32): EventMgr_closeEvtPopup 0x354dc
// stores 0xff at descriptor +0x1e/+0x1c/+0x1d (0x354f0..0x354f8), so
// EventMgr_isNtPopup 0x35518 is false from the OK on; the SKIP tap posts
// 0x23 via MainFrame_checkPointSoftKey 0x4dc1c (0x4dc70..0x4dc80) and
// EventMgr_KeyPressed 0x379ac..0x379c0 then stores _bSkipEvent=1. The APK
// has no held state (every acquisition is owned by its opcode:
// EventMgr_increaseItem 0x364e0 -> EvetMgr_stopSkip 0x35570 at 0x36518),
// and EventMgr_movieSkip table 0x37a80 slots 23/24/53/56 -> 0x37bc4
// (EvetMgr_stopSkip) always clears the flag on the next tick, so the APK
// never holds skip across a closed acquisition. The port keeps the skip
// (Approved ROP1-B227) and must therefore ack any closed popup whose ACK
// is current, whatever precedes the queue PC.
//
// Each test drives the production path: real GameSession ticks, the real
// host admission predicates (eventZoneTapDecision / skipEntryAllows) on
// the real snapshot, the real host consumer actions (dismiss via
// requestPopupDismiss, skip via setSkipEvent), and the real VM drain.

// The host admission predicates are pure lane helpers imported directly
// from the modular world-input lane (no boot import needed).

const pending = (session) => {
  const current = session.funcQueue[0];
  return current?.instructions[current.pc - 1] ?? null;
};

/** Held popup inside an event: full bag at op23, op12 frees a slot, the
 *  held popup opens before the pending op23 re-dispatches (PC unmoved),
 *  so the instruction before the queue PC is opcode 12. */
function heldEventSession() {
  const session = new GameSession({ maps: [], sprites: [] });
  session.game.itemSlots = [...Array(15).keys()];
  session.funcQueue = [
    { id: 1, pc: 0, instructions: [{ opcode: 23, operands: Uint8Array.of(16), offset: 0 }] },
    { id: 2, pc: 0, instructions: [
      { opcode: 12, operands: Uint8Array.of(0), offset: 0 },
      { opcode: 23, operands: Uint8Array.of(16), offset: 2 },
    ] },
  ];
  session.tick(); // full bag: hold + yield
  assert.equal(session.wait, 'yield');
  assert.deepEqual(session.pendingAcquisitions, [16]);
  session.tick(); // op12 frees slot 0; held popup opens
  assert.equal(session.wait, 'popup');
  assert.notEqual(session.popup, null);
  assert.equal(pending(session).opcode, 12, 'preceding instruction is opcode 12, not 23/24/53/56');
  return session;
}

/** Held popup at room idle: held in one event, freed in a later event
 *  that ends to idle; postDrain -> presentHeldAcquisition opens the
 *  popup with an empty queue. */
function heldIdleSession() {
  const session = new GameSession({ maps: [], sprites: [] });
  session.game.itemSlots = [...Array(15).keys()];
  session.funcQueue = [{ id: 1, pc: 0, instructions: [{ opcode: 23, operands: Uint8Array.of(16), offset: 0 }] }];
  session.tick();
  assert.equal(session.wait, 'yield');
  assert.deepEqual(session.pendingAcquisitions, [16]);
  session.tick(); // queue empties; bag still full, nothing delivered
  assert.equal(session.wait, null);
  assert.equal(session.funcQueue.length, 0);
  session.funcQueue = [{ id: 2, pc: 0, instructions: [{ opcode: 12, operands: Uint8Array.of(0), offset: 0 }] }];
  session.tick(); // op12 frees slot 0; event ends to idle
  assert.equal(session.wait, 'popup');
  assert.notEqual(session.popup, null);
  assert.equal(session.funcQueue.length, 0, 'room idle: empty queue');
  return session;
}

function assertUnstuck(session, label) {
  for (let i = 0; i < 8; i++) {
    if (session.wait === 'popup' && session.popup !== null) session.requestPopupDismiss(() => true);
    session.tick();
    if (session.skipping !== true) session.didRender();
  }
  assert.equal(session.skipping, false, `${label}: skipping must clear, not hold`);
  assert.equal(session.hasPendingNativeWaitAck(), false, `${label}: popup ACK must be consumed`);
  assert.notEqual(session.wait, 'popup', `${label}: must not stay on the closed popup wait`);
  assert.equal(session.snapshot().status, 'done', `${label}: event runs to its end`);
}

for (const [name, build] of [['inside an event', heldEventSession], ['at room idle', heldIdleSession]]) {
  test(`S01-01: OK + SKIP tap on a held acquisition ${name} does not freeze`, async () => {
    const session = build();
    // Live popup: tap dismisses, '#' never admitted.
    assert.equal(skipEntryAllows(session.snapshot()), false);
    assert.equal(eventZoneTapDecision({ x: 220, y: 390 }, session.snapshot()), 'dismiss-popup');
    // OK closes the descriptor at key time; the SKIP tap is then admitted.
    assert.equal(session.requestPopupDismiss(() => true), true);
    assert.equal(session.popup, null);
    assert.equal(session.hasPendingNativeWaitAck(), true);
    assert.equal(skipEntryAllows(session.snapshot()), true);
    assert.equal(eventZoneTapDecision({ x: 220, y: 390 }, session.snapshot()), 'start-skip');
    // Host consumer (src/app.js:16091..16093): start-skip -> setSkipEvent.
    session.setSkipEvent(true);
    assertUnstuck(session, `held ${name}, OK + tap`);
  });

  test(`S01-01: OK + # on a held acquisition ${name} does not freeze`, async () => {
    const session = build();
    assert.equal(session.requestPopupDismiss(() => true), true);
    // Host consumer (world-input lane): '#' admitted -> setSkipEvent.
    if (skipEntryAllows(session.snapshot())) session.setSkipEvent(true);
    assert.equal(session.skipping, true, '# must arm the skip');
    assertUnstuck(session, `held ${name}, OK + #`);
  });
}

test('S01-01: shipped map 106 function 1 56(2,2)@132: OK + SKIP tap skips text 63 and shows keyword 79', async () => {
  const readJson = (name) => JSON.parse(readFileSync(new URL(`../public/assets/${name}`, __TESTS_URL), 'utf8'));
  const mapsJson = readJson('maps.json');
  const spritesJson = readJson('sprites.json');
  const manifest = readJson('manifest.json');
  const imageDimensions = {};
  const imageById = new Map(manifest.images.map((image) => [image.id, image]));
  for (const record of manifest.records) {
    if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(record.name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = imageById.get(record.imageIds?.[0]);
    if (first) imageDimensions[id] = { w: first.width, h: first.height };
  }
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(106);
  session.drainEffects();
  // Function 1 runs through the production decoder on the shipped data.
  const map = session.mapsById.get(106);
  session.funcQueue = [{ id: 1, pc: 0, instructions: session.decodeFunction(map, 1) }];
  session.wait = null;
  session.dialogue = null;
  session.popup = null;

  for (let frame = 0; frame < 300; frame++) {
    const ins = pending(session);
    if (session.wait === 'popup' && session.popup !== null
      && ins?.opcode === 56 && ins.operands[0] === 2 && ins.operands[1] === 2
      && ins.offset === 132) break;
    if (session.wait === 'dialogue' && !session.hasPendingNativeWaitAck()) {
      session.requestDialogueAdvance(() => true);
    }
    session.tick();
    if (session.skipping !== true) session.didRender();
  }
  assert.equal(session.wait, 'popup', 'the 56(2,2) keyword popup must open');
  assert.equal(session.popup.keywordId, 2);

  // OK closes the descriptor; the SKIP tap (before the next tick) is admitted.
  assert.equal(session.requestPopupDismiss(() => true), true);
  assert.equal(eventZoneTapDecision({ x: 220, y: 390 }, session.snapshot()), 'start-skip');
  session.setSkipEvent(true);
  session.tick();

  // The B227 drain consumes the ACK and runs on: text 63 (opcode 39 arg 63
  // at index 40) is skipped and the keyword-79 popup opens interactively.
  assert.equal(session.skipping, false, 'the acquisition stopSkip clears the flag');
  assert.equal(session.wait, 'popup');
  assert.equal(session.popup.keywordId, 79);
  assert.equal(session.funcQueue[0].pc, 42, 'text 63 is ahead of the keyword 79 popup');
  assert.equal(pending(session).opcode, 56);
  assert.deepEqual([...pending(session).operands], [79, 2]);
});

test('S01-01: packs 2-6 keep the old closed-popup verdict (dismiss, never skip)', async () => {
  // Pure host predicate with hand snapshots shaped like room-touch-input's.
  const closed = { error: null, wait: 'popup', queue: [{ id: 1, pc: 0, length: 1 }], skipping: false, popup: null, select: null };
  assert.equal(eventZoneTapDecision({ x: 220, y: 390 }, closed, 2), 'dismiss-popup');
  assert.equal(eventZoneTapDecision({ x: 220, y: 390 }, closed, 6), 'dismiss-popup');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s01-01-op20-nonchoice-skip-drop.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s01-01-op20-nonchoice-skip-drop", async () => {
/**
 * S01-01: an opcode-20 yield that does NOT follow a choice drops its '#'.
 *
 * Native rules re-derived from scratch/apk/assets/guest/libroomofprey1.arm32:
 * - EventMgr_onFunctions 0x38b2c..0x38b44 (opcode 20): Token_get 1 byte into
 *   _funcVar and return 0, so the script yields one frame with
 *   _lastFuncIndex = 20.
 * - EventMgr_KeyPressed 0x379ac..0x379c4: '#' (0x23) with no NtPopup open
 *   sets _bSkipEvent during that yield frame.
 * - EventMgr_tickEvent 0x3959c..0x395c4: the next Render copies
 *   _otherEvent = _funcVar[0], calls EventMgr_endEvent(0) 0x3800c ->
 *   EventMgr_initTemp 0x37fbc..0x37fd0 which zeroes _bSkipEvent, then
 *   EventMgr_checkAndDoEvent(-1, id) runs the replacement unskipped.
 * Approved ROP1-B252 keeps a skip only when it was armed in the choice
 * phase-0 frame or in an opcode-20 yield that follows a choice (50/51)
 * confirmed in the same function. Map 12 function 21 (opcode 20 @68 -> 14)
 * has no 50/51, so its yield frame '#' is cleared like the APK and event 14
 * plays in full. The production path here is GameSession.setSkipEvent +
 * tick (the host '#' / SKIP softkey route in src/app.js).
 */

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

function newSession() {
  return new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
}

function driveTo(session, stop, maxSteps = 40000) {
  for (let step = 0; step < maxSteps; step++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (stop(snap)) return snap;
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'select': session.respondSelect(0); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      case 'minigame':
      case 'gameover':
      case 'credits': throw new Error(`drive stopped at terminal wait ${snap.wait}`);
      case 'blocked': throw new Error('drive blocked');
      default: session.tick(); break;
    }
  }
  throw new Error('drive budget exceeded');
}

function drive(session, stop, maxSteps = 8000) {
  for (let step = 0; step < maxSteps; step++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (stop(snap)) return snap;
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'select': session.respondSelect(0); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      default: session.tick(); break;
    }
  }
  throw new Error('drive budget exceeded');
}

function map12Yield(treat) {
  const session = newSession();
  session.enterMap(12);
  driveTo(session, (snap) => snap.wait === null && snap.queue.length === 0);
  assert.equal(session.inspect(12), true);
  const at = driveTo(session, (snap) => (snap.wait === 'yieldTo' && session.yieldTo?.op === 20) || snap.wait === null);
  assert.equal(at.wait, 'yieldTo', 'map 12 F21 must reach its opcode-20 yield');
  assert.equal(session.yieldTo.eventId, 14);
  if (treat) session.setSkipEvent(true);
  session.tick(); // EventMgr_tickEvent 0x3959c replacement
  const shown = [];
  for (let guard = 0; guard < 40000; guard++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`halted: ${snap.error.message}`);
    if (snap.wait === null && snap.queue.length === 0) break;
    switch (snap.wait) {
      case 'dialogue': {
        const id = snap.dialogue.textId;
        if (shown[shown.length - 1] !== id) shown.push(id);
        session.advanceDialogue();
        break;
      }
      case 'popup': session.dismissPopup(); break;
      case 'select': session.respondSelect(0); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      case 'minigame':
      case 'gameover':
      case 'credits': throw new Error(`stopped at ${snap.wait}`);
      default: session.tick(); break;
    }
  }
  return shown;
}

test('S01-01: map 12 F21 -> event 14 shows the full clue scene even with # in the non-choice yield frame', () => {
  const expected = [40, 38, 39, 41, 42, 43, 44, 45, 46, 47, 48];
  const control = map12Yield(false);
  const treatment = map12Yield(true);
  assert.deepEqual(control, expected, 'control without # plays event 14 in full');
  assert.deepEqual(treatment, expected, 'APK drops the yield-frame # in endEvent/initTemp, so event 14 must still play texts 40..43');
});

test('S01-01: a # in a post-choice opcode-20 yield still drains the continuation (B252 scope kept)', () => {
  const session = newSession();
  session.enterMap(31);
  drive(session, (snap) => snap.wait === null && snap.queue.length === 0);
  assert.equal(session.inspect(3), true);
  drive(session, (snap) => snap.wait === 'select');
  const id = session.snapshot().select.id;
  session.beginSelectConfirm(0, id);
  session.finishSelectResume(id);
  assert.equal(session.wait, 'yieldTo');
  assert.equal(session.yieldTo?.op, 20);
  session.setSkipEvent(true);
  session.tick();
  const end = session.snapshot();
  assert.equal(end.status, 'done');
  assert.equal(session.wait, null);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s01-r27-02-b298-trailing-control.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s01-r27-02-b298-trailing-control", async () => {
// Approved ROP1-B298 (S01-R27-02): a page ending with a zero-width control
// code completes on its last-glyph tick (arrow now, an OK now turns).
//
// Native evidence (libroomofprey1.arm32):
// - HF_IsEscape @0x47084 returns 1 for $ & ; \ { | } only.
// - HF_GetByteLenPrintable @0x4732c counts a trailing escape byte into the
//   page total (0x47390 bl HF_IsEscape; 0x473a0..0x473bc pos+1 and the loop
//   continues while pos < total and lines < maxLines), so
//   EventMgr_setCurLineLength @0x372a8 stores a _talkPageTotalLength that
//   includes it (0x372fc bl, 0x3730c str).
// - HF_GetNextLen @0x472c0 / HF_GetNextWord @0x47178 stop after the last
//   printable glyph (0x47310..0x47328 / 0x472b4..0x472bc; 0x47308 and
//   0x472a8..0x472ac are the run-off-the-end returns), so
//   EventMgr_isProceedTalk @0x353e8 (offset < total) stays 1 for one more
//   EventMgr_tickTextBox @0x373c0..0x37468 tick with no new glyph.
// - EventMgr_drawTextFrame @0x36f34..0x36f68 draws the down arrow only when
//   isProceedTalk is 0, and an OK in that extra tick takes the
//   page-still-typing arm 0x373e0..0x37400 (offset = total, textbox stays).
// APk probes on the same bytes show the same for a trailing ';' and a
// trailing space in HF_GetByteLenPrintable; HF_GetNextLen skips space/escape
// and HF_GetNextWord breaks after ' !,.?\n', so only a tail of escapes/spaces
// after the last glyph needs absorbing. The approved correction consumes
// that tail on the last-glyph tick instead of spending a second tick on it.

const root = resolve(__TESTS_DIR, '..');
// The dialogue-choice audit host installs the genuine modular stack itself
// (advanceInput/afterResume already live on the audit context).
const host = {};
const modules = await loadDialogueChoiceModules(root);
const textOp = [37, 255, 7];
const noop = () => {};

function make(text, { textMode = 'basic', command = textOp } = {}) {
  const h = makeDialogueChoiceHost(host, modules, { opcode: 37, text, command, textMode });
  const c = h.ctx;
  Object.assign(c, { request: 1, pendingActions: [], paintBusy: false,
    paintOwner: { busy: () => c.paintBusy }, quickSaveOwnsInput: () => false,
    runAction: (_label, action) => action(1), consumeEntryEffects: noop });
  h.paint();
  return h;
}

function revealUntilArrow(h) {
  const c = h.ctx;
  const page = c.pagesCache.pages[c.pageIndex];
  const rows = [];
  while (c.pagesCache.nativeRawOffset < page.rawEnd) {
    const row = h.step();
    rows.push(row);
    if (rows.length > 200) break;
  }
  return rows;
}

test('approved B298: shipped map 0 text 13 completes on its last glyph in basic mode', () => {
  const h = make('}문을 세게 밀고 당겨 보았지만, 꿈쩍도 하지 않았다.&', { textMode: 'basic' });
  const c = h.ctx;
  const page = c.pagesCache.pages[0];
  assert.equal(page.rawEnd, 31);
  const rows = revealUntilArrow(h);
  assert.equal(rows.length, 22, 'basic reveal finishes in 22 ticks, not 23');
  const items = c.flatPageItems(page);
  assert.equal(c.pagesCache.nativeRawOffset, page.rawEnd);
  assert.equal(c.revealShown, items.length);
  assert.equal(rows.at(-1).arrow, true, 'arrow is on the last-glyph frame');
  assert.equal(rows.at(-2).arrow, false, 'arrow was hidden while glyphs remained');
});

test('approved B298: shipped map 0 text 13 completes on its last word in word mode', () => {
  const h = make('}문을 세게 밀고 당겨 보았지만, 꿈쩍도 하지 않았다.&', { textMode: 'word' });
  const c = h.ctx;
  const page = c.pagesCache.pages[0];
  const rows = revealUntilArrow(h);
  assert.equal(rows.length, 9, 'word reveal finishes in 9 ticks, not 10');
  assert.equal(c.pagesCache.nativeRawOffset, page.rawEnd);
  assert.equal(rows.at(-1).arrow, true);
});

test('approved B298: trailing semicolon and trailing spaces also complete on the last glyph', () => {
  for (const text of ['AB;', 'AB ']) {
    const h = make(text, { textMode: 'basic' });
    const c = h.ctx;
    const page = c.pagesCache.pages[0];
    const first = h.step();
    const lastGlyph = h.step();
    assert.equal(lastGlyph.revealed, c.flatPageItems(page).length);
    assert.equal(c.pagesCache.nativeRawOffset, page.rawEnd);
    assert.equal(lastGlyph.arrow, true, `${text}: arrow on the last-glyph frame`);
    assert.equal(first.arrow, false);
  }
});

test('approved B298: an OK on the completed trailing page advances at once', () => {
  const h = make('AB&', { command: [...textOp, 14, 10] });
  const c = h.ctx;
  h.step();
  const last = h.step();
  assert.equal(c.pagesCache.nativeRawOffset, 3);
  assert.equal(last.arrow, true);
  c.advanceInput();
  h.step();
  assert.equal(h.session.wait, 'delay', 'one OK retires the box instead of spending the tail tick');
});

test('control: a page without trailing controls finishes the same as before', () => {
  const basic = make('AB', { textMode: 'basic' });
  const basicRows = revealUntilArrow(basic);
  assert.equal(basicRows.length, 2);
  assert.equal(basicRows.at(-1).arrow, true);
  const word = make('가나', { textMode: 'word' });
  const wordRows = revealUntilArrow(word);
  assert.equal(wordRows.length, 1);
  assert.equal(wordRows.at(-1).arrow, true);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s02-01-gas-expiry-origin-map.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s02-01-gas-expiry-origin-map", async () => {
// S02-01 (Approved ROP1-B116 travel fix, round 32): a held gas expiry drains
// on its origin map, before an opcode-25 map load, never on the destination.
//
// Native ground truth (libroomofprey1.arm32, re-derived for this fix):
// - GameFrame_drawTimer (0x3d240) tail 0x3d60c..0x3d64c: on elapsed >= limit it
//   calls setSwitchEvent(110, 1) @0x3d620, GameFrame_TimerOff @0x3d62c, then
//   tail-calls EventMgr_checkAndDoEvent(-1, 11) @0x3d63c..0x3d64c against the
//   currently mounted map table.
// - EventMgr_checkAndDoEvent (0x3943c) stores the trigger byte and calls
//   EventMgr_checkEvent (0x392a8), which rejects at 0x392e4..0x392f4 while
//   _curScrToken.end != 0 (the loss Approved ROP1-B116 corrects).
// - EventMgr_tickEvent (0x39510) at 0x39610..0x39634 retires a drained event
//   with a pending map straight into endEvent(0) + LoadFrame_setLoadWhat(7) in
//   the same tick, so the "blocking event ends" boundary is still on the
//   origin map, before the loader. The port resolves the held expiry there
//   (src/game/vm.js postDrain before the pendingMapId branch, and again before
//   an event-map loader is consumed) instead of letting it cross to the
//   destination's entry scene and event 11.
//
// Shipped data driving the production path below (public/assets/maps.json):
// - Map 20 door 0 (70,168) event 2 -> condition 2 -> F5 (op45 + op25 to 21);
//   condition 11 -> F27 (gas death, op54(0) ending 0 + op18(0)).
// - Map 21 door 0 event 2 -> condition 2 -> F5 (op25 to 20); condition 11 ->
//   F27 (dream start: op55(127,1) + op25 to 110), then Map 110 F0 and Map 21
//   condition 0 -> F0 (op54(8) ending 8 + op18(0)).
// - Map 21 entry (condition 0, bit 93 set) must never run before the held
//   Map 20 expiry resolves.


const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((i) => i.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}

function newSession() {
  return new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
}

function driveToStopped(session, { stopOn = new Set(['gameover', 'minigame', 'credits']), maxSteps = 60000 } = {}) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`halted: ${snap.error.message}`);
    if (snap.wait === null && snap.queue.length === 0) return steps;
    if (stopOn.has(snap.wait)) return steps;
    if (steps++ > maxSteps) throw new Error('step budget');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
}

function mapEnterEffects(session, mapId) {
  return session.effects.filter((e) => e.type === 'mapEnter' && e.mapId === mapId);
}

function mapLoadEffects(session) {
  return session.effects.filter((e) => e.type === 'mapLoad' || e.type === 'frameBoundary');
}

test('S02-01 main: Map 20 door confirm on the zero frame plays Map 20 F27 (ending 0), never enters Map 21', () => {
  const s = newSession();
  s.enterMap(20);
  driveToStopped(s);
  assert.equal(s.mapId, 20);
  assert.equal(getSwitchEvent(s.game, 93), 0, 'Map 21 entry marker starts clear');
  // Gas clock armed state (host countdown) plus solved-puzzle bodies bit.
  s.game.timer = { minutes: 1, running: true };
  setSwitchEvent(s.game, 91, 1);
  assert.equal(s.inspect(2), true, 'door 0 event 2 starts its cover-out');
  assert.equal(s.wait, 'mapEffect');
  assert.equal(s.fireTimerExpiry({ nativeFrameTail: true }), false, 'immediate dispatch fails while busy');
  assert.equal(s.pendingTimerExpiry, true);
  assert.equal(getSwitchEvent(s.game, 110), 1);

  driveToStopped(s);

  assert.equal(s.wait, 'gameover');
  assert.equal(s.mapId, 20, 'death runs on the origin map');
  assert.equal(s.pendingTimerExpiry, false);
  assert.equal(mapEnterEffects(s, 21).length, 0, 'destination entry scene never runs');
  assert.equal(mapLoadEffects(s).length, 0, 'the opcode-25 load is dropped, not reserved');
  assert.equal(getSwitchEvent(s.game, 93), 0, 'Map 21 F3/F4 entry bit never set');
  assert.equal(getSwitchKeyword(s.game, 43), 0);
  assert.equal(getSwitchKeyword(s.game, 44), 0);
  assert.equal(getSwitchEvent(s.game, 127), 0, 'destination dream never starts');
  assert.equal(s.hasEnding(0), true, 'origin F27 unlocks ending 0');
  assert.equal(s.hasEnding(8), false, 'destination ending 8 is not unlocked');
  assert.deepEqual(s.pendingRequest, { type: 'gameover', id: 0 });
});

test('S02-01 reverse: Map 21 F5 confirm on the zero frame plays Map 21 F27 (dream), never enters Map 20', () => {
  const s = newSession();
  s.enterMap(21);
  driveToStopped(s);
  assert.equal(s.mapId, 21);
  s.game.timer = { minutes: 1, running: true };
  assert.equal(s.inspect(2), true, 'door event 2 starts F5 (op25 to Map 20)');
  assert.equal(s.snapshot().funcId, 5);
  assert.equal(s.fireTimerExpiry({ nativeFrameTail: true }), false);
  assert.equal(s.pendingTimerExpiry, true);

  driveToStopped(s);

  assert.equal(s.wait, 'gameover');
  assert.equal(mapEnterEffects(s, 20).length, 0, 'destination Map 20 never enters');
  assert.equal(getSwitchEvent(s.game, 127), 1, 'origin dream starts (bit 127)');
  assert.equal(getSwitchEvent(s.game, 128), 1, 'dream return bit set');
  assert.equal(s.hasEnding(0), false, 'destination death never runs');
  assert.equal(s.hasEnding(8), true, 'origin dream completes to ending 8');
});

test('S02-01 control: idle expiry on Map 20 is unchanged (immediate F27, ending 0)', () => {
  const s = newSession();
  s.enterMap(20);
  driveToStopped(s);
  s.game.timer = { minutes: 1, running: true };
  setSwitchEvent(s.game, 91, 1);
  assert.equal(s.fireTimerExpiry({ nativeFrameTail: false }), true, 'idle dispatch succeeds at once');
  assert.equal(s.pendingTimerExpiry, false);
  assert.equal(s.snapshot().funcId, 27, 'Map 20 F27 queued immediately');

  driveToStopped(s);

  assert.equal(s.wait, 'gameover');
  assert.equal(s.mapId, 20);
  assert.equal(s.hasEnding(0), true);
  assert.equal(s.hasEnding(8), false);
  assert.equal(mapEnterEffects(s, 21).length, 0);
});

test('S02-01 loader wait: expiry armed while the op25 loader waits still resolves on the origin', () => {
  const s = newSession();
  s.enterMap(20);
  driveToStopped(s);
  s.game.timer = { minutes: 1, running: true };
  setSwitchEvent(s.game, 91, 1);
  assert.equal(s.inspect(2), true);
  // Drain the blocking event to the reserved loader without firing expiry.
  let guard = 0;
  while (s.wait !== 'loader' && guard++ < 1000) {
    const snap = s.snapshot();
    if (snap.wait === 'dialogue') s.advanceDialogue();
    else if (snap.wait === 'popup') s.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { s.didRender(); s.tick(); }
    else s.tick();
  }
  assert.equal(s.wait, 'loader');
  assert.deepEqual(s.pendingLoader?.kind, 7);
  assert.deepEqual(s.pendingLoader?.targetMapId, 21);
  // The clock reaches zero between reservation and consumption.
  assert.equal(s.fireTimerExpiry({ nativeFrameTail: true }), false);
  assert.equal(s.pendingTimerExpiry, true);

  driveToStopped(s);

  assert.equal(mapEnterEffects(s, 21).length, 0, 'loader consumption resolves on the origin');
  assert.equal(s.wait, 'gameover');
  assert.equal(s.mapId, 20);
  assert.equal(s.hasEnding(0), true);
  assert.equal(s.hasEnding(8), false);
});

test('S02-01 serialize: the origin map survives a round-trip and still resolves on Map 20', () => {
  const s = newSession();
  s.enterMap(20);
  driveToStopped(s);
  s.game.timer = { minutes: 1, running: true };
  setSwitchEvent(s.game, 91, 1);
  assert.equal(s.inspect(2), true);
  assert.equal(s.fireTimerExpiry({ nativeFrameTail: true }), false);
  assert.equal(s.pendingTimerExpiry, true);

  const payload = s.serialize();
  assert.equal(payload.pendingTimerExpiry, true);
  assert.equal(payload.pendingTimerExpiryMapId, 20);
  const restored = GameSession.deserialize(JSON.parse(JSON.stringify(payload)),
    { mapsJson, spritesJson, imageDimensions });
  assert.equal(restored.pendingTimerExpiry, true);
  assert.equal(restored.pendingTimerExpiryMapId, 20);
  assert.deepEqual(restored.serialize(), payload, 'round-trip is stable');

  driveToStopped(restored);

  assert.equal(mapEnterEffects(restored, 21).length, 0);
  assert.equal(restored.wait, 'gameover');
  assert.equal(restored.mapId, 20);
  assert.equal(restored.hasEnding(0), true);
  assert.equal(restored.hasEnding(8), false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s02-01-npc-restore-high-maps.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s02-01-npc-restore-high-maps", async () => {
// Approved ROP1-B151 (S02-01): the APK's GameData_setNpcObjectIdx 0x3c070
// restores the per-map NPC motion bank only for (int8)map <= 52
// (0x3c08c ldrsb _curMapNum; 0x3c090 cmp #0x34; 0x3c094 ble), although
// EventMgr_setObjScript opcode 30 -> setSwitchNpc 0x3baf8 writes the bank for
// every map. getMapSwitchNpc 0x3bae8 maps maps 100..118 to their own slots
// 416..567 of the 143-byte _switchNPC bank, so the port restores those
// own-slot maps on every load instead of keeping the original dead store.

const map = id => ({
  id, imageId: 0, doors: [],
  sprites: [
    { resourceId: 39, x: 56, y: 173, eventId: null },
    { resourceId: 39, x: 80, y: 173, eventId: null },
  ],
  conditions: { chunks: [{ id: 0, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2f0002' }] },
  strings: { entries: [] },
});
const mapIds = [16, 53, 100, 102, 118, 127];
const make = gamePack => new GameSession({
  mapsJson: { maps: mapIds.map(map) }, spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 240, h: 206 } }, gamePack,
});

// Real opcode 30 dispatch (EventMgr_setObjScript 0x384ac -> AniObject_SetMotion
// 0x385d4 and setSwitchNpc 0x3baf8).
function storeMotion(session, spriteIndex, motion) {
  const instruction = { opcode: 30, operands: [spriteIndex, motion], offset: 0 };
  session.execute({ id: 1, pc: 0, instructions: [instruction] }, instruction);
}

for (const mapId of [100, 102, 118]) {
  test(`Approved ROP1-B151 (S02-01): map ${mapId} restores its own NPC bank slots on reload`, () => {
    const s = make();
    s.enterMap(mapId);
    storeMotion(s, 0, 1);
    storeMotion(s, 1, 2);
    assert.equal(s.game.spriteMotions[0], 1);
    assert.equal(s.game.spriteMotions[1], 2);
    assert.equal(readNpcSwitch(s.game, mapId, 0), 1);
    assert.equal(readNpcSwitch(s.game, mapId, 1), 2);
    s.drainEffects();

    // loadEvtObj 0x3a754 zeroes the live motions on the next load, then
    // GameData_setNpcObjectIdx's per-sprite loop re-applies the bank.
    s.enterMap(mapId);
    assert.equal(s.wait, 'fade');
    assert.equal(s.game.spriteMotions[0], 1);
    assert.equal(s.game.spriteMotions[1], 2);
    assert.equal(s.effects.some(effect => effect.type === 'spriteMotion'), false,
      'the restore is not a scripted opcode 30');
  });
}

test('Approved ROP1-B151 (S02-01): maps 53..99 and 119..127 keep the APK skipped restore', () => {
  // The APK never reads those rows: 53..99 alias the slots of maps 5..51 and
  // 119+ would pass slot 567 (143 bytes = 572 two-bit slots), so the
  // improvement must not start restoring them.
  for (const mapId of [53, 127]) {
    const s = make();
    s.enterMap(mapId);
    storeMotion(s, 0, 2);
    s.enterMap(mapId);
    assert.equal(s.game.spriteMotions[0] ?? 0, 0, `map ${mapId} stays at the loadEvtObj zero`);
    assert.equal(readNpcSwitch(s.game, mapId, 0), 2, 'the bank write is preserved');
  }
});

test('Approved ROP1-B151 (S02-01): packs 2..6 keep restoring every map', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const s = make(getGamePack(packId));
    // Isolate the shared loader without feeding pack1 bytecode to another VM.
    s.evaluateAndQueue = () => {};
    s.pump = () => {};
    s.game.npcSwitches[118] = { 0: 3 };
    s.enterMap(118);
    assert.equal(s.game.spriteMotions[0], 3, `pack ${packId}`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s02-v01-gas-expiry-confirm-race.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s02-v01-gas-expiry-confirm-race", async () => {
// Approved ROP1-B116 (S02-V01, round 10): confirming an inspection on the
// gas-expiry paint must not permanently drop timeout event 11.
//
// Native ground truth (libroomofprey1.arm32):
// - GameFrame_Render (0x3dad4): 0x3daf0 calls Map_drawMap (0x4f71c), whose
//   Cursor_drawCursor (0x30a98) finishes the 4-frame confirmation (c/_SPR_C_0)
//   via Cursor_doingOkKey (0x309e4), then GameFrame_Render unconditionally
//   tail-calls GameFrame_drawTimer(0) (0x3d240) at 0x3db04..0x3db0c.
// - Cursor_doingOkKey (0x309e4): 0x30a10 reads the collision-selected event,
//   0x30a20 calls EventMgr_OnEventMsgOkKey (0x394e8) installing EventMgr, and
//   0x30a44 tail-calls GameFrame_TimerPause(1) (0x3d0cc).
// - GameFrame_drawTimer (0x3d240): when elapsed >= limit, 0x3d620..0x3d62c
//   sets switch event 110 and calls GameFrame_TimerOff (0x3d1e8), then
//   0x3d63c..0x3d64c calls EventMgr_checkAndDoEvent(-1, 11) (0x3943c).
// - EventMgr_checkEvent (0x392a8): 0x392e4..0x392f4 rejects when
//   _curScrToken.end != 0 before evaluating conditions, permanently losing
//   event 11 in the APK once the blocking inspection finishes.
// - Approved ROP1-B116 keeps native confirmation -> timer order on that Render
//   (setting bit 110 and disarming the clocks while the inspection runs), holds
//   event 11 pending in Pack 1, and dispatches event 11 as soon as the blocking
//   event finishes (unless opcode 22 rearms/disarms or terminal GameOver runs).


async function loadTrackedRoomModules(repoRoot) {
  const m = await loadDialogueChoiceModules(repoRoot);
  m.renderer = rendererModule;
  m.cursor = cursorModule;
  m.catalog = catalogModule;
  m.spritesJson = JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/sprites.json'), 'utf8'));
  m.catalogs = m.catalog.loadCatalogs(JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/catalogs.json'), 'utf8')));
  const rawManifest = JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/manifest.json'), 'utf8'));
  const imageDimensions = {};
  for (const r of rawManifest.records.filter((rec) => rec.name?.startsWith('mt/_IMG_M_'))) {
    const im = rawManifest.images.find((i) => i.id === r.imageIds[0]);
    imageDimensions[Number(r.name.slice(10))] = { w: im.width, h: im.height };
  }
  imageDimensions[23] = { ...imageDimensions[18] };
  m.originalContext = {
    mapsJson: m.mapsJson,
    spritesJson: m.spritesJson,
    imageDimensions,
    characterData: catalogCharacterData(m),
  };
  return m;
}

const root = resolve(__TESTS_DIR, '..');
const modules = await loadTrackedRoomModules(root);
// The room-effects audit host installs the genuine modular stack itself;
// every seam the fixture drives (renderGame/frameLoop/advanceInput/...)
// already lives on the audit context, so no extracted source is needed.
const roomHost = {};
const noop = () => {};

function advanceUntilIdleOrTimer(session) {
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 400) {
    if (session.effects.some((effect) => effect.type === 'timer')) return 'timer';
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else {
      session.tick();
      if (session.wait !== 'loader') session.didRender();
    }
  }
  return session.wait;
}

function makeShippedMap17GasHarness({ customMap17 = null } = {}) {
  const { ctx: c } = makeRoomHost(roomHost, modules, 206, 206);
  const mapsJson = customMap17
    ? {
      ...modules.originalContext.mapsJson,
      maps: modules.originalContext.mapsJson.maps.map((m) => (m.id === 17 ? customMap17 : m)),
    }
    : modules.originalContext.mapsJson;
  const session = new GameSession({ ...modules.originalContext, mapsJson });

  // Reach shipped Map 17's live 10-minute gas phase (F14 opcode 22(10)) honestly.
  session.loadMap(17);
  assert.equal(advanceUntilIdleOrTimer(session), null);
  session.drainEffects();
  for (const eventId of [5, 5]) {
    assert.equal(session.inspect(eventId), true);
    assert.equal(advanceUntilIdleOrTimer(session), null);
    session.drainEffects();
  }
  assert.equal(session.inspect(2), true);
  assert.equal(advanceUntilIdleOrTimer(session), 'timer');

  let now = 1000;
  let queuedFrame = null;
  const calls = [];
  const paints = [];
  const pending = [];
  const profileSaves = [];
  // The genuine profile-save effect persists through the global localStorage
  // (module-imported storeProfile), so record writes on a memory storage
  // installed as the global (the suite snapshot/restores it afterwards).
  const profileStorageData = new Map();
  const profileStorage = {
    getItem: (key) => profileStorageData.get(key) ?? null,
    setItem: (key, value) => {
      profileStorageData.set(key, String(value));
      profileSaves.push(JSON.parse(String(value)));
    },
    removeItem: (key) => { profileStorageData.delete(key); },
  };
  globalThis.localStorage = profileStorage;

  Object.assign(c, modules.actions, {
    GAME_PACK: session.gamePack,
    session,
    maps: session.mapsById,
    sprites: modules.sprites,
    imageDimensions: modules.originalContext.imageDimensions,
    lastSnap: session.snapshot(),
    request: 1,
    screen: 'game',
    appHidden: false,
    paused: false,
    halt: false,
    mg: null,
    secondary: null,
    terminalGo: null,
    nativeCursorOwner: null,
    pendingActions: [],
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    pendingNativeQuitSave: null,
    pendingRoomTimerResume: null,
    quickSaveState: null,
    menuRepaintWanted: null,
    miniLoaderOwner: null,
    gameTickMs: 55,
    lastTick: 1000,
    lastPlaytimeTick: 1000,
    lastMenuTick: 0,
    lastQuickRetry: 0,
    playtimeMs: 0,
    menuTickCount: 0,
    MENU_CADENCE_MS: 50,
    lastGeometry: null,
    armedUseSlot: null,
    useCursorArmed: false,
    profile: createProfile(),
    localStorage: profileStorage,
    mergeProfile: (_prev, exported) => importProfile(exported),
    loadProfile: () => createProfile(),
    timerRun: { running: false, minutes: 0, endsAt: 0, remainingMs: 0 },
    timerExpired: false,
    Date: { now: () => now },
    performance: { now: () => now },
    requestAnimationFrame: (callback) => { queuedFrame = callback; },
    gate: { isCurrent: (token) => token === c.request },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    ensureGameOverOwner: () => null,
    hitTestHudBottom,
    nativeMenu: { isOpen: () => false, snapshot: () => ({ open: false }) },
    minimapController: { isOpen: () => false, getPlan: () => null },
    playEffectSound: noop,
    ensureTrack: noop,
    trackKeyFor: () => null,
    syncChrome: noop,
    notify: noop,
    focusCanvas: noop,
    paintSessionAcquisitionOverlay: async () => {},
    runAction: (_name, action) => action(c.request),
    takeOwnedAction: (action) => action,
    pauseWithBoundary: (error) => { throw error; },
    reportError: (error) => { throw error; },
  });

  // The audit room host parks a neutral pack descriptor on c.pack; this
  // shipped Pack-1 scenario must resolve pack 1 (native cursor boundary +
  // timer tail) and share the runtime paint/placed owners across lanes.
  c.pack = session.gamePack;
  c.paintOwner = c.runtime.paintOwner;
  c.placedSprites = c.runtime.placedSprites;
  const rec = makeRecordingRenderer(modules);
  c.renderer = rec.renderer;
  const timerRecord = modules.assets.singleImage(modules.manifest, 'i/_IMG_TN');

  // Drain F14's opcode 22(10) effect into the real host timer, then finish F14 dialogues 43/44.
  // Approved ROP1-B267: armed paused while the instruction dialogue owns the frame.
  c.processEffects(session.drainEffects(), c.request);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.minutes, 10);
  assert.equal(advanceUntilIdleOrTimer(session), null);
  c.processEffects(session.drainEffects(), c.request);
  c.lastSnap = session.snapshot();
  assert.equal(c.isRoomIdle(c.lastSnap), true);
  // GameFrame_Process resumes the paused gas clock when the room owns the frame.
  c.resumeTimer();
  assert.equal(c.timerRun.running, true);

  const realRender = c.renderer.render.bind(c.renderer);
  c.renderer.render = async (scene) => {
    const confirmation = structuredClone(session.snapshot().nativeCursorInput?.confirmation ?? null);
    const result = await realRender(scene);
    paints.push({
      clock: now,
      frame: c.gameFrame,
      waitAfterMapPaint: session.wait,
      funcAfterMapPaint: session.snapshot().funcId,
      confirmationBeforePaint: confirmation,
      timerRemainingMs: scene.timer?.remainingMs ?? null,
      status: result.status,
    });
    return result;
  };

  const realInspect = session.inspect.bind(session);
  session.inspect = (eventId) => {
    const dispatched = realInspect(eventId);
    calls.push({ kind: 'inspect', eventId, dispatched, funcId: session.snapshot().funcId });
    return dispatched;
  };

  const realExpiry = session.fireTimerExpiry.bind(session);
  session.fireTimerExpiry = (opts) => {
    const digits = rec.ops.filter((op) => op.op === 'image' && op.url === timerRecord.src).length;
    const waitBefore = session.wait;
    const funcBefore = session.snapshot().funcId;
    const dispatched = realExpiry(opts);
    calls.push({
      kind: 'fireTimerExpiry',
      opts: opts ? { ...opts } : null,
      dispatched,
      digits,
      waitBefore,
      funcBefore,
      funcAfter: session.snapshot().funcId,
      bit110: getSwitchEvent(session.game, 110),
    });
    return dispatched;
  };

  const realRenderGame = c.renderGame;
  c.renderGame = (...args) => {
    const task = realRenderGame(...args);
    pending.push(task);
    return task;
  };

  c.requestAnimationFrame(c.frameLoop);
  const flush = async () => {
    // The genuine frame loop defers the paint behind the native frame-load
    // barrier (paintRoomStep), so a barrier-deferred renderGame can register
    // a fresh pending task after the first drain; drain until quiescent for
    // several consecutive microtask rounds (image-load chains take a few).
    let emptyRounds = 0;
    for (let round = 0; round < 512 && emptyRounds < 16; round++) {
      while (pending.length) await Promise.all(pending.splice(0));
      await Promise.resolve();
      emptyRounds = pending.length ? 0 : emptyRounds + 1;
    }
  };
  const frame = async (time) => {
    now = time;
    assert.equal(typeof queuedFrame, 'function', `expected queued RAF at ${time}`);
    const callback = queuedFrame;
    queuedFrame = null;
    callback(time);
    await flush();
  };
  const clear = () => {
    calls.length = 0;
    paints.length = 0;
    rec.ops.length = 0;
  };

  return { c, session, calls, paints, rec, profileSaves, frame, flush, clear };
}

test('Approved ROP1-B116 (S02-V01): confirming Map 17 event 6 on the gas-expiry Render runs F23 then delivers C11 (F25 -> GameOver 0)', async () => {
  const h = makeShippedMap17GasHarness();
  const { c, session } = h;
  const endsAt = c.timerRun.endsAt;
  assert.equal(endsAt, 601000);

  // Map 17 origin is (17, 97); world (65, 185) selects floor zone event 6 -> F23.
  // Schedule 1 touch-move paint + 4 c/_SPR_C_0 confirmation paints so the 4th
  // confirmation paint lands at endsAt (remainingMs === 0).
  const t0 = endsAt - 4 * 55;
  assert.equal(c.queueNativeWorldPoint({ x: 17 + 65, y: 97 + 185 }), true);

  await h.frame(t0); // consumes world point (65, 185) and queues OK for next Process
  assert.equal(session.snapshot().cursor.x, 65);
  assert.equal(session.snapshot().cursor.y, 185);
  assert.equal(session.wait, null);

  await h.frame(t0 + 55); // confirmation paint 1/4
  await h.frame(t0 + 110); // confirmation paint 2/4
  await h.frame(t0 + 165); // confirmation paint 3/4
  assert.equal(session.wait, null);
  assert.equal(c.timerRun.running, true);
  assert.equal(getSwitchEvent(session.game, 110), 0);

  h.clear();
  await h.frame(endsAt); // confirmation paint 4/4 coincides with gas deadline (remainingMs === 0)

  // Native order on that Render is preserved: Cursor_doingOkKey starts F23 and pauses
  // gas first, then GameFrame_drawTimer draws 8 zero digits, sets bit 110, disarms
  // both clocks, and holds event 11 pending while F23 runs.
  assert.equal(h.paints.length, 1);
  assert.equal(h.paints[0].timerRemainingMs, 0);
  assert.equal(h.calls.length, 2);
  assert.deepEqual(h.calls[0], { kind: 'inspect', eventId: 6, dispatched: true, funcId: 23 });
  assert.deepEqual(h.calls[1], {
    kind: 'fireTimerExpiry',
    opts: { nativeFrameTail: true },
    dispatched: false,
    digits: 8,
    waitBefore: 'camera',
    funcBefore: 23,
    funcAfter: 23,
    bit110: 1,
  });
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.minutes, 0);
  assert.deepEqual(session.game.timer, { minutes: 0, running: false });

  // Drive F23 (op2 cursor glide to (65,192) -> op37 text 56) through real frameLoop ticks.
  let t = endsAt;
  let guard = 0;
  while (session.wait !== 'dialogue' && guard++ < 20) {
    t += 55;
    await h.frame(t);
  }
  assert.equal(session.wait, 'dialogue');
  assert.equal(session.snapshot().funcId, 23);
  assert.equal(session.dialogue?.textId, 56);

  // Advance through F23 and held C11 (F25) via the real host advanceInput() + frameLoop;
  // the room must never return to untimed idle, and F25 must unlock Ending 0 and reach GameOver 0.
  let sawUntimedIdle = false;
  let enteredF25 = false;
  guard = 0;
  while (session.wait !== 'gameover' && guard++ < 200) {
    if ((session.wait === 'dialogue' || session.wait === 'delay') && !session.hasPendingNativeWaitAck()) {
      c.advanceInput();
    }
    t += 55;
    await h.frame(t);
    const snap = session.snapshot();
    if (snap.funcId === 25) enteredF25 = true;
    if (snap.wait === null && snap.funcId === null) {
      sawUntimedIdle = true;
      break;
    }
  }

  assert.equal(sawUntimedIdle, false, 'expired gas room must never return to untimed idle');
  assert.equal(enteredF25, true, 'held timeout event 11 (F25) must run as soon as F23 ends');
  assert.equal(Boolean(session.pendingTimerExpiry), false);
  assert.equal(session.wait, 'gameover');
  assert.deepEqual(session.pendingRequest, { type: 'gameover', id: 0 });
  assert.equal(getSwitchEnd(session.profile, 0), 1, 'F25 opcode 54(0) unlocks Time Over ending 0');
  assert.equal(h.profileSaves.length, 1, 'processEffects persists Ending 0 profileSave immediately');
});

test('Approved ROP1-B116 (S02-V01) control: without simultaneous confirmation, the same Map 17 deadline Render dispatches F25 immediately', async () => {
  const h = makeShippedMap17GasHarness();
  const { c, session } = h;
  const endsAt = c.timerRun.endsAt;

  await h.frame(endsAt - 55);
  assert.equal(session.wait, null);
  assert.equal(getSwitchEvent(session.game, 110), 0);

  h.clear();
  await h.frame(endsAt);

  assert.equal(h.paints.length, 1);
  assert.equal(h.paints[0].timerRemainingMs, 0);
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.calls[0], {
    kind: 'fireTimerExpiry',
    opts: { nativeFrameTail: true },
    dispatched: true,
    digits: 8,
    waitBefore: null,
    funcBefore: null,
    funcAfter: 25,
    bit110: 1,
  });
  assert.equal(Boolean(session.pendingTimerExpiry), false);
  assert.equal(session.wait, 'fade');
  assert.equal(session.snapshot().funcId, 25);
  assert.equal(c.timerRun.running, false);
});

test('Approved ROP1-B116 (S02-V01) guards: skip, opcode 22 rearm/disarm, opcode 19 minigame handoff, serialize, and non-pack1', async () => {
  // 1. Skipping (#) the blocking inspection after serialize/deserialize still delivers C11 without skipping C11 itself.
  {
    const h = makeShippedMap17GasHarness();
    const { c, session } = h;
    const endsAt = c.timerRun.endsAt;
    const t0 = endsAt - 4 * 55;
    c.queueNativeWorldPoint({ x: 17 + 65, y: 97 + 185 });
    await h.frame(t0);
    await h.frame(t0 + 55);
    await h.frame(t0 + 110);
    await h.frame(t0 + 165);
    await h.frame(endsAt);
    assert.equal(session.snapshot().funcId, 23);

    // Roundtrip serialize/deserialize while the held expiry is pending mid-event.
    const saved = session.serialize();
    const restored = GameSession.deserialize(saved, modules.originalContext);
    restored.setSkipEvent(true);
    restored.tick();
    assert.equal(restored.snapshot().funcId, 25, 'skipping F23 delivers held timeout event 11 (F25)');
    assert.equal(restored.skipping, false, 'skip clears at F23 end before F25 begins');
    assert.equal(restored.wait, 'fade');
    assert.equal(Boolean(restored.pendingTimerExpiry), false);
  }

  // 2. If the blocking script explicitly disarms/rearms the timer via opcode 22 (e.g. Map 21 F7 op22(0)),
  //    pendingTimerExpiry is cleared and C11 does not fire.
  {
    const orig17 = modules.originalContext.mapsJson.maps.find((m) => m.id === 17);
    const customMap17 = {
      ...orig17,
      functions: {
        ...orig17.functions,
        // Append op22(0) ('1600') after F23's existing bytecode ('024100c00025ff38').
        chunks: orig17.functions.chunks.map((fc) => (fc.id === 23 ? { ...fc, hex: `${fc.hex}1600` } : fc)),
      },
    };
    const h = makeShippedMap17GasHarness({ customMap17 });
    const { c, session } = h;
    const endsAt = c.timerRun.endsAt;
    const t0 = endsAt - 4 * 55;
    c.queueNativeWorldPoint({ x: 17 + 65, y: 97 + 185 });
    await h.frame(t0);
    await h.frame(t0 + 55);
    await h.frame(t0 + 110);
    await h.frame(t0 + 165);
    await h.frame(endsAt);
    assert.equal(session.pendingTimerExpiry, true);

    let t = endsAt;
    while (session.wait !== 'dialogue') {
      t += 55;
      await h.frame(t);
    }
    session.advanceDialogue(); // executes trailing op22(0) and finishes F23
    assert.equal(Boolean(session.pendingTimerExpiry), false);
    assert.equal(session.wait, null);
    assert.equal(session.snapshot().funcId, null);
  }

  // 3. If a minigame-entry event (opcode 19, e.g. Map 17 F7) starts on the gas-expiry Render,
  //    held C11 runs at the opcode-19 event boundary instead of opening an untimed minigame.
  {
    const orig17 = modules.originalContext.mapsJson.maps.find((m) => m.id === 17);
    const f7 = orig17.functions.chunks.find((fc) => fc.id === 7);
    const customMap17 = {
      ...orig17,
      functions: {
        ...orig17.functions,
        chunks: orig17.functions.chunks.map((fc) => (fc.id === 23 ? { ...fc, hex: f7.hex } : fc)),
      },
    };
    const h = makeShippedMap17GasHarness({ customMap17 });
    const { c, session } = h;
    const endsAt = c.timerRun.endsAt;
    const t0 = endsAt - 4 * 55;
    c.queueNativeWorldPoint({ x: 17 + 65, y: 97 + 185 });
    await h.frame(t0);
    await h.frame(t0 + 55);
    await h.frame(t0 + 110);
    await h.frame(t0 + 165);
    await h.frame(endsAt);
    assert.equal(session.wait, 'dialogue');

    session.advanceDialogue(); // reaches op19(0) yieldTo
    assert.equal(session.wait, 'yieldTo');
    session.tick(); // fireYieldAction(op 19) intercepts held expiry and dispatches F25
    assert.equal(session.snapshot().funcId, 25);
    assert.equal(session.wait, 'fade');
    assert.equal(session.pendingLoader, null);
    assert.equal(Boolean(session.pendingTimerExpiry), false);
  }

  // 4. Packs 2..6 reject fireTimerExpiry({ nativeFrameTail: true }) while busy.
  for (const packId of [2, 3, 4, 5, 6]) {
    const s = new GameSession({
      mapsJson: { maps: [] },
      spritesJson: { sprites: [] },
      gamePack: { id: packId },
    });
    s.game.timer = { minutes: 1, running: true };
    s.wait = 'dialogue';
    assert.throws(() => s.fireTimerExpiry({ nativeFrameTail: true }), /event busy/);
    assert.equal(Boolean(s.pendingTimerExpiry), false);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s02-v01-retry-held-acquisition.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s02-v01-retry-held-acquisition", async () => {
// S02-V01: GameOver_initGame 0x3e274 wipes every bag item of types 43..29 on
// the kind-0 retry (loop 0x3e2a8..0x3e2c0 calling Item_removeItemAll 0x4a2e8,
// only caller GameOver_end 0x3e490 for _overData == 0 -> map 16 / loader 7).
// EventMgr_increaseItem 0x364e0 ignores Item_insertItem 0x4a3b8's full-bag
// rejection (0x36514), so the APK simply drops that item and still notifies;
// nothing is held natively. Under Approved ROP1-B30 the port holds a full-bag
// acquisition, so the retry reset must drop held grants of types 29..43 too.

const map = (id, entryFlag) => ({
  id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: `37${entryFlag.toString(16).padStart(2, '0')}01` },
    { id: 1, hex: '1200370601' }] },
  strings: { entries: [] },
});
const context = () => ({
  mapsJson: { maps: [map(19, 4), map(16, 5), map(105, 7), map(2, 8)] },
  spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
  nativeRandom: createPack1NativeRandom(),
});
// 15 slots, including type 29 (removed by the retry) so the reset frees one.
const FULL_BAG = [0, 1, 2, 5, 7, 8, 9, 10, 12, 13, 14, 17, 18, 19, 29];

function holdInFullBag(item) {
  const s = new GameSession(context());
  s.game.itemSlots = [...FULL_BAG];
  s.loadMap(19);
  s.funcQueue = [{ id: 1, pc: 0, instructions: [{ opcode: 23, operands: Uint8Array.of(item), offset: 0 }] }];
  s.tick();
  assert.equal(s.wait, 'yield');
  assert.deepEqual(s.pendingAcquisitions, [item], 'Approved ROP1-B30 holds the full-bag grant');
  assert.deepEqual(s.game.itemSlots, FULL_BAG);
  s.tick();
  assert.equal(s.wait, null);
  s.drainEffects();
  return s;
}

function retryIntoMap16(s) {
  s.fireYieldAction({ op: 18, id: 0 });
  assert.deepEqual(s.pendingRequest, { type: 'gameover', id: 0 });
  s.resolveGameOver();
  assert.equal(s.wait, 'loader');
  assert.deepEqual(s.pendingLoader, { kind: 7, reason: 'gameover-retry', originMapId: 19, targetMapId: 16 });
  s.tick();
  assert.equal(s.mapId, 16);
  assert.equal(s.pendingLoader, null);
}

for (const item of [29, 33, 43]) {
  test(`S02-V01: kind-0 retry drops a held type ${item} grant like GameOver_initGame does`, () => {
    const s = holdInFullBag(item);
    retryIntoMap16(s);

    assert.deepEqual(s.pendingAcquisitions, [],
      'the APK keeps no item of types 29..43 across the retry');
    assert.equal(s.game.itemSlots.some(type => type >= 29 && type <= 43), false);
    assert.equal(s.popup, null, 'no acquisition popup after the retry');
    assert.equal(s.effects.some(effect => effect.type === 'acquire' && effect.itemId === item), false);
    assert.equal(s.game.itemSlots.includes(item), false);

    // A later idle drain must not resurrect the dropped grant either.
    for (let i = 0; i < 3 && s.wait === null; i++) s.tick();
    assert.deepEqual(s.pendingAcquisitions, []);
    assert.equal(s.game.itemSlots.includes(item), false);
  });
}

test('S02-V01: a held grant outside types 29..43 is still delivered after the retry', () => {
  const s = holdInFullBag(16);
  retryIntoMap16(s);

  assert.deepEqual(s.pendingAcquisitions, [], 'the held item was delivered');
  assert.equal(s.wait, 'popup', 'Approved ROP1-B30 keeps the popup path');
  assert.deepEqual(s.popup, { type: 0, itemId: 16, arg: 0, title: null, text: null });
  assert.equal(s.game.itemSlots.includes(16), true);
  assert.equal(s.game.itemSlots.some(type => type >= 29 && type <= 43), false);
});

test('S02-V01: packs 2..6 and a new run keep their existing held-acquisition behaviour', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const s = new GameSession({ ...context(), gamePack: { id: packId } });
    s.game.itemSlots = [...FULL_BAG];
    s.pendingAcquisitions = [33];
    s.pendingRequest = { type: 'gameover', id: 0 };
    s.wait = 'gameover';
    s.resolveGameOver();
    assert.deepEqual(s.pendingAcquisitions, [33], `pack ${packId} never holds natively; list untouched`);
  }

  const fresh = new GameSession(context());
  fresh.pendingAcquisitions = [33];
  fresh.startNewGame();
  assert.deepEqual(fresh.pendingAcquisitions, [], 'resetTransient still clears a new run');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s02-v02-side-effect-resume.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s02-v02-side-effect-resume", async () => {
/**
 * S02-V02 (round 37 review ruling): side-effect resume without PC migration.
 *
 * The B383/B384/B385 corrections are APPROVED_SIDE_EFFECTS after shipped
 * anchors (src/game/vm.js); decoded instruction lists and queue PCs stay
 * exactly shipped, so serialize()/deserialize() needs no version stamp and
 * no migration. A version-1 snapshot saved before the anchor resumes at
 * the anchor, runs it and then the effect; a snapshot saved after it
 * already carries the effect's state and resumes at the same instruction.
 * Fixtures are real serialize() captures of the shipped instruction
 * stream at the review waits: Map 7 F0/F1 dialogue, Map 15 F3/F4 title,
 * Map 47 F1 fade, locked and unlocked (generated with the shipped
 * decoder; each resumes at the same shipped instruction at the base and
 * ends in the corrected door / zone state).
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}
const opts = { mapsJson, spritesJson, imageDimensions };
const snapshots = JSON.parse(readFileSync(new URL('tests/fixtures/rop1-s02-v02-side-effect-resume-snapshots.json', root), 'utf8'));

function step(session) {
  if (session.wait === 'dialogue') session.advanceDialogue();
  else if (session.wait === 'popup') session.dismissPopup();
  else if (session.wait === 'select') session.respondSelect(0);
  else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
  else session.tick();
}

/** The [fn, byte offset, opcode] of the first instruction a restored session runs, or null when it drains. */
function nextExecuted(session) {
  let first = null;
  const execute = session.execute.bind(session);
  session.execute = (entry, instruction) => {
    first ??= [entry.id, instruction.offset, instruction.opcode];
    return execute(entry, instruction);
  };
  for (let i = 0; i < 5000 && session.busy && first === null; i++) step(session);
  return first;
}

function drain(session) {
  for (let i = 0; i < 5000 && session.busy; i++) step(session);
}

function shippedNext(row) {
  const map = mapsJson.maps.find((entry) => entry.id === row.map);
  const chunk = map.functions.chunks.find((entry) => entry.id === row.payload.funcQueue[0].id);
  const instructions = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: row.map, chunkId: chunk.id });
  const pc = row.payload.funcQueue[0].pc;
  const ins = instructions[pc];
  return ins ? [chunk.id, ins.offset, ins.opcode] : null;
}

test('S02-V02 side effects: review snapshots resume at the shipped instruction and end corrected', () => {
  assert.equal(snapshots.length, 8, 'eight real review captures: Map 7 F0/F1, Map 15 F3/F4, Map 47 F1');
  for (const row of snapshots) {
    const payload = JSON.parse(JSON.stringify(row.payload));
    const restored = GameSession.deserialize(JSON.parse(JSON.stringify(payload)), opts);
    assert.equal(restored.wait, payload.wait, `map ${row.map} clear ${row.clearCount} unlocked ${row.unlocked}: the saved wait is preserved`);
    assert.equal(restored.funcQueue[0].pc, payload.funcQueue[0].pc, `map ${row.map}: the saved PC is used unchanged (no migration)`);
    assert.deepEqual(restored.dialogue, payload.dialogue, `map ${row.map}: the saved dialogue is preserved`);
    assert.deepEqual(nextExecuted(restored), shippedNext(row), `map ${row.map} clear ${row.clearCount} unlocked ${row.unlocked}: resumes at the shipped instruction`);
    // Re-serialize before the wait clears and restore again: no out-of-range migration.
    const fresh = GameSession.deserialize(JSON.parse(JSON.stringify(payload)), opts);
    const again = GameSession.deserialize(JSON.parse(JSON.stringify(fresh.serialize())), opts);
    assert.equal(again.funcQueue[0].pc, fresh.funcQueue[0].pc, `map ${row.map}: the second round trip keeps the PC`);
    const resumed = GameSession.deserialize(JSON.parse(JSON.stringify(payload)), opts);
    drain(resumed);
    if (row.map === 7) {
      assert.equal(resumed.game.doors[5].state, row.unlocked ? 1 : 0,
        `map 7 clear ${row.clearCount} unlocked ${row.unlocked}: the restored door ends ${row.unlocked ? 'open' : 'closed'}`);
    } else if (row.map === 15) {
      assert.equal(resumed.game.objShow['6:7'], false, `map 15 clear ${row.clearCount}: the restored zone ends hidden`);
    } else if (row.map === 47) {
      assert.equal(resumed.game.doors[0].state, row.unlocked ? 1 : 0,
        `map 47 unlocked ${row.unlocked}: the restored door ends ${row.unlocked ? 'open' : 'closed'}`);
    }
  }
});

test('S02-V02 side effects: a snapshot saved before the anchor runs the anchor and then the effect', () => {
  // Map 7 F0 locked dialogue snapshot rewound to the op 41(5) anchor with the
  // shipped open door: resuming must execute the anchor and close door 5.
  const row7 = snapshots.find((entry) => entry.map === 7 && entry.clearCount === 1 && entry.unlocked === 0);
  assert.ok(row7, 'the Map 7 F0 locked dialogue snapshot is in the fixture');
  {
    const rewound = JSON.parse(JSON.stringify(row7.payload));
    rewound.funcQueue[0].pc = 0;
    rewound.game.doors[5].state = 1;
    const restored = GameSession.deserialize(rewound, opts);
    assert.deepEqual(nextExecuted(restored), [0, 0, 41], 'the rewound Map 7 queue resumes at the op 41(5) anchor');
    const resumed = GameSession.deserialize(JSON.parse(JSON.stringify(rewound)), opts);
    drain(resumed);
    assert.equal(resumed.game.doors[5].state, 0, 'resuming before the anchor closes door 5');
  }
  // Map 15 F3 title snapshot rewound to the op 33(6,6,0) anchor with zone 7 live: resuming must hide it.
  const row15 = snapshots.find((entry) => entry.map === 15 && entry.clearCount === 1);
  assert.ok(row15, 'the Map 15 F3 title snapshot is in the fixture');
  {
    const rewound = JSON.parse(JSON.stringify(row15.payload));
    rewound.funcQueue[0].pc = 34;
    rewound.game.objShow['6:7'] = true;
    const restored = GameSession.deserialize(rewound, opts);
    assert.deepEqual(nextExecuted(restored), [3, 99, 33], 'the rewound Map 15 queue resumes at the op 33(6,6,0) anchor');
    const resumed = GameSession.deserialize(JSON.parse(JSON.stringify(rewound)), opts);
    drain(resumed);
    assert.equal(resumed.game.objShow['6:7'], false, 'resuming before the anchor hides zone 7');
  }
  // Map 47 F1 locked fade snapshot rewound to the op 30(0,1) anchor with the shipped open door: resuming must close door 0.
  const row47 = snapshots.find((entry) => entry.map === 47 && entry.unlocked === 0);
  assert.ok(row47, 'the Map 47 F1 locked fade snapshot is in the fixture');
  {
    const rewound = JSON.parse(JSON.stringify(row47.payload));
    rewound.funcQueue[0].pc = 0;
    rewound.game.doors[0].state = 1;
    const restored = GameSession.deserialize(rewound, opts);
    assert.deepEqual(nextExecuted(restored), [1, 0, 30], 'the rewound Map 47 queue resumes at the op 30(0,1) anchor');
    const resumed = GameSession.deserialize(JSON.parse(JSON.stringify(rewound)), opts);
    drain(resumed);
    assert.equal(resumed.game.doors[0].state, 0, 'resuming before the anchor closes door 0');
  }
});

test('S02-V02 side effects: a legal opcode matching the former insertion keeps its PC', () => {
  const variantMaps = structuredClone(mapsJson);
  const variant = variantMaps.maps.find((map) => map.id === 47).functions.chunks.find((fn) => fn.id === 1);
  variant.hex = `206425ff00${variant.hex}`;
  const session = new GameSession({ mapsJson: variantMaps, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(47);
  for (let i = 0; i < 5000 && session.busy && session.wait !== 'dialogue'; i++) step(session);
  assert.equal(session.wait, 'dialogue', 'the authored Map 47 variant reaches its dialogue');
  const payload = session.serialize();
  assert.equal(payload.funcQueue[0].layout, undefined, 'serialize stamps no correction layout on non-APK bytes');
  const restored = GameSession.deserialize(JSON.parse(JSON.stringify(payload)), { mapsJson: variantMaps, spritesJson, imageDimensions });
  assert.equal(restored.funcQueue[0].pc, payload.funcQueue[0].pc, 'the authored PC is used unchanged (no migration)');
  assert.deepEqual(nextExecuted(restored), [1, 5, 30], 'the authored motion setup at offset 5 runs next');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s04-01-op44-transparency.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s04-01-op44-transparency", async () => {
/**
 * S04-01: opcode 44 direction-0 with transparent target 255 keeps the
 * disabled -1 sentinel (no fill) instead of starting at 254.
 *
 * Native: EventMgr_setScreenEffect 0x38460..0x3846c normalises only
 * _screenAlpha == 255 to 254 (0x38464 cmp #0xff, 0x38468 moveq #0xfe,
 * 0x3846c streq), leaving -1 untouched; EventMgr_drawAlpha 0x35860..0x35864
 * (cmp #0xff, bhi) skips DM_FillRectAlphaRGB while _screenAlpha is -1, and
 * EventMgr_tickAlpha 0x352dc clamps -1 + (-5) = -6 up to floor 255 in one
 * tick. The next rung 44(...,225) starts at 254 (fill alpha 1).
 * Pack 1 only; packs 2-6 keep the previous -1 -> 254 start.
 */

function synthSession(funcs) {
  const map = {
    id: 900, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: funcs.map((hex, i) => ({ id: i, hex })) },
    strings: { entries: [] },
  };
  const s = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  s.loadMap(900);
  return s;
}

/** Tick until the wait leaves fade44; return the alphas seen after each tick. */
function runFade44(session, limit = 40) {
  const alphas = [];
  let n = 0;
  while (session.snapshot().wait === 'fade44') {
    if (n++ > limit) throw new Error('fade44 stall');
    session.tick();
    alphas.push(session.snapshot().alpha);
  }
  return alphas;
}

test('S04-01: 44(0,134,86,57,255) from -1 draws no fill on the opcode frame, then 255', () => {
  // 2c 00 86 56 39 ff = opcode 44, direction 0, r=134, g=86, b=57, tail=255.
  const s = synthSession(['', '2c00865639ff']);
  assert.equal(s.snapshot().wait, 'fade44');
  assert.equal(s.snapshot().alpha, -1, 'opcode frame keeps -1 (native setScreenEffect leaves it)');
  assert.equal(overlayForSnapshot(s.snapshot(), { nativeRgb565: true }), null, 'no overlay fill on the opcode frame');
  assert.equal(s.game.screenAlpha.dx, -5);
  assert.equal(s.game.screenAlpha.floor, 255);
  s.tick();
  assert.equal(s.snapshot().alpha, 255, 'first tick clamps -6 to floor 255');
  assert.equal(s.game.screenAlpha.dx, 0);
  // Settle tick finishes the wait in the same number of ticks as the old 254 start.
  s.tick();
  assert.equal(s.snapshot().wait, null);
  assert.equal(s.snapshot().alpha, 255);
});

test('S04-01: the next rung 44(0,134,86,57,225) starts at 254 as before', () => {
  const s = synthSession(['', '2c00865639ff2c00865639e1']);
  // First rung (floor 255) from -1: opcode -1, tick 255, settle done.
  assert.equal(s.snapshot().alpha, -1);
  s.tick();
  assert.equal(s.snapshot().alpha, 255);
  s.tick();
  assert.equal(s.snapshot().wait, 'fade44', 'second rung starts immediately after the first settles');
  assert.equal(s.snapshot().alpha, 254, 'second rung starts at 254 (fill alpha 1)');
  assert.equal(s.game.screenAlpha.floor, 225);
  assert.deepEqual(runFade44(s).slice(0, 3), [249, 241, 229]);
});

test('S04-01: B251 start still applies when floor < 255; packs 2-6 keep 254 at floor 255', () => {
  const s = synthSession(['', '2c00865639e1']);
  assert.equal(s.snapshot().alpha, 254, 'floor 225 still starts at 254 (Approved ROP1-B251)');
  s.tick();
  assert.equal(s.snapshot().alpha, 249);
  // Fresh load with pack override before the opcode runs.
  const map = {
    id: 900, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2c00865639ff' }] },
    strings: { entries: [] },
  };
  const g = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  g.gamePack = { ...g.gamePack, id: 2 };
  g.loadMap(900);
  assert.equal(g.snapshot().alpha, 254, 'pack 2 keeps the previous -1 -> 254 start at floor 255');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s04-v01-choice-notebook-held-screen.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s04-v01-choice-notebook-held-screen", async () => {
// S04-V01 / Approved ROP1-B228 (round 22): opening the reference notebook
// from a choice shown on a held black/white event screen must keep the
// held colour instead of revealing the dimmed room.
//
// Native rules re-derived from scratch/apk/assets/guest/libroomofprey1.arm32:
// - EventMgr_drawMap 0x3786c: 0x37888 cmp r1,#0 (earns _screenAlpha);
//   0x3788c beq 0x378a8 -> 0x378e0 DM_FillRectRGB(lcd,0,0,w,h,_screenColor)
//   with drawMap 0x4f71c only on the non-zero path (0x37890), and
//   GameFrame_drawGameOutUI 0x3c4fc only after drawMap (0x378a4).
// - GMenuFrame_drawMap 0x3afe0: 0x3b020 DM_FillRectRGB black clear,
//   0x3b030 drawMap, 0x3b038 GameFrame_drawGameOutUI, 0x3b054..0x3b068
//   DM_FillRectAlphaRGB black alpha 0xc8; it never loads _screenAlpha
//   (GOT slot 0x510) or _screenColor, so the APK always shows the room.
// - DM_FillRectAlphaRGB 0x32b0c: per RGB565 channel
//   dst = (src*alpha + dst565*(255-alpha)) >> 8 (0x32d00..0x32d48 mla/asr
//   #8), so black alpha 200 over held white 0xffff is 565(6,13,6) =
//   RGB(48,52,48).
// The approved correction keeps the held screen in the PORT's
// choice-reference underlay only: alpha 0 paints the held colour (no room,
// no outer HUD), 1..254 keep the colour overlay over the room, then the
// native alpha-200 dimmer and notebook paint as today.


const W = 240;
const H = 400;
const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));

// ---------------------------------------------------------------- data ----
const mapsJson = await readJson(new URL('../public/assets/maps.json', __TESTS_URL));
const spritesJson = await readJson(new URL('../public/assets/sprites.json', __TESTS_URL));
const manifestJson = await readJson(new URL('../public/assets/manifest.json', __TESTS_URL));
const catalogJson = await readJson(new URL('../public/assets/catalogs.json', __TESTS_URL));
const fontJson = await readJson(new URL('../public/assets/font.json', __TESTS_URL));
const catalogs = loadCatalogs(catalogJson);
const manifest = loadManifest(manifestJson, { base: '' });
const maps = loadMaps(mapsJson);
const sprites = loadSprites(spritesJson);
const bitmapFont = createBitmapFont(fontJson);
const rpt1 = groupChildren(manifest, 'c/RPT1').slice(0, 9);
const iconAdvances = exactIconAdvances(rpt1.map((image) => image.width));

const imageDimensions = {};
for (const record of manifestJson.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name ?? '');
  if (!match) continue;
  const first = manifest.imageById.get(record.imageIds[0]);
  if (first) imageDimensions[Number(match[1])] = { w: first.width, h: first.height };
}
const characterData = {
  profileOfRow: (rowId) => getCharacterProfile(catalogs, rowId),
  profileName: (id) => getProfileName(catalogs, id),
};

// ------------------------------------------------- minimal 2D context ----
function parseColor(style, alpha) {
  if (typeof style !== 'string') return [0, 0, 0, alpha];
  let m = /^#([0-9a-f]{3})$/i.exec(style);
  if (m) {
    return [parseInt(m[1][0] + m[1][0], 16), parseInt(m[1][1] + m[1][1], 16),
      parseInt(m[1][2] + m[1][2], 16), alpha];
  }
  m = /^#([0-9a-f]{6})$/i.exec(style);
  if (m) {
    return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16),
      parseInt(m[1].slice(4, 6), 16), alpha];
  }
  m = /^rgba?\(([^)]+)\)$/i.exec(style);
  if (m) {
    const p = m[1].split(',').map((value) => Number(value.trim()));
    return [p[0], p[1], p[2], p.length > 3 ? alpha * p[3] : alpha];
  }
  return [0, 0, 0, alpha];
}

class FakeCanvas {
  constructor(width = W, height = H) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }
  getContext() { return new FakeCtx(this); }
}

class FakeCtx {
  constructor(canvas) {
    this.canvas = canvas;
    this.fillStyle = '#000';
    this.strokeStyle = '#000';
    this.globalAlpha = 1;
    this.lineWidth = 1;
    this.imageSmoothingEnabled = false;
    this._state = [];
    this._clip = { x0: 0, y0: 0, x1: canvas.width, y1: canvas.height };
    this._path = null;
  }
  save() {
    this._state.push({ fillStyle: this.fillStyle, strokeStyle: this.strokeStyle,
      globalAlpha: this.globalAlpha, lineWidth: this.lineWidth, clip: { ...this._clip } });
  }
  restore() {
    const s = this._state.pop();
    if (!s) return;
    this.fillStyle = s.fillStyle;
    this.strokeStyle = s.strokeStyle;
    this.globalAlpha = s.globalAlpha;
    this.lineWidth = s.lineWidth;
    this._clip = s.clip;
  }
  beginPath() { this._path = null; }
  rect(x, y, w, h) { this._path = { x0: x, y0: y, x1: x + w, y1: y + h }; }
  clip() {
    if (!this._path) return;
    const c = this._clip, p = this._path;
    this._clip = { x0: Math.max(c.x0, p.x0), y0: Math.max(c.y0, p.y0),
      x1: Math.min(c.x1, p.x1), y1: Math.min(c.y1, p.y1) };
  }
  translate() {}
  scale() {}
  _blendPx(x, y, r, g, b, a) {
    if (x < this._clip.x0 || x >= this._clip.x1 || y < this._clip.y0 || y >= this._clip.y1) return;
    if (x < 0 || y < 0 || x >= this.canvas.width || y >= this.canvas.height) return;
    const d = this.canvas.data, p = (y * this.canvas.width + x) * 4;
    if (a >= 1) { d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255; return; }
    d[p] = Math.round(r * a + d[p] * (1 - a));
    d[p + 1] = Math.round(g * a + d[p + 1] * (1 - a));
    d[p + 2] = Math.round(b * a + d[p + 2] * (1 - a));
    d[p + 3] = 255;
  }
  fillRect(x, y, w, h) {
    const [r, g, b, a] = parseColor(this.fillStyle, this.globalAlpha);
    const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.canvas.width, Math.ceil(x + w));
    const y1 = Math.min(this.canvas.height, Math.ceil(y + h));
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) this._blendPx(xx, yy, r, g, b, a);
  }
  strokeRect(x, y, w, h) {
    const lw = this.lineWidth || 1;
    const [r, g, b, a] = parseColor(this.strokeStyle, this.globalAlpha);
    for (let xx = Math.round(x); xx < Math.round(x + w); xx++) {
      for (let k = 0; k < lw; k++) {
        this._blendPx(xx, Math.round(y) + k, r, g, b, a);
        this._blendPx(xx, Math.round(y + h) - 1 - k, r, g, b, a);
      }
    }
    for (let yy = Math.round(y); yy < Math.round(y + h); yy++) {
      for (let k = 0; k < lw; k++) {
        this._blendPx(Math.round(x) + k, yy, r, g, b, a);
        this._blendPx(Math.round(x + w) - 1 - k, yy, r, g, b, a);
      }
    }
  }
  drawImage(source, dx, dy, dw, dh) {
    if (!source || !source.data) return;
    const sw = source.width, sh = source.height;
    const tw = dw === undefined ? sw : dw, th = dh === undefined ? sh : dh;
    const a = this.globalAlpha;
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        const s = (Math.min(sh - 1, Math.max(0, Math.floor((y * sh) / th))) * sw
          + Math.min(sw - 1, Math.max(0, Math.floor((x * sw) / tw)))) * 4;
        const sa = (source.data[s + 3] / 255) * a;
        if (sa <= 0) continue;
        this._blendPx(Math.round(dx) + x, Math.round(dy) + y,
          source.data[s], source.data[s + 1], source.data[s + 2], sa);
      }
    }
  }
  getImageData(x, y, w, h) {
    const out = new Uint8ClampedArray(w * h * 4);
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const s = ((y + yy) * this.canvas.width + (x + xx)) * 4, d = (yy * w + xx) * 4;
        out[d] = this.canvas.data[s];
        out[d + 1] = this.canvas.data[s + 1];
        out[d + 2] = this.canvas.data[s + 2];
        out[d + 3] = this.canvas.data[s + 3];
      }
    }
    return { data: out, width: w, height: h };
  }
  putImageData(image, x, y) {
    for (let yy = 0; yy < image.height; yy++) {
      for (let xx = 0; xx < image.width; xx++) {
        const s = (yy * image.width + xx) * 4, d = ((y + yy) * this.canvas.width + (x + xx)) * 4;
        this.canvas.data[d] = image.data[s];
        this.canvas.data[d + 1] = image.data[s + 1];
        this.canvas.data[d + 2] = image.data[s + 2];
        this.canvas.data[d + 3] = image.data[s + 3];
      }
    }
  }
}

// --------------------------------- genuine modular Pack-1 host stack ----
// buildSceneState/pagesForDialogue/flatPageItems/slicePageForReveal are the
// real room-paint/dialogue-reveal lane implementations installed by the
// harness context; the fixture stubs below keep the same inert seams the
// extracted-source fixture used (no placed sprites, no cursor plan, ...).
const menu = createNativeMenu({ isPack1: () => true, getSnapshot: () => null });
const pagesCache = {};
const context = createRop1HostContext({
  GAME_PACK: ROP1_PACK,
  session: null,
  maps,
  imageDimensions,
  manifest,
  sprites,
  catalogs,
  bitmapFont,
  iconAdvances,
  layoutText,
  resolveInitialBg,
  bgRecordName: (imageId) => `mt/_IMG_M_${String(imageId).padStart(2, '0')}`,
  resolveSceneLayout,
  viewportGeometry,
  overlayForSnapshot,
  dialogueLayout,
  effectImagePlacement,
  planHudForSnapshot,
  ROP1_HUD_DESCRIPTOR,
  invertCountForSnapshot,
  isRoomIdle,
  childItems: (name) => groupChildren(manifest, name)
    .map((image) => ({ url: image.src, format: image.format })),
  groupChildren: (m, name) => groupChildren(manifest, name),
  singleImage: (m, name) => singleImage(manifest, name),
  nativeMenu: menu,
  mg: null,
  minimapController: { isOpen: () => false },
  choiceOwner: null,
  syncChoiceOwner: () => {},
  placedDrawsForScene: () => ({ draws: [], placedAdvances: [] }),
  placedSprites: {},
  cursorForSnapshot: () => null,
  INSPECT: false,
  gameFrame: 0,
  timerRun: {},
  iconItems: null,
  pagesCache,
  pageIndex: 0,
  revealShown: 0,
  getProfileName,
  acquireModelForPopup: () => null,
  popupForSnapshot: () => null,
  portraits: { expressionFor: () => ({ seq: 0, frame: 0 }) },
  portraitPlacement: () => ({ x: 0, y: 301 }),
  dialogueKeyOf: () => 'key',
  flashlightRadiusFor: () => 10,
  timerRemainingMs: () => 0,
  roomFloorForMap: () => null,
  mapTitleText: () => '',
  STANDARD_BORDER,
  STANDARD_FILL_ALPHA,
});
context.nativeMenu = menu;
context.placedDrawsForScene = () => ({ draws: [], placedAdvances: [] });
context.cursorForSnapshot = () => null;
const buildSceneState = (snap, options) => context.buildSceneState(snap, options);

// --------------------------------------------------------- VM driver ----
function driveToChoice({ mapId, trigger, eventId, setup }) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions,
    profile: undefined, characterData, gamePack: ROP1_PACK });
  session.loadMap(mapId);
  session.endEventToIdle();
  if (setup) setup(session);
  const fired = session.dispatchEvent(trigger, eventId);
  let snap = session.snapshot();
  for (let i = 0; i < 5000 && snap.wait !== 'select' && !snap.error
    && snap.wait !== 'gameover'; i++) {
    if (snap.wait === 'dialogue') snap = session.advanceDialogue();
    else if (snap.wait === 'popup') snap = session.dismissPopup();
    else snap = session.tick();
  }
  context.session = session;
  return { session, snap, fired };
}

// -------------------------------------------------------- composition ----
const imageBySrc = new Map();
for (const image of manifest.imageById.values()) {
  if (image?.src) imageBySrc.set(image.src, { width: image.width, height: image.height });
}

function makeRenderer(canvas) {
  const images = new Map();
  const loadImage = async (url) => {
    const meta = imageBySrc.get(url) ?? { width: W, height: 206 };
    const key = `${meta.width}x${meta.height}`;
    let image = images.get(key);
    if (!image) {
      const data = new Uint8ClampedArray(meta.width * meta.height * 4);
      for (let p = 0; p < data.length; p += 4) {
        data[p] = 255;
        data[p + 1] = 0;
        data[p + 2] = 255;
        data[p + 3] = 255;
      }
      image = { width: meta.width, height: meta.height, data };
      images.set(key, image);
    }
    return image;
  };
  const renderer = Object.create(Renderer.prototype);
  renderer.canvas = canvas;
  renderer.rasterCanvas = canvas;
  renderer.ctx = canvas.getContext('2d');
  renderer.font = bitmapFont;
  renderer.presentation = null;
  renderer.cache = new Map();
  renderer.nativeImagePixels = new WeakMap();
  renderer.bgDerived = new Map();
  renderer.generation = 1;
  renderer.current = () => true;
  renderer.derivedBackground = (bg) => bg;
  renderer.invertCountOf = () => 0;
  renderer.loadImage = loadImage;
  return renderer;
}

async function compose(scene) {
  const canvas = new FakeCanvas();
  const renderer = makeRenderer(canvas);
  const prepared = await renderer.prepareScene(scene);
  assert.equal(prepared.status, 'ready');
  const result = renderer.paintComposedScene(prepared.resolved);
  assert.equal(result.status, 'painted');
  return { canvas, renderer };
}

function pixel(canvas, x, y) {
  const p = (y * W + x) * 4;
  return [canvas.data[p], canvas.data[p + 1], canvas.data[p + 2]];
}

function histogram(canvas, box) {
  const counts = new Map();
  for (let y = box.y0; y < box.y0 + box.h; y++) {
    for (let x = box.x0; x < box.x0 + box.w; x++) {
      const key = pixel(canvas, x, y).join(',');
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return counts;
}

// Exact RGB565 truncation used by the held-colour fill (Approved ROP1-B161).
function exact565([r, g, b]) {
  return [(r >> 3) << 3, (g >> 2) << 2, (b >> 3) << 3];
}

// DM_FillRectAlphaRGB 0x32b0c integer blend at RGB565 precision.
function dim565([r, g, b], alpha = 200) {
  const inverse = 255 - alpha;
  const [dr, dg, db] = exact565([r, g, b]);
  return [((dr * inverse) >> 11) << 3,
    ((dg * inverse) >> 10) << 2,
    ((db * inverse) >> 11) << 3];
}

function roomBox(mapId) {
  const map = maps.get(mapId);
  const dims = imageDimensions[map.imageId];
  const w = Math.min(dims.w, W);
  const h = Math.min(dims.h, 296);
  return { x0: (W - w) >> 1, y0: 52 + ((296 - h) >> 1), w, h };
}

// The three shipped phase-9 choices reachable on a held (alpha 0) screen:
// map 116 ev0 f2 (47(1,5) black @9, choice @15), map 31 ev10 f24
// (47(3,5) white @8, choice @23), map 109 ev0 f0 (46(1) black @87,
// choice @94).
const HELD_SITES = [
  { name: 'map109-e0-f0', mapId: 109, trigger: 1, eventId: 0,
    setup: (s) => { s.game.clearCount = 1; setSwitchEvent(s.game, 3, 1); },
    color: [0, 0, 0] },
  { name: 'map116-e0-f2', mapId: 116, trigger: 1, eventId: 0, setup: null,
    color: [0, 0, 0] },
  { name: 'map31-e10-f24', mapId: 31, trigger: 1, eventId: 10,
    setup: (s) => setSwitchQuest(s.game, 35, 1), color: [255, 255, 255] },
];

// Stub notebook art: opaque 4x4 blocks so "the notebook still paints over
// the dimmer" is observable without decoding the s/RMNO/s/RCNO banks.
function artImage(r, g, b) {
  const data = new Uint8ClampedArray(4 * 4 * 4);
  for (let p = 0; p < data.length; p += 4) {
    data[p] = r;
    data[p + 1] = g;
    data[p + 2] = b;
    data[p + 3] = 255;
  }
  return { width: 4, height: 4, data };
}
const noteArt = artImage(0, 0, 255);
const NOTEBOOK_ASSETS = {
  noteImages: [noteArt],
  noteParts: Array.from({ length: 81 }, () => ({ image: 0, x: 0, y: 0 })),
  rmni: Array(10).fill(artImage(255, 0, 0)),
  rmgm: Array(7).fill(artImage(0, 255, 0)),
  rmnt: Array(6).fill(artImage(255, 255, 0)),
  rpt1: Array(10).fill(artImage(0, 255, 255)),
};

for (const site of HELD_SITES) {
  test(`ROP1-B228 ${site.name}: held event screen survives the choice notebook underlay`, async () => {
    const { session, snap } = driveToChoice(site);
    assert.equal(snap.wait, 'select', `${site.name} reaches the shipped choice`);
    assert.equal(snap.alpha, 0, 'the event holds the screen at _screenAlpha == 0');
    assert.deepEqual(Object.values(snap.screenColor), site.color);

    // The scene itself (notebook closed, EventMgr_drawMap 0x37884 owner) is
    // untouched: the held colour already replaces the room and outer HUD.
    const closedScene = buildSceneState(snap, { nativeEventMap: true });
    assert.equal(closedScene.map, null);
    assert.equal(closedScene.hud.outer, false);
    assert.deepEqual([...closedScene.overlay.nativeRgb565], site.color);

    menu.open(1, { choiceRef: true });
    try {
      const scene = buildSceneState(snap);
      // At the base the notebook branch forces alpha -1: the map is built
      // and the held colour is dropped. The improved underlay is the
      // EventMgr_drawMap alpha-0 path: held colour only, no room, no outer.
      assert.equal(scene.map, null);
      assert.equal(scene.hud, null);
      assert.equal(scene.overlay.storedAlpha, 0);
      assert.deepEqual([...scene.overlay.nativeRgb565], site.color);

      const { canvas, renderer } = await compose(scene);
      // Held colour only: the whole frame is one flat RGB565 colour, so no
      // room pixel (objects/cursor/flashlight/outer HUD) is visible.
      const box = roomBox(site.mapId);
      const held = histogram(canvas, { x0: 0, y0: 0, w: W, h: H });
      assert.equal(held.size, 1, `${site.name}: underlay must be flat`);
      const heldColour = [...held.keys()][0].split(',').map(Number);
      assert.deepEqual(heldColour, exact565(site.color));

      // GMenuFrame_drawMap 0x3b054..0x3b068 then black alpha 200, and
      // GMenuFrame_Render 0x3b49c paints the notebook after it.
      const plan = describeNativeMenuDraw(menu.snapshot(), snap, catalogs);
      const dimmer = plan.draws.find((draw) => draw.op === 'dimmer');
      const notebook = plan.draws.find((draw) => draw.op === 'notebook');
      assert.equal(Math.round(dimmer.alpha * 255), 200);
      assert.deepEqual([notebook.x, notebook.y, notebook.parts], [82, 166, 81]);
      paintNativeMenu(renderer, plan, NOTEBOOK_ASSETS, {}, { nativeAlpha: true });

      const expected = dim565(site.color);
      for (const [x, y] of [[220, 200], [box.x0 + 2, box.y0 + 2],
        [box.x0 + box.w - 3, box.y0 + box.h - 3], [120, 330]]) {
        assert.deepEqual(pixel(canvas, x, y), expected,
          `${site.name}: no room pixel at ${x},${y}`);
      }
      // Notebook art is drawn unchanged at its native origin over the dimmer.
      assert.deepEqual(pixel(canvas, 82, 166), [0, 0, 255]);
    } finally {
      menu.close(false);
    }
  });
}

test('ROP1-B228 controls: idle and fully visible choice notebooks are unchanged', async () => {
  // Idle room notebook: openNativeMenu(0) is not a choice reference, so the
  // base menu underlay (alpha -1, room + outer HUD) still applies.
  const idleSession = new GameSession({ mapsJson, spritesJson, imageDimensions,
    profile: undefined, characterData, gamePack: ROP1_PACK });
  idleSession.loadMap(50);
  idleSession.endEventToIdle();
  const idleSnap = idleSession.snapshot();
  context.session = idleSession;
  assert.equal(idleSnap.alpha, -1);
  menu.open(0);
  let idleScene;
  try {
    idleScene = buildSceneState(idleSnap);
  } finally {
    menu.close(false);
  }
  assert.ok(idleScene.map);
  assert.equal(idleScene.hud.outer, true);
  assert.equal(idleScene.overlay, null);

  // A shipped choice shown on a fully visible screen (map 112 ev0 f0,
  // alpha 255): the base forced alpha -1; keeping 255 must not change a
  // single composed pixel because overlayForSnapshot 255 is already null.
  const visible = driveToChoice({ mapId: 112, trigger: 1, eventId: 0, setup: null });
  assert.equal(visible.snap.wait, 'select');
  assert.equal(visible.snap.alpha, 255);
  menu.open(1, { choiceRef: true });
  let visibleScene, baseEquivalentScene;
  try {
    visibleScene = buildSceneState(visible.snap);
    baseEquivalentScene = buildSceneState({ ...visible.snap, alpha: -1 });
  } finally {
    menu.close(false);
  }
  assert.ok(visibleScene.map);
  assert.equal(visibleScene.hud.outer, true);
  assert.equal(visibleScene.overlay, null);
  const visibleCanvas = (await compose(visibleScene)).canvas;
  const baseCanvas = (await compose(baseEquivalentScene)).canvas;
  assert.deepEqual(Buffer.from(visibleCanvas.data), Buffer.from(baseCanvas.data));

  // A held mid-fade screen (1..254) keeps the colour overlay over the room
  // before the notebook dimmer, as EventMgr_drawAlpha 0x35844 does.
  menu.open(1, { choiceRef: true });
  let midFadeScene;
  try {
    midFadeScene = buildSceneState({ ...visible.snap, alpha: 128,
      screenColor: { r: 255, g: 0, b: 0 } });
  } finally {
    menu.close(false);
  }
  assert.ok(midFadeScene.map);
  assert.equal(midFadeScene.hud.outer, true);
  assert.equal(midFadeScene.overlay.storedAlpha, 128);
  assert.deepEqual([...midFadeScene.overlay.nativeRgb565], [255, 0, 0]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-01-b340-item-jump.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-01-b340-item-jump", async () => {
// Approved ROP1-B340 (S05-01): Cursor_MoveAndCheck 0x317a0..0x31828 sets motion 3 for item type 1 (no type test), Cursor_drawCursor 0x30c0c only handles motion 1 so motion 3 is never cleared, getCursorColW 0x30314 motion 3 is (-4,-4,18,14) vs motion 0 (-4,-4,14,14). The port retires item motion 3 after the same 4 jump paints as the hand and the item hit area is the icon rect at every motion.
test('Approved ROP1-B340 (S05-01): item motion 3 retires after 4 paints like the hand', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('item');
  input.setMovement(3, 4, 'item');
  assert.equal(input.movement.motion, 3);
  // Simulate 4 paints through movementPainted (the production pain path). Each receipt must match sequence/frame/mode/motion/direction.
  for (let i = 0; i < 4; i++) {
    const receipt = { sequence: input.movement.sequence, frame: input.movement.frame, motion: 3, direction: 4, mode: 'item' };
    assert.equal(input.movementPainted(receipt), true, `paint ${i} retires frame`);
  }
  assert.equal(input.movement, null, 'item motion 3 is retired after the hand jump frames');
  // Hand path also retires after 4 (sanity: hand still retires)
  const input2 = new NativeCursorInput();
  input2.syncMovementMode('examine');
  input2.setMovement(3, 4, 'examine');
  for (let i = 0; i < 4; i++) {
    const receipt = { sequence: input2.movement.sequence, frame: input2.movement.frame, motion: 3, direction: 4, mode: 'examine' };
    assert.equal(input2.movementPainted(receipt), true);
  }
  assert.equal(input2.movement, null);
});

test('Approved ROP1-B340 (S05-01): item hit area is the icon rect even while motion 3 is running (no 18-wide jump box)', () => {
  const rectIcon = cursorCollisionRect({ x: 100, y: 100 }, { mode: 'item', iconIndex: 0 });
  assert.deepEqual(rectIcon, { x: 100, y: 100, w: 13, h: 13 });
  // Production contact while motion 3 is running must still use the icon rect, not the 18-wide box
  const input = new NativeCursorInput();
  input.syncMovementMode('item');
  input.setMovement(3, 4, 'item');
  const snap = {
    cursor: { x: 100, y: 100, type: 1, visible: true },
    useData: [0, -1, -1],
    doors: [], zones: [{ x: 115, y: 100, w: 5, h: 5, eventId: 42, enabled: true }],
    viewport: { dims: { w: 240, h: 400 } }, edgeMap: [-1,-1,-1,-1], objPos: {}, objShow: {}, spriteMotions: {},
  };
  // Zone at x=115 is inside the old 18-wide box [96,96,18,14] (96+18=114 inclusive? Actually 115 is 115 >114 so even 18-wide would miss. Use x=112 which is inside 18-wide (112<=114) but outside icon? Icon [100,100,13,13] max 113 inclusive, so 112 is inside both. Need a point where 18-wide hits but icon misses: zone at x=114? 18-wide max 114, icon max 113. So x=114 is inside 18-wide but outside icon.
  // For p/RMI[0] 13x13, icon max x = 100+13=113. Hand jump 18-wide max = 96+18=114. So x=114 hits jump box but misses icon.
  const zoneJumpOnly = [{ x: 114, y: 100, w: 2, h: 2, eventId: 43, enabled: true }];
  const snapJump = { ...snap, zones: zoneJumpOnly };
  const contact = checkNativeCursorContact(input, snapJump, { id: 0, sprites: [], doors: [], zones: [] }, new Map(), { checkEdge: false });
  // With icon rect, the x=114 zone must NOT be hit (icon 113 max)
  assert.equal(contact.hit, null, 'jump-box-only hotspot is not selected once the item uses the icon rect');
  // And a zone covered by the icon IS hit
  const zoneIcon = [{ x: 112, y: 100, w: 2, h: 2, eventId: 44, enabled: true }];
  const input2 = new NativeCursorInput();
  input2.syncMovementMode('item');
  input2.setMovement(3, 4, 'item');
  const contact2 = checkNativeCursorContact(input2, { ...snap, zones: zoneIcon }, { id: 0, sprites: [], doors: [], zones: [] }, new Map(), { checkEdge: false });
  assert.equal(contact2.hit?.eventId, 44, 'icon-covered zone is selected');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-02-b341-jump-save.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-02-b341-jump-save", async () => {
// Approved ROP1-B341 (S05-02): Cursor_MoveAndCheck order move(+-40) before setGCurMotion(-1,3) (0x317a0..0x317b4) can switch to foot while a previous motion 3 still runs, Cursor_ChangeFootCursor 0x2fd38..0x2fd4c saves motion 2 or 3 in +0x38, setBeforeCursor 0x3018c..0x301d8 restores it with setGCurMotion resetting the bank frame to 0, Cursor_drawCursor 0x30bb0..0x30be0 replays all 4 frames. The port saves a motion-3 as ended motion 0 so the restore shows an ordinary step.
test('Approved ROP1-B341 (S05-02): a running jump is not replayed when foot is left', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('examine');
  input.lastDirection = 3;
  input.setMovement(3, 3, 'examine');
  // Touch a foot condition: the production path saves the running jump
  input.syncMovementMode('foot');
  assert.equal(input.visualMode, 'foot');
  assert.equal(input.beforeFootMode, 'examine');
  assert.ok(input.beforeFootMovement, 'foot remembers the before movement');
  // The approved fix saves motion 3 as motion 0 (ended). At the base this was 3.
  assert.equal(input.beforeFootMovement.motion, 0, 'saved jump is ended, not kept as motion 3');
  assert.equal(input.movement, null);
  // A held fast motion 2 must still survive (native saves both 2 and 3; only 3 is improved)
  const inputFast = new NativeCursorInput();
  inputFast.syncMovementMode('examine');
  inputFast.setMovement(2, 4, 'examine');
  inputFast.syncMovementMode('foot');
  assert.equal(inputFast.beforeFootMovement.motion, 2, 'held fast motion 2 still survives');
  // Leaving foot restores motion 0, not a 4-frame replay
  input.syncMovementMode('examine');
  assert.equal(input.visualMode, 'examine');
  // The restored movement is the saved ended motion (0), not motion 3 from frame 0
  assert.ok(input.movement, 'restore creates a movement');
  assert.equal(input.movement.motion, 0);
  assert.equal(input.movement.frame, 0);
  // Facing uses lastDirection per Approved ROP1-B14, but motion is 0 so no replay frames are queued beyond 1
  // Simulate a paint: motion 0 should not enter the 4-frame jump retire path
  const seq = input.movement.sequence;
  const receipt = { sequence: seq, frame: input.movement.frame, motion: 0, direction: input.movement.direction, mode: 'examine' };
  assert.equal(input.movementPainted(receipt), true);
  // Frame advances beyond 0 without staying in a jump; crucially no 4-frame jump was replayed
  // With the original bug this restore would be motion 3 frame 0 requiring 4 paints to retire; now it is motion 0.
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-03-b342-item-icon-hit.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-03-b342-item-icon-hit", async () => {
const spriteData = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));

function makeSessionWithItem(itemType) {
  const session = new GameSession({
    mapsJson: { maps: [{
      id: 0, imageId: 0,
      sprites: [], doors: [],
      conditions: { chunks: [{ id: 0, hex: '' }] },
      functions: { chunks: [{ id: 0, hex: '' }] },
      strings: { entries: [] },
    }] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 400 } },
  });
  session.enterMap(0);
  session.gamePack = { id: 1, name: 'rop1' };
  session.game.itemSlots = [itemType];
  // Use production pickUseSlot path via GameSession helpers? Use direct assignment plus native input
  // Import pickUseSlot from player-actions for production path
  return session;
}

// Approved ROP1-B342 (S05-03): Cursor_drawCursor 0x30c0c..0x30c30 paints MI_DrawImage(icon,x,y,anchor8) -> [x,x+w-1]x[y,y+h-1]; getCursorColW/H 0x30314/0x302c0 bank type>0?type-1:type gives hand box (-4,-4,14,14) for the APK hit test (checkCollision 0x2ff8c). The port now measures [x,x+w) x [y,y+h) of the selected p/RMI child.
test('Approved ROP1-B342 (S05-03): armed item hit rect is the painted icon rect, not the hand box', () => {
  const session = makeSessionWithItem(0); // p/RMI[0] is 13x13 from manifest
  pickUseSlot(session, 0);
  const input = new NativeCursorInput(session.nativeDirectionKeys);
  session.nativeCursorInput = input;
  input.syncMovementMode('item');
  const snap = session.snapshot();
  // cursorCollisionRect direct: item mode with iconIndex 0 -> (x,y,13,13)
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }, { mode: 'item', iconIndex: 0 }), { x: 100, y: 100, w: 13, h: 13 });
  // Hand cursor unchanged
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }), { x: 96, y: 96, w: 14, h: 14 });
  // Production contact: point 8,82 over map-0 zone 4 (20,69,12,27) is hit by the 13x13 icon [8,82,13,13] but missed by the hand box [4,78,14,14]
  const mapRec = session.mapsById.get(0);
  // Build a tiny map record with one zone equal to event 4 for deterministic test (uses production layout)
  const testMap = { id: 0, sprites: [], doors: [], zones: [] };
  // Use synthetic zones to avoid relying on shipped layout drift, but keep production check path
  const zoneIconCovers = [{ x: 20, y: 69, w: 12, h: 27, eventId: 4, enabled: true }];
  const snap2 = { ...session.snapshot(), cursor: { x: 8, y: 82, type: 1, visible: true }, useData: [...session.game.useData], doors: [], zones: [], viewport: { dims: { w: 240, h: 400 } }, edgeMap: [-1,-1,-1,-1], objPos: {}, objShow: {}, spriteMotions: {} };
  const input2 = new NativeCursorInput(session.nativeDirectionKeys);
  input2.syncMovementMode('item');
  // Need snapshot cursor to be item type for underlyingMode
  const contactIcon = checkNativeCursorContact(input2, { ...snap2, zones: zoneIconCovers }, testMap, session.nativeCursorSpriteDefs ?? new Map(), { checkEdge: false });
  assert.equal(contactIcon.hit?.eventId, 4, 'icon rect covers zone first columns and selects it');
  // A hotspot touched only by the old 4-px strip left of the icon is NOT selected: zone ending at x-1
  // Icon at (100,100) is [100,100,13,13]; hand box is [96,96,14,14]. Zone [92,100,4,4] is x92..96: hand hits (96), icon misses (100).
  const zoneStrip = [{ x: 92, y: 100, w: 4, h: 4, eventId: 99, enabled: true }];
  const input3 = new NativeCursorInput(session.nativeDirectionKeys);
  input3.syncMovementMode('item');
  const snap3 = { cursor: { x: 100, y: 100, type: 1, visible: true }, useData: [0, -1, -1], doors: [], zones: zoneStrip, viewport: { dims: { w: 240, h: 400 } }, edgeMap: [-1,-1,-1,-1], objPos: {}, objShow: {}, spriteMotions: {}, cursorCameraTarget: null };
  const contactStrip = checkNativeCursorContact(input3, snap3, { id: 0, sprites: [], doors: [], zones: [] }, new Map(), { checkEdge: false });
  // For the strip zone, the contact owner scans zones after doors/sprites; snapshot zones empty here so no hit. Instead test via hit-oracle: direct rect overlap
  // Icon rect does not overlap strip zone, hand rect does. Verify via rectsOverlap: icon at 100 misses, hand at 96 hits.
  const iconRect = cursorCollisionRect({ x: 100, y: 100 }, { mode: 'item', iconIndex: 0 });
  const handRect = cursorCollisionRect({ x: 100, y: 100 });
  const strip = { x: 92, y: 100, w: 4, h: 4 };
  // inclusive overlap: icon [100,100,13,13] vs strip [92,100,4,4] -> strip x+w=96 < 100 => miss
  assert.equal(strip.x + strip.w < iconRect.x, true, 'icon misses strip');
  // hand [96,96,14,14] vs strip [92,100,4,4] overlaps at 96
  assert.equal(strip.x + strip.w >= handRect.x && strip.x <= handRect.x + handRect.w, true, 'hand would hit strip, proving the strip existed');
  // Production contact for a zone only in the strip must therefore miss (if we put the zone in zones, contact should be null)
  const input4 = new NativeCursorInput(session.nativeDirectionKeys);
  input4.syncMovementMode('item');
  const snap4 = { cursor: { x: 100, y: 100, type: 1, visible: true }, useData: [0, -1, -1], doors: [], zones: zoneStrip, viewport: { dims: { w: 240, h: 400 } }, edgeMap: [-1,-1,-1,-1], objPos: {}, objShow: {}, spriteMotions: {} };
  const contactStrip2 = checkNativeCursorContact(input4, snap4, { id: 0, sprites: [], doors: [], zones: [] }, new Map(), { checkEdge: false });
  assert.equal(contactStrip2.hit, null, 'strip-only hotspot is not selected with the icon rect');
});

test('Approved ROP1-B342 (S05-03): hand cursor hits are unchanged (hand box still -4,-4,14,14)', () => {
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }, { mode: 'examine', motion: 0, spriteDefs: new Map(Object.entries({
    'c/_SPR_C_0': { parsed: { sequences: [{ frames: [{ directions: [{ collisionA: { present: true, x: -4, y: -4, width: 14, height: 14 } }] }] }] } }
  })) }), { x: 96, y: 96, w: 14, h: 14 });
});

// Review S05-03: the no-icon state (type 1, useData[0] = -1 after opcode 9 + key 1) must keep the pre-change hand-bank hit rect at the CURRENT motion and the legacy 14x14 box for hitTest.
// Native: Cursor_drawCursor 0x30c0c..0x30c30 paints the icon by useData[0]; when useData[0] = -1 the port paints the examine hand (describeCursor fallback) and the APK measures the hand bank at the CURRENT motion.
// At the buggy HEAD, checkNativeCursorContact used the motion-0 box (missing the 12px zone) and hitTest used a zero-size rect (missing the hotspot).
test('Review S05-03: no-icon item-type cursor keeps hand-bank hit at current motion and legacy box', () => {
  const rect = (x, y, width, height) => ({ present: true, x, y, width, height });
  const frame = (a) => ({ directions: [{ collisionA: a }] });
  const def = (...seqs) => ({ parsed: { sequences: seqs.map(frames => ({ frames })) } });
  const spriteDefs = {
    'c/_SPR_C_0': def([frame(rect(-4, -4, 14, 14))], [frame(rect(-4, -4, 14, 14))],
      [frame(rect(-4, -4, 18, 14))], [frame(rect(-4, -4, 18, 14))]),
  };
  // (a) checkNativeCursorContact with movement motion 2: a zone at x+12 (112) is inside the 18x14 motion-2 box [96,96,18,14] but outside the motion-0 box [96,96,14,14].
  const input = new NativeCursorInput();
  input.syncMovementMode('item');
  input.setMovement(2, 4, 'item');
  const snap = {
    cursor: { x: 100, y: 100, type: 1, visible: true },
    useData: [-1, -1, -1],
    doors: [], zones: [{ x: 112, y: 100, w: 5, h: 5, eventId: 42, enabled: true }],
    viewport: { dims: { w: 300, h: 300 } }, edgeMap: [-1, -1, -1, -1],
    objPos: {}, objShow: {}, spriteMotions: {},
  };
  const contact = checkNativeCursorContact(input, snap, { id: 0, sprites: [], doors: [], zones: [] }, spriteDefs, { checkEdge: false });
  assert.equal(contact.hit?.eventId, 42, 'motion-2 hand bank at x+12 still selects the zone when useData[0] = -1');

  // At motion 0 the same zone (x=112) is outside, so no hit — proves the motion is actually used.
  const input0 = new NativeCursorInput();
  input0.syncMovementMode('item');
  const contact0 = checkNativeCursorContact(input0, snap, { id: 0, sprites: [], doors: [], zones: [] }, spriteDefs, { checkEdge: false });
  assert.equal(contact0.hit, null, 'motion-0 hand box misses the x+12 zone');

  // (b) hitTest uses the legacy 14x14 box when the icon index is invalid: a hotspot directly under the point is still hit instead of a zero-size miss.
  const snapHit = {
    cursor: { x: 100, y: 100, type: 1, visible: true },
    useData: [-1, -1, -1],
    doors: [], zones: [{ x: 96, y: 96, w: 14, h: 14, eventId: 7, enabled: true }],
    viewport: { dims: { w: 300, h: 300 } }, edgeMap: [-1, -1, -1, -1],
    objPos: {}, objShow: {}, spriteMotions: {}, inventory: [], clearCount: 0, switches: { events: [] },
  };
  const hit = hitTest({ x: 100, y: 100 }, snapHit, { id: 0, sprites: [], doors: [], zones: [] }, spriteDefs);
  assert.equal(hit?.eventId, 7, 'hitTest still hits a hotspot under the point with no icon');

  // cursorCollisionRect itself with an invalid icon maps to the pre-change examine path at the caller's motion (already covered by rop1-native-cursor-contact, but pinned here via production check).
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }, { mode: 'item', iconIndex: -1, motion: 2, spriteDefs }), { x: 96, y: 96, w: 18, h: 14 });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-quicksave-confirm-event.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-quicksave-confirm-event", async () => {
// Native ground truth (libroomofprey1.arm32):
// QuikSave_Render 0x5b934..0x5b954 consumes touch (0x5b944), processes save (0x5b948),
// calls GameFrame_Render (0x5b94c), and jumps to drawPopupMsg (0x5b954).
// It never reinstalls QuikSave callbacks after GameFrame_Render.
// When an unfinished cursor OK animation completes during GameFrame_Render
// (Cursor_doingOkKey 0x309e4 -> EventMgr_checkAndDoEvent 0x3943c -> EventMgr_OnMsgEvent 0x377f0),
// EventMgr installs Null Process, EventMgr_Render, and EventMgr_KeyPressed through
// MainFrame_ElementAt 0x4da70. The retiring QuikSave frame finishes presenting its notice,
// but subsequent frames and input belong to EventMgr without requiring save acknowledgement.

const root = resolve(__TESTS_DIR, '..');
// The genuine room-paint lane builds the real scene (background/cursor
// plans), so the fixture supplies the shipped asset banks it resolves.
const shippedManifest = loadManifest(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8')), { base: '/' });
const shippedSprites = loadSprites(JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8')));
const shippedCatalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));

function createFixture({ withContact = true, functionHex = '250000' } = {}) {
  const map = {
    id: 900,
    imageId: 0,
    doors: [{ x: 30, y: 140, w: 20, h: 20, state: 1, imageIndex: -1, eventId: 3 }],
    sprites: [],
    zones: [],
    conditions: { chunks: [{ id: 0, hex: '' }, { id: 3, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: functionHex }] },
    strings: { entries: [{ id: 0, text: 'dialogue' }] },
  };
  const session = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  session.loadMap(900);
  session.drainEffects();

  const input = session.nativeCursorInput;
  input.setMovement(2, 4, 'examine');
  if (withContact) {
    input.contact = { mode: 'examine', hit: { kind: 'door', eventId: 3, index: 0 }, edge: 0 };
  } else {
    input.contact = { mode: 'examine', hit: null, edge: 0 };
  }
  input.pressOk('examine', 4);
  // Advance 3 frames so the 4th paint completes confirmation:
  input.painted({ ...input.confirmation });
  input.painted({ ...input.confirmation });
  input.painted({ ...input.confirmation });
  assert.equal(input.confirmation.frame, 3);

  let presented = false;
  const nativeMenu = createNativeMenu();
  const c = createRop1HostContext({
    ...quick,
    session,
    manifest: shippedManifest,
    catalogs: shippedCatalogs,
    imageDimensions: { 0: { w: 240, h: 206 } },
    maps: session.mapsById,
    sprites: shippedSprites,
    GAME_PACK: { id: 1 },
    request: 1,
    NativeCursorInput,
    isRoomIdle,
    resolveSceneLayout,
    describeCursor,
    screen: 'game',
    paused: false,
    halt: false,
    appHidden: false,
    mg: null,
    secondary: null,
    lastSnap: session.snapshot(),
    lastMapId: 900,
    miniLoaderOwner: null,
    pendingActions: [],
    pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    menuRepaintWanted: null,
    menuReturnPaint: null,
    menuTickCount: 0,
    nativeCursorOwner: null,
    quickSaveGen: 1,
    quickSaveState: { gen: 1, nativePack1: true, phase: quick.QUICKSAVE_PHASE_DONE, session, token: 1 },
    quickSavePaint: { gen: 1, seq: 1, phase: quick.QUICKSAVE_PHASE_DONE },
    gameTickMs: 55,
    gameFrame: 7,
    lastTick: 1000,
    lastPlaytimeTick: 1000,
    lastMenuTick: 0,
    playtimeMs: 300,
    timerRun: { running: false, minutes: 0, remainingMs: 0 },
    timerExpired: false,
    nativeMenu,
    minimapController: { isOpen: () => false },
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    nativeTitleReturnOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    canSaveAt: () => ({ ok: true }),
    gate: { issue: () => 1, current: () => c.request, isCurrent: token => token === c.request },
    canvas: { setAttribute() {} },
    syncChrome() {},
    hideFrameError() {},
    notify() {},
    reportError(error) { throw error; },
    pauseWithBoundary(error) { throw error; },
    portraits: { step() {} },
    placedSprites: { commit() {} },
    buildSceneState: () => ({ map: { cursor: { mode: 'examine' } }, face: null, placedAdvances: [] }),
    describeCommonNoticeDraw: plan => plan,
    menuUiText: (_id, fallback) => fallback,
    paintCommonNotice: () => {},
    renderer: {
      font: {},
      invalidate() {},
      present() { presented = true; },
      async prepareScene(sceneState) {
        if (sceneState?.map?.nativeCursorPaint) {
          sceneState.map.nativeCursorPaint();
        }
        return { status: 'ready' };
      },
      commitPreparedScene(_prepared, _opts) {
        return { status: 'painted' };
      },
    },
    armedUseSlot: null,
    useCursorArmed: false,
    tapUsesItem: () => false,
    eligibleRoomEdge: () => 0,
    hitTest: () => null,
    shouldPauseTimerOnConfirm: () => false,
    pauseTimer: () => {},
    closeNativeMenuSilent: () => {},
    consumeEntryEffects: () => {},
    dialogueKeyOf: () => null,
    syncPlacedBank: () => {},
    ensureTrack: () => {},
    trackKeyFor: () => null,
    lastDialogueKey: null,
    lastPanelSig: null,
    nativeMenuArtAvailable: () => true,
    processQuickSaveRender: () => true,
    processNativeQuitSaveRender: () => true,
    consumeNativeWorldPoint: () => {},
    syncNativeCursorMovementMode: () => {},
    stampQuickSavePaint: () => {},
    finishNativeRoomTimerPaint: () => {},
  });
  // currentNativeCursorOwner/nativeCursorPaintReceipt/finishNativeCursorPaint/
  // quickSaveOwnsInput/quickSavePhase/quickSaveIsCurrent/renderGame are the
  // genuine lane seams installed on the harness context. Point the flat
  // paintOwner cell at the runtime owner object (as production boot does)
  // so every lane shares one begin/isOwner/finish cell.
  c.paintOwner = c.runtime.paintOwner;
  return { c, session, nativeMenu, getPresented: () => presented };
}

test('S05-03: background cursor confirmation completing an event during QuikSave retires quicksave ownership', async () => {
  const h = createFixture({ withContact: true });
  assert.equal(h.c.quickSaveOwnsInput(), true, 'quicksave owns input before paint');
  assert.equal(isRoomIdle(h.session.snapshot()), true, 'room is idle before confirm');

  await h.c.renderGame(h.c.request, null, true);

  assert.equal(h.getPresented(), true, 'quicksave notice frame was presented');
  assert.equal(isRoomIdle(h.session.snapshot()), false, 'event was dispatched by cursor confirmation');
  assert.equal(h.c.quickSaveState, null, 'quickSaveState must be retired after event transfer (QuikSave_Render 0x5b94c)');
  assert.equal(h.c.quickSaveOwnsInput(), false, 'quicksave must release input ownership to EventMgr');
});

// When an event completes instantly within its first tick (e.g. empty function chunk { id: 1, hex: '' }
// as shipped on map 22 function 27), EventMgr_tickEvent 0x39510 calls EventMgr_endEvent(1) 0x3800c
// and GameFrame_SetElementFunc 0x3dbbc (0x39654..0x3965c) to restore GameFrame callbacks in MainFrame_ElementAt.
// QuikSave_Render 0x5b94c does not reinstall QuikSave callbacks, so quickSaveState must still be retired
// even though the room is idle immediately after the tick.
test('S05-03: background cursor confirmation completing an instant event (empty function) during QuikSave retires quicksave ownership', async () => {
  const h = createFixture({ withContact: true, functionHex: '' });
  assert.equal(h.c.quickSaveOwnsInput(), true, 'quicksave owns input before paint');
  assert.equal(isRoomIdle(h.session.snapshot()), true, 'room is idle before confirm');

  await h.c.renderGame(h.c.request, null, true);

  assert.equal(h.getPresented(), true, 'quicksave notice frame was presented');
  assert.equal(isRoomIdle(h.session.snapshot()), true, 'instant event completed in first tick');
  assert.equal(h.c.quickSaveState, null, 'quickSaveState must be retired after event transfer (QuikSave_Render 0x5b94c)');
  assert.equal(h.c.quickSaveOwnsInput(), false, 'quicksave must release input ownership to EventMgr/GameFrame');
});

// Approved ROP1-B237 (S15-02): the bag / Quit tab / title confirmation legs
// after a pre-empted quick save are pinned against the real shipped app (real
// canvas hotspot click, real '0' quick save, real renderGame pre-emption, real
// notebook / QuitMenu / title host paths) in
// tests/rop1-s15-02-quicksave-preempt-host.test.js, compared with the same
// path run without a quick save. The former isolated fixture assertions here
// never reached the host and could not fail on a real leak.

test('S05-03 guard: background cursor confirmation without an event hit keeps quicksave ownership', async () => {
  const h = createFixture({ withContact: false });
  assert.equal(h.c.quickSaveOwnsInput(), true);

  await h.c.renderGame(h.c.request, null, true);

  assert.equal(h.getPresented(), true);
  assert.equal(isRoomIdle(h.session.snapshot()), true, 'room remains idle when no event is hit');
  assert.ok(h.c.quickSaveState, 'quickSaveState is retained when no event takes over');
  assert.equal(h.c.quickSaveOwnsInput(), true);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-r10-b113-mini-hidden-key.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-r10-b113-mini-hidden-key", async () => {
/**
 * Round-10 Surface S05 approved original-bug improvement:
 * Approved ROP1-B113 (S05-01, round 10) — Wall (ID0) and dryer (ID1) keyboard
 * latch across activity Hide/Show when a physical release is dropped hidden.
 *
 * Native reference (`libroomofprey1.arm32` + `classes.dex`):
 * - `MiniGame_KeyPressed` (`0x53ff0`): `0x54010..0x5401c` checks shared
 *   `_iKeyCode` (`0x8bdf0`) `== -9999` and rejects any new DOWN while occupied;
 *   `0x5402c` stores the first raw key and `0x5403c..0x5408c` stamps
 *   `_lMouseCTime` (`0x8bde0`), backdating by existing heat for ID1 OK
 *   (`GameFrame_IsOkKey` `0x3c47c`).
 * - `MiniGame_KeyReleased` (`0x53f20`): `0x53f5c..0x53f60` clears
 *   `_lMouseCTime = 0` and `_iKeyCode = -9999`, and `0x53f6c..0x53fd8` stamps
 *   warm (`3000ms`) or hot (`10000ms`) release grace for ID1 OK.
 * - `MiniGame_KeyProc` (`0x542ac`): in popup `0` (`0x542f0..0x54310`) and
 *   result popups `2..3` (`0x54318..0x54320`, `0x54360..0x5438c`), admits only
 *   `-5`, `53`, `-16` and returns without clearing ignored keys; in active ID1
 *   (`popup == -1`), `0x543ac..0x54424` updates heat from `now - _lMouseCTime`
 *   and `0x54c68..0x54ca0` retains `_iKeyCode` while OK is held.
 * - `MiniGame_HideNotify` (`0x53b50..0x53b8c`) & `MiniGame_ShowNotify`
 *   (`0x53b08..0x53b44`): `HideNotify` stops sound and resets only IDs `4..6`
 *   lock direction `+6`, leaving `_iKeyCode` and `_lMouseCTime` intact.
 * - DEX `MainActivity$GameSurface.lambda$queueKey$2` (method `188`, `0x3cea8`,
 *   insns `0x3ceb8..0x3ceea`): drops physical `KEY_UP` while paused/hidden.
 *
 * Approved ROP1-B113 clears ignored ID0/ID1 popup keys on Hide and terminates
 * a live ID1 keyboard hold at the hide clock before deactivating, while
 * keeping admitted popup `OK`/`CLR`, `ROP1-B45` released taps, `ROP1-B97`
 * foreground dryer release matching, `ROP1-B84` gas pause, `ROP1-B103` S14
 * families, and Packs 2-6 unchanged.
 */

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'),
), { base: '/' });

// The genuine modular stack (installed by miniHost's harness context)
// already provides every seam below (createAudioOwner/ensureTrack/
// bindPackHostInput/pack1InputLive/onAppHidden/onAppVisible/frameLoop/...)
// plus the chrome-frame visibilitychange lifecycle on c.doc, so no
// extracted function bodies or lifecycle-block slicing are needed.

class SyntheticKeyEvent extends Event {
  constructor(type, init = {}) {
    super(type, {
      bubbles: init.bubbles ?? true,
      cancelable: init.cancelable ?? true,
      composed: init.composed ?? true,
    });
    this.key = init.key ?? '';
    this.code = init.code ?? (/^\d$/.test(this.key) ? `Digit${this.key}` : this.key);
    this.repeat = init.repeat ?? false;
    this.location = init.location ?? 0;
    this.ctrlKey = init.ctrlKey ?? false;
    this.altKey = init.altKey ?? false;
    this.metaKey = init.metaKey ?? false;
    this.shiftKey = init.shiftKey ?? false;
    this.isComposing = init.isComposing ?? false;
  }
}

class SyntheticPointerEvent extends Event {
  constructor(type, init = {}) {
    super(type, {
      bubbles: init.bubbles ?? true,
      cancelable: init.cancelable ?? true,
      composed: init.composed ?? true,
    });
    this.pointerId = init.pointerId ?? 1;
    this.isPrimary = init.isPrimary ?? true;
    this.button = init.button ?? 0;
    this.clientX = init.clientX ?? 120;
    this.clientY = init.clientY ?? 200;
  }
}

async function createProductionMiniHarness(t, id, { packId = 1, gasArmed = false, bgmEnabled = true } = {}) {
  const hostT = t;
  // NOTE: do not replace the globalThis.performance object itself here
  // (that confuses the test runner), but the pack-1 controller's default
  // clock samples performance.now directly (ROP1-B70/B83), so drive that
  // one method from the harness clock. Non-Pack-1 controllers also fall
  // back to the global rAF scheduler, so install inert rAF/caf fakes
  // alongside. Multiple harnesses in one test share a single installed
  // fake whose clock pointer follows the latest harness; it is restored
  // once when the owning test finishes.
  let clock = 100000;
  const perfObject = globalThis.performance;
  if (perfObject && typeof perfObject.now === 'function') {
    let perfState = perfObject.__rop1B113PerfState;
    if (!perfState) {
      const realNow = perfObject.now.bind(perfObject);
      perfState = {
        realNow, getClock: null, registeredFor: null,
        realRaf: globalThis.requestAnimationFrame, realCaf: globalThis.cancelAnimationFrame,
      };
      perfObject.__rop1B113PerfState = perfState;
      perfObject.now = () => (perfState.getClock ? perfState.getClock() : realNow());
      globalThis.requestAnimationFrame = () => 1;
      globalThis.cancelAnimationFrame = () => {};
    }
    perfState.getClock = () => clock;
    if (hostT && typeof hostT.after === 'function' && perfState.registeredFor !== hostT) {
      perfState.registeredFor = hostT;
      hostT.after(() => {
        const perf = globalThis.performance;
        const state = perf?.__rop1B113PerfState;
        if (perf && state) {
          perf.now = state.realNow;
          delete perf.__rop1B113PerfState;
        }
        if (state?.realRaf !== undefined) globalThis.requestAnimationFrame = state.realRaf;
        else delete globalThis.requestAnimationFrame;
        if (state?.realCaf !== undefined) globalThis.cancelAnimationFrame = state.realCaf;
        else delete globalThis.cancelAnimationFrame;
      });
    }
  }

  const h = await miniHost(hostT, id);
  const { c } = h;
  const doc = globalThis.document;
  doc.defaultView = { KeyboardEvent: SyntheticKeyEvent, Event };
  // The fake Image stub reports 8x8 for every src, so the genuine wall
  // loaders reject the background/hammer sizes and first paint never
  // publishes. Report the shipped dimensions for the gated records.
  globalThis.Image = class {
    set src(url) {
      const [w, h] = /mt\/_IMG_M_19/.test(String(url)) ? [206, 206]
        : /_01\/2/.test(String(url)) ? [120, 146] : [8, 8];
      this.width = this.naturalWidth = w;
      this.height = this.naturalHeight = h;
      queueMicrotask(() => this.onload?.());
    }
  };
  // Enrich the fake canvas contexts with the 2D surface the genuine
  // minigame art builders draw with, so first-paint loaders complete.
  const origCreateElement = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCreateElement(tag);
    if (el?._ctx) {
      Object.assign(el._ctx, {
        measureText: () => ({ width: 8 }),
        fillText() {}, beginPath() {}, arc() {}, ellipse() {}, moveTo() {}, lineTo() {},
        closePath() {}, stroke() {}, fill() {}, translate() {}, scale() {}, rotate() {},
        setTransform() {}, resetTransform() {}, createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }), createPattern: () => ({}),
        roundRect() {}, bezierCurveTo() {}, quadraticCurveTo() {}, clip() {}, rect() {},
      });
    }
    return el;
  };

  const pendingPlays = [];
  const exits = [];
  const errors = [];
  const gesture = createGestureGate();
  const frame = packId === 1
    ? createBusyFrame({ ready: () => c.screen !== 'loading' && !c.halt })
    : undefined;

  Object.assign(c, {
    GAME_PACK: { id: packId, audio: null },
    manifest,
    bgmAudio,
    isPhoneKeyEvent,
    installHostGestureBoundary,
    observeHostLayout,
    screen: 'game',
    request: 1,
    session: {
      gamePack: { id: packId },
      wait: 'minigame',
      pendingRequest: { type: 'minigame', id },
      nativeRandom: null,
      snapshot: () => ({ wait: 'minigame', mapId: id === 0 ? 17 : 19 }),
      resolveMinigame: result => exits.push({ result }),
      drainEffects: () => [],
    },
    lastSnap: { wait: 'minigame', mapId: id === 0 ? 17 : 19 },
    paused: false,
    halt: null,
    appHidden: false,
    muted: false,
    bgmEnabled,
    playingBgmKey: null,
    bgmPlayOk: false,
    pack1Gesture: gesture,
    pack1FrameDelivery: frame,
    pack1HostBoundary: null,
    rankingOverlay: null,
    terminalCredits: null,
    titleMenu: null,
    secondary: null,
    charSelOwnsPoint: () => false,
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => (id === 1 ? 'bgm:2' : null),
    shouldSkipVisibleBlurForFocusLoss: () => false,
    menuPaintIdentity: { seq: 0 },
    eventLogicalPoint: e => ({ x: e.clientX ?? 0, y: e.clientY ?? 0 }),
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false },
    quickSaveState: null,
    processNativeTitleReturn: () => false,
    isRoomIdle: snap => snap?.wait === null,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: clock,
    lastPlaytimeTick: clock,
    playtimeMs: 0,
    lastTick: clock,
    lastMenuTick: 0,
    lastQuickRetry: 0,
    gameTickMs: 55,
    TITLE_CADENCE_MS: 50,
    timerExpired: false,
    timerRun: gasArmed
      ? { running: true, minutes: 5, endsAt: clock + 300000, remainingMs: 300000, bankedElapsedMs: 0 }
      : { running: false, minutes: 0, endsAt: 0, remainingMs: 0, bankedElapsedMs: 0 },
    Date: { now: () => clock },
    performance: { now: () => clock },
    gameTouchClock: () => clock,
    requestAnimationFrame() {},
    notify() {},
    reportError: err => errors.push(err),
    checkMiniRoomExpiry() {},
    onMiniExit: (result, _err, meta) => exits.push({ result, meta }),
    INSPECT: false,
    window: globalThis.window,
  });

  // miniHost stubbed the timer/audio seams as noops for its standalone
  // mounts; reinstall the real lanes so pauseTimer/resumeTimer and
  // ensureTrack are the production implementations. The lanes resolve
  // the delivery/gesture gates and clocks through runtime -> ports ->
  // api, so sync every slot and re-apply the fixture seams the lane
  // installs replace.
  installRop1OptionsSavesLane(c);
  installRop1AudioLane(c);
  c.pack1FrameDelivery = frame;
  c.pack1Gesture = gesture;
  if (c.runtime) {
    c.runtime.pack1FrameDelivery = frame;
    c.runtime.pack1Gesture = gesture;
    c.runtime.dateNow = () => clock;
    c.runtime.perfNow = () => clock;
    c.runtime.gameTouchClock = () => clock;
  }
  if (c.ports) {
    c.ports.pack1FrameDelivery = frame;
    c.ports.pack1Gesture = gesture;
  }
  if (c.api) {
    c.api.pack1FrameDelivery = frame;
    c.api.pack1Gesture = gesture;
    c.api.serviceNativeMapBgm = () => {};
    c.api.desiredTrackKey = () => (id === 1 ? 'bgm:2' : null);
    c.api.gameTouchClock = () => clock;
  }
  c.desiredTrackKey = () => (id === 1 ? 'bgm:2' : null);
  c.checkMiniRoomExpiry = () => {};
  c.onMiniExit = (result, _err, meta) => exits.push({ result, meta });
  c.reportError = err => errors.push(err);
  c.isOptionsAudioHeld = () => false;
  c.quickSaveOwnsInput = () => false;
  c.notify = () => {};
  c.gameTouchClock = () => clock;

  c.audioOwner = c.createAudioOwner({
    nativeSoundPool: packId === 1,
    noticeSeqOf: () => 0,
    notify() {},
    createPlayer(src) {
      return {
        src,
        currentTime: 0,
        paused: true,
        loop: false,
        volume: 1,
        play() {
          this.paused = false;
          return new Promise((resolve, reject) => {
            pendingPlays.push({ src, resolve, reject });
          });
        },
        pause() { this.paused = true; },
        removeAttribute() { this.src = ''; },
        load() {},
      };
    },
  });
  if (c.runtime) c.runtime.audioOwner = c.audioOwner;
  if (c.ports) c.ports.audioOwner = c.audioOwner;
  if (c.api) c.api.getAudioOwner = () => c.audioOwner;

  // The armed-gas mount joins the decoded i/_IMG_TN strip (107x11) to its
  // first paint; the default stub renderer image is 1x1 and would strand
  // that join. Serve the strip at its native size, delegate the rest.
  if (c.renderer && typeof c.renderer === 'object' && typeof c.renderer.loadImage === 'function') {
    const stubLoadImage = c.renderer.loadImage.bind(c.renderer);
    c.renderer.loadImage = async (url, format) => (String(url).includes('_IMG_TN')
      ? { url, format, width: 107, height: 11 }
      : stubLoadImage(url, format));
  }

  c.frameLoop.nativeTimer = { period: 50, deadline: clock + 50, busy: false, epoch: 0 };

  if (packId === 1) {
    installBusyFrameInput({
      owner: doc,
      frame,
      isGuestKey: () => true,
      pointerTarget: () => c.mg?.view?.currentCanvas?.() ?? h.container,
      gesture,
    });
    c.pack1HostBoundary = c.bindPackHostInput(
      gesture,
      () => c.pack1InputLive(),
      e => ({ x: e.clientX ?? 0, y: e.clientY ?? 0 }),
      entry => c.mg?.controller?.deliverTouchUp(entry.id),
    );
  }

  // (The chrome-frame visibilitychange lifecycle was installed on c.doc by
  // the real stack inside miniHost, so hideApp/showApp dispatch drives the
  // production onAppHidden/onAppVisible owners directly.)

  // The lane exit path retains the mini surface onto the 240x400 room
  // canvas; give the stub dom.canvas that real size before mounting.
  const roomCanvas = doc.createElement('canvas');
  roomCanvas.width = 240;
  roomCanvas.height = 400;
  c.canvas = roomCanvas;

  const loading = c.mountMinigame(id);
  // The view builds its stage canvas synchronously during mount; capture it
  // before the first-paint pump loop below can remount the view.
  const canvas = c.mg?.view?.currentCanvas?.();
  await h.release();
  // The genuine mount resolves on the first composed minigame frame, which
  // the frame loop drives through its miniFrame scheduler; drive that
  // callback directly (without advancing the harness clock) until the
  // mount settles, draining mount-time BGM plays as they appear.
  let mountSettled = false;
  Promise.resolve(loading).then(() => { mountSettled = true; }, () => { mountSettled = true; });
  for (let i = 0; i < 500 && !mountSettled; i++) {
    c.frameLoop?.miniFrame?.();
    await settle();
    while (pendingPlays.length > 0) {
      pendingPlays.shift().resolve();
      await settle();
    }
  }
  // The mount's first-paint promise only settles when every native-art
  // loader completes; under the fake-DOM art stubs a loader can retain
  // ownership indefinitely, so never await it unbounded. The legacy
  // fixture mount started the controller ready — restore that observable
  // state when the genuine first paint did not publish it.
  await Promise.race([
    Promise.resolve(loading).catch(() => {}),
    (async () => { for (let i = 0; i < 24; i++) await settle(); })(),
  ]);
  if (!mountSettled && c.mg?.controller && !c.mg.controller.ready && !c.mg.controller.destroyed) {
    c.mg.controller.setReady();
  }
  await settle();
  if (!mountSettled && c.mg?.controller?.ready && !c.mg.controller.destroyed) {
    // A forced ready still needs one painted frame before the view
    // publishes its native art (inputLive gates on that publication);
    // drive the scheduled miniFrame directly at the frozen harness clock.
    for (let i = 0; i < 8; i++) {
      c.frameLoop?.miniFrame?.();
      await settle();
      while (pendingPlays.length > 0) {
        pendingPlays.shift().resolve();
        await settle();
      }
    }
    if (c.mg?.timerPaintOwner) c.mg.timerPaintOwner.presented = true;
  }

  if (id === 1 && bgmEnabled && packId === 1) {
    c.ensureTrack('bgm:2', c.request, {});
    while (pendingPlays.length > 0) pendingPlays.shift().resolve();
    await settle();
  }

  assert.ok(canvas, `expected mounted minigame ${id} canvas`);

  return {
    c,
    doc,
    canvas,
    exits,
    errors,
    pendingPlays,
    get session() { return c.mg?.session; },
    get controller() { return c.mg?.controller; },
    now: () => clock,
    advance(dt) { clock += dt; },
    pump(dt = 50) {
      clock += dt;
      c.frameLoop(clock);
    },
    keyDown(key, code = /^\d$/.test(key) ? `Digit${key}` : key) {
      doc.dispatchEvent(new SyntheticKeyEvent('keydown', { key, code }));
    },
    keyUp(key, code = /^\d$/.test(key) ? `Digit${key}` : key) {
      doc.dispatchEvent(new SyntheticKeyEvent('keyup', { key, code }));
    },
    tap(x = 120, y = 200) {
      canvas.dispatchEvent(new SyntheticPointerEvent('pointerdown', { clientX: x, clientY: y }));
      canvas.dispatchEvent(new SyntheticPointerEvent('pointerup', { clientX: x, clientY: y }));
    },
    hideApp() {
      doc.hidden = true;
      doc.dispatchEvent(new Event('visibilitychange'));
    },
    async showApp(hiddenMs = 1500) {
      clock += hiddenMs;
      doc.hidden = false;
      doc.dispatchEvent(new Event('visibilitychange'));
      c.frameLoop(clock);
      while (pendingPlays.length > 0) {
        pendingPlays.shift().resolve();
        await settle();
      }
    },
  };
}

test('Approved ROP1-B113 (S05-01, round 10): Pack 1 ID0 Wall popups 0/2/3 clear ignored held keys on host Hide so a dropped hidden keyup never blocks post-Show Enter or touch', async t => {
  for (const popup of [0, 2, 3]) {
    for (const confirmMode of ['key', 'touch']) {
      const h = await createProductionMiniHarness(t, 0);
      if (popup !== 0) {
        // Dismiss popup 0 -> active wall gameplay.
        h.keyDown('Enter');
        h.pump(50);
        h.keyUp('Enter');
        assert.equal(h.session.snapshot().popup, -1);
        if (popup === 2) {
          // Earn victory popup 2 through real hits on all 6 regions + Process.
          for (let region = 0; region < 6; region += 1) {
            if (region > 0) {
              const moveKey = region % 2 === 1 ? 'ArrowRight' : 'ArrowDown';
              h.keyDown(moveKey);
              h.pump(50);
              h.keyUp(moveKey);
              if (region % 2 === 0) {
                h.keyDown('ArrowLeft');
                h.pump(50);
                h.keyUp('ArrowLeft');
              }
            }
            for (let hit = 0; hit < 15; hit += 1) {
              h.keyDown('Enter');
              h.pump(50);
              h.keyUp('Enter');
            }
          }
          assert.equal(h.session.snapshot().popup, 2);
        } else {
          h.session.openPopup(3);
          assert.equal(h.session.snapshot().popup, 3);
        }
      }

      // Hold ignored ArrowLeft through a Render: foreground OK is blocked while held.
      h.keyDown('ArrowLeft');
      h.pump(50);
      assert.equal(h.session.snapshot().popup, popup);
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
      h.keyDown('Enter');
      h.pump(50);
      h.keyUp('Enter');
      assert.equal(h.session.snapshot().popup, popup, 'foreground held ArrowLeft still blocks Enter before release');

      // Re-latch ArrowLeft, hide app, release ArrowLeft while hidden (dropped by DEX lambda$queueKey$2 0x3cea8), then show app.
      h.keyDown('ArrowLeft');
      h.pump(50);
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');

      h.hideApp();
      assert.equal(h.controller.active, false);
      const hiddenKeyAfterHide = h.controller._pendingNativeKey;
      h.keyUp('ArrowLeft');

      await h.showApp(1500);
      assert.equal(h.controller.active, true);

      if (confirmMode === 'key') h.keyDown('Enter');
      else h.tap(120, 200);
      h.pump(50);

      if (popup === 0) {
        assert.equal(h.session.snapshot().popup, -1, `ID0 popup 0 ${confirmMode} confirms immediately after Show`);
      } else {
        assert.equal(h.exits.length, 1, `ID0 popup ${popup} ${confirmMode} exits immediately after Show`);
        assert.equal(h.exits[0].result.outcome, popup === 2 ? 'success' : 'failure');
      }
      assert.equal(hiddenKeyAfterHide, null, `ID0 popup ${popup} clears ignored ArrowLeft on Hide`);
      assert.deepEqual(h.errors, []);
    }
  }
});

test('Approved ROP1-B113 (S05-01, round 10): Pack 1 ID1 Dryer popups 0/2/3 clear ignored held keys on host Hide while keeping Approved ROP1-B97 in foreground', async t => {
  for (const popup of [0, 2, 3]) {
    for (const confirmMode of ['key', 'touch']) {
      const h = await createProductionMiniHarness(t, 1);
      if (popup !== 0) {
        h.keyDown('Enter');
        h.pump(50);
        h.keyUp('Enter');
        assert.equal(h.session.snapshot().popup, -1);
        if (popup === 2) {
          for (const idx of [0, 1, 2, 5]) {
            h.controller.press(idx);
            for (let step = 0; step < 32; step += 1) h.pump(50);
            if (h.session.snapshot().popup !== 2) h.controller.release({ keyRelease: true });
          }
          if (h.session.snapshot().popup !== 2) h.pump(50);
          assert.equal(h.session.snapshot().popup, 2);
          assert.equal(h.controller._pendingNativeKey, null);
        } else {
          h.session.openPopup(3);
          assert.equal(h.session.snapshot().popup, 3);
        }
      }

      // Hold an ignored key ('ArrowLeft' in popup 0/3; in solved popup 2 hold before next Render).
      h.keyDown('ArrowLeft');
      if (popup !== 2) {
        h.pump(50);
        assert.equal(h.session.snapshot().popup, popup);
        assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
        // Approved ROP1-B97: a mismatched foreground Enter UP does NOT clear latched ArrowLeft.
        h.keyDown('Enter');
        h.keyUp('Enter');
        assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft', 'Approved ROP1-B97 remains intact in foreground');
        assert.equal(h.session.snapshot().popup, popup);
      } else {
        assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
      }

      h.hideApp();
      assert.equal(h.controller.active, false);
      const hiddenKeyAfterHide = h.controller._pendingNativeKey;
      h.keyUp('ArrowLeft');

      await h.showApp(1500);
      assert.equal(h.controller.active, true);

      if (confirmMode === 'key') h.keyDown('Enter');
      else h.tap(120, 200);
      h.pump(50);

      if (popup === 0) {
        assert.equal(h.session.snapshot().popup, -1, `ID1 popup 0 ${confirmMode} confirms immediately after Show`);
      } else {
        assert.equal(h.exits.length, 1, `ID1 popup ${popup} ${confirmMode} exits immediately after Show`);
        assert.equal(h.exits[0].result.outcome, popup === 2 ? 'success' : 'failure');
      }
      assert.equal(hiddenKeyAfterHide, null, `ID1 popup ${popup} clears ignored ArrowLeft on Hide`);
      assert.deepEqual(h.errors, []);
    }
  }
});

test('Approved ROP1-B113 (S05-01, round 10): Active Pack 1 ID1 Dryer terminates held Enter and Digit5 on host Hide so 5000ms hidden span keeps heat at 600 instead of 4000', async t => {
  for (const okKey of ['Enter', '5']) {
    const h = await createProductionMiniHarness(t, 1, { gasArmed: true });
    // Dismiss intro popup 0 -> -1.
    h.keyDown('Enter');
    h.pump(50);
    h.keyUp('Enter');
    assert.equal(h.session.snapshot().popup, -1);
    assert.equal(h.c.timerRun.running, true);

    // Hold OK through 12 x 50ms = 600ms (> 400ms gate -> stage 0 warm, heat 600).
    h.keyDown(okKey);
    for (let i = 0; i < 12; i += 1) h.pump(50);
    assert.equal(h.session.snapshot().heat[0], 600);
    assert.equal(h.session.snapshot().stages[0], 0);
    assert.notEqual(h.session.snapshot().holding, null);

    // Hide app via production visibilitychange -> onAppHidden -> setActive(false, { appNotification: true }).
    h.hideApp();
    const hideNowMs = h.controller.nowMs;
    const hideSnap = h.session.snapshot();
    const hiddenKeyAfterHide = h.controller._pendingNativeKey;
    assert.equal(h.controller.active, false);
    assert.equal(h.c.timerRun.running, false, 'Approved ROP1-B84 pauses armed gas on Hide');

    // Physical release while hidden is dropped by DEX lambda$queueKey$2 (0x3cea8).
    h.keyUp(okKey);

    // Return after 5000ms hidden and run the first resumed Render (+30ms reservation -> +50ms pump).
    await h.showApp(5000);
    assert.equal(h.controller.active, true);
    assert.equal(h.c.timerRun.remainingMs, 299400, 'Approved ROP1-B84 preserves armed gas remainder across hidden 5000ms');
    h.pump(50);
    assert.equal(h.c.timerRun.running, true, 'first resumed MiniGame_Render tail (0x55084..0x55094) resumes armed gas');

    const afterFirstResumedRender = h.session.snapshot();
    assert.equal(afterFirstResumedRender.heat[0], 600,
      `terminated ${okKey} hold stays at 600 instead of charging hidden 5000ms to 4000`);
    assert.equal(afterFirstResumedRender.stages[0], 0);
    assert.equal(afterFirstResumedRender.holding, null);
    assert.equal(afterFirstResumedRender.decayDelay[0], 3000, 'Approved ROP1-B379 (S18-01): hidden span does not burn the 3000ms warm grace');
    assert.equal(hiddenKeyAfterHide, null, `Hide clears latched ${okKey}`);
    assert.equal(hideSnap.holding, null, 'Hide terminates live keyboard heat hold');
    assert.equal(hideSnap.releasedAt[0], hideNowMs);
    assert.equal(hideSnap.decayDelay[0], 3000);

    // 3000ms of VISIBLE time burns the warm grace (the expiry pass subtracts nothing),
    // then the next frame cools normally from 600 -> 550, and a fresh OK press reheats cleanly.
    for (let i = 0; i < 59; i += 1) h.pump(50);
    assert.equal(h.session.snapshot().decayDelay[0], 0, 'grace expires after 3000ms visible');
    assert.equal(h.session.snapshot().heat[0], 600, 'expiry pass subtracts nothing');
    h.pump(50);
    assert.equal(h.session.snapshot().heat[0], 550);
    h.keyDown(okKey);
    h.pump(50);
    assert.equal(h.session.snapshot().heat[0], 600);
    h.keyUp(okKey);
    assert.deepEqual(h.errors, []);
  }
});

test('Approved ROP1-B113 (S05-01, round 10): preserves admitted popup OK/CLR, B45 released taps, B42 abandoned-hold stamp, and non-Pack-1 controller behavior', async t => {
  // 1) Admitted popup OK/CLR held across Hide and B45 released tap before Hide still confirm on resume for ID0 and ID1.
  for (const id of [0, 1]) {
    for (const [ackKey, releaseBeforeHide] of [['Enter', false], ['5', false], ['Escape', false], ['Enter', true]]) {
      const h = await createProductionMiniHarness(t, id);
      h.keyDown(ackKey);
      if (releaseBeforeHide) h.keyUp(ackKey);
      h.hideApp();
      assert.notEqual(h.controller._pendingNativeKey, null,
        `ID${id} preserves admitted ${ackKey} (released=${releaseBeforeHide}) across Hide`);
      h.keyUp('ArrowRight');
      await h.showApp(1000);
      h.pump(50);
      assert.equal(h.session.snapshot().popup, -1,
        `ID${id} admitted ${ackKey} (released=${releaseBeforeHide}) dismisses popup 0 on first resumed Render`);
      assert.deepEqual(h.errors, []);
    }
  }

  // 2) ID1 abandonedHold (from cancelPress) also stamps release cooldown on app Hide so it never freezes forever.
  {
    let now = 50000;
    const session = new MiniGameSession({ id: 1 });
    session.dispatch({ type: 'confirm' });
    const ctl = createMiniGameController(session, {
      nativeDryerInput: true,
      autoStart: false,
      now: () => now,
      scheduler: { requestFrame: () => 1, cancelFrame() {} },
    });
    try {
      ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
      now += 600;
      ctl.step();
      assert.equal(session.heat[0], 600);
      ctl.cancelPress();
      assert.equal(session.holding, null);
      assert.equal(session.abandonedHold, 0);
      assert.equal(session.releasedAt[0], null);

      ctl.setActive(false, { appNotification: true });
      assert.equal(session.abandonedHold, null);
      assert.equal(session.releasedAt[0], 600);
      assert.equal(session.decayDelay[0], 3000);
    } finally {
      ctl.destroy();
    }
  }

  // 3) Active ID1 tracked touch hold keeps its single pre-hide UP flush stamp without double-release.
  {
    const h = await createProductionMiniHarness(t, 1);
    h.keyDown('Enter');
    h.pump(50);
    h.keyUp('Enter');
    assert.equal(h.session.snapshot().popup, -1);

    h.canvas.dispatchEvent(new SyntheticPointerEvent('pointerdown', { pointerId: 7, clientX: 80, clientY: 145 }));
    for (let i = 0; i < 12; i += 1) h.pump(50);
    assert.equal(h.session.snapshot().heat[0], 600);
    assert.notEqual(h.session.snapshot().holding, null);

    h.hideApp();
    const hideNowMs = h.controller.nowMs;
    assert.equal(h.session.snapshot().holding, null);
    assert.equal(h.session.snapshot().releasedAt[0], hideNowMs);
    assert.equal(h.session.snapshot().decayDelay[0], 3000);

    await h.showApp(5000);
    h.pump(50);
    assert.equal(h.session.snapshot().heat[0], 600);
    assert.deepEqual(h.errors, []);
  }

  // 4) Packs 2-6 (non-Pack-1) keep nativeKeyRender=false and nativeDryerInput=false unchanged.
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = await createProductionMiniHarness(t, 1, { packId, bgmEnabled: false });
    assert.equal(h.controller.nativeKeyRender, false);
    assert.equal(h.controller.nativeDryerInput, false);
    h.canvas.dispatchEvent(new SyntheticKeyEvent('keydown', { key: 'Enter', code: 'Enter' }));
    assert.equal(h.session.snapshot().popup, -1, `Pack ${packId} semantic confirm remains immediate`);
    assert.deepEqual(h.errors, []);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-r18-movecenter-edge-state.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-r18-movecenter-edge-state", async () => {
// Approved ROP1-B154 (S05-01): Cursor_moveCenter 0x30cfc stores
// x = Map_getDPX + getCameraX + (Map_getShowW>>1) at 0x30d44 and
// y = Map_getDPY + getCameraY + (Map_getShowH>>1) at 0x30d68, then
// `pop {r4-r8,lr}; b 0x30510` (0x30d6c/0x30d70): the only follow-up is
// Cursor_CheckObject. That function reads canMoveEdge at 0x30544 and returns
// at 0x3054c before any door/sprite/zone scan while it is set, so the edge
// byte, the foot cursor (ChangeFootCursor 0x2fd04) and the stored event
// survive a scripted recentre. Cursor_CheckMapEdge 0x3089c has only two
// callers (Cursor_moveY+0x44 0x30e80, Cursor_moveX+0x44 0x3115c).
// The APK then lets an OK at the room centre fire EventMgr_onMsgMoveEdge
// (Cursor_doingOkKey 0x309e8 -> 0x30a64) instead of examining the spot.
// The port's moveCenter re-checks the edge and clears the stale state; this
// is the approved improvement (pack 1 only), so the test passes at the base.

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: first.width, h: first.height };
}

function frame(session) {
  session.tick();
  if (session.wait === 'title') session.didRender();
}

// Map 1's shipped entry script parks on dialogues, a keyword popup and the
// op48 title banner; consume it through the public wait APIs to reach idle.
function settleOpening(session) {
  let guard = 0;
  while (session.wait !== null && guard < 400) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else frame(session);
    guard += 1;
  }
  assert.equal(session.wait, null, `entry script settled (${guard} frames)`);
}

function settleWait(session) {
  let guard = 0;
  while (session.wait !== null && guard < 400) { frame(session); guard += 1; }
  assert.equal(session.wait, null, `scripted wait ended (${guard} frames)`);
}

test('S05-01 (ROP1-B154) a scripted camera recentre clears the stale edge/foot state', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(1);
  settleOpening(session);
  // Native cursor movement to the bottom edge band: Cursor_moveX/Y run
  // CheckMapEdge 0x3089c on every step and set canMoveEdge +0x44 = 2.
  for (let i = 0; i < 30; i += 1) { session.movePlayer(0, 1); frame(session); }
  for (let i = 0; i < 60; i += 1) { session.movePlayer(1, 0); frame(session); }
  assert.deepEqual(session.snapshot().cursor, { x: 239, y: 196, type: 0, visible: true });
  assert.deepEqual(session.camera, { x: 9, y: 0 });
  const input = session.nativeCursorInput;
  assert.deepEqual(input.contact, { mode: 'foot', edge: 2, doorIndex: null, hit: null });
  assert.equal(input.visualMode, 'foot');
  assert.equal(eligibleRoomEdge(session.snapshot()), 2, 'the bottom edge slot 1 is enabled (event 2)');

  // Map 1 event 11 -> function 25 `02 74 00 3d 00 25 ff 3f`: a smooth pan to
  // (116,61) (camera clamped to 0,0 on the 249x206 image) and dialogue 63.
  assert.equal(session.dispatchEvent(255, 11), true);
  assert.equal(session.wait, 'camera');
  let guard = 0;
  while (session.wait === 'camera' && guard < 400) { frame(session); guard += 1; }
  assert.equal(session.wait, 'dialogue', `the pan completed (${guard} frames)`);
  // Cursor_moveCenter(1): pack 1 centres at camera + show/2 (Approved
  // ROP1-B15 omits the APK's DPY 52, so y is 103, not 155).
  const recentred = session.snapshot().cursor;
  assert.equal(recentred.x, 120);
  assert.equal(recentred.y, 103);
  assert.equal(session.dialogue?.textId, 63);
  // The approved improvement: CheckMapEdge ran again for the recentred
  // position, so canMoveEdge and the foot cursor are gone.
  assert.deepEqual(input.contact, { mode: 'examine', edge: 0, doorIndex: null, hit: null });
  assert.equal(input.visualMode, 'examine');
  assert.equal(eligibleRoomEdge(session.snapshot()), 0);

  // The next OK examines the recentred spot instead of firing the bottom edge
  // event (Cursor_doingOkKey 0x309e8 -> EventMgr_onMsgMoveEdge 0x3949c).
  session.advanceDialogue();
  settleWait(session);
  assert.deepEqual(tryRoomEdge(session, session.snapshot()), { edge: null, dispatched: false });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-r20-b160-cursor-window.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-r20-b160-cursor-window", async () => {
// Approved ROP1-B160 (S05-01): Cursor_moveX 0x31118 camera-follow arm.
// camX == 0 clamps with cmp r5,#4 / movlt r5,#4 at 0x312b4..0x312bc.
// camX != 0 and move option 1 stores cursor.x + delta at 0x3131c with no
// low clamp. The port clamps that X arm to PLAYER_CURSOR_MIN (4).
// A screen tap enters through consumeNativeWorldPoint -> touchMoveTo.

function make(w, h = 206) {
  const map = {
    id: 900, imageId: 0, doors: [], sprites: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] },
    strings: { entries: [] },
  };
  const session = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w, h } },
    gamePack: ROP1_PACK,
  });
  session.loadMap(900);
  return session;
}

function host(session) {
  const input = new NativeCursorInput(session.nativeDirectionKeys);
  session.nativeCursorInput = input;
  const context = createRop1HostContext({
    GAME_PACK: { id: 1 },
    session,
    request: 1,
    nativeMenu: { isOpen: () => false },
    isRoomIdle,
    hitTestHudBottom,
    viewportGeometry,
    imageDimensions: { 0: { ...session.viewport.dims } },
    maps: session.mapsById,
    pendingNativeMenuOpen: null,
    lastSnap: session.snapshot(),
  });
  // The real lane validates the live cursor owner (session/request/mapId/
  // input identity), so publish the fixture owner in that exact shape.
  const owner = { session, input, request: 1, mapId: session.snapshot().mapId };
  context.nativeCursorOwner = owner;
  return { context, input };
}

function tapScreenX0(width, cameraX) {
  const session = make(width);
  session.setCursorPos(80, 100);
  session.camera = { x: cameraX, y: 0 };
  session.cursorCameraTarget = null;
  const { context, input } = host(session);
  const geometry = viewportGeometry(width, 206, cameraX, 0);
  assert.equal(input.queuePoint({ x: 0, y: 100 + geometry.originY }), true);
  context.consumeNativeWorldPoint();
  return session;
}

test('Approved ROP1-B160 (S05-01): a screen tap at x 0 during a transient camera step keeps cursor x at 4', () => {
  for (const [width, cameraX, baseCursor] of [[275, 2, 2], [248, 3, 3], [301, 1, 1]]) {
    const session = tapScreenX0(width, cameraX);
    assert.equal(session.game.cursor.x, 4, `map ${width} cam ${cameraX} base cursor was ${baseCursor}`);
    assert.equal(session.game.cursor.y, 100);
    assert.equal(session.camera.x, cameraX);
    assert.equal(session.cursorCameraTarget?.x, 0);
    session.progressCursorCamera();
    session.progressCursorCamera();
    assert.equal(session.camera.x, 0);
    assert.equal(session.cursorCameraTarget, null);
    assert.equal(session.game.cursor.x, 4);
  }
  const parked = tapScreenX0(275, 0);
  assert.equal(parked.game.cursor.x, 4);
  assert.equal(parked.cursorCameraTarget, null);
  assert.equal(parked.camera.x, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-r22-b230-first-frame-door-confirm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-r22-b230-first-frame-door-confirm", async () => {
// Approved ROP1-B230 (S05-V01): the APK's first room Process runs the one-shot
// Cursor_CheckObject after KeyProcess. Cursor_pressOkKey 0x2fe80 sets motion 1
// and latches +0x4d. The stranded latch has two shapes:
//  - room entry (Cursor_InitCursorValue 0x30d80 leaves saved type +0x34 = -1):
//    a hit on ANY open sentinel door, door 0 included, runs Cursor_ChangeFootCursor
//    0x2fd04 -> setGCurMotion(2, 0, 1) at 0x2fd40..0x2fd58, so motion drops to 0
//    while +0x4d stays 1;
//  - an owner return with an existing foot cursor: a skipped door index >= 1 runs
//    setBeforeCursor 0x3013c -> setGCurMotion(saved type 0, saved motion 0 at
//    0x3019c..0x301a0, or 2/3 at 0x301cc..0x301d4) and clears the saved pair;
//    the later hit's Cursor_ChangeFootCursor then finds saved type -1 and sets
//    motion 0 again.
//    (Owner return on door 0 keeps motion 1: the first door hits, so
//    setBeforeCursor never runs and ChangeFootCursor exits on the saved type.)
// Cursor_drawCursor 0x30a98 only completes motion 1, so the original never runs
// Cursor_doingOkKey: no event, later OKs and map taps ignored until a direction
// key (Cursor_MoveAndCheck 0x31650 clears +0x4d). The port finishes the
// confirmation and dispatches the door event instead (approved correction).
// This test pins that port behaviour on shipped entry rooms where the cursor
// stands on door 0 (maps 36, 40) and on door 1 (maps 34, 35, 38, 41), the
// ordinary two-frames-later control, and the left-column residue (map 34,
// x = 133): the motion-1 entry box still misses door 1, so the port ends the
// confirmation on paint 4 with no event, exactly where the APK strands the latch.

const read = path => JSON.parse(readFileSync(new URL(path, __TESTS_URL), 'utf8'));
const mapsJson = read('../public/assets/maps.json');
const spritesJson = read('../public/assets/sprites.json');
const manifest = read('../public/assets/manifest.json');
const images = new Map(manifest.images.map(image => [image.id, image]));
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record?.name?.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  const first = images.get(record.imageIds?.[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
const sprites = new Map(spritesJson.sprites.map(sprite => [sprite.name, sprite]));
const noop = () => {};

function makeHost(mapId) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.loadMap(mapId);
  const input = session.nativeCursorInput ?? new NativeCursorInput(session.nativeDirectionKeys);
  session.nativeCursorInput = input;
  let clock = 1000;
  const c = createRop1HostContext({
    session, screen: 'game', request: 7, token: 7,
    NativeCursorInput, isRoomIdle, resolveSceneLayout, describeCursor,
    maps: session.mapsById, sprites, imageDimensions,
    gate: { issue: () => 7, current: () => 7, isCurrent: token => token === c.request },
    paintOwner: { busy: () => false, isOwner: () => true },
    nativeMenu: { isOpen: () => false, snapshot: () => ({ epoch: 0 }), closeSilent: noop },
    minimapController: { isOpen: () => false },
    paused: false, halt: null, mg: null, secondary: null,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    pendingQuickSaveIsCurrent: () => false, pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null, pendingCharSelPoint: null,
    resetOverviewPresentation: noop, syncChrome: noop, unlockAudio: noop,
    requestMenuPaint: noop, notify: noop, serviceNativeMapBgm: noop,
    consumeNativeChoicePoint: noop, processEffects: noop,
    syncPlacedBank: noop, ensureTrack: noop, trackKeyFor: () => null,
    syncChoiceOwner: () => null, consumeEntryEffects: noop, closeNativeMenuSilent: noop,
    dialogueKeyOf: () => null, portraits: { reset: noop },
    pauseTimer: noop, resumeTimer: noop,
    shouldPauseTimerOnConfirm: () => false,
    tapUsesItem: () => false, armedUseSlot: null, useCursorArmed: false,
    useTransferredItemOn: noop, tryRoomEdge: noop, moveEdge: noop, inspectAt: noop,
    lastSnap: null, lastMapId: mapId, lastDialogueKey: null, lastPanelSig: null,
    gameFrame: 0, gameTouchClock: () => clock,
    nativeCursorOwner: null, choiceOwner: null,
    GAME_PACK: { id: 1 },
    frameLoop: null,
  });
  // currentNativeCursorOwner/syncNativeCursorMovementMode/
  // processNativeCursorInput/nativeCursorPaintReceipt/finishNativeCursorPaint
  // are the genuine world-input lane seams installed on the harness context.
  const calls = [];
  const originalInspect = session.inspect.bind(session);
  session.inspect = eventId => {
    const result = originalInspect(eventId);
    calls.push({ frame: host.frameNow, eventId, wait: session.wait, mapId: session.mapId,
      queued: session.funcQueue.length });
    return result;
  };
  const host = {
    c, session, input, calls, frameNow: 0,
    preroll() {
      for (let i = 0; i < 300; i++) {
        session.tick();
        session.didRender();
        if (isRoomIdle(session.snapshot()) && session.nativeCursorNeedsCheck) return i + 1;
      }
      throw new Error(`map ${mapId}: no room frame`);
    },
    frame(key = null) {
      host.frameNow += 1;
      if (key) c.currentNativeCursorOwner(true).input.queueKey(key);
      c.processNativeCursorInput();
      session.tick();
      const snap = session.snapshot();
      const plan = describeCursor(snap, {
        layout: resolveSceneLayout(session.mapsById.get(snap.mapId), snap), spriteDefs: sprites,
      });
      const sceneState = { map: { cursor: plan, covered: snap.covered === true,
        mapEffect: snap.mapEffect ?? null }, timer: null, face: null, placedAdvances: [] };
      const receipt = c.nativeCursorPaintReceipt(sceneState, true);
      const dispatched = receipt ? c.finishNativeCursorPaint(receipt, 7) : false;
      session.didRender();
      return { plan: plan.mode, dispatched, wait: session.wait, mapId: session.mapId,
        confirmation: input.confirmation === null ? null : { ...input.confirmation },
        contact: input.contact ? { mode: input.contact.mode,
          hit: input.contact.hit ? { ...input.contact.hit } : null } : null };
    },
  };
  return host;
}

const ok = { kind: 'ok', nativeKey: -5 };

for (const mapId of [34, 35, 38, 41]) {
  test(`S05-V01 shipped map ${mapId}: first room-frame OK on door 1 completes the confirmation and starts its door event`, () => {
    const host = makeHost(mapId);
    host.preroll();
    // Room frame 1: the key is processed BEFORE the one-shot CheckObject in
    // the same Process (GameFrame_Process 0x3dd84 -> 0x3ddb4).
    const first = host.frame(ok);
    assert.equal(first.plan, 'foot');
    assert.deepEqual(first.contact?.hit, { kind: 'door', index: 1, eventId: 3 },
      'the one-shot check leaves the cursor on the shipped door 1');
    assert.ok(first.confirmation, 'the port keeps the OK confirmation alive instead of stranding it');
    let dispatchedAt = null, dispatchedFrame = null;
    for (let frame = 2; frame <= 10 && dispatchedAt === null; frame += 1) {
      const row = host.frame();
      if (row.dispatched) { dispatchedAt = frame; dispatchedFrame = row; }
    }
    assert.equal(dispatchedAt, 8, '8 foot paints after the first room frame dispatch the OK');
    assert.deepEqual(host.calls.map(call => call.eventId), [3]);
    assert.equal(dispatchedFrame.wait, 'fade', 'the shipped door event starts its fade/loader transition');
  });
}

for (const [mapId, eventId] of [[36, 3], [40, 2]]) {
  test(`S05-V01 door-0 entry room ${mapId}: first room-frame OK on door 0 completes the confirmation and starts its door event`, () => {
    const host = makeHost(mapId);
    host.preroll();
    // Room frame 1: KeyProcess presses OK, then the one-shot CheckObject hits
    // door 0. Cursor_ChangeFootCursor 0x2fd40..0x2fd58 resets motion to 0 and
    // leaves +0x4d set in the APK; the port completes the confirmation.
    const first = host.frame(ok);
    assert.equal(first.plan, 'foot');
    assert.deepEqual(first.contact?.hit, { kind: 'door', index: 0, eventId },
      'the one-shot check leaves the cursor on door 0 at room entry');
    assert.ok(first.confirmation, 'the port keeps the OK confirmation alive instead of stranding it');
    let dispatchedAt = null, dispatchedFrame = null;
    for (let frame = 2; frame <= 10 && dispatchedAt === null; frame += 1) {
      const row = host.frame();
      if (row.dispatched) { dispatchedAt = frame; dispatchedFrame = row; }
    }
    assert.equal(dispatchedAt, 8, '8 foot paints after the first room frame dispatch the OK');
    assert.deepEqual(host.calls.map(call => call.eventId), [eventId]);
    assert.equal(dispatchedFrame.wait, 'fade', 'the shipped door event starts its fade/loader transition');
  });
}

test('S05-V01 residue: the motion-1 entry box at x = 133 misses door 1 and ends with no event', () => {
  const host = makeHost(34);
  host.preroll();
  host.frame(); // room frame 0 consumes the first one-shot check without a key.
  // Map tap to the first x where the foot idle box (x 129..142, door 1 reaches
  // 129) still touches the door but the motion-1 OK box (x 130..142) misses it.
  // touchMoveTo is the GameFrame_checkTouchPoint 0x3c844 map-tap ingress.
  const moved = host.session.touchMoveTo(133, 155);
  assert.equal(moved.moved, true);
  assert.equal(host.session.game.cursor.x, 133);
  assert.deepEqual(host.session.nativeCursorInput.contact?.hit,
    { kind: 'door', index: 1, eventId: 3 }, 'the idle foot box still overlaps door 1');
  // GameFrame_SetElementFunc 0x3dbd4 re-arms the one-shot check when the room
  // owner returns; this is the same session flag that path sets.
  host.session.nativeCursorNeedsCheck = true;
  const first = host.frame(ok);
  assert.equal(first.plan, 'examine', 'the motion-1 entry rect misses door 1 and restores the examine mode');
  assert.deepEqual(first.contact, { mode: 'examine', hit: null });
  assert.ok(first.confirmation, 'the OK confirmation is still running');
  let completedAt = null;
  for (let frame = 2; frame <= 8; frame += 1) {
    const row = host.frame();
    if (row.confirmation === null && completedAt === null) completedAt = frame;
  }
  assert.equal(completedAt, 4, 'the examine bank finishes the confirmation on paint 4');
  assert.deepEqual(host.calls, [], 'the dropped contact dispatches no door event');
});

test('S05-V01 control: the one-shot check on room frame 0 leaves the ordinary OK path untouched', () => {
  const host = makeHost(34);
  host.preroll();
  host.frame(); // room frame 0: one-shot check without a key.
  const row = host.frame(ok); // room frame 1: ordinary OK four frames before completion.
  assert.equal(row.plan, 'foot');
  let dispatched = null;
  for (let frame = 2; frame <= 12 && dispatched === null; frame += 1) {
    const next = host.frame();
    if (next.dispatched) dispatched = { frame, eventId: host.calls.at(-1)?.eventId };
  }
  assert.deepEqual(dispatched, { frame: 8, eventId: 3 });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s05-r22-b231-stored-key-drop.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s05-r22-b231-stored-key-drop", async () => {
// Approved ROP1-B231 (S05-V03): the APK keeps a room key stored by the Render
// that dispatches a hotspot through the whole event: EventMgr_OnMsgEvent
// 0x377f0 installs MainFrame_Null 0x4d974 and never writes _iKeyCode, and the
// return through GameFrame_SetElementFunc 0x3dbbc does not call
// GameFrame_InitValue 0x3db18 (its only caller is onMsgLoadMap 0x50c2c). The
// first GameFrame_Process after the event then executes the stale key
// (GameFrame_KeyProcess 0x3d784): GMenuFrame_OnMsgGameMenu 0x3d8f4,
// MiniMap_OnMsgMiniMap 0x3da00, QuikSave_OnMsgOpen 0x3da18,
// Cursor_changeCursor 0x3da40, Cursor_changeItem 0x3da58. The port drops every
// stored room key when the dispatch hands the frame to an event, so nothing
// fires when the room resumes (approved correction).
//
// The gesture: shipped map 2 sprite 1 event 4 at (160,135) is a real
// cursor-contactable hotspot whose event runs mapEffect -> fade -> dialogue on
// the same map. The HUD key is stored in the Render that completes the confirm
// animation in the same call.

const read = path => JSON.parse(readFileSync(new URL(path, __TESTS_URL), 'utf8'));
const mapsJson = read('../public/assets/maps.json');
const manifest = read('../public/assets/manifest.json');
const images = new Map(manifest.images.map(image => [image.id, image]));
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record?.name?.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  const first = images.get(record.imageIds?.[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
const shippedMap2 = JSON.parse(JSON.stringify(mapsJson.maps.find(entry => entry.id === 2)));

function drive(check) {
  for (let i = 0; i < 1000; i += 1) {
    if (check()) return true;
    const snap = this.session.snapshot();
    if (snap.wait === 'dialogue') this.session.advanceDialogue();
    else if (snap.wait === 'popup') this.session.dismissPopup();
    else if (snap.wait === 'select') this.session.respondSelect(0);
    else this.session.tick();
    if (this.session.wait !== 'loader') this.session.didRender();
  }
  return false;
}

function fixture() {
  const h = makeS05Host({ map: shippedMap2, imageDimensions, realTimer: true, hud: true });
  h.c.timerRun = { running: true, minutes: 10, endsAt: 1000000, remainingMs: 999000 };
  const roomReached = () => isRoomIdle(h.session.snapshot()) && h.session.nativeCursorNeedsCheck;
  assert.equal(drive.call(h, roomReached), true, 'shipped map 2 reached its first room frame');
  h.session.tick(); // one-shot Cursor_CheckObject
  h.session.moveCursorImmediate(160, 135, 'test');
  const contact = h.session.nativeCursorInput.contact;
  assert.deepEqual(contact?.hit, { kind: 'sprite', index: 1, eventId: 4 });
  return h;
}

function frame(h, { hud = null, key = null } = {}) {
  if (key) h.c.currentNativeCursorOwner(true).input.queueKey(key);
  h.c.processNativeCursorInput();
  h.session.tick();
  if (hud) h.c.dispatchHudAction(hud);
  const snap = h.session.snapshot();
  const plan = describeCursor(snap, {
    layout: resolveSceneLayout(h.session.mapsById.get(snap.mapId), snap), spriteDefs: h.c.sprites,
  });
  const sceneState = { map: { cursor: plan, covered: snap.covered === true,
    mapEffect: snap.mapEffect ?? null }, timer: null, face: null, placedAdvances: [] };
  const receipt = h.c.nativeCursorPaintReceipt(sceneState, true);
  const dispatched = receipt ? h.c.finishNativeCursorPaint(receipt, h.c.request) : false;
  h.session.didRender();
  return { dispatched, wait: h.session.wait, mapId: h.session.mapId,
    key: h.session.nativeCursorInput.key, idle: isRoomIdle(h.session.snapshot()) };
}

function startConfirm(h) {
  const first = frame(h, { key: { kind: 'ok', nativeKey: -5 } });
  assert.equal(first.dispatched, false);
  frame(h);
  frame(h);
}

const CASES = [
  { action: 'notebook', check: h => h.menu.isOpen(), label: 'notebook tab 0' },
  { action: 'chars', check: h => h.menu.isOpen(), label: 'notebook tab 1' },
  { action: 'keywords', check: h => h.menu.isOpen(), label: 'notebook tab 2' },
  { action: 'minimap', check: h => h.minimapOpen.value, label: '*MAP minimap' },
  { action: 'quicksave', check: h => h.c.quickSaveState !== null, label: 'quick save' },
  { action: 'cursor-reset', check: h => h.session.game.cursorType === 0, label: 'cursor reset' },
  { action: 'cycle-item', check: h => h.session.game.useData[0] !== -1, label: 'item cycle' },
];

for (const item of CASES) {
  test(`ROP1-B231 S05-V03: the event that takes the frame drops the stored ${item.label} key`, () => {
    const h = fixture();
    if (item.action === 'cursor-reset') {
      h.session.game.cursorType = 1;
      h.session.game.useCursorIdx = 0;
      h.session.game.useData = [13, 0, -1];
    }
    if (item.action === 'cycle-item') {
      h.session.game.itemSlots = [13, 14];
      h.session.game.useCursorIdx = -1;
      h.session.game.useData = [-1, 0, -1];
    }
    startConfirm(h);
    const last = frame(h, { hud: item.action });
    assert.equal(last.dispatched, true, 'the completing paint dispatches the hotspot');
    assert.notEqual(last.wait, null, 'the shipped dialogue/fade event owns the frame');
    if (item.action !== 'cursor-reset' && item.action !== 'cycle-item') {
      assert.equal(last.key, null, 'Approved ROP1-B231: the stored room key is dropped, not replayed');
    }
    const idle = () => isRoomIdle(h.session.snapshot());
    assert.equal(drive.call(h, idle), true, 'the event returns to the same map idle');
    h.step(); // first room Process after the event
    assert.equal(item.check(h), false, `nothing fires after the event (${item.label})`);
  });
}

test('ROP1-B231 S05-V03: keys during the event and after the room resumed behave as before', () => {
  const h = fixture();
  startConfirm(h);
  frame(h, { hud: 'notebook' });
  // A key pressed while the event runs is refused by the room owners.
  assert.equal(h.c.openNativeMenu(0), false);
  const idle = () => isRoomIdle(h.session.snapshot());
  assert.equal(drive.call(h, idle), true);
  h.step();
  assert.equal(h.menu.isOpen(), false);
  // The resumed room accepts a fresh key at its Process as today.
  assert.equal(h.c.openNativeMenu(0), true);
  h.step();
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().tab, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
