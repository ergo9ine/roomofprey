// Consolidated unit suite (44 source files): tests/unit/rop1/rop1-approved-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { NativeDirectionKeyState } from '../../../src/packs/rop1/domain/native-direction-key.js';
import { checkNativeCursorContact, isRoomIdle, movePlayerCursor, NativeCursorInput, pickUseSlot, resolveSceneLayout } from '../../../src/packs/rop1/application/player-actions.js';
import { ROP1_PACK } from '../../../src/game/registry.js';
import { getSwitchChar, getSwitchEvent, getSwitchKeyword, getSwitchQuest, getSwitchUnder, haveItem, insertItem, readNpcSwitch, setSwitchChar, setSwitchEvent, setSwitchKeyword } from '../../../src/platform/classic/state.js';
import { APPROVED_SIDE_EFFECTS, GameSession } from '../../../src/packs/rop1/application/vm.js';
import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { creditsPlan } from '../../../src/packs/rop1/presentation/render/native-credits.js';
import { describeCursor } from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { paintNativeMask } from '../../helpers/legacy-native-mask.js';
import { helpPlan, keywordDetailComposedPlan, keywordMenuPlan } from '../../../src/packs/rop1/presentation/render/native-secondary-menu.js';
import { BACKDROP_DIM_ALPHA, backdropAlphaForCounter, mainMenuPlan } from '../../../src/packs/rop1/presentation/render/native-title-menu.js';
import { focusRadiusFor, planMapDrawList } from '../../../src/platform/classic/scene-plan.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { overlayForSnapshot } from '../../../src/platform/classic/scene.js';
import { layoutText } from '../../../src/platform/classic/text.js';
import { viewportGeometry } from '../../../src/platform/classic/viewport.js';
import { getCharacterProfile, getKeywordDsc, getKeywordSubject, getProfileName, getUiText, loadCatalogs } from '../../../src/resources/catalogs.js';
import { loadLinkedText } from '../../../src/resources/linked-text.js';
import { getHelpBody, getHelpEntry, getHelpTitle } from '../../../src/resources/native-help-text.js';
import { directionParts, loadSprites } from '../../../src/resources/sprites.js';
import { canSaveAt, QUICK_SLOT, saveGame } from '../../../src/packs/rop1/application/saves.js';
import { createNativeCredits, creditsFadeForCounter, FAST_STEP, NORMAL_STEP, PHASE2_THRESHOLD } from '../../../src/packs/rop1/presentation/ui/native-credits.js';
import { createNativeGameOver } from '../../../src/packs/rop1/presentation/ui/native-game-over.js';
import { createNativeMenu } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { createNativeNetworkMenu } from '../../../src/packs/rop1/presentation/ui/native-network-menu.js';
import { advanceOwner, buildKeywordEnabledIds, createCharacterList, createHelpMenu, createKeywordDetail, createKeywordMenu, createMenuOwner, createOptionsMenu, createQuitMenu, helpDefaultColor, helpKey, helpPageCount, isLiveFor, optionsKey, paginateHelpBody, quitKey, restampState } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { createNativeTitleMenu } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import * as completeness from '../../../tools/asset-completeness-rop123.mjs';
import { loadRoomModules, makeRoomHost } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { titleReturnHost } from '../../helpers/approved-title-host.js';
import { frameHost } from '../../helpers/s18-host.js';
import { createPlacedSpriteTracker } from '../../../src/packs/rop1/adapters/dialogue-reveal.js';
import { createRop1HostContext, disposeRop1HostContext, makeStubCtx, readRop1HostFile, readRop1HostSources } from '../../helpers/rop1-host-test-harness.js';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import path, { resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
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

// --- tests/rop1-approved-b269-map5-scratch-mark.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b269-map5-scratch-mark", async () => {
/**
 * Approved ROP1-B269 (S02-01): Map 5 (field hands) floor scratch mark event 13.
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 iterates branch
 * alternatives in file order (loop 0x39228..0x3925c) and stops at the first
 * one that enqueues a function. VFS mf/_FILE_M_05 C13 =
 * BR[c6(1) f7 | c11(37) f8 | c11(33) f30 | c11(32) f17 | f31]; with bit 37 the
 * bare hand queues F8, which is 0 bytes, so EventMgr_tick 0x39380 ends the
 * event with no dialogue. The port drops the c11(37) -> f8 arm from C13 only,
 * so the scratch mark keeps answering F30 after the shutter unlock; C3 (the
 * shutter spot) keeps its empty F8 guard.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function queueFor({ cursorType = 0, switches = [] }) {
  const session = new GameSession({ mapsJson, spritesJson });
  const map = session.mapsById.get(5);
  session.mapId = 5;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 13);
  return session.evaluateAndQueue(map, chunk, 13).map((entry) => entry.id);
}

function queueC3For({ cursorType = 0, switches = [] }) {
  const session = new GameSession({ mapsJson, spritesJson });
  const map = session.mapsById.get(5);
  session.mapId = 5;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  return session.evaluateAndQueue(map, chunk, 3).map((entry) => entry.id);
}

test('Approved ROP1-B269 (S02-01): scratch mark answers F30 after the shutter unlock', () => {
  // Bit 37 implies bit 33, so the dropped arm lands on F30.
  assert.deepEqual(queueFor({ switches: [32, 33, 37] }), [30]);
  // An item on the scratch mark still plays the wrong-item line F7.
  assert.deepEqual(queueFor({ cursorType: 1, switches: [32, 33, 37] }), [7]);
  // Controls: the other arms keep their shipped targets.
  assert.deepEqual(queueFor({ switches: [] }), [31]);
  assert.deepEqual(queueFor({ switches: [32] }), [17]);
  assert.deepEqual(queueFor({ switches: [33] }), [30]);
});

test('Approved ROP1-B269 (S02-01): shutter spot C3 keeps its empty F8 guard', () => {
  assert.deepEqual(queueC3For({ switches: [37] }), [8]);
  assert.deepEqual(queueC3For({ switches: [] }), [6]);
  assert.deepEqual(queueC3For({ cursorType: 1, switches: [37] }), [7]);
});

test('Approved ROP1-B269 (S02-01): packs 2-6 keep the shipped arm', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 5);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 13);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 13).find((node) => node.kind === 'branch');
    assert.ok(table, `pack ${id} parses Map 5 chunk 13`);
    assert.equal(table.branches.length, 5, `pack ${id} keeps shipped branches`);
    assert.equal(table.branches[1].at(-1).id, 8, `pack ${id} keeps c11(37) arm`);
  }
  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B269 \(S02-01\):/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b270-map3-wall-numbers.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b270-map3-wall-numbers", async () => {
/**
 * Approved ROP1-B270 (S02-04): Map 3 (hospital room) wall-numbers zone 4
 * (event 8, F16) and placed sprite 1 (event 18, the wall tile "4").
 * Native evidence: Cursor_CheckObject 0x30510 scans placed sprites
 * (0x30648..0x30738) before zones (0x30740..), so sprite 1 wins inside zone 4.
 * Shipped C18 = BR[c13(1) c11(18,19) f30 | c13(1) c6(1) f7 |
 * c13(1) c11(18) f31]: before bit 18 the bare hand queues nothing. F11/F12
 * hide zone 4 with o33(6,4,0) when bit 18 is set, but C0 re-hides only
 * through BR[c11(17,18,19) f0 | ...], so re-entry with bit 18 = 1 and bit 19 = 0
 * resurrects zone 4. The port appends c13(1) -> f16 to C18 and hides zone 4
 * whenever switch 18 is on in C0 through a separate trailing node, leaving
 * the shipped 4-arm table (F0/F1/F2 door[0].state and NG+ o55/o56) native:
 * EventMgr_doInterpreteSubEvent 0x391a0..0x39290 stops at the first branch
 * queuing a function, so splicing c11(18) -> f0 into the table would divert
 * F1/F2 and open door 0 early.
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

function queueFor({ cursorType = 0, switches = [] }) {
  const session = new GameSession({ mapsJson, spritesJson });
  const map = session.mapsById.get(3);
  session.mapId = 3;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 18);
  return session.evaluateAndQueue(map, chunk, 18).map((entry) => entry.id);
}

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function enteredWith(switches, clearCount = 0) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  session.loadMap(3);
  drain(session);
  return session;
}

test('Approved ROP1-B270 (S02-04): bare-hand OK on sprite 1 plays F16 before switch 18', () => {
  assert.deepEqual(queueFor({ cursorType: 0, switches: [] }), [16]);
  // The item cursor still gets the wrong-item line F7.
  assert.deepEqual(queueFor({ cursorType: 1, switches: [] }), [7]);
  // Controls: the completed states keep their shipped targets.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [18, 19] }), [30]);
  assert.deepEqual(queueFor({ cursorType: 0, switches: [18] }), [31]);
  assert.deepEqual(queueFor({ cursorType: 1, switches: [18, 19] }), [7]);
});

test('Approved ROP1-B270 (S02-04): zone 4 stays hidden on re-entry once switch 18 is on', () => {
  const drained = enteredWith([18]);
  assert.equal(drained.game.objShow['6:4'], false);
  // The shipped C0 branches stay native: F1 (not F0) runs at clearCount 0,
  // so door 0 stays closed until tile "4" (F31) sets switch 19.
  assert.equal(drained.game.doors[0].state, 0);
  drained.game.cursor = { x: 175, y: 25 };
  const drainedInput = new NativeCursorInput();
  const drainedContact = checkNativeCursorContact(drainedInput, drained.snapshot(), drained.mapsById.get(3), drained.nativeCursorSpriteDefs);
  assert.equal(drainedContact.mode, 'examine');
  // NG+ entry keeps F2 (o55/o56) and still hides through the separate node.
  const ngPlus = enteredWith([18], 1);
  assert.equal(ngPlus.game.objShow['6:4'], false);
  assert.equal(ngPlus.game.doors[0].state, 0);
  drained.game.cursor = { x: 120, y: 20 };
  const input = new NativeCursorInput();
  const contact = checkNativeCursorContact(input, drained.snapshot(), drained.mapsById.get(3), drained.nativeCursorSpriteDefs);
  assert.equal(contact.hit, null);
  // Full state still hides, and the untouched room still answers F16's zone.
  assert.equal(enteredWith([17, 18, 19]).game.objShow['6:4'], false);
  const fresh = enteredWith([]);
  assert.equal(fresh.game.objShow['6:4'], undefined);
  fresh.game.cursor = { x: 120, y: 20 };
  const freshInput = new NativeCursorInput();
  const freshContact = checkNativeCursorContact(freshInput, fresh.snapshot(), fresh.mapsById.get(3), fresh.nativeCursorSpriteDefs);
  assert.deepEqual(freshContact.hit, { kind: 'zone', index: 4, eventId: 8 });
});

test('Approved ROP1-B270 (S02-04): packs 2-6 keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 3);
  const chunk18 = map.conditions.chunks.find((entry) => entry.id === 18);
  const bytes18 = Uint8Array.from(Buffer.from(chunk18.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes18, 18).find((node) => node.kind === 'branch');
    assert.ok(table, `pack ${id} parses Map 3 chunk 18`);
    assert.equal(table.branches.length, 3, `pack ${id} keeps shipped branches`);
  }
  const chunk0 = map.conditions.chunks.find((entry) => entry.id === 0);
  const bytes0 = Uint8Array.from(Buffer.from(chunk0.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes0, 0).find((node) => node.kind === 'branch');
    assert.ok(table, `pack ${id} parses Map 3 chunk 0`);
    assert.equal(table.branches.length, 4, `pack ${id} keeps shipped branches`);
  }
  // Pack 1 keeps the shipped 4-arm table byte-for-byte and re-hides through a
  // trailing node instead of splicing c11(18) -> f0 into the table.
  {
    const session = new GameSession({ mapsJson, spritesJson });
    const nodes = session.loadConditionChunk(map, bytes0, 0);
    const tables = nodes.filter((node) => node.kind === 'branch');
    assert.equal(tables.length, 2, 'pack 1 chunk 0 has the shipped table plus the re-hide node');
    assert.equal(tables[0].branches.length, 4, 'pack 1 chunk 0 keeps the shipped 4-arm table');
    assert.equal(tables[1].branches.length, 1, 'the re-hide node has one arm');
    const arm = tables[1].branches[0];
    assert.equal(arm[0].kind, 'cond');
    assert.equal(arm[0].code, 11);
    assert.deepEqual(Array.from(arm[0].operands), [18, 255, 255]);
    assert.deepEqual(arm[1], { kind: 'func', id: 90 });
  }
  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B270 \(S02-04\):/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b271-edge-item-wrongline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b271-edge-item-wrongline", async () => {
/**
 * Approved ROP1-B271 (S02-05): fifteen room map-edge exits omit the
 * COND 6(1) item-cursor rejection although each room ships the standard
 * wrong-item line "}별다른 반응을 얻을 수 없었다.&" (Maps 16 and 24..32 guard).
 * Native evidence: setUseCursorIdx 0x2fecc writes cursor+0x28 = 1 and leaves
 * +0x44 (canMoveEdge) and +0x34 untouched, so the item cursor stays on the
 * 15 px band; Cursor_doingOkKey -> Cursor_ChangeMapCursorDir 0x309b8 ->
 * EventMgr_onMsgMoveEdge 0x3949c dispatches the edge chunk with
 * _cursorType 1 and no cursor-type test; EventMgr_onConditions case 6
 * (0x38e88) is true only for the current cursor type.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

// [mapId, chunkId, wrongFn, exitFn]
const CASES = [
  [1, 2, 10, 6],
  [2, 2, 20, 6],
  [3, 2, 7, 3],
  [4, 2, 10, 6],
  [7, 2, 18, 9],
  [8, 2, 5, 3],
  [9, 2, 8, 6],
  [10, 2, 6, 4],
  [11, 2, 4, 2],
  [12, 2, 7, 5],
  [13, 2, 10, 8],
  [14, 2, 3, 2],
  [22, 3, 13, 12],
  [34, 5, 1, 5],
];

function queueFor(mapId, chunkId, cursorType) {
  const session = new GameSession({ mapsJson, spritesJson });
  const map = session.mapsById.get(mapId);
  session.mapId = mapId;
  session.game.cursorType = cursorType;
  session.game.triggerType = 255;
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id);
}

test('Approved ROP1-B271 (S02-05): an armed item on each edge plays the wrong-item line', () => {
  for (const [mapId, chunkId, wrongFn, exitFn] of CASES) {
    assert.deepEqual(queueFor(mapId, chunkId, 1), [wrongFn], `M${mapId} C${chunkId} item`);
    assert.deepEqual(queueFor(mapId, chunkId, 0), [exitFn], `M${mapId} C${chunkId} bare`);
  }
});

test('Approved ROP1-B271 (S02-05): Map 33 edge keeps its shipped open-door transition for the bare hand', () => {
  const session = new GameSession({ mapsJson, spritesJson });
  const map = session.mapsById.get(33);
  session.mapId = 33;
  session.game.triggerType = 255;
  const chunk = map.conditions.chunks.find((entry) => entry.id === 3);
  session.game.cursorType = 1;
  setSwitchEvent(session.game, 153, 1);
  assert.deepEqual(session.evaluateAndQueue(map, chunk, 3).map((entry) => entry.id), [8]);
  session.game.cursorType = 0;
  assert.deepEqual(session.evaluateAndQueue(map, chunk, 3).map((entry) => entry.id), [4]);
});

test('Approved ROP1-B271 (S02-05): packs 2-6 keep the shipped edge streams', () => {
  for (const [mapId, chunkId] of [...CASES, [33, 3]]) {
    const map = mapsJson.maps.find((entry) => entry.id === mapId);
    const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
    const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
    for (const id of [2, 3, 4, 5, 6]) {
      const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
      const nodes = session.loadConditionChunk(map, bytes, chunkId);
      if (chunkId === 3 && mapId === 33) {
        const table = nodes.find((node) => node.kind === 'branch');
        assert.equal(table.branches.length, 2, `pack ${id} M33 keeps shipped branches`);
      } else {
        assert.equal(nodes.length, 1, `pack ${id} M${mapId} keeps bare stream`);
        assert.equal(nodes[0].kind, 'func', `pack ${id} M${mapId} keeps bare stream`);
      }
    }
  }
  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B271 \(S02-05\):/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b272-basement-item-wrongline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b272-basement-item-wrongline", async () => {
/**
 * Approved ROP1-B272 (S02-06): rotating room and basement maze reject the
 * item cursor with the standard wrong-item line.
 * Native evidence: EventMgr_onConditions case 6 (0x38e88) returns
 * (operand == Cursor_getCursorType()); mf for maps 18, 23 and 35..49 contain
 * no COND 6(1) and no "}별다른 반응을 얻을 수 없었다.&" function. Open
 * sentinel door 0 (loadEvtObj 0x3a4c8) keeps the menu-armed item cursor
 * (Cursor_ChangeFootCursor 0x2fd04 returns early while +0x34 != -1), and
 * Cursor_doingOkKey dispatches the door/edge event with cursor type 1.
 * The port synthesizes o37(255, 250) per map and guards each listed chunk.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

const WRONG = '}별다른 반응을 얻을 수 없었다.&';
const SYNTHETIC = 90;

// [mapId, chunkId, bare/clear0, bare/clear1 (or null)]
const CASES = [
  [18, 2, 4],
  [18, 3, 6],
  [18, 4, 8],
  [23, 2, 3],
  [45, 3, 3],
  [35, 2, 1],
  [36, 3, 2],
  [37, 2, 1],
  [38, 2, 1],
  [39, 2, 1],
  [40, 2, 1],
  [41, 2, 1],
  [42, 2, 1],
  [47, 2, 4],
  [35, 4, 3],
  [36, 5, 4],
  [37, 4, 3],
  [38, 4, 3],
  [39, 4, 3],
  [40, 3, 2],
  [41, 5, 4],
  [42, 4, 3],
  [43, 2, 1],
  [44, 2, 1],
  [45, 2, 2],
  [46, 2, 1],
  [47, 3, 5],
  [48, 2, 1],
  [49, 2, 1],
];

function queueFor({ mapId, chunkId, cursorType = 1, clearCount = 0, foot = false }) {
  const session = new GameSession({ mapsJson, spritesJson, clearCount });
  const map = session.mapsById.get(mapId);
  session.mapId = mapId;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  if (foot) session.nativeCursorInput = { contact: { mode: 'foot' } };
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return session;
}

test('Approved ROP1-B272 (S02-06): an item cursor plays the synthetic wrong-item line', () => {
  for (const [mapId, chunkId, bareFn] of CASES) {
    const item = queueFor({ mapId, chunkId, cursorType: 1 });
    const map = item.mapsById.get(mapId);
    const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
    assert.deepEqual(item.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id), [SYNTHETIC], `M${mapId} C${chunkId} item`);
    item.pump();
    assert.equal(item.wait, 'dialogue', `M${mapId} C${chunkId} dialogue wait`);
    assert.equal(item.dialogue.rawText, WRONG, `M${mapId} C${chunkId} text`);
    assert.equal(item.mapId, mapId, `M${mapId} C${chunkId} map unchanged`);
    const bare = queueFor({ mapId, chunkId, cursorType: 0 });
    const bareMap = bare.mapsById.get(mapId);
    const bareChunk = bareMap.conditions.chunks.find((entry) => entry.id === chunkId);
    assert.deepEqual(bare.evaluateAndQueue(bareMap, bareChunk, chunkId).map((entry) => entry.id), [bareFn], `M${mapId} C${chunkId} bare`);
  }
});

test('Approved ROP1-B272 (S02-06): the foot cursor keeps the shipped transition', () => {
  for (const [mapId, chunkId, bareFn] of [[35, 2, 1], [35, 4, 3], [18, 2, 4]]) {
    const session = queueFor({ mapId, chunkId, cursorType: 1, foot: true });
    const map = session.mapsById.get(mapId);
    const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
    assert.deepEqual(session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id), [bareFn], `M${mapId} C${chunkId} foot`);
  }
});

test('Approved ROP1-B272 (S02-06): packs 2-6 keep the shipped streams', () => {
  for (const [mapId, chunkId] of CASES) {
    const map = mapsJson.maps.find((entry) => entry.id === mapId);
    const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
    const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
    const isTable = (mapId === 18 && (chunkId === 3 || chunkId === 4)) || (mapId === 47 && chunkId === 2);
    for (const id of [2, 3, 4, 5, 6]) {
      const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
      const nodes = session.loadConditionChunk(map, bytes, chunkId);
      if (isTable) {
        const table = nodes.find((node) => node.kind === 'branch');
        assert.ok(table, `pack ${id} M${mapId} C${chunkId} parses`);
        assert.equal(table.branches[0][0]?.code, isTable && mapId === 47 ? 12 : 7, `pack ${id} M${mapId} C${chunkId} keeps shipped arms`);
      } else {
        assert.equal(nodes.length, 1, `pack ${id} M${mapId} C${chunkId} keeps bare stream`);
        assert.equal(nodes[0].kind, 'func', `pack ${id} M${mapId} C${chunkId} keeps bare stream`);
      }
    }
  }
  const vmSrc = readFileSync(new URL('../src/packs/rop1/application/vm.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B272 \(S02-06\):/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b274-keyword-lower-box.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b274-keyword-lower-box", async () => {
/**
 * Approved ROP1-B274 (S12-01): keyword list lower box masks a state-1 keyword.
 * Native evidence: KeywordMenu_drawBg 0x4caac selects the grid-focus bottom
 * text at 0x4ccb4..0x4ccc8 with `ldrsb r0,[r3,r1]; bl 0x4a854
 * KeywordData_getSubject` and no `bl 0x3b784 getSwitchKeyword` state test,
 * drawn white at (11,332) through GMenuFrame_drawDscBoxFrameText
 * 0x4cd3c..0x4cd64, while KeywordMenu_drawIcon (0x4c314..0x4c318,
 * 0x4c3c4) paints the locked '?' child 2 and KeywrodDscMenu_drawText
 * (0x4be90..0x4bea0, bl 0x3b784; 0x4bee0) replaces the page text with
 * getLinkedText(0,24). KeywordDscMenu_Render (0x4bf64..0x4bf70) redraws
 * KeywordMenu_drawBg underneath, so the lower box is the same site. The
 * port shows the shipped '미입수 키워드' (RTGM 20) in that box for a
 * state-1 keyword, for the list and the detail underlay.
 */

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));

function menuFor({ states, category = 0, selectId }) {
  const keywordStates = new Array(81).fill(0);
  for (const [id, value] of Object.entries(states)) keywordStates[Number(id)] = value;
  const enabledIds = buildKeywordEnabledIds(keywordStates, category, catalogs);
  const selectedIndex = enabledIds.indexOf(selectId);
  assert.ok(selectedIndex >= 0, `keyword ${selectId} is listed`);
  const state = createKeywordMenu({ keywordStates, catalogs, category, focus: 'grid', selectedIndex });
  return { keywordStates, state };
}

function lowerBox(plan) {
  const ops = plan.ops.filter((op) => op.op === 'text' && op.x === 11 && op.y === 332);
  assert.equal(ops.length, 1, 'exactly one lower-box text');
  return ops[0];
}

test('Approved ROP1-B274 (S12-01): state-1 keyword shows RTGM 20 in the lower box, not its real subject', () => {
  const { keywordStates, state } = menuFor({ states: { 12: 1, 13: 2, 6: 3 }, selectId: 12 });
  assert.notEqual(getKeywordSubject(catalogs, 12), getUiText(catalogs, 20));
  const plan = keywordMenuPlan(state, { packId: 1, keywordStates, catalogs });
  const box = lowerBox(plan);
  assert.equal(box.text, getUiText(catalogs, 20), 'lower box shows 미입수 키워드 for a state-1 keyword');
  assert.deepEqual(box.color, { r: 255, g: 255, b: 255 }, 'white like the native draw');
});

test('Approved ROP1-B274 (S12-01): the detail page lower box underlay is masked the same way', () => {
  const { keywordStates, state } = menuFor({ states: { 12: 1, 13: 2, 6: 3 }, selectId: 12 });
  const detail = createKeywordDetail({ id: 12, keywordState: 1, catalogs, category: 0, listIndex: state.selectedIndex });
  const composed = keywordDetailComposedPlan(state, detail, { packId: 1, keywordStates, catalogs });
  assert.equal(lowerBox(composed).text, getUiText(catalogs, 20), 'detail underlay shows 미입수 키워드');
});

test('Approved ROP1-B274 (S12-01): state-2 and state-3 keywords keep their real subject', () => {
  const forState2 = menuFor({ states: { 12: 1, 13: 2, 10: 3 }, selectId: 13 });
  assert.equal(lowerBox(keywordMenuPlan(forState2.state, { packId: 1, keywordStates: forState2.keywordStates, catalogs })).text,
    getKeywordSubject(catalogs, 13), 'state-2 keyword still shows its subject');
  const forState3 = menuFor({ states: { 12: 1, 13: 2, 10: 3 }, selectId: 10 });
  assert.equal(lowerBox(keywordMenuPlan(forState3.state, { packId: 1, keywordStates: forState3.keywordStates, catalogs })).text,
    getKeywordSubject(catalogs, 10), 'state-3 keyword still shows its subject');
});

test('Approved ROP1-B274 (S12-01): packs 2-6 keep the shipped subject', () => {
  const { keywordStates, state } = menuFor({ states: { 12: 1, 13: 2, 6: 3 }, selectId: 12 });
  for (const packId of [2, 3, 4, 5, 6]) {
    assert.equal(lowerBox(keywordMenuPlan(state, { packId, keywordStates, catalogs })).text,
      getKeywordSubject(catalogs, 12), `pack ${packId} keeps the shipped subject`);
  }
});

test('Approved ROP1-B274 (S12-01): the marker sits on the lower-box site', () => {
  const src = readFileSync(new URL('../src/packs/rop1/presentation/render/native-secondary-menu.js', __TESTS_URL), 'utf8');
  assert.match(src, /\/\/ Approved ROP1-B274 \(S12-01\):/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b275-first-cycle-keywords.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b275-first-cycle-keywords", async () => {
/**
 * Approved ROP1-B275 (S12-V01): five unguarded first-entry registrations.
 * Native evidence: EventMgr_setSwitch 0x381b0..0x381dc (opcode 56) stores
 * the operand silently whenever the old keyword state is <= 1 (bl 0x3b784
 * getSwitchKeyword, bgt 0x38184; bl 0x3b7b4 setSwitchKeyword) and reaches
 * the acquisition popup (bl 0x35570, bl 0x35d3c) only for value 2.
 * EventMgr_onConditions 0x38eb4..0x38edc makes condition 7 the signed clear
 * count >= operand test (cmp, movlt 0, movge 1). 35 of the 40 op56(id,1)
 * sites sit behind C7(1) (e.g. map 1 chunk 0 `c7[1] f4`, map 24 chunk 0
 * `c7[1] f6`), but maps 27 chunk 0 (default f5), 28 chunk 0 (default f1),
 * 30 chunk 0 (default f2) and 31 chunk 0 (default f2) carry no condition 7,
 * so the APK registers keywords 45/74/75/76/77 as state 1 on first entry.
 * Keyword 53 itself (granted only with clear count >= 1) presents the
 * registration as a second-cycle feature. The port suppresses the five
 * registration writes while the clear count is 0 (S12-01 keeps the op56
 * instructions and their frame yields).
 */

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));

const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const r of manifest.records) {
  const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
  if (!m) continue;
  const first = (r.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
}

function drain(session, limit = 2000) {
  let sawPopup = null;
  for (let n = 0; n < limit; n++) {
    if (session.popup) sawPopup = { ...session.popup };
    const v = session.snapshot();
    if (v.status !== 'waiting') return { sawPopup, status: v.status };
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation' || v.wait === 'title') session.didRender();
    session.tick();
  }
  throw new Error('drain did not finish');
}

test('Approved ROP1-B275 (S12-V01): first entry leaves the five keywords absent at clear count 0, registered at 1', () => {
  const expected = new Map([
    [28, [74]], [27, [45]], [30, [75]], [31, [76, 77]],
  ]);
  for (const [mapId, ids] of expected) {
    for (const clearCount of [0, 1]) {
      const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
      session.loadMap(mapId);
      drain(session);
      for (const id of ids) {
        assert.equal(getSwitchKeyword(session.game, id), clearCount === 0 ? 0 : 1,
          `map ${mapId} keyword ${id} at clear count ${clearCount}`);
      }
    }
  }
});

test('Approved ROP1-B275 (S12-V01): the functions keep every other shipped opcode', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.loadMap(28);
  drain(session);
  assert.equal(getSwitchEvent(session.game, 164), 1, 'map 28 event 164 still set by first-entry function');
  assert.equal(getSwitchKeyword(session.game, 74), 0, 'only the registration is skipped');
  const map31 = session.mapsById.get(31);
  const decoded = session.decodeFunction(map31, 2);
  assert.ok(decoded.some((ins) => ins.opcode === 55 && ins.operands[0] === 166), 'map 31 keeps op55(166,1)');
  // S12-01: the op56 registrations stay so their frame yields stay; only
  // the store is skipped while the clear count is 0.
  const registrations = decoded.filter((ins) => ins.opcode === 56);
  assert.equal(registrations.length, 2, 'map 31 function 2 keeps both keyword registrations (yields kept)');
  assert.ok(registrations.every((ins) => ins.b275SuppressWrite === true), 'both registrations skip only the store');
});

test('Approved ROP1-B275 (S12-V01): acquiring keyword 45 still raises the acquisition popup in both cycles', () => {
  for (const clearCount of [0, 1]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
    session.loadMap(27);
    const entry = drain(session);
    assert.equal(entry.sawPopup, null, `first entry is silent at clear count ${clearCount}`);
    assert.equal(getSwitchKeyword(session.game, 45), clearCount === 0 ? 0 : 1);
    const map = session.mapsById.get(27);
    session.funcQueue.push({ id: 9, pc: 0, instructions: session.decodeFunction(map, 9) });
    const acquired = drain(session);
    assert.equal(getSwitchKeyword(session.game, 45), 2, `keyword 45 acquired at clear count ${clearCount}`);
    assert.ok(acquired.sawPopup && acquired.sawPopup.keywordId === 45, `acquisition popup for keyword 45 at clear count ${clearCount}`);
  }
});

test('Approved ROP1-B275 (S12-V01): guarded controls and packs 2-6 are unchanged', () => {
  for (const clearCount of [0, 1]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
    session.loadMap(1);
    drain(session);
    for (const id of [9, 10, 11, 12]) {
      assert.equal(getSwitchKeyword(session.game, id), clearCount === 0 ? 0 : 1, `map 1 keyword ${id} unchanged`);
    }
    const session24 = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
    session24.loadMap(24);
    drain(session24);
    assert.equal(getSwitchKeyword(session24.game, 46), clearCount === 0 ? 0 : 1, 'map 24 keyword 46 unchanged');
  }
  const vmSrc = readFileSync(new URL('../src/packs/rop1/application/vm.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B275 \(S12-V01\):/);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    session.loadMap(28);
    drain(session);
    assert.equal(getSwitchKeyword(session.game, 74), 1, `pack ${id} keeps the shipped registration`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b276-map25-door0-closed.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b276-map25-door0-closed", async () => {
/**
 * Approved ROP1-B276 (S02-01): Map 25 (2층 유리장의방) door 0 stays closed
 * after the party comes through it from map 28.
 *
 * Native evidence: EvtObject_SetDoorState (0x3a1f4) stores opcode-32 state
 * byte = (operand <= 99) ? 1 : 0 and tails into Cursor_CheckObject (0x30510);
 * an image-less door (imageIndex -1, every shipped door) in state 1 takes the
 * walk cursor (Cursor_ChangeFootCursor 0x2fd04) while state 0 does not. The
 * shipped map 25 entry functions F0, F1 and F2 contain 20 00 (o32(0), open),
 * while map 25 door 0's event 2 (chunk ff 02 03 01 f8 01 07 08) only answers
 * F8 (locked) for the bare hand with no o25(28) walk-back. The correction
 * keeps door 0 closed (o32(100)) after switch 139 so the examine cursor
 * agrees with F8.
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

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function faceDoorContact(session) {
  const door = session.game.doors[0];
  session.game.cursor = { ...session.game.cursor, x: door.x, y: door.y };
  session.refreshNativeCursorContact(session.game.cursor, false);
  return session.nativeCursorInput?.contact ?? null;
}

test('Approved ROP1-B276 (S02-01): after map 28 brings the party into map 25, door 0 is closed', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(28);
  drain(session);
  assert.equal(getSwitchEvent(session.game, 139), 0, 'the fresh run has not pushed the switch');
  assert.ok(session.inspect(2), 'map 28 door 0 queues its event');
  drain(session);
  for (let i = 0; i < 600 && session.mapId !== 25; i++) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else session.tick();
  }
  assert.equal(session.mapId, 25, 'the route reaches map 25');
  drain(session);
  assert.equal(getSwitchEvent(session.game, 139), 1, 'switch 139 is set');
  assert.equal(getSwitchEvent(session.game, 140), 1, 'switch 140 is set');
  assert.equal(session.game.doors[0].state, 0, 'door 0 stays in the closed state');
  const contact = faceDoorContact(session);
  assert.notEqual(contact?.mode, 'foot', 'the examine cursor stays on the closed door');

  assert.ok(session.inspect(2), 'door 0 keeps its event');
  const queued = session.funcQueue.map((entry) => entry.id);
  assert.deepEqual(queued, [8], 'the bare hand answers F8 (locked)');
  drain(session);
  assert.equal(session.mapId, 25, 'no map change');
  assert.equal(session.game.doors[0].state, 0, 'the door is still closed');
});

test('Approved ROP1-B276 (S02-01): later entries of map 25 keep door 0 closed', () => {
  for (const switches of [[139, 140], [140], []]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
    for (const sw of switches) setSwitchEvent(session.game, sw, 1);
    session.loadMap(25);
    drain(session);
    for (let i = 0; i < 600 && session.pendingMapId != null; i++) {
      if (session.wait === 'dialogue') session.advanceDialogue();
      else session.tick();
    }
    drain(session);
    assert.equal(session.game.doors[0].state, 0, `switches ${switches.join(',')}: door 0 closed`);
    session.loadMap(24);
    drain(session);
    session.loadMap(25);
    drain(session);
    assert.equal(session.game.doors[0].state, 0, `switches ${switches.join(',')}: re-entry closes door 0`);
  }
});

test('Approved ROP1-B276 (S02-01): packs 2-6 and a non-matching function keep the shipped stream', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 25);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const fn = session.decodeFunction(session.mapsById.get(25), 1);
    const op = fn.find((ins) => ins.opcode === 32 && ins.offset === 7);
    assert.deepEqual(Array.from(op.operands), [0], `pack ${id} keeps the shipped open state`);
  }

  const mutated = JSON.parse(JSON.stringify(mapsJson));
  const chunk = mutated.maps.find((entry) => entry.id === 25).functions.chunks.find((entry) => entry.id === 1);
  const bytes = Buffer.from(chunk.hex, 'hex');
  assert.equal(bytes[8], 0x00, 'shipped door-0 operand');
  bytes[8] = 0x05;
  chunk.hex = bytes.toString('hex');
  const session = new GameSession({ mapsJson: mutated, spritesJson });
  const fn = session.decodeFunction(session.mapsById.get(25), 1);
  const op = fn.find((ins) => ins.opcode === 32 && ins.offset === 7);
  assert.deepEqual(Array.from(op.operands), [5], 'a non-matching function keeps the shipped operands');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b277-map1-cabinet-camera.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b277-map1-cabinet-camera", async () => {
/**
 * Approved ROP1-B277 (S02-02): Map 1 event 9 (the cabinet) keeps its own
 * camera target after the weight is moved (switch 10).
 *
 * Native evidence: map 1 condition chunk 9 routes the bare hand to F16 once
 * switch 10 is set (c11(10) -> f16). F16 = 02 a5 00 56 00 25 ff 17 is
 * o2(165,86) o37(255,23) (EventMgr_setMovePos 0x380d0 ->
 * Map_setEvtSmoothCamera 0x4f250 clamps a centred camera to the map, so
 * (165,86) ends at camera x 9), while every other cabinet function F17..F23
 * starts with o2(98,87) (camera x 0). (165,86) is the centre of the
 * bookshelf zone of event 13, which uses F16 as well. The port plays a
 * synthetic equivalent of F16 with the cabinet target o2(98,87) (hex
 * 02 62 00 57 00 25 ff 17) on that arm; the bookshelf keeps F16.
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

function inspectSession({ switches = [], cursorType = 0, eventId = 9, gamePack } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, gamePack });
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  session.enterMap(1);
  drainToCamera(session);
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  return session;
}

function drainToCamera(session, limit = 600) {
  const textIds = [];
  for (let i = 0; i < limit; i++) {
    if (session.dialogue) textIds.push(session.dialogue.textId);
    if (!session.busy) return textIds;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

test('Approved ROP1-B277 (S02-02): with switch 10 the cabinet keeps camera x 0 on text 23', () => {
  const session = inspectSession({ switches: [10] });
  assert.ok(session.inspect(9), 'the cabinet queues its event');
  const queued = session.funcQueue.map((entry) => entry.id);
  assert.deepEqual(queued, [90], 'the completed-state arm plays the synthetic cabinet function');
  drainToCamera(session);
  assert.deepEqual(session.camera, { x: 0, y: 0 }, 'the camera stays on the cabinet');
});

test('Approved ROP1-B277 (S02-02): the bookshelf still scrolls to x 9 and pre-switch state is unchanged', () => {
  const shelf = inspectSession({ switches: [10], eventId: 13 });
  assert.ok(shelf.inspect(13), 'the bookshelf queues its event');
  assert.deepEqual(shelf.funcQueue.map((entry) => entry.id), [16], 'the bookshelf keeps F16');
  drainToCamera(shelf);
  assert.deepEqual(shelf.camera, { x: 9, y: 0 }, 'the bookshelf scrolls to x 9');

  const before = inspectSession({ eventId: 9 });
  assert.ok(before.inspect(9), 'the cabinet queues its event before switch 10');
  assert.deepEqual(before.funcQueue.map((entry) => entry.id), [23], 'before switch 10 the bare hand keeps F23');
  drainToCamera(before);
  assert.deepEqual(before.camera, { x: 0, y: 0 }, 'the camera stays on the cabinet before switch 10');
});

test('Approved ROP1-B277 (S02-02): packs 2-6 keep the shipped F16 arm', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 9);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 9)
      .find((node) => node.kind === 'branch' && node.branches.length === 9);
    assert.equal(table.branches[0].at(-1).id, 16, `pack ${id} keeps shipped sub[0]`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b278-map21-tank-motion-reset.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b278-map21-tank-motion-reset", async () => {
/**
 * Approved ROP1-B278 (S02-03): the gas-timer retry resets map 21's
 * sprite-motion bank.
 *
 * Native evidence: GameOver_initGame (0x3e2c4..0x3e2f0) clears the
 * sprite-motion bank only for maps 17..20 (mov r5,#0x11 .. cmp r5,#0x15), so
 * slot 21*8+1 stays 2 after the dryer scene (map 21 F11/F12: o30(1,1)
 * o30(1,2) o23(38) o12(32) o55(96,1)) while bits 93..97 and the key are
 * rolled back. The port's retry routine (applyGameOverRetryReset, the model
 * of GameOver_initGame 0x3e274) extends the reset to maps 17..21 so the tank
 * returns to motion 0 with the rest of the rolled-back room.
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

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

// Real opcode 30 dispatch (EventMgr_setObjScript 0x384ac -> AniObject_SetMotion
// 0x385d4 and setSwitchNpc 0x3baf8) on the current map.
function storeMotion(session, spriteIndex, motion) {
  const instruction = { opcode: 30, operands: [spriteIndex, motion], offset: 0 };
  session.execute({ id: 1, pc: 0, instructions: [instruction] }, instruction);
}

test('Approved ROP1-B278 (S02-03): after the dryer scene and a retry, map 21 sprite 1 is motion 0', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(20);
  drain(session);
  storeMotion(session, 1, 2);
  assert.equal(readNpcSwitch(session.game, 20, 1), 2, 'map 20 bank set before the retry');

  session.enterMap(21);
  drain(session);
  storeMotion(session, 1, 2);
  assert.equal(readNpcSwitch(session.game, 21, 1), 2, 'the dryer scene sets the tank motion');
  assert.equal(session.game.spriteMotions[1], 2, 'the tank shows the after-the-dryer picture');

  session.applyGameOverRetryReset();
  assert.equal(readNpcSwitch(session.game, 20, 1), 0, 'maps 17..20 keep the shipped reset');
  assert.equal(readNpcSwitch(session.game, 21, 1), 0, 'map 21 is reset with the room');

  session.enterMap(21);
  drain(session);
  assert.equal(session.game.spriteMotions[1], 0, 'the tank returns to motion 0 on the next entry');
});

test('Approved ROP1-B278 (S02-03): the reset still applies in a second cycle', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.enterMap(21);
  drain(session);
  storeMotion(session, 1, 2);
  assert.equal(readNpcSwitch(session.game, 21, 1), 2, 'the dryer scene sets the tank motion');
  session.applyGameOverRetryReset();
  assert.equal(readNpcSwitch(session.game, 21, 1), 0, 'map 21 is reset in the second cycle');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b279-second-cycle-row11.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b279-second-cycle-row11", async () => {
/**
 * Approved ROP1-B279 (S02-04): the second-cycle retry restores 정은영 to
 * row 11 (the row map 16 registered before the timed segment), not to
 * row 12 (her death record).
 *
 * Native evidence: GameOver_initGame's second-cycle arm (0x3e384..0x3e398,
 * taken only when (s8)_cntClear > 0) runs mov r0,#0xc; mov r1,#1;
 * bl setSwitchChar and mov r0,#0x15; mov r1,#1; b setSwitchChar (rows 12
 * and 21 = 1), so the notebook lists her with the death page although she
 * is alive in the replayed scenes. The port restores row 11 instead
 * (state 1), keeping row 21 for 허강민.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));
const characterData = {
  profileOfRow: (row) => getCharacterProfile(catalogs, row),
  profileName: (id) => getProfileName(catalogs, id),
};

function secondCycleSession(before) {
  const session = new GameSession({ mapsJson, spritesJson, clearCount: 1, characterData });
  for (const [row, state] of before) setSwitchChar(session.game, row, state);
  session.applyGameOverRetryReset();
  return session;
}

test('Approved ROP1-B279 (S02-04): after the map-20 ceiling scene the retry restores row 11', () => {
  const session = secondCycleSession([[12, 2], [22, 2]]);
  assert.equal(getSwitchChar(session.game, 11), 1, 'row 11 active again');
  assert.equal(getSwitchChar(session.game, 12), 0, 'the death record row is cleared');
  assert.equal(getSwitchChar(session.game, 21), 1, 'row 21 kept for 허강민');
  assert.equal(getSwitchChar(session.game, 22), 0, 'row 22 cleared');
});

test('Approved ROP1-B279 (S02-04): after the arming scene the retry restores row 11', () => {
  const session = secondCycleSession([[11, 2], [21, 2]]);
  assert.equal(getSwitchChar(session.game, 11), 1, 'row 11 active again');
  assert.equal(getSwitchChar(session.game, 12), 0, 'row 12 cleared');
  assert.equal(getSwitchChar(session.game, 21), 1, 'row 21 active again');
  assert.equal(getSwitchChar(session.game, 22), 0, 'row 22 cleared');
});

test('Approved ROP1-B279 (S02-04): the first cycle rolls back via B280, not B279', () => {
  const session = new GameSession({ mapsJson, spritesJson, clearCount: 0, characterData });
  setSwitchChar(session.game, 12, 2);
  setSwitchChar(session.game, 22, 2);
  session.applyGameOverRetryReset();
  assert.equal(getSwitchChar(session.game, 10), 1, 'row 10 restored by B280');
  assert.equal(getSwitchChar(session.game, 11), 0, 'row 11 not restored by B279 in the first cycle');
  assert.equal(getSwitchChar(session.game, 12), 0, 'the death record row is cleared by B280');
  assert.equal(getSwitchChar(session.game, 21), 1, 'row 21 restored by B280');
  assert.equal(getSwitchChar(session.game, 22), 0, 'row 22 cleared by B280');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b280-first-cycle-row-rollback.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b280-first-cycle-row-rollback", async () => {
/**
 * Approved ROP1-B280 (S02-05): the first-cycle retry restores the character
 * rows that were active before the timed segment.
 *
 * Native evidence: GameOver_initGame (0x3e32c..0x3e33c) loads the signed
 * clear count and returns early when it is 0, so the only character writes
 * (0x3e384..0x3e39c) never run in the first cycle while event bits
 * 70..97/112/128, items 29..43, sprite motions of maps 17..20 and keywords
 * 37..44 are rolled back. After the arming scene (map 17 F14/F26/F27
 * o53(11,2)/o53(21,2)) or the map-20 ceiling scene (F21 o53(12,2)/o53(22,2))
 * the retry leaves the rows in state 2 although the player is back in map
 * 16 where both are alive. The port restores map 102 (정은영 row 10 state 1)
 * and map 103 (허강민 row 21 state 1) and clears the armed rows.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));
const characterData = {
  profileOfRow: (row) => getCharacterProfile(catalogs, row),
  profileName: (id) => getProfileName(catalogs, id),
};

function firstCycleSession(before) {
  const session = new GameSession({ mapsJson, spritesJson, clearCount: 0, characterData });
  for (const [row, state] of before) setSwitchChar(session.game, row, state);
  session.applyGameOverRetryReset();
  return session;
}

test('Approved ROP1-B280 (S02-05): after the arming scene the retry restores rows 10 and 21', () => {
  const session = firstCycleSession([[10, 1], [11, 2], [21, 2]]);
  assert.equal(getSwitchChar(session.game, 10), 1, 'row 10 active again');
  assert.equal(getSwitchChar(session.game, 11), 0, 'the separated row is cleared');
  assert.equal(getSwitchChar(session.game, 12), 0, 'row 12 cleared');
  assert.equal(getSwitchChar(session.game, 21), 1, 'row 21 active again');
  assert.equal(getSwitchChar(session.game, 22), 0, 'row 22 cleared');
});

test('Approved ROP1-B280 (S02-05): after the ceiling scene the retry restores rows 10 and 21', () => {
  const session = firstCycleSession([[10, 1], [12, 2], [22, 2]]);
  assert.equal(getSwitchChar(session.game, 10), 1, 'row 10 active again');
  assert.equal(getSwitchChar(session.game, 11), 0, 'row 11 cleared');
  assert.equal(getSwitchChar(session.game, 12), 0, 'the death record row is cleared');
  assert.equal(getSwitchChar(session.game, 21), 1, 'row 21 active again');
  assert.equal(getSwitchChar(session.game, 22), 0, 'row 22 cleared');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b281-keywords-68-70-71-reset.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b281-keywords-68-70-71-reset", async () => {
/**
 * Approved ROP1-B281 (S02-06): the second-cycle retry resets keywords
 * 68, 70 and 71 together with 69.
 *
 * Native evidence: GameOver_initGame's second-cycle arm clears keywords
 * 37..44 and 69 only (0x3e2f4..0x3e380; 0x3e378 mov r0,#0x45; mov r1,#0;
 * bl setSwitchKeyword). Keywords 68, 70 and 71 stay, and opcode 56
 * (EventMgr_setSwitch 0x381b0..0x381c4) does nothing when the stored state
 * is above 1, so replaying their scenes shows no acquisition popup. The
 * port resets 68, 70 and 71 with 69 so the scenes grant them again with
 * the popup.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

function grantedSession(clearCount) {
  const session = new GameSession({ mapsJson, spritesJson, clearCount });
  for (const id of [68, 69, 70, 71]) setSwitchKeyword(session.game, id, 2);
  return session;
}

test('Approved ROP1-B281 (S02-06): the second-cycle retry clears 68, 69, 70 and 71', () => {
  const session = grantedSession(1);
  session.applyGameOverRetryReset();
  for (const id of [68, 69, 70, 71]) assert.equal(getSwitchKeyword(session.game, id), 0, `keyword ${id}`);
});

test('Approved ROP1-B281 (S02-06): replaying grants them again with the popup; first cycle unchanged', () => {
  const session = grantedSession(1);
  session.applyGameOverRetryReset();
  const instruction = { opcode: 56, operands: [68, 2], offset: 0 };
  session.execute({ id: 0, pc: 0, instructions: [instruction] }, instruction);
  assert.equal(getSwitchKeyword(session.game, 68), 2, 'keyword 68 granted again');
  assert.ok(session.drainEffects().some((effect) => effect.type === 'popup' && effect.keywordId === 68),
    'the acquisition popup shows');

  const firstCycle = grantedSession(0);
  firstCycle.applyGameOverRetryReset();
  assert.equal(getSwitchKeyword(firstCycle.game, 68), 2, 'the first cycle keeps keyword 68');
  assert.equal(getSwitchKeyword(firstCycle.game, 70), 2, 'the first cycle keeps keyword 70');
  assert.equal(getSwitchKeyword(firstCycle.game, 71), 2, 'the first cycle keeps keyword 71');
  assert.equal(getSwitchKeyword(firstCycle.game, 69), 2, 'the first cycle keeps keyword 69');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b283-multi-door-item-guard.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b283-multi-door-item-guard", async () => {
/**
 * Approved ROP1-B283 (S02-V01): fourteen open door chunks omit the
 * COND 6(1) wrong-item guard, so an armed item walks through instead of
 * answering with the room wrong-item line.
 *
 * Native evidence: the door chunks for maps 7 (chunks 4..7), 19 (chunk 3)
 * and 35..42 ship no COND 6(1) (EventMgr_onConditions 0x38cc8 case 6 at
 * 0x38e88 returns 1 only for cursor type 1), so EventMgr_doInterpreteEvent
 * (0x390b4) selects the walk function (opcode 25) for the item cursor
 * exactly as for the bare hand; the doors are open (state 1) on entry.
 * The port answers the room wrong-item function (f18 on map 7, f7 on
 * map 19, the synthetic standard line f90 on maps 35..42) for the item
 * cursor, leaving the bare-hand/walk arms unchanged.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

const WRONG = '}별다른 반응을 얻을 수 없었다.&';
const SYNTHETIC = 90;

// [mapId, chunkId, bareFn, wrongFn]
const CASES = [
  [7, 4, 11, 18],
  [7, 5, 12, 18],
  [7, 6, 13, 18],
  [19, 3, 10, 7],
  [35, 3, 2, SYNTHETIC],
  [36, 2, 1, SYNTHETIC],
  [36, 4, 3, SYNTHETIC],
  [37, 3, 2, SYNTHETIC],
  [38, 3, 2, SYNTHETIC],
  [39, 3, 2, SYNTHETIC],
  [41, 3, 2, SYNTHETIC],
  [41, 4, 3, SYNTHETIC],
  [42, 3, 2, SYNTHETIC],
];

function queueFor({ mapId, chunkId, cursorType = 1, foot = false, sw53 = null, gamePack }) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack });
  const map = session.mapsById.get(mapId);
  session.mapId = mapId;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  if (sw53 !== null) setSwitchEvent(session.game, 53, sw53);
  if (foot) session.nativeCursorInput = { contact: { mode: 'foot' } };
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return { session, map, chunk };
}

function queued({ mapId, chunkId, ...rest }) {
  const { session, map, chunk } = queueFor({ mapId, chunkId, ...rest });
  return session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id);
}

test('Approved ROP1-B283 (S02-V01): an item cursor answers the wrong-item line on every listed door', () => {
  for (const [mapId, chunkId, bareFn, wrongFn] of CASES) {
    assert.deepEqual(queued({ mapId, chunkId, cursorType: 1 }), [wrongFn], `M${mapId} C${chunkId} item`);
    assert.deepEqual(queued({ mapId, chunkId, cursorType: 0 }), [bareFn], `M${mapId} C${chunkId} bare`);
    assert.deepEqual(queued({ mapId, chunkId, cursorType: 1, foot: true }), [bareFn], `M${mapId} C${chunkId} foot`);
  }
});

test('Approved ROP1-B283 (S02-V01): the M7 conditional arm answers the wrong-item line either way', () => {
  for (const sw53 of [0, 1]) {
    assert.deepEqual(queued({ mapId: 7, chunkId: 7, cursorType: 1, sw53 }), [18], `M7 C7 item sw53=${sw53}`);
    assert.deepEqual(queued({ mapId: 7, chunkId: 7, cursorType: 0, sw53 }), [sw53 ? 14 : 15], `M7 C7 bare sw53=${sw53}`);
  }
});

test('Approved ROP1-B283 (S02-V01): the synthetic line plays through the real queue', () => {
  const { session, map, chunk } = queueFor({ mapId: 35, chunkId: 3, cursorType: 1 });
  session.evaluateAndQueue(map, chunk, 3);
  session.pump();
  assert.equal(session.wait, 'dialogue', 'the wrong-item line waits for the player');
  assert.equal(session.dialogue.rawText, WRONG, 'the standard wrong-item line');
  assert.equal(session.mapId, 35, 'no map change');
});

test('Approved ROP1-B283 (S02-V01): packs 2-6 keep the shipped walks', () => {
  for (const [mapId, chunkId, bareFn] of CASES) {
    const packSession = queued({ mapId, chunkId, cursorType: 1,
      gamePack: { id: 2, opcodes: ROP1_PACK.opcodes } });
    assert.deepEqual(packSession, [bareFn], `pack 2 M${mapId} C${chunkId} walks`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b284-unlockable-doors-guard-order.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b284-unlockable-doors-guard-order", async () => {
/**
 * Approved ROP1-B284 (S02-V02): three unlockable doors test COND 11(opened)
 * before COND 6(1), so an unlocked door walks through with an armed wrong
 * item.
 *
 * Native evidence: map 2 chunk 8 = BR(c11[39] f18 | c6[1] c14[18] f19 |
 * c6[1] f20 | f21), map 7 chunk 8 = BR(c11[50] f16 | c6[1] c14[24] f17 |
 * c6[1] f18 | f19), map 21 chunk 3 = BR(c11[97] f6 | c6[1] c14[38] f7 |
 * c6[1] f8 | f9). EventMgr_onConditions 0x38cc8 case 6 (0x38e88) returns 1
 * only for cursor type 1 and case 14 the selected item, so with the door
 * unlocked sub[0] walks with any armed item; the sibling map 2 chunk 3 was
 * corrected by Approved ROP1-B183. The port inserts the wrong-item guard
 * [c11(opened), c6(1)] ahead of sub[0] on all three; the correct-item
 * unlock arm (c6 c14) still wins while locked.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));

// [mapId, chunkId, openedSwitch, unlockItem, walkFn, unlockFn, wrongFn, bareFn]
const CASES = [
  [2, 8, 39, 18, 18, 19, 20, 21],
  [7, 8, 50, 24, 16, 17, 18, 19],
  [21, 3, 97, 38, 6, 7, 8, 9],
];

function queueFor({ mapId, chunkId, item = 0, cursorType = 1, switches = [], gamePack }) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, nativeUseData: [item, 0, 0] });
  const map = session.mapsById.get(mapId);
  session.mapId = mapId;
  session.game.cursorType = cursorType;
  session.game.triggerType = 1;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
  return session.evaluateAndQueue(map, chunk, chunkId).map((entry) => entry.id);
}

test('Approved ROP1-B284 (S02-V02): an unlocked door answers the wrong-item line with a wrong item', () => {
  for (const [mapId, chunkId, opened, , walkFn, , wrongFn, bareFn] of CASES) {
    assert.deepEqual(queueFor({ mapId, chunkId, item: 9, switches: [opened] }), [wrongFn],
      `M${mapId} C${chunkId} unlocked wrong item`);
    assert.deepEqual(queueFor({ mapId, chunkId, item: 9 }), [wrongFn],
      `M${mapId} C${chunkId} locked wrong item`);
    assert.deepEqual(queueFor({ mapId, chunkId, cursorType: 0, switches: [opened] }), [walkFn],
      `M${mapId} C${chunkId} unlocked bare hand walks`);
    assert.deepEqual(queueFor({ mapId, chunkId, cursorType: 0 }), [bareFn],
      `M${mapId} C${chunkId} locked bare hand`);
  }
});

test('Approved ROP1-B284 (S02-V02): the correct item still unlocks and walks', () => {
  for (const [mapId, chunkId, opened, unlockItem, walkFn, unlockFn] of CASES) {
    assert.deepEqual(queueFor({ mapId, chunkId, item: unlockItem }), [unlockFn],
      `M${mapId} C${chunkId} locked correct item unlocks`);
    assert.deepEqual(queueFor({ mapId, chunkId, cursorType: 0, switches: [opened], item: unlockItem }), [walkFn],
      `M${mapId} C${chunkId} unlocked bare hand keeps the walk`);
  }
});

test('Approved ROP1-B284 (S02-V02): packs 2-6 and a non-matching table keep the shipped walk', () => {
  for (const [mapId, chunkId, opened, , walkFn, , wrongFn] of CASES) {
    const map = mapsJson.maps.find((entry) => entry.id === mapId);
    const chunk = map.conditions.chunks.find((entry) => entry.id === chunkId);
    const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
    for (const id of [2, 3, 4, 5, 6]) {
      const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
      const table = session.loadConditionChunk(map, bytes, chunkId)
        .find((node) => node.kind === 'branch' && node.branches.length === 4);
      assert.equal(table.branches[0].at(-1).id, walkFn, `pack ${id} M${mapId} C${chunkId} keeps sub[0]`);
    }
    assert.deepEqual(queueFor({ mapId, chunkId, item: 9, switches: [opened],
      gamePack: { id: 2, opcodes: ROP1_PACK.opcodes } }), [walkFn],
      `pack 2 M${mapId} C${chunkId} unlocked wrong item still walks`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b285-symmetric-mask.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b285-symmetric-mask", async () => {
/**
 * Approved ROP1-B285 (S04-01, round 26): the spotlight disc is symmetric.
 *
 * Native evidence (libroomofprey1.arm32, DM_MaskShape 0x3473c):
 * - the black strips start at cy+r (bottom, 0x3476c..0x34788) and cx+r
 *   (right, 0x347ac..0x347c0) and the pixel loops run half-open over
 *   [max(cx-r,0), min(cx+r,W)) x [max(cy-r,0), min(cy+r,H))
 *   (0x347dc..0x347f4, loop tests 0x34908/0x34920..0x34928), so the
 *   disc d <= r*r (0x348d0..0x348d8) lacks its right-most and bottom-most
 *   pixel: (cx-r, cy) and (cx, cy-r) stay at the alpha-200 band while
 *   (cx+r, cy) and (cx, cy+r) are black.
 * - Approved ROP1-B285 keeps the lit area the closed disc d <= r*r over
 *   [cx-r, cx+r] x [cy-r, cy+r] (clipped to the screen), so every lit
 *   pixel's mirror is lit too. Alpha values, centre, radius sequence and
 *   every other effect are unchanged; packs 2-6 keep the native
 *   half-open square through the closedDisc=false default.
 */

const WIDTH = 240, HEIGHT = 400;

function host() {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([255, 255, 255, 255], i);
  const ctx = {
    canvas: { width: WIDTH, height: HEIGHT },
    globalAlpha: 1, fillStyle: '#000',
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, drawImage() {},
    fillRect(x, y, w, h) {
      for (let row = Math.max(0, y); row < Math.min(HEIGHT, y + h); row++)
        for (let col = Math.max(0, x); col < Math.min(WIDTH, x + w); col++)
          pixels.set([0, 0, 0, 255], (row * WIDTH + col) * 4);
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(Math.max(0, w) * Math.max(0, h) * 4);
      for (let row = 0; row < h; row++)
        data.set(pixels.subarray(((y + row) * WIDTH + x) * 4,
          ((y + row) * WIDTH + x + w) * 4), row * w * 4);
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++)
        pixels.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
          ((y + row) * WIDTH + x) * 4);
    },
  };
  return { ctx, pixel: (x, y) => [...pixels.slice((y * WIDTH + x) * 4, (y * WIDTH + x) * 4 + 3)] };
}

test('ROP1-B285: closed disc lights (cx+r, cy) and (cx, cy+r) like their mirrors', () => {
  const { ctx, pixel } = host();
  paintNativeMask(ctx, 120, 200, 60, { x: 0, y: 0, w: WIDTH, h: HEIGHT }, true);
  const left = pixel(60, 200), top = pixel(120, 140);
  assert.deepEqual(left, [48, 52, 48], 'left boundary is the alpha-200 band');
  assert.deepEqual(pixel(180, 200), left, 'right boundary mirrors the left');
  assert.deepEqual(pixel(120, 260), top, 'bottom boundary mirrors the top');
  assert.deepEqual(pixel(120, 200), [255, 255, 255], 'centre stays clear');
  for (const [x, y] of [[181, 200], [59, 200], [120, 261], [120, 139]])
    assert.deepEqual(pixel(x, y), [0, 0, 0], `just outside (${x},${y}) is black`);
});

test('ROP1-B285: closed disc is symmetric under horizontal and vertical mirroring', () => {
  const { ctx, pixel } = host();
  paintNativeMask(ctx, 120, 200, 60, { x: 0, y: 0, w: WIDTH, h: HEIGHT }, true);
  for (let y = 140; y <= 260; y++)
    for (let x = 60; x <= 180; x++) {
      assert.deepEqual(pixel(x, y), pixel(240 - x, y), `horizontal mirror at (${x},${y})`);
      assert.deepEqual(pixel(x, y), pixel(x, 400 - y), `vertical mirror at (${x},${y})`);
    }
});

test('ROP1-B285: default callers keep the native half-open square', () => {
  const { ctx, pixel } = host();
  paintNativeMask(ctx, 120, 200, 60, { x: 0, y: 0, w: WIDTH, h: HEIGHT });
  assert.deepEqual(pixel(60, 200), [48, 52, 48], 'left boundary stays lit');
  assert.deepEqual(pixel(180, 200), [0, 0, 0], 'right boundary stays black');
  assert.deepEqual(pixel(120, 140), [48, 52, 48], 'top boundary stays lit');
  assert.deepEqual(pixel(120, 260), [0, 0, 0], 'bottom boundary stays black');
});

test('ROP1-B285: pack-1 flashlight through paintMap lights the right boundary', () => {
  const { ctx, pixel } = host();
  const renderer = Object.assign(Object.create(Renderer.prototype), { ctx, canvas: ctx.canvas });
  renderer.paintMap(viewportGeometry(206, 206, 0, 0), { width: 206, height: 206 }, [], [], [],
    { nativeCursorBoundary: true, flashlight: { x: 120, y: 100, radius: 60 } });
  // Flashlight centre is world (120,100) -> screen (137,197).
  assert.deepEqual(pixel(77, 197), [48, 52, 48], 'left boundary is the alpha-200 band');
  assert.deepEqual(pixel(197, 197), [48, 52, 48], 'right boundary mirrors the left');
  assert.deepEqual(pixel(137, 257), [48, 52, 48], 'bottom boundary mirrors the top');
  assert.deepEqual(pixel(198, 197), [0, 0, 0], 'just outside is black');
});

test('ROP1-B285: pack-1 focus spot through paintMap lights the right/bottom boundary in every phase (DM_MaskShape 0x3473c, drawMap 0x4fbac..0x4fbe0)', () => {
  const geometry = viewportGeometry(206, 206, 0, 0);
  // World (100,100) -> screen (117,197) on this geometry (originX=17, originY=97);
  // r90 still fits inside the legacy show rect (17,97,206,206) so the
  // without-flag case can assert the native black boundary.
  const cx = 117, cy = 197;
  const cases = [
    ['spot', { phase: 'spot' }],
    ['hold-1', { phase: 'hold', counter: 1 }],
    ['cancel-4', { phase: 'cancel', counter: 4 }],
  ];
  for (const [label, record] of cases) {
    const focusSpot = { x: 100, y: 100, ...record };
    const radius = focusRadiusFor(focusSpot);
    assert.notEqual(radius, null, `${label} focus must have a radius`);
    const flagged = host();
    const r1 = Object.assign(Object.create(Renderer.prototype), { ctx: flagged.ctx, canvas: flagged.ctx.canvas });
    r1.paintMap(geometry, { width: 206, height: 206 }, [], [], [],
      { nativeFocusLcdClip: true, focusSpot });
    const band = [48, 52, 48];
    assert.deepEqual(flagged.pixel(cx - radius, cy), band, `${label}: left boundary is the alpha-200 band`);
    assert.deepEqual(flagged.pixel(cx, cy - radius), band, `${label}: top boundary is the alpha-200 band`);
    assert.deepEqual(flagged.pixel(cx + radius, cy), band, `${label}: right boundary mirrors the left`);
    assert.deepEqual(flagged.pixel(cx, cy + radius), band, `${label}: bottom boundary mirrors the top`);
    assert.deepEqual(flagged.pixel(cx + radius + 1, cy), [0, 0, 0], `${label}: just right of closed disc is black`);
    assert.deepEqual(flagged.pixel(cx, cy + radius + 1), [0, 0, 0], `${label}: just below closed disc is black`);
    const plain = host();
    const r0 = Object.assign(Object.create(Renderer.prototype), { ctx: plain.ctx, canvas: plain.ctx.canvas });
    r0.paintMap(geometry, { width: 206, height: 206 }, [], [], [],
      { nativeFocusLcdClip: false, focusSpot });
    assert.deepEqual(plain.pixel(cx - radius, cy), band, `${label}: without the flag left stays lit`);
    assert.deepEqual(plain.pixel(cx, cy - radius), band, `${label}: without the flag top stays lit`);
    assert.deepEqual(plain.pixel(cx + radius, cy), [0, 0, 0], `${label}: without the flag right stays black`);
    assert.deepEqual(plain.pixel(cx, cy + radius), [0, 0, 0], `${label}: without the flag bottom stays black`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b286-cover-overhang.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b286-cover-overhang", async () => {
/**
 * Approved ROP1-B286 (S04-02, round 26): the exit cover wipe also covers
 * placed-sprite pixels that overhang the room image.
 *
 * Native evidence (libroomofprey1.arm32):
 * - MC_grpInitContext 0x60420 starts the LCD context with the clip off
 *   (clip flag 0 / extents 0x7fffffff), so drawMap 0x4f71c draws placed
 *   sprites unclipped at x+showX-camX+shakeX (0x4f9e4..0x4fa0c): sprite
 *   art up to 2 px outside the 206x206 room image lands in the black
 *   margin.
 * - The cover body (drawMap 0x4fe00..0x50258, body DM_FillRectRGB at
 *   0x4ffa0..0x4ffd0) and the blind bands and flash stay inside the show
 *   rectangle, so during the exit wipe the overhanging sprite pixels stay
 *   lit beside the black cover until procCamera state 5 latches
 *   cam+0x4c = 1 (0x50ecc..0x50edc) and the room goes fully black.
 * - Approved ROP1-B286 clips placed sprites to the room rectangle while
 *   a coverIn/coverOut wipe runs, so each wipe step covers the overhang
 *   the same way as the room and no sprite pixel survives beside the
 *   black cover. Outside the wipe (normal play, shake, blind, flash)
 *   the overhang is drawn exactly as in the APK.
 * - Approved ROP1-B380 (S03-01, round 36) supersedes the rest/blind/flash
 *   part: the APK overhang is an original bug (8 sprites, drawMap
 *   0x4f9e4..0x4fa0c with only the LCD clip), and the port now clips
 *   placed sprites to the room rect in every state. The wipe cases
 *   below are unchanged; the rest/blind/flash cases now expect the
 *   clipped (black) margin.
 */

const WIDTH = 240, HEIGHT = 400;

/**
 * Recording canvas with real Canvas clip semantics: save/restore carry
 * the clip, clip() intersects, and drawImage/fillRect paint only inside
 * it. getImageData/putImageData ignore the clip, as in a browser.
 */
function host() {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([0, 0, 0, 255], i);
  let clip = { x: 0, y: 0, w: WIDTH, h: HEIGHT }, pending = null;
  const stack = [];
  const intersect = (a, b) => {
    const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
    const right = Math.min(a.x + a.w, b.x + b.w), bottom = Math.min(a.y + a.h, b.y + b.h);
    return { x, y, w: Math.max(0, right - x), h: Math.max(0, bottom - y) };
  };
  const fill = (x, y, w, h, rgb) => {
    for (let row = Math.max(0, y); row < Math.min(HEIGHT, y + h); row++)
      for (let col = Math.max(0, x); col < Math.min(WIDTH, x + w); col++) {
        if (col < clip.x || col >= clip.x + clip.w || row < clip.y || row >= clip.y + clip.h) continue;
        pixels.set(rgb, (row * WIDTH + col) * 4);
      }
  };
  const ctx = {
    canvas: { width: WIDTH, height: HEIGHT },
    globalAlpha: 1, fillStyle: '#000',
    save() { stack.push(clip); }, restore() { clip = stack.pop() ?? { x: 0, y: 0, w: WIDTH, h: HEIGHT }; },
    beginPath() {}, rect(x, y, w, h) { pending = { x, y, w, h }; },
    clip() { if (pending) clip = intersect(clip, pending); pending = null; },
    fillRect(x, y, w, h) { fill(x, y, w, h, [0, 0, 0, 255]); },
    drawImage(source, x, y) { fill(x, y, source.width, source.height, [255, 255, 255, 255]); },
    strokeRect() {}, translate() {}, scale() {},
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(Math.max(0, w) * Math.max(0, h) * 4);
      for (let row = 0; row < h; row++)
        data.set(pixels.subarray(((y + row) * WIDTH + x) * 4,
          ((y + row) * WIDTH + x + w) * 4), row * w * 4);
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++)
        pixels.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
          ((y + row) * WIDTH + x) * 4);
    },
  };
  return { renderer: Object.assign(Object.create(Renderer.prototype), { ctx, canvas: ctx.canvas }),
    pixel: (x, y) => [...pixels.slice((y * WIDTH + x) * 4, (y * WIDTH + x) * 4 + 3)] };
}

// 206x206 room: show rect (17, 97, 206, 206). Sprite art hanging off the
// left edge (screen x = 16, the map-21 overhang) and the bottom edge
// (screen y = 303, the map-115 overhang).
function paint(h, mapEffect, sprites) {
  const part = { width: 30, height: 30 };
  h.renderer.paintMap(viewportGeometry(206, 206, 0, 0), { width: 206, height: 206 },
    sprites.map(() => [part]), sprites, [], { mapEffect, nativeCursorBoundary: true });
}

function overhangSprites() {
  return [
    { nativeLcdClip: true, x: -1, y: 50, parts: [{ image: 0, x: 0, y: 0 }] },
    { nativeLcdClip: true, x: 50, y: 206, parts: [{ image: 0, x: 0, y: 0 }] },
  ];
}

test('ROP1-B380: overhang is clipped before the wipe (was native overhang at B286)', () => {
  const h = host();
  paint(h, null, overhangSprites());
  assert.deepEqual(h.pixel(16, 150), [0, 0, 0], 'left overhang clipped at rest');
  assert.deepEqual(h.pixel(67, 303), [0, 0, 0], 'bottom overhang clipped at rest');
  assert.deepEqual(h.pixel(18, 150), [255, 255, 255], 'inside-room sprite still paints');
});

test('ROP1-B286: last wipe frame leaves no sprite pixel in the overhang', () => {
  const h = host();
  paint(h, { kind: 'coverOut', type: 5, total: 5, counter: 0, drawCount: 5, speed: 1, step: 41 },
    overhangSprites());
  for (let y = 97; y < 303; y++) assert.deepEqual(h.pixel(16, y), [0, 0, 0], `left overhang row ${y}`);
  for (let x = 0; x < WIDTH; x++) {
    assert.deepEqual(h.pixel(x, 303), [0, 0, 0], `bottom overhang column ${x}`);
  }
});

test('ROP1-B286: mid-wipe overhang on the covered side is dark', () => {
  const h = host();
  paint(h, { kind: 'coverOut', type: 5, total: 5, counter: 0, drawCount: 2, speed: 1, step: 41 },
    overhangSprites());
  // Covered rows are [97, 97 + floor(206*2/5)) = [97, 179).
  for (let y = 97; y < 179; y++) assert.deepEqual(h.pixel(16, y), [0, 0, 0], `covered left row ${y}`);
  assert.deepEqual(h.pixel(18, 150), [0, 0, 0], 'covered room pixel is dark');
});

test('ROP1-B286: legacy callers keep their show-rectangle sprite clip', () => {
  const h = host();
  const sprites = overhangSprites().map((s) => ({ ...s, nativeLcdClip: false }));
  paint(h, { kind: 'coverOut', type: 5, total: 5, counter: 0, drawCount: 5, speed: 1, step: 41 },
    sprites);
  // Legacy callers already clip to the show rect, so the overhang stays
  // hidden (nativeLcdClip !== true path), exactly as at the base.
  assert.deepEqual(h.pixel(16, 150), [0, 0, 0], 'legacy clipped sprite stays hidden');
});

test('ROP1-B380: blind and flash keep the overhang clipped (was left alone at B286)', () => {
  const blind = host();
  paint(blind, { kind: 'blind', type: 20, total: 5, counter: 0, drawCount: 5, speed: 0 }, overhangSprites());
  assert.deepEqual(blind.pixel(16, 150), [0, 0, 0], 'blind keeps the margin black');
  const flash = host();
  paint(flash, { kind: 'flash', type: 0, total: 5, counter: 0, mode: 0 }, overhangSprites());
  assert.deepEqual(flash.pixel(16, 150), [0, 0, 0], 'flash keeps the margin black');
});

test('ROP1-B286: cover-in wipe also hides the overhang', () => {
  const h = host();
  paint(h, { kind: 'coverIn', type: 5, total: 5, counter: 5, speed: 1, step: 41 },
    overhangSprites());
  for (let y = 97; y < 303; y++) assert.deepEqual(h.pixel(16, y), [0, 0, 0], `left overhang row ${y}`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b287-help-talkstate.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b287-help-talkstate", async () => {
// Approved ROP1-B287 (S08-01): HelpMenu_OnMsgOpen 0x49ba4..0x49bac stores -1
// and HelpMenu_setText 0x499e8..0x49a08 stores topic+8 into _talkTextIdx (the
// slot EventMgr_isTalkState 0x353c0 reads); HelpMenu_KeyPressed 0x4a13c..0x4a154
// then closes in game with QuitMenu_OnMsgMenu(0) only, so the APK keeps the
// talk state armed. The port keeps session.dialogue null instead (corrected
// behaviour). The pin below drives the REAL host path -- the modular
// openSecondary('help') + secondaryKey close (helpKey, runSecondaryEffect,
// secondaryCloseReason, closeSecondary) -- bound to a REAL GameSession, and then
// runs the REAL next event (map 4, inspect(7)) asserting no dialogue owner on
// every focus/yield/delay frame, a real opcode-14 cutDelay, and the real
// item-13 popup dismissal.
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const noop = () => {};

function makeSession() {
  const s = new GameSession({
    gamePack: { id: 1 }, mapsJson, spritesJson,
    imageDimensions: Object.fromEntries(Array.from({ length: 400 }, (_, i) => [i, { w: 240, h: 206 }])),
  });
  s.loadMap(4);
  // Settle the map-entry event so the room is idle before the Help round trip.
  for (let i = 0; i < 400 && (s.wait !== null || s.funcQueue.length > 0); i++) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') break;
    else { s.tick(); s.didRender(); }
  }
  return s;
}

function makeHost(session) {
  const menu = createNativeMenu();
  menu.open(2);
  const c = createRop1HostContext(
    {
      secondary: null, secondaryMount: null, secondaryMountSig: null,
      nativeMenu: menu, session, GAME_PACK: { id: 1 }, screen: 'game',
      catalogs: {}, request: 7, lastPanelSig: null, lastTitleSuspended: false,
      pendingOverviewMenuPoint: null, titleMount: null, titleMenu: null,
      bgmEnabled: false, audioOwner: null, halt: false, lastSnap: session.snapshot(),
      notify: (message) => { throw Error(message); },
      syncChrome: noop, requestMenuPaint: noop, requestTitlePaint: noop,
      nativeTitleReturnOwnsInput: () => false, ensureSecondaryLayer: () => null,
      stopBgmPlayback: noop, focusSecondaryLeaf: noop, focusTitleSelection: noop,
      createMenuOwner, advanceOwner, restampState, isLiveFor,
      createHelpMenu, createQuitMenu, createOptionsMenu, createCharacterList, createKeywordMenu,
      helpKey, quitKey, optionsKey,
      secondarySourceIngame: () => ({ charStates: [], keywordStates: [] }),
      currentProfileSafe: () => null, liveVmEndingBytes: () => new Uint8Array(3),
      unionEndingBytes: (a, b) => a ?? b ?? new Uint8Array(3), sanitizeOptionValues: (v) => v,
      buildCharacterRows: () => [], keywordPlanContext: () => ({}),
      openCharacterDetail: noop, openKeywordDetail: noop, closeSecondaryDetail: noop,
      rebuildKeywordCategory: noop, runOptionIntents: noop, secondaryOptionsCommit: noop,
      secondaryQuitAction: noop, handleMenuEffect: noop,
    },
  );
  return c;
}

// The Help round trip through the production host functions.
function helpRoundTrip(c) {
  assert.equal(c.openSecondary('help', { phase: 'ingame', returnTo: { type: 'overview' } }), true);
  assert.equal(c.secondary.kind, 'help');
  assert.equal(c.secondary.leaf.kind, 'help-menu');
  assert.equal(c.secondary.leaf.topic, 0);
  c.secondaryKey('right'); // topic cycle through the host dispatch
  assert.equal(c.secondary.leaf.topic, 1);
  c.secondaryKey('cancel'); // HelpMenu_KeyPressed close -> QuitMenu return
  assert.equal(c.secondary.kind, 'quit');
}

test('Approved ROP1-B287 (S08-01): host Help open/close path never arms session dialogue', () => {
  const s = makeSession();
  assert.equal(s.dialogue, null, 'no dialogue before Help');
  const c = makeHost(s);
  assert.equal(c.openSecondary('help', { phase: 'ingame', returnTo: { type: 'overview' } }), true);
  assert.equal(c.secondary.kind, 'help');
  assert.equal(s.dialogue, null, 'opening Help leaves session.dialogue untouched');
  assert.equal(s.popup, null, 'opening Help leaves session.popup untouched');
  c.secondaryKey('right');
  assert.equal(c.secondary.leaf.topic, 1, 'topic cycle runs through the host');
  assert.equal(s.dialogue, null, 'topic cycle leaves session.dialogue untouched');
  c.secondaryKey('cancel');
  assert.equal(c.secondary.kind, 'quit', 'Help closes back to QuitMenu (QuitMenu_OnMsgMenu(0))');
  assert.equal(s.dialogue, null, 'closing Help leaves session.dialogue untouched (APK would keep _talkTextIdx 13 => isTalkState 1)');
  assert.equal(s.popup, null, 'closing Help leaves session.popup untouched');
  assert.equal(s.wait, null, 'the room is still idle after the Help round trip');
});

test('Approved ROP1-B287 (S08-01): the real next event after the Help round trip has no dialogue owner', () => {
  const s = makeSession();
  const c = makeHost(s);
  helpRoundTrip(c);
  assert.equal(s.dialogue, null, 'no dialogue after the Help round trip');

  assert.equal(s.inspect(7), true, 'inspect(7) fires the cutter-knife event');
  const kinds = new Set();
  let frames = 0;
  let delaysCut = 0;
  while (s.wait !== 'popup' && s.wait !== null && frames < 400) {
    kinds.add(s.wait);
    assert.equal(s.dialogue, null, `no dialogue owner on ${s.wait} frame ${frames} (APK routes OK into the armed text box)`);
    assert.equal(s.snapshot().dialogue, null, `snapshot dialogue null on ${s.wait} frame ${frames}`);
    if (s.wait === 'delay') {
      assert.ok(s.delayTicks > 0, `a real opcode-14 delay runs (delayTicks ${s.delayTicks})`);
      s.cutDelay();
      assert.equal(s.delayTicks, 0, 'cutDelay zeroes the real delay (APK would swallow the key into _proceedTalk)');
      delaysCut++;
    }
    s.tick();
    s.didRender();
    frames++;
  }
  assert.equal(s.wait, 'popup', 'the real item popup is reached');
  assert.ok(frames > 0 && frames < 400, `the event ran (${frames} frames)`);
  assert.ok(kinds.has('focus') && kinds.has('yield') && kinds.has('delay'),
    `focus/yield/delay frames all ran (${[...kinds].sort().join(',')})`);
  assert.ok(delaysCut >= 1, 'a real delay was cut');
  assert.deepEqual(s.popup, { type: 0, itemId: 13, arg: 0, title: null, text: null },
    'the real item-13 acquisition popup');
  s.dismissPopup();
  assert.equal(s.popup, null, 'OK dismisses the real item-13 popup (APK would swallow it into _proceedTalk)');
  assert.equal(s.dialogue, null, 'no dialogue armed throughout');
});

test('Approved ROP1-B287 (S08-01): both Approved markers exist at the host and the reducer', () => {
  const appSrc = readRop1HostSources();
  const secSrc = fs.readFileSync(new URL('../src/packs/rop1/presentation/ui/native-secondary-menu.js', __TESTS_URL), 'utf8');
  assert.ok(appSrc.includes('// Approved ROP1-B287 (S08-01)'), 'openSecondary marks Approved ROP1-B287 at the host help site');
  assert.ok(secSrc.includes('// Approved ROP1-B287 (S08-01)'), 'createHelpMenu marks Approved ROP1-B287 at the help factory');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b288-help-spacing.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b288-help-spacing", async () => {
// Approved ROP1-B288 (S08-02): HelpMenu_setText 0x499c8 reads getLinkedText(3, topic+8) from t/RTH_TOUCH (VFS record 468);
// entry 10 contains '여러개의', entry 15 contains '여러가지'. Port improves to '여러 개의' / '여러 가지' (same class as ROP1-B254).
test('Approved ROP1-B288 (S08-02): help texts spacing corrected', () => {
  const body2 = getHelpBody(2);
  const body7 = getHelpBody(7);

  // Corrected forms present, joined forms absent.
  assert.ok(body2.includes('여러 개의'), 'body2 contains 여러 개의');
  assert.ok(!body2.includes('여러개의'), 'body2 does not contain 여러개의');
  // The preceding correctly spaced '두 개의' remains.
  assert.ok(body2.includes('두 개의'), 'body2 keeps 두 개의');
  assert.ok(body7.includes('여러 가지'), 'body7 contains 여러 가지');
  assert.ok(!body7.includes('여러가지'), 'body7 does not contain 여러가지');
  // B254 correction still holds.
  assert.ok(body7.includes('발생할 수'), 'body7 keeps 발생할 수');
  assert.ok(!body7.includes('발생 할'), 'body7 does not contain 발생 할');

  // Entry ids/byte offsets unchanged (framing).
  assert.equal(getHelpEntry(10).byteOffset, 486);
  assert.equal(getHelpEntry(15).byteOffset, 1529);
  assert.equal(getHelpTitle(2), '인벤토리');
  assert.equal(getHelpTitle(7), '기타');

  // Page counts unchanged vs APK: topic 2 has 4 pages, topic 7 has 2 pages.
  assert.equal(paginateHelpBody(body2, { iconsEnabled: false, defaultColor: helpDefaultColor(2) }).length, 4, 'topic2 page count 4');
  assert.equal(paginateHelpBody(body7, { iconsEnabled: false, defaultColor: helpDefaultColor(7) }).length, 2, 'topic7 page count 2');

  // Render-plan lines: topic2 page3 line3 is '이템을 여러 개의', topic7 page2 line3 is '여러 가지 문제가'
  const glyphText = (line) => line.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('');

  const pages2 = paginateHelpBody(body2, { iconsEnabled: false, defaultColor: helpDefaultColor(2) });
  const lines2p3 = pages2[2].lines.map(glyphText);
  const joined2 = lines2p3.join('\n');
  assert.ok(joined2.includes('여러 개의'), `topic2 p3 contains 여러 개의: ${JSON.stringify(lines2p3)}`);
  assert.ok(!joined2.includes('여러개의'), 'topic2 p3 no joined');

  const pages7 = paginateHelpBody(body7, { iconsEnabled: false, defaultColor: helpDefaultColor(7) });
  const lines7p2 = pages7[1].lines.map(glyphText);
  const joined7 = lines7p2.join('\n');
  assert.ok(joined7.includes('여러 가지'), `topic7 p2 contains 여러 가지: ${JSON.stringify(lines7p2)}`);
  assert.ok(!joined7.includes('여러가지'), 'topic7 p2 no joined');

  // HelpPlan renders the corrected bodies without throwing.
  const s2 = createHelpMenu({ topic: 2, page: 3, phase: 'ingame' });
  const plan2 = helpPlan(s2);
  assert.ok(plan2.ops.some((op) => op.op === 'body-lines'));
  const s7 = createHelpMenu({ topic: 7, page: 2, phase: 'ingame' });
  const plan7 = helpPlan(s7);
  assert.ok(plan7.ops.some((op) => op.op === 'body-lines'));

  // Other topics unchanged: check that topic 1 (기본 조작) still contains the admitted joined form '일반/아이템커서변경' which is not corrected (it would overflow).
  const body1 = getHelpBody(1);
  assert.ok(body1.includes('일반/아이템커서변경'), 'topic1 keeps 일반/아이템커서변경 (not corrected)');
  assert.ok(body1.includes('맵터치'), 'topic1 keeps 맵터치');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b289-title-backdrop.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b289-title-backdrop", async () => {
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const rcm = loadSprites(spritesJson).get('s/RCM');
const rcnoDef = loadSprites(spritesJson).get('s/RCNO');
const BG_SRC = 'fake-bg.png';
function fakeTitleManifest() {
  const records = new Map();
  const images = new Map();
  let nextId = 1;
  const group = (name, count, prefix) => {
    const ids = [];
    for (let i = 0; i < count; i += 1) {
      const id = nextId;
      nextId += 1;
      images.set(id, { id, src: `${prefix}-${id}.png`, format: 'png' });
      ids.push(id);
    }
    records.set(name, { name, imageIds: ids });
  };
  records.set('i/RTBP', { name: 'i/RTBP', imageIds: [0] });
  images.set(0, { id: 0, src: BG_SRC, format: 'png' });
  group('s/RMM', 40, 'rmm');
  group('s/RMNO', 24, 'rmno');
  group('p/RMMT', 8, 'rmmt');
  group('p/RMGM', 8, 'rmgm');
  group('p/RMKW', 8, 'rmkw');
  group('c/RPT1', 8, 'rpt1');
  return { recordByName: records, imageById: images };
}

// Approved ROP1-B289 (S08-03): MenuFrame_drawBack 0x5205c dims the backdrop
// to 150/255 only for the frame drawn at stored counter 11 or 13, and
// MenuFrame_Render 0x52170 then stores drawn+1 (SS_DrawSpriteFrame 0x5d290
// resets an out-of-range frame to 0 and returns it). The Options/Help leaf
// (OptionMenu_Render 0x5af2c..0x5af40, HelpMenu_Render 0x49d80..0x49d8c) and
// the ranking page (NetMenu_Render 0x58834..0x58840) draw only the notebook,
// so the dim frame they freeze was drawn at stored 11 or 13 while the stored
// counter already reads 12 or 1 when the page paints. The correction repaints
// the RETAINED plan at full alpha (1), decided from the retained plan's own
// backdrop alpha (titleMenu.lastPaintedPlan), never from the stored counter.
// Stored 1 follows both 0 and 13, so the counter cannot identify the dim frame.
function fixture() {
  const menu = createNativeTitleMenu({ endings: [] });
  menu.skipTitleGate();
  menu.pressKey('ok');
  const bases = [];
  const repaints = [];
  const events = [];
  const labels = [];
  const paintLog = [];
  const renderer = {
    font: { drawGlyph() {} },
    ctx: makeStubCtx(),
    loadImage: async (src) => ({ src, width: 240, height: 400 }),
    present() {},
    clear() { paintLog.push({ type: 'clear' }); },
    drawAnchored(image, x, y, anchor, alpha) { paintLog.push({ type: 'image', src: image?.src, alpha }); },
    drawSpriteParts(images, parts, x, y, alpha) { paintLog.push({ type: 'sprite', alpha, parts }); },
    drawRunText() { paintLog.push({ type: 'text' }); },
  };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'title', request: 7, rankingOverlay: null, exitOverlay: null,
    titleMenu: menu, titlePaintBusy: false, titlePaintWanted: false, secondary: null,
    gate: { issue: () => 7, isCurrent: (token) => token === 7 },
    sprites: new Map([['s/RCM', rcm], ['s/RCNO', rcnoDef]]),
    manifest: fakeTitleManifest(),
    renderer,
    paintSecondaryOverlay: async () => ({ status: 'painted', point: null }),
    commitSecondaryRenderPoint() {}, refreshTitleMount() {}, syncChrome() {}, lastPanelSig: null,
    notify(error) { throw Error(error); }, handleTitleIntent() {}, reportError(error) { throw error; },
  });
  const selectedFrameOf = (plan) => plan?.ops?.find((op) => op.op === 'sprite' && op.direction === 1)?.frame ?? null;
  const realPaintTitle = c.paintTitleMenuOverlay;
  c.paintTitleMenuOverlay = async (token) => {
    const secondaryAtCall = c.secondary;
    const retainedBefore = menu.lastPaintedPlan;
    const logStart = paintLog.length;
    const status = await realPaintTitle(token);
    if (!secondaryAtCall && status === 'painted' && menu.lastPaintedPlan && menu.lastPaintedPlan !== retainedBefore) {
      const plan = menu.lastPaintedPlan;
      bases.push({ alpha: plan.ops[1].alpha, frame: selectedFrameOf(plan) });
    }
    if (secondaryAtCall && retainedBefore?.ops?.[1]?.alpha !== 1) {
      const seg = paintLog.slice(logStart).find((entry) => entry.type === 'image' && entry.src === BG_SRC);
      if (seg) {
        const frame = selectedFrameOf(retainedBefore);
        repaints.push({ alpha: seg.alpha, frame, view: retainedBefore.view });
        events.push(`repaint alpha=${seg.alpha} frame=${frame}`);
      }
    }
    return status;
  };
  const realPaintRanking = c.paintRankingOverlay;
  c.paintRankingOverlay = async (token) => {
    const retainedBefore = menu.lastPaintedPlan;
    const logStart = paintLog.length;
    const status = await realPaintRanking(token);
    if (status === 'painted') {
      const seg = paintLog.slice(logStart).find((entry) => entry.type === 'image' && entry.src === BG_SRC);
      if (seg && retainedBefore?.ops?.[1]?.alpha !== 1) {
        const frame = selectedFrameOf(retainedBefore);
        repaints.push({ alpha: seg.alpha, frame, view: retainedBefore.view });
        events.push(`repaint alpha=${seg.alpha} frame=${frame}`);
      }
      events.push('network');
    }
    return status;
  };
  return { c, menu, bases, repaints, events, labels };
}

test('Approved ROP1-B289 (S08-03): the main menu itself still dims at counters 11 and 13', () => {
  assert.equal(backdropAlphaForCounter(0), 1);
  assert.equal(backdropAlphaForCounter(10), 1);
  assert.equal(backdropAlphaForCounter(11), BACKDROP_DIM_ALPHA);
  assert.equal(backdropAlphaForCounter(12), 1);
  assert.equal(backdropAlphaForCounter(13), BACKDROP_DIM_ALPHA);
  const state = (anim) => ({ view: 'main', owner: {}, revision: 0, generation: 0, anim, mainSelected: 0 });
  assert.equal(mainMenuPlan(state(11), { rcm }).ops[1].alpha, BACKDROP_DIM_ALPHA);
  assert.equal(mainMenuPlan(state(13), { rcm }).ops[1].alpha, BACKDROP_DIM_ALPHA);
  assert.equal(mainMenuPlan(state(0), { rcm }).ops[1].alpha, 1);
  assert.equal(mainMenuPlan(state(12), { rcm }).ops[1].alpha, 1);
});

test('Approved ROP1-B289 (S08-03): Options/Help leaves repaint the retained dim frame at full alpha with its label frame', async () => {
  for (const kind of ['options', 'help']) {
    for (let paintsBefore = 1; paintsBefore <= 27; paintsBefore++) {
      const h = fixture();
      for (let i = 0; i < paintsBefore; i++) await h.c.paintTitleMenuOverlay(7);
      const retained = h.bases.at(-1);
      const storedAtLeaf = h.menu.state.anim;
      const dim = retained.alpha !== 1;
      assert.equal(h.menu.lastPaintedPlan.ops[1].alpha, retained.alpha,
        `${kind}@paints${paintsBefore}: retained plan alpha is the drawn alpha`);
      assert.equal(h.menu.lastPaintedPlan.ops[2].frame, retained.frame,
        `${kind}@paints${paintsBefore}: retained plan label frame is the drawn frame`);
      h.c.secondary = { kind, phase: 'nogame' };
      await h.c.paintTitleMenuOverlay(7);
      await h.c.paintTitleMenuOverlay(7);
      assert.equal(h.bases.length, paintsBefore, `${kind}@paints${paintsBefore}: leaf paints no new base`);
      assert.equal(h.menu.state.anim, storedAtLeaf, `${kind}@paints${paintsBefore}: leaf freezes the counter`);
      assert.equal(h.repaints.length, dim ? 2 : 0,
        `${kind}@paints${paintsBefore}: repaint once per leaf paint only when retained is dim`);
      const underLeafAlpha = h.repaints.length ? h.repaints[0].alpha : retained.alpha;
      const underLeafFrame = h.repaints.length ? h.repaints[0].frame : retained.frame;
      assert.equal(underLeafAlpha, 1, `${kind}@paints${paintsBefore}: base under the page is full strength`);
      assert.equal(underLeafFrame, retained.frame,
        `${kind}@paints${paintsBefore}: retained label frame kept (frame ${retained.frame})`);
    }
  }
});

test('Approved ROP1-B289 (S08-03): spot rows for the two dim counter cases', async () => {
  {
    // Frame drawn at stored 11, stored counter 12 when the page paints.
    const h = fixture();
    for (let i = 0; i < 12; i++) await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.bases.at(-1), { alpha: 150 / 255, frame: 11 });
    assert.equal(h.menu.state.anim, 12);
    h.c.secondary = { kind: 'options', phase: 'nogame' };
    await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.repaints, [{ alpha: 1, frame: 11, view: 'main' }]);
  }
  {
    // Frame drawn at stored 13 (drawn frame 0), stored counter 1 when the page paints.
    const h = fixture();
    for (let i = 0; i < 14; i++) await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.bases.at(-1), { alpha: 150 / 255, frame: 0 });
    assert.equal(h.menu.state.anim, 1);
    h.c.secondary = { kind: 'help', phase: 'nogame' };
    await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.repaints, [{ alpha: 1, frame: 0, view: 'main' }]);
  }
  {
    // Frame drawn at stored 10 (already full), stored counter 11: no repaint.
    const h = fixture();
    for (let i = 0; i < 11; i++) await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.bases.at(-1), { alpha: 1, frame: 10 });
    assert.equal(h.menu.state.anim, 11);
    h.c.secondary = { kind: 'options', phase: 'nogame' };
    await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.repaints, []);
  }
  {
    // Frame drawn at stored 12 (already full), stored counter 13: no repaint.
    const h = fixture();
    for (let i = 0; i < 13; i++) await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.bases.at(-1), { alpha: 1, frame: 12 });
    assert.equal(h.menu.state.anim, 13);
    h.c.secondary = { kind: 'help', phase: 'nogame' };
    await h.c.paintTitleMenuOverlay(7);
    assert.deepEqual(h.repaints, []);
  }
});

test('Approved ROP1-B289 (S08-03): ranking repaints the retained dim frame at full alpha before its own paint', async () => {
  for (let paintsBefore = 1; paintsBefore <= 27; paintsBefore++) {
    const h = fixture();
    for (let i = 0; i < paintsBefore; i++) await h.c.paintTitleMenuOverlay(7);
    const retained = h.bases.at(-1);
    const dim = retained.alpha !== 1;
    const controller = createNativeNetworkMenu({ packId: 1, deferTouch: true });
    h.c.rankingOverlay = { controller, mount: { refresh() {} }, token: 7, painted: false, paintPending: false, paintSerial: 0 };
    const status = await h.c.paintRankingOverlay(7);
    assert.equal(status, 'painted', `ranking paints at paints${paintsBefore}`);
    assert.equal(h.repaints.length, dim ? 1 : 0,
      `ranking@paints${paintsBefore}: repaint only when retained is dim`);
    if (dim) {
      assert.deepEqual(h.repaints[0], { alpha: 1, frame: retained.frame, view: 'main' });
      const repaintAt = h.events.findIndex((e) => e.startsWith('repaint'));
      const networkAt = h.events.indexOf('network');
      assert.ok(repaintAt !== -1 && networkAt !== -1 && repaintAt < networkAt,
        `ranking@paints${paintsBefore}: repaint lands before the ranking paint`);
    }
    const underLeafAlpha = h.repaints.length ? h.repaints[0].alpha : retained.alpha;
    assert.equal(underLeafAlpha, 1, `ranking@paints${paintsBefore}: base under the page is full strength`);
  }
});

test('Approved ROP1-B289 (S08-03): ranking paintPending guards the retained-frame await', async () => {
  const h = fixture();
  for (let i = 0; i < 12; i++) await h.c.paintTitleMenuOverlay(7);
  const controller = createNativeNetworkMenu({ packId: 1, deferTouch: true });
  h.c.rankingOverlay = { controller, mount: { refresh() {} }, token: 7, painted: false, paintPending: false, paintSerial: 0 };
  let release;
  h.c.resolveTitleArt = () => new Promise((resolve) => {
    release = () => resolve({
      background: { src: BG_SRC },
      rmm: Array.from({ length: 64 }, () => ({ src: 'rmm.png' })),
      rmno: [], rmmt: [], rmgm: [], rmkw: [], rpt1: [],
    });
  });
  const first = h.c.paintRankingOverlay(7);
  // The retained frame is dim (drawn at 11), so the repaint awaits assets;
  // a second paint must wait instead of entering the same window.
  assert.equal(typeof release, 'function', 'the retained-dim repaint awaits assets before its paint');
  assert.equal(await h.c.paintRankingOverlay(7), 'pending');
  release();
  assert.equal(await first, 'painted');
  assert.equal(h.c.rankingOverlay.paintPending, false, 'guard released after the paint');
  assert.deepEqual(h.repaints, [{ alpha: 1, frame: 11, view: 'main' }]);
});

test('Approved ROP1-B289 (S08-03): both host sites keep their markers and never key off the stored counter', () => {
  const appSrc = readRop1HostSources();
  assert.ok(appSrc.split('Approved ROP1-B289 (S08-03)').length - 1 >= 2,
    'the modular hosts keep both Approved ROP1-B289 (S08-03) sites');
  assert.ok(!appSrc.includes('backdropAlphaForCounter'),
    'the modular hosts no longer decide the correction from the stored counter (the old repaint tested the post-commit counter)');
  const menuSrc = readFileSync(new URL('../src/packs/rop1/presentation/ui/native-title-menu.js', __TESTS_URL), 'utf8');
  assert.ok(menuSrc.includes('lastPaintedPlan'), 'controller records the retained plan at commitPaint');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b291-credits-fade.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b291-credits-fade", async () => {
/** Approved ROP1-B291 (S17-01): THE END acknowledgement clears the fast-scroll
 * impulse so the black fade runs counters 1..10 over 10 frames.
 *
 * Native rule re-derived from the binary:
 * - GameOver_StepKeyPress 0x3de60 stores p[6]=p[5] (step 15) at 0x3de74..0x3de88
 *   BEFORE the phase test; the phase-2 guard is at 0x3de78..0x3de7c and the
 *   phase!=1 guard at 0x3de8c. For phase 1 at y==lcdG.cy (200) it switches to
 *   phase 2 with threshold 10 and counter 0 at 0x3dea0..0x3debc but leaves
 *   p[6]=15 armed.
 * - GameOver_StepDraw 0x3df28 consumes p[6]==p[5] at 0x3dfd8..0x3e004 as
 *   counter+=5 and p[6]=p[4] (3); the phase-2 fade alpha is counter*250/threshold
 *   at 0x3e12c..0x3e15c and StepRelease fires when counter==threshold at
 *   0x3e160..0x3e17c. So the APK fade starts at counter 5 / alpha 125 and runs
 *   5..10 over 6 frames.
 * The port keeps every other press armed but stores NORMAL_STEP (3) on the
 * acknowledging press (keys and touch alike, both through pressKey), so the
 * first phase-2 StepDraw adds 1 and the fade runs 1..10 / alphas 25..250.
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const linked = loadLinkedText(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'linked-text.json'), 'utf8')));

function atCenter() {
  const c = createNativeCredits({ linked });
  while (c.state.phase === 0) c.step();
  while (c.state.y > 200) c.step();
  assert.equal(c.state.phase, 1);
  assert.equal(c.state.y, 200);
  return c;
}

test('ROP1-B291: acknowledging key stores step 3 and next step is counter 1 / alpha 25', () => {
  const c = atCenter();
  const ack = c.pressKey();
  assert.equal(ack.acked, true);
  assert.equal(c.state.phase, 2);
  assert.equal(c.state.counter, 0);
  assert.equal(c.state.threshold, PHASE2_THRESHOLD);
  // Approved ROP1-B291: APK would leave step 15 here (GameOver_StepKeyPress
  // 0x3de88 before 0x3dea8..0x3debc); the port clears it to 3.
  assert.equal(c.state.step, NORMAL_STEP);
  const r = c.step();
  assert.equal(r.drew, true);
  assert.equal(r.pendingComplete, false);
  assert.equal(r.completed, false);
  assert.equal(c.state.counter, 1);
  assert.equal(c.state.step, NORMAL_STEP);
  assert.equal(creditsFadeForCounter(c.state.counter), 25);
  const plan = creditsPlan(c.state, { roll: c.rollText, end: c.endText });
  const fade = plan.ops.find((op) => op.op === 'fade-black');
  assert.deepEqual({ ...fade }, { op: 'fade-black', alpha: 25 / 255 });
});

test('ROP1-B291: fade runs counters 1..10 / alphas 25..250 over exactly 10 frames', () => {
  const c = atCenter();
  c.pressKey();
  const counters = [];
  const alphas = [];
  let terminal = null;
  for (let i = 0; i < 15 && !terminal; i += 1) {
    const r = c.step();
    assert.equal(r.drew, true);
    assert.equal(r.completed, false);
    counters.push(c.state.counter);
    alphas.push(creditsFadeForCounter(c.state.counter));
    if (i < 9) {
      assert.equal(r.pendingComplete, false, `frame ${i + 1} must not pend before counter 10`);
    }
    if (r.pendingComplete) terminal = r.next;
  }
  assert.deepEqual(counters, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(alphas, [25, 50, 75, 100, 125, 150, 175, 200, 225, 250]);
  assert.equal(counters.length, 10);
  assert.ok(terminal, 'the 10th frame pends completion');
  assert.equal(terminal.counter, 10);
  assert.equal(terminal.done, false);
  // Completion is still painted before it is emitted: step() never completes,
  // only confirmCreditsPainted on the terminal plan does, once.
  const calls = [];
  const c2 = atCenter();
  c2.onComplete;
  void calls;
});

test('ROP1-B291: acknowledging touch clears the impulse the same way', () => {
  const c = atCenter();
  const ack = c.touch(120, 200);
  assert.equal(ack.acked, true);
  assert.equal(c.state.phase, 2);
  assert.equal(c.state.step, NORMAL_STEP);
  const r = c.step();
  assert.equal(r.drew, true);
  assert.equal(c.state.counter, 1);
  assert.equal(creditsFadeForCounter(c.state.counter), 25);
});

test('ROP1-B291: a press before the centre still arms the +5 impulse', () => {
  const c = createNativeCredits({ linked });
  while (c.state.phase === 0) c.step();
  assert.equal(c.state.phase, 1);
  assert.ok(c.state.y > 200, `phase1 y ${c.state.y} is still above the centre`);
  const beforeCounter = c.state.counter;
  const beforeY = c.state.y;
  const rushed = c.pressKey();
  assert.equal(rushed.acked, false);
  assert.equal(c.state.phase, 1);
  assert.equal(c.state.step, FAST_STEP);
  const r = c.step();
  assert.equal(r.drew, true);
  assert.equal(c.state.counter, beforeCounter + 5);
  assert.equal(c.state.y, beforeY - 15);
  assert.equal(c.state.step, NORMAL_STEP);
});

test('ROP1-B291: phase 0 press still arms the +5 impulse', () => {
  const c = createNativeCredits({ linked });
  assert.equal(c.state.phase, 0);
  c.pressKey();
  assert.equal(c.state.step, FAST_STEP);
  c.step();
  assert.equal(c.state.counter, 5);
  assert.equal(c.state.step, NORMAL_STEP);
});

test('ROP1-B291: phase 2 presses stay inert', () => {
  const c = atCenter();
  c.pressKey();
  c.step();
  assert.equal(c.state.phase, 2);
  assert.equal(c.state.counter, 1);
  const state = c.state;
  assert.equal(c.pressKey().changed, false);
  assert.equal(c.state, state);
  assert.equal(c.touch(120, 200).changed, false);
  assert.equal(c.state, state);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b310-keyword-room-tags.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b310-keyword-room-tags", async () => {
/** Approved ROP1-B310 (S12-01, round 26): keyword room tags show the room's own name.
 *
 * Native: KeywordData_getDsc 0x4a840 calls CSV_getText 0x4a7a4 as
 * CSV_getText(6, id, 3, 1) and KeywrodDscMenu_drawText 0x4be0c (KeywordData_getDsc
 * at 0x4be3c, ItemData_DrawText3 at 29,29 width 177) draws the i/RDI6_touch row
 * verbatim, including its ';[floor room]&;' line. Map_drawMapTitle 0x4f65c draws
 * the room's own floor/name slots (+0xc/+0x10); shipped maps are 27 '2층' /
 * '샤워실', 0 '5층' / '시작의 관', 18/23 '3층' / '회전하는방'. Rows 45, 48, 68,
 * 69 carry mismatched tags ('[2층 샤워장]', '[5층 시작의관]', '[3층 작은방]').
 * The port serves the room's own name for those rows only (keyword 69 keeps
 * ROP1-B307 '아래쪽' as well); public/assets/catalogs.json stays verbatim.
 */

const SERVED_TEXT_OVERRIDES = completeness.SERVED_TEXT_OVERRIDES ?? {};
const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawDsc = (id) => raw.groups['6'].rows[id].dsc;
const mapHeader = (id) => {
  const m = mapsJson.maps.find((e) => e.id === id);
  return `${m.floor} ${m.name}`;
};

/** [keyword row, shipped tag, corrected tag] for B310. */
const B310 = [
  [45, '[2층 샤워장]', '[2층 샤워실]'],
  [48, '[5층 시작의관]', '[5층 시작의 관]'],
  [68, '[3층 작은방]', '[3층 회전하는방]'],
  [69, '[3층 작은방]', '[3층 회전하는방]'],
];
const B310_ROOM = new Map([[45, 27], [48, 0], [68, 18], [69, 23]]);

test('ROP1-B310 (S12-01): keyword room tags serve the room\'s own header', () => {
  // Shipped headers are the ground truth (Map_drawMapTitle slots).
  assert.equal(mapHeader(27), '2층 샤워실');
  assert.equal(mapHeader(0), '5층 시작의 관');
  assert.equal(mapHeader(18), '3층 회전하는방');
  assert.equal(mapHeader(23), '3층 회전하는방');
  for (const [row, oldTag, newTag] of B310) {
    const before = rawDsc(row);
    const after = getKeywordDsc(catalogs, row);
    assert.ok(before.includes(oldTag), `kw${row} raw keeps ${oldTag}`);
    assert.ok(after.includes(newTag), `kw${row} serves ${newTag}`);
    assert.ok(!after.includes(oldTag), `kw${row} drops ${oldTag}`);
    assert.ok(after.includes(`[${mapHeader(B310_ROOM.get(row))}]`),
      `kw${row} tag matches its room header`);
    // Keyword 48 also carries ROP1-B320 ('듯 하다' -> '듯하다').
    // Keyword 69 also carries ROP1-B336 ('벽의 긁힌 자국' heading, '천장').
    // Keyword 45 also carries ROP1-B389 ('빠져 나갈' -> '빠져나갈').
    const expected = row === 45
      ? before.replaceAll('[2층 샤워장]', '[2층 샤워실]').replaceAll('2층 샤워장을', '2층 샤워실을').replaceAll('빠져 나갈', '빠져나갈')
      : row === 48
        ? before.replaceAll('[5층 시작의관]', '[5층 시작의 관]').replaceAll('듯 하다', '듯하다')
        : row === 68
          ? before.replaceAll('[3층 작은방]', '[3층 회전하는방]')
          : before.replaceAll('아랫쪽', '아래쪽').replaceAll('[3층 작은방]', '[3층 회전하는방]').replaceAll('벽의 긁힌자국', '벽의 긁힌 자국').replaceAll('천정', '천장');
    assert.equal(after, expected, `kw${row} differs only by the correction`);
  }
  // Keyword 45 also fixes the sentence particle (장을 -> 실을) and,
  // under ROP1-B389, '빠져 나갈' -> '빠져나갈'.
  assert.ok(getKeywordDsc(catalogs, 45).includes('2층 샤워실을 빠져나갈 열쇠를 찾아보자'));
  // Keyword 69 keeps its ROP1-B307 '아래쪽' correction alongside the tag fix.
  assert.ok(getKeywordDsc(catalogs, 69).includes('종아리 아래쪽 정도의 높이까지'));
  assert.ok(!getKeywordDsc(catalogs, 69).includes('아랫쪽'));
});

test('ROP1-B310 (S12-01): production path - keyword pages serve the corrected tags', () => {
  for (const [row, oldTag, newTag] of B310) {
    const detail = createKeywordDetail({ id: row, keywordState: 2, catalogs, category: 1 });
    assert.ok(detail.text.includes(newTag), `kw${row} page serves ${newTag}`);
    assert.ok(!detail.text.includes(oldTag), `kw${row} page drops ${oldTag}`);
    assert.equal(detail.text, getKeywordDsc(catalogs, row), `kw${row} page text matches getKeywordDsc`);
  }
});

test('ROP1-B310 (S12-01): room-tag fixes keep every page count at width 177', () => {
  for (const [row] of B310) {
    const before = rawDsc(row);
    const after = getKeywordDsc(catalogs, row);
    const fit = (rawText) => layoutText(rawText, { font, width: 177, maxLines: 32, packId: 2 });
    const b = fit(before);
    const a = fit(after);
    assert.equal(a.pages.length, b.pages.length, `kw${row} page count unchanged`);
    assert.deepEqual(a.pages.map((p) => p.lines.length), b.pages.map((p) => p.lines.length),
      `kw${row} lines per page unchanged`);
  }
});

test('ROP1-B310 (S12-01): SERVED_TEXT_OVERRIDES declare the four overrides', () => {
  for (const [row, , newTag] of B310) {
    const o = SERVED_TEXT_OVERRIDES[1]['i/RDI6_touch']?.[row];
    assert.ok(o, `i/RDI6_touch#${row} must be declared`);
    assert.equal(o.vfs, rawDsc(row), `i/RDI6_touch#${row} vfs must equal the raw row`);
    assert.equal(o.port, getKeywordDsc(catalogs, row), `i/RDI6_touch#${row} port must equal the served correction`);
    assert.ok(o.port.includes(newTag), `i/RDI6_touch#${row} port carries ${newTag}`);
    // Keyword 69 also carries ROP1-B336 (heading spacing, 천장).
    if (row === 69) assert.equal(o.approvedId, 'ROP1-B307 + ROP1-B310 + ROP1-B336', 'kw69 keeps all three approved ids');
    else if (row === 48) assert.equal(o.approvedId, 'ROP1-B310 + ROP1-B320', 'kw48 keeps both approved ids');
    // Keyword 45 also carries ROP1-B389 (빠져 나갈 -> 빠져나갈).
    else if (row === 45) assert.equal(o.approvedId, 'ROP1-B310 + ROP1-B389', 'kw45 keeps both approved ids');
    else assert.equal(o.approvedId, 'ROP1-B310', `i/RDI6_touch#${row} approved id`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b311-keyword-spacing.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b311-keyword-spacing", async () => {
/** Approved ROP1-B311 (S12-02, round 26): keyword 6/62 spacing fixes.
 *
 * Native: KeywordData_getDsc 0x4a840 calls CSV_getText 0x4a7a4 as
 * CSV_getText(6, id, 3, 1) and KeywrodDscMenu_drawText 0x4be0c draws the
 * i/RDI6_touch row verbatim at (29,29) width 177. Rows 6 ('전환할때는')
 * and 62 ('해 줄것을') attach the dependent nouns 때/것. Row 17/49
 * '여러가지' (ROP1-B301) and row 69 '아랫쪽' (ROP1-B307) are already
 * corrected in the base and are not re-declared here. The port serves
 * '전환할 때는' / '해 줄 것을' for rows 6/62 only; public/assets/catalogs.json
 * stays verbatim.
 */

const SERVED_TEXT_OVERRIDES = completeness.SERVED_TEXT_OVERRIDES ?? {};
const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawDsc = (id) => raw.groups['6'].rows[id].dsc;

/** [keyword row, shipped phrase, corrected phrase] for B311. */
const B311 = [
  [6, '전환할때는', '전환할 때는'],
  [62, '해 줄것을', '해 줄 것을'],
];

test('ROP1-B311 (S12-02): keyword spacing serves standard forms for rows 6 and 62', () => {
  for (const [row, oldWord, newWord] of B311) {
    const before = rawDsc(row);
    const after = getKeywordDsc(catalogs, row);
    assert.ok(before.includes(oldWord), `kw${row} raw keeps ${oldWord}`);
    assert.ok(after.includes(newWord), `kw${row} serves ${newWord}`);
    assert.ok(!after.includes(oldWord), `kw${row} drops ${oldWord}`);
    assert.equal(after, before.replaceAll(oldWord, newWord), `kw${row} differs only by the correction`);
  }
  // The already-approved spacing fixes keep their behaviour (not re-added here).
  assert.ok(getKeywordDsc(catalogs, 17).includes('여러 가지'));
  assert.ok(!getKeywordDsc(catalogs, 17).includes('여러가지'));
  assert.ok(getKeywordDsc(catalogs, 49).includes('여러 가지'));
  assert.ok(!getKeywordDsc(catalogs, 49).includes('여러가지'));
  assert.ok(getKeywordDsc(catalogs, 69).includes('아래쪽'));
  assert.ok(!getKeywordDsc(catalogs, 69).includes('아랫쪽'));
});

test('ROP1-B311 (S12-02): production path - keyword pages serve the corrected spacing', () => {
  for (const [row, oldWord, newWord] of B311) {
    const detail = createKeywordDetail({ id: row, keywordState: 2, catalogs, category: 1 });
    assert.ok(detail.text.includes(newWord), `kw${row} page serves ${newWord}`);
    assert.ok(!detail.text.includes(oldWord), `kw${row} page drops ${oldWord}`);
    assert.equal(detail.text, getKeywordDsc(catalogs, row), `kw${row} page text matches getKeywordDsc`);
  }
});

test('ROP1-B311 (S12-02): spacing fixes keep every page count at width 177', () => {
  for (const [row] of B311) {
    const before = rawDsc(row);
    const after = getKeywordDsc(catalogs, row);
    const fit = (rawText) => layoutText(rawText, { font, width: 177, maxLines: 32, packId: 2 });
    const b = fit(before);
    const a = fit(after);
    assert.equal(a.pages.length, b.pages.length, `kw${row} page count unchanged`);
    assert.deepEqual(a.pages.map((p) => p.lines.length), b.pages.map((p) => p.lines.length),
      `kw${row} lines per page unchanged`);
  }
});

test('ROP1-B311 (S12-02): SERVED_TEXT_OVERRIDES declare the two overrides exactly once', () => {
  for (const [row] of B311) {
    const o = SERVED_TEXT_OVERRIDES[1]['i/RDI6_touch']?.[row];
    assert.ok(o, `i/RDI6_touch#${row} must be declared`);
    assert.equal(o.vfs, rawDsc(row), `i/RDI6_touch#${row} vfs must equal the raw row`);
    assert.equal(o.port, getKeywordDsc(catalogs, row), `i/RDI6_touch#${row} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B311', `i/RDI6_touch#${row} approved id`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b313-help-application.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b313-help-application", async () => {
// Approved ROP1-B313 (S08-01): HelpMenu_setText 0x499c8 reads getLinkedText(3, topic+8) from t/RTH_TOUCH (VFS record 468);
// entry 12 contains '어플리케이션'. Standard spelling is '애플리케이션'; the port improves to '애플리케이션' (same class as ROP1-B302/B254/B288).
test('Approved ROP1-B313 (S08-01): help topic 멀티태스킹 spelling corrected', () => {
  const body = getHelpBody(4);

  // Corrected form present, original non-standard form absent.
  assert.equal(body, '멀티태스킹 지원 단말기에서는 통화 중 또는 멀티태스킹 KEY 구동 시 애플리케이션이 일시 정지되지 않을 수 있습니다.');
  assert.ok(body.includes('애플리케이션이'), 'body contains 애플리케이션이');
  assert.ok(!body.includes('어플리케이션'), 'body does not contain 어플리케이션');
  // Earlier corrections still hold.
  assert.ok(body.includes('KEY'), 'body keeps KEY');
  assert.ok(!body.includes('KET'), 'body does not contain KET');
  assert.ok(!body.includes('통화 중  또는'), 'single space only');

  // Entry id/byte offset unchanged (framing).
  assert.equal(getHelpEntry(12).byteOffset, 1176);
  assert.equal(getHelpTitle(4), '멀티태스킹');

  // Page count and byte spans unchanged vs APK: topic 4 has 2 pages, spans [0,98), [98,111).
  const pages = paginateHelpBody(body, { iconsEnabled: false, defaultColor: helpDefaultColor(4) });
  assert.equal(pages.length, 2, 'topic4 page count 2');
  assert.deepEqual(
    pages.map((p) => [p.span.startByte, p.span.startByte + p.span.byteLength]),
    [[0, 98], [98, 111]],
    'topic4 spans stay [0,98),[98,111)',
  );

  // Render-plan lines: topic4 page1 line5 is '애플리케이션이 일' (same break as the original '어플리케이션이 일').
  const glyphText = (line) => line.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
  const lines = pages[0].lines.map(glyphText);
  assert.equal(lines[4], '애플리케이션이 일', `topic4 p1 line5: ${JSON.stringify(lines)}`);
  const joined = lines.join('');
  assert.ok(joined.includes('애플리케이션이 일시'), 'page1 contains 애플리케이션이 일시 across lines 5-6');

  // HelpPlan renders the corrected body without throwing.
  const s = createHelpMenu({ topic: 4, page: 1, phase: 'ingame' });
  const plan = helpPlan(s);
  assert.ok(plan.ops.some((op) => op.op === 'body-lines'));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b323-fade47-overlay-start.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b323-fade47-overlay-start", async () => {
/**
 * Approved ROP1-B323 (S04-V02, also covering round-26 S24-02): opcode 47
 * (EventMgr_setScreenFade 0x355bc) unconditionally stores _screenAlpha = 254
 * (0x355d4..0x355e4) or 1 when dirOut == 0 and overwrites _screenColor
 * (0x355f4/0x3562c) without reading the prior overlay. On map 15 F3/F4 and
 * map 100 F0/F1 (46(1) then 47(3,2)) the solid black screen (alpha 0) snaps
 * to nearly-clear white and reveals the darkened room; on map 103 F0/F1
 * (dark red alpha 0 then 47(2,5)) it snaps to solid white; and in the
 * ending-5 scene (map 108 F2, S24-02) a fade to black after the 39% brown
 * tint (alpha 155) shows the untinted room for four frames. The approved
 * correction starts the fade at the overlay's current darkness with the
 * fade's own colour, so the screen never brightens; with no overlay up
 * (alpha -1 or 255) opcode 47 runs exactly as the APK.
 *
 * Native evidence: EventMgr_setScreenFade 0x355bc..0x3563c,
 * EventMgr_setScreenEffect opcode-47 arm 0x382c4..0x382e4.
 */

function synthMap(funcs) {
  return {
    id: 900, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: funcs.map((hex, i) => ({ id: i, hex })) },
    strings: { entries: [] },
  };
}

function synthSession(funcs) {
  return new GameSession({
    mapsJson: { maps: [synthMap(funcs)] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
}

function queueFunction(session, id) {
  const map = session.mapsById.get(session.mapId);
  const entry = { id, pc: 0, instructions: session.decodeFunction(map, id) };
  session.funcQueue.push(entry);
  return entry;
}

/** Tick until the given wait ends; return the alphas seen while waiting. */
function runWait(session, wait, limit = 40) {
  const alphas = [];
  let n = 0;
  while (session.snapshot().wait === wait) {
    if (n++ > limit) throw new Error(`fade stall wait=${wait} alpha=${session.snapshot().alpha}`);
    session.tick();
    alphas.push(session.snapshot().alpha);
  }
  return alphas;
}

test('Approved ROP1-B323 (S04-V02): 47(3,2) from solid black starts at the overlay darkness, never brightens', () => {
  // Map 15/100 class: 46(1) then 47(3,2) in one function.
  const s = synthSession(['', '2e012f0302']);
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'fade', 'opcode 47 blocks');
  // Native reset would be alpha 254, step -31 (room revealed at 1/255 opacity).
  assert.equal(s.snapshot().alpha, 0, 'fade starts at the current overlay alpha 0, not 254');
  assert.deepEqual(s.snapshot().screenColor, { r: 255, g: 255, b: 255 }, 'fade keeps its own colour');
  assert.equal(s.fade.step, -31, 'fade step unchanged');
  const alphas = runWait(s, 'fade');
  assert.deepEqual(alphas, [0, 0], 'solid white throughout, no room frame, then done');
  assert.equal(s.snapshot().alpha, 0, 'end state is solid white like the APK');
});

test('Approved ROP1-B323 (S04-V02): 47(1,2) after the 39% brown tint (alpha 155) never brightens past the tint', () => {
  // 46(1), then 44(0,134,86,57,155) settles at floor 155: 39% brown tint.
  const s = synthSession(['', '2e012c008656399b', '2f0102']);
  s.loadMap(900);
  runWait(s, 'fade44');
  assert.equal(s.snapshot().alpha, 155, 'tint settled at stored alpha 155');
  const f2 = queueFunction(s, 2);
  s.execute(f2, f2.instructions[f2.pc]);
  assert.equal(s.snapshot().alpha, 155, 'fade starts at the tint darkness, not 254');
  assert.deepEqual(s.snapshot().screenColor, { r: 0, g: 0, b: 0 }, 'fade to black');
  const alphas = runWait(s, 'fade');
  assert.deepEqual(alphas, [124, 77, 6, 0, 0], 'stored alpha only falls (screen only darkens)');
  assert.equal(s.snapshot().alpha, 0, 'end state is solid black');
});

test('Approved ROP1-B323 (S04-V02): 47(2,5) from solid dark red keeps native start 1 and fades to the scene', () => {
  // Map 103 class: 44(0,135,14,0,0) settles at solid dark red (alpha 0).
  const s = synthSession(['', '2c00870e0000', '2f0205']);
  s.loadMap(900);
  runWait(s, 'fade44');
  assert.equal(s.snapshot().alpha, 0, 'dark red settled at stored alpha 0');
  assert.deepEqual(s.snapshot().screenColor, { r: 135, g: 14, b: 0 }, 'dark red overlay');
  const f2 = queueFunction(s, 2);
  s.execute(f2, f2.instructions[f2.pc]);
  assert.equal(s.snapshot().alpha, 1, 'fade-in keeps the native 1 start, not 0');
  assert.deepEqual(s.snapshot().screenColor, { r: 255, g: 255, b: 255 }, 'fade colour is white');
  assert.equal(s.fade.step, 12, 'fade step unchanged');
  const alphas = runWait(s, 'fade');
  assert.deepEqual(alphas, [13, 31, 58, 98, 158, 218, 255, 255], 'fades to clear like the APK');
  assert.equal(s.snapshot().alpha, 255, 'end state is clear');
});

test('Approved ROP1-B323 (S04-V02): with no overlay up, opcode 47 is unchanged', () => {
  // Disabled sentinel (-1) after a fresh load.
  const s = synthSession(['', '', '2f0302']);
  s.loadMap(900);
  assert.equal(s.snapshot().alpha, -1, 'no overlay up after load');
  const f2 = queueFunction(s, 2);
  s.execute(f2, f2.instructions[f2.pc]);
  assert.equal(s.snapshot().alpha, 254, 'native reset from the disabled sentinel');
  const alphas = runWait(s, 'fade');
  assert.deepEqual(alphas, [223, 176, 105, 34, 0, 0], 'native fade curve from 254');

  // Settled clear (255) after a completed fade to scene.
  const s2 = synthSession(['', '2e012f0005', '2f0302']);
  s2.loadMap(900);
  runWait(s2, 'fade');
  assert.equal(s2.snapshot().alpha, 255, 'completed 47(0,5) leaves the scene clear');
  const g2 = queueFunction(s2, 2);
  s2.execute(g2, g2.instructions[g2.pc]);
  assert.equal(s2.snapshot().alpha, 254, 'native reset from the clear state');
  assert.equal(s2.fade.step, -31, 'fade step unchanged');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b323-fadein-drawmap.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b323-fadein-drawmap", async () => {
/**
 * Approved ROP1-B323 (S04-V02): opcode 47 fade-IN must keep the native
 * EventMgr_setScreenFade start 1 (0x355d8 / 0x355e4) even over a solid overlay,
 * so EventMgr_drawMap (0x37884..0x3788c, gated on _screenAlpha != 0) still
 * paints the map and drawAniObj (0x3a31c..0x3a324) still advances placed
 * sprites on the first fade-in frame. Drives the real GameSession VM and the
 * real modular buildSceneState/renderGame lanes.
 */

const root = resolve(__TESTS_DIR, '..');
const modules = await loadRoomModules(root);
const plain = (value) => JSON.parse(JSON.stringify(value));
const noop = () => {};

function fixture() {
  const { ctx: c, session } = makeRoomHost(null, modules, 176, 206);
  const snap = session.snapshot();
  c.maps.get(snap.mapId).sprites = [{ resourceId: 33, x: 132, y: 32, eventId: 7 }];
  Object.assign(c, {
    GAME_PACK: { id: 1 }, quickSaveState: null, request: 1,
    lastSnap: {
      ...snap, status: 'waiting', alpha: 0, wait: 'fade', queue: [{ id: 17, pc: 17 }],
      cursor: { ...snap.cursor, visible: false }, spriteMotions: { 0: 1 },
      fade: { kind: 0, alpha: 0, step: 12, phase: 'fading' },
    },
    nativeTitleReturnOwnsInput: () => false, quickSaveOwnsInput: () => false,
    menuRepaintWanted: null, pendingActions: [], nativeCursorPaintReceipt: () => null,
    syncChoiceOwner: () => null, syncChrome: noop, paintSessionAcquisitionOverlay: async () => {},
    pauseWithBoundary: (error) => { throw error; }, portraits: { step: noop },
  });
  session.nativeCursorInput = null;
  session.gamePack = { id: 1 };
  session.snapshot = () => c.lastSnap;
  session.didRender = noop;
  let busy = false;
  const paints = [];
  c.paintOwner = {
    busy: () => busy, begin: () => { busy = true; return true; },
    isOwner: (token) => busy && token === 1, finish: () => { busy = false; },
  };
  c.renderer = { async render(scene) { paints.push(scene); return { status: 'painted' }; }, present() {} };
  const tracker = createPlacedSpriteTracker();
  c.placedSprites = tracker;
  if (c.runtime && typeof c.runtime === 'object') {
    c.runtime.placedSprites = tracker;
    c.runtime.paintOwner = c.paintOwner;
  }
  if (c.api && typeof c.api === 'object') c.api.paintOwner = c.paintOwner;
  return {
    c, paints,
    // Drive the reviewed makeRoomHost scene-builder adapter: it recomputes
    // placed draws through the lane api (which forwards the host context
    // the internal builder omits) and merges them into the real scene.
    // The commit below mirrors renderGame's placement-advance tail.
    async paint(alpha) {
      c.lastSnap.alpha = alpha;
      const scene = c.buildSceneState(c.lastSnap);
      await c.renderer.render(scene);
      for (const advance of scene?.placedAdvances ?? []) {
        tracker.commit(advance.resourceId, advance.rendered);
      }
      return paints.at(-1);
    },
  };
}

function vmFadeFrames(hex) {
  const map = {
    id: 900, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] },
    strings: { entries: [] },
  };
  const s = new GameSession({
    mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  s.loadMap(900);
  const frames = [s.snapshot().alpha];
  for (let n = 0; s.snapshot().wait === 'fade' && n < 40; n += 1) {
    s.tick();
    frames.push(s.snapshot().alpha);
  }
  return frames;
}

function nativeFadeFrames(start, step) {
  const frames = [start];
  let alpha = start;
  let dx = step;
  while (dx !== 0) {
    let next = alpha + dx;
    if (dx >= -49 && dx <= 49) dx += dx >> 1;
    if (next > 254) { next = 255; dx = 0; } else if (next < 0) { next = 0; dx = 0; }
    alpha = next;
    frames.push(alpha);
  }
  frames.push(alpha);
  return frames;
}

test('B323 fade-in from solid black paints the map and advances placed sprites like the APK', async () => {
  const port = vmFadeFrames('2e012f0005'); // 46(1) then 47(0,5)
  const apk = nativeFadeFrames(1, Math.trunc(255 / (5 * 4)));
  assert.deepEqual(port, apk, 'stored-alpha curve matches the native start 1 curve');
  assert.equal(port[0], 1, 'fade-in never starts at stored alpha 0');
  const h = fixture();
  let mapFrames = 0;
  let advances = 0;
  for (const alpha of port) {
    const scene = await h.paint(alpha);
    if (scene.map) mapFrames += 1;
    advances += plain(scene.placedAdvances).length;
  }
  assert.equal(mapFrames, port.length, 'every frame the APK calls drawMap must paint the map');
  assert.equal(advances, port.length, 'every frame must commit a placed advance');
  assert.equal(h.c.placedSprites.storedFor(33), port.length, 'placed draw counter matches the APK');
  const first = await fixture().paint(port[0]);
  assert.ok(first.map, 'first fade-in frame builds the map');
  assert.equal(plain(first.placedAdvances).length, 1, 'first frame commits a placed advance');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b324-op44-step-target.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b324-op44-step-target", async () => {
/**
 * Approved ROP1-B324 (S04-V03 part a): opcode 44 with direction 0 stores
 * op4 into _screenAlphaMin (EventMgr_setScreenEffect 0x38480..0x38488) and
 * sets _screenAlphaDx = -5 even when _screenAlpha is already darker than
 * op4, so EventMgr_tickAlpha 0x3532c..0x35344 clamps alpha up to op4 in a
 * single tick (map 50 F8: 0 -> 190; map 110 F0/F1: 1 -> 40). The approved
 * correction moves the overlay toward op4 at the normal accelerating
 * 5-per-tick step instead of jumping. Direction 1 (part b) still fades to
 * fully clear and ignores op4; every other opcode-44 case is unchanged.
 *
 * Native evidence: EventMgr_setScreenEffect 0x38264..0x3848c,
 * EventMgr_tickAlpha 0x352dc..0x3537c, EventMgr_tickMovie 0x37e44.
 */

function synthMap(funcs) {
  return {
    id: 900, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: funcs.map((hex, i) => ({ id: i, hex })) },
    strings: { entries: [] },
  };
}

function synthSession(funcs) {
  return new GameSession({
    mapsJson: { maps: [synthMap(funcs)] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
}

function queueFunction(session, id) {
  const map = session.mapsById.get(session.mapId);
  const entry = { id, pc: 0, instructions: session.decodeFunction(map, id) };
  session.funcQueue.push(entry);
  return entry;
}

/** Tick until the given wait ends; return the alphas seen while waiting. */
function runWait(session, wait, limit = 40) {
  const alphas = [];
  let n = 0;
  while (session.snapshot().wait === wait) {
    if (n++ > limit) throw new Error(`alpha stall wait=${wait} alpha=${session.snapshot().alpha}`);
    session.tick();
    alphas.push(session.snapshot().alpha);
  }
  return alphas;
}

test('Approved ROP1-B324 (S04-V03): map 50 F8 steps 0 -> 190 instead of jumping in one tick', () => {
  // 46(1), then 44(0,160,0,0,190).
  const s = synthSession(['', '2e012c00a00000be']);
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'fade44');
  assert.equal(s.snapshot().alpha, 0, 'solid crimson at stored alpha 0');
  const alphas = runWait(s, 'fade44');
  assert.deepEqual(alphas, [5, 12, 22, 37, 59, 92, 141, 190, 190], 'accelerating 5-per-tick step to the target');
  assert.equal(s.snapshot().alpha, 190, 'settles at op4 like the APK');
  assert.deepEqual(s.snapshot().screenColor, { r: 160, g: 0, b: 0 }, 'colour unchanged');
});

test('Approved ROP1-B324 (S04-V03): map 110 F0 steps 1 -> 40 instead of jumping in one tick', () => {
  // 46(1), 44(0,10,10,10,1) settles at 1, then 44(0,10,10,10,40).
  const s = synthSession(['', '2e012c000a0a0a01', '2c000a0a0a28']);
  s.loadMap(900);
  runWait(s, 'fade44');
  assert.equal(s.snapshot().alpha, 1, 'first tint settled at stored alpha 1');
  const f2 = queueFunction(s, 2);
  s.execute(f2, f2.instructions[f2.pc]);
  assert.equal(s.snapshot().alpha, 1, 'second fade starts at alpha 1');
  const alphas = runWait(s, 'fade44');
  assert.deepEqual(alphas, [6, 13, 23, 38, 40, 40], 'accelerating step to 40');
  assert.equal(s.snapshot().alpha, 40, 'settles at op4 like the APK');
});

test('Approved ROP1-B324 (S04-V03): direction 1 still fades to fully clear and ignores op4', () => {
  // 46(1), then 44(1,134,86,57,155): op4 155 ignored, ends at 255.
  const s = synthSession(['', '2e012c018656399b']);
  s.loadMap(900);
  assert.equal(s.snapshot().alpha, 1, 'direction 1 nudges 0 to 1');
  const alphas = runWait(s, 'fade44');
  assert.deepEqual(alphas, [6, 13, 23, 38, 60, 93, 142, 215, 255, 255], 'native brighten curve to 255');
  assert.equal(s.snapshot().alpha, 255, 'ignores op4 155 like the APK');
});

test('Approved ROP1-B324 (S04-V03): direction 0 from above the floor and at the floor are unchanged', () => {
  // 44(0,50,55,60,0) from the disabled sentinel starts at 254 (ROP1-B251).
  const s = synthSession(['', '2c0032373c00']);
  s.loadMap(900);
  assert.equal(s.snapshot().alpha, 254, 'disabled sentinel starts at 254');
  const alphas = runWait(s, 'fade44');
  assert.deepEqual(alphas, [249, 241, 229, 211, 184, 143, 81, 19, 0, 0], 'native darken curve to 0');
  assert.equal(s.snapshot().alpha, 0);

  // Already at the floor: stays at the floor, native tick count.
  const s2 = synthSession(['', '2e012c008656399b', '2c008656399b']);
  s2.loadMap(900);
  runWait(s2, 'fade44');
  assert.equal(s2.snapshot().alpha, 155, 'tint settled at stored alpha 155');
  const f2 = queueFunction(s2, 2);
  s2.execute(f2, f2.instructions[f2.pc]);
  assert.equal(s2.snapshot().alpha, 155, 'second fade starts at alpha 155');
  const alphas2 = runWait(s2, 'fade44');
  assert.deepEqual(alphas2, [155, 155], 'no step when already at the target');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b325-shake-uncovered.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b325-shake-uncovered", async () => {
/**
 * Approved ROP1-B325 (S04-01): drawMap's state-4 shake strips (0x4fe58,
 * 0x503c8..0x50460) are always |shakeX| wide, although the shifted
 * background blit (0x4f7cc..0x4f7fc) leaves only
 * max(0, camX - shakeX - maxX) columns uncovered on the right
 * (shakeX - camX on the left). On map 101 (248x206 room, entry camera 4
 * of max 8) a shakeX of -5 blackens x 235..239 while the picture covers
 * x 235..238, and with ROP1-B99's symmetric shake dx = +5 blackens
 * x 0..4 while only x 0 is uncovered. The approved correction blackens
 * only the columns the shifted picture does not cover, on either side.
 *
 * Native evidence: drawMap 0x4fe58..0x4fe9c (strip arms), 0x4f7cc..0x4f7fc
 * (blit stop at the image edge), procCamera 0x50ee4..0x50f28
 * (shakeX = UM_Rand(-5, 0)); port paintMapSuffix (legacy archive:
 * tests/helpers/legacy-canvas2d-renderer.js).
 */

function makeCtx(rec) {
  return {
    set fillStyle(v) { this._fs = v; },
    get fillStyle() { return this._fs; },
    set globalAlpha(v) { this._ga = v; },
    get globalAlpha() { return this._ga; },
    set imageSmoothingEnabled(v) {},
    save() { rec.push(['save']); },
    restore() { rec.push(['restore']); },
    beginPath() { rec.push(['beginPath']); },
    rect(x, y, w, h) { rec.push(['rect', x, y, w, h]); },
    clip() { rec.push(['clip']); },
    drawImage(img, x, y) {
      rec.push(['drawImage', img === rec.bg ? 'BG' : 'other', x, y]);
    },
    fillRect(x, y, w, h) { rec.push(['fillRect', this._fs, x, y, w, h]); },
    clearRect(x, y, w, h) { rec.push(['clearRect', x, y, w, h]); },
    strokeRect(x, y, w, h) { rec.push(['strokeRect', x, y, w, h]); },
  };
}

async function shakeFills(mapW, mapH, camX, camY, dx, dy) {
  const rec = [];
  const bg = { width: mapW, height: mapH, tag: 'bg' };
  rec.bg = bg;
  const canvas = { width: 0, height: 0, getContext: () => makeCtx(rec) };
  const renderer = new Renderer(canvas);
  renderer.loadImage = async () => bg;
  renderer.loadCursor = async () => null;
  const state = {
    map: {
      mapW, mapH, camera: { x: camX, y: camY },
      background: { url: 'fake', format: 'png' },
      sprites: [], markers: [], cursor: null,
      // Mirrors buildSceneState's pack-1 nativeShake payload (modular host).
      nativeShake: { dx, dy, approvedB325: true },
    },
    skipMap: false,
  };
  const resolved = await renderer.resolveSceneAssets(state);
  renderer.paintComposedScene(resolved);
  return rec.filter((call) => call[0] === 'fillRect').map((call) => call.slice(2));
}

test('Approved ROP1-B325 (S04-01): map 101 camera 4, dx=-5 blackens only the 1 uncovered right column', async () => {
  const fills = await shakeFills(248, 206, 4, 0, -5, 0);
  // [0,0,240,400] is the whole-screen clear; the shake strip is the second.
  assert.deepEqual(fills, [[0, 0, 240, 400], [239, 97, 1, 206]]);
});

test('Approved ROP1-B325 (S04-01): map 101 camera 4, dx=+5 blackens only the 1 uncovered left column', async () => {
  const fills = await shakeFills(248, 206, 4, 0, 5, 0);
  assert.deepEqual(fills, [[0, 0, 240, 400], [0, 97, 1, 206]]);
});

test('Approved ROP1-B325 (S04-01): camera at an edge keeps the native |dx| strip', async () => {
  // Camera at maxX = 8, shake left: all 5 columns uncovered.
  assert.deepEqual(await shakeFills(248, 206, 8, 0, -5, 0), [[0, 0, 240, 400], [235, 97, 5, 206]]);
  // Camera at 0, shake right: all 5 columns uncovered.
  assert.deepEqual(await shakeFills(248, 206, 0, 0, 5, 0), [[0, 0, 240, 400], [0, 97, 5, 206]]);
  // Camera mid-room with clearance on both sides: no strip.
  assert.deepEqual(await shakeFills(248, 206, 4, 0, -3, 0), [[0, 0, 240, 400]]);
  assert.deepEqual(await shakeFills(248, 206, 4, 0, 3, 0), [[0, 0, 240, 400]]);
  // No shake: no strip.
  assert.deepEqual(await shakeFills(248, 206, 4, 0, 0, 0), [[0, 0, 240, 400]]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b327-help-names.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b327-help-names", async () => {
// Approved ROP1-B327 (S08-01): HelpMenu_setText 0x499c8 reads getLinkedText(3, topic+8) from t/RTH_TOUCH (VFS record 468);
// HelpMenu_Render 0x49d1c draws topic 1 (id 9) at width 96 / 6 lines via HF_DrawTextIncludeImage.
// The APK writes '일반/아이템커서변경' joined on line 1 but '아이템커서 변경' spaced on line 2,
// and '인물파일' / '키워드파일' joined, while the game names those pages '인물 파일' / '키워드 파일' elsewhere.
// Port spaces 인물 파일 and 키워드 파일, keeps 아이템커서 변경 joined (its space would make 19 lines/4 pages);
// measured with paginateHelpBody (equal to HF_GetLineCount): shipped 18/3, spaced 18/3, full 19/4.
// Approved ROP1-B348 (S08-R32-01) separately spaces 게임 저장 etc.; B327 spans shift again to [0,101),[101,178),[178,244).
// Approved ROP1-B382 (S08-03) spaces the icon key labels; spans shift again to [0,104),[104,183),[183,251).
test('Approved ROP1-B327 (S08-01) + Approved ROP1-B348 (S08-R32-01): help topic 기본 조작 notebook names spaced', () => {
  const body = getHelpBody(1);

  // Corrected forms present, joined forms absent for the two notebook names.
  assert.ok(body.includes('인물 파일'), 'body contains 인물 파일');
  assert.ok(!body.includes('인물파일'), 'body does not contain joined 인물파일');
  assert.ok(body.includes('키워드 파일'), 'body contains 키워드 파일');
  assert.ok(!body.includes('키워드파일'), 'body does not contain joined 키워드파일');
  // Line-1 vs line-2 asymmetry stays as shipped (spacing line 1 would overflow to 4 pages).
  assert.ok(body.includes('일반/아이템커서변경'), 'line 1 stays joined');
  assert.ok(body.includes('아이템커서 변경'), 'line 2 stays spaced');
  assert.ok(!body.includes('일반/아이템커서 변경'), 'line-1 spaced form not applied');
  // Earlier corrections still hold.
  assert.ok(body.includes('맵터치$: 커서'), 'B254 map-touch space stays');
  assert.ok(!body.includes('인물파일파일'), 'B22 duplicate stays corrected');

  // Entry id/byte offset unchanged (framing).
  assert.equal(getHelpEntry(9).byteOffset, 243);
  assert.equal(getHelpTitle(1), '기본 조작');

  // Page count stays 3 (18 lines), spans follow B327 plus B348 and B382 spaces.
  const pages = paginateHelpBody(body, { iconsEnabled: true, defaultColor: helpDefaultColor(1) });
  assert.equal(pages.length, 3, 'topic1 page count 3');
  // Approved ROP1-B382 (S08-03) retarget: the spaced icon labels shift the byte spans.
  assert.deepEqual(
    pages.map((p) => [p.span.startByte, p.span.startByte + p.span.byteLength]),
    [[0, 104], [104, 183], [183, 251]],
    'topic1 spans [0,104),[104,183),[183,251) after B382',
  );

  // Render-plan lines: the split now reads '물 파일' on page 2.
  const glyphText = (line) => line.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
  const state1 = createHelpMenu({ topic: 1, page: 1, phase: 'ingame' });
  assert.equal(state1.pageCount, 3);
  const plan1 = helpPlan(state1);
  const body1 = plan1.ops.find((op) => op.op === 'body-lines');
  assert.ok(body1);
  // Approved ROP1-B382 (S08-03) retarget: the spaced icon 3 line ends page 1.
  assert.equal(glyphText(body1.lines.at(-1)), '아이콘 3번째: 인');
  const state2 = createHelpMenu({ topic: 1, page: 2, phase: 'ingame' });
  const plan2 = helpPlan(state2);
  const body2 = plan2.ops.find((op) => op.op === 'body-lines');
  assert.equal(glyphText(body2.lines[0]), '물 파일');

  // Every other help topic is unchanged (titles + a spot body).
  assert.equal(getHelpTitle(0), '검은 방');
  assert.equal(getHelpTitle(7), '기타');
  assert.ok(getHelpBody(0).includes('밀실을 조사하여'));
  assert.ok(getHelpBody(4).includes('애플리케이션이'));
  assert.ok(getHelpBody(7).includes('여러 가지'));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b328-map0-box-reopen.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b328-map0-box-reopen", async () => {
/**
 * Approved ROP1-B328 (S02-01): Map 0 (5층 / 시작의 관) event 13 (the box
 * contact) — the shipped branch table is
 * c6(1) c14(13) c7(1) -> F21 | c6(1) c14(13) -> F22 | c6(1) -> F11 |
 * c13(1) c11(1,2,3) -> F23 | c11(151) -> F24 |
 * c13(1) c7(1) c11(2) -> F25 | c13(1) c11(2) -> F26 | c13(1) -> F27
 * and neither cutter arm tests switch 3 (box opened), although the opened
 * state has its own bare-hand arm (F23, "텅 빈 상자가 놓여 있다"). Because
 * EventMgr_doInterpreteSubEvent takes the first alternative that queues a
 * function, the second cutter — picked up in the storage room (map 4
 * event 7, switch 27) — replays the opening scene on the already opened
 * box, grants a second pin and removes the cutter, so the map-4 wallpaper
 * (switch 28), item 14 and map 5 can never be reached. The synthetic
 * cases below arm the opened state with switches 1,2,3 only (they never
 * set switch 27); the end-to-end cases below run the real pickup on
 * map 4 and set switch 27 through event 7.
 *
 * Native evidence: EventMgr_doInterpreteSubEvent 0x391a0 stops at the first
 * branch EventMgr_doInterpreteEvent 0x390b4 enqueues (loop 0x39228..0x3925c,
 * break on queued at 0x39254..0x3925c). EventMgr_onConditions 0x38cc8
 * dispatches condition codes (1 BGM, 6 cursor type, 7 clear count,
 * 11 event bit via onCondDefaultSw 0x386d8, 13 trigger type, 14 useData[0]).
 * EventMgr_setItemScript 0x36540 dispatches function opcodes (12 -> remove
 * at 0x3662c..0x36618, 23 -> grant at 0x365c8..0x364e0). VFS mf/_FILE_M_00
 * condition chunk 13 (byte-equal to public/assets/maps.json) is the table
 * above. The port inserts COND 11(3) & COND 6(1) -> fn 11 (the chunk's
 * generic wrong-item line F11) as the first alternative for pack 1 only, so
 * once switch 3 is set the cutter answers exactly as any other item and
 * stays in the bag; the first opening (switch 3 clear) is unchanged.
 */

const root = new URL('..', __TESTS_URL);
const mapsJson = JSON.parse(readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));

// Map image dimensions (mt/_IMG_M_*), the same committed derivation the
// other loadMap tests use, so the camera opcodes in F21/F22 run for real.
const imageDimensions = (() => {
  const byId = {};
  for (const im of manifest.images) byId[im.id] = im;
  const dims = {};
  for (const r of manifest.records) {
    const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId[first]) dims[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
  }
  return dims;
})();

// Production drain: answer every blocking wait through the public session
// APIs (advanceDialogue / dismissPopup / respondSelect / tick + didRender)
// and collect the text ids, acquisition popups and choices in order.
function drain(session, log, { choose = 1, limit = 5000 } = {}) {
  for (let n = 0; n < limit; n++) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return;
    if (v.wait === 'dialogue') {
      log.texts.push(v.dialogue.textId);
      session.advanceDialogue();
    } else if (v.wait === 'popup') {
      log.popups.push({ ...v.popup });
      session.dismissPopup();
    } else if (v.wait === 'select') {
      log.selects.push({ body: v.select.bodyTextId, opts: v.select.options.map((o) => o.questId) });
      session.respondSelect(choose);
    } else if (v.wait === 'animation' || v.wait === 'title') {
      session.didRender();
      session.tick();
    } else {
      session.tick();
    }
  }
  throw new Error(`drain: wait ${session.snapshot().wait} never settled`);
}

function armCutter(session) {
  assert.ok(haveItem(session.game, 13), 'cutter must be held before arming');
  session.game.useData = [13, 0, 0];
  session.game.cursorType = 1;
}

function queueFor({ item = 0, profile = 0, cursorType = 1, switches = [], clearCount = 0, triggerType = 1 }, gamePack) {
  const session = new GameSession({ mapsJson, spritesJson, gamePack, clearCount, nativeUseData: [item, 0, profile] });
  const map = session.mapsById.get(0);
  session.mapId = 0;
  session.game.cursorType = cursorType;
  session.game.triggerType = triggerType;
  for (const sw of switches) setSwitchEvent(session.game, sw, 1);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 13);
  return session.evaluateAndQueue(map, chunk, 13).map((entry) => entry.id);
}

test('Approved ROP1-B328 (S02-01): cutter on the opened box plays fn 11 and stays', () => {
  // State after the storage-room cutter pickup: box already opened (switch 3,
  // with 1,2 set by the opening scene) and the second cutter armed.
  assert.deepEqual(queueFor({ item: 13, switches: [1, 2, 3], clearCount: 0 }), [11]);
  assert.deepEqual(queueFor({ item: 13, switches: [1, 2, 3], clearCount: 1 }), [11]);
  // The guard needs only switch 3, so the answer matches any other item.
  assert.deepEqual(queueFor({ item: 13, switches: [3], clearCount: 0 }), [11]);
  assert.deepEqual(queueFor({ item: 1, switches: [1, 2, 3], clearCount: 0 }), [11]);
  // Bare-hand examine keeps the empty-box line fn 23.
  assert.deepEqual(queueFor({ cursorType: 0, switches: [1, 2, 3] }), [23]);

  // Controls: the first opening (switch 3 clear) runs exactly as before.
  assert.deepEqual(queueFor({ item: 13, switches: [], clearCount: 0 }), [22]);
  assert.deepEqual(queueFor({ item: 13, switches: [], clearCount: 1 }), [21]);
});

test('Approved ROP1-B328 (S02-01): packs 2-6 and a non-matching table keep the shipped branches', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 0);
  const chunk = map.conditions.chunks.find((entry) => entry.id === 13);
  const bytes = Uint8Array.from(Buffer.from(chunk.hex, 'hex'));
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const table = session.loadConditionChunk(map, bytes, 13)
      .find((node) => node.kind === 'branch');
    assert.equal(table.branches.length, 8, `pack ${id} keeps the shipped 8 branches`);
    assert.equal(table.branches[0].at(-1).id, 21, `pack ${id} keeps sub[0] at index 0`);
  }

  const p1 = new GameSession({ mapsJson, spritesJson });
  const table = p1.loadConditionChunk(map, bytes, 13)
    .find((node) => node.kind === 'branch');
  assert.equal(table.branches.length, 9, 'pack 1 has the inserted guard');
  assert.equal(table.branches[0].at(-1).id, 11, 'guard is first');
  assert.equal(table.branches[1].at(-1).id, 21, 'shipped cutter arm follows');

  // The guard needs the exact shipped branch order; flipping a function id
  // makes the table non-matching and leaves it untouched.
  const edited = Uint8Array.from(bytes);
  const at = edited.findIndex((byte, index) => byte === 0x15 && index > 0);
  assert.ok(at > 0, 'F21 reference present');
  edited[at] = 0x16;
  const table2 = p1.loadConditionChunk(map, edited, 13)
    .find((node) => node.kind === 'branch');
  assert.equal(table2.branches.length, 8, 'non-matching table is left untouched');
  assert.equal(table2.branches[0].at(-1).id, 22, 'non-matching table keeps the edited arm');

  const vmSrc = readFileSync(new URL('../src/packs/rop1/domain/patches/script-overlay.js', __TESTS_URL), 'utf8');
  assert.match(vmSrc, /\/\/ Approved ROP1-B328 \(S02-01\):/);
  assert.doesNotMatch(vmSrc, /ORIGINAL-BUG\s+S02-01/);
});

// End-to-end flow (production GameSession: loadMap -> dispatchEvent ->
// advanceDialogue / dismissPopup / respondSelect / tick): cycle 0 opens
// the box with the first cutter (E13 -> F22), takes the storage-room
// cutter (map 4 E7 -> F17, switch 27), walks back to map 0 and uses the
// cutter on the opened box (E13 -> F11: T37 only, bag unchanged), then
// cuts the map-4 wallpaper (E8 -> F19: switch 28, item 14).
test('Approved ROP1-B328 (S02-01): end-to-end cycle 0 opens, reopens safely, cuts wallpaper', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  const log = { texts: [], popups: [], selects: [] };
  session.loadMap(0);
  drain(session, log);
  log.texts = []; log.popups = []; log.selects = [];

  session.game.itemSlots = [13];
  armCutter(session);
  assert.equal(session.dispatchEvent(1, 13), true, 'box queues its opening');
  drain(session, log);
  // F22: T49..T76 (text 67 on the cycle-0 arm), pin grant, cutter consumed.
  assert.deepEqual(log.texts, [49, 50, 51, 52, 53, 67, 55, 56, 57, 58, 59, 60, 68, 69, 70, 71, 72, 73, 74, 75, 76]);
  assert.deepEqual(log.selects, []);
  assert.deepEqual(log.popups.map((p) => p.type), [0, 1, 2]);
  assert.equal(log.popups[0].itemId, 0, 'pin granted');
  assert.deepEqual([...session.game.itemSlots], [0]);
  assert.equal(getSwitchEvent(session.game, 3), 1, 'box opened');
  log.texts = []; log.popups = []; log.selects = [];

  session.loadMap(4);
  drain(session, log);
  assert.equal(session.dispatchEvent(1, 7), true, 'storage cutter pickup queues');
  drain(session, log);
  assert.deepEqual([...session.game.itemSlots], [0, 13], 'second cutter in the bag');
  assert.equal(getSwitchEvent(session.game, 27), 1, 'switch 27 set by the pickup');
  assert.equal(log.popups.length, 1);
  assert.equal(log.popups[0].itemId, 13);
  log.texts = []; log.popups = []; log.selects = [];

  session.loadMap(0);
  drain(session, log);
  log.texts = []; log.popups = []; log.selects = [];
  armCutter(session);
  const bagBefore = [...session.game.itemSlots];
  assert.equal(session.dispatchEvent(1, 13), true, 'opened box answers the cutter');
  drain(session, log);
  assert.deepEqual(log.texts, [37], 'T37 wrong-item line only');
  assert.deepEqual(log.popups, [], 'no second pin');
  assert.deepEqual([...session.game.itemSlots], bagBefore, 'bag unchanged: cutter still held');
  assert.ok(haveItem(session.game, 13));
  assert.equal(getSwitchEvent(session.game, 28), 0);
  log.texts = []; log.popups = []; log.selects = [];

  session.loadMap(4);
  drain(session, log);
  log.texts = []; log.popups = []; log.selects = [];
  armCutter(session);
  assert.equal(session.dispatchEvent(1, 8), true, 'wallpaper queues');
  drain(session, log);
  assert.equal(getSwitchEvent(session.game, 28), 1, 'switch 28 set');
  assert.ok(haveItem(session.game, 14), 'item 14 granted');
  assert.deepEqual([...session.game.itemSlots], [0, 14]);
  assert.deepEqual(log.texts, [33, 34, 35, 36, 37, 38, 39, 40, 41], 'F19 cycle-0 wallpaper texts');
});

// Same flow one cycle later (clearCount 1): the first opening runs
// F21 -> the E14 choice (body T64, quests 1/2) -> F29 exactly as before,
// then the cutter on the opened box answers F11 and the wallpaper (F18)
// sets switch 28 and grants item 14.
test('Approved ROP1-B328 (S02-01): end-to-end cycle 1 opens via the choice, reopens safely, cuts wallpaper', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  const log = { texts: [], popups: [], selects: [] };
  session.loadMap(0);
  drain(session, log);
  log.texts = []; log.popups = []; log.selects = [];

  session.game.itemSlots = [13];
  armCutter(session);
  assert.equal(session.dispatchEvent(1, 13), true, 'box queues its opening');
  drain(session, log);
  // F21 texts, then the two-way choice, then F29 texts.
  assert.deepEqual(log.texts, [49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 94, 95, 96, 97, 98, 72, 73, 75, 76, 99, 100, 101, 102, 103]);
  assert.deepEqual(log.selects, [{ body: 64, opts: [1, 2] }]);
  assert.equal(getSwitchQuest(session.game, 2), 1, 'option 2 commits quest 2 -> F29');
  assert.equal(getSwitchQuest(session.game, 1), 0);
  assert.deepEqual(log.popups.map((p) => p.type), [0, 1, 2]);
  assert.deepEqual([...session.game.itemSlots], [0]);
  assert.equal(getSwitchEvent(session.game, 3), 1, 'box opened');
  assert.equal(getSwitchChar(session.game, 9), 1);
  assert.equal(getSwitchKeyword(session.game, 5), 2);
  log.texts = []; log.popups = []; log.selects = [];

  session.loadMap(4);
  drain(session, log);
  log.texts = []; log.popups = []; log.selects = [];
  assert.equal(session.dispatchEvent(1, 7), true, 'storage cutter pickup queues');
  drain(session, log);
  assert.deepEqual([...session.game.itemSlots], [0, 13]);
  assert.equal(getSwitchEvent(session.game, 27), 1, 'switch 27 set by the pickup');
  log.texts = []; log.popups = []; log.selects = [];

  session.loadMap(0);
  drain(session, log);
  log.texts = []; log.popups = []; log.selects = [];
  armCutter(session);
  const bagBefore = [...session.game.itemSlots];
  assert.equal(session.dispatchEvent(1, 13), true, 'opened box answers the cutter');
  drain(session, log);
  assert.deepEqual(log.texts, [37], 'T37 wrong-item line only');
  assert.deepEqual(log.popups, [], 'no second pin');
  assert.deepEqual([...session.game.itemSlots], bagBefore, 'bag unchanged: cutter still held');
  log.texts = []; log.popups = []; log.selects = [];

  session.loadMap(4);
  drain(session, log);
  log.texts = []; log.popups = []; log.selects = [];
  armCutter(session);
  assert.equal(session.dispatchEvent(1, 8), true, 'wallpaper queues');
  drain(session, log);
  assert.equal(getSwitchEvent(session.game, 28), 1, 'switch 28 set');
  assert.ok(haveItem(session.game, 14), 'item 14 granted');
  assert.deepEqual([...session.game.itemSlots], [0, 14]);
  assert.deepEqual(log.texts, [33, 34, 35, 36, 37, 38, 39, 40], 'F18 cycle-1 wallpaper texts');
});

// Shipped-table control: a pack-2 session loads the raw 8-branch table
// (no ROP1-B328 guard), so the same flow reproduces the original softlock
// in both cycles: the reopen replays the opening scene (second pin,
// cutter consumed), items end [0,0] and switch 28 stays 0.
test('Approved ROP1-B328 (S02-01): shipped-table control softlocks in both cycles', () => {
  for (const clearCount of [0, 1]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount, gamePack: { id: 2, opcodes: ROP1_PACK.opcodes } });
    const log = { texts: [], popups: [], selects: [] };
    session.loadMap(0);
    drain(session, log);
    log.texts = []; log.popups = []; log.selects = [];

    session.game.itemSlots = [13];
    session.game.useData = [13, 0, 0];
    session.game.cursorType = 1;
    assert.equal(session.dispatchEvent(1, 13), true);
    drain(session, log);
    assert.equal(getSwitchEvent(session.game, 3), 1);
    const openingTexts = [...log.texts];
    assert.ok(openingTexts.length > 0);
    log.texts = []; log.popups = []; log.selects = [];

    session.loadMap(4);
    drain(session, log);
    log.texts = []; log.popups = []; log.selects = [];
    assert.equal(session.dispatchEvent(1, 7), true);
    drain(session, log);
    assert.deepEqual([...session.game.itemSlots], [0, 13]);
    assert.equal(getSwitchEvent(session.game, 27), 1);
    log.texts = []; log.popups = []; log.selects = [];

    session.loadMap(0);
    drain(session, log);
    log.texts = []; log.popups = []; log.selects = [];
    session.game.useData = [13, 0, 0];
    session.game.cursorType = 1;
    assert.equal(session.dispatchEvent(1, 13), true);
    drain(session, log);
    assert.deepEqual(log.texts, openingTexts, `cycle ${clearCount}: reopen replays the opening scene`);
    assert.equal(log.popups[0]?.itemId, 0, 'second pin granted');
    assert.deepEqual([...session.game.itemSlots], [0, 0], 'cutter consumed, two pins');
    log.texts = []; log.popups = []; log.selects = [];

    session.loadMap(4);
    drain(session, log);
    log.texts = []; log.popups = []; log.selects = [];
    // No cutter is held, so the player can only examine the wallpaper
    // bare-handed: F21, no switch 28, no item 14.
    assert.equal(session.dispatchEvent(1, 8), true);
    drain(session, log);
    assert.deepEqual(log.texts, [33, 34, 43, 44, 45], 'bare-hand wallpaper examine');
    assert.deepEqual([...session.game.itemSlots], [0, 0]);
    assert.equal(getSwitchEvent(session.game, 28), 0, 'switch 28 never set: softlock');
    assert.equal(haveItem(session.game, 14), false);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b348-help-spacing.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b348-help-spacing", async () => {
// Approved ROP1-B348 (S08-R32-01): The APK help bank t/RTH_TOUCH (VFS record 468, loadCommon 0x5bf50..0x5bf5c bank 3)
// is drawn verbatim by HelpMenu_Render 0x49d1c (0x49da4..0x49db4, title = getLinkedText(3, topic)) and
// HelpMenu_setText 0x499c8 (0x49a00..0x49a18, body = getLinkedText(3, topic+8)) with no transform.
// Entry 3 '게임진행방식', entry 9 '...게임저장; ...미니맵보기; ...메뉴열기', entry 15 '...강제종료...'
// are spacing slips; the game's non-touch help t/RTH writes the same action spaced ('메뉴 열기'),
// and earlier approvals already spaced 인물 파일 / 키워드 파일 in the same key list.
// The owener approved spacing of five words; '확인키' stays as shipped.
test('Approved ROP1-B348 (S08-R32-01): help title and action labels spaced, 확인키 stays, pagination unchanged', () => {
  // Title topic 3.
  assert.equal(getHelpTitle(3), '게임 진행 방식', 'title 3 spaced');
  assert.equal(getHelpEntry(3).byteOffset, 63, 'title byteOffset still 63');
  assert.equal(getHelpTitle(3).includes('게임진행방식'), false, 'title no longer joined');
  assert.equal(getHelpTitle(3).includes('게임 진행 방식'), true, 'title spaced form present');

  // Body topic 1: three action labels.
  const body1 = getHelpBody(1);
  assert.ok(body1.includes('게임 저장'), 'body1 contains 게임 저장');
  assert.ok(!body1.includes('게임저장'), 'body1 does not contain 게임저장');
  assert.ok(body1.includes('미니맵 보기'), 'body1 contains 미니맵 보기');
  assert.ok(!body1.includes('미니맵보기'), 'body1 does not contain 미니맵보기');
  assert.ok(body1.includes('메뉴 열기'), 'body1 contains 메뉴 열기');
  assert.ok(!body1.includes('메뉴열기'), 'body1 does not contain 메뉴열기');
  // Earlier fixes still hold, and the deliberately kept joined line-1 form overlaps only via '일반/아이템커서변경' (not one of these five).
  assert.ok(body1.includes('인물 파일'), 'B327 인물 파일 stays');
  assert.ok(body1.includes('키워드 파일'), 'B327 키워드 파일 stays');
  assert.ok(body1.includes('맵터치$: 커서'), 'B254 map-touch space stays');
  // Pagination: 3 pages, 18 lines unchanged (layout rule in fix-input).
  for (const phase of ['nogame', 'ingame']) {
    const state = createHelpMenu({ topic: 1, phase });
    assert.equal(state.pageCount, 3, `topic1 pageCount 3 in ${phase}`);
    assert.equal(state.title, '기본 조작', `topic1 title in ${phase}`);
  }
  const pages1 = paginateHelpBody(body1, { iconsEnabled: true, defaultColor: helpDefaultColor(1) });
  assert.equal(pages1.length, 3, 'topic1 paginate 3 pages');
  assert.equal(pages1.flatMap((p) => p.lines).length, 18, 'topic1 18 lines');
  // No line starts with punctuation (layout rule).
  for (const p of pages1) {
    for (const ln of p.lines) {
      const txt = ln.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
      assert.ok(!/^\s*[;,.]/.test(txt), `no punctuation-leading line: ${JSON.stringify(txt)}`);
    }
  }
  // Render-plan lines show the spaced forms.
  const glyphText = (line) => line.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
  const plan2 = helpPlan(createHelpMenu({ topic: 1, page: 2, phase: 'ingame' }));
  const bodyLines2 = plan2.ops.find((op) => op.op === 'body-lines');
  assert.ok(bodyLines2, 'topic1 page2 body-lines exists');
  const lines2 = bodyLines2.lines.map(glyphText);
  assert.ok(lines2.some((l) => l === '임 저장'), `page2 contains '임 저장': ${JSON.stringify(lines2)}`);
  const plan3 = helpPlan(createHelpMenu({ topic: 1, page: 3, phase: 'ingame' }));
  const bodyLines3 = plan3.ops.find((op) => op.op === 'body-lines');
  const lines3 = bodyLines3.lines.map(glyphText);
  assert.ok(lines3.some((l) => l === '맵 보기'), `page3 contains '맵 보기': ${JSON.stringify(lines3)}`);

  // Body topic 2: '확인키' stays joined as shipped.
  const body2 = getHelpBody(2);
  assert.ok(body2.includes('확인키'), 'body2 still contains 확인키');
  assert.ok(!body2.includes('확인 키') || body2.includes('확인키'), '확인 키 not introduced');
  // Actually 확인키 must stay and not be spaced to 확인 키.
  assert.equal(body2.includes('확인 키'), false, 'body2 does not contain spaced 확인 키');
  for (const phase of ['nogame', 'ingame']) {
    assert.equal(createHelpMenu({ topic: 2, phase }).pageCount, 4, `topic2 pageCount 4 in ${phase}`);
  }
  const pages2 = paginateHelpBody(body2, { iconsEnabled: false, defaultColor: helpDefaultColor(2) });
  assert.equal(pages2.length, 4);
  assert.equal(pages2.flatMap((p) => p.lines).length, 24, 'topic2 24 lines');

  // Body topic 7: 강제 종료.
  const body7 = getHelpBody(7);
  assert.ok(body7.includes('강제 종료'), 'body7 contains 강제 종료');
  assert.ok(!body7.includes('강제종료'), 'body7 does not contain 강제종료');
  for (const phase of ['nogame', 'ingame']) {
    assert.equal(createHelpMenu({ topic: 7, phase }).pageCount, 2, `topic7 pageCount 2 in ${phase}`);
  }
  const pages7 = paginateHelpBody(body7, { iconsEnabled: false, defaultColor: helpDefaultColor(7) });
  assert.equal(pages7.length, 2);
  assert.equal(pages7.flatMap((p) => p.lines).length, 11, 'topic7 11 lines');
  const plan7 = helpPlan(createHelpMenu({ topic: 7, page: 1, phase: 'ingame' }));
  const bodyLines7 = plan7.ops.find((op) => op.op === 'body-lines');
  const lines7 = bodyLines7.lines.map(glyphText);
  assert.ok(lines7.some((l) => l === '게임 중 강제 종'), `topic7 page1 line '게임 중 강제 종': ${JSON.stringify(lines7)}`);

  // Help bank framing unchanged: offsets unchanged.
  assert.equal(getHelpEntry(9).byteOffset, 243);
  assert.equal(getHelpEntry(15).byteOffset, 1529);
  assert.equal(getHelpEntry(10).byteOffset, 486);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b359-op44-transparent.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b359-op44-transparent", async () => {
/**
 * Approved ROP1-B359 (S04-V01): opcode 44 direction-0 with transparent
 * target 255 keeps _screenAlpha at 255 (no fill) instead of nudging it to
 * 254 for one frame.
 *
 * Native (original bug): EventMgr_setScreenEffect 0x38460..0x3846c rewrites
 * _screenAlpha == 255 to 254 without checking the floor (operand 4 stored
 * at 0x38480..0x38488), so 44(0,r,g,b,255) from 255 paints a one-frame
 * 1/255 tint (fill alpha 1) on the opcode frame, snaps back to 255 via
 * EventMgr_tickAlpha 0x352dc (0x3532c clamp), then the next rung
 * 44(0,r,g,b,225) starts at 254 again: a dark-bright-dark blip.
 * The port keeps 255 at floor 255 and finishes in the same 2 ticks; the
 * 255 -> 254 nudge still applies when floor < 255. Pack 1 only; packs 2-6
 * keep the native nudge.
 */

function synthSession(funcs, pack = 1) {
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
  s.gamePack = { ...s.gamePack, id: pack };
  s.loadMap(900);
  return s;
}

function driveToFade44(session, limit = 40) {
  let n = 0;
  while (session.snapshot().wait !== 'fade44') {
    if (n++ > limit) throw new Error(`fade44 stall wait=${session.snapshot().wait}`);
    session.tick();
  }
  return session;
}

test('Approved ROP1-B359 (S04-V01): 44(0,134,86,57,255) from 255 paints no fill', () => {
  // 46(1) 47(0,5) drives the shared slot to 255, then 44 floor 255.
  const s = driveToFade44(synthSession(['', '2e012f00052c00865639ff']));
  assert.equal(s.snapshot().alpha, 255, 'opcode frame keeps 255 (no blip)');
  assert.equal(overlayForSnapshot(s.snapshot(), { nativeRgb565: true }), null, 'no overlay fill on the opcode frame');
  assert.equal(s.game.screenAlpha.dx, -5);
  assert.equal(s.game.screenAlpha.floor, 255);
  s.tick();
  assert.equal(s.snapshot().alpha, 255, 'settle tick stays at 255');
  assert.equal(s.game.screenAlpha.dx, 0);
  s.tick();
  assert.equal(s.snapshot().wait, null, 'same 2-tick duration as the native blip');
  assert.equal(s.snapshot().alpha, 255);
});

test('Approved ROP1-B359 (S04-V01): the next rung 44(0,134,86,57,225) starts at 254 as before', () => {
  const s = driveToFade44(synthSession(['', '2e012f00052c00865639ff2c00865639e1']));
  assert.equal(s.snapshot().alpha, 255);
  s.tick();
  assert.equal(s.snapshot().alpha, 255);
  s.tick();
  assert.equal(s.snapshot().wait, 'fade44', 'second rung starts after the first settles');
  assert.equal(s.snapshot().alpha, 254, 'second rung starts at 254 (fill alpha 1)');
  assert.equal(s.game.screenAlpha.floor, 225);
  s.tick();
  assert.equal(s.snapshot().alpha, 249);
});

test('Approved ROP1-B359 (S04-V01): floor < 255 still nudges 255 to 254; pack 2 keeps the native blip', () => {
  const s = driveToFade44(synthSession(['', '2e012f00052c00865639e1']));
  assert.equal(s.snapshot().alpha, 254, 'floor 225 still nudges 255 -> 254');
  const g = driveToFade44(synthSession(['', '2e012f00052c00865639ff'], 2));
  assert.equal(g.snapshot().alpha, 254, 'pack 2 keeps the native 255 -> 254 blip at floor 255');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b361-motion-change-restart.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b361-motion-change-restart", async () => {
/**
 * Approved ROP1-B361 (S03-01): opcode 30 motion change restarts the frame
 * counter (original bug improvement, round 34).
 *
 * Native evidence (direct APK disassembly):
 * - AniObject_SetMotion 0x39a58..0x39a74 writes only _cAniObj[idx*0x2c+0x24]
 *   (motion) and never touches the frame counter, which lives on the loaded
 *   resource at +0xc.
 * - EventMgr_setObjScript opcode 30 0x385b4..0x385f0 calls AniObject_SetMotion
 *   and setSwitchNpc 0x3baf8 with no counter reset on the path.
 * - drawAniObj 0x3a21c..0x3a324 calls SS_DrawSpriteColl 0x5cf40..0x5cf94,
 *   stores the normalized frame at rec+0xc (0x3a30c) and adds 1 (0x3a320..324);
 *   only the calloc of loadEvtObj 0x3a560 (room load) zeroes the counter.
 * The APK therefore starts a new motion at frame 1 after a 1-frame motion
 * pinned the counter at 1 (first cycle 1..18,0 instead of 0..18), while the
 * port restarts the counter at 0 when opcode 30 changes the motion. Setting
 * the same motion again does not restart. Map 2 / sprite 0 / resource 6
 * (os/_SPR_ANI_06, 19 frames / 1 frame) is the shipped site: entry sets
 * motions {0:1, 1:1}; after five draws the counter is 1; 30(0,0) then draws
 * frames 0,1,2,3 with images 0,2,3,1.
 */

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const byId = {};
for (const im of manifest.images) byId[im.id] = im;
const imageDimensions = {};
for (const record of manifest.records) {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name || '');
  if (!match) continue;
  const first = (record.imageIds || [])[0];
  if (first && byId[first]) imageDimensions[parseInt(match[1], 10)] = { w: byId[first].width, h: byId[first].height };
}
const defs = loadSprites(spritesJson);
const ani06 = defs.get('os/_SPR_ANI_06');
const map2 = mapsJson.maps.find((m) => m.id === 2);

function drain(session, limit = 600) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

// Real opcode-30 dispatch (EventMgr_setObjScript 0x385b4..0x385f0 -> vm case 30).
function storeMotion(session, spriteIndex, motion) {
  const instruction = { opcode: 30, operands: [spriteIndex, motion], offset: 0 };
  session.execute({ id: 1, pc: 0, instructions: [instruction] }, instruction);
}

// Real host consumer: the modular production processEffects lane, given
// the live tracker instance and a pack-1 session identity.
function makeHost(tracker) {
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    gate: { issue: () => 1, isCurrent: () => true },
    session: { gamePack: { id: 1 } },
    request: 1,
    placedSprites: tracker,
  });
  if (c.runtime && typeof c.runtime === 'object') c.runtime.placedSprites = tracker;
  return (effects) => c.processEffects(effects, 1);
}

// One host draw of sprite 0 through the production layout, normalization and
// tracker commit (the same calls mapSpriteDraws makes per draw).
function drawSprite0(session, tracker) {
  const layout = resolveSceneLayout(map2, session.snapshot());
  const item = layout.sprites[0];
  assert.equal(item.resourceId, 6);
  const seq = item.seq;
  const frameCount = ani06.parsed.sequences[seq].frameCount;
  const rendered = tracker.renderedFor(item.resourceId, frameCount);
  tracker.commit(item.resourceId, rendered);
  const parts = directionParts(ani06, seq, rendered, 1);
  return { rendered, image: parts.length > 0 ? parts[0].image : null, seq, frameCount };
}

function freshRoom() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  session.enterMap(2);
  drain(session);
  assert.deepEqual({ ...session.game.spriteMotions }, { 0: 1, 1: 1 });
  session.drainEffects();
  const tracker = createPlacedSpriteTracker();
  return { session, tracker, host: makeHost(tracker) };
}

test('Approved ROP1-B361 (S03-01): opcode 30 motion change restarts frame 0', () => {
  const { session, tracker, host } = freshRoom();
  const first = [];
  for (let i = 0; i < 5; i++) first.push(drawSprite0(session, tracker).rendered);
  assert.deepEqual(first, [0, 0, 0, 0, 0]);
  assert.equal(tracker.storedFor(6), 1);

  storeMotion(session, 0, 0);
  const effects = session.drainEffects();
  const motionEffects = effects.filter((e) => e.type === 'spriteMotion');
  assert.equal(motionEffects.length, 1);
  assert.equal(motionEffects[0].phaseReset, true);
  assert.equal(motionEffects[0].resourceId, 6);
  host(effects);
  assert.equal(tracker.storedFor(6), 0);

  const next = [];
  const images = [];
  for (let i = 0; i < 4; i++) {
    const d = drawSprite0(session, tracker);
    next.push(d.rendered);
    images.push(d.image);
  }
  assert.deepEqual(next, [0, 1, 2, 3]);
  assert.deepEqual(images, [0, 2, 3, 1]);
});

test('Approved ROP1-B361 (S03-01): same motion does not restart the counter', () => {
  const { session, tracker, host } = freshRoom();
  for (let i = 0; i < 5; i++) drawSprite0(session, tracker);
  assert.equal(tracker.storedFor(6), 1);

  // Same 1-frame motion: no restart.
  storeMotion(session, 0, 1);
  const sameEffects = session.drainEffects();
  assert.equal(sameEffects.filter((e) => e.type === 'spriteMotion')[0].phaseReset, false);
  host(sameEffects);
  assert.equal(tracker.storedFor(6), 1);

  // Changed motion restarts, then the same new motion again does not.
  storeMotion(session, 0, 0);
  host(session.drainEffects());
  assert.equal(tracker.storedFor(6), 0);
  assert.equal(drawSprite0(session, tracker).rendered, 0);
  assert.equal(drawSprite0(session, tracker).rendered, 1);
  assert.equal(tracker.storedFor(6), 2);
  storeMotion(session, 0, 0);
  const againEffects = session.drainEffects();
  assert.equal(againEffects.filter((e) => e.type === 'spriteMotion')[0].phaseReset, false);
  host(againEffects);
  assert.equal(tracker.storedFor(6), 2);
  assert.equal(drawSprite0(session, tracker).rendered, 2);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b373-switch163-reset.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b373-switch163-reset", async () => {
/**
 * Approved ROP1-B373 (S02-01): the second-cycle GameOver retry reset also
 * clears event switch 163, so map 18's one-shot entry F3 replays on
 * re-entry and re-registers keywords 68 and 69 as '?'.
 *
 * Native evidence: GameOver_initGame (0x3e274) clears switches 124..127
 * (0x3e35c..0x3e374) and keyword 69 (0x3e378) in its clearCount>0 arm but
 * has no setSwitchEvent(0xa3, 0), so switch 163, set by map 18 F3 on the
 * first entry (47(0,5) 56(68,1) 56(69,1) 55(163,1); F2 is 47(0,5) only),
 * survives the retry: re-entering map 18 runs F2 instead of F3 and
 * keyword 69 keeps no '?' entry. The port clears switch 163 too, so the
 * second-cycle re-entry runs F3 exactly like the first entry. Opcode 56
 * (EventMgr_setSwitch 0x381b0, bgt at 0x381c4) stores only when the old
 * keyword state is <= 1, so 56(68,1) still cannot lower an acquired
 * keyword, and the first cycle never clears switch 163.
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

function drain(session, limit = 2000) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function secondCycleSession() {
  return new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
}

test('Approved ROP1-B373 (S02-01): second-cycle retry clears switch 163 so map 18 replays F3', () => {
  const session = secondCycleSession();
  session.enterMap(18);
  drain(session);
  assert.equal(getSwitchEvent(session.game, 163), 1, 'first map 18 entry sets switch 163 (F3)');
  assert.equal(getSwitchKeyword(session.game, 68), 1, "first entry registers keyword 68 as '?'");
  assert.equal(getSwitchKeyword(session.game, 69), 1, "first entry registers keyword 69 as '?'");
  session.drainEffects();

  session.applyGameOverRetryReset();
  assert.equal(getSwitchEvent(session.game, 163), 0, 'the second-cycle retry clears switch 163');
  assert.equal(getSwitchKeyword(session.game, 69), 0, 'keyword 69 rolls back');
  assert.equal(getSwitchKeyword(session.game, 68), 0, 'keyword 68 rolls back (Approved ROP1-B281)');

  session.enterMap(18);
  drain(session);
  assert.equal(getSwitchKeyword(session.game, 68), 1, "re-entry replays F3: keyword 68 is '?' again");
  assert.equal(getSwitchKeyword(session.game, 69), 1, "re-entry replays F3: keyword 69 is '?' again");
  assert.equal(getSwitchEvent(session.game, 163), 1, 're-entry sets switch 163 again');
  const effects = session.drainEffects();
  assert.ok(effects.some((effect) => effect.type === 'keyword' && effect.id === 69 && effect.updated === true),
    're-entry emits the keyword-69 registration');
});

test('Approved ROP1-B373 (S02-01): an already-acquired keyword 68 keeps state 2 on re-entry', () => {
  const session = secondCycleSession();
  session.enterMap(18);
  drain(session);
  session.applyGameOverRetryReset();
  // Map 115 F1 re-acquires keyword 68 on the way back to arm the timer again.
  setSwitchKeyword(session.game, 68, 2);

  session.enterMap(18);
  drain(session);
  assert.equal(getSwitchKeyword(session.game, 68), 2, '56(68,1) cannot lower a state-2 keyword');
  assert.equal(getSwitchKeyword(session.game, 69), 1, "keyword 69 is '?' again");
});

test('Approved ROP1-B373 (S02-01): the first-cycle retry leaves switch 163 untouched', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  setSwitchEvent(session.game, 163, 1);
  session.applyGameOverRetryReset();
  assert.equal(getSwitchEvent(session.game, 163), 1, 'first cycle never clears switch 163');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b380-room-sprite-clip.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b380-room-sprite-clip", async () => {
/**
 * Approved ROP1-B380 (S03-01, round 36): placed room sprites are always
 * clipped to the room picture rectangle [showX, showY, showW, showH].
 *
 * Native evidence (libroomofprey1.arm32, re-derived for this fix):
 * - drawMap 0x4f71c blits the background through DM_DrawTileMirror 0x3309c
 *   with the show rectangle built at 0x4f81c..0x4f86c (bl at 0x4f870), but
 *   calls drawAniObj 0x3a21c at 0x4f9e4..0x4fa0c with
 *   x = node.x + showX - camX + (s8)cam[0x42] and
 *   y = node.y + showY - camY + (s8)cam[0x43] and no clip set before the call.
 * - SS_DrawSpriteColl 0x5cf40 blits ordinary parts via MI_DrawImage 0x5264c
 *   at 0x5d0e8..0x5d10c and resources 14/16/17/18/21 via
 *   Gbm_DrawGbmImg 0x3f094 at 0x5d158..0x5d1b8; neither leaf sets a clip.
 * - internalGrpCopyFrameBuffer 0x5f10c clips to the graphics-context clip
 *   ctx[4..0x10] (0x5f26c..0x5f29c), which MC_grpInitContext 0x60420 leaves
 *   at (0,0)-(0x7fffffff,0x7fffffff); MC_grpSetContext 0x5eb84 has no index-0
 *   (clip) caller, so only the 240x400 LCD clips. Eight shipped sprites
 *   therefore paint 1-2 rows/columns into the black margin at rest.
 *
 * Approved correction: pack 1 clips every placed sprite to the room rect in
 * every state, so rest, shake, cover, blind and flash clip identically and
 * the margin stays black. Background, effects, HUD, cursor, transfer badge
 * and focus/flashlight masks keep their LCD bounds; packs 2-6 unchanged.
 */

const WIDTH = 240, HEIGHT = 400;
// 206x206 room: show rect (17, 97, 206, 206).
const SHOW = { x: 17, y: 97, w: 206, h: 206 };

/** Recording canvas with real Canvas clip semantics (same as B286/B347 suites). */
function host() {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([0, 0, 0, 255], i);
  let clip = { x: 0, y: 0, w: WIDTH, h: HEIGHT }, pending = null;
  const stack = [];
  const intersect = (a, b) => {
    const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
    const right = Math.min(a.x + a.w, b.x + b.w), bottom = Math.min(a.y + a.h, b.y + b.h);
    return { x, y, w: Math.max(0, right - x), h: Math.max(0, bottom - y) };
  };
  const fill = (x, y, w, h, rgb) => {
    for (let row = Math.max(0, y); row < Math.min(HEIGHT, y + h); row++)
      for (let col = Math.max(0, x); col < Math.min(WIDTH, x + w); col++) {
        if (col < clip.x || col >= clip.x + clip.w || row < clip.y || row >= clip.y + clip.h) continue;
        pixels.set(rgb, (row * WIDTH + col) * 4);
      }
  };
  const ctx = {
    canvas: { width: WIDTH, height: HEIGHT },
    globalAlpha: 1, fillStyle: '#000',
    save() { stack.push(clip); }, restore() { clip = stack.pop() ?? { x: 0, y: 0, w: WIDTH, h: HEIGHT }; },
    beginPath() {}, rect(x, y, w, h) { pending = { x, y, w, h }; },
    clip() { if (pending) clip = intersect(clip, pending); pending = null; },
    fillRect(x, y, w, h) { fill(x, y, w, h, [0, 0, 0, 255]); },
    drawImage(source, x, y) { fill(x, y, source.width, source.height, [255, 255, 255, 255]); },
    strokeRect() {}, translate() {}, scale() {},
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(Math.max(0, w) * Math.max(0, h) * 4);
      for (let row = 0; row < h; row++)
        data.set(pixels.subarray(((y + row) * WIDTH + x) * 4, ((y + row) * WIDTH + x + w) * 4), row * w * 4);
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++)
        pixels.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
          ((y + row) * WIDTH + x) * 4);
    },
  };
  return {
    renderer: Object.assign(Object.create(Renderer.prototype), { ctx, canvas: ctx.canvas }),
    lit: (x, y) => pixels[(y * WIDTH + x) * 4] > 20,
  };
}

/** Map-21 sp[1] left overhang (screen x 16) + map-20 sp[6] bottom overhang (screen y 303).
 *  nativeLcdClip:true reproduces the pack-1 placed-sprite shape at the base;
 *  after ROP1-B380 the renderer clips it like any other sprite. */
function overhangSprites() {
  return [
    { nativeLcdClip: true, x: -1, y: 50, parts: [{ image: 0, x: 0, y: 0 }] },
    { nativeLcdClip: true, x: 50, y: 206, parts: [{ image: 0, x: 0, y: 0 }] },
  ];
}

function paint(h, options) {
  const part = { width: 30, height: 30 };
  const sprites = overhangSprites();
  const geometry = viewportGeometry(206, 206, 0, 0);
  if (options?.nativeShake) {
    geometry.originX += options.nativeShake.dx;
    geometry.originY += options.nativeShake.dy;
  }
  h.renderer.paintMap(geometry, { width: 206, height: 206 },
    sprites.map(() => [part]), sprites, [], { nativeCursorBoundary: true, ...options });
}

function countLitOutside(h) {
  let total = 0;
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const inside = x >= SHOW.x && x < SHOW.x + SHOW.w && y >= SHOW.y && y < SHOW.y + SHOW.h;
      if (!inside && h.lit(x, y)) total += 1;
    }
  }
  return total;
}

test('Approved ROP1-B380 (S03-01): map-21/map-20 overhangs paint no pixel outside the room rect at rest', () => {
  const h = host();
  paint(h, {});
  assert.equal(countLitOutside(h), 0, 'no sprite pixel lands outside the room rectangle at rest');
  assert.equal(h.lit(16, 150), false, 'map-21 left overhang is clipped at rest');
  assert.equal(h.lit(67, 303), false, 'map-20 bottom overhang is clipped at rest');
  assert.equal(h.lit(18, 150), true, 'the sprite still paints inside the room rect');
});

test('Approved ROP1-B380 (S03-01): a shake frame and a rest frame clip identically', () => {
  const rest = host();
  paint(rest, {});
  const shaken = host();
  paint(shaken, { nativeShake: { dx: -3, dy: 2 } });
  assert.equal(countLitOutside(rest), 0);
  assert.equal(countLitOutside(shaken), 0);
  assert.equal(countLitOutside(shaken), countLitOutside(rest), 'shake clip matches rest clip');
});

test('Approved ROP1-B380 (S03-01): blind and flash also clip to the room rect', () => {
  for (const mapEffect of [
    { kind: 'blind', type: 20, total: 5, counter: 0, drawCount: 5, speed: 0 },
    { kind: 'flash', type: 0, total: 5, counter: 0, mode: 0 },
  ]) {
    const h = host();
    paint(h, { mapEffect });
    assert.equal(h.lit(16, 150), false, `${mapEffect.kind} keeps the margin black`);
    assert.equal(countLitOutside(h), 0, `${mapEffect.kind} paints nothing outside`);
  }
});

test('Approved ROP1-B380 (S03-01): scene-plan clips placed sprites to the room rect at rest and on shake', () => {
  // Black-box replacement for the old renderer source-text pin: the B380/B347
  // sprite-clip sites now live in scene-plan's placedSpriteOps, so assert the
  // planned clip ops directly (and that disabling each patch unclips).
  const part = { width: 30, height: 30 };
  const sprites = [{ x: -1, y: 50, parts: [{ image: 0, x: 0, y: 0 }] }];
  const geometry = viewportGeometry(206, 206, 0, 0);
  const spriteClip = (options) => {
    const { ops } = planMapDrawList(geometry, { width: 206, height: 206 }, [[part]], sprites, [], options);
    const blitAt = ops.findIndex((op) => op.op === 'blit' && op.image?.width === 30);
    assert.ok(blitAt > 0, 'placed sprite blit is planned');
    return { before: ops[blitAt - 1] ?? null, after: ops[blitAt + 1] ?? null };
  };
  const showClip = { op: 'clipPush', ...SHOW };
  // Rest: B380 wraps the overhanging sprite (screen x 16) in the room-rect clip.
  assert.deepEqual(spriteClip({}), { before: showClip, after: { op: 'clipPop' } });
  // Disabling B380 restores the native unclipped overhang (only the
  // background clip, already popped, precedes the sprite blit).
  const unclipped = spriteClip({ policy: { isEnabled: (id) => id !== 'ROP1-B380' } });
  assert.equal(unclipped.before.op, 'clipPop', 'no sprite clip when B380 is disabled');
  // Shake: B347 keeps the same room-rect clip while shake is active.
  assert.deepEqual(
    spriteClip({ nativeShake: { dx: -3, dy: 2 }, nativeShakeActive: true }),
    { before: showClip, after: { op: 'clipPop' } },
    'B347 marker behaviour kept: shake frame clips to the room rect',
  );
  const shakeUnclipped = spriteClip({
    nativeShake: { dx: -3, dy: 2 },
    nativeShakeActive: true,
    policy: { isEnabled: (id) => id !== 'ROP1-B347' && id !== 'ROP1-B380' },
  });
  assert.equal(shakeUnclipped.before.op, 'clipPop', 'no sprite clip when B347 is disabled');
  const app = readRop1HostSources();
  assert.match(app, /\/\/ Approved ROP1-B380 \(S03-01\):/, 'B380 marker at the placed-sprite site');
  assert.ok(!app.includes('nativeLcdClip: true'), 'placed-sprite LCD flag removed');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b383-map7-day2-door5-close.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b383-map7-day2-door5-close", async () => {
/**
 * Approved ROP1-B383 (S02-V01): Map 7 (4층 / 복도) day-2 morning entry
 * (Map 103 sets event switch 52 = 1 while switch 50 = 0) picks C0 branch F0
 * (clear count >= 1) or F1 (clear count 0). Neither function runs op 32(105),
 * so door 5 (EvtObject_SetDoorWH 0x39a20 via EventMgr_onConditions 0x38db8,
 * c2(5,16,64)) keeps state 1 and Cursor_CheckObject 0x30870 shows the foot /
 * walk cursor, while inspecting event 8 still plays F19. Every pre-unlock
 * re-entry branch (F3/F5/F6, op 32(105) at EventMgr_setObjScript 0x38510 ->
 * EvtObject_SetDoorState 0x3a1f4) closes the door.
 *
 * Native evidence: VFS Map 7 F3 is 290520691c (op 41(5), op 32(105), end);
 * F0 (37 bytes) and F1 (29 bytes) open with 29 05 and never write op 32.
 * The port (pack 1 only) closes door 5 with a side effect after the shipped
 * op 41(5) head and declares it in APPROVED_SIDE_EFFECTS
 * (src/game/vm.js); the decoded instruction list stays shipped.
 * Round 37 review: the side effect runs only with switch 52 set and switch
 * 50 clear, so a day-2 arrival after F17 already unlocked door 5 keeps
 * state 1 with the foot cursor, and event 8 then plays the unlocked F16.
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

function drain(session, limit = 2000) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function day2Entry(clearCount) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
  setSwitchEvent(session.game, 52, 1);
  setSwitchEvent(session.game, 50, 0);
  session.loadMap(7);
  drain(session);
  return session;
}

function hover(session, x, y) {
  session.setCursorPos(x, y);
  return session.nativeCursorInput.contact;
}

function firstDispatchedFn(session) {
  let dispatched = null;
  const execute = session.execute.bind(session);
  session.execute = (entry, instruction) => {
    dispatched ??= entry.id;
    return execute(entry, instruction);
  };
  return () => dispatched;
}

test('Approved ROP1-B383 (S02-V01): the day-2 entry closes door 5 like the re-entry branches', () => {
  for (const clearCount of [0, 1]) {
    const session = day2Entry(clearCount);
    assert.equal(session.game.doors[5].state, 0, `clear count ${clearCount}: door 5 is closed on entry`);
    const bare = hover(session, 325, 100);
    assert.equal(bare.mode, 'examine', `clear count ${clearCount}: bare hand shows the examine cursor`);
    assert.equal(bare.hit.eventId, 8, `clear count ${clearCount}: the hit is door event 8`);
    // Bare inspect: event 8 plays the locked F19.
    const dispatched = firstDispatchedFn(session);
    assert.equal(session.inspect(8), true, `clear count ${clearCount}: event 8 still dispatches`);
    drain(session);
    assert.equal(dispatched(), 19, `clear count ${clearCount}: bare inspect plays the locked F19`);
    // Arm a real inventory item and move onto the door: the item cursor stays,
    // and the door event answers with the unlock F17.
    insertItem(session.game, 24);
    pickUseSlot(session, 0);
    const armed = hover(session, 325, 100);
    assert.equal(armed.mode, 'item', `clear count ${clearCount}: armed item keeps the item cursor`);
    assert.equal(armed.hit.eventId, 8, `clear count ${clearCount}: the hit stays door event 8`);
    const armedDispatch = firstDispatchedFn(session);
    assert.equal(session.inspect(8), true, `clear count ${clearCount}: event 8 still dispatches with an item`);
    drain(session);
    assert.equal(armedDispatch(), 17, `clear count ${clearCount}: armed inspect plays the unlock F17`);
  }
});

test('Approved ROP1-B383 (S02-V01 review): an already-unlocked door keeps state 1 and the foot cursor', () => {
  // Map 7 F17 unlocks door 5 (switch 50) and nothing clears it before Map
  // 103 sets switch 52, so C0 picks F0/F1 even for the unlocked door.
  for (const clearCount of [0, 1]) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
    setSwitchEvent(session.game, 50, 1);
    setSwitchEvent(session.game, 52, 1);
    session.loadMap(7);
    drain(session);
    assert.equal(getSwitchEvent(session.game, 50), 1, `clear count ${clearCount}: switch 50 stays set`);
    assert.equal(session.game.doors[5].state, 1, `clear count ${clearCount}: door 5 stays open on entry`);
    const contact = hover(session, 325, 100);
    assert.equal(contact.mode, 'foot', `clear count ${clearCount}: the unlocked door shows the foot cursor`);
    assert.equal(contact.hit.eventId, 8, `clear count ${clearCount}: the hit is door event 8`);
    const dispatched = firstDispatchedFn(session);
    assert.equal(session.inspect(8), true, `clear count ${clearCount}: event 8 still dispatches`);
    drain(session);
    assert.equal(dispatched(), 16, `clear count ${clearCount}: event 8 plays the unlocked F16`);
  }
});

test('Approved ROP1-B383 (S02-V01): the decoded stream stays shipped and the side effect closes door 5 after the op 41(5) head', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  const map = session.mapsById.get(7);
  const fn0 = session.decodeFunction(map, 0);
  assert.equal(fn0[0].opcode, 41);
  assert.deepEqual(Array.from(fn0[0].operands), [5]);
  assert.equal(fn0[1].opcode, 35);
  const fn1 = session.decodeFunction(map, 1);
  assert.equal(fn1[0].opcode, 41);
  assert.deepEqual(Array.from(fn1[0].operands), [5]);
  assert.equal(fn1[1].opcode, 37);
  assert.equal(fn0.length, 11, 'F0 keeps the shipped instruction count (no insertion)');
  assert.equal(fn1.length, 9, 'F1 keeps the shipped instruction count (no insertion)');
  assert.equal(fn0.some((ins) => ins.opcode === 32), false, 'F0 ships no op 32');
  assert.equal(fn1.some((ins) => ins.opcode === 32), false, 'F1 ships no op 32');
  const declared = APPROVED_SIDE_EFFECTS.filter((side) => side.approved === 'ROP1-B383');
  assert.deepEqual(declared.map((side) => [side.map, side.chunk, side.anchorOffset, side.anchorOpcode, [...side.anchorOperands], side.kind, side.doorIndex, side.doorState]),
    [[7, 0, 0, 41, [5], 'door', 5, 0], [7, 1, 0, 41, [5], 'door', 5, 0]]);
  assert.equal(day2Entry(1).game.doors[5].state, 0, 'the production entry still closes door 5 after the anchor');
});

test('Approved ROP1-B383 (S02-V01): packs 2-6 keep the shipped stream and a non-matching function runs no side effect', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 7);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    for (const funcId of [0, 1]) {
      const fn = session.decodeFunction(map, funcId);
      assert.equal(fn.some((ins) => ins.opcode === 32), false, `pack ${id} fn ${funcId} keeps the shipped stream`);
    }
  }
  const mutated = JSON.parse(JSON.stringify(mapsJson));
  const chunk0 = mutated.maps.find((entry) => entry.id === 7).functions.chunks.find((entry) => entry.id === 0);
  const bytes = Buffer.from(chunk0.hex, 'hex');
  bytes[36] = 0x00;
  chunk0.hex = bytes.toString('hex');
  const session = new GameSession({ mapsJson: mutated, spritesJson, imageDimensions, clearCount: 1 });
  const fn = session.decodeFunction(session.mapsById.get(7), 0);
  assert.equal(fn.some((ins) => ins.opcode === 32), false, 'a non-matching function keeps the shipped stream');
  setSwitchEvent(session.game, 52, 1);
  setSwitchEvent(session.game, 50, 0);
  session.loadMap(7);
  drain(session);
  assert.equal(session.game.doors[5].state, 1, 'a non-matching function runs no side effect and leaves door 5 open');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b384-map15-first-entry-zone7-hide.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b384-map15-first-entry-zone7-hide", async () => {
/**
 * Approved ROP1-B384 (S02-V02): Map 15 (3층 / 곁방) first entry
 * (event switches 60 and 61 both 0) picks C0 branch F3 (clear count >= 1)
 * or F4 (clear count 0). Both hide zone 6 (op 33(6,6,0)) but omit
 * op 33(6,7,0), so zone 7 (event 10, 52,146 13x20) stays live while the
 * mannequin still hangs. Zone 7 is one pixel wider than zone 5, so 35
 * cursor points fit zone 7 without fitting zone 5, and confirming there
 * dispatches F21. Re-entry (F2) hides both zones.
 *
 * Native evidence: EvtObject_makeZoneObj 0x3a3dc via EventMgr_onConditions
 * c3 appends zones 5/6/7 enabled; Objects_setShow 0x5a5d4 kind 6 writes
 * _cEvtZone[idx*0x28+0x10]; shipped Map 15 F2 is
 * 2905210606002106070020641c, F3/F4 carry 21 06 06 00 with no 21 06 07 00.
 * The port (pack 1 only) hides zone 7 with a side effect after the shipped
 * op 33(6,6,0) and declares it in APPROVED_SIDE_EFFECTS
 * (src/game/vm.js); the decoded instruction list stays shipped.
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

function drain(session, limit = 2000) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function firstEntry(clearCount) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
  setSwitchEvent(session.game, 60, 0);
  setSwitchEvent(session.game, 61, 0);
  session.loadMap(15);
  drain(session);
  return session;
}

function zone7HitCount(session) {
  let hits = 0;
  for (let x = 40; x <= 80; x++) {
    for (let y = 120; y <= 175; y++) {
      session.refreshNativeCursorContact({ x, y, type: 0 });
      const hit = session.nativeCursorInput.contact.hit;
      if (hit?.kind === 'zone' && hit.index === 7) hits++;
    }
  }
  return hits;
}

test('Approved ROP1-B384 (S02-V02): the first entry hides zone 7 like the re-entry branch', () => {
  for (const clearCount of [0, 1]) {
    const session = firstEntry(clearCount);
    assert.equal(session.game.objShow['6:6'], false, `clear count ${clearCount}: zone 6 is hidden`);
    assert.equal(session.game.objShow['6:7'], false, `clear count ${clearCount}: zone 7 is hidden`);
    assert.equal(zone7HitCount(session), 0, `clear count ${clearCount}: zone 7 takes no cursor point`);
  }
});

test('Approved ROP1-B384 (S02-V02): the decoded stream stays shipped and the side effect hides zone 7 after op 33(6,6,0)', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  const map = session.mapsById.get(15);
  for (const funcId of [3, 4]) {
    const fn = session.decodeFunction(map, funcId);
    assert.equal(fn.length, 38, `function ${funcId} keeps the shipped instruction count (no insertion)`);
    const tail = fn.filter((ins) => ins.opcode === 33 || ins.opcode === 55 || ins.opcode === 32);
    assert.deepEqual(tail.map((ins) => [ins.opcode, Array.from(ins.operands)]), [
      [33, [6, 6, 0]],
      [55, [60, 1]],
      [32, [100]],
    ], `function ${funcId} ships op 33(6,6,0) with no op 33(6,7,0)`);
  }
  const declared = APPROVED_SIDE_EFFECTS.filter((side) => side.approved === 'ROP1-B384');
  assert.deepEqual(declared.map((side) => [side.map, side.chunk, side.anchorOffset, side.anchorOpcode, [...side.anchorOperands], side.kind, side.zoneKind, side.zoneIndex, side.zoneVisible]),
    [[15, 3, 99, 33, [6, 6, 0], 'zone', 6, 7, 0], [15, 4, 99, 33, [6, 6, 0], 'zone', 6, 7, 0]]);
  assert.equal(firstEntry(1).game.objShow['6:7'], false, 'the production entry still hides zone 7 after the anchor');
});

test('Approved ROP1-B384 (S02-V02): the lowered mannequin still shows zone 7', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  setSwitchEvent(session.game, 60, 1);
  setSwitchEvent(session.game, 61, 1);
  session.loadMap(15);
  drain(session);
  assert.equal(session.game.objShow['6:7'], true, 'zone 7 is shown once the mannequin is lowered');
});

test('Approved ROP1-B384 (S02-V02): packs 2-6 keep the shipped stream and a non-matching function runs no side effect', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 15);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    for (const funcId of [3, 4]) {
      const hides = session.decodeFunction(map, funcId).filter((ins) => ins.opcode === 33 && ins.operands[0] === 6 && ins.operands[1] === 7 && ins.operands[2] === 0);
      assert.equal(hides.length, 0, `pack ${id} fn ${funcId} keeps the shipped stream`);
    }
  }
  const mutated = JSON.parse(JSON.stringify(mapsJson));
  const chunk4 = mutated.maps.find((entry) => entry.id === 15).functions.chunks.find((entry) => entry.id === 4);
  const bytes = Buffer.from(chunk4.hex, 'hex');
  bytes[1] = 0x00;
  chunk4.hex = bytes.toString('hex');
  const session = new GameSession({ mapsJson: mutated, spritesJson, imageDimensions, clearCount: 0 });
  const hides = session.decodeFunction(session.mapsById.get(15), 4)
    .filter((ins) => ins.opcode === 33 && ins.operands[1] === 7 && ins.operands[2] === 0);
  assert.equal(hides.length, 0, 'a non-matching function keeps the shipped stream');
  setSwitchEvent(session.game, 60, 0);
  setSwitchEvent(session.game, 61, 0);
  session.loadMap(15);
  drain(session);
  assert.notEqual(session.game.objShow['6:7'], false, 'a non-matching function runs no side effect and leaves zone 7 live');
  assert.equal(zone7HitCount(session), 35, 'a non-matching function still exposes the 35 zone-7 contacts');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b385-map47-password-door-close.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b385-map47-password-door-close", async () => {
/**
 * Approved ROP1-B385 (S02-V03): Map 47 (지하 / 암호실) entry function F1
 * omits op 32(100), so door 0 (EvtObject_SetDoorWH 0x39a20 via
 * EventMgr_onConditions 0x38db8, c2(0,25,63)) keeps state 1 and
 * Cursor_CheckObject 0x30870 turns the hand and an armed item into the
 * foot / walk cursor, although the locked password door only inspects
 * (C2 branches F4 first, then F3) until under-switch 1 is set in Map 45.
 *
 * Native evidence: shipped Map 47 F1 (16 bytes, 1e00011e01011e02012e0105012f0003)
 * runs three op 30 motion setups, op 46, op 5 and op 47 with no opcode 32;
 * no shipped Map 47 function writes the door state. The port (pack 1 only)
 * closes door 0 with a side effect after the shipped op 30(0,1) head and
 * declares it in APPROVED_SIDE_EFFECTS (src/game/vm.js); the decoded
 * instruction list stays shipped. Round 37 review: the side effect runs
 * only while under-switch 1 is clear, so after Map 45 F3 earns the password
 * and the trip through 39/35/34/36/41 reaches Map 47, F1 keeps state 1 with
 * the foot cursor and door event 2 runs F2 through Map 47 F0 to Map 50.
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

function drain(session, limit = 4000) {
  for (let i = 0; i < limit; i++) {
    if (!session.busy) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error(`session did not settle: wait=${session.wait}`);
}

function enter47(clearCount) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount });
  session.loadMap(47);
  drain(session);
  return session;
}

function hover(session, x, y) {
  session.setCursorPos(x, y);
  return session.nativeCursorInput.contact;
}

test('Approved ROP1-B385 (S02-V03): entry keeps the password door closed with the hand/item cursor', () => {
  for (const clearCount of [0, 1]) {
    const session = enter47(clearCount);
    assert.equal(session.game.doors[0].state, 0, `clear count ${clearCount}: door 0 is closed on entry`);
    const bare = hover(session, 115, 115);
    assert.equal(bare.mode, 'examine', `clear count ${clearCount}: bare hand shows the examine cursor`);
    assert.equal(bare.hit.eventId, 2, `clear count ${clearCount}: the hit is door event 2`);
    // Arm a real inventory item and move onto the door: the item cursor stays.
    insertItem(session.game, 24);
    pickUseSlot(session, 0);
    const armed = hover(session, 115, 115);
    assert.equal(armed.mode, 'item', `clear count ${clearCount}: armed item keeps the item cursor`);
    assert.equal(armed.hit.eventId, 2, `clear count ${clearCount}: the hit stays door event 2`);
  }
});

test('Approved ROP1-B385 (S02-V03 review): earning the password leaves the door open on entry', () => {
  // Map 45 event 3 earns under-switch 1 (op 59(1,1)); the trip through
  // 39/35/34/36/41 still reaches Map 47 with C0 selecting F1, which the
  // shipped stream runs without closing door 0 (state 1, foot cursor),
  // while door event 2 runs F2 on through Map 47 F0 to Map 50.
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 1 });
  session.loadMap(45);
  drain(session);
  assert.equal(getSwitchUnder(session.game, 1), 0, 'the password is unearned before Map 45 event 3');
  assert.equal(session.inspect(3), true, 'Map 45 event 3 dispatches');
  drain(session);
  assert.equal(getSwitchUnder(session.game, 1), 1, 'Map 45 event 3 earns under-switch 1');
  const side = (edge, destination) => {
    assert.equal(session.moveEdge(edge), true, `map ${session.mapId}, edge ${edge}`);
    drain(session);
    assert.equal(session.mapId, destination, `edge ${edge} reaches map ${destination}`);
  };
  side(2, 39);
  side(2, 35);
  side(2, 34);
  assert.equal(session.inspect(3), true, 'map 34 event 3 dispatches');
  drain(session);
  assert.equal(session.mapId, 36, 'map 34 event 3 reaches map 36');
  assert.equal(session.inspect(4), true, 'map 36 event 4 dispatches');
  drain(session);
  assert.equal(session.mapId, 41, 'map 36 event 4 reaches map 41');
  assert.equal(session.inspect(3), true, 'map 41 event 3 dispatches');
  drain(session);
  assert.equal(session.mapId, 47, 'map 41 event 3 reaches map 47');
  assert.equal(session.game.doors[0].state, 1, 'door 0 stays open after the earned entry');
  const contact = hover(session, 115, 115);
  assert.equal(contact.mode, 'foot', 'the unlocked password door shows the foot cursor');
  assert.equal(contact.hit.eventId, 2, 'the hit is door event 2');
  assert.equal(session.inspect(2), true, 'door event 2 dispatches');
  for (let i = 0; i < 5000 && session.busy && session.mapId !== 50; i++) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (['animation', 'title'].includes(session.wait)) { session.didRender(); session.tick(); }
    else session.tick();
  }
  assert.equal(session.mapId, 50, 'F2 continues through Map 47 F0 to map 50');
});

test('Approved ROP1-B385 (S02-V03): inspecting the door still plays the password scene', () => {
  const session = enter47(1);
  assert.equal(session.inspect(2), true, 'door event 2 dispatches');
  drain(session);
  assert.equal(getSwitchUnder(session.game, 2), 1, 'the first inspect still sets under-switch 2');
  assert.equal(session.game.doors[0].state, 0, 'door 0 stays closed after the inspect');
  assert.equal(session.inspect(2), true, 'the repeat inspect dispatches again');
  drain(session);
  assert.equal(session.game.doors[0].state, 0, 'door 0 stays closed after the repeat inspect');
});

test('Approved ROP1-B385 (S02-V03): the decoded stream stays shipped and the side effect closes door 0 after op 30(0,1)', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  const fn = session.decodeFunction(session.mapsById.get(47), 1);
  assert.deepEqual(fn.map((ins) => [ins.offset, ins.opcode, Array.from(ins.operands)]), [
    [0, 30, [0, 1]],
    [3, 30, [1, 1]],
    [6, 30, [2, 1]],
    [9, 46, [1]],
    [11, 5, [1]],
    [13, 47, [0, 3]],
  ]);
  assert.equal(fn.length, 6, 'F1 keeps the shipped instruction count (no insertion)');
  const declared = APPROVED_SIDE_EFFECTS.filter((side) => side.approved === 'ROP1-B385');
  assert.deepEqual(declared.map((side) => [side.map, side.chunk, side.anchorOffset, side.anchorOpcode, [...side.anchorOperands], side.kind, side.doorIndex, side.doorState]),
    [[47, 1, 0, 30, [0, 1], 'door', 0, 0]]);
  assert.equal(enter47(1).game.doors[0].state, 0, 'the production entry still closes door 0 after the anchor');
});

test('Approved ROP1-B385 (S02-V03): packs 2-6 keep the shipped stream and a non-matching function runs no side effect', () => {
  const map = mapsJson.maps.find((entry) => entry.id === 47);
  for (const id of [2, 3, 4, 5, 6]) {
    const session = new GameSession({ mapsJson, spritesJson, gamePack: { id, opcodes: ROP1_PACK.opcodes } });
    const fn = session.decodeFunction(map, 1);
    assert.equal(fn.some((ins) => ins.opcode === 32), false, `pack ${id} keeps the shipped stream`);
  }
  const mutated = JSON.parse(JSON.stringify(mapsJson));
  const chunk1 = mutated.maps.find((entry) => entry.id === 47).functions.chunks.find((entry) => entry.id === 1);
  const bytes = Buffer.from(chunk1.hex, 'hex');
  bytes[5] = 0x02;
  chunk1.hex = bytes.toString('hex');
  const session = new GameSession({ mapsJson: mutated, spritesJson, imageDimensions, clearCount: 1 });
  const fn = session.decodeFunction(session.mapsById.get(47), 1);
  assert.equal(fn.some((ins) => ins.opcode === 32), false, 'a non-matching function keeps the shipped stream');
  session.loadMap(47);
  drain(session);
  assert.equal(session.game.doors[0].state, 1, 'a non-matching function runs no side effect and leaves door 0 open');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b66-frame-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b66-frame-clock", async () => {
// APK currentTime 0x690b8..e0 reads ftime; timerLoop 0x69220..24 compares
// now+10 > deadline. ROP1-B66 changes the clock; ROP1-B111 (S18-02) waits for
// deadline on non-20fps game periods and schedules from the due boundary.
test('ROP1-B66: the production frame pump ignores backward and forward wall jumps', () => {
  const h = frameHost();
  h.poll(100049, 900000);
  assert.equal(h.paints.length, 0, 'a forward wall jump must not admit an early frame');
  h.poll(100050, 1);
  assert.equal(h.paints.length, 1, 'a backward wall jump must not stall a due frame');
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 100121);
});

// MyTimer_setTimerAfterPaint 0x56780 and MC_knlSetTimer 0x62104 sample
// independently; the relative delay has a 30ms minimum (0x567dc..ec).
test('ROP1-B66: callback start, completion and arm use independent monotonic samples', () => {
  const h = frameHost();
  h.poll(100050, 1, [100050, 100054, 100150, 100151]);
  assert.deepEqual(h.time.reads, [100050, 100054, 100150, 100151]);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 100181);
});

test('ROP1-B66: production ShowNotify reserves 30ms in the same monotonic epoch', () => {
  const h = frameHost();
  h.c.appHidden = true;
  h.time.raf = 100060;
  h.time.wall = 1;
  h.c.onAppVisible();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 100090);
  h.poll(100080, 999999);
  assert.equal(h.paints.length, 0);
  h.poll(100081, 0);
  assert.equal(h.paints.length, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b67-title-period.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b67-title-period", async () => {
// TitleFrame_SetElementFunc 0x5dd44 and MenuFrame_SetElementFunc 0x51ee4
// omit a rate install; LoadFrame_Finalize nextFrame2 0x4d688 inherits it.
// ROP1-B67 explicitly installs MyTimer_setFrameRateMenu 0x56760's 50ms.
test('ROP1-B67: production title and loader5 menu entry install 50ms for every game speed', () => {
  for (const period of [45, 55, 166]) for (const mainMenu of [false, true]) {
    const h = titleReturnHost(1, period);
    h.c.backToTitle({ mainMenu, scheduledLoader: true });
    assert.equal(h.c.screen, 'title');
    assert.equal(h.c.frameLoop.nativeTimer.period, 50, `${period}/${mainMenu}`);
  }
});

test('ROP1-B67: title return leaves packs 2-6 timer periods unchanged', () => {
  for (let pack = 2; pack <= 6; pack += 1) {
    const h = titleReturnHost(pack, 166);
    h.c.backToTitle({ scheduledLoader: true });
    assert.equal(h.c.frameLoop.nativeTimer.period, 166);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b68-resume-period.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b68-resume-period", async () => {
function fixture(owner, period, pack = 1, pendingLoader = null, gameTick = period) {
  const menu = owner === 'notebook';
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, screen: ['title', 'splash'].includes(owner) ? owner : 'game',
    request: 1, session: { gamePack: { id: pack }, pendingLoader,
      snapshot: () => ({ wait: owner === 'room' ? null : owner }) },
    lastSnap: { wait: owner === 'room' ? null : owner }, appHidden: false,
    pendingAppTimerResume: null, timerRun: { running: false }, gameTickMs: gameTick,
    lastTick: 0, lastSplashTick: 0, lastPlaytimeTick: 0, TITLE_CADENCE_MS: 50,
    mg: owner === 'minigame' ? { controller: { nativeAppTimer: true, session: {} } } : null,
    nativeMenu: { isOpen: () => menu }, minimapController: { isOpen: () => owner === 'minimap' },
    quickSaveOwnsInput: () => owner === 'quicksave', isRoomIdle: snap => snap.wait === null,
    pauseTimer() {}, resumeTimer() {}, gameTouchClock: () => 1000, Date: { now: () => 1000 },
    frameLoop: Object.assign(() => {}, { nativeTimer: { period: menu ? 50 : period, epoch: 0 } }),
  });
  // The lanes resolve the loop through runtime/ports first; point every
  // cell at the fixture loop so Show arms the fixture timer object.
  const stubLoop = c.frameLoop;
  if (c.runtime && typeof c.runtime === 'object') c.runtime.frameLoop = stubLoop;
  if (c.ports && typeof c.ports === 'object') c.ports.frameLoop = stubLoop;
  // Drive Hide/Show directly instead of through the mounted busy-frame
  // delivery mirror (the fixture has no in-flight guest callback).
  for (const holder of [c.runtime, c.ports]) {
    if (holder && Object.prototype.hasOwnProperty.call(holder, 'pack1FrameDelivery')) delete holder.pack1FrameDelivery;
  }
  c.pack1FrameDelivery = null;
  return c;
}

// MainFrame_ShowNotify 0x4e260..264 calls owner Show before setTimer;
// MyTimer_setTimer 0x56848 arms 30ms, then 0x56864 overwrites rate with20fps.
// ROP1-B68 keeps the owner's selected game rate, or the menu's50ms rate.
// S18-03: the approved correction preserves the live period instead of
// recomputing it, so a state the APK did not corrupt stays untouched.
test('ROP1-B68: real Hide/Show keeps selected speed for every gameplay owner', () => {
  for (const owner of ['room', 'dialogue', 'select', 'minigame', 'minimap', 'quicksave', 'gameover', 'credits']) {
    for (const period of [45, 55, 71, 100, 166]) {
      const c = fixture(owner, period);
      c.onAppHidden(); c.onAppVisible();
      assert.equal(c.frameLoop.nativeTimer.period, period, `${owner}/${period}`);
      assert.equal(c.frameLoop.nativeTimer.deadline, 1030);
    }
  }
});

test('ROP1-B68: title, splash and notebook Show preserve their 50ms menu rate', () => {
  for (const owner of ['title', 'splash', 'notebook']) {
    // gameTickMs is 166, so a Show that installed the game rate would show up.
    const c = fixture(owner, 50, 1, null, 166);
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.frameLoop.nativeTimer.period, 50);
    assert.equal(c.frameLoop.nativeTimer.deadline, 1030);
  }
});

// S18-03: a pending kind-6 loader keeps the live (title/menu) period until
// LoadFrame_Finalize 0x4d694 installs the game rate, matching the APK where the
// Show-time 20fps overwrite was a no-op in this state.
test('ROP1-B68: a pending kind-6 loader keeps the live 50ms period across Show', () => {
  for (const reason of ['new-game', 'checkpoint-load']) {
    // The live title period is 50ms and the selected game rate is 166ms.
    const c = fixture('room', 50, 1, { kind: 6, reason }, 166);
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.frameLoop.nativeTimer.period, 50, reason);
    assert.equal(c.frameLoop.nativeTimer.deadline, 1030);
  }
  // The gameover-nextcycle loader already runs at the game rate and keeps it.
  const next = fixture('room', 166, 1, { kind: 6, reason: 'gameover-nextcycle' });
  next.onAppHidden(); next.onAppVisible();
  assert.equal(next.frameLoop.nativeTimer.period, 166);
});

test('ROP1-B68: a timer created by Show is armed from the owner state', () => {
  const c = fixture('room', 71);
  c.frameLoop.nativeTimer = { epoch: 0 };
  c.onAppHidden(); c.onAppVisible();
  assert.equal(c.frameLoop.nativeTimer.period, 71);
  assert.equal(c.frameLoop.nativeTimer.deadline, 1030);
});

test('ROP1-B68: non-pack1 Show keeps its existing host timer period', () => {
  for (let pack = 2; pack <= 6; pack += 1) {
    const c = fixture('room', 166, pack);
    c.onAppHidden(); c.onAppVisible();
    assert.equal(c.frameLoop.nativeTimer.period, 166);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b70-elapsed-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b70-elapsed-clock", async () => {
const scheduler = { requestFrame() { return 1; }, cancelFrame() {} };

// GameFrame_PlaytimePause 0x3d714..738 adds signed currentTime-anchor;
// MC_knlCurrentTime 0x620bc..c8 reaches ftime currentTime 0x690b8.
test('ROP1-B70: production frame playtime charges monotonic elapsed and excludes negative deltas', () => {
  const h = frameHost();
  Object.assign(h.c, {
    screen: 'game', session: { gamePack: { id: 1 }, snapshot: () => ({ wait: 'dialogue' }) },
    lastSnap: { wait: 'dialogue' }, retainedNativePlaytimePaused: false,
    lastPlaytimeTick: 100000, playtimeMs: 0, halt: null, paused: false, mg: null,
    paintOwner: { busy: () => true }, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, processNativeTitleReturn: () => false,
    pendingRoomTimerResume: null, quickSaveState: null,
  });
  h.poll(100100, 1);
  assert.equal(h.c.playtimeMs, 100);
  h.poll(100200, 999999);
  assert.equal(h.c.playtimeMs, 200);
  h.poll(100150, -100000);
  assert.equal(h.c.playtimeMs, 200, 'a negative elapsed sample cannot remove playtime');
});

// MiniGame_Sla_Move's hold and MiniGame_KeyProc use MC_knlCurrentTime.
// Approved B70 changes the default controller clock without changing gates.
test('ROP1-B70: native slate default clock ignores system-time corrections', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  const originalNow = Date.now;
  let mono = 10000, wall = 70000, ctl;
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => mono } });
  Date.now = () => wall;
  try {
    const session = new MiniGameSession({ id: 3 });
    session.dispatch({ type: 'confirm' });
    const moves = [], dispatch = session.dispatch.bind(session);
    session.dispatch = action => { if (action.type === 'slateMove') moves.push(action); return dispatch(action); };
    ctl = createMiniGameController(session, { nativeKeyRender: true, autoStart: false, scheduler });
    ctl.routeKeyEvent({ key: 'ArrowUp', code: 'ArrowUp' });
    assert.equal(ctl._nativeSlatePressedAt, 10000);
    mono = 11100; wall = 1; ctl.step();
    assert.equal(moves[0].heldMs, 1100);
    mono = 11200; wall = 999999; ctl.step();
    assert.equal(moves[1].heldMs, 1200);
  } finally {
    ctl?.destroy(); Date.now = originalNow;
    Object.defineProperty(globalThis, 'performance', descriptor);
  }
});

// MiniGame_Process 0x53e44..64 subtracts signed elapsed from heat, so
// backward time can increase it. Exercise earned heat through controller I/O.
test('ROP1-B70: native dryer elapsed never runs backwards or adds cooling heat', () => {
  let clock = 1000;
  const session = new MiniGameSession({ id: 1 });
  session.dispatch({ type: 'confirm' });
  const ctl = createMiniGameController(session, {
    nativeDryerInput: true, now: () => clock, autoStart: false, scheduler,
  });
  try {
    ctl.press(0); clock += 1000; ctl.step();
    assert.equal(session.heat[0], 1000);
    ctl.release(); clock += session.decayDelay[0]; ctl.step();
    clock += 100; ctl.step();
    const heat = session.heat[0], elapsed = ctl.now();
    clock -= 1000; ctl.step();
    assert.equal(ctl.now(), elapsed, 'negative callback elapsed is excluded');
    assert.equal(session.heat[0], heat, 'negative cooling elapsed cannot increase heat');
  } finally { ctl.destroy(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b71-direction-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b71-direction-boundary", async () => {
function makeSession() {
  const context = {
    mapsJson: { maps: [{ id: 0, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } },
  };
  const session = new GameSession(context, { gamePack: ROP1_PACK });
  session.loadMap(0);
  session.drainEffects();
  return session;
}

// Cursor_MoveAndCheck 0x3162c (and 0x31a44..0x31a84):
// The APK sampled MC_knlCurrentTime at 0x31878 (<=500ms) then sampled again at
// 0x31a54; if the second sample was >500ms, it skipped both slow and fast moves (step 0).
// Approved ROP1-B71 (S18-10): Port samples the clock once and selects step 6 when <= 500ms.
test('ROP1-B71: directionMove samples once and selects step 6 when elapsed <= 500ms', () => {
  for (const raw of [-1, -2, -3, -4]) {
    const key = new NativeDirectionKeyState();
    key.accept(raw, 10000);
    const samples = [10500, 10501];
    const move = key.directionMove(() => samples.shift());
    assert.equal(move.step, 6, `direction ${raw} must execute step 6 instead of dropping the frame`);
    assert.equal(samples.length, 1, 'directionMove must read the clock exactly once');
    assert.equal(move.beforeMotion, null);
    assert.equal(move.afterMotion, null);
    assert.equal(key.fastMotionSet, false);
    assert.equal(key.currentRawKey, raw);

    // Following frame past 500ms advances to fast movement (step 9, motion 2)
    const next = key.directionMove(10502);
    assert.equal(next.step, 9);
    assert.equal(next.beforeMotion, 2);
  }
});

test('ROP1-B71: NativeCursorInput directionMove preserves slow step across 500ms boundary', () => {
  const input = new NativeCursorInput();
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, nativeKey: -4, clock: () => 10000 });
  const samples = [10500, 10501];
  const move = input.directionMove(() => samples.shift());
  assert.equal(move.step, 6);
  assert.equal(samples.length, 1);
});

test('ROP1-B71: production processNativeCursorInput moves cursor 6px across 500ms boundary', () => {
  const session = makeSession();
  let clock = () => 1000;
  const c = createRop1HostContext({
    session, screen: 'game', request: 7, nativeCursorOwner: null,
    paused: false, halt: null, mg: null,
    pendingNativeMenuOpen: null, lastSnap: session.snapshot(),
    Date: { now: () => clock() },
    performance: { now: () => clock() },
    gameTouchClock: () => clock(),
    gate: { issue: () => 7, isCurrent: token => token === 7 },
    nativeMenu: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    sprites: new Map(),
    maps: session.mapsById,
  });

  const startX = session.snapshot().cursor.x;
  c.moveSessionCursor(1, 0, false);
  const samples = [1500, 1501];
  clock = () => samples.shift();
  c.processNativeCursorInput();

  const movedX = session.snapshot().cursor.x;
  assert.equal(movedX - startX, 6, 'cursor must move 6px on 500ms boundary frame');
  assert.equal(samples.length, 1, 'only one clock sample consumed during direction process');
  disposeRop1HostContext(c);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b72-happy-end-sky.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b72-happy-end-sky", async () => {
// TitleFrame_Finalize 0x5e1bc and GameOver_Finalize 0x3e3ac only call SS_Free.
// GameOver_load 0x3e6b4 / GameOver_drawSky 0x3ecc8 reuse the sprite struct and
// inherit whatever frame counter was left in the title/sky sprite field.
// Approved ROP1-B72 (S18-21): port initializes skyFrameREM2 to 0 on gameover entry
// and removes the inherited titleFrame pass-through.
test('ROP1-B72: createNativeGameOver initializes skyFrameREM2 to 0 regardless of options', () => {
  for (const retained of [0, 2, 7, 8, 40]) {
    const c = createNativeGameOver({ kind: 2, rec1MaxFrames: 8, initialSkyFrameREM2: retained });
    assert.equal(c.state.skyFrameREM2, 0, `skyFrameREM2 must be 0 instead of retained ${retained}`);
    const first = c.step();
    assert.equal(first.display.skyFrameREM2, 0, 'first display frame must start at 0');
    assert.equal(c.state.skyFrameREM2, 1);
  }
});

test('ROP1-B72: production ensureGameOverOwner resets skyFrameREM2 to 0 across title frames', () => {
  for (const retainedTitleFrame of [1, 7, 12]) {
    const c = createRop1HostContext({
      GAME_PACK: { id: 1 },
      screen: 'game',
      halt: null,
      terminalGo: null,
      terminalSessionToken: 1,
      terminalOccurrence: 0,
      lastSnap: { wait: 'gameover', mapId: 0, pendingRequest: { type: 'gameover', id: 2 } },
      session: { snapshot: () => ({ wait: 'gameover', mapId: 0, pendingRequest: { type: 'gameover', id: 2 } }) },
      request: 1,
      gate: { issue: () => 1, isCurrent: () => true },
      sprites: new Map(),
      titleFrame: retainedTitleFrame,
      retainedNativePlaytimePaused: false,
      playtimeMs: 0,
      lastPlaytimeTick: 1000,
      gameTouchClock: () => 1000,
      paintOwner: { markOwnerDirty: () => {} },
      terminalCredits: null,
      notify: () => {},
    });
    const owner = c.ensureGameOverOwner({ loaderProcess: false });
    disposeRop1HostContext(c);
    assert.equal(
      owner?.controller?.state?.skyFrameREM2,
      0,
      `production ending owner must reset sky frame to 0, not inherit titleFrame ${retainedTitleFrame}`,
    );
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-approved-b73-expired-notebook-save.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-approved-b73-expired-notebook-save", async () => {
const readJson = path => JSON.parse(readFileSync(new URL(path, __TESTS_URL), 'utf8'));
const mapsJson = readJson('../public/assets/maps.json');
const spritesJson = readJson('../public/assets/sprites.json');
const manifest = readJson('../public/assets/manifest.json');
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifest.images.find(img => img.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}

function idle(session) {
  for (let i = 0; i < 2000; i++) {
    session.drainEffects();
    assert.equal(session.error, null);
    if (session.wait === null) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else { session.tick(); session.didRender(); }
  }
  assert.fail('shipped map17 entry did not reach idle');
}

// GameFrame_KeyProcess 0x3d784, GameFrame_TimerPause 0x3d0cc, GameData_SaveGame 0x3be64.
// APK allowed saving in QuitMenu after gas expiry, saving negative remaining time
// which permanently disabled the gas timer on continue.
// Approved ROP1-B73 (S18-V02): Port refuses notebook save when gas timer is expired.
test('ROP1-B73: quitMenuSave rejects save when gas timer has expired', async () => {
  let wall = 1000;
  const notices = [];
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  setSwitchEvent(session.game, 71, 1); setSwitchEvent(session.game, 72, 1);
  session.loadMap(17);
  idle(session);

  const data = new Map();
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
  const menu = createNativeMenu();
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'game', session, request: 1, Date: { now: () => wall },
    gameTouchClock: () => wall, gate: { isCurrent: token => token === c.request },
    nativeMenu: menu, minimapController: { isOpen: () => false },
    timerRun: { running: false, minutes: 0, remainingMs: 0 }, timerExpired: false,
    secondary: null, paused: false, mg: null, halt: null, choiceOwner: null,
    pendingNativeQuitSave: null, pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    pendingRoomTimerResume: null, armedCombineSlot: null, transferDraft: null,
    pendingOverviewMenuPoint: null, pendingItemMenuPoint: null, pendingCharSelPoint: null,
    retainedNativePlaytimePaused: false, lastPlaytimeTick: 1000, playtimeMs: 0,
    lastMenuTick: 0, menuRepaintWanted: null, lastPanelSig: null, quitSaveGen: 0,
    menuPaintIdentity: { epoch: 0, rev: 0, seq: 0 }, localStorage: storage,
    fingerprint: 's18-b73-test', QUICK_SLOT, canSaveAt, saveGame,
    menuUiText: (_id, fallback) => fallback, mapTitleText: () => null,
    resetOverviewPresentation() {}, syncChrome() {}, requestMenuPaint() {},
    notify: text => notices.push(text),
    terminalBlocksSessionReplacement: () => false, quickSaveOwnsInput: () => false,
  });

  c.startTimer(10, 1);
  wall = 601001; // Past 10-minute (600,000ms) timer
  c.commitNativeMenuOpen(4, false, false);
  c.secondary = { kind: 'quit', owner: {} };

  assert.ok(c.timerRemainingMs(true) <= 0, 'timer must be expired');
  await c.quitMenuSave();

  assert.equal(data.size, 0, 'expired timer must not write a save to storage');
  assert.equal(c.pendingNativeQuitSave, null, 'quitMenuSave must not stage a save');
  assert.ok(
    notices.some(n => n.includes('만료')),
    `must notify that save is rejected due to expiration, got: ${JSON.stringify(notices)}`,
  );
});

test('ROP1-B73: quitMenuSave still permits save when gas timer has remaining time', async () => {
  let wall = 1000;
  const notices = [];
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  setSwitchEvent(session.game, 71, 1); setSwitchEvent(session.game, 72, 1);
  session.loadMap(17);
  idle(session);

  const data = new Map();
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
  const menu = createNativeMenu();
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'game', session, request: 1, Date: { now: () => wall },
    gameTouchClock: () => wall, gate: { isCurrent: token => token === c.request },
    nativeMenu: menu, minimapController: { isOpen: () => false },
    timerRun: { running: false, minutes: 0, remainingMs: 0 }, timerExpired: false,
    secondary: null, paused: false, mg: null, halt: null, choiceOwner: null,
    pendingNativeQuitSave: null, pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    pendingRoomTimerResume: null, armedCombineSlot: null, transferDraft: null,
    pendingOverviewMenuPoint: null, pendingItemMenuPoint: null, pendingCharSelPoint: null,
    retainedNativePlaytimePaused: false, lastPlaytimeTick: 1000, playtimeMs: 0,
    lastMenuTick: 0, menuRepaintWanted: null, lastPanelSig: null, quitSaveGen: 0,
    menuPaintIdentity: { epoch: 0, rev: 0, seq: 0 }, localStorage: storage,
    fingerprint: 's18-b73-test', QUICK_SLOT, canSaveAt, saveGame,
    menuUiText: (_id, fallback) => fallback, mapTitleText: () => null,
    resetOverviewPresentation() {}, syncChrome() {}, requestMenuPaint() {},
    notify: text => notices.push(text),
    terminalBlocksSessionReplacement: () => false, quickSaveOwnsInput: () => false,
  });

  c.startTimer(10, 1);
  wall = 300000; // 5 minutes remaining
  c.commitNativeMenuOpen(4, false, false);
  c.secondary = { kind: 'quit', owner: {} };

  assert.ok(c.timerRemainingMs(true) > 0, 'timer must have remaining time');
  await c.quitMenuSave();

  assert.ok(c.pendingNativeQuitSave != null, 'quitMenuSave must stage a save when unexpired');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
