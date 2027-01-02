// Consolidated unit suite (23 source files): tests/unit/rop1/rop1-vm-fast-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { cursorCollisionRect, nativeSequenceCollisionRect } from '../../../src/packs/rop1/domain/cursor-geometry.js';
import { NativeDirectionKeyState } from '../../../src/packs/rop1/domain/native-direction-key.js';
import { createPack1NativeRandom, pack1NativeRandom } from '../../../src/packs/rop1/domain/native-random.js';
import { checkNativeCursorContact, clearMenuTuple, hitTest, NativeCursorInput, pickUseSlot, resetUseActor, resolveSceneLayout, spriteCollisionRect, transferItemTo } from '../../../src/packs/rop1/application/player-actions.js';
import { createProfile as __imp_0_createProfile, createRankData, exportProfile, importProfile, MAX_RANK_SECONDS, PACK1_NATIVE_MAX_RANK_SECONDS, sortRank } from '../../../src/platform/classic/profile.js';
import { getGamePack, ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK } from '../../../src/game/registry.js';
import { CONDITION_CODE_MAX, FUNCTION_OPCODE_MAX, parseConditionChunk } from '../../../src/platform/classic/script.js';
import { getSwitchChar, insertItem, readNpcSwitch, setSwitchChar } from '../../../src/platform/classic/state.js';
import { GameSession, MINIGAME_OUTCOMES, MINIGAME_SUCCESS_FLAGS, NEW_GAME_MAP_ID, TIMER_EVENT_BIT, TIMER_EVENT_CHUNK, TRIGGER_ENTRY, TRIGGER_INSPECT } from '../../../src/packs/rop1/application/vm.js';
import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { applyPack1ConditionCorrections, APPROVED_CHOICE_LABEL_CORRECTIONS, APPROVED_CORRECTED_INSTRUCTION_SITES, APPROVED_SIDE_EFFECTS, CATALOG_OVERLAYS, createPatchPolicy, DEFAULT_PATCH_POLICY, defaultPatchPolicy, DIALOGUE_TEXT_OVERLAYS, DIALOGUE_TUTORIAL_ICON_OVERLAYS, getActivePatchPolicy, getApprovedSideEffects, getCorrectedInstructionSites, HELP_OVERLAYS, lookupCatalogOverlay, lookupChoiceLabelOverlay, lookupDialogueOverlay, lookupHelpOverlay, lookupOpeningDialogueOverlay, lookupTutorialIconOverlay, PACK1_CONDITION_HEX, PACK1_CONDITION_PATCHES, PACK1_FUNCTION_CORRECTION_HEX, parseApprovedIds, PATCH_MODES, setActivePatchPolicy, STRICT_ORIGINAL_POLICY, STUDIO_ROMANISED_MAP_ID, STUDIO_ROMANISED_TEXT_IDS, SYNTHETIC_CABINET_FUNC_ID, SYNTHETIC_CABINET_HEX, SYNTHETIC_WRONG_ITEM_FUNC_ID, SYNTHETIC_WRONG_ITEM_HEX, SYNTHETIC_ZONE_HIDE_FUNC_ID, SYNTHETIC_ZONE_HIDE_HEX, syntheticFunctionHex } from '../../../src/packs/rop1/domain/patches/index.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { paintNativeAlphaRect } from '../../../src/platform/classic/native-alpha.js';
import { describeCursor, resolveCursorMode } from '../../../src/packs/rop1/presentation/render/native-cursor.js';
import { paintNativeMenu } from '../../../src/packs/rop1/presentation/render/native-menu.js';
import { networkMenuPlan } from '../../../src/packs/rop1/presentation/render/native-network-menu.js';
import { keywordMenuPlan } from '../../../src/packs/rop1/presentation/render/native-secondary-menu.js';
import { deleteNoticePlan } from '../../../src/packs/rop1/presentation/render/native-title-menu.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { approvedOpeningText, approvedTutorialIconText, isDialogueIconsEnabled, layoutText, servedDialogueText } from '../../../src/platform/classic/text.js';
import { getCharacterDsc, getCharacterProfile, getDisasmInput, getEndingDsc, getEndingOutline, getItemDisAsmIdx, getItemDsc, getItemName, getKeywordDsc, getKeywordSubject, getProfileName, getUiText, loadCatalogs } from '../../../src/resources/catalogs.js';
import { getLinkedText } from '../../../src/resources/linked-text.js';
import { getHelpBank, getHelpBody, getHelpEntry, getHelpTitle, getHelpTopic, HELP_BANK_SHA256 } from '../../../src/resources/native-help-text.js';
import { getRtcm } from '../../../src/resources/native-menu-text.js';
import { getNetworkText } from '../../../src/resources/native-network-text.js';
import { directionParts, loadSprites } from '../../../src/resources/sprites.js';
import { applyEndingUnlock, createProfile as __imp_1_createProfile, DEFAULT_OPTIONS, formatClearTime, loadProfile, loadRank, PROFILE_FORMAT, PROFILE_KEY, PROFILE_VERSION, RANK_KEY, recordHappyEndClear, storeProfile, storeRank } from '../../../src/storage/profile.js';
import { createEnvelope, fingerprintOf, loadGame, migrateCheckpointEnvelope, NATIVE_FALLBACK_MAP_ID, peekSave, QUICK_SLOT, saveGame, slotKey, validateEnvelope } from '../../../src/packs/rop1/application/saves.js';
import * as saves from '../../../src/packs/rop1/application/saves.js';
import { createNativeNetworkMenu } from '../../../src/packs/rop1/presentation/ui/native-network-menu.js';
import { buildKeywordEnabledIds, createCharacterDetail, createEndingDetail, createKeywordDetail, createKeywordMenu, createOptionsMenu, optionsKey, optionsTouch } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { createNativeTitleMenu } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { planFreshReplacement } from '../../../src/packs/rop1/presentation/ui/native-title-transaction.js';
import { describePopup } from '../../../src/packs/rop1/presentation/ui/panels.js';
import * as completeness from '../../../tools/asset-completeness-rop123.mjs';
import { compareStep } from '../../../tools/diff-harness/comparator.mjs';
import { COLORS, nativeAlpha565, rgb565 } from '../../../tools/rop-audit/rop1-alpha-cpu-audit.mjs';
import { choiceStateKey, earnedStateKey } from '../../../tools/rop-audit/rop1-earned-actions-review.mjs';
import { applyBoundaryAction } from '../../../tools/rop-audit/rop1-earned-continuations-review.mjs';
import { loadMiniExitModules } from '../../../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { forkSession, stateKey as routeStateKey } from '../../../tools/rop-audit/rop1-route-branches-review.mjs';
import { drainStory } from '../../../tools/rop-audit/rop1-story-route-review.mjs';
import { cases } from '../../headless/cases.mjs';
import { makeS05TouchHost } from '../../helpers/s05-touch-host.js';
import { rop1FirePatch, rop1PatchEnabled } from '../../../src/packs/rop1/adapters/state.js';
import { createRop1HostContext } from '../../helpers/rop1-host-test-harness.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs, { readFileSync } from 'node:fs';
import path, { dirname, join, resolve } from 'node:path';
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

// --- tests/rop1-native-alpha.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-native-alpha", async () => {
test('native alpha matches independently ARM-verified RGB565 formula at every alpha and calibration color', () => {
  for (const [dst, src] of COLORS) for (let alpha = 0; alpha < 256; alpha++) {
    let pixel = new Uint8ClampedArray([...dst, 255]);
    const ctx = { canvas: { width: 1, height: 1 },
      getImageData() { return { data: pixel }; }, putImageData(image) { pixel = image.data; } };
    paintNativeAlphaRect(ctx, { x: 0, y: 0, w: 1, h: 1 }, alpha, src);
    assert.equal(rgb565(pixel), nativeAlpha565(dst, src, alpha));
    assert.equal(pixel[3], 255);
  }
});

test('native black alpha150 truncates unpacked RGB565 channels rather than using Canvas source-over', () => {
  const pixel = new Uint8ClampedArray([255, 255, 255, 255]);
  const ctx = { canvas: { width: 1, height: 1 }, getImageData() { return { data: pixel }; }, putImageData() {} };
  paintNativeAlphaRect(ctx, { x: 0, y: 0, w: 1, h: 1 }, 150);
  assert.deepEqual([...pixel], [96, 100, 96, 255]);
});

test('native alpha clips explicit rectangle to framebuffer bounds; empty/zero-alpha rectangles do not read pixels', () => {
  const calls = [], ctx = { canvas: { width: 4, height: 5 },
    getImageData(...rect) { calls.push(rect); return { data: new Uint8ClampedArray(rect[2] * rect[3] * 4) }; },
    putImageData(image, x, y) { calls.push([x, y, image.data.length]); } };
  paintNativeAlphaRect(ctx, { x: -2, y: 3, w: 5, h: 7 }, 150);
  assert.deepEqual(calls, [[0, 3, 3, 2], [0, 3, 24]]);
  calls.length = 0;
  paintNativeAlphaRect(ctx, { x: 0, y: 0, w: 4, h: 5 }, 0);
  paintNativeAlphaRect(ctx, { x: 5, y: 0, w: 4, h: 5 }, 150);
  assert.deepEqual(calls, []);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-native-cursor-contact.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-native-cursor-contact", async () => {
// ARM contract unit tests: these are not original-game/pixel verification.

const rect = (x, y, width, height) => ({ present: true, x, y, width, height });
const frame = (a, b = null, extra = []) => ({ directions: [{ collisionA: a, collisionB: b }, ...extra] });
const def = (...sequences) => ({ parsed: { sequences: sequences.map(frames => ({ frames })) } });
const cursorDefs = {
  'c/_SPR_C_0': def([frame(rect(-4, -4, 14, 14))], [frame(rect(-4, -4, 14, 14))],
    [frame(rect(-4, -4, 18, 14))], [frame(rect(-4, -4, 18, 14))]),
  'c/_SPR_C_1': def([frame(rect(-4, -4, 14, 14))], [frame(rect(-3, -5, 13, 18))],
    [frame(rect(-4, -4, 14, 14))], [frame(rect(-4, -4, 14, 14))]),
};
const snapshot = (extra = {}) => ({
  cursor: { x: 100, y: 100, type: 0, visible: true }, doors: [], zones: [],
  viewport: { dims: { w: 300, h: 300 } }, edgeMap: [-1, -1, -1, -1], ...extra,
});
const door = (extra = {}) => ({ x: 105, y: 105, w: 10, h: 10, state: 1, imageIndex: -1, eventId: 7, ...extra });
const check = (input, snap, map = {}, defs = cursorDefs, options = {}) =>
  checkNativeCursorContact(input, snap, map, defs, options);

test('last present direction1 A is cached; B, other directions and absent later A do not replace it', () => {
  const d = def([frame(rect(1, 2, 3, 4), rect(-50, -50, 100, 100), [{ collisionA: rect(-60, -60, 120, 120) }]),
    frame(rect(5, 6, 7, 8)), frame({ present: false })]);
  assert.deepEqual(nativeSequenceCollisionRect(d, 100, 200), { x: 105, y: 206, w: 7, h: 8 });
  assert.deepEqual(nativeSequenceCollisionRect(def([]), 100, 200), { x: 100, y: 200, w: 0, h: 0 });
  assert.deepEqual(nativeSequenceCollisionRect(def([frame(rect(255, 128, 128, 256))])), { x: -1, y: -128, w: -128, h: 0 });
  assert.notDeepEqual(spriteCollisionRect(d, 100, 200), nativeSequenceCollisionRect(d, 100, 200));
});

test('cursor collision bank/motion is explicit; legacy omitted options remain14x14', () => {
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }), { x: 96, y: 96, w: 14, h: 14 });
  // Approved ROP1-B342 (S05-03): the armed item measures the painted icon rect at every motion, not the hand jump box (-4,-4,18,14).
  // Approved ROP1-B340 (S05-01): the item jump box is retired, so the hit area stays the icon rect even while motion 3 runs.
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }, { mode: 'item', iconIndex: 0, motion: 2, spriteDefs: cursorDefs }), { x: 100, y: 100, w: 13, h: 13 });
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }, { mode: 'item', iconIndex: 0, motion: 3, spriteDefs: cursorDefs }), { x: 100, y: 100, w: 13, h: 13 });
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }, { mode: 'foot', motion: 1, spriteDefs: cursorDefs }), { x: 97, y: 95, w: 13, h: 18 });
  // Hand and foot banks are unchanged; item without a valid icon falls back to the examine bank (describeCursor falls back to examine art for the same index).
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }, { mode: 'item', motion: 2, spriteDefs: new Map(Object.entries(cursorDefs)) }), { x: 96, y: 96, w: 18, h: 14 });
});

test('actual cursor resources agree with signed cached dimensions', () => {
  const stored = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')).sprites;
  const defs = Array.isArray(stored) ? Object.fromEntries(stored.map(d => [d.name, d])) : stored;
  assert.deepEqual(nativeSequenceCollisionRect(defs['c/_SPR_C_0'], 0, 0, 2), { x: -4, y: -4, w: 18, h: 14 });
  assert.deepEqual(nativeSequenceCollisionRect(defs['c/_SPR_C_1'], 0, 0, 1), { x: -3, y: -5, w: 13, h: 18 });
});

test('transparent door origin is x-2,y-5 with inclusive edge contact, including hidden cursor', () => {
  const input = new NativeCursorInput();
  const snap = snapshot({ cursor: { x: 100, y: 100, visible: false }, doors: [door({ x: 112, y: 115 })] });
  assert.deepEqual(check(input, snap), { mode: 'foot', edge: 0, doorIndex: 0, hit: { kind: 'door', index: 0, eventId: 7 } });
  assert.equal(resolveCursorMode({ ...snap, nativeCursorInput: input.snapshot() }).mode, 'hidden');
  assert.equal(hitTest(snap.cursor, snap, {}, cursorDefs), null, 'legacy path unchanged');
});

test('first closed transparent door blocks later open door and sprite/zone, including negative event', () => {
  const input = new NativeCursorInput();
  const snap = snapshot({ doors: [door({ state: 0, eventId: -1 }), door({ eventId: 8 })], zones: [{ x: 96, y: 96, w: 14, h: 14, eventId: 9 }] });
  assert.deepEqual(check(input, snap), { mode: 'examine', edge: 0, doorIndex: 0, hit: { kind: 'door', index: 0, eventId: -1 } });
});

test('fast cursor width reaches a door that normal width misses; contact persists after motion retirement', () => {
  const input = new NativeCursorInput();
  const snap = snapshot({ doors: [door({ x: 116 })] });
  assert.equal(check(input, snap).hit, null);
  input.setMovement(2, 4, 'examine');
  assert.equal(check(input, snap).mode, 'foot');
  assert.equal(input.beforeFootMovement.motion, 2);
  input.releaseKey();
  assert.equal(input.pending, false);
  assert.equal(input.snapshot().contact.mode, 'foot');
  // Paint does not infer a new contact from a changed coordinate/layout.
  const moved = { ...snap, cursor: { ...snap.cursor, x: 250 }, nativeCursorInput: input.snapshot() };
  assert.equal(resolveCursorMode(moved, { doors: [] }).mode, 'foot');
});

test('edge check preserves stored event and first-object-only check preserves stored edge', () => {
  const input = new NativeCursorInput();
  const snap = snapshot({ doors: [door()] });
  check(input, snap);
  const atEdge = { ...snap, cursor: { ...snap.cursor, x: 15 }, edgeMap: [-1, -1, 9, -1] };
  const edge = check(input, atEdge);
  assert.equal(edge.edge, 3);
  assert.deepEqual(edge.hit, { kind: 'door', index: 0, eventId: 7 });
  assert.equal(edge.doorIndex, null);
  assert.equal(check(input, { ...snap, doors: [] }, {}, cursorDefs, { checkEdge: false }).edge, 3);
  assert.equal(input.contact.hit.eventId, 7);
  assert.equal(check(input, { ...snap, doors: [] }).hit, null);
  assert.equal(input.contact.mode, 'examine');
});

test('each missed/skipped door restores saved movement and recomputes width but retains entry origin', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('examine');
  input.setMovement(2, 4, 'examine');
  input.syncMovementMode('foot');
  input.pressOk('foot', 8); // entry rect x97,y95,w13,h18
  const snap = snapshot({ doors: [door({ imageIndex: 5, state: 0 }), door({ x: 117, y: 100 })] });
  const contact = check(input, snap, {}, cursorDefs, { checkEdge: false });
  // Door1 left115 = cached entry97 + restored width18. Re-reading entryX
  // would use96 and miss; not restoring W/H would use13 and miss.
  assert.equal(contact.hit?.index, 1);
  assert.equal(contact.mode, 'foot');
});

test('object-only check with no doors and no hits does not restore an existing foot mode', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('examine');
  input.syncMovementMode('foot');
  assert.deepEqual(check(input, snapshot(), {}, cursorDefs, { checkEdge: false }), { mode: 'foot', edge: 0, doorIndex: null, hit: null });
});

test('sprites precede zones, honor slot visibility/motion and normalize stored null event to-1', () => {
  const input = new NativeCursorInput();
  const defs = { ...cursorDefs, 'os/_SPR_ANI_00': def([frame(rect(0, 0, 1, 1))], [frame(rect(90, 90, 1, 1))]) };
  const map = { sprites: [{ x: 100, y: 100, resourceId: 0, eventId: null }] };
  const snap = snapshot({ zones: [{ x: 100, y: 100, w: 1, h: 1, eventId: 8 }] });
  assert.deepEqual(check(input, snap, map, defs).hit, { kind: 'sprite', index: 0, eventId: -1 });
  assert.deepEqual(check(input, snap, map, new Map(Object.entries(defs))).hit, { kind: 'sprite', index: 0, eventId: -1 });
  assert.equal(check(input, { ...snap, spriteMotions: { 0: 1 } }, map, defs).hit.kind, 'zone');
  assert.equal(check(input, { ...snap, objShow: { '5:0': false } }, map, defs).hit.kind, 'zone');
  assert.equal(check(input, { ...snap, objShow: { '5:0': false, '6:0': false } }, map, defs).hit, null);
});

// Approved ROP1-B17 (S05-04): checkCollision 0x2ff8c rejects only zero extents.
// Production checkNativeCursorContact rejects negative extents as well.
test('Approved ROP1-B17 (S05-04): negative and zero target extents miss; a positive overlap still hits', () => {
  const input = new NativeCursorInput();
  const negative = snapshot({ zones: [{ x: 110, y: 100, w: -5, h: 1, eventId: 6 }] });
  assert.equal(check(input, negative).hit, null);
  assert.equal(check(input, { ...negative, zones: [{ ...negative.zones[0], w: 0 }] }).hit, null);
  assert.equal(check(input, snapshot({ zones: [{ x: 100, y: 100, w: 5, h: 1, eventId: 6 }] })).hit?.eventId, 6);
});

test('image doors use explicit image-resource dimensions and bottom-center anchor, not sentinel geometry', () => {
  const input = new NativeCursorInput();
  const snap = snapshot({ doors: [door({ x: 116, y: 116, imageIndex: 7, w: 0, h: 0 })] });
  assert.equal(check(input, snap).hit, null);
  assert.equal(check(input, snap, {}, cursorDefs, { imageDimensions: new Map([[7, { w: 13, h: 6 }]]) }).hit.eventId, 7);
  assert.equal(input.contact.mode, 'examine', 'image door never changes to foot');
  assert.equal(check(input, { ...snap, doors: [{ ...snap.doors[0], state: 0 }] }, {}, cursorDefs, { imageDimensions: { 7: { w: 13, h: 6 } } }).hit, null);
});

test('snapshot copies contact and hit, and movement-mode transitions retain target and edge', () => {
  const input = new NativeCursorInput();
  check(input, snapshot({ doors: [door()] }));
  const saved = input.snapshot();
  saved.contact.hit.eventId = 999;
  saved.contact.mode = 'item';
  assert.equal(input.contact.hit.eventId, 7);
  input.syncMovementMode('examine');
  input.changeType('item');
  assert.equal(input.contact.mode, 'item');
  assert.equal(input.contact.hit.eventId, 7);
  assert.equal(input.contact.edge, 0);
});

test('opcode9 direct type change preserves both bank frames, sequence, saved-foot history, hit, edge and confirmation', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('examine');
  input.setMovement(3, 4, 'examine');
  input.syncMovementMode('foot');
  input.pressOk('foot', 8);
  input.setMovement(2, 3, 'foot');
  input.movement.frame = 2;
  input.contact = { mode: 'foot', edge: 3, doorIndex: null, hit: { kind: 'door', index: 0, eventId: 7 } };
  const saved = structuredClone({ before: input.beforeFootMovement, confirmation: input.confirmation, contact: input.contact, movement: input.movement, sequence: input.sequence });
  input.changeType('examine');
  assert.equal(input.visualMode, 'examine');
  assert.deepEqual(input.contact, { ...saved.contact, mode: 'examine' });
  // Cursor_ChangeCursorType 0x2fe60..0x2fe70 changes only type. The next
  // Cursor_drawCursor 0x30b34..0x30b80 reads examine frame 0, not foot frame 2.
  assert.deepEqual(input.movement, { ...saved.movement, mode: 'examine', frame: 0 });
  assert.deepEqual(input.bankFrames, { examine: 0, foot: 2 });
  assert.deepEqual(input.confirmation, saved.confirmation);
  assert.deepEqual(input.beforeFootMovement, saved.before);
  assert.equal(input.sequence, saved.sequence);
});

test('after direct type0 the next no-edge check restores retained before-motion once', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('examine');
  input.lastDirection = 4;
  input.setMovement(3, 4, 'examine');
  input.movement.frame = 2;
  input.syncMovementMode('foot');
  input.changeType('examine');
  assert.equal(input.beforeFootMode, 'examine');
  check(input, snapshot());
  // Approved ROP1-B341 (S05-02): the APK restores the saved motion-3 from frame 0; the port saves a motion-3 as ended motion 0, so no jump is replayed.
  assert.equal(input.movement.motion, 0);
  assert.equal(input.movement.frame, 0);
  assert.equal(input.movement.direction, 4);
  assert.equal(input.beforeFootMovement, null);
  assert.equal(input.beforeFootMode, null);
  const sequence = input.sequence;
  check(input, snapshot());
  assert.equal(input.sequence, sequence);
});

test('retained before-type blocks nested foot entry after a direct type write', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('item');
  input.syncMovementMode('foot');
  input.changeType('examine');
  input.syncMovementMode('foot');
  assert.equal(input.visualMode, 'examine');
  assert.equal(input.beforeFootMode, 'item');
  input.syncMovementMode('examine');
  assert.equal(input.visualMode, 'item', 'saved type, not requested fallback, is restored');
  assert.equal(input.beforeFootMode, null);
});

test('current item type clears saved before-state without restoring its motion', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('examine');
  input.setMovement(3, 4, 'examine');
  input.syncMovementMode('foot');
  input.setMovement(2, 2, 'foot');
  input.changeType('item');
  const sequence = input.sequence;
  input.syncMovementMode('item');
  assert.equal(input.movement.motion, 2);
  assert.equal(input.sequence, sequence);
  assert.equal(input.beforeFootMovement, null);
  assert.equal(input.beforeFootMode, null);
});

test('setUseCursorIdx changes only native type lanes and preserves confirmation duration through selection', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('item'); input.setMovement(3, 4, 'item'); input.syncMovementMode('foot');
  input.pressOk('foot', 8);
  const confirmation = { ...input.confirmation }, before = { ...input.beforeFootMovement };
  input.setUseCursorIndex(-1);
  assert.equal(input.visualMode, 'foot'); assert.equal(input.beforeFootMode, 'examine');
  assert.deepEqual(input.confirmation, confirmation); assert.deepEqual(input.beforeFootMovement, before);
  // S05-01: setUseCursorIdx 0x2fecc sets type=1 without changing motion or mutating
  // retained confirmation; Cursor_drawCursor 0x30b1c/0x30c38..0x30c44 completes doingOkKey immediately
  // on the first direct-image draw when motion==1. An earlier sprite receipt is rejected.
  input.setUseCursorIndex(7);
  assert.equal(input.visualMode, 'item'); assert.equal(input.beforeFootMode, 'examine');
  assert.deepEqual(input.confirmation, confirmation);
  assert.deepEqual(input.beforeFootMovement, before);
  // An old sprite receipt cannot complete the item icon
  assert.equal(input.painted({ ...confirmation, mode: 'foot' }), false);
  assert.equal(input.painted({ sequence: input.confirmation.sequence, mode: 'item', frame: 0, frameCount: 1 }), true);
  assert.equal(input.confirmation, null);
});

test('S05-01 inventory item selection derives completion from icon paint and clearing restores examine cap', () => {
  const spriteData = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
  const session = new GameSession({
    mapsJson: {
      maps: [{
        id: 0, imageId: 0,
        sprites: [], doors: [],
        conditions: { chunks: [{ id: 0, hex: '' }] },
        functions: { chunks: [{ id: 0, hex: '' }] },
        strings: { entries: [] },
      }],
    },
    spritesJson: spriteData,
    imageDimensions: { 0: { w: 240, h: 400 } },
  });
  session.enterMap(0);
  session.gamePack = { id: 1, name: 'rop1' };
  session.game.itemSlots = [13];

  const input = new NativeCursorInput();
  session.nativeCursorInput = input;

  // Start confirmation under examine mode (4 frames)
  assert.equal(input.pressOk('examine', 4), true);
  // Advance 1 frame
  assert.equal(input.painted({ sequence: input.confirmation.sequence, mode: 'examine', frame: 0 }), false);
  assert.equal(input.confirmation.frame, 1);

  // Pick use slot 0 (item 13) via production pickUseSlot (ItemPopupList_setUseItemMode 0x4b750 -> setUseCursorIdx 0x2fecc)
  pickUseSlot(session, 0);

  // Confirmation mode and duration are preserved through selection/preflight (not eagerly mutated)
  assert.equal(input.confirmation.mode, 'examine');
  assert.equal(input.confirmation.frameCount, 4);
  assert.equal(input.confirmation.frame, 1);

  // Clearing selection before the icon paint restores examine mode without completing prematurely
  clearMenuTuple(session);
  assert.equal(input.visualMode, 'examine');
  assert.equal(input.confirmation.mode, 'examine');
  assert.equal(input.confirmation.frameCount, 4);

  // An examine sprite paint increments frame to 2 and does NOT complete
  assert.equal(input.painted({ sequence: input.confirmation.sequence, mode: 'examine', frame: 1, frameCount: 4 }), false);
  assert.equal(input.confirmation.frame, 2);

  // Frame 2 paint does not complete
  assert.equal(input.painted({ sequence: input.confirmation.sequence, mode: 'examine', frame: 2, frameCount: 4 }), false);
  assert.equal(input.confirmation.frame, 3);

  // Frame 3 paint completes the 4-frame examine confirmation (Cursor_drawCursor 0x30be4..0x30bfc)
  assert.equal(input.painted({ sequence: input.confirmation.sequence, mode: 'examine', frame: 3, frameCount: 4 }), true);
  assert.equal(input.confirmation, null);
});

test('S05-01 abandoned icon preflight receipt is rejected after selection clear', () => {
  const session = new GameSession({
    mapsJson: {
      maps: [{
        id: 0, imageId: 0,
        sprites: [], doors: [],
        conditions: { chunks: [{ id: 0, hex: '' }] },
        functions: { chunks: [{ id: 0, hex: '' }] },
        strings: { entries: [] },
      }],
    },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 400 } },
  });
  session.enterMap(0);
  session.gamePack = { id: 1, name: 'rop1' };
  session.game.itemSlots = [13];
  const input = new NativeCursorInput();
  session.nativeCursorInput = input;
  input.syncMovementMode('examine');
  input.pressOk('examine', 4);

  pickUseSlot(session, 0);
  assert.equal(input.visualMode, 'item');
  const iconReceipt = { sequence: input.confirmation.sequence, mode: 'item', frame: 0, frameCount: 1 };

  // Clear selection before icon receipt is processed
  clearMenuTuple(session);
  assert.equal(input.visualMode, 'examine');

  // Abandoned icon receipt must be rejected (cannot complete examine confirmation)
  assert.equal(input.painted(iconReceipt), false);
  assert.notEqual(input.confirmation, null);
  assert.equal(input.confirmation.mode, 'examine');
  assert.equal(input.confirmation.frame, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-native-cursor-foot-condition.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-native-cursor-foot-condition", async () => {
      const createProfile = __imp_0_createProfile;
const read=name=>JSON.parse(readFileSync(new URL(`../public/assets/${name}`,__TESTS_URL),'utf8'));
const mapsJson=read('maps.json'),spritesJson=read('sprites.json'),manifest=read('manifest.json'),catalogs=loadCatalogs(read('catalogs.json'));
const images=new Map(manifest.images.map(image=>[image.id,image])),imageDimensions={};
for(const record of manifest.records){const match=/^mt\/_IMG_M_(\d+)$/.exec(record.name??''),image=images.get(record.imageIds?.[0]);if(match&&image)imageDimensions[Number(match[1])]={w:image.width,h:image.height};}
const characterData={profileOfRow:row=>getCharacterProfile(catalogs,row),profileName:profile=>getProfileName(catalogs,profile)};
function drain(session){
  for(let i=0;i<2000;i++){
    assert.equal(session.error,null);
    if(!session.busy)return;
    if(session.wait==='dialogue')session.advanceDialogue();
    else if(session.wait==='popup')session.dismissPopup();
    else {session.didRender();session.tick();}
  }
  assert.fail('The actual map bytecode did not reach room idle');
}
function room29(){
  // Explicit room fixture. The assertions exercise normal original bytecode,
  // cursor contact and item-menu APIs; this is not an earned-route certificate.
  const session=new GameSession({mapsJson,spritesJson,imageDimensions,characterData,clearCount:1,profile:createProfile({endings:[2,0,0]}),nativeUseData:[-1,-1,-1]});
  assert.equal(insertItem(session.game,41),true);setSwitchChar(session.game,24,1);
  session.loadMap(29);drain(session);assert.equal(session.mapId,29);
  return session;
}
function cursorTypeCondition(session,value){
  return session.evaluateCondition({code:6,operands:Uint8Array.of(value),offset:0},3);
}

test('actual M29 edge contact selects the original foot branch rather than the item hint',()=>{
  const session=room29();session.touchMoveTo(125,140);
  assert.ok(session.nativeCursorInput instanceof NativeCursorInput);
  assert.equal(cursorTypeCondition(session,0),true);
  assert.equal(cursorTypeCondition(session,1),false);
  pickUseSlot(session,0);
  assert.equal(cursorTypeCondition(session,1),true);
  assert.equal(cursorTypeCondition(session,0),false);
  session.touchMoveTo(66,191);
  assert.equal(session.nativeCursorInput.contact.mode,'foot');
  assert.equal(session.nativeCursorInput.contact.edge,2);
  assert.equal(session.game.cursorType,1,'The armed item bank survives the temporary foot cursor');
  assert.equal(cursorTypeCondition(session,2),true);
  assert.equal(cursorTypeCondition(session,0),false);
  assert.equal(cursorTypeCondition(session,1),false);
  const executed=[],execute=session.execute.bind(session);
  session.execute=(frame,ins)=>{executed.push({func:frame.id,opcode:ins.opcode,operands:[...ins.operands]});return execute(frame,ins);};
  assert.equal(session.moveEdge(2),true);drain(session);
  assert.deepEqual(executed,[{func:8,opcode:37,operands:[255,11]},{func:8,opcode:37,operands:[0,12]},{func:8,opcode:39,operands:[13]}]);
  assert.equal(session.mapId,29);
  assert.deepEqual(session.game.itemSlots,[41]);
  assert.deepEqual(session.game.useData,[41,0,0]);
});

test('normal transfer-menu confirmation restores item mode at the same M29 edge',()=>{
  const session=room29();session.touchMoveTo(66,191);
  assert.equal(session.nativeCursorInput.contact.mode,'foot');
  assert.equal(cursorTypeCondition(session,2),true);
  const transfer=transferItemTo(session,session.snapshot(),catalogs,0,24);
  assert.equal(transfer.profile,8);
  assert.equal(session.nativeCursorInput.contact.mode,'item');
  assert.equal(cursorTypeCondition(session,1),true);
  assert.equal(cursorTypeCondition(session,2),false);
  assert.deepEqual(session.game.useData,[41,0,8]);
  session.tick();session.didRender();
  assert.equal(session.nativeCursorInput.contact.mode,'item','The ordinary Process keeps the menu-written item cursor');
  assert.equal(describeCursor(session.snapshot()).mode,'item','The renderer reads the saved contact without recalculating the edge');
  // No subsequent movement/contact refresh: menu confirmation has just
  // changed the actual cursor type while the edge direction remains armed.
  assert.equal(session.moveEdge(2),true);drain(session);
  assert.equal(session.mapId,27);
  assert.deepEqual(session.game.itemSlots,[]);
  assert.deepEqual(session.game.useData,[-1,-1,-1]);
});

test('the temporary foot cursor override is confined to the Pack1 VM',()=>{
  const session=room29();pickUseSlot(session,0);session.touchMoveTo(66,191);
  assert.equal(cursorTypeCondition(session,2),true);
  // Exercise the existing shared-VM discriminator without loading or
  // inspecting any excluded pack's game data.
  session.gamePack={...ROP1_PACK,id:2};
  assert.equal(cursorTypeCondition(session,1),true);
  assert.equal(cursorTypeCondition(session,2),false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-native-direction-key-state.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-native-direction-key-state", async () => {
// ARM-derived state-boundary tests, not original-game/pixel verification.

const movement = (step, direction, extra = {}) => ({
  step, beforeMotion: null, afterMotion: null, direction, keepHeld: true, ...extra,
});

test('original raw direction codes retain handset2/8 semantics', () => {
  for (const [raw, direction] of [[-1, 1], [50, 1], [-2, 2], [56, 2], [-3, 3], [52, 3], [-4, 4], [54, 4]]) {
    const state = new NativeDirectionKeyState();
    assert.equal(state.accept(raw, 1000), true);
    assert.deepEqual(state.directionMove(1055), movement(6, direction));
  }
});

test('6917 saved55ms key interval selects6, not the script bank default5', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-2, 313125);
  assert.deepEqual(state.directionMove(313180), movement(6, 2));
  assert.equal(state.currentRawKey, -2);
  assert.equal(state.currentDownTime, 313125);
});

test('500ms is slow and501ms installs the fast motion before moving exactly once', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-4, 1000);
  assert.deepEqual(state.directionMove(1499), movement(6, 4));
  assert.deepEqual(state.directionMove(1500), movement(6, 4));
  assert.deepEqual(state.directionMove(1501), movement(9, 4, { beforeMotion: 2 }));
  assert.deepEqual(state.directionMove(1600), movement(9, 4));
  assert.equal(state.fastMotionSet, true);
});

test('occupied same-key repeat keeps history; a different key replaces the slot', () => {
  // Approved ROP1-B88 (S05-01): GameFrame_KeyPressed 0x3dc70 drops the later key; the port replaces it.
  const state = new NativeDirectionKeyState();
  state.accept(-1, 1000);
  const before = { ...state };
  assert.equal(state.accept(-1, 1200), false);
  assert.deepEqual({ ...state }, before);
  assert.equal(state.accept(-2, 1400), true);
  assert.equal(state.currentRawKey, -2);
  assert.equal(state.currentDownTime, 1400);
  assert.equal(state.previousRawKey, -2);
  assert.equal(state.previousDownTime, 1400);
  assert.equal(state.pendingDouble, false);
  assert.equal(state.fastMotionSet, false);
  assert.deepEqual(state.directionMove(1501), movement(6, 2));
});

test('double threshold uses accepted-down gap198/199/200, not keyup time', () => {
  for (const gap of [198, 199, 200]) {
    for (const releaseDelay of [1, 197]) {
      const state = new NativeDirectionKeyState();
      state.accept(-2, 1000);
      state.directionMove(1000 + releaseDelay);
      state.release();
      state.accept(-2, 1000 + gap);
      const expected = gap <= 199
        ? movement(40, 2, { afterMotion: 3 }) : movement(6, 2);
      assert.deepEqual(state.directionMove(1000 + gap + 55), expected, `${gap}/${releaseDelay}`);
    }
  }
});

test('double is consumed once; following held frame uses6 without resetting motion3', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-3, 1000); state.release(); state.accept(-3, 1100);
  assert.deepEqual(state.directionMove(1155), movement(40, 3, { afterMotion: 3 }));
  assert.equal(state.pendingDouble, false);
  assert.deepEqual(state.directionMove(1210), movement(6, 3));
});

test('blocked Process preserves double latch and continues aging the held clock', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-1, 1000); state.release(); state.accept(-1, 1100);
  const before = { ...state };
  assert.equal(state.directionMove(1700, { blocked: true }), null);
  assert.deepEqual({ ...state }, before);
  assert.deepEqual(state.directionMove(1750), movement(40, 1, { afterMotion: 3 }));
  assert.deepEqual(state.directionMove(1805), movement(9, 1, { beforeMotion: 2 }));
});

test('blocked normal held Process does not reset the acceleration origin', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-4, 1000);
  assert.equal(state.directionMove(1450, { blocked: true }), null);
  assert.deepEqual(state.directionMove(1501), movement(9, 4, { beforeMotion: 2 }));
});

test('release clears current/time/fast flag and pending double, but preserves previous key history', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-2, 1000); state.release(); state.accept(-2, 1100);
  state.fastMotionSet = true;
  state.release();
  assert.deepEqual({ ...state }, {
    currentRawKey: null, currentDownTime: 0,
    previousRawKey: -2, previousDownTime: 1100,
    pendingDouble: false, fastMotionSet: false,
  });
  assert.equal(state.directionMove(1155), null);
});

test('Approved ROP1-B16 (S05-03): unconsumed double does not survive release', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-2, 1000); state.release(); state.accept(-2, 1100);
  state.release(); state.accept(-4, 2000);
  assert.deepEqual(state.directionMove(2055), movement(6, 4));
});

// Approved ROP1-B16 (S05-03): GameFrame_KeyPressed 0x3dd2c/0x3dd38 arms at <=199ms;
// APK retains that byte across keyup. Port clears pendingDouble on release.
test('Approved ROP1-B16 (S05-03): released double tap clears pendingDouble and does not dash later', () => {
  for (const gap of [199, 200]) {
    const state = new NativeDirectionKeyState();
    state.accept(-4, 1000);
    state.release();
    state.accept(-4, 1000 + gap);
    state.release();
    assert.equal(state.pendingDouble, false);
    state.accept(-1, 9000);
    assert.deepEqual(state.directionMove(9055), movement(6, 1));
    assert.deepEqual(state.directionMove(9110), movement(6, 1));
  }
});

test('every accepted nondirectional command breaks matching previous-key history', () => {
  for (const raw of [-5, -16, 49, 53, 35]) {
    const state = new NativeDirectionKeyState();
    state.accept(-2, 1000); state.release(); state.accept(raw, 1050);
    assert.equal(state.directionMove(1055), null);
    assert.equal(state.consumeKey(), raw);
    assert.equal(state.currentDownTime, 1050, 'command consumption is not KeyReleased');
    assert.equal(state.previousRawKey, raw);
    assert.equal(state.previousDownTime, 1050);
    state.accept(-2, 1100);
    assert.deepEqual(state.directionMove(1155), movement(6, 2));
  }
});

test('same direction with a different native raw key is not a double tap', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-2, 1000); state.release(); state.accept(56, 1100);
  assert.deepEqual(state.directionMove(1155), movement(6, 2));
});

test('consumeKey never steals a held direction or clears its timestamp', () => {
  const state = new NativeDirectionKeyState();
  assert.equal(state.consumeKey(), null);
  state.accept(-4, 1000);
  assert.equal(state.consumeKey(), null);
  assert.equal(state.currentRawKey, -4);
  assert.equal(state.currentDownTime, 1000);
});

test('timestamp0 is one5px pulse even if the later Process is beyond500ms', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-2, 0);
  assert.deepEqual(state.directionMove(1000), movement(5, 2, { keepHeld: false }));
  assert.equal(state.currentRawKey, null);
  assert.equal(state.directionMove(1055), null);
});

test('cursor-local blocked Process consumes nonpositive direction without consuming latches', () => {
  for (const raw of [-1, 50, -2, 56, -3, 52, -4, 54]) {
    for (const now of [0, -1]) {
      const state = new NativeDirectionKeyState();
      state.accept(raw, now);
      state.pendingDouble = true;
      state.fastMotionSet = true;
      const before = { ...state };
      assert.equal(state.directionMove(55, { blocked: true }), null);
      assert.equal(state.finishDirectionProcess(), false);
      assert.deepEqual({ ...state }, { ...before, currentRawKey: null });
      assert.equal(state.directionMove(110), null, 'unblocking cannot replay the consumed pulse');
    }
  }
});

test('camera-blocked zero timestamp preserves the pulse because it skips the Process epilogue', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-2, 0);
  const before = { ...state };
  assert.equal(state.directionMove(55, { blocked: true }), null);
  assert.deepEqual({ ...state }, before);
  assert.deepEqual(state.directionMove(110), movement(5, 2, { keepHeld: false }));
  assert.equal(state.currentRawKey, null);
});

test('direction Process epilogue preserves positive held timestamps and all other state', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-3, 1000); state.release(); state.accept(-3, 1100);
  state.fastMotionSet = true;
  const before = { ...state };
  assert.equal(state.directionMove(1155, { blocked: true }), null);
  assert.equal(state.finishDirectionProcess(), true);
  assert.deepEqual({ ...state }, before);
});

test('direction Process epilogue leaves nondirectional slots and empty state untouched', () => {
  const empty = new NativeDirectionKeyState();
  const beforeEmpty = { ...empty };
  assert.equal(empty.finishDirectionProcess(), false);
  assert.deepEqual({ ...empty }, beforeEmpty);
  for (const raw of [-5, 53, -16, 48, 49, 51, 55, 57]) {
    const state = new NativeDirectionKeyState();
    state.accept(raw, 0);
    const before = { ...state };
    assert.equal(state.finishDirectionProcess(), true);
    assert.deepEqual({ ...state }, before);
  }
});

test('negative nonzero timestamp retains original movement branch but is not held', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-1, -1);
  assert.deepEqual(state.directionMove(54), movement(6, 1, { keepHeld: false }));
  assert.equal(state.currentRawKey, null);
});

test('map reset clears both times/latches/current but preserves previous raw code', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-4, 1000); state.directionMove(1501);
  assert.equal(state.fastMotionSet, true);
  state.resetForMap();
  assert.equal(state.fastMotionSet, false);
  state.accept(-4, 1600); state.release(); state.accept(-4, 1700);
  assert.equal(state.pendingDouble, true);
  state.resetForMap();
  assert.deepEqual({ ...state }, {
    currentRawKey: null, currentDownTime: 0,
    previousRawKey: -4, previousDownTime: 0,
    pendingDouble: false, fastMotionSet: false,
  });
  state.accept(-4, 2000);
  assert.deepEqual(state.directionMove(2055), movement(6, 4));
});

test('map reset has no invented previous-time-present guard for a low clock', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-2, 10); state.resetForMap(); state.accept(-2, 199);
  assert.deepEqual(state.directionMove(200), movement(40, 2, { afterMotion: 3 }));
});

test('entering foot cursor allows held fast motion to be installed again only once', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-3, 1000);
  assert.deepEqual(state.directionMove(1501), movement(9, 3, { beforeMotion: 2 }));
  const before = { ...state };
  state.footEntered();
  assert.deepEqual({ ...state }, { ...before, fastMotionSet: false });
  assert.deepEqual(state.directionMove(1556), movement(9, 3, { beforeMotion: 2 }));
  assert.deepEqual(state.directionMove(1611), movement(9, 3));
});

test('Approved ROP1-B16 (S05-03): released double latch is cleared before nondirectional key', () => {
  const state = new NativeDirectionKeyState();
  state.accept(-1, 1000); state.release(); state.accept(-1, 1100); state.release();
  state.accept(-5, 2000); state.consumeKey(); state.accept(-3, 2100);
  assert.deepEqual(state.directionMove(2155), movement(6, 3));
});

test('native empty sentinel remains an empty slot while recording accepted history', () => {
  const state = new NativeDirectionKeyState();
  assert.equal(state.accept(-9999, 1000), true);
  assert.equal(state.currentRawKey, null);
  assert.equal(state.previousRawKey, -9999);
  assert.equal(state.accept(-2, 1001), true);
});

test('rejects imprecise raw keys/clocks without changing accepted state', () => {
  const state = new NativeDirectionKeyState();
  for (const raw of [NaN, 1.5, 0x80000000, 'ArrowDown']) assert.throws(() => state.accept(raw, 1000), TypeError);
  for (const now of [NaN, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => state.accept(-2, now), TypeError);
  assert.equal(state.currentRawKey, null);
  state.accept(-2, 1000);
  assert.throws(() => state.directionMove(NaN), TypeError);
  assert.equal(state.currentDownTime, 1000);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-native-random-fork.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-native-random-fork", async () => {
const root = resolve(__TESTS_DIR, '..');
const modules = loadMiniExitModules(root);
function advance(random, n) { for (let i = 0; i < n; i++) random.next(); }
async function earnedSession() {
  const m = await modules;
  const s = new GameSession({ ...m.originalContext, nativeRandom: createPack1NativeRandom() });
  s.startNewGame(); drainStory(s);
  assert.equal(saves.canSaveAt(s.snapshot()).ok, true);
  return s;
}

test('native stream clone retains earned history across wraps and isolates future draws', () => {
  const source = createPack1NativeRandom(); advance(source, 97);
  const before = source.snapshot(), branch = source.clone(), witness = source.clone();
  assert.notEqual(branch, source); assert.ok(Object.isFrozen(branch));
  assert.deepEqual(branch.snapshot(), before);
  const expected = Array.from({ length: 100 }, () => witness.next());
  assert.deepEqual(Array.from({ length: 100 }, () => branch.next()), expected);
  assert.deepEqual(source.snapshot(), before, 'branch draws cannot consume the earned seed');
  assert.deepEqual(Array.from({ length: 100 }, () => source.next()), expected);
  assert.deepEqual(source.snapshot(), branch.snapshot());
});

test('actual audit fork clones the stream and rejects shared or reset-stream negative controls', async () => {
  const seed = await earnedSession(); advance(seed.nativeRandom, 37);
  const before = seed.nativeRandom.snapshot(), branch = forkSession(seed);
  assert.equal(Object.getPrototypeOf(branch), Object.getPrototypeOf(seed));
  assert.notEqual(branch.game, seed.game); assert.equal(branch.mapsById, seed.mapsById);
  advance(branch.nativeRandom, 4);
  assert.deepEqual(seed.nativeRandom.snapshot(), before);
  assert.equal(branch.nativeRandom.snapshot().draws, before.draws + 4);

  const shared = { ...seed.nativeRandom, clone() { return this; } };
  assert.throws(() => forkSession({ nativeRandom: shared }), /independent native random/);
  const reset = { ...seed.nativeRandom, clone: () => createPack1NativeRandom() };
  assert.throws(() => forkSession({ nativeRandom: reset }), /retain native random history/);
});

test('all three audit state keys distinguish RNG-only histories instead of serializing functions as empty objects', async () => {
  const seed = await earnedSession(), branch = forkSession(seed);
  for (const key of [routeStateKey, earnedStateKey, choiceStateKey]) assert.equal(key(seed), key(branch));
  branch.nativeRandom.next();
  assert.deepEqual(branch.serialize(), seed.serialize(), 'only process RNG history differs');
  for (const key of [routeStateKey, earnedStateKey, choiceStateKey]) assert.notEqual(key(seed), key(branch));
});

test('audit forks and all state keys retain a pending cursor-camera reservation', async () => {
  const seed = await earnedSession(), branch = forkSession(seed);
  branch.cursorCameraTarget = { x: 0, y: 0 };
  for (const key of [routeStateKey, earnedStateKey, choiceStateKey]) assert.notEqual(key(seed), key(branch));
  const next = forkSession(branch);
  assert.deepEqual(next.cursorCameraTarget, branch.cursorCameraTarget);
  assert.notEqual(next.cursorCameraTarget, branch.cursorCameraTarget);
  next.cursorCameraTarget.x++;
  assert.equal(branch.cursorCameraTarget.x, 0);
  for (const key of [routeStateKey, earnedStateKey, choiceStateKey]) assert.notEqual(key(next), key(branch));
});

test('real checkpoint save/load retains the fork process stream without changing the save format or singleton', async () => {
  const m = await modules, seed = await earnedSession(); advance(seed.nativeRandom, 43);
  const branch = forkSession(seed), before = seed.nativeRandom.snapshot(), globalBefore = pack1NativeRandom.snapshot();
  const fingerprint = saves.fingerprintOf(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'))));
  const result = applyBoundaryAction({ ...m, saves, saveFingerprint: fingerprint }, branch, { kind: 'save-load' });
  assert.equal(result.session.nativeRandom, branch.nativeRandom, 'new VM keeps the same fork process stream');
  result.session.nativeRandom.next();
  assert.ok(branch.nativeRandom.snapshot().draws > before.draws);
  assert.deepEqual(seed.nativeRandom.snapshot(), before);
  assert.deepEqual(pack1NativeRandom.snapshot(), globalBefore);

  const data = new Map(), storage = { getItem: k => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  const { envelope } = saves.saveGame(storage, saves.RUN_SLOT, seed, { fingerprint, timerRemainingMs: 0 });
  assert.equal(JSON.stringify(envelope).includes('nativeRandom'), false, 'process RNG is not a room-save field');
  const originalDefault = saves.loadGame(storage, saves.RUN_SLOT, m.originalContext, { fingerprint }).session;
  assert.equal(originalDefault.nativeRandom, pack1NativeRandom, 'production defaults retain the process singleton');
  assert.deepEqual(pack1NativeRandom.snapshot(), globalBefore);
});

test('test/debug deserialize preserves an explicitly supplied stream and leaves its payload unchanged', async () => {
  const m = await modules, seed = await earnedSession(); advance(seed.nativeRandom, 11);
  const payload = seed.serialize(), before = JSON.stringify(payload), branch = seed.nativeRandom.clone();
  const loaded = GameSession.deserialize(payload, { ...m.originalContext, nativeRandom: branch });
  assert.equal(loaded.nativeRandom, branch);
  assert.deepEqual(branch.snapshot(), seed.nativeRandom.snapshot());
  assert.equal(JSON.stringify(payload), before);
  assert.equal(Object.hasOwn(payload, 'nativeRandom'), false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-native-retry-profile-clear.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-native-retry-profile-clear", async () => {
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const characterData = {
  profileOfRow: row => getCharacterProfile(catalogs, row),
  profileName: profile => getProfileName(catalogs, profile),
};
const emptyMap = id => ({id, imageId: 0, doors: [],
  conditions: {chunks: [{id: 0, hex: ''}]},
  functions: {chunks: [{id: 0, hex: ''}]}, strings: {entries: []}});

function retry(clearCount) {
  const session = new GameSession({mapsJson: {maps: [emptyMap(19), emptyMap(16)]},
    spritesJson: {sprites: []}, imageDimensions: {0: {w: 275, h: 206}}, characterData, clearCount});
  session.loadMap(19);
  for (const [row, state] of [[0, 2], [10, 2], [12, 1], [19, 1], [20, 3], [21, 1], [22, 2], [24, 2]]) {
    setSwitchChar(session.game, row, state);
  }
  session.fireYieldAction({op: 18, id: 0});
  session.resolveGameOver();
  assert.equal(session.wait, 'loader');
  assert.equal(session.pendingLoader.targetMapId, 16);
  session.tick();
  assert.equal(session.mapId, 16);
  return session;
}

test('second-cycle GO0 retry restores original profile rows and clears their other notes', () => {
  const session = retry(1);
  // Approved ROP1-B279 (S02-04): 정은영 restores to row 11; row 12 (death
  // record) clears with the other profile-4 notes.
  assert.equal(getSwitchChar(session.game, 11), 1);
  assert.equal(getSwitchChar(session.game, 12), 0);
  assert.equal(getSwitchChar(session.game, 21), 1);
  for (const row of [10, 19, 20, 22]) assert.equal(getSwitchChar(session.game, row), 0, `row ${row}`);
  assert.equal(getSwitchChar(session.game, 0), 2);
  assert.equal(getSwitchChar(session.game, 24), 2);
});

test('first-cycle GO0 retry preserves character notes', () => {
  const session = retry(0);
  // Approved ROP1-B280 (S02-05): the first-cycle retry restores the rows
  // that were active before the timed segment instead of preserving the
  // armed rows.
  const expected = [[0, 2], [10, 1], [12, 0], [19, 0], [20, 0], [21, 1], [22, 0], [24, 2]];
  for (const [row, state] of expected) {
    assert.equal(getSwitchChar(session.game, row), state, `row ${row}`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-notebook-alpha.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-notebook-alpha", async () => {
// Literal saved map25 menu-entry vectors from worldtouch-menu-original-26dc1dd:
// (0,25): base RGBA(79,79,79), native56519049 -> black200 native2177, Canvas4226.
// (76,349): base RGBA(42,42,42), native56510565 -> black200+150 native0, Canvas32.
// ARM: GMenuFrame_drawMap0x3b054..68 and drawDscBoxFrame0x3ac70..88.
// These isolated fill vectors do not replace a whole-frame native/web replay.
function fixture(level, description = false) {
  let pixel = new Uint8ClampedArray([level, level, level, 255]), reads = 0;
  const stack = [], ctx = {
    canvas: { width: 1, height: 1 }, globalAlpha: 1, fillStyle: '#fff',
    save() { stack.push({ alpha: this.globalAlpha, fill: this.fillStyle }); },
    restore() { const saved = stack.pop(); this.globalAlpha = saved.alpha; this.fillStyle = saved.fill; },
    fillRect() {
      assert.equal(this.fillStyle, '#000');
      for (let i = 0; i < 3; i++) pixel[i] = Math.round(pixel[i] * (1 - this.globalAlpha));
    },
    getImageData() { reads++; return { data: pixel.slice(), width: 1, height: 1 }; },
    putImageData(image) { pixel = image.data.slice(); },
    strokeRect() {}, // border art is outside this one-pixel interior vector
  };
  const renderer = { ctx, drawSpriteParts() {}, drawAnchored() {} };
  const asset = {}, assets = { noteImages: [asset], noteParts: Array(81).fill({}),
    rmni: Array(10).fill(asset), rmnt: [asset], rpt1: Array(10).fill(asset) };
  const ops = { tab: 0, draws: [
    ...(description ? [{ op: 'desc-frame', x: 0, y: 0, w: 1, h: 1 }] : []),
    { op: 'cancel', child: 9, x: 240, y: 400, anchor: 0x24 },
  ] };
  return { renderer, assets, ops, reads: () => reads,
    word: () => ((pixel[0] >> 3) << 11) | ((pixel[1] >> 2) << 5) | (pixel[2] >> 3),
    assertRestored() { assert.equal(stack.length, 0); assert.equal(ctx.globalAlpha, 1); assert.equal(ctx.fillStyle, '#fff'); } };
}

test('Pack1 notebook black200 uses original RGB565 /256 integer composition', () => {
  const f = fixture(79);
  paintNativeMenu(f.renderer, f.ops, f.assets, {}, { nativeAlpha: true });
  assert.equal(f.word(), 2177);
  assert.equal(f.reads(), 1);
  f.assertRestored();
});

test('Pack1 description black150 composes on the already quantized black200 background', () => {
  const f = fixture(42, true);
  paintNativeMenu(f.renderer, f.ops, f.assets, {}, { nativeAlpha: true });
  assert.equal(f.word(), 0);
  assert.equal(f.reads(), 2);
  f.assertRestored();
});

for (const options of [undefined, { nativeAlpha: false }]) {
  test(`notebook ${options ? 'explicit other-pack' : 'default'} mode preserves both Canvas fills`, () => {
    for (const [level, description, expected] of [[79, false, 4226], [42, true, 32]]) {
      const f = fixture(level, description);
      paintNativeMenu(f.renderer, f.ops, f.assets, {}, options);
      assert.equal(f.word(), expected);
      assert.equal(f.reads(), 0);
      f.assertRestored();
    }
  });
}

test('ItemMenu render continuation applies the notebook dimmer once before its description', () => {
  const f = fixture(42, true);
  paintNativeMenu(f.renderer, f.ops, f.assets, {}, { nativeAlpha: true, part: 'back' });
  assert.equal(f.reads(), 1, 'the entered callback has painted only its background');
  paintNativeMenu(f.renderer, f.ops, f.assets, {}, { nativeAlpha: true, part: 'item' });
  assert.equal(f.reads(), 2, 'the continuing item body only applies its description alpha');
  assert.equal(f.word(), 0, 'same original black200 then black150 vector');
  f.assertRestored();
});

test('ItemMenu body restores incoming alpha and checks all required art before painting', () => {
  const f = fixture(79);
  f.renderer.ctx.globalAlpha = 0.31;
  let cancelAlpha = null;
  f.renderer.drawAnchored = () => { cancelAlpha = f.renderer.ctx.globalAlpha; };
  paintNativeMenu(f.renderer, f.ops, f.assets, {}, { nativeAlpha: true, part: 'item' });
  assert.equal(cancelAlpha, 1);
  assert.equal(f.renderer.ctx.globalAlpha, 0.31);
  assert.equal(f.reads(), 0, 'body continuation never repeats notebook dimming');
  for (const part of ['back', 'item']) {
    assert.throws(() => paintNativeMenu(f.renderer, f.ops, { ...f.assets, rpt1: [] }, {},
      { nativeAlpha: true, part }), /rpt1/);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-npc-restore-gate.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-npc-restore-gate", async () => {
// Approved ROP1-B151 (S02-01): the APK's GameData_setNpcObjectIdx 0x3c070
// reads _curMapNum with ldrsb at 0x3c08c, then cmp #52 / ble / return at
// 0x3c090..0x3c098 skips the restore for high maps, although setSwitchNpc
// 0x3baf8 stores it for every map. Maps 100..118 own slots 416..567 of the
// 143-byte _switchNPC bank (getMapSwitchNpc 0x3bae8: map > 51 ->
// (map-48)*8), so the port restores those own-slot maps too. Maps 53..99
// keep the skipped restore (their slots alias maps 5..51). Its low-map loop
// calls getSwitchNpc 0x3bac8 and AniObject_SetMotion 0x39a58.
const map = id => ({
  id, imageId: 0, doors: [], sprites: [{ resourceId: 39, x: 56, y: 173, eventId: null }],
  conditions: { chunks: [{ id: 0, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2f0002' }] },
  strings: { entries: [] },
});
const mapIds = [0, 15, 51, 52, 53, 100, 113, 118, 127];
const restores = mapId => mapId <= 52 || (mapId >= 100 && mapId <= 118);
const make = gamePack => new GameSession({
  mapsJson: { maps: mapIds.map(map) }, spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 240, h: 206 } }, gamePack,
});

for (const mapId of mapIds) {
  test(`pack1 map ${mapId}: restore the NPC bank for own-slot maps (<=52, 100..118)`, () => {
    for (const gamePack of [undefined, getGamePack(1)]) {
      const s = make(gamePack);
      s.game.npcSwitches[mapId] = { 0: 2 };
      s.game.spriteMotions[0] = 3;
      s.enterMap(mapId);
      assert.equal(s.wait, 'fade', 'entry has not yet written any NPC motion');
      assert.equal(s.game.spriteMotions[0] ?? 0, restores(mapId) ? 2 : 0);
      assert.equal(readNpcSwitch(s.game, mapId, 0), 2, 'the saved bank is preserved');
      assert.equal(s.effects.some(effect => effect.type === 'spriteMotion'), false);
      s.enterMap(mapId);
      assert.equal(s.game.spriteMotions[0] ?? 0, restores(mapId) ? 2 : 0, 'same-map reload uses the same gate');
    }
  });
}

test('high-map opcode30 still changes live motion and its persistent bank', () => {
  // EventMgr_setObjScript 0x384ac calls AniObject_SetMotion at 0x385d4;
  // setSwitchNpc 0x3baf8 / getMapSwitchNpc 0x3bae8 also accept high map IDs.
  const s = make();
  s.enterMap(113);
  const instruction = { opcode: 30, operands: [0, 2], offset: 0 };
  s.execute({ id: 2, pc: 0, instructions: [instruction] }, instruction);
  assert.equal(s.game.spriteMotions[0], 2);
  assert.equal(readNpcSwitch(s.game, 113, 0), 2);
  s.enterMap(113);
  assert.equal(s.game.spriteMotions[0] ?? 0, 2, 'the next load restores the saved motion (Approved ROP1-B151)');
  assert.equal(readNpcSwitch(s.game, 113, 0), 2, 'the bank survives the reload');
});

test('actual map113 restores its saved sprite motions before its first fade ends', () => {
  const read = name => JSON.parse(readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'));
  const mapsJson = read('maps');
  const spritesJson = read('sprites');
  const manifest = read('manifest');
  const images = new Map(manifest.images.map(image => [image.id, image]));
  const imageDimensions = {};
  for (const record of manifest.records) {
    const match = /^mt\/_IMG_M_(\d+)$/.exec(record.name);
    const image = images.get(record.imageIds?.[0]);
    if (match && image) imageDimensions[Number(match[1])] = { w: image.width, h: image.height };
  }
  const s = new GameSession({ mapsJson, spritesJson, imageDimensions });
  s.game.npcSwitches[113] = { 0: 1, 1: 2 };
  s.enterMap(113);
  assert.equal(s.wait, 'fade');
  assert.equal(s.effects.some(effect => effect.type === 'spriteMotion'), false);
  const layout = resolveSceneLayout(s.mapsById.get(113), s.snapshot());
  assert.deepEqual(layout.sprites.map(sprite => sprite.seq), [1, 2]);
  assert.deepEqual(s.game.npcSwitches[113], { 0: 1, 1: 2 });
});

test('shared loader retains NPC restoration for every other pack context', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const s = make(getGamePack(packId));
    // Isolate the shared loader without feeding pack1 bytecode to another VM.
    s.evaluateAndQueue = () => {};
    s.pump = () => {};
    for (const mapId of [52, 53, 113]) {
      s.game.npcSwitches[mapId] = { 0: 2 };
      s.enterMap(mapId);
      assert.equal(s.game.spriteMotions[0], 2, `pack ${packId}, map ${mapId}`);
      assert.equal(readNpcSwitch(s.game, mapId, 0), 2);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-obk-mini-hide-gas.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-obk-mini-hide-gas", async () => {
function fixture(id, intro = false) {
  let clock = 1000;
  const timerPaintOwner = { consumed: false, failed: false };
  const gateStub = { issue: () => 1, isCurrent: token => token === 1 };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'game', request: 1, appHidden: false, paused: false,
    session: { gamePack: { id: 1 }, snapshot: () => ({ wait: 'minigame' }) },
    lastSnap: { wait: 'minigame' }, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, isRoomIdle: () => false,
    timerRun: { running: true, minutes: 1, remainingMs: 60000, endsAt: 61000 },
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null, pendingAppTimerResume: null,
    pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 1000,
    lastPlaytimeTick: 1000, playtimeMs: 0, lastTick: 1000, gameTickMs: 55,
    Date: { now: () => clock }, performance: { now: () => clock },
    timerPaintOwner, lastPanelSig: null, syncChrome() {},
    mg: { id, miniPaused: true, timerPaintOwner },
  });
  // The boot lane installs a fresh generation gate; pin the fixture gate.
  c.gate = gateStub;
  c.frameLoop.nativeTimer = { period: 55, epoch: 0 };
  const session = new MiniGameSession({ id });
  if (!intro) session.dispatch({ type: 'confirm' });
  const controller = createMiniGameController(session, {
    nativeKeyRender: id !== 1, nativeDryerInput: id === 1, autoStart: false, now: () => clock,
    scheduler: { requestFrame: () => 1, cancelFrame() {} },
    // Mirrors the production mounted callback (rop1MinigameTimerPause in
    // the minigames lane): owner guard, B121 app-hide deferral, then the
    // real host pause/resume + chrome sync seams on this context.
    onTimerPause: paused => {
      const mini = c.mg;
      if (!mini || mini.timerPaintOwner !== timerPaintOwner || timerPaintOwner.consumed || timerPaintOwner.failed) return;
      if (paused === true && rop1PatchEnabled(c, 'ROP1-B121') && mini.controller?._nativeAppInactive === true) {
        rop1FirePatch(c, 'ROP1-B121', 'minigames.onTimerPause.deferAppHide', { id: mini.id });
        return;
      }
      mini.miniPaused = paused === true;
      if (paused) c.pauseTimer();
      else c.resumeTimer();
      c.lastPanelSig = null;
      c.syncChrome();
    },
  });
  c.mg.controller = controller;
  return { c, controller, at(value) { clock = value; } };
}

// MiniGame_HideNotify 0x53b50 and ShowNotify 0x53b08 omit TimerPause in the APK.
// Approved ROP1-B84 pauses gas through the real controller and mounted host callback.
for (let id = 0; id <= 6; id++) test(`ROP1-B84: mini${id} hide/show preserves the armed gas remainder`, () => {
  const h = fixture(id), c = h.c;
  try {
    h.at(2000); c.onAppHidden(() => h.controller.setActive(false, { appNotification: true }));
    assert.equal(c.timerRun.running, false);
    assert.equal(c.timerRemainingMs(), 59000);
    h.at(12000); assert.equal(c.timerRemainingMs(), 59000);
    c.onAppVisible(() => h.controller.setActive(true, { appNotification: true }));
    c.pack1FrameDelivery?.retry();
    assert.equal(c.timerRun.running, true);
    assert.equal(c.timerRun.endsAt, 71000);
    assert.equal(c.retainedNativePlaytimePaused, false, 'gas identity change cannot strand playtime pause');
    h.at(13000); assert.equal(c.timerRemainingMs(), 58000);
  } finally { h.controller.destroy(); }
});

test('ROP1-B84: hidden instruction popup remains paused on Show', () => {
  const h = fixture(1, true), c = h.c;
  try {
    c.onAppHidden(() => h.controller.setActive(false, { appNotification: true }));
    h.at(12000); c.onAppVisible(() => h.controller.setActive(true, { appNotification: true }));
    c.pack1FrameDelivery?.retry();
    assert.equal(c.timerRun.running, false);
    assert.equal(c.timerRemainingMs(), 60000);
  } finally { h.controller.destroy(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-original-effect-bank.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-original-effect-bank", async () => {
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL)));
const sprites = loadSprites(spritesJson);
const load = (s, id, mode = 1) => s.execute({ id: 0, pc: 0 }, { opcode: 15, offset: 0, operands: Uint8Array.of(id, mode) });
const fresh = (id = 1) => new GameSession({ mapsJson: { maps: [] }, spritesJson, gamePack: { id } });

// Approved ROP1-B12 (S03-05): native SS_LoadSprite 0x5db50..0x5db78 installs _imgEffect
// only for s/RMES0, leaving effect 1 to draw nothing or borrow bank 0.
// Under ROP1-B12, the port selects each effect's own image bank.
test('Approved ROP1-B12 (S03-05): effect1 uses its own image bank instead of the retained effect0 bank', () => {
  const s = fresh();
  const parts = directionParts(sprites.get('s/RCES1'), 0, 0, 1);
  const calls = [];
  const renderer = Object.assign(Object.create(Renderer.prototype), {
    ctx: { drawImage: (image, x, y) => calls.push({ image, x, y }) },
  });
  load(s, 1);
  assert.equal(s.effectSprite.imageBankId, 1);
  const bank1 = Array.from({ length: 13 }, (_, i) => ({ bank: 1, child: i }));
  renderer.drawSpriteParts(bank1, parts, s.effectSprite.x, s.effectSprite.y, 1, false, true);
  assert.deepEqual(calls, [
    { image: bank1[8], x: 100, y: 164 },
    { image: bank1[5], x: 117, y: 198 },
    { image: bank1[0], x: 117, y: 183 },
  ]);
  load(s, 0);
  assert.equal(s.effectSprite.id, 0);
  assert.equal(s.effectSprite.imageBankId, 0);
  load(s, 1);
  assert.equal(s.effectSprite.id, 1);
  assert.equal(s.effectSprite.imageBankId, 1);
});

// Native SS_LoadSprite 0x5db50..0x5db78 installed _imgEffect only for s/RMES0;
// approved ROP1-B74 (S19-01) improves Pack1 so sprite 1 uses its own bank (1).
test('Approved ROP1-B74 (S19-01): effect1 uses its own bank 1', () => {
  const s = fresh();
  const parts = directionParts(sprites.get('s/RCES1'), 0, 0, 1);
  const calls = [];
  const renderer = Object.assign(Object.create(Renderer.prototype), {
    ctx: { drawImage: (image, x, y) => calls.push({ image, x, y }) },
  });
  load(s, 1);
  assert.equal(s.effectSprite.imageBankId, 1);
  const bank1 = [{ bank: 1, child: 0 }, { bank: 1, child: 1 }, { bank: 1, child: 2 }];
  renderer.drawSpriteParts(bank1, parts, s.effectSprite.x, s.effectSprite.y, 1, false, true);
  assert.deepEqual(calls, [{ image: bank1[0], x: 117, y: 183 }]);
  load(s, 0);
  assert.equal(s.effectSprite.imageBankId, 0);
  load(s, 1);
  assert.equal(s.effectSprite.id, 1);
  assert.equal(s.effectSprite.imageBankId, 1);
});

test('strict-original Pack 1 retains the shared bank only between load and release', () => {
  const s = new GameSession({ mapsJson: { maps: [] }, spritesJson, patchMode: 'strict-original' });
  load(s, 1);
  assert.equal(s.effectSprite.imageBankId, null);
  load(s, 0);
  assert.equal(s.effectSprite.imageBankId, 0);
  load(s, 1, 0);
  assert.equal(s.effectSprite.imageBankId, 0);
  for (let i = 0; i < s.effectSprite.frameCount; i++) s.didRender();
  s.releaseFinishedSprite();
  assert.equal(s.effectSprite, null);
  load(s, 1);
  assert.equal(s.effectSprite.imageBankId, null);

  load(s, 0);
  s.resetTransient();
  load(s, 1);
  assert.equal(s.effectSprite.imageBankId, null);
});

test('the retained effect-bank rule is confined to Pack1', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const s = fresh(pack);
    load(s, 0); load(s, 1);
    assert.equal(Object.hasOwn(s.effectSprite, 'imageBankId'), false);
  }
});

// SS_LoadSprite 0x5db50..0x5db78 selects GBM only for s/RMES0 in APK;
// approved ROP1-B12 (S03-05) / ROP1-B74 (S19-01) equips sprite 1 with its own bank s/RMES1.
test('Approved ROP1-B74 (S19-01): the shipped fresh opening advances sprite 1 with visible parts', () => {
  const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL)));
  const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL)));
  const s = new GameSession({ mapsJson, spritesJson });
  s.startNewGame({ route: 0 });
  for (let tick = 0; tick < 5; tick++) s.tick();
  assert.equal(s.mapId, 105);
  assert.equal(s.effectSprite.id, 1);
  assert.equal(s.effectSprite.imageBankId, 1);
  const calls = [];
  const renderer = Object.assign(Object.create(Renderer.prototype), {
    ctx: { drawImage: (...args) => calls.push(args) },
  });
  const initialCounter = s.effectSprite.counter;
  const rmes1 = manifest.records.find(r => r.name === 's/RMES1');
  const bank1 = rmes1.imageIds.map((id, i) => ({ id: `child_${i}` }));
  for (let frame = 0; frame < 2; frame++) {
    const parts = directionParts(sprites.get('s/RCES1'), 0, s.effectSprite.frame, 1);
    assert.ok(parts.length > 0, 'authored art exists');
    renderer.drawSpriteParts(bank1, parts, s.effectSprite.x, s.effectSprite.y, 1, false, true);
    s.didRender();
  }
  assert.ok(s.effectSprite.counter > initialCounter, 'the animation clock still advances');
  assert.ok(calls.length > 0, 'effect sprite 1 now draws visible parts');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-overlays.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-overlays", async () => {
/**
 * Pack 1 Declarative Patch/Overlay Layer & PatchPolicy verification suite (E2 G3 / E4 S5 / E14 PERF-11).
 *
 * Proves:
 * 1. 100% byte-identical output in `patched` mode across all 579 dialogue records
 *    (including all 10 duplicate-source first-match entries), 2 tutorial-icon records,
 *    all catalog overrides (`i/RDI0,1,5,6` + `t/RTGM`), all 6 help-bank overrides
 *    (`t/RTH_TOUCH`), and script overlay tables (`script-overlay.js`).
 * 2. `strict-original` mode returns verbatim native strings (verified against the
 *    raw VFS record 468 `t/RTH_TOUCH` bytes and raw shipped JSON banks) and emits
 *    0 `patchFired` events.
 * 3. `patched` mode emits structured `patchFired({ id, site, detail, channels, paths })`
 *    events carrying canonical `ROP1-Bxx` IDs accepted by `tools/diff-harness/comparator.mjs`.
 * 4. Per-ID policy overrides, `setActivePatchPolicy`, O(1) lookup parity across all
 *    3,960 shipped Pack 1 dialogue strings, single-fire `layoutText`, and pure ES2022
 *    dev-server compatibility.
 */



const ROOT = resolve(fileURLToPath(new URL('..', __TESTS_URL)));
const MAPS_JSON = JSON.parse(readFileSync(resolve(ROOT, 'public/assets/maps.json'), 'utf8'));
const CATALOGS_RAW = JSON.parse(readFileSync(resolve(ROOT, 'public/assets/catalogs.json'), 'utf8'));
const CATALOGS = loadCatalogs(CATALOGS_RAW);
const CANONICAL_PATCH_ID_RE = /^ROP1-B\d+$/;

function linearTutorialReference(rawText, mapId, textId) {
  for (const fix of DIALOGUE_TUTORIAL_ICON_OVERLAYS) {
    if (rawText !== fix.source) continue;
    const idMatch = mapId === fix.mapId && textId === fix.textId;
    const idOmitted = mapId === null && textId === null;
    if (!idMatch && !idOmitted) continue;
    return rawText.replace(fix.from, fix.to);
  }
  return rawText;
}

function linearOpeningReference(rawText, mapId, textId) {
  for (const fix of DIALOGUE_TEXT_OVERLAYS) {
    if (rawText !== fix.source) continue;
    const idMatch = mapId === fix.mapId && textId === fix.textId;
    const idOmitted = mapId === null && textId === null;
    if (!idMatch && !idOmitted) continue;
    let out = rawText;
    for (const [from, to] of fix.fixes) out = out.replace(from, to);
    return out;
  }
  return rawText;
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

test('PatchPolicy contract: modes, immutability, ID parsing, overrides, and validation', () => {
  assert.deepEqual([...PATCH_MODES], ['strict-original', 'patched']);
  assert.equal(defaultPatchPolicy, DEFAULT_PATCH_POLICY);
  assert.equal(DEFAULT_PATCH_POLICY.mode, 'patched');
  assert.equal(DEFAULT_PATCH_POLICY.isStrictOriginal, false);
  assert.equal(STRICT_ORIGINAL_POLICY.mode, 'strict-original');
  assert.equal(STRICT_ORIGINAL_POLICY.isStrictOriginal, true);
  assert.ok(Object.isFrozen(DEFAULT_PATCH_POLICY));
  assert.ok(Object.isFrozen(STRICT_ORIGINAL_POLICY));

  assert.deepEqual([...parseApprovedIds('ROP1-B292')], ['ROP1-B292']);
  assert.deepEqual(
    [...parseApprovedIds('ROP1-B22 + ROP1-B254 + ROP1-B327 + ROP1-B348 + ROP1-B382')],
    ['ROP1-B22', 'ROP1-B254', 'ROP1-B327', 'ROP1-B348', 'ROP1-B382'],
  );

  assert.throws(() => createPatchPolicy({ mode: 'invalid' }), RangeError);
  assert.throws(() => createPatchPolicy({ onPatchFired: 'not-a-fn' }), TypeError);
  assert.throws(() => createPatchPolicy({ overrides: { BAD: true } }), RangeError);
  assert.throws(() => createPatchPolicy({ overrides: { 'ROP1-B22': 1 } }), TypeError);
  assert.throws(() => setActivePatchPolicy({}), TypeError);

  // Per-ID override in patched mode (disable a single patch)
  const withoutB292 = createPatchPolicy({ mode: 'patched', overrides: { 'ROP1-B292': false } });
  assert.equal(withoutB292.isEnabled('ROP1-B292'), false);
  assert.equal(withoutB292.isEnabled('ROP1-B293'), true);

  // Per-ID override in strict-original mode (opt in to a single patch)
  const onlyB241 = createPatchPolicy({ mode: 'strict-original', overrides: { 'ROP1-B241': true } });
  assert.equal(onlyB241.isStrictOriginal, false);
  assert.equal(onlyB241.isEnabled('ROP1-B241'), true);
  assert.equal(onlyB241.isEnabled('ROP1-B22'), false);
});

test('Dialogue overlay: 579 records + 2 tutorial records match linear reference 100% (incl. 10 duplicate sources)', () => {
  assert.equal(DIALOGUE_TUTORIAL_ICON_OVERLAYS.length, 2);
  assert.equal(DIALOGUE_TEXT_OVERLAYS.length, 579);

  // Verify duplicate-source census matches PERF-11 (569 unique sources, 10 duplicates).
  const firstBySource = new Map();
  const duplicateEntries = [];
  for (const entry of DIALOGUE_TEXT_OVERLAYS) {
    if (firstBySource.has(entry.source)) {
      duplicateEntries.push({ first: firstBySource.get(entry.source), dup: entry });
    } else {
      firstBySource.set(entry.source, entry);
    }
  }
  assert.equal(firstBySource.size, 569);
  assert.equal(duplicateEntries.length, 10);

  // 1. All 579 records with explicit (mapId, textId): patched output matches linear scan & emits exact ROP1-Bxx IDs.
  for (const entry of DIALOGUE_TEXT_OVERLAYS) {
    const events = [];
    const policy = createPatchPolicy({ mode: 'patched', onPatchFired: (ev) => events.push(ev) });
    const expected = linearOpeningReference(entry.source, entry.mapId, entry.textId);
    const actual = approvedOpeningText(entry.source, {
      packId: 1, mapId: entry.mapId, textId: entry.textId, policy,
    });
    assert.equal(actual, expected, `explicit ${entry.mapId}:${entry.textId}`);
    assert.notEqual(actual, entry.source, `entry ${entry.mapId}:${entry.textId} must transform source`);

    const expectedIds = [...parseApprovedIds(entry.approvedId)];
    assert.deepEqual(events.map((e) => e.id), expectedIds, `patchFired IDs for ${entry.mapId}:${entry.textId}`);
    for (const ev of events) {
      assert.match(ev.id, CANONICAL_PATCH_ID_RE);
      assert.equal(ev.site, 'dialogue.text');
      assert.deepEqual(ev.detail, { mapId: entry.mapId, textId: entry.textId });
    }

    // Strict-original mode returns raw shipped string and emits 0 events.
    const strictEvents = [];
    const strictPolicy = createPatchPolicy({ mode: 'strict-original', onPatchFired: (ev) => strictEvents.push(ev) });
    const strictActual = approvedOpeningText(entry.source, {
      packId: 1, mapId: entry.mapId, textId: entry.textId, policy: strictPolicy,
    });
    assert.equal(strictActual, entry.source, `strict-original ${entry.mapId}:${entry.textId}`);
    assert.equal(strictEvents.length, 0);
  }

  // 2. All 10 duplicate-source entries with omitted (mapId=null, textId=null) resolve to FIRST-MATCH winner!
  for (const { first, dup } of duplicateEntries) {
    const events = [];
    const policy = createPatchPolicy({ mode: 'patched', onPatchFired: (ev) => events.push(ev) });
    const actual = lookupOpeningDialogueOverlay(dup.source, { packId: 1, mapId: null, textId: null, policy });
    const expected = linearOpeningReference(dup.source, null, null);
    assert.equal(actual, expected, `omitted-id first-match for ${first.mapId}:${first.textId} vs ${dup.mapId}:${dup.textId}`);
    assert.ok(events.length > 0);
    assert.deepEqual(events[0].detail, { mapId: first.mapId, textId: first.textId },
      'first-match detail must identify the earliest array entry');
  }

  // 3. Both tutorial-icon records in patched vs strict-original modes.
  for (const entry of DIALOGUE_TUTORIAL_ICON_OVERLAYS) {
    const events = [];
    const policy = createPatchPolicy({ mode: 'patched', onPatchFired: (ev) => events.push(ev) });
    const actual = approvedTutorialIconText(entry.source, {
      packId: 1, mapId: entry.mapId, textId: entry.textId, policy,
    });
    assert.equal(actual, linearTutorialReference(entry.source, entry.mapId, entry.textId));
    assert.deepEqual(events.map((e) => e.id), [...parseApprovedIds(entry.approvedId)]);

    const strictEvents = [];
    const strictPolicy = createPatchPolicy({ mode: 'strict-original', onPatchFired: (ev) => strictEvents.push(ev) });
    assert.equal(
      approvedTutorialIconText(entry.source, { packId: 1, mapId: entry.mapId, textId: entry.textId, policy: strictPolicy }),
      entry.source,
    );
    assert.equal(strictEvents.length, 0);
  }

  // 4. Non-Pack-1 callers and half-omitted IDs stay untouched.
  const firstEntry = DIALOGUE_TEXT_OVERLAYS[0];
  assert.equal(approvedOpeningText(firstEntry.source, { packId: 2, mapId: firstEntry.mapId, textId: firstEntry.textId }), firstEntry.source);
  assert.equal(approvedOpeningText(firstEntry.source, { packId: 1, mapId: firstEntry.mapId, textId: null }), firstEntry.source);
  assert.equal(approvedOpeningText(firstEntry.source, { packId: 1, mapId: null, textId: firstEntry.textId }), firstEntry.source);
});

test('Dialogue corpus: O(1) lookup agrees 100% with linear scan across all 3,960 shipped Pack 1 strings', () => {
  let total = 0;
  let transformed = 0;
  for (const map of MAPS_JSON.maps) {
    for (const entry of map.strings.entries) {
      total += 1;
      const expected = linearOpeningReference(
        linearTutorialReference(entry.text, map.id, entry.id),
        map.id,
        entry.id,
      );
      const actual = servedDialogueText(entry.text, { packId: 1, mapId: map.id, textId: entry.id });
      assert.equal(actual, expected, `map ${map.id} text ${entry.id}`);
      if (actual !== entry.text) transformed += 1;

      const strictOut = servedDialogueText(entry.text, {
        packId: 1, mapId: map.id, textId: entry.id, policy: STRICT_ORIGINAL_POLICY,
      });
      assert.equal(strictOut, entry.text, `strict-original map ${map.id} text ${entry.id}`);
    }
  }
  assert.equal(total, 3960);
  assert.ok(transformed >= 579, `expected >= 579 transformed corpus entries, got ${transformed}`);
});

test('layoutText fires patchFired once per overlay and respects strict-original for ROP1-B119/B164', () => {
  const sample = DIALOGUE_TEXT_OVERLAYS[0];
  const events = [];
  const policy = createPatchPolicy({ mode: 'patched', onPatchFired: (ev) => events.push(ev) });
  const laid = layoutText(sample.source, { packId: 1, mapId: sample.mapId, textId: sample.textId, policy });
  assert.equal(laid.sourceText, linearOpeningReference(sample.source, sample.mapId, sample.textId));
  assert.equal(events.length, 1, 'layoutText must emit dialogue patchFired exactly once, not twice');
  assert.equal(events[0].id, 'ROP1-B292');

  // Strict-original layoutText emits 0 events and keeps rawText verbatim.
  const strictEvents = [];
  const strictPolicy = createPatchPolicy({ mode: 'strict-original', onPatchFired: (ev) => strictEvents.push(ev) });
  const strictLaid = layoutText(sample.source, {
    packId: 1, mapId: sample.mapId, textId: sample.textId, policy: strictPolicy,
  });
  assert.equal(strictLaid.sourceText, sample.source);
  assert.equal(strictEvents.length, 0);

  // ROP1-B119 studio romanised icons: disabled (false) in patched, native icons enabled (true) in strict-original.
  const b119Events = [];
  const b119Policy = createPatchPolicy({ mode: 'patched', onPatchFired: (ev) => b119Events.push(ev) });
  assert.equal(
    isDialogueIconsEnabled({ packId: 1, mapId: STUDIO_ROMANISED_MAP_ID, textId: STUDIO_ROMANISED_TEXT_IDS[0], policy: b119Policy }),
    false,
  );
  assert.deepEqual(b119Events.map((e) => e.id), ['ROP1-B119']);
  assert.equal(
    isDialogueIconsEnabled({ packId: 1, mapId: STUDIO_ROMANISED_MAP_ID, textId: STUDIO_ROMANISED_TEXT_IDS[0], policy: strictPolicy }),
    true,
  );
  assert.equal(strictEvents.length, 0);
});

test('Catalog overlays: all declarative rules verified across patched, strict-original, and telemetry', () => {
  assert.equal(CATALOG_OVERLAYS.length, 77);

  const getters = {
    '0:name': (id, opts) => getItemName(CATALOGS, id, opts),
    '0:dsc': (id, opts) => getItemDsc(CATALOGS, id, opts),
    '1:outline': (id, opts) => getEndingOutline(CATALOGS, id, opts),
    '1:dsc': (id, opts) => getEndingDsc(CATALOGS, id, opts),
    '5:dsc': (id, opts) => getCharacterDsc(CATALOGS, id, opts),
    '6:subject': (id, opts) => getKeywordSubject(CATALOGS, id, opts),
    '6:dsc': (id, opts) => getKeywordDsc(CATALOGS, id, opts),
    'rtgm:text': (id, opts) => getUiText(CATALOGS, id, opts),
  };

  const rawValueOf = (group, field, id) => {
    if (group === 'rtgm') return CATALOGS_RAW.rtgm.entries[id].text;
    return CATALOGS_RAW.groups[String(group)].rows[id][field];
  };

  for (const rule of CATALOG_OVERLAYS) {
    const getter = getters[`${rule.group}:${rule.field}`];
    assert.ok(getter, `missing getter for ${rule.group}:${rule.field}`);
    const raw = rawValueOf(rule.group, rule.field, rule.id);

    // Patched mode modifies every declared shipped row and emits canonical ROP1-Bxx IDs.
    const events = [];
    const policy = createPatchPolicy({ mode: 'patched', onPatchFired: (ev) => events.push(ev) });
    const patched = getter(rule.id, { policy });
    assert.notEqual(patched, raw, `catalog ${rule.group}:${rule.field}#${rule.id} must transform shipped value`);

    const expectedIds = [...parseApprovedIds(rule.approvedId)];
    assert.deepEqual(events.map((e) => e.id), expectedIds, `patchFired IDs for ${rule.group}:${rule.field}#${rule.id}`);
    for (const ev of events) {
      assert.match(ev.id, CANONICAL_PATCH_ID_RE);
      assert.equal(ev.site, `catalog.${rule.group}.${rule.field}`);
      assert.deepEqual(ev.detail, { group: rule.group, field: rule.field, id: rule.id });
    }

    // Strict-original mode returns verbatim raw string and emits 0 events.
    const strictEvents = [];
    const strictPolicy = createPatchPolicy({ mode: 'strict-original', onPatchFired: (ev) => strictEvents.push(ev) });
    const strictVal = getter(rule.id, { policy: strictPolicy });
    assert.equal(strictVal, raw, `strict-original catalog ${rule.group}:${rule.field}#${rule.id}`);
    assert.equal(strictEvents.length, 0);
  }

  // Exact + fallback semantics preserved for compound item 48, char 17, keyword 75.
  assert.equal(
    lookupCatalogOverlay('다른 리모콘 설명', { group: 0, field: 'dsc', id: 48 }),
    '다른 리모컨 설명',
  );
  assert.equal(
    lookupCatalogOverlay('다른 비닐뭉치', { group: 0, field: 'name', id: 47 }),
    '다른 비닐뭉치',
  );
});

test('Help overlays: strict-original matches verbatim VFS record 468 bytes; patched applies all 6 rules with telemetry', () => {
  assert.equal(HELP_OVERLAYS.length, 6);

  // Decode VFS record 468 directly from reference/assets/rop1/records/0468-76ea9358.bin
  const vfsBytes = readFileSync(resolve(ROOT, 'reference/assets/rop1/records/0468-76ea9358.bin'));
  assert.equal(createHash('sha256').update(vfsBytes).digest('hex'), HELP_BANK_SHA256);
  const dv = new DataView(vfsBytes.buffer, vfsBytes.byteOffset, vfsBytes.byteLength);
  const count = dv.getUint16(2, true);
  assert.equal(count, 16);
  const cp949 = new TextDecoder('euc-kr');
  const vfsStrings = [];
  for (let i = 0; i < count; i += 1) {
    const off = dv.getUint16(4 + i * 2, true);
    let end = off;
    while (end < vfsBytes.length && vfsBytes[end] !== 0) end += 1;
    vfsStrings.push({ id: i, byteOffset: off, text: cp949.decode(vfsBytes.subarray(off, end)) });
  }

  // Strict-original bank must be 100% byte-identical to VFS record 468 with 0 patchFired events!
  const strictEvents = [];
  const strictPolicy = createPatchPolicy({ mode: 'strict-original', onPatchFired: (ev) => strictEvents.push(ev) });
  const strictBank = getHelpBank({ policy: strictPolicy });
  assert.equal(strictBank.length, 16);
  for (let i = 0; i < 16; i += 1) {
    assert.equal(strictBank[i].id, vfsStrings[i].id);
    assert.equal(strictBank[i].byteOffset, vfsStrings[i].byteOffset);
    assert.equal(strictBank[i].text, vfsStrings[i].text, `strict-original help entry ${i} must match VFS record 468 verbatim`);
    assert.equal(getHelpEntry(i, { policy: strictPolicy }).text, vfsStrings[i].text);
  }
  for (let topic = 0; topic < 8; topic += 1) {
    assert.equal(getHelpTitle(topic, { policy: strictPolicy }), vfsStrings[topic].text);
    assert.equal(getHelpBody(topic, { policy: strictPolicy }), vfsStrings[topic + 8].text);
    assert.equal(getHelpTopic(topic, { policy: strictPolicy }).title, vfsStrings[topic].text);
    assert.equal(getHelpTopic(topic, { policy: strictPolicy }).body, vfsStrings[topic + 8].text);
  }
  assert.equal(strictEvents.length, 0);

  // Patched mode applies all 6 overrides and emits exact canonical ROP1-Bxx IDs.
  const patchedEvents = [];
  const patchedPolicy = createPatchPolicy({ mode: 'patched', onPatchFired: (ev) => patchedEvents.push(ev) });
  const patchedBank = getHelpBank({ policy: patchedPolicy });
  const expectedIds = HELP_OVERLAYS.flatMap((entry) => [...parseApprovedIds(entry.approvedId)]);
  assert.deepEqual(patchedEvents.map((e) => e.id), expectedIds);
  for (const ev of patchedEvents) {
    assert.match(ev.id, CANONICAL_PATCH_ID_RE);
    assert.equal(ev.site, 'help.text');
  }
  for (const overlay of HELP_OVERLAYS) {
    assert.equal(patchedBank[overlay.id].text, overlay.target);
    assert.equal(lookupHelpOverlay('unmatched string', { id: overlay.id, policy: patchedPolicy }), 'unmatched string');
  }

  // setActivePatchPolicy global toggle round-trip (always restored in finally).
  try {
    setActivePatchPolicy(STRICT_ORIGINAL_POLICY);
    assert.equal(getActivePatchPolicy(), STRICT_ORIGINAL_POLICY);
    assert.equal(getHelpTitle(3), '게임진행방식');
    assert.ok(getHelpBody(1).includes('인물파일파일'));
    assert.ok(getHelpBody(4).includes('KET'));
    assert.ok(getHelpBody(5).includes('surpport@eamobile.co.kr'));
  } finally {
    setActivePatchPolicy(null);
  }
  assert.equal(getActivePatchPolicy(), DEFAULT_PATCH_POLICY);
  assert.equal(getHelpTitle(3), '게임 진행 방식');
});

test('Script overlays: tables, O(1) helpers, condition AST patching, choice labels, and strict-original bypass', () => {
  assert.equal(PACK1_CONDITION_PATCHES.length, 130);
  assert.equal(Object.keys(PACK1_CONDITION_HEX).length, 120);
  assert.equal(Object.keys(PACK1_FUNCTION_CORRECTION_HEX).length, 16);
  assert.equal(APPROVED_CORRECTED_INSTRUCTION_SITES.length, 33);
  assert.equal(APPROVED_SIDE_EFFECTS.length, 5);
  assert.equal(APPROVED_CHOICE_LABEL_CORRECTIONS.length, 6);

  // Synthetic functions: patched vs strict-original.
  const synthEvents = [];
  const patchedPolicy = createPatchPolicy({ mode: 'patched', onPatchFired: (ev) => synthEvents.push(ev) });
  assert.equal(syntheticFunctionHex(18, SYNTHETIC_WRONG_ITEM_FUNC_ID, patchedPolicy), SYNTHETIC_WRONG_ITEM_HEX);
  assert.equal(syntheticFunctionHex(3, SYNTHETIC_ZONE_HIDE_FUNC_ID, patchedPolicy), SYNTHETIC_ZONE_HIDE_HEX);
  assert.equal(syntheticFunctionHex(1, SYNTHETIC_CABINET_FUNC_ID, patchedPolicy), SYNTHETIC_CABINET_HEX);
  assert.deepEqual(synthEvents.map((e) => e.id), ['ROP1-B272', 'ROP1-B270', 'ROP1-B277']);

  assert.equal(syntheticFunctionHex(18, SYNTHETIC_WRONG_ITEM_FUNC_ID, STRICT_ORIGINAL_POLICY), null);
  assert.equal(syntheticFunctionHex(3, SYNTHETIC_ZONE_HIDE_FUNC_ID, STRICT_ORIGINAL_POLICY), null);
  assert.equal(syntheticFunctionHex(1, SYNTHETIC_CABINET_FUNC_ID, STRICT_ORIGINAL_POLICY), null);

  // Corrected instruction sites & side effects: O(1) lookup + strict-original empty.
  assert.equal(getCorrectedInstructionSites(5, 17, patchedPolicy).length, 2);
  assert.equal(getCorrectedInstructionSites(5, 17, STRICT_ORIGINAL_POLICY).length, 0);
  assert.equal(getApprovedSideEffects(7, 0, patchedPolicy).length, 1);
  assert.equal(getApprovedSideEffects(7, 0, STRICT_ORIGINAL_POLICY).length, 0);

  // Live condition AST patch on real shipped Map 32 chunk 7 (ROP1-B167 + ROP1-B197).
  const map32 = MAPS_JSON.maps.find((m) => m.id === 32);
  const map32FuncCount = map32.functions.chunks.length;
  const condBytes = hexToBytes(PACK1_CONDITION_HEX['32:7']);
  const strictNodes = parseConditionChunk(condBytes, map32FuncCount);
  const strictEvents = [];
  const strictPolicy = createPatchPolicy({ mode: 'strict-original', onPatchFired: (ev) => strictEvents.push(ev) });
  assert.equal(applyPack1ConditionCorrections(strictNodes, 32, 7, condBytes, strictPolicy), false);
  assert.equal(strictEvents.length, 0);

  const patchedNodes = parseConditionChunk(condBytes, map32FuncCount);
  const condEvents = [];
  const condPolicy = createPatchPolicy({ mode: 'patched', onPatchFired: (ev) => condEvents.push(ev) });
  assert.equal(applyPack1ConditionCorrections(patchedNodes, 32, 7, condBytes, condPolicy), true);
  assert.ok(condEvents.some((e) => e.id === 'ROP1-B167'));
  assert.ok(condEvents.some((e) => e.id === 'ROP1-B197'));
  assert.notDeepEqual(patchedNodes, strictNodes);

  // Choice labels: all 6 entries in patched vs strict-original.
  for (const entry of APPROVED_CHOICE_LABEL_CORRECTIONS) {
    const events = [];
    const policy = createPatchPolicy({ mode: 'patched', onPatchFired: (ev) => events.push(ev) });
    assert.equal(
      lookupChoiceLabelOverlay(entry.shipped, { packId: 1, mapId: entry.mapId, textId: entry.textId, policy }),
      entry.served,
    );
    assert.deepEqual(events.map((e) => e.id), [entry.approved]);
    assert.equal(
      lookupChoiceLabelOverlay(entry.shipped, { packId: 1, mapId: entry.mapId, textId: entry.textId, policy: strictPolicy }),
      entry.shipped,
    );
  }
});

test('Telemetry integration: patchFired events directly explain visual diffs in diff-harness comparator', () => {
  const events = [];
  const policy = createPatchPolicy({ mode: 'patched', onPatchFired: (ev) => events.push(ev) });
  const out = lookupHelpOverlay('멀티태스킹 지원 단말기에서는 통화 중  또는 멀티태스킹 KET 구동 시 어플리케이션이 일시 정지되지 않을 수 있습니다.', {
    id: 12,
    policy,
  });
  assert.ok(out.includes('KEY'));
  assert.ok(events.some((e) => e.id === 'ROP1-B24'));

  const nativeObs = {
    step: 1,
    state: { mapId: 0 },
    ledgers: { audio: [], storage: [] },
    visual: { width: 2, height: 1, draws: [['text', 'KET']] },
    rng: { calls: [], total_calls: 0 },
  };
  const jsObs = {
    ...nativeObs,
    visual: { width: 2, height: 1, draws: [['text', 'KEY']] },
    patchFired: events,
  };
  const strictCmp = compareStep(nativeObs, jsObs, { mode: 'strict-original' });
  assert.equal(strictCmp.ok, false);
  const patchedCmp = compareStep(nativeObs, jsObs, { mode: 'patched' });
  assert.equal(patchedCmp.ok, true);
  assert.equal(patchedCmp.explainedDiffs.length, 1);
  assert.equal(patchedCmp.explainedDiffs[0].explainedBy.id, 'ROP1-B24');
});

test('Overlay architecture guardrails: pure ES2022 .js modules, zero export *, zero Buffer/Node builtins', () => {
  const patchFiles = [
    'src/packs/rop1/domain/patches/policy.js',
    'src/packs/rop1/domain/patches/dialogue-overlay.js',
    'src/packs/rop1/domain/patches/catalog-overlay.js',
    'src/packs/rop1/domain/patches/help-overlay.js',
    'src/packs/rop1/domain/patches/script-overlay.js',
    'src/packs/rop1/domain/patches/index.js',
    'src/platform/classic/text.js',
    'src/resources/catalogs.js',
    'src/resources/native-help-text.js',
  ];
  for (const rel of patchFiles) {
    const src = readFileSync(resolve(ROOT, rel), 'utf8');
    assert.ok(!/export\s+\*\s+from/.test(src), `${rel} must not contain 'export * from' shims`);
    assert.ok(!src.includes('node:'), `${rel} must remain browser-safe (no node: imports)`);
    assert.ok(!src.includes('Buffer.'), `${rel} must not use Buffer`);
    assert.ok(!/with\s*\{\s*type\s*:\s*['"]json['"]\s*\}/.test(src),
      `${rel} must remain ES2022 and dev-server.mjs compatible (no JSON import attributes)`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-own-fresh-delete-failure.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-own-fresh-delete-failure", async () => {
      const createProfile = __imp_1_createProfile;
const asset = name => JSON.parse(readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'));
const mapsJsonRaw = asset('maps'), spritesJsonRaw = asset('sprites'), manifest = asset('manifest');
const linkedText = asset('linked-text');
const imageDimensions = {};
for (const record of manifest.records.filter(record => record.name?.startsWith('mt/_IMG_M_'))) {
  const image = manifest.images.find(image => image.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice(10))] = { w: image.width, h: image.height };
}
imageDimensions[23] = { ...imageDimensions[18] };
const sprites = { rcm: spritesJsonRaw.sprites.find(s => s.name === 's/RCM'), rcno: spritesJsonRaw.sprites.find(s => s.name === 's/RCNO') };

// The modular title lane constructs staged sessions with the real
// GameSession class, so observe startNewGame on its prototype (installed
// once; the active recorder switches to the current fixture's array).
let __startsObserver = null;
function observeStarts(record) {
  __startsObserver = record;
  if (observeStarts.installed) return;
  observeStarts.installed = true;
  const original = GameSession.prototype.startNewGame;
  GameSession.prototype.startNewGame = function (options) {
    if (__startsObserver) __startsObserver.push({ ...options });
    return original.call(this, options);
  };
}

function fixture({ fail = true, packId = 1 } = {}) {
  const data = new Map(), starts = [], notices = [];
  let deletes = 0, token = 7;
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value),
    removeItem: key => { deletes++; if (fail) throw Error('remove denied'); data.delete(key); } };
  const profile = createProfile();
  const previous = new GameSession({ mapsJson: mapsJsonRaw, spritesJson: spritesJsonRaw, imageDimensions, profile });
  previous.startNewGame({ route: 0 });
  for (let steps = 0; previous.snapshot().wait !== null; steps++) {
    assert.ok(steps < 1000, 'shipped opening reaches a saveable idle room');
    const wait = previous.snapshot().wait;
    if (wait === 'dialogue') previous.advanceDialogue();
    else if (wait === 'popup') previous.dismissPopup();
    else if (wait === 'animation' || wait === 'title') { previous.didRender(); previous.tick(); }
    else previous.tick();
  }
  saveGame(storage, 'manual:0', previous, { fingerprint: 'OWN', mapTitle: 'old checkpoint' });
  deletes = 0; // Ignore the ordinary save's legacy-slot cleanup.
  const key = slotKey('manual:0'), raw = storage.getItem(key);
  const frozen = { slot: 'manual:0', raw, preview: { mapTitle: 'old checkpoint', playtime: '', route: 0 } };
  const menu = createNativeTitleMenu({ hasCheckpoint: true, checkpointPreview: frozen.preview, deferConfirmTouch: true });
  menu.skipTitleGate(); menu.pressKey('ok'); menu.pressKey('ok'); menu.pressKey('up'); menu.pressKey('ok'); menu.pressKey('left');
  assert.equal(menu.state.view, 'confirm'); assert.equal(menu.state.confirm.sel, 0);
  observeStarts(starts);
  globalThis.localStorage = storage;
  const gateStub = { issue: () => ++token, isCurrent: value => value === token };
  const c = createRop1HostContext({
    GAME_PACK: { id: packId }, titleMenu: menu, titleCheckpoint: frozen, pendingFreshCommit: null, deletedCheckpointPreview: null,
    planFreshReplacement, localStorage: storage, storage, fingerprint: 'OWN',
    trackNativeNotebookColor: value => value, currentProfile: () => profile,
    mapsJsonRaw, spritesJsonRaw, imageDimensions, characterData: null, nativeUseDataForSession: () => undefined,
    getRtcm, notify: text => notices.push(text), refreshTitleMount() {}, syncChrome() {}, requestTitlePaint() {},
    buildTitleMenu() { throw Error('unexpected refresh'); }, session: null, screen: 'title', request: token,
    gate: gateStub,
    portraits: { reset() {} }, placedSprites: { reset() {} }, stopTimer() {}, destroyMinigame() {},
    closeNativeMenuSilent() {}, closeTitleMenuSilent: () => { c.titleMenu = null; },
    destroyTerminalPresentations() {}, closeRankingOverlay() {}, closeExitOverlay() {},
    minimapController: { forceClose() {} }, terminalOccurrence: 0,
    titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {}, dialogueKeyOf: () => null, INSPECT: false,
    pauseWithBoundary: error => { throw error; },
  });
  // The boot lane installs a fresh generation gate; pin the fixture gate
  // (its issue() must advance past the initial request token).
  c.gate = gateStub;
  c.api.currentProfile = () => profile;
  return { c, menu, frozen, storage, key, raw, starts, notices, get deletes() { return deletes; } };
}

// NewGameSub_KeyPressed 0x5a1a8..0x5a1d4 installs bank1/id14,width80
// before UM_FileDelete0x5e5d4 and ignores the result. ROP1-B11 changes
// only failure text. setFramePopupList0x5165c centers80x(19*1+8);
// drawPopupMsg0x51b00 draws text at frameY+8.
test('ROP1-B11: deletion failure uses the native popup geometry and retains old checkpoint bytes', async () => {
  const plans = [];
  for (const fail of [false, true]) {
    const h = fixture({ fail });
    await h.c.titleFreshFlow({ replacesCheckpoint: true, deleteNotice: getRtcm(14) }, { deferNoticeArm: true });
    assert.equal(h.menu.state.view, 'delete-notice');
    assert.equal(h.menu.state.confirm.text, fail ? '이전 저장을 지우지 못했습니다' : getRtcm(14));
    assert.equal(h.storage.getItem(h.key), fail ? h.raw : null);
    assert.equal(h.deletes, fail ? 1 : 4, 'successful legacy-slot cleanup is unchanged; denied deletion stops immediately');
    assert.equal(h.c.session, null, 'preparing the fresh route cannot publish it before acknowledgement');
    assert.ok(h.c.pendingFreshCommit.stagedSession instanceof GameSession);
    assert.equal(h.c.pendingFreshCommit.stagedSession.snapshot().mapId, 105);
    const p = deleteNoticePlan(h.menu.state, sprites, { preview: h.frozen.preview, loadText: id => getLinkedText(linkedText, 'load', id) });
    assert.deepEqual(p.ops.at(-2), { op: 'title-delete-popup', x: 80, y: 186, w: 80, h: 27 });
    assert.deepEqual([p.ops.at(-1).x, p.ops.at(-1).y], [120, 194]);
    plans.push(p.ops.map(op => op.textId === 'rtcm:14' ? { ...op, text: '<notice>' } : op));
  }
  assert.deepEqual(plans[0], plans[1], 'failure preserves every native draw operation except the approved text');
});

// NewGameSub_keyPressDelete0x59714..0x59728 tests only popup state>1
// and reserves loader6 on the next delivered key/point. LoadFrame_Process
// 0x4d7b0/0x4d868..0x4d884 keeps the fresh route and selects map105.
test('ROP1-B11: one post-popup acknowledgement starts fresh route0/loader6 despite a failed delete', async () => {
  for (const fail of [false, true]) for (const input of ['key', 'touch']) {
    const h = fixture({ fail });
    await h.c.titleFreshFlow({ replacesCheckpoint: true }, { deferNoticeArm: true });
    const staged = h.c.pendingFreshCommit.stagedSession;
    assert.equal(h.menu.pressKey('ok').intent, null, 'the confirming input cannot self-ack an unpresented popup');
    h.menu.commitPaint(h.menu.state);
    let intent;
    if (input === 'key') intent = h.menu.pressKey('left').intent;
    else {
      assert.equal(h.menu.touch(1, 1).intent, null);
      const frame = h.menu.beginConfirmRender(); intent = frame.intent;
      h.menu.commitPaint(frame.state); h.menu.endConfirmRender();
    }
    assert.equal(intent?.type, 'ack-fresh-delete');
    h.c.commitPendingFreshCommit();
    assert.equal(h.c.session, staged); assert.equal(h.c.pendingFreshCommit, null);
    assert.equal(h.c.screen, 'game');
    assert.deepEqual(h.starts, [{ route: 0 }, { route: 0, deferLoader: true }]);
    assert.equal(h.c.session.snapshot().wait, 'loader');
    assert.equal(h.c.session.pendingLoader.kind, 6);
    assert.equal(h.c.session.pendingLoader.route, 0);
    assert.equal(h.storage.getItem(h.key), fail ? h.raw : null);
    h.c.commitPendingFreshCommit(); assert.equal(h.starts.length, 2, 'a repeated acknowledgement cannot start twice');
  }
});

test('ROP1-B11: other packs retain failed-delete confirmation and no pending fresh commit', async () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = fixture({ packId });
    await h.c.titleFreshFlow({ replacesCheckpoint: true });
    assert.equal(h.menu.state.view, 'confirm'); assert.equal(h.c.pendingFreshCommit, null);
    assert.equal(h.c.session, null); assert.equal(h.storage.getItem(h.key), h.raw);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-own-options-write-failure.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-own-options-write-failure", async () => {
      const createProfile = __imp_1_createProfile;
function fixture({ packId = 1, phase = 'nogame', fail = true } = {}) {
  const data = new Map();
  let writes = 0;
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const saved = storeProfile(storage, createProfile({ options: [5, 0, 0, 3, 0], endings: [1, 0, 128], didAgreeSmsCnt: 1 }));
  const original = storage.getItem(PROFILE_KEY);
  const live = createProfile({ options: [...saved.options], endings: [0, 2, 0] });
  const events = [];
  const c = createRop1HostContext({
    GAME_PACK: { id: packId }, profile: saved, localStorage: storage, storage, storeProfile,
    session: { gamePack: { id: packId }, getProfile: () => live },
    currentProfileSafe: () => c.profile, liveVmEndingBytes: () => live.endings,
    OPTION_FPS: [6, 10, 14, 18, 22], OPTION_FPS_PERIODS: [166, 100, 71, 55, 45], GAME_TICK_MS: 55, gameTickMs: 55, lastTick: 12345,
    audioOwner: { setVolume: value => { c.volume = value; } },
    setBgmEnabled: on => { c.bgmEnabled = on; }, sfxEnabled: true, textRevealMode: 'basic',
    screen: phase === 'nogame' ? 'title' : 'game', muted: false,
    secondary: { kind: 'options', phase, returnTo: { type: phase === 'nogame' ? 'title-main' : 'overview' },
      leaf: createOptionsMenu({ options: saved.options, endings: [0, 0, 32], phase, selectedRow: 3 }) },
    closeSecondary: () => { events.push('close'); c.secondary = null; },
    openSecondary: () => events.push('reopen-quit'),
    nativeMenu: { isOpen: () => phase === 'ingame' }, request: 7,
    syncChrome: () => events.push('chrome'), requestMenuPaint: () => events.push('menu-paint'),
    requestTitlePaint: () => events.push('title-paint'), unlockAudio: () => events.push('title-bgm'),
    notify: message => events.push(message), previewMenuSound() {}, stopBgmPlayback() {},
  });
  storage.setItem = (key, value) => { writes++; if (fail) throw Error('quota'); data.set(key, value); };
  return { c, live, events, original, storage, data, get writes() { return writes; },
    recover() { fail = false; },
    dispatch(result) { c.secondary.leaf = result.state; c.runSecondaryEffect(result.effect); },
  };
}

// OptionMenu_SetValue 0x5af64 stores before applying; 0x5af84..0x5af94
// selects the live speed. OptionMenu_SaveFile 0x5b140..0x5b148 ignores
// UM_FileWrite's result. These native RAM effects must survive failure.
test('ROP1-B10: failed profile writes keep every selected live setting, VM profile and ending/consent bytes', () => {
  for (const phase of ['nogame', 'ingame']) {
    const h = fixture({ phase });
    const values = [0, 1, 1, 4, 1];
    assert.equal(h.c.commitOptionsTransaction(values, [0, 0, 32]).ok, false);
    assert.deepEqual(Array.from(h.c.profile.options), values);
    assert.deepEqual(Array.from(h.live.options), values);
    assert.deepEqual(Array.from(h.c.profile.endings), [1, 2, 160]);
    assert.equal(h.c.profile.didAgreeSmsCnt, 1);
    assert.equal(h.storage.getItem(PROFILE_KEY), h.original, 'old persistent bytes survive failed setItem');
    assert.equal(h.c.volume, 0); assert.equal(h.c.bgmEnabled, false); assert.equal(h.c.sfxEnabled, false);
    assert.equal(h.c.gameTickMs, 45); assert.equal(h.c.textRevealMode, 'word');
    assert.equal(h.c.lastTick, phase === 'nogame' ? 12345 : 0, 'native title/options cadence stays independent');
    assert.deepEqual(h.events, [], 'no per-change failure notice');
  }
});

// OptionMenu_KeyPressed 0x5b31c..0x5b348 always leaves on OK/CLR:
// title returns through MenuFrame; in-game through GMenuFrame. ROP1-B10
// adds exactly one existing save-failure presentation after that return,
// and Approved ROP1-B104 (S15-01, round 9) restores entry `before` values
// on the CLR key only. S24-V01: the cancel-icon touch runs the same
// key -16 path (0x4dc94) and keeps the edited values like OK.
test('ROP1-B10: OK, CLR and cancel touch leave normally after failures and notify once after close', () => {
  for (const phase of ['nogame', 'ingame']) for (const exit of ['ok', 'clr', 'touch']) {
    const h = fixture({ phase });
    h.dispatch(optionsKey(h.c.secondary.leaf, -4)); // speed3 ->4, including failed per-key save
    assert.equal(h.c.gameTickMs, 45);
    assert.deepEqual(Array.from(h.c.profile.options), [5, 0, 0, 4, 0]);
    assert.equal(h.writes, 1);
    assert.deepEqual(h.events, []);
    const leaf = h.c.secondary.leaf;
    h.dispatch(exit === 'touch' ? optionsTouch(leaf, 230, 390, { packId: 1 }) : optionsKey(leaf, exit === 'ok' ? -5 : -16));
    // S24-V01: the cancel-icon touch commits like OK; the CLR key restores.
    const expectedTickMs = exit === 'clr' ? 55 : 45;
    const expectedOptions = exit === 'clr' ? [5, 0, 0, 3, 0] : [5, 0, 0, 4, 0];
    assert.equal(h.c.secondary, null);
    assert.equal(h.writes, 2, 'one native closing write; no automatic retry loop');
    assert.equal(h.storage.getItem(PROFILE_KEY), h.original);
    assert.equal(h.c.gameTickMs, expectedTickMs);
    assert.deepEqual(Array.from(h.c.profile.options), expectedOptions);
    assert.deepEqual(Array.from(h.live.options), expectedOptions);
    assert.equal(h.events.filter(e => e === '설정을 저장하지 못했습니다').length, 1);
    assert.ok(h.events.indexOf('close') < h.events.indexOf('설정을 저장하지 못했습니다'));
    assert.equal(h.events.includes('title-bgm'), phase === 'nogame', 'in-game close must not restart title BGM');
    h.c.secondaryOptionsCommit();
    assert.equal(h.events.filter(e => e === '설정을 저장하지 못했습니다').length, 1);
  }
});

test('ROP1-B10: a recovered write preserves the native success path; an earlier failure reports only after return', () => {
  for (const earlierFailure of [false, true]) for (const exit of ['ok', 'clr']) {
    const h = fixture({ fail: earlierFailure });
    h.dispatch(optionsKey(h.c.secondary.leaf, -4));
    h.recover(); h.dispatch(optionsKey(h.c.secondary.leaf, exit === 'ok' ? -5 : -16));
    assert.equal(h.c.secondary, null);
    assert.deepEqual(
      JSON.parse(h.storage.getItem(PROFILE_KEY)).options,
      exit === 'ok' ? [5, 0, 0, 4, 0] : [5, 0, 0, 3, 0],
    );
    assert.equal(h.events.filter(e => e === '설정을 저장하지 못했습니다').length, earlierFailure ? 1 : 0);
  }
});

test('ROP1-B10: packs 2–6 retain their previous rollback and failed-commit owner', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = fixture({ packId });
    h.dispatch(optionsKey(h.c.secondary.leaf, -4));
    assert.equal(h.c.gameTickMs, 55);
    h.dispatch(optionsKey(h.c.secondary.leaf, -16));
    assert.equal(h.c.secondary.kind, 'options');
    assert.equal(h.storage.getItem(PROFILE_KEY), h.original);
    assert.equal(h.events.some(e => e === '설정을 저장하지 못했습니다'), false);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-point-slot-retention.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-point-slot-retention", async () => {
// MainFrame_setTouchPoint 0x4df20..0x4df34: positive stored X wins.
// GameFrame_Render 0x3daec consumes once; checkTouchPoint 0x3c908..0x3c918
// stores -16 for the FOLLOWING KeyProcess (0x3d8f4), never at PointPress.
test('S05-V02 a room point wins over a later notebook tap before Render', () => {
  const h = makeS05TouchHost();
  h.tap(120, 200); h.tap(200, 390);
  assert.ok(h.c.pendingNativeMenuOpen === null, 'no menu key before Render');
  h.frame();
  assert.equal(h.menu.isOpen(), false);
  assert.deepEqual(h.session.game.cursor, { x: 137, y: 103 });
  assert.equal(h.session.nativeCursorInput.key.kind, 'ok');
  h.frame();
  assert.ok(h.session.nativeCursorInput.confirmation);
  assert.equal(h.menu.isOpen(), false);
});

test('S05-V02 lone notebook tap runs on the second Process', () => {
  const h = makeS05TouchHost(); h.tap(200, 390);
  assert.ok(h.c.pendingNativeMenuOpen === null, 'no menu key before Render');
  assert.equal(h.session.nativeCursorInput.key, null);
  h.frame();
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.session.nativeCursorInput.key.kind, 'menu');
  h.frame();
  assert.equal(h.menu.isOpen(), true);
});

test('S05-V02 a first HUD point wins over a later world point', () => {
  const h = makeS05TouchHost(); const before = { ...h.session.game.cursor };
  h.tap(200, 390); h.tap(120, 200); h.frame();
  assert.deepEqual(h.session.game.cursor, before);
  assert.equal(h.session.nativeCursorInput.key.kind, 'menu');
  h.frame(); assert.equal(h.menu.isOpen(), true);
});

// Approved ROP1-B20 (S06-07): a room point at X=0 is kept, so the later
// notebook tap cannot open the menu.
test('Approved ROP1-B20 (S06-07): X zero is not replaced by a later notebook tap', () => {
  const h = makeS05TouchHost(); h.tap(0, 200); h.tap(200, 390);
  assert.equal(h.session.nativeCursorInput.point.x, 0);
  assert.equal(h.session.nativeCursorInput.point.y, 200);
  h.frame(); h.frame(); assert.equal(h.menu.isOpen(), false);
});

test('S05-V02 every HUD key shares the earlier world point slot', () => {
  for (const x of [20, 78, 98, 120, 141, 162, 220]) {
    const h = makeS05TouchHost(); let hudCalls = 0;
    h.c.dispatchHudAction = () => { hudCalls++; };
    h.tap(120, 200); h.tap(x, 390); h.renderPoint();
    assert.equal(hudCalls, 0, `HUD x=${x} cannot overtake the world point`);
    assert.equal(h.session.nativeCursorInput.key.kind, 'ok');
  }
});

test('S05-V02 notebook touch during scrolling stays reserved until the camera finishes', () => {
  const h = makeS05TouchHost(); h.reserve(); h.tap(200, 390); h.frame();
  assert.equal(h.session.nativeCursorInput.key.kind, 'menu');
  for (let i = 0; i < 10 && !h.menu.isOpen(); i++) h.frame();
  assert.equal(h.menu.isOpen(), true);
});

// EventMgr_checkTouchPoint 0x357f8..0x35828 tests the softkey on the
// single latched point before testing rows; it cannot overtake an older row.
test('S05-V02 a selected choice row wins over a later reference softkey', () => {
  const h = makeS05TouchHost({ choice: true });
  const row = h.c.choiceOwner.controller.snapshot().rows[0];
  h.tap(row.x + 5, row.y + 5); h.tap(200, 390);
  assert.equal(h.menu.isOpen(), false);
  h.renderPoint();
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.session.select.confirmedIndex, 0);
  assert.equal(h.c.choiceOwner.controller.snapshot().phase, 8);
});

test('S05-V02 a first choice softkey installs the reference at Render, before a later row', () => {
  const h = makeS05TouchHost({ choice: true });
  const row = h.c.choiceOwner.controller.snapshot().rows[0];
  h.tap(200, 390);
  assert.equal(h.menu.isOpen(), false);
  h.tap(row.x + 5, row.y + 5);
  assert.equal(h.menu.isOpen(), false);
  h.renderPoint();
  // S10-01: consume records the Render-owned GMenuFrame install; gameStep
  // commits it after this tick's retiring choice paint and the notebook
  // composes on the next 50 ms tick.
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.choiceOwner.pendingMenuOpen?.tab, 1);
  assert.equal(h.c.choiceOwner.pendingMenuOpen?.refMode, true);
  assert.equal(h.session.select.confirmed, false);
});

test('other packs keep immediate room HUD and choice softkey routing', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    for (const choice of [false, true]) {
      const h = makeS05TouchHost({ choice, pack }); h.tap(200, 390);
      assert.equal(h.menu.isOpen(), true, `pack ${pack}, choice ${choice}`);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-r30-b334-empty-box.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-r30-b334-empty-box", async () => {
/**
 * Approved ROP1-B334 (S11-R30-02, round 30): the empty-box description says
 * the rod was disassembled.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): ItemData_getDsc 0x4a8b8
 * calls CSV_getText as CSV_getText(0, id, 4, 1) and drawDscBox 0x4adc8
 * paints that i/RDI0 row verbatim; row 16 ships '쇠막대를 분해하고 남은
 * 상자'. processItemDisAsm 0x4b67c removes type 14 (상자, disAsmIdx 0) and
 * appends i/RDI3 row 0's slots (type 15 쇠막대, type 16 빈상자), so the rod
 * is an output and the box is what was taken apart; row 15 ships '상자를
 * 분해하자 나온 가는 막대' and item 48 ships '리모컨을 꺼내고 남은
 * 비닐뭉치' (the bundle left after the remote was taken out). The port
 * serves '쇠막대를 꺼내고 남은 상자' for row 16 only; recipe and outputs
 * are unchanged.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawDsc = (id) => raw.groups['0'].rows[id].dsc;

test('ROP1-B334 (S11-R30-02): item 16 description serves 꺼내고, not 분해하고', () => {
  assert.equal(rawDsc(16), '쇠막대를 분해하고 남은 상자', 'raw row 16 ships the contradictory wording');
  assert.equal(getItemDsc(catalogs, 16), '쇠막대를 꺼내고 남은 상자', 'item 16 serves 꺼내고');
  assert.ok(!getItemDsc(catalogs, 16).includes('분해하고'), 'item 16 drops 분해하고');
});

test('ROP1-B334 (S11-R30-02): the rod is a recipe output of the box, and other rows stay as shipped', () => {
  // Recipe facts that make the shipped wording contradictory (i/RDI0 disAsmIdx, i/RDI3 row 0).
  assert.equal(getItemDisAsmIdx(catalogs, 14), 0, '상자 disassembles via recipe 0');
  assert.equal(getDisasmInput(catalogs, 0, 0), 15, 'recipe 0 slot 0 is the rod');
  assert.equal(getDisasmInput(catalogs, 0, 1), 16, 'recipe 0 slot 1 is the empty box');
  // The game's own wording for the same situation (item 48) and the rod's own text.
  assert.equal(getItemDsc(catalogs, 48), '리모컨을 꺼내고 남은 비닐 뭉치', 'item 48 keeps the 꺼내고 wording (ROP1-B372 spacing)');
  assert.equal(getItemDsc(catalogs, 15), '상자를 분해하자 나온 가는 막대', 'item 15 keeps its description');
  assert.equal(getItemDsc(catalogs, 0), rawDsc(0), 'item 0 stays as shipped');
  assert.equal(getItemDsc(catalogs, 14), rawDsc(14), 'item 14 stays as shipped');
});

test('ROP1-B334 (S11-R30-02): production path - the acquisition popup serves the corrected description', () => {
  const popup = describePopup({ wait: 'popup', popup: { type: 0, itemId: 16 } }, catalogs);
  assert.equal(popup.text, '쇠막대를 꺼내고 남은 상자', 'acquisition popup serves 꺼내고');
  assert.equal(popup.text, getItemDsc(catalogs, 16), 'popup text matches getItemDsc');
});

test('ROP1-B334 (S11-R30-02): the one-glyph-longer description keeps the detail box shape', () => {
  const fit = (text) => layoutText(text, { font, width: 218, maxLines: 32, packId: 1 });
  const before = fit(rawDsc(16));
  const after = fit(getItemDsc(catalogs, 16));
  assert.equal(after.pages.length, before.pages.length, 'page count unchanged at width 218');
  assert.deepEqual(after.pages.map((p) => p.lines.length), before.pages.map((p) => p.lines.length), 'lines per page unchanged');
});

test('ROP1-B334 (S11-R30-02): SERVED_TEXT_OVERRIDES declare the override', () => {
  const o = completeness.SERVED_TEXT_OVERRIDES[1]['i/RDI0']?.[16];
  assert.ok(o, 'i/RDI0#16 must be declared');
  assert.equal(o.vfs, rawDsc(16), 'i/RDI0#16 vfs must equal the raw row');
  assert.equal(o.port, getItemDsc(catalogs, 16), 'i/RDI0#16 port must equal the served correction');
  // Row 16 also carries the ROP1-B335 name correction (빈상자 -> 빈 상자).
  assert.equal(o.approvedId, 'ROP1-B334 + ROP1-B335', 'i/RDI0#16 approved id');
  assert.equal(o.nameVfs, '빈상자', 'i/RDI0#16 nameVfs must equal the raw name');
  assert.equal(o.namePort, '빈 상자', 'i/RDI0#16 namePort must equal the served correction');
});

test('ROP1-B334 (S11-R30-02): the marker sits on the getter site', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/catalog-overlay.js'), 'utf8');
  assert.match(src, /\/\/ Approved ROP1-B334 \(S11-R30-02\):/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-r30-b336-keyword-char-spacing.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-r30-b336-keyword-char-spacing", async () => {
/**
 * Approved ROP1-B336 (S11-V01, round 30): keyword and character-file texts
 * keep word slips that the game writes correctly elsewhere ('긁힌자국',
 * '두사람', '품안', '둘째딸', '낙서뒤') and the non-standard '천정'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): KeywordData_getSubject
 * 0x4a854 (CSV_getText(6,id,3,0)), KeywordData_getDsc 0x4a840
 * (CSV_getText(6,id,3,1)) and CharListInfo_getDsc 0x4a868
 * (CSV_getText(5,row,3,0)) serve shipped i/RDI6_touch and i/RDI5 rows
 * verbatim. Keyword 14 '낙서뒤 단어', keyword 42 '두사람의 죽음' (subject
 * corrected by ROP1-B319; here '천정' -> '천장'), keyword 69 '벽의
 * 긁힌자국', character row 11 '둘째딸' and character rows 12/22 '천정'
 * keep joined/non-standard forms while the shipped texts write '긁힌
 * 자국' (10x), '두 사람' (9x) and '둘째 딸' (keyword 67). The port serves
 * '낙서 뒤 단어', '벽의 긁힌 자국' (list, popup and page heading alike),
 * '둘째 딸' and '천장' for exactly those rows; map-text '천정' belongs to
 * the next dialogue round and stays shipped.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawSubject = (id) => raw.groups['6'].rows[id].subject;
const rawDsc = (id) => raw.groups['6'].rows[id].dsc;
const rawChar = (id) => raw.groups['5'].rows[id].dsc;

test('ROP1-B336 (S11-V01): keyword subjects serve the spaced standard', () => {
  assert.equal(rawSubject(14), '낙서뒤 단어', 'kw14 raw keeps 낙서뒤');
  assert.equal(getKeywordSubject(catalogs, 14), '낙서 뒤 단어', 'kw14 serves 낙서 뒤 단어');
  assert.equal(rawSubject(69), '벽의 긁힌자국', 'kw69 raw keeps 긁힌자국');
  assert.equal(getKeywordSubject(catalogs, 69), '벽의 긁힌 자국', 'kw69 serves 벽의 긁힌 자국');
  // Keyword 42 was corrected by ROP1-B319 and keeps working.
  assert.equal(getKeywordSubject(catalogs, 42), '두 사람의 죽음', 'kw42 keeps 두 사람의 죽음');
});

test('ROP1-B336 (S11-V01): keyword page headings follow the corrected subjects', () => {
  assert.ok(getKeywordDsc(catalogs, 14).startsWith('}낙서 뒤 단어;'), 'kw14 heading follows subject');
  assert.ok(!getKeywordDsc(catalogs, 14).includes('낙서뒤'), 'kw14 drops 낙서뒤');
  assert.ok(getKeywordDsc(catalogs, 69).startsWith('}벽의 긁힌 자국;'), 'kw69 heading follows subject');
  assert.ok(!getKeywordDsc(catalogs, 69).includes('벽의 긁힌자국'), 'kw69 drops the joined heading');
  assert.ok(getKeywordDsc(catalogs, 69).includes('긁힌 자국들이'), 'kw69 body keeps the shipped spaced form');
});

test('ROP1-B336 (S11-V01): 천정 serves 천장 in keyword pages 42/69', () => {
  for (const id of [42, 69]) {
    assert.ok(rawDsc(id).includes('천정'), `kw${id} raw keeps 천정`);
    assert.ok(!getKeywordDsc(catalogs, id).includes('천정'), `kw${id} drops 천정`);
  }
  assert.ok(getKeywordDsc(catalogs, 42).includes('내려앉은 천장에 깔려'), 'kw42 serves 천장에 깔려');
  assert.ok(getKeywordDsc(catalogs, 69).includes('천장에서부터'), 'kw69 serves 천장에서부터');
});

test('ROP1-B336 (S11-V01): character notes serve 둘째 딸 and 천장', () => {
  assert.equal(rawChar(11), '건설사주의 둘째딸. 매스컴에도 자주 오르내렸음.', 'char 11 raw keeps 둘째딸');
  assert.equal(getCharacterDsc(catalogs, 11), '건설사주의 둘째 딸. 매스컴에도 자주 오르내렸음.', 'char 11 serves 둘째 딸');
  for (const id of [12, 22]) {
    assert.ok(rawChar(id).includes('천정'), `char ${id} raw keeps 천정`);
    assert.equal(getCharacterDsc(catalogs, id), '작은 방 안에서 내려온 천장에 깔려 사망.', `char ${id} serves 천장에 깔려 사망`);
  }
});

test('ROP1-B336 (S11-V01): production paths - keyword pages and the character file serve the corrections', () => {
  for (const [id, subject] of [[14, '낙서 뒤 단어'], [69, '벽의 긁힌 자국'], [42, '두 사람의 죽음']]) {
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.equal(detail.subject, subject, `kw${id} page serves ${subject}`);
    assert.ok(detail.text.startsWith(`}${subject};`), `kw${id} page heading follows subject`);
  }
  assert.ok(createKeywordDetail({ id: 42, keywordState: 2, catalogs, category: 1 }).text.includes('천장에 깔려'),
    'kw42 page serves 천장');
  assert.ok(createKeywordDetail({ id: 69, keywordState: 2, catalogs, category: 1 }).text.includes('천장에서부터'),
    'kw69 page serves 천장');
  const charDetail = createCharacterDetail({ row: 11, catalogs });
  assert.equal(charDetail.dsc, getCharacterDsc(catalogs, 11), 'character file serves the corrected note');
  assert.ok(charDetail.dsc.includes('둘째 딸'), 'character file serves 둘째 딸');
  assert.ok(!charDetail.dsc.includes('둘째딸'), 'character file drops 둘째딸');
});

test('ROP1-B336 (S11-V01): the fixes keep every page shape at production widths', () => {
  const kwShape = (text) => {
    const laid = layoutText(text, { font, width: 177, maxLines: 32, packId: 1 });
    return { pages: laid.pages.length, lines: laid.pages.map((p) => p.lines.length) };
  };
  for (const id of [14, 42, 69]) {
    const bShipped = kwShape(rawDsc(id));
    const aServed = kwShape(getKeywordDsc(catalogs, id));
    assert.equal(aServed.pages, bShipped.pages, `kw${id} page count unchanged at width 177`);
    assert.deepEqual(aServed.lines, bShipped.lines, `kw${id} lines per page unchanged`);
  }
  const charShape = (text) => {
    const laid = layoutText(text, { font, width: 218, maxLines: 3, packId: 1 });
    return { pages: laid.pages.length, lines: laid.pages.map((p) => p.lines.length) };
  };
  for (const id of [11, 12, 22]) {
    const before = charShape(rawChar(id));
    const after = charShape(getCharacterDsc(catalogs, id));
    assert.equal(after.pages, before.pages, `char ${id} page count unchanged at width 218`);
    assert.deepEqual(after.lines, before.lines, `char ${id} lines per page unchanged`);
  }
});

test('ROP1-B336 (S11-V01): map-text 천정 stays as shipped (next dialogue round)', () => {
  const mapsJson = readAssetJson('maps');
  const text = mapsJson.maps.find((m) => m.id === 18).strings.entries.find((e) => e.id === 1).text;
  assert.ok(text.includes('천정'), 'map 18:1 raw keeps 천정');
  assert.equal(text, mapsJson.maps.find((m) => m.id === 18).strings.entries.find((e) => e.id === 1).text,
    'map 18:1 untouched by this fix');
});

test('ROP1-B336 (S11-V01): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const cases = [
    ['i/RDI6_touch', 14, rawDsc(14), getKeywordDsc(catalogs, 14), 'ROP1-B336'],
    ['i/RDI6_touch', 42, rawDsc(42), getKeywordDsc(catalogs, 42), 'ROP1-B319 + ROP1-B336'],
    ['i/RDI6_touch', 69, rawDsc(69), getKeywordDsc(catalogs, 69), 'ROP1-B307 + ROP1-B310 + ROP1-B336'],
    ['i/RDI5', 11, rawChar(11), getCharacterDsc(catalogs, 11), 'ROP1-B336'],
    ['i/RDI5', 12, rawChar(12), getCharacterDsc(catalogs, 12), 'ROP1-B336'],
    ['i/RDI5', 22, rawChar(22), getCharacterDsc(catalogs, 22), 'ROP1-B336'],
  ];
  for (const [bank, id, vfs, port, approvedId] of cases) {
    const o = overrides[bank]?.[id];
    assert.ok(o, `${bank}#${id} must be declared`);
    assert.equal(o.vfs, vfs, `${bank}#${id} vfs must equal the raw row`);
    assert.equal(o.port, port, `${bank}#${id} port must equal the served correction`);
    assert.equal(o.approvedId, approvedId, `${bank}#${id} approved id`);
  }
});

test('ROP1-B336 (S11-V01): unlisted rows stay as shipped (no orphan overrides)', () => {
  for (const id of [2, 3]) {
    assert.equal(getKeywordSubject(catalogs, id), rawSubject(id), `kw${id} subject stays as shipped`);
    assert.equal(getKeywordDsc(catalogs, id), rawDsc(id), `kw${id} dsc stays as shipped`);
  }
  assert.equal(getCharacterDsc(catalogs, 0), rawChar(0), 'char 0 stays as shipped');
  assert.equal(getCharacterDsc(catalogs, 17), '알코올 냄새 나는 방 안에서 목이 졸려 질식사.', 'char 17 keeps ROP1-B318 + ROP1-B372');
});

test('ROP1-B336 (S11-V01): the markers sit on their sites', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/catalog-overlay.js'), 'utf8');
  assert.match(src, /\/\/ Approved ROP1-B336 \(S11-V01\):/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-r30-b337-keyword-ending-spelling.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-r30-b337-keyword-ending-spelling", async () => {
/**
 * Approved ROP1-B337 (S12-01, round 30): keyword page 9 and ending page 10
 * keep plain misspellings ('아래부분', '격양').
 *
 * Native rule (assets/guest/libroomofprey1.arm32): KeywordData_getDsc
 * 0x4a840 (CSV_getText(6,id,3,1)) and EndData_getDsc 0x4a804
 * (CSV_getText(1,id,2,2)) serve shipped i/RDI6_touch and i/RDI1 rows
 * verbatim, drawn by KeywrodDscMenu_drawText 0x4be0c at width 177. Keyword
 * 9 ships '인체의 가장 아래부분' (standard 아랫부분) and ending 10 ships
 * '격양될수록' / '격양된 감정' (standard 격앙; 격양 is a different word).
 * The '천정' parts of this round are covered by ROP1-B336. The port
 * serves '아랫부분', '격앙될수록' and '격앙된' for exactly those rows.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawKw = (id) => raw.groups['6'].rows[id].dsc;
const rawEnd = (id) => raw.groups['1'].rows[id].dsc;

test('ROP1-B337 (S12-01): keyword 9 serves 아랫부분', () => {
  assert.ok(rawKw(9).includes('가장 아래부분을'), 'kw9 raw keeps 아래부분');
  assert.equal(getKeywordDsc(catalogs, 9),
    '}통곡의 의미;[5층 사무실]&;메모에서 발견한 [통곡]. 한의학에서 통곡은 인체의 가장 아랫부분을 뜻한다. 방바닥의 이곳저곳이나 가려진 부분을 조사해보자.',
    'kw9 serves 아랫부분');
  assert.ok(!getKeywordDsc(catalogs, 9).includes('아래부분'), 'kw9 drops 아래부분');
});

test('ROP1-B337 (S12-01): ending 10 serves 격앙될수록 and 격앙된', () => {
  assert.ok(rawEnd(10).includes('격양될수록'), 'ending 10 raw keeps 격양될수록');
  assert.ok(rawEnd(10).includes('격양된 감정'), 'ending 10 raw keeps 격양된');
  // Ending 10 also carries ROP1-B338 ('상처 입히는').
  assert.equal(getEndingDsc(catalogs, 10),
    '}오발탄&;격앙될수록 마음을 가라앉히고 냉정하게 생각해야 한다.;지켜야 할 사람을 상처 입히는 격앙된 감정의 끝.',
    'ending 10 serves 격앙 forms');
  assert.ok(!getEndingDsc(catalogs, 10).includes('격양'), 'ending 10 drops 격양');
  assert.ok(!getEndingDsc(catalogs, 10).includes('상처입히는'), 'ending 10 drops 상처입히는 (ROP1-B338)');
});

test('ROP1-B337 (S12-01): production paths - keyword page and ending page serve the corrections', () => {
  const detail = createKeywordDetail({ id: 9, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail.text.includes('아랫부분'), 'kw9 page serves 아랫부분');
  assert.ok(!detail.text.includes('아래부분'), 'kw9 page drops 아래부분');
  assert.equal(detail.text, getKeywordDsc(catalogs, 9), 'kw9 page text matches getKeywordDsc');
  const ending = createEndingDetail({ id: 10, endingsBytes: [255, 255, 255], catalogs });
  assert.ok(ending.text.includes('격앙될수록'), 'ending 10 page serves 격앙될수록');
  assert.ok(ending.text.includes('격앙된 감정의 끝'), 'ending 10 page serves 격앙된 감정의 끝');
  assert.ok(ending.text.includes('상처 입히는'), 'ending 10 page serves 상처 입히는 (ROP1-B338)');
  assert.ok(!ending.text.includes('격양'), 'ending 10 page drops 격양');
  assert.equal(ending.text, getEndingDsc(catalogs, 10), 'ending 10 page text matches getEndingDsc');
});

test('ROP1-B337 (S12-01): the fixes keep every page shape at width 177', () => {
  const shape = (text) => {
    const laid = layoutText(text, { font, width: 177, maxLines: 32, packId: 1 });
    return { pages: laid.pages.length, lines: laid.pages.map((p) => p.lines.length) };
  };
  for (const [label, rawText, served] of [
    ['kw9', rawKw(9), getKeywordDsc(catalogs, 9)],
    ['end10', rawEnd(10), getEndingDsc(catalogs, 10)],
  ]) {
    const before = shape(rawText);
    const after = shape(served);
    assert.equal(after.pages, before.pages, `${label} page count unchanged at width 177`);
    assert.deepEqual(after.lines, before.lines, `${label} lines per page unchanged`);
  }
});

test('ROP1-B337 (S12-01): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const cases = [
    ['i/RDI6_touch', 9, rawKw(9), getKeywordDsc(catalogs, 9), 'ROP1-B337'],
    ['i/RDI1', 10, rawEnd(10), getEndingDsc(catalogs, 10), 'ROP1-B337 + ROP1-B338'],
  ];
  for (const [bank, id, vfs, port, approvedId] of cases) {
    const o = overrides[bank]?.[id];
    assert.ok(o, `${bank}#${id} must be declared`);
    assert.equal(o.vfs, vfs, `${bank}#${id} vfs must equal the raw row`);
    assert.equal(o.port, port, `${bank}#${id} port must equal the served correction`);
    assert.equal(o.approvedId, approvedId, `${bank}#${id} approved id`);
  }
});

test('ROP1-B337 (S12-01): unlisted rows stay as shipped (no orphan overrides)', () => {
  assert.equal(getKeywordDsc(catalogs, 2), rawKw(2), 'kw2 stays as shipped');
  assert.equal(getEndingDsc(catalogs, 0), rawEnd(0), 'ending 0 stays as shipped');
  assert.equal(getKeywordDsc(catalogs, 42).includes('천장에 깔려'), true,
    'kw42 keeps the ROP1-B336 천장 correction');
});

test('ROP1-B337 (S12-01): the markers sit on their sites', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/catalog-overlay.js'), 'utf8');
  assert.match(src, /\/\/ Approved ROP1-B337 \(S12-01\):/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-r30-b338-keyword-ending-spacing.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-r30-b338-keyword-ending-spacing", async () => {
/**
 * Approved ROP1-B338 (S12-02, round 30): keyword names/pages and two ending
 * pages join words that standard spacing separates ('알고있다는', '방안',
 * '질나쁜', '불꺼진', '안된다', '상처입히는').
 *
 * Native rule (assets/guest/libroomofprey1.arm32): KeywordData_getSubject
 * 0x4a854 (CSV_getText(6,id,3,0)) and KeywordData_getDsc 0x4a840 /
 * EndData_getDsc 0x4a804 serve shipped i/RDI6_touch and i/RDI1 rows
 * verbatim, drawn by KeywordMenu_drawBg 0x4ccc8, KeywrodDscMenu_drawText
 * 0x4be0c and EventMgr_drawEvtPopup 0x36468. Keyword 1 '알고있다는'
 * (보조용언 -고 있다 is always spaced), 16 '방안으로', 27 '방안에서'
 * (방 안), 17 '질나쁜', 22 '불꺼진', ending 7 '안된다' (prohibitive 안
 * 된다) and ending 10 '상처입히는' stay joined. '낙서 뒤 단어' (kw 14)
 * and '벽의 긁힌 자국' (kw 69) are covered by ROP1-B336; '품안의
 * 쪽지1/2/3' stays (dictionary compound). The port serves the standard
 * spacing for exactly those rows and routes the keyword list lower box
 * through getKeywordSubject so list/popup/heading stay equal.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawKw = (id) => raw.groups['6'].rows[id].dsc;
const rawEnd = (id) => raw.groups['1'].rows[id].dsc;

test('ROP1-B338 (S12-02): keyword pages serve the standard spacing', () => {
  const cases = [
    [1, '알고있다는', '알고 있다는'],
    [16, '방안으로', '방 안으로'],
    [27, '방안에서', '방 안에서'],
    [17, '질나쁜', '질 나쁜'],
    [22, '불꺼진', '불 꺼진'],
  ];
  for (const [id, shipped, standard] of cases) {
    assert.ok(rawKw(id).includes(shipped), `kw${id} raw keeps ${shipped}`);
    assert.ok(getKeywordDsc(catalogs, id).includes(standard), `kw${id} serves ${standard}`);
    assert.ok(!getKeywordDsc(catalogs, id).includes(shipped), `kw${id} drops ${shipped}`);
  }
  assert.ok(getKeywordDsc(catalogs, 1).includes('알고 있다는 협박장'), 'kw1 serves 알고 있다는 협박장');
  assert.ok(getKeywordDsc(catalogs, 16).includes('방 안으로 끌려들어간'), 'kw16 serves 방 안으로');
  assert.ok(getKeywordDsc(catalogs, 27).includes('방 안에서 찾아볼 수'), 'kw27 serves 방 안에서');
});

test('ROP1-B338 (S12-02): ending pages serve the standard spacing', () => {
  assert.ok(rawEnd(7).includes('안된다'), 'ending 7 raw keeps 안된다');
  assert.ok(getEndingDsc(catalogs, 7).includes('안 된다'), 'ending 7 serves 안 된다');
  assert.ok(!getEndingDsc(catalogs, 7).includes('안된다'), 'ending 7 drops 안된다');
  assert.ok(rawEnd(10).includes('상처입히는'), 'ending 10 raw keeps 상처입히는');
  assert.ok(getEndingDsc(catalogs, 10).includes('상처 입히는'), 'ending 10 serves 상처 입히는');
  assert.ok(!getEndingDsc(catalogs, 10).includes('상처입히는'), 'ending 10 drops 상처입히는');
});

test('ROP1-B338 (S12-02): production paths - keyword and ending pages serve the corrections', () => {
  for (const [id, standard] of [[1, '알고 있다는'], [16, '방 안으로'], [27, '방 안에서'], [17, '질 나쁜'], [22, '불 꺼진']]) {
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs, category: 1 });
    assert.ok(detail.text.includes(standard), `kw${id} page serves ${standard}`);
    assert.equal(detail.text, getKeywordDsc(catalogs, id), `kw${id} page text matches getKeywordDsc`);
  }
  const end7 = createEndingDetail({ id: 7, endingsBytes: [255, 255, 255], catalogs });
  assert.ok(end7.text.includes('안 된다'), 'ending 7 page serves 안 된다');
  assert.ok(!end7.text.includes('안된다'), 'ending 7 page drops 안된다');
  const end10 = createEndingDetail({ id: 10, endingsBytes: [255, 255, 255], catalogs });
  assert.ok(end10.text.includes('상처 입히는'), 'ending 10 page serves 상처 입히는');
  assert.equal(end10.text, getEndingDsc(catalogs, 10), 'ending 10 page text matches getEndingDsc');
});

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

test('ROP1-B338 (S12-02): the keyword list lower box routes Pack 1 through getKeywordSubject', () => {
  // Keyword 42: the list previously read the raw subject directly (category 1).
  const { keywordStates, state } = menuFor({ states: { 42: 2 }, category: 1, selectId: 42 });
  assert.equal(raw.groups['6'].rows[42].subject, '두사람의 죽음', 'kw42 raw subject keeps 두사람');
  assert.equal(getKeywordSubject(catalogs, 42), '두 사람의 죽음', 'kw42 subject serves 두 사람');
  assert.equal(lowerBox(keywordMenuPlan(state, { packId: 1, keywordStates, catalogs })).text,
    '두 사람의 죽음', 'pack 1 list shows the corrected subject');
  assert.equal(lowerBox(keywordMenuPlan(state, { packId: 1, keywordStates, catalogs })).text,
    getKeywordSubject(catalogs, 42), 'pack 1 list matches getKeywordSubject');
  // Keyword 14 (category 0) and 69 (category 1), corrected by ROP1-B336, ride the same route.
  const m14 = menuFor({ states: { 14: 2 }, category: 0, selectId: 14 });
  assert.equal(lowerBox(keywordMenuPlan(m14.state, { packId: 1, keywordStates: m14.keywordStates, catalogs })).text,
    '낙서 뒤 단어', 'pack 1 list shows 낙서 뒤 단어');
  const m69 = menuFor({ states: { 69: 2 }, category: 1, selectId: 69 });
  assert.equal(lowerBox(keywordMenuPlan(m69.state, { packId: 1, keywordStates: m69.keywordStates, catalogs })).text,
    '벽의 긁힌 자국', 'pack 1 list shows 벽의 긁힌 자국');
});

test('ROP1-B338 (S12-02): packs 2-6 keep the shipped subject in the lower box', () => {
  const { keywordStates, state } = menuFor({ states: { 42: 2 }, category: 1, selectId: 42 });
  for (const packId of [2, 3, 4, 5, 6]) {
    assert.equal(lowerBox(keywordMenuPlan(state, { packId, keywordStates, catalogs })).text,
      raw.groups['6'].rows[42].subject, `pack ${packId} keeps the shipped subject`);
  }
});

test('ROP1-B338 (S12-02): the fixes keep every page shape at width 177', () => {
  const shape = (text) => {
    const laid = layoutText(text, { font, width: 177, maxLines: 32, packId: 1 });
    return { pages: laid.pages.length, lines: laid.pages.map((p) => p.lines.length) };
  };
  for (const [label, rawText, served] of [
    ['kw1', rawKw(1), getKeywordDsc(catalogs, 1)],
    ['kw16', rawKw(16), getKeywordDsc(catalogs, 16)],
    ['kw27', rawKw(27), getKeywordDsc(catalogs, 27)],
    ['kw17', rawKw(17), getKeywordDsc(catalogs, 17)],
    ['kw22', rawKw(22), getKeywordDsc(catalogs, 22)],
    ['end7', rawEnd(7), getEndingDsc(catalogs, 7)],
    ['end10', rawEnd(10), getEndingDsc(catalogs, 10)],
  ]) {
    const before = shape(rawText);
    const after = shape(served);
    assert.equal(after.pages, before.pages, `${label} page count unchanged at width 177`);
    assert.deepEqual(after.lines, before.lines, `${label} lines per page unchanged`);
  }
});

test('ROP1-B338 (S12-02): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const cases = [
    ['i/RDI6_touch', 1, rawKw(1), getKeywordDsc(catalogs, 1), 'ROP1-B338'],
    ['i/RDI6_touch', 16, rawKw(16), getKeywordDsc(catalogs, 16), 'ROP1-B338'],
    ['i/RDI6_touch', 22, rawKw(22), getKeywordDsc(catalogs, 22), 'ROP1-B338'],
    ['i/RDI6_touch', 17, rawKw(17), getKeywordDsc(catalogs, 17), 'ROP1-B301 + ROP1-B320 + ROP1-B338 + ROP1-B390'],
    ['i/RDI6_touch', 27, rawKw(27), getKeywordDsc(catalogs, 27), 'ROP1-B263 + ROP1-B322 + ROP1-B338'],
    ['i/RDI1', 7, rawEnd(7), getEndingDsc(catalogs, 7), 'ROP1-B338 + ROP1-B339'],
    ['i/RDI1', 10, rawEnd(10), getEndingDsc(catalogs, 10), 'ROP1-B337 + ROP1-B338'],
  ];
  for (const [bank, id, vfs, port, approvedId] of cases) {
    const o = overrides[bank]?.[id];
    assert.ok(o, `${bank}#${id} must be declared`);
    assert.equal(o.vfs, vfs, `${bank}#${id} vfs must equal the raw row`);
    assert.equal(o.port, port, `${bank}#${id} port must equal the served correction`);
    assert.equal(o.approvedId, approvedId, `${bank}#${id} approved id`);
  }
  // Ending 7 also carries the ROP1-B339 outline correction.
  const end7 = overrides['i/RDI1']?.[7];
  assert.equal(end7.outlineVfs, '신뢰가 없는 팀웍', 'i/RDI1#7 outlineVfs must equal the raw outline');
  assert.equal(end7.outlinePort, '신뢰가 없는 팀워크', 'i/RDI1#7 outlinePort must equal the served correction');
});

test('ROP1-B338 (S12-02): 품안의 쪽지1/2/3 stays (dictionary compound)', () => {
  for (const id of [18, 33]) {
    assert.equal(getKeywordDsc(catalogs, id), rawKw(id), `kw${id} stays as shipped`);
  }
  // Keyword 23 keeps its '품안의' compound but also carries ROP1-B396
  // (S09-04, round 36): '음이라고' -> '[음]이라고'.
  assert.equal(getKeywordDsc(catalogs, 23), rawKw(23).replaceAll('음이라고', '[음]이라고'),
    'kw23 differs only by the ROP1-B396 bracketing');
  assert.ok(getKeywordDsc(catalogs, 23).includes('품안의'), 'kw23 keeps the 품안의 compound');
});

test('ROP1-B338 (S12-02): unlisted rows stay as shipped (no orphan overrides)', () => {
  assert.equal(getKeywordDsc(catalogs, 2), rawKw(2), 'kw2 stays as shipped');
  assert.equal(getEndingDsc(catalogs, 0), rawEnd(0), 'ending 0 stays as shipped');
});

test('ROP1-B338 (S12-02): the markers sit on their sites', () => {
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/catalog-overlay.js'), 'utf8');
  const renderSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/presentation/render/native-secondary-menu.js'), 'utf8');
  assert.match(catalogsSrc, /\/\/ Approved ROP1-B338 \(S12-02\):/);
  assert.match(renderSrc, /\/\/ Approved ROP1-B338 \(S12-02\):/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-r30-b339-loanword-teamwork.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-r30-b339-loanword-teamwork", async () => {
/**
 * Approved ROP1-B339 (S12-V01, round 30): ending gallery outlines 7/11 and
 * keyword page 66 keep non-standard loanword spellings ('팀웍', '브랜드샵').
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EndData_getOutline
 * 0x4a818 (CSV_getText(1,id,2,1)) and KeywordData_getDsc 0x4a840
 * (CSV_getText(6,id,3,1)) serve shipped i/RDI1 outlines and i/RDI6_touch
 * rows verbatim. The title ending gallery (EndMenu_Render 0x4c404) shows
 * outline '신뢰가 없는 팀웍' (ending 7) and '깨어진 팀웍' (ending 11) at
 * (120,354) via ItemData_DrawTextAnchor; keyword 66 reads '고가
 * 브랜드샵의 명함' via KeywrodDscMenu_drawText 0x4be0c at width 177.
 * Standard loanwords are 팀워크 and 브랜드숍. The port serves them for
 * exactly those rows; keyword 66 keeps its 3/3/1 wrap at width 177 and
 * both outlines fit the 238px footer box.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawOutline = (id) => raw.groups['1'].rows[id].outline;
const rawKw = (id) => raw.groups['6'].rows[id].dsc;
const textWidth = (text) => {
  let w = 0;
  for (const ch of text) { try { w += font.advanceForChar(ch); } catch { w += 8; } }
  return w;
};

test('ROP1-B339 (S12-V01): ending gallery outlines serve 팀워크', () => {
  assert.equal(rawOutline(7), '신뢰가 없는 팀웍', 'ending 7 raw keeps 팀웍');
  assert.equal(getEndingOutline(catalogs, 7), '신뢰가 없는 팀워크', 'ending 7 serves 팀워크');
  assert.equal(rawOutline(11), '깨어진 팀웍', 'ending 11 raw keeps 팀웍');
  assert.equal(getEndingOutline(catalogs, 11), '깨어진 팀워크', 'ending 11 serves 팀워크');
  assert.ok(textWidth(getEndingOutline(catalogs, 7)) <= 238, 'ending 7 outline fits the 238px footer box');
  assert.ok(textWidth(getEndingOutline(catalogs, 11)) <= 238, 'ending 11 outline fits the 238px footer box');
});

test('ROP1-B339 (S12-V01): keyword 66 serves 브랜드숍', () => {
  assert.ok(rawKw(66).includes('브랜드샵의 명함'), 'kw66 raw keeps 브랜드샵');
  assert.ok(getKeywordDsc(catalogs, 66).includes('브랜드숍의 명함'), 'kw66 serves 브랜드숍의 명함');
  assert.ok(!getKeywordDsc(catalogs, 66).includes('브랜드샵'), 'kw66 drops 브랜드샵');
});

test('ROP1-B339 (S12-V01): production paths - keyword page serves 브랜드숍', () => {
  const detail = createKeywordDetail({ id: 66, keywordState: 2, catalogs, category: 1 });
  assert.ok(detail.text.includes('브랜드숍의 명함'), 'kw66 page serves 브랜드숍의 명함');
  assert.ok(!detail.text.includes('브랜드샵'), 'kw66 page drops 브랜드샵');
  assert.equal(detail.text, getKeywordDsc(catalogs, 66), 'kw66 page text matches getKeywordDsc');
  // An unrelated ending detail still carries its own cells.
  const ending7 = createEndingDetail({ id: 7, endingsBytes: [255, 255, 255], catalogs });
  assert.ok(ending7.text.includes('안 된다'), 'ending 7 detail keeps the ROP1-B338 안 된다 correction');
});

test('ROP1-B339 (S12-V01): keyword 66 keeps its wrap at width 177', () => {
  const laidLines = (text) => {
    const laid = layoutText(text, { font, width: 177, maxLines: 32, packId: 1 });
    return {
      pages: laid.pages.length,
      lines: laid.pages.map((p) => p.lines.length),
      texts: laid.pages.flatMap((p) => p.lines)
        .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('')),
    };
  };
  const before = laidLines(rawKw(66));
  const after = laidLines(getKeywordDsc(catalogs, 66));
  assert.equal(after.pages, before.pages, 'kw66 page count unchanged');
  assert.deepEqual(after.lines, before.lines, 'kw66 page lines unchanged');
  assert.deepEqual(after.texts.map((t) => t.length), before.texts.map((t) => t.length),
    'kw66 line glyph counts identical (breaks unmoved)');
  assert.equal(after.texts.join('').replaceAll('브랜드숍', '브랜드샵'), before.texts.join(''),
    'kw66 joined glyph stream differs only by 샵 -> 숍');
});

test('ROP1-B339 (S12-V01): SERVED_TEXT_OVERRIDES declare every override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  const end7 = overrides['i/RDI1']?.[7];
  assert.ok(end7, 'i/RDI1#7 must be declared');
  assert.equal(end7.vfs, raw.groups['1'].rows[7].dsc, 'i/RDI1#7 vfs must equal the raw dsc');
  assert.equal(end7.port, raw.groups['1'].rows[7].dsc.replaceAll('안된다', '안 된다'), 'i/RDI1#7 port must equal the served correction');
  assert.equal(end7.outlineVfs, rawOutline(7), 'i/RDI1#7 outlineVfs must equal the raw outline');
  assert.equal(end7.outlinePort, getEndingOutline(catalogs, 7), 'i/RDI1#7 outlinePort must equal the served correction');
  assert.equal(end7.approvedId, 'ROP1-B338 + ROP1-B339', 'i/RDI1#7 approved id');
  const end11 = overrides['i/RDI1']?.[11];
  assert.ok(end11, 'i/RDI1#11 must be declared');
  assert.equal(end11.vfs, rawOutline(11), 'i/RDI1#11 vfs must equal the raw outline');
  assert.equal(end11.port, getEndingOutline(catalogs, 11), 'i/RDI1#11 port must equal the served correction');
  assert.equal(end11.approvedId, 'ROP1-B339', 'i/RDI1#11 approved id');
  const kw66 = overrides['i/RDI6_touch']?.[66];
  assert.ok(kw66, 'i/RDI6_touch#66 must be declared');
  assert.equal(kw66.vfs, rawKw(66), 'i/RDI6_touch#66 vfs must equal the raw row');
  assert.equal(kw66.port, getKeywordDsc(catalogs, 66), 'i/RDI6_touch#66 port must equal the served correction');
  assert.equal(kw66.approvedId, 'ROP1-B339', 'i/RDI6_touch#66 approved id');
});

test('ROP1-B339 (S12-V01): unlisted rows stay as shipped (no orphan overrides)', () => {
  assert.equal(getEndingOutline(catalogs, 0), rawOutline(0), 'ending 0 outline stays as shipped');
  assert.equal(getEndingOutline(catalogs, 1), rawOutline(1), 'ending 1 outline stays as shipped');
  assert.equal(getKeywordDsc(catalogs, 2), rawKw(2), 'kw2 stays as shipped');
});

test('ROP1-B339 (S12-V01): the markers sit on their sites', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/catalog-overlay.js'), 'utf8');
  assert.match(src, /\/\/ Approved ROP1-B339 \(S12-V01\):/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-r30-b345-ending-spacing.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-r30-b345-ending-spacing", async () => {
/**
 * Approved ROP1-B345 (S17-V02, round 30): ending 12 joins '시간낭비' that
 * standard spacing separates ('시간 낭비').
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EndData_getDsc 0x4a804
 * (CSV_getText(1,id,2,2) via CSV_getText 0x4a7a4) and EndData_getOutline
 * 0x4a818 (CSV_getText(1,id,2,1)) serve shipped i/RDI1 rows verbatim. Row 12
 * reads outline '헛된 시간낭비' and description '당신이 헛된 시간낭비를
 * 하는 동안 ...'. The port serves '시간 낭비' for that row's outline and
 * description. Rows 1 ('두 번째', ROP1-B319), 7 ('안 된다', ROP1-B338) and
 * 10 ('상처 입히는', ROP1-B338) were already corrected by earlier approvals
 * and carry no second marker here. The detail page (DETAIL_BODY width 177)
 * keeps its page shape and the outline fits the 238px gallery footer box.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const rawOutline = (id) => raw.groups['1'].rows[id].outline;
const rawDsc = (id) => raw.groups['1'].rows[id].dsc;
const textWidth = (text) => {
  let w = 0;
  for (const ch of text) { try { w += font.advanceForChar(ch); } catch { w += 8; } }
  return w;
};

test('ROP1-B345 (S17-V02): ending 12 outline and page serve 시간 낭비', () => {
  assert.equal(rawOutline(12), '헛된 시간낭비', 'ending 12 raw keeps 시간낭비');
  assert.equal(getEndingOutline(catalogs, 12), '헛된 시간 낭비', 'ending 12 outline serves 시간 낭비');
  assert.ok(rawDsc(12).includes('시간낭비'), 'ending 12 raw keeps 시간낭비');
  assert.equal(getEndingDsc(catalogs, 12), rawDsc(12).replaceAll('시간낭비', '시간 낭비'),
    'ending 12 page differs from shipped text only by the correction');
});

test('ROP1-B345 (S17-V02): production paths - ending detail serves the correction', () => {
  const detail = createEndingDetail({ id: 12, endingsBytes: [255, 255, 255], catalogs });
  assert.ok(detail.text.includes('시간 낭비'), 'ending 12 detail serves 시간 낭비');
  assert.ok(!detail.text.includes('시간낭비'), 'ending 12 detail drops 시간낭비');
  assert.equal(detail.text, getEndingDsc(catalogs, 12), 'ending 12 page text matches getEndingDsc');
});

test('ROP1-B345 (S17-V02): the fix keeps the detail shape and footer fit', () => {
  const laidLines = (text) => {
    const laid = layoutText(text, { font, width: 177, maxLines: 32, packId: 1 });
    return {
      pages: laid.pages.length,
      lines: laid.pages.map((p) => p.lines.length),
      texts: laid.pages.flatMap((p) => p.lines)
        .map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('')),
    };
  };
  const before = laidLines(rawDsc(12));
  const after = laidLines(getEndingDsc(catalogs, 12));
  assert.equal(after.pages, before.pages, 'ending 12 page count unchanged at width 177');
  assert.deepEqual(after.lines, before.lines, 'ending 12 lines per page unchanged');
  const lead = (texts) => texts.map((t) => (t.length > 0 ? t[0] : ''));
  assert.deepEqual(lead(after.texts), lead(before.texts), 'ending 12 line starts unmoved');
  assert.ok(textWidth(getEndingOutline(catalogs, 12)) <= 238, 'ending 12 outline fits the 238px footer box');
});

test('ROP1-B345 (S17-V02): rows already served by earlier approvals keep a single correction', () => {
  assert.equal(getEndingDsc(catalogs, 1), rawDsc(1).replaceAll('두번째', '두 번째'),
    'ending 1 keeps the ROP1-B319 correction');
  assert.equal(getEndingDsc(catalogs, 7), rawDsc(7).replaceAll('안된다', '안 된다'),
    'ending 7 keeps the ROP1-B338 correction');
  assert.equal(getEndingDsc(catalogs, 10),
    rawDsc(10).replaceAll('격양될수록', '격앙될수록').replaceAll('격양된', '격앙된').replaceAll('상처입히는', '상처 입히는'),
    'ending 10 keeps the ROP1-B337 + ROP1-B338 corrections');
});

test('ROP1-B345 (S17-V02): SERVED_TEXT_OVERRIDES declare the override', () => {
  const o = completeness.SERVED_TEXT_OVERRIDES[1]['i/RDI1']?.[12];
  assert.ok(o, 'i/RDI1#12 must be declared');
  assert.equal(o.vfs, rawDsc(12), 'i/RDI1#12 vfs must equal the raw dsc');
  assert.equal(o.port, getEndingDsc(catalogs, 12), 'i/RDI1#12 port must equal the served correction');
  assert.equal(o.outlineVfs, rawOutline(12), 'i/RDI1#12 outlineVfs must equal the raw outline');
  assert.equal(o.outlinePort, getEndingOutline(catalogs, 12), 'i/RDI1#12 outlinePort must equal the served correction');
  assert.equal(o.approvedId, 'ROP1-B345', 'i/RDI1#12 approved id');
});

test('ROP1-B345 (S17-V02): unlisted rows stay as shipped (no orphan overrides)', () => {
  assert.equal(getEndingOutline(catalogs, 0), rawOutline(0), 'ending 0 outline stays as shipped');
  assert.equal(getEndingDsc(catalogs, 0), rawDsc(0), 'ending 0 dsc stays as shipped');
});

test('ROP1-B345 (S17-V02): the markers sit on their sites', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/domain/patches/catalog-overlay.js'), 'utf8');
  const markers = src.match(/\/\/ Approved ROP1-B345 \(S17-V02\):/g) ?? [];
  assert.equal(markers.length, 2, 'one Approved marker per corrected site (outline + dsc)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-room-cursor-index-reset.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-room-cursor-index-reset", async () => {
// Controlled actual VM/helper tests. Not an original-APK or pixel replay.
// Native Cursor_InitCursorValue0x30e28 writes _iSelCursorIdx=-1 on load;
// Approved ROP1-B129: port resets _useData to [-1, -1, -1] on actual map reload (Cursor_InitCursorValue).
// Saved phase135 raw49 is type0->0.

const room = id => ({ id, imageId: 0, doors: [], sprites: [],
  conditions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }, { id: 2, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '1303' }] },
  strings: { entries: [] } });
const make = gamePack => new GameSession({ maps: [room(900), room(901)], sprites: [],
  imageDimensions: { 0: { w: 236, h: 206 } }, gamePack, nativeUseData: [43, 1, 0] });
function selectItem(session) {
  // Controlled fixture inventory, not an earned-story claim.
  session.game.itemSlots = [42, 43];
  pickUseSlot(session, 1);
  assert.equal(session.game.useCursorIdx, 43);
  assert.equal(session.snapshot().cursor.type, 1);
}

test('ROP1 new room resets cursor item index and resets use tuple (Approved ROP1-B129) while retaining bag', () => {
  const s = make(); s.loadMap(900); selectItem(s);
  const bag = s.game.itemSlots;
  s.loadMap(901);
  assert.equal(s.game.useCursorIdx, -1);
  assert.equal(s.snapshot().cursor.type, 0);
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
  assert.equal(s.game.itemSlots, bag); assert.deepEqual(s.snapshot().inventory, [42, 43]);
});

test('ROP1 same-room reload followed by Digit1 reset leaves type0 and resets useData (Approved ROP1-B129)', () => {
  const s = make(); s.loadMap(900); selectItem(s); s.loadMap(900);
  assert.equal(s.snapshot().cursor.type, 0);
  // This is the actual helper invoked by app resetActorAction for raw49.
  const after = resetUseActor(s);
  assert.equal(after.cursor.type, 0, 'Saved phase135 native raw49 must not re-arm item cursor');
  assert.equal(s.game.useCursorIdx, -1);
  assert.deepEqual(after.useData, [-1, -1, -1]);
  assert.deepEqual(after.inventory, [42, 43]);
});

test('ROP1 mini3 cancel preserves item index until loader7 actually reloads the same room', () => {
  const s = make(); s.loadMap(900); selectItem(s);
  s.inspect(2); assert.equal(s.wait, 'yieldTo');
  s.tick(); assert.equal(s.wait, 'loader');
  s.tick(); assert.equal(s.wait, 'minigame');
  s.resolveMinigame({ id: 3, outcome: 'return' });
  assert.equal(s.wait, 'loader'); assert.equal(s.game.useCursorIdx, 43);
  assert.deepEqual(s.game.useData, [43, 1, 0]);
  s.tick();
  assert.equal(s.mapId, 900); assert.equal(s.wait, null);
  assert.equal(s.game.useCursorIdx, -1);
  assert.equal(s.snapshot().cursor.type, 0);
  assert.deepEqual(resetUseActor(s).useData, [-1, -1, -1]);
  assert.equal(s.snapshot().cursor.type, 0);
});

test('ROP1 first load clears a stale cursor index without clearing inherited process useData', () => {
  const s = make(); s.game.useCursorIdx = 43; s.game.itemSlots = [42, 43];
  s.loadMap(900);
  assert.equal(s.game.useCursorIdx, -1);
  assert.deepEqual(s.game.useData, [43, 1, 0]);
  assert.deepEqual(s.snapshot().inventory, [42, 43]);
});

test('ROP1 without reload still cycles a legitimately selected item', () => {
  const s = make(); s.loadMap(900); selectItem(s);
  assert.equal(resetUseActor(s).cursor.type, 0);
  assert.equal(s.game.useCursorIdx, 43);
  assert.equal(resetUseActor(s).cursor.type, 1);
});

for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK]) {
  test(`pack${pack.id} keeps its existing cursor index across first, same, and new room loads`, () => {
    const s = make(pack); s.game.useCursorIdx = 43;
    s.game.useData = [43, 1, 0]; s.game.itemSlots = [42, 43];
    for (const map of [900, 900, 901]) {
      s.loadMap(map);
      assert.equal(s.game.useCursorIdx, 43);
      assert.deepEqual(s.game.useData, [43, 1, 0]);
      assert.deepEqual(s.snapshot().inventory, [42, 43]);
    }
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-routes-gap.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-routes-gap", async () => {
/** Pack-1 route-corpus gap assessment (STATIC ONLY — never launches a browser,
 * never runs a pack-1 lane, chain or sweep, never touches src/ or headless/).
 *
 * Pack 1's content audit reports reachability UNKNOWN because no frozen
 * step-route corpus exists. This test pins the tree-read facts behind that
 * UNKNOWN and machine-checks the deriver-shape fixture
 * (tests/fixtures/rop1-routes-gap/deriver-shape.json) against the live
 * engine constants, so the assessment cannot silently rot.
 */

const ROOT = join(dirname(fileURLToPath(__TESTS_URL)), '..');
const SHAPE = JSON.parse(
  fs.readFileSync(join(ROOT, 'tests', 'fixtures', 'rop1-routes-gap', 'deriver-shape.json'), 'utf8'),
);

test('pack 1 HAS route-derivation machinery now — two routes, not a corpus', () => {
  // This test used to assert the machinery did not exist, and that was true for
  // as long as pack 1 proved its endings with browser chains alone. It is no
  // longer true: a static reachability deriver landed, then a freeze/replay pair
  // on top of it. The gap this file documents has NARROWED, not closed, and the
  // honest pin is the size of what exists rather than its absence.
  const fixtures = fs.readdirSync(join(ROOT, 'tests', 'fixtures'));
  assert.ok(fixtures.includes('rop1-routes'), 'tests/fixtures/rop1-routes exists');
  const files = fs.readdirSync(join(ROOT, 'tests', 'fixtures', 'rop1-routes')).sort();
  for (const name of ['chain-paths.mjs', 'derive.mjs', 'freeze.mjs', 'guards.mjs', 'lib.mjs', '_replay.mjs']) {
    assert.ok(files.includes(name), `rop1-routes keeps its ${name}`);
  }
  // The CORPUS is what pack 1 still lacks: packs 2 and 3 freeze every ending.
  // Pack 1 has exactly two, endings 2 and 3 — deliberately already
  // certifiable endings, so a mismatch means the replay is wrong rather than
  // the ending unreachable.
  assert.deepEqual(
    files.filter((n) => n.endsWith('.json')).sort(),
    ['ending-2.json', 'ending-3.json'],
    'exactly two rop1 frozen routes (endings 2, 3); the corpus is still the gap',
  );
  // A move here means another ending was frozen — the gap narrowing further,
  // not a regression. A move back toward zero would mean frozen routes were lost.
  for (const dir of ['rop2-routes', 'rop3-routes']) {
    const files = fs.readdirSync(join(ROOT, 'tests', 'fixtures', dir));
    for (const name of ['derive.mjs', 'freeze.mjs', '_replay.mjs', 'lib.mjs']) {
      assert.ok(files.includes(name), `${dir} keeps its ${name} (sibling machinery intact, untouched)`);
    }
  }
  const pkg = JSON.parse(fs.readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.ok(pkg.scripts['rop2:regen'], 'rop2 regen script exists');
  assert.ok(pkg.scripts['rop3:regen'], 'rop3 regen script exists');
  // Still unwired, and deliberately so: adding it touches package.json, which
  // is inside the browser chains' drift watch set, so it is held as a recorded
  // one-line diff until no chain is running.
  assert.equal(pkg.scripts['rop1:regen'], undefined, 'no rop1 regen script yet: the one-line addition is held as a diff');
});

test('pack-1 engine identity pins (what a deriver would build on)', () => {
  assert.equal(ROP1_PACK.endings.count, 18, 'pack 1 has 18 endings');
  assert.equal(FUNCTION_OPCODE_MAX, 59, 'pack-1 function opcodes 0..59');
  assert.equal(CONDITION_CODE_MAX, 15, 'pack-1 condition codes 0..15');
  assert.equal(NEW_GAME_MAP_ID, 105, 'new game enters at map 105, not scene 0');
  assert.equal(TRIGGER_INSPECT, 1, 'pack-1 OK/inspect trigger is 1 (packs 2-3 use 2)');
  assert.equal(TRIGGER_ENTRY, 255, 'entry trigger 255');
  assert.equal(TIMER_EVENT_CHUNK, 11, 'pack-1 timer chunk 11 (packs differ)');
  assert.equal(TIMER_EVENT_BIT, 110, 'pack-1 timer bit 110 (packs 2-3 use 44)');
  assert.deepEqual([...MINIGAME_OUTCOMES], ['success', 'failure', 'return', 'timeout']);
  assert.equal(ROP1_PACK.minigames.maxId, 6, '7 pack-1 minigames 0..6');
  assert.deepEqual([...MINIGAME_SUCCESS_FLAGS], [104, 105, 106, 107, 108, 109, 109]);
});

test('facade verb inventory: callable verbs vs verbs a deriver must NOT assume', () => {
  const proto = GameSession.prototype;
  for (const verb of SHAPE.verbsAvailable) {
    assert.equal(typeof proto[verb], 'function', `GameSession.${verb} exists`);
  }
  assert.equal(typeof GameSession.deserialize, 'function', 'static deserialize exists (beam forking path)');
  for (const verb of SHAPE.verbsAbsent) {
    assert.equal(proto[verb], undefined, `GameSession.${verb} does NOT exist (no merge/disasm/charMenu verbs on pack 1)`);
  }
});

test('sibling transition/timer constants differ per pack (no blind port)', () => {
  assert.equal(ROP2_PACK.timer.expiryChunk, 13);
  assert.equal(ROP2_PACK.timer.expiryEventBit, 44);
  assert.equal(SHAPE.siblingContrast.rop2.transitionOpcode, 46);
  assert.equal(SHAPE.siblingContrast.rop3.transitionOpcode, 61);
  assert.equal(SHAPE.siblingContrast.rop3.timerChunk, 3);
  assert.equal(SHAPE.siblingContrast.rop1.transitionOpcode, 25);
});

test('browser-live lanes are pack 1\'s only route evidence: 18 lanes, 12 certifiable (measured)', () => {
  const laneEnding = (id) => {
    const m = /^fresh(?:-chain)?-ending(\d+)/.exec(id);
    return m ? Number(m[1]) : null;
  };
  const lanes = cases.filter((c) => laneEnding(c.id) !== null);
  assert.equal(lanes.length, 18, 'exactly 18 pack-1 ending lanes');
  assert.deepEqual(
    [...new Set(lanes.map((c) => laneEnding(c.id)))].sort((a, b) => a - b),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
  );
  const frozen = JSON.parse(
    fs.readFileSync(join(ROOT, 'tests', 'fixtures', 'certifications', 'certified.json'), 'utf8'),
  );
  // e9ca16f61 deliberately removed pack 1's historical validation evidence:
  // certifiedEndings is gone and the fixture now holds source lane definitions
  // only. Pin that current shape rather than resurrecting the old claim.
  assert.deepEqual(Object.keys(frozen.pack1).sort(), ['laneByEnding', 'totalEndingLanes'],
    'pack1 keeps lane definitions only; historical validation claims are removed');
  assert.equal(frozen.pack1.totalEndingLanes, SHAPE.certifiableEndings.length,
    'totalEndingLanes counts the 18 certifiable lane definitions');
  assert.equal(Object.hasOwn(frozen.pack1, 'certifiedEndings'), false,
    'the removed certifiedEndings claim does not come back');
  assert.deepEqual(
    Object.keys(frozen.pack1.laneByEnding).map(Number).sort((a, b) => a - b),
    SHAPE.certifiableEndings,
  );
});

test('deriver-shape fixture matches the live engine constants', () => {
  assert.equal(SHAPE.engine.functionOpcodeMax, FUNCTION_OPCODE_MAX);
  assert.equal(SHAPE.engine.conditionCodeMax, CONDITION_CODE_MAX);
  assert.equal(SHAPE.engine.newGameMapId, NEW_GAME_MAP_ID);
  assert.equal(SHAPE.engine.triggers.inspect, TRIGGER_INSPECT);
  assert.equal(SHAPE.engine.triggers.entry, TRIGGER_ENTRY);
  assert.equal(SHAPE.engine.timer.expiryChunk, TIMER_EVENT_CHUNK);
  assert.equal(SHAPE.engine.timer.expiryBit, TIMER_EVENT_BIT);
  // This pair used to read 0 and false, and kept passing after two routes were
  // frozen — because it compared the fixture against a LITERAL, never against
  // the tree. A round-trip that compares a thing to itself proves nothing. So
  // the frozen count is now measured from disk and the fixture must agree.
  const frozenOnDisk = fs
    .readdirSync(join(ROOT, 'tests', 'fixtures', 'rop1-routes'))
    .filter((n) => /^ending-\d+\.json$/.test(n));
  assert.equal(SHAPE.routesFrozen, frozenOnDisk.length, 'fixture frozen count matches the routes actually on disk');
  assert.equal(SHAPE.routesFrozen, 2, 'honest frozen count is 2 (endings 2 and 3)');
  assert.equal(SHAPE.endingLanes, 18);
  assert.equal(SHAPE.probeAttempted, true, 'single-route probes have been attempted (endings 2 and 3 froze; E0 did not)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-saves-profile-group-fixed.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-saves-profile-group-fixed", async () => {
      const createProfile = __imp_1_createProfile;
/**
 * Pack 1 saves, profile, and ranking group fixes:
 * 1. Checkpoint written before change still loads after asset-manifest change (no hash invalidation).
 * 2. Finishing game writes clear record and ranking line reads it back (exact rendered text).
 * 3. Every profile field matches native offsets/widths (10-byte ot record including 9th byte didAgreeSmsCnt).
 * 4. Corrupt profile recovers the way native recovers (defaults restored, immediately rewritten).
 * 5. Corrupt/missing checkpoint fallback to opening map 105 (native GameData_LoadGame failure arm 0x3be20).
 * 6. Quick-save refusal/error surfaces and playtime terminal pause verification.
 */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const legacyCheckpointFixture = JSON.parse(
  fs.readFileSync(new URL('./fixtures/rop1-saves-profile-group/legacy-checkpoint.json', __TESTS_URL), 'utf8'),
);

const liveFingerprint = fingerprintOf(manifest);

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

const context = () => ({ mapsJson, spritesJson, imageDimensions });
const memStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};

function stubRcno() {
  const dir = () => ({ parts: [{ flags: 0, image: 0, x: 0, y: 0 }] });
  const frame = () => ({ directions: [dir(), dir(), dir(), dir()] });
  const seq = () => ({ frameCount: 1, frames: [frame()] });
  return { name: 's/RCNO', parsed: { sequences: [seq(), seq(), seq()] } };
}
const dummySprites = { rcno: stubRcno() };
const dummyTexts = {
  networkText: getNetworkText,
  rtcm: getRtcm,
  offlineExplanation: 'offline',
  gamePackId: 1,
};

test('checkpoint written before change still loads after an asset-manifest change', () => {
  const storage = memStorage();
  // Place the legacy on-disk fixture (with an old manifest fingerprint) into storage
  storage.setItem(slotKey(QUICK_SLOT), JSON.stringify(legacyCheckpointFixture));

  // 1. validateEnvelope does NOT reject on fingerprint mismatch
  const check = validateEnvelope(legacyCheckpointFixture, { fingerprint: liveFingerprint });
  assert.equal(check.ok, true, 'envelope validates despite fingerprint difference');

  // 2. peekSave sees the save as valid
  const peeked = peekSave(storage, QUICK_SLOT, { fingerprint: liveFingerprint });
  assert.equal(peeked.ok, true);
  assert.ok(peeked.envelope);
  assert.equal(peeked.envelope.mapTitle, '5층 시작의 관');

  // 3. loadGame restores the session successfully
  const restored = loadGame(storage, QUICK_SLOT, context(), { fingerprint: liveFingerprint });
  assert.equal(restored.mapId, 0);
  assert.equal(restored.routeFlag, 0);
  assert.deepEqual(restored.session.snapshot().inventory, [1, 2]);
  assert.equal(restored.timerRemainingMs, 90000);
  assert.equal(restored.playtimeMs, 123456);

  // 4. migrateCheckpointEnvelope normalizes without loss
  const migrated = migrateCheckpointEnvelope(legacyCheckpointFixture, { targetFingerprint: liveFingerprint });
  assert.equal(migrated.format, 'roomofprey-checkpoint-v1');
  assert.equal(migrated.fingerprint, liveFingerprint);
  assert.deepEqual(migrated.checkpoint.inventory, [1, 2]);
});

test('finishing the game writes a clear record and ranking line reads it back (exact rendered text)', () => {
  const storage = memStorage();

  // 1. Initial state: no clear record exists
  const initialRank = loadRank(storage);
  assert.equal(initialRank.isRankFileExist, false);
  assert.deepEqual(initialRank.records, [-1, -1, -1, -1]);

  // Ranking overlay renders "최고기록:NOT CLEAR"
  const ctrl0 = createNativeNetworkMenu({ clearTime: null });
  const plan0 = networkMenuPlan(ctrl0.state, dummySprites, dummyTexts);
  const op0 = plan0.ops.find((op) => op.textId === 'net:best-record');
  assert.ok(op0, 'net:best-record op present');
  assert.equal(op0.text, '최고기록:NOT CLEAR');

  // 2. Happy ending clear at 754000 ms = 754 s (12 min, 34 sec)
  // Native Network_AfterHappyEnd 0x573d8 samples _lPlayTime / 1000 and writes rf
  const rank1 = recordHappyEndClear(storage, 754000);
  assert.equal(rank1.isRankFileExist, true);
  assert.equal(rank1.records[0], 754); // latest run
  assert.equal(rank1.records[1], 754); // Rank 1 (best)
  assert.ok(storage.getItem(RANK_KEY).includes('roomofprey-rank-v1'));

  // Ranking screen reads back exact rendered text: "최고기록:00:12:34"
  const ctrl1 = createNativeNetworkMenu({ clearTime: rank1.records[1] });
  const plan1 = networkMenuPlan(ctrl1.state, dummySprites, dummyTexts);
  const op1 = plan1.ops.find((op) => op.textId === 'net:best-record');
  assert.equal(op1.text, '최고기록:00:12:34');

  // 3. Second clear, faster: 300000 ms = 300 s (5 min, 00 sec)
  const rank2 = recordHappyEndClear(storage, 300000);
  assert.equal(rank2.records[0], 300);
  assert.equal(rank2.records[1], 300); // New Rank 1
  assert.equal(rank2.records[2], 754); // Demoted to Rank 2

  const ctrl2 = createNativeNetworkMenu({ clearTime: rank2.records[1] });
  const plan2 = networkMenuPlan(ctrl2.state, dummySprites, dummyTexts);
  const op2 = plan2.ops.find((op) => op.textId === 'net:best-record');
  assert.equal(op2.text, '최고기록:00:05:00');

  // 4. Third clear, slower: 900000 ms = 900 s (15 min, 00 sec)
  const rank3 = recordHappyEndClear(storage, 900000);
  assert.equal(rank3.records[0], 900);
  assert.equal(rank3.records[1], 300); // Best remains 300
  assert.equal(rank3.records[2], 754);
  assert.equal(rank3.records[3], 900);

  const ctrl3 = createNativeNetworkMenu({ clearTime: rank3.records[1] });
  const plan3 = networkMenuPlan(ctrl3.state, dummySprites, dummyTexts);
  const op3 = plan3.ops.find((op) => op.textId === 'net:best-record');
  assert.equal(op3.text, '최고기록:00:05:00');

  // 5. Shared non-Pack1 default retains its former cap; Pack1 opts into native seconds below.
  assert.equal(formatClearTime(999999999, MAX_RANK_SECONDS), '99:59:59');
  assert.equal(formatClearTime(MAX_RANK_SECONDS, MAX_RANK_SECONDS), '99:59:59');
  assert.equal(formatClearTime(0), '00:00:00');
});

test('Approved ROP1-B239: Pack1 happy-end rank caps the clear record at 99:59:59', () => {
  // Network_SortMyRank 0x57180 passes seconds to GameFrame_PlaytimeForRank
  // 0x3c4c0, whose 0x15752618 limit is milliseconds, so the APK never caps.
  // The approved port applies 359999 s in the record's unit.
  const storage = memStorage();
  assert.equal(PACK1_NATIVE_MAX_RANK_SECONDS, 359999);
  const above99Hours = recordHappyEndClear(storage, 360001000, {
    maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS,
    nativeRankSlots: true,
  });
  assert.equal(above99Hours.records[0], 359999);
  assert.equal(above99Hours.records[1], 359999);

  const aboveNativeCeiling = recordHappyEndClear(storage, 359999001000, {
    maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS,
    nativeRankSlots: true,
  });
  // Approved ROP1-B52 removes Network_AfterHappyEnd 0x57400 signed32 narrowing.
  assert.equal(aboveNativeCeiling.records[0], PACK1_NATIVE_MAX_RANK_SECONDS);
  assert.equal(sortRank(createRankData(), 360001).records[0], MAX_RANK_SECONDS);
});

test('Pack1 rank insertion fills empty slots and inserts ties before equals', () => {
  const pack1Options = {
    maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS,
    nativeRankSlots: true,
  };
  const tieStorage = memStorage();
  recordHappyEndClear(tieStorage, 1_000_000, pack1Options);
  const tied = recordHappyEndClear(tieStorage, 1_000_000, pack1Options);
  assert.deepEqual(tied.records, [1000, 1000, 1000, -1]);

  const slowerStorage = memStorage();
  recordHappyEndClear(slowerStorage, 1_000_000, pack1Options);
  const slower = recordHappyEndClear(slowerStorage, 2_000_000, pack1Options);
  assert.deepEqual(slower.records, [2000, 1000, 2000, -1]);

  let sharedRank = sortRank(createRankData(), 1000);
  sharedRank = sortRank(sharedRank, 2000);
  assert.deepEqual(sharedRank.records, [2000, 1000, 2000, -1]);
});

// Network_ReadMyRank 0x57388..90 initializes all best slots to -1.
// Network_SortMyRank 0x57190 checks emptiness only for best1; 0x571a4/0x571bc
// compare best2/best3 as signed times, so positive slower clears cannot fill them.
test('S15-02: successive Pack1 clears fill lower slots across storage reloads', () => {
  const storage = memStorage();
  const options = { maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS, nativeRankSlots: true };
  for (const [seconds, expected] of [
    [100, [100, 100, -1, -1]],
    [200, [200, 100, 200, -1]],
    [150, [150, 100, 150, 200]],
    [90, [90, 90, 100, 150]],
    [95, [95, 90, 95, 100]],
    [80, [80, 80, 90, 95]],
  ]) {
    assert.deepEqual(recordHappyEndClear(storage, seconds * 1000, options).records, expected);
    assert.deepEqual(loadRank(storage).records, expected, 'the same slots survive a persisted roundtrip');
  }
});

test('Approved ROP1-B239: Pack1 ranking display caps the clear record at 99:59:59', () => {
  const controller = createNativeNetworkMenu({ clearTime: 360001 });
  const pack1Plan = networkMenuPlan(controller.state, dummySprites, dummyTexts);
  const pack1Record = pack1Plan.ops.find((op) => op.textId === 'net:best-record');
  assert.equal(pack1Record.text, '최고기록:99:59:59');
  assert.equal(formatClearTime(360001, PACK1_NATIVE_MAX_RANK_SECONDS), '99:59:59');

  const otherPackPlan = networkMenuPlan(controller.state, dummySprites, { ...dummyTexts, gamePackId: 2 });
  const otherPackRecord = otherPackPlan.ops.find((op) => op.textId === 'net:best-record');
  assert.equal(otherPackRecord.text, '최고기록:99:59:59');
  assert.equal(formatClearTime(999999999), '99:59:59');
  assert.equal(formatClearTime(999999999, PACK1_NATIVE_MAX_RANK_SECONDS), '99:59:59');
});

test('every profile field matches the native offsets/widths (10-byte ot record)', () => {
  // Native OptionMenu_SaveFile 0x5b0bc writes 10 bytes:
  // Offset 0x00..0x04: 5 option bytes (u8, default [5, 0, 0, 3, 0])
  // Offset 0x05..0x07: 3 ending bytes (u8, 24 bits LSB-first)
  // Offset 0x08: 1 byte _iDidAgreeSmsCnt (u8, default 0, GOT 0x760 -> 0x8f961)
  // Offset 0x09: 1 byte stack padding (uninitialized)

  const profile = createProfile();
  assert.equal(profile.version, PROFILE_VERSION);
  assert.deepEqual([...profile.options], [5, 0, 0, 3, 0]);
  assert.deepEqual(profile.endings, [0, 0, 0]);
  assert.equal(profile.didAgreeSmsCnt, 0);

  // Export profile carries all fields
  const exported = exportProfile(profile);
  assert.deepEqual(exported.options, [5, 0, 0, 3, 0]);
  assert.deepEqual(exported.endings, [0, 0, 0]);
  assert.equal(exported.didAgreeSmsCnt, 0);

  // Custom values round-trip cleanly
  const custom = createProfile({
    options: [1, 2, 3, 4, 5],
    endings: [7, 14, 21],
    didAgreeSmsCnt: 42,
  });
  const reimported = importProfile(exportProfile(custom));
  assert.deepEqual(reimported.options, [1, 2, 3, 4, 5]);
  assert.deepEqual(reimported.endings, [7, 14, 21]);
  assert.equal(reimported.didAgreeSmsCnt, 42);

  // Invalid didAgreeSmsCnt rejects with RangeError
  assert.throws(() => createProfile({ didAgreeSmsCnt: -1 }), RangeError);
  assert.throws(() => createProfile({ didAgreeSmsCnt: 256 }), RangeError);
  assert.throws(() => createProfile({ didAgreeSmsCnt: 'bad' }), RangeError);
});

test('a corrupt profile recovers the way the native recovers (defaults restored, immediately rewritten)', () => {
  const storage = memStorage();

  // 1. Corrupt JSON in storage
  storage.setItem(PROFILE_KEY, '{not-valid-json');
  const healed1 = loadProfile(storage);
  assert.deepEqual([...healed1.options], [5, 0, 0, 3, 0]);
  assert.deepEqual(healed1.endings, [0, 0, 0]);
  assert.equal(healed1.didAgreeSmsCnt, 0);

  // Verify storage was immediately rewritten with clean profile
  const storedRaw1 = JSON.parse(storage.getItem(PROFILE_KEY));
  assert.equal(storedRaw1.format, PROFILE_FORMAT);
  assert.equal(storedRaw1.version, PROFILE_VERSION);
  assert.deepEqual(storedRaw1.options, [5, 0, 0, 3, 0]);
  assert.deepEqual(storedRaw1.endings, [0, 0, 0]);
  assert.equal(storedRaw1.didAgreeSmsCnt, 0);

  // 2. Structurally invalid profile data
  storage.setItem(PROFILE_KEY, JSON.stringify({ format: 'wrong-format', version: 999 }));
  const healed2 = loadProfile(storage);
  assert.deepEqual([...healed2.options], [5, 0, 0, 3, 0]);
  assert.deepEqual(healed2.endings, [0, 0, 0]);
  assert.equal(healed2.didAgreeSmsCnt, 0);

  // Storage is healed again
  const storedRaw2 = JSON.parse(storage.getItem(PROFILE_KEY));
  assert.equal(storedRaw2.format, PROFILE_FORMAT);

  // 3. Unlock after recovery works normally
  applyEndingUnlock(storage, 0);
  const reloaded = loadProfile(storage);
  assert.deepEqual(reloaded.endings, [1, 0, 0]);
});

test('load-failure fallback: corrupt/missing checkpoint falls back to opening map 105', () => {
  const storage = memStorage();

  // Native GameData_LoadGame 0x3bcdc: failure arm 0x3be20 writes 0x69 (105) into _mapToLoad.
  // LoadFrame_Process case 6 zeroes banks (initSwitch 0x3bbd8) and enters opening map 105.
  assert.equal(NATIVE_FALLBACK_MAP_ID, 105);

  // Missing slot with fallbackToNewGame
  const resultMissing = loadGame(storage, QUICK_SLOT, context(), { fallbackToNewGame: true });
  assert.equal(resultMissing.mapId, 105);
  assert.equal(resultMissing.fallback, true);
  assert.equal(resultMissing.timerRemainingMs, 0);
  assert.equal(resultMissing.playtimeMs, 0);

  // Corrupt slot with fallbackToNewGame
  storage.setItem(slotKey(QUICK_SLOT), '{broken-save');
  const resultCorrupt = loadGame(storage, QUICK_SLOT, context(), { fallbackToNewGame: true });
  assert.equal(resultCorrupt.mapId, 105);
  assert.equal(resultCorrupt.fallback, true);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
